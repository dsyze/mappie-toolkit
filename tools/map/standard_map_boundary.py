"""中国国界线：从自然资源部标准地图服务下载的 EPS（CorelDRAW 导出）提取，按图上经纬网配准成经纬度。

用法：python tools/map/standard_map_boundary.py <标准地图.eps> --review GS(2023)2762号 [--out shared/geodata/standard-map]

适用于「中国地图 1:1000万 界线版 有邻国」这类竖版图：南海诸岛画在主图里，带 5° 经纬网。
步骤：
  1. 解析 EPS 对象（路径、填充/描边颜色、线宽、虚线），贝塞尔曲线拆成折线；
  2. 经纬网 = 青色 0.283 细线；纬线每 5°（北回归线校验间距），经线每 5°，交点为控制点；
     用 5 次多项式拟合「经纬度 → 图面坐标」，在稠密网格上反插值得到「图面坐标 → 经纬度」；
     经度的整体偏移用海岸线与 Natural Earth 海岸线的距离确定；
  3. 中国国界 = 黑色 1.13 描边（实线与点划线）中落在中国国界色带（两种浅色填充）内的部分，
     包括陆地国界、界河段与南海断续线；其他国家之间的国界不取。
输出 china-boundary.geojson（MultiLineString，WGS84）与 report.json（审图号、配准残差、与海岸线的距离）。
只抽取界线、不改动走向；成片仍按审图要求标注审图号，改作他用前须确认审图要求。
"""
import argparse
import json
import re
import struct
from pathlib import Path

import numpy as np
from scipy.interpolate import LinearNDInterpolator
from scipy.spatial import cKDTree
from shapely.geometry import LineString, Point, Polygon
from shapely.ops import unary_union
from shapely.prepared import prep

ROOT = Path(__file__).resolve().parents[2]
NE_COAST = ROOT/'shared/geodata/raw/naturalearth/ne_10m_coastline.geojson'
CYAN, BLACK = (1.0, 0.0, 0.0, 0.0), (0.0, 0.0, 0.0, 1.0)
GRAT_W, BORDER_W, COAST_W = 0.28346, 1.13386, 0.34016
BANDS = [(0.302, 0.302, 0.0, 0.0), (0.2, 0.149, 0.0, 0.0)]


def parse(path):
    b = path.read_bytes()
    if b[:4] == bytes.fromhex('c5d0d3c6'):            # DOS EPS binary header
        off, ln = struct.unpack('<II', b[4:12]); b = b[off:off+ln]
    ps = b.decode('latin1').replace('\r\n', '\n').replace('\r', '\n')
    objs = []
    for ch in ps[ps.find('%%EndSetup'):].split('@rax %Note: Object')[1:]:
        cm = r'([\d.]+) ([\d.]+) ([\d.]+) ([\d.]+)\s+create_cmyk_color '
        fill = re.search(cm+'set_solid_fill', ch); outl = re.search(cm+'set_outline', ch)
        w = re.search(r'\n(-?[\d.]+) (-?[\d.]+) (-?[\d.]+) (-?[\d.]+) @w', ch)
        dash = re.search(r'\[([^\]]*)\] [\d.]+ d', ch)
        subs, cur, pt, paint = [], None, None, None
        for line in ch.split('\n'):
            t = line.split()
            if not t: continue
            op = t[-1]
            try: v = [float(x) for x in t[:-1]]
            except ValueError: v = None
            if op in ('F', 'S', 'B', 'N') and len(t) == 1: paint = op; continue
            if v is None: continue
            if op == 'm' and len(v) == 2: cur = [v]; subs.append(cur); pt = v
            elif op in ('l', 'L') and len(v) == 2 and cur is not None: cur.append(v); pt = v
            elif op in ('c', 'C') and len(v) == 6 and cur is not None:
                p0, p1, p2, p3 = (np.array(a) for a in (pt, v[0:2], v[2:4], v[4:6]))
                for s in np.linspace(0, 1, 6)[1:]:
                    cur.append(((1-s)**3*p0+3*(1-s)**2*s*p1+3*(1-s)*s**2*p2+s**3*p3).tolist())
                pt = v[4:6]
        subs = [np.array(s) for s in subs if len(s) >= 2]
        if subs:
            objs.append({'fill': tuple(map(float, fill.groups())) if fill else None,
                         'outline': tuple(map(float, outl.groups())) if outl else None,
                         'width': float(w.group(2)) if w else None, 'dash': dash.group(1).strip() if dash else '',
                         'paint': paint, 'subs': subs})
    return objs


def strokes(objs, colour, width, dashed=None):
    return [s for o in objs if o['paint'] in ('S', 'B') and o['outline'] == colour and abs((o['width'] or 0)-width) < 1e-4
            and (dashed is None or bool(o['dash']) == dashed) for s in o['subs']]


def design(lon, lat, deg=5):
    u, v = (lon-105)/30, (lat-30)/30
    return np.column_stack([u**i*v**j for i in range(deg+1) for j in range(deg+1-i)])


def graticule(objs):
    """Intersections (x, y, meridian index, lat). Parallels and meridians ordered geometrically."""
    lines = [s for s in strokes(objs, CYAN, GRAT_W) if max(np.ptp(s, axis=0)) > 600]
    tropic = [s for o in objs if o['paint'] == 'S' and o['outline'] == CYAN and abs((o['width'] or 0)-GRAT_W) < 1e-4
              and o['dash'] for s in o['subs'] if max(np.ptp(s, axis=0)) > 600]
    lines = [s for s in lines if not any(s is t for t in tropic)]
    par = [s for s in lines if np.ptp(s[:, 0]) > np.ptp(s[:, 1])]
    mer = [s for s in lines if np.ptp(s[:, 1]) >= np.ptp(s[:, 0])]
    cx = np.mean([s[:, 0].mean() for s in par])
    def y_at_centre(s): return np.interp(cx, *s[np.argsort(s[:, 0])].T) if s[:, 0].min() <= cx <= s[:, 0].max() else None
    # parallels: group arcs by their height at the centre (equator may be split in two)
    ys = sorted({round(y_at_centre(s) or np.median(s[:, 1]), 0) for s in par})
    rows, groups = [], []
    for y in ys:
        if groups and y-groups[-1][-1] < 60: groups[-1].append(y)
        else: groups.append([y])
    ty = y_at_centre(tropic[0]) if tropic else None
    spacing = np.median(np.diff([np.mean(g) for g in groups]))
    # tropic of cancer (23.44N) fixes the latitude of the parallels (5-degree steps)
    above = min((np.mean(g) for g in groups if np.mean(g) > ty), key=lambda y: y-ty)
    lat_of_group = {i: 25+5*round((np.mean(g)-above)/spacing) for i, g in enumerate(groups)}
    assert abs((above-ty)/spacing*5-(25-23.44)) < .4, 'tropic of cancer does not fall 1.56 deg below a parallel'
    # meridians ordered west to east by their x at a common height; pieces split for labels share an index
    pts = []
    y_ref = np.median([s[:, 1].mean() for s in mer])
    xs = []
    for s in mer:
        a = s[np.argsort(s[:, 1])]
        xs.append(np.polyval(np.polyfit(a[:, 1], a[:, 0], 1), y_ref))
    k, prev = -1, None
    for i in np.argsort(xs):
        if prev is None or xs[i]-prev > 30: k += 1
        prev = xs[i]
        ml = LineString(mer[i])
        for s in par:
            y = y_at_centre(s) or np.median(s[:, 1])
            gi = next(j for j, g in enumerate(groups) if any(abs(y-v) < 1 for v in g))
            x = ml.intersection(LineString(s))
            for g in getattr(x, 'geoms', [x] if not x.is_empty else []):
                pts.append((g.x, g.y, k, lat_of_group[gi]))
    return np.array(pts)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('eps', type=Path)
    ap.add_argument('--review', required=True, help='图面上的审图号，如 GS(2023)2762号')
    ap.add_argument('--out', type=Path, default=ROOT/'shared/geodata/standard-map')
    a = ap.parse_args()
    objs = parse(a.eps)
    pts = graticule(objs)
    # longitude offset: try each 5-degree assignment, keep the one whose coastline matches Natural Earth
    coast = np.vstack(strokes(objs, CYAN, COAST_W))[::3]
    ne = []
    for f in json.loads(NE_COAST.read_text(encoding='utf-8'))['features']:
        g = f['geometry']
        for line in (g['coordinates'] if g['type'] == 'MultiLineString' else [g['coordinates']]):
            arr = np.array(line)
            if ((arr[:, 0] > 60) & (arr[:, 0] < 150) & (arr[:, 1] > -5) & (arr[:, 1] < 60)).any(): ne.append(arr)
    ne = np.vstack(ne); kx = 111.32*np.cos(np.radians(30))
    tree = cKDTree(np.column_stack([ne[:, 0]*kx, ne[:, 1]*110.57]))
    best = None
    for L0 in range(40, 120, 5):
        lon, lat = L0+5*pts[:, 2], pts[:, 3]
        A = design(lon, lat)
        cx, *_ = np.linalg.lstsq(A, pts[:, 0], rcond=None); cy, *_ = np.linalg.lstsq(A, pts[:, 1], rcond=None)
        res = np.hypot(A@cx-pts[:, 0], A@cy-pts[:, 1])
        GL, GA = np.meshgrid(np.linspace(L0-3, L0+5*pts[:, 2].max()+3, 500), np.linspace(lat.min()-3, lat.max()+3, 500))
        G = design(GL.ravel(), GA.ravel())
        inv = LinearNDInterpolator(np.column_stack([G@cx, G@cy]), np.column_stack([GL.ravel(), GA.ravel()]))
        ll = inv(coast); ll = ll[np.isfinite(ll).all(1)]
        d, _ = tree.query(np.column_stack([ll[:, 0]*kx, ll[:, 1]*110.57]))
        if best is None or np.median(d) < best[0]:
            best = (float(np.median(d)), L0, inv, float(np.sqrt((res**2).mean())), float(np.percentile(d, 90)))
    coast_med, L0, inv, grat_rms, coast_p90 = best
    band = prep(unary_union([Polygon(s).buffer(0) for o in objs if o['paint'] == 'F' and o['fill'] in BANDS
                             for s in o['subs'] if len(s) >= 3]).buffer(1.5))
    lines, dashed = [], 0
    for o in objs:
        if o['paint'] not in ('S', 'B') or o['outline'] != BLACK or abs((o['width'] or 0)-BORDER_W) > 1e-4: continue
        for s in o['subs']:
            probe = s[::max(1, len(s)//20)]
            if np.mean([band.contains(Point(p)) for p in probe]) <= .5: continue
            ll = inv(s)
            if not np.isfinite(ll).all(): continue
            lines.append(np.round(ll, 5).tolist()); dashed += bool(o['dash'])
    a.out.mkdir(parents=True, exist_ok=True)
    fc = {'type': 'FeatureCollection', 'features': [{'type': 'Feature', 'properties': {
        'name': '中国国界（含南海断续线）', 'source': a.eps.name, 'review_number': a.review,
        'note': '自标准地图界线提取并按经纬网配准；未改动走向。'},
        'geometry': {'type': 'MultiLineString', 'coordinates': lines}}]}
    (a.out/'china-boundary.geojson').write_text(json.dumps(fc, ensure_ascii=False), encoding='utf-8')
    total = sum(LineString(l).length for l in lines)
    report = {'source': a.eps.name, 'review_number': a.review, 'central_meridian_check': L0+30,
              'graticule_points': int(len(pts)), 'graticule_rms_units': round(grat_rms, 3),
              'unit_km_at_scale': 'about 3.5 km per EPS unit at 1:1000万',
              'coast_vs_naturalearth_median_km': round(coast_med, 2), 'coast_p90_km': round(coast_p90, 2),
              'segments': len(lines), 'dash_dot_segments': dashed, 'length_deg_sum': round(total, 1),
              'use': '成片标注审图号；国界从第810帧（1949年）起显示。对标准地图内容的再编辑如需公开出版，按地图审核规定办理。'}
    (a.out/'report.json').write_text(json.dumps(report, ensure_ascii=False, indent=1), encoding='utf-8')
    print(json.dumps(report, ensure_ascii=False, indent=1))


if __name__ == '__main__':
    main()

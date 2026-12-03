"""「南海诸岛」附图框的矢量（src/Inset.tsx 画）：凡出现中国全境的全图镜头，左下角加附图框（AUTHORITY §14 第 3 条）。

- 范围：约 105–123°E、2.5–24.5°N（等积方位投影，中心 114°E 13.5°N），竖长方形，比例尺约 1:4000 万（只示意，不标比例尺）。
- 陆地：Natural Earth 10m 中国视角版国家面；中国（含海南、台湾）用清朝色，邻国淡色，均不加国名。
- 断续线：自然资源部标准地图 GS(2023)2762号《中国地图 1∶1000万（界线版）》矢量化结果（shared/geodata/standard-map/china-boundary.geojson）里
  落在海上的线段（离陆地 8 km 以外），不改形状；陆上国界不画（全片不画现代国界）。
- 岛礁：东沙、西沙、中沙、南沙群岛和黄岩岛、曾母暗沙用清朝色小点和名称标出（位置取各群岛主体的大致经纬度，示意）。

输出 src/data/inset.json（坐标为附图框内像素，宽 INSET_W）。
用法：PYTHONIOENCODING=utf-8 python data/build_inset.py
"""

import json
from pathlib import Path

import shapefile
from pyproj import Transformer
from shapely.geometry import box, mapping, shape
from shapely.ops import transform, unary_union

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
REPO = next(p for p in HERE.parents if (p / "tools" / "map").exists())
NE = REPO / "shared" / "geodata" / "raw" / "naturalearth" / "pov_chn_dl" / "ne_10m_admin_0_countries_chn.shp"
LAND = REPO / "shared" / "geodata" / "raw" / "naturalearth" / "ne_10m_land.geojson"
STD = REPO / "shared" / "geodata" / "standard-map" / "china-boundary.geojson"

BOX = (104.5, 2.0, 123.5, 25.0)
CRS = "+proj=laea +lat_0=13.5 +lon_0=114 +R=6371000 +units=m +no_defs"
INSET_W = 260

ISLANDS = [
    ("东沙群岛", 116.73, 20.7, [(116.73, 20.7)]),
    ("西沙群岛", 112.0, 16.6, [(111.7, 16.5), (112.33, 16.83), (112.0, 16.35), (111.6, 16.0)]),
    ("中沙群岛", 114.5, 15.9, [(114.3, 15.9), (114.6, 16.05)]),
    ("黄岩岛", 117.76, 15.15, [(117.76, 15.15)]),
    ("南沙群岛", 114.3, 9.9, [(114.36, 10.38), (115.85, 10.72), (113.85, 8.85), (112.9, 8.65), (114.9, 9.6), (116.1, 9.0), (113.0, 9.9)]),
    ("曾母暗沙", 112.28, 3.97, [(112.28, 3.97)]),
]


def d_of(g, nd=1) -> str:
    out = []
    for p in getattr(g, "geoms", [g]):
        if p.geom_type == "Polygon":
            for ring in [p.exterior, *p.interiors]:
                pts = list(ring.coords)
                out.append("M" + "L".join(f"{x:.{nd}f} {y:.{nd}f}" for x, y in pts) + "Z")
        elif p.geom_type == "LineString":
            out.append("M" + "L".join(f"{x:.{nd}f} {y:.{nd}f}" for x, y in p.coords))
    return "".join(out)


def main():
    fwd = Transformer.from_crs("EPSG:4326", CRS, always_xy=True)
    frame = box(*BOX)
    # 画框：取 BOX 中心经线上下、左右四个边中点的投影范围
    xs, ys = fwd.transform([BOX[0], BOX[2], 114, 114], [13.5, 13.5, BOX[1], BOX[3]])
    x0, x1, y0, y1 = min(xs), max(xs), min(ys), max(ys)
    k = INSET_W / (x1 - x0)
    H = round((y1 - y0) * k)

    def px(x, y, z=None):
        X, Y = fwd.transform(x, y)
        return ((X - x0) * k, (y1 - Y) * k)

    clip_px = box(0, 0, INSET_W, H)
    r = shapefile.Reader(str(NE), encoding="utf-8")
    cn, other = [], []
    for sr in r.iterShapeRecords():
        g = shape(sr.shape.__geo_interface__).buffer(0)
        if not g.intersects(frame):
            continue
        g = g.intersection(frame.buffer(3))
        (cn if sr.record["ADM0_A3"] in ("CHN", "TWN") else other).append(g)
    cn_g = unary_union(cn)
    # 070：台湾、澎湖单列（1895 年以后日本色，src/Inset.tsx 按主图台湾色块的势力上色）
    tw_g = cn_g.intersection(box(119.25, 21.5, 122.5, 25.4))
    cn_g = cn_g.difference(tw_g)
    land = unary_union([shape(f["geometry"]) for f in json.loads(LAND.read_text(encoding="utf-8"))["features"] if shape(f["geometry"]).intersects(frame)])
    land = land.intersection(frame.buffer(3))
    other_g = land.difference(cn_g).difference(tw_g)
    to_px = lambda g: transform(px, g).intersection(clip_px).simplify(0.25)

    std = json.loads(STD.read_text(encoding="utf-8"))["features"]
    near_land = land.buffer(0.08)
    dashes = []
    for f in std:
        g = shape(f["geometry"])
        for seg in getattr(g, "geoms", [g]):
            if not seg.intersects(frame):
                continue
            seg = seg.intersection(frame)
            for s in getattr(seg, "geoms", [seg]):
                if s.geom_type != "LineString" or s.length < 1e-4:
                    continue
                if near_land.contains(s.centroid):
                    continue
                dashes.append(s)
    dash_d = d_of(unary_union([to_px(s) for s in dashes]))
    isl = []
    for name, lx, ly, pts in ISLANDS:
        isl.append({"name": name, "label": [round(v, 1) for v in px(lx, ly)], "dots": [[round(v, 1) for v in px(x, y)] for x, y in pts]})
    out = {
        "w": INSET_W,
        "h": H,
        "china": d_of(to_px(cn_g)),
        "tw": d_of(to_px(tw_g)),
        "other": d_of(to_px(other_g)),
        "dash": dash_d,
        "islands": isl,
        "_note": "南海诸岛附图框：陆地 Natural Earth 10m 中国视角版；断续线取自然资源部标准地图 GS(2023)2762号矢量化结果，海上部分原样",
    }
    (ROOT / "src" / "data" / "inset.json").write_text(json.dumps(out, ensure_ascii=False), encoding="utf-8")
    print(f"inset {INSET_W}x{H}, dashes {len(dashes)}")


if __name__ == "__main__":
    main()

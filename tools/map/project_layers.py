"""把矢量图层投影到底图像素坐标，输出给 Remotion 用的 JSON（SVG path 字符串）。

投影只认 basemap.meta.json，保证与底图严丝合缝。

- 河流、海岸线：自动取 Natural Earth，按画面范围裁剪
- --polygons：疆域面。按 properties.priority 从小到大依次扣除已占区域（避免重叠），再裁剪到陆地
- --points：点（都城等），输出像素坐标
- --lines：路线，做 Catmull-Rom 平滑后输出
- --seeds + --extent：按种子点（城市）把 extent 范围内的陆地划成互不重叠的分区（带噪声扰动的 Voronoi，
  边界自然弯曲），输出分区面和相邻分区之间的共享边。用于「势力按分区易手」的动画
- --hydro：时代河道 / 运河（替换现代河道的部分），同样平滑输出；--river-mask 里的面会把指定名字的
  现代河流挖掉，并隐藏指定名字的湖泊（例如元末黄河夺淮时，现代黄河下游和洪泽湖都不存在）

用法：
  python project_layers.py --meta <basemap.meta.json> --out <map.json>
      [--polygons a.geojson] [--points b.geojson] [--lines c.geojson] [--river-rank 6]
      [--seeds s.geojson --extent e.geojson [--zones z.geojson]] [--hydro h.geojson] [--river-mask m.geojson]
"""

import argparse
import json
from pathlib import Path

import numpy as np
from pyproj import Transformer
import shapely
from rasterio import features
from scipy.ndimage import gaussian_filter
from shapely.geometry import box, shape
from shapely.ops import linemerge, unary_union

NE_DIR = Path(__file__).resolve().parents[2] / "shared" / "geodata" / "raw" / "naturalearth"


class Projector:
    def __init__(self, meta: dict):
        self.tr = Transformer.from_crs("EPSG:4326", meta["crs"], always_xy=True)
        self.x0, self.y0, self.x1, self.y1 = meta["bounds"]
        self.w, self.h = meta["width"], meta["height"]

    def px(self, lon, lat):
        x, y = self.tr.transform(lon, lat)
        x, y = np.asarray(x), np.asarray(y)
        return (x - self.x0) / (self.x1 - self.x0) * self.w, (self.y1 - y) / (self.y1 - self.y0) * self.h

    def geom(self, g):
        return shapely.transform(g, lambda a: np.column_stack(self.px(a[:, 0], a[:, 1])))


def load(path: Path):
    return json.loads(path.read_text(encoding="utf-8"))["features"]


def fmt(v: float) -> str:
    return f"{v:.1f}".rstrip("0").rstrip(".")


def ring_d(coords, close: bool) -> str:
    pts = list(coords)
    if len(pts) < 2:
        return ""
    d = "M" + " L".join(f"{fmt(x)} {fmt(y)}" for x, y in pts)
    return d + ("Z" if close else "")


def geom_d(g) -> str:
    gt = g.geom_type
    if gt == "Polygon":
        return "".join(ring_d(r.coords, True) for r in [g.exterior, *g.interiors])
    if gt == "LineString":
        return ring_d(g.coords, False)
    if gt.startswith("Multi") or gt == "GeometryCollection":
        return "".join(geom_d(p) for p in g.geoms)
    return ""


def smooth_d(pts) -> str:
    """Catmull-Rom → 三次贝塞尔。"""
    pts = [np.array(p) for p in pts]
    d = f"M{fmt(pts[0][0])} {fmt(pts[0][1])}"
    for i in range(len(pts) - 1):
        p0 = pts[i - 1] if i > 0 else pts[i]
        p1, p2 = pts[i], pts[i + 1]
        p3 = pts[i + 2] if i + 2 < len(pts) else p2
        c1 = p1 + (p2 - p0) / 6
        c2 = p2 - (p3 - p1) / 6
        d += f" C{fmt(c1[0])} {fmt(c1[1])} {fmt(c2[0])} {fmt(c2[1])} {fmt(p2[0])} {fmt(p2[1])}"
    return d


def chaikin(p: np.ndarray, n: int = 3) -> np.ndarray:
    """Chaikin 角切平滑，首尾两点不动（分区边的端点是三区交汇点，动了会和别的边脱开）。"""
    for _ in range(n):
        if len(p) < 3:
            break
        q = np.empty((2 * (len(p) - 1), 2))
        q[0::2] = 0.75 * p[:-1] + 0.25 * p[1:]
        q[1::2] = 0.25 * p[:-1] + 0.75 * p[1:]
        p = np.vstack([p[:1], q, p[-1:]])
    return p


def build_regions(pj: Projector, meta: dict, land, seeds: list, extent, scale: int, warp_km: float, zones: list = (),
                  coast=None):
    """coast：用来裁海岸的陆地面（底图像素坐标），传与海岸描边同一份简化，色块边缘和描边重合；默认 land。"""
    coast = land if coast is None else coast
    """带域扭曲（domain warp）的 Voronoi 分区，在 1/scale 分辨率的栅格上计算，保证分区之间无缝无叠。
    zones：分隔带（经纬度面）。带内的像素只划给带内的种子点，带外的只划给带外的，分区边界因此沿带的边缘走
    （例如以长江为界时，北岸沿江不会被南岸城市划走）。"""
    W, H = meta["width"] // scale, meta["height"] // scale
    sx, sy = pj.px(np.array([f["geometry"]["coordinates"][0] for f in seeds]),
                   np.array([f["geometry"]["coordinates"][1] for f in seeds]))
    sx, sy = np.asarray(sx) / scale, np.asarray(sy) / scale

    rng = np.random.default_rng(7)

    def field(sigma):
        n = gaussian_filter(rng.standard_normal((H, W)).astype(np.float32), sigma)
        return n / n.std()

    cell_km = meta["metersPerPixel"] * scale / 1000
    amp = warp_km / cell_km
    big, small = 120 / cell_km, 35 / cell_km
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    X = xx + amp * (field(big) + 0.35 * field(small))
    Y = yy + amp * (field(big) + 0.35 * field(small))
    shrink = lambda g: shapely.transform(g, lambda a: a / scale)
    zone_px = np.zeros((H, W), dtype=np.int32)
    zone_seed = np.zeros(len(seeds), dtype=np.int32)
    for k, z in enumerate(zones, start=1):
        zone_px[features.rasterize([shrink(pj.geom(z))], out_shape=(H, W), fill=0, default_value=1).astype(bool)] = k
        for i, f in enumerate(seeds):
            if z.contains(shape(f["geometry"])):
                zone_seed[i] = k
    best = np.full((H, W), np.inf, dtype=np.float32)
    label = np.zeros((H, W), dtype=np.int32)
    for i, (x, y) in enumerate(zip(sx, sy)):
        d = (X - x) ** 2 + (Y - y) ** 2
        m = (d < best) & (zone_px == zone_seed[i])
        best[m] = d[m]
        label[m] = i
    del X, Y, best

    # 栅格描出的边界是台阶（一级 = 底图 scale 个像素），推近后看得见锯齿。所以：
    # 1. 只按 extent 掩膜描边，不和陆地相交：分区一直延伸到海里，海岸处不被栅格切出台阶；
    # 2. 分区边界打断成「节点到节点」的边，逐条 Chaikin 平滑（端点不动），再围回多边形——相邻分区共用同一条边，无缝无叠；
    # 3. 最后和矢量陆地（与海岸描边同一份简化）求交，色块的海岸和底图海岸完全吻合
    ext_px = pj.geom(extent)
    mask = features.rasterize([shrink(ext_px).buffer(3)], out_shape=(H, W), fill=0, default_value=1).astype(bool)
    parts: dict[int, list] = {}
    for geom, v in features.shapes(label, mask=mask, connectivity=4):
        parts.setdefault(int(v), []).append(shape(geom))
    ids = sorted(parts)
    grow = lambda g: shapely.transform(g, lambda a: a * scale)
    cells = [grow(g) for g in shapely.coverage_simplify([unary_union(parts[i]) for i in ids], tolerance=1.2)]

    net = linemerge(unary_union([c.boundary for c in cells]))
    smooth = [shapely.LineString(chaikin(np.asarray(l.coords))).simplify(0.6) for l in getattr(net, "geoms", [net])]
    pieces = list(shapely.polygonize(smooth).geoms)
    tree = shapely.STRtree(cells)
    owned: dict[int, list] = {}
    for p in pieces:
        pt = p.representative_point()
        hit = [k for k in tree.query(pt) if cells[k].covers(pt)]
        if hit:
            owned.setdefault(hit[0], []).append(p)
    area = coast.intersection(ext_px)

    regions, by_id = [], {}
    for k, i in enumerate(ids):
        if k not in owned:
            continue
        try:
            g = shapely.make_valid(unary_union(owned[k]).intersection(area))
        except shapely.errors.GEOSException:
            # 个别平滑后的小块自相交（036 东北亚 2026-10-26），修好再合并
            g = shapely.make_valid(unary_union([shapely.make_valid(p) for p in owned[k]]).intersection(area))
        g = unary_union([p for p in getattr(g, "geoms", [g]) if p.geom_type in ("Polygon", "MultiPolygon")])
        if g.is_empty:
            continue
        props = seeds[i]["properties"]
        by_id[props["id"]] = g
        # core：最大一块的范围。一个分区可能含好几个小岛，前端按 core 判断要不要画小岛圆点
        core = max(getattr(g, "geoms", [g]), key=lambda q: q.area)
        regions.append({**props, "d": geom_d(g), "seed": [float(sx[i] * scale), float(sy[i] * scale)],
                        "bbox": list(g.bounds), "core": [round(v, 1) for v in core.bounds]})
    edges = []
    keys = list(by_id)
    for a in range(len(keys)):
        for b in range(a + 1, len(keys)):
            ga, gb = by_id[keys[a]], by_id[keys[b]]
            if not ga.envelope.intersects(gb.envelope):
                continue
            shared = ga.boundary.intersection(gb.boundary)
            lines = [g for g in getattr(shared, "geoms", [shared])
                     if g.geom_type in ("LineString", "MultiLineString") and not g.is_empty]
            if not lines:
                continue
            merged = unary_union(lines)
            if merged.geom_type == "MultiLineString":
                merged = linemerge(merged)
            if merged.length > 2:
                edges.append({"a": keys[a], "b": keys[b], "d": geom_d(merged)})
    # 羽化遮罩：离 extent 外缘越近越透明（外缘只出现在陆地内部，不画出清晰边线）；海岸处不受影响
    from scipy.ndimage import distance_transform_edt
    inside = features.rasterize([shrink(pj.geom(extent))], out_shape=(H, W), fill=0, default_value=1)
    fade = distance_transform_edt(inside) * cell_km
    return regions, edges, fade


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--meta", type=Path, required=True)
    ap.add_argument("--out", type=Path, required=True)
    ap.add_argument("--polygons", type=Path)
    ap.add_argument("--points", type=Path)
    ap.add_argument("--lines", type=Path)
    ap.add_argument("--seeds", type=Path)
    ap.add_argument("--extent", type=Path)
    ap.add_argument("--region-scale", type=int, default=4, help="分区栅格相对底图的缩小倍数")
    ap.add_argument("--region-warp-km", type=float, default=45, help="分区边界的弯曲幅度")
    ap.add_argument("--zones", type=Path, help="分区分隔带（面），带内外的分区互不越界")
    ap.add_argument("--region-fade", type=Path, help="输出分区羽化遮罩 PNG（灰度，与底图同比例）")
    ap.add_argument("--region-fade-km", type=float, default=250)
    ap.add_argument("--hydro", type=Path)
    ap.add_argument("--river-mask", type=Path)
    ap.add_argument("--river-rank", type=int, default=6, help="Natural Earth scalerank 上限，越大河流越多")
    args = ap.parse_args()

    meta = json.loads(args.meta.read_text(encoding="utf-8"))
    pj = Projector(meta)
    frame = box(0, 0, meta["width"], meta["height"]).buffer(50)
    tol = 0.6  # 像素级简化容差

    w, e, s, n = meta["frameLonLat"]
    geo_frame = box(w - 15, s - 10, e + 15, n + 10)
    # make_valid：画面很大时（欧亚大陆整块投影），投影后的多边形可能自相交，直接合并会报 TopologyException
    land = unary_union([
        shapely.make_valid(pj.geom(g.intersection(geo_frame)))
        for g in (shape(f["geometry"]) for f in load(NE_DIR / "ne_10m_land.geojson"))
        if g.intersects(geo_frame)
    ]).intersection(frame)

    out: dict = {"width": meta["width"], "height": meta["height"], "metersPerPixel": meta["metersPerPixel"]}

    river_cut: dict[str, list] = {}
    hidden_lakes: set[str] = set()
    if args.river_mask:
        for f in load(args.river_mask):
            g = shape(f["geometry"])
            for name in f["properties"].get("rivers", []):
                river_cut.setdefault(name, []).append(g)
            hidden_lakes.update(f["properties"].get("lakes", []))

    rivers = []
    for f in load(NE_DIR / "ne_10m_rivers_lake_centerlines.geojson"):
        p = f["properties"]
        if p.get("scalerank", 99) > args.river_rank or p.get("featurecla") != "River":
            continue
        g = shape(f["geometry"])
        if not g.intersects(geo_frame):
            continue
        for cut in river_cut.get(p.get("name"), []):
            g = g.difference(cut)
        if g.is_empty:
            continue
        g = pj.geom(g.intersection(geo_frame)).intersection(frame).simplify(tol)
        if not g.is_empty:
            rivers.append({"name": p.get("name_zh") or p.get("name"), "rank": p["scalerank"], "d": geom_d(g)})
    out["rivers"] = rivers

    lakes = []
    for f in load(NE_DIR / "ne_10m_lakes.geojson"):
        if f["properties"].get("name") in hidden_lakes:
            continue
        g = shape(f["geometry"])
        if g.intersects(geo_frame):
            g = pj.geom(g.intersection(geo_frame)).intersection(frame).simplify(tol)
            if not g.is_empty:
                lakes.append(geom_d(g))
    out["lakes"] = lakes
    out["coast"] = geom_d(land.boundary.simplify(tol))

    if args.polygons:
        feats = sorted(load(args.polygons), key=lambda f: f["properties"].get("priority", 0))
        taken = None
        polys = []
        clipped = []
        for f in feats:
            g = pj.geom(shape(f["geometry"]))
            if taken is not None:
                g = g.difference(taken)
            taken = g if taken is None else taken.union(g)
            g = g.intersection(land).simplify(tol)
            clipped.append(g)
            props = f["properties"]
            lx, ly = pj.px(*props["label"]) if "label" in props else (g.representative_point().x, g.representative_point().y)
            polys.append({**props, "d": geom_d(g), "labelXY": [float(lx), float(ly)], "bbox": list(g.bounds)})
        out["polygons"] = polys
        # 全部疆域合并后的外轮廓（统一后描边用）
        # 先膨胀再收缩，闭合各国之间的细缝；去掉内部空洞；再贴合海岸线
        close = 40
        merged = unary_union([c.buffer(close) for c in clipped]).buffer(-close)
        parts = getattr(merged, "geoms", [merged])
        filled = unary_union([shapely.Polygon(pg.exterior) for pg in parts if pg.area > 0])
        out["outline"] = geom_d(filled.intersection(land).simplify(tol))

    if args.seeds:
        extent = unary_union([shape(f["geometry"]) for f in load(args.extent)]) if args.extent else geo_frame
        zones = [shape(f["geometry"]) for f in load(args.zones)] if args.zones else []
        regions, edges, fade = build_regions(pj, meta, land, load(args.seeds), extent, args.region_scale,
                                             args.region_warp_km, zones, coast=land.simplify(tol))
        out["regions"], out["regionEdges"] = regions, edges
        if args.region_fade:
            from PIL import Image
            alpha = np.clip(fade / args.region_fade_km, 0, 1)
            Image.fromarray((alpha * 255).astype(np.uint8)).save(args.region_fade)
            print(f"wrote {args.region_fade}")
        print(f"{len(regions)} regions, {len(edges)} shared edges")

    if args.hydro:
        hydro = []
        for f in load(args.hydro):
            xs, ys = pj.px(*zip(*f["geometry"]["coordinates"]))
            hydro.append({**f["properties"], "d": smooth_d(list(zip(xs.tolist(), ys.tolist())))})
        out["hydro"] = hydro

    if args.points:
        pts = []
        for f in load(args.points):
            x, y = pj.px(*f["geometry"]["coordinates"])
            pts.append({**f["properties"], "xy": [float(x), float(y)]})
        out["points"] = pts

    if args.lines:
        lines = []
        for f in load(args.lines):
            xs, ys = pj.px(*zip(*f["geometry"]["coordinates"]))
            pts = list(zip(xs.tolist(), ys.tolist()))
            lines.append({**f["properties"], "d": smooth_d(pts), "start": list(pts[0]), "end": list(pts[-1]),
                          "bbox": [min(xs), min(ys), max(xs), max(ys)]})
        out["lines"] = lines

    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(out, ensure_ascii=False), encoding="utf-8")
    print(f"wrote {args.out} ({args.out.stat().st_size / 1e6:.2f} MB): "
          f"{len(rivers)} rivers, {len(lakes)} lakes, {len(out.get('polygons', []))} polygons")


if __name__ == "__main__":
    main()

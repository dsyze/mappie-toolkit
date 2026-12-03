"""地图上的叠加面（不参与分区着色）：S02 二十二行省省界描金（示意，分三组依次亮起）；S31 独立各省描边亮一圈。
投影到底图，输出 src/data/areas.json，由 src/AreasLayer.tsx 画出。project() 拷自 087。

改完重跑：PYTHONIOENCODING=utf-8 python data/build_overlays.py（在 build_data.py 之后；sh scripts/rebuild.sh 会跑）

省界合规（script.md「地图合规」：不画现代国界）：行省面按今省级区划拼合（build/provs.json，data/build_data.py 写出），示意；
描线只留省与省之间的线：贴着中国面外缘（陆上国界和海岸）25 km 以内的部分全部剪掉。
"""

import json
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
REPO = next(p for p in HERE.parents if (p / "tools" / "map").exists())
sys.path.insert(0, str(REPO / "tools" / "map"))
sys.path.insert(0, str(HERE))
from project_layers import Projector, geom_d  # noqa: E402
from timing import vf  # noqa: E402

from shapely.geometry import LineString, shape  # noqa: E402
from shapely.ops import unary_union  # noqa: E402

GOLD = "#f0cf7a"
GM = "#86d0c2"
PROVS = json.loads((ROOT / "build" / "provs.json").read_text(encoding="utf-8"))
INNER18 = ["zl", "sd", "hn", "sx", "shx", "gs", "js", "ah", "zj", "jx", "fj", "hb", "hun", "gd", "gx", "yn", "gz", "sc"]
NE3 = ["ft", "jl", "hl"]
INDEP = ["hb", "hun", "shx", "jx", "sx", "yn", "gz", "zj", "js", "gx", "ah", "gd", "fj", "sc"]


def zone(*ids):
    z = json.loads((HERE / "zones.geojson").read_text(encoding="utf-8"))["features"]
    return unary_union([shape(f["geometry"]) for f in z if f["properties"]["id"] in ids])


def rings(keys):
    out = []
    for k in keys:
        g = shape(PROVS[k])
        for p in getattr(g, "geoms", [g]):
            if p.area > 0.05:
                out.append(LineString(p.exterior.coords))
    return unary_union(out)


def items():
    china = zone(*PROVS.keys(), "fan")
    cut = china.boundary.buffer(0.25)
    a0, a1 = vf("S02", "当时的中国"), vf("S02", "内地十八个省")
    b0 = vf("S02", "加上东北三省")
    c0 = vf("S02", "和新疆")
    e = vf("S02", "一共二十二个行省")
    lines = lambda keys: rings(keys).difference(cut)
    return [
        {"id": "prov18", "scene": "S02", "kind": "outline", "color": GOLD, "opacity": 0.8, "at": [a0, a1], "geom": lines(INNER18)},
        {"id": "prov3", "scene": "S02", "kind": "outline", "color": GOLD, "opacity": 0.8, "at": [b0, b0 + 0.04], "geom": lines(NE3)},
        {"id": "provxj", "scene": "S02", "kind": "outline", "color": GOLD, "opacity": 0.8, "at": [c0, min(c0 + 0.04, e)], "geom": lines(["xj"])},
        # S31 独立各省描边（革命方描线色），亮一圈
        {"id": "indep31", "scene": "S31", "kind": "outline", "color": GM, "opacity": 0.85,
         "at": [vf("S31", "中华民国临时政府成立"), vf("S31", "中华民国临时政府成立") + 0.05], "geom": lines(INDEP)},
    ]


def project(meta_path, out_path, its):
    pj = Projector(json.loads(meta_path.read_text(encoding="utf-8")))
    res = []
    for it in its:
        r = {k: v for k, v in it.items() if k not in ("geom", "lxy", "pts") and v is not None}
        g = pj.geom(it["geom"]).simplify(0.3)
        if g.is_empty:
            continue
        if it["kind"] in ("outline", "river"):
            parts = getattr(g, "geoms", [g])
            r["d"] = " ".join(geom_d(type(p)(p.exterior)) if hasattr(p, "exterior") else geom_d(p) for p in parts)
        else:
            r["d"] = geom_d(g)
        r["bbox"] = [round(v, 1) for v in g.bounds]
        res.append(r)
    out_path.write_text(json.dumps(res, ensure_ascii=False), encoding="utf-8")
    print(out_path.name, len(res), f"{out_path.stat().st_size / 1e3:.0f} KB")


if __name__ == "__main__":
    project(ROOT / "build" / "basemap.meta.json", ROOT / "src" / "data" / "areas.json", items())

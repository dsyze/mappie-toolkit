"""生成 071 辛亥革命的 GeoJSON 数据（分区种子点、分隔带、地名、路线、着色范围）。

改表后重跑：PYTHONIOENCODING=utf-8 python data/build_data.py（或 sh scripts/rebuild.sh）
坐标为经度、纬度。底图引用 067「中国全境」（硬链接）。骨架拷自 087 / 070，分区、地名、路线按本期 script.md 重写。
时刻：vw(场景, 句子, 句子) 按旁白里这句话的位置换算成本场比例（data/timing.py：按字幕时刻），配音改了重跑即可。

分区（script.md 头部「地图合规」「阵营色」）：
- 全片不画国界线，只有色块。中国 = Natural Earth 5.1.1 中国视角版国家面（藏南、阿克赛钦在面里）+ 蒙古国 + 图瓦 + 钓鱼岛。
- 二十二行省（示意）：按今天的省级区划（Natural Earth admin-1）拼成 1911 年的行省，和中国视角版国家面相交：
    直隶 = 河北 + 北京 + 天津；江苏 = 江苏 + 上海；广东 = 广东 + 海南；四川 = 四川 + 重庆；甘肃 = 甘肃 + 宁夏；
    奉天 = 辽宁；吉林；黑龙江；其余同名。内蒙古、青海、西藏、外蒙古、唐努乌梁海和剩下的边角（藏南、阿克赛钦等）并成一块 fan（藩部，示意）。
  不是 1911 年的实际省界（例如热河、察哈尔、川边都没有单列），只作「宣布独立」逐省换色的示意，script.md 已写明。
- 台湾（tw）：日本色淡铺（jpl），全片不变；钓鱼岛不随台湾，留在中国面里（script.md）。
- 俄国（ru）：俄罗斯（去图瓦）+ 中亚五国，淡铺，不加标签，图例不列（script.md：俄国只出指向标签）。
- 其余邻国一律淡色（nb），不加标签。香港、澳门、各租借地本期不着色（已定第 5 项）。

易手：各省宣布独立换革命方青绿（gm）；S03 回到 1905 年时湖北退回；S23 山东换色后又退回（own2）；
S36 清帝退位，仍是清朝色的各块换浅中性色（pq）；S39 革命方各省也淡成浅中性色。

势力键（与 src/story.ts 一致）：
  qg 清朝  qgf 帕米尔  qj 清军 / 北洋军（兵种框）  gm 革命方  pq 退位以后（浅中性色）  jp 日本  jpl 台湾（日本统治）
  ru 俄国  nb 邻国  neu 中性灰  gold 金色  other 不上色
路线前缀见 src/map/MapLayer.tsx 的 styleOf。
"""

import json
import math
import sys
from pathlib import Path

import shapefile
from shapely.geometry import Point, Polygon, box, mapping, shape
from shapely.ops import unary_union

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
sys.path.insert(0, str(HERE))
from timing import vf, vw  # noqa: E402

REPO = next(p for p in HERE.parents if (p / "tools" / "map").exists())
NE_DIR = REPO / "shared" / "geodata" / "raw" / "naturalearth"
NE = NE_DIR / "pov_chn_dl" / "ne_10m_admin_0_countries_chn.shp"
NE1 = NE_DIR / "admin1" / "ne_10m_admin_1_states_provinces.shp"

SCENES = [f"S{i:02d}" for i in range(1, 40)]
FRAME = (44.0, 4.0, 166.0, 62.0)
DIAOYU_BOX = box(123.3, 25.6, 123.8, 26.0)
TAIWAN_BOX = box(119.25, 21.5, 122.5, 25.4)
PAMIR_BOX = box(72.8, 36.5, 75.5, 39.6)

# 1911 年行省（示意）：键 → (名称, 今省级区划, 种子点)。顺序 = 同一场里换色的先后（src/map/owners.ts 按种子顺序错开）：照旁白的先后排
PROVS = {
    "hb": ("湖北", ["Hubei"], (112.3, 31.0)),
    "hun": ("湖南", ["Hunan"], (111.7, 27.6)),
    "shx": ("陕西", ["Shaanxi"], (108.9, 35.0)),
    "jx": ("江西", ["Jiangxi"], (115.8, 27.6)),
    "sx": ("山西", ["Shanxi"], (112.3, 37.6)),
    "yn": ("云南", ["Yunnan"], (101.5, 24.8)),
    "gz": ("贵州", ["Guizhou"], (106.7, 26.8)),
    "zj": ("浙江", ["Zhejiang"], (120.1, 29.2)),
    "js": ("江苏", ["Jiangsu", "Shanghai"], (119.5, 33.0)),
    "gx": ("广西", ["Guangxi"], (108.8, 23.8)),
    "ah": ("安徽", ["Anhui"], (117.2, 31.8)),
    "gd": ("广东", ["Guangdong", "Hainan"], (113.4, 23.4)),
    "fj": ("福建", ["Fujian"], (118.2, 26.1)),
    "sd": ("山东", ["Shandong"], (118.0, 36.3)),
    "sc": ("四川", ["Sichuan", "Chongqing"], (104.0, 30.4)),
    "zl": ("直隶", ["Hebei", "Beijing", "Tianjin"], (115.5, 38.6)),
    "hn": ("河南", ["Henan"], (113.6, 34.0)),
    "gs": ("甘肃", ["Gansu", "Ningxia"], (103.8, 36.2)),
    "xj": ("新疆", ["Xinjiang"], (85.0, 41.5)),
    "ft": ("奉天", ["Liaoning"], (122.8, 41.6)),
    "jl": ("吉林", ["Jilin"], (126.0, 43.6)),
    "hl": ("黑龙江", ["Heilongjiang"], (127.5, 47.5)),
}
INNER18 = ["zl", "sd", "hn", "sx", "shx", "gs", "js", "ah", "zj", "jx", "fj", "hb", "hun", "gd", "gx", "yn", "gz", "sc"]
NE3 = ["ft", "jl", "hl"]
# 独立的场次（script.md S19–S23；S01 钩子里湖北先换、S03 回到 1905 年退回、S11 再换）
INDEP = {"hun": "S19", "shx": "S19", "jx": "S20", "sx": "S20", "yn": "S20", "gz": "S21", "zj": "S21", "js": "S21",
         "gx": "S22", "ah": "S22", "gd": "S22", "fj": "S22", "sc": "S23"}


def load_land():
    feats = json.loads((NE_DIR / "ne_10m_land.geojson").read_text(encoding="utf-8"))["features"]
    frame = box(*FRAME)
    return unary_union([shape(f["geometry"]).intersection(frame) for f in feats if shape(f["geometry"]).intersects(frame)])


def load_countries() -> dict:
    r = shapefile.Reader(str(NE), encoding="utf-8")
    polys: dict = {}
    frame = box(*FRAME)
    for sr in r.iterShapeRecords():
        geom = shape(sr.shape.__geo_interface__).buffer(0)
        if not geom.intersects(frame):
            continue
        polys.setdefault(sr.record["ADM0_A3"], []).append(geom.intersection(frame))
    return {k: unary_union(v) for k, v in polys.items()}


_A1 = None


def admin1(a3: str, names) -> object:
    global _A1
    if _A1 is None:
        r = shapefile.Reader(str(NE1), encoding="utf-8")
        _A1 = [(sr.record["adm0_a3"], sr.record["name"], shape(sr.shape.__geo_interface__).buffer(0)) for sr in r.iterShapeRecords()
               if sr.record["adm0_a3"] in ("CHN", "RUS", "TJK")]
    gs = [g for a, n, g in _A1 if a == a3 and n in names]
    if not gs:
        raise SystemExit(f"找不到 {a3} {names}")
    return unary_union(gs)


def zones_of(c: dict, land) -> dict:
    tuva = admin1("RUS", ["Tuva"]).intersection(c["RUS"])
    gbao = admin1("TJK", ["Gorno-Badakhshan"]).intersection(c["TJK"]).intersection(PAMIR_BOX)
    dy = land.intersection(DIAOYU_BOX)
    tw = unary_union([c["CHN"], c.get("TWN", Polygon())]).intersection(TAIWAN_BOX)
    cn_all = unary_union([c["CHN"], c["MNG"], tuva, dy]).difference(tw)
    provs = {}
    taken = Polygon()
    for k, (name, names, _) in PROVS.items():
        g = admin1("CHN", names).intersection(cn_all).difference(taken)
        # 去掉零碎小块
        parts = [p for p in getattr(g, "geoms", [g]) if p.area > 0.02]
        g = unary_union(parts)
        provs[k] = g
        taken = taken.union(g)
    fan = cn_all.difference(taken)
    ru = unary_union([c["RUS"].difference(tuva), c["KAZ"], c["KGZ"], c["UZB"], c["TKM"], c["TJK"].difference(gbao)])
    nb = land.difference(unary_union([cn_all, tw, ru, gbao]))
    sea = box(*FRAME).difference(unary_union([land, cn_all, tw, ru, gbao]))
    z = {"rest": ("海面", sea), "tw": ("台湾", tw)}
    for k in PROVS:
        z[k] = (PROVS[k][0], provs[k])
    z |= {"fan": ("藩部（示意）", fan), "pm": ("帕米尔", gbao), "ru": ("俄国", ru), "nb": ("邻国", nb)}
    return {k: (n, g) for k, (n, g) in z.items() if not g.is_empty}


def grid_in(poly, step, ox=0.0, oy=0.0):
    x0, y0, x1, y1 = poly.bounds
    pts = []
    y = math.floor(y0 / step) * step + oy
    while y <= y1:
        x = math.floor(x0 / step) * step + ox
        while x <= x1:
            p = Point(x, y)
            if poly.contains(p):
                pts.append((round(x, 3), round(y, 3)))
            x += step
        y += step
    return pts


STEP = {"fan": 6.0, "ru": 8.0, "nb": 8.0}
INITIAL = {"rest": "other", "tw": "jpl", "fan": "qg", "pm": "qgf", "ru": "ru", "nb": "nb"} | {k: "qg" for k in PROVS} | {"hb": "qg"}


def history() -> dict:
    h: dict = {}
    # 湖北：S01 钩子「第二天，起义军占了武昌全城」换色，S03 回到 1905 年退回，S11 再换
    h["hb"] = [("S01", "gm"), ("S03", "qg"), ("S11", "gm"), ("S39", "pq")]
    for k, sc in INDEP.items():
        h[k] = [(sc, "gm"), ("S39", "pq")]
    # 山东：S23 宣布独立、十几天后取消（own2）
    h["sd"] = [("S23", "gm"), ("S23", "qg"), ("S36", "pq")]
    # 清帝退位：仍是清朝色的各块换浅中性色
    for k in ["zl", "hn", "gs", "xj", "ft", "jl", "hl", "fan"]:
        h[k] = [("S36", "pq")]
    return h


HISTORY = history()
FIXED_SEED = {k: v[2] for k, v in PROVS.items()} | {"tw": (121.0, 23.8)}


def seeds_for(z: dict) -> list:
    seeds = []
    for k, (name, poly) in z.items():
        if k in STEP:
            st = STEP[k]
            pts = grid_in(poly, st, st / 2, st / 2)
            for g in getattr(poly, "geoms", [poly]):
                if g.area > 0.5 and not any(g.contains(Point(p)) for p in pts):
                    q = g.representative_point()
                    pts.append((round(q.x, 3), round(q.y, 3)))
        elif k in FIXED_SEED:
            p = FIXED_SEED[k]
            big = max(getattr(poly, "geoms", [poly]), key=lambda g: g.area)
            if not big.contains(Point(p)):
                q = big.representative_point()
                print(f"  {k} 的种子 {p} 不在主体里，改用 {q.x:.2f},{q.y:.2f}")
                p = (round(q.x, 3), round(q.y, 3))
            pts = [p]
        else:
            q = poly.representative_point() if poly.geom_type != "MultiPolygon" else max(poly.geoms, key=lambda g: g.area).representative_point()
            pts = [(round(q.x, 3), round(q.y, 3))]
        pts.sort(key=lambda q: q[1])
        for i, (x, y) in enumerate(pts):
            seeds.append((f"{k}{i:04d}", name, x, y, INITIAL[k], HISTORY.get(k, [])))
    return seeds


# —— 地名 ——（id, 名称, 经度, 纬度, 类型）：city / battle / sea（不打点；prov_ 开头是省名）/ camp（锚点，不显示）。名称按 1911–1912 年
PLACES = [
    # 武汉三镇（点位示意，三镇相距约 5 km）
    ("wuchang", "武昌", 114.31, 30.55, "city"),
    ("hankou", "汉口", 114.28, 30.60, "city"),
    ("hanyang", "汉阳", 114.25, 30.555, "city"),
    ("chuwangtai", "楚望台", 114.305, 30.528, "battle"),
    ("baoshanli", "宝善里", 114.295, 30.597, "battle"),
    ("liujiamiao", "刘家庙", 114.335, 30.645, "battle"),
    ("dazhimen", "大智门", 114.29, 30.618, "battle"),
    ("arsenal", "汉阳兵工厂", 114.255, 30.565, "battle"),
    ("xiaogan", "孝感", 113.92, 30.92, "city"),
    ("xinyang", "信阳", 114.07, 32.13, "city"),
    ("zhangde", "彰德", 114.35, 36.10, "city"),
    # 北方
    ("beijing", "北京", 116.40, 39.90, "city"),
    ("tianjin", "天津", 117.20, 39.13, "city"),
    ("baoding", "保定", 115.46, 38.87, "city"),
    ("luanzhou", "滦州", 118.70, 39.74, "city"),
    ("shijiazhuang", "石家庄", 114.51, 38.04, "city"),
    ("jinan", "济南", 117.00, 36.67, "city"),
    ("taiyuan", "太原", 112.55, 37.87, "city"),
    ("xian", "西安", 108.94, 34.27, "city"),
    ("xuzhou", "徐州", 117.18, 34.26, "city"),
    # 南方
    ("changsha", "长沙", 112.94, 28.23, "city"),
    ("jiujiang", "九江", 116.00, 29.71, "city"),
    ("nanchang", "南昌", 115.89, 28.68, "city"),
    ("kunming", "昆明", 102.71, 25.04, "city"),
    ("guiyang", "贵阳", 106.71, 26.58, "city"),
    ("shanghai", "上海", 121.47, 31.23, "city"),
    ("hangzhou", "杭州", 120.16, 30.27, "city"),
    ("suzhou", "苏州", 120.62, 31.30, "city"),
    ("nanjing", "南京", 118.78, 32.06, "city"),
    ("zhenjiang", "镇江", 119.45, 32.20, "city"),
    ("tianbao", "天堡城", 118.86, 32.07, "battle"),
    ("guilin", "桂林", 110.29, 25.27, "city"),
    ("anqing", "安庆", 117.05, 30.53, "city"),
    ("guangzhou", "广州", 113.26, 23.13, "city"),
    ("huanghuagang", "黄花岗", 113.29, 23.15, "battle"),
    ("fuzhou", "福州", 119.30, 26.08, "city"),
    ("chongqing", "重庆", 106.55, 29.56, "city"),
    ("chengdu", "成都", 104.07, 30.67, "city"),
    ("yichang", "宜昌", 111.29, 30.69, "city"),
    ("pingxiang", "萍乡", 113.85, 27.62, "city"),
    ("liuyang", "浏阳", 113.63, 28.15, "city"),
    ("liling", "醴陵", 113.50, 27.65, "city"),
    ("zhennanguan", "镇南关", 106.76, 22.02, "battle"),
    ("huanggang", "黄冈", 117.00, 23.68, "city"),
    ("qinzhou", "钦州", 108.65, 21.95, "city"),
    ("hekou", "河口", 103.95, 22.52, "city"),
    # 边疆
    ("kulun", "库伦", 106.92, 47.92, "city"),
    ("lhasa", "拉萨", 91.13, 29.65, "city"),
    ("yili", "伊犁", 81.30, 43.92, "city"),
    ("dihua", "迪化", 87.60, 43.80, "city"),
    ("tokyo", "东京", 139.69, 35.69, "city"),
    # 省名（S02、S19–S26）
    *[(f"prov_{k}", v[0], v[2][0], v[2][1] + 0.6, "sea") for k, v in PROVS.items()],
    ("mongolia", "外蒙古", 103.0, 46.6, "sea"),
    ("tibet", "西 藏", 88.0, 31.8, "sea"),
    # 全图四至（同 067）
    ("c_w_west", "", 73.5, 39.4, "camp"),
    ("c_w_east", "", 134.75, 48.4, "camp"),
    ("c_w_north", "", 122.35, 53.56, "camp"),
    ("c_w_south", "", 109.6, 18.15, "camp"),
    # 兵种框、名牌锚点（示意）
    ("c_gong8", "", 114.325, 30.548, "camp"),  # 工程第八营
    ("c_yamen", "", 114.30, 30.555, "camp"),  # 总督衙门
    ("c_gm10a", "", 114.36, 30.585, "camp"),
    ("c_gm10b", "", 114.38, 30.52, "camp"),
    ("c_gm10c", "", 114.33, 30.50, "camp"),
    ("c_ship11", "", 114.30, 30.578, "camp"),
    ("c_zb11", "", 114.348, 30.627, "camp"),
    ("c_li12", "", 114.37, 30.53, "camp"),
    ("c_tl03", "", 128.0, 31.0, "camp"),
    ("c_ty03", "", 139.69, 36.3, "camp"),
    ("c_wenxue", "", 114.9, 30.85, "camp"),
    ("c_gongjin", "", 114.9, 30.35, "camp"),
    ("c_dfa", "", 112.6, 31.25, "camp"),
    ("c_dfb", "", 111.8, 30.62, "camp"),
    ("c_yc14a", "", 115.0, 33.5, "camp"),
    ("c_yc14b", "", 114.9, 32.3, "camp"),
    ("c_yc14c", "", 114.7, 31.3, "camp"),
    ("c_ysk", "", 114.9, 36.1, "camp"),
    ("c_fgz15", "", 114.25, 30.80, "camp"),
    ("c_gm15", "", 114.35, 30.60, "camp"),
    ("c_hx16", "", 114.20, 30.53, "camp"),
    ("c_hill17a", "", 114.14, 30.57, "camp"),
    ("c_hill17b", "", 114.125, 30.54, "camp"),
    ("c_hill17c", "", 114.14, 30.51, "camp"),
    ("c_fgz17", "", 114.12, 30.64, "camp"),
    ("c_jdf", "", 113.4, 28.4, "camp"),
    ("c_zfh", "", 109.6, 34.6, "camp"),
    ("c_gm25a", "", 119.25, 32.15, "camp"),
    ("c_gm25b", "", 118.95, 31.85, "camp"),
    ("c_zx25", "", 118.65, 32.25, "camp"),
    ("c_wlz", "", 113.9, 38.3, "camp"),
    ("c_ysk27", "", 116.95, 40.15, "camp"),
    ("c_zf27", "", 116.0, 39.6, "camp"),
    ("c_tsy", "", 116.3, 40.4, "camp"),
    ("c_wtf", "", 121.9, 31.6, "camp"),
    ("c_sun29", "", 121.9, 31.0, "camp"),
    ("c_lzf", "", 118.3, 32.4, "camp"),
    ("c_dqr", "", 113.9, 31.2, "camp"),
    ("c_ysk37", "", 116.9, 40.3, "camp"),
    ("c_cyp", "", 116.0, 40.15, "camp"),
    ("c_kulun33", "", 107.4, 48.3, "camp"),
    ("c_lhasa34", "", 92.0, 31.5, "camp"),  # 11-12 预览自查：原 91.5/29.9 压在「拉萨」地名上，往北挪
    ("c_gzym", "", 113.2, 23.08, "camp"),
    ("c_tz1", "", 103.45, 30.0, "camp"),
    ("c_tz2", "", 104.75, 30.15, "camp"),
    ("c_tz3", "", 103.7, 31.25, "camp"),
    ("c_tz4", "", 105.1, 31.1, "camp"),
    ("c_tz5", "", 104.2, 29.45, "camp"),
    ("c_tz6", "", 105.5, 29.85, "camp"),
    ("c_fire15a", "", 114.27, 30.585, "camp"),
    ("c_fire15b", "", 114.29, 30.59, "camp"),
    ("c_fire15c", "", 114.275, 30.6, "camp"),
    ("c_bomb18a", "", 114.32, 30.545, "camp"),
    ("c_bomb18b", "", 114.335, 30.565, "camp"),
    ("c_tsy28", "", 120.9, 31.75, "camp"),
    ("c_fire38a", "", 116.38, 39.92, "camp"),
    ("c_fire38b", "", 116.42, 39.88, "camp"),
]

P = {p[0]: (p[2], p[3]) for p in PLACES}

JINGHAN = [P["beijing"], P["baoding"], P["shijiazhuang"], P["zhangde"], (114.0, 34.75), P["xinyang"], P["xiaogan"], P["hankou"]]

ROUTES = [
    # 序
    ("a01", "S01", "gm", [P["c_gong8"], (114.315, 30.538), P["chuwangtai"]], vw("S01", "冲向楚望台", "的军械库")),
    # 一 · 武昌之前
    ("dash_03", "S03", "gold", [P["tokyo"], (132.0, 33.0), (124.0, 28.0), (118.0, 24.5), (113.6, 23.4)], vw("S03", "此后几年", "接连发动起义")),
    ("rail_06a", "S06", "gold", [P["chengdu"], (105.6, 30.4), P["chongqing"], (108.4, 30.8), P["yichang"], (112.5, 30.4), P["hankou"]], vw("S06", "川汉", "粤汉铁路")),
    ("rail_06b", "S06", "gold", [P["wuchang"], (113.6, 29.4), P["changsha"], (112.9, 26.9), (113.0, 25.0), P["guangzhou"]], vw("S06", "粤汉铁路", "都在其中")),
    ("dash_08", "S08", "qj", [P["wuchang"], (113.3, 30.4), P["yichang"], (109.5, 30.9), P["chongqing"], (105.5, 30.2)], vw("S08", "清廷调湖北新军的一部分", "跟着端方入川")),
    ("a10", "S10", "gm", [P["c_gong8"], (114.315, 30.538), P["chuwangtai"]], vw("S10", "工程第八营的士兵先动手", "占了城南楚望台的军械库")),
    ("a10b", "S10", "gm", [P["chuwangtai"], (114.30, 30.542), (114.301, 30.551)], vw("S10", "连夜攻打总督衙门", "连夜攻打总督衙门")),
    ("dash_11", "S11", "qj", [(114.303, 30.56), (114.303, 30.566), (114.302, 30.571)], vw("S11", "从衙署后墙出走", "逃上长江里的兵舰")),
    ("dash_11b", "S11", "qj", [(114.33, 30.57), (114.335, 30.59), (114.34, 30.61)], vw("S11", "第八镇统制张彪", "也退出武昌")),
    ("line_12a", "S12", "gold", [P["wuchang"], (116.0, 31.8), P["nanjing"]], vw("S12", "通电各省", "通电各省")),
    ("line_12b", "S12", "gold", [P["wuchang"], (112.9, 29.2), P["changsha"]], vw("S12", "通电各省", "通电各省")),
    ("line_12c", "S12", "gold", [P["wuchang"], (112.0, 32.5), P["xian"]], vw("S12", "通电各省", "通电各省")),
    ("line_12d", "S12", "gold", [P["wuchang"], (115.4, 29.4), P["nanchang"]], vw("S12", "通电各省", "通电各省")),
    # 三 · 阳夏之战
    ("rail_14", "S14", "gold", JINGHAN, vw("S14", "清廷派陆军大臣荫昌", "带北洋军南下")),
    ("a15", "S15", "qj", [P["xiaogan"], (114.1, 30.78), P["liujiamiao"], P["dazhimen"]], vw("S15", "冯国璋带北洋军进攻汉口", "节节抵抗", until="S15")),
    ("a16", "S16", "gm", [(116.5, 30.2), (115.4, 30.3), (114.6, 30.5), P["wuchang"], P["hanyang"]], vw("S16", "从香港、上海赶到武昌", "接手前线指挥")),
    ("a17a", "S17", "gm", [P["hanyang"], (114.27, 30.585), (114.28, 30.605)], vw("S17", "黄兴组织反攻汉口", "没有成功")),
    ("a17b", "S17", "qj", [(114.13, 30.625), (114.14, 30.60), (114.15, 30.59)], vw("S17", "冯国璋转攻汉阳", "从西北面渡河")),
    ("dash_17", "S17", "gm", [P["hanyang"], P["wuchang"], (115.0, 30.6), (116.2, 30.9)], vw("S17", "黄兴退回武昌", "随后去了上海")),
    ("line_18", "S18", "gold", [(114.10, 30.53), (114.25, 30.575), (114.33, 30.6), (114.45, 30.66)], vw("S18", "双方在武汉停战", "双方在武汉停战")),
    # 四 · 各省独立
    ("a25a", "S25", "gm", [P["zhenjiang"], (119.2, 32.18), (118.96, 32.13)], vw("S25", "苏、浙、沪等地的军队", "围攻南京")),
    ("a25b", "S25", "gm", [(119.2, 31.8), (119.0, 31.92), (118.82, 32.0)], vw("S25", "组成江浙联军", "围攻南京")),
    ("dash_25", "S25", "qj", [P["nanjing"], (118.4, 32.6), (117.9, 33.4), P["xuzhou"]], vw("S25", "张勋带残部", "退往徐州")),
    # 五 · 南北议和
    ("line_28", "S28", "gold", [P["beijing"], (117.6, 36.5), (119.5, 33.5), P["shanghai"]], vw("S28", "北方代表唐绍仪", "开始议和")),
    ("dash_29", "S29", "gold", [(127.5, 28.5), (124.5, 30.0), (122.5, 30.9), P["shanghai"]], vw("S29", "十二月二十五日", "回到上海")),
    ("line_32", "S32", "gold", [P["c_dqr"], (114.5, 34.0), (115.6, 37.5), P["beijing"]], vw("S32", "联名致电清廷", "请求立即实行共和")),
    # 六 · 边疆
    ("dash_34", "S34", "qg", [P["lhasa"], (90.0, 28.5), (89.0, 27.4), (88.4, 26.4)], vw("S34", "经印度撤回内地", "经印度撤回内地")),
    # 七 · 退位
    ("line_37", "S37", "gold", [P["nanjing"], (117.6, 35.0), P["beijing"]], vw("S37", "二月十五日", "选举袁世凯为临时大总统")),
    ("dash_38", "S38", "gold", [(116.75, 38.7), (116.6, 39.2), (116.46, 39.8)], vw("S38", "南京派蔡元培等人到北京", "迎接袁世凯南下")),
]

EXTENT = [(FRAME[0], FRAME[1]), (FRAME[0], FRAME[3]), (FRAME[2], FRAME[3]), (FRAME[2], FRAME[1])]


def fc(note: str, features: list) -> dict:
    return {"type": "FeatureCollection", "_note": note, "features": features}


def write(name: str, data: dict):
    (HERE / name).write_text(json.dumps(data, ensure_ascii=False, indent=None if name == "zones.geojson" else 1), encoding="utf-8")
    print(name, len(data["features"]))


def densify(pts: list, step: float = 1.0) -> list:
    out = []
    for (x0, y0), (x1, y1) in zip(pts, pts[1:] + pts[:1]):
        n = max(int(max(abs(x1 - x0), abs(y1 - y0)) / step), 1)
        out += [(round(x0 + (x1 - x0) * i / n, 3), round(y0 + (y1 - y0) * i / n, 3)) for i in range(n)]
    return out


def main():
    land = load_land()
    z = zones_of(load_countries(), land)
    seeds = seeds_for(z)
    ids = [s[0] for s in seeds]
    assert len(ids) == len(set(ids)), "种子 id 重复"
    pids = [p[0] for p in PLACES]
    assert len(pids) == len(set(pids)), "地名 id 重复"
    rids = [r[0] for r in ROUTES]
    assert len(rids) == len(set(rids)), "路线 id 重复"
    for r in ROUTES:
        assert r[1] in SCENES, f"路线 {r[0]} 的场景 {r[1]} 不存在"
        assert len(r[3]) >= 2, f"路线 {r[0]} 少于两个点"
    print("种子", len(seeds))
    write("regions-seeds.geojson", fc(
        "分区种子点。initial 为开场（S01，1911.10）的状态，history 为易手记录（场景号:势力）。行省按今省级区划拼合，示意。",
        [{"type": "Feature", "properties": {"id": i, "name": n, "initial": o, "history": [{"scene": s, "owner": w} for s, w in h]},
          "geometry": {"type": "Point", "coordinates": [x, y]}} for i, n, x, y, o, h in seeds]))
    write("zones.geojson", fc(
        "分隔带：Natural Earth 5.1.1 中国视角版国家面 + 蒙古国 + 图瓦 + 钓鱼岛为中国；二十二行省按 admin-1 拼合（示意）；台湾单列；"
        "俄国 = 俄罗斯 + 中亚五国。色块边缘沿它走，不画成线。",
        [{"type": "Feature", "properties": {"id": k, "name": n}, "geometry": mapping(g.simplify(0.002))} for k, (n, g) in z.items()]))
    write("places.geojson", fc(
        "地名点：城市 / 战场、点位（battle）/ 省名、地区（sea）；camp 是位置点，不显示名字。名称按 1911–1912 年；武汉三镇内各点为示意。",
        [{"type": "Feature", "properties": {"id": i, "name": n, "kind": k}, "geometry": {"type": "Point", "coordinates": [x, y]}}
         for i, n, x, y, k in PLACES]))
    write("routes.geojson", fc(
        "行军路线、示意线，scene 为出现的场景；前缀含义见 src/map/MapLayer.tsx 的 styleOf。都是示意。",
        [{"type": "Feature", "properties": {"id": r[0], "scene": r[1], "owner": r[2], **(r[4] if len(r) > 4 else {})},
          "geometry": {"type": "LineString", "coordinates": [list(p) for p in r[3]]}} for r in ROUTES]))
    write("extent.geojson", fc(
        "着色范围：整个画面。",
        [{"type": "Feature", "properties": {"id": "coast"}, "geometry": {"type": "Polygon", "coordinates": [[list(p) for p in densify(EXTENT, 4.0) + [EXTENT[0]]]]}}]))
    # 省界描金（S02）、独立各省描边（S31）用的行省面，给 data/build_overlays.py
    (ROOT / "build" / "provs.json").write_text(json.dumps({k: mapping(z[k][1].simplify(0.01)) for k in PROVS if k in z}), encoding="utf-8")


if __name__ == "__main__":
    main()

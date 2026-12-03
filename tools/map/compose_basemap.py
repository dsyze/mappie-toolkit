"""合成最终底图：高程分层设色 × Blender 光影 + 海洋/湖泊，电影感调色。

光影图不存在时，退回 numpy 多方向晕渲。
elevation.npy 带海底地形（prep_dem.py --bathy）时，海洋按水深设色并叠一层很淡的海底晕渲；否则按离岸距离近似深浅（001、002 的做法）。

--disc-km R：地球圆盘模式（029 南大西洋）。只保留离画面中心 R 公里以内的圆（LAEA 投影中心即画面中心），
             圆外是暗色太空底，圆边内侧略压暗（球面的「边缘变暗」），外侧一圈淡淡的大气辉光。不传时行为不变。

用法：python compose_basemap.py --dir <prep_dem 输出目录> --out <basemap.jpg> [--disc-km 7200]
"""

import argparse
import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter
from rasterio.features import rasterize
from rasterio.transform import Affine
from rasterio.warp import transform_geom
from shapely.geometry import box, mapping, shape as to_shape

Image.MAX_IMAGE_PIXELS = None
NE_DIR = Path(__file__).resolve().parents[2] / "shared" / "geodata" / "raw" / "naturalearth"

# 低饱和、偏暗的写实分层设色（高程 m → RGB）
HYPSO = [
    (0, (50, 56, 43)),
    (200, (60, 63, 47)),
    (600, (78, 73, 55)),
    (1500, (96, 85, 67)),
    (3000, (114, 102, 88)),
    (4500, (134, 128, 122)),
    (6000, (192, 192, 197)),
]
SEA_DEEP = np.array([12, 20, 32], dtype=np.float32)
SEA_SHALLOW = np.array([26, 44, 60], dtype=np.float32)
# 按水深设色（m → RGB）：大陆架略亮，深海和海沟压暗，整体仍和 SEA_DEEP / SEA_SHALLOW 同一色相
BATHY = [
    (0, (29, 46, 63)),
    (150, (26, 42, 59)),
    (1000, (20, 34, 50)),
    (4000, (15, 26, 40)),
    (7000, (10, 19, 31)),
]


def hypso_color(elev: np.ndarray) -> np.ndarray:
    stops = np.array([s[0] for s in HYPSO], dtype=np.float32)
    rgb = np.empty(elev.shape + (3,), dtype=np.float32)
    for c in range(3):
        rgb[..., c] = np.interp(elev, stops, [s[1][c] for s in HYPSO])
    return rgb


def numpy_hillshade(elev: np.ndarray, m_per_px: float, exaggeration=4.0) -> np.ndarray:
    gy, gx = np.gradient(elev * exaggeration, m_per_px)
    shade = np.zeros_like(elev)
    for az, w in ((315, 0.6), (270, 0.2), (360, 0.2)):
        a, alt = np.radians(az), np.radians(35)
        lx, ly, lz = np.sin(a) * np.cos(alt), np.cos(a) * np.cos(alt), np.sin(alt)
        n = np.sqrt(gx**2 + gy**2 + 1)
        # 图像行向下，北 = -row，故 gy 取反
        shade += w * np.clip((-gx * lx + gy * ly + lz) / n, 0, 1)
    return shade


def bathy_color(elev: np.ndarray, m_per_px: float) -> np.ndarray:
    """水深设色 × 淡海底晕渲。湖泊（高程 ≥ 0 的水面）落在 0 m 那一档。"""
    depth = np.maximum(-elev, 0)
    stops = np.array([b[0] for b in BATHY], dtype=np.float32)
    rgb = np.empty(elev.shape + (3,), dtype=np.float32)
    for c in range(3):
        rgb[..., c] = np.interp(depth, stops, [b[1][c] for b in BATHY])
    # 海底起伏只做点缀：夸张 2 倍，围绕 1 上下浮动 ±15%
    hs = numpy_hillshade(np.minimum(elev, 0), m_per_px, exaggeration=2.0)
    hs /= max(float(np.median(hs)), 1e-3)
    rgb *= np.clip(1 + 0.4 * (hs - 1), 0.85, 1.15)[..., None]
    return rgb


def _rings(geom: dict):
    if geom["type"] == "Polygon":
        return geom["coordinates"]
    if geom["type"] == "MultiPolygon":
        return [r for poly in geom["coordinates"] for r in poly]
    return []


def water_mask(meta: dict) -> np.ndarray:
    """True = 水体（海洋 + 湖泊）。"""
    shape = (meta["height"], meta["width"])
    transform = Affine(*meta["transform"])
    w, e, s, n = meta["frameLonLat"]

    def shapes(layer: str):
        data = json.loads((NE_DIR / f"{layer}.geojson").read_text(encoding="utf-8"))
        for f in data["features"]:
            # 跳过整体在画面纬度范围之外的面：画面跨 180° 经线时经度范围退化成全球，
            # 南极洲这类绕极的面投影后会变形，可能把整幅画面涂成陆地
            lats = [pt[1] for ring in _rings(f["geometry"]) for pt in ring]
            if lats and (max(lats) < s - 10 or min(lats) > n + 10):
                continue
            geom = f["geometry"]
            # 先裁到画面四周的经纬度框再投影：整块亚欧大陆在等积方位投影下远端会翻卷，
            # 把整幅画面涂成陆地（007 东北亚底图）；跨 180° 经线的画面不裁
            if clip is not None:
                g = to_shape(geom).intersection(clip)
                if g.is_empty:
                    continue
                geom = mapping(g)
            yield transform_geom("EPSG:4326", meta["crs"], geom)

    clip = box(w - 20, max(s - 15, -90), e + 20, min(n + 15, 90)) if e - w < 180 else None

    land = rasterize(((g, 1) for g in shapes("ne_10m_land")), out_shape=shape, transform=transform, dtype=np.uint8)
    lakes = rasterize(((g, 1) for g in shapes("ne_10m_lakes")), out_shape=shape, transform=transform, dtype=np.uint8)
    return (land == 0) | (lakes == 1)


SPACE = np.array([5, 7, 11], dtype=np.float32)
GLOW = np.array([70, 110, 150], dtype=np.float32)


def disc(rgb: np.ndarray, meta: dict, radius_km: float) -> np.ndarray:
    """地球圆盘：圆外太空底 + 大气辉光，圆内靠边缘逐渐压暗。圆心是投影中心（画面中心），半径按米换算成像素"""
    h, w = rgb.shape[:2]
    mpp = meta["metersPerPixel"]
    x0, y0, x1, y1 = meta["bounds"]
    # 投影中心 (0, 0) 在像素坐标里的位置（prep_dem 的画面可能不以投影中心为中心）
    cx, cy = (0 - x0) / mpp, (y1 - 0) / mpp
    R = radius_km * 1000 / mpp
    out = np.empty_like(rgb)
    step = 1024  # 按行分块，避免 1.5 亿像素的浮点距离图一次占满内存
    xs = np.arange(w, dtype=np.float32) - cx
    for r0 in range(0, h, step):
        ys = np.arange(r0, min(r0 + step, h), dtype=np.float32)[:, None] - cy
        d = np.sqrt(xs[None, :] ** 2 + ys ** 2) / R
        block = rgb[r0 : r0 + step]
        # 圆内：越靠边越暗（最外 15% 由 1 降到 0.55）
        limb = np.clip(1 - (d - 0.85) / 0.15, 0, 1)
        shade = 0.55 + 0.45 * np.sqrt(limb)
        inside = block * shade[..., None]
        # 圆外：太空底；辉光在圆边外约 2.5% 半径内衰减
        glow = np.exp(-np.clip(d - 1, 0, None) / 0.012)[..., None]
        outside = SPACE + (GLOW - SPACE) * glow * 0.55
        # 圆边抗锯齿：约 1.5 像素的过渡
        edge = np.clip((1 - d) * R / 1.5 + 0.5, 0, 1)[..., None]
        out[r0 : r0 + step] = inside * edge + outside * (1 - edge)
    return out


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--dir", type=Path, required=True)
    ap.add_argument("--out", type=Path, required=True)
    ap.add_argument("--shade", default="relief_shade.png")
    ap.add_argument("--disc-km", type=float, default=None, help="地球圆盘半径（km），圆外为太空底")
    ap.add_argument("--shade-median", type=float, default=None,
                    help="光影归一化用的平地中位数；不传时按本图低地（<100 m）现算。局部高清底图传主底图打印的值，两张颜色才对得上（067）")
    args = ap.parse_args()

    meta = json.loads((args.dir / "basemap.meta.json").read_text(encoding="utf-8"))
    elev = np.load(args.dir / "elevation.npy")

    shade_path = args.dir / args.shade
    if shade_path.exists():
        shade = np.asarray(Image.open(shade_path), dtype=np.float32) / 65535
        print(f"shade: {shade_path.name}")
    else:
        shade = numpy_hillshade(elev, meta["metersPerPixel"])
        print("shade: numpy fallback")

    water = water_mask(meta)
    flat = shade[(~water) & (elev < 100)]
    med = args.shade_median if args.shade_median is not None else float(np.median(flat))
    print(f"shade median: {med:.6f}")
    shade_n = shade / max(med, 1e-3)

    # gamma > 1 拉开明暗：阴坡更暗、阳坡保留高光
    land_rgb = hypso_color(np.maximum(elev, 0)) * np.clip(shade_n, 0, 1.8)[..., None] ** 1.5

    if meta.get("bathymetry"):
        sea_rgb = bathy_color(elev, meta["metersPerPixel"])
    else:
        # 海洋：近岸浅、远海深（用模糊后的陆地掩膜近似离岸距离）
        land_img = Image.fromarray(((~water) * 255).astype(np.uint8))
        radius = max(meta["width"] / 300, 4)
        near = np.asarray(land_img.filter(ImageFilter.GaussianBlur(radius)), dtype=np.float32) / 255
        near = np.clip(near * 2.5, 0, 1)[..., None]
        sea_rgb = SEA_DEEP * (1 - near) + SEA_SHALLOW * near

    rgb = np.where(water[..., None], sea_rgb, land_rgb)

    # 电影感调色：轻微降饱和、压暗高光、提一点冷暗部
    lum = rgb.mean(axis=2, keepdims=True)
    rgb = lum + (rgb - lum) * 0.85
    rgb = 255 * (1 - np.exp(-rgb / 255 * 1.6)) / (1 - np.exp(-1.6))
    rgb[..., 2] += 4 * (1 - lum[..., 0] / 255)

    if args.disc_km:
        rgb = disc(rgb, meta, args.disc_km)

    out = Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8))
    args.out.parent.mkdir(parents=True, exist_ok=True)
    out.save(args.out, quality=92)
    out.resize((meta["width"] // 4, meta["height"] // 4), Image.LANCZOS).save(
        args.out.with_name(args.out.stem + "_preview.jpg"), quality=88
    )
    print(f"wrote {args.out}")


if __name__ == "__main__":
    main()

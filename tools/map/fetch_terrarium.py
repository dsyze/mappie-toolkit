"""下载 AWS 开放数据的全球地形瓦片（Terrarium PNG，含海底地形），每块存成一个 EPSG:3857 GeoTIFF。

来源：s3://elevation-tiles-prod（Mapzen / Tilezen Joerd）。低缩放级的海洋取自 ETOPO1（约 1.8 km），
陆地取自 SRTM / GMTED。本仓库只用它的海底部分，陆地仍以 Copernicus DEM 为准（prep_dem.py --bathy）。
国内网络访问 NOAA、GEBCO（CEDA）、Scripps 都只有每秒几十 KB，这个桶走 AWS，多线程可以跑满。

覆盖范围取自 prep_dem.py --tile-list 生成的 1°×1° 瓦片清单（只下载画面里用得到的块）：
  python fetch_terrarium.py --list <dem-tiles.txt> --zoom 7 [--out DIR] [--threads 48]
解码：高程 = R × 256 + G + B / 256 − 32768（米）。
"""

import argparse
import math
from concurrent.futures import ThreadPoolExecutor
from io import BytesIO
from pathlib import Path

import numpy as np
import rasterio
import requests
from PIL import Image
from rasterio.transform import from_bounds

BASE = "https://elevation-tiles-prod.s3.amazonaws.com/terrarium"
DEFAULT_OUT = Path(__file__).resolve().parents[2] / "shared" / "geodata" / "raw" / "terrarium"
R = 6378137.0
HALF = math.pi * R


def tile_xy(lon: float, lat: float, z: int) -> tuple[int, int]:
    n = 2**z
    lon = (lon + 180) % 360 - 180
    lat = max(min(lat, 85.0), -85.0)
    x = int((lon + 180) / 360 * n)
    y = int((1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n)
    return min(x, n - 1), min(y, n - 1)


def tile_bounds(x: int, y: int, z: int):
    size = 2 * HALF / 2**z
    return -HALF + x * size, HALF - (y + 1) * size, -HALF + (x + 1) * size, HALF - y * size


def fetch(z: int, x: int, y: int, out: Path) -> str:
    path = out / f"{z}_{x}_{y}.tif"
    if path.exists():
        return "cached"
    for attempt in range(4):
        try:
            r = requests.get(f"{BASE}/{z}/{x}/{y}.png", timeout=120)
            r.raise_for_status()
            break
        except requests.RequestException:
            if attempt == 3:
                return "failed"
    rgb = np.asarray(Image.open(BytesIO(r.content)).convert("RGB"), dtype=np.float32)
    elev = rgb[..., 0] * 256 + rgb[..., 1] + rgb[..., 2] / 256 - 32768
    h, w = elev.shape
    tmp = path.with_suffix(".part")
    with rasterio.open(tmp, "w", driver="GTiff", width=w, height=h, count=1, dtype="float32",
                       crs="EPSG:3857", transform=from_bounds(*tile_bounds(x, y, z), w, h), compress="deflate") as dst:
        dst.write(elev, 1)
    tmp.rename(path)
    return "ok"


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--list", type=Path, required=True, help="prep_dem.py --tile-list 的输出（每行「纬度 经度」）")
    ap.add_argument("--zoom", type=int, default=7)
    ap.add_argument("--threads", type=int, default=48)
    ap.add_argument("--out", type=Path)
    args = ap.parse_args()
    out = args.out or DEFAULT_OUT.with_name(f"{DEFAULT_OUT.name}_z{args.zoom}")
    out.mkdir(parents=True, exist_ok=True)

    jobs: set[tuple[int, int]] = set()
    for line in args.list.read_text().splitlines():
        if not line.strip():
            continue
        lat, lon = map(int, line.split())
        # 每个 1° 网格里取点的密度随缩放级别加密：z7 每格取 3×3 点就够；z9 起一格纵向跨两三行瓦片（高纬更多），
        # 只取 3 行会漏掉中间的瓦片，底图上出现一条横贯的浅色带（029 马岛 B 底图）
        steps = 2 if args.zoom <= 7 else 2 ** (args.zoom - 6)
        for iy in range(steps + 1):
            for ix in range(steps + 1):
                jobs.add(tile_xy(lon + ix / steps * 0.999, lat + iy / steps * 0.999, args.zoom))
    print(f"{len(jobs)} tiles at z{args.zoom} -> {out}")

    counts: dict[str, int] = {}
    with ThreadPoolExecutor(max_workers=args.threads) as pool:
        for i, status in enumerate(pool.map(lambda j: fetch(args.zoom, *j, out), sorted(jobs))):
            counts[status] = counts.get(status, 0) + 1
            if (i + 1) % 200 == 0:
                print(f"  {i + 1}/{len(jobs)} {counts}", flush=True)
    print(counts)


if __name__ == "__main__":
    main()

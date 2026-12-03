"""下载 Copernicus GLO-90 DEM 瓦片（1°×1°，COG GeoTIFF，AWS 开放数据）。

纯海洋瓦片不存在（返回 404），跳过即可，拼接时按海平面 0 处理。
--overview N 只远程读取 COG 内置概览层（0 = 1/2 分辨率约 180m，1 = 1/4 约 360m），数据量小很多。

--source glo30：改下 GLO-30（1″，约 30 m；瓦片名中段是 _10_），缺省目录 shared/geodata/raw/cop30。
               小范围的高精度底图用（029 马岛 39 m/px，GLO-90 不够）；缺省仍是 GLO-90，旧项目不受影响。

用法：python fetch_dem.py --west 95 --east 130 --south 18 --north 46 [--overview 0] [--out DIR] [--source glo30]
      python fetch_dem.py --list tiles.txt [--overview 1] [--out DIR]
--list：只下载清单里的瓦片，每行「纬度 经度」（瓦片西南角整数度）。画面跨 180° 经线或是斜投影时，
        经纬度外包矩形里大半瓦片不在画面内，用 prep_dem.py --tile-list 生成清单可省掉这些请求。
"""

import argparse
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import rasterio
import requests
from rasterio.errors import RasterioIOError

SOURCES = {
    "glo90": ("https://copernicus-dem-90m.s3.amazonaws.com", "30", "cop90"),
    "glo30": ("https://copernicus-dem-30m.s3.amazonaws.com", "10", "cop30"),
}
BASE, ARCSEC, _ = SOURCES["glo90"]
RAW = Path(__file__).resolve().parents[2] / "shared" / "geodata" / "raw"
DEFAULT_OUT = RAW / "cop90"


def tile_name(lat: int, lon: int) -> str:
    ns = f"N{lat:02d}" if lat >= 0 else f"S{-lat:02d}"
    ew = f"E{lon:03d}" if lon >= 0 else f"W{-lon:03d}"
    return f"Copernicus_DSM_COG_{ARCSEC}_{ns}_00_{ew}_00_DEM"


def fetch(lat: int, lon: int, out: Path) -> str:
    name = tile_name(lat, lon)
    path = out / f"{name}.tif"
    if path.exists():
        return "cached"
    r = requests.get(f"{BASE}/{name}/{name}.tif", timeout=120)
    if r.status_code == 404:
        return "ocean"
    r.raise_for_status()
    tmp = path.with_suffix(".part")
    tmp.write_bytes(r.content)
    tmp.rename(path)
    return "ok"


def fetch_overview(lat: int, lon: int, out: Path, level: int) -> str:
    name = tile_name(lat, lon)
    path = out / f"{name}.tif"
    ocean_marker = out / f"{name}.ocean"
    if path.exists() or ocean_marker.exists():
        return "cached"
    url = f"/vsicurl/{BASE}/{name}/{name}.tif"
    try:
        with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR"):
            with rasterio.open(url, overview_level=level) as src:
                data = src.read(1)
                profile = src.profile
    except RasterioIOError:
        ocean_marker.touch()
        return "ocean"
    for key in ("blockxsize", "blockysize", "tiled", "interleave"):
        profile.pop(key, None)
    profile.update(driver="GTiff", compress="deflate")
    tmp = path.with_suffix(".part")
    with rasterio.open(tmp, "w", **profile) as dst:
        dst.write(data, 1)
    tmp.rename(path)
    return "ok"


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--west", type=int)
    ap.add_argument("--east", type=int)
    ap.add_argument("--south", type=int)
    ap.add_argument("--north", type=int)
    ap.add_argument("--list", type=Path, help="瓦片清单：每行「纬度 经度」")
    ap.add_argument("--overview", type=int, default=None)
    ap.add_argument("--threads", type=int, default=16)
    ap.add_argument("--out", type=Path, default=None)
    ap.add_argument("--source", choices=list(SOURCES), default="glo90")
    args = ap.parse_args()
    global BASE, ARCSEC
    BASE, ARCSEC, folder = SOURCES[args.source]
    if args.out is None:
        suffix = "" if args.overview is None else f"_ov{args.overview}"
        args.out = RAW / (folder + suffix)

    args.out.mkdir(parents=True, exist_ok=True)
    if args.list:
        jobs = [tuple(map(int, line.split())) for line in args.list.read_text().splitlines() if line.strip()]
    else:
        jobs = [(lat, lon) for lat in range(args.south, args.north) for lon in range(args.west, args.east)]
    counts: dict[str, int] = {}
    with ThreadPoolExecutor(max_workers=args.threads) as pool:
        if args.overview is None:
            work = lambda j: fetch(*j, args.out)
        else:
            work = lambda j: fetch_overview(*j, args.out, args.overview)
        for status in pool.map(work, jobs):
            counts[status] = counts.get(status, 0) + 1
    print(f"{len(jobs)} tiles: {counts}")


if __name__ == "__main__":
    main()

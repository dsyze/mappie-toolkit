"""把 DEM 瓦片重投影进一张统一投影的高程图，并写出全项目唯一的投影真源 meta.json。

输出（--out 目录）：
  elevation.npy        float32 高程（米），海洋/无数据 = 0
  heightmap.png        16-bit 灰度高程（给 Blender 置换用），编码见 meta.json
  basemap.meta.json    CRS、像素尺寸、仿射变换、高程编码

画面矩形二选一：
  --frame W E S N            经纬度范围在投影平面上的外接矩形
  --center LON LAT --size-km W H   以某点为中心、指定公里宽高的投影矩形（便于精确匹配 16:9 镜头）
DEM 下载范围必须覆盖矩形四角（脚本会打印四角经纬度）。

海底地形（可选，003 起）：
  --bathy <fetch_terrarium.py 的瓦片目录 | SRTM15+ / GEBCO 的 netCDF>   先把海底地形重投影成底层，再把 DEM 瓦片叠上去（DEM 的陆地优先）。
  elevation.npy 里海洋是负的水深；heightmap.png 仍把海面压成 0，Blender 光影和以前一样，海底起伏由 compose_basemap.py 处理。
  不加 --bathy 时行为和以前完全相同（海洋 = 0）。

只生成瓦片清单（不处理 DEM）：
  --tile-list <tiles.txt>   列出与画面矩形相交的 1°×1° 瓦片，交给 fetch_dem.py --list 下载

用法：
  python prep_dem.py --center 113.5 33.5 --size-km 4400 2500 --width 12288 --out <dir>
"""

import argparse
import json
from pathlib import Path

import numpy as np
import rasterio
from PIL import Image
from pyproj import Transformer
from rasterio.transform import from_bounds
from rasterio.warp import Resampling, reproject, transform_bounds
from rasterio.windows import Window, transform as window_transform

DEFAULT_TILES = Path(__file__).resolve().parents[2] / "shared" / "geodata" / "raw" / "cop90"
DEFAULT_CRS = "+proj=aea +lat_1=25 +lat_2=47 +lat_0=0 +lon_0=112 +R=6371000 +units=m +no_defs"
ELEV_MIN, ELEV_MAX = -200.0, 9000.0


def projected_bbox(to_proj: Transformer, west, east, south, north, n=200):
    lons = np.concatenate([np.linspace(west, east, n), np.full(n, east), np.linspace(east, west, n), np.full(n, west)])
    lats = np.concatenate([np.full(n, south), np.linspace(south, north, n), np.full(n, north), np.linspace(north, south, n)])
    xs, ys = to_proj.transform(lons, lats)
    return min(xs), min(ys), max(xs), max(ys)


def write_tile_list(path: Path, to_proj: Transformer, x0, y0, x1, y1, margin=0.02) -> None:
    """列出与投影矩形相交的 1°×1° 瓦片（每格取 5×5 个采样点判断，矩形四周放宽 2%）。"""
    mx, my = (x1 - x0) * margin, (y1 - y0) * margin
    g = np.linspace(0, 1, 5)
    lat0, lon0 = np.meshgrid(np.arange(-90, 90), np.arange(-180, 180), indexing="ij")
    hit = np.zeros(lat0.shape, dtype=bool)
    for fy in g:
        for fx in g:
            xs, ys = to_proj.transform(lon0 + fx, lat0 + fy)
            xs, ys = np.asarray(xs), np.asarray(ys)
            hit |= np.isfinite(xs) & (xs > x0 - mx) & (xs < x1 + mx) & (ys > y0 - my) & (ys < y1 + my)
    tiles = list(zip(lat0[hit].tolist(), lon0[hit].tolist()))
    path.write_text("".join(f"{a} {b}\n" for a, b in tiles), encoding="utf-8")
    print(f"{len(tiles)} tiles -> {path}")


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--frame", type=float, nargs=4, metavar=("W", "E", "S", "N"))
    ap.add_argument("--center", type=float, nargs=2, metavar=("LON", "LAT"))
    ap.add_argument("--size-km", type=float, nargs=2, metavar=("W", "H"))
    ap.add_argument("--width", type=int, default=8192)
    ap.add_argument("--crs", default=DEFAULT_CRS)
    ap.add_argument("--tiles", type=Path, default=DEFAULT_TILES)
    ap.add_argument("--out", type=Path)
    ap.add_argument("--bathy", type=Path, help="海底地形：fetch_terrarium.py 的瓦片目录，或全球 netCDF（SRTM15+ / GEBCO）")
    ap.add_argument("--tile-list", type=Path, help="只写出与画面相交的 DEM 瓦片清单，然后退出")
    args = ap.parse_args()

    to_proj = Transformer.from_crs("EPSG:4326", args.crs, always_xy=True)
    to_geo = Transformer.from_crs(args.crs, "EPSG:4326", always_xy=True)

    if args.frame:
        x0, y0, x1, y1 = projected_bbox(to_proj, *args.frame)
    else:
        cx, cy = to_proj.transform(*args.center)
        hw, hh = args.size_km[0] * 500, args.size_km[1] * 500
        x0, y0, x1, y1 = cx - hw, cy - hh, cx + hw, cy + hh
    width = args.width
    height = round(width * (y1 - y0) / (x1 - x0))
    dst_transform = from_bounds(x0, y0, x1, y1, width, height)
    corners = to_geo.transform([x0, x1, x0, x1], [y0, y0, y1, y1])
    print(f"output {width}x{height}, {(x1 - x0) / width:.0f} m/px")
    print("corner lon/lat:", [(round(a, 2), round(b, 2)) for a, b in zip(*corners)])
    # 矩形边界反投影到经纬度，取外包范围（供矢量裁剪用）
    n = 200
    bx = np.concatenate([np.linspace(x0, x1, n), np.full(n, x1), np.linspace(x1, x0, n), np.full(n, x0)])
    by = np.concatenate([np.full(n, y0), np.linspace(y0, y1, n), np.full(n, y1), np.linspace(y1, y0, n)])
    blon, blat = to_geo.transform(bx, by)
    frame_lonlat = [float(min(blon)), float(max(blon)), float(min(blat)), float(max(blat))]

    if args.tile_list:
        write_tile_list(args.tile_list, to_proj, x0, y0, x1, y1)
        return

    bathy = None
    if args.bathy:
        bathy = np.full((height, width), np.nan, dtype=np.float32)
        if args.bathy.is_dir():
            # fetch_terrarium.py 的瓦片目录（每块一个 EPSG:3857 GeoTIFF）
            btiles = sorted(args.bathy.glob("*.tif"))
            for i, tile in enumerate(btiles):
                with rasterio.open(tile) as src:
                    # 只在瓦片覆盖的输出窗口内重投影
                    l, b, r, t = transform_bounds(src.crs, args.crs, *src.bounds, densify_pts=11)
                    c0, c1 = max(int((l - x0) / (x1 - x0) * width) - 2, 0), min(int((r - x0) / (x1 - x0) * width) + 3, width)
                    r0, r1 = max(int((y1 - t) / (y1 - y0) * height) - 2, 0), min(int((y1 - b) / (y1 - y0) * height) + 3, height)
                    if c0 >= c1 or r0 >= r1 or (r - l) > (x1 - x0):
                        continue
                    win = Window(c0, r0, c1 - c0, r1 - r0)
                    reproject(source=rasterio.band(src, 1), destination=bathy[r0:r1, c0:c1],
                              dst_transform=window_transform(win, dst_transform), dst_crs=args.crs,
                              dst_nodata=np.nan, init_dest_nodata=False, resampling=Resampling.bilinear)
                if (i + 1) % 200 == 0:
                    print(f"  bathy {i + 1}/{len(btiles)}")
        else:
            # 全球 netCDF（SRTM15+ / GEBCO）
            with rasterio.open(f"netcdf:{args.bathy}:z") as src:
                reproject(source=rasterio.band(src, 1), destination=bathy, src_crs=src.crs or "EPSG:4326",
                          dst_transform=dst_transform, dst_crs=args.crs, dst_nodata=np.nan,
                          resampling=Resampling.bilinear, num_threads=8, warp_mem_limit=4096)
        print(f"bathy range {np.nanmin(bathy):.0f} .. {np.nanmax(bathy):.0f} m")

    dst = np.full((height, width), np.nan, dtype=np.float32)
    tiles = sorted(args.tiles.glob("*.tif"))
    for i, tile in enumerate(tiles):
        with rasterio.open(tile) as src:
            # 瓦片四角投影到输出像素，只在相交窗口内重投影
            l, b, r, t = src.bounds
            xs, ys = to_proj.transform([l, r, l, r, (l + r) / 2, (l + r) / 2], [b, b, t, t, b, t])
            # 共用瓦片缓存里有全球各处的瓦片：投影中心对跖点附近的瓦片投出无穷大（053 东亚图），直接跳过
            if not np.all(np.isfinite(xs)) or not np.all(np.isfinite(ys)):
                continue
            cols =[(x - x0) / (x1 - x0) * width for x in xs]
            rows = [(y1 - y) / (y1 - y0) * height for y in ys]
            c0, c1 = max(int(min(cols)) - 2, 0), min(int(max(cols)) + 3, width)
            r0, r1 = max(int(min(rows)) - 2, 0), min(int(max(rows)) + 3, height)
            if c0 >= c1 or r0 >= r1:
                continue
            win = Window(c0, r0, c1 - c0, r1 - r0)
            sub = dst[r0:r1, c0:c1]
            reproject(
                source=rasterio.band(src, 1),
                destination=sub,
                dst_transform=window_transform(win, dst_transform),
                dst_crs=args.crs,
                dst_nodata=np.nan,
                init_dest_nodata=False,
                resampling=Resampling.average,
            )
        if (i + 1) % 100 == 0:
            print(f"  {i + 1}/{len(tiles)} tiles")

    if bathy is None:
        elevation = np.nan_to_num(dst, nan=0.0)
    else:
        # DEM 的陆地优先；DEM 的海面（=0）和缺瓦片处取海底地形（海面以上的部分不超过 0，避免抬高海岸）
        b = np.nan_to_num(bathy, nan=0.0)
        elevation = np.where(np.isnan(dst), b, np.where(dst > 0, dst, np.minimum(b, 0)))
        del bathy, b
    print(f"elevation range {elevation.min():.0f} .. {elevation.max():.0f} m")

    args.out.mkdir(parents=True, exist_ok=True)
    np.save(args.out / "elevation.npy", elevation)
    # Blender 只渲陆地光影：有海底地形时海面压成 0，和不带 --bathy 时一致
    relief = np.maximum(elevation, 0) if args.bathy else elevation
    h16 = np.clip((relief - ELEV_MIN) / (ELEV_MAX - ELEV_MIN), 0, 1) * 65535
    Image.fromarray(h16.astype(np.uint16)).save(args.out / "heightmap.png")

    meta = {
        "crs": args.crs,
        "width": width,
        "height": height,
        "bounds": [x0, y0, x1, y1],
        "transform": list(dst_transform)[:6],
        "metersPerPixel": (x1 - x0) / width,
        "frameLonLat": frame_lonlat,
        "heightmapEncoding": {"min": ELEV_MIN, "max": ELEV_MAX},
        "bathymetry": args.bathy.name if args.bathy else None,
    }
    (args.out / "basemap.meta.json").write_text(json.dumps(meta, indent=2), encoding="utf-8")
    print("done")


if __name__ == "__main__":
    main()

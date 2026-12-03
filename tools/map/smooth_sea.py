"""在一个经纬度框内把水下深度做大半径高斯平滑，消除海底地形的方块接缝。

用途：里海这类低于海平面的内陆海，AWS 地形瓦片（ETOPO1 与其他来源拼接）在瓦片之间深度不连续，
按深度上色后会出现方形色块。Blender 只渲陆地（海面压成 0），所以改完只需重跑 compose_basemap.py。

只改「水」的像素（elevation <= --max-elev），陆地不动；平滑时只在水像素之间做加权平均，海岸不会被陆地拉高。

用法（项目目录）：
  python ../../../tools/map/smooth_sea.py --dir build --box 46 36 55.5 47.5 --sigma-km 60
"""

import argparse
import json
from pathlib import Path

import numpy as np
from pyproj import Transformer
from scipy.ndimage import gaussian_filter


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--dir", type=Path, required=True, help="含 elevation.npy、basemap.meta.json 的目录")
    ap.add_argument("--box", type=float, nargs=4, metavar=("LON0", "LAT0", "LON1", "LAT1"), required=True)
    ap.add_argument("--sigma-km", type=float, default=60)
    ap.add_argument("--max-elev", type=float, default=-1, help="低于等于这个高程的像素算水（米）")
    args = ap.parse_args()

    meta = json.loads((args.dir / "basemap.meta.json").read_text(encoding="utf-8"))
    elev = np.load(args.dir / "elevation.npy")
    H, W = elev.shape
    x0, y0, x1, y1 = meta["bounds"]
    tr = Transformer.from_crs("EPSG:4326", meta["crs"], always_xy=True)
    lon0, lat0, lon1, lat1 = args.box
    lons = np.linspace(lon0, lon1, 50)
    lats = np.linspace(lat0, lat1, 50)
    gx, gy = np.meshgrid(lons, lats)
    px, py = tr.transform(gx.ravel(), gy.ravel())
    cols = (np.asarray(px) - x0) / (x1 - x0) * W
    rows = (y1 - np.asarray(py)) / (y1 - y0) * H
    c0, c1 = max(int(cols.min()), 0), min(int(cols.max()) + 1, W)
    r0, r1 = max(int(rows.min()), 0), min(int(rows.max()) + 1, H)
    print(f"window rows {r0}:{r1} cols {c0}:{c1}")

    sub = elev[r0:r1, c0:c1]
    water = sub <= args.max_elev
    sigma = args.sigma_km * 1000 / meta["metersPerPixel"]
    w = gaussian_filter(water.astype(np.float32), sigma)
    v = gaussian_filter(np.where(water, sub, 0).astype(np.float32), sigma)
    smooth = v / np.maximum(w, 1e-6)
    sub[water] = np.minimum(smooth[water], args.max_elev)
    elev[r0:r1, c0:c1] = sub
    np.save(args.dir / "elevation.npy", elev)
    print(f"smoothed {int(water.sum())} water pixels, sigma {sigma:.0f} px")


if __name__ == "__main__":
    main()

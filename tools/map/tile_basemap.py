"""把整张底图切成金字塔小块，渲染时每帧只读画面里那几块（MapView 的 BasemapTiles）。

整张 20480 px 底图每帧解码约 2.8 亿像素，1080p 成片一帧 1.6–1.8 秒；切块后每帧只读十几块 512 px 的小图。

输出 <项目>/public/basemap_tiles/：
  L{n}/{col}_{row}.jpg  第 n 级（0 = 原分辨率，每升一级缩小一半）；每块覆盖 512 个本级像素，
                        向右、向下多切 BLEED 像素（与相邻块重叠），拼接处不露缝
  tiles.json            { tile, bleed, levels: [{ w, h, cols, rows }] }

用法：python tools/map/tile_basemap.py projects/<类>/<项目>   （读 public/basemap.jpg）
"""

import json
import shutil
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from PIL import Image

Image.MAX_IMAGE_PIXELS = None
TILE = 512
BLEED = 2
# 最小一级缩到宽度不超过这个数（整张底图缩到一屏左右）
MIN_W = 2048
QUALITY = 92


def cut(im: Image.Image, out: Path, level: int):
    d = out / f"L{level}"
    d.mkdir(parents=True)
    cols = (im.width + TILE - 1) // TILE
    rows = (im.height + TILE - 1) // TILE

    def one(cr):
        c, r = cr
        x0, y0 = c * TILE, r * TILE
        box = (x0, y0, min(x0 + TILE + BLEED, im.width), min(y0 + TILE + BLEED, im.height))
        im.crop(box).save(d / f"{c}_{r}.jpg", quality=QUALITY)

    with ThreadPoolExecutor(8) as ex:
        list(ex.map(one, [(c, r) for r in range(rows) for c in range(cols)]))
    return {"w": im.width, "h": im.height, "cols": cols, "rows": rows}


def main():
    proj = Path(sys.argv[1])
    src = proj / "public" / "basemap.jpg"
    out = proj / "public" / "basemap_tiles"
    if out.exists():
        shutil.rmtree(out)
    out.mkdir(parents=True)
    im = Image.open(src).convert("RGB")
    full_w, full_h = im.size
    levels = []
    level = 0
    while True:
        levels.append(cut(im, out, level))
        print(f"L{level} {im.width}x{im.height} {levels[-1]['cols']}x{levels[-1]['rows']}", flush=True)
        if im.width <= MIN_W:
            break
        level += 1
        # 每级按原图尺寸 / 2^level 取整，和组件里的换算一致
        im = im.resize(((full_w + (1 << level) - 1) >> level, (full_h + (1 << level) - 1) >> level), Image.LANCZOS)
    (out / "tiles.json").write_text(json.dumps({"tile": TILE, "bleed": BLEED, "width": full_w, "height": full_h, "levels": levels}), encoding="utf-8")


if __name__ == "__main__":
    main()

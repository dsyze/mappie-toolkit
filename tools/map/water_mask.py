"""从底图 public/basemap.jpg 生成水面掩码，给 check_layout.mjs 查「舰船上岸」（用户 2026-10-29 看 048 指出 4:34、8:00、8:17 船开到陆地上）。

底图水面是蓝色（b 比 r 高 8 以上），陆地是土黄色。按 1/4 缩小后逐像素分类，写 build/water-mask.bin（每像素 1 字节，1 = 水）
和 build/water-mask.json（宽、高、缩放）。窄的河道在 1/4 下可能断开，河上的船报「上岸」时要看画面再定。

用法（项目目录）：python ../../../tools/map/water_mask.py
"""
import json
from pathlib import Path

import numpy as np
from PIL import Image

Image.MAX_IMAGE_PIXELS = None
SCALE = 4

im = Image.open("public/basemap.jpg").reduce(SCALE)
a = np.asarray(im).astype(np.int16)
water = (a[..., 2] > a[..., 0] + 8).astype(np.uint8)
Path("build").mkdir(exist_ok=True)
Path("build/water-mask.bin").write_bytes(water.tobytes())
Path("build/water-mask.json").write_text(json.dumps({"width": water.shape[1], "height": water.shape[0], "scale": SCALE}))
print(f"water-mask {water.shape[1]}×{water.shape[0]}，水面占 {water.mean():.0%}")

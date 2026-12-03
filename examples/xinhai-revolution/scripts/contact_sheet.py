"""把 out/qc/mid/*.jpg 拼成 out/qc/sheet*.jpg（每张 3×3，带场景号）"""
import sys
from pathlib import Path
from PIL import Image, ImageDraw
src = Path(sys.argv[1] if len(sys.argv) > 1 else "out/qc/mid")
files = sorted(src.glob("S*.jpg"))
W, H = 960, 540
per = 9
for k in range(0, len(files), per):
    sheet = Image.new("RGB", (W * 3, H * 3), "black")
    for i, f in enumerate(files[k:k + per]):
        im = Image.open(f).resize((W, H))
        ImageDraw.Draw(im).text((10, 10), f.stem, fill="yellow")
        sheet.paste(im, ((i % 3) * W, (i // 3) * H))
    out = src.parent / f"sheet{k // per}.jpg"
    sheet.save(out, quality=80)
    print(out)

"""Commons 图片 → 画中画素材（public/media/<ID>.jpg，1600×900）并写 photo-sources.json。

按 PHOTOS 里的裁切坐标（原图像素 x0, y0, x1, y1，已是 16:9）裁切、缩放；原图在 assets/（只读，不进 Git）。
作者、授权、来源用 Commons API 现查（2026-11-02 核过），写进 photo-sources.json。
从 065 的 prepare_photos.py 拷来，只改 PHOTOS 表。

用法：python scripts/prepare_photos.py
"""

import hashlib
import json
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

from PIL import Image, ImageStat

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "assets"
OUT = ROOT / "public" / "media"
API = "https://commons.wikimedia.org/w/api.php"
UA = {"User-Agent": "MapPie-research/1.0 (personal documentary project)"}

# ID -> (Commons 文件名, 原图文件名前缀, 裁切, 说明)
PHOTOS = {
    "S03-P01": ("File:Sun Yat Sen in 1905.png", "commons-S03-P01-", (0, 120, 1474, 949),
                "孙中山 1905 年照片（西装半身像）；裁头肩"),
    "S12-P01": ("File:Li Yuanhong.jpg", "commons-S12-P01-", (0, 380, 1858, 1425),
                "黎元洪军装像（约 1915 年；帽徽为九角星，非旗帜）；裁头肩"),
    "S14-P01": ("File:Hubert Vos's painting of Yuan Shikai.jpg", "commons-S14-P01-", (0, 380, 1268, 1093),
                "Hubert Vos 1898 年所绘袁世凯油画像（清朝官服）；裁去左上题字"),
    "S16-P01": ("File:HWANG HSING, GEN. GENERAL LCCN2016858954.jpg", "commons-S16-P01-", (0, 1100, 8114, 5664),
                "黄兴坐像（Harris & Ewing 摄，美国国会图书馆藏）；裁头和上身"),
    "S21-P01": ("File:守卫江南制造局的上海起义军.jpg", "commons-S21-P01b-", (0, 0, 600, 338),
                "守卫江南制造局的上海起义军（1911.11）；原图 600 px 宽，用小框；画面里没有旗帜"),
    "S29-P01": ("File:Sun Yat Sen portrait.jpg", "commons-S29-P01-", (0, 40, 636, 640),
                "孙中山肖像（1911 年，上海同生照相馆）；竖幅，裁头肩后两侧补底色"),
    "S36-P01": ("File:Qingtuiweizhaoshu.JPG", "commons-S36-P01-", (420, 0, 1424, 565),
                "清帝退位诏书（1912.2.12）扫描件；取右侧正文部分"),
}
PAD = {"S29-P01"}


def fetch_json(url):
    for i in range(6):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:
            if e.code == 429:
                time.sleep(30 * (i + 1))
                continue
            raise
    raise SystemExit("Commons 429 太多次")


def meta(title):
    q = API + "?" + urllib.parse.urlencode({"action": "query", "titles": title, "prop": "imageinfo", "iiprop": "url|size|extmetadata", "format": "json"})
    page = next(iter(fetch_json(q)["query"]["pages"].values()))
    ii = page["imageinfo"][0]
    m = ii["extmetadata"]
    g = lambda k: m.get(k, {}).get("value")
    clean = lambda s: re.sub(r"<[^>]+>", "", s or "").strip() or None
    return ii, clean(g("Artist")), clean(g("LicenseShortName")), g("LicenseUrl"), clean(g("DateTimeOriginal")), clean(g("Credit"))


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    rows = []
    for pid, (title, prefix, box, notes) in PHOTOS.items():
        src = next(SRC.glob(prefix + "*"))
        im = Image.open(src).convert("RGB")
        c = im.crop(box)
        if pid in PAD:  # 原图不够 16:9：两侧补原图底色
            col = tuple(int(v) for v in ImageStat.Stat(c).median)
            canvas = Image.new("RGB", (round(c.height * 16 / 9), c.height), col)
            canvas.paste(c, ((canvas.width - c.width) // 2, 0))
            c = canvas
        r = c.width / c.height
        assert abs(r - 16 / 9) < 0.02, f"{pid} 裁切不是 16:9：{r:.3f}"
        c.resize((1600, 900), Image.LANCZOS).save(OUT / f"{pid}.jpg", quality=90)
        ii, author, lic, lic_url, date, credit = meta(title)
        rows.append({
            "id": pid, "filename": src.name, "source_page": "https://commons.wikimedia.org/wiki/" + urllib.parse.quote(title.replace(" ", "_")),
            "original_url": ii["url"], "original_width": ii["width"], "original_height": ii["height"],
            "author": author, "credit": credit, "license": lic, "license_url": lic_url, "date": date,
            "sha256": hashlib.sha256(src.read_bytes()).hexdigest(), "checked_on": "2026-11-11",
            "crop": list(box), "notes": notes,
        })
        print(pid, src.name, im.size, "->", box, lic)
        time.sleep(4)
    (ROOT / "photo-sources.json").write_text(json.dumps(rows, ensure_ascii=False, indent=1), encoding="utf-8")


if __name__ == "__main__":
    sys.exit(main())

"""画中画原图：用 Commons API 查授权（LicenseShortName）、下载原图到 assets/（只读，不进 Git）。

只下载授权为公有领域（Public domain / PD / CC0）的；其他授权的只打印出来，不下载。
用法：python scripts/fetch_photos.py
"""

import json
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "assets"
API = "https://commons.wikimedia.org/w/api.php"
UA = {"User-Agent": "MapPie-research/1.0 (personal documentary project)"}

FILES = {
    "S03-P01": "File:Sun Yat Sen in 1905.png",
    "S12-P01": "File:Li Yuanhong.jpg",
    "S12-P01b": "File:Li Yuanhong 01.jpg",
    "S14-P01": "File:Hubert Vos's painting of Yuan Shikai.jpg",
    "S16-P01": "File:HWANG HSING, GEN. GENERAL LCCN2016858954.jpg",
    "S21-P01": "File:上海起义军攻占江南制造局.jpg",
    "S21-P01b": "File:守卫江南制造局的上海起义军.jpg",
    "S29-P01": "File:Sun Yat Sen portrait.jpg",
    "S29-P01b": "File:Dr. Sun Yat-sen, 1910 or 1911.jpg",
    "S36-P01": "File:Qingtuiweizhaoshu.JPG",
}


def get(url):
    for i in range(8):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=120) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            if e.code != 429:
                raise
            time.sleep(int(e.headers.get("Retry-After") or 0) or 30 * (i + 1))
    raise SystemExit("Commons 429 太多次")


def meta(title):
    url = API + "?" + urllib.parse.urlencode({"action": "query", "titles": title, "prop": "imageinfo", "iiprop": "url|size|extmetadata", "format": "json"})
    d = json.loads(get(url))
    page = next(iter(d["query"]["pages"].values()))
    if "imageinfo" not in page:
        return None
    ii = page["imageinfo"][0]
    m = ii["extmetadata"]
    clean = lambda s: re.sub(r"<[^>]+>", "", s or "").strip() or None
    return ii, clean(m.get("LicenseShortName", {}).get("value")), clean(m.get("Artist", {}).get("value"))


def main():
    SRC.mkdir(exist_ok=True)
    for pid, title in FILES.items():
        r = meta(title)
        if r is None:
            print(pid, "没有这个文件", title)
            continue
        ii, lic, artist = r
        ok = bool(lic) and re.search(r"public domain|^pd|cc0", lic, re.I)
        print(pid, ii["width"], "x", ii["height"], "|", lic, "|", artist, "|", "下载" if ok else "不下载")
        if ok:
            ext = Path(urllib.parse.urlparse(ii["url"]).path).suffix
            safe = re.sub(r"[^\w.-]+", "-", title[5:].rsplit(".", 1)[0])[:80]
            dst = SRC / f"commons-{pid}-{safe}{ext}"
            if not dst.exists():
                dst.write_bytes(get(ii["url"]))
        time.sleep(3)


if __name__ == "__main__":
    sys.exit(main())

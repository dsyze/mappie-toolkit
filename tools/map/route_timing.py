"""箭头时刻对旁白：把每场每条路线画出的起止时刻和该场字幕时刻并排列出（AUTHORITY §4「箭头时机」）。

出片前在项目目录跑：python ../../../tools/map/route_timing.py [--scene S18 ...]
读 src/story.ts（场景顺序、LEAD/TAIL）、src/data/voiceover.json、src/data/map.json，
按 src/map/data.ts 的 routeWindow 同样的规则算时间窗（写了 win 的用 win，其余在 10%–82% 平均分配）。
看「退回」「撤」「转向」这类字幕：对应箭头的起始时刻不能早于字幕时刻，否则在 build_data.py 给它写 {"win": [a, b]}。
"""
import argparse
import json
import re
from pathlib import Path


def mmss(t: float) -> str:
    return f"{int(t // 60)}:{t % 60:05.2f}"


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--root", default=".", help="项目目录")
    ap.add_argument("--scene", nargs="*", help="只看这几场")
    args = ap.parse_args()
    root = Path(args.root)
    story = (root / "src/story.ts").read_text(encoding="utf-8")
    ids = re.findall(r'^\s*id: "(S\d+)"', story, re.M)
    num = lambda name, dflt: float(m.group(1)) if (m := re.search(rf"const {name} = ([\d.]+);", story)) else dflt
    lead_first, lead, tail = num("LEAD_FIRST", 1.0), num("LEAD", 0.3), num("TAIL", 0.7)
    vo = json.loads((root / "src/data/voiceover.json").read_text(encoding="utf-8"))
    lines = json.loads((root / "src/data/map.json").read_text(encoding="utf-8"))["lines"]

    t = 0.0
    for i, sid in enumerate(ids):
        ld = lead_first if i == 0 else lead
        dur = ld + vo[sid]["duration"] + tail
        frames = round(dur * 30)
        routes = [l for l in lines if l["scene"] == sid and not l["id"].startswith("path_")]
        if routes and (not args.scene or sid in args.scene):
            print(f"\n{sid}  {mmss(t)}  ({dur:.2f} s)")
            even = [l for l in routes if not l.get("win")]
            span = (0.82 - 0.1) / max(len(even), 1)
            rows = []
            for l in routes:
                if l.get("win"):
                    a, b = l["win"]
                    tag = "win"
                else:
                    k = even.index(l)
                    a, b = 0.1 + span * k, 0.1 + span * (k + 0.85)
                    tag = "均分"
                rows.append((t + round(a * frames) / 30, f"  ▶ {mmss(t + round(a * frames) / 30)}–{mmss(t + round(b * frames) / 30)}  {l['id']}（{tag}）"))
            for c in vo[sid]["captions"]:
                ct = t + ld + c["start"]
                rows.append((ct, f"    {mmss(ct)}  「{c['text']}」"))
            for _, s in sorted(rows, key=lambda x: x[0]):
                print(s)
        t += frames / 30


if __name__ == "__main__":
    main()

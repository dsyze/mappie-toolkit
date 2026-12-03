"""从 script.md 表格的时间列算出每场的计划时长，写进 src/data/planned.json（{场景号: 秒}）；旁白原文写进 src/data/narration.json。

087：照 081 的写法（按时间列相减），另照 067 写出 narration.json（data/timing.py、src/story.ts 在某场没有配音时按字数比例取时刻要用）。
配音已导入（src/data/voiceover.json 40 场都有），图上时刻都按字幕走；planned 只在缺配音的场景占位用。
插入的场景（S26a）时间列没有重排，按各行自己的起止相减。

用法：python scripts/planned_durations.py
"""

import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ROW = re.compile(r"^\|\s*(S\d+[a-z]?)\s*\|\s*(\d+):(\d{2})\s*[–-]\s*(\d+):(\d{2})\s*\|[^|]*\|[^|]*\|([^|]*)\|")


def main():
    out, narr = {}, {}
    for line in (ROOT / "script.md").read_text(encoding="utf-8").splitlines():
        m = ROW.match(line)
        if not m:
            continue
        sid, m0, s0, m1, s1, text = m.groups()
        sec = (int(m1) * 60 + int(s1)) - (int(m0) * 60 + int(s0))
        if sec <= 0:
            raise SystemExit(f"{sid} 的时间列不对：{line[:40]}")
        if sid in out:
            raise SystemExit(f"{sid} 重复")
        out[sid] = sec
        narr[sid] = text.strip()
    data = ROOT / "src" / "data"
    (data / "planned.json").write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")
    (data / "narration.json").write_text(json.dumps(narr, ensure_ascii=False, indent=1), encoding="utf-8")
    total = sum(out.values())
    print(f"{len(out)} 场，合计 {total // 60}:{total % 60:02d} -> src/data/planned.json、narration.json")


if __name__ == "__main__":
    main()

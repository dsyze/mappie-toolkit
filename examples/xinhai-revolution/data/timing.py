"""（087：从 067 拷来，末场改 S39）旁白时刻 → 本场比例（data/build_data.py、data/build_overlays.py 共用；与 src/story.ts 的 v() 同一算法）。

vf(场景, 句子)：旁白里这句话开始的时刻，换算成本场比例。句子写旁白原文里的几个字（标点不算）。
  - 已配音（src/data/voiceover.json 有这一场）：按字幕时刻，在这句话所在的那条字幕里按字数插值；
  - 还没配音：按这句话在本场旁白里的字数位置 × 计划时长（scripts/planned_durations.py）。
  所以配音导入后重跑 build_data.py 即可，不用改表。也可以直接给秒数（数字）。
vf(场景, 句子, end=True)：这句话结束的时刻。
"""

import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "src" / "data"
_VO = json.loads((DATA / "voiceover.json").read_text(encoding="utf-8"))
_PLAN = json.loads((DATA / "planned.json").read_text(encoding="utf-8"))
_NARR = json.loads((DATA / "narration.json").read_text(encoding="utf-8"))
_PUNCT = re.compile(r"[\s，。、；：？！「」《》（）“”‘’·—,.;:?!()\"']")


def _norm(s: str) -> str:
    return _PUNCT.sub("", s)


def lead(sid: str) -> float:
    return 1.0 if sid == "S01" else 0.3


def tail(sid: str) -> float:
    return 2.0 if sid == "S39" else 0.7


def dur(sid: str) -> float:
    if sid in _VO:
        return _VO[sid]["duration"]
    return max(3.0, _PLAN[sid] - lead(sid) - tail(sid))


def tsec(sid: str, x, end: bool = False) -> float:
    if isinstance(x, (int, float)):
        return float(x)
    key = _norm(x)
    caps = _VO.get(sid, {}).get("captions") or []
    if caps:
        for c in caps:
            t = _norm(c["text"])
            i = t.find(key)
            if i >= 0:
                j = i + len(key) if end else i
                return c["start"] + (c["end"] - c["start"]) * min(j, len(t)) / max(len(t), 1)
        # 跨两条字幕：退回全文位置
        full = "".join(_norm(c["text"]) for c in caps)
        i = full.find(key)
        if i < 0:
            raise SystemExit(f"{sid} 的字幕里找不到「{x}」")
        return (i + (len(key) if end else 0)) / len(full) * dur(sid)
    text = _norm(_NARR[sid])
    i = text.find(key)
    if i < 0:
        raise SystemExit(f"{sid} 的旁白里找不到「{x}」")
    return (i + (len(key) if end else 0)) / len(text) * dur(sid)


def vf(sid: str, x, end: bool = False) -> float:
    return round((lead(sid) + tsec(sid, x, end)) / (lead(sid) + dur(sid) + tail(sid)), 3)


def vw(sid: str, a, b, **kw) -> dict:
    """时间窗：从 a 开始画到 b（b 可以是句子，取句末）"""
    fb = vf(sid, b, end=True) if isinstance(b, str) else vf(sid, b)
    return {"win": [vf(sid, a), max(fb, vf(sid, a) + 0.03)], **kw}

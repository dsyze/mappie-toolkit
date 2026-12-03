"""Align existing public/voiceover/*.mp3 files to script.md captions using faster-whisper."""

from __future__ import annotations

import argparse
import difflib
import json
import os
import re
import subprocess
from pathlib import Path

import numpy as np
from faster_whisper import WhisperModel
from pypinyin import lazy_pinyin

REPO = Path(__file__).resolve().parents[2]
_LOCAL_WHISPER = REPO / "shared" / "models" / "faster-whisper-large-v3"
WHISPER = os.environ.get("WHISPER_MODEL") or (str(_LOCAL_WHISPER) if _LOCAL_WHISPER.exists() else "large-v3")
ROW = re.compile(r"^\| (S\d+[a-z]?) \| (\d+):(\d+)–(\d+):(\d+) \| [^|]* \| ([^|]*) \|")
DIGITS = {"0": "ling", "1": "yi", "2": "er", "3": "san", "4": "si", "5": "wu", "6": "liu", "7": "qi", "8": "ba", "9": "jiu"}

_model: WhisperModel | None = None


def get_model() -> WhisperModel:
    global _model
    if _model is None:
        _model = WhisperModel(str(WHISPER), device="cuda", compute_type="float16")
    return _model


def parse_script(script_path: Path) -> dict[str, dict]:
    scenes = {}
    for line in script_path.read_text(encoding="utf-8").splitlines():
        m = ROW.match(line)
        if not m:
            continue
        sid, m1, s1, m2, s2, narr = m.groups()
        planned = (int(m2) * 60 + int(s2)) - (int(m1) * 60 + int(s1))
        narr = re.sub(r"（[^）]*）", "", narr).strip()
        scenes[sid] = {"narration": "" if narr == "—" else narr, "planned": max(3, planned)}
    return scenes


def duration_of(path: Path) -> float:
    out = subprocess.check_output(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", str(path)],
        text=True,
    ).strip()
    return round(float(out), 3)


def split_clauses(text: str, start: float, end: float) -> list[dict]:
    parts = [p.strip() for p in re.split(r"(?<=[，。；！？、])", text) if p.strip()]
    if not parts:
        return []
    tot = sum(max(len(re.sub(r"\W", "", p)), 1) for p in parts)
    cur = start
    caps = []
    for p in parts:
        w = max(len(re.sub(r"\W", "", p)), 1)
        nxt = cur + (end - start) * w / tot
        caps.append({"text": re.sub(r"[，。、；：]$", "", p), "start": round(cur, 3), "end": round(nxt, 3)})
        cur = nxt
    return caps


def whisper_chars(path: Path) -> list[tuple[str, float, float]]:
    raw = subprocess.check_output(
        ["ffmpeg", "-v", "error", "-i", str(path), "-ar", "16000", "-ac", "1", "-f", "f32le", "-"],
    )
    segs, _ = get_model().transcribe(
        np.frombuffer(raw, np.float32),
        language="zh",
        word_timestamps=True,
        initial_prompt="以下是普通话的句子。",
        vad_filter=False,
    )
    chars = []
    for seg in segs:
        for w in seg.words or []:
            tok = re.sub(r"\W", "", w.word)
            if not tok:
                continue
            dt = (w.end - w.start) / len(tok)
            for i, ch in enumerate(tok):
                chars.append((ch, w.start + i * dt, w.start + (i + 1) * dt))
    return chars


def align_captions(text: str, chars: list[tuple[str, float, float]], duration: float) -> tuple[list[dict], float]:
    caps = split_clauses(text, 0.0, duration)
    ref = [lazy_pinyin(ch)[0] for ch in re.sub(r"\W", "", text)]
    hyp = [DIGITS.get(ch) or lazy_pinyin(ch)[0] for ch, _, _ in chars]
    blocks = difflib.SequenceMatcher(None, ref, hyp, autojunk=False).get_matching_blocks()
    idx: list[int | None] = [None] * len(ref)
    for a, b, n in blocks:
        for k in range(n):
            idx[a + k] = b + k
    cer = 1 - sum(n for _, _, n in blocks) / max(len(ref), 1)
    pos = 0
    for c in caps:
        n = len(re.sub(r"\W", "", c["text"]))
        span = range(pos, pos + n)
        s = next((chars[idx[i]][1] for i in span if idx[i] is not None), None)
        e = next((chars[idx[i]][2] for i in reversed(span) if idx[i] is not None), None)
        if s is not None and e is not None:
            c["start"], c["end"] = round(float(s), 3), round(float(e), 3)
        pos += n
    for a, b in zip(caps, caps[1:]):
        if b["start"] > a["end"]:
            a["end"] = b["start"]
    return caps, cer


def process_project(proj: Path) -> None:
    scenes = parse_script(proj / "script.md")
    vo_dir = proj / "public" / "voiceover"
    data_dir = proj / "src" / "data"
    data_dir.mkdir(parents=True, exist_ok=True)
    vo_out: dict = {}
    narr_out: dict = {}
    plan_out: dict = {}
    for sid, sc in scenes.items():
        narr_out[sid] = sc["narration"]
        plan_out[sid] = sc["planned"]
        mp3 = vo_dir / f"{sid}.mp3"
        if sc["narration"] and mp3.is_file():
            dur = duration_of(mp3)
            chars = whisper_chars(mp3)
            caps, cer = align_captions(sc["narration"], chars, dur)
            vo_out[sid] = {
                "narration": sc["narration"],
                "planned": sc["planned"],
                "duration": dur,
                "engine": "fish-colab",
                "cer": round(cer, 4),
                "captions": caps,
            }
        else:
            vo_out[sid] = {"narration": sc["narration"], "planned": sc["planned"], "duration": 0.0, "captions": []}
    (data_dir / "voiceover.json").write_text(json.dumps(vo_out, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    (data_dir / "narration.json").write_text(json.dumps(narr_out, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    (data_dir / "planned.json").write_text(json.dumps(plan_out, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    avg_cer = sum(v.get("cer", 0.0) for v in vo_out.values()) / max(len(vo_out), 1)
    print(f"Aligned {proj.name}: {len(vo_out)} scenes, avg_cer={avg_cer:.4f}", flush=True)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("projects", nargs="+", type=Path)
    args = ap.parse_args()
    for p in args.projects:
        process_project((REPO / p).resolve() if not p.is_absolute() else p.resolve())


if __name__ == "__main__":
    main()

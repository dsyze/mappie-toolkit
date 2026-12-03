"""查中文配音里的哨音伪影（fish-speech 偶尔生成的尖啸，用户 2026-10-29 在 048 一鸦 S01 听出来）。

048 S01 2.36–2.92 秒：「英」字处约 0.56 秒的能量全挤在 1.3–1.9 kHz，电平约 -16 dB，比正常说话还响，
700 Hz 以下几乎没有能量（没有基频）。正常的浊音有基频和低次谐波，清音（s、sh、x）的能量散在 4 kHz 以上，
都不会这样。按 20 ms 一帧：窄带占比高、低频占比低、电平够响，连续 0.25 秒以上算一处。

用法：
  python tools/tts/whistle.py <项目目录 | mp3 ...>     逐场列出命中，有命中退出码 1
  from whistle import detect                           配音脚本里每个种子配完调用（generate_voiceover.py）
"""

import json
import subprocess
import sys
from pathlib import Path

import numpy as np

SR = 48000
FRAME = 960            # 20 ms
NFFT = 2048
BAND = (1200, 2200)    # 哨音所在的窄带
LOW = 700              # 基频和低次谐波的上限
BAND_MIN = 0.60        # 窄带能量占全频的比例下限
LOW_MAX = 0.10         # 低频能量占比上限（没有基频）
LEVEL_MIN = -30.0      # 帧电平下限（dBFS），太轻的听不出来
MIN_DUR = 0.25         # 连续多久算一处（秒）
GAP = 2                # 允许中间夹几帧不满足（40 ms），免得一处被切成几段


def pcm(path: Path) -> np.ndarray:
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32)


def detect(path: Path | str) -> list[tuple[float, float, float, float]]:
    """返回 [(起, 止, 峰值频率 Hz, 平均电平 dB), ...]，没有就是空表。"""
    x = pcm(Path(path))
    if len(x) < NFFT:
        return []
    win = np.hanning(NFFT)
    fr = np.fft.rfftfreq(NFFT, 1 / SR)
    band = (fr >= BAND[0]) & (fr <= BAND[1])
    low = fr < LOW
    flags, peaks, levels = [], [], []
    for i in range(0, len(x) - NFFT, FRAME):
        seg = x[i:i + NFFT]
        level = 10 * np.log10(np.mean(seg ** 2) + 1e-12)
        p = np.abs(np.fft.rfft(seg * win)) ** 2
        tot = p.sum() + 1e-12
        flags.append(level > LEVEL_MIN and p[band].sum() / tot >= BAND_MIN and p[low].sum() / tot < LOW_MAX)
        peaks.append(fr[band][np.argmax(p[band])])
        levels.append(level)
    hits, start, miss = [], None, 0
    for k, f in enumerate(flags + [False] * (GAP + 1)):
        if f:
            start = k if start is None else start
            miss = 0
            last = k
        elif start is not None:
            miss += 1
            if miss > GAP:
                if (last + 1 - start) * FRAME / SR >= MIN_DUR:
                    sl = slice(start, last + 1)
                    hits.append((round(start * FRAME / SR, 2), round((last + 1) * FRAME / SR + (NFFT - FRAME) / SR, 2),
                                 round(float(np.median(peaks[sl]))), round(float(np.mean(levels[sl])), 1)))
                start, miss = None, 0
    return hits


def captions(mp3: Path) -> list[dict]:
    """项目 src/data/voiceover.json 里这一场的字幕（时间相对本场配音），用来标出命中处说的是哪几个字。"""
    vo = mp3.parent.parent.parent / "src" / "data" / "voiceover.json"
    try:
        return json.loads(vo.read_text(encoding="utf-8"))[mp3.stem].get("captions", [])
    except (OSError, KeyError, ValueError):
        return []


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    files: list[Path] = []
    for a in sys.argv[1:] or ["."]:
        p = Path(a)
        files += sorted((p / "public" / "voiceover").glob("S*.mp3")) if p.is_dir() else [p]
    if not files:
        print("没有找到配音文件")
        return 2
    n = 0
    for f in files:
        caps = captions(f)
        for s, e, hz, db in detect(f):
            n += 1
            said = "".join(c["text"] for c in caps if c["end"] > s and c["start"] < e)
            print(f"{f.parent.parent.parent.name}/{f.name}  {s:6.2f}–{e:6.2f}s  约 {hz:.0f} Hz  {db:.0f} dB  「{said}」")
    print(f"共 {len(files)} 个文件，哨音 {n} 处" if n else f"共 {len(files)} 个文件，没有哨音")
    return 1 if n else 0


if __name__ == "__main__":
    sys.exit(main())

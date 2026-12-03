"""去掉中文配音停顿里的低频电流声（原版参考音 参考01.wav 带的 50–90 Hz 嗡声，会被 fish-speech 克隆进配音）。

就地处理一个项目的 public/voiceover/S*.mp3：两级陡切 90 Hz 以下 → 轻度频谱降噪 → 门限把停顿压静 →
固定增益补回原来的响度（不用动态 loudnorm，免得把停顿再抬起来）→ 限幅到 -1 dBFS。
门限只改音量、不移动时间，字幕时间轴和 src/data/voiceover.json 都不用动。原文件在 Git 里，可以随时退回。

用法：python tools/tts/dehum.py <项目目录> [S01 S02 ...]
2026-10-22 起参考音换成 参考01-降噪.wav，新配的音不再需要这一步；这个脚本给换参考音以前配好的项目补救。
"""

import re
import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np

CHAIN = ("highpass=f=90:poles=2,highpass=f=90:poles=2,afftdn=nr=12:nf=-55,"
         "agate=threshold=0.02:range=0.001:ratio=10:attack=5:release=150")
SR = 44100


def pcm(path: Path) -> np.ndarray:
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).copy()


def lufs(path: Path) -> float:
    r = subprocess.run(["ffmpeg", "-v", "info", "-i", str(path), "-af", "ebur128", "-f", "null", "-"],
                       capture_output=True, text=True, errors="ignore").stderr
    return float(re.findall(r"I:\s+(-?[\d.]+) LUFS", r)[-1])


def gap_floor(x: np.ndarray) -> float:
    """最安静的 5% 的 20 ms 帧的电平中位数（停顿底噪）"""
    w = 882
    n = len(x) // w
    rms = 20 * np.log10(np.sqrt((x[:n * w].reshape(n, w) ** 2).mean(1)) + 1e-9)
    return float(np.median(np.sort(rms)[:max(5, int(n * .05))]))


def main():
    proj = Path(sys.argv[1])
    only = set(sys.argv[2:])
    src = proj / "public" / "voiceover"
    print("段   停顿底噪 原 → 新 (dB)   响度 原 → 新 (LUFS)   时长差 (s)")
    with tempfile.TemporaryDirectory() as td:
        for f in sorted(src.glob("S*.mp3")):
            if only and f.stem not in only:
                continue
            tmp = Path(td) / "a.wav"
            out = Path(td) / "b.mp3"
            subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(f), "-af", CHAIN, "-ar", str(SR), "-ac", "1", str(tmp)], check=True)
            l0 = lufs(f)
            gain = l0 - lufs(tmp)
            subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(tmp), "-af", f"volume={gain:.2f}dB,alimiter=limit=0.89:level=false",
                            "-ar", str(SR), "-ac", "1", "-b:a", "160k", str(out)], check=True)
            a, b = pcm(f), pcm(out)
            print(f"{f.stem}   {gap_floor(a):7.1f} → {gap_floor(b):7.1f}      {l0:6.1f} → {lufs(out):6.1f}      {(len(b) - len(a)) / SR:+.3f}")
            f.write_bytes(out.read_bytes())


if __name__ == "__main__":
    main()

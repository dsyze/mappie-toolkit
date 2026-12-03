"""章预览响度（11-10，照第三章 sfx 版做法）：量 Remotion 出片的整体响度，整体增益到 −14 LUFS、短限幅（真峰值约 −1.5 dB），视频流直接拷贝。
python scripts/loud_preview.py build/ue/ch4-preview-raw.mp4 build/ue/ch4-preview-540p-sfx.mp4"""
from __future__ import annotations

import json
import re
import subprocess
import sys

TARGET = -14.0


def measure(path: str, af: str = "") -> dict:
    r = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", path, "-af", (af + "," if af else "") + "loudnorm=I=-14:TP=-1.5:print_format=json",
                        "-f", "null", "-"], capture_output=True, text=True, encoding="utf-8", errors="replace")
    return json.loads(re.findall(r"\{[^{}]*\}", r.stderr)[-1])


def main():
    src, dst = sys.argv[1], sys.argv[2]
    m = measure(src)
    gain = TARGET - float(m["input_i"])
    limit = 0.76
    # 11-10：换爱给网炮声后开炮瞬态更尖，限幅 0.76 时真峰值仍到 −0.2 dB → 真峰值高于 −1 dB 就把限幅再压一档重做（最多 3 次）
    for _ in range(4):
        af = f"volume={gain:.2f}dB,alimiter=limit={limit:.2f}:attack=2:release=60:level=false"
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", src, "-c:v", "copy", "-af", af, "-c:a", "aac", "-b:a", "192k", dst], check=True)
        m2 = measure(dst)
        if float(m2["input_tp"]) <= -1.0:
            break
        limit *= 0.88
    print(f"原 {float(m['input_i']):.1f} LUFS → 增益 {gain:+.2f} dB、限幅 {limit:.2f} → {float(m2['input_i']):.1f} LUFS，真峰值 {float(m2['input_tp']):.2f} dB")


if __name__ == "__main__":
    main()

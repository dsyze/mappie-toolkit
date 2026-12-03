"""Fish Audio 官网（fish.audio）配音：本机 fish-speech 之外的两条路径，供各项目 generate_voiceover.py 调用。

1. --engine fishcloud：调官方 API（POST https://api.fish.audio/v1/tts），音色用用户在官网上传参考音后建的模型。
   - API Key：环境变量 FISH_API_KEY（官网 API Keys 页面申请；不进仓库）。
   - 模型 ID：环境变量 FISH_MODEL_ID（官网音色页面地址里那串 32 位 ID）。
   - 生成模型：环境变量 FISH_TTS_MODEL，默认 s2.1-pro（用户 2026-11-04 定：网页上也用 S2.1 Pro、语速 1.1x）。
   - API 按字数计费，和官网会员额度是两回事（余额不足返回 402）。
2. --engine fishweb（平时用这条，用户 2026-11-04：API 太贵）：用户在官网网页上配好、下载，脚本导入。
   - 先跑 --export-web：写出 build/voiceover-web/全文.txt（整期一段，一次复制）和 台词.txt（单场重配用），
     文字都已按读音表换成同音写法。
   - 整期配好的下载文件名带「全文」放回 build/voiceover-web/（网页一次配不完就分 全文1、全文2……按文件名顺序接）；
     脚本整段转写、按拼音逐字对齐稿子，在场与场之间的停顿处切开（split/<场次>.wav）。
   - 某场不合格就单场重配，文件名带场次号（S05.mp3、S05-2.wav 都认）放回；和整段切出的那条一起比，挑最好的。

两条路径之后的处理和本机 fish 一样：裁首尾静音 → Whisper 对齐字幕、算字错率 → 哨音检测 → 降噪、响度统一。
"""

from __future__ import annotations

import difflib
import json
import os
import subprocess
import re
import time
import urllib.error
import urllib.request
from pathlib import Path

import numpy as np

API_URL = "https://api.fish.audio/v1/tts"
CUT_MAX_DB = -45.0   # 整段切场的切点电平上限（切点前后 20 ms 的最大 RMS）
AUDIO_EXT = {".mp3", ".wav", ".m4a", ".flac", ".ogg", ".opus", ".aac"}


def env(name: str) -> str | None:
    """先读进程环境变量；读不到再查 Windows 用户环境变量（setx 之后、终端还没重开时）。"""
    if os.environ.get(name):
        return os.environ[name]
    try:
        import winreg

        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, "Environment") as k:
            return winreg.QueryValueEx(k, name)[0]
    except OSError:
        return None


def synth_cloud(text: str, out: Path, temperature: float = 0.7, top_p: float = 0.7) -> None:
    """调一次官方 API，原始音频写到 out（wav，44.1 kHz 单声道）。每次调用采样不同，重试就是换一条。"""
    key, model_id = env("FISH_API_KEY"), env("FISH_MODEL_ID")
    if not key or not model_id:
        raise SystemExit("缺少环境变量 FISH_API_KEY / FISH_MODEL_ID（见 tools/tts/fish_cloud.py 开头）")
    body = {
        "text": text,
        "reference_id": model_id,
        "format": "wav",
        "sample_rate": 44100,
        "temperature": temperature,
        "top_p": top_p,
        "normalize": False,  # 数字已经在稿子里写成汉字；不让服务端改写，字幕才对得上
        "latency": "normal",
        "prosody": {"speed": 1.0},
    }
    req = urllib.request.Request(
        API_URL, data=json.dumps(body, ensure_ascii=False).encode("utf-8"), method="POST",
        headers={"Authorization": f"Bearer {key}", "Content-Type": "application/json",
                 "model": env("FISH_TTS_MODEL") or "s2.1-pro"})
    for attempt in range(4):
        try:
            with urllib.request.urlopen(req, timeout=600) as r:
                out.write_bytes(r.read())
            return
        except urllib.error.HTTPError as e:
            msg = e.read()[:300].decode("utf-8", "replace")
            if e.code in (401, 402):
                raise SystemExit(f"Fish Audio API {e.code}：{msg}（401 = Key 不对，402 = API 余额不足）")
            if attempt == 3:
                raise RuntimeError(f"Fish Audio API {e.code}：{msg}")
            print(f"  fish 官网 API {e.code}，{20 * (attempt + 1)} 秒后重试", flush=True)
        except (urllib.error.URLError, TimeoutError) as e:
            if attempt == 3:
                raise
            print(f"  fish 官网 API 连接失败（{e}），重试", flush=True)
        time.sleep(20 * (attempt + 1))


def web_dir(root: Path) -> Path:
    return root / "build" / "voiceover-web"


def web_takes(root: Path, sid: str) -> list[Path]:
    """这一场的候选音频：整段切出来的 split/<场次>.wav，加上 build/voiceover-web/ 里文件名含场次号的单场重配（S1 与 S10 不混）。"""
    d = web_dir(root)
    if not d.exists():
        return []
    pat = re.compile(rf"(?<![A-Za-z0-9]){re.escape(sid)}(?![0-9a-z])", re.I)
    out = sorted(p for p in d.iterdir() if p.suffix.lower() in AUDIO_EXT and pat.search(p.stem))
    cut = d / "split" / f"{sid}.wav"
    return ([cut] if cut.exists() else []) + out


def full_takes(root: Path) -> list[Path]:
    """整段配的音频：文件名含「全文」，按文件名顺序首尾相接（网页一次配不完时分成 全文1、全文2……）。"""
    d = web_dir(root)
    if not d.exists():
        return []
    return sorted(p for p in d.iterdir() if p.suffix.lower() in AUDIO_EXT and "全文" in p.stem)


def _ff(*args, cwd=None) -> None:
    subprocess.run(["ffmpeg", "-v", "error", "-y", *map(str, args)], check=True, cwd=cwd)


def split_full(root: Path, scenes: dict[str, str], whisper_chars, digits: dict) -> None:
    """把整段配音按场切开，写到 build/voiceover-web/split/<场次>.wav。

    整段转写一遍，在不带声调的拼音上和稿子逐字对齐；每场取第一个、最后一个对上的字，
    相邻两场在上一场末字和下一场首字之间的停顿正中切开（之后 finish() 再裁首尾静音）。
    音频和稿子都没变时不重切。"""
    from pypinyin import lazy_pinyin

    takes = full_takes(root)
    if not takes:
        return
    d = web_dir(root) / "split"
    stamp = d / "_source.txt"
    sig = "\n".join(f"{p.name} {p.stat().st_size} {p.stat().st_mtime_ns}" for p in takes)
    sig += "\n" + json.dumps(scenes, ensure_ascii=False)
    if stamp.exists() and stamp.read_text(encoding="utf-8") == sig:
        return
    d.mkdir(parents=True, exist_ok=True)
    for old in d.glob("S*.wav"):
        old.unlink()
    # 各自转成 44.1 kHz 单声道再拼，格式不同的几段也能接
    parts = []
    for i, p in enumerate(takes):
        q = d / f"_part{i}.wav"
        _ff("-i", p, "-ac", 1, "-ar", 44100, q)
        parts.append(q)
    lst = d / "_list.txt"
    lst.write_text("".join(f"file '{q.name}'\n" for q in parts), encoding="utf-8")
    full = d / "_full.wav"
    _ff("-f", "concat", "-safe", 0, "-i", lst.name, "-c", "copy", full.name, cwd=d)
    for q in parts:
        q.unlink()
    lst.unlink()
    print(f"整段配音 {len(takes)} 个文件，转写对齐中……", flush=True)
    chars = whisper_chars(full)

    sids = [s for s, t in scenes.items() if t]
    ref, owner = [], []
    for k, sid in enumerate(sids):
        for ch in re.sub(r"\W", "", scenes[sid]):
            ref.append(lazy_pinyin(ch)[0])
            owner.append(k)
    hyp = [digits.get(ch) or lazy_pinyin(ch)[0] for ch, _, _ in chars]
    first: list[float | None] = [None] * len(sids)
    last: list[float | None] = [None] * len(sids)
    hit = [0] * len(sids)
    for a, b, n in difflib.SequenceMatcher(None, ref, hyp, autojunk=False).get_matching_blocks():
        for j in range(n):
            k = owner[a + j]
            if first[k] is None:
                first[k] = chars[b + j][1]
            last[k] = chars[b + j][2]
            hit[k] += 1
    size = [owner.count(k) for k in range(len(sids))]
    end_all = float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0",
                                    str(full)], capture_output=True, text=True, check=True).stdout)
    # 场间切点落在静音正中：Whisper 的逐字时间不准（±0.3 秒），按它取中点会把上一场末字的尾音切进下一场开头，
    # 开头这一小截杂音会让 Whisper 整句幻听成「请不吝点赞订阅……」（064 S23、S31，2026-11-04）
    det = subprocess.run(["ffmpeg", "-i", str(full), "-af", "silencedetect=n=-40dB:d=0.2", "-f", "null", "-"],
                         capture_output=True, text=True).stderr
    sil = [(float(a), float(b)) for a, b in re.findall(r"silence_start: ([\d.]+)[\s\S]*?silence_end: ([\d.]+)", det)]

    # 没有 0.2 秒以上静音时（场间只停了 0.1 秒），切在两字之间最安静的 20 毫秒处，不取中点：
    # 066 S34 末字「去」按中点切掉了尾音，听成「回来」，尾音跑到 S35 开头（用户 2026-11-07 发现）
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(full), "-ac", "1", "-ar", "16000", "-f", "f32le", "-"],
                         capture_output=True, check=True).stdout
    pcm = np.frombuffer(raw, np.float32)
    env = np.sqrt(np.convolve(pcm.astype(np.float64) ** 2, np.ones(320) / 320, mode="same"))[::80]   # 5 ms 一点，20 ms 窗

    def quietest(lo: float, hi: float) -> float:
        i0, i1 = max(int(lo * 200), 0), min(int(hi * 200), len(env) - 1)
        if i1 <= i0:
            return (lo + hi) / 2
        seg = env[i0:i1 + 1]
        quiet = seg < 10 ** (CUT_MAX_DB / 20)
        if quiet.any():                              # 取最长的一段安静区的正中（场间停顿通常最长；字内的短停顿不选）
            best, run, start = (0, 0), 0, 0
            for j, q in enumerate(np.append(quiet, False)):
                if q:
                    start, run = (j, 1) if run == 0 else (start, run + 1)
                else:
                    if run > best[0]:
                        best = (run, start)
                    run = 0
            return (i0 + best[1] + best[0] / 2) / 200
        return (i0 + int(np.argmin(seg))) / 200

    def cut(prev_end: float, next_start: float) -> float:
        lo, hi = min(prev_end, next_start) - 0.6, max(prev_end, next_start) + 0.6
        best = max(((min(b, hi) - max(a, lo), (a + b) / 2) for a, b in sil if b > lo and a < hi), default=None)
        if best and best[0] > 0.15:
            return best[1]
        return quietest(min(prev_end, next_start) - 0.4, max(prev_end, next_start) + 0.4)   # Whisper 字时间 ±0.3 秒

    def cut_level_db(t_cut: float) -> float:
        i = int(t_cut * 200)
        seg = env[max(i - 4, 0):i + 5]               # 切点前后各 20 ms
        return float(20 * np.log10(seg.max() + 1e-9)) if len(seg) else -180.0

    bad, loud = [], []
    for k, sid in enumerate(sids):
        if first[k] is None or hit[k] < 0.5 * size[k]:
            bad.append(sid)
            continue
        prev = next((last[j] for j in range(k - 1, -1, -1) if last[j] is not None), None)
        nxt = next((first[j] for j in range(k + 1, len(sids)) if first[j] is not None), None)
        a = 0.0 if prev is None else cut(prev, first[k])
        b = end_all if nxt is None else cut(last[k], nxt)
        _ff("-i", full, "-ss", f"{a:.3f}", "-to", f"{b:.3f}", d / f"{sid}.wav")
        for t_cut, side in ((a, "开头"), (b, "结尾")):
            if 0.0 < t_cut < end_all:
                lv = cut_level_db(t_cut)
                if lv > CUT_MAX_DB:
                    loud.append(f"{sid}{side}（{t_cut:.2f}s，{lv:.0f} dB）")
    stamp.write_text(sig, encoding="utf-8")
    print(f"整段切成 {len(sids) - len(bad)} 场"
          + (f"；整段里找不到、没切的（没配到、漏读或读串了，单场在官网重配）：{' '.join(bad)}" if bad else ""), flush=True)
    # 切点自检：切点前后 20 ms 的电平高于 CUT_MAX_DB 就是切在了字或气口上（尾音会跑到下一场），列出来要人工听
    if loud:
        print(f"  ⚠ 切点有声 {len(loud)} 处，要人工听接缝（换气太短时可在官网把这两场之间的停顿加长后重配）：{' '.join(loud)}", flush=True)
    else:
        print(f"  切点自检通过：{2 * (len(sids) - len(bad)) - 2} 个切点都低于 {CUT_MAX_DB} dB", flush=True)


def export_web(root: Path, scenes: dict[str, str], spoken) -> Path:
    """写出网页配音用的两份文字：全文.txt（整期一段，一次复制）和 台词.txt（单场重配用，带场次号）。"""
    d = web_dir(root)
    d.mkdir(parents=True, exist_ok=True)
    # 每场一段，空行分开（网页配音在段间会停顿，切场就切在这里）
    full = d / "全文.txt"
    full.write_text("\n\n".join(spoken(t) for t in scenes.values() if t) + "\n", encoding="utf-8")
    out = d / "台词.txt"
    lines = ["# 单场重配用：生成、下载，文件名带场次号（如 S05.mp3）放回这个文件夹；同一场可以放几条，脚本挑最好的。",
             "# 整期一次配用同目录的 全文.txt，下载的文件名带「全文」。文字已按读音表换成同音写法，不要改。", ""]
    for sid, text in scenes.items():
        if text:
            lines += [f"【{sid}】", spoken(text), ""]
    out.write_text("\n".join(lines), encoding="utf-8")
    return full

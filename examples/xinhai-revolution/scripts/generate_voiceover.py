"""从 script.md 的分场表读取旁白，逐场生成配音，并输出字幕时间轴。

输出：
  public/voiceover/<场景号>.mp3
  src/data/voiceover.json   {场景号: {duration, narration, captions: [{text, start, end}]}}

全片只有旁白，没有角色台词；Flow 素材一律静音使用。

运行（项目根目录）：python scripts/generate_voiceover.py [--only S01 S02] [--engine fish|edge|sapi] [--force] [--post]

--engine fish（默认，正式）：本机 fish-speech WebUI（仓库的 语音工作区；Windows 上是 Docker CPU 版，Mac 上是原生 MPS 版，
见 docs/AUTHORITY.md §16；地址默认 http://127.0.0.1:7860，可用环境变量 FISH_URL 改），
用参考音频克隆音色。Windows CPU 推理约 30 倍实时，全片要几个小时；已用 fish 生成且文字未改的场景默认跳过（--force 重做）。
生成后用 Whisper 转写回来：一是按字对齐字幕时间，二是检查错字漏字，字错率高就换种子重试。
fish 原始输出存在 build/voiceover-raw/，降噪后再放进 public/voiceover/；
--post：只把 build/voiceover-raw/ 里的原始输出重新降噪一遍（调了 CLEAN 参数后用，几秒钟）。
--engine fishcloud：Fish Audio 官网 API，音色用用户在官网上传参考音建的模型（环境变量 FISH_API_KEY、FISH_MODEL_ID，
见 tools/tts/fish_cloud.py）；每场最多试三次，挑法同本机 fish。
--engine fishweb（平时用这条）：用户在官网网页上配好、下载的音频。先跑 --export-web 写出 build/voiceover-web/全文.txt，
整期一次粘贴生成，下载的文件名带「全文」放回 build/voiceover-web/，脚本按拼音对齐稿子、在场间停顿处切开；
不合格的场次单场重配（台词.txt），文件名带场次号放回，和切出的那条一起比、挑最好的。
两条官网路径之后的字幕对齐、字错率、哨音检测、降噪都和本机 fish 一样（AUTHORITY §4）。
--engine edge：edge-tts（2026-10 起服务端 403，不可用）。
--engine sapi：临时导轨音，Windows 自带的 Huihui 语音，字幕按字数比例分配时间。

英文版（docs/AUTHORITY.md「英文版」）：--lang en，读 script.en.md，默认 --engine azure。
输出 public/voiceover-en/ 和 src/data/voiceover.en.json。
Azure Speech 的 key 和区域从环境变量 AZURE_SPEECH_KEY、AZURE_SPEECH_REGION 读，不进仓库；
音色用 --voice 指定（默认 en-US-BrianMultilingualNeural，用户 2026-10-14 选定）。字幕时间轴直接取 Azure 的逐词边界，不用 Whisper。
"""

import argparse
import asyncio
import difflib
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
from pathlib import Path

import aiohttp
import edge_tts

VOICE = "zh-CN-XiaoxiaoNeural"
RATE = "+0%"
SPEED = 1.0  # fish：生成后整体变速（ffmpeg atempo，不改音高）；参考03 原速 1.0（用户 2026-10-31定，约 3.9 字/秒；参考01 的旧项目仍是 1.05，AUTHORITY §4），字幕按变速后的音频对齐

ROOT = Path(__file__).resolve().parent.parent
# 中文的路径；--lang en 时在 main() 里换成英文的
SCRIPT = ROOT / "script.md"
OUT_DIR = ROOT / "public" / "voiceover"
RAW_DIR = ROOT / "build" / "voiceover-raw"
JSON_OUT = ROOT / "src" / "data" / "voiceover.json"
AZURE_VOICE = "en-US-BrianMultilingualNeural"

# fish-speech 音色克隆
FISH_URL = os.environ.get("FISH_URL", "http://127.0.0.1:7860")
# 系统代理（如 127.0.0.1:7897）开着时，httpx 会把本机请求也转给代理，返回 502
os.environ["NO_PROXY"] = os.environ["no_proxy"] = "127.0.0.1,localhost"
# 仓库根目录：向上找 tools/map，不写死盘符或目录层级
REPO = next(p for p in ROOT.parents if (p / "tools" / "map").exists())
# 开源示例参考音频（可通过环境变量 FISH_REF / FISH_REF_TEXT 覆盖）
FISH_REF = Path(os.environ.get("FISH_REF", str(REPO / "shared" / "tts" / "mappie_oss_ref.wav")))
FISH_REF_TEXT = os.environ.get("FISH_REF_TEXT", "山脉与河流塑造了文明的疆界，而历史的每一次转折，都在地图上留下了印记。")
_LOCAL_WHISPER = REPO / "shared" / "models" / "faster-whisper-large-v3"
WHISPER = os.environ.get("WHISPER_MODEL") or (str(_LOCAL_WHISPER) if _LOCAL_WHISPER.exists() else "large-v3")
MAX_CER = 0.08
# 多音字读音表（shared/tts/polyphones.tsv + 项目 data/polyphones.tsv）：送给 fish 的文字换成同音写法，字幕和字错率仍按原文
sys.path.insert(0, str(REPO / "tools" / "tts"))
from polyphones import load_table, to_spoken  # noqa: E402
# 哨音伪影检测（tools/tts/whistle.py）：命中的种子和字错率超标一样算不合格
from whistle import detect as detect_whistle  # noqa: E402
try:
    import fish_cloud  # noqa: E402  可选：Fish Audio 官网路径
except ImportError:
    fish_cloud = None
WHISTLE: dict[str, list] = {}  # 三个种子都有哨音时，留用那条的命中时段，写进 voiceover.json 的 whistle 字段
# 降噪：参考03 是 44.1 kHz（源 48 kHz），克隆出的人声能到 10 kHz 以上，12 kHz 以上滤掉（参考01 只有 11 kHz，旧项目滤 6.5 kHz 以上）；
# 再做频谱降噪，并用门限把句间停顿压干净（底噪约 -47 dB → -70 dB）
CLEAN = ("highpass=f=70,lowpass=f=12000,afftdn=nr=18:nf=-60:tn=1,"
         "agate=threshold=0.01:ratio=4:attack=5:release=120,loudnorm=I=-16:TP=-1.5:LRA=11")

DIGITS = dict(zip("0123456789", ["ling", "yi", "er", "san", "si", "wu", "liu", "qi", "ba", "jiu"]))
ROW = re.compile(r"^\| (S\d+[a-z]?) \| (\d+):(\d+)–(\d+):(\d+) \| [^|]* \| ([^|]*) \|")
# 字幕在句内再按这些标点切成短句
CLAUSE = re.compile(r"(?<=[，；：。！？])")


def parse_script() -> dict[str, dict[str, str]]:
    scenes = {}
    for line in SCRIPT.read_text(encoding="utf-8").splitlines():
        m = ROW.match(line)
        if not m:
            continue
        sid, m0, s0, m1, s1, narration = m.groups()
        # 旁白列里的全角括号是镜头说明（012 起的写法），不念；051 旁白里没有
        narration = re.sub(r"（[^）]*）", "", narration).strip() or "—"
        scenes[sid] = {
            "narration": "" if narration == "—" else narration,
            # 脚本时间列给出的计划时长（秒），动态分镜按它与实际配音时长取大
            "planned": (int(m1) * 60 + int(s1)) - (int(m0) * 60 + int(s0)),
        }
    return scenes


def duration_of(path: Path) -> float:
    out = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)],
        capture_output=True,
        text=True,
        check=True,
    )
    return float(out.stdout.strip())


def split_clauses(text: str, start: float, end: float) -> list[dict]:
    """把一段话切成字幕短句，按字数比例分配时间：句号处必断，逗号处攒够 6 字才断。"""
    parts = [p for p in CLAUSE.split(text) if p.strip()]
    merged: list[str] = []
    buf = ""
    for p in parts:
        buf += p
        if len(re.sub(r"\W", "", buf)) >= 6 or buf[-1] in "。！？":
            merged.append(buf)
            buf = ""
    if buf:
        if merged and len(re.sub(r"\W", "", buf)) < 6:
            merged[-1] += buf
        else:
            merged.append(buf)
    weights = [max(1, len(re.sub(r"\W", "", p))) for p in merged]
    total = sum(weights)
    caps, t = [], start
    for p, w in zip(merged, weights):
        dt = (end - start) * w / total
        caps.append({"text": p.rstrip("，；：。"), "start": round(t, 3), "end": round(t + dt, 3)})
        t += dt
    return caps


async def synth(text: str, voice: str, path: Path) -> list[dict]:
    # 连续请求时服务端偶尔返回 403，退避重试
    for attempt in range(6):
        try:
            return await synth_once(text, voice, path)
        except aiohttp.WSServerHandshakeError as e:
            wait = 15 * 2**attempt
            print(f"  {e.status}, retry in {wait}s")
            await asyncio.sleep(wait)
    raise RuntimeError(f"TTS failed: {path.name}")


async def synth_once(text: str, voice: str, path: Path) -> list[dict]:
    comm = edge_tts.Communicate(text, voice, rate=RATE, boundary="SentenceBoundary")
    sentences = []
    with path.open("wb") as f:
        async for chunk in comm.stream():
            if chunk["type"] == "audio":
                f.write(chunk["data"])
            elif chunk["type"] == "SentenceBoundary":
                # offset/duration 单位 100ns
                s = chunk["offset"] / 1e7
                sentences.append({"text": chunk["text"], "start": s, "end": s + chunk["duration"] / 1e7})
    return sentences


SAPI_PS = r"""
Add-Type -AssemblyName System.Speech
$s = New-Object System.Speech.Synthesis.SpeechSynthesizer
$s.SelectVoice('{voice}')
$s.Rate = {rate}
$s.SetOutputToWaveFile('{wav}')
$s.Speak([IO.File]::ReadAllText('{txt}', [Text.Encoding]::UTF8))
$s.Dispose()
"""


def synth_sapi(text: str, path: Path, voice: str = "Microsoft Huihui Desktop", rate: int = 3) -> list[dict]:
    with tempfile.TemporaryDirectory() as td:
        txt, wav = Path(td) / "t.txt", Path(td) / "t.wav"
        txt.write_text(text, encoding="utf-8")
        ps = SAPI_PS.format(voice=voice, rate=rate, wav=wav, txt=txt)
        subprocess.run(["powershell", "-NoProfile", "-Command", ps], check=True)
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(wav), "-b:a", "128k", str(path)], check=True)
    return []


_fish = None
_whisper = None


# 单条合成最长等多久（秒）；CPU 上 20 秒的句子约 10 分钟
FISH_TIMEOUT = 900


def fish_client():
    global _fish
    if _fish is None:
        from gradio_client import Client

        _fish = Client(FISH_URL, verbose=False)
    return _fish


def whisper_chars(path: Path, prompt: str | None = "以下是普通话的句子。", skip: float = 0.0) -> list[tuple[str, float, float]]:
    """转写音频，返回逐字 (字, 起, 止)。skip：跳过开头几秒（时间仍按原音频算）。"""
    global _whisper
    import numpy as np
    from faster_whisper import WhisperModel

    if _whisper is None:
        # Windows 有 NVIDIA 显卡走 CUDA；Mac 没有 CUDA，faster-whisper 只能用 CPU（int8，一场十几秒，够用）
        if sys.platform == "darwin":
            _whisper = WhisperModel(str(WHISPER), device="cpu", compute_type="int8")
        else:
            _whisper = WhisperModel(str(WHISPER), device="cuda", compute_type="float16")
    # faster-whisper 自带的解码和本机 av 版本不兼容，用 ffmpeg 解码
    raw = subprocess.run(["ffmpeg", "-v", "error", "-ss", str(skip), "-i", str(path), "-ac", "1", "-ar", "16000",
                          "-f", "f32le", "-"], capture_output=True, check=True).stdout
    segs, _ = _whisper.transcribe(np.frombuffer(raw, np.float32), language="zh", word_timestamps=True,
                                  initial_prompt=prompt,
                                  # 长音频（官网整段配音）开着「接上文」会整段漏转：074 十一分钟丢了约一千字（2026-11-04），关掉
                                  condition_on_previous_text=False)
    chars = []
    for seg in segs:
        for w in seg.words:
            t = re.sub(r"\W", "", w.word)
            step = (w.end - w.start) / max(len(t), 1)
            for i, ch in enumerate(t):
                chars.append((ch, skip + w.start + step * i, skip + w.start + step * (i + 1)))
    return chars


def align_captions(text: str, chars: list[tuple[str, float, float]], duration: float) -> tuple[list[dict], float]:
    """按 Whisper 逐字时间给字幕定时。在不带声调的拼音上对齐，同音错字（至正→治政）不算错。
    返回字幕和字错率（读错、漏读、多读）。"""
    from pypinyin import lazy_pinyin

    caps = split_clauses(text, 0.0, duration)
    # 逐字转拼音，保持和字的下标一一对应
    ref = [lazy_pinyin(ch)[0] for ch in re.sub(r"\W", "", text)]
    # Whisper 常把年份写成阿拉伯数字（九〇七 → 907），按读音换回来再比
    hyp = [DIGITS.get(ch) or lazy_pinyin(ch)[0] for ch, _, _ in chars]
    blocks = difflib.SequenceMatcher(None, ref, hyp, autojunk=False).get_matching_blocks()
    # 参考文本每个字 → 转写里对应字的下标，对不上的为 None
    idx: list[int | None] = [None] * len(ref)
    for a, b, n in blocks:
        for k in range(n):
            idx[a + k] = b + k
    cer = 1 - sum(n for _, _, n in blocks) / max(len(ref), 1)

    pos = 0
    for c in caps:
        n = len(re.sub(r"\W", "", c["text"]))
        span = range(pos, pos + n)
        # 句首/句尾的字没对上，就向内找最近对上的字
        s = next((chars[idx[i]][1] for i in span if idx[i] is not None), None)
        e = next((chars[idx[i]][2] for i in reversed(span) if idx[i] is not None), None)
        if s is not None and e is not None:
            c["start"], c["end"] = round(float(s), 3), round(float(e), 3)
        pos += n
    # 相邻字幕首尾衔接，避免中间空档闪烁
    for a, b in zip(caps, caps[1:]):
        if b["start"] > a["end"]:
            a["end"] = b["start"]
    return caps, cer


def synth_fish(text: str, path: Path, seed: int) -> None:
    from gradio_client import handle_file

    with tempfile.TemporaryDirectory() as td:
        # 统一转成 44.1 kHz 单声道
        ref = Path(td) / "ref.wav"
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(FISH_REF), "-ac", "1", "-ar", "44100", str(ref)],
                       check=True)
        # WebUI 偶尔断流（CancelledError），重连重试，不让整轮中断
        for attempt in range(3):
            try:
                # 用 submit + 超时等待：WebUI 偶尔连接还在、却不再返回结果（006 跑到 S24 时卡住 10 分钟以上）
                job = fish_client().submit(text, "", handle_file(str(ref)), FISH_REF_TEXT, 1024, 300, 0.8, 1.1,
                                           0.8, seed, "on", api_name="/partial")
                audio, err = job.result(timeout=FISH_TIMEOUT)
                break
            except Exception as e:  # noqa: BLE001
                if attempt == 2:
                    raise
                print(f"  fish 断流，重试（{type(e).__name__}）", flush=True)
                global _fish
                _fish = None
                time.sleep(30)
    if err or not audio:
        raise RuntimeError(f"fish-speech: {err}")
    finish(audio, path)


def finish(audio, path: Path) -> None:
    # 原始输出只去掉首尾静音，存档
    trim = "silenceremove=start_periods=1:start_threshold=-45dB"
    af = f"{trim},areverse,{trim},areverse"
    if SPEED != 1.0:
        af += f",atempo={SPEED}"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", audio, "-af", af, "-ar", "44100", "-b:a", "192k", str(path)],
                   check=True)


def clean(raw: Path, path: Path) -> None:
    """降噪 + 响度统一到 -16 LUFS。门限不移动时间，字幕时间轴照用。"""
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(raw), "-af", CLEAN, "-ar", "44100", "-b:a", "160k",
                    str(path)], check=True)


def narrate_fish(sid: str, text: str, path: Path, engine: str = "fish") -> tuple[list[dict], float]:
    RAW_DIR.mkdir(parents=True, exist_ok=True)
    best = None
    spoken = to_spoken(text, load_table(ROOT))
    if engine == "fishweb":
        takes = fish_cloud.web_takes(ROOT, sid)
        if not takes:
            raise SystemExit(f"{sid}：build/voiceover-web/ 里没有这一场的音频（文件名要带 {sid}）")
        tries = [(f"web{i}", t) for i, t in enumerate(takes)]
    else:
        tries = [(f"seed{s}", s) for s in (42, 7, 1234)]
    for tag, src in tries:
        tmp = RAW_DIR / f"{sid}.{tag}.mp3"
        if engine == "fish":
            synth_fish(spoken, tmp, src)
        elif engine == "fishcloud":
            with tempfile.TemporaryDirectory() as td:
                w = Path(td) / "cloud.wav"
                fish_cloud.synth_cloud(spoken, w)
                finish(str(w), tmp)
        else:
            finish(str(src), tmp)
        dur = duration_of(tmp)
        chars = whisper_chars(tmp)
        caps, cer = align_captions(text, chars, dur)
        # Whisper 幻听（整句转成「请不吝点赞订阅……」「中文字幕志愿者……」，2026-11-04 官网配音 064、066 多场）：
        # 提示词或开头一小截尾音会把它带偏；去掉提示词、跳过开头 0.5 秒各再转一次，取字错率低的
        for kw in (dict(prompt=None), dict(skip=0.5), dict(prompt=None, skip=0.5)):
            if cer <= MAX_CER:
                break
            c2 = whisper_chars(tmp, **kw)
            a2 = align_captions(text, c2, dur)
            if a2[1] < cer:
                chars, (caps, cer) = c2, a2
        # 字错率只算稿子里的字读没读对，多读的不算；转写字数明显多于稿子，提示可能混进了别的场次
        n_ref = len(re.sub(r"\W", "", text))
        if len(chars) > 1.2 * n_ref + 3:
            print(f"  ⚠ {sid} 转写 {len(chars)} 字、稿子 {n_ref} 字，可能多读或混进了别的场次，需人工听", flush=True)
        hits = detect_whistle(tmp)
        print(f"  {sid} {tag}{'（' + src.name + '）' if engine == 'fishweb' else ''}: {dur:.1f}s  字错率 {cer:.1%}" + (f"  哨音 {len(hits)} 处 {hits}" if hits else ""), flush=True)
        # 先比有没有哨音，再比字错率
        if best is None or (bool(hits), cer) < (bool(best[3]), best[2]):
            if best:
                best[0].unlink()
            best = (tmp, caps, cer, hits)
        else:
            tmp.unlink()
        if cer <= MAX_CER and not hits and engine != "fishweb":
            break
    tmp, caps, cer, hits = best
    n = "几条" if engine == "fishweb" else "三次"
    if hits:
        WHISTLE[sid] = hits
        print(f"  ⚠ {sid} {n}都有哨音，留用最好的一条，需人工听" + ("或在官网重配" if engine == "fishweb" else "") + f"：{hits}", flush=True)
    raw = RAW_DIR / f"{sid}.mp3"
    shutil.move(tmp, raw)
    clean(raw, path)
    if cer > MAX_CER:
        print(f"  ⚠ {sid} {n}都超过 {MAX_CER:.0%}，留用最好的一条，需人工听", flush=True)
    return caps, round(cer, 3)


# 英文字幕：句末必断；逗号等处攒够 6 个词才断；超过 80 个字符强制断（50px 字号下约两行）
EN_SOFT = ",;:—"
EN_HARD = ".!?"


def user_env(name: str) -> str | None:
    """先读进程环境变量；读不到再查 Windows 用户环境变量（setx 之后、终端还没重开时）。"""
    if os.environ.get(name):
        return os.environ[name]
    try:
        import winreg

        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, "Environment") as k:
            return winreg.QueryValueEx(k, name)[0]
    except OSError:
        return None


def synth_azure(text: str, path: Path, voice: str) -> list[dict]:
    import azure.cognitiveservices.speech as speechsdk

    key, region = user_env("AZURE_SPEECH_KEY"), user_env("AZURE_SPEECH_REGION")
    if not key or not region:
        raise SystemExit("缺少环境变量 AZURE_SPEECH_KEY / AZURE_SPEECH_REGION")
    cfg = speechsdk.SpeechConfig(subscription=key, region=region)
    cfg.speech_synthesis_voice_name = voice
    cfg.set_speech_synthesis_output_format(speechsdk.SpeechSynthesisOutputFormat.Audio48Khz192KBitRateMonoMp3)
    words: list[tuple[str, float, float, bool]] = []  # (文字, 起, 止, 是否标点)

    def on_word(evt):
        t0 = evt.audio_offset / 1e7
        punct = evt.boundary_type == speechsdk.SpeechSynthesisBoundaryType.Punctuation
        if evt.boundary_type != speechsdk.SpeechSynthesisBoundaryType.Sentence:
            words.append((evt.text, t0, t0 + evt.duration.total_seconds(), punct))

    with tempfile.TemporaryDirectory() as td:
        raw = Path(td) / "raw.mp3"
        synth = speechsdk.SpeechSynthesizer(speech_config=cfg, audio_config=speechsdk.audio.AudioOutputConfig(filename=str(raw)))
        synth.synthesis_word_boundary.connect(on_word)
        res = synth.speak_text_async(text).get()
        if res.reason != speechsdk.ResultReason.SynthesizingAudioCompleted:
            raise RuntimeError(f"Azure TTS: {res.reason} {res.cancellation_details.error_details if res.cancellation_details else ''}")
        del synth  # 释放文件句柄
        # 响度统一到 -16 LUFS，和中文版一致；不裁静音，保证逐词时间轴不偏移
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(raw), "-af", "loudnorm=I=-16:TP=-1.5:LRA=11",
                        "-ar", "48000", "-b:a", "160k", str(path)], check=True)

    return chunk_words(words)


def chunk_words(words: list[tuple[str, float, float, bool]]) -> list[dict]:
    caps: list[dict] = []
    buf: list[tuple[str, float, float, bool]] = []

    def flush():
        if not buf:
            return
        line = ""
        for w, _, _, punct in buf:
            line += w if (punct or not line) else " " + w
        caps.append({"text": line.strip().rstrip(",;:"), "start": round(buf[0][1], 3), "end": round(buf[-1][2], 3)})
        buf.clear()

    for i, w in enumerate(words):
        buf.append(w)
        n_words = sum(1 for x in buf if not x[3])
        n_chars = sum(len(x[0]) + 1 for x in buf)
        nxt = words[i + 1] if i + 1 < len(words) else None
        if nxt and nxt[3]:
            continue  # 标点跟着前一个词
        # 逗号处断开后，句子剩下不到 4 个词就不断，免得字幕留一个小尾巴
        rest = 0
        for x in words[i + 1:]:
            if x[3] and x[0] in EN_HARD:
                break
            rest += not x[3]
        soft = w[3] and w[0] in EN_SOFT and n_words >= 6 and rest >= 4
        if (w[3] and w[0] in EN_HARD) or soft or n_chars > 80:
            flush()
    flush()
    return caps


async def main() -> None:
    global SCRIPT, OUT_DIR, RAW_DIR, JSON_OUT, SPEED
    ap = argparse.ArgumentParser()
    ap.add_argument("--only", nargs="*")
    ap.add_argument("--lang", choices=["zh", "en"], default="zh")
    ap.add_argument("--engine", choices=["fish", "fishcloud", "fishweb", "azure", "edge", "sapi"],
                    help="默认：中文 fish（本机），英文 azure；fishcloud = 官网 API，fishweb = 导入官网网页下载的音频")
    ap.add_argument("--export-web", action="store_true", help="写出官网网页配音用的台词表 build/voiceover-web/台词.txt")
    ap.add_argument("--voice", default=AZURE_VOICE, help="azure 音色")
    ap.add_argument("--force", action="store_true", help="fish：已生成的场景也重做")
    ap.add_argument("--post", action="store_true", help="只对 build/voiceover-raw/ 重新降噪")
    ap.add_argument("--speed", type=float, default=None, help="fish：整体语速倍数（0.5–2.0）；默认 1.0（本机参考03 原速，AUTHORITY §4；官网配音在网页上设 S2.1 Pro、1.1x，这里不再加速）；变速在原始输出上做，build/voiceover-raw/ 存的是变速后的")
    args = ap.parse_args()
    args.engine = args.engine or ("azure" if args.lang == "en" else "fish")
    SPEED = args.speed or 1.0  # 官网配音的语速在网页上设（S2.1 Pro、1.1x，用户 2026-11-04），导入时不再变速
    if args.lang == "en":
        SCRIPT = ROOT / "script.en.md"
        OUT_DIR = ROOT / "public" / "voiceover-en"
        RAW_DIR = ROOT / "build" / "voiceover-en-raw"
        JSON_OUT = ROOT / "src" / "data" / "voiceover.en.json"

    if args.export_web:
        scenes = {sid: sc["narration"] for sid, sc in parse_script().items() if not args.only or sid in args.only}
        out = fish_cloud.export_web(ROOT, scenes, lambda t: to_spoken(t, load_table(ROOT)))
        print(f"整段复制：{out}（{sum(1 for t in scenes.values() if t)} 场，下载的文件名带「全文」放回同一文件夹）；单场重配用同目录的 台词.txt")
        return

    if args.post:
        for raw in sorted(RAW_DIR.glob("S??.mp3")):
            if not args.only or raw.stem in args.only:
                clean(raw, OUT_DIR / raw.name)
                print(raw.stem, flush=True)
        return

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    JSON_OUT.parent.mkdir(parents=True, exist_ok=True)
    data = json.loads(JSON_OUT.read_text(encoding="utf-8")) if JSON_OUT.exists() else {}

    missing: list[str] = []
    if args.engine == "fishweb":  # 整段配的（文件名带「全文」）先按场切开
        fish_cloud.split_full(ROOT, {sid: sc["narration"] for sid, sc in parse_script().items()}, whisper_chars, DIGITS)
    for sid, sc in parse_script().items():
        if args.only and sid not in args.only:
            continue
        old = data.get(sid, {})
        if (args.engine in ("fish", "fishcloud", "fishweb", "azure") and not args.force and old.get("engine") == args.engine
                and old.get("narration") == sc["narration"]):
            continue
        if args.engine == "fishweb" and sc["narration"] and not fish_cloud.web_takes(ROOT, sid):
            missing.append(sid)
            continue
        entry: dict = {"narration": sc["narration"], "planned": sc["planned"], "duration": 0.0, "captions": []}
        if sc["narration"]:
            path = OUT_DIR / f"{sid}.mp3"
            if args.engine in ("fish", "fishcloud", "fishweb"):
                entry["captions"], entry["cer"] = narrate_fish(sid, sc["narration"], path, args.engine)
                if sid in WHISTLE:
                    entry["whistle"] = WHISTLE[sid]
                sentences = []
            elif args.engine == "azure":
                entry["captions"] = synth_azure(sc["narration"], path, args.voice)
                sentences = []
            elif args.engine == "sapi":
                sentences = synth_sapi(sc["narration"], path)
            else:
                sentences = await synth(sc["narration"], VOICE, path)
            entry["duration"] = round(duration_of(path), 3)
            entry["engine"] = args.engine
            if not sentences and args.engine not in ("fish", "fishcloud", "fishweb", "azure"):
                sentences = [{"text": sc["narration"], "start": 0.0, "end": entry["duration"] - 0.15}]
            for s in sentences:
                entry["captions"] += split_clauses(s["text"], s["start"], s["end"])
        data[sid] = entry
        print(f"{sid}: narration {entry['duration']:.2f}s", flush=True)
        # fish 很慢，每场落盘一次，中断后可续跑
        JSON_OUT.write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8")

    JSON_OUT.write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8")
    if missing:
        print(f"官网音频还没放进 build/voiceover-web/ 的场次（这次跳过）：{' '.join(missing)}")
    total = sum(e["duration"] for e in data.values())
    print(f"total speech {total:.1f}s ({total / 60:.1f} min)")


if __name__ == "__main__":
    asyncio.run(main())

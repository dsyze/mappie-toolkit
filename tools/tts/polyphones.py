"""中文多音字适配：读音表 + 配音前检查。

读音表：shared/tts/polyphones.tsv（全局），项目可另加 data/polyphones.tsv（同格式，优先）。
配音脚本里：from polyphones import load_table, to_spoken；送给 fish 的文字用 to_spoken(text, table)，
字幕和字错率仍按原文。

配音前检查（项目根目录）：
  PYTHONIOENCODING=utf-8 python ../../../tools/tts/polyphones.py script.md
列出旁白里每个常见多音字所在的词、pypinyin 按上下文推的读音，标出是否已被读音表覆盖（✓）。
pypinyin 也会错（如「长津湖」判成 zhǎng），结果只供人工过一遍；拿不准的加进读音表，并请用户确认。
"""
from __future__ import annotations

import re
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
GLOBAL_TABLE = REPO / "shared" / "tts" / "polyphones.tsv"

# 要检查的多音字：两种读音都常用、TTS 容易读错的；「中、朝、作、度、会」这类几乎只有一种常用读音的不列
CHARS = set(
    "重长行将调差种传藏降难处当相便强少曾乐率薄背冲干更供冠横假教角结解禁尽劲据累落埋模宁屏奇曲圈"
    "散塞省似属宿体兴血载择扎占转仆参盛漂济恶创乘炮夹监壳露秘泊铺强亲召舍熟削校旋咽殷晕粘涨折挣"
    "轴爪钻柏般堡暴辟剥卜朴单番弹缝佛还荷吓划晃给系卷看咳蔓弄迫栖翘呛扇稍骑数几得")
ROW = re.compile(r"^\| (S\d+[a-z]?) \| [^|]* \| [^|]* \| ([^|]*) \|")


def load_table(project_root: Path | None = None) -> dict[str, str]:
    """读音表：{词: 送给 fish 的写法}。项目表覆盖全局表。"""
    table: dict[str, str] = {}
    paths = [GLOBAL_TABLE] + ([project_root / "data" / "polyphones.tsv"] if project_root else [])
    for path in paths:
        if not path.exists():
            continue
        for line in path.read_text(encoding="utf-8").splitlines():
            if not line.strip() or line.startswith("#"):
                continue
            cols = line.split("\t")
            table[cols[0]] = cols[1]
    return table


def to_spoken(text: str, table: dict[str, str]) -> str:
    """长词优先替换，免得短词先替掉长词的一部分。"""
    for word in sorted(table, key=len, reverse=True):
        text = text.replace(word, table[word])
    return text


def check(script: Path) -> None:
    from pypinyin import Style, pinyin

    root = script.resolve().parent
    table = load_table(root)
    rows = []
    for line in script.read_text(encoding="utf-8").splitlines():
        m = ROW.match(line)
        if m and m.group(2).strip() not in ("", "—"):
            rows.append((m.group(1), m.group(2).strip()))
    # 按「字 + 推断读音」归组；推断读音不是该字的默认读音（少见读音）排在前面，最该细听
    groups: dict[tuple[str, str], dict] = {}
    for sid, text in rows:
        covered = [(m.start(), m.end()) for w in table for m in re.finditer(re.escape(w), text)]
        readings = pinyin(text, style=Style.TONE, errors=lambda s: list(s))
        for i, ch in enumerate(text):
            if ch not in CHARS:
                continue
            py = readings[i][0]
            g = groups.setdefault((ch, py), {"ctx": {}, "covered": True})
            hit = any(a <= i < b for a, b in covered)
            g["ctx"].setdefault(text[max(0, i - 2):i + 3] + ("✓" if hit else ""), []).append(sid)
            g["covered"] &= hit
    def rank(k):
        rare = pinyin(k[0], style=Style.TONE)[0][0] != k[1]
        return (groups[k]["covered"], not rare, k)
    todo = 0
    for k in sorted(groups, key=rank):
        g = groups[k]
        rare = pinyin(k[0], style=Style.TONE)[0][0] != k[1]
        status = "已覆盖" if g["covered"] else ("少见音" if rare else "常见音")
        todo += not g["covered"]
        ctx = "、".join(f"{c}({' '.join(dict.fromkeys(s))})" for c, s in g["ctx"].items())
        print(f"{status}  {k[0]} {k[1]:<7} {ctx}")
    print(f"\n共 {len(groups)} 组，未覆盖 {todo} 组；读音表 {len(table)} 条")


if __name__ == "__main__":
    check(Path(sys.argv[1] if len(sys.argv) > 1 else "script.md"))

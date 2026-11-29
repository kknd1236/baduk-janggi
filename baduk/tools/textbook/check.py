"""교재 점검: python -X utf8 check.py
1) docs/baduk 아래 .md 의 상대 링크 · 그림이 가리키는 파일이 있는지
2) 07-follow-games/sgf/*.sgf 를 처음부터 끝까지 놓아 둘 수 없는 수(이미 돌 · 자살수)가 없는지 (kg.play 사용)
대청 창 링크(index.html#tsumego · #yose · #calendar)는 파일만 본다 — 창이 열리는지는 미리보기(8765)로 따로."""
import os, re, glob, urllib.parse
from kg import play
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.normpath(os.path.join(HERE, "../.."))
n = bad = 0
for f in glob.glob(ROOT + "/**/*.md", recursive=True):
    t = open(f, encoding="utf-8").read()
    for m in re.finditer(r"!?\[[^\]]*\]\(([^)\s]+)\)", t):
        h = m.group(1)
        if h.startswith(("http", "mailto", "#")): continue
        n += 1
        p = os.path.normpath(os.path.join(os.path.dirname(f), urllib.parse.unquote(h.split("#")[0])))
        if not os.path.exists(p): bad += 1; print("깨진 링크", os.path.relpath(f, ROOT), h)
print(f"링크 · 그림 {n}개, 깨짐 {bad}")
A = "abcdefghijklmnopqrs"; COLS = "ABCDEFGHJKLMNOPQRST"
for f in sorted(glob.glob(ROOT + "/07-follow-games/sgf/*.sgf")):
    s = open(f, encoding="utf-8", errors="replace").read(); bd = {}; k = 0
    try:
        for c, mv in re.findall(r";\s*([BW])\[([a-s]{0,2})\]", s):
            k += 1
            if len(mv) == 2 and mv != "tt": play(bd, c, COLS[A.index(mv[0])] + str(19 - A.index(mv[1])))
        print("SGF ok ", os.path.basename(f), k, "수")
    except AssertionError as e:
        print("SGF 오류", os.path.basename(f), k, e)

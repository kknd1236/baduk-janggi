#!/usr/bin/env python3
"""기보 서고 데이터 — 바둑 교재 07장 SGF 폴더를 모두 읽어 hall/library_data.js 로 묶는다(file:// 로도 열리게).

  PYTHONIOENCODING=utf-8 python docs/hall/tools/build_library.py            # SGF 만 다시 묶기
  PYTHONIOENCODING=utf-8 python docs/hall/tools/build_library.py --katago   # + KataGo 복기 다리로 승률 재기

- 읽는 곳: docs/baduk/07-follow-games/sgf/*.sgf (바둑 교재 세션이 받은 것. 이 도구는 읽기만 한다)
- 판 묶음(대회)은 파일 이름 앞부분으로 가른다(GROUPS). 모르는 앞부분은 「그 밖의 기보」 로.
- 출처(원본 주소)는 SRC 표. 새 파일이 생기면 여기 한 줄 더하면 된다(없으면 모음 첫 화면으로).
- --katago: 127.0.0.1:8766 다리(docs/baduk/tools/katago_bridge.py)가 켜져 있어야 한다.
  수마다 흑 승률(%)과 KataGo 추천 수를 재어 tools/library_winrate.json 에 모아 두고(이미 잰 판은 건너뜀), library_data.js 에 함께 싣는다.
"""
import glob
import json
import os
import re
import sys
import time
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
HALL = os.path.join(HERE, "..")
SGF_DIR = os.path.join(HALL, "..", "baduk", "07-follow-games", "sgf")
OUT = os.path.join(HALL, "library_data.js")
WR = os.path.join(HERE, "library_winrate.json")
BRIDGE = "http://127.0.0.1:8766"
AEB = "https://homepages.cwi.nl/~aeb/go/games/games/"

# (앞부분, 묶음 이름) — 위에서부터 차례로 맞춰 본다
GROUPS = [
    ("shusaku1846", "옛 명국 · AI"), ("goseigen1933", "옛 명국 · AI"), ("inkoe1938", "옛 명국 · AI"), ("leesedol2016", "옛 명국 · AI"),
    ("ing1989", "제1회 응씨배 결승 (1989)"), ("ing2000", "제4회 응씨배 결승 (2000~01)"), ("ing2023", "제9회 응씨배 결승 (2023)"),
    ("lg1997", "제1회 LG배 결승 (1997)"), ("lg2001", "제5회 LG배 결승 (2001)"), ("lg2024", "제28회 LG배 결승 (2024)"),
    ("samsung2022", "제27회 삼성화재배 결승 (2022)"),
]
# 파일 → 원본(07장 sgf/README.md 「출처」 표)
SRC = {"shusaku1846": "Shusaku/126.sgf", "goseigen1933": "Shusai/Shusai-681.sgf", "inkoe1938": "Shusai/Shusai-706.sgf",
       "leesedol2016": "AlphaGo/LeeSedol/4.sgf"}
for i in range(5):
    SRC["ing1989_cho_nie_%d" % (i + 1)] = "Ing/01/%d.sgf" % (17 + i)
    SRC["lg2001_lee_lee_%d" % (i + 1)] = "LG/05/F%d.sgf" % (i + 1)
for i in range(4):
    SRC["ing2000_lee_chang_%d" % (i + 1)] = "Ing/04/%d.sgf" % (27 + i)
for i in range(3):
    SRC["lg1997_lee_yoo_%d" % (i + 1)] = "LG/01/F%d.sgf" % (i + 1)
for i in range(2):
    SRC["ing2023_shin_xie_%d" % (i + 1)] = "Ing/09/%d.sgf" % (31 + i)
    SRC["samsung2022_shin_choi_%d" % (i + 1)] = "Samsung/27/F%d.sgf" % (i + 1)
    SRC["lg2024_shin_byun_%d" % (i + 1)] = "LG/28/F%d.sgf" % (i + 1)

COLS = "ABCDEFGHJKLMNOPQRST"


def head(sgf, key):
    m = re.search(r"(?<![A-Z])" + key + r"\[((?:\\.|[^\]])*)\]", sgf)
    return m.group(1).replace("\\]", "]").strip() if m else ""


def moves(sgf):
    out = []
    for c, v in re.findall(r";\s*([BW])\[([a-s]{0,2})\]", sgf):
        if len(v) != 2 or v == "tt":
            out.append([c, "pass"])
        else:
            x, y = ord(v[0]) - 97, ord(v[1]) - 97
            out.append([c, COLS[x] + str(19 - y)])
    return out


def measure(gid, sgf, cache):
    if gid in cache:
        return
    mv = moves(sgf)
    km = float(head(sgf, "KM") or 6.5)
    req = urllib.request.Request(BRIDGE + "/review", data=json.dumps({"size": 19, "komi": km, "moves": mv, "visits": 120}).encode(),
                                 headers={"Content-Type": "application/json"})
    jid = json.load(urllib.request.urlopen(req, timeout=120))["id"]
    t0 = time.time()
    while True:
        time.sleep(3)
        r = json.load(urllib.request.urlopen(BRIDGE + "/review?id=" + jid, timeout=60))
        if r.get("error"):
            raise RuntimeError(r["error"])
        if r.get("done"):
            break
        if time.time() - t0 > 3600:   # 300수 넘는 판은 30분을 넘기기도 함(슈사쿠 325수)
            raise RuntimeError("시간 넘김")
    turns = r["turns"]
    t = lambda n, k: (turns.get(str(n)) or {}).get(k)
    cache[gid] = {"wr": [round(100 * t(n, "winrate"), 1) if t(n, "winrate") is not None else None for n in range(len(mv) + 1)],
                  "best": [t(n, "best") for n in range(len(mv) + 1)]}   # best[n] = n수까지 둔 판에서 KataGo 가 고른 다음 수
    print("  승률", gid, len(mv), "수", "%.0f초" % (time.time() - t0), flush=True)
    json.dump(cache, open(WR, "w", encoding="utf-8"), ensure_ascii=False)


def main():
    files = sorted(glob.glob(os.path.join(SGF_DIR, "*.sgf")))
    order = {p: i for i, (p, _) in enumerate(GROUPS)}
    def rank(f):
        g = os.path.basename(f)[:-4]
        for p, i in order.items():
            if g.startswith(p):
                return (i, g)
        return (999, g)
    files.sort(key=rank)
    cache = json.load(open(WR, encoding="utf-8")) if os.path.exists(WR) else {}
    sgfs, lst = {}, []
    for f in files:
        gid = os.path.basename(f)[:-4]
        text = open(f, encoding="utf-8").read().replace("\r", "").strip()
        sgfs[gid] = text
        group = next((n for p, n in GROUPS if gid.startswith(p)), "그 밖의 기보")
        lst.append({"id": gid, "group": group, "src": AEB + SRC[gid] if gid in SRC else AEB[:-6]})
        if "--katago" in sys.argv:
            try:
                measure(gid, text, cache)
            except Exception as e:  # 다리가 꺼졌거나 판이 이상하면 그 판만 건너뜀
                print("  승률 못 잼", gid, e, flush=True)
    with open(OUT, "w", encoding="utf-8") as o:
        o.write("/* tools/build_library.py 가 만든 파일 — 손으로 고치지 말 것.\n"
                "   기보: docs/baduk/07-follow-games/sgf/ (원본 Andries Brouwer 공개 기보 모음, 수순 그대로)\n"
                "   승률: KataGo(kata1-b18) 복기, 수마다 흑 승률 % — 있는 판만 */\n")
        o.write("window.LIBRARY_SGF = " + json.dumps(sgfs, ensure_ascii=False, indent=0) + ";\n")
        o.write("window.LIBRARY_LIST = " + json.dumps(lst, ensure_ascii=False) + ";\n")
        o.write("window.LIBRARY_WINRATE = " + json.dumps({k: v for k, v in cache.items() if k in sgfs}, separators=(",", ":")) + ";\n")
    print(len(sgfs), "판 →", os.path.relpath(OUT), "· 승률", sum(1 for k in cache if k in sgfs), "판")


if __name__ == "__main__":
    main()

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
MORE_DIR = os.path.join(HALL, "library_sgf")   # 서고가 따로 받은 판(fetch_library_sgf.py)
OUT = os.path.join(HALL, "library_data.js")
WR = os.path.join(HERE, "library_winrate.json")
# 다리 주소 · 방문 수는 환경 변수로 바꿀 수 있음(대국실 · 사활 방이 8766 을 함께 쓰므로 따로 띄운 다리를 쓰면 빠름)
BRIDGE = os.environ.get("LIBRARY_BRIDGE", "http://127.0.0.1:8766")
VISITS = int(os.environ.get("LIBRARY_VISITS", "120"))
AEB = "https://homepages.cwi.nl/~aeb/go/games/games/"

# (앞부분, 묶음 이름) — 위에서부터 차례로 맞춰 본다. 묶음은 이 차례로 서가에 놓인다(시대 순).
GROUPS = [
    ("castle_dosaku", "도사쿠 어성기 (1667~68)"), ("castle_shusaku", "슈사쿠 어성기 (1849~52)"),
    ("kamakura", "가마쿠라 10번기 — 오청원 · 기타니 (1939~41)"), ("cjsupergo1985", "제1회 중일 슈퍼대항전 — 녜웨이핑 (1985)"),
    ("shusaku1846", "옛 명국 · AI"), ("goseigen1933", "옛 명국 · AI"), ("inkoe1938", "옛 명국 · AI"), ("leesedol2016", "옛 명국 · AI"),
    ("ing1989", "제1회 응씨배 결승 (1989)"), ("ing2000", "제4회 응씨배 결승 (2000~01)"), ("ing2023", "제9회 응씨배 결승 (2023)"),
    ("lg1997", "제1회 LG배 결승 (1997)"), ("lg2001", "제5회 LG배 결승 (2001)"), ("lg2024", "제28회 LG배 결승 (2024)"),
    ("samsung2022", "제27회 삼성화재배 결승 (2022)"),
    ("fujitsu2011", "제24회 후지쯔배 결승 — 박정환 (2011)"), ("mlily2016", "제2회 엠릴리배 결승 — 이세돌 · 커제 (2015~16)"),
    ("master2017", "알파고 마스터 신년 대국 (2016~17)"),
    ("ing1993", "제2회 응씨배 결승 — 서봉수 (1993)"), ("ing1996", "제3회 응씨배 결승 — 유창혁 (1996)"),
    ("fujitsu1993", "제6회 후지쯔배 결승 — 유창혁 · 조훈현 (1993)"), ("fujitsu2002", "제15회 후지쯔배 결승 — 이세돌 · 유창혁 (2002)"),
    ("samsung2003", "제7회 삼성화재배 결승 — 조훈현 (2003)"), ("lg2020", "제24회 LG배 결승 — 신진서 · 박정환 (2020)"),
]
# 시대 순으로 다시 놓기(묶음 이름의 해)
GROUPS.sort(key=lambda g: (0 if g[1] == "옛 명국 · AI" else 1, re.search(r"\((\d{4})", g[1]).group(1) if re.search(r"\((\d{4})", g[1]) else "9999"))
# 5급 → 초단이 먼저 따라 두기 좋은 판(맨 앞 묶음) — 계가까지 간 슈사쿠 판 · 짧고 또렷한 판
BEGINNER = ["castle_shusaku_1849", "castle_shusaku_1850", "castle_shusaku_1852", "shusaku1846", "kamakura_1939_1", "ing1989_cho_nie_5", "lg1997_lee_yoo_1"]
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
try:  # 서고가 따로 받은 판의 원본 경로
    sys.path.insert(0, HERE)
    from fetch_library_sgf import FILES as _MORE
    SRC.update(_MORE)
except ImportError:
    pass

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
    # 덤이 적히지 않은 1940년 전 판은 덤 없음(0), 응씨배는 덤 8점(응씨 규칙), 그 밖은 6.5
    yr = int((head(sgf, "DT") or "9999")[:4] or 9999)
    km = float(head(sgf, "KM") or (0 if yr < 1940 else 8 if "Ing Cup" in head(sgf, "EV") else 6.5))
    req = urllib.request.Request(BRIDGE + "/review", data=json.dumps({"size": 19, "komi": km, "moves": mv, "visits": VISITS}).encode(),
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
        # 300수 넘는 판은 30분을 넘기고, 다리는 다른 방(대국실 · 사활 검사)과 함께 쓰여 앞 작업 뒤에 줄을 선다.
        # 여기서 끊어도 다리 안의 작업은 끝까지 돌아 줄만 길어지므로(11-28 겪음) 한도를 넉넉히 4시간으로.
        if time.time() - t0 > 4 * 3600:
            raise RuntimeError("시간 넘김")
    turns = r["turns"]
    t = lambda n, k: (turns.get(str(n)) or {}).get(k)
    cache[gid] = {"wr": [round(100 * t(n, "winrate"), 1) if t(n, "winrate") is not None else None for n in range(len(mv) + 1)],
                  "best": [t(n, "best") for n in range(len(mv) + 1)]}   # best[n] = n수까지 둔 판에서 KataGo 가 고른 다음 수
    print("  승률", gid, len(mv), "수", "%.0f초" % (time.time() - t0), flush=True)
    json.dump(cache, open(WR, "w", encoding="utf-8"), ensure_ascii=False)


def replay_caps(sgf):
    """판을 규칙대로 두며 한 수에 따낸 돌 수를 센다(대마 잡기 찾기)."""
    N, board, out = 19, {}, []
    for c, v in re.findall(r";\s*([BW])\[([a-s]{0,2})\]", sgf):
        if len(v) != 2:
            out.append(0)
            continue
        p, me, op = (ord(v[0]) - 97, ord(v[1]) - 97), c, "W" if c == "B" else "B"
        board[p] = me
        took = 0
        for q in [(p[0] + 1, p[1]), (p[0] - 1, p[1]), (p[0], p[1] + 1), (p[0], p[1] - 1)]:
            if board.get(q) != op:
                continue
            grp, st, libs = {q}, [q], False
            while st:
                x = st.pop()
                for y in [(x[0] + 1, x[1]), (x[0] - 1, x[1]), (x[0], x[1] + 1), (x[0], x[1] - 1)]:
                    if not (0 <= y[0] < N and 0 <= y[1] < N):
                        continue
                    if y not in board:
                        libs = True
                    elif board[y] == op and y not in grp:
                        grp.add(y)
                        st.append(y)
            if not libs:
                for x in grp:
                    del board[x]
                took += len(grp)
        out.append(took)
    return out


def themes(sgfs, cache):
    """주제 묶음 — 판 기록과 KataGo 승률로만 고른다(사람 판단 없음)."""
    big, comeback, yose = [], [], []
    for gid, t in sgfs.items():
        re_ = head(t, "RE")
        caps = replay_caps(t)
        if caps and max(caps) >= 6:
            big.append((gid, max(caps), caps.index(max(caps)) + 1))
        w = cache.get(gid)
        if not w or not re_ or re_[0] not in "BW":
            continue
        wr = [v for v in w["wr"] if v is not None]
        win = (lambda v: v) if re_[0] == "B" else (lambda v: 100 - v)
        low = min(win(v) for v in wr[30:]) if len(wr) > 30 else 100
        if low <= 20:
            comeback.append((gid, round(low)))
        m = re.match(r"[BW]\+([\d.]+)$", re_)
        last_cross = max((k for k in range(1, len(wr)) if (win(wr[k - 1]) < 50) != (win(wr[k]) < 50)), default=0)
        if m and float(m.group(1)) <= 2.5 and last_cross >= 150:
            yose.append((gid, m.group(1), last_cross))
    return {
        "5급 → 초단 먼저 따라 두기": {"ids": [g for g in BEGINNER if g in sgfs],
            "about": "처음 따라 둘 판. 계가까지 두어 포석 · 싸움 · 끝내기가 다 보이는 슈사쿠의 판과, 짧고 흐름이 또렷한 결승 판을 골랐습니다(07장 2 · 3단계). 처음 50수만 「다음 수 맞히기」로 따라 두어도 좋습니다."},
        "주제 · 역전승": {"ids": [g for g, _ in comeback], "note": {g: f"KataGo 로 이긴 쪽 승률이 한때 {v}%까지 내려갔던 판" for g, v in comeback},
            "about": "이긴 쪽의 승률(KataGo)이 30수 뒤 한때 20% 아래까지 떨어졌다가 뒤집은 판. 그래프에서 바닥을 찾고, 어디서 다시 올라오는지 보세요."},
        "주제 · 끝내기로 이긴 판": {"ids": [g for g, _, _ in yose], "note": {g: f"{p} 차 승, 마지막으로 형세가 뒤집힌 것은 {k}수" for g, p, k in yose},
            "about": "2.5집(점) 안쪽으로 끝났고, 형세가 마지막으로 뒤집힌 것이 150수 뒤인 판. 끝내기 순서 공부용 — 150수부터 「다음 수 맞히기」를 해 보세요."},
        "주제 · 큰 돌 잡기": {"ids": [g for g, _, _ in sorted(big, key=lambda x: -x[1])], "note": {g: f"{k}수에 돌 {n}개를 한꺼번에 따냄" for g, n, k in big},
            "about": "한 수에 돌 여섯 개 넘게 한꺼번에 따낸 장면이 있는 판(프로 대국은 큰 돌이 죽으면 대개 따내기 전에 돌을 던져, 이런 장면이 드뭅니다). 돌이 어떻게 갇히고 왜 살지 못했는지 그 수 앞에서 멈춰 보세요."},
    }


def main():
    files = sorted(glob.glob(os.path.join(SGF_DIR, "*.sgf"))) + sorted(glob.glob(os.path.join(MORE_DIR, "*.sgf")))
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
                "   기보: docs/baduk/07-follow-games/sgf/ · hall/library_sgf/ (원본 Andries Brouwer 공개 기보 모음, 수순 그대로)\n"
                "   승률: KataGo(kata1-b18) 복기, 수마다 흑 승률 % — 있는 판만 */\n")
        o.write("window.LIBRARY_SGF = " + json.dumps(sgfs, ensure_ascii=False, indent=0) + ";\n")
        o.write("window.LIBRARY_LIST = " + json.dumps(lst, ensure_ascii=False) + ";\n")
        o.write("window.LIBRARY_THEMES = " + json.dumps(themes(sgfs, cache), ensure_ascii=False) + ";\n")
        o.write("window.LIBRARY_WINRATE = " + json.dumps({k: v for k, v in cache.items() if k in sgfs}, separators=(",", ":")) + ";\n")
    print(len(sgfs), "판 →", os.path.relpath(OUT), "· 승률", sum(1 for k in cache if k in sgfs), "판")


if __name__ == "__main__":
    main()

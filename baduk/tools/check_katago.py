"""사활 · 끝내기 문제 교차 검증 — 우리 풀이기(lifedeath.js · yose_solver.js)와 따로, KataGo 분석 엔진으로 첫 수를 다시 본다.

    python docs/baduk/tools/check_katago.py tsumego [--visits 32] [--only id,id] > 결과.jsonl
    python docs/baduk/tools/check_katago.py yose    [--visits 64] [--only id,id] > 결과.jsonl
    (먼저 낮은 visits 로 모두 훑고, 걸린 문제만 --only 와 높은 visits 로 다시 본다)

사활: 문제 그림을 19줄 판 왼쪽 위에 놓고, 그림 밖은 「살아 있는 벽」으로 채운다.
      그림 가까이 세 줄은 공격 쪽 벽(가운데 줄에 눈), 그 너머는 지키는 쪽 땅(눈 여럿). 덤은 그림 밖 집이 맞서게.
      그림 안의 ,(바깥 빈 점)은 빈 점, #(고전의 테)는 공격 쪽 돌.
      첫 수마다(정답 · 틀린 수) 그 수를 둔 뒤 백 차례로 읽어, 지키는 쪽 돌의 소유도(흑 쪽에서 본 값, +1 = 흑 것)를 평균한다.
      잡기(흑이 공격): 백 돌이 흑 것(+) = 흑 성공.  살기(흑이 지킴): 흑 돌이 흑 것(+) = 흑 성공.
      → 정답 뒤 +0.5 이상이면 맞음, 틀린 수 뒤 −0.5 이하면 맞음. 그 사이는 「모호」(패 · 빅 · 덜 읽음).
끝내기: 문제 판 그대로(W×H, 네 변 실제 판 끝), 일본 규칙 · 덤 0. 첫 수마다 둔 뒤 백 차례로 읽은 집 차이(흑 − 백)를 본다.
      우리 풀이의 정답 수가 KataGo 로도 가장 좋은 수와 1집 안인지, 틀린 수(우리 계산 손해 d)가 KataGo 로도 손해인지.
한 줄에 한 문제(JSON). 끝에 「요약」 줄. 엔진은 engine/katago(대국실 다리와 같은 파일). 표준 라이브러리만 쓴다.
"""
import json
import os
import re
import subprocess
import sys
import threading

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", ".."))
HALL = os.path.join(ROOT, "docs", "hall")
ENGINE = os.environ.get("KATAGO_DIR") or os.path.join(ROOT, "engine", "katago")
COLS = "ABCDEFGHJKLMNOPQRST"
CHUNK = 8  # 한 번에 보내는 문제 수(엔진이 여러 국면을 묶어 읽게)
NL = chr(10)
sys.stdout.reconfigure(encoding="utf-8")


def load_js(name, var):
    text = open(os.environ.get("CHECK_DATA") or os.path.join(HALL, name), encoding="utf-8").read()  # CHECK_DATA=파일: 다른 자료(되살리기 후보)
    m = re.search(r"window\." + var + r"\s*=\s*(\[.*\]);", text, re.S)
    return json.loads(m.group(1))


def gtp(x, y, h):
    return COLS[x] + str(h - y)


class Engine:
    def __init__(self, visits):
        exe = os.path.join(ENGINE, "bin", "katago.exe")
        if not os.path.isfile(exe):
            exe = os.path.join(ENGINE, "bin", "katago")
        model = next(os.path.join(ENGINE, n) for n in sorted(os.listdir(ENGINE)) if n.startswith("kata1-") and n.endswith(".bin.gz"))
        cfg = os.path.join(os.environ.get("TEMP", "/tmp"), "bj_check_katago.cfg")
        lines = ["logDir = analysis_logs", "logToStderr = false", "reportAnalysisWinratesAs = BLACK",
                 "numAnalysisThreads = 16", "numSearchThreadsPerAnalysisThread = 2", "maxVisits = %d" % visits,
                 "nnCacheSizePowerOfTwo = 20", "nnMutexPoolSizePowerOfTwo = 16", "nnMaxBatchSize = 64"]
        with open(cfg, "w") as f:
            f.write(NL.join(lines) + NL)
        nowin = subprocess.CREATE_NO_WINDOW if os.name == "nt" else 0
        self.p = subprocess.Popen([exe, "analysis", "-model", model, "-config", cfg], cwd=ENGINE, stdin=subprocess.PIPE,
                                  stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True, encoding="utf-8", creationflags=nowin)
        self.lock = threading.Lock()
        self.wait = {}
        self.res = {}
        threading.Thread(target=self._read, daemon=True).start()

    def _read(self):
        for line in self.p.stdout:
            try:
                r = json.loads(line)
            except ValueError:
                continue
            ev = self.wait.get(r.get("id"))
            if ev:
                self.res[r["id"]] = r
                ev.set()

    def ask_many(self, queries):
        """여러 질문을 한꺼번에 보내고 모두 받는다(엔진이 묶어서 읽음)."""
        evs = {}
        with self.lock:
            for q in queries:
                ev = threading.Event()
                self.wait[q["id"]] = ev
                evs[q["id"]] = ev
                self.p.stdin.write(json.dumps(q) + NL)
            self.p.stdin.flush()
        out = {}
        for qid, ev in evs.items():
            ev.wait()
            out[qid] = self.res.pop(qid)
            self.wait.pop(qid, None)
        return out


# ── 사활 ────────────────────────────────────────────────
def tsumego_board(p):
    N = 19
    rows = p["rows"]
    H, W = len(rows), len(rows[0])
    att = "B" if p["attacker"] == "b" else "W"
    de = "W" if att == "B" else "B"
    stones, defs = [], []
    for y, row in enumerate(rows):
        for x, ch in enumerate(row):
            c = {"X": "B", "x": "B", "O": "W", "o": "W", "#": att}.get(ch)
            if c:
                stones.append([c, gtp(x, y, N)])
                if c == de and ch != "#":
                    defs.append((x, y))
    area = {"B": 0, "W": 0}
    for y in range(N):
        for x in range(N):
            if x < W and y < H:
                continue
            d = max(x - (W - 1), y - (H - 1))
            if d <= 3:
                owner = att
                eye = d == 2 and (x + y) % 4 == 0
            else:
                owner = de
                eye = d >= 5 and x % 2 == 0 and y % 2 == 0
            area[owner] += 1
            if not eye:
                stones.append([owner, gtp(x, y, N)])
    komi = area["B"] - area["W"]
    return stones, defs, komi


def tsumego_queries(p, visits):
    N = 19
    stones, defs, komi = tsumego_board(p)
    base = {"initialStones": stones, "rules": "chinese", "komi": komi, "boardXSize": N, "boardYSize": N,
            "initialPlayer": "B", "maxVisits": visits, "includeOwnership": True}
    qs = [dict(base, id=p["id"] + ":root", moves=[])]
    for k in list(p["tree"]["ok"].keys()) + list(p["tree"]["no"].keys()):
        i = int(k)
        qs.append(dict(base, id="%s:%d" % (p["id"], i), moves=[["B", gtp(i % N, i // N, N)]]))
    return qs, defs


def judge_tsumego(p, defs, R):
    N = 19
    okm = [int(k) for k in p["tree"]["ok"].keys()]
    nom = [int(k) for k in p["tree"]["no"].keys()]
    nk = p["tree"].get("nk") or {}
    root = R[p["id"] + ":root"]
    res = {"id": p["id"], "level": p["level"], "title": p["title"], "attacker": p["attacker"], "ko": bool(p.get("ko")),
           "kgTop": root["moveInfos"][0]["move"] if root.get("moveInfos") else None,
           "ourOk": [gtp(i % N, i // N, N) for i in okm], "ok": {}, "no": {}, "issues": []}
    for i in okm + nom:
        r = R["%s:%d" % (p["id"], i)]
        vals = [r["ownership"][y * N + x] for (x, y) in defs]
        m = sum(vals) / len(vals) if vals else 0.0
        res["ok" if i in okm else "no"][gtp(i % N, i // N, N)] = round(m, 2)
    for mv, m in res["ok"].items():
        if m < -0.5:
            res["issues"].append("정답 %s 뒤 KataGo 는 흑 실패(소유 %.2f)" % (mv, m))
        elif m < 0.5 and not res["ko"]:
            res["issues"].append("정답 %s 뒤 모호(소유 %.2f)" % (mv, m))
    for i in nom:
        mv = gtp(i % N, i // N, N)
        m = res["no"][mv]
        if str(i) in nk:  # 우리 풀이로도 패 — KataGo 판에는 팻감이 없어 패를 딴 쪽이 이김. 걸지 않음
            continue
        if m > 0.5:
            res["issues"].append("틀린 수 %s 뒤 KataGo 는 흑 성공(소유 %.2f)" % (mv, m))
        elif m > -0.5 and not res["ko"] and str(i) not in nk:
            res["issues"].append("틀린 수 %s 뒤 모호(소유 %.2f)" % (mv, m))
    return res


def run(eng, probs, visits, make, judge):
    flagged = 0
    for k in range(0, len(probs), CHUNK):
        qs, extra = [], {}
        for p in probs[k:k + CHUNK]:
            q, e = make(p, visits)
            qs += q
            extra[p["id"]] = e
        R = eng.ask_many(qs)
        for p in probs[k:k + CHUNK]:
            res = judge(p, extra[p["id"]], R)
            flagged += 1 if res["issues"] else 0
            print(json.dumps(res, ensure_ascii=False), flush=True)
    print("요약 " + json.dumps({"문제": len(probs), "걸림": flagged}, ensure_ascii=False), flush=True)


# ── 끝내기 ──────────────────────────────────────────────
def yose_fill(rows):
    """정해진 집(,)을 KataGo 가 뛰어들지 못하게: 임자 돌로 메우고 한 칸 눈만 남긴다(2026-11-28 고침 —
    빈 채로 두면 KataGo 가 정해진 집에 뛰어들어 값이 20집 넘게 어긋났다).
    일본 규칙에서 제 집에 둔 제 돌은 집을 하나씩 줄이므로, 값은 (메운 흑 돌 − 메운 백 돌)만큼 흑에 불리하게 일정히 어긋난다."""
    H, W = len(rows), len(rows[0])
    g = [list(r) for r in rows]
    nb = lambda x, y: [(a, b) for a, b in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)) if 0 <= a < W and 0 <= b < H]
    # 정해진 집 묶음마다 임자(둘레 돌 색)
    owner = {}
    for y in range(H):
        for x in range(W):
            if g[y][x] != "," or (x, y) in owner:
                continue
            st, grp, col = [(x, y)], [(x, y)], set()
            owner[(x, y)] = None
            while st:
                a, b = st.pop()
                for c, d in nb(a, b):
                    ch = g[d][c]
                    if ch in "XO":
                        col.add(ch)
                    elif ch == "," and (c, d) not in owner:
                        owner[(c, d)] = None
                        st.append((c, d))
                        grp.append((c, d))
            o = col.pop() if len(col) == 1 else None
            for q in grp:
                owner[q] = o
    eyes = set()
    for (x, y), o in sorted(owner.items(), key=lambda t: (t[0][1], t[0][0])):
        if o is None:
            continue
        ns = nb(x, y)
        if all(g[d][c] == o or (g[d][c] == "," and owner.get((c, d)) == o and (c, d) not in eyes) for c, d in ns):
            eyes.add((x, y))
    stones, fb, fw = [], 0, 0
    for y in range(H):
        for x in range(W):
            ch = g[y][x]
            if ch in "XO":
                stones.append(["B" if ch == "X" else "W", gtp(x, y, H)])
            elif ch == "," and (x, y) not in eyes and owner.get((x, y)):
                o = owner[(x, y)]
                stones.append(["B" if o == "X" else "W", gtp(x, y, H)])
                if o == "X":
                    fb += 1
                else:
                    fw += 1
    return stones, fb - fw


def yose_queries(p, visits):
    rows = p["rows"]
    H, W = len(rows), len(rows[0])
    stones, off = yose_fill(rows)
    base = {"initialStones": stones, "rules": "japanese", "komi": 0, "boardXSize": W, "boardYSize": H,
            "initialPlayer": "B", "maxVisits": visits}
    qs = [dict(base, id=p["id"] + ":root", moves=[]), dict(base, id=p["id"] + ":rootW", moves=[], initialPlayer="W")]
    for k in list(p["tree"]["ok"].keys()) + list(p["tree"]["no"].keys()):
        i = int(k)
        qs.append(dict(base, id="%s:%d" % (p["id"], i), moves=[["B", gtp(i % W, i // W, H)]]))
    return qs, (W, H, off)


def judge_yose(p, wh, R):
    W, H, off = wh
    okm = [int(k) for k in p["tree"]["ok"].keys()]
    nom = {int(k): v for k, v in p["tree"]["no"].items()}
    root, rootW = R[p["id"] + ":root"], R[p["id"] + ":rootW"]
    # 우리 값(흑 먼저 · 백 먼저 「흑 − 백」)은 정답 글에서
    m = re.findall(r"흑 (\d+)집 · 백 (\d+)집", p["ok"])
    vB, vW = (int(m[0][0]) - int(m[0][1]), int(m[1][0]) - int(m[1][1])) if len(m) >= 2 else (None, None)
    sc = {i: R["%s:%d" % (p["id"], i)]["rootInfo"]["scoreLead"] + off for i in okm + list(nom)}
    best_ok = max(sc[i] for i in okm)
    best_all = max(sc.values())
    name = lambda i: gtp(i % W, i // W, H)
    kB, kW = root["rootInfo"]["scoreLead"] + off, rootW["rootInfo"]["scoreLead"] + off
    res = {"id": p["id"], "level": p["level"], "title": p["title"], "U": p.get("U"), "off": off,
           "ours": [vB, vW], "kg": [round(kB, 1), round(kW, 1)],
           "kgTop": root["moveInfos"][0]["move"] if root.get("moveInfos") else None,
           "ok": {name(i): round(sc[i], 1) for i in okm},
           "no": {name(i): [nom[i].get("d"), round(sc[i], 1)] for i in nom}, "issues": []}
    if vB is not None and (abs(kB - vB) > 1.5 or abs(kW - vW) > 1.5):
        res["issues"].append("값 다름: 우리 흑 먼저 %d · 백 먼저 %d, KataGo %.1f · %.1f" % (vB, vW, kB, kW))
    if best_all > best_ok + 1.0:
        better = [name(i) for i in sc if sc[i] > best_ok + 1.0]
        res["issues"].append("KataGo 는 %s 가 정답보다 %.1f집 낫다고 봄" % (",".join(better), best_all - best_ok))
    for i, v in nom.items():
        d = v.get("d") or 0
        if d >= 1 and best_ok - sc[i] < 0.5:
            res["issues"].append("틀린 수 %s(우리 손해 %s집)를 KataGo 는 정답과 같거나 낫게 봄(%.1f)" % (name(i), d, best_ok - sc[i]))
    return res


def main():
    args = sys.argv[1:]
    kind = args[0]
    visits = int(args[args.index("--visits") + 1]) if "--visits" in args else (32 if kind == "tsumego" else 64)
    only = set(args[args.index("--only") + 1].split(",")) if "--only" in args else None
    eng = Engine(visits)
    if kind == "tsumego":
        probs = load_js("tsumego_data.js", "TSUMEGO")
        make, judge = tsumego_queries, judge_tsumego
    else:
        probs = load_js("yose_data.js", "YOSE")
        make, judge = yose_queries, judge_yose
    if only:
        probs = [p for p in probs if p["id"] in only]
    if "--from" in args:  # 중간부터 잇기(0부터 센 차례)
        probs = probs[int(args[args.index("--from") + 1]):]
    run(eng, probs, visits, make, judge)
    eng.p.stdin.close()


if __name__ == "__main__":
    main()

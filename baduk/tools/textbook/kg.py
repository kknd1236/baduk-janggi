"""정석/그림 검증: python kg.py joseki_8_10.txt   (V=600 으로 수마다 탐색 수)
lines.txt 한 줄: 이름 | B:D4 W:C3 ... (색 생략하면 번갈아, 흑 먼저) | 자르기 cols rows (예: A-K 1-10)
각 수마다 KataGo 순위·사전확률·후보 4개를 찍고, 끝판 그림을 X/O/숫자로 그린다."""
import json, subprocess, sys, os
S = os.path.dirname(os.path.abspath(__file__))
ENG = os.path.normpath(os.path.join(S, "../../../../engine/katago"))   # 저장소 뿌리의 engine/katago (저장소에 넣지 않는 파일)
EXE = ENG + "/bin/katago.exe"
COLS = "ABCDEFGHJKLMNOPQRST"
N = 19

def xy(m):
    return COLS.index(m[0]), int(m[1:]) - 1

def nb(x, y, n=N):
    for dx, dy in ((1,0),(-1,0),(0,1),(0,-1)):
        if 0 <= x+dx < n and 0 <= y+dy < n:
            yield x+dx, y+dy

def group(bd, x, y):
    c = bd[(x, y)]; st = [(x, y)]; seen = {(x, y)}; libs = set()
    while st:
        p = st.pop()
        for q in nb(*p):
            v = bd.get(q)
            if v is None: libs.add(q)
            elif v == c and q not in seen: seen.add(q); st.append(q)
    return seen, libs

def play(bd, col, m, n=N):
    x, y = xy(m)
    assert (x, y) not in bd, f"이미 돌: {m}"
    bd[(x, y)] = col; opp = "W" if col == "B" else "B"; cap = []
    for q in nb(x, y, n):
        if bd.get(q) == opp:
            g, l = group(bd, *q)
            if not l:
                for s in g: del bd[s]; cap.append(s)
    g, l = group(bd, x, y)
    assert l, f"자살수: {m}"
    return cap

def parse(seq):
    """'/' 앞은 깔린 돌(번호 없음)."""
    out = []; col = "B"; setup = 0
    for t in seq.split():
        if t == "/": setup = len(out); continue
        if ":" in t: col, m = t.split(":")
        else: m = t
        out.append((col, m)); col = "W" if col == "B" else "B"
    return out, setup

def draw(moves, c0, c1, r0, r1, setup=0):
    bd = {}; num = {}
    for i, (c, m) in enumerate(moves):
        if m == "pass": continue
        cap = play(bd, c, m)
        if i >= setup: num[xy(m)] = i + 1 - setup
        for s in cap: num.pop(s, None)
    a, b = COLS.index(c0), COLS.index(c1)
    lines = []
    for r in range(r1, r0 - 1, -1):
        row = f"{r:>2} "
        for x in range(a, b + 1):
            v = bd.get((x, r - 1))
            if v is None: ch = "."
            elif (x, r - 1) in num: ch = str(num[(x, r - 1)])
            else: ch = "X" if v == "B" else "O"
            row += f"{ch:>3}"
        lines.append(row)
    lines.append("   " + "".join(f"{COLS[x]:>3}" for x in range(a, b + 1)))
    return "\n".join(lines)

def start():
    return subprocess.Popen([EXE, "analysis", "-config", S + "/an.cfg",
                          "-model", ENG + "/kata1-b18c384nbt-s9996604416-d4316597426.bin.gz"],
                         stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True, encoding="utf-8")

def ask(p, moves, visits=None):
    q = {"id": "q", "moves": [[c, m] for c, m in moves], "rules": "korean", "komi": 6.5,
         "boardXSize": 19, "boardYSize": 19, "maxVisits": visits or int(os.environ.get("V", 500))}
    p.stdin.write(json.dumps(q) + "\n"); p.stdin.flush()
    return json.loads(p.stdout.readline())

def main():
    p = start()
    for ln in open(sys.argv[1], encoding="utf-8"):
        ln = ln.strip()
        if not ln or ln.startswith("#"): continue
        name, seq, crop = [s.strip() for s in ln.split("|")]
        mv, setup = parse(seq)
        print(f"\n=== {name}")
        before = ask(p, mv[:setup])
        for i in range(setup, len(mv)):
            after = ask(p, mv[:i + 1])
            infos = sorted(before.get("moveInfos", []), key=lambda d: d["order"])
            b0 = before["rootInfo"]["scoreLead"]; a0 = after["rootInfo"]["scoreLead"]
            loss = (b0 - a0) if mv[i][0] == "B" else (a0 - b0)
            mine = next((d for d in infos if d["move"] == mv[i][1]), None)
            rk = f'{mine["order"]+1}위 {mine["prior"]*100:.0f}%' if mine else "후보밖"
            top = " ".join(f'{d["move"]}({d["prior"]*100:.0f}%)' for d in infos[:4])
            flag = " <<<" if loss > 0.8 else ""
            print(f'{i+1-setup:>2} {mv[i][0]} {mv[i][1]:<4} 손실 {loss:+.1f} {rk:<10} | {top}{flag}')
            before = after
        c, rr = crop.split()
        print(draw(mv, *c.split("-"), *map(int, rr.split("-")), setup=setup))
    p.stdin.close(); p.wait()

if __name__ == "__main__":
    main()

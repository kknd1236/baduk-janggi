"""교재 글자판 → SVG. python svgify.py [--write]
글자판 블록(```text)마다: 행 번호 + 칸 토큰, 마지막 줄 열 글자. 판이 아니거나 판이 둘 이상 나란한 블록은 건너뜀.
--write 없으면 보고만."""
import re, sys, os, glob, html
ROOT = os.environ.get("ROOT", os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "../..")))   # docs/baduk
COLS = "ABCDEFGHJKLMNOPQRST"
CELL = 30; PAD = 26
ALL_EDGES = {"06-yose"}          # 작은 판: 네 변 모두 판 끝
HOSHI = {(c, r) for c in "DKQ" for r in (4, 10, 16)}
WRITE = "--write" in sys.argv

def parse(blk):
    rows, cols, cap = [], None, []
    for l in blk:
        t = l.split()
        if not t: continue
        if re.fullmatch(r"\d{1,2}", t[0]) and len(t) > 1 and all(re.fullmatch(r"[.XO,+*a-z]|\d{1,2}", x) for x in t[1:]):
            rows.append((int(t[0]), t[1:]))
        elif all(re.fullmatch(r"[A-T]", x) for x in t):
            cols = t
        else:
            cap.append(l.strip())
    if not rows or not cols: return None
    if any(len(r[1]) != len(cols) for r in rows): return None
    return rows, cols, cap

def colors(L, i0, i1, cap, nums):
    """번호 돌의 색: 블록 앞 캡션 · 뒤 글에서 「흑 3」 「백 2」 를 찾아 홀짝으로."""
    if not nums: return None, "no numbers"
    txt = " ".join(cap)
    for l in L[i1 + 1:i1 + 30]:
        if l.strip().startswith("```"): break
        txt += " " + l
    for m in re.finditer(r"(흑|백)\s*(\d+)", txt):
        c, n = m.group(1), int(m.group(2))
        if n in nums:
            first = c if n % 2 == 1 else ("백" if c == "흑" else "흑")
            return first, f"from '{m.group(0)}'"
    return "흑", "DEFAULT"

def svg(rows, cols, first, edges_all, title):
    nc, nr = len(cols), len(rows)
    W = PAD + 36 + CELL * (nc - 1); H = PAD + 36 + CELL * (nr - 1)
    top = rows[0][0]; bot = rows[-1][0]; left, right = cols[0], cols[-1]
    eT = edges_all or top == 19; eB = edges_all or bot == 1
    eL = edges_all or left == "A"; eR = edges_all or right == "T"
    X = lambda i: 36 + i * CELL
    Y = lambda j: PAD + j * CELL
    o = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}" role="img" font-family="sans-serif">',
         f'<title>{html.escape(title)}</title>',
         f'<rect width="{W}" height="{H}" rx="4" fill="#e3bd6f"/>']
    ext = CELL * 0.45
    for i in range(nc):
        y0 = Y(0) - (0 if eT else ext); y1 = Y(nr - 1) + (0 if eB else ext)
        sw = 1.6 if (i == 0 and eL) or (i == nc - 1 and eR) else 0.8
        o.append(f'<line x1="{X(i)}" y1="{y0}" x2="{X(i)}" y2="{y1}" stroke="#3a2a12" stroke-width="{sw}"/>')
    for j in range(nr):
        x0 = X(0) - (0 if eL else ext); x1 = X(nc - 1) + (0 if eR else ext)
        sw = 1.6 if (j == 0 and eT) or (j == nr - 1 and eB) else 0.8
        o.append(f'<line x1="{x0}" y1="{Y(j)}" x2="{x1}" y2="{Y(j)}" stroke="#3a2a12" stroke-width="{sw}"/>')
    fs = 11
    for i, c in enumerate(cols):
        o.append(f'<text x="{X(i)}" y="{H - 8}" font-size="{fs}" text-anchor="middle" fill="#5a4320">{c}</text>')
    for j, (r, _) in enumerate(rows):
        o.append(f'<text x="11" y="{Y(j) + 4}" font-size="{fs}" text-anchor="middle" fill="#5a4320">{r}</text>')
    for j, (r, cells) in enumerate(rows):
        for i, t in enumerate(cells):
            cx, cy = X(i), Y(j)
            if t in ".+":
                if (t == "+" or (cols[i], r) in HOSHI) and not edges_all:
                    o.append(f'<circle cx="{cx}" cy="{cy}" r="3" fill="#3a2a12"/>')
                continue
            if t == "*":
                o.append(f'<circle cx="{cx}" cy="{cy}" r="8" fill="none" stroke="#c0281c" stroke-width="2.5"/>')
                o.append(f'<circle cx="{cx}" cy="{cy}" r="2.5" fill="#c0281c"/>'); continue
            if t == ",":
                o.append(f'<rect x="{cx-4}" y="{cy-4}" width="8" height="8" fill="#8a6a35" opacity=".55"/>'); continue
            if re.fullmatch(r"[a-z]", t):
                o.append(f'<circle cx="{cx}" cy="{cy}" r="9" fill="#e3bd6f"/>')
                o.append(f'<text x="{cx}" y="{cy + 5}" font-size="15" font-style="italic" font-weight="bold" text-anchor="middle" fill="#b0261c">{t}</text>'); continue
            if t.isdigit():
                n = int(t); black = (n % 2 == 1) == (first == "흑")
            else:
                n = None; black = t == "X"
            fill, stroke, ink = ("#1b1b1b", "#000", "#fff") if black else ("#fafafa", "#333", "#111")
            o.append(f'<circle cx="{cx}" cy="{cy}" r="{CELL*0.47:.1f}" fill="{fill}" stroke="{stroke}" stroke-width="1"/>')
            if n is not None:
                s = 14 if n < 10 else 12
                o.append(f'<text x="{cx}" y="{cy + s*0.36:.1f}" font-size="{s}" font-weight="bold" text-anchor="middle" fill="{ink}">{n}</text>')
    o.append("</svg>")
    return "\n".join(o) + "\n"

report = []
for f in sorted(glob.glob(ROOT + "/*/README.md")):
    ch = os.path.basename(os.path.dirname(f))
    L = open(f, encoding="utf-8").read().split("\n")
    out = []; i = 0; k = 0
    while i < len(L):
        if L[i].strip() == "```text" and not (i > 0 and L[i - 1].strip() == "<details><summary>글자판</summary>" ) and not (i > 1 and L[i-2].strip() == "<details><summary>글자판</summary>"):
            j = i + 1
            while L[j].strip() != "```": j += 1
            blk = L[i + 1:j]; p = parse(blk)
            if p:
                rows, cols, cap = p
                k += 1
                nums = {int(t) for _, c in rows for t in c if t.isdigit()}
                first, why = colors(L, i, j, cap, nums)
                name = f"{ch[:2]}-{k:02d}.svg"
                title = " · ".join(cap) if cap else f"{ch} 그림 {k}"
                report.append(f"{ch} L{i+1} {name} first={first} {why} cap={cap}")
                if WRITE:
                    os.makedirs(os.path.dirname(f) + "/img", exist_ok=True)
                    open(os.path.dirname(f) + "/img/" + name, "w", encoding="utf-8").write(svg(rows, cols, first or "흑", ch in ALL_EDGES, title))
                alt = "바둑판 그림" + (" — " + " · ".join(cap) if cap else "")
                out += [f"![{alt}](img/{name})", "", "<details><summary>글자판</summary>", ""] + L[i:j + 1] + ["", "</details>"]
                i = j + 1; continue
            else:
                report.append(f"{ch} L{i+1} SKIP")
        out.append(L[i]); i += 1
    if WRITE:
        open(f, "w", encoding="utf-8").write("\n".join(out))
print("\n".join(report))

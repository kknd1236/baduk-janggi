/* 장기 말이 갈 수 있는 곳 — 판은 가로 9줄(x 0~8) × 세로 10줄(y 0~9), 아래(y 9)가 초(楚).
   말: R 차(車) · C 포(包) · H 마(馬) · E 상(象) · A 사(士) · K 궁(楚/漢) · P 졸(卒)/병(兵)
   occ(x, y) → 그 자리에 있는 말 { t: 종류, side: "cho" | "han" } 또는 null
   여기서는 맛보기용으로 「내 말」만 움직이고, 다른 말은 넘거나 막는 데만 쓴다(같은 편이면 못 감). */
(function (root) {
  "use strict";
  const inBoard = (x, y) => x >= 0 && x < 9 && y >= 0 && y < 10;
  const palaceOf = y => (y <= 2 ? 0 : y >= 7 ? 7 : -1);
  const inPalace = (x, y) => x >= 3 && x <= 5 && palaceOf(y) >= 0;
  // 궁성 대각선: 모서리 ↔ 가운데
  function palaceDiag(x, y) {
    if (!inPalace(x, y)) return [];
    const top = palaceOf(y), cx = 4, cy = top + 1;
    if (x === cx && y === cy) return [[3, top], [5, top], [3, top + 2], [5, top + 2]];
    if ((x === 3 || x === 5) && (y === top || y === top + 2)) return [[cx, cy]];
    return [];
  }
  // 대각선으로 한 줄 미끄러지기(모서리 → 가운데 → 맞은편 모서리)
  function palaceLines(x, y) {
    if (!inPalace(x, y)) return [];
    const top = palaceOf(y), c = [4, top + 1], out = [];
    if (x === 4 && y === top + 1) [[3, top], [5, top], [3, top + 2], [5, top + 2]].forEach(p => out.push([p]));
    else if ((x === 3 || x === 5) && (y === top || y === top + 2)) out.push([c, [8 - x, 2 * top + 2 - y]]);
    return out;
  }

  function moves(piece, x, y, occ, side) {
    const res = [], mine = (a, b) => { const o = occ(a, b); return o && o.side === side; };
    const add = (a, b) => { if (inBoard(a, b) && !mine(a, b)) res.push([a, b]); };
    const O4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    switch (piece) {
      case "R": // 차: 곧게 막힐 때까지, 궁성 안에서는 대각선 줄도
        O4.forEach(([dx, dy]) => { for (let a = x + dx, b = y + dy; inBoard(a, b); a += dx, b += dy) { if (occ(a, b)) { add(a, b); break; } res.push([a, b]); } });
        palaceLines(x, y).forEach(line => { for (const [a, b] of line) { if (occ(a, b)) { add(a, b); break; } res.push([a, b]); } });
        break;
      case "C": { // 포: 다리 하나(포가 아닌 말)를 꼭 넘는다, 포는 못 잡음
        const jump = line => {
          let i = 0; while (i < line.length && !occ(...line[i])) i++;
          if (i >= line.length || occ(...line[i]).t === "C") return;
          for (i++; i < line.length; i++) { const o = occ(...line[i]); if (o) { if (o.side !== side && o.t !== "C") res.push(line[i]); return; } res.push(line[i]); }
        };
        O4.forEach(([dx, dy]) => { const l = []; for (let a = x + dx, b = y + dy; inBoard(a, b); a += dx, b += dy) l.push([a, b]); jump(l); });
        palaceLines(x, y).forEach(l => { if (l.length === 2) jump(l); });
        break;
      }
      case "H": // 마: 곧게 한 칸(막히면 못 감) + 대각 한 칸
        O4.forEach(([dx, dy]) => {
          if (!inBoard(x + dx, y + dy) || occ(x + dx, y + dy)) return;
          const s = dx ? [[dx * 2, 1], [dx * 2, -1]] : [[1, dy * 2], [-1, dy * 2]];
          s.forEach(([a, b]) => add(x + a, y + b));
        });
        break;
      case "E": // 상: 곧게 한 칸 + 대각 두 칸, 가는 길 두 곳이 비어야
        O4.forEach(([dx, dy]) => {
          if (!inBoard(x + dx, y + dy) || occ(x + dx, y + dy)) return;
          const ds = dx ? [[dx, 1], [dx, -1]] : [[1, dy], [-1, dy]];
          ds.forEach(([ex, ey]) => {
            const mx = x + dx + ex, my = y + dy + ey;
            if (!inBoard(mx, my) || occ(mx, my)) return;
            add(mx + ex, my + ey);
          });
        });
        break;
      case "A": case "K": // 사 · 궁: 궁성 안 선을 따라 한 칸
        O4.forEach(([dx, dy]) => { const a = x + dx, b = y + dy; if (inPalace(a, b) && palaceOf(b) === palaceOf(y)) add(a, b); });
        palaceDiag(x, y).forEach(([a, b]) => add(a, b));
        break;
      case "P": { // 졸 · 병: 앞이나 옆 한 칸, 상대 궁성에서는 앞 대각선 줄도
        const f = side === "cho" ? -1 : 1;
        add(x, y + f); add(x - 1, y); add(x + 1, y);
        palaceDiag(x, y).forEach(([a, b]) => { if (b - y === f) add(a, b); });
        break;
      }
    }
    return res.filter(([a, b]) => inBoard(a, b));
  }

  /* ── 판 전체: 장군 · 외통(박보에 씀)
     pos: Map("x,y" → { t, side }). 빅장(궁끼리 마주 봄)은 무승부 선언 규칙이라 여기서는 막지 않는다. */
  const other = s => (s === "cho" ? "han" : "cho");
  const occOf = pos => (x, y) => pos.get(x + "," + y) || null;
  function kingAt(pos, side) { for (const [k, p] of pos) if (p.t === "K" && p.side === side) return k.split(",").map(Number); return null; }
  function attacked(pos, x, y, bySide) {
    const occ = occOf(pos);
    for (const [k, p] of pos) {
      if (p.side !== bySide) continue;
      const [a, b] = k.split(",").map(Number);
      if (moves(p.t, a, b, occ, bySide).some(([u, v]) => u === x && v === y)) return true;
    }
    return false;
  }
  function inCheck(pos, side) { const k = kingAt(pos, side); return !k || attacked(pos, k[0], k[1], other(side)); }
  function apply(pos, from, to) {
    const n = new Map(pos), p = n.get(from.join(","));
    n.delete(from.join(",")); n.set(to.join(","), p);
    return n;
  }
  // side 의 합법 수: [from, to, 새 판]
  function legal(pos, side) {
    const occ = occOf(pos), out = [];
    for (const [k, p] of pos) {
      if (p.side !== side) continue;
      const f = k.split(",").map(Number);
      for (const t of moves(p.t, f[0], f[1], occ, side)) {
        const n = apply(pos, f, t);
        if (!inCheck(n, side)) out.push([f, t, n]);
      }
    }
    return out;
  }
  const mated = (pos, side) => inCheck(pos, side) && legal(pos, side).length === 0;

  const api = { moves, inPalace, palaceOf, other, kingAt, attacked, inCheck, apply, legal, mated };
  if (typeof module === "object" && module.exports) module.exports = api; else root.JanggiMoves = api;
})(typeof window !== "undefined" ? window : globalThis);

/* 오목 규칙 — 15×15 판, 다섯 판정 · 금수(삼삼 · 사사 · 장목) · 사 연속(VCF) 풀이 · SGF. window.OmokRules (node 에서는 require).
   규칙 셋:
     free   자유룰 — 다섯 이상 이어지면 이긴다. 금수 없음(처음인 사람용, 기본).
     renju  렌주룰 — 흑만 금수: 장목(여섯 이상) · 사사 · 삼삼. 흑은 꼭 다섯이어야 이긴다. 다섯이 되는 수는 금수보다 먼저.
                    백은 금수가 없고 장목도 이긴다.
     korean 한국식 일반룰 — 흑 · 백 모두 삼삼 금지. 꼭 다섯이어야 이긴다(여섯 이상은 둘 수는 있지만 승리가 아니다). 사사 · 사삼은 된다.
   말뜻(렌주 · 일반룰 같음):
     사(四)     한 점을 더 두면 「다섯」(그 규칙에서 이기는 모양)이 되는 네 돌. 한 줄에 두 개가 생길 수도 있다(●·●●●·●).
     열린 사    다섯이 되는 점이 둘인 사(·●●●●·).
     열린 삼    한 점을 더 두면 「열린 사」가 되는 세 돌. 단, 그 한 점이 둘 수 있는 자리(금수가 아님)여야 하고 그 수로 다섯이 되지 않아야 한다.
                → 늘릴 자리가 금수이면 삼이 아니다(거짓 금수가 여기서 생긴다). */
(function (root) {
  "use strict";
  const N = 15, N2 = N * N;
  const DIRS = [[1, 0], [0, 1], [1, 1], [1, -1]];
  const RULES = { free: "자유룰", renju: "렌주룰", korean: "일반룰" };
  const COLS = "ABCDEFGHJKLMNOP";   // 바둑판처럼 I 를 건너뜀
  const STARS = [3 * N + 3, 3 * N + 11, 7 * N + 7, 11 * N + 3, 11 * N + 11];
  const idx = (x, y) => x < 0 || y < 0 || x >= N || y >= N ? -1 : y * N + x;
  const label = i => COLS[i % N] + (N - ((i / N) | 0));
  // 「H8」 → 자리
  function at(name) {
    const x = COLS.indexOf(String(name)[0].toUpperCase()), y = N - +String(name).slice(1);
    return x < 0 ? -1 : idx(x, y);
  }

  // p 에서 (dx,dy) 쪽 k 칸: 자리(밖이면 -1)
  const step = (p, d, k) => idx(p % N + d[0] * k, ((p / N) | 0) + d[1] * k);

  // 그 색의 「다섯」이 꼭 다섯이어야 하나
  const exactFor = (c, rule) => rule === "korean" || (rule === "renju" && c === 1);

  // p 에 c 를 놓았다고 칠 때 d 방향으로 이어진 길이와 자리
  function run(b, p, c, d) {
    const cells = [p];
    for (let k = 1; ; k++) { const q = step(p, d, k); if (q < 0 || b[q] !== c) break; cells.push(q); }
    for (let k = 1; ; k++) { const q = step(p, d, -k); if (q < 0 || b[q] !== c) break; cells.unshift(q); }
    return cells;
  }
  // p 에 c 를 놓으면 이기는 줄(없으면 null). b[p] 는 비어 있거나 c.
  function winLine(b, p, c, rule) {
    const ex = exactFor(c, rule);
    for (const d of DIRS) {
      const r = run(b, p, c, d);
      if (ex ? r.length === 5 : r.length >= 5) return r;
    }
    return null;
  }
  const isOverline = (b, p, c) => DIRS.some(d => run(b, p, c, d).length >= 6);

  // d 방향 한 줄에서 「p 에 놓인 돌을 품은 다섯」이 되는 빈 자리들 → [{ q, stones(네 돌의 열쇠) }]
  function fivePointsDir(b, p, c, rule, d) {
    const out = [], ex = exactFor(c, rule), prev = b[p];
    b[p] = c;
    for (let k = -4; k <= 4; k++) {
      const q = step(p, d, k);
      if (q < 0 || b[q] !== 0) continue;
      const r = run(b, q, c, d);
      if ((ex ? r.length === 5 : r.length >= 5) && r.indexOf(p) >= 0) out.push({ q, stones: r.filter(z => z !== q).join(",") });
    }
    b[p] = prev;
    return out;
  }
  // p 를 지나는 네 방향의 다섯 자리(c 가 p 에 있다고 칠 때) — 겹치지 않게
  function fivePointsThrough(b, p, c, rule) {
    const set = [];
    for (const d of DIRS) for (const f of fivePointsDir(b, p, c, rule, d)) if (set.indexOf(f.q) < 0) set.push(f.q);
    return set;
  }
  // 판 전체에서 c 가 지금 놓으면 이기는 자리
  function winPoints(b, c, rule) {
    const out = [];
    for (let i = 0; i < N2; i++) if (!b[i] && near(b, i, c, 1) && winLine(b, i, c, rule)) out.push(i);
    return out;
  }
  // i 둘레 dist 칸(네 방향)에 c 가 있나
  function near(b, i, c, dist) {
    for (const d of DIRS) for (let k = -dist; k <= dist; k++) { const q = step(i, d, k); if (k && q >= 0 && b[q] === c) return true; }
    return false;
  }
  // d 방향에서 p 둘레 4칸 안의 c 돌 수(벽 · 상대 돌에서 끊김) — 금수 검사 거르개
  function mates(b, p, c, d) {
    let n = 0;
    for (const s of [1, -1]) for (let k = 1; k <= 4; k++) { const q = step(p, d, k * s); if (q < 0 || (b[q] && b[q] !== c)) break; if (b[q] === c) n++; }
    return n;
  }

  // 사의 개수(p 에 c 를 놓을 때, p 를 품은 것)
  function fourCount(b, p, c, rule) {
    let n = 0;
    for (const d of DIRS) {
      const f = fivePointsDir(b, p, c, rule, d);
      if (!f.length) continue;
      n += new Set(f.map(z => z.stones)).size;
    }
    return n;
  }
  // d 방향의 열린 삼인가: p(놓였다고 침)를 품고, 한 점 q 를 더 두면 열린 사. → q 들(없으면 [])
  function openThreeDir(b, p, c, rule, d, depth) {
    const out = [], prev = b[p];
    b[p] = c;
    // 이미 사(또는 다섯)인 줄은 삼이 아니다
    if (!fivePointsDir(b, p, c, rule, d).length && run(b, p, c, d).length < 5) {
      for (let k = -4; k <= 4; k++) {
        const q = step(p, d, k);
        if (q < 0 || b[q] !== 0) continue;
        if (winLine(b, q, c, rule)) continue;                       // 그 수로 다섯이면 삼이 아니라 이미 사
        const f = fivePointsDir(b, q, c, rule, d);                  // q 를 더 둔 줄의 다섯 자리
        b[q] = c;
        const open = straight(b, f, p, q);
        b[q] = 0;
        if (open && !forbidden(b, q, c, rule, depth + 1)) out.push(q);
      }
    }
    b[p] = prev;
    return out;
  }
  // 다섯 자리 목록에 「p 와 q 를 함께 품은 열린 사」(같은 네 돌에 끝이 둘)가 있나
  function straight(b, f, p, q) {
    const n = {};
    for (const z of f) {
      const s = z.stones.split(",").map(Number);
      if (s.indexOf(p) < 0 || s.indexOf(q) < 0) continue;
      n[z.stones] = (n[z.stones] || 0) + 1;
      if (n[z.stones] >= 2) return true;
    }
    return false;
  }

  // 금수 까닭: null | "overline"(장목) | "44" | "33". b[p] 는 비어 있어야 함.
  function forbidden(b, p, c, rule, depth) {
    if (rule === "free" || !rule) return null;
    if (rule === "renju" && c !== 1) return null;
    depth = depth || 0;
    if (depth > 6) return null;                                       // 아주 깊은 되풀이는 둘 수 있는 것으로
    let busy = 0, crowded = false;
    for (const d of DIRS) { const m = mates(b, p, c, d); if (m >= 2) busy++; if (m >= 4) crowded = true; }
    if (busy < 2 && !crowded) return null;
    if (winLine(b, p, c, rule)) return null;                          // 다섯이 먼저
    if (rule === "renju") {
      if (isOverline(b, p, c)) return "overline";
      if (fourCount(b, p, c, rule) >= 2) return "44";
    }
    let threes = 0;
    for (const d of DIRS) if (openThreeDir(b, p, c, rule, d, depth).length && ++threes >= 2) return "33";
    return null;
  }
  const WHY = {
    overline: "장목 — 여섯 알 넘게 이어지는 자리는 흑이 둘 수 없어요.",
    "44": "사사 — 「사」가 두 개 한꺼번에 생기는 자리는 둘 수 없어요.",
    "33": "삼삼 — 「열린 삼」이 두 개 한꺼번에 생기는 자리는 둘 수 없어요."
  };
  const NAME = { overline: "장목", "44": "사사", "33": "삼삼" };
  const legal = (b, p, c, rule) => p >= 0 && p < N2 && !b[p] && !forbidden(b, p, c, rule);

  // p 에 c 를 놓으면 생기는 것 — { five, fours, openFour, threes } (설명 · 문제 검사용)
  function shape(b, p, c, rule) {
    const five = !!winLine(b, p, c, rule);
    let fours = 0, openFour = false, threes = 0;
    for (const d of DIRS) {
      const f = fivePointsDir(b, p, c, rule, d);
      if (f.length) {
        const n = {}; f.forEach(z => n[z.stones] = (n[z.stones] || 0) + 1);
        fours += Object.keys(n).length;
        if (Object.values(n).some(v => v >= 2)) openFour = true;
      } else if (openThreeDir(b, p, c, rule, d, 0).length) threes++;
    }
    return { five, fours, openFour, threes };
  }

  // ── 사 연속(VCF): att 차례. 사를 계속 불러 이기는 길. → { line: [att, def, att …] } | null. depth = att 수의 상한.
  // b 는 그대로 돌려놓는다. ctx: { nodes, limit } — 너무 오래 걸리면 null.
  function vcf(b, att, rule, depth, ctx) {
    ctx = ctx || { nodes: 0, limit: 200000 };
    const def = 3 - att;
    const mine = winPoints(b, att, rule);
    if (mine.length) return { line: [mine[0]] };
    return vcfRec(b, att, rule, depth, winPoints(b, def, rule), ctx);
  }
  // 내가 놓으면 사가 되는 후보: 같은 줄 4칸 안에 내 돌이 셋 이상
  function fourMoves(b, c, rule) {
    const out = [];
    for (let i = 0; i < N2; i++) {
      if (b[i]) continue;
      let ok = false;
      for (const d of DIRS) if (mates(b, i, c, d) >= 3) { ok = true; break; }
      if (!ok) continue;
      const five = fivePointsThrough(b, i, c, rule);
      if (!five.length || forbidden(b, i, c, rule)) continue;
      out.push({ m: i, five });
    }
    return out.sort((a, z) => z.five.length - a.five.length);
  }
  function vcfRec(b, att, rule, depth, defThreats, ctx) {
    const def = 3 - att;
    if (depth <= 0 || defThreats.length > 1 || ++ctx.nodes > ctx.limit) return null;
    for (const f of fourMoves(b, att, rule)) {
      const m = f.m;
      if (defThreats.length && defThreats[0] !== m) continue;
      b[m] = att;
      // 다섯 자리는 m 을 놓은 뒤의 판에서 다시(위 계산과 같지만 놓은 상태로 확인)
      const pts = f.five.filter(q => !b[q] && winLine(b, q, att, rule));
      let res = null;
      if (pts.length >= 2) res = { line: [m] };
      else if (pts.length === 1) {
        const d = pts[0];
        if (forbidden(b, d, def, rule)) res = { line: [m] };
        else if (depth > 1) {
          b[d] = def;
          if (!winLine(b, d, def, rule)) {
            const next = fivePointsThrough(b, d, def, rule).filter(q => !b[q] && winLine(b, q, def, rule));
            const sub = winPoints(b, att, rule).length && !next.length ? { line: [winPoints(b, att, rule)[0]] } : vcfRec(b, att, rule, depth - 1, next, ctx);
            if (sub) res = { line: [m, d].concat(sub.line) };
          }
          b[d] = 0;
        }
      }
      b[m] = 0;
      if (res) return res;
    }
    return null;
  }
  // att 가 m 에 두면(사 · 다섯) depth 번 안에 꼭 이기나 — 문제 풀이에서 다른 정답도 받아 줄 때. { reply(막는 자리, 없으면 -1), win } | null. b 는 그대로.
  function vcfTry(b, att, m, rule, depth) {
    if (b[m]) return null;
    if (winLine(b, m, att, rule)) return { reply: -1, win: true };
    if (forbidden(b, m, att, rule)) return null;
    const def = 3 - att;
    if (depth <= 1 || winPoints(b, def, rule).some(q => q !== m)) return null;
    b[m] = att;
    let res = null;
    const pts = fivePointsThrough(b, m, att, rule).filter(q => !b[q] && winLine(b, q, att, rule));
    if (pts.length && !winPoints(b, def, rule).length) {
      const d = pts[0], dBad = forbidden(b, d, def, rule);
      if (pts.length >= 2 || dBad) res = { reply: dBad ? -1 : d };
      else {
        b[d] = def;
        if (!winLine(b, d, def, rule) && vcf(b, att, rule, depth - 1)) res = { reply: d };
        b[d] = 0;
      }
    }
    b[m] = 0;
    return res;
  }
  // att 수가 depth 안에 꼭 이기는 가장 짧은 길
  function vcfShortest(b, att, rule, depth, ctx) {
    for (let k = 1; k <= depth; k++) { const r = vcf(b, att, rule, k, ctx && Object.assign(ctx, { nodes: 0 })); if (r) return Object.assign(r, { n: k }); }
    return null;
  }

  // ── 판
  class Game {
    constructor(opt) {
      opt = opt || {};
      this.rule = RULES[opt.rule] ? opt.rule : "free";
      this.board = new Int8Array(N2);
      this.moves = [];
      this.toPlay = 1;
      this.over = null;       // { winner(1|2|0), how: "five"|"resign"|"time"|"draw", line, text }
      this.meta = opt.meta || {};
    }
    why(i) { if (i < 0 || i >= N2 || this.board[i]) return "occupied"; return forbidden(this.board, i, this.toPlay, this.rule); }
    // → { ok } | { err: "occupied" | "over" | "33" | "44" | "overline" }
    play(i) {
      if (this.over) return { err: "over" };
      const err = this.why(i);
      if (err) return { err };
      const c = this.toPlay, line = winLine(this.board, i, c, this.rule);
      this.board[i] = c;
      this.moves.push({ c, i });
      this.toPlay = 3 - c;
      if (line) this.over = { winner: c, how: "five", line, text: cname(c) + " 승 — " + (line.length === 5 ? "다섯 알" : line.length + "알 이어짐") };
      else if (this.moves.length === N2 || !this.anyMove()) this.over = { winner: 0, how: "draw", text: "비김 — 둘 곳이 없어요" };
      return { ok: true };
    }
    anyMove() { for (let i = 0; i < N2; i++) if (!this.board[i] && !forbidden(this.board, i, this.toPlay, this.rule)) return true; return false; }
    // 지금 둘 차례에게 금수인 빈 자리 [{ i, why }]
    forbiddenPoints() {
      const out = [];
      if (this.rule === "free") return out;
      for (let i = 0; i < N2; i++) if (!this.board[i]) { const w = forbidden(this.board, i, this.toPlay, this.rule); if (w) out.push({ i, why: w }); }
      return out;
    }
    undo() {
      const m = this.moves.pop(); if (!m) return false;
      this.board[m.i] = 0; this.toPlay = m.c; this.over = null;
      return true;
    }
    resign(c) { this.over = { winner: 3 - c, how: "resign", text: cname(3 - c) + " 불계승(" + cname(c) + " 기권)" }; }
    timeLoss(c) { this.over = { winner: 3 - c, how: "time", text: cname(3 - c) + " 시간승" }; }
    at(k) { const g = new Game({ rule: this.rule }); for (const m of this.moves.slice(0, k)) { g.over = null; g.play(m.i); } return g; }
    toSGF() {
      const e = t => String(t).replace(/[\\\]]/g, "\\$&"), sg = i => String.fromCharCode(97 + i % N) + String.fromCharCode(97 + ((i / N) | 0));
      const o = this.over, re = o ? (o.winner ? (o.winner === 1 ? "B+" : "W+") + (o.how === "resign" ? "R" : o.how === "time" ? "T" : "") : "Draw") : "";
      let s = "(;GM[4]FF[4]CA[UTF-8]SZ[15]RU[" + this.rule + "]";
      if (this.meta.black) s += "PB[" + e(this.meta.black) + "]";
      if (this.meta.white) s += "PW[" + e(this.meta.white) + "]";
      if (this.meta.event) s += "EV[" + e(this.meta.event) + "]";
      if (re) s += "RE[" + re + "]";
      for (const m of this.moves) s += ";" + (m.c === 1 ? "B" : "W") + "[" + sg(m.i) + "]";
      return s + ")";
    }
    static fromSGF(text) {
      const t = String(text);
      const prop = k => { const m = new RegExp("(?:^|[^A-Z])" + k + "\\[((?:\\\\.|[^\\]\\\\])*)\\]").exec(t); return m ? m[1].replace(/\\(.)/g, "$1") : ""; };
      const gm = prop("GM"), sz = prop("SZ");
      if (!/^\s*\(\s*;/.test(t) || (gm && gm !== "4") || (sz && +sz !== N)) throw new Error("15줄 오목 기보가 아니에요");
      const ru = prop("RU").toLowerCase();
      const g = new Game({ rule: RULES[ru] ? ru : "free", meta: { black: prop("PB"), white: prop("PW"), event: prop("EV"), result: prop("RE") } });
      const re = /;\s*([BW])\[([a-o]{2})\]/g; let m;
      while ((m = re.exec(t))) {
        const i = idx(m[2].charCodeAt(0) - 97, m[2].charCodeAt(1) - 97), c = m[1] === "B" ? 1 : 2;
        if (g.over || c !== g.toPlay || g.play(i).err) throw new Error("놓을 수 없는 수가 있어요(" + (g.moves.length + 1) + "수)");
      }
      const r = g.meta.result;
      if (!g.over && /^[BW]\+[RT]$/.test(r)) { const loser = r[0] === "B" ? 2 : 1; r.endsWith("R") ? g.resign(loser) : g.timeLoss(loser); }
      return g;
    }
  }
  const cname = c => c === 1 ? "흑" : "백";

  const api = {
    N, N2, DIRS, RULES, COLS, STARS, WHY, NAME, idx, step, label, at, cname, exactFor, run, winLine, isOverline,
    fivePointsDir, fivePointsThrough, fourCount, openThreeDir, forbidden, legal, shape, winPoints, fourMoves, vcf, vcfTry, vcfShortest, mates, Game
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.OmokRules = api;
})(typeof self !== "undefined" ? self : this);

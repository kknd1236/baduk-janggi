/* 바둑 규칙 — 대국실(playroom.js)이 쓴다. 화면 없음, node 로도 시험할 수 있다.
   판: 9 · 13 · 19줄. 자리 i = y*N + x (y 는 위에서부터). 돌 1 = 흑, 2 = 백.
   규칙: 따냄 · 자충 금지 · 패(바로 되따냄 금지 + 동형 반복 금지) · 쉼 · 기권 · 계가(한국식 집 계산: 집 + 따낸 돌 + 사석, 덤).
   기보: SGF(FF4) 쓰기 · 읽기(본줄기만), GTP 좌표(I 를 건너뜀) 바꾸기. */
(function (root) {
  "use strict";
  const HOSHI = { 19: [3, 9, 15], 13: [3, 6, 9], 9: [2, 4, 6] };
  const GTP_COLS = "ABCDEFGHJKLMNOPQRST";
  const other = c => 3 - c;

  // 접바둑 놓는 자리(흑 쪽에서 본 화점 차례) — 2점 우상·좌하, 3점 + 우하, 4점 네 귀, 5점 + 천원, 6점 네 귀 + 좌우 변 …
  function handicapPoints(N, h) {
    const hs = HOSHI[N]; if (!hs || h < 2) return [];
    const [a, m, b] = hs, p = (x, y) => y * N + x;
    const corners = [p(b, a), p(a, b), p(b, b), p(a, a)];
    const lr = [p(a, m), p(b, m)], tb = [p(m, a), p(m, b)], c = p(m, m);
    if (h <= 4) return corners.slice(0, h);
    if (h === 5) return [...corners, c];
    if (h === 6) return [...corners, ...lr];
    if (h === 7) return [...corners, ...lr, c];
    if (h === 8) return [...corners, ...lr, ...tb];
    return [...corners, ...lr, ...tb, c];
  }
  const hoshi = N => { const hs = HOSHI[N] || []; const r = []; hs.forEach(y => hs.forEach(x => r.push(y * N + x))); return r; };

  function nbrTable(N) {
    const t = [];
    for (let i = 0; i < N * N; i++) {
      const x = i % N, y = (i / N) | 0, n = [];
      if (x > 0) n.push(i - 1); if (x < N - 1) n.push(i + 1); if (y > 0) n.push(i - N); if (y < N - 1) n.push(i + N);
      t.push(n);
    }
    return t;
  }

  // 한 덩어리와 그 활로
  function chain(board, nb, i) {
    const c = board[i], stones = [i], libs = new Set(), seen = new Set([i]);
    for (let k = 0; k < stones.length; k++) for (const j of nb[stones[k]]) {
      if (board[j] === 0) libs.add(j);
      else if (board[j] === c && !seen.has(j)) { seen.add(j); stones.push(j); }
    }
    return { stones, libs };
  }

  const key = b => b.join("");

  function Game(opts) {
    opts = opts || {};
    const N = this.N = opts.size || 19;
    this.nb = nbrTable(N);
    this.handicap = opts.handicap || 0;
    this.komi = opts.komi != null ? opts.komi : (this.handicap >= 2 ? 0.5 : 6.5);
    this.board = new Int8Array(N * N);
    const setup = opts.setup || { b: handicapPoints(N, this.handicap), w: [] };
    this.setup = { b: setup.b.slice(), w: (setup.w || []).slice() };
    this.setup.b.forEach(i => { this.board[i] = 1; });
    this.setup.w.forEach(i => { this.board[i] = 2; });
    this.toPlay = opts.toPlay || (this.setup.b.length && !this.setup.w.length ? 2 : 1);
    this.caps = { 1: 0, 2: 0 };     // 그 색이 따낸 돌 수
    this.ko = -1;
    this.moves = [];                 // { c, i (-1 = 쉼), captured }
    this.snaps = [];
    this.seen = new Set([key(this.board)]);
    this.passes = 0;
    this.over = null;                // { how: "resign"|"score"|"time", winner: 1|2, text }
    this.meta = opts.meta || {};
  }

  // 두어 보기만(판은 그대로). 되면 { board, captured, ko, hash }, 안 되면 { err }
  Game.prototype.tryPlay = function (i, c, force) {
    const b = this.board, nb = this.nb;
    if (i < 0 || i >= b.length) return { err: "range" };
    if (b[i]) return { err: "occupied" };
    if (!force && i === this.ko) return { err: "ko" };
    const nbd = b.slice(); nbd[i] = c;
    const captured = [];
    for (const j of nb[i]) if (nbd[j] === other(c)) {
      const g = chain(nbd, nb, j);
      if (!g.libs.size) g.stones.forEach(s => { nbd[s] = 0; captured.push(s); });
    }
    const me = chain(nbd, nb, i);
    if (!me.libs.size && !force) return { err: "suicide" };
    const hash = key(nbd);
    if (!force && this.seen.has(hash)) return { err: "superko" };
    const ko = captured.length === 1 && me.stones.length === 1 && me.libs.size === 1 ? captured[0] : -1;
    return { board: nbd, captured, ko, hash };
  };
  Game.prototype.legal = function (i) { return !this.over && !this.tryPlay(i, this.toPlay).err; };

  Game.prototype._snap = function () {
    this.snaps.push({ board: this.board, ko: this.ko, caps: { 1: this.caps[1], 2: this.caps[2] }, toPlay: this.toPlay, passes: this.passes });
  };
  // 착점. force 는 남의 기보·엔진 수를 규칙이 달라도 받아 둘 때
  Game.prototype.play = function (i, force) {
    if (this.over) return { err: "over" };
    const c = this.toPlay, r = this.tryPlay(i, c, force);
    if (r.err) return r;
    this._snap();
    this.board = r.board; this.ko = r.ko; this.caps[c] += r.captured.length;
    this.seen.add(r.hash);
    this.moves.push({ c, i, captured: r.captured });
    this.toPlay = other(c); this.passes = 0;
    return { ok: true, captured: r.captured };
  };
  Game.prototype.pass = function () {
    if (this.over) return { err: "over" };
    this._snap();
    this.moves.push({ c: this.toPlay, i: -1, captured: [] });
    this.toPlay = other(this.toPlay); this.ko = -1; this.passes++;
    return { ok: true, bothPassed: this.passes >= 2 };
  };
  Game.prototype.undo = function () {
    if (!this.moves.length) return false;
    const m = this.moves.pop(), s = this.snaps.pop();
    if (m.i >= 0) this.seen.delete(key(this.board));
    this.board = s.board; this.ko = s.ko; this.caps = s.caps; this.toPlay = s.toPlay; this.passes = s.passes;
    this.over = null;
    return true;
  };
  Game.prototype.resign = function (c) {
    this.over = { how: "resign", winner: other(c), text: (c === 1 ? "흑" : "백") + " 기권 — " + (c === 1 ? "백" : "흑") + " 불계승" };
    return this.over;
  };
  Game.prototype.timeLoss = function (c) {
    this.over = { how: "time", winner: other(c), text: (c === 1 ? "흑" : "백") + " 시간패 — " + (c === 1 ? "백" : "흑") + " 시간승" };
    return this.over;
  };
  Game.prototype.chainAt = function (i) { return this.board[i] ? chain(this.board, this.nb, i).stones : []; };
  // 사석 찾기를 쉽게: 같은 색 돌을 빈 자리 너머까지(상대 돌은 넘지 않고) 이어 본 무리
  Game.prototype.areaGroupAt = function (i) {
    const b = this.board, c = b[i]; if (!c) return [];
    const out = [], seen = new Set([i]), q = [i];
    while (q.length) { const k = q.pop(); if (b[k] === c) out.push(k); for (const j of this.nb[k]) if (!seen.has(j) && b[j] !== other(c)) { seen.add(j); q.push(j); } }
    return out;
  };

  // 계가 — dead: 사석으로 표시한 자리들(Set). 한국 · 일본식 집 계산.
  Game.prototype.score = function (dead) {
    dead = dead || new Set();
    const N = this.N, b = this.board.slice(), nb = this.nb;
    let deadB = 0, deadW = 0;
    dead.forEach(i => { if (b[i] === 1) deadB++; else if (b[i] === 2) deadW++; b[i] = 0; });
    const owner = new Int8Array(N * N), seen = new Uint8Array(N * N);
    let terrB = 0, terrW = 0, seki = 0;
    // 빈 점 무리마다: 닿은 색 · 닿은 돌
    const regs = [], regOf = new Int32Array(N * N).fill(-1);
    for (let s = 0; s < N * N; s++) {
      if (b[s] || seen[s]) continue;
      const reg = [s], border = new Set(), stones = new Set(); seen[s] = 1;
      for (let k = 0; k < reg.length; k++) for (const j of nb[reg[k]]) {
        if (b[j]) { border.add(b[j]); stones.add(j); } else if (!seen[j]) { seen[j] = 1; reg.push(j); }
      }
      reg.forEach(r => { regOf[r] = regs.length; });
      regs.push({ reg, border, stones });
    }
    // 세키 짐작: 활로 4 이하인 두 색 덩어리가 작은 공배(2점 이하)를 나눠 가지면 세키. 세키 돌만 둘러싼 집은 집이 아니다(한국 · 일본 규칙).
    const chainOf = new Int32Array(N * N).fill(-1), chains = [];
    for (let s = 0; s < N * N; s++) if (b[s] && chainOf[s] < 0) { const c = chain(b, nb, s); c.stones.forEach(x => { chainOf[x] = chains.length; }); chains.push(c); }
    const inSeki = new Set();
    regs.forEach(R => {
      if (R.border.size !== 2 || R.reg.length > 2) return;
      const cs = [...new Set([...R.stones].map(x => chainOf[x]))].filter(ci => chains[ci].libs.size <= 4);
      const cols = new Set(cs.map(ci => b[chains[ci].stones[0]]));
      if (cols.size === 2) cs.forEach(ci => inSeki.add(ci));
    });
    regs.forEach(R => {
      if (R.border.size !== 1) return;
      const o = [...R.border][0];
      if (inSeki.size && [...R.stones].every(x => inSeki.has(chainOf[x]))) { seki += R.reg.length; return; }
      R.reg.forEach(r => { owner[r] = o; }); if (o === 1) terrB += R.reg.length; else terrW += R.reg.length;
    });
    const black = terrB + this.caps[1] + deadW, white = terrW + this.caps[2] + deadB + this.komi;
    const diff = black - white, winner = diff > 0 ? 1 : 2;
    const text = (winner === 1 ? "흑 " : "백 ") + Math.abs(diff) + "집 승";
    return { terrB, terrW, seki, capB: this.caps[1], capW: this.caps[2], deadB, deadW, komi: this.komi, black, white, diff, winner, text, owner };
  };
  Game.prototype.finishScore = function (dead) {
    const s = this.score(dead);
    this.over = { how: "score", winner: s.winner, text: s.text, score: s };
    return s;
  };

  // ── 좌표
  const toGTP = (i, N) => i < 0 ? "pass" : GTP_COLS[i % N] + (N - ((i / N) | 0));
  function fromGTP(s, N) {
    s = String(s).trim().toUpperCase();
    if (s === "PASS") return -1; if (s === "RESIGN") return -2;
    const x = GTP_COLS.indexOf(s[0]), y = N - parseInt(s.slice(1), 10);
    return x < 0 || isNaN(y) || y < 0 || y >= N ? null : y * N + x;
  }
  const toSGFc = (i, N) => i < 0 ? "" : String.fromCharCode(97 + i % N) + String.fromCharCode(97 + ((i / N) | 0));
  const fromSGFc = (s, N) => !s || s === "tt" && N <= 19 ? -1 : (s.charCodeAt(1) - 97) * N + (s.charCodeAt(0) - 97);
  // 사람이 읽는 좌표(가로 글자 · 세로 숫자, 판 위 표시와 같게)
  const label = (i, N) => i < 0 ? "쉼" : toGTP(i, N);

  // ── SGF
  const esc = s => String(s == null ? "" : s).replace(/\\/g, "\\\\").replace(/]/g, "\\]");
  Game.prototype.toSGF = function (extra) {
    const N = this.N, m = Object.assign({}, this.meta, extra || {});
    const d = new Date(), dt = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
    let re = "";
    if (this.over) re = (this.over.winner === 1 ? "B+" : "W+") + (this.over.how === "resign" ? "R" : this.over.how === "time" ? "T" : Math.abs(this.over.score.diff));
    let s = `(;GM[1]FF[4]CA[UTF-8]AP[baduk_janggi:1]SZ[${N}]KM[${this.komi}]RU[Korean]DT[${m.date || dt}]`;
    if (this.handicap >= 2) s += `HA[${this.handicap}]`;
    s += `PB[${esc(m.black || "흑")}]PW[${esc(m.white || "백")}]`;
    if (re) s += `RE[${re}]`;
    if (m.event) s += `EV[${esc(m.event)}]`;
    if (this.setup.b.length) s += "AB" + this.setup.b.map(i => `[${toSGFc(i, N)}]`).join("");
    if (this.setup.w.length) s += "AW" + this.setup.w.map(i => `[${toSGFc(i, N)}]`).join("");
    if (this.setup.b.length && this.toPlayFirst() === 2) s += "PL[W]";
    s += "\n";
    this.moves.forEach((mv, k) => { s += `;${mv.c === 1 ? "B" : "W"}[${toSGFc(mv.i, N)}]`; if (k % 10 === 9) s += "\n"; });
    return s + ")\n";
  };
  Game.prototype.toPlayFirst = function () { return this.moves.length ? this.moves[0].c : this.toPlay; };

  function parseSGF(s) {
    let i = 0;
    const ws = () => { while (i < s.length && /\s/.test(s[i])) i++; };
    function node() {
      const props = {};
      for (;;) {
        ws();
        const m = /^[A-Za-z]+/.exec(s.slice(i, i + 32)); if (!m) break;
        const k = m[0].replace(/[a-z]/g, ""); i += m[0].length; ws();
        const vals = [];
        while (s[i] === "[") { i++; let v = ""; while (i < s.length && s[i] !== "]") { if (s[i] === "\\") i++; v += s[i++]; } i++; vals.push(v); ws(); }
        (props[k] = props[k] || []).push(...vals);
      }
      return props;
    }
    function tree() {
      i++; const nodes = [], kids = [];
      while (i < s.length) {
        ws(); const ch = s[i];
        if (ch === ";") { i++; nodes.push(node()); }
        else if (ch === "(") kids.push(tree());
        else if (ch === ")") { i++; break; }
        else i++;
      }
      return { nodes, kids };
    }
    while (i < s.length && s[i] !== "(") i++;
    if (i >= s.length) throw new Error("SGF 가 아닙니다");
    const seq = []; let cur = tree();
    while (cur) { seq.push(...cur.nodes); cur = cur.kids[0]; }
    return seq;
  }

  // SGF 글 → Game(끝까지 둔 상태). 규칙이 달라 막히는 수도 받아 둔다(force).
  function fromSGF(text) {
    const seq = parseSGF(text); if (!seq.length) throw new Error("빈 기보");
    const r = seq[0], N = parseInt((r.SZ || ["19"])[0], 10);
    if (!HOSHI[N]) throw new Error(N + "줄 판은 아직 못 엽니다(9 · 13 · 19줄만)");
    const ab = [], aw = [];
    seq.forEach((p, k) => { if (k === 0 || !p.B && !p.W) { (p.AB || []).forEach(v => ab.push(fromSGFc(v, N))); (p.AW || []).forEach(v => aw.push(fromSGFc(v, N))); } });
    const firstMove = seq.find(p => p.B || p.W);
    const ha = parseInt((r.HA || ["0"])[0], 10) || 0;
    const km = r.KM ? parseFloat(r.KM[0]) : (ha >= 2 ? 0.5 : 6.5);
    const toPlay = r.PL ? (r.PL[0].toUpperCase() === "W" ? 2 : 1) : firstMove ? (firstMove.W ? 2 : 1) : (ab.length && !aw.length ? 2 : 1);
    const g = new Game({ size: N, handicap: ha, komi: isNaN(km) ? 6.5 : km, setup: { b: ab, w: aw }, toPlay,
      meta: { black: r.PB && r.PB[0], white: r.PW && r.PW[0], date: r.DT && r.DT[0], result: r.RE && r.RE[0], event: r.EV && r.EV[0] } });
    seq.forEach(p => {
      const c = p.B ? 1 : p.W ? 2 : 0; if (!c) return;
      g.toPlay = c;
      const v = (p.B || p.W)[0], i = fromSGFc(v, N);
      if (i < 0) g.pass(); else if (g.play(i).err) g.play(i, true);
    });
    return g;
  }

  const api = { Game, handicapPoints, hoshi, toGTP, fromGTP, toSGFc, fromSGFc, label, parseSGF, fromSGF, HOSHI };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.Goban = api;
})(typeof window !== "undefined" ? window : globalThis);

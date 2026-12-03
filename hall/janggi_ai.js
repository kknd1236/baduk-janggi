/* 장기 대국 규칙(판 전체) + 브라우저 안 탐색 AI(알파베타).
   말 움직임은 janggi_moves.js 의 moves() 하나만 쓴다(맛보기 · 박보와 같은 규칙).
   판: 길이 90 배열, 칸 = y*9 + x (x 0~8, y 0~9, 아래 y 9 가 초).  수: from*100 + to, 한 수 쉼 = -1.
   빅장 방식(bik): "score"(점수로 가리기) · "draw"(비김) · "off"(궁끼리 마주 보는 수 금지).
   빅장이 생긴 뒤 상대가 풀지 않고(쉬기 포함) 그대로 두면 판이 끝난다. 둘이 합쳐 200수를 두면 점수로 끝.
   되풀이 금지: 같은 판이 세 번째로 나오게 하는 수는 둘 수 없다(allowedMoves).
   웹 워커로 띄우면(new Worker("janggi_ai.js")) { state, level, history } 를 받아 { move, score, depth, nodes } 로 답한다. */
(function (root) {
  "use strict";
  const inWorker = typeof importScripts === "function" && typeof window === "undefined";
  if (inWorker && !root.JanggiMoves) importScripts("janggi_moves.js");
  const JM = root.JanggiMoves || (typeof require === "function" ? require("./janggi_moves.js") : null);

  const PTS = { R: 13, C: 7, H: 5, E: 3, A: 3, P: 2, K: 0 };
  const VAL = { R: 1300, C: 700, H: 500, E: 300, A: 300, P: 200, K: 0 };
  const DEOM = 1.5, LIMIT = 200; // 한(나중에 두는 쪽)이 받는 덤
  const other = s => (s === "cho" ? "han" : "cho");
  const PC = {}; ["cho", "han"].forEach(s => "RCHEAKP".split("").forEach(t => { PC[s + t] = Object.freeze({ t, side: s }); }));
  // 상차림: 자기 쪽에서 보아 왼쪽부터(바깥 마/상 → 안쪽)
  const SETUPS = { "마상마상": "HEHE", "상마상마": "EHEH", "마상상마": "HEEH", "상마마상": "EHHE" };

  function initial(choSet, hanSet) {
    const B = new Array(90).fill(null), put = (x, y, s, t) => { B[y * 9 + x] = PC[s + t]; };
    const back = (s, y, code, mirror) => {
      put(0, y, s, "R"); put(8, y, s, "R"); put(3, y, s, "A"); put(5, y, s, "A");
      [1, 2, 6, 7].forEach((x, i) => put(mirror ? 8 - x : x, y, s, code[i]));
    };
    back("cho", 9, SETUPS[choSet] || "HEHE", false);
    back("han", 0, SETUPS[hanSet] || "HEHE", true); // 한은 위에 앉아 아래를 보므로 왼쪽이 x 8 쪽
    put(4, 8, "cho", "K"); put(4, 1, "han", "K");
    put(1, 7, "cho", "C"); put(7, 7, "cho", "C"); put(1, 2, "han", "C"); put(7, 2, "han", "C");
    for (let x = 0; x < 9; x += 2) { put(x, 6, "cho", "P"); put(x, 3, "han", "P"); }
    return B;
  }
  const newState = (choSet, hanSet) => ({ B: initial(choSet, hanSet), side: "cho", bik: false, passes: 0, ply: 0 });
  const clone = st => ({ B: st.B.slice(), side: st.side, bik: st.bik, passes: st.passes, ply: st.ply });

  function kingSq(B, side) { for (let i = 0; i < 90; i++) { const p = B[i]; if (p && p.t === "K" && p.side === side) return i; } return -1; }
  function gen(B, side) {
    const occ = (x, y) => B[y * 9 + x], out = [];
    for (let i = 0; i < 90; i++) {
      const p = B[i]; if (!p || p.side !== side) continue;
      const x = i % 9, y = (i / 9) | 0;
      for (const [a, b] of JM.moves(p.t, x, y, occ, side)) out.push(i * 100 + b * 9 + a);
    }
    return out;
  }
  function attacked(B, sq, by) { const ms = gen(B, by); for (const m of ms) if (m % 100 === sq) return true; return false; }
  function inCheck(B, side) { const k = kingSq(B, side); return k < 0 || attacked(B, k, other(side)); }
  // 빅장: 두 궁이 같은 세로줄에서 사이에 아무것도 없이 마주 봄
  function facing(B) {
    const a = kingSq(B, "han"), b = kingSq(B, "cho");
    if (a < 0 || b < 0 || a % 9 !== b % 9) return false;
    for (let i = a + 9; i < b; i += 9) if (B[i]) return false;
    return true;
  }
  function points(B) {
    const s = { cho: 0, han: DEOM };
    for (const p of B) if (p) s[p.side] += PTS[p.t];
    return s;
  }
  const pointsWinner = B => { const s = points(B); return s.cho > s.han ? "cho" : "han"; };

  // 한 수 두기(판정까지). 결과: { st, cap, end: null | { winner: side|null, why } }
  function play(st, m, bikMode) {
    const n = clone(st), B = n.B, me = st.side;
    let cap = null;
    if (m === -1) n.passes++;
    else { const f = (m / 100) | 0, t = m % 100; cap = B[t]; B[t] = B[f]; B[f] = null; n.passes = 0; }
    n.side = other(me); n.ply++;
    let end = null;
    const f = facing(B);
    if (cap && cap.t === "K") end = { winner: me, why: "궁을 잡음" };
    else if (bikMode !== "off" && f && st.bik) end = bikMode === "draw" ? { winner: null, why: "빅장(비김)" } : { winner: pointsWinner(B), why: "빅장 — 점수로 가림" };
    else if (n.ply >= LIMIT) end = { winner: pointsWinner(B), why: LIMIT + "수 — 점수로 가림" };
    n.bik = bikMode !== "off" && f;
    if (!end && !legalMoves(n, bikMode).length) end = { winner: me, why: "외통" };
    return { st: n, cap, end };
  }
  // 합법 수: 내 궁이 잡히게 되는 수는 안 됨. 빅장 금지면 궁끼리 마주 보게 하는 수도 안 됨. 장군이 아니면 한 수 쉼도 됨.
  function legalMoves(st, bikMode) {
    const B = st.B, side = st.side, out = [];
    for (const m of gen(B, side)) {
      const f = (m / 100) | 0, t = m % 100, cap = B[t];
      B[t] = B[f]; B[f] = null;
      const bad = inCheck(B, side) || (bikMode === "off" && facing(B));
      B[f] = B[t]; B[t] = cap;
      if (!bad) out.push(m);
    }
    if (out.length && !inCheck(B, side)) out.push(-1);
    return out;
  }

  // ── 되풀이 금지: 같은 판(말 자리 + 차례)이 세 번째로 나오게 하는 수는 둘 수 없다(한 수 쉼도 같음).
  //    keys = 지금까지 나온 판들의 key(지금 판 포함). 그런 수를 빼면 둘 수가 하나도 없을 때만 그대로 둔다.
  const REPEAT = 3;
  function keyAfter(st, m) {
    const B = st.B.slice();
    if (m !== -1) { const f = (m / 100) | 0, t = m % 100; B[t] = B[f]; B[f] = null; }
    return key({ B, side: other(st.side) });
  }
  function countKeys(keys) { const c = {}; (keys || []).forEach(k => { c[k] = (c[k] || 0) + 1; }); return c; }
  function repeatBanned(st, bikMode, keys) {
    const c = countKeys(keys), out = [];
    if (!keys || !keys.length) return out;
    for (const m of legalMoves(st, bikMode)) if ((c[keyAfter(st, m)] || 0) >= REPEAT - 1) out.push(m);
    return out;
  }
  function allowedMoves(st, bikMode, keys) {
    const legal = legalMoves(st, bikMode), ban = repeatBanned(st, bikMode, keys);
    if (!ban.length) return legal;
    const ok = legal.filter(m => !ban.includes(m));
    return ok.length ? ok : legal;
  }

  // ── 평가(차례인 쪽에서 본 값, 100 = 1점)
  function evaluate(B, side) {
    let s = 0;
    for (let i = 0; i < 90; i++) {
      const p = B[i]; if (!p) continue;
      const y = (i / 9) | 0, x = i % 9, fwd = p.side === "cho" ? 6 - y : y - 3; // 졸이 강을 넘은 줄 수
      let v = VAL[p.t];
      if (p.t === "P") v += fwd > 0 ? Math.min(fwd, 4) * 14 + (x >= 3 && x <= 5 ? 10 : 0) : 0;
      else if (p.t === "H" || p.t === "E") { if (y === 0 || y === 9) v -= 18; if (x >= 2 && x <= 6) v += 6; }
      else if (p.t === "C") { if (y === 0 || y === 9) v -= 10; }
      else if (p.t === "R") { if (fwd >= 2) v += 12; }
      s += p.side === side ? v : -v;
    }
    return s;
  }

  // ── 탐색
  const WIN = 30000, PWIN = 20000;
  function Searcher(bikMode, deadline) {
    this.bik = bikMode; this.deadline = deadline || Infinity; this.nodes = 0; this.stop = false;
    this.killers = [];
  }
  Searcher.prototype.order = function (B, ms, ply, first) {
    const k = this.killers[ply];
    const sc = ms.map(m => {
      if (m === first) return 1e9;
      const v = B[m % 100];
      if (v) return 1e6 + VAL[v.t] * 10 + (v.t === "K" ? 1e7 : 0) - VAL[B[(m / 100) | 0].t] / 100;
      return m === k ? 5e5 : 0;
    });
    const idx = ms.map((_, i) => i).sort((a, b) => sc[b] - sc[a]);
    return idx.map(i => ms[i]);
  };
  Searcher.prototype.endScore = function (B, me, ply) { // 빅장 · 둘 다 쉼으로 끝날 때(me 에서 본 값)
    if (this.bik === "draw") return 0;
    return pointsWinner(B) === me ? PWIN - ply : -PWIN + ply;
  };
  Searcher.prototype.qs = function (st, alpha, beta, ply, qd) {
    this.nodes++;
    const B = st.B, side = st.side;
    let stand = evaluate(B, side);
    if (stand >= beta) return stand;
    if (stand > alpha) alpha = stand;
    if (qd <= 0) return stand;
    const caps = this.order(B, gen(B, side).filter(m => B[m % 100]), ply);
    for (const m of caps) {
      const f = (m / 100) | 0, t = m % 100, cap = B[t];
      if (cap.t === "K") return WIN - ply;
      B[t] = B[f]; B[f] = null;
      if (this.bik === "off" && facing(B)) { B[f] = B[t]; B[t] = cap; continue; }
      st.side = other(side);
      const v = -this.qs(st, -beta, -alpha, ply + 1, qd - 1);
      st.side = side; B[f] = B[t]; B[t] = cap;
      if (v >= beta) return v;
      if (v > alpha) alpha = v;
    }
    return alpha;
  };
  Searcher.prototype.search = function (st, depth, alpha, beta, ply, useQ) {
    if ((++this.nodes & 1023) === 0 && Date.now() > this.deadline) this.stop = true;
    if (this.stop) return 0;
    const B = st.B, side = st.side;
    if (depth <= 0) return useQ ? this.qs(st, alpha, beta, ply, 6) : evaluate(B, side);
    const ms = this.order(B, gen(B, side), ply);
    for (const m of ms) if (B[m % 100] && B[m % 100].t === "K") return WIN - ply;
    ms.push(-1);
    let best = -WIN * 2, any = false;
    const sb = st.bik, sp = st.passes;
    for (const m of ms) {
      let v;
      if (m === -1) {
        if (sb && this.bik !== "off") v = this.endScore(B, side, ply); // 빅장을 받음
        else { st.side = other(side); st.passes = 1; st.bik = false; v = -this.search(st, depth - 1, -beta, -alpha, ply + 1, useQ); st.side = side; st.passes = sp; st.bik = sb; v -= 5; }
      } else {
        const f = (m / 100) | 0, t = m % 100, cap = B[t];
        B[t] = B[f]; B[f] = null;
        const fc = facing(B);
        if (fc && this.bik === "off") { B[f] = B[t]; B[t] = cap; continue; }
        if (fc && sb) v = this.endScore(B, side, ply);
        else { st.side = other(side); st.passes = 0; st.bik = fc; v = -this.search(st, depth - 1, -beta, -alpha, ply + 1, useQ); st.side = side; st.passes = sp; st.bik = sb; }
        B[f] = B[t]; B[t] = cap;
      }
      if (this.stop) return 0;
      any = true;
      if (v > best) best = v;
      if (v > alpha) { alpha = v; }
      if (alpha >= beta) { if (m !== -1 && !B[m % 100]) this.killers[ply] = m; break; }
    }
    return any ? best : -WIN + ply;
  };

  /* 세기(초보가 배울 수 있게 다섯 단계). 약한 단계도 아무 수나 두지 않는다(12-02 「헛수 없애기」):
     모든 수를 자기 깊이로 읽고(잡고 잡히기 끝까지 = qs 는 모든 단계), 그 가운데 좋은 쪽 top 개 안에서,
     가장 좋은 수보다 cap 이하(100 = 졸 반 개 값)로만 덜 좋은 수를 고른다 — 「그 급수 사람이 둘 법한 덜 좋은 수」.
     temp: 덜 좋은 수를 고를 확률이 줄어드는 폭(작을수록 가장 좋은 수를 자주 둠). 공짜로 말 내주기 · 잡을 큰 말 두고 딴 수는 cap 에 걸려 안 나옴.
     약함은 「얕게 읽기(depth)」 + 「비슷한 수 가운데 덜 좋은 쪽」에서 나온다. */
  const LEVELS = {
    // rank = 추정 급수(사람과 두어 잰 값이 아님) — 단계끼리 · Fairy-Stockfish 와 8판씩 둔 사다리(작업내역 12-02 「장기 세기 사다리」 · 「장기 AI 헛수 없애기」)에서 미루어 정함. 12-03 16판 사다리: 2단계 대 1단계 15-1 · 3단계 대 2단계 16-0 · 4단계 대 3단계 16-0 · FSF 약하게 대 4단계 10-6 → 4단계 4급→5급. 12-03 밤: 3 · 4 사이가 넓어(16-0) 새 4단계(이웃 아저씨)를 끼우고 옛 4단계는 5단계로 — 새 4 대 3 14-2 · 5 대 새 4 15-1 → 7급(0.3초 시간 읽기 후보는 3 에 16-0 · 5 와 3-3 이라 버림)
    1: { name: "새싹", rank: "14급", depth: 1, qs: true, top: 4, cap: 230, temp: 110, ms: 0, say: "한 수 앞만 봐요. 받아 잡히는 건 알지만 함정은 잘 놓쳐요." },
    2: { name: "동네 꼬마", rank: "11급", depth: 2, qs: true, top: 3, cap: 140, temp: 70, ms: 0, say: "공짜 말은 잘 잡지만 함정에 잘 빠져요." },
    3: { name: "동네 형", rank: "9급", depth: 3, qs: true, top: 2, cap: 50, temp: 30, ms: 0, say: "세 수 앞을 봐요. 실수가 드물어요." },
    4: { name: "이웃 아저씨", rank: "7급", depth: 4, qs: true, top: 2, cap: 30, temp: 20, ms: 0, say: "네 수 앞을 봐요. 비슷한 수 가운데 가끔 덜 좋은 쪽을 둬요." },
    5: { name: "할아버지(진심)", rank: "5급", depth: 9, qs: true, ms: 2000, say: "2초 동안 깊이 읽어요." }
  };
  // 바로 앞에 둔 내 수를 되돌리는 수(같은 말 왔다 갔다) — history 의 key 셋으로 찾는다. 없으면 null
  function undoMove(history, side) {
    const n = (history || []).length;
    if (n < 3) return null;
    const a = history[n - 3], b = history[n - 2], off = side.length; // a: 내 앞 수 전 · b: 내 앞 수 뒤
    if (a.slice(0, off) !== side) return null;
    let f = -1, t = -1;
    for (let i = 0; i < 90; i++) {
      const x = a[off + i], y = b[off + i];
      if (x === y) continue;
      if (y === ".") f = i; else t = i;
    }
    return f >= 0 && t >= 0 ? t * 100 + f : null;
  }
  const key = st => st.side + st.B.map(p => (p ? (p.side === "cho" ? p.t : p.t.toLowerCase()) : ".")).join("");

  function think(st0, level, opts) {
    opts = opts || {};
    const L = LEVELS[level] || LEVELS[2], bikMode = opts.bik || "score";
    const rnd = opts.random || Math.random;
    const legal = allowedMoves(st0, bikMode, opts.history);
    if (!legal.length) return { move: null };
    const seen = {}; (opts.history || []).forEach(k => { seen[k] = (seen[k] || 0) + 1; });
    const t0 = Date.now(), S = new Searcher(bikMode, L.ms ? t0 + L.ms : Infinity);
    const scoreMove = (m, depth, alpha, beta) => {
      const r = play(st0, m, bikMode);
      if (r.end) return r.end.winner === st0.side ? (r.end.why === "외통" || r.end.why === "궁을 잡음" ? WIN : PWIN) : r.end.winner ? -PWIN : 0;
      const st = clone(r.st);
      let v = -S.search(st, depth - 1, -beta, -alpha, 1, L.qs);
      if (m === -1) v -= 8;
      if (seen[key(r.st)] >= 1) v -= 60 * seen[key(r.st)]; // 같은 자리 되풀이 피하기
      return v;
    };
    let best = legal[0], bestV = -Infinity, depthDone = 0;
    if (!L.ms) { // 모든 수를 읽고, 좋은 쪽 몇 수 가운데 손해가 한도 안인 수만 골라 둔다
      const back = undoMove(opts.history, st0.side);
      const sc = legal.map(m => ({ m, v: scoreMove(m, L.depth, -WIN * 2, WIN * 2) }));
      sc.forEach(o => { o.c = o.v - (o.m === back ? 40 : 0); }); // 왔다 갔다는 고를 때만 조금 덜 좋게
      sc.sort((a, b) => b.c - a.c);
      const top = sc[0].c;
      let pick = sc[0];
      if (Math.abs(sc[0].v) < PWIN - 100) { // 이기는 수 · 지는 판은 흔들지 않음
        const cand = sc.slice(0, L.top || 1).filter(o => o.m !== -1 && top - o.c <= (L.cap || 0) && Math.abs(o.v) < PWIN - 100);
        if (cand.length > 1) {
          const w = cand.map(o => Math.exp(-(top - o.c) / (L.temp || 1)));
          let r = rnd() * w.reduce((a, b) => a + b, 0), i = 0;
          while (i < cand.length - 1 && (r -= w[i]) > 0) i++;
          pick = cand[i];
        }
      }
      return { move: pick.m, score: pick.v, best: sc[0].m, bestScore: sc[0].v, depth: L.depth, nodes: S.nodes, ms: Date.now() - t0 };
    }
    let order = S.order(st0.B, legal.filter(m => m !== -1), 0).concat(legal.includes(-1) ? [-1] : []);
    for (let d = 1; d <= L.depth; d++) {
      let a = -WIN * 2, b0 = null, bv = -Infinity;
      const vals = new Map();
      for (const m of order) {
        const v = scoreMove(m, d, a, WIN * 2);
        if (S.stop) break;
        vals.set(m, v);
        if (v > bv) { bv = v; b0 = m; }
        if (v > a) a = v;
      }
      if (S.stop && d > 1) break;
      if (b0 != null) { best = b0; bestV = bv; depthDone = d; }
      order = [best].concat(order.filter(m => m !== best).sort((x, y) => (vals.get(y) ?? -1e9) - (vals.get(x) ?? -1e9)));
      if (Math.abs(bestV) >= WIN - 50) break;
      if (Date.now() - t0 > L.ms * 0.45) break; // 다음 깊이는 못 끝낼 것
    }
    return { move: best, score: bestV, depth: depthDone, nodes: S.nodes, ms: Date.now() - t0 };
  }

  // 수마다 점수(둘 차례에서 본 값, 깊이 depth + 잡고 잡히기 끝까지) — 세기 재는 도구가 「헛수」를 가릴 때 씀
  function scoreAll(st0, depth, bikMode) {
    bikMode = bikMode || "score";
    const S = new Searcher(bikMode, Infinity);
    return legalMoves(st0, bikMode).map(m => {
      const r = play(st0, m, bikMode);
      if (r.end) return { m, v: r.end.winner === st0.side ? WIN : r.end.winner ? -PWIN : 0 };
      return { m, v: -S.search(clone(r.st), depth - 1, -WIN * 2, WIN * 2, 1, true) };
    }).sort((a, b) => b.v - a.v);
  }

  // ── 기보 표기: 줄(위에서 1~9, 열째 줄은 0) + 칸(왼쪽에서 1~9), 초 쪽에서 본 판. 예) 79졸78 · 한 수 쉼
  const NAME = { cho: { R: "차", C: "포", H: "마", E: "상", A: "사", K: "초", P: "졸" }, han: { R: "차", C: "포", H: "마", E: "상", A: "사", K: "한", P: "병" } };
  const sqName = i => "" + ((((i / 9) | 0) + 1) % 10) + (i % 9 + 1);
  function notation(B, m, side) {
    if (m === -1) return "한 수 쉼";
    const f = (m / 100) | 0, t = m % 100, p = B[f];
    return sqName(f) + NAME[side][p.t] + sqName(t) + (B[t] ? "×" : "");
  }
  // Fairy-Stockfish(janggi) FEN · 수 표기: 파일 a~i, 줄 1(초 쪽 맨 아래)~10
  const FSF = { R: "r", C: "c", H: "n", E: "b", A: "a", K: "k", P: "p" };
  function toFen(st) {
    const rows = [];
    for (let y = 0; y < 10; y++) {
      let r = "", e = 0;
      for (let x = 0; x < 9; x++) {
        const p = st.B[y * 9 + x];
        if (!p) { e++; continue; }
        if (e) { r += e; e = 0; }
        r += p.side === "cho" ? FSF[p.t].toUpperCase() : FSF[p.t];
      }
      rows.push(r + (e ? e : ""));
    }
    return rows.join("/") + " " + (st.side === "cho" ? "w" : "b") + " - - 0 1";
  }
  const uciSq = i => "abcdefghi"[i % 9] + (10 - ((i / 9) | 0));
  function toUci(st, m) { if (m === -1) { const k = kingSq(st.B, st.side); return uciSq(k) + uciSq(k); } return uciSq((m / 100) | 0) + uciSq(m % 100); }
  function fromUci(st, u) {
    const p = /^([a-i])(10|[1-9])([a-i])(10|[1-9])$/.exec(u || ""); if (!p) return null;
    const sq = (f, r) => (10 - +r) * 9 + "abcdefghi".indexOf(f);
    const f = sq(p[1], p[2]), t = sq(p[3], p[4]);
    return f === t ? -1 : f * 100 + t;
  }

  // ── 복기: 수마다 형세(초 %, 0~100)를 받아 「승부처」 해설을 만든다 — 기보 서고 · 대국실 「엔진 해설」이 같이 씀.
  //    둔 쪽 형세가 15점 넘게 떨어진 수(없으면 8점까지) 가운데 큰 것 4개, 서로 10수 넘게 떨어진 것. best[k] = k수째 판에서 엔진이 권한 수(표기)
  const toPct = cp => Math.round(1000 / (1 + Math.exp(-cp / 250))) / 10; // 둘 차례에서 본 점수(100 = 1점) → %
  function turningPoints(moves, wr, best, states, engine) {
    const cand = [];
    for (let k = 1; k < wr.length; k++) {
      if (wr[k] == null || wr[k - 1] == null) continue;
      const side = states[k - 1].side, drop = side === "cho" ? wr[k - 1] - wr[k] : wr[k] - wr[k - 1];
      if (drop >= 8) cand.push([drop, k]);
    }
    const big = cand.filter(([d]) => d >= 15), use = (big.length ? big : cand).sort((a, b) => b[0] - a[0]);
    const pick = [], notes = {};
    use.forEach(([d, k]) => { if (pick.length < 4 && pick.every(([, j]) => Math.abs(j - k) > 10)) pick.push([d, k]); });
    pick.forEach(([d, k]) => {
      const s0 = states[k - 1], side = s0.side, me = side === "cho" ? [wr[k - 1], wr[k]] : [100 - wr[k - 1], 100 - wr[k]];
      const name = side === "cho" ? "초" : "한", played = notation(s0.B, moves[k - 1], side);
      notes[k] = `${name} ${k}수 ${played} — 승부처. ${engine || "엔진"}로 보면 이 수 뒤 ${name}의 형세가 ${Math.round(me[0])}% → ${Math.round(me[1])}%로 떨어졌어요.` +
        (best && best[k - 1] && best[k - 1] !== played ? ` 엔진은 ${best[k - 1]} 를 더 낫게 봤어요.` : "") + " 상대가 이 틈을 어떻게 파고드는지 이어서 보세요.";
    });
    return notes;
  }

  const api = { PTS, DEOM, LIMIT, REPEAT, SETUPS, LEVELS, other, newState, clone, initial, gen, legalMoves, allowedMoves, repeatBanned, keyAfter, inCheck, facing, points, pointsWinner, play, evaluate, think, scoreAll, undoMove, notation, sqName, key, kingSq, toFen, toUci, fromUci, toPct, turningPoints };
  if (inWorker) {
    root.onmessage = e => {
      const d = e.data, st = { B: d.state.B.map(p => (p ? PC[p.side + p.t] : null)), side: d.state.side, bik: d.state.bik, passes: d.state.passes, ply: d.state.ply };
      root.postMessage(Object.assign({ id: d.id }, think(st, d.level, { bik: d.bik, history: d.history })));
    };
  }
  if (typeof module === "object" && module.exports) module.exports = api; else root.JanggiAI = api;
})(typeof window !== "undefined" ? window : globalThis);

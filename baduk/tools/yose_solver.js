/* 끝내기 풀이기 — 작은 판(네 변이 모두 실제 판 끝)의 마무리 국면을 집 계산까지 끝까지 읽는다(minimax).
   node 전용(만들기 도구가 쓴다). 화면(docs/hall/yose.js)은 미리 읽어 둔 나무만 쓴다.

   그림(rows): X 흑 · O 백
     .  : 다툼 자리의 빈 점(두 쪽 다 둘 수 있다)
     ,  : 이미 정해진 집(아무도 두지 않는다). 이웃한 돌 색 하나로만 둘러싸여야 하고, 그 색의 집으로 센다.
          정해진 집은 그 임자 돌에게만 활로다(상대 돌에게는 막힌 점) — 둘러싼 집 안으로 뛰어드는 삶은 읽지 않는다(끝내기 모형).
   셈: 일본 · 한국식 집 계산 — 정해진 집 + 다툼 자리 가운데 한 색(돌 · 정해진 집)으로만 둘러싸인 빈 점 + 따낸 돌.
       두 번 쉬어 끝났을 때 「임자가 먼저 두어도 따내지는 돌(활로 둘 이하)」은 죽은 돌로 들어내 상대의 따낸 돌로 센다
       (실전처럼 죽은 돌을 일부러 따내느라 제 집을 메우지 않아도 되게). 값은 늘 「흑 − 백」.
   읽기: 두 번 이어 쉬면 끝. 단순 패 금지(쉬면 풀림). 국면 열쇠에 「지금까지 따낸 돌 수」를 넣어 같은 국면으로 돌아가는 고리가 없다
     (돌은 따낼 때만 판에서 사라지므로). 따낸 돌이 CAP(기본 10, opts.cap) 개를 넘으면 거기서 끝으로 셈하고 loops 를 늘린다 —
     만들기 도구는 그런 문제를 한도 16 으로 다시 읽어 답이 같을 때만 싣는다(사활의 깊이 40 · 60 검산과 같은 뜻). */
"use strict";

function nbs(W, H) {
  const NB = [];
  for (let i = 0; i < W * H; i++) {
    const x = i % W, y = (i / W) | 0, r = [];
    if (x > 0) r.push(i - 1); if (x < W - 1) r.push(i + 1);
    if (y > 0) r.push(i - W); if (y < H - 1) r.push(i + W);
    NB.push(r);
  }
  return NB;
}

// rows → 판 · 정해진 집 임자(fixed: -1 다툼 자리 · 1 흑 집 · 2 백 집). opts.widen = n 이면 다툼 자리를 n 칸 넓힌다(검산용)
function parse(rows, opts) {
  const H = rows.length, W = rows[0].length, b = new Int8Array(W * H), fixed = new Int8Array(W * H).fill(-1);
  rows.forEach((row, y) => [...row].forEach((ch, x) => {
    const i = y * W + x;
    b[i] = ch === "X" ? 1 : ch === "O" ? 2 : 0;
    if (ch === ",") fixed[i] = 0;
  }));
  const NB = nbs(W, H);
  const seen = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) {
    if (fixed[i] !== 0 || seen[i]) continue;
    const st = [i], grp = [i]; seen[i] = 1; let mask = 0;
    while (st.length) {
      const p = st.pop();
      for (const j of NB[p]) {
        if (b[j]) mask |= b[j];
        else if (fixed[j] === 0 && !seen[j]) { seen[j] = 1; st.push(j); grp.push(j); }
      }
    }
    if (mask !== 1 && mask !== 2) throw new Error("정해진 집(,)이 한 색으로만 둘러싸이지 않았다: " + (i % W) + "," + ((i / W) | 0));
    grp.forEach(p => { fixed[p] = mask; });
  }
  let widen = (opts && opts.widen) || 0;
  while (widen-- > 0) {
    const open = [];
    for (let i = 0; i < W * H; i++) if (fixed[i] > 0 && NB[i].some(j => b[j] === 0 && fixed[j] < 0)) open.push(i);
    open.forEach(i => { fixed[i] = -1; });
  }
  return { W, H, board: b, fixed };
}

function Game(P) {
  const { W, H, fixed } = P, NB = nbs(W, H);
  const spots = []; for (let i = 0; i < W * H; i++) if (fixed[i] < 0) spots.push(i); // 정해진 집이 아닌 모든 점(돌 자리 포함)
  // 돌 무리 · 활로(배열). 표시 배열에 세대 번호를 써서 Set 없이 빠르게
  const markS = new Uint32Array(W * H), markL = new Uint32Array(W * H); let gen = 0;
  function groupOf(b, i) {
    const c = b[i], stones = [i], libs = []; gen++;
    markS[i] = gen;
    for (let k = 0; k < stones.length; k++) for (const j of NB[stones[k]]) {
      const v = b[j];
      if (v === 0) { if ((fixed[j] < 0 || fixed[j] === c) && markL[j] !== gen) { markL[j] = gen; libs.push(j); } }
      else if (v === c && markS[j] !== gen) { markS[j] = gen; stones.push(j); }
    }
    return { stones, libs };
  }
  // 활로가 없는 무리면 돌 목록(찾는 차례는 groupOf 와 같음), 활로가 하나라도 있으면 null — 활로를 보면 바로 멈춘다
  const gstk = new Int16Array(W * H);
  function deadStones(b, i) {
    const c = b[i]; gen++; markS[i] = gen; gstk[0] = i; let n = 1;
    for (let k = 0; k < n; k++) {
      const a = NB[gstk[k]];
      for (let t = 0; t < a.length; t++) {
        const j = a[t], v = b[j];
        if (v === 0) { if (fixed[j] < 0 || fixed[j] === c) return null; }
        else if (v === c && markS[j] !== gen) { markS[j] = gen; gstk[n++] = j; }
      }
    }
    return Array.from(gstk.subarray(0, n));
  }
  // 활로 수(lim 까지만 셈)
  function libsUpTo(b, i, lim) {
    const c = b[i]; gen++; markS[i] = gen; gstk[0] = i; let n = 1, libs = 0;
    for (let k = 0; k < n; k++) {
      const a = NB[gstk[k]];
      for (let t = 0; t < a.length; t++) {
        const j = a[t], v = b[j];
        if (v === 0) { if ((fixed[j] < 0 || fixed[j] === c) && markL[j] !== gen) { markL[j] = gen; if (++libs >= lim) return libs; } }
        else if (v === c && markS[j] !== gen) { markS[j] = gen; gstk[n++] = j; }
      }
    }
    return libs;
  }
  // 둔다 → { board, ko, caps(따낸 수) } · 둘 수 없으면 null (뜻은 groupOf 로 쓰던 때와 같음)
  function play(b, i, c, ko) {
    if (b[i] !== 0 || fixed[i] >= 0 || i === ko) return null;
    const nb = b.slice(); nb[i] = c;
    let caps = 0, last = -1;
    const a = NB[i];
    for (let t = 0; t < a.length; t++) if (nb[a[t]] === 3 - c) {
      const st = deadStones(nb, a[t]);
      if (st) { for (const s of st) nb[s] = 0; caps += st.length; last = st[0]; }
    }
    let single = true, libs = 0;
    for (let t = 0; t < a.length; t++) { const j = a[t], v = nb[j]; if (v === c) single = false; else if (v === 0 && (fixed[j] < 0 || fixed[j] === c)) libs++; }
    if (single) { if (!libs) return null; return { board: nb, ko: caps === 1 && libs === 1 ? last : -1, caps }; }
    if (deadStones(nb, i)) return null;
    return { board: nb, ko: -1, caps };
  }
  /* 잡히나: 돌 g(임자 c)를 상대가 따낼 수 있나 — 차례 t 부터, 활로 · 단수된 이웃 돌 자리만 읽는다(깊이 d).
     활로가 셋 이상이면 산 것으로 본다. */
  function capturable(b, s, t, d) {
    const c = b[s]; if (!c) return true;
    const g = groupOf(b, s);
    if (g.libs.length >= 3) return false;
    if (d <= 0) return false;
    const cand = new Set(g.libs);
    const seenG = new Set(), gst = g.stones.slice();
    for (const st of gst) for (const j of NB[st]) if (b[j] === 3 - c && !seenG.has(j)) {
      const og = groupOf(b, j); og.stones.forEach(x => seenG.add(x));
      if (og.libs.length <= 2) og.libs.forEach(l => cand.add(l));
    }
    if (t !== c) { // 잡는 쪽: 한 수라도 따내면
      for (const i of cand) { const r = play(b, i, t, -1); if (r && capturable(r.board, s, c, d - 1)) return true; }
      return false;
    }
    // 지키는 쪽: 모든 수(와 쉼)에 대해 따내지면
    if (!capturable(b, s, 3 - c, d - 1)) return false;
    for (const i of cand) { const r = play(b, i, c, -1); if (r && !capturable(r.board, s, 3 - c, d - 1)) return false; }
    return true;
  }
  // 끝난 판의 죽은 돌 들어내기 → { board, capB(흑이 얻은 죽은 백 돌), capW }
  function removeDead(b) {
    let nb = b, capB = 0, capW = 0;
    const seen = new Uint8Array(W * H);
    for (let i = 0; i < W * H; i++) {
      if (!b[i] || seen[i]) continue;
      const g = groupOf(b, i); g.stones.forEach(x => { seen[x] = 1; });
      if (g.libs.length > 2) continue;
      if (capturable(b, i, b[i], 6)) {
        if (nb === b) nb = b.slice();
        g.stones.forEach(x => { nb[x] = 0; });
        if (b[i] === 2) capB += g.stones.length; else capW += g.stones.length;
      }
    }
    return { board: nb, capB, capW };
  }
  // 끝난 판의 집 { b, w } (따낸 돌은 따로) · 임자 없는 빈 점 묶음(공배)의 크기들
  function territory(b) {
    let tb = 0, tw = 0; const dame = [];
    const seen = new Uint8Array(W * H);
    for (let i = 0; i < W * H; i++) {
      if (b[i]) continue;
      if (fixed[i] > 0) { if (fixed[i] === 1) tb++; else tw++; continue; }
      if (seen[i]) continue;
      const st = [i]; seen[i] = 1; let mask = 0, n = 0;
      while (st.length) {
        const p = st.pop(); n++;
        for (const j of NB[p]) {
          if (b[j]) mask |= b[j];
          else if (fixed[j] > 0) mask |= fixed[j];
          else if (!seen[j]) { seen[j] = 1; st.push(j); }
        }
      }
      if (mask === 1) tb += n; else if (mask === 2) tw += n; else dame.push(n);
    }
    return { b: tb, w: tw, dame };
  }
  // 끝난 판 셈: 죽은 돌을 들어내고 집 + 들어낸 돌 → { b, w, dead }
  function finalScore(b) {
    const D = removeDead(b), T = territory(D.board);
    return { b: T.b + D.capB, w: T.w + D.capW, dame: T.dame, deadB: D.capB, deadW: D.capW, board: D.board };
  }
  /* 읽을 만한 수(끝내기 모형): 다툼 자리의 빈 점 묶음이 한 색(돌 · 정해진 집)으로만 둘러싸였으면 이미 그 색의 집 —
       · 임자는 단수 걸린 제 돌을 살리거나, 활로 둘 이하인 제 돌을 다른 제 돌과 이을 때만 둔다(약점 지키기),
       · 상대는 따내거나 단수를 칠 때만 들어간다(먹여치기 · 수 줄이기).
     두 색이 다 닿은 묶음에서는 어디든 둔다. */
  function candidates(b, c, ko) {
    const rid = new Int16Array(W * H).fill(-1), own = [];
    for (const s of spots) {
      if (b[s] || rid[s] >= 0) continue;
      const id = own.length, st = [s]; rid[s] = id; let mask = 0;
      while (st.length) {
        const p = st.pop();
        for (const j of NB[p]) {
          if (b[j]) mask |= b[j];
          else if (fixed[j] > 0) mask |= fixed[j];
          else if (rid[j] < 0) { rid[j] = id; st.push(j); }
        }
      }
      own.push(mask);
    }
    const out = [];
    for (const i of spots) {
      if (b[i] || i === ko) continue;
      const m = own[rid[i]];
      if (m === 3 || m === 0) { out.push(i); continue; }
      if (m === c) {
        const gs = []; NB[i].forEach(j => { if (b[j] === c && !gs.some(g => g.stones.includes(j))) gs.push(groupOf(b, j)); });
        if (gs.some(g => g.libs.length === 1) || (gs.length >= 2 && gs.some(g => g.libs.length <= 2))) out.push(i);
      } else {
        const r = play(b, i, c, ko); if (!r) continue;
        if (r.caps || NB[i].some(j => r.board[j] === 3 - c && libsUpTo(r.board, j, 2) === 1)) out.push(i);
      }
    }
    return out;
  }
  return { W, H, NB, spots, fixed, groupOf, play, territory, removeDead, finalScore, candidates };
}

/* 해시표: 열쇠(a 32비트 · c 21비트) → lo · hi · mv(Int16). 값은 −32768 = −∞, 32767 = +∞ 로 담는다. */
function Table(bits) {
  let S = 1 << bits, M = S - 1, used = 0;
  let k1 = new Uint32Array(S), k2 = new Int32Array(S).fill(-1), lo = new Int16Array(S), hi = new Int16Array(S), mv = new Int16Array(S);
  function slot(a, c) { let i = a & M; while (k2[i] !== -1 && (k2[i] !== c || k1[i] !== a)) i = (i + 1) & M; return i; }
  function grow() {
    const o1 = k1, o2 = k2, ol = lo, oh = hi, om = mv; S *= 2; M = S - 1;
    k1 = new Uint32Array(S); k2 = new Int32Array(S).fill(-1); lo = new Int16Array(S); hi = new Int16Array(S); mv = new Int16Array(S);
    for (let i = 0; i < o2.length; i++) if (o2[i] !== -1) { const j = slot(o1[i], o2[i]); k1[j] = o1[i]; k2[j] = o2[i]; lo[j] = ol[i]; hi[j] = oh[i]; mv[j] = om[i]; }
  }
  return {
    get(a, c) { const i = slot(a, c); return k2[i] === -1 ? -1 : i; },
    lo: i => lo[i], hi: i => hi[i], mv: i => mv[i],
    set(a, c, l, h, m) {
      let i = slot(a, c);
      if (k2[i] === -1) { if (++used * 2 > S) { grow(); i = slot(a, c); } k1[i] = a; k2[i] = c; }
      lo[i] = l; hi[i] = h; mv[i] = m;
    },
    get size() { return used; }
  };
}
const NEG = -32768, POS = 32767;

/* Solver(G): V(b, 차례, 쉰 횟수, 패) = 지금부터 끝까지 「흑 − 백」(집 + 앞으로 따낼 돌). 흑은 크게, 백은 작게.
   opts.budget: 읽는 국면 수 한도(넘으면 오류) */
function Solver(G, opts) {
  const memo = Table(16), fin = Table(14), budget = (opts && opts.budget) || 2e6;
  let count = 0, loops = 0;
  const CAP = (opts && opts.cap) || 10;
  // 국면 열쇠: 조브리스트(두 32비트 → 53비트 수). 같은 수가 나올 확률은 무시할 만큼 작다
  let rs = 0x9E3779B9; const r32 = () => { rs ^= rs << 13; rs ^= rs >>> 17; rs ^= rs << 5; return rs >>> 0; };
  const n = G.W * G.H, Z1 = new Uint32Array(n * 3 + 64), Z2 = new Uint32Array(n * 3 + 64);
  for (let i = 0; i < Z1.length; i++) { Z1[i] = r32(); Z2[i] = r32(); }
  const SP = G.spots;
  // 수 고르는 차례(값에는 영향 없음): 자리표의 가장 좋았던 수 → 가지치기를 많이 낸 수(history) 순
  const hist = new Int32Array(n * 3);
  // 열쇠는 두 칸에 담는다: KA = h1(32비트) · KC = h2 의 아래 21비트 — 예전 「h1 × 2^21 + h2 아래 21비트」 수와 같은 뜻
  let KA = 0, KC = 0;
  const key = (b, t, p, ko, cc) => {
    let h1 = 0, h2 = 0;
    for (let k = 0; k < SP.length; k++) { const i = SP[k], v = b[i]; if (v) { h1 ^= Z1[i * 3 + v]; h2 ^= Z2[i * 3 + v]; } }
    const e = n * 3 + t * 3 + p; h1 ^= Z1[e]; h2 ^= Z2[e];
    if (ko >= 0) { h1 ^= Z1[ko * 3]; h2 ^= Z2[ko * 3]; }
    KA = (h1 ^ Math.imul(cc + 1, 0x85EBCA6B)) >>> 0; KC = h2 & 0x1FFFFF;
  };
  // 알파-베타 + 자리표(memo: 아래 · 위 한계와 가장 좋았던 수). 값은 정확히 V 와 같다.
  function ab(b, t, p, ko, alpha, beta, cc) {
    if (p >= 2 || cc > CAP) {
      if (cc > CAP) loops++;
      key(b, 0, 0, 0, 0); const fi = fin.get(KA, KC);
      if (fi >= 0) return fin.lo(fi);
      const T = G.finalScore(b), f = T.b - T.w; fin.set(KA, KC, f, f, 0);
      return f;
    }
    key(b, t, p, ko, cc);
    const ka = KA, kc = KC, ei = memo.get(ka, kc);
    // e: 이 국면에서 알던 아래 · 위 한계와 가장 좋았던 수(없으면 −∞ · +∞ · -2)
    const e = ei < 0 ? { lo: NEG, hi: POS, mv: -2 } : { lo: memo.lo(ei), hi: memo.hi(ei), mv: memo.mv(ei) };
    if (ei >= 0) {
      if (e.lo === e.hi) return e.lo;
      if (e.lo >= beta) return e.lo;
      if (e.hi <= alpha) return e.hi;
      alpha = Math.max(alpha, e.lo); beta = Math.min(beta, e.hi);
    }
    if (++count > budget) throw new Error("너무 큼");
    const a0 = alpha, b0 = beta;
    const order = G.candidates(b, t, ko), hb = t * n;
    if (order.length > 1) order.sort((x, y) => hist[hb + y] - hist[hb + x] || x - y);
    if (e.mv >= -1) { const q = order.indexOf(e.mv); if (q > 0) { order.splice(q, 1); order.unshift(e.mv); } }
    let best = t === 1 ? -Infinity : Infinity, bm = -2;
    const tryMove = i => {
      let v;
      if (i === -1) v = ab(b, 3 - t, p + 1, -1, alpha, beta, cc);
      else {
        const r = G.play(b, i, t, ko); if (!r) return false;
        const c = t === 1 ? r.caps : -r.caps;
        v = c + ab(r.board, 3 - t, 0, r.ko, alpha - c, beta - c, cc + r.caps);
      }
      if (t === 1 ? v > best : v < best) { best = v; bm = i; }
      if (t === 1) alpha = Math.max(alpha, best); else beta = Math.min(beta, best);
      if (alpha >= beta) { if (i >= 0) hist[hb + i]++; return true; }
      return false;
    };
    let cut = false;
    if (e.mv === -1) cut = tryMove(-1);
    for (const i of order) { if (cut) break; if (i !== -1) cut = tryMove(i); }
    if (!cut && e.mv !== -1) tryMove(-1);
    if (best <= a0) e.hi = Math.min(e.hi, best);
    else if (best >= b0) e.lo = Math.max(e.lo, best);
    else { e.lo = e.hi = best; }
    e.mv = bm;
    memo.set(ka, kc, e.lo, e.hi, e.mv);
    return best;
  }
  const V = (b, t, p, ko) => ab(b, t, p, ko, -Infinity, Infinity, 0);
  // 한 수 둔 값(따낸 돌 포함). 둘 수 없으면 null. i = null 은 쉼
  function after(b, t, i, ko, p) {
    if (i == null) return V(b, 3 - t, (p || 0) + 1, -1);
    const r = G.play(b, i, t, ko); if (!r) return null;
    return (t === 1 ? r.caps : -r.caps) + V(r.board, 3 - t, 0, r.ko);
  }
  // 이 차례에 가장 좋은 수들(쉼 = null 포함)
  function bestMoves(b, t, ko, p) {
    const v = V(b, t, p || 0, ko), list = [];
    if (after(b, t, null, ko, p) === v) list.push(null);
    for (const i of G.spots) { const a = after(b, t, i, ko); if (a === v) list.push(i); }
    return { v, list };
  }
  // 최선 수순을 끝(두 번 쉼)까지: 쉼보다 실제 수를(공배 메우기 포함), 같으면 앞 번호를
  function playout(b, t, ko) {
    const seq = []; let p = 0, capB = 0, capW = 0;
    while (p < 2 && seq.length < 80) {
      const { list } = bestMoves(b, t, ko, p);
      const i = list.find(x => x != null);
      if (i == null) { seq.push(null); p++; t = 3 - t; ko = -1; continue; }
      const r = G.play(b, i, t, ko);
      if (t === 1) capB += r.caps; else capW += r.caps;
      seq.push(i); b = r.board; ko = r.ko; t = 3 - t; p = 0;
    }
    const T = G.finalScore(b);
    return { seq, board: b, black: T.b + capB, white: T.w + capW, capB, capW, dame: T.dame, deadB: T.deadB, deadW: T.deadW };
  }
  return { V, after, bestMoves, playout, get count() { return count; }, get loops() { return loops; } };
}

module.exports = { parse, Game, Solver, nbs };

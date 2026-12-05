/* 증명수 사활 풀이기 (2026-12-05, 고전 패 문제용) — hall/lifedeath.js 의 Solver 와 같은 약속 · 같은 API.
   const F = require("./ld_pn.js");  F.Solver(P, 깊이, { koFree })  → { attWins, distance, userWinsAfter, settled }
   build_tsumego.js · find_classic.js 는 문제에 pn:1 이 있거나 LD_PN=1 이면 이것을 쓴다(나머지 문제는 예전 풀이기 그대로).

   읽는 법: df-pn(깊이 우선 증명수 탐색, Nagai 2002) + 1+ε 문턱(Pawlewicz · Lew 2007).
     공격 쪽 차례 = 「하나만 되면 됨」(OR), 지키는 쪽 차례 = 「모두 되어야 함」(AND).
     증명수(pn) = 공격 쪽이 잡는다는 것을 보이려면 더 풀어야 할 끝 국면 수의 어림, 반증수(dn) = 못 잡는다는 것.
     늘 가장 풀기 쉬워 보이는 쪽(pn 이 가장 작은 수 / dn 이 가장 작은 응수)을 먼저 내려간다 — 패싸움에서 길게 헤매는
     쓸데없는 수순을 깊이 우선 전수 읽기보다 훨씬 덜 읽는다.

   답의 뜻(예전 풀이기와 같음): 「깊이 MAXD 안에 공격 쪽이 지키는 돌을 모두 따내나」, 넘으면 지키는 쪽 편.
     1. 먼저 깊이 한도 없이 읽는다(끝은 따냄 · 두 번 이어 쉼 · 되풀이). 되풀이(지금 길에 같은 국면 — 돌 · 차례 · 쉰 수 · 패 자리)는
        공격 쪽 실패. 공격 쪽이 이길 수 있다면 되풀이 없이 이기는 길이 있으므로(가장 짧게 이기는 길은 같은 국면을 두 번 지나지 않음)
        뿌리의 답은 바뀌지 않는다.
     2. 한도 없이도 못 잡으면 → 깊이 MAXD 안에서도 못 잡는다(바로 실패).
        잡으면 → 찾은 증명 나무의 깊이(pd)가 MAXD 이하면 깊이 MAXD 안에 잡는 것(바로 성공).
        pd 가 MAXD 를 넘을 때만 깊이 한도를 둔 채 다시 읽는다(같은 df-pn, 남은 깊이를 같이 셈) — 그래서 답은 예전과 똑같은 뜻.
     3. 되풀이로 진 결과는 길에 따라 다를 수 있다(GHI) — 끊긴 곳이 이 국면보다 위(조상)일 때는 기억에 넣지 않고(부모의 지역 배열에만),
        이 국면 자신이나 아래뿐일 때만 넣는다(ld_fast.js 와 같은 규칙).
     기억: 고정 크기 표(96비트 조브리스트, LD_TT_BITS 기본 22 → 약 120MB, 프로세스에 하나). 넘치면 덜 읽은 것부터 덮어씀(잊으면 다시 읽을 뿐).
     표의 한 칸: 증명 깊이 pd(이 남은 깊이 이상이면 잡음) · 반증 깊이 dr(이 남은 깊이 이하면 못 잡음, ALL=어느 깊이든) · 어림 pn/dn. */
"use strict";
const path = require("path");
const LD = require(path.join(__dirname, "../../hall/lifedeath.js"));
const N = LD.N, play = LD.play;

const TT_BITS = +process.env.LD_TT_BITS || 22;
const EPS = process.env.LD_PN_EPS != null ? +process.env.LD_PN_EPS : 0.25;
const INF = 0x3fffffff;          // pn · dn 무한
const INFR = 0xfff0;             // 깊이 한도 없음(남은 깊이)
const DR_ALL = 0xfffe;           // 어느 깊이든 못 잡음
const PD_NONE = 0xffff;
const NOREP = 1e9;
const WEAK = process.env.LD_PN_WEAK === "1";   // 약한 증명수(WPNS, Ueda 2008): 합 대신 최대 + (풀리지 않은 수 - 1) — 같은 국면이 여러 길로 오는 바둑에 맞음
const SLOW = +process.env.LD_PN_SLOW || 0;   // 이 ms 넘는 뿌리 읽기를 stderr 에 적음(조사용)

let Z = null;
function zob(n) {
  let s = 0x2545F491;
  const rnd = () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return s >>> 0; };
  const z = new Uint32Array(n);
  for (let i = 0; i < n; i++) z[i] = rnd();
  return z;
}

// 같은 문제 · 깊이 · 패 조건이면 만든 풀이기를 다시 쓴다 — 최근 8개
const MEMO = new Map();
const STATS = { maxPath: 0, ghi: 0, mid: 0, bounded: 0, roots: 0, midB: 0, msU: 0, msB: 0 };
function Solver(P, maxDepth, opts) {
  const mk = [maxDepth || 40, (opts && opts.koFree) || 0, P.att, P.region.join(","), P.board.join("")].join("|");
  let sv = MEMO.get(mk);
  if (!sv) { sv = make(P, maxDepth, opts); MEMO.set(mk, sv); if (MEMO.size > 8) MEMO.delete(MEMO.keys().next().value); }
  return sv;
}
// 표는 한 프로세스에 하나 — 풀이기(문제 · 패 조건)마다 열쇠에 소금을 섞어 나눠 쓴다. 깊이 한도는 소금에 넣지 않는다
// (표의 pd · dr 은 남은 깊이와 함께 적어 두어 어느 한도에서도 맞는 값이라 깊이 40 · 60 풀이기가 같이 써도 된다)
let TT = null;
function strHash(str, seed) { let x = seed >>> 0; for (let i = 0; i < str.length; i++) { x ^= str.charCodeAt(i); x = Math.imul(x, 0x01000193) >>> 0; } x ^= x >>> 15; x = Math.imul(x, 0x2c1b3c6d) >>> 0; x ^= x >>> 12; return x >>> 0; }
function make(P, maxDepth, opts) {
  const MAXD = maxDepth || 40, KF = (opts && opts.koFree) || 0;
  const RG = Int16Array.from(P.region), RL = RG.length, DEF = P.def, ATT = P.att;
  const idx = new Int16Array(N * N).fill(-1); for (let k = 0; k < RL; k++) idx[RG[k]] = k;
  const ZN = Math.max(RL, 64);
  if (!Z || Z.n < ZN) Z = { n: ZN, z: zob((ZN * 3 + 4 + ZN + 1) * 3) };
  const z = Z.z, zTurn = ZN * 3 * 3, zPass = zTurn + 2 * 3, zKo = zPass + 2 * 3;
  const salt = [((opts && opts.koFree) || 0), P.att, P.region.join(","), P.board.join("")].join("|");
  const s0 = strHash(salt, 0x811c9dc5), s1 = strHash(salt, 0x9747b28c), s2 = strHash(salt, 0x5bd1e995);
  let h0 = 0, h1 = 0, h2 = 0;
  function hash(b, t, p, ko) {
    let a = 0, c = 0, d = 0;
    for (let k = 0; k < RL; k++) { const v = b[RG[k]]; if (v) { const o = (k * 3 + v) * 3; a ^= z[o]; c ^= z[o + 1]; d ^= z[o + 2]; } }
    let o = zTurn + (t - 1) * 3; a ^= z[o]; c ^= z[o + 1]; d ^= z[o + 2];
    o = zPass + p * 3; a ^= z[o]; c ^= z[o + 1]; d ^= z[o + 2];
    o = zKo + (ko < 0 ? 0 : idx[ko] + 1) * 3; a ^= z[o]; c ^= z[o + 1]; d ^= z[o + 2];
    h0 = (a ^ s0) >>> 0; h1 = (c ^ s1) >>> 0; h2 = (d ^ s2) >>> 0;
  }
  // 표
  const SIZE = 1 << TT_BITS, MASK = SIZE - 1;
  if (!TT) TT = { tk: new Uint32Array(SIZE * 3), tpn: new Uint32Array(SIZE), tdn: new Uint32Array(SIZE),
    tpd: new Uint16Array(SIZE).fill(PD_NONE), tdr: new Uint16Array(SIZE), tw: new Uint32Array(SIZE), tm: new Int16Array(SIZE).fill(-1) };
  const { tk, tpn, tdn, tpd, tdr, tw, tm } = TT;
  // tdr: 0 = 없음, 아니면 dr + 1 (DR_ALL → 0xffff)
  function find() {
    let s = h0 & MASK;
    for (let n = 0; n < 4; n++, s = (s + 1) & MASK) { const o = s * 3; if (tk[o] === h0 && tk[o + 1] === h1 && tk[o + 2] === h2) return s; }
    return -1;
  }
  function take() {   // 있으면 그 칸, 없으면 빈 칸이나 가장 덜 읽은 칸을 비워서
    let s = h0 & MASK, worst = -1, ww = Infinity;
    for (let n = 0; n < 4; n++, s = (s + 1) & MASK) {
      const o = s * 3;
      if (tk[o] === h0 && tk[o + 1] === h1 && tk[o + 2] === h2) return s;
      const w = (tk[o] | tk[o + 1] | tk[o + 2]) === 0 ? -1 : tw[s];
      if (w < ww) { ww = w; worst = s; }
    }
    s = worst; const o = s * 3;
    tk[o] = h0; tk[o + 1] = h1; tk[o + 2] = h2; tpn[s] = 0; tdn[s] = 0; tpd[s] = PD_NONE; tdr[s] = 0; tw[s] = 0; tm[s] = -1;
    return s;
  }
  const defLeft = b => { for (let k = 0; k < RL; k++) if (b[RG[k]] === DEF) return true; return false; };
  const NB = Array.from({ length: N * N }, (_, i) => { const x = i % N, y = (i / N) | 0, r = []; if (x > 0) r.push(i - 1); if (x < N - 1) r.push(i + 1); if (y > 0) r.push(i - N); if (y < N - 1) r.push(i + N); return r; });
  const empties = b => { let e = 0; for (let k = 0; k < RL; k++) if (b[RG[k]] === 0) e++; return e; };
  const INIT = process.env.LD_PN_INIT || "mob";

  // 국면 하나의 지금 값(뿌리 쪽에서 본 남은 깊이 r): E_pn, E_dn, E_pd(증명이면), E_dr(반증이면), E_rep(되풀이로 끊긴 길 번호)
  let E_pn = 0, E_dn = 0, E_pd = 0, E_dr = 0, E_rep = NOREP;
  const pathIx = new Map(); let pathLen = 0;
  const pkey = () => h0 * 2097152 + (h1 & 0x1fffff);   // 길 찾기용 53비트
  function evalNode(b, t, p, ko, r) {
    E_rep = NOREP;
    if (!defLeft(b)) { E_pn = 0; E_dn = INF; E_pd = 0; return; }
    if (p >= 2) { E_pn = INF; E_dn = 0; E_dr = DR_ALL; return; }
    if (r <= 0) { E_pn = INF; E_dn = 0; E_dr = 0; return; }
    hash(b, t, p, ko);
    const pi = pathIx.get(pkey());
    if (pi !== undefined) { E_pn = INF; E_dn = 0; E_dr = DR_ALL; E_rep = pi; return; }
    const s = find();
    if (s >= 0) {
      if (tpd[s] <= r) { E_pn = 0; E_dn = INF; E_pd = tpd[s]; return; }
      const dr = tdr[s] === 0 ? -1 : tdr[s] === 0xffff ? DR_ALL : tdr[s] - 1;
      if (dr >= r) { E_pn = INF; E_dn = 0; E_dr = dr; return; }
      if (tpn[s]) { E_pn = tpn[s]; E_dn = tdn[s]; return; }
    }
    if (INIT === "one") { E_pn = 1; E_dn = 1; return; }
    const e = empties(b) + 1;
    if (t === ATT) { E_pn = 1; E_dn = e; } else { E_pn = e; E_dn = 1; }
  }

  // 수 후보(둘 수 있는 수 + 쉼), 좋아 보이는 차례로
  function children(b, t, p, ko, best) {
    const out = [];
    for (let k = 0; k < RL; k++) {
      const i = RG[k]; if (b[i] !== 0) continue;
      const r = play(b, i, t, t === KF ? -1 : ko); if (!r) continue;
      let sc = 0;
      if (i === best) sc += 1e9;
      if (r.captured.length) sc += 1e6 + r.captured.length;
      for (const j of NB[i]) if (b[j] === DEF) sc += 1e3; else if (b[j] === ATT) sc += 1;
      out.push({ i, b: r.board, p: 0, ko: r.ko, sc });
    }
    out.sort((a, c) => c.sc - a.sc);
    out.push({ i: -1, b, p: p + 1, ko: -1, sc: 0 });
    return out;
  }

  // 돌려주는 값(MID)
  let R_pn = 0, R_dn = 0, R_pd = 0, R_dr = 0, R_rep = NOREP;
  let budget = Infinity;
  function mid(b, t, p, ko, r, thpn, thdn) {
    STATS.mid++;
    if (--budget < 0) throw new Error("ld_pn: 읽기 한도 넘음");
    evalNode(b, t, p, ko, r);
    if (E_pn === 0 || E_dn === 0 || E_pn >= thpn || E_dn >= thdn) { R_pn = E_pn; R_dn = E_dn; R_pd = E_pd; R_dr = E_dr; R_rep = E_rep; return; }
    hash(b, t, p, ko);
    const pk = pkey(), me = pathLen;
    let s = find();
    const best = s >= 0 ? tm[s] : -1;
    pathIx.set(pk, me); pathLen++; if (pathLen > STATS.maxPath) STATS.maxPath = pathLen;
    const ch = children(b, t, p, ko, best), n = ch.length, cr = r >= INFR ? INFR : r - 1, OR = t === ATT;
    const cpn = new Float64Array(n), cdn = new Float64Array(n), cpd = new Int32Array(n), cdr = new Int32Array(n), crep = new Float64Array(n);
    for (let k = 0; k < n; k++) {
      const c = ch[k]; evalNode(c.b, 3 - t, c.p, c.ko, cr);
      cpn[k] = E_pn; cdn[k] = E_dn; cpd[k] = E_pd; cdr[k] = E_dr; crep[k] = E_rep;
    }
    let pn = 0, dn = 0, work = STATS.mid;
    for (;;) {
      // 이 국면의 pn · dn 과 내려갈 수
      let c = -1, v1 = INF + 1, v2 = INF + 1, u = 0;
      if (OR) {
        pn = INF; dn = 0; let mx = 0; u = 0;
        for (let k = 0; k < n; k++) {
          const a = cpn[k]; dn += cdn[k]; if (cdn[k] > 0) { u++; if (cdn[k] > mx) mx = cdn[k]; }
          if (a < v1) { v2 = v1; v1 = a; c = k; } else if (a < v2) v2 = a;
        }
        if (WEAK && u) dn = mx + u - 1;
        pn = v1; if (dn >= INF) dn = INF - 1;
        if (pn > INF) pn = INF;
      } else {
        pn = 0; dn = INF; let mx = 0; u = 0;
        for (let k = 0; k < n; k++) {
          const a = cdn[k]; pn += cpn[k]; if (cpn[k] > 0) { u++; if (cpn[k] > mx) mx = cpn[k]; }
          if (a < v1) { v2 = v1; v1 = a; c = k; } else if (a < v2) v2 = a;
        }
        if (WEAK && u && mx < INF) pn = mx + u - 1;
        dn = v1; if (pn >= INF) pn = INF - 1;
        if (dn > INF) dn = INF;
        if (pn === INF - 1 && dn === 0) pn = INF;
      }
      if (OR && dn === 0) pn = INF;
      if (pn === 0 || dn === 0 || pn >= thpn || dn >= thdn) break;
      let tp, td;
      const sec = v2 > INF ? INF : v2;
      const grow = x => x >= INF ? INF : Math.max(x + 1, Math.ceil(x * (1 + EPS)));
      if (OR) { tp = Math.min(thpn, grow(sec)); td = thdn >= INF ? INF : WEAK ? thdn - (u - 1) : thdn - dn + cdn[c]; }
      else { td = Math.min(thdn, grow(sec)); tp = thpn >= INF ? INF : WEAK ? thpn - (u - 1) : thpn - pn + cpn[c]; }
      const x = ch[c];
      mid(x.b, 3 - t, x.p, x.ko, cr, tp, td);
      cpn[c] = R_pn; cdn[c] = R_dn; cpd[c] = R_pd; cdr[c] = R_dr; crep[c] = R_rep;
    }
    pathIx.delete(pk); pathLen--;
    work = STATS.mid - work + 1;
    hash(b, t, p, ko);
    R_rep = NOREP;
    if (pn === 0) {
      let pd = OR ? Infinity : 0, bm = -1;
      for (let k = 0; k < n; k++) {
        if (OR) { if (cpn[k] === 0 && cpd[k] < pd) { pd = cpd[k]; bm = ch[k].i; } }
        else if (cpd[k] > pd) { pd = cpd[k]; }
      }
      pd = Math.min(pd + 1, PD_NONE - 1);
      s = take(); if (pd < tpd[s]) tpd[s] = pd; if (OR) tm[s] = bm; tw[s] += work + (1 << 20);
      R_pn = 0; R_dn = INF; R_pd = pd;
    } else if (dn === 0) {
      let dr, rep = NOREP, bm = -1;
      if (OR) {
        dr = DR_ALL;
        for (let k = 0; k < n; k++) { if (cdr[k] < dr) dr = cdr[k]; if (crep[k] < rep) rep = crep[k]; }
      } else {
        let bestK = -1;
        for (let k = 0; k < n; k++) if (cdn[k] === 0) {
          if (bestK < 0 || crep[k] > crep[bestK] || (crep[k] === crep[bestK] && cdr[k] > cdr[bestK])) bestK = k;
        }
        dr = cdr[bestK]; rep = crep[bestK]; bm = ch[bestK].i;
      }
      if (dr !== DR_ALL) dr = dr + 1;
      if (rep >= me) {   // 되풀이가 이 국면 안에서 풀림 — 길과 상관없는 결과
        rep = NOREP;
        s = take(); const old = tdr[s] === 0 ? -1 : tdr[s] === 0xffff ? DR_ALL : tdr[s] - 1;
        if (dr > old) tdr[s] = dr === DR_ALL ? 0xffff : dr + 1;
        if (!OR) tm[s] = bm; tw[s] += work + (1 << 20);
      }
      else STATS.ghi++;
      R_pn = INF; R_dn = 0; R_dr = dr; R_rep = rep;
    } else {
      s = take(); tpn[s] = Math.max(1, pn); tdn[s] = Math.max(1, dn); tw[s] += work;
      R_pn = pn; R_dn = dn;
    }
  }
  // 뿌리 읽기: 끝까지(풀릴 때까지). 돌려줌: 잡으면 증명 깊이, 못 잡으면 -1
  function solve(b, t, p, ko, r) {
    STATS.roots++;
    pathIx.clear(); pathLen = 0;
    budget = +process.env.LD_PN_BUDGET || Infinity;
    const m0 = STATS.mid, t0 = Date.now();
    mid(b, t, p, ko, r, INF, INF);
    if (r < INFR) { STATS.midB += STATS.mid - m0; STATS.msB += Date.now() - t0; } else STATS.msU += Date.now() - t0;
    if (SLOW && Date.now() - t0 > SLOW) console.error("느린 읽기", Date.now() - t0 + "ms", "mid", STATS.mid - m0, "r", r, "차례", t, "kf", KF, "결과", R_pn === 0 ? "잡음" : "못잡음", "빈", empties(b));
    if (R_pn === 0) return R_pd;
    if (R_dn === 0) return -1;
    throw new Error("ld_pn: 풀리지 않음(pn " + R_pn + " dn " + R_dn + ")");
  }
  function attWins(b, t, ko, passes) {
    ko = ko == null ? -1 : ko; passes = passes || 0;
    const pd = solve(b, t, passes, ko, INFR);
    if (pd < 0) return false;
    if (pd <= MAXD) return true;
    STATS.bounded++;
    return solve(b, t, passes, ko, MAXD) >= 0;
  }
  // 공격 쪽이 이길 때 가장 짧게 몇 수(ply) 만에 이기나 — 예전 풀이기와 같은 값(버티는 수 고르기에 씀)
  // 깊이 d 안에 이기면 d+1 안에도 이기므로(단조) 이분 탐색 — 위 끝은 찾은 증명 깊이(한도 없이 읽은 pd, MAXD 넘으면 MAXD)
  function distance(b, t, ko) {
    ko = ko == null ? -1 : ko;
    const pd = solve(b, t, 0, ko, INFR);
    if (pd < 0) return Infinity;
    let hi;
    if (pd <= MAXD) hi = pd;
    else { if (solve(b, t, 0, ko, MAXD) < 0) return Infinity; hi = MAXD; }
    let lo = 0;   // lo: 못 이기는 깊이, hi: 이기는 깊이
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (solve(b, t, 0, ko, m) >= 0) hi = m; else lo = m; }
    return hi;
  }
  const userWinsAfter = (b, user, ko) => attWins(b, 3 - user, ko) === (user === ATT);
  return {
    attWins, distance, userWinsAfter,
    settled(b, user) {
      const opp = 3 - user;
      if (!userWinsAfter(b, user, -1)) return false;
      for (const i of P.region) {
        const r = play(b, i, opp, -1);
        if (r && !userWinsAfter(r.board, user, r.ko)) return false;
      }
      return true;
    }
  };
}
module.exports = { Solver, STATS };

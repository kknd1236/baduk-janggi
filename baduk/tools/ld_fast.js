/* 빠른 사활 풀이기 (2026-12-05, 고전 패 39문제용) — hall/lifedeath.js 의 Solver 와 같은 약속 · 같은 API.
   const F = require("./ld_fast.js");  F.Solver(P, 깊이, { koFree })  → { attWins, distance, userWinsAfter, settled }
   build_tsumego.js · find_classic.js 는 문제에 fast:1 이 있거나 LD_FAST=1 이면 이것을 쓴다(나머지 문제는 예전 풀이기 그대로).

   예전 풀이기와 다른 점(답의 뜻은 같음 — 「깊이 한도 안에 공격 쪽이 잡나」, 넘으면 지키는 쪽 편):
   1. 되풀이 끊기: 지금 읽는 길에서 같은 국면(돌 · 차례 · 쉰 수 · 패 자리)이 다시 나오면 그 길은 공격 쪽 실패로 본다.
      같은 국면에서 남은 깊이만 줄었으니, 거기서 이길 수 있었다면 처음 나왔을 때 이미 이겼다 — 뿌리의 답은 그대로.
      되풀이 때문에 진 결과는 길에 따라 다를 수 있다. 그래서 끊긴 곳이 이 국면보다 위(조상)일 때만 기억에 넣지 않는다.
      끊긴 곳이 이 국면 자신이나 그 아래뿐이면 넣는다 — 다른 길로 와도 끊김은 늘기만 하고(늘면 지키는 쪽에 유리) 실패는 그대로다.
   2. 기억: Map(1,677만 개 한도) 대신 고정 크기 표(96비트 조브리스트 열쇠, 가득 차면 덮어씀 — 잊으면 다시 읽을 뿐).
   3. 수 고르는 차례: 표에 남은 좋은 수 → 따냄 · 단수 · 지키는 돌 곁 → 나머지. 이기는 수를 일찍 찾으면 덜 읽는다.
   4. 이기는 수는 얕은 깊이부터 찾는다(반복 심화) — 짧게 이기는 길이 있으면 깊게 헤매지 않는다. */
"use strict";
const path = require("path");
const LD = require(path.join(__dirname, "../../hall/lifedeath.js"));
const N = LD.N, play = LD.play;

const TT_BITS = +process.env.LD_TT_BITS || 24;
let Z = null;
function zob(RL) {   // 자리 칸 × 3색 × 3단어, 차례 · 쉰 수 · 패 자리
  let s = 0x2545F491;
  const rnd = () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return s >>> 0; };
  const z = new Uint32Array((RL * 3 + 2 + 2 + RL + 1) * 3);
  for (let i = 0; i < z.length; i++) z[i] = rnd();
  return z;
}

// 같은 문제 · 깊이 · 패 조건이면 만든 풀이기를 다시 쓴다(기억을 버리지 않게) — 최근 8개
const MEMO = new Map();
function Solver(P, maxDepth, opts) {
  const mk = [maxDepth || 40, (opts && opts.koFree) || 0, P.att, P.region.join(","), P.board.join("")].join("|");
  let sv = MEMO.get(mk);
  if (!sv) { sv = make(P, maxDepth, opts); MEMO.set(mk, sv); if (MEMO.size > 8) MEMO.delete(MEMO.keys().next().value); }
  return sv;
}
function make(P, maxDepth, opts) {
  const MAXD = maxDepth || 40, KF = (opts && opts.koFree) || 0;
  const RG = Int16Array.from(P.region), RL = RG.length, DEF = P.def, ATT = P.att;
  const idx = new Int16Array(N * N).fill(-1); for (let k = 0; k < RL; k++) idx[RG[k]] = k;
  const z = Z && Z.RL >= RL ? Z.z : (Z = { RL, z: zob(Math.max(RL, 40)) }).z;
  const zo = { cell: 0, turn: RL * 3 * 3 + 0, pass: (RL * 3 + 2) * 3, ko: (RL * 3 + 4) * 3 };
  zo.turn = (Math.max(RL, 40) * 3) * 3; zo.pass = zo.turn + 2 * 3; zo.ko = zo.pass + 2 * 3;
  const h = new Uint32Array(3);
  function hash(b, t, p, ko) {
    let a = 0, c = 0, d = 0;
    for (let k = 0; k < RL; k++) { const v = b[RG[k]]; if (v) { const o = (k * 3 + v) * 3; a ^= z[o]; c ^= z[o + 1]; d ^= z[o + 2]; } }
    let o = zo.turn + (t - 1) * 3; a ^= z[o]; c ^= z[o + 1]; d ^= z[o + 2];
    o = zo.pass + p * 3; a ^= z[o]; c ^= z[o + 1]; d ^= z[o + 2];
    o = zo.ko + (ko < 0 ? 0 : idx[ko] + 1) * 3; a ^= z[o]; c ^= z[o + 1]; d ^= z[o + 2];
    h[0] = a; h[1] = c; h[2] = d;
  }
  // 표: 열쇠 3단어 · 이긴 깊이(255 없음) · 실패 깊이(0 없음, 그 깊이까지는 못 이김) · 진 것(끝까지 못 이김) · 좋은 수
  const SIZE = 1 << TT_BITS, MASK = SIZE - 1;
  const tk = new Uint32Array(SIZE * 3), tw = new Uint8Array(SIZE).fill(255), tf = new Uint8Array(SIZE), tl = new Uint8Array(SIZE), tm = new Int16Array(SIZE).fill(-1);
  function slot(create) {
    let s = h[0] & MASK;
    for (let n = 0; n < 4; n++, s = (s + 1) & MASK) {
      const o = s * 3;
      if (tk[o] === h[0] && tk[o + 1] === h[1] && tk[o + 2] === h[2]) return s;
      if (create && tk[o] === 0 && tk[o + 1] === 0 && tk[o + 2] === 0) { tk[o] = h[0]; tk[o + 1] = h[1]; tk[o + 2] = h[2]; return s; }
    }
    if (!create) return -1;
    s = (h[0] + (h[1] & 3)) & MASK; const o = s * 3;   // 덮어쓰기
    tk[o] = h[0]; tk[o + 1] = h[1]; tk[o + 2] = h[2]; tw[s] = 255; tf[s] = 0; tl[s] = 0; tm[s] = -1;
    return s;
  }
  const defLeft = b => { for (let k = 0; k < RL; k++) if (b[RG[k]] === DEF) return true; return false; };
  const NB = Array.from({ length: N * N }, (_, i) => { const x = i % N, y = (i / N) | 0, r = []; if (x > 0) r.push(i - 1); if (x < N - 1) r.push(i + 1); if (y > 0) r.push(i - N); if (y < N - 1) r.push(i + N); return r; });
  const hist = [new Float64Array(N * N), new Float64Array(N * N), new Float64Array(N * N)];
  // 수 후보: 둘 수 있는 수만, 좋은 차례로
  function moves(b, t, ko, best) {
    const out = [];
    for (let k = 0; k < RL; k++) {
      const i = RG[k]; if (b[i] !== 0) continue;
      const r = play(b, i, t, t === KF ? -1 : ko); if (!r) continue;
      let sc = hist[t][i];
      if (i === best) sc += 1e12;
      if (r.captured.length) sc += 1e9 + r.captured.length;
      for (const j of NB[i]) if (b[j] === DEF) sc += 1e6;
      out.push({ i, r, sc });
    }
    out.sort((a, c) => c.sc - a.sc);
    return out;
  }
  const path_ = new Map();   // 지금 읽는 길의 국면(열쇠 글) → 길에서 몇 번째
  const INF = 1e9;
  let capped = false, repLow = INF;   // repLow: 끊긴 곳 가운데 가장 위(길 번호)
  function aw(b, t, p, ko, d) {
    if (!defLeft(b)) return true;
    if (p >= 2) return false;
    if (d <= 0) { capped = true; return false; }
    hash(b, t, p, ko);
    const pk = h[0] + ":" + h[1] + ":" + h[2];
    const pi = path_.get(pk);
    if (pi !== undefined) { if (pi < repLow) repLow = pi; return false; }
    let s = slot(false);
    if (s >= 0) {
      if (tl[s]) return false;
      if (tw[s] <= d) return true;
      if (tf[s] >= d) { capped = true; return false; }
    }
    const best = s >= 0 ? tm[s] : -1;
    const outC = capped, outR = repLow; capped = false; repLow = INF;
    const me = path_.size; path_.set(pk, me);
    let res, bm = -1;
    if (t === ATT) {
      res = false;
      for (const m of moves(b, t, ko, best)) if (aw(m.r.board, 3 - t, 0, m.r.ko, d - 1)) { res = true; bm = m.i; break; }
      if (!res) res = aw(b, 3 - t, p + 1, -1, d - 1);
    } else {
      res = aw(b, 3 - t, p + 1, -1, d - 1);
      if (res) for (const m of moves(b, t, ko, best)) if (!aw(m.r.board, 3 - t, 0, m.r.ko, d - 1)) { res = false; bm = m.i; break; }
    }
    path_.delete(pk);
    if (bm >= 0) hist[t][bm] += d * d;
    hash(b, t, p, ko);
    if (res) { s = slot(true); if (tw[s] > d) tw[s] = d; if (bm >= 0) tm[s] = bm; }
    else if (repLow >= me) {
      s = slot(true);
      if (capped) { if (tf[s] < d) tf[s] = d; } else tl[s] = 1;
      if (bm >= 0) tm[s] = bm;
    }
    if (repLow >= me) repLow = INF;   // 이 국면 안에서 풀린 끊김
    capped = capped || outC; if (outR < repLow) repLow = outR;
    return res;
  }
  // 반복 심화: 얕은 깊이에서 먼저 이기는 길을 찾는다(뜻은 aw(.., MAXD) 와 같음)
  function attWins(b, t, ko, passes) {
    ko = ko == null ? -1 : ko; passes = passes || 0;
    for (let d = Math.min(8, MAXD); d < MAXD; d += 4) { capped = false; repLow = INF; if (aw(b, t, passes, ko, d)) return true; if (!capped) return false; }
    capped = false; repLow = INF;
    return aw(b, t, passes, ko, MAXD);
  }
  function distance(b, t, ko) {
    for (let d = 1; d <= MAXD; d++) { capped = false; repLow = INF; if (aw(b, t, 0, ko == null ? -1 : ko, d)) return d; }
    return Infinity;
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
module.exports = { Solver };

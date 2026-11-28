#!/usr/bin/env node
/* 끝내기 문제 찾기 — 작은 판(5×5~7×7)에 집 경계를 무작위로 긋고 경계 몇 곳을 터서 마무리 국면을 만든 뒤,
   build_yose.js 의 analyze(끝까지 읽기)로 「첫 수 정답이 1~2개, 틀린 수가 둘 이상, 주된 수순이 정해진 집에 닿지 않는」 것만 고른다.
   node docs/baduk/tools/find_yose.js [개수=200] [씨앗=1]   → 「JSON …」 줄(merge_yose.js 가 모은다)
   환경 변수: EDGE=1(경계가 옆 변과 만나는 끝을 2~4줄 통째로 틈 — 긴 수순) · BUDGET=1500000(읽는 국면 한도, WIDE=1 검산은 세 배) · MINU=2(흑 수순 최소) · SPOTS=2(튼 곳 최소 개수, 기본 1) · MAXOPEN=12(다툼 자리 빈 점 상한) · SIZE=7(판 크기 상한) */
"use strict";
const { analyze, verify } = require("./build_yose.js");
const Y = require("./yose_solver.js");

const TRIES = +process.argv[2] || 200;
let seed = +process.argv[3] || 1;
const rnd = () => { // mulberry32
  seed = (seed + 0x6D2B79F5) | 0; let t = seed;
  t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const pick = a => a[Math.floor(rnd() * a.length)];
const MAXS = +process.env.SIZE || 7, MAXOPEN = +process.env.MAXOPEN || 11, MINU = +process.env.MINU || 1;

function gen() {
  const W = 5 + Math.floor(rnd() * (MAXS - 4)), H = 5 + Math.floor(rnd() * (MAXS - 4));
  const NB = Y.nbs(W, H), own = new Int8Array(W * H);
  // 경계: 세로(또는 가로) 계단. 흑이 왼쪽(위), 백이 오른쪽(아래)
  const vert = rnd() < .5, L = vert ? H : W, A = vert ? W : H;
  let c = 2 + Math.floor(rnd() * (A - 3));
  for (let k = 0; k < L; k++) {
    if (k) c = Math.max(2, Math.min(A - 2, c + pick([-1, 0, 0, 1])));
    for (let a = 0; a < A; a++) own[vert ? k * W + a : a * W + k] = a < c ? 1 : 2;
  }
  if (rnd() < .5) for (let i = 0; i < W * H; i++) own[i] = 3 - own[i];
  // 경계 점은 돌, 나머지는 정해진 집
  const cell = Array(W * H).fill(",");
  const edge = [];
  for (let i = 0; i < W * H; i++) if (NB[i].some(j => own[j] !== own[i])) { cell[i] = own[i] === 1 ? "X" : "O"; edge.push(i); }
  // 경계 몇 곳 트기 — 판 끝(1선)을 더 자주
  const onSide = i => { const x = i % W, y = (i / W) | 0; return x === 0 || y === 0 || x === W - 1 || y === H - 1; };
  const carved = new Set(), spots = (+process.env.SPOTS || 1) + Math.floor(rnd() * 3);
  if (process.env.EDGE) {
    // 경계가 판 끝(옆 변)과 만나는 곳에서 경계 벽을 2~4줄 통째로 튼다 — 1선 젖혀잇기 · 2선 젖힘처럼 수순이 긴 끝내기
    const depth = 2 + Math.floor(rnd() * 3), far = rnd() < .5;
    edge.forEach(i => { const k = vert ? (i / W) | 0 : i % W, d = far ? L - 1 - k : k; if (d < depth) carved.add(i); });
    if (rnd() < .5) { const i = pick(edge.filter(onSide)); carved.add(i); } // 가끔 다른 곳 하나 더
  }
  for (let s = 0; s < (process.env.EDGE ? 0 : spots); s++) {
    const pool = rnd() < .6 ? edge.filter(onSide) : edge;
    if (!pool.length) continue;
    const i = pick(pool);
    carved.add(i);
    const other = NB[i].filter(j => cell[j] !== "," && own[j] !== own[i]);
    if (other.length && rnd() < .5) carved.add(pick(other));
    const same = NB[i].filter(j => cell[j] !== "," && own[j] === own[i]);
    if (same.length && rnd() < .35) carved.add(pick(same));
  }
  carved.forEach(i => { cell[i] = "."; });
  // 튼 곳 둘레의 정해진 집도 다툼 자리로(한 칸, 가끔 두 칸)
  const open = new Set(carved);
  for (let r = 0; r < (process.env.EDGE || rnd() < .6 ? 2 : 1); r++)
    [...open].forEach(i => NB[i].forEach(j => { if (cell[j] === "," && rnd() < .8) open.add(j); }));
  open.forEach(i => { if (cell[i] === ",") cell[i] = "."; });
  // 가끔 튼 자리에 한쪽 돌 하나 밀고 들어감
  if (rnd() < .3) { const i = pick([...carved]); cell[i] = rnd() < .5 ? "X" : "O"; }
  // 정해진 집 묶음이 한 색 돌로만 둘러싸이지 않으면(트다가 외톨이가 된 곳) 다툼 자리로 연다
  const seenF = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) {
    if (cell[i] !== "," || seenF[i]) continue;
    const st = [i], grp = [i]; seenF[i] = 1; let mask = 0;
    while (st.length) { const p = st.pop(); for (const j of NB[p]) { if (cell[j] === "X") mask |= 1; else if (cell[j] === "O") mask |= 2; else if (cell[j] === "," && !seenF[j]) { seenF[j] = 1; st.push(j); grp.push(j); } } }
    if (mask !== 1 && mask !== 2) grp.forEach(p => { cell[p] = "."; });
  }
  const rows = []; for (let y = 0; y < H; y++) rows.push(cell.slice(y * W, y * W + W).join(""));
  return rows;
}

function valid(rows) {
  let P; try { P = Y.parse(rows); } catch (e) { return false; }
  const G = Y.Game(P), b = P.board;
  const empties = G.spots.filter(i => !b[i]).length;
  if (empties < 3 || empties > MAXOPEN) return false;
  let tb = 0, tw = 0; P.fixed.forEach(f => { if (f === 1) tb++; if (f === 2) tw++; });
  if (tb < 2 || tw < 2) return false;
  // 모든 돌 무리는 활로 둘 이상. 두 점 넘는 무리는 제 정해진 집에 닿아 있어야(튼튼한 벽) — 끊긴 약한 돌은 사활 문제가 된다
  for (let i = 0; i < b.length; i++) if (b[i]) {
    const g = G.groupOf(b, i);
    if (g.libs.length < 2) return false;
    if (g.stones.length > 2 && !g.libs.some(l => P.fixed[l] === b[i])) return false;
  }
  return true;
}

if (require.main === module) {
const seen = new Set(); let found = 0;
for (let t = 0; t < TRIES; t++) {
  const rows = gen(), sig = rows.join("/");
  if (seen.has(sig) || !valid(rows)) continue; seen.add(sig);
  const t0 = Date.now();
  let res; try { res = analyze({ rows }, { budget: +process.env.BUDGET || 1.5e6 }); } catch (e) { continue; }
  const I = res.info;
  if (I.swing < 1 || I.firsts.length < 1 || I.firsts.length > 2 || I.wrongN < 2 || I.U < MINU) continue;
  let ok; try { ok = verify({ rows }, res, 3 * (+process.env.BUDGET || 1.5e6)); } catch (e) { continue; }
  if (!ok) continue;
  found++;
  console.log(`#${found} ${rows[0].length}×${rows.length} 출입${I.swing} 흑${I.U}수 최소손해${I.minLoss} 빈점${I.open} 고리${I.loops} ${I.bSente ? "흑선수" : ""}${I.wSente ? "백선수" : ""} ${Date.now() - t0}ms`);
  console.log("JSON " + JSON.stringify({ rows, U: I.U, swing: I.swing, minLoss: I.minLoss, open: I.open, wrongN: I.wrongN, firsts: I.firsts.length, loops: I.loops, bSente: I.bSente, wSente: I.wSente }));
}
console.log(`${TRIES}번 만들어 ${found}문제 찾음`);
}
module.exports = { gen, valid, reseed: s => { seed = s; } };

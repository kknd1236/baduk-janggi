#!/usr/bin/env node
/* 박보(장기 외통 문제) 찾기 — 말 몇 개를 무작위로 놓고, 초(아래 · 초록)가 먼저 두어 N수 안에 한 궁을 외통으로.
   박보 약속: 초의 수는 모두 「장군」, 첫 수는 하나뿐(정답 하나), N-1 수로는 안 됨.
   급: 입문 1수 · 초급 2수 · 중급 3수 · 유단 4수. 이미 있는 문제(docs/hall/bakbo_data.js)는 id 그대로 두고 모자란 만큼 덧붙인다
   (푼 기록 · 오답 서랍이 id 로 남아 있으므로 지우거나 번호를 바꾸지 않는다).

   node docs/janggi/tools/find_bakbo.js [시도=200000] [씨앗=7]        → docs/hall/bakbo_data.js 를 쓴다(DRY=1 이면 안 씀)
   목표 개수: WANT = { 1: 20, 2: 20, 3: 16, 4: 12 } */
"use strict";
const path = require("path"), fs = require("fs");
const J = require(path.join(__dirname, "../../hall/janggi_moves.js"));
const OUT = path.join(__dirname, "../../hall/bakbo_data.js");
const TRIES = +process.argv[2] || 200000;
let seed = +process.argv[3] || 7;
const rnd = () => { seed = (seed + 0x6D2B79F5) | 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const pick = a => a[Math.floor(rnd() * a.length)];
const WANT = { 1: 20, 2: 20, 3: 16, 4: 12 };
const LEVEL = { 1: "입문", 2: "초급", 3: "중급", 4: "유단" };

// ── 풀이(박보 약속: 초는 장군만). bakbo.js 의 같은 함수와 똑같이 짠다
const keyOf = pos => [...pos].map(([k, p]) => k + p.t + p.side[0]).sort().join(";");
const checks = pos => J.legal(pos, "cho").filter(([, , n]) => J.inCheck(n, "han"));
const memo = new Map();
// 초가 장군만으로 n 수 안에 외통을 만들 수 있나
function forced(pos, n) {
  const k = n + "|" + keyOf(pos);
  if (memo.has(k)) return memo.get(k);
  let ok = false;
  for (const [, , m] of checks(pos)) {
    const rs = J.legal(m, "han");
    if (!rs.length) { ok = true; break; }
    if (n > 1 && rs.every(([, , r]) => forced(r, n - 1))) { ok = true; break; }
  }
  memo.set(k, ok);
  return ok;
}
// n 수 외통의 첫 수들
function firsts(pos, n) {
  const out = [];
  for (const [f, t, m] of checks(pos)) {
    const rs = J.legal(m, "han");
    if (!rs.length ? n >= 1 : n > 1 && rs.every(([, , r]) => forced(r, n - 1))) out.push([f, t]);
  }
  return out;
}

function randomPos(hard) {
  const pos = new Map(), put = (x, y, t, side) => { const k = x + "," + y; if (pos.has(k)) return false; pos.set(k, { t, side }); return true; };
  const palTop = [], palBot = [];
  for (let x = 3; x <= 5; x++) for (let y = 0; y <= 2; y++) { palTop.push([x, y]); palBot.push([x, y + 7]); }
  put(...pick(palTop), "K", "han");
  put(...pick([[4, 8], [4, 9], [3, 9], [5, 9], [4, 7], [3, 8], [5, 8]]), "K", "cho");
  const nDef = Math.floor(rnd() * (hard ? 4 : 3));
  for (let i = 0; i < nDef; i++) put(...pick(palTop), "A", "han");
  const nExtra = hard ? Math.floor(rnd() * 3) : rnd() < .4 ? 1 : 0;
  for (let i = 0; i < nExtra; i++) put(Math.floor(rnd() * 9), Math.floor(rnd() * 5), pick(["P", "C", "R", "H", "E"]), "han");
  const nAtt = (hard ? 3 : 2) + Math.floor(rnd() * 2);
  for (let i = 0; i < nAtt; i++) {
    const t = pick(["R", "R", "C", "C", "H", "H", "P", "P", "E"]);
    let ok = false;
    for (let g = 0; g < 10 && !ok; g++) ok = put(Math.floor(rnd() * 9), Math.floor(rnd() * (t === "P" ? 4 : 8)), t, "cho");
  }
  return pos;
}

// 이미 있는 문제
let have = [];
try { const txt = fs.readFileSync(OUT, "utf8"); have = JSON.parse(txt.slice(txt.indexOf("["), txt.lastIndexOf("]") + 1)); } catch (e) { have = []; }
have.forEach(p => { p.level = p.level || LEVEL[p.moves]; });
const seen = new Set(have.map(p => keyOf(new Map(p.pieces.map(([x, y, t, s]) => [x + "," + y, { t, side: s }])))));
const count = n => have.filter(p => p.moves === n).length;
let nextId = 1 + Math.max(0, ...have.map(p => +String(p.id).replace(/\D/g, "") || 0));
const need = () => [1, 2, 3, 4].some(n => count(n) < WANT[n]);

const t0 = Date.now();
for (let i = 0; i < TRIES && need(); i++) {
  if (memo.size > 400000) memo.clear();
  const hard = count(1) >= WANT[1] && count(2) >= WANT[2] ? true : rnd() < .5;
  const pos = randomPos(hard);
  if (J.inCheck(pos, "han") || J.inCheck(pos, "cho")) continue;
  const k = keyOf(pos); if (seen.has(k)) continue; seen.add(k);
  const cs = checks(pos).length;
  if (cs < 2) continue; // 장군 수가 하나뿐이면 너무 뻔함
  for (let n = 1; n <= 4; n++) {
    if (forced(pos, n)) {
      if (count(n) >= WANT[n]) break;
      const f = firsts(pos, n);
      if (f.length !== 1) break; // 정답이 둘 이상이면 버림
      if (n >= 3 && J.legal(pos, "cho").length < 6) break;
      const id = "b" + nextId++;
      have.push({ id, moves: n, level: LEVEL[n], pieces: [...pos].map(([kk, q]) => [...kk.split(",").map(Number), q.t, q.side]), first: f[0] });
      console.log(id, LEVEL[n], n + "수", "장군 수", cs, "시도", i, ((Date.now() - t0) / 1000).toFixed(0) + "초");
      break;
    }
    if (n >= 2 && !hard) break;
  }
}
// 1 → 4수 차례로, 같은 수 안에서는 원래 순서
have.sort((a, b) => a.moves - b.moves || (+a.id.slice(1)) - (+b.id.slice(1)));
console.log("모두", have.length, [1, 2, 3, 4].map(n => LEVEL[n] + " " + count(n)).join(" · "));
if (!process.env.DRY) {
  fs.writeFileSync(OUT, "/* 만든 파일 — docs/janggi/tools/find_bakbo.js 가 씀. 급: 입문 1수 · 초급 2수 · 중급 3수 · 유단 4수(초는 모두 장군, 첫 수 하나).\n   첫 수(first)는 확인용, 화면은 규칙으로 그때그때 판정한다. */\nwindow.BAKBO = " + JSON.stringify(have) + ";\n");
  console.log("→ docs/hall/bakbo_data.js");
}

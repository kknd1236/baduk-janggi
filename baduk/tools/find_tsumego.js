#!/usr/bin/env node
/* 실전형 사활 문제 찾기 — 귀 · 변 모양을 무작위로 만들어 풀이기로 끝까지 읽고,
   「첫 수 정답이 하나뿐이고, 흑이 1~3수 만에 끝나는」 문제만 골라 보여 준다.
   node docs/baduk/tools/find_tsumego.js [개수=400] [씨앗=1]
   환경 변수: MAXF=2(첫 수 정답 둘까지) · ONLY=b(잡기만)/w(살기만) · EMAX=5(눈 자리 크기 폭) · KO=1(패 문제 찾기) · MAXMOVES=1(흑 1수 문제만) · MINMOVES=3(흑 3수 이상만) · RMAX=18(다툼 자리 칸 수 상한, 기본 15)
   정답 기준은 build_tsumego.js 와 같다(보통 문제는 상대에게 팻감을 다 줘도 이기는 수).
   고른 문제는 그림을 tsumego_src.js 에 옮겨 적고 build_tsumego.js 로 다시 만든다. */
"use strict";
const path = require("path");
const LD = require(path.join(__dirname, "../../hall/lifedeath.js"));
const { build, mainLine, classify } = require("./build_tsumego.js");
const KO = !!process.env.KO;

const TRIES = +process.argv[2] || 400;
let seed = +process.argv[3] || 1;
const rnd = () => { // mulberry32
  seed = (seed + 0x6D2B79F5) | 0; let t = seed;
  t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const pick = a => a[Math.floor(rnd() * a.length)];
const K = (x, y) => x + "," + y;

// 눈 자리 E 를 귀(또는 변)에서 키운다 → 둘레 W(지키는 돌) → 그 둘레 B(공격 돌) → 나머지는 바깥(,)
function shape(side) {
  const ox = side ? 2 + Math.floor(rnd() * 2) : 0;
  const E = new Set([K(ox + Math.floor(rnd() * 2), 0)]);
  const size = 3 + Math.floor(rnd() * (+process.env.EMAX || 4));
  while (E.size < size) {
    const [x, y] = pick([...E]).split(",").map(Number);
    const [dx, dy] = pick([[1, 0], [-1, 0], [0, 1], [0, -1]]);
    const a = x + dx, b = y + dy;
    if (a < (side ? ox : 0) || b < 0 || b > 2 || a > ox + 5) continue;
    E.add(K(a, b));
  }
  const nb4 = k => { const [x, y] = k.split(",").map(Number); return [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]].filter(([a, b]) => a >= 0 && b >= 0).map(([a, b]) => K(a, b)); };
  let W = new Set(); E.forEach(k => nb4(k).forEach(n => { if (!E.has(n)) W.add(n); }));
  // 둘레 돌 몇 개를 빈 점으로(실전처럼 듬성듬성), 가끔 하나 더 붙임
  const holes = new Set();
  [...W].forEach(k => { if (rnd() < .18) { W.delete(k); holes.add(k); } });
  if (rnd() < .5) { const k = pick([...W]); nb4(k).forEach(n => { if (!E.has(n) && !holes.has(n) && rnd() < .3) W.add(n); }); }
  const R = new Set([...E, ...W, ...holes]);
  const B = new Set(); R.forEach(k => nb4(k).forEach(n => { if (!R.has(n)) B.add(n); }));
  // 공격 쪽 안쪽 돌 하나(가끔)
  const inner = rnd() < .3 ? pick([...E]) : null;
  let w = 0, h = 0; B.forEach(k => { const [x, y] = k.split(",").map(Number); w = Math.max(w, x + 2); h = Math.max(h, y + 2); });
  return (att, def) => {
    const rows = [];
    for (let y = 0; y < h; y++) {
      let s = "";
      for (let x = 0; x < w; x++) {
        const k = K(x, y);
        s += k === inner ? att.toLowerCase() : E.has(k) || holes.has(k) ? "." : W.has(k) ? def : B.has(k) ? att : ",";
      }
      rows.push(s);
    }
    return rows;
  };
}

const seen = new Set(), found = [];
for (let t = 0; t < TRIES; t++) {
  const mk = shape(rnd() < .3);
  for (const attacker of (process.env.ONLY ? [process.env.ONLY] : ["b", "w"])) {
    const rows = attacker === "b" ? mk("X", "O") : mk("O", "X");
    const sig = attacker + rows.join("/");
    if (seen.has(sig)) continue; seen.add(sig);
    let P; try { P = LD.parse({ rows, attacker }); } catch (e) { continue; }
    const defStones = P.region.filter(i => P.board[i] === P.def).length;
    if (P.region.length > (+process.env.RMAX || 15) || defStones < 5) continue;
    const t0 = Date.now();
    let c; try { c = classify({ rows, attacker }); } catch (e) { continue; }
    if (c.wrong < 4) continue;
    if (KO ? (c.strict.length || !c.ko.length || c.ko.length > 2) : (!c.strict.length || c.strict.length > (+process.env.MAXF || 1))) continue;
    let res; try { res = build({ rows, attacker, ko: KO }); } catch (e) { continue; }
    const line = mainLine(res.tree), moves = (line.match(/흑/g) || []).length;
    if (moves < (+process.env.MINMOVES || 1) || moves > (KO ? 4 : (+process.env.MAXMOVES || 3)) || (KO && !line.includes("(패)"))) continue;
    found.push({ attacker, rows, moves, line, ms: Date.now() - t0 });
    console.log(`#${found.length} ${attacker === "b" ? "잡기" : "살기"} 흑${moves}수 자리${P.region.length} ${line}`);
    console.log("JSON " + JSON.stringify({ attacker, rows, ko: KO || undefined, moves, region: P.region.length }));
  }
}
console.log(`${TRIES}번 만들어 ${found.length}문제 찾음`);

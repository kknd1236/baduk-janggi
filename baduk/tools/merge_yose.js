#!/usr/bin/env node
/* find_yose.js 가 찍은 「JSON …」 줄들을 모아 yose_src.js 로 쓴다(돌려 · 뒤집어 같은 모양은 하나만).
   node docs/baduk/tools/merge_yose.js 결과1.txt 결과2.txt …   [환경 변수 PER=입문:10,초급:30,중급:70,유단:70 — 급마다 최대]
   급(계산값으로 매긴 어려움 점수 순서대로 입문 → 초급 → 중급 → 유단, 급마다 PER 개):
     점수 = 흑이 둘 수(주된 수순의 흑 수) × 3 + 다툼 자리 빈 점 수 ÷ 2 + 틀린 첫 수 개수 ÷ 2
          + (가장 작은 손해가 1집이면 3 — 한 집 차이를 가려야 함) + (선수 · 역끝내기가 걸리면 2) + (정답이 하나뿐이면 1)
   이름: 「6×6 판 — 가장 큰 곳」 · 「6×6 판 — 흑 세 수 끝내기」, 같은 이름은 ① ② … */
"use strict";
const fs = require("fs"), path = require("path");
const OUT = path.join(__dirname, "yose_src.js");
const NUM = ["", "한", "두", "세", "네", "다섯", "여섯", "일곱", "여덟", "아홉", "열"];
const CIRC = "①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳㉑㉒㉓㉔㉕㉖㉗㉘㉙㉚㉛㉜㉝㉞㉟㊱㊲㊳㊴㊵㊶㊷㊸㊹㊺㊻㊼㊽㊾㊿";
const PER = Object.fromEntries((process.env.PER || "입문:10,초급:30,중급:70,유단:70").split(",").map(s => { const [k, v] = s.split(":"); return [k, +v]; }));

// 돌리기 · 뒤집기 8가지 가운데 가장 작은 글을 대표로
function canon(rows) {
  const H = rows.length, W = rows[0].length, at = (x, y) => rows[y][x], forms = [];
  for (const t of [0, 1]) for (const fx of [0, 1]) for (const fy of [0, 1]) {
    const w = t ? H : W, h = t ? W : H, out = [];
    for (let y = 0; y < h; y++) { let s = ""; for (let x = 0; x < w; x++) { let a = t ? y : x, b = t ? x : y; if (fx) a = W - 1 - a; if (fy) b = H - 1 - b; s += at(a, b); } out.push(s); }
    forms.push(out.join("/"));
  }
  return forms.sort()[0];
}
const score = p => p.U * 3 + p.open / 2 + (p.wrongN || 0) / 2 + (p.minLoss === 1 ? 3 : 0) + (p.bSente || p.wSente ? 2 : 0) + (p.firsts === 1 ? 1 : 0);

const seen = new Set(), items = [];
for (const f of process.argv.slice(2)) for (const line of fs.readFileSync(f, "utf8").split(/\r?\n/)) {
  if (!line.startsWith("JSON ")) continue;
  const p = JSON.parse(line.slice(5)), sig = canon(p.rows);
  if (seen.has(sig)) continue; seen.add(sig);
  p.score = score(p); items.push(p);
}
// 점수 순으로 급 나누기(같은 점수는 출입이 작은 것을 먼저)
items.sort((a, z) => a.score - z.score || a.swing - z.swing);
// 후보가 넘치면: 어려운 쪽(중급 · 유단 몫)은 점수 높은 순으로 다 쓰고, 쉬운 쪽(입문 · 초급 몫)은 남은 후보에서 고르게 뽑는다
const hardN = (PER["중급"] || 0) + (PER["유단"] || 0), easyN = (PER["입문"] || 0) + (PER["초급"] || 0);
let chosen = items;
if (items.length > hardN + easyN) {
  const hard = items.slice(items.length - hardN), pool = items.slice(0, items.length - hardN), easy = [];
  for (let k = 0; k < easyN; k++) easy.push(pool[Math.floor(k * pool.length / easyN)]);
  chosen = easy.concat(hard);
}
{ let k = 0; for (const L of ["입문", "초급", "중급", "유단"]) for (let n = 0; n < (PER[L] || 0) && k < chosen.length; n++) chosen[k++].level = L; }
chosen = chosen.filter(p => p.level);
const used = {}, count = {};
const out = chosen.map(p => {
  count[p.level] = (count[p.level] || 0) + 1;
  const size = `${p.rows[0].length}×${p.rows.length} 판`;
  const base = p.U === 1 ? `${size} — 가장 큰 곳` : `${size} — 흑 ${NUM[p.U] || p.U} 수 끝내기`;
  const key = p.level + base;
  used[key] = (used[key] || 0) + 1;
  return { id: "y" + { 입문: "a", 초급: "b", 중급: "c", 유단: "d" }[p.level] + count[p.level], level: p.level, title: base, _k: key, _n: used[key], rows: p.rows };
});
out.forEach(p => { if (used[p._k] > 1) p.title += " " + (CIRC[p._n - 1] || p._n); delete p._k; delete p._n; });
fs.writeFileSync(OUT, "/* 만든 파일 — merge_yose.js 가 find_yose.js 결과로 씀. build_yose.js 가 읽어 풀이 나무를 만든다. */\nmodule.exports = " + JSON.stringify(out, null, 1) + ";\n");
const by = {}; items.forEach(p => { by[p.level] = (by[p.level] || 0) + 1; });
console.log("→", path.relative(process.cwd(), OUT), out.length + "문제", JSON.stringify(count), "(후보", JSON.stringify(by) + ")");

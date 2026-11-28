#!/usr/bin/env node
/* find_tsumego.js 가 찍은 「JSON …」 줄들을 모아 tsumego_found.js 로 쓴다(겹치는 모양은 하나만).
   node docs/baduk/tools/merge_found.js 결과1.txt 결과2.txt …
   급: 보통 문제 흑 1수 → 입문(다툼 자리 11칸 이하) · 초급, 2~3수 → 중급 / 패 문제 1~2수 → 중급, 3수 이상 → 유단 */
"use strict";
const fs = require("fs"), path = require("path");
const OUT = path.join(__dirname, "tsumego_found.js");
const seen = new Set(), items = [];
for (const f of process.argv.slice(2)) {
  for (const line of fs.readFileSync(f, "utf8").split(/\r?\n/)) {
    if (!line.startsWith("JSON ")) continue;
    const p = JSON.parse(line.slice(5)), sig = p.attacker + (p.ko ? "k" : "") + p.rows.join("/");
    if (seen.has(sig)) continue; seen.add(sig); items.push(p);
  }
}
// 이름: 「귀의 백 일곱 점 — 잡기」처럼 자리 · 돌 수 · 할 일. 같은 이름은 ② ③ …
const NUM = ["", "한", "두", "세", "네", "다섯", "여섯", "일곱", "여덟", "아홉", "열", "열한", "열두", "열세", "열네", "열다섯", "열여섯", "열일곱", "열여덟", "열아홉", "스무"];
const CIRC = "①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳";
items.sort((a, b) => (a.ko ? 1 : 0) - (b.ko ? 1 : 0) || a.moves - b.moves || a.region - b.region);
const count = {}, used = {};
let nid = 0;
const out = items.map(p => {
  const where = p.rows[0][0] === "," ? "변" : "귀";
  const defCh = p.attacker === "b" ? "O" : "X", n = p.rows.join("").split(defCh).length - 1;
  const goal = p.ko ? (p.attacker === "b" ? "패로 잡기" : "패로 버티기") : p.attacker === "b" ? "잡기" : "살기";
  const level = p.ko ? (p.moves <= 2 ? "중급" : "유단") : p.moves === 1 ? (p.region <= 11 ? "입문" : "초급") : "중급";
  const base = `${where}의 ${p.attacker === "b" ? "백" : "흑"} ${NUM[n] || n} 점 — ${goal}`;
  used[base] = (used[base] || 0) + 1;
  const title = used[base] === 1 ? base : base + " " + (CIRC[used[base] - 1] || used[base]);
  return { id: "f" + (++nid), level, title, attacker: p.attacker, ko: p.ko || undefined, rows: p.rows };
});
// 처음 나온 이름에도 ① 을 붙여 같은 이름끼리 구별되게
const multi = new Set(Object.keys(used).filter(k => used[k] > 1));
out.forEach(p => { if (multi.has(p.title)) p.title += " ①"; });
fs.writeFileSync(OUT, "/* 만든 파일 — merge_found.js 가 find_tsumego.js 결과로 씀. tsumego_src.js 가 불러 쓴다. */\nmodule.exports = " + JSON.stringify(out, null, 1) + ";\n");
const by = {}; out.forEach(p => { const k = p.level + (p.ko ? "(패)" : ""); by[k] = (by[k] || 0) + 1; });
console.log("→", path.relative(process.cwd(), OUT), out.length + "문제", JSON.stringify(by));

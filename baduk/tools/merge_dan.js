#!/usr/bin/env node
/* 유단 사활 모으기 — find_tsumego.js 를 큰 모양 · 흑 3수 이상으로 돌린 「JSON …」 줄들을 모아 tsumego_dan.js 로 쓴다.
   node docs/baduk/tools/merge_dan.js 결과1.txt 결과2.txt …
   느리면 나눠서: node merge_dan.js --check 결과1.txt > 확인1.txt (여러 개 동시에) → node merge_dan.js 확인*.txt
     (--check 는 깊이 40 · 60 검산만 하고 통과한 것을 「CHECKED …」 줄로 찍는다. 모으기는 CHECKED 줄을 다시 읽지 않는다)
   예) EMAX=6 MAXF=2 MINMOVES=3 MAXMOVES=5 RMAX=17 node docs/baduk/tools/find_tsumego.js 150 7 > 결과.txt
   고르는 기준: 이미 있는 문제(tsumego_src.js)와 겹치지 않고, 깊이 40 과 60 으로 따로 읽어
   첫 수 정답 · 주된 수순이 똑같고, 흑이 3수 이상 두어야 끝나는 것. 급은 모두 「유단」.
   이름: 「귀의 백 일곱 점 — 잡기」(merge_found.js 와 같은 꼴), 같은 이름은 ① ② … */
"use strict";
const fs = require("fs"), path = require("path");
const OUT = path.join(__dirname, "tsumego_dan.js");
const NUM = ["", "한", "두", "세", "네", "다섯", "여섯", "일곱", "여덟", "아홉", "열", "열한", "열두", "열세", "열네", "열다섯", "열여섯", "열일곱", "열여덟", "열아홉", "스무"];
const CIRC = "①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳";

// 이미 있는 문제 모양(tsumego_dan.js 자신은 빼고)
const have = new Set();
for (const f of ["tsumego_found.js", "tsumego_easy.js"]) {
  try { require("./" + f).forEach(p => have.add(p.attacker + p.rows.join("/"))); } catch (e) {}
}
// tsumego_src.js 의 손으로 쓴 문제(require 하면 tsumego_dan.js 도 끌려오므로 글로 읽어 rows 만 뽑음)
const srcText = fs.readFileSync(path.join(__dirname, "tsumego_src.js"), "utf8");
for (const m of srcText.matchAll(/attacker:\s*"([bw])",\s*rows:\s*\[([^\]]*)\]/g))
  have.add(m[1] + [...m[2].matchAll(/"([^"]*)"/g)].map(x => x[1]).join("/"));

const items = [], seen = new Set();
const CHECK = process.argv.includes("--check");
for (const f of process.argv.slice(2).filter(a => a !== "--check")) for (const line of fs.readFileSync(f, "utf8").split(/\r?\n/)) {
  const pre = line.startsWith("JSON ") ? 5 : line.startsWith("CHECKED ") ? 8 : 0;
  if (!pre) continue;
  const p = JSON.parse(line.slice(pre)); if (p.ko) continue;
  if (pre === 8) p.checked = 1;
  const sig = p.attacker + p.rows.join("/");
  if (seen.has(sig) || have.has(sig)) continue; seen.add(sig); items.push(p);
}

// 깊이 40 · 60 으로 따로 읽어 같은지(build · classify 는 부를 때마다 LD_MAXD 를 읽고 풀이기를 새로 만든다)
const B = require("./build_tsumego.js");
function readAt(depth, p) {
  process.env.LD_MAXD = String(depth);
  const c = B.classify(p), res = B.build(p), line = B.mainLine(res.tree);
  return { firsts: c.strict.slice().sort((a, b) => a - b).join(), line, moves: (line.match(/흑/g) || []).length };
}
const ok = [];
for (const p of items) {
  if (p.checked) { delete p.checked; ok.push(p); continue; }
  let a, b;
  try { a = readAt(40, p); b = readAt(60, p); } catch (e) { console.log("오류", e.message); continue; }
  const same = a.firsts === b.firsts && a.line === b.line;
  console.log(`${same ? "같음" : "다름"} 흑${a.moves}수 ${a.line}`);
  if (!same || a.moves < 3 || !a.firsts) continue;
  ok.push({ ...p, moves: a.moves });
  if (CHECK) console.log("CHECKED " + JSON.stringify({ ...p, moves: a.moves }));
}
if (CHECK) process.exit(0);
ok.sort((a, b) => a.moves - b.moves || a.region - b.region);
const used = {};
const out = ok.map((p, k) => {
  const where = p.rows[0][0] === "," ? "변" : "귀";
  const defCh = p.attacker === "b" ? "O" : "X", n = p.rows.join("").split(defCh).length - 1;
  const base = `${where}의 ${p.attacker === "b" ? "백" : "흑"} ${NUM[n] || n} 점 — ${p.attacker === "b" ? "잡기" : "살기"}`;
  used[base] = (used[base] || 0) + 1;
  return { id: "dn" + (k + 1), level: "유단", title: used[base] === 1 ? base : base + " " + (CIRC[used[base] - 1] || used[base]), attacker: p.attacker, rows: p.rows };
});
const multi = new Set(Object.keys(used).filter(k => used[k] > 1));
out.forEach(p => { if (multi.has(p.title)) p.title += " ①"; });
fs.writeFileSync(OUT, "/* 만든 파일 — merge_dan.js 가 find_tsumego.js(큰 모양 · 흑 3~5수) 결과로 씀. 깊이 40 · 60 결과가 같은 것만. tsumego_src.js 가 불러 쓴다. */\nmodule.exports = " + JSON.stringify(out, null, 1) + ";\n");
const by = {}; ok.forEach(p => { by["흑" + p.moves + "수"] = (by["흑" + p.moves + "수"] || 0) + 1; });
console.log("→", path.relative(process.cwd(), OUT), out.length + "문제", JSON.stringify(by), "(후보 " + items.length + ")");

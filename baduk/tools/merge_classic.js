#!/usr/bin/env node
/* 고전 사활 모으기 — find_classic.js 의 「JSON …」 줄을 모아 깊이 40 · 60 으로 따로 읽고, 같은 것만 tsumego_classic.js 로 쓴다.
   node docs/baduk/tools/merge_classic.js 결과1.txt 결과2.txt …
   느리면 나눠서: node merge_classic.js --check 결과1.txt > 확인1.txt (여러 개 동시에) → node merge_classic.js 확인*.txt
   같다는 것: 첫 수 정답(무조건 · 패) 목록과 주된 수순이 깊이 40 · 60 에서 똑같다.
   있는 문제는 그대로 두고 새 것만 더하기: node merge_classic.js --add [--pn] 결과.txt — CHECKED 줄만 받아 tsumego_classic.js 에 책 차례로 끼움
     (--pn: 새 문제에 pn:1 — build_tsumego.js 가 증명수 풀이기 ld_pn.js 로 나무를 만듦, 2026-12-05)
   급은 「고전」, 이름은 「현현기경 제11문 — 잡기」 · 「기경중묘 1편 4번 — 살기」, src 에 책 · 해 · 문제 번호(흑백을 바꿨으면 그것도). */
"use strict";
const fs = require("fs"), path = require("path");
const OUT = path.join(__dirname, "tsumego_classic.js");
const { BOOKS } = require("./find_classic.js"); // CHECKED 줄(find_classic.js 가 이미 깊이 40 · 60 검산함)은 다시 읽지 않는다
const B = require("./build_tsumego.js");

const items = [], seen = new Set(), CHECK = process.argv.includes("--check"), ADD = process.argv.includes("--add"), PNF = process.argv.includes("--pn");
for (const f of process.argv.slice(2).filter(a => !a.startsWith("--"))) for (const line of fs.readFileSync(f, "utf8").split(/\r?\n/)) {
  const pre = line.startsWith("JSON ") ? 5 : line.startsWith("CHECKED ") ? 8 : 0;
  if (!pre) continue;
  const p = JSON.parse(line.slice(pre));
  if (pre === 8) p.checked = 1;
  const sig = p.book + p.no;
  if (seen.has(sig)) continue; seen.add(sig); items.push(p);
}

function readAt(depth, p) {
  process.env.LD_MAXD = String(depth);
  const c = B.classify(p), res = B.build(p), line = B.mainLine(res.tree);
  const firsts = (p.ko ? c.ko : c.strict).slice().sort((a, b) => a - b).join();
  return { firsts, strict: c.strict.length, line, moves: (line.match(/흑/g) || []).length };
}
const ok = [];
for (const p of ADD ? items.filter(q => q.checked) : items) {
  if (p.checked) { delete p.checked; ok.push(p); continue; }
  let a, b;
  const t0 = Date.now();
  try { a = readAt(40, p); b = readAt(60, p); } catch (e) { console.log("오류", p.book, p.no, e.message); continue; }
  const same = a.firsts === b.firsts && a.line === b.line && a.strict === b.strict;
  // 패 문제인데 무조건 정답이 생기면(깊이 따라) 뺀다
  const good = same && a.firsts && !(p.ko && a.strict);
  console.log(`${p.book} ${p.no} ${same ? "같음" : "다름"} 흑${a.moves}수 ${a.line} (${Date.now() - t0}ms)`);
  if (!good) continue;
  const q = { ...p, moves: a.moves };
  ok.push(q);
  if (CHECK) console.log("CHECKED " + JSON.stringify(q));
}
if (CHECK) process.exit(0);

const order = Object.keys(BOOKS);
const num = no => no.split("-").map(Number);
ok.sort((a, b) => order.indexOf(a.book) - order.indexOf(b.book) || num(a.no)[0] - num(b.no)[0] || (num(a.no)[1] || 0) - (num(b.no)[1] || 0));
// 이미 있던 문제는 id 를 그대로 둔다(벽 고침 · 이어 풀기 기록이 id 로 묶여 있음), 새 것은 뒤 번호
let prev = []; try { prev = require(OUT); } catch (e) {}
const oldId = new Map(prev.map(q => [q.title.split(" — ")[0], q.id]));
let nextNo = prev.reduce((m, q) => Math.max(m, +q.id.slice(2)), 0);
const out = ok.map((p, k) => {
  if (ADD && oldId.has(`${BOOKS[p.book].name} ${num(p.no)[1] ? num(p.no)[0] + "편 " + num(p.no)[1] + "번" : "제" + num(p.no)[0] + "문"}`)) return null;
  const bk = BOOKS[p.book], [s1, s2] = num(p.no);
  const where = s2 ? `${s1}편 ${s2}번` : `제${s1}문`;
  const what = p.ko ? (p.attacker === "b" ? "패로 잡기" : "패로 버티기") : p.attacker === "b" ? "잡기" : "살기";
  return {
    id: oldId.get(`${bk.name} ${where}`) || "cl" + (++nextNo), level: "고전", title: `${bk.name} ${where} — ${what}`, attacker: p.attacker, rows: p.rows,
    ko: p.ko || undefined, pn: ADD && PNF ? 1 : undefined,
    src: `${bk.name}(${bk.han}, ${bk.year}) ${where}${p.swapped ? " · 원래 백 차례라 흑백을 바꿈" : ""}`
  };
}).filter(Boolean);
if (ADD) {   // 있던 문제 + 새 문제, 책 차례로(이름에서 책 · 편 · 번을 읽음)
  const names = order.map(k => BOOKS[k].name);
  const sk = q => { const [bk, w] = q.title.split(" — ")[0].split(" "), rest = q.title.split(" — ")[0].slice(bk.length + 1), m = rest.match(/\d+/g).map(Number); return [names.indexOf(bk), m[0], m[1] || 0]; };
  const added = out.length;
  out.push(...prev);
  out.sort((a, b) => { const x = sk(a), y = sk(b); return x[0] - y[0] || x[1] - y[1] || x[2] - y[2]; });
  if (new Set(out.map(q => q.id)).size !== out.length) throw new Error("id 겹침");
  console.log("새로 더함", added, "있던 것", prev.length);
}
fs.writeFileSync(OUT, "/* 만든 파일 — merge_classic.js 가 find_classic.js 결과로 씀(옛 책의 돌 모양만, 정답은 풀이기가 깊이 40 · 60 으로 읽어 같은 것).\n   모양 출처: tsumego.tasuki.org 의 옮김을 SGF 로 바꾼 Seon82/tasuki2sgf generated/*.sgf. tsumego_src.js 가 불러 쓴다. */\nmodule.exports = " + JSON.stringify(out, null, 1) + ";\n");
const by = {}; ok.forEach(p => { const k = p.book + (p.ko ? "·패" : ""); by[k] = (by[k] || 0) + 1; });
console.log("→", path.relative(process.cwd(), OUT), out.length + "문제", JSON.stringify(by), "(후보 " + items.length + ")");

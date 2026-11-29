#!/usr/bin/env node
/* 뺀 사활 되살리기 후보 만들기(2026-11-29) — check_results/tsumego_drop.json 의 문제마다 바깥 빈 점(,)을 공격 쪽 테(#)로 막은 그림을 만들고,
   깊이 40 · 60 으로 첫 수 정답 · 주된 수순이 같고 「백이 먼저 두면 흑 실패」인 것만 풀이 나무와 함께 check_results/revive_tsumego_data.js 로 쓴다.
   (KataGo 판은 그림 밖을 공격 쪽 벽으로 막으므로, 바깥을 막으면 두 읽기의 가정이 같아진다.)
   다음: CHECK_DATA=docs/baduk/tools/check_results/revive_tsumego_data.js python docs/baduk/tools/check_katago.py tsumego --visits 100 > check_results/revive_kg.jsonl
   → 걸림 없는 id 를 tsumego_src.js 의 REVIVE(그림)로 되살림. */
"use strict";
process.env.NO_DROP = "1";
const fs = require("fs"), path = require("path");
const LD = require(path.join(__dirname, "../../hall/lifedeath.js"));
const B = require("./build_tsumego.js");
const drop = require("./check_results/tsumego_drop.json");
const all = require("./tsumego_src.js").filter(p => drop[p.id]);
const readAt = (d, p) => { process.env.LD_MAXD = String(d); const c = B.classify(p), r = B.build(p); return { f: (p.ko ? c.ko : c.strict).join(), s: c.strict.length, line: B.mainLine(r.tree), tree: r.tree }; };
const out = [];
for (const p0 of all) {
  const q = { ...p0, rows: p0.rows.map(r => r.replace(/,/g, "#")) };
  try {
    const P = LD.parse(q);
    if (LD.Solver(P, 40, { koFree: 2 }).userWinsAfter(P.board, 1, -1)) { console.log(p0.id, "막으면 문제가 안 됨(백 먼저여도 흑 성공)"); continue; }
    const a = readAt(40, q), b = readAt(60, q);
    if (!a.f || a.f !== b.f || a.line !== b.line || a.s !== b.s) { console.log(p0.id, "깊이 40 · 60 다름 또는 정답 없음"); continue; }
    console.log(p0.id, "후보", a.line);
    out.push({ id: p0.id, level: p0.level, title: p0.title, attacker: p0.attacker, rows: q.rows, ko: q.ko || undefined, tree: a.tree });
  } catch (e) { console.log(p0.id, "그림 오류", e.message); }
}
fs.writeFileSync(path.join(__dirname, "check_results/revive_tsumego_data.js"), "window.TSUMEGO = " + JSON.stringify(out) + ";\n");
console.log("후보", out.length, "/", all.length);

#!/usr/bin/env node
/* 쉬운 문제 뽑기 — 이미 확인된 2~3수 문제의 정답 수순을 따라가, 「마지막 한 수만 남은 자리」를 새 1수 문제로 만든다.
   새 문제도 풀이기로 처음부터 다시 확인한다(첫 수 정답 1~2개, 틀린 첫 수 3개 이상, 흑 1수로 끝).
   node docs/baduk/tools/derive_easy.js  → docs/baduk/tools/tsumego_easy.js */
"use strict";
const path = require("path"), fs = require("fs");
const LD = require(path.join(__dirname, "../../hall/lifedeath.js"));
const { build, mainLine, classify } = require("./build_tsumego.js");
const SRC = require("./tsumego_src.js").filter(p => !p.ko);
const N = LD.N;

// 판 → 그림. 다툼 자리 안의 공격 돌은 소문자(울타리가 아님), 쉼표는 그대로
function toRows(p, board, region) {
  const att = p.attacker === "b" ? 1 : 2;
  return p.rows.map((row, y) => [...row].map((ch, x) => {
    if (ch === ",") return ",";
    const i = y * N + x, c = board[i];
    if (!c) return ".";
    const s = c === 1 ? "X" : "O";
    return c === att && region.has(i) ? s.toLowerCase() : s;
  }).join(""));
}

const out = [], seen = new Set();
for (const p of SRC) {
  let res; try { res = build(p); } catch (e) { continue; }
  const P = LD.parse(p), region = new Set(P.region);
  // 주된 수순을 따라가며 「흑 차례」 자리를 모은다(처음 자리는 빼고)
  let n = res.tree, b = P.board, ko = -1, step = 0;
  while (n) {
    const k = +Object.keys(n.ok)[0], e = n.ok[k];
    if (e.end) break;
    const r1 = LD.play(b, k, 1, ko); if (!r1) break;
    b = r1.board; ko = r1.ko;
    if (e.r != null) { const r2 = LD.play(b, e.r, 2, ko); if (!r2) break; b = r2.board; ko = r2.ko; }
    n = e.next; step++;
    const rows = toRows(p, b, region), sig = p.attacker + rows.join("/");
    if (seen.has(sig)) continue; seen.add(sig);
    const q = { attacker: p.attacker, rows };
    let c; try { c = classify(q); } catch (err) { continue; }
    if (!c.strict.length || c.strict.length > 2 || c.wrong < 3) continue;
    let rb; try { rb = build(q); } catch (err) { continue; }
    const moves = (mainLine(rb.tree).match(/흑/g) || []).length;
    if (moves !== 1) continue;
    out.push({ from: p.id, step, ...q, region: P.region.length });
  }
}
// 이름: 「귀의 백 다섯 점 — 마무리 잡기」
const NUM = ["", "한", "두", "세", "네", "다섯", "여섯", "일곱", "여덟", "아홉", "열", "열한", "열두", "열세", "열네", "열다섯"];
const CIRC = "①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳", used = {};
out.sort((a, z) => a.region - z.region);
const probs = out.map((q, i) => {
  const where = q.rows[0][0] === "," ? "변" : "귀", defCh = q.attacker === "b" ? "O" : "X";
  const n = q.rows.join("").split(defCh).length - 1;
  const base = `${where}의 ${q.attacker === "b" ? "백" : "흑"} ${NUM[n] || n} 점 — ${q.attacker === "b" ? "마무리 잡기" : "마무리 살기"}`;
  used[base] = (used[base] || 0) + 1;
  return { id: "ez" + (i + 1), level: q.region <= 11 ? "입문" : "초급", title: base + (used[base] > 1 ? " " + CIRC[used[base] - 1] : ""), attacker: q.attacker, rows: q.rows, from: q.from };
});
const multi = new Set(Object.keys(used).filter(k => used[k] > 1));
probs.forEach(p => { if (multi.has(p.title)) p.title += " ①"; });
fs.writeFileSync(path.join(__dirname, "tsumego_easy.js"),
  "/* 만든 파일 — derive_easy.js 가 확인된 문제의 마지막 한 수 자리로 만든 1수 문제. from = 원래 문제. */\nmodule.exports = " + JSON.stringify(probs, null, 1) + ";\n");
const by = {}; probs.forEach(p => { by[p.level] = (by[p.level] || 0) + 1; });
console.log("→ tsumego_easy.js", probs.length + "문제", JSON.stringify(by));

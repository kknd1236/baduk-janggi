#!/usr/bin/env node
/* 고전 사활 고르기 — 옛 문제집 SGF(돌 놓인 모양만, 정답 없음)에서 지금 풀이기로 읽을 수 있는 것을 골라 「JSON …」 줄로 찍는다.
   node docs/baduk/tools/find_classic.js xxqj.sgf gokyoshumyo.sgf [--pool 6] [--timeout 600] > 결과.txt
     (문제마다 따로 node 를 띄워 고르기 + 깊이 40 · 60 검산까지 하고 「CHECKED …」 줄을 찍는다. 한도를 넘는 문제는 뺀다)
   SGF 는 Seon82/tasuki2sgf 의 generated/*.sgf(tsumego.tasuki.org 의 옮김을 SGF 로 바꾼 것). 문제마다 (;C[problem N, black to play]PL[B]AB[..]AW[..]).
   고르는 기준(풀이기의 규칙과 맞는 모양만):
     · 백이 두는 문제는 흑백을 바꾼다(사람은 늘 흑).
     · 옛 문제는 둘레가 터져 있다(판 전체에 둔 모양). 돌을 모두 담는 상자 둘레에 공격 쪽 테(#)를 둘러
       「바깥은 공격 쪽이 튼튼하다」고 보고 읽는다(사활 문제의 보통 약속). 다툼 자리의 빈 점이 RMAX(기본 20)개 이하인 것만.
     · 상자에 갇힌 공격 쪽 돌(테에 닿지 않고 활로가 모두 자리 안)은 「안쪽 돌」(소문자) — 잡힐 수 있다.
     · 흑이 먼저 두면 이기고(무조건, 안 되면 패), 백이 먼저 두면(흑이 손 빼면) 흑이 지는 것 — 문제가 되는 것.
     · 잡기 · 살기 가운데 위가 맞는 쪽을 쓴다(둘 다 맞으면 둘 다 찍지 않고 잡기만).
   정답은 여기서 정하지 않는다 — 깊이 40 · 60 결과가 같은 것만 CHECKED 로 내고, merge_classic.js 가 모아 tsumego_classic.js 로, build_tsumego.js 가 나무를 만든다. */
"use strict";
const fs = require("fs"), path = require("path");
const LD = require(path.join(__dirname, "../../hall/lifedeath.js"));
const B = require("./build_tsumego.js");
const N = 19, RMAX = +process.env.RMAX || 20, WMAX = +process.env.WMAX || 13;

const BOOKS = {
  xxqj: { name: "현현기경", han: "玄玄棋經", year: 1349 },
  gokyoshumyo: { name: "기경중묘", han: "棋經衆妙", year: 1812 },
};

function readSgf(file) {
  const text = fs.readFileSync(file, "utf8"), out = [];
  for (const m of text.matchAll(/\(;C\[problem ([\d-]+), (black|white) to play\]([^()]*)\)/g)) {
    const body = m[3], pts = tag => {
      const r = []; const mm = body.match(new RegExp(tag + "((?:\\[[a-s]{2}\\])+)"));
      if (mm) for (const c of mm[1].matchAll(/\[([a-s])([a-s])\]/g)) r.push([c[1].charCodeAt(0) - 97, c[2].charCodeAt(0) - 97]);
      return r;
    };
    out.push({ no: m[1], idx: out.length, toPlay: m[2] === "black" ? 1 : 2, AB: pts("AB"), AW: pts("AW") });
  }
  return out;
}

const nbs = i => { const x = i % N, y = (i / N) | 0, r = []; if (x > 0) r.push(i - 1); if (x < N - 1) r.push(i + 1); if (y > 0) r.push(i - N); if (y < N - 1) r.push(i + N); return r; };
function group(b, i) {
  const c = b[i], st = [i], seen = new Set(st), libs = new Set();
  for (let k = 0; k < st.length; k++) for (const j of nbs(st[k])) {
    if (b[j] === 0) libs.add(j); else if (b[j] === c && !seen.has(j)) { seen.add(j); st.push(j); }
  }
  return { st, libs };
}

/* 테 두르기: 돌이 위(·왼쪽) 판 끝에 붙도록 돌리고, 돌을 모두 담는 네모(상자) 둘레에 공격 쪽 테(#)를 두른다.
   상자 안에서 지키는 쪽 돌에서 빈 점 · 지키는 돌 · 안쪽 공격 돌로 번진 데가 다툼 자리.
   상자 안 공격 쪽 무리 가운데 테에 닿지 않고 활로가 모두 다툼 자리 안인 것은 안쪽 돌(소문자 — 잡히면 그 자리에 다시 둘 수 있음). */
const SYM = [
  (x, y) => [x, y], (x, y) => [N - 1 - x, y], (x, y) => [x, N - 1 - y], (x, y) => [N - 1 - x, N - 1 - y],
  (x, y) => [y, x], (x, y) => [N - 1 - y, x], (x, y) => [y, N - 1 - x], (x, y) => [N - 1 - y, N - 1 - x],
];
function framed(q, attacker) {
  const me = q.toPlay, stones = [];
  for (const [x, y] of q.AB) stones.push([x, y, me === 1 ? 1 : 2]);
  for (const [x, y] of q.AW) stones.push([x, y, me === 1 ? 2 : 1]);
  let best = null;
  for (const f of SYM) {
    const pts = stones.map(([x, y, c]) => [...f(x, y), c]);
    const minX = Math.min(...pts.map(p => p[0])), minY = Math.min(...pts.map(p => p[1]));
    const maxX = Math.max(...pts.map(p => p[0])), maxY = Math.max(...pts.map(p => p[1]));
    const score = minY * 1000 + minX * 30 + (maxX - minX);
    if (!best || score < best.score) best = { pts, minX, minY, maxX, maxY, score };
  }
  if (best.minY > 2) return null; // 위 판 끝에서 먼 가운데 모양은 뺀다
  const bx0 = best.minX <= 2 ? 0 : best.minX, x0 = bx0 ? bx0 - 1 : 0;
  const bx1 = best.maxX, by1 = best.maxY, W = bx1 + 2 - x0, H = by1 + 2;
  if (W > WMAX || H > WMAX || bx1 + 2 >= N || by1 + 2 >= N) return null;
  const att = attacker === "b" ? 1 : 2, def = 3 - att;
  const b = new Int8Array(N * N), inBox = i => { const x = i % N, y = (i / N) | 0; return x >= bx0 && x <= bx1 && y <= by1; };
  for (const [x, y, c] of best.pts) b[y * N + x] = c;
  const ring = new Set();
  for (let y = 0; y <= by1 + 1; y++) for (let x = x0; x <= bx1 + 1; x++) if (!inBox(y * N + x)) { ring.add(y * N + x); b[y * N + x] = att; }
  // 다툼 자리
  const region = new Set(), inner = new Set(), stack = [];
  for (let i = 0; i < N * N; i++) if (b[i] === def) { region.add(i); stack.push(i); }
  if (!stack.length) return null;
  for (;;) {
    while (stack.length) {
      const i = stack.pop();
      for (const j of nbs(i)) if (inBox(j) && !region.has(j) && (b[j] === 0 || b[j] === def || inner.has(j))) { region.add(j); stack.push(j); }
    }
    let grew = false;
    for (const i of [...region]) for (const j of nbs(i)) if (b[j] === att && !ring.has(j) && !inner.has(j)) {
      const g = group(b, j);
      if (g.st.some(s => ring.has(s))) continue;
      if ([...g.libs].every(l => region.has(l))) { g.st.forEach(s => { inner.add(s); region.add(s); stack.push(s); }); grew = true; }
    }
    if (!grew) break;
  }
  const empties = [...region].filter(i => b[i] === 0).length;
  if (empties > RMAX) return null;
  const rows = [];
  for (let y = 0; y < H; y++) {
    let r = "";
    for (let x = x0; x < x0 + W; x++) {
      const i = y * N + x;
      r += ring.has(i) ? "#" : b[i] === 0 ? (region.has(i) ? "." : ",") : inner.has(i) ? (b[i] === 1 ? "x" : "o") : (b[i] === 1 ? "X" : "O");
    }
    rows.push(r);
  }
  // 그림의 x0 이 0 이 아니면 왼쪽 끝 한 줄이 테 — 그림 안 좌표로 옮겼으니 풀이기에는 왼쪽 판 끝처럼 보이지만 테라서 상관없다
  return { attacker, rows, empties };
}
/* 누가 지키나: 판 끝(위 · 왼쪽 실제 판 끝)에 더 붙은 색이 갇힌 쪽(지키는 쪽), 바깥에 선 색이 공격 쪽 — 옛 문제의 뜻을 따름.
   두 색의 평균 거리가 1/2줄 안으로 비슷하면 뜻을 모르니 뺀다. */
function shapes(q) {
  const out = [];
  for (const attacker of ["b", "w"]) {
    const s = framed(q, attacker); if (!s) continue;
    const d = { X: [], O: [] };
    s.rows.forEach((r, y) => [...r].forEach((ch, x) => {
      const c = ch.toUpperCase(); if (c !== "X" && c !== "O") return;
      d[c].push(s.rows[0][0] === "#" ? y : Math.min(x, y));
    }));
    const avg = a => a.reduce((p, v) => p + v, 0) / a.length;
    const defCh = attacker === "b" ? "O" : "X";
    if (avg(d[defCh]) + 0.5 <= avg(d[defCh === "O" ? "X" : "O"])) out.push(s);
  }
  return out;
}

function judge(p) {
  const P = LD.parse(p);
  const D = 40, opp = 2;
  const Sv = B.SolverFor(p), strict = Sv(P, D, { koFree: opp }), koS = Sv(P, D, { koFree: 1 });
  // 백이 먼저 두면(흑이 손 빼면) 흑이 지나 — 무조건 기준으로 흑이 이기면 문제가 아님
  if (strict.userWinsAfter(P.board, 1, -1)) return null;
  const c = B.classify(p);
  if (c.strict.length) return { ko: 0, firsts: c.strict.length, wrong: c.wrong + c.ko.length, region: P.region.length };
  if (c.ko.length && !koS.userWinsAfter(P.board, 1, -1)) return { ko: 1, firsts: c.ko.length, wrong: c.wrong, region: P.region.length };
  return null;
}

// 깊이 40 · 60 으로 따로 읽어 첫 수 정답(무조건 · 패)과 주된 수순이 같은지
function readAt(depth, p) {
  process.env.LD_MAXD = String(depth);
  const c = B.classify(p), res = B.build(p), line = B.mainLine(res.tree);
  return { firsts: (p.ko ? c.ko : c.strict).slice().sort((x, y) => x - y).join(), strict: c.strict.length, line, moves: (line.match(/흑/g) || []).length };
}
// 문제 하나: 고르기 + 검산 → 「CHECKED …」 줄 또는 까닭
function one(file, idx) {
  const key = path.basename(file, ".sgf"), q = readSgf(file)[idx];
  process.env.LD_MAXD = "40";
  for (const { attacker, rows } of shapes(q)) {
    const p = { attacker, rows };
    const t0 = Date.now();
    let j; try { j = judge(p); } catch (e) { console.log("오류", key, q.no, e.message); continue; }
    if (!j) { console.log("문제 아님", key, q.no, attacker); continue; }
    if (j.ko) p.ko = 1;
    const x = readAt(40, p), y = readAt(60, p);
    const same = x.firsts === y.firsts && x.line === y.line && x.strict === y.strict;
    console.log(`${key} ${q.no} ${same ? "같음" : "다름"} 흑${x.moves}수 ${x.line} (${Date.now() - t0}ms)`);
    if (!same || !x.firsts || (p.ko && x.strict)) continue;
    console.log("CHECKED " + JSON.stringify({ book: key, no: q.no, swapped: q.toPlay === 2 ? 1 : 0, attacker, rows, ko: p.ko || undefined, moves: x.moves, region: j.region }));
    return;
  }
}

if (require.main === module) {
  const args = process.argv.slice(2);
  if (args[0] === "--one") { one(args[1], +args[2]); process.exit(0); }
  /* 여럿을 동시에: node find_classic.js 책1.sgf 책2.sgf [--pool 6] [--timeout 600]
     문제마다 따로 node 를 띄우고(빈 점 적은 것부터), 한도(초)를 넘으면 그 문제는 뺀다. */
  const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? +args[i + 1] : d; };
  const POOL = opt("--pool", 6), LIMIT = opt("--timeout", 600) * 1000;
  const files = args.filter((x, i) => x.endsWith(".sgf"));
  // --only 파일: 「책 번호」 줄(예: 「xxqj 91」)만 다시 — 앞에서 시간을 넘은 것을 더 긴 한도로
  const oi = args.indexOf("--only"), ONLY = oi >= 0 ? new Set(fs.readFileSync(args[oi + 1], "utf8").split(String.fromCharCode(10)).map(x => x.trim()).filter(Boolean)) : null;
  const jobs = [];
  for (const f of files) readSgf(f).forEach((q, i) => {
    if (!BOOKS[path.basename(f, ".sgf")]) throw new Error("모르는 책: " + f);
    if (ONLY && !ONLY.has(path.basename(f, ".sgf") + " " + q.no)) return;
    const sh = shapes(q); if (sh.length) jobs.push({ f, i, no: q.no, e: Math.min(...sh.map(x => x.empties)) });
  });
  jobs.sort((x, y) => x.e - y.e);
  console.log("후보", jobs.length);
  const { spawn } = require("child_process");
  let next = 0, running = 0, ok = 0, late = 0;
  const run = () => {
    while (running < POOL && next < jobs.length) {
      const jb = jobs[next++]; running++;
      const ch = spawn(process.execPath, [__filename, "--one", jb.f, String(jb.i)]);
      let buf = "";
      ch.stdout.on("data", d => { buf += d; });
      const tm = setTimeout(() => { ch.kill(); }, LIMIT);
      ch.on("close", code => {
        clearTimeout(tm); running--;
        if (code === null) { late++; console.log("시간 넘음", path.basename(jb.f, ".sgf"), jb.no, "빈 점" + jb.e); }
        else { process.stdout.write(buf); if (buf.includes("CHECKED ")) ok++; }
        if (next >= jobs.length && !running) console.log("끝", JSON.stringify({ 후보: jobs.length, 통과: ok, 시간넘음: late }));
        run();
      });
    }
  };
  run();
}
module.exports = { readSgf, framed, shapes, judge, BOOKS };

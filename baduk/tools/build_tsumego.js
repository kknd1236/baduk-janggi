#!/usr/bin/env node
/* 사활 문제 풀이 나무 만들기
   node docs/baduk/tools/build_tsumego.js            → docs/hall/tsumego_data.js 를 새로 쓴다
   node docs/baduk/tools/build_tsumego.js --report   → 쓰지 않고 문제마다 정답 · 수순만 보여 준다
   node docs/baduk/tools/build_tsumego.js --src 파일  → 다른 문제 목록으로(시험용)

   문제는 tsumego_src.js. 사람(흑)이 먼저 둔다.
   나무: 흑 차례마다 「맞는 수 → 상대 응수 → 다음 흑 차례」, 「틀린 수 → 상대의 혼내는 수」.
   상대가 두 번 이어 두어도 결과가 같으면(손 빼도 되면) 끝(정답). */
"use strict";
const path = require("path"), fs = require("fs");
const LD = require(path.join(__dirname, "../../hall/lifedeath.js"));
// 고전 패처럼 무거운 문제는 빠른 풀이기(ld_fast.js — 뜻은 같음). 문제에 fast:1 또는 LD_FAST=1 (2026-12-05)
// 패가 길게 이어지는 고전 문제는 증명수 풀이기(ld_pn.js — 뜻은 같음, 깊이 한도 안에 잡나). 문제에 pn:1 또는 LD_PN=1 (2026-12-05)
const SolverFor = p => (p.pn || process.env.LD_PN === "1") ? require("./ld_pn.js").Solver
  : (p.fast || process.env.LD_FAST === "1") ? require("./ld_fast.js").Solver : LD.Solver;

const args = process.argv.slice(2);
const report = args.includes("--report");
const srcArg = args.indexOf("--src");
const src = srcArg >= 0 ? path.resolve(args[srcArg + 1]) : path.join(__dirname, "tsumego_src.js");
const OUT = path.join(__dirname, "../../hall/tsumego_data.js");
const MAX_USER_MOVES = 6, USER = 1;
const xy = i => [i % LD.N, (i / LD.N) | 0];
const name = i => i == null ? "쉼" : xy(i).join(",");

/* 정답 기준: 보통 문제는 「상대에게 팻감을 다 줘도」 이겨야 한다(무조건).
   패 문제(p.ko)는 「내게 팻감을 다 주면」 이기는 수가 정답이고, 패가 판에 생기면(누가 따든) 끝. */
function build(p) {
  const P = LD.parse(p), opp = 3 - USER, D = +process.env.LD_MAXD || 40, Sv = SolverFor(p);
  const S = Sv(P, D, { koFree: p.ko ? USER : opp });
  const strict = p.ko ? Sv(P, D, { koFree: opp }) : S;
  // 보통 문제의 틀린 수가 「패」로 끝나는지(흑에게 팻감을 다 주면 이기나) — 틀린 글을 「두 눈 · 살았다」 대신 「패가 났다」로 (2026-11-28 검증)
  const koS = p.ko ? null : Sv(P, D, { koFree: USER });
  const userWins = (b, ko) => S.userWinsAfter(b, USER, ko);
  let nodes = 0;
  function node(b, ko, depth) {
    nodes++;
    const n = { ok: {}, no: {} };
    for (const i of P.region) {
      const r = LD.play(b, i, USER, ko);
      if (!r) continue;
      if (userWins(r.board, r.ko)) {
        if (strict.settled(r.board, USER) || depth >= MAX_USER_MOVES) { n.ok[i] = { end: 1 }; continue; }
        if (p.ko && r.ko !== -1) { n.ok[i] = { end: 1, ko: 1 }; continue; } // 내가 패를 땄다
        const rep = reply(r.board, r.ko, true);
        if (rep.i == null) {
          const next = node(r.board, -1, depth + 1);
          // 상대가 손을 뺐는데 더 둘 정답이 없으면 이미 끝난 것(손 빼도 이김) — 안 그러면 어디를 두어도 오답이 된다 (2026-11-29)
          n.ok[i] = Object.keys(next.ok).length ? { r: null, next } : { end: 1 }; continue;
        }
        if (p.ko && rep.r.ko !== -1) { n.ok[i] = { r: rep.i, end: 1, ko: 1 }; continue; } // 상대가 패를 땄다
        n.ok[i] = { r: rep.i, next: node(rep.r.board, rep.r.ko, depth + 1) };
      } else {
        n.no[i] = reply(r.board, r.ko, false).i ?? null;
        if (koS && koS.userWinsAfter(r.board, USER, r.ko)) (n.nk || (n.nk = {}))[i] = 1;
      }
    }
    return n;
  }
  // 상대 응수. losing=true 면 상대가 지는 쪽: 가장 버티는 수(흑의 맞는 응수가 가장 적은 수, 같으면 오래 걸리는 수)
  function reply(b, ko, losing) {
    const cands = [];
    for (const i of P.region) {
      const r = LD.play(b, i, opp, ko);
      if (!r) continue;
      if (losing) {
        let goods = 0;
        for (const j of P.region) { const q = LD.play(r.board, j, USER, r.ko); if (q && userWins(q.board, q.ko)) goods++; }
        if (!goods) continue; // (이길 수 있는 수가 있었다는 뜻 — 일어나지 않음)
        cands.push({ i, r, goods, dist: 0 });
      } else {
        // 혼내는 수: 둔 뒤 흑 차례에서도 상대가 이기는 수. 손 빼도 되는(확실히 끝내는) 수를 먼저
        const oppWins = S.attWins(r.board, USER, r.ko) === (opp === P.att);
        if (!oppWins) continue;
        cands.push({ i, r, sure: S.settled(r.board, opp) ? 1 : 0 });
      }
    }
    if (!cands.length) return { i: null };
    // 오래 걸리는 수(dist)는 맞는 응수가 가장 적은 후보끼리만 견주므로 그들만 잰다(결과는 모두 잴 때와 같음, 2026-12-05)
    if (losing && USER === P.att) {
      const g = Math.min(...cands.map(c => c.goods)), tied = cands.filter(c => c.goods === g);
      if (tied.length > 1) for (const c of tied) c.dist = S.distance(c.r.board, USER, c.r.ko);
    }
    if (losing) cands.sort((a, z) => a.goods - z.goods || z.dist - a.dist || a.i - z.i);
    else cands.sort((a, z) => z.sure - a.sure || a.i - z.i);
    return cands[0];
  }
  const tree = node(P.board, -1, 1);
  return { P, tree, nodes };
}

// 주된 수순(맞는 수 가운데 첫째를 따라감)
function mainLine(tree) {
  const line = []; let n = tree;
  while (n) {
    const ks = Object.keys(n.ok);
    if (!ks.length) { line.push("(맞는 수 없음)"); break; }
    const k = +ks[0], e = n.ok[k];
    line.push("흑" + name(k));
    if (e.end) { if (e.r != null) line.push("백" + name(e.r)); if (e.ko) line.push("(패)"); break; }
    line.push((e.r == null ? "백" : "백") + name(e.r));
    n = e.next;
  }
  return line.join(" ");
}

if (require.main === module) {
const problems = require(src);
const out = [];
const spI = args.indexOf("--splice"), SPLICE = spI >= 0 ? new Set(args[spI + 1].split(",")) : null;
let have = null;
if (SPLICE) {
  const ctx = { window: {} }; require("vm").runInNewContext(fs.readFileSync(OUT, "utf8"), ctx);
  have = new Map(ctx.window.TSUMEGO.map(q => [q.id, q]));
  for (const id of SPLICE) if (!problems.some(p => p.id === id)) throw new Error("src 에 없는 id: " + id);
}
for (const p of problems) {
  if (SPLICE && !SPLICE.has(p.id)) { if (have.has(p.id)) out.push(have.get(p.id)); continue; }
  const t0 = Date.now();
  let res;
  try { res = build(p); } catch (e) { console.log(p.id, "오류:", e.message, process.env.LD_STACK ? e.stack : ""); continue; }
  const firsts = Object.keys(res.tree.ok).map(k => name(+k));
  console.log(`${p.id.padEnd(16)} ${p.attacker === "b" ? "잡기" : "살기"} 자리${res.P.region.length} 정답[${firsts.join(" ") || "없음"}] ${mainLine(res.tree)}  (${res.nodes}마디 ${Date.now() - t0}ms)`);
  if (!firsts.length) continue;
  out.push({
    id: p.id, level: p.level, title: p.title, attacker: p.attacker, rows: p.rows, ko: p.ko || undefined, src: p.src || undefined,
    // 기본 글은 수순이 어떻게 끝나든(두 눈 · 빅 · 따냄) 맞는 말로 (2026-11-28 검증: 「두 눈」이라 했는데 빅 · 패인 경우가 있었음)
    ok: p.ok || (p.ko ? "" : p.attacker === "b" ? "정답! 백은 이제 살 수 없습니다." : "정답! 흑이 살았습니다 — 백이 더 들어와도 잡히지 않습니다."),
    no: p.no || (p.ko ? "패도 나지 않고 끝났습니다. 서로 한 점씩 따낼 수 있는 모양(패)을 먼저 만들어 보세요." : p.attacker === "b" ? "백이 살 길을 찾았습니다(두 눈이나 빅). 백 집 모양의 급소를 다시 찾아보세요." : "흑이 살지 못했습니다. 백이 들어올 급소를 먼저 차지하거나 집을 넓혀 보세요."),
    tree: res.tree
  });
}
if (SPLICE) {
  const lost = [...have.keys()].filter(id => !out.some(q => q.id === id));
  if (lost.length) console.log("src 에 없어 빠지는 문제:", lost.join(" "));
  if (new Set(out.map(q => q.id)).size !== out.length) throw new Error("id 겹침");
  console.log("끼움", [...SPLICE].filter(id => out.some(q => q.id === id)).length, "/", SPLICE.size, " 전", have.size, "→", out.length);
}
if (!report) {
  const body = "/* 만든 파일 — 손대지 말 것. docs/baduk/tools/build_tsumego.js 가 tsumego_src.js 로 만든다. */\n" +
    "window.TSUMEGO = " + JSON.stringify(out) + ";\n";
  fs.writeFileSync(OUT, body);
  console.log("→", path.relative(process.cwd(), OUT), out.length + "문제");
}
}
// 첫 수마다: 무조건 이기는 수 · 패로 이기는 수
function classify(p) {
  const P = LD.parse(p), D = +process.env.LD_MAXD || 40, opp = 3 - USER, Sv = SolverFor(p);
  const strict = Sv(P, D, { koFree: opp }), koS = Sv(P, D, { koFree: USER });
  const res = { strict: [], ko: [], wrong: 0 };
  for (const i of P.region) {
    const r = LD.play(P.board, i, USER, -1); if (!r) continue;
    if (strict.userWinsAfter(r.board, USER, r.ko)) res.strict.push(i);
    else if (koS.userWinsAfter(r.board, USER, r.ko)) res.ko.push(i);
    else res.wrong++;
  }
  return res;
}
module.exports = { build, mainLine, classify, SolverFor };

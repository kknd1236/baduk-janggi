#!/usr/bin/env node
/* 끝내기 문제 풀이 나무 만들기
   node docs/baduk/tools/build_yose.js            → docs/hall/yose_data.js 를 새로 쓴다
   node docs/baduk/tools/build_yose.js --report   → 쓰지 않고 문제마다 정답 · 값만 보여 준다
   node docs/baduk/tools/build_yose.js --src 파일  → 다른 문제 목록으로(시험용)

   문제는 yose_src.js(merge_yose.js 가 find_yose.js 결과로 씀). 사람(흑)이 먼저 둔다.
   정답 = 끝까지 읽어(yose_solver.js) 「흑 − 백」 최종 집 차이를 가장 크게 지키는 수. 틀린 수는 몇 집 손해인지와 백의 응수.
   검산: 다툼 자리를 한 칸 넓혀(정해진 집 가장자리도 둘 수 있게) 다시 읽어도 흑 먼저 · 백 먼저 값과 첫 수 정답이 같아야 싣는다.
   나무: 흑 차례마다 「맞는 수 → 백 응수 → 다음 흑 차례」, 「틀린 수 → { r: 백 응수, d: 손해 집 수 }」.
   흑 먼저 · 백 먼저 값이 같아지면(남은 곳이 공배뿐) 끝. */
"use strict";
const path = require("path"), fs = require("fs");
const Y = require("./yose_solver.js");

const MAX_USER = 6, MAX_NODES = 400;
const NUM = ["영", "한", "두", "세", "네", "다섯", "여섯", "일곱", "여덟", "아홉", "열", "열한", "열두", "열세", "열네", "열다섯", "열여섯", "열일곱", "열여덟", "열아홉", "스무"];

function solve(rows, widen, budget) {
  const P = Y.parse(rows, { widen }), G = Y.Game(P), S = Y.Solver(G, { budget });
  return { P, G, S };
}
const settled = (S, b, ko) => S.V(b, 1, 0, ko) === S.V(b, 2, 0, ko);

// 흑 차례의 모든 수 값 · 최선
function rate(G, S, b, ko) {
  const vals = [];
  for (const i of G.spots) { const v = S.after(b, 1, i, ko); if (v != null) vals.push({ i, v }); }
  const best = Math.max(S.V(b, 1, 0, ko), ...vals.map(x => x.v));
  return { vals, best };
}
// 백 응수: 손 빼도(쉼) 손해가 없으면 손 뺌(null), 아니면 최선 가운데 흑이 방금 둔 곳에 가까운 수
function whiteReply(G, S, b, ko, near) {
  const { list } = S.bestMoves(b, 2, ko);
  if (list.includes(null)) return null;
  const moves = list.filter(x => x != null);
  if (!moves.length) return null;
  const d = i => near == null ? 0 : Math.abs(i % G.W - near % G.W) + Math.abs(((i / G.W) | 0) - ((near / G.W) | 0));
  moves.sort((a, z) => d(a) - d(z) || a - z);
  return moves[0];
}

function analyze(p, opts) {
  const budget = (opts && opts.budget) || 2e6;
  const { P, G, S } = solve(p.rows, 0, budget);
  const b0 = P.board, vB = S.V(b0, 1, 0, -1), vW = S.V(b0, 2, 0, -1);
  let nodes = 0;
  function node(b, ko, depth) {
    if (++nodes > MAX_NODES) throw new Error("나무가 너무 큼");
    const n = { ok: {}, no: {} };
    const { vals, best } = rate(G, S, b, ko);
    for (const { i, v } of vals) {
      const r = G.play(b, i, 1, ko);
      if (v === best) {
        if (depth >= MAX_USER || settled(S, r.board, r.ko)) { n.ok[i] = { end: 1 }; continue; }
        const w = whiteReply(G, S, r.board, r.ko, i);
        if (w == null) { n.ok[i] = { r: null, next: node(r.board, -1, depth + 1) }; continue; }
        const r2 = G.play(r.board, w, 2, r.ko);
        if (settled(S, r2.board, r2.ko)) { n.ok[i] = { r: w, end: 1 }; continue; }
        n.ok[i] = { r: w, next: node(r2.board, r2.ko, depth + 1) };
      } else {
        n.no[i] = { r: whiteReply(G, S, r.board, r.ko, i), d: best - v };
        if (lineLeaks({ G, S }, r.board, 2, r.ko)) n.no[i].a = 1;
      }
    }
    return n;
  }
  const tree = node(b0, -1, 1);
  // 주된 수순의 흑 수 · 첫 수 정답
  let U = 0; for (let n = tree; n;) { const k = Object.keys(n.ok)[0]; if (k == null) break; U++; const e = n.ok[k]; if (e.end) break; n = e.next; }
  const firsts = Object.keys(tree.ok).map(Number), wrongs = Object.values(tree.no);
  const pb = S.playout(b0, 1, -1), pw = S.playout(b0, 2, -1);
  // 선수 · 후수: 둔 뒤 상대가 받지 않으면 다시 둘 곳이 이 수만큼 큰가
  const m = firsts[0], rB = m != null ? G.play(b0, m, 1, -1) : null;
  const followB = rB ? S.V(rB.board, 1, 1, -1) - S.V(rB.board, 2, 0, rB.ko) : 0; // 백이 쉬면 흑이 더 얻는 집
  const mw = pw.seq[0], rW = mw != null ? G.play(b0, mw, 2, -1) : null;
  const followW = rW ? S.V(rW.board, 1, 0, rW.ko) - S.V(rW.board, 2, 1, -1) : 0; // 흑이 쉬면 백이 더 얻는 집
  const swing = vB - vW;
  const info = {
    swing, U, firsts, minLoss: wrongs.length ? Math.min(...wrongs.map(x => x.d)) : 0, wrongN: wrongs.length,
    bSente: followB >= swing && followB > 0, wSente: followW >= swing && followW > 0, followB, followW,
    bFirst: { black: pb.black, white: pb.white }, wFirst: { black: pw.black, white: pw.white },
    loops: S.loops, states: S.count, nodes, open: G.spots.filter(i => !b0[i]).length
  };
  return { P, G, S, tree, info, vB, vW };
}

/* 검산 ① 닫힘: 흑이 먼저 · 백이 먼저 둔 최선 수순과 흑의 맞는 첫 수마다의 최선 수순을 끝까지 따라가는 동안
   어느 돌도 상대의 정해진 집(,)에 맞닿지 않아야 한다 — 닿으면 「그 집 안에는 두지 않는다」는 모형이 실전과 어긋날 수 있다.
   틀린 첫 수의 수순이 닿으면 그 수의 손해 집 수는 화면에 숫자로 쓰지 않는다(나무의 a: 1). */
function lineLeaks(res, b, t, ko) {
  const { G, S } = res;
  const leak = b => { for (let i = 0; i < b.length; i++) if (b[i] && G.NB[i].some(j => !b[j] && G.fixed[j] > 0 && G.fixed[j] !== b[i])) return true; return false; };
  if (leak(b)) return true;
  const po = S.playout(b, t, ko);
  for (const i of po.seq) {
    if (i == null) { t = 3 - t; ko = -1; continue; }
    const r = G.play(b, i, t, ko); b = r.board; ko = r.ko; t = 3 - t;
    if (leak(b)) return true;
  }
  return false;
}
function sealed(res) {
  const { G, P } = res, b0 = P.board;
  if (lineLeaks(res, b0, 1, -1) || lineLeaks(res, b0, 2, -1)) return false;
  for (const i of res.info.firsts) { const r = G.play(b0, i, 1, -1); if (lineLeaks(res, r.board, 2, r.ko)) return false; }
  return true;
}
// 검산 ② 넓혀 읽기(느림, WIDE=1 일 때만): 다툼 자리를 한 칸 넓혀도 흑 먼저 · 백 먼저 값과 첫 수 정답이 같은가
function verifyWide(p, res, budget) {
  const { P, G, S } = solve(p.rows, 1, budget || 4e6), b = P.board;
  const vB = S.V(b, 1, 0, -1), vW = S.V(b, 2, 0, -1);
  if (vB !== res.vB || vW !== res.vW) return false;
  const { vals, best } = rate(G, S, b, -1);
  const f = vals.filter(x => x.v === best).map(x => x.i).sort((a, z) => a - z);
  return f.join() === res.info.firsts.slice().sort((a, z) => a - z).join();
}

/* 검산 ③ 따낸 돌 한도: 읽다가 한도(10)에 닿은 적이 있으면 한도 16 으로 처음부터 다시 읽어
   흑 먼저 · 백 먼저 값, 흑의 모든 첫 수 값, 흑 먼저 최선 수순이 똑같아야 한다. */
function verifyCap(p, res, budget) {
  const P = Y.parse(p.rows), G = Y.Game(P), S = Y.Solver(G, { budget: budget || 6e6, cap: 16 }), b = P.board;
  if (S.V(b, 1, 0, -1) !== res.vB || S.V(b, 2, 0, -1) !== res.vW) return false;
  for (const i of G.spots) { const a = S.after(b, 1, i, -1), z = res.S.after(b, 1, i, -1); if (a !== z) return false; }
  return S.playout(b, 1, -1).seq.join() === res.S.playout(b, 1, -1).seq.join();
}
function verify(p, res, budget) {
  if (!sealed(res)) return false;
  if (res.info.loops) { try { if (!verifyCap(p, res, budget && budget * 2)) return false; } catch (e) { return false; } }
  return !process.env.WIDE || verifyWide(p, res, budget);
}

// 정답 · 오답 글(계산값으로)
function texts(info) {
  const { swing, bSente, wSente, followB, bFirst, wFirst } = info;
  const kind = bSente && wSente ? "양선수" : bSente ? "흑 선수" : wSente ? "역끝내기" : "후수";
  const tail = bSente && wSente ? ` 흑의 첫 수는 선수(백이 받지 않으면 흑이 ${followB}집을 더 냄)이고, 백이 먼저 두어도 백의 선수 — 서로 먼저 차지해야 할 양선수 자리입니다.`
    : bSente ? ` 흑의 첫 수는 선수입니다 — 백이 받지 않으면 흑이 ${followB}집을 더 냅니다.`
    : wSente ? ` 백이 먼저 두면 백의 선수가 되는 자리를 흑이 먼저 막는 역끝내기입니다.` : " 흑이 두고 나면 백이 손을 빼도 되는 후수 끝내기입니다.";
  const ok = `정답! 끝까지 세면 흑이 먼저 둘 때 흑 ${bFirst.black}집 · 백 ${bFirst.white}집, 백이 먼저 둘 때 흑 ${wFirst.black}집 · 백 ${wFirst.white}집 — 먼저 두는 쪽이 ${swing}집 이득(출입 ${swing}집).` + tail;
  return { ok, kind };
}

if (require.main === module) {
  const args = process.argv.slice(2), report = args.includes("--report");
  const si = args.indexOf("--src");
  const src = si >= 0 ? path.resolve(args[si + 1]) : path.join(__dirname, "yose_src.js");
  const OUT = path.join(__dirname, "../../hall/yose_data.js");
  /* 뺀 문제(2026-11-28 KataGo 재검증): 정해진 집(,)이 실제로는 정해지지 않아 한쪽 무리가 잡히는 모양 — 끝내기 문제가 아니다.
     KataGo 가 정해진 집을 메운 판 · 빈 판 두 가지로 모두 그렇게 봄. id 는 비워 두고(다시 쓰지 않음) 빌드에서만 뺀다. */
  const DROP = {
    yb3: "아래 백 무리(2선 다섯 점, 끊긴 곳 있음)를 흑이 먼저 두면 잡음 — KataGo 흑 먼저 +36(우리 +13)",
    yb12: "오른쪽 흑 무리를 백이 먼저 두면 잡음 — KataGo 백 먼저 −26(우리 −6)",
    // 2026-11-29 KataGo 재검증(yc1~yd70, visits 64): 값이 4집 넘게 어긋나거나 다른 수가 3집 넘게 나은 31문제
    ...require("./check_results/yose_drop.json"),
  };
  const problems = require(src).filter(p => { if (DROP[p.id]) { console.log(p.id, "뺌:", DROP[p.id]); return false; } return true; }), out = [];
  let bad = 0;
  for (const p of problems) {
    const t0 = Date.now();
    let res;
    try { res = analyze(p, { budget: +process.env.BUDGET || 6e6 }); } catch (e) { console.log(p.id, "오류:", e.message); bad++; continue; }
    const ok2 = verify(p, res, +process.env.BUDGET || 6e6);
    if (!ok2) console.log("  검산 실패:", sealed(res) ? "" : "정해진 집이 상대 돌과 닿음", res.info.loops ? "따낸 돌 한도 10 · 16 결과 다름" : "");
    const W = res.P.W, nm = i => i == null ? "쉼" : (i % W) + "," + ((i / W) | 0);
    console.log(`${p.id.padEnd(6)} ${p.level} ${p.rows[0].length}×${p.rows.length} 출입${res.info.swing} 흑${res.info.U}수 정답[${res.info.firsts.map(nm).join(" ")}] 최소손해${res.info.minLoss} 검산${ok2 ? "같음" : "다름!"} (${res.info.nodes}마디 ${Date.now() - t0}ms)`);
    if (!ok2 || !res.info.firsts.length) { bad++; continue; }
    const t = texts(res.info);
    out.push({
      id: p.id, level: p.level, title: p.title, rows: p.rows,
      ok: t.ok, kind: t.kind, swing: res.info.swing, U: res.info.U,
      no: "더 큰 곳이 있습니다. 두 쪽이 서로 먼저 두면 몇 집씩 달라지는지(출입) 견주어 보세요.",
      tree: res.tree
    });
  }
  console.log(`${out.length}문제 · 버림 ${bad}`);
  if (!report) {
    fs.writeFileSync(OUT, "/* 만든 파일 — 손대지 말 것. docs/baduk/tools/build_yose.js 가 yose_src.js 로 만든다. */\nwindow.YOSE = " + JSON.stringify(out) + ";\n");
    console.log("→", path.relative(process.cwd(), OUT));
  }
}
module.exports = { analyze, verify, sealed, verifyWide, texts, solve };

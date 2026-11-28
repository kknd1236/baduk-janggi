#!/usr/bin/env node
/* 장기 기보 서고 자료 만들기 — Fairy-Stockfish 다리(fsf_bridge.py, 127.0.0.1:8779)가 켜져 있어야 한다.
   1) 시범 대국: FSF 끼리(상차림 · 세기를 판마다 바꿈) 끝까지 둔다. 규칙 · 판정은 대국실과 같은 janggi_ai.js.
   2) 교재 예시 판: 브라우저 할아버지 AI(janggi_ai.js) 4단계 대 2단계 — 교재 07장 「대국 따라 하기」 연습용.
   3) 분석: 수마다 FSF(최강, 한 자리 ANALYSE_MS)로 형세 점수와 권하는 수를 받아, 초 기준 형세 %(0~100)와 승부처를 남긴다.
   공개 기보(출처가 분명한 실전 기보)는 아직 넣지 않았다 — 화면에 그렇게 밝힌다.

   node docs/janggi/tools/build_janggi_library.js        → docs/hall/janggi_library_data.js */
"use strict";
const path = require("path"), fs = require("fs");
const AI = require(path.join(__dirname, "../../hall/janggi_ai.js"));
const BR = process.env.BRIDGE || "http://127.0.0.1:8779";
const OUT = path.join(__dirname, "../../hall/janggi_library_data.js");
const ANALYSE_MS = +process.env.ANALYSE_MS || 400;

const post = (p, body) => fetch(BR + p, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).then(r => r.json());
const GAMES = [
  { id: "fsf1", kind: "fsf", sets: { cho: "마상마상", han: "마상마상" }, skill: { cho: 20, han: 20 }, ms: 700, title: "같은 상차림, 최강끼리", about: "두 편 모두 마상마상으로 차리고 Fairy-Stockfish 최강끼리 둔 판. 처음 판 짜기와 가운데 싸움을 보기 좋아요." },
  { id: "fsf2", kind: "fsf", sets: { cho: "상마상마", han: "마상상마" }, skill: { cho: 20, han: 20 }, ms: 700, title: "상마상마 대 마상상마", about: "초는 상마상마, 한은 상 둘을 가운데로 모은 마상상마. 상차림이 다르면 판이 어떻게 달라지는지 보세요." },
  { id: "fsf3", kind: "fsf", sets: { cho: "마상상마", han: "상마마상" }, skill: { cho: 20, han: 12 }, ms: 600, title: "최강 대 보통", about: "초는 최강, 한은 한 단계 낮춘 세기로 둔 판. 센 쪽이 작은 이득을 어떻게 키워 가는지 보여 줘요." },
  { id: "fsf4", kind: "fsf", sets: { cho: "상마마상", han: "상마상마" }, skill: { cho: 10, han: 20 }, ms: 600, title: "한이 이기는 판", about: "이번엔 한이 더 세게 둔 판. 나중에 두는 한도 덤 1.5를 받고 잘 두면 이길 수 있어요." },
  { id: "ex1", kind: "ai", sets: { cho: "마상마상", han: "마상마상" }, levels: { cho: 4, han: 2 }, title: "교재 예시 — 할아버지 대 동네 꼬마", about: "교재 07장 연습용으로 이 방에서 만든 판. 대국실 할아버지 4단계(초)가 2단계(한)를 상대로 둔 판이라, 2단계가 어디서 실수하는지 찾기 좋아요." }
];

function rnd(s) { return () => { s = (s + 0x6D2B79F5) | 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const toPct = a => a.mate != null ? (a.mate > 0 ? 100 : 0) : Math.round(1000 / (1 + Math.exp(-a.cp / 250))) / 10; // 둘 차례 기준 %

async function playGame(g, gi) {
  let st = AI.newState(g.sets.cho, g.sets.han), end = null;
  const moves = [], keys = [AI.key(st)], R = rnd(gi * 977 + 13);
  while (!end && moves.length < AI.LIMIT) {
    let m;
    const ok = AI.allowedMoves(st, "score", keys);
    if (g.kind === "fsf") {
      const body = { fen: AI.toFen(st), skill: g.skill[st.side], movetime: g.ms };
      if (ok.length < AI.legalMoves(st, "score").length) body.searchmoves = ok.map(x => AI.toUci(st, x));
      m = AI.fromUci(st, (await post("/bestmove", body)).move);
      if (!ok.includes(m)) throw new Error("이상한 수 " + m);
    } else m = AI.think(st, g.levels[st.side], { bik: "score", history: keys, random: R }).move;
    const r = AI.play(st, m, "score");
    moves.push(m); st = r.st; end = r.end; keys.push(AI.key(st));
  }
  return { moves, end };
}

async function analyse(g, moves) {
  let st = AI.newState(g.sets.cho, g.sets.han);
  const wr = [], best = [], states = [st];
  for (let i = 0; i <= moves.length; i++) {
    const a = await post("/analyse", { fen: AI.toFen(st), movetime: ANALYSE_MS });
    const p = toPct(a);
    wr.push(st.side === "cho" ? p : Math.round((100 - p) * 10) / 10);
    const bm = AI.fromUci(st, a.move);
    best.push(bm != null && AI.legalMoves(st, "score").includes(bm) ? AI.notation(st.B, bm, st.side) : null);
    if (i < moves.length) { st = AI.play(st, moves[i], "score").st; states.push(st); }
    if (i % 20 === 0) process.stdout.write(".");
  }
  return { wr, best, states };
}

// 승부처: 둔 쪽 형세가 많이 떨어진 수 가운데 큰 것 4개(서로 10수 넘게 떨어진 것). 15점 넘는 것이 없으면 8점까지 낮춰 본다
function turningPoints(moves, wr, best, states) {
  const cand = [];
  for (let k = 1; k < wr.length; k++) {
    const side = states[k - 1].side, drop = side === "cho" ? wr[k - 1] - wr[k] : wr[k] - wr[k - 1];
    if (drop >= 8) cand.push([drop, k]);
  }
  if (cand.some(([d]) => d >= 15)) cand.splice(0, cand.length, ...cand.filter(([d]) => d >= 15));
  cand.sort((a, b) => b[0] - a[0]);
  const pick = [];
  cand.forEach(([d, k]) => { if (pick.length < 4 && pick.every(([, j]) => Math.abs(j - k) > 10)) pick.push([d, k]); });
  const notes = {};
  pick.forEach(([d, k]) => {
    const s0 = states[k - 1], side = s0.side, me = side === "cho" ? [wr[k - 1], wr[k]] : [100 - wr[k - 1], 100 - wr[k]];
    const name = side === "cho" ? "초" : "한", played = AI.notation(s0.B, moves[k - 1], side);
    notes[k] = `${name} ${k}수 ${played} — 승부처. Fairy-Stockfish 로 보면 이 수 뒤 ${name}의 형세가 ${Math.round(me[0])}% → ${Math.round(me[1])}%로 떨어졌어요.` +
      (best[k - 1] && best[k - 1] !== played ? ` 엔진은 ${best[k - 1]} 를 더 낫게 봤어요.` : "") + " 상대가 이 틈을 어떻게 파고드는지 이어서 보세요.";
  });
  return notes;
}

function endNotes(g, moves, states, notes, end) {
  notes[1] = notes[1] || `첫 수 ${AI.notation(states[0].B, moves[0], "cho")}. 초 ${g.sets.cho} · 한 ${g.sets.han}.`;
  const last = moves.length, P = AI.points(states[last].B);
  notes[last] = notes[last] || `마지막 수 — ${end.winner ? (end.winner === "cho" ? "초" : "한") + " 승(" + end.why + ")" : "비김(" + end.why + ")"}. 남은 점수 초 ${P.cho} · 한 ${P.han}.`;
  return notes;
}
// NOTES_ONLY=1: 다시 두지 않고, 이미 만든 자료의 wr · best 로 승부처 해설만 다시 붙인다
if (process.env.NOTES_ONLY) {
  global.window = {}; require(OUT); const data = global.window.JANGGI_LIBRARY;
  data.forEach(d => {
    let st = AI.newState(d.sets.cho, d.sets.han), end = null; const states = [st];
    for (const m of d.moves) { const r = AI.play(st, m, "score"); st = r.st; end = r.end; states.push(st); }
    d.notes = endNotes(d, d.moves, states, turningPoints(d.moves, d.wr, d.best, states), end || { winner: null, why: "?" });
    console.log(d.id, "해설", Object.keys(d.notes).join(","));
  });
  fs.writeFileSync(OUT, fs.readFileSync(OUT, "utf8").replace(/window\.JANGGI_LIBRARY = [\s\S]*$/, "window.JANGGI_LIBRARY = " + JSON.stringify(data) + ";\n"));
  process.exit(0);
}

(async () => {
  const st = await fetch(BR + "/status").then(r => r.json()).catch(() => null);
  if (!st || st.state !== "ready") { console.error("다리가 안 켜져 있어요:", BR); process.exit(1); }
  const out = [];
  for (let gi = 0; gi < GAMES.length; gi++) {
    const g = GAMES[gi];
    process.stdout.write(g.id + " 두는 중 ");
    const { moves, end } = await playGame(g, gi);
    process.stdout.write(moves.length + "수 " + (end ? (end.winner ? (end.winner === "cho" ? "초" : "한") + " 승 " + end.why : "비김 " + end.why) : "?") + " · 분석 ");
    const { wr, best, states } = await analyse(g, moves);
    const notes = turningPoints(moves, wr, best, states);
    endNotes(g, moves, states, notes, end);
    const last = moves.length;
    const who = s => g.kind === "fsf" ? `Fairy-Stockfish ${({ 20: "최강", 12: "보통", 10: "보통" })[g.skill[s]] || "skill " + g.skill[s]}` : AI.LEVELS[g.levels[s]].name + "(" + g.levels[s] + "단계)";
    out.push({ id: g.id, kind: g.kind, title: g.title, about: g.about, sets: g.sets,
      players: `초 ${who("cho")} · 한 ${who("han")}`,
      result: `${end.winner ? (end.winner === "cho" ? "초" : "한") + " 승 — " + end.why : "비김 — " + end.why} · ${last}수`,
      where: g.kind === "fsf" ? `시범 대국 — 이 PC 에서 Fairy-Stockfish 14 LB 끼리 둠(한 수 ${g.ms / 1000}초), ${new Date().toISOString().slice(0, 10)}` : `교재 예시 판 — 이 방에서 브라우저 할아버지 AI 로 만듦, ${new Date().toISOString().slice(0, 10)}`,
      moves, notes, wr, best });
    console.log(" 승부처 " + Object.keys(notes).length);
  }
  fs.writeFileSync(OUT, "/* 만든 파일 — docs/janggi/tools/build_janggi_library.js 가 씀(손으로 고치지 말 것).\n   시범 대국(Fairy-Stockfish 끼리) · 교재 예시 판. wr = 수마다 초의 형세 %(Fairy-Stockfish 분석), best = 그 자리에서 엔진이 권한 수. */\nwindow.JANGGI_LIBRARY = " + JSON.stringify(out) + ";\n");
  console.log("→ docs/hall/janggi_library_data.js", out.length + "판");
})();

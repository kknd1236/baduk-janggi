/* 장기 AI 세기 재기 — 할아버지 AI(janggi_ai.js 1~4단계)와 Fairy-Stockfish(Skill Level 0~20)를 흑백(초 · 한) 번갈아 둔다.
     node docs/janggi/tools/janggi_match.js [판 수=6] [가=g3] [나=f0:300] [빅장=score] [검사]
   선수 표기: g1~g4 = 할아버지 단계(대국실과 같은 think), f<skill>:<ms> = FSF Skill Level · 한 수 시간(ms) — 대국실 「약하게」 f4:300 · 「보통」 f8:600 · 「최강」 f20:1500.
     o1~o4 = 옛 할아버지(환경 변수 JANGGI_OLD_AI = 옛 janggi_ai.js 경로, 고치기 전과 견줄 때).
   「검사」를 붙이면 둔 수마다 깊이 2 + 잡고 잡히기로 모든 수를 읽어, 가장 좋은 수보다 2.5점(상 하나쯤) 넘게 손해 본 수를 「헛수」로, 1점 넘게 손해 본 수도 따로 센다
   (공짜로 말 내주기 · 잡을 수 있는 큰 말 두고 딴 수 같은 것). 선수마다 헛수 수 / 둔 수 를 끝에 찍음.
   상차림은 판마다 네 가지 가운데 고르게 돌림(같은 판 번호면 같음). 끝: 궁 잡음 · 외통 · 빅장 · 200수 점수(대국실 규칙 그대로). */
"use strict";
const path = require("path"), cp = require("child_process"), fs = require("fs");
const ROOT = path.resolve(__dirname, "..", "..", "..");
const AI = require(path.join(ROOT, "docs", "hall", "janggi_ai.js"));
const OLD = process.env.JANGGI_OLD_AI ? require(path.resolve(process.env.JANGGI_OLD_AI)) : null;
const argv = process.argv.slice(2), CHECK = argv.includes("검사"), args = argv.filter(a => a !== "검사");
const games = +(args[0] || 6), A = args[1] || "g3", Bp = args[2] || "f4:300", bik = args[3] || "score";
const ENG = path.join(ROOT, "engine", "fairy-stockfish");

let fsf = null, out = "";
function fsfStart() {
  const exe = fs.readdirSync(ENG).find(n => /largeboard.*\.exe$/i.test(n));
  fsf = cp.spawn(path.join(ENG, exe), [], { cwd: ENG });
  fsf.stdout.on("data", d => { out += String(d).replace(/\r/g, ""); });
  fsf.stdin.write("uci\nsetoption name UCI_Variant value janggi\nsetoption name Threads value 1\nisready\n");
}
function waitFor(re, from) {
  return new Promise(res => { const iv = setInterval(() => { const m = re.exec(out.slice(from)); if (m) { clearInterval(iv); res(m); } }, 5); });
}
async function fsfMove(st, skill, ms, history) {
  const ok = AI.allowedMoves(st, bik, history);
  const only = ok.length < AI.legalMoves(st, bik).length ? " searchmoves " + ok.map(m => AI.toUci(st, m)).join(" ") : "";
  const from = out.length;
  fsf.stdin.write(`setoption name Skill Level value ${skill}\nposition fen ${AI.toFen(st)}\ngo movetime ${ms}${only}\n`);
  const m = await waitFor(/^bestmove (\S+)/m, from);
  const mv = AI.fromUci(st, m[1]);
  return mv != null && ok.includes(mv) ? mv : ok[0];
}
const parse = s => (s[0] === "g" || s[0] === "o" ? { kind: s[0], lv: +s.slice(1) } : { kind: "f", skill: +s.slice(1).split(":")[0], ms: +(s.split(":")[1] || 500) });
const P = { A: parse(A), B: parse(Bp) };
async function move(p, st, history) {
  if (p.kind === "g") return AI.think(st, p.lv, { bik, history }).move;
  if (p.kind === "o") return OLD.think(st, p.lv, { bik, history }).move;
  return fsfMove(st, p.skill, p.ms, history);
}

(async () => {
  if (P.A.kind === "f" || P.B.kind === "f") { fsfStart(); await waitFor(/readyok/, 0); }
  const sets = Object.keys(AI.SETUPS);
  let aw = 0, bw = 0, dr = 0;
  const bad = { 가: [0, 0, 0, 0], 나: [0, 0, 0, 0] }; // [헛수, 둔 수, 손해 합, 1점 넘는 손해]
  const loss = (st, m) => { // 가장 좋은 수보다 얼마나 손해(100 = 졸 반 개), 끝내기 점수는 30점으로 자름
    const sc = AI.scoreAll(st, 2, bik), cl = v => Math.max(-3000, Math.min(3000, v)), me = sc.find(o => o.m === m);
    return me ? cl(sc[0].v) - cl(me.v) : 0;
  };
  const t0 = Date.now();
  for (let k = 0; k < games; k++) {
    const aSide = k % 2 ? "han" : "cho";
    let st = AI.newState(sets[k % 4], sets[(k + 1 + ((k / 4) | 0)) % 4]);
    const history = [AI.key(st)];
    let end = null;
    while (!end) {
      const who = st.side === aSide ? P.A : P.B;
      const m = await move(who, st, history);
      if (m == null) { end = { winner: AI.other(st.side), why: "둘 수 없음" }; break; }
      if (CHECK && m !== -1) { const b = bad[who === P.A ? "가" : "나"], l = loss(st, m); b[1]++; b[2] += l; if (l > 250) b[0]++; if (l > 100) b[3]++; }
      const r = AI.play(st, m, bik);
      st = r.st; history.push(AI.key(st)); end = r.end;
    }
    const w = end.winner == null ? "무" : end.winner === aSide ? "가" : "나";
    if (w === "가") aw++; else if (w === "나") bw++; else dr++;
    console.log(`${k + 1}판 ${A}=${aSide === "cho" ? "초" : "한"} · ${st.ply}수 · ${end.why} → ${w === "무" ? "비김" : (w === "가" ? A : Bp) + " 승"} (${Math.round((Date.now() - t0) / 1000)}초)`);
  }
  console.log(`합계: ${A} ${aw}승 ${bw}패 ${dr}무 (상대 ${Bp}, 빅장 ${bik})`);
  if (CHECK) [["가", A], ["나", Bp]].forEach(([k, n]) => { const b = bad[k]; console.log(`헛수 ${n}: ${b[0]} / ${b[1]}수 (${(100 * b[0] / Math.max(1, b[1])).toFixed(1)}%) · 1점 넘는 손해 ${b[3]}수 · 한 수 평균 손해 ${(b[2] / Math.max(1, b[1]) / 100).toFixed(2)}점`); });
  if (fsf) fsf.stdin.write("quit\n");
})().catch(e => { console.error(e); if (fsf) fsf.kill(); process.exit(1); });

/* 브라우저 AI(작은 신경망, play_net.js) 기력 재기 — KataGo 사람 흉내 1단 · 2단과 번갈아 흑백을 바꿔 둔다.
     node docs/baduk/tools/katago_small_match.js [판 수=10] [rank=1d] [줄=19] [기보 폴더] [브라우저 AI 세기=full | 1d | 2d | "t=1.2,floor=0.03,open=30,t0=1"]
   KataGo 는 engine/katago(대국실과 같은 파일 · katago_play.cfg, 뜸 없이). 브라우저 AI 는 대국실과 같은 고르기(play_net.js 의 pick · LEVELS).
   끝: 둘 다 쉼 · KataGo 기권 · 450수. 결과는 KataGo 의 final_score(사석 판단 포함).
   이어 재기: 기보 폴더를 주면 이미 있는 판(같은 이름 SGF)은 건너뛰고 그 결과를 합계에 넣음(끊겨도 같은 명령으로 이어 감). */
"use strict";
const path = require("path"), fs = require("fs"), cp = require("child_process");
const ROOT = path.resolve(__dirname, "..", "..", "..");
const HALL = path.join(ROOT, "docs", "hall"), ENG = path.join(ROOT, "engine", "katago");
const G = require(path.join(HALL, "goban.js")), PN = require(path.join(HALL, "play_net.js"));
const games = +(process.argv[2] || 10), rank = process.argv[3] || "1d", N = +(process.argv[4] || 19);
const outDir = process.argv[5] && process.argv[5] !== "-" ? process.argv[5] : null;
const lvArg = process.argv[6] || "full";
const lv = /=/.test(lvArg) ? Object.fromEntries(lvArg.split(",").map(kv => { const [k, v] = kv.split("="); return [k, +v]; })) : lvArg;
if (outDir) fs.mkdirSync(outDir, { recursive: true });

const buf = fs.readFileSync(path.join(HALL, "play_net.bin"));
const net = new PN.Net(JSON.parse(fs.readFileSync(path.join(HALL, "play_net.json"), "utf8")), buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length));

const names = fs.readdirSync(ENG);
const normal = path.join(ENG, names.find(n => n.startsWith("kata1-") && n.endsWith(".bin.gz")));
const human = path.join(ENG, names.find(n => n.includes("human") && n.endsWith(".bin.gz")));
const kg = cp.spawn(path.join(ENG, "bin", "katago.exe"), ["gtp", "-model", normal, "-human-model", human, "-config", path.join(__dirname, "katago_play.cfg"),
  "-override-config", "delayMoveScale=0,delayMoveMax=0"], { cwd: ENG });
let out = "";
kg.stdout.on("data", d => { out += String(d).replace(/\r/g, ""); });
kg.stderr.on("data", () => {});
function gtp(c) {
  return new Promise((res, rej) => {
    const start = out.length; kg.stdin.write(c + "\n");
    const iv = setInterval(() => {
      const m = out.slice(start).match(/^([=?])([^]*?)\n\n/m);
      if (m) { clearInterval(iv); m[1] === "?" ? rej(new Error(c + " → " + m[2])) : res(m[2].trim()); }
    }, 5);
  });
}

function netMove(g) {
  const sn = g.snaps;
  const pos = { N, board: Array.from(g.board), ko: g.ko, toPlay: g.toPlay, komi: g.komi, setupB: g.setup.b.length, setupW: g.setup.w.length,
    moves: g.moves.map(m => ({ c: m.c, i: m.i })), prev: [sn[sn.length - 1], sn[sn.length - 2]].filter(Boolean).map(s => ({ board: Array.from(s.board), ko: s.ko })) };
  const f = PN.features(pos), r = net.policy(f.S, f.G, N);
  const cand = [];
  for (let i = 0; i < N * N; i++) if (g.legal(i)) cand.push([i, r.logits[i]]);
  cand.push([-1, r.pass]);
  return PN.pick(cand, g.moves.length, lv, null, { board: g.board, N, c: g.toPlay }).i;
}

(async () => {
  await gtp("boardsize " + N);
  let netWins = 0;
  const t0 = Date.now();
  const sgfName = k => path.join(outDir, `match_${rank}_${lvArg.replace(/[^\w.]+/g, "_")}_${k + 1}.sgf`);
  for (let k = 0; k < games; k++) {
    const netColor = k % 2 ? 2 : 1, g = new G.Game({ size: N, komi: 6.5 });
    if (outDir && fs.existsSync(sgfName(k))) {             // 이미 잰 판
      const re = (fs.readFileSync(sgfName(k), "utf8").match(/RE\[([^\]]*)\]/) || [])[1] || "";
      const won = (re[0] === "B" ? 1 : 2) === netColor;
      if (won) netWins++;
      console.log(`${k + 1}판 (이미 잼) 브라우저AI ${netColor === 1 ? "흑" : "백"} · ${re} → ${won ? "브라우저AI 승" : "KataGo " + rank + " 승"}`);
      continue;
    }
    await gtp("clear_board"); await gtp("komi 6.5"); await gtp("kata-set-rules korean"); await gtp("kata-set-param humanSLProfile rank_" + rank);
    let result = null;
    while (!result) {
      const c = g.toPlay, C = c === 1 ? "B" : "W";
      if (c === netColor) {
        const i = netMove(g);
        if (i < 0) g.pass(); else g.play(i);
        await gtp(`play ${C} ${G.toGTP(i, N)}`);
      } else {
        const mv = await gtp("genmove " + C), i = G.fromGTP(mv, N);
        if (i === -2) { result = (c === 1 ? "W" : "B") + "+R"; break; }
        if (i === -1) g.pass(); else if (g.play(i).err) g.play(i, true);
      }
      if (g.passes >= 2 || g.moves.length >= 450) result = await gtp("final_score");
    }
    const winner = result[0] === "B" ? 1 : 2, won = winner === netColor;
    if (won) netWins++;
    console.log(`${k + 1}판 브라우저AI ${netColor === 1 ? "흑" : "백"} · ${g.moves.length}수 · ${result} → ${won ? "브라우저AI 승" : "KataGo " + rank + " 승"} (${Math.round((Date.now() - t0) / 1000)}초)`);
    if (outDir) {
      g.over = { how: "resign", winner, text: result };
      fs.writeFileSync(sgfName(k), g.toSGF({ black: netColor === 1 ? "브라우저AI" : "KataGo " + rank, white: netColor === 2 ? "브라우저AI" : "KataGo " + rank }).replace(/RE\[[^\]]*\]/, `RE[${result}]`));
    }
  }
  console.log(`합계: 브라우저AI ${netWins}승 ${games - netWins}패 (KataGo 사람 흉내 ${rank}, ${N}줄 호선 덤 6.5, 브라우저 AI 세기 ${lvArg})`);
  kg.stdin.write("quit\n");
})().catch(e => { console.error(e); kg.kill(); process.exit(1); });

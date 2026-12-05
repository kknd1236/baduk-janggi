/* 급수 맞추기 대국 — 두 AI 를 흑백 번갈아 두게 하고 승패를 센다(2026-12-06, QA v0.4.16 긴급 「같은 급수 기력」).
     node docs/baduk/tools/rank_match.js <판 수> <줄> <A> <B> [기보 폴더|-] [덤=6.5]
   A · B 모양:
     net:5d                         브라우저 AI(play_net.js 의 LEVELS["5d"]) — 대국실과 같은 고르기
     net:slip=0.5,k=3,floor=0.1      브라우저 AI 값 직접 · net:5d:area=0 = 그 급수 값에 덧씀(area=0: 처음 30수를 판 크기와 무관하게 — 12-06 전 방식)
     kg:1d                          KataGo 사람 흉내 1단 — 다리(katago_bridge.py)와 같은 값을 수마다 kata-set-param 으로
     kg:1d:maxVisits=200,humanSLChosenMovePiklLambda=0.5   위에 값을 덧씀
     kg:1d:small                    다리의 작은 판 보정값(SMALL_BOOST)을 씀 — 판 크기에 맞춰
   A 가 홀수 번째 판(1 · 3 · …)에 흑. 끝: 둘 다 쉼 · 기권 · 줄×줄×4 수. 결과는 KataGo final_score(사석 판단 포함).
   KataGo 는 engine/katago(뜸 없이). 기보 폴더를 주면 이미 있는 판은 건너뛰고 합계에 넣음. */
"use strict";
const path = require("path"), fs = require("fs"), cp = require("child_process");
const ROOT = path.resolve(__dirname, "..", "..", "..");
const HALL = path.join(ROOT, "docs", "hall"), ENG = path.join(ROOT, "engine", "katago");
const G = require(path.join(HALL, "goban.js")), PN = require(path.join(HALL, "play_net.js"));
const RM = require(path.join(__dirname, "rank_params.js"));
const [games, N] = [+(process.argv[2] || 12), +(process.argv[3] || 9)];
const specA = process.argv[4] || "net:5d", specB = process.argv[5] || "kg:5d";
const outDir = process.argv[6] && process.argv[6] !== "-" ? process.argv[6] : null;
const KOMI = +(process.argv[7] || 6.5);
if (outDir) fs.mkdirSync(outDir, { recursive: true });

function parseSide(s) {
  const [kind, a, b] = s.split(":");
  const kv = t => Object.fromEntries(t.split(",").map(x => { const [k, v] = x.split("="); return [k, +v]; }));
  if (kind === "net") return { kind, lv: !b && !/=/.test(a) ? a : Object.assign({}, /=/.test(a) ? kv(a) : PN.LEVELS[a], (PN.LEVELS_N[N] || {})[a] || {}, b ? kv(b) : {}), name: "브라우저 " + a + (b ? ":" + b : "") };
  const over = b === "small" ? "small" : b ? Object.fromEntries(b.split(",").map(kv => kv.split("="))) : null;
  return { kind: "kg", rank: a, over, name: "KataGo " + a + (b ? ":" + b : "") };
}
const A = parseSide(specA), B = parseSide(specB);

const buf = fs.readFileSync(path.join(HALL, "play_net.bin"));
const net = new PN.Net(JSON.parse(fs.readFileSync(path.join(HALL, "play_net.json"), "utf8")), buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length));

const names = fs.readdirSync(ENG);
const normal = path.join(ENG, names.find(n => n.startsWith("kata1-b18") && n.endsWith(".bin.gz")));
const human = path.join(ENG, names.find(n => n.includes("human") && n.endsWith(".bin.gz")));
const kg = cp.spawn(path.join(ENG, "bin", "katago.exe"), ["gtp", "-model", normal, "-human-model", human, "-config", path.join(__dirname, "katago_play.cfg"),
  "-override-config", "delayMoveScale=0,delayMoveMax=0,logDir=,logToStderr=false"], { cwd: ENG });
let out = "";
kg.stdout.on("data", d => { out += String(d).replace(/\r/g, ""); });
kg.stderr.on("data", () => {});
function gtp(c) {
  return new Promise((res, rej) => {
    const start = out.length; kg.stdin.write(c + "\n");
    const iv = setInterval(() => {
      const m = out.slice(start).match(/^([=?])([^]*?)\n\n/m);
      if (m) { clearInterval(iv); m[1] === "?" ? rej(new Error(c + " → " + m[2])) : res(m[2].trim()); }
    }, 3);
  });
}

function netMove(g, lv) {
  const sn = g.snaps;
  const pos = { N, board: Array.from(g.board), ko: g.ko, toPlay: g.toPlay, komi: g.komi, setupB: g.setup.b.length, setupW: g.setup.w.length,
    moves: g.moves.map(m => ({ c: m.c, i: m.i })), prev: [sn[sn.length - 1], sn[sn.length - 2]].filter(Boolean).map(s => ({ board: Array.from(s.board), ko: s.ko })) };
  const f = PN.features(pos), r = net.policy(f.S, f.G, N);
  const cand = [];
  for (let i = 0; i < N * N; i++) if (g.legal(i)) cand.push([i, r.logits[i]]);
  cand.push([-1, r.pass]);
  return PN.pick(cand, g.moves.length, lv, null, { board: g.board, N, c: g.toPlay }).i;
}

async function kgMove(g, side) {
  const C = g.toPlay === 1 ? "B" : "W";
  const p = RM.params(side.rank, N, side.over === "small");
  if (side.over && side.over !== "small") Object.assign(p, side.over);
  for (const [k, v] of Object.entries(p)) await gtp(`kata-set-param ${k} ${v}`);
  return G.fromGTP(await gtp("genmove " + C), N);
}

(async () => {
  await gtp("boardsize " + N); await gtp("kata-set-rules korean");
  let aWins = 0, bWins = 0, blackWins = 0, margins = [];
  const t0 = Date.now();
  const tag = s => s.replace(/[^\w.]+/g, "_");
  const sgfName = k => path.join(outDir, `${N}x${N}_${tag(specA)}_vs_${tag(specB)}_${k + 1}.sgf`);
  for (let k = 0; k < games; k++) {
    const aColor = k % 2 ? 2 : 1;
    const sideOf = c => (c === aColor ? A : B);
    let result;
    if (outDir && fs.existsSync(sgfName(k))) {
      result = (fs.readFileSync(sgfName(k), "utf8").match(/RE\[([^\]]*)\]/) || [])[1] || "";
    } else {
      const g = new G.Game({ size: N, komi: KOMI });
      await gtp("clear_board"); await gtp("komi " + KOMI);
      result = null;
      while (!result) {
        const c = g.toPlay, C = c === 1 ? "B" : "W", s = sideOf(c);
        let i;
        if (s.kind === "net") {
          i = netMove(g, s.lv);
          await gtp(`play ${C} ${G.toGTP(i, N)}`);
        } else {
          i = await kgMove(g, s);
          if (i === -2) { result = (c === 1 ? "W" : "B") + "+R"; break; }
        }
        if (i === -1) g.pass(); else if (g.play(i).err) g.play(i, true);
        if (g.passes >= 2 || g.moves.length >= N * N * 4) result = await gtp("final_score");
      }
      if (outDir) {
        g.over = { how: "resign", winner: result[0] === "B" ? 1 : 2, text: result };
        fs.writeFileSync(sgfName(k), g.toSGF({ black: sideOf(1).name, white: sideOf(2).name }).replace(/RE\[[^\]]*\]/, `RE[${result}]`));
      }
      result += ` ${g.moves.length}수`;
    }
    const winner = result[0] === "B" ? 1 : 2;
    if (winner === 1) blackWins++;
    if (winner === aColor) aWins++; else bWins++;
    const m = /\+([\d.]+)/.exec(result); margins.push(m ? +m[1] : "R");
    console.log(`${k + 1}판 흑 ${sideOf(1).name} · 백 ${sideOf(2).name} · ${result} → ${winner === aColor ? "A" : "B"} 승 (${Math.round((Date.now() - t0) / 1000)}초)`);
  }
  console.log(`합계 ${N}줄 덤 ${KOMI}: A(${A.name}) ${aWins} · B(${B.name}) ${bWins} · 흑 ${blackWins}/${games}`);
  kg.stdin.write("quit\n");
})().catch(e => { console.error(e); kg.kill(); process.exit(1); });

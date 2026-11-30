// 「셈 교실」 실험실의 계산(hall/nori_school.js 의 Lab)을 많이 돌려 이론값과 견준다.  node sim_school.js [블랙잭 · 바카라 판수(백만)]
const { HALL, Hwatu, need } = require("./load.js");
const path = require("path");
const fs = require("fs");
const G = need("gostop_rules.js"); global.GoRules = G;
const AI = need("gostop_ai.js");
const S = need("seotda_ai.js");
const BJ = need("blackjack.js");
const BC = need("baccarat.js");
const Lab = need("nori_school.js");
let seed = 12345; const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;

// 브라우저에서 규칙을 꺼내는 방법(글로 읽어 돌리기)이 지금 놀이 파일에도 되는지
for (const f of ["blackjack.js", "baccarat.js"]) {
  const m = { exports: {} };
  new Function("module", "window", "document", fs.readFileSync(path.join(HALL, f), "utf8"))(m, undefined, undefined);
  console.log(f, "규칙 꺼내기", Object.keys(m.exports).length ? "됨" : "실패");
}
const N = (+process.argv[2] || 5) * 1e6;
function edge(name, play, theory) {
  let net = 0, sq = 0;
  for (let i = 0; i < N; i++) { const x = play(100) / 100; net += x; sq += x * x; }
  const m = net / N, se = Math.sqrt((sq / N - m * m) / N);
  console.log(name, "잃는 비율", (-m * 100).toFixed(3) + "% ±" + (2 * se * 100).toFixed(3), " 화면의 이론값", (theory * 100).toFixed(2) + "%");
}
for (const k of ["basic", "scared", "greedy"]) edge("블랙잭 " + k, Lab.bjPlayer(BJ, k, rnd), Lab.EDGE.bj[k]);
for (const k of ["banker", "player", "tie"]) edge("바카라 " + k, Lab.bcPlayer(BC, k, rnd), Lab.EDGE.bc[k]);

// 섯다: 1명 상대 승률이 놀이의 equity(이김 1 · 비김/재경기 0.5)와 같은지 190가지 모두
let bad = 0;
for (let i = 0; i < 20; i++) for (let j = i + 1; j < 20; j++) {
  const mine = [S.DECK[i], S.DECK[j]], o = Lab.seotdaOdds(S, mine, 1);
  if (o.n !== 153 || Math.abs((o.win + (o.tie + o.replay) / 2) / o.n - S.equity(mine)) > 1e-9) bad++;
}
console.log("섯다 승률 190가지 — 놀이의 equity 와 다른 것", bad);

// 두 배 걸기: 공평한 동전이면 평균 0 근처
let sum = 0, bust = 0, up = 0; const P = 20000;
for (let i = 0; i < P; i++) { const r = Lab.bettor({ start: 100000, base: 100, rounds: 1000, double: true, win: () => (rnd() < 0.5 ? 1 : -1) }); sum += r.money - 100000; if (r.bust) bust++; if (r.money > 100000) up++; }
console.log("두 배 걸기(동전, 10만 냥, 1000판) 평균", Math.round(sum / P), "딴 사람", (up / P * 100).toFixed(1) + "%", "빈털터리", (bust / P * 100).toFixed(1) + "%");

for (const mode of ["matgo", "gostop"]) {
  const list = []; let g = 0; const t = Date.now(); Math.random = rnd;
  while (list.length < 3000) { const r = Lab.goTrial(G, AI, Hwatu, mode, g++, rnd); if (r) list.push(r); }
  const c = (e, f = () => true) => { const a = list.filter(f); return (a.filter((x) => x.end === e).length / a.length * 100).toFixed(1) + "%"; };
  console.log(mode, "고", list.length, "판(", g, "판 침,", Date.now() - t, "ms ) 더 남", c("more"), "남이 남", c("other"), "나가리", c("nagari"),
    "| 남은 1~2", c("more", (x) => x.left <= 2), "3~4", c("more", (x) => x.left === 3 || x.left === 4), "5+", c("more", (x) => x.left >= 5));
}

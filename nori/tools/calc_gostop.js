// 고스톱 · 맞고: 앱 규칙 + 앱 상대(AI) 셋끼리 · 둘끼리 많이 쳐 본 통계(사람 판과는 다를 수 있음). node calc_gostop.js [판수]
const { need, Hwatu } = require("./load.js");
const G = need("gostop_rules.js") || global.GoRules;
global.GoRules = G;
const AI = need("gostop_ai.js") || global.GoAI;
let seed = 99; Math.random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const N = +process.argv[2] || 20000;
for (const mode of ["matgo", "gostop"]) {
  const n = mode === "matgo" ? 2 : 3;
  const st = { nagari: 0, chong: 0, win: Array(n).fill(0), pts: 0, pay: 0, pibak: 0, gwangbak: 0, go: 0, goWon: 0, goLost: 0, ppuk: 0, why: {} };
  let decided = 0;
  for (let g = 0; g < N; g++) {
    const dealer = g % n;
    const s = G.newGame({ mode, dealer, deck: shuffle(Hwatu.createDeck()) });
    const went = new Set();
    let guard = 0;
    while (s.phase !== "over" && guard++ < 500) {
      if (s.phase === "draw" || s.phase === "resolve") { for (const e of G.step(s)) if (e.word === "뻑") st.ppuk++; continue; }
      const a = AI.choose(s, AI.PROFILES[(s.turn + g) % 3]);
      if (a.type === "go") went.add(s.turn);
      G.apply(s, a);
    }
    const r = s.result;
    if (r.nagari) st.nagari++;
    else {
      decided++; st.win[(r.winner - dealer + n) % n]++;
      if (r.chongtong) st.chong++;
      else { st.pts += r.score.total; for (const it of r.score.items) { const k = it.label.replace(/ ?\d+장/, ""); st.why[k] = (st.why[k] || 0) + 1; } }
      st.pay += r.delta[r.winner];
      if (r.losers.some((l) => l.pibak)) st.pibak++;
      if (r.losers.some((l) => l.gwangbak)) st.gwangbak++;
    }
    for (const p of went) { st.go++; if (!r.nagari && r.winner === p) st.goWon++; else if (!r.nagari) st.goLost++; }
  }
  const pc = (a, b) => (a / b * 100).toFixed(1) + "%";
  console.log("==", mode, N, "판");
  console.log("나가리", pc(st.nagari, N), "총통", pc(st.chong, N), "자리별 승(선부터)", st.win.map((w) => pc(w, N)).join(" "));
  console.log("이긴 판 평균 점수(배수 전)", (st.pts / decided).toFixed(1), "받는 점(배수 뒤) 평균", (st.pay / decided).toFixed(1));
  console.log("피박 판", pc(st.pibak, decided), "광박 판", pc(st.gwangbak, decided), "한 판에 뻑", (st.ppuk / N).toFixed(2));
  console.log("고를 부른 사람 가운데: 결국 이김", pc(st.goWon, st.go), "남이 남(고박)", pc(st.goLost, st.go), "나가리", pc(st.go - st.goWon - st.goLost, st.go), "(" + st.go + "명)");
  console.log("이긴 판에서 그 점수 항목이 든 비율", Object.entries(st.why).sort((a, b) => b[1] - a[1]).map(([k, v]) => k + " " + pc(v, decided)).join(", "));
}

// AI 단계끼리 맞붙이기: node docs/omok/tools/match_ai.js [판 수] [규칙] [씨앗] [짝 "2-1,3-2"]
const R = require("../../hall/omok_rules.js"), AI = require("../../hall/omok_ai.js");
const games = +process.argv[2] || 10, rule = process.argv[3] || "free";
let seed = +process.argv[4] || 1;
const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
const pairs = (process.argv[5] || "2-1,3-2,4-3,5-4,6-5").split(",").map(s => s.split("-").map(Number));
for (const [hi, lo] of pairs) {
  let w = 0, l = 0, d = 0, maxMs = { [hi]: 0, [lo]: 0 }, sum = { [hi]: 0, [lo]: 0 }, cnt = { [hi]: 0, [lo]: 0 }, bad = 0;
  for (let k = 0; k < games; k++) {
    const g = new R.Game({ rule }), black = k % 2 === 0 ? hi : lo, white = black === hi ? lo : hi;
    // 판마다 다른 시작: 가운데 + 둘레 두 수
    g.play(112);
    for (let n = 0; n < 2; n++) { let p; do p = R.idx(5 + Math.floor(rnd() * 5), 5 + Math.floor(rnd() * 5)); while (g.board[p] || g.why(p)); g.play(p); }
    while (!g.over) {
      const lv = g.toPlay === 1 ? black : white;
      const r = AI.choose({ board: g.board, toPlay: g.toPlay, rule, level: lv, random: rnd });
      sum[lv] += r.ms; cnt[lv]++; maxMs[lv] = Math.max(maxMs[lv], r.ms);
      if (r.i < 0 || g.play(r.i).err) { bad++; break; }
    }
    const win = g.over ? (g.over.winner === 0 ? 0 : g.over.winner === 1 ? black : white) : 0;
    if (win === hi) w++; else if (win === lo) l++; else d++;
  }
  const t = x => `${x}단계 평균 ${Math.round(sum[x] / cnt[x])}ms 최대 ${maxMs[x]}ms`;
  console.log(`${rule} ${hi} vs ${lo}: ${w}승 ${l}패 ${d}무${bad ? " · 잘못된 수 " + bad : ""} | ${t(hi)} | ${t(lo)}`);
}

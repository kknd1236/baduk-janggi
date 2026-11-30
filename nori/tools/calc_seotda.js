// 섯다: 두 장 190가지 전부 세기 + 상대 1~3명일 때 이길 확률(몫 · 비김 · 재경기는 사람 수로 나눔). node calc_seotda.js
const { need } = require("./load.js");
const S = need("seotda_ai.js") || global.Seotda;
const D = S.DECK, all = [];
for (let i = 0; i < 20; i++) for (let j = i + 1; j < 20; j++) all.push([D[i], D[j]]);
const groups = {};
for (const [a, b] of all) { const h = S.evaluate(a, b); const k = h.name; groups[k] = groups[k] || { n: 0, score: h.score, hands: [] }; groups[k].n++; groups[k].hands.push([a, b]); }
let seed = 5; const rnd = () => (seed = (seed * 48271) % 2147483647);
function winrate(hand, foes, iters) {
  const rest = D.filter((c) => !hand.includes(c)), mine = S.evaluate(...hand); let w = 0;
  for (let it = 0; it < iters; it++) {
    for (let i = 0; i < foes * 2; i++) { const j = i + rnd() % (rest.length - i); [rest[i], rest[j]] = [rest[j], rest[i]]; }
    const hs = [mine]; for (let f = 0; f < foes; f++) hs.push(S.evaluate(rest[f * 2], rest[f * 2 + 1]));
    const r = S.showdown(hs);
    w += r.replay ? 1 / (foes + 1) : r.winners.includes(0) ? 1 / r.winners.length : 0;
  }
  return w / iters;
}
console.log("족보 | 가지 | 확률 | 이 족보 이상(점수) | 상대1 | 상대2 | 상대3");
let cum = 0;
for (const [name, g] of Object.entries(groups).sort((a, b) => b[1].score - a[1].score || a[0].localeCompare(b[0]))) {
  cum += g.n;
  const rates = [1, 2, 3].map((f) => g.hands.reduce((s, h) => s + winrate(h, f, Math.ceil(60000 / g.n)), 0) / g.n);
  console.log(name, g.n, (g.n / 190 * 100).toFixed(2) + "%", (cum / 190 * 100).toFixed(1) + "%", ...rates.map((x) => (x * 100).toFixed(0)), g.hands.length < 4 ? JSON.stringify(g.hands) : "");
}
const sum = (f) => Object.values(groups).reduce((s, g) => s + (f(g) ? g.n : 0), 0) / 190 * 100;
console.log("땡 이상", sum((g) => g.score > 100).toFixed(1), "땡~광땡 아닌 이름패(알리~세륙)", sum((g) => g.score >= 10 && g.score <= 15).toFixed(1), "끗(특수 포함)", sum((g) => g.score < 10).toFixed(1));
for (const n of [2, 3, 4]) {
  let rep = 0; const it = 200000, d = D.slice();
  for (let k = 0; k < it; k++) { for (let i = 0; i < n * 2; i++) { const j = i + rnd() % (20 - i); [d[i], d[j]] = [d[j], d[i]]; } const hs = []; for (let p = 0; p < n; p++) hs.push(S.evaluate(d[p * 2], d[p * 2 + 1])); if (S.showdown(hs).replay) rep++; }
  console.log(n + "명 모두 끝까지 갈 때 재경기", (rep / it * 100).toFixed(1) + "%");
}
// 첫 장만 볼 때 이길 몫(상대 1명) — 앱 equity
console.log("첫 장별(상대 1명):"); for (const c of D) console.log(c, (S.equity([c]) * 100).toFixed(0));

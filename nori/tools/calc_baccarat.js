// 바카라: 8벌 정확한 확률(나눠 주는 차례 그대로 세기)과 「흐름」 확인 시뮬레이션. node calc_baccarat.js
const { need } = require("./load.js");
const B = need("baccarat.js");
const cnt = [128, 32, 32, 32, 32, 32, 32, 32, 32, 32]; // 끗 0~9 의 장수(8벌)
let total = 416, prob = { player: 0, banker: 0, tie: 0 }, nat = 0, third = 0;
const take = (v, f) => { const w = cnt[v] / total; if (!w) return; cnt[v]--; total--; f(w); cnt[v]++; total++; };
const each = (n, acc, w, f) => { if (!n) return f(acc, w); for (let v = 0; v < 10; v++) take(v, (x) => each(n - 1, acc.concat(v), w * x, f)); };
each(4, [], 1, ([p1, b1, p2, b2], w) => {
  let p = (p1 + p2) % 10, b = (b1 + b2) % 10;
  const done = (w2) => { prob[p > b ? "player" : b > p ? "banker" : "tie"] += w2; };
  if (p >= 8 || b >= 8) { nat += w; return done(w); }
  const banker = (t, w2) => { if (B.bankerDraws(b, t)) { const b0 = b; for (let v = 0; v < 10; v++) take(v, (x) => { b = (b0 + v) % 10; done(w2 * x); }); b = b0; } else done(w2); };
  if (B.playerDraws(p)) { third += w; const p0 = p; for (let v = 0; v < 10; v++) take(v, (x) => { p = (p0 + v) % 10; banker(v, w * x); }); p = p0; }
  else banker(null, w);
});
const pct = (x, d = 3) => (x * 100).toFixed(d) + "%";
console.log("뱅커", pct(prob.banker, 4), "플레이어", pct(prob.player, 4), "타이", pct(prob.tie, 4), "내추럴", pct(nat), "플레이어 셋째", pct(third));
const pair = 31 / 415;
const ev = { banker: prob.banker * 0.95 - prob.player, player: prob.player - prob.banker, tie: 9 * prob.tie - 1, pair: 12 * pair - 1 };
for (const k in ev) console.log("기댓값", k, pct(ev[k]), "1,000냥씩 100판 →", Math.round(ev[k] * 100000), "냥");
console.log("페어 확률", pct(pair));

// 흐름: 뱅커가 k번 이어진 바로 다음 판
const { Cards } = require("./load.js");
let seed = 7; const rnd = () => (seed = (seed * 48271) % 2147483647);
let shoe = [];
const fresh = () => { shoe = Cards.deck(8); for (let i = shoe.length - 1; i > 0; i--) { const j = rnd() % (i + 1); [shoe[i], shoe[j]] = [shoe[j], shoe[i]]; } };
const after = {}; let run = 0, last = null; const N = 3e6;
for (let n = 0; n < N; n++) {
  if (shoe.length < 20) fresh();
  const r = B.play(() => shoe.pop());
  if (last && run >= 1) { const k = last + Math.min(run, 6); after[k] = after[k] || { n: 0, same: 0, b: 0, p: 0 }; if (r.winner !== "tie") { after[k].n++; if (r.winner === "banker") after[k].b++; } }
  if (r.winner !== "tie") { run = r.winner === last ? run + 1 : 1; last = r.winner; }
}
console.log("타이를 뺀 다음 판에서 뱅커가 이긴 몫(뱅커/플레이어가 k번 이어진 뒤)");
for (const side of ["banker", "player"]) for (let k = 1; k <= 6; k++) { const a = after[side + k]; console.log(side, k + (k === 6 ? "+" : "") + "번 뒤", pct(a.b / a.n, 2), "(" + a.n + "판)"); }
console.log("전체(타이 뺌) 뱅커 몫", pct(prob.banker / (prob.banker + prob.player), 2));

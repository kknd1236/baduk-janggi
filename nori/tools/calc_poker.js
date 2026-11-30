// 포커: 일곱 장 족보 확률(정확), 아웃, 시작 패 승률(몬테카를로). node calc_poker.js
const { need, Cards } = require("./load.js");
const Pk = need("poker_ai.js") || global.Poker;
const deck = Cards.deck(1);
const NAMES = ["하이카드", "원페어", "투페어", "트리플", "스트레이트", "플러시", "풀하우스", "포카드", "스트레이트 플러시"];
const counts = Array(9).fill(0); let royal = 0, n = 0;
const h = [];
(function rec(start, k) { if (!k) { const s = Pk.evaluate(h); counts[Pk.category(s)]++; if (Pk.handName(s) === "로열 플러시") royal++; n++; return; } for (let i = start; i <= 52 - k; i++) { h.push(deck[i]); rec(i + 1, k - 1); h.pop(); } })(0, 7);
console.log("== 일곱 장 족보 확률 (" + n + " 가지 모두) ==");
counts.forEach((c, i) => console.log(NAMES[i], (c / n * 100).toFixed(c / n < 0.001 ? 4 : 2) + "%"));
console.log("(그중 로열)", (royal / n * 100).toFixed(4) + "%");
console.log("\n== 아웃 → 확률 (플랍에서 두 장 / 턴에서 한 장 더 볼 때) ==");
for (const o of [2, 4, 6, 8, 9, 12, 15]) console.log(o, "플랍→리버", ((1 - (47 - o) / 47 * (46 - o) / 46) * 100).toFixed(1), "플랍→턴", (o / 47 * 100).toFixed(1), "턴→리버", (o / 46 * 100).toFixed(1));
const c = (r, s) => ({ r, s });
let seed = 11; const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
console.log("\n== 시작 패 승률(비기면 나눔, 몬테카를로 20만 번, 상대 1명 / 3명) ==");
const R = { A: 1, K: 13, Q: 12, J: 11, T: 10 };
for (const name of ["AA", "KK", "QQ", "JJ", "TT", "77", "22", "AKs", "AKo", "AQs", "AJo", "A5s", "A2o", "KQs", "KJo", "QJs", "JTs", "T9s", "87s", "K7o", "Q5o", "J4o", "T2o", "72o", "32o"]) {
  const r = (x) => R[x] || +x;
  const hole = [c(r(name[0]), "S"), c(r(name[1]), name[2] === "s" ? "S" : "H")];
  const e1 = Pk.equity(hole, [], 1, 200000, rnd), e3 = Pk.equity(hole, [], 3, 200000, rnd);
  console.log(name, (e1 * 100).toFixed(1), (e3 * 100).toFixed(1), "앱 AI 점수(Chen)", Pk.chen(hole));
}
console.log("\n페어를 받을 확률", (3 / 51 * 100).toFixed(1), "같은 무늬", (12 / 51 * 100).toFixed(1), "AA", (6 / 1326 * 100).toFixed(2), "포켓 페어로 플랍에 트리플 이상", ((1 - 48 / 50 * 47 / 49 * 46 / 48) * 100).toFixed(1));
console.log("내 패 두 장 중 하나라도 플랍에 짝(페어 아닌 손)", ((1 - 44 / 50 * 43 / 49 * 42 / 48) * 100).toFixed(1));

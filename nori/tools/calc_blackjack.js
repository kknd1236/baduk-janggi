// 블랙잭 수치. node calc_blackjack.js [몬테카를로 판수(백만)]
// ① 무한 벌 어림으로 행동마다 기댓값(1냥 걸 때) ② 앱의 Round · strategy 로 6벌 실제 진행 시뮬레이션
const { need, Cards } = require("./load.js");
const BJ = need("blackjack.js");
const P = [0, 1 / 13, 1 / 13, 1 / 13, 1 / 13, 1 / 13, 1 / 13, 1 / 13, 1 / 13, 1 / 13, 4 / 13]; // 1..10
const add = (t, soft, r) => { let v = t + r, s = soft; if (r === 1 && v + 10 <= 21) { v += 10; s = true; } if (v > 21 && s) { v -= 10; s = false; } return [v, s]; };
const memo = new Map(); const m = (k, f) => { if (!memo.has(k)) memo.set(k, f()); return memo.get(k); };
// 딜러 끝 점수 분포(22 = 버스트). 앞장이 A · 10 이면 블랙잭이 아닌 것을 확인한 뒤
function dealerFrom(t, s) { return m("d" + t + s, () => { if (t >= 17) return { [Math.min(t, 22)]: 1 }; const o = {}; for (let r = 1; r <= 10; r++) { const [v, ns] = add(t, s, r); const d = dealerFrom(v, ns); for (const k in d) o[k] = (o[k] || 0) + d[k] * P[r]; } return o; }); }
function dealer(up) { return m("u" + up, () => { const [t, s] = add(0, false, up); const o = {}; const ban = up === 1 ? 10 : up === 10 ? 1 : 0; const norm = 1 - (ban ? P[ban] : 0); for (let r = 1; r <= 10; r++) { if (r === ban) continue; const [v, ns] = add(t, s, r); const d = dealerFrom(v, ns); for (const k in d) o[k] = (o[k] || 0) + d[k] * P[r] / norm; } return o; }); }
const stand = (t, up) => { if (t > 21) return -1; const d = dealer(up); let e = 0; for (const k in d) { const v = +k; e += d[k] * (v > 21 || t > v ? 1 : t === v ? 0 : -1); } return e; };
function hit(t, s, up) { return m("h" + t + s + up, () => { let e = 0; for (let r = 1; r <= 10; r++) { const [v, ns] = add(t, s, r); e += P[r] * (v > 21 ? -1 : Math.max(stand(v, up), v < 21 ? hit(v, ns, up) : -1)); } return e; }); }
const dbl = (t, s, up) => { let e = 0; for (let r = 1; r <= 10; r++) e += P[r] * stand(add(t, s, r)[0], up); return 2 * e; };
function split(r, up) { let e = 0; for (let x = 1; x <= 10; x++) { const [t0, s0] = add(0, false, r); const [t, s] = add(t0, s0, x); e += P[x] * (r === 1 ? stand(t, up) : t === 21 ? stand(21, up) : Math.max(stand(t, up), hit(t, s, up), dbl(t, s, up))); } return 2 * e; }

const UPS = [2, 3, 4, 5, 6, 7, 8, 9, 10, 1];
const pct = (x) => (x * 100).toFixed(1) + "%";
console.log("== 딜러 앞장별 버스트 확률(블랙잭 아님 확인 뒤, 무한 벌 어림) =="); UPS.forEach((u) => console.log(u === 1 ? "A" : u, pct(dealer(u)[22] || 0)));

// 앱 기본 전략과 기댓값 최선이 다른 칸
const card = (r) => ({ r: r === 10 ? 10 : r, s: "S" });
const best = (t, s, up, canDbl) => { const a = { stand: stand(t, up), hit: hit(t, s, up) }; if (canDbl) a.double = dbl(t, s, up); return Object.entries(a).sort((x, y) => y[1] - x[1]); };
console.log("\n== 앱 전략 vs 무한 벌 최선(다른 칸만) ==");
const hands = [];
for (let t = 5; t <= 19; t++) { const a = t <= 11 ? 2 : 10, b = t - a; hands.push(["하드 " + t, [card(t <= 11 ? 2 : 10), card(b)], t, false]); }
for (let x = 2; x <= 9; x++) hands.push(["소프트 A+" + x, [card(1), card(x)], 11 + x, true]);
for (const [name, cs, t, s] of hands) for (const u of UPS) {
  const app = BJ.strategy(cs, card(u), { double: true, split: false, hit: true, stand: true });
  const b = best(t, s, u, true);
  if (app !== b[0][0]) console.log(name, "vs", u, "앱", app, "최선", b[0][0], (b[0][1] - b.find((x) => x[0] === app)[1]).toFixed(4));
}
for (let r = 1; r <= 10; r++) for (const u of UPS) {
  const app = BJ.strategy([card(r), card(r)], card(u), { double: true, split: true, hit: true, stand: true });
  const [t0, s0] = add(0, false, r), [t, s] = add(t0, s0, r);
  const no = best(t, s, u, true)[0], sp = split(r, u);
  const b = sp > no[1] ? "split" : no[0];
  if (app !== b) console.log("페어", r, "vs", u, "앱", app, "최선", b, Math.abs(sp - no[1]).toFixed(4));
}
console.log("\n== 보기(1냥당 기댓값) ==");
const ex = (n, t, s, u) => console.log(n, "vs", u, "스탠드", stand(t, u).toFixed(3), "히트", hit(t, s, u).toFixed(3), "더블", dbl(t, s, u).toFixed(3));
ex("16", 16, false, 10); ex("16", 16, false, 6); ex("12", 12, false, 2); ex("12", 12, false, 4); ex("11", 11, false, 6); ex("11", 11, false, 10); ex("10", 10, false, 9); ex("A7", 18, true, 9); ex("A7", 18, true, 6);
console.log("8,8 vs 10 스플릿", split(8, 10).toFixed(3), "히트", hit(16, false, 10).toFixed(3));
console.log("A,A vs 6 스플릿", split(1, 6).toFixed(3), "히트", hit(12, true, 6).toFixed(3));
console.log("10,10 vs 6 스플릿", split(10, 6).toFixed(3), "스탠드", stand(20, 6).toFixed(3));
console.log("5,5 vs 6 스플릿", split(5, 6).toFixed(3), "더블", dbl(10, false, 6).toFixed(3));
console.log("인슈어런스(6벌, 앞장 A 만 보고) 10끗일 확률", pct(96 / 311), "1냥(보험료)당", (3 * 96 / 311 - 1).toFixed(3));

// 앱 진행 그대로의 시뮬레이션
const N = (+process.argv[2] || 20) * 1e6;
function rnd32() { let x = 123456789, y = 362436069, z = 521288629, w = 88675123; return () => { const t = x ^ (x << 11); x = y; y = z; z = w; w = (w ^ (w >>> 19)) ^ (t ^ (t >>> 8)); return w >>> 0; }; }
const rnd = rnd32();
let shoe = [], i = 0;
const fresh = () => { shoe = Cards.deck(6); for (let k = shoe.length - 1; k > 0; k--) { const j = rnd() % (k + 1), t = shoe[k]; shoe[k] = shoe[j]; shoe[j] = t; } i = 0; };
fresh();
const draw = () => shoe[i++];
function sim(mode) {
  let net = 0, sq = 0, won = 0, lost = 0, push = 0;
  for (let n = 0; n < N; n++) {
    if (BJ.needShuffle(shoe.length - i)) fresh();
    const r = new BJ.Round(100, draw);
    if (r.phase === "insurance") r.insure(false);
    while (r.phase === "player") {
      if (r.needsCard()) { r.fill(); continue; }
      const h = r.hand(), v = BJ.value(h.cards);
      const k = mode === "basic" ? BJ.strategy(h.cards, r.up(), r.actions()) : mode === "dealer" ? (v.total >= 17 ? "stand" : "hit") : (v.total >= 12 ? "stand" : "hit");
      r[k]();
    }
    while (r.phase === "dealer") r.dealerStep();
    const x = r.result().net / 100; net += x; sq += x * x; if (x > 0) won++; else if (x < 0) lost++; else push++;
  }
  const ev = net / N, se = Math.sqrt((sq / N - ev * ev) / N);
  console.log(mode, "첫 돈 1냥당", (ev * 100).toFixed(3) + "%", "±" + (2 * se * 100).toFixed(3), "승", pct(won / N), "패", pct(lost / N), "비김", pct(push / N));
}
console.log("\n== 앱 규칙 시뮬레이션 " + N / 1e6 + "백만 판 ==");
sim("basic"); sim("dealer"); sim("nobust");

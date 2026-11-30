// 「셈 교실」 문제 만들기 — 놀이의 판정 코드(hall/)로 정답을 정해 hall/nori_school_data.js 를 씁니다.
//   node make_school.js            문제 + 족보 확률표를 다시 만듦(포커 7장 전수 계산 때문에 1~3분)
// 검산은 check_school.js 가 따로 한다(문제의 v 칸만 보고 다시 판정). 문제 id 는 기록(bj.nori.school.v1)의 열쇠라
// 씨앗을 바꾸면 사용자의 기록과 어긋난다.
const fs = require("fs");
const path = require("path");
const { HALL, Hwatu: H, need } = require("./load.js");
const G = need("gostop_rules.js");
const S = need("seotda_ai.js");
const BJ = need("blackjack.js");
const BC = need("baccarat.js");
const PK = need("poker_ai.js");

let seed = 20261130;
const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
const int = (n) => Math.floor(rnd() * n);
const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = int(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const pick = (a) => a[int(a.length)];
const take = (a, n) => shuffle(a).slice(0, n);

const out = [];
const seen = new Set(), counter = {};
// p = { g, lv, k, q, s:[보일 것], o:[보기], a:정답 번호, x:풀이, v:검산 자료 }
function add(p) {
  const key = JSON.stringify([p.g, p.k, p.q, p.v]);
  if (seen.has(key)) return false;
  seen.add(key);
  const pre = p.g + "-" + p.lv;
  counter[pre] = (counter[pre] || 0) + 1;
  out.push(Object.assign({ id: pre + "-" + String(counter[pre]).padStart(3, "0") }, p));
  return true;
}
// 조건에 맞는 문제를 n 개 모을 때까지
function fill(n, make) { let done = 0, tries = 0; while (done < n && tries++ < n * 400) { const p = make(done); if (p && add(p)) done++; } if (done < n) console.warn("모자람", done, "/", n, make.toString().slice(0, 80)); }
// 정답 + 오답 후보 → 섞은 보기와 정답 번호
function choices(right, wrongs, n = 4) {
  const w = [];
  for (const x of shuffle(wrongs)) if (JSON.stringify(x) !== JSON.stringify(right) && !w.some((y) => JSON.stringify(y) === JSON.stringify(x))) { w.push(x); if (w.length === n - 1) break; }
  const o = shuffle([right, ...w]);
  return { o, a: o.findIndex((x) => x === right) };
}
// 숫자 보기(가까운 수), 작은 수부터
function numbers(right, unit = "", spread = [-3, -2, -1, 1, 2, 3], min = 0) {
  const w = take(spread.map((d) => right + d).filter((x) => x >= min), 3);
  const o = [right, ...w].sort((a, b) => a - b);
  return { o: o.map((x) => x.toLocaleString("en-US") + unit), a: o.indexOf(right) };
}
const fixed = (list, right) => ({ o: list, a: list.indexOf(right) });
const ids = (cards) => cards.map((c) => c.id);
const H_ = (t, cards) => ({ t, h: ids(cards) });
const josa = (w, a, b) => { const c = w.charCodeAt(w.length - 1) - 0xac00; return w + (c >= 0 && c % 28 ? a : b); };

/* ════ 화투 첫걸음 ════ */
const ALL = H.CARDS;
const MONTH_HINT = ["", "소나무와 학", "매화와 꾀꼬리", "벚꽃과 장막", "흑싸리(등나무)와 두견새", "난초(창포)와 다리", "모란과 나비", "홍싸리와 멧돼지", "억새 산과 달 · 기러기", "국화와 술잔", "단풍과 사슴", "오동잎과 봉황", "버드나무와 비 · 우산 쓴 사람"];
const label = (c) => c.month + "월 " + c.monthName;

for (const c of shuffle(ALL)) add({
  g: "hwatu", lv: 1, k: "month", q: "이 패는 몇 월 패일까요?", s: [H_("", [c])],
  ...(() => { const o = [c.month, ...take(ALL.map((x) => x.month).filter((m, i, a) => m !== c.month && a.indexOf(m) === i), 3)].sort((a, b) => a - b); return { o: o.map((m) => m + "월"), a: o.indexOf(c.month) }; })(),
  x: `${label(c)} 패예요. ${c.month}월은 「${c.monthName}」 — ${MONTH_HINT[c.month]} 그림을 찾으면 돼요.`, v: { c: c.id }
});

for (const c of shuffle(ALL)) {
  const mate = pick(ALL.filter((x) => x.month === c.month && x.id !== c.id));
  const others = take([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].filter((m) => m !== c.month), 3).map((m) => pick(ALL.filter((x) => x.month === m)).id);
  const r = choices(mate.id, others);
  add({ g: "hwatu", lv: 1, k: "match", q: "이 패와 같은 달(짝) 패를 고르세요.", s: [H_("", [c])], o: r.o.map((id) => ({ h: id })), a: r.a,
    x: `둘 다 ${label(c)} 패예요. 같은 달끼리가 짝이라, 바닥에 있으면 먹을 수 있어요.`, v: { c: c.id } });
}

const KIND = ["광", "열끗", "띠", "피"];
const KIND_WHY = {
  gwang: "둥근 「光(광)」 표시가 있는 큰 그림이 광이에요. 다섯 장(1 · 3 · 8 · 11 · 12월)뿐이에요.",
  yeol: "새 · 짐승 · 다리 · 술잔처럼 「무언가」가 그려졌지만 光 표시가 없으면 열끗이에요.",
  tti: "글씨 쓰는 띠(길쭉한 색 띠)가 걸려 있으면 띠예요.",
  pi: "풀 · 꽃만 있고 새 · 띠 · 光 이 없으면 피예요."
};
for (const c of take(ALL.filter((x) => !x.gukjin), 36)) add({
  g: "hwatu", lv: 2, k: "kind", q: "이 패의 종류는 무엇일까요?", s: [H_("", [c])], ...fixed(KIND, c.typeName),
  x: `${c.name} — ${c.typeName}예요. ${KIND_WHY[c.type]}${c.ssangpi ? " 이 패는 피 두 장으로 치는 「쌍피」예요." : ""}`, v: { c: c.id }
});

const SETS = [
  { name: "고도리", f: (c) => c.godori, why: "2 · 4 · 8월의 새 열끗 석 장" },
  { name: "홍단", f: (c) => c.dan === "hong", why: "1 · 2 · 3월의 글씨 있는 붉은 띠" },
  { name: "청단", f: (c) => c.dan === "cheong", why: "6 · 9 · 10월의 파란 띠" },
  { name: "초단", f: (c) => c.dan === "cho", why: "4 · 5 · 7월의 글씨 없는 붉은 띠" },
];
fill(12, () => {
  const set = pick(SETS), cards = H.sort(ALL.filter(set.f));
  return { g: "hwatu", lv: 2, k: "set", q: "이 석 장 묶음의 이름은?", s: [H_("", cards)], ...fixed(["고도리", "홍단", "청단", "초단"], set.name),
    x: `${set.name} — ${set.why}이에요. 셋을 모두 먹으면 점수가 돼요.`, v: { c: ids(cards), n: int(1000) % 3 } };
});
fill(24, () => {
  const set = pick(SETS), right = pick(ALL.filter(set.f));
  const wrong = take(ALL.filter((c) => !set.f(c) && (set.name === "고도리" ? c.type === "yeol" : c.type === "tti")), 3);
  const r = choices(right.id, ids(wrong));
  return { g: "hwatu", lv: 2, k: "member", q: `「${set.name}」에 들어가는 패를 고르세요.`, s: [], o: r.o.map((id) => ({ h: id })), a: r.a,
    x: `${set.name}은 ${set.why}이에요. ${label(right)} 패가 그 하나예요.`, v: { set: set.name, o: r.o } };
});
fill(30, () => {
  const pis = ALL.filter((c) => c.type === "pi");
  const cards = H.sort(take(pis, 4 + int(7)));
  const n = cards.reduce((a, c) => a + c.pi, 0);
  const sp = cards.filter((c) => c.ssangpi).length;
  return { g: "hwatu", lv: 3, k: "picount", q: "이 피 패들은 「피 몇 장」으로 칠까요?", s: [H_("", cards)], ...numbers(n, "장"),
    x: sp ? `패는 ${cards.length}장이지만 쌍피 ${sp}장은 두 장으로 쳐서 모두 피 ${n}장이에요. (11 · 12월 쌍피를 눈여겨보세요.)` : `쌍피가 없어 그대로 ${n}장이에요.`, v: { c: ids(cards) } };
});
fill(20, () => {
  const m = 1 + int(12), cards = ALL.filter((c) => c.month === m), kinds = cards.map((c) => c.typeName);
  const want = pick(["광", "열끗", "띠"]);
  const months = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
  const has = months.filter((x) => ALL.some((c) => c.month === x && c.typeName === want));
  const no = months.filter((x) => !has.includes(x));
  const ask = rnd() < 0.5 && no.length >= 1 && has.length >= 3;
  const right = ask ? pick(no) : pick(has), pool = ask ? has : no;
  if (pool.length < 3) return null;
  const o = [right, ...take(pool, 3)].sort((a, b) => a - b);
  return { g: "hwatu", lv: 3, k: "has", q: ask ? `${josa(want, "이", "가")} 「없는」 달은?` : `${josa(want, "이", "가")} 있는 달은?`, s: [], o: o.map((x) => x + "월"), a: o.indexOf(right),
    x: `${josa(want, "이", "가")} 있는 달은 ${has.join(" · ")}월이에요.`, v: { want, none: ask, o } };
});

/* ════ 고스톱 · 맞고 ════ */
const byType = (t) => ALL.filter((c) => c.type === t && !c.gukjin);
const GW = byType("gwang"), YE = byType("yeol"), TT = byType("tti"), PI = byType("pi");
const capShow = (cap, title) => H_(title || "먹은 패", H.sort(cap, "type"));
const scoreText = (sc) => sc.items.length ? sc.items.map((i) => `${i.label} ${i.pts}점`).join(" + ") : "점수가 되는 묶음이 없어요";
const sc = (cap) => G.score({ cap, gukjin: null });
const RULE_SCORE = "광 3장 3점(비광이 끼면 2점) · 4장 4점 · 5장 15점, 열끗 · 띠는 5장부터 1점씩, 피는 10장부터 1점씩, 고도리 5점, 홍단 · 청단 · 초단 3점.";
function scoreProblem(lv, cap) {
  const s = sc(cap);
  return { g: "gostop", lv, k: "score", q: "이렇게 먹었어요. 모두 몇 점일까요?", s: [capShow(cap)], ...numbers(s.total, "점", [-3, -2, -1, 1, 2, 3, 5]),
    x: `${scoreText(s)} → 모두 ${s.total}점. ${RULE_SCORE}`, v: { cap: ids(cap) } };
}
// 입문: 한 가지 묶음 + 점수 안 되는 몇 장
fill(40, (i) => {
  const kind = ["gw", "pi", "tti", "yeol", "dan", "godori"][i % 6];
  const noise = take(PI, int(4));
  let cap;
  if (kind === "gw") cap = take(GW, 2 + int(4)).concat(noise);
  else if (kind === "pi") cap = take(PI, 8 + int(8));
  else if (kind === "tti") cap = take(TT, 4 + int(4)).concat(noise);
  else if (kind === "yeol") cap = take(YE, 4 + int(3)).concat(noise);
  else if (kind === "dan") { const d = pick(["hong", "cheong", "cho"]); cap = TT.filter((c) => c.dan === d).concat(noise); }
  else cap = YE.filter((c) => c.godori).concat(noise);
  return scoreProblem(1, cap);
});
fill(30, () => {
  const cap = take(GW, int(4)).concat(take(YE, int(7)), take(TT, int(7)), take(PI, 4 + int(10)));
  const s = sc(cap);
  if (s.total < 3 || s.items.length < 2) return null;
  return scoreProblem(2, cap);
});
fill(16, () => {
  const base = 3 + int(8), go = 1 + int(4);
  const v = G.goPoints(base, go);
  const how = go <= 2 ? `${base} + ${go} = ${v}점` : `(${base} + 2) × ${Math.pow(2, go - 2)} = ${v}점`;
  const w = [base + go, (base + go) * 2, base * 2, base * go, v + 1, v - 1, v * 2, base + 2].filter((x) => x > 0 && x !== v);
  const r = choices(v, w);
  const o = r.o.slice().sort((a, b) => a - b);
  return { g: "gostop", lv: 2, k: "go", q: `점수가 ${base}점이고 「${go}고」 뒤에 이겼어요. 몇 점으로 칠까요?`, s: [], o: o.map((x) => x + "점"), a: o.indexOf(v),
    x: `${how}. 1고 · 2고는 1점씩 더하고, 3고부터는 두 배, 4고는 네 배가 돼요.`, v: { base, go } };
});
// 박 · 배수
function settleCase(mode, wcap, lcap, go, shake) {
  const players = [{ cap: wcap, go, shake, gukjin: null }, { cap: lcap, go: 0, shake: 0, gukjin: null }];
  if (mode === "gostop") players.push({ cap: [], go: 0, shake: 0, gukjin: null });
  return G.settle({ mode, carry: 0, players }, 0);
}
function bakCase() {
  const used = new Set();
  const draw = (pool, n) => { const r = take(pool.filter((c) => !used.has(c.id)), n); r.forEach((c) => used.add(c.id)); return r; };
  const winPi = rnd() < 0.65, winGw = rnd() < 0.6;
  const wcap = draw(GW, winGw ? 3 : int(3)).concat(draw(TT, 3 + int(4)), draw(YE, int(4)), draw(PI, winPi ? 10 + int(3) : 4 + int(5)));
  const lcap = draw(GW, rnd() < 0.5 ? 0 : 1).concat(draw(PI, pick([2, 3, 5, 6, 9, 10])));
  return { wcap, lcap };
}
const BAK = ["박이 없다", "피박", "광박", "피박과 광박 둘 다"];
fill(28, (i) => {
  const { wcap, lcap } = bakCase();
  const res = settleCase("matgo", wcap, lcap, 0, 0);
  if (res.score.total < 7) return null;
  const l = res.losers[0], k = (l.pibak ? 1 : 0) + (l.gwangbak ? 2 : 0);
  if (k !== i % 4) return null;
  const lp = G.scoreWith(lcap, false).pi, wp = res.score.pi;
  return { g: "gostop", lv: 2, k: "bak", q: "맞고에서 내가 이겼어요. 상대에게 어떤 「박」이 붙을까요?", s: [capShow(wcap, "내가 먹은 패"), capShow(lcap, "상대가 먹은 패")], ...fixed(BAK, BAK[k]),
    x: `내 점수는 ${scoreText(res.score)}. 피박: 내가 피로 점수를 냈고(피 ${wp}장) 상대 피가 1~7장일 때 — 상대 피 ${lp}장이라 ${l.pibak ? "피박" : "아니에요"}. 광박: 내가 광 점수를 냈는데 상대에게 광이 한 장도 없을 때 — ${l.gwangbak ? "광박" : "아니에요"}.`,
    v: { cap: ids(wcap), lcap: ids(lcap) } };
});
fill(30, () => {
  const { wcap, lcap } = bakCase();
  const go = pick([0, 0, 1, 2, 3]), shake = pick([0, 0, 0, 1]);
  const res = settleCase("matgo", wcap, lcap, go, shake);
  const l = res.losers[0];
  if (res.score.total < 7 || res.score.total > 14 || l.capped || (!go && !shake && !l.pibak && !l.gwangbak && !res.meong)) return null;
  const v = l.points, mul = [];
  if (res.meong) mul.push("멍박(열끗 7장) ×2");
  if (shake) mul.push("흔들기 ×2");
  if (l.pibak) mul.push("피박 ×2");
  if (l.gwangbak) mul.push("광박 ×2");
  const w = [res.score.total, res.goPoints, v * 2, v / 2, v + res.score.total, v + 2, v - 1].filter((x) => x > 0 && x === Math.floor(x) && x !== v);
  const r = choices(v, w);
  if (r.o.length < 4) return null;
  const o = r.o.slice().sort((a, b) => a - b);
  return { g: "gostop", lv: 3, k: "settle", q: `맞고에서 내가 ${go ? go + "고 뒤에 " : ""}이겼어요${shake ? "(흔들기 한 번 했어요)" : ""}. 상대에게 몇 점을 받을까요?`,
    s: [capShow(wcap, "내가 먹은 패"), capShow(lcap, "상대가 먹은 패")], o: o.map((x) => x + "점"), a: o.indexOf(v),
    x: `① 점수: ${scoreText(res.score)} = ${res.score.total}점. ② ${go ? `${go}고 → ${res.goPoints}점` : "고 없음"}. ③ 배수: ${mul.join(", ") || "없음"} → ${v}점.`,
    v: { cap: ids(wcap), lcap: ids(lcap), go, shake } };
});
// 손패: 먹을 수 있는 패
const months = () => shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
const ofM = (m) => ALL.filter((c) => c.month === m);
fill(30, () => {
  const ms = months();
  const floor = ms.slice(0, 4).map((m) => pick(ofM(m)));
  const eat = pick(floor);
  const right = pick(ofM(eat.month).filter((c) => c.id !== eat.id));
  const wrong = ms.slice(4, 7).map((m) => pick(ofM(m)));
  const r = choices(right.id, ids(wrong));
  return { g: "gostop", lv: 1, k: "eat", q: "내 손패 가운데 바닥 패를 먹을 수 있는 것은?", s: [H_("바닥", H.sort(floor))], o: r.o.map((id) => ({ h: id })), a: r.a,
    x: `바닥에 ${label(eat)} 패가 있어서, 같은 ${right.month}월 패를 내면 둘 다 가져와요. 나머지 셋은 바닥에 짝이 없어요.`, v: { floor: ids(floor), o: r.o } };
});
fill(24, () => {
  const ms = months();
  const two = take(ofM(ms[0]), 2);
  const right = pick(ofM(ms[0]).filter((c) => !two.includes(c)));
  const ones = ms.slice(1, 4).map((m) => take(ofM(m), 2));   // [바닥 1장, 손 1장]
  const floor = two.concat(ones.map((x) => x[0]));
  const r = choices(right.id, ones.map((x) => x[1].id));
  return { g: "gostop", lv: 2, k: "safe", q: "넷 다 바닥에 짝이 있어요. 「뻑」이 절대 나지 않는 패는?", s: [H_("바닥", H.sort(floor))], o: r.o.map((id) => ({ h: id })), a: r.a,
    x: `뻑은 바닥에 그 달이 「딱 한 장」 있을 때, 더미에서 같은 달이 또 뒤집히면 나요. ${right.month}월은 바닥에 두 장이라 뻑이 날 수 없어요(뒤집은 패까지 같은 달이면 오히려 「따닥」).`, v: { floor: ids(floor), o: r.o } };
});
fill(30, () => {
  const ms = months();
  const dead = pick(ofM(ms[0]));
  const gone = ofM(ms[0]).filter((c) => c !== dead);
  const others = ms.slice(1, 4).map((m) => pick(ofM(m)));
  const floor = ms.slice(4, 8).map((m) => pick(ofM(m)));
  const opp = gone.concat(take(ms.slice(8).flatMap(ofM), 4));
  const r = choices(dead.id, ids(others));
  return { g: "gostop", lv: 3, k: "drop", q: "바닥에 짝이 없어 한 장을 버려야 해요. 버려도 아무도 못 가져가는 「가장 안전한」 패는?", s: [H_("바닥", H.sort(floor)), H_("지금까지 먹힌 패", H.sort(opp, "type"))], o: r.o.map((id) => ({ h: id })), a: r.a,
    x: `${dead.month}월 패 나머지 석 장이 모두 먹힌 패에 있어요. 이 패를 바닥에 놓아도 짝이 될 패가 남지 않아 누구도 먼저 못 가져가요.`, v: { floor: ids(floor), cap: ids(opp), o: r.o } };
});
// 고 · 스톱(교재의 기준이 뚜렷한 경우만)
const THREAT = {
  "홍단 두 장": () => take(TT.filter((c) => c.dan === "hong"), 2),
  "청단 두 장": () => take(TT.filter((c) => c.dan === "cheong"), 2),
  "고도리 두 장": () => take(YE.filter((c) => c.godori), 2),
  "광 두 장": () => take(GW.filter((c) => !c.bi), 2),
  "피 9장": () => take(PI.filter((c) => c.pi === 1), 9),
};
fill(30, (i) => {
  const stop = i % 2 === 0;
  const turns = stop ? 1 + int(2) : 5 + int(3);
  const score = 7 + int(3);
  let opp, why, name = "";
  if (stop) {
    name = pick(Object.keys(THREAT));
    opp = THREAT[name]().concat(take(PI.filter((c) => c.pi === 1), name === "피 9장" ? 0 : 3 + int(2)));
    opp = opp.filter((c, j) => opp.indexOf(c) === j);
    why = `남은 차례가 ${turns}번뿐이라 더 먹기 어렵고, 상대는 ${name}이라 금방 날 수 있어요. 지면 고박(두 배)까지 물어요 — 스톱!`;
  } else {
    opp = take(PI.filter((c) => c.pi === 1), 1 + int(3)).concat(take(TT.filter((c) => !c.dan), 1));
    why = `남은 차례가 ${turns}번이나 되고, 상대는 모은 것이 거의 없어 금방 나기 어려워요. 고를 해 볼 만해요(그래도 꼭 이긴다는 뜻은 아니에요).`;
  }
  return { g: "gostop", lv: 3, k: "gostop", q: `맞고에서 내가 ${score}점이에요. 남은 내 차례는 ${turns}번. 고? 스톱?`, s: [capShow(opp, "상대가 먹은 패")], ...fixed(["고", "스톱"], stop ? "스톱" : "고"),
    x: why + " (교재의 기준을 따른 「권하는」 답이에요.)", v: { lcap: ids(opp), turns, score, n: i } };
});

/* ════ 섯다 ════ */
const SD = S.DECK, card = (id) => H.byId(id);
const pairs = [];
for (let i = 0; i < SD.length; i++) for (let j = i + 1; j < SD.length; j++) pairs.push([SD[i], SD[j]]);
const mark = (id) => { const i = H.seotdaInfo(card(id)); return i.mark || i.month + "월"; };
const pairText = (p) => p.map(mark).join(" + ");
const sumText = (p) => { const a = card(p[0]).month, b = card(p[1]).month; return `${a} + ${b} = ${a + b}, 끝자리 ${(a + b) % 10}`; };
function why1(p) {
  const e = S.evaluate(p[0], p[1]);
  if (e.score === 300) return "3광과 8광 — 38광땡, 가장 센 패예요.";
  if (e.score > 200) return `광 두 장이면 광땡이에요. ${pairText(p)} → ${e.name}.`;
  if (e.score > 100) return `같은 달 두 장이면 땡이에요 → ${e.name}.`;
  if (e.special) return { ttj: "3월과 7월은 「땡잡이」 — 상대의 1~9땡을 잡고, 땡이 없으면 망통이에요.", amhaeng: "4월 · 7월 열끗 두 장은 「암행어사」 — 13 · 18광땡을 잡고, 없으면 1끗이에요.", gusa: "4월과 9월은 「구사」 — 남은 사람의 가장 센 패가 알리보다 아래면 다시 쳐요.", mgusa: "4월 열끗과 9월 열끗은 「멍텅구리 구사」 — 장땡보다 아래면 다시 쳐요." }[e.special];
  if (e.score >= 10) return `이름이 붙은 짝이에요(알리 1·2, 독사 1·4, 구삥 1·9, 장삥 1·10, 장사 4·10, 세륙 4·6) → ${e.name}.`;
  return `짝도 이름도 없으면 두 달을 더한 끝자리(끗): ${sumText(p)} → ${e.name}. 9는 갑오, 0은 망통이에요.`;
}
const NAMES = [...new Set(pairs.map((p) => S.evaluate(p[0], p[1]).name))];
const nameProblem = (lv, p) => {
  const e = S.evaluate(p[0], p[1]);
  const near = NAMES.filter((n) => /땡/.test(e.name) ? /땡/.test(n) : /끗|갑오|망통/.test(e.name) ? /끗|갑오|망통/.test(n) : !/끗|망통|갑오/.test(n));
  const r = choices(e.name, near.length >= 4 ? near : NAMES);
  return { g: "seotda", lv, k: "name", q: "이 두 장의 족보 이름은?", s: [{ t: "", h: p, mark: 1 }], ...r, x: why1(p), v: { c: p } };
};
const kindOf = (p) => { const e = S.evaluate(p[0], p[1]); return e.special ? "sp" : e.score > 100 ? "ttang" : e.score >= 10 ? "named" : "kkut"; };
const ofKind = (k) => shuffle(pairs.filter((p) => kindOf(p) === k));
ofKind("ttang").slice(0, 13).concat(ofKind("named").slice(0, 18), ofKind("kkut").slice(0, 25)).forEach((p) => add(nameProblem(1, p)));
ofKind("sp").forEach((p) => add(nameProblem(3, p)));
function duel(a, b) {
  const r = S.showdown([S.evaluate(a[0], a[1]), S.evaluate(b[0], b[1])]);
  return { r, ans: r.replay ? "다시 친다" : r.winners.length > 1 ? "비긴다" : r.winners[0] === 0 ? "가 쪽" : "나 쪽" };
}
function duelProblem(lv, a, b, opts) {
  const { r, ans } = duel(a, b);
  const ea = S.evaluate(a[0], a[1]), eb = S.evaluate(b[0], b[1]);
  let x = `가 쪽은 ${ea.name}, 나 쪽은 ${eb.name}. ` + r.notes.join(" ");
  if (!r.notes.length) x += r.winners.length > 1 ? "족보가 똑같아 판돈을 나눠요." : "순서: 광땡 > 땡 > 알리 > 독사 > 구삥 > 장삥 > 장사 > 세륙 > 갑오 … 망통.";
  return { g: "seotda", lv, k: "duel", q: "두 사람이 겨뤄요. 어떻게 될까요?", s: [{ t: "가", h: a, mark: 1 }, { t: "나", h: b, mark: 1 }], ...fixed(opts, ans), x, v: { a, b } };
}
const apart = (a, b) => !a.some((x) => b.includes(x));
fill(50, (i) => {
  const a = pick(pairs), b = pick(pairs);
  if (!apart(a, b) || S.evaluate(a[0], a[1]).special || S.evaluate(b[0], b[1]).special) return null;
  const { ans } = duel(a, b);
  if (ans === "비긴다" && i % 8 !== 0) return null;
  return duelProblem(2, a, b, ["가 쪽", "나 쪽", "비긴다"]);
});
const FOUR = ["가 쪽", "나 쪽", "비긴다", "다시 친다"];
const spPairs = pairs.filter((p) => S.evaluate(p[0], p[1]).special);
fill(50, (i) => {
  const a = pick(spPairs), sp = S.evaluate(a[0], a[1]).special;
  const want = i % 2 === 0;   // 특수패가 통하는 경우와 안 통하는 경우를 번갈아
  const b = pick(pairs);
  if (!apart(a, b)) return null;
  const e = S.evaluate(b[0], b[1]);
  const { r } = duel(a, b);
  const works = sp === "ttj" || sp === "amhaeng" ? r.eff[0] !== S.evaluate(a[0], a[1]).score : !!r.replay;
  if (works !== want) return null;
  if (!want && rnd() < 0.7 && !(sp === "ttj" ? e.score > 100 : sp === "amhaeng" ? e.score > 200 : e.score >= 15)) return null;
  return rnd() < 0.5 ? duelProblem(3, a, b, FOUR) : duelProblem(3, b, a, FOUR);
});

/* ════ 블랙잭 ════ */
const SUITS = ["S", "H", "D", "C"];
const C = (r, s) => ({ r, s: s || pick(SUITS) });
const code = (c) => c.s + c.r;
const C_ = (t, cards) => ({ t, c: cards.map(code) });
const RK = ["", "A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"];
function deal(n) {   // 서로 다른 카드
  const used = new Set(), a = [];
  while (a.length < n) { const c = C(1 + int(13)); if (!used.has(code(c))) { used.add(code(c)); a.push(c); } }
  return a;
}
const totalText = (v) => (v.total > 21 ? v.total + " — 버스트" : (v.soft ? "소프트 " : "하드 ") + v.total);
const addWhy = (cards) => {
  const raw = cards.reduce((a, c) => a + (c.r === 1 ? 1 : Math.min(c.r, 10)), 0), v = BJ.value(cards);
  const aces = cards.filter((c) => c.r === 1).length;
  const face = cards.some((c) => c.r > 10) ? "J · Q · K 는 10 이에요. " : "";
  if (!aces) return face + `${cards.map((c) => Math.min(c.r, 10)).join(" + ")} = ${raw}. A 가 없으니 「하드」예요.`;
  return face + `A 를 모두 1 로 세면 ${raw}. ` + (v.soft ? `A 하나를 11 로 세도 21 이하라 ${v.total} — A 를 11 로 세고 있으니 「소프트」예요.` : `A 를 11 로 세면 ${raw + 10} 이라 넘어요. 그래서 1 로 센 ${raw} — 「하드」예요.`);
};
fill(44, (i) => {
  const cards = deal(2 + int(i % 3 === 0 ? 3 : 2));
  if (i % 2 === 0 && !cards.some((c) => c.r === 1)) return null;
  const v = BJ.value(cards);
  if (v.total > 21 && i % 7 !== 1) return null;
  const right = totalText(v);
  const alt = [v.total - 10, v.total + 10, v.total - 1, v.total + 1].filter((t) => t >= 4 && t <= 31);
  const wrong = [totalText({ total: v.total, soft: !v.soft && v.total <= 21 }), ...alt.map((t) => totalText({ total: t, soft: false })), ...alt.map((t) => totalText({ total: t, soft: t <= 21 && t >= 12 }))];
  return { g: "blackjack", lv: 1, k: "total", q: "이 손의 합은?", s: [C_("내 카드", cards)], ...choices(right, wrong), x: addWhy(cards), v: { c: cards.map(code) } };
});
const PAY = { blackjack: "블랙잭(처음 두 장 21)으로 이겼어요", win: "보통으로 이겼어요", push: "비겼어요", double: "더블을 하고 이겼어요", insure: "" };
fill(16, () => {
  const bet = pick([100, 200, 300, 400, 500, 1000]), how = pick(["blackjack", "blackjack", "win", "push", "double"]);
  const back = how === "blackjack" ? bet + Math.floor(bet * 3 / 2) : how === "win" ? bet * 2 : how === "push" ? bet : bet * 4;
  const w = [bet, bet * 2, bet * 3, bet * 4, bet + Math.floor(bet * 3 / 2), bet * 1.5].filter((x) => x !== back);
  const r = choices(back, w);
  const o = r.o.slice().sort((a, b) => a - b);
  const x = { blackjack: `블랙잭은 건 돈의 1.5배를 따요(3:2). ${bet} + ${bet * 1.5} = ${back}냥.`, win: `건 돈만큼 따요. 건 돈 ${bet} + 딴 돈 ${bet} = ${back}냥.`, push: "비기면 건 돈만 그대로 돌려받아요.", double: `더블은 건 돈을 ${bet * 2}냥으로 늘린 것이라, 이기면 ${back}냥을 돌려받아요.` }[how];
  return { g: "blackjack", lv: 1, k: "pay", q: `${bet}냥을 걸었는데 ${PAY[how]}. 돌려받는 돈(건 돈 포함)은?`, s: [], o: o.map((n) => n.toLocaleString("en-US") + "냥"), a: o.indexOf(back), x, v: { bet, how } };
});
const MOVE = { hit: "히트(한 장 더)", stand: "스탠드(그만)", double: "더블(두 배, 한 장만)", split: "스플릿(나누기)" };
function stratProblem(lv, cards, up) {
  const pair = cards[0].r === cards[1].r;
  const can = { hit: true, stand: true, double: true, split: pair };
  const best = BJ.strategy(cards, up, can);
  const o = ["hit", "stand", "double"].concat(pair ? ["split"] : []);
  return { g: "blackjack", lv, k: "move", q: `딜러 앞장이 ${RK[up.r]}. 무엇을 하는 것이 가장 좋을까요?`, s: [C_("딜러 앞장", [up]), C_("내 카드", cards)], o: o.map((k) => MOVE[k]), a: o.indexOf(best),
    x: BJ.why(best, cards, up), v: { c: cards.map(code), up: code(up) } };
}
const twoCards = (f) => () => { const [a, b, u] = deal(3); const cards = [a, b]; if (BJ.isNatural(cards) || !f(cards, BJ.value(cards))) return null; return [cards, u]; };
const hardGen = twoCards((c, v) => !v.soft && c[0].r !== c[1].r && v.total >= 5 && v.total <= 19);
const softGen = twoCards((c, v) => v.soft && c[0].r !== c[1].r);
const pairGen = () => { const r = 1 + int(13), u = C(1 + int(13)); return [[C(r, "S"), C(r, "H")], u]; };
const used = new Set();
const keyed = (lv, gen) => () => {
  const g = gen(); if (!g) return null;
  const [cards, up] = g, v = BJ.value(cards);
  const key = [v.total, v.soft, cards[0].r === cards[1].r, Math.min(up.r, 10)].join();
  if (used.has(key)) return null;
  used.add(key);
  return stratProblem(lv, cards, up);
};
fill(60, keyed(2, hardGen));
fill(40, keyed(3, softGen));
fill(40, keyed(3, pairGen));

/* ════ 바카라 ════ */
const val = (c) => BC.value(c);
const addLine = (cards) => BC.countLine(cards) + (cards.some((c) => c.r >= 10) ? " (10 · J · Q · K 는 0)" : "");
fill(44, (i) => {
  const cards = deal(i % 3 === 0 ? 3 : 2), t = BC.total(cards);
  const o = [t, ...take([0, 1, 2, 3, 4, 5, 6, 7, 8, 9].filter((x) => x !== t), 3)].sort((a, b) => a - b);
  return { g: "baccarat", lv: 1, k: "total", q: "이 카드들은 몇 끗일까요?", s: [C_("카드", cards)], o: o.map((x) => x + "끗"), a: o.indexOf(t), x: addLine(cards), v: { c: cards.map(code) } };
});
const DRAW4 = ["한 장 더 받는다", "받지 않는다"];
fill(30, () => {
  const [a, b, c, d] = deal(4), p = [a, b], bk = [c, d];
  const pt = BC.total(p), bt = BC.total(bk), natural = pt >= 8 || bt >= 8;
  if (natural && rnd() < 0.7) return null;
  const draws = !natural && BC.playerDraws(pt);
  return { g: "baccarat", lv: 2, k: "pdraw", q: "플레이어는 셋째 장을 받을까요?", s: [C_("플레이어", p), C_("뱅커", bk)], ...fixed(DRAW4, DRAW4[draws ? 0 : 1]),
    x: natural ? `플레이어 ${pt}끗, 뱅커 ${bt}끗. 한쪽이라도 8 · 9(내추럴)면 둘 다 더 받지 않아요.` : `플레이어 ${pt}끗. 0~5 면 받고, 6 · 7 이면 서요.`, v: { p: p.map(code), b: bk.map(code) } };
});
const WIN3 = ["플레이어 승", "뱅커 승", "타이(비김)"];
fill(20, () => {
  const [a, b, c, d] = deal(4), p = [a, b], bk = [c, d];
  const pt = BC.total(p), bt = BC.total(bk);
  if (!(pt >= 8 || bt >= 8 || (pt >= 6 && bt >= 6))) return null;
  const w = pt > bt ? 0 : bt > pt ? 1 : 2;
  return { g: "baccarat", lv: 1, k: "winner", q: "더 받는 카드가 없는 판이에요. 누가 이겼을까요?", s: [C_("플레이어", p), C_("뱅커", bk)], ...fixed(WIN3, WIN3[w]),
    x: `플레이어 ${pt}끗 : 뱅커 ${bt}끗. 9 에 더 가까운 쪽이 이기고, 같으면 타이예요.`, v: { p: p.map(code), b: bk.map(code) } };
});
fill(44, (i) => {
  const [a, b, c, d, e] = deal(5), p = [a, b], bk = [c, d];
  const pt = BC.total(p), bt = BC.total(bk);
  if (pt > 5 || bt > 7 || bt < 0) return null;
  if (bt < 3 && i % 5 !== 0) return null;
  const third = val(e), draws = BC.bankerDraws(bt, third);
  const rule = { 0: "언제나 받아요", 1: "언제나 받아요", 2: "언제나 받아요", 3: "플레이어 셋째가 8 이 아니면 받아요", 4: "셋째가 2~7 이면 받아요", 5: "셋째가 4~7 이면 받아요", 6: "셋째가 6 · 7 이면 받아요", 7: "언제나 서요" }[bt];
  return { g: "baccarat", lv: 3, k: "bdraw", q: `플레이어가 셋째 장을 받았어요. 뱅커도 받을까요?`, s: [C_("플레이어", p), C_("플레이어 셋째 장", [e]), C_("뱅커", bk)], ...fixed(DRAW4, DRAW4[draws ? 0 : 1]),
    x: `뱅커 ${bt}끗은 ${rule}. 플레이어 셋째 장은 ${third}끗 → ${draws ? "받아요" : "서요"}. (표를 다 못 외워도 괜찮아요. 놀이가 알아서 해 줘요.)`, v: { p: p.map(code), b: bk.map(code), third: code(e) } };
});
const SPOT_Q = { player: "플레이어", banker: "뱅커", tie: "타이", pp: "플레이어 페어", bp: "뱅커 페어" };
fill(30, (i) => {
  const spot = ["player", "banker", "tie", "banker", "pp", "bp"][i % 6], bet = pick([100, 200, 300, 400, 500, 1000, 2000]);
  const won = spot === "tie" ? "tie" : spot === "player" ? pick(["player", "player", "tie", "banker"]) : spot === "banker" ? pick(["banker", "banker", "tie", "player"]) : pick(["player", "banker"]);
  const r = { winner: won, pp: spot === "pp", bp: spot === "bp" };
  const back = BC.payOne(spot, bet, r);
  const w = [0, bet, bet * 2, bet + Math.floor(bet * 95 / 100), bet * 9, bet * 8, bet * 12, bet * 11].filter((x) => x !== back);
  const c = choices(back, w);
  const o = c.o.slice().sort((a, b) => a - b);
  const head = spot === "pp" || spot === "bp" ? "그 페어가 나왔어요" : won === "tie" ? "결과는 타이(비김)" : `결과는 ${SPOT_Q[won]} 승`;
  const x = back === 0 ? "다른 쪽이 이겨서 건 돈을 잃었어요." : back === bet ? "타이가 나오면 플레이어 · 뱅커에 건 돈은 그대로 돌려줘요." :
    spot === "banker" ? `뱅커는 1 : 0.95 — 5% 수수료를 떼요. ${bet} + ${back - bet} = ${back}냥.` : spot === "player" ? `플레이어는 1 : 1. ${bet} + ${bet} = ${back}냥.` :
    spot === "tie" ? `타이는 8 : 1. ${bet} + ${bet * 8} = ${back}냥.` : `페어는 11 : 1. ${bet} + ${bet * 11} = ${back}냥.`;
  return { g: "baccarat", lv: 2, k: "pay", q: `${SPOT_Q[spot]}에 ${bet.toLocaleString("en-US")}냥. ${head}. 돌려받는 돈(건 돈 포함)은?`, s: [], o: o.map((n) => n.toLocaleString("en-US") + "냥"), a: o.indexOf(back), x, v: { spot, bet, winner: won } };
});

/* ════ 포커 ════ */
const pk = (score) => PK.handName(score);
const cat = (cards) => pk(PK.evaluate(cards));
const PNAMES = ["하이카드", "원페어", "투페어", "트리플", "스트레이트", "플러시", "풀하우스", "포카드", "스트레이트 플러시"];
const PWHY = { "하이카드": "짝도 줄도 없어요. 가장 높은 한 장으로 겨뤄요.", "원페어": "같은 숫자 두 장이 한 쌍.", "투페어": "같은 숫자 두 장이 두 쌍.", "트리플": "같은 숫자 세 장.", "스트레이트": "숫자 다섯 개가 차례로 이어져요(무늬는 상관없음, A 는 맨 위나 맨 아래).", "플러시": "같은 무늬 다섯 장.", "풀하우스": "세 장 + 두 장.", "포카드": "같은 숫자 네 장.", "스트레이트 플러시": "같은 무늬로 숫자까지 이어진 다섯 장.", "로열 플러시": "같은 무늬의 10 J Q K A — 가장 센 패." };
const rv = () => 1 + int(13), suit = () => pick(SUITS);
const diffR = (n, ex = []) => take([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13].filter((r) => !ex.includes(r)), n);
const suits = (n) => take(SUITS, n);
// 원하는 족보의 다섯 장 만들기
function makeHand(name) {
  for (let t = 0; t < 2000; t++) {
    let h;
    if (name === "원페어") { const [a, b, c, d] = diffR(4), s = suits(2); h = [C(a, s[0]), C(a, s[1]), C(b), C(c), C(d)]; }
    else if (name === "투페어") { const [a, b, c] = diffR(3), s = suits(2), u = suits(2); h = [C(a, s[0]), C(a, s[1]), C(b, u[0]), C(b, u[1]), C(c)]; }
    else if (name === "트리플") { const [a, b, c] = diffR(3), s = suits(3); h = [C(a, s[0]), C(a, s[1]), C(a, s[2]), C(b), C(c)]; }
    else if (name === "풀하우스") { const [a, b] = diffR(2), s = suits(3), u = suits(2); h = [C(a, s[0]), C(a, s[1]), C(a, s[2]), C(b, u[0]), C(b, u[1])]; }
    else if (name === "포카드") { const [a, b] = diffR(2); h = SUITS.map((s) => C(a, s)).concat([C(b)]); }
    else if (name === "스트레이트" || name === "스트레이트 플러시") { const low = 1 + int(10), s = suit(); h = [0, 1, 2, 3, 4].map((i) => C((low + i - 1) % 13 + 1, name === "스트레이트" ? suit() : s)); }
    else if (name === "로열 플러시") { const s = suit(); h = [10, 11, 12, 13, 1].map((r) => C(r, s)); }
    else if (name === "플러시") { const s = suit(); h = diffR(5).map((r) => C(r, s)); }
    else h = diffR(5).map((r) => C(r));
    if (new Set(h.map(code)).size === 5 && cat(h) === name) return shuffle(h);
  }
  throw new Error("못 만듦 " + name);
}
const ALLNAMES = PNAMES.concat(["로열 플러시"]);
const COUNT_L1 = { "하이카드": 4, "원페어": 6, "투페어": 7, "트리플": 7, "스트레이트": 8, "플러시": 7, "풀하우스": 7, "포카드": 5, "스트레이트 플러시": 4, "로열 플러시": 2 };
for (const name in COUNT_L1) fill(COUNT_L1[name], () => {
  const h = makeHand(name);
  const i = ALLNAMES.indexOf(name);
  const near = ALLNAMES.filter((n, j) => Math.abs(j - i) <= 3);
  return { g: "poker", lv: 1, k: "name", q: "이 다섯 장의 족보는?", s: [C_("", h)], ...choices(name, near), x: `${PK.describe(h)} — ${PWHY[name]}`, v: { c: h.map(code) } };
});
const WHO = ["가 쪽", "나 쪽", "비긴다(나눔)"];
const winner = (a, b) => { const x = PK.evaluate(a), y = PK.evaluate(b); return x > y ? 0 : y > x ? 1 : 2; };
const disjoint = (a, b) => { const s = new Set(a.map(code)); return b.every((c) => !s.has(code(c))); };
fill(44, (i) => {
  const kicker = i >= 16;   // 같은 족보끼리(키커)
  const n1 = pick(PNAMES.slice(0, 8)), n2 = kicker ? n1 : pick(PNAMES);
  if (!kicker && n1 === n2) return null;
  let a = makeHand(n1), b = makeHand(n2);
  if (kicker && ["원페어", "투페어", "트리플", "하이카드"].includes(n1) && i % 3) {
    // 짝 숫자를 같게 맞춰 남은 장(키커)으로 갈리게
    const count = (h) => { const m = {}; h.forEach((c) => (m[c.r] = (m[c.r] || 0) + 1)); return m; };
    const ma = count(a), mains = Object.keys(ma).filter((r) => ma[r] > 1).map(Number);
    const rest = diffR(5 - mains.reduce((s, r) => s + ma[r], 0), mains);
    const u = a.map(code);
    b = [];
    mains.forEach((r) => take(SUITS, ma[r]).forEach((s) => b.push(C(r, s))));
    rest.forEach((r) => b.push(C(r)));
    if (n1 === "하이카드") { const keep = a.slice().sort((x, y) => (y.r === 1 ? 14 : y.r) - (x.r === 1 ? 14 : x.r))[0]; b = [C(keep.r, pick(SUITS.filter((s) => s !== keep.s))), ...diffR(4, [keep.r]).map((r) => C(r))]; }
    if (b.length !== 5 || cat(b) !== n1 || u.length !== 5) return null;
  }
  if (!disjoint(a, b) || new Set(b.map(code)).size !== 5) return null;
  const w = winner(a, b);
  if (w === 2 && i % 9) return null;
  let x = `가 쪽은 ${PK.describe(a)}, 나 쪽은 ${PK.describe(b)}. `;
  if (cat(a) !== cat(b)) x += "족보가 더 위인 쪽이 이겨요.";
  else if (w === 2) x += "숫자까지 모두 같아 나눠 가져요(무늬는 겨루지 않아요).";
  else x += PK.describe(a) !== PK.describe(b) ? "같은 족보면 그 족보를 만든 숫자가 높은 쪽이 이겨요." : "족보 숫자까지 같으면 남은 카드(키커)를 높은 것부터 하나씩 견줘요.";
  return { g: "poker", lv: 2, k: "duel", q: "누가 이길까요?", s: [C_("가", a), C_("나", b)], ...fixed(WHO, WHO[w]), x, v: { a: a.map(code), b: b.map(code) } };
});
fill(40, () => {
  const d = deal(7), hole = d.slice(0, 2), board = d.slice(2);
  const name = cat(d), i = ALLNAMES.indexOf(name);
  if (i < 1) return null;
  if (i === 1 && rnd() < 0.85) return null;
  if (i === 2 && rnd() < 0.7) return null;
  const near = ALLNAMES.slice(0, 8).filter((n, j) => Math.abs(j - i) <= 3);
  return { g: "poker", lv: 2, k: "best7", q: "내 두 장과 깔린 다섯 장. 내 가장 좋은 족보는?", s: [C_("내 패", hole), C_("깔린 패", board)], ...choices(name, near),
    x: `일곱 장 가운데 가장 좋은 다섯 장은 ${PK.bestFive(d).map((c) => RK[c.r] + { S: "♠", H: "♥", D: "♦", C: "♣" }[c.s]).join(" ")} — ${PK.describe(d)}.`, v: { c: d.map(code) } };
});
fill(30, () => {
  // 일부러 플러시 · 스트레이트 · 풀하우스가 나오게
  const base = makeHand(pick(["플러시", "스트레이트", "풀하우스", "투페어", "트리플"]));
  const more = deal(6).filter((c) => !base.some((x) => code(x) === code(c))).slice(0, 2);
  const d = shuffle(base.concat(more)), best = PK.evaluate(d);
  const five = PK.bestFive(d);
  const wrong = [];
  for (let t = 0; t < 60 && wrong.length < 3; t++) {
    const f = take(d, 5);
    if (PK.evaluate(f) < best && !wrong.some((w) => w.map(code).sort().join() === f.map(code).sort().join())) wrong.push(f);
  }
  if (wrong.length < 3 || more.length < 2) return null;
  const sortR = (h) => h.slice().sort((a, b) => (b.r === 1 ? 14 : b.r) - (a.r === 1 ? 14 : a.r));
  const r = choices(sortR(five), wrong.map(sortR));
  return { g: "poker", lv: 3, k: "five", q: "일곱 장에서 가장 센 다섯 장을 고른 것은?", s: [C_("일곱 장", d)], o: r.o.map((f) => ({ c: f.map(code) })), a: r.a,
    x: `${PK.describe(d)} 이 가장 좋아요. 일곱 장 가운데 다섯 장만 골라 겨뤄요.`, v: { c: d.map(code) } };
});
// 아웃
const unseen = (known) => { const s = new Set(known.map(code)); const a = []; for (const su of SUITS) for (let r = 1; r <= 13; r++) if (!s.has(su + r)) a.push({ r, s: su }); return a; };
const outsOf = (known, cats) => unseen(known).filter((c) => cats.includes(cat(known.concat([c]))));
const OUT_KIND = [
  { name: "플러시", cats: ["플러시", "스트레이트 플러시", "로열 플러시"], ask: "플러시가 되는", gen: () => { const s = suit(), rs = diffR(4); const o = take(SUITS.filter((x) => x !== s), 1)[0]; return [C(rs[0], s), C(rs[1], s), C(rs[2], s), C(rs[3], s), C(diffR(1, rs)[0], o)]; }, why: "같은 무늬는 13장, 그 가운데 4장이 이미 보이니 남은 것은 9장" },
  { name: "양쪽 스트레이트", cats: ["스트레이트", "스트레이트 플러시", "로열 플러시"], ask: "스트레이트가 되는", gen: () => { const low = 2 + int(8); const rs = [low, low + 1, low + 2, low + 3]; return rs.map((r) => C(r)).concat([C(diffR(1, [...rs, low - 1, (low + 3) % 13 + 1])[0])]); }, why: "양쪽 끝 숫자 두 가지 × 4장 = 8장" },
  { name: "속 스트레이트", cats: ["스트레이트", "스트레이트 플러시", "로열 플러시"], ask: "스트레이트가 되는", gen: () => { const low = 2 + int(8); const gap = 1 + int(3); const rs = [0, 1, 2, 3, 4].filter((i) => i !== gap).map((i) => (low + i - 1) % 13 + 1); return rs.map((r) => C(r)).concat([C(diffR(1, [...rs, (low + gap - 1) % 13 + 1])[0])]); }, why: "가운데 빠진 숫자 한 가지 × 4장 = 4장" },
  { name: "풀하우스", cats: ["풀하우스", "포카드"], ask: "풀하우스 이상이 되는", gen: () => { const [a, b, c] = diffR(3), s = suits(2), u = suits(2); return [C(a, s[0]), C(a, s[1]), C(b, u[0]), C(b, u[1]), C(c)]; }, why: "두 쌍의 숫자가 각각 2장씩 남아 4장" },
  { name: "트리플", cats: ["트리플", "풀하우스", "포카드"], ask: "트리플 이상이 되는", gen: () => { const [a, b, c, d] = diffR(4), s = suits(2); return [C(a, s[0]), C(a, s[1]), C(b), C(c), C(d)]; }, why: "같은 숫자 4장 가운데 2장을 들었으니 남은 것은 2장" },
];
const OUT_EXPECT = { "플러시": 9, "양쪽 스트레이트": 8, "속 스트레이트": 4, "풀하우스": 4, "트리플": 2 };
fill(40, (i) => {
  const k = OUT_KIND[i % 5];
  const all = shuffle(k.gen()), d = all;
  if (new Set(d.map(code)).size !== 5) return null;
  const now = cat(d);
  if (k.cats.includes(now) || (k.name !== "풀하우스" && k.name !== "트리플" && now !== "하이카드")) return null;
  // 플러시 · 스트레이트 문제에는 다른 드로가 섞이지 않게
  if (k.name === "플러시" && outsOf(d, ["스트레이트", "스트레이트 플러시"]).some((c) => cat(d.concat([c])) === "스트레이트")) return null;
  if (/스트레이트/.test(k.name) && Math.max(...SUITS.map((s) => d.filter((c) => c.s === s).length)) >= 4) return null;
  const n = outsOf(d, k.cats).length;
  if (n !== OUT_EXPECT[k.name]) return null;
  return { g: "poker", lv: 3, k: "outs", q: `플랍까지 본 내 다섯 장. 다음 한 장이 무엇이면 ${k.ask} 카드(아웃)가 몇 장 남았을까요?`, s: [C_("내 패 + 깔린 패", d)], ...numbers(n, "장", [-3, -2, -1, 1, 2, 4, 5]),
    x: `${k.why}. 그래서 아웃은 ${n}장이에요.`, v: { c: d.map(code), cats: k.cats } };
});
fill(14, () => {
  const outs = pick([4, 5, 6, 8, 9, 12, 15]), two = rnd() < 0.5;
  const v = outs * (two ? 4 : 2);
  const w = [outs, outs * 2, outs * 4, outs * 6, outs * 8].filter((x) => x !== v && x <= 100);
  const r = choices(v, w);
  const o = r.o.slice().sort((a, b) => a - b);
  return { g: "poker", lv: 3, k: "rule24", q: `아웃이 ${outs}장. ${two ? "턴과 리버 두 장을 다 볼 때" : "다음 한 장만 볼 때"} 이길 패가 될 확률은 대략?`, s: [], o: o.map((x) => "약 " + x + "%"), a: o.indexOf(v),
    x: `2와 4 법칙: 한 장이면 아웃 × 2, 두 장이면 아웃 × 4. ${outs} × ${two ? 4 : 2} = 약 ${v}%.`, v: { outs, two } };
});
const CALL = ["콜(따라간다)", "폴드(접는다)"];
fill(30, (i) => {
  const pot = pick([200, 300, 400, 500, 600, 800, 1000]), bet = pick([pot / 4, pot / 2, pot, pot / 2]);
  const win = pick([9, 17, 19, 20, 25, 32, 35, 45, 54]);
  const need = bet / (pot + bet + bet) * 100;
  if (Math.abs(win - need) < 5) return null;
  const call = win > need;
  if (call !== (i % 2 === 0)) return null;
  return { g: "poker", lv: 3, k: "odds", q: `팟에 ${pot}냥, 상대가 ${bet}냥을 걸었어요. 내가 이길 확률은 약 ${win}%. 길게 보면 어느 쪽이 이득일까요?`, s: [], ...fixed(CALL, CALL[call ? 0 : 1]),
    x: `낼 돈 ${bet} ÷ (팟 ${pot} + 상대 ${bet} + 낼 돈 ${bet}) = 약 ${Math.round(need)}%. 이보다 이길 확률이 ${call ? "높으니 콜이 이득" : "낮으니 폴드가 나아요"}. (뒤에 더 걸 돈은 없다고 친 셈이에요.)`, v: { pot, bet, win } };
});

/* ════ 족보 확률표 ════ */
const stats = {};
{   // 섯다 190가지
  const m = {};
  pairs.forEach((p) => { const e = S.evaluate(p[0], p[1]); (m[e.name] = m[e.name] || { name: e.name, score: e.score, sp: !!e.special, n: 0 }).n++; });
  stats.seotda = Object.values(m).sort((a, b) => (a.sp - b.sp) || (b.score - a.score)).map(({ name, n, sp }) => ({ name, n, sp }));
}
{   // 포커 5장 · 7장 전수
  const deck = unseen([]);
  const count = (k) => {
    const c = {}, h = new Array(k);
    const rec = (start, d) => {
      if (d === k) { const s = PK.evaluate(h); const key = Math.floor(s / Math.pow(15, 5)) === 8 && PK.handName(s) === "로열 플러시" ? 9 : Math.floor(s / Math.pow(15, 5)); c[key] = (c[key] || 0) + 1; return; }
      for (let i = start; i <= 52 - (k - d); i++) { h[d] = deck[i]; rec(i + 1, d + 1); }
    };
    rec(0, 0);
    return c;
  };
  const five = count(5), seven = process.env.SKIP7 ? {} : count(7);
  stats.poker = ALLNAMES.map((name, i) => ({ name, five: five[i] || 0, seven: seven[i] || 0 }));
}

fs.writeFileSync(path.join(HALL, "nori_school_data.js"),
  "/* 「셈 교실」 문제 · 족보 확률표 — nori/tools/make_school.js 가 만든 파일(손으로 고치지 말 것). 검산: node nori/tools/check_school.js */\n" +
  "window.NORI_SCHOOL = " + JSON.stringify({ stats }) + ";\n" +
  "window.NORI_SCHOOL.problems = [\n" + out.map((p) => JSON.stringify(p)).join(",\n") + "\n];\n");
const by = {};
out.forEach((p) => { by[p.g] = by[p.g] || [0, 0, 0, 0]; by[p.g][p.lv - 1]++; by[p.g][3]++; });
console.log("문제", out.length, JSON.stringify(by));

// 「셈 교실」 문제 검산: 만든 쪽의 정답 표시를 믿지 않고 v(문제의 자료)만 보고 놀이 판정 코드로 다시 판정한다.
//   node check_school.js      모두 통과하면 「틀림 0」. 정답이 다르거나 맞는 보기가 하나가 아니면 알려 줌.
const fs = require("fs");
const path = require("path");
const { HALL, Hwatu: H, need } = require("./load.js");
const G = need("gostop_rules.js");
const S = need("seotda_ai.js");
const BJ = need("blackjack.js");
const BC = need("baccarat.js");
const PK = need("poker_ai.js");
const data = {};
new Function("window", fs.readFileSync(path.join(HALL, "nori_school_data.js"), "utf8"))(data);
const P = data.NORI_SCHOOL.problems;

const card = (id) => H.byId(id);
const cards = (a) => a.map(card);
const pc = (s) => ({ s: s[0], r: +s.slice(1) });
const pcs = (a) => a.map(pc);
const won = (n) => n.toLocaleString("en-US") + "냥";
const PCAT = (c) => PK.handName(PK.evaluate(c));
const MOVE = { hit: "히트", stand: "스탠드", double: "더블", split: "스플릿" };
const fails = [];
// 보기 가운데 test 를 통과하는 것이 딱 하나이고 그것이 정답 번호인지
const only = (p, test) => {
  const ok = p.o.map((o, i) => (test(o, i) ? i : -1)).filter((i) => i >= 0);
  if (ok.length !== 1 || ok[0] !== p.a) fails.push([p.id, p.k, "맞는 보기 " + JSON.stringify(ok) + " / 정답 " + p.a]);
};
const is = (p, text) => only(p, (o) => o === text);
const must = (p, cond, msg) => { if (!cond) fails.push([p.id, p.k, msg]); };

const CHECK = {
  "hwatu.month": (p) => is(p, card(p.v.c).month + "월"),
  "hwatu.match": (p) => only(p, (o) => card(o.h).month === card(p.v.c).month && o.h !== p.v.c),
  "hwatu.kind": (p) => { must(p, !card(p.v.c).gukjin, "국진은 두 가지로 쳐서 안 됨"); is(p, card(p.v.c).typeName); },
  "hwatu.set": (p) => only(p, (o) => cards(p.v.c).every({ 고도리: (c) => c.godori, 홍단: (c) => c.dan === "hong", 청단: (c) => c.dan === "cheong", 초단: (c) => c.dan === "cho" }[o])),
  "hwatu.member": (p) => only(p, (o) => { const c = card(o.h); return p.v.set === "고도리" ? c.godori : c.dan === { 홍단: "hong", 청단: "cheong", 초단: "cho" }[p.v.set]; }),
  "hwatu.picount": (p) => is(p, G.scoreWith(cards(p.v.c), false).pi + "장"),
  "hwatu.has": (p) => only(p, (o) => H.CARDS.some((c) => c.month === parseInt(o) && c.typeName === p.v.want) !== p.v.none),
  "gostop.score": (p) => is(p, G.score({ cap: cards(p.v.cap), gukjin: null }).total + "점"),
  "gostop.go": (p) => is(p, G.goPoints(p.v.base, p.v.go) + "점"),
  "gostop.bak": (p) => {
    const r = G.settle({ mode: "matgo", carry: 0, players: [{ cap: cards(p.v.cap), go: 0, shake: 0 }, { cap: cards(p.v.lcap), go: 0, shake: 0 }] }, 0);
    const l = r.losers[0];
    must(p, r.score.total >= 7, "날 수 없는 점수");
    is(p, l.pibak && l.gwangbak ? "피박과 광박 둘 다" : l.pibak ? "피박" : l.gwangbak ? "광박" : "박이 없다");
  },
  "gostop.settle": (p) => {
    const r = G.settle({ mode: "matgo", carry: 0, players: [{ cap: cards(p.v.cap), go: p.v.go, shake: p.v.shake }, { cap: cards(p.v.lcap), go: 0, shake: 0 }] }, 0);
    must(p, r.score.total >= 7 && !r.losers[0].capped, "점수 조건");
    is(p, r.delta[0] + "점");
  },
  "gostop.eat": (p) => only(p, (o) => p.v.floor.some((f) => card(f).month === card(o.h).month)),
  // 뻑 걱정 없는 패: 실제 엔진에서 그 달이 더미에서 뒤집혀도 「뻑」이 안 남
  "gostop.safe": (p) => only(p, (o) => {
    const hand = card(o.h), floor = cards(p.v.floor);
    if (!floor.some((f) => f.month === hand.month)) return false;
    const rest = H.CARDS.filter((c) => c !== hand && !floor.includes(c));
    return rest.every((top) => {
      const s = { mode: "matgo", n: 2, win: 7, carry: 0, turn: 0, ask: [], ppuk: {}, phase: "play", t: null, options: [], deck: [top], floor: floor.slice(),
        players: [0, 1].map(() => ({ hand: [hand, card(o.h === "m01g" ? "m02y" : "m01g")], cap: [], go: 0, goScore: 0, shake: 0, shaken: {}, flips: 0, ppuk: 0, gukjin: null })) };
      const ev = G.apply(s, { type: "card", id: o.h });
      while (s.phase === "pickHand" || s.phase === "draw") ev.push(...(s.phase === "draw" ? G.step(s) : G.apply(s, { type: "pick", id: s.options[0].id })));
      return !ev.some((e) => e.word === "뻑");
    });
  }),
  "gostop.drop": (p) => {
    const gone = cards(p.v.cap), floor = cards(p.v.floor);
    only(p, (o) => { const h = card(o.h); return !floor.some((f) => f.month === h.month) && H.CARDS.filter((c) => c.month === h.month && c !== h).every((c) => gone.includes(c)); });
  },
  "gostop.gostop": (p) => {
    const l = cards(p.v.lcap), t = G.scoreWith(l, false);
    const threat = Object.values(t.dan).some((n) => n >= 2) || t.godori >= 2 || t.gwang >= 2 || t.pi >= 8;
    const stop = p.v.turns <= 2 && threat, go = p.v.turns >= 5 && !threat && t.total <= 2 && t.pi <= 4;
    must(p, stop !== go, "기준이 뚜렷하지 않음");
    is(p, stop ? "스톱" : "고");
  },
  "seotda.name": (p) => is(p, S.evaluate(p.v.c[0], p.v.c[1]).name),
  "seotda.duel": (p) => {
    must(p, new Set(p.v.a.concat(p.v.b)).size === 4, "겹치는 패");
    const r = S.showdown([S.evaluate(...p.v.a), S.evaluate(...p.v.b)]);
    is(p, r.replay ? "다시 친다" : r.winners.length > 1 ? "비긴다" : r.winners[0] === 0 ? "가 쪽" : "나 쪽");
  },
  "blackjack.total": (p) => { const v = BJ.value(pcs(p.v.c)); is(p, v.total > 21 ? v.total + " — 버스트" : (v.soft ? "소프트 " : "하드 ") + v.total); },
  "blackjack.pay": (p) => {
    // 놀이의 Round 로 실제 판을 만들어 돌려받는 돈을 확인
    const deck = { blackjack: [1, 9, 13, 7], win: [10, 10, 10, 7], push: [10, 10, 8, 8], double: [6, 10, 5, 7, 13] }[p.v.how].map((r) => ({ r, s: "S" }));
    const r = new BJ.Round(p.v.bet, () => deck.shift());
    if (p.v.how === "double") r.double(); else if (r.phase === "player") r.stand();
    while (r.phase === "dealer") r.dealerStep();
    is(p, won(r.result().payout));
  },
  "blackjack.move": (p) => {
    const c = pcs(p.v.c), best = BJ.strategy(c, pc(p.v.up), { hit: true, stand: true, double: true, split: c[0].r === c[1].r });
    must(p, !BJ.isNatural(c), "블랙잭 손");
    only(p, (o) => o.startsWith(MOVE[best]));
  },
  "baccarat.total": (p) => is(p, BC.total(pcs(p.v.c)) + "끗"),
  "baccarat.winner": (p) => {
    const q = pcs(p.v.p), b = pcs(p.v.b), d = [q[0], b[0], q[1], b[1]];
    const r = BC.play(() => { must(p, d.length, "셋째 장이 필요한 판"); return d.shift() || { r: 13 }; });
    is(p, { player: "플레이어 승", banker: "뱅커 승", tie: "타이(비김)" }[r.winner]);
  },
  // 셋째 장 문제는 놀이의 play() 에 그 순서로 카드를 넣어 확인
  "baccarat.pdraw": (p) => {
    const q = pcs(p.v.p), b = pcs(p.v.b), d = [q[0], b[0], q[1], b[1], { r: 13 }, { r: 13 }];
    is(p, BC.play(() => d.shift()).p.length === 3 ? "한 장 더 받는다" : "받지 않는다");
  },
  "baccarat.bdraw": (p) => {
    const q = pcs(p.v.p), b = pcs(p.v.b), d = [q[0], b[0], q[1], b[1], pc(p.v.third), { r: 13 }];
    const r = BC.play(() => d.shift());
    must(p, r.p.length === 3 && !r.natural, "플레이어가 셋째 장을 받지 않는 판");
    is(p, r.b.length === 3 ? "한 장 더 받는다" : "받지 않는다");
  },
  "baccarat.pay": (p) => is(p, won(BC.payOne(p.v.spot, p.v.bet, { winner: p.v.winner, pp: p.v.spot === "pp", bp: p.v.spot === "bp" }))),
  "poker.name": (p) => is(p, PCAT(pcs(p.v.c))),
  "poker.duel": (p) => {
    const a = pcs(p.v.a), b = pcs(p.v.b);
    must(p, new Set(p.v.a.concat(p.v.b)).size === 10, "겹치는 카드");
    const x = PK.evaluate(a), y = PK.evaluate(b);
    is(p, x > y ? "가 쪽" : y > x ? "나 쪽" : "비긴다(나눔)");
  },
  "poker.best7": (p) => is(p, PCAT(pcs(p.v.c))),
  "poker.five": (p) => {
    const d = pcs(p.v.c), best = PK.evaluate(d);
    only(p, (o) => o.c.every((x) => p.v.c.includes(x)) && new Set(o.c).size === 5 && PK.evaluate(pcs(o.c)) === best);
  },
  "poker.outs": (p) => {
    let n = 0;
    for (const s of "SHDC") for (let r = 1; r <= 13; r++) if (!p.v.c.includes(s + r) && p.v.cats.includes(PCAT(pcs(p.v.c).concat({ r, s })))) n++;
    is(p, n + "장");
  },
  "poker.rule24": (p) => is(p, "약 " + p.v.outs * (p.v.two ? 4 : 2) + "%"),
  "poker.odds": (p) => {
    const need = p.v.bet / (p.v.pot + 2 * p.v.bet) * 100;
    must(p, Math.abs(p.v.win - need) >= 5, "너무 아슬아슬");
    is(p, p.v.win > need ? "콜(따라간다)" : "폴드(접는다)");
  },
};

const idSet = new Set();
for (const p of P) {
  must(p, !idSet.has(p.id), "id 겹침"); idSet.add(p.id);
  must(p, p.q && p.x && p.lv >= 1 && p.lv <= 3 && p.o.length >= 2, "빠진 칸");
  must(p, new Set(p.o.map((o) => JSON.stringify(o))).size === p.o.length, "같은 보기");
  must(p, p.a >= 0 && p.a < p.o.length, "정답 번호");
  must(p, !/undefined|NaN|null/.test(p.q + p.x + JSON.stringify(p.o)), "깨진 글");
  // 보여 주는 패가 실제 패인지
  for (const s of p.s) {
    if (s.h) must(p, s.h.every((i) => card(i)) && new Set(s.h).size === s.h.length, "화투 id");
    if (s.c) must(p, s.c.every((i) => /^[SHDC](1[0-3]|[1-9])$/.test(i)), "카드 기호");
  }
  const f = CHECK[p.g + "." + p.k];
  if (!f) fails.push([p.id, p.k, "검산 방법 없음"]); else try { f(p); } catch (e) { fails.push([p.id, p.k, e.message]); }
}
const by = {};
P.forEach((p) => { by[p.g] = by[p.g] || [0, 0, 0]; by[p.g][p.lv - 1]++; });
console.log("문제", P.length, "(입문 · 초급 · 중급)", JSON.stringify(by));
console.log("정답 자리 분포", JSON.stringify(P.reduce((a, p) => ((a[p.a] = (a[p.a] || 0) + 1), a), {})));
console.log("틀림", fails.length);
fails.slice(0, 40).forEach((f) => console.log(" ", f.join(" | ")));
process.exitCode = fails.length ? 1 : 0;

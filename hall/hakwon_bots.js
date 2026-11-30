/* 컴퓨터 학원 — 「기계어로 두는 한 수」: 내가 짠 루틴이 블랙잭 · 9줄 오목을 둔다. window.HKBots (node: module.exports)
 * 규약(교재 docs/hakwon/06-bots): 정해진 주소에 판 · 패를 넣고 $2000(프로그램 시작)을 JSR 하듯 부르면,
 * 루틴은 $0280 에 답을 적고 RTS 한다. 냥은 걸지 않는다(연습 기록만).
 */
(function (root) {
  "use strict";
  const node = typeof require === "function" && typeof module !== "undefined";
  const M = root.HKMachine || (node ? require("./hakwon_machine.js") : null);
  const IN = 0x0200, ANS = 0x0280;

  function xorshift(seed) {
    let x = seed >>> 0 || 1;
    return () => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x / 4294967296; };
  }
  function load(bin, seed) {
    const m = new M.Machine({ seed: seed * 7 + 3 });
    m.load(bin.segments);
    return m;
  }
  /* 루틴 한 번 부르기. 답을 못 받으면 null 과 까닭 */
  function ask(m, start, limit) {
    m.mem[ANS] = 0xff;
    m.cpu.cycles = 0;
    const r = m.call(start, limit);
    if (r.why !== "end") return { ans: null, why: r.why === "long" ? "시간 넘김(루틴이 RTS 하지 않았어요)" : r.why === "brk" ? "BRK 에서 멈춤" : "모르는 명령에서 멈춤" };
    return { ans: m.mem[ANS], cycles: m.cpu.cycles };
  }

  /* ── 블랙잭 ── 패는 끝없이 섞인 것(무한 덱), 딜러는 17 이상이면 섬(소프트 17 도), 내추럴 3:2, 받기 · 서기만 */
  const handValue = cards => {
    let t = 0, aces = 0;
    for (const c of cards) { t += c; if (c === 11) aces++; }
    while (t > 21 && aces) { t -= 10; aces--; }
    return { total: t, soft: aces > 0 };
  };
  /* decide(합, 소프트, 딜러패, 장수) → 0 서기 · 1 받기 */
  function blackjackRunner(decide, seed) {
    const rnd = xorshift(seed || 20261130);
    const card = () => { const r = Math.floor(rnd() * 13) + 1; return r === 1 ? 11 : Math.min(10, r); };
    const st = { n: 0, win: 0, lose: 0, push: 0, net: 0 };
    st.play = function () {
      const me = [card(), card()], dealer = [card(), card()];
      let mine = handValue(me), res;
      const dv = handValue(dealer);
      if (mine.total === 21 || dv.total === 21) res = mine.total === dv.total ? 0 : mine.total === 21 ? 1.5 : -1;
      else {
        while (mine.total < 21) {
          if (!decide(mine.total, mine.soft ? 1 : 0, dealer[0], me.length)) break;
          me.push(card()); mine = handValue(me);
        }
        if (mine.total > 21) res = -1;
        else {
          let d = handValue(dealer);
          while (d.total < 17) { dealer.push(card()); d = handValue(dealer); }
          res = d.total > 21 || mine.total > d.total ? 1 : mine.total < d.total ? -1 : 0;
        }
      }
      st.n++; st.net += res;
      if (res > 0) st.win++; else if (res < 0) st.lose++; else st.push++;
    };
    return st;
  }
  const BJ_REF = {
    stand: { name: "늘 서기", decide: () => 0 },
    dealer: { name: "17까지 받기(딜러 흉내)", decide: t => (t < 17 ? 1 : 0) },
    basic: { name: "기본 전략(받기 · 서기만)", decide: (t, s, up) => s ? (t >= 19 || (t === 18 && up < 9) ? 0 : 1) : t >= 17 ? 0 : t <= 11 ? 1 : t === 12 ? (up >= 4 && up <= 6 ? 0 : 1) : up <= 6 ? 0 : 1 }
  };
  /* 내 루틴으로 판 돌리기. play(k) 로 k 판씩 나눠 돌린다 */
  function blackjack(bin, opt) {
    opt = opt || {};
    const seed = opt.seed || 20261130, m = load(bin, seed);
    let error = null;
    const st = blackjackRunner((total, soft, up, cards) => {
      if (error) return 0;
      m.mem.set([total, soft, up, cards], IN);
      const r = ask(m, bin.start, 20000);
      if (r.ans == null) { error = r.why; return 0; }
      if (r.ans > 1) { error = `$0280 에 0(서기)이나 1(받기)을 넣어야 해요. 지금 답: ${r.ans} (내 합 ${total}, 딜러 ${up})`; return 0; }
      return r.ans;
    }, seed);
    return {
      stats: st,
      get error() { return error; },
      play(k) { for (let i = 0; i < k && !error; i++) st.play(); return st; }
    };
  }
  function reference(kind, n, seed) { const st = blackjackRunner(BJ_REF[kind].decide, seed || 20261130); for (let i = 0; i < n; i++) st.play(); return st; }

  /* ── 9줄 오목 ── 다섯 이상이면 승, 금수 없음 */
  const SIZE = 9, DIRS = [[0, 1], [1, 0], [1, 1], [1, -1]];
  function run(b, i, dr, dc, who) {
    let r = Math.floor(i / SIZE) + dr, c = i % SIZE + dc, n = 0;
    while (r >= 0 && r < SIZE && c >= 0 && c < SIZE && b[r * SIZE + c] === who) { n++; r += dr; c += dc; }
    const open = r >= 0 && r < SIZE && c >= 0 && c < SIZE && b[r * SIZE + c] === 0;
    return [n, open];
  }
  const wins = (b, i, who) => DIRS.some(([dr, dc]) => run(b, i, dr, dc, who)[0] + run(b, i, -dr, -dc, who)[0] >= 4);
  const near = b => {
    const out = [];
    for (let i = 0; i < 81; i++) {
      if (b[i]) continue;
      const r = Math.floor(i / 9), c = i % 9;
      let n = false;
      for (let y = Math.max(0, r - 1); y <= Math.min(8, r + 1) && !n; y++) for (let x = Math.max(0, c - 1); x <= Math.min(8, c + 1); x++) if (b[y * 9 + x]) { n = true; break; }
      if (n) out.push(i);
    }
    return out.length ? out : (b[40] ? b.map((v, i) => v ? -1 : i).filter(i => i >= 0) : [40]);
  };
  function shape(b, i, who) {           // 그 점에 두었을 때 모양 점수
    let s = 0;
    for (const [dr, dc] of DIRS) {
      const [a, ao] = run(b, i, dr, dc, who), [z, zo] = run(b, i, -dr, -dc, who);
      const len = a + z + 1, open = (ao ? 1 : 0) + (zo ? 1 : 0);
      s += len >= 5 ? 100000 : len === 4 ? (open === 2 ? 10000 : open ? 1000 : 0) : len === 3 ? (open === 2 ? 600 : open ? 60 : 0) : len === 2 ? (open === 2 ? 40 : open ? 8 : 0) : open;
    }
    return s;
  }
  const pick = (list, rnd) => list[Math.floor(rnd() * list.length)];
  const OMOK = {
    easy: { name: "새내기(돌 곁에 아무 데나)", move: (b, me, rnd) => pick(near(b), rnd) },
    mid: {
      name: "중간(다섯은 놓치지 않고, 상대의 넷은 막음)", move: (b, me, rnd) => {
        const c = near(b), you = 3 - me;
        return c.find(i => wins(b, i, me)) ?? c.find(i => wins(b, i, you)) ?? pick(c, rnd);
      }
    },
    hard: {
      name: "고수(모양을 보고 둠)", move: (b, me, rnd) => {
        let best = -1, list = [];
        for (const i of near(b)) {
          const s = shape(b, i, me) * 1.1 + shape(b, i, 3 - me);
          if (s > best) { best = s; list = [i]; } else if (s === best) list.push(i);
        }
        return pick(list, rnd);
      }
    }
  };
  /* 한 판. players[who](board, who) → 자리. 돌려주는 값: 이긴 쪽 1 · 2, 비기면 0 */
  function omokGame(first, second, record) {
    const b = new Array(81).fill(0);
    let last = 255;
    for (let n = 0; n < 81; n++) {
      const who = n % 2 + 1, move = (who === 1 ? first : second)(b, who, last, n);
      if (move == null || move < 0 || move > 80 || b[move]) return { win: 3 - who, foul: who, move, moves: n, board: b };
      const won = wins(b, move, who);
      b[move] = who; last = move; if (record) record.push(move);
      if (won) return { win: who, moves: n + 1, board: b };
    }
    return { win: 0, moves: 81, board: b };
  }
  /* 내 루틴 대 예제 상대. 판마다 선후를 바꾼다. 내 루틴이 보는 판은 늘 내 돌 = 1 */
  function omok(bin, opt) {
    opt = opt || {};
    const seed = opt.seed || 20261130, rnd = xorshift(seed), level = OMOK[opt.level || "easy"];
    const m = load(bin, seed);
    let error = null;
    const st = { n: 0, win: 0, lose: 0, push: 0, cycles: 0, asks: 0, last: null };
    const mine = (b, who, last) => {
      const view = b.map(v => v === 0 ? 0 : v === who ? 1 : 2);
      m.mem.set(view, IN); m.mem[IN + 81] = last; m.mem[IN + 82] = b.filter(v => v === who).length;
      const r = ask(m, bin.start, 300000);
      if (r.ans == null) { error = r.why; return -1; }
      st.cycles += r.cycles; st.asks++;
      if (r.ans > 80 || b[r.ans]) { error = `둘 수 없는 자리예요($0280 = ${r.ans}). 빈 점 번호 0~80 을 넣어야 해요`; return -1; }
      return r.ans;
    };
    const theirs = (b, who) => level.move(b, who, rnd);
    return {
      stats: st,
      get error() { return error; },
      play(k) {
        for (let i = 0; i < k && !error; i++) {
          const meFirst = st.n % 2 === 0, record = [];
          const g = meFirst ? omokGame(mine, theirs, record) : omokGame(theirs, mine, record);
          const my = meFirst ? 1 : 2;
          st.n++; if (g.win === 0) st.push++; else if (g.win === my) st.win++; else st.lose++;
          st.last = { record, meFirst, result: g.win === 0 ? 0 : g.win === my ? 1 : -1, board: g.board };
        }
        return st;
      }
    };
  }

  const api = { blackjack, reference, omok, omokGame, wins, BJ_REF, OMOK, handValue, xorshift, IN, ANS };
  root.HKBots = api;
  if (node) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);

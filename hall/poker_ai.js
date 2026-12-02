/* 포커(텍사스 홀덤 · 노리밋) 규칙과 AI — 화면 없는 부분. 브라우저에서는 window.Poker, node 시험은 require.
 *
 * 카드는 cards.js 모양 { r: 1~13(1=A), s: 'S'|'H'|'D'|'C' }.
 *
 *   Poker.evaluate(cards 5~7장) → 점수(클수록 셈)   Poker.handName(점수) '풀하우스'   Poker.describe(cards) '원페어 (K)'
 *   Poker.bestFive(cards) → 그 점수를 만드는 다섯 장
 *   Poker.pots(players[{total, folded}]) → { pots: [{amount, eligible:[자리]}], refund: {seat, amount}|null }
 *   Poker.newHand({ players: [{stack}…], button, sb, bb, deck? }) → h   (players[i].stack 은 그 자리에서 줄어듦)
 *       h.toAct(자리|-1) · h.options(자리) · h.act('fold'|'check'|'call'|'raise', to) · h.next()(다음 거리/마무리) · h.over · h.result
 *   Poker.equity(hole, board, 상대 수, 횟수) → 0~1   Poker.equityRun(...).step(n) 쪼개 돌리기
 *   Poker.decide(h, 자리, 성격, 승률|null, rnd) → { type, to }
 */
(function (root) {
  'use strict';
  var NAMES = ['하이카드', '원페어', '투페어', '트리플', '스트레이트', '플러시', '풀하우스', '포카드', '스트레이트 플러시'];
  var SUIT_IX = { S: 0, H: 1, D: 2, C: 3 };
  var B = 15, B5 = B * B * B * B * B;
  var hi = function (c) { return c.r === 1 ? 14 : c.r; };
  var rankText = function (v) { return v === 14 ? 'A' : v === 13 ? 'K' : v === 12 ? 'Q' : v === 11 ? 'J' : String(v); };

  /* ── 족보 ── */
  // 비트 i = 끗수 i (2~14). 가장 높은 스트레이트의 위 끗수, 없으면 0. A-2-3-4-5 는 5.
  function straightTop(mask) {
    if (mask & (1 << 14)) mask |= 1 << 1;
    for (var t = 14; t >= 5; t--) { var need = 31 << (t - 4); if ((mask & need) === need) return t; }
    return 0;
  }
  function pack(cat, a) {
    var v = cat;
    for (var i = 0; i < 5; i++) v = v * B + (a[i] || 0);
    return v;
  }
  function topRanks(mask, n) {
    var out = [];
    for (var v = 14; v >= 2 && out.length < n; v--) if (mask & (1 << v)) out.push(v);
    return out;
  }
  var CNT = new Int8Array(15), SCNT = new Int8Array(4), SMASK = new Int32Array(4);
  function evaluate(cards) {
    var i, v, mask = 0;
    CNT.fill(0); SCNT.fill(0); SMASK.fill(0);
    for (i = 0; i < cards.length; i++) {
      v = hi(cards[i]);
      var s = SUIT_IX[cards[i].s];
      CNT[v]++; SCNT[s]++; SMASK[s] |= 1 << v; mask |= 1 << v;
    }
    var flush = -1;
    for (i = 0; i < 4; i++) if (SCNT[i] >= 5) flush = i;
    if (flush >= 0) { var sf = straightTop(SMASK[flush]); if (sf) return pack(8, [sf]); }
    var quad = 0, trips = [], pairs = [], singles = [];
    for (v = 14; v >= 2; v--) {
      var n = CNT[v];
      if (n === 4) quad = v; else if (n === 3) trips.push(v); else if (n === 2) pairs.push(v); else if (n === 1) singles.push(v);
    }
    if (quad) return pack(7, [quad, topRanks(mask & ~(1 << quad), 1)[0]]);
    if (trips.length && (trips.length > 1 || pairs.length)) return pack(6, [trips[0], Math.max(trips[1] || 0, pairs[0] || 0)]);
    if (flush >= 0) return pack(5, topRanks(SMASK[flush], 5));
    var st = straightTop(mask);
    if (st) return pack(4, [st]);
    if (trips.length) return pack(3, [trips[0], singles[0], singles[1]]);
    if (pairs.length >= 2) return pack(2, [pairs[0], pairs[1], Math.max(pairs[2] || 0, singles[0] || 0)]);
    if (pairs.length) return pack(1, [pairs[0], singles[0], singles[1], singles[2]]);
    return pack(0, singles);
  }
  var category = function (score) { return Math.floor(score / B5); };
  function digits(score) {
    var out = [], v = score % B5;
    for (var i = 0; i < 5; i++) { out.unshift(v % B); v = Math.floor(v / B); }
    return out;
  }
  function handName(score) {
    var c = category(score);
    if (c === 8 && digits(score)[0] === 14) return '로열 플러시';
    return NAMES[c];
  }
  function detail(score) {
    var c = category(score), d = digits(score), t = rankText;
    if (c === 8) return d[0] === 14 ? '로열 플러시' : '스트레이트 플러시 (' + t(d[0]) + ' 하이)';
    if (c === 7) return '포카드 (' + t(d[0]) + ')';
    if (c === 6) return '풀하우스 (' + t(d[0]) + ' · ' + t(d[1]) + ')';
    if (c === 5) return '플러시 (' + t(d[0]) + ' 하이)';
    if (c === 4) return '스트레이트 (' + t(d[0]) + ' 하이)';
    if (c === 3) return '트리플 (' + t(d[0]) + ')';
    if (c === 2) return '투페어 (' + t(d[0]) + ' · ' + t(d[1]) + ')';
    if (c === 1) return '원페어 (' + t(d[0]) + ')';
    return '하이카드 (' + t(d[0]) + ')';
  }
  // 5장 미만(프리플랍)도 받는 한 줄
  function describe(cards) {
    if (cards.length >= 5) return detail(evaluate(cards));
    var a = cards.map(hi).sort(function (x, y) { return y - x; });
    if (a[0] === a[1]) return '원페어 (' + rankText(a[0]) + ')';
    return '하이카드 (' + rankText(a[0]) + ')' + (cards[0].s === cards[1].s ? ' · 같은 무늬' : '');
  }
  function bestFive(cards) {
    if (cards.length <= 5) return cards.slice();
    var want = evaluate(cards), n = cards.length;
    for (var i = 0; i < n; i++) for (var j = n === 6 ? -1 : i + 1; j < (n === 6 ? 0 : n); j++) {
      var five = cards.filter(function (_, k) { return k !== i && k !== j; });
      if (evaluate(five) === want) return five;
    }
    return cards.slice(0, 5);
  }

  /* ── 팟 ── */
  // 아무도 받지 않은 맨 위 금액은 돌려주고, 나머지를 올인 금액 층으로 나눈다.
  function pots(players) {
    var totals = players.map(function (p) { return p.total; });
    var sorted = totals.map(function (t, i) { return { t: t, i: i }; }).sort(function (a, b) { return b.t - a.t; });
    var refund = null;
    if (sorted.length > 1 && sorted[0].t > sorted[1].t) {
      refund = { seat: sorted[0].i, amount: sorted[0].t - sorted[1].t };
      totals[refund.seat] = sorted[1].t;
    }
    var levels = totals.filter(function (t, i) { return t > 0 && totals.indexOf(t) === i; }).sort(function (a, b) { return a - b; });
    var out = [], prev = 0, dead = 0;
    levels.forEach(function (L) {
      var amount = 0, eligible = [];
      totals.forEach(function (t, i) {
        amount += Math.max(0, Math.min(t, L) - prev);
        if (t >= L && !players[i].folded) eligible.push(i);
      });
      prev = L;
      var last = out[out.length - 1];
      if (!eligible.length) { if (last) last.amount += amount; else dead += amount; return; }
      if (last && last.eligible.join() === eligible.join()) last.amount += amount;
      else out.push({ amount: amount + dead, eligible: eligible });
      dead = 0;
    });
    return { pots: out, refund: refund };
  }

  /* ── 한 판 ── */
  var STREETS = ['preflop', 'flop', 'turn', 'river'];
  function rand(n) {
    var c = root.crypto;
    if (c && c.getRandomValues) {
      var buf = new Uint32Array(1), limit = Math.floor(4294967296 / n) * n;
      do c.getRandomValues(buf); while (buf[0] >= limit);
      return buf[0] % n;
    }
    return Math.floor(Math.random() * n);
  }
  function freshDeck() {
    var d = [];
    ['S', 'H', 'D', 'C'].forEach(function (s) { for (var r = 1; r <= 13; r++) d.push({ r: r, s: s, id: s + r, deck: 0 }); });
    for (var i = d.length - 1; i > 0; i--) { var j = rand(i + 1), t = d[i]; d[i] = d[j]; d[j] = t; }
    return d;
  }

  function newHand(o) {
    var P = o.players, n = P.length, sb = o.sb, bb = o.bb;
    // deck 을 주면 앞에서부터: 자리 0,1,2… 손패 두 장씩, 그다음 바닥 5장
    var deck = (o.deck || freshDeck()).slice();
    var take = function () { return deck.shift(); };
    P.forEach(function (p) {
      p.out = !(p.stack > 0);
      p.folded = p.out; p.allin = false; p.bet = 0; p.total = 0; p.actedAt = null; p.last = '';
      p.hole = p.out ? [] : [take(), take()];
    });
    var nextSeat = function (from, ok) {
      for (var k = 1; k <= n; k++) { var i = (from + k) % n; if (ok(P[i])) return i; }
      return -1;
    };
    var inGame = function (p) { return !p.out; };
    var live = function () { return P.filter(function (p) { return !p.folded; }); };
    var count = P.filter(inGame).length;
    if (count < 2) throw new Error('두 자리 이상이어야 합니다');

    var h = {
      players: P, sb: sb, bb: bb, button: o.button, board: [], street: 'preflop',
      currentBet: bb, minRaise: bb, toAct: -1, over: false, result: null, showdown: false
    };
    h.sbSeat = count === 2 ? o.button : nextSeat(o.button, inGame);
    h.bbSeat = nextSeat(h.sbSeat, inGame);

    function put(p, amount) {
      amount = Math.min(amount, p.stack);
      p.stack -= amount; p.bet += amount; p.total += amount;
      if (p.stack === 0) p.allin = true;
      return amount;
    }
    put(P[h.sbSeat], sb); P[h.sbSeat].last = '스몰';
    put(P[h.bbSeat], bb); P[h.bbSeat].last = '빅';

    // 다른 사람 가운데 가장 많이 낸 돈 — 혼자 남은 사람은 이만큼만 맞추면 된다
    function target(seat) {
      var others = P.filter(function (p, i) { return i !== seat && !p.folded; });
      if (others.some(function (p) { return !p.allin; })) return h.currentBet;
      return Math.min(h.currentBet, Math.max.apply(null, others.map(function (p) { return p.bet; })));
    }
    function needs(i) {
      var p = P[i];
      if (p.folded || p.allin) return false;
      if (p.bet < target(i)) return true;
      if (p.actedAt !== null) return false;
      return P.some(function (q, j) { return j !== i && !q.folded && !q.allin; });
    }
    function seek(from) {
      for (var k = 1; k <= n; k++) { var i = (from + k) % n; if (needs(i)) return i; }
      return -1;
    }
    h.toAct = live().length > 1 ? seek(h.bbSeat) : -1;

    h.potTotal = function () { return P.reduce(function (s, p) { return s + p.total; }, 0); };

    h.options = function (i) {
      var p = P[i], t = target(i), toCall = Math.max(0, Math.min(t - p.bet, p.stack));
      var maxTo = p.bet + p.stack;
      var others = P.some(function (q, j) { return j !== i && !q.folded && !q.allin; });
      // 자기가 행동한 뒤로 「온전한 레이즈」만큼 오르지 않았으면(짧은 올인) 다시 올릴 수 없다
      var reopened = p.actedAt === null || h.currentBet - p.actedAt >= h.minRaise;
      var canRaise = others && reopened && maxTo > h.currentBet;
      var minTo = Math.min(maxTo, h.currentBet === 0 ? bb : h.currentBet + h.minRaise);
      return { toCall: toCall, canCheck: toCall === 0, canRaise: canRaise, minTo: minTo, maxTo: maxTo, pot: h.potTotal(), bet: p.bet, currentBet: h.currentBet };
    };

    h.act = function (type, to) {
      var i = h.toAct;
      if (i < 0 || h.over) throw new Error('지금은 행동할 차례가 없습니다');
      var p = P[i], op = h.options(i), paid = 0;
      if (type === 'fold') { p.folded = true; p.last = '폴드'; }
      else if (type === 'check') {
        if (!op.canCheck) throw new Error('체크할 수 없습니다');
        p.last = '체크';
      } else if (type === 'call') {
        paid = put(p, op.toCall);
        p.last = p.allin ? '올인' : op.toCall ? '콜' : '체크';
      } else if (type === 'raise') {
        if (!op.canRaise) throw new Error('올릴 수 없습니다');
        to = Math.floor(to);
        if (!(to > h.currentBet) || to > op.maxTo || (to < op.minTo && to !== op.maxTo)) throw new Error('레이즈 액수가 맞지 않습니다: ' + to);
        var opened = h.currentBet === 0, inc = to - h.currentBet;
        paid = put(p, to - p.bet);
        if (inc >= h.minRaise) h.minRaise = inc;
        h.currentBet = to;
        p.last = p.allin ? '올인' : opened ? '벳' : '레이즈';
      } else throw new Error('모르는 행동: ' + type);
      p.actedAt = h.currentBet;
      var ev = { seat: i, type: type, paid: paid, to: p.bet, label: p.last };
      h.toAct = live().length > 1 ? seek(i) : -1;
      return ev;
    };

    // toAct 가 -1 일 때 부른다: 다음 거리를 깔거나 판을 마무리
    h.next = function () {
      if (h.over || h.toAct >= 0) return null;
      if (live().length === 1) return finish(false);
      var s = STREETS.indexOf(h.street);
      if (s === 3) return finish(true);
      h.street = STREETS[s + 1];
      var cards = s === 0 ? [take(), take(), take()] : [take()];
      h.board = h.board.concat(cards);
      P.forEach(function (p) { p.bet = 0; p.actedAt = null; if (!p.folded && !p.allin) p.last = ''; });
      h.currentBet = 0; h.minRaise = bb;
      h.toAct = seek(h.button);
      return { street: h.street, cards: cards };
    };

    // 더 걸 사람이 없어 남은 바닥을 그냥 깔게 되는 때(손패를 펴 보임)
    h.runout = function () {
      if (h.over || h.toAct >= 0 || live().length < 2) return false;
      return live().filter(function (p) { return !p.allin; }).length < 2;
    };

    function finish(show) {
      var split = pots(P), payouts = P.map(function () { return 0; }), scores = P.map(function () { return null; });
      if (show) P.forEach(function (p, i) { if (!p.folded) scores[i] = evaluate(p.hole.concat(h.board)); });
      if (split.refund) payouts[split.refund.seat] += split.refund.amount;
      var list = split.pots.map(function (pot) {
        var winners = pot.eligible;
        if (show && pot.eligible.length > 1) {
          var best = Math.max.apply(null, pot.eligible.map(function (i) { return scores[i]; }));
          winners = pot.eligible.filter(function (i) { return scores[i] === best; });
        }
        // 단추 왼쪽부터 — 나머지 냥도 이 차례로 하나씩
        winners = winners.slice().sort(function (a, b) { return (a - h.button - 1 + n) % n - (b - h.button - 1 + n) % n; });
        var share = Math.floor(pot.amount / winners.length), rest = pot.amount - share * winners.length;
        var got = winners.map(function (i, k) { var v = share + (k < rest ? 1 : 0); payouts[i] += v; return v; });
        return { amount: pot.amount, eligible: pot.eligible, winners: winners, shares: got };
      });
      P.forEach(function (p, i) { p.stack += payouts[i]; });
      h.over = true; h.showdown = show; h.toAct = -1;
      h.result = { pots: list, refund: split.refund, payouts: payouts, scores: scores };
      return { over: true };
    }
    return h;
  }

  /* ── 승률(몬테카를로) ── 모르는 상대 손패 · 남은 바닥을 아무렇게나 채워 본다 */
  function equityRun(hole, board, nOpp, iters, rnd) {
    rnd = rnd || Math.random;
    var used = {};
    hole.concat(board).forEach(function (c) { used[c.s + c.r] = 1; });
    var rest = [];
    ['S', 'H', 'D', 'C'].forEach(function (s) { for (var r = 1; r <= 13; r++) if (!used[s + r]) rest.push({ r: r, s: s }); });
    var need = 5 - board.length, draw = need + nOpp * 2;
    var mine = new Array(7), theirs = new Array(7);
    var run = {
      done: 0, win: 0, total: iters,
      get value() { return run.done ? run.win / run.done : 0; },
      get finished() { return run.done >= iters; },
      step: function (count) {
        var end = Math.min(iters, run.done + count);
        for (; run.done < end; run.done++) {
          var i, k, j, t;
          for (i = 0; i < draw; i++) { j = i + Math.floor(rnd() * (rest.length - i)); t = rest[i]; rest[i] = rest[j]; rest[j] = t; }
          mine[0] = hole[0]; mine[1] = hole[1];
          for (k = 0; k < board.length; k++) mine[2 + k] = theirs[2 + k] = board[k];
          for (k = 0; k < need; k++) mine[2 + board.length + k] = theirs[2 + board.length + k] = rest[k];
          var me = evaluate(mine), ties = 1, lost = false;
          for (k = 0; k < nOpp; k++) {
            theirs[0] = rest[need + k * 2]; theirs[1] = rest[need + k * 2 + 1];
            var v = evaluate(theirs);
            if (v > me) { lost = true; break; }
            if (v === me) ties++;
          }
          if (!lost) run.win += 1 / ties;
        }
        return run.finished;
      }
    };
    return run;
  }
  function equity(hole, board, nOpp, iters, rnd) {
    var run = equityRun(hole, board, nOpp, iters || 600, rnd);
    run.step(run.total);
    return run.value;
  }

  /* ── AI ── */
  // 프리플랍 손패 등급(Chen 식 점수): AA 20 · KK 16 · AKs 12 · 72o -1 쯤
  function chen(hole) {
    var a = hi(hole[0]), b = hi(hole[1]);
    if (a < b) { var t = a; a = b; b = t; }
    var v = a === 14 ? 10 : a === 13 ? 8 : a === 12 ? 7 : a === 11 ? 6 : a / 2;
    if (a === b) return Math.max(5, v * 2);
    if (hole[0].s === hole[1].s) v += 2;
    var gap = a - b - 1;
    v -= gap === 0 ? 0 : gap === 1 ? 1 : gap === 2 ? 2 : gap === 3 ? 4 : 5;
    if (gap <= 1 && a < 12) v += 1;
    return Math.ceil(v);
  }

  /* 성격 — open: 판에 들어오는 문턱, raise: 올리는 문턱(프리플랍 점수), loose: 팟 오즈보다 얼마나 더 따라오나,
     aggr: 좋은 패로 치고 나올 확률, bluff: 허세 확률 */
  var STYLES = {
    tight: { label: '조심스러운 손', open: 7, raise: 10, loose: -0.03, aggr: 0.45, bluff: 0.04 },
    loose: { label: '느슨한 손', open: 4, raise: 10.5, loose: 0.1, aggr: 0.35, bluff: 0.09 },
    aggro: { label: '거친 손', open: 5.5, raise: 8, loose: 0.03, aggr: 0.8, bluff: 0.2 }
  };
  var GUESTS = {
    tight: ['윤 참봉', '서 훈장', '정 주사', '민 진사'],
    loose: ['박 객주', '최 서방', '오 마담', '길 선달'],
    aggro: ['김 도령', '마 사장', '한 포수', '장 역관']
  };

  function raiseTo(h, op, to) {
    to = Math.round(to / h.sb) * h.sb;
    to = Math.max(op.minTo, Math.min(op.maxTo, to));
    if (op.maxTo - to < h.bb * 2) to = op.maxTo;       // 몇 푼 남기느니 올인
    return { type: 'raise', to: to };
  }

  function decide(h, seat, styleName, eq, rnd) {
    rnd = rnd || Math.random;
    var st = STYLES[styleName] || STYLES.tight;
    var p = h.players[seat], op = h.options(seat), n = h.players.length;
    var passive = op.canCheck ? { type: 'check' } : { type: 'fold' };
    var nOpp = h.players.filter(function (q, i) { return i !== seat && !q.folded; }).length;
    var stackAll = p.bet + p.stack;

    // 허세로 올리는 건 내 돈의 4할까지만 — 쓰레기 패로 올인하는 허세는 없음
    var bluffTo = function (to) {
      var r = raiseTo(h, op, to);
      return r.to - p.bet <= stackAll * 0.4 ? r : null;
    };

    if (h.street === 'preflop') {
      var order = (seat - h.button - 1 + n * 2) % n;         // 0 = 단추 바로 왼쪽, n-1 = 단추
      var pos = order === n - 1 ? 1.5 : order === n - 2 ? 0.8 : 0;
      var base = chen(p.hole), score = base + pos + (rnd() - 0.5) * 2;
      var level = Math.max(0, Math.log(h.currentBet / h.bb) / Math.LN2);    // 올린 판일수록 문턱이 높다
      var risk = op.toCall / Math.max(1, stackAll);                          // 내 돈 가운데 몇을 걸어야 하나
      var need = st.open + level * 1.25 + (risk > 0.25 ? 2 : 0) + (risk > 0.6 ? 1.5 : 0);
      if (op.canRaise && score >= st.raise + level * 1.8 && rnd() < st.aggr + 0.2) {
        var to = h.currentBet <= h.bb ? h.bb * (2.5 + Math.floor(rnd() * 2)) : h.currentBet * 3;
        if (score >= 15 && level >= 2.5 && rnd() < 0.6) to = op.maxTo;
        return raiseTo(h, op, to);
      }
      if (op.canRaise && level < 0.5 && rnd() < st.bluff * 0.5) { var pb = bluffTo(h.bb * 3); if (pb) return pb; }
      if (op.canCheck) return { type: 'check' };
      if (score >= need || base >= 14) return { type: 'call' };    // QQ · KK · AA 는 누가 올인해도 버리지 않음
      if (op.toCall <= h.sb && rnd() < 0.5 + st.loose * 3) return { type: 'call' };
      return passive;
    }

    if (eq == null) eq = equity(p.hole, h.board, Math.max(1, nOpp), 300, rnd);
    // 돈을 걸고 나온 상대의 패는 아무 패보다 낫다 — 크게 걸수록 내 승률을 깎아 본다
    var facing = op.toCall / Math.max(1, op.pot - op.toCall);
    var real = eq * (1 - 0.28 * Math.min(1, facing));
    var edge = (real - 1 / (nOpp + 1)) / (1 - 1 / (nOpp + 1));   // 0 = 평균, 1 = 확실
    var size = function (f) { return op.currentBet + (op.pot + op.toCall) * f; };

    if (op.canCheck) {
      if (op.canRaise) {
        if (edge > 0.3 && rnd() < st.aggr + (edge > 0.6 ? 0.15 : 0)) return raiseTo(h, op, size(edge > 0.6 ? 0.75 + rnd() * 0.25 : 0.45 + rnd() * 0.3));
        if (rnd() < st.bluff / Math.max(1, nOpp)) { var cb = bluffTo(size(0.4 + rnd() * 0.6)); if (cb) return cb; }
      }
      return { type: 'check' };
    }
    var odds = op.toCall / (op.pot + op.toCall);
    var commit = op.toCall / Math.max(1, stackAll);
    if (op.canRaise && edge > 0.55 && rnd() < st.aggr) {
      if (edge > 0.8 && rnd() < 0.25) return raiseTo(h, op, op.maxTo);
      return raiseTo(h, op, size(0.6 + rnd() * 0.4));
    }
    var margin = st.loose - (commit > 0.4 ? 0.08 : 0);
    if (real + margin >= odds) return { type: 'call' };
    // 거의 이긴 패(아무 패를 든 상대에게 9할 넘게 이김)는 얼마를 걸어와도 받는다
    if (eq >= 0.9) return { type: 'call' };
    if (op.canRaise && commit < 0.25 && nOpp === 1 && rnd() < st.bluff * 0.4) { var rb = bluffTo(size(0.8)); if (rb) return rb; }
    return passive;
  }

  /* ── 연습 모드의 도움말 — 무난한 선택 하나 ──
     eq: 아무 패를 든 상대들에게 이길 확률(0~1). 돌려주는 것: { type, to, why(까닭 갈래), eq, real, odds, edge, nOpp } */
  function advise(h, seat, eq) {
    var p = h.players[seat], op = h.options(seat), n = h.players.length;
    var nOpp = Math.max(1, h.players.filter(function (q, i) { return i !== seat && !q.folded; }).length);
    var facing = op.toCall / Math.max(1, op.pot - op.toCall);
    var real = h.street === 'preflop' ? eq : eq * (1 - 0.28 * Math.min(1, facing));
    var out = {
      eq: eq, real: real, nOpp: nOpp,
      odds: op.toCall ? op.toCall / (op.pot + op.toCall) : 0,
      edge: (real - 1 / (nOpp + 1)) / (1 - 1 / (nOpp + 1)),
      type: op.canCheck ? 'check' : 'fold', to: 0, why: 'weak'
    };
    function raise(to, why) { out.type = 'raise'; out.to = raiseTo(h, op, to).to; out.why = why; return out; }
    function done(type, why) { out.type = type; out.why = why; return out; }
    var commit = op.toCall / Math.max(1, p.bet + p.stack);

    if (h.street === 'preflop') {
      var order = (seat - h.button - 1 + n * 2) % n;
      var score = chen(p.hole) + (order === n - 1 ? 1.5 : order === n - 2 ? 0.8 : 0);
      var level = Math.max(0, Math.log(h.currentBet / h.bb) / Math.LN2);
      var start = score >= 10 ? 'great' : score >= 7 ? 'good' : 'poor';
      if (op.canRaise && score >= 10 && level < 1.5) return raise(h.currentBet * 3, 'great');
      if (op.canCheck) return done('check', 'free');
      if (score >= 7 + level * 1.25 + (commit > 0.25 ? 3 : 0) || chen(p.hole) >= 14) return done('call', start);
      return done('fold', score >= 7 ? 'pricey' : 'poor');
    }
    var size = op.currentBet + (op.pot + op.toCall) * 0.5;
    if (op.canCheck) {
      if (op.canRaise && out.edge > 0.35) return raise(size, 'strong');
      return done('check', 'free');
    }
    if (op.canRaise && out.edge > 0.65) return raise(size, 'strong');
    if (real >= out.odds + (commit > 0.4 ? 0.08 : 0) || eq >= 0.9) return done('call', 'odds');
    return done('fold', 'odds');
  }

  var Poker = {
    advise: advise, evaluate: evaluate, category: category, handName: handName, detail: detail, describe: describe, bestFive: bestFive,
    pots: pots, newHand: newHand, freshDeck: freshDeck, equityRun: equityRun, equity: equity, chen: chen,
    decide: decide, STYLES: STYLES, GUESTS: GUESTS
  };
  root.Poker = Poker;
  if (typeof module !== 'undefined' && module.exports) module.exports = Poker;
})(typeof window !== 'undefined' ? window : globalThis);

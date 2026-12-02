/* 섯다 — 족보 · 판 진행 · 손님 AI (화면 없음, node 에서도 불러 씀). window.Seotda
 *
 * 패는 Hwatu 의 섯다 20장 id 그대로('m01g' · 'm04y' …). 앞 두 자리 = 달, 끝 글자 g 광 · y 열끗 · t 띠.
 *
 * 족보 점수(클수록 셈): 끗 0~9 · 세륙 10 · 장사 11 · 장삥 12 · 구삥 13 · 독사 14 · 알리 15
 *                       · 땡 101~110(삥땡~장땡) · 13광땡 201 · 18광땡 202 · 38광땡 300
 * 특수패: 땡잡이(3·7) 1~9땡을 잡음, 없으면 망통 / 암행어사(4열·7열) 13·18광땡을 잡음, 없으면 1끗
 *         구사(4·9) 남은 사람 최고 패가 알리 아래면 재경기 / 멍텅구리 구사(4열·9열) 장땡 아래면 재경기
 */
(function (root) {
  'use strict';
  var DECK = ['m01g', 'm01t', 'm02y', 'm02t', 'm03g', 'm03t', 'm04y', 'm04t', 'm05y', 'm05t',
    'm06y', 'm06t', 'm07y', 'm07t', 'm08g', 'm08y', 'm09y', 'm09t', 'm10y', 'm10t'];
  var ALLI = 15, JANG = 110, RAISE_CAP = 3;
  var NAMED = { '1,2': [15, '알리'], '1,4': [14, '독사'], '1,9': [13, '구삥'], '1,10': [12, '장삥'], '4,10': [11, '장사'], '4,6': [10, '세륙'] };

  var month = function (id) { return +id.slice(1, 3); };
  var kind = function (id) { return id.charAt(3); };

  /* ── 족보 ── */
  function evaluate(a, b) {
    var ma = month(a), mb = month(b);
    if (ma > mb) { var t = a; a = b; b = t; t = ma; ma = mb; mb = t; }
    var key = ma + ',' + mb, gg = kind(a) === 'g' && kind(b) === 'g', yy = kind(a) === 'y' && kind(b) === 'y';
    if (gg) {
      if (key === '3,8') return { score: 300, name: '38광땡' };
      if (key === '1,8') return { score: 202, name: '18광땡' };
      if (key === '1,3') return { score: 201, name: '13광땡' };
    }
    if (ma === mb) return { score: 100 + ma, name: ma === 10 ? '장땡' : ma === 1 ? '삥땡' : ma + '땡' };
    if (yy && key === '4,7') return { score: 1, name: '암행어사', special: 'amhaeng' };
    if (yy && key === '4,9') return { score: 3, name: '멍텅구리 구사', special: 'mgusa' };
    if (key === '4,9') return { score: 3, name: '구사', special: 'gusa' };
    if (key === '3,7') return { score: 0, name: '땡잡이', special: 'ttj' };
    if (NAMED[key]) return { score: NAMED[key][0], name: NAMED[key][1] };
    var k = (ma + mb) % 10;
    return { score: k, name: k === 9 ? '갑오' : k === 0 ? '망통' : k + '끗' };
  }

  /* 겨루기. hands = evaluate 결과 배열 → { replay: '구사'|null, winners: [번호], eff: [점수], notes: [설명] } */
  function showdown(hands) {
    var max = Math.max.apply(null, hands.map(function (h) { return h.score; }));
    var notes = [], replay = null;
    if (hands.length > 1) {
      if (hands.some(function (h) { return h.special === 'mgusa'; }) && max < JANG) replay = '멍텅구리 구사';
      else if (hands.some(function (h) { return h.special === 'gusa'; }) && max < ALLI) replay = '구사';
    }
    var hasLowTtaeng = hands.some(function (h) { return h.score > 100 && h.score < JANG; });
    var hasMidGwang = hands.some(function (h) { return h.score === 201 || h.score === 202; });
    var eff = hands.map(function (h) {
      if (h.special === 'ttj' && hasLowTtaeng && max < JANG) return 109.5;
      if (h.special === 'amhaeng' && hasMidGwang && max < 300) return 250;
      return h.score;
    });
    var top = Math.max.apply(null, eff), winners = [];
    eff.forEach(function (s, i) { if (s === top) winners.push(i); });
    if (replay) notes.push(replay + ' — 남은 패가 ' + (replay === '구사' ? '알리' : '장땡') + ' 아래라 다시 칩니다.');
    else hands.forEach(function (h, i) {
      if (!h.special) return;
      if (h.special === 'ttj') notes.push(eff[i] > 100 ? '땡잡이가 땡을 잡았습니다.' : '땡잡이 — 잡을 땡이 없어 망통입니다.');
      else if (h.special === 'amhaeng') notes.push(eff[i] > 100 ? '암행어사 출두! 광땡을 잡았습니다.' : '암행어사 — 잡을 광땡이 없어 1끗입니다.');
      else notes.push(h.name + ' — 센 패가 있어 재경기 없이 3끗입니다.');
    });
    return { replay: replay, winners: winners, eff: eff, notes: notes };
  }

  /* ── 판 진행 ──
   * players: [{ stack, … }] (자리 순). 판에서 쓰는 칸: cards · total(이 판에 낸 돈) · bet(이번 걸기에 낸 돈) · folded · allin · acted · out(이번 판 안 낌)
   * phase: 'bet'(turn 차례) → 'closed'(걸기 끝) → next() → 'bet' 또는 'done' */
  function shuffleDefault(a) {
    a = a.slice();
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  function pay(p, x) {
    x = Math.min(x, p.stack);
    p.stack -= x; p.bet += x; p.total += x;
    if (p.stack === 0) p.allin = true;
    return x;
  }
  var alive = function (s) { return s.players.filter(function (p) { return !p.folded; }); };
  var pot = function (s) { return s.players.reduce(function (n, p) { return n + p.total; }, 0); };
  var canAct = function (p) { return !p.folded && !p.allin; };
  function needAct(s, p) {
    if (!canAct(p)) return false;
    if (p.bet < s.currentBet) return true;
    return !p.acted && s.players.filter(canAct).length > 1;
  }
  function seek(s, from) {   // from 자리부터 걸 사람 찾기
    var n = s.players.length;
    if (alive(s).length > 1) for (var k = 0; k < n; k++) {
      var i = (from + k) % n;
      if (needAct(s, s.players[i])) { s.turn = i; s.phase = 'bet'; return; }
    }
    s.turn = -1; s.phase = 'closed';
  }
  function dealOne(s) {
    var n = s.players.length;
    for (var k = 0; k < n; k++) {
      var p = s.players[(s.dealer + k) % n];
      if (!p.folded) p.cards.push(s.deck.pop());
    }
  }
  function startRound(s) {
    s.currentBet = 0; s.raises = 0;
    s.players.forEach(function (p) { p.bet = 0; p.acted = false; });
    dealOne(s);
    seek(s, s.dealer);
  }
  function newDeck(s) {
    s.deck = s.shuffle(DECK);
    s.players.forEach(function (p) { p.cards = []; });
  }
  /* opts: ante · dealer · shuffle. 삥을 낼 돈이 없는 자리는 이번 판에서 빠짐 */
  function newHand(players, opts) {
    var s = { players: players, ante: opts.ante, dealer: opts.dealer || 0, shuffle: opts.shuffle || shuffleDefault, round: 1, replays: 0, result: null };
    players.forEach(function (p) {
      p.bet = 0; p.total = 0; p.allin = false; p.acted = false;
      p.out = p.stack < s.ante; p.folded = p.out;
      if (!p.out) { pay(p, s.ante); p.bet = 0; }
    });
    newDeck(s);
    startRound(s);
    return s;
  }

  var round100 = function (n) { return Math.round(n / 100) * 100; };
  /* 지금 차례가 고를 수 있는 것 → [{ type, pay }] */
  function actions(s) {
    if (s.phase !== 'bet') return [];
    var p = s.players[s.turn], toCall = s.currentBet - p.bet, out = [{ type: 'die', pay: 0 }];
    var others = s.players.some(function (q) { return q !== p && canAct(q); });
    var canRaise = others && s.raises < RAISE_CAP;
    var raise = function (type, amount) { if (canRaise && amount <= p.stack && amount > toCall) out.push({ type: type, pay: amount }); };
    if (toCall <= 0) {
      out.push({ type: 'check', pay: 0 });
      if (s.currentBet === 0) raise('ping', s.ante);
    } else out.push({ type: 'call', pay: Math.min(toCall, p.stack) });
    var base = pot(s) + Math.max(0, toCall);
    if (toCall > 0) raise('ddadang', toCall * 2);
    raise('quarter', Math.max(0, toCall) + Math.max(s.ante, round100(base / 4)));
    raise('half', Math.max(0, toCall) + Math.max(s.ante, round100(base / 2)));
    if (p.stack > 0 && (p.stack <= toCall || canRaise)) out.push({ type: 'allin', pay: p.stack });
    return out;
  }
  /* 차례인 사람이 행동. 낸 돈을 돌려줌 */
  function act(s, type) {
    var a = actions(s).filter(function (x) { return x.type === type; })[0];
    if (!a) throw new Error('할 수 없는 행동: ' + type);
    var i = s.turn, p = s.players[i], paid = 0;
    if (type === 'die') p.folded = true;
    else if (a.pay) paid = pay(p, a.pay);
    p.acted = true;
    if (p.bet > s.currentBet) {
      s.currentBet = p.bet; s.raises++;
      s.players.forEach(function (q) { if (q !== p) q.acted = false; });
    }
    seek(s, (i + 1) % s.players.length);
    return paid;
  }

  /* 판돈 나누기(올인이 있으면 층마다). 돌려줌: { payouts, winners, layers } */
  function settle(s) {
    var n = s.players.length, payouts = s.players.map(function () { return 0; }), winners = [];
    var levels = s.players.map(function (p) { return p.total; }).filter(function (v, i, a) { return v > 0 && a.indexOf(v) === i; })
      .sort(function (a, b) { return a - b; });
    var prev = 0, carry = 0, lastWin = null;
    function share(amount, list) {
      var order = list.slice().sort(function (a, b) { return (a - s.dealer + n) % n - (b - s.dealer + n) % n; });
      var each = Math.floor(amount / order.length / 100) * 100;
      order.forEach(function (i) { payouts[i] += each; });
      payouts[order[0]] += amount - each * order.length;
    }
    levels.forEach(function (level) {
      var amount = carry, elig = [];
      s.players.forEach(function (p, i) {
        amount += Math.max(0, Math.min(p.total, level) - prev);
        if (!p.folded && p.total >= level) elig.push(i);
      });
      prev = level;
      if (!elig.length) { carry = amount; return; }
      carry = 0;
      var win = elig.length === 1 ? elig
        : showdown(elig.map(function (i) { return evaluate.apply(null, s.players[i].cards); })).winners.map(function (k) { return elig[k]; });
      share(amount, win);
      lastWin = win;
      if (elig.length > 1 || levels.length === 1) win.forEach(function (i) { if (winners.indexOf(i) < 0) winners.push(i); });
    });
    if (carry && lastWin) share(carry, lastWin);
    if (!winners.length && lastWin) winners = lastWin.slice();
    return { payouts: payouts, winners: winners };
  }

  /* 걸기가 끝난 뒤 다음으로. 돌려줌: 'deal'(둘째 장) · 'replay'(재경기 — again() 을 부를 것) · 'done' */
  function next(s) {
    if (s.phase !== 'closed') throw new Error('걸기가 안 끝남');
    var left = alive(s);
    if (left.length > 1 && s.round === 1) { s.round = 2; startRound(s); return 'deal'; }
    var show = left.length > 1, sd = null;
    if (show) {
      sd = showdown(left.map(function (p) { return evaluate.apply(null, p.cards); }));
      if (sd.replay) { s.phase = 'replay'; s.result = { replay: sd.replay, notes: sd.notes }; return 'replay'; }
    }
    var r = settle(s);
    r.pot = pot(s); r.show = show; r.notes = sd ? sd.notes : [];
    s.players.forEach(function (p, i) { p.stack += r.payouts[i]; });
    s.result = r;
    s.phase = 'done';
    return 'done';
  }
  /* 재경기: 남은 사람만, 판돈 그대로, 삥 없이 새 패로 첫 걸기부터 */
  function again(s) {
    if (s.phase !== 'replay') throw new Error('재경기 차례가 아님');
    s.replays++; s.round = 1; s.result = null;
    newDeck(s);
    startRound(s);
  }

  /* ── 손님 AI ── */
  var evalCache = {};
  function ev(a, b) { var k = a + b; return evalCache[k] || (evalCache[k] = evaluate(a, b)); }
  var winCache = {};
  function duel(mine, opp) {   // 1 이김 · 0.5 비김(재경기 포함) · 0 짐
    var r = showdown([mine, opp]);
    return r.replay || r.winners.length > 1 ? 0.5 : r.winners[0] === 0 ? 1 : 0;
  }
  /* 내 패(1장 또는 2장)만 알 때 한 사람을 이길 확률 — 남은 패 조합을 모두 셈 */
  function equity(cards) {
    var key = cards.slice().sort().join('');
    if (winCache[key] != null) return winCache[key];
    var rest = DECK.filter(function (c) { return cards.indexOf(c) < 0; }), sum = 0, n = 0;
    if (cards.length === 1) rest.forEach(function (c) { sum += equity([cards[0], c]); n++; });
    else {
      var mine = ev(cards[0], cards[1]);
      for (var i = 0; i < rest.length; i++) for (var j = i + 1; j < rest.length; j++) { sum += duel(mine, ev(rest[i], rest[j])); n++; }
    }
    return (winCache[key] = sum / n);
  }

  /* persona: { tight 몸 사림(1 보통), aggr 세게 거는 버릇 0~1, bluff 허세 0~1, read 눈치 0~1 }
   * 돌려줌: { type, mood: 'value'|'bluff'|'trap'|'' } — 상대 패는 보지 않음 */
  function decide(s, persona, rng) {
    rng = rng || Math.random;
    var p = s.players[s.turn], list = actions(s), has = {};
    list.forEach(function (a) { has[a.type] = a; });
    var toCall = Math.max(0, s.currentBet - p.bet), money = pot(s);
    var foes = alive(s).length - 1;
    var str = Math.pow(equity(p.cards), Math.max(1, foes));
    // 눈치: 상대가 크게, 여러 번 걸수록 내 패를 낮춰 봄
    var pressure = toCall / Math.max(1, money);
    var adj = toCall > 0 ? Math.pow(str, 1 + persona.read * (pressure * 1.6 + s.raises * 0.25)) : str;
    var pick = function (types, mood) {
      for (var i = 0; i < types.length; i++) if (has[types[i]]) return { type: types[i], mood: mood || '' };
      return null;
    };
    var r = rng(), bluff = rng() < persona.bluff;
    if (toCall === 0) {
      if (adj > 0.72 - persona.aggr * 0.3) {
        if (adj > 0.8 && r < 0.15) return pick(['check'], 'trap');
        return pick(adj > 0.75 && r < 0.4 + persona.aggr * 0.4 ? ['half', 'quarter', 'ping'] : ['quarter', 'ping'], 'value') || pick(['check']);
      }
      if (bluff) { var b = pick(r < 0.5 ? ['half', 'quarter', 'ping'] : ['quarter', 'ping'], 'bluff'); if (b) return b; }
      if (adj > 0.3 && r < persona.aggr * 0.45) return pick(['ping', 'check']);
      return pick(['check']);
    }
    var odds = toCall / (money + toCall);
    var heavy = toCall >= p.stack * 0.5 && toCall > s.ante * 3;   // 가진 돈의 절반이 넘는 콜
    // 땡 · 광땡을 쥐고는 누가 얼마를 걸어도 죽지 않는다(아래 다이 갈래로 가기 전에 받기)
    var ttaeng = p.cards.length === 2 && ev(p.cards[0], p.cards[1]).score > 100;
    if (adj > 0.86 - persona.aggr * 0.22) {
      if (adj > 0.9 && r < persona.aggr * 0.35 && has.allin) return { type: 'allin', mood: 'value' };
      if (r < 0.3 + persona.aggr * 0.5) { var up = pick(r < 0.4 ? ['half', 'ddadang', 'quarter'] : ['ddadang', 'quarter'], 'value'); if (up) return up; }
      return pick(['call']);
    }
    if (bluff && toCall <= money / 3 && r < 0.4) { var f = pick(['half', 'ddadang'], 'bluff'); if (f) return f; }
    if (ttaeng) return pick(['call', 'allin']);
    if (heavy) return adj > 0.4 * persona.tight ? pick(['call']) : pick(['die']);
    if (adj >= odds * persona.tight) return pick(['call']);
    if (toCall <= s.ante && r < 0.75 - persona.tight * 0.3) return pick(['call']);
    return pick(['die']);
  }

  /* 손님들 — 성격과 한마디 */
  var GUESTS = [
    { name: '박 영감', job: '포목점 주인', tight: 1.35, aggr: 0.25, bluff: 0.04, read: 0.8,
      say: { join: '살살 합시다.', bet: '이건 좀 되는데.', bluff: '허허, 따라오려나?', call: '어디 보세.', check: '천천히 가지.', die: '난 빠지네.', trap: '글쎄올시다…', win: '늙은이 운도 쓸 만하지.', lose: '에잉, 쯧.' } },
    { name: '최 마담', job: '주막 안주인', tight: 0.85, aggr: 0.7, bluff: 0.18, read: 0.5,
      say: { join: '오늘 패 좀 붙으려나.', bet: '받을 테면 받아 보셔.', bluff: '나 장땡이야, 장땡.', call: '그 정도야 뭐.', check: '먼저들 하셔.', die: '아이고, 접어.', trap: '영 시원찮네…', win: '외상값 벌었네!', lose: '술값 날렸어.' } },
    { name: '김 서방', job: '뱃사공', tight: 0.65, aggr: 0.35, bluff: 0.08, read: 0.25,
      say: { join: '노 젓듯 갑시다.', bet: '밀어 볼랍니다.', bluff: '물 들어왔소!', call: '일단 따라가유.', check: '좀 지켜보고.', die: '이번엔 관둘라요.', trap: '패가 영…', win: '만선이로세!', lose: '배삯 또 벌어야겠네.' } },
    { name: '오 훈장', job: '서당 훈장', tight: 1.15, aggr: 0.45, bluff: 0.1, read: 1,
      say: { join: '놀이에도 도가 있는 법.', bet: '선수필승이라 했지.', bluff: '자네, 내 눈을 보게.', call: '응당 받아야지.', check: '잠시 관망하겠네.', die: '물러남도 병법일세.', trap: '허어, 난감하구먼.', win: '보았는가.', lose: '수양이 모자랐군.' } },
    { name: '만수', job: '장돌뱅이', tight: 0.7, aggr: 0.9, bluff: 0.28, read: 0.2,
      say: { join: '크게 놀아 봅시다!', bet: '질러!', bluff: '겁나면 접으시든가!', call: '못 받을 것 없지!', check: '한 박자 쉬고.', die: '에이, 다음 판!', trap: '흐음…', win: '장날이 따로 없네!', lose: '밑천이야 또 벌면 되지.' } },
    { name: '한 초시', job: '과거 준비생', tight: 1, aggr: 0.5, bluff: 0.12, read: 0.65,
      say: { join: '책값만 벌고 가겠소.', bet: '이번엔 자신 있소.', bluff: '급제한 기분이오.', call: '받겠소.', check: '넘어가겠소.', die: '후일을 기약하오.', trap: '어렵구려.', win: '장원이오!', lose: '또 낙방이구려.' } },
  ];

  /* ── 처음인 사람용 도움(연습 모드) — 쉬운 말 ── */
  var SPECIAL_HELP = {
    ttj: '땡잡이(3월+7월): 상대에게 1~9땡이 있으면 그 땡을 이겨요. 잡을 땡이 없으면 0끗(망통)이에요.',
    amhaeng: '암행어사(4월·7월 열끗): 상대에게 13광땡이나 18광땡이 있으면 이겨요. 없으면 1끗이에요.',
    gusa: '구사(4월+9월): 남은 사람의 가장 센 패가 알리보다 아래면 승부를 내지 않고 다시 쳐요(재경기). 아니면 3끗이에요.',
    mgusa: '멍텅구리 구사(4월·9월 열끗): 남은 사람의 가장 센 패가 장땡보다 아래면 다시 쳐요(재경기). 아니면 3끗이에요.'
  };
  var ROWS = ['족보표 첫째 줄(38광땡) — 가장 센 패예요.', '족보표 둘째 줄(광땡) — 아주아주 센 패예요.', '족보표 셋째 줄(땡) — 같은 달 두 장, 센 패예요.',
    '족보표 넷째 줄(알리~세륙) — 이름 붙은 짝, 끗보다 세요.', '족보표 다섯째 줄(끗) — 두 달을 더한 끝자리로 겨뤄요.'];
  var ALL_SCORES = null;
  function describe(a, b) {
    var h = evaluate(a, b), ma = month(a), mb = month(b);
    if (!ALL_SCORES) {
      ALL_SCORES = [];
      for (var i = 0; i < DECK.length; i++) for (var j = i + 1; j < DECK.length; j++) ALL_SCORES.push(evaluate(DECK[i], DECK[j]).score);
    }
    var row = h.score === 300 ? 0 : h.score > 200 ? 1 : h.score > 100 ? 2 : h.score >= 10 ? 3 : 4;
    var sum = row === 4 && !h.special ? ma + ' + ' + mb + ' = ' + (ma + mb) + ' → 끝자리 ' + ((ma + mb) % 10) + ' (' + h.name + ')' : '';
    return { name: h.name, row: ROWS[row], sum: sum, special: h.special ? SPECIAL_HELP[h.special] : '',
      stronger: ALL_SCORES.filter(function (x) { return x > h.score; }).length, total: ALL_SCORES.length };
  }
  /* 차례인 사람에게 권하는 무난한 선택 { type, why, win(남은 사람을 모두 이길 어림 0~1), foes } */
  function advise(s) {
    var p = s.players[s.turn], list = actions(s).map(function (a) { return a.type; });
    var toCall = Math.max(0, s.currentBet - p.bet), foes = alive(s).length - 1;
    var win = Math.pow(equity(p.cards), Math.max(1, foes));
    var first = function (types) { for (var i = 0; i < types.length; i++) if (list.indexOf(types[i]) >= 0) return types[i]; return null; };
    var out = function (type, why) { return { type: type, why: why, win: win, foes: foes }; };
    var t;
    if (toCall === 0) {
      if (win >= 0.65 && (t = first(['half', 'quarter', 'ping']))) return out(t, '이길 가망이 높아요. 돈을 더 걸어 판을 키워 볼 만해요.');
      if (win >= 0.45 && (t = first(['ping']))) return out(t, '괜찮은 패예요. 조금만 걸어 보아요.');
      return out('check', '돈을 내지 않고 넘어갈 수 있어요. 공짜일 때는 다이할 까닭이 없어요.');
    }
    var price = toCall / (pot(s) + toCall);
    if (win >= 0.78 && (t = first(['ddadang', 'quarter']))) return out(t, '아주 좋은 패예요. 받고 더 올려도 좋아요.');
    if (p.cards.length === 1 && toCall <= s.ante && win >= 0.12) return out('call', '아직 한 장뿐이고 값이 싸요. 둘째 장을 보고 정해도 늦지 않아요.');
    var stay = list.indexOf('call') >= 0 ? 'call' : 'die';
    if (p.cards.length === 2 && ev(p.cards[0], p.cards[1]).score > 100) return out(stay, '땡 이상은 아주 센 패예요. 크게 걸어와도 받아 볼 만해요.');
    if (toCall >= p.stack * 0.5 && toCall > s.ante * 3 && win < 0.45) return out('die', '가진 돈의 절반 넘게 걸어야 하는데 이길 가망이 그만큼 높지 않아요.');
    if (win >= price * 1.15) return out(stay, '낼 돈에 견주어 따올 돈이 커서, 이 정도 가망이면 받아 볼 만해요.');
    return out('die', '이길 가망이 낮아요. 여기서 그만두면 더 잃지 않아요.');
  }
  /* 쇼다운에서 왜 이겼는지. hands = [{ name: 사람, cards: [id, id] }] (남은 사람) */
  function why(hands) {
    var es = hands.map(function (h) { return evaluate(h.cards[0], h.cards[1]); }), r = showdown(es);
    var lines = hands.map(function (h, i) {
      var a = month(h.cards[0]), b = month(h.cards[1]);
      var plain = es[i].score < 10 && !es[i].special;
      return h.name + ': ' + a + '월 + ' + b + '월 → ' + es[i].name + (plain ? ' (더하면 ' + (a + b) + ', 끝자리 ' + (a + b) % 10 + ')' : '');
    });
    es.forEach(function (e) { if (e.special && lines.indexOf(SPECIAL_HELP[e.special]) < 0) lines.push(SPECIAL_HELP[e.special]); });
    if (r.replay) { lines.push('그래서 이번에는 승부를 내지 않고 다시 쳐요.'); return lines; }
    var w = r.winners[0], e = es[w], who = r.winners.map(function (i) { return hands[i].name; }).join(' · ');
    var reason;
    if (r.winners.length > 1) reason = '족보가 똑같아서 판돈을 나눠요.';
    else if (r.eff[w] !== e.score) reason = (e.special === 'ttj' ? '땡잡이가 상대의 땡' : '암행어사가 상대의 광땡') + '을 잡았어요.';
    else if (e.score > 200) reason = '광땡은 땡보다 위이고, 그 가운데 ' + e.name + '이 가장 셌어요.';
    else if (e.score > 100) reason = '땡끼리는 달이 높을수록 세고, 땡은 이름 붙은 짝과 끗을 모두 이겨요.';
    else if (e.score >= 10) reason = '이름 붙은 짝(알리 > 독사 > 구삥 > 장삥 > 장사 > 세륙)은 순서대로 세고, 끗보다 위예요.';
    else reason = '남은 패가 모두 끗(또는 힘을 못 쓴 특수패)이라 끝자리 숫자가 큰 쪽이 이겼어요.';
    lines.push('이긴 사람: ' + who + ' — ' + reason);
    return lines;
  }

  var api = {
    DECK: DECK, RAISE_CAP: RAISE_CAP, GUESTS: GUESTS,
    describe: describe, advise: advise, why: why,
    evaluate: evaluate, showdown: showdown,
    newHand: newHand, actions: actions, act: act, next: next, again: again, pot: pot,
    equity: equity, decide: decide,
  };
  root.Seotda = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);

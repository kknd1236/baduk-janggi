/* 바카라(8벌 푼토 방코) — 놀이판 양관 카드방. 지갑 놀이 이름 'baccarat'.
 * 앞쪽은 규칙 · 배당(화면 없이 node 로 시험), 뒤쪽은 화면.
 * 화면 저장: bj.nori.baccarat.road(구슬판) · .last(지난번 건 돈) · .slow(천천히 까기) · .asked(연습 권함)
 *            sessionStorage bj.nori.baccarat.practice(연습 중 — 교재를 다녀와도 그대로)
 * 연습 판은 지갑(bet/settle) · 구슬판 · .last 를 건드리지 않는다. */
(function () {
  'use strict';

  /* ══ 규칙 ══ */
  var SPOTS = ['pp', 'tie', 'bp', 'player', 'banker'];
  var NAME = { player: '플레이어', banker: '뱅커', tie: '타이', pp: '플레이어 페어', bp: '뱅커 페어' };

  function value(c) { return c.r >= 10 ? 0 : c.r; }
  function total(cards) { return cards.reduce(function (s, c) { return s + value(c); }, 0) % 10; }
  function playerDraws(pt) { return pt <= 5; }
  // third = 플레이어 셋째 장의 끗(0~9), 플레이어가 섰으면 null
  function bankerDraws(bt, third) {
    if (third === null) return bt <= 5;
    if (bt <= 2) return true;
    if (bt === 3) return third !== 8;
    if (bt === 4) return third >= 2 && third <= 7;
    if (bt === 5) return third >= 4 && third <= 7;
    if (bt === 6) return third === 6 || third === 7;
    return false;
  }
  var BANKER_ON = { 3: '8이 아니면', 4: '2~7이면', 5: '4~7이면', 6: '6 · 7이면' };
  function bankerWhy(bt, third, draws) {
    var tail = draws ? '한 장 더' : '섬';
    if (third === null) return '뱅커 ' + bt + (draws ? '(0~5) → ' : '(6 · 7) → ') + tail;
    if (bt <= 2) return '뱅커 ' + bt + '(0~2는 언제나) → ' + tail;
    if (bt === 7) return '뱅커 7은 ' + tail;
    return '뱅커 ' + bt + (bt === 4 || bt === 5 ? '는' : '은') + ' 플레이어 셋째가 ' + BANKER_ON[bt] + ' 받는데 ' + third + ' → ' + tail;
  }
  // next() 가 카드를 한 장씩 준다. 나누는 차례: 플 · 뱅 · 플 · 뱅 · (플 셋째) · (뱅 셋째)
  function play(next) {
    var p = [], b = [];
    p.push(next()); b.push(next()); p.push(next()); b.push(next());
    var pt = total(p), bt = total(b), why;
    var natural = pt >= 8 || bt >= 8;
    if (natural) why = '내추럴 — ' + [pt >= 8 ? '플레이어 ' + pt : '', bt >= 8 ? '뱅커 ' + bt : ''].filter(Boolean).join(', ') + '. 더 안 받음.';
    else {
      var third = null;
      if (playerDraws(pt)) { p.push(next()); third = value(p[2]); why = '플레이어 ' + pt + '(0~5) → 한 장 더'; }
      else why = '플레이어 ' + pt + '(6 · 7) → 섬';
      var bd = bankerDraws(bt, third);
      why += ' / ' + bankerWhy(bt, third, bd);
      if (bd) b.push(next());
    }
    pt = total(p); bt = total(b);
    return {
      p: p, b: b, pt: pt, bt: bt, natural: natural, why: why,
      winner: pt > bt ? 'player' : bt > pt ? 'banker' : 'tie',
      pp: p[0].r === p[1].r, bp: b[0].r === b[1].r
    };
  }
  // 칸 하나에 a 냥 걸었을 때 돌려받는 총액(건 돈 포함)
  function payOne(spot, a, r) {
    if (!a) return 0;
    if (spot === 'player') return r.winner === 'player' ? a * 2 : r.winner === 'tie' ? a : 0;
    if (spot === 'banker') return r.winner === 'banker' ? a + Math.floor(a * 95 / 100) : r.winner === 'tie' ? a : 0;
    if (spot === 'tie') return r.winner === 'tie' ? a * 9 : 0;
    return r[spot] ? a * 12 : 0;
  }
  function payout(bets, r) { return SPOTS.reduce(function (s, k) { return s + payOne(k, bets[k] || 0, r); }, 0); }
  function sum(bets) { return SPOTS.reduce(function (s, k) { return s + (bets[k] || 0); }, 0); }
  function headline(r) {
    if (r.winner === 'tie') return '타이 ' + r.pt + ':' + r.bt;
    return r.winner === 'player' ? '플레이어 승 ' + r.pt + ':' + r.bt : '뱅커 승 ' + r.bt + ':' + r.pt;
  }
  function memo(bets, r) {
    var parts = [headline(r)];
    if (r.pp) parts.push('플레이어 페어');
    if (r.bp) parts.push('뱅커 페어');
    ['player', 'banker', 'tie', 'pp', 'bp'].forEach(function (k) {
      if (bets[k]) parts.push(NAME[k] + '에 ' + String(bets[k]).replace(/\B(?=(\d{3})+(?!\d))/g, ','));
    });
    return parts.join(' · ');
  }

  // 연습 설명용: 카드를 하나씩 더하는 셈을 쉬운 말로
  var RANK = ['', '에이스', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
  function cardWord(c) { return RANK[c.r] + (c.r === 1 ? '(1)' : c.r > 10 || c.r === 10 ? '(0)' : ''); }
  function countLine(cards) {
    var s = cards.reduce(function (a, c) { return a + value(c); }, 0);
    var sum = cards.length > 1 ? cards.map(value).join(' + ') + ' = ' + s : String(s);
    return sum + (s >= 10 ? ' → 끝자리만 보니까 ' + (s % 10) + '끗' : ' → ' + s + '끗');
  }

  var Rules = {
    countLine: countLine, cardWord: cardWord,
    SPOTS: SPOTS, NAME: NAME, value: value, total: total, playerDraws: playerDraws, bankerDraws: bankerDraws,
    play: play, payOne: payOne, payout: payout, memo: memo, headline: headline
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = Rules;
  if (typeof document === 'undefined') return;

  /* ══ 화면 ══ */
  var C = window.Cards, N = window.NoriTable, fmt = N.fmt;
  var DECKS = 8, RESHUFFLE_UNDER = 20, ROAD_MAX = 120, MIN = 100;
  var ODDS = { player: '1:1', banker: '1:0.95', tie: '8:1', pp: '11:1', bp: '11:1' };
  var $ = function (id) { return document.getElementById(id); };
  var T = N.mount({ game: 'baccarat' });

  function load(k, d) { try { var v = JSON.parse(localStorage.getItem('bj.nori.baccarat.' + k)); return v == null ? d : v; } catch (e) { return d; } }
  function save(k, v) { try { localStorage.setItem('bj.nori.baccarat.' + k, JSON.stringify(v)); } catch (e) {} }
  function empty() { return { pp: 0, tie: 0, bp: 0, player: 0, banker: 0 }; }

  var shoe = [], road = load('road', []), last = load('last', null);
  var bets = empty(), undo = [], chip = MIN;
  var phase = 'bet';            // 'bet' 걸기 · 'deal' 까는 중 · 'done' 결과를 본 뒤
  var steps = [], timer = 0, round = 0;
  if (!Array.isArray(road)) road = [];

  var spotEl = {};
  SPOTS.forEach(function (k) {
    var el = document.querySelector('[data-spot="' + k + '"]');
    var label = document.createElement('span'); label.className = 'bc-label nori-upright';
    var name = document.createElement('b'); name.textContent = NAME[k];
    var odds = document.createElement('small'); odds.textContent = ODDS[k];
    label.appendChild(name); label.appendChild(odds);
    var pile = document.createElement('span'); pile.className = 'bc-pile nori-upright';
    var amt = document.createElement('span'); amt.className = 'bc-amt nori-upright';
    el.appendChild(label); el.appendChild(pile); el.appendChild(amt);
    el.addEventListener('click', function () { place(k); });
    spotEl[k] = { el: el, pile: pile, amt: amt };
  });

  var chipEls = N.VALUES.map(function (v) {
    var c = N.coin(v, true);
    c.setAttribute('aria-label', fmt(v) + ' 엽전 고르기');
    c.addEventListener('click', function () { chip = v; draw(); });
    $('bcChips').appendChild(c);
    return c;
  });

  function msg(t) { $('bcMsg').textContent = t || ''; }

  /* ── 연습: 지갑을 쓰지 않음 ── */
  var PRACTICE_MAX = 100000, PKEY = 'bj.nori.baccarat.practice';
  var practice = false, plast = null, psteps = [];
  try { practice = sessionStorage.getItem(PKEY) === '1'; } catch (e) {}
  function purse() { return practice ? PRACTICE_MAX : window.BJWallet.balance(); }
  function lastBets() { return practice ? plast : last; }

  function coach(title, lines, buttons) {
    var body = $('bcCoachBody'), bar = $('bcCoachBtns');
    body.textContent = ''; bar.textContent = '';
    var h = document.createElement('h2'); h.textContent = title; body.appendChild(h);
    lines.forEach(function (t) { var p = document.createElement('p'); p.textContent = t; body.appendChild(p); });
    (buttons || []).forEach(function (x, i) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'nbtn' + (i === 0 ? ' main' : ''); b.textContent = x[0];
      b.addEventListener('click', x[1]);
      bar.appendChild(b);
    });
  }
  function coachBet() {
    coach('어디에 걸까?', [
      '플레이어 · 뱅커는 두 편의 이름. 내가 그 편이 되는 게 아니라, 어느 쪽이 9에 더 가까울지 맞히기.',
      '플레이어: 플레이어 끗이 크면 이김. 100냥 걸면 200냥 돌려받음.',
      '뱅커: 뱅커 끗이 크면 이김. 100냥 걸면 195냥(번 돈 100냥에서 5냥은 수수료).',
      '타이: 두 끗이 같으면 이김. 100냥 걸면 900냥. 잘 안 나옴.',
      '플레이어 페어 · 뱅커 페어: 그쪽 처음 두 장이 같은 숫자(글자)면 이김. 100냥 걸면 1,200냥.',
      '판 위 칸을 눌러 엽전을 놓고 「카드 받기」. 여러 칸에 놓아도 됨.'
    ]);
  }
  function showMode() {
    $('bcReal').setAttribute('aria-pressed', String(!practice));
    $('bcPrac').setAttribute('aria-pressed', String(practice));
    $('bcPracTag').hidden = !practice;
    $('bcCoach').hidden = !practice;
    if (practice) coachBet();
  }
  function setPractice(on) {
    if (phase === 'deal') return;
    practice = !!on;
    try { sessionStorage.setItem(PKEY, practice ? '1' : '0'); } catch (e) {}
    $('bcOffer').hidden = true;
    T.closeResult();
    phase = 'bet'; bets = empty(); undo = [];
    clearTable();
    $('bcWhy').textContent = '엽전을 고르고 걸 칸을 눌러.';
    msg('');
    showMode();
    draw();
  }

  function draw() {
    var busy = phase === 'deal', bal = T.atStake() ? 0 : purse(), sumNow = sum(bets);
    if (phase === 'bet' && sumNow > bal) { bets = empty(); undo = []; sumNow = 0; msg('잔액이 바뀌어 놓은 엽전을 거둠.'); }
    SPOTS.forEach(function (k) {
      var s = spotEl[k], a = bets[k];
      s.amt.textContent = a ? fmt(a) : '';
      N.stack(a, s.pile);
      // 칸이 좁아 큰 것부터 5개만 보임(액수는 아래 숫자)
      Array.prototype.slice.call(s.pile.querySelectorAll('.nt-coin'), 5).forEach(function (c) { c.remove(); });
      s.pile.querySelectorAll('.nt-pile').forEach(function (p) { if (!p.firstChild) p.remove(); });
      s.pile.removeAttribute('aria-label');
      s.el.disabled = busy;
      s.el.setAttribute('aria-label', NAME[k] + ' 배당 ' + ODDS[k] + (a ? ', ' + fmt(a) + ' 걸림' : ''));
    });
    chipEls.forEach(function (c) { c.setAttribute('aria-pressed', String(Number(c.dataset.v) === chip)); c.disabled = busy; });
    $('bcTotal').textContent = fmt(sumNow);
    var done = phase === 'done';
    $('bcUndo').disabled = busy || done || !undo.length;
    $('bcClear').disabled = busy || done || !sumNow;
    var l = lastBets() ? sum(lastBets()) : 0;
    $('bcAgain').disabled = busy || !l || l > bal;
    $('bcAgain').textContent = l ? '같은 돈으로 다시 ' + fmt(l) : '같은 돈으로 다시';
    $('bcGo').hidden = busy;
    $('bcGo').disabled = done || sumNow < MIN || sumNow > bal;
    $('bcSkip').hidden = !busy;
    $('bcReal').disabled = $('bcPrac').disabled = busy;
    $('bcSide').classList.toggle('bc-teaching', practice && busy);
  }

  // 결과를 본 뒤 칸 · 엽전을 누르면 판을 치우고 새 판
  function newRound() {
    if (phase !== 'done') return;
    phase = 'bet';
    bets = empty(); undo = [];
    T.closeResult();
    clearTable();
    $('bcWhy').textContent = '엽전을 고르고 걸 칸을 눌러.';
    msg('');
    if (practice) coachBet();
    draw();
  }
  function clearTable() {
    ['P', 'B'].forEach(function (x) {
      $('bcCards' + x).textContent = '';
      $('bcScore' + x).textContent = '–';
      $('bcHand' + x).classList.remove('bc-won');
    });
    SPOTS.forEach(function (k) { spotEl[k].el.classList.remove('bc-hit', 'bc-miss'); });
  }

  function snd(name, o) { if (window.Sfx) window.Sfx.play(name, o); } // 효과음(sfx.js)
  function place(k) {
    if (phase === 'deal') return;
    newRound();
    if (sum(bets) + chip > purse()) { msg(practice ? '연습은 ' + fmt(PRACTICE_MAX) + '까지만.' : '가진 돈보다 많이 걸 수 없음.'); return; }
    bets[k] += chip;
    undo.push([k, chip]);
    snd('coin-place');
    msg('');
    draw();
  }

  $('bcUndo').addEventListener('click', function () {
    var u = undo.pop();
    if (u) bets[u[0]] -= u[1];
    draw();
  });
  $('bcClear').addEventListener('click', function () { bets = empty(); undo = []; msg(''); draw(); });
  $('bcAgain').addEventListener('click', function () {
    newRound();
    var again = lastBets();
    if (!again || sum(again) > purse()) return;
    bets = empty(); undo = [];
    SPOTS.forEach(function (k) { if (again[k]) { bets[k] = again[k]; undo.push([k, again[k]]); } });
    msg('');
    draw();
  });
  $('bcSlow').checked = !!load('slow', false);
  function applySlow() { $('bcFelt').classList.toggle('bc-slow', $('bcSlow').checked); }
  $('bcSlow').addEventListener('change', function () { save('slow', $('bcSlow').checked); applySlow(); });
  applySlow();

  function freshShoe() { shoe = C.shuffle(C.deck(DECKS)); }
  function left() { $('bcLeft').textContent = shoe.length; }

  /* ── 까기 ── */
  function run() {
    if (!steps.length) return;
    // 기다리는 단계는 할 때까지 목록에 둠(「건너뛰기」가 그 단계도 마저 하도록)
    var s = steps[0];
    timer = setTimeout(function () { steps.shift(); s.fn(); run(); }, $('bcSlow').checked ? s.slow : s.ms);
  }
  $('bcSkip').addEventListener('click', function () {
    clearTimeout(timer);
    $('bcFelt').classList.add('bc-skip');
    while (steps.length) steps.shift().fn();
  });

  function startDeal() {
    var amount = sum(bets);
    if (phase !== 'bet' || amount < MIN) return;
    var placed = {}, id = null;
    SPOTS.forEach(function (k) { placed[k] = bets[k]; });
    if (practice) plast = placed;
    else {
      id = T.bet(amount);
      if (!id) { msg('가진 돈이 모자람.'); draw(); return; }
      last = placed; save('last', last);
    }
    $('bcOffer').hidden = true;
    phase = 'deal';
    round++;
    T.closeResult();
    clearTable();
    $('bcFelt').classList.remove('bc-skip');

    var shuffled = false;
    if (shoe.length < RESHUFFLE_UNDER) { freshShoe(); shuffled = true; snd('card-shuffle'); }
    var r = play(function () { return shoe.pop(); });
    left();
    msg(shuffled ? '새로 섞은 8벌로 시작.' : '');
    draw();

    var d = dealer(r);
    if (practice) { $('bcWhy').textContent = '「다음」을 눌러 한 장씩 보기.'; startLesson(placed, r, d); return; }
    var give = d.give, open = d.open;
    function step(ms, slow, fn) { steps.push({ ms: ms, slow: slow, fn: fn }); }
    var say = function (t) { return function () { $('bcWhy').textContent = t; }; };

    steps = [];
    step(0, 0, say('카드 나누는 중…'));
    [['P', 0], ['B', 0], ['P', 1], ['B', 1]].forEach(function (x) {
      step(220, 380, function () { give(x[0], x[1], (x[0] === 'P' ? r.p : r.b)[x[1]]); });
    });
    step(500, 900, say('플레이어 패 까는 중…'));
    step(150, 400, function () { open('P', 0); });
    step(450, 1300, function () { open('P', 1); });
    step(500, 1000, say('뱅커 패 까는 중…'));
    step(150, 400, function () { open('B', 0); });
    step(450, 1300, function () { open('B', 1); });
    var parts = r.why.split(' / ');
    step(600, 1200, say(parts[0]));
    if (r.p.length > 2) {
      step(400, 900, function () { give('P', 2, r.p[2]); });
      step(500, 1500, function () { open('P', 2); });
    }
    if (parts[1]) step(600, 1200, say(r.why));
    if (r.b.length > 2) {
      step(400, 900, function () { give('B', 2, r.b[2]); });
      step(500, 1700, function () { open('B', 2); });
    }
    step(700, 1100, function () { d.done(); finish(id, placed, r); });
    run();
  }
  $('bcGo').addEventListener('click', startDeal);

  // 한 판의 카드를 판에 놓고(give) 뒤집는(open) 손
  function dealer(r) {
    var els = { P: [], B: [] }, shown = { P: -1, B: -1 };
    function give(side, i, card) {
      var box = $('bcCards' + side), slot = document.createElement('span');
      slot.className = 'bc-slot' + (i === 2 ? ' bc-third' : '');
      box.appendChild(slot);
      els[side][i] = C.deal(slot, card, { down: true, from: [side === 'P' ? 60 : -30, -60] });
      snd('card-deal', { land: $('bcFelt').classList.contains('bc-skip') ? 0 : .24 });
    }
    function open(side, i) {
      C.flip(els[side][i], true);
      snd('card-flip', { land: $('bcFelt').classList.contains('bc-skip') ? 0 : $('bcSlow').checked ? .75 : .3 });
      var cards = (side === 'P' ? r.p : r.b).slice(0, i + 1);
      // 뒤집히는 동안은 앞 끗수를 두었다가 고침
      // 건너뛴 뒤에 늦게 도는 타이머가 끝 끗수를 덮지 않게, 더 나중 장을 이미 적었으면 그만
      var mine = round, put = function () {
        if (mine !== round || phase === 'bet' || i < shown[side]) return;
        shown[side] = i;
        $('bcScore' + side).textContent = total(cards);
      };
      if ($('bcFelt').classList.contains('bc-skip')) put();
      else setTimeout(put, $('bcSlow').checked ? 700 : 220);
    }
    return { give: give, open: open, done: function () { shown.P = shown.B = 9; } };
  }

  /* ── 연습 판: 누를 때마다 한 걸음 ── */
  function startLesson(placed, r, d) {
    var SIDE = { P: '플레이어', B: '뱅커' };
    psteps = [];
    function add(title, lines, fn) { psteps.push({ title: title, lines: lines, fn: fn }); }
    function look(side, i) {
      var cards = (side === 'P' ? r.p : r.b).slice(0, i + 1);
      add(SIDE[side] + ' ' + ['첫', '둘째', '셋째'][i] + ' 장: ' + cardWord(cards[i]), [
        countLine(cards),
        i === 0 ? '에이스는 1, 2~9는 숫자 그대로, 10 · J · Q · K는 0으로 셈.' : '더해서 10이 넘으면 끝자리만 봄. 가장 좋은 끗은 9.'
      ], function () { if (i === 2) d.give(side, 2, cards[2]); d.open(side, i); });
    }
    add('카드를 두 장씩 나눔', ['플레이어, 뱅커 차례로 한 장씩 번갈아 두 장씩 놓음. 이제 하나씩 뒤집어 보자.'], function () {
      [['P', 0], ['B', 0], ['P', 1], ['B', 1]].forEach(function (x) { d.give(x[0], x[1], (x[0] === 'P' ? r.p : r.b)[x[1]]); });
    });
    look('P', 0); look('P', 1); look('B', 0); look('B', 1);

    var p2 = total(r.p.slice(0, 2)), b2 = total(r.b.slice(0, 2)), parts = r.why.split(' / ');
    var why = function (t) { return function () { $('bcWhy').textContent = t; }; };
    if (r.natural) {
      add('셋째 카드 없음 — 내추럴', [
        '처음 두 장이 8이나 9면 「내추럴」. 이미 아주 좋은 끗이라 두 편 모두 더 안 받음.',
        '플레이어 ' + p2 + '끗, 뱅커 ' + b2 + '끗 그대로 견줌.'
      ], why(r.why));
    } else {
      var pd = r.p.length > 2;
      add('플레이어가 한 장 더 받을까?', [
        '플레이어 규칙: 0~5끗이면 한 장 더, 6 · 7끗이면 그만.',
        '지금 ' + p2 + '끗이라 ' + (pd ? '한 장 더 받음.' : '더 안 받음.') + ' 고르는 게 아니라 규칙대로 저절로 정해짐.'
      ], why(parts[0]));
      if (pd) look('P', 2);
      var bd = r.b.length > 2, third = pd ? value(r.p[2]) : null;
      var rule = third === null ? '플레이어가 더 받지 않았으면, 뱅커도 0~5끗이면 한 장 더, 6 · 7끗이면 그만.'
        : b2 <= 2 ? '뱅커가 0~2끗이면 언제나 한 장 더 받음.'
        : b2 === 7 ? '뱅커가 7끗이면 안 받음.'
        : '뱅커가 ' + b2 + '끗이면, 플레이어의 셋째 장이 ' + { 3: '8이 아닐', 4: '2~7일', 5: '4~7일', 6: '6이나 7일' }[b2] + ' 때만 한 장 더 받음. 이번 셋째 장은 ' + third + '.';
      add('뱅커가 한 장 더 받을까?', [rule, '지금 뱅커는 ' + b2 + '끗 → ' + (bd ? '한 장 더 받음.' : '더 안 받음.') + ' 안 외워도 됨. 앱이 알아서 함.'], why(r.why));
      if (bd) look('B', 2);
    }
    add('', [], function () { d.done(); finishLesson(placed, r); });
    nextLesson();
  }
  // 마지막 걸음(결과)은 finishLesson 이 설명 칸을 직접 그림
  function nextLesson() {
    var s = psteps.shift();
    if (!s) return;
    if (psteps.length) coach(s.title, s.lines, [['다음 ▶', nextLesson], ['끝까지 보기', allLesson]]);
    s.fn();
  }
  function allLesson() {
    $('bcFelt').classList.add('bc-skip');
    while (psteps.length) nextLesson();
  }
  function finishLesson(placed, r) {
    phase = 'done';
    showOutcome(placed, r);
    var lines = [
      r.winner === 'tie' ? '두 편이 똑같이 ' + r.pt + '끗이라 타이(비김).'
        : '플레이어 ' + r.pt + '끗, 뱅커 ' + r.bt + '끗. 9에 더 가까운(더 큰) ' + NAME[r.winner] + '가 이김.'
    ];
    if (r.pp) lines.push('플레이어 처음 두 장이 같아서 「플레이어 페어」.');
    if (r.bp) lines.push('뱅커 처음 두 장이 같아서 「뱅커 페어」.');
    SPOTS.forEach(function (k) {
      if (!placed[k]) return;
      var got = payOne(k, placed[k], r), net = got - placed[k];
      lines.push(NAME[k] + '에 ' + fmt(placed[k]) + ' → ' + (net > 0 ? fmt(got) + ' 돌려받음(' + N.signed(net) + ')' : net === 0 ? '타이라 그대로 돌려받음' : '잃음(' + N.signed(net) + ')'));
    });
    lines.push('진짜 판이었다면 모두 합쳐 ' + N.signed(payout(placed, r) - sum(placed)) + '. 연습이라 냥은 그대로.');
    draw();
    coach(headline(r), lines, [['한 번 더 연습', newRound], ['냥 걸고 하기', function () { setPractice(false); }]]);
  }

  // 끗수 · 이긴 쪽 · 칸 표시(진짜 · 연습 함께)
  function showOutcome(placed, r) {
    $('bcScoreP').textContent = r.pt;
    $('bcScoreB').textContent = r.bt;
    $('bcWhy').textContent = headline(r) + ' — ' + r.why;
    if (r.winner !== 'banker') $('bcHandP').classList.add('bc-won');
    if (r.winner !== 'player') $('bcHandB').classList.add('bc-won');
    SPOTS.forEach(function (k) {
      var won = k === r.winner || (k === 'pp' && r.pp) || (k === 'bp' && r.bp);
      if (won) spotEl[k].el.classList.add('bc-hit');
      if (placed[k] && payOne(k, placed[k], r) === 0) spotEl[k].el.classList.add('bc-miss');
    });
    window.dispatchEvent(new CustomEvent('bj:feat', { detail: { game: 'baccarat', feat: 'end', practice: practice, winner: r.winner, pt: r.pt, bt: r.bt, natural: r.natural, hit: SPOTS.filter(function (k) { return placed[k] && payOne(k, placed[k], r) > placed[k]; }) } })); // 재밋거리(nori_quest.js)
  }

  function finish(id, placed, r) {
    var pay = payout(placed, r);
    var row = T.settle(id, { payout: pay, note: memo(placed, r) });
    snd('coin-sweep', { delay: .3, volume: pay ? 1 : .6 });
    phase = 'done';
    showOutcome(placed, r);
    var lines = [];
    SPOTS.forEach(function (k) {
      if (!placed[k]) return;
      var net = payOne(k, placed[k], r) - placed[k];
      lines.push(NAME[k] + ' ' + (net ? N.signed(net) : '돌려받음'));
    });
    road.push({ w: r.winner, pp: r.pp, bp: r.bp, p: r.pt, b: r.bt });
    if (road.length > ROAD_MAX) road = road.slice(-ROAD_MAX);
    save('road', road);
    drawRoad();
    draw();
    if (!row) { msg('이 판은 다른 창에서 이미 「중단」으로 닫힘.'); return; }
    var head = headline(r) + (r.pp ? ' · 플레이어 페어' : '') + (r.bp ? ' · 뱅커 페어' : '');
    T.result(row, { detail: head + '\n' + lines.join(' · '), onNext: newRound });
  }

  /* ── 구슬판 ── */
  function drawRoad() {
    var ol = $('bcBead'), n = { player: 0, banker: 0, tie: 0, pp: 0, bp: 0 };
    var CH = { player: '플', banker: '뱅', tie: '타' };
    ol.textContent = '';
    road.forEach(function (x) {
      if (!CH[x.w]) return;
      n[x.w]++; if (x.pp) n.pp++; if (x.bp) n.bp++;
      var li = document.createElement('li');
      li.className = 'w-' + x.w + (x.pp ? ' has-pp' : '') + (x.bp ? ' has-bp' : '');
      li.textContent = CH[x.w];
      var t = NAME[x.w] + (x.w === 'tie' ? '' : ' 승') + ' (플레이어 ' + x.p + ', 뱅커 ' + x.b + ')' +
        (x.pp ? ' · 플레이어 페어' : '') + (x.bp ? ' · 뱅커 페어' : '');
      li.title = t;
      li.setAttribute('aria-label', t);
      ol.appendChild(li);
    });
    // 빈칸을 채워 판 모양을 유지(6줄 × 적어도 12칸)
    var cells = Math.max(72, Math.ceil(ol.children.length / 6) * 6);
    for (var i = ol.children.length; i < cells; i++) {
      var e = document.createElement('li'); e.className = 'bc-none'; e.setAttribute('aria-hidden', 'true'); ol.appendChild(e);
    }
    $('bcCount').textContent = road.length ? '최근 ' + road.length + '판 · 플 ' + n.player + ' · 뱅 ' + n.banker + ' · 타 ' + n.tie + ' · 플페어 ' + n.pp + ' · 뱅페어 ' + n.bp : '아직 지난 판 없음';
    var sc = $('bcBeadScroll'), used = road.length ? ol.children[road.length - 1] : null;
    sc.scrollLeft = used ? Math.max(0, used.offsetLeft + used.offsetWidth + 8 - sc.clientWidth) : 0;
  }

  window.addEventListener('bj:wallet', function () { if (phase !== 'deal') draw(); });
  $('bcReal').addEventListener('click', function () { if (practice) setPractice(false); });
  $('bcPrac').addEventListener('click', function () { if (!practice) setPractice(true); });
  $('bcOfferYes').addEventListener('click', function () { setPractice(true); });
  $('bcOfferNo').addEventListener('click', function () { $('bcOffer').hidden = true; });
  // 처음 온 사람(바카라 판 기록 0)에게 한 번만 연습을 권함
  if (!practice && !load('asked', false) && !window.BJWallet.history({ game: 'baccarat' }).length) {
    $('bcOffer').hidden = false;
    save('asked', true);
  }
  Array.prototype.forEach.call(document.querySelectorAll('.bc-learn a'), function (a) {
    a.addEventListener('click', function (e) {
      if (T.playing() && !window.confirm('판이 안 끝났어. 나갔다 오면 건 돈은 잃은 셈. 나갈까?')) e.preventDefault();
    });
  });
  if (typeof C.credit === 'string' && C.credit) { $('bcCredit').textContent = C.credit; $('bcCredit').hidden = false; }
  freshShoe();
  showMode();
  left();
  drawRoad();
  draw();
  // 효과음 음량 막대 — 규칙 칸 맨 위(블랙잭과 같은 Sfx.control)
  (function () { const d = document.querySelector('.bc-rules'); if (!window.Sfx || !d) return;
    const p = document.createElement('p'); p.className = 'nori-vol'; p.appendChild(window.Sfx.control());
    const sm = d.querySelector('summary'); sm ? sm.after(p) : d.prepend(p); })();
})();

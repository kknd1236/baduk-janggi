/* 포커 화면 — 규칙 · AI 는 poker_ai.js(window.Poker).
 * 지갑: 한 판이 지갑의 한 판. 내가 처음 넣는 돈(블라인드 포함)에 bet, 그 뒤는 raise, 끝에 settle({payout}).
 * 내 판돈은 지갑 잔액 그대로. 한 푼도 안 넣고 접은 판은 적지 않는다.
 * 연습: 지갑을 건드리지 않고(bet · raise · settle 없음) 연습용 칩으로 치며, 내 차례마다 쉬운 말 도움을 보여 준다. */
(function () {
  'use strict';
  var W = window.BJWallet, P = window.Poker, Cards = window.Cards;
  var T = window.NoriTable.mount({ game: 'poker' });
  var $ = function (id) { return document.getElementById(id); };
  var fmt = W.fmt;

  var BLINDS = [[50, 100], [100, 200], [250, 500], [500, 1000]];
  var STREET = { preflop: '프리플랍', flop: '플랍', turn: '턴', river: '리버' };
  var STYLE_OF = [null, 'tight', 'loose', 'aggro'];

  function pref(k, v) {
    try {
      if (v === undefined) return localStorage.getItem(k);
      localStorage.setItem(k, v);
    } catch (e) {}
    return null;
  }

  var blind = Math.max(0, Math.min(BLINDS.length - 1, Number(pref('bj.poker.blind')) || 0));
  var guests = [null], button = Cards.random(4), h = null, betId = null, busy = false, autoTimer = 0, handNo = 0;
  var seats = [], boardShown = 0;
  var practice = pref('bj.poker.practice') === '1', chips = 0;       // 연습용 칩
  var myStack = function () { return practice ? chips : W.balance(); };

  function sleep(ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  /* ── 쉬운 말 ── */
  var WORDS = {
    '블라인드': '판을 시작하기 전에 두 사람이 꼭 내야 하는 돈(작은 것 · 큰 것).',
    '사이드 팟': '누가 올인한 뒤 나머지끼리 따로 쌓는 돈. 올인한 사람은 못 가져감.',
    '팟 오즈': '따라 낼 돈과 이기면 받을 돈의 비율. 이길 횟수가 이보다 많으면 남는 셈.',
    '팟': '이번 판에 모두가 건 돈. 이긴 사람이 가져감.',
    '올인': '가진 칩을 전부 거는 것.',
    '프리플랍': '손패 두 장만 받은 첫 단계.',
    '플랍': '바닥에 카드 석 장이 깔리는 단계.',
    '턴': '바닥에 넷째 장이 깔리는 단계.',
    '리버': '바닥에 마지막 다섯째 장이 깔리는 단계.',
    '쇼다운': '끝까지 남은 사람이 패를 펴서 겨루는 것.',
    '폴드': '접기. 이번 판 포기.',
    '체크': '돈을 안 내고 차례 넘기기. 아무도 더 안 걸었을 때만 됨.',
    '콜': '앞 사람이 건 만큼 따라 내기.',
    '벳': '이번 단계에서 처음으로 돈 걸기.',
    '레이즈': '앞 사람보다 더 올려 걸기.',
    '키커': '족보에 들지 않은 남은 카드. 같은 족보끼리면 이 숫자로 가림.',
    '단추': '이번 판 기준 자리(딜러). 판마다 옆으로 돌고, 늦게 행동해서 유리.'
  };
  var MEANING = {
    '하이카드': '짝도 줄도 없이 가장 높은 장으로 겨룸. 가장 약함.',
    '원페어': '같은 숫자 두 장. 약한 편.',
    '투페어': '같은 숫자 두 장이 두 벌. 쓸 만함.',
    '트리플': '같은 숫자 세 장. 센 편.',
    '스트레이트': '숫자가 이어진 다섯 장. 강함.',
    '플러시': '같은 무늬 다섯 장. 스트레이트보다 강함.',
    '풀하우스': '세 장 + 두 장. 아주 강함.',
    '포카드': '같은 숫자 네 장. 거의 안 짐.',
    '스트레이트 플러시': '같은 무늬로 이어진 다섯 장. 최강급.',
    '로열 플러시': '같은 무늬 A K Q J 10. 가장 센 패.'
  };
  var STAGE = {
    preflop: '프리플랍 — 손패 두 장만 받은 때. 바닥 카드는 아직 없음.',
    flop: '플랍 — 바닥에 석 장이 깔림. 내 두 장과 합쳐서 봐.',
    turn: '턴 — 바닥 넷째 장이 나옴. 한 장 더 남음.',
    river: '리버 — 마지막 다섯째 장. 이제 패는 더 안 바뀜.'
  };

  /* ── 손님 ── */
  function newGuest(seat) {
    var style = STYLE_OF[seat], names = P.GUESTS[style], prev = guests[seat] && guests[seat].name, name;
    do name = names[Cards.random(names.length)]; while (name === prev);
    return { name: name, style: style, stack: BLINDS[blind][1] * 100 };
  }
  for (var g = 1; g < 4; g++) guests[g] = newGuest(g);
  var nameOf = function (i) { return i === 0 ? '나' : guests[i].name; };

  /* ── 자리 만들기 ── */
  (function build() {
    var table = $('pkTable');
    [0, 1, 2, 3].forEach(function (i) {
      var box = el('div', 'pk-seat s' + i);
      var cards = el('div', 'pk-cards');
      var say = el('div', 'pk-say'), sayText = el('span', 'nori-upright');
      say.appendChild(sayText);
      var plate = el('div', 'pk-plate nori-upright'), name = el('b'), who = el('span'), mark = el('i'), stack = el('small');
      name.appendChild(who); name.appendChild(mark);
      plate.appendChild(name); plate.appendChild(stack);
      var chip = el('div', 'pk-chip'), chipText = el('span', 'nori-upright');
      chip.appendChild(chipText);
      if (i === 0) [chip, cards, say, plate].forEach(function (x) { box.appendChild(x); });
      else [cards, say, plate, chip].forEach(function (x) { box.appendChild(x); });
      table.appendChild(box);
      seats[i] = { box: box, cards: cards, say: sayText, plate: plate, who: who, mark: mark, stack: stack, chip: chipText };
    });
    var sel = $('pkBlind');
    BLINDS.forEach(function (b, i) {
      var o = el('option', null, b[0].toLocaleString('ko-KR') + ' / ' + b[1].toLocaleString('ko-KR') + '냥');
      o.value = i;
      sel.appendChild(o);
    });
    sel.value = blind;
    sel.addEventListener('change', function () {
      blind = Number(sel.value);
      pref('bj.poker.blind', blind);
      stopAuto();
      for (var g = 1; g < 4; g++) guests[g].stack = BLINDS[blind][1] * 100;
      h = null;
      clearTable();
      $('pkResult').hidden = true;
      $('pkNext').textContent = '판 시작';
      say('판 크기 ' + fmt(BLINDS[blind][0]) + ' / ' + fmt(BLINDS[blind][1]));
      render();
    });
    var auto = $('pkAuto');
    auto.checked = pref('bj.poker.auto') === '1';
    document.querySelector('.pk-mode').addEventListener('click', function (e) {
      var b = e.target.closest('button[data-mode]');
      if (b) setMode(b.dataset.mode === 'practice');
    });
    $('pkAskYes').addEventListener('click', function () { answered(); setMode(true); });
    $('pkAskNo').addEventListener('click', answered);
    Object.keys(WORDS).forEach(function (w) { $('pkWords').appendChild(term(w, w)); });
    if (typeof Cards.credit === 'string' && Cards.credit) { $('pkCredit').textContent = Cards.credit; $('pkCredit').hidden = false; }
    $('pkDef').addEventListener('click', function () { $('pkDef').hidden = true; });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') $('pkDef').hidden = true; });
    // 판 중에 교재로 가면 건 돈을 잃으니 한 번 묻는다
    document.querySelector('.pk-books').addEventListener('click', function (e) {
      if (e.target.closest('a') && T.playing() && !window.confirm('판이 안 끝났어. 나갔다 오면 건 돈은 잃은 셈. 나갈까?')) e.preventDefault();
    }, true);
    auto.addEventListener('change', function () {
      pref('bj.poker.auto', auto.checked ? '1' : '0');
      if (!auto.checked) stopAuto();
      else if (!busy && h) startAuto();
    });
    [['로열 플러시', '같은 무늬 A K Q J 10'], ['스트레이트 플러시', '같은 무늬 이어진 다섯 장'], ['포카드', '같은 끗수 네 장'],
      ['풀하우스', '트리플 + 원페어'], ['플러시', '같은 무늬 다섯 장'], ['스트레이트', '이어진 다섯 장'], ['트리플', '같은 끗수 세 장'],
      ['투페어', '짝 둘'], ['원페어', '짝 하나'], ['하이카드', '아무것도 없으면 높은 장']].forEach(function (r) {
      var li = el('li'); li.appendChild(el('b', null, r[0])); li.appendChild(el('span', null, r[1]));
      $('pkRanks').appendChild(li);
    });
  })();

  /* ── 그리기 ── */
  function say(text) { $('pkMsg').textContent = text || ''; }
  function clearTable() {
    seats.forEach(function (s) { s.cards.textContent = ''; s.box.classList.remove('folded', 'winner', 'turn'); s.say.textContent = ''; });
    Array.prototype.forEach.call($('pkBoard').children, function (slot) { slot.textContent = ''; });
    boardShown = 0;
  }
  function render() {
    var bb = BLINDS[blind][1];
    seats.forEach(function (s, i) {
      var p = h && h.players[i];
      s.who.textContent = nameOf(i);
      s.plate.title = i ? P.STYLES[guests[i].style].label : '';
      s.plate.setAttribute('aria-label', nameOf(i) + (i ? ', ' + P.STYLES[guests[i].style].label : ''));
      var money = i === 0 ? myStack() : p ? p.stack : guests[i].stack;
      s.stack.textContent = (practice && !i ? '연습 ' : '') + fmt(money);
      s.mark.textContent = h && h.button === i ? '단추' : '';
      s.mark.hidden = !s.mark.textContent;
      s.box.classList.toggle('turn', !!h && !h.over && h.toAct === i);
      s.box.classList.toggle('folded', !!p && p.folded);
      s.say.textContent = p && !p.out ? p.last : (!p && i ? P.STYLES[guests[i].style].label : '');
      s.chip.textContent = p && !h.over && p.bet ? fmt(p.bet) : '';
      if (p && p.folded) Array.prototype.forEach.call(s.cards.children, function (c) { c.classList.add('dim'); });
    });
    $('pkPot').textContent = '팟 ' + fmt(h ? h.potTotal() - (h.over && h.result.refund ? h.result.refund.amount : 0) : 0);
    var side = '';
    if (h && h.players.some(function (p) { return p.allin && !p.folded; })) {
      var list = h.over ? h.result.pots : P.pots(h.players).pots;
      if (list.length > 1) side = list.map(function (x, k) { return (k ? '사이드' + (list.length > 2 ? k : '') : '본 팟') + ' ' + fmt(x.amount); }).join(' · ');
    }
    $('pkSide').textContent = side;
    if (!h) $('pkHand').textContent = '블라인드 ' + fmt(BLINDS[blind][0]) + ' / ' + fmt(bb);
    else {
      var me = h.players[0];
      $('pkHand').textContent = me.out ? '이번 판은 쉼' : me.folded ? '접음 — 지켜보는 중' : '내 패: ' + P.describe(me.hole.concat(h.board));
    }
    if (!busy) {
      $('pkNext').disabled = !practice && W.balance() <= 0;
      if (!practice && W.balance() <= 0) say('주머니가 빔.');
    }
    $('pkAuto').disabled = practice;
    Array.prototype.forEach.call(document.querySelectorAll('.pk-mode button'), function (b) {
      b.setAttribute('aria-pressed', String((b.dataset.mode === 'practice') === practice));
      b.disabled = busy;
    });
    $('pkPractice').hidden = !practice;
    $('pkCoach').hidden = !practice;
  }
  function drawBoard() {
    var slots = $('pkBoard').children, wait = 0;
    while (boardShown < h.board.length) {
      Cards.deal(slots[boardShown], h.board[boardShown], { delay: wait, from: [0, -40] });
      snd('card-place', { delay: wait / 1000, land: .24 });
      boardShown++; wait += 110;
    }
  }
  function reveal() {
    h.players.forEach(function (p, i) {
      if (i && !p.folded) { Array.prototype.forEach.call(seats[i].cards.children, function (c) { Cards.flip(c, true); }); snd('card-flip', { delay: i * .05, land: .3 }); }
    });
  }

  function snd(name, o) { if (window.Sfx) window.Sfx.play(name, o); } // 효과음(sfx.js)
  // 누가 행동한 뒤: 낸 돈이 있으면 엽전(올인은 와르르), 접으면 패 내려놓는 소리
  function actSound(seat, before, type) {
    var p = h.players[seat];
    if (p.total > before) snd(p.allin ? 'coin-stack' : 'coin-place');
    else if (type === 'fold') snd('card-place', { volume: .6 });
  }

  /* ── 지갑 맞추기 ── */
  // 판에 넣은 돈(total)과 지갑에 건 돈을 같게. 다른 창에서 판이 닫혔으면 false
  function syncWallet() {
    if (practice) return true;
    var total = h.players[0].total;
    if (!total) return true;
    if (betId === null) {
      betId = T.bet(total, '블라인드 ' + h.sb + '/' + h.bb);
      return betId !== null;
    }
    var extra = total - W.stake(betId);
    return extra > 0 ? T.raise(betId, extra) : extra === 0;
  }
  function abort() {
    if (betId !== null) { T.settle(betId, { payout: 0, result: 'lose', note: '중단' }); betId = null; }
    h = null; busy = false;
    clearTable(); showIdle(); render();
    say('다른 창에서 지갑이 바뀌어 이 판 접음.');
  }

  /* ── 진행 ── */
  function startHand() {
    if (busy || (!practice && W.balance() <= 0)) return;
    if (!$('pkAsk').hidden) answered();
    if (practice && chips < BLINDS[blind][1]) chips = BLINDS[blind][1] * 100;
    stopAuto();
    T.closeResult();
    var news = [];
    for (var i = 1; i < 4; i++) if (guests[i].stack <= 0) { guests[i] = newGuest(i); news.push(guests[i].name); }
    busy = true;
    handNo++;
    betId = null;
    clearTable();
    button = (button + 1) % 4;
    var players = [{ stack: myStack() }];
    for (i = 1; i < 4; i++) players.push({ stack: guests[i].stack });
    h = P.newHand({ players: players, button: button, sb: BLINDS[blind][0], bb: BLINDS[blind][1] });
    if (!syncWallet()) return abort();
    snd('coin-place'); snd('coin-place', { delay: .14 }); // 블라인드
    for (var round = 0; round < 2; round++) for (var k = 1; k <= 4; k++) {
      var s = (button + k) % 4;
      Cards.deal(seats[s].cards, h.players[s].hole[round], { down: s !== 0, delay: (round * 4 + k - 1) * 60, from: [0, 30] });
      snd('card-deal', { delay: (round * 4 + k - 1) * .06, land: .24, volume: .7 });
    }
    say(news.length ? '새 손님: ' + news.join(', ') : '');
    $('pkIdle').hidden = true;
    $('pkActs').hidden = false;
    setActions(null);
    render();
    if (practice) waiting();
    loop(handNo, 560);
  }

  async function loop(no, firstWait) {
    await sleep(firstWait || 0);
    while (no === handNo && h && !h.over) {
      if (h.toAct < 0) {
        setActions(null);
        render();
        if (h.runout()) { reveal(); say('올인 — 패 펴고 바닥 마저 깖'); await sleep(900); }
        else await sleep(550);
        if (no !== handNo) return;
        var step = h.next();
        if (step && step.street) {
          drawBoard();
          if (!h.runout()) say(STREET[step.street]);
          render();
          await sleep(500);
        }
        continue;
      }
      if (h.toAct === 0) {
        if (!practice) h.players[0].stack = W.balance();
        setActions(h.options(0));
        render();
        if (practice) coach(no);
        return;
      }
      await aiTurn(no, h.toAct);
    }
    if (no === handNo && h && h.over) finish();
  }

  async function aiTurn(no, seat) {
    setActions(null);
    render();
    var p = h.players[seat], started = Date.now(), eq = null;
    var quick = h.players[0].folded || h.players[0].out;
    var think = ((quick ? 220 : 450) + Math.random() * (quick ? 250 : 600)) * (practice && !quick ? 1.5 : 1);
    if (h.street !== 'preflop') {
      var nOpp = h.players.filter(function (q, i) { return i !== seat && !q.folded; }).length;
      var run = P.equityRun(p.hole, h.board, Math.max(1, nOpp), 1200);
      while (!run.step(150)) { await sleep(0); if (no !== handNo) return; }   // 쪼개 돌려 화면이 멈추지 않게
      eq = run.value;
    }
    await sleep(Math.max(0, think - (Date.now() - started)));
    if (no !== handNo || !h || h.toAct !== seat) return;
    var a = P.decide(h, seat, guests[seat].style, eq);
    var paid = h.players[seat].total;
    h.act(a.type, a.to);
    actSound(seat, paid, a.type);
    render();
  }

  function act(type, to) {
    if (!h || h.over || h.toAct !== 0) return;
    if (!practice) h.players[0].stack = W.balance();
    var op = h.options(0);
    if (type === 'raise') to = Math.min(op.maxTo, to);
    setActions(null);
    var paid = h.players[0].total;
    h.act(type, to);
    actSound(0, paid, type);
    if (!syncWallet()) return abort();
    say('');
    render();
    if (practice) waiting();
    loop(handNo, 250);
  }

  /* ── 내 단추 ── */
  var cur = null;
  function sizeValue() {
    var r = $('pkSize'), v = Number(r.value), min = Number(r.min), max = Number(r.max);
    if (v >= max) return max;
    if (v <= min) return min;
    return Math.max(min, Math.min(max, Math.round(v / h.sb) * h.sb));
  }
  function raiseLabel() {
    if (!cur || !cur.canRaise) { $('pkRaise').textContent = '레이즈'; return; }
    var v = sizeValue();
    $('pkRaise').textContent = (v === cur.maxTo ? '올인 ' : cur.currentBet ? '레이즈 ' : '벳 ') + fmt(v);
    $('pkSize').setAttribute('aria-valuetext', fmt(v));
  }
  function setActions(op) {
    cur = op;
    ['pkFold', 'pkCall', 'pkRaise'].forEach(function (id) { $(id).classList.remove('pk-rec'); });
    $('pkTip').hidden = true;
    var me = h && h.players[0];
    $('pkFold').disabled = !op || op.canCheck;
    $('pkCall').disabled = !op;
    $('pkRaise').disabled = !op || !op.canRaise;
    $('pkSizeBox').classList.toggle('off', !op || !op.canRaise);
    $('pkCall').textContent = !op || op.canCheck ? '체크' : (op.toCall >= me.stack ? '올인 ' : '콜 ') + fmt(op.toCall);
    if (op && op.canRaise) {
      var r = $('pkSize');
      r.min = op.minTo; r.max = op.maxTo; r.value = op.minTo;
    }
    raiseLabel();
  }
  $('pkFold').addEventListener('click', function () { act('fold'); });
  $('pkCall').addEventListener('click', function () { if (cur) act(cur.canCheck ? 'check' : 'call'); });
  $('pkRaise').addEventListener('click', function () { if (cur && cur.canRaise) act('raise', sizeValue()); });
  $('pkSize').addEventListener('input', raiseLabel);
  document.querySelector('.pk-quick').addEventListener('click', function (e) {
    var b = e.target.closest('button[data-q]');
    if (!b || !cur || !cur.canRaise) return;
    var q = b.dataset.q, after = cur.pot + cur.toCall;
    var v = q === 'min' ? cur.minTo : q === 'all' ? cur.maxTo : cur.currentBet + Math.round(after * (q === 'half' ? .5 : 1));
    $('pkSize').value = Math.max(cur.minTo, Math.min(cur.maxTo, v));
    raiseLabel();
  });

  /* ── 연습 · 낱말 ── */
  function answered() { $('pkAsk').hidden = true; pref('bj.poker.asked', '1'); }
  function setMode(on) {
    if (busy || on === practice) return;
    practice = on;
    pref('bj.poker.practice', on ? '1' : '0');
    answered();
    stopAuto();
    chips = on ? BLINDS[blind][1] * 100 : 0;
    for (var g = 1; g < 4; g++) guests[g].stack = BLINDS[blind][1] * 100;
    h = null;
    clearTable();
    $('pkResult').hidden = true;
    $('pkTip').hidden = true;
    $('pkNext').textContent = '판 시작';
    say('');
    render();
    if (on) intro();
  }
  function term(word, text) {
    var b = el('button', 'pk-term', text);
    b.type = 'button';
    b.addEventListener('click', function () {
      var d = $('pkDef');
      d.textContent = '';
      d.appendChild(el('b', null, word));
      d.appendChild(document.createTextNode(' — ' + WORDS[word] + ' (누르면 닫힘)'));
      d.hidden = false;
    });
    return b;
  }
  // 글 속의 낱말을 눌러 뜻을 볼 수 있게 붙인다
  function rich(box, text) {
    var at = 0, m, re = new RegExp(Object.keys(WORDS).sort(function (a, b) { return b.length - a.length; }).join('|'), 'g');
    while ((m = re.exec(text))) {
      box.appendChild(document.createTextNode(text.slice(at, m.index)));
      box.appendChild(term(m[0], m[0]));
      at = re.lastIndex;
    }
    box.appendChild(document.createTextNode(text.slice(at)));
    return box;
  }

  function coachBox(parts) {        // [[제목, [문장…]]…]
    var box = $('pkCoach');
    box.textContent = '';
    parts.forEach(function (part) {
      box.appendChild(el('h4', null, part[0]));
      part[1].forEach(function (line) { box.appendChild(rich(el('p'), line)); });
    });
  }
  function intro() {
    coachBox([['연습하는 법', ['「판 시작」을 누르면 손패 두 장 받음.', '내 차례마다 지금 상황과 무난한 선택을 쉬운 말로 알려 줌. 노란 테두리 단추가 무난한 선택.']],
      ['목표', ['내 두 장 + 바닥 다섯 장에서 좋은 다섯 장을 골라, 가장 센 사람이 팟을 가져감. 남들이 모두 폴드해도 내가 가져감.']]]);
  }
  function waiting() {
    var me = h.players[0];
    coachBox([['지금', [me.folded ? '접었으니 남은 사람들 겨루는 것 구경.' : '다른 사람 차례 — 누가 크게 거는지 살펴봐.']]]);
  }
  async function coach(no) {
    var me = h.players[0], street = h.street, board = h.board.slice();
    var nOpp = h.players.filter(function (q, i) { return i && !q.folded; }).length;
    var stale = function () { return no !== handNo || !h || h.over || h.toAct !== 0 || h.street !== street; };
    var turnBet = h.currentBet;
    coachBox([['지금', ['패를 따져 보는 중…']]]);
    var run = P.equityRun(me.hole, board, Math.max(1, nOpp), 3000);
    while (!run.step(200)) { await sleep(0); if (stale()) return; }
    if (stale() || h.currentBet !== turnBet) return;
    var op = h.options(0), a = P.advise(h, 0, run.value);
    var times = function (x) { return Math.round(x * 100); };
    var cards = me.hole.concat(board), score = board.length ? P.evaluate(cards) : null;
    var kind = score !== null ? P.handName(score) : (me.hole[0].r === me.hole[1].r ? '원페어' : '하이카드');
    var mine = ['내 족보: ' + P.describe(cards) + ' — ' + MEANING[kind]];
    if (board.length === 5 && P.evaluate(board) === score) mine.push('지금 족보는 바닥 다섯 장 그대로. 남들도 똑같이 쓸 수 있음.');
    else if (score !== null && P.category(score) >= 1 && P.category(score) <= 3 && boardPairs(board) >= (P.category(score) === 2 ? 2 : 1) &&
             !me.hole.some(function (c) { return board.some(function (b) { return b.r === c.r; }); }) && me.hole[0].r !== me.hole[1].r)
      mine.push('바닥에 깔린 짝이라 남들도 함께 씀. 키커(남은 높은 장)가 중요.');
    var level = a.edge > 0.35 ? '아주 센 편' : a.edge > 0.1 ? '센 편' : a.edge > -0.08 ? '보통' : '약한 편';
    mine.push('이길 확률 어림: 약 ' + times(a.eq) + '% (상대 ' + a.nOpp + '명, 100번 치면 ' + times(a.eq) + '번쯤 이김) — ' + level);

    var acts = [];
    if (op.canCheck) acts.push('체크: 돈을 내지 않고 차례만 넘김.');
    else {
      acts.push('폴드: 이번 판 포기. 더 내지 않지만 이미 넣은 돈은 못 돌려받음.');
      acts.push('콜: 앞 사람이 건 만큼 ' + fmt(op.toCall) + '을 따라 내고 계속.' + (op.toCall >= me.stack ? ' (가진 칩 전부라 올인이 됨)' : ''));
    }
    if (op.canRaise) acts.push((op.currentBet ? '레이즈: 더 올려 걸기.' : '벳: 이번 단계에서 처음으로 걸기.') + ' 남들은 따라 내거나 접어야 함. 막대 끝까지 밀면 올인(가진 칩 전부).');

    var money = [];
    if (op.toCall) {
      money.push('콜 ' + fmt(op.toCall) + '을 내고 이기면 ' + fmt(op.pot + op.toCall) + '을 가져감.');
      money.push('그러니 100번에 ' + times(a.odds) + '번 넘게 이기면 남는 셈(팟 오즈). 지금 어림은 ' + times(a.eq) + '번.');
      if (times(a.real) < times(a.eq)) money.push('다만 돈을 건 상대는 좋은 패일 수 있어서 ' + times(a.real) + '번쯤으로 낮춰 봐.');
    }

    var name = a.type === 'fold' ? '폴드' : a.type === 'check' ? '체크' : a.type === 'call' ? '콜' : (a.to === op.maxTo ? '올인 ' : op.currentBet ? '레이즈 ' : '벳 ') + fmt(a.to);
    var why = street === 'preflop' ? {
      great: '아주 좋은 시작 패. 올려서 팟을 키워.',
      good: '괜찮은 시작 패. 따라가서 바닥을 봐.',
      free: '돈을 더 안 내고 바닥 카드를 볼 수 있음.',
      poor: '약한 시작 패. 일찍 접으면 돈을 아낌.',
      pricey: '나쁘지 않지만 따라가기엔 너무 비쌈.'
    }[a.why] : a.type === 'raise' ? '패가 센 편이라 돈을 더 받아 낼 만함.'
      : a.type === 'check' ? '거저 다음으로 갈 수 있으니 무리하지 않기.'
      : a.type === 'call' ? '이길 횟수가 내는 돈에 비해 넉넉함.' : '이길 횟수가 내는 돈에 비해 모자람.';

    var tip = $('pkTip');
    tip.textContent = '';
    tip.appendChild(el('b', null, '무난한 선택: ' + name));
    tip.appendChild(rich(el('div'), why));
    tip.hidden = false;
    $(a.type === 'fold' ? 'pkFold' : a.type === 'raise' ? 'pkRaise' : 'pkCall').classList.add('pk-rec');
    if (a.type === 'raise') { $('pkSize').value = a.to; raiseLabel(); }

    var parts = [['지금 단계', [STAGE[street]]], ['내 패', mine], ['고를 수 있는 것', acts]];
    if (money.length) parts.push(['따라갈 만한가', money]);
    parts.push(['알아 두기', ['무난한 선택이 늘 정답은 아님. 손님의 버릇(조심 · 느슨 · 거친 손)에 따라 달라질 수 있음.']]);
    coachBox(parts);
  }
  function boardPairs(board) {
    var n = {}, pairs = 0;
    board.forEach(function (c) { n[c.r] = (n[c.r] || 0) + 1; if (n[c.r] === 2) pairs++; });
    return pairs;
  }
  // 판이 끝난 뒤의 풀이
  function review(res, net) {
    var me = h.players[0], top = res.pots[0], who = top.winners.map(nameOf).join(', '), lines = [];
    if (h.showdown && top.eligible.length > 1) {
      var score = res.scores[top.winners[0]];
      lines.push(who + ' 승 — ' + P.detail(score) + '. ' + MEANING[P.handName(score)]);
      if (!me.folded && top.winners.indexOf(0) < 0)
        lines.push('내 패는 ' + P.detail(res.scores[0]) + '. ' + (P.category(res.scores[0]) === P.category(score) ? '같은 족보지만 숫자나 키커가 낮아' : '족보가 낮아') + ' 짐.');
      if (top.winners.length > 1) lines.push('똑같이 센 패라 팟을 나눠 가짐.');
    } else lines.push(who + ' 승 — 다른 사람이 모두 접어서 패를 안 보이고 가져감.');
    if (me.folded) lines.push('나는 접어서 더 잃지는 않음.');
    if (res.pots.length > 1) lines.push('올인한 사람이 있어 사이드 팟이 생김. 올인한 사람은 자기가 낸 만큼까지만 겨룸.');
    lines.push('이번 연습 판 손익: ' + window.NoriTable.signed(net) + ' (연습용 칩)');
    coachBox([['이번 판 풀이', lines]]);
  }

  /* ── 판 끝 ── */
  // 「…로 / …으로」 — 받침(ㄹ 빼고)이 있으면 으로
  function ro(word) {
    var c = word.charCodeAt(word.length - 1) - 0xac00, jong = c >= 0 ? c % 28 : 0;
    return word + (jong && jong !== 8 ? '으로 ' : '로 ');
  }
  function finish() {
    var res = h.result, me = h.players[0], mine = res.payouts[0], potSum = res.pots.reduce(function (s, p) { return s + p.amount; }, 0);
    var net = mine - me.total;
    if (h.showdown) reveal();
    var won = {}, lines = [], topNames = [];
    res.pots.forEach(function (pot, k) {
      pot.winners.forEach(function (i) { won[i] = true; });
      var who = pot.winners.map(nameOf).join(', ');
      var how = h.showdown && pot.eligible.length > 1 ? P.detail(res.scores[pot.winners[0]]) : '모두 접음';
      if (h.showdown && pot.eligible.length === 1) how = '단독';
      var label = res.pots.length > 1 ? (k ? '사이드 팟' + (res.pots.length > 2 ? k : '') : '본 팟') : '팟';
      lines.push(label + ' ' + fmt(pot.amount) + ' — ' + who + ' · ' + how + (pot.winners.length > 1 ? ' (나눔)' : ''));
      if (!k) topNames = [who, how];
    });

    var note;
    var myHand = h.showdown && !me.folded ? P.handName(res.scores[0]) : '';
    if (me.folded) note = '폴드(' + STREET[h.street] + ') · 팟 ' + fmt(potSum);
    else if (won[0]) {
      var split = res.pots.some(function (p) { return p.winners.length > 1 && p.winners.indexOf(0) >= 0; });
      note = (myHand ? ro(myHand) : '모두 접어 ') + (split ? '나눔' : net > 0 ? '승' : '일부 회수') + ' · 팟 ' + fmt(potSum);
    } else note = (myHand ? ro(myHand) : '') + '패 · 팟 ' + fmt(potSum);

    var row = null;
    if (betId !== null) { row = T.settle(betId, { payout: mine, note: note }); betId = null; }
    if (practice) chips = me.stack;
    window.dispatchEvent(new CustomEvent('bj:feat', { detail: { game: 'poker', feat: 'end', practice: practice, won: !!won[0], showdown: !!h.showdown, folded: !!me.folded, cat: myHand ? P.category(res.scores[0]) : null, hand: myHand, royal: /^로열/.test(myHand), pot: potSum, opp: me.total ? [1, 2, 3].map(function (i) { return { name: guests[i].name, won: !!won[i] }; }) : [] } })); // 재밋거리(nori_quest.js)
    for (var i = 1; i < 4; i++) guests[i].stack = h.players[i].stack;
    snd('coin-sweep', { delay: h.showdown ? .55 : .2, volume: mine ? 1 : .7 }); // 판돈 가져감

    busy = false;
    setActions(null);
    render();
    seats.forEach(function (s, i) {
      s.box.classList.toggle('winner', !!won[i]);
      if (h.showdown && !h.players[i].folded) s.say.textContent = P.handName(res.scores[i]);
    });
    // 큰 팟을 만든 다섯 장에 금테
    if (h.showdown) {
      var w = res.pots[0].winners[0], best = P.bestFive(h.players[w].hole.concat(h.board));
      var inBest = function (c) { return best.some(function (b) { return b.r === c.r && b.s === c.s; }); };
      [].concat(Array.prototype.slice.call($('pkBoard').querySelectorAll('.ncard')), Array.prototype.slice.call(seats[w].cards.children))
        .forEach(function (c) { c.classList.toggle('hi', inBest(c.card)); });
    }
    say(topNames[0] + ' 승 · ' + topNames[1]);

    var box = $('pkResult');
    box.textContent = '';
    box.className = 'pk-result r-' + (net > 0 ? 'win' : net < 0 ? 'lose' : 'push');
    var head = !me.total ? '건 돈 없음' : (net > 0 ? '이김 ' : net < 0 ? '짐 ' : '본전 ') + (net ? window.NoriTable.signed(net) : '');
    box.appendChild(el('strong', null, (practice ? '연습 · ' : '') + head));
    if (practice) review(res, net);
    lines.forEach(function (t) { box.appendChild(el('p', null, t)); });
    if (res.refund) box.appendChild(el('p', null, '아무도 받지 않은 ' + fmt(res.refund.amount) + ' → ' + nameOf(res.refund.seat) + '에게 돌려줌'));
    var gone = [1, 2, 3].filter(function (i) { return guests[i].stack <= 0; }).map(nameOf);
    if (gone.length) box.appendChild(el('p', null, gone.join(', ') + ' — 돈이 다해 자리를 뜸'));
    box.hidden = false;
    showIdle();
    $('pkNext').textContent = '다음 판';
    if (!practice && row === null && me.total) say('이 판은 다른 창에서 이미 닫힘.');
    if (!practice && $('pkAuto').checked) startAuto();
  }
  function showIdle() {
    $('pkActs').hidden = true;
    $('pkIdle').hidden = false;
    $('pkNext').disabled = !practice && W.balance() <= 0;
  }

  function stopAuto() {
    clearInterval(autoTimer);
    autoTimer = 0;
    $('pkNext').textContent = h ? '다음 판' : '판 시작';
  }
  function startAuto() {
    stopAuto();
    if (W.balance() <= 0) return;
    var left = 6;
    var tick = function () {
      if (document.hidden) return;              // 화면을 안 볼 때는 혼자 돈을 걸지 않는다
      if (--left <= 0) startHand();
      else $('pkNext').textContent = '다음 판 (' + left + ')';
    };
    tick();
    autoTimer = setInterval(tick, 1000);
  }
  $('pkNext').addEventListener('click', startHand);

  window.addEventListener('bj:wallet', function () {
    if (practice) return;
    seats[0].stack.textContent = fmt(W.balance());
    if (!busy) $('pkNext').disabled = W.balance() <= 0;
  });

  if (practice) { chips = BLINDS[blind][1] * 100; intro(); }
  else if (!pref('bj.poker.asked') && !W.stats('poker').rounds) $('pkAsk').hidden = false;
  render();
  // 효과음 음량 막대 — 규칙 칸 맨 위(블랙잭과 같은 Sfx.control)
  (function () { const d = document.querySelector('.pk-ranks'); if (!window.Sfx || !d) return;
    const p = document.createElement('p'); p.className = 'nori-vol'; p.appendChild(window.Sfx.control());
    const sm = d.querySelector('summary'); sm ? sm.after(p) : d.prepend(p); })();
})();

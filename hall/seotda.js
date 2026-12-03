/* 섯다 화면 — 규칙 · AI 는 seotda_ai.js(window.Seotda), 돈은 NoriTable/BJWallet(놀이 이름 'seotda') */
(function () {
  'use strict';
  var S = window.Seotda, H = window.Hwatu, NT = window.NoriTable, W = window.BJWallet;
  var T = NT.mount({ game: 'seotda' });
  var $ = function (id) { return document.getElementById(id); };
  var fmt = NT.fmt, num = function (n) { return fmt(n).replace('냥', ''); };
  var ANTE_KEY = 'bj.nori.seotda.ante', PEEK_KEY = 'bj.nori.seotda.peek';
  var NAMES = { die: '다이', check: '체크', ping: '삥', call: '콜', ddadang: '따당', quarter: '쿼터', half: '하프', allin: '올인' };
  var ORDER = ['die', 'check', 'ping', 'call', 'ddadang', 'quarter', 'half', 'allin'];

  var load = function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } };
  var save = function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} };
  var ante = [100, 500, 1000].indexOf(+load(ANTE_KEY)) >= 0 ? +load(ANTE_KEY) : 100;

  var hand = null;      // 판 상태(Seotda), 없으면 대기
  var round = null;     // 내 지갑 판 { id(정산하면 null), row }
  var dealer = 0, busy = false, peeking = false;
  // 연습: 지갑(bet · raise · settle)을 부르지 않고 연습 엽전만 쓴다
  var ASK_KEY = 'bj.nori.seotda.asked', PRACTICE_START = 10000;
  var mode = 'real', practiceCoins = PRACTICE_START, moreOpen = false, coachKey = '';
  var MEANING = {
    die: '이번 판 그만두기. 낸 돈은 못 돌려받음.',
    check: '돈을 더 내지 않고 차례 넘기기.',
    ping: '기본 판돈만큼 처음 걸기.',
    call: '앞사람이 건 만큼 똑같이 내고 따라가기.',
    ddadang: '받을 돈의 두 배를 내서 올리기.',
    quarter: '따라간 뒤 판돈의 4분의 1쯤 더 올리기.',
    half: '따라간 뒤 판돈의 절반쯤 더 올리기.',
    allin: '가진 돈을 모두 걸기.'
  };
  var players = [{ name: '나', stack: 0, cards: [] }];
  var seats = [];

  /* ── 손님 ── */
  function newGuest() {
    var used = players.map(function (p) { return p.guest && p.guest.name; });
    var pool = S.GUESTS.filter(function (g) { return used.indexOf(g.name) < 0; });
    var g = pool[Math.floor(Math.random() * pool.length)];
    var stack = Math.max(ante * 20, Math.round((5000 + Math.random() * 15000) / 100) * 100);
    return { name: g.name, guest: g, stack: stack, cards: [], total: 0, bet: 0 };
  }
  for (var i = 1; i < 4; i++) players.push(newGuest());

  /* ── 자리 ── */
  function makeSeat(i) {
    var box = i ? document.createElement('div') : $('me');
    if (i) { box.className = 'sd-seat'; $('foes').appendChild(box); }
    box.innerHTML = (i ? '<div class="sd-say"><span class="nori-upright"></span></div>' : '') +
      '<div class="sd-name nori-upright"></div><div class="sd-money nori-upright"></div>' +
      '<div class="sd-cards"></div><div class="sd-tag nori-upright"></div>';
    var q = function (s) { return box.querySelector(s); };
    return { box: box, say: i ? q('.sd-say span') : null, name: q('.sd-name'), money: q('.sd-money'), cards: q('.sd-cards'), tag: q('.sd-tag'), els: [], note: '' };
  }
  for (i = 0; i < 4; i++) seats.push(makeSeat(i));

  function say(i, text) { if (seats[i].say) seats[i].say.textContent = text || ''; }
  function clearCards() { seats.forEach(function (s) { s.els = []; s.cards.textContent = ''; s.note = ''; }); }

  function snd(name, o) { if (window.Sfx) window.Sfx.play(name, o); } // 효과음(sfx.js)
  function syncCards(i, reveal) {
    var p = players[i], seat = seats[i];
    for (var k = seat.els.length; k < p.cards.length; k++) {
      var mine = i === 0 && !(peeking && k === 1);
      var el = H.el(mine ? H.byId(p.cards[k]) : null, { mark: true });
      el.classList.add('sd-in'); el.style.animationDelay = (i * .06) + 's';   // 패가 날아와 놓임(12-04, seotda.css)
      el.addEventListener('animationend', function () { this.classList.remove('sd-in'); this.style.animationDelay = ''; }, { once: true });
      seat.cards.appendChild(el);
      seat.els.push(el);
      snd(k % 2 ? 'hwatu-deal' : 'hwatu-place', { volume: .7, delay: i * .06, land: .2 }); // 엎어 돌린 패가 닿는 때(자리마다 살짝 차례로, 12-04 새 소리)
    }
    seat.els.forEach(function (el, k) {
      var open = reveal && !p.folded || (i === 0 && !(peeking && k === 1));
      if (open && el.classList.contains('is-down')) { H.setCard(el, H.byId(p.cards[k])); H.flip(el, true); snd(reveal ? 'hwatu-hit' : 'hwatu-flip', { volume: reveal ? .9 : .75, delay: i * .06 + k * .05, land: .3 }); } // 판 끝에 까는 패는 「딱」, 내 패 보기는 「착」
      el.classList.toggle('is-dim', !!(hand && p.folded));
    });
  }

  var nameEl = function (p) {
    var f = document.createDocumentFragment();
    f.appendChild(document.createTextNode(p.name + ' '));
    if (p.guest) { var s = document.createElement('small'); s.textContent = p.guest.job; f.appendChild(s); }
    return f;
  };

  function render() {
    var reveal = !!(hand && (hand.phase === 'replay' || (hand.phase === 'done' && hand.result.show)));
    players.forEach(function (p, i) {
      var seat = seats[i];
      seat.name.textContent = '';
      seat.name.appendChild(nameEl(p));
      if (hand && hand.dealer === i) { var b = document.createElement('span'); b.className = 'sd-badge'; b.textContent = '선'; seat.name.appendChild(b); }
      seat.money.textContent = i ? fmt(p.stack) : (hand && p.total ? '이 판에 낸 돈 ' + fmt(p.total) : '');
      if (!i && hand && round.practice) seat.money.textContent = '연습 엽전 ' + num(p.stack) + (p.total ? ' · 낸 돈 ' + num(p.total) : '');
      if (hand) syncCards(i, reveal);
      seat.box.classList.toggle('turn', !!(hand && hand.phase === 'bet' && hand.turn === i && !peeking));
      seat.box.classList.toggle('won', !!(hand && hand.phase === 'done' && hand.result.winners.indexOf(i) >= 0));
      seat.tag.textContent = '';
      var big = '', small = seat.note;
      if (hand) {
        if (p.out) small = '쉬는 중';
        else if (p.folded) small = '다이';
        else {
          if ((i === 0 || reveal) && p.cards.length === 2 && !(i === 0 && peeking)) big = S.evaluate(p.cards[0], p.cards[1]).name;
          else if (i === 0 && p.cards.length === 1) big = H.byId(p.cards[0]).month + '월 패';
          if (hand.phase === 'done' && hand.result.payouts[i]) small = '+' + fmt(hand.result.payouts[i]);
          else if (p.allin && hand.phase !== 'done') small = '올인' + (p.bet ? ' ' + num(p.bet) : '');
          else if (hand.phase === 'done' || hand.phase === 'replay') small = '';
        }
      }
      if (big) { var bb = document.createElement('b'); bb.textContent = big; seat.tag.appendChild(bb); }
      if (small) seat.tag.appendChild(document.createTextNode(small));
    });
    var money = hand ? (hand.phase === 'done' ? hand.result.pot : S.pot(hand)) : 0;
    $('pot').textContent = fmt(money);
    NT.stack(money, $('pile'));
    renderActs();
  }

  function status(text) { $('status').textContent = text; }
  function turnText() {
    var who = hand.turn === 0 ? '내 차례' : players[hand.turn].name + ' 차례';
    return (hand.round === 1 ? '첫 걸기' : '마지막 걸기') + ' · ' + who + (hand.raises ? ' · 올리기 ' + hand.raises + '/' + S.RAISE_CAP : '') +
      (hand.replays ? ' · 재경기' : '');
  }

  /* ── 걸기 단추 ── */
  var actBtns = {};
  ORDER.forEach(function (type) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'nbtn' + (type === 'call' || type === 'check' ? ' main' : '');
    b.dataset.act = type;
    b.innerHTML = '<span>' + NAMES[type] + '</span><small></small>';
    b.addEventListener('click', function () { myAct(type); });
    $('acts').appendChild(b);
    actBtns[type] = b;
  });
  function renderActs() {
    var playing = !!(hand && hand.phase !== 'done');
    var me = players[0];
    $('acts').hidden = !playing || me.folded || me.allin;
    $('start').hidden = playing || busy;
    var mine = playing && hand.phase === 'bet' && hand.turn === 0 && !peeking && !busy;
    var list = mine ? S.actions(hand) : [];
    ORDER.forEach(function (type) {
      var a = list.filter(function (x) { return x.type === type; })[0], b = actBtns[type];
      b.disabled = !a;
      b.lastChild.textContent = a && a.pay ? num(a.pay) + '냥' : '';
      b.classList.remove('sd-rec');
    });
    renderCoach(mine, list);
  }

  /* ── 연습 도움말 ── */
  function renderCoach(mine, list) {
    var box = $('coach');
    var on = !!(hand && round && round.practice);
    $('practice-flag').hidden = !(mode === 'practice' || (on && hand.phase !== 'done'));
    box.hidden = !on || peeking;
    if (box.hidden) return;
    var me = players[0];
    var add = function (tag, text, cls) {
      var e = document.createElement(tag);
      if (cls) e.className = cls;
      if (text) e.textContent = text;
      box.appendChild(e);
      return e;
    };
    box.textContent = '';
    if (hand.phase === 'replay' || (hand.phase === 'done' && hand.result.show)) {
      add('h4', hand.phase === 'replay' ? '왜 다시 칠까?' : '왜 이렇게 됐을까?');
      var left = [];
      players.forEach(function (p) { if (!p.folded) left.push({ name: p.name, cards: p.cards }); });
      S.why(left).forEach(function (t) { add('p', t); });
      return;
    }
    if (hand.phase === 'done') {
      add('p', '모두 다이 — 남은 한 사람이 패를 안 보이고 판돈을 가져감.');
      return;
    }
    if (me.folded) { add('p', '다이함 — 남은 사람들 겨루는 것 구경.'); return; }
    var tip = mine && !me.allin ? S.advise(hand) : null;
    if (tip) {   // 권하는 선택을 맨 위에(단추 바로 아래)
      var a = list.filter(function (x) { return x.type === tip.type; })[0];
      add('p', '무난한 선택: ' + NAMES[tip.type] + (a && a.pay ? ' (' + num(a.pay) + '냥)' : '') + ' — ' + tip.why, 'sd-tip');
      actBtns[tip.type].classList.add('sd-rec');
    }
    add('p', '내 패: ' + me.cards.map(function (id) { return H.byId(id).name; }).join(' + '), 'sd-mine');
    if (me.cards.length === 1) {
      add('p', '아직 한 장. 둘째 장과 짝지어 족보가 정해짐. 같은 ' + H.byId(me.cards[0]).month + '월이 오면 땡.');
    } else {
      var d = S.describe(me.cards[0], me.cards[1]);
      add('p', '족보: ' + d.name + (d.sum ? ' — ' + d.sum : ''), 'sd-mine');
      add('p', d.row + ' 두 장 ' + d.total + '가지 가운데 이보다 센 것은 ' + d.stronger + '가지.');
      if (d.special) add('p', d.special, 'sd-special');
    }
    if (me.allin) { add('p', '올인함 — 결과 기다리는 중.'); return; }
    if (!mine) { add('p', '손님 차례 — 잠깐 기다려.'); return; }
    var ten = Math.round(tip.win * 10);
    add('p', '남은 ' + tip.foes + '명을 모두 이길 가망은 어림잡아 ' + Math.round(tip.win * 100) + '% (' + (ten ? '열 번에 ' + ten + '번쯤' : '열 번에 한 번도 어려움') + ').');
    var more = add('details');
    more.open = moreOpen;
    more.addEventListener('toggle', function () { if (more.isConnected) moreOpen = more.open; });
    var sm = more.appendChild(document.createElement('summary'));
    sm.textContent = '지금 누를 수 있는 단추의 뜻';
    var ul = more.appendChild(document.createElement('ul'));
    list.forEach(function (x) {
      var li = ul.appendChild(document.createElement('li'));
      li.textContent = NAMES[x.type] + ' · ' + (x.pay ? num(x.pay) + '냥 냄' : '돈 안 냄') + ' — ' + MEANING[x.type];
    });
    var key = hand.replays + ':' + hand.round + ':' + S.pot(hand) + ':' + me.cards.join('');
    if (key !== coachKey) {   // 내 차례가 새로 오면 설명과 단추가 보이게
      coachKey = key;
      requestAnimationFrame(function () { var t = box.querySelector('.sd-tip'); if (t) t.scrollIntoView({ block: 'nearest' }); });
    }
  }

  function myAct(type) {
    if (!hand || hand.phase !== 'bet' || hand.turn !== 0 || peeking || busy) return;
    var a = S.actions(hand).filter(function (x) { return x.type === type; })[0];
    if (!a) return;
    if (a.pay && !round.practice && !T.raise(round.id, a.pay)) { status('주머니 돈이 모자람.'); return; }
    var potNow = S.pot(hand);
    S.act(hand, type);
    if (a.pay) snd('coin-place');
    seats[0].note = NAMES[type] + (a.pay ? ' ' + num(a.pay) : '');
    if (type === 'die' && !round.practice) {
      // 다이하면 내 판은 여기서 끝 — 바로 정산해 두면 구경 중에 나가도 「중단」이 되지 않는다
      round.row = T.settle(round.id, { payout: 0, note: '다이 · 판돈 ' + num(potNow) });
      round.id = null;
    }
    render();
    step();
  }

  /* ── 진행 ── */
  var timer = 0;
  function later(fn, ms) { clearTimeout(timer); timer = setTimeout(fn, players[0].folded ? ms * .6 : ms); }

  function step() {
    if (!hand) return;
    if (hand.phase === 'bet') {
      status(turnText());
      render();
      if (hand.turn !== 0) later(guestAct, 850);
      return;
    }
    if (hand.phase === 'closed') later(advance, 700);
  }

  function guestAct() {
    var i = hand.turn, p = players[i], g = p.guest;
    var d = S.decide(hand, g);
    var paid = S.act(hand, d.type);
    if (paid) snd('coin-place', { volume: .8 });
    seats[i].note = NAMES[d.type] + (paid ? ' ' + num(paid) : '');
    var raised = ['ping', 'ddadang', 'quarter', 'half', 'allin'].indexOf(d.type) >= 0;
    var line = '';
    if (d.mood === 'bluff') line = g.say.bluff;
    else if (d.mood === 'trap') line = g.say.trap;
    else if (raised) line = Math.random() < 0.25 ? g.say.bluff : g.say.bet;   // 허세 말이 꼭 허세는 아니게
    else if (d.type === 'die' || Math.random() < 0.4) line = g.say[d.type] || '';
    say(i, line);
    render();
    step();
  }

  function advance() {
    var what = S.next(hand);
    if (what === 'deal') {
      seats.forEach(function (s, i) { if (!players[i].folded && !players[i].allin) s.note = ''; say(i, ''); });
      var me = players[0];
      if (!me.folded && $('peek').checked) {
        peeking = true;
        render();
        status('둘째 장 받음.');
        peek(function () { peeking = false; render(); step(); });
      } else { render(); step(); }
      return;
    }
    if (what === 'replay') {
      render();
      status('재경기!');
      showNotes(hand.result.notes.concat(['판돈 ' + fmt(S.pot(hand)) + '은 그대로, 남은 사람만 새 패로 다시 침.']), '다시 치기', function () {
        clearCards();
        seats.forEach(function (s, i) { say(i, ''); });
        S.again(hand);
        render();
        step();
      });
      return;
    }
    finish();
  }

  function showNotes(lines, button, onClick) {
    var box = $('notes');
    box.textContent = '';
    lines.forEach(function (t) { var p = document.createElement('p'); p.textContent = t; box.appendChild(p); });
    if (button) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'nbtn main'; b.textContent = button;
      b.addEventListener('click', function () { box.hidden = true; box.textContent = ''; onClick(); });
      box.appendChild(b);
    }
    box.hidden = !box.firstChild;
  }

  function josa(word) {   // ~로 / ~으로
    var c = word.charCodeAt(word.length - 1) - 0xac00, jong = c >= 0 ? c % 28 : 0;
    return word + (jong && jong !== 8 ? '으로' : '로');
  }

  function finish() {
    var r = hand.result, me = players[0], money = r.pot, payout = r.payouts[0];
    var winner = r.winners[0], won = r.winners.indexOf(0) >= 0, tie = r.winners.length > 1;
    var handOf = function (i) { return S.evaluate(players[i].cards[0], players[i].cards[1]).name; };
    var head = !r.show ? (players[winner].name + ' — 모두 다이, 판돈 가져감.')
      : r.winners.map(function (i) { return players[i].name; }).join(' · ') + ' — ' +
        josa(handOf(winner)) + (tie ? ' 비겨 나눔' : ' 승');
    var row = round.row, note = '';
    if (round.id) {
      if (!r.show) note = '모두 다이 · 판돈 ' + num(money);
      else if (won) note = handOf(0) + (tie ? ' 비김 · 판돈 ' + num(money) + ' 나눔' : josa(handOf(0)).slice(handOf(0).length) + ' 승 · 판돈 ' + num(money));
      else note = josa(handOf(0)) + ' 패 · 판돈 ' + num(money);
      if (hand.replays) note += ' · 재경기 ' + hand.replays + '번';
      row = T.settle(round.id, { payout: payout, note: note, result: won && tie ? 'push' : undefined });
      round.id = null;
    }
    r.winners.forEach(function (i) { if (i) say(i, players[i].guest.say.win); });
    if (r.show) players.forEach(function (p, i) { if (i && !p.folded && r.winners.indexOf(i) < 0) say(i, p.guest.say.lose); });
    status(head);
    if (round.practice) practiceCoins = me.stack;
    else me.stack = W.balance();
    var mh = me.cards.length > 1 ? S.evaluate(me.cards[0], me.cards[1]) : null, caught = function (w) { return won && r.show && !me.folded && !!mh && mh.special === w && r.notes.some(function (n) { return /잡았/.test(n); }); };
    window.dispatchEvent(new CustomEvent('bj:feat', { detail: { game: 'seotda', feat: 'end', practice: round.practice, won: won && !tie, tie: won && tie, show: !!r.show, folded: !!me.folded, score: mh ? mh.score : null, hand: mh ? mh.name : '', ttj: caught('ttj'), amhaeng: caught('amhaeng'), opp: players.slice(1).map(function (p, i) { return { p: p, i: i + 1 }; }).filter(function (x) { return !x.p.out && x.p.cards.length; }).map(function (x) { return { name: x.p.name, won: r.winners.indexOf(x.i) >= 0 }; }) } })); // 재밋거리(nori_quest.js)
    snd('coin-sweep', { delay: .35 });
    var notes = [head].concat(r.notes);
    showNotes(notes);
    dealer = winner;
    busy = true;
    render();
    var mine = hand;
    timer = setTimeout(function () {
      busy = false;
      renderStart();
      renderActs();
      if (hand === mine && row) T.result(row, { detail: [row.note].concat(r.notes).join('\n'), button: '확인' });
    }, r.show ? 1500 : 700);
  }

  /* ── 쪼기 ── */
  function peek(done) {
    var me = players[0];
    var box = document.createElement('div');
    box.className = 'sd-peek';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', '둘째 장 까 보기');
    box.innerHTML = '<p>위 패를 천천히 밀어 둘째 장 쪼기.</p><div class="sd-peek-area"></div><div class="nori-actions"></div>';
    var area = box.querySelector('.sd-peek-area'), acts = box.querySelector('.nori-actions');
    var under = H.el(H.byId(me.cards[1]), { mark: true });
    var top = H.el(H.byId(me.cards[0]), { mark: true });
    top.classList.add('sd-top');
    area.appendChild(under);
    area.appendChild(top);
    var x = 0, y = 0, from = null, over = false;
    var place = function () { top.style.translate = x + 'px ' + y + 'px'; };
    var close = function () { if (over) return; over = true; box.remove(); done(); };
    var opened = function () { return Math.max(Math.abs(x) / area.offsetWidth, Math.abs(y) / area.offsetHeight); };
    var slide = function () {   // 끝까지 밀어 보여 주고 닫기
      top.classList.add('ease');
      x = (x < 0 ? -1 : 1) * area.offsetWidth * 1.08;
      place();
      setTimeout(close, 1100);
    };
    top.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      top.classList.remove('ease');
      from = { x: e.clientX - x, y: e.clientY - y };
      try { top.setPointerCapture(e.pointerId); } catch (err) {}
    });
    top.addEventListener('pointermove', function (e) {
      if (!from) return;
      x = e.clientX - from.x; y = e.clientY - from.y;
      place();
    });
    var up = function () { if (!from) return; from = null; if (opened() >= .8) slide(); };
    top.addEventListener('pointerup', up);
    top.addEventListener('pointercancel', up);
    var add = function (text, cls, on) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'nbtn' + cls; b.textContent = text;
      b.addEventListener('click', on);
      acts.appendChild(b);
      return b;
    };
    add('조금 밀기', '', function () {
      top.classList.add('ease');
      x += area.offsetWidth * .14;
      place();
      if (opened() >= .8) slide();
    });
    add('건너뛰기', ' main', close);
    box.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
    document.body.appendChild(box);
    acts.lastChild.focus({ preventScroll: true });
  }

  /* ── 시작 ── */
  function renderStart() {
    var bal = W.balance(), practice = mode === 'practice';
    Array.prototype.forEach.call(document.querySelectorAll('[data-ante]'), function (b) {
      b.setAttribute('aria-pressed', String(+b.dataset.ante === ante));
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-mode]'), function (b) {
      b.setAttribute('aria-pressed', String(b.dataset.mode === mode));
    });
    $('go').textContent = (practice ? '연습 판 시작' : '판 시작') + ' · 삥 ' + fmt(ante);
    $('go').disabled = !practice && bal < ante;
    $('msg').textContent = practice ? '연습 엽전으로 침 — 자산 · 치부책은 그대로.' : bal < ante ? '가진 돈이 삥보다 적음.' : '';
    $('practice-flag').hidden = !practice;
  }

  function start() {
    if ((hand && hand.phase !== 'done') || busy) return;
    var practice = mode === 'practice';
    if (practice && practiceCoins < ante) practiceCoins = PRACTICE_START;
    var bal = practice ? practiceCoins : W.balance();
    if (bal < ante) { renderStart(); return; }
    $('ask').hidden = true;
    T.closeResult();
    var came = [];
    for (var i = 1; i < players.length; i++) if (players[i].stack < ante) {
      var gone = players[i].name;
      players[i] = newGuest();
      came.push(gone + ' 자리를 뜨고, 새 손님 ' + players[i].name + '(' + players[i].guest.job + ') — 「' + players[i].guest.say.join + '」');
    }
    var id = practice ? null : T.bet(ante, '중단');
    if (!practice && !id) { renderStart(); return; }
    round = { id: id, row: null, practice: practice };
    coachKey = '';
    players[0].stack = bal;
    clearCards();
    seats.forEach(function (s, i) { say(i, ''); });
    hand = S.newHand(players, { ante: ante, dealer: dealer, shuffle: H.shuffle });
    snd('coin-stack');
    snd('hwatu-riffle', { delay: .1 }); snd('hwatu-riffle', { delay: .67, volume: .7, rate: 1.05 }); // 두 번 섞기(고스톱과 같은 녹음)
    showNotes(came);
    render();
    step();
  }

  Array.prototype.forEach.call(document.querySelectorAll('[data-ante]'), function (b) {
    b.addEventListener('click', function () { ante = +b.dataset.ante; save(ANTE_KEY, ante); renderStart(); });
  });
  $('go').addEventListener('click', start);
  function setMode(m) { mode = m; $('ask').hidden = true; renderStart(); }
  Array.prototype.forEach.call(document.querySelectorAll('[data-mode]'), function (b) {
    b.addEventListener('click', function () { setMode(b.dataset.mode); });
  });
  $('ask-yes').addEventListener('click', function () { setMode('practice'); $('go').focus(); });
  $('ask-no').addEventListener('click', function () { $('ask').hidden = true; });
  // 섯다 판 기록이 없는 사람에게 한 번만 권함
  if (!load(ASK_KEY) && !W.history({ game: 'seotda', limit: 1 }).length) { $('ask').hidden = false; save(ASK_KEY, '1'); }
  // 교재로 나가면 판이 끊기므로 한 번 물음
  Array.prototype.forEach.call(document.querySelectorAll('.sd-learn a'), function (a) {
    a.addEventListener('click', function (e) {
      if (T.playing() && !window.confirm('판이 안 끝났어. 나갔다 오면 건 돈은 잃은 셈. 나갈까?')) e.preventDefault();
    });
  });
  if (H.credit) { $('credit').textContent = H.credit; $('credit').hidden = false; }
  $('peek').checked = load(PEEK_KEY) !== '0';
  $('peek').addEventListener('change', function () { save(PEEK_KEY, $('peek').checked ? '1' : '0'); });
  window.addEventListener('bj:wallet', function () { if (!hand || hand.phase === 'done') renderStart(); });

  // 처음: 빈 판에 손님만 앉혀 둠
  players.forEach(function (p, i) { if (i) say(i, p.guest.say.join); });
  status('삥 고르고 판 시작.');
  render();
  renderStart();
  // 효과음 음량 막대 — 규칙 칸 맨 위(블랙잭과 같은 Sfx.control)
  (function () { const d = document.querySelector('.sd-guide'); if (!window.Sfx || !d) return;
    const p = document.createElement('p'); p.className = 'nori-vol'; p.appendChild(window.Sfx.control());
    const sm = d.querySelector('summary'); sm ? sm.after(p) : d.prepend(p); })();
})();

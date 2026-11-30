/* 블랙잭(양관 카드방) — 위는 규칙(window.Blackjack, node 에서도 require), 아래는 화면.
 *
 * 규칙: 6벌 · 딜러는 소프트 17 에서도 멈춤 · 블랙잭 3:2 · 처음 두 장이면 더블(스플릿 뒤에도)
 *   · 같은 끗자리 두 장은 한 번 스플릿(에이스는 한 장씩만 받고 끝, 스플릿의 21 은 블랙잭이 아님)
 *   · 딜러 앞장이 A 면 인슈어런스(건 돈의 절반, 2:1) · 앞장이 A · 10 끗이면 딜러 블랙잭부터 확인
 *   · 남은 장수가 4분의 1 이하면 판을 시작하기 전에 다시 섞음 · 서렌더 없음.
 */
(function () {
  'use strict';
  var DECKS = 6, MIN = 100;

  /* ════ 규칙 ════ */
  var point = function (c) { return c.r === 1 ? 11 : Math.min(c.r, 10); };   // A 는 11

  // { total, soft } — soft: A 하나를 11 로 세고 있음
  function value(cards) {
    var t = 0, aces = 0;
    cards.forEach(function (c) { t += point(c); if (c.r === 1) aces++; });
    while (t > 21 && aces) { t -= 10; aces--; }
    return { total: t, soft: aces > 0 };
  }
  function isNatural(cards) { return cards.length === 2 && value(cards).total === 21; }
  function needShuffle(left) { return left <= DECKS * 52 / 4; }

  /* 한 판. draw() 는 카드 한 장을 돌려준다. 돈은 여기서 빼지 않고 화면이 먼저 지갑에 건 뒤 부른다.
   * phase: 'insurance' → 'player' → 'dealer' → 'done' */
  function Round(bet, draw) {
    var p1 = draw(), d1 = draw(), p2 = draw(), d2 = draw();
    this.bet = bet;
    this.draw = draw;
    this.dealer = [d1, d2];
    this.hands = [hand([p1, p2], bet)];
    this.active = 0;
    this.insurance = 0;
    this.isSplit = false;
    this.phase = 'player';
    if (d1.r === 1) this.phase = 'insurance';
    else this._peek();
  }
  function hand(cards, bet) { return { cards: cards, bet: bet, done: false, doubled: false, splitAces: false }; }
  var P = Round.prototype;

  P.up = function () { return this.dealer[0]; };
  P.hand = function () { return this.hands[this.active]; };
  P.natural = function (i) { return !this.isSplit && isNatural(this.hands[i || 0].cards); };
  P.dealerNatural = function () { return isNatural(this.dealer); };

  P.insurancePrice = function () { return Math.floor(this.bet / 2); };
  P.insure = function (take) {
    if (this.phase !== 'insurance') return false;
    this.insurance = take ? this.insurancePrice() : 0;
    this.phase = 'player';
    this._peek();
    return true;
  };
  // 딜러 블랙잭 확인 → 나의 블랙잭 확인
  P._peek = function () {
    if (this.dealerNatural() || this.natural(0)) { this.hands[0].done = true; this.phase = 'done'; }
  };

  // 지금 손에서 할 수 있는 것(돈이 되는지는 화면이 따로 본다)
  P.actions = function () {
    var a = { hit: false, stand: false, double: false, split: false };
    if (this.phase !== 'player') return a;
    var h = this.hand();
    if (h.done || h.cards.length < 2) return a;
    a.hit = a.stand = true;
    a.double = h.cards.length === 2;
    a.split = !this.isSplit && h.cards.length === 2 && h.cards[0].r === h.cards[1].r;
    return a;
  };
  P.hit = function () {
    if (!this.actions().hit) return null;
    var h = this.hand(), c = this.draw();
    h.cards.push(c);
    if (value(h.cards).total >= 21) this._next();
    return c;
  };
  P.stand = function () {
    if (!this.actions().stand) return false;
    this._next();
    return true;
  };
  P.double = function () {
    if (!this.actions().double) return null;
    var h = this.hand(), c = this.draw();
    h.bet *= 2;
    h.doubled = true;
    h.cards.push(c);
    this._next();
    return c;
  };
  // 첫 손에 한 장을 더 준다. 둘째 손의 둘째 장은 차례가 올 때(fill) — 에이스는 둘 다 바로.
  P.split = function () {
    if (!this.actions().split) return false;
    var h = this.hands[0], second = h.cards.pop();
    this.isSplit = true;
    this.hands.push(hand([second], this.bet));
    h.cards.push(this.draw());
    if (second.r === 1) {
      this.hands[1].cards.push(this.draw());
      this.hands.forEach(function (x) { x.done = true; x.splitAces = true; });
      this.active = 1;
      this.phase = 'dealer';
    } else if (value(h.cards).total === 21) this._next();
    return true;
  };
  // 스플릿한 둘째 손에 둘째 장이 아직 없으면 줘야 함
  P.needsCard = function () { return this.phase === 'player' && this.hand().cards.length < 2; };
  P.fill = function () {
    if (!this.needsCard()) return null;
    var c = this.draw();
    this.hand().cards.push(c);
    if (value(this.hand().cards).total === 21) this._next();
    return c;
  };
  P._next = function () {
    this.hand().done = true;
    if (this.active < this.hands.length - 1) { this.active++; return; }
    // 모두 버스트면 딜러는 뒷장만 열고 끝
    this.phase = this.hands.every(function (h) { return value(h.cards).total > 21; }) ? 'done' : 'dealer';
  };
  // 딜러 차례에 한 장. 더 받지 않으면 null 을 돌려주고 끝냄
  P.dealerStep = function () {
    if (this.phase !== 'dealer') return null;
    if (value(this.dealer).total >= 17) { this.phase = 'done'; return null; }
    var c = this.draw();
    this.dealer.push(c);
    return c;
  };

  /* 판 끝: { hands: [{ result, payout, bet, total, doubled }], insurance: { bet, payout }, payout, staked, net }
   * result: 'blackjack' 'win' 'push' 'lose' 'bust'. payout 은 돌려받는 총액(건 돈 포함). */
  P.result = function () {
    if (this.phase !== 'done') return null;
    var self = this, d = value(this.dealer).total, dn = this.dealerNatural();
    var hands = this.hands.map(function (h, i) {
      var t = value(h.cards).total, r;
      if (t > 21) r = 'bust';
      else if (self.natural(i)) r = dn ? 'push' : 'blackjack';
      else if (dn) r = 'lose';
      else if (d > 21 || t > d) r = 'win';
      else r = t === d ? 'push' : 'lose';
      var pay = r === 'blackjack' ? h.bet + Math.floor(h.bet * 3 / 2) : r === 'win' ? h.bet * 2 : r === 'push' ? h.bet : 0;
      return { result: r, payout: pay, bet: h.bet, total: t, doubled: h.doubled };
    });
    var ins = { bet: this.insurance, payout: dn ? this.insurance * 3 : 0 };
    var payout = ins.payout, staked = ins.bet;
    hands.forEach(function (h) { payout += h.payout; staked += h.bet; });
    return { hands: hands, insurance: ins, payout: payout, staked: staked, net: payout - staked };
  };

  var WORD = { blackjack: '블랙잭 3:2', win: '승', push: '비김', lose: '패', bust: '버스트 패' };
  // 치부책에 남는 한 줄
  function noteOf(res) {
    var out = ['블랙잭'];
    if (res.hands.length > 1) out.push('스플릿 ' + res.hands.map(function (h) { return (h.doubled ? '더블 ' : '') + WORD[h.result]; }).join(' / '));
    else {
      var h = res.hands[0];
      out.push(h.result === 'blackjack' ? '3:2 승' : (h.doubled ? '더블 ' : '') + WORD[h.result]);
    }
    if (res.insurance.bet) out.push('인슈어런스 ' + (res.insurance.payout ? '성공' : '실패'));
    return out.join(' · ');
  }

  /* 기본 전략(6벌 · 소프트 17 멈춤 · 스플릿 뒤 더블 · 서렌더 없음).
   * 돌려주는 값: 'hit' | 'stand' | 'double' | 'split'. can: actions() 에 돈까지 따진 것. 인슈어런스는 늘 안 드는 쪽. */
  function strategy(cards, up, can) {
    var d = point(up), v = value(cards), t = v.total;
    var dbl = function (else_) { return can.double ? 'double' : else_; };
    if (can.split && cards.length === 2 && cards[0].r === cards[1].r) {
      var r = point(cards[0]);
      if (r === 11 || r === 8 ||
          (r === 9 && d !== 7 && d <= 9) ||
          ((r === 7 || r === 3 || r === 2) && d <= 7) ||
          (r === 6 && d <= 6) ||
          (r === 4 && (d === 5 || d === 6))) return 'split';
    }
    if (v.soft) {
      if (t >= 19) return 'stand';
      if (t === 18) return d >= 3 && d <= 6 ? dbl('stand') : d <= 8 ? 'stand' : 'hit';
      var low = t === 17 ? 3 : t >= 15 ? 4 : t >= 13 ? 5 : 99;
      return d >= low && d <= 6 ? dbl('hit') : 'hit';
    }
    if (t >= 17) return 'stand';
    if (t >= 13) return d <= 6 ? 'stand' : 'hit';
    if (t === 12) return d >= 4 && d <= 6 ? 'stand' : 'hit';
    if (t === 11) return d <= 10 ? dbl('hit') : 'hit';
    if (t === 10) return d <= 9 ? dbl('hit') : 'hit';
    if (t === 9) return d >= 3 && d <= 6 ? dbl('hit') : 'hit';
    return 'hit';
  }

  /* ── 연습 모드 설명(교재 nori/blackjack 중급과 같은 내용) ── */
  // 딜러 앞장별 버스트 확률(%, 교재의 어림값). 11 = A
  var DEALER_BUST = { 2: 35, 3: 37, 4: 39, 5: 42, 6: 42, 7: 26, 8: 25, 9: 23, 10: 23, 11: 17 };
  var upName = function (up) { return up.r === 1 ? 'A' : String(point(up)); };

  // 숫자 · A 뒤에 읽는 소리에 맞는 조사: j(18, '으로') → '18 로', j(15, '은') → '15 는'
  function j(n, josa) {
    var d = n === 'A' ? 2 : Number(n) % 10, open = d === 2 || d === 4 || d === 5 || d === 9, rieul = d === 1 || d === 7 || d === 8;
    if (josa === '으로') return n + (open || rieul ? ' 로' : ' 으로');
    return n + ' ' + (open ? { '은': '는', '이': '가', '을': '를', '이면': '면', '이라': '라' }[josa] : josa);
  }

  // 지금 한 장 더 받으면 버스트할 가능성(%)
  function bustOdds(cards) {
    var v = value(cards);
    if (v.soft) return 0;
    var n = 0;
    for (var r = 1; r <= 13; r++) if (v.total + Math.min(r, 10) > 21) n++;
    return Math.round(n * 100 / 13);
  }

  // strategy() 가 고른 것(pick)의 까닭을 쉬운 말로
  function why(pick, cards, up) {
    var d = point(up), v = value(cards), t = v.total, u = upName(up);
    var weak = d <= 6, bust = '딜러가 21 을 넘을(버스트) 가능성은 약 ' + DEALER_BUST[d] + '%';
    var pair = cards.length === 2 && cards[0].r === cards[1].r ? point(cards[0]) : 0;
    if (pick === 'split') {
      if (pair === 11) return 'A 두 장은 늘 나눠요. A 하나씩은 21 을 만들기 아주 좋은 시작이에요.';
      if (pair === 8) return '8 두 장을 합친 16 은 가장 괴로운 합이에요. 나눠서 8 에서 새로 시작하는 편이 나아요(덜 져요).';
      return '딜러 앞장이 ' + u + ' 일 때는 ' + pair + ' 두 장을 합치기보다 두 손으로 나누는 편이 평균적으로 나아요. ' + bust + '예요.';
    }
    if (pick === 'double') {
      if (v.soft) return 'A 를 1 로 바꿀 수 있어서 한 장 받아도 버스트가 없어요. 게다가 딜러 앞장 ' + j(u, '은') + ' 약한 편이라(' + bust + ') 돈을 두 배로 걸 때예요.';
      return '합 ' + j(t, '은') + ' 다음 한 장으로 높은 합이 되기 좋아요(10 값 카드가 가장 많아요). 딜러 앞장 ' + u + ' 보다 내가 유리하니 두 배로 걸어요.';
    }
    if (pick === 'stand') {
      if (pair === 10) return '20 은 아주 좋은 손이라 나누지 않고 그대로 서요.';
      if (pair === 9 && d === 7) return '딜러는 17 이 되기 쉬워요. 내 18 이면 이길 만해서 서요.';
      if (t >= 19) return j(t, '은') + ' 이미 아주 높은 합이에요. 더 받으면 나빠지기만 해요.';
      if (v.soft) return '18 은 딜러 앞장 ' + j(u, '을') + ' 상대로 이길 만한 합이라 그대로 서요.';
      if (t >= 17) return t + ' 에서 더 받으면 버스트하기 쉬워요(약 ' + bustOdds(cards) + '%). 그대로 서요.';
      return '딜러 앞장 ' + j(u, '은') + ' 잘 터지는 카드예요(' + bust + '). 내가 먼저 버스트하지 않게 서서 딜러가 넘기를 기다려요.';
    }
    if (v.soft) return 'A 를 1 로 바꿀 수 있어서 한 장 받아도 절대 버스트가 아니에요. 지금 합으로는 약하니 더 받아요.';
    if (t <= 11) return '합 ' + j(t, '은') + ' 어떤 카드를 받아도 21 을 넘지 않아요. 안심하고 받아요.';
    if (weak) return '12 는 10 값 카드만 아니면 버스트가 아니에요. 딜러 앞장 ' + j(u, '은') + ' 4 · 5 · 6 만큼 잘 터지지 않아 받는 쪽이 조금 나아요.';
    if (t === 16 && d === 10) return '16 대 10 은 가장 괴로운 손이에요. 받든 서든 거의 비슷하고, 받는 쪽이 아주 조금 나아요.';
    return '딜러 앞장이 ' + j(u, '이면') + ' 딜러는 17 이상을 만들기 쉬워요(' + bust + '). 버스트가 겁나도(약 ' + bustOdds(cards) + '%) 받아야 이길 길이 생겨요.';
  }

  // 판이 끝난 뒤 왜 이기고 졌는지(손 하나)
  function reason(round, res, i) {
    var h = res.hands[i], d = value(round.dealer).total, t = h.total;
    if (h.result === 'blackjack') return '처음 두 장이 A 와 10 값 카드(블랙잭)라서 이겼어요. 블랙잭은 건 돈의 1.5배를 따요.';
    if (h.result === 'bust') return '내 합이 ' + j(t, '으로') + ' 21 을 넘었어요(버스트). 딜러 패와 상관없이 져요.';
    if (round.dealerNatural()) return h.result === 'push' ? '나도 딜러도 블랙잭이라 비겼어요.' : '딜러가 처음 두 장으로 블랙잭이었어요. 블랙잭은 다른 모든 합을 이겨요.';
    if (h.result === 'win') return d > 21 ? '딜러가 ' + j(d, '으로') + ' 21 을 넘어서 이겼어요.' : '내 ' + j(t, '이') + ' 딜러 ' + d + ' 보다 21 에 더 가까워서 이겼어요.';
    if (h.result === 'push') return '둘 다 ' + j(t, '이라') + ' 비겼어요. 건 돈은 그대로 돌려받아요.';
    return '딜러 ' + j(d, '이') + ' 내 ' + t + ' 보다 21 에 더 가까워서 졌어요.';
  }

  var BJ = { DECKS: DECKS, MIN: MIN, value: value, isNatural: isNatural, needShuffle: needShuffle, Round: Round, noteOf: noteOf, strategy: strategy, WORD: WORD, bustOdds: bustOdds, why: why, reason: reason, josa: j };
  if (typeof module !== 'undefined' && module.exports) module.exports = BJ;
  if (typeof window === 'undefined') return;
  window.Blackjack = BJ;

  /* ════ 화면 ════ */
  var $ = function (id) { return document.getElementById(id); };
  var C = window.Cards, N = window.NoriTable;
  var T = N.mount({ game: 'blackjack' });
  var HINT_KEY = 'bj.nori.bjHint';   // 화면 설정(지갑 아님)
  var NAME = { hit: '히트', stand: '스탠드', double: '더블', split: '스플릿' };
  var reduced = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var wait = function (ms) { return new Promise(function (ok) { setTimeout(ok, reduced ? Math.min(ms, 120) : ms); }); };

  var shoe = [], round = null, id = null, busy = false, lastBet = 0;
  // 연습: 지갑을 부르지 않는다(bet · raise · settle 없음). 100냥을 건 셈 친다
  var practice = false, PRACTICE_BET = MIN, lastMove = '', OFFER_KEY = 'bj.nori.bjOffered';
  var handEls = [], dealerBox = $('dealerCards');

  function shuffleShoe() { shoe = C.shuffle(C.deck(DECKS)); drawShoe(); }
  function draw() {
    if (!shoe.length) shuffleShoe();
    var c = shoe.pop();
    drawShoe();
    return c;
  }
  function drawShoe() { $('shoe').textContent = shoe.length ? '남은 패 ' + shoe.length + '장' : DECKS + '벌'; }
  function say(text) { $('say').textContent = text; }
  function snd(name, o) { if (window.Sfx) window.Sfx.play(name, o); }

  /* ── 패 놓기 ── */
  function put(box, card, o) { var el = C.deal(box, card, o); snd('card-deal', { land: .24 }); fit(box); return el; }
  // 장수가 늘면 더 겹쳐서 칸 안에 넣는다(offsetWidth 는 입체 보기의 기울임과 상관없음)
  function fit(box) {
    var cards = box.children, n = cards.length;
    if (!n) return;
    var w = cards[0].offsetWidth, room = box.clientWidth;
    var gap = n > 1 ? Math.min(-w * .42, (room - w * n) / (n - 1)) : 0;
    for (var i = 1; i < n; i++) cards[i].style.marginLeft = Math.max(gap, -w * .78) + 'px';
    cards[0].style.marginLeft = '0';
  }
  function fitAll() { fit(dealerBox); handEls.forEach(function (h) { fit(h.cards); }); }
  window.addEventListener('resize', fitAll);
  if (window.ResizeObserver) new ResizeObserver(fitAll).observe($('table'));

  function addHand() {
    var box = document.createElement('div');
    box.className = 'bj-hand';
    box.innerHTML = '<div class="bj-cards"></div><div class="bj-tag nori-upright"><span class="bj-who"></span><b class="bj-total"></b><span class="bj-money"></span></div>';
    $('hands').appendChild(box);
    var h = { box: box, cards: box.querySelector('.bj-cards'), who: box.querySelector('.bj-who'), total: box.querySelector('.bj-total'), money: box.querySelector('.bj-money') };
    handEls.push(h);
    return h;
  }
  function clearTable() {
    dealerBox.textContent = '';
    $('dealerTotal').textContent = '';
    $('hands').textContent = '';
    handEls = [];
  }
  function totalText(cards, natural) {
    if (!cards.length) return '';
    var v = value(cards);
    if (natural) return '블랙잭';
    if (v.total > 21) return v.total + ' 버스트';
    return (v.soft && v.total < 21 && cards.length > 1 ? '소프트 ' : '') + v.total;
  }
  // shown: 딜러 뒷장을 열었는가
  function drawTotals(shown) {
    if (!round) return;
    $('dealerTotal').textContent = shown ? totalText(round.dealer, round.dealerNatural()) : totalText([round.up()]);
    round.hands.forEach(function (h, i) {
      var e = handEls[i];
      if (!e) return;
      var many = round.hands.length > 1;
      e.who.textContent = many ? (i + 1) + '번 손' : '나';
      e.total.textContent = totalText(h.cards, round.natural(i));
      e.money.textContent = N.fmt(h.bet) + (h.doubled ? ' 더블' : '');
      e.box.classList.toggle('on', many && round.phase === 'player' && i === round.active);
    });
  }

  /* ── 단추 · 힌트 ── */
  function canAct() {
    var a = round && !busy ? round.actions() : { hit: false, stand: false, double: false, split: false };
    if (round && !practice) {
      var money = window.BJWallet.balance();
      if (money < round.hand().bet) a.double = false;
      if (money < round.bet) a.split = false;
    }
    return a;
  }
  function drawButtons() {
    var a = canAct(), playing = !!round && round.phase !== 'done';
    $('acts').hidden = !playing || round.phase === 'insurance';
    $('insure').hidden = !playing || round.phase !== 'insurance' || busy;
    Object.keys(NAME).forEach(function (k) { var b = $('b-' + k); b.disabled = !a[k]; b.classList.remove('advised'); });
    if (!$('insure').hidden) {
      var price = round.insurancePrice();
      $('insureText').textContent = '딜러 앞장이 A 입니다. 인슈어런스(보험) ' + N.fmt(price) + '을 들까요? 딜러가 블랙잭이면 2:1 로 받습니다.';
      $('b-ins').disabled = !practice && window.BJWallet.balance() < price;
    }
    var hint = $('hint'), text = '';
    if (practice) {
      if (playing && !busy) coach(a);
      hint.hidden = true;
      return;
    }
    if ($('hintOn').checked && playing && !busy) {
      if (round.phase === 'insurance') text = '기본 전략: 인슈어런스는 들지 않습니다.';
      else if (a.hit) {
        var k = strategy(round.hand().cards, round.up(), a);
        $('b-' + k).classList.add('advised');
        text = '기본 전략: ' + NAME[k];
      }
    }
    hint.textContent = text;
    hint.hidden = !$('hintOn').checked;
  }

  /* ── 연습 설명 ── */
  function para(box, cls, text) {
    var p = document.createElement(cls === 'li' ? 'li' : 'p');
    if (cls !== 'li') p.className = cls;
    p.textContent = text;
    box.appendChild(p);
    return p;
  }
  function coachText(lines) {
    var box = $('coach');
    box.textContent = '';
    lines.forEach(function (x) { para(box, x[0], x[1]); });
    box.hidden = !lines.length;
    return box;
  }
  // 지금 상황 · 고를 수 있는 것 · 좋은 선택과 까닭
  function coach(a) {
    var up = round.up(), u = upName(up), lines = [];
    if (lastMove) lines.push(['bj-last', lastMove]);
    if (round.phase === 'insurance') {
      var price = round.insurancePrice();
      lines.push(['bj-now', '딜러의 앞장이 A 예요. 엎어 둔 뒷장이 10 값 카드(10 · J · Q · K)면 딜러는 블랙잭이에요. 그래서 「인슈어런스(보험)」를 들지 물어봐요.']);
      var box = coachText(lines), ul = box.appendChild(document.createElement('ul'));
      para(ul, 'li', '인슈어런스 들기: ' + N.fmt(price) + '을 따로 걸어요. 딜러가 블랙잭이면 ' + N.fmt(price * 3) + '을 받고, 아니면 이 돈을 잃어요.');
      para(ul, 'li', '안 들기: 보험 없이 그대로 해요.');
      para(box, 'bj-best', '좋은 선택: 안 들기');
      para(box, 'bj-why', '뒷장이 10 값일 가능성은 약 31% 예요. 본전이 되려면 33% 는 되어야 해서, 보험은 오래 하면 손해예요.');
      $('b-noins').classList.add('advised');
      return;
    }
    if (!a.hit) return;
    var h = round.hand(), cards = h.cards, v = value(cards);
    lines.push(['bj-now', (round.hands.length > 1 ? (round.active + 1) + '번 손: ' : '') + '내 카드 합은 ' + (v.soft && v.total < 21 ? '소프트 ' : '') + v.total + ', 딜러 앞장은 ' + u + ' 예요. 21 을 넘지 않으면서 딜러보다 크면 이겨요.' +
      (v.soft && v.total < 21 ? ' 「소프트」는 A 를 11 로 세고 있다는 뜻이고, 넘칠 것 같으면 1 로 바뀌어요.' : '')]);
    var box2 = coachText(lines), list = box2.appendChild(document.createElement('ul'));
    var odds = bustOdds(cards);
    para(list, 'li', '히트: 카드를 한 장 더 받아요. ' + (odds ? '21 을 넘어 바로 질 가능성은 약 ' + odds + '% 예요.' : '이번 한 장은 무엇이 와도 21 을 넘지 않아요.'));
    para(list, 'li', '스탠드: 그만 받고 지금 합 ' + j(v.total, '으로') + ' 딜러와 겨뤄요.');
    if (a.double) para(list, 'li', '더블: 건 돈을 두 배(' + N.fmt(h.bet * 2) + ')로 하고 딱 한 장만 더 받아요.');
    if (a.split) para(list, 'li', '스플릿: 같은 두 장을 두 손으로 나눠요. 둘째 손에 ' + N.fmt(round.bet) + '을 더 걸어요.');
    var k = strategy(cards, up, a);
    $('b-' + k).classList.add('advised');
    para(box2, 'bj-best', '좋은 선택: ' + NAME[k]);
    para(box2, 'bj-why', why(k, cards, up) + ' (오래 했을 때 평균적으로 좋다는 뜻이고, 이번 판에 꼭 이긴다는 뜻은 아니에요.)');
  }
  // 고른 수를 다음 설명 머리에 남긴다
  function remember(kind) {
    if (!practice) return;
    if (kind === 'insurance' || kind === 'noinsurance') {
      lastMove = kind === 'insurance' ? '방금: 인슈어런스를 들었어요(권한 것은 안 들기).' : '방금: 인슈어런스를 안 들었어요. 좋은 선택이에요.';
      return;
    }
    var best = strategy(round.hand().cards, round.up(), canAct());
    lastMove = '방금: 「' + NAME[kind] + '」' + (best === kind ? ' — 좋은 선택이었어요.' : ' — 권한 것은 「' + NAME[best] + '」였어요.');
  }

  /* ── 연습 켜고 끄기 ── */
  function drawModes() {
    $('pracBanner').hidden = !practice;
    $('prac').hidden = !practice || !!round || busy;
    $('b-practice').hidden = practice || !!round || busy;
    $('hintLabel').hidden = practice;
    if (round || busy) $('offer').hidden = true;
  }
  function enterPractice() {
    if (round || busy) return;
    practice = true;
    $('offer').hidden = true;
    $('again').hidden = true;
    T.closeResult();
    bar.close();
    practiceRound();
  }
  function practiceRound() {
    if (round || busy) return;
    lastMove = '';
    coachText([]);
    start(null, PRACTICE_BET);
  }
  function leavePractice() {
    if (round || busy) return;
    practice = false;
    coachText([]);
    nextRound();
    drawModes();
    drawButtons();
  }
  function finishPractice(res) {
    var net = res.net, money = '실제였다면: 모두 ' + N.fmt(res.staked) + '을 걸고 ' + N.fmt(res.payout) + '을 돌려받아 ' + (net ? N.signed(net) : '본전') + '이에요.';
    var lines = res.hands.map(function (h, i) { return (res.hands.length > 1 ? (i + 1) + '번 손: ' : '') + reason(round, res, i); });
    if (res.insurance.bet) lines.push('인슈어런스는 ' + (res.insurance.payout ? '딜러가 블랙잭이라 ' + N.fmt(res.insurance.payout) + '을 받았어요.' : '딜러가 블랙잭이 아니라 ' + N.fmt(res.insurance.bet) + '을 잃었어요.'));
    var result = net > 0 ? 'win' : net < 0 ? 'lose' : 'push';
    say(result === 'win' ? '연습 판 — 이겼어요.' : result === 'lose' ? '연습 판 — 졌어요.' : '연습 판 — 본전이에요.');
    coachText((lastMove ? [['bj-last', lastMove]] : []).concat(lines.map(function (x) { return ['bj-why', x]; }), [['bj-best', money]]));
    round = null;
    busy = false;
    drawButtons();
    drawModes();
    var box = T.result({ net: net, result: result }, {
      title: { win: '연습: 이겼어요', lose: '연습: 졌어요', push: '연습: 비겼어요' }[result],
      detail: lines.concat(money).join('\n'), button: '연습 한 판 더', onNext: practiceRound
    });
    box.querySelector('.nt-net').textContent = '냥은 그대로';
    var real = document.createElement('button');
    real.type = 'button';
    real.className = 'nbtn';
    real.textContent = '냥 걸고 하기';
    real.addEventListener('click', leavePractice);
    box.querySelector('.nori-actions').appendChild(real);
  }

  /* ── 진행 ── */
  async function start(betId, amount) {
    id = betId;
    if (!practice) lastBet = amount;
    busy = true;
    $('again').hidden = true;
    drawModes();
    T.closeResult();
    bar.close();
    clearTable();
    snd('coin-stack');
    if (!shoe.length || needShuffle(shoe.length)) {
      snd('card-shuffle', { delay: .15 });
      say(shoe.length ? '패가 4분의 1 남아 다시 섞습니다.' : '새 패 6벌을 섞습니다.');
      shuffleShoe();
      await wait(600);
    }
    say('패를 나눕니다.');
    round = new Round(amount, draw);
    drawButtons();
    drawModes();
    var me = addHand();
    me.money.textContent = N.fmt(amount);
    put(me.cards, round.hands[0].cards[0]);
    await wait(260);
    put(dealerBox, round.dealer[0]);
    await wait(260);
    put(me.cards, round.hands[0].cards[1]);
    await wait(260);
    put(dealerBox, round.dealer[1], { down: true });
    await wait(340);
    // 화면에 보이는 합계만 먼저(결과는 끝에서)
    drawTotals(false);
    await advance();
  }

  // 지금 상태에서 사람 차례가 올 때까지, 또는 판 끝까지
  async function advance() {
    while (round.needsCard()) {
      busy = true;
      drawButtons();
      drawTotals(false);
      await wait(300);
      put(handEls[round.active].cards, round.fill());
      await wait(300);
    }
    if (round.phase === 'insurance') { busy = false; drawTotals(false); drawButtons(); say('인슈어런스를 정하세요.'); return; }
    if (round.phase === 'player') {
      busy = false;
      drawTotals(false);
      drawButtons();
      say(round.hands.length > 1 ? (round.active + 1) + '번 손 차례입니다.' : '어떻게 할까요?');
      return;
    }
    busy = true;
    drawButtons();
    var dealerPlays = round.phase === 'dealer';
    drawTotals(false);
    await wait(350);
    C.flip(dealerBox.children[1], true);
    snd('card-flip', { land: .3 });
    if (dealerPlays) say('딜러 차례입니다.');
    await wait(450);
    $('dealerTotal').textContent = totalText(round.dealer.slice(0, 2), round.dealerNatural());
    while (round.phase === 'dealer') {
      var c = round.dealerStep();
      if (!c) break;
      await wait(350);
      put(dealerBox, c);
      await wait(250);
      $('dealerTotal').textContent = totalText(round.dealer);
    }
    finish();
  }

  function finish() {
    var res = round.result();
    drawTotals(true);
    res.hands.forEach(function (h, i) {
      var e = handEls[i];
      e.box.classList.remove('on');
      e.box.classList.add('r-' + (h.payout > h.bet ? 'win' : h.payout === h.bet ? 'push' : 'lose'));
      e.money.textContent = WORD[h.result] + (h.payout ? ' +' + N.fmt(h.payout) : '');
    });
    snd(res.payout ? (res.net > 0 ? 'coin-sweep' : 'coin-place') : 'coin-sweep', { delay: .25, volume: res.net < 0 ? .6 : 1 });
    window.dispatchEvent(new CustomEvent('bj:feat', { detail: { game: 'blackjack', feat: 'end', practice: practice, results: res.hands.map(function (h) { return h.result; }), doubledWin: res.hands.some(function (h) { return h.doubled && h.result === 'win'; }), five: res.hands.some(function (h, i) { return h.result === 'win' && round.hands[i].cards.length >= 5; }) } })); // 재밋거리(nori_quest.js)
    if (practice) return finishPractice(res);
    var row = T.settle(id, { payout: res.payout, note: noteOf(res) });
    var dealer = '딜러 ' + totalText(round.dealer, round.dealerNatural());
    var lines = res.hands.map(function (h, i) {
      return (res.hands.length > 1 ? (i + 1) + '번 손 ' : '나 ') + totalText(round.hands[i].cards, round.natural(i)) + ' : ' + dealer + ' — ' + (h.doubled ? '더블 ' : '') + WORD[h.result];
    });
    if (res.insurance.bet) lines.push('인슈어런스 ' + N.fmt(res.insurance.bet) + (res.insurance.payout ? ' 성공, ' + N.fmt(res.insurance.payout) + ' 받음' : ' 실패'));
    say(row.result === 'win' ? '이겼습니다.' : row.result === 'lose' ? '졌습니다.' : '본전입니다.');
    round = null;
    id = null;
    busy = false;
    drawButtons();
    drawModes();
    $('again').hidden = false;
    drawAgain();
    var box = T.result(row, { detail: lines.join('\n'), onNext: nextRound });
    var same = document.createElement('button');
    same.type = 'button';
    same.className = 'nbtn';
    same.textContent = '같은 돈으로 다시';
    same.disabled = window.BJWallet.balance() < lastBet;
    same.addEventListener('click', again);
    box.querySelector('.nori-actions').appendChild(same);
  }

  function nextRound() {
    $('again').hidden = true;
    clearTable();
    say('돈을 걸어 주세요.');
    coachText([]);
    bar.open();
  }
  function again() {
    if (round || busy || !lastBet) return;
    var betId = T.bet(lastBet);
    if (betId) start(betId, lastBet);
    else nextRound();
  }
  function drawAgain() {
    var b = $('b-again');
    b.textContent = '같은 돈으로 다시 ' + N.fmt(lastBet);
    b.disabled = window.BJWallet.balance() < lastBet;
  }
  window.addEventListener('bj:wallet', function () { if (!$('again').hidden) drawAgain(); });

  // 판 중 행동. 돈이 더 드는 것은 지갑에서 먼저 뺀다
  async function act(kind) {
    if (busy || !round || !canAct()[kind]) return;
    var i = round.active;
    if (!practice && kind === 'double' && !T.raise(id, round.hand().bet)) return;
    if (!practice && kind === 'split' && !T.raise(id, round.bet)) return;
    remember(kind);
    if (kind === 'double' || kind === 'split') snd('coin-place');
    busy = true;
    drawButtons();
    if (kind === 'stand') round.stand();
    else if (kind === 'hit') put(handEls[i].cards, round.hit());
    else if (kind === 'double') put(handEls[i].cards, round.double());
    else {
      round.split();
      var first = handEls[0], second = addHand();
      second.cards.appendChild(first.cards.lastElementChild);
      fitAll();
      drawTotals(false);
      await wait(250);
      put(first.cards, round.hands[0].cards[1]);
      if (round.hands[1].cards.length > 1) { await wait(300); put(second.cards, round.hands[1].cards[1]); }
    }
    drawTotals(false);
    await wait(380);
    await advance();
  }
  async function insure(take) {
    if (busy || !round || round.phase !== 'insurance') return;
    if (!practice && take && !T.raise(id, round.insurancePrice())) return;
    if (take) snd('coin-place');
    remember(take ? 'insurance' : 'noinsurance');
    $('b-noins').classList.remove('advised');
    busy = true;
    round.insure(take);
    drawButtons();
    if (!round.dealerNatural()) {
      say('딜러는 블랙잭이 아닙니다.' + (take ? ' 인슈어런스는 잃습니다.' : ''));
      await wait(900);
    }
    await advance();
  }

  Object.keys(NAME).forEach(function (k) { $('b-' + k).addEventListener('click', function () { act(k); }); });
  $('b-ins').addEventListener('click', function () { insure(true); });
  $('b-noins').addEventListener('click', function () { insure(false); });
  $('b-again').addEventListener('click', again);
  $('b-change').addEventListener('click', nextRound);
  try { $('hintOn').checked = localStorage.getItem(HINT_KEY) === '1'; } catch (e) {}
  $('hintOn').addEventListener('change', function () {
    try { localStorage.setItem(HINT_KEY, $('hintOn').checked ? '1' : '0'); } catch (e) {}
    drawButtons();
  });

  var bar = T.betBar($('bet'), {
    min: MIN,
    onBet: function (amount) {
      var betId = T.bet(amount);
      if (!betId) return false;
      start(betId, amount);
    }
  });
  lastBet = 0;
  $('b-practice').addEventListener('click', enterPractice);
  $('b-offer').addEventListener('click', enterPractice);
  $('b-nooffer').addEventListener('click', function () { $('offer').hidden = true; });
  $('b-more').addEventListener('click', function () { T.closeResult(); practiceRound(); });
  $('b-real').addEventListener('click', leavePractice);
  // 판 기록이 없는 사람에게 연습을 한 번 권함
  try {
    if (!window.BJWallet.stats('blackjack').rounds && !localStorage.getItem(OFFER_KEY)) {
      $('offer').hidden = false;
      localStorage.setItem(OFFER_KEY, '1');
    }
  } catch (e) {}
  // 냥이 걸린 판 중에 교재로 나가면 띠의 링크처럼 한 번 묻는다
  $('rules').addEventListener('click', function (e) {
    var link = e.target.closest('a[href]');
    if (link && T.playing() && !window.confirm('판이 끝나지 않았습니다. 나갔다가 다시 오면 건 돈을 잃은 것으로 칩니다. 나갈까요?')) e.preventDefault();
  });
  if (C.credit) para($('rules'), 'bj-credit', C.credit);
  drawShoe();
  drawModes();
  drawButtons();
  $('bet').addEventListener('click', function (e) { if (e.target.closest('.nt-coin')) snd('coin-place'); }); // 엽전 얹는 소리
  if (window.Sfx) document.querySelector('.bj-help').appendChild(window.Sfx.control()); // 효과음 음량
})();

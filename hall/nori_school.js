/* 셈 교실(nori_school.html) — 놀이판의 규칙 · 셈 · 확률을 익히는 배움 코너. 돈 · 지갑(wallet.js)은 건드리지 않는다.
 *   문제 = nori_school_data.js(nori/tools/make_school.js 가 놀이의 판정 코드로 만듦, 검산 check_school.js)
 *   실험 = 아래 「Lab」(화면 없는 계산, node 시험은 nori/tools/sim_school.js) — 블랙잭 · 바카라 규칙은 놀이 파일을 글로 읽어 규칙 부분만 꺼내 쓴다.
 *   기록 bj.nori.school.v1 = { p: { 문제id: [첫 시도 맞음, 오답 서랍, 맞힌 적] }, at: { 묶음: 자리 }, daily: { day, ids, done: {id: 1} } }
 *   주소: #home · #set=<놀이>-<1|2|3> · #daily · #wrong · #lab · #lab=prob|long|double|hand|go · #pan
 *         <놀이> = hwatu · gostop · seotda · blackjack · baccarat · poker                                     */
(function () {
  'use strict';

  /* ════════ Lab — 화면 없는 계산 ════════ */
  function shuffleInPlace(a, rnd) {
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(rnd() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  function freshShoe(decks, rnd) {
    var a = [];
    for (var d = 0; d < decks; d++) ['S', 'H', 'D', 'C'].forEach(function (s) { for (var r = 1; r <= 13; r++) a.push({ r: r, s: s }); });
    return shuffleInPlace(a, rnd);
  }
  // 블랙잭 한 판씩: play(bet) → 손익(냥). mode 'basic'(놀이의 기본 전략) · 'scared'(12 넘으면 안 받음) · 'greedy'(17 될 때까지 받음)
  function bjPlayer(BJ, mode, rnd) {
    rnd = rnd || Math.random;
    var shoe = freshShoe(6, rnd);
    var draw = function () { return shoe.pop(); };
    return function (bet) {
      if (BJ.needShuffle(shoe.length)) shoe = freshShoe(6, rnd);
      var r = new BJ.Round(bet, draw);
      if (r.phase === 'insurance') r.insure(false);
      while (r.phase === 'player') {
        if (r.needsCard()) { r.fill(); continue; }
        var h = r.hand(), t = BJ.value(h.cards).total;
        var move = mode === 'basic' ? BJ.strategy(h.cards, r.up(), r.actions()) : mode === 'greedy' ? (t >= 17 ? 'stand' : 'hit') : (t >= 12 ? 'stand' : 'hit');
        r[move]();
      }
      while (r.phase === 'dealer') r.dealerStep();
      return r.result().net;
    };
  }
  function bcPlayer(BC, spot, rnd) {
    rnd = rnd || Math.random;
    var shoe = freshShoe(8, rnd);
    var next = function () { return shoe.pop(); };
    return function (bet) {
      if (shoe.length < 20) shoe = freshShoe(8, rnd);
      return BC.payOne(spot, bet, BC.play(next)) - bet;
    };
  }
  // 길게 하면 평균 몇 %를 잃는가(건 돈에 대한 비율). 블랙잭은 nori/tools/sim_school.js 로 잰 어림값.
  var EDGE = {
    bj: { basic: 0.005, scared: 0.080, greedy: 0.057 },
    bc: { banker: 0.0106, player: 0.0124, tie: 0.1436 }
  };
  // 잃으면 두 배: 한 사람. 돈이 모자라면 가진 만큼만 걸고, 처음 거는 돈도 없으면 끝. o: start · base · limit(0=없음) · rounds · double · win(rnd→1|0|-1)
  function bettor(o) {
    var money = o.start, bet = o.base, path = [money], streak = 0, worst = 0, maxBet = 0, bust = false;
    for (var n = 0; n < o.rounds; n++) {
      if (money < o.base) { bust = true; break; }
      var b = Math.min(bet, money, o.limit || Infinity), res = o.win();
      maxBet = Math.max(maxBet, b);
      money += res * b;
      if (res < 0) { if (o.double) bet = b * 2; streak++; worst = Math.max(worst, streak); }
      else if (res > 0) { bet = o.base; streak = 0; }
      path.push(money);
    }
    if (money < o.base) bust = true;
    return { money: money, path: path, worst: worst, maxBet: maxBet, bust: bust };
  }
  // 섯다: 내 두 장이 상대 foes 명을 이길 · 다시 칠 · 질 확률. 한 명이면 전부 세고, 여럿이면 iters 번 돌려 본다.
  function seotdaOdds(S, mine, foes, iters, rnd) {
    rnd = rnd || Math.random;
    var rest = S.DECK.filter(function (c) { return mine.indexOf(c) < 0; });
    var me = S.evaluate(mine[0], mine[1]), out = { win: 0, tie: 0, replay: 0, lose: 0, n: 0 };
    var count = function (others) {
      var r = S.showdown([me].concat(others));
      if (r.replay) out.replay++; else if (r.winners.indexOf(0) < 0) out.lose++; else if (r.winners.length > 1) out.tie++; else out.win++;
      out.n++;
    };
    if (foes === 1) {
      for (var i = 0; i < rest.length; i++) for (var j = i + 1; j < rest.length; j++) count([S.evaluate(rest[i], rest[j])]);
    } else {
      for (var t = 0; t < iters; t++) {
        for (var k = 0; k < foes * 2; k++) { var m = k + Math.floor(rnd() * (rest.length - k)), x = rest[k]; rest[k] = rest[m]; rest[m] = x; }
        var others = [];
        for (var f = 0; f < foes; f++) others.push(S.evaluate(rest[f * 2], rest[f * 2 + 1]));
        count(others);
      }
    }
    return out;
  }
  // 고를 부르면? 컴퓨터끼리 한 판 — 처음 「고/스톱」 자리에서 꼭 고를 시키고 끝을 본다. 그 자리가 없던 판은 null.
  function goTrial(G, AI, H, mode, seat, rnd) {
    rnd = rnd || Math.random;
    var s = G.newGame({ mode: mode, dealer: seat % G.CFG[mode].n, deck: shuffleInPlace(H.createDeck(), rnd) });
    var who = -1, rec = null, guard = 0;
    while (s.phase !== 'over' && guard++ < 500) {
      if (s.phase === 'draw' || s.phase === 'resolve') { G.step(s); continue; }
      var a = AI.choose(s, AI.PROFILES[(s.turn + seat) % 3]);
      if (s.phase === 'gostop') {
        if (who < 0) {
          who = s.turn;
          var pl = s.players[who];
          rec = { left: pl.hand.length + pl.flips, stopPoints: G.settle(s, who).delta[who] };
          a = { type: 'go' };
        } else if (s.turn === who) a = { type: 'stop' };
      }
      G.apply(s, a);
    }
    if (!rec) return null;
    var r = s.result;
    rec.end = r.nagari ? 'nagari' : r.winner === who ? 'more' : 'other';
    rec.goPoints = r.delta[who];
    return rec;
  }

  var Lab = { bjPlayer: bjPlayer, bcPlayer: bcPlayer, EDGE: EDGE, bettor: bettor, seotdaOdds: seotdaOdds, goTrial: goTrial };
  if (typeof module !== 'undefined' && module.exports) module.exports = Lab;
  if (typeof document === 'undefined') return;

  /* ════════ 화면 공용 ════════ */
  var D = window.NORI_SCHOOL, H = window.Hwatu, C = window.Cards;
  var root = document.getElementById('ns');
  var KEY = 'bj.nori.school.v1';
  var GAMES = [
    ['hwatu', '화투 첫걸음', '몇 월 · 무슨 종류 · 짝 맞추기', 'hwatu-basics', null],
    ['gostop', '고스톱 · 맞고', '점수 · 박 · 무엇을 낼까 · 고 · 스톱', 'gostop', 'gostop.html'],
    ['seotda', '섯다', '족보 이름 · 누가 이기나 · 특수패', 'seotda', 'seotda.html'],
    ['blackjack', '블랙잭', '합 세기 · 무엇을 할까(기본 전략)', 'blackjack', 'blackjack.html'],
    ['baccarat', '바카라', '끗 세기 · 셋째 카드 · 배당', 'baccarat', 'baccarat.html'],
    ['poker', '포커', '족보 · 키커 · 아웃 · 팟 오즈', 'poker', 'poker.html']
  ];
  var LV = ['', '입문', '초급', '중급'];
  var GAME = {};
  GAMES.forEach(function (g) { GAME[g[0]] = { id: g[0], name: g[1], note: g[2], book: g[3], play: g[4] }; });
  var BYID = {};
  D.problems.forEach(function (p) { BYID[p.id] = p; });

  function h(tag, attrs, kids) {
    var e = document.createElement(tag), k;
    for (k in attrs || {}) {
      if (attrs[k] == null || attrs[k] === false) continue;
      if (k === 'on') e.addEventListener('click', attrs[k]);
      else if (k === 'html') e.innerHTML = attrs[k];
      else e.setAttribute(k, attrs[k] === true ? '' : attrs[k]);
    }
    [].concat(kids == null ? [] : kids).forEach(function (c) { if (c != null && c !== false) e.append(c); });
    return e;
  }
  var btn = function (text, on, attrs) { return h('button', Object.assign({ type: 'button', class: 'nbtn', on: on }, attrs || {}), text); };
  var box = function (title, kids) { return h('section', { class: 'ns-box' }, [title ? h('h2', {}, title) : null].concat(kids)); };
  var soft = function (t) { return h('p', { class: 'ns-soft' }, t); };
  var link = function (href, text, cls) { return h('a', { href: href, class: cls == null ? 'nbtn' : cls || null }, text); };
  var fmt = function (n) { return Math.round(n).toLocaleString('en-US'); };
  var signed = function (n) { return (n > 0 ? '+' : n < 0 ? '−' : '') + fmt(Math.abs(n)) + '냥'; };
  var pct = function (x, d) { return (x * 100).toFixed(d == null ? 1 : d) + '%'; };
  var stat = function (label, value, cls) { return h('div', {}, [h('small', {}, label), h('b', { class: cls || null }, value)]); };
  function table(head, rows) {
    return h('div', { class: 'ns-scroll' }, h('table', { class: 'ns-tbl' }, [
      h('thead', {}, h('tr', {}, head.map(function (t) { return h('th', {}, t); }))),
      h('tbody', {}, rows.map(function (r) { return h('tr', {}, r.map(function (t) { return h('td', {}, String(t)); })); }))]));
  }
  // 고르기 단추 묶음. list: [[값, 글]]
  function choose(label, list, value, on) {
    var row = h('div', { class: 'ns-row', role: 'group', 'aria-label': label }, h('span', { class: 'ns-soft' }, label));
    list.forEach(function (x) {
      var b = btn(x[1], function () {
        row.querySelectorAll('button').forEach(function (y) { y.setAttribute('aria-pressed', 'false'); });
        b.setAttribute('aria-pressed', 'true'); on(x[0]);
      }, { 'aria-pressed': String(x[0] === value) });
      row.append(b);
    });
    return row;
  }

  /* ── 기록 ── */
  function load() {
    var r = null;
    try { r = JSON.parse(localStorage.getItem(KEY)); } catch (e) {}
    if (!r || typeof r !== 'object') r = {};
    r.p = r.p || {}; r.at = r.at || {};
    return r;
  }
  var rec = load();
  function save() { try { localStorage.setItem(KEY, JSON.stringify(rec)); } catch (e) {} }
  function mark(id, ok) {
    var v = rec.p[id];
    if (!v) v = rec.p[id] = [ok ? 1 : 0, 0, 0];
    v[1] = ok ? 0 : 1;
    if (ok) v[2] = 1;
    save();
  }
  var wrongIds = function () { return Object.keys(rec.p).filter(function (id) { return BYID[id] && rec.p[id][1]; }); };
  var setOf = function (g, lv) { return D.problems.filter(function (p) { return p.g === g && p.lv === lv; }); };
  var ymd = function () { var d = new Date(), p = function (n) { return String(n).padStart(2, '0'); }; return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()); };
  function seeded(text) {
    var s = 7;
    for (var i = 0; i < text.length; i++) s = (s * 31 + text.charCodeAt(i)) % 2147483647;
    return function () { return (s = (s * 48271) % 2147483647 || 1) / 2147483647; };
  }
  // 오늘의 다섯: 날마다 놀이 다섯 가지에서 하나씩, 아직 안 맞힌 쉬운 단계부터
  function daily() {
    var day = ymd();
    if (rec.daily && rec.daily.day === day && rec.daily.ids.every(function (id) { return BYID[id]; })) return rec.daily;
    var rnd = seeded(day);
    var ids = shuffleInPlace(GAMES.map(function (g) { return g[0]; }), rnd).slice(0, 5).map(function (g) {
      var pool = [];
      for (var lv = 1; lv <= 3 && !pool.length; lv++) pool = setOf(g, lv).filter(function (p) { return !(rec.p[p.id] && rec.p[p.id][2]); });
      if (!pool.length) pool = D.problems.filter(function (p) { return p.g === g; });
      return pool[Math.floor(rnd() * pool.length)].id;
    });
    rec.daily = { day: day, ids: ids, done: {} };
    save();
    return rec.daily;
  }

  /* ── 문제 방 첫 화면 ── */
  function home() {
    var d = daily(), done = d.ids.filter(function (id) { return d.done[id]; }).length, w = wrongIds().length;
    var keys = Object.keys(rec.p).filter(function (id) { return BYID[id]; });
    var first = keys.filter(function (id) { return rec.p[id][0]; }).length;
    root.append(box('오늘', [
      h('div', { class: 'ns-row' }, [
        link('#daily', '오늘의 다섯 문제 ' + done + ' / 5', 'nbtn main'),
        link('#wrong', '오답 서랍 ' + w + '문제')
      ]),
      soft(keys.length ? '지금까지 ' + keys.length + '문제를 풀었고, 처음에 바로 맞힌 비율은 ' + Math.round(first * 100 / keys.length) + '% 예요.' :
        '문제를 풀면 여기에 기록이 쌓여요. 기록은 이 기기에만 남아요.')
    ]));
    root.append(box('족보 · 셈 문제', [
      soft('놀이를 고르고 입문부터 풀어 보세요. 틀려도 괜찮아요 — 풀이를 읽고 오답 서랍에서 다시 만나요.'),
      h('div', { class: 'ns-games' }, GAMES.map(function (g) {
        var all = D.problems.filter(function (p) { return p.g === g[0]; });
        var tried = all.filter(function (p) { return rec.p[p.id]; });
        var acc = tried.length ? ' · 첫 정답률 ' + Math.round(tried.filter(function (p) { return rec.p[p.id][0]; }).length * 100 / tried.length) + '%' : '';
        return h('div', { class: 'ns-game' }, [h('b', {}, g[1]), h('small', {}, g[2] + acc)].concat([1, 2, 3].map(function (lv) {
          var set = setOf(g[0], lv), n = set.filter(function (p) { return rec.p[p.id] && rec.p[p.id][2]; }).length;
          return h('a', { class: 'nbtn ns-lv', href: '#set=' + g[0] + '-' + lv, 'aria-label': g[1] + ' ' + LV[lv] + ' ' + set.length + '문제 가운데 ' + n + '문제 맞힘' },
            [h('span', {}, LV[lv]), h('span', { class: 'ns-bar', 'aria-hidden': 'true' }, h('i', { style: 'width:' + (n * 100 / set.length) + '%' })), h('span', {}, n + '/' + set.length)]);
        })).concat([h('div', { class: 'ns-row' }, [link('book.html?f=nori/' + g[3] + '/README.md', '교재'), g[4] ? link(g[4], '놀이하러') : null])]));
      }))
    ]));
  }

  /* ── 문제 풀기 ── */
  function cardBox(item, opts) {
    var list = item.h || item.c || [], wrap = h('div', { class: 'ns-cards' + (list.length > 9 ? ' many' : list.length === 1 && !opts ? ' big' : '') });
    if (item.h) item.h.forEach(function (id) { wrap.append(H.el(H.byId(id), { mark: !!item.mark })); });
    else item.c.forEach(function (k) { wrap.append(C.el({ r: +k.slice(1), s: k[0], id: k })); });
    return wrap;
  }
  var optName = function (o) {
    if (typeof o === 'string') return o;
    if (o.h) return H.byId(o.h).name;
    return o.c.map(function (k) { return C.name({ r: +k.slice(1), s: k[0] }); }).join(', ');
  };
  // ids 를 차례로 푼다. ctx: { title, start, onAnswer(p, ok, i), done: {글, 단추} }
  function quiz(ids, ctx) {
    var i = Math.min(ctx.start || 0, ids.length - 1), right = 0, asked = 0;
    var holder = h('div');
    root.append(holder);
    function show() {
      holder.textContent = '';
      var p = BYID[ids[i]], answered = false, old = rec.p[p.id];
      var hidesNum = p.g === 'hwatu' && (p.k === 'month' || p.k === 'match' || p.k === 'has' || p.k === 'member');
      var why = h('div', { class: 'ns-why', role: 'status' }); why.hidden = true;
      var next = btn(i + 1 < ids.length ? '다음 문제' : '마치기', function () {
        if (i + 1 < ids.length) { i++; show(); holder.scrollIntoView({ block: 'start' }); } else finish();
      }, { class: 'nbtn main' });
      next.hidden = true;
      var pics = typeof p.o[0] !== 'string';
      var opts = h('div', { class: 'ns-opts' + (pics && p.o[0].c ? ' one' : '') });
      p.o.forEach(function (o, k) {
        var b = btn(pics ? cardBox(o.h ? { h: [o.h] } : o, true) : o, function () { answer(k); }, { class: 'nbtn ns-opt' + (pics ? ' pic' : ''), 'aria-label': pics ? (o.h && p.k === 'match' ? '보기 ' + (k + 1) : '보기 ' + (k + 1) + ' ' + optName(o)) : null });
        opts.append(b);
      });
      function answer(k) {
        if (answered) return;
        answered = true; asked++;
        var ok = k === p.a;
        if (ok) right++;
        mark(p.id, ok);
        if (ctx.onAnswer) ctx.onAnswer(p, ok, i);
        [].forEach.call(opts.children, function (b, n) { b.disabled = true; if (n === p.a) b.classList.add('ok'); else if (n === k) b.classList.add('no'); });
        why.hidden = false;
        why.append(h('b', { class: ok ? 'ok' : 'no' }, ok ? '맞았어요. ' : '아쉬워요. '), p.x, ok ? '' : h('div', { class: 'ns-soft' }, '이 문제는 오답 서랍에 넣었어요.'));
        next.hidden = false;
        next.focus({ preventScroll: true });
        why.scrollIntoView({ block: 'nearest' });
      }
      var numBtn = (p.g === 'gostop' || p.g === 'seotda') && p.s.length + (pics ? 1 : 0) ? btn(H.numbers() ? '달 숫자 끄기' : '달 숫자 보기', function () {
        H.setNumbers(!H.numbers()); numBtn.textContent = H.numbers() ? '달 숫자 끄기' : '달 숫자 보기';
      }) : null;
      var table = p.s.length ? h('div', { class: 'nori-blanket ns-table' + (p.s[0].c ? ' nori-felt' : '') }, p.s.map(function (s) {
        return h('div', { class: 'ns-hand' }, [s.t ? h('span', { class: 't' }, s.t) : null, cardBox(s)]);
      })) : null;
      if (table && p.s[0].c) table.className = 'nori-felt ns-table';
      holder.append(h('section', { class: 'ns-box' + (hidesNum ? ' ns-nonum' : '') }, [
        h('div', { class: 'ns-head' }, [h('span', {}, ctx.title + ' · ' + GAME[p.g].name + ' ' + LV[p.lv]), h('span', {}, (i + 1) + ' / ' + ids.length + (old ? old[2] ? ' · 맞힌 적 있음' : ' · 다시 도전' : ''))]),
        h('p', { class: 'ns-q' }, p.q), table, opts, why,
        h('div', { class: 'ns-row' }, [next,
          btn('이전', function () { if (i > 0) { i--; show(); } }, { disabled: i === 0 }),
          next.hidden ? btn('건너뛰기', function (e) { if (i + 1 < ids.length) { i++; show(); } else finish(); }, { 'data-skip': true }) : null,
          numBtn, link('#home', '그만')])
      ]));
      var skip = holder.querySelector('[data-skip]');
      opts.addEventListener('click', function () { if (answered && skip) skip.hidden = true; });
    }
    function finish() {
      holder.textContent = '';
      holder.append(box('끝까지 왔어요', [
        h('p', {}, asked ? '이번에 ' + asked + '문제 가운데 ' + right + '문제를 맞혔어요.' : '푼 문제가 없어요.'),
        h('div', { class: 'ns-row' }, [link('#home', '문제 방으로', 'nbtn main'), wrongIds().length ? link('#wrong', '오답 서랍 ' + wrongIds().length + '문제') : null].concat(ctx.after || []))
      ]));
    }
    show();
  }
  function playSet(name) {
    var m = /^([a-z]+)(?:-([123]))?$/.exec(name), g = m && GAME[m[1]];
    if (!g) return home();
    var lv = +(m[2] || 1), ids = setOf(g.id, lv).map(function (p) { return p.id; }), key = g.id + '-' + lv;
    // 이어 풀기: 지난번 자리부터, 아직 안 맞힌 첫 문제
    var start = rec.at[key] || 0;
    while (start < ids.length && rec.p[ids[start]] && rec.p[ids[start]][2]) start++;
    if (start >= ids.length) start = 0;
    root.append(choose('단계', [[1, '입문'], [2, '초급'], [3, '중급']], lv, function (v) { location.hash = 'set=' + g.id + '-' + v; }));
    quiz(ids, { title: '문제 방', start: start, onAnswer: function (p, ok, i) { rec.at[key] = i; save(); },
      after: [lv < 3 ? link('#set=' + g.id + '-' + (lv + 1), LV[lv + 1] + ' 풀기') : null, g.play ? link(g.play, '놀이하러') : null] });
  }
  function playDaily() {
    var d = daily(), start = 0;
    while (start < d.ids.length - 1 && d.done[d.ids[start]]) start++;
    quiz(d.ids, { title: '오늘의 다섯', start: start, onAnswer: function (p) { d.done[p.id] = 1; save(); } });
  }
  function playWrong() {
    var ids = wrongIds();
    if (!ids.length) return root.append(box('오답 서랍', [h('p', {}, '서랍이 비어 있어요. 틀린 문제가 생기면 여기에 모이고, 다시 맞히면 빠져요.'), link('#home', '문제 방으로')]));
    quiz(ids, { title: '오답 서랍' });
  }

  /* ════════ 그래프 ════════ */
  var NS = 'http://www.w3.org/2000/svg';
  function sv(tag, attrs, text) {
    var e = document.createElementNS(NS, tag);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    if (text != null) e.textContent = text;
    return e;
  }
  function nice(lo, hi) {
    var span = hi - lo || 1, step = Math.pow(10, Math.floor(Math.log10(span / 3)));
    [1, 2, 5, 10].some(function (m) { if (span / (step * m) <= 5) { step *= m; return true; } return false; });
    var out = [];
    for (var v = Math.ceil(lo / step) * step; v <= hi + step * 1e-6; v += step) out.push(Math.round(v * 1e6) / 1e6);
    return out;
  }
  // series: [{ y: [값…], cls }] — x 는 0..n(자리), xMax 는 가로축 끝 값. 0(또는 base)에 굵은 줄
  function lineChart(series, o) {
    var W = 360, Hh = 220, L = 52, R = 8, T = 8, B = 28, lo = Infinity, hi = -Infinity;
    series.forEach(function (s) { s.y.forEach(function (v) { if (v < lo) lo = v; if (v > hi) hi = v; }); });
    if (o.base != null) { lo = Math.min(lo, o.base); hi = Math.max(hi, o.base); }
    if (o.min != null) lo = o.min;
    if (o.max != null) hi = o.max;
    if (hi === lo) hi = lo + 1;
    var X = function (i, n) { return L + (W - L - R) * (n > 1 ? i / (n - 1) : 0); };
    var Y = function (v) { return T + (Hh - T - B) * (1 - (v - lo) / (hi - lo)); };
    var svg = sv('svg', { viewBox: '0 0 ' + W + ' ' + Hh, class: 'ns-graph', role: 'img', 'aria-label': o.label });
    nice(lo, hi).forEach(function (v) {
      svg.append(sv('line', { x1: L, x2: W - R, y1: Y(v), y2: Y(v), class: 'grid' }));
      svg.append(sv('text', { x: L - 5, y: Y(v) + 4, 'text-anchor': 'end' }, o.yText ? o.yText(v) : fmt(v)));
    });
    if (o.base != null) svg.append(sv('line', { x1: L, x2: W - R, y1: Y(o.base), y2: Y(o.base), class: 'zero' }));
    series.forEach(function (s) {
      svg.append(sv('polyline', { class: s.cls, points: s.y.map(function (v, i) { return X(i, s.n || s.y.length).toFixed(1) + ',' + Y(v).toFixed(1); }).join(' ') }));
    });
    svg.append(sv('text', { x: L, y: Hh - 8 }, '0'));
    svg.append(sv('text', { x: W - R, y: Hh - 8, 'text-anchor': 'end' }, o.xText));
    return svg;
  }
  function barChart(labels, values, o) {
    var W = 360, Hh = 170, T = 18, B = 22, max = Math.max.apply(null, values.concat([o.ref || 0, 1]));
    var svg = sv('svg', { viewBox: '0 0 ' + W + ' ' + Hh, class: 'ns-graph', role: 'img', 'aria-label': o.label });
    var w = W / values.length;
    values.forEach(function (v, i) {
      var bh = (Hh - T - B) * v / max;
      svg.append(sv('rect', { class: 'col', x: i * w + w * .18, y: Hh - B - bh, width: w * .64, height: bh }));
      svg.append(sv('text', { x: i * w + w / 2, y: Hh - B - bh - 4, 'text-anchor': 'middle' }, fmt(v)));
      svg.append(sv('text', { x: i * w + w / 2, y: Hh - 6, 'text-anchor': 'middle' }, labels[i]));
    });
    if (o.ref) {
      var y = Hh - B - (Hh - T - B) * o.ref / max;
      svg.append(sv('line', { x1: 0, x2: W, y1: y, y2: y, class: 'theory' }));
    }
    return svg;
  }
  var key = function (items) { return h('div', { class: 'ns-key' }, items.map(function (x) { return h('span', {}, [h('i', { class: x[0] }), x[1]]); })); };

  // 오래 걸리는 계산은 잘게 나눠서. 화면을 옮기면(gen 이 바뀌면) 멈춘다
  var gen = 0;
  function chunks(step, done) {
    var my = gen;
    (function run() {
      if (my !== gen) return;
      var until = Date.now() + 40, more = true;
      while (more && Date.now() < until) more = step();
      if (more) setTimeout(run, 0); else done();
    })();
  }
  // 블랙잭 · 바카라 규칙: 놀이 파일의 규칙 부분만 돌려 꺼낸다(window · document 가 없는 것처럼 하면 화면 코드는 건너뜀)
  var rules = {};
  function loadRules(file) {
    if (!rules[file]) rules[file] = fetch(file).then(function (r) { if (!r.ok) throw new Error(r.status); return r.text(); }).then(function (text) {
      var m = { exports: {} };
      new Function('module', 'window', 'document', text)(m, undefined, undefined);
      return m.exports;
    });
    rules[file].catch(function () { delete rules[file]; });
    return rules[file];
  }

  /* ════════ 확률 실험실 ════════ */
  var LABS = [['prob', '확률이 뭐예요'], ['long', '길게 하면'], ['double', '두 배로 걸기'], ['hand', '내 패 확률'], ['go', '고를 하면']];
  function lab(which) {
    root.append(h('div', { class: 'ns-row' }, LABS.map(function (l) {
      return h('a', { class: 'nbtn', href: '#lab=' + l[0], 'aria-current': which === l[0] ? 'page' : null }, l[1]);
    })));
    if (!which) {
      root.append(box('확률 실험실', [h('p', {}, '단추를 눌러 수천 번을 대신 해 보는 곳이에요. 냥은 한 푼도 들지 않아요.'), h('ul', {}, [
        ['prob', '동전과 주사위 — 확률과 기댓값'], ['long', '블랙잭 · 바카라를 1만 판 하면 어떻게 될까'], ['double', '「잃으면 두 배」는 왜 안 될까'],
        ['hand', '내 패가 이길 확률(섯다 · 포커)과 족보표'], ['go', '고스톱에서 고를 하면 더 날까']
      ].map(function (x) { return h('li', {}, h('a', { href: '#lab=' + x[0] }, x[1])); }))]));
      return;
    }
    ({ prob: labProb, long: labLong, double: labDouble, hand: labHand, go: labGo }[which] || function () { location.hash = 'lab'; })();
  }

  function labProb() {
    // 동전
    var out = h('div'), flips = [], heads = 0;
    function toss(n) {
      for (var i = 0; i < n && flips.length < 20000; i++) { if (Math.random() < .5) heads++; flips.push(heads / (flips.length + 1)); }
      out.textContent = '';
      if (!flips.length) return;
      var step = Math.max(1, Math.floor(flips.length / 300)), pts = flips.filter(function (_, i) { return i % step === 0; });
      pts.push(flips[flips.length - 1]);
      out.append(h('p', {}, '모두 ' + fmt(flips.length) + '번 던져 앞면 ' + fmt(heads) + '번 — ' + pct(heads / flips.length) + '.'),
        lineChart([{ y: flips.map(function () { return .5; }).filter(function (_, i) { return i % step === 0; }).concat([.5]), cls: 'theory' }, { y: pts, cls: 'avg' }],
          { min: 0, max: 1, label: '동전 앞면 비율', xText: fmt(flips.length) + '번', yText: function (v) { return Math.round(v * 100) + '%'; } }),
        key([['avg', '지금까지 앞면이 나온 비율'], ['theory', '절반(50%)']]));
    }
    root.append(box('확률이 뭐예요', [
      h('p', {}, '「확률」은 어떤 일이 얼마나 자주 일어나는지를 수로 나타낸 거예요. 동전 앞면은 두 가지 가운데 하나라 2분의 1, 곧 50% 예요.'),
      h('p', {}, '그런데 10번 던지면 꼭 5번 앞면일까요? 직접 던져 보세요.'),
      h('div', { class: 'ns-row' }, [10, 100, 1000].map(function (n) { return btn(fmt(n) + '번 던지기', function () { toss(n); }); }).concat([btn('처음부터', function () { flips = []; heads = 0; toss(0); })])),
      out,
      soft('적게 던지면 들쭉날쭉하지만, 많이 던질수록 50%에 가까워져요. 그리고 앞면이 다섯 번 이어졌다고 다음에 뒷면이 더 잘 나오지는 않아요. 동전은 지난 일을 기억하지 않아요.')
    ]));
    // 주사위
    var dice = [0, 0, 0, 0, 0, 0], dout = h('div');
    function roll(n) {
      for (var i = 0; i < n; i++) dice[Math.floor(Math.random() * 6)]++;
      var total = dice.reduce(function (a, b) { return a + b; }, 0);
      dout.textContent = '';
      if (total) dout.append(barChart(['1', '2', '3', '4', '5', '6'], dice, { label: '주사위 눈이 나온 횟수', ref: total / 6 }),
        key([['theory', '고르게 나온다면(' + fmt(total) + ' ÷ 6)']]));
    }
    root.append(box('주사위', [
      h('p', {}, '주사위의 6은 여섯 가지 가운데 하나 — 6분의 1, 약 17% 예요.'),
      h('div', { class: 'ns-row' }, [6, 60, 600].map(function (n) { return btn(fmt(n) + '번 굴리기', function () { roll(n); }); }).concat([btn('처음부터', function () { dice = [0, 0, 0, 0, 0, 0]; roll(0); })])),
      dout
    ]));
    // 사탕(기댓값)
    var candy = h('div'), win = 4, path = [0], kind = h('div');
    function play(n) {
      for (var i = 0; i < n && path.length <= 20000; i++) path.push(path[path.length - 1] + (Math.random() < 1 / 6 ? win : -1));
      candy.textContent = '';
      var times = path.length - 1;
      if (!times) return;
      var step = Math.max(1, Math.floor(times / 300)), pts = path.filter(function (_, i) { return i % step === 0; });
      pts.push(path[times]);
      var mean = (win - 5) / 6;
      candy.append(h('p', {}, fmt(times) + '번 해서 사탕 ' + (path[times] >= 0 ? fmt(path[times]) + '개를 얻었어요.' : fmt(-path[times]) + '개를 잃었어요.')),
        lineChart([{ y: pts, cls: 'avg' }, { y: pts.map(function (_, i) { return mean * Math.min(times, i * step); }), cls: 'theory' }], { base: 0, label: '사탕 개수 변화', xText: fmt(times) + '번' }),
        key([['avg', '내 사탕'], ['theory', '평균으로 기대되는 만큼']]));
    }
    function explain() {
      kind.textContent = '';
      var sum = win - 5;
      kind.append(h('p', {}, '여섯 번에 한 번꼴로 6이 나온다고 치면: 6이 한 번 → +' + win + '개, 아닌 다섯 번 → −5개. 합쳐서 ' + (sum > 0 ? '+' + sum : sum) + '개.'),
        h('p', {}, sum < 0 ? '한 번에 평균 6분의 ' + (-sum) + '개씩 잃는 셈이에요. 한두 번은 딸 수 있어도 오래 하면 사탕이 줄어요.' : sum === 0 ? '더하고 빼면 0 — 누구에게도 유리하지 않은 공평한 놀이예요.' : '평균으로 얻는 놀이예요. 놀이를 차린 사람이라면 이런 조건은 절대 내놓지 않겠지요.'));
    }
    root.append(box('사탕 놀이 — 기댓값', [
      h('p', {}, '주사위를 굴려 6이 나오면 친구가 사탕을 주고, 아니면 내가 사탕 1개를 줘요. 6이 나왔을 때 몇 개를 받아야 공평할까요?'),
      choose('6이면 받는 사탕', [[3, '3개'], [4, '4개'], [5, '5개'], [6, '6개']], win, function (v) { win = v; path = [0]; candy.textContent = ''; explain(); }),
      kind,
      h('div', { class: 'ns-row' }, [6, 60, 600].map(function (n) { return btn(fmt(n) + '번 하기', function () { play(n); }); })),
      candy,
      soft('「한 번 할 때 평균 얼마를 얻거나 잃는가」를 기댓값이라고 해요. 놀이판의 「딜러 몫」은 이 기댓값이 내 쪽에서 마이너스라는 뜻이에요.')
    ]));
    explain();
  }

  var LONG = {
    bj: { name: '블랙잭', file: 'blackjack.js', kinds: [['basic', '기본 전략'], ['scared', '감: 12부터 안 받기'], ['greedy', '감: 17까지 받기']] },
    bc: { name: '바카라', file: 'baccarat.js', kinds: [['banker', '뱅커'], ['player', '플레이어'], ['tie', '타이']] }
  };
  function edgePicture() {
    var rows = [['블랙잭 기본 전략', EDGE.bj.basic], ['바카라 뱅커', EDGE.bc.banker], ['바카라 플레이어', EDGE.bc.player], ['블랙잭 감(17까지 받기)', EDGE.bj.greedy], ['블랙잭 감(12부터 서기)', EDGE.bj.scared], ['바카라 타이', EDGE.bc.tie]];
    return box('딜러 몫(하우스 엣지)', [
      h('p', {}, '100냥을 걸 때마다 평균으로 몇 냥이 돌아오고, 몇 냥이 놀이를 차린 쪽에 남는지예요. 붉은 부분이 딜러 몫.'),
      h('div', {}, rows.map(function (r) {
        return h('div', { class: 'ns-edge' }, [h('div', { class: 'lbl' }, [h('span', {}, r[0]), h('span', {}, '평균 ' + (100 - r[1] * 100).toFixed(1) + '냥 돌아옴 · 딜러 몫 ' + (r[1] * 100).toFixed(1) + '냥')]),
          h('div', { class: 'bar', 'aria-hidden': 'true' }, [h('i', { style: 'width:' + (100 - r[1] * 100) + '%' }), h('b')])]);
      })),
      soft('몫이 작아 보여도 판마다 다시 떼여요. 100냥씩 1만 판이면 건 돈이 모두 100만 냥이라, 1%만 남아도 1만 냥이 사라져요. 블랙잭 수는 이 앱 규칙(6벌 · 소프트 17 멈춤)에서 잰 어림값이에요.')
    ]);
  }
  function labLong() {
    var game = 'bc', kind = 'banker', rounds = 1000, BET = 100, PEOPLE = 10;
    var kinds = h('div'), out = h('div'), go;
    function drawKinds() {
      kinds.textContent = '';
      kinds.append(choose(game === 'bj' ? '치는 법' : '거는 곳', LONG[game].kinds, kind, function (v) { kind = v; }));
    }
    function run() {
      gen++;
      go.disabled = true; out.textContent = '계산하는 중…';
      var g = game, k = kind, n = rounds;
      loadRules(LONG[g].file).then(function (R) {
        var step = n / 200, paths = [], finals = [], p = 0, i = 0, net = 0, path = [0], player = null;
        chunks(function () {
          if (!player) player = g === 'bj' ? bjPlayer(R, k) : bcPlayer(R, k);
          for (var x = 0; x < 200 && i < n; x++, i++) { net += player(BET); if ((i + 1) % step === 0) path.push(net); }
          if (i < n) return true;
          paths.push(path); finals.push(net); p++; i = 0; net = 0; path = [0]; player = null;
          return p < PEOPLE;
        }, function () {
          go.disabled = false; out.textContent = '';
          var avg = paths[0].map(function (_, j) { return paths.reduce(function (a, q) { return a + q[j]; }, 0) / PEOPLE; });
          var edge = EDGE[g][k];
          var theory = paths[0].map(function (_, j) { return -edge * BET * n * j / (paths[0].length - 1); });
          var mean = avg[avg.length - 1], up = finals.filter(function (v) { return v > 0; }).length;
          var name = LONG[g].kinds.filter(function (x) { return x[0] === k; })[0][1];
          out.append(
            h('h3', {}, LONG[g].name + ' · ' + name + ' · 한 판 100냥 × ' + fmt(n) + '판 — 열 사람'),
            lineChart(paths.map(function (q) { return { y: q, cls: 'one' }; }).concat([{ y: theory, cls: 'theory' }, { y: avg, cls: 'avg' }]), { base: 0, label: '열 사람의 손익 변화', xText: fmt(n) + '판' }),
            key([['one', '한 사람씩의 손익'], ['avg', '열 사람 평균'], ['theory', '이론(딜러 몫 ' + (edge * 100).toFixed(edge < .01 ? 1 : 2) + '%)']]),
            h('div', { class: 'ns-big' }, [stat('평균 손익', signed(mean), mean > 0 ? 'up' : 'down'), stat('딴 사람', up + '명 / 10명'),
              stat('100냥 걸 때 평균', (mean / n >= 0 ? '+' : '−') + Math.abs(mean / n).toFixed(2) + '냥', mean > 0 ? 'up' : 'down'),
              stat('가장 잘 된 · 안 된 사람', signed(Math.max.apply(null, finals)) + ' · ' + signed(Math.min.apply(null, finals)))]),
            soft('이론대로라면 ' + fmt(n) + '판 뒤 평균 ' + signed(-edge * BET * n) + '. 한 번의 결과는 운에 따라 위아래로 크게 흔들려요. 몫이 작은 쪽(1% 안팎)은 1만 판에도 따는 사람이 꽤 나와요. 하지만 판이 늘수록 점선 쪽으로 모여요.' + (k === 'tie' ? ' 타이는 몫이 커서 아래로 쭉 내려가요.' : '')));
        });
      }).catch(function () { go.disabled = false; out.textContent = '놀이 규칙 파일을 읽지 못했어요. 파일을 바로 연 경우에는 이 실험이 되지 않아요.'; });
    }
    go = btn('돌려 보기', run, { class: 'nbtn main' });
    root.append(box('길게 하면 어떻게 될까', [
      h('p', {}, '열 사람이 똑같이 한 판에 100냥씩 걸고 오래 하면 어떻게 될까요?'),
      choose('놀이', [['bc', '바카라'], ['bj', '블랙잭']], game, function (v) { game = v; kind = LONG[v].kinds[0][0]; drawKinds(); }),
      kinds,
      choose('판 수', [[1000, '1,000판'], [10000, '1만 판']], rounds, function (v) { rounds = v; }),
      go, out
    ]), edgePicture());
    drawKinds();
  }

  function labDouble() {
    var start = 100000, base = 100, rounds = 1000, limit = 0, coin = 'fair', out = h('div'), go;
    function run() {
      gen++;
      go.disabled = true; out.textContent = '계산하는 중…';
      var o = { start: start, base: base, rounds: rounds, limit: limit }, c = coin, PEOPLE = 200;
      var ready = c === 'bc' ? loadRules('baccarat.js') : Promise.resolve(null);
      ready.then(function (BC) {
        var make = function () {
          if (c === 'fair') return function () { return Math.random() < .5 ? 1 : -1; };
          var p = bcPlayer(BC, 'player');
          return function () { return p(100) / 100; };
        };
        var dbl = [], flat = [], i = 0;
        chunks(function () {
          var win = make();
          (i < PEOPLE ? dbl : flat).push(bettor(Object.assign({ double: i < PEOPLE, win: win }, o)));
          return ++i < PEOPLE * 2;
        }, function () {
          go.disabled = false; out.textContent = '';
          var sum = function (list) {
            return { up: list.filter(function (x) { return x.money > start; }).length, bust: list.filter(function (x) { return x.bust; }).length,
              half: list.filter(function (x) { return x.money <= start / 2; }).length,
              mean: list.reduce(function (a, x) { return a + x.money - start; }, 0) / list.length };
          };
          var a = sum(dbl), b = sum(flat);
          var pad = function (q) { var y = q.slice(); while (y.length < rounds + 1) y.push(y[y.length - 1]); return y; };
          var worst = Math.max.apply(null, dbl.map(function (x) { return x.worst; }));
          // 그림에는 열 사람: 크게 잃은 사람이 있으면 꼭 둘은 넣는다
          var bad = dbl.filter(function (x) { return x.money < start / 2; }).slice(0, 2);
          var show = bad.concat(dbl.filter(function (x) { return bad.indexOf(x) < 0; }).slice(0, 10 - bad.length));
          out.append(
            h('h3', {}, '두 배로 건 사람 열 명의 가진 돈'),
            lineChart(show.map(function (x) { return { y: pad(x.path), cls: x.money < start / 2 ? 'avg' : 'one' }; }), { base: start, min: 0, label: '두 배 걸기 하는 사람들의 가진 돈', xText: fmt(rounds) + '판' }),
            key([['one', '조금씩 늘어나는 사람'], ['avg', '절반 넘게 잃은 사람']]),
            table(['200명 가운데', '잃으면 두 배', '늘 100냥'], [
              ['돈을 딴 사람', a.up + '명', b.up + '명'], ['절반 넘게 잃은 사람', a.half + '명', b.half + '명'], ['빈털터리', a.bust + '명', b.bust + '명'],
              ['한 사람 평균 손익', signed(a.mean), signed(b.mean)]]),
            soft('가장 길게 이어진 패배는 ' + worst + '번이었어요. 두 배 걸기는 「대개 조금 따고, 가끔 몽땅 잃는」 방법이에요. 따는 사람이 많아 보여도 크게 잃은 사람의 몫까지 합치면 평균은 좋아지지 않아요.' + (c === 'bc' ? ' 바카라처럼 딜러 몫이 있으면 평균은 마이너스이고, 많이 걸수록 더 잃어요.' : ' 공평한 동전이라도 평균은 0 언저리일 뿐이에요(사람 수가 적어 실행마다 크게 다를 수 있어요).')));
        });
      }).catch(function () { go.disabled = false; out.textContent = '놀이 규칙 파일을 읽지 못했어요.'; });
    }
    go = btn('200명 돌려 보기', run, { class: 'nbtn main' });
    var seq = [], bet = 100, total = 0;
    for (var n = 1; n <= 10; n++) { total += bet; seq.push([n + '번째', fmt(bet) + '냥', fmt(total) + '냥']); bet *= 2; }
    root.append(box('잃으면 두 배로 걸기(마틴게일)', [
      h('p', {}, '「질 때마다 두 배로 걸면, 한 번만 이겨도 다 되찾고 100냥을 딴다」 — 정말 그럴까요? 먼저 내리 질 때 드는 돈을 보세요.'),
      table(['내리 지면', '이번에 걸 돈', '지금까지 나간 돈'], seq),
      soft('열 번 내리 지는 일은 드물지만, 판을 많이 하면 언젠가는 와요. 그때는 다음에 걸 돈이 10만 2,400냥이에요.'),
      choose('놀이', [['fair', '공평한 동전'], ['bc', '바카라 플레이어']], coin, function (v) { coin = v; }),
      choose('가진 돈', [[10000, '1만 냥'], [100000, '10만 냥'], [1000000, '100만 냥']], start, function (v) { start = v; }),
      choose('판 수', [[100, '100판'], [1000, '1,000판']], rounds, function (v) { rounds = v; }),
      choose('한 번에 걸 수 있는 한도', [[0, '없음'], [5000, '5,000냥']], limit, function (v) { limit = v; }),
      go, out
    ]));
  }

  function labHand() {
    var tab = 'seotda', body = h('div');
    root.append(box('내 패가 이길 확률', [choose('놀이', [['seotda', '섯다'], ['poker', '포커']], tab, function (v) { tab = v; draw(); })]), body);
    function draw() { gen++; body.textContent = ''; (tab === 'seotda' ? handSeotda : handPoker)(body); }
    draw();
  }
  function shares(o) {
    var n = o.n;
    return [h('div', { class: 'ns-share', 'aria-hidden': 'true' }, [h('i', { class: 'w', style: 'width:' + (o.win * 100 / n) + '%' }), h('i', { class: 't', style: 'width:' + ((o.tie + o.replay) * 100 / n) + '%' }), h('i', { class: 'l', style: 'width:' + (o.lose * 100 / n) + '%' })]),
      h('div', { class: 'ns-big' }, [stat('이김', pct(o.win / n), 'up'), stat('비김 · 다시 침', pct((o.tie + o.replay) / n)), stat('짐', pct(o.lose / n), 'down')])];
  }
  function handSeotda(body) {
    var S = window.Seotda, mine = [], foes = 1, grid = h('div', { class: 'ns-pick nori-blanket' }), out = h('div');
    var els = S.DECK.map(function (id) {
      var e = H.el(H.byId(id), { button: true, mark: true, num: true });
      e.addEventListener('click', function () {
        var at = mine.indexOf(id);
        if (at >= 0) mine.splice(at, 1); else { if (mine.length === 2) mine.shift(); mine.push(id); }
        calc();
      });
      grid.append(e);
      return e;
    });
    function calc() {
      els.forEach(function (e, i) { var on = mine.indexOf(S.DECK[i]) >= 0; H.select(e, on); e.setAttribute('aria-pressed', String(on)); });
      out.textContent = '';
      if (mine.length < 2) { out.append(h('p', {}, '패 두 장을 골라 주세요.')); return; }
      var o = seotdaOdds(S, mine, foes, 20000), d = S.describe(mine[0], mine[1]);
      out.append.apply(out, [h('h3', {}, d.name + ' — 상대 ' + foes + '명')].concat(shares(o), [
        d.special ? h('p', { class: 'ns-soft' }, d.special) : null,
        soft(foes === 1 ? '상대가 들 수 있는 153가지를 모두 세었어요.' : '2만 번 나눠 주어 센 어림값이에요. 상대가 끝까지 겨룬다고 친 셈이라, 중간에 접는 실전과는 달라요.')].filter(Boolean)));
    }
    body.append(box('섯다', [soft('20장 가운데 두 장을 누르세요.'), grid, choose('상대', [[1, '1명'], [2, '2명'], [3, '3명'], [4, '4명']], foes, function (v) { foes = v; calc(); }), out]),
      box('섯다 족보가 나올 확률', [soft('20장에서 두 장을 받는 방법은 모두 190가지예요. 위가 센 패.'),
        table(['족보', '가지 수', '확률', '몇 판에 한 번'], D.stats.seotda.map(function (r) { return [r.name + (r.sp ? ' (특수)' : ''), r.n, pct(r.n / 190), Math.round(190 / r.n)]; }))]));
    calc();
  }
  function handPoker(body) {
    var P = window.Poker, hole = [], board = [], foes = 1, picking = 'hole', out = h('div'), grid = h('div', { class: 'ns-ranks' }), chosen = h('div', { class: 'nori-felt ns-table' }), keys = {};
    var SYM = { S: '♠', H: '♥', D: '♦', C: '♣' };
    var card = function (k) { return { r: +k.slice(1), s: k[0], id: k }; };
    ['S', 'H', 'D', 'C'].forEach(function (s) {
      [1, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2].forEach(function (r) {
        var k = s + r, b = h('button', { type: 'button', class: s === 'H' || s === 'D' ? 'red' : null, 'aria-label': C.name(card(k)), 'aria-pressed': 'false', on: function () { toggle(k); } }, [SYM[s], h('br'), C.rank(card(k))]);
        keys[k] = b; grid.append(b);
      });
    });
    function toggle(k) {
      var list = hole.indexOf(k) >= 0 ? hole : board.indexOf(k) >= 0 ? board : null;
      if (list) list.splice(list.indexOf(k), 1);
      else if (hole.length < 2) hole.push(k);
      else if (board.length < 5) board.push(k);
      calc();
    }
    function calc() {
      gen++;
      for (var k in keys) keys[k].setAttribute('aria-pressed', String(hole.indexOf(k) >= 0 || board.indexOf(k) >= 0));
      chosen.textContent = '';
      [['내 패', hole], ['깔린 패', board]].forEach(function (x) {
        var w = h('div', { class: 'ns-cards' });
        x[1].forEach(function (k) { w.append(C.el(card(k))); });
        if (!x[1].length) w.append(h('span', { class: 'ns-soft', style: 'color:var(--on-felt-soft)' }, '아직 없음'));
        chosen.append(h('div', { class: 'ns-hand' }, [h('span', { class: 't' }, x[0]), w]));
      });
      out.textContent = '';
      if (hole.length < 2) { out.append(h('p', {}, '먼저 내 패 두 장을 누르세요. 그다음 누르는 패는 깔린 패가 돼요(없어도 돼요).')); return; }
      var run = P.equityRun(hole.map(card), board.map(card), foes, 20000);
      var line = h('p', {}, '세는 중…');
      out.append(line);
      chunks(function () { run.step(500); return !run.finished; }, function () {
        out.textContent = '';
        out.append(h('div', { class: 'ns-big' }, [stat('이길 몫', pct(run.value), run.value >= 1 / (foes + 1) ? 'up' : 'down'), stat('모두 똑같다면', pct(1 / (foes + 1))), stat('지금 족보', P.describe(hole.concat(board).map(card)))]),
          h('div', { class: 'ns-share', 'aria-hidden': 'true' }, [h('i', { class: 'w', style: 'width:' + run.value * 100 + '%' }), h('i', { class: 'l', style: 'width:' + (1 - run.value) * 100 + '%' })]),
          soft('남은 카드를 2만 번 나눠 본 어림값이에요. 비기면 나눠 갖는 만큼 쳤고, 상대가 아무 패나 들고 끝까지 겨룬다고 친 셈이에요.'));
      });
    }
    body.append(box('포커', [chosen, grid, h('div', { class: 'ns-row' }, btn('모두 지우기', function () { hole = []; board = []; calc(); })),
      choose('상대', [[1, '1명'], [2, '2명'], [3, '3명'], [4, '4명'], [5, '5명']], foes, function (v) { foes = v; calc(); }), out]),
      box('포커 족보가 나올 확률', [soft('5장만 받을 때와, 텍사스 홀덤처럼 7장에서 가장 좋은 5장을 고를 때. 모든 경우를 센 값이에요.'),
        table(['족보', '5장', '7장'], D.stats.poker.slice().reverse().map(function (r) {
          var f = function (n, all) { var p = n / all; return pct(p, p < .001 ? 4 : p < .01 ? 2 : 1); };
          return [r.name, f(r.five, 2598960), f(r.seven, 133784560)];
        }))]));
    calc();
  }

  function labGo() {
    var mode = 'matgo', out = h('div'), go;
    function run() {
      gen++;
      go.disabled = true;
      var m = mode, list = [], games = 0, TARGET = 600;
      out.textContent = '';
      var line = h('p', {}, '컴퓨터끼리 치는 중…');
      out.append(line);
      chunks(function () {
        var r = goTrial(window.GoRules, window.GoAI, H, m, games++);
        if (r) list.push(r);
        if (games % 20 === 0) line.textContent = '컴퓨터끼리 치는 중… 고를 부른 판 ' + list.length + ' / ' + TARGET;
        return list.length < TARGET && games < 5000;
      }, function () {
        go.disabled = false; out.textContent = '';
        var groups = [['남은 차례 1~2번', function (x) { return x.left <= 2; }], ['3~4번', function (x) { return x.left === 3 || x.left === 4; }], ['5번 이상', function (x) { return x.left >= 5; }], ['모두', function () { return true; }]];
        var rows = [];
        groups.forEach(function (g) {
          var a = list.filter(g[1]), n = a.length;
          if (!n) return;
          var c = function (e) { return a.filter(function (x) { return x.end === e; }).length; };
          var avg = function (k) { return a.reduce(function (s, x) { return s + x[k]; }, 0) / n; };
          rows.push([g[0] + ' (' + n + '판)', pct(c('more') / n, 0), pct(c('other') / n, 0), pct(c('nagari') / n, 0), avg('stopPoints').toFixed(1) + '점', avg('goPoints').toFixed(1) + '점']);
        });
        var more = list.filter(function (x) { return x.end === 'more'; }).length, other = list.filter(function (x) { return x.end === 'other'; }).length;
        out.append(h('h3', {}, (m === 'matgo' ? '맞고' : '고스톱') + ' — 처음 났을 때 고를 부른 ' + list.length + '판'),
          h('div', { class: 'ns-share', 'aria-hidden': 'true' }, [h('i', { class: 'w', style: 'width:' + more * 100 / list.length + '%' }), h('i', { class: 't', style: 'width:' + (list.length - more - other) * 100 / list.length + '%' }), h('i', { class: 'l', style: 'width:' + other * 100 / list.length + '%' })]),
          h('div', { class: 'ns-big' }, [stat('더 나서 이김', pct(more / list.length, 0), 'up'), stat('아무도 못 남', pct((list.length - more - other) / list.length, 0)), stat('남이 남(고박)', pct(other / list.length, 0), 'down')]),
          table(['고 부른 때', '더 남', '남이 남', '나가리', '스톱했다면 평균', '고 한 뒤 평균'], rows),
          soft('점은 받는 점수(잃으면 마이너스)예요. 앱의 컴퓨터 상대끼리 친 결과라 사람끼리 치는 판과는 다를 수 있어요. 컴퓨터는 남의 손을 보지 않고, 상대가 무엇을 모으는지도 사람만큼 영리하게 따지지 않아요. 표의 비율은 돌릴 때마다 조금씩 달라져요.'));
      });
    }
    go = btn('돌려 보기', run, { class: 'nbtn main' });
    root.append(box('고를 하면 더 날까', [
      h('p', {}, '처음 점수가 났을 때 무조건 「고」를 부르면 그 뒤에 어떻게 될까요? 600판을 모아 볼게요.'),
      choose('놀이', [['matgo', '맞고(둘)'], ['gostop', '고스톱(셋)']], mode, function (v) { mode = v; }),
      go, out
    ]));
  }

  /* ════════ 노름과 놀이 ════════ */
  function pan() {
    var p = function (t) { return h('p', {}, t); };
    var ul = function (a) { return h('ul', {}, a.map(function (t) { return h('li', {}, t); })); };
    root.append(
      box('놀이와 노름', [
        p('여기의 「냥」은 놀이 안에서만 쓰는 엽전이에요. 살 수도, 돈으로 바꿀 수도 없고, 다 잃어도 객주에서 다시 빌리면 그만이에요. 그래서 여기서는 놀이예요.'),
        p('진짜 돈이나 물건을 걸고 따고 잃는 것은 노름(도박)이에요. 어른도 법에 걸릴 수 있고, 어린이 · 청소년에게는 어떤 노름도 허락되지 않아요.')
      ]),
      box('길게 하면 지게 되어 있어요', [
        p('돈을 걸고 하는 곳의 놀이는 차린 쪽이 남도록 만들어져 있어요. 오늘 딸 수는 있어도, 판이 많아질수록 결과는 「딜러 몫」만큼 잃는 쪽으로 모여요. 운이나 감, 거는 순서로는 바꾸지 못해요.'),
        h('div', { class: 'ns-row' }, [link('#lab=long', '1만 판 돌려 보기'), link('#lab=double', '두 배 걸기 실험'), link('#lab=prob', '사탕 놀이')])
      ]),
      box('마음이 속는 때', [
        p('머리로 알아도 마음은 자주 속아요. 누구에게나 그래요.'),
        ul([
          '「아까 따던 때로 돌아가야지」 — 딴 돈은 기억에 크게 남고, 그만두면 손해 보는 기분이 들어요.',
          '「잃은 것만 되찾으면 그만」 — 되찾으려고 더 크게 걸면 더 크게 잃기 쉬워요.',
          '「이번엔 나올 때가 됐어」 — 카드와 동전은 지난 일을 기억하지 않아요.',
          '「거의 맞을 뻔했어」 — 아깝게 진 것도 진 것이에요. 다음에 더 잘 맞는다는 뜻이 아니에요.',
          '「내가 고르면 다를 거야」 — 내가 고른다고 확률이 바뀌지는 않아요.',
          '가끔, 언제 올지 모르게 따는 것이 가장 끊기 어려워요. 그래서 따면 그만두기가 더 힘들어요.'
        ])
      ]),
      box('놀이로 남게 하려면', [
        ul(['시작하기 전에 몇 판, 몇 분만 할지 정하기', '화가 나거나 되찾고 싶을 때는 덮기', '놀이 때문에 잠 · 밥 · 숙제 · 일이 밀리면 쉬기', '진짜 돈 · 게임 머니 거래는 하지 않기'])
      ]),
      box('도움이 필요할 때', [
        h('div', { class: 'ns-help' }, [
          p('돈 거는 일이 자꾸 생각나거나, 멈추기 어렵거나, 빚이 생겼다면 혼자 두지 말고 믿을 만한 어른에게 말하세요. 가족이 걱정될 때도 상담할 수 있어요.'),
          h('p', {}, ['한국도박문제예방치유원 상담 전화 ', h('a', { href: 'tel:1336' }, h('b', {}, '국번 없이 1336')), ' (무료, 매일 오전 9시 ~ 밤 10시)']),
          soft('2026년 11월 30일 공식 누리집(kcgp.or.kr) 상담 안내에서 확인한 번호와 시간이에요. 지금 위험한 상황이라면 112 나 119 에 먼저 알리세요.')
        ])
      ]));
  }

  /* ════════ 길 ════════ */
  function route() {
    gen++;
    var hash = location.hash.slice(1), eq = hash.indexOf('='), name = eq < 0 ? hash : hash.slice(0, eq), arg = eq < 0 ? '' : hash.slice(eq + 1);
    root.textContent = '';
    var tab = name === 'lab' ? 'lab' : name === 'pan' ? 'pan' : 'home';
    document.querySelectorAll('[data-tab]').forEach(function (a) { if (a.dataset.tab === tab) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    if (name === 'set') playSet(arg);
    else if (name === 'daily') playDaily();
    else if (name === 'wrong') playWrong();
    else if (name === 'lab') lab(arg);
    else if (name === 'pan') pan();
    else home();
    window.scrollTo(0, 0);
  }
  window.addEventListener('hashchange', route);
  route();
})();

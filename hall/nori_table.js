/* 놀이판 공용 부품 window.NoriTable — 잔액 띠 · 걸기 막대 · 결과 알림 · 객주 밑천 · 엽전.
 *
 * ■ 놀이 화면 뼈대(예: blackjack.html)
 *   <!doctype html>
 *   <html lang="ko" data-bgm="cardroom">          <!-- 화투판은 "hwatu" -->
 *   <head>
 *     <script src="shell_boot.js"></script>
 *     <meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
 *     <title>블랙잭</title>
 *     <link rel="stylesheet" href="hall.css"><link rel="stylesheet" href="nori.css">
 *     <script src="ambient.js"></script>
 *   </head>
 *   <body>
 *     <main class="nori-wrap">                     <!-- 잔액 띠는 여기 맨 앞에 붙는다 -->
 *       <div class="nori-stage"><div class="nori-felt" id="table"></div></div>   <!-- 화투판은 nori-blanket -->
 *       <div id="bet"></div>
 *     </main>
 *     <script src="wallet.js"></script>
 *     <script src="nori_table.js"></script>        <!-- 로비는 이 이름이 쪽 안에 있으면 「열린 방」으로 본다 -->
 *     <script src="cards.js"></script>
 *     <script src="blackjack.js"></script>
 *   </body></html>
 *
 * ■ 세 줄: 띠 붙이기 → 걸기 받기 → 결과 띄우기
 *   const T = NoriTable.mount({ game: 'blackjack' });          // 띠 + 끊긴 판 정리(recover) + 밑천 안내
 *   const bar = T.betBar(document.getElementById('bet'), {
 *     min: 100, max: 5000,
 *     onBet(amount) {                                           // 「걸기」를 눌렀을 때. 막대는 저절로 닫힌다
 *       const id = T.bet(amount);                               // = BJWallet.bet + 띠의 「이번 판」. 모자라면 null
 *       if (!id) return false;                                  // false 를 돌려주면 막대가 다시 열린다
 *       play(id);
 *     }
 *   });
 *   function finish(id, payout) {
 *     const row = T.settle(id, { payout, note: '블랙잭' });     // payout = 돌려받는 총액(건 돈 포함)
 *     T.result(row, { detail: '나 20 : 딜러 18', onNext: () => bar.open() });
 *   }
 *
 * ■ mount(opts) — opts.game: 'blackjack' | ['gostop','matgo'](둘 다 정리, bet 은 첫째) · into(띠를 붙일 상자, 기본 .nori-wrap 또는 body)
 *   T.bet(amount, note, game) → id|null   T.raise(id, amount) → true|false(더블 · 레이즈)   T.settle(id, o) → 치부책 줄
 *     (o 는 BJWallet.settle 그대로: {payout} 또는 {net, bet}, note, result)
 *   T.game = 'matgo'           // 한 화면에서 놀이를 바꿀 때(그 뒤 bet 은 이 이름으로)
 *   T.atStake() → 이번 판에 건 돈   T.playing() → 열린 판이 있나
 *   T.setStake(n)              // BJWallet 를 직접 썼을 때만: 띠의 「이번 판」을 손으로(null 이면 저절로)
 *   T.recovered                // mount 때 「중단」으로 닫은 판 수(0 이 아니면 화면에 알림을 이미 띄움)
 *   판이 열린 채 띠의 「치부책」 · 「놀이판」을 누르면 한 번 묻는다.
 *   ※ 고스톱처럼 끝나야 액수가 정해지는 놀이: bet(game, 0) 으로 열면 창을 닫아도 잃는 게 없다.
 *     보증금을 걸고(T.bet(점당×n)) 끝나면 settle(id, { net: 최종 손익 }) 으로 닫으면 된다(net 은 보증금과 상관없는 그 판 손익).
 *
 * ■ T.betBar(box, opts) — opts: min(기본 100) · max(기본 없음=잔액) · label('걸기') · onBet(amount)
 *   bar.open()  다음 판(0 냥부터)     bar.close()  감춤      bar.get() / bar.set(n)
 *   bar.last    지난번에 건 액수(「다시 걸기」, 이 브라우저에 기억)
 *   bar.el      막대 상자. 쓸 수 있는 돈 = min(max, 잔액) — 넘는 엽전은 눌리지 않는다.
 *   잔액이 min 보다 적으면 확정 단추가 막히고 까닭을 적는다.
 *
 * ■ T.result(row 또는 {net, result}, opts) → 상자 — opts: title · detail(줄바꿈 \n) · button('다음 판') · onNext()
 *   result 'win' 「이겼습니다」 / 'lose' 「졌습니다」 / 'push' 「비겼습니다」 + 손익 냥. 다음 결과가 뜨면 앞 것은 지워진다. T.closeResult()
 *
 * ■ 보기 전환: 평면 / 입체(2.5D) — 띠의 「평면 · 입체」 단추(로비에도). 설정 bj.nori.view = '2d'(기본) | '25d'
 *   입체면 <html data-nori-view="25d">. 판을 .nori-stage 로 감싸기만 하면 nori.css 가 눕히고 두께를 준다.
 *     <div class="nori-stage"><div class="nori-felt" id="table">…</div></div>      <!-- 화투판은 nori-blanket -->
 *   · 판 위에서 똑바로 서 보여야 하는 것(말풍선 · 점수 숫자 · 단추)에는 class="nori-upright" (span 도 됨).
 *   · 걸기 막대 · 결과 알림은 .nori-stage 바깥에(위 뼈대의 #bet 처럼). 판 안에 position:fixed 를 두지 말 것.
 *   · 판 바닥과 .nori-upright 를 품는 칸에는 overflow · filter · opacity 를 주지 말 것(입체가 납작해짐).
 *   · 카드(.ncard) · 엽전 · 화투(.nori-blanket 안의 .hw)는 저절로 두께와 그림자가 생긴다.
 *   · 눕힌 각도는 --nori-tilt(.nori-stage, 기본 24도 · 좁거나 낮은 화면 15도). 판이 길면 줄여 쓸 것.
 *   · 화면 좌표로 패를 옮기는 움직임은 눕힌 판에서 거리가 달라 보일 수 있으니 입체에서도 한 번 볼 것.
 *   NoriTable.view() → '2d'|'25d'   NoriTable.setView('25d')   NoriTable.viewToggle() → 단추 묶음
 *   window 이벤트 'bj:noriview' (detail: { view }) — 바뀔 때마다(다른 창 · iframe 에서 바꿔도). 좌표를 재 둔 놀이는 여기서 다시 잴 것.
 *
 * ■ 그 밖(바카라처럼 판 자리를 직접 그릴 때)
 *   NoriTable.coin(500)                  → <span> 엽전 하나      NoriTable.coin(500, true) → <button> (값 VALUES: 100·500·1000·5000)
 *   NoriTable.stack(3700, box?)          → 액수만큼 엽전 더미
 *   NoriTable.fmt(1234) '1,234냥'        NoriTable.signed(500) '+500냥'
 *   NoriTable.toast?  없음 — 짧은 알림은 NoriTable.note(box, '글') (box 맨 앞에 점선 칸)
 *   NoriTable.roll(el, from, to)         숫자 굴리기          NoriTable.relief(box) 밑천 안내 칸(mount 는 저절로)
 *   잔액이 바뀌면 window 'bj:wallet' 이벤트(wallet.js) — 띠 · 막대 · 밑천 안내는 저절로 고쳐진다.
 */
(function () {
  'use strict';
  var W = window.BJWallet;
  if (!W) { console.error('nori_table.js: wallet.js 를 먼저 부르세요'); return; }
  // 업적 · 오늘의 도전(nori_quest.js)을 놀이 화면 · 로비 · 치부책에 함께 싣는다
  var me = document.currentScript;
  if (me && !window.BJQuest) { var q = document.createElement('script'); q.src = me.src.replace(/nori_table\.js/, 'nori_quest.js'); document.head.appendChild(q); }
  var VALUES = [100, 500, 1000, 5000];
  var COIN = {
    100: { body: '#a9743f', rim: '#6e4a24', ink: '#2a1708', label: '1백' },
    500: { body: '#6f9a78', rim: '#3d6148', ink: '#0f2416', label: '5백' },
    1000: { body: '#6f8fb4', rim: '#34536f', ink: '#0c1c2c', label: '1천' },
    5000: { body: '#d9ae4c', rim: '#8c3a24', ink: '#3a1006', label: '5천' }
  };
  var reduced = function () { return window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches; };

  function h(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function button(cls, text, on) {
    var b = h('button', cls, text);
    b.type = 'button';
    if (on) b.addEventListener('click', on);
    return b;
  }
  var fmt = function (n) { return W.fmt(n); };
  var signed = function (n) { return (n > 0 ? '+' : '') + W.fmt(n); };

  /* ── 엽전 ── */
  function coinSvg(v) {
    var c = COIN[v] || COIN[100];
    return '<svg viewBox="0 0 64 64" aria-hidden="true">' +
      '<circle cx="32" cy="32" r="31" fill="' + c.rim + '"/><circle cx="32" cy="32" r="27" fill="' + c.body + '"/>' +
      '<circle cx="32" cy="32" r="24.5" fill="none" stroke="rgba(255,255,255,.35)" stroke-width="1"/>' +
      '<rect x="24" y="19" width="16" height="16" rx="1.5" fill="' + c.rim + '"/><rect x="26.5" y="21.5" width="11" height="11" fill="#1c130a"/>' +
      '<text x="32" y="52" text-anchor="middle" font-size="16" font-weight="700" font-family="Gowun Batang, serif" fill="' + c.ink + '">' + c.label + '</text>' +
      '<text x="32" y="15.5" text-anchor="middle" font-size="9" font-weight="700" font-family="Gowun Batang, serif" fill="' + c.ink + '">냥</text></svg>';
  }
  function coin(v, asButton) {
    var e = asButton ? button('nt-coin') : h('span', 'nt-coin');
    e.innerHTML = coinSvg(v);
    e.dataset.v = v;
    e.setAttribute('aria-label', '엽전 ' + fmt(v));
    if (!asButton) e.setAttribute('role', 'img');
    return e;
  }
  function stack(amount, box) {
    box = box || h('div', 'nt-stack');
    box.classList.add('nt-stack');
    box.textContent = '';
    var left = Math.max(0, Math.floor(amount)), shown = 0, pile;
    for (var i = VALUES.length - 1; i >= 0; i--) {
      pile = null;
      // 값마다 한 더미(평면에서는 나란히, 입체에서는 위로 쌓임), 더미는 8개까지
      while (left >= VALUES[i] && shown < 24) {
        if (!pile || pile.childNodes.length >= 8) pile = box.appendChild(h('span', 'nt-pile'));
        pile.appendChild(coin(VALUES[i])); left -= VALUES[i]; shown++;
      }
    }
    box.setAttribute('aria-label', '건 돈 ' + fmt(amount));
    return box;
  }

  /* ── 보기: 평면(2d) · 입체(25d) ── <html data-nori-view="25d">, 모양은 nori.css */
  var VIEW_KEY = 'bj.nori.view';
  var view = function () { try { return localStorage.getItem(VIEW_KEY) === '25d' ? '25d' : '2d'; } catch (e) { return '2d'; } };
  var curView = view();
  function applyView(v, moved) {
    var root = document.documentElement;
    if (moved) root.setAttribute('data-nori-anim', '');   // 처음 그릴 때는 움직이지 않고, 바꿀 때만
    if (v === '25d') root.setAttribute('data-nori-view', '25d'); else root.removeAttribute('data-nori-view');
    if (v === curView) return;
    curView = v;
    window.dispatchEvent(new CustomEvent('bj:noriview', { detail: { view: v } }));
  }
  function setView(v) {
    v = v === '25d' ? '25d' : '2d';
    try { localStorage.setItem(VIEW_KEY, v); } catch (e) {}
    applyView(v, true);
  }
  applyView(curView);
  window.addEventListener('storage', function (e) { if (e.key === VIEW_KEY || e.key === null) applyView(view(), true); });
  window.addEventListener('pageshow', function () { applyView(view()); });
  function viewToggle() {
    var g = h('span', 'nt-view');
    g.setAttribute('role', 'group');
    g.setAttribute('aria-label', '보기 고르기');
    var bs = [['2d', '평면'], ['25d', '입체']].map(function (x) {
      var b = button('nbtn', x[1], function () { setView(x[0]); });
      b.dataset.view = x[0];
      g.appendChild(b);
      return b;
    });
    function mark() { bs.forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.view === curView)); }); }
    window.addEventListener('bj:noriview', mark);
    mark();
    return g;
  }

  /* ── 숫자 굴리기 ── */
  function roll(el, from, to, ms) {
    cancelAnimationFrame(el._ntRaf || 0);
    clearTimeout(el._ntEnd);
    el.textContent = fmt(to);
    if (from === to || reduced() || document.hidden) return;
    ms = ms || 700;
    var t0 = null;
    el.textContent = fmt(from);
    (function () {
      function step(t) {
        if (t0 === null) t0 = t;
        var k = Math.min(1, (t - t0) / ms);
        el.textContent = fmt(Math.round(from + (to - from) * (1 - Math.pow(1 - k, 3))));
        if (k < 1) el._ntRaf = requestAnimationFrame(step);
      }
      el._ntRaf = requestAnimationFrame(step);
    })();
    el._ntEnd = setTimeout(function () { cancelAnimationFrame(el._ntRaf); el.textContent = fmt(to); }, ms + 200);   // 화면이 가려져 그리기가 멈춰도 끝값은 맞게
  }

  /* ── 객주에서 밑천 빌리기 ── */
  function relief(box, opts) {
    var el = h('div', 'nt-relief');
    el.setAttribute('role', 'status');
    box.appendChild(el);
    function draw() {
      var info = W.info();
      el.hidden = info.bal >= W.RELIEF_UNDER || (opts && opts.busy && opts.busy());
      if (el.hidden) return;
      el.textContent = '';
      el.appendChild(h('div', null, '주머니에 ' + fmt(info.bal) + '뿐.'));
      if (W.canRelief()) el.appendChild(button('nbtn main', '객주에서 밑천 ' + fmt(W.RELIEF) + ' 빌리기', function () { W.relief(); }));
      else el.appendChild(h('div', null, info.onTable > 0 ? '판에 걸린 돈을 마저 정리하면 객주에서 밑천을 빌릴 수 있음.' : '객주는 하루에 한 번만 빌려 줌. 내일 다시 들러.'));
    }
    window.addEventListener('bj:wallet', draw);
    draw();
    return { el: el, update: draw };
  }
  function note(box, text) {
    var e = h('div', 'nt-note', text);
    e.setAttribute('role', 'status');
    box.insertBefore(e, box.firstChild);
    return e;
  }

  /* ── 놀이 화면 하나 ── */
  function mount(opts) {
    opts = opts || {};
    var games = [].concat(opts.game || []);
    if (!games.length) throw new Error('NoriTable.mount: game 이 필요합니다');
    var into = opts.into || document.querySelector('.nori-wrap') || document.body;
    var recovered = 0;
    games.forEach(function (g) { recovered += W.recover(g); });

    var ids = [], manual = null, resultEl = null;
    var T = { game: games[0], recovered: recovered };

    var strip = h('div', 'nt-strip');
    // 나가기는 띠 맨 앞에(휴대폰에서 바로가기 막대 끝에 숨던 것, 2026-12-02) — 판이 걸려 있으면 nav.js 의 확인 창이 묻는다
    function guardOld(e) {   // nav.js 가 없을 때만 일한다(있으면 그쪽이 먼저 잡고 여기까지 오지 않음)
      if (T.playing() && !window.confirm('판이 안 끝났어. 나갔다 오면 건 돈은 잃은 셈. 나갈까?')) e.preventDefault();
    }
    var exitA = h('a', 'nbtn nt-exit');
    exitA.href = 'nori.html'; exitA.setAttribute('data-exit', ''); exitA.setAttribute('aria-label', '놀이판으로 나가기');
    exitA.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg><span>놀이판</span>';
    exitA.addEventListener('click', guardOld);
    strip.appendChild(exitA);
    window.BJNavGuard = function () {
      if (!T.playing()) return null;
      var s = T.atStake();
      return { title: '판이 아직 안 끝남', body: '지금 나가면 이번 판에 건 ' + (s > 0 ? fmt(s) : '돈') + '을 잃은 것으로 침. 다시 와도 이 판은 안 이어짐.',
        ok: '그래도 나가기', cancel: '판 계속하기', danger: true };
    };
    function num(label, cls) {
      var d = h('div', 'nt-num ' + cls);
      d.appendChild(h('small', null, label));
      var b = h('b');
      d.appendChild(b);
      strip.appendChild(d);
      return b;
    }
    var balEl = num('지금 자산', 'bal'), stakeEl = num('이번 판', 'stake');
    var links = h('nav', 'nt-links');
    links.setAttribute('aria-label', '놀이판 길');
    [['ledger.html', '치부책']].forEach(function (x) {
      var a = h('a', 'nbtn', x[1]);
      a.href = x[0];
      a.addEventListener('click', guardOld);
      links.appendChild(a);
    });
    links.appendChild(viewToggle());
    strip.appendChild(links);
    into.insertBefore(strip, into.firstChild);

    T.atStake = function () {
      if (manual !== null) return manual;
      return ids.reduce(function (s, id) { return s + W.stake(id); }, 0);
    };
    T.playing = function () { return ids.length > 0 || (manual || 0) > 0; };

    var shown = W.balance(), flash = 0;
    function draw() {
      var b = W.balance();
      if (b !== shown) {
        balEl.className = b > shown ? 'up' : 'down';
        clearTimeout(flash);
        flash = setTimeout(function () { balEl.className = ''; }, 1400);
        roll(balEl, shown, b);
        shown = b;
      } else if (!balEl.textContent) balEl.textContent = fmt(b);
      stakeEl.textContent = fmt(T.atStake());
    }
    window.addEventListener('bj:wallet', draw);
    window.addEventListener('pageshow', draw);
    draw();

    if (recovered) note(into, '지난번에 끝내지 못한 판 ' + recovered + '건은 「중단」으로 닫음(건 돈은 못 돌려받음).');
    if (recovered) into.insertBefore(strip, into.firstChild);
    var rel = relief(into, { busy: function () { return T.playing(); } });
    into.insertBefore(rel.el, strip.nextSibling);

    var staked = {};   // 판마다 건 돈(이 화면이 기억) — 판이 다른 화면에서 먼저 닫혔을 때 결과 줄을 만들려고
    T.bet = function (amount, memo, game) {
      var id = W.bet(game || T.game, amount, memo);
      if (id) { ids.push(id); staked[id] = amount; manual = null; draw(); rel.update(); }
      return id;
    };
    T.raise = function (id, amount) { var ok = W.raise(id, amount); if (ok) staked[id] = (staked[id] || 0) + amount; draw(); return ok; };
    T.settle = function (id, o) {
      // 띠에서 먼저 빼 둬야 'bj:wallet' 을 받은 막대 · 밑천 안내가 「판 끝」으로 본다
      var at = ids.indexOf(id);
      if (at >= 0) ids.splice(at, 1);
      var row = W.settle(id, o);
      // 12-03: 같은 놀이를 다른 탭에서 열면 그쪽 recover 가 이 판을 「중단(건 돈 잃음)」으로 먼저 닫는다 → W.settle 이 null.
      //   놀이 화면들이 row.result 를 읽다 멈추지 않게, 치부책에 이미 적힌 대로(건 돈 잃음) 결과 줄을 만들어 돌려준다.
      if (!row) row = { result: 'lose', net: -(staked[id] || 0), payout: 0, bet: staked[id] || 0, note: '중단', gone: true };
      delete staked[id];
      draw();
      rel.update();
      return row;
    };
    T.setStake = function (n) { manual = n == null ? null : n; draw(); rel.update(); };

    T.closeResult = function () { if (resultEl) { resultEl.remove(); resultEl = null; } };
    T.result = function (row, o) {
      o = o || {};
      T.closeResult();
      var net = row && typeof row.net === 'number' ? row.net : 0;
      var res = (row && row.result) || (net > 0 ? 'win' : net < 0 ? 'lose' : 'push');
      var box = h('div', 'nt-result r-' + res)   // .win 은 stage.css 의 창 이름이라 앞에 r-;
      box.setAttribute('role', 'alertdialog');
      box.setAttribute('aria-label', '판 결과');
      box.appendChild(h('h3', null, row && row.gone ? '중단된 판' : o.title || { win: '이김', lose: '짐', push: '비김' }[res] || '판 끝'));
      box.appendChild(h('div', 'nt-net', signed(net)));
      if (row && row.gone) box.appendChild(h('p', null, '다른 화면에서 같은 놀이를 열어 이 판은 「중단」으로 닫힘(건 돈 잃음).'));
      else if (o.detail) box.appendChild(h('p', null, o.detail));
      var acts = h('div', 'nori-actions');
      var next = button('nbtn main', o.button || '다음 판', function () { T.closeResult(); if (o.onNext) o.onNext(); });
      acts.appendChild(next);
      box.appendChild(acts);
      box.addEventListener('keydown', function (e) { if (e.key === 'Escape') next.click(); });
      document.body.appendChild(box);
      resultEl = box;
      next.focus({ preventScroll: true });
      return box;
    };

    T.betBar = function (box, o) { return betBar(T, box, o); };
    return T;
  }

  /* ── 걸기 막대 ── */
  function betBar(T, box, o) {
    o = o || {};
    var min = o.min == null ? 100 : o.min, max = o.max == null ? Infinity : o.max;
    var key = function () { return 'bj.nori.last.' + T.game; };
    var amount = 0, open = true;
    var el = h('div', 'nt-bet');
    el.setAttribute('role', 'group');
    el.setAttribute('aria-label', '돈 걸기');
    var sum = h('div', 'nt-bet-sum'), val = h('b', null, fmt(0)), range = h('small');
    sum.appendChild(h('span', null, '거는 돈'));
    sum.appendChild(val);
    sum.appendChild(range);
    var pile = stack(0);
    var coins = h('div', 'nt-coins');
    var chips = VALUES.map(function (v) {
      var c = coin(v, true);
      c.setAttribute('aria-label', fmt(v) + ' 더 걸기');
      c.addEventListener('click', function () { if (amount + v <= cap()) { amount += v; draw(); } });
      coins.appendChild(c);
      return c;
    });
    var btns = h('div', 'nt-bet-btns');
    var bClear = button('nbtn', '지우기', function () { amount = 0; draw(); });
    var bAgain = button('nbtn', '다시 걸기', function () { var l = bar.last; if (l >= min && l <= cap()) { amount = l; draw(); } });
    var bGo = button('nbtn main', o.label || '걸기', function () {
      if (amount < min || amount > cap()) return;
      var n = amount;
      try { localStorage.setItem(key(), String(n)); } catch (e) {}
      bar.close();
      if (o.onBet && o.onBet(n) === false) { open = true; el.hidden = false; amount = n; draw(); }
    });
    btns.appendChild(bClear);
    btns.appendChild(bAgain);
    btns.appendChild(bGo);
    var msg = h('p', 'nt-bet-msg');
    msg.setAttribute('aria-live', 'polite');
    [sum, pile, coins, btns, msg].forEach(function (x) { el.appendChild(x); });
    box.appendChild(el);

    function cap() { return Math.min(max, W.balance()); }
    function draw() {
      var c = cap();
      if (amount > c) amount = Math.max(0, c);
      val.textContent = fmt(amount);
      stack(amount, pile);
      range.textContent = '최소 ' + fmt(min) + (max !== Infinity ? ' · 최대 ' + fmt(max) : '');
      chips.forEach(function (b) { b.disabled = amount + Number(b.dataset.v) > c; });
      bClear.disabled = !amount;
      var l = bar.last;
      bAgain.disabled = !(l >= min && l <= c) || l === amount;
      bAgain.textContent = l >= min ? '다시 걸기 ' + fmt(l) : '다시 걸기';
      bGo.disabled = amount < min || amount > c;
      msg.textContent = c < min ? '가진 돈이 최소 ' + fmt(min) + '보다 적어 걸 수 없음.'
        : amount && amount < min ? '최소 ' + fmt(min) + '부터 걸 수 있음.'
        : amount && amount + VALUES[0] > c ? (c === max ? '이 판의 최대 액수.' : '가진 돈을 모두 올림.')
        : amount ? '' : '엽전을 눌러 쌓기.';
    }
    var bar = {
      el: el,
      get last() { var n = 0; try { n = Number(localStorage.getItem(key())) || 0; } catch (e) {} return n; },
      get: function () { return amount; },
      set: function (n) { amount = Math.max(0, Math.min(Math.floor(n) || 0, cap())); draw(); },
      open: function () { T.closeResult(); open = true; amount = 0; el.hidden = false; draw(); },
      close: function () { open = false; el.hidden = true; }
    };
    window.addEventListener('bj:wallet', function () { if (open) draw(); });
    draw();
    return bar;
  }

  window.NoriTable = {
    VALUES: VALUES, mount: mount, coin: coin, stack: stack, fmt: fmt, signed: signed,
    roll: roll, relief: function (box) { return relief(box); }, note: note,
    view: function () { return curView; }, setView: setView, viewToggle: viewToggle
  };
})();

/* 서양 카드 52장 window.Cards — 그림은 cards/*.svg(위키미디어 공용, Dmitry Fomin 의 CC0 영미식 도안, 출처 cards/LICENSE.md). 모양은 nori.css 의 .ncard.
 *   이 파일을 부르는 쪽은 cards/ 와 같은 폴더(hall/)에 있어야 한다(상대 경로). 좁은 카드에는 왼쪽 위에 큰 숫자 · 무늬를 덧그린다.
 * 족보 · 점수 계산은 없다(각 놀이 몫).
 *
 * ■ 카드 한 장 = { r: 1~13, s: 'S'|'H'|'D'|'C', id: 'S1', deck: 0 }
 *     r 1 = 에이스, 11 = J, 12 = Q, 13 = K.  s: 스페이드 ♠ · 하트 ♥ · 다이아 ♦ · 클로버 ♣
 *
 *   const shoe = Cards.shuffle(Cards.deck(6));   // 6벌 312장, crypto.getRandomValues 로 섞음(제자리 섞고 같은 배열을 돌려줌)
 *   const c = shoe.pop();
 *   Cards.deal(box, c);                          // box 에 카드 DOM 을 붙이며 「나눠 주는」 움직임 → 카드 요소
 *   const hole = Cards.deal(box, shoe.pop(), { down: true, delay: 150 });   // 엎어서, 150ms 뒤에
 *   Cards.flip(hole, true);                      // true 앞면 · false 뒷면 · 생략하면 뒤집기
 *
 *   Cards.el(card, { down, width, button })  붙이지 않은 카드 요소(움직임 없음). width 는 px — 기본 64(좁은 폰 56)
 *   Cards.el(null)                            뒷면만 있는 카드
 *   Cards.deal(box, card, { down, delay, width, button, from: [dx, dy] })   from = 날아오는 시작 자리(px)
 *   Cards.name(c) '스페이드 A'   Cards.rank(c) 'A'·'2'…'10'·'J'·'Q'·'K'   Cards.red(c) 하트 · 다이아면 true
 *   Cards.src(card | null) → 그림 파일 주소(뒷면은 null)   Cards.preload() → 53장 미리 받기(저절로 한 번)
 *   Cards.svg(card | null) → SVG 글(뒷면은 null)   Cards.suitSvg('H') → 무늬 하나 SVG(글 속에 쓸 때, 1em 크기)
 *   Cards.random(n) → 0 이상 n 미만 고른 정수(crypto)
 *
 *   상자에 class="ncards"(띄워 놓기) 또는 "ncards fan"(겹치기). 크기는 상자나 카드에 --cw: 52px 처럼.
 *   카드 요소의 class: down(뒷면) · dim(흐리게) · hi(금테). 요소.card 에 카드 자료가 들어 있다.
 *   움직임은 CSS — prefers-reduced-motion 이면 바로 나타난다(delay 도 0).
 */
(function () {
  'use strict';
  var SUITS = ['S', 'H', 'D', 'C'];
  var SUIT_NAME = { S: '스페이드', H: '하트', D: '다이아', C: '클로버' };
  var RANK = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
  var RED = '#b3261e', BLACK = '#1d1a16';
  // 무늬: 가운데 (0,0), 크기 약 20×20
  var PATH = {
    S: '<path d="M0-10C3-6 10-2 10 3.2C10 6.4 7.8 8 5.4 8C3.6 8 2 7.2 1.1 5.8C1.3 8 2.2 9.2 3.8 10H-3.8C-2.2 9.2-1.3 8-1.1 5.8C-2 7.2-3.6 8-5.4 8C-7.8 8-10 6.4-10 3.2C-10-2-3-6 0-10Z"/>',
    H: '<path d="M0 10C-2.4 6.8-10 2.4-10-3.4C-10-7.2-7.4-9.4-4.8-9.4C-2.4-9.4-.8-8 0-6C.8-8 2.4-9.4 4.8-9.4C7.4-9.4 10-7.2 10-3.4C10 2.4 2.4 6.8 0 10Z"/>',
    D: '<path d="M0-10.5C2.2-6.6 5-3.2 8.2 0C5 3.2 2.2 6.6 0 10.5C-2.2 6.6-5 3.2-8.2 0C-5-3.2-2.2-6.6 0-10.5Z"/>',
    C: '<path d="M0-10a4.6 4.6 0 0 1 3.3 7.8A4.6 4.6 0 1 1 1.2 5C1.3 7.6 2.2 9.2 3.8 10H-3.8C-2.2 9.2-1.3 7.6-1.2 5A4.6 4.6 0 1 1-3.3-2.2A4.6 4.6 0 0 1 0-10Z"/>'
  };
  var color = function (s) { return s === 'H' || s === 'D' ? RED : BLACK; };
  /* ── 그림 파일 ── */
  var DIR = 'cards/';
  var src = function (c) { return DIR + (c ? c.s + (RANK[c.r]) : 'back') + '.svg'; };
  // 면 하나 채우기. 그림 파일을 못 읽으면 글자 카드(.noimg: 큰 숫자 · 무늬, 뒷면은 바탕무늬)로 바꾼다
  function fill(face, c, back) {
    var i = new Image();
    i.alt = ''; i.draggable = false; i.decoding = 'async';
    i.addEventListener('error', function () {
      face.classList.add('noimg');
      i.remove();
      if (!back) face.insertAdjacentHTML('beforeend', '<svg class="ncard-mid" viewBox="-11 -11 22 22" aria-hidden="true"><g fill="' + color(c.s) + '">' + PATH[c.s] + '</g></svg>');
    });
    i.src = src(back ? null : c);
    face.appendChild(i);
    if (!back) face.insertAdjacentHTML('beforeend', corner(c));
  }
  // 좁은 카드에서만 보이는 큰 모서리 표시(nori.css .ncard-idx)
  function corner(c) {
    return '<span class="ncard-idx' + (c.r === 10 ? ' ten' : '') + '" aria-hidden="true" style="color:' + color(c.s) + '"><b>' + RANK[c.r] + '</b>' +
      '<svg viewBox="-11 -11 22 22"><g fill="' + color(c.s) + '">' + PATH[c.s] + '</g></svg></span>';
  }
  function svg(c) {
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 540" aria-hidden="true"><image href="' + src(c) + '" width="360" height="540"/></svg>';
  }
  var kept = null;
  function preload() {
    if (kept) return;
    kept = [null].concat(deck(1)).map(function (c) { var i = new Image(); i.src = src(c); return i; });
  }
  function suitSvg(s) {
    return '<svg viewBox="-11 -11 22 22" width="1em" height="1em" style="vertical-align:-.12em" role="img" aria-label="' + SUIT_NAME[s] + '"><g fill="' + color(s) + '">' + PATH[s] + '</g></svg>';
  }

  function deck(n) {
    var out = [];
    for (var d = 0; d < (n || 1); d++)
      SUITS.forEach(function (s) { for (var r = 1; r <= 13; r++) out.push({ r: r, s: s, id: s + r, deck: d }); });
    return out;
  }
  // 치우침 없는 0..n-1
  function random(n) {
    var buf = new Uint32Array(1), limit = Math.floor(4294967296 / n) * n;
    do crypto.getRandomValues(buf); while (buf[0] >= limit);
    return buf[0] % n;
  }
  function shuffle(a) {
    for (var i = a.length - 1; i > 0; i--) { var j = random(i + 1), t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }

  var rank = function (c) { return RANK[c.r]; };
  var name = function (c) { return SUIT_NAME[c.s] + ' ' + RANK[c.r]; };
  function label(node) {
    node.setAttribute('aria-label', node.classList.contains('down') || !node.card ? '엎어 놓은 카드' : name(node.card));
  }
  function el(card, o) {
    o = o || {};
    var node = document.createElement(o.button ? 'button' : 'span');
    if (o.button) node.type = 'button'; else node.setAttribute('role', 'img');
    node.className = 'ncard' + (o.down || !card ? ' down' : '');
    if (o.width) node.style.setProperty('--cw', o.width + 'px');
    node.card = card || null;
    var inner = document.createElement('span'); inner.className = 'ncard-in';
    var front = document.createElement('span'); front.className = 'ncard-face ncard-front';
    var back = document.createElement('span'); back.className = 'ncard-face ncard-back';
    // 엎어 놓은 카드의 앞면은 뒤집을 때 그린다(화면 구조에서 미리 읽히지 않게)
    if (card && !o.down) fill(front, card);
    fill(back, card, true);
    inner.appendChild(front); inner.appendChild(back); node.appendChild(inner);
    label(node);
    return node;
  }
  function flip(node, up) {
    if (!node.card) return;
    if (up === undefined) up = node.classList.contains('down');
    var front = node.querySelector('.ncard-front');
    if (up && !front.firstChild) fill(front, node.card);
    node.classList.toggle('down', !up);
    label(node);
  }
  function deal(box, card, o) {
    o = o || {};
    var node = el(card, o);
    node.classList.add('deal');
    var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (o.delay && !reduce) node.style.animationDelay = o.delay + 'ms';
    if (o.from) { node.style.setProperty('--dx', o.from[0] + 'px'); node.style.setProperty('--dy', o.from[1] + 'px'); }
    node.addEventListener('animationend', function () { node.classList.remove('deal'); node.style.animationDelay = ''; }, { once: true });
    box.appendChild(node);
    return node;
  }

  window.Cards = {
    SUITS: SUITS, deck: deck, shuffle: shuffle, random: random, svg: svg, src: src, preload: preload, suitSvg: suitSvg,
    el: el, deal: deal, flip: flip, name: name, rank: rank,
    red: function (c) { return c.s === 'H' || c.s === 'D'; }
  };
  // 화면이 뜬 뒤 한가할 때 미리 받아 둔다(뒤집을 때 빈 카드가 보이지 않게)
  var idle = window.requestIdleCallback || function (f) { setTimeout(f, 300); };
  if (document.readyState === 'complete') idle(preload); else window.addEventListener('load', function () { idle(preload); });
})();

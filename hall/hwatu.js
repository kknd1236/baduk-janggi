/* hwatu.js — 화투 패 공용 모듈 (놀이 규칙 없음: 고스톱 · 섯다는 쓰는 쪽에서)

 넣기
   <link rel="stylesheet" href="hwatu.css">
   <script src="hwatu.js"></script>          // window.Hwatu

 패 자료 (바뀌지 않는 객체)
   Hwatu.CARDS          48장 (달 순, 달 안에서는 광 → 열끗 → 띠 → 피)
   Hwatu.BONUS          보너스 패 3장: 'b2a' 'b2b'(보너스 쌍피) · 'b3'(삼피). 48장에는 없음
   Hwatu.MONTHS         ['', '솔', '매조', '벚꽃', '흑싸리', '난초', '모란', '홍싸리', '공산', '국진', '단풍', '오동', '비']
   Hwatu.byId('m01g')   → 카드
   카드 = {
     id,                // 'm01g'(광) 'm02y'(열끗) 'm01t'(띠) 'm01p1' 'm01p2'(피) 'm11s' 'm12s'(쌍피) 'b2a' 'b3'
     month,             // 1~12 (보너스 0)
     monthName,         // '솔' …
     type,              // 'gwang' | 'yeol' | 'tti' | 'pi'
     typeName,          // '광' | '열끗' | '띠' | '피'
     pi,                // 피 장수: 피 1, 쌍피 2, 삼피 3, 그 밖 0
     bi,                // 비광(12월 광)만 true
     dan,               // 'hong'(1·2·3 띠) | 'cheong'(6·9·10) | 'cho'(4·5·7) | null
     godori,            // 2·4·8월 열끗
     ssangpi,           // pi === 2
     gukjin,            // 9월 열끗 — 쌍피로도 쓸 수 있음(어느 쪽으로 셀지는 놀이에서)
     biTti,             // 12월 띠 (dan 은 null)
     bonus,             // 보너스 패
     name               // '1월 솔 광', '9월 국진 열끗', '보너스 삼피'
   }

 덱 · 섞기 · 정렬 (모두 새 배열을 돌려줌)
   const deck = Hwatu.createDeck();                 // 48장
   const deck2 = Hwatu.createDeck({ bonus: true }); // +3장. bonus: ['b2a', 'b3'] 처럼 골라도 됨
   const mixed = Hwatu.shuffle(deck);               // crypto.getRandomValues
   Hwatu.sort(hand);                                // 달 순(같은 달은 광 → 열끗 → 띠 → 피, 보너스 끝)
   Hwatu.sort(captured, 'type');                    // 종류 순(같은 종류는 달 순)

 섯다
   Hwatu.seotdaDeck()        // 20장(1~10월 두 장씩: 1·3광+띠, 8광+8열, 나머지 열끗+띠)
   Hwatu.seotdaInfo(card)    // { month, gwang, yeol, mark } — 20장 밖의 패면 null
                             //   gwang: 1·3·8 광, yeol: 4·7·9 열끗, mark: '1광'|'3광'|'8광'|'4열'|'7열'|'9열'|''
                             //   (족보 판정은 쓰는 쪽에서)

 화면
   const el = Hwatu.el(card);                         // <span class="hw" data-id="m01g">
   Hwatu.el(card, { faceDown: true });                // 뒷면으로
   Hwatu.el(null);                                    // 모르는 패(상대 손패) — DOM 에 패 정보 없음
   Hwatu.el(card, { button: true, width: 40, num: true });
       // button: <button>(누를 수 있게), width: px, num: 이 패만 달 숫자 보이기, mark:true 섯다 표시(광·열 대신 '1광' 등)
   Hwatu.flip(el);  Hwatu.flip(el, true);             // 뒤집기 / true = 앞면, false = 뒷면
   Hwatu.setCard(el, card);                           // 패 바꾸기(모르는 패를 밝힐 때: setCard 뒤 flip(el, true))
   Hwatu.select(el, true);                            // 고른 표시 (class is-sel)
   await Hwatu.move(el, () => floor.appendChild(el)); // DOM 을 옮기면 그 사이를 CSS 로 날아감
   await Hwatu.move([a, b], () => pile.append(a, b)); // 여러 장 한 번에
   Hwatu.setNumbers(true);                            // 달 숫자 도움 전체 켜기/끄기 (localStorage 'bj.hwatu.num')
   Hwatu.numbers();                                   // 지금 값
   Hwatu.svg(card) / Hwatu.backSvg()                  // <svg> 문자열만 필요할 때(48장은 <image href> 로 도안 파일을 가리킴)
   Hwatu.imageUrl(card)                               // 'hwatu/m01g.svg' 의 전체 주소(보너스는 '')
   await Hwatu.ready;                                 // 48장 미리 불러오기 끝(안 기다려도 됨)

 출처 (CC BY-SA 4.0 — 패를 보이는 화면은 반드시 함께 보일 것, 예: 규칙 접이 아래)
   el.textContent = Hwatu.credit;
   그림 파일은 hwatu.js 옆 hwatu/ 폴더(배포할 때 LICENSE.md 와 함께 담을 것)

   크기: 아무 조상에 CSS 변수 --hw-w (기본 56px). 높이는 1.6배. 폰 34~40px 권장.
     .floor { --hw-w: 40px; }
   패에 클래스를 더해 쓰면 됨: el.classList.add('is-dim')  // is-dim 흐리게, is-hint 놓을 수 있는 자리 테두리
   움직임은 prefers-reduced-motion 이면 바로 끝남.

 예
   const hand = Hwatu.sort(Hwatu.shuffle(Hwatu.createDeck()).slice(0, 10));
   hand.forEach(c => {
     const el = Hwatu.el(c, { button: true });
     el.onclick = () => Hwatu.move(el, () => floor.appendChild(el));
     myHand.appendChild(el);
   });
*/
(function () {
  'use strict';

  const MONTHS = ['', '솔', '매조', '벚꽃', '흑싸리', '난초', '모란', '홍싸리', '공산', '국진', '단풍', '오동', '비'];
  const TYPE_NAME = { gwang: '광', yeol: '열끗', tti: '띠', pi: '피' };
  const TYPE_ORDER = { gwang: 0, yeol: 1, tti: 2, pi: 3 };

  /* ── 패 자료 ── */
  // g 광 · y 열끗 · t 띠 · p 피(1 · 2) · s 쌍피
  const SPEC = ['', 'g t p1 p2', 'y t p1 p2', 'g t p1 p2', 'y t p1 p2', 'y t p1 p2', 'y t p1 p2',
    'y t p1 p2', 'g y p1 p2', 'y t p1 p2', 'y t p1 p2', 'g s p1 p2', 'g y t s'];
  const DAN = { 1: 'hong', 2: 'hong', 3: 'hong', 4: 'cho', 5: 'cho', 7: 'cho', 6: 'cheong', 9: 'cheong', 10: 'cheong' };

  function make(month, code) {
    const type = code === 'g' ? 'gwang' : code === 'y' ? 'yeol' : code === 't' ? 'tti' : 'pi';
    const ssang = code === 's';
    const c = {
      id: 'm' + String(month).padStart(2, '0') + code,
      month, monthName: MONTHS[month], type, typeName: TYPE_NAME[type],
      pi: type === 'pi' ? (ssang ? 2 : 1) : 0,
      bi: month === 12 && type === 'gwang',
      dan: type === 'tti' ? (DAN[month] || null) : null,
      godori: type === 'yeol' && (month === 2 || month === 4 || month === 8),
      ssangpi: ssang,
      gukjin: month === 9 && type === 'yeol',
      biTti: month === 12 && type === 'tti',
      bonus: false,
    };
    const kind = c.bi ? '비광' : ssang ? '쌍피' : c.typeName;
    c.name = `${month}월 ${c.monthName} ${kind}`;
    return Object.freeze(c);
  }
  function makeBonus(id, pi) {
    return Object.freeze({
      id, month: 0, monthName: '보너스', type: 'pi', typeName: '피', pi,
      bi: false, dan: null, godori: false, ssangpi: pi === 2, gukjin: false, biTti: false, bonus: true,
      name: pi === 3 ? '보너스 삼피' : '보너스 쌍피',
    });
  }

  const CARDS = [];
  for (let m = 1; m <= 12; m++) SPEC[m].split(' ').forEach(code => CARDS.push(make(m, code)));
  Object.freeze(CARDS);
  const BONUS = Object.freeze([makeBonus('b2a', 2), makeBonus('b2b', 2), makeBonus('b3', 3)]);
  const BY_ID = new Map(CARDS.concat(BONUS).map(c => [c.id, c]));
  const byId = id => BY_ID.get(id) || null;

  /* ── 덱 ── */
  function createDeck(opts) {
    const b = opts && opts.bonus;
    const extra = b === true ? BONUS : Array.isArray(b) ? b.map(byId).filter(c => c && c.bonus) : [];
    return CARDS.concat(extra);
  }
  function randInt(n) {
    const buf = new Uint32Array(1);
    const limit = Math.floor(0x100000000 / n) * n;
    do { crypto.getRandomValues(buf); } while (buf[0] >= limit);
    return buf[0] % n;
  }
  function shuffle(cards) {
    const a = cards.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = randInt(i + 1);
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }
  function sort(cards, by) {
    const month = c => c.bonus ? 13 : c.month;
    const kind = c => TYPE_ORDER[c.type] * 10 - c.pi;
    return cards.slice().sort((a, b) => by === 'type'
      ? (kind(a) - kind(b)) || (month(a) - month(b)) || a.id.localeCompare(b.id)
      : (month(a) - month(b)) || (kind(a) - kind(b)) || a.id.localeCompare(b.id));
  }

  /* ── 섯다 ── */
  const SEOTDA_IDS = ['m01g', 'm01t', 'm02y', 'm02t', 'm03g', 'm03t', 'm04y', 'm04t', 'm05y', 'm05t',
    'm06y', 'm06t', 'm07y', 'm07t', 'm08g', 'm08y', 'm09y', 'm09t', 'm10y', 'm10t'];
  const seotdaDeck = () => SEOTDA_IDS.map(byId);
  function seotdaInfo(card) {
    if (!card || !SEOTDA_IDS.includes(card.id)) return null;
    const m = card.month;
    const gwang = card.type === 'gwang';
    const yeol = card.type === 'yeol' && (m === 4 || m === 7 || m === 9);
    return { month: m, gwang, yeol, mark: gwang ? m + '광' : yeol ? m + '열' : '' };
  }

  /* ── 그림 ── 48장은 공개 도안 SVG(hwatu/<id>.svg, CC BY-SA 4.0 — hwatu/LICENSE.md).
     보너스 패와 뒷면만 여기서 그린다. 원본 비율(103:168)은 패 상자(1:1.6)에 맞춰 늘린다 */
  const CREDIT = '화투 그림: Louie Mantia, Jr. · Marcus Richert · Spenĉjo (Wikimedia Commons, 파일 크기 줄임) — CC BY-SA 4.0 creativecommons.org/licenses/by-sa/4.0';
  // 패를 넣는 화면이 어느 폴더에 있든 hwatu.js 옆의 hwatu/ 를 봄(상대 경로 — 오프라인 앱에서도 됨)
  const SCRIPT = typeof document !== 'undefined' && document.currentScript && document.currentScript.src;
  const BASE = SCRIPT ? new URL('hwatu/', SCRIPT).href : 'hwatu/';   // node(교재 그림 도구)에서는 hall/ 기준 상대 경로
  const imageUrl = card => card && !card.bonus ? BASE + card.id + '.svg' : '';

  const C = { red: '#e0241b', ink: '#121010', white: '#f8f6ef', yellow: '#f6c414', rim: '#7d0f0a' };
  const OL = w => ` stroke="${C.ink}" stroke-width="${w}"`;
  const R = (x, y, w, h, fill, rx, extra) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"${rx ? ` rx="${rx}"` : ''}${extra || ''}/>`;
  const O = (x, y, r, fill, extra) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"${extra || ''}/>`;
  const T = (x, y, s, size, fill) => `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" text-anchor="middle" dominant-baseline="central" font-weight="700" font-family="'Gowun Batang','Nanum Myeongjo',Batang,serif">${s}</text>`;
  const SVG_OPEN = '<svg viewBox="0 0 100 160" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">';
  const RIM = `<rect x=".6" y=".6" width="98.8" height="158.8" rx="7.6" fill="none" stroke="${C.rim}" stroke-width="1.2"/></svg>`;

  function coin(x, y, r) {
    return O(x, y, r, C.yellow, OL(2.4)) + O(x, y, r * .72, 'none', OL(1.2)) + R(x - r * .26, y - r * .26, r * .52, r * .52, C.white, 0, OL(1.6));
  }
  function bonusSvg(c) {
    const coins = c.pi === 3 ? coin(50, 52, 20) + coin(30, 88, 20) + coin(70, 88, 20) : coin(36, 54, 22) + coin(62, 82, 22);
    return SVG_OPEN + R(0, 0, 100, 160, C.red, 8) + R(6, 6, 88, 148, C.white) + R(6, 6, 88, 22, C.ink) + T(50, 17.5, '덤', 17, C.white) +
      coins + R(6, 116, 88, 38, C.red) + T(50, 136, c.pi === 3 ? '삼피' : '쌍피', 30, C.white) + RIM;
  }
  function svg(card) {   // 패 앞면 <svg> (48장은 도안 파일을 <image> 로 담음)
    if (!card) return backSvg();
    if (card.bonus) return bonusSvg(card);
    return SVG_OPEN + `<image href="${imageUrl(card)}" width="100" height="160" preserveAspectRatio="none"/></svg>`;
  }
  function backSvg() {   // 뒷면: 무늬 없는 붉은 패
    return SVG_OPEN + R(0, 0, 100, 160, C.red, 8) +
      '<rect x="5" y="5" width="90" height="150" rx="5" fill="none" stroke="#c81a12" stroke-width="2"/>' + RIM;
  }
  // 48장 미리 불러오기. await Hwatu.ready (못 받은 장이 있어도 끝남)
  const PRELOAD = typeof Image === 'function' ? CARDS.map(c => { const i = new Image(); i.src = imageUrl(c); return i; }) : [];
  const ready = Promise.all(PRELOAD.map(i => i.decode().catch(() => {}))).then(() => {});

  /* ── DOM ── */
  const reduced = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);

  function setCard(el, card, opts) {
    const mark = opts && 'mark' in opts ? opts.mark : el.dataset.mark === '1';
    const front = el.querySelector('.hw-front');
    el.querySelector('.hw-n').textContent = card && card.month ? card.month : '';
    const info = card && mark ? seotdaInfo(card) : null;
    el.querySelector('.hw-mark').textContent = info ? info.mark : '';
    if (card) { el.dataset.id = card.id; front.innerHTML = svg(card); }
    else { delete el.dataset.id; front.innerHTML = ''; }
    label(el);
    return el;
  }
  function label(el) {
    const card = byId(el.dataset.id);
    el.setAttribute('aria-label', el.classList.contains('is-down') || !card ? '뒤집힌 화투 패' : card.name);
  }
  function makeEl(card, opts) {
    const o = opts || {};
    const el = document.createElement(o.button ? 'button' : 'span');
    if (o.button) el.type = 'button';
    else el.setAttribute('role', 'img');
    el.className = 'hw';
    if (o.faceDown || !card) el.classList.add('is-down');
    if (o.num) el.classList.add('hw-show-num');
    if (o.mark) el.dataset.mark = '1';
    if (o.width) el.style.setProperty('--hw-w', o.width + 'px');
    el.innerHTML = '<span class="hw-in"><span class="hw-face hw-front"></span><span class="hw-face hw-back">' + backSvg() +
      '</span></span><span class="hw-n" aria-hidden="true"></span><span class="hw-mark" aria-hidden="true"></span>';
    return setCard(el, card, { mark: !!o.mark });
  }
  function flip(el, faceUp) {
    const up = faceUp === undefined ? el.classList.contains('is-down') : !!faceUp;
    el.classList.toggle('is-down', !up);
    label(el);
    return el;
  }
  function select(el, on) {
    const v = on === undefined ? !el.classList.contains('is-sel') : !!on;
    el.classList.toggle('is-sel', v);
    if (el.tagName === 'BUTTON') el.setAttribute('aria-pressed', String(v));
    return el;
  }

  // 옮기기 전 자리를 재고, mutate 로 DOM 을 바꾼 뒤, 옛 자리에서 새 자리로 CSS transition
  function move(els, mutate) {
    const list = els instanceof Element ? [els] : Array.from(els);
    const from = list.map(el => el.isConnected ? el.getBoundingClientRect() : null);
    mutate();
    if (reduced()) return Promise.resolve();
    return Promise.all(list.map((el, i) => {
      const a = from[i];
      if (!a || !a.width || !el.isConnected) return null;
      el.classList.remove('hw-moving');
      el.style.translate = el.style.scale = '';
      const b = el.getBoundingClientRect();
      const dx = a.left + a.width / 2 - b.left - b.width / 2, dy = a.top + a.height / 2 - b.top - b.height / 2;
      if (!b.width || (Math.abs(dx) < 1 && Math.abs(dy) < 1)) return null;
      el.style.translate = `${dx}px ${dy}px`;
      el.style.scale = String(a.width / b.width);
      void el.offsetWidth;
      el.classList.add('hw-moving');
      el.style.translate = el.style.scale = '';
      return new Promise(done => {
        let over = false;
        const end = e => {
          if (over || (e && (e.target !== el || e.propertyName !== 'translate'))) return;
          over = true;
          el.classList.remove('hw-moving');
          el.removeEventListener('transitionend', end);
          done();
        };
        el.addEventListener('transitionend', end);
        setTimeout(end, 600);   // 숨은 탭처럼 transitionend 가 안 오는 때
      });
    })).then(() => {});
  }

  /* ── 달 숫자 도움 ── */
  const NUM_KEY = 'bj.hwatu.num';
  const numbers = () => document.documentElement.classList.contains('hw-nums');
  function setNumbers(on, save) {
    document.documentElement.classList.toggle('hw-nums', !!on);
    if (save !== false) { try { localStorage.setItem(NUM_KEY, on ? '1' : '0'); } catch (e) { /* 저장 못 해도 됨 */ } }
  }
  try { setNumbers(localStorage.getItem(NUM_KEY) === '1', false); } catch (e) { /* 무시 */ }
  window.addEventListener('storage', e => { if (e.key === NUM_KEY) setNumbers(e.newValue === '1', false); });

  window.Hwatu = Object.freeze({
    CARDS, BONUS, MONTHS: Object.freeze(MONTHS), byId,
    createDeck, shuffle, sort,
    seotdaDeck, seotdaInfo,
    el: makeEl, setCard, flip, select, move, setNumbers, numbers, svg, backSvg,
    imageUrl, ready, credit: CREDIT,
  });
})();

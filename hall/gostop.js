/* 고스톱 · 맞고 화면. 규칙은 gostop_rules.js, 상대는 gostop_ai.js, 패 그림은 hwatu.js, 돈은 wallet.js(NoriTable).
   주소 gostop.html = 고스톱, gostop.html#matgo = 맞고. 내 자리는 0, 차례는 0 → 1(오른쪽) → 2(왼쪽). */
(function () {
  'use strict';
  const H = window.Hwatu, G = window.GoRules, AI = window.GoAI, N = window.NoriTable, W = window.BJWallet, C = window.GoCoach;
  const $ = id => document.getElementById(id);
  const fmt = N.fmt;
  const NAMES = { gostop: '고스톱', matgo: '맞고' };
  const DEPOSIT = 10;   // 보증금 = 점당 × 10 = 판을 시작할 수 있는 잔액

  const store = {
    get(k, d) { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  };
  const modeOfHash = () => location.hash === '#matgo' ? 'matgo' : 'gostop';
  let mode = modeOfHash();
  const T = N.mount({ game: mode === 'matgo' ? ['matgo', 'gostop'] : ['gostop', 'matgo'] });

  const opt = Object.assign({ rate: 100, bonus: false, opp: 'kim' }, store.get('bj.gostop.opt', {}));
  const tableState = () => { const t = store.get('bj.gostop.table', {}); return t[mode] || null; };
  const saveTable = v => { const t = store.get('bj.gostop.table', {}); t[mode] = v; store.set('bj.gostop.table', t); };

  let state = null, seats = [], rate = opt.rate, roundId = null, token = 0, busy = false;
  let practice = false, picked = null, reco = null, news = [];   // 연습: 고른 패 · 추천 · 방금 있었던 일
  const els = new Map();        // 패 id → 패 DOM
  const slots = new Array(12);  // 바닥 자리 12칸에 놓인 달
  const pickTrio = () => H.shuffle(AI.PROFILES);
  const trio = pickTrio();      // 고스톱 상대 두 사람(화면을 열 때 뽑음)

  const sleep = ms => new Promise(r => setTimeout(r, ms));
  function h(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function button(text, cls, on) {
    const b = h('button', 'nbtn' + (cls ? ' ' + cls : ''), text);
    b.type = 'button';
    b.addEventListener('click', on);
    return b;
  }
  const playing = () => !!state && state.phase !== 'over';
  const myTurn = () => playing() && state.turn === 0 && state.phase !== 'draw' && state.phase !== 'resolve';
  const nameOf = p => p === 0 ? '나' : seats[p].name;

  /* ── 설정 줄 ── */
  AI.PROFILES.forEach(p => { const o = h('option', null, p.name); o.value = p.id; $('opp').appendChild(o); });
  $('opp').value = opt.opp;
  if (!$('opp').value) $('opp').selectedIndex = 0;
  $('rate').value = String(opt.rate);
  if (!$('rate').value) $('rate').value = '100';
  $('bonus').checked = !!opt.bonus;

  function setupInfo() {
    const r = Number($('rate').value), need = r * DEPOSIT, ok = W.balance() >= need, t = tableState();
    const pr = $('practice').checked;
    $('rate').disabled = pr;
    $('start').textContent = pr ? '연습 시작' : '판 시작';
    if (pr) {
      $('start').disabled = false;
      $('setupMsg').textContent = '냥이 오가지 않고 치부책에도 안 남음. 차례마다 풀이가 나옴.';
      return;
    }
    $('start').disabled = !ok;
    $('setupMsg').textContent = !ok ? '점당 ' + fmt(r) + '은 잔액 ' + fmt(need) + ' 이상 필요.'
      : '보증금 ' + fmt(need) + ' · ' + (mode === 'matgo' ? '7점' : '3점') + '에 남' + (t && t.carry ? ' · 나가리 뒤라 이번 판 ' + Math.pow(2, t.carry) + '배' : '');
  }
  function showSetup(on) {
    $('setup').hidden = !on;
    document.querySelectorAll('.gs-tabs .nbtn').forEach(b => { b.disabled = !on; });
    if (on) setupInfo();
  }
  function applyMode() {
    document.title = NAMES[mode];
    $('title').textContent = NAMES[mode];
    document.querySelectorAll('.gs-tabs .nbtn').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mode === mode)));
    $('oppWrap').hidden = mode !== 'matgo';
    T.game = mode;
    clearTable();
    setupInfo();
  }
  document.querySelectorAll('.gs-tabs .nbtn').forEach(b => b.addEventListener('click', () => {
    if (playing() || b.dataset.mode === mode) return;
    history.replaceState(null, '', location.pathname + location.search + (b.dataset.mode === 'matgo' ? '#matgo' : ''));
    mode = b.dataset.mode;
    applyMode();
  }));
  window.addEventListener('hashchange', () => {
    const m = modeOfHash();
    if (m === mode) return;
    if (playing()) { history.replaceState(null, '', location.pathname + location.search + (mode === 'matgo' ? '#matgo' : '')); return; }
    mode = m;
    applyMode();
  });
  $('rate').addEventListener('change', setupInfo);
  $('practice').addEventListener('change', setupInfo);
  window.addEventListener('bj:wallet', () => { if (!$('setup').hidden) setupInfo(); });
  $('setup').addEventListener('submit', e => { e.preventDefault(); start(); });

  const numBtn = $('numBtn');
  const numDraw = () => numBtn.setAttribute('aria-pressed', String(H.numbers()));
  numBtn.addEventListener('click', () => { H.setNumbers(!H.numbers()); numDraw(); });
  numDraw();

  /* ── 판 ── */
  function seatList() {
    if (mode === 'matgo') return [null, AI.PROFILES.find(p => p.id === opt.opp) || AI.PROFILES[0]];
    return [null, trio[0], trio[1]];
  }

  function clearTable() {
    token++;
    state = null;
    closeSheet();
    els.forEach(e => e.remove());
    els.clear();
    slots.fill(0);
    seats = seatList();
    $('shout').textContent = '';
    $('floor').textContent = '';
    for (let i = 0; i < 12; i++) $('floor').appendChild(h('div', 'gs-slot'));
    $('deck').textContent = '';
    $('deckN').textContent = '';
    $('hand').textContent = '';
    $('handBtns').textContent = '';
    $('meCaps').textContent = '';
    $('meInfo').textContent = '';
    $('me').classList.remove('turn');
    picked = reco = null;
    news = [];
    $('coach').hidden = true;
    $('practiceBar').hidden = true;
    buildOpps();
    $('status').textContent = '「판 시작」을 누르면 패를 돌림';
  }

  function buildOpps() {
    const box = $('opps');
    box.textContent = '';
    // 왼쪽에 2번, 오른쪽에 1번
    const order = seats.length === 3 ? [2, 1] : [1];
    order.forEach(p => {
      const d = h('div', 'gs-opp');
      d.id = 'opp' + p;
      const info = h('span', 'nori-upright gs-info');
      info.appendChild(h('b', null, seats[p].name));
      d.appendChild(info);
      const hand = h('div', 'gs-opphand');
      hand.setAttribute('role', 'img');
      d.appendChild(hand);
      d.appendChild(h('div', 'gs-caps'));
      const bubble = h('div', 'gs-bubble nori-upright');
      bubble.hidden = true;
      d.appendChild(bubble);
      box.appendChild(d);
    });
  }

  let bubbleTimers = [];
  function talk(p, key, ms) {
    if (!p || !$('opp' + p)) return;
    const box = $('opp' + p).querySelector('.gs-bubble');
    box.textContent = '';
    box.appendChild(h('span', null, seats[p].lines[key]));
    box.hidden = false;
    clearTimeout(bubbleTimers[p]);
    bubbleTimers[p] = setTimeout(() => { box.hidden = true; }, ms || 2200);
  }

  async function start() {
    if (playing()) return;
    rate = Number($('rate').value);
    opt.rate = rate;
    opt.bonus = $('bonus').checked;
    opt.opp = $('opp').value;
    store.set('bj.gostop.opt', opt);
    clearTable();
    practice = $('practice').checked;
    let t = { dealer: 0, carry: 0 };   // 연습은 내가 먼저. 진짜 판의 선 · 나가리 배수는 건드리지 않음
    if (!practice) {
      const id = T.bet(rate * DEPOSIT, '보증금');
      if (!id) { setupInfo(); return; }
      roundId = id;
      t = tableState() || { dealer: Math.floor(Math.random() * seats.length), carry: 0 };
    }
    // 달 숫자 도움: 연습에서는 켜고, 진짜 판에서는 저장해 둔 대로
    let savedNum = false;
    try { savedNum = localStorage.getItem('bj.hwatu.num') === '1'; } catch (e) {}
    H.setNumbers(practice || savedNum, false);
    numDraw();
    $('practiceBar').hidden = !practice;
    state = G.newGame({ mode, dealer: t.dealer, carry: t.carry, bonus: opt.bonus, ask: [true] });
    showSetup(false);
    busy = true;   // 패를 돌리는 동안에는 누르지 못함(진행이 두 갈래가 되지 않게)
    const my = token;
    for (let p = 1; p < seats.length; p++) talk(p, 'hello');
    $('status').textContent = (state.dealer === 0 ? '내가' : nameOf(state.dealer) + ' 님이') + ' 선.' + (state.carry ? ' 이번 판은 ' + Math.pow(2, state.carry) + '배!' : '');
    $('table').scrollIntoView({ block: 'nearest' });
    if (practice) drawCoach('같은 달(같은 그림)끼리 짝지어 가져오는 놀이. 패 돌리는 중…');
    took = 0;
    if (!practice) snd('coin-stack');
    // 섞기 「착착착」 두 번 → 패 돌리기(몇 장씩 툭툭 던져 줌) — 12-04 실제 판처럼
    snd('hwatu-riffle', { delay: .05 }); snd('hwatu-riffle', { delay: .62, volume: .7, rate: 1.05 });
    [1.25, 1.42, 1.6, 1.78].forEach((d, i) => snd(i % 2 ? 'hwatu-deal' : 'hwatu-place', { delay: d, volume: .75 }));
    await render();
    await sleep(500);
    if (my !== token) return;
    run();
  }

  /* ── 그리기 ── */
  function elFor(card) {
    let e = els.get(card.id);
    if (!e) {
      e = H.el(card, { button: true });
      e.disabled = true;
      e.addEventListener('click', () => clickCard(card.id));
      e.addEventListener('pointerenter', () => peek(e, true));
      e.addEventListener('pointerleave', () => peek(e, false));
      e.addEventListener('focus', () => peek(e, true));
      e.addEventListener('blur', () => peek(e, false));
      els.set(card.id, e);
    }
    return e;
  }
  function peek(el, on) {
    if (on && el.parentNode !== $('hand')) return;
    const m = H.byId(el.dataset.id).month;
    $('floor').querySelectorAll('.gs-slot').forEach((s, i) => s.classList.toggle('peek', on && !!m && slots[i] === m));
  }

  const GROUPS = [['gwang', '광'], ['yeol', '열'], ['tti', '띠'], ['pi', '피']];
  function capBoxes(box) {
    if (box.childNodes.length !== 4) {
      box.textContent = '';
      GROUPS.forEach(([k]) => {
        const g = h('div', 'gs-cg ' + k);
        g.appendChild(h('div'));
        g.appendChild(h('small'));
        box.appendChild(g);
      });
    }
    return box.childNodes;
  }

  function info(p, box) {
    const pl = state.players[p], sc = G.score(pl);
    box.textContent = '';
    box.appendChild(h('b', null, p === 0 ? '나' : seats[p].name));
    if (state.dealer === p) box.appendChild(h('span', 'gs-badge', '선'));
    box.appendChild(h('span', 'gs-badge pt', sc.total + '점'));
    if (pl.go) box.appendChild(h('span', 'gs-badge go', pl.go + '고'));
    if (pl.shake) box.appendChild(h('span', 'gs-badge go', '×' + Math.pow(2, pl.shake)));
    if (pl.ppuk) box.appendChild(h('span', 'gs-badge', '뻑 ' + pl.ppuk));
  }

  /* origin: 패 id → 처음 나타날 자리(상대 손 따위). 없으면 더미에서 */
  function render(origin) {
    origin = origin || {};
    const S = state, plan = [];

    // 바닥: 달마다 한 칸, 비면 칸을 돌려줌
    const months = new Set(S.floor.map(c => c.month));
    for (let i = 0; i < 12; i++) if (slots[i] && !months.has(slots[i])) slots[i] = 0;
    months.forEach(m => { if (!slots.includes(m)) { const i = slots.findIndex(x => !x); if (i >= 0) slots[i] = m; } });
    const floorBoxes = $('floor').childNodes;
    S.floor.forEach(c => plan.push([c, floorBoxes[slots.indexOf(c.month)]]));
    floorBoxes.forEach((b, i) => b.classList.toggle('ppuk', !!slots[i] && S.ppuk[slots[i]] != null));

    H.sort(S.players[0].hand).forEach(c => plan.push([c, $('hand')]));

    S.players.forEach((pl, p) => {
      const box = p === 0 ? $('meCaps') : $('opp' + p).querySelector('.gs-caps');
      const groups = capBoxes(box), sc = G.score(pl);
      const lists = { gwang: [], yeol: [], tti: [], pi: [] };
      pl.cap.forEach(c => lists[c.gukjin && sc.gukjinAsPi ? 'pi' : c.type].push(c));
      GROUPS.forEach(([k, label], i) => {
        lists[k].forEach(c => plan.push([c, groups[i].firstChild]));
        const n = k === 'pi' ? sc.pi : lists[k].length;
        groups[i].lastChild.textContent = n ? label + ' ' + n : '';
        groups[i].hidden = !n;
      });
      if (p) {
        info(p, $('opp' + p).querySelector('.gs-info'));
        $('opp' + p).classList.toggle('turn', playing() && S.turn === p);
        const hand = $('opp' + p).querySelector('.gs-opphand');
        hand.setAttribute('aria-label', seats[p].name + ' 손패 ' + pl.hand.length + '장');
        // 날아갈 자리를 재도록 뒷면 수를 맞춤
        while (hand.querySelectorAll('.hw:not([data-id])').length > pl.hand.length) hand.querySelector('.hw:not([data-id])').remove();
        while (hand.querySelectorAll('.hw:not([data-id])').length < pl.hand.length) hand.appendChild(H.el(null));
      }
    });
    info(0, $('meInfo'));
    $('me').classList.toggle('turn', playing() && S.turn === 0);

    const deck = $('deck');
    if (S.deck.length && !deck.querySelector('.hw:not([data-id])')) deck.appendChild(H.el(null));
    if (!S.deck.length) deck.querySelectorAll('.hw:not([data-id])').forEach(e => e.remove());
    $('deckN').textContent = S.deck.length + '장';

    const keep = new Set(plan.map(x => x[0].id));
    els.forEach((e, id) => { if (!keep.has(id)) { e.remove(); els.delete(id); } });
    const list = plan.map(([c]) => {
      const e = elFor(c);
      if (!e.isConnected) (origin[c.id] || deck).appendChild(e);
      return e;
    });
    const done = H.move(list, () => plan.forEach(([, box], i) => box.appendChild(list[i])));
    controls();
    return done;
  }

  // 지금 누를 수 있는 것: 손패 · 바닥의 고를 패 · 뒤집기 단추
  function controls() {
    const S = state, me = S.players[0], turn = myTurn() && !busy;
    const floorMonths = new Set(S.floor.map(c => c.month));
    const opts = turn && (S.phase === 'pickHand' || S.phase === 'pickDraw') ? S.options.map(c => c.id) : [];
    els.forEach((e, id) => {
      const inHand = e.parentNode === $('hand'), card = H.byId(id), pick = opts.includes(id);
      e.disabled = !(inHand ? turn && S.phase === 'play' : pick);
      e.classList.toggle('gs-pick', pick);
      e.classList.toggle('is-hint', pick || (inHand && playing() && (card.bonus || floorMonths.has(card.month))));
      e.classList.toggle('gs-reco', inHand && turn && !!reco && !!reco.card && reco.card.id === id);
      H.select(e, inHand && turn && picked === id);
    });
    const btns = $('handBtns');
    btns.textContent = '';
    if (turn && S.phase === 'play' && me.flips > 0) {
      btns.appendChild(button('뒤집기만 (' + me.flips + '번 남음)', 'nori-upright', () => act({ type: 'flip' })));
      btns.scrollIntoView({ block: 'nearest' });   // 휴대폰: 판 바닥 아래에 숨지 않게
    }
  }

  /* ── 일어난 일 보여 주기 ── */
  const SHOUT = { '스톱': '스톱!', '덤': '덤!' };
  function shout(word, cards) {
    const box = h('div');
    box.appendChild(h('b', null, /고$/.test(word) ? word + '!' : SHOUT[word] || word));
    if (cards) {
      const row = h('div', 'cards');
      cards.forEach(c => row.appendChild(H.el(c)));
      box.appendChild(row);
    }
    $('shout').appendChild(box);
    setTimeout(() => box.remove(), 1200);
  }

  function snd(name, o) { if (window.Sfx) window.Sfx.play(name, o); } // 효과음(sfx.js)
  let took = 0; // 지금까지 먹은 패 수
  const taken = () => state.players.reduce((n, p) => n + p.cap.length, 0);
  // 패 움직임(H.move .32초)이 닿는 때에 — 12-04 실제 판처럼(플라스틱 패 녹음, sfx/LICENSE.md):
  //   낸 패 · 뒤집은 패가 바닥의 같은 달 패 위로 가면 내려치는 「딱」, 빈 자리면 담요에 「툭」, 더미에서 뒤집어 놓으면 「착」
  //   폭탄은 여러 장 「따다닥」, 따닥은 두 번, 흔들기는 손에서 패를 흔드는 소리, 먹거나 뺏은 패는 거두는 소리
  function moveSounds(ev) {
    let k = 0;
    const onFloor = m => state.floor.filter(c => c.month === m).length;   // 이 단계(내기 · 뒤집기)가 끝난 바닥 — 가져가기는 다음 단계
    ev.forEach(e => {
      if (e.t === 'say' && e.word === '흔들기') { snd('hwatu-riffle', { volume: .55, rate: 1.25 }); k++; }
      if (e.t === 'say' && e.word === '폭탄') snd('hwatu-bomb', { delay: k++ * .14, land: .3 });
      if (e.t !== 'play' && e.t !== 'draw') return;
      const hit = onFloor(e.card.month) > 1;
      if (e.t === 'play') snd(hit ? 'hwatu-hit' : 'hwatu-place', { delay: k++ * .14, land: .3, volume: hit ? 1 : .85 });
      else snd(hit ? 'hwatu-hit' : 'hwatu-flip', { delay: k++ * .14, land: .3, volume: hit ? .9 : .85 });
    });
    const now = taken();
    if (now > took || ev.some(e => e.t === 'steal')) snd('hwatu-gather', { delay: k > 1 ? .14 : 0, land: .34 });
    took = now;
    ev.forEach(e => {
      if (e.t !== 'say') return;
      if (e.word === '따닥') snd('hwatu-double', { delay: .05 });
      else if (e.word === '쪽' || e.word === '싹쓸이') snd('hwatu-hit', { delay: .05, rate: .92 });
      else if (/고$/.test(e.word) || e.word === '스톱') snd('hwatu-hit', { delay: .12, rate: .85 });   // 고 · 스톱: 힘주어 한 번
    });
  }
  async function show(ev, origin) {
    ev.forEach(e => { if (e.t === 'play' && e.p) origin[e.card.id] = $('opp' + e.p).querySelector('.gs-opphand'); });
    const moved = render(origin);
    moveSounds(ev);
    let said = false;
    ev.forEach(e => {
      if (e.t !== 'say') return;
      said = true;
      shout(e.word, e.cards);
      if (practice) news.push((e.p ? nameOf(e.p) : '나') + ' · ' + e.word + ' — ' + C.word(e.word));
      if (e.p) {
        if (/고$/.test(e.word)) talk(e.p, 'go');
        else if (e.word === '스톱') talk(e.p, 'stop');
        else if (e.word === '뻑') talk(e.p, 'ppuk');
        else if (e.word === '쪽' || e.word === '따닥' || e.word === '싹쓸이') talk(e.p, 'good', 1600);
      }
    });
    await moved;
    if (practice && said && playing()) drawCoach('…');
    if (said) await sleep(practice ? 1600 : 650);
  }

  /* ── 진행 ── */
  async function run() {
    const my = token;
    while (my === token && state) {
      if (state.phase === 'over') { finish(); return; }
      if (state.phase === 'draw' || state.phase === 'resolve') {
        busy = true;
        await sleep(state.phase === 'draw' ? 380 : 480);
        if (my !== token) return;
        await show(G.step(state), {});
        continue;
      }
      if (state.turn === 0) { busy = false; prompt(); return; }
      busy = true;
      controls();
      $('status').textContent = nameOf(state.turn) + ' 님 차례';
      if (practice) drawCoach(nameOf(state.turn) + ' 님이 치는 중. 어떤 패를 가져가는지 봐.');
      await sleep(state.phase === 'gostop' ? 900 : practice ? 1100 : 550);
      if (my !== token) return;
      const a = AI.choose(state, seats[state.turn]), p = state.turn, origin = {};
      if (a.type === 'bonus' || a.type === 'bomb') state.players[p].hand.forEach(c => { origin[c.id] = $('opp' + p).querySelector('.gs-opphand'); });
      await show(G.apply(state, a), origin);
    }
  }

  async function act(a) {
    if (!myTurn() || busy) return;
    busy = true;
    closeSheet();
    picked = reco = null;
    news = [];
    const my = token;
    const ev = G.apply(state, a);
    await show(ev, {});
    if (my !== token) return;
    run();
  }

  function clickCard(id) {
    if (!myTurn() || busy) return;
    const S = state;
    if (S.phase === 'pickHand' || S.phase === 'pickDraw') { if (S.options.some(c => c.id === id)) act({ type: 'pick', id }); return; }
    if (S.phase !== 'play') return;
    const card = S.players[0].hand.find(c => c.id === id);
    if (!card) return;
    // 연습: 첫 번째 누름은 패 설명, 같은 패를 한 번 더 누르면 낸다
    if (practice && picked !== id) { picked = id; controls(); drawCoach(); return; }
    if (card.bonus) { act({ type: 'bonus', id }); return; }
    const trioCards = S.players[0].hand.filter(c => c.month === card.month);
    if (G.bombMonths(S, 0).includes(card.month)) {
      ask(card.month + '월 석 장 — 폭탄?', '바닥의 한 장까지 넉 장을 먹고 2배, 피도 한 장씩 받음.', trioCards,
        [['폭탄!', 'main', () => act({ type: 'bomb', month: card.month })], ['한 장만', '', () => act({ type: 'card', id })], ['그만두기', '', cancel]]);
    } else if (G.canShake(S, 0, card)) {
      ask(card.month + '월 석 장 — 흔들까?', '석 장을 보여 주고 냄. 내가 이기면 2배.', trioCards,
        [['흔들기', 'main', () => act({ type: 'card', id, shake: true })], ['그냥 내기', '', () => act({ type: 'card', id })], ['그만두기', '', cancel]]);
    } else act({ type: 'card', id });
  }
  function cancel() { closeSheet(); }

  function prompt() {
    const S = state;
    if (practice) reco = S.phase === 'play' ? C.recommend(S) : null;
    controls();
    if (practice) drawCoach();
    if (S.phase === 'play') {
      $('status').textContent = S.players[0].hand.length ? '내 차례 — 손패를 골라' : '내 차례 — 「뒤집기만」을 눌러';
    } else if (S.phase === 'pickHand' || S.phase === 'pickDraw') {
      const drawn = S.phase === 'pickDraw', mine = drawn ? S.t.drawn : S.t.played;
      $('status').textContent = '어느 패를 먹을지 골라';
      const help = practice ? '\n' + S.options.map(c => C.short(c) + ': ' + C.about(c, S.players[0].cap)).join('\n') +
        '\n추천: ' + C.short(H.byId(AI.choose(S, AI.PROFILES[2]).id)) : '';
      ask((drawn ? '뒤집은 패 ' : '낸 패 ') + mine.name, '어느 걸 먹을까?' + help, S.options,
        null, c => act({ type: 'pick', id: c.id }));
    } else if (S.phase === 'gukjin') {
      $('status').textContent = '국진을 어디에 둘까?';
      const sc = G.score({ cap: S.players[0].cap, gukjin: 'yeol' }), sp = G.score({ cap: S.players[0].cap, gukjin: 'pi' });
      ask('9월 국진', (practice ? '국진은 둘 중 하나로 쓰는 특별한 패. 점수가 더 큰 쪽(같으면 쌍피) 추천.\n' : '') + '열끗으로 두면 열끗 ' + sc.yeol + '장 · ' + sc.total + '점, 쌍피로 쓰면 피 ' + sp.pi + '장 · ' + sp.total + '점. 한 번 정하면 못 바꿈.',
        [H.byId('m09y')], [['열끗으로', '', () => act({ type: 'gukjin', as: 'yeol' })], ['쌍피로', 'main', () => act({ type: 'gukjin', as: 'pi' })]]);
    } else if (S.phase === 'gostop') {
      $('status').textContent = '났다! 고? 스톱?';
      const me = S.players[0], sc = G.score(me), now = G.settle(S, 0);
      const left = me.hand.length + me.flips;
      ask(sc.total + '점 — 고? 스톱?',
        sc.items.map(i => i.label + ' ' + i.pts).join(' · ') + (practice ? '\n' + C.goStop(S)
          : '\n지금 스톱하면 +' + fmt(now.delta[0] * rate) + ' · 남은 내 차례 ' + left + '번' + (me.go ? ' · 지금 ' + me.go + '고' : '') + '\n고 부르고 남이 먼저 나면 고박.'),
        null, [[(me.go + 1) + '고!', '', () => act({ type: 'go' })], ['스톱', 'main', () => act({ type: 'stop' })]]);
    }
  }

  /* ── 창 ── */
  function closeSheet() {
    const s = $('sheet');
    s.hidden = true;
    s.className = 'gs-sheet';
    s.textContent = '';
  }
  function openSheet(title) {
    closeSheet();
    const s = $('sheet');
    const t = h('h3', null, title);
    t.id = 'sheetTitle';
    s.appendChild(t);
    s.hidden = false;
    return s;
  }
  // cards 를 보이고, actions 가 없으면 패를 눌러 고름
  function ask(title, text, cards, actions, onCard) {
    const s = openSheet(title);
    text.split('\n').forEach(line => s.appendChild(h('p', null, line)));
    if (cards) {
      const row = h('div', 'cards');
      cards.forEach(c => {
        const e = H.el(c, onCard ? { button: true } : {});
        if (onCard) e.addEventListener('click', () => onCard(c));
        row.appendChild(e);
      });
      s.appendChild(row);
    }
    if (actions) {
      const box = h('div', 'nori-actions');
      actions.forEach(([label, cls, fn]) => box.appendChild(button(label, cls, fn)));
      s.appendChild(box);
    }
    const first = s.querySelector('button.main') || s.querySelector('button');
    if (first) first.focus({ preventScroll: true });
  }
  $('sheet').addEventListener('keydown', e => {
    if (e.key === 'Escape' && state && state.phase === 'play') closeSheet();
  });

  /* ── 판 끝 ── */
  function multText(r, loser) {
    const m = [];
    if (r.meong) m.push('×2(멍박)');
    if (r.shake) m.push('×' + Math.pow(2, r.shake) + '(흔들기·폭탄)');
    if (r.carry) m.push('×' + Math.pow(2, r.carry) + '(나가리)');
    if (loser && loser.pibak) m.push('×2(피박)');
    if (loser && loser.gwangbak) m.push('×2(광박)');
    if (loser && loser.gobak && state.n === 2) m.push('×2(고박)');
    return m.join(' ');
  }
  // 치부책 한 줄: '7점 × 2(피박) · 2고'
  function noteOf(r) {
    if (r.nagari) return '나가리';
    const me = r.losers.find(x => x.p === 0) || (state.n === 2 ? r.losers[0] : null);
    const parts = [(r.chongtong ? '총통 ' : '') + r.goPoints + '점' + (multText(r, me) ? ' ' + multText(r, me).replace(/×(\d+)/g, '× $1') : '')];
    if (r.go) parts.push(r.go + '고');
    if (r.winner && state.n === 3 && me && me.pays !== me.points) parts.push('고박');
    if (r.winner) parts.push(seats[r.winner].name + ' 남');
    return parts.join(' · ');
  }

  function finishPractice() {
    const r = state.result, my = token;
    busy = false;
    picked = reco = null;
    render();
    $('me').classList.remove('turn');
    document.querySelectorAll('.gs-opp').forEach(e => e.classList.remove('turn'));
    $('status').textContent = r.nagari ? '나가리 — 비김' : (r.winner === 0 ? '내가 났다.' : nameOf(r.winner) + ' 님이 났다.');
    drawCoach('연습 판 끝. 계산서를 한 줄씩 읽어 봐.');
    showSetup(true);
    setTimeout(() => { if (my === token) sheetResult(r, null, r.delta[0]); }, 700);
  }

  // 재밋거리(nori_quest.js)에 판 끝을 알림
  function feat() {
    const r = state.result, w = !r.nagari && r.winner === 0, sc = r.score || { dan: {} };
    window.dispatchEvent(new CustomEvent('bj:feat', { detail: { game: state.mode, mode: state.mode, feat: 'end', practice, won: w, nagari: !!r.nagari, go: r.go || 0, points: w ? r.delta[0] : 0,
      pibak: w && r.losers.some(x => x.pibak), gwangbak: w && r.losers.some(x => x.gwangbak), chongtong: !!r.chongtong, shake: w && r.shake > 0, godori: w && sc.godori === 3, ogwang: w && sc.gwang === 5, dan: w && ['hong', 'cheong', 'cho'].some(k => sc.dan[k] === 3),
      opp: seats.slice(1, state.n).map((s, i) => ({ name: s.name, won: !r.nagari && r.winner === i + 1 })) } }));
  }

  function finish() {
    if (practice || roundId) feat();
    if (practice) { finishPractice(); return; }
    if (!roundId) return;
    const r = state.result, my = token;
    const net = r.delta[0] * rate;
    const note = noteOf(r) + ' · 점당 ' + fmt(rate);
    // 잃는 돈이 보증금을 넘으면 먼저 더 걸어 둔다 — 치부책의 「건 돈 − 받은 돈 = 잃은 돈」이 맞고 받은 돈이 음수가 되지 않게
    const over = Math.min(-net - W.stake(roundId), W.balance());
    if (over > 0) T.raise(roundId, over);
    const row = T.settle(roundId, { net, note });
    if (net) snd('coin-sweep', { delay: .5, volume: net > 0 ? 1 : .7 });
    roundId = null;
    busy = false;
    saveTable({ dealer: r.nagari ? state.dealer : r.winner, carry: G.nextCarry(state) });
    render();
    $('me').classList.remove('turn');
    document.querySelectorAll('.gs-opp').forEach(e => e.classList.remove('turn'));
    $('status').textContent = r.nagari ? '나가리 — 다음 판은 ' + Math.pow(2, G.nextCarry(state)) + '배' : (r.winner === 0 ? '내가 났다.' : nameOf(r.winner) + ' 님이 났다.');
    if (!r.nagari) for (let p = 1; p < seats.length; p++) talk(p, r.winner === p ? 'win' : 'lose', 5000);
    showSetup(true);
    setTimeout(() => { if (my === token) sheetResult(r, row, net); }, 700);
  }

  function sheetResult(r, row, net) {
    const s = openSheet(r.nagari ? '나가리' : r.chongtong ? (r.winner === 0 ? '총통! 내가 이김' : '총통 — ' + seats[r.winner].name + ' 승') : r.winner === 0 ? '이김' : seats[r.winner].name + ' 승');
    s.classList.add('mid');
    const got = row ? row.net : net;
    s.appendChild(h('div', 'gs-net' + (got > 0 ? ' up' : got < 0 ? ' down' : ''), practice ? (got > 0 ? '+' : '') + got + '점' : N.signed(got)));
    if (practice) s.appendChild(h('p', null, '연습이라 냥은 안 오감.'));
    if (!practice && got !== net) s.appendChild(h('p', null, '셈은 ' + N.signed(net) + ' — 가진 돈만큼만 냄.'));
    if (r.nagari) {
      s.appendChild(h('p', null, practice ? C.word('나가리') : '아무도 스톱 못 함. 다음 판은 ' + Math.pow(2, G.nextCarry(state)) + '배.'));
    } else {
      const table = h('table', 'gs-calc');
      const tr = (a, b, cls, why) => {
        const row2 = h('tr', cls);
        const th = h('th', null, a);
        if (practice && why) th.appendChild(h('small', 'gs-why', why));
        row2.appendChild(th);
        row2.appendChild(h('td', null, b));
        table.appendChild(row2);
      };
      if (r.chongtong) tr('총통', r.base + '점', '', '처음 받은 손에 같은 달 넉 장 — 바로 이김');
      else {
        r.score.items.forEach(i => tr(i.label, i.pts + '점', '', C.explain(i.label)));
        tr('합', r.base + '점', 'sum', C.LINE.sum);
        if (r.go) tr(r.go + '고', r.go > 2 ? '+2점, ×' + Math.pow(2, r.go - 2) + ' → ' + r.goPoints + '점' : '+' + r.go + '점 → ' + r.goPoints + '점', '', C.LINE.go);
      }
      if (r.meong) tr('멍박(열끗 7장 이상)', '×2', '', C.LINE.meong);
      if (r.shake) tr('흔들기 · 폭탄', '×' + Math.pow(2, r.shake), '', C.LINE.shake);
      if (r.carry) tr('나가리 뒤', '×' + Math.pow(2, r.carry), '', C.LINE.carry);
      r.losers.forEach(l => {
        const tags = [l.pibak && '피박', l.gwangbak && '광박', l.gobak && '고박'].filter(Boolean);
        const who = nameOf(l.p) + (tags.length ? ' (' + tags.join(' · ') + ')' : '');
        const pts = l.points + '점' + (l.capped ? '(상한)' : '');
        const money = practice ? '' : ' = ' + fmt(l.pays * rate);
        const why = [l.pibak && C.BAK.pibak, l.gwangbak && C.BAK.gwangbak, l.gobak && C.BAK.gobak].filter(Boolean).join(' / ') || C.LINE.loser;
        tr(who, l.pays === l.points ? pts + money : l.pays ? '혼자 ' + l.pays + '점' + money : '고박이 대신 냄', 'sum', why);
      });
      s.appendChild(table);
      if (!practice) s.appendChild(h('p', null, '점당 ' + fmt(rate) + (r.winner === 0 ? ' · 받은 돈 ' + fmt(got) : ' · 낸 돈 ' + fmt(-got))));
    }
    const acts = h('div', 'nori-actions');
    const again = button(practice ? '또 연습' : '다음 판', 'main', () => { closeSheet(); start(); });
    again.disabled = !$('practice').checked && W.balance() < Number($('rate').value) * DEPOSIT;
    acts.appendChild(again);
    if (practice) acts.appendChild(button('진짜 판 하기', '', () => { closeSheet(); $('practice').checked = false; setupInfo(); $('setup').scrollIntoView({ block: 'center' }); }));
    acts.appendChild(button('판 살피기', '', closeSheet));
    s.appendChild(acts);
    (again.disabled ? acts.lastChild : again).focus({ preventScroll: true });
  }

  /* ── 연습 풀이 칸 ── say 가 없으면 지금 차례에 맞춰 */
  function drawCoach(say) {
    const box = $('coach');
    box.hidden = !practice || !state;
    if (box.hidden) return;
    box.textContent = '';
    box.scrollTop = 0;
    const line = (cls, text) => box.appendChild(h('p', cls, text));
    news.slice(-2).forEach(t => line('gs-news', t));
    if (say) line('', say);
    else if (state.turn === 0 && state.phase === 'play') {
      const me = state.players[0], card = picked && me.hand.find(c => c.id === picked);
      if (card) {
        line('gs-card', C.short(card));
        line('', C.about(card, me.cap));
        const what = C.ifPlay(state, card);
        if (what) line('', what);
        line('gs-tip', '한 번 더 누르면 이 패를 냄. 다른 패를 누르면 그 패 설명.');
      } else {
        line('gs-tip', '내 차례! 손패를 한 번 누르면 설명, 한 번 더 누르면 냄. 파란 테두리는 바닥에 같은 달(같은 그림)이 있어 먹을 수 있는 패.');
        if (reco) line('gs-card', '추천' + (reco.card ? '(금색 테두리) ' + C.short(reco.card) : '') + ': ' + reco.why);
      }
    }
    if (state.phase !== 'over') line('gs-score', C.scoreLine(state, 0));
    if (state.turn === 0 && state.phase === 'play' && !say) $('hand').scrollIntoView({ block: 'nearest' });
  }

  // 판 기록이 하나도 없는 사람에게는 한 번만 연습을 권한다
  function offerPractice() {
    if (store.get('bj.gostop.asked', false) || W.stats('gostop').rounds + W.stats('matgo').rounds > 0) return;
    store.set('bj.gostop.asked', true);
    ask('연습으로 먼저 해 볼까?', '냥이 안 걸리고, 차례마다 쉬운 말로 알려 줌.', null,
      [['연습하기', 'main', () => { closeSheet(); $('practice').checked = true; setupInfo(); start(); }], ['바로 하기', '', closeSheet]]);
    $('sheet').classList.add('mid');
  }

  if (typeof H.credit === 'string' && H.credit) {
    $('credit').textContent = H.credit;
    $('credit').hidden = false;
  }

  applyMode();
  offerPractice();
  // 효과음 음량 막대 — 규칙 칸 맨 위(블랙잭과 같은 Sfx.control)
  (function () { const d = document.querySelector('.gs-rules'); if (!window.Sfx || !d) return;
    const p = document.createElement('p'); p.className = 'nori-vol'; p.appendChild(window.Sfx.control());
    const sm = d.querySelector('summary'); sm ? sm.after(p) : d.prepend(p); })();
})();

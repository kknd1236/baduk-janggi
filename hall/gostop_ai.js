/* 고스톱 · 맞고 상대 window.GoAI. 자기 손 · 바닥 · 먹은 패(모두 보이는 것)만 보고 고른다 — 남의 손과 더미는 엿보지 않는다.
 *   GoAI.choose(state, profile) → GoRules.apply 에 넣을 행동(지금 차례 = state.turn)
 *   profile: GoAI.PROFILES[i] — bold(고를 부르는 배짱 0~1) · block(남의 것을 막는 정도) · care(뻑 · 내놓기 조심) */
(function (root) {
  'use strict';
  var H = root.Hwatu, G = root.GoRules;

  var PROFILES = [
    { id: 'kim', name: '마포 김 영감', bold: 0.25, block: 0.6, care: 1.3,
      lines: { hello: '천천히 가야 오래 가지.', go: '어디 한 번 더 가 볼까.', stop: '욕심내면 탈 나. 여기서 그만.', win: '늙은이 판도 쓸 만하지?', lose: '허, 내 눈이 어두워졌나.', ppuk: '이런, 싸 버렸구먼.', good: '옳지, 붙었다.' } },
    { id: 'park', name: '왕십리 박 씨', bold: 0.85, block: 0.35, care: 0.6,
      lines: { hello: '못 먹어도 고!', go: '고! 아직 배고파!', stop: '에잇, 이번만 봐준다.', win: '봤지? 이게 왕십리 손맛이야!', lose: '한 판 더 해! 이번엔 다를걸.', ppuk: '아이고 내 피 같은 거!', good: '착착 감기는구나!' } },
    { id: 'suni', name: '청량리 순이네', bold: 0.5, block: 1.0, care: 1.0,
      lines: { hello: '남의 패도 봐 가며 쳐야지.', go: '조금만 더 벌어 갈게요.', stop: '셈이 맞을 때 일어서야죠.', win: '오늘 장사 잘됐네.', lose: '다음 판에 받아 갈게요.', ppuk: '어머, 이걸 어째.', good: '그건 제가 가져갑니다.' } }
  ];

  function has(cap, fn) { var n = 0, i; for (i = 0; i < cap.length; i++) if (fn(cap[i])) n++; return n; }

  // 이 패가 이 사람에게 얼마나 값진가(먹은 패의 진행도를 반영)
  function worth(card, cap) {
    if (card.type === 'gwang') {
      var g = has(cap, function (c) { return c.type === 'gwang'; });
      var v = card.bi ? 12 : 18;
      return g >= 4 ? 45 : g === 3 ? 24 : g === 2 ? v + 14 : v;
    }
    if (card.type === 'yeol') {
      var y = has(cap, function (c) { return c.type === 'yeol'; });
      var r = card.gukjin ? 9 : 5;
      if (card.godori) { var gd = has(cap, function (c) { return c.godori; }); r = gd === 2 ? 32 : gd === 1 ? 15 : 10; }
      return r + (y >= 4 ? 5 : y >= 2 ? 2 : 0);
    }
    if (card.type === 'tti') {
      var t = has(cap, function (c) { return c.type === 'tti'; });
      var d = 4;
      if (card.dan) { var k = has(cap, function (c) { return c.dan === card.dan; }); d = k === 2 ? 22 : k === 1 ? 10 : 7; }
      return d + (t >= 4 ? 5 : t >= 2 ? 2 : 0);
    }
    var pi = 0;
    cap.forEach(function (c) { if (c.type === 'pi') pi += c.pi; });
    var base = pi >= 9 ? 7 : pi >= 6 ? 5.5 : 4;
    return base * (1 + (card.pi - 1) * 0.9);
  }

  function context(s, prof) {
    var p = s.turn, me = s.players[p], seen = {};
    me.hand.concat(s.floor).forEach(function (c) { seen[c.id] = 1; });
    s.players.forEach(function (pl) { pl.cap.forEach(function (c) { seen[c.id] = 1; }); });
    var unseen = H.CARDS.filter(function (c) { return !seen[c.id]; });
    var opps = s.players.filter(function (_, i) { return i !== p; });
    function gain(card) {
      var mine = worth(card, me.cap), their = 0;
      opps.forEach(function (o) { their = Math.max(their, worth(card, o.cap)); });
      return mine + their * 0.45 * prof.block;
    }
    function unseenOf(m) { return unseen.filter(function (c) { return c.month === m; }); }
    return { p: p, me: me, gain: gain, unseenOf: unseenOf, unseen: unseen };
  }

  // 손패 한 장을 냈을 때의 값
  function rate(s, cx, card, prof) {
    var match = s.floor.filter(function (c) { return c.month === card.month; });
    var left = cx.unseenOf(card.month), deck = Math.max(1, s.deck.length);
    var pFlip = Math.min(1, left.length / Math.max(deck, cx.unseen.length || 1));
    var inHand = cx.me.hand.filter(function (c) { return c.month === card.month; }).length;
    var v, i;
    if (match.length === 3) {
      v = cx.gain(card) + match.reduce(function (a, c) { return a + cx.gain(c); }, 0) + (s.ppuk[card.month] != null ? 14 : 4);
    } else if (match.length) {
      var best = Math.max.apply(null, match.map(cx.gain));
      v = cx.gain(card) + best + 3;
      // 하나만 깔려 있고 남은 짝이 안 보이면 뻑 위험
      if (match.length === 1) v -= pFlip * (cx.gain(card) + best) * 0.9 * prof.care;
      else v += pFlip * 8;
    } else {
      // 바닥에 내놓기: 남이 가져갈 수 있는 만큼 손해, 내가 같은 달을 더 쥐고 있으면 덜함
      var expose = left.length ? 1 : 0;
      if (inHand >= 2) expose *= 0.35;
      v = -cx.gain(card) * 0.75 * expose * prof.care - 1;
      if (!left.length && inHand >= 2) v = 1.5;   // 내가 다시 가져갈 패
      // 쪽이 날 가능성
      for (i = 0; i < left.length; i++) v += (1 / Math.max(1, cx.unseen.length)) * (cx.gain(card) + cx.gain(left[i]));
    }
    return v;
  }

  function choosePlay(s, prof) {
    var cx = context(s, prof), acts = G.legal(s), best = null, bv = -Infinity, i;
    for (i = 0; i < acts.length; i++) if (acts[i].type === 'bonus') return acts[i];
    for (i = 0; i < acts.length; i++) if (acts[i].type === 'bomb') return acts[i];
    acts.forEach(function (a) {
      if (a.type !== 'card') return;
      var card = cx.me.hand.filter(function (c) { return c.id === a.id; })[0];
      var v = rate(s, cx, card, prof) + Math.random() * 0.8 + (a.shake ? 1 : 0);
      if (v > bv) { bv = v; best = a; }
    });
    // 낼 것이 마땅찮으면 폭탄 뒤의 「뒤집기만」
    if (cx.me.flips > 0 && (!best || bv < 0)) return { type: 'flip' };
    return best;
  }

  function choosePick(s, prof) {
    var cx = context(s, prof), best = s.options[0];
    s.options.forEach(function (c) { if (cx.gain(c) > cx.gain(best)) best = c; });
    return { type: 'pick', id: best.id };
  }

  // 상대가 곧 날 것 같은 정도 0~1
  function threat(s, pl) {
    var sc = G.score(pl), t = sc.total / s.win * 0.7;
    if (pl.go) t += 0.25;
    if (sc.godori === 2) t += 0.25;
    ['hong', 'cheong', 'cho'].forEach(function (k) { if (sc.dan[k] === 2) t += 0.2; });
    if (sc.gwang === 2) t += 0.2;
    if (sc.pi >= 8) t += 0.2;
    if (sc.yeol >= 4 || sc.tti >= 4) t += 0.15;
    return Math.min(1, t);
  }

  // 성격대로의 어림(배짱 · 남은 장 수 · 상대 위협)
  function feelGo(s, prof) {
    var p = s.turn, me = s.players[p], cards = me.hand.length + me.flips;
    var risk = 0;
    s.players.forEach(function (pl, i) { if (i !== p && pl.hand.length + pl.flips > 0) risk = Math.max(risk, threat(s, pl)); });
    if (cards < 2 && prof.bold < 0.7) return false;
    var sc = G.score(me), chance = Math.min(1, cards / 5);
    if (sc.total >= s.win + 8 && prof.bold < 0.7) return false;   // 크게 났으면 챙김
    return chance * 0.6 + prof.bold * 0.6 - risk > 0.25 - Math.random() * 0.15;
  }

  /* 고를 부르면 대체로 얼마가 되나 — 보이지 않는 패(더미 · 남의 손)만 다시 섞어 끝까지 둬 봄(엿보기 없음).
     돌려줌: { stop: 지금 스톱하면 내 점, go: 고 뒤 평균 내 점 } */
  var clone = typeof structuredClone === 'function' ? structuredClone : function (o) { return JSON.parse(JSON.stringify(o)); };
  function shuffleIn(a) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function rollGo(s, tries) {
    var p = s.turn, st = clone(s), sum = 0, k, g;
    G.apply(st, { type: 'stop' });
    var stopV = st.result.delta[p];
    for (k = 0; k < tries; k++) {
      var c = clone(s), pool = c.deck.slice(), sizes = [];
      c.players.forEach(function (pl, i) { sizes.push(pl.hand.length); if (i !== p) pool = pool.concat(pl.hand); });
      shuffleIn(pool);
      c.players.forEach(function (pl, i) { if (i !== p) pl.hand = pool.splice(0, sizes[i]); });
      c.deck = pool;
      G.apply(c, { type: 'go' });
      for (g = 0; c.phase !== 'over' && g < 400; g++) {
        if (c.phase === 'draw' || c.phase === 'resolve') G.step(c);
        else G.apply(c, choose(c, PROFILES[2], true));
      }
      sum += c.result ? c.result.delta[p] : 0;
    }
    return { stop: stopV, go: sum / tries };
  }

  function wantGo(s, prof, quick) {
    var feel = feelGo(s, prof);
    if (!feel || quick) return feel;
    // 배짱으로 고를 부르더라도, 굴려 본 고가 스톱의 60% 에도 못 미치면 헛고 — 어느 손님도 부르지 않음
    var r = rollGo(s, 80);
    return !(r.go < r.stop * 0.6);
  }

  function choose(s, prof, quick) {
    prof = prof || PROFILES[2];
    if (s.phase === 'play') return choosePlay(s, prof);
    if (s.phase === 'pickHand' || s.phase === 'pickDraw') return choosePick(s, prof);
    if (s.phase === 'gostop') return { type: wantGo(s, prof, quick) ? 'go' : 'stop' };
    if (s.phase === 'gukjin') {
      var pl = s.players[s.turn];
      return { type: 'gukjin', as: G.score({ cap: pl.cap, gukjin: null }).gukjinAsPi ? 'pi' : 'yeol' };
    }
    return null;
  }

  var AI = { PROFILES: PROFILES, choose: choose, worth: worth };
  root.GoAI = AI;
  if (typeof module !== 'undefined' && module.exports) module.exports = AI;
})(typeof window !== 'undefined' ? window : globalThis);

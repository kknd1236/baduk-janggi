/* 고스톱 · 맞고 규칙 엔진 window.GoRules (화면 없음 · node 시험 가능). 패 자료는 hwatu.js 의 window.Hwatu.
 *
 * const s = GoRules.newGame({ mode: 'matgo'|'gostop', dealer: 0, bonus: false, carry: 0, ask: [true], deck });
 * 한 차례: phase 'play' → (pickHand) → 'draw' → (pickDraw) → 'resolve' → (gukjin) → (gostop) → 다음 사람 'play' … 'over'
 *   GoRules.apply(s, action) — 사람이 고르는 단계. GoRules.step(s) — 저절로 넘어가는 'draw' · 'resolve'.
 *   둘 다 일어난 일(events)의 배열을 돌려주고 s 를 바꾼다. GoRules.legal(s) 는 지금 할 수 있는 행동.
 *   action: {type:'card', id, shake} · {type:'bomb', month} · {type:'flip'}(폭탄 뒤 뒤집기만) · {type:'bonus', id}
 *           {type:'pick', id} · {type:'gukjin', as:'yeol'|'pi'} · {type:'go'} · {type:'stop'}
 *   events: {t:'say', p, word} · {t:'steal', from, to, card} · {t:'play'|'draw', p, card} · {t:'over'}
 * 끝나면 s.result = { nagari } 또는 { winner, chongtong, score, go, goPoints, meong, shake, carry, losers:[…], delta:[점…] }
 *   delta 는 점 단위(냥 = 점 × 점당), 합은 0.
 */
(function (root) {
  'use strict';
  var H = root.Hwatu;

  var CFG = {
    matgo: { n: 2, hand: 10, floor: 8, win: 7, pibak: 7, chongtong: 10 },
    gostop: { n: 3, hand: 7, floor: 6, win: 3, pibak: 5, chongtong: 5 }
  };
  var CAP = 500;        // 한 사람이 내는 점수의 상한
  var CARRY_MAX = 3;    // 나가리 누적은 8배까지

  function count(list, fn) { var n = 0, i; for (i = 0; i < list.length; i++) if (fn(list[i])) n++; return n; }
  function ofMonth(list, m) { return list.filter(function (c) { return c.month === m; }); }
  function find(list, id) { for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i]; return null; }
  function remove(list, card) { var i = list.indexOf(card); if (i >= 0) list.splice(i, 1); return card; }

  /* ── 점수 ── */
  function scoreWith(cap, gukjinAsPi) {
    var gw = [], yeol = 0, tti = 0, pi = 0, godori = 0, dan = { hong: 0, cheong: 0, cho: 0 };
    cap.forEach(function (c) {
      if (c.gukjin && gukjinAsPi) { pi += 2; return; }
      if (c.type === 'gwang') gw.push(c);
      else if (c.type === 'yeol') { yeol++; if (c.godori) godori++; }
      else if (c.type === 'tti') { tti++; if (c.dan) dan[c.dan]++; }
      else pi += c.pi;
    });
    var items = [];
    function item(label, pts) { if (pts > 0) items.push({ label: label, pts: pts }); return pts > 0 ? pts : 0; }
    var n = gw.length, bi = gw.some(function (c) { return c.bi; }), total = 0, gwPts = 0;
    if (n === 5) gwPts = item('오광', 15);
    else if (n === 4) gwPts = item('사광', 4);
    else if (n === 3) gwPts = bi ? item('비삼광', 2) : item('삼광', 3);
    total += gwPts;
    total += item('열끗 ' + yeol + '장', yeol - 4);
    total += item('고도리', godori === 3 ? 5 : 0);
    total += item('띠 ' + tti + '장', tti - 4);
    total += item('홍단', dan.hong === 3 ? 3 : 0);
    total += item('청단', dan.cheong === 3 ? 3 : 0);
    total += item('초단', dan.cho === 3 ? 3 : 0);
    total += item('피 ' + pi + '장', pi - 9);
    return { total: total, items: items, gwang: n, gwangPts: gwPts, yeol: yeol, tti: tti, pi: pi, godori: godori, dan: dan, gukjinAsPi: !!gukjinAsPi };
  }
  // player = { cap, gukjin: null(유리한 쪽) | 'yeol' | 'pi' }
  function score(player) {
    var has = player.cap.some(function (c) { return c.gukjin; });
    if (!has) return scoreWith(player.cap, false);
    if (player.gukjin) return scoreWith(player.cap, player.gukjin === 'pi');
    var a = scoreWith(player.cap, false), b = scoreWith(player.cap, true);
    // 점수가 같으면 쌍피로(피박을 피하고 다음 점수에 가까움). 다만 열끗 7장(멍텅구리)이면 열끗으로
    if (a.total > b.total || (a.total === b.total && a.yeol >= 7)) return a;
    return b;
  }

  function goPoints(base, go) { return (base + Math.min(go, 2)) * Math.pow(2, Math.max(0, go - 2)); }

  // 진 사람의 피 장수(국진을 아직 안 골랐으면 쌍피로 쳐 줌)
  function loserPi(player) {
    return scoreWith(player.cap, player.gukjin !== 'yeol').pi;
  }

  /* 판 끝 계산. s.players 의 cap · go · shake 를 쓴다 */
  function settle(s, winner, opts) {
    var cfg = CFG[s.mode], w = s.players[winner], carryMul = Math.pow(2, s.carry);
    var chong = !!(opts && opts.chongtong);
    var sc = score(w);
    var go = chong ? 0 : w.go;
    var base = chong ? cfg.chongtong : sc.total;
    var gp = chong ? base : goPoints(base, go);
    var meong = !chong && sc.yeol >= 7;
    var shake = chong ? 0 : w.shake;
    var common = (meong ? 2 : 1) * Math.pow(2, shake) * carryMul;
    var losers = [], delta = [], i;
    for (i = 0; i < cfg.n; i++) delta.push(0);
    for (i = 0; i < cfg.n; i++) {
      if (i === winner) continue;
      var l = s.players[i], pi = loserPi(l);
      var pibak = !chong && sc.pi >= 10 && pi > 0 && pi <= cfg.pibak;
      var gwangbak = !chong && sc.gwangPts > 0 && count(l.cap, function (c) { return c.type === 'gwang'; }) === 0;
      var gobak = !chong && l.go > 0;
      var pts = gp * common * (pibak ? 2 : 1) * (gwangbak ? 2 : 1) * (gobak && cfg.n === 2 ? 2 : 1);
      losers.push({ p: i, pibak: pibak, gwangbak: gwangbak, gobak: gobak, points: Math.min(pts, CAP), capped: pts > CAP, pays: 0 });
    }
    // 3인 고박: 고를 부른 사람이 하나면 그 사람이 다른 사람 몫까지
    var goers = losers.filter(function (x) { return x.gobak; });
    var sum = losers.reduce(function (a, x) { return a + x.points; }, 0);
    losers.forEach(function (x) {
      x.pays = (cfg.n === 3 && goers.length === 1) ? (x === goers[0] ? sum : 0) : x.points;
      delta[x.p] = -x.pays;
      delta[winner] += x.pays;
    });
    return { nagari: false, winner: winner, chongtong: chong, score: sc, base: base, go: go, goPoints: gp, meong: meong, shake: shake, carry: s.carry, losers: losers, delta: delta };
  }

  /* ── 판 만들기 ── */
  function newGame(o) {
    o = o || {};
    var mode = o.mode === 'gostop' ? 'gostop' : 'matgo', cfg = CFG[mode];
    var dealer = (o.dealer || 0) % cfg.n;
    var deck, floor, hands, i, k, p;
    for (;;) {
      deck = o.deck ? o.deck.slice() : H.shuffle(H.createDeck({ bonus: !!o.bonus }));
      hands = [];
      for (i = 0; i < cfg.n; i++) hands.push(null);
      for (k = 0; k < cfg.n; k++) hands[(dealer + k) % cfg.n] = deck.splice(0, cfg.hand);
      floor = deck.splice(0, cfg.floor);
      // 바닥에 같은 달 넉 장이면 다시 돌림
      var four = floor.some(function (c) { return !c.bonus && ofMonth(floor, c.month).length === 4; });
      if (!four || o.deck) break;
    }
    var s = {
      mode: mode, n: cfg.n, win: cfg.win, dealer: dealer, turn: dealer, carry: Math.min(o.carry || 0, CARRY_MAX),
      ask: o.ask || [], deck: deck, floor: floor, ppuk: {}, phase: 'play', t: null, options: [], result: null,
      players: hands.map(function (h) { return { hand: h, cap: [], go: 0, goScore: 0, shake: 0, shaken: {}, flips: 0, ppuk: 0, gukjin: null }; })
    };
    // 바닥의 보너스 패는 선이 가져가고 더미에서 메움
    for (;;) {
      var b = null;
      for (i = 0; i < s.floor.length; i++) if (s.floor[i].bonus) { b = s.floor[i]; break; }
      if (!b) break;
      s.players[dealer].cap.push(remove(s.floor, b));
      if (s.deck.length) s.floor.push(s.deck.shift());
    }
    for (k = 0; k < cfg.n; k++) {
      p = (dealer + k) % cfg.n;
      var h = s.players[p].hand;
      if (h.some(function (c) { return !c.bonus && ofMonth(h, c.month).length === 4; })) {
        s.phase = 'over';
        s.result = settle(s, p, { chongtong: true });
        break;
      }
    }
    return s;
  }

  function canShake(s, p, card) {
    var pl = s.players[p];
    return !card.bonus && !pl.shaken[card.month] && ofMonth(pl.hand, card.month).length >= 3 && !ofMonth(s.floor, card.month).length;
  }
  function bombMonths(s, p) {
    var pl = s.players[p], seen = {}, out = [];
    pl.hand.forEach(function (c) {
      if (c.bonus || seen[c.month]) return;
      seen[c.month] = 1;
      if (ofMonth(pl.hand, c.month).length === 3 && ofMonth(s.floor, c.month).length === 1) out.push(c.month);
    });
    return out;
  }

  function legal(s) {
    var p = s.turn, pl = s.players[p], out = [];
    if (s.phase === 'play') {
      pl.hand.forEach(function (c) {
        if (c.bonus) { out.push({ type: 'bonus', id: c.id }); return; }
        out.push({ type: 'card', id: c.id });
        if (canShake(s, p, c)) out.push({ type: 'card', id: c.id, shake: true });
      });
      bombMonths(s, p).forEach(function (m) { out.push({ type: 'bomb', month: m }); });
      if (pl.flips > 0) out.push({ type: 'flip' });
    } else if (s.phase === 'pickHand' || s.phase === 'pickDraw') {
      s.options.forEach(function (c) { out.push({ type: 'pick', id: c.id }); });
    } else if (s.phase === 'gukjin') out.push({ type: 'gukjin', as: 'yeol' }, { type: 'gukjin', as: 'pi' });
    else if (s.phase === 'gostop') out.push({ type: 'go' }, { type: 'stop' });
    return out;
  }

  function newTurn() {
    return { played: null, bomb: false, hm: 0, handTake: [], drawn: null, drawTake: [], eat: [], marks: [] };
  }
  // 같은 달 피 두 장(값도 같음)은 고를 까닭이 없다
  function same(a, b) { return a.type === 'pi' && b.type === 'pi' && a.pi === b.pi; }

  // 석 장을 넷째로 먹는 경우: 뻑 더미였으면 표시
  function eatPpuk(s, month, ev) {
    if (s.ppuk[month] == null) return;
    var own = s.ppuk[month] === s.turn;
    s.t.eat.push({ month: month, own: own });
    delete s.ppuk[month];
    ev.push({ t: 'say', p: s.turn, word: own ? '자뻑' : '뻑 먹기' });
  }

  function apply(s, a) {
    var ev = [], p = s.turn, pl = s.players[p];
    if (s.phase === 'over') throw new Error('끝난 판');
    if (s.phase === 'play') {
      if (a.type === 'bonus') {
        var bc = find(pl.hand, a.id);
        if (!bc || !bc.bonus) throw new Error('보너스 패가 아님');
        pl.cap.push(remove(pl.hand, bc));
        ev.push({ t: 'say', p: p, word: '덤' });
        if (s.deck.length) pl.hand.push(s.deck.shift());
        return ev;
      }
      var t = newTurn();
      if (a.type === 'flip') {
        if (!(pl.flips > 0)) throw new Error('뒤집기 패 없음');
        pl.flips--;
        s.t = t;
      } else if (a.type === 'bomb') {
        if (bombMonths(s, p).indexOf(a.month) < 0) throw new Error('폭탄 불가');
        var mine = ofMonth(pl.hand, a.month), on = ofMonth(s.floor, a.month);
        mine.forEach(function (c) { s.floor.push(remove(pl.hand, c)); });
        pl.shake++; pl.flips += 2; pl.shaken[a.month] = true;
        t.bomb = true; t.handTake = on.concat(mine);
        s.t = t;
        delete s.ppuk[a.month];
        ev.push({ t: 'say', p: p, word: '폭탄' });
      } else if (a.type === 'card') {
        var card = find(pl.hand, a.id);
        if (!card || card.bonus) throw new Error('낼 수 없는 패 ' + a.id);
        if (a.shake) {
          if (!canShake(s, p, card)) throw new Error('흔들 수 없음');
          pl.shake++; pl.shaken[card.month] = true;
          ev.push({ t: 'say', p: p, word: '흔들기', cards: ofMonth(pl.hand, card.month) });
        }
        var match = ofMonth(s.floor, card.month);
        s.floor.push(remove(pl.hand, card));
        ev.push({ t: 'play', p: p, card: card });
        t.played = card; t.hm = match.length;
        s.t = t;
        if (match.length === 1) t.handTake = [card, match[0]];
        else if (match.length === 2) {
          if (same(match[0], match[1])) t.handTake = [card, match[0]];
          else { s.phase = 'pickHand'; s.options = match; return ev; }
        } else if (match.length === 3) t.handTake = match.concat([card]);
      } else throw new Error('지금 할 수 없는 행동 ' + a.type);
      s.phase = 'draw';
      return ev;
    }
    if (s.phase === 'pickHand' || s.phase === 'pickDraw') {
      var pick = a.type === 'pick' && find(s.options, a.id);
      if (!pick) throw new Error('고를 수 없는 패');
      if (s.phase === 'pickHand') { s.t.handTake = [s.t.played, pick]; s.phase = 'draw'; }
      else { s.t.drawTake = [s.t.drawn, pick]; s.phase = 'resolve'; }
      s.options = [];
      return ev;
    }
    if (s.phase === 'gukjin') {
      if (a.type !== 'gukjin') throw new Error('국진을 골라야 함');
      pl.gukjin = a.as === 'pi' ? 'pi' : 'yeol';
      afterTurn(s, ev);
      return ev;
    }
    if (s.phase === 'gostop') {
      if (a.type === 'go') {
        pl.go++; pl.goScore = score(pl).total;
        ev.push({ t: 'say', p: p, word: pl.go + '고' });
        nextTurn(s, ev);
      } else if (a.type === 'stop') {
        ev.push({ t: 'say', p: p, word: '스톱' });
        finish(s, p, ev);
      } else throw new Error('고/스톱을 골라야 함');
      return ev;
    }
    throw new Error('step() 을 부를 단계: ' + s.phase);
  }

  function step(s) {
    var ev = [];
    if (s.phase === 'draw') draw(s, ev);
    else if (s.phase === 'resolve') resolve(s, ev);
    return ev;
  }

  function draw(s, ev) {
    var t = s.t, p = s.turn, pl = s.players[p], card = s.deck.shift();
    while (card && card.bonus) {
      pl.cap.push(card);
      ev.push({ t: 'say', p: p, word: '덤' });
      card = s.deck.shift();
    }
    var match = card ? ofMonth(s.floor, card.month) : [];
    if (card) { s.floor.push(card); t.drawn = card; ev.push({ t: 'draw', p: p, card: card }); }

    var pm = t.played ? t.played.month : 0;
    if (card && pm && card.month === pm) {
      if (t.hm === 0) { t.handTake = [t.played, card]; t.marks.push('쪽'); }
      else if (t.hm === 1) { t.handTake = []; s.ppuk[pm] = p; pl.ppuk++; ev.push({ t: 'say', p: p, word: '뻑' }); }
      else if (t.hm === 2) { t.handTake = ofMonth(s.floor, pm); t.marks.push('따닥'); }
      s.phase = 'resolve';
      return;
    }
    if (t.played && t.hm === 3) eatPpuk(s, pm, ev);
    s.phase = 'resolve';
    if (!card) return;
    // 폭탄으로 가져갈 패는 이미 짝이 지어진 것
    if (t.bomb) match = match.filter(function (c) { return t.handTake.indexOf(c) < 0; });
    if (match.length === 1) t.drawTake = [card, match[0]];
    else if (match.length === 2) {
      if (same(match[0], match[1])) t.drawTake = [card, match[0]];
      else { s.phase = 'pickDraw'; s.options = match; }
    } else if (match.length === 3) { t.drawTake = match.concat([card]); eatPpuk(s, card.month, ev); }
  }

  // 진 쪽 먹은 패에서 피 한 장: 홑피 먼저, 없으면 쌍피 · 삼피(국진은 뺏기지 않음)
  function takePi(s, from, to, ev) {
    var list = s.players[from].cap.filter(function (c) { return c.type === 'pi'; });
    if (!list.length) return;
    list.sort(function (a, b) { return a.pi - b.pi; });
    var c = remove(s.players[from].cap, list[0]);
    s.players[to].cap.push(c);
    ev.push({ t: 'steal', from: from, to: to, card: c });
  }

  function resolve(s, ev) {
    var t = s.t, p = s.turn, pl = s.players[p];
    var take = t.handTake.concat(t.drawTake);
    var hadGukjin = take.some(function (c) { return c.gukjin; });
    take.forEach(function (c) { pl.cap.push(remove(s.floor, c)); });
    var last = !pl.hand.length && !pl.flips;   // 마지막 차례에는 쪽 · 따닥 · 싹쓸이로 피를 뺏지 않음
    var steals = 0;
    if (!last) t.marks.forEach(function (w) { ev.push({ t: 'say', p: p, word: w }); steals++; });
    t.eat.forEach(function (e) { steals += e.own ? 2 : 1; });
    if (t.bomb) steals++;
    if (!last && take.length && !s.floor.length) { ev.push({ t: 'say', p: p, word: '싹쓸이' }); steals++; }
    for (var i = 0; i < steals; i++)
      for (var k = 1; k < s.n; k++) takePi(s, (p + k) % s.n, p, ev);
    s.t = null;
    if (hadGukjin && s.ask[p] && !pl.gukjin) { s.phase = 'gukjin'; return; }
    afterTurn(s, ev);
  }

  function afterTurn(s, ev) {
    var p = s.turn, pl = s.players[p], total = score(pl).total;
    if (total >= s.win && total > pl.goScore) {
      // 낼 패가 없으면 고를 부를 수 없으니 바로 스톱
      if (!pl.hand.length && !pl.flips) { ev.push({ t: 'say', p: p, word: '스톱' }); finish(s, p, ev); }
      else s.phase = 'gostop';
      return;
    }
    nextTurn(s, ev);
  }

  function nextTurn(s, ev) {
    for (var k = 1; k <= s.n; k++) {
      var q = (s.turn + k) % s.n, pl = s.players[q];
      if (pl.hand.length || pl.flips) { s.turn = q; s.phase = 'play'; return; }
    }
    s.phase = 'over';
    s.result = { nagari: true, carry: s.carry, delta: s.players.map(function () { return 0; }) };
    ev.push({ t: 'say', p: s.turn, word: '나가리' });
    ev.push({ t: 'over' });
  }

  function finish(s, p, ev) {
    s.phase = 'over';
    s.result = settle(s, p);
    ev.push({ t: 'over' });
  }

  function nextCarry(s) { return s.result && s.result.nagari ? Math.min(s.carry + 1, CARRY_MAX) : 0; }

  var G = {
    CFG: CFG, CAP: CAP, CARRY_MAX: CARRY_MAX,
    newGame: newGame, apply: apply, step: step, legal: legal,
    score: score, scoreWith: scoreWith, goPoints: goPoints, settle: settle, nextCarry: nextCarry,
    canShake: canShake, bombMonths: bombMonths
  };
  root.GoRules = G;
  if (typeof module !== 'undefined' && module.exports) module.exports = G;
})(typeof window !== 'undefined' ? window : globalThis);

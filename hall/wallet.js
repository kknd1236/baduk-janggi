/* 놀이판 지갑 — 모든 내기 놀이가 함께 쓰는 자산 · 치부책(이력).
 *
 * 돈은 놀이 안의 「냥」뿐이다(실제 돈 · 결제 · 환전 없음).
 * 놀이 화면은 localStorage 를 직접 건드리지 말고 window.BJWallet 만 쓴다.
 *
 * 저장 키
 *   bj.wallet.v1       지금 자산 · 열린 판 · 놀이별 누계
 *   bj.wallet.log.v1   치부책(최근 2000줄, 줄마다 판 뒤 잔액)
 *   bj.wallet.days.v1  날짜별 묶음(시작 · 끝 잔액, 손익, 판 수 — 730일)
 *
 * 놀이 이름(game): 'blackjack' 'baccarat' 'poker' 'gostop' 'matgo' 'seotda' 'baduk' 'janggi'
 *
 * 쓰는 법
 *   BJWallet.recover('blackjack')            // 놀이 화면을 열 때 한 번: 끊긴 판을 「중단(건 돈 잃음)」으로 닫음
 *   var id = BJWallet.bet('blackjack', 500)  // 건 돈을 바로 뺌. 모자라면 null
 *   BJWallet.raise(id, 500)                  // 더블 · 레이즈처럼 판 중에 더 걸기. 모자라면 false
 *   BJWallet.settle(id, { payout: 1250 })    // 돌려받는 총액(건 돈 포함). 0 이면 다 잃음
 *   BJWallet.settle(id, { net: -700, bet: 100, note: '3점 · 흔들기' })
 *                                            // 판이 끝나야 액수가 정해지는 놀이(고스톱): bet(game, 0) 뒤 손익을 그대로.
 *                                            // 잃는 돈은 가진 만큼까지만(잔액은 0 아래로 안 감)
 *   settle 의 result 는 손익으로 저절로 'win' | 'lose' | 'push', 따로 주면 그 값.
 *
 *   BJWallet.balance()  BJWallet.fmt(1234) → '1,234냥'  BJWallet.canBet(n)
 *   BJWallet.history({ game, limit })  → 치부책 줄(새 것이 앞)
 *   BJWallet.stats('poker') / stats() → { rounds, win, lose, push, net, bet, maxWin, maxLoss }
 *   BJWallet.series(limit) → [{ t, bal }] (옛 것이 앞, 그래프용)   BJWallet.days() → [{ day, open, close, net, rounds, win, lose, relief }]
 *   BJWallet.canRelief() / relief()   // 잔액 100냥 아래 · 열린 판 없음 · 하루 한 번 → 객주에서 밑천 5,000냥
 *   BJWallet.reset()                  // 처음 밑천으로(치부책에 한 줄 남김). 물어보는 창은 화면이 띄운다
 *   window 이벤트 'bj:wallet' (detail: { bal, row }) — 잔액이 바뀔 때마다(다른 창 · iframe 에서 바뀌어도)
 *
 * 치부책 한 줄: { id, t, game, kind, bet, payout, net, bal, result, note }
 *   kind: 'round' 판 · 'forfeit' 중단 · 'relief' 밑천 빌림 · 'start' 처음 · 'reset' 새로 시작
 */
(function (root) {
  'use strict';
  var KEY = 'bj.wallet.v1', LOG = 'bj.wallet.log.v1', DAYS = 'bj.wallet.days.v1';
  var START = 10000, RELIEF = 5000, RELIEF_UNDER = 100, LOG_MAX = 2000, DAYS_MAX = 730;
  var LS = root.localStorage;

  function read(k, d) { try { var v = JSON.parse(LS.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }
  function write(k, v) { try { LS.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function dayOf(t) {
    var d = new Date(t), m = d.getMonth() + 1, n = d.getDate();
    return d.getFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (n < 10 ? '0' : '') + n;
  }
  function int(n) { n = Math.floor(Number(n)); return isFinite(n) ? n : NaN; }

  function fresh() {
    return { bal: START, start: START, peak: START, low: START, seq: 0, open: {}, tot: {},
             relief: { day: '', n: 0, sum: 0 }, since: Date.now() };
  }
  function load() {
    var s = read(KEY, null);
    if (!s || typeof s.bal !== 'number') {
      s = fresh();
      addRow(s, { game: 'wallet', kind: 'start', bet: 0, payout: 0, net: 0, result: '', note: '처음 밑천' });
      write(KEY, s);
    }
    if (!s.open) s.open = {};
    if (!s.tot) s.tot = {};
    if (!s.relief) s.relief = { day: '', n: 0, sum: 0 };
    return s;
  }

  // 치부책 한 줄 쓰고 날짜 묶음 · 누계를 고침. s.bal 은 이미 판 뒤 잔액이어야 한다.
  function addRow(s, r) {
    var t = Date.now();
    r.id = ++s.seq; r.t = t; r.bal = s.bal;
    var log = read(LOG, []);
    log.push(r);
    if (log.length > LOG_MAX) log = log.slice(log.length - LOG_MAX);
    write(LOG, log);

    var days = read(DAYS, {}), k = dayOf(t), d = days[k];
    if (!d) d = days[k] = { open: s.bal - r.net - (r.kind === 'relief' ? r.payout : 0), close: s.bal, net: 0, rounds: 0, win: 0, lose: 0, relief: 0 };
    d.close = s.bal;
    if (r.kind === 'round' || r.kind === 'forfeit') {
      d.net += r.net; d.rounds++;
      if (r.result === 'win') d.win++; else if (r.result === 'lose') d.lose++;
      var g = s.tot[r.game] || (s.tot[r.game] = { rounds: 0, win: 0, lose: 0, push: 0, net: 0, bet: 0, maxWin: 0, maxLoss: 0 });
      g.rounds++; g.net += r.net; g.bet += r.bet;
      if (r.result === 'win') g.win++; else if (r.result === 'lose') g.lose++; else g.push++;
      if (r.net > g.maxWin) g.maxWin = r.net;
      if (r.net < g.maxLoss) g.maxLoss = r.net;
    } else if (r.kind === 'relief') d.relief += r.payout;
    var keys = Object.keys(days).sort();
    while (keys.length > DAYS_MAX) delete days[keys.shift()];
    write(DAYS, days);

    if (s.bal > s.peak) s.peak = s.bal;
    if (s.bal < s.low) s.low = s.bal;
    return r;
  }

  function emit(s, row) {
    try { root.dispatchEvent(new root.CustomEvent('bj:wallet', { detail: { bal: s.bal, row: row || null } })); } catch (e) {}
  }

  function close(s, id, o, kind) {
    var op = s.open[id];
    if (!op) return null;
    delete s.open[id];
    o = o || {};
    var stake = op.stake, net, payout;
    if (typeof o.net === 'number') {
      net = int(o.net);
      if (net < -(s.bal + stake)) net = -(s.bal + stake);   // 가진 만큼만 잃는다
      payout = stake + net;
    } else {
      payout = Math.max(0, int(o.payout) || 0);
      net = payout - stake;
    }
    s.bal += payout;
    var row = addRow(s, {
      game: op.game, kind: kind || 'round',
      bet: typeof o.bet === 'number' ? int(o.bet) : stake,
      payout: payout, net: net,
      result: o.result || (net > 0 ? 'win' : net < 0 ? 'lose' : 'push'),
      note: o.note || op.note || ''
    });
    write(KEY, s);
    emit(s, row);
    return row;
  }

  var W = {
    START: START, RELIEF: RELIEF, RELIEF_UNDER: RELIEF_UNDER,
    GAMES: { blackjack: '블랙잭', baccarat: '바카라', poker: '포커', gostop: '고스톱', matgo: '맞고', seotda: '섯다', baduk: '내기 바둑', janggi: '내기 장기', omok: '내기 오목', wallet: '지갑' },

    balance: function () { return load().bal; },
    info: function () {
      var s = load(), open = 0, k;
      for (k in s.open) open += s.open[k].stake;
      return { bal: s.bal, start: s.start, peak: s.peak, low: s.low, since: s.since, onTable: open,
               reliefCount: s.relief.n, reliefSum: s.relief.sum };
    },
    fmt: function (n) { return (n < 0 ? '-' : '') + String(Math.abs(Math.round(n))).replace(/\B(?=(\d{3})+(?!\d))/g, ',') + '냥'; },
    canBet: function (n) { n = int(n); return n >= 0 && n <= load().bal; },

    bet: function (game, amount, note) {
      var s = load(); amount = int(amount);
      if (!game || !(amount >= 0) || amount > s.bal) return null;
      var id = 'r' + (++s.seq);
      s.bal -= amount;
      s.open[id] = { game: game, stake: amount, t: Date.now(), note: note || '' };
      write(KEY, s); emit(s);
      return id;
    },
    raise: function (id, amount) {
      var s = load(), op = s.open[id]; amount = int(amount);
      if (!op || !(amount > 0) || amount > s.bal) return false;
      s.bal -= amount; op.stake += amount;
      write(KEY, s); emit(s);
      return true;
    },
    stake: function (id) { var op = load().open[id]; return op ? op.stake : 0; },
    settle: function (id, o) { return close(load(), id, o, 'round'); },
    // 놀이 화면을 열 때: 그 놀이의 끊긴 판을 건 돈을 잃은 것으로 닫는다(창을 닫아 지는 판을 피하지 못하게).
    recover: function (game) {
      var s = load(), n = 0, id;
      for (id in s.open) if (s.open[id].game === game) { close(s, id, { payout: 0, result: 'lose', note: '중단' }, 'forfeit'); n++; }
      return n;
    },

    history: function (f) {
      f = f || {};
      var log = read(LOG, []).slice().reverse();
      if (f.game) log = log.filter(function (r) { return r.game === f.game; });
      return f.limit ? log.slice(0, f.limit) : log;
    },
    stats: function (game) {
      var tot = load().tot, z = { rounds: 0, win: 0, lose: 0, push: 0, net: 0, bet: 0, maxWin: 0, maxLoss: 0 }, k, g, f;
      if (game) { g = tot[game] || {}; for (f in z) z[f] = g[f] || 0; return z; }
      for (k in tot) {
        g = tot[k];
        z.rounds += g.rounds; z.win += g.win; z.lose += g.lose; z.push += g.push; z.net += g.net; z.bet += g.bet;
        if (g.maxWin > z.maxWin) z.maxWin = g.maxWin;
        if (g.maxLoss < z.maxLoss) z.maxLoss = g.maxLoss;
      }
      return z;
    },
    series: function (limit) {
      var log = read(LOG, []).map(function (r) { return { t: r.t, bal: r.bal }; });
      return limit ? log.slice(-limit) : log;
    },
    days: function () {
      var days = read(DAYS, {});
      return Object.keys(days).sort().map(function (k) { var d = days[k]; d.day = k; return d; });
    },

    canRelief: function () {
      var s = load(), k;
      for (k in s.open) return false;
      return s.bal < RELIEF_UNDER && s.relief.day !== dayOf(Date.now());
    },
    relief: function () {
      if (!W.canRelief()) return null;
      var s = load();
      s.bal += RELIEF;
      s.relief = { day: dayOf(Date.now()), n: s.relief.n + 1, sum: s.relief.sum + RELIEF };
      var row = addRow(s, { game: 'wallet', kind: 'relief', bet: 0, payout: RELIEF, net: 0, result: '', note: '객주에서 밑천을 빌림' });
      write(KEY, s); emit(s, row);
      return row;
    },
    reset: function () {
      var old = load(), s = fresh();
      s.seq = old.seq;
      var row = addRow(s, { game: 'wallet', kind: 'reset', bet: 0, payout: 0, net: 0, result: '', note: '새로 시작(앞 잔액 ' + W.fmt(old.bal) + ')' });
      write(KEY, s); emit(s, row);
      return row;
    }
  };

  // 다른 창 · iframe 에서 잔액이 바뀌면 이쪽에도 알림
  if (root.addEventListener) root.addEventListener('storage', function (e) { if (e.key === KEY) emit(load()); });

  root.BJWallet = W;
  if (typeof module !== 'undefined' && module.exports) module.exports = W;
})(typeof window !== 'undefined' ? window : globalThis);

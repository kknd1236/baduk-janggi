/* 치부책 화면(ledger.html) — 자료는 모두 window.BJWallet(wallet.js) 에서 읽는다. */
(function () {
  'use strict';
  var W = window.BJWallet, N = window.NoriTable;
  var $ = function (id) { return document.getElementById(id); };
  var KIND = { round: '', forfeit: '중단', relief: '밑천', start: '처음', reset: '새로 시작' };
  var DAY_STEP = 14, ROW_STEP = 30;
  var dayN = DAY_STEP, rowN = ROW_STEP, sel = null, pts = [];

  function h(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  var p2 = function (n) { return (n < 10 ? '0' : '') + n; };
  function when(t, year) {
    var d = new Date(t);
    return (year ? d.getFullYear() + '-' : '') + p2(d.getMonth() + 1) + (year ? '-' : '/') + p2(d.getDate()) + ' ' + p2(d.getHours()) + ':' + p2(d.getMinutes());
  }
  var num = function (n) { return W.fmt(n).replace('냥', ''); };
  var sign = function (n) { return (n > 0 ? '+' : '') + num(n); };
  var tone = function (n) { return n > 0 ? 'up' : n < 0 ? 'down' : ''; };
  var gameName = function (g) { return W.GAMES[g] || g; };

  // head: [[글, class]] · rows: [[[글, class]]]
  function table(head, rows, label) {
    var wrap = h('div', 'lg-scroll'), t = h('table'), tr = h('tr');
    t.setAttribute('aria-label', label);
    head.forEach(function (c) { var th = h('th', c[1], c[0]); th.scope = 'col'; tr.appendChild(th); });
    t.appendChild(h('thead')).appendChild(tr);
    var body = t.appendChild(h('tbody'));
    rows.forEach(function (r) {
      var line = h('tr');
      r.forEach(function (c) { line.appendChild(h('td', c[1], c[0])); });
      body.appendChild(line);
    });
    wrap.appendChild(t);
    return wrap;
  }
  function more(box, left, on) {
    if (left <= 0) return;
    var p = h('div', 'nori-actions'), b = h('button', 'nbtn', '더 보기 (' + left + ')');
    b.type = 'button';
    b.addEventListener('click', on);
    p.appendChild(b);
    box.appendChild(p);
  }

  /* ── 주머니 형편 ── */
  function summary() {
    var i = W.info(), box = $('lgSum');
    box.textContent = '';
    [['지금 자산', W.fmt(i.bal)], ['처음 밑천', W.fmt(i.start)], ['가장 많았을 때', W.fmt(i.peak)], ['가장 적었을 때', W.fmt(i.low)],
      ['판에 걸려 있는 돈', W.fmt(i.onTable)], ['밑천 빌린 횟수', i.reliefCount + '번' + (i.reliefSum ? ' · ' + W.fmt(i.reliefSum) : '')]]
      .forEach(function (x) {
        var d = h('div');
        d.appendChild(h('small', null, x[0]));
        d.appendChild(h('b', null, x[1]));
        box.appendChild(d);
      });
  }

  /* ── 잔액 그래프: 가로 = 기록 순서, 세로 = 그 뒤 잔액 ── */
  var NS = 'http://www.w3.org/2000/svg';
  function el(tag, at, parent) {
    var e = document.createElementNS(NS, tag);
    for (var k in at) e.setAttribute(k, at[k]);
    if (parent) parent.appendChild(e);
    return e;
  }
  function niceStep(span) {
    var raw = span / 4, p = Math.pow(10, Math.floor(Math.log(raw) / Math.LN10)), m = raw / p;
    return Math.max(1, (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * p);
  }
  var tickLabel = function (v) { return v >= 10000 && v % 1000 === 0 ? (v / 10000) + '만' : num(v); };

  function graph() {
    var box = $('lgGraph');
    pts = W.series();
    box.textContent = '';
    if (!pts.length) return;
    var width = Math.max(260, box.clientWidth || 320), height = window.innerHeight < 500 ? 170 : 220;
    var L = 46, R = 12, T = 12, B = 24;
    var vals = pts.map(function (p) { return p.bal; }), start = W.info().start;
    var lo = Math.min.apply(null, vals.concat(start)), hi = Math.max.apply(null, vals.concat(start));
    var step = niceStep((hi - lo) || 1000);
    lo = Math.max(0, Math.floor(lo / step) * step);
    hi = Math.ceil(hi / step) * step;
    if (hi === lo) hi = lo + step;
    var x = function (i) { return pts.length === 1 ? L + (width - L - R) / 2 : L + (width - L - R) * i / (pts.length - 1); };
    var y = function (v) { return T + (height - T - B) * (1 - (v - lo) / (hi - lo)); };

    var svg = el('svg', { viewBox: '0 0 ' + width + ' ' + height, height: height, tabindex: 0, role: 'img',
      'aria-label': '잔액 그래프. 기록 ' + pts.length + '줄, 지금 ' + W.fmt(pts[pts.length - 1].bal) + '. 왼쪽 · 오른쪽 화살표로 값 보기' }, box);
    for (var v = lo; v <= hi + .5; v += step) {
      el('line', { x1: L, x2: width - R, y1: y(v), y2: y(v), stroke: 'var(--line)', 'stroke-width': 1, opacity: .45 }, svg);
      el('text', { x: L - 6, y: y(v) + 4, 'text-anchor': 'end' }, svg).textContent = tickLabel(v);
    }
    el('line', { x1: L, x2: width - R, y1: y(start), y2: y(start), stroke: 'var(--ink-soft)', 'stroke-width': 1, 'stroke-dasharray': '4 4' }, svg);
    el('text', { x: width - R, y: y(start) - 4, 'text-anchor': 'end' }, svg).textContent = '처음 밑천';
    var marks = pts.length < 3 ? [pts.length - 1] : [0, Math.floor((pts.length - 1) / 2), pts.length - 1];
    marks.forEach(function (i, k) {
      el('text', { x: x(i), y: height - 7, 'text-anchor': marks.length === 1 ? 'middle' : k === 0 ? 'start' : k === marks.length - 1 ? 'end' : 'middle' }, svg)
        .textContent = when(pts[i].t).slice(0, 5);
    });
    if (pts.length > 1)
      el('path', { d: pts.map(function (p, i) { return (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(p.bal).toFixed(1); }).join(''),
        fill: 'none', stroke: 'var(--plot)', 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }, svg);
    var cross = el('line', { y1: T, y2: height - B, stroke: 'var(--ink-soft)', 'stroke-width': 1 }, svg);
    var dot = el('circle', { r: 5, fill: 'var(--plot)', stroke: 'var(--paper)', 'stroke-width': 2 }, svg);

    function pick(i) {
      sel = Math.max(0, Math.min(pts.length - 1, i));
      var p = pts[sel];
      cross.setAttribute('x1', x(sel)); cross.setAttribute('x2', x(sel));
      dot.setAttribute('cx', x(sel)); dot.setAttribute('cy', y(p.bal));
      var diff = sel ? p.bal - pts[sel - 1].bal : 0;
      $('lgRead').textContent = when(p.t, true) + ' · ' + (sel + 1) + '/' + pts.length + '번째 · ' + W.fmt(p.bal) + (diff ? ' (' + sign(diff) + ')' : '');
    }
    function at(e) {
      var r = svg.getBoundingClientRect(), px = (e.clientX - r.left) * width / r.width;
      pick(Math.round((px - L) / Math.max(1, width - L - R) * (pts.length - 1)));
    }
    svg.addEventListener('pointerdown', at);
    svg.addEventListener('pointermove', at);
    svg.addEventListener('keydown', function (e) {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      e.preventDefault();
      pick(sel + (e.key === 'ArrowLeft' ? -1 : 1));
    });
    pick(sel === null ? pts.length - 1 : sel);
  }

  /* ── 날짜별 ── */
  function days() {
    var box = $('lgDays'), all = W.days().reverse();
    box.textContent = '';
    if (!all.length) { box.appendChild(h('p', 'lg-empty', '아직 기록이 없습니다.')); return; }
    box.appendChild(table([['날짜'], ['판'], ['승 · 패'], ['손익'], ['끝 잔액'], ['빌림', 'wide']], all.slice(0, dayN).map(function (d) {
      return [[d.day.slice(2)], [String(d.rounds)], [d.win + ' · ' + d.lose], [sign(d.net), tone(d.net)], [num(d.close)], [d.relief ? num(d.relief) : '', 'wide']];
    }), '날짜별 손익(냥)'));
    more(box, all.length - dayN, function () { dayN += DAY_STEP * 2; days(); });
  }

  /* ── 놀이별 ── */
  function games() {
    var box = $('lgGames'), rows = [];
    box.textContent = '';
    Object.keys(W.GAMES).forEach(function (g) {
      if (g === 'wallet') return;
      var s = W.stats(g);
      if (!s.rounds) return;
      rows.push([[gameName(g)], [s.win + ' · ' + s.lose + ' · ' + s.push], [sign(s.net), tone(s.net)], [s.maxWin ? sign(s.maxWin) : '—'], [s.maxLoss ? sign(s.maxLoss) : '—'], [num(s.bet), 'wide']]);
    });
    if (!rows.length) { box.appendChild(h('p', 'lg-empty', '아직 끝낸 판이 없습니다.')); return; }
    var all = W.stats();
    rows.push([['모두'], [all.win + ' · ' + all.lose + ' · ' + all.push], [sign(all.net), tone(all.net)], [all.maxWin ? sign(all.maxWin) : '—'], [all.maxLoss ? sign(all.maxLoss) : '—'], [num(all.bet), 'wide']]);
    box.appendChild(table([['놀이'], ['승·패·비김'], ['손익'], ['가장 딴 판'], ['가장 잃은 판'], ['건 돈 합', 'wide']], rows, '놀이별 전적과 손익(냥)'));
  }

  /* ── 판마다 ── */
  function rows() {
    var g = $('lgFilter').value;
    return W.history(g ? { game: g } : {});
  }
  function list() {
    var box = $('lgList'), all = rows();
    box.textContent = '';
    if (!all.length) { box.appendChild(h('p', 'lg-empty', '이 놀이의 기록이 없습니다.')); return; }
    box.appendChild(table([['때'], ['놀이'], ['건 돈', 'wide'], ['받은 돈', 'wide'], ['손익'], ['판 뒤'], ['적바림', 'wide']], all.slice(0, rowN).map(function (r) {
      var round = r.kind === 'round' || r.kind === 'forfeit';
      var who = round ? gameName(r.game) + (r.kind === 'forfeit' ? ' (중단)' : '') : KIND[r.kind] || r.kind;
      var gain = r.kind === 'relief' ? r.payout : r.net;
      return [[when(r.t)], [who, 'l'], [round ? num(r.bet) : '', 'wide'], [r.payout ? num(r.payout) : '', 'wide'],
        [round || gain ? sign(gain) : '', tone(gain)], [num(r.bal)], [r.note || '', 'wide note l']];
    }), '판마다 기록(냥), 새 것이 위'));
    more(box, all.length - rowN, function () { rowN += ROW_STEP * 2; list(); });
  }

  function csv() {
    var esc = function (v) {
      v = String(v == null ? '' : v);
      if (/^[=+@]/.test(v)) v = "'" + v;            // 표 계산 프로그램이 식으로 읽지 않게
      return /[",\r\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
    };
    var lines = [['번호', '때', '놀이', '종류', '건 돈', '받은 돈', '손익', '판 뒤 잔액', '결과', '적바림']];
    rows().slice().reverse().forEach(function (r) {
      lines.push([r.id, when(r.t, true), gameName(r.game), KIND[r.kind] || '판', r.bet, r.payout, r.net, r.bal,
        { win: '이김', lose: '짐', push: '비김' }[r.result] || '', r.note]);
    });
    var blob = new Blob(['﻿' + lines.map(function (l) { return l.map(esc).join(','); }).join('\r\n')], { type: 'text/csv;charset=utf-8' });
    var a = h('a');
    a.href = URL.createObjectURL(blob);
    var d = new Date();
    a.download = 'chibu_' + d.getFullYear() + p2(d.getMonth() + 1) + p2(d.getDate()) + '.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
  }

  function draw() { summary(); graph(); days(); games(); list(); }

  var f = $('lgFilter');
  f.appendChild(new Option('모두', ''));
  Object.keys(W.GAMES).forEach(function (g) { f.appendChild(new Option(g === 'wallet' ? '지갑(밑천 · 새로 시작)' : W.GAMES[g], g)); });
  f.addEventListener('change', function () { rowN = ROW_STEP; list(); });
  $('lgCsv').addEventListener('click', csv);
  $('lgReset').addEventListener('click', function () {
    var dlg = $('lgDlg');
    var text = '자산을 처음 밑천 ' + W.fmt(W.START) + '으로 되돌립니다. 놀이별 전적은 0 부터 다시 세고, 걸려 있던 판은 없어집니다. 판마다 기록은 남습니다.';
    var go = function () { sel = null; W.reset(); };
    if (!dlg.showModal) { if (window.confirm(text)) go(); return; }
    $('lgDlgT').textContent = text;
    dlg.returnValue = 'no';
    dlg.onclose = function () { if (dlg.returnValue === 'yes') go(); };
    dlg.showModal();
  });
  window.addEventListener('bj:wallet', function () { sel = null; draw(); });
  window.addEventListener('pageshow', draw);
  var rz = 0;
  window.addEventListener('resize', function () { clearTimeout(rz); rz = setTimeout(graph, 150); });
  N.relief($('lgRelief'));
  draw();
})();

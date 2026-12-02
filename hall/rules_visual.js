/* rules_visual.js — 규칙 패널 · 교재를 그림으로(2026-12-03). 그림은 이 앱의 cards/*.svg · hwatu/*.svg 만 쓴다.
 *  · 놀이 화면: 규칙 칸(.bj-rules · .bc-rules · .pk-ranks · .gs-rules · .sd-guide)의 맨 위에 예시 패 · 표를 넣고,
 *    원래 글은 「글로 된 규칙 전부」 안으로 접는다. 칸은 nori.css 가 판 위에 띄우므로 판은 움직이지 않는다.
 *  · 교재(book.html): book.js 가 글을 그린 뒤 RulesVisual.book(상자) — {{c:SA HK}} 카드 · {{h:m03g m08g}} 화투를 그림으로,
 *    블랙잭 기본 전략표(스 · 히 · 더 · 나)는 칸 색으로, 백분율 칸은 막대로.
 *  패 표기: 카드 'SA' 'H10' 'DK' 'C7', 뒷면 '#'. 화투 'm03g' 'm08y'(hwatu.js 의 id), 뒷면 '?'. 뒤에 '-' 흐리게 · '*' 금테 · '~' 눕힘.
 */
(function () {
  'use strict';
  var esc = function (s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };
  var SUIT = { S: '스페이드', H: '하트', D: '다이아', C: '클로버' };
  function cardAlt(id) { var m = /^([SHDC])(A|[2-9]|10|J|Q|K)$/.exec(id); return m ? SUIT[m[1]] + ' ' + m[2] : '카드'; }
  var MON = ['', '1월 솔', '2월 매조', '3월 벚꽃', '4월 흑싸리', '5월 난초', '6월 모란', '7월 홍싸리', '8월 공산', '9월 국진', '10월 단풍', '11월 오동', '12월 비'];
  var KIND = { g: '광', y: '열끗', t: '띠', s: '쌍피', p: '피' };
  function hwAlt(id) { var m = /^m(\d\d)([gytsp])/.exec(id); return m ? MON[+m[1]] + ' ' + KIND[m[2]] : '화투'; }

  // 패 한 줄. ids: 'SA HK' 또는 배열. hw: 화투면 true
  function hand(ids, hw) {
    var list = typeof ids === 'string' ? ids.trim().split(/[\s,]+/) : ids;
    var html = list.map(function (raw) {
      var m = /^(.*?)([-*~]*)$/.exec(raw), id = m[1], fx = m[2], cls = [];
      if (fx.indexOf('-') >= 0) cls.push('rv-dim');
      if (fx.indexOf('*') >= 0) cls.push('rv-hi');
      if (fx.indexOf('~') >= 0) cls.push('rv-tilt');
      if (id === '#' || id === '?') return '<span class="rv-back' + (cls.length ? ' ' + cls.join(' ') : '') + '" role="img" aria-label="엎은 패"></span>';
      var src = hw ? 'hwatu/' + id + '.svg' : 'cards/' + id + '.svg';
      return '<img src="' + src + '" alt="' + esc(hw ? hwAlt(id) : cardAlt(id)) + '"' + (cls.length ? ' class="' + cls.join(' ') + '"' : '') + ' loading="lazy" decoding="async">';
    }).join('');
    return '<span class="rv-hand' + (hw ? ' rv-hw' : '') + '">' + html + '</span>';
  }
  var C = function (ids) { return hand(ids, false); };
  var H = function (ids) { return hand(ids, true); };
  var res = function (t, k) { return '<span class="rv-res' + (k ? ' rv-' + k : '') + '">' + t + '</span>'; };
  var op = function (t) { return '<span class="rv-op">' + t + '</span>'; };
  // 장면 하나: 제목, 줄(html), 덧말
  function sc(title, row, note) {
    return '<div class="rv-sc"><b>' + title + '</b><div class="rv-row">' + row + '</div>' + (note ? '<p class="rv-note">' + note + '</p>' : '') + '</div>';
  }
  var grid = function (a) { return '<div class="rv-grid">' + a.join('') + '</div>'; };
  var h = function (t) { return '<p class="rv-h">' + t + '</p>'; };
  var flow = function (a) { return '<div class="rv-flow">' + a.map(function (x) { return '<span>' + x + '</span>'; }).join('<i>›</i>') + '</div>'; };

  /* ── 놀이별 그림 ── */
  var GAMES = {
    'bj-rules': function () {
      return h('카드 값') + grid([
        sc('숫자 그대로', C('D2 C7 H9'), '2~10 은 적힌 대로'),
        sc('그림은 10', C('SJ HQ CK D10'), 'J · Q · K 모두 10'),
        sc('A 는 1 또는 11', C('SA'), '유리한 쪽으로 셈')
      ]) + h('이런 패') + grid([
        sc('블랙잭', C('SA HK') + res('21 · 1.5배', 'gold'), '처음 두 장이 A + 10 값'),
        sc('버스트', C('C10 D6 S9') + res('25 · 짐', 'lose'), '21 넘으면 바로 짐'),
        sc('소프트 17', C('HA C6') + res('7 또는 17'), 'A 를 11 로 센 합. 받아도 안 터짐'),
        sc('더블', C('S6 H5') + op('+') + C('DK~') + res('21', 'win'), '건 돈 두 배 · 딱 한 장만'),
        sc('스플릿', C('S8 H8') + op('→') + C('S8 #') + C('H8 #'), '같은 숫자 두 장을 두 손으로'),
        sc('인슈어런스', '<span class="rv-row">' + C('CA #') + '</span>' + res('보험 ½ · 2:1'), '딜러 앞장이 A 일 때만. 길게 보면 손해')
      ]) + h('딜러') + grid([
        sc('16 이하 → 받음', C('S10 H6') + op('+') + C('D5') + res('21'), ''),
        sc('17 이상 → 멈춤', C('C10 D7') + res('멈춤', 'blue'), '소프트 17 도 멈춤')
      ]) + h('한 판 순서') + flow(['<b>걸기</b>최소 100냥', '<b>두 장씩</b>딜러 한 장 엎음', '<b>내 차례</b>히트 · 스탠드 · 더블 · 스플릿', '<b>딜러</b>17 까지 받음', '<b>셈</b>21 에 가까운 쪽']);
    },
    'bc-rules': function () {
      var rows = '<span class="rv-hd">뱅커</span><span class="rv-hd">섬</span>';
      for (var c = 0; c <= 9; c++) rows += '<span class="rv-hd">' + c + '</span>';
      var draw = function (b, p) {   // p: -1 플레이어가 섬, 0~9 플레이어 셋째 장 값
        if (p < 0) return b <= 5;
        return b <= 2 || (b === 3 && p !== 8) || (b === 4 && p >= 2 && p <= 7) || (b === 5 && p >= 4 && p <= 7) || (b === 6 && (p === 6 || p === 7));
      };
      for (var b = 0; b <= 7; b++) {
        rows += '<span class="rv-hd">' + b + '</span>';
        for (var p = -1; p <= 9; p++) rows += draw(b, p) ? '<span class="rv-d" aria-label="받음">●</span>' : '<span class="rv-s" aria-label="섬">·</span>';
      }
      return h('끗 셈 — 합의 끝자리') + grid([
        sc('15 → 5끗', C('H7 S8') + res('5'), '10 넘으면 끝자리만'),
        sc('그림 · 10 은 0', C('CK D10') + res('0 (바카라)'), 'A 는 1'),
        sc('내추럴', C('D4 S5') + res('9 · 끝', 'gold'), '두 장이 8 · 9 면 그대로 끝')
      ]) + h('셋째 장') + grid([
        sc('플레이어', C('C2 H3') + op('+') + C('#~') + res('0~5 받음', 'win'), '6 · 7 이면 섬'),
        sc('페어', C('S7 H7') + res('11:1', 'gold') + C('SK- HQ-') + res('아님'), '글자까지 같아야 페어')
      ]) + '<div class="rv-sc"><b>뱅커가 받는 때</b><div class="rv-mx" role="table" aria-label="뱅커 끗(줄)과 플레이어 셋째 장(칸)">' + rows + '</div>' +
        '<div class="rv-key"><span><i style="background:#2e7d4f"></i>받음</span><span><i style="background:rgba(185,165,127,.4)"></i>섬</span><span>줄 = 뱅커 끗 · 칸 = 플레이어 셋째 장(「섬」은 플레이어가 안 받았을 때)</span></div></div>' +
        h('배당') + '<div class="rv-chips">' + [['1:1', '플레이어'], ['0.95:1', '뱅커'], ['8:1', '타이'], ['11:1', '페어']].map(function (x) {
          return '<span class="rv-chip"><b>' + x[0] + '</b>' + x[1] + '</span>';
        }).join('') + '</div><p class="rv-note">타이면 플레이어 · 뱅커에 건 돈은 돌려줌. 뱅커는 수수료 5%.</p>';
    },
    'gs-rules': function () {
      return h('패 종류') + grid([
        sc('광 (5장)', H('m01g m03g m08g m11g m12g'), '12월 비광은 삼광 셈이 2점'),
        sc('열끗', H('m02y m04y m05y m06y m07y'), '5장 1점부터'),
        sc('띠', H('m01t m04t m06t m09t m12t'), '5장 1점부터'),
        sc('피 · 쌍피', H('m01p1 m05p2') + op('·') + H('m11s m12s'), '피 10장 1점. 쌍피는 2장 몫')
      ]) + h('족보') + grid([
        sc('고도리', H('m02y m04y m08y') + res('5점', 'gold'), '새 그림 열끗 셋'),
        sc('홍단', H('m01t m02t m03t') + res('3점', 'lose'), '글씨 있는 붉은 띠'),
        sc('청단', H('m06t m09t m10t') + res('3점', 'blue'), '푸른 띠'),
        sc('초단', H('m04t m05t m07t') + res('3점', 'win'), '글씨 없는 붉은 띠'),
        sc('삼광', H('m01g m03g m08g') + res('3점', 'gold'), '비광 끼면 2점 · 사광 4 · 오광 15')
      ]) + h('먹는 법') + grid([
        sc('같은 달 먹기', H('m05y') + op('→') + H('m05t*') + res('먹음', 'win'), '내 패와 바닥 패가 같은 달'),
        sc('쪽', H('m07y') + op('+') + H('m07t') + res('피 1장', 'win'), '낸 패를 뒤집은 패로 먹음'),
        sc('뻑', H('m09y m09t m09p1') + res('깔림', 'lose'), '석 장이 바닥에 그대로'),
        sc('폭탄', H('m03g m03t m03p1') + op('+') + H('m03p2') + res('2배', 'gold'), '손 석 장 + 바닥 한 장')
      ]) + h('고 · 스톱') + flow(['<b>7점</b>맞고(고스톱 3점)', '<b>고</b>더 친다 · 1고 +1 · 2고 +2', '<b>3고</b>부터 2배씩', '<b>스톱</b>점수 받고 끝']);
    },
    'sd-guide': function () {
      var step = function (ids, name, note, top) { return '<div class="rv-step' + (top ? ' rv-top' : '') + '">' + H(ids) + '<span><b>' + name + '</b>' + note + '</span></div>'; };
      return h('족보 — 위가 셈') + '<div class="rv-ladder">' +
        step('m03g m08g', '38광땡', '3광 + 8광. 가장 셈', true) +
        step('m01g m08g', '18광땡', '1광 + 8광', true) +
        step('m01g m03g', '13광땡', '1광 + 3광', true) +
        step('m10y m10t', '장땡', '10 두 장. 땡 가운데 가장 셈') +
        step('m01g m01t', '삥땡', '1 두 장. 땡 가운데 가장 낮음') +
        step('m01t m02y', '알리', '1 · 2') +
        step('m01t m04y', '독사', '1 · 4') +
        step('m01t m09y', '구삥', '1 · 9') +
        step('m01t m10y', '장삥', '1 · 10') +
        step('m04t m10t', '장사', '4 · 10') +
        step('m04y m06t', '세륙', '4 · 6') +
        step('m04t m05y', '갑오', '4 + 5 = 9끗. 끗 가운데 가장 셈') +
        step('m02t m08y', '망통', '2 + 8 = 10 → 0끗') +
        '</div>' + h('특수패') + grid([
          sc('땡잡이', H('m03t m07t') + res('1~9땡 잡음', 'win'), '잡을 땡 없으면 망통'),
          sc('암행어사', H('m04y m07y') + res('13 · 18광땡 잡음', 'win'), '열끗 둘. 아니면 1끗'),
          sc('구사', H('m04t m09t') + res('재경기'), '가장 센 패가 알리 아래면'),
          sc('멍텅구리 구사', H('m04y m09y') + res('재경기'), '열끗 둘. 가장 센 패가 장땡 아래면')
        ]) + h('한 판 순서') + flow(['<b>삥</b>모두 기본 판돈', '<b>한 장</b>첫 걸기', '<b>둘째 장</b>마지막 걸기', '<b>패 보기</b>센 사람이 판돈']);
    }
  };
  // 포커: poker.js 가 만든 족보 목록(#pkRanks)에 예시 패
  var PK = ['SA SK SQ SJ S10', 'H9 H8 H7 H6 H5', 'CQ DQ HQ SQ D3', 'S8 H8 D8 CK SK', 'DK D10 D7 D4 D2',
    'C9 D8 S7 H6 C5', 'H7 C7 S7 DK S2', 'SJ HJ C4 D4 HA', 'CA DA S9 H6 C3', 'SK H10 D7 C5 S2'];
  function poker(box) {
    var lis = box.querySelectorAll('#pkRanks > li');
    lis.forEach(function (li, i) { if (PK[i] && !li.querySelector('.rv-hand')) li.insertAdjacentHTML('beforeend', C(PK[i])); });
    return h('손 두 장 + 바닥 다섯 장 → 좋은 다섯 장') + grid([
      sc('내 손 · 바닥', C('HA SK') + op('+') + C('DA C7 D7 S2 HQ'), ''),
      sc('가장 좋은 다섯', C('HA* DA* C7* D7* SK*') + res('투페어', 'win'), 'A 짝 + 7 짝, 남은 장 K'),
      sc('가장 낮은 스트레이트', C('SA D2 C3 H4 S5'), 'A-2-3-4-5'),
      sc('같은 족보면', C('SJ HJ C9- D4- H2-') + op('<') + C('CJ DJ SA H5- D3-') + res('키커 A', 'win'), '남은 높은 장(키커)로')
    ]);
  }

  function enrich(det) {
    if (det.dataset.rv) return;
    var key = Object.keys(GAMES).concat(['pk-ranks']).filter(function (k) { return det.classList.contains(k); })[0];
    if (!key) return;
    det.dataset.rv = '1';
    var box = document.createElement('div'); box.className = 'rv';
    box.innerHTML = key === 'pk-ranks' ? poker(det) : GAMES[key]();
    // 둘 자리: 교재 링크 문단(맨 위) 다음, 없으면 제목 다음
    var links = [].filter.call(det.children, function (n) { return n.tagName === 'P' && n.querySelector('a'); })[0];
    var sum = det.querySelector(':scope > summary');
    var anchor = links && links.previousElementSibling === sum ? links : sum;
    anchor.after(box);
    if (key === 'pk-ranks') { var r = det.querySelector('#pkRanks'); (r.nextElementSibling || r).after(box); return; }   // 포커: 족보 목록 자체가 그림표라 글은 그대로, 예시는 그 아래
    // 원래 글은 접어 둠(링크 문단 · 제목 · 출처 · 그 밖 id 있는 것은 그대로)
    var more = document.createElement('details'); more.className = 'rv-more';
    more.innerHTML = '<summary>글로 된 규칙 전부</summary>';
    [].slice.call(det.children).forEach(function (n) {
      if (n === sum || n === box || n === links || n.id || /credit|learn|books/.test(n.className)) return;
      if (/^H[34]$/.test(n.tagName) && n.nextElementSibling && /learn|books/.test(n.nextElementSibling.className)) return;   // 「더 배우기」 제목
      more.appendChild(n);
    });
    if (more.children.length > 1) box.after(more);
  }
  function run() {
    document.querySelectorAll('details.bj-rules, details.bc-rules, details.pk-ranks, details.gs-rules, details.sd-guide').forEach(enrich);
  }

  /* ── 교재 ── */
  var ACT = { '스': 'rv-as', '히': 'rv-ah', '더': 'rv-ad', '나': 'rv-ap' };
  function book(out) {
    if (!out) return;
    // {{c:…}} {{h:…}} — 글자 마디에서만 바꿈(코드 · 링크 주소는 그대로)
    var walk = document.createTreeWalker(out, NodeFilter.SHOW_TEXT, { acceptNode: function (n) {
      return /\{\{[ch]:/.test(n.nodeValue) && !n.parentNode.closest('pre, code') ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
    } });
    var nodes = []; while (walk.nextNode()) nodes.push(walk.currentNode);
    nodes.forEach(function (n) {
      var span = document.createElement('span');
      span.innerHTML = esc(n.nodeValue).replace(/\{\{([ch]):([^}]+)\}\}/g, function (m, k, ids) { return hand(ids, k === 'h'); });
      n.replaceWith.apply(n, [].slice.call(span.childNodes));
    });
    // 블랙잭 기본 전략표: 칸이 스 · 히 · 더 · 나 뿐인 표
    var legend = false;
    out.querySelectorAll('table').forEach(function (t) {
      var tds = [].slice.call(t.querySelectorAll('tbody td'));
      var acts = tds.filter(function (td) { return ACT[td.textContent.trim()]; });
      if (acts.length >= 20) {
        acts.forEach(function (td) { td.classList.add('rv-a', ACT[td.textContent.trim()]); });
        if (!legend) {
          legend = true;
          var lg = document.createElement('div'); lg.className = 'rv-legend';
          lg.innerHTML = '<span><i style="background:#2e7d4f"></i>히 = 히트</span><span><i style="background:#6b7a8f"></i>스 = 스탠드</span><span><i style="background:#b8860b"></i>더 = 더블</span><span><i style="background:#2b5ea7"></i>나 = 스플릿</span>';
          t.before(lg);
        }
      }
      // 백분율 칸 → 막대
      tds.forEach(function (td) {
        var m = /^(\d{1,3}(?:\.\d+)?)%$/.exec(td.textContent.trim());
        if (m && +m[1] <= 100) { td.classList.add('rv-pct'); td.style.setProperty('--p', m[1] + '%'); }
      });
    });
  }

  window.RulesVisual = { hand: hand, book: book, run: run };
  if (!document.getElementById('mv')) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run); else run();
  }
})();

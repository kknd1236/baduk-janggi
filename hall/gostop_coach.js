/* 고스톱 · 맞고 연습 풀이 window.GoCoach — 처음인 사람(초등학생)도 알 수 있는 말로. 화면 없음(글만 만든다).
 * 상대 손패 · 더미는 보지 않는다. 추천은 상대 AI(GoAI)와 같은 셈. */
(function (root) {
  'use strict';
  var H = root.Hwatu, G = root.GoRules, AI = root.GoAI;

  // 외침 글자 → 그게 무엇인지 한 줄
  var WORDS = {
    '쪽': '낸 패는 짝이 없었는데, 뒤집은 패가 같은 달이라 바로 먹었어요. 다른 사람에게서 피를 한 장씩 받아요.',
    '뻑': '먹으려는 순간 같은 달이 또 나와서, 석 장이 바닥에 묶였어요. 넷째 장을 내는 사람이 모두 가져가요.',
    '뻑 먹기': '남이 뻑으로 남긴 석 장을 넷째 장으로 가져갔어요. 피를 한 장씩 더 받아요.',
    '자뻑': '자기가 뻑으로 남긴 것을 자기가 먹었어요. 피를 두 장씩 받아요.',
    '따닥': '바닥 두 장, 낸 패, 뒤집은 패까지 같은 달 넉 장을 한 번에 가져갔어요. 피를 한 장씩 받아요.',
    '싹쓸이': '바닥을 깨끗이 비웠어요. 피를 한 장씩 받아요.',
    '폭탄': '손의 같은 달 석 장으로 바닥 한 장까지 넉 장을 가져갔어요. 이기면 점수가 2배, 뒤에 「뒤집기만」을 두 번 할 수 있어요.',
    '흔들기': '같은 달 석 장을 들고 있다고 보여 줬어요. 이 사람이 이기면 점수가 2배예요.',
    '덤': '보너스 패예요. 바로 내 피가 되고 한 장을 더 받아요.',
    '스톱': '「그만!」을 불러 판이 끝났어요. 지금 점수로 셈을 해요.',
    '나가리': '아무도 스톱을 못 하고 패가 떨어졌어요. 비긴 것이고 다음 판은 2배예요.'
  };
  function word(w) {
    if (/고$/.test(w)) return '「한 번 더!」를 불렀어요. 판이 이어지고, 이 사람이 이기면 점수가 더 붙어요.';
    return WORDS[w] || '';
  }

  function count(cap, fn) { return cap.filter(fn).length; }
  var DAN = { hong: ['홍단', '1·2·3월의 빨간 글씨 띠'], cheong: ['청단', '6·9·10월의 파란 띠'], cho: ['초단', '4·5·7월의 글씨 없는 빨간 띠'] };

  // 이 패가 무슨 종류이고 모으면 무엇이 되는지(cap = 내가 먹은 패)
  function about(card, cap) {
    var sc = G.score({ cap: cap, gukjin: null });
    if (card.bonus) return '보너스 패(덤) — 내면 바로 내 피 ' + card.pi + '장이 되고, 한 장을 더 받아 이어서 쳐요.';
    if (card.type === 'gwang') return '광 — 제일 귀한 패. 3장이면 3점(비광이 끼면 2점), 4장 4점, 5장 15점. 내 광 ' + sc.gwang + '장' + (card.bi ? ' · 이 패가 비광' : '');
    if (card.type === 'yeol') {
      if (card.godori) return '열끗(새 그림) — 2·4·8월 새 석 장을 다 모으면 「고도리」 5점. 내 고도리 ' + sc.godori + '/3 · 열끗은 5장부터 1점';
      return '열끗(동물·물건 그림) — 5장 모으면 1점, 한 장마다 1점 더. 내 열끗 ' + sc.yeol + '장' + (card.gukjin ? ' · 이 국진은 피 두 장으로 쓸 수도 있어요' : '');
    }
    if (card.type === 'tti') {
      if (card.dan) return '띠(' + DAN[card.dan][0] + ') — ' + DAN[card.dan][1] + ' 석 장이면 3점. 지금 ' + sc.dan[card.dan] + '/3 · 띠는 5장부터 1점(내 띠 ' + sc.tti + '장)';
      return '띠 — 5장 모으면 1점, 한 장마다 1점 더. 내 띠 ' + sc.tti + '장';
    }
    return (card.pi > 1 ? '쌍피 — 피 두 장 몫. ' : '피 — 가장 흔한 패. ') + '피를 10장 모으면 1점, 한 장마다 1점 더. 내 피 ' + sc.pi + '장';
  }

  function short(card) { return card.name.replace(/^보너스 /, '덤 '); }
  function matches(s, card) { return s.floor.filter(function (c) { return c.month === card.month; }); }

  // 손패 한 장을 내면 어떻게 되는지
  function ifPlay(s, card) {
    if (card.bonus) return '';
    var m = matches(s, card);
    if (!m.length) return '바닥에 ' + card.month + '월이 없어요. 내면 바닥에 놓여요(뒤집은 패가 ' + card.month + '월이면 「쪽」).';
    if (m.length === 3) return '바닥에 ' + card.month + '월이 석 장! 내면 넉 장을 모두 가져와요.';
    if (m.length === 2) return '바닥에 ' + card.month + '월이 두 장 — 하나를 골라 먹어요.';
    return '바닥의 「' + short(m[0]) + '」 패와 짝이에요. 먹을 수 있어요(드물게 같은 달이 또 뒤집히면 「뻑」).';
  }

  // 추천: { action, card, why }
  function recommend(s) {
    var a = AI.choose(s, AI.PROFILES[2]), me = s.players[0];
    if (!a) return null;
    if (a.type === 'flip') return { action: a, why: '마땅히 낼 패가 없으니 「뒤집기만」으로 손패를 아껴요.' };
    if (a.type === 'bomb') return { action: a, card: me.hand.filter(function (c) { return c.month === a.month; })[0], why: a.month + '월 석 장으로 「폭탄」 — 넉 장을 먹고 2배예요.' };
    var card = me.hand.filter(function (c) { return c.id === a.id; })[0];
    if (a.type === 'bonus') return { action: a, card: card, why: '덤 패는 내기만 하면 이득이라 먼저 내요.' };
    var m = matches(s, card), why;
    if (m.length === 3) why = '같은 달 넉 장을 한꺼번에 가져올 수 있어요.';
    else if (m.length) {
      var best = m.slice().sort(function (x, y) { return AI.worth(y, me.cap) - AI.worth(x, me.cap); })[0];
      why = '바닥의 「' + short(best) + '」 패를 먹을 수 있고, 모으는 데 가장 보탬이 돼요.';
    } else if (me.hand.filter(function (c) { return c.month === card.month; }).length > 1) {
      why = '같은 ' + card.month + '월이 손에 더 있어서, 내려놓아도 다음에 도로 가져올 수 있어요.';
    } else {
      var other = me.hand.some(function (c) { return matches(s, c).length; });
      why = other ? '짝이 맞는 다른 패는 「뻑」이 나기 쉬워, 아깝지 않은 패를 내려놓는 쪽을 권해요.' : '먹을 짝이 없어요. 남이 가져가도 덜 아까운 패를 내려놓아요.';
    }
    if (a.shake) why += ' 석 장이니 「흔들기」도 해요(이기면 2배).';
    return { action: a, card: card, why: why };
  }

  // 지금 점수를 어떻게 셌는지
  function scoreLine(s, p) {
    var sc = G.score(s.players[p]);
    var how = sc.items.map(function (i) { return i.label + ' ' + i.pts + '점'; }).join(' + ');
    return '내 점수 ' + sc.total + '점' + (how ? ' = ' + how : ' (아직 점수가 되는 묶음이 없어요)') + ' · ' + s.win + '점이 되면 고/스톱';
  }

  // 고/스톱 창의 설명
  function goStop(s) {
    var me = s.players[0], next = me.go + 1, left = me.hand.length + me.flips;
    var a = AI.choose(s, AI.PROFILES[2]);
    var top = 0;
    s.players.forEach(function (pl, i) { if (i) top = Math.max(top, G.score(pl).total); });
    var bonus = next <= 2 ? '이기면 ' + next + '점이 더 붙어요' : '이기면 점수가 ' + Math.pow(2, next - 2) + '배가 돼요';
    return [
      '스톱 = 여기서 끝내고 지금 점수를 받아요(안전).',
      next + '고 = 더 쳐요. ' + bonus + '. 다만 점수가 더 늘어야 하고, 남이 먼저 나면 내가 더 물어요(고박).',
      '추천: ' + (a.type === 'go' ? next + '고' : '스톱') + ' — 남은 내 차례 ' + left + '번, 상대 중 가장 높은 점수 ' + top + '점(' + s.win + '점이면 남).'
    ].join('\n');
  }

  // 계산서 한 줄의 풀이
  var ITEM = [
    [/광$/, '광(光 표시 패)을 모은 점수'], [/^열끗/, '동물·물건 그림 5장부터 1점씩'], [/^고도리/, '2·4·8월의 새 석 장'],
    [/^띠/, '띠 5장부터 1점씩'], [/^홍단/, '1·2·3월 띠 석 장'], [/^청단/, '6·9·10월 파란 띠 석 장'], [/^초단/, '4·5·7월 띠 석 장'], [/^피/, '피 10장부터 1점씩(쌍피는 2장)']
  ];
  function explain(label) {
    for (var i = 0; i < ITEM.length; i++) if (ITEM[i][0].test(label)) return ITEM[i][1];
    return '';
  }
  var BAK = {
    pibak: '피박: 이긴 사람이 피로 점수를 냈는데 진 사람 피가 너무 적어 2배',
    gwangbak: '광박: 이긴 사람이 광으로 점수를 냈는데 진 사람은 광이 하나도 없어 2배',
    gobak: '고박: 고를 부르고 졌기 때문에 더 물어요'
  };
  var LINE = {
    sum: '위에 적은 점수를 모두 더한 것',
    go: '「고」를 부른 만큼 점수가 더 붙어요',
    meong: '이긴 사람이 열끗을 7장 넘게 모아 2배',
    shake: '흔들기나 폭탄을 한 번 할 때마다 2배',
    carry: '앞 판이 비겨서(나가리) 이번 판이 커졌어요',
    loser: '진 사람이 내는 점수 = 위 점수에 배수를 곱한 것'
  };

  var C = { word: word, about: about, ifPlay: ifPlay, recommend: recommend, scoreLine: scoreLine, goStop: goStop, explain: explain, BAK: BAK, LINE: LINE, short: short };
  root.GoCoach = C;
  if (typeof module !== 'undefined' && module.exports) module.exports = C;
})(typeof window !== 'undefined' ? window : globalThis);

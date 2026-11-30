/* 놀이판 기록실 화면(nori_hall.html) — 기록은 wallet.js(읽기만) · nori_quest.js 에서 */
(function () {
  'use strict';
  var W = window.BJWallet, Q = window.BJQuest, N = window.NoriTable;
  var $ = function (id) { return document.getElementById(id); };
  function h(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  var NAME = Q.GAME_NAME;
  var cls = function (n) { return n > 0 ? 'up' : n < 0 ? 'down' : ''; };
  var date = function (t) { var d = new Date(t); return (d.getMonth() + 1) + '월 ' + d.getDate() + '일'; };

  /* ── 손님 — 이름은 놀이 파일의 것(seotda_ai.js · poker_ai.js · gostop_ai.js) ── [이름, 하는 일, 말버릇, 놀이 습관, 뒷이야기 셋] */
  var GUESTS = [
    ['seotda', '섯다판', [
      ['박 영감', '포목점 주인', '살살 합시다.', '좀처럼 지르지 않는다. 걸면 대개 진짜 패.', ['비단 한 필을 재는 데 반나절이 걸린다. 패를 쪼는 것도 꼭 그렇다.', '젊어서 한 판에 가게 문짝까지 걸었다가 겨우 되찾은 뒤로 「살살」이 입에 붙었다.', '장롱 밑에는 그날의 화투 한 벌이 있다. 한 장이 모자란 채로.']],
      ['최 마담', '주막 안주인', '나 장땡이야, 장땡.', '자주 올리고 허세도 잦다.', ['주막 외상장부를 섯다 패 이름으로 적는다. 「삥땡」은 막걸리 한 사발.', '허세가 통하는 날에는 국밥 인심이 후해진다.', '실은 셈이 누구보다 빠르다. 지는 판도 손님을 붙잡는 장사라는 것.']],
      ['김 서방', '뱃사공', '노 젓듯 갑시다.', '웬만하면 따라온다. 상대 눈치는 덜 본다.', ['물살은 읽어도 사람 낯빛은 못 읽는다고 스스로 말한다.', '비 오는 날이면 배를 매고 화투판에 온다. 그래서 장마 때 가장 많이 잃는다.', '딴 돈은 아이 서당 월사금으로 먼저 떼어 둔다.']],
      ['오 훈장', '서당 훈장', '놀이에도 도가 있는 법.', '상대의 걸음새를 잘 읽는다.', ['학동들에게는 노름을 말리고 저녁이면 담요 앞에 앉는다.', '읽은 책보다 읽은 표정이 많다고 한 번 털어놓았다.', '문갑 속 공책에는 손님마다 버릇이 빼곡하다. 당신 쪽도 한 장 있다.']],
      ['만수', '장돌뱅이', '크게 놀아 봅시다!', '거칠게 지르고 허세가 가장 잦다.', ['닷새마다 장을 옮겨 다닌다. 판도 짐도 크게 벌인다.', '빈 봇짐으로 돌아간 날에도 노래는 부른다.', '언젠가 점방 하나 내는 것이 꿈이라, 그 돈만은 걸지 않는다.']],
      ['한 초시', '과거 준비생', '책값만 벌고 가겠소.', '무난하게 치며 셈이 꼼꼼하다.', ['초시에 붙은 것은 열두 해 전이다.', '「책값」은 번번이 국밥값이 된다.', '올봄에는 정말 과거 길에 오를 작정이라 노잣돈을 모은다.']]
    ]],
    ['poker', '포커 구락부', [
      ['윤 참봉', '조심스러운 손', '좋은 패가 올 때까지 기다리지요.', '패가 좋지 않으면 곧 접는다.', ['능참봉 시절, 밤새 능을 지키던 버릇으로 기다리는 데는 이골이 났다.', '구락부 초대장을 석 달 동안 품에 넣고 망설였다.', '접은 패를 몰래 세어 둔다. 이제 그 수가 만을 넘었다.']],
      ['서 훈장', '조심스러운 손', '서두를 까닭이 없네.', '문턱을 넘는 패만 들고 온다.', ['서양 카드의 J · Q · K 에 손수 한문 이름을 붙였다.', '확률표를 붓으로 베껴 부채에 적어 다닌다.', '그 부채를 펴는 날은 정말 고민될 때뿐이다.']],
      ['정 주사', '조심스러운 손', '장부에 남는 장사만 합니다.', '손해 볼 판에는 끼지 않는다.', ['우편국에서 셈 맞추는 일을 했다. 한 푼이 틀리면 밤을 새웠다.', '판에서 일어설 시간을 들어올 때 정해 둔다.', '꼭 한 번 그 시간을 넘긴 날이 있었는데, 당신 같은 손님이 있었다고 한다.']],
      ['민 진사', '조심스러운 손', '체면이 있지, 아무 패나 들겠소.', '드물게 들어오고, 들어오면 단단하다.', ['양관 계단에서 갓을 벗을지 말지 아직도 정하지 못했다.', '진 날에는 시를 한 수 짓는다. 시집이 제법 두껍다.', '그 시집의 마지막 장 제목은 「풀하우스」다.']],
      ['박 객주', '느슨한 손', '한 장만 더 봅시다.', '어지간한 패로도 따라온다.', ['객주 간판을 걸고 밑천을 빌려주는 사람이 정작 콜을 못 끊는다.', '손님의 짐을 맡아 주다 보니 남의 속은 모르는 게 낫다고 믿는다.', '빌려주고 못 받은 돈의 장부는 해마다 섣달에 태운다.']],
      ['최 서방', '느슨한 손', '여기까지 왔는데 어찌 접소.', '들어오면 끝까지 보려 한다.', ['인력거를 끈다. 언덕 중간에서는 절대 쉬지 않는 버릇이 판에서도 나온다.', '딴 날은 빈 인력거로 동네를 한 바퀴 돈다.', '언덕 위 양관이 궁금해서 처음 문을 두드렸다.']],
      ['오 마담', '느슨한 손', '구경이나 하지요, 뭐.', '싼 값이면 거의 따라온다.', ['개화 첫해에 양장점을 열었다. 펠트 색도 손수 골랐다고 한다.', '손님 옷깃만 보고 주머니 사정을 맞힌다.', '아직 못 맞힌 사람이 딱 하나 있는데, 그게 누구인지는 말하지 않는다.']],
      ['길 선달', '느슨한 손', '인생 뭐 있나, 콜!', '궁금하면 못 참고 따라온다.', ['벼슬은 못 받고 선달 이름만 남았다.', '팔도 유람길에 배운 놀이가 쉰 가지가 넘는다.', '그 가운데 제일 어려운 것은 「일어서기」였다고 한다.']],
      ['김 도령', '거친 손', '전부 올리겠소!', '자주 올리고 허세가 많다.', ['아버지 몰래 담을 넘어 온다. 담의 기와 하나가 늘 깨져 있다.', '허세를 연습하려고 거울 앞에서 반 시진을 보낸다.', '거울 속의 자신에게는 한 번도 이긴 적이 없다.']],
      ['마 사장', '거친 손', '돈은 돌아야 돈이지.', '판을 키우는 것을 좋아한다.', ['회사 이름이 세 번 바뀌었다. 사장 직함은 한 번도 안 바뀌었다.', '명함을 먼저 놓고 패를 집는다.', '첫 장사는 성냥 한 갑을 낱개로 파는 일이었다. 그 성냥갑을 아직 지닌다.']],
      ['한 포수', '거친 손', '겨눴으면 쏴야지.', '기회다 싶으면 크게 친다.', ['눈밭에서 사흘을 엎드려 기다린 적이 있다. 판에서는 반나절도 못 기다린다.', '산에서 내려오면 꼭 가죽값부터 셈한다.', '마지막 한 발을 남겨 두는 버릇만은 판에서도 지키려 애쓴다.']],
      ['장 역관', '거친 손', '말보다 돈이 정확하오.', '말을 흘리며 세게 친다.', ['세 나라 말로 허세를 부릴 수 있다.', '통역할 때는 한 마디도 보태지 않는다. 판에서만 보탠다.', '항구에서 마지막으로 배운 말은 「한 판만 더」였다.']]
    ]],
    ['gostop', '뒷방 고스톱 · 맞고', [
      ['마포 김 영감', '새우젓 장사 반평생', '천천히 가야 오래 가지.', '고를 아끼고, 싸지 않게 조심한다.', ['마포 나루에서 새우젓 독을 나르며 허리를 아꼈다. 패도 아껴 낸다.', '평생 3고를 두 번 불렀고, 두 번 다 날짜를 적어 두었다.', '세 번째 날짜 칸은 비워 둔 채 기다리는 중이다.']],
      ['왕십리 박 씨', '미나리꽝 주인', '못 먹어도 고!', '고를 잘 부른다. 조심은 덜 한다.', ['미나리는 베어도 또 난다며 잃어도 웃는다.', '「고」를 하도 외쳐 집 강아지 이름이 고가 되었다.', '딱 한 번 스톱을 부른 날, 동네에서 잔치를 열 뻔했다.']],
      ['청량리 순이네', '국밥집 안주인', '남의 패도 봐 가며 쳐야지.', '상대가 모으는 것을 잘 막는다.', ['새벽 장꾼의 주문을 한 번에 외우던 기억력이 바닥 패에도 쓰인다.', '국밥 솥을 걸어 두고 오느라 판이 길어지면 냄새가 난다며 서두른다.', '딴 돈은 따로 모아 겨울에 국밥을 거저 낸다.']]
    ]]
  ];
  var NEED = [1, 3, 7];

  /* ── 칭호 ── */
  function drawTitle() {
    var r = Q.rank(), now = Q.title();
    $('nhTitle').textContent = now;
    $('nhRank').textContent = '업적 ' + r.count + ' / ' + r.total + (r.next ? ' · ' + (r.next.at - r.count) + '개 더 이루면 「' + r.next.name + '」' : '');
    var sel = $('nhPick');
    sel.textContent = '';
    var auto = h('option', null, '등급 칭호(' + r.name + ')'); auto.value = ''; sel.appendChild(auto);
    Q.titles().forEach(function (t) { var o = h('option', null, t); o.value = t; sel.appendChild(o); });
    var chosen = Q.state().title;
    sel.value = Q.titles().indexOf(chosen) >= 0 ? chosen : '';
  }

  /* ── 오늘 ── */
  function drawToday() {
    var box = $('nhDares');
    box.textContent = '';
    Q.today().forEach(function (d) {
      var li = h('li', 'nh-dare' + (d.done ? ' done' : ''));
      var seal = h('i', 'nq-seal', '印'); seal.setAttribute('aria-hidden', 'true');
      var t = h('div', null, d.text);
      t.appendChild(h('small', null, d.done ? '해냈습니다' : d.n + ' / ' + d.need));
      li.appendChild(seal); li.appendChild(t);
      box.appendChild(li);
    });
    var s = Q.state();
    $('nhStamps').textContent = '모은 도장 ' + s.stamps + '개' + (s.fullDays ? ' · 셋 다 해낸 날 ' + s.fullDays + '번' : '');
  }

  /* ── 업적 ── */
  function drawAch() {
    var list = Q.list(), groups = [], box = $('nhAch');
    box.textContent = '';
    $('nhAchCount').textContent = list.filter(function (a) { return a.got; }).length + ' / ' + list.length;
    list.forEach(function (a) { if (groups.indexOf(a.group) < 0) groups.push(a.group); });
    groups.forEach(function (g) {
      box.appendChild(h('h3', 'nh-group', g));
      var grid = box.appendChild(h('div', 'nh-grid'));
      list.filter(function (a) { return a.group === g; }).forEach(function (a) {
        var c = h('div', 'nh-ach' + (a.got ? ' got' : ''));
        c.appendChild(h('b', null, a.name));
        c.appendChild(h('small', null, a.desc));
        if (a.title) c.appendChild(h('small', null, '칭호 「' + a.title + '」'));
        if (a.got) c.appendChild(h('small', 'when', date(a.got) + ' 이룸'));
        else if (a.need > 1) c.appendChild(h('small', null, N.fmt(a.n).replace('냥', '') + ' / ' + N.fmt(a.need).replace('냥', '')));
        grid.appendChild(c);
      });
    });
  }

  /* ── 내 기록 ── */
  function drawRecords() {
    var s = Q.state(), info = W.info(), all = W.stats();
    var sum = $('nhSum');
    sum.textContent = '';
    function item(label, value) { var d = h('div'); d.appendChild(h('small', null, label)); d.appendChild(h('b', null, value)); sum.appendChild(d); }
    var rate = function (w, l) { return w + l ? Math.round(w / (w + l) * 100) + '%' : '—'; };
    item('최고 자산', N.fmt(Math.max(s.peak, info.peak)));
    item('냥 건 판', all.rounds + '판');
    item('승률(비김 뺌)', rate(all.win, all.lose));
    item('가장 크게 딴 판', all.maxWin ? N.signed(all.maxWin) : '—');
    item('최장 연승', s.all.best ? s.all.best + '연승' : '—');
    var best = s.best;
    item('포커 최고 패', best.poker ? best.poker.name : '—');
    item('섯다 최고 패', best.seotda ? best.seotda.name : '—');
    item('고스톱 최고 판', best.gostop ? best.gostop.points + '점' + (best.gostop.go ? ' · ' + best.gostop.go + '고' : '') : '—');

    var box = $('nhTable');
    box.textContent = '';
    var games = Object.keys(NAME).filter(function (g) { return W.stats(g).rounds; });
    if (!games.length) { box.appendChild(h('p', 'nh-fine', '아직 냥을 걸고 친 판이 없습니다.')); return; }
    var table = h('table'), tr = table.createTHead().insertRow();
    ['놀이', '판', '승률', '연승', '큰 판', '손익'].forEach(function (x) { tr.appendChild(h('th', null, x)); });
    var body = table.createTBody();
    games.forEach(function (g) {
      var t = W.stats(g), row = body.insertRow();
      [NAME[g], t.rounds, rate(t.win, t.lose), (s.g[g] && s.g[g].best) || 0, t.maxWin ? N.signed(t.maxWin) : '—', N.signed(t.net)].forEach(function (v, i) {
        var td = row.insertCell(); td.textContent = v; if (i === 5) td.className = cls(t.net);
      });
    });
    box.appendChild(table);
  }

  // 이달의 한 판: 딴 판 가운데 「판 뒤 자산에 견줘 많이 딴 것 + 건 돈의 몇 곱 + 이름난 패」가 가장 큰 것
  function score(r) {
    var before = Math.max(1000, r.bal - r.net);
    return r.net / before + (r.bet ? Math.min(r.payout / r.bet, 30) / 20 : 0) + r.net / 50000 +
      (/광땡|장땡|포카드|풀하우스|스트레이트 플러시|오광|[3-9]고|타이|암행어사|땡잡이/.test(r.note) ? .5 : 0);
  }
  function drawStory() {
    var box = $('nhStory'), now = new Date(), from = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
    box.textContent = '';
    var rows = W.history().filter(function (r) { return r.t >= from && r.kind === 'round' && r.result === 'win' && r.net > 0; });
    if (!rows.length) { box.appendChild(h('p', 'nh-fine', '이달에 이긴 판이 아직 없습니다.')); return; }
    var r = rows.reduce(function (a, b) { return score(b) > score(a) ? b : a; });
    var d = new Date(r.t), hour = d.getHours();
    var when = hour < 6 ? '깊은 밤' : hour < 11 ? '아침' : hour < 17 ? '한낮' : hour < 21 ? '저녁' : '밤';
    var before = r.bal - r.net;
    var tail = r.net >= before ? '주머니가 한 판에 갑절이 넘게 불었습니다.' : r.bet && r.payout >= r.bet * 3 ? '건 돈이 몇 곱이 되어 돌아왔습니다.' : '자산은 ' + N.fmt(r.bal) + '이 되었습니다.';
    var p = h('div', 'nh-story');
    p.appendChild(h('p', null, date(r.t) + ' ' + when + ', ' + (NAME[r.game] || r.game) + ' 자리. ' + (r.bet ? N.fmt(r.bet) + '을 걸고 ' : '') + N.signed(r.net) + '을 거두었습니다. ' + tail));
    if (r.note) p.appendChild(h('p', 'nh-fine', '치부책 적바림: ' + r.note));
    box.appendChild(p);
  }

  var month = new Date(); month.setDate(1);
  function short(n) {
    var a = Math.abs(n), t = a >= 10000 ? (Math.round(a / 1000) / 10) + '만' : a >= 1000 ? (Math.round(a / 100) / 10) + '천' : String(a);
    return (n > 0 ? '+' : n < 0 ? '-' : '') + t;
  }
  function drawCalendar() {
    var y = month.getFullYear(), m = month.getMonth(), cal = $('nhCal'), days = {}, total = 0, played = 0;
    W.days().forEach(function (d) { days[d.day] = d; });
    $('nhMonth').textContent = y + '년 ' + (m + 1) + '월';
    var now = new Date();
    $('nhNext').disabled = y === now.getFullYear() && m === now.getMonth();
    cal.textContent = '';
    '일월화수목금토'.split('').forEach(function (w) { cal.appendChild(h('span', 'head', w)); });
    var first = new Date(y, m, 1).getDay(), last = new Date(y, m + 1, 0).getDate(), i;
    for (i = 0; i < first; i++) cal.appendChild(h('span', 'blank'));
    for (i = 1; i <= last; i++) {
      var d = days[Q.core.dayOf(new Date(y, m, i).getTime())], c = h('span', null, String(i));
      if (d && d.rounds) {
        total += d.net; played += d.rounds;
        c.appendChild(h('em', cls(d.net), short(d.net)));
        c.title = d.rounds + '판 · ' + N.signed(d.net);
      }
      cal.appendChild(c);
    }
    $('nhMonthSum').textContent = played ? '이달 ' + played + '판 · 손익 ' + N.signed(total) : '이 달에는 친 판이 없습니다.';
  }

  /* ── 손님 도감 ── */
  function drawGuests() {
    var s = Q.state(), box = $('nhGuests');
    box.textContent = '';
    GUESTS.forEach(function (room) {
      box.appendChild(h('h3', 'nh-group', room[1]));
      var grid = box.appendChild(h('div', 'nh-guests'));
      room[2].forEach(function (g) {
        var r = s.guests[room[0] + ':' + g[0]] || { met: 0, w: 0, l: 0 };
        var card = h('article', 'nh-guest'), head = card.appendChild(h('header'));
        head.appendChild(h('h3', null, g[0]));
        head.appendChild(h('small', null, g[1]));
        if (Q.core.isRival(r)) head.appendChild(h('span', 'rival', '맞수'));
        var say = card.appendChild(h('p')); say.appendChild(h('q', null, g[2]));
        card.appendChild(h('p', null, g[3]));
        card.appendChild(h('p', 'record', r.met ? r.met + '판 겨룸 · 내가 ' + r.w + '승 ' + r.l + '패' : '아직 겨룬 적 없음'));
        var ol = card.appendChild(h('ol'));
        g[4].forEach(function (line, i) {
          var open = r.w >= NEED[i];
          ol.appendChild(h('li', open ? '' : 'locked', open ? line : NEED[i] + '번 이기면 풀립니다'));
        });
        grid.appendChild(card);
      });
    });
  }

  /* ── 칸 바꾸기 ── */
  var TABS = ['today', 'ach', 'records', 'guests'];
  function show(id) {
    if (TABS.indexOf(id) < 0) id = 'today';
    TABS.forEach(function (t) {
      $('p-' + t).hidden = t !== id;
      $('t-' + t).setAttribute('aria-selected', String(t === id));
    });
  }
  TABS.forEach(function (t) {
    $('t-' + t).addEventListener('click', function () { history.replaceState(null, '', location.pathname + location.search + '#' + t); show(t); });
  });
  window.addEventListener('hashchange', function () { show(location.hash.slice(1)); });
  $('nhPrev').addEventListener('click', function () { month.setMonth(month.getMonth() - 1); drawCalendar(); });
  $('nhNext').addEventListener('click', function () { month.setMonth(month.getMonth() + 1); drawCalendar(); });
  $('nhPick').addEventListener('change', function () { Q.setTitle(this.value); drawTitle(); });

  function draw() { drawTitle(); drawToday(); drawAch(); drawRecords(); drawStory(); drawCalendar(); drawGuests(); }
  window.addEventListener('bj:quest', draw);
  Q.sync();
  draw();
  show(location.hash.slice(1));
})();

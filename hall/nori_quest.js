/* 놀이판 재밋거리 엔진 window.BJQuest — 업적 · 칭호 · 오늘의 도전 · 손님 전적(2026-11-30, nori-fun 세션).
 *
 * 서버 없음. 보는 것은 둘뿐이고 지갑은 읽기만 한다(냥을 주지도 빼지도 않음).
 *   ① 치부책 줄(window.BJWallet.history) — 돈 · 판 수 · 연승. 마지막으로 본 줄 번호 뒤만 센다.
 *   ② 놀이 화면이 판 끝에 내는 이벤트
 *        window.dispatchEvent(new CustomEvent('bj:feat', { detail: { game, feat: 'end', practice, … } }))
 *      practice 판은 업적 · 기록 · 전적에 세지 않는다(「연습해 보기」 도전만 예외).
 *      game 별 칸:
 *        blackjack  results[]('blackjack'|'win'|'lose'|'push'|…) · doubledWin · five(다섯 장 넘게 받고 이김)
 *        baccarat   winner · pt · bt · pp · bp · natural · on[](건 자리) · hit[](맞힌 자리)
 *        poker      won · showdown · folded · cat(0 하이카드 … 8 스트레이트 플러시) · hand(이름) · royal · pot · opp[{name,won}]
 *        gostop     mode('gostop'|'matgo') · won · nagari · go · points · pibak · gwangbak · gobak · chongtong · shake · meong
 *                   godori · ogwang · samgwang · dan · opp[{name,won}]
 *        seotda     won · tie · show · folded · score · hand · ttj(땡잡이로 땡 잡음) · amhaeng · opp[{name,won}]
 *      내기 바둑 · 장기 · 오목은 치부책 줄만으로 센다(game 'baduk' 'janggi' 'omok').
 *
 * 쪽에서 쓰는 것: nori_table.js 가 이 파일을 저절로 불러온다(놀이 화면 · 로비 · 치부책).
 *   BJQuest.state() · list() · titles() · title() · setTitle(id) · today() · rank()
 *   #nqLobby 가 있는 쪽에는 오늘의 도전 한 줄, .nt-strip 이 있으면 칭호를 붙인다.
 *   window 이벤트 'bj:quest' — 기록이 바뀔 때마다.
 * 저장 키 bj.nori.quest.v1
 */
(function (root) {
  'use strict';
  if (root.BJQuest) return;
  var KEY = 'bj.nori.quest.v1';
  var CARD5 = ['blackjack', 'baccarat', 'poker', 'gostop', 'seotda'];   // 다섯 놀이(맞고는 고스톱으로)
  var NAEGI = ['baduk', 'janggi', 'omok'];
  var GAME_NAME = { blackjack: '블랙잭', baccarat: '바카라', poker: '포커', gostop: '고스톱', matgo: '맞고', seotda: '섯다', baduk: '내기 바둑', janggi: '내기 장기', omok: '내기 오목' };

  function dayOf(t) {
    var d = new Date(t), m = d.getMonth() + 1, n = d.getDate();
    return d.getFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (n < 10 ? '0' : '') + n;
  }
  var family = function (g) { return g === 'matgo' ? 'gostop' : g; };

  function fresh() {
    return { v: 1, lastId: 0, all: tally(), g: {}, peak: 0, mult: 0, broke: false, comeback: 0, relief: 0,
      flags: {}, best: {}, guests: {}, got: {}, stamps: 0, fullDays: 0, day: null, title: '' };
  }
  function tally() { return { n: 0, w: 0, l: 0, net: 0, maxWin: 0, streak: 0, best: 0, slump: 0, worst: 0 }; }

  /* ── 업적 ── v(s) 가 need 이상이면 얻는다. title 이 있으면 그 칭호도 */
  var G = function (s, g) { return s.g[g] || tally(); };
  var F = function (k) { return function (s) { return s.flags[k] || 0; }; };
  var plays = function (g) { return function (s) { return G(s, g).n + (g === 'gostop' ? G(s, 'matgo').n : 0); }; };
  var wins = function (g) { return function (s) { return G(s, g).w + (g === 'gostop' ? G(s, 'matgo').w : 0); }; };
  var bestRun = function (g) { return function (s) { return g === 'gostop' ? Math.max(G(s, g).best, G(s, 'matgo').best) : G(s, g).best; }; };
  var sum = function (fn, list) { return function (s) { return list.reduce(function (a, g) { return a + fn(g)(s); }, 0); }; };
  var count = function (list, ok) { return list.filter(ok).length; };

  var A = [];
  function add(id, group, name, desc, v, need, title) { A.push({ id: id, group: group, name: name, desc: desc, v: v, need: need || 1, title: title || '' }); }

  // 놀이판 전체
  add('first', '놀이판', '첫 끗발', '냥을 걸고 처음 이기기', function (s) { return s.all.w; });
  add('n50', '놀이판', '문지방이 닳도록', '냥 건 판 50판', function (s) { return s.all.n; }, 50);
  add('n300', '놀이판', '자리 데우기', '냥 건 판 300판', function (s) { return s.all.n; }, 300);
  add('n1000', '놀이판', '천 판의 손', '냥 건 판 1,000판', function (s) { return s.all.n; }, 1000, '천 판의 손');
  add('s3', '놀이판', '세 판 내리', '3연승', function (s) { return s.all.best; }, 3);
  add('s5', '놀이판', '끗발이 섰다', '5연승', function (s) { return s.all.best; }, 5);
  add('s10', '놀이판', '열 판 내리', '10연승', function (s) { return s.all.best; }, 10, '무적의 끗발');
  add('l7', '놀이판', '그래도 앉았다', '7판 내리 지고도 일어서지 않기', function (s) { return s.all.worst; }, 7, '돌부처');
  add('big1', '놀이판', '큰 판', '한 판에 5,000냥 넘게 따기', function (s) { return s.all.maxWin; }, 5000);
  add('big2', '놀이판', '판을 쓸다', '한 판에 30,000냥 넘게 따기', function (s) { return s.all.maxWin; }, 30000, '판쓸이');
  add('mult', '놀이판', '열 곱 장사', '건 돈의 열 곱 넘게 돌려받기', function (s) { return s.mult; }, 10);
  add('x2', '놀이판', '밑천 갑절', '자산 20,000냥', function (s) { return s.peak; }, 20000);
  add('x5', '놀이판', '다섯 갑절', '자산 50,000냥', function (s) { return s.peak; }, 50000);
  add('x10', '놀이판', '열 갑절', '자산 100,000냥', function (s) { return s.peak; }, 100000, '알부자');
  add('x100', '놀이판', '만석꾼', '자산 1,000,000냥', function (s) { return s.peak; }, 1000000, '만석꾼');
  add('broke', '놀이판', '빈 주머니', '주머니가 100냥 아래로 내려가 보기', function (s) { return s.broke || s.comeback || s.relief ? 1 : 0; });
  add('back', '놀이판', '다시 일어서기', '빈털터리가 된 뒤 밑천 10,000냥을 되찾기', function (s) { return s.comeback; }, 1, '오뚝이');
  add('tour', '놀이판', '다섯 판 순례', '블랙잭 · 바카라 · 포커 · 고스톱(맞고) · 섯다를 하루에 모두', function (s) { return s.flags.tour || 0; }, 1, '마당발');
  add('all5', '놀이판', '두루 이겨 보기', '다섯 놀이에서 한 번씩 이기기', function (s) { return count(CARD5, function (g) { return wins(g)(s) > 0; }); }, 5);
  add('stamp3', '놀이판', '도장 셋', '오늘의 도전 3개 해내기', function (s) { return s.stamps; }, 3);
  add('stamp15', '놀이판', '도장 열다섯', '오늘의 도전 15개 해내기', function (s) { return s.stamps; }, 15);
  add('stamp60', '놀이판', '도장첩 한 권', '오늘의 도전 60개 해내기', function (s) { return s.stamps; }, 60, '도장 부자');

  // 컴퓨터 학원(hakwon_lab.js 가 과제를 통과할 때 bj:feat)
  add('hk1', '컴퓨터 학원', '첫 도장', '컴퓨터 학원 과제 하나 통과', F('hkStamps'));
  add('hk10', '컴퓨터 학원', '열 도장', '학원 과제 10개 통과', F('hkStamps'), 10);
  add('hkgame', '컴퓨터 학원', '게임 만드는 손', '「만들어 보기」 과제 8개 모두 통과', F('hkGames'), 8);
  add('hkbot', '컴퓨터 학원', '기계어로 두는 한 수', '블랙잭 봇과 오목 봇 과제 통과', F('hkBots'), 2);
  add('hkall', '컴퓨터 학원', '수료증', '학원 과제 36개 모두 통과', F('hkStamps'), 36, '기계어 박사');

  // 양관 카드방
  add('bj1', '블랙잭', '스물하나 첫걸음', '블랙잭에서 처음 이기기', wins('blackjack'));
  add('bjnat', '블랙잭', '두 장의 스물하나', '블랙잭(처음 두 장 21)으로 이기기', F('bjNatural'));
  add('bjnat10', '블랙잭', '스물하나 단골', '블랙잭으로 열 번 이기기', F('bjNatural'), 10, '스물하나');
  add('bjdbl', '블랙잭', '두 배의 배짱', '더블다운 성공', F('bjDouble'));
  add('bjfive', '블랙잭', '다섯 장 곡예', '다섯 장 넘게 받고도 이기기', F('bjFive'));
  add('bj100', '블랙잭', '딜러의 낯익은 손님', '블랙잭 100판', plays('blackjack'), 100);
  add('bc1', '바카라', '구슬 하나', '바카라에서 처음 이기기', wins('baccarat'));
  add('bctie', '바카라', '비김을 읽다', '타이에 걸어 맞히기', F('bcTie'), 1, '타이 점쟁이');
  add('bcpair', '바카라', '짝을 맞추다', '페어에 걸어 맞히기', F('bcPair'));
  add('bcnat', '바카라', '아홉 끗', '내추럴 9가 나온 편에 걸어 이기기', F('bcNine'));
  add('bc100', '바카라', '구슬판 한 장', '바카라 100판', plays('baccarat'), 100);
  add('pk1', '포커', '첫 팟', '포커에서 처음 이기기', wins('poker'));
  add('pkbluff', '포커', '빈손의 기세', '모두 접게 만들어 팟 가져오기', F('pkSteal'));
  add('pkstr', '포커', '줄줄이', '스트레이트로 이기기', F('pkCat4'));
  add('pkflush', '포커', '한 빛깔', '플러시로 이기기', F('pkCat5'));
  add('pkfull', '포커', '꽉 찬 집', '풀하우스로 이기기', F('pkCat6'));
  add('pkquad', '포커', '넷이 모이다', '포카드로 이기기', F('pkCat7'), 1, '포카드 신사');
  add('pksf', '포커', '하늘이 낸 패', '스트레이트 플러시로 이기기', F('pkCat8'), 1, '하늘 손');
  add('pk100', '포커', '구락부 회원', '포커 100판', plays('poker'), 100);
  add('yang', '놀이판', '양관 단골', '블랙잭 · 바카라 · 포커를 30판씩', function (s) { return count(['blackjack', 'baccarat', 'poker'], function (g) { return plays(g)(s) >= 30; }); }, 3, '양관 단골');

  // 뒷방 화투판
  add('go1', '고스톱 · 맞고', '첫 스톱', '고스톱 · 맞고에서 처음 나기', wins('gostop'));
  add('gogo', '고스톱 · 맞고', '고!', '고를 부르고 이기기', F('goGo'));
  add('go3', '고스톱 · 맞고', '삼 고', '3고 이상 부르고 이기기', F('goThree'), 1, '삼고 장사');
  add('gopi', '고스톱 · 맞고', '피바가지', '상대에게 피박 씌우기', F('goPibak'));
  add('gogw', '고스톱 · 맞고', '광바가지', '상대에게 광박 씌우기', F('goGwangbak'));
  add('godori', '고스톱 · 맞고', '고도리', '새 석 장 모아 이기기', F('goGodori'));
  add('godan', '고스톱 · 맞고', '단 맞춤', '홍단 · 청단 · 초단 가운데 하나로 이기기', F('goDan'));
  add('go5g', '고스톱 · 맞고', '오광', '광 다섯 장 모아 이기기', F('goOgwang'), 1, '오광 대감');
  add('goshake', '고스톱 · 맞고', '흔들고', '흔들고 이기기', F('goShake'));
  add('gopts', '고스톱 · 맞고', '스무 점 고개', '한 판 20점 넘게 받기', function (s) { return s.best.gostop ? s.best.gostop.points : 0; }, 20);
  add('st1', '섯다', '첫 끗', '섯다에서 처음 이기기', wins('seotda'));
  add('stttaeng', '섯다', '땡이요', '땡으로 이기기', F('stTtaeng'));
  add('stjang', '섯다', '장땡', '장땡으로 이기기', F('stJang'));
  add('stgwang', '섯다', '광땡', '광땡으로 이기기', F('stGwang'), 1, '광땡 임자');
  add('st38', '섯다', '삼팔광땡', '38광땡으로 이기기', F('st38'), 1, '삼팔광');
  add('stttj', '섯다', '땡 잡았다', '땡잡이로 상대의 땡 잡기', F('stTtj'), 1, '땡잡이');
  add('stam', '섯다', '암행어사 출두', '암행어사로 광땡 잡기', F('stAm'), 1, '암행어사');
  add('stmang', '섯다', '망통의 배짱', '망통 · 1끗 패로 판돈 가져오기', F('stBluff'));
  add('hwa', '놀이판', '뒷방 터줏대감', '고스톱(맞고) · 섯다를 50판씩', function (s) { return count(['gostop', 'seotda'], function (g) { return plays(g)(s) >= 50; }); }, 2, '뒷방 터줏대감');

  // 내기 대국
  add('ng1', '내기 대국', '내기 첫 승', '내기 바둑 · 장기 · 오목에서 이기기', sum(wins, NAEGI));
  add('ngbd', '내기 대국', '흑백의 내기', '내기 바둑 이기기', wins('baduk'));
  add('ngjg', '내기 대국', '장이야 멍이야', '내기 장기 이기기', wins('janggi'));
  add('ngom', '내기 대국', '다섯 알', '내기 오목 이기기', wins('omok'));
  add('ng10', '내기 대국', '내기꾼', '내기 대국 열 번 이기기', sum(wins, NAEGI), 10, '내기꾼');
  add('nghard', '내기 대국', '고수를 꺾다', '단 · 프로 · 최강(오목은 묵 사범 · 현무) 상대 내기에서 이기기', F('ngHard'), 1, '국수 잡는 손');

  // 사람
  add('rival', '손님', '맞수', '한 손님과 열 판 넘게 겨루며 서로 엎치락뒤치락하기', function (s) { return count(Object.keys(s.guests), function (k) { return isRival(s.guests[k]); }); });
  add('meet', '손님', '얼굴 익히기', '손님 열 사람과 겨루기', function (s) { return Object.keys(s.guests).length; }, 10);
  add('beat', '손님', '두루 꺾기', '손님 열 사람을 한 번씩 이기기', function (s) { return count(Object.keys(s.guests), function (k) { return s.guests[k].w > 0; }); }, 10);

  function isRival(r) { return r.met >= 10 && r.w >= 3 && r.l >= 3 && Math.min(r.w, r.l) / Math.max(r.w, r.l) >= 0.6; }

  /* 등급 칭호 — 얻은 업적 수로 */
  var RANKS = [[0, '뒷방 초짜'], [5, '문턱 손님'], [12, '판돌이'], [22, '꾼'], [34, '타짜'], [48, '판의 명인'], [60, '놀이판 어른']];

  /* ── 오늘의 도전 ── on: 'row'(치부책 줄) | 'feat'. group 이 다른 셋을 고른다 */
  var D = [];
  function dare(id, group, text, need, on, ok) { D.push({ id: id, group: group, text: text, need: need, on: on, ok: ok }); }
  var real = function (g, f) { return function (x) { return family(x.game) === g && !x.practice && (!f || f(x)); }; };
  var prac = function (g) { return function (x) { return x.practice && (!g || family(x.game) === g); }; };
  var rowOf = function (g, f) { return function (r) { return family(r.game) === g && (!f || f(r)); }; };
  var won = function (r) { return r.result === 'win'; };
  dare('bj5', 'blackjack', '블랙잭 5판 하기', 5, 'row', rowOf('blackjack'));
  dare('bj2w', 'blackjack', '블랙잭에서 두 번 이기기', 2, 'row', rowOf('blackjack', won));
  dare('bjd', 'blackjack', '블랙잭에서 블랙잭이나 더블로 한 번 이기기', 1, 'feat', real('blackjack', function (x) { return x.doubledWin || (x.results || []).indexOf('blackjack') >= 0; }));
  dare('bc3', 'baccarat', '바카라 3판 하기', 3, 'row', rowOf('baccarat'));
  dare('bcw', 'baccarat', '바카라에서 한 번 이기기', 1, 'row', rowOf('baccarat', won));
  dare('pk3', 'poker', '포커 3판 하기', 3, 'row', rowOf('poker'));
  dare('pkp', 'poker', '연습 모드로 포커 한 판', 1, 'feat', prac('poker'));
  dare('pkw', 'poker', '포커에서 팟 한 번 가져오기', 1, 'feat', real('poker', function (x) { return x.won; }));
  dare('go1', 'gostop', '고스톱이나 맞고 한 판', 1, 'row', rowOf('gostop'));
  dare('gop', 'gostop', '연습으로 고스톱 · 맞고 한 판', 1, 'feat', prac('gostop'));
  dare('gow', 'gostop', '고스톱 · 맞고에서 한 번 나기', 1, 'feat', real('gostop', function (x) { return x.won; }));
  dare('st3', 'seotda', '섯다 3판 하기', 3, 'row', rowOf('seotda'));
  dare('stw', 'seotda', '섯다에서 한 번 이기기', 1, 'feat', real('seotda', function (x) { return x.won; }));
  dare('stt', 'seotda', '섯다에서 땡이나 광땡으로 한 번 이기기', 1, 'feat', real('seotda', function (x) { return x.won && x.show && x.score > 100; }));
  dare('stp', 'seotda', '연습 모드로 섯다 한 판', 1, 'feat', prac('seotda'));
  dare('ng1', 'naegi', '내기 대국(바둑 · 장기 · 오목) 한 판', 1, 'row', function (r) { return NAEGI.indexOf(r.game) >= 0; });
  dare('any3', 'mix', '서로 다른 놀이 세 가지 하기', 3, 'row', function () { return true; });
  dare('anyp', 'mix', '아무 놀이나 연습 모드로 한 판', 1, 'feat', prac());
  dare('any3w', 'mix', '어느 놀이든 세 번 이기기', 3, 'row', won);

  // 날짜로 정해지는 셋
  function pick(day) {
    var seed = 2166136261, i;
    for (i = 0; i < day.length; i++) seed = Math.imul(seed ^ day.charCodeAt(i), 16777619) >>> 0;
    function rnd() { seed = (seed + 0x6D2B79F5) >>> 0; var t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
    var pool = D.slice(), out = [];
    while (out.length < 3 && pool.length) {
      var d = pool.splice(Math.floor(rnd() * pool.length), 1)[0];
      out.push(d.id);
      pool = pool.filter(function (x) { return x.group !== d.group; });
    }
    return out;
  }
  var byId = function (id) { return D.filter(function (d) { return d.id === id; })[0]; };

  function dayState(s, day) {
    if (!s.day || s.day.day !== day) s.day = { day: day, ids: pick(day), n: {}, done: {}, games: {} };
    return s.day;
  }
  // 도전 진행. x = 치부책 줄 또는 feat
  function progress(s, on, x, day, out) {
    var d = dayState(s, day);
    d.ids.forEach(function (id) {
      var c = byId(id);
      if (!c || c.on !== on || d.done[id] || !c.ok(x)) return;
      if (id === 'any3') { d.kinds = d.kinds || {}; d.kinds[family(x.game)] = 1; d.n[id] = Object.keys(d.kinds).length; }
      else d.n[id] = (d.n[id] || 0) + 1;
      if (d.n[id] >= c.need) {
        d.done[id] = 1; s.stamps++;
        out.push({ kind: 'dare', name: c.text });
        if (d.ids.every(function (k) { return d.done[k]; })) s.fullDays++;
      }
    });
  }

  function flag(s, k) { s.flags[k] = (s.flags[k] || 0) + 1; }
  function keepBest(s, game, value, info) { if (!s.best[game] || value > s.best[game].value) { info.value = value; s.best[game] = info; } }

  /* ── 치부책 줄 하나 ── (옛 것부터) today: 오늘 날짜 */
  function applyRow(s, r, today, out) {
    if (r.id > s.lastId) s.lastId = r.id;
    if (r.kind === 'reset') { s.broke = false; return; }
    if (r.bal > s.peak) s.peak = r.bal;
    if (r.kind === 'relief') { s.relief++; s.broke = true; return; }
    if (r.kind !== 'round' && r.kind !== 'forfeit') return;
    var g = s.g[r.game] || (s.g[r.game] = tally());
    [s.all, g].forEach(function (t) {
      t.n++; t.net += r.net;
      if (r.result === 'win') { t.w++; t.streak++; t.slump = 0; }
      else if (r.result === 'lose') { t.l++; t.slump++; t.streak = 0; }
      if (t.streak > t.best) t.best = t.streak;
      if (t.slump > t.worst) t.worst = t.slump;
      if (r.net > t.maxWin) t.maxWin = r.net;
    });
    if (r.bet > 0 && r.payout / r.bet > s.mult) s.mult = r.payout / r.bet;
    if (r.bal < 100) s.broke = true;
    else if (s.broke && r.bal >= 10000) { s.comeback++; s.broke = false; }
    if (NAEGI.indexOf(r.game) >= 0 && r.result === 'win' && !/에 걺/.test(r.note) && /\d단|프로|최강|묵 사범|현무/.test(r.note)) flag(s, 'ngHard');

    var day = dayOf(r.t);
    if (day !== today) return;
    var d = dayState(s, day);
    d.games[family(r.game)] = 1;
    if (!s.flags.tour && CARD5.every(function (k) { return d.games[k]; })) s.flags.tour = 1;
    progress(s, 'row', r, day, out);
  }

  /* ── 놀이 화면이 낸 판 끝 ── */
  function applyFeat(s, x, now, out) {
    if (!x || x.feat !== 'end' || !x.game) return;
    var day = dayOf(now), g = family(x.game);
    progress(s, 'feat', x, day, out);
    if (x.practice) return;

    (x.opp || []).forEach(function (o) {
      var k = g + ':' + o.name, r = s.guests[k] || (s.guests[k] = { met: 0, w: 0, l: 0 });
      r.met++;
      if (x.won && !x.tie) r.w++;
      else if (o.won && !x.won) r.l++;
      r.last = now;
    });

    if (g === 'hakwon') {   // 학원: 지금까지의 수(늘어나기만 함)
      [['hkStamps', x.stamps], ['hkGames', x.games], ['hkBots', x.bots]].forEach(function (p) { s.flags[p[0]] = Math.max(s.flags[p[0]] || 0, p[1] || 0); });
    } else if (g === 'blackjack') {
      (x.results || []).forEach(function (w) { if (w === 'blackjack') flag(s, 'bjNatural'); });
      if (x.doubledWin) flag(s, 'bjDouble');
      if (x.five) flag(s, 'bjFive');
    } else if (g === 'baccarat') {
      var hit = x.hit || [];
      if (hit.indexOf('tie') >= 0) flag(s, 'bcTie');
      if (hit.indexOf('pp') >= 0 || hit.indexOf('bp') >= 0) flag(s, 'bcPair');
      if (x.natural && hit.indexOf(x.winner) >= 0 && Math.max(x.pt, x.bt) === 9) flag(s, 'bcNine');
    } else if (g === 'poker') {
      if (x.showdown && !x.folded && x.cat != null) keepBest(s, 'poker', x.cat + (x.royal ? 1 : 0), { name: x.hand, won: !!x.won, t: now });
      if (x.won) {
        if (!x.showdown) flag(s, 'pkSteal');
        else if (x.cat >= 4) flag(s, 'pkCat' + x.cat);
      }
    } else if (g === 'gostop') {
      if (!x.won || x.nagari) return;
      keepBest(s, 'gostop', x.points, { points: x.points, go: x.go, mode: x.mode, t: now });
      if (x.go >= 1) flag(s, 'goGo');
      if (x.go >= 3) flag(s, 'goThree');
      ['pibak', 'gwangbak', 'godori', 'dan', 'ogwang', 'shake'].forEach(function (k) {
        if (x[k]) flag(s, 'go' + k.charAt(0).toUpperCase() + k.slice(1));
      });
    } else if (g === 'seotda') {
      if (x.show && !x.folded) keepBest(s, 'seotda', x.score, { name: x.hand, won: !!x.won, t: now });
      if (!x.won) return;
      if (x.show && x.score > 100 && x.score < 200) flag(s, 'stTtaeng');
      if (x.show && x.score === 110) flag(s, 'stJang');
      if (x.show && x.score > 200) flag(s, 'stGwang');
      if (x.show && x.score === 300) flag(s, 'st38');
      if (x.ttj) flag(s, 'stTtj');
      if (x.amhaeng) flag(s, 'stAm');
      if (x.score <= 1 && !x.ttj && !x.amhaeng) flag(s, 'stBluff');
    }
  }

  // 새로 얻은 업적을 적고 돌려준다
  function unlock(s, now, out) {
    A.forEach(function (a) {
      if (!s.got[a.id] && a.v(s) >= a.need) { s.got[a.id] = now; out.push({ kind: 'ach', name: a.name, title: a.title }); }
    });
  }

  function rankOf(s) {
    var n = Object.keys(s.got).length, i = RANKS.length - 1;
    while (i > 0 && n < RANKS[i][0]) i--;
    return { name: RANKS[i][1], count: n, total: A.length, next: RANKS[i + 1] ? { name: RANKS[i + 1][1], at: RANKS[i + 1][0] } : null };
  }
  function titlesOf(s) {
    var n = Object.keys(s.got).length;
    var list = RANKS.filter(function (r) { return n >= r[0]; }).map(function (r) { return r[1]; });
    A.forEach(function (a) { if (a.title && s.got[a.id] && list.indexOf(a.title) < 0) list.push(a.title); });
    return list;
  }
  function titleOf(s) { return s.title && titlesOf(s).indexOf(s.title) >= 0 ? s.title : rankOf(s).name; }

  var core = { fresh: fresh, applyRow: applyRow, applyFeat: applyFeat, unlock: unlock, pick: pick, dayState: dayState,
    rankOf: rankOf, titlesOf: titlesOf, titleOf: titleOf, isRival: isRival, dayOf: dayOf, A: A, D: D, RANKS: RANKS };
  if (typeof module !== 'undefined' && module.exports) { module.exports = core; return; }

  /* ═════ 브라우저 ═════ */
  var LS = root.localStorage, doc = root.document;
  function load() {
    var s = null;
    try { s = JSON.parse(LS.getItem(KEY)); } catch (e) {}
    if (!s || s.v !== 1) return fresh();
    var z = fresh(), k;
    for (k in z) if (s[k] === undefined) s[k] = z[k];
    return s;
  }
  function save(s) { try { LS.setItem(KEY, JSON.stringify(s)); } catch (e) {} }

  function commit(s, out) {
    unlock(s, Date.now(), out);
    save(s);
    if (out.length) toast(out);
    paint();
    try { root.dispatchEvent(new root.CustomEvent('bj:quest')); } catch (e) {}
  }

  // 치부책에서 아직 안 본 줄을 옛 것부터
  function sync() {
    var W = root.BJWallet;
    if (!W) return;
    var s = load(), log = W.history(), out = [], today = dayOf(Date.now());
    if (log.length && log[0].id < s.lastId) s.lastId = 0;      // 지갑 기록만 지워졌을 때
    var rows = [], i;
    for (i = 0; i < log.length && log[i].id > s.lastId; i++) rows.push(log[i]);
    var dayWas = s.day && s.day.day;
    dayState(s, today);
    for (i = rows.length - 1; i >= 0; i--) applyRow(s, rows[i], today, out);
    var info = W.info();
    if (info.peak > s.peak) s.peak = info.peak;
    if (!rows.length && dayWas === today) { var before = Object.keys(s.got).length; unlock(s, Date.now(), out); if (Object.keys(s.got).length === before) { paint(); return; } }
    commit(s, out);
  }
  function feat(e) {
    var s = load(), out = [];
    applyFeat(s, e.detail, Date.now(), out);
    commit(s, out);
  }

  /* ── 알림 ── 누르는 것을 가리지 않게 위쪽에 잠깐 */
  var shelf = null;
  function el(tag, cls, text) {
    var e = doc.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function toast(out) {
    if (!doc.body) return;
    if (!shelf) { shelf = el('div', 'nq-toasts'); shelf.setAttribute('role', 'status'); shelf.setAttribute('aria-live', 'polite'); doc.body.appendChild(shelf); }
    var list = out;
    if (out.length > 3) list = [{ kind: 'many', name: '업적 · 도전 ' + out.length + '개를 새로 이뤘습니다' }];
    list.forEach(function (o, i) {
      var box = el('div', 'nq-toast nq-' + o.kind);
      box.appendChild(el('i', 'nq-seal', o.kind === 'dare' ? '印' : '賞'));
      var t = el('div');
      t.appendChild(el('small', null, o.kind === 'dare' ? '오늘의 도전 — 도장 하나' : o.kind === 'many' ? '기록실' : '업적'));
      t.appendChild(el('b', null, o.name));
      if (o.title) t.appendChild(el('small', null, '칭호 「' + o.title + '」'));
      box.appendChild(t);
      box.addEventListener('click', function () { box.remove(); });
      shelf.appendChild(box);
      setTimeout(function () { box.remove(); }, 4800 + i * 900);
    });
  }

  /* ── 다른 쪽에 붙이는 것: 잔액 띠의 칭호 · 로비의 오늘의 도전 ── */
  function today() {
    var s = load(), d = dayState(s, dayOf(Date.now()));
    return d.ids.map(function (id) { var c = byId(id); return { id: id, text: c.text, need: c.need, n: Math.min(c.need, d.n[id] || 0), done: !!d.done[id] }; });
  }
  function paint() {
    if (!doc.body) return;
    var s = load(), strip = doc.querySelector('.nt-strip');
    if (strip) {
      var chip = strip.querySelector('.nq-chip');
      if (!chip) { chip = el('span', 'nq-chip'); strip.insertBefore(chip, strip.querySelector('.nt-links')); }
      chip.textContent = titleOf(s);
      chip.title = '내 칭호';
    }
    var lobby = doc.getElementById('nqLobby');
    if (lobby) {
      lobby.textContent = '';
      var list = today();
      lobby.appendChild(el('span', 'nq-chip', titleOf(s)));
      var a = el('a', 'nq-today'); a.href = 'nori_hall.html#today';
      a.appendChild(el('b', null, '오늘의 도전 ' + list.filter(function (x) { return x.done; }).length + '/' + list.length));
      var next = list.filter(function (x) { return !x.done; })[0];
      a.appendChild(el('span', null, next ? next.text : '오늘 것은 다 했습니다'));
      lobby.appendChild(a);
    }
  }

  root.BJQuest = {
    core: core, GAME_NAME: GAME_NAME,
    state: load, sync: sync, today: today,
    list: function () {
      var s = load();
      return A.map(function (a) { return { id: a.id, group: a.group, name: a.name, desc: a.desc, title: a.title, need: a.need, n: Math.min(a.need, Math.floor(a.v(s))), got: s.got[a.id] || 0 }; });
    },
    rank: function () { return rankOf(load()); },
    titles: function () { return titlesOf(load()); },
    title: function () { return titleOf(load()); },
    setTitle: function (name) { var s = load(); s.title = name; save(s); paint(); }
  };

  var me = doc.currentScript;
  if (me && !doc.querySelector('link[data-nq]')) {
    var css = el('link'); css.rel = 'stylesheet'; css.href = me.src.replace(/nori_quest\.js/, 'nori_quest.css'); css.setAttribute('data-nq', '');
    doc.head.appendChild(css);
  }
  root.addEventListener('bj:wallet', sync);
  root.addEventListener('bj:feat', feat);
  root.addEventListener('pageshow', sync);
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', sync); else sync();
})(typeof window !== 'undefined' ? window : globalThis);

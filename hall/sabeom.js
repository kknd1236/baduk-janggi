/* AI 사범 — 난이도만 다른 상대가 아니라 역할과 성격이 있는 대국 상대(2026-11-29, 수련장 세션)
   · 역할 셋: 친선(가볍게 한 판) · 사범(실력에 맞춰 가르치며) · 도전(목표를 걸고).
   · 대국실 주소에 ?sabeom=아이디 를 붙이면 그 사범의 판 설정을 미리 골라 두고, 판 위에 사범 소개를 띄운다.
   · 판이 끝나면(playroom.js · janggi_play.js 가 보내는 bj:gameover) 「오늘 배울 것」 한두 가지를 판 위에 띄우고
     공통 기록 bj.coach.v1 에 남긴다 — 수련장(sulyeon.html)이 이것으로 약점 · 다음 단계를 보여 준다.
   · 다른 화면을 건드리지 않게 이 파일은 판 설정 키(bj.play.settings · bj.janggi.settings)에 값만 미리 써 둔다. */
(function () {
  "use strict";
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  };
  const esc = t => String(t == null ? "" : t).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const ymd = d => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  const ROLE = { friend: "친선", teach: "사범", challenge: "도전" };

  // ── 사범 명부. play: 판 설정(대국실 설정 키에 그대로 씀) · place: 만나는 곳 · goal: 도전 목표
  const LIST = [
    { id: "b-yun", face: "yun", game: "baduk", role: "friend", mark: "茶", name: "다실의 윤 선생", place: "정원 · 다실",
      who: "차를 우리며 느긋하게 두는 동네 어른. 이기고 지는 것보다 한 판을 끝까지 두는 것을 좋아합니다.",
      play: { opp: "web", rank: "5k", size: 9, handicap: 0, color: "black" }, note: "9줄 호선 · 5급", bgm: "baduk-garden",
      hi: "차 한 잔 하면서 작은 판으로 가볍게 둬 봅시다.", win: "허허, 오늘은 제가 배웠습니다.", lose: "좋은 판이었어요. 차 한 잔 더 하고 또 둡시다." },
    { id: "b-han", face: "han", game: "baduk", role: "teach", mark: "韓", name: "한 사범", place: "기원",
      who: "기원 입구 자리를 지키는 꼼꼼한 사범. 급소와 연결을 먼저 봅니다. 5급~3급 상대.",
      play: { opp: "web", rank: "3k", size: 19, handicap: 4, color: "black" }, note: "19줄 4점 · 3급",
      hi: "4점 놓고 두지요. 끊기는 곳이 어딘지 늘 먼저 보세요.", win: "잘 두셨습니다. 다음엔 한 점 덜고 둡시다.", lose: "수고하셨습니다. 어디서 기울었는지 같이 짚어 보지요." },
    { id: "b-seo", face: "seo", game: "baduk", role: "teach", mark: "徐", name: "서 사범", place: "기원 안쪽 방",
      who: "말수가 적고 수읽기가 깊은 사범. 큰 곳과 형세를 봅니다. 2급~초단 상대.",
      play: { opp: "web", rank: "1d", size: 19, handicap: 2, color: "black" }, note: "19줄 2점 · 1단",
      hi: "두 점입니다. 급하게 싸우지 말고 큰 곳부터.", win: "형세를 잘 보셨어요. 이제 호선도 해 볼 만합니다.", lose: "싸움보다 큰 곳이 먼저였습니다. 복기로 확인해 보세요." },
    { id: "b-won", face: "won", game: "baduk", role: "challenge", mark: "院", name: "기원 원장", place: "비 오는 날의 기원",
      who: "기원을 연 지 삼십 년. 도전자는 늘 반갑게 맞지만 봐주지는 않습니다.",
      play: { opp: "web", rank: "2d", size: 19, handicap: 3, color: "black" }, note: "19줄 3점 · 2단",
      goal: "3점 접고 이기기 — 이기면 다음 도전은 2점", hi: "도전이라. 좋습니다, 봐 드리지 않겠습니다.",
      win: "제 판을 꺾었군요. 다음엔 두 점으로 오세요.", lose: "아직은 이릅니다. 사범들과 더 두고 오세요." },

    { id: "j-dong", face: "kkoma", game: "janggi", role: "friend", mark: "童", name: "마당의 동수", place: "야외 마당",
      who: "평상 위에서 아무하고나 한 판 두자고 조르는 동네 아이. 공짜 말은 잘 잡지만 함정에 잘 빠집니다.",
      play: { opp: "ai", level: 2, me: "cho" }, note: "2단계 · 내가 초", bgm: "janggi-yard",
      hi: "형, 한 판만! 나 요즘 차 잘 잡는다?", win: "에이, 한 판 더 해!", lose: "내가 이겼다! 형도 차를 잘 지켜야 해." },
    { id: "j-grandpa", face: "halbe", game: "janggi", role: "teach", mark: "翁", name: "사랑방 할아버지", place: "사랑방",
      who: "장군을 부를 때마다 왜 그 수인지 말해 주는 할아버지. 세 수 앞을 봅니다.",
      play: { opp: "ai", level: 3, me: "cho" }, note: "3단계 · 내가 초",
      hi: "자, 한 판 두자꾸나. 모르면 물어보렴.", win: "허허, 많이 늘었구나.", lose: "괜찮다. 어디서 말을 잃었는지 같이 보자꾸나." },
    { id: "j-park", face: "park", game: "janggi", role: "challenge", mark: "市", name: "장터 박 영감", place: "장터",
      who: "장날마다 장기판을 펴는 소문난 고수. 진심으로 깊이 읽습니다.",
      play: { opp: "ai", level: 5, me: "cho" }, note: "5단계(진심) · 내가 초", bgm: "janggi-yard",
      goal: "박 영감을 이기기 — 외통이면 더 좋고", hi: "젊은이, 장터 장기는 물리기 없네.",
      win: "허, 내가 졌네! 오늘 막걸리는 내가 사지.", lose: "다음 장날에 또 오게." }
  ];
  const byId = id => LIST.find(p => p.id === id) || null;
  // 사범 얼굴(sabeom_face.js 가 있으면 face 모양으로 그린 얼굴, 없으면 한자 한 글자 mark) — 12-02, 대국실 AI 사범과 같은 얼굴
  const markHtml = (p, sm) => { const F = window.SabeomFace; return F && p.face ? `<i class="sb-mark sb-face${sm ? " sm" : ""}" aria-hidden="true">${F.svg({ look: p.face })}</i>` : `<i class="sb-mark${sm ? " sm" : ""}" aria-hidden="true">${esc(p.mark)}</i>`; };

  // ── 공통 기록: 대국마다 { d, game, sabeom, won, tags, lessons } (최근 60판)
  const COACH = "bj.coach.v1";
  const coachLog = () => (store.get(COACH, {}) || {}).log || [];
  function addCoach(e) { const all = store.get(COACH, {}) || {}; all.log = [e].concat(all.log || []).slice(0, 60); store.set(COACH, all); }

  // ── 바둑: 판에서 바로 알 수 있는 것으로 배울 것 한두 가지(엔진 없이도)
  const BOOK = f => "book.html?f=" + encodeURIComponent(f);
  function badukLessons(d) {
    const o = d.over || {}, me = d.me, opp = 3 - me, won = o.winner === me, s = o.score || null, out = [];
    const lostStones = (d.caps ? d.caps[opp] : 0) + (s ? (me === 1 ? s.deadB : s.deadW) : 0);
    const gotStones = (d.caps ? d.caps[me] : 0) + (s ? (me === 1 ? s.deadW : s.deadB) : 0);
    const big = d.size >= 19 ? 10 : d.size >= 13 ? 6 : 4;
    const margin = s ? Math.abs(s.black - s.white) : 0;
    if (o.how === "time") out.push({ tag: "시간", text: "초읽기에 걸림 — 어려운 곳만 오래 생각하고, 뻔한 응수는 빨리.", link: "play.html", go: "초읽기 켜고 한 판" });
    if (!won && o.how === "resign" && d.moves < (d.size >= 19 ? 150 : 60)) {
      // 잡힌 돌이 있을 때만 「큰 돌이 잡혀」 — 몇 수 만에 그냥 던진 판에 그 말은 틀림(12-03 고침)
      if (lostStones >= Math.ceil(big / 2)) out.push({ tag: "사활", text: "큰 돌이 잡혀 일찍 끝남 — 내 돌이 두 눈을 낼 수 있는지 늘 먼저 보기.", link: "index.html#tsumego", go: "사활 문제 풀기" });
      else out.push({ tag: "끈기", text: "일찍 기권함 — 불리해 보여도 끝까지 두면 뒤집을 틈이 많아. 버거우면 접바둑으로.", link: "play.html", go: "접바둑으로 한 판" });
    }
    if (lostStones >= big) out.push({ tag: "연결", text: `내 돌 ${lostStones}개 잡힘 — 끊기는 곳은 먼저 잇고, 약한 돌이 둘이면 하나는 버리기.`, link: BOOK("baduk/04-fighting/README.md"), go: "전투 장 읽기" });
    if (!won && o.how === "score" && margin <= (d.size >= 19 ? 10 : 5)) out.push({ tag: "끝내기", text: `${margin}집 차이 — 끝내기로 뒤집을 수 있던 판. 선수 끝내기부터 두기.`, link: "index.html#yose", go: "끝내기 문제 풀기" });
    if (!won && o.how === "score" && margin > (d.size >= 19 ? 10 : 5) && lostStones < big) out.push({ tag: "포석", text: "잡힌 돌은 적은데 집이 모자람 — 귀 → 변 → 중앙 순서로 큰 곳 먼저.", link: BOOK("baduk/02-fuseki/README.md"), go: "포석 장 읽기" });
    if (won) {
      if (gotStones >= big) out.push({ tag: "강점:공격", text: `상대 돌 ${gotStones}개 잡음 — 공격 좋았어. 다음엔 공격하며 집도 짓기.`, link: BOOK("baduk/04-fighting/README.md"), go: "전투 장 더 보기" });
      out.push({ tag: "다음", text: d.handicap ? `이긴 판 — 다음엔 한 점 줄여(${Math.max(0, d.handicap - 1) || "호선"}${d.handicap - 1 > 0 ? "점" : ""}) 두기.` : "호선으로 이김 — 한 단계 센 상대에게 도전.", link: "sulyeon.html#g=baduk", go: "수련장에서 다음 상대" });
    }
    if (out.length < 2) out.push({ tag: "복기", text: out.length ? "「복기」를 누르면 AI 가 큰 손해 수 세 개를 짚어 줌." : "판이 고르게 흐름 — 「복기」로 승률이 크게 바뀐 수 하나만 찾기.", link: "", go: "" });
    return out.slice(0, 2);
  }

  // ── 장기: 잃은 말 · 장군 받은 수 · 끝난 까닭으로
  function janggiLessons(d) {
    const AI = window.JanggiAI, PTS = (AI && AI.PTS) || { R: 13, C: 7, H: 5, E: 3, A: 3, P: 2, K: 0 };
    const e = d.end || {}, me = d.me, won = e.winner === me, lostW = e.winner && !won, out = [];
    let lost = 0, got = 0, lostR = 0, checked = 0;
    (d.hist || []).forEach(x => {
      if (x.cap) { if (x.cap.side === me) { lost += PTS[x.cap.t] || 0; if (x.cap.t === "R") lostR++; } else got += PTS[x.cap.t] || 0; }
      if (x.check && x.side && x.side !== me) checked++;
    });
    const why = String(e.why || "");
    if (lostW && /외통|궁을 잡음/.test(why)) out.push({ tag: "궁 지키기", text: "외통으로 짐 — 장군을 받으면 피하기 · 막기 · 잡기를 다 따지고, 사 · 상으로 궁 앞을 미리 막기.", link: "janggi.html#bakbo", go: "박보로 외통 익히기" });
    if (lostR) out.push({ tag: "말 지키기", text: `차를 ${lostR}번 잃음 — 차는 13점, 움직이기 전에 「이 자리를 누가 노리나」 한 번 보기.`, link: BOOK("janggi/04-tactics/README.md"), go: "전술 장 읽기" });
    else if (lost >= got + 5) out.push({ tag: "말 바꾸기", text: `잃은 말 ${lost}점 · 잡은 말 ${got}점 — 말 바꾸기는 점수가 같거나 이득일 때만.`, link: BOOK("janggi/04-tactics/README.md"), go: "전술 장 읽기" });
    if (checked >= 6 && !won) out.push({ tag: "궁 지키기", text: `장군을 ${checked}번 받음 — 궁성 빈 자리를 줄이고 포가 넘어올 길을 막기.`, link: BOOK("janggi/02-rules/README.md"), go: "규칙 장 다시 보기" });
    if (/점수/.test(why)) out.push({ tag: "끝내기", text: "점수로 승부가 갈림 — 말이 적을 땐 졸 하나 · 사 하나도 소중.", link: BOOK("janggi/06-endgame/README.md"), go: "끝내기 장 읽기" });
    if (won) {
      if (/외통|궁을 잡음/.test(why)) out.push({ tag: "강점:외통", text: "외통으로 이김! 장군 모는 감각 좋아 — 박보 한 단계 위 문제로 다듬기.", link: "janggi.html#bakbo", go: "박보 풀기" });
      out.push({ tag: "다음", text: "이긴 판 — 다음엔 한 단계 센 상대와, 또는 한(나중에 두는 편)으로.", link: "sulyeon.html#g=janggi", go: "수련장에서 다음 상대" });
    }
    if (!out.length) out.push({ tag: "복기", text: "「엔진 해설」로 승부처 한 곳만 다시 두기.", link: "", go: "" });
    return out.slice(0, 2);
  }

  // ── 대국실에서: 주소의 사범을 고르고, 판 위에 소개 · 끝난 뒤 배울 것
  const qs = new URLSearchParams(location.search);
  const page = (location.pathname.split("/").pop() || "");
  const GAME = /janggi_play/.test(page) ? "janggi" : /^play\.html$/.test(page) ? "baduk" : "";
  const CUR = "bj.sabeom.cur";
  let cur = null;
  if (GAME) {
    const want = byId(qs.get("sabeom") || "");
    if (want && want.game === GAME) {
      const key = GAME === "baduk" ? "bj.play.settings" : "bj.janggi.settings";
      store.set(key, Object.assign({}, store.get(key, {}) || {}, want.play));
      const all = store.get(CUR, {}) || {}; all[GAME] = want.id; store.set(CUR, all);
      cur = want;
    } else cur = byId((store.get(CUR, {}) || {})[GAME] || "");
    if (cur && cur.game !== GAME) cur = null;
    // 음악 · 공간 소리(bgm.js · ambient.js): 야외 친선 · 장터 사범이면 정원 · 마당 음악과 바람 · 새소리, 아니면 대국실(명상)
    if (cur && cur.bgm) document.documentElement.dataset.bgm = cur.bgm;
  }
  // 지금 판 설정이 그 사범의 것인가(사용자가 설정을 바꾸면 사범 대국이 아님)
  function matches(p, d) {
    if (!p || !d.vsAI) return false;
    if (p.game === "baduk") return d.rank === p.play.rank && d.size === p.play.size && (d.handicap || 0) === (p.play.handicap || 0);
    return d.level === p.play.level;
  }

  function el(tag, cls, html) { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function mountBanner() {
    const play = document.getElementById("play"); if (!play || !GAME) return;
    const box = el("aside", "sb-banner " + GAME); box.id = "sbBanner";
    play.parentNode.insertBefore(box, play);
    const card = el("div", "sb-lesson " + GAME); card.id = "sbLesson"; card.hidden = true;
    play.parentNode.insertBefore(card, play);
    renderBanner();
  }
  function renderBanner() {
    const box = document.getElementById("sbBanner"); if (!box) return;
    if (!cur) { box.innerHTML = `<span class="sub">상대를 성격으로 고르려면 <a href="sulyeon.html#g=${GAME}">수련장의 사범 명부</a>에서.</span>`; box.classList.add("min"); return; }
    box.classList.remove("min");
    box.innerHTML = `${markHtml(cur)}
      <div class="sb-txt"><b>${esc(cur.name)}</b> <span class="sb-role ${cur.role}">${ROLE[cur.role]}</span> <small>${esc(cur.place)} · ${esc(cur.note)}</small>
      <p>「${esc(cur.hi)}」${cur.goal ? ` <span class="sb-goal">목표: ${esc(cur.goal)}</span>` : ""}</p></div>
      <div class="sb-act"><a class="btn" href="sulyeon.html#g=${GAME}">상대 바꾸기</a><button class="btn" type="button" data-sb-off>사범 없이</button></div>`;
    box.querySelector("[data-sb-off]").addEventListener("click", () => { const all = store.get(CUR, {}) || {}; delete all[GAME]; store.set(CUR, all); cur = null; renderBanner(); });
  }
  // 방금 끝난 판을 복기하면 가장 큰 손해 수를 「오늘 배울 것」과 기록에 더한다(판마다 한 번)
  let fresh = null; // 방금 끝난 판: { logged }
  function addReview(d) {
    const card = document.getElementById("sbLesson"), ol = card && card.querySelector("ol");
    if (!fresh || !ol) return;
    const part = d.game === "janggi" ? (d.n <= 20 ? "포진" : d.n > 80 ? "끝내기" : "중반")
      : d.n <= d.size * 2 ? "포석" : d.n > d.size * 8 ? "끝내기" : "중반";
    const text = `${d.n}수(${d.at})에서 승률 ${d.pct}% 떨어짐${d.best ? ` — ${d.best} 이(가) 나았음` : ""}. 그 장면 다시 두기.`;
    ol.insertAdjacentHTML("beforeend", `<li><span class="sb-tag">${part} 실수</span> ${esc(text)}</li>`);
    if (fresh.logged) {
      const all = store.get(COACH, {}) || {}, e = (all.log || [])[0];
      if (e) { e.tags = (e.tags || []).concat(part + " 실수"); e.lessons = (e.lessons || []).concat(text); store.set(COACH, all); }
    }
    card.hidden = false; fresh = null;
  }
  // AI 대 AI 관전(12-05): 「내 돌 · 상대 돌」 대신 흑 · 백 비교 요약(관전에서 「나」는 없음)
  function avaSummary(d) {
    const o = d.over || {}, s = o.score || null, nm = c => (d.names && d.names[c]) || (c === 1 ? "흑" : "백");
    // 따낸 돌은 선수 카드와 같은 수(두는 동안 따낸 것), 계가 때 사석은 따로 「+ 사석 n」(12-06 QA P2-2 — 합쳐 적어 카드 6 · 요약 10 으로 달라 보이던 것)
    const side = c => { const cap = d.caps ? d.caps[c] : 0, capL = d.caps ? d.caps[3 - c] : 0, dead = s ? (c === 1 ? s.deadW : s.deadB) : 0, deadL = s ? (c === 1 ? s.deadB : s.deadW) : 0;
      return { tag: (c === 1 ? "흑 · " : "백 · ") + nm(c), text: `${o.winner === c ? "이김" : o.winner ? "짐" : "비김"} · 따낸 돌 ${cap}${dead ? ` + 사석 ${dead}` : ""} · 잡힌 돌 ${capL}${deadL ? ` + 사석 ${deadL}` : ""}${s ? ` · 집 ${c === 1 ? s.terrB : s.terrW}` : ""}` }; };
    return [side(1), side(2), { tag: "결과", text: `${o.text || ""} · ${d.moves || 0}수${o.how === "resign" ? " (불계)" : ""} — [복기 시작]으로 흑 · 백 실수 비교` }];
  }
  function showLessons(d) {
    const p = matches(cur, d) ? cur : null, ava = d.game === "baduk" && d.opp === "aivai";
    const L = ava ? avaSummary(d) : d.game === "baduk" ? badukLessons(d) : janggiLessons(d);
    const won = d.game === "baduk" ? d.over && d.over.winner === d.me : d.end && d.end.winner === d.me;
    const draw = d.game === "janggi" && d.end && !d.end.winner;
    if (d.vsAI) addCoach({ d: ymd(new Date()), game: d.game, sabeom: p ? p.id : "", role: p ? p.role : "", won: !!won, draw: !!draw, tags: L.map(x => x.tag), lessons: L.map(x => x.text) });
    fresh = { logged: !!d.vsAI };
    const card = document.getElementById("sbLesson"); if (!card) return;
    // 대국실에 자리(data-sb-slot)가 있으면 옆 칸의 끝 카드 아래로 옮김 — 판 위(고정 머리띠 아래)에 끼면 본문을 밀고 잘렸음(12-05 관전 1단계)
    const slot = document.querySelector("[data-sb-slot]"), inSlot = !!(slot && (slot.contains(card) || slot.appendChild(card)));
    const say = p ? `<p class="sb-say">${markHtml(p, true)} ${esc(p.name)}: 「${esc(won ? p.win : p.lose)}」` +
      (p.role === "challenge" ? ` <b class="${won ? "ok" : "no"}">도전 ${won ? "성공" : "실패"}</b>` : "") + "</p>" : "";
    card.innerHTML = `<div class="sb-head"><b>${ava ? "관전 요약" : "오늘 배울 것"}</b><button class="win-x" type="button" aria-label="닫기" data-sb-x>✕</button></div>${say}
      <ol>${L.map(x => `<li><span class="sb-tag">${esc(x.tag.replace("강점:", "잘한 점 · "))}</span> ${esc(x.text)}${x.link ? ` <a href="${esc(x.link)}">${esc(x.go)} →</a>` : ""}</li>`).join("")}</ol>
      ${ava ? "" : `<p class="sub">이 기록은 <a href="sulyeon.html#g=${d.game}">수련장</a>의 「약점 · 다음 단계」에 모임</p>`}`;
    card.hidden = false;
    card.querySelector("[data-sb-x]").addEventListener("click", () => { card.hidden = true; });
    if (!inSlot) try { card.scrollIntoView({ block: "nearest", behavior: "smooth" }); } catch (e) {} // 옆 칸 안이면 페이지(넘침 숨김)를 끌어올리지 않음
  }
  if (GAME) {
    window.addEventListener("bj:gameover", e => { try { if (e.detail && e.detail.game === GAME) showLessons(e.detail); } catch (x) { console.warn("sabeom", x); } });
    window.addEventListener("bj:review", e => { try { if (e.detail && e.detail.game === GAME) addReview(e.detail); } catch (x) { console.warn("sabeom", x); } });
    window.addEventListener("bj:gamestart", () => { fresh = null; const c = document.getElementById("sbLesson"); if (c) c.hidden = true; });
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mountBanner); else mountBanner();
  }

  // 대국실 선수 칸: 지금 판이 고른 사범의 판이면 그 사범(얼굴 · 이름을 선수 칸에 씀), 아니면 null
  const pick = d => (matches(cur, d) ? cur : null);
  // AI 사범 얼굴(sabeom_face.js 의 캐릭터)을 이 사범으로 바꿔 씀
  const dress = (ch, p) => (ch && p && p.face ? Object.assign(ch, { look: p.face, name: p.name, title: ROLE[p.role] + " · " + p.place, who: p.who }) : ch);
  window.Sabeom = { LIST, ROLE, byId, markHtml, pick, dress, coachLog, badukLessons, janggiLessons };
})();

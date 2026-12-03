/* 수련장 — 입문부터 실전까지 이어지는 수련 과정(2026-11-29, 수련장 세션)
   · 바둑 · 장기 과정은 따로: 규칙과 예절 → 기본 형태와 전술 → 문제 풀이 → 실전 대국 → 복기와 다음 목표.
   · 「오늘의 학습 · 약점 · 다음 단계」는 두 놀이가 같은 틀 — 이미 있는 기록(사활 · 끝내기 · 박보 · 맛보기 · 대국)과
     AI 사범의 대국 뒤 기록(bj.coach.v1, sabeom.js)을 읽기만 한다. 이 쪽이 쓰는 것은 「읽었어요」 표시 bj.sulyeon.v1 하나.
   · 사범 명부는 sabeom.js 의 LIST — 누르면 대국실이 그 사범의 판 설정으로 열린다. */
(function () {
  "use strict";
  const get = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } };
  const set = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  const esc = t => String(t == null ? "" : t).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const ymd = d => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  const TODAY = ymd(new Date());
  const BOOK = f => "book.html?f=" + encodeURIComponent(f);
  const SB = window.Sabeom;

  // ── 기록 읽기
  const setOf = k => new Set(get(k, []) || []);
  const TS = window.TSUMEGO || [], YO = window.YOSE || [], BK = (window.BAKBO || []).map(p => Object.assign({}, p, { level: ({ 1: "입문", 2: "초급", 3: "중급", 4: "유단" })[p.moves] || p.level }));
  const tsSolved = setOf("bj.tsumego.solved.v1"), yoSolved = setOf("bj.yose.solved.v1"), bkSolved = setOf("bj.bakbo.v1"), taste = setOf("bj.janggi.taste.v1");
  const tsLog = (get("bj.tsumego.log.v1", null) || {}).p || {}, yoLog = (get("bj.yose.log.v1", null) || {}).p || {}, bkLog = (get("bj.bakbo.log.v1", null) || {}).p || {};
  const solvedIn = (all, s, lv, noKo) => all.filter(p => p.level === lv && (!noKo || !p.ko) && s.has(p.id)).length;
  const coach = SB ? SB.coachLog() : [];
  const games = g => coach.filter(c => c.game === g);
  const roleGames = (g, r) => games(g).filter(c => c.role === r);
  const aiGames = g => g === "baduk" ? (get("bj.play.log", []) || []).length : (get("bj.janggi.log", []) || []).length;
  const reviewed = () => (get("bj.play.games", []) || []).some(r => r && r.review);
  let marks = get("bj.sulyeon.v1", {}) || {}; if (!marks.read) marks.read = {};

  // ── 과정. 항목: { id, t, href, read: true(손으로 표시) | have/need(기록으로 셈) }
  const ETI_B = ["돌은 검지와 중지 사이에 끼워 판에 가볍게 놓습니다.", "시작할 때 「잘 부탁합니다」, 졌다고 느끼면 「졌습니다」 하고 돌을 던집니다(기권).",
    "놓은 돌은 무르지 않습니다(연습 판에서만 무르기).", "상대가 생각하는 동안 재촉하지 않고, 대국 뒤에는 같이 복기합니다."];
  const ETI_J = ["둘 때마다 말을 판에서 떼지 않고 밀어 옮기면 소리가 덜 납니다.", "장군을 부르면 상대가 받을 시간을 줍니다. 「장군」 「멍군」은 또렷하게.",
    "훈수는 대국이 끝난 뒤에 — 옆에서 보는 사람도 예절이 있습니다.", "「장터 장기는 물리기 없다」 — 손을 떼면 그 수로 정합니다."];
  const PATH = {
    baduk: [
      { k: "규칙과 예절", why: "돌을 따내는 법, 집, 패 — 그리고 판 앞의 예의.", items: [
        { id: "b.rule", t: "교재 01 — 바둑의 기초(규칙 · 단수 · 집 · 패)", href: BOOK("baduk/01-basics/README.md"), read: true },
        { id: "b.etiq", t: "대국 예절 네 가지(아래 펼치기)", read: true, eti: ETI_B },
        { id: "b.ts0", t: "사활 입문 5문제", href: "index.html#tsumego", have: () => solvedIn(TS, tsSolved, "입문", true), need: 5 }] },
      { k: "기본 형태와 전술", why: "포석의 순서, 정석의 뜻, 끊고 잇는 싸움.", items: [
        { id: "b.fuseki", t: "교재 02 — 포석", href: BOOK("baduk/02-fuseki/README.md"), read: true },
        { id: "b.joseki", t: "교재 03 — 정석 열 가지", href: BOOK("baduk/03-joseki/README.md"), read: true },
        { id: "b.fight", t: "교재 04 — 전투(연결 · 끊음 · 공격)", href: BOOK("baduk/04-fighting/README.md"), read: true },
        { id: "b.lec", t: "강의 한 편 — 바둑 강의 선반", href: "videos.html#lec_basic", read: true }] },
      { k: "문제 풀이", why: "급소는 문제로 몸에 익힘 — 틀린 문제는 오답 서랍이 다시 꺼내 줌.", items: [
        { id: "b.ld", t: "교재 05 — 사활", href: BOOK("baduk/05-life-death/README.md"), read: true },
        { id: "b.ts1", t: "사활 초급 10문제", href: "index.html#tsumego", have: () => solvedIn(TS, tsSolved, "초급", true), need: 10 },
        { id: "b.ts2", t: "사활 중급 10문제", href: "index.html#tsumego", have: () => solvedIn(TS, tsSolved, "중급", true), need: 10 },
        { id: "b.yo", t: "끝내기 초급 5문제", href: "index.html#yose", have: () => solvedIn(YO, yoSolved, "초급"), need: 5 }] },
      { k: "실전 대국", why: "정원에서 가볍게, 기원에서 사범과, 그리고 목표를 건 도전.", items: [
        { id: "b.g1", t: "친선 대국 1판 — 다실의 윤 선생", href: "play.html?sabeom=b-yun", have: () => roleGames("baduk", "friend").length, need: 1 },
        { id: "b.g2", t: "사범 대국 3판 — 한 사범 · 서 사범", href: "play.html?sabeom=b-han", have: () => roleGames("baduk", "teach").length, need: 3 },
        { id: "b.g3", t: "도전 대국 1승 — 기원 원장", href: "play.html?sabeom=b-won", have: () => roleGames("baduk", "challenge").filter(c => c.won).length, need: 1 }] },
      { k: "복기와 다음 목표", why: "진 판에서 한 수만 찾아도 충분 — 그다음 목표 정하기.", items: [
        { id: "b.rev", t: "대국 뒤 「복기」 한 번(AI 가 큰 손해 수를 짚음)", href: "play.html", have: () => (reviewed() ? 1 : 0), need: 1 },
        { id: "b.follow", t: "교재 07 — 명국 따라 두기 · 기보 서고", href: BOOK("baduk/07-follow-games/README.md"), read: true },
        { id: "b.plan", t: "교재 08 — 5급에서 초단으로, 다음 계획", href: BOOK("baduk/08-plan/README.md"), read: true }] }
    ],
    janggi: [
      { k: "규칙과 예절", why: "말 일곱 가지가 어떻게 움직이는지, 장군과 멍군, 그리고 판 앞의 예의.", items: [
        { id: "j.pieces", t: "교재 01 — 말과 판", href: BOOK("janggi/01-pieces/README.md"), read: true },
        { id: "j.taste", t: "말 맛보기 8판(말 하나로 별 모으기)", href: "janggi.html#taste", have: () => taste.size, need: 8 },
        { id: "j.rules", t: "교재 02 — 규칙(궁성 · 장군 멍군 · 외통 · 빅장)", href: BOOK("janggi/02-rules/README.md"), read: true },
        { id: "j.etiq", t: "장기 예절 네 가지(아래 펼치기)", read: true, eti: ETI_J }] },
      { k: "기본 형태와 전술", why: "상차림을 고르는 까닭, 말을 지키고 바꾸는 셈.", items: [
        { id: "j.open", t: "교재 03 — 상차림과 첫 수", href: BOOK("janggi/03-opening/README.md"), read: true },
        { id: "j.tac", t: "교재 04 — 전술(양수겸장 · 포 다리 · 말 지키기)", href: BOOK("janggi/04-tactics/README.md"), read: true },
        { id: "j.lec", t: "강의 한 편 — 장기 영상 선반", href: "videos.html#janggi", read: true }] },
      { k: "문제 풀이", why: "박보(옛 외통 문제)로 궁 모는 길 익히기.", items: [
        { id: "j.bk-book", t: "교재 05 — 박보", href: BOOK("janggi/05-bakbo/README.md"), read: true },
        { id: "j.bk1", t: "박보 입문(1수 외통) 5문제", href: "janggi.html#bakbo", have: () => solvedIn(BK, bkSolved, "입문"), need: 5 },
        { id: "j.bk2", t: "박보 초급(2수) 5문제", href: "janggi.html#bakbo", have: () => solvedIn(BK, bkSolved, "초급"), need: 5 },
        { id: "j.bk3", t: "박보 중급(3수) 5문제", href: "janggi.html#bakbo", have: () => solvedIn(BK, bkSolved, "중급"), need: 5 }] },
      { k: "실전 대국", why: "마당에서 동네 아이와, 사랑방에서 할아버지와, 장터에서 고수와.", items: [
        { id: "j.g1", t: "친선 대국 1판 — 마당의 동수", href: "janggi_play.html?sabeom=j-dong", have: () => roleGames("janggi", "friend").length, need: 1 },
        { id: "j.g2", t: "사범 대국 3판 — 사랑방 할아버지", href: "janggi_play.html?sabeom=j-grandpa", have: () => roleGames("janggi", "teach").length, need: 3 },
        { id: "j.g3", t: "도전 대국 1승 — 장터 박 영감", href: "janggi_play.html?sabeom=j-park", have: () => roleGames("janggi", "challenge").filter(c => c.won).length, need: 1 }] },
      { k: "복기와 다음 목표", why: "승부처 한 곳을 다시 두고, 다음 목표 정하기.", items: [
        { id: "j.rev", t: "대국 뒤 「엔진 해설」로 승부처 보기", href: "janggi_play.html", read: true },
        { id: "j.end", t: "교재 06 — 끝내기(점수 · 빅장)", href: BOOK("janggi/06-endgame/README.md"), read: true },
        { id: "j.plan", t: "교재 08 — 다음 계획", href: BOOK("janggi/08-plan/README.md"), read: true }] }
    ]
  };
  const itemDone = it => it.read ? !!marks.read[it.id] : it.have() >= it.need;
  const stepDone = st => st.items.every(itemDone);
  const curStep = g => { const i = PATH[g].findIndex(st => !stepDone(st)); return i < 0 ? PATH[g].length : i; };

  // ── 약점: 첫 시도 정답률이 가장 낮은 급(5문제 넘게 푼 것) + 최근 대국에서 자주 나온 배울 것
  function weakProblems(g) {
    const rows = [];
    const scan = (name, all, log, link, lvs) => lvs.forEach(lv => {
      const tried = all.filter(p => p.level === lv && log[p.id] && log[p.id].first != null);
      if (tried.length >= 5) rows.push({ name: `${name} ${lv}`, pct: Math.round(tried.filter(p => log[p.id].first === 1).length / tried.length * 100), n: tried.length, link });
    });
    if (g === "baduk") { scan("사활", TS, tsLog, "index.html#tsumego", ["입문", "초급", "중급", "유단"]); scan("끝내기", YO, yoLog, "index.html#yose", ["입문", "초급", "중급", "유단"]); }
    else scan("박보", BK, bkLog, "janggi.html#bakbo", ["입문", "초급", "중급", "유단"]);
    rows.sort((a, b) => a.pct - b.pct);
    return rows;
  }
  const dueCount = g => {
    const due = log => Object.values(log).filter(r => r && r.due && r.due <= TODAY).length;
    return g === "baduk" ? { n: due(tsLog) + due(yoLog), link: "index.html#tsumego" } : { n: due(bkLog), link: "janggi.html#bakbo" };
  };
  const REMEDY = {
    "사활": ["사활 문제", "index.html#tsumego"], "연결": ["교재 04 전투", BOOK("baduk/04-fighting/README.md")], "끝내기": null,
    "포석": ["교재 02 포석", BOOK("baduk/02-fuseki/README.md")], "시간": ["초읽기 켜고 한 판", "play.html"], "끈기": ["접바둑으로 한 판", "play.html"],
    "궁 지키기": ["박보", "janggi.html#bakbo"], "말 지키기": ["교재 04 전술", BOOK("janggi/04-tactics/README.md")], "말 바꾸기": ["교재 04 전술", BOOK("janggi/04-tactics/README.md")]
  };
  function weakTags(g) {
    const c = {};
    games(g).slice(0, 10).forEach(e => (e.tags || []).forEach(t => { if (!/^(강점|다음|복기)/.test(t)) c[t] = (c[t] || 0) + 1; }));
    return Object.entries(c).sort((a, b) => b[1] - a[1]);
  }
  function strengths(g) {
    const c = {};
    games(g).slice(0, 10).forEach(e => (e.tags || []).forEach(t => { if (/^강점:/.test(t)) { const k = t.slice(3); c[k] = (c[k] || 0) + 1; } }));
    return Object.keys(c);
  }

  // ── 다음 상대: 그 놀이의 사범을 차례대로, 지난 사범 대국을 이겼으면 한 칸 위
  function nextOpponent(g) {
    const list = SB ? SB.LIST.filter(p => p.game === g) : [];
    const last = games(g).find(e => e.sabeom);
    if (!last) return list[0];
    const i = list.findIndex(p => p.id === last.sabeom);
    if (last.won) return list[Math.min(list.length - 1, i + 1)];
    return last.role === "challenge" ? list[Math.max(0, i - 1)] : list[Math.max(0, i)];   // 도전에 졌으면 사범과 더 두고 다시
  }

  // ── 그리기
  let G = /g=janggi/.test(location.hash) ? "janggi" : "baduk";
  const $ = id => document.getElementById(id);
  function render() {
    document.body.classList.toggle("g-baduk", G === "baduk");
    document.body.classList.toggle("g-janggi", G === "janggi");
    document.querySelectorAll(".sl-tabs button").forEach(b => b.setAttribute("aria-selected", b.dataset.g === G));
    $("slLead").textContent = G === "baduk" ? "고요한 기원 — 급소를 매일 조금씩, 사범과 한 판, 그리고 복기." : "활기찬 사랑방 — 말 하나부터, 박보로 외통을, 마당과 장터에서 한 판.";
    renderToday(); renderPath(); renderMasters(); renderPlaces();
  }
  function renderToday() {
    const path = PATH[G], si = curStep(G), st = path[si];
    const todo = st ? st.items.filter(it => !itemDone(it)).slice(0, 2) : [];
    const due = dueCount(G), opp = nextOpponent(G);
    const today = [];
    todo.forEach(it => today.push(`<li>${it.href ? `<a href="${esc(it.href)}">${esc(it.t)}</a>` : esc(it.t)}${it.read ? "" : ` <span class="prog">${Math.min(it.have(), it.need)}/${it.need}</span>`}</li>`));
    if (due.n) today.push(`<li><a href="${due.link}">오답 서랍 ${due.n}문제</a> — 오늘 다시 볼 차례</li>`);
    if (opp && (!st || si >= 3)) today.push(`<li><a href="${G === "baduk" ? "play.html" : "janggi_play.html"}?sabeom=${opp.id}">${esc(opp.name)}와 한 판</a> <span class="prog">${SB.ROLE[opp.role]}</span></li>`);
    if (!today.length) today.push("<li>과정 다 마침 — 도전 대국으로 기력 확인</li>");

    const wp = weakProblems(G).filter(r => r.pct < 70), wt = weakTags(G), weak = [];
    if (wp[0]) weak.push(`<li><a href="${wp[0].link}">${esc(wp[0].name)}</a> — 첫 시도 정답 ${wp[0].pct}% (${wp[0].n}문제)</li>`);
    wt.slice(0, 2).forEach(([t, n]) => {
      const r = REMEDY[t] || (t === "끝내기" ? (G === "baduk" ? ["끝내기 문제", "index.html#yose"] : ["교재 06 끝내기", BOOK("janggi/06-endgame/README.md")]) : null);
      weak.push(`<li>대국에서 「${esc(t)}」 ${n}번${r ? ` — <a href="${esc(r[1])}">${esc(r[0])}</a>` : ""}</li>`);
    });
    if (!weak.length) weak.push(`<li>기록이 아직 적음 — 문제 다섯 개 · 사범 대국 한 판이면 보이기 시작</li>`);
    const good = strengths(G);

    const nxt = [];
    if (st) {
      nxt.push(`<li><b>${si + 1}단계 · ${esc(st.k)}</b> — ${st.items.filter(itemDone).length}/${st.items.length} 마침</li>`);
      const after = path[si + 1];
      if (after) nxt.push(`<li>마치면 <b>${si + 2}단계 · ${esc(after.k)}</b>로</li>`);
    } else nxt.push("<li>다섯 단계 다 마침</li>");
    if (opp) nxt.push(`<li>다음 상대: <a href="${G === "baduk" ? "play.html" : "janggi_play.html"}?sabeom=${opp.id}">${esc(opp.name)}</a> <span class="prog">${esc(opp.note)}</span></li>`);

    $("slToday").innerHTML =
      `<div class="sl-card"><h4>오늘의 학습</h4><ul>${today.join("")}</ul></div>` +
      `<div class="sl-card"><h4>약점</h4><ul>${weak.join("")}</ul>${good.length ? `<p class="sub">잘하는 것: ${good.map(esc).join(" · ")}</p>` : ""}</div>` +
      `<div class="sl-card"><h4>다음 단계</h4><ul>${nxt.join("")}</ul><p class="sub">AI 대국 ${aiGames(G)}판 · 사범 대국 ${games(G).filter(e => e.sabeom).length}판 기록</p></div>`;
  }
  function renderPath() {
    const si = curStep(G);
    $("slPath").innerHTML = PATH[G].map((st, i) => {
      const n = st.items.filter(itemDone).length;
      return `<li class="sl-step${stepDone(st) ? " done" : ""}${i === si ? " now" : ""}"><h4>${esc(st.k)}<span class="pct">${n}/${st.items.length}</span></h4><p class="why">${esc(st.why)}</p>
        <ul class="sl-items">${st.items.map(it => {
          const on = itemDone(it);
          const ck = it.read ? `<button type="button" class="ck${on ? " on" : ""}" data-read="${it.id}" aria-pressed="${on}" aria-label="${esc(it.t)} — ${on ? "표시 지우기" : "마쳤다고 표시"}">${on ? "✓" : ""}</button>`
            : `<span class="ck${on ? " on" : ""}" aria-hidden="true">${on ? "✓" : ""}</span>`;
          const label = it.href ? `<a href="${esc(it.href)}">${esc(it.t)}</a>` : esc(it.t);
          return `<li>${ck}<span>${label}${it.read ? "" : ` <span class="prog">${Math.min(it.have(), it.need)}/${it.need}</span>`}</span></li>`;
        }).join("")}</ul>
        ${st.items.filter(it => it.eti).map(it => `<details><summary>${G === "baduk" ? "대국 예절" : "장기 예절"}</summary><ul>${it.eti.map(x => `<li>${esc(x)}</li>`).join("")}</ul></details>`).join("")}</li>`;
    }).join("");
    $("slPath").querySelectorAll("[data-read]").forEach(b => b.addEventListener("click", () => {
      const id = b.dataset.read; if (marks.read[id]) delete marks.read[id]; else marks.read[id] = TODAY;
      set("bj.sulyeon.v1", marks); render();
    }));
  }
  function renderMasters() {
    const list = SB ? SB.LIST.filter(p => p.game === G) : [];
    $("slMasters").innerHTML = list.map(p => {
      const rec = games(G).filter(e => e.sabeom === p.id), w = rec.filter(e => e.won).length;
      return `<a class="sl-m" href="${G === "baduk" ? "play.html" : "janggi_play.html"}?sabeom=${p.id}">
        <span class="hd">${SB.markHtml ? SB.markHtml(p) : `<i class="sb-mark" aria-hidden="true">${esc(p.mark)}</i>`}<span><b>${esc(p.name)}</b><br><span class="sb-role ${p.role}">${SB.ROLE[p.role]}</span> <span class="meta">${esc(p.place)}</span></span></span>
        <p>${esc(p.who)}</p><span class="meta">${esc(p.note)}${p.goal ? " · 목표: " + esc(p.goal) : ""}</span>
        <span class="rec">${rec.length ? `${rec.length}판 ${w}승` : "아직 두지 않음"}</span></a>`;
    }).join("");
  }
  function renderPlaces() {
    const B = G === "baduk";
    const P = [
      { b: B ? "기원" : "사랑방", h: B ? "棋院" : "舍廊", p: "실전 대국과 복기 — 사범 대국 · 도전 대국, 대국 뒤 복기", href: B ? "baduk.html" : "janggi.html" },
      { b: "서재", h: "書齋", p: "책과 강의 — 교재 00~08 · 강의 영상", href: B ? BOOK("baduk/README.md") : BOOK("janggi/README.md") },
      { b: B ? "정원 · 다실" : "야외 마당", h: B ? "庭園" : "마당", p: "가벼운 친선 대국 — " + (B ? "9줄 작은 판으로 윤 선생과" : "평상 위에서 동수와"), href: B ? "play.html?sabeom=b-yun" : "janggi_play.html?sabeom=j-dong" },
      { b: "분석실", h: "分析", p: "AI 분석 — 지금은 대국실의 「복기」 · 「엔진 해설」 · 형세판단으로", href: B ? "play.html" : "janggi_play.html", later: true }
    ];
    $("slPlaces").innerHTML = P.map(x => `<a class="sl-p${x.later ? " later" : ""}" href="${esc(x.href)}"><b>${esc(x.b)}</b><span class="han">${esc(x.h)}</span><p>${esc(x.p)}</p></a>`).join("");
  }

  document.querySelectorAll(".sl-tabs button").forEach(b => b.addEventListener("click", () => {
    G = b.dataset.g; try { history.replaceState(null, "", "#g=" + G); } catch (e) {} render();
  }));
  window.addEventListener("hashchange", () => { const g = /g=janggi/.test(location.hash) ? "janggi" : "baduk"; if (g !== G) { G = g; render(); } });
  render();
})();

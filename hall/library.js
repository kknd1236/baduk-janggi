/* 기보 서고 — 명국을 판 위에서 한 수씩 넘겨 본다.
   SGF 읽기와 규칙은 대국실과 같은 goban.js(Goban.parseSGF · Game)를 쓴다. 원본 기보는 library_data.js.
   Library.mount(상자) */
(function () {
  "use strict";
  const NS = "http://www.w3.org/2000/svg";
  const el = (n, a, p) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); if (p) p.appendChild(e); return e; };
  const h = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const SRC = "https://homepages.cwi.nl/~aeb/go/games/games/";
  const CH7 = "../baduk/07-follow-games/";

  // 판마다: 이름 · 해설(직접 쓴 짧은 글) · 수마다 붙인 말 · 출처
  const GAMES = [
    { id: "shusaku1846", year: "1846", title: "귀가 붉어진 한 수", players: "흑 야스다 슈사쿠 4단 · 백 이노우에 겐난 인세키 8단",
      result: "흑 2집 승 · 325수", where: "에도 시대, 사흘에 걸쳐 둠(1846년 9월)",
      about: "열일곱 살 슈사쿠가 당대 최강 인세키를 상대로 둔 판. 흑 127수를 고비로 판의 흐름이 바뀌었다고 전합니다.",
      notes: { 1: "흑 첫 수는 소목. 옛 흑이 즐겨 둔 첫 수입니다.",
        127: "흑 127 — 「귀가 붉어진 수」. 한 수로 여러 쪽을 한꺼번에 돕는 수로 꼽힙니다.",
        325: "마지막 수. 흑이 2집을 남겼습니다." },
      src: SRC + "Shusaku/126.sgf", srcName: "Shusaku 기보 모음, 126번", ch7: "2단계 — 실리와 세력이 또렷한 옛 기보" },
    { id: "goseigen1933", year: "1933", title: "삼삼 · 화점 · 천원", players: "흑 오청원 5단 · 백 혼인보 슈사이 명인",
      result: "백 2집 승 · 252수", where: "1933년 10월 ~ 1934년 1월, 여러 날에 나눠 둠",
      about: "열아홉 살 오청원이 첫 세 수를 삼삼 · 화점 · 천원에 두어 명인에게 맞선 판. 신포석 바람의 상징으로 남았습니다. 판은 백이 2집 이겼습니다.",
      notes: { 1: "흑 1 — 오른쪽 위 삼삼. 그때 흑의 첫 수로는 아주 낯선 자리였습니다.",
        3: "흑 3 — 왼쪽 아래 화점.", 5: "흑 5 — 한가운데 천원. 귀보다 중앙을 먼저 보는 신포석의 생각입니다.",
        252: "마지막 수. 백 2집 승." },
      src: SRC + "Shusai/Shusai-681.sgf", srcName: "Shusai 기보 모음, 681번", ch7: "2단계 — 신포석" },
    { id: "inkoe1938", year: "1938", title: "명인의 은퇴기", players: "흑 기타니 미노루 7단 · 백 혼인보 슈사이 명인",
      result: "흑 5집 승 · 237수", where: "1938년 6월 26일 ~ 12월 4일, 열닷새 동안 세 곳에서",
      about: "마지막 세습 혼인보 슈사이의 은퇴 대국. 이 판에서 처음으로 쉴 때마다 다음 수를 봉해 두는 「봉수」를 썼고, 관전기를 쓴 가와바타 야스나리가 뒤에 소설 『명인』으로 옮겼습니다.",
      notes: { 1: "흑 첫 수. 한 판을 다섯 달 넘게 두었습니다.",
        121: "흑 121 — 11월 28일에 봉한 수. 상대가 받을 수밖에 없는 선수 자리라, 다시 판을 열었을 때 명인이 크게 언짢아했다고 전합니다.",
        237: "마지막 수. 흑 5집 승. 명인은 이 판을 끝으로 물러났습니다." },
      src: SRC + "Shusai/Shusai-706.sgf", srcName: "Shusai 기보 모음, 706번", ch7: "2단계 — 더 보기" },
    { id: "leesedol2016", year: "2016", title: "78수, 사람의 한 판", players: "흑 알파고 · 백 이세돌 9단",
      result: "백 불계승 · 180수", where: "구글 딥마인드 챌린지 매치 제4국, 서울 포시즌스 호텔(2016년 3월 13일) · 중국 규칙, 덤 7집 반",
      about: "앞선 세 판을 진 이세돌이 백으로 이긴 판. 다섯 판 가운데 사람이 거둔 유일한 승리입니다. 기보는 딥마인드가 공개한 것을 옮긴 모음에서 가져왔습니다.",
      notes: { 78: "백 78 — 가운데 흑 사이로 파고든 끼움. 「신의 한 수」로 불립니다.",
        79: "흑 79 — 이 수 뒤로 알파고가 흔들렸다고 알려졌습니다.",
        180: "마지막 수. 알파고가 돌을 던졌습니다." },
      src: SRC + "AlphaGo/LeeSedol/4.sgf", srcName: "AlphaGo 기보 모음, Lee Sedol 4국", ch7: "4단계 — AI 시대" }
  ];

  // 한 판을 처음부터 끝까지 두어 수마다 판 모양을 남긴다
  function replay(text) {
    const seq = Goban.parseSGF(text), r = seq[0], N = parseInt((r.SZ || ["19"])[0], 10);
    const g = new Goban.Game({ size: N, komi: 0 });
    const frames = [{ board: g.board.slice(), last: -1, c: 0, caps: { 1: 0, 2: 0 } }];
    seq.forEach(p => {
      const c = p.B ? 1 : p.W ? 2 : 0; if (!c) return;
      g.toPlay = c;
      const i = Goban.fromSGFc((p.B || p.W)[0], N);
      if (i < 0) g.pass(); else if (g.play(i).err) g.play(i, true);
      frames.push({ board: g.board.slice(), last: i, c, caps: { 1: g.caps[1], 2: g.caps[2] } });
    });
    return { N, frames };
  }

  const CELL = 30, PAD = 28;
  function drawBoard(svg, N, f, note, mot) { // mot: 한 수 앞으로 갈 때의 착점 움직임 { r, cap: [[자리, 색]] }
    const W = PAD * 2 + CELL * (N - 1);
    svg.setAttribute("viewBox", `0 0 ${W} ${W}`);
    svg.textContent = "";
    const defs = el("defs", {}, svg);
    defs.innerHTML =
      '<linearGradient id="lbKaya" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e6c483"/><stop offset="1" stop-color="#cf9f57"/></linearGradient>' +
      '<radialGradient id="lbB" cx=".35" cy=".3" r=".75"><stop offset="0" stop-color="#5a5a5a"/><stop offset="1" stop-color="#0d0d0d"/></radialGradient>' +
      '<radialGradient id="lbW" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#fff"/><stop offset=".7" stop-color="#ece8df"/><stop offset="1" stop-color="#c9c3b6"/></radialGradient>';
    el("rect", { width: W, height: W, rx: 6, fill: "url(#lbKaya)" }, svg);
    const cols = "ABCDEFGHJKLMNOPQRST";
    for (let k = 0; k < N; k++) {
      const p = PAD + k * CELL, w = k === 0 || k === N - 1 ? 2 : 1;
      el("line", { x1: PAD, y1: p, x2: W - PAD, y2: p, stroke: "#3b2a14", "stroke-width": w }, svg);
      el("line", { x1: p, y1: PAD, x2: p, y2: W - PAD, stroke: "#3b2a14", "stroke-width": w }, svg);
      const t1 = el("text", { x: p, y: 14, "font-size": 10, "text-anchor": "middle", fill: "#5b4320" }, svg); t1.textContent = cols[k];
      const t2 = el("text", { x: 11, y: p + 3.5, "font-size": 10, "text-anchor": "middle", fill: "#5b4320" }, svg); t2.textContent = N - k;
    }
    Goban.hoshi(N).forEach(i => el("circle", { cx: PAD + (i % N) * CELL, cy: PAD + ((i / N) | 0) * CELL, r: 3.5, fill: "#3b2a14" }, svg));
    for (let i = 0; i < N * N; i++) {
      const c = f.board[i]; if (!c) continue;
      const cx = PAD + (i % N) * CELL, cy = PAD + ((i / N) | 0) * CELL;
      const stone = el("g", {}, svg);
      el("circle", { cx: cx + 1.2, cy: cy + 2, r: CELL * .47, fill: "rgba(0,0,0,.22)" }, stone);
      el("circle", { cx, cy, r: CELL * .47, fill: c === 1 ? "url(#lbB)" : "url(#lbW)" }, stone);
      if (mot && i === f.last) BJMotion.drop(stone, mot.r);
    }
    if (f.last >= 0) {
      const cx = PAD + (f.last % N) * CELL, cy = PAD + ((f.last / N) | 0) * CELL;
      const mk = el("circle", { cx, cy, r: 6.5, fill: "none", stroke: f.c === 1 ? "#fff" : "#111", "stroke-width": 2 }, svg);
      if (mot) BJMotion.after(mk, mot.r);
      if (note) el("circle", { cx, cy, r: CELL * .62, fill: "none", stroke: "#b8322a", "stroke-width": 2.5, "stroke-dasharray": "4 3" }, svg);
    }
    if (mot) mot.cap.forEach(([i, c], k) => BJMotion.lift(el("circle", { cx: PAD + (i % N) * CELL, cy: PAD + ((i / N) | 0) * CELL, r: CELL * .47, fill: c === 1 ? "url(#lbB)" : "url(#lbW)", "pointer-events": "none" }, svg), k, mot.r));
  }

  // ── 07장 SGF 폴더에서 묶은 판(LIBRARY_LIST) — 머리 정보(EV · RO · DT · PB · PW · RE · KM · PC)와 확인된 결승 결과만 쓴다
  const NAMES = { "Nie Weiping": "녜웨이핑", "Cho Hunhyun": "조훈현", "Lee Changho": "이창호", "Chang Hao": "창하오", "Shin Jinseo": "신진서",
    "Xie Ke": "셰커", "Yoo Changhyuk": "유창혁", "Lee Sedol": "이세돌", "Choi Jeong": "최정", "Byun Sangil": "변상일",
    "Honinbo Shusaku": "혼인보 슈사쿠", "Yasui Sanchi IX": "야스이 산치", "Sakaguchi Sentoku": "사카구치 센토쿠", "Ito Showa": "이토 쇼와",
    "Honinbo Dosaku": "혼인보 도사쿠", "Yasui Chitetsu": "야스이 지테쓰", "Yasui Santetsu II": "야스이 산테쓰", "Kitani Minoru": "기타니 미노루",
    "Go Seigen": "오청원", "Kobayashi Koichi": "고바야시 고이치", "Kato Masao": "가토 마사오", "Fujisawa Shuko": "후지사와 슈코",
    "Park Junghwan": "박정환", "Qiu Jun": "추쥔", "Ke Jie": "커제", "Master": "알파고 마스터",
    "Seo Bongsoo": "서봉수", "Otake Hideo": "오타케 히데오", "Yoda Norimoto": "요다 노리모토", "Wang Lei (b)": "왕레이" };
  const EVENTS = { "1st Ing Cup": "제1회 응씨배", "4th Ing Cup": "제4회 응씨배", "9th Ing Cup": "제9회 응씨배", "1st LG Cup Final": "제1회 LG배",
    "5th LG Cup Final": "제5회 LG배", "28th LG Cup Final": "제28회 LG배", "27th Samsung Cup Final": "제27회 삼성화재배",
    "2nd Ing Cup": "제2회 응씨배", "3rd Ing Cup": "제3회 응씨배", "24th LG Cup Final": "제24회 LG배", "7th Samsung Cup Final": "제7회 삼성화재배" };
  // 묶음 소개 — 결승 성적은 각 판 결과(SGF RE)를 센 것, 「보는 까닭」은 바둑 교재 07장 추천 이유
  const GROUP_ABOUT = {
    "제1회 응씨배 결승 (1989)": "조훈현이 녜웨이핑을 3 대 2로 꺾은 결승 5번기. 1국을 이긴 뒤 2 · 3국을 내주고, 9월에 4 · 5국을 내리 이겼습니다. 응씨 규칙이라 덤 8점, 점수는 「점」으로 셉니다. 07장 3단계 — 빠른 싸움을 보는 판.",
    "제4회 응씨배 결승 (2000~01)": "이창호가 중국의 창하오를 3 대 1로 꺾은 결승. 2000년 11월에 1 · 2국, 2001년 2월에 3 · 4국을 두었습니다. 07장 3단계 — 이창호의 끝내기를 보려면 150수 뒤부터 맞혀 보세요.",
    "제9회 응씨배 결승 (2023)": "신진서가 중국의 셰커를 2 대 0으로 꺾어, 응씨배 우승컵이 14년 만에 한국으로 왔습니다. 덤 7.5점. 07장 4단계 — 요즘 포석.",
    "제1회 LG배 결승 (1997)": "첫 LG배 결승에서 이창호가 유창혁을 3 대 0으로 이겼습니다. 07장 3단계 — 이창호의 끝내기.",
    "제5회 LG배 결승 (2001)": "이창호와 당시 3단이던 이세돌의 결승 5번기. 이세돌이 1 · 2국을 이겼으나 이창호가 3 · 4 · 5국을 내리 이겨 3 대 2로 우승했습니다. 07장 3단계.",
    "제28회 LG배 결승 (2024)": "신진서가 변상일을 2 대 0으로 꺾은 결승. 07장 4단계 — 이른 삼삼 침입, 붙임이 많은 요즘 포석.",
    "제27회 삼성화재배 결승 (2022)": "신진서가 최정을 2 대 0으로 꺾은 결승. 07장 4단계 — 요즘 포석.",
    "도사쿠 어성기 (1667~68)": "4대 혼인보 도사쿠(1645~1702)는 당대 최강으로 꼽혀 1678년 명인기소가 됐습니다. 쇼군 앞에서 두는 어성기에서 백으로 16판을 두어 14판을 이겼다고 전합니다. 덤이 없던 시절의 판 — 수를 아끼는 옛 바둑의 맛을 보세요.",
    "슈사쿠 어성기 (1849~52)": "슈사쿠는 에도성에서 두는 어성기 19판을 모두 이겼습니다. 여기 세 판은 흑으로 둔 첫 어성기(1849)와 셋째 · 여덟째 판으로, 모두 계가까지 가서 11 · 8 · 6집 차로 이겼습니다. 덤 없는 흑으로 실리와 두터움을 고르게 챙기는 법 — 07장 2단계.",
    "가마쿠라 10번기 — 오청원 · 기타니 (1939~41)": "신포석을 함께 만든 두 사람의 두 번째 10번기. 오청원이 6 대 4로 이겼습니다. 1국 오청원 백 2집 승, 2국 오청원 흑 불계승, 3국 기타니 흑 5집 승, 10국 기타니 흑 불계승. 덤 없음. 같은 두 사람이 해마다 어떻게 바뀌는지 견줘 보세요.",
    "제1회 중일 슈퍼대항전 — 녜웨이핑 (1985)": "중국과 일본이 한 명씩 나와 이긴 사람이 계속 두는 연승전. 제1회는 중국이 8 대 7로 이겼고, 마지막 세 판에서 녜웨이핑이 고바야시 고이치 · 가토 마사오 · 후지사와 슈코를 차례로 꺾었습니다. 덤 5.5집.",
    "제24회 후지쯔배 결승 — 박정환 (2011)": "박정환이 중국의 추쥔을 흑 불계승으로 꺾고 처음 메이저 세계대회 정상에 선 결승(오사카). 만 18세였습니다.",
    "제2회 엠릴리배 결승 — 이세돌 · 커제 (2015~16)": "커제가 이세돌을 3 대 2로 꺾은 결승 5번기. 이세돌이 1 · 4국, 커제가 2 · 3 · 5국을 이겼고, 마지막 5국은 커제의 흑 1.5집 승. 덤 7.5집. 알파고 대국 두 달 전, 사람끼리의 정상 승부입니다.",
    "알파고 마스터 신년 대국 (2016~17)": "2016년 말부터 새해 초까지 알파고 마스터가 타이젬 · 폭스 바둑 서버에서 빠른 바둑 60판을 두어 60 대 0으로 이겼습니다. 여기 네 판은 박정환 · 커제와 둔 판입니다. 박정환과의 첫 판은 박정환의 시간패. AI 가 바꿔 놓은 포석을 보세요.",
    "제2회 응씨배 결승 — 서봉수 (1993)": "서봉수가 일본의 오타케 히데오를 3 대 2로 꺾은 결승 5번기. 1국은 오타케의 백 7점 승, 2국 서봉수 백 5점 승, 3국 서봉수 흑 불계승, 4국 오타케 흑 9점 승, 마지막 5국 서봉수 흑 불계승. 3월에 1 · 2국, 5월에 3~5국을 두었습니다. 응씨 규칙 — 덤 8점, 점수는 「점」.",
    "제3회 응씨배 결승 — 유창혁 (1996)": "유창혁이 일본의 요다 노리모토를 3 대 1로 꺾은 결승. 1국을 요다가 백 3점 차로 이긴 뒤 유창혁이 2 · 3 · 4국을 내리 이겼습니다(10월 1 · 2국, 11월 3 · 4국). 응씨 규칙 — 덤 8점.",
    "제6회 후지쯔배 결승 — 유창혁 · 조훈현 (1993)": "한국 기사끼리 맞붙은 후지쯔배 결승 단판(도쿄 일본기원). 당시 6단이던 유창혁이 9단 조훈현을 흑 6.5집 차로 이겼습니다. 덤 5.5집.",
    "제15회 후지쯔배 결승 — 이세돌 · 유창혁 (2002)": "당시 3단이던 이세돌이 유창혁을 백 반집 차로 꺾고 처음 세계대회 정상에 선 결승 단판(도쿄 일본기원). 덤 5.5집. 반집 승부라 끝내기 한 수 한 수가 그대로 결과가 됩니다.",
    "제7회 삼성화재배 결승 — 조훈현 (2003)": "조훈현이 중국의 왕레이를 2 대 0으로 꺾은 결승(2003년 1월, 베이징). 1국 백 12.5집 승, 2국 흑 불계승. 1953년생 조훈현의 만 49세 우승입니다. 덤 6.5집.",
    "제24회 LG배 결승 — 신진서 · 박정환 (2020)": "신진서가 박정환을 2 대 0으로 꺾고 처음 메이저 세계대회 정상에 선 결승. 1국 백 불계승, 2국 흑 불계승. 덤 6.5집."
  };
  const PLACES = { "Edo Castle": "에도성", "Kenchoji Temple, Kamakura": "가마쿠라 겐초지", "Kansui Inn, Shiba Park, Tokyo": "도쿄 시바 공원 간스이 여관",
    "Kigen-in, Engakuji Temple, Kamakura": "가마쿠라 엔가쿠지 기겐인", "Hachimangu Shrine, Kamakura": "가마쿠라 하치만구", "Beijing Sports Centre": "베이징",
    "Nihon Ki-in": "일본기원", "Atami, Japan": "아타미", "Osaka": "오사카", "Rugao City, Jiangsu Prov.": "중국 장쑤성 루가오", "Tygem": "타이젬(인터넷)",
    "Nihon Ki-in, Tokyo": "도쿄 일본기원", "Nihon Ki-in, Tokyo, Japan": "도쿄 일본기원", "Kunlun Hotel, Beijing": "베이징 쿤룬 호텔" };
  // 파일 이름으로 판 이름을 짓는다(대회 결승이 아닌 판)
  function nameOf(id, H) {
    const ro = H("RO"), n = (ro.match(/\d+/) || [""])[0], opp = NAMES[H("PB")] === "알파고 마스터" ? NAMES[H("PW")] || H("PW") : NAMES[H("PB")] || H("PB");
    if (/^castle_shusaku/.test(id)) return `슈사쿠 어성기 — 19판 중 ${n}번째`;
    if (/^castle_dosaku/.test(id)) return `도사쿠 어성기 ${H("DT").slice(0, 4)}`;
    if (/^kamakura/.test(id)) return `가마쿠라 10번기 ${n}국`;
    if (/^cjsupergo/.test(id)) return `중일 슈퍼대항전 ${n}번째 판`;
    if (/^fujitsu2011/.test(id)) return "제24회 후지쯔배 결승";
    if (/^fujitsu1993/.test(id)) return "제6회 후지쯔배 결승";
    if (/^fujitsu2002/.test(id)) return "제15회 후지쯔배 결승";
    if (/^mlily2016/.test(id)) return `제2회 엠릴리배 결승 ${n}국`;
    if (/^master2017/.test(id)) return `알파고 마스터 — ${opp}`;
    return "";
  }
  const sgfHead = (t, k) => { const m = new RegExp("(?:^|[^A-Z])" + k + "\\[((?:\\\\.|[^\\]])*)\\]").exec(t); return m ? m[1].trim() : ""; };
  function derive(item, text) {
    const H = k => sgfHead(text, k), ev = H("EV"), ro = H("RO").replace(/^Final\s*/, ""), ing = /Ing/.test(ev);
    const who = (nm, r) => (NAMES[nm] || nm) + (r ? " " + r.replace(/[pd]$/, "단") : "");
    const re = H("RE"), win = re[0] === "B" ? "흑" : re[0] === "W" ? "백" : "", amt = re.slice(2);
    const result = !win ? re : /^R/i.test(amt) ? `${win} 불계승` : /^T/i.test(amt) ? `${win} 시간승` : !amt ? `${win} 승` : `${win} ${amt}${ing ? "점" : "집"} 승`;
    const km = H("KM"), year = +(H("DT") || "0").slice(0, 4);
    return { id: item.id, group: item.group, year: (H("DT") || "").slice(0, 4), title: nameOf(item.id, H) || `${EVENTS[ev] || ev} 결승 ${ro}국`,
      players: `흑 ${who(H("PB"), H("BR"))} · 백 ${who(H("PW"), H("WR"))}`, result: `${result} · ${(text.match(/;\s*[BW]\[/g) || []).length}수`,
      where: [H("DT"), PLACES[H("PC")] || H("PC"), km && +km ? "덤 " + km + (ing ? "점" : "집") : (km === "0" || year < 1940) ? "덤 없음" : ing ? "덤 8점" : ""].filter(Boolean).join(" · "),
      about: GROUP_ABOUT[item.group] || "", notes: {}, src: item.src, srcName: "Andries Brouwer 공개 기보 모음 — " + item.src.split("/games/games/")[1], ch7: /library_sgf|^castle|^kamakura|^cjsupergo|^fujitsu|^mlily|^master|^ing1993|^ing1996|^lg2020|^samsung2003/.test(item.id) ? "" : "결승 기보" };
  }
  // KataGo 승률(흑 %)이 크게 움직인 수 3~5개를 승부처로 — 둔 쪽 승률이 10점 넘게 떨어진 수, 서로 8수 넘게 떨어진 것
  function engineNotes(id, frames) {
    const W = (window.LIBRARY_WINRATE || {})[id]; if (!W || !W.wr) return {};
    const wr = W.wr, out = {}, cand = [], N = 19, COLS = "ABCDEFGHJKLMNOPQRST", last = Math.min(wr.length, frames.length) - 1;
    for (let k = 1; k <= last; k++) {
      if (wr[k] == null || wr[k - 1] == null) continue;
      const drop = frames[k].c === 1 ? wr[k - 1] - wr[k] : wr[k] - wr[k - 1];
      if (drop >= 5) cand.push([drop, k]);
    }
    cand.sort((a, b) => b[0] - a[0]);
    // 10점 넘게 떨어진 수를 먼저, 셋이 안 되면 5점 넘게까지 — 3~5개, 서로 8수 넘게 떨어진 것
    const pick = [];
    [10, 5].forEach(th => cand.forEach(([d, k]) => { if (d >= th && (th === 10 || pick.length < 3) && pick.length < 5 && pick.every(([, j]) => Math.abs(j - k) > 8)) pick.push([d, k]); }));
    const xy = i => [i % N, (i / N) | 0];
    const pt = s => { const m = /^([A-HJ-T])(\d+)$/.exec(s || ""); return m ? [COLS.indexOf(m[1]), N - +m[2]] : null; };
    // 판 위 자리 이름 — 흑이 아래쪽에 앉아 보는 판 기준(위 = 19줄 쪽)
    const area = ([x, y]) => {
      const lx = x < 5 ? "왼쪽" : x > N - 6 ? "오른쪽" : "", ly = y < 5 ? "위" : y > N - 6 ? "아래" : "";
      return lx && ly ? `${lx} ${ly} 귀` : lx ? `${lx} 변` : ly ? `${ly}쪽 변` : "중앙";
    };
    pick.sort((a, b) => a[1] - b[1]).forEach(([d, k]) => {
      const f = frames[k], black = f.c === 1, c = black ? "흑" : "백", o = black ? "백" : "흑";
      const mine = v => black ? v : 100 - v, before = mine(wr[k - 1]), after = mine(wr[k]);
      const at = f.last >= 0 ? COLS[f.last % N] + (N - ((f.last / N) | 0)) : "쉼";
      let why = "";
      const best = W.best && W.best[k - 1], bp = pt(best);
      if (f.last < 0) why = ` ${c}이 한 수 쉬는 사이 ${o}이 큰 곳을 먼저 차지할 수 있었습니다.`;
      else if (bp) {
        const me = xy(f.last), dist = Math.max(Math.abs(bp[0] - me[0]), Math.abs(bp[1] - me[1]));
        why = dist <= 2 ? ` 인공지능은 바로 옆 ${best}에 두라고 합니다. 곳은 같았지만, 그 자리의 수순이나 수읽기에서 갈린 장면이에요.`
          : ` 인공지능은 ${area(bp)}의 ${best}에 두라고 합니다. ${area(me) === area(bp) ? "같은 쪽이지만 다른 점이" : `${area(me)}보다 그쪽이`} 더 급했다는 뜻 — 어디를 먼저 둘지(순서 · 방향)에서 갈렸어요.`;
      }
      // 이어지는 열 수 사이 따낸 돌
      const g = frames[Math.min(k + 10, last)], took = { 1: g.caps[1] - frames[k - 1].caps[1], 2: g.caps[2] - frames[k - 1].caps[2] };
      const cap = took[1] + took[2] ? ` 바로 뒤 열 수 사이에 ${[took[1] ? `흑이 돌 ${took[1]}개` : "", took[2] ? `백이 돌 ${took[2]}개` : ""].filter(Boolean).join(", ")}를 따냈습니다.` : "";
      // 그 뒤 흐름
      let back = -1; for (let j = k + 1; j <= last; j++) if (wr[j] != null && mine(wr[j]) >= 50) { back = j; break; }
      const flow = before >= 50 && after < 50 ? (back < 0 ? ` 이 수에서 형세가 뒤집혀, ${c}은 끝내 다시 앞서지 못했습니다.` : ` 형세가 한 번 뒤집혔지만 ${c}은 ${back}수 무렵 다시 앞섰습니다.`)
        : before < 50 ? ` 이미 불리하던 ${c}이 더 벌어졌습니다.` : ` 여전히 ${c}이 앞서지만 차이가 크게 줄었습니다.`;
      out[k] = `${c} ${k}수(${at}) — 승부처. 이 수로 ${c}의 승률이 ${Math.round(before)}%에서 ${Math.round(after)}%로 떨어졌습니다(KataGo).` + why + cap + flow;
    });
    return out;
  }

  window.Library = {
    mount(box) {
      const data = window.LIBRARY_SGF || {};
      const shelf = h("div", "lb-shelf"); shelf.setAttribute("role", "tablist"); shelf.setAttribute("aria-label", "기보 고르기");
      const view = h("div", "lb-view");
      const boardBox = h("div", "lb-board"), svg = el("svg", { role: "img" }); boardBox.appendChild(svg);
      const side = h("div", "lb-side");
      const head = h("div", "lb-head"), ctrl = h("div", "row lb-ctrl"), range = h("input"), noteEl = h("p", "lb-note"), meta = h("dl", "lb-meta"), keys = h("div", "lb-keys");
      noteEl.setAttribute("aria-live", "polite");
      range.type = "range"; range.min = 0; range.className = "lb-range"; range.setAttribute("aria-label", "몇 수째인지 고르기");
      const B = (label, aria, fn) => { const b = h("button", "btn", label); b.type = "button"; b.setAttribute("aria-label", aria); b.addEventListener("click", fn); ctrl.appendChild(b); return b; };
      const pos = h("span", "lb-pos");
      // 대회별 묶음 고르기
      const groupBar = h("div", "row lb-group"), groupSel = h("select");
      groupSel.setAttribute("aria-label", "대회 고르기"); groupSel.style.cssText = "max-width:100%;min-width:0"; groupBar.append(h("small", null, "대회 "), groupSel);
      // 자동 재생 — 1 · 2 · 4초, 해설 수에서는 더 오래 머묾(최소 6초), 끝에서 멈춤
      const auto = h("div", "row lb-auto"), playBtn = h("button", "btn", "▶ 자동"), speed = h("select");
      playBtn.type = "button"; playBtn.setAttribute("aria-pressed", "false");
      [["1000", "1초"], ["2000", "2초"], ["4000", "4초"]].forEach(([v, t]) => { const o = h("option", null, t); o.value = v; speed.appendChild(o); });
      speed.value = "2000"; speed.setAttribute("aria-label", "자동 재생 빠르기");
      auto.append(playBtn, speed, h("small", null, "해설 붙은 수에서는 6초 넘게 머뭅니다"));
      // 승률 그래프(흑 승률, KataGo) — 눌러서 그 수로
      const graph = h("div", "lb-graph"), gsvg = el("svg", { viewBox: "0 0 300 70", preserveAspectRatio: "none", role: "img", "aria-label": "흑 승률 그래프 — 눌러서 그 수로" });
      gsvg.style.cssText = "display:block;width:100%;height:70px;cursor:pointer;border:1px solid var(--line);border-radius:4px";
      const gLabel = h("small", null, ""); graph.append(gsvg, gLabel);
      // 승률을 아직 못 잰 판(검증 중) — 그래프 · 엔진 승부처 자리에 한 줄 안내
      const gWait = h("p", "sub lb-wait", "KataGo 승률 재는 중 — 이 판의 승률 그래프와 엔진 승부처 해설은 다음 업데이트에 붙습니다.");
      gWait.style.cssText = "margin:4px 0;font-size:13px";
      let gCur = null, timer = null;
      const gx = k => rep ? 300 * k / Math.max(1, rep.frames.length - 1) : 0;
      function drawGraph() {
        gsvg.textContent = ""; gCur = null;
        const W = (window.LIBRARY_WINRATE || {})[game.id];
        graph.hidden = !W; gWait.hidden = !!W;
        if (!W) return;
        const pts = W.wr.map((v, k) => v == null ? null : `${gx(k).toFixed(1)},${(70 - v * .7).toFixed(1)}`).filter(Boolean).join(" ");
        el("polygon", { points: `0,70 ${pts} 300,70`, fill: "rgba(20,20,20,.55)" }, gsvg);
        el("polyline", { points: pts, fill: "none", stroke: "#111", "stroke-width": 1.2 }, gsvg);
        el("line", { x1: 0, x2: 300, y1: 35, y2: 35, stroke: "#c9a24a", "stroke-dasharray": "4 3" }, gsvg);
        Object.keys(game.notes).forEach(k => { const v = W.wr[k]; el("circle", { cx: gx(+k), cy: 70 - (v == null ? 50 : v) * .7, r: 3, fill: "#b8322a" }, gsvg); });
        gCur = el("line", { x1: 0, x2: 0, y1: 0, y2: 70, stroke: "#b8322a", "stroke-width": 1.6 }, gsvg);
      }
      gsvg.addEventListener("click", e => { const r = gsvg.getBoundingClientRect(); show(Math.round((e.clientX - r.left) / r.width * (rep.frames.length - 1))); });
      function stop() { clearTimeout(timer); timer = null; playBtn.textContent = "▶ 자동"; playBtn.setAttribute("aria-pressed", "false"); playBtn.classList.remove("on"); }
      function tick() {
        timer = null;
        if (n >= rep.frames.length - 1) { stop(); return; }
        show(n + 1);
        if (n >= rep.frames.length - 1) { stop(); return; }
        const sp = +speed.value; timer = setTimeout(tick, game.notes[n] ? Math.max(6000, sp * 3) : sp);
      }
      function play() {
        if (guess) { guess = false; gBtn.setAttribute("aria-pressed", "false"); gBtn.classList.remove("on"); gSide.hidden = true; scoreText(); }
        if (n >= rep.frames.length - 1) show(0);
        playBtn.textContent = "❚❚ 멈춤"; playBtn.setAttribute("aria-pressed", "true"); playBtn.classList.add("on");
        timer = setTimeout(tick, 300);
      }
      playBtn.addEventListener("click", () => timer ? stop() : play());
      speed.addEventListener("change", () => { if (timer) { clearTimeout(timer); timer = setTimeout(tick, +speed.value); } });
      side.append(head, auto, ctrl, range, graph, gWait, noteEl, keys, meta);
      view.append(boardBox, side);
      box.append(groupBar, shelf, view);

      let game, rep, n = 0;
      function show(k) {
        const was = n; n = Math.max(0, Math.min(rep.frames.length - 1, k));
        const f = rep.frames[n], note = game.notes[n];
        let mot = null;
        if (window.BJMotion && n === was + 1 && f.last >= 0) {
          const r = BJMotion.start(BJMotion.STONE.land, BJMotion.STONE.total), before = rep.frames[was].board;
          if (r) mot = { r, cap: Array.from(before, (c, i) => c && !f.board[i] ? [i, c] : null).filter(Boolean) };
        }
        drawBoard(svg, rep.N, f, note, mot);
        if (window.Sfx && n === was + 1 && f.last >= 0) { // 한 수 앞으로 갈 때만 돌 소리
          Sfx.play("stone", { delay: mot ? .1 : 0 });
          const taken = rep.frames[was].board.reduce((a, c, i) => a + (c && !f.board[i] ? 1 : 0), 0);
          if (taken) Sfx.play(taken > 1 ? "capture-many" : "capture-one", { delay: .35 });
        }
        const cols = "ABCDEFGHJKLMNOPQRST";
        const where = f.last >= 0 ? `${cols[f.last % rep.N]}${rep.N - ((f.last / rep.N) | 0)}` : n ? "쉼" : "";
        pos.textContent = n ? `${n} / ${rep.frames.length - 1}수 · ${f.c === 1 ? "흑" : "백"} ${where}` : `0 / ${rep.frames.length - 1}수 · 빈 판`;
        svg.setAttribute("aria-label", `${game.title} — ${pos.textContent}`);
        range.value = n;
        noteEl.textContent = note || (n ? `따낸 돌 — 흑 ${f.caps[1]} · 백 ${f.caps[2]}` : "▶ 를 눌러 첫 수부터 넘겨 보세요. 붉은 점선 고리는 해설이 붙은 수입니다.");
        noteEl.classList.toggle("on", !!note);
        if (gCur) { gCur.setAttribute("x1", gx(n)); gCur.setAttribute("x2", gx(n)); }
        const W = (window.LIBRARY_WINRATE || {})[game.id];
        gLabel.textContent = W && W.wr[n] != null ? `흑 승률 ${Math.round(W.wr[n])}% (KataGo)` : "";
      }
      function open(g) {
        stop(); game = g; rep = replay(data[g.id]);
        if (!g.handNotes) g.handNotes = Object.assign({}, g.notes || {});
        const eng = engineNotes(g.id, rep.frames);
        game.notes = Object.assign({}, eng, g.handNotes);
        const endK = rep.frames.length - 1;
        if (!game.notes[endK]) game.notes[endK] = `마지막 수 — ${g.result.split(" · ")[0]}.` + (/불계/.test(g.result) ? " 진 쪽이 돌을 던졌습니다." : " 끝까지 두어 계가했습니다.");
        // 손 해설과 엔진 승부처가 같은 수면 손 해설 뒤에 KataGo 숫자를 덧붙인다
        Object.keys(g.handNotes).forEach(k => { if (eng[k]) game.notes[k] = g.handNotes[k] + " " + eng[k].replace(/^.*?승부처\. /, "").replace(/ 상대가 이 틈.*$/, ""); });
        drawGraph();
        if (!inSel(g)) { groupSel.value = g.group; fillShelf(); }
        [...shelf.children].forEach(b => { const on = b.dataset.id === g.id; b.classList.toggle("on", on); b.setAttribute("aria-selected", on); });
        head.innerHTML = "";
        const y = h("div", "year", g.year), t = h("h4", null, g.title), p = h("p", "sub", g.players);
        head.append(y, t, p, h("p", null, g.about));
        range.max = rep.frames.length - 1;
        meta.innerHTML = "";
        [["결과", g.result], ["때 · 곳", g.where]].forEach(([a, b]) => { meta.append(h("dt", null, a), h("dd", null, b)); });
        const dd = h("dd"), a = h("a", null, g.srcName); a.href = g.src; a.target = "_blank"; a.rel = "noopener"; dd.appendChild(a);
        dd.append(" (SGF 원본, 공개 기보 모음)"); meta.append(h("dt", null, "출처"), dd);
        if (g.ch7) { // 바둑 교재 07장 「대국 따라 하기」 추천 기보와 같은 판
          const d7 = h("dd"), a7 = h("a", null, "07장 대국 따라 하기"), f7 = h("a", null, g.id + ".sgf");
          a7.href = CH7 + "README.md"; f7.href = CH7 + "sgf/" + g.id + ".sgf"; f7.setAttribute("download", g.id + ".sgf");
          d7.append(a7, " 추천 기보 · " + g.ch7 + " · ", f7, " 받기 (대국실 「SGF 불러오기」로 열기)");
          meta.append(h("dt", null, "교재"), d7);
        }
        keys.innerHTML = "";
        Object.keys(g.notes).map(Number).sort((a, b) => a - b).forEach(k => {
          const b = h("button", "chip", k + "수"); b.type = "button"; b.addEventListener("click", () => show(k)); keys.appendChild(b);
        });
        keys.prepend(h("small", null, "해설 붙은 수 "));
        sc = { o: 0, t: 0, x: 0 }; scoreText();
        show(0);
      }
      B("⏮", "처음으로", () => show(0)); B("◀◀", "10수 앞으로", () => show(n - 10)); B("◀", "한 수 앞으로", () => show(n - 1));
      B("▶", "한 수 뒤로", () => show(n + 1)); B("▶▶", "10수 뒤로", () => show(n + 10)); B("⏭", "끝으로", () => show(1e9));
      ctrl.appendChild(pos);
      range.addEventListener("input", () => show(+range.value));
      box.addEventListener("keydown", e => {
        if (e.target === range || e.altKey || e.ctrlKey || e.metaKey) return;
        if (e.key === "ArrowRight") { e.preventDefault(); show(n + 1); }
        else if (e.key === "ArrowLeft") { e.preventDefault(); show(n - 1); }
        else if (e.key === "Home") { e.preventDefault(); show(0); }
        else if (e.key === "End") { e.preventDefault(); show(1e9); }
      });
      // 다음 수 맞히기 — 07장 방식: 같은 곳 ○2 · 3칸 안 △1 · 다른 곳 ×0. 한 편만 맞힌다.
      const gBar = h("div", "row lb-guess"), gBtn = h("button", "btn", "다음 수 맞히기"), gSide = h("select"), gScore = h("span", "lb-pos");
      gBtn.type = "button"; gBtn.setAttribute("aria-pressed", "false");
      [["1", "흑 편"], ["2", "백 편"]].forEach(([v, t]) => { const o = h("option", null, t); o.value = v; gSide.appendChild(o); });
      gSide.setAttribute("aria-label", "맞힐 편"); gSide.hidden = true;
      gBar.append(gBtn, gSide, gScore); side.insertBefore(gBar, noteEl);
      let guess = false, sc = { o: 0, t: 0, x: 0 };
      const scoreText = () => { gScore.textContent = guess ? `○ ${sc.o} · △ ${sc.t} · × ${sc.x} → ${sc.o * 2 + sc.t}점` : ""; };
      gBtn.addEventListener("click", () => {
        guess = !guess; sc = { o: 0, t: 0, x: 0 }; if (guess) stop();
        gBtn.setAttribute("aria-pressed", guess); gBtn.classList.toggle("on", guess); gSide.hidden = !guess; scoreText();
        noteEl.textContent = guess ? `${gSide.selectedOptions[0].textContent}의 다음 수를 판에서 골라 누르세요. 상대 수는 판을 누르면 넘어갑니다.` : "";
        noteEl.classList.remove("on");
      });
      gSide.addEventListener("change", () => { sc = { o: 0, t: 0, x: 0 }; scoreText(); });
      function pointAt(e) {
        const pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY;
        const q = pt.matrixTransform(svg.getScreenCTM().inverse());
        const x = Math.round((q.x - PAD) / CELL), y = Math.round((q.y - PAD) / CELL);
        return x < 0 || y < 0 || x >= rep.N || y >= rep.N ? -1 : y * rep.N + x;
      }
      // 판을 누르면 한 수 뒤로(휴대폰에서 손가락 하나로 넘기기)
      boardBox.addEventListener("click", e => {
        const next = rep.frames[n + 1];
        if (!guess || !next || next.c !== +gSide.value) { show(n + 1); return; }
        const p = pointAt(e); if (p < 0) return;
        if (rep.frames[n].board[p]) { noteEl.textContent = "이미 돌이 있는 자리예요. 빈 곳을 골라 주세요."; return; }
        const N = rep.N, d = next.last < 0 ? 99 : Math.max(Math.abs(p % N - next.last % N), Math.abs(((p / N) | 0) - ((next.last / N) | 0)));
        const mark = d === 0 ? "o" : d <= 3 ? "t" : "x"; sc[mark]++;
        show(n + 1); scoreText();
        el("circle", { cx: PAD + (p % N) * CELL, cy: PAD + ((p / N) | 0) * CELL, r: 8, fill: "none", stroke: "#2b6cb0", "stroke-width": 3 }, svg);
        const said = { o: "○ 맞혔습니다! 2점.", t: "△ 3칸 안 — 1점. 파란 고리가 내 수입니다.", x: "× 다른 곳 — 파란 고리가 내 수예요. 왜 실제 수가 거기인지 한 줄로 적어 보세요." }[mark];
        noteEl.textContent = said + (game.notes[n] ? " — " + game.notes[n] : "");
      });

      const LIST = (window.LIBRARY_LIST || GAMES.map(g => ({ id: g.id, group: "옛 명국 · AI", src: g.src }))).filter(it => data[it.id]);
      const ALL = LIST.map(it => { const d = GAMES.find(g => g.id === it.id); return d ? Object.assign(d, { group: it.group }) : derive(it, data[it.id]); });
      const THEMES = window.LIBRARY_THEMES || {};
      const og1 = h("optgroup"), og2 = h("optgroup"); og1.label = "먼저 볼 것 · 주제별"; og2.label = "시대 · 대회별";
      Object.keys(THEMES).filter(t => THEMES[t].ids.length).forEach(t => { const o = h("option", null, `${t} — ${THEMES[t].ids.length}판`); o.value = "theme:" + t; og1.appendChild(o); });
      [...new Set(ALL.map(g => g.group))].forEach(gr => { const o = h("option", null, `${gr} — ${ALL.filter(g => g.group === gr).length}판`); o.value = gr; og2.appendChild(o); });
      groupSel.append(og1, og2);
      const themeAbout = h("p", "sub lb-theme"); groupBar.after(themeAbout);
      const inSel = g => groupSel.value.startsWith("theme:") ? THEMES[groupSel.value.slice(6)].ids.includes(g.id) : g.group === groupSel.value;
      function fillShelf() {
        shelf.textContent = "";
        const th = groupSel.value.startsWith("theme:") ? THEMES[groupSel.value.slice(6)] : null;
        themeAbout.textContent = th ? th.about : ""; themeAbout.hidden = !th;
        (th ? th.ids.map(id => ALL.find(g => g.id === id)).filter(Boolean) : ALL.filter(g => g.group === groupSel.value)).forEach(g => {
          const b = h("button", "lb-book"); b.type = "button"; b.dataset.id = g.id; b.setAttribute("role", "tab");
          b.append(h("span", "y", g.year), h("b", null, g.title), h("small", null, th && th.note && th.note[g.id] ? th.note[g.id] : g.players));
          b.addEventListener("click", () => { open(g); history.replaceState(null, "", "#" + g.id); });
          shelf.appendChild(b);
        });
      }
      groupSel.addEventListener("change", () => { fillShelf(); const g = ALL.find(inSel); if (g) open(g); });
      const want = (location.hash || "").slice(1);
      const firstTheme = Object.keys(THEMES).find(t => THEMES[t].ids.length);
      const first = ALL.find(g => g.id === want) || (firstTheme && ALL.find(g => g.id === THEMES[firstTheme].ids[0])) || ALL[0];
      groupSel.value = want && ALL.find(g => g.id === want) ? first.group : firstTheme ? "theme:" + firstTheme : first.group; fillShelf(); open(first);
      // library.html?m=N#판id — 「그 시절」 지면의 「이 수부터 서고에서 보기」: 그 판을 N수까지 놓은 화면으로
      const m = parseInt(new URLSearchParams(location.search).get("m"), 10);
      if (want && first.id === want && m > 0) show(m);
    }
  };
})();

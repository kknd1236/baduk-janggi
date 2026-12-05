/* 1인칭 장면 — 대청 · 바둑왕(바둑방) · 장기왕(사랑방).
   Scene.mount(상자, 장면 이름, 할 일) — 할 일: { 열쇠: 함수 | "준비 중 안내 글" }.
   문(data-href)을 누르면 미닫이가 열리며 그 쪽으로 간다. 밤에는 어둠 · 등잔 불빛 · 창호지 불빛이 덮인다(html[data-time=night]). */
(function () {
  "use strict";
  const NS = "http://www.w3.org/2000/svg";
  const el = (n, a, parent) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); if (parent) parent.appendChild(e); return e; };
  const txt = (parent, s, a) => { const t = el("text", Object.assign({ "text-anchor": "middle", "font-family": "Song Myung, Gowun Batang, serif" }, a), parent); t.textContent = s; return t; };
  const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

  // ── 공통 뼈대: 천장 · 서까래 · 단청 · 회벽 · 인방 · 기둥 · 마루
  function frame(svg, posts) {
    const defs = el("defs", {}, svg);
    defs.innerHTML =
      '<linearGradient id="scFloor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9c7040"/><stop offset="1" stop-color="#c79a60"/></linearGradient>' +
      '<linearGradient id="scWall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e6d9bb"/><stop offset="1" stop-color="#f1e7cf"/></linearGradient>' +
      '<linearGradient id="scKaya" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e9c887"/><stop offset="1" stop-color="#cf9f57"/></linearGradient>' +
      '<linearGradient id="scScreen" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8fa596"/><stop offset="1" stop-color="#4f6658"/></linearGradient>' +
      '<radialGradient id="scLamp" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="rgba(255,214,140,.45)"/><stop offset="1" stop-color="rgba(255,214,140,0)"/></radialGradient>' +
      '<radialGradient id="scGlow" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="rgba(255,190,100,.85)"/><stop offset=".5" stop-color="rgba(255,170,80,.35)"/><stop offset="1" stop-color="rgba(255,170,80,0)"/></radialGradient>' +
      '<radialGradient id="scVignette" cx=".5" cy=".55" r=".75"><stop offset=".55" stop-color="rgba(30,18,8,0)"/><stop offset="1" stop-color="rgba(30,18,8,.45)"/></radialGradient>' +
      '<linearGradient id="scPost" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#4f3520"/><stop offset=".35" stop-color="#7a5634"/><stop offset=".6" stop-color="#6b4a2b"/><stop offset="1" stop-color="#3e2a1a"/></linearGradient>' +
      '<filter id="scPaper" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="7"/><feColorMatrix values="0 0 0 0 .35  0 0 0 0 .27  0 0 0 0 .15  0 0 0 .10 0"/><feComposite in2="SourceGraphic" operator="in"/></filter>' +
      '<filter id="scGrain" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".004 .09" numOctaves="3" seed="3"/><feColorMatrix values="0 0 0 0 .25  0 0 0 0 .15  0 0 0 0 .05  0 0 0 .28 0"/><feComposite in2="SourceGraphic" operator="in"/></filter>' +
      '<filter id="scGrainV" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".25 .006" numOctaves="3" seed="9"/><feColorMatrix values="0 0 0 0 .2  0 0 0 0 .12  0 0 0 0 .04  0 0 0 .35 0"/><feComposite in2="SourceGraphic" operator="in"/></filter>';
    el("rect", { width: 1000, height: 64, fill: "#3e2a1a" }, svg);
    for (let x = 10; x < 1000; x += 38) el("circle", { cx: x, cy: 46, r: 10, fill: "#5d412a", stroke: "#2d1e12", "stroke-width": 2 }, svg);
    const dan = ["#2f6b5a", "#a8322a", "#2d4f7c", "#d8b04a"];
    for (let x = 0, k = 0; x < 1000; x += 18, k++) el("rect", { x, y: 62, width: 18, height: 14, fill: dan[k % 4] }, svg);
    el("rect", { y: 76, width: 1000, height: 330, fill: "url(#scWall)" }, svg);
    el("rect", { y: 76, width: 1000, height: 330, fill: "#000", filter: "url(#scPaper)" }, svg); // 한지 · 회벽 결
    el("rect", { y: 76, width: 1000, height: 14, fill: "#6b4a2b" }, svg);
    el("rect", { y: 394, width: 1000, height: 14, fill: "#6b4a2b" }, svg);
    posts.forEach(x => {
      el("rect", { x, y: 62, width: 26, height: 360, fill: "url(#scPost)", stroke: "#3e2a1a" }, svg);
      el("rect", { x, y: 62, width: 26, height: 360, fill: "#000", filter: "url(#scGrainV)" }, svg);
      el("rect", { x: x - 6, y: 410, width: 38, height: 12, rx: 2, fill: "#8d8676" }, svg); // 주춧돌
    });
    el("rect", { y: 408, width: 1000, height: 192, fill: "url(#scFloor)" }, svg);
    el("rect", { y: 408, width: 1000, height: 192, fill: "#000", filter: "url(#scGrain)" }, svg);
    for (let k = -12; k <= 12; k++) el("line", { x1: 500 + k * 46, y1: 408, x2: 500 + k * 92, y2: 600, stroke: "rgba(70,45,20,.35)" }, svg);
    [436, 474, 524, 586].forEach(y => el("line", { x1: 0, y1: y, x2: 1000, y2: y, stroke: "rgba(70,45,20,.25)" }, svg));
  }
  function lamp(svg, x, y, lamps) {
    el("ellipse", { cx: x, cy: y, rx: 120, ry: 90, fill: "url(#scLamp)" }, svg);
    el("rect", { x: x - 8, y, width: 16, height: 46, fill: "#4a3220" }, svg);
    el("ellipse", { cx: x, cy: y - 2, rx: 14, ry: 5, fill: "#c9a24a" }, svg);
    el("path", { d: `M${x} ${y - 18} q6 8 0 14 q-6 -6 0 -14z`, fill: "#ffcf73", class: "flame" }, svg);
    lamps.push([x, y - 10]);
  }
  function leaf(g, x, y, w, h) {
    el("rect", { x, y, width: w, height: h, fill: "#f4ecd8", stroke: "#6b4a2b", "stroke-width": 4, class: "paper" }, g);
    for (let sx = x + 9; sx < x + w - 4; sx += 9) el("line", { x1: sx, y1: y + 2, x2: sx, y2: y + h - 2, stroke: "#8a643f", "stroke-width": 1.4 }, g);
    [.12, .15, .5, .53, .85, .88].forEach(f => el("line", { x1: x + 2, y1: y + h * f, x2: x + w - 2, y2: y + h * f, stroke: "#8a643f", "stroke-width": 1.6 }, g));
    el("circle", { cx: x + w - 12, cy: y + h * .55, r: 3, fill: "#c9a24a" }, g);
  }
  // 문: 현판 글 · 옻칠 색 · 갈 곳
  function door(svg, x, label, lacquer, href, aria, doors) {
    const a = el("a", { class: "hot", tabindex: 0, role: "link", "data-href": href, "aria-label": aria }, svg);
    el("rect", { x: x - 4, y: 132, width: 226, height: 264, fill: "#2a1d12" }, a);
    const gl = el("g", { class: "door-l" }, a), gr = el("g", { class: "door-r" }, a);
    leaf(gl, x, 136, 109, 256); leaf(gr, x + 109, 136, 109, 256);
    if (label) {
      el("rect", { x: x + 49, y: 96, width: 120, height: 32, rx: 2, fill: lacquer, stroke: "#c9a24a", "stroke-width": 2 }, a);
      txt(a, label, { x: x + 109, y: 118, "font-size": 19, fill: "#f3dc9a", "letter-spacing": 4 });
    }
    el("rect", { class: "hl", x: x - 4, y: 92, width: 226, height: 304, rx: 3 }, a);
    doors.push([x - 4, 132, 226, 264]);
    return a;
  }
  const hot = (svg, key, aria) => el("a", { class: "hot", tabindex: 0, role: "button", "data-go": key, "aria-label": aria }, svg);
  const hl = (g, x, y, w, h) => el("rect", { class: "hl", x, y, width: w, height: h }, g);

  function scroll(g, x, y, w, h, chars, size) { // 족자
    el("rect", { x: x - 8, y: y - 8, width: w + 16, height: 8, rx: 3, fill: "#4a3220" }, g);
    el("rect", { x, y, width: w, height: h, fill: "#8a6a3a" }, g);
    el("rect", { x: x + 8, y: y + 10, width: w - 16, height: h - 26, fill: "#f2e8d0" }, g);
    el("rect", { x: x - 8, y: y + h - 2, width: w + 16, height: 10, rx: 4, fill: "#4a3220" }, g);
    chars.forEach((c, i) => txt(g, c, { x: x + w / 2, y: y + 72 + i * (size + 16), "font-size": size, fill: "#2a241c" }));
    el("rect", { x: x + w / 2 + 6, y: y + h - 52, width: 14, height: 14, fill: "#b8322a", transform: `rotate(-5 ${x + w / 2 + 13} ${y + h - 45})` }, g);
  }
  function tv(g, x, y) { // 반닫이 위 옛 텔레비전 (x,y = 반닫이 왼쪽 위)
    el("rect", { x, y, width: 64, height: 62, fill: "#4a2e1a", stroke: "#2d1e12" }, g);
    el("circle", { cx: x + 32, cy: y + 28, r: 6, fill: "#c9a24a" }, g);
    el("line", { x1: x + 22, y1: y - 58, x2: x + 10, y2: y - 80, stroke: "#333", "stroke-width": 2 }, g);
    el("line", { x1: x + 42, y1: y - 58, x2: x + 54, y2: y - 80, stroke: "#333", "stroke-width": 2 }, g);
    el("rect", { x: x + 4, y: y - 58, width: 56, height: 56, rx: 6, fill: "#3b3630" }, g);
    el("rect", { x: x + 9, y: y - 52, width: 38, height: 32, rx: 6, fill: "url(#scScreen)", class: "screen" }, g);
    el("circle", { cx: x + 53, cy: y - 42, r: 3, fill: "#c9a24a" }, g); el("circle", { cx: x + 53, cy: y - 30, r: 3, fill: "#c9a24a" }, g);
  }
  function floorBoard(g, T, n, depth) { // 마루 위 판(바둑 · 장기): T = 윗면 네 꼭짓점
    el("polygon", { points: `${T[3]} ${T[2]} ${T[2][0]},${T[2][1] + depth} ${T[3][0]},${T[3][1] + depth}`, fill: "#a8773e" }, g);
    [[T[3][0] + 12, T[3][1] + depth], [T[2][0] - 26, T[2][1] + depth]].forEach(([x, y]) => el("rect", { x, y, width: 14, height: 16, fill: "#6b4a2b" }, g));
    el("polygon", { points: T.map(p => p.join(",")).join(" "), fill: "url(#scKaya)" }, g);
    const [nu, nv] = n;
    for (let i = 1; i < nv; i++) { const a = lerp(T[0], T[3], i / nv), b = lerp(T[1], T[2], i / nv); el("line", { x1: a[0], y1: a[1], x2: b[0], y2: b[1], stroke: "rgba(59,42,20,.55)", "stroke-width": .8 }, g); }
    for (let i = 1; i < nu; i++) { const a = lerp(T[0], T[1], i / nu), b = lerp(T[3], T[2], i / nu); el("line", { x1: a[0], y1: a[1], x2: b[0], y2: b[1], stroke: "rgba(59,42,20,.55)", "stroke-width": .8 }, g); }
    return (u, v) => { const a = lerp(T[0], T[3], v), b = lerp(T[1], T[2], v); return lerp(a, b, u); };
  }
  const vignette = svg => el("rect", { width: 1000, height: 600, fill: "url(#scVignette)", "pointer-events": "none" }, svg);
  function night(svg, lamps, doors, windows) { // 밤 덮개(누르기를 막지 않음)
    const g = el("g", { class: "night", "pointer-events": "none" }, svg);
    el("rect", { width: 1000, height: 600, fill: "#0a1030", opacity: .36 }, g); // 밤 덮개 — 옅게(2026-11-28, 그림이 보이게)
    doors.forEach(([x, y, w, h]) => el("rect", { x: x + 4, y: y + 4, width: w - 8, height: h - 8, fill: "rgba(255,190,110,.22)" }, g));
    (windows || []).forEach(([x, y, w, h]) => el("rect", { x, y, width: w, height: h, fill: "rgba(255,190,110,.25)" }, g));
    lamps.forEach(([x, y]) => el("ellipse", { cx: x, cy: y, rx: 230, ry: 170, fill: "url(#scGlow)", class: "glow" }, g));
  }

  // ── 대청
  function hall(svg) {
    const lamps = [], doors = [];
    frame(svg, [30, 340, 634, 944]);
    lamp(svg, 120, 470, lamps);
    door(svg, 86, "바둑왕", "#5a1f14", "baduk.html", "바둑왕 방으로 들어가기", doors);
    door(svg, 696, "장기왕", "#1f4f3e", "janggi.html", "장기왕 사랑방으로 들어가기", doors);
    const cal = hot(svg, "calendar", "일력 — 연습 달력 보기");
    el("rect", { x: 372, y: 150, width: 58, height: 74, fill: "#fbf7ee", stroke: "#8a6a3a" }, cal);
    el("rect", { x: 372, y: 150, width: 58, height: 16, fill: "#a8322a" }, cal);
    const d = new Date();
    txt(cal, (d.getMonth() + 1) + "월", { x: 401, y: 162, "font-size": 11, fill: "#fff", "font-family": "Gowun Batang, serif" });
    txt(cal, String(d.getDate()), { x: 401, y: 208, "font-size": 34, fill: d.getDay() === 0 ? "#a8322a" : "#2a241c" });
    hl(cal, 366, 144, 70, 86);
    const sc = hot(svg, "story", "족자 — 그 시절(옛 신문 지면)으로");
    scroll(sc, 456, 106, 88, 240, ["手", "談"], 54); hl(sc, 444, 94, 112, 264);
    // 대청에 이어진 방 세 개: 서가 → 기보 서고, 액자 → 기사 전당, 텔레비전 → 영상실 (누르면 그쪽으로 걸어 들어감)
    const room = (href, aria) => el("a", { class: "hot", tabindex: 0, role: "link", "data-href": href, "aria-label": aria }, svg);
    const shelf = room("library.html", "서가 — 기보 서고로 들어가기");
    el("rect", { x: 374, y: 262, width: 58, height: 132, fill: "#4a3220", stroke: "#2d1e12" }, shelf);
    [292, 326, 360].forEach(y => el("rect", { x: 376, y, width: 54, height: 4, fill: "#6b4a2b" }, shelf));
    const spines = ["#7a2a24", "#2d4f7c", "#c9a24a", "#2f6b5a", "#5a1f14", "#8a6a3a"];
    [266, 300, 334, 368].forEach((y, r) => { for (let k = 0, x = 378; x < 424; k++) { const w = 5 + ((k + r) % 3) * 2; el("rect", { x, y: y + ((k + r) % 2) * 3, width: w, height: 24 - ((k + r) % 2) * 3, fill: spines[(k * 2 + r) % 6] }, shelf); x += w + 1; } });
    hl(shelf, 368, 256, 70, 144);
    const pic = room("masters.html", "명인 액자 — 기사 전당으로 들어가기");
    el("rect", { x: 566, y: 136, width: 60, height: 80, fill: "#5d412a", stroke: "#c9a24a", "stroke-width": 2 }, pic);
    el("rect", { x: 573, y: 143, width: 46, height: 66, fill: "#f2e8d0" }, pic);
    txt(pic, "名", { x: 596, y: 172, "font-size": 22, fill: "#2a241c" });
    txt(pic, "人", { x: 596, y: 198, "font-size": 22, fill: "#2a241c" });
    el("rect", { x: 606, y: 196, width: 8, height: 8, fill: "#b8322a" }, pic);
    el("line", { x1: 572, y1: 136, x2: 596, y2: 120, stroke: "#4a3220", "stroke-width": 1.5 }, pic);
    el("line", { x1: 620, y1: 136, x2: 596, y2: 120, stroke: "#4a3220", "stroke-width": 1.5 }, pic);
    hl(pic, 560, 116, 72, 106);
    const t = room("videos.html", "텔레비전 — 영상실로 들어가기");
    tv(t, 562, 332); hl(t, 558, 248, 72, 150);
    el("ellipse", { cx: 290, cy: 560, rx: 78, ry: 20, fill: "#7a2a24" }, svg);
    el("ellipse", { cx: 710, cy: 560, rx: 78, ry: 20, fill: "#2d3f63" }, svg);
    const bd = hot(svg, "tsumego", "바둑판 — 오늘의 사활 풀기");
    const at = floorBoard(bd, [[392, 450], [608, 450], [640, 522], [360, 522]], [12, 12], 26);
    [[3, 3, 1], [4, 3, 2], [8, 8, 1], [3, 8, 2], [9, 3, 1], [8, 4, 2], [5, 5, 1]].forEach(([u, v, c]) => {
      const [x, y] = at(u / 12, v / 12);
      el("ellipse", { cx: x, cy: y, rx: 8, ry: 4.5, fill: c === 1 ? "#151515" : "#f4f1ea", stroke: c === 1 ? "none" : "#b9b2a4" }, bd);
    });
    el("ellipse", { cx: 340, cy: 500, rx: 20, ry: 9, fill: "#5a3b22" }, bd);
    el("ellipse", { cx: 660, cy: 500, rx: 20, ry: 9, fill: "#5a3b22" }, bd);
    el("polygon", { class: "hl", points: "352,446 648,446 648,566 352,566" }, bd);
    // 별채 놀이판(2026-11-29): 오른쪽 마루의 소반 — 화투 몇 장과 엽전, 앞에 작은 팻말
    const nr = room("nori.html", "소반 위 화투와 엽전 — 별채 놀이판으로 가기");
    [776, 866].forEach(x => el("rect", { x, y: 500, width: 10, height: 40, fill: "#3e2010" }, nr));
    el("ellipse", { cx: 826, cy: 496, rx: 74, ry: 22, fill: "#4a2418", stroke: "#2d140a", "stroke-width": 2 }, nr);
    el("ellipse", { cx: 826, cy: 493, rx: 62, ry: 16, fill: "#56633f" }, nr);
    [[790, -18], [806, -2], [822, 14]].forEach(([x, r]) => el("rect", { x, y: 480, width: 15, height: 24, rx: 2, fill: "#b3261e", stroke: "#1d1a16", "stroke-width": 1.5, transform: `rotate(${r} ${x + 7} 492)` }, nr));
    [[852, 492], [864, 498], [856, 503]].forEach(([x, y]) => { el("ellipse", { cx: x, cy: y, rx: 9, ry: 5, fill: "#c9a24a", stroke: "#6e4a24" }, nr); el("rect", { x: x - 2, y: y - 1.5, width: 4, height: 3, fill: "#3e2010" }, nr); });
    el("rect", { x: 786, y: 524, width: 80, height: 26, rx: 2, fill: "#5a1f14", stroke: "#c9a24a", "stroke-width": 2 }, nr);
    txt(nr, "놀이판", { x: 826, y: 543, "font-size": 16, fill: "#f3dc9a", "letter-spacing": 3 });
    hl(nr, 746, 466, 160, 92);
    // 오목방(2026-11-30): 왼쪽 마루의 작은 오목판과 팻말
    const om = room("omok.html", "작은 오목판 — 오목방으로 가기");
    el("polygon", { points: "196,476 318,476 334,522 180,522", fill: "url(#scKaya)", stroke: "#6b4a2b" }, om);
    el("polygon", { points: "180,522 334,522 334,534 180,534", fill: "#a8773e" }, om);
    for (let i = 1; i < 6; i++) {
      el("line", { x1: 196 + i * 20.3, y1: 476, x2: 180 + i * 25.7, y2: 522, stroke: "rgba(59,42,20,.5)" }, om);
      el("line", { x1: 196 - i * 2.7, y1: 476 + i * 7.7, x2: 318 + i * 2.7, y2: 476 + i * 7.7, stroke: "rgba(59,42,20,.5)" }, om);
    }
    [[226, 514], [240, 506], [253, 499], [266, 491], [279, 484]].forEach(([x, y]) => el("ellipse", { cx: x, cy: y, rx: 7.5, ry: 4.2, fill: "#151515" }, om));
    [[262, 507], [240, 492]].forEach(([x, y]) => el("ellipse", { cx: x, cy: y, rx: 7.5, ry: 4.2, fill: "#f4f1ea", stroke: "#b9b2a4" }, om));
    el("rect", { x: 222, y: 538, width: 70, height: 26, rx: 2, fill: "#5a1f14", stroke: "#c9a24a", "stroke-width": 2 }, om);
    txt(om, "오목", { x: 257, y: 557, "font-size": 16, fill: "#f3dc9a", "letter-spacing": 3 });
    hl(om, 176, 470, 162, 98);
    // 컴퓨터 학원(2026-11-30, hakwon): 왼쪽 구석 앉은뱅이 상의 작은 브라운관과 디스켓
    const hk = room("hakwon.html", "작은 컴퓨터 — 컴퓨터 학원으로 가기");
    [20, 90].forEach(x => el("rect", { x, y: 512, width: 7, height: 30, fill: "#4a3220" }, hk));
    el("rect", { x: 12, y: 505, width: 92, height: 9, rx: 2, fill: "#a8773e", stroke: "#5d3d20" }, hk);
    el("rect", { x: 22, y: 448, width: 72, height: 58, rx: 7, fill: "#d8cbae", stroke: "#7d6c4c", "stroke-width": 2 }, hk);
    el("rect", { x: 28, y: 454, width: 60, height: 44, rx: 5, fill: "#04160b", stroke: "#2b2721", "stroke-width": 2 }, hk);
    txt(hk, "READY.", { x: 56, y: 472, "font-size": 11, fill: "#5dff8f", "font-family": "Consolas, monospace" });
    el("rect", { x: 35, y: 480, width: 7, height: 10, fill: "#5dff8f" }, hk);
    el("rect", { x: 20, y: 524, width: 76, height: 22, rx: 2, fill: "#5a1f14", stroke: "#c9a24a", "stroke-width": 2 }, hk);
    txt(hk, "컴퓨터", { x: 58, y: 540, "font-size": 14, fill: "#f3dc9a", "letter-spacing": 2 });
    hl(hk, 10, 442, 96, 110);
    vignette(svg);
    night(svg, lamps, doors);
  }

  // ── 바둑왕: 바둑방
  function baduk(svg) {
    const lamps = [], doors = [];
    frame(svg, [30, 300, 674, 944]);
    // 왼쪽: 대청으로 나가는 문
    door(svg, 60, "대청", "#3e2a1a", "index.html", "대청으로 나가기", doors);
    // 서가(교재) — 문 오른쪽은 좁아서 가운데 왼편 벽에
    const sh = hot(svg, "study", "서가 — 서재(포석 · 정석 · 전투 · 끝내기 교재)");
    el("rect", { x: 338, y: 150, width: 112, height: 236, fill: "#5d412a", stroke: "#3e2a1a", "stroke-width": 3 }, sh);
    const bookC = ["#7a2a24", "#2d3f63", "#2f6b5a", "#8a6a3a", "#3b3630", "#a8322a", "#c9a24a"];
    [186, 244, 302, 360].forEach((y, r) => {
      el("rect", { x: 342, y: y + 22, width: 104, height: 5, fill: "#3e2a1a" }, sh);
      for (let x = 346, k = r; x < 440; k++) { const w = 7 + (k * 5) % 7; el("rect", { x, y: y - 26 + (k % 3) * 3, width: w, height: 48 - (k % 3) * 3, fill: bookC[k % 7] }, sh); x += w + 1; }
    });
    hl(sh, 334, 146, 120, 244);
    // 가운데: 족자 坐隱(앉아서 숨는다 — 바둑의 옛 이름)
    scroll(svg, 470, 106, 74, 220, ["坐", "隱"], 44);
    // 명인 전당: 액자 셋
    const hall = hot(svg, "masters", "액자 — 기사 전당");
    [[566, 122], [614, 122], [590, 214]].forEach(([x, y], i) => {
      el("rect", { x, y, width: 40, height: 52, fill: "#3e2a1a" }, hall);
      el("rect", { x: x + 4, y: y + 4, width: 32, height: 44, fill: "#e9dfc6" }, hall);
      el("circle", { cx: x + 20, cy: y + 20, r: 7, fill: "#6d6356" }, hall);
      el("path", { d: `M${x + 8} ${y + 46} q12 -18 24 0z`, fill: "#6d6356" }, hall);
    });
    hl(hall, 560, 116, 100, 156);
    // 오른쪽: 기보 함 + 텔레비전
    const kb = hot(svg, "records", "오동나무 함 — 기보 서고");
    [[706, 340, 92], [714, 314, 76], [722, 290, 60]].forEach(([x, y, w]) => {
      el("rect", { x, y, width: w, height: 24, fill: "#b48a5a", stroke: "#6b4a2b" }, kb);
      el("rect", { x: x + w / 2 - 8, y: y + 8, width: 16, height: 6, fill: "#c9a24a" }, kb);
    });
    txt(kb, "棋譜", { x: 752, y: 358, "font-size": 12, fill: "#3e2a1a" });
    hl(kb, 700, 284, 104, 84);
    const t = hot(svg, "video", "텔레비전 — 영상실");
    tv(t, 846, 332); hl(t, 842, 248, 72, 150);
    // 바닥: 대국실 바둑판(가운데) · 사활 문제집 서안(왼쪽)
    el("ellipse", { cx: 330, cy: 566, rx: 74, ry: 18, fill: "#7a2a24" }, svg);
    el("ellipse", { cx: 690, cy: 566, rx: 74, ry: 18, fill: "#2d3f63" }, svg);
    const bd = hot(svg, "play", "바둑판 — 대국실(AI 아마 1~2단)");
    const at = floorBoard(bd, [[400, 448], [620, 448], [654, 524], [366, 524]], [18, 18], 28);
    [[3, 3, 1], [15, 3, 2], [3, 15, 2], [15, 15, 1], [9, 9, 1], [16, 5, 1], [13, 2, 2], [2, 13, 1]].forEach(([u, v, c]) => {
      const [x, y] = at(u / 18, v / 18);
      el("ellipse", { cx: x, cy: y, rx: 6, ry: 3.5, fill: c === 1 ? "#151515" : "#f4f1ea", stroke: c === 1 ? "none" : "#b9b2a4" }, bd);
    });
    el("polygon", { class: "hl", points: "360,444 660,444 660,570 360,570" }, bd);
    const ts = hot(svg, "tsumego", "서안 위 문제집 — 사활 방");
    el("rect", { x: 120, y: 500, width: 150, height: 14, fill: "#5d412a" }, ts);
    el("rect", { x: 132, y: 514, width: 10, height: 34, fill: "#4a3220" }, ts); el("rect", { x: 248, y: 514, width: 10, height: 34, fill: "#4a3220" }, ts);
    el("polygon", { points: "150,500 238,500 230,478 158,478", fill: "#f2e8d0", stroke: "#8a6a3a" }, ts);
    txt(ts, "死活", { x: 194, y: 495, "font-size": 13, fill: "#2a241c" });
    hl(ts, 114, 472, 162, 80);
    lamp(svg, 880, 470, lamps);
    vignette(svg);
    night(svg, lamps, doors);
  }

  // ── 오목방(2026-11-30, omok 세션)
  function omok(svg) {
    const lamps = [], doors = [];
    frame(svg, [30, 300, 674, 944]);
    door(svg, 60, "대청", "#3e2a1a", "index.html", "대청으로 나가기", doors);
    const sh = hot(svg, "study", "서가 — 오목 교재(규칙 · 공격 · 방어 · 포석)");
    el("rect", { x: 338, y: 170, width: 112, height: 216, fill: "#5d412a", stroke: "#3e2a1a", "stroke-width": 3 }, sh);
    const bookC = ["#2d3f63", "#7a2a24", "#2f6b5a", "#c9a24a", "#3b3630", "#8a6a3a"];
    [208, 268, 328].forEach((y, r) => {
      el("rect", { x: 342, y: y + 32, width: 104, height: 5, fill: "#3e2a1a" }, sh);
      for (let x = 346, k = r + 2; x < 438; k++) { const w = 8 + (k * 3) % 7; el("rect", { x, y: y - 18 + (k % 3) * 4, width: w, height: 50 - (k % 3) * 4, fill: bookC[k % 6] }, sh); x += w + 1; }
    });
    hl(sh, 334, 166, 120, 224);
    scroll(svg, 486, 106, 74, 220, ["五", "目"], 44);
    // 벽 액자: 다섯 알
    el("rect", { x: 610, y: 176, width: 210, height: 74, fill: "#3e2a1a" }, svg);
    el("rect", { x: 616, y: 182, width: 198, height: 62, fill: "#e9dfc6" }, svg);
    [0, 1, 2, 3, 4].forEach(k => el("circle", { cx: 643 + k * 36, cy: 213, r: 14, fill: k % 2 ? "#f7f4ee" : "#171717", stroke: "#3b3630" }, svg));
    el("ellipse", { cx: 330, cy: 566, rx: 74, ry: 18, fill: "#7a2a24" }, svg);
    el("ellipse", { cx: 690, cy: 566, rx: 74, ry: 18, fill: "#2d3f63" }, svg);
    const bd = hot(svg, "play", "오목판 — 대국실");
    const at = floorBoard(bd, [[400, 448], [620, 448], [654, 524], [366, 524]], [14, 14], 28);
    [[5, 9, 1], [6, 8, 1], [7, 7, 1], [8, 6, 1], [9, 5, 1], [6, 7, 2], [7, 6, 2], [8, 7, 2], [5, 6, 2]].forEach(([u, v, c]) => {
      const [x, y] = at(u / 14, v / 14);
      el("ellipse", { cx: x, cy: y, rx: 7, ry: 4, fill: c === 1 ? "#151515" : "#f4f1ea", stroke: c === 1 ? "none" : "#b9b2a4" }, bd);
    });
    el("polygon", { class: "hl", points: "360,444 660,444 660,570 360,570" }, bd);
    const ts = hot(svg, "puzzle", "서안 위 문제집 — 묘수풀이");
    el("rect", { x: 120, y: 500, width: 150, height: 14, fill: "#5d412a" }, ts);
    el("rect", { x: 132, y: 514, width: 10, height: 34, fill: "#4a3220" }, ts); el("rect", { x: 248, y: 514, width: 10, height: 34, fill: "#4a3220" }, ts);
    el("polygon", { points: "150,500 238,500 230,478 158,478", fill: "#f2e8d0", stroke: "#8a6a3a" }, ts);
    txt(ts, "妙手", { x: 194, y: 495, "font-size": 13, fill: "#2a241c" });
    hl(ts, 114, 472, 162, 80);
    lamp(svg, 880, 470, lamps);
    vignette(svg);
    night(svg, lamps, doors);
  }

  // ── 장기왕: 사랑방
  function janggi(svg) {
    const lamps = [], doors = [];
    frame(svg, [30, 300, 674, 944]);
    door(svg, 60, "대청", "#3e2a1a", "index.html", "대청으로 나가기", doors);
    // 박보 족자(왼쪽 벽 기둥 사이)
    const bb = hot(svg, "bakbo", "족자 — 박보 방(옛 장기 문제)");
    el("rect", { x: 342, y: 98, width: 76, height: 8, rx: 3, fill: "#4a3220" }, bb);
    el("rect", { x: 348, y: 106, width: 64, height: 200, fill: "#8a6a3a" }, bb);
    el("rect", { x: 354, y: 114, width: 52, height: 184, fill: "#f2e8d0" }, bb);
    txt(bb, "博", { x: 380, y: 146, "font-size": 24, fill: "#2a241c" });
    txt(bb, "譜", { x: 380, y: 176, "font-size": 24, fill: "#2a241c" });
    for (let i = 0; i < 5; i++) el("line", { x1: 362, y1: 196 + i * 18, x2: 398, y2: 196 + i * 18, stroke: "#6b4a2b", "stroke-width": .8 }, bb);
    for (let i = 0; i < 5; i++) el("line", { x1: 362 + i * 9, y1: 196, x2: 362 + i * 9, y2: 268, stroke: "#6b4a2b", "stroke-width": .8 }, bb);
    el("circle", { cx: 371, cy: 214, r: 5, fill: "#b3261e" }, bb); el("circle", { cx: 389, cy: 250, r: 5, fill: "#1f5f4a" }, bb);
    el("rect", { x: 342, y: 304, width: 76, height: 10, rx: 4, fill: "#4a3220" }, bb);
    hl(bb, 336, 92, 88, 228);
    // 병풍(가운데 벽)
    const bp = el("g", {}, svg);
    for (let i = 0; i < 6; i++) {
      const x = 440 + i * 36;
      el("rect", { x, y: 150, width: 36, height: 236, fill: "#efe1bf", stroke: "#6b4a2b", "stroke-width": 3 }, bp);
    }
    el("path", { d: "M446 300 q20 -60 44 -20 q22 -70 52 -10 q18 -40 40 -4 q24 -56 58 6 q12 -22 30 0", fill: "none", stroke: "#3b3630", "stroke-width": 2.2 }, bp);
    el("path", { d: "M452 330 q40 -20 80 0 t90 -4 t70 4", fill: "none", stroke: "#8a8070", "stroke-width": 1.4 }, bp);
    el("circle", { cx: 628, cy: 196, r: 12, fill: "#b8322a", opacity: .8 }, bp);
    // 오른쪽: 문갑 · 라디오 → 영상실, 책 → 서재
    const rd = hot(svg, "video", "라디오 — 영상실(장기 강좌)");
    el("rect", { x: 700, y: 330, width: 120, height: 64, fill: "#5d412a", stroke: "#3e2a1a" }, rd);
    [712, 752, 792].forEach(x => el("circle", { cx: x + 8, cy: 362, r: 3, fill: "#c9a24a" }, rd));
    el("rect", { x: 716, y: 286, width: 84, height: 44, rx: 8, fill: "#7a4e2a", stroke: "#3e2a1a" }, rd);
    el("rect", { x: 724, y: 294, width: 44, height: 28, rx: 4, fill: "#d8c79f" }, rd);
    for (let i = 0; i < 5; i++) el("line", { x1: 727, y1: 298 + i * 5, x2: 765, y2: 298 + i * 5, stroke: "#8a7550", "stroke-width": 1 }, rd);
    el("circle", { cx: 784, cy: 302, r: 6, fill: "#3e2a1a" }, rd); el("circle", { cx: 784, cy: 318, r: 4, fill: "#3e2a1a" }, rd);
    hl(rd, 694, 280, 132, 120);
    const bk = hot(svg, "study", "책 더미 — 서재(장기 교재)");
    [[850, 372, "#2d3f63"], [854, 360, "#7a2a24"], [848, 348, "#8a6a3a"], [856, 336, "#2f6b5a"]].forEach(([x, y, c]) => el("rect", { x, y, width: 64, height: 12, fill: c, stroke: "#3e2a1a" }, bk));
    txt(bk, "象戲", { x: 888, y: 330, "font-size": 12, fill: "#3e2a1a" });
    hl(bk, 842, 316, 80, 72);
    // 바닥: 할아버지 자리(방석 · 곰방대 · 안경) · 장기판
    const gp = hot(svg, "grandpa", "할아버지 방석 — 할아버지와 한 판");
    el("ellipse", { cx: 500, cy: 470, rx: 90, ry: 20, fill: "#7a2a24" }, gp);
    el("line", { x1: 560, y1: 470, x2: 620, y2: 446, stroke: "#3e2a1a", "stroke-width": 4, "stroke-linecap": "round" }, gp);
    el("rect", { x: 616, y: 440, width: 10, height: 8, fill: "#c9a24a" }, gp);
    el("circle", { cx: 448, cy: 466, r: 7, fill: "none", stroke: "#3b3630", "stroke-width": 2 }, gp);
    el("circle", { cx: 466, cy: 466, r: 7, fill: "none", stroke: "#3b3630", "stroke-width": 2 }, gp);
    el("line", { x1: 455, y1: 466, x2: 459, y2: 466, stroke: "#3b3630", "stroke-width": 2 }, gp);
    hl(gp, 404, 432, 230, 58);
    const jb = hot(svg, "taste", "장기판 — 장기 맛보기(말 움직여 보기)");
    const at = floorBoard(jb, [[404, 494], [596, 494], [626, 566], [374, 566]], [8, 9], 22);
    const pcs = [[0, 0, 1], [8, 0, 1], [4, 1, 1], [1, 2, 1], [7, 2, 1], [0, 3, 1], [4, 3, 1], [8, 3, 1],
                 [0, 9, 2], [8, 9, 2], [4, 8, 2], [1, 7, 2], [7, 7, 2], [0, 6, 2], [4, 6, 2], [8, 6, 2]];
    pcs.forEach(([u, v, s]) => {
      const [x, y] = at(u / 8, v / 9);
      el("ellipse", { cx: x, cy: y, rx: 7, ry: 4, fill: "#f7efdc", stroke: s === 1 ? "#b3261e" : "#1f5f4a", "stroke-width": 1.6 }, jb);
    });
    el("polygon", { class: "hl", points: "364,488 636,488 636,594 364,594" }, jb);
    el("ellipse", { cx: 500, cy: 592, rx: 70, ry: 10, fill: "#2d3f63" }, svg);
    lamp(svg, 300, 480, lamps);
    vignette(svg);
    night(svg, lamps, doors);
  }


  // ── 바깥: 기원 앞마당(입구). 하늘 · 먼 산 · 소나무 · 기와지붕 · 단청 · 현판 · 미닫이 · 댓돌 · 장독대 · 청사초롱
  function outside(svg) {
    const defs = el("defs", {}, svg);
    defs.innerHTML =
      '<linearGradient id="oSkyD" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#bcd3da"/><stop offset="1" stop-color="#f1e7cf"/></linearGradient>' +
      '<linearGradient id="oSkyN" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0b1330"/><stop offset="1" stop-color="#2b2a46"/></linearGradient>' +
      '<radialGradient id="oMoon" cx=".5" cy=".5" r=".5"><stop offset=".35" stop-color="rgba(255,240,200,.5)"/><stop offset="1" stop-color="rgba(255,240,200,0)"/></radialGradient>' +
      '<radialGradient id="scGlow" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="rgba(255,190,100,.85)"/><stop offset=".5" stop-color="rgba(255,170,80,.35)"/><stop offset="1" stop-color="rgba(255,170,80,0)"/></radialGradient>' +
      '<linearGradient id="oRoof" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a3a3e"/><stop offset="1" stop-color="#55555a"/></linearGradient>' +
      '<linearGradient id="scPost" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#4f3520"/><stop offset=".35" stop-color="#7a5634"/><stop offset=".6" stop-color="#6b4a2b"/><stop offset="1" stop-color="#3e2a1a"/></linearGradient>' +
      '<filter id="oEarth" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".05 .3" numOctaves="3" seed="5"/><feColorMatrix values="0 0 0 0 .3  0 0 0 0 .22  0 0 0 0 .1  0 0 0 .25 0"/><feComposite in2="SourceGraphic" operator="in"/></filter>' +
      '<filter id="scPaper" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="7"/><feColorMatrix values="0 0 0 0 .35  0 0 0 0 .27  0 0 0 0 .15  0 0 0 .10 0"/><feComposite in2="SourceGraphic" operator="in"/></filter>';
    el("rect", { width: 1000, height: 600, fill: "url(#oSkyD)", class: "day-only" }, svg);
    const nsky = el("g", { class: "night-only" }, svg);
    el("rect", { width: 1000, height: 600, fill: "url(#oSkyN)" }, nsky);
    for (let i = 0; i < 70; i++) el("circle", { cx: (i * 137.5) % 1000, cy: (i * 61.7) % 240, r: (i % 5 ? .9 : 1.6), fill: "#f6f0dc", opacity: .5 + (i % 3) * .2 }, nsky);
    el("circle", { cx: 830, cy: 92, r: 90, fill: "url(#oMoon)" }, nsky);
    el("circle", { cx: 830, cy: 92, r: 30, fill: "#f3e7c0" }, nsky);
    el("circle", { cx: 120, cy: 110, r: 46, fill: "rgba(255,246,220,.55)", class: "day-only" }, svg);
    [["M0 330 Q120 230 240 300 T480 270 T760 300 T1000 250 V420 H0Z", "#9aa6a4", "#26304a"],
     ["M0 370 Q160 290 300 350 T620 320 T1000 330 V440 H0Z", "#7f8b86", "#1c2440"],
     ["M0 410 Q200 350 420 395 T1000 380 V460 H0Z", "#66716b", "#151b33"]].forEach(([d, day, nightC]) => {
      el("path", { d, fill: day, class: "day-only", opacity: .85 }, svg);
      el("path", { d, fill: nightC, class: "night-only" }, svg);
    });
    el("rect", { y: 470, width: 1000, height: 130, fill: "#cbb187" }, svg);
    el("rect", { y: 470, width: 1000, height: 130, fill: "#000", filter: "url(#oEarth)" }, svg);
    const pine = el("g", {}, svg);
    el("path", { d: "M92 480 C100 420 70 380 110 330 C140 290 120 250 150 220", fill: "none", stroke: "#4a3426", "stroke-width": 16, "stroke-linecap": "round" }, pine);
    el("path", { d: "M118 320 C150 312 175 300 200 296", fill: "none", stroke: "#4a3426", "stroke-width": 7, "stroke-linecap": "round" }, pine);
    [[150, 214, 70, 22], [96, 262, 58, 20], [196, 290, 56, 18], [130, 180, 46, 16], [60, 316, 44, 16]].forEach(([cx, cy, rx, ry]) => el("ellipse", { cx, cy, rx, ry, fill: "#2f4a38" }, pine));
    el("rect", { x: 170, y: 456, width: 660, height: 30, fill: "#9a9284" }, svg);
    for (let x = 170; x < 830; x += 60) el("line", { x1: x, y1: 456, x2: x, y2: 486, stroke: "#7d766a" }, svg);
    el("line", { x1: 170, y1: 471, x2: 830, y2: 471, stroke: "#7d766a" }, svg);
    el("rect", { x: 200, y: 262, width: 600, height: 194, fill: "#ece2c8" }, svg);
    el("rect", { x: 200, y: 262, width: 600, height: 194, fill: "#000", filter: "url(#scPaper)" }, svg);
    const wins = [];
    [[222, 300], [692, 300]].forEach(([x, y]) => {
      el("rect", { x, y, width: 86, height: 104, fill: "#f4ecd8", stroke: "#6b4a2b", "stroke-width": 4 }, svg);
      for (let sx = x + 9; sx < x + 82; sx += 9) el("line", { x1: sx, y1: y + 2, x2: sx, y2: y + 102, stroke: "#8a643f", "stroke-width": 1.3 }, svg);
      [.2, .8].forEach(f => el("line", { x1: x + 2, y1: y + 104 * f, x2: x + 84, y2: y + 104 * f, stroke: "#8a643f", "stroke-width": 1.5 }, svg));
      wins.push([x, y, 86, 104]);
    });
    [200, 330, 646, 776].forEach(x => el("rect", { x, y: 250, width: 24, height: 210, fill: "url(#scPost)", stroke: "#3e2a1a" }, svg));
    el("path", { d: "M110 236 Q150 238 180 226 L500 214 L820 226 Q850 238 890 236 Q900 222 884 214 L760 128 Q500 96 240 128 L116 214 Q100 222 110 236Z", fill: "url(#oRoof)" }, svg);
    const ROOF = "M110 236 Q150 238 180 226 L500 214 L820 226 Q850 238 890 236 Q900 222 884 214 L760 128 Q500 96 240 128 L116 214 Q100 222 110 236Z";
    const cp = el("clipPath", { id: "oRoofClip" }, defs); el("path", { d: ROOF }, cp);
    const tiles = el("g", { "clip-path": "url(#oRoofClip)" }, svg); // 기와 골
    for (let x = 120; x <= 880; x += 15) el("line", { x1: x + (x - 500) * .12, y1: 90, x2: x + (x - 500) * .04, y2: 240, stroke: "rgba(20,20,24,.45)", "stroke-width": 2.2 }, tiles);
    for (let y = 150; y < 236; y += 18) el("path", { d: `M100 ${y + 14} Q500 ${y - 10} 900 ${y + 14}`, fill: "none", stroke: "rgba(255,255,255,.06)", "stroke-width": 1.5 }, tiles);
    el("path", { d: "M230 128 Q500 92 770 128", fill: "none", stroke: "#26262a", "stroke-width": 12, "stroke-linecap": "round" }, svg);
    el("circle", { cx: 226, cy: 128, r: 9, fill: "#26262a" }, svg); el("circle", { cx: 774, cy: 128, r: 9, fill: "#26262a" }, svg);
    el("rect", { x: 150, y: 228, width: 700, height: 12, fill: "#3e2a1a" }, svg);
    for (let x = 160; x < 846; x += 22) el("circle", { cx: x, cy: 234, r: 5, fill: "#5d412a" }, svg);
    const dan = ["#2f6b5a", "#a8322a", "#2d4f7c", "#d8b04a"];
    for (let x = 200, k = 0; x < 800; x += 15, k++) el("rect", { x, y: 240, width: 15, height: 10, fill: dan[k % 4] }, svg);
    el("rect", { x: 440, y: 254, width: 120, height: 40, rx: 2, fill: "#5a1f14", stroke: "#c9a24a", "stroke-width": 2.5 }, svg);
    txt(svg, "棋院", { x: 500, y: 284, "font-size": 26, fill: "#f3dc9a", "letter-spacing": 8 });
    const doors = [];
    const a = el("a", { class: "hot", tabindex: 0, role: "button", "data-go": "enter", "aria-label": "미닫이를 열고 기원 안으로 들어가기" }, svg);
    el("rect", { x: 384, y: 300, width: 232, height: 156, fill: "#2a1d12" }, a);
    const gl = el("g", { class: "door-l" }, a), gr = el("g", { class: "door-r" }, a);
    leaf(gl, 388, 304, 112, 150); leaf(gr, 500, 304, 112, 150);
    el("rect", { class: "hl", x: 380, y: 296, width: 240, height: 164, rx: 3 }, a);
    doors.push([384, 300, 232, 156]);
    el("rect", { x: 440, y: 486, width: 120, height: 18, rx: 4, fill: "#8d8676" }, svg);
    [[462, "#f4f1ea"], [478, "#f4f1ea"], [516, "#2a2a2e"], [532, "#2a2a2e"]].forEach(([x, c]) => el("path", { d: `M${x} 486 q6 -8 12 0 q-6 3 -12 0z`, fill: c, stroke: "#6d6356", "stroke-width": .8 }, svg));
    el("rect", { x: 860, y: 500, width: 120, height: 14, fill: "#8d8676" }, svg);
    [[880, 470, 22], [920, 462, 28], [962, 474, 18]].forEach(([cx, cy, r]) => { el("ellipse", { cx, cy, rx: r, ry: r * 1.15, fill: "#5b3a24" }, svg); el("ellipse", { cx, cy: cy - r * 1.05, rx: r * .7, ry: r * .22, fill: "#3e2a1a" }, svg); });
    el("line", { x1: 318, y1: 250, x2: 318, y2: 268, stroke: "#3e2a1a", "stroke-width": 2 }, svg);
    el("rect", { x: 306, y: 268, width: 24, height: 14, fill: "#2d4f7c" }, svg);
    el("rect", { x: 306, y: 282, width: 24, height: 22, fill: "#a8322a", class: "lantern" }, svg);
    el("rect", { x: 306, y: 304, width: 24, height: 8, fill: "#2d4f7c" }, svg);
    const g = el("g", { class: "night", "pointer-events": "none" }, svg);
    el("rect", { y: 240, width: 1000, height: 360, fill: "#0a1030", opacity: .32, style: "mix-blend-mode:multiply" }, g);
    wins.concat(doors).forEach(([x, y, w, h]) => el("rect", { x: x + 4, y: y + 4, width: w - 8, height: h - 8, fill: "rgba(255,196,110,.42)" }, g));
    el("ellipse", { cx: 318, cy: 292, rx: 120, ry: 110, fill: "url(#scGlow)", class: "glow" }, g);
    el("ellipse", { cx: 500, cy: 470, rx: 260, ry: 60, fill: "url(#scGlow)", opacity: .55 }, g);
  }

  // ── 그림 장면(2026-12-05): 첫 화면 풍경과 같은 화풍의 그림(rooms/*.webp, 원본 app/assets/skins/) 위에 누르는 칸을 얹는다.
  //   자리는 그림을 1280×720 으로 본 좌표 [x, y, 너비, 높이]. 그림(16:9)은 viewBox 1000×600 에 높이를 맞추고 양옆을 33 씩 넘긴다.
  //   문: 현판 글은 그림 위에 쓰고, 문짝 두 쪽을 그림에서 오려 내 누르면 실제로 미닫이가 열린다.
  const PX = v => -33.33 + v * .8333, PY = v => v * .8333, PS = v => v * .8333;
  const PAINT = {
    hall: {
      img: "rooms/hall.webp",
      doors: [
        { hot: [86, 72, 306, 376], sign: [162, 75, 153, 48], leaves: [92, 142, 296, 302], label: "바둑왕", href: "baduk.html", aria: "바둑왕 방으로 들어가기" },
        { hot: [888, 72, 306, 376], sign: [963, 75, 153, 48], leaves: [894, 142, 296, 302], label: "장기왕", href: "janggi.html", aria: "장기왕 사랑방으로 들어가기", green: true }
      ],
      spots: [
        { go: "calendar", r: [468, 146, 82, 102], aria: "일력 — 연습 달력 보기", cal: [472, 154, 74, 90] },
        { go: "story", r: [572, 76, 130, 306], aria: "족자 — 그 시절(옛 신문 지면)으로" },
        { href: "library.html", r: [448, 260, 112, 196], aria: "서가 — 기보 서고로 들어가기" },
        { href: "masters.html", r: [728, 130, 72, 122], aria: "명인 액자 — 기사 전당으로 들어가기" },
        { href: "videos.html", r: [704, 246, 138, 214], aria: "텔레비전 — 영상실로 들어가기" },
        { go: "tsumego", r: [436, 486, 408, 144], aria: "바둑판 — 오늘의 사활 풀기" },
        { href: "hakwon.html", r: [0, 348, 162, 180], aria: "작은 컴퓨터 — 컴퓨터 학원으로 가기", tag: ["컴퓨터", 80, 500] },
        { href: "omok.html", r: [0, 552, 220, 116], aria: "작은 오목판 — 오목방으로 가기", tag: ["오목", 108, 632] },
        { href: "nori.html", r: [1072, 538, 208, 164], aria: "소반 위 화투와 엽전 — 별채 놀이판으로 가기", tag: ["놀이판", 1180, 660] }
      ],
      lamps: [[122, 382]]
    },
    baduk: {
      img: "rooms/baduk.webp",
      doors: [{ hot: [54, 94, 280, 398], sign: [118, 98, 150, 42], leaves: [62, 154, 266, 334], label: "대청", href: "index.html", aria: "대청으로 나가기" }],
      spots: [
        { go: "study", r: [348, 146, 206, 356], aria: "서가 — 서재(포석 · 정석 · 전투 · 끝내기 교재)" },
        { go: "masters", r: [776, 146, 218, 208], aria: "액자 — 기사 전당" },
        { go: "records", r: [874, 362, 156, 144], aria: "오동나무 함 — 기보 서고" },
        { go: "video", r: [1052, 258, 196, 254], aria: "텔레비전 — 영상실" },
        { go: "play", r: [452, 494, 386, 162], aria: "바둑판 — 대국실(AI 아마 1~2단)" },
        { go: "tsumego", r: [0, 518, 284, 200], aria: "서안 위 문제집 — 사활 방" }
      ],
      lamps: [[1097, 568]]
    },
    janggi: {
      img: "rooms/janggi.webp",
      doors: [{ hot: [32, 72, 280, 342], sign: [76, 76, 176, 44], leaves: [40, 134, 256, 278], label: "대청", href: "index.html", aria: "대청으로 나가기" }],
      spots: [
        { go: "bakbo", r: [372, 106, 96, 254], aria: "족자 — 박보 방(옛 장기 문제)" },
        { go: "video", r: [922, 236, 226, 218], aria: "라디오 — 영상실(장기 강좌)" },
        { go: "study", r: [1148, 262, 104, 64], aria: "책 더미 — 서재(장기 교재)" },
        { go: "grandpa", r: [474, 438, 332, 62], aria: "할아버지 방석 — 할아버지와 한 판" },
        { go: "taste", r: [434, 496, 408, 136], aria: "장기판 — 장기 맛보기(말 움직여 보기)" }
      ],
      lamps: [[322, 530]]
    },
    omok: {
      img: "rooms/omok.webp",
      doors: [{ hot: [74, 98, 284, 398], sign: [138, 103, 165, 42], leaves: [80, 164, 272, 328], label: "대청", href: "index.html", aria: "대청으로 나가기" }],
      spots: [
        { go: "study", r: [368, 174, 168, 328], aria: "서가 — 오목 교재(규칙 · 공격 · 방어 · 포석)" },
        { go: "play", r: [476, 498, 360, 194], aria: "오목판 — 대국실" },
        { go: "puzzle", r: [0, 502, 280, 218], aria: "서안 위 문제집 — 묘수풀이" }
      ],
      lamps: [[1215, 528]]
    },
    // 컴퓨터 학원(hakwon_scene.js 가 Scene.paintInto 로 부름) — 브라운관 화면 글은 그림 위에 살아 있게
    hakwon: {
      img: "rooms/hakwon.webp",
      doors: [{ hot: [54, 106, 270, 428], sign: [110, 113, 155, 36], leaves: [62, 166, 256, 362], label: "대청", href: "index.html", aria: "대청으로 나가기" }],
      signs: [{ r: [781, 170, 88, 52], label: "컴퓨터 학원", size: 12 }],
      spots: [
        { go: "hex", r: [390, 148, 374, 236], aria: "칠판 — 16진수 표" },
        { go: "card", r: [781, 236, 88, 116], aria: "수강증 — 받은 도장 보기" },
        { go: "study", r: [938, 148, 270, 390], aria: "책꽂이 — 기계어 교재" },
        { go: "lab", r: [424, 388, 188, 132], aria: "학원 컴퓨터 — 실습실에 앉기", screen: [476, 403, 92, 64, "#5dff8f", ["*** HB-8 ***", "READY.", "*2000G", "HELLO!"]] },
        { go: "disks", r: [638, 434, 104, 84], aria: "디스켓 상자 — 예제와 내 프로그램" },
        { go: "bot", r: [764, 410, 142, 108], aria: "옆 자리 컴퓨터 — 내 봇 겨루기", screen: [797, 424, 62, 46, "#ffb84a", ["BOT 1:0", "> RUN"]] },
        { go: "story", r: [1004, 552, 192, 98], aria: "묵은 컴퓨터 잡지 — 그 시절 지면" }
      ],
      lamps: []
    }
  };
  function painted(svg, kind) {
    const P = PAINT[kind], lamps = [], doors = [];
    svg.classList.add("painted");
    const defs = el("defs", {}, svg);
    defs.innerHTML =
      '<radialGradient id="scGlow" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="rgba(255,190,100,.85)"/><stop offset=".5" stop-color="rgba(255,170,80,.35)"/><stop offset="1" stop-color="rgba(255,170,80,0)"/></radialGradient>' +
      '<radialGradient id="scVignette" cx=".5" cy=".55" r=".75"><stop offset=".6" stop-color="rgba(20,12,6,0)"/><stop offset="1" stop-color="rgba(20,12,6,.42)"/></radialGradient>' +
      '<radialGradient id="scFlame" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="rgba(255,226,160,.55)"/><stop offset="1" stop-color="rgba(255,200,120,0)"/></radialGradient>' +
      '<linearGradient id="scBeyond" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a2614"/><stop offset=".6" stop-color="#6b4626"/><stop offset="1" stop-color="#2a1a0d"/></linearGradient>';
    const pic = a => el("image", Object.assign({ href: P.img, x: -33.33, y: 0, width: 1066.67, height: 600, preserveAspectRatio: "none" }, a));
    svg.appendChild(pic({ class: "paint-bg" }));
    const R = (r, cls) => ({ x: PX(r[0]), y: PY(r[1]), width: PS(r[2]), height: PS(r[3]), class: cls });
    // 문: 열린 틈(안쪽 방) · 문짝 두 쪽(그림 오려 냄) · 현판 글
    P.doors.forEach((d, i) => {
      const a = el("a", { class: "hot door", tabindex: 0, role: "link", "data-href": d.href, "aria-label": d.aria }, svg);
      const [lx, ly, lw, lh] = d.leaves, half = lw / 2;
      el("rect", { x: PX(lx), y: PY(ly), width: PS(lw), height: PS(lh), fill: "url(#scBeyond)" }, a);
      [["door-l", lx], ["door-r", lx + half]].forEach(([cls, x0]) => {
        const id = "scLeaf" + kind + i + cls;
        el("clipPath", { id }, defs).appendChild(el("rect", { x: PX(x0), y: PY(ly), width: PS(half), height: PS(lh) }));
        const g = el("g", { class: cls }, a);
        g.appendChild(pic({ "clip-path": `url(#${id})` }));
      });
      const [sx, sy, sw, sh] = d.sign;
      txt(a, d.label, { x: PX(sx + sw / 2), y: PY(sy + sh / 2) + 7, "font-size": 19, fill: "#f3dc9a", "letter-spacing": 4, class: "paint-sign" });
      el("rect", Object.assign(R(d.hot, "hl"), { rx: 8 }), a);
      doors.push([PX(lx), PY(ly), PS(lw), PS(lh)]);
    });
    (P.signs || []).forEach(g => { const [sx, sy, sw, sh] = g.r; txt(svg, g.label, { x: PX(sx + sw / 2), y: PY(sy + sh / 2) + (g.size || 19) * .36, "font-size": g.size || 19, fill: "#f3dc9a", "letter-spacing": 1, class: "paint-sign", "pointer-events": "none" }); });
    // 물건
    P.spots.forEach(s => {
      const a = el("a", s.href ? { class: "hot", tabindex: 0, role: "link", "data-href": s.href, "aria-label": s.aria }
                              : { class: "hot", tabindex: 0, role: "button", "data-go": s.go, "aria-label": s.aria }, svg);
      el("rect", Object.assign(R(s.r, "hit"), { fill: "transparent" }), a);
      if (s.cal) { // 그림의 달력 위에 오늘 날짜 한 장(일력)
        const [cx, cy, cw, ch] = s.cal, d = new Date(), X = PX(cx), Y = PY(cy), W = PS(cw), H = PS(ch);
        el("rect", { x: X, y: Y, width: W, height: H, fill: "#f1ebdc", stroke: "rgba(90,60,30,.35)" }, a);
        el("rect", { x: X, y: Y, width: W, height: H * .2, fill: "#a8322a" }, a);
        txt(a, (d.getMonth() + 1) + "월", { x: X + W / 2, y: Y + H * .155, "font-size": 10, fill: "#fff", "font-family": "Gowun Batang, serif" });
        txt(a, String(d.getDate()), { x: X + W / 2, y: Y + H * .74, "font-size": 32, fill: d.getDay() === 0 ? "#a8322a" : "#2a241c" });
        txt(a, "일월화수목금토"[d.getDay()] + "요일", { x: X + W / 2, y: Y + H * .93, "font-size": 8, fill: "#6b5a44", "font-family": "Gowun Batang, serif" });
      }
      if (s.screen) { // 브라운관 화면 — 그림의 화면 위에 글과 깜빡이는 커서
        const [sx, sy, sw, sh, col, lines] = s.screen, X = PX(sx), Y = PY(sy), W = PS(sw), H = PS(sh);
        el("rect", { x: X, y: Y, width: W, height: H, rx: 5, fill: "#04160b", opacity: .92 }, a);
        const fs = Math.min(9, H / (lines.length + 1.6));
        lines.forEach((t, i) => txt(a, t, { x: X + 5, y: Y + fs * 1.35 * (i + 1), "font-size": fs, fill: col, "text-anchor": "start", "font-family": "Consolas, monospace" }));
        const cur = el("rect", { x: X + 5, y: Y + fs * 1.35 * lines.length + 3, width: fs * .6, height: fs, fill: col }, a);
        el("animate", { attributeName: "opacity", values: "1;1;0;0", dur: "1.1s", repeatCount: "indefinite" }, cur);
        el("rect", { x: X, y: Y, width: W, height: H, rx: 5, fill: "none", stroke: col, "stroke-opacity": .25, class: "paint-crt" }, a);
      }
      if (s.tag) { // 작은 나무 팻말
        const [t, tx, ty] = s.tag, w = 18 + t.length * 15;
        el("rect", { x: PX(tx) - w / 2, y: PY(ty) - 12, width: w, height: 24, rx: 3, fill: "rgba(70,24,14,.88)", stroke: "#c9a24a", "stroke-width": 1.5, class: "paint-tag" }, a);
        txt(a, t, { x: PX(tx), y: PY(ty) + 5, "font-size": 14, fill: "#f3dc9a", "letter-spacing": 2 });
      }
      el("rect", Object.assign(R(s.r, "hl"), { rx: 8 }), a);
    });
    // 등잔 불빛이 낮에도 살짝 일렁이고, 햇살 속 먼지가 떠다닌다
    P.lamps.forEach(([x, y]) => {
      el("ellipse", { cx: PX(x), cy: PY(y), rx: 38, ry: 46, fill: "url(#scFlame)", class: "paint-flame", "pointer-events": "none" }, svg);
      lamps.push([PX(x), PY(y)]);
    });
    const dust = el("g", { class: "paint-dust", "pointer-events": "none" }, svg);
    for (let i = 0; i < 26; i++) {
      const c = el("circle", { cx: 80 + Math.random() * 840, cy: 120 + Math.random() * 380, r: .8 + Math.random() * 1.6, fill: "#ffe9bd" }, dust);
      c.style.animationDelay = (-Math.random() * 18).toFixed(1) + "s"; c.style.animationDuration = (12 + Math.random() * 10).toFixed(1) + "s";
    }
    vignette(svg);
    night(svg, lamps, doors);
  }

  const BUILD = { hall, baduk, janggi, omok, outside };
  const LABEL = { hall: "기원 대청", baduk: "바둑왕 바둑방", janggi: "장기왕 사랑방", omok: "오목방", outside: "기원 앞마당" };

  window.Scene = {
    // 다른 장면 모듈(hakwon_scene.js)이 그림 장면만 빌려 쓴다 — 있으면 true
    paintInto(svg, kind) {
      if (!PAINT[kind]) return false;
      svg.setAttribute("viewBox", "-33.33 0 1066.67 600");
      painted(svg, kind); return true;
    },
    mount(box, kind, actions) {
      if (typeof kind === "object") { actions = kind; kind = "hall"; }
      const svg = el("svg", { viewBox: "0 0 1000 600", role: "group", "aria-label": LABEL[kind] + " — 문과 방 안 물건을 눌러 보세요" });
      const scroller = box.closest(".stage") || box;   // 옆으로 미는 상자
      if (kind === "outside") {
        // 앞마당은 화면을 가득 채운다. 세로로 긴 휴대폰에서는 가운데(현판 · 미닫이)를 중심으로 자른다
        svg.setAttribute("preserveAspectRatio", "xMidYMid slice");
        const fit = () => { const r = box.getBoundingClientRect(); svg.setAttribute("viewBox", r.width / Math.max(1, r.height) < .9 ? "250 40 500 560" : "0 0 1000 600"); };
        fit(); window.addEventListener("resize", fit);
      } else {
        // 장면이 화면을 채운다(.stage, 2026-11-28) — 넓은 화면은 위아래를 조금 잘라 가로를 채우고, 세로로 긴 휴대폰은 옆으로 밀어 둘러본다(처음엔 가운데)
        if (scroller !== box) svg.setAttribute("preserveAspectRatio", "xMidYMid slice");
        const centre = () => { if (scroller.scrollWidth > scroller.clientWidth + 4) scroller.scrollLeft = (scroller.scrollWidth - scroller.clientWidth) / 2; };
        requestAnimationFrame(centre); window.addEventListener("resize", centre);
      }
      if (PAINT[kind]) svg.setAttribute("viewBox", "-33.33 0 1066.67 600");   // 그림 장면은 그림 폭(16:9) 그대로
      box.appendChild(svg); (PAINT[kind] ? painted : BUILD[kind])(svg, kind);
      const tip = document.createElement("div"); tip.className = "tip"; box.appendChild(tip);
      const toast = document.createElement("div"); toast.className = "toast"; toast.setAttribute("role", "status"); box.appendChild(toast);
      let toastT;
      const say = s => {
        toast.textContent = s; toast.style.left = (scroller.scrollLeft + scroller.clientWidth / 2) + "px";
        toast.classList.add("show"); clearTimeout(toastT); toastT = setTimeout(() => toast.classList.remove("show"), 3200);
      };
      svg.querySelectorAll(".hot").forEach(a => {
        const go = () => {
          const href = a.dataset.href, k = a.dataset.go;
          if (href) {
            const reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
            if (reduce) { location.href = href; return; }
            // 미닫이가 열리고, 그 문 쪽으로 걸어 들어가듯 다가가며 어두워진다
            a.classList.add("opening");
            const r = a.querySelector(".hl").getBoundingClientRect(), b = box.getBoundingClientRect();
            box.style.transformOrigin = `${r.left + r.width / 2 - b.left}px ${r.top + r.height * .6 - b.top}px`;
            setTimeout(() => box.classList.add("walking"), 380);
            try { sessionStorage.setItem("bj.walk", "1"); } catch (e) {}
            setTimeout(() => { location.href = href; }, 1050);
          } else if (k === "enter") {
            const reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
            a.classList.add("opening");
            const r = a.querySelector(".hl").getBoundingClientRect(), b = box.getBoundingClientRect();
            box.style.transformOrigin = `${r.left + r.width / 2 - b.left}px ${r.top + r.height * .55 - b.top}px`;
            if (!reduce) setTimeout(() => box.classList.add("walking"), 380);
            setTimeout(() => actions.enter && actions.enter(), reduce ? 0 : 1000);
          } else {
            const act = actions && actions[k];
            if (typeof act === "function") act(); else if (act) say(act);
          }
        };
        a.addEventListener("click", go);
        a.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go(); } });
        const show = () => {
          const r = a.querySelector(".hl").getBoundingClientRect(), b = box.getBoundingClientRect();
          tip.textContent = a.getAttribute("aria-label");
          const cx = r.left + r.width / 2 - b.left + (scroller === box ? box.scrollLeft : 0); // 장면 안에서의 가운데
          const vl = scroller === box ? box.scrollLeft : scroller.scrollLeft, vw = scroller.clientWidth; // 보이는 폭 안에 머물게
          const hw = tip.offsetWidth / 2 + 8; tip.style.left = Math.min(Math.max(cx, vl + hw), vl + vw - hw) + "px"; tip.style.top = Math.max(r.top - b.top, 34) + "px";
          tip.classList.add("show");
        };
        a.addEventListener("pointerenter", show); a.addEventListener("focus", show);
        a.addEventListener("pointerleave", () => tip.classList.remove("show"));
        a.addEventListener("blur", () => tip.classList.remove("show"));
      });
    }
  };
})();

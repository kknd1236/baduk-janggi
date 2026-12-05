/* 컴퓨터 학원 방 장면 — 종이 · 먹 · 나무 방에 80년대 학원의 물건(브라운관 · 디스켓 상자 · 16진수 칠판 · 수강증 · 잡지 더미).
 * HKScene.mount(상자, { 열쇠: 함수 }) — 열쇠: lab · disks · bot · hex · card · study · story. data-href="index.html" 은 대청 문.
 * 누르기 모양(.hot .hl .tip)은 hall.css 의 장면 규칙을 그대로 쓴다. */
(function () {
  "use strict";
  const NS = "http://www.w3.org/2000/svg";
  const el = (n, a, parent) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); if (parent) parent.appendChild(e); return e; };
  const txt = (parent, s, a) => { const t = el("text", Object.assign({ "text-anchor": "middle", "font-family": "Song Myung, Gowun Batang, serif" }, a), parent); t.textContent = s; return t; };
  const mono = (parent, s, a) => txt(parent, s, Object.assign({ "font-family": "Consolas, monospace" }, a));
  const rect = (g, x, y, w, h, fill, more) => el("rect", Object.assign({ x, y, width: w, height: h, fill }, more || {}), g);

  function build(svg) {
    const defs = el("defs", {}, svg);
    defs.innerHTML = '<linearGradient id="hkFloor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9c7040"/><stop offset="1" stop-color="#c79a60"/></linearGradient>' +
      '<linearGradient id="hkWall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e6d9bb"/><stop offset="1" stop-color="#f1e7cf"/></linearGradient>' +
      '<radialGradient id="hkGlow" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="rgba(120,255,160,.35)"/><stop offset="1" stop-color="rgba(120,255,160,0)"/></radialGradient>' +
      '<radialGradient id="hkVig" cx=".5" cy=".55" r=".75"><stop offset=".55" stop-color="rgba(30,18,8,0)"/><stop offset="1" stop-color="rgba(30,18,8,.4)"/></radialGradient>';
    rect(svg, 0, 0, 1000, 64, "#3e2a1a");
    rect(svg, 0, 62, 1000, 14, "#2f6b5a");
    rect(svg, 0, 76, 1000, 332, "url(#hkWall)");
    rect(svg, 0, 76, 1000, 12, "#6b4a2b");
    rect(svg, 0, 408, 1000, 192, "url(#hkFloor)");
    for (let k = -12; k <= 12; k++) el("line", { x1: 500 + k * 46, y1: 408, x2: 500 + k * 92, y2: 600, stroke: "rgba(70,45,20,.35)" }, svg);
    [14, 262, 712, 960].forEach(x => rect(svg, x, 62, 24, 360, "#5f4128", { stroke: "#3e2a1a" }));
    // 형광등
    rect(svg, 400, 80, 200, 9, "#fbfdf6", { rx: 4, stroke: "#b9b2a4" });

    const hot = (key, aria) => el("a", { class: "hot", tabindex: 0, role: "button", "data-go": key, "aria-label": aria }, svg);
    const hl = (g, x, y, w, h) => rect(g, x, y, w, h, "none", { class: "hl" });

    // 대청으로 나가는 미닫이
    const door = el("a", { class: "hot", tabindex: 0, role: "link", "data-href": "index.html", "aria-label": "대청으로 나가기" }, svg);
    rect(door, 54, 132, 190, 276, "#2a1d12");
    [58, 150].forEach(x => {
      rect(door, x, 136, 90, 270, "#f4ecd8", { stroke: "#6b4a2b", "stroke-width": 4 });
      for (let s = x + 10; s < x + 86; s += 10) el("line", { x1: s, y1: 138, x2: s, y2: 404, stroke: "#8a643f", "stroke-width": 1.3 }, door);
      [170, 180, 276, 286, 368, 378].forEach(y => el("line", { x1: x + 2, y1: y, x2: x + 88, y2: y, stroke: "#8a643f", "stroke-width": 1.5 }, door));
    });
    rect(door, 98, 96, 100, 30, "#3e2a1a", { rx: 2, stroke: "#c9a24a", "stroke-width": 2 });
    txt(door, "대청", { x: 148, y: 117, "font-size": 18, fill: "#f3dc9a", "letter-spacing": 4 });
    hl(door, 54, 92, 190, 316);

    // 칠판: 16진수 표
    const bd = hot("hex", "칠판 — 16진수 표");
    rect(bd, 306, 102, 252, 170, "#8a5a30", { rx: 3 });
    rect(bd, 314, 110, 236, 154, "#24433a");
    txt(bd, "16진수", { x: 432, y: 130, "font-size": 16, fill: "#f1efe2" });
    for (let i = 0; i < 16; i++) {
      const x = 330 + Math.floor(i / 8) * 116, y = 150 + (i % 8) * 14.5;
      mono(bd, `${i.toString(16).toUpperCase()}  ${i.toString(2).padStart(4, "0")}  ${String(i).padStart(2, " ")}`, { x: x + 46, y, "font-size": 11.5, fill: "#e9f0e4", "xml:space": "preserve" });
    }
    rect(bd, 330, 272, 200, 5, "#c79a60");
    rect(bd, 470, 266, 22, 7, "#f6f4ea", { rx: 2 });
    hl(bd, 302, 98, 260, 182);

    // 현판
    rect(svg, 590, 96, 112, 46, "#5a1f14", { rx: 2, stroke: "#c9a24a", "stroke-width": 2 });
    txt(svg, "컴퓨터 학원", { x: 646, y: 125, "font-size": 18, fill: "#f3dc9a", "letter-spacing": 1 });

    // 수강증
    const cd = hot("card", "수강증 — 받은 도장 보기");
    el("circle", { cx: 646, cy: 165, r: 3, fill: "#4a3220" }, cd);
    rect(cd, 602, 172, 88, 112, "#fbf7ee", { stroke: "#8a6a3a", "stroke-width": 2 });
    txt(cd, "受講證", { x: 646, y: 194, "font-size": 15, fill: "#2a241c" });
    for (let i = 0; i < 9; i++) el("circle", { cx: 620 + (i % 3) * 26, cy: 216 + Math.floor(i / 3) * 24, r: 9, fill: "none", stroke: "#b9a57f", "stroke-dasharray": "3 2" }, cd);
    el("circle", { cx: 620, cy: 216, r: 9, fill: "none", stroke: "#b8322a", "stroke-width": 2.5 }, cd);
    txt(cd, "印", { x: 620, y: 221, "font-size": 12, fill: "#b8322a" });
    hl(cd, 598, 160, 96, 128);

    // 책장: 교재
    const sh = hot("study", "책꽂이 — 기계어 교재");
    rect(sh, 744, 168, 196, 236, "#5d412a", { stroke: "#3e2a1a", "stroke-width": 3 });
    const col = ["#2d3f63", "#7a2a24", "#2f6b5a", "#c9a24a", "#3b3630", "#8a6a3a"];
    [214, 284, 354].forEach((y, r) => {
      rect(sh, 748, y + 36, 188, 6, "#3e2a1a");
      for (let x = 754, k = r * 2 + 1; x < 920; k++) { const w = 11 + (k * 5) % 9; rect(sh, x, y - 16 + (k % 3) * 4, w, 52 - (k % 3) * 4, col[k % 6]); x += w + 2; }
    });
    rect(sh, 806, 176, 72, 18, "#f2e8d0");
    txt(sh, "기계어 교본", { x: 842, y: 190, "font-size": 12, fill: "#2a241c" });
    hl(sh, 740, 164, 204, 244);

    // 긴 책상
    rect(svg, 250, 418, 470, 16, "#a8773e", { stroke: "#5d3d20" });
    [262, 694].forEach(x => rect(svg, x, 434, 14, 110, "#6b4a2b"));

    // 컴퓨터(브라운관 + 본체 자판)
    const pc = hot("lab", "학원 컴퓨터 — 실습실에 앉기");
    el("ellipse", { cx: 420, cy: 340, rx: 120, ry: 90, fill: "url(#hkGlow)" }, pc);
    rect(pc, 340, 292, 160, 120, "#d8cbae", { rx: 10, stroke: "#7d6c4c", "stroke-width": 2 });
    rect(pc, 354, 304, 132, 92, "#04160b", { rx: 9, stroke: "#2b2721", "stroke-width": 4 });
    ["*** HB-8 ***", "READY.", "*2000G", "HELLO!"].forEach((s, i) => mono(pc, s, { x: 364, y: 322 + i * 18, "font-size": 12.5, fill: "#5dff8f", "text-anchor": "start" }));
    const cur = rect(pc, 364, 380, 8, 12, "#5dff8f");
    el("animate", { attributeName: "opacity", values: "1;1;0;0", dur: "1.1s", repeatCount: "indefinite" }, cur);
    rect(pc, 400, 412, 40, 6, "#b9a885");
    el("polygon", { points: "330,428 510,428 528,468 312,468", fill: "#cfc0a0", stroke: "#7d6c4c", "stroke-width": 2 }, pc);
    for (let r = 0; r < 3; r++) for (let i = 0; i < 12; i++) rect(pc, 337 + i * 14 - r * 4, 434 + r * 10, 11, 7, "#4a4438", { rx: 1 });
    rect(pc, 374, 462, 86, 5, "#4a4438", { rx: 1 });
    hl(pc, 308, 286, 224, 186);

    // 디스켓 상자
    const fd = hot("disks", "디스켓 상자 — 예제와 내 프로그램");
    [0, 1, 2, 3, 4].forEach(i => { rect(fd, 566 + i * 4, 372 - i * 2, 56, 50, ["#24242c", "#2f2f38"][i % 2], { rx: 2 }); });
    rect(fd, 588, 372, 44, 18, "#f2e8d0"); txt(fd, "예제", { x: 610, y: 386, "font-size": 12, fill: "#2a241c" });
    el("polygon", { points: "552,394 650,394 640,440 562,440", fill: "#8a5a30", stroke: "#4a2c14", "stroke-width": 2 }, fd);
    txt(fd, "디스켓", { x: 601, y: 424, "font-size": 15, fill: "#f3dc9a" });
    hl(fd, 548, 356, 108, 88);

    // 두 번째 컴퓨터: 봇 겨루기
    const bt = hot("bot", "옆 자리 컴퓨터 — 내 봇 겨루기");
    rect(bt, 664, 340, 86, 70, "#bfb59c", { rx: 7, stroke: "#6e6248", "stroke-width": 2 });
    rect(bt, 672, 348, 70, 52, "#170d02", { rx: 5 });
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) el("circle", { cx: 690 + i * 11, cy: 357 + j * 11, r: 3.6, fill: (i + j) % 3 ? "none" : "#ffb84a", stroke: "#ffb84a", "stroke-width": 1 }, bt);
    rect(bt, 672, 410, 70, 10, "#a89c80");
    hl(bt, 660, 336, 94, 88);

    // 잡지 더미: 그 시절
    const mg = hot("story", "묵은 컴퓨터 잡지 — 그 시절 지면");
    [0, 1, 2, 3].forEach(i => rect(mg, 776 + (i % 2) * 8, 524 - i * 13, 128, 13, ["#2d4f7c", "#e9dfc6", "#7a2a24", "#efe6d2"][i], { stroke: "#4a3220" }));
    rect(mg, 792, 462, 104, 22, "#efe6d2", { stroke: "#4a3220" });
    txt(mg, "그 시절 電算新報", { x: 844, y: 478, "font-size": 12, fill: "#2a241c" });
    hl(mg, 770, 458, 142, 84);
    // 방석
    el("ellipse", { cx: 420, cy: 540, rx: 80, ry: 20, fill: "#7a2a24" }, svg);
    el("ellipse", { cx: 160, cy: 548, rx: 66, ry: 17, fill: "#2d3f63" }, svg);
    rect(svg, 0, 0, 1000, 600, "url(#hkVig)", { "pointer-events": "none" });
    const night = el("g", { class: "night", "pointer-events": "none" }, svg);
    rect(night, 0, 0, 1000, 600, "#0a1030", { opacity: .36 });
    el("ellipse", { cx: 420, cy: 350, rx: 200, ry: 150, fill: "url(#hkGlow)" }, night);
    el("ellipse", { cx: 500, cy: 90, rx: 240, ry: 60, fill: "rgba(235,245,255,.22)" }, night);
  }

  function mount(box, actions) {
    const svg = el("svg", { viewBox: "0 0 1000 600", role: "group", "aria-label": "컴퓨터 학원 — 문과 방 안 물건을 눌러 봐" });
    const scroller = box.closest(".stage") || box;
    if (scroller !== box) svg.setAttribute("preserveAspectRatio", "xMidYMid slice");
    const centre = () => { if (scroller.scrollWidth > scroller.clientWidth + 4) scroller.scrollLeft = (scroller.scrollWidth - scroller.clientWidth) * .4; };
    requestAnimationFrame(centre); window.addEventListener("resize", centre);
    box.appendChild(svg);
    // 그림 장면(2026-12-05, scene.js PAINT.hakwon) — scene.js 가 없으면 예전 그리기
    if (!(window.Scene && Scene.paintInto && Scene.paintInto(svg, "hakwon"))) build(svg);
    const tip = document.createElement("div"); tip.className = "tip"; box.appendChild(tip);
    svg.querySelectorAll(".hot").forEach(a => {
      const go = () => { if (a.dataset.href) location.href = a.dataset.href; else if (actions[a.dataset.go]) actions[a.dataset.go](); };
      a.addEventListener("click", go);
      a.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go(); } });
      const show = () => {
        const r = a.querySelector(".hl").getBoundingClientRect(), b = box.getBoundingClientRect();
        tip.textContent = a.getAttribute("aria-label");
        const cx = r.left + r.width / 2 - b.left, hw = tip.offsetWidth / 2 + 8, vl = scroller.scrollLeft;
        tip.style.left = Math.min(Math.max(cx, vl + hw), vl + scroller.clientWidth - hw) + "px"; tip.style.top = Math.max(r.top - b.top, 34) + "px";
        tip.classList.add("show");
      };
      a.addEventListener("pointerenter", show); a.addEventListener("focus", show);
      a.addEventListener("pointerleave", () => tip.classList.remove("show"));
      a.addEventListener("blur", () => tip.classList.remove("show"));
    });
  }
  window.HKScene = { mount };
})();

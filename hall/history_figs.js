/* 「그 시절」 지면의 카드 · 화투 · 오목판 그림 — nori_history.html · omok_history.html 이 history_paper.js 와 함께 씀.
   자료의 body(또는 퀴즈 fig)에 아래 객체를 넣으면 그 자리에 그림이 들어간다.
     { cards: [["이름표", "J♣ 9♣"], …], cap }            서양 카드 줄. "??" 는 엎은 패
     { hwa:   [["이름표", "m01g m01t …"], …], cap }       화투 줄(hwatu.js 의 패 id)
     { omok:  "H8 H9 J9", marks: { G7: "A" }, line: ["F8","J8"], cap }   15×15 판. 순서대로 흑 · 백, 번호를 매김
     { black: "F8 G8", white: "E8", marks, cap }          같은 판에 돌만 놓기(번호 없음)
   카드는 여기서 직접 그린다(그림 파일 없음). 좌표는 렌주 표기(A~P 에서 I 를 뺌, 아래가 1). */
(function () {
  "use strict";
  const NS = "http://www.w3.org/2000/svg";
  function s(tag, at, ...kids) {
    const e = document.createElementNS(NS, tag);
    for (const k in at) e.setAttribute(k, at[k]);
    kids.forEach(k => e.append(k));
    return e;
  }
  function h(tag, cls, ...kids) { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids); return e; }

  // ── 서양 카드 ──
  const SUIT = { "♠": "스페이드", "♥": "하트", "♦": "다이아", "♣": "클로버" };
  function card(t) {
    const down = t === "??";
    const suit = t.slice(-1), rank = t.slice(0, -1), red = suit === "♥" || suit === "♦";
    const svg = s("svg", { class: "hs-card", viewBox: "0 0 40 58", role: "img", "aria-label": down ? "엎은 패" : SUIT[suit] + " " + rank });
    svg.append(s("rect", { x: .75, y: .75, width: 38.5, height: 56.5, rx: 4, fill: down ? "#8e2219" : "#fffdf7", stroke: "#4a4339", "stroke-width": 1.5 }));
    if (down) { svg.append(s("rect", { x: 5, y: 5, width: 30, height: 48, rx: 2, fill: "none", stroke: "#f3dc9a", "stroke-width": 1.2 })); return svg; }
    const color = red ? "#b3261e" : "#161310";
    svg.append(s("text", { x: 20, y: 25, "font-size": rank.length > 1 ? 19 : 21, "font-weight": 700, "text-anchor": "middle", fill: color, "font-family": "Georgia, serif" }, rank));
    svg.append(s("text", { x: 20, y: 49, "font-size": 21, "text-anchor": "middle", fill: color, "font-family": "'Segoe UI Symbol', serif" }, suit + "︎"));
    return svg;
  }
  function rows(list, make) {
    return list.map(([label, items]) => h("div", "hs-cardrow", h("span", "hs-cardlabel", label), h("span", "hs-cards", ...items.split(/\s+/).map(make))));
  }
  function hwa(id) {
    const H = window.Hwatu, c = H && H.byId(id);
    const e = h("span", "hs-hwa");
    if (c) { e.innerHTML = H.svg(c); e.setAttribute("role", "img"); e.setAttribute("aria-label", c.name); }
    return e;
  }

  // ── 오목판 ──
  const COL = "ABCDEFGHJKLMNOP";
  function omok(d) {
    const C = 22, M = 22, W = M * 2 + C * 14;
    const xy = n => [M + COL.indexOf(n[0]) * C, M + (15 - +n.slice(1)) * C];
    const list = t => String(t || "").split(/\s+/).filter(Boolean);
    // [자리, 흑인가, 번호]
    const stones = d.omok != null ? list(d.omok).map((n, i) => [n, i % 2 === 0, i + 1]) : [...list(d.black).map(n => [n, true]), ...list(d.white).map(n => [n, false])];
    const svg = s("svg", { viewBox: `0 0 ${W} ${W}`, role: "img", "aria-label": d.cap || "오목판 그림" });
    svg.append(s("rect", { x: 0, y: 0, width: W, height: W, rx: 4, fill: "var(--hs-board)" }));
    const g = s("g", { stroke: "var(--hs-board-line)", "stroke-width": 1 });
    for (let i = 0; i < 15; i++) {
      g.append(s("line", { x1: M, y1: M + i * C, x2: M + 14 * C, y2: M + i * C }));
      g.append(s("line", { x1: M + i * C, y1: M, x2: M + i * C, y2: M + 14 * C }));
    }
    svg.append(g);
    ["H8", "D4", "D12", "M4", "M12"].forEach(n => { const [x, y] = xy(n); svg.append(s("circle", { cx: x, cy: y, r: 3, fill: "var(--hs-board-line)" })); });
    for (let i = 0; i < 15; i++) {
      svg.append(s("text", { x: M + i * C, y: 10, "font-size": 9, "text-anchor": "middle", fill: "var(--hs-board-line)" }, COL[i]));
      svg.append(s("text", { x: 7, y: M + i * C + 3, "font-size": 9, "text-anchor": "middle", fill: "var(--hs-board-line)" }, String(15 - i)));
    }
    stones.forEach(([n, black, no]) => {
      const [x, y] = xy(n);
      svg.append(s("circle", { cx: x, cy: y, r: 10, fill: black ? "#161310" : "#fbf8f1", stroke: "#161310", "stroke-width": black ? 0 : 1 }));
      if (no) svg.append(s("text", { x, y: y + 3.8, "font-size": 10.5, "font-weight": 700, "text-anchor": "middle", fill: black ? "#fbf8f1" : "#161310" }, String(no)));
    });
    if (d.line) { const [a, b] = d.line.map(xy); svg.append(s("line", { x1: a[0], y1: a[1], x2: b[0], y2: b[1], stroke: "#c0281e", "stroke-width": 3, "stroke-linecap": "round", opacity: .8 })); }
    for (const n in d.marks || {}) {
      const [x, y] = xy(n);
      svg.append(s("rect", { x: x - 9, y: y - 9, width: 18, height: 18, rx: 3, fill: "#fbf8f1", stroke: "#c0281e", "stroke-width": 1.6 }));
      svg.append(s("text", { x, y: y + 4.5, "font-size": 12, "font-weight": 700, "text-anchor": "middle", fill: "#8e2219" }, d.marks[n]));
    }
    return svg;
  }

  window.PAPER_FIG = function (d) {
    const fig = h("figure", "hs-board");
    if (d.omok != null || d.black != null) fig.append(omok(d));
    else if (d.cards) fig.append(...rows(d.cards, card));
    else if (d.hwa) fig.append(...rows(d.hwa, hwa));
    else return null;
    if (d.cap) {
      const c = h("figcaption");
      String(d.cap).split(/(\*\*[^*]+\*\*)/).forEach(x => c.append(/^\*\*.*\*\*$/.test(x) ? h("b", null, x.slice(2, -2)) : x));
      fig.append(c);
    }
    return fig;
  };
})();

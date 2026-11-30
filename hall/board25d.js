/* 대국실 판 보기 — 평면 / 입체(2.5D). 바둑 · 장기 대국실만 쓴다(사활 · 박보 · 서고는 늘 평면).
   설정 localStorage "bj.board.view" = "2d"(기본) | "25d" — 놀이판의 bj.nori.view 와 따로. <html data-board-view> 로 board25d.css 가 판을 눕힌다.
   누른 자리: 바둑은 교차점마다 투명 칸(data-i)을 덮어 브라우저가 기울어진 그대로 맞혀 주게 하고, 장기는 원래 말 · 점이 저마다 눌린다. */
(function (root) {
  "use strict";
  const KEY = "bj.board.view", NS = "http://www.w3.org/2000/svg";
  const read = () => { try { const v = localStorage.getItem(KEY); return v && v.replace(/"/g, "") === "25d" ? "25d" : "2d"; } catch (e) { return "2d"; } };
  let view = read();
  const on = () => view === "25d";
  const apply = () => { document.documentElement.dataset.boardView = view; };
  apply();

  // 눕힌 만큼 위에 생기는 빈 자리를 당겨 메운다. 눈 거리 = 판 너비의 2.4배(너비가 달라도 같은 모양).
  const P = 2.4, seen = new WeakSet();
  const tiltOf = () => root.matchMedia("(max-width: 520px)").matches ? 13 : root.matchMedia("(max-height: 500px)").matches ? 16 : 22;
  function size(svg) {
    const w = svg.clientWidth, h = svg.clientHeight;
    if (!on() || !w || !h) { svg.style.transform = svg.style.marginTop = svg.style.marginBottom = ""; return; }
    const deg = tiltOf(), t = deg * Math.PI / 180, d = P * w, s = d / (d + h * Math.sin(t));
    svg.style.transform = `perspective(${d.toFixed(0)}px) rotateX(${deg}deg)`;
    svg.style.marginTop = -Math.max(0, h * (1 - Math.cos(t) * s) - 4).toFixed(1) + "px";
    svg.style.marginBottom = "18px"; // 옆면 · 그림자 자리
  }
  const boards = new Set();
  function fit(svg) {
    if (!seen.has(svg)) {
      seen.add(svg); boards.add(svg);
      if (root.ResizeObserver) new ResizeObserver(() => size(svg)).observe(svg);
    }
    size(svg);
  }
  root.addEventListener("resize", () => boards.forEach(b => b.isConnected ? size(b) : boards.delete(b)));

  function set(v) {
    view = v === "25d" ? "25d" : "2d";
    try { localStorage.setItem(KEY, view); } catch (e) {}
    apply(); boards.forEach(size);
  }
  // 바둑: 판을 다 그린 뒤 맨 위에 교차점 칸을 덮는다(입체일 때만)
  function hits(svg, N, pad, cell) {
    fit(svg);
    if (!on()) return;
    const g = document.createElementNS(NS, "g"); g.setAttribute("class", "b25-hits");
    for (let i = 0; i < N * N; i++) {
      const r = document.createElementNS(NS, "rect");
      r.setAttribute("x", pad + (i % N) * cell - cell / 2); r.setAttribute("y", pad + ((i / N) | 0) * cell - cell / 2);
      r.setAttribute("width", cell); r.setAttribute("height", cell); r.setAttribute("fill", "transparent"); r.setAttribute("data-i", i);
      g.appendChild(r);
    }
    svg.appendChild(g);
  }
  // 장기: 판 모양에 입체 표시를 얹는다(저장하는 bj.boardStyle 에는 넣지 않음)
  const style = st => Object.assign({}, st, { depth: on() });
  root.Board25D = { on, set, fit, hits, style, view: () => view, KEY };
})(window);

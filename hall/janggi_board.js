/* 장기판 그리기 — 맛보기 · 박보 · 대국실 · 기보 서고가 같이 쓴다.
   JBoard.create(상자, 모양?) → { svg, draw({ pieces, stars, dots, moved, pick }), setStyle(모양) }
   pieces: [{ x, y, t, side, sel, id }]  dots: [{ x, y, on, label, cap }]  moved: { id, from:[x,y] } 이면 그 말이 들려 와 내려앉는다(motion.js), check: 장군 받은 궁의 id
   depth: true 면 입체 보기용 말 두께(대국실만, board25d.js)
   모양(대국실에서 고름, localStorage "bj.boardStyle".janggi): { board: "light" 밝은 나무 | "dark" 진한 나무 | "paper" 종이, pieces: "octagon" 팔각 | "round" 동그라미 } */
(function (root) {
  "use strict";
  const NS = "http://www.w3.org/2000/svg", P = 30, C = 47.5;
  const X = i => P + i * C, Y = j => P + j * C;
  const CHO = { R: "車", C: "包", H: "馬", E: "象", A: "士", K: "楚", P: "卒" };
  const HAN = { R: "車", C: "包", H: "馬", E: "象", A: "士", K: "漢", P: "兵" };
  const BOARDS = {
    light: { a: "#ecca8a", b: "#d3a45d", grain: .16, line: "#3b2a14" },
    dark: { a: "#c1904f", b: "#8f6230", grain: .22, line: "#21160a" },
    paper: { a: "#f6efdd", b: "#e7dcc2", grain: 0, line: "#5b4a32" }
  };
  const DEF = { board: "light", pieces: "octagon" };

  function grid(u, st) { // u: 판마다 다른 꼬리 — 숨은 창의 판과 그라디언트 id 가 겹치면 나무 바탕이 안 그려진다
    const B = BOARDS[st.board] || BOARDS.light;
    let s = '<defs><linearGradient id="jbWood' + u + '" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="' + B.a + '"/><stop offset="1" stop-color="' + B.b + '"/></linearGradient>' +
      '<filter id="jbGrain' + u + '" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".012 .18" numOctaves="2" seed="4"/><feColorMatrix values="0 0 0 0 .45  0 0 0 0 .3  0 0 0 0 .12  0 0 0 ' + B.grain + ' 0"/><feComposite in2="SourceGraphic" operator="in"/></filter></defs>' +
      '<rect width="440" height="490" rx="6" fill="url(#jbWood' + u + ')"/>' + (B.grain ? '<rect width="440" height="490" rx="6" fill="#000" filter="url(#jbGrain' + u + ')"/>' : "");
    for (let i = 0; i < 9; i++) s += `<line x1="${X(i)}" y1="${Y(0)}" x2="${X(i)}" y2="${Y(9)}" stroke="${B.line}" stroke-width="${i % 8 ? 1 : 2}"/>`;
    for (let j = 0; j < 10; j++) s += `<line x1="${X(0)}" y1="${Y(j)}" x2="${X(8)}" y2="${Y(j)}" stroke="${B.line}" stroke-width="${j % 9 ? 1 : 2}"/>`;
    [[0, 2], [7, 9]].forEach(([a, b]) => { s += `<line x1="${X(3)}" y1="${Y(a)}" x2="${X(5)}" y2="${Y(b)}" stroke="${B.line}"/><line x1="${X(5)}" y1="${Y(a)}" x2="${X(3)}" y2="${Y(b)}" stroke="${B.line}"/>`; });
    return s;
  }
  function piece(p, st) {
    const r = p.t === "K" ? 23 : (p.t === "A" || p.t === "P") ? 16 : 19, k = r * .4142;
    const col = p.side === "han" ? "#b3261e" : "#1f5f4a";
    let shadow, face;
    if (st.pieces === "round") {
      shadow = `<circle r="${r}" cx="1.5" cy="2.5" fill="rgba(0,0,0,.25)"/>`;
      face = `<circle r="${r}" fill="#f7efdc" stroke="${col}" stroke-width="${p.sel ? 3.2 : 1.6}"/><circle r="${r - 3.5}" fill="none" stroke="${col}" stroke-width=".7" opacity=".6"/>`;
    } else {
      const pts = [[-k, -r], [k, -r], [r, -k], [r, k], [k, r], [-k, r], [-r, k], [-r, -k]].map(([a, b]) => `${a},${b}`).join(" ");
      shadow = `<polygon points="${pts}" transform="translate(1.5 2.5)" fill="rgba(0,0,0,.25)"/>`;
      face = `<polygon points="${pts}" fill="#f7efdc" stroke="${col}" stroke-width="${p.sel ? 3.2 : 1.6}"/>`;
    }
    if (st.depth) { // 입체: 바닥 그림자 → 옆면(아래로 겹쳐 두께) → 윗면
      const shape = (dx, dy, fill) => st.pieces === "round" ? `<circle r="${r}" cx="${dx}" cy="${dy}" fill="${fill}"/>` : shadow.replace('translate(1.5 2.5)', `translate(${dx} ${dy})`).replace('rgba(0,0,0,.25)', fill);
      shadow = shape(2.5, 7, "rgba(0,0,0,.3)") + shape(0, 4.5, "#7d5c2c") + shape(0, 3, "#a98547") + shape(0, 1.5, "#c4a266");
    }
    return `<g class="jp${p.sel ? " sel" : ""}" data-id="${p.id ?? ""}" transform="translate(${X(p.x)} ${Y(p.y)})"><g class="jpi">` + shadow + face +
      `<text text-anchor="middle" dominant-baseline="central" font-family="Song Myung, Gowun Batang, serif" font-size="${r * 1.15}" fill="${col}">${(p.side === "han" ? HAN : CHO)[p.t]}</text></g></g>`;
  }
  const NAME = { R: "차", C: "포", H: "마", E: "상", A: "사", K: "궁" };
  const pname = p => p.t === "P" ? (p.side === "han" ? "병" : "졸") : NAME[p.t] || "";
  // 누르는 칸: 말 · 점의 그림보다 넓게 교차점 한 칸 전체(47.5) — 휴대폰에서 손끝이 조금 빗나가도 맞는다(2026-12-02)
  const HIT = `<rect class="jhit" x="${-C / 2}" y="${-C / 2}" width="${C}" height="${C}" fill="transparent"/>`;
  const star = ([x, y]) => `<text x="${X(x)}" y="${Y(y) + 1}" text-anchor="middle" dominant-baseline="central" font-size="30" fill="#d8a21a" stroke="#7a5a10" stroke-width=".8" class="jstar">★</text>`;

  let seq = 0;
  function create(box, style) {
    const uid = "-" + (++seq);
    let st = Object.assign({}, DEF, style || {});
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", "0 0 440 490"); svg.setAttribute("role", "group"); svg.setAttribute("aria-label", "장기판");
    box.appendChild(svg);
    let prev = [], anim = null; // 착점 움직임(motion.js) — 다시 그려도 이어서
    const live = () => anim && root.BJMotion.live(anim.r) ? anim : null;
    return {
      svg,
      // 덧그림(지난 수 표시 등)은 말이 내려앉은 뒤에
      after(el) { const a = live(); if (a) root.BJMotion.after(el, a.r); },
      setStyle(x) { st = Object.assign({}, DEF, x || {}); },
      draw(o) {
        const BM = root.BJMotion, before = prev; prev = o.pieces || [];
        if (o.moved && BM) {
          const p = prev.find(q => q.id === o.moved.id); anim = null;
          if (p) {
            const T = BM.janggi(p.t), r = BM.start(T.land, Math.max(T.dur, T.land + 320));
            if (r) anim = { r, p, from: o.moved.from, check: o.check, cap: before.find(q => q.x === p.x && q.y === p.y && q.side !== p.side) };
          }
        }
        let s = grid(uid, st) + (o.stars || []).map(star).join("") + (o.pieces || []).map(p => piece(p, st)).join("");
        svg.innerHTML = s; svg.setAttribute("data-board", st.board);
        (o.dots || []).forEach(d => {
          const g = document.createElementNS(NS, "g");
          g.setAttribute("class", "jdot"); g.setAttribute("tabindex", "0"); g.setAttribute("role", "button"); g.setAttribute("aria-label", d.label);
          g.innerHTML = `<rect x="${X(d.x) - C / 2}" y="${Y(d.y) - C / 2}" width="${C}" height="${C}" fill="transparent"/>` +
            (d.cap ? `<circle cx="${X(d.x)}" cy="${Y(d.y)}" r="25" fill="none" stroke="rgba(31,95,74,.8)" stroke-width="3"/>` : `<circle cx="${X(d.x)}" cy="${Y(d.y)}" r="8" fill="rgba(31,95,74,.55)"/>`);
          g.addEventListener("click", d.on);
          g.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); d.on(); } });
          svg.appendChild(g);
        });
        (o.pick || []).forEach(p => { // 고를 수 있는 내 말
          const g = svg.querySelector(`.jp[data-id="${p.id}"]`); if (!g) return;
          const pc = (o.pieces || []).find(q => String(q.id) === String(p.id)), nm = pc ? pname(pc) : "";
          g.insertAdjacentHTML("afterbegin", HIT);
          g.setAttribute("tabindex", "0"); g.setAttribute("role", "button"); g.setAttribute("aria-label", nm && !p.label.includes(nm) ? nm + " — " + p.label : p.label); g.style.cursor = "pointer";
          if (pc && pc.sel) g.setAttribute("aria-pressed", "true");
          g.addEventListener("click", p.on);
          g.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); p.on(); } });
        });
        const a = live(), p = a && prev.find(q => q.id === a.p.id && q.x === a.p.x && q.y === a.p.y && q.t === a.p.t);
        const g = p && svg.querySelector(`.jp[data-id="${p.id}"]`);
        if (g) {
          const { r, from, cap } = a;
          if (cap) { // 잡힌 말: 밀려나며 사라짐
            const gone = document.createElementNS(NS, "g"); gone.setAttribute("pointer-events", "none");
            gone.innerHTML = piece(Object.assign({}, cap, { id: "", sel: false }), st); svg.appendChild(gone);
            BM.push(gone.querySelector(".jpi"), X(p.x) - X(from[0]), Y(p.y) - Y(from[1]), r.land, r);
          }
          svg.insertBefore(g, svg.querySelector(".jdot")); // 움직이는 말이 맨 위로(넘어갈 때)
          BM.slide(g.querySelector(".jpi"), p.t, [X(from[0]), Y(from[1])], [X(p.x), Y(p.y)], r);
          if (a.check != null) BM.shake(svg.querySelector(`.jp[data-id="${a.check}"] .jpi`), r.land, r);
        }
      }
    };
  }
  root.JBoard = { create, X, Y, BOARDS: Object.keys(BOARDS) };
})(window);

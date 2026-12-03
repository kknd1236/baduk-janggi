/* 「그 시절」 옛 신문 지면 그리개 — history.html(棋局新報) · janggi_history.html(將棋新報)이 함께 씀.
   자료: window.PAPER(history_baduk_data.js · history_janggi_data.js), 사진 출처 window.HISTORY_PHOTOS,
   바둑 판 그림은 기보 서고 자료 window.LIBRARY_SGF(library_data.js)의 수순을 그대로 다시 놓아 그린다. */
(function () {
  "use strict";
  const P = window.PAPER, PH = window.HISTORY_PHOTOS || {}, SGF = window.LIBRARY_SGF || {};
  const root = document.getElementById("paper");
  if (!P || !root) return;
  const NS = "http://www.w3.org/2000/svg";

  function h(tag, cls, ...kids) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    kids.flat().forEach(k => { if (k != null && k !== false) e.append(k.nodeType ? k : String(k)); });
    return e;
  }
  function s(tag, at, txt) {
    const e = document.createElementNS(NS, tag);
    for (const k in at) e.setAttribute(k, at[k]);
    if (txt != null) e.textContent = txt;
    return e;
  }
  const unent = t => { const d = document.createElement("textarea"); d.innerHTML = t; return d.value; };
  // 본문 글의 **굵게** 만 받는다(HTML 은 받지 않음)
  function rich(t) {
    const out = []; String(t).split(/(\*\*[^*]+\*\*)/).forEach(x => out.push(/^\*\*.*\*\*$/.test(x) ? h("b", null, x.slice(2, -2)) : x));
    return out;
  }
  function link(href, text) { const a = h("a", null, text); a.href = href; if (/^https?:/.test(href)) { a.target = "_blank"; a.rel = "noopener"; } return a; }

  // ── 사진 ──
  function photo(p) {
    const f = h("figure", "hs-fig" + (p.small ? " small" : ""));
    const img = h("img"); img.src = "photos/" + p.f; img.alt = p.alt || ""; img.loading = "lazy"; img.decoding = "async";
    const cap = h("figcaption", null, rich(p.cap || ""));
    const m = PH[p.f];
    if (m) {
      const sm = h("small", null, "사진: " + unent(m.artist) + " · " + m.license + " · ");
      sm.append(link(m.page, "위키미디어 공용"));
      cap.append(sm);
    }
    f.append(img, cap);
    return f;
  }

  // ── 바둑판: SGF 수순을 다시 놓기(따냄 포함) ──
  const COL = "ABCDEFGHJKLMNOPQRST";
  function goMoves(id) {
    const t = SGF[id]; if (!t) return null;
    const out = []; const re = /;\s*([BW])\[([a-s]{2})?\]/g; let m;
    while ((m = re.exec(t))) out.push(m[2] ? { c: m[1], x: m[2].charCodeAt(0) - 97, y: m[2].charCodeAt(1) - 97 } : { c: m[1], pass: true });
    return out;
  }
  function replay(moves, upto) {
    const B = Array.from({ length: 19 }, () => Array(19).fill(null)); // {c, n}
    const nb = (x, y) => [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]].filter(([a, b]) => a >= 0 && b >= 0 && a < 19 && b < 19);
    function group(x, y) {
      const c = B[y][x].c, seen = new Set([x + "," + y]), st = [[x, y]]; let libs = 0; const libSet = new Set();
      while (st.length) { const [a, b] = st.pop(); for (const [p, q] of nb(a, b)) { const v = B[q][p]; if (!v) { if (!libSet.has(p + "," + q)) { libSet.add(p + "," + q); libs++; } } else if (v.c === c && !seen.has(p + "," + q)) { seen.add(p + "," + q); st.push([p, q]); } } }
      return { stones: [...seen].map(k => k.split(",").map(Number)), libs };
    }
    for (let i = 0; i < Math.min(upto, moves.length); i++) {
      const mv = moves[i]; if (mv.pass) continue;
      B[mv.y][mv.x] = { c: mv.c, n: i + 1 };
      for (const [p, q] of nb(mv.x, mv.y)) { const v = B[q][p]; if (v && v.c !== mv.c) { const g = group(p, q); if (!g.libs) g.stones.forEach(([a, b]) => { B[b][a] = null; }); } }
      const me = group(mv.x, mv.y); if (!me.libs) me.stones.forEach(([a, b]) => { B[b][a] = null; });
    }
    return B;
  }
  const ptName = (x, y) => COL[x] + (19 - y);
  function goSvg(B, opt) {
    const C = 20, M = 22, W = M * 2 + C * 18;
    const svg = s("svg", { viewBox: `0 0 ${W} ${W}`, role: "img", "aria-label": opt.label || "바둑판 그림" });
    svg.append(s("rect", { x: 0, y: 0, width: W, height: W, rx: 4, fill: "var(--hs-board)" }));
    const g = s("g", { stroke: "var(--hs-board-line)", "stroke-width": 1 });
    for (let i = 0; i < 19; i++) {
      g.append(s("line", { x1: M, y1: M + i * C, x2: M + 18 * C, y2: M + i * C }));
      g.append(s("line", { x1: M + i * C, y1: M, x2: M + i * C, y2: M + 18 * C }));
    }
    svg.append(g);
    [3, 9, 15].forEach(a => [3, 9, 15].forEach(b => svg.append(s("circle", { cx: M + a * C, cy: M + b * C, r: 2.6, fill: "var(--hs-board-line)" }))));
    for (let i = 0; i < 19; i++) {
      svg.append(s("text", { x: M + i * C, y: 12, "font-size": 9, "text-anchor": "middle", fill: "var(--hs-board-line)" }, COL[i]));
      svg.append(s("text", { x: 8, y: M + i * C + 3, "font-size": 9, "text-anchor": "middle", fill: "var(--hs-board-line)" }, 19 - i));
    }
    const from = opt.from || 0, last = opt.last || 0;
    for (let y = 0; y < 19; y++) for (let x = 0; x < 19; x++) {
      const v = B[y][x]; if (!v) continue;
      const cx = M + x * C, cy = M + y * C, black = v.c === "B";
      svg.append(s("circle", { cx, cy, r: 9.4, fill: black ? "#161310" : "#fbf8f1", stroke: "#161310", "stroke-width": black ? 0 : 1 }));
      if (from && v.n >= from && v.n <= last) svg.append(s("text", { x: cx, y: cy + 3.6, "font-size": v.n > 99 ? 8 : 10, "font-weight": 700, "text-anchor": "middle", fill: black ? "#fbf8f1" : "#161310" }, v.n));
      if (v.n === last) svg.append(s("circle", { cx, cy, r: 11.5, fill: "none", stroke: "#c0281e", "stroke-width": 2.4 }));
    }
    (opt.marks || []).forEach(mk => {
      const cx = M + mk.x * C, cy = M + mk.y * C;
      svg.append(s("rect", { x: cx - 8, y: cy - 8, width: 16, height: 16, rx: 3, fill: "#fbf8f1", stroke: "#c0281e", "stroke-width": 1.6 }));
      svg.append(s("text", { x: cx, y: cy + 4.5, "font-size": 12, "font-weight": 700, "text-anchor": "middle", fill: "#8e2219" }, mk.t));
    });
    return svg;
  }
  function goBoard(b) {
    const mv = goMoves(b.sgf); if (!mv) return null;
    const n = Math.min(b.move, mv.length), from = b.from || Math.max(1, n - 9);
    const fig = h("figure", "hs-board");
    fig.append(goSvg(replay(mv, n), { from, last: n, label: `${b.cap || ""} — ${n}수까지 놓은 판` }));
    const m = mv[n - 1];
    fig.append(h("figcaption", null, rich(b.cap || ""), m && !m.pass ? ` (${from}~${n}수 번호, 빨간 고리가 ${n}수 ${m.c === "B" ? "흑" : "백"} ${ptName(m.x, m.y)})` : ""));
    return fig;
  }

  // ── 장기판: 상차림 그림 ──
  const JK = { 차: "車", 포: "包", 마: "馬", 상: "象", 사: "士" };
  function jSvg(cho, han, label) {
    const C = 34, M = 22, W = M * 2 + C * 8, H = M * 2 + C * 9;
    const svg = s("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": label });
    svg.append(s("rect", { x: 0, y: 0, width: W, height: H, rx: 4, fill: "var(--hs-board)" }));
    const g = s("g", { stroke: "var(--hs-board-line)", "stroke-width": 1 });
    for (let i = 0; i < 10; i++) g.append(s("line", { x1: M, y1: M + i * C, x2: M + 8 * C, y2: M + i * C }));
    for (let i = 0; i < 9; i++) g.append(s("line", { x1: M + i * C, y1: M, x2: M + i * C, y2: M + 9 * C }));
    [[0, 2], [7, 9]].forEach(([a, b]) => { g.append(s("line", { x1: M + 3 * C, y1: M + a * C, x2: M + 5 * C, y2: M + b * C })); g.append(s("line", { x1: M + 5 * C, y1: M + a * C, x2: M + 3 * C, y2: M + b * C })); });
    svg.append(g);
    function put(col, row, ch, side, big) {
      const cx = M + col * C, cy = M + row * C, r = big ? 15 : col === -1 ? 0 : 12.5, k = r * 0.414;
      const pts = [[-k, -r], [k, -r], [r, -k], [r, k], [k, r], [-k, r], [-r, k], [-r, -k]].map(([a, b]) => `${cx + a},${cy + b}`).join(" ");
      svg.append(s("polygon", { points: pts, fill: "#fbf6ea", stroke: side === "cho" ? "#1f5f4a" : "#b3261e", "stroke-width": 1.6 }));
      svg.append(s("text", { x: cx, y: cy + (big ? 6 : 5), "font-size": big ? 17 : 14, "font-weight": 700, "text-anchor": "middle", fill: side === "cho" ? "#1f5f4a" : "#b3261e", "font-family": "var(--serif)" }, ch));
    }
    function side(set, who) {
      const t = set.split(""); // 마상마상 — 내 왼쪽부터
      const back = ["차", t[0], t[1], "사", null, "사", t[2], t[3], "차"];
      const yb = who === "cho" ? 9 : 0, yk = who === "cho" ? 8 : 1, yp = who === "cho" ? 7 : 2, yz = who === "cho" ? 6 : 3;
      back.forEach((p, i) => { if (!p) return; const col = who === "cho" ? i : 8 - i; put(col, yb, JK[p], who); });
      put(4, yk, who === "cho" ? "楚" : "漢", who, true);
      put(1, yp, "包", who); put(7, yp, "包", who);
      [0, 2, 4, 6, 8].forEach(c => put(c, yz, who === "cho" ? "卒" : "兵", who));
    }
    side(cho, "cho"); side(han, "han");
    return svg;
  }
  function jBoard(b) {
    const fig = h("figure", "hs-board");
    fig.append(jSvg(b.cho, b.han || b.cho, b.cap || "장기 상차림 그림"));
    fig.append(h("figcaption", null, rich(b.cap || `초(아래) ${b.cho} · 한(위) ${b.han || b.cho}`)));
    return fig;
  }

  // ── 그 밖의 판 그림(카드 · 화투 · 오목판): history_figs.js 를 함께 부른 지면에서만 ──
  const draw = d => (window.PAPER_FIG && window.PAPER_FIG(d)) || "";

  // ── 기사 ──
  function facts(list) { const dl = h("dl", "hs-facts"); list.forEach(([a, b]) => dl.append(h("dt", null, a), h("dd", null, rich(b)))); return dl; }
  function src(list) { const p = h("p", "hs-src", "출처: "); list.forEach(([t, u], i) => { if (i) p.append(" · "); p.append(u ? link(u, t) : t); }); return p; }
  function article(a, isFront) {
    const sec = h(isFront ? "div" : "section", isFront ? null : "hs-art"); if (!isFront) sec.id = a.id;
    const head = [];
    if (a.kind) head.push(h("p", "hs-kind", a.kind));
    if (a.kicker) head.push(h("p", "hs-kicker", a.kicker));
    head.push(h("h2", null, a.h));
    if (a.deck) head.push(h("p", "hs-deck", a.deck));
    const body = [];
    if (a.facts) body.push(facts(a.facts));
    (a.body || []).forEach(t => body.push(typeof t === "string" ? h("p", null, rich(t)) : draw(t)));
    if (a.board) { const b = goBoard(a.board); if (b) body.push(b); }
    if (a.jboard) body.push(jBoard(a.jboard));
    if (a.link) body.push(link(a.link[0], a.link[1] + " →")), body[body.length - 1].className = "hs-go";
    if (a.src) body.push(src(a.src));
    const pics = (a.photos || []).map(photo);
    let picEl = null;
    if (pics.length === 2 && !isFront) { picEl = h("div", "hs-two", pics); }
    if (isFront) {
      sec.className = "hs-front-body";
      // 사진이 없으면 판 그림을 왼쪽에
      const bi = pics.length ? -1 : body.findIndex(e => e.classList && e.classList.contains("hs-board"));
      const left = h("div", null, pics, bi >= 0 ? body.splice(bi, 1) : []);
      const right = h("div", null, head, body);
      sec.append(left, right);
      return sec;
    }
    sec.append(...head, picEl || pics[0] || "", ...(picEl ? [] : pics.slice(1)), ...body);
    return sec;
  }
  function records(r) {
    const box = h("section", "hs-box"); box.id = r.id || "";
    box.append(h("h3", null, r.title || "기록실"));
    const t = h("table", "hs-table"), tr = h("tr");
    r.cols.forEach(c => tr.append(h("th", null, c)));
    t.append(h("thead", null, tr));
    const tb = h("tbody"); r.rows.forEach(row => { const x = h("tr"); row.forEach(c => x.append(h("td", null, rich(c)))); tb.append(x); });
    t.append(tb);
    box.append(h("div", "hs-table-wrap", t));
    if (r.src) box.append(src(r.src));
    return box;
  }
  function quiz(q, n) {
    const box = h("section", "hs-box hs-quiz"); box.id = q.id || "";
    box.append(h("h3", null, "그때 그 수" + (n ? " · " + n : "")));
    if (q.kicker) box.append(h("p", "hs-kicker", q.kicker));
    box.append(h("p", "hs-q", q.q));
    let opts = q.opts, answer = q.a, fig = null;
    if (q.board) {
      const mv = goMoves(q.board.sgf);
      if (mv) {
        const n = q.board.move, B = replay(mv, n - 1), real = mv[n - 1];
        // 오답 두 곳: 실제 수에서 2~3칸 떨어진 빈 점(늘 같은 곳이 나오게 고정 순서)
        const cand = [[3, 0], [0, -3], [-2, 2], [2, 3], [-3, -1], [1, -2], [-1, 3], [3, -2]].map(([a, b]) => [real.x + a, real.y + b])
          .filter(([x, y]) => x >= 1 && y >= 1 && x <= 17 && y <= 17 && !B[y][x]);
        const pts = [[real.x, real.y], ...cand.slice(0, 2)];
        const order = [[0, 1, 2], [1, 0, 2], [1, 2, 0]][n % 3]; // 정답 자리를 판마다 바꿈
        const L = "ABC";
        const marks = order.map((k, i) => ({ x: pts[k][0], y: pts[k][1], t: L[i] }));
        opts = marks.map(m => m.t + " (" + ptName(m.x, m.y) + ")");
        answer = order.indexOf(0);
        fig = h("figure", "hs-board");
        fig.append(goSvg(B, { from: Math.max(1, n - 6), last: n - 1, marks, label: "문제 판 — " + (n - 1) + "수까지" }));
        fig.append(h("figcaption", null, `${n - 1}수까지 놓은 판 · 이제 ${real.c === "B" ? "흑" : "백"} 차례`));
      }
    }
    if (q.jboard) fig = jBoard(q.jboard);
    if (q.fig) fig = draw(q.fig);
    if (fig) box.append(fig);
    const ch = h("div", "hs-choices"), why = h("p", "hs-why"); why.hidden = true;
    opts.forEach((o, i) => {
      const b = h("button", null, o); b.type = "button";
      b.addEventListener("click", () => {
        if (i === answer) { b.classList.add("right"); why.hidden = false; why.replaceChildren("⭕ 맞았어요. ", ...rich(q.why)); ch.querySelectorAll("button").forEach(x => { x.disabled = true; }); }
        else { b.classList.add("wrong"); b.disabled = true; why.hidden = false; why.textContent = "다시 골라 보세요."; }
      });
      ch.append(b);
    });
    box.append(ch, why);
    if (q.link) { const a = link(q.link[0], q.link[1] + " →"); a.className = "hs-go"; box.append(a); }
    return box;
  }
  function ad(a) {
    const box = h("aside", "hs-box hs-ad");
    box.append(h("p", "hs-ad-head", a.head));
    if (a.photo) box.append(photo(a.photo));
    (a.body || []).forEach(t => box.append(h("p", null, rich(t))));
    if (a.small) box.append(h("small", null, a.small));
    return box;
  }

  // ── 호(號) 그리기 ──
  const tabs = h("div", "hs-issues"); tabs.setAttribute("role", "tablist"); tabs.setAttribute("aria-label", "호 고르기");
  const page = h("div");
  let cur = -1;
  P.issues.forEach((is, i) => {
    const b = h("button", null, is.no + " " + is.title, h("small", null, is.years));
    b.type = "button"; b.setAttribute("role", "tab"); b.id = "tab-" + is.id; b.setAttribute("aria-controls", "issue");
    b.addEventListener("click", () => show(i, true));
    tabs.append(b);
  });
  function show(i, push, focusId) {
    if (i === cur && !focusId) return;
    cur = i; const is = P.issues[i];
    tabs.querySelectorAll("button").forEach((b, k) => b.setAttribute("aria-selected", String(k === i)));
    const dl = h("div", "hs-dateline", h("span", null, `${is.no} · ${is.years} · 기사 ${countArts(is)}편`), h("span", null, P.dateline || ""));
    const idx = h("nav", "hs-index"); idx.setAttribute("aria-label", "이 호의 기사");
    const all = [is.front, ...is.arts];
    all.forEach(a => { const x = h("a", null, a.short || a.h); x.href = "#" + is.id + "-" + a.id; idx.append(x); });
    if (is.records) { const x = h("a", null, is.records.short || "기록실"); x.href = "#" + is.id + "-rec"; idx.append(x); }
    if (is.quiz && is.quiz.length) { const x = h("a", null, "그때 그 수"); x.href = "#" + is.id + "-quiz"; idx.append(x); }
    const front = h("section", "hs-front"); front.id = is.front.id;
    front.append(h("p", "hs-vtitle", is.vtitle || is.title), article(is.front, true));
    const cols = h("div", "hs-cols");
    const boxes = [];
    if (is.records) { const r = records(is.records); r.id = "rec"; boxes.push(r); }
    (is.quiz || []).forEach((q, k) => { const z = quiz(q, is.quiz.length > 1 ? k + 1 : 0); z.id = k ? "quiz" + k : "quiz"; boxes.push(z); });
    (is.ads || []).forEach(a => boxes.push(ad(a)));
    // 기사 사이사이에 상자를 끼워 신문처럼
    const step = Math.max(2, Math.floor(is.arts.length / (boxes.length + 1)));
    is.arts.forEach((a, k) => { cols.append(article(a)); if ((k + 1) % step === 0 && boxes.length) cols.append(boxes.shift()); });
    boxes.forEach(b => cols.append(b));
    const nav = h("nav", "hs-next"); nav.setAttribute("aria-label", "앞뒤 호");
    if (i > 0) { const b = h("button", null, "← " + P.issues[i - 1].no + " " + P.issues[i - 1].title); b.type = "button"; b.onclick = () => { show(i - 1, true); root.scrollIntoView({ behavior: "smooth" }); }; nav.append(b); } else nav.append(h("span"));
    if (i < P.issues.length - 1) { const b = h("button", null, P.issues[i + 1].no + " " + P.issues[i + 1].title + " →"); b.type = "button"; b.onclick = () => { show(i + 1, true); root.scrollIntoView({ behavior: "smooth" }); }; nav.append(b); }
    const srcs = h("section", "hs-sources");
    if (is.sources) { srcs.append(h("h3", "sect", "이 호의 출처")); const ul = h("ul"); is.sources.forEach(([t, u]) => ul.append(h("li", null, u ? link(u, t) : t))); srcs.append(ul); }
    page.replaceChildren(dl, idx, front, cols, nav, srcs);
    // 화투 그림(CC BY-SA)이 실린 호는 출처 줄도 함께(2026-12-04)
    if (window.Hwatu && Hwatu.credit && page.querySelector(".hs-hwa")) srcs.append(h("p", "hs-src", Hwatu.credit));
    page.id = "issue"; page.setAttribute("role", "tabpanel"); page.setAttribute("aria-labelledby", "tab-" + is.id);
    // 같은 호 안의 id 는 「호-기사」 꼴로
    page.querySelectorAll("[id]").forEach(e => { if (e !== page && !e.id.startsWith(is.id + "-")) e.id = is.id + "-" + e.id; });
    if (push) history.replaceState(null, "", "#" + is.id);
    if (focusId) { const t = document.getElementById(focusId); if (t) setTimeout(() => t.scrollIntoView(), 30); }
  }
  function countArts(is) { return 1 + is.arts.length; }
  function route() {
    let id = decodeURIComponent((location.hash || "").slice(1));
    if (P.oldIds && P.oldIds[id]) id = P.oldIds[id];
    const k = P.issues.findIndex(is => id === is.id || id.startsWith(is.id + "-"));
    if (k >= 0) show(k, false, id === P.issues[k].id ? null : id); else show(0, false);
  }
  root.append(tabs, page);
  window.addEventListener("hashchange", route);
  route();
  // 바깥에서 세어 볼 수 있게(시험용)
  window.PAPER_COUNT = () => P.issues.reduce((n, is) => n + countArts(is), 0);
})();

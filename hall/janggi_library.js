/* 장기 기보 서고 — 바둑 기보 서고(library.js)와 같은 쓰임: 한 수씩 넘기기 · 자동 재생(1 · 2 · 4초) · 수 막대 · 형세 그래프 · 승부처 해설 · 다음 수 맞히기.
   자료는 janggi_library_data.js(docs/janggi/tools/build_janggi_library.js 가 Fairy-Stockfish 로 만듦), 규칙은 대국실과 같은 janggi_ai.js, 판은 janggi_board.js.
   JanggiLibrary.mount(상자) */
(function () {
  "use strict";
  const AI = window.JanggiAI, NS = "http://www.w3.org/2000/svg";
  const h = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const el = (n, a, p) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); if (p) p.appendChild(e); return e; };
  const SIDE = { cho: "초", han: "한" };

  function replay(g) {
    let st = AI.newState(g.sets.cho, g.sets.han);
    const frames = [{ st, m: null, note: "" }];
    for (const m of g.moves) {
      const r = AI.play(st, m, "score");
      frames.push({ st: r.st, m, note: AI.notation(st.B, m, st.side), side: st.side, check: !r.end && AI.inCheck(r.st.B, r.st.side) });
      st = r.st;
    }
    return frames;
  }

  window.JanggiLibrary = {
    mount(box) {
      // 시범 · 예시 판 + 대국실에서 둔 「내 대국」(localStorage "bj.janggi.mine", 엔진 해설을 붙였으면 그래프 · 승부처도)
      let mine = []; try { mine = JSON.parse(localStorage.getItem("bj.janggi.mine") || "[]") || []; } catch (e) { mine = []; }
      const ALL = mine.filter(m => m && m.moves && m.moves.length && m.sets).map(m => ({
        id: m.id, kind: "mine", title: m.title || "내 대국", players: m.title || "", result: m.result || "", sets: m.sets, moves: m.moves,
        where: `내 대국 — ${m.d || ""} 대국실에서 둔 판(이 브라우저에만 저장)`, about: m.wr ? `${m.d || ""}에 둔 내 판. ${m.engine || "엔진"} 해설이 붙어 있어요 — 그래프의 붉은 점이 승부처예요.` : `${m.d || ""}에 둔 내 판. 대국실 「엔진 해설」을 누르면 형세 그래프와 승부처가 붙어요.`,
        notes: m.notes || {}, wr: m.wr || null, best: m.best || []
      })).concat(window.JANGGI_LIBRARY || []);
      if (!ALL.length) { box.appendChild(h("p", "msg no", "기보 자료(janggi_library_data.js)가 없습니다.")); return; }
      const shelf = h("div", "lb-shelf"); shelf.setAttribute("role", "tablist"); shelf.setAttribute("aria-label", "기보 고르기");
      const view = h("div", "lb-view"), boardBox = h("div", "lb-board jboard"), side = h("div", "lb-side");
      const head = h("div", "lb-head"), ctrl = h("div", "row lb-ctrl"), range = h("input"), noteEl = h("p", "lb-note"), meta = h("dl", "lb-meta"), keys = h("div", "lb-keys");
      noteEl.setAttribute("aria-live", "polite");
      range.type = "range"; range.min = 0; range.className = "lb-range"; range.setAttribute("aria-label", "몇 수째인지 고르기");
      const B = (label, aria, fn) => { const b = h("button", "btn", label); b.type = "button"; b.setAttribute("aria-label", aria); b.addEventListener("click", fn); ctrl.appendChild(b); return b; };
      const pos = h("span", "lb-pos");
      // 자동 재생
      const auto = h("div", "row lb-auto"), playBtn = h("button", "btn", "▶ 자동"), speed = h("select");
      playBtn.type = "button"; playBtn.setAttribute("aria-pressed", "false");
      [["1000", "1초"], ["2000", "2초"], ["4000", "4초"]].forEach(([v, t]) => { const o = h("option", null, t); o.value = v; speed.appendChild(o); });
      speed.value = "2000"; speed.setAttribute("aria-label", "자동 재생 빠르기");
      auto.append(playBtn, speed, h("small", null, "해설 붙은 수에서는 6초 넘게 머뭅니다"));
      // 형세 그래프(초 형세 %, Fairy-Stockfish) — 눌러서 그 수로
      const graph = h("div", "lb-graph"), gsvg = el("svg", { viewBox: "0 0 300 70", preserveAspectRatio: "none", role: "img", "aria-label": "초 형세 그래프 — 눌러서 그 수로" });
      gsvg.style.cssText = "display:block;width:100%;height:70px;cursor:pointer;border:1px solid var(--line);border-radius:4px";
      const gLabel = h("small", null, ""); graph.append(gsvg, gLabel);
      // 다음 수 맞히기
      const gBtn = h("button", "btn", "다음 수 맞히기"), gSide = h("span"), score = h("small");
      gBtn.type = "button"; gBtn.setAttribute("aria-pressed", "false");
      gSide.hidden = true; gSide.innerHTML = '<label><input type="radio" name="jlg" value="cho" checked> 초 편</label> <label><input type="radio" name="jlg" value="han"> 한 편</label>';
      keys.append(gBtn, gSide, score);

      side.append(head, auto, ctrl, range, graph, noteEl, keys, meta);
      view.append(boardBox, side);
      box.append(shelf, view);
      const board = JBoard.create(boardBox);

      let game, frames, n = 0, timer = null, gCur = null, guess = false, gSel = -1, pts = 0, tries = 0;
      const gx = k => 300 * k / Math.max(1, frames.length - 1);
      const dx = i => i % 9, dy = i => (i / 9) | 0;
      function drawGraph() {
        gsvg.textContent = ""; gCur = null;
        const wr = game.wr; graph.hidden = !wr;
        if (!wr) return;
        const p = wr.map((v, k) => `${gx(k).toFixed(1)},${(70 - v * .7).toFixed(1)}`).join(" ");
        el("polygon", { points: `0,70 ${p} 300,70`, fill: "rgba(31,95,74,.45)" }, gsvg);
        el("polyline", { points: p, fill: "none", stroke: "#1f5f4a", "stroke-width": 1.2 }, gsvg);
        el("line", { x1: 0, x2: 300, y1: 35, y2: 35, stroke: "#c9a24a", "stroke-dasharray": "4 3" }, gsvg);
        Object.keys(game.notes).forEach(k => { const v = wr[k]; if (v != null) el("circle", { cx: gx(+k), cy: 70 - v * .7, r: 3, fill: "#b8322a" }, gsvg); });
        gCur = el("line", { x1: 0, x2: 0, y1: 0, y2: 70, stroke: "#b8322a", "stroke-width": 1.6 }, gsvg);
      }
      gsvg.addEventListener("click", e => { const r = gsvg.getBoundingClientRect(); show(Math.round((e.clientX - r.left) / r.width * (frames.length - 1))); });

      function render(moved) {
        const f = frames[n], st = f.st;
        const myTurn = guess && n < frames.length - 1 && st.side === guessSide();
        const legal = myTurn ? AI.legalMoves(st, "score").filter(m => m > 0) : [];
        const pieces = []; st.B.forEach((p, i) => { if (p) pieces.push({ x: dx(i), y: dy(i), t: p.t, side: p.side, id: i, sel: i === gSel }); });
        const dots = myTurn && gSel >= 0 ? legal.filter(m => ((m / 100) | 0) === gSel).map(m => ({ x: dx(m % 100), y: dy(m % 100), cap: !!st.B[m % 100], label: AI.sqName(m % 100) + "로", on: () => answer(m) })) : [];
        const pick = myTurn ? [...new Set(legal.map(m => (m / 100) | 0))].map(i => ({ id: i, label: AI.sqName(i) + " 말 고르기", on: () => { gSel = gSel === i ? -1 : i; render(); } })) : [];
        const ck = f.check ? AI.kingSq(st.B, st.side) : -1;
        board.draw({ pieces, dots, pick, check: ck >= 0 ? ck : null, moved: moved && f.m > 0 ? { id: f.m % 100, from: [dx((f.m / 100) | 0), dy((f.m / 100) | 0)] } : null });
        const over = el("g", { "pointer-events": "none" });
        const X = i => JBoard.X(dx(i)), Y = i => JBoard.Y(dy(i));
        if (f.m != null && f.m !== -1) {
          const a = (f.m / 100) | 0, b = f.m % 100;
          over.innerHTML = `<circle cx="${X(a)}" cy="${Y(a)}" r="9" fill="none" stroke="#b8322a" stroke-width="2" stroke-dasharray="3 3"/><circle cx="${X(b)}" cy="${Y(b)}" r="25" fill="none" stroke="#b8322a" stroke-width="2.2" opacity=".75"/>` +
            (game.notes[n] ? `<circle cx="${X(b)}" cy="${Y(b)}" r="30" fill="none" stroke="#b8322a" stroke-width="2.5" stroke-dasharray="5 4"/>` : "");
        }
        if (f.check) { const k = AI.kingSq(st.B, st.side); if (k >= 0) over.innerHTML += `<circle cx="${X(k)}" cy="${Y(k)}" r="29" fill="rgba(184,50,42,.18)" stroke="#b8322a" stroke-width="3"/>`; }
        board.svg.appendChild(over); board.after(over);
        board.svg.setAttribute("aria-label", `장기판 — ${n}수째` + (f.note ? ` ${SIDE[f.side]} ${f.note}` : ""));
      }
      function show(k) {
        const was = n; n = Math.max(0, Math.min(frames.length - 1, k)); gSel = -1;
        const f = frames[n], note = game.notes[n];
        render(n === was + 1); // 한 수 앞으로 갈 때만 움직임
        if (window.Sfx && n === was + 1 && f.m > 0) { // 말 소리(잡으면 · 장군이면 따로)
          const old = frames[was].st.B, t = old[(f.m / 100) | 0].t;
          Sfx.play(old[f.m % 100] ? "piece-capture" : t === "P" || t === "A" ? "piece-small" : "piece", { delay: .2 });
          if (f.check) Sfx.play("check", { delay: .42 });
        }
        pos.textContent = n ? `${n} / ${frames.length - 1}수 · ${SIDE[f.side]} ${f.note}${f.check ? "+" : ""}` : `0 / ${frames.length - 1}수 · 처음 판`;
        range.value = n;
        if (guess) noteEl.textContent = guessPrompt();
        else noteEl.textContent = note || (n === 0 ? game.about : "");
        noteEl.classList.toggle("on", !!note && !guess);
        if (gCur) { const x = gx(n).toFixed(1); gCur.setAttribute("x1", x); gCur.setAttribute("x2", x); }
        if (game.wr) { const v = game.wr[n]; gLabel.textContent = `초 형세 ${Math.round(v)}% · 한 ${Math.round(100 - v)}% (Fairy-Stockfish)` + (game.best[n] && n < frames.length - 1 ? ` · 엔진이 권하는 다음 수 ${game.best[n]}` : ""); }
      }
      const guessSide = () => (gSide.querySelector("input:checked") || {}).value || "cho";
      const guessPrompt = () => n >= frames.length - 1 ? "끝까지 왔어요." : frames[n].st.side === guessSide() ? `${SIDE[guessSide()]}의 다음 수는? 말을 누르고 갈 곳을 눌러요.` : "상대 수 — ▶ 로 넘기세요.";
      function scoreText() { score.textContent = tries ? `맞히기 ${pts}점 / ${tries}수` : ""; }
      function answer(m) {
        const real = frames[n + 1].m, f0 = (m / 100) | 0;
        let tag;
        tries++;
        if (m === real) { pts += 2; tag = `○ 맞혔어요! ${frames[n + 1].note} (+2)`; }
        else if (f0 === ((real / 100) | 0)) { pts += 1; tag = `△ 말은 맞았어요 — 실제로는 ${frames[n + 1].note} (+1)`; }
        else tag = `× 실제로는 ${frames[n + 1].note}` + (game.best[n] ? ` · 엔진 추천 ${game.best[n]}` : "");
        scoreText(); show(n + 1); noteEl.textContent = tag;
        setTimeout(() => {
          if (!guess || n >= frames.length - 1 || frames[n].st.side === guessSide()) return;
          show(n + 1); noteEl.textContent = `${tag} · 상대는 ${frames[n].note} — ${guessPrompt()}`;
        }, 900);
      }
      gBtn.addEventListener("click", () => {
        guess = !guess; stop();
        gBtn.setAttribute("aria-pressed", guess); gBtn.classList.toggle("on", guess); gSide.hidden = !guess;
        if (guess) { pts = 0; tries = 0; } scoreText(); show(n);
      });
      gSide.addEventListener("change", () => show(n));

      B("|◀", "처음으로", () => show(0)); B("◀", "한 수 뒤로", () => show(n - 1)); ctrl.appendChild(pos);
      B("▶", "한 수 앞으로", () => show(n + 1)); B("▶|", "끝으로", () => show(frames.length - 1));
      range.addEventListener("input", () => show(+range.value));
      function stop() { clearTimeout(timer); timer = null; playBtn.textContent = "▶ 자동"; playBtn.setAttribute("aria-pressed", "false"); playBtn.classList.remove("on"); }
      function tick() {
        timer = null;
        if (n >= frames.length - 1) { stop(); return; }
        show(n + 1);
        if (n >= frames.length - 1) { stop(); return; }
        const sp = +speed.value; timer = setTimeout(tick, game.notes[n] ? Math.max(6000, sp * 3) : sp);
      }
      playBtn.addEventListener("click", () => {
        if (timer) { stop(); return; }
        if (guess) gBtn.click();
        if (n >= frames.length - 1) show(0);
        playBtn.textContent = "❚❚ 멈춤"; playBtn.setAttribute("aria-pressed", "true"); playBtn.classList.add("on");
        timer = setTimeout(tick, 300);
      });
      speed.addEventListener("change", () => { if (timer) { clearTimeout(timer); timer = setTimeout(tick, +speed.value); } });
      boardBox.addEventListener("click", e => { if (!guess && !e.target.closest(".jp")) show(n + 1); });
      box.addEventListener("keydown", e => {
        if (e.target.closest("select, input")) return;
        const k = { ArrowLeft: n - 1, ArrowRight: n + 1, Home: 0, End: frames.length - 1 }[e.key];
        if (k != null) { e.preventDefault(); show(k); }
      });
      box.tabIndex = -1;

      function open(id) {
        stop(); game = ALL.find(g => g.id === id) || ALL[0]; frames = replay(game);
        range.max = frames.length - 1;
        shelf.querySelectorAll(".lb-book").forEach(b => { const on = b.dataset.id === game.id; b.classList.toggle("on", on); b.setAttribute("aria-selected", on); });
        head.innerHTML = ""; const y = h("div", "year", ({ fsf: "시범", mine: "내 판" })[game.kind] || "예시"), t = h("h4", null, game.title), s = h("p", "sub", game.players);
        head.append(y, t, s);
        meta.innerHTML = "";
        [["결과", game.result], ["상차림", `초 ${game.sets.cho} · 한 ${game.sets.han}`], ["둔 곳", game.where], ["해설", game.kind === "mine" ? (game.wr ? "형세가 크게 움직인 수를 엔진이 골라 붙인 글" : "아직 없음 — 대국실 「엔진 해설」") : "승부처는 Fairy-Stockfish 형세가 크게 움직인 수를 골라 이 방에서 붙인 글"]].forEach(([a, b]) => { meta.append(h("dt", null, a), h("dd", null, b)); });
        drawGraph(); show(0);
        try { history.replaceState(null, "", "#" + game.id); } catch (e) {}
      }
      ALL.forEach(g => {
        const b = h("button", "lb-book"); b.type = "button"; b.dataset.id = g.id; b.setAttribute("role", "tab");
        b.innerHTML = `<span class="y">${({ fsf: "시범", mine: "내 판" })[g.kind] || "예시"}</span><b>${g.title}</b><small>${g.result}</small>`;
        b.addEventListener("click", () => open(g.id));
        shelf.appendChild(b);
      });
      open((location.hash || "").slice(1));
    }
  };
})();

/* 장기 맛보기 — 내 말로 별(★) 모으기. 초등학생 눈높이.
   한 판에 움직일 말이 하나 또는 둘(movers). 초록 졸(blocks)은 길을 막거나(마 · 상) 다리가 되어 준다(포).
   가장 짧은 길(최소 수)은 그 자리에서 다 찾아 본 뒤 알려 준다. */
(function (root) {
  "use strict";
  const LEVELS = [
    { name: "차(車)", movers: [["R", 0, 9]], blocks: [[0, 4]], stars: [[0, 5], [6, 5], [6, 1]],
      say: "차는 앞 · 뒤 · 옆으로 쭉쭉! 다른 말에 막히기 전까지 몇 칸이든 갈 수 있어요. 별 세 개를 모아 볼까요?" },
    { name: "마(馬)", movers: [["H", 1, 9]], blocks: [[1, 7]], stars: [[2, 7], [3, 5], [5, 4]],
      say: "마는 곧게 한 칸 가고 비스듬히 한 칸, 「날 일(日)」 자 모양으로 뛰어요. 곧게 가는 첫 칸이 막히면 그쪽으로는 못 가요(멱)." },
    { name: "상(象)", movers: [["E", 2, 9]], blocks: [[3, 7]], stars: [[0, 6], [2, 3], [5, 1]],
      say: "상은 곧게 한 칸, 비스듬히 두 칸 — 마보다 한 칸 더 멀리 가는 「쓸 용(用)」 자 길이에요. 가는 길에 말이 있으면 막혀요." },
    { name: "포(包)", movers: [["C", 1, 7]], blocks: [[1, 4], [4, 7], [6, 2], [4, 6]], stars: [[1, 2], [7, 7], [8, 2]],
      say: "포는 꼭 다른 말 하나를 뛰어넘어야 움직여요. 넘을 말(다리)이 없으면 못 가요! 그리고 포끼리는 넘지 못해요." },
    { name: "궁 · 사", movers: [["K", 4, 8]], blocks: [], stars: [[3, 7], [5, 9], [3, 9]],
      say: "궁과 사는 궁성(엑스 자가 그려진 네모) 밖으로 못 나가요. 선을 따라 한 칸씩 — 대각선 선이 있는 곳은 비스듬히도 갈 수 있어요." },
    { name: "졸(卒)", movers: [["P", 4, 6]], blocks: [], stars: [[3, 5], [3, 3], [4, 1]],
      say: "졸은 앞이나 옆으로 한 칸. 뒤로는 절대 못 가요! 상대 궁성에 들어가면 선을 따라 앞 대각선으로도 갈 수 있어요." },
    { name: "차와 포", movers: [["C", 0, 9], ["R", 4, 9]], blocks: [], stars: [[8, 9], [0, 2]],
      say: "이번엔 말이 둘! 말을 눌러 고른 다음 움직여요. 포는 다리가 있어야 뛰지요 — 차를 다리로 놓아 줄 수 있을까요?" },
    { name: "마와 졸", movers: [["H", 2, 8], ["P", 3, 6]], blocks: [], stars: [[4, 5], [2, 3], [5, 2]],
      say: "졸이 길을 막으면 마가 못 뛰어요(멱). 누구를 먼저 움직일지 생각해 봐요!" }
  ];

  // 가장 짧은 길: (말 자리들, 모은 별) 상태로 너비 우선 찾기
  function shortest(L, M) {
    const blk = new Set(L.blocks.map(p => p.join(","))), si = new Map(L.stars.map((p, i) => [p.join(","), i]));
    const full = (1 << L.stars.length) - 1;
    const start = { ps: L.movers.map(m => [m[1], m[2]]), m: 0 };
    const k = s => s.ps.map(p => p.join(",")).join("/") + "|" + s.m;
    const seen = new Set([k(start)]); let q = [start], d = 0;
    while (q.length) {
      const nq = [];
      for (const s of q) {
        if (s.m === full) return d;
        s.ps.forEach((p, mi) => {
          const occ = (x, y) => blk.has(x + "," + y) || s.ps.some((o, j) => j !== mi && o[0] === x && o[1] === y) ? { t: "P", side: "cho" } : null;
          for (const [a, b] of M.moves(L.movers[mi][0], p[0], p[1], occ, "cho")) {
            const i = si.get(a + "," + b), ns = { ps: s.ps.map((o, j) => j === mi ? [a, b] : o), m: i == null ? s.m : s.m | (1 << i) };
            const kk = k(ns); if (!seen.has(kk)) { seen.add(kk); nq.push(ns); }
          }
        });
      }
      q = nq; d++;
    }
    return Infinity;
  }

  const KNAME = { R: "차", C: "포", H: "마", E: "상", A: "사", K: "궁", P: "졸" };
  const SETUP = (() => {
    const back = ["R", "H", "E", "A", "", "A", "E", "H", "R"], p = [];
    back.forEach((t, i) => { if (t) { p.push([i, 0, t, "han"]); p.push([i, 9, t, "cho"]); } });
    p.push([4, 1, "K", "han"], [4, 8, "K", "cho"]);
    [1, 7].forEach(i => { p.push([i, 2, "C", "han"]); p.push([i, 7, "C", "cho"]); });
    [0, 2, 4, 6, 8].forEach(i => { p.push([i, 3, "P", "han"]); p.push([i, 6, "P", "cho"]); });
    return p.map(([x, y, t, side]) => ({ x, y, t, side }));
  })();

  // ── 맞히면 저절로 다음(스위치는 localStorage "bj.autoNext", 없으면 켬 — 바둑 사활과 같은 키)
  const AUTO_KEY = "bj.autoNext", AUTO_MS = 800; // 2026-11-28 사용자 요청: 맞히면 바로 다음(1.8초 → 0.8초)
  const autoOn = () => { try { const v = localStorage.getItem(AUTO_KEY); return v == null ? true : JSON.parse(v) !== false; } catch (e) { return true; } };
  function autoSwitch(box, onOff) {
    const next = box.querySelector("[data-act=next]"), lab = document.createElement("label");
    lab.className = "bj-auto"; lab.style.cssText = "display:inline-flex;align-items:center;gap:4px;font-size:13px;margin-left:6px;cursor:pointer;white-space:nowrap";
    lab.innerHTML = '<input type="checkbox"> 맞히면 저절로 다음';
    const cb = lab.querySelector("input"); cb.checked = autoOn();
    cb.addEventListener("change", () => {
      try { localStorage.setItem(AUTO_KEY, JSON.stringify(cb.checked)); } catch (e) {}
      document.dispatchEvent(new CustomEvent("bj:autonext", { detail: cb.checked }));
      onOff(cb.checked);
    });
    document.addEventListener("bj:autonext", e => { if (cb.checked !== e.detail) { cb.checked = e.detail; onOff(e.detail); } });
    next.parentNode.insertBefore(lab, next.nextSibling);
    return cb;
  }
  // ── 이어 풀기(2026-11-28 사용자: 「나갔다 다음에 왔을 때는 다음 문제부터」) — 바둑 사활 · 끝내기와 같은 키 · 모양
  //    localStorage "bj.resume.v1" = { 영역: { level: 마지막으로 보던 급(칩), at: { 급: { id: 마지막 문제 id, ok: 맞혔나 } } } }
  //    영역: "bakbo" · "taste"(장기), "tsumego" · "yose"(바둑). 다시 오면 그 급을 열고, ok 면 그다음 안 푼 문제, 아니면 그 문제부터.
  const RESUME_KEY = "bj.resume.v1";
  const resumeGet = area => { try { return (JSON.parse(localStorage.getItem(RESUME_KEY) || "{}") || {})[area] || null; } catch (e) { return null; } };
  function resumeSet(area, f) {
    try {
      const all = JSON.parse(localStorage.getItem(RESUME_KEY) || "{}") || {};
      const a = all[area] && all[area].at ? all[area] : (all[area] = { level: "", at: {} });
      f(a); localStorage.setItem(RESUME_KEY, JSON.stringify(all));
    } catch (e) {}
  }
  function mount(box) {
    const M = root.JanggiMoves, B = root.JBoard.create(box.querySelector(".jboard"));
    const msg = box.querySelector(".msg"), sayEl = box.querySelector(".jsay"), chips = box.querySelector(".levels"), countEl = box.querySelector(".jcount");
    let li = 0, ps, sel, got, n, done, setupView = false, autoT = null;
    const stopAuto = () => { clearTimeout(autoT); autoT = null; };
    const auto = autoSwitch(box, on => { if (!on && autoT) { stopAuto(); msg.textContent = msg.textContent.replace(/ 곧 다음 말로 넘어가요…$/, ""); } });
    const best = LEVELS.map(L => shortest(L, M));
    const KEY = "bj.janggi.taste.v1";
    let cleared; try { cleared = new Set(JSON.parse(localStorage.getItem(KEY) || "[]")); } catch (e) { cleared = new Set(); }

    function draw(moved) {
      const L = LEVELS[li];
      if (setupView) { B.draw({ pieces: SETUP }); return; }
      const pieces = L.blocks.map(([x, y]) => ({ x, y, t: "P", side: "cho" }))
        .concat(ps.map((p, i) => ({ x: p[0], y: p[1], t: L.movers[i][0], side: "cho", sel: i === sel && L.movers.length > 1, id: "m" + i })));
      const blk = new Set(L.blocks.map(p => p.join(",")));
      const occ = (x, y) => blk.has(x + "," + y) || ps.some((o, j) => j !== sel && o[0] === x && o[1] === y) ? { t: "P", side: "cho" } : null;
      const dots = done ? [] : M.moves(L.movers[sel][0], ps[sel][0], ps[sel][1], occ, "cho").map(([x, y]) => ({ x, y, label: `가로 ${x + 1}, 세로 ${10 - y}로 가기`, on: () => moveTo(x, y) }));
      const pick = done || L.movers.length < 2 ? [] : ps.map((p, i) => ({ id: "m" + i, label: `${KNAME[L.movers[i][0]]} 고르기`, on: () => { sel = i; draw(); } }));
      B.draw({ pieces, stars: L.stars.filter((_, i) => !got.has(i)), dots, pick, moved });
    }
    function moveTo(x, y) {
      const L = LEVELS[li], from = ps[sel].slice();
      ps[sel] = [x, y]; n++;
      if (window.Sfx) Sfx.play("piece", { delay: .2 });
      L.stars.forEach((p, i) => { if (p[0] === x && p[1] === y) got.add(i); });
      countEl.textContent = `${n}수 · 별 ${got.size}/${L.stars.length}`;
      if (got.size === L.stars.length) {
        done = true; cleared.add(li); try { localStorage.setItem(KEY, JSON.stringify([...cleared])); } catch (e) {}
        resumeSet("taste", a => { a.level = "말"; a.at["말"] = { id: L.name, ok: true }; });
        const b = best[li];
        msg.className = "msg ok";
        msg.textContent = n <= b ? `와, 다 모았네! ${n}수 — 가장 짧은 길(${b}수)로 왔구나. 할아버지도 깜짝 놀랐단다.`
                                 : `다 모았어요! ${n}수. 가장 짧은 길은 ${b}수란다 — 한 번 더 해 볼까?`;
        renderChips();
        root.dispatchEvent && root.dispatchEvent(new CustomEvent("bj:stamp", { detail: { box, text: "好" } }));
        if (auto.checked) {
          const to = li + 1 < LEVELS.length ? li + 1 : LEVELS.findIndex((_, i) => !cleared.has(i));
          if (to >= 0) { msg.textContent += " 곧 다음 말로 넘어가요…"; autoT = setTimeout(() => { autoT = null; load(to); }, AUTO_MS); }
          else msg.textContent += " 여덟 판을 모두 마쳤어요! 이제 박보에 도전해 볼까요?";
        }
      } else { msg.className = "msg"; msg.textContent = L.movers.length > 1 ? "말을 눌러 고르고, 초록 점으로 움직여요." : "초록 점이 갈 수 있는 곳이에요."; }
      draw({ id: "m" + sel, from });
    }
    function load(i) {
      stopAuto();
      li = i; setupView = false; const L = LEVELS[li];
      resumeSet("taste", a => { a.level = "말"; a.at["말"] = { id: L.name, ok: false }; }); // 하다 나가면 이 판부터
      ps = L.movers.map(m => [m[1], m[2]]); sel = 0; got = new Set(); n = 0; done = false;
      sayEl.textContent = L.say;
      countEl.textContent = `0수 · 별 0/${L.stars.length}`;
      msg.className = "msg"; msg.textContent = `${L.name}로 별을 모두 모아 보세요. 초록 점을 누르면 움직여요.`;
      renderChips(); draw();
    }
    function renderChips() {
      chips.textContent = "";
      LEVELS.forEach((L, i) => {
        const b = document.createElement("button");
        b.className = "chip" + (i === li && !setupView ? " on" : ""); b.setAttribute("aria-pressed", i === li && !setupView);
        b.textContent = (cleared.has(i) ? "✓ " : "") + L.name;
        b.addEventListener("click", () => load(i));
        chips.appendChild(b);
      });
    }
    box.querySelector("[data-act=retry]").addEventListener("click", () => load(li));
    box.querySelector("[data-act=next]").addEventListener("click", () => load((li + 1) % LEVELS.length));
    box.querySelector("[data-act=setup]").addEventListener("click", () => {
      if (setupView) { load(li); return; }
      stopAuto(); setupView = true; renderChips(); draw();
      msg.className = "msg"; msg.textContent = "첫 상차림 한 가지 예: 위가 한(漢 · 빨강), 아래가 초(楚 · 초록). 초가 먼저 둬요.";
    });
    // 이어 풀기: 마지막에 하던 판 — 다 모았으면 다음 판(마지막 판이면 안 깬 판), 아니면 그 판
    const r = ((resumeGet("taste") || {}).at || {})["말"];
    let start = r ? LEVELS.findIndex(L => L.name === r.id) : -1;
    if (start >= 0 && r.ok) start = start + 1 < LEVELS.length ? start + 1 : Math.max(0, LEVELS.findIndex((L, i) => !cleared.has(i)));
    if (start < 0) start = Math.max(0, LEVELS.findIndex((L, i) => !cleared.has(i)));
    load(start);
  }

  const api = { LEVELS, shortest, mount };
  if (typeof module === "object" && module.exports) module.exports = api; else root.JanggiTaste = api;
})(typeof window !== "undefined" ? window : globalThis);

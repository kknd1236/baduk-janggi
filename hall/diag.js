/* 진단(2026-12-05, QA 수집 1단계 — 서버 없음) — qa/QA_서버_구성_수집_가이드.md 2 · 4.1 · 6절
   · 늘: JS 오류 · 거부된 약속 · 실패/느린 요청 · 화면에 뜬 오류 문구를 최근 50개까지 sessionStorage(bj.diag.err)에 모은다(밖으로 보내지 않음)
   · 열기: 대국실 ⚙ 설정 머리의 「진단」 단추, 또는 어디서나 Ctrl+Shift+D, 또는 BJDiag.open()
   · 화면: 판 번호 · 기기 · 엔진 다리 두 개 · 앱(타우리) 엔진 폴더 · 대국 상태(수 · 상대 · 승률 계열 출처 · 승부처) · 최근 오류 · 저장 열쇠
   · [진단 묶음 저장] → 다운로드 폴더에 진단_YYYYMMDD_HHMM.json (QA 는 qa/<회차>_qa/diag/ 에 넣음), [복사] → 클립보드
   이름 · 이메일 · IP 는 모으지 않는다. 앱의 경로 속 사용자 폴더는 러스트(diag.rs)가 「~」 로 가린다. */
(function () {
  "use strict";
  if (window.BJDiag) return;
  const KEY = "bj.diag.err", MAX = 50, SCHEMA = "bj.diag/1";
  const T = window.__TAURI_INTERNALS__;
  const now = () => new Date().toISOString();
  const short = (u) => { try { const x = new URL(u, location.href); return (x.origin === location.origin ? "" : x.origin) + x.pathname; } catch (e) { return String(u).slice(0, 120); } };

  // ── 오류 고리 버퍼
  let ring = [];
  try { ring = JSON.parse(sessionStorage.getItem(KEY) || "[]"); } catch (e) { ring = []; }
  function push(o) {
    o.t = now(); o.page = location.pathname.split("/").pop() || "index.html";
    const last = ring[ring.length - 1];
    if (last && last.kind === o.kind && last.msg === o.msg) { last.n = (last.n || 1) + 1; last.t = o.t; }
    else { ring.push(o); if (ring.length > MAX) ring.splice(0, ring.length - MAX); }
    try { sessionStorage.setItem(KEY, JSON.stringify(ring)); } catch (e) { /* 꽉 참 */ }
  }
  addEventListener("error", (e) => {
    if (e.target && e.target !== window && e.target.tagName) { push({ kind: "load", msg: "불러오기 실패: " + short(e.target.src || e.target.href || "") }); return; }
    push({ kind: "js", msg: String(e.message || "오류"), at: short(e.filename || "") + ":" + (e.lineno || 0) + ":" + (e.colno || 0), stack: e.error && e.error.stack ? String(e.error.stack).slice(0, 1500) : "" });
  }, true);
  addEventListener("unhandledrejection", (e) => {
    const r = e.reason;
    push({ kind: "promise", msg: String(r && r.message || r), stack: r && r.stack ? String(r.stack).slice(0, 1500) : "" });
  });
  // 요청: 실패 · 4xx/5xx · 5초 넘게 걸린 것만 기록(다리 찾기 127.0.0.1 연결 거부는 정상이라 「다리 찾기」로 따로 표시)
  if (window.fetch) {
    const f0 = window.fetch.bind(window);
    window.fetch = function (input, init) {
      const url = typeof input === "string" ? input : input && input.url || "", t0 = performance.now();
      const probe = /127\.0\.0\.1:87\d\d\/(status)?$/.test(url.split("?")[0]);
      return f0(input, init).then((r) => {
        const ms = Math.round(performance.now() - t0);
        if (!r.ok || ms > 5000) push({ kind: "fetch", msg: short(url) + " → " + r.status, ms, status: r.status });
        return r;
      }, (err) => {
        const ms = Math.round(performance.now() - t0), ab = err && err.name === "AbortError";
        if (!probe || ab) push({ kind: probe ? "probe" : "fetch", msg: short(url) + " → " + (ab ? "중단(시간 넘김)" : String(err && err.message || err)), ms, aborted: ab });
        throw err;
      });
    };
  }
  // 화면에 뜬 오류 문구(대국실 안내 줄 .msg 등)
  const ERR_RE = /오류|실패|응답 없음|Failed|abort|error|못 /i;
  let lastShown = "";
  function watchMsgs() {
    if (!document.body || !window.MutationObserver) return;
    new MutationObserver((ms) => {
      for (const m of ms) {
        const el = m.target.nodeType === 1 ? m.target : m.target.parentElement;
        if (!el || !el.classList || !el.closest(".msg")) continue;
        const t = (el.closest(".msg").textContent || "").trim();
        if (t && t !== lastShown && ERR_RE.test(t)) { lastShown = t; push({ kind: "shown", msg: t.slice(0, 300) }); }
      }
      addButtons();
    }).observe(document.body, { subtree: true, childList: true, characterData: true });
  }
  let longTasks = 0;
  try { new PerformanceObserver((l) => { longTasks += l.getEntries().length; }).observe({ type: "longtask", buffered: true }); } catch (e) { /* 지원 안 함 */ }

  // ── 모으기
  const withTimeout = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error("시간 넘김")), ms))]);
  async function bridgeStatus(port) {
    const c = new AbortController(), t = setTimeout(() => c.abort(), 1500), t0 = performance.now();
    try {
      const r = await fetch("http://127.0.0.1:" + port + "/status", { signal: c.signal });
      const j = await r.json();
      return { port, up: true, ms: Math.round(performance.now() - t0), state: j.state, message: j.message, version: j.version || j.engine || "", files: j.files || null };
    } catch (e) { return { port, up: false, error: e.name === "AbortError" ? "응답 없음(1.5초)" : "연결 안 됨" }; }
    finally { clearTimeout(t); }
  }
  async function appVersion() {
    if (window.BJ_APP_VERSION) return String(window.BJ_APP_VERSION);
    if (window.VERSIONS && window.VERSIONS[0]) return window.VERSIONS[0].v;
    try { const t = await (await fetch("versions.js", { cache: "no-cache" })).text(); const m = /\bv:"([\d.]+)"/.exec(t); return m ? m[1] : ""; } catch (e) { return ""; }
  }
  function assets() {
    const o = {};
    document.querySelectorAll("script[src],link[rel=stylesheet][href]").forEach((s) => {
      const u = s.getAttribute("src") || s.getAttribute("href"), m = /([^/?]+)\?v=([^&]+)/.exec(u || "");
      if (m) o[m[1]] = m[2];
    });
    return o;
  }
  async function env() {
    const e = {
      ua: navigator.userAgent, platform: (navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || "",
      lang: navigator.language, tz: (Intl.DateTimeFormat().resolvedOptions().timeZone || ""),
      screen: screen.width + "x" + screen.height + "@" + (window.devicePixelRatio || 1), window: innerWidth + "x" + innerHeight,
      touch: navigator.maxTouchPoints || 0, deviceMemoryGB: navigator.deviceMemory || null,
      jsHeapMB: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null, longTasks
    };
    if (navigator.gpu) {
      try { const a = await withTimeout(navigator.gpu.requestAdapter(), 1500); e.webgpu = a ? (a.info ? [a.info.vendor, a.info.architecture, a.info.description].filter(Boolean).join(" · ") || "있음" : "있음") : "어댑터 없음"; }
      catch (x) { e.webgpu = "확인 실패"; }
    } else e.webgpu = "없음";
    return e;
  }
  const platform = () => T ? "windows" : (window.Capacitor && window.Capacitor.getPlatform ? window.Capacitor.getPlatform() : "web");
  function prim(o, depth) { // 얕은 복사(큰 배열은 길이만)
    if (o == null || typeof o !== "object") return o;
    if (Array.isArray(o)) return o.length > 40 ? { length: o.length } : o.map((x) => prim(x, depth - 1));
    if (depth <= 0) return "…";
    const r = {}; Object.keys(o).forEach((k) => { const v = o[k]; if (typeof v !== "function") r[k] = prim(v, depth - 1); }); return r;
  }
  function game() {
    try {
      if (window.Playroom && Playroom._state) {
        const s = Playroom._state(), g = s.g, S = s.S || {};
        const out = { kind: "baduk", opp: S.opp, aiB: S.aiB, aiW: S.aiW, rank: S.rank, speed: S.speed, avaEnd: S.avaEnd, swingStop: S.swingStop, advAuto: s.advAuto, tab: s.tab, view: s.view, busy: s.busy,
          scoring: !!s.scoring, engine: s.engine ? { state: s.engine.state, message: s.engine.message, version: s.engine.version } : null, bridge: s.bridge || null };
        if (g) Object.assign(out, { n: g.moves.length, size: g.N, komi: g.komi, toPlay: g.toPlay, over: g.over ? g.over.text || true : null, sgf: g.toSGF ? g.toSGF() : "" });
        if (s.wr && s.wr.pts) {
          const pts = []; s.wr.pts.forEach((v, k) => pts.push({ n: k, w: Math.round(v.w * 1000) / 1000, src: v.src, pri: v.pri })); pts.sort((a, b) => a.n - b.n);
          const srcs = {}; pts.forEach((p) => { srcs[p.src] = (srcs[p.src] || 0) + 1; });
          out.wr = { current: s.wr.gid === s.gameId, sources: srcs, pts, swings: (s.wr.swings || []).map((x) => ({ n: x.n, d: Math.round(x.d * 1000) / 1000 })) };
        }
        if (s.avaEv && s.avaEv.gid === s.gameId) out.resign = { n: s.avaEv.n, winB: s.avaEv.winB, src: s.avaEv.src, low: s.avaEv.low, run: s.avaEv.run, due: s.avaEv.due };
        if (s.judge) out.judge = prim(s.judge, 1);
        return out;
      }
      if (window.JanggiPlay && JanggiPlay._state) {
        const s = JanggiPlay._state(), G = s.G;
        return { kind: "janggi", S: prim(s.S, 1), busy: s.busy, view: s.view, fsf: prim(s.fsf, 1),
          G: G ? { n: G.hist ? G.hist.length - 1 : 0, opp: G.opp, me: G.me, level: G.level, sets: prim(G.sets, 1), end: prim(G.end, 1), engine: G.engine } : null };
      }
    } catch (e) { return { error: String(e && e.message || e) }; }
    return null;
  }
  function storage() {
    const keys = {}, pick = {};
    try {
      for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (/^bj/.test(k)) keys[k] = (localStorage.getItem(k) || "").length; }
      ["bj.play.settings", "bj.janggi.settings"].forEach((k) => { const v = localStorage.getItem(k); if (v) try { pick[k] = JSON.parse(v); } catch (e) { pick[k] = v.slice(0, 500); } });
      const cur = localStorage.getItem("bj.play.cur"); if (cur) try { const c = JSON.parse(cur); pick["bj.play.cur"] = { n: c.n, size: c.size, S: c.S, sides: c.sides, lg: c.lg, sgf: c.sgf }; } catch (e) { /* */ }
      const lg = localStorage.getItem("bj.league.cur"); if (lg) try { const L = JSON.parse(lg); pick["bj.league.cur"] = { id: L.id, n: L.n, games: L.games ? L.games.length : 0, stopped: L.stopped }; } catch (e) { /* */ }
    } catch (e) { /* 막힘 */ }
    return { keys, values: pick };
  }
  async function collect() {
    const [version, e, kg, fsf] = await Promise.all([appVersion(), env(), bridgeStatus(8766), bridgeStatus(8779)]);
    const d = { schema: SCHEMA, created: now(), page: location.pathname.split("/").pop() || "index.html",
      app: { version, platform: platform(), assets: assets() }, env: e, bridges: { katago: kg, fsf }, game: game(), storage: storage(), errors: ring.slice() };
    if (T) {
      try { d.native = JSON.parse(await withTimeout(T.invoke("diag_info"), 8000)); if (d.native.version) d.app.version = d.native.version; d.app.install = d.native.install; } catch (x) { d.native = { error: String(x && x.message || x) }; }
      try { d.logs = JSON.parse(await withTimeout(T.invoke("diag_logs", { lines: 200 }), 8000)); } catch (x) { d.logs = { error: String(x && x.message || x) }; }
    }
    return d;
  }

  // ── 화면
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const dot = (ok) => `<span style="display:inline-block;width:.7em;height:.7em;border-radius:50%;background:${ok === true ? "#5cb85c" : ok === false ? "#d9534f" : "#e0a030"};margin-right:4px"></span>`;
  const row = (k, v) => `<tr><th style="text-align:left;padding:2px 10px 2px 0;white-space:nowrap;vertical-align:top;font-weight:600">${esc(k)}</th><td style="padding:2px 0">${v}</td></tr>`;
  function bridgeLine(b, front) {
    if (!b.up) return dot(false) + `꺼짐 — ${esc(b.error)}` + (front && front.state === "ready" ? ` <b style="color:#ff9a7a">· 화면은 「준비됨」으로 알고 있음</b>` : "");
    return dot(b.state === "ready" ? true : null) + `${esc(b.state)} · ${b.ms}ms${b.version ? " · " + esc(b.version) : ""}${b.message ? ` <small>(${esc(b.message)})</small>` : ""}`;
  }
  function render(box, d) {
    const n = d.native && !d.native.error ? d.native : null, g = d.game, kg = n && n.katago;
    let h = `<table style="border-collapse:collapse;width:100%">` +
      row("앱", `${esc(d.app.version || "?")} · ${esc(d.app.platform)}${d.app.install ? " · " + esc(d.app.install === "setup" ? "설치판" : "휴대판") : ""}`) +
      (n ? row("OS", esc(n.os)) + row("실행 중인 앱", (n.instances > 1 ? dot(false) : dot(true)) + n.instances + "개" + (n.instances > 1 ? " — 여러 개가 같은 기록 · 엔진 다리를 나눠 씀" : "")) : "") +
      row("화면", `${esc(d.env.screen)} · 창 ${esc(d.env.window)}${d.env.touch ? " · 터치 " + d.env.touch : ""}`) +
      row("그래픽", esc(n && n.gpus ? n.gpus.join(", ") : "") + (n && n.gpus ? " · " : "") + "WebGPU " + esc(d.env.webgpu)) +
      row("메모리", (d.env.jsHeapMB != null ? d.env.jsHeapMB + "MB 사용(JS)" : "—") + (d.env.deviceMemoryGB ? ` · 기기 ${d.env.deviceMemoryGB}GB+` : "") + ` · 긴 작업 ${d.env.longTasks}`) +
      row("KataGo 다리 8766", bridgeLine(d.bridges.katago, g && g.engine)) +
      row("장기 다리 8779", bridgeLine(d.bridges.fsf)) +
      (kg ? row("KataGo 폴더", `${esc(kg.dir)}<br>백엔드 <b>${esc(kg.backend || "(backend.txt 없음)")}</b> · 판 ${esc((kg.bins || []).join(", ") || "없음")}<br>모델 ${esc((kg.models || []).join(", ") || "없음")}<br>TensorRT 캐시 ${esc((kg.trtcache || []).join(", ") || "없음")}`) : "") +
      (n && n.logs && n.logs.length ? row("엔진 로그", n.logs.map((l) => `${esc(l.kind)} ${esc(l.file)} (${Math.round((l.bytes || 0) / 1024)}KB)`).join("<br>")) : "");
    if (g && g.kind === "baduk") {
      h += row("대국", g.n != null ? `${g.n}수 · ${g.size}줄 · ${esc(g.opp)}${g.opp === "aivai" ? ` (흑 ${esc(g.aiB)} · 백 ${esc(g.aiW)})` : ""}${g.over ? " · 끝: " + esc(g.over) : ""}${g.scoring ? " · 계가 중" : ""}` : "판 없음");
      if (g.wr) {
        const src = Object.keys(g.wr.sources).map((k) => `${esc(k)} ${g.wr.sources[k]}`).join(" · ");
        h += row("승률 계열", (Object.keys(g.wr.sources).length > 1 ? dot(null) : dot(true)) + `${g.wr.pts.length}점 — 출처 ${src || "없음"} · 승부처 ${g.wr.swings.length}개` + (Object.keys(g.wr.sources).length > 1 ? " <b style='color:#e0a030'>(출처 섞임)</b>" : ""));
      }
      if (g.resign) h += row("기권 카운터", `${g.resign.n}수 흑 ${Math.round((g.resign.winB || 0) * 100)}% · ${esc(g.resign.src)} · 3% 아래 ${g.resign.run || 0}수`);
    } else if (g && g.kind === "janggi") h += row("장기", g.G ? `${g.G.n}수 · ${esc(g.G.opp)}` : "판 없음");
    const keys = Object.keys(d.storage.keys);
    h += row("저장 열쇠", keys.length ? keys.map((k) => `${esc(k)} <small>${d.storage.keys[k]}자</small>`).join(" · ") : "없음");
    const errs = d.errors.slice(-10).reverse();
    h += row("최근 오류", errs.length ? errs.map((e) => `<div><small>${esc(e.t.slice(11, 19))} ${esc(e.page)} [${esc(e.kind)}]${e.n > 1 ? " ×" + e.n : ""}</small> ${esc(e.msg)}${e.at ? ` <small>${esc(e.at)}</small>` : ""}</div>`).join("") : "없음") + "</table>";
    box.innerHTML = h;
  }
  function stamp() { const d = new Date(), p = (x) => String(x).padStart(2, "0"); return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}`; }
  function save(d) {
    const blob = new Blob([JSON.stringify(d, null, 1)], { type: "application/json" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `진단_${stamp()}.json`;
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  function toast(t) { if (window.bjToast) window.bjToast(t); }
  let cur = null;
  async function open() {
    if (document.getElementById("bj-diag")) return;
    const wrap = document.createElement("div"); wrap.id = "bj-diag";
    wrap.style.cssText = "position:fixed;inset:0;z-index:2147483640;background:#0009;display:flex;align-items:center;justify-content:center;padding:10px";
    wrap.innerHTML = `<div role="dialog" aria-label="진단" style="background:#2a1a0e;color:#f3dfae;border:2px solid #c9a24a;border-radius:10px;padding:14px 16px;max-width:720px;width:100%;max-height:92vh;overflow:auto;font:14px/1.5 var(--sans,sans-serif);box-shadow:0 6px 24px #000b">
      <div style="display:flex;align-items:center;gap:8px;margin-bottom:8px"><h3 style="margin:0;flex:1;font-family:var(--serif,serif)">🩺 진단</h3>
      <button type="button" class="btn" data-k="re">다시 보기</button><button type="button" class="btn" data-k="x" aria-label="닫기">닫기</button></div>
      <p style="margin:0 0 8px;font-size:13px;opacity:.85">문제를 알릴 때 「진단 묶음 저장」 파일을 함께 보내 주세요. 이 기기 안에서만 모으며 밖으로 보내지 않습니다. 이름 · 이메일 · IP 는 들어가지 않아요.</p>
      <div data-k="body" style="overflow-wrap:anywhere">모으는 중…</div>
      <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:10px;flex-wrap:wrap"><button type="button" class="btn" data-k="clr">오류 기록 비우기</button><button type="button" class="btn" data-k="copy">복사</button><button type="button" class="btn" data-k="save"><b>진단 묶음 저장</b></button></div></div>`;
    document.body.appendChild(wrap);
    const q = (k) => wrap.querySelector(`[data-k="${k}"]`), body = q("body");
    const load = async () => { body.textContent = "모으는 중…"; try { cur = await collect(); render(body, cur); } catch (e) { body.textContent = "모으기 실패: " + (e && e.message || e); } };
    const close = () => { wrap.remove(); removeEventListener("keydown", onKey, true); };
    const onKey = (e) => { if (e.key === "Escape") { e.stopPropagation(); close(); } };
    addEventListener("keydown", onKey, true);
    wrap.addEventListener("click", (e) => { if (e.target === wrap) close(); });
    q("x").onclick = close; q("re").onclick = load;
    q("save").onclick = async () => { if (!cur) await load(); save(cur); toast("다운로드 폴더에 진단 파일을 저장했어요"); };
    q("copy").onclick = async () => { if (!cur) await load(); try { await navigator.clipboard.writeText(JSON.stringify(cur, null, 1)); toast("진단 내용을 복사했어요"); } catch (e) { toast("복사가 막혔어요 — 「진단 묶음 저장」을 써 주세요"); } };
    q("clr").onclick = () => { ring = []; try { sessionStorage.removeItem(KEY); } catch (e) { /* */ } load(); };
    load();
  }
  // 대국실 · 장기 대국실 ⚙ 설정 머리에 「진단」 단추
  function addButtons() {
    document.querySelectorAll(".pr-sethead, .jp-sethead").forEach((h) => {
      if (h.querySelector("[data-bj-diag]")) return;
      const b = document.createElement("button"); b.type = "button"; b.className = "btn"; b.dataset.bjDiag = "1"; b.textContent = "🩺 진단";
      b.title = "판 번호 · 엔진 다리 · 최근 오류 보기, 진단 파일 저장(Ctrl+Shift+D)"; b.style.marginLeft = "8px";
      b.addEventListener("click", open); h.appendChild(b);
    });
    const f = document.querySelector("footer"); // 바닥글에도 작은 단추(장기 대국실처럼 설정 머리가 없는 곳)
    if (f && !f.querySelector("[data-bj-diag]")) {
      const b = document.createElement("button"); b.type = "button"; b.dataset.bjDiag = "1"; b.textContent = "🩺 진단";
      b.title = "진단 보기(Ctrl+Shift+D)"; b.style.cssText = "margin-left:10px;background:none;border:0;color:inherit;opacity:.7;cursor:pointer;font:inherit;text-decoration:underline";
      b.addEventListener("click", open); f.appendChild(b);
    }
  }
  addEventListener("keydown", (e) => { if (e.ctrlKey && e.shiftKey && (e.key === "D" || e.key === "d")) { e.preventDefault(); open(); } }, true);
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => { watchMsgs(); addButtons(); }); else { watchMsgs(); addButtons(); }
  window.BJDiag = { open, collect, errors: () => ring.slice() };
})();

/* 바깥 틀(shell.html)의 일 — 방 iframe 열기, 주소 · 제목 따라가기, 앱(타우리 · 안드로이드)이 맨 위 창에만 해 주던 일을 방에도.
   음악은 bgm.js 가 튼다. 방 페이지는 shell_boot.js 로 이 틀에 들어온다. (old_game_training 의 shell.js 와 같은 짜임) */
(() => {
  "use strict";
  const fr = document.getElementById("room");
  let p = new URLSearchParams(location.search).get("p") || "index.html";
  if (!(/^[A-Za-z0-9_-]+\.html(\?[^#]*)?$/.test(p) || /^\.\.\/(baduk|janggi|omok|hakwon)\/[\w\/.-]+\.md$/.test(p)) || /^shell\.html/.test(p)) p = "index.html";   // 이 폴더의 방과 교재 글(.md)만
  const W = () => { try { const w = fr.contentWindow; if (w && w.document) return w; } catch (e) {} return null; };

  // 주소 · 제목: 방이 바뀌거나 방이 #칸 을 바꾸면 바깥 주소도 바꾼다(새로 고침 · 즐겨찾기가 그 방 · 그 칸으로)
  let last = "";
  function sync() {
    const w = W(); if (!w) return;
    const l = w.location; if (l.protocol === "about:") return;
    const base = location.pathname.replace(/[^/]*$/, ""), up = base.replace(/[^/]+\/$/, "");   // …/hall/ 과 그 위 …/
    const rel = l.pathname.startsWith(base) ? l.pathname.slice(base.length) : l.pathname.startsWith(up) ? "../" + l.pathname.slice(up.length) : (l.pathname.split("/").pop() || "index.html");
    const url = "shell.html?p=" + encodeURIComponent((rel || "index.html") + l.search) + l.hash;
    if (url !== last) { last = url; try { history.replaceState(history.state, "", url); } catch (e) {} }
    const t = w.document.title; if (t && document.title !== t) document.title = t;
  }
  setInterval(sync, 400);

  const tauri = () => window.__TAURI_INTERNALS__;
  function hook(w) {
    // 타우리 main.rs 의 KEYS_JS(F11 · Ctrl+R)는 맨 위 창에만 들어간다 — 방 안에서 눌러도 똑같이
    if (tauri()) {
      w.addEventListener("keydown", e => {
        if (e.defaultPrevented) return;
        if (e.key === "F11") { e.preventDefault(); tauri().invoke("toggle_fullscreen"); }
        else if (e.ctrlKey && (e.key === "r" || e.key === "R")) { e.preventDefault(); location.reload(); }
      }, true);
    }
    // 바깥 사이트로 가는 보통 링크는 맨 위 창에서 — 방 iframe 안에 남의 사이트가 뜨지 않게(앱은 그 이동을 바깥 브라우저로 넘긴다)
    w.addEventListener("click", e => {
      if (e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey) return;
      const a = e.target && e.target.closest && e.target.closest("a[href]");
      if (!a || (a.target && a.target !== "_self" && a.target !== "_top")) return;
      let u; try { u = new URL(a.href, w.location.href); } catch (x) { return; }
      if (!/^https?:$/.test(u.protocol) || u.origin === location.origin) return;
      e.preventDefault(); location.href = u.href;
    });
    try { w.focus(); } catch (e) {}
  }
  fr.addEventListener("load", () => {
    const w = W(); if (!w || w.location.protocol === "about:") return;
    sync(); hook(w);
    if (window.BGM) window.BGM.attach(w);
  });
  fr.src = p + location.hash;

  // 안드로이드 뒤로(app_bridge.js 의 bjBack 을 앱이 맨 위 창에서 부른다): 열린 창을 닫고 → 방이면 대청으로 → 대청이면 'exit'
  const back = () => {
    const w = W();
    try { if (w && w.Win && w.Win.back && w.Win.back()) return "page"; } catch (e) {}
    // 방마다 제 「나가기」(← 바둑방 · ← 놀이판 …)로 — 판이 걸려 있으면 그 방의 확인 창을 거친다(nav.js)
    try { if (w && w.BJNav && w.BJNav.back()) return "page"; } catch (e) {}
    try {
      const pg = w && w.location.pathname.split("/").pop();
      if (w && pg && pg !== "index.html") { w.location.href = "index.html"; return "page"; }
    } catch (e) {}
    return "exit";
  };
  try { Object.defineProperty(window, "bjBack", { configurable: true, get: () => back, set: () => {} }); } catch (e) { window.bjBack = back; }
  // 열쇠(키보드)는 방이 받아야 한다
  addEventListener("focus", () => { const w = W(); if (w) try { w.focus(); } catch (e) {} });
})();

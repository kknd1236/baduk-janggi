/* 공용 길잡이 window.BJNav — 모든 방(대청 아래 쪽)에 shell_boot.js 가 붙인다(2026-12-02, 나가기 점검).
   · 나가기 찾기: [data-exit] → 없으면 글이 「←」로 시작하는 쪽 링크(← 대청 · ← 바둑방 …).
   · 떠 있는 나가기: 나가기가 화면 밖으로 밀려나면(아래로 내림 · 가로 막대 끝) 왼쪽 위에 같은 단추를 띄운다.
   · 나가기 확인: 쪽이 window.BJNavGuard = () => ({ title, body, ok, cancel }) | null 을 두면, 쪽 링크를 누를 때
     브라우저 confirm 대신 이 창으로 묻는다(놀이판 — 건 돈이 걸린 판). 이 파일이 못 뜨면 쪽의 옛 confirm 이 그대로 일한다.
   · BJNav.back(): 안드로이드 뒤로 · Alt+← — 열린 확인 창 닫기 → 나가기 누르기(확인 창도 거친다). shell.js 가 부른다.
   · BJNav.ask({ title, body, ok, cancel, danger }) → Promise<boolean>: 쪽에서 쓰는 꾸민 확인 창.
   · 방에 들어올 때 살짝 밝아지기(움직임 줄이기 설정이면 없음). */
(function () {
  "use strict";
  if (window.BJNav) return;
  var doc = document, root = doc.documentElement;
  var page = (location.pathname.split("/").pop() || "index.html");
  var isHall = page === "index.html" || page === "shell.html";

  var css = "" +
    "@keyframes bjnavIn{from{opacity:0}to{opacity:1}}" +
    "html.bjnav-enter body{animation:bjnavIn .22s ease-out both}" +
    "@media (prefers-reduced-motion:reduce){html.bjnav-enter body{animation:none}}" +
    ".bjnav-fab{position:fixed;z-index:9990;left:max(10px,env(safe-area-inset-left));top:max(10px,env(safe-area-inset-top));" +
      "display:inline-flex;align-items:center;gap:6px;min-height:44px;padding:0 16px 0 12px;border-radius:999px;" +
      "font-weight:600;font-size:14px;line-height:1;font-family:inherit;letter-spacing:-.01em;color:#f6efe2;background:rgba(30,27,23,.78);" +
      "-webkit-backdrop-filter:blur(12px) saturate(1.4);backdrop-filter:blur(12px) saturate(1.4);" +
      "border:1px solid rgba(255,255,255,.14);box-shadow:0 6px 20px rgba(0,0,0,.28);cursor:pointer;" +
      "opacity:0;transform:translateY(-8px) scale(.96);pointer-events:none;transition:opacity .18s,transform .18s;-webkit-tap-highlight-color:transparent}" +
    ".bjnav-fab.show{opacity:1;transform:none;pointer-events:auto}" +
    ".bjnav-fab:hover{background:rgba(30,27,23,.9)}.bjnav-fab:active{transform:scale(.96)}" +
    ".bjnav-fab:focus-visible{outline:3px solid #e9cf8a;outline-offset:2px}" +
    ".bjnav-fab svg{width:18px;height:18px;flex:none}" +
    "html.win-open .bjnav-fab,html.bjnav-asking .bjnav-fab{opacity:0;pointer-events:none}" +
    "@media print{.bjnav-fab{display:none}}" +
    ".bjnav-ask{position:fixed;inset:0;z-index:9995;display:grid;place-items:center;padding:20px;background:rgba(18,14,10,.5);" +
      "-webkit-backdrop-filter:blur(3px);backdrop-filter:blur(3px);opacity:0;transition:opacity .16s}" +
    ".bjnav-ask.show{opacity:1}" +
    ".bjnav-box{width:min(380px,100%);box-sizing:border-box;padding:22px 22px 18px;border-radius:20px;background:#fbf7ef;color:#1e1b17;" +
      "box-shadow:0 24px 60px rgba(0,0,0,.35);font-family:inherit;transform:translateY(10px) scale(.97);transition:transform .18s cubic-bezier(.2,.9,.3,1.2)}" +
    ".bjnav-ask.show .bjnav-box{transform:none}" +
    ".bjnav-box h2{margin:0 0 8px;font-weight:700;font-size:18px;line-height:1.35;font-family:inherit;letter-spacing:-.02em}" +
    ".bjnav-box p{margin:0 0 18px;font-size:15px;line-height:1.6;color:#5a5249;word-break:keep-all}" +
    ".bjnav-row{display:flex;gap:8px}" +
    ".bjnav-row button{flex:1;min-height:48px;border-radius:12px;border:0;font-weight:600;font-size:15px;line-height:1;font-family:inherit;cursor:pointer;-webkit-tap-highlight-color:transparent}" +
    ".bjnav-row .no{background:#ece4d6;color:#1e1b17}.bjnav-row .no:hover{background:#e3d9c8}" +
    ".bjnav-row .yes{background:#1e1b17;color:#f6efe2}.bjnav-row .yes:hover{background:#000}" +
    ".bjnav-row .yes.danger{background:#b23a2b}.bjnav-row .yes.danger:hover{background:#962e21}" +
    ".bjnav-row button:active{transform:scale(.97)}.bjnav-row button:focus-visible{outline:3px solid #c9a24a;outline-offset:2px}" +
    ":root[data-theme=dark] .bjnav-box{background:#27231e;color:#f3ead8}:root[data-theme=dark] .bjnav-box p{color:#c9bfae}" +
    ":root[data-theme=dark] .bjnav-row .no{background:#3a342c;color:#f3ead8}:root[data-theme=dark] .bjnav-row .yes{background:#f3ead8;color:#1e1b17}" +
    "@media (prefers-reduced-motion:reduce){.bjnav-ask,.bjnav-box,.bjnav-fab{transition:none}}";

  function addStyle() { var s = doc.createElement("style"); s.id = "bjnav-css"; s.textContent = css; (doc.head || root).appendChild(s); }

  // ── 꾸민 확인 창
  var asking = null;
  function ask(o) {
    o = o || {};
    if (asking) asking.done(false);
    return new Promise(function (res) {
      var prev = doc.activeElement;
      var wrap = doc.createElement("div"); wrap.className = "bjnav-ask";
      var box = doc.createElement("div"); box.className = "bjnav-box";
      box.setAttribute("role", "alertdialog"); box.setAttribute("aria-modal", "true");
      var h = doc.createElement("h2"); h.id = "bjnav-ask-t"; h.textContent = o.title || "나갈까요?";
      box.setAttribute("aria-labelledby", h.id); box.appendChild(h);
      if (o.body) { var p = doc.createElement("p"); p.id = "bjnav-ask-b"; p.textContent = o.body; box.setAttribute("aria-describedby", p.id); box.appendChild(p); }
      var row = doc.createElement("div"); row.className = "bjnav-row";
      var no = doc.createElement("button"); no.type = "button"; no.className = "no"; no.textContent = o.cancel || "계속하기";
      var yes = doc.createElement("button"); yes.type = "button"; yes.className = "yes" + (o.danger ? " danger" : ""); yes.textContent = o.ok || "나가기";
      row.appendChild(no); row.appendChild(yes); box.appendChild(row); wrap.appendChild(box);
      var over = false;
      function done(v) {
        if (over) return; over = true; asking = null;
        root.classList.remove("bjnav-asking");
        doc.removeEventListener("keydown", key, true);
        wrap.classList.remove("show"); setTimeout(function () { wrap.remove(); }, 170);
        try { if (prev && prev.focus) prev.focus({ preventScroll: true }); } catch (e) {}
        res(v);
      }
      function key(e) {
        if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); done(false); }
        else if (e.key === "Tab") { e.preventDefault(); (doc.activeElement === yes ? no : yes).focus(); }
      }
      no.addEventListener("click", function () { done(false); });
      yes.addEventListener("click", function () { done(true); });
      wrap.addEventListener("click", function (e) { if (e.target === wrap) done(false); });
      doc.addEventListener("keydown", key, true);
      doc.body.appendChild(wrap); root.classList.add("bjnav-asking");
      asking = { done: done };
      requestAnimationFrame(function () { wrap.classList.add("show"); });
      setTimeout(function () { try { no.focus({ preventScroll: true }); } catch (e) {} }, 20);   // 실수로 나가지 않게 「계속」에 먼저
    });
  }

  // ── 나가기 단추 찾기
  function exitEl() {
    var el = doc.querySelector("[data-exit]");
    if (el) return el;
    var as = doc.querySelectorAll("a[href]");
    for (var i = 0; i < as.length; i++) {
      var a = as[i], t = (a.textContent || "").trim();
      if (t.charAt(0) === "←" && /\.html(\?|#|$)/.test(a.getAttribute("href") || "")) return a;
    }
    return null;
  }
  function label(el) { return ((el.getAttribute("aria-label") || el.textContent || "").trim().replace(/^←\s*/, "")) || "나가기"; }

  // ── 쪽 링크를 누를 때 확인(BJNavGuard)
  var leaving = false;
  doc.addEventListener("click", function (e) {
    if (leaving || e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    var g = window.BJNavGuard; if (typeof g !== "function") return;
    var a = e.target && e.target.closest && e.target.closest("a[href]"); if (!a) return;
    if (a.target && a.target !== "_self") return;
    if (a.hasAttribute("download")) return;
    var u; try { u = new URL(a.href, location.href); } catch (x) { return; }
    if (u.origin !== location.origin || (u.pathname === location.pathname && u.search === location.search)) return;   // #칸만 바꾸는 링크는 그냥
    var q; try { q = g(u); } catch (x) { q = null; }
    if (!q) return;
    e.preventDefault(); e.stopImmediatePropagation();
    ask(q).then(function (ok) { if (ok) { leaving = true; location.href = u.href; } });
  }, true);

  // ── 떠 있는 나가기
  var fab = null, watched = null, io = null, seen = true;
  function fabFor(el) {
    if (!fab) {
      fab = doc.createElement("button"); fab.type = "button"; fab.className = "bjnav-fab";
      fab.addEventListener("click", function () { back(true); });
      doc.body.appendChild(fab);
    }
    var name = label(el);
    fab.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>';
    fab.appendChild(doc.createTextNode(name));
    fab.setAttribute("aria-label", name + "(으)로 나가기");
    fab.tabIndex = -1;
  }
  function showFab(on) { if (!fab) return; fab.classList.toggle("show", on); fab.tabIndex = on ? 0 : -1; fab.setAttribute("aria-hidden", on ? "false" : "true"); }
  function watch() {
    var el = exitEl();
    if (el === watched) return;
    watched = el;
    if (io) { io.disconnect(); io = null; }
    if (!el) { showFab(false); return; }
    fabFor(el);
    if (!("IntersectionObserver" in window)) return;
    io = new IntersectionObserver(function (es) {
      var r = es[es.length - 1];
      seen = r.isIntersecting && r.intersectionRatio >= 0.85;
      showFab(!seen);
    }, { threshold: [0, 0.5, 0.85, 1] });
    io.observe(el);
  }

  // ── 뒤로(안드로이드 뒤로 · Alt+← · 떠 있는 단추)
  function back(fromFab) {
    if (asking) { asking.done(false); return true; }
    var el = watched && doc.contains(watched) ? watched : exitEl();
    if (!el) return false;
    if (!fromFab && seen) { try { el.focus({ preventScroll: true }); } catch (e) {} }
    el.click();
    return true;
  }
  doc.addEventListener("keydown", function (e) {
    if (e.altKey && e.key === "ArrowLeft" && !e.ctrlKey && !e.metaKey && !e.defaultPrevented) {
      if (window.Win && window.Win.current) return;
      if (back()) e.preventDefault();
    }
  });

  window.BJNav = { ask: ask, back: back, exit: exitEl, refresh: function () { watched = null; watch(); } };

  function start() {
    addStyle();
    if (isHall) return;
    watch();
    // 나가기가 늦게 그려지는 쪽(놀이판 띠 · 대국실)도 따라잡는다
    var n = 0, t = setInterval(function () { watch(); if (++n > 20) clearInterval(t); }, 250);
  }
  root.classList.add("bjnav-enter");
  setTimeout(function () { root.classList.remove("bjnav-enter"); }, 400);
  if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", start); else start();
})();

/* 장면 위에 뜨는 창 — 대청 · 바둑방 · 장기방(2026-11-28 화면 개편)
   예전에는 장면 그림 아래로 사활 · 끝내기 · 달력 · 기록 · 이야기 · 영상 칸이 길게 쌓여 아래로 내려야 했다.
   이제 장면이 화면을 채우고, 장면 속 물건(핫스팟)이나 아래쪽 작은 메뉴를 누르면 그 칸이 창으로 떠서 장면 위에서 열린다.
   (old_game_training 의 방 구조 — room_nav.js · play_window.js — 처럼: 방은 그대로, 할 일은 창으로)

   Win.setup({ wins: { 열쇠: { title, els: [칸 id …], wide } }, menu: [{ win: 열쇠, label } | { href, label }], title })
   · 칸(section · div)은 그 자리에서 창 안으로 옮겨진다 — 칸을 만드는 모듈(tsumego.js 등)은 그대로 쓴다.
   · 창을 열면 주소에 #열쇠 를 붙인다(다른 방에서 index.html#tsumego 로 오면 그 창이 열려 있다). 닫으면 지운다.
   · Esc · 바깥 누르기 · ✕ 로 닫는다. 안드로이드 뒤로 단추는 shell.js 가 Win.back() 을 먼저 부른다.
   · 휴대폰(좁은 화면)에서는 아래에서 올라오는 서랍, 넓은 화면에서는 가운데 창. */
(function () {
  "use strict";
  const root = document.documentElement;
  const W = {}, order = [];
  let cur = null, opener = null;
  const h = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

  function build(key, def) {
    const win = h("div", "win" + (def.wide ? " wide" : "") + (def.cls ? " " + def.cls : "")); win.id = "win-" + key; win.hidden = true;
    const back = h("div", "win-back"); back.dataset.close = "";
    const box = h("div", "win-box"); box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true"); box.setAttribute("aria-label", def.title);
    const head = h("div", "win-head");
    head.append(h("b", null, def.title));
    const x = h("button", "win-x", "✕"); x.type = "button"; x.setAttribute("aria-label", "닫고 장면으로"); x.dataset.close = "";
    head.append(x);
    const body = h("div", "win-body");
    (def.els || []).forEach(id => { const el = document.getElementById(id); if (el) { el.style.marginTop = ""; el.style.gridColumn = ""; body.appendChild(el); } });
    if (def.html) body.insertAdjacentHTML("beforeend", def.html);
    // 칸이 여럿인 창(달력 · 기록): 넓은 화면은 나란히, 좁은 휴대폰은 머리의 쪽 단추로 하나씩(창 안에서도 내릴 일 없게)
    if (def.tabs) {
      win.classList.add("tabbed");
      const bar = h("div", "win-tabs"); bar.setAttribute("role", "tablist");
      const kids = [...body.children];
      const show = i => { kids.forEach((k, j) => k.classList.toggle("cur", i === j)); [...bar.children].forEach((b, j) => { b.classList.toggle("on", i === j); b.setAttribute("aria-selected", i === j); }); };
      def.tabs.forEach((t, i) => { const b = h("button", null, t); b.type = "button"; b.setAttribute("role", "tab"); b.addEventListener("click", () => show(i)); bar.appendChild(b); });
      head.insertBefore(bar, x); show(0);
    }
    box.append(head, body); win.append(back, box);
    win.addEventListener("click", e => { if (e.target.closest("[data-close]")) close(); });
    document.body.appendChild(win);
    W[key] = { win, box, def }; order.push(key);
  }

  function open(key, noHash) {
    const w = W[key]; if (!w) return false;
    if (cur && cur !== key) close(true);
    if (cur === key) return true;
    opener = document.activeElement;
    w.win.hidden = false; root.classList.add("win-open");
    requestAnimationFrame(() => w.win.classList.add("show"));
    cur = key;
    menuMark();
    if (!noHash) try { history.replaceState(history.state, "", "#" + key); } catch (e) {}
    const f = w.box.querySelector(".win-body button, .win-body [tabindex='0'], .win-body a, .win-x");
    setTimeout(() => { try { (f || w.box).focus({ preventScroll: true }); } catch (e) {} }, 30);
    window.dispatchEvent(new CustomEvent("win:open", { detail: key }));
    return true;
  }
  function close(silent) {
    if (!cur) return false;
    const w = W[cur], was = cur; cur = null;
    w.win.classList.remove("show"); w.win.hidden = true; root.classList.remove("win-open");
    // 창 안에서 틀던 영상은 끈다(배경 음악 소리도 돌아온다)
    w.box.querySelectorAll("iframe[src*='youtube']").forEach(f => { const s = f.closest(".tv-screen"); f.remove(); if (s && s.__tvReset) s.__tvReset(); });
    menuMark();
    if (!silent) {
      try { history.replaceState(history.state, "", location.pathname + location.search); } catch (e) {}
      try { if (opener && opener.focus) opener.focus({ preventScroll: true }); } catch (e) {}
    }
    window.dispatchEvent(new CustomEvent("win:close", { detail: was }));
    return true;
  }

  let menuEl;
  function menuMark() { if (menuEl) menuEl.querySelectorAll("[data-win]").forEach(b => b.classList.toggle("on", b.dataset.win === cur)); }
  function menu(items, title) {
    menuEl = h("nav", "stage-menu"); menuEl.setAttribute("aria-label", "이 방에서 할 일");
    if (title) menuEl.append(h("span", "stage-title", title));
    // 나가기(← 대청)는 맨 앞에 붙박아 둔다 — 휴대폰에서 가로 막대 끝에 숨지 않게(2026-12-02)
    items = items.filter(it => /^←/.test(it.label)).concat(items.filter(it => !/^←/.test(it.label)));
    items.forEach(it => {
      let b;
      if (it.win) { b = h("button", "mi", it.label); b.type = "button"; b.dataset.win = it.win; b.addEventListener("click", () => cur === it.win ? close() : open(it.win)); }
      else if (/^←/.test(it.label)) { b = h("a", "mi exit"); b.href = it.href; b.dataset.exit = ""; b.setAttribute("aria-label", it.label.replace(/^←\s*/, "") + "(으)로 나가기"); b.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>'; b.append(it.label.replace(/^←\s*/, "")); }
      else { b = h("a", "mi go", it.label); b.href = it.href; }
      if (it.hint) b.title = it.hint;
      menuEl.appendChild(b);
    });
    document.body.appendChild(menuEl);
  }

  function fromHash() { const k = decodeURIComponent(location.hash.slice(1)); if (k && W[k]) open(k, true); else if (!k && cur) close(true); }
  document.addEventListener("keydown", e => { if (e.key === "Escape" && cur) { e.preventDefault(); close(); } }, true);
  window.addEventListener("hashchange", fromHash);

  window.Win = {
    setup(o) {
      root.classList.add("stage");
      Object.keys(o.wins || {}).forEach(k => build(k, o.wins[k]));
      if (o.menu) menu(o.menu, o.title);
      fromHash();
    },
    open, close: () => close(),
    back: () => close(),
    get current() { return cur; },
    opener: key => () => open(key)
  };
})();

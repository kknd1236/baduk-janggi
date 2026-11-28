/* 텔레비전 — 영상실(videos.html)과 대청 「영상 선반」 창이 함께 쓴다(2026-11-28).
   예전에는 채널을 누르면 유튜브로 넘어갔다. 이제 텔레비전 화면 안에서 유튜브 퍼가기(youtube-nocookie.com)로 바로 튼다.
   · 자료: videos_data.js(window.BJ_VIDEOS, tools/find_videos.py 가 퍼가기를 확인해 만듦).
   · 채널은 그 채널이 올린 영상 재생목록(UU…)을 최근 것부터, 안 되면 대표 영상 한 편을 튼다.
   · 퍼가기가 확인 안 된 것(ok: false)만 「유튜브에서 보기 ↗」로 남긴다.
   · 화면에 영상이 떠 있는 동안 배경 음악(bgm.js)은 소리를 줄인다 — 엔진이 방 안의 유튜브 iframe 을 보고 스스로 줄인다.
   TV.mount(상자, { group: "baduk" }) */
(function () {
  "use strict";
  const D = window.BJ_VIDEOS;
  const h = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const embed = it => {
    const q = "autoplay=1&rel=0&playsinline=1&modestbranding=1";
    if (it.p && it.v0) return `https://www.youtube-nocookie.com/embed/${it.v0}?list=${it.p}&${q}`;   // 재생목록: 퍼가기 되는 첫 영상부터
    return it.p ? `https://www.youtube-nocookie.com/embed/videoseries?list=${it.p}&${q}` : `https://www.youtube-nocookie.com/embed/${it.v}?${q}`;
  };
  const thumb = it => (it.v || it.v0) ? `https://i.ytimg.com/vi/${it.v || it.v0}/hqdefault.jpg` : "";

  // 장기 영상 목록(janggi_videos.js, 장기왕 세션이 만듦)이 있으면 「장기 영상」 편성으로 더한다.
  // 받아들이는 꼴: { groups: [...] } 또는 항목 배열 [{ v | id | p, t | title, by | channel, len, ok }] — 퍼가기 표시(ok)가 없으면 영상 · 재생목록은 튼다.
  function janggiExtra() {
    const J = window.BJ_JANGGI_VIDEOS || window.JANGGI_VIDEOS;
    if (!J || !D || D.__janggi) return;
    D.__janggi = true;
    const norm = it => {
      const v = it.v || it.id || it.video, p = it.p || it.list;
      return Object.assign({}, it, { v, p, t: it.t || it.title || "장기 영상", by: it.by || it.channel || "", len: it.len || "",
        ok: it.ok != null ? !!it.ok : !!(v || p), url: it.url || (v ? "https://www.youtube.com/watch?v=" + v : p ? "https://www.youtube.com/playlist?list=" + p : "") });
    };
    const gs = Array.isArray(J) ? [{ key: "janggi2", name: "장기 영상", kanji: "將", about: "장기 영상 — 장기왕 세션이 고른 목록", items: J }] : (J.groups || []);
    // 같은 이름의 편성(「장기 채널」)은 하나로 — 장기왕 세션 목록에 없는 대청 쪽 항목만 뒤에 붙이고, 열쇠는 janggi 로 둔다(#janggi 주소)
    const mine = D.groups.find(g => g.key === "janggi");
    gs.forEach((g, i) => {
      const ng = Object.assign({ key: "janggi" + (i + 2), name: "장기 영상", kanji: "將", about: "" }, g, { items: (g.items || []).map(norm), side: "janggi" });
      if (mine && ng.name === mine.name) {
        const has = new Set(ng.items.map(it => it.url || it.v || it.p));
        mine.items.forEach(it => { if (!has.has(it.url || it.v || it.p)) ng.items.push(it); });
        ng.key = "janggi"; D.groups.splice(D.groups.indexOf(mine), 1);
      }
      D.groups.push(ng);
    });
    // 첫 장기 편성이 #janggi 로 열리게(대청 쪽 「장기 채널」을 합치지 않았을 때)
    if (!D.groups.some(g => g.key === "janggi")) { const f = D.groups.find(g => g.side === "janggi"); if (f) f.key = "janggi"; }
  }
  // 편성 줄: 바둑 강의(김성룡 · 바둑연우, 맨 앞) · 바둑 · 장기
  const sideOf = g => g.lecture || /^lec_/.test(g.key) ? "lecture" : g.side || (["ebs", "kbs", "baduk"].includes(g.key) ? "baduk" : "janggi");
  const SIDE = { lecture: ["바둑 강의 · 김성룡 · 바둑연우", 0], baduk: ["바둑", 1], janggi: ["장기", 2] };

  function mount(box, opt) {
    janggiExtra();
    opt = opt || {};
    if (!D) { box.textContent = "영상 목록(videos_data.js)을 읽지 못했어요."; return; }
    // opt.sides: 보일 줄(["lecture","baduk"] = 바둑만, ["janggi"] = 장기만) · opt.first: 먼저 보일 줄(영상실은 들어온 방에 맞춰)
    const groups = D.groups.filter(g => (!opt.only || opt.only.includes(g.key)) && (!opt.sides || opt.sides.includes(sideOf(g))));
    const rank = g => { const sd = sideOf(g); return (opt.first && (opt.first === sd || opt.first === "baduk" && sd === "lecture") ? -10 : 0) + SIDE[sd][1]; };
    groups.sort((a, b) => rank(a) - rank(b));
    let g = groups.find(x => x.key === opt.group) || groups[0], sel = null;
    if (!g) { box.textContent = "보일 영상이 없어요."; return; }

    const room = h("div", "tvroom" + (opt.compact ? " compact" : ""));
    const set = h("div", "tv-set");
    const screen = h("div", "tv-screen");
    const now = h("div", "tv-now");
    set.append(screen, now);
    const knobs = h("div", "tv-knobs"); knobs.setAttribute("aria-hidden", "true"); knobs.append(h("i"), h("i"));
    set.appendChild(knobs);
    const guide = h("div", "tv-guide");
    const tabs = h("div", "tv-tabs"); tabs.setAttribute("role", "tablist");
    const about = h("p", "tv-about");
    const list = h("ol", "tv-list");
    guide.append(tabs, about, list);
    room.append(set, guide);
    box.appendChild(room);

    function showScreen(play) {
      screen.textContent = ""; screen.classList.toggle("on", !!play);
      const it = sel;
      if (!it) return;
      if (play && it.ok) {
        const f = document.createElement("iframe");
        f.src = embed(it); f.title = it.t; f.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen"; f.allowFullscreen = true;
        f.referrerPolicy = "strict-origin-when-cross-origin";
        f.src += "&enablejsapi=1&origin=" + encodeURIComponent(location.origin);
        const listen = () => { try { f.contentWindow.postMessage(JSON.stringify({ event: "listening", id: 1, channel: "widget" }), "*"); } catch (e) {} };
        f.addEventListener("load", () => { listen(); setTimeout(listen, 1000); setTimeout(listen, 3000); });
        screen.appendChild(f);
        return;
      }
      if (thumb(it)) { const img = h("img"); img.src = thumb(it); img.alt = ""; img.loading = "lazy"; screen.appendChild(img); }
      else screen.appendChild(h("span", "tv-card", g.kanji || "映"));
      if (it.ok) {
        const b = h("button", "tv-play", "▶ 틀기"); b.type = "button"; b.setAttribute("aria-label", it.t + " — 텔레비전에서 틀기");
        b.addEventListener("click", () => showScreen(true)); screen.appendChild(b);
      } else {
        const a = h("a", "tv-play", "유튜브에서 보기 ↗"); a.href = it.url; a.target = "_blank"; a.rel = "noopener"; screen.appendChild(a);
      }
    }
    screen.__tvReset = () => showScreen(false);
    function pick(it, play) {
      sel = it;
      list.querySelectorAll("li").forEach(li => li.classList.toggle("cur", li.__it === it));
      now.textContent = "";
      now.append(h("b", null, it.t));
      const m = h("small", null, (it.by || "") + (it.len ? " · " + it.len : "") + (it.p && it.p.startsWith("UU") ? " · 채널 영상을 최근 것부터" : "") + " · ");
      const a = h("a", null, "유튜브에서 보기 ↗"); a.href = it.url; a.target = "_blank"; a.rel = "noopener"; m.appendChild(a);
      now.appendChild(m);
      showScreen(play);
    }
    function renderTabs() {
      tabs.textContent = "";
      let side = "";
      groups.forEach(x => {
        if (sideOf(x) !== side) { side = sideOf(x); const l = h("span", "tv-side", SIDE[side][0]); tabs.appendChild(l); }   // 바둑 | 장기 줄 나눔
        const b = h("button", "tv-tab" + (x === g ? " on" : ""), x.name); b.type = "button"; b.setAttribute("role", "tab"); b.setAttribute("aria-selected", x === g);
        b.addEventListener("click", () => { g = x; renderTabs(); renderList(); pick(g.items[0], false); });
        tabs.appendChild(b);
      });
    }
    function renderList() {
      about.textContent = g.about;
      list.textContent = "";
      g.items.forEach(it => {
        const li = h("li"); li.__it = it; li.tabIndex = 0; li.setAttribute("role", "button");
        li.append(h("b", null, it.t), h("small", null, (it.by || "") + (it.len ? " · " + it.len : "") + (it.ok ? "" : " · 유튜브에서만")));
        const go = () => pick(it, it.ok);
        li.addEventListener("click", go);
        li.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go(); } });
        list.appendChild(li);
      });
    }
    renderTabs(); renderList(); pick(g.items[0], false);
    return { stop: () => showScreen(false), group: k => { const x = groups.find(y => y.key === k); if (x) { g = x; renderTabs(); renderList(); pick(g.items[0], false); } } };
  }
  // 유튜브가 알려 주는 재생 상태를 iframe 에 적는다(data-yt-state: 1 재생 · 2 멈춤 · 0 끝 · 3 불러오는 중) — bgm.js 가 보고 소리를 줄였다 올린다
  window.addEventListener("message", e => {
    let host = ""; try { host = new URL(e.origin).hostname; } catch (x) { return; }
    if (!/youtube(-nocookie)?\.com$/.test(host)) return;
    let d; try { d = typeof e.data === "string" ? JSON.parse(e.data) : e.data; } catch (x) { return; }
    const st = d && (d.event === "onStateChange" ? d.info : d.info && d.info.playerState);
    if (st == null) return;
    document.querySelectorAll(".tv-screen iframe").forEach(f => { if (f.contentWindow === e.source) f.dataset.ytState = st; });
  });
  window.TV = { mount };
})();

/* 바깥 틀(shell.html)로 들어가기 — 방 페이지마다 <head> 맨 앞에서 부른다(old_game_training 과 같은 짜임).
   방을 옮길 때마다 페이지가 통째로 바뀌면 배경 음악도 같이 끊긴다. 그래서 음악을 가진 바깥 틀 shell.html 하나를 두고
   방은 그 안의 iframe 으로 연다 — 방을 옮겨도 바깥 틀은 그대로라 음악이 끊기지 않는다.
   · 방 페이지를 바로 열면(웹 주소 · 앱 첫 화면 index.html) shell.html?p=방#칸 으로 한 번 갈아탄다.
   · 바깥 틀 안의 방이면 앱 다리(타우리 __TAURI_INTERNALS__)를 바깥 틀에서 빌린다 — 타우리는 그것을 맨 위 창에만 넣는다.
   · 주소에 ?noshell 을 붙이면 방 하나만 연다(고장 찾기용 — 음악은 ambient.js 가 그 방에서 직접 튼다). */
(function () {
  try {
    if (window.top === window) {
      if (!/[?&]noshell\b/.test(location.search)) {
        var page = location.pathname.split("/").pop() || "index.html";
        location.replace("shell.html?p=" + encodeURIComponent(page + location.search) + location.hash);
        return;
      }
    }
    var P = window.parent;
    if (P !== window && P.BJ_SHELL) {
      document.documentElement.classList.add("in-shell");
      if (!window.__TAURI_INTERNALS__ && P.__TAURI_INTERNALS__) window.__TAURI_INTERNALS__ = P.__TAURI_INTERNALS__;
      if (!window.__TAURI__ && P.__TAURI__) window.__TAURI__ = P.__TAURI__;
    }
  } catch (e) {}
})();

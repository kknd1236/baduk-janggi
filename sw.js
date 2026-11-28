// 웹판 서비스 워커 — 늘 최신: 파일을 매번 서버에 물어보고(cache: "no-cache" = 바뀌었는지 확인), 못 가져올 때(오프라인)만 지난번 사본을 쓴다.
// 그래서 GitHub Pages 의 캐시(약 10분)나 브라우저 캐시 때문에 옛 파일이 남지 않고, 인터넷이 끊겨도 한 번 본 화면은 열린다.
// docs/index.html 이 등록한다(범위 = docs/ 전체). 원본 hall 페이지는 고치지 않는다.
const CACHE = "bj-web";
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(
  caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())
));
self.addEventListener("fetch", (e) => {
  const r = e.request;
  if (r.method !== "GET" || new URL(r.url).origin !== self.location.origin) return;
  e.respondWith(
    fetch(r.url, { cache: "no-cache", credentials: "same-origin" })
      .then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(r.url, copy)); }
        return res;
      })
      .catch(() => caches.match(r.url).then((m) => m || Response.error()))
  );
});

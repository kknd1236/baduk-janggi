// 교재 뷰어(웹 · 앱 공용) — book.html?f=baduk/01-basics/README.md (docs/baduk · docs/janggi 의 .md)
// 2026-11-28: 바깥 틀(shell.html) iframe 안에서 .md 를 그대로 열면 브라우저가 내려받기로 처리해 검은 화면만 남았다(바둑방 서가 → 교재).
// 그래서 교재 글은 이 뷰어로 연다. app/shared/mdview.js(배포 세션)의 변환기를 그대로 옮기고, 파일 자리만 웹(docs/hall 옆 ../baduk)과 앱(같은 뿌리 baduk/) 둘 다 찾게 했다.
// 필요한 것만 직접 그리는 작은 변환기(제목 · 목록 · 표 · 인용 · 코드 · 링크 · 굵게/기울임 · <details>). HTML 은 막고 글자로 보여 준다.
(function () {
  var qs = new URLSearchParams(location.search);
  var file = (qs.get("f") || "baduk/README.md").replace(/^(\.\.\/)+/, "").replace(/^\/+/, "");
  var root = "../";   // 웹: docs/hall/book.html → ../baduk/… · 앱: www/book.html → baduk/… (불러올 때 정함)
  var out = document.getElementById("mv");
  var esc = function (s) { return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); };
  var slug = function (s) { return s.replace(/<[^>]*>/g, "").trim().toLowerCase().replace(/[^\w가-힣\s-]/g, "").replace(/\s+/g, "-"); };

  // 링크 주소: .md 는 뷰어로, hall/ 은 앱 뿌리로, 바깥은 그대로(앱이 기본 브라우저로)
  function href(h) {
    if (/^(https?:|mailto:)/i.test(h)) return { h: h, ext: true };
    if (h.charAt(0) === "#") return { h: h, hash: true };
    var u = new URL(h, "https://x/" + file), p = decodeURIComponent(u.pathname.slice(1));
    if (/\.(md|sgf)$/i.test(p)) return { h: "book.html?f=" + encodeURIComponent(p) + u.hash };   // .sgf 기보도 뷰어가 글로 보여 준다
    if (p.indexOf("hall/") === 0) return { h: p.slice(5) + u.search + u.hash };   // 대청 쪽 페이지는 바로
    return { h: root + p + u.search + u.hash };
  }
  function inline(s) {
    var codes = [];
    s = s.replace(/`([^`]+)`/g, function (m, c) { codes.push(c); return "\u0001" + (codes.length - 1) + "\u0001"; });
    s = esc(s);
    s = s.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, function (m, a, h) {   // 그림: 글 옆 img/…svg (앱에 같은 자리로 담김)
      if (/^(https?:|data:)/i.test(h)) return esc(a);
      var p = decodeURIComponent(new URL(h.replace(/&amp;/g, "&"), "https://x/" + file).pathname.slice(1));
      return '<img src="' + encodeURI(root + p) + '" alt="' + a.replace(/"/g, "&quot;") + '">';
    });
    s = s.replace(/\[([^\]]+)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g, function (m, t, h) {
      var r = href(h.replace(/&amp;/g, "&"));
      return '<a href="' + r.h.replace(/"/g, "&quot;") + '"' + (r.ext ? ' target="_blank" rel="noopener"' : "") + ">" + t + "</a>";
    });
    s = s.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>").replace(/(^|[\s(])\*([^*\s][^*]*)\*/g, "$1<em>$2</em>");
    return s.replace(/\u0001(\d+)\u0001/g, function (m, i) { return "<code>" + esc(codes[+i]) + "</code>"; });
  }

  function cells(line) { return line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map(function (c) { return c.trim(); }); }
  var isTableSep = function (l) { return /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(l) && l.indexOf("-") >= 0; };

  function render(md) {
    var lines = md.replace(/\r/g, "").split("\n"), html = [], i = 0;
    var para = [];
    var flush = function () { if (para.length) { html.push("<p>" + inline(para.join(" ")) + "</p>"); para = []; } };
    while (i < lines.length) {
      var l = lines[i], m;
      if (/^```/.test(l)) {
        flush(); var code = []; i++;
        while (i < lines.length && !/^```/.test(lines[i])) code.push(lines[i++]);
        i++; html.push("<pre><code>" + esc(code.join("\n")) + "</code></pre>"); continue;
      }
      if ((m = /^\s*<details[^>]*>\s*(?:<summary>(.*?)<\/summary>)?\s*$/i.exec(l))) { flush(); html.push("<details>" + (m[1] != null ? "<summary>" + inline(m[1]) + "</summary>" : "")); i++; continue; }   // 한 줄 꼴 <details><summary>…</summary> 도(2026-11-28, 배포 세션 요청)
      if (/^\s*<\/details>\s*$/i.test(l)) { flush(); html.push("</details>"); i++; continue; }
      if ((m = /^\s*<summary>(.*)<\/summary>\s*$/i.exec(l))) { flush(); html.push("<summary>" + inline(m[1]) + "</summary>"); i++; continue; }
      if ((m = /^(#{1,4})\s+(.*)$/.exec(l))) { flush(); var n = m[1].length; html.push("<h" + n + ' id="' + slug(m[2]) + '">' + inline(m[2]) + "</h" + n + ">"); i++; continue; }
      if (/^\s*(-{3,}|\*{3,})\s*$/.test(l)) { flush(); html.push("<hr>"); i++; continue; }
      if (/^\s*\|/.test(l) && i + 1 < lines.length && isTableSep(lines[i + 1])) {
        flush(); var head = cells(l); i += 2; var rows = [];
        while (i < lines.length && /^\s*\|/.test(lines[i])) rows.push(cells(lines[i++]));
        html.push("<table><thead><tr>" + head.map(function (c) { return "<th>" + inline(c) + "</th>"; }).join("") + "</tr></thead><tbody>" +
          rows.map(function (r) { return "<tr>" + r.map(function (c) { return "<td>" + inline(c) + "</td>"; }).join("") + "</tr>"; }).join("") + "</tbody></table>");
        continue;
      }
      if (/^\s*>/.test(l)) {
        flush(); var q = [];
        while (i < lines.length && /^\s*>/.test(lines[i])) q.push(lines[i++].replace(/^\s*>\s?/, ""));
        html.push("<blockquote>" + render(q.join("\n")) + "</blockquote>"); continue;
      }
      if (/^\s*([-*+]|\d+\.)\s+/.test(l)) {
        flush(); var items = [], base = /^\s*/.exec(l)[0].length, ord = /^\s*\d+\./.test(l);
        while (i < lines.length && (/^\s*([-*+]|\d+\.)\s+/.test(lines[i]) || (/^\s+\S/.test(lines[i]) && items.length))) {
          var li = lines[i], ind = /^\s*/.exec(li)[0].length;
          if (/^\s*([-*+]|\d+\.)\s+/.test(li) && ind <= base) items.push({ t: li.replace(/^\s*([-*+]|\d+\.)\s+/, ""), sub: [] });
          else items[items.length - 1].sub.push(li.replace(/^\s{1,4}/, ""));
          i++;
        }
        html.push((ord ? "<ol>" : "<ul>") + items.map(function (it) {
          var sub = it.sub.length ? render(it.sub.join("\n")) : "";
          return "<li>" + inline(it.t) + sub + "</li>";
        }).join("") + (ord ? "</ol>" : "</ul>"));
        continue;
      }
      if (/^\s*$/.test(l)) { flush(); i++; continue; }
      para.push(l.trim()); i++;
    }
    flush();
    return html.join("\n");
  }

  document.getElementById("mv-back").onclick = function () { if (history.length > 1) history.back(); else location.href = "index.html"; };
  var get = function (pre) { return fetch(encodeURI(pre + file)).then(function (r) { if (!r.ok) throw 0; root = pre; return r.text(); }); };
  get("../").catch(function () { return get(""); }).then(function (t) {
    if (/\.sgf$/i.test(file)) out.className = "sgf";
    out.innerHTML = /\.sgf$/i.test(file) ? "<h1>" + esc(file.split("/").pop()) + "</h1><pre><code>" + esc(t) + "</code></pre>" : render(t);
    if (window.RulesVisual) RulesVisual.book(out);   // 12-03: {{c:…}} {{h:…}} 패 그림 · 전략표 색 (rules_visual.js)
    var h1 = out.querySelector("h1"); document.title = (h1 ? h1.textContent : "교재") + " — 교재";
    document.getElementById("mv-title").textContent = h1 ? h1.textContent : file;
    if (location.hash) { var el = document.getElementById(decodeURIComponent(location.hash.slice(1))); if (el) el.scrollIntoView(); }
  }).catch(function () { out.textContent = "이 교재를 열지 못했어요: " + file; });
  out.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest('a[href^="#"]'); if (!a) return;
    var el = document.getElementById(decodeURIComponent(a.getAttribute("href").slice(1)));
    if (el) { e.preventDefault(); el.scrollIntoView(); }
  });
})();

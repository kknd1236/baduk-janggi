/* 연출 — 낙관 찍기 · 방에 걸어 들어오기 · 판 흔들기. 움직임 줄이기 설정이면 조용히.
   (+ 효과음 모듈 sfx.js 를 불러온다)
   window 에 "bj:stamp" { box, text } 를 보내면 그 칸의 판 위에 붉은 낙관이 쾅 찍힌다. */
(function () {
  "use strict";
  // 효과음(sfx.js) — 이 파일을 넣은 쪽은 따로 태그를 달지 않아도 같은 돌 · 말 소리를 쓴다
  if (!window.Sfx && document.currentScript) {
    const sc = document.createElement("script"); sc.src = document.currentScript.src.replace(/fx\.js(\?.*)?$/, "sfx.js"); document.head.appendChild(sc);
  }
  const reduce = () => window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;

  window.addEventListener("bj:stamp", e => {
    const { box, text, corner } = e.detail || {}; // corner: 판 오른쪽 위 모서리에 작게(종국 — 판 한가운데를 가리지 않게)
    const host = box && (box.querySelector(".jboard") || box.querySelector(".board-wrap"));
    if (!host) return;
    host.style.position = "relative";
    const s = document.createElement("div");
    s.className = "seal-stamp" + (corner ? " corner" : "") + (reduce() ? " still" : "");
    s.textContent = text || "正";
    s.setAttribute("aria-hidden", "true");
    host.appendChild(s);
    setTimeout(() => s.remove(), 1900);
  });
  window.addEventListener("bj:shake", e => {
    const host = e.detail && e.detail.box && (e.detail.box.querySelector(".jboard") || e.detail.box.querySelector(".board-wrap"));
    if (!host || reduce()) return;
    host.classList.remove("shake"); host.getBoundingClientRect(); host.classList.add("shake");
  });

  // 문을 열고 들어왔으면(scene.js 가 표시) 어둠에서 밝아지며 들어선다
  let walked = false; try { walked = sessionStorage.getItem("bj.walk") === "1"; sessionStorage.removeItem("bj.walk"); } catch (e) {}
  if (walked && !reduce()) {
    document.documentElement.classList.add("arrive");
    setTimeout(() => document.documentElement.classList.remove("arrive"), 900);
  }
})();

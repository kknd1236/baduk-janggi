/* AI 사범 얼굴 — 대국실(바둑 · 오목 · 장기)의 AI 상대를 글자 대신 캐릭터로(2026-12-02, 사용자 「ai 사범의 경우는 캐릭터로 표현해주면 좋겠어」)
   · 세기(급수 · 단계)마다 다른 사람: 얼굴 그림(이 파일에서 그리는 SVG — 바깥 그림 없음) · 이름 · 칭호 · 한 줄 소개.
   · 선수 칸(.pr-pl)에는 face() — 크기는 sabeom_face.css 가 고정(칸이 수마다 커지거나 줄지 않게).
   · 설정 창(세기 고르기)에는 card() · vs() · mini().
   · 바둑 이름은 sabeom.js 의 사범(한 사범 3급 · 서 사범 1단 · 기원 원장)과 맞춤, 오목 · 장기는 원래 단계 이름 그대로에 얼굴만. */
(function () {
  "use strict";
  const esc = t => String(t == null ? "" : t).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const SKIN = "#f3d2b0", SKIN2 = "#e8bf98", OLD = "#eccaa8";

  // ── 얼굴 모양: bg 바탕 · cloth 옷 · hs 머리(short · cowlick · bun · bald · long · none) · hc 머리색 · hat(gat 갓 · cap 모자 · band 머리띠)
  //    eyes(dot · smile · calm · sharp) · brow(흰 눈썹) · glasses · beard(short · long) · cheek · leaf(새싹) · ears(round 다람쥐 귀) · robot(기계)
  const LOOK = {
    sol:    { bg: "#d9ecc9", cloth: "#7fae5b", skin: SKIN, hs: "cowlick", hc: "#3b2a1e", eyes: "dot", cheek: 1 },
    chadol: { bg: "#f3dcb6", cloth: "#c0703c", skin: SKIN2, hs: "short", hc: "#2b211a", hat: "cap", hatc: "#3d6fa8", eyes: "smile" },
    han:    { bg: "#d6e3ee", cloth: "#4b5d73", skin: SKIN, hs: "short", hc: "#222", eyes: "dot", glasses: 1 },
    seo:    { bg: "#e8dcef", cloth: "#6e5687", skin: SKIN, hs: "bun", hc: "#1d1a22", eyes: "calm" },
    won:    { bg: "#eee3cf", cloth: "#7a5a3a", skin: OLD, hs: "bald", hc: "#d8d2c6", eyes: "calm", brow: 1, beard: "short", bc: "#e9e4da" },
    guksu:  { bg: "#cfe0d6", cloth: "#f2efe6", skin: OLD, hs: "none", hc: "#d8d2c6", hat: "gat", eyes: "calm", brow: 1, beard: "long", bc: "#f4f1ea" },
    mugeuk: { bg: "#2a2f3a", robot: "#9fb6d8", glow: "#7ee0ff" },
    kong:   { bg: "#fbefc0", cloth: "#9ac46d", skin: SKIN, hs: "none", hc: "#3b2a1e", leaf: 1, eyes: "dot", cheek: 1 },
    bori:   { bg: "#f6e3b0", cloth: "#d49a3a", skin: SKIN2, hs: "short", hc: "#4a3320", hat: "band", hatc: "#d8473a", eyes: "smile", cheek: 1 },
    daram:  { bg: "#f1d9c2", cloth: "#a8683a", skin: "#e6b98d", hs: "short", hc: "#8a5228", ears: "round", eyes: "dot", cheek: 1 },
    yeon:   { bg: "#f6d9e2", cloth: "#c76b8a", skin: SKIN, hs: "bun", hc: "#2a1f24", eyes: "smile" },
    muk:    { bg: "#dcdad6", cloth: "#33363b", skin: SKIN, hs: "short", hc: "#111", eyes: "sharp", glasses: 1 },
    hyeon:  { bg: "#c9d8d4", cloth: "#2f4a48", skin: OLD, hs: "none", hc: "#cfc9bd", hat: "gat", eyes: "sharp", brow: 1, beard: "long", bc: "#ece8df" },
    ssak:   { bg: "#dff0cf", cloth: "#6aa356", skin: SKIN, hs: "none", hc: "#3b2a1e", leaf: 1, eyes: "dot", cheek: 1 },
    kkoma:  { bg: "#f8e2bd", cloth: "#3f7fc0", skin: SKIN2, hs: "short", hc: "#2b211a", hat: "cap", hatc: "#d8473a", eyes: "smile", cheek: 1 },
    hyeong: { bg: "#e2e6d2", cloth: "#5d6b3c", skin: SKIN2, hs: "short", hc: "#1f1a15", hat: "band", hatc: "#f2efe6", eyes: "sharp" },
    halbe:  { bg: "#f0e2c8", cloth: "#f2efe6", skin: OLD, hs: "none", hc: "#d8d2c6", hat: "gat", eyes: "calm", brow: 1, beard: "long", bc: "#f4f1ea", cheek: 1 },
    yun:    { bg: "#dcebd6", cloth: "#7c8f5a", skin: OLD, hs: "short", hc: "#bdb6aa", eyes: "smile", glasses: 1, cheek: 1 },
    ajsi:   { bg: "#dfe3d6", cloth: "#4a6278", skin: SKIN2, hs: "short", hc: "#3a3128", eyes: "calm", brow: 1, beard: "short", bc: "#3a3128" },
    park:   { bg: "#f2d7b8", cloth: "#8a6a4a", skin: "#e3b48a", hs: "bald", hc: "#c9c2b6", hat: "band", hatc: "#f4f1ea", eyes: "sharp", brow: 1, bc: "#ddd6ca", beard: "short" },
    fsf1:   { bg: "#2b3a33", robot: "#a9cdb6", glow: "#8cf0a8" },
    fsf2:   { bg: "#26324a", robot: "#a9bde0", glow: "#7ec8ff" },
    fsf3:   { bg: "#3c2526", robot: "#e0b1a9", glow: "#ff8a7a" }
  };

  function robot(L) {
    return `<rect x="8" y="10" width="24" height="21" rx="6" fill="${L.robot}"/><rect x="11.5" y="14" width="17" height="10" rx="3" fill="#1b1f27"/>` +
      `<circle cx="16" cy="19" r="2" fill="${L.glow}"/><circle cx="24" cy="19" r="2" fill="${L.glow}"/>` +
      `<path d="M16.5 27.5h7" stroke="#1b1f27" stroke-width="1.6" stroke-linecap="round"/><path d="M20 10V5.5" stroke="${L.robot}" stroke-width="1.6"/><circle cx="20" cy="4.8" r="1.8" fill="${L.glow}"/>` +
      `<rect x="5.5" y="17" width="2.5" height="7" rx="1.2" fill="${L.robot}"/><rect x="32" y="17" width="2.5" height="7" rx="1.2" fill="${L.robot}"/>` +
      `<path d="M7 40q1-7 13-7t13 7z" fill="${L.robot}" opacity=".75"/>`;
  }
  function eyes(L) {
    const s = `stroke="#2a211b" stroke-width="1.5" fill="none" stroke-linecap="round"`;
    if (L.eyes === "smile") return `<path d="M14.6 22q1.5-1.9 3 0M22.4 22q1.5-1.9 3 0" ${s}/>`;
    if (L.eyes === "calm") return `<path d="M14.6 21.3q1.5 1.4 3 0M22.4 21.3q1.5 1.4 3 0" ${s}/>`;
    if (L.eyes === "sharp") return `<path d="M14.4 21.6l3.2-.5M22.4 21.1l3.2.5" ${s} stroke-width="1.8"/>`;
    return `<circle cx="16.1" cy="21.4" r="1.35" fill="#2a211b"/><circle cx="23.9" cy="21.4" r="1.35" fill="#2a211b"/>`;
  }
  function art(L) {
    if (L.robot) return robot(L);
    let o = "";
    if (L.ears) o += `<circle cx="11" cy="10.5" r="4.2" fill="${L.hc}"/><circle cx="29" cy="10.5" r="4.2" fill="${L.hc}"/><circle cx="11" cy="10.5" r="2.1" fill="#f0c3a0"/><circle cx="29" cy="10.5" r="2.1" fill="#f0c3a0"/>`;
    if (L.hs === "bun") o += `<circle cx="20" cy="7.3" r="4.6" fill="${L.hc}"/>`;
    o += `<path d="M5 40q1.5-8.5 15-8.5T35 40z" fill="${L.cloth}"/><path d="M16 31.6l4 4 4-4" fill="none" stroke="rgba(0,0,0,.18)" stroke-width="1.2"/>`;
    o += `<ellipse cx="9.6" cy="22" rx="2" ry="2.8" fill="${L.skin}"/><ellipse cx="30.4" cy="22" rx="2" ry="2.8" fill="${L.skin}"/>`;
    o += `<ellipse cx="20" cy="21" rx="10.4" ry="11.2" fill="${L.skin}"/>`;
    if (L.hs === "short" || L.hs === "cowlick" || L.hs === "bun") o += `<path d="M9.4 20q-.8-11 10.6-11.4T30.6 20q-3-6-10.6-6.4T9.4 20z" fill="${L.hc}"/>`;
    if (L.hs === "cowlick") o += `<path d="M19 9.4q.6-4 4-3.6" fill="none" stroke="${L.hc}" stroke-width="1.8" stroke-linecap="round"/>`;
    if (L.hs === "bald") o += `<path d="M9.6 22q-.6-5 1.8-7.6M30.4 22q.6-5-1.8-7.6" fill="none" stroke="${L.hc}" stroke-width="2.6" stroke-linecap="round"/><path d="M14 12.2q3-1.6 6-1.4" fill="none" stroke="#fff" stroke-width="1.2" opacity=".55" stroke-linecap="round"/>`;
    if (L.leaf) o += `<path d="M20 10.2v-3.6" stroke="#4f8a3a" stroke-width="1.4"/><path d="M20 7q-4.4-.6-5-4.2 4.4-.2 5 4.2zM20 6.6q3.6-2.8 6.6-.8-3 2.8-6.6.8z" fill="#6fb34f"/>`;
    if (L.hat === "cap") o += `<path d="M9.2 17.4q0-9.4 10.8-9.4t10.8 9.4z" fill="${L.hatc}"/><path d="M19 17.2h14q-1 2.2-4.2 2.2H19z" fill="${L.hatc}" opacity=".85"/><circle cx="20" cy="8.3" r="1.1" fill="#fff" opacity=".7"/>`;
    if (L.hat === "band") o += `<path d="M9.6 16.2q10.4-3.4 20.8 0v2.6q-10.4-3.4-20.8 0z" fill="${L.hatc}"/>`;
    if (L.hat === "gat") o += `<path d="M10.2 15.6q0-4.4 9.8-4.4t9.8 4.4" fill="${L.hc}"/><rect x="14.3" y="3.2" width="11.4" height="9.4" rx="3" fill="#1c1a18" opacity=".88"/>` +
      `<ellipse cx="20" cy="12.6" rx="16" ry="2.6" fill="#1c1a18" opacity=".82"/><path d="M11.4 13.6q-.6 9 1.8 15.6M28.6 13.6q.6 9-1.8 15.6" fill="none" stroke="#1c1a18" stroke-width=".7" opacity=".7"/>`;
    if (L.brow) o += `<path d="M13.6 18.2q2.4-1.6 4.6-.4M21.8 17.8q2.2-1.2 4.6.4" fill="none" stroke="${L.bc || "#eee"}" stroke-width="2" stroke-linecap="round"/>`;
    o += eyes(L);
    if (L.glasses) o += `<g fill="rgba(255,255,255,.18)" stroke="#2a2522" stroke-width="1.1"><circle cx="16.1" cy="21.4" r="3.3"/><circle cx="23.9" cy="21.4" r="3.3"/></g><path d="M19.4 21.2h1.2" stroke="#2a2522" stroke-width="1.1"/>`;
    if (L.cheek) o += `<circle cx="13.6" cy="25" r="1.9" fill="#f08a7a" opacity=".38"/><circle cx="26.4" cy="25" r="1.9" fill="#f08a7a" opacity=".38"/>`;
    if (L.beard === "short") o += `<path d="M14.4 26.6q5.6 7.4 11.2 0q-.6 5.6-5.6 6.2-5-.6-5.6-6.2z" fill="${L.bc}"/>`;
    if (L.beard === "long") o += `<path d="M15.4 27q4.6 2.6 9.2 0-.8 4.6-2.2 7.6-1.2 3-2.4 4.6-1.2-1.6-2.4-4.6-1.4-3-2.2-7.6z" fill="${L.bc}"/><path d="M16.4 26.2q3.6-1.6 7.2 0" fill="none" stroke="${L.bc}" stroke-width="1.6" stroke-linecap="round"/>`;
    else o += `<path d="M18 27q2 1.5 4 0" fill="none" stroke="#9a5a45" stroke-width="1.3" stroke-linecap="round"/>`;
    return o;
  }
  // ── 얼굴 모양 고르기(12-03, 사용자 「설정에서 바꿀 수 있게」) — 모두 이 파일에서 직접 그린 그림. 같은 LOOK 을 다른 붓으로 그림
  //    "" 지금 얼굴 · "retro" 옛 PC 게임풍(큰 머리 · 굵은 외곽선 · 반짝 눈) · "fight" 격투 대전풍(굵은 눈썹 · 머리띠 · 반창고 · 도복 깃)
  const STYLES = [["", "지금 얼굴"], ["retro", "옛 PC 게임풍"], ["fight", "격투 대전풍"]];
  const SKEY = "bj.sabeom.face";
  let style = ""; try { style = localStorage.getItem(SKEY) || ""; } catch (e) {}
  if (!STYLES.some(x => x[0] === style)) style = "";
  const OUT = "#2a1d14";
  // 큰 눈(흰자 + 눈동자 + 반짝) — 옛 게임풍 · 격투풍 공통
  function bigEyes(L, y, fierce) {
    if (L.eyes === "smile" && !fierce) return `<path d="M13.4 ${y}q2.2-2.8 4.4 0M22.2 ${y}q2.2-2.8 4.4 0" stroke="${OUT}" stroke-width="1.8" fill="none" stroke-linecap="round"/>`;
    if (L.eyes === "calm" && !fierce) return `<path d="M13.4 ${y - .6}q2.2 2 4.4 0M22.2 ${y - .6}q2.2 2 4.4 0" stroke="${OUT}" stroke-width="1.8" fill="none" stroke-linecap="round"/>`;
    const ry = fierce ? 2.1 : 2.8;
    let o = `<ellipse cx="15.6" cy="${y}" rx="2.3" ry="${ry}" fill="#fff" stroke="${OUT}" stroke-width=".9"/><ellipse cx="24.4" cy="${y}" rx="2.3" ry="${ry}" fill="#fff" stroke="${OUT}" stroke-width=".9"/>`;
    o += `<circle cx="16" cy="${y + .3}" r="1.45" fill="${OUT}"/><circle cx="24" cy="${y + .3}" r="1.45" fill="${OUT}"/><circle cx="16.5" cy="${y - .5}" r=".55" fill="#fff"/><circle cx="24.5" cy="${y - .5}" r=".55" fill="#fff"/>`;
    if (fierce || L.eyes === "sharp") o += `<path d="M12.6 ${y - 3.8}l5.4 1.4M27.4 ${y - 3.8}l-5.4 1.4" stroke="${L.brow ? (L.bc || "#eee") : OUT}" stroke-width="${fierce ? 2.4 : 1.8}" stroke-linecap="round"/>`;
    return o;
  }
  function hairTop(L, sw) {   // 머리(외곽선 있는 덩어리)
    let o = "";
    if (L.hs === "bun") o += `<circle cx="20" cy="5.6" r="4.4" fill="${L.hc}" stroke="${OUT}" stroke-width="${sw}"/>`;
    if (L.hs === "short" || L.hs === "cowlick" || L.hs === "bun") o += `<path d="M7.6 20q-1.6-14 12.4-14.4T32.4 20q-1.6-3.8-4-5.2-1.2 2.4-3.4 1.6-1.4-2.6-5-2.4-3.6-.2-5.2 2.6-2.2.6-3.2-1.8-2.4 1.4-4 5.2z" fill="${L.hc}" stroke="${OUT}" stroke-width="${sw}" stroke-linejoin="round"/>`;
    if (L.hs === "cowlick") o += `<path d="M19 6.2q.4-4.4 4.8-4.2" fill="none" stroke="${OUT}" stroke-width="2.6" stroke-linecap="round"/><path d="M19 6.2q.4-4.4 4.8-4.2" fill="none" stroke="${L.hc}" stroke-width="1.4" stroke-linecap="round"/>`;
    if (L.hs === "bald") o += `<path d="M8 22q-1-6 2-9M32 22q1-6-2-9" fill="none" stroke="${L.hc}" stroke-width="3" stroke-linecap="round"/><path d="M13.6 9.6q3-1.6 6-1.4" fill="none" stroke="#fff" stroke-width="1.4" opacity=".6" stroke-linecap="round"/>`;
    return o;
  }
  function hats(L, sw) {
    let o = "";
    if (L.leaf) o += `<path d="M20 8v-4" stroke="${OUT}" stroke-width="1.6"/><path d="M20 4.6q-5-.6-5.6-4.4 5-.2 5.6 4.4zM20 4.2q4-3.2 7.4-.8-3.4 3.2-7.4.8z" fill="#6fb34f" stroke="${OUT}" stroke-width=".8"/>`;
    if (L.hat === "cap") o += `<path d="M7.6 15.4q0-10.6 12.4-10.6t12.4 10.6z" fill="${L.hatc}" stroke="${OUT}" stroke-width="${sw}"/><path d="M19 15.2h15.4q-1 2.6-4.6 2.6H19z" fill="${L.hatc}" stroke="${OUT}" stroke-width="${sw}"/>`;
    if (L.hat === "band") o += `<path d="M8 14.6q12-4 24 0v3.2q-12-4-24 0z" fill="${L.hatc}" stroke="${OUT}" stroke-width="${sw * .8}"/>`;
    if (L.hat === "gat") o += `<rect x="13.6" y="1.4" width="12.8" height="9.6" rx="3" fill="#1c1a18"/><ellipse cx="20" cy="11.2" rx="17.4" ry="3" fill="#1c1a18" opacity=".9"/>`;
    return o;
  }
  function retroArt(L) {
    if (L.robot) return robot(L).replace('<rect x="8" y="10"', `<rect stroke="${OUT}" stroke-width="1.4" x="8" y="10"`);
    const sw = 1.4;
    let o = "";
    if (L.ears) o += `<circle cx="9" cy="8.6" r="4.6" fill="${L.hc}" stroke="${OUT}" stroke-width="${sw}"/><circle cx="31" cy="8.6" r="4.6" fill="${L.hc}" stroke="${OUT}" stroke-width="${sw}"/><circle cx="9" cy="8.6" r="2.2" fill="#f0c3a0"/><circle cx="31" cy="8.6" r="2.2" fill="#f0c3a0"/>`;
    o += `<path d="M6 41q1.4-7.6 14-7.6T34 41z" fill="${L.cloth}" stroke="${OUT}" stroke-width="${sw}"/>`;
    o += `<ellipse cx="20" cy="20" rx="12.6" ry="12.8" fill="${L.skin}" stroke="${OUT}" stroke-width="${sw}"/>`;
    o += hairTop(L, sw) + hats(L, sw);
    if (L.brow && L.eyes !== "sharp") o += `<path d="M12.8 15.6q2.6-1.6 5-.4M22.2 15.2q2.4-1.2 5 .4" fill="none" stroke="${L.bc || "#eee"}" stroke-width="2.2" stroke-linecap="round"/>`;
    o += bigEyes(L, 20.4, false);
    if (L.glasses) o += `<g fill="rgba(255,255,255,.2)" stroke="${OUT}" stroke-width="1.2"><circle cx="15.6" cy="20.4" r="3.8"/><circle cx="24.4" cy="20.4" r="3.8"/></g><path d="M19.4 20.2h1.2" stroke="${OUT}" stroke-width="1.2"/>`;
    o += `<ellipse cx="12.4" cy="24.6" rx="2.2" ry="1.3" fill="#ff7a6a" opacity=".5"/><ellipse cx="27.6" cy="24.6" rx="2.2" ry="1.3" fill="#ff7a6a" opacity=".5"/>`;
    if (L.beard === "short") o += `<path d="M14 26.2q6 6.6 12 0-.6 6-6 6.6-5.4-.6-6-6.6z" fill="${L.bc}" stroke="${OUT}" stroke-width="1"/>`;
    else if (L.beard === "long") o += `<path d="M15 27q5 2.4 10 0-.8 5-2.4 8.4-1.2 3.2-2.6 5-1.4-1.8-2.6-5-1.6-3.4-2.4-8.4z" fill="${L.bc}" stroke="${OUT}" stroke-width="1"/>`;
    else o += `<path d="M17.4 26.4q2.6 2.6 5.2 0" fill="#c0503c" stroke="${OUT}" stroke-width="1.1" stroke-linecap="round"/>`;
    return o;
  }
  function fightArt(L) {
    if (L.robot) return robot(L) + `<path d="M9 12l6 3M31 12l-6 3" stroke="#ff5a4a" stroke-width="2" stroke-linecap="round"/>`;
    const sw = 1.5;
    let o = "";
    if (L.ears) o += `<circle cx="9.4" cy="9.4" r="4.2" fill="${L.hc}" stroke="${OUT}" stroke-width="${sw}"/><circle cx="30.6" cy="9.4" r="4.2" fill="${L.hc}" stroke="${OUT}" stroke-width="${sw}"/>`;
    // 도복 깃(옷 색 그대로 + 흰 깃 V)
    o += `<path d="M4 41q1-8.6 16-8.6T36 41z" fill="${L.cloth}" stroke="${OUT}" stroke-width="${sw}"/><path d="M14 33.4l6 7.6 6-7.6" fill="none" stroke="#f4f1ea" stroke-width="2.6"/><path d="M14 33.4l6 7.6 6-7.6" fill="none" stroke="${OUT}" stroke-width=".8"/>`;
    o += `<path d="M8.4 18q0-11 11.6-11t11.6 11q0 7.6-4 11.4-3.4 3.4-7.6 3.4t-7.6-3.4q-4-3.8-4-11.4z" fill="${L.skin}" stroke="${OUT}" stroke-width="${sw}" stroke-linejoin="round"/>`;
    o += hairTop(L, sw);
    // 머리띠: 모자 없는 사람은 붉은 머리띠(꼬리 날림), 있으면 그대로
    if (!L.hat && !L.leaf) o += `<path d="M8.6 14.6q11.4-3.6 22.8 0v3q-11.4-3.6-22.8 0z" fill="#d8302a" stroke="${OUT}" stroke-width="1"/><path d="M31 15.4q4.4 1.6 6.6-.4M31 16.8q4 3.6 6.4 3" fill="none" stroke="#d8302a" stroke-width="2" stroke-linecap="round"/>`;
    else o += hats(L, sw);
    o += bigEyes(L, 20.6, true);
    if (L.glasses) o += `<path d="M12.2 18.6h6.6v3.4q-3.3 1.2-6.6 0zM21.2 18.6h6.6v3.4q-3.3 1.2-6.6 0z" fill="rgba(30,30,40,.55)" stroke="${OUT}" stroke-width="1"/><path d="M18.8 19.4h2.4" stroke="${OUT}" stroke-width="1"/>`;
    // 반창고
    o += `<g transform="rotate(-24 27.6 25.8)"><rect x="24.6" y="24.6" width="6" height="2.6" rx="1" fill="#f6e2bc" stroke="${OUT}" stroke-width=".7"/><path d="M27 25.2v1.4M28.2 25.2v1.4" stroke="#c8a878" stroke-width=".6"/></g>`;
    if (L.beard === "short") o += `<path d="M14 26.4q6 5.6 12 0-.8 5.4-6 6-5.2-.6-6-6z" fill="${L.bc}" stroke="${OUT}" stroke-width="1"/>`;
    else if (L.beard === "long") o += `<path d="M15 27q5 2.4 10 0-.8 5-2.4 8.4-1.2 3.2-2.6 5-1.4-1.8-2.6-5-1.6-3.4-2.4-8.4z" fill="${L.bc}" stroke="${OUT}" stroke-width="1"/>`;
    else o += `<path d="M16.6 27.4q3.4-1.4 6.8 0" fill="none" stroke="${OUT}" stroke-width="1.6" stroke-linecap="round"/><path d="M17.6 27.1h4.8" stroke="#fff" stroke-width=".7"/>`;
    return o;
  }
  // 얼굴 그림. 바탕과 테두리를 그림 안에 그려 밝은 · 어두운 화면 모두 그대로 보임. st 를 주면 그 모양으로(미리보기)
  // 틀(U5, 12-07 디자인 캔버스): ch.fr — 없음/am = 아마추어 원(한지 테), pro = 둥근 사각(먹 테, 「프로」 낙관은 face() 가 붙임), ai = 육각(하늘색 테, 「기계」).
  //   ch.b = 같은 사범끼리 둘 때 백 쪽 B — 좌우를 뒤집어 마주 보게 + 바탕을 차갑게.
  //   PHOTO[look] = 사진 파일(있으면 그림 대신 사진)
  // 대국실 사진은 한 곳(photos/room/ · 출처 · 조건은 그 폴더 LICENSE.md)에 모으고 이름도 여기 한 곳에서만 정함 —
  //   나중에 사용자 실제 사진이나 다른 그림으로 바꿀 때는 같은 이름으로 파일만 덮어쓰거나 이 표만 고치면 됨(12-07)
  const ROOM = {
    dir: "photos/room/",
    sabeom: { sol: "sabeom_sol.jpg", chadol: "sabeom_chadol.jpg", han: "sabeom_han.jpg", seo: "sabeom_seo.jpg", won: "sabeom_won.jpg", guksu: "sabeom_guksu.jpg", mugeuk: "sabeom_mugeuk.jpg" },
    // U6 판(playroom.js LOOKS 의 u6a · u6b · u6c): 판 나무 사진 + 돌 사진(soft = C 저채도용, 대비 낮춤)
    board: { u6a: { tex: "board_a.jpg", b: "stone_b.png", w: "stone_w.png" }, u6b: { tex: "board_b.jpg", b: "stone_b.png", w: "stone_w.png" }, u6c: { tex: "board_c.jpg", b: "stone_b_soft.png", w: "stone_w_soft.png" } }
  };
  const PHOTO = {};
  Object.keys(ROOM.sabeom).forEach(k => { PHOTO[k] = ROOM.dir + ROOM.sabeom[k]; });
  const SHAPE = {
    am: { clip: `<circle cx="20" cy="20" r="19"/>`, rim: `<circle cx="20" cy="20" r="18.6" fill="none" stroke="#c9b590" stroke-width="1.8"/>`, rimB: "#8fa3b5" },
    pro: { clip: `<rect x="1" y="1" width="38" height="38" rx="7.5"/>`, rim: `<rect x="1.2" y="1.2" width="37.6" height="37.6" rx="7.4" fill="none" stroke="#14161a" stroke-width="2.2"/>` },
    ai: { clip: `<path d="M20 .8L37.2 10.6V29.4L20 39.2 2.8 29.4V10.6z"/>`, rim: `<path d="M20 1.6L36.4 11V29L20 38.4 3.6 29V11z" fill="none" stroke="#7fd6ee" stroke-width="1.8"/>` }
  };
  let uid = 0;
  function svg(ch, st) {
    const L = LOOK[ch.look] || LOOK.han, id = "sfc" + (++uid), s = st == null ? style : st, fr = ch.fr || "", S = SHAPE[fr] || null;
    const body = PHOTO[ch.look] ? `<image href="${PHOTO[ch.look]}" x="0" y="0" width="40" height="40" preserveAspectRatio="xMidYMid slice"/>` : s === "retro" ? retroArt(L) : s === "fight" ? fightArt(L) : art(L);
    const bg = `<rect width="40" height="40" fill="${L.bg}"/>` + (s === "fight" ? `<path d="M20 20L-2 6M20 20L42 4M20 20L44 30M20 20L-4 34M20 20L20 -4" stroke="rgba(255,255,255,.35)" stroke-width="4"/>` : "");
    const inner = ch.b ? `<g transform="translate(40 0) scale(-1 1)">${bg}${body}</g><rect width="40" height="40" fill="rgba(110,140,180,.22)"/>` : bg + body;
    const rim = !S ? `<circle cx="20" cy="20" r="19" fill="none" stroke="rgba(0,0,0,.22)" stroke-width="1.2"/>` : ch.b && S.rimB ? S.rim.replace(S.rim.match(/stroke="(#[0-9a-f]+)"/)[1], S.rimB) : S.rim;
    return `<svg class="sf-svg" viewBox="0 0 40 40" aria-hidden="true" focusable="false"><defs><clipPath id="${id}">${S ? S.clip : `<circle cx="20" cy="20" r="19"/>`}</clipPath></defs>` +
      `<g clip-path="url(#${id})">${inner}</g>${rim}</svg>`;
  }
  // 틀 표식: 프로 = 빨간 「프로」 낙관(왼쪽 아래), 기계 = 「기계」 꼬리표(아래 가운데). 작은 칸에선 글자 없이 빨간 점 · 하늘색 띠만(CSS)
  const deco = ch => ch.fr === "pro" ? `<i class="sf-pro" aria-hidden="true">프로</i>` : ch.fr === "ai" ? `<i class="sf-ai" aria-hidden="true">기계</i>` : "";
  // 설정 창 한 줄(대국실 셋이 같이 씀): 얼굴 모양 칩(칩마다 작은 미리보기). after() 는 고른 뒤 화면 다시 그리기
  function settingRow(after) {
    const row = document.createElement("div"); row.className = "pr-opt sf-style";
    const lab = document.createElement("span"); lab.className = "pr-lab"; lab.textContent = "사범 얼굴"; row.appendChild(lab);
    const box = document.createElement("div"); box.className = "levels"; box.setAttribute("role", "group"); box.setAttribute("aria-label", "사범 얼굴");
    STYLES.forEach(([v, t]) => {
      const b = document.createElement("button"); b.type = "button"; b.className = "chip" + (style === v ? " on" : ""); b.setAttribute("aria-pressed", style === v);
      b.innerHTML = `<span class="sf-mini">${svg({ look: "han" }, v)}</span>${esc(t)}`;
      b.addEventListener("click", () => { setStyle(v); if (after) after(); });
      box.appendChild(b);
    });
    row.appendChild(box); return row;
  }
  function setStyle(v) {
    style = STYLES.some(x => x[0] === v) ? v : "";
    try { localStorage.setItem(SKEY, style); } catch (e) {}
    try { window.dispatchEvent(new CustomEvent("sabeomface", { detail: style })); } catch (e) {}
  }

  // ── 명부
  const mk = (look, name, title, rank, who) => ({ look, name, title, rank, who });
  // 바둑: 급수 띠마다 한 사람(브라우저 AI · KataGo 같은 사람, 엔진은 소개에)
  const FR = { sol: "am", chadol: "am", han: "am", seo: "am", won: "am", guksu: "pro", mugeuk: "ai" }; // U5 틀(바둑만 — 오목 · 장기는 원래 둥근 얼굴)
  const BADUK = [
    [["9k", "8k", "7k"], mk("sol", "솔이", "바둑 새싹", "", "이제 막 배운 꼬마. 단수는 보지만 축 · 장문은 아직 잘 몰라요.")],
    [["6k", "5k", "4k"], mk("chadol", "차돌", "기원 단골", "", "날마다 기원에 오는 단골. 싸움을 좋아하고 끝내기는 서툴러요.")],
    [["3k", "2k", "1k"], mk("han", "한 사범", "기원 사범", "", "꼼꼼한 기원 사범. 끊기는 곳과 급소를 먼저 봐요.")],
    [["1d", "2d"], mk("seo", "서 사범", "안쪽 방 사범", "", "말수가 적고 수읽기가 깊어요. 큰 곳과 형세를 봐요.")],
    [["3d", "4d", "5d"], mk("won", "기원 원장", "고단 원장", "", "기원을 연 지 삼십 년. 도전은 반기지만 봐주지는 않아요.")],
    [["pro"], mk("guksu", "청송 국수", "프로 흉내", "", "프로 기보처럼 두고 수를 읽어요. 한 수에 몇 초.")],
    [["max"], mk("mugeuk", "무극", "바둑 기계", "", "KataGo 그대로 — 사람 흉내 없이 가장 센 수만 둬요.")]
  ];
  const rankName = r => r === "pro" ? "프로" : r === "max" ? "최강" : String(r).replace("k", "급").replace("d", "단");
  function baduk(rank, eng) {
    const row = BADUK.find(b => b[0].includes(rank)) || BADUK[3];
    return Object.assign({}, row[1], { rank: rankName(rank), eng: eng === "ai" ? "KataGo" : "브라우저 AI", fr: FR[row[1].look] || "" });
  }
  // 오목: omok_ai.js 의 AI.LEVELS(콩이 · 보리 · 다람 · 연화 · 묵 사범 · 현무)에 얼굴만
  const OMOK = ["kong", "bori", "daram", "yeon", "muk", "hyeon"];
  const OMOK_T = ["오목 새싹", "동네 꼬마", "다람쥐 기사", "연못가 기사", "오목 사범", "북쪽 수호 고수"];
  function omok(lv, L) {
    const i = Math.max(1, Math.min(6, +lv || 1)) - 1;
    return mk(OMOK[i], (L && L.name) || "", OMOK_T[i], (L && L.grade) || "", (L && L.who) || "");
  }
  // 장기: janggi_ai.js 의 1~5단계(4 = 12-03 새로 낀 「이웃 아저씨」) · Fairy-Stockfish 11~13
  const JANGGI = { 1: ["ssak", "장기 새싹"], 2: ["kkoma", "마당의 꼬마"], 3: ["hyeong", "동네 형"], 4: ["ajsi", "이웃 아저씨"], 5: ["halbe", "사랑방 할아버지"], 11: ["fsf1", "장기 기계 · 약하게"], 12: ["fsf2", "장기 기계 · 보통"], 13: ["fsf3", "장기 기계 · 최강"] };
  function janggi(lv, name, rank, who) {
    const j = JANGGI[lv] || JANGGI[1];
    return mk(j[0], name || "", j[1], rank || "", who || "");
  }

  // ── 그려 넣기
  const tip = ch => [ch.name, ch.title, ch.eng, ch.rank].filter(Boolean).join(" · ");
  // 선수 칸 얼굴(badge: 돌 · 楚漢 표시를 오른쪽 아래에 작게)
  const face = (ch, badge) => `<span class="sf-face${ch.fr ? " sf-fr-" + ch.fr : ""}" title="${esc(tip(ch))}">${svg(ch)}${deco(ch)}${badge || ""}</span>`;
  // 고르기 칩 안의 작은 얼굴
  const mini = ch => `<span class="sf-mini">${svg(ch)}</span>`;
  // 설정 창 소개 카드(높이 고정 — 소개 글은 두 줄까지, 넘치면 …)
  const card = (ch, note) => `<div class="sf-card"><span class="sf-big${ch.fr ? " sf-fr-" + ch.fr : ""}">${svg(ch)}${deco(ch)}</span><span class="sf-txt"><b>${esc(ch.name)}</b> <small>${esc([ch.title, ch.eng, ch.rank].filter(Boolean).join(" · "))}</small>` +
    `<span class="sf-who">${esc(ch.who)}${note ? " " + note : ""}</span></span></div>`;
  // AI 대 AI: 두 사람을 나란히
  const one = (ch, side) => `<span class="sf-vs1">${face(ch, side ? `<i class="sf-side">${esc(side)}</i>` : "")}<span class="sf-txt"><b>${esc(ch.name)}</b><small>${esc([ch.eng, ch.rank].filter(Boolean).join(" "))}</small></span></span>`;
  const vs = (a, b, sa, sb) => `<div class="sf-vs">${one(a, sa)}<span class="sf-x">대</span>${one(b, sb)}</div>`;

  window.SabeomFace = { PHOTO, ROOM, baduk, omok, janggi, svg, face, mini, card, vs, tip, LOOK, settingRow, setStyle, style: () => style, STYLES };
})();

/* 컴퓨터 학원 — 학원 컴퓨터의 글꼴(이 앱에서 그린 점 글꼴). window.HKFont.rows[0..127] = 8줄, 비트 6 이 왼쪽(가로 7점)
 * 32~126: 5×7 글자(한 줄 = 32진수 한 글자). 1~31: 놀이용 그림 글자(전체 칸 7×8) */
(function (root) {
  "use strict";
  const A = ("0000000 4444404 aaa0000 aavavaa 4fke5u4 op248j3 cik8lid 4480000 2488842 8422248 04lel40 044v440 0000c48 000v000 00000cc 01248g0 " +
    "ehjlphe 4c4444e eh1248v v2421he 26aiv22 vgu11he 68guhhe v124888 ehhehhe ehhf12c 0cc0cc0 0cc0c48 248g842 00v0v00 8421248 eh12404 " +
    "eh1dlle ehhvhhh uhhuhhu ehggghe sihhhis vgguggv vgguggg ehgnhhf hhhvhhh e44444e 72222ic hikokih ggggggv hrllhhh hhpljhh ehhhhhe " +
    "uhhuggg ehhhlid uhhukih fgge11u v444444 hhhhhhe hhhhha4 hhhllla hha4ahh hhha444 v1248gv e88888e 0g84210 e22222e 4ah0000 000000v " +
    "8420000 00e1fhf ggmphhu 00egghe 11djhhf 00ehvge 698s888 0fhhf1e ggmphhh 40c444e 20622ic ggikoki c44444e 00qllhh 00mphhh 00ehhhe " +
    "00uhugg 00djf11 00mpggg 00ege1u 88s8896 00hhhjd 00hhha4 00hhlla 00ha4ah 00hhf1e 00v248v 2448442 4444444 8442448 008l200").split(" ");
  // 그림 글자 1~31: 8줄(각 7비트를 16진 두 글자)
  const G = {
    1: "7f7f7f7f7f7f7f7f", 2: "7f7f7f7f00000000", 3: "000000007f7f7f7f", 4: "7070707070707070", 5: "552a552a552a552a",
    6: "001c3e7f7f7f3e1c", 7: "001c2241414122 1c", 8: "080808 7f 08080808", 9: "0000007f00000000", 10: "0808080808080808",
    11: "0000000f08080808", 12: "0000007808080808", 13: "0808080f00000000", 14: "0808087800000000", 15: "0000007f08080808",
    16: "0808087f00000000", 17: "0808080f08080808", 18: "0808087808080808", 19: "00367f7f3e1c0800", 20: "081c3e7f7f2a083e",
    21: "081c3e7f3e1c0800", 22: "1c1c6b7f6b081c00", 23: "3e415541 5d413e00", 24: "08083e1c36220000", 25: "0000001c1c000000",
    26: "0c0a0808 38783000", 27: "081c2a0808080800", 28: "080808082a1c0800", 29: "0008 207f 20080000", 30: "0008027f02080000", 31: "00081c3e1c080000"
  };
  G[29] = "0008107f10080000"; G[30] = "0008047f04080000";
  const rows = [];
  for (let c = 0; c < 128; c++) {
    let r = [0, 0, 0, 0, 0, 0, 0, 0];
    if (c >= 32 && c < 127) r = A[c - 32].split("").map(ch => parseInt(ch, 32) << 1).concat(0);
    else if (G[c]) r = G[c].replace(/ /g, "").match(/../g).map(x => parseInt(x, 16));
    rows.push(r);
  }
  root.HKFont = { rows };
  if (typeof module !== "undefined" && module.exports) module.exports = root.HKFont;
})(typeof window !== "undefined" ? window : globalThis);

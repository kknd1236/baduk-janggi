/* 컴퓨터 학원 — 미니 어셈블러 · 역어셈블러. window.HKAsm (node: module.exports). hakwon_cpu.js 다음에 읽는다.
 * 문법: 라벨:   LDA #$41   STA $0400,X   ORG $2000   DB $01,"ABC",0   DW 라벨   이름 = $0400   ; 주석
 * 값: $16진 · %2진 · 10진 · 'A' · 라벨, + - * /, <값(아래 바이트) >값(위 바이트), *(지금 주소)
 * assemble(src, {org}) → { ok, errors:[{line,msg}], segments:[{addr,bytes}], lines:[{addr,bytes}|null], labels, start, size }
 */
(function (root) {
  "use strict";
  const C = root.HKCPU || (typeof require === "function" ? require("./hakwon_cpu.js") : null);
  const BRANCH = /^(BCC|BCS|BEQ|BMI|BNE|BPL|BVC|BVS)$/;
  const hex = (v, n) => v.toString(16).toUpperCase().padStart(n || 2, "0");

  // 따옴표 밖의 ; 부터는 주석
  function stripComment(s) {
    let q = "";
    for (let i = 0; i < s.length; i++) {
      const ch = s[i];
      if (q) { if (ch === q) q = ""; }
      else if (ch === '"' || (ch === "'" && s[i + 2] === "'")) q = ch;
      else if (ch === ";") return s.slice(0, i);
    }
    return s;
  }
  function splitArgs(s) {
    const out = []; let cur = "", q = "";
    for (let i = 0; i < s.length; i++) {
      const ch = s[i];
      if (q) { cur += ch; if (ch === q) q = ""; continue; }
      if (ch === '"' || ch === "'") { q = ch; cur += ch; continue; }
      if (ch === ",") { out.push(cur.trim()); cur = ""; continue; }
      cur += ch;
    }
    out.push(cur.trim());
    return out;
  }

  // 식 계산. 모르는 이름이 있으면 {v:0, unknown:이름}
  function evalExpr(src, labels, pc) {
    let i = 0, unknown = null;
    const s = src;
    const ws = () => { while (s[i] === " " || s[i] === "\t") i++; };
    const fail = m => { throw new Error(m); };
    function atom() {
      ws();
      const ch = s[i];
      if (ch === "<") { i++; return atom() & 0xff; }
      if (ch === ">") { i++; return (atom() >> 8) & 0xff; }
      if (ch === "-") { i++; return -atom(); }
      if (ch === "(") { i++; const v = sum(); ws(); if (s[i] !== ")") fail("괄호 ) 가 빠졌어요"); i++; return v; }
      if (ch === "*") { i++; return pc; }
      if (ch === "'") { if (s[i + 2] !== "'") fail("글자는 'A' 처럼 써요"); const v = s.charCodeAt(i + 1); i += 3; return v; }
      let m;
      const rest = s.slice(i);
      if ((m = /^\$([0-9A-Fa-f]+)/.exec(rest))) { i += m[0].length; return parseInt(m[1], 16); }
      if ((m = /^%([01]+)/.exec(rest))) { i += m[0].length; return parseInt(m[1], 2); }
      if ((m = /^\d+/.exec(rest))) { i += m[0].length; return parseInt(m[0], 10); }
      if ((m = /^[A-Za-z_가-힣][A-Za-z0-9_가-힣]*/.exec(rest))) {
        i += m[0].length;
        const k = m[0].toUpperCase();
        if (Object.prototype.hasOwnProperty.call(labels, k)) return labels[k];
        unknown = m[0]; return 0;
      }
      return fail("값을 읽을 수 없어요: " + (rest.trim() || "(빈 자리)"));
    }
    function term() { let v = atom(); for (;;) { ws(); if (s[i] === "*") { i++; v *= atom(); } else if (s[i] === "/") { i++; v = Math.floor(v / atom()); } else return v; } }
    function sum() { let v = term(); for (;;) { ws(); if (s[i] === "+") { i++; v += term(); } else if (s[i] === "-") { i++; v -= term(); } else return v; } }
    const v = sum(); ws();
    if (i < s.length) fail("식 뒤에 남는 글자가 있어요: " + s.slice(i));
    return { v, unknown };
  }

  // 피연산자 꼴 → {mode 후보, expr}
  function operandShape(op) {
    let m;
    if (!op) return { kind: "none" };
    if (/^A$/i.test(op)) return { kind: "acc" };
    if (op[0] === "#") return { kind: "imm", expr: op.slice(1) };
    if ((m = /^\((.*),\s*X\s*\)$/i.exec(op))) return { kind: "izx", expr: m[1] };
    if ((m = /^\((.*)\)\s*,\s*Y$/i.exec(op))) return { kind: "izy", expr: m[1] };
    if (/^\(.*\)$/.test(op)) return { kind: "ind", expr: op.slice(1, -1) };
    if ((m = /^(.*),\s*X$/i.exec(op))) return { kind: "x", expr: m[1] };
    if ((m = /^(.*),\s*Y$/i.exec(op))) return { kind: "y", expr: m[1] };
    return { kind: "plain", expr: op };
  }

  function parseLine(raw) {
    let s = stripComment(raw).trim();
    const r = { label: null, op: null, arg: "", assign: null };
    let m;
    if ((m = /^([A-Za-z_가-힣][A-Za-z0-9_가-힣]*)\s*=\s*(.+)$/.exec(s))) { r.assign = [m[1].toUpperCase(), m[2]]; return r; }
    if ((m = /^\*\s*=\s*(.+)$/.exec(s))) { r.op = "ORG"; r.arg = m[1]; return r; }
    if ((m = /^([A-Za-z_가-힣][A-Za-z0-9_가-힣]*):\s*(.*)$/.exec(s))) { r.label = m[1].toUpperCase(); s = m[2]; }
    if (!s) return r;
    m = /^(\.?[A-Za-z_가-힣][A-Za-z0-9_가-힣]*)\s*(.*)$/.exec(s);
    if (!m) { r.op = "?"; r.arg = s; return r; }
    r.op = m[1].replace(/^\./, "").toUpperCase(); r.arg = m[2].trim();
    if (r.op === "BYTE") r.op = "DB";
    if (r.op === "WORD") r.op = "DW";
    return r;
  }

  function assemble(src, opt) {
    opt = opt || {};
    const org0 = opt.org == null ? 0x2000 : opt.org;
    const text = String(src).split(/\r?\n/);
    const parsed = text.map(parseLine);
    const labels = Object.assign({}, opt.labels || {});
    const errors = [], modes = [], lines = new Array(text.length).fill(null), segments = [];
    let start = null;

    // 1차: 주소와 길이(방식은 여기서 정해 2차에도 그대로) · 2차: 바이트
    for (let pass = 1; pass <= 2; pass++) {
      let pc = org0, seg = null;
      const seen = {};
      for (let n = 0; n < parsed.length; n++) {
        const p = parsed[n];
        const err = msg => { if (pass === 2 && !errors.some(e => e.line === n + 1)) errors.push({ line: n + 1, msg }); };
        const val = e => {
          const r = evalExpr(e, labels, pc);
          if (r.unknown && pass === 2) throw new Error("「" + r.unknown + "」라는 이름(라벨)이 없어요");
          return r;
        };
        try {
          if (p.assign) {
            const r = val(p.assign[1]); if (!r.unknown) labels[p.assign[0]] = r.v;
            continue;
          }
          if (p.label) {
            if (pass === 1) { if (seen[p.label]) throw Object.assign(new Error("라벨 「" + p.label + "」가 두 번 나와요"), { keep: true }); labels[p.label] = pc; }
            else if (labels[p.label] !== pc) err("라벨 「" + p.label + "」가 두 번 나오거나 자리가 어긋나요");
            seen[p.label] = true;
          }
          if (!p.op) continue;
          if (p.op === "ORG") { const r = val(p.arg); pc = r.v & 0xffff; seg = null; continue; }
          let bytes = null, len = 0;
          if (p.op === "DB" || p.op === "DW") {
            bytes = [];
            splitArgs(p.arg).forEach(a => {
              if (p.op === "DB" && /^".*"$/.test(a)) { for (const ch of a.slice(1, -1)) { if (ch.charCodeAt(0) > 255) throw new Error("화면에는 영어 · 숫자 · 기호만 나와요: " + ch); bytes.push(ch.charCodeAt(0)); } return; }
              const r = val(a);
              if (p.op === "DB") { if (pass === 2 && (r.v < -128 || r.v > 255)) throw new Error("DB 값은 0~255 예요: " + a); bytes.push(r.v & 0xff); }
              else bytes.push(r.v & 0xff, (r.v >> 8) & 0xff);
            });
            len = bytes.length;
          } else if (p.op === "DS") {
            const a = splitArgs(p.arg), cnt = val(a[0]).v, fill = a[1] ? val(a[1]).v : 0;
            bytes = new Array(Math.max(0, cnt)).fill(fill & 0xff); len = bytes.length;
          } else {
            const tab = C.BY_NAME[p.op];
            if (!tab) throw Object.assign(new Error("모르는 명령이에요: " + p.op + (/:$/.test(p.op) ? "" : " (라벨이면 뒤에 : 를 붙여요)")), { keep: true });
            let sh = operandShape(p.arg);
            if (sh.kind === "acc" && tab.acc == null) sh = { kind: "plain", expr: p.arg };   // 라벨 이름이 A 인 경우
            let v = 0, r = null;
            if (sh.expr != null) { r = val(sh.expr); v = r.v; }
            let mode;
            if (pass === 1) {
              const small = r && !r.unknown && v >= 0 && v < 256 && !/^\$0[0-9A-Fa-f]{2,}$/.test(sh.expr.trim());
              if (BRANCH.test(p.op)) mode = "rel";
              else if (sh.kind === "none") mode = tab.imp != null ? "imp" : "acc";
              else if (sh.kind === "acc") mode = "acc";
              else if (sh.kind === "imm" || sh.kind === "izx" || sh.kind === "izy" || sh.kind === "ind") mode = sh.kind;
              else {
                const z = sh.kind === "plain" ? "zp" : sh.kind === "x" ? "zpx" : "zpy";
                const a = sh.kind === "plain" ? "abs" : sh.kind === "x" ? "abx" : "aby";
                mode = (small && tab[z] != null) || tab[a] == null ? z : a;
              }
              modes[n] = mode;
            } else mode = modes[n];
            if (mode == null || tab[mode] == null) throw Object.assign(new Error(p.op + " 명령은 「" + (p.arg || "값 없음") + "」 꼴을 쓸 수 없어요"), { keep: true });
            if (sh.kind === "none" && mode !== "imp" && mode !== "acc") throw Object.assign(new Error(p.op + " 뒤에 값이 필요해요"), { keep: true });
            len = C.LEN[mode];
            if (pass === 2) {
              bytes = [tab[mode]];
              if (mode === "rel") {
                const off = v - (pc + 2);
                if (off < -128 || off > 127) throw new Error("갈림(" + p.op + ")은 앞뒤 128바이트까지만 갈 수 있어요. JMP 를 같이 쓰세요");
                bytes.push(off & 0xff);
              } else if (len === 2) {
                if (mode === "imm" ? (v < -128 || v > 255) : (v < 0 || v > 255)) throw new Error("이 자리에는 $00~$FF 만 들어가요: " + p.arg);
                bytes.push(v & 0xff);
              } else if (len === 3) {
                if (v < 0 || v > 0xffff) throw new Error("주소는 $0000~$FFFF 예요: " + p.arg);
                bytes.push(v & 0xff, v >> 8);
              }
            }
          }
          if (pass === 2 && bytes && bytes.length) {
            if (!seg) { seg = { addr: pc, bytes: [] }; segments.push(seg); }
            for (const b of bytes) seg.bytes.push(b);
            lines[n] = { addr: pc, bytes };
            if (start == null && p.op !== "DB" && p.op !== "DW" && p.op !== "DS") start = pc;
          }
          pc += len;
        } catch (e) {
          if (pass === 1 && e.keep) errors.push({ line: n + 1, msg: e.message });
          else err(e.message);
          if (pass === 1) { modes[n] = null; }
        }
      }
    }
    errors.sort((a, b) => a.line - b.line);
    const size = segments.reduce((s, g) => s + g.bytes.length, 0);
    if (start == null && segments.length) start = segments[0].addr;
    return { ok: !errors.length, errors, segments, lines, labels, start, size };
  }

  /* 한 명령 역어셈블 → { text, len, bytes, name } */
  function disasm(read, addr) {
    const op = read(addr & 0xffff), o = C.OPS[op];
    if (!o) return { text: "???", len: 1, bytes: [op], name: "???" };
    const bytes = []; for (let i = 0; i < o.len; i++) bytes.push(read((addr + i) & 0xffff));
    const b = bytes[1], w = bytes[1] | (bytes[2] << 8);
    let a = "";
    switch (o.mode) {
      case "acc": a = "A"; break;
      case "imm": a = "#$" + hex(b); break;
      case "zp": a = "$" + hex(b); break;
      case "zpx": a = "$" + hex(b) + ",X"; break;
      case "zpy": a = "$" + hex(b) + ",Y"; break;
      case "abs": a = "$" + hex(w, 4); break;
      case "abx": a = "$" + hex(w, 4) + ",X"; break;
      case "aby": a = "$" + hex(w, 4) + ",Y"; break;
      case "ind": a = "($" + hex(w, 4) + ")"; break;
      case "izx": a = "($" + hex(b) + ",X)"; break;
      case "izy": a = "($" + hex(b) + "),Y"; break;
      case "rel": a = "$" + hex((addr + 2 + (b < 128 ? b : b - 256)) & 0xffff, 4); break;
    }
    return { text: o.name + (a ? " " + a : ""), len: o.len, bytes, name: o.name };
  }

  const api = { assemble, disasm, evalExpr, hex };
  root.HKAsm = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);

/* 컴퓨터 학원 — 「학원 컴퓨터 HB-8」(이 앱의 자체 가상 기계). window.HKMachine (node: module.exports)
 * hakwon_cpu.js · hakwon_asm.js 다음에 읽는다. 화면 없이도 돈다(채점 · 봇 대결 · 시험).
 *
 * 주소표
 *   $0000-$00FF  0쪽(빠른 서랍). $F0-$FF 는 기본 루틴이 쓴다
 *   $0100-$01FF  스택
 *   $0200-$03FF  빈 서랍(작은 프로그램 · 놀이 규약의 입력과 답)
 *   $0400-$07BF  글자 화면 40×24 (주소 = $0400 + 줄×40 + 칸)
 *   $0800-$0F7F  색 그림 40×48, 16색 (주소 = $0800 + y×40 + x)
 *   $1000-$177F  흑백 그림 160×96 (한 바이트에 8점, 왼쪽이 위 비트. 주소 = $1000 + y×20 + x/8)
 *   $2000-$BFFF  프로그램 자리(기본 시작 $2000)
 *   $D000 KEY    눌린 글자 키(없으면 0). 읽으면 비워진다
 *   $D001 PAD    지금 누르고 있는 방향: 1 위 · 2 아래 · 4 왼 · 8 오른 · 16 빈칸
 *   $D002 RND    읽을 때마다 새 난수 0~255
 *   $D003 CLK    시계(1/60초마다 1 올라감, 아래 바이트) · $D004 위 바이트
 *   $D005 WAIT   N 을 넣으면 N 프레임(1/60초) 쉰다
 *   $D010 SPK    읽거나 쓸 때마다 스피커 판이 한 번 움직인다(딸깍)
 *   $D020 MODE   0 글자 · 1 색 그림 · 2 흑백 그림 · 3 색 그림 + 아래 글자 4줄
 *   $F000-$FFFF  기본 루틴(아래 ROM, 이 앱에서 지은 것)
 */
(function (root) {
  "use strict";
  const node = typeof require === "function" && typeof module !== "undefined";
  const C = root.HKCPU || (node ? require("./hakwon_cpu.js") : null);
  const A = root.HKAsm || (node ? require("./hakwon_asm.js") : null);

  const HZ = 1000000, FRAME = Math.round(HZ / 60);
  const TEXT = 0x0400, LORES = 0x0800, HIRES = 0x1000, ORG = 0x2000, END = 0xfff0;

  /* ── 기본 루틴(ROM) ── */
  const ROM_SRC = `
CURX = $F0
CURY = $F1
PTR  = $F2
SRC  = $F4
TMP  = $F6
SAVA = $F7
STR  = $F8
SAVX = $FA
SAVY = $FB
    ORG $F000
; 글자 화면 지우고 커서를 왼쪽 위로
CLS:    PHA
        TXA
        PHA
        LDA #$20
        LDX #0
CLS1:   STA $0400,X
        STA $0500,X
        STA $0600,X
        STA $06C0,X
        INX
        BNE CLS1
        STX CURX
        STX CURY
        PLA
        TAX
        PLA
        RTS
; A 의 글자를 커서 자리에. $0D 는 줄바꿈
PUTC:   STA SAVA
        STX SAVX
        STY SAVY
        CMP #$0D
        BEQ NEWL
        LDX CURY
        LDA ROWLO,X
        STA PTR
        LDA ROWHI,X
        STA PTR+1
        LDY CURX
        LDA SAVA
        STA (PTR),Y
        INC CURX
        LDA CURX
        CMP #40
        BCC PDONE
NEWL:   LDA #0
        STA CURX
        INC CURY
        LDA CURY
        CMP #24
        BCC PDONE
        JSR SCROLL
        LDA #23
        STA CURY
PDONE:  LDX SAVX
        LDY SAVY
        LDA SAVA
        RTS
; 한 줄 위로 밀기
SCROLL: LDA #$28
        STA SRC
        LDA #$00
        STA PTR
        LDA #$04
        STA SRC+1
        STA PTR+1
        LDX #23
SC1:    LDY #0
SC2:    LDA (SRC),Y
        STA (PTR),Y
        INY
        CPY #40
        BNE SC2
        LDA SRC
        CLC
        ADC #40
        STA SRC
        BCC SC3
        INC SRC+1
SC3:    LDA PTR
        CLC
        ADC #40
        STA PTR
        BCC SC4
        INC PTR+1
SC4:    DEX
        BNE SC1
        LDA #$20
        LDY #39
SC5:    STA $0798,Y
        DEY
        BPL SC5
        RTS
; 키가 눌릴 때까지 기다려 A 에
GETKEY: LDA $D000
        BEQ GETKEY
        RTS
; A 를 16진 두 글자로
PUTHEX: PHA
        PHA
        LSR A
        LSR A
        LSR A
        LSR A
        JSR NIB
        PLA
        AND #$0F
        JSR NIB
        PLA
        RTS
NIB:    CMP #10
        BCC NIB1
        ADC #6
NIB1:   ADC #$30
        JMP PUTC
; A 를 10진(0~255)으로
PUTDEC: STA TMP
        PHA
        TXA
        PHA
        TYA
        PHA
        LDA TMP
        LDY #0
        LDX #0
PD1:    CMP #100
        BCC PD2
        SBC #100
        INX
        BNE PD1
PD2:    STA TMP
        CPX #0
        BEQ PD3
        TXA
        ORA #$30
        JSR PUTC
        LDY #1
PD3:    LDA TMP
        LDX #0
PD4:    CMP #10
        BCC PD5
        SBC #10
        INX
        BNE PD4
PD5:    STA TMP
        CPX #0
        BNE PD6
        CPY #0
        BEQ PD7
PD6:    TXA
        ORA #$30
        JSR PUTC
PD7:    LDA TMP
        ORA #$30
        JSR PUTC
        PLA
        TAY
        PLA
        TAX
        PLA
        RTS
; 글줄 찍기: A=주소 아래, X=주소 위. 0 에서 끝
PRINT:  STA STR
        STX STR+1
        TYA
        PHA
        LDY #0
PR1:    LDA (STR),Y
        BEQ PR2
        JSR PUTC
        INY
        BNE PR1
PR2:    PLA
        TAY
        RTS
; 색 점 찍기: X=가로 0~39, Y=세로 0~47, A=색 0~15
PLOT:   PHA
        LDA GLO,Y
        STA PTR
        LDA GHI,Y
        STA PTR+1
        STY SAVY
        TXA
        TAY
        PLA
        STA (PTR),Y
        LDY SAVY
        RTS
; 색 점 읽기: X, Y → A
PEEKP:  LDA GLO,Y
        STA PTR
        LDA GHI,Y
        STA PTR+1
        STY SAVY
        TXA
        TAY
        LDA (PTR),Y
        LDY SAVY
        RTS
; 색 그림을 A 색으로 채우기
CLG:    STA SAVA
        STX SAVX
        LDX #0
CG1:    STA $0800,X
        STA $0900,X
        STA $0A00,X
        STA $0B00,X
        STA $0C00,X
        STA $0D00,X
        STA $0E00,X
        STA $0E80,X
        INX
        BNE CG1
        LDX SAVX
        RTS
; A 프레임 쉬기
WAITF:  STA $D005
        RTS
`;
  function rows(base, n, step) { const lo = [], hi = []; for (let i = 0; i < n; i++) { const a = base + i * step; lo.push(a & 0xff); hi.push(a >> 8); } return [lo, hi]; }
  const [tl, th] = rows(TEXT, 24, 40), [gl, gh] = rows(LORES, 48, 40);
  const db = (name, a) => name + ": DB " + a.join(",") + "\n";
  const ENTRIES = ["CLS", "PUTC", "GETKEY", "PUTHEX", "PUTDEC", "PRINT", "PLOT", "PEEKP", "CLG", "WAITF"];
  const rom = A.assemble(ROM_SRC + db("ROWLO", tl) + db("ROWHI", th) + db("GLO", gl) + db("GHI", gh) +
    "    ORG $FF00\n" + ENTRIES.map(e => "    JMP " + e).join("\n"), { org: 0xf000 });
  if (!rom.ok) throw new Error("ROM: " + JSON.stringify(rom.errors));
  /* 프로그램이 부르는 고정 주소(JSR $FF00 …) — 어셈블러에 이름으로도 넣어 준다 */
  const KERNEL = {};
  ENTRIES.forEach((e, i) => { KERNEL[e] = 0xff00 + i * 3; });
  const SYMBOLS = Object.assign({ KEY: 0xd000, PAD: 0xd001, RND: 0xd002, CLK: 0xd003, CLKH: 0xd004, WAIT: 0xd005, SPK: 0xd010, MODE: 0xd020, SCREEN: TEXT, LORES, HIRES, CURX: 0xf0, CURY: 0xf1 }, KERNEL);

  function assemble(src, org) { return A.assemble(src, { org: org == null ? ORG : org, labels: SYMBOLS }); }

  /* ── 기계 ── opt: { seed, rnd:[정해 둔 난수], keys:'글자들', keyEvery: 클럭 } */
  function Machine(opt) {
    opt = opt || {};
    const m = this;
    m.mem = new Uint8Array(65536);
    m.cpu = new C.CPU(a => m.read(a), (a, v) => m.write(a, v));
    m.breaks = new Set();
    m.seed = (opt.seed == null ? (Math.random() * 0xffffffff) : opt.seed) >>> 0 || 1;
    m.rndList = opt.rnd || null; m.rndAt = 0;
    m.keyQueue = []; m.key = 0; m.keyEvery = opt.keyEvery || 20000; m.keyAt = 0;
    m.pad = 0; m.clicks = []; m.clickCount = 0; m.dirty = true; m.onWrite = null;
    m.reset();
    if (opt.keys != null) m.type(opt.keys);
  }
  const M = Machine.prototype;
  M.reset = function () {
    this.mem.fill(0);
    this.mem.fill(0x20, TEXT, TEXT + 960);
    rom.segments.forEach(s => this.mem.set(s.bytes, s.addr));
    this.mem[0xfffc] = 0; this.mem[0xfffd] = ORG >> 8;
    this.mem[0xfffe] = END & 0xff; this.mem[0xffff] = END >> 8;
    this.cpu.reset();
    this.mode = 0; this.key = 0; this.keyQueue = []; this.clicks = []; this.clickCount = 0; this.dirty = true;
    this.running = false; this.stopped = null;
  };
  M.rand = function () {
    if (this.rndList) return this.rndList[this.rndAt++ % this.rndList.length] & 0xff;
    let x = this.seed; x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; this.seed = x >>> 0 || 1;
    return (this.seed >>> 16) & 0xff;
  };
  M.read = function (a) {
    if (a < 0xd000 || a > 0xd0ff) return this.mem[a];
    switch (a) {
      case 0xd000: {
        if (!this.key && this.keyQueue.length && this.cpu.cycles >= this.keyAt) { this.key = this.keyQueue.shift(); this.keyAt = this.cpu.cycles + this.keyEvery; }
        const k = this.key; this.key = 0; return k;
      }
      case 0xd001: return this.pad;
      case 0xd002: return this.rand();
      case 0xd003: return Math.floor(this.cpu.cycles / FRAME) & 0xff;
      case 0xd004: return (Math.floor(this.cpu.cycles / FRAME) >> 8) & 0xff;
      case 0xd010: this.click(); return 0;
      case 0xd020: return this.mode;
      default: return this.mem[a];
    }
  };
  M.write = function (a, v) {
    if (a >= 0xf000) return;                                    // ROM 은 못 고친다
    if (a >= 0xd000 && a <= 0xd0ff) {
      if (a === 0xd005) { if (v) this.cpu.cycles = (Math.floor(this.cpu.cycles / FRAME) + v) * FRAME; this.waited = true; }
      else if (a === 0xd010) this.click();
      else if (a === 0xd020) { this.mode = v & 3; this.dirty = true; }
      else if (a === 0xd000) this.key = 0;
      return;
    }
    this.mem[a] = v;
    if (a >= TEXT && a < HIRES + 1920) this.dirty = true;
    if (this.onWrite) this.onWrite(a, v);
  };
  M.click = function () { this.clickCount++; if (this.clicks.length < 4000) this.clicks.push(this.cpu.cycles); };
  M.press = function (code) { this.key = code & 0x7f; };
  M.type = function (s) { for (const ch of String(s)) this.keyQueue.push(ch === "\n" ? 13 : ch.charCodeAt(0) & 0x7f); };

  M.load = function (segments) { segments.forEach(s => s.bytes.forEach((b, i) => { const a = (s.addr + i) & 0xffff; if (a < 0xf000) this.mem[a] = b; })); this.dirty = true; };
  /* G: 그 주소부터 실행 준비. RTS 로 끝나면 「끝」으로 돌아온다 */
  M.go = function (addr) {
    const c = this.cpu;
    c.sp = 0xff; c.jam = false; c.d = 0;
    c.push((END - 1) >> 8); c.push((END - 1) & 0xff);
    c.pc = addr & 0xffff; this.running = true; this.stopped = null;
  };
  M.stop = function (why) { this.running = false; this.stopped = why; return why; };
  /* 한 명령. 멈추면 {why:'end'|'brk'|'jam'} 를 돌려줌 */
  M.step = function () {
    const c = this.cpu;
    if (c.pc === END) return this.stop({ why: "end" });
    const op = this.mem[c.pc];
    if (op === 0x00) return this.stop({ why: "brk", pc: c.pc });
    if (!c.step()) return this.stop({ why: "jam", pc: c.pc, op });
    if (c.pc === END) return this.stop({ why: "end" });
    return null;
  };
  /* budget 클럭만큼 실행. 멈춤점 · 끝이면 바로 멈춘다 */
  M.run = function (budget) {
    const c = this.cpu, until = c.cycles + budget, brk = this.breaks.size ? this.breaks : null;
    let first = true;
    while (this.running && c.cycles < until) {
      if (brk && !first && brk.has(c.pc)) { this.running = false; return (this.stopped = { why: "break", pc: c.pc }); }
      first = false;
      const r = this.step();
      if (r) return r;
    }
    return null;
  };
  /* 끝날 때까지(최대 max 클럭) — 채점 · 봇용. 시간이 넘으면 {why:'long'} */
  M.call = function (addr, max) {
    this.go(addr);
    const r = this.run(max || 2000000);
    return r || this.stop({ why: "long", pc: this.cpu.pc });
  };

  /* 화면의 글(채점 · 시험용) */
  M.text = function (row) {
    const lines = [];
    for (let y = 0; y < 24; y++) {
      let s = "";
      for (let x = 0; x < 40; x++) { const c = this.mem[TEXT + y * 40 + x] & 0x7f; s += c >= 32 && c < 127 ? String.fromCharCode(c) : c === 0 ? " " : "■"; }
      lines.push(s);
    }
    return row == null ? lines.join("\n") : lines[row];
  };

  const api = { Machine, HZ, FRAME, TEXT, LORES, HIRES, ORG, END, KERNEL, SYMBOLS, ROM: rom, assemble };
  root.HKMachine = api;
  if (node) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);

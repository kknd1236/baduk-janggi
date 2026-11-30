/* CPU 시험.  node docs/hakwon/tools/test_cpu.js [6502_functional_test.bin]
 * 인자를 주면 Klaus Dormann 의 6502 functional test(GPL-3, https://github.com/Klaus2m5/6502_65C02_functional_tests
 * 의 bin_files/6502_functional_test.bin — 저장소에는 넣지 않음)를 $0400 에서 돌려 $3469 의 제자리 뛰기에 닿는지 본다.
 */
const fs = require("fs"), path = require("path");
const HALL = path.join(__dirname, "..", "..", "hall");
const C = require(path.join(HALL, "hakwon_cpu.js"));
const M = require(path.join(HALL, "hakwon_machine.js"));
const A = require(path.join(HALL, "hakwon_asm.js"));
let pass = 0, fail = 0;
const ok = (c, name) => { if (c) pass++; else { fail++; console.log("실패:", name); } };

ok(C.OPS.filter(Boolean).length === 151, "공식 명령 151개");

// 모든 명령이 어셈블 → 역어셈블 → 어셈블에서 같은 바이트
const mem = new Uint8Array(65536);
C.OPS.forEach((o, code) => {
  if (!o) return;
  mem.set([code, 0x44, 0x12], 0x2000);
  if (o.len === 3 && o.mode !== "abs") mem[0x2002] = 0x12;
  const d = A.disasm(a => mem[a], 0x2000), r = A.assemble(d.text, { org: 0x2000 });
  const want = Array.from(mem.slice(0x2000, 0x2000 + o.len)).join();
  ok(r.ok && r.segments[0].bytes.join() === want, "왕복 " + d.text + " " + JSON.stringify(r.errors));
});

// 십진 모드: 올바른 BCD 두 수의 ADC · SBC 를 모두
const cpu = new C.CPU(() => 0, () => {});
const bcd = n => ((n / 10 | 0) << 4) | (n % 10);
let bad = 0;
for (let x = 0; x < 100; x++) for (let y = 0; y < 100; y++) for (let c = 0; c < 2; c++) {
  cpu.d = 1; cpu.a = bcd(x); cpu.c = c; cpu.adc(bcd(y));
  if (cpu.a !== bcd((x + y + c) % 100) || cpu.c !== (x + y + c > 99 ? 1 : 0)) bad++;
  cpu.a = bcd(x); cpu.c = c; cpu.sbc(bcd(y));
  const t = x - y - (1 - c);
  if (cpu.a !== bcd((t + 100) % 100) || cpu.c !== (t >= 0 ? 1 : 0)) bad++;
}
ok(bad === 0, "십진 모드 40,000가지 (틀림 " + bad + ")");

// 기본 루틴
const run = src => { const r = M.assemble(src); if (!r.ok) throw new Error(JSON.stringify(r.errors)); const m = new M.Machine({ seed: 7 }); m.load(r.segments); m.result = m.call(r.start); return m; };
let m = run('LDA #<S\nLDX #>S\nJSR PRINT\nLDA #255\nJSR PUTDEC\nLDA #$AF\nJSR PUTHEX\nRTS\nS: DB "HI ",0');
ok(m.result.why === "end" && m.text(0).startsWith("HI 255AF"), "PRINT · PUTDEC · PUTHEX: " + m.text(0));
m = run("LDX #30\nL: TXA\nPHA\nJSR PUTDEC\nLDA #13\nJSR PUTC\nPLA\nTAX\nDEX\nBNE L\nRTS");
ok(m.text(0).trim() === "23" && m.text(22).trim() === "1", "SCROLL: " + m.text(0).trim() + "/" + m.text(22).trim());
m = run("LDA #3\nJSR CLG\nLDX #39\nLDY #47\nLDA #9\nJSR PLOT\nJSR PEEKP\nSTA $0200\nRTS");
ok(m.mem[0x0800] === 3 && m.mem[0x0f7f] === 9 && m.mem[0x200] === 9 && m.mem[0x1000] === 0, "CLG · PLOT · PEEKP");
m = run("JSR GETKEY\nSTA $0200\nLDA #30\nJSR WAITF\nLDA CLK\nSTA $0201\nRTS");
ok(m.result.why === "long", "키가 없으면 GETKEY 는 기다림");
m = new M.Machine({ keys: "Z", seed: 1 }); let r = M.assemble("JSR GETKEY\nSTA $0200\nLDA #30\nJSR WAITF\nLDA CLK\nSTA $0201\nRTS"); m.load(r.segments); m.call(r.start);
ok(m.mem[0x200] === 90 && m.mem[0x201] >= 30, "GETKEY · WAITF · CLK");

// 어셈블러 오류는 줄 번호와 함께
r = M.assemble("LDA #1\nXYZ\nSTA $400\nBNE 없는곳\nLDA #300");
ok(!r.ok && r.errors.map(e => e.line).join() === "2,4,5", "오류 줄: " + JSON.stringify(r.errors));

// 기능 시험(선택)
const bin = process.argv[2];
if (bin) {
  const ram = new Uint8Array(65536); ram.set(fs.readFileSync(bin));
  const c = new C.CPU(a => ram[a], (a, v) => { ram[a] = v; });
  c.pc = 0x0400; let last = -1, n = 0;
  const t0 = Date.now();
  while (c.pc !== last && n < 100000000) { last = c.pc; if (!c.step()) break; n++; }
  ok(c.pc === 0x3469, "6502 functional test 끝 주소 $" + c.pc.toString(16));
  console.log(`기능 시험: $${c.pc.toString(16)} 에서 멈춤, 명령 ${n}개, 클럭 ${c.cycles}, ${Date.now() - t0}ms`);
}
console.log(`통과 ${pass} · 실패 ${fail}`);
process.exit(fail ? 1 : 0);

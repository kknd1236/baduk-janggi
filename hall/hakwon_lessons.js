/* 컴퓨터 학원 — 수업과 자동 채점. window.HKLessons (node: module.exports)
 * 수업: { id, ch, title, book(교재 폴더), say:[글], ex(보기 프로그램), exLang, task }
 * task: { lang:'quiz'|'mon'|'hex'|'asm'|'bot', goal, starter, solution, hints:[셋], tests:[…], quiz:[[물음, 답]], bot, need }
 * 시험 하나: { set:{주소:값|[값]}, keys, pad, rnd, a, x, y, end:'any', max, expect:[…] }
 *   expect: ['mem',주소,값|[값]] ['text',줄,칸,글] ['clicks',최소,최대] ['pix',x,y,색] ['pixels',색,개수] ['mode',m] ['cycles',최소,최대] ['code',줄,칸,[글자번호]]
 * 검산: node docs/hakwon/tools/test_lessons.js (모든 정답 통과 · 처음 코드(starter)는 탈락)
 */
(function (root) {
  "use strict";
  const node = typeof require === "function" && typeof module !== "undefined";
  const M = root.HKMachine || (node ? require("./hakwon_machine.js") : null);
  const B = root.HKBots || (node ? require("./hakwon_bots.js") : null);

  const CHAPTERS = [
    ["00", "컴퓨터는 숫자만 안다", "00-numbers"],
    ["01", "번호 붙은 서랍", "01-memory"],
    ["02", "첫 기계어", "02-first"],
    ["03", "셈 · 갈림 · 되풀이", "03-basics"],
    ["04", "한 걸음 더", "04-more"],
    ["05", "만들어 보기", "05-games"],
    ["06", "기계어로 두는 한 수", "06-bots"]
  ];
  const L = [];
  const add = o => L.push(o);
  const h2 = v => v.toString(16).toUpperCase().padStart(2, "0");

  /* ── 0 ── */
  add({
    id: "0-1", ch: 0, title: "손가락으로 세는 2진수", book: "00-numbers",
    say: ["컴퓨터 속에는 **켜짐(1)과 꺼짐(0)** 두 가지뿐이에요. 손가락 하나를 스위치 하나라고 해 봐요.",
      "오른손 네 손가락에 오른쪽부터 **1, 2, 4, 8** 값을 붙여요. 편 손가락 값을 더하면 그 수예요. 예: 8 과 2 를 펴면 `1010` = 10.",
      "스위치 하나를 **비트**, 여덟 개 묶음을 **바이트**라고 해요. 바이트 하나는 0부터 255까지예요."],
    task: {
      lang: "quiz", goal: "손가락을 펴 보며 답을 적어요.",
      quiz: [["2진수 0101 은 십진수로?", "5"], ["2진수 1111 은 십진수로?", "15"], ["십진수 9 를 손가락 네 개(2진수 네 자리)로?", "1001"], ["바이트 하나에는 비트가 몇 개?", "8"]],
      hints: ["자리 값은 오른쪽부터 1, 2, 4, 8 이에요.", "0101 은 4 와 1 을 편 거예요.", "9 = 8 + 1 이에요."]
    }
  });
  add({
    id: "0-2", ch: 0, title: "16진수 — 네 손가락을 한 글자로", book: "00-numbers",
    say: ["2진수는 너무 길어요. 그래서 **네 자리씩 묶어 한 글자**로 씁니다. 0~9 다음은 **A(10) B(11) C(12) D(13) E(14) F(15)**.",
      "바이트 하나는 두 글자: `00` ~ `FF`. 16진수에는 앞에 `$` 를 붙여요. `$2A` = 2×16 + 10 = 42.",
      "칠판의 표를 보면서 해 보세요."],
    task: {
      lang: "quiz", goal: "16진수와 십진수를 오가요.",
      quiz: [["$A 는 십진수로?", "10"], ["$10 은 십진수로?", "16"], ["십진수 255 는 16진수 두 글자로?", "FF"], ["2진수 0010 1010 은 16진수로?", "2A"], ["$41 은 십진수로?", "65"]],
      hints: ["$10 은 16이 한 묶음, 낱개 0 이에요.", "네 자리씩: 0010 → 2, 1010 → A.", "$41 = 4×16 + 1."]
    }
  });

  /* ── 1 ── */
  add({
    id: "1-1", ch: 1, title: "서랍 들여다보기", book: "01-memory",
    say: ["메모리는 **번호 붙은 서랍 65,536개**예요. 서랍마다 바이트 하나가 들어 있고, 번호(주소)는 `$0000` ~ `$FFFF`.",
      "**모니터** 칸에서 서랍을 볼 수 있어요. `0200` 을 치면 그 서랍부터 보여 주고, `0200: 2A` 라고 치면 서랍에 `$2A` 를 넣습니다.",
      "아래 과제는 칸에 모니터 줄을 그대로 적으면 돼요."],
    ex: "0200: 2A", exLang: "mon",
    task: {
      lang: "mon", goal: "서랍 $0200 에 $2A, 바로 다음 서랍 두 개에 $07 과 $FF 를 넣으세요.", starter: "0200: ",
      solution: "0200: 2A 07 FF",
      hints: ["한 줄에 여러 개를 띄어 쓰면 다음 서랍에 차례로 들어가요.", "`0200: 2A` 뒤에 두 바이트를 더 적어요.", "`0200: 2A 07 FF`"],
      tests: [{ expect: [["mem", 0x200, [0x2a, 0x07, 0xff]]] }]
    }
  });
  add({
    id: "1-2", ch: 1, title: "숫자를 넣으면 글자가 나와요", book: "01-memory",
    say: ["서랍 `$0400` 부터는 **화면**이에요. 거기에 숫자를 넣으면 그 번호의 글자가 화면에 나타납니다.",
      "글자 번호(아스키): `A`=$41, `B`=$42 … `H`=$48, `I`=$49, 빈칸=$20.",
      "**첫 성공**을 해 봐요. 모니터에 `0400: 48 49` 를 쳐 보세요."],
    ex: "0400: 48 49", exLang: "mon",
    task: {
      lang: "mon", goal: "화면 맨 윗줄 왼쪽에 OK! 가 보이게 하세요.", starter: "0400: ",
      solution: "0400: 4F 4B 21",
      hints: ["O 는 $4F, K 는 $4B 예요.", "! 는 $21 이에요.", "`0400: 4F 4B 21`"],
      tests: [{ expect: [["text", 0, 0, "OK!"]] }]
    }
  });
  add({
    id: "1-3", ch: 1, title: "화면 가운데 찾기", book: "01-memory",
    say: ["글자 화면은 **가로 40칸 × 세로 24줄**이에요. 줄은 0번부터, 칸도 0번부터 세요.",
      "주소 = `$0400` + 줄 × 40 + 칸. 둘째 줄(1번 줄) 첫 칸은 `$0400 + 40 = $0428`.",
      "10번 줄은 10 × 40 = 400 = `$190` 만큼 뒤예요."],
    task: {
      lang: "mon", goal: "10번 줄, 19번 칸에 별(*, $2A)을 놓으세요.", starter: "",
      solution: "05A3: 2A",
      hints: ["10 × 40 + 19 = 419 예요.", "419 를 16진수로 바꾸면 $1A3.", "$0400 + $01A3 = $05A3. `05A3: 2A`"],
      tests: [{ expect: [["text", 10, 19, "*"]] }]
    }
  });

  /* ── 2 ── */
  add({
    id: "2-1", ch: 2, title: "16진수로 짜는 첫 프로그램", book: "02-first",
    say: ["지금까지는 **우리가** 서랍에 넣었어요. 이제 **컴퓨터에게 시킵니다.**",
      "컴퓨터 속 일꾼(CPU)은 **A** 라는 손바닥이 하나 있어요. `A9 41` = 「$41 을 손에 쥐어라」, `8D 00 04` = 「손의 것을 서랍 $0400 에 넣어라」, `60` = 「끝, 돌아가라」.",
      "주소는 **아래 바이트를 먼저** 적어요: $0400 → `00 04`.",
      "아래 보기를 넣고 **실행**해 보세요. A 가 나타납니다."],
    ex: "2000: A9 41 8D 00 04 60", exLang: "hex",
    task: {
      lang: "hex", goal: "맨 윗줄 둘째 칸($0401)에 별(*, $2A)이 나오는 프로그램을 16진수로 쓰세요.", starter: "A9 ",
      solution: "A9 2A 8D 01 04 60",
      hints: ["모양은 `A9 ?? 8D ?? ?? 60` 이에요.", "$0401 은 `01 04` 로 거꾸로 적어요.", "`A9 2A 8D 01 04 60`"],
      tests: [{ expect: [["text", 0, 1, "*"]] }]
    }
  });
  add({
    id: "2-2", ch: 2, title: "같은 것을 어셈블리로", book: "02-first",
    say: ["숫자를 외우기는 힘들어요. 그래서 **이름**을 붙였어요. `A9` = `LDA #`(값 싣기), `8D` = `STA`(넣기), `60` = `RTS`(돌아가기).",
      "이것이 **어셈블리**예요. 어셈블러가 글자를 숫자로 바꿔 줍니다. 편집기 옆에 바뀐 바이트가 나란히 보여요.",
      "`#` 은 「값 그대로」라는 뜻. `#` 이 없으면 「그 주소의 서랍」입니다."],
    ex: "        LDA #$41     ; A9 41\n        STA $0400    ; 8D 00 04\n        RTS          ; 60",
    task: {
      lang: "asm", goal: "맨 윗줄에 HI! 를 쓰세요(LDA · STA 로).", starter: "        LDA #'H'\n        STA $0400\n        RTS",
      solution: "LDA #'H'\nSTA $0400\nLDA #'I'\nSTA $0401\nLDA #'!'\nSTA $0402\nRTS",
      hints: ["글자마다 LDA 와 STA 를 한 번씩.", "둘째 글자는 $0401 에.", "`LDA #'I'` `STA $0401` `LDA #'!'` `STA $0402`"],
      tests: [{ expect: [["text", 0, 0, "HI!"]] }]
    }
  });
  add({
    id: "2-3", ch: 2, title: "서랍에서 서랍으로", book: "02-first",
    say: ["`LDA $0200`(`#` 없음)은 서랍 $0200 **안의 것**을 손에 쥐어요.",
      "일꾼에게는 손이 셋 있어요: **A**(셈하는 손), **X**, **Y**(세는 손). `LDX`, `STX`, `LDY`, `STY` 도 있어요."],
    ex: "        LDA $0200\n        STA $0400\n        RTS",
    task: {
      lang: "asm", goal: "서랍 $0200 과 $0201 의 내용을 서로 맞바꾸세요.", starter: "        LDA $0200\n        ; 여기부터\n        RTS",
      solution: "LDA $0200\nLDX $0201\nSTA $0201\nSTX $0200\nRTS",
      hints: ["하나를 A 에, 다른 하나를 X 에 먼저 쥐어요.", "쥔 다음에 엇갈려 넣어요.", "`LDA $0200` `LDX $0201` `STA $0201` `STX $0200`"],
      tests: [{ set: { 0x200: [3, 9] }, expect: [["mem", 0x200, [9, 3]]] }, { set: { 0x200: [200, 17] }, expect: [["mem", 0x200, [17, 200]]] }]
    }
  });

  /* ── 3 ── */
  add({
    id: "3-1", ch: 3, title: "더하기", book: "03-basics",
    say: ["`ADC` 는 A 에 더해요. **ADd with Carry** — 받아올림 깃발(C)까지 같이 더해서, 더하기 전에 `CLC`(깃발 내리기)를 먼저 해요.", "빼기는 `SEC` 다음에 `SBC`."],
    ex: "        LDA #3\n        CLC\n        ADC #4       ; A = 7\n        STA $0200\n        RTS",
    task: {
      lang: "asm", goal: "$0200 + $0201 의 답을 $0202 에 넣으세요(답은 255를 넘지 않아요).", starter: "        LDA $0200\n        RTS",
      solution: "LDA $0200\nCLC\nADC $0201\nSTA $0202\nRTS",
      hints: ["더하기 전에 CLC.", "`ADC $0201` 은 서랍의 수를 더해요.", "LDA $0200 / CLC / ADC $0201 / STA $0202"],
      tests: [{ set: { 0x200: [12, 30] }, expect: [["mem", 0x202, 42]] }, { set: { 0x200: [100, 155] }, expect: [["mem", 0x202, 255]] }]
    }
  });
  add({
    id: "3-2", ch: 3, title: "깃발 — 넘쳤는지 알기", book: "03-basics",
    say: ["바이트는 255까지예요. 넘치면 0부터 다시 세고 **C 깃발**이 올라가요. 200 + 100 = 300 → A 에는 44, C = 1.",
      "`BCS 이름` = C 가 올라갔으면 그 이름표로 뛰어라. `BCC` = 내려가 있으면."],
    ex: "        LDA #200\n        CLC\n        ADC #100\n        BCS BIG\n        RTS\nBIG:    LDA #'!'\n        STA $0400\n        RTS",
    task: {
      lang: "asm", goal: "$0200 + $0201 의 아래 바이트를 $0202 에, 255를 넘었으면 $0203 에 1, 아니면 0 을 넣으세요.", starter: "        LDA $0200\n        CLC\n        ADC $0201\n        STA $0202\n        RTS",
      solution: "LDA $0200\nCLC\nADC $0201\nSTA $0202\nLDA #0\nADC #0\nSTA $0203\nRTS",
      hints: ["깃발은 LDA 를 해도 그대로예요.", "`BCC` 로 갈라서 0 또는 1 을 넣어요.", "멋진 방법: `LDA #0` `ADC #0` 하면 깃발만 더해져요."],
      tests: [{ set: { 0x200: [200, 100] }, expect: [["mem", 0x202, [44, 1]]] }, { set: { 0x200: [1, 2] }, expect: [["mem", 0x202, [3, 0]]] }, { set: { 0x200: [255, 1] }, expect: [["mem", 0x202, [0, 1]]] }]
    }
  });
  add({
    id: "3-3", ch: 3, title: "견주기와 갈림", book: "03-basics",
    say: ["`CMP #10` 은 A 와 10 을 견줘요(A 는 그대로, 깃발만 바뀜).", "그다음 `BEQ`(같으면) `BNE`(다르면) `BCC`(A 가 작으면) `BCS`(A 가 크거나 같으면)."],
    ex: "        LDA $0200\n        CMP #10\n        BCS BIG\n        LDA #'s'\n        STA $0400\n        RTS\nBIG:    LDA #'B'\n        STA $0400\n        RTS",
    task: {
      lang: "asm", goal: "$0200 과 $0201 가운데 큰 수를 $0202 에 넣으세요.", starter: "        LDA $0200\n        CMP $0201\n        ; 여기부터\n        RTS",
      solution: "LDA $0200\nCMP $0201\nBCS OK\nLDA $0201\nOK: STA $0202\nRTS",
      hints: ["A 가 크거나 같으면 그대로 넣으면 돼요.", "작으면 다른 서랍을 A 에 다시 실어요.", "`BCS OK` / `LDA $0201` / `OK: STA $0202`"],
      tests: [{ set: { 0x200: [5, 80] }, expect: [["mem", 0x202, 80]] }, { set: { 0x200: [90, 7] }, expect: [["mem", 0x202, 90]] }, { set: { 0x200: [4, 4] }, expect: [["mem", 0x202, 4]] }]
    }
  });
  add({
    id: "3-4", ch: 3, title: "홀짝 — 맨 아래 스위치", book: "03-basics",
    say: ["2진수에서 **맨 오른쪽 스위치(1의 자리)** 가 켜져 있으면 홀수예요.", "`AND #1` 은 맨 아래 스위치만 남기고 다 끕니다. 결과가 0 이면 `BEQ` 가 뛰어요."],
    task: {
      lang: "asm", goal: "$0200 에 구슬 개수가 있어요. 홀이면 $0201 에 1, 짝이면 0 을 넣으세요.", starter: "        LDA $0200\n        RTS",
      solution: "LDA $0200\nAND #1\nSTA $0201\nRTS",
      hints: ["스위치 하나만 남기는 명령이 있었죠.", "`AND #1` 의 답은 0 아니면 1 이에요.", "LDA $0200 / AND #1 / STA $0201"],
      tests: [{ set: { 0x200: 7 }, expect: [["mem", 0x201, 1]] }, { set: { 0x200: 8 }, expect: [["mem", 0x201, 0]] }, { set: { 0x200: 255 }, expect: [["mem", 0x201, 1]] }, { set: { 0x200: 0, 0x201: 9 }, expect: [["mem", 0x201, 0]] }]
    }
  });
  add({
    id: "3-5", ch: 3, title: "되풀이", book: "03-basics",
    say: ["X 를 세는 손으로 써요. `INX` 1 더하기, `DEX` 1 빼기, `CPX #40` 견주기.", "`STA $0400,X` 는 「$0400 에서 X 칸 뒤」 서랍이에요. X 를 0부터 39까지 돌리면 한 줄이 됩니다."],
    ex: "        LDX #0\n        LDA #'*'\nLOOP:   STA $0400,X\n        INX\n        CPX #10\n        BNE LOOP\n        RTS",
    task: {
      lang: "asm", goal: "맨 윗줄을 '-' 40개로 채우고, 다음 줄은 비워 두세요.", starter: "        LDX #0\n        LDA #'-'\nLOOP:   STA $0400,X\n        ; 여기부터\n        RTS",
      solution: "LDX #0\nLDA #'-'\nLOOP: STA $0400,X\nINX\nCPX #40\nBNE LOOP\nRTS",
      hints: ["X 를 1 늘리고 40 인지 견줘요.", "40 이 아니면 LOOP 로.", "`INX` `CPX #40` `BNE LOOP`"],
      tests: [{ expect: [["text", 0, 0, "-".repeat(40)], ["text", 1, 0, "    "]] }]
    }
  });
  add({
    id: "3-6", ch: 3, title: "글줄 옮겨 적기", book: "03-basics",
    say: ["`DB \"HELLO\",0` 은 글자 번호를 서랍에 차례로 늘어놓아요. 끝의 0 은 「여기까지」 표시.", "`LDA MSG,X` 로 하나씩 꺼내고, 0 이 나오면 `BEQ` 로 빠져나갑니다."],
    ex: "        LDX #0\nLOOP:   LDA MSG,X\n        BEQ DONE\n        STA $0400,X\n        INX\n        BNE LOOP\nDONE:   RTS\nMSG:    DB \"HELLO\",0",
    task: {
      lang: "asm", goal: "글줄 HAKWON 을 5번 줄(0부터) 10번 칸에 쓰세요. 주소는 $04D2 예요.", starter: "        LDX #0\n        RTS\nMSG:    DB \"HAKWON\",0",
      solution: "LDX #0\nLOOP: LDA MSG,X\nBEQ DONE\nSTA $04D2,X\nINX\nBNE LOOP\nDONE: RTS\nMSG: DB \"HAKWON\",0",
      hints: ["보기의 $0400 을 $04D2 로 바꾸면 돼요.", "$0400 + 5×40 + 10 = $04D2.", "보기를 그대로 옮기고 주소와 글만 바꿔요."],
      tests: [{ expect: [["text", 5, 10, "HAKWON"], ["text", 0, 0, "      "]] }]
    }
  });
  add({
    id: "3-7", ch: 3, title: "1부터 N까지", book: "03-basics",
    say: ["되풀이하면서 **모아 두는 서랍**을 써요. `DEX` 다음에 `BNE` 를 쓰면 X 가 0 이 될 때까지 돕니다(CPX 가 없어도 됨)."],
    task: {
      lang: "asm", goal: "$0200 의 N(1~22)까지 더한 값 1+2+…+N 을 $0201 에 넣으세요.", starter: "        LDX $0200\n        LDA #0\n        STA $0201\n        RTS",
      solution: "LDX $0200\nLDA #0\nLOOP: STX $00\nCLC\nADC $00\nDEX\nBNE LOOP\nSTA $0201\nRTS",
      hints: ["X 를 N 부터 1까지 내려가며 더해요.", "X 를 더하려면 서랍에 잠깐 적어 두고 `ADC`.", "`STX $00` `CLC` `ADC $00` `DEX` `BNE`"],
      tests: [{ set: { 0x200: 10 }, expect: [["mem", 0x201, 55]] }, { set: { 0x200: 1 }, expect: [["mem", 0x201, 1]] }, { set: { 0x200: 22 }, expect: [["mem", 0x201, 253]] }]
    }
  });
  add({
    id: "3-8", ch: 3, title: "서브루틴 — 심부름 부르기", book: "03-basics",
    say: ["자주 하는 일은 한 번만 적고 `JSR 이름` 으로 불러요. 끝에 `RTS` 하면 부른 자리 다음으로 돌아옵니다.",
      "이 컴퓨터에는 미리 만들어 둔 심부름이 있어요: `JSR CLS`(지우기), `JSR PUTC`(A 의 글자 찍기, $0D 는 줄바꿈), `JSR PUTDEC`(A 를 십진수로)."],
    ex: "        JSR CLS\n        JSR STARS\n        JSR STARS\n        RTS\nSTARS:  LDA #'*'\n        JSR PUTC\n        JSR PUTC\n        LDA #13\n        JSR PUTC\n        RTS",
    task: {
      lang: "asm", goal: "화면을 지우고 별 다섯 개짜리 줄을 세 줄 찍으세요. 다섯 개 찍기는 서브루틴으로.", starter: "        JSR CLS\n        JSR STARS\n        RTS\nSTARS:  LDA #'*'\n        JSR PUTC\n        RTS",
      solution: "JSR CLS\nJSR STARS\nJSR STARS\nJSR STARS\nRTS\nSTARS: LDA #'*'\nLDX #5\nS1: JSR PUTC\nDEX\nBNE S1\nLDA #13\nJSR PUTC\nRTS",
      hints: ["STARS 안에서 별 5개 + 줄바꿈($0D = 13).", "PUTC 는 A, X, Y 를 망가뜨리지 않아요.", "부르기는 세 번."],
      tests: [{ expect: [["text", 0, 0, "***** "], ["text", 1, 0, "***** "], ["text", 2, 0, "***** "], ["text", 3, 0, "      "]] }]
    }
  });
  add({
    id: "3-9", ch: 3, title: "스택 — 접시 쌓기", book: "03-basics",
    say: ["`PHA` 는 A 를 접시처럼 위에 쌓고, `PLA` 는 **맨 위부터** 꺼내요. 그래서 넣은 순서의 거꾸로 나옵니다.", "`JSR` 도 돌아올 자리를 이 접시 더미에 적어 둬요. 쌓은 만큼 꼭 꺼내야 해요."],
    task: {
      lang: "asm", goal: "$0200~$0203 의 네 바이트를 거꾸로 해서 $0210~$0213 에 넣으세요.", starter: "        LDX #0\n        RTS",
      solution: "LDX #0\nA1: LDA $0200,X\nPHA\nINX\nCPX #4\nBNE A1\nLDX #0\nA2: PLA\nSTA $0210,X\nINX\nCPX #4\nBNE A2\nRTS",
      hints: ["먼저 넷을 차례로 PHA.", "그다음 넷을 PLA 하며 $0210 부터 넣어요.", "되풀이 두 번이에요."],
      tests: [{ set: { 0x200: [1, 2, 3, 4] }, expect: [["mem", 0x210, [4, 3, 2, 1]]] }, { set: { 0x200: [9, 0, 200, 5] }, expect: [["mem", 0x210, [5, 200, 0, 9]]] }]
    }
  });
  add({
    id: "3-10", ch: 3, title: "키보드 읽기", book: "03-basics",
    say: ["서랍 `$D000`(이름 `KEY`)은 특별해요. 눌린 키의 글자 번호가 들어오고, 없으면 0. 읽으면 비워집니다.", "키가 올 때까지 기다리기: `WAIT: LDA KEY` / `BEQ WAIT`. (`JSR GETKEY` 도 같은 일)"],
    ex: "WAIT:   LDA KEY\n        BEQ WAIT\n        STA $0400\n        RTS",
    task: {
      lang: "asm", goal: "키를 하나 기다려, 그 글자를 맨 윗줄 첫 칸과 둘째 칸에 두 번 쓰세요.", starter: "WAIT:   LDA KEY\n        RTS",
      solution: "WAIT: LDA KEY\nBEQ WAIT\nSTA $0400\nSTA $0401\nRTS",
      hints: ["0 이면 다시 읽어요.", "STA 를 두 번.", "BEQ WAIT / STA $0400 / STA $0401"],
      tests: [{ keys: "Q", expect: [["text", 0, 0, "QQ"]] }, { keys: "7", expect: [["text", 0, 0, "77"]] }]
    }
  });
  add({
    id: "3-11", ch: 3, title: "소리 만들기", book: "03-basics",
    say: ["`$D010`(이름 `SPK`)을 건드릴 때마다 스피커 판이 한 번 움직여 「딱」. **빨리 여러 번** 건드리면 음이 됩니다.",
      "건드리는 사이의 쉬는 시간이 짧을수록 높은 소리예요. 「소리 계단」 디스켓도 보세요."],
    ex: "        LDX #200     ; 몇 번\nTONE:   LDA SPK\n        LDY #100     ; 쉬는 길이\nD:      DEY\n        BNE D\n        DEX\n        BNE TONE\n        RTS",
    task: {
      lang: "asm", goal: "SPK 를 100번 넘게 200번 아래로 건드려 삑 소리를 내세요.", starter: "        LDA SPK\n        RTS",
      solution: "LDX #150\nT: LDA SPK\nLDY #90\nD: DEY\nBNE D\nDEX\nBNE T\nRTS",
      hints: ["X 로 횟수를 세요.", "안쪽 되풀이(Y)는 쉬는 시간.", "보기의 횟수를 150 으로."],
      tests: [{ expect: [["clicks", 101, 199], ["cycles", 5000]] }]
    }
  });
  add({
    id: "3-12", ch: 3, title: "색 점 그리기", book: "03-basics",
    say: ["`MODE`($D020)에 1 을 넣으면 **색 그림** 화면(가로 40 × 세로 48, 16색)이 됩니다.",
      "`LDX #가로` `LDY #세로` `LDA #색` `JSR PLOT` 이면 점 하나. 색 서랍은 `$0800 + 세로×40 + 가로` 이기도 해요."],
    ex: "        LDA #1\n        STA MODE\n        LDX #20\n        LDY #24\n        LDA #3\n        JSR PLOT\n        RTS",
    task: {
      lang: "asm", goal: "색 그림 화면에서 세로 24 줄에 왼쪽 끝(0)부터 오른쪽 끝(39)까지 하늘색(7) 선을 그으세요.", starter: "        LDA #1\n        STA MODE\n        RTS",
      solution: "LDA #1\nSTA MODE\nLDX #0\nLDY #24\nL: LDA #7\nJSR PLOT\nINX\nCPX #40\nBNE L\nRTS",
      hints: ["X 를 0부터 39까지.", "PLOT 앞에 색을 A 에 넣어요.", "`L: LDA #7` `JSR PLOT` `INX` `CPX #40` `BNE L`"],
      tests: [{ expect: [["mode", 1], ["pix", 0, 24, 7], ["pix", 39, 24, 7], ["pixels", 7, 40]] }]
    }
  });

  /* ── 4 ── */
  add({
    id: "4-1", ch: 4, title: "16비트 셈 — 두 칸짜리 수", book: "04-more",
    say: ["255보다 큰 수는 서랍 두 개(아래 · 위)에 나눠 담아요. 아래부터 더하고, 받아올림(C)은 위를 더할 때 저절로 따라옵니다.", "`CLC` 는 **맨 처음 한 번만**."],
    task: {
      lang: "asm", goal: "($0200 아래, $0201 위) + ($0202 아래, $0203 위) → ($0204 아래, $0205 위)", starter: "        CLC\n        LDA $0200\n        ADC $0202\n        STA $0204\n        RTS",
      solution: "CLC\nLDA $0200\nADC $0202\nSTA $0204\nLDA $0201\nADC $0203\nSTA $0205\nRTS",
      hints: ["윗바이트도 똑같이 LDA · ADC · STA.", "두 번째에는 CLC 를 하지 않아요.", "LDA $0201 / ADC $0203 / STA $0205"],
      tests: [{ set: { 0x200: [0xff, 0x00, 0x01, 0x00] }, expect: [["mem", 0x204, [0x00, 0x01]]] }, { set: { 0x200: [0xe8, 0x03, 0xd0, 0x07] }, expect: [["mem", 0x204, [0xb8, 0x0b]]] }]
    }
  });
  add({
    id: "4-2", ch: 4, title: "표 — 셈하지 말고 찾아보기", book: "04-more",
    say: ["이 CPU 에는 곱셈이 없어요. 대신 답을 **표로 적어 두고** 번호로 꺼냅니다: `LDA TABLE,X`."],
    ex: "        LDX #3\n        LDA TWICE,X  ; 6\n        STA $0200\n        RTS\nTWICE:  DB 0,2,4,6,8,10",
    task: {
      lang: "asm", goal: "$0200 의 N(0~15)의 제곱 N×N 을 $0201 에 넣으세요. 표를 쓰세요.", starter: "        LDX $0200\n        RTS\nSQ:     DB 0,1,4,9",
      solution: "LDX $0200\nLDA SQ,X\nSTA $0201\nRTS\nSQ: DB 0,1,4,9,16,25,36,49,64,81,100,121,144,169,196,225",
      hints: ["표를 15×15=225 까지 채워요.", "X 가 번호예요.", "LDX $0200 / LDA SQ,X / STA $0201"],
      tests: [{ set: { 0x200: 0 }, expect: [["mem", 0x201, 0]] }, { set: { 0x200: 7 }, expect: [["mem", 0x201, 49]] }, { set: { 0x200: 15 }, expect: [["mem", 0x201, 225]] }, { set: { 0x200: 12 }, expect: [["mem", 0x201, 144]] }]
    }
  });
  add({
    id: "4-3", ch: 4, title: "난수 — 주사위 만들기", book: "04-more",
    say: ["`RND`($D002)를 읽으면 0~255 가운데 아무 수.", "1~6 을 고르게 뽑으려면: `AND #7` 로 0~7 만 남기고, **6 이상이면 버리고 다시** 읽어요. 그다음 1을 더합니다."],
    task: {
      lang: "asm", goal: "위 방법 그대로 1~6 을 만들어 $0200 에 넣으세요.", starter: "PICK:   LDA RND\n        AND #7\n        RTS",
      solution: "PICK: LDA RND\nAND #7\nCMP #6\nBCS PICK\nCLC\nADC #1\nSTA $0200\nRTS",
      hints: ["`CMP #6` 다음 `BCS PICK`.", "통과하면 1을 더해요.", "CLC / ADC #1 / STA $0200"],
      tests: [{ rnd: [7, 14, 3], expect: [["mem", 0x200, 4]] }, { rnd: [0], expect: [["mem", 0x200, 1]] }, { rnd: [254, 13], expect: [["mem", 0x200, 6]] }]
    }
  });
  add({
    id: "4-4", ch: 4, title: "깜빡임 없이 움직이기", book: "04-more",
    say: ["움직임은 **지우고 → 옮기고 → 그리기**. 화면을 통째로 지우면 깜빡이니 **있던 점만** 지워요.", "`LDA #1` `JSR WAITF` 로 한 프레임(1/60초) 쉬면 눈에 보이는 빠르기가 됩니다."],
    task: {
      lang: "asm", goal: "색 그림에서 노란(3) 점이 세로 10 줄을 왼쪽 끝에서 오른쪽 끝까지 한 칸씩 갑니다. 지나간 자리는 까맣게, 한 칸마다 1프레임 쉬고, 끝(39)에 점을 남기세요.",
      starter: "        LDA #1\n        STA MODE\n        LDX #0\n        LDY #10\n        LDA #3\n        JSR PLOT\n        RTS",
      solution: "LDA #1\nSTA MODE\nLDX #0\nLDY #10\nLDA #3\nJSR PLOT\nL: LDA #1\nJSR WAITF\nLDA #0\nJSR PLOT\nINX\nLDA #3\nJSR PLOT\nCPX #39\nBNE L\nRTS",
      hints: ["쉬고 → 지우고(색 0) → INX → 그리기.", "X 가 39 가 되면 끝.", "`LDA #0` `JSR PLOT` `INX` `LDA #3` `JSR PLOT` `CPX #39` `BNE`"],
      tests: [{ expect: [["pix", 39, 10, 3], ["pixels", 3, 1], ["cycles", 38 * 16667, 100 * 16667]] }]
    }
  });
  add({
    id: "4-5", ch: 4, title: "시간 맞추기", book: "04-more",
    say: ["CPU 는 1초에 백만 번쯤 째깍여요. 빈 되풀이로 쉬어도 되지만, `WAITF`(A 프레임 쉬기)나 시계 `CLK` 가 정확합니다. 60프레임 = 1초."],
    task: {
      lang: "asm", goal: "3초를 세며 맨 윗줄에 1, 2, 3 을 1초마다 하나씩 쓰세요(첫 글자도 1초 뒤).", starter: "        LDA #60\n        JSR WAITF\n        LDA #'1'\n        STA $0400\n        RTS",
      solution: "LDX #0\nL: LDA #60\nJSR WAITF\nTXA\nCLC\nADC #'1'\nSTA $0400,X\nINX\nCPX #3\nBNE L\nRTS",
      hints: ["60프레임 쉬고 글자 쓰기를 세 번.", "되풀이로 줄일 수 있어요.", "'1'+X 를 $0400,X 에."],
      tests: [{ max: 6000000, expect: [["text", 0, 0, "123"], ["cycles", 179 * 16667, 190 * 16667]] }]
    }
  });

  /* ── 5 만들어 보기 ── */
  add({
    id: "5-1", ch: 5, title: "숫자 맞히기의 심장", book: "05-games", disk: "guess",
    say: ["게시판의 **숫자 맞히기** 디스켓을 먼저 해 보세요. 핵심은 「내 답과 숨긴 수 견주기」예요.", "여기서는 그 부분만 만듭니다."],
    task: {
      lang: "asm", goal: "$0200 에 숨긴 수, $0201 에 내 답이 있어요. 맨 윗줄에 내 답이 작으면 UP, 크면 DOWN, 같으면 OK 를 쓰세요.",
      starter: "        LDA $0201\n        CMP $0200\n        ; 갈라 보세요\n        RTS",
      solution: "LDA $0201\nCMP $0200\nBEQ SAME\nBCC SMALL\nLDA #<D\nLDX #>D\nJSR PRINT\nRTS\nSMALL: LDA #<U\nLDX #>U\nJSR PRINT\nRTS\nSAME: LDA #<O\nLDX #>O\nJSR PRINT\nRTS\nU: DB \"UP\",0\nD: DB \"DOWN\",0\nO: DB \"OK\",0",
      hints: ["`BEQ` 를 먼저, 그다음 `BCC`.", "글은 `DB \"UP\",0` 로 적고 `JSR PRINT`.", "`LDA #<U` `LDX #>U` `JSR PRINT`"],
      tests: [{ set: { 0x200: [50, 10] }, expect: [["text", 0, 0, "UP "]] }, { set: { 0x200: [5, 9] }, expect: [["text", 0, 0, "DOWN"]] }, { set: { 0x200: [7, 7] }, expect: [["text", 0, 0, "OK "]] }]
    }
  });
  add({
    id: "5-2", ch: 5, title: "홀짝의 승부 판정", book: "05-games", disk: "oddeven",
    say: ["**홀짝** 디스켓을 해 보고, 판정과 점수 세기를 만들어 봐요. `EOR` 은 두 스위치가 **다를 때** 켜집니다."],
    task: {
      lang: "asm", goal: "$0200 구슬 수, $0201 내 선택(1=홀, 0=짝). 맞혔으면 $0202(이긴 판)를 1 늘리고, 틀렸으면 $0203(진 판)을 1 늘리세요.",
      starter: "        LDA $0200\n        AND #1\n        RTS",
      solution: "LDA $0200\nAND #1\nCMP $0201\nBNE NO\nINC $0202\nRTS\nNO: INC $0203\nRTS",
      hints: ["홀짝 값과 내 선택을 견줘요.", "`INC` 는 서랍의 수를 바로 1 늘려요.", "CMP $0201 / BNE NO / INC $0202 / RTS / NO: INC $0203"],
      tests: [{ set: { 0x200: [5, 1, 0, 0] }, expect: [["mem", 0x202, [1, 0]]] }, { set: { 0x200: [6, 1, 3, 2] }, expect: [["mem", 0x202, [3, 3]]] }, { set: { 0x200: [4, 0, 0, 0] }, expect: [["mem", 0x202, [1, 0]]] }]
    }
  });
  add({
    id: "5-3", ch: 5, title: "주사위 눈 고르기", book: "05-games", disk: "dice",
    say: ["**주사위** 디스켓은 눈 그림을 **비트 표**로 적어 둡니다. 여기서는 글자 화면에 3×3 눈을 그려 봐요.",
      "`LSR` 은 비트를 오른쪽으로 한 칸 밀고, 밀려난 비트가 C 깃발에 들어갑니다."],
    task: {
      lang: "asm", goal: "$0200 의 비트 0~2 를 보고 맨 윗줄 0~2칸에 켜진 비트는 'o', 꺼진 비트는 '.' 을 쓰세요(비트 0 이 0칸).",
      starter: "        LDA $0200\n        LDX #0\n        RTS",
      solution: "LDA $0200\nSTA $00\nLDX #0\nL: LDA #'.'\nLSR $00\nBCC P\nLDA #'o'\nP: STA $0400,X\nINX\nCPX #3\nBNE L\nRTS",
      hints: ["`LSR` 하면 맨 아래 비트가 C 로.", "먼저 A 에 '.' 을 싣고, C 가 켜지면 'o' 로 바꿔요.", "LDA #'.' / LSR $00 / BCC P / LDA #'o' / P: STA $0400,X"],
      tests: [{ set: { 0x200: 5 }, expect: [["text", 0, 0, "o.o "]] }, { set: { 0x200: 2 }, expect: [["text", 0, 0, ".o. "]] }, { set: { 0x200: 7 }, expect: [["text", 0, 0, "ooo "]] }]
    }
  });
  add({
    id: "5-4", ch: 5, title: "움직이는 점과 벽", book: "05-games", disk: "walls",
    say: ["방향은 `PAD`($D001)로 읽어요: 1 위, 2 아래, 4 왼, 8 오른. **벽 앞에서 서기**가 핵심입니다."],
    task: {
      lang: "asm", goal: "$0200 의 x(1~38)를, PAD 의 왼(4)이면 1 줄이고 오른(8)이면 1 늘리세요. 벽(0 과 39)으로는 못 갑니다. 한 번만 움직이고 RTS.",
      starter: "        LDA PAD\n        AND #8\n        RTS",
      solution: "LDA PAD\nAND #4\nBEQ R\nLDA $0200\nCMP #1\nBEQ R\nDEC $0200\nR: LDA PAD\nAND #8\nBEQ E\nLDA $0200\nCMP #38\nBEQ E\nINC $0200\nE: RTS",
      hints: ["왼쪽과 오른쪽을 따로 살펴요.", "왼쪽은 x 가 1 이면 그대로, 오른쪽은 38 이면 그대로.", "`DEC $0200` / `INC $0200` 앞에 CMP."],
      tests: [{ set: { 0x200: 10 }, pad: 8, expect: [["mem", 0x200, 11]] }, { set: { 0x200: 10 }, pad: 4, expect: [["mem", 0x200, 9]] }, { set: { 0x200: 38 }, pad: 8, expect: [["mem", 0x200, 38]] }, { set: { 0x200: 1 }, pad: 4, expect: [["mem", 0x200, 1]] }, { set: { 0x200: 20 }, pad: 0, expect: [["mem", 0x200, 20]] }]
    }
  });
  add({
    id: "5-5", ch: 5, title: "뱀 꼬리 — 새 머리 자리", book: "05-games", disk: "tail",
    say: ["**뱀 꼬리 놀이**는 머리 자리를 256칸 둥근 줄에 적고 꼬리를 뒤따라 지워요. 여기서는 「가장자리를 넘으면 반대편」 판의 새 머리를 셈합니다."],
    task: {
      lang: "asm", goal: "$0200 방향(1 위 · 2 아래 · 4 왼 · 8 오른), $0201 x(0~39), $0202 y(0~47). 한 칸 옮기되 가장자리를 넘으면 반대쪽 끝으로.",
      starter: "        LDA $0200\n        CMP #8\n        BNE DONE\n        INC $0201\nDONE:   RTS",
      solution: "LDA $0200\nCMP #8\nBNE N8\nINC $0201\nLDA $0201\nCMP #40\nBNE E\nLDA #0\nSTA $0201\nRTS\nN8: CMP #4\nBNE N4\nDEC $0201\nBPL E\nLDA #39\nSTA $0201\nRTS\nN4: CMP #2\nBNE N2\nINC $0202\nLDA $0202\nCMP #48\nBNE E\nLDA #0\nSTA $0202\nRTS\nN2: DEC $0202\nBPL E\nLDA #47\nSTA $0202\nE: RTS",
      hints: ["방향 넷을 CMP 로 하나씩.", "0 에서 DEC 하면 $FF 가 되고 `BPL` 이 안 뛰어요.", "늘린 뒤 40(또는 48)이면 0 으로."],
      tests: [{ set: { 0x200: [8, 39, 5] }, expect: [["mem", 0x201, [0, 5]]] }, { set: { 0x200: [4, 0, 5] }, expect: [["mem", 0x201, [39, 5]]] }, { set: { 0x200: [2, 3, 47] }, expect: [["mem", 0x201, [3, 0]]] }, { set: { 0x200: [1, 3, 0] }, expect: [["mem", 0x201, [3, 47]]] }, { set: { 0x200: [1, 9, 9] }, expect: [["mem", 0x201, [9, 8]]] }]
    }
  });
  add({
    id: "5-6", ch: 5, title: "벽돌 깨기 — 공 튕기기", book: "05-games", disk: "brick",
    say: ["**벽돌 한 줄 깨기**의 공은 속도(dx, dy)를 가지고 있어요. -1 은 `$FF` 로 적습니다. `$FF` 를 더하면 1 을 빼는 것과 같아요."],
    task: {
      lang: "asm", goal: "$0200 x, $0201 dx(1 또는 $FF). x 가 0 이면 dx=1, 39 면 dx=$FF 로 바꾼 다음 x 에 dx 를 더하세요.",
      starter: "        LDA $0200\n        CLC\n        ADC $0201\n        STA $0200\n        RTS",
      solution: "LDA $0200\nBNE K\nLDA #1\nSTA $0201\nK: LDA $0200\nCMP #39\nBNE B\nLDA #$FF\nSTA $0201\nB: LDA $0200\nCLC\nADC $0201\nSTA $0200\nRTS",
      hints: ["벽인지 먼저 보고 dx 를 고쳐요.", "x=0 → dx=1, x=39 → dx=$FF.", "그다음에 더하기."],
      tests: [{ set: { 0x200: [0, 0xff] }, expect: [["mem", 0x200, [1, 1]]] }, { set: { 0x200: [39, 1] }, expect: [["mem", 0x200, [38, 0xff]]] }, { set: { 0x200: [20, 0xff] }, expect: [["mem", 0x200, [19, 0xff]]] }]
    }
  });
  add({
    id: "5-7", ch: 5, title: "9줄 바둑판 그리기", book: "05-games", disk: "goban",
    say: ["글자 화면에는 판 그리는 글자가 있어요: **8 = ＋(빈 점)**, **6 = ●**, **7 = ○**. 판 내용은 81칸 서랍에서 읽습니다."],
    task: {
      lang: "asm", goal: "$0200 부터 9칸(첫 줄: 0 빈 점, 1 흑, 2 백)을 맨 윗줄 0~8칸에 글자 8 · 6 · 7 로 그리세요.",
      starter: "        LDX #0\nL:      LDA $0200,X\n        STA $0400,X\n        INX\n        CPX #9\n        BNE L\n        RTS",
      solution: "LDX #0\nL: LDY $0200,X\nLDA SHAPE,Y\nSTA $0400,X\nINX\nCPX #9\nBNE L\nRTS\nSHAPE: DB 8,6,7",
      hints: ["0·1·2 를 8·6·7 로 바꾸는 표.", "Y 에 판 값을 싣고 `LDA SHAPE,Y`.", "`SHAPE: DB 8,6,7`"],
      tests: [{ set: { 0x200: [0, 1, 2, 0, 0, 1, 1, 2, 0] }, expect: [["code", 0, 0, [8, 6, 7, 8, 8, 6, 6, 7, 8]]] }, { set: { 0x200: [2, 2, 2, 1, 0, 0, 0, 0, 1] }, expect: [["code", 0, 0, [7, 7, 7, 6, 8, 8, 8, 8, 6]]] }]
    }
  });
  add({
    id: "5-8", ch: 5, title: "장기판과 화투 패", book: "05-games", disk: "hwatu",
    say: ["색 그림으로 **장기판**과 **화투 패**를 그려요. 게시판의 두 디스켓을 열어 보세요. 패 그림은 네모들의 **표**로 그립니다."],
    task: {
      lang: "asm", goal: "흰색(15) 네모를 x 10~17, y 4~15 (가로 8, 세로 12)에 칠하고, 그 안 x 12~15, y 6~9 에 빨간(1) 해를 그리세요.",
      starter: "        LDA #1\n        STA MODE\n        LDY #4\nROW:    LDX #10\n        LDA #15\n        JSR PLOT\n        RTS",
      solution: "LDA #1\nSTA MODE\nLDY #4\nR1: LDX #10\nC1: LDA #15\nJSR PLOT\nINX\nCPX #18\nBNE C1\nINY\nCPY #16\nBNE R1\nLDY #6\nR2: LDX #12\nC2: LDA #1\nJSR PLOT\nINX\nCPX #16\nBNE C2\nINY\nCPY #10\nBNE R2\nRTS",
      hints: ["되풀이 안에 되풀이(줄 · 칸).", "흰 네모 다음에 빨간 네모를 덧칠.", "화투 디스켓의 RECT 루틴을 가져다 써도 돼요."],
      tests: [{ expect: [["pixels", 15, 80], ["pixels", 1, 16], ["pix", 10, 4, 15], ["pix", 17, 15, 15], ["pix", 12, 6, 1], ["pix", 15, 9, 1]] }]
    }
  });

  /* ── 6 봇 ── */
  add({
    id: "6-1", ch: 6, title: "홀짝 손님 받기(규약 익히기)", book: "06-bots",
    say: ["이제 **내 프로그램이 놀이를 합니다.** 약속(규약): 상황을 서랍 `$0200`~ 에 넣어 줄 테니, 답을 `$0280` 에 적고 `RTS` 하세요.",
      "먼저 쉬운 것: 상대 주먹의 구슬 수가 `$0200` 에 보이는 연습 판. 답은 0(짝) 또는 1(홀)."],
    task: {
      lang: "asm", goal: "$0280 에 $0200 의 홀짝(홀=1, 짝=0)을 적으세요.", starter: "        LDA #0\n        STA $0280\n        RTS",
      solution: "LDA $0200\nAND #1\nSTA $0280\nRTS",
      hints: ["3-4 에서 한 것과 같아요.", "답을 넣는 곳만 $0280.", "LDA $0200 / AND #1 / STA $0280"],
      tests: [{ set: { 0x200: 3 }, expect: [["mem", 0x280, 1]] }, { set: { 0x200: 8 }, expect: [["mem", 0x280, 0]] }, { set: { 0x200: 1 }, expect: [["mem", 0x280, 1]] }]
    }
  });
  add({
    id: "6-2", ch: 6, title: "블랙잭: 받을까 설까", book: "06-bots",
    say: ["규약: `$0200` 내 합, `$0201` 에이스를 11로 셌으면 1, `$0202` 딜러 보이는 패(2~11), `$0203` 내 장수. 답 `$0280`: **0 서기, 1 받기**.",
      "「늘 서기」는 100판에 16판쯤 잃고, 「17까지 받기」는 6판쯤, **기본 전략**은 3판쯤 잃어요(받기 · 서기만 할 때). 셈 교실의 [블랙잭 셈](nori_school.html#set=blackjack-2) 과 이어집니다.",
      "냥은 걸지 않아요. 기록만 남습니다."],
    task: {
      lang: "bot", bot: "blackjack", need: -0.045, games: 40000,
      goal: "4만 판을 돌렸을 때 한 판 평균 손해가 0.045판 이하가 되게(딜러 흉내보다 잘).",
      starter: "        LDA $0200        ; 내 합\n        CMP #17\n        BCS STAND\n        LDA #1           ; 받기\n        STA $0280\n        RTS\nSTAND:  LDA #0\n        STA $0280\n        RTS",
      solutionDisk: "bj-bot",
      hints: ["딜러가 2~6 을 보이면 딜러가 터지기 쉬워요.", "합 13~16 인데 딜러가 2~6 이면 서기.", "게시판의 「블랙잭 예제 봇」을 읽어 보세요."]
    }
  });
  add({
    id: "6-3", ch: 6, title: "오목: 한 수 두기", book: "06-bots",
    say: ["규약: 판 `$0200`~`$0250`(줄×9+칸, 0 빈 점 · **1 나** · 2 상대), `$0251` 상대의 마지막 수(첫 수면 $FF). 답 `$0280` 에 **빈 점 번호 0~80**.",
      "다섯 이상 먼저 이으면 이겨요. 먼저 「빈 점 아무 데나」로 시작해 점점 똑똑하게."],
    task: {
      lang: "bot", bot: "omok", level: "mid", need: 0.6, games: 200,
      goal: "「중간」 상대(다섯은 놓치지 않고 넷은 막아요)로 200판 가운데 60% 넘게 이기기.",
      starter: "; 앞에서부터 빈 점을 찾아 두는 봇\n        LDX #0\nL:      LDA $0200,X\n        BEQ PUT\n        INX\n        BNE L\nPUT:    STX $0280\n        RTS",
      solutionDisk: "om-bot",
      hints: ["상대는 넷이 되면 막아요. 막을 수 없게 **두 군데**를 노려야 해요.", "빈 점마다 「옆에 내 돌이 몇 개 이어지나」를 세어 가장 큰 곳에 두어 보세요.", "게시판의 「오목 예제 봇」은 빈 점마다 점수를 매깁니다."]
    }
  });

  /* ── 채점 ── */
  const get = id => L.find(x => x.id === id);

  /* 'mon' · 'hex' 줄 읽기 → { segments, error } */
  function parseHex(src, org) {
    const segments = []; let pc = org, seg = null, error = null;
    String(src).split(/\r?\n/).forEach((raw, n) => {
      let s = raw.replace(/;.*/, "").trim(), m;
      if (!s) return;
      if ((m = /^\$?([0-9A-Fa-f]{1,4})\s*:\s*(.*)$/.exec(s))) { pc = parseInt(m[1], 16); seg = null; s = m[2].trim(); }
      if (!s) return;
      for (const t of s.split(/[\s,]+/)) {
        const v = /^\$?([0-9A-Fa-f]{1,2})$/.exec(t);
        if (!v) { if (!error) error = { line: n + 1, msg: "16진수 두 글자씩 써 주세요: " + t }; return; }
        if (!seg) { seg = { addr: pc, bytes: [] }; segments.push(seg); }
        seg.bytes.push(parseInt(v[1], 16)); pc++;
      }
    });
    return { segments, error };
  }
  /* 글 → 기계어 묶음. 돌려줌 { ok, segments, start, errors } */
  function build(src, lang) {
    if (lang === "hex" || lang === "mon") {
      const r = parseHex(src, lang === "hex" ? M.ORG : 0x0200);
      return { ok: !r.error && r.segments.length > 0, segments: r.segments, start: r.segments.length ? r.segments[0].addr : M.ORG, errors: r.error ? [r.error] : r.segments.length ? [] : [{ line: 1, msg: "넣은 것이 없어요" }] };
    }
    const r = M.assemble(src);
    if (r.ok && !r.size) return { ok: false, segments: [], start: M.ORG, errors: [{ line: 1, msg: "넣은 것이 없어요" }] };
    return r;
  }
  const answerKey = s => String(s).toUpperCase().replace(/[\s$%]/g, "").replace(/^0+(?=\d)/, "");

  function check(m, e) {
    const [k, a, b, c] = e, h4 = v => "$" + v.toString(16).toUpperCase().padStart(4, "0");
    if (k === "mem") {
      const want = [].concat(b);
      for (let i = 0; i < want.length; i++) if (m.mem[a + i] !== want[i]) return `서랍 ${h4(a + i)} 에 $${h2(want[i])}(${want[i]}) 가 있어야 하는데 $${h2(m.mem[a + i])}(${m.mem[a + i]}) 예요`;
    } else if (k === "text") {
      const got = m.text(a).slice(b, b + c.length);
      if (got !== c) return `${a}번 줄 ${b}번 칸에 「${c}」 가 있어야 하는데 「${got}」 예요`;
    } else if (k === "code") {
      for (let i = 0; i < c.length; i++) { const v = m.mem[M.TEXT + a * 40 + b + i]; if (v !== c[i]) return `${a}번 줄 ${b + i}번 칸 글자 번호가 ${c[i]} 이어야 하는데 ${v} 예요`; }
    } else if (k === "clicks") {
      if (m.clickCount < a || (b != null && m.clickCount > b)) return `스피커를 ${a}~${b}번 건드려야 하는데 ${m.clickCount}번이에요`;
    } else if (k === "pix") {
      const v = m.mem[M.LORES + b * 40 + a] & 15;
      if (v !== c) return `점 (${a}, ${b}) 의 색이 ${c} 이어야 하는데 ${v} 예요`;
    } else if (k === "pixels") {
      let n = 0; for (let i = 0; i < 1920; i++) if ((m.mem[M.LORES + i] & 15) === a) n++;
      if (n !== b) return `색 ${a} 점이 ${b}개여야 하는데 ${n}개예요`;
    } else if (k === "mode") {
      if (m.mode !== a) return `화면 방식(MODE)이 ${a} 이어야 해요`;
    } else if (k === "cycles") {
      if (m.cpu.cycles < a) return "너무 빨리 끝났어요. 쉬는 시간이 모자라요";
      if (b != null && m.cpu.cycles > b) return "너무 오래 걸려요";
    }
    return null;
  }
  function runTest(built, t, lang) {
    const m = new M.Machine({ seed: 12345, rnd: t.rnd, keys: t.keys });
    Object.keys(t.set || {}).forEach(a => [].concat(t.set[a]).forEach((v, i) => { m.mem[+a + i] = v; }));
    m.load(built.segments);
    if (t.pad != null) m.pad = t.pad;
    if (lang === "mon") return { m, run: { why: "end" } };
    const run = m.call(built.start, t.max || 3000000);
    return { m, run };
  }
  const WHY = { long: "프로그램이 끝나지 않아요(RTS 가 있나요? 갈림이 맞나요?)", brk: "BRK($00)에서 멈췄어요. 끝에 RTS 를 넣었나요?", jam: "명령이 아닌 바이트를 실행했어요" };

  /* 채점: src = 글 (quiz 는 답 배열). onProgress 없이 바로. bot 은 grade 대신 botStart 를 써도 된다 */
  function grade(lesson, src) {
    const t = lesson.task;
    if (t.lang === "quiz") {
      const wrong = t.quiz.map((q, i) => answerKey(src[i] || "") === answerKey(q[1]) ? null : i + 1).filter(v => v != null);
      return { ok: !wrong.length, msg: wrong.length ? wrong.join(", ") + "번을 다시 살펴보세요" : "모두 맞았어요!" };
    }
    const built = build(src, t.lang === "bot" ? "asm" : t.lang);
    if (!built.ok) return { ok: false, msg: built.errors[0].line + "번 줄: " + built.errors[0].msg };
    if (t.lang === "bot") { const job = botJob(lesson, built); job.step(t.games); return job.result(); }
    for (let i = 0; i < t.tests.length; i++) {
      const test = t.tests[i], { m, run } = runTest(built, test, t.lang);
      const tag = t.tests.length > 1 ? `시험 ${i + 1}: ` : "";
      if (run.why !== "end" && !(test.end === "any" && run.why === "long")) return { ok: false, msg: tag + (WHY[run.why] || run.why), machine: m };
      for (const e of test.expect) { const bad = check(m, e); if (bad) return { ok: false, msg: tag + bad, machine: m, test }; }
    }
    return { ok: true, msg: t.tests.length > 1 ? `시험 ${t.tests.length}가지를 모두 통과했어요!` : "통과! 잘했어요" };
  }
  /* 봇 과제: step(n) 으로 나눠 돌리고 result() */
  function botJob(lesson, built) {
    const t = lesson.task;
    const job = t.bot === "blackjack" ? B.blackjack(built) : B.omok(built, { level: t.level });
    const total = t.games;
    return {
      total,
      step(n) { job.play(Math.min(n, total - job.stats.n)); return { done: job.stats.n, total, finished: job.stats.n >= total || !!job.error }; },
      result() {
        const s = job.stats;
        if (job.error) return { ok: false, msg: job.error };
        if (t.bot === "blackjack") {
          const per = s.net / s.n;
          return { ok: per >= t.need, msg: `${s.n.toLocaleString()}판: 이김 ${pct(s.win, s.n)} · 짐 ${pct(s.lose, s.n)} · 비김 ${pct(s.push, s.n)} · 한 판 평균 ${per.toFixed(3)} (통과 ${t.need} 이상)`, stats: s };
        }
        return { ok: s.win / s.n >= t.need, msg: `${s.n}판: 이김 ${s.win} · 짐 ${s.lose} · 비김 ${s.push} — 승률 ${pct(s.win, s.n)} (통과 ${Math.round(t.need * 100)}% 이상)`, stats: s };
      }
    };
  }
  const pct = (a, n) => (100 * a / Math.max(1, n)).toFixed(1) + "%";

  const api = { list: L, chapters: CHAPTERS, get, grade, build, botJob, parseHex, answerKey, WHY };
  root.HKLessons = api;
  if (node) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);

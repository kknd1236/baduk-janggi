/* 컴퓨터 학원 — 게시판에 붙은 예제 디스켓(모두 이 앱에서 지은 프로그램). window.HKDisks (node: module.exports)
 * 화면 글자는 영어 · 숫자 · 기호만 나온다. 설명은 교재 docs/hakwon/ 05 · 06 장.
 */
(function (root) {
  "use strict";
  const D = [];
  const add = (id, group, name, desc, how, src) => D.push({ id, group, name, desc, how, src: src.replace(/^\n/, "") });

  add("hello", "첫걸음", "첫 인사", "화면을 지우고 인사를 찍고 끝나요", "어셈블한 뒤 실행(G)", `
; 첫 인사
START:  JSR CLS          ; 화면 지우기
        LDA #<MSG        ; 글줄 주소의 아래 바이트
        LDX #>MSG        ; 위 바이트
        JSR PRINT
        RTS              ; 모니터로 돌아가기
MSG:    DB "HELLO, HAKWON!",13,"I AM A 8-BIT COMPUTER.",13,0
`);

  add("scale", "첫걸음", "소리 계단", "스피커 주소를 빠르게 건드려 도레미를 만들어요", "소리를 켜고 실행", `
; 소리 계단 — $D010 을 건드릴 때마다 딸깍. 자주 건드리면 높은 소리
        LDX #0
NEXT:   LDA NOTE,X       ; 한 번 건드리고 쉬는 길이
        BEQ DONE
        STA PITCH
        LDA LEN,X        ; 몇 번 흔들까
        STA COUNT
TONE:   LDA SPK          ; 딸깍
        LDY PITCH
WAIT1:  NOP
        NOP
        NOP
        DEY
        BNE WAIT1
        DEC COUNT
        BNE TONE
        LDA #6
        JSR WAITF        ; 음 사이 쉼
        INX
        JMP NEXT
DONE:   RTS
; 도 레 미 파 솔 라 시 도
NOTE:   DB 172,153,137,129,115,102,91,86,0
LEN:    DB 105,118,131,139,157,176,197,209
PITCH:  DB 0
COUNT:  DB 0
`);

  add("colors", "첫걸음", "색 서랍 16칸", "색 번호 0~15 를 막대로 보여 줘요", "실행하면 색 그림 화면", `
; 16색 막대
        LDA #1
        STA MODE         ; 색 그림 화면
        LDY #0           ; 세로
ROW:    LDX #0           ; 가로
COL:    TXA
        LSR A            ; 가로 2점마다 색 하나 (0~19)
        CMP #16
        BCS SKIP
        JSR PLOT         ; X,Y 에 A 색
SKIP:   INX
        CPX #40
        BNE COL
        INY
        CPY #48
        BNE ROW
        RTS
`);

  add("guess", "놀이", "숫자 맞히기", "1~9 가운데 숨긴 숫자를 UP · DOWN 으로 찾아요", "숫자 키를 눌러요. 맞히면 아무 키로 새 판", `
; 숫자 맞히기 (1~9)
NEW:    JSR CLS
        LDA #<TITLE
        LDX #>TITLE
        JSR PRINT
PICK:   LDA RND          ; 난수 0~255
        AND #$0F         ; 0~15 만 남기고
        CMP #9           ; 9 이상이면
        BCS PICK         ; 다시
        CLC
        ADC #'1'         ; 글자 '1'~'9' 로
        STA SECRET
        LDA #0
        STA TRIES
ASK:    JSR GETKEY       ; 키를 기다려 A 에
        CMP #'1'
        BCC ASK          ; 숫자가 아니면 다시
        CMP #'9'+1
        BCS ASK
        JSR PUTC         ; 누른 숫자 보이기
        INC TRIES
        CMP SECRET       ; 견주기
        BEQ WIN
        BCC SMALL        ; 내 숫자가 작다
        LDA #<DOWN
        LDX #>DOWN
        JSR PRINT
        JMP ASK
SMALL:  LDA #<UP
        LDX #>UP
        JSR PRINT
        JMP ASK
WIN:    LDA #<YES
        LDX #>YES
        JSR PRINT
        LDA TRIES
        JSR PUTDEC
        LDA #<TIMES
        LDX #>TIMES
        JSR PRINT
        JSR GETKEY
        JMP NEW
TITLE:  DB "GUESS MY NUMBER  1-9",13,13,0
UP:     DB "  -> UP",13,0
DOWN:   DB "  -> DOWN",13,0
YES:    DB "  -> YES! TRIES: ",0
TIMES:  DB 13,"PRESS ANY KEY",0
SECRET: DB 0
TRIES:  DB 0
`);

  add("oddeven", "놀이", "홀짝", "주먹 속 구슬이 홀인지 짝인지 맞혀요", "1 = 홀, 2 = 짝. 냥은 걸지 않아요", `
; 홀짝 — 1:홀(ODD) 2:짝(EVEN)
        LDA #0
        STA WINS
        STA LOSES
NEW:    JSR CLS
        LDA #<ASK
        LDX #>ASK
        JSR PRINT
PICK:   LDA RND
        AND #$0F
        BEQ PICK         ; 0개는 없다
        CMP #10
        BCS PICK
        STA MARBLE       ; 1~9 개
KEYIN:  JSR GETKEY
        CMP #'1'
        BEQ GOT
        CMP #'2'
        BNE KEYIN
GOT:    AND #1           ; '1'→1(홀)  '2'→0(짝)
        STA MINE
        LDX #0           ; 구슬 보이기
SHOW:   LDA #6           ; 6번 글자 = 검은 돌
        STA $0400+4*40+2,X
        LDA #20
        STA COUNT
CLICK:  LDA SPK
        LDY #120
D1:     DEY
        BNE D1
        DEC COUNT
        BNE CLICK
        LDA #10
        JSR WAITF
        INX
        INX
        TXA
        LSR A
        CMP MARBLE
        BNE SHOW
        LDA #0
        STA CURX
        LDA #6
        STA CURY
        LDA MARBLE
        AND #1           ; 맨 아래 비트 = 홀이면 1
        CMP MINE
        BNE LOST
        INC WINS
        LDA #<RIGHT
        LDX #>RIGHT
        JSR PRINT
        JMP SCORE
LOST:   INC LOSES
        LDA #<WRONG
        LDX #>WRONG
        JSR PRINT
SCORE:  LDA WINS
        JSR PUTDEC
        LDA #<MID
        LDX #>MID
        JSR PRINT
        LDA LOSES
        JSR PUTDEC
        LDA #<MORE
        LDX #>MORE
        JSR PRINT
        JSR GETKEY
        JMP NEW
ASK:    DB "ODD OR EVEN ?",13,"  1 = ODD   2 = EVEN",13,0
RIGHT:  DB "YOU WIN!",13,"WIN ",0
WRONG:  DB "YOU LOSE.",13,"WIN ",0
MID:    DB "  LOSE ",0
MORE:   DB 13,"PRESS ANY KEY",0
MARBLE: DB 0
MINE:   DB 0
COUNT:  DB 0
WINS:   DB 0
LOSES:  DB 0
`);

  add("dice", "놀이", "주사위", "빈칸을 누르면 주사위가 구르다 멈춰요", "빈칸(또는 화면 키보드의 SPACE)", `
; 주사위
        LDA #3
        STA MODE         ; 색 그림 + 아래 글자 4줄
        JSR CLS
        LDA #21
        STA CURY
        LDA #<HELP
        LDX #>HELP
        JSR PRINT
        LDA #0
        JSR CLG
        LDY #3           ; 흰 주사위 바탕
BG1:    LDX #6
BG2:    LDA #15
        JSR PLOT
        INX
        CPX #34
        BNE BG2
        INY
        CPY #35
        BNE BG1
        LDA #1
        STA FACE
        JSR DRAW
WAITK:  JSR GETKEY
        CMP #' '
        BNE WAITK
        LDA #14          ; 열네 번 굴리기
        STA ROLLS
ROLL:   LDA RND
        AND #7
        CMP #6
        BCS ROLL
        CLC
        ADC #1           ; 1~6
        STA FACE
        JSR DRAW
        LDA SPK
        LDA #5
        JSR WAITF
        DEC ROLLS
        BNE ROLL
        JMP WAITK

; FACE 의 눈 그리기
DRAW:   LDX FACE
        DEX
        LDA MASKLO,X
        STA BITS
        LDA MASKHI,X
        STA BITS+1
        LDA #0
        STA SPOT         ; 아홉 자리를 차례로
D1:     LDA #0           ; 바탕(흰색)으로 지울지
        STA ONOFF
        LSR BITS+1       ; 16비트를 오른쪽으로 → 맨 아래 비트가 C 에
        ROR BITS
        BCC D2
        LDA #1
        STA ONOFF
D2:     LDX SPOT
        LDA SPOTX,X
        STA BX
        LDA SPOTY,X
        STA BY
        LDA #15          ; 흰색
        LDY ONOFF
        BEQ D3
        LDA #1           ; 빨간 눈
D3:     JSR BOX
        INC SPOT
        LDA SPOT
        CMP #9
        BNE D1
        RTS

; (BX,BY) 에 6×6 네모, 색 A
BOX:    STA HUE
        LDA BY
        STA PY
        LDA #6
        STA H
B1:     LDA BX
        STA PX
        LDA #6
        STA W
B2:     LDX PX
        LDY PY
        LDA HUE
        JSR PLOT
        INC PX
        DEC W
        BNE B2
        INC PY
        DEC H
        BNE B1
        RTS

HELP:   DB "PRESS SPACE TO ROLL",0
SPOTX:  DB 9,17,25, 9,17,25, 9,17,25
SPOTY:  DB 6,6,6, 16,16,16, 26,26,26
MASKLO: DB $10,$01,$11,$45,$55,$6D
MASKHI: DB 0,1,1,1,1,1
FACE:   DB 1
ROLLS:  DB 0
SPOT:   DB 0
ONOFF:  DB 0
BITS:   DW 0
BX:     DB 0
BY:     DB 0
PX:     DB 0
PY:     DB 0
W:      DB 0
H:      DB 0
HUE:    DB 0
`);

  add("walls", "놀이", "움직이는 점과 벽", "화살표로 점을 움직여요. 벽은 못 지나가요", "화살표 키 · 화면 방향 단추", `
; 움직이는 점과 벽
        LDA #1
        STA MODE
        LDA #0
        JSR CLG
        LDX #0           ; 위 · 아래 벽
TB:     LDA #12
        LDY #0
        JSR PLOT
        LDA #12
        LDY #47
        JSR PLOT
        INX
        CPX #40
        BNE TB
        LDY #0           ; 왼 · 오른 벽
LR:     LDX #0
        LDA #12
        JSR PLOT
        LDX #39
        LDA #12
        JSR PLOT
        INY
        CPY #48
        BNE LR
        LDX #10          ; 가운데 벽 둘
IN:     LDA #12
        LDY #16
        JSR PLOT
        LDA #12
        LDY #32
        JSR PLOT
        INX
        CPX #30
        BNE IN
        LDA #5
        STA X0
        LDA #5
        STA Y0
        JSR SHOW
LOOP:   LDA #4
        JSR WAITF        ; 4/60초마다 한 칸
        LDA X0
        STA NX
        LDA Y0
        STA NY
        LDA PAD          ; 누르고 있는 방향
        LSR A            ; 1:위
        BCC NOT1
        DEC NY
NOT1:   LSR A            ; 2:아래
        BCC NOT2
        INC NY
NOT2:   LSR A            ; 4:왼
        BCC NOT3
        DEC NX
NOT3:   LSR A            ; 8:오른
        BCC NOT4
        INC NX
NOT4:   LDX NX
        LDY NY
        JSR PEEKP        ; 갈 자리 색
        CMP #12
        BEQ LOOP         ; 벽이면 그대로
        LDX X0
        LDY Y0
        LDA #0
        JSR PLOT         ; 있던 자리 지우고
        LDA NX
        STA X0
        LDA NY
        STA Y0
        JSR SHOW         ; 새 자리에 그리기
        JMP LOOP
SHOW:   LDX X0
        LDY Y0
        LDA #3
        JSR PLOT
        RTS
X0:     DB 0
Y0:     DB 0
NX:     DB 0
NY:     DB 0
`);

  add("tail", "놀이", "뱀 꼬리 놀이", "노란 열매를 먹을 때마다 꼬리가 길어져요", "화살표로 방향. 벽이나 제 몸에 부딪히면 끝, 아무 키로 새 판", `
; 뱀 꼬리 놀이
; 몸의 자리는 256칸짜리 둥근 줄(XS,YS)에 적어 둔다. HEAD 는 머리, TAIL 은 꼬리 번호
NEW:    LDA #1
        STA MODE
        LDA #0
        JSR CLG
        JSR FRAME
        LDA #8           ; 처음 방향: 오른쪽
        STA DIR
        LDA #0
        STA HEAD
        STA TAIL
        STA GROW
        LDA #8
        STA XS
        LDA #24
        STA YS
        LDA #2
        STA GROW         ; 두 칸 자라며 시작
        JSR FOOD
LOOP:   LDA #6
        JSR WAITF
        LDA PAD
        BEQ MOVE
        AND #$0F
        BEQ MOVE
        STA DIR
MOVE:   LDX HEAD
        LDA XS,X
        STA NX
        LDA YS,X
        STA NY
        LDA DIR
        LSR A
        BCC M2
        DEC NY
        JMP CHECK
M2:     LSR A
        BCC M3
        INC NY
        JMP CHECK
M3:     LSR A
        BCC M4
        DEC NX
        JMP CHECK
M4:     INC NX
CHECK:  LDX NX
        LDY NY
        JSR PEEKP
        CMP #3           ; 열매?
        BNE NOEAT
        LDA GROW
        CLC
        ADC #2
        STA GROW
        JSR BEEP
        JSR PUTHEAD
        JSR FOOD
        JMP LOOP
NOEAT:  LDA GROW
        BEQ CUT
        DEC GROW         ; 자라는 중이면 꼬리를 안 지움
        JMP HIT
CUT:    LDX TAIL
        LDY YS,X
        LDA XS,X
        TAX
        LDA #0
        JSR PLOT         ; 꼬리 끝 지우기
        INC TAIL         ; 255 다음은 저절로 0
HIT:    LDX NX
        LDY NY
        JSR PEEKP
        CMP #0
        BNE DEAD
        JSR PUTHEAD
        JMP LOOP

PUTHEAD: INC HEAD
        LDX HEAD
        LDA NX
        STA XS,X
        LDA NY
        STA YS,X
        LDX NX
        LDY NY
        LDA #5
        JSR PLOT
        RTS

DEAD:   LDA #60
        STA COUNT
BUZZ:   LDA SPK
        LDY #0
B1:     DEY
        BNE B1
        DEC COUNT
        BNE BUZZ
        LDA KEY          ; 놀이 중 눌린 키는 버리고
        JSR GETKEY
        JMP NEW

FOOD:   LDA RND          ; 빈 자리를 찾아 열매
        AND #$3F
        CMP #40
        BCS FOOD
        TAX
F2:     LDA RND
        AND #$3F
        CMP #48
        BCS F2
        TAY
        JSR PEEKP
        CMP #0
        BNE FOOD
        LDA #3
        JSR PLOT
        RTS

BEEP:   LDA #30
        STA COUNT
P1:     LDA SPK
        LDY #60
P2:     DEY
        BNE P2
        DEC COUNT
        BNE P1
        RTS

FRAME:  LDX #0
F3:     LDA #12
        LDY #0
        JSR PLOT
        LDY #47
        JSR PLOT
        INX
        CPX #40
        BNE F3
        LDY #0
F4:     LDA #12
        LDX #0
        JSR PLOT
        LDX #39
        JSR PLOT
        INY
        CPY #48
        BNE F4
        RTS

DIR:    DB 0
HEAD:   DB 0
TAIL:   DB 0
GROW:   DB 0
NX:     DB 0
NY:     DB 0
COUNT:  DB 0
        ORG $3000
XS:     DS 256
YS:     DS 256
`);

  add("brick", "놀이", "벽돌 한 줄 깨기", "채를 좌우로 움직여 공을 받아 벽돌 열 장을 깨요", "왼 · 오른 화살표. 끝나면 아무 키", `
; 벽돌 한 줄 깨기
NEW:    LDA #1
        STA MODE
        LDA #0
        JSR CLG
        LDX #0           ; 벽돌: y=4,5 에 가로 4점씩 열 장
BR:     TXA
        AND #3
        CMP #3
        BEQ GAP          ; 넷째 점은 틈
        LDA #2
        LDY #4
        JSR PLOT
        LDY #5
        JSR PLOT
GAP:    INX
        CPX #40
        BNE BR
        LDA #10
        STA LEFT
        LDA #16
        STA PADX         ; 채의 왼쪽 끝
        LDA #20
        STA BX
        LDA #30
        STA BY
        LDA #1
        STA DX
        LDA #$FF         ; -1
        STA DY
        JSR DRAWPAD
LOOP:   LDA #3
        JSR WAITF
        LDA PAD
        AND #4           ; 왼쪽
        BEQ NOL
        LDA PADX
        BEQ NOL
        DEC PADX
        DEC PADX
        BPL NOL
        LDA #0
        STA PADX
NOL:    LDA PAD
        AND #8           ; 오른쪽
        BEQ NOR
        LDA PADX
        CMP #32
        BCS NOR
        INC PADX
        INC PADX
NOR:    JSR DRAWPAD
        LDX BX
        LDY BY
        LDA #0
        JSR PLOT         ; 공 지우기
        ; 옆벽
        LDA BX
        BNE W1
        LDA #1
        STA DX
W1:     LDA BX
        CMP #39
        BNE W2
        LDA #$FF
        STA DX
W2:     LDA BY
        BNE W3
        LDA #1
        STA DY
W3:     ; 벽돌에 닿았나
        LDA BY
        CLC
        ADC DY
        TAY
        LDA BX
        CLC
        ADC DX
        TAX
        JSR PEEKP
        CMP #2
        BNE NOBRICK
        JSR BREAK
        JSR FLIPY
        LDA LEFT
        BNE NOBRICK
        JMP WIN          ; 갈림은 멀리 못 가서 JMP
NOBRICK:
        ; 채에 닿았나 (y=45 에서 내려올 때)
        LDA BY
        CMP #45
        BNE MOVE
        LDA BX
        SEC
        SBC PADX         ; 공이 채 왼쪽 끝에서 몇 칸
        CMP #8
        BCS MOVE         ; 0~7 이 아니면 놓침
        LDA #$FF
        STA DY
        JSR CLICK
MOVE:   LDA BX
        CLC
        ADC DX
        STA BX
        LDA BY
        CLC
        ADC DY
        STA BY
        CMP #47
        BCS LOSE
        LDX BX
        LDY BY
        LDA #15
        JSR PLOT
        JMP LOOP

FLIPY:  LDA #0           ; DY = -DY
        SEC
        SBC DY
        STA DY
        RTS

; 닿은 점(X)이 속한 벽돌 한 장 지우기
BREAK:  TXA
        AND #$FC         ; 4의 배수로
        TAX
        LDA #3
        STA COUNT
E1:     LDA #0
        LDY #4
        JSR PLOT
        LDY #5
        JSR PLOT
        INX
        DEC COUNT
        BNE E1
        DEC LEFT
        JSR CLICK
        RTS

CLICK:  LDA #16
        STA COUNT
C1:     LDA SPK
        LDY #90
C2:     DEY
        BNE C2
        DEC COUNT
        BNE C1
        RTS

DRAWPAD: LDX #0
DP1:    TXA
        SEC
        SBC PADX
        CMP #8           ; 채 안쪽이면 하늘색
        BCC DP2
        LDA #0
        BEQ DP3
DP2:    LDA #7
DP3:    LDY #46
        JSR PLOT
        INX
        CPX #40
        BNE DP1
        RTS

WIN:    LDA #5
        BNE OVER
LOSE:   LDA #1
OVER:   JSR CLG
        LDA KEY
        JSR GETKEY
        JMP NEW

PADX:   DB 0
BX:     DB 0
BY:     DB 0
DX:     DB 0
DY:     DB 0
LEFT:   DB 0
COUNT:  DB 0
`);

  add("goban", "놀이판 그림", "9줄 바둑판", "글자 화면에 바둑판과 돌을 그려요", "$0200 부터 81칸(0 빈 점 · 1 흑 · 2 백)", `
; 9줄 바둑판 — 글자 8:+ 6:흑돌 7:백돌
        JSR CLS
        LDX #0           ; 보기 삼아 돌 몇 개
INIT:   LDA #0
        STA $0200,X
        INX
        CPX #81
        BNE INIT
        LDA #1
        STA $0200+2*9+6
        STA $0200+6*9+2
        LDA #2
        STA $0200+2*9+2
        STA $0200+6*9+6
        LDA #<(SCREEN+3*40+11)
        STA $00          ; $00,$01 = 화면에서 그릴 줄의 주소
        LDA #>(SCREEN+3*40+11)
        STA $01
        LDX #0           ; 판의 몇 번째 점
LINE:   LDY #0
CELL:   STX TMP
        LDA $0200,X
        TAX
        LDA SHAPE,X      ; 표에서 글자 고르기
        LDX TMP
        STA ($00),Y
        INX
        INY
        INY              ; 한 칸 띄우기
        CPY #18
        BNE CELL
        LDA $00          ; 다음 줄 (+40) — 16비트 덧셈
        CLC
        ADC #40
        STA $00
        LDA $01
        ADC #0
        STA $01
        CPX #81
        BNE LINE
        RTS
SHAPE:  DB 8,6,7
TMP:    DB 0
`);

  add("janggi", "놀이판 그림", "장기판", "색 그림 화면에 9×10 줄 장기판과 궁성을 그려요", "실행", `
; 장기판: 세로줄 9 · 가로줄 10, 4점 간격
        LDA #1
        STA MODE
        LDA #0
        JSR CLG
        LDY #0           ; 가로줄 10
H1:     LDX #0
H2:     LDA #13
        JSR PLOT
        INX
        CPX #33
        BNE H2
        INY
        INY
        INY
        INY
        CPY #40
        BNE H1
        LDX #0           ; 세로줄 9
V1:     LDY #0
V2:     LDA #13
        JSR PLOT
        INY
        CPY #37
        BNE V2
        INX
        INX
        INX
        INX
        CPX #36
        BNE V1
        LDA #0           ; 궁성의 빗금
        STA I
P1:     LDA I
        CLC
        ADC #12
        TAX              ; x = 12+i
        LDY I            ; y = i
        LDA #13
        JSR PLOT
        LDA I
        CLC
        ADC #28
        TAY              ; y = 28+i
        LDA #13
        JSR PLOT
        LDA #20
        SEC
        SBC I
        TAX              ; x = 20-i
        LDY I
        LDA #13
        JSR PLOT
        LDA I
        CLC
        ADC #28
        TAY
        LDA #13
        JSR PLOT
        INC I
        LDA I
        CMP #9
        BNE P1
        LDX #16          ; 두 왕: 위는 초록, 아래는 빨강
        LDY #4
        LDA #5
        JSR PLOT
        LDY #32
        LDA #1
        JSR PLOT
        RTS
I:      DB 0
`);

  add("hwatu", "놀이판 그림", "화투 8월 광", "표에 적은 네모들을 차례로 칠해 패를 그려요", "실행. 표를 고치면 다른 그림", `
; 화투 8월 광(달과 산) — 표: 왼쪽 x, 위 y, 너비, 높이, 색. 끝은 255
        LDA #1
        STA MODE
        LDA #0
        JSR CLG
        LDX #0
NEXT:   LDA TABLE,X
        CMP #255
        BEQ DONE
        STA LEFT
        LDA TABLE+1,X
        STA TOP
        LDA TABLE+2,X
        STA W
        LDA TABLE+3,X
        STA H
        LDA TABLE+4,X
        STA HUE
        STX SAVE
        JSR RECT
        LDA SAVE
        CLC
        ADC #5
        TAX
        JMP NEXT
DONE:   RTS

RECT:   LDA TOP
        STA PY
R1:     LDA LEFT
        STA PX
        LDA W
        STA N
R2:     LDX PX
        LDY PY
        LDA HUE
        JSR PLOT
        INC PX
        DEC N
        BNE R2
        INC PY
        DEC H
        BNE R1
        RTS

TABLE:  DB 8,3,24,42,1      ; 빨간 테두리
        DB 10,5,20,38,15    ; 하늘
        DB 19,9,6,1,3       ; 달 (위에서 아래로)
        DB 17,10,10,2,3
        DB 16,12,12,6,3
        DB 17,18,10,2,3
        DB 19,20,6,1,3
        DB 18,29,6,2,0      ; 산
        DB 15,31,12,2,0
        DB 12,33,18,3,0
        DB 10,36,20,7,0
        DB 255
LEFT:   DB 0
TOP:    DB 0
W:      DB 0
H:      DB 0
HUE:    DB 0
PX:     DB 0
PY:     DB 0
N:      DB 0
SAVE:   DB 0
`);

  add("bj-bot", "내 봇", "블랙잭 예제 봇(기본 전략)", "받기 · 서기만 하는 기본 전략을 표 없이 견주기로", "「봇 겨루기」에서 돌려요. 입력 $0200~$0203, 답 $0280", `
; 블랙잭 봇 — 기본 전략(받기 · 서기만)
; $0200 내 합 · $0201 A를 11로 셈(1) · $0202 딜러 보이는 패(2~11) · 답 $0280: 0 서기 1 받기
TOTAL = $0200
SOFT  = $0201
UP    = $0202
ANS   = $0280
        LDA SOFT
        BNE ISSOFT
        ; 딱딱한 합
        LDA TOTAL
        CMP #17
        BCS STAND        ; 17 이상 서기
        CMP #12
        BCC HIT          ; 11 이하 받기
        CMP #12
        BNE MID
        LDA UP           ; 12: 딜러 4~6 이면 서기
        CMP #4
        BCC HIT
        CMP #7
        BCC STAND
        BCS HIT
MID:    LDA UP           ; 13~16: 딜러 2~6 이면 서기
        CMP #7
        BCC STAND
        BCS HIT
ISSOFT: LDA TOTAL
        CMP #19
        BCS STAND
        CMP #18
        BCC HIT
        LDA UP           ; 소프트 18: 딜러 9 · 10 · A 면 받기
        CMP #9
        BCS HIT
STAND:  LDA #0
        STA ANS
        RTS
HIT:    LDA #1
        STA ANS
        RTS
`);

  add("om-bot", "내 봇", "오목 예제 봇(이어 놓기와 막기)", "빈 점마다 점수를 매겨 가장 높은 곳에 둬요", "「봇 겨루기」에서 돌려요. 판 $0200~$0250, 답 $0280", `
; 9줄 오목 봇
; 판 $0200 + 줄*9 + 칸 (0 빈 점, 1 나, 2 상대) · 답 $0280 (0~80)
; 빈 점마다: 네 방향으로 내 돌 · 상대 돌이 몇 개 이어지는지 세어 점수를 더한다
BOARD = $0200
ANS   = $0280
R     = $00
C     = $01
WHO   = $02
DIR   = $03
CNT   = $04
SC    = $05
BEST  = $06
RR    = $07
CC    = $08
DR    = $09
DC    = $0A
SGN   = $0B
IDX   = $0C
        LDA #0
        STA BEST
        STA IDX
        STA R
ROW:    LDA #0
        STA C
CELL:   LDX IDX
        LDA BOARD,X
        BNE SKIP         ; 빈 점만
        JSR SCORE
        LDA SC
        CMP BEST
        BCC SKIP
        BEQ SKIP
        STA BEST
        LDA IDX
        STA ANS
SKIP:   INC IDX
        INC C
        LDA C
        CMP #9
        BNE CELL
        INC R
        LDA R
        CMP #9
        BNE ROW
        RTS

; 지금 점(R,C)의 점수
SCORE:  LDA RND          ; 비슷하면 아무 데나: 0~1
        AND #1
        CLC
        ADC #1
        STA SC
        LDA R            ; 가운데에 가까울수록 조금 더
        CMP #2
        BCC S0
        CMP #7
        BCS S0
        LDA C
        CMP #2
        BCC S0
        CMP #7
        BCS S0
        INC SC
        INC SC
S0:     LDA #0
        STA DIR
S1:     LDA #1           ; 내 돌
        STA WHO
        JSR LINE
        LDX CNT
        LDA SC
        CLC
        ADC MINE,X
        BCC S2
        LDA #255         ; 넘치면 255 에서 멈춤
S2:     STA SC
        LDA #2           ; 상대 돌
        STA WHO
        JSR LINE
        LDX CNT
        LDA SC
        CLC
        ADC THEIR,X
        BCC S3
        LDA #255
S3:     STA SC
        INC DIR
        LDA DIR
        CMP #4
        BNE S1
        RTS

; DIR 방향의 앞뒤로 WHO 의 돌이 몇 개 이어지나 → CNT (최대 4)
LINE:   LDA #0
        STA CNT
        LDX DIR
        LDA DRS,X
        STA DR
        LDA DCS,X
        STA DC
        LDA #2
        STA SGN
L1:     LDA R
        STA RR
        LDA C
        STA CC
L2:     LDA RR
        CLC
        ADC DR
        STA RR
        CMP #9           ; -1($FF) 도 9 이상으로 걸림
        BCS L4
        LDA CC
        CLC
        ADC DC
        STA CC
        CMP #9
        BCS L4
        LDX RR
        LDA NINE,X
        CLC
        ADC CC
        TAX
        LDA BOARD,X
        CMP WHO
        BNE L4
        LDA CNT
        CMP #4
        BCS L4
        INC CNT
        JMP L2
L4:     LDA #0           ; 반대쪽으로
        SEC
        SBC DR
        STA DR
        LDA #0
        SEC
        SBC DC
        STA DC
        DEC SGN
        BNE L1
        RTS

DRS:    DB 0,1,1,1
DCS:    DB 1,0,1,$FF
NINE:   DB 0,9,18,27,36,45,54,63,72
; 이어진 개수 0,1,2,3,4 의 점수 (더하다 넘치면 255 에서 멈춤)
MINE:   DB 0,3,8,22,110
THEIR:  DB 0,2,6,18,55
`);

  const api = { list: D, get: id => D.find(d => d.id === id) };
  root.HKDisks = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);

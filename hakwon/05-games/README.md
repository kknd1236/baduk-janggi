# 05 만들어 보기

게시판에 붙은 예제 디스켓을 뜯어봐요. 아래 코드 토막은 **디스켓의 진짜 코드**예요. 주석만 쉽게 다시 달았어요.

## 이렇게 해 봐요

1. 디스켓 링크를 눌러 편집기에 열어요.
2. 「어셈블하고 실행」으로 한 번 놀아 봐요.
3. 교재를 따라 한 줄씩 읽어요.
4. 「고쳐 보기」를 해 봐요. 망가지면 링크를 다시 누르면 처음 코드가 돌아와요.

고친 것이 마음에 들면 「디스켓에 저장」을 눌러요. 「고쳐 보기」 답에 나오는 `; 바꾸기 전`, `; 바꾼 뒤` 는 「디스켓의 이 줄들을 저 줄들로 바꾼다」는 뜻이에요.

## 1. 숫자 맞히기

[숫자 맞히기 디스켓 열기](../../hall/hakwon_lab.html#disk=guess) · [5-1 숫자 맞히기의 심장 해 보기](../../hall/hakwon_lab.html#lesson=5-1)

컴퓨터가 1 ~ 9 가운데 하나를 숨겨요. 내가 숫자를 누르면 `UP` 이나 `DOWN` 으로 알려 줘요.

### 화면 준비

```asm
; 토막 guess
NEW:    JSR CLS          ; 화면을 지운다
        LDA #<TITLE      ; 제목 글줄 주소의 아래 바이트
        LDX #>TITLE      ; 위 바이트
        JSR PRINT        ; 0 이 나올 때까지 찍는다
```

`PRINT` 는 기본 루틴이에요. A 와 X 에 글줄의 주소를 담아 부르면 돼요.

### 숨길 수 뽑기

```asm
; 토막 guess
PICK:   LDA RND          ; 난수 0~255
        AND #$0F         ; 아래 비트 넷만 남겨 0~15
        CMP #9           ; 9 이상이면
        BCS PICK         ; 버리고 다시
        CLC              ; 더하기 준비
        ADC #'1'         ; 0~8 을 글자 '1'~'9' 로
        STA SECRET       ; 숨긴다
        LDA #0
        STA TRIES        ; 몇 번 눌렀나: 0 부터
```

수를 **글자 번호**로 숨기는 것이 꾀예요. 키도 글자 번호로 들어오니 바로 견줄 수 있어요.

### 키 받기

```asm
; 토막 guess
ASK:    JSR GETKEY       ; 키를 기다려 A 에
        CMP #'1'         ; '1' 보다 작으면
        BCC ASK          ; 숫자가 아니니 다시
        CMP #'9'+1       ; '9' 보다 크면
        BCS ASK          ; 다시
        JSR PUTC         ; 누른 숫자를 보여 준다
        INC TRIES        ; 횟수 1 늘리기
```

`INC` 는 서랍의 수를 바로 1 늘려요. A 손은 그대로라서 누른 글자가 남아 있어요.

### 견주기

```asm
; 토막 guess
        CMP SECRET       ; 내 글자와 숨긴 글자
        BEQ WIN          ; 같으면 맞힘
        BCC SMALL        ; 내가 작으면 UP 으로
        LDA #<DOWN       ; 남은 것은 「크다」뿐
        LDX #>DOWN
        JSR PRINT
        JMP ASK          ; 또 묻기
SMALL:  LDA #<UP
        LDX #>UP
        JSR PRINT
        JMP ASK
```

`BEQ` 를 **먼저** 보는 것이 중요해요. `BCS` 는 「크거나 같다」라서 순서를 바꾸면 틀려요.

### 맞혔을 때

```asm
; 토막 guess
WIN:    LDA #<YES
        LDX #>YES
        JSR PRINT        ; "YES! TRIES: "
        LDA TRIES
        JSR PUTDEC       ; 몇 번 만에
        LDA #<TIMES
        LDX #>TIMES
        JSR PRINT        ; "PRESS ANY KEY"
        JSR GETKEY
        JMP NEW          ; 새 판
```

글줄과 서랍은 프로그램 뒤에 있어요. `SECRET: DB 0` 은 「여기 서랍 하나를 SECRET 이라 부르자」예요.

### 고쳐 보기

**과제 A.** 숫자를 1 ~ 5 에서만 숨기게 해 보세요.

<details><summary>답</summary>

`AND #7` 로 0 ~ 7 을 만들고 5 이상을 버려요.

```asm
; 고침 guess
; 바꾸기 전
        AND #$0F
        CMP #9
; 바꾼 뒤
        AND #7
        CMP #5
; 난수 2
; 키 123
; 결과 계속
; 결과 화면 4,0 「3  -> YES! TRIES: 3」
```

</details>

**과제 B.** 다섯 번 안에 못 맞히면 `GAME OVER` 가 나오게 해 보세요.

<details><summary>답</summary>

키를 묻기 전에 횟수를 봐요. 새 토막 `OVER` 는 글줄들 앞에 끼워 넣어요.

```asm
; 고침 guess
; 바꾸기 전
ASK:    JSR GETKEY
; 바꾼 뒤
ASK:    LDA TRIES
        CMP #5
        BEQ OVER
        JSR GETKEY
; 바꾸기 전
TITLE:  DB "GUESS MY NUMBER  1-9",13,13,0
; 바꾼 뒤
OVER:   LDA #<LOST
        LDX #>LOST
        JSR PRINT
        JSR GETKEY
        JMP NEW
LOST:   DB "GAME OVER",13,0
TITLE:  DB "GUESS MY NUMBER  1-9",13,13,0
; 난수 8
; 키 11111
; 결과 계속
; 결과 화면 7,0 「GAME OVER」
```

</details>

## 2. 홀짝

[홀짝 디스켓 열기](../../hall/hakwon_lab.html#disk=oddeven) · [5-2 홀짝의 승부 판정 해 보기](../../hall/hakwon_lab.html#lesson=5-2)

주먹 속 구슬이 홀인지 짝인지 맞혀요. 1 = 홀, 2 = 짝. 냥은 걸지 않아요.

### 구슬 쥐기

```asm
; 토막 oddeven
PICK:   LDA RND          ; 난수
        AND #$0F         ; 0~15
        BEQ PICK         ; 0개는 없으니 다시
        CMP #10          ; 10 이상도
        BCS PICK         ; 다시
        STA MARBLE       ; 1~9개
```

### 내 선택

```asm
; 토막 oddeven
KEYIN:  JSR GETKEY       ; 키 기다리기
        CMP #'1'
        BEQ GOT          ; 1 이면 통과
        CMP #'2'
        BNE KEYIN        ; 2 도 아니면 다시
GOT:    AND #1           ; '1'($31)은 1, '2'($32)는 0
        STA MINE         ; 1=홀, 0=짝
```

글자 번호의 맨 아래 비트를 그대로 「홀짝 표시」로 썼어요.

### 구슬 하나씩 보여 주기

```asm
; 토막 oddeven
        LDX #0           ; 화면에서 몇 칸째
SHOW:   LDA #6           ; 6번 글자 = 검은 돌
        STA $0400+4*40+2,X   ; 4번 줄 2번 칸부터
        LDA #20
        STA COUNT        ; 딸깍 20번
CLICK:  LDA SPK
        LDY #120
D1:     DEY              ; 잠깐 쉬기
        BNE D1
        DEC COUNT
        BNE CLICK
        LDA #10
        JSR WAITF        ; 10프레임 쉬기
        INX
        INX              ; 한 칸 띄워 다음 자리
        TXA
        LSR A            ; X 나누기 2 = 놓은 개수
        CMP MARBLE
        BNE SHOW         ; 다 놓을 때까지
```

`LSR A` 는 비트를 오른쪽으로 한 칸 밀어요. 2로 나누기와 같아요.

### 판정과 점수

```asm
; 토막 oddeven
        LDA #0
        STA CURX         ; 커서를 0번 칸
        LDA #6
        STA CURY         ; 6번 줄로
        LDA MARBLE
        AND #1           ; 홀이면 1
        CMP MINE         ; 내 선택과 같은가
        BNE LOST
        INC WINS         ; 이긴 판 +1
        LDA #<RIGHT
        LDX #>RIGHT
        JSR PRINT
        JMP SCORE
LOST:   INC LOSES        ; 진 판 +1
        LDA #<WRONG
        LDX #>WRONG
        JSR PRINT
```

`CURX`, `CURY` 는 `PUTC` 와 `PRINT` 가 글을 찍는 자리예요. 바꾸면 찍는 곳이 바뀌어요.

### 고쳐 보기

**과제 A.** 구슬을 흰 돌(7번 글자)로 바꿔 보세요.

<details><summary>답</summary>

```asm
; 고침 oddeven
; 바꾸기 전
SHOW:   LDA #6
; 바꾼 뒤
SHOW:   LDA #7
; 난수 3
; 키 1
; 결과 계속
; 결과 글자번호 4,2: 7 32 7 32 7 32
; 결과 화면 6,0 「YOU WIN!」
```

</details>

**과제 B.** 구슬이 1 ~ 5개만 나오게 해 보세요.

<details><summary>답</summary>

```asm
; 고침 oddeven
; 바꾸기 전
        CMP #10
        BCS PICK
; 바꾼 뒤
        CMP #6
        BCS PICK
; 난수 9 4
; 키 2
; 결과 계속
; 결과 화면 6,0 「YOU WIN!」
```

9 는 버려지고 4 가 남아서, 「짝」이라고 한 내가 이겨요.

</details>

## 3. 주사위

[주사위 디스켓 열기](../../hall/hakwon_lab.html#disk=dice) · [5-3 주사위 눈 고르기 해 보기](../../hall/hakwon_lab.html#lesson=5-3)

빈칸을 누르면 주사위가 구르다 멈춰요.

### 화면과 바탕

```asm
; 토막 dice
        LDA #3
        STA MODE         ; 3 = 색 그림 + 아래 글자 4줄
        JSR CLS
        LDA #21
        STA CURY         ; 아래 글자 칸의 줄
        LDA #<HELP
        LDX #>HELP
        JSR PRINT
        LDA #0
        JSR CLG          ; 그림을 검정으로
        LDY #3           ; 흰 네모: 세로 3~34
BG1:    LDX #6           ; 가로 6~33
BG2:    LDA #15
        JSR PLOT
        INX
        CPX #34
        BNE BG2
        INY
        CPY #35
        BNE BG1
```

되풀이 안에 되풀이가 있어요. 바깥은 줄(Y), 안은 칸(X)이에요.

### 굴리기

```asm
; 토막 dice
WAITK:  JSR GETKEY
        CMP #' '         ; 빈칸만 받는다
        BNE WAITK
        LDA #14          ; 열네 번 굴리기
        STA ROLLS
ROLL:   LDA RND
        AND #7
        CMP #6
        BCS ROLL         ; 4장의 공평한 주사위
        CLC
        ADC #1           ; 1~6
        STA FACE
        JSR DRAW         ; 눈 그리기
        LDA SPK          ; 딸깍
        LDA #5
        JSR WAITF
        DEC ROLLS
        BNE ROLL
        JMP WAITK        ; 다시 기다리기
```

### 눈 그림은 비트 표

주사위 눈 자리는 3 × 3 = 아홉 곳이에요. 자리마다 비트 하나를 줘요. 켜진 비트에만 눈을 그려요.

![아홉 자리에 붙은 비트 번호 0부터 8](img/05-01.svg)

아홉 비트는 바이트 하나에 안 들어가요. 그래서 아래 8비트는 `MASKLO`, 남은 1비트는 `MASKHI` 에 적었어요.

```asm
; 토막 dice
DRAW:   LDX FACE         ; 눈 1~6
        DEX              ; 표 번호 0~5
        LDA MASKLO,X
        STA BITS         ; 아래 바이트
        LDA MASKHI,X
        STA BITS+1       ; 위 바이트
        LDA #0
        STA SPOT         ; 0번 자리부터
D1:     LDA #0
        STA ONOFF        ; 일단 「꺼짐」
        LSR BITS+1       ; 위 바이트를 오른쪽으로 밀고
        ROR BITS         ; 넘친 비트를 받아 아래도 민다
        BCC D2           ; 빠져나온 비트가 0 이면 그대로
        LDA #1
        STA ONOFF        ; 1 이면 「켜짐」
```

`LSR` 로 밀려난 비트는 C 깃발에 들어가고, `ROR` 은 그 C 를 왼쪽 끝으로 받아요. 이렇게 두 바이트를 한 줄처럼 밀어요.

```asm
; 토막 dice
D2:     LDX SPOT
        LDA SPOTX,X      ; 이 자리의 가로
        STA BX
        LDA SPOTY,X      ; 이 자리의 세로
        STA BY
        LDA #15          ; 흰색(=지우기)
        LDY ONOFF
        BEQ D3
        LDA #1           ; 켜짐이면 빨강
D3:     JSR BOX          ; 6×6 네모
        INC SPOT
        LDA SPOT
        CMP #9           ; 아홉 자리 다 했나
        BNE D1
        RTS
```

### 고쳐 보기

**과제 A.** 빨간 눈을 파란 눈(8)으로 바꿔 보세요.

<details><summary>답</summary>

```asm
; 고침 dice
; 바꾸기 전
        BEQ D3
        LDA #1
D3:     JSR BOX
; 바꾼 뒤
        BEQ D3
        LDA #8
D3:     JSR BOX
; 결과 계속
; 결과 점 17,16 색 8
; 결과 색 8: 36점
```

</details>

**과제 B.** 주사위가 서른 번 구르게 해 보세요.

<details><summary>답</summary>

```asm
; 고침 dice
; 바꾸기 전
        LDA #14
        STA ROLLS
; 바꾼 뒤
        LDA #30
        STA ROLLS
; 키 ␣
; 시간 4000000
; 결과 계속
; 결과 딸깍 30
```

(`␣` 는 빈칸 키라는 뜻이에요.)

</details>

## 4. 움직이는 점과 벽

[움직이는 점과 벽 디스켓 열기](../../hall/hakwon_lab.html#disk=walls) · [5-4 움직이는 점과 벽 해 보기](../../hall/hakwon_lab.html#lesson=5-4)

화살표로 점을 움직여요. 갈색(12번) 벽은 못 지나가요.

![색 그림 화면의 좌표와 벽, 점이 갈 수 있는 네 방향](img/05-02.svg)

### 벽 그리기

```asm
; 토막 walls
        LDX #0           ; 위 · 아래 벽
TB:     LDA #12          ; 벽 색
        LDY #0           ; 맨 윗줄
        JSR PLOT
        LDA #12          ; 색을 다시 쥐고
        LDY #47          ; 맨 아랫줄
        JSR PLOT
        INX
        CPX #40
        BNE TB
```

양옆 벽과 가운데 벽 둘도 같은 방법이에요.

### 갈 자리 정하기

`PAD`(`$D001`)는 **지금 누르고 있는** 방향이에요. 1 위, 2 아래, 4 왼, 8 오른. 비트 하나가 방향 하나예요.

```asm
; 토막 walls
LOOP:   LDA #4
        JSR WAITF        ; 4/60초마다 한 번
        LDA X0
        STA NX           ; 새 자리 후보 = 지금 자리
        LDA Y0
        STA NY
        LDA PAD          ; 누른 방향
        LSR A            ; 비트 0(위)이 C 로
        BCC NOT1
        DEC NY
NOT1:   LSR A            ; 비트 1(아래)
        BCC NOT2
        INC NY
NOT2:   LSR A            ; 비트 2(왼)
        BCC NOT3
        DEC NX
NOT3:   LSR A            ; 비트 3(오른)
        BCC NOT4
        INC NX
```

`LSR A` 를 할 때마다 다음 방향 비트가 C 로 나와요. 두 개를 같이 누르면 대각선으로 가요.

### 벽인지 보고 옮기기

```asm
; 토막 walls
NOT4:   LDX NX
        LDY NY
        JSR PEEKP        ; 갈 자리의 색을 A 에
        CMP #12          ; 벽 색인가
        BEQ LOOP         ; 벽이면 안 움직임
        LDX X0
        LDY Y0
        LDA #0
        JSR PLOT         ; 있던 점 지우기
        LDA NX
        STA X0
        LDA NY
        STA Y0
        JSR SHOW         ; 새 자리에 그리기
        JMP LOOP
```

**먼저 보고, 괜찮으면 옮긴다.** 놀이에서 가장 많이 쓰는 꼴이에요. 화면이 곧 「지도」라서 따로 벽 목록이 필요 없어요.

### 고쳐 보기

**과제 A.** 점을 두 배 빠르게 해 보세요.

<details><summary>답</summary>

```asm
; 고침 walls
; 바꾸기 전
LOOP:   LDA #4
        JSR WAITF
; 바꾼 뒤
LOOP:   LDA #2
        JSR WAITF
; 패드 8
; 결과 계속
; 결과 점 38,5 색 3
```

</details>

**과제 B.** 가운데에 세로 벽을 하나 더 세워 보세요. 가로 20, 세로 20 ~ 27.

<details><summary>답</summary>

점을 처음 놓기 바로 앞에 넣어요.

```asm
; 고침 walls
; 바꾸기 전
        LDA #5
        STA X0
; 바꾼 뒤
        LDY #20
VW:     LDX #20
        LDA #12
        JSR PLOT
        INY
        CPY #28
        BNE VW
        LDA #5
        STA X0
; 결과 계속
; 결과 점 20,24 색 12
```

</details>

## 5. 뱀 꼬리 놀이

[뱀 꼬리 놀이 디스켓 열기](../../hall/hakwon_lab.html#disk=tail) · [5-5 뱀 꼬리 해 보기](../../hall/hakwon_lab.html#lesson=5-5)

노란 열매를 먹으면 꼬리가 길어져요. 벽이나 내 몸에 부딪히면 끝이에요.

### 꾀: 둥근 줄

뱀 몸의 자리를 모두 적어 둬야 꼬리를 지울 수 있어요. `XS`(가로)와 `YS`(세로) 두 표에 256칸씩 적어요.

![머리는 앞으로 적어 가고 꼬리는 뒤따라 지워요. 255 다음은 다시 0](img/05-03.svg)

- `HEAD` 번호 칸 = 머리 자리
- `TAIL` 번호 칸 = 꼬리 끝 자리
- 번호는 바이트라서 255 다음은 **저절로 0** 이에요. 그래서 줄이 둥글게 이어져요.

### 새 머리 자리

```asm
; 토막 tail
MOVE:   LDX HEAD         ; 머리 번호
        LDA XS,X
        STA NX           ; 새 머리 = 지금 머리
        LDA YS,X
        STA NY
        LDA DIR          ; 가는 방향
        LSR A
        BCC M2
        DEC NY           ; 위
        JMP CHECK
M2:     LSR A
        BCC M3
        INC NY           ; 아래
        JMP CHECK
M3:     LSR A
        BCC M4
        DEC NX           ; 왼
        JMP CHECK
M4:     INC NX           ; 남은 것은 오른
```

점 놀이와 달리 `JMP CHECK` 로 **한 방향만** 골라요. 뱀은 대각선으로 안 가요.

### 열매인가, 꼬리를 지울까

```asm
; 토막 tail
CHECK:  LDX NX
        LDY NY
        JSR PEEKP        ; 새 머리 자리의 색
        CMP #3           ; 노랑 = 열매
        BNE NOEAT
        LDA GROW
        CLC
        ADC #2           ; 두 번 더 자라기
        STA GROW
        JSR BEEP
        JSR PUTHEAD
        JSR FOOD         ; 새 열매
        JMP LOOP
NOEAT:  LDA GROW
        BEQ CUT          ; 자랄 몫이 없으면 꼬리 자르기
        DEC GROW         ; 있으면 꼬리를 그대로 둔다
        JMP HIT
CUT:    LDX TAIL
        LDY YS,X         ; 꼬리 끝의 세로
        LDA XS,X
        TAX              ; 가로를 X 로
        LDA #0
        JSR PLOT         ; 검게 지우기
        INC TAIL
```

**꼬리를 안 지우는 것이 곧 자라는 것**이에요.

### 부딪힘과 머리 놓기

```asm
; 토막 tail
HIT:    LDX NX
        LDY NY
        JSR PEEKP
        CMP #0           ; 빈 자리(검정)인가
        BNE DEAD         ; 아니면 벽 아니면 내 몸
        JSR PUTHEAD
        JMP LOOP

PUTHEAD: INC HEAD        ; 다음 번호 칸
        LDX HEAD
        LDA NX
        STA XS,X         ; 새 머리 자리 적기
        LDA NY
        STA YS,X
        LDX NX
        LDY NY
        LDA #5           ; 초록
        JSR PLOT
        RTS
```

### 고쳐 보기

**과제 A.** 열매 하나에 네 칸씩 자라게 해 보세요.

<details><summary>답</summary>

```asm
; 고침 tail
; 바꾸기 전
        LDA GROW
        CLC
        ADC #2
; 바꾼 뒤
        LDA GROW
        CLC
        ADC #4
; 결과 계속
```

</details>

**과제 B.** 끝난 뒤 `JSR GETKEY` 바로 앞에 `LDA KEY` 한 줄이 있어요. 값을 쓰지도 않는데 왜 읽을까요? 이 줄을 지우면 무슨 일이 생길지 해 보세요.

<details><summary>답</summary>

`KEY` 서랍은 읽으면 비워져요. 놀이 중에 눌러 둔 키가 남아 있으면 `GETKEY` 가 그 키를 바로 받아 가서, 끝나자마자 새 판이 시작돼 버려요. 그래서 기다리기 전에 한 번 읽어 **비워 둡니다**.

새 판은 글자 키나 빈칸으로 시작해요. 화살표는 `PAD` 로만 들어와서 `GETKEY` 가 모르기 때문이에요.

</details>

## 6. 벽돌 한 줄 깨기

[벽돌 한 줄 깨기 디스켓 열기](../../hall/hakwon_lab.html#disk=brick) · [5-6 공 튕기기 해 보기](../../hall/hakwon_lab.html#lesson=5-6)

채를 좌우로 움직여 공을 받아요. 벽돌 열 장을 다 깨면 화면이 초록이 돼요.

### 공의 속도

공은 자리(`BX`, `BY`)와 속도(`DX`, `DY`)를 가져요. 속도는 1 또는 -1 이에요.

![dx 와 dy 를 더하며 날아가다 벽에서 부호를 바꿔요](img/05-04.svg)

-1 은 `$FF` 로 적어요. 어떤 수에 `$FF` 를 더하면 넘쳐서 **1 을 뺀 것**과 같아지거든요.

```asm
; 토막 brick
        ; 옆벽
        LDA BX
        BNE W1           ; 0 이 아니면 통과
        LDA #1
        STA DX           ; 왼쪽 끝: 오른쪽으로
W1:     LDA BX
        CMP #39
        BNE W2
        LDA #$FF
        STA DX           ; 오른쪽 끝: 왼쪽으로
W2:     LDA BY
        BNE W3
        LDA #1
        STA DY           ; 천장: 아래로
```

### 벽돌에 닿았나

```asm
; 토막 brick
        LDA BY
        CLC
        ADC DY
        TAY              ; 다음 세로
        LDA BX
        CLC
        ADC DX
        TAX              ; 다음 가로
        JSR PEEKP
        CMP #2           ; 주황 = 벽돌
        BNE NOBRICK
        JSR BREAK        ; 한 장 지우기
        JSR FLIPY        ; 위아래 방향 뒤집기
        LDA LEFT         ; 남은 장수
        BNE NOBRICK
        JMP WIN          ; 갈림은 멀리 못 가서 JMP
```

방향 뒤집기는 「0 에서 빼기」예요.

```asm
; 토막 brick
FLIPY:  LDA #0           ; DY = -DY
        SEC
        SBC DY           ; 1 은 $FF 로, $FF 는 1 로
        STA DY
        RTS
```

### 벽돌 한 장 지우기

벽돌은 점 셋에 틈 하나예요. 넷이 한 묶음이라서 `AND #$FC` 로 **4의 배수**를 만들면 그 벽돌의 왼쪽 끝이 나와요.

```asm
; 토막 brick
BREAK:  TXA
        AND #$FC         ; 아래 비트 둘을 꺼서 4의 배수
        TAX
        LDA #3
        STA COUNT        ; 점 셋
E1:     LDA #0
        LDY #4
        JSR PLOT
        LDY #5
        JSR PLOT
        INX
        DEC COUNT
        BNE E1
        DEC LEFT         ; 남은 벽돌 -1
        JSR CLICK
        RTS
```

### 채로 받기

```asm
; 토막 brick
        LDA BY
        CMP #45          ; 채 바로 윗줄인가
        BNE MOVE
        LDA BX
        SEC
        SBC PADX         ; 채 왼쪽 끝에서 몇 칸
        CMP #8           ; 0~7 이면 채 위
        BCS MOVE         ; 아니면 놓침
        LDA #$FF
        STA DY           ; 위로 튕기기
```

공이 채보다 왼쪽이면 빼기 결과가 `$FF` 쪽의 큰 수가 돼요. 그래서 `CMP #8` **한 번**으로 양쪽을 다 걸러요.

### 고쳐 보기

**과제 A.** 채를 8칸에서 12칸으로 넓혀 보세요. 세 곳을 고쳐야 해요.

<details><summary>답</summary>

오른쪽 한계(40 − 12 = 28), 받는 폭, 그리는 폭이에요.

```asm
; 고침 brick
; 바꾸기 전
        CMP #32
; 바꾼 뒤
        CMP #28
; 바꾸기 전
        SBC PADX
        CMP #8
        BCS MOVE
; 바꾼 뒤
        SBC PADX
        CMP #12
        BCS MOVE
; 바꾸기 전
        CMP #8
        BCC DP2
; 바꾼 뒤
        CMP #12
        BCC DP2
; 시간 100000
; 결과 계속
; 결과 점 27,46 색 7
; 결과 점 28,46 색 0
```

</details>

**과제 B.** 공을 더 빠르게 해 보세요.

<details><summary>답</summary>

```asm
; 고침 brick
; 바꾸기 전
LOOP:   LDA #3
        JSR WAITF
; 바꾼 뒤
LOOP:   LDA #2
        JSR WAITF
; 결과 계속
```

채도 같이 빨라져요. 한 바퀴에 공도 채도 한 번씩 움직이니까요.

</details>

## 7. 9줄 바둑판

[9줄 바둑판 디스켓 열기](../../hall/hakwon_lab.html#disk=goban) · [5-7 바둑판 그리기 해 보기](../../hall/hakwon_lab.html#lesson=5-7)

판의 내용은 81칸 서랍(`$0200` 부터)에 있어요. 0 빈 점, 1 흑, 2 백. 화면에는 8번(＋), 6번(●), 7번(○) 글자로 그려요.

```asm
; 토막 goban
        LDA #<(SCREEN+3*40+11)
        STA $00          ; $00,$01 = 그릴 줄의 화면 주소
        LDA #>(SCREEN+3*40+11)
        STA $01
        LDX #0           ; 판의 몇 번째 점(0~80)
LINE:   LDY #0           ; 줄 안에서 화면 몇 칸째
CELL:   STX TMP          ; 판 번호를 잠깐 맡기고
        LDA $0200,X      ; 판 값 0·1·2
        TAX
        LDA SHAPE,X      ; 표: 8·6·7
        LDX TMP          ; 판 번호 되찾기
        STA ($00),Y      ; 화면에
        INX
        INY
        INY              ; 한 칸 띄우기
        CPY #18          ; 9점 × 2칸
        BNE CELL
```

```asm
; 토막 goban
        LDA $00          ; 다음 줄 (+40) — 16비트 덧셈
        CLC
        ADC #40
        STA $00
        LDA $01
        ADC #0           ; 받아올림만 더하기
        STA $01
        CPX #81
        BNE LINE
        RTS
SHAPE:  DB 8,6,7
```

[04 장](../04-more/README.md)의 두 칸짜리 수, 표, `($00),Y` 가 다 나왔어요.

### 고쳐 보기

**과제.** 판 한가운데에 흑돌을 하나 더 놓아 보세요.

<details><summary>답</summary>

가운데는 4번 줄 4번 칸이라 4 × 9 + 4 = 40번 점이에요.

```asm
; 고침 goban
; 바꾸기 전
        LDA #1
        STA $0200+2*9+6
; 바꾼 뒤
        LDA #1
        STA $0200+4*9+4
        STA $0200+2*9+6
; 결과 글자번호 7,19: 6
```

</details>

## 8. 장기판

[장기판 디스켓 열기](../../hall/hakwon_lab.html#disk=janggi) · [5-8 장기판과 화투 패 해 보기](../../hall/hakwon_lab.html#lesson=5-8)

색 그림에 세로줄 9개, 가로줄 10개를 4점 간격으로 그어요.

```asm
; 토막 janggi
        LDY #0           ; 가로줄 10
H1:     LDX #0
H2:     LDA #13          ; 나무색
        JSR PLOT
        INX
        CPX #33          ; 0~32
        BNE H2
        INY
        INY
        INY
        INY              ; 4점 아래 줄
        CPY #40          ; 0,4,...,36 까지
        BNE H1
```

궁성의 빗금은 `i` 를 0 ~ 8 로 늘리면서 **가로와 세로를 같이** 바꾸면 돼요.

```asm
; 토막 janggi
P1:     LDA I
        CLC
        ADC #12
        TAX              ; x = 12+i
        LDY I            ; y = i
        LDA #13
        JSR PLOT
```

반대 빗금은 `x = 20-i` 예요. 아래 궁성은 세로에 28 을 더해요.

### 고쳐 보기

**과제.** 위 졸 자리(세로 12)에 초록 점 다섯 개를 놓아 보세요. 가로는 0, 8, 16, 24, 32.

<details><summary>답</summary>

```asm
; 고침 janggi
; 바꾸기 전
        RTS
I:      DB 0
; 바꾼 뒤
        LDX #0
J1:     LDY #12
        LDA #5
        JSR PLOT
        TXA
        CLC
        ADC #8
        TAX
        CPX #40
        BNE J1
        RTS
I:      DB 0
; 결과 점 0,12 색 5
; 결과 점 32,12 색 5
```

</details>

## 9. 화투 8월 광

[화투 8월 광 디스켓 열기](../../hall/hakwon_lab.html#disk=hwatu)

그림을 **네모들의 표**로 적었어요. 한 줄이 「왼쪽 x, 위 y, 너비, 높이, 색」이고 끝은 255 예요.

```asm
; 토막 hwatu
        LDX #0           ; 표의 몇 번째 바이트
NEXT:   LDA TABLE,X
        CMP #255         ; 끝 표시인가
        BEQ DONE
        STA LEFT         ; 왼쪽 x
        LDA TABLE+1,X
        STA TOP          ; 위 y
        LDA TABLE+2,X
        STA W            ; 너비
        LDA TABLE+3,X
        STA H            ; 높이
        LDA TABLE+4,X
        STA HUE          ; 색
        STX SAVE         ; X 를 맡기고
        JSR RECT         ; 네모 칠하기
        LDA SAVE
        CLC
        ADC #5           ; 다음 줄(5바이트 뒤)
        TAX
        JMP NEXT
DONE:   RTS
```

네모 칠하기는 줄과 칸의 두 겹 되풀이예요.

```asm
; 토막 hwatu
RECT:   LDA TOP
        STA PY
R1:     LDA LEFT
        STA PX           ; 줄마다 왼쪽에서 다시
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
```

**프로그램은 그대로, 표만 바꾸면 다른 그림**이에요. 나중에 칠한 네모가 앞의 것을 덮어요.

### 고쳐 보기

**과제.** 표에 네모를 하나 더해 하늘에 작은 빨간 것(2 × 2)을 띄워 보세요.

<details><summary>답</summary>

끝 표시 255 **앞에** 한 줄을 넣어요.

```asm
; 고침 hwatu
; 바꾸기 전
        DB 255
; 바꾼 뒤
        DB 12,8,2,2,1
        DB 255
; 결과 점 12,8 색 1
```

</details>

## 더 해 보기

- 숫자 맞히기의 범위를 넓히고 두 자리를 입력받기.
- 점 놀이에 열매와 점수 넣기.
- 나만의 화투 패 표 만들기.

## 연습 문제

**1.** 주사위의 눈 5 는 어느 비트들이 켜져 있을까요? 위 그림의 번호로 답해요.

<details><summary>답</summary>

네 귀퉁이와 가운데라서 **0, 2, 4, 6, 8** 이에요.

</details>

**2.** 뱀 꼬리에서 `TAIL` 이 255 일 때 `INC TAIL` 을 하면?

<details><summary>답</summary>

**0** 이 돼요. 그래서 둥근 줄이 돼요.

```asm
; 실행
        LDA #255
        STA $0200
        INC $0200
        RTS
; 결과 $0200: 00
```

</details>

**3.** `$0200` 에 `$FF` 를 더하면 왜 1 이 줄까요? 10 으로 해 보세요.

<details><summary>답</summary>

10 + 255 = 265 = 256 + **9**. 256 은 바이트에서 넘쳐 사라져요.

```asm
; 실행
        LDA #10
        CLC
        ADC #$FF
        STA $0200
        RTS
; 결과 $0200: 09
```

</details>

다음 장: [06 기계어로 두는 한 수](../06-bots/README.md) · [목차](../README.md)

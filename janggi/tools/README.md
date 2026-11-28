# 장기왕 도구

| 파일 | 하는 일 |
|---|---|
| `fsf_bridge.py` | 장기 대국실(`docs/hall/janggi_play.html`)과 Fairy-Stockfish(janggi)를 잇는 작은 http 서버(다리) |
| `find_bakbo.js` | 박보 문제 찾기(node) — 입문 1수 · 초급 2수 · 중급 3수 · 유단 4수(초는 모두 장군, 첫 수 하나). 있는 문제 id 는 그대로 두고 덧붙여 `hall/bakbo_data.js` 를 씀 |
| `build_janggi_library.js` | 장기 기보 서고 자료(node, 다리 필요) — FSF 끼리 시범 대국 + 교재 예시 판을 두고 수마다 FSF 로 분석해 `hall/janggi_library_data.js` 를 씀. `NOTES_ONLY=1` 이면 다시 두지 않고 승부처 해설만 다시 붙임 |
| `draw_boards.js` | 교재 그림(node) — 장마다 README 의 글자판을 `img/NN-KK.svg` 로 그리고 글자판은 「글자판」 접기 안에 남김. 그림을 고칠 땐 글자판을 고치고 다시 돌림 |
| `find_janggi_videos.py` | 장기 영상 목록(python) — 퍼가기 되는지 확인해 `hall/janggi_videos.js`(`window.JANGGI_VIDEOS`, 바둑 `BJ_VIDEOS` 와 같은 모양)를 씀 |

## Fairy-Stockfish 다리

### 켜기

저장소 맨 위(`baduk_janggi/`)에서:

```
python docs/janggi/tools/fsf_bridge.py
```

- 파이썬 3 표준 라이브러리만 씀(설치할 것 없음).
- 주소: **`http://127.0.0.1:8779`** (127.0.0.1 에만 열림). 포트 바꾸기: `--port 8780`.
- 켜지면 한 줄 찍음: `Fairy-Stockfish 다리: Fairy-Stockfish 준비됨 → http://127.0.0.1:8779`
- PC 를 다시 켜면 손으로 다시 켜야 함(지금은 자동 시작 없음).

### 엔진 파일

- 기본 자리: **`engine/fairy-stockfish/`** (저장소 맨 위 기준, `docs/janggi/tools/` 에서 `../../../engine/fairy-stockfish`).
- 다른 폴더를 쓰려면 환경 변수 `FSF_DIR=폴더`.
- 폴더 안에서 `fairy-stockfish` 로 시작하고 `largeboard` 가 들어간 파일 이름 중 가나다순 첫 파일을 씀(9×10 판이라 largeboard 판이 꼭 필요).
- 지금 PC 에 있는 것: `fairy-stockfish-largeboard_x86-64-bmi2.exe` — Fairy-Stockfish 14 LB, 1,868,288바이트, GitHub `fairy-stockfish/Fairy-Stockfish` 릴리스 `fairy_sf_14`. GPL-3.0. **저장소에는 넣지 않음.** BMI2 가 없는 옛 CPU 는 같은 릴리스의 `x86-64-modern` 또는 `x86-64` largeboard 판을 쓰면 됨.

### 주고받기

| 길 | 보냄 | 받음 |
|---|---|---|
| `GET /status` | — | `{ state: "off" \| "ready" \| "error", message, version }` |
| `POST /bestmove` | `{ fen, skill: 0~20, movetime: ms, searchmoves?: ["b1c3", …] }` | `{ move: "b1c3" }` |
| `POST /analyse` | `{ fen, movetime: ms }` | `{ move, depth, cp \| mate }` — 최강으로 읽은 점수(둘 차례에서 본 값). 기보 서고 자료 만들 때 씀 |

- 모든 답에 `Access-Control-Allow-Origin: *` (브라우저 페이지에서 바로 부름).
- `fen`: FSF janggi FEN. 초 = 대문자 · `w`, 말 글자 r 차 · c 포 · n 마 · b 상 · a 사 · k 궁 · p 졸. `JanggiAI.toFen(state)` 가 만듦.
- 수: 파일 a~i(왼쪽부터) + 줄 1~10(초 쪽 맨 아래가 1). **한 수 쉼은 궁 자리 → 같은 자리**(예: `e2e2`). `JanggiAI.toUci` · `fromUci` 로 바꿈.
- `searchmoves`: 이 수들 가운데에서만 고름. 대국실은 되풀이 금지(같은 판이 세 번째로 나오는 수)에 걸린 수가 있을 때만 나머지 수를 보냄.
- 엔진이 없거나 못 켜면 `/status` 가 `error` 와 까닭을 주고, `/bestmove` 는 503.

### 대국실이 다리를 찾는 법

- 대국실은 처음에, 그리고 못 찾았으면 20초마다 `GET {다리}/status` 를 부름. `ready` 면 세기 고르기에 「FSF 약하게 · 보통 · 최강」(skill 0 / 8 / 20, 한 수 0.3 / 0.6 / 1.5초)이 나옴.
- 다리 주소 기본값은 `http://127.0.0.1:8779`, 바꾸려면 페이지 주소에 `?engine=http://127.0.0.1:8780`.
- 앱(타우리)에 실을 때: 앱이 켜질 때 이 다리(또는 같은 일을 하는 사이드카)를 띄우고 8779 를 열어 두면 대국실 코드는 고칠 것이 없음. 엔진 exe 는 앱 꾸러미에 함께 넣거나 첫 실행 때 받게(받기 전 사용자 허락).

# 화면 채우기 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 어떤 화면비에서도 게임·메뉴가 기기 화면 전체를 채우고(띠·1px 선 제거), 넓어진 방과 안쪽 바닥을 코드 소품으로 채운다.

**Architecture:** 배율은 contain 그대로 두고 캔버스를 #wrap 전체로 넓힌다. 가상 480×800 은 가운데 안전 영역이 되고 `ST.view.ox/oy` 만큼 바깥이 더 보인다. 방은 지금의 양식화된 이음선을 같은 방향으로 연장하고, 소품은 방의 각 면(바닥·천장·옆벽)의 면 좌표로 배치한다. 순수 계산(뷰 맞춤·면 보간)은 DOM 없는 새 파일 두 개로 빼서 Node 로 검사한다.

**Tech Stack:** 순수 JS + Canvas 2D, 의존성 0. 검사는 `node tools/sim/*.js` (vm 로 게임 파일 로드, `tools/sim/ach.js` 방식).

**Spec:** `docs/superpowers/specs/2026-12-01-fill-screen-design.md`

## Global Constraints

- 작업 위치: worktree `.claude/worktrees/fill-screen`, 브랜치 `feat/fill-screen`. main 푸시 금지(유저가 머지). 원래 체크아웃(`fix/throw-sensitivity`)은 건드리지 않는다.
- 물리·점수·투영 수치 무변경. 배율 `s = min(vw/480, vh/800)` 그대로.
- 480×800 화면(ox=oy=0)에서 방 그림은 소품을 빼면 main 과 픽셀 단위로 같다.
- 에셋 0개, `file://` 실행. 이미지 파일을 게임에 싣지 않는다.
- 소품 화풍(`art.js` 머리말): 잉크 외곽선 없음, 자기 색의 어두운 톤 얇은 선, 2톤 면 + 흰 하이라이트 하나, 그라디언트 금지.
- 소품 금지 구역: 던지는 자리(x 170~310, y 640~760), 파워 게이지 띠, 좌하단 사운드/언어 버튼.
- 방 전체는 캐시 한 장(`sceneCache`). 프레임마다 소품을 그리지 않는다.
- 커밋 메시지에 CI 스킵 문자열(`skip ci` 류)을 쓰지 않는다. 커밋 끝줄: `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`
- 셸은 PowerShell 우선.

## Review Focus

1. **게임 중 회전·리사이즈(Fold 접기/펴기)** — 찐득이를 쥐고 있거나 붙어 있는 중에 화면이 바뀌어도 상태가 유지되고 방만 다시 구워진다. → Task 2 검증 단계.
2. **비정수 DPR·홀수 폭** (Fold2 DPR 2.625 → 상한 2, 폭 홀수) — 가장자리에 1px 이음선이 없다. → Task 2 검증 단계.
3. **극단 화면비** (21:9 가로, 1:1) — 방 다각형이 뒤집히거나 빈 곳이 없다. → Task 1 테스트 `bounds`/Task 3 테스트 + Task 3 스크린샷.
4. **작은 화면의 메뉴 스크롤** (`compact`, 선택 화면) — 패딩을 더해도 내용이 잘리지 않고 스크롤로 닿는다. → Task 2 검증 단계.
5. **캡처 도구** — `scenes.js` 가 창 크기와 무관하게 960×1600 을 밀림 없이 찍는다. → Task 5.

---

### Task 0: 소품 시안 (Codex) — 유저 선택용, Task 1~3 과 병행 가능

**Files:** 산출물은 `.concepts/` (worktree 루트, 커밋하지 않음 — `.git/info/exclude` 에 추가).

- [ ] **Step 1:** 참조 이미지 준비: `marketing/googleplay/en/play_s3_crawl.png`, `docs/shots/cat_map_{room,chalk,glass,fridge}.png`.
- [ ] **Step 2:** `codex exec` 로 방 4개 각각 시안 1장 생성 (`-i` 로 참조 첨부, `-C` 는 worktree). 프롬프트 요지: "이 게임 화면과 같은 평면 벡터 화풍(외곽선 없는 배경 소품, 2톤, 그라디언트 없음)으로, 이 방의 천장·옆벽·바닥에 놓을 소품 시트. 방 테마: <스펙 4절 표의 그 방 줄>. 글자 없음. 소품을 낱개로 흰 배경에 나열." 출력 `.concepts/<map>.png`.
- [ ] **Step 3:** 4장을 유저에게 보여주고 방마다 소품 목록을 확정받는다. 확정 목록을 스펙 4절 표에 반영해 커밋. **Task 4 는 이 확정 뒤에 시작.**

### Task 1: 뷰 맞춤 계산 (`view.js`)

**Files:**
- Create: `game/js/view.js` (DOM 없음), `tools/sim/view.js`
- Modify: `game/index.html` (`art.js` 다음에 `<script src="js/view.js">`)

**Interfaces — Produces:**
- `ST.View.fit(vw, vh) -> { s, ox, oy }` — `s = min(vw/480, vh/800)`, `ox = (vw/s − 480)/2`, `oy = (vh/s − 800)/2` (가상 단위, 음수 없음).
- `ST.View.bounds(view) -> { x0, y0, x1, y1 }` — `[-ox, -oy, 480+ox, 800+oy]`. `view.ox/oy` 가 없으면 0.
- `ST.View.toVirtual(clientX, clientY, rect, view) -> { x, y }` — `x = (clientX − rect.left)/rect.width · (480 + 2·ox) − ox`, y 같은 꼴.

- [ ] **Step 1: 실패하는 테스트** `tools/sim/view.js` (ach.js 처럼 vm 로 `view.js` 로드, 틀리면 exit 1):
  - `fit(480,800)` → s=1, ox=0, oy=0
  - `fit(360,800)` → s=0.75, ox=0, oy≈133.33
  - `fit(1025,1145)` → s≈1.43125, oy=0, ox≈118.08
  - `fit(1280,720)` → s=0.9, ox≈471.11, oy=0
  - `bounds({ox:10,oy:0})` → {-10,0,490,800}; `bounds({})` → {0,0,480,800}
  - `toVirtual`: rect {left:0,top:0,width:360,height:800}, view=fit(360,800) 일 때 화면 중앙(180,400) → (240,400), 화면 (0,0) → (0,−133.33)
- [ ] **Step 2:** `node tools/sim/view.js` → FAIL (ST.View 없음)
- [ ] **Step 3:** `view.js` 구현 + index.html 스크립트 태그
- [ ] **Step 4:** `node tools/sim/view.js` → PASS
- [ ] **Step 5:** 커밋 `feat: 뷰 맞춤 계산 (ST.View) — 화면 전체 + 가운데 480×800`

### Task 2: 캔버스·입력·오버레이를 화면 전체로

**Files:**
- Modify: `game/js/main.js` (`ST.view` 초기값, `resize()`, `render()` 의 `setTransform`, 맵 없을 때 채우기), `game/js/input.js` (`_toVirtual`), `game/index.html` (`#overlay`, `.screen` 패딩)

**Interfaces:**
- Consumes: `ST.View.fit`, `ST.View.toVirtual`, `ST.View.bounds`
- Produces: `ST.view = { w:480, h:800, cx:240, scale, ox, oy }` — `ox/oy` 기본 0, `resize()` 가 채운다. `scale = s·dpr`.

- [ ] **Step 1:** `resize()`: 캔버스 CSS 크기 = `vw×vh`(#wrap 박스), 픽셀 = `round(vw·dpr)×round(vh·dpr)`. `ST.view.ox/oy/scale` 세팅. 값이 바뀌었고 `Game.map` 이 있으면 `Game.buildSceneCache()` (리사이즈 연속 호출은 디바운스).
- [ ] **Step 2:** `render()`: `ctx.setTransform(S, 0, 0, S, ox·S, oy·S)`. 맵 없을 때 잉크 채우기는 `bounds` 전체. `main.js`·`ui.js`·`score.js` 에서 `ST.view.scale`·`canvas.width` 를 직접 쓰는 다른 곳을 grep 해 같은 변환을 따르게 한다.
- [ ] **Step 3:** `input.js _toVirtual` → `ST.View.toVirtual(e.clientX, e.clientY, r, ST.view)`.
- [ ] **Step 4:** `#overlay`: `position:absolute; inset:0` (transform·left/top 50% 제거), 크기 인라인 지정 제거. `.screen` 패딩에 `var(--padx, 0px)`·`var(--pady, 0px)` 를 더하고 `resize()` 가 `--padx = ox·s px`, `--pady = oy·s px` 를 `#overlay` 에 넣는다. `compact` 판정은 `800·s < 700`.
- [ ] **Step 5:** 사운드/언어 버튼: `left = ox·s + 10` / `+64`, `top = (oy + 800)·s − 54` (#wrap 기준, 480×800 좌하단 유지).
- [ ] **Step 6: 검증 (브라우저 미리보기, `preview_start` + `resize_window`)** 크기 480×800 · 360×800 · 1025×1145 · 1280×720 · 768×1024, 그리고 홀수 폭 1023×1145 에서:
  - 메뉴: 햇살이 화면 전체, 가장자리 선 없음, 내용은 가운데 열. 360×640 에서 선택 화면이 스크롤로 끝까지 닿는다.
  - 게임: 드래그 시작점에 찐득이가 정확히 잡힌다(좌표 변환). 480×800 에서 main 과 같은 화면.
  - 붙어 있는 중에 창 크기를 바꿔도 라운드가 이어진다.
  - (이 단계에서 게임 화면 바깥은 아직 방 캐시가 480×800 뿐이라 비어 보일 수 있다 — Task 3 에서 채운다.)
- [ ] **Step 7:** `node tools/sim/sim.js` 가 baseline 과 같은지 확인 (물리 무변경).
- [ ] **Step 8:** 커밋 `feat: 캔버스와 메뉴가 화면 전체를 채운다 — 레터박스 띠·1px 이음선 제거`

### Task 3: 방 면 좌표 (`room.js`) + sceneCache 연장

**Files:**
- Create: `game/js/room.js` (DOM 없음), `tools/sim/room.js`
- Modify: `game/index.html` (`view.js` 다음에 스크립트), `game/js/main.js` (`buildSceneCache`)

**Interfaces — Produces:** `ST.Room.make(r, b) -> room`. `r` = 벽 사각형 `{x,y,w,h}`, `b` = `ST.View.bounds`. 아래에서 L=r.x, Rr=r.x+r.w, Tp=r.y, B=r.y+r.h. 모든 면 함수는 `{ x, y, s }` 반환 (`s` = 벽 자리 대비 축척, 벽에 닿는 곳에서 1).
- `room.floor(u, v)` — `k = v^1.7`; `x = lerp(L + r.w·u, −60 + 600·u, k)`; `y = B + (800 − B)·k`; `s = lerp(1, 600/r.w, k)`. `v > 1` 은 앞으로 연장.
- `room.ceil(u, t)` — `y = lerp(Tp, −60, t)`; `xL = lerp(L, −60, t)`, `xR = lerp(Rr, 540, t)`; `x = lerp(xL, xR, u)`; `s = (xR − xL)/r.w`.
- `room.sideL(t, v)` / `room.sideR(t, v)` — `x = lerp(L, −60, t)` (우: `lerp(Rr, 540, t)`); `yT = lerp(Tp, −60, t)`, `yB = lerp(B, 800, t)`; `y = lerp(yT, yB, v)`; `s = (yB − yT)/r.h`. `t > 1` 은 바깥으로 연장.
- `room.vMax`, `room.tMaxCeil`, `room.tMaxSide` — `b` 를 다 덮는 데 필요한 최소 매개값(각 ≥ 1).
- 캐시 그리기 순서(main): ① `b`+셰이크 여백 전체를 옆벽색 ② 천장 다각형(양쪽 천장 이음선을 `tMaxCeil` 까지 + 위쪽) ③ 바닥 체크: 열 8개는 그대로, 행은 `j/6` 가 `vMax` 를 넘을 때까지 ④ 벽 밑 그늘(그대로)·앞 비네트(보이는 하단 150 가상px, `b.y1` 기준)·이음선(연장)·던지는 자리 표시(그대로).

- [ ] **Step 1: 실패하는 테스트** `tools/sim/room.js` (r = `{x:19.8,y:85.6,w:440.4,h:375.8}`):
  - `floor(0,0)` → (19.8, 461.4, s=1); `floor(1,1)` → (540, 800); `floor(0,1)` → (−60, 800); `floor(.5, 2).y` > 800
  - `ceil(0,0)` → (19.8, 85.6, s=1); `ceil(0,1)` → (−60, −60)
  - `sideL(0,0)` → (19.8, 85.6); `sideL(1,1)` → (−60, 800); `sideR(1,0)` → (540, −60)
  - 480×800 bounds → `vMax = tMaxCeil = tMaxSide = 1`
  - bounds `fit(360,800)` → `floor(.5, vMax).y ≥ 933.3`, `ceil(.5, tMaxCeil).y ≤ −133.3`
  - bounds `fit(1280,720)` → `sideL(tMaxSide, .5).x ≤ −471.1`
- [ ] **Step 2:** `node tools/sim/room.js` → FAIL
- [ ] **Step 3:** `room.js` 구현
- [ ] **Step 4:** `node tools/sim/room.js` → PASS
- [ ] **Step 5:** `buildSceneCache` 를 `ST.Room.make(this.wallRect, ST.View.bounds(ST.view))` 기반으로 바꾼다. 캐시 크기·그릴 위치는 `b` + `SCENE_PAD`; `render()` 의 `drawImage(sceneCache, …)` 도 `b` 기준으로. `room` 은 `this.room` 에 보관.
- [ ] **Step 6: 검증** Task 2 와 같은 크기들에서 스크린샷: 띠 없음, 이음선이 꺾이지 않고 이어짐, 체크 행이 앞으로 계속됨. 480×800 화면은 변경 전(main) 스크린샷과 비교해 같다.
- [ ] **Step 7:** `setup()` 의 `backdrop` 은 그대로 둔다(safe-area 뒤). 커밋 `feat: 방을 보이는 영역 끝까지 연장 — 천장·옆벽·바닥 (ST.Room)`

### Task 4: 방 소품 — 교실 먼저, 유저 확인 후 나머지 셋

**Files:**
- Modify: `game/js/materials.js` (맵마다 `drawProps`), `game/js/art.js` (공용 소품 도형), `game/js/main.js` (`buildSceneCache` 에서 호출)

**Interfaces:**
- Consumes: `room` (Task 3), Task 0 에서 확정된 방별 소품 목록.
- Produces: 맵 객체에 `drawProps(c, room, b)` — `c` 는 가상 좌표로 변환된 캐시 컨텍스트. 체크 바닥 뒤, 벽 밑 그늘·비네트 앞에 호출. 공용 도형은 `ST.Art.prop.<name>(c, x, y, s, opts)` (기준점 = 바닥에 닿는 밑변 중앙; 천장 소품은 매달린 위쪽 중앙).

- [ ] **Step 1:** `art.js` 에 교실 소품 도형 + `main.js` 호출부. `drawProps` 가 없는 맵은 건너뛴다.
- [ ] **Step 2:** `chalk.drawProps`: 안쪽 바닥(v 0.15~0.75, u < 0.3 또는 u > 0.7 — 금지 구역 회피), 천장(t > 0.3), 옆벽(t > 1 중심, 벽의 두 이음선 기울기에 맞춰 `c.transform` 으로 기울임), 앞바닥(v > 1, 가장자리에 걸치게).
- [ ] **Step 3: 검증** 480×800 · 360×800 · 1025×1145 스크린샷. 금지 구역이 비었는지, 소품이 찐득이·스팟보다 약한지(외곽선 없음) 확인. `node tools/sim/sim.js` 통과(materials.js 를 Node 가 읽는다 — `drawProps` 안에서만 `ST.Art` 참조).
- [ ] **Step 4:** 커밋 `art: 교실 소품 — 천장·옆벽·바닥`. **스크린샷을 유저에게 보여주고 확인받는다.** 피드백은 여기서 반영.
- [ ] **Step 5:** `room` · `glass` · `fridge` 를 같은 방식으로, 방마다 Step 2~3 반복 후 방당 커밋 1개.

### Task 5: 캡처 도구 + 마무리

**Files:**
- Modify: `tools/capture/scenes.js` (`bigCanvas`), `tools/capture/gif.js`, `tools/capture/trailer.js` (각 캔버스 세팅 함수)

- [ ] **Step 1:** 세 스크립트의 캔버스 세팅에서 `ST.view.ox = ST.view.oy = 0` 을 넣는다. 세팅 뒤 `setup()` 이 불려 캐시가 다시 구워지는지 확인하고, 안 불리는 경로가 있으면 `G.buildSceneCache()` 를 부른다. 캡처 동안 `resize` 가 값을 되돌리지 않게 한다(리스너가 다시 돌면 덮어쓴다 — 캡처 플래그 `ST.view.locked = true` 를 두고 `resize()` 가 존중).
- [ ] **Step 2: 검증** 창 크기 1280×720 인 미리보기 콘솔에서 `bigCanvas()` 상당 코드 실행 후 `G.render()` → 캔버스가 960×1600, 벽이 가운데(밀림 없음).
- [ ] **Step 3:** `node tools/sim/sim.js`, `node tools/sim/ach.js`, `node tools/sim/view.js`, `node tools/sim/room.js` 전부 통과.
- [ ] **Step 4:** 커밋 `fix: 캡처 도구가 화면 여백 값의 영향을 받지 않게`. 브랜치 푸시 + PR 은 유저가 지시할 때. 실기기(긴 폰·Fold2) 확인은 유저가 internal 트랙에서.

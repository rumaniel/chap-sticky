# 업적 1단계 — 판정·저장·화면 (플랫폼 무관)

2026-11-30 승인. 목록과 수치의 근거는 `marketing/googleplay/PLAY_GAMES.md` §4.
Play Games 연동(2단계)은 이 문서의 범위가 아니다.

## 목표

업적 12개를 **게임 기능**으로 넣는다. itch 웹 빌드와 안드로이드(비로그인)에서 똑같이 동작한다.
2단계(PGS 미러)는 여기서 여는 `onUnlock` 콜백 하나에 붙는다.

## 결정한 것

| 항목 | 결정 | 이유 |
|---|---|---|
| 달성 알림 | **던지기가 끝난 직후 토스트 + 결과 화면에 이번 라운드 요약** | 버티는 중의 긴장을 끊지 않으면서 달성과 알림의 간격이 한 구를 넘지 않는다 |
| 파티 모드의 던지기 | 횟수·버티기 업적에 **센다** | 업적은 기기(세이브)의 것이다. 계정 실력을 따지는 리더보드와 다르다 |
| 스팟 헌터(한 라운드 스팟 3개) | **연습 모드, 5구 이하 라운드만** | 파티는 한 라운드를 여러 명이 나눠 던져 "한 사람의 라운드"가 없다. 난이도(라운드의 13~48%)는 5구로 잰 것이라, 구 수를 10 으로 늘려 쉽게 만들 수 없어야 한다 |
| 벽 정복(맵 4종 완주) | 모드 무관, 라운드를 끝까지 마친 맵 | |
| 누적 점수 업적 4개의 임계값 | 맵·모형의 `unlock` 값을 **읽어 온다** | 해금 임계값을 바꾸면 업적도 따라간다 (숫자를 두 곳에 두지 않는다) |
| 옛 세이브 | 첫 실행 때 이미 넘긴 조건을 **조용히** 달성 처리 | 알림이 한꺼번에 쏟아지지 않게. `onUnlock` 은 그대로 불린다 (2단계 backfill 이 쓴다) |
| 히든 2개 | 달성 전에는 이름·조건을 가린다 | |
| 아이콘 | `ST.Art.svg` (메달·자물쇠). 이모지 없음 | R17 아트 규칙 |

## 구조

```
main.js _endThrow      ─► _doneRes 에 curve · perfect · spots 를 실어 보낸다
modes.js onThrowEnd    ─► Achievements.recordThrow()   ─► 새 달성 → UI.achToast()
modes.js onSimulEnd    ─► (파티 동시 크롤) 플레이어마다 recordThrow()
modes.js _finish       ─► Achievements.recordRound()   ─► 결과 화면 요약
main.js boot           ─► Achievements.sync()          (옛 세이브 조용히 정산)
```

- `game/js/achievements.js` (신규) — 정의 12개, 통계 갱신, 판정. **DOM 을 쓰지 않는다** (Node 테스트)
- `game/js/score.js` — 세이브에 `stats` 추가, `ts.perfect` 기록, `stats()` · `saveStats()`
- `game/js/ui.js` · `index.html` — 업적 화면(`scr-ach`), 타이틀 버튼, 토스트, 결과 요약
- `game/js/art.js` — `medal` 아이콘
- `game/js/i18n.js` — 한/영 문구
- `tools/sim/ach.js` (신규) — 판정 테스트

## 데이터

세이브 `stickytoss_v1` 에 필드 하나가 늘어난다. 옛 세이브에는 없으므로 기본값과 병합한다.

```js
stats: { sticks: 0, curves: 0, perfects: 0, bestHold: 0, spotsBest: 0,
         mapsDone: [], party8: false, unlocked: [] }
```

| 업적 | 조건 | 유형 |
|---|---|---|
| `FIRST_STICK` | `sticks >= 1` | 일반 |
| `GLASS` / `OCTO` / `FRIDGE` / `STAR` | `earned >=` 그 맵·모형의 `unlock` | 일반 |
| `HOLD_10` / `HOLD_15` | `bestHold >= 10` / `20` (2026-12-01 크롤 v3 에서 15 → 20, id 는 그대로) | 일반 / 히든 |
| `CURVE_15` / `PERFECT_15` | `curves` / `perfects` `>= 15` | 증분 15 |
| `SPOT_R3` | `spotsBest >= 4` (연습 모드, 5구 이하 라운드의 스팟 합. 2026-12-01 크롤 v3 에서 3 → 4, id 는 그대로) | 일반 |
| `PARTY_8` | 8인 파티 완주 | 히든 |
| `ALL_MAPS` | `mapsDone.length >= 4` | 증분 4 |

## API

```js
ST.Achievements.list()            // [{ id, hidden, steps, value, unlocked }] — 화면용
ST.Achievements.recordThrow(t)    // { stuck, holdTime, curve, perfect } → 새로 달성한 id[]
ST.Achievements.recordRound(r)    // { mode, mapId, players, throws, spots } → 새로 달성한 id[]
ST.Achievements.sync()            // 통계는 그대로, 조건만 다시 평가
ST.Achievements.onUnlock = null   // (id) => {}  2단계가 붙는 자리
```

## 검증

- `node tools/sim/ach.js` — 12개 조건, 중복 달성 없음, 옛 세이브 정산, 임계값이 `unlock` 을 따라가는지
- `node tools/sim/sim.js 300 --check` · `node tools/sim/gauge.js` 가 그대로 통과 (물리·점수 불변)
- 브라우저: 업적 화면 480×800 과 360×640, 토스트, 결과 요약, 한/영

## 범위 밖

Play Games 플러그인, 로그인, 리더보드 제출, 문서 4종 갱신(개인정보처리방침 등) — 전부 2단계.

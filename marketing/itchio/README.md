# itch.io 페이지 세팅 가이드 (rumaniel.itch.io/splat-sticky)

> 마켓용 리소스는 `marketing/<플랫폼>/`에 플랫폼별로 관리 (에셋 + 이 가이드 세트).

## 1. 업로드 에셋 (이 폴더)

**기본은 영어다.** 글자가 들어가는 컷은 `en/` 과 `ko/` 에 같은 이름으로 한 벌씩 있다.
itch 페이지는 프로젝트당 하나고 언어별 페이지가 없으므로 **페이지에는 `en/` 세트를 올린다.**
`ko/` 세트는 한국어로 소개할 자리(커뮤니티 글, 한국어 페이지를 따로 만들 경우)에 쓴다.

| 파일 | 용도 | 비고 |
|---|---|---|
| `<lang>/itch_cover.png` | Cover image | 1260×1000 → itch가 630×500로 축소 표시 |
| `<lang>/itch_banner.png` | Edit theme → Banner | 1920×600 (본문 폭 960 의 2배). 제목 글자를 대신하므로 로고가 들어 있다 |
| `itch_bg.png` | Edit theme → Background image | 512×512 이음매 없는 타일, **Repeat** 로 깐다. 글자 없음 (언어 공용) |
| `<lang>/itch_play.gif` | 스크린샷 슬롯 1번 (움직이는 플레이) | 360×600, 약 590KB, 4.8초 루프 (조준 → 던지기 → 크롤, 붙은 뒤는 2배속) |
| `<lang>/itch_s1_aim.png` | 스크린샷: 조준 (궤적+게이지) | |
| `<lang>/itch_s3_curve.png` | 스크린샷: 커브볼 모드 | |
| `<lang>/itch_s2_crawl.png` | 스크린샷: 크롤 버티기 | |
| `<lang>/itch_s4_party.png` | 스크린샷: 파티 동시 크롤 | |
| `<lang>/itch_s5_glass.png` | 스크린샷: 유리창 맵 | |

순서 추천: GIF → s1 → s3 → s2 → s4 → s5 (움직임 먼저, 조작→모드 순).

다시 만들기 (전부 게임 렌더러로 찍는다. 스크립트가 en · ko 를 한 번에 돈다):

```bash
python tools/capture/save_server.py          # PNG 수신 (8124)
# 게임을 localhost:8123 으로 띄운 뒤 페이지 콘솔에서 실행:
#   tools/capture/brand.js   → 커버·배너·배경 타일 (+ 앱 아이콘 소스, Play 피처)
#   tools/capture/scenes.js  → 스크린샷 5장 × 2언어
#   tools/capture/gif.js     → GIF 프레임 (tools/capture/.frames/, 커밋 안 함)
python tools/capture/make_gif.py             # 프레임 → <lang>/itch_play.gif
```

## 2. 설명 텍스트

itch 의 설명란은 하나다. **영어를 위에, 한국어를 아래에** 붙인다 (구분선 하나).
"Short description or tagline" 칸에는 영어 한 줄을 넣는다.

### Short description or tagline

```
Flick a sticky toy at the wall and hang on. A physics game of curveballs.
```

### Description — English (위)

---

**Flick it! Stick it! Hang on!** Throw the sticky toy at the wall. It splats, clings, and slowly tumbles down. The longer it hangs, the higher you score!

### How to play
- **Grab & flick up.** Harder means farther, but too hard and it bounces off
- **Circle while holding** to load a curveball
- The closer to the bullseye, the higher your score per second
- The **green zone** on the gauge is the throw strength that sticks. It differs per wall

### Features
- **Physics-driven crawl.** Stick quality, impact angle and spin make every throw tumble differently
- **3 toys:** Sticky Man, Octo, Star. Each has its own sticky points. Unlock them with score
- **4 walls:** Chalkboard, Living room, Window, Fridge. Grip, slip and no-grip zones all differ
- **Party mode:** hot-seat for 2–8 players, then everyone crawls down the same wall at once
- **Local leaderboard**
- English / Korean, touch friendly

*Pure JS + Canvas. No external libraries, no asset files.*

---

### Description — 한국어 (아래)

---

**던져라! 붙어라! 버텨라!** 벽에 던지면 찐-득 붙었다가 데굴데굴 기어 내려오는 장난감, 찐득이. 오래 버틸수록 점수가 쌓인다!

### 조작법
- **잡고 위로 플릭.** 세게 던질수록 멀리 가지만, 너무 세면 튕겨나간다
- **잡은 채로 빙글빙글** 돌리면 커브볼
- 과녁 중심일수록 초당 점수 배율이 오른다
- 좌측 게이지의 **초록 존**이 붙는 세기다. 맵마다 다르다

### 특징
- **물리 기반 크롤다운.** 부착 품질·충격 각도·커브에 따라 매판 다르게 기어 내려온다
- **모형 3종:** 찐득맨·문어찐득·별찐득. 끈적이는 부위가 다르다. 점수로 해금
- **맵 4종:** 칠판·거실·유리창·냉장고. 그립·미끄럼·노그립 존이 전부 다르다
- **파티 모드:** 한 기기 돌려던지기 2~8인, 마지막에 전원 동시 크롤
- **로컬 리더보드**
- 한국어 / English 지원, 모바일 터치 OK

*2026 미니게임 메이커스 챌린지 출품작. 순수 JS+Canvas, 외부 라이브러리·에셋 0*

---

## 3. 메타데이터 (Edit game 화면)

| 항목 | 값 |
|---|---|
| Classification | Games |
| Kind of project | HTML |
| Pricing | No payments (Free) |
| Genre | Action |
| Tags | `arcade`, `physics`, `casual`, `local-multiplayer`, `party-game`, `singleplayer`, `2d`, `one-button`, `korean`, `mobile` |
| Made with | (비움 또는 custom) |
| Average session | A few minutes |
| Languages | English, Korean |
| Inputs | Mouse, Touchscreen |
| Multiplayer | Local multiplayer (2–8) |
| Accessibility | Color-blind friendly(과녁 링 형태 구분), One button |

임베드: 현재 유지 (Embed in page, 480×800). `Mobile friendly` 체크 ON, `Automatically start on page load` OFF 권장.

## 4. 테마 (Edit theme)

| 항목 | 값 | 근거 |
|---|---|---|
| Background color (BG) | `#45bff5` | 메뉴·커버의 햇살 하늘색 |
| Secondary background | `#fff7e3` | UI 패널의 크림 (`art.js` `C.cream`) — 본문이 놓이는 면 |
| Text color | `#33204d` | 플럼 잉크 (`C.ink`). 크림 위 대비 약 13:1 |
| Link/Accent color | `#6a3fd0` | 스팟 스티커의 보라 (`C.violetLip`). 크림 위 대비 약 6:1 |
| Button color | `#3f9e2e` | 젤리 버튼 초록의 어두운 쪽 (`C.greenLip`) |
| Screenshots sidebar | ON | 세로 스샷이라 사이드가 예쁨 |
| Banner | `en/itch_banner.png` | 제목 글자 자리를 덮는다. 로고가 그림 안에 있다 |
| Background image | `itch_bg.png`, **Repeat** | 하늘색 두 톤의 찐득이·별 무늬. 본문 면(크림) 뒤에 깔린다 |

색은 `game/js/art.js` 의 토큰에서 골랐다 (R17, 2026-11-30). 그 전 값은 어두운 보라 계열
(`#1a1530` / `#241c48` / `#efe8ff` / `#7ed957` / `#ffb84f`) 이었다.

- 링크를 찐득맨 연두(`#7ee04d`)로 두지 않은 이유: 크림 위에서 대비가 1.6:1 이라 안 읽힌다
- 버튼을 로고 노랑으로 두지 않은 이유: itch 버튼 글자가 흰색이면 노랑 위에서 안 읽힌다.
  초록 위 흰 글자는 약 3.4:1 — 굵은 버튼 글자 기준으로는 통과지만 여유가 크지 않다.
  적용 후 버튼 글자가 흐리면 `#2f8a22` 로 한 단계 내린다

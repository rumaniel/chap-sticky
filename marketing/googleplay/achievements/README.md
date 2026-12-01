# 업적 아이콘 (Play 게임즈 콘솔용)

`ach_<ID>.png` 12장, 512×512 PNG. Play Console 의 업적 정의에 하나씩 올린다.
`ach_sheet.png` 는 한눈에 보는 표다 (윗줄은 올리는 네모 그대로, 아랫줄은 알림에서 잘리는 원). 올리지 않는다.

| 파일 | 업적 | 그림 |
|---|---|---|
| `ach_FIRST_STICK.png` | 첫 찰싹 | 찐득맨 |
| `ach_GLASS.png` | 유리창 개방 | 창문 |
| `ach_OCTO.png` | 문어 등장 | 문어찐득 |
| `ach_FRIDGE.png` | 냉장고 습격 | 냉장고와 자석 |
| `ach_STAR.png` | 별의 순간 | 별찐득 |
| `ach_HOLD_10.png` | 10초의 벽 | 초시계 10 |
| `ach_HOLD_15.png` | 요지부동 (히든, 20초) | 초시계 20 |
| `ach_CURVE_15.png` | 커브 마스터 | 휘는 궤적 |
| `ach_PERFECT_15.png` | 찰떡같이 | 과녁 한가운데 별 |
| `ach_SPOT_R3.png` | 스팟 헌터 (스팟 4개) | 별 넷 |
| `ach_PARTY_8.png` | 파티의 밤 (히든) | 풍선 |
| `ach_ALL_MAPS.png` | 벽 정복 | 벽 4종의 색 타일 |

## 규칙 (Play 게임즈 공식 문서)

- 512×512, PNG 또는 JPEG. 달성 아이콘 하나만 올린다 — 미달성 회색판은 Play 게임즈가 만든다
- 알림에서는 원으로 잘린다. 그래서 그림을 가운데 원(반경 40%) 안에 뒀다
- 모든 언어에 같은 아이콘이 쓰인다. 글자는 숫자(10, 15)만 넣었다

## 다시 만들기

그림은 게임 코드에 있다 (`game/js/art.js` 의 `achIcon`). 게임 안의 업적 화면·달성 알림·결과 화면이
같은 함수를 쓰므로 콘솔과 게임이 어긋나지 않는다. 그림을 고치면 여기 PNG 도 다시 찍는다.

```bash
python tools/capture/save_server.py
# 게임을 localhost:8123 으로 띄우고 페이지 콘솔에서 tools/capture/brand.js 실행
```

`brand.js` 는 다른 스토어 그림도 같이 다시 찍는다. 안 바뀐 것은 되돌린다.

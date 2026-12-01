/* 찐득이 토스 - 업적 (판정·저장). 플랫폼 무관: itch 웹에서도 똑같이 돈다
 *
 * 업적은 Play Games 의 기능이 아니라 게임의 기능이다. 진실의 원천은 로컬 세이브
 * (ST.Score 의 stats)이고, 플랫폼 서비스는 onUnlock 을 받아 비추기만 한다
 * (marketing/googleplay/PLAY_GAMES.md 의 대전제).
 *
 * 이 파일은 DOM 을 쓰지 않는다. tools/sim/ach.js 가 Node 에서 그대로 로드해 판정을 검사한다.
 * 이름·설명 문구는 i18n 에 있다 ('ach.<id>.name' / '.desc') — 여기에는 조건만 둔다.
 */
window.ST = window.ST || {};

(function () {
  const stats = () => ST.Score.stats();
  const SPOT_ROUND_MAX = 5; // 스팟 헌터가 인정하는 라운드의 최대 구 수 (연습 모드 기본값)

  /* 조건은 통계(s)와 누적 점수(e)만 본다. steps 가 있으면 증분형 — value(s) 가 진행도다.
   * 누적 점수 업적의 임계값은 맵·모형의 unlock 을 읽는다: 해금 수치를 바꾸면 업적도 따라간다. */
  const DEFS = [
    { id: 'FIRST_STICK', test: (s) => s.sticks >= 1 },
    { id: 'GLASS', test: (s, e) => e >= ST.Materials.get('glass').unlock },
    { id: 'OCTO', test: (s, e) => e >= ST.Shapes.get('octo').unlock },
    { id: 'FRIDGE', test: (s, e) => e >= ST.Materials.get('fridge').unlock },
    { id: 'STAR', test: (s, e) => e >= ST.Shapes.get('star').unlock },
    { id: 'HOLD_10', test: (s) => s.bestHold >= 10 },
    // id 는 HOLD_15 지만 문턱은 20초다. 크롤 v3 에서 버티기 분포가 넓어져 15초가 흔해졌다 (칠판×찐득맨 36%).
    // "문어찐득이 사실상 필수"라는 뜻을 지키려고 올렸다 (20초: 찐득맨 4%, 문어 12%). id 는 세이브에 남아 있어 그대로 둔다
    { id: 'HOLD_15', hidden: true, test: (s) => s.bestHold >= 20 },
    { id: 'CURVE_15', steps: 15, value: (s) => s.curves },
    { id: 'PERFECT_15', steps: 15, value: (s) => s.perfects },
    // id 는 SPOT_R3 지만 문턱은 4개다. 크롤 v3 에서 좌우 이동이 늘어 스팟을 더 밟게 됐다 (2026-12-01)
    { id: 'SPOT_R3', test: (s) => s.spotsBest >= 4 },
    { id: 'PARTY_8', hidden: true, test: (s) => s.party8 },
    { id: 'ALL_MAPS', steps: 4, value: (s) => s.mapsDone.length },
  ];

  const met = (d, s, e) => (d.steps ? d.value(s) >= d.steps : d.test(s, e));

  /* 조건을 다시 평가해 새로 달성한 것만 기록하고 돌려준다. 이미 달성한 것은 다시 알리지 않는다 */
  function evaluate() {
    const s = stats(), e = ST.Score.earned();
    const fresh = [];
    for (const d of DEFS) {
      if (s.unlocked.indexOf(d.id) >= 0 || !met(d, s, e)) continue;
      s.unlocked.push(d.id);
      fresh.push(d.id);
    }
    ST.Score.saveStats();
    if (ST.Achievements.onUnlock) {
      for (const id of fresh) {
        try { ST.Achievements.onUnlock(id); } catch (err) { /* 미러가 죽어도 게임은 돈다 */ }
      }
    }
    return fresh;
  }

  ST.Achievements = {
    onUnlock: null, // (id) => {}  플랫폼 미러가 붙는 자리 (2단계)

    /* 화면용. value 는 증분형의 진행도(상한에서 자른다) */
    list() {
      const s = stats();
      return DEFS.map((d) => ({
        id: d.id,
        hidden: !!d.hidden,
        steps: d.steps || 0,
        value: d.steps ? Math.min(d.steps, d.value(s)) : 0,
        unlocked: s.unlocked.indexOf(d.id) >= 0,
      }));
    },

    /* 던지기 하나가 끝났다. t: { stuck, holdTime, curve, perfect } */
    recordThrow(t) {
      const s = stats();
      if (t.stuck) {
        s.sticks++;
        if (t.curve) s.curves++;
        if (t.perfect) s.perfects++;
        s.bestHold = Math.max(s.bestHold, t.holdTime || 0);
      }
      return evaluate();
    },

    /* 라운드를 끝까지 마쳤다. r: { mode, mapId, players, throws, spots }
     * spots 는 그 라운드에 밟은 스팟 합이다. 스팟 헌터는 연습 모드의 5구 이하 라운드만 센다:
     * 파티는 한 사람의 라운드가 없고, 난이도(라운드의 13~48%)는 5구로 잰 것이라 구 수를 늘려
     * 쉽게 만들 수 없어야 한다 (PLAY_GAMES.md §4) */
    recordRound(r) {
      const s = stats();
      if (r.mapId && s.mapsDone.indexOf(r.mapId) < 0) s.mapsDone.push(r.mapId);
      if (r.mode === 'practice' && r.throws <= SPOT_ROUND_MAX) s.spotsBest = Math.max(s.spotsBest, r.spots || 0);
      if (r.mode === 'party' && r.players >= 8) s.party8 = true;
      return evaluate();
    },

    /* 통계는 그대로 두고 조건만 다시 본다. 부팅 때 한 번 — 업적이 생기기 전 세이브가
     * 이미 넘긴 조건(누적 점수)을 정산한다. 호출한 쪽이 결과를 알리지 않으면 조용하다 */
    sync: evaluate,
  };
})();

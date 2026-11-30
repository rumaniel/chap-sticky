/* 찐득이 토스 - 로컬 업적·기록을 Play 게임즈에 비춘다 (안드로이드 + 로그인 시에만)
 *
 * 진실의 원천은 로컬 세이브다 (achievements.js). 이 파일은 그 상태를 Play 게임즈에
 * 복사만 한다 — 읽어 오지 않는다. platform.js 와 같은 원칙: 네이티브 브리지가 없으면
 * 통째로 no-op 이라 itch 웹과 file:// 에서는 아무 일도 하지 않는다.
 *
 * 켜지는 조건 세 겹:
 *   1) 안드로이드 셸 (window.Capacitor.Plugins.PlayGames 가 있다)
 *   2) 네이티브에 게임 ID 가 들어 있다 (android/app/build.gradle 의 playGamesProjectId — 비어 있으면
 *      네이티브가 SDK 를 켜지 않고 status 가 available:false 를 준다)
 *   3) 아래 IDS 에 그 항목의 ID 가 들어 있다 (빈 항목은 건너뛴다)
 *
 * 미러는 "지금 로컬 상태 전체"를 보내는 한 함수(mirror)다. 달성 순간, 로그인 직후(backfill),
 * 앱 복귀 때 같은 함수를 부른다. 이미 보낸 값은 세션 안에서 다시 보내지 않고, 다시 보내도
 * Play 게임즈 쪽에서 무해하다 (달성은 멱등, 단계는 절대값, 순위표는 최고 기록만 남는다).
 * 증분형을 increment() 로 보내지 않는 이유: 로그인 전후로 이중 계산되거나 빠진다.
 */
window.ST = window.ST || {};

(function () {
  /* Play Console 이 발급한 ID (CgkI...). 콘솔에서 정의한 뒤 채운다 — marketing/googleplay/PLAY_GAMES.md §2 */
  const IDS = {
    ach: {
      FIRST_STICK: '', GLASS: '', OCTO: '', FRIDGE: '', STAR: '', HOLD_10: '', HOLD_15: '',
      CURVE_15: '', PERFECT_15: '', SPOT_R3: '', PARTY_8: '', ALL_MAPS: '',
    },
    lb: { score: '', hold: '' },   // 최고 점수(정수) · 최장 버티기(ms)
  };

  const svc = {
    IDS,
    available: false,   // 네이티브에 게임 ID 가 있다 — 버튼을 보여도 된다
    signedIn: false,
    mirror() {},
    showAchievements() {},
    showLeaderboard() {},
  };
  ST.GameSvc = svc;

  const cap = window.Capacitor;
  if (!cap || typeof cap.isNativePlatform !== 'function' || !cap.isNativePlatform()) return;
  const plugin = cap.Plugins && cap.Plugins.PlayGames;
  if (!plugin) return;

  /* 네이티브 호출은 전부 여기를 지난다. 던지든 거절되든 null 로 끝난다 — 미러가 죽어도 게임은 돈다 */
  function call(name, arg) {
    try {
      return Promise.resolve(plugin[name](arg || {})).catch(() => null);
    } catch (e) {
      return Promise.resolve(null);
    }
  }

  let sent = {};   // 이번 로그인에서 이미 보낸 값 (업적 id → true | 단계, 'lb.score' → 값)

  function mirror() {
    if (!svc.signedIn) return;
    for (const a of ST.Achievements.list()) {
      const id = IDS.ach[a.id];
      if (!id) continue;
      if (a.steps) {
        if (a.value > 0 && sent[a.id] !== a.value) { sent[a.id] = a.value; call('setSteps', { id, steps: a.value }); }
      } else if (a.unlocked && !sent[a.id]) {
        sent[a.id] = true;
        call('unlock', { id });
      }
    }
    const s = ST.Score.stats();
    board('score', Math.round(s.lbScore || 0));
    board('hold', Math.round((s.lbHold || 0) * 1000));
  }
  function board(key, value) {
    const id = IDS.lb[key];
    if (!id || value <= 0 || sent['lb.' + key] === value) return;
    sent['lb.' + key] = value;
    call('submitScore', { id, score: value });
  }

  function setAuth(r) {
    const on = !!(r && r.available && r.signedIn);
    if (on && !svc.signedIn) sent = {};   // 새 로그인(계정이 바뀌었을 수 있다) — 전부 다시 보낸다
    svc.signedIn = on;
    if (on) mirror();
  }

  /* Play 게임즈 화면을 연다. 로그인이 안 돼 있으면 먼저 로그인을 청한다 (거절하면 아무 일도 없다) */
  function open(method, arg) {
    if (svc.signedIn) return call(method, arg);
    return call('signIn').then((r) => {
      setAuth(r);
      return svc.signedIn ? call(method, arg) : null;
    });
  }

  svc.mirror = mirror;
  svc.showAchievements = () => open('showAchievements');
  svc.showLeaderboard = () => open('showLeaderboard');   // id 없이: 순위표 두 개의 목록을 연다

  /* SDK 는 앱이 뜰 때 스스로 로그인을 시도한다. 여기서는 그 결과만 묻는다 */
  const refresh = () => call('status').then((r) => {
    svc.available = !!(r && r.available);
    setAuth(r);
    return r;
  });
  refresh().then(() => {
    if (!svc.available) return;
    ST.Achievements.onChange = mirror;
    // 설정에서 계정을 바꾸고 돌아오는 경우 — 복귀할 때마다 다시 묻는다
    const App = cap.Plugins.App;
    if (App) App.addListener('appStateChange', (state) => { if (state && state.isActive) refresh(); });
  });
})();

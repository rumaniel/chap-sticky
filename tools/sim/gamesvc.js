/* Play 게임즈 미러 검사 — 실제 게임 파일에 가짜 네이티브 플러그인을 물려 돌린다.
 *
 * ach.js 와 같은 방식(vm 컨텍스트 = window). gamesvc.js 가 네이티브에 무엇을 보내는지,
 * 꺼져 있어야 할 때 정말 아무것도 안 하는지를 본다. 실제 로그인은 여기서 볼 수 없다.
 *
 * 사용:  node tools/sim/gamesvc.js      전부 통과하면 exit 0
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const GAME = path.resolve(__dirname, '..', '..', 'game', 'js');
const read = (f) => fs.readFileSync(path.join(GAME, f), 'utf8');
const KEY = 'stickytoss_v1';
const tick = () => new Promise((r) => setTimeout(r, 0));

/* o: { save, native(기본 true), plugin(가짜 플러그인의 동작), ids(false 면 ID 를 비운 채) } */
async function boot(o) {
  o = o || {};
  const disk = {};
  if (o.save) disk[KEY] = JSON.stringify(o.save);
  const calls = [];
  const listeners = {};
  const state = Object.assign({ available: true, signedIn: true, signInOk: true, throws: false }, o.plugin);
  const fake = {};
  for (const m of ['status', 'signIn', 'unlock', 'setSteps', 'submitScore', 'showAchievements', 'showLeaderboard']) {
    fake[m] = (arg) => {
      calls.push([m, arg]);
      if (state.throws) throw new Error('bridge down');
      if (m === 'signIn') state.signedIn = state.signInOk;
      if (m === 'status' || m === 'signIn') return Promise.resolve({ available: state.available, signedIn: state.available && state.signedIn });
      if (state.reject) return Promise.reject(new Error('nope'));
      return Promise.resolve({});
    };
  }
  const sandbox = {
    console, Math, JSON, Set, Map, Array, Object, Number, String, Date, Promise, setTimeout,
    localStorage: { getItem: (k) => (k in disk ? disk[k] : null), setItem: (k, v) => { disk[k] = String(v); } },
    document: { createElement: () => ({ getContext: () => ({}) }) },
  };
  if (o.native !== false) {
    sandbox.Capacitor = {
      isNativePlatform: () => true,
      Plugins: { PlayGames: fake, App: { addListener: (ev, fn) => { listeners[ev] = fn; } } },
    };
  }
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  for (const f of ['materials.js', 'shapes.js', 'score.js', 'achievements.js']) vm.runInContext(read(f), sandbox, { filename: f });
  // ID 는 콘솔에서 받기 전이라 소스에 비어 있다. 검사는 채워진 상태를 본다 (ids:false 면 빈 채로)
  let src = read('gamesvc.js');
  if (o.ids !== false) src = src.replace(/([A-Za-z_0-9]+): ''/g, (m, k) => k + ": 'ID_" + k + "'");
  vm.runInContext(src, sandbox, { filename: 'gamesvc.js' });
  await tick(); await tick();
  const ST = sandbox.ST;
  return { ST, calls, state, listeners, sent: (m) => calls.filter((c) => c[0] === m).map((c) => c[1]) };
}

let failed = 0, passed = 0;
function check(name, cond, detail) {
  if (cond) { passed++; return; }
  failed++;
  console.log('FAIL  ' + name + (detail !== undefined ? '   → ' + JSON.stringify(detail) : ''));
}
const stick = (o) => Object.assign({ stuck: true, holdTime: 1, curve: false, perfect: false }, o);
const R = (o) => Object.assign({ mode: 'practice', mapId: 'room', players: 1, throws: 5, spots: 0, score: 0, bestHold: 0 }, o);

(async () => {
  // ── 1. 꺼져 있어야 할 때 ────────────────────────────────────────────────
  {
    const g = await boot({ native: false });
    check('웹: 서비스는 있지만 꺼져 있다', g.ST.GameSvc && !g.ST.GameSvc.available && !g.ST.GameSvc.signedIn);
    check('웹: 훅을 걸지 않는다', g.ST.Achievements.onChange === null);
    g.ST.GameSvc.showAchievements(); g.ST.GameSvc.showLeaderboard(); g.ST.GameSvc.mirror();
    check('웹: 버튼용 함수를 불러도 무해하다', g.calls.length === 0);
  }
  {
    const g = await boot({ plugin: { available: false } });
    check('게임 ID 없음: status 한 번만 묻는다', g.calls.length === 1 && g.calls[0][0] === 'status', g.calls);
    check('게임 ID 없음: 꺼져 있다', !g.ST.GameSvc.available && g.ST.Achievements.onChange === null);
    g.ST.Achievements.recordThrow(stick());
    await tick();
    check('게임 ID 없음: 달성해도 보내지 않는다', g.calls.length === 1, g.calls);
  }
  {
    const g = await boot({ plugin: { signedIn: false } });
    check('비로그인: 버튼은 보여도 된다', g.ST.GameSvc.available && !g.ST.GameSvc.signedIn);
    g.ST.Achievements.recordThrow(stick());
    await tick();
    check('비로그인: 달성해도 보내지 않는다', g.sent('unlock').length === 0);
    check('비로그인: 로컬에는 남는다', g.ST.Score.stats().unlocked.indexOf('FIRST_STICK') >= 0);
  }
  {
    const g = await boot({ ids: false });
    g.ST.Achievements.recordThrow(stick({ curve: true }));
    g.ST.Achievements.recordRound(R({ score: 900, bestHold: 5 }));
    await tick();
    check('ID 가 빈 항목은 건너뛴다', g.calls.every((c) => c[0] === 'status'), g.calls);
  }

  // ── 2. 달성 순간의 미러 ─────────────────────────────────────────────────
  {
    const g = await boot();
    check('빈 세이브 + 로그인: 보낼 게 없다', g.calls.length === 1, g.calls);
    g.ST.Achievements.recordThrow(stick());
    check('첫 부착 → unlock 한 번', JSON.stringify(g.sent('unlock')) === '[{"id":"ID_FIRST_STICK"}]', g.sent('unlock'));
    g.ST.Achievements.recordThrow(stick());
    check('다시 붙여도 다시 보내지 않는다', g.sent('unlock').length === 1);
    g.ST.Achievements.recordThrow(stick({ curve: true }));
    g.ST.Achievements.recordThrow(stick({ curve: true }));
    check('증분형은 절대값으로 간다', JSON.stringify(g.sent('setSteps')) === '[{"id":"ID_CURVE_15","steps":1},{"id":"ID_CURVE_15","steps":2}]', g.sent('setSteps'));
    for (let i = 0; i < 20; i++) g.ST.Achievements.recordThrow(stick({ curve: true }));
    const steps = g.sent('setSteps').filter((a) => a.id === 'ID_CURVE_15').map((a) => a.steps);
    check('증분형은 상한에서 멈춘다', steps[steps.length - 1] === 15 && steps.length === 15, steps);
    check('증분형은 unlock 으로 보내지 않는다', g.sent('unlock').every((a) => a.id !== 'ID_CURVE_15'));
  }

  // ── 3. 순위표 ───────────────────────────────────────────────────────────
  {
    const g = await boot();
    g.ST.Achievements.recordRound(R({ score: 1234, bestHold: 7.25 }));
    const sc = g.sent('submitScore');
    check('연습 5구: 점수와 버티기(ms)를 낸다',
      JSON.stringify(sc) === '[{"id":"ID_score","score":1234},{"id":"ID_hold","score":7250}]', sc);
    g.ST.Achievements.recordRound(R({ score: 800, bestHold: 3 }));
    check('더 낮은 기록은 다시 내지 않는다', g.sent('submitScore').length === 2);
    g.ST.Achievements.recordRound(R({ throws: 10, score: 9999, bestHold: 8 }));
    const sc2 = g.sent('submitScore');
    check('10구 라운드: 점수는 안 내고 버티기만', sc2.length === 3 && sc2[2].id === 'ID_hold' && sc2[2].score === 8000, sc2);
    g.ST.Achievements.recordRound(R({ mode: 'party', players: 4, throws: 3, score: 99999, bestHold: 15 }));
    check('파티: 순위표에 아무것도 내지 않는다', g.sent('submitScore').length === 3, g.sent('submitScore'));
    check('파티: 로컬 순위표 기록도 그대로', g.ST.Score.stats().lbScore === 1234 && g.ST.Score.stats().lbHold === 8);
  }
  {
    // 파티 던지기의 버티기는 업적에는 들어가지만 순위표에는 안 간다
    const g = await boot();
    g.ST.Achievements.recordThrow(stick({ holdTime: 12 }));
    g.ST.Achievements.recordRound(R({ mode: 'party', players: 2, throws: 3, bestHold: 12 }));
    check('버티기 업적은 달성', g.sent('unlock').some((a) => a.id === 'ID_HOLD_10'));
    check('순위표에는 안 간다', g.sent('submitScore').length === 0);
  }

  // ── 4. 로그인 뒤 backfill ───────────────────────────────────────────────
  {
    const save = { board: [], earned: 12000, stats: { sticks: 9, curves: 4, perfects: 0, bestHold: 11, mapsDone: ['room', 'chalk'],
      unlocked: ['FIRST_STICK', 'HOLD_10'], lbScore: 2100, lbHold: 9.5 } };
    const g = await boot({ save, plugin: { signedIn: false } });
    g.ST.Achievements.sync();           // main.js 의 부팅 정산 (GLASS · OCTO 가 여기서 생긴다)
    check('로그인 전: 아무것도 안 보냈다', g.calls.length === 1, g.calls);
    g.ST.GameSvc.showAchievements();    // 버튼 → 로그인 → backfill → 화면
    await tick(); await tick();
    const un = g.sent('unlock').map((a) => a.id).sort();
    check('backfill: 달성 전부 (부팅 정산분 포함)', JSON.stringify(un) === JSON.stringify(['ID_FIRST_STICK', 'ID_GLASS', 'ID_HOLD_10', 'ID_OCTO']), un);
    const st = g.sent('setSteps');
    check('backfill: 진행도는 0 이 아닌 것만', JSON.stringify(st) === '[{"id":"ID_CURVE_15","steps":4},{"id":"ID_ALL_MAPS","steps":2}]', st);
    check('backfill: 순위표 기록', JSON.stringify(g.sent('submitScore')) === '[{"id":"ID_score","score":2100},{"id":"ID_hold","score":9500}]', g.sent('submitScore'));
    check('로그인 뒤 화면을 연다', g.sent('showAchievements').length === 1);
    const n = g.calls.length;
    g.ST.GameSvc.mirror();
    check('backfill 은 멱등 (다시 불러도 안 보낸다)', g.calls.length === n);
    g.listeners.appStateChange({ isActive: true });
    await tick(); await tick();
    check('앱 복귀: 상태만 다시 묻는다', g.calls.length === n + 1 && g.calls[n][0] === 'status', g.calls.slice(n));
  }
  {
    const g = await boot({ plugin: { signedIn: false, signInOk: false } });
    g.ST.GameSvc.showLeaderboard();
    await tick(); await tick();
    check('로그인 거절: 화면을 열지 않는다', g.sent('signIn').length === 1 && g.sent('showLeaderboard').length === 0, g.calls);
  }

  // ── 5. 미러가 죽어도 게임은 돈다 ─────────────────────────────────────────
  {
    const g = await boot({ plugin: { reject: true } });
    let ok = true, got = [];
    try { got = g.ST.Achievements.recordThrow(stick()); await tick(); } catch (e) { ok = false; }
    check('네이티브가 거절해도 판정은 끝난다', ok && got.length === 1 && got[0] === 'FIRST_STICK');
  }
  {
    const g = await boot({ plugin: { throws: true } });
    check('브리지가 던지면 꺼진 채로 남는다', !g.ST.GameSvc.available);
    let ok = true;
    try { g.ST.Achievements.recordThrow(stick()); g.ST.GameSvc.showAchievements(); await tick(); } catch (e) { ok = false; }
    check('그래도 게임은 돈다', ok && g.ST.Score.stats().sticks === 1);
  }

  console.log(failed ? '\n' + failed + '건 실패 (' + passed + '건 통과)' : '전부 통과 (' + passed + '건)');
  process.exit(failed ? 1 : 0);
})();

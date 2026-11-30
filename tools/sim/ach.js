/* 업적 판정 검사 — 실제 게임 파일(materials/shapes/score/achievements)을 그대로 로드한다.
 *
 * sim.js 와 같은 방식이다: vm 컨텍스트 자신을 window 로 묶어 `window.ST` 가 전역 ST 가 되게
 * 한다. 세이브(localStorage)는 케이스마다 새로 만들어 서로 물들지 않게 한다.
 *
 * 사용:  node tools/sim/ach.js      전부 통과하면 exit 0, 하나라도 틀리면 exit 1
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const GAME = path.resolve(__dirname, '..', '..', 'game', 'js');
const read = (f) => fs.readFileSync(path.join(GAME, f), 'utf8');
const KEY = 'stickytoss_v1';

/* 세이브 하나를 들고 게임을 새로 띄운다. save: 처음 들어 있을 세이브(객체) 또는 없음 */
function boot(save) {
  const disk = {};
  if (save) disk[KEY] = JSON.stringify(save);
  const sandbox = {
    console, Math, JSON, Set, Map, Array, Object, Number, String, Date,
    localStorage: { getItem: (k) => (k in disk ? disk[k] : null), setItem: (k, v) => { disk[k] = String(v); } },
    document: { createElement: () => ({ getContext: () => ({}) }) },
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  for (const f of ['materials.js', 'shapes.js', 'score.js', 'achievements.js']) {
    vm.runInContext(read(f), sandbox, { filename: f });
  }
  const ST = sandbox.ST;
  ST.saved = () => JSON.parse(disk[KEY] || '{}');
  return ST;
}

let failed = 0, passed = 0;
function check(name, cond, detail) {
  if (cond) { passed++; return; }
  failed++;
  console.log('FAIL  ' + name + (detail !== undefined ? '   → ' + JSON.stringify(detail) : ''));
}
const same = (a, b) => JSON.stringify(a.slice().sort()) === JSON.stringify(b.slice().sort());
const has = (ST, id) => ST.Score.stats().unlocked.indexOf(id) >= 0;
const stick = (o) => Object.assign({ stuck: true, holdTime: 1, curve: false, perfect: false }, o);

// ── 1. 빈 세이브 ────────────────────────────────────────────────────────
{
  const ST = boot();
  check('빈 세이브: 정산해도 달성 없음', same(ST.Achievements.sync(), []));
  check('빈 세이브: 목록은 12개', ST.Achievements.list().length === 12, ST.Achievements.list().length);
  check('빈 세이브: 히든은 2개', ST.Achievements.list().filter((a) => a.hidden).length === 2);
  check('못 붙인 던지기는 아무것도 안 준다', same(ST.Achievements.recordThrow({ stuck: false, holdTime: 0 }), []));
  check('못 붙인 던지기는 통계도 안 건드린다', ST.Score.stats().sticks === 0);
}

// ── 2. 던지기 업적 ──────────────────────────────────────────────────────
{
  const ST = boot();
  check('첫 부착 → 첫 찰싹', same(ST.Achievements.recordThrow(stick()), ['FIRST_STICK']));
  check('두 번째 부착은 다시 알리지 않는다', same(ST.Achievements.recordThrow(stick()), []));
  check('9.99초는 10초의 벽이 아니다', same(ST.Achievements.recordThrow(stick({ holdTime: 9.99 })), []));
  check('10초 → 10초의 벽', same(ST.Achievements.recordThrow(stick({ holdTime: 10 })), ['HOLD_10']));
  check('14.9초는 요지부동이 아니다', same(ST.Achievements.recordThrow(stick({ holdTime: 14.9 })), []));
  check('15초 → 요지부동', same(ST.Achievements.recordThrow(stick({ holdTime: 15 })), ['HOLD_15']));
  check('짧은 버티기가 최고 기록을 깎지 않는다', (ST.Achievements.recordThrow(stick({ holdTime: 2 })), ST.Score.stats().bestHold === 15));
}
{
  const ST = boot();
  ST.Achievements.recordThrow(stick());                       // FIRST_STICK 소진
  let got = [];
  for (let i = 0; i < 14; i++) got = got.concat(ST.Achievements.recordThrow(stick({ curve: true })));
  check('커브 14번까지는 없다', same(got, []), got);
  check('커브 진행도 14/15', ST.Achievements.list().find((a) => a.id === 'CURVE_15').value === 14);
  check('커브 15번째 → 커브 마스터', same(ST.Achievements.recordThrow(stick({ curve: true })), ['CURVE_15']));
  ST.Achievements.recordThrow(stick({ curve: true }));
  check('진행도는 상한에서 멈춘다', ST.Achievements.list().find((a) => a.id === 'CURVE_15').value === 15);
  got = [];
  for (let i = 0; i < 15; i++) got = got.concat(ST.Achievements.recordThrow(stick({ perfect: true })));
  check('퍼펙트 15번 → 찰떡같이 (한 번만)', same(got, ['PERFECT_15']), got);
  check('튕긴 던지기의 커브·퍼펙트는 세지 않는다',
    (ST.Achievements.recordThrow({ stuck: false, curve: true, perfect: true }), ST.Score.stats().curves === 16 && ST.Score.stats().perfects === 15),
    ST.Score.stats());
}

// ── 3. 라운드 업적 ──────────────────────────────────────────────────────
{
  const ST = boot();
  const R = (o) => Object.assign({ mode: 'practice', mapId: 'room', players: 1, throws: 5, spots: 0 }, o);
  check('연습 스팟 2개는 부족', same(ST.Achievements.recordRound(R({ spots: 2 })), []));
  check('파티의 스팟은 세지 않는다', same(ST.Achievements.recordRound(R({ mode: 'party', players: 4, throws: 3, spots: 9 })), []));
  check('6구 이상 라운드의 스팟은 세지 않는다', same(ST.Achievements.recordRound(R({ throws: 6, spots: 5 })), []));
  check('10구 라운드도 마찬가지', same(ST.Achievements.recordRound(R({ throws: 10, spots: 9 })), []) && ST.Score.stats().spotsBest === 2, ST.Score.stats().spotsBest);
  check('연습 5구 스팟 3개 → 스팟 헌터', same(ST.Achievements.recordRound(R({ spots: 3 })), ['SPOT_R3']));
  check('7인 파티는 파티의 밤이 아니다', same(ST.Achievements.recordRound(R({ mode: 'party', players: 7, throws: 3 })), []));
  check('8인 파티 → 파티의 밤', same(ST.Achievements.recordRound(R({ mode: 'party', players: 8, throws: 3 })), ['PARTY_8']));
  check('같은 맵을 또 끝내도 1/4', ST.Achievements.list().find((a) => a.id === 'ALL_MAPS').value === 1);
  ST.Achievements.recordRound(R({ mapId: 'chalk' }));
  ST.Achievements.recordRound(R({ mode: 'party', mapId: 'glass', players: 2, throws: 3 }));
  check('맵 3종까지는 없다', !has(ST, 'ALL_MAPS'));
  check('맵 4종 → 벽 정복', same(ST.Achievements.recordRound(R({ mapId: 'fridge', throws: 10 })), ['ALL_MAPS']));
}

// ── 4. 누적 점수 업적은 해금 임계값을 따라간다 ─────────────────────────────
{
  const ST = boot();
  const need = { GLASS: ST.Materials.get('glass').unlock, OCTO: ST.Shapes.get('octo').unlock,
                 FRIDGE: ST.Materials.get('fridge').unlock, STAR: ST.Shapes.get('star').unlock };
  check('임계값이 오름차순', need.GLASS < need.OCTO && need.OCTO < need.FRIDGE && need.FRIDGE < need.STAR, need);
  ST.Score.addEarned(need.GLASS - 1);
  check('임계값 1점 전에는 없다', same(ST.Achievements.sync(), []));
  ST.Score.addEarned(1);
  check('임계값에 닿으면 유리창 개방', same(ST.Achievements.sync(), ['GLASS']));
  check('업적과 해금이 같은 순간이다', ST.Score.unlocked(ST.Materials.get('glass')));
  ST.Score.addEarned(need.STAR);
  check('한 번에 넘으면 남은 셋이 같이 온다', same(ST.Achievements.sync(), ['OCTO', 'FRIDGE', 'STAR']));
}

// ── 5. 저장 · 옛 세이브 ──────────────────────────────────────────────────
{
  const ST = boot();
  ST.Achievements.recordThrow(stick({ holdTime: 11, curve: true }));
  const saved = ST.saved();
  check('달성이 세이브에 남는다', same(saved.stats.unlocked, ['FIRST_STICK', 'HOLD_10']), saved.stats);
  const ST2 = boot(saved);
  check('다시 켜도 달성이 유지된다', has(ST2, 'FIRST_STICK') && has(ST2, 'HOLD_10'));
  check('다시 켜도 다시 알리지 않는다', same(ST2.Achievements.sync(), []));
  check('통계가 이어진다', ST2.Score.stats().curves === 1 && ST2.Score.stats().bestHold === 11, ST2.Score.stats());
}
{
  // 업적이 생기기 전의 세이브: stats 가 없고 누적 점수만 있다
  const ST = boot({ board: [{ name: 'A', score: 900 }], earned: 12000, muted: false });
  check('옛 세이브: 통계가 기본값으로 생긴다', ST.Score.stats().sticks === 0 && Array.isArray(ST.Score.stats().unlocked));
  let mirrored = [];
  ST.Achievements.onUnlock = (id) => mirrored.push(id);
  check('옛 세이브: 이미 넘긴 누적 업적을 정산한다', same(ST.Achievements.sync(), ['GLASS', 'OCTO']));
  check('옛 세이브: 미러 콜백이 달성마다 불린다', same(mirrored, ['GLASS', 'OCTO']), mirrored);
  check('옛 세이브: 리더보드·점수는 그대로', ST.Score.top().length === 1 && ST.Score.earned() === 12000);
}
{
  // 통계 필드가 나중에 늘어난 경우: 일부만 있는 stats 도 읽힌다
  const ST = boot({ board: [], earned: 0, stats: { sticks: 3, unlocked: ['FIRST_STICK'] } });
  check('부분 세이브: 있는 값은 살린다', ST.Score.stats().sticks === 3 && has(ST, 'FIRST_STICK'));
  check('부분 세이브: 없는 값은 기본값', ST.Score.stats().curves === 0 && same(ST.Score.stats().mapsDone, []));
}
{
  // 미러가 죽어도 게임은 돈다
  const ST = boot();
  ST.Achievements.onUnlock = () => { throw new Error('mirror down'); };
  let ok = true, got = [];
  try { got = ST.Achievements.recordThrow(stick()); } catch (e) { ok = false; }
  check('미러 콜백이 던져도 판정은 끝난다', ok && same(got, ['FIRST_STICK']));
}

console.log(failed ? '\n' + failed + '건 실패 (' + passed + '건 통과)' : '전부 통과 (' + passed + '건)');
process.exit(failed ? 1 : 0);

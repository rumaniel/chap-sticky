/* 크롤 전개 측정 — 붙은 뒤 무슨 일이 어떤 순서로 벌어지는지를 센다.
 *
 * sim.js 는 결과(점수·버티기)를 재고, 이 파일은 과정(구르기 횟수·간격·방향·결말)을 잰다.
 * "매판 같은 대본이 도는가" 를 숫자로 보려고 만들었다. 실제 게임 파일을 그대로 로드한다.
 *
 * v2 와 v3 를 같은 던지기로 비교한다: 던지기 i 번은 두 버전에서 같은 시드로 만들고,
 * 크롤도 같은 시드에서 시작한다 (난수 스트림을 던지기마다 다시 건다).
 *
 * 사용:
 *   node tools/sim/crawl.js                 v2 와 v3 나란히 (조합당 400회, 평균 플레이어)
 *   node tools/sim/crawl.js v3 800          한 버전만, 횟수 지정
 *   node tools/sim/crawl.js both 400 30     프레임 간격 1/30 로 (프레임률 의존 검사)
 *   node tools/sim/crawl.js v3 400 60 PIVOT,CHAIN    v3 스위치를 이것만 켠다
 *   node tools/sim/crawl.js v3 400 60 all avg COST=0.3,CATCH=0.5   v3 수치를 바꿔 본다 (튜닝용)
 *   마지막 인자로 조합을 고른다: chalk:man,room:octo
 *   node tools/sim/crawl.js sum 400 60 all avg PACE=1.8     조합별 점수 비율(v3/v2)과 버티기 문턱 요약
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const GAME = path.resolve(__dirname, '..', '..', 'game', 'js');
const read = (f) => fs.readFileSync(path.join(GAME, f), 'utf8');

let _seed = 1;
function srand(s) { _seed = s >>> 0; }
function rnd() {
  _seed |= 0; _seed = (_seed + 0x6D2B79F5) | 0;
  let t = Math.imul(_seed ^ (_seed >>> 15), 1 | _seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
function gauss(mu, sd) {
  const u = Math.max(1e-9, rnd()), v = rnd();
  return mu + sd * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}
const SEEDED = Object.create(Math);
SEEDED.random = rnd;
const sb = {
  console, Math: SEEDED, JSON, Set, Map, Array, Object, Number, String, Date,
  localStorage: { getItem: () => null, setItem: () => {} },
  requestAnimationFrame: () => {}, setTimeout: () => {}, performance: { now: () => 0 },
  document: { createElement: () => ({ getContext: () => ({}) }) },
};
sb.window = sb; sb.globalThis = sb;
vm.createContext(sb);
for (const f of ['physics.js', 'materials.js', 'shapes.js', 'sticky.js', 'score.js']) vm.runInContext(read(f), sb, { filename: f });
const ST = sb.ST;
ST.view = { cx: 240, cy: 400 };
ST.Audio = { play() {} };
ST.I18N = { t: (k) => k };
ST.FX = { addShake() {}, addHitstop() {}, burst() {} };
const T = ST.Physics.TUNE;
const MIN_FLICK = Number(read('input.js').match(/const\s+MIN_FLICK\s*=\s*([0-9.]+)/)[1]);
const SKILLS = {
  novice: { relY: [610, 55], spread: 0.24, aim: 13, spin: 0.10 },
  avg: { relY: [560, 50], spread: 0.14, aim: 8, spin: 0.28 },
  pro: { relY: [520, 35], spread: 0.07, aim: 4, spin: 0.55 },
};
const CAP_S = 90;

function one(shape, map, skill, i, dt) {
  const S = SKILLS[skill];
  srand(12345 + i * 7919);                       // 던지기: 버전과 무관하게 같다
  const B = ST.Sticky.gaugeBand(shape, map, MIN_FLICK);
  const relY = gauss(S.relY[0], S.relY[1]), relX = gauss(240, 26);
  const speed = Math.max(MIN_FLICK, Math.min(B.max, B.sweet * gauss(1, S.spread)));
  const ang = (gauss(0, S.aim) * Math.PI) / 180;
  const spinVel = rnd() < S.spin ? gauss(0, 14) : 0;
  const f = ST.Physics.makeThrow({ vx: speed * Math.sin(ang), vy: -speed * Math.cos(ang) }, spinVel, ST.Physics.unproject(relX, relY, T.HOLD_Z));
  let hit = null;
  for (let k = 0; k < 900 && !hit; k++) hit = ST.Physics.stepFlight(f, 1 / 60);
  if (!hit || hit.type !== 'wall') return null;
  const res = ST.Sticky.resolveImpact(hit, shape, map);
  if (!res.stuck) return null;

  srand(777 + i * 104729);                       // 크롤: 두 버전이 같은 자리에서 시작한다
  const ts = ST.Score.beginThrow();
  ST.Score.onStick(ts, res, hit, map);
  const st = ST.Sticky.createStuck(res, hit, shape, map);
  const x0 = st.x, y0 = st.y;
  const L = { q: res.quality, perfect: !!res.perfect, moves: [], pops: 0, end: '?', swings: 0, catches: 0, chains: 0, up: 0, bad: 0, cap: false };
  let t = 0, mv = null, lastLand = 0, fell = false, wasSwing = false, wasTumble = false;
  const n = Math.round(CAP_S / dt);
  for (let k = 0; k < n && !fell; k++) {
    const evs = ST.Sticky.update(st, dt) || [];
    if (st.y < T.WALL_BOTTOM + 0.25) L.low = true;
    ST.Score.tickHold(ts, st, dt);
    t += dt;
    if (!(isFinite(st.x) && isFinite(st.y) && isFinite(st.angle))) { L.bad++; break; }
    for (const e of evs) {
      const kind = typeof e === 'string' ? e : e.type;
      if (kind === 'roll') mv = { t, wait: t - lastLand, x: st.x, y: st.y, kind: 'roll' };
      else if (kind === 'swing') { L.swings++; wasSwing = true; if (!mv) mv = { t, wait: t - lastLand, x: st.x, y: st.y, kind: 'swing' }; }
      else if (kind === 'pop') L.pops++;
      else if (kind === 'land') {
        if (st.phase !== 'hold' && st.phase !== 'peel') continue;
        if (mv) {
          const dy = mv.y - st.y;
          if (dy < -0.02) L.up++;
          if (wasTumble) L.chains++;
          if (wasSwing && !wasTumble) L.catches++;
          L.moves.push({ wait: mv.wait, dur: t - mv.t, dy, dx: st.x - mv.x, kind: wasTumble ? 'chain' : wasSwing ? 'swing' : mv.kind });
        }
        mv = null; lastLand = t; wasSwing = false; wasTumble = false;
      } else if (kind === 'fall') {
        fell = true;
        // 결말: 착지를 놓쳤나(roll) / 매달리다 놓쳤나(swing) / 이어 구르다 끝났나(chain) / 전부 떨어졌나
        L.end = st.end || '?';
        if (st.y < T.WALL_BOTTOM + 0.25) L.end += '@bottom';
      }
    }
    if (st.phase === 'tumble') { wasTumble = true; if (!mv) mv = { t, wait: t - lastLand, x: st.x, y: st.y, kind: 'chain' }; }
  }
  if (!fell && !L.bad) L.cap = true;
  ST.Score.finalize(ts);
  L.hold = st.holdTime; L.score = ts.total; L.spots = ts.spotsHit.size;
  L.dx = st.x - x0; L.dy = y0 - st.y;
  return L;
}

const pct = (a, p) => { if (!a.length) return NaN; const s = a.slice().sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN);
const sd = (a) => { const m = mean(a); return Math.sqrt(mean(a.map((x) => (x - m) * (x - m)))); };
const f1 = (x) => (isNaN(x) ? '   -' : x.toFixed(1).padStart(4));
const f2 = (x) => (isNaN(x) ? '   - ' : x.toFixed(2).padStart(5));
const pc = (x) => (isNaN(x) ? '  -' : Math.round(x * 100) + '%').padStart(4);

function run(ver, shapeId, mapId, skill, N, dt) {
  ST.Sticky.crawl = ver;
  const shape = ST.Shapes.get(shapeId), map = ST.Materials.get(mapId);
  const Ls = [];
  for (let i = 0; i < N; i++) { const r = one(shape, map, skill, i, dt); if (r) Ls.push(r); }
  return Ls;
}

function report(Ls) {
  const hold = Ls.map((l) => l.hold), nm = Ls.map((l) => l.moves.length);
  const hist = {}; nm.forEach((n) => { const k = n >= 7 ? '7+' : n; hist[k] = (hist[k] || 0) + 1; });
  const waits = [].concat(...Ls.map((l) => l.moves.map((m) => m.wait)));
  const dys = [].concat(...Ls.map((l) => l.moves.map((m) => m.dy)));
  const durs = [].concat(...Ls.map((l) => l.moves.map((m) => m.dur)));
  // ride 바닥까지 타고 내려감 · miss 착지를 놓치고 낙하 · cascade 벽을 타고 구르다 낙하 · hang 매달리다 낙하
  // drop 패드가 전부 떨어짐 · peel/nogrip 그립 없는 자리 · edge 벽 옆으로 나감
  const ends = {}; Ls.forEach((l) => { const k = l.end.replace('@bottom', ''); ends[k] = (ends[k] || 0) + 1; });
  const endStr = Object.keys(ends).sort((a, b) => ends[b] - ends[a]).map((k) => k + ' ' + Math.round((ends[k] / Ls.length) * 100) + '%').join(', ');
  const bucket = (lo, hi) => pct(Ls.filter((l) => l.q >= lo && l.q < hi).map((l) => l.hold), 0.5);
  return {
    n: Ls.length,
    hold: f1(pct(hold, 0.1)) + ' /' + f1(pct(hold, 0.5)) + ' /' + f1(pct(hold, 0.9)) + '  max' + f1(Math.max(...hold)),
    holdCV: f2(sd(hold) / mean(hold)),
    score: Math.round(mean(Ls.map((l) => l.score))),
    moves: f2(mean(nm)) + ' ±' + f2(sd(nm)).trim(), hist: JSON.stringify(hist),
    waitCV: f2(sd(waits) / mean(waits)), wait: f1(pct(waits, 0.1)) + ' /' + f1(pct(waits, 0.5)) + ' /' + f1(pct(waits, 0.9)),
    drop: f2(pct(dys, 0.1)) + ' /' + f2(pct(dys, 0.5)) + ' /' + f2(pct(dys, 0.9)),
    durCV: f2(sd(durs) / mean(durs)),
    side: f2(pct(Ls.map((l) => Math.abs(l.dx)), 0.5)) + ' /' + f2(pct(Ls.map((l) => Math.abs(l.dx)), 0.9)),
    ends: endStr,
    byQ: 'q<.5' + f1(bucket(0, 0.5)) + '  .5-.85' + f1(bucket(0.5, 0.85)) + '  >.85' + f1(bucket(0.85, 1.01)) + '  perfect' + f1(pct(Ls.filter((l) => l.perfect).map((l) => l.hold), 0.5)),
    ge10: pc(mean(hold.map((h) => (h >= 10 ? 1 : 0)))), ge15: pc(mean(hold.map((h) => (h >= 15 ? 1 : 0)))),
    spot: pc(mean(Ls.map((l) => (l.spots > 0 ? 1 : 0)))),
    extra: 'swing ' + f2(mean(Ls.map((l) => l.swings))) + '  catch ' + f2(mean(Ls.map((l) => l.catches))) + '  chain ' + f2(mean(Ls.map((l) => l.chains))) + '  pops ' + f2(mean(Ls.map((l) => l.pops))),
    sanity: 'cap ' + Ls.filter((l) => l.cap).length + '  NaN ' + Ls.filter((l) => l.bad).length + '  up ' + Ls.reduce((a, l) => a + l.up, 0),
  };
}

const arg = process.argv.slice(2);
const SUM = arg[0] === 'sum';
const which = arg[0] && arg[0] !== 'both' && !SUM ? [arg[0]] : ['v2', 'v3'];
const N = Number(arg[1]) || 400;
const dt = 1 / (Number(arg[2]) || 60);
if (arg[3] && arg[3] !== 'all') {
  const on = arg[3].split(',');
  for (const k of ['PIVOT', 'CHAIN', 'SWING', 'NOISE', 'MICRO']) ST.Sticky.V3[k] = on.indexOf(k) >= 0;
  console.log('v3 switches: ' + (on.join(',') || '(none)'));
}
const skills = arg[4] ? arg[4].split(',') : ['avg'];
if (arg[5] && arg[5] !== '-') arg[5].split(',').forEach((kv) => { const [k, v] = kv.split('='); ST.Sticky.V3[k] = Number(v); console.log('V3.' + k + ' = ' + v); });
const only = arg[6] ? arg[6].split(',') : null;
console.log('N=' + N + '  dt=1/' + Math.round(1 / dt) + '  hold = p10 / p50 / p90 (s),  drop = move drop p10/p50/p90 (m),  side = total |dx| p50/p90 (m)');

if (SUM) {
  // 조합별: 평균 점수 v2 → v3 (비율), 버티기 중앙값, 문턱을 넘는 판의 비율. 밸런스를 맞출 때 본다
  const ge = (Ls, x) => pc(mean(Ls.map((l) => (l.hold >= x ? 1 : 0))));
  const rs = [];
  for (const mapId of ['chalk', 'room', 'fridge', 'glass']) for (const shapeId of ['man', 'octo', 'star']) {
    const a = run('v2', shapeId, mapId, skills[0], N, dt), b = run('v3', shapeId, mapId, skills[0], N, dt);
    const sa = mean(a.map((l) => l.score)), sbv = mean(b.map((l) => l.score));
    rs.push(sbv / sa);
    console.log((mapId + ' x ' + shapeId).padEnd(14) + ' score ' + String(Math.round(sa)).padStart(4) + ' ->' + String(Math.round(sbv)).padStart(4) + ' (' + (sbv / sa).toFixed(2) + ')'
      + '   hold p50 ' + f1(pct(a.map((l) => l.hold), 0.5)) + ' ->' + f1(pct(b.map((l) => l.hold), 0.5))
      + '   v3 >=10s' + ge(b, 10) + ' >=15s' + ge(b, 15) + ' >=18s' + ge(b, 18) + ' >=20s' + ge(b, 20) + ' >=22s' + ge(b, 22) + '   max' + f1(Math.max(...b.map((l) => l.hold)))
      + '   (v2 >=10s' + ge(a, 10) + ' >=15s' + ge(a, 15) + ')');
  }
  // 기록의 꼬리: 던지기 한 번의 점수와 5구 라운드 총점(붙은 던지기를 다섯씩 묶은 근사)의 상위값
  console.log('\nrecords (v2 -> v3): per-throw score p90 / max,  5-throw round total p50 / p90 / max');
  for (const [shapeId, mapId] of [['man', 'room'], ['man', 'chalk'], ['octo', 'chalk'], ['star', 'fridge']]) {
    const a = run('v2', shapeId, mapId, skills[0], N, dt), b = run('v3', shapeId, mapId, skills[0], N, dt);
    const rounds = (Ls) => { const r = []; for (let i = 0; i + 5 <= Ls.length; i += 5) r.push(Ls.slice(i, i + 5).reduce((x, l) => x + l.score, 0)); return r; };
    const sc = (Ls) => Ls.map((l) => l.score);
    const R = (x) => String(Math.round(x)).padStart(5);
    console.log((mapId + ' x ' + shapeId).padEnd(14) + ' throw p90' + R(pct(sc(a), 0.9)) + ' ->' + R(pct(sc(b), 0.9)) + '  max' + R(Math.max(...sc(a))) + ' ->' + R(Math.max(...sc(b)))
      + '   round p50' + R(pct(rounds(a), 0.5)) + ' ->' + R(pct(rounds(b), 0.5)) + '  p90' + R(pct(rounds(a), 0.9)) + ' ->' + R(pct(rounds(b), 0.9)) + '  max' + R(Math.max(...rounds(a))) + ' ->' + R(Math.max(...rounds(b))));
  }
  // 스팟 헌터: 5구 라운드(못 붙인 던지기 포함)에 밟은 스팟 합이 문턱을 넘는 비율
  console.log('\nspot rounds (5 throws incl. misses): share of rounds with >=3 / >=4 / >=5 spots,  v2 -> v3');
  for (const shapeId of ['man', 'octo', 'star']) for (const mapId of ['chalk', 'room', 'fridge', 'glass']) {
    const shape = ST.Shapes.get(shapeId), map = ST.Materials.get(mapId);
    const share = (ver) => {
      ST.Sticky.crawl = ver;
      const r = [];
      for (let i = 0; i + 5 <= N; i += 5) { let n = 0; for (let k = 0; k < 5; k++) { const o = one(shape, map, skills[0], i + k, dt); n += o ? o.spots : 0; } r.push(n); }
      return [3, 4, 5].map((x) => pc(mean(r.map((n) => (n >= x ? 1 : 0)))));
    };
    const a = share('v2'), b = share('v3');
    console.log((mapId + ' x ' + shapeId).padEnd(14) + ' >=3' + a[0] + ' ->' + b[0] + '   >=4' + a[1] + ' ->' + b[1] + '   >=5' + a[2] + ' ->' + b[2]);
  }
  console.log('score ratio  mean ' + mean(rs).toFixed(3) + '   min ' + Math.min(...rs).toFixed(2) + '   max ' + Math.max(...rs).toFixed(2));
  process.exit(0);
}

for (const skill of skills) {
  for (const mapId of ['chalk', 'room', 'fridge', 'glass']) {
    for (const shapeId of ['man', 'octo', 'star']) {
      if (only && only.indexOf(mapId + ':' + shapeId) < 0) continue;
      console.log('\n== ' + mapId + ' x ' + shapeId + '  [' + skill + ']');
      for (const ver of which) {
        const r = report(run(ver, shapeId, mapId, skill, N, dt));
        console.log('  ' + ver + '  hold ' + r.hold + '  CV' + r.holdCV + '  score ' + r.score + '  >=10s' + r.ge10 + ' >=15s' + r.ge15 + '  spot' + r.spot + '  stuck ' + r.n);
        console.log('      moves ' + r.moves + ' ' + r.hist + '  wait ' + r.wait + ' CV' + r.waitCV + '  drop ' + r.drop + '  durCV' + r.durCV + '  side ' + r.side);
        console.log('      ends: ' + r.ends + '   | ' + r.extra + '   | ' + r.sanity);
        console.log('      hold by quality: ' + r.byQ);
      }
    }
  }
}

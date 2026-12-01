/* 뷰 맞춤 계산 검사 — game/js/view.js 를 그대로 로드한다 (ach.js 와 같은 방식).
 *
 * 사용:  node tools/sim/view.js      전부 통과하면 exit 0, 하나라도 틀리면 exit 1
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const GAME = path.resolve(__dirname, '..', '..', 'game', 'js');
const sandbox = { console, Math };
sandbox.window = sandbox;
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(GAME, 'view.js'), 'utf8'), sandbox, { filename: 'view.js' });
const V = sandbox.ST.View;

let failed = 0, passed = 0;
function check(name, cond, detail) {
  if (cond) { passed++; return; }
  failed++;
  console.log('FAIL  ' + name + (detail !== undefined ? '   → ' + JSON.stringify(detail) : ''));
}
const near = (a, b) => Math.abs(a - b) < 0.01;

// ── fit ──
let f = V.fit(480, 800);
check('3:5 는 여백 없음', f.s === 1 && f.ox === 0 && f.oy === 0, f);
f = V.fit(360, 800);
check('긴 폰(360×800): 위아래로 더 보인다', near(f.s, 0.75) && f.ox === 0 && near(f.oy, 133.33), f);
f = V.fit(1025, 1145);
check('Fold2 펼침: 좌우로 더 보인다', near(f.s, 1.43125) && f.oy === 0 && near(f.ox, 118.08), f);
f = V.fit(1280, 720);
check('가로 화면', near(f.s, 0.9) && near(f.ox, 471.11) && f.oy === 0, f);

// ── bounds ──
let b = V.bounds({ ox: 10, oy: 0 });
check('bounds: ox 만큼 좌우로', b.x0 === -10 && b.y0 === 0 && b.x1 === 490 && b.y1 === 800, b);
b = V.bounds({});
check('bounds: ox/oy 없으면 480×800', b.x0 === 0 && b.y0 === 0 && b.x1 === 480 && b.y1 === 800, b);

// ── toVirtual ──
const view = V.fit(360, 800);
const rect = { left: 0, top: 0, width: 360, height: 800 };
let p = V.toVirtual(180, 400, rect, view);
check('화면 중앙 → 가상 중앙', near(p.x, 240) && near(p.y, 400), p);
p = V.toVirtual(0, 0, rect, view);
check('화면 왼쪽 위 → 가상 (0, −oy)', near(p.x, 0) && near(p.y, -133.33), p);
p = V.toVirtual(110, 50, { left: 10, top: 50, width: 480, height: 800 }, {});
check('캔버스 위치를 뺀다 (ox/oy 없음)', near(p.x, 100) && near(p.y, 0), p);

console.log(passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);

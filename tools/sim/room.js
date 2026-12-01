/* 방 면 좌표 검사 — game/js/view.js · room.js 를 그대로 로드한다.
 *
 * 사용:  node tools/sim/room.js      전부 통과하면 exit 0, 하나라도 틀리면 exit 1
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const GAME = path.resolve(__dirname, '..', '..', 'game', 'js');
const sandbox = { console, Math };
sandbox.window = sandbox;
vm.createContext(sandbox);
for (const f of ['view.js', 'room.js']) {
  vm.runInContext(fs.readFileSync(path.join(GAME, f), 'utf8'), sandbox, { filename: f });
}
const V = sandbox.ST.View, Room = sandbox.ST.Room;

let failed = 0, passed = 0;
function check(name, cond, detail) {
  if (cond) { passed++; return; }
  failed++;
  console.log('FAIL  ' + name + (detail !== undefined ? '   → ' + JSON.stringify(detail) : ''));
}
const near = (a, b) => Math.abs(a - b) < 0.01;
const at = (p, x, y) => near(p.x, x) && near(p.y, y);

// 인게임 벽 사각형 (physics.js wallRect 의 값)
const r = { x: 19.8, y: 85.6, w: 440.4, h: 375.8 };
const B = r.y + r.h; // 461.4

// ── 480×800: 지금 그림의 꼭짓점과 같아야 한다 ──
let room = Room.make(r, V.bounds({}));
let p = room.floor(0, 0);
check('바닥 (0,0) = 벽 왼쪽 밑, 축척 1', at(p, 19.8, B) && near(p.s, 1), p);
check('바닥 (1,1) = (540, 800)', at(room.floor(1, 1), 540, 800), room.floor(1, 1));
check('바닥 (0,1) = (−60, 800)', at(room.floor(0, 1), -60, 800), room.floor(0, 1));
check('바닥 v>1 은 800 아래로 이어진다', room.floor(0.5, 2).y > 800, room.floor(0.5, 2));
check('바닥은 가까울수록 크다', room.floor(0.5, 1).s > room.floor(0.5, 0.5).s && room.floor(0.5, 0.5).s > 1);
p = room.ceil(0, 0);
check('천장 (0,0) = 벽 왼쪽 위, 축척 1', at(p, 19.8, 85.6) && near(p.s, 1), p);
check('천장 (0,1) = (−60, −60)', at(room.ceil(0, 1), -60, -60), room.ceil(0, 1));
check('천장 (1,1) = (540, −60)', at(room.ceil(1, 1), 540, -60), room.ceil(1, 1));
p = room.sideL(0, 0);
check('왼벽 (0,0) = 벽 왼쪽 위, 축척 1', at(p, 19.8, 85.6) && near(p.s, 1), p);
check('왼벽 (1,1) = (−60, 800)', at(room.sideL(1, 1), -60, 800), room.sideL(1, 1));
check('오른벽 (1,0) = (540, −60)', at(room.sideR(1, 0), 540, -60), room.sideR(1, 0));
check('오른벽 (0,1) = 벽 오른쪽 밑', at(room.sideR(0, 1), 460.2, B), room.sideR(0, 1));
check('480×800: 연장 없음', room.vMax === 1 && room.tMaxCeil === 1 && room.tMaxSide === 1,
  [room.vMax, room.tMaxCeil, room.tMaxSide]);

// ── 긴 폰: 위아래로 더 덮는다 ──
room = Room.make(r, V.bounds(V.fit(360, 800)));
check('긴 폰: 바닥이 보이는 하단까지', room.floor(0.5, room.vMax).y >= 933.3, room.floor(0.5, room.vMax));
check('긴 폰: 천장이 보이는 상단까지', room.ceil(0.5, room.tMaxCeil).y <= -133.3, room.ceil(0.5, room.tMaxCeil));
check('긴 폰: 옆벽 이음선이 위아래 끝까지',
  room.sideL(room.tMaxSide, 0).y <= -133.3 && room.sideL(room.tMaxSide, 1).y >= 933.3,
  [room.sideL(room.tMaxSide, 0), room.sideL(room.tMaxSide, 1)]);

// ── 넓은 화면: 옆벽이 좌우 끝까지 ──
room = Room.make(r, V.bounds(V.fit(1280, 720)));
check('가로: 왼벽이 보이는 왼쪽 끝까지', room.sideL(room.tMaxSide, 0.5).x <= -471.1, room.sideL(room.tMaxSide, 0.5));
check('가로: 오른벽이 보이는 오른쪽 끝까지', room.sideR(room.tMaxSide, 0.5).x >= 951.1, room.sideR(room.tMaxSide, 0.5));
check('가로: 바닥·천장은 연장 없음', room.vMax === 1 && room.tMaxCeil === 1, [room.vMax, room.tMaxCeil]);

// ── 정사각: 뒤집히지 않는다 ──
room = Room.make(r, V.bounds(V.fit(800, 800)));
check('1:1: 매개값이 유한하고 1 이상',
  [room.vMax, room.tMaxCeil, room.tMaxSide].every((t) => isFinite(t) && t >= 1), [room.vMax, room.tMaxCeil, room.tMaxSide]);

console.log(passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);

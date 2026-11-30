/* itch 플레이 GIF 의 프레임을 게임 렌더러로 찍는다 (조준 → 던지기 → 부착 → 크롤).
 *
 * scenes.js 와 같은 방식: 게임 페이지(localhost:8123)에서 실행하고 save_server.py(8124)
 * 가 받는다. 프레임은 frame_NNN.png 로 tools/capture/.frames/ 에 쌓이고(커밋 안 함),
 * `python tools/capture/make_gif.py` 가 marketing/itchio/itch_play.gif 로 묶는다.
 *
 * 프레임은 한 번의 동기 루프에서 전부 그린다 — 중간에 await 가 끼면 게임의 rAF 루프가
 * 같은 상태를 한 번 더 밀어 버린다. 보내는 건 다 그린 뒤다.
 */
(async function captureGif() {
  const G = ST.Game, I = ST.Input;
  const cv = document.querySelector('canvas');
  const SAVE = 'http://localhost:8124/save?name=';
  const W = 360, H = 600;          // 가상 480×800 의 0.75배
  const FRAMES = 60, SUB = 5;      // GIF 한 장 = 게임 5틱(83ms) → 조준·비행은 실제 속도, 전체 4.8초
  const AIM = 10;                  // 조준 프레임 수
  const CRAWL_X = 2;               // 부착 후 배속
  const frames = [], states = [];

  cv.width = W; cv.height = H;
  ST.view.scale = W / 480;
  ST.Modes.startPractice('man', 'room', 5);
  G.banner = null; G.hintT = 0; G._ghostOn = false;
  ST.FX.clear();
  G.toyScreen = { x: 246, y: 552 };
  const sweet = G.gaugeBand.sweet;

  function shot() {
    ST.FX.shakeX = ST.FX.shakeY = 0;   // 흔들림은 프레임 전체를 바꿔 용량만 키운다
    G.render();
    frames.push(cv.toDataURL('image/png'));
    states.push(G.state);
  }
  function tick() { G.update(1 / 60); ST.FX.update(1 / 60); }

  for (let f = 0; f < FRAMES; f++) {
    if (f < AIM) {
      // 잡고 세기를 올리는 중: 게이지 니들이 초록 존으로 올라가고 궤적이 벽에 닿는다
      const k = Math.min(1, f / (AIM - 3));
      const s = sweet * (0.55 + 0.45 * k);
      I.holding = true; I.spinCharge = 0; I.spinVel = 0;
      I.liveFlick = { vx: 0.04, vy: -s }; I.liveSpeed = s;
      for (let i = 0; i < SUB; i++) tick();
    } else if (f === AIM) {
      I.holding = false;
      I.liveFlick = { vx: 0, vy: 0 }; I.liveSpeed = 0;
      I.enable();
      I.onThrow({ vx: 0.04, vy: -sweet }, { vel: 0 });
      for (let i = 0; i < SUB; i++) tick();
    } else {
      // 붙은 뒤는 2배속 — 제 속도로는 4초 안에 매달려만 있고 구르는 데까지 못 간다
      const n = G.state === 'fly' ? SUB : SUB * CRAWL_X;
      for (let i = 0; i < n; i++) tick();
    }
    G.banner = null; G.hintT = 0; G._ghostOn = false;
    shot();
  }

  const log = [];
  for (let i = 0; i < frames.length; i++) {
    const name = 'frame_' + String(i).padStart(3, '0') + '.png';
    const r = await fetch(SAVE + name, { method: 'POST', body: frames[i] });
    if (i === 0 || i === frames.length - 1) log.push(name + ': ' + (await r.text()));
  }
  log.push('states: ' + states.filter((s, i) => s !== states[i - 1]).join(' > '));

  window.dispatchEvent(new Event('resize'));
  ST.Modes.toTitle && ST.Modes.toTitle();
  window.__gifLog = log;
  return log;
})();

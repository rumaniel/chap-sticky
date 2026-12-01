/* itch 플레이 GIF 의 프레임을 게임 렌더러로 찍는다 (조준 → 던지기 → 부착 → 크롤).
 *
 * scenes.js 와 같은 방식: 게임 페이지(localhost:8123)에서 실행하고 save_server.py(8124)
 * 가 받는다. 프레임은 frame_<lang>_NNN.png 로 tools/capture/.frames/ 에 쌓이고(커밋 안 함),
 * `python tools/capture/make_gif.py` 가 marketing/itchio/<lang>/itch_play.gif 로 묶는다.
 * HUD 에 글자가 있어 en · ko 두 벌을 찍는다.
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
  const log = [];

  function record() {
    const frames = [], states = [];
    cv.width = W; cv.height = H;
    ST.view.scale = W / 480;
    ST.view.ox = ST.view.oy = 0; ST.view.locked = true; // 창 크기와 무관하게 480×800 만 찍는다 (main.js resize 가 건드리지 않게)
    ST.Modes.startPractice('man', 'room', 5);
    G.banner = null; G.hintT = 0; G._ghostOn = false;
    ST.FX.clear();
    G.toyScreen = { x: 246, y: 552 };
    const sweet = G.gaugeBand.sweet;
    const tick = () => { G.update(1 / 60); ST.FX.update(1 / 60); };

    for (let f = 0; f < FRAMES; f++) {
      let n = SUB;
      if (f < AIM) {
        // 잡고 세기를 올리는 중: 게이지 니들이 초록 존으로 올라가고 궤적이 벽에 닿는다
        const k = Math.min(1, f / (AIM - 3));
        const s = sweet * (0.55 + 0.45 * k);
        I.holding = true; I.spinCharge = 0; I.spinVel = 0;
        I.liveFlick = { vx: 0.04, vy: -s }; I.liveSpeed = s;
      } else if (f === AIM) {
        I.holding = false;
        I.liveFlick = { vx: 0, vy: 0 }; I.liveSpeed = 0;
        I.enable();
        I.onThrow({ vx: 0.04, vy: -sweet }, { vel: 0 });
      } else if (G.state !== 'fly') {
        n = SUB * CRAWL_X;   // 붙은 뒤는 2배속 — 제 속도로는 4초 안에 매달려만 있고 구르는 데까지 못 간다
      }
      for (let i = 0; i < n; i++) tick();
      G.banner = null; G.hintT = 0; G._ghostOn = false;
      ST.FX.shakeX = ST.FX.shakeY = 0;   // 흔들림은 프레임 전체를 바꿔 용량만 키운다
      G.render();
      frames.push(cv.toDataURL('image/png'));
      states.push(G.state);
    }
    ST.Modes.toTitle && ST.Modes.toTitle();
    return { frames, states };
  }

  const lang0 = ST.I18N.lang;
  for (const lang of ['en', 'ko']) {
    ST.I18N.setLang(lang);
    const { frames, states } = record();
    for (let i = 0; i < frames.length; i++) {
      const name = 'frame_' + lang + '_' + String(i).padStart(3, '0') + '.png';
      const r = await fetch(SAVE + name, { method: 'POST', body: frames[i] });
      if (i === frames.length - 1) log.push(name + ': ' + (await r.text()));
    }
    log.push(lang + ' states: ' + states.filter((s, i) => s !== states[i - 1]).join(' > '));
  }
  ST.I18N.setLang(lang0);

  ST.view.locked = false; window.dispatchEvent(new Event('resize'));
  window.__gifLog = log;
  return log;
})();

/* 스토어 스크린샷 5장을 게임 자신의 렌더러로 찍는다.
 *
 * 게임은 에셋 파일이 0개라 스크린샷도 "찍는" 게 아니라 "렌더"한다. 이 파일은 게임
 * 페이지(localhost:8123)의 콘솔/디버거에 통째로 붙여 넣어 실행한다. 저장은
 * tools/capture/save_server.py(8124) 가 받는다.
 *
 *   python -m http.server 8123 --directory game      (또는 .claude/launch.json 의 sticky-toss)
 *   python tools/capture/save_server.py
 *   브라우저에서 이 파일 내용을 실행 → marketing/itchio/{en,ko}/itch_s*.png 갱신
 *   python tools/gen_play_assets.py                   (→ marketing/googleplay/{en,ko}/play_s*.png)
 *
 * 캔버스를 960×1600(가상 480×800 의 2배)으로 잡고 ST.view.scale=2 로 렌더한다.
 * 벽 캐시가 캔버스 해상도로 만들어지므로 setup() 전에 크기를 바꿔야 선명하다.
 */
(async function captureAll() {
  const G = ST.Game, I = ST.Input, T = ST.Physics.TUNE;
  const cv = document.querySelector('canvas');
  const SAVE = 'http://localhost:8124/save?name=';
  const log = [];
  let LANG = '';

  function bigCanvas() {
    cv.width = 960; cv.height = 1600;
    ST.view.scale = 2;
    ST.view.ox = ST.view.oy = 0; ST.view.locked = true; // 창 크기와 무관하게 480×800 만 찍는다 (main.js resize 가 건드리지 않게)
  }
  function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }
  function step(n) { for (let i = 0; i < n; i++) G.update(1 / 60); }
  async function save(name) {
    ST.FX.shakeX = ST.FX.shakeY = 0;
    G.render();
    const r = await fetch(SAVE + name + '&lang=' + LANG, { method: 'POST', body: cv.toDataURL('image/png') });
    log.push(LANG + '/' + name + ': ' + (await r.text()));
  }
  function clean() {
    G.banner = null;
    G.hintT = 0;
    G._ghostOn = false;
    // 파티클은 메인 루프(FX.update)가 움직인다. 여기서는 G.update 만 돌리므로 착탄점에
    // 그대로 쌓여 찐득이 얼굴을 가린다 — 찍기 전에 비운다.
    ST.FX.clear();
  }
  function throwAt(speed, angDeg, relX, relY) {
    G.toyScreen = { x: relX || 240, y: relY || 560 };
    I.enable();
    const a = ((angDeg || 0) * Math.PI) / 180;
    I.onThrow({ vx: speed * Math.sin(a), vy: -speed * Math.cos(a) }, { vel: 0 });
    let f = 0;
    while (G.state === 'fly' && f < 400) { G.update(1 / 60); f++; }
    return G.state;
  }

  // HUD·배너에 글자가 있어 언어마다 한 벌씩 찍는다 (marketing/itchio/en · ko)
  const lang0 = ST.I18N.lang;
  for (LANG of ['en', 'ko']) {
  ST.I18N.setLang(LANG);
  bigCanvas();

  // ── s1 조준: 잡고 있는 상태 — 궤적 점선 + 파워 게이지 니들 ──
  ST.Modes.startPractice('man', 'room', 5);
  clean();
  G.toyScreen = { x: 252, y: 548 };
  I.holding = true; I.liveSpeed = 1.32; I.liveFlick = { vx: 0.1, vy: -1.3 }; I.spinCharge = 0; I.spinVel = 0;
  step(6);
  await save('itch_s1_aim.png');

  // ── s3 커브볼 모드: 스핀 장전 — 셰브런 게이지 + 휜 화살표 ──
  I.spinCharge = 9; I.spinVel = 19; I._lastSpinAt = performance.now();
  for (let i = 0; i < 45; i++) { I.spinVel = 19; I._lastSpinAt = performance.now(); G.update(1 / 60); }
  await save('itch_s3_curve.png');
  I.holding = false; I.spinCharge = 0; I.spinVel = 0;

  // ── s2 크롤 버티기: 칠판, sweet 로 던져 붙인 뒤 3.5초 ──
  ST.Modes.startPractice('man', 'chalk', 5);
  clean();
  if (throwAt(G.gaugeBand.sweet, 0, 240, 560) === 'stuck') step(210);
  clean();
  await save('itch_s2_crawl.png');

  // ── s5 유리창: 우상 판유리 쪽으로 살살 — 붙을 때까지 후보 몇 개 ──
  ST.Modes.startPractice('man', 'glass', 5);
  clean();
  const B5 = G.gaugeBand;
  const tries = [[B5.sweet * 1.02, 10, 250, 520], [B5.sweet * 1.05, 14, 260, 510], [B5.sweet, 6, 245, 530], [B5.sweet * 1.08, 12, 255, 500]];
  for (const t of tries) {
    if (throwAt(t[0], t[1], t[2], t[3]) === 'stuck') break;
    ST.Modes.startPractice('man', 'glass', 5); clean();
  }
  if (G.state === 'stuck') step(80);
  clean();
  await save('itch_s5_glass.png');

  // ── s4 파티 동시 크롤: 4인, 착지까지만 던지고 라운드 끝에 전원 동시 크롤 ──
  ST.Modes.startParty(4, 'man', 'room', 1, true);
  // 턴 전환은 게임 루프(rAF)와 setTimeout 이 같이 민다. 브라우저 창이 가려져 있으면
  // rAF 가 멈춰 영영 안 넘어가므로, 기다리는 동안 update 를 직접 돌린다.
  async function until(cond, maxMs) {
    for (let w = 0; w < maxMs / 25 && !cond(); w++) { G.update(1 / 60); await sleep(25); }
    return cond();
  }
  for (let p = 0; p < 4; p++) {
    await until(() => G.state === 'aim' && ST.Modes.session.cur === p, 4000);
    clean();
    const B = G.gaugeBand;
    throwAt(B.sweet * (0.96 + p * 0.03), -15 + p * 10, 215 + p * 16, 550);
  }
  if (!(await until(() => G.state === 'simul', 5000))) log.push('s4: 동시 크롤에 못 들어갔다 (state=' + G.state + ')');
  step(150);
  clean();
  await save('itch_s4_party.png');
  ST.Modes.toTitle && ST.Modes.toTitle();
  }
  ST.I18N.setLang(lang0);

  // 원래 크기로
  ST.view.locked = false; window.dispatchEvent(new Event('resize'));
  ST.Modes.toTitle && ST.Modes.toTitle();
  window.__scenesLog = log;
  return log;
})();

/* 세로 트레일러(1080×1920, 30fps)의 프레임과 소리를 게임 자신으로 만든다.
 *
 * scenes.js 와 같은 방식: 게임 페이지(localhost:8123)를 **새로 고친 직후** 실행하고
 * save_server.py(8124) 가 받는다. 프레임은 tframe_NNNN.jpg, 소리는 trailer.wav 로
 * tools/capture/.frames/trailer_<lang>/ 에 쌓이고(커밋 안 함), `python tools/capture/make_trailer.py`
 * 가 ffmpeg 로 묶는다.
 *
 * 화면: 게임 캔버스(3:5)를 1080×1800 으로 그려 9:16 프레임 가운데에 앉히고, 위아래 60px 은
 * 실제 폰에서 보이는 대로 방의 천장·바닥색으로 채운다. 자막은 그 위에 ST.Art 로 얹는다.
 *
 * 소리: 찍는 동안 ST.Audio.play 를 가로채 (이름, 영상 시각) 만 적어 두고, 끝난 뒤
 * OfflineAudioContext 로 게임의 신스를 그 시각에 다시 울려 한 번에 렌더한다. audio.js 는
 * `new AudioContext()` 와 `ctx.currentTime` 만 쓰므로, currentTime 을 우리가 정하는 프록시를
 * 끼우면 코드를 안 고치고도 원하는 시각에 예약할 수 있다. 그래서 오디오가 아직 한 번도
 * 켜지지 않은 페이지여야 한다 (새로 고친 뒤 화면을 누르지 말 것).
 *
 * 게임 시간은 우리가 민다: 게임의 rAF 루프가 같은 상태를 한 번 더 밀지 못하게 찍는 동안
 * Game.update · FX.update 를 빈 함수로 바꿔 두고 원본을 직접 부른다.
 */
(async function captureTrailer() {
  const LANG = 'en';
  const G = ST.Game, I = ST.Input, A = ST.Art, C = A.C;
  const cv = document.querySelector('canvas');
  const SAVE = 'http://localhost:8124/save?lang=' + LANG + '&name=';
  const FPS = 30, W = 1080, H = 1920, GW = 1080, GH = 1800, GY = (H - GH) / 2;
  const SKY = ['#45bff5', '#35b1ec'];
  const log = [], events = [];
  let n = 0;                                   // 지금까지 보낸 프레임 수

  const out = document.createElement('canvas');
  out.width = W; out.height = H;
  const o = out.getContext('2d');

  // ── 게임 시간·소리를 우리 손에 ──────────────────────────────────────────
  const gUpdate = G.update.bind(G), fUpdate = ST.FX.update.bind(ST.FX);
  const play0 = ST.Audio.play, swish0 = ST.Audio.sfx.swish;
  G.update = function () {};
  ST.FX.update = function () {};
  ST.Audio.play = (name) => { events.push([name, n / FPS]); };
  const tick = (k) => { for (let i = 0; i < k; i++) { gUpdate(1 / 60); fUpdate(1 / 60); } };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  async function until(cond, maxMs) {
    for (let w = 0; w < maxMs / 25 && !cond(); w++) { tick(1); await sleep(25); }
    return cond();
  }
  const lang0 = ST.I18N.lang;
  ST.I18N.setLang(LANG);
  cv.width = GW; cv.height = GH;
  ST.view.scale = GW / 480;

  function clean() { G.banner = null; G.hintT = 0; G._ghostOn = false; }

  // ── 그리기 ────────────────────────────────────────────────────────────
  async function push() {
    const name = 'tframe_' + String(n).padStart(4, '0') + '.jpg';
    await fetch(SAVE + name, { method: 'POST', body: out.toDataURL('image/jpeg', 0.93) });
    n++;
  }
  /* 자막: 아래 1/5 지점에 톡 튀어나온다. age = 이 자막이 뜬 뒤 지난 프레임 */
  function caption(s, age) {
    if (!s) return;
    const k = Math.min(1, age / 7);
    const sc = k < 1 ? 0.5 + 0.7 * k : 1 + 0.2 * Math.max(0, 1 - (age - 7) / 5);
    o.save();
    o.translate(W / 2, 1640);
    o.rotate(-0.045);
    o.scale(sc, sc);
    o.font = A.font(124);
    const size = Math.min(124, Math.floor((124 * 900) / o.measureText(s).width));   // 긴 문구는 폭 900 에 맞춘다
    A.text(o, s, 0, 12, { size, fill: C.ink, ink: C.ink, lw: size * 0.36 });      // 아래로 밀린 두께
    A.text(o, s, 0, 0, { size, fill: C.yellow, ink: C.ink, lw: size * 0.24 });
    o.restore();
  }
  function gameFrame(text, age) {
    clean();
    G.render();
    const sc = G.map.scene;
    o.fillStyle = sc.ceil; o.fillRect(0, 0, W, H / 2);
    o.fillStyle = sc.floor[1]; o.fillRect(0, H / 2, W, H / 2);
    o.drawImage(cv, 0, GY);
    caption(text, age);
  }
  function sunburst(cx, cy, glowR) {
    o.fillStyle = SKY[0]; o.fillRect(0, 0, W, H);
    o.fillStyle = SKY[1];
    const R = Math.hypot(W, H);
    for (let i = 0; i < 18; i++) {
      const a = ((i * 20 + 10) * Math.PI) / 180;
      o.beginPath(); o.moveTo(cx, cy); o.arc(cx, cy, R, a, a + Math.PI / 18); o.closePath(); o.fill();
    }
    const g = o.createRadialGradient(cx, cy, 0, cx, cy, glowR);
    g.addColorStop(0, 'rgba(255,255,255,0.5)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    o.fillStyle = g; o.fillRect(0, 0, W, H);
  }
  function toy(id, x, y, S, rot, t, mood) {
    o.save(); o.translate(x, y); o.rotate(rot);
    ST.Shapes.get(id).draw(o, S, { mood: mood || 'excited', t, wob: 0.5 });
    o.restore();
  }
  /* 로고 카드. withTag = 끝 카드 (태그라인 + 찐득이 3종) */
  const logo = ST.UI.logoLayer(4);             // 1600×920
  async function card(frames, withTag) {
    for (let f = 0; f < frames; f++) {
      const t = f / FPS;
      sunburst(540, 760, 1000);
      const k = Math.min(1, f / 9);
      const sc = k < 1 ? 0.3 + 0.85 * k : 1 + 0.15 * Math.max(0, 1 - (f - 9) / 6);
      o.save(); o.translate(540, 660); o.scale(sc, sc);
      o.drawImage(logo, -520, -330, 1040, 598);
      o.restore();
      [[150, 300, 30, 0], [930, 380, 26, 1.7], [900, 900, 20, 3.1], [170, 880, 20, 4.4]].forEach(([x, y, s, ph]) => {
        A.icon(o, 'star', x, y, s * (1 + 0.18 * Math.sin(t * 6 + ph)));
      });
      const bob = Math.sin(t * 5) * 14;
      o.fillStyle = 'rgba(24,84,140,0.28)';
      o.beginPath(); o.ellipse(540, 1600, (withTag ? 420 : 210) - bob, 24, 0, 0, Math.PI * 2); o.fill();
      if (withTag) {
        const tag = ST.I18N.t('tagline');
        o.font = A.font(52);
        const tw = o.measureText(tag).width + 110;
        A.pill(o, 540 - tw / 2, 1010, tw, 100, { fill: C.cream, lip: 10, lw: 6 });
        A.text(o, tag, 540, 1080, { size: 52, fill: C.ink, ink: null });
        toy('octo', 215, 1420 - bob * 0.6, 120, -0.2, t * 3, 'happy');
        toy('star', 865, 1410 + bob * 0.6, 130, 0.22, t * 3, 'happy');
      }
      toy('man', 540, 1360 + bob, withTag ? 185 : 215, Math.sin(t * 3.2) * 0.1, t * 3);
      await push();
    }
  }

  // ── 던지기 도우미 ─────────────────────────────────────────────────────
  function doThrow(speed, angDeg, spinVel) {
    I.holding = false; I.spinCharge = 0; I.spinVel = 0;
    I.liveFlick = { vx: 0, vy: 0 }; I.liveSpeed = 0;
    I.enable();
    const a = (angDeg * Math.PI) / 180;
    I.onThrow({ vx: speed * Math.sin(a), vy: -speed * Math.cos(a) }, { vel: spinVel || 0 });
  }
  /* 화면 없이 던져 보고 붙는 조합을 찾는다. 찾으면 그 붙은 상태로 돌아온다 */
  function findStick(shape, map, tries) {
    for (const [k, ang, spin, x, y] of tries) {
      ST.Modes.startPractice(shape, map, 5);
      clean();
      G.toyScreen = { x: x || 240, y: y || 552 };
      doThrow(G.gaugeBand.sweet * k, ang, spin);
      for (let f = 0; f < 400 && G.state === 'fly'; f++) tick(1);
      if (G.state === 'stuck') return [k, ang, spin, x, y];
    }
    return null;
  }
  const GRID = [];
  for (const k of [1, 1.03, 0.97, 1.06, 0.94]) for (const ang of [0, 6, -6, 12, -12]) GRID.push([k, ang, 0, 240, 552]);

  // ════ 1. 로고 ════
  await card(72, false);

  // ════ 2. 던지기 → 버티기 (거실) ════
  ST.Modes.startPractice('man', 'room', 5);
  clean(); ST.FX.clear();
  G.toyScreen = { x: 246, y: 552 };
  {
    const sweet = G.gaugeBand.sweet;
    let text = 'Flick it!', t0 = n, stuckAt = -1;
    for (let f = 0; f < 225; f++) {
      if (f < 36) {                              // 잡고 세기를 올린다
        const k = Math.min(1, f / 28);
        const s = sweet * (0.5 + 0.5 * k);
        I.holding = true; I.spinCharge = 0; I.spinVel = 0;
        I.liveFlick = { vx: 0.04, vy: -s }; I.liveSpeed = s;
        tick(2);
      } else if (f === 36) {
        doThrow(sweet, 1.8, 0);
        tick(2);
      } else {
        tick(G.state === 'fly' ? 2 : 4);         // 붙은 뒤는 2배속
      }
      if (stuckAt < 0 && G.state === 'stuck') { stuckAt = f; text = 'Hang on!'; t0 = n; }
      if (G.state === 'done') break;             // 떨어져 끝났으면 여기서 자른다
      gameFrame(text, n - t0);
      await push();
    }
    log.push('s2 stuckAt=' + stuckAt + ' end=' + G.state);
  }
  ST.Modes.toTitle(); await sleep(600);

  // ════ 3. 커브볼 (칠판) ════
  {
    const tries = [];
    for (const k of [1.02, 1, 1.05, 0.98, 1.08]) for (const ang of [-16, -12, -20, -8, -24]) tries.push([k, ang, 15, 300, 552]);
    const hit = findStick('man', 'chalk', tries);
    ST.Modes.toTitle(); await sleep(600);
    if (!hit) log.push('s3: 붙는 커브 조합을 못 찾았다');
    const [k, ang, spin, x, y] = hit || [1, -12, 15, 300, 552];
    ST.Modes.startPractice('man', 'chalk', 5);
    clean(); ST.FX.clear();
    G.toyScreen = { x, y };
    const t0 = n;
    for (let f = 0; f < 135; f++) {
      if (f < 48) {                              // 잡고 빙글빙글
        I.holding = true; I.liveFlick = { vx: 0, vy: -0.9 }; I.liveSpeed = 0.9;
        for (let i = 0; i < 2; i++) { I.spinCharge = 9; I.spinVel = 19; I._lastSpinAt = performance.now(); tick(1); }
        if (f % 4 === 0) events.push(['swish', n / FPS]);
      } else if (f === 48) {
        doThrow(G.gaugeBand.sweet * k, ang, spin);
        tick(2);
      } else {
        tick(G.state === 'fly' ? 2 : 4);
      }
      if (G.state === 'done') break;
      gameFrame('Curve it!', n - t0);
      await push();
    }
    log.push('s3 ' + JSON.stringify(hit) + ' end=' + G.state);
  }
  ST.Modes.toTitle(); await sleep(600);

  // ════ 4. 벽 4종 · 모형 3종 (빠른 컷) ════
  {
    const t0 = n;
    for (const [shape, map] of [['octo', 'glass'], ['star', 'fridge'], ['octo', 'chalk'], ['star', 'room']]) {
      const hit = findStick(shape, map, GRID);
      if (!hit) { log.push('s4: ' + shape + '/' + map + ' 붙는 조합 없음 — 건너뜀'); ST.Modes.toTitle(); await sleep(600); continue; }
      ST.FX.clear();
      tick(50);
      for (let f = 0; f < 30 && G.state === 'stuck'; f++) {
        tick(4);
        gameFrame('4 walls, 3 toys', n - t0);
        await push();
      }
      log.push('s4 ' + shape + '/' + map + ' ' + JSON.stringify(hit) + ' end=' + G.state);
      ST.Modes.toTitle(); await sleep(600);
    }
  }

  // ════ 5. 파티 동시 크롤 ════
  {
    ST.Modes.startParty(4, 'man', 'room', 1, true);
    for (let p = 0; p < 4; p++) {
      await until(() => G.state === 'aim' && ST.Modes.session.cur === p, 4000);
      clean();
      G.toyScreen = { x: 215 + p * 16, y: 550 };
      doThrow(G.gaugeBand.sweet * (0.96 + p * 0.03), -15 + p * 10, 0);
      for (let f = 0; f < 400 && G.state === 'fly'; f++) tick(1);
    }
    const ok = await until(() => G.state === 'simul', 5000);
    if (!ok) log.push('s5: 동시 크롤에 못 들어갔다 (state=' + G.state + ')');
    ST.FX.clear();
    const t0 = n;
    for (let f = 0; f < 105 && G.state === 'simul'; f++) {
      tick(4);
      gameFrame('Party for 2–8', n - t0);
      await push();
    }
    log.push('s5 end=' + G.state);
  }
  ST.Modes.toTitle(); await sleep(600);

  // ════ 6. 끝 카드 ════
  await card(75, true);

  // ── 소리: 적어 둔 시각에 게임 신스를 다시 울려 한 번에 렌더 ────────────────
  const dur = n / FPS, SR = 44100;
  G.update = gUpdate; ST.FX.update = fUpdate; ST.Audio.play = play0;
  let wavNote = '';
  {
    const off = new OfflineAudioContext(2, Math.ceil(dur * SR), SR);
    let vt = 0, made = false;
    const proxy = new Proxy(off, {
      get(t, p) {
        if (p === 'currentTime') return vt;
        if (p === 'state') return 'running';
        if (p === 'suspend' || p === 'resume') return () => Promise.resolve();
        const v = t[p];
        return typeof v === 'function' ? v.bind(t) : v;
      },
    });
    const AC0 = window.AudioContext;
    window.AudioContext = function () { made = true; return proxy; };
    if (ST.Audio.muted) ST.Audio.toggleMute();
    for (let t = 0; t < dur; t += 2.4) { vt = t; ST.Audio.unlock(); ST.Audio.suspend(); }   // 배경음 한 마디씩
    window.AudioContext = AC0;
    if (!made) {
      wavNote = '소리 없음: 오디오가 이미 켜진 페이지다. 새로 고친 뒤 화면을 누르지 말고 다시 실행할 것';
    } else {
      for (const [name, t] of events) {
        vt = t;
        if (name === 'swish') swish0(0.3); else ST.Audio.play(name);
      }
      const buf = await off.startRendering();
      const L = buf.getChannelData(0), R = buf.getChannelData(1), N = buf.length;
      const fade = Math.floor(SR * 0.6);
      const pcm = new Int16Array(N * 2);
      let peak = 1e-6;
      for (let i = 0; i < N; i++) peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
      const norm = 0.89 / peak;                                // 최대치를 -1dBFS 에 맞춘다 (고정 배율은 효과음이 겹칠 때 찢어진다)
      for (let i = 0; i < N; i++) {
        const g = (i > N - fade ? (N - i) / fade : 1) * norm;  // 끝 0.6초 페이드
        pcm[i * 2] = Math.max(-32768, Math.min(32767, L[i] * g * 32767));
        pcm[i * 2 + 1] = Math.max(-32768, Math.min(32767, R[i] * g * 32767));
      }
      const head = new DataView(new ArrayBuffer(44));
      const str = (off0, s) => { for (let i = 0; i < s.length; i++) head.setUint8(off0 + i, s.charCodeAt(i)); };
      str(0, 'RIFF'); head.setUint32(4, 36 + pcm.byteLength, true); str(8, 'WAVEfmt ');
      head.setUint32(16, 16, true); head.setUint16(20, 1, true); head.setUint16(22, 2, true);
      head.setUint32(24, SR, true); head.setUint32(28, SR * 4, true); head.setUint16(32, 4, true); head.setUint16(34, 16, true);
      str(36, 'data'); head.setUint32(40, pcm.byteLength, true);
      const url = await new Promise((res) => {
        const fr = new FileReader();
        fr.onload = () => res(fr.result);
        fr.readAsDataURL(new Blob([head, pcm], { type: 'audio/wav' }));
      });
      const r = await fetch(SAVE + 'trailer.wav', { method: 'POST', body: url });
      wavNote = await r.text();
    }
  }

  ST.I18N.setLang(lang0);
  window.dispatchEvent(new Event('resize'));
  log.push('frames=' + n + ' (' + dur.toFixed(1) + 's), sound events=' + events.length + ', wav: ' + wavNote);
  log.push('이 페이지의 게임 소리는 새로 고칠 때까지 나지 않는다 (오디오가 오프라인 렌더에 묶였다)');
  window.__trailerLog = log;
  return log;
})();

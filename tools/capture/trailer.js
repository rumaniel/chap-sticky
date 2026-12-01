/* 세로 트레일러(1080×1920, 30fps, 31초)의 프레임과 소리를 게임 자신으로 만든다.
 *
 * scenes.js 와 같은 방식: 게임 페이지(localhost:8123)를 **새로 고친 직후** 실행하고
 * save_server.py(8124) 가 받는다. 프레임은 tframe_NNNN.jpg, 소리는 trailer.wav 로
 * tools/capture/.frames/trailer_<lang>/ 에 쌓이고(커밋 안 함), `python tools/capture/make_trailer.py`
 * 가 ffmpeg 로 묶는다.
 *
 * 구성은 "게임 화면 녹화"가 아니라 연출 장면 + 짧은 플레이 컷이다:
 *   · 연출 장면(콜드 오픈, 문구 카드, 모형·벽 소개, 끝 카드)은 ST.Shapes · ST.Art 로 직접 그린다
 *   · 플레이 컷은 게임 렌더러가 그린 캔버스를 카메라(줌·추적·펀치인)로 잘라 얹는다.
 *     착탄 순간은 슬로모션 + 섬광 + 터지는 글자
 *   · 컷 길이는 전부 15프레임(= 120bpm 한 박)의 배수다. 소리의 박(쿵·틱)에 컷이 맞는다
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
  // 실행 전에 window.__trailerLang = 'ko' · window.__trailerMusic = 'A' 로 바꿀 수 있다
  const LANG = window.__trailerLang === 'ko' ? 'ko' : 'en';
  // 음악: 'A' = 게임 배경음(잔잔한 코드 루프) + 효과음으로 짠 박, 'B' = 트레일러용 신나는 판 (upbeat())
  const MUSIC = window.__trailerMusic === 'A' ? 'A' : 'B';
  const TXT = {
    en: { flick: 'FLICK IT!', hang: 'HANG ON!', curve: 'CURVE IT!', party: 'PARTY TIME!', splat: 'SPLAT!',
          tagFlick: 'Grab & flick', tagCurve: 'Spin for a curveball', tagParty: '2–8 players, one phone',
          toys: '3 TOYS', walls: '4 WALLS', badges: ['FREE', 'NO ADS', 'OFFLINE'] },
    ko: { flick: '던져라!', hang: '버텨라!', curve: '휘어라!', party: '파티 타임!', splat: '찹!',
          tagFlick: '잡고 튕기기', tagCurve: '돌리면 커브볼', tagParty: '한 기기로 2~8명',
          toys: '모형 3종', walls: '벽 4종', badges: ['무료', '광고 없음', '오프라인'] },
  }[LANG];

  const G = ST.Game, I = ST.Input, A = ST.Art, C = A.C, P = ST.Physics;
  const cv = document.querySelector('canvas');
  const SAVE = 'http://localhost:8124/save?lang=' + LANG + '&name=';
  const FPS = 30, BEAT = 15, W = 1080, H = 1920, GW = 1080, GH = 1800, GY = (H - GH) / 2, VS = GW / 480;
  const SKY = ['#45bff5', '#35b1ec'];
  const log = [], events = [];
  let n = 0;                                   // 지금까지 보낸 프레임 수

  const out = document.createElement('canvas');
  out.width = W; out.height = H;
  const o = out.getContext('2d');

  // ── 게임 시간·소리를 우리 손에 ──────────────────────────────────────────
  const gUpdate = G.update.bind(G), fUpdate = ST.FX.update.bind(ST.FX);
  const play0 = ST.Audio.play, swish0 = ST.Audio.sfx.swish, next0 = ST.Modes._maybeNext;
  G.update = function () {};
  ST.FX.update = function () {};
  let rec = true;                              // false 인 동안(화면 없이 던져 보는 중)은 소리를 적지 않는다
  ST.Audio.play = (name) => { if (rec) events.push([name, n / FPS]); };
  const sfx = (name, dt) => events.push([name, n / FPS + (dt || 0)]);
  const tick = (k) => { for (let i = 0; i < k; i++) { gUpdate(1 / 60); fUpdate(1 / 60); } };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  async function until(cond, maxMs) {
    for (let w = 0; w < maxMs / 25 && !cond(); w++) { tick(1); await sleep(25); }
    return cond();
  }
  /* 연습 컷에서는 던지기가 끝나도 다음 턴으로 넘어가지 않게 한다 (찍는 중에 장면이 리셋된다) */
  const holdTurns = (on) => { ST.Modes._maybeNext = on ? function () {} : next0; };
  const lang0 = ST.I18N.lang;
  ST.I18N.setLang(LANG);
  cv.width = GW; cv.height = GH;
  ST.view.scale = VS;
  ST.view.ox = ST.view.oy = 0; ST.view.locked = true; // 창 크기와 무관하게 480×800 만 찍는다 (main.js resize 가 건드리지 않게)

  // ── 수학 ──────────────────────────────────────────────────────────────
  const c01 = (t) => Math.max(0, Math.min(1, t));
  const lerp = (a, b, t) => a + (b - a) * t;
  const outCubic = (t) => 1 - Math.pow(1 - c01(t), 3);
  const inCubic = (t) => Math.pow(c01(t), 3);
  const outBack = (t) => { t = c01(t); const c = 1.70158; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };

  // ── 그리기 부품 ────────────────────────────────────────────────────────
  async function push() {
    const name = 'tframe_' + String(n).padStart(4, '0') + '.jpg';
    await fetch(SAVE + name, { method: 'POST', body: out.toDataURL('image/jpeg', 0.93) });
    n++;
  }
  function sunburst(cx, cy, rot, cols, glowR) {
    o.fillStyle = cols[0]; o.fillRect(0, 0, W, H);
    o.fillStyle = cols[1];
    const R = Math.hypot(W, H);
    for (let i = 0; i < 18; i++) {
      const a = rot + ((i * 20) * Math.PI) / 180;
      o.beginPath(); o.moveTo(cx, cy); o.arc(cx, cy, R, a, a + Math.PI / 18); o.closePath(); o.fill();
    }
    if (glowR) {
      const g = o.createRadialGradient(cx, cy, 0, cx, cy, glowR);
      g.addColorStop(0, 'rgba(255,255,255,0.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      o.fillStyle = g; o.fillRect(0, 0, W, H);
    }
  }
  function stripes(a, b, off) {                 // 흐르는 사선 줄무늬
    o.fillStyle = a; o.fillRect(0, 0, W, H);
    o.fillStyle = b;
    for (let x = -H - 240 + (off % 240); x < W + 240; x += 240) {
      o.beginPath(); o.moveTo(x, H); o.lineTo(x + 120, H); o.lineTo(x + 120 + H * 0.5, 0); o.lineTo(x + H * 0.5, 0); o.closePath(); o.fill();
    }
  }
  function toy(id, x, y, S, rot, opt) {
    o.save(); o.translate(x, y); o.rotate(rot || 0);
    ST.Shapes.get(id).draw(o, S, Object.assign({ mood: 'excited', t: n / 10, wob: 0.5 }, opt || {}));
    o.restore();
  }
  function shadow(x, y, rx, ry) {
    o.fillStyle = 'rgba(24,84,140,0.26)';
    o.beginPath(); o.ellipse(x, y, Math.max(1, rx), ry, 0, 0, Math.PI * 2); o.fill();
  }
  /* 쾅 하고 꽂히는 글자: 크게 시작해 제 크기를 살짝 지나쳤다 돌아온다. age < 0 이면 안 그린다 */
  function slam(s, x, y, size, age, opt) {
    if (age < 0) return;
    opt = opt || {};
    o.font = A.font(size);
    const fit = opt.maxW ? Math.min(1, opt.maxW / o.measureText(s).width) : 1;
    const sz = size * fit;
    const sc = 1 + (1 - outBack(age / 7)) * 1.5;
    o.save();
    o.globalAlpha = c01(age / 2);
    o.translate(x, y); o.rotate(opt.rot == null ? -0.05 : opt.rot); o.scale(sc, sc);
    o.lineJoin = 'round'; o.textAlign = 'center'; o.textBaseline = 'alphabetic';
    o.font = A.font(sz);
    const dy = sz * 0.09;
    o.strokeStyle = '#fff'; o.lineWidth = sz * 0.4; o.strokeText(s, 0, 0); o.strokeText(s, 0, dy);
    o.strokeStyle = C.ink; o.lineWidth = sz * 0.25; o.strokeText(s, 0, dy); o.strokeText(s, 0, 0);
    const g = o.createLinearGradient(0, -sz * 0.8, 0, sz * 0.1);
    const f = opt.fill || [C.yellowHi, C.yellow, '#ff9a3c'];
    g.addColorStop(0, f[0]); g.addColorStop(0.5, f[1]); g.addColorStop(1, f[2]);
    o.fillStyle = g; o.fillText(s, 0, 0);
    o.restore();
  }
  const GREEN = ['#e6ffb0', C.green, '#3fae2e'], PINK = ['#ffe0f0', '#ff8fcf', '#e0609f'], BLUE = ['#e0f6ff', C.blue, C.blueLip];
  /* 만화식 폭발 딱지 */
  function burst(x, y, R, age, fill, rot) {
    if (age < 0) return;
    const sc = outBack(age / 6);
    o.save(); o.translate(x, y); o.rotate((rot || 0) + age * 0.012); o.scale(sc, sc);
    o.beginPath();
    for (let i = 0; i < 28; i++) {
      const a = (i * Math.PI) / 14, r = i % 2 ? R * 0.74 : R;
      i ? o.lineTo(Math.cos(a) * r, Math.sin(a) * r) : o.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    o.closePath();
    o.lineJoin = 'round'; o.strokeStyle = C.ink; o.lineWidth = 16; o.stroke();
    o.fillStyle = fill || '#fff'; o.fill();
    o.restore();
  }
  function pop(x, y, age, draw) {               // 톡 튀어나오는 부품
    if (age < 0) return;
    const sc = outBack(age / 6);
    o.save(); o.translate(x, y); o.scale(sc, sc); draw(); o.restore();
  }
  function pillText(s, size, fill, padX) {      // (0,0) 가운데에 필 + 글자
    o.font = A.font(size);
    const w = o.measureText(s).width + (padX || size * 1.3), h = size * 1.75;
    A.pill(o, -w / 2, -h / 2, w, h, { fill: fill || C.cream, lip: size * 0.18, lw: size * 0.11 });
    A.text(o, s, 0, size * 0.36, { size, fill: C.ink, ink: null });
  }
  function flash(a) { if (a > 0) { o.fillStyle = 'rgba(255,255,255,' + a + ')'; o.fillRect(0, 0, W, H); } }
  function stars(list, t) {
    list.forEach(([x, y, s, ph]) => A.icon(o, 'star', x, y, s * (1 + 0.2 * Math.sin(t * 6 + ph))));
  }
  /* 사선 띠 와이프. dir 'in' = 왼쪽부터 덮는다(장면 끝), 'out' = 걷힌다(장면 처음). p 0..1 */
  function wipe(dir, p) {
    const E = dir === 'in' ? lerp(-270, W + 300, p) : lerp(-560, W + 10, p);
    const cols = [C.ink, C.yellow, SKY[0]];
    cols.forEach((col, i) => {
      const e = dir === 'in' ? E - i * 150 : E + i * 150;
      o.fillStyle = col; o.beginPath();
      if (dir === 'in') { o.moveTo(-10, 0); o.lineTo(e + 260, 0); o.lineTo(e, H); o.lineTo(-10, H); }
      else { o.moveTo(e + 260, 0); o.lineTo(W + 10, 0); o.lineTo(W + 10, H); o.lineTo(e, H); }
      o.closePath(); o.fill();
    });
  }
  /* 장면 실행기. draw(f, len) 가 한 프레임을 다 그린다 */
  async function scene(len, draw, opt) {
    opt = opt || {};
    for (let f = 0; f < len; f++) {
      draw(f, len);
      if (opt.wipeOut && f < 4) wipe('out', (f + 1) / 5);
      if (opt.wipeIn && f >= len - 4) wipe('in', (f - (len - 4) + 1) / 4);
      await push();
    }
  }

  // ── 플레이 컷: 게임 캔버스 + 카메라 ─────────────────────────────────────
  const cam = { x: W / 2, y: H / 2, z: 1 };
  function camTo(x, y, z, rate) {
    cam.x += (x - cam.x) * rate; cam.y += (y - cam.y) * rate; cam.z += (z - cam.z) * rate;
  }
  function clean() { G.banner = null; G.hintT = 0; G._ghostOn = false; }
  function drawGame() {
    clean();
    G.render();
    const sc = G.map.scene, z = cam.z;
    const cx = Math.max(W / (2 * z), Math.min(W - W / (2 * z), cam.x));
    const cy = Math.max(H / (2 * z), Math.min(H - H / (2 * z), cam.y));
    o.save();
    o.translate(W / 2, H / 2); o.scale(z, z); o.translate(-cx, -cy);
    o.fillStyle = sc.ceil; o.fillRect(0, 0, W, H / 2);
    o.fillStyle = sc.floor[1]; o.fillRect(0, H / 2, W, H / 2);
    o.drawImage(cv, 0, GY);
    o.restore();
  }
  const toFrame = (p) => ({ x: p.x * VS, y: p.y * VS + GY });
  function toyPos() {                           // 지금 찐득이가 프레임의 어디에 있나
    const T = P.TUNE;
    if (G.state === 'fly' && G.flight) return toFrame(P.project(G.flight.x, G.flight.y, G.flight.z));
    if (G.stuckSt) return toFrame(P.project(G.stuckSt.x, G.stuckSt.y, T.WALL_Z));
    if (G.fallAnim) return toFrame(P.project(G.fallAnim.x, G.fallAnim.y, T.WALL_Z));
    return toFrame(G.toyScreen);
  }
  /* 화면에 고정된 자리 → 카메라를 거친 뒤의 자리 (착탄 글자를 찐득이 옆에 붙일 때) */
  function onScreen(p) {
    const z = cam.z;
    const cx = Math.max(W / (2 * z), Math.min(W - W / (2 * z), cam.x));
    const cy = Math.max(H / (2 * z), Math.min(H - H / (2 * z), cam.y));
    return { x: (p.x - cx) * z + W / 2, y: (p.y - cy) * z + H / 2 };
  }
  function tag(s, age) { pop(W / 2, 1770, age, () => pillText(s, 56, C.yellow)); }
  function doThrow(speed, angDeg, spinVel) {
    I.holding = false; I.spinCharge = 0; I.spinVel = 0;
    I.liveFlick = { vx: 0, vy: 0 }; I.liveSpeed = 0;
    I.enable();
    const a = (angDeg * Math.PI) / 180;
    I.onThrow({ vx: speed * Math.sin(a), vy: -speed * Math.cos(a) }, { vel: spinVel || 0 });
  }
  /* 화면 없이 던져 보고 붙는 조합을 찾는다 */
  function findStick(shape, map, tries) {
    rec = false;
    try { return search(shape, map, tries); } finally { rec = true; }
  }
  function search(shape, map, tries) {
    for (const t of tries) {
      ST.Modes.startPractice(shape, map, 5);
      clean();
      G.toyScreen = { x: t[3], y: t[4] };
      doThrow(G.gaugeBand.sweet * t[0], t[1], t[2]);
      for (let f = 0; f < 400 && G.state === 'fly'; f++) tick(1);
      if (G.state === 'stuck') return t;
    }
    return null;
  }
  /* 착탄 연출을 공유하는 플레이 컷. o: { aimF, aim(f), onThrow(), zoomAim, zoomFly, zoomHit, tagText, hitText, crawl } */
  async function playShot(len, s) {
    let hitAt = -1, slow = 0;
    const a0 = toFrame(G.toyScreen);
    cam.x = s.aimX || a0.x; cam.y = a0.y - 60; cam.z = s.zoomAim * 1.25;
    await scene(len, (f) => {
      if (f < s.aimF) { s.aim(f); camTo(s.aimX || a0.x, a0.y - 60, s.zoomAim, 0.25); }
      else if (f === s.aimF) { s.onThrow(); tick(2); }
      else if (G.state === 'fly') { tick(2); const p = toyPos(); camTo(p.x, p.y, s.zoomFly, 0.3); }
      else if (G.state === 'done') { camTo(W / 2, H / 2, 1, 0.15); }
      else {
        if (hitAt < 0 && G.state === 'stuck') { hitAt = f; slow = 8; cam.z = s.zoomHit * 1.25; }
        tick(slow-- > 0 ? 1 : s.crawl || 2);   // 착탄 직후 8프레임은 반 속도
        const p = toyPos();
        camTo(p.x, p.y - 40, G.state === 'stuck' ? s.zoomHit : 1.15, 0.22);
      }
      drawGame();
      if (hitAt >= 0) {
        const p = onScreen(toyPos()), age = f - hitAt;
        if (age < 26 && s.hitText) {
          const px = Math.max(300, Math.min(W - 300, p.x + 210)), py = Math.max(380, p.y - 330);
          burst(px, py, 250, age, '#fff', -0.2);
          slam(s.hitText, px, py + 40, 120, age - 1, { maxW: 380, rot: -0.12 });
        }
        flash(0.75 * (1 - age / 5));
      }
      tag(s.tagText, f - 3);
    });
    return hitAt;
  }

  // ── 카드: 문구가 꽂히는 0.5초 ──────────────────────────────────────────
  async function card(text, cols, toyId, fill) {
    sfx('turn');
    await scene(BEAT, (f) => {
      stripes(cols[0], cols[1], f * 26);
      burst(W / 2, 860, 560, f, '#fff', 0.1);
      slam(text, W / 2, 920, 230, f - 1, { maxW: 880, fill });
      const k = outBack(f / 8);
      toy(toyId, lerp(W + 320, 800, k), lerp(H + 300, 1500, k), 250, lerp(-1.4, -0.35, k));
    });
  }

  // ════ 1. 콜드 오픈: 날아와서 화면에 찹 → 로고 (6박) ════
  const logo = ST.UI.logoLayer(4);             // 1600×920
  const STARS = [[150, 300, 30, 0], [930, 380, 26, 1.7], [900, 950, 20, 3.1], [170, 930, 20, 4.4]];
  {
    const drops = Array.from({ length: 14 }, (_, i) => {
      const a = (i / 14) * Math.PI * 2 + 0.3, v = 26 + (i % 4) * 9;
      return { vx: Math.cos(a) * v, vy: Math.sin(a) * v - 10, r: 16 + (i % 3) * 9 };
    });
    sfx('whoosh');
    sfx('splat', BEAT / FPS); sfx('perfect', (BEAT * 2) / FPS);
    await scene(BEAT * 6, (f) => {
      const hit = f - BEAT, t = f / FPS;
      const sh = hit >= 0 && hit < 8 ? (8 - hit) * 5 : 0;
      o.save();
      o.translate(Math.sin(f * 2.3) * sh, Math.cos(f * 3.1) * sh);
      sunburst(540, 860, t * (hit < 0 ? 2.2 : 0.35), SKY, 1000);
      if (hit < 0) {                             // 속도선
        o.strokeStyle = 'rgba(255,255,255,0.75)'; o.lineCap = 'round';
        for (let i = 0; i < 22; i++) {
          const a = i * 0.29 + 0.1, r0 = 240 + ((f * 95 + i * 67) % 760);
          o.lineWidth = 6 + (i % 3) * 4;
          o.beginPath(); o.moveTo(540 + Math.cos(a) * r0, 860 + Math.sin(a) * r0);
          o.lineTo(540 + Math.cos(a) * (r0 + 170), 860 + Math.sin(a) * (r0 + 170)); o.stroke();
        }
        const k = inCubic(f / BEAT);
        toy('man', 540, 860, lerp(24, 300, k), f * 0.75);
      } else {
        const settle = outCubic((hit - 14) / 14);            // 로고가 들어오며 아래로 물러난다
        const S = lerp(380, 215, settle), y = lerp(860 + hit * 3.2, 1380, settle);
        drops.forEach((d) => {                               // 튄 방울
          if (hit > 16) return;
          const x = 540 + d.vx * hit, yy = 860 + d.vy * hit + 1.5 * hit * hit;
          o.beginPath(); o.arc(x, yy, d.r * (1 - hit / 18), 0, Math.PI * 2);
          o.lineWidth = 10; o.strokeStyle = C.ink; o.stroke(); o.fillStyle = C.green; o.fill();
        });
        if (hit >= 14) {
          const sc = 1 + (1 - outBack((hit - 14) / 8)) * 1.4;
          o.save(); o.translate(540, 660); o.scale(sc, sc); o.globalAlpha = c01((hit - 14) / 2);
          o.drawImage(logo, -520, -330, 1040, 598);
          o.restore();
          stars(STARS, t);
          shadow(540, 1620, 215 * settle, 24);
        }
        const bob = settle >= 1 ? Math.sin(t * 5) * 14 : 0;
        toy('man', 540, y + bob, S, hit < 14 ? Math.sin(hit) * 0.03 : Math.sin(t * 3.2) * 0.1,
          hit < 14 ? { mood: hit < 9 ? 'dizzy' : 'happy', squash: lerp(0.55, 0.85, c01(hit / 6)),
                       contacts: new Set(ST.Shapes.get('man').stickyPoints.map((p) => p.id)) } : null);
      }
      o.restore();
      if (hit >= 0) flash(0.9 * (1 - hit / 5));
    }, { wipeIn: true });
  }

  // ════ 2. FLICK IT! → 조준·던지기·착탄 (1 + 7박) ════
  holdTurns(true);
  ST.Modes.startPractice('man', 'room', 5);
  clean(); ST.FX.clear();
  G.toyScreen = { x: 246, y: 552 };
  const sweetA = G.gaugeBand.sweet;
  I.holding = true; I.liveFlick = { vx: 0.04, vy: -sweetA * 0.5 }; I.liveSpeed = sweetA * 0.5; tick(2);
  await card(TXT.flick, [C.yellow, '#ffc21f'], 'man', GREEN);
  {
    const hit = await playShot(BEAT * 7, {
      aimF: 32, aimX: 430, zoomAim: 1.42, zoomFly: 1.2, zoomHit: 1.75, crawl: 2,
      tagText: TXT.tagFlick, hitText: TXT.splat,
      aim(f) {
        const s = sweetA * (0.5 + 0.5 * c01(f / 26));
        I.holding = true; I.spinCharge = 0; I.spinVel = 0;
        I.liveFlick = { vx: 0.04, vy: -s }; I.liveSpeed = s;
        tick(2);
      },
      onThrow() { doThrow(sweetA, 1.8, 0); },
    });
    log.push('s2 hitAt=' + hit + ' end=' + G.state);
  }

  // ════ 3. HANG ON! → 같은 찐득이의 크롤, 시간·점수가 올라간다 (1 + 7박) ════
  await card(TXT.hang, [C.green, '#63cf35'], 'octo', [C.yellowHi, C.yellow, '#ff9a3c']);
  {
    cam.z = 2.3;
    await scene(BEAT * 7, (f) => {
      if (G.state !== 'done') tick(4);           // 2배속
      const p = toyPos();
      camTo(p.x, p.y - 30, G.state === 'stuck' ? 1.85 : 1.2, 0.2);
      drawGame();
      const ts = G.ts;
      if (ts) {                                  // 큰 시계와 점수
        pop(W / 2, 250, f - 2, () => {
          const sec = (ts.holdTime || 0).toFixed(1) + 's';
          const pts = String(Math.round((ts.throwBonus || 0) + (ts.holdScore || 0)));
          A.pill(o, -330, -70, 300, 140, { fill: C.blueHi, lip: 12, lw: 7 });
          A.icon(o, 'clock', -270, 0, 30);
          A.text(o, sec, -155, 26, { size: 70, fill: C.ink, ink: null });
          A.pill(o, 10, -70, 320, 140, { fill: C.yellow, lip: 12, lw: 7 });
          A.icon(o, 'star', 75, 0, 34);
          A.text(o, pts, 205, 26, { size: 70, fill: C.ink, ink: null });
        });
      }
    });
    log.push('s3 end=' + G.state);
  }
  ST.Modes.toTitle();

  // ════ 4. CURVE IT! → 스핀 장전·휘는 비행 (1 + 8박) ════
  {
    const tries = [];
    for (const k of [1.02, 1, 1.05, 0.98, 1.08]) for (const ang of [-16, -12, -20, -8, -24]) tries.push([k, ang, 15, 300, 552]);
    const hit = findStick('man', 'chalk', tries);
    ST.Modes.toTitle();
    if (!hit) log.push('s4: 붙는 커브 조합을 못 찾았다');
    const [k, ang, spin, x, y] = hit || [1, -12, 15, 300, 552];
    ST.Modes.startPractice('man', 'chalk', 5);
    clean(); ST.FX.clear();
    G.toyScreen = { x, y };
    const spinTick = () => { I.holding = true; I.liveFlick = { vx: 0, vy: -0.9 }; I.liveSpeed = 0.9; I.spinCharge = 9; I.spinVel = 19; I._lastSpinAt = performance.now(); tick(1); };
    for (let i = 0; i < 20; i++) spinTick();     // 카드가 끝났을 때 이미 돌고 있게
    await card(TXT.curve, ['#c9b0ff', C.violet], 'star', BLUE);
    const at = await playShot(BEAT * 8, {
      aimF: 40, zoomAim: 1.55, zoomFly: 1.08, zoomHit: 1.8, crawl: 4,
      tagText: TXT.tagCurve, hitText: null,
      aim(f) { spinTick(); spinTick(); if (f % 4 === 0) sfx('swish'); },
      onThrow() { doThrow(G.gaugeBand.sweet * k, ang, spin); },
    });
    log.push('s4 ' + JSON.stringify(hit) + ' hitAt=' + at + ' end=' + G.state);
  }
  ST.Modes.toTitle();

  // ════ 5. 모형 3종 (6박) ════
  {
    const ROLL = [['man', ['#c9f7a2', '#b2ef84'], GREEN], ['octo', ['#ffd0ea', '#ffb9df'], PINK], ['star', ['#fff3b4', '#ffe88a'], [C.yellowHi, C.yellow, '#ff9a3c']]];
    await scene(BEAT * 6, (f) => {
      const i = Math.min(2, Math.floor(f / 30)), l = f - i * 30, t = f / FPS;
      const [id, cols, fill] = ROLL[i];
      if (l === 0) sfx('flip');
      sunburst(540, 880, t * 0.9, cols, 900);
      const xin = lerp(W + 420, 540, outBack(l / 9)), xout = l > 24 ? inCubic((l - 24) / 6) * (W + 200) : 0;
      const land = l < 9 ? 0 : Math.max(0, 1 - (l - 9) / 5);       // 착지 때 납작
      shadow(xin - xout, 1250, 250, 26);
      toy(id, xin - xout, 900 + land * 30, 300, lerp(0.9, 0, outCubic(l / 9)) + Math.sin(t * 6) * 0.05, { squash: 1 - land * 0.18 });
      slam(ST.I18N.t('shape.' + id + '.name').toUpperCase(), W / 2, 1480, 130, l - 5, { maxW: 900, fill, rot: -0.04 });
      pop(W / 2, 1620, l - 9, () => pillText(ST.I18N.t('shape.' + id + '.desc'), 46, C.cream));
      pop(W / 2, 250, f - 2, () => pillText(TXT.toys, 84, C.yellow));
    }, { wipeOut: true, wipeIn: true });
  }

  // ════ 6. 벽 4종 (8박) ════
  {
    const MAPS = [['room', 'man'], ['glass', 'octo'], ['chalk', 'star'], ['fridge', 'man']];
    const walls = MAPS.map(([id]) => {            // 게임이 쓰는 벽 그림(과녁·스팟 포함)을 그대로 떠 온다
      G.setup('man', id);
      const c = document.createElement('canvas');
      c.width = G.wallCache.width; c.height = G.wallCache.height;
      c.getContext('2d').drawImage(G.wallCache, 0, 0);
      return c;
    });
    await scene(BEAT * 8, (f) => {
      const i = Math.min(3, Math.floor(f / 30)), l = f - i * 30, t = f / FPS;
      const [id, toyId] = MAPS[i], img = walls[i];
      if (l === 0) sfx('whoosh');
      if (l === 9) sfx('splat');
      sunburst(540, 900, -t * 0.6, SKY, 1000);
      const cw = 860, ch = (cw * img.height) / img.width;
      const xin = lerp(W + 520, 540, outBack(l / 9)), xout = l > 25 ? inCubic((l - 25) / 5) * (W + 300) : 0;
      o.save();
      o.translate(xin - xout, 900); o.rotate(lerp(0.3, i % 2 ? 0.035 : -0.035, outCubic(l / 9)));
      A.pill(o, -cw / 2 - 22, -ch / 2 - 22, cw + 44, ch + 44, { fill: C.cream, r: 34, lip: 16, lw: 8, gloss: false });
      o.drawImage(img, -cw / 2, -ch / 2, cw, ch);
      if (l >= 9) {                              // 벽에 찹
        const a = l - 9, sc = 1 + (1 - outBack(a / 6)) * 1.3;
        o.save(); o.translate(60, -30); o.scale(sc, sc);
        const sh = ST.Shapes.get(toyId);
        sh.draw(o, 105, { mood: a < 6 ? 'dizzy' : 'happy', t: n / 10, wob: 0.3, squash: lerp(0.6, 0.9, c01(a / 6)), contacts: new Set(sh.stickyPoints.map((p) => p.id)) });
        o.restore();
      }
      o.restore();
      slam(ST.I18N.t('map.' + id + '.name').toUpperCase(), W / 2, 1530, 120, l - 5, { maxW: 900, fill: BLUE, rot: 0.03 });
      pop(W / 2, 1650, l - 9, () => pillText(ST.I18N.t('map.' + id + '.desc'), 44, C.cream));
      pop(W / 2, 250, f - 2, () => pillText(TXT.walls, 84, C.yellow));
    }, { wipeOut: true, wipeIn: true });
  }

  // ════ 7. PARTY TIME! → 4인 동시 크롤 (1 + 7박) ════
  holdTurns(false);
  {
    rec = false;                                 // 화면 밖에서 던지는 동안의 소리는 적지 않는다
    ST.Modes.startParty(4, 'man', 'room', 1, true);
    for (let p = 0; p < 4; p++) {
      await until(() => G.state === 'aim' && ST.Modes.session.cur === p, 4000);
      clean();
      G.toyScreen = { x: 215 + p * 16, y: 550 };
      doThrow(G.gaugeBand.sweet * (0.96 + p * 0.03), -15 + p * 10, 0);
      for (let f = 0; f < 400 && G.state === 'fly'; f++) tick(1);
    }
    const ok = await until(() => G.state === 'simul', 5000);
    if (!ok) log.push('s7: 동시 크롤에 못 들어갔다 (state=' + G.state + ')');
    ST.FX.clear();
    rec = true;
    await card(TXT.party, ['#ffc4dd', C.pink], 'man', [C.yellowHi, C.yellow, '#ff9a3c']);
    cam.x = W / 2; cam.y = 760; cam.z = 1.9;
    await scene(BEAT * 7, (f) => {
      if (G.state === 'simul') tick(4);
      let x = 0, y = 0, k = 0;
      (G.multi || []).forEach((m) => { if (!m.fall && m.st) { const p = toFrame(P.project(m.st.x, m.st.y, P.TUNE.WALL_Z)); x += p.x; y += p.y; k++; } });
      if (k) camTo(x / k, y / k + 40, 1.5, 0.12); else camTo(W / 2, H / 2, 1, 0.1);
      drawGame();
      tag(TXT.tagParty, f - 3);
    }, { wipeIn: true });
    log.push('s7 end=' + G.state);
  }
  ST.Modes.toTitle(); await sleep(700);

  // ════ 8. 끝 카드 (9박) ════
  {
    sfx('fanfare', 0.1);
    const END_TOYS = [['octo', 215, 1420, 120, -0.2, 22], ['star', 865, 1410, 130, 0.22, 28], ['man', 540, 1370, 185, 0, 16]];
    const BADGE = [C.yellow, C.green, C.blueHi];
    await scene(BEAT * 9, (f) => {
      const t = f / FPS;
      sunburst(540, 760, t * 0.35, SKY, 1000);
      const sc = 1 + (1 - outBack((f - 4) / 8)) * 1.4;
      if (f >= 4) {
        o.save(); o.translate(540, 600); o.scale(sc, sc); o.globalAlpha = c01((f - 4) / 2);
        o.drawImage(logo, -520, -330, 1040, 598);
        o.restore();
      }
      stars(STARS, t);
      pop(W / 2, 1000, f - 14, () => pillText(ST.I18N.t('tagline'), 52, C.cream, 110));
      END_TOYS.forEach(([id, x, y, S, rot, at]) => {
        if (f < at) return;
        if (f === at) sfx('pop');
        const k = outBack((f - at) / 9), bob = Math.sin(t * 5 + x) * 12;
        shadow(x, 1640, S * 1.1 * c01((f - at) / 9), 20);
        toy(id, x, lerp(H + 300, y, k) + bob, S, rot + Math.sin(t * 3.2 + x) * 0.08, { mood: id === 'man' ? 'excited' : 'happy' });
      });
      TXT.badges.forEach((s, i) => {
        if (f === 44 + i * 7) sfx('ui');
        pop(210 + i * 330, 1790, f - (44 + i * 7), () => pillText(s, 50, BADGE[i], 56));
      });
    }, { wipeOut: true });
  }

  /* 신나는 판(B)의 음악. 120bpm, 한 마디(2초)에 코드 하나 — 게임 배경음과 같은 A·F·G·E 진행이라
   * 같은 게임 소리로 들린다. 그 위에 네 박 킥, 2·4박 클랩, 엇박 하이햇·코드, 통통 튀는 베이스,
   * 코드 구성음으로 짠 멜로디. 전부 여기서 만드는 신스다 (외부 음원 없음).
   * 장면과의 약속: 1박 = 콜드 오픈의 착탄(킥·베이스 시작), 2박 = 로고(전원 합류),
   * 6박 = 첫 카드(멜로디 시작), 53박 = 끝 카드(크래시), 59박 = 마지막 코드. */
  function upbeat(ac, len) {
    const mus = ac.createGain();
    mus.gain.value = 0.55;
    mus.connect(ac.destination);
    const nbuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const nd = nbuf.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    function env(g, t, d, vol, attack) {
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + (attack || 0.005));
      g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    }
    function tone(type, f, t, d, vol, opt) {
      opt = opt || {};
      const os = ac.createOscillator(), g = ac.createGain();
      os.type = type;
      os.frequency.setValueAtTime(f, t);
      if (opt.f1) os.frequency.exponentialRampToValueAtTime(opt.f1, t + d);
      env(g, t, d, vol, opt.attack);
      let node = os;
      if (opt.lp) { const fl = ac.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = opt.lp; os.connect(fl); node = fl; }
      node.connect(g); g.connect(mus);
      os.start(t); os.stop(t + d + 0.05);
    }
    function noise(t, d, vol, type, freq, q, attack) {
      const src = ac.createBufferSource(), fl = ac.createBiquadFilter(), g = ac.createGain();
      src.buffer = nbuf; src.loop = true;
      fl.type = type; fl.frequency.value = freq; fl.Q.value = q || 0.8;
      env(g, t, d, vol, attack);
      src.connect(fl); fl.connect(g); g.connect(mus);
      src.start(t); src.stop(t + d + 0.05);
    }
    const B = 0.5, E8 = 0.25;                    // 한 박, 8분음표
    // 코드: [베이스 근음, 구성음 4개(근·3·5·옥타브)]
    const CH = [
      [110.0, [440.0, 554.4, 659.3, 880.0]],     // A
      [87.3, [349.2, 440.0, 523.3, 698.5]],      // F
      [98.0, [392.0, 493.9, 587.3, 784.0]],      // G
      [82.4, [329.6, 415.3, 493.9, 659.3]],      // E
    ];
    const BASS = [1, 1, 2, 1, 1.5, 1, 2, 1.5];   // 8분음표마다 근음의 배수 (옥타브·5도로 튄다)
    // 멜로디: [8분음표 자리, 구성음 번호, 길이(8분음표)]. 두 마디 묻고 답하는 꼴
    const MEL = [
      [[0, 2, 1], [2, 3, 1], [3, 2, 1], [5, 1, 1], [7, 2, 1]],
      [[0, 3, 1], [1, 2, 1], [2, 1, 2], [4, 2, 1], [6, 0, 2]],
      [[0, 1, 1], [2, 2, 1], [3, 3, 1], [5, 2, 1], [6, 1, 1], [7, 2, 1]],
      [[0, 2, 2], [2, 1, 1], [3, 2, 1], [4, 3, 3]],
    ];
    const END = 59, LAST = Math.floor((len - 0.2) / B);
    noise(0, 0.55, 0.22, 'bandpass', 2400, 0.7, 0.45);              // 착탄으로 빨려 들어가는 라이저
    for (let b = 1; b < END && b <= LAST; b++) {
      const t = b * B, bar = Math.floor(b / 4), ch = CH[bar % 4], inBar = b % 4;
      tone('sine', 150, t, 0.22, 0.9, { f1: 45, attack: 0.003 });   // 킥
      for (let e = 0; e < 2; e++) {                                 // 베이스 (8분음표 둘)
        const f = ch[0] * BASS[inBar * 2 + e];
        tone('square', f, t + e * E8, 0.2, 0.2, { lp: 520 });
        tone('sine', f, t + e * E8, 0.22, 0.3);
      }
      if (b < 2) continue;
      noise(t + E8, 0.05, 0.16, 'highpass', 7500, 0.7, 0.002);      // 엇박 하이햇
      if (inBar % 2 === 1) noise(t, 0.16, 0.42, 'bandpass', 1700, 0.9, 0.002);   // 2·4박 클랩
      ch[1].slice(0, 3).forEach((f) => tone('sawtooth', f, t + E8, 0.13, 0.06, { lp: 2200 }));   // 엇박 코드
      if (b === 53) noise(t, 1.4, 0.3, 'highpass', 5000, 0.6, 0.004);            // 끝 카드 크래시
    }
    for (let bar = 1; bar * 4 < END; bar++) {    // 멜로디 (6박부터: 1마디 3번째 박)
      MEL[bar % 4].forEach(([at, idx, n8]) => {
        const t = bar * 4 * B + at * E8;
        if (t < 6 * B || t >= END * B) return;
        const f = CH[bar % 4][1][idx], d = n8 * E8 * 0.92;
        tone('square', f, t, d, 0.085, { lp: 3200, attack: 0.008 });
        tone('triangle', f * 2, t, d, 0.05, { attack: 0.008 });
      });
    }
    if (END <= LAST) {                           // 마지막 코드: 길게 울리고 끝
      const t = END * B;
      tone('sine', 150, t, 0.3, 0.9, { f1: 45, attack: 0.003 });
      noise(t, 1.2, 0.26, 'highpass', 5000, 0.6, 0.004);
      tone('sine', 110, t, 1.4, 0.4);
      [440, 554.4, 659.3, 880].forEach((f, i) => {
        tone('triangle', f, t + i * 0.03, 1.4, 0.12, { attack: 0.01 });
        tone('square', f, t + i * 0.03, 1.2, 0.04, { lp: 2600, attack: 0.01 });
      });
    }
  }

  // ── 소리: 박을 깔고, 적어 둔 시각에 게임 신스를 다시 울려 한 번에 렌더 ──────
  const dur = n / FPS, SR = 44100;
  G.update = gUpdate; ST.FX.update = fUpdate; ST.Audio.play = play0; ST.Modes._maybeNext = next0;
  if (MUSIC === 'A') {
    for (let b = 1; b * 0.5 < dur - 1.5; b++) {  // 120bpm: 박마다 쿵, 반박마다 틱 (게임 효과음으로)
      events.push(['land', b * 0.5]);
      events.push(['tick', b * 0.5 + 0.25]);
      if (b % 2 === 0) events.push(['grab', b * 0.5 + 0.375]);
    }
  }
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
    if (MUSIC === 'A') {
      for (let t = 0; t < dur; t += 2.4) { vt = t; ST.Audio.unlock(); ST.Audio.suspend(); }   // 게임 배경음 한 마디씩
    } else {
      // 게임 배경음 없이 오디오만 켠다: 음소거 상태로 unlock 하면 bgmStep 이 아무것도 안 울린다
      ST.Audio.toggleMute(); ST.Audio.unlock(); ST.Audio.suspend(); ST.Audio.toggleMute();
      if (made) upbeat(off, dur);
    }
    window.AudioContext = AC0;
    if (!made) {
      wavNote = '소리 없음: 오디오가 이미 켜진 페이지다. 새로 고친 뒤 화면을 누르지 말고 다시 실행할 것';
    } else {
      for (const [name, t] of events) {
        if (t < 0 || t >= dur) continue;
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
  ST.view.locked = false; window.dispatchEvent(new Event('resize'));
  log.push('music=' + MUSIC + ', frames=' + n + ' (' + dur.toFixed(1) + 's), sound events=' + events.length + ', wav: ' + wavNote);
  log.push('이 페이지의 게임 소리는 새로 고칠 때까지 나지 않는다 (오디오가 오프라인 렌더에 묶였다)');
  window.__trailerLog = log;
  return log;
})();

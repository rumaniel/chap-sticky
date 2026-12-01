/* 찐득이 토스 - 메인 루프, 씬 렌더, 던지기 라이프사이클 */
window.ST = window.ST || {};

(function () {
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  ST.canvas = canvas;
  ST.ctx = ctx;
  ST.view = { w: 480, h: 800, cx: 240, scale: 1, ox: 0, oy: 0 };

  // ---------------- 뷰포트 (화면 전체, 480×800 은 가운데 — view.js) ----------------
  const wrap = document.getElementById('wrap');
  function resize() {
    // #wrap 은 safe-area-inset 만큼 물러나 있다. 그 실측 박스를 기준으로 잡으면
    // 노치·제스처바를 자동으로 피한다. visualViewport 는 주소창/줌 변동 폴백.
    const vv = window.visualViewport;
    const box = wrap ? wrap.getBoundingClientRect() : null;
    const vw = box && box.width > 0
      ? box.width
      : (vv ? Math.round(vv.width) : window.innerWidth);
    const vh = box && box.height > 0
      ? box.height
      : (vv ? Math.round(vv.height) : window.innerHeight);
    if (ST.view.locked) return; // 캡처 도구가 캔버스를 직접 잡고 있다 (tools/capture)
    if (!(vw > 0 && vh > 0)) return; // 아직 안 보이는 iframe/pane — 0 으로 나누면 여백이 무한대가 된다
    // 배율은 480×800 이 다 들어가는 값 그대로, 캔버스는 화면 전체. 남는 쪽으로 방이 더 보인다
    const fit = ST.View.fit(vw, vh);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    // 캔버스는 CSS 로 #wrap 을 꽉 채운다 (index.html #game). #wrap 이 소수 px 일 때 반올림한 크기를 주면
    // 가장자리에 바탕색이 반 픽셀 비친다 — 그래서 여기서는 픽셀 버퍼 크기만 정한다
    canvas.width = Math.round(vw * dpr);
    canvas.height = Math.round(vh * dpr);
    const changed = fit.ox !== ST.view.ox || fit.oy !== ST.view.oy;
    ST.view.scale = fit.s * dpr;
    ST.view.ox = fit.ox;
    ST.view.oy = fit.oy;
    // 보이는 영역이 달라졌으면 방 캐시를 다음 프레임에 다시 굽는다 (드래그 리사이즈 중 한 프레임에 한 번)
    if (changed && ST.Game) ST.Game.sceneDirty = true;
    // 쥐고 있는 중에 여백이 바뀌면 가상 좌표가 그만큼 튄다 — 그 점프가 플릭으로 읽히지 않게 표본을 버린다
    if (changed && ST.Input && ST.Input.dropSamples) ST.Input.dropSamples();
    const padX = Math.round(fit.ox * fit.s), padY = Math.round(fit.oy * fit.s);
    const ov = document.getElementById('overlay');
    ov.style.setProperty('--padx', padX + 'px');
    ov.style.setProperty('--pady', padY + 'px');
    ov.classList.toggle('compact', ST.view.h * fit.s < 700); // index.html 의 #overlay.compact 규칙
    // FAB 버튼(사운드/언어)을 480×800 영역의 좌하단에 정렬 — 우하단은 itch 임베드 전체화면 버튼과 겹침
    const bottom = Math.round((fit.oy + ST.view.h) * fit.s);
    const snd = document.getElementById('sndToggle');
    const lng = document.getElementById('langToggle');
    // 가로 배치 — 세로 스택은 위 버튼이 파워 게이지 하단(가상 y~700)을 침범
    if (snd) { snd.style.left = (padX + 10) + 'px'; snd.style.top = (bottom - 54) + 'px'; }
    if (lng) { lng.style.left = (padX + 64) + 'px'; lng.style.top = (bottom - 54) + 'px'; }
  }
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', () => setTimeout(resize, 100));
  if (window.visualViewport) window.visualViewport.addEventListener('resize', resize);

  // 백그라운드 진입 시 오디오를 재운다. rAF 는 알아서 멈추지만 AudioContext 는 아니다.
  // 복귀할 때 last 를 다시 찍어 첫 프레임의 dt 점프를 없앤다.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      ST.Audio.suspend();
    } else {
      ST.Audio.resume();
      last = performance.now();
    }
  });

  // ---------------- 게임 오브젝트 ----------------
  const REST = { x: 240, y: 672 };
  const SCENE_PAD = 24;

  const Game = {
    state: 'idle',
    shape: null, map: null,
    wallCache: null, wallRect: null,
    toyScreen: { x: REST.x, y: REST.y },
    flight: null, stuckSt: null, fallAnim: null, bounceAnim: null, flopAnim: null,
    ts: null,               // 현재 던지기 점수 상태
    impactPos: null,
    banner: null, turnLabel: '', turnColor: '#fff',
    hintT: 0, endT: 0, curMult: 0,
    time: 0,

    setup(shapeId, mapId) {
      this.shape = ST.Shapes.get(shapeId);
      this.map = ST.Materials.get(mapId);
      // 캔버스 밖(노치·제스처바 뒤) 색: 위쪽 절반은 천장, 아래쪽 절반은 바닥. 메뉴가 떠 있는 동안은 UI 가 하늘색으로 덮는다
      const sc = this.map.scene;
      this.backdrop = 'linear-gradient(' + sc.ceil + ' 50%, ' + sc.floor[1] + ' 50%)';
      if (ST.UI && ST.UI.syncBackdrop) ST.UI.syncBackdrop();
      this.buildWallCache();
      this._buildGaugeBand();
      this.state = 'idle';
      this.toyScreen = { x: REST.x, y: REST.y };
      this.flight = this.stuckSt = this.fallAnim = this.bounceAnim = this.flopAnim = null;
      this.impactPos = null;
      this.multi = null;
      this._simulDone = false;
      ST.FX.clear();
      ST.Score.clearFloaters();
    },

    /* 라운드를 버리고 중립 상태로 되돌린다 (Android 뒤로가기 -> 타이틀).
     * setup()이 비행·부착·애니메이션을 지우므로 여기서는 남는 표시 상태만 턴다. */
    abortToIdle() {
      this.banner = null;
      this.ts = null;
      this.hintT = 0;
      this.endT = 0;
      this.curMult = 0;
      this.setup('man', 'room');
    },

    buildWallCache() {
      const r = ST.Physics.wallRect();
      this.wallRect = r;
      const Q = 2;
      const cv = document.createElement('canvas');
      cv.width = Math.round(r.w * Q);
      cv.height = Math.round(r.h * Q);
      const c = cv.getContext('2d');
      this.map.drawWall(c, cv.width, cv.height);

      // 과녁 링 (밴드)
      const T = ST.Physics.TUNE;
      const rw = ST.Score.ringWorld(this.map);
      const toPx = (wx, wy) => ({
        x: ((wx + T.WALL_W / 2) / T.WALL_W) * cv.width,
        y: ((T.WALL_BOTTOM + T.WALL_H - wy) / T.WALL_H) * cv.height,
      });
      const cpx = toPx(rw.x, rw.y);
      const wpm = cv.width / T.WALL_W;
      const R = this.map.rings;
      // 과녁 — 벽에 물든 동심 띠. 안쪽일수록 진하다. 벽 그림을 가리지 않게 옅게 깔고
      // 경계선과 배율 딱지로 읽힌다 (맵별 색은 ringStyle.rgb)
      const A = ST.Art;
      const style = this.map.ringStyle || { rgb: '255,255,255' };
      const u = cv.width / 100;
      const n = R.radii.length;
      for (let i = n - 1; i >= 0; i--) {
        c.beginPath();
        c.arc(cpx.x, cpx.y, R.radii[i] * rw.unit * wpm, 0, Math.PI * 2);
        c.fillStyle = 'rgba(' + style.rgb + ',' + (0.07 + 0.045 * (n - 1 - i)) + ')';
        c.fill();
        c.strokeStyle = 'rgba(' + style.rgb + ',0.6)';
        c.lineWidth = i === 0 ? u * 0.5 : u * 0.32;
        c.stroke();
      }
      c.beginPath();
      c.fillStyle = 'rgba(' + style.rgb + ',0.85)';
      c.arc(cpx.x, cpx.y, u * 0.8, 0, Math.PI * 2);
      c.fill();
      // 냉장고: 자석 장식으로 링 은유
      if (style.magnets) {
        const rr = R.radii[1] * rw.unit * wpm;
        const cols = ['#ff6f6f', '#5aa8ff', '#ffd23f', '#6fd77c'];
        for (let k = 0; k < 8; k++) {
          const a = (k / 8) * Math.PI * 2 + 0.39;
          const mx = cpx.x + Math.cos(a) * rr, my = cpx.y + Math.sin(a) * rr;
          c.beginPath();
          c.fillStyle = cols[k % 4];
          c.arc(mx, my, u * 0.95, 0, Math.PI * 2);
          c.fill();
          c.beginPath();
          c.fillStyle = 'rgba(255,255,255,0.7)';
          c.arc(mx - u * 0.3, my - u * 0.3, u * 0.3, 0, Math.PI * 2);
          c.fill();
        }
      }
      // 배율 딱지 — 각 띠의 위쪽 안에
      R.radii.forEach((rr, i) => {
        const inner = i === 0 ? 0 : R.radii[i - 1];
        const ly = cpx.y - ((rr + inner) / 2) * rw.unit * wpm;
        const lbl = '×' + R.mults[i];
        if (i === 0) {
          // 정중앙(최고 배율)은 딱지 대신 중심점 아래에 맨글자로 — 딱지는 중심을 가린다
          A.text(c, lbl, cpx.x, cpx.y + u * 3.9, { size: u * 2.7, ink: null, fill: 'rgba(' + style.rgb + ',0.95)' });
          return;
        }
        c.font = A.font(u * 2.5, 900);
        const tw = c.measureText(lbl).width + u * 2.2;
        c.fillStyle = 'rgba(' + style.rgb + ',0.75)';
        c.beginPath();
        c.roundRect(cpx.x - tw / 2, ly - u * 1.7, tw, u * 3.4, u * 1.7);
        c.fill();
        A.text(c, lbl, cpx.x, ly + u * 0.9, { size: u * 2.5, ink: null, fill: style.rgb === '255,255,255' ? A.C.ink : '#fff' });
      });

      // 보너스 스팟 — 보라 스티커 배지 (잉크 테두리 = 전경: 노려야 할 물건)
      this.map.spots.forEach((sp) => {
        const w = ST.Score.spotWorld(this.map, sp);
        const p = toPx(w.x, w.y);
        const rad = w.r * wpm;
        c.beginPath();
        c.arc(p.x, p.y, rad, 0, Math.PI * 2);
        c.strokeStyle = A.C.ink; c.lineWidth = u * 1.1; c.stroke();
        c.fillStyle = A.C.violetLip; c.fill();
        c.beginPath();
        c.arc(p.x - rad * 0.05, p.y - rad * 0.07, rad * 0.9, 0, Math.PI * 2);
        c.fillStyle = A.C.violet; c.fill();
        c.setLineDash([u * 0.9, u * 0.8]);
        c.beginPath();
        c.arc(p.x, p.y, rad * 0.78, 0, Math.PI * 2);
        c.strokeStyle = 'rgba(255,255,255,0.75)'; c.lineWidth = u * 0.35; c.stroke();
        c.setLineDash([]);
        this._spotIcon(c, sp.icon, p.x, p.y, rad);
        const lbl = '+' + sp.bonus;
        c.font = A.font(rad * 0.52, 900);
        const tw = c.measureText(lbl).width + rad * 0.5;
        // 딱지는 스팟 아래. 벽 바닥에 걸리면 위로 올린다 (냉장고 맨 아래 자석)
        const below = p.y + rad + u * 0.2;
        const ly = below + rad * 0.72 + u > cv.height ? p.y - rad - u * 0.2 - rad * 0.72 : below;
        c.beginPath();
        c.roundRect(p.x - tw / 2, ly, tw, rad * 0.72, rad * 0.36);
        c.strokeStyle = A.C.ink; c.lineWidth = u * 0.9; c.stroke();
        c.fillStyle = A.C.yellow; c.fill();
        A.text(c, lbl, p.x, ly + rad * 0.55, { size: rad * 0.52, ink: null, fill: A.C.ink });
      });

      this.wallCache = cv;
      this.buildSceneCache();
    },

    /* 벽 바깥 — 천장·옆벽·바닥을 방 상자처럼 그려 한 장으로 굳힌다 (프레임마다 그리면
     * 체크 바닥만 50면). 벽 모서리에서 뻗는 이음선 네 줄이 원근을 만든다 (room.js).
     * 화면이 3:5 가 아니면 보이는 영역(ST.View.bounds)이 넓어지고, 같은 이음선을 그만큼 더 늘린다. */
    buildSceneCache() {
      const v = ST.view, r = this.wallRect, Q = 2;
      const P = this.map.scene;
      const b = ST.View.bounds(v);
      const room = ST.Room.make(r, b);
      this.room = room;
      const PAD = SCENE_PAD; // 화면 밖 여백 — 셰이크로 흔들려도 가장자리가 비지 않게
      const bw = b.x1 - b.x0, bh = b.y1 - b.y0;
      const cv = document.createElement('canvas');
      cv.width = Math.round((bw + PAD * 2) * Q); cv.height = Math.round((bh + PAD * 2) * Q);
      const c = cv.getContext('2d');
      c.scale(Q, Q);
      c.translate(PAD - b.x0, PAD - b.y0);
      const L = r.x, Rr = r.x + r.w, Tp = r.y, B = r.y + r.h;
      const X0 = b.x0 - PAD, FW = bw + PAD * 2;
      // 이음선 끝 — 보이는 영역(+여백)을 넉넉히 벗어난 곳
      const tC = room.tMaxCeil * 1.3 + 0.5, tS = room.tMaxSide * 1.3 + 0.5;
      const cl = room.ceil(0, tC), cr = room.ceil(1, tC);
      const fl = room.sideL(tS, 1), fr = room.sideR(tS, 1);
      // 옆벽 (천장보다 한 톤 깊게) — 바탕 전체. 그 위에 천장과 바닥을 얹는다
      c.fillStyle = P.side;
      c.fillRect(X0, b.y0 - PAD, FW, bh + PAD * 2);
      // 천장
      c.fillStyle = P.ceil;
      c.beginPath();
      c.moveTo(cl.x, cl.y); c.lineTo(L, Tp); c.lineTo(Rr, Tp); c.lineTo(cr.x, cr.y); c.closePath();
      c.fill();
      // 바닥 — 원근 체크. 열은 소실 방향으로 모이고 행은 가까울수록 넓다
      const COLS = 8, ROWS = 6;
      c.fillStyle = P.floor[1];
      c.beginPath();
      c.moveTo(L, B); c.lineTo(Rr, B); c.lineTo(fr.x, fr.y); c.lineTo(fl.x, fl.y); c.closePath();
      c.fill();
      const rows = Math.ceil(room.vMax * 1.15 * ROWS) + 1; // 여백까지 덮게 넉넉히
      for (let j = 0; j < rows; j++) {
        for (let i = 0; i < COLS; i++) {
          const p00 = room.floor(i / COLS, j / ROWS), p10 = room.floor((i + 1) / COLS, j / ROWS);
          const p11 = room.floor((i + 1) / COLS, (j + 1) / ROWS), p01 = room.floor(i / COLS, (j + 1) / ROWS);
          c.fillStyle = P.floor[(i + j) % 2];
          c.beginPath();
          c.moveTo(p00.x, p00.y); c.lineTo(p10.x, p10.y);
          c.lineTo(p11.x, p11.y + 0.5); c.lineTo(p01.x, p01.y + 0.5);
          c.fill();
        }
      }
      // 방 소품 — 맵마다 (materials.js). 그늘·비네트보다 먼저 그려 같이 눌리게 한다
      if (this.map.drawProps) this.map.drawProps(c, room, b);
      // 벽 밑 그늘 + 앞쪽 비네트 (조작 영역의 글자·게이지가 읽히게)
      let g = c.createLinearGradient(0, B, 0, B + 26);
      g.addColorStop(0, 'rgba(51,32,77,0.3)'); g.addColorStop(1, 'rgba(51,32,77,0)');
      c.fillStyle = g;
      // 그늘은 바닥에만 진다 — 넓은 화면에서 옆벽을 가로지르는 띠가 되지 않게 바닥 모양으로 자른다
      c.save();
      c.beginPath();
      c.moveTo(L, B); c.lineTo(Rr, B); c.lineTo(fr.x, fr.y); c.lineTo(fl.x, fl.y); c.closePath();
      c.clip();
      c.fillRect(X0, B, FW, 26);
      c.restore();
      // 지금 자리(가상 y 650~)에서 시작해 보이는 하단까지 이어진다 — 긴 화면에서도 조작 영역이 같은 만큼 눌린다
      g = c.createLinearGradient(0, v.h - 150, 0, b.y1);
      g.addColorStop(0, 'rgba(51,32,77,0)'); g.addColorStop(1, 'rgba(51,32,77,0.28)');
      c.fillStyle = g;
      c.fillRect(X0, v.h - 150, FW, b.y1 - v.h + 150 + PAD);
      // 모서리 이음선
      c.strokeStyle = P.seam; c.lineWidth = 2; c.lineCap = 'round';
      c.beginPath();
      c.moveTo(cl.x, cl.y); c.lineTo(L, Tp); c.moveTo(cr.x, cr.y); c.lineTo(Rr, Tp);
      c.moveTo(L, B); c.lineTo(fl.x, fl.y); c.moveTo(Rr, B); c.lineTo(fr.x, fr.y);
      c.stroke();
      // 던지는 자리 표시
      c.setLineDash([9, 8]);
      c.strokeStyle = 'rgba(255,255,255,0.55)'; c.lineWidth = 3;
      c.beginPath();
      c.ellipse(REST.x, REST.y + 66, 70, 19, 0, 0, Math.PI * 2);
      c.stroke();
      c.setLineDash([]);
      this.sceneCache = cv;
      this.sceneBox = { x: b.x0 - PAD, y: b.y0 - PAD, w: bw + PAD * 2, h: bh + PAD * 2 };
      this.sceneDirty = false;
    },
    /* 보너스 스팟 아이콘 — 무테 벡터 (캐릭터와 동일한 소프트 스타일). 칠판 텍스트는 분필 낙서 유지 */
    _spotIcon(c, icon, x, y, rad) {
      const s = rad * 0.62;
      c.save();
      c.translate(x, y);
      c.lineCap = c.lineJoin = 'round';
      if (icon === '★') {
        c.fillStyle = 'rgba(255,255,255,0.95)';
        c.beginPath();
        for (let i = 0; i < 10; i++) {
          const a = -Math.PI / 2 + (i * Math.PI) / 5;
          const r = (i % 2 === 0 ? 1 : 0.45) * s;
          i === 0 ? c.moveTo(Math.cos(a) * r, Math.sin(a) * r) : c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        c.closePath();
        c.fill();
      } else if (icon === '☀') {
        c.strokeStyle = 'rgba(255,255,255,0.95)';
        c.lineWidth = s * 0.22;
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          c.beginPath();
          c.moveTo(Math.cos(a) * s * 0.62, Math.sin(a) * s * 0.62);
          c.lineTo(Math.cos(a) * s * 0.95, Math.sin(a) * s * 0.95);
          c.stroke();
        }
        c.fillStyle = 'rgba(255,255,255,0.95)';
        c.beginPath(); c.arc(0, 0, s * 0.42, 0, Math.PI * 2); c.fill();
      } else if (icon === '🐦') {
        c.fillStyle = 'rgba(255,255,255,0.95)';
        c.beginPath(); c.ellipse(s * 0.08, s * 0.12, s * 0.62, s * 0.48, 0, 0, Math.PI * 2); c.fill(); // 몸통
        c.beginPath(); c.arc(-s * 0.42, -s * 0.3, s * 0.34, 0, Math.PI * 2); c.fill();               // 머리
        c.fillStyle = '#ffb84f';                                                                      // 부리
        c.beginPath();
        c.moveTo(-s * 0.7, -s * 0.34); c.lineTo(-s * 0.98, -s * 0.22); c.lineTo(-s * 0.66, -s * 0.14);
        c.closePath(); c.fill();
        c.fillStyle = 'rgba(186,120,255,0.9)';                                                        // 날개
        c.beginPath(); c.ellipse(s * 0.18, s * 0.05, s * 0.3, s * 0.2, -0.35, 0, Math.PI * 2); c.fill();
        c.fillStyle = '#2d3f4a';                                                                      // 눈
        c.beginPath(); c.arc(-s * 0.5, -s * 0.36, s * 0.06, 0, Math.PI * 2); c.fill();
      } else if (icon === '🧲') {
        c.strokeStyle = '#ff8a8a';
        c.lineWidth = s * 0.4;
        c.beginPath();
        c.arc(0, -s * 0.12, s * 0.5, Math.PI, 0);          // U 아치 (다리 아래로)
        c.moveTo(-s * 0.5, -s * 0.12); c.lineTo(-s * 0.5, s * 0.42);
        c.moveTo(s * 0.5, -s * 0.12); c.lineTo(s * 0.5, s * 0.42);
        c.stroke();
        c.fillStyle = 'rgba(255,255,255,0.95)';            // 흰 팁
        c.beginPath(); c.roundRect(-s * 0.72, s * 0.42, s * 0.44, s * 0.3, s * 0.08); c.fill();
        c.beginPath(); c.roundRect(s * 0.28, s * 0.42, s * 0.44, s * 0.3, s * 0.08); c.fill();
      } else {
        ST.Art.text(c, icon, 0, rad * 0.27, { size: rad * 0.74, ink: null, fill: '#fff' });
      }
      c.restore();
    },

    /* 접착 자국 — 벽 캐시에 영구 스탬프 (턴 넘어도 누적). k = 진하기 배율 */
    _stainWall(wx, wy, shape, k) {
      const cv = this.wallCache;
      if (!cv) return;
      const T = ST.Physics.TUNE;
      const c = cv.getContext('2d');
      const px = ((wx + T.WALL_W / 2) / T.WALL_W) * cv.width;
      const py = ((T.WALL_BOTTOM + T.WALL_H - wy) / T.WALL_H) * cv.height;
      const R = ST.Sticky.TOY_R * (cv.width / T.WALL_W) * 0.72;
      c.save();
      c.fillStyle = shape.color;
      c.globalAlpha = 0.13 * k;
      c.beginPath();
      c.ellipse(px, py, R, R * 0.9, 0, 0, Math.PI * 2);
      c.fill();
      // 튄 방울들
      c.globalAlpha = 0.11 * k;
      for (let i = 0; i < 5; i++) {
        const a = Math.random() * Math.PI * 2;
        const d = R * (0.85 + Math.random() * 0.55);
        c.beginPath();
        c.arc(px + Math.cos(a) * d, py + Math.sin(a) * d, R * (0.1 + Math.random() * 0.14), 0, Math.PI * 2);
        c.fill();
      }
      c.restore();
    },

    startTurn(label, color) {
      this.turnLabel = label;
      this.turnColor = color || '#fff';
      this.banner = { t: 1.2 };
      this.state = 'aim';
      this.ts = ST.Score.beginThrow();
      this.toyScreen = { x: REST.x, y: REST.y };
      this.flight = this.stuckSt = this.fallAnim = this.bounceAnim = this.flopAnim = null;
      this.impactPos = null;
      this.curMult = 0;
      this.wasStuck = false;
      this.aimRot = 0;
      this._spinBlend = 0;
      this._idleT = 0;
      const s = ST.Modes.session;
      this.simDefer = !!(s && s.simMode);
      this.hintT = s && s.round === 0 && s.cur === 0 ? 6 : 0;
      // 첫 던지기 성공 전까지 고스트 손 시연 (기기당 1회 학습)
      let tut = null;
      try { tut = localStorage.getItem('stickytoss_tut'); } catch (e) { /* file:// 등 */ }
      this._ghostOn = !tut;
      ST.Input.enable();
    },

    // ---------- 입력 콜백 ----------
    bindInput() {
      const I = ST.Input;
      I.grabTest = (x, y) => this.state === 'aim' &&
        Math.hypot(x - this.toyScreen.x, y - this.toyScreen.y) < 115;
      I.onGrab = () => {
        ST.Audio.play('grab');
        // 턴 배너(1.2초)가 벽 중앙을 덮는데 입력은 즉시 열린다 — 재배치된 스팟 9개 중
        // 8개가 배너 아래다 (R16). 잡는 순간 페이드아웃으로 넘겨 조준 시야를 비운다.
        if (this.banner && this.banner.t > 0.3) this.banner.t = 0.3;
      };
      I.onHoldMove = (p) => {
        this.toyScreen.x = Math.max(35, Math.min(445, p.x));
        this.toyScreen.y = Math.max(330, Math.min(775, p.y));
        // 스핀 슉슉
        if (Math.abs(I.spinVel) > 9) {
          const now = performance.now();
          if (!this._swishT || now - this._swishT > 90) {
            this._swishT = now;
            ST.Audio.sfx.swish(0.3);
          }
        }
      };
      I.onCancel = (speed) => {
        // 제자리 복귀는 update에서 lerp. 취소된 세기를 게이지에 잠깐 남겨 학습 피드백
        if (this.state === 'aim' && speed != null) this._lastGauge = { speed, t: 1.2 };
      };
      I.onThrow = (flick, spin) => {
        if (this.state !== 'aim') return;
        const T = ST.Physics.TUNE;
        const hw = ST.Physics.unproject(this.toyScreen.x, this.toyScreen.y, T.HOLD_Z);
        this.flight = ST.Physics.makeThrow(flick, spin.vel, hw);
        this.flight.angle = this.aimRot || 0; // 조준 중 돌린 자세 그대로 비행
        this.state = 'fly';
        this.hintT = 0;
        this._lastGauge = { speed: Math.hypot(flick.vx, flick.vy), t: 1.4 };
        this._ghostOn = false;
        try { localStorage.setItem('stickytoss_tut', '1'); } catch (e) { /* noop */ }
        ST.Audio.play('whoosh');
        ST.Input.disable();
      };
    },

    // ---------- 갱신 ----------
    update(dt) {
      this.time += dt;
      if (this.banner) { this.banner.t -= dt; if (this.banner.t <= 0) this.banner = null; }
      if (this.hintT > 0) this.hintT -= dt;
      if (this._lastGauge) { this._lastGauge.t -= dt; if (this._lastGauge.t <= 0) this._lastGauge = null; }

      const T = ST.Physics.TUNE;

      if (this.state === 'aim') {
        ST.Input.tick(dt); // 스핀 멈추면 커브 이펙트 자연 소멸
        // 무입력 아이들 — 6초 지나면 고스트 손 재등장 (잡으면 리셋)
        if (ST.Input.holding) this._idleT = 0;
        else this._idleT = (this._idleT || 0) + dt;
        // 게이지 직구↔커브 모드 크로스페이드
        const sbTgt = ST.Input.holding && this._spinActive() ? 1 : 0;
        this._spinBlend = (this._spinBlend || 0) + (sbTgt - (this._spinBlend || 0)) * Math.min(1, dt * 9);
        // 셰브런 흐름 속도 = 스핀 각속도 연동. 위상 적분이라 속도 변화가 점프 없이 가감속으로만 반영
        const chevTgt = 26 + 130 * Math.min(1, Math.abs(ST.Input.spinVel) * T.KSPIN / T.SPIN_MAX);
        this._chevSpd = (this._chevSpd || 26) + (chevTgt - (this._chevSpd || 26)) * Math.min(1, dt * 5);
        this._chevPhase = ((this._chevPhase || 0) + dt * this._chevSpd) % 34;
        if (ST.Input.holding) {
          // 스핀으로 돌아간 각도는 누적 유지 (멈춰도 원상복구하지 않음)
          this.aimRot += ST.Input.spinVel * dt * 0.55;
        } else {
          this.toyScreen.x += (REST.x - this.toyScreen.x) * Math.min(1, dt * 10);
          this.toyScreen.y += (REST.y - this.toyScreen.y) * Math.min(1, dt * 10);
        }
      }

      if (this.state === 'fly') {
        const f = this.flight;
        const res = ST.Physics.stepFlight(f, dt);
        // 스핀 트레일 + 비행 슉슉
        if (Math.abs(f.spin) > 5) {
          if (Math.random() < 0.6) {
            const pr = ST.Physics.project(f.x, f.y, f.z);
            ST.FX.burst(pr.x, pr.y, 1, { speed: 30, size: 4, life: 0.35, grav: 0, color: '#8ad6ff' });
          }
          const now = performance.now();
          if (!this._fswishT || now - this._fswishT > 130) {
            this._fswishT = now;
            ST.Audio.sfx.swish(0.12);
          }
        }
        if (res) this._onFlightEnd(res);
      } else if (this.state === 'stuck') {
        const st = this.stuckSt;
        const evs = ST.Sticky.update(st, dt);
        this.curMult = ST.Score.tickHold(this.ts, st, dt);
        this._handleStickyEvents(evs, st);
        // 초당 점수 틱 표시
        this._tickAcc = (this._tickAcc || 0) + dt;
        if (this._tickAcc >= 1) {
          this._tickAcc -= 1;
          const p = ST.Physics.project(st.x, st.y, T.WALL_Z);
          ST.Score.float(p.x, p.y - 46, '+' + Math.round(ST.Score.HOLD_RATE * this.curMult), { color: '#c7f77a', size: 18, dur: 0.8 });
          ST.Audio.play('tick');
        }
      } else if (this.state === 'simul') {
        let allDone = true;
        for (const m of this.multi) {
          if (m.done) continue;
          allDone = false;
          if (m.fall) {
            m.fall.vy -= 9.8 * dt;
            m.fall.y += m.fall.vy * dt;
            m.fall.x += m.fall.vx * dt;
            m.fall.rot += m.fall.rotV * dt;
            if (m.fall.y <= 0.12) {
              m.done = true;
              m.result = ST.Score.finalize(m.ts);
              ST.Audio.play('thud');
              const p = ST.Physics.project(m.fall.x, 0.1, T.WALL_Z);
              ST.FX.burst(p.x, p.y, 8, { color: '#bbb', speed: 80, size: 4, life: 0.4 });
              ST.Score.float(p.x, p.y - 30, m.name + ' +' + m.result.toLocaleString(), { color: m.color, size: 22, dur: 1.5 });
            }
            continue;
          }
          const evs = ST.Sticky.update(m.st, dt);
          ST.Score.tickHold(m.ts, m.st, dt);
          this._handleStickyEvents(evs, m.st, (kick) => {
            m.fall = { x: m.st.x, y: m.st.y, vx: kick.vx, vy: kick.vy, rot: m.st.angle, rotV: kick.rotV };
          });
        }
        if (allDone) {
          this.state = 'done';
          this.endT = 1.0;
          this._simulDone = true;
        }
      } else if (this.state === 'fall') {
        const fa = this.fallAnim;
        fa.vy -= 9.8 * dt;
        fa.y += fa.vy * dt;
        fa.x += fa.vx * dt;
        fa.rot += fa.rotV * dt;
        if (fa.y <= 0.12) {
          ST.Audio.play('thud');
          ST.FX.addShake(4);
          const p = ST.Physics.project(fa.x, 0.1, T.WALL_Z);
          ST.FX.burst(p.x, p.y, 10, { color: '#bbb', speed: 90, size: 4, life: 0.5 });
          this._endThrow(this.wasStuck);
        }
      } else if (this.state === 'bounceoff') {
        const b = this.bounceAnim;
        b.vy -= 9.8 * dt;
        b.y += b.vy * dt;
        b.z += b.vz * dt;
        b.x += b.vx * dt;
        b.rot += b.rotV * dt;
        if (b.y <= 0.1 || b.z < 0.3) {
          ST.Audio.play('thud');
          this._endThrow(false);
        }
      } else if (this.state === 'floorflop') {
        this.flopAnim.t += dt;
        if (this.flopAnim.t > 0.8) this._endThrow(false);
      } else if (this.state === 'done') {
        this.endT -= dt;
        if (this.endT <= 0 && this._doneRes) {
          const r = this._doneRes;
          this._doneRes = null;
          ST.Modes.onThrowEnd(r);
        } else if (this.endT <= 0 && this._simulDone) {
          this._simulDone = false;
          const multi = this.multi;
          this.multi = null;
          ST.Modes.onSimulEnd(multi);
        }
      }
    },

    // 부착 상태 이벤트 공통 처리 (solo/simul). onFall: 낙하 시작 콜백(없으면 solo 낙하)
    _handleStickyEvents(evs, st, onFall) {
      for (const e of evs) {
        const t = e.type || e;
        if (t === 'flip' || t === 'roll') ST.Audio.play('flip');
        else if (t === 'land') { ST.Audio.play('land'); ST.FX.addShake(2); this._dustAt(st, 4); }
        else if (t === 'slip') ST.Audio.play('slip');
        else if (t === 'peelstart') ST.Audio.play('peel');
        else if (t === 'swing') ST.Audio.play('slip');
        else if (t === 'pop') {
          ST.Audio.play('pop');
          const T = ST.Physics.TUNE;
          const px = e.x != null ? e.x : st.x, py = e.y != null ? e.y : st.y;
          const p = ST.Physics.project(px, py, T.WALL_Z);
          ST.FX.burst(p.x, p.y, 5, { color: st.shape.light, speed: 90, size: 4.5, life: 0.35, ink: true });
        } else if (t === 'fall') {
          const kick = st.fallKick || { vx: st.driftX * 20, vy: 0.3, rotV: (st.flipDir || 1) * 6 };
          ST.Audio.play('fallWhistle');
          if (onFall) onFall(kick);
          else this._startFall(kick);
        }
      }
    },

    _onFlightEnd(res) {
      const T = ST.Physics.TUNE;
      if (res.type === 'wall') {
        const shape = this.shape, map = this.map;
        const r = ST.Sticky.resolveImpact(res, shape, map);
        const p = ST.Physics.project(res.x, res.y, T.WALL_Z);
        if (r.stuck) {
          this.impactPos = { x: res.x, y: res.y };
          this._stainWall(res.x, res.y, shape, 1);
          ST.Score.onStick(this.ts, r, res, map);
          ST.Audio.play('splat');
          if (r.perfect) ST.Audio.play('perfect');
          else if (r.quality > 0.6) ST.Audio.play('goodStick');
          if (this.ts.bonuses.some((b) => b.text.startsWith('커브'))) ST.Audio.play('curveHit');
          ST.FX.addShake(r.perfect ? 8 : 5);
          ST.FX.addHitstop(0.07);
          ST.FX.burst(p.x, p.y, 14, { color: shape.color, speed: 150, size: 5.5, life: 0.45, ink: true });
          this.ts.bonuses.forEach((b, i) => {
            if (!b.live) setTimeout(() => ST.Score.float(p.x, p.y - 60 - i * 26, b.text, { color: b.color, size: 24 }), 150 + i * 220);
          });
          if (this.simDefer) {
            // 파티 동시 시뮬: 착지까지만, 크롤은 라운드 끝에 일괄
            ST.Score.float(p.x, p.y - 34, ST.I18N.t('float.stick'), { color: '#ffe27a', size: 26 });
            this.wasStuck = true;
            this._pendingStick = { impact: res, res: r, ts: this.ts };
            this._endThrow(true, true);
          } else {
            this.stuckSt = ST.Sticky.createStuck(r, res, shape, map);
            this.wasStuck = true;
            this.state = 'stuck';
          }
        } else if (r.reason === 'nogrip') {
          // 그립 없는 존 → 툭 치고 낙하
          this._stainWall(res.x, res.y, shape, 0.4);
          ST.Audio.play('pop');
          ST.Audio.play('sadDrop');
          ST.FX.burst(p.x, p.y, 8, { color: '#ccc', speed: 90, size: 4, life: 0.35 });
          ST.Score.float(p.x, p.y - 40, ST.I18N.t('float.noGrip'), { color: '#c9c0e8', size: 24 });
          this.fallAnim = { x: res.x, y: res.y, vx: res.vx * 0.15, vy: 0, rot: res.angle, rotV: (Math.random() - 0.5) * 8 };
          this.state = 'fall';
        } else {
          // 너무 세다 → 튕겨나감
          this._stainWall(res.x, res.y, shape, 0.4);
          this.state = 'bounceoff';
          this.bounceAnim = {
            x: res.x, y: res.y, z: T.WALL_Z,
            vx: res.vx * 0.25, vy: Math.max(0.8, res.vy * 0.3),
            vz: -res.vz * map.mat.bounce * 0.4,
            rot: res.angle, rotV: (Math.random() - 0.5) * 14,
          };
          ST.Audio.play('bounce');
          ST.Audio.play('stingBad');
          ST.FX.addShake(6);
          ST.FX.burst(p.x, p.y, 10, { color: '#fff', speed: 120, size: 4, life: 0.35 });
          ST.Score.float(p.x, p.y - 40, ST.I18N.t('float.tooHard'), { color: '#ff9d76', size: 26 });
        }
      } else if (res.type === 'floor') {
        this.state = 'floorflop';
        this.flopAnim = { x: res.x, z: res.z, t: 0 };
        const p = ST.Physics.project(res.x, 0.05, res.z);
        ST.Audio.play('thud');
        ST.Audio.play('sadDrop');
        ST.FX.burst(p.x, p.y, 8, { color: '#a89878', speed: 80, size: 4, life: 0.4 });
        ST.Score.float(p.x, p.y - 30, ST.I18N.t('float.floor'), { color: '#c9b8a0', size: 24 });
      } else { // past — 존 밖, 시각적으로 떨어짐
        ST.Score.float(240, 300, ST.I18N.t('float.outZone'), { color: '#9d92c7', size: 24 });
        ST.Audio.play('sadDrop');
        this.fallAnim = {
          x: res.x, y: Math.max(res.y, 0.5), vx: res.vx * 0.2, vy: Math.min(0, res.vy * 0.2),
          rot: res.angle, rotV: (res.spin || 8) * 0.4,
        };
        this.state = 'fall';
      }
    },

    _startFall(kick) {
      const st = this.stuckSt;
      this.fallAnim = {
        x: st.x, y: st.y, vx: kick.vx, vy: kick.vy,
        rot: st.angle, rotV: kick.rotV,
      };
      this.state = 'fall';
    },

    /* 파티 동시 시뮬 시작. list: [{player,name,color,impact,res,ts}] */
    startSimul(list) {
      ST.UI.showGame();
      this.turnLabel = ST.I18N.t('turn.simul');
      this.turnColor = '#ffe27a';
      this.banner = { t: 1.2 };
      this.state = 'simul';
      this.multi = list.map((it) => ({
        player: it.player, name: it.name, color: it.color, ts: it.ts,
        st: ST.Sticky.createStuck(it.res, it.impact, this.shape, this.map),
        fall: null, done: false, result: null,
      }));
      ST.Audio.play('turn');
      ST.Input.disable();
    },

    _dustAt(st, n) {
      const p = ST.Physics.project(st.x, st.y, ST.Physics.TUNE.WALL_Z);
      ST.FX.burst(p.x, p.y + 12, n, { color: '#ffffff88', speed: 50, size: 3, life: 0.3, grav: 60 });
    },

    _endThrow(wasStuck, deferred) {
      if (deferred) {
        // 시뮬 유예: 점수 확정하지 않고 착지 정보만 전달
        this.state = 'done';
        this.endT = 0.55;
        this._doneRes = {
          total: 0, holdTime: 0,
          impact: this.impactPos,
          stuck: true, deferred: true,
          pending: this._pendingStick,
        };
        this._pendingStick = null;
        return;
      }
      const total = ST.Score.finalize(this.ts);
      if (total > 0) {
        ST.Score.float(240, 360, ST.I18N.t('float.sum', total.toLocaleString()), { color: '#ffe27a', size: 34, dur: 1.4 });
      }
      this.state = 'done';
      this.endT = 0.9;
      this._doneRes = {
        total,
        holdTime: this.ts.holdTime || 0,
        impact: this.impactPos,
        stuck: !!wasStuck,
        // 업적 판정용 (modes.js 가 Achievements.recordThrow 로 넘긴다)
        curve: !!this.ts.curve, perfect: !!this.ts.perfect, spots: this.ts.spotsHit.size,
      };
    },

    // ---------- 렌더 ----------
    render() {
      const T = ST.Physics.TUNE;
      const v = ST.view;
      ctx.save();
      if (this.sceneDirty && this.map) this.buildSceneCache();
      // 480×800 은 화면 가운데. 바깥(ox·oy)은 방이 더 보이는 곳이다
      ctx.setTransform(v.scale, 0, 0, v.scale, v.ox * v.scale, v.oy * v.scale);
      ctx.translate(ST.FX.shakeX, ST.FX.shakeY);

      const A = ST.Art;
      if (this.map) {
        const r = this.wallRect;
        // 방 (천장·옆벽·바닥) → 벽 → 벽 테두리
        const sb = this.sceneBox;
        ctx.drawImage(this.sceneCache, sb.x, sb.y, sb.w, sb.h);
        ctx.drawImage(this.wallCache, r.x, r.y, r.w, r.h);
        ctx.strokeStyle = A.C.ink;
        ctx.lineWidth = 3.5;
        ctx.lineJoin = 'round';
        ctx.strokeRect(r.x, r.y, r.w, r.h);

        // 이전 던지기 마커
        const s = ST.Modes.session;
        if (s) {
          for (const m of s.markers) {
            const p = ST.Physics.project(m.x, m.y, T.WALL_Z);
            ctx.beginPath();
            ctx.arc(p.x, p.y, 9, 0, Math.PI * 2);
            ctx.strokeStyle = A.C.ink;
            ctx.lineWidth = 4.5;
            ctx.stroke();
            ctx.fillStyle = m.color;
            ctx.fill();
            A.text(ctx, m.label, p.x, p.y + 3.8, { size: 10, ink: null, fill: A.C.ink });
          }
        }
      } else {
        ctx.fillStyle = A.C.ink;
        ctx.fillRect(-v.ox - 20, -v.oy - 20, v.w + v.ox * 2 + 40, v.h + v.oy * 2 + 40);
      }

      // ---- 파티 동시 시뮬: 전원 찐득이 ----
      if (this.state === 'simul' && this.multi) {
        for (const m of this.multi) {
          if (m.done) continue;
          const pos = m.fall || m.st;
          const p = ST.Physics.project(pos.x, pos.y, T.WALL_Z);
          const S = ST.Sticky.TOY_R * T.PPM * p.s * 1.1;
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(m.fall ? m.fall.rot : m.st.angle);
          this.shape.draw(ctx, S, m.fall
            ? { wob: 1, t: this.time + m.player, mood: 'dizzy' }
            : { wob: m.st.wob, t: this.time + m.player, squash: m.st.squash, mood: m.st.mood, contacts: ST.Sticky.displayContacts(m.st, this.time) });
          ctx.restore();
          // 플레이어 색 링 + 이름표
          ctx.strokeStyle = m.color;
          ctx.lineWidth = 3;
          ctx.globalAlpha = 0.85;
          ctx.beginPath();
          ctx.arc(p.x, p.y, S + 9, 0, Math.PI * 2);
          ctx.stroke();
          ctx.globalAlpha = 1;
          A.text(ctx, m.name, p.x, p.y - S - 16, { size: 14, fill: m.color });
          if (!m.fall) this._drawGrip(p.x, p.y - S - 46, m.st.gh);
        }
      }

      // ---- 찐득이 ----
      if (this.state === 'stuck' && this.stuckSt) {
        const st = this.stuckSt;
        const p = ST.Physics.project(st.x, st.y, T.WALL_Z);
        const S = ST.Sticky.TOY_R * T.PPM * p.s * (this.shape.radius + 0.15);
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(st.angle);
        this.shape.draw(ctx, S, { wob: st.wob, t: this.time, squash: st.squash, mood: st.mood, contacts: ST.Sticky.displayContacts(st, this.time) });
        ctx.restore();
        // 그립 게이지
        this._drawGrip(p.x, p.y - S - 16, st.gh);
      } else if (this.state === 'fall' && this.fallAnim) {
        const fa = this.fallAnim;
        const p = ST.Physics.project(fa.x, fa.y, T.WALL_Z);
        const S = ST.Sticky.TOY_R * T.PPM * p.s * 1.1;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(fa.rot);
        this.shape.draw(ctx, S, { wob: 1, t: this.time, mood: 'dizzy' });
        ctx.restore();
      } else if (this.state === 'bounceoff' && this.bounceAnim) {
        const b = this.bounceAnim;
        const p = ST.Physics.project(b.x, b.y, b.z);
        const S = ST.Sticky.TOY_R * T.PPM * p.s * 1.1;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(b.rot);
        this.shape.draw(ctx, S, { wob: 1, t: this.time, mood: 'dizzy' });
        ctx.restore();
      } else if (this.state === 'floorflop' && this.flopAnim) {
        const f = this.flopAnim;
        const p = ST.Physics.project(f.x, 0.06, f.z);
        const S = ST.Sticky.TOY_R * T.PPM * p.s;
        ctx.save();
        ctx.translate(p.x, p.y);
        this.shape.draw(ctx, S, { squash: 0.45, mood: 'dizzy', t: this.time });
        ctx.restore();
      } else if (this.state === 'fly' && this.flight) {
        const f = this.flight;
        const p = ST.Physics.project(f.x, f.y, f.z);
        const S = ST.Sticky.TOY_R * T.PPM * p.s * 1.15;
        // 그림자
        const sh = ST.Physics.project(f.x, 0.02, f.z);
        ctx.beginPath();
        ctx.fillStyle = 'rgba(0,0,0,0.22)';
        ctx.ellipse(sh.x, sh.y, S * 0.7, S * 0.22, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(f.angle);
        this.shape.draw(ctx, S, { wob: 0.3, t: this.time, mood: 'excited', squash: 1.08 });
        ctx.restore();
      } else if (this.state === 'aim' || this.state === 'idle' || this.state === 'done') {
        if (this.shape && this.state !== 'done') {
          const t = this.toyScreen;
          const S = ST.Sticky.TOY_R * T.PPM * 0.82;
          // 그림자
          ctx.beginPath();
          ctx.fillStyle = 'rgba(0,0,0,0.28)';
          ctx.ellipse(REST.x, REST.y + 66, 52, 13, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.save();
          ctx.translate(t.x, t.y + (ST.Input.holding ? 0 : Math.sin(this.time * 2.2) * 4));
          ctx.rotate(this.aimRot || 0);
          this.shape.draw(ctx, S, { wob: ST.Input.holding ? 0.35 : 0.12, t: this.time, mood: 'happy' });
          ctx.restore();
          // 스핀 인디케이터 — 빠른 이중 호 (텍스트 없음)
          if (ST.Input.holding && Math.abs(ST.Input.spinCharge) > 2.5) {
            const dir = Math.sign(ST.Input.spinCharge);
            const spd = this.time * 9 * dir;
            ctx.lineCap = 'round';
            [[A.C.ink, 4.5], [A.C.blueHi, 0]].forEach(([col, extra]) => {
              ctx.strokeStyle = col;
              ctx.lineWidth = 5 + extra;
              ctx.beginPath();
              ctx.arc(t.x, t.y, S + 18, spd, spd + 1.3);
              ctx.stroke();
              ctx.lineWidth = 4 + extra;
              ctx.beginPath();
              ctx.arc(t.x, t.y, S + 31, spd + Math.PI, spd + Math.PI + 1.0);
              ctx.stroke();
            });
          }
          if (this.state === 'aim') {
            if (ST.Input.holding) {
              // 원형 드래그 중엔 속도 벡터가 회전해 예측이 무의미 → 커브 힌트로 대체
              if (this._spinActive()) this._drawCurveHint(t.x, t.y, S);
              else this._drawTraj();
            } else if (this._ghostOn || (this._idleT || 0) > 6) this._drawGhost();
          }
        }
      }

      // 조작 힌트
      if (this.hintT > 0 && this.state === 'aim') {
        ctx.globalAlpha = Math.min(1, this.hintT);
        A.text(ctx, ST.I18N.t('hint.flick'), 240, 558, { size: 19 });
        A.text(ctx, ST.I18N.t('hint.spin'), 240, 584, { size: 14, weight: 700, fill: A.C.yellowHi });
        ctx.globalAlpha = 1;
      }

      // 파워 게이지 (드래그 중 라이브 + 던진 직후 잔상)
      this._drawGaugeUI();

      // HUD
      this._drawHUD();

      // 배너
      if (this.banner) {
        const a = Math.min(1, this.banner.t / 0.3);
        // 크림 팻말이 살짝 튀어 들어온다. 차례 색은 글자에 싣는다
        const pop = 1 + 0.08 * Math.max(0, (this.banner.t - 1.05) / 0.15);
        ctx.globalAlpha = a;
        ctx.save();
        ctx.translate(240, 342);
        ctx.scale(pop, pop);
        A.pill(ctx, -170, -40, 340, 76, { r: 24, lip: 6, lw: 3.5 });
        A.icon(ctx, 'star', -138, -2, 11);
        A.icon(ctx, 'star', 138, -2, 11);
        const tc = this.turnColor === '#fff' ? A.C.green : this.turnColor;
        A.text(ctx, this.turnLabel, 0, 9, { size: 28, fill: tc, lw: 7 });
        ctx.restore();
        ctx.globalAlpha = 1;
      }

      ST.FX.draw(ctx);
      ST.Score.drawFloaters(ctx);
      ctx.restore();
    },

    /* 게이지 밴드: 현재 모형×맵에서 "붙는 세기" 구간을 플릭 속도(px/ms)로 환산.
     * 전패드 접촉 가정.
     *
     * 접선 성분(impulse 의 0.35·tangent 항)은 던지기가 빠를수록 같이 커진다. 예전처럼
     * 상수 0.4 를 빼면 관대한 벽일수록 오차가 벌어져 초록 존이 실제보다 넓게 보였다 —
     * 칠판은 표시 2.805 인데 실제 부착 한계가 2.42 였다(R11). 비례식으로 바꿨다.
     *
     * limit 과 sweet 은 성격이 달라 나누는 값이 다르다 (R14):
     *   limit 은 "여기까지는 붙는다"는 안전 하한이라 **최악**(비스듬한 던지기, 접선이
     *          가장 큰 경우)을 기준으로 잡아야 한다.
     *   sweet 은 "여기가 최적"이라는 목표점이라 **전형**(똑바로 던지기)을 기준으로
     *          잡아야 마커대로 던졌을 때 퍼펙트가 나온다.
     * 둘 다 최악 기준으로 나눴더니 sweet 이 퍼펙트 밴드 아래로 밀려서, 마커를 정확히
     * 따라도 12개 조합 중 2개(냉장고)에서만 퍼펙트가 나왔다. 분리 후 10개.
     * 검증: node tools/sim/gauge.js */
    _buildGaugeBand() {
      // 수식은 sticky.js 에 있다 (R15). 시뮬 하네스도 같은 함수를 쓴다 — 여기에 복사본을
      // 두지 않는다. limit 은 최악 기준 안전 하한, sweet 은 r(s)=SWEET 의 닫힌 해.
      this.gaugeBand = ST.Sticky.gaugeBand(this.shape, this.map, ST.Input.MIN_FLICK);
    },

    // 스핀 제스처 진행 중 판정 (스핀 호 표시 임계와 동일 + 최근 회전 입력)
    _spinActive() {
      return Math.abs(ST.Input.spinCharge) > 2.5 ||
        performance.now() - (ST.Input._lastSpinAt || 0) < 220;
    },

    // 커브 힌트: 착탄 예측 대신 "이만큼 이쪽으로 휜다" — 휜 화살표 (Magnus 방향과 일치)
    _drawCurveHint(tx, ty, S) {
      const I = ST.Input;
      const T = ST.Physics.TUNE;
      const dir = Math.sign(I.spinVel || I.spinCharge) || 1;
      const norm = Math.min(1, Math.abs(I.spinVel) * T.KSPIN / T.SPIN_MAX);
      const bend = dir * (24 + 76 * norm);
      const y0 = ty - S - 34;
      const cx = tx + bend * 0.15, cy = y0 - 62, ex = tx + bend, ey = y0 - 104;
      ctx.globalAlpha = 0.75 + 0.25 * Math.sin(this.time * 6);
      ctx.lineCap = ctx.lineJoin = 'round';
      const ang = Math.atan2(ey - cy, ex - cx); // 끝점 접선
      [[ST.Art.C.ink, 11], [ST.Art.C.blueHi, 5.5]].forEach(([col, lw]) => {
        ctx.strokeStyle = col;
        ctx.lineWidth = lw;
        ctx.beginPath();
        ctx.moveTo(tx, y0);
        ctx.quadraticCurveTo(cx, cy, ex, ey);
        ctx.moveTo(ex - Math.cos(ang - 0.5) * 15, ey - Math.sin(ang - 0.5) * 15);
        ctx.lineTo(ex, ey);
        ctx.lineTo(ex - Math.cos(ang + 0.5) * 15, ey - Math.sin(ang + 0.5) * 15);
        ctx.stroke();
      });
      ctx.globalAlpha = 1;
    },

    // 부분 궤적 미리보기: 현재 드래그 속도로 던졌을 때의 초반 50% 깊이까지 점선
    _drawTraj() {
      const I = ST.Input;
      if (I.liveSpeed < 0.12 || I.liveFlick.vy > -0.03) return;
      const T = ST.Physics.TUNE;
      const hw = ST.Physics.unproject(this.toyScreen.x, this.toyScreen.y, T.HOLD_Z);
      const f = ST.Physics.makeThrow(I.liveFlick, I.spinVel, hw);
      const spin = Math.abs(f.spin) > 4;
      const pts = [];
      for (let i = 0; i < 160; i++) {
        const res = ST.Physics.stepFlight(f, 1 / 120);
        if (i >= 3) pts.push(ST.Physics.project(f.x, f.y, f.z));
        if (res || f.z > T.WALL_Z * 0.5) break;
      }
      const base = Math.max(0, Math.min(0.65, (I.liveSpeed - 0.08) * 1.1)); // 약할수록 흐리게
      pts.forEach((p, i) => {
        const k = i / pts.length;
        ctx.globalAlpha = base * (1 - k * 0.8);
        ctx.beginPath();
        ctx.arc(p.x, p.y, (5.5 - k * 2.6) * Math.max(0.55, p.s), 0, Math.PI * 2);
        ctx.lineWidth = 3.5;
        ctx.strokeStyle = ST.Art.C.ink; // 밝은 벽·어두운 벽 모두에서 읽히게
        ctx.stroke();
        ctx.fillStyle = spin ? ST.Art.C.blueHi : '#fff';
        ctx.fill();
      });
      ctx.globalAlpha = 1;
    },

    /* 파워 게이지. 직구: 세기 vs 찹 존(초록)·과속(빨강)·무효(회색) + 스윗 라인.
     * 스핀 중: 파란 커브 충전 바로 크로스페이드 변신(_spinBlend) — 커브볼 모드 표현 */
    _drawGaugeUI() {
      const I = ST.Input;
      const B = this.gaugeBand;
      if (!B) return;
      const T = ST.Physics.TUNE;
      const live = this.state === 'aim' && I.holding;
      let sp = null, alpha = 1;
      if (live) {
        if (!this._spinActive()) sp = I.liveSpeed;
      } else if (this._lastGauge) {
        sp = this._lastGauge.speed;
        alpha = Math.min(1, this._lastGauge.t / 0.45);
      }
      if (!live && sp == null) return;
      const blend = live ? (this._spinBlend || 0) : 0;

      const A = ST.Art, C = A.C;
      const x = 20, w = 18, y1 = 700, hh = 260;
      const top = y1 - hh;
      const yAt = (v) => y1 - hh * Math.max(0, Math.min(1, v / B.max));
      ctx.lineJoin = ctx.lineCap = 'round';
      ctx.globalAlpha = alpha;
      // 튜브: 잉크 테두리 + 어두운 속
      A.rr(ctx, x, top, w, hh, w / 2);
      ctx.strokeStyle = C.ink; ctx.lineWidth = 7; ctx.stroke();
      ctx.fillStyle = '#4a3566'; ctx.fill();
      ctx.save();
      A.rr(ctx, x, top, w, hh, w / 2);
      ctx.clip();
      // 직구 존 — 스핀 모드로 갈수록 흐려짐
      if (blend < 0.98) {
        ctx.globalAlpha = alpha * (1 - blend);
        ctx.fillStyle = C.grey;                                    // 무효(너무 약함)
        ctx.fillRect(x, yAt(B.min), w, y1 - yAt(B.min));
        ctx.fillStyle = C.green;                                   // 찹 존
        ctx.fillRect(x, yAt(B.limit), w, yAt(B.min) - yAt(B.limit));
        ctx.fillStyle = C.red;                                     // 과속(튕김)
        ctx.fillRect(x, top, w, yAt(B.limit) - top);
        ctx.fillStyle = C.ink;                                     // 존 경계
        ctx.fillRect(x, yAt(B.limit) - 1.2, w, 2.4);
        ctx.fillRect(x, yAt(B.min) - 1.2, w, 2.4);
      }
      // 커브볼 모드 — 바 전체를 덮는 등속 셰브런 연출 (스핀량 표현 안 함, 요동 없음)
      if (blend > 0.02) {
        ctx.globalAlpha = alpha * blend;
        ctx.fillStyle = C.blue;
        ctx.fillRect(x, top, w, hh);
        const gap = 34;
        const off = this._chevPhase || 0; // 위로 흐르는 루프 (속도 = 스핀 각속도 연동, update에서 적분)
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 3.5;
        for (let yy = y1 + gap - off; yy > top - gap; yy -= gap) {
          ctx.beginPath();
          ctx.moveTo(x + 3, yy);
          ctx.lineTo(x + w / 2, yy - 8);
          ctx.lineTo(x + w - 3, yy);
          ctx.stroke();
        }
      }
      // 현재 세기 채움 (직구 라이브 / 던진 직후 잔상)
      const over = sp != null && sp > B.limit;
      if (sp != null) {
        ctx.globalAlpha = alpha * 0.6;
        ctx.fillStyle = '#fff';
        ctx.fillRect(x + 5, yAt(sp), w - 10, y1 - yAt(sp));
      }
      ctx.globalAlpha = alpha * 0.35;                              // 튜브 광택
      ctx.fillStyle = '#fff';
      ctx.fillRect(x + 2.5, top, 3, hh);
      ctx.restore();
      // 스윗 마커 — 양쪽 노란 쐐기 (튜브 밖으로 삐져나와 눈에 걸린다)
      if (blend < 0.98) {
        ctx.globalAlpha = alpha * (1 - blend);
        const ys = yAt(B.sweet);
        ctx.strokeStyle = C.ink; ctx.lineWidth = 6;
        ctx.beginPath(); ctx.moveTo(x - 5, ys); ctx.lineTo(x + w + 5, ys); ctx.stroke();
        ctx.strokeStyle = C.yellow; ctx.lineWidth = 3;
        ctx.stroke();
      }
      // 바늘
      if (sp != null) {
        ctx.globalAlpha = alpha * (sp >= B.min ? 1 : 0.6);
        const yc = yAt(sp);
        ctx.beginPath();
        ctx.moveTo(x + w + 5, yc);
        ctx.lineTo(x + w + 17, yc - 8);
        ctx.lineTo(x + w + 17, yc + 8);
        ctx.closePath();
        ctx.strokeStyle = C.ink; ctx.lineWidth = 4.5; ctx.stroke();
        ctx.fillStyle = over ? C.red : '#fff';
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    },

    // 고스트 손: 찐득이를 잡고 위로 스윽 미는 시연 (첫 던지기 전까지 루프)
    _drawGhost() {
      const cyc = this.time % 1.9;
      if (cyc > 1.35) return;
      const t = cyc / 1.35;
      const k = Math.pow(t, 1.8); // 천천히 잡고 → 가속하며 밀어올림 (플릭 리듬)
      const sx = 246, sy = 668, ex = 302, ey = 452;
      const x = sx + (ex - sx) * k, y = sy + (ey - sy) * k;
      const a = t < 0.12 ? t / 0.12 : t > 0.72 ? Math.max(0, (1 - t) / 0.28) : 1;
      ctx.globalAlpha = a * 0.9;
      const kb = Math.pow(Math.max(0, t - 0.22), 1.8); // 꼬리 잔상
      ctx.lineCap = 'round';
      ctx.strokeStyle = ST.Art.C.ink;
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.moveTo(sx + (ex - sx) * kb, sy + (ey - sy) * kb);
      ctx.lineTo(x, y);
      ctx.stroke();
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 4.5;
      ctx.stroke();
      ST.Art.icon(ctx, 'hand', x, y + 4, 30);
      ctx.globalAlpha = 1;
    },

    _drawGrip(x, y, gh) {
      const C = ST.Art.C;
      const g = Math.max(0, Math.min(1, gh));
      ST.Art.bar(ctx, x - 32, y, 64, 10, g, g > 0.5 ? C.green : g > 0.25 ? C.yellow : C.red);
    },

    _drawHUD() {
      const s = ST.Modes.session;
      if (!s) return;
      const A = ST.Art, C = A.C;

      // ── 1행: 좌 턴 라벨 칩 / 우 점수 칩 (상단 밴드 안, 벽과 분리)
      ctx.font = A.font(15);
      const tw = ctx.measureText(this.turnLabel).width;
      A.pill(ctx, 10, 8, tw + 26, 28);
      A.text(ctx, this.turnLabel, 23, 27.5, { size: 15, align: 'left', ink: null, fill: C.ink });

      if (this.ts || this.state === 'simul') {
        let scoreTxt = '0';
        if (this.ts) scoreTxt = Math.round(this.ts.holdScore + this.ts.throwBonus).toLocaleString();
        ctx.font = A.font(21);
        const sw = Math.max(74, ctx.measureText(scoreTxt).width + 48);
        A.pill(ctx, 470 - sw, 8, sw, 30, { fill: C.yellow });
        A.icon(ctx, 'star', 470 - sw + 17, 23.5, 8);
        A.text(ctx, scoreTxt, 458, 30.5, { size: 21, align: 'right', ink: null, fill: C.ink });
        if (this.state === 'stuck' && this.stuckSt) {
          const ht = this.stuckSt.holdTime.toFixed(1) + 's  ×' + this.curMult;
          ctx.font = A.font(14);
          const hw = ctx.measureText(ht).width + 42;
          // 점수 칩 왼쪽, 같은 줄 — 아랫줄은 플레이어 칩 자리다 (파티에서 겹친다)
          const hx = 470 - sw - 8 - hw;
          A.pill(ctx, hx, 11, hw, 24, { fill: C.blueHi, lip: 2 });
          A.icon(ctx, 'clock', hx + 15, 23, 6.5);
          A.text(ctx, ht, hx + hw - 11, 28, { size: 14, align: 'right', ink: null, fill: C.ink });
        }
      }

      // ── 2행: 플레이어 칩 가로 나열 (시뮬 중 실시간 합산).
      // 5명부터는 두 줄이 된다 — 칩을 줄여 벽 상단(y≈86) 위에 두 줄이 다 들어가게 한다
      const many = s.players.length > 4;
      const ch = many ? 18 : 23, fs = many ? 11.5 : 13, pitch = many ? 21 : 31;
      let xx = 10;
      let yy = many ? 44 : 46;
      s.players.forEach((pl, i) => {
        let tot = pl.total;
        let liveNow = false;
        if (this.state === 'simul' && this.multi) {
          const m = this.multi.find((mm) => mm.player === i);
          if (m) {
            tot += m.done ? (m.result || 0) : Math.round(m.ts.holdScore + m.ts.throwBonus);
            liveNow = !m.done;
          }
        }
        const hi = this.state === 'simul' ? liveNow : i === s.cur;
        const label = pl.name + ' ' + tot.toLocaleString();
        ctx.font = A.font(fs);
        const w = ctx.measureText(label).width + 32;
        if (xx + w > 470) { xx = 10; yy += pitch; }
        // 차례인 칩은 노랗게 떠 있고, 나머지는 가라앉아 있다 (죽은 게 아니라 대기)
        const lift = many ? 0 : 1;
        A.pill(ctx, xx, hi ? yy - lift : yy + lift, w, ch, { fill: hi ? C.yellowHi : C.creamLip, lip: hi ? (many ? 2 : 3) : 1, lw: many ? 2 : 2.5, gloss: hi });
        const cy = (hi ? yy - lift : yy + lift) + ch / 2;
        ctx.beginPath();
        ctx.arc(xx + 13, cy, many ? 4 : 5, 0, Math.PI * 2);
        ctx.strokeStyle = C.ink; ctx.lineWidth = 3; ctx.stroke();
        ctx.fillStyle = pl.color;
        ctx.fill();
        A.text(ctx, label, xx + 23, cy + fs * 0.37, { size: fs, align: 'left', ink: null, fill: C.ink });
        xx += w + (many ? 6 : 8);
      });
    },
  };

  ST.Game = Game;

  // ---------------- 메인 루프 ----------------
  let last = performance.now();
  let lastW = 0, lastH = 0;
  function loop(now) {
    requestAnimationFrame(loop);
    // 뷰포트 변화 감지 (iframe/pane 표시 지연, itch.io 임베드 대응)
    if (window.innerWidth !== lastW || window.innerHeight !== lastH) {
      lastW = window.innerWidth; lastH = window.innerHeight;
      if (lastW > 0 && lastH > 0) resize();
    }
    let dt = (now - last) / 1000;
    last = now;
    if (dt > 0.1) dt = 0.1;

    if (ST.FX.hitstop > 0) {
      ST.FX.hitstop -= dt;
    } else {
      Game.update(dt);
      ST.FX.update(dt);
      ST.Score.updateFloaters(dt);
    }
    Game.render();
  }

  // ---------------- 부트 ----------------
  function boot() {
    resize();
    ST.Input.init(canvas);
    Game.bindInput();
    Game.setup('man', 'room'); // 타이틀 뒤 배경 씬
    ST.Achievements.sync();    // 업적이 생기기 전 세이브가 이미 넘긴 조건을 조용히 정산
    ST.UI.init();
    requestAnimationFrame((t) => { last = t; requestAnimationFrame(loop); });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();

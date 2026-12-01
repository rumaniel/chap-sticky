/* 찐득이 토스 - 입력: 드래그 플릭 던지기 + 원형 드래그 스핀(커브볼)
 * 포인터 이벤트 통합(마우스/터치). 가상 좌표계 사용.
 */
window.ST = window.ST || {};

(function () {
  const SAMPLE_MS = 160;   // 위치 샘플 보관 시간
  const FLICK_MS = 90;     // 플릭 속도 계산 구간
  const MIN_FLICK = 0.38;  // px/ms 미만이면 던지기 취소
  const SPIN_R_MIN = 10;   // 스핀 인식 최소 반경(px)

  /* 손가락 속도 → 던지기 세기 배율. 1 = 1.1.1 까지의 값.
   * 플레이테스트(2026-12-01)에서 "살살 던져야 간신히 붙는다"는 평이 나왔다. 기본 벽(거실)에서
   * 붙는 손가락 속도가 초속 5~28cm 이고 그 위는 튕긴다 — 평소의 플릭보다 느리다.
   * 배율을 낮추면 같은 세기를 내는 데 더 빠른 손놀림이 필요해진다. 물리·게이지·판정은 배율을
   * 곱한 뒤의 값을 쓰므로 밸런스와 시뮬 기준선은 그대로다.
   * 0.5 는 internal 트랙 빌드로 폰에서 확인한 값이다 (2026-12-01, R21). 주소에 ?sens=1 을 붙이면 예전 값 */
  let SENS = 0.5;
  try {
    const m = typeof location !== 'undefined' && /[?&]sens=([0-9.]+)/.exec(location.search);
    if (m) SENS = Math.max(0.2, Math.min(1.5, Number(m[1]) || 1));
  } catch (e) { /* 주소를 못 읽으면 기본값 */ }

  const samples = []; // {x, y, t}
  let holding = false;
  let enabled = false;
  let spinAccum = 0;      // 누적 회전(rad, 부호 = 방향)
  let spinVel = 0;        // 현재 각속도(rad/s)
  let lastAngle = null;
  let grabOffset = { x: 0, y: 0 };

  const Input = {
    holding: false,
    MIN_FLICK,
    get sens() { return SENS; },
    pos: { x: 0, y: 0 },       // 현재 포인터(가상 좌표)
    spinCharge: 0,             // 시각화용 누적 스핀
    spinVel: 0,
    liveFlick: { vx: 0, vy: 0 }, // 드래그 중 실시간 플릭 속도 추정(px/ms, EMA)
    liveSpeed: 0,
    onGrab: null, onHoldMove: null, onThrow: null, onCancel: null, onTap: null,
    grabTest: null,            // (x,y)=>bool 잡기 허용 판정

    enable() { enabled = true; },
    disable() { enabled = false; this._reset(); },

    // 매 프레임: 스핀 동작을 멈추면 이펙트/스핀 자연 소멸 (커브볼 해제)
    tick(dt) {
      if (!holding) return;
      const now = performance.now();
      // 포인터가 멈추면 라이브 속도도 자연 감쇠 (놓는 순간 계산과 일관)
      if (now - (this._lastMoveAt || 0) > 70) {
        const kv = Math.exp(-dt * 7);
        this.liveFlick.vx *= kv;
        this.liveFlick.vy *= kv;
        this.liveSpeed = Math.hypot(this.liveFlick.vx, this.liveFlick.vy);
      }
      if (now - (this._lastSpinAt || 0) > 160) {
        const k = Math.exp(-dt * 5.5);
        spinVel *= k;
        spinAccum *= k;
        if (Math.abs(spinAccum) < 0.4) spinAccum = 0;
        if (Math.abs(spinVel) < 0.3) spinVel = 0;
        this.spinCharge = spinAccum;
        this.spinVel = spinVel;
      }
    },

    /* 화면 여백이 바뀌어 가상 좌표가 튀었다 (main.js resize) — 쥔 상태는 두고 속도 표본만 버린다 */
    dropSamples() { samples.length = 0; },

    _reset() {
      holding = false; this.holding = false;
      samples.length = 0;
      spinAccum = 0; spinVel = 0; lastAngle = null;
      this.spinCharge = 0; this.spinVel = 0;
      this.liveFlick.vx = 0; this.liveFlick.vy = 0; this.liveSpeed = 0;
    },

    _toVirtual(e) {
      return ST.View.toVirtual(e.clientX, e.clientY, ST.canvas.getBoundingClientRect(), ST.view);
    },

    _centroid(now) {
      // 최근 250ms 평균 위치(스핀 중심 추정)
      let sx = 0, sy = 0, n = 0;
      for (const s of samples) {
        if (now - s.t < 250) { sx += s.x; sy += s.y; n++; }
      }
      return n ? { x: sx / n, y: sy / n } : null;
    },

    _down(e) {
      if (!enabled) return;
      const p = this._toVirtual(e);
      this.pos = p;
      if (this.grabTest && !this.grabTest(p.x, p.y)) {
        if (this.onTap) this.onTap(p);
        return;
      }
      holding = true; this.holding = true;
      samples.length = 0;
      spinAccum = 0; spinVel = 0; lastAngle = null;
      samples.push({ x: p.x, y: p.y, t: performance.now() });
      if (this.onGrab) this.onGrab(p);
    },

    _move(e) {
      if (!enabled || !holding) return;
      const p = this._toVirtual(e);
      this.pos = p;
      const now = performance.now();
      samples.push({ x: p.x, y: p.y, t: now });
      while (samples.length && now - samples[0].t > SAMPLE_MS) samples.shift();

      // 스핀: 이동 중심 대비 각도 변화 누적
      const c = this._centroid(now);
      if (c) {
        const dx = p.x - c.x, dy = p.y - c.y;
        const r = Math.hypot(dx, dy);
        if (r > SPIN_R_MIN) {
          const a = Math.atan2(dy, dx);
          if (lastAngle != null) {
            let d = a - lastAngle;
            if (d > Math.PI) d -= Math.PI * 2;
            if (d < -Math.PI) d += Math.PI * 2;
            if (Math.abs(d) < 1.2) { // 급점프 노이즈 제거
              spinAccum += d;
              const prev = samples[samples.length - 2];
              const dt = prev ? (now - prev.t) / 1000 : 0.016;
              if (dt > 0) spinVel = spinVel * 0.75 + (d / dt) * 0.25;
              if (Math.abs(d) > 0.03) this._lastSpinAt = now;
            }
          }
          lastAngle = a;
        } else {
          lastAngle = null;
        }
      }
      // 스핀 감쇠(가만히 있으면 풀림)
      spinVel *= 0.995;
      this.spinCharge = spinAccum;
      this.spinVel = spinVel;

      // 라이브 플릭 추정: 놓는 순간(_up)과 같은 FLICK_MS 윈도우 → EMA
      let wf = null;
      for (const s of samples) {
        if (now - s.t <= FLICK_MS) { wf = s; break; }
      }
      const wl = samples[samples.length - 1];
      if (wf && wl.t > wf.t) {
        const dtw = wl.t - wf.t;
        this.liveFlick.vx = this.liveFlick.vx * 0.55 + ((wl.x - wf.x) / dtw) * SENS * 0.45;
        this.liveFlick.vy = this.liveFlick.vy * 0.55 + ((wl.y - wf.y) / dtw) * SENS * 0.45;
        this.liveSpeed = Math.hypot(this.liveFlick.vx, this.liveFlick.vy);
      }
      this._lastMoveAt = now;

      if (this.onHoldMove) this.onHoldMove(p);
    },

    _up(e) {
      if (!enabled || !holding) return;
      holding = false; this.holding = false;
      const now = performance.now();
      const p = this._toVirtual(e);
      samples.push({ x: p.x, y: p.y, t: now });

      // 플릭 속도: 최근 FLICK_MS 구간
      let first = null;
      for (const s of samples) {
        if (now - s.t <= FLICK_MS) { first = s; break; }
      }
      const last = samples[samples.length - 1];
      let flick = { vx: 0, vy: 0 };
      if (first && last && last.t > first.t) {
        const dt = last.t - first.t;
        flick = { vx: ((last.x - first.x) / dt) * SENS, vy: ((last.y - first.y) / dt) * SENS };
      }
      const speed = Math.hypot(flick.vx, flick.vy);
      const spinOut = { charge: spinAccum, vel: spinVel };
      this._reset();

      if (speed < MIN_FLICK || flick.vy > -0.1) {
        // 너무 약하거나 위로 던지지 않음 → 취소 (속도 전달 = 게이지 피드백용)
        if (this.onCancel) this.onCancel(speed);
        return;
      }
      if (this.onThrow) this.onThrow(flick, spinOut);
    },

    init(canvas) {
      canvas.addEventListener('pointerdown', (e) => { e.preventDefault(); canvas.setPointerCapture(e.pointerId); this._down(e); });
      canvas.addEventListener('pointermove', (e) => { e.preventDefault(); this._move(e); });
      canvas.addEventListener('pointerup', (e) => { e.preventDefault(); this._up(e); });
      canvas.addEventListener('pointercancel', () => { if (holding) { this._reset(); if (this.onCancel) this.onCancel(); } });
      canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    },
  };

  ST.Input = Input;
})();

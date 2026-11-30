/* 찐득이 토스 - 모형(Shape) 레지스트리
 * 좌표계: 로컬 단위 좌표 -1..1 (x 오른쪽 +, y 아래 +)
 * stickyPoints: 끈적임 부위 — 부착 판정·크롤다운 피벗에 사용
 *
 * 그림 규칙은 art.js 에 있다. 모든 모형은 두 번 그린다 —
 *   1) 실루엣 패스: 각 부위를 외곽선 두께만큼 부풀려 잉크색으로
 *   2) 면 패스: 원래 크기로 색을 덮는다
 * 부위마다 따로 테두리를 치면 팔·몸통이 겹치는 자리에 이음선이 생긴다. 실루엣을 먼저
 * 깔면 바깥 윤곽만 남는다. ST.Art 는 draw 안에서만 참조한다 (tools/sim 은 이 파일을
 * DOM 없이 로드하고 draw 를 부르지 않는다).
 */
window.ST = window.ST || {};

(function () {
  const TAU = Math.PI * 2;

  // 외곽선 두께. 벽에 붙은 찐득이는 S≈25px 라 하한이 필요하다
  function outline(S) { return Math.max(1.7, S * 0.075); }

  function seg(ctx, x1, y1, x2, y2, w) {
    ctx.beginPath();
    ctx.lineWidth = w;
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }
  function disc(ctx, x, y, r) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();
  }
  function oval(ctx, x, y, rx, ry, rot) {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, rot || 0, 0, TAU);
    ctx.fill();
  }

  /* 2톤 덩어리: 그늘색으로 전체를 깔고, 기본색을 좌상으로 살짝 밀어 덮는다.
   * 클립 없이 우하단에 초승달 그늘이 남는다 (프레임당 최대 8마리라 클립은 아낀다). */
  function lump(ctx, x, y, rx, ry, base, dark) {
    ctx.fillStyle = dark;
    oval(ctx, x, y, rx, ry);
    ctx.fillStyle = base;
    oval(ctx, x - rx * 0.06, y - ry * 0.08, rx * 0.9, ry * 0.9);
  }

  function shine(ctx, x, y, r) {
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    oval(ctx, x, y, r, r * 0.6, -0.6);
    disc(ctx, x + r * 1.25, y + r * 0.55, r * 0.28);
  }

  /* 얼굴. s = 얼굴이 놓이는 덩어리의 반경 */
  function face(ctx, x, y, s, mood, ink) {
    const ex = s * 0.36, ey = y - s * 0.04;
    ctx.lineCap = ctx.lineJoin = 'round';
    ctx.strokeStyle = ink;

    if (mood === 'happy' || mood === 'excited') {
      ctx.fillStyle = 'rgba(255,105,150,0.55)';               // 볼터치
      oval(ctx, x - s * 0.62, y + s * 0.24, s * 0.16, s * 0.1);
      oval(ctx, x + s * 0.62, y + s * 0.24, s * 0.16, s * 0.1);
    }

    if (mood === 'dizzy') {
      const k = s * 0.14;
      ctx.lineWidth = s * 0.1;
      ctx.beginPath();
      [-ex, ex].forEach((dx) => {
        ctx.moveTo(x + dx - k, ey - k); ctx.lineTo(x + dx + k, ey + k);
        ctx.moveTo(x + dx + k, ey - k); ctx.lineTo(x + dx - k, ey + k);
      });
      ctx.stroke();
    } else {
      const big = mood === 'excited' || mood === 'worry';
      const rx = s * (big ? 0.165 : 0.15), ry = s * (big ? 0.23 : 0.2);
      ctx.fillStyle = ink;
      oval(ctx, x - ex, ey, rx, ry);
      oval(ctx, x + ex, ey, rx, ry);
      ctx.fillStyle = '#fff';                                  // 눈빛
      disc(ctx, x - ex - rx * 0.25, ey - ry * 0.38, rx * 0.42);
      disc(ctx, x + ex - rx * 0.25, ey - ry * 0.38, rx * 0.42);
      if (mood === 'excited') {
        disc(ctx, x - ex + rx * 0.32, ey + ry * 0.3, rx * 0.22);
        disc(ctx, x + ex + rx * 0.32, ey + ry * 0.3, rx * 0.22);
      }
      if (mood === 'worry') {                                  // 처진 눈썹 + 식은땀
        ctx.lineWidth = s * 0.085;
        ctx.beginPath();
        ctx.moveTo(x - ex - s * 0.2, ey - s * 0.3); ctx.lineTo(x - ex + s * 0.14, ey - s * 0.42);
        ctx.moveTo(x + ex + s * 0.2, ey - s * 0.3); ctx.lineTo(x + ex - s * 0.14, ey - s * 0.42);
        ctx.stroke();
        ctx.fillStyle = '#9be2ff';
        ctx.beginPath();
        ctx.moveTo(x + s * 0.8, y - s * 0.62);
        ctx.quadraticCurveTo(x + s * 0.98, y - s * 0.3, x + s * 0.8, y - s * 0.28);
        ctx.quadraticCurveTo(x + s * 0.62, y - s * 0.3, x + s * 0.8, y - s * 0.62);
        ctx.fill();
      }
    }

    // 입
    ctx.lineWidth = s * 0.09;
    ctx.beginPath();
    if (mood === 'happy') {
      ctx.arc(x, y + s * 0.2, s * 0.2, 0.12 * Math.PI, 0.88 * Math.PI);
      ctx.stroke();
    } else if (mood === 'worry') {
      ctx.moveTo(x - s * 0.18, y + s * 0.42);
      ctx.quadraticCurveTo(x - s * 0.09, y + s * 0.32, x, y + s * 0.42);
      ctx.quadraticCurveTo(x + s * 0.09, y + s * 0.52, x + s * 0.18, y + s * 0.42);
      ctx.stroke();
    } else if (mood === 'dizzy') {
      ctx.fillStyle = ink;
      oval(ctx, x, y + s * 0.4, s * 0.12, s * 0.15);
    } else { // excited — 벌린 입 + 혀
      ctx.arc(x, y + s * 0.24, s * 0.24, 0, Math.PI);
      ctx.closePath();
      ctx.fillStyle = ink;
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ff7a9c';
      oval(ctx, x, y + s * 0.4, s * 0.12, s * 0.07);
    }
  }

  // 끈적 부위 강조 (부착 중). 실루엣보다 먼저 그려 테두리 밖으로 번진 고리만 남긴다
  function stickyGlow(ctx, x, y, S) {
    ctx.fillStyle = 'rgba(255,236,110,0.75)';
    disc(ctx, x, y, S * 0.31);
  }

  // 끈적 패드: 밝은 면 + 작은 하이라이트
  function pad(ctx, x, y, r, light) {
    ctx.fillStyle = light;
    disc(ctx, x, y, r);
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    disc(ctx, x - r * 0.3, y - r * 0.32, r * 0.3);
  }

  /* opt: { wob:0..1 흔들림, t:시간, squash:1(1=원형), mood, contacts:Set(부착중 부위 id) } */
  const SHAPES = {

    // ============ 찐득맨 (기본) ============
    man: {
      id: 'man', name: '찐득맨', desc: '양손·양발이 끈적', unlock: 0,
      mass: 1.0, decayMod: 1.0, radius: 0.95, rollStep: Math.PI,
      color: '#7ee04d', dark: '#4bb83a', light: '#d9ff9c',
      stickyPoints: [
        { id: 'lh', x: -0.92, y: -0.50, grip: 1.0 },
        { id: 'rh', x: 0.92, y: -0.50, grip: 1.0 },
        { id: 'lf', x: -0.50, y: 0.92, grip: 1.0 },
        { id: 'rf', x: 0.50, y: 0.92, grip: 1.0 },
      ],
      draw(ctx, S, opt) {
        opt = opt || {};
        const wob = opt.wob || 0, t = opt.t || 0, sq = opt.squash || 1;
        const contacts = opt.contacts;
        const ink = ST.Art.C.ink, o = outline(S);
        ctx.save();
        ctx.scale(1 / sq, sq);
        ctx.lineCap = ctx.lineJoin = 'round';
        const sway = (ph) => Math.sin(t * 16 + ph) * wob * S * 0.10;

        // 끈적 부위 좌표(흔들림 적용) — 끝점은 stickyPoints 그대로
        const P = {};
        this.stickyPoints.forEach((p, i) => {
          P[p.id] = { x: p.x * S + sway(i * 2.1), y: p.y * S + sway(i * 2.1 + 1.3) * 0.6 };
        });
        const hy = -0.50 * S + sway(9) * 0.5;                 // 머리 (큰 머리 = 귀여움의 8할)
        const HR = 0.40 * S, LW = 0.22 * S, PR = 0.19 * S;
        const limbs = [
          [-0.24 * S, -0.02 * S, P.lh], [0.24 * S, -0.02 * S, P.rh],
          [-0.16 * S, 0.42 * S, P.lf], [0.16 * S, 0.42 * S, P.rf],
        ];

        this.stickyPoints.forEach((p) => {
          if (contacts && contacts.has(p.id)) stickyGlow(ctx, P[p.id].x, P[p.id].y, S);
        });

        // 1) 실루엣
        ctx.strokeStyle = ink; ctx.fillStyle = ink;
        limbs.forEach((l) => seg(ctx, l[0], l[1], l[2].x, l[2].y, LW + o * 2));
        this.stickyPoints.forEach((p) => disc(ctx, P[p.id].x, P[p.id].y, PR + o));
        oval(ctx, 0, 0.20 * S, 0.34 * S + o, 0.36 * S + o);
        disc(ctx, 0, hy, HR + o);

        // 2) 면
        ctx.strokeStyle = this.color;
        limbs.forEach((l) => seg(ctx, l[0], l[1], l[2].x, l[2].y, LW));
        lump(ctx, 0, 0.20 * S, 0.34 * S, 0.36 * S, this.color, this.dark);
        ctx.fillStyle = this.light;                           // 배
        oval(ctx, 0, 0.26 * S, 0.19 * S, 0.2 * S);
        this.stickyPoints.forEach((p) => pad(ctx, P[p.id].x, P[p.id].y, PR, this.light));
        lump(ctx, 0, hy, HR, HR, this.color, this.dark);
        shine(ctx, -0.17 * S, hy - 0.22 * S, 0.1 * S);
        face(ctx, 0, hy + 0.05 * S, HR, opt.mood || 'happy', ink);
        ctx.restore();
      },
    },

    // ============ 문어 ============
    octo: {
      id: 'octo', name: '문어찐득', desc: '다리 끝 8곳이 끈적', unlock: 10000,
      mass: 1.1, decayMod: 0.85, radius: 0.95, rollStep: Math.PI / 2,
      color: '#ff8fcf', dark: '#e0609f', light: '#ffd3ee',
      stickyPoints: (function () {
        // 전방위 방사형 8다리 — 어느 방향으로 굴러도 다음 다리가 벽에 닿는다
        const pts = [];
        for (let i = 0; i < 8; i++) {
          const a = -Math.PI / 2 + (i * Math.PI) / 4;
          const r = i % 2 ? 0.92 : 0.78;
          pts.push({ id: 't' + i, x: Math.cos(a) * r, y: Math.sin(a) * r, grip: 0.55 });
        }
        return pts;
      })(),
      draw(ctx, S, opt) {
        opt = opt || {};
        const wob = opt.wob || 0, t = opt.t || 0, sq = opt.squash || 1;
        const contacts = opt.contacts;
        const ink = ST.Art.C.ink, o = outline(S);
        ctx.save();
        ctx.scale(1 / sq, sq);
        ctx.lineCap = ctx.lineJoin = 'round';
        const sway = (ph) => Math.sin(t * 14 + ph) * wob * S * 0.12;

        // 다리 (R2): 밑동을 두껍게 한 번 더 그어 테이퍼를 만들고, 제어점을 반경의 수직
        // 방향으로 밀어 한쪽으로 말리게 한다. 패드가 반경 0.78~0.92 라 다리가 길 수 없다.
        // 끝점(stickyPoints)은 그대로 — 물리 불변.
        const legs = this.stickyPoints.map((p, i) => ({
          id: p.id,
          tx: p.x * S + sway(i * 1.7), ty: p.y * S + sway(i * 1.7 + 2) * 0.6,
          mx: (p.x * 0.60 - p.y * 0.18) * S + sway(i * 1.3) * 0.5,
          my: (p.y * 0.60 + p.x * 0.18) * S,
          bx: p.x * 0.2 * S, by: p.y * 0.2 * S,
        }));
        const strokeLegs = (extra) => {
          legs.forEach((l) => {
            ctx.beginPath();
            ctx.lineWidth = S * 0.21 + extra;
            ctx.moveTo(l.bx, l.by);
            ctx.quadraticCurveTo((l.bx + l.mx) / 2, (l.by + l.my) / 2, l.mx, l.my);
            ctx.stroke();
            ctx.beginPath();
            ctx.lineWidth = S * 0.16 + extra;
            ctx.moveTo(l.bx, l.by);
            ctx.quadraticCurveTo(l.mx, l.my, l.tx, l.ty);
            ctx.stroke();
          });
        };
        const hy = -0.1 * S + sway(5) * 0.4;
        const PR = 0.135 * S;

        legs.forEach((l) => { if (contacts && contacts.has(l.id)) stickyGlow(ctx, l.tx, l.ty, S * 0.85); });

        // 1) 실루엣
        ctx.strokeStyle = ink; ctx.fillStyle = ink;
        strokeLegs(o * 2);
        legs.forEach((l) => disc(ctx, l.tx, l.ty, PR + o));
        oval(ctx, 0, hy, 0.47 * S + o, 0.50 * S + o);

        // 2) 면
        ctx.strokeStyle = this.color;
        strokeLegs(0);
        legs.forEach((l) => pad(ctx, l.tx, l.ty, PR, this.light));
        lump(ctx, 0, hy, 0.47 * S, 0.50 * S, this.color, this.dark);
        ctx.fillStyle = this.light;                           // 이마 점박이
        disc(ctx, 0.2 * S, hy - 0.3 * S, 0.055 * S);
        disc(ctx, 0.31 * S, hy - 0.17 * S, 0.035 * S);
        disc(ctx, 0.08 * S, hy - 0.38 * S, 0.03 * S);
        shine(ctx, -0.2 * S, hy - 0.27 * S, 0.11 * S);
        face(ctx, 0, hy + 0.1 * S, 0.42 * S, opt.mood || 'happy', ink);
        ctx.restore();
      },
    },

    // ============ 별 ============
    star: {
      id: 'star', name: '별찐득', desc: '꼭짓점 5곳이 끈적 · 가볍다', unlock: 45000,
      mass: 0.8, decayMod: 1.2, juiceMod: 1.12, radius: 0.95, rollStep: (2 * Math.PI) / 5,
      color: '#ffd23f', dark: '#f0a020', light: '#fff5b8',
      stickyPoints: (function () {
        const pts = [];
        for (let i = 0; i < 5; i++) {
          const a = -Math.PI / 2 + (i * 2 * Math.PI) / 5;
          pts.push({ id: 's' + i, x: Math.cos(a) * 0.95, y: Math.sin(a) * 0.95, grip: 0.75 });
        }
        return pts;
      })(),
      draw(ctx, S, opt) {
        opt = opt || {};
        const wob = opt.wob || 0, t = opt.t || 0, sq = opt.squash || 1;
        const contacts = opt.contacts;
        const ink = ST.Art.C.ink, o = outline(S);
        ctx.save();
        ctx.scale(1 / sq, sq);
        ctx.lineCap = ctx.lineJoin = 'round';
        const swell = 1 + Math.sin(t * 15) * wob * 0.08;
        // 통통한 별: 얇은 별 경로에 굵은 선을 둘러 꼭짓점을 둥글린다. 바깥 끝은 0.95 그대로
        const path = (k, dx, dy) => {
          ctx.beginPath();
          for (let i = 0; i < 10; i++) {
            const a = -Math.PI / 2 + (i * Math.PI) / 5;
            const r = (i % 2 === 0 ? 0.84 * swell : 0.44) * S * k;
            const x = Math.cos(a) * r + (dx || 0), y = Math.sin(a) * r + (dy || 0);
            i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
          }
          ctx.closePath();
        };
        const W = S * 0.22;

        this.stickyPoints.forEach((p) => {
          if (contacts && contacts.has(p.id)) stickyGlow(ctx, p.x * S * swell, p.y * S * swell, S * 0.9);
        });

        // 1) 실루엣
        path(1);
        ctx.strokeStyle = ink; ctx.lineWidth = W + o * 2; ctx.stroke();
        // 2) 면 — 그늘색 별 위에 기본색 별을 좌상으로 밀어 덮는다
        ctx.strokeStyle = this.dark; ctx.fillStyle = this.dark; ctx.lineWidth = W;
        ctx.stroke(); ctx.fill();
        path(0.9, -S * 0.03, -S * 0.045);
        ctx.strokeStyle = this.color; ctx.fillStyle = this.color; ctx.lineWidth = W;
        ctx.stroke(); ctx.fill();

        this.stickyPoints.forEach((p) => pad(ctx, p.x * S * swell * 0.9, p.y * S * swell * 0.9, S * 0.1, this.light));
        shine(ctx, -0.24 * S, -0.3 * S, 0.1 * S);
        face(ctx, 0, 0.06 * S, 0.36 * S, opt.mood || 'happy', ink);
        ctx.restore();
      },
    },
  };

  ST.Shapes = {
    all: SHAPES,
    list: ['man', 'octo', 'star'].map((k) => SHAPES[k]),
    get(id) { return SHAPES[id] || SHAPES.man; },
    totalGrip(shape) {
      return shape.stickyPoints.reduce((s, p) => s + p.grip, 0);
    },
    // 선택 카드 미리보기
    preview(canvas, id) {
      const ctx = canvas.getContext('2d');
      const s = ST.Shapes.get(id);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.save();
      ctx.translate(canvas.width / 2, canvas.height / 2);
      s.draw(ctx, canvas.width * 0.34, { mood: 'happy' });
      ctx.restore();
    },
  };
})();

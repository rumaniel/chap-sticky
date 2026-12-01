/* 찐득이 토스 - 아트 토큰 + 공용 드로잉
 *
 * 그림 규칙은 여기 한 곳에 있다. 방향을 바꾸려면 이 파일부터 고친다.
 *   · 전경(찐득이·스팟·UI)은 플럼 잉크 외곽선 하나로 통일한다. 검정은 쓰지 않는다
 *   · 배경 소품(벽 그림)은 잉크를 쓰지 않고 자기 색의 어두운 톤으로 얇게 긋는다 —
 *     전경과 선 굵기·색이 갈려야 찐득이가 벽에서 떠 보인다
 *   · 면은 2톤(기본 + 아래쪽 그늘) + 흰 하이라이트 하나. 그라디언트로 뭉개지 않는다
 *   · UI 는 크림 면 + 잉크 테두리 + 아랫입술(눌리는 두께)
 *
 * 이 파일은 DOM 이 있는 브라우저에서만 로드된다. tools/sim 은 shapes.js·materials.js 를
 * Node 에서 직접 읽으므로, 그 두 파일은 draw 함수 안에서만 ST.Art 를 참조한다.
 */
window.ST = window.ST || {};

(function () {
  const C = {
    ink: '#33204d',
    cream: '#fff7e3', creamLip: '#ecd9ae',
    green: '#7ee04d', greenHi: '#b9f57a', greenLip: '#3f9e2e',
    yellow: '#ffd23f', yellowHi: '#ffe98a', yellowLip: '#e09a12',
    blue: '#4cc4ff', blueHi: '#a6e6ff', blueLip: '#1f8fd0',
    red: '#ff5d5d', redHi: '#ffb0a6',
    pink: '#ff6fa5',
    violet: '#9a6bff', violetHi: '#c9b0ff', violetLip: '#6a3fd0',
    grey: '#bdb6cc',
  };
  // 한글 웹폰트는 싣지 않는다(에셋 0개, file:// 실행). 라틴·숫자만 둥근 서체가 있으면 쓴다.
  const FONT = '"Arial Rounded MT Bold","Malgun Gothic","Apple SD Gothic Neo","Noto Sans KR","Noto Sans CJK KR",sans-serif';

  function font(size, weight) { return (weight || 900) + ' ' + size + 'px ' + FONT; }

  /* 잉크 테두리 글자. o: { size, weight, fill, ink(null=테두리 없음), lw, align, base } */
  function text(ctx, s, x, y, o) {
    o = o || {};
    const size = o.size || 16;
    ctx.font = font(size, o.weight);
    ctx.textAlign = o.align || 'center';
    ctx.textBaseline = o.base || 'alphabetic';
    if (o.ink !== null) {
      ctx.lineJoin = 'round';
      ctx.lineWidth = o.lw || Math.max(3, size * 0.26);
      ctx.strokeStyle = o.ink || C.ink;
      ctx.strokeText(s, x, y);
    }
    ctx.fillStyle = o.fill || '#fff';
    ctx.fillText(s, x, y);
  }

  function rr(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, Math.max(0, Math.min(r, w / 2, h / 2)));
  }

  /* 젤리 필/패널: 잉크 테두리 + 아랫입술 + 윗광. o: { fill, r, lip, lw, gloss } */
  function pill(ctx, x, y, w, h, o) {
    o = o || {};
    const r = o.r != null ? o.r : h / 2;
    const lip = o.lip != null ? o.lip : 3;
    const lw = o.lw || 2.5;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = C.ink;
    ctx.fillStyle = C.ink;
    ctx.lineWidth = lw * 2;
    rr(ctx, x, y + lip, w, h, r); ctx.fill(); ctx.stroke();
    rr(ctx, x, y, w, h, r); ctx.stroke();
    ctx.fillStyle = o.fill || C.cream;
    ctx.fill();
    if (o.gloss !== false && h >= 14) {
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      rr(ctx, x + Math.min(r, h / 2) * 0.6, y + 2.5, w - Math.min(r, h / 2) * 1.2, Math.max(2, h * 0.2), h * 0.1);
      ctx.fill();
    }
  }

  /* 채움 바 (그립 게이지). frac 0..1 */
  function bar(ctx, x, y, w, h, frac, fill) {
    ctx.lineJoin = 'round';
    ctx.strokeStyle = C.ink; ctx.lineWidth = 5;
    rr(ctx, x, y, w, h, h / 2); ctx.stroke();
    ctx.fillStyle = '#4a3566'; ctx.fill();
    const f = Math.max(0, Math.min(1, frac));
    if (f > 0.02) {
      ctx.save();
      rr(ctx, x, y, w, h, h / 2); ctx.clip();
      ctx.fillStyle = fill;
      ctx.fillRect(x, y, w * f, h);
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.fillRect(x, y + 1, w * f, h * 0.32);
      ctx.restore();
    }
  }

  function starPath(ctx, x, y, R, inner) {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const r = i % 2 === 0 ? R : R * (inner || 0.5);
      i === 0 ? ctx.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r) : ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
    }
    ctx.closePath();
  }

  /* 캔버스 아이콘. (x,y) 중심, s 반경 */
  const ICONS = {
    star(ctx, x, y, s) {
      ctx.lineJoin = 'round';
      starPath(ctx, x, y, s, 0.52);
      ctx.strokeStyle = C.ink; ctx.lineWidth = Math.max(3, s * 0.42); ctx.stroke();
      ctx.fillStyle = C.yellowHi; ctx.fill();
    },
    clock(ctx, x, y, s) {
      ctx.beginPath(); ctx.arc(x, y, s, 0, Math.PI * 2);
      ctx.strokeStyle = C.ink; ctx.lineWidth = Math.max(3, s * 0.5); ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.fill();
      ctx.lineCap = 'round'; ctx.lineWidth = Math.max(1.5, s * 0.24);
      ctx.beginPath(); ctx.moveTo(x, y - s * 0.55); ctx.lineTo(x, y); ctx.lineTo(x + s * 0.4, y + s * 0.12); ctx.stroke();
    },
    /* 검지를 세운 장갑 손. (x,y) = 손끝 */
    hand(ctx, x, y, s) {
      const o = Math.max(2, s * 0.09);
      ctx.save();
      ctx.translate(x, y);
      ctx.lineCap = ctx.lineJoin = 'round';
      const shape = (pad, color) => {
        ctx.strokeStyle = color; ctx.fillStyle = color;
        ctx.lineWidth = s * 0.32 + pad;                       // 검지
        ctx.beginPath(); ctx.moveTo(0, s * 0.18); ctx.lineTo(0, s * 0.8); ctx.stroke();
        ctx.lineWidth = s * 0.26 + pad;                       // 엄지
        ctx.beginPath(); ctx.moveTo(-s * 0.42, s * 0.78); ctx.lineTo(-s * 0.22, s * 1.02); ctx.stroke();
        ctx.lineWidth = pad;                                  // 손바닥
        rr(ctx, -s * 0.2, s * 0.62, s * 0.78, s * 0.66, s * 0.24);
        ctx.fill(); if (pad) ctx.stroke();
      };
      shape(o * 2, C.ink);
      shape(0, '#fff');
      ctx.strokeStyle = C.ink; ctx.lineWidth = o * 0.8;       // 접힌 손가락 마디
      ctx.beginPath();
      ctx.moveTo(s * 0.2, s * 0.64); ctx.lineTo(s * 0.2, s * 0.86);
      ctx.moveTo(s * 0.4, s * 0.66); ctx.lineTo(s * 0.4, s * 0.86);
      ctx.stroke();
      ctx.restore();
    },
  };
  function icon(ctx, name, x, y, s) { ICONS[name](ctx, x, y, s); }

  /* DOM 아이콘 — 이모지는 플랫폼마다 생김새가 달라 쓰지 않는다 */
  const SVG = {
    trophy: '<path d="M7 4h10v5a5 5 0 0 1-10 0z" fill="#ffd23f"/><path d="M7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4M12 14v3"/><path d="M8 21h8v-2.5a1.5 1.5 0 0 0-1.5-1.5h-5A1.5 1.5 0 0 0 8 18.5z" fill="#ff9a3c"/>',
    target: '<circle cx="12" cy="12" r="9.5" fill="#fff"/><circle cx="12" cy="12" r="6" fill="#ff5d5d"/><circle cx="12" cy="12" r="2.5" fill="#fff"/>',
    party: '<path d="M8.5 15.5c0 2 1 3.5 0 6M16 15c0 2-1.2 3.5-.2 6"/><ellipse cx="8.5" cy="9" rx="5" ry="6.2" fill="#ff6fa5"/><ellipse cx="16.5" cy="9.5" rx="4.2" ry="5.4" fill="#4cc4ff"/>',
    retry: '<path d="M19.5 12a7.5 7.5 0 1 1-2.6-5.7" stroke-width="3"/><path d="M19.5 3v5.5H14" stroke-width="3"/>',
    medal: '<path d="M7.2 2.8h3.4l1.4 3.4 1.4-3.4h3.4l-2.6 7.6H9.8z" fill="#ff6fa5"/><circle cx="12" cy="15" r="6.2" fill="#ffd23f"/><path d="M12 12l.95 1.95 2.15.3-1.55 1.5.37 2.15L12 16.9l-1.92 1 .37-2.15-1.55-1.5 2.15-.3z" fill="#fff" stroke-width="1.2"/>',
    crown: '<path d="M4.5 19l-1.5-11 5 4.5L12 5l4 7.5L21 8l-1.5 11z" fill="#ffd23f"/>',
    lock: '<path d="M8.5 11V8a3.5 3.5 0 0 1 7 0v3"/><rect x="5.5" y="11" width="13" height="9.5" rx="2.5" fill="#ffd23f"/>',
    soundOn: '<path d="M4 9h4l5-4.5v15L8 15H4z" fill="#fff"/><path d="M16.5 9a4.2 4.2 0 0 1 0 6M19 6.5a8 8 0 0 1 0 11"/>',
    soundOff: '<path d="M4 9h4l5-4.5v15L8 15H4z" fill="#fff"/><path d="M16.5 9.5l5 5M21.5 9.5l-5 5"/>',
  };
  function svg(name) {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="' + C.ink +
      '" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">' + SVG[name] + '</svg>';
  }

  // ---------- 업적 아이콘 ----------
  /* 업적마다 그림 하나. 100×100 단위 좌표로 그리고 size 로 키운다 — 게임 안(작은 원)과
   * Play 게임즈 콘솔(512 PNG, tools/capture/brand.js)이 같은 함수를 쓴다.
   * Play 게임즈는 알림에서 아이콘을 원으로 자르므로 그림은 가운데 반경 40 안에 둔다.
   * 미달성 회색판은 Play 게임즈가 만들고, 게임 안에서는 CSS 필터로 뺀다. 글자는 숫자만 쓴다 */
  const ACH_BG = {
    FIRST_STICK: [C.blue, C.blueHi], GLASS: [C.violet, C.violetHi], OCTO: [C.yellow, C.yellowHi],
    FRIDGE: ['#3fbfa8', '#a5ecdf'], STAR: [C.violetLip, C.violet], HOLD_10: [C.green, C.greenHi],
    HOLD_15: [C.red, C.redHi], CURVE_15: [C.blueLip, C.blue], PERFECT_15: ['#ff9a3c', C.yellow],
    SPOT_R3: [C.pink, '#ffc0d8'], PARTY_8: [C.violet, C.violetHi], ALL_MAPS: [C.yellow, C.yellowHi],
  };
  function inkPen(ctx, lw) { ctx.strokeStyle = C.ink; ctx.lineWidth = lw; ctx.lineJoin = ctx.lineCap = 'round'; }
  function achToy(ctx, id, x, y, S, rot) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot || 0);
    ST.Shapes.get(id).draw(ctx, S, { mood: 'excited', t: 1.3, wob: 0.2 });
    ctx.restore();
  }
  function achDisc(ctx, x, y, r, fill, lw) {
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = fill; ctx.fill();
    inkPen(ctx, lw); ctx.stroke();
  }
  function achWatch(ctx, n) {
    inkPen(ctx, 5);
    rr(ctx, 43, 12, 14, 14, 4); ctx.fillStyle = C.cream; ctx.fill(); ctx.stroke();   // 꼭지
    achDisc(ctx, 50, 56, 29, '#fff', 5);
    text(ctx, n, 50, 68, { size: 33, fill: C.ink, ink: null });
  }
  const ACH_DRAW = {
    FIRST_STICK(ctx) { achToy(ctx, 'man', 51, 49, 34, -0.08); },
    OCTO(ctx) { achToy(ctx, 'octo', 50, 50, 36, -0.15); },
    STAR(ctx) { achToy(ctx, 'star', 50, 52, 32, 0.12); },
    GLASS(ctx) {
      inkPen(ctx, 5);
      rr(ctx, 22, 22, 56, 56, 8); ctx.fillStyle = '#d9f1ff'; ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(50, 22); ctx.lineTo(50, 78); ctx.moveTo(22, 50); ctx.lineTo(78, 50); ctx.stroke();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(29, 40); ctx.lineTo(40, 29); ctx.moveTo(58, 71); ctx.lineTo(71, 58); ctx.stroke();
    },
    FRIDGE(ctx) {
      inkPen(ctx, 5);
      rr(ctx, 29, 15, 42, 70, 9); ctx.fillStyle = '#fdf6e8'; ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(29, 42); ctx.lineTo(71, 42);
      ctx.moveTo(63, 25); ctx.lineTo(63, 33); ctx.moveTo(63, 51); ctx.lineTo(63, 63); ctx.stroke();
      achDisc(ctx, 40, 28, 4.5, C.red, 2.5);
      achDisc(ctx, 42, 58, 4.5, C.yellow, 2.5);
      achDisc(ctx, 52, 70, 4.5, C.blue, 2.5);
    },
    HOLD_10(ctx) { achWatch(ctx, '10'); },
    HOLD_15(ctx) { achWatch(ctx, '20'); },   // 문턱이 20초로 올랐다 (achievements.js)
    CURVE_15(ctx) {
      const path = () => { ctx.beginPath(); ctx.moveTo(22, 76); ctx.quadraticCurveTo(26, 22, 68, 32); };
      inkPen(ctx, 16); path(); ctx.stroke();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 8; path(); ctx.stroke();
      achDisc(ctx, 70, 33, 13, C.green, 4.5);
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.beginPath(); ctx.ellipse(66, 28, 4, 2.6, -0.6, 0, Math.PI * 2); ctx.fill();
    },
    PERFECT_15(ctx) {
      achDisc(ctx, 50, 50, 32, '#fff', 5);
      achDisc(ctx, 50, 50, 21, C.red, 4);
      achDisc(ctx, 50, 50, 10.5, '#fff', 4);
      starPath(ctx, 50, 50, 8, 0.5); inkPen(ctx, 3); ctx.stroke(); ctx.fillStyle = C.yellow; ctx.fill();
    },
    SPOT_R3(ctx) {
      // 별 넷 = 스팟 4개 (문턱이 3 → 4 로 올랐다)
      [[31, 32], [69, 32], [31, 68], [69, 68]].forEach(([x, y]) => {
        starPath(ctx, x, y, 14, 0.52); inkPen(ctx, 6); ctx.stroke(); ctx.fillStyle = C.yellowHi; ctx.fill();
      });
    },
    PARTY_8(ctx) {
      inkPen(ctx, 3);
      ctx.beginPath();
      ctx.moveTo(33, 56); ctx.quadraticCurveTo(40, 70, 44, 86);
      ctx.moveTo(67, 56); ctx.quadraticCurveTo(60, 70, 56, 86);
      ctx.moveTo(50, 54); ctx.lineTo(50, 87);
      ctx.stroke();
      const balloon = (x, y, rx, ry, fill) => {
        ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
        ctx.fillStyle = fill; ctx.fill(); inkPen(ctx, 4); ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.7)';
        ctx.beginPath(); ctx.ellipse(x - rx * 0.35, y - ry * 0.4, rx * 0.22, ry * 0.16, -0.6, 0, Math.PI * 2); ctx.fill();
      };
      balloon(32, 40, 14, 17, C.pink);
      balloon(68, 40, 14, 17, C.blue);
      balloon(50, 34, 15, 19, C.yellow);
    },
    ALL_MAPS(ctx) {
      // 벽 4종의 색 (materials.js 의 벽면과 같은 계열): 거실 · 칠판 · 유리창 · 냉장고
      [[19, 19, '#f4b584'], [52, 19, '#3f7a5c'], [19, 52, '#bfe6ff'], [52, 52, '#fdf6e8']].forEach(([x, y, fill]) => {
        inkPen(ctx, 4.5);
        rr(ctx, x, y, 29, 29, 6); ctx.fillStyle = fill; ctx.fill(); ctx.stroke();
      });
    },
  };
  function achIcon(ctx, id, size) {
    const bg = ACH_BG[id];
    ctx.save();
    ctx.scale(size / 100, size / 100);
    ctx.fillStyle = bg[0];
    ctx.fillRect(0, 0, 100, 100);
    ctx.fillStyle = bg[1];
    ctx.beginPath(); ctx.arc(50, 50, 41, 0, Math.PI * 2); ctx.fill();
    ACH_DRAW[id](ctx);
    ctx.restore();
  }

  ST.Art = { C, FONT, font, text, rr, pill, bar, starPath, icon, svg, achIcon };
})();

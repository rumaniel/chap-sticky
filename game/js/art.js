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

  ST.Art = { C, FONT, font, text, rr, pill, bar, starPath, icon, svg };
})();

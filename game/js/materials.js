/* 찐득이 토스 - 벽 머테리얼/맵 레지스트리
 * mat: grip(접착 배율), decay(그립 감쇠/초), flipPeriod(크롤 회전 주기 s),
 *      slideStep(플립당 하강 배율), slideCont(연속 미끄러짐 px/s), bounce(튕김 반발)
 * zone: 머테리얼 유효 영역(정규화). 밖 = 그립 없음(낙하)
 * noGrip: 같은 벽면 안의 그립 없는 세부 영역(창틀·테두리 등) — 멀티 머테리얼 존
 * rings: 과녁 (벽 정규화 좌표, 반경은 min(w,h) 비율), mults 배율
 * ringStyle: 과녁 띠의 색 { rgb, magnets? } — 벽 바탕과 대비되는 쪽으로 고른다
 * scene: 벽 바깥 방의 색 { ceil, side, floor[2](체크), seam }
 * drawWall(ctx, W, H): 벽 그림. W/100 을 단위로 비례해서 그린다 — 인게임 벽(약 880px)과
 *   선택 카드 미리보기(144px) 양쪽에서 불린다. 창살·손잡이·칠판 테두리처럼 "안 붙는"
 *   자리는 noGrip/zone 데이터에서 그대로 그린다. 눈에 보이는 것과 판정이 어긋나면 안 된다.
 *   과녁 안쪽에는 소품을 두지 않는다 (네 귀퉁이만).
 * spots: 보너스 스팟. 좌표는 벽 정규화(x 0=좌, y 0=위). 제약 두 가지 —
 *   (1) 크롤 경로가 실제로 지나는 구간 안에 둔다. 도달 가능 영역은 대략
 *       x 0.23~0.77 / y 0.22~0.95. 밖에 두면 영영 닿지 않는다 (R9).
 *   (2) 판정 원끼리 겹치면 안 된다. 판정 반경은 그려지는 원보다 크다
 *       (score.js: r*min(WALL_W,WALL_H) + TOY_R*0.5). 겹치면 두 스팟 어디에도
 *       안 닿아 보이는 자리에서 둘 다 터진다 (R13). r=0.06 이면 중심거리 > 0.50m,
 *       즉 정규화로 x 차 0.16 / y 차 0.19 이상 떨어뜨려야 한다.
 * 배치를 바꿨으면 tools/sim 으로 접촉률을 다시 잰다.
 */
window.ST = window.ST || {};

(function () {
  const MAPS = {

    // ============ 거실 벽 (기본) ============
    room: {
      id: 'room', name: '거실 벽', desc: '무난한 벽지 · 표준 그립', unlock: 0,
      mat: { grip: 1.0, decay: 0.055, flipPeriod: 1.15, slideStep: 1.0, slideCont: 0, bounce: 0.5 },      rings: { cx: 0.5, cy: 0.50, radii: [0.10, 0.20, 0.31, 0.44], mults: [5, 3, 2, 1] },
      ringStyle: { rgb: '176,96,44' },
      scene: { ceil: '#fff1dc', side: '#f4b584', floor: ['#dba06a', '#cb8c55'], seam: '#a86a3a' },
      /* 거실 소품 — 러그·소파·화분·협탁(바닥), 펜던트 조명(천장), 액자·커튼 창·선반(옆벽) */
      drawProps(c, room) {
        const P = ST.Props, S = P.S, F = P.F;
        const coral = '#f29a76', coralD = '#dd7f5c', wood = '#c98d52', cream = '#fde9c6', creamD = '#efcf9d';
        const frame = { frame: wood, mat: cream, art: coral };
        const win = { frame: wood, glass: '#fdf1d6', curtain: coral };
        P.onFace(c, room.sideL, 0.6, 0.95, 0.2, 0.27, (k) => F.frame(k, frame));
        P.onFace(c, room.sideL, 1.25, 2.3, 0.26, 0.47, (k) => F.curtainWindow(k, win));
        P.onFace(c, room.sideL, 3.0, 4.4, 0.3, 0.4, (k) => F.shelf(k, { plank: wood, items: [coral, cream, coralD, cream] }));
        P.onFace(c, room.sideR, 0.7, 1.3, 0.24, 0.34, (k) => F.frame(k, frame));
        P.onFace(c, room.sideR, 1.45, 1.9, 0.29, 0.36, (k) => F.frame(k, { frame: wood, mat: cream, art: creamD }));
        P.onFace(c, room.sideR, 2.6, 4.3, 0.26, 0.47, (k) => F.curtainWindow(k, win));
        [0.3, 0.7].forEach((u) => P.at(c, room.ceil(u, 1.15), (k) => S.pendant(k, { cord: wood, shade: coral })));
        // 바닥 — 뒤 → 앞. 가운데 통로(던지는 자리)와 왼쪽 게이지 띠는 비운다
        P.at(c, room.floor(0.84, 0.52), (k) => S.rug(k, { a: coral, b: cream }), 1.1);
        P.at(c, room.floor(0.87, 0.43), (k) => S.plant(k, { pot: wood, potDark: '#b0763f', leaf: coral, leafDark: coralD }), 1.25);
        P.at(c, room.floor(0.22, 0.43), (k) => S.stool(k, { top: coral, leg: wood }), 1.25);
        P.at(c, room.floor(0.12, 0.57), (k) => S.floorLamp(k, { shade: coral, pole: wood }), 1.15); // 키가 커서 앞줄에 (벽에 머리가 잘린다)
        P.at(c, room.floor(0.85, 0.7), (k) => S.box(k, { box: wood, rim: cream, stuff: [coral, creamD] }), 1.1);
        P.at(c, room.floor(0.14, 1.2), (k) => S.sofa(k, { body: cream, dark: creamD, cushion: coral }), 1.2);
        P.at(c, room.floor(0.86, 1.3), (k) => S.plant(k, { pot: wood, potDark: '#b0763f', leaf: coral, leafDark: coralD }), 1.7); // 3:5 화면에 잎이 안 걸치게 v 1.3
      },
      spots: [
        { x: 0.32, y: 0.70, r: 0.055, bonus: 150, icon: '★' },
        { x: 0.66, y: 0.58, r: 0.055, bonus: 150, icon: '★' },
      ],
      drawWall(ctx, W, H) {
        const u = W / 100;
        // 살구색 벽지 + 넓은 줄무늬 + 마름모 무늬
        ctx.fillStyle = '#ffdcae';
        ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = '#ffd09a';
        for (let i = 0; i < 10; i += 2) ctx.fillRect((i * W) / 10, 0, W / 10, H);
        ctx.fillStyle = 'rgba(255,168,96,0.5)';
        for (let cx = W / 20; cx < W; cx += W / 10) {
          for (let cy = H * 0.1; cy < H * 0.84; cy += H * 0.09) {
            const s = u * 0.85;
            ctx.beginPath();
            ctx.moveTo(cx, cy - s * 1.5); ctx.lineTo(cx + s, cy); ctx.lineTo(cx, cy + s * 1.5); ctx.lineTo(cx - s, cy);
            ctx.fill();
          }
        }
        // 천장 몰딩
        ctx.fillStyle = '#fff3dc';
        ctx.fillRect(0, 0, W, u * 2.6);
        ctx.fillStyle = '#e6ad72';
        ctx.fillRect(0, u * 2.6, W, u * 0.4);
        // 징두리 판벽 + 걸레받이
        const y0 = H * 0.87;
        ctx.fillStyle = '#fff3dc';
        ctx.fillRect(0, y0, W, H - y0);
        ctx.strokeStyle = '#ecd0a2';
        ctx.lineWidth = u * 0.5;
        for (let i = 0; i < 5; i++) {
          ctx.beginPath();
          ctx.roundRect((i * W) / 5 + u * 2.5, y0 + u * 3, W / 5 - u * 5, H - y0 - u * 6.5, u);
          ctx.stroke();
        }
        ctx.fillStyle = '#ffe6bd';
        ctx.fillRect(0, y0 - u * 1.2, W, u * 2.4);
        ctx.fillStyle = '#e0a66a';
        ctx.fillRect(0, y0 - u * 1.2, W, u * 0.35);
        ctx.fillRect(0, y0 + u * 1.2, W, u * 0.35);
        ctx.fillStyle = '#eac491';
        ctx.fillRect(0, H - u * 2, W, u * 2);

        ctx.lineJoin = ctx.lineCap = 'round';
        // 선반 + 화분 (좌상 — 과녁 밖)
        const px = W * 0.17, py = H * 0.17;
        ctx.fillStyle = 'rgba(170,90,40,0.16)';
        ctx.beginPath(); ctx.roundRect(px - u * 7.4, py + u * 0.6, u * 16, u * 2, u * 0.6); ctx.fill();
        ctx.strokeStyle = '#3f9a3e'; ctx.lineWidth = u * 0.4;
        [[-2.6, -6.2, -0.5], [0, -7.6, 0], [2.6, -6.2, 0.5]].forEach(([dx, dy, rot]) => {
          ctx.fillStyle = dx === 0 ? '#7ddc62' : '#62c955';
          ctx.beginPath(); ctx.ellipse(px + dx * u, py + dy * u, u * 1.5, u * 3, rot, 0, Math.PI * 2);
          ctx.fill(); ctx.stroke();
        });
        ctx.fillStyle = '#ff8f6b'; ctx.strokeStyle = '#b5523a';
        ctx.beginPath();
        ctx.moveTo(px - u * 3, py - u * 4.6); ctx.lineTo(px + u * 3, py - u * 4.6);
        ctx.lineTo(px + u * 2.2, py); ctx.lineTo(px - u * 2.2, py);
        ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#c9814a'; ctx.strokeStyle = '#8a5230';
        ctx.beginPath(); ctx.roundRect(px - u * 8, py, u * 16, u * 1.7, u * 0.6); ctx.fill(); ctx.stroke();

        // 액자 (우상 — 과녁·스팟 밖)
        const fx = W * 0.80, fy = H * 0.125, fw = u * 13, fh = u * 9.5;
        ctx.strokeStyle = '#8a5230'; ctx.lineWidth = u * 0.3;       // 걸이 줄
        ctx.beginPath();
        ctx.moveTo(fx - fw * 0.3, fy - fh / 2 - u); ctx.lineTo(fx, fy - fh / 2 - u * 3.4); ctx.lineTo(fx + fw * 0.3, fy - fh / 2 - u);
        ctx.stroke();
        ctx.fillStyle = 'rgba(170,90,40,0.18)';
        ctx.beginPath(); ctx.roundRect(fx - fw / 2 - u * 0.6, fy - fh / 2 - u * 0.2, fw + u * 2.6, fh + u * 2.6, u); ctx.fill();
        ctx.fillStyle = '#c9814a'; ctx.lineWidth = u * 0.45;
        ctx.beginPath(); ctx.roundRect(fx - fw / 2 - u * 1.2, fy - fh / 2 - u * 1.2, fw + u * 2.4, fh + u * 2.4, u); ctx.fill(); ctx.stroke();
        ctx.save();
        ctx.beginPath(); ctx.rect(fx - fw / 2, fy - fh / 2, fw, fh); ctx.clip();
        ctx.fillStyle = '#a6e4ff'; ctx.fillRect(fx - fw / 2, fy - fh / 2, fw, fh);
        ctx.fillStyle = '#ffe27a';
        ctx.beginPath(); ctx.arc(fx + fw * 0.24, fy - fh * 0.16, fw * 0.1, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#8fdc72';
        ctx.beginPath(); ctx.arc(fx - fw * 0.2, fy + fh * 0.7, fw * 0.36, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#6ccb5c';
        ctx.beginPath(); ctx.arc(fx + fw * 0.28, fy + fh * 0.78, fw * 0.32, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
        ctx.strokeStyle = '#8a5230'; ctx.lineWidth = u * 0.3;
        ctx.strokeRect(fx - fw / 2, fy - fh / 2, fw, fh);

        // 전등 스위치 (좌하)
        const sx = W * 0.085, sy = H * 0.76;
        ctx.fillStyle = '#fff8ea'; ctx.strokeStyle = '#d6b182'; ctx.lineWidth = u * 0.4;
        ctx.beginPath(); ctx.roundRect(sx - u * 2.4, sy - u * 3.4, u * 4.8, u * 6.8, u); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#ffd9a8';
        ctx.beginPath(); ctx.roundRect(sx - u * 0.9, sy - u * 1.8, u * 1.8, u * 3.6, u * 0.6); ctx.fill(); ctx.stroke();
      },
    },

    // ============ 유리창 ============
    glass: {
      id: 'glass', name: '유리창', desc: '미끌미끌! 살살 던져야 붙는다', unlock: 4000,
      // grip 0.85 -> 0.90 (R15). r=SWEET 해가 판별식 절벽(grip 0.831) 바로 위라
      // sweet 이 하강 구간 깊숙이(0.97) 내려앉아 낮게 착탄 -> 창틀에 걸렸다.
      // 0.90 이면 sweet 1.178 로 예전 값(1.107) 근처로 돌아온다. 절벽 여유 8% —
      // 더 내릴 거면 tools/sim/gauge.js 검사 5 를 먼저 볼 것. 냉장고와 최저 타이.
      mat: { grip: 0.90, decay: 0.085, flipPeriod: 0.85, slideStep: 1.25, slideCont: 26, bounce: 0.62 },      // 창틀 십자 = 그립 없음 (멀티 머테리얼 존) — 시각적 창틀 폭과 일치
      noGrip: [
        { x0: 0.484, y0: 0, x1: 0.516, y1: 1 },
        { x0: 0, y0: 0.484, x1: 1, y1: 0.516 },
      ],
      // 과녁을 우상 판유리로 — 창틀(노그립)을 피해서 노려야 함
      rings: { cx: 0.74, cy: 0.27, radii: [0.09, 0.17, 0.26, 0.36], mults: [6, 4, 2, 1] },
      ringStyle: { rgb: '255,255,255' },
      scene: { ceil: '#e6ecff', side: '#a3b6f5', floor: ['#f4f6ff', '#cdd7fa'], seam: '#8a9ce0' },
      /* 유리창 방 소품 — 화분·물뿌리개·장화·선인장(바닥), 매달린 화분(천장), 블라인드·가랜드·선반(옆벽) */
      drawProps(c, room) {
        const P = ST.Props, S = P.S, F = P.F;
        const blue = '#b9d8f5', blueD = '#8fb9e6', lav = '#cdbbee', lavD = '#b29fe0';
        const leaf = '#93c96b', leafD = '#6ea552', beige = '#eadcc6', beigeD = '#d3bf9f';
        const flags = { flags: [lav, '#ffffff', blue] };
        P.onFace(c, room.sideL, 0.55, 1.2, 0.2, 0.26, (k) => F.bunting(k, flags));
        P.onFace(c, room.sideL, 1.4, 2.4, 0.26, 0.45, (k) => F.blind(k, { roll: blueD, sheet: blue }));
        P.onFace(c, room.sideL, 3.0, 4.4, 0.3, 0.4, (k) => F.shelf(k, { plank: beigeD, items: [leaf, lav, leafD, blue] }));
        P.onFace(c, room.sideR, 0.6, 1.3, 0.2, 0.26, (k) => F.bunting(k, flags));
        P.onFace(c, room.sideR, 1.5, 2.5, 0.26, 0.45, (k) => F.blind(k, { roll: lavD, sheet: lav }));
        P.onFace(c, room.sideR, 3.0, 4.4, 0.24, 0.3, (k) => F.bunting(k, flags));
        const hang = { cord: blueD, leaf, leafDark: leafD, pot: lav };
        [0.22, 0.5, 0.78].forEach((u, i) => P.at(c, room.ceil(u, 1.05 + (i % 2) * 0.25), (k) => S.hangPlant(k, hang)));
        P.at(c, room.floor(0.12, 0.43), (k) => S.plant(k, { pot: lav, potDark: lavD, leaf, leafDark: leafD }), 1.4);
        P.at(c, room.floor(0.88, 0.43), (k) => S.stool(k, { top: beige, leg: beigeD }), 1.25);
        P.at(c, room.floor(0.21, 0.58), (k) => S.can(k, { body: blue, dark: blueD }), 1.2);
        P.at(c, room.floor(0.83, 0.58), (k) => S.cactus(k, { pot: lav, cactus: leaf, dark: leafD }), 1.3);
        P.at(c, room.floor(0.9, 0.7), (k) => S.cactus(k, { pot: blue, cactus: leafD, dark: leaf }), 1.2);
        P.at(c, room.floor(0.18, 1.2), (k) => S.boots(k, { boot: blue, sole: lavD }), 1.5);
        P.at(c, room.floor(0.84, 1.32), (k) => S.plant(k, { pot: blue, potDark: blueD, leaf, leafDark: leafD }), 1.8);
      },
      spots: [
        { x: 0.34, y: 0.82, r: 0.055, bonus: 200, icon: '🐦' },
        { x: 0.66, y: 0.72, r: 0.055, bonus: 200, icon: '☀' },
      ],
      drawWall(ctx, W, H) {
        const u = W / 100;
        const g = ctx.createLinearGradient(0, 0, 0, H);
        g.addColorStop(0, '#58c4ff'); g.addColorStop(0.65, '#a8e4ff'); g.addColorStop(1, '#e2f7ff');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, H);
        // 해 (좌상 판유리)
        const sx = W * 0.2, sy = H * 0.2;
        [[9.5, 0.3], [7, 0.45], [4.6, 1]].forEach(([r, a]) => {
          ctx.fillStyle = 'rgba(255,243,160,' + a + ')';
          ctx.beginPath(); ctx.arc(sx, sy, r * u, 0, Math.PI * 2); ctx.fill();
        });
        // 구름 — 바닥이 평평한 뭉게구름 + 아랫면 그늘
        const cloud = (x, y, k) => {
          const s = u * k;
          ctx.fillStyle = '#d6efff';
          ctx.beginPath(); ctx.roundRect(x - s * 7.5, y - s * 1.2, s * 15, s * 3.4, s * 1.7); ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.beginPath(); ctx.roundRect(x - s * 7.5, y - s * 2, s * 15, s * 3.4, s * 1.7); ctx.fill();
          ctx.beginPath();
          ctx.arc(x - s * 2.6, y - s * 2.2, s * 2.8, 0, Math.PI * 2);
          ctx.arc(x + s * 1.6, y - s * 3, s * 3.6, 0, Math.PI * 2);
          ctx.arc(x + s * 4.6, y - s * 1.4, s * 2.2, 0, Math.PI * 2);
          ctx.fill();
        };
        cloud(W * 0.36, H * 0.34, 0.8);
        cloud(W * 0.8, H * 0.63, 1);
        cloud(W * 0.17, H * 0.66, 0.75);
        // 언덕 + 나무
        ctx.fillStyle = '#a4e48e';
        ctx.beginPath(); ctx.ellipse(W * 0.2, H * 1.03, W * 0.42, H * 0.19, 0, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.ellipse(W * 0.84, H * 1.04, W * 0.46, H * 0.21, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#74d268';
        ctx.beginPath(); ctx.ellipse(W * 0.5, H * 1.1, W * 0.7, H * 0.19, 0, 0, Math.PI * 2); ctx.fill();
        [[0.1, 0.9, 1], [0.9, 0.885, 1.15], [0.6, 0.93, 0.8]].forEach(([nx, ny, k]) => {
          const x = nx * W, y = ny * H, s = u * k;
          ctx.fillStyle = '#9a6a45';
          ctx.fillRect(x - s * 0.4, y, s * 0.8, s * 3);
          ctx.fillStyle = '#4fbf5c';
          ctx.beginPath(); ctx.arc(x, y - s * 0.6, s * 2.2, 0, Math.PI * 2); ctx.fill();
        });
        // 유리 반사
        ctx.fillStyle = 'rgba(255,255,255,0.2)';
        [[0.3, 5], [0.4, 2.4], [0.86, 4]].forEach(([nx, w]) => {
          ctx.beginPath();
          ctx.moveTo(W * nx, 0); ctx.lineTo(W * nx + u * w, 0);
          ctx.lineTo(W * nx + u * w - H * 0.42, H); ctx.lineTo(W * nx - H * 0.42, H);
          ctx.fill();
        });
        // 창틀 — 십자 살은 noGrip 사각형 그대로 그린다 (보이는 폭 = 안 붙는 폭)
        // 바깥 테는 붙는 자리라 살과 같은 색으로 칠하지 않는다 (유리 가장자리의 푸른 그늘)
        const t = u * 1.2;
        ctx.fillStyle = 'rgba(40,120,190,0.35)';
        ctx.fillRect(0, 0, W, t); ctx.fillRect(0, H - t, W, t);
        ctx.fillRect(0, 0, t, H); ctx.fillRect(W - t, 0, t, H);
        (this.noGrip || []).forEach((r) => {
          const x = r.x0 * W, y = r.y0 * H, w = (r.x1 - r.x0) * W, h = (r.y1 - r.y0) * H;
          ctx.fillStyle = '#fff6e6';
          ctx.fillRect(x, y, w, h);
          ctx.fillStyle = '#cdb08a';
          if (h > w) { ctx.fillRect(x, y, u * 0.35, h); ctx.fillRect(x + w - u * 0.35, y, u * 0.35, h); }
          else { ctx.fillRect(x, y, w, u * 0.35); ctx.fillRect(x, y + h - u * 0.35, w, u * 0.35); }
        });
      },
    },

    // ============ 칠판 ============
    chalk: {
      id: 'chalk', name: '교실 칠판', desc: '착착 붙는다 · 오래 버티기 명당', unlock: 0,
      mat: { grip: 1.3, decay: 0.042, flipPeriod: 1.4, slideStep: 0.85, slideCont: 0, bounce: 0.42 },      // 나무 테두리 = 그립 없음, 칠판 안쪽만 유효
      zone: { x0: 0.045, y0: 0.045, x1: 0.955, y1: 0.94 },
      rings: { cx: 0.5, cy: 0.50, radii: [0.10, 0.20, 0.31, 0.44], mults: [4, 3, 2, 1] },
      ringStyle: { rgb: '255,255,255' },
      scene: { ceil: '#fff4d8', side: '#ffd98f', floor: ['#e3ab6c', '#d39654'], seam: '#ad7238' },
      /* 교실 소품 — 책상·가방·화분(바닥), 형광등(천장), 시계·게시판·지도·창문(옆벽).
       * 던지는 자리(가운데 통로)와 왼쪽 게이지 띠는 비운다. 화면이 길거나 넓을 때만 보이는 것이 많다 */
      drawProps(c, room) {
        const P = ST.Props, S = P.S, F = P.F;
        const wood = { top: '#f0c688', dark: '#557f5c' }; // 상판은 바닥보다 밝게, 다리는 칠판 초록 — 체크 바닥에 묻히지 않게
        const green = '#6f9f72', greenD = '#557f5c';
        // 옆벽 — 벽에서 멀어질수록(t↑) 가깝고 크다. 왼쪽: 시계 · 게시판 · 창문
        const board = { frame: '#d39a55', cork: '#f3b98c', note: '#fff3d6' };
        const win = { frame: '#d39a55', glass: '#a9d2ee', shine: 'rgba(255,255,255,0.65)' };
        P.onFace(c, room.sideL, 0.62, 0.98, 0.215, 0.275, (k) => F.clock(k, { rim: '#d39a55', face: '#fff7e3', hand: greenD }));
        P.onFace(c, room.sideL, 1.25, 2.2, 0.3, 0.47, (k) => F.board(k, board));
        P.onFace(c, room.sideL, 2.9, 4.6, 0.27, 0.47, (k) => F.window(k, win));
        // 오른쪽: 지도 · 창문
        P.onFace(c, room.sideR, 0.7, 1.75, 0.25, 0.45, (k) => F.map(k, { rod: greenD, sea: '#a9d2ee', land: green }));
        P.onFace(c, room.sideR, 2.5, 4.2, 0.27, 0.47, (k) => F.window(k, win));
        // 천장 형광등 두 줄 (긴 화면에서 HUD 위로 보인다)
        const light = { frame: '#ecd6a4', tube: '#ffffff' };
        [1.05, 2.1].forEach((t) => {
          P.onFace(c, room.ceil, 0.2, 0.42, t, t + 0.16, (k) => F.light(k, light));
          P.onFace(c, room.ceil, 0.58, 0.8, t, t + 0.16, (k) => F.light(k, light));
        });
        // 바닥 — 뒤 → 앞 순서로 그려야 겹침이 맞다. 벽 캐시가 이 위에 덮이므로 소품 머리가
        // 벽 밑(y≈461)보다 위로 올라가면 잘린다 → v 0.4 보다 앞에 둔다
        P.at(c, room.floor(0.88, 0.44), (k) => S.plant(k, { pot: '#d98a5c', potDark: '#bf7146', leaf: green, leafDark: greenD }), 1.25);
        P.at(c, room.floor(0.13, 0.43), (k) => S.chair(k, wood), 1.2);
        P.at(c, room.floor(0.19, 0.55), (k) => S.desk(k, wood), 1.2);
        P.at(c, room.floor(0.84, 0.66), (k) => S.bag(k, { body: green, pocket: '#f3b98c' }), 1.2);
        // 앞바닥 (긴 화면에서만 보인다)
        P.at(c, room.floor(0.2, 1.17), (k) => S.books(k, { a: green, b: '#d98a5c', page: '#fff3d6' }), 1.15);
        P.at(c, room.floor(0.82, 1.2), (k) => S.globe(k, { sea: '#a9d2ee', land: green, stand: greenD }), 1.25);
      },
      spots: [
        { x: 0.30, y: 0.62, r: 0.06, bonus: 120, icon: '100' },
        { x: 0.68, y: 0.55, r: 0.06, bonus: 120, icon: 'A+' },
      ],
      drawWall(ctx, W, H) {
        const u = W / 100, z = this.zone;
        ctx.fillStyle = '#2f7f60';
        ctx.fillRect(0, 0, W, H);
        const g = ctx.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, W * 0.6);
        g.addColorStop(0, 'rgba(130,225,175,0.22)'); g.addColorStop(1, 'rgba(130,225,175,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, H);
        ctx.lineCap = ctx.lineJoin = 'round';
        // 지우개 자국
        ctx.strokeStyle = 'rgba(255,255,255,0.045)';
        ctx.lineWidth = u * 7;
        [[0.1, 0.3, 0.45, 0.2], [0.5, 0.75, 0.9, 0.62], [0.2, 0.9, 0.6, 0.85]].forEach(([a, b, c, d]) => {
          ctx.beginPath(); ctx.moveTo(W * a, H * b); ctx.lineTo(W * c, H * d); ctx.stroke();
        });
        // 분필 낙서 (네 귀퉁이 — 과녁 밖)
        ctx.strokeStyle = 'rgba(255,255,255,0.5)';
        ctx.fillStyle = 'rgba(255,255,255,0.5)';
        ctx.lineWidth = u * 0.55;
        const dx = W * 0.13, dy = H * 0.16;                          // 해
        ctx.beginPath(); ctx.arc(dx, dy, u * 2.6, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath();
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          ctx.moveTo(dx + Math.cos(a) * u * 3.8, dy + Math.sin(a) * u * 3.8);
          ctx.lineTo(dx + Math.cos(a) * u * 5.2, dy + Math.sin(a) * u * 5.2);
        }
        ctx.stroke();
        ctx.beginPath();                                             // 별
        for (let i = 0; i < 10; i++) {
          const a = -Math.PI / 2 + (i * Math.PI) / 5, r = (i % 2 ? 1.7 : 3.8) * u;
          const x = W * 0.87 + Math.cos(a) * r, y = H * 0.16 + Math.sin(a) * r;
          i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
        }
        ctx.closePath(); ctx.stroke();
        const hx = W * 0.87, hy = H * 0.84, hs = u * 2.2;            // 하트
        ctx.beginPath();
        ctx.moveTo(hx, hy + hs * 1.3);
        ctx.bezierCurveTo(hx - hs * 2.4, hy - hs * 0.4, hx - hs * 1.1, hy - hs * 1.8, hx, hy - hs * 0.5);
        ctx.bezierCurveTo(hx + hs * 1.1, hy - hs * 1.8, hx + hs * 2.4, hy - hs * 0.4, hx, hy + hs * 1.3);
        ctx.stroke();
        ctx.font = '700 ' + Math.round(u * 3.6) + 'px sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText('1 + 1 = ?', W * 0.08, H * 0.87);

        // 나무 테두리 — zone 밖 띠를 그대로 칠한다 (보이는 테두리 = 안 붙는 테두리)
        const x0 = z.x0 * W, y0 = z.y0 * H, x1 = z.x1 * W, y1 = z.y1 * H;
        ctx.fillStyle = '#d0925a';
        ctx.fillRect(0, 0, W, y0); ctx.fillRect(0, y1, W, H - y1);
        ctx.fillRect(0, 0, x0, H); ctx.fillRect(x1, 0, W - x1, H);
        ctx.fillStyle = 'rgba(255,225,180,0.55)';                    // 윗면 광
        ctx.fillRect(0, 0, W, u * 0.7); ctx.fillRect(0, 0, u * 0.7, H);
        ctx.strokeStyle = '#a66f3f'; ctx.lineWidth = u * 0.3;        // 모서리 맞춤선
        ctx.beginPath();
        ctx.moveTo(0, 0); ctx.lineTo(x0, y0); ctx.moveTo(W, 0); ctx.lineTo(x1, y0);
        ctx.moveTo(0, H); ctx.lineTo(x0, y1); ctx.moveTo(W, H); ctx.lineTo(x1, y1);
        ctx.stroke();
        ctx.strokeStyle = '#8a5a34'; ctx.lineWidth = u * 0.6;
        ctx.strokeRect(x0, y0, x1 - x0, y1 - y0);
        // 분필 받침 + 분필·지우개
        const ty = y1 + u * 0.5, th = (H - y1) * 0.5;
        ctx.fillStyle = '#e6b07a'; ctx.strokeStyle = '#8a5a34'; ctx.lineWidth = u * 0.3;
        ctx.beginPath(); ctx.roundRect(W * 0.22, ty + th * 0.55, W * 0.56, th, u * 0.5); ctx.fill(); ctx.stroke();
        [['#ffffff', 0.3], ['#ffb3c7', 0.38], ['#ffe27a', 0.46]].forEach(([col, nx]) => {
          ctx.fillStyle = col;
          ctx.beginPath(); ctx.roundRect(W * nx, ty, u * 5.5, th * 0.7, u * 0.5); ctx.fill();
        });
        ctx.fillStyle = '#f4ead6';
        ctx.beginPath(); ctx.roundRect(W * 0.6, ty - th * 0.2, u * 8, th * 0.95, u * 0.5); ctx.fill();
        ctx.fillStyle = '#6f84e0';
        ctx.beginPath(); ctx.roundRect(W * 0.6, ty - th * 0.2, u * 8, th * 0.5, u * 0.5); ctx.fill();
      },
    },

    // ============ 냉장고 ============
    fridge: {
      id: 'fridge', name: '냉장고', desc: '자석 스팟 대박 보너스!', unlock: 25000,
      mat: { grip: 0.9, decay: 0.05, flipPeriod: 1.05, slideStep: 1.0, slideCont: 4, bounce: 0.55 },      // 손잡이 = 그립 없음
      noGrip: [{ x0: 0.9, y0: 0.32, x1: 0.99, y1: 0.66 }],
      rings: { cx: 0.5, cy: 0.46, radii: [0.09, 0.18, 0.29, 0.42], mults: [5, 3, 2, 1] },
      ringStyle: { rgb: '60,140,135', magnets: true }, // 자석 배열
      scene: { ceil: '#fff5e8', side: '#ffb9a2', floor: ['#fdf6e8', '#62cdb8'], seam: '#3fa08e' },
      /* 주방 소품 — 매트·장바구니·발판·휴지통·밥그릇(바닥), 펜던트(천장), 시계·타일·조리도구·선반(옆벽) */
      drawProps(c, room) {
        const P = ST.Props, S = P.S, F = P.F;
        const mint = '#a9dcc8', mintD = '#7fc4ad', coral = '#f08a72', coralD = '#dc6c57', cream = '#fff3df';
        P.onFace(c, room.sideL, 0.62, 0.98, 0.215, 0.275, (k) => F.clock(k, { rim: coral, face: cream, hand: coralD }));
        P.onFace(c, room.sideL, 1.3, 2.3, 0.3, 0.4, (k) => F.utensils(k, { rail: coral, tool: mintD }));
        P.onFace(c, room.sideL, 3.0, 4.5, 0.27, 0.45, (k) => F.tiles(k, { a: mint, b: mintD }));
        P.onFace(c, room.sideR, 0.7, 1.7, 0.27, 0.37, (k) => F.shelf(k, { plank: coral, items: [mintD, coralD, mint, cream] }));
        P.onFace(c, room.sideR, 2.6, 4.2, 0.27, 0.45, (k) => F.tiles(k, { a: mint, b: mintD }));
        [0.3, 0.7].forEach((u) => P.at(c, room.ceil(u, 1.15), (k) => S.pendant(k, { cord: coral, shade: coralD })));
        P.at(c, room.floor(0.15, 0.5), (k) => S.rug(k, { a: '#f7a893', b: cream, square: true }), 0.95);
        P.at(c, room.floor(0.88, 0.43), (k) => S.bin(k, { body: mintD, lid: mint }), 1.3);
        P.at(c, room.floor(0.14, 0.45), (k) => S.stepStool(k, { top: cream, leg: coral }), 1.2); // 민트 바닥에 묻히지 않게 코랄 다리
        P.at(c, room.floor(0.84, 0.6), (k) => S.box(k, { box: coral, rim: '#f7a893', stuff: [mintD, '#f6a05e', mint] }), 1.15);
        P.at(c, room.floor(0.22, 0.68), (k) => S.bowl(k, { bowl: coral, food: coralD }), 1.2);
        P.at(c, room.floor(0.16, 1.2), (k) => S.box(k, { box: mint, rim: mintD, stuff: [coral, coralD, coral] }), 1.6);
        P.at(c, room.floor(0.85, 1.2), (k) => S.stepStool(k, { top: mint, leg: mintD }), 1.7);
      },
      spots: [
        { x: 0.30, y: 0.78, r: 0.06, bonus: 300, icon: '🧲' },
        { x: 0.66, y: 0.70, r: 0.06, bonus: 300, icon: '🧲' },
        { x: 0.62, y: 0.92, r: 0.06, bonus: 300, icon: '🧲' },
      ],
      drawWall(ctx, W, H) {
        const u = W / 100;
        // 민트 레트로 냉장고
        const g = ctx.createLinearGradient(0, 0, W, 0);
        g.addColorStop(0, '#c9ece3'); g.addColorStop(0.45, '#eefbf7'); g.addColorStop(1, '#bfe5da');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, H);
        ctx.lineJoin = ctx.lineCap = 'round';
        // 문짝 패널선 + 냉동/냉장 틈
        const sy = H * 0.3;
        ctx.strokeStyle = 'rgba(110,180,165,0.45)'; ctx.lineWidth = u * 0.5;
        ctx.beginPath(); ctx.roundRect(u * 3, u * 3, W - u * 6, sy - u * 6.5, u * 4); ctx.stroke();
        ctx.beginPath(); ctx.roundRect(u * 3, sy + u * 3.5, W - u * 6, H - sy - u * 6.5, u * 4); ctx.stroke();
        ctx.fillStyle = '#7fb8aa';
        ctx.fillRect(0, sy - u * 0.5, W, u);
        ctx.fillStyle = 'rgba(255,255,255,0.8)';
        ctx.fillRect(0, sy + u * 0.5, W, u * 0.4);
        // 손잡이 — noGrip 사각형 안에 그린다 (보이는 손잡이 = 안 붙는 자리)
        (this.noGrip || []).forEach((r) => {
          const x = r.x0 * W, y = r.y0 * H, w = (r.x1 - r.x0) * W, h = (r.y1 - r.y0) * H;
          ctx.fillStyle = 'rgba(70,130,120,0.2)';
          ctx.beginPath(); ctx.roundRect(x + w * 0.05, y + u * 0.8, w * 0.9, h, w * 0.45); ctx.fill();
          ctx.fillStyle = '#f8fbfd'; ctx.strokeStyle = '#6f93a3'; ctx.lineWidth = u * 0.5;
          ctx.beginPath(); ctx.roundRect(x + w * 0.18, y, w * 0.64, h, w * 0.32); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#c9d9e2';
          ctx.beginPath(); ctx.roundRect(x + w * 0.52, y + h * 0.05, w * 0.16, h * 0.9, w * 0.08); ctx.fill();
        });
        // 자석 꼭지
        const magnet = (x, y, col) => {
          ctx.fillStyle = col;
          ctx.beginPath(); ctx.arc(x, y, u * 1.1, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.7)';
          ctx.beginPath(); ctx.arc(x - u * 0.35, y - u * 0.35, u * 0.35, 0, Math.PI * 2); ctx.fill();
        };
        // 폴라로이드 (냉동실 좌상 — 과녁 밖)
        ctx.save();
        ctx.translate(W * 0.14, H * 0.17);
        ctx.rotate(-0.08);
        ctx.fillStyle = 'rgba(70,130,120,0.2)';
        ctx.fillRect(-u * 4.1, -u * 4.6, u * 9, u * 10.6);
        ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#b5cdd0'; ctx.lineWidth = u * 0.3;
        ctx.beginPath(); ctx.rect(-u * 4.5, -u * 5.2, u * 9, u * 10.6); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#a6e4ff';
        ctx.fillRect(-u * 3.7, -u * 4.4, u * 7.4, u * 7);
        ctx.fillStyle = '#ffe27a';
        ctx.beginPath(); ctx.arc(u * 1.8, -u * 2.4, u * 1.1, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#74d268';
        ctx.beginPath(); ctx.ellipse(-u * 0.6, u * 2.6, u * 4, u * 1.9, 0, Math.PI, 0); ctx.fill();
        magnet(0, -u * 5.2, '#ff6f6f');
        ctx.restore();
        // 메모지 (좌측 — 과녁 밖)
        ctx.save();
        ctx.translate(W * 0.125, H * 0.6);
        ctx.rotate(0.07);
        ctx.fillStyle = 'rgba(70,130,120,0.2)';
        ctx.fillRect(-u * 3.6, -u * 3.6, u * 8, u * 8);
        ctx.fillStyle = '#fff3a0'; ctx.strokeStyle = '#d9c35a'; ctx.lineWidth = u * 0.3;
        ctx.beginPath(); ctx.rect(-u * 4, -u * 4, u * 8, u * 8); ctx.fill(); ctx.stroke();
        ctx.strokeStyle = '#b9a23f'; ctx.lineWidth = u * 0.4;
        ctx.beginPath();
        ctx.moveTo(-u * 2.6, -u * 1.2); ctx.lineTo(u * 2.6, -u * 1.2);
        ctx.moveTo(-u * 2.6, u * 0.6); ctx.lineTo(u * 1.6, u * 0.6);
        ctx.moveTo(-u * 2.6, u * 2.4); ctx.lineTo(u * 2.2, u * 2.4);
        ctx.stroke();
        magnet(0, -u * 4, '#5aa8ff');
        ctx.restore();
        // 상표
        ctx.fillStyle = '#ff8f7a'; ctx.strokeStyle = '#c85a48'; ctx.lineWidth = u * 0.35;
        ctx.beginPath(); ctx.roundRect(W * 0.72, u * 5.5, u * 13, u * 3.6, u * 1.8); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.font = '900 ' + Math.round(u * 2.3) + 'px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('COOL', W * 0.72 + u * 6.5, u * 8.2);
      },
    },
  };

  ST.Materials = {
    all: MAPS,
    list: ['chalk', 'room', 'glass', 'fridge'].map((k) => MAPS[k]),
    get(id) { return MAPS[id] || MAPS.room; },

    /* 벽면 좌표(월드 m)의 머테리얼. 존 밖/노그립 영역 = null (안 붙음) */
    materialAt(map, x, y) {
      const T = ST.Physics.TUNE;
      const nx = (x + T.WALL_W / 2) / T.WALL_W;
      const ny = (T.WALL_BOTTOM + T.WALL_H - y) / T.WALL_H;
      if (nx < 0 || nx > 1 || ny < 0 || ny > 1) return null;
      const z = map.zone;
      if (z && (nx < z.x0 || nx > z.x1 || ny < z.y0 || ny > z.y1)) return null;
      if (map.noGrip) {
        for (const r of map.noGrip) {
          if (nx >= r.x0 && nx <= r.x1 && ny >= r.y0 && ny <= r.y1) return null;
        }
      }
      return map.mat;
    },

    // 맵 미리보기 카드
    preview(canvas, id) {
      const ctx = canvas.getContext('2d');
      const m = ST.Materials.get(id);
      const N = 144; // CSS 72px 의 2배 — 고밀도 화면에서 뭉개지지 않게
      canvas.width = N; canvas.height = N;
      m.drawWall(ctx, N, N);
      // 미니 과녁 (빨강·흰 표적)
      const r = m.rings;
      [[0.2, '#ff5d5d'], [0.14, '#ffffff'], [0.08, '#ff5d5d'], [0.03, '#ffffff']].forEach(([rr, col], i) => {
        ctx.beginPath();
        ctx.arc(r.cx * N, r.cy * N, rr * N, 0, Math.PI * 2);
        ctx.globalAlpha = 0.9;
        ctx.fillStyle = col;
        ctx.fill();
        if (i === 0) { ctx.globalAlpha = 1; ctx.strokeStyle = ST.Art.C.ink; ctx.lineWidth = 4; ctx.stroke(); }
      });
      ctx.globalAlpha = 1;
    },
  };
})();

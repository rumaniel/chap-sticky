/* 찐득이 토스 - 방 소품 (벽 바깥의 천장·옆벽·바닥을 채우는 배경 그림)
 *
 * 그림 규칙 (art.js 머리말의 "배경 소품"):
 *   · 잉크 외곽선을 쓰지 않는다 — 전경(찐득이·스팟·UI)보다 약해야 한다
 *   · 면은 2톤 + 흰 하이라이트 하나. 그라디언트로 뭉개지 않는다
 *   · 색은 방마다 materials.js 가 넘긴다 (그 방 벽·바닥 색과 같은 계열)
 *
 * 놓는 법은 두 가지다.
 *   · 세워 둔 물건(책상·화분…): Props.at(c, room.floor(u, v), fn) — 바닥에 닿는 밑변 가운데가 원점,
 *     크기는 그 자리의 축척(p.s)을 따른다. 도형은 축척 1 기준 가상 px 로 그린다.
 *   · 면에 붙은 물건(게시판·창문·조명…): Props.onFace(c, face, a0, a1, b0, b1, fn) — 면의 사각 구간을
 *     단위 정사각형(0~1)으로 펴서 그린다. 면의 기울기를 그대로 따라가므로 원근이 맞는다.
 *     (아핀 근사라 선 굵기가 찌그러진다 — 안에서는 stroke 말고 fill 만 쓴다.)
 *
 * DOM 이 있는 브라우저에서만 로드된다. materials.js 는 drawProps 안에서만 ST.Props 를 참조한다.
 */
window.ST = window.ST || {};

(function () {
  const HL = 'rgba(255,255,255,0.75)';
  const SHADOW = 'rgba(51,32,77,0.13)';

  function rr(c, x, y, w, h, r) { c.beginPath(); c.roundRect(x, y, w, h, r); }
  function hl(c, x, y, w) { c.fillStyle = HL; rr(c, x, y, w, 2.6, 1.3); c.fill(); }
  function shadow(c, w) {
    c.fillStyle = SHADOW;
    c.beginPath(); c.ellipse(0, 1, w / 2, w * 0.12, 0, 0, Math.PI * 2); c.fill();
  }

  /* 바닥 위 한 점에 세운다. p = room.floor(u, v) */
  function at(c, p, fn, k) {
    c.save();
    c.translate(p.x, p.y);
    c.scale(p.s * (k || 1), p.s * (k || 1));
    fn(c);
    c.restore();
  }

  /* 면의 사각 구간을 단위 정사각형으로 편다. face(a, b) → {x, y} */
  function onFace(c, face, a0, a1, b0, b1, fn) {
    const o = face(a0, b0), px = face(a1, b0), py = face(a0, b1);
    c.save();
    c.transform(px.x - o.x, px.y - o.y, py.x - o.x, py.y - o.y, o.x, o.y);
    fn(c);
    c.restore();
  }

  // ───────── 세워 둔 물건 (원점 = 밑변 가운데, 위가 −y) ─────────
  const S = {
    /* o: { top, dark } */
    desk(c, o) {
      shadow(c, 74);
      c.fillStyle = o.dark;
      c.fillRect(-27, -30, 5, 30); c.fillRect(22, -30, 5, 30);
      c.fillRect(-21, -24, 4, 20); c.fillRect(17, -24, 4, 20); // 뒷다리
      rr(c, -29, -35, 58, 13, 2); c.fill();
      c.fillStyle = o.top;
      rr(c, -33, -43, 66, 10, 4); c.fill();
      hl(c, 17, -40.5, 9);
    },
    chair(c, o) {
      shadow(c, 40);
      c.fillStyle = o.dark;
      c.fillRect(-13, -23, 4, 23); c.fillRect(9, -23, 4, 23);
      c.fillRect(-12, -47, 3.5, 22); c.fillRect(8.5, -47, 3.5, 22);
      c.fillStyle = o.top;
      rr(c, -16, -27, 32, 7, 3); c.fill();
      rr(c, -15, -54, 30, 13, 4.5); c.fill();
      hl(c, 5, -51.5, 7);
    },
    /* o: { body, pocket } */
    bag(c, o) {
      shadow(c, 42);
      c.strokeStyle = o.body; c.lineWidth = 4; c.lineCap = 'round';
      c.beginPath(); c.arc(0, -36, 7, Math.PI, 0); c.stroke();
      c.fillStyle = o.body;
      rr(c, -17, -37, 34, 37, 11); c.fill();
      c.fillStyle = o.pocket;
      rr(c, -11, -19, 22, 15, 5); c.fill();
      hl(c, 5, -32, 7);
    },
    /* o: { pot, potDark, leaf, leafDark } */
    plant(c, o) {
      shadow(c, 34);
      const leaf = (x, y, rx, ry, rot, fill) => {
        c.fillStyle = fill;
        c.beginPath(); c.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2); c.fill();
      };
      leaf(-11, -32, 5.5, 13, -0.75, o.leafDark);
      leaf(12, -31, 5.5, 13, 0.8, o.leafDark);
      leaf(0, -40, 6.5, 16, 0, o.leaf);
      leaf(-7, -36, 5.5, 13, -0.35, o.leaf);
      leaf(8, -35, 5.5, 13, 0.4, o.leaf);
      c.fillStyle = o.potDark;
      c.beginPath(); c.moveTo(-10, -18); c.lineTo(10, -18); c.lineTo(7.5, 0); c.lineTo(-7.5, 0); c.closePath(); c.fill();
      c.fillStyle = o.pot;
      rr(c, -12.5, -23, 25, 6.5, 2.5); c.fill();
      hl(c, 3, -21.5, 6);
    },
    /* o: { a, b, page } */
    books(c, o) {
      shadow(c, 50);
      c.fillStyle = o.a; rr(c, -22, -10, 44, 10, 3); c.fill();
      c.fillStyle = o.page; c.fillRect(12, -8, 8, 6);
      c.fillStyle = o.b; rr(c, -18, -20, 40, 10, 3); c.fill();
      c.fillStyle = o.page; c.fillRect(-16, -18, 8, 6);
      c.fillStyle = o.a; rr(c, -20, -30, 38, 10, 3); c.fill();
      c.fillStyle = o.page; c.fillRect(8, -28, 8, 6);
      hl(c, -14, -27.5, 8);
    },
    /* o: { sea, land, stand } */
    globe(c, o) {
      shadow(c, 34);
      c.fillStyle = o.stand;
      rr(c, -11, -4, 22, 4, 2); c.fill();
      c.fillRect(-1.5, -10, 3, 7);
      c.strokeStyle = o.stand; c.lineWidth = 2.6; c.lineCap = 'round';
      c.beginPath(); c.arc(0, -25, 17.5, -1.1, 1.9); c.stroke();
      c.fillStyle = o.sea;
      c.beginPath(); c.arc(0, -25, 14, 0, Math.PI * 2); c.fill();
      c.save();
      c.beginPath(); c.arc(0, -25, 14, 0, Math.PI * 2); c.clip();
      c.fillStyle = o.land;
      c.beginPath(); c.ellipse(-6, -29, 6, 7.5, 0.4, 0, Math.PI * 2); c.fill();
      c.beginPath(); c.ellipse(8, -18, 6.5, 5, -0.5, 0, Math.PI * 2); c.fill();
      c.restore();
      hl(c, -8, -35, 6);
    },
    /* 소파 끝자락 — 화면 가장자리에 걸쳐 놓는다. o: { body, dark, cushion } */
    sofa(c, o) {
      shadow(c, 96);
      c.fillStyle = o.dark;
      c.fillRect(-36, -5, 7, 5); c.fillRect(29, -5, 7, 5);
      rr(c, -42, -52, 84, 40, 14); c.fill();
      c.fillStyle = o.body;
      rr(c, -46, -34, 18, 30, 8); c.fill(); rr(c, 28, -34, 18, 30, 8); c.fill();
      rr(c, -32, -27, 64, 23, 7); c.fill();
      c.fillStyle = o.cushion;
      c.save(); c.translate(12, -36); c.rotate(0.18); rr(c, -10, -9, 20, 18, 5); c.fill(); c.restore();
      hl(c, -24, -47, 10);
    },
    /* 바닥 깔개 (러그·매트) — 납작한 타원/둥근 사각. o: { a, b, square } */
    rug(c, o) {
      c.save(); c.scale(1, 0.34);
      c.fillStyle = o.a;
      if (o.square) { rr(c, -44, -32, 88, 64, 12); c.fill(); c.fillStyle = o.b; rr(c, -35, -23, 70, 46, 8); c.fill(); }
      else {
        c.beginPath(); c.ellipse(0, 0, 46, 46, 0, 0, Math.PI * 2); c.fill();
        c.fillStyle = o.b; c.beginPath(); c.ellipse(0, 0, 32, 32, 0, 0, Math.PI * 2); c.fill();
      }
      c.restore();
    },
    /* 스탠드 조명. o: { shade, pole } */
    floorLamp(c, o) {
      shadow(c, 30);
      c.fillStyle = o.pole;
      rr(c, -9, -4, 18, 4, 2); c.fill(); c.fillRect(-1.5, -52, 3, 49);
      c.fillStyle = o.shade;
      c.beginPath(); c.moveTo(-8, -74); c.lineTo(8, -74); c.lineTo(15, -50); c.lineTo(-15, -50); c.closePath(); c.fill();
      hl(c, -6, -70, 5);
    },
    /* 둥근 걸상·협탁. o: { top, leg } */
    stool(c, o) {
      shadow(c, 40);
      c.strokeStyle = o.leg; c.lineWidth = 4; c.lineCap = 'round';
      c.beginPath(); c.moveTo(-9, -22); c.lineTo(-13, -1); c.moveTo(9, -22); c.lineTo(13, -1); c.moveTo(0, -22); c.lineTo(0, -3); c.stroke();
      c.fillStyle = o.top;
      c.beginPath(); c.ellipse(0, -25, 17, 5.5, 0, 0, Math.PI * 2); c.fill();
      hl(c, 4, -27.5, 7);
    },
    /* 상자 (장난감 상자·바구니·나무 궤짝). o: { box, rim, stuff: [색…] } */
    box(c, o) {
      shadow(c, 54);
      (o.stuff || []).forEach((col, i, a) => {
        c.fillStyle = col;
        c.beginPath(); c.arc(-14 + (28 * i) / Math.max(1, a.length - 1), -27, 9, 0, Math.PI * 2); c.fill();
      });
      c.fillStyle = o.box; rr(c, -22, -24, 44, 24, 6); c.fill();
      c.fillStyle = o.rim; rr(c, -25, -28, 50, 8, 4); c.fill();
      hl(c, 12, -26.5, 7);
    },
    /* 물뿌리개. o: { body, dark } */
    can(c, o) {
      shadow(c, 44);
      c.strokeStyle = o.dark; c.lineWidth = 3.5; c.lineCap = 'round';
      c.beginPath(); c.arc(9, -19, 11, -1.9, 1.2); c.stroke();
      c.beginPath(); c.moveTo(-10, -12); c.lineTo(-24, -27); c.stroke();
      c.fillStyle = o.dark; c.beginPath(); c.ellipse(-25, -28, 5, 3.5, -0.8, 0, Math.PI * 2); c.fill();
      c.fillStyle = o.body;
      c.beginPath(); c.moveTo(-9, -28); c.lineTo(9, -28); c.lineTo(13, 0); c.lineTo(-13, 0); c.closePath(); c.fill();
      c.fillStyle = o.dark; c.fillRect(-12.2, -6, 24.4, 6);
      hl(c, -5, -24, 5);
    },
    /* 선인장 화분. o: { pot, cactus, dark } */
    cactus(c, o) {
      shadow(c, 26);
      c.fillStyle = o.dark; c.beginPath(); c.ellipse(8, -22, 5, 7, 0.3, 0, Math.PI * 2); c.fill();
      c.fillStyle = o.cactus; c.beginPath(); c.ellipse(0, -22, 9.5, 12, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = o.pot;
      c.beginPath(); c.moveTo(-9, -13); c.lineTo(9, -13); c.lineTo(7, 0); c.lineTo(-7, 0); c.closePath(); c.fill();
      rr(c, -10.5, -16, 21, 5, 2); c.fill();
      hl(c, -5, -29, 4);
    },
    /* 장화 한 켤레. o: { boot, sole } */
    boots(c, o) {
      shadow(c, 42);
      const one = (x) => {
        c.fillStyle = o.sole; rr(c, x - 8, -4, 21, 4.5, 2); c.fill();
        c.fillStyle = o.boot; rr(c, x - 7, -30, 12, 28, 3); c.fill(); rr(c, x - 7, -12, 19, 10, 5); c.fill();
        c.fillStyle = o.sole; rr(c, x - 8, -32, 14, 5, 2); c.fill();
      };
      one(-10); one(7);
      hl(c, -14, -24, 4);
    },
    /* 발판 사다리. o: { top, leg } */
    stepStool(c, o) {
      shadow(c, 48);
      c.strokeStyle = o.leg; c.lineWidth = 4.5; c.lineCap = 'round';
      c.beginPath(); c.moveTo(-12, -34); c.lineTo(-19, -1); c.moveTo(12, -34); c.lineTo(19, -1); c.stroke();
      c.fillStyle = o.top;
      rr(c, -20, -19, 40, 6, 2.5); c.fill();
      rr(c, -16, -38, 32, 7, 3); c.fill();
      hl(c, 4, -36.5, 7);
    },
    /* 페달 휴지통. o: { body, lid } */
    bin(c, o) {
      shadow(c, 36);
      c.fillStyle = o.body;
      c.beginPath(); c.moveTo(-13, -30); c.lineTo(13, -30); c.lineTo(11, 0); c.lineTo(-11, 0); c.closePath(); c.fill();
      c.fillStyle = o.lid; rr(c, -15, -36, 30, 8, 4); c.fill(); rr(c, -5, -39, 10, 4, 2); c.fill();
      rr(c, -5, -5, 10, 4, 2); c.fill();
      hl(c, -10, -34, 6);
    },
    /* 반려동물 밥그릇. o: { bowl, food } */
    bowl(c, o) {
      shadow(c, 34);
      c.fillStyle = o.food; c.beginPath(); c.ellipse(0, -9, 10, 4.5, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = o.bowl;
      c.beginPath(); c.moveTo(-12, -9); c.lineTo(12, -9); c.lineTo(16, 0); c.lineTo(-16, 0); c.closePath(); c.fill();
      hl(c, -9, -6, 5);
    },
    /* 천장에 매달린 것 — 원점이 천장에 붙는 자리, 아래(+y)로 늘어진다 */
    pendant(c, o) {
      c.fillStyle = o.cord; c.fillRect(-1.5, 0, 3, 26); rr(c, -7, 0, 14, 4, 2); c.fill();
      c.fillStyle = '#fffbe8'; c.beginPath(); c.arc(0, 44, 6, 0, Math.PI * 2); c.fill();
      c.fillStyle = o.shade;
      c.beginPath(); c.moveTo(-20, 44); c.quadraticCurveTo(-18, 24, 0, 24); c.quadraticCurveTo(18, 24, 20, 44); c.closePath(); c.fill();
      hl(c, -11, 32, 5);
    },
    hangPlant(c, o) {
      c.strokeStyle = o.cord; c.lineWidth = 1.8;
      c.beginPath(); c.moveTo(0, 0); c.lineTo(-10, 30); c.moveTo(0, 0); c.lineTo(10, 30); c.stroke();
      const leaf = (x, y, r, fill) => { c.fillStyle = fill; c.beginPath(); c.ellipse(x, y, r, r * 0.8, 0, 0, Math.PI * 2); c.fill(); };
      leaf(-12, 30, 7, o.leafDark); leaf(12, 31, 7, o.leafDark); leaf(-15, 46, 5, o.leafDark); leaf(14, 50, 4.5, o.leafDark);
      leaf(0, 26, 8, o.leaf); leaf(-6, 31, 6.5, o.leaf); leaf(7, 30, 6.5, o.leaf);
      c.fillStyle = o.pot;
      c.beginPath(); c.moveTo(-11, 32); c.lineTo(11, 32); c.quadraticCurveTo(9, 46, 0, 46); c.quadraticCurveTo(-9, 46, -11, 32); c.closePath(); c.fill();
      hl(c, -6, 36, 4);
    },  };

  // ───────── 면에 붙은 물건 (단위 정사각형 0~1 안에 fill 만으로) ─────────
  const F = {
    /* 게시판. o: { frame, cork, note } */
    board(c, o) {
      c.fillStyle = o.frame; c.fillRect(0, 0, 1, 1);
      c.fillStyle = o.cork; c.fillRect(0.06, 0.07, 0.88, 0.86);
      c.fillStyle = o.note;
      c.fillRect(0.14, 0.17, 0.26, 0.3); c.fillRect(0.56, 0.2, 0.28, 0.27); c.fillRect(0.34, 0.56, 0.3, 0.26);
      c.fillStyle = o.frame;
      [[0.27, 0.2], [0.7, 0.23], [0.49, 0.59]].forEach(([x, y]) => { c.fillRect(x - 0.025, y - 0.02, 0.05, 0.04); });
    },
    /* 창문. o: { frame, glass, shine } */
    window(c, o) {
      c.fillStyle = o.frame; c.fillRect(0, 0, 1, 1);
      c.fillStyle = o.glass;
      c.fillRect(0.07, 0.07, 0.4, 0.84); c.fillRect(0.53, 0.07, 0.4, 0.84);
      c.fillStyle = o.shine;
      c.beginPath(); c.moveTo(0.14, 0.42); c.lineTo(0.34, 0.14); c.lineTo(0.4, 0.14); c.lineTo(0.14, 0.52); c.closePath(); c.fill();
      c.fillStyle = o.frame; c.fillRect(-0.04, 0.95, 1.08, 0.07); // 창턱
    },
    /* 걸개 지도. o: { rod, sea, land } */
    map(c, o) {
      c.fillStyle = o.sea; c.fillRect(0.04, 0.05, 0.92, 0.9);
      c.fillStyle = o.land;
      [[0.24, 0.36, 0.11, 0.16], [0.3, 0.68, 0.06, 0.13], [0.58, 0.4, 0.17, 0.15], [0.56, 0.7, 0.07, 0.1], [0.82, 0.72, 0.07, 0.07]]
        .forEach(([x, y, rx, ry]) => { c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); c.fill(); });
      c.fillStyle = o.rod;
      c.fillRect(0, 0, 1, 0.07); c.fillRect(0, 0.93, 1, 0.07);
    },
    /* 벽시계. o: { rim, face, hand } */
    clock(c, o) {
      c.fillStyle = o.rim; c.beginPath(); c.ellipse(0.5, 0.5, 0.5, 0.5, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = o.face; c.beginPath(); c.ellipse(0.5, 0.5, 0.39, 0.39, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = o.hand;
      c.fillRect(0.47, 0.22, 0.06, 0.3);
      c.beginPath(); c.moveTo(0.5, 0.47); c.lineTo(0.72, 0.6); c.lineTo(0.69, 0.66); c.lineTo(0.47, 0.53); c.closePath(); c.fill();
    },
    /* 천장 형광등. o: { frame, tube } */
    light(c, o) {
      c.fillStyle = o.frame; c.fillRect(0, 0, 1, 1);
      c.fillStyle = o.tube; c.fillRect(0.05, 0.2, 0.9, 0.6);
    },
    /* 액자. o: { frame, mat, art } */
    frame(c, o) {
      c.fillStyle = o.frame; c.fillRect(0, 0, 1, 1);
      c.fillStyle = o.mat; c.fillRect(0.1, 0.09, 0.8, 0.82);
      c.fillStyle = o.art;
      c.beginPath(); c.moveTo(0.5, 0.27); c.lineTo(0.76, 0.5); c.lineTo(0.68, 0.5); c.lineTo(0.68, 0.74); c.lineTo(0.32, 0.74); c.lineTo(0.32, 0.5); c.lineTo(0.24, 0.5); c.closePath(); c.fill();
    },
    /* 커튼 친 창. o: { frame, glass, curtain } */
    curtainWindow(c, o) {
      c.fillStyle = o.frame; c.fillRect(0.12, 0.08, 0.76, 0.84);
      c.fillStyle = o.glass;
      c.fillRect(0.17, 0.13, 0.31, 0.35); c.fillRect(0.52, 0.13, 0.31, 0.35); c.fillRect(0.17, 0.52, 0.31, 0.35); c.fillRect(0.52, 0.52, 0.31, 0.35);
      c.fillStyle = o.curtain;
      c.beginPath(); c.moveTo(0.04, 0.05); c.lineTo(0.4, 0.05); c.quadraticCurveTo(0.34, 0.45, 0.16, 0.6); c.lineTo(0.22, 1); c.lineTo(0.04, 1); c.closePath(); c.fill();
      c.beginPath(); c.moveTo(0.96, 0.05); c.lineTo(0.6, 0.05); c.quadraticCurveTo(0.66, 0.45, 0.84, 0.6); c.lineTo(0.78, 1); c.lineTo(0.96, 1); c.closePath(); c.fill();
      c.fillStyle = o.frame; c.fillRect(0, 0, 1, 0.06);
    },
    /* 벽 선반. o: { plank, items: [색…] } */
    shelf(c, o) {
      const n = o.items.length;
      o.items.forEach((col, i) => {
        const w = 0.6 / n, x = 0.12 + (0.76 * i) / n, h = 0.45 + 0.25 * ((i * 7) % 3) / 2;
        c.fillStyle = col; c.fillRect(x, 0.78 - h, w, h);
      });
      c.fillStyle = o.plank; c.fillRect(0, 0.78, 1, 0.14);
      c.fillRect(0.12, 0.92, 0.07, 0.08); c.fillRect(0.81, 0.92, 0.07, 0.08);
    },
    /* 롤 블라인드. o: { roll, sheet } */
    blind(c, o) {
      c.fillStyle = o.sheet; c.fillRect(0.05, 0.08, 0.9, 0.84);
      c.fillStyle = o.roll; c.fillRect(0, 0, 1, 0.12); c.fillRect(0.05, 0.9, 0.9, 0.06);
    },
    /* 가랜드 (삼각 깃발 줄). o: { line, flags: [색…] } */
    bunting(c, o) {
      const n = 5;
      for (let i = 0; i < n; i++) {
        const x0 = i / n, x1 = (i + 1) / n, sag = (x) => 0.12 + 0.3 * (1 - Math.pow(2 * x - 1, 2));
        c.fillStyle = o.flags[i % o.flags.length];
        c.beginPath(); c.moveTo(x0 + 0.02, sag(x0 + 0.02)); c.lineTo(x1 - 0.02, sag(x1 - 0.02));
        c.lineTo((x0 + x1) / 2, sag((x0 + x1) / 2) + 0.55); c.closePath(); c.fill();
      }
    },
    /* 벽 타일 한 판. o: { a, b } */
    tiles(c, o) {
      for (let j = 0; j < 2; j++) for (let i = 0; i < 3; i++) {
        c.fillStyle = (i + j) % 2 ? o.a : o.b;
        c.fillRect(0.02 + i * 0.33, 0.03 + j * 0.49, 0.3, 0.45);
      }
    },
    /* 조리도구 걸이. o: { rail, tool } */
    utensils(c, o) {
      c.fillStyle = o.tool;
      [0.2, 0.5, 0.8].forEach((x, i) => {
        c.fillRect(x - 0.025, 0.14, 0.05, 0.5);
        if (i === 1) { c.beginPath(); c.ellipse(x, 0.74, 0.1, 0.12, 0, 0, Math.PI * 2); c.fill(); }
        else c.fillRect(x - 0.08, 0.6, 0.16, 0.3);
      });
      c.fillStyle = o.rail; c.fillRect(0, 0.04, 1, 0.14);
    },  };

  ST.Props = { at, onFace, S, F };
})();

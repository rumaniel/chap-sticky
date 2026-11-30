/* 앱 아이콘 소스 2장 + Play 피처 그래픽 + itch 커버.
 *
 * scenes.js 와 같은 방식: 게임 페이지(localhost:8123)에서 실행하고 save_server.py(8124)
 * 가 받는다. icon*.png 는 assets/ 로, play_* · itch_* 는 marketing/ 의 각 폴더로 간다.
 * 그 뒤 `python tools/gen_android_assets.py` (밀도 세트) 와 `python tools/gen_play_assets.py`
 * (512 아이콘, 피처 알파 제거) 를 돌린다.
 *
 * 그림은 전부 게임 코드(ST.Shapes · ST.Art · ST.UI.logoLayer)에서 나온다 — 인게임과
 * 어긋날 수가 없다. 배경 햇살은 index.html 의 메뉴 배경과 같은 두 색이다.
 */
(async function captureBrand() {
  const SAVE = 'http://localhost:8124/save?name=';
  const A = ST.Art, C = A.C;
  const SKY = ['#45bff5', '#35b1ec'];
  const log = [];
  async function save(cv, name) {
    const r = await fetch(SAVE + name, { method: 'POST', body: cv.toDataURL('image/png') });
    log.push(name + ': ' + (await r.text()));
  }
  function canvas(w, h) {
    const cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    return cv;
  }

  /* 햇살: (cx,cy) 에서 퍼지는 10도 띠 + 가운데 흰 빛 */
  function sunburst(c, w, h, cx, cy, glowR) {
    c.fillStyle = SKY[0];
    c.fillRect(0, 0, w, h);
    const R = Math.hypot(w, h);
    c.fillStyle = SKY[1];
    for (let i = 0; i < 18; i++) {
      const a = ((i * 20 + 10) * Math.PI) / 180;
      c.beginPath();
      c.moveTo(cx, cy);
      c.arc(cx, cy, R, a, a + Math.PI / 18);
      c.closePath();
      c.fill();
    }
    glow(c, cx, cy, glowR, 0.5);
  }
  function glow(c, cx, cy, r, alpha) {
    const g = c.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, 'rgba(255,255,255,' + alpha + ')');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g;
    c.fillRect(cx - r, cy - r, r * 2, r * 2);
  }
  function toy(c, id, x, y, S, rot, mood) {
    c.save();
    c.translate(x, y);
    c.rotate(rot);
    ST.Shapes.get(id).draw(c, S, { mood: mood || 'excited', t: 1.3, wob: 0.2 });
    c.restore();
  }
  /* 바닥에 깔리는 납작한 그림자 — 찐득이가 배경에서 떠 보이게 */
  function shadow(c, x, y, rx, ry) {
    c.fillStyle = 'rgba(24,84,140,0.28)';
    c.beginPath();
    c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    c.fill();
  }

  // 1) 런처 아이콘 (불투명 1024). 원형 마스크에서도 손끝이 잘리지 않는 크기
  {
    const cv = canvas(1024, 1024), c = cv.getContext('2d');
    sunburst(c, 1024, 1024, 512, 500, 560);
    shadow(c, 512, 872, 250, 34);
    toy(c, 'man', 524, 466, 335, -0.08);   // 팔다리 벌림이 비대칭이라 눈대중 중심으로 옮긴다
    await save(cv, 'icon.png');
  }

  // 2) 적응형 전경 (투명 1024). 항상 보이는 건 가운데 지름 61% 원 — 반경 313px 안에 담는다
  {
    const cv = canvas(1024, 1024), c = cv.getContext('2d');
    glow(c, 512, 512, 430, 0.5);
    toy(c, 'man', 521, 482, 225, -0.08);
    await save(cv, 'icon-foreground.png');
  }

  // 3) 피처 그래픽 1024×500. 글자는 가운데 866×250 근처에 둔다 (배치 면에 따라 가장자리가 잘린다)
  {
    const cv = canvas(1024, 500), c = cv.getContext('2d');
    sunburst(c, 1024, 500, 770, 250, 420);
    c.drawImage(ST.UI.logoLayer(), 34, 30, 540, 310);
    const tag = ST.I18N.t('tagline');
    c.font = A.font(25);
    const tw = c.measureText(tag).width + 48;
    A.pill(c, 304 - tw / 2, 356, tw, 48, { fill: C.cream, lip: 5, lw: 3 });
    A.text(c, tag, 304, 390, { size: 25, fill: C.ink, ink: null });
    [[92, 64, 16], [556, 88, 13], [600, 300, 11], [64, 300, 11]].forEach(([x, y, s]) => A.icon(c, 'star', x, y, s));
    shadow(c, 770, 452, 150, 16);
    toy(c, 'star', 958, 98, 60, 0.3, 'happy');
    toy(c, 'octo', 600, 408, 54, -0.25, 'happy');
    toy(c, 'man', 778, 252, 150, 0.1);
    await save(cv, 'play_feature_1024x500.png');
  }

  // 4) itch 커버 1260×1000 (itch 가 630×500, 목록에서는 315×250 으로 줄여 보여준다)
  {
    const cv = canvas(1260, 1000), c = cv.getContext('2d');
    sunburst(c, 1260, 1000, 630, 600, 700);
    c.drawImage(ST.UI.logoLayer(3), 110, 6, 1040, 598);
    const tag = ST.I18N.t('tagline');
    c.font = A.font(36);
    const tw = c.measureText(tag).width + 72;
    A.pill(c, 630 - tw / 2, 588, tw, 66, { fill: C.cream, lip: 7, lw: 4 });
    A.text(c, tag, 630, 635, { size: 36, fill: C.ink, ink: null });
    [[150, 110, 26], [1120, 150, 22], [1150, 470, 18], [110, 430, 18]].forEach(([x, y, s]) => A.icon(c, 'star', x, y, s));
    shadow(c, 630, 975, 420, 20);
    toy(c, 'octo', 285, 838, 98, -0.2, 'happy');
    toy(c, 'star', 985, 832, 106, 0.22, 'happy');
    toy(c, 'man', 636, 812, 150, 0.06);
    await save(cv, 'itch_cover.png');
  }

  window.__brandLog = log;
  return log;
})();

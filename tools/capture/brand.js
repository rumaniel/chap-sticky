/* 앱 아이콘 소스 2장 + 언어별 스토어 그림(Play 피처, itch 커버·배너, YouTube 섬네일) + itch 배경 타일.
 *
 * scenes.js 와 같은 방식: 게임 페이지(localhost:8123)에서 실행하고 save_server.py(8124)
 * 가 받는다. icon*.png 는 assets/ 로, play_* · itch_* 는 marketing/ 의 각 폴더로 간다.
 * 글자가 들어가는 컷은 en · ko 두 벌을 언어 폴더에 찍는다.
 * 그 뒤 `python tools/gen_android_assets.py` (밀도 세트) 와 `python tools/gen_play_assets.py`
 * (512 아이콘, 피처 알파 제거) 를 돌린다.
 *
 * 그림은 전부 게임 코드(ST.Shapes · ST.Art · ST.UI.logoLayer)에서 나온다 — 인게임과
 * 어긋날 수가 없다. 배경 햇살은 index.html 의 메뉴 배경과 같은 두 색이다.
 */
(async function captureBrand() {
  const SAVE = 'http://localhost:8124/save?name=';
  const LANGS = ['en', 'ko'];
  const A = ST.Art, C = A.C;
  const SKY = ['#45bff5', '#35b1ec'];
  const log = [];
  async function save(cv, name, lang) {
    const r = await fetch(SAVE + name + (lang ? '&lang=' + lang : ''), { method: 'POST', body: cv.toDataURL('image/png') });
    log.push((lang ? lang + '/' : '') + name + ': ' + (await r.text()));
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
  function tagline(c, x, y, size) {
    const tag = ST.I18N.t('tagline');
    c.font = A.font(size);
    const h = size * 1.9, tw = c.measureText(tag).width + size * 2;
    A.pill(c, x - tw / 2, y, tw, h, { fill: C.cream, lip: size * 0.2, lw: size * 0.12 });
    A.text(c, tag, x, y + h * 0.7, { size, fill: C.ink, ink: null });
  }

  // ── 언어 무관 ─────────────────────────────────────────────────────────────

  // 런처 아이콘 (불투명 1024). 원형 마스크에서도 손끝이 잘리지 않는 크기
  {
    const cv = canvas(1024, 1024), c = cv.getContext('2d');
    sunburst(c, 1024, 1024, 512, 500, 560);
    shadow(c, 512, 872, 250, 34);
    toy(c, 'man', 524, 466, 335, -0.08);   // 팔다리 벌림이 비대칭이라 눈대중 중심으로 옮긴다
    await save(cv, 'icon.png');
  }

  // 적응형 전경 (투명 1024). 항상 보이는 건 가운데 지름 61% 원 — 반경 313px 안에 담는다
  {
    const cv = canvas(1024, 1024), c = cv.getContext('2d');
    glow(c, 512, 512, 430, 0.5);
    toy(c, 'man', 521, 482, 225, -0.08);
    await save(cv, 'icon-foreground.png');
  }

  // itch 페이지 배경 타일 512×512 (repeat 로 깐다). 본문 뒤에 깔리므로 하늘색 두 톤만 쓴다.
  // 가장자리에 걸친 무늬는 반대편에도 그려 이음매가 없다.
  {
    const N = 512;
    const cv = canvas(N, N), c = cv.getContext('2d');
    c.fillStyle = SKY[0];
    c.fillRect(0, 0, N, N);
    const stamp = (id, S) => {            // 찐득이를 한 색 실루엣으로
      const s = canvas(S * 3, S * 3), sc = s.getContext('2d');
      sc.translate(S * 1.5, S * 1.5);
      ST.Shapes.get(id).draw(sc, S, { mood: 'happy', t: 1.3, wob: 0.2 });
      sc.setTransform(1, 0, 0, 1, 0, 0);
      sc.globalCompositeOperation = 'source-in';
      sc.fillStyle = SKY[1];
      sc.fillRect(0, 0, s.width, s.height);
      return s;
    };
    const wrap = (x, y, fn) => { for (const dx of [-N, 0, N]) for (const dy of [-N, 0, N]) fn(x + dx, y + dy); };
    const stamps = [['man', 46, 110, 120, -0.3], ['star', 44, 380, 150, 0.4], ['octo', 42, 250, 380, 0.2], ['man', 40, 500, 420, 0.5]];
    stamps.forEach(([id, S, x, y, rot]) => {
      const s = stamp(id, S);
      wrap(x, y, (px, py) => {
        c.save(); c.translate(px, py); c.rotate(rot);
        c.drawImage(s, -s.width / 2, -s.height / 2);
        c.restore();
      });
    });
    c.fillStyle = SKY[1];
    [[250, 60, 9], [40, 300, 7], [420, 300, 6], [130, 470, 8], [330, 250, 5], [20, 20, 6]].forEach(([x, y, r]) => {
      wrap(x, y, (px, py) => { A.starPath(c, px, py, r * 1.6, 0.5); c.fill(); });
    });
    await save(cv, 'itch_bg.png');
  }

  // Play 게임즈 업적 아이콘 512×512 (콘솔에 올린다). 게임 안의 업적 화면과 같은 함수로 그린다.
  // ach_sheet.png 는 한눈에 보는 표 — 윗줄은 올리는 네모 그대로, 아랫줄은 알림에서 잘리는 원
  {
    const ids = ST.Achievements.list().map((a) => a.id);
    const tiles = [];
    for (const id of ids) {
      const cv = canvas(512, 512);
      A.achIcon(cv.getContext('2d'), id, 512);
      tiles.push(cv);
      await save(cv, 'ach_' + id + '.png');
    }
    const T = 150, G = 14, COLS = 6;
    const sheet = canvas(G + COLS * (T + G), G + 4 * (T + G)), c = sheet.getContext('2d');
    c.fillStyle = '#fff7e3';
    c.fillRect(0, 0, sheet.width, sheet.height);
    tiles.forEach((cv, i) => {
      const x = G + (i % COLS) * (T + G), row = Math.floor(i / COLS) * 2;
      c.drawImage(cv, x, G + row * (T + G), T, T);
      c.save();
      c.beginPath(); c.arc(x + T / 2, G + (row + 1) * (T + G) + T / 2, T / 2, 0, Math.PI * 2); c.clip();
      c.drawImage(cv, x, G + (row + 1) * (T + G), T, T);
      c.restore();
    });
    await save(sheet, 'ach_sheet.png');
  }

  // ── 언어별 ────────────────────────────────────────────────────────────────
  const lang0 = ST.I18N.lang;
  for (const lang of LANGS) {
    ST.I18N.setLang(lang);

    // Play 피처 그래픽 1024×500. 글자는 가운데 866×250 근처에 둔다 (배치 면에 따라 가장자리가 잘린다)
    {
      const cv = canvas(1024, 500), c = cv.getContext('2d');
      sunburst(c, 1024, 500, 770, 250, 420);
      c.drawImage(ST.UI.logoLayer(), 34, 30, 540, 310);
      tagline(c, 304, 356, 25);
      [[92, 64, 16], [556, 88, 13], [600, 300, 11], [64, 300, 11]].forEach(([x, y, s]) => A.icon(c, 'star', x, y, s));
      shadow(c, 770, 452, 150, 16);
      toy(c, 'star', 958, 98, 60, 0.3, 'happy');
      toy(c, 'octo', 600, 408, 54, -0.25, 'happy');
      toy(c, 'man', 778, 252, 150, 0.1);
      await save(cv, 'play_feature_1024x500.png', lang);
    }

    // itch 커버 1260×1000 (itch 가 630×500, 목록에서는 315×250 으로 줄여 보여준다)
    {
      const cv = canvas(1260, 1000), c = cv.getContext('2d');
      sunburst(c, 1260, 1000, 630, 600, 700);
      c.drawImage(ST.UI.logoLayer(3), 110, 6, 1040, 598);
      tagline(c, 630, 588, 36);
      [[150, 110, 26], [1120, 150, 22], [1150, 470, 18], [110, 430, 18]].forEach(([x, y, s]) => A.icon(c, 'star', x, y, s));
      shadow(c, 630, 975, 420, 20);
      toy(c, 'octo', 285, 838, 98, -0.2, 'happy');
      toy(c, 'star', 985, 832, 106, 0.22, 'happy');
      toy(c, 'man', 636, 812, 150, 0.06);
      await save(cv, 'itch_cover.png', lang);
    }

    // itch 페이지 배너 1920×600 (본문 폭 960 의 2배). 배너는 제목 글자를 대신하므로 로고가 들어간다
    {
      const cv = canvas(1920, 600), c = cv.getContext('2d');
      sunburst(c, 1920, 600, 1430, 300, 620);
      c.drawImage(ST.UI.logoLayer(3), 130, 18, 974, 560);
      [[150, 110, 24], [1090, 90, 20], [1130, 470, 16], [120, 440, 16], [1820, 480, 18]].forEach(([x, y, s]) => A.icon(c, 'star', x, y, s));
      shadow(c, 1430, 548, 210, 18);
      toy(c, 'star', 1740, 150, 84, 0.3, 'happy');
      toy(c, 'octo', 1180, 300, 78, -0.25, 'happy');
      toy(c, 'man', 1440, 306, 186, 0.1);
      await save(cv, 'itch_banner.png', lang);
    }

    // YouTube 섬네일 1280×720 (일반 영상·검색 결과). 오른쪽 아래는 재생 시간 딱지가 덮으므로 비운다.
    // 목록에서는 손톱만 하게 줄어든다 — 찐득이를 화면 밖으로 넘칠 만큼 키우고 글자는 로고뿐이다
    {
      const cv = canvas(1280, 720), c = cv.getContext('2d');
      sunburst(c, 1280, 720, 930, 350, 620);
      c.drawImage(ST.UI.logoLayer(3), 6, 70, 760, 437);
      tagline(c, 386, 520, 34);
      [[70, 70, 24], [690, 60, 20], [740, 470, 18], [60, 640, 18], [1215, 70, 20]].forEach(([x, y, s]) => A.icon(c, 'star', x, y, s));
      shadow(c, 940, 668, 250, 20);
      toy(c, 'octo', 700, 620, 62, -0.25, 'happy');
      toy(c, 'star', 1180, 190, 66, 0.3, 'happy');
      toy(c, 'man', 946, 356, 236, 0.1);
      await save(cv, 'yt_thumb_1280x720.png', lang);
    }

    // 세로 섬네일 1080×1920 (Shorts 로 올릴 때). 위아래 15% 는 앱 UI 가 덮으므로 가운데에 모은다
    {
      const cv = canvas(1080, 1920), c = cv.getContext('2d');
      sunburst(c, 1080, 1920, 540, 1160, 900);
      c.drawImage(ST.UI.logoLayer(3), 20, 300, 1040, 598);
      tagline(c, 540, 884, 40);
      [[120, 380, 28], [960, 420, 24], [110, 1000, 22], [980, 1040, 22], [150, 1560, 20], [940, 1600, 24]].forEach(([x, y, s]) => A.icon(c, 'star', x, y, s));
      shadow(c, 540, 1610, 330, 26);
      toy(c, 'octo', 190, 1500, 84, -0.25, 'happy');
      toy(c, 'star', 900, 1490, 90, 0.25, 'happy');
      toy(c, 'man', 548, 1280, 290, 0.06);
      await save(cv, 'yt_thumb_1080x1920.png', lang);
    }
  }
  ST.I18N.setLang(lang0);

  window.__brandLog = log;
  return log;
})();

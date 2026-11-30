/* docs/RESOURCES.md 카탈로그 컷 — 모형×표정 그리드 1장 + 맵 4장.
 *
 * scenes.js 와 같은 방식: 게임 페이지(localhost:8123)에서 실행하고 save_server.py(8124)
 * 가 받는다. 이름에 접두사가 없으면 docs/shots/ 로 간다.
 */
(async function captureCatalog() {
  const SAVE = 'http://localhost:8124/save?name=';
  const log = [];
  async function save(cv, name) {
    const r = await fetch(SAVE + name, { method: 'POST', body: cv.toDataURL('image/png') });
    log.push(name + ': ' + (await r.text()));
  }

  // 모형 3 × 표정 4 (+ 눌림·부착 글로우)
  const moods = ['happy', 'excited', 'worry', 'dizzy'];
  const cell = 220, D = 2;
  const cv = document.createElement('canvas');
  cv.width = cell * 5 * D; cv.height = cell * ST.Shapes.list.length * D;
  const c = cv.getContext('2d');
  c.scale(D, D);
  c.fillStyle = '#45bff5';
  c.fillRect(0, 0, cell * 5, cell * 3);
  ST.Shapes.list.forEach((sh, row) => {
    moods.forEach((m, i) => {
      c.save(); c.translate(i * cell + cell / 2, row * cell + cell / 2 - 6);
      sh.draw(c, 74, { mood: m, t: 1.3, wob: 0.2 });
      c.restore();
      ST.Art.text(c, m, i * cell + cell / 2, row * cell + cell - 12, { size: 14 });
    });
    c.save(); c.translate(4 * cell + cell / 2, row * cell + cell / 2 - 6);
    sh.draw(c, 74, { mood: 'happy', squash: 0.72, contacts: new Set(sh.stickyPoints.map((p) => p.id)) });
    c.restore();
    ST.Art.text(c, 'stuck', 4 * cell + cell / 2, row * cell + cell - 12, { size: 14 });
  });
  await save(cv, 'cat_shapes.png');

  // 맵 4종 — 게임이 쓰는 벽 캐시(과녁·스팟 포함) 그대로
  for (const m of ST.Materials.list) {
    ST.Game.setup('man', m.id);
    await save(ST.Game.wallCache, 'cat_map_' + m.id + '.png');
  }
  ST.Modes.toTitle && ST.Modes.toTitle();
  window.__catalogLog = log;
  return log;
})();

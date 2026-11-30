/* 아트 컨택트 시트 — 모형 × 표정 × 크기를 한 장에 깐다.
 *
 * 그림을 고쳤으면 게임 페이지(localhost:8123) 콘솔에 붙여 넣어 눈으로 확인한다.
 * 화면을 덮는 캔버스를 하나 올릴 뿐 게임 상태는 건드리지 않는다. 다시 실행하면 갱신,
 * 캔버스를 클릭하면 닫힌다. 벽 위 실제 크기(S≈25)를 반드시 같이 본다 — 확대해서
 * 예쁜 그림이 인게임 크기에서 뭉개지는 게 가장 흔한 실패다.
 */
(function sheet() {
  const old = document.getElementById('artSheet');
  if (old) old.remove();
  const cv = document.createElement('canvas');
  cv.id = 'artSheet';
  const W = 840, H = 900, D = 2;
  cv.width = W * D; cv.height = H * D;
  cv.style.cssText = 'position:fixed;left:0;top:0;z-index:999;width:' + W + 'px;height:' + H + 'px;';
  cv.onclick = () => cv.remove();
  document.body.appendChild(cv);
  const c = cv.getContext('2d');
  c.scale(D, D);

  const moods = ['happy', 'excited', 'worry', 'dizzy'];
  const walls = ['#ffd9a8', '#2d7a5c', '#8fd6ff', '#dff5ef'];
  let y = 0;
  ST.Shapes.list.forEach((sh) => {
    // 큰 것: 표정 4종 (배경은 벽 4종의 대표색)
    moods.forEach((m, i) => {
      c.fillStyle = walls[i];
      c.fillRect(i * 150, y, 150, 170);
      c.save(); c.translate(i * 150 + 75, y + 85);
      sh.draw(c, 58, { mood: m, t: 1.3, wob: 0.2 });
      c.restore();
    });
    // 눌림 + 부착 글로우
    c.fillStyle = '#3a2f5c'; c.fillRect(600, y, 240, 170);
    c.save(); c.translate(660, y + 85);
    sh.draw(c, 44, { mood: 'happy', squash: 0.6, contacts: new Set(sh.stickyPoints.map((p) => p.id)) });
    c.restore();
    c.save(); c.translate(770, y + 85);
    sh.draw(c, 44, { mood: 'dizzy', squash: 0.45 });
    c.restore();
    y += 170;
    // 실제 인게임 크기: 조준(49) · 벽(25)
    walls.forEach((w, i) => {
      c.fillStyle = w;
      c.fillRect(i * 210, y, 210, 110);
      c.save(); c.translate(i * 210 + 60, y + 55);
      sh.draw(c, 49, { mood: 'happy' });
      c.restore();
      moods.forEach((m, k) => {
        c.save(); c.translate(i * 210 + 125 + (k % 2) * 56, y + 30 + Math.floor(k / 2) * 52);
        sh.draw(c, 25, { mood: m, contacts: k === 0 ? new Set([sh.stickyPoints[0].id]) : null });
        c.restore();
      });
    });
    y += 110;
  });
  return 'sheet ' + W + 'x' + y;
})();

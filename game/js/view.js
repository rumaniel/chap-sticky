/* 찐득이 토스 - 뷰 맞춤 계산 (DOM 없음 — tools/sim/view.js 가 Node 에서 읽는다)
 *
 * 게임은 가상 480×800 을 기준으로 그린다. 배율은 그 상자가 화면에 다 들어가는 값(contain)
 * 그대로지만, 캔버스는 화면 전체를 덮는다. 그래서 480×800 은 가운데 "안전 영역"이 되고
 * 화면비가 다르면 그 바깥으로 ox(좌우)·oy(상하) 가상 픽셀만큼 방이 더 보인다.
 */
window.ST = window.ST || {};

(function () {
  const W = 480, H = 800;

  ST.View = {
    /* 화면(CSS px) → 배율과 바깥 여백(가상 px). 둘 중 하나는 0 이다 */
    fit(vw, vh) {
      const s = Math.min(vw / W, vh / H);
      return {
        s,
        ox: Math.max(0, (vw / s - W) / 2),
        oy: Math.max(0, (vh / s - H) / 2),
      };
    },

    /* 지금 보이는 가상 영역 */
    bounds(view) {
      const ox = (view && view.ox) || 0, oy = (view && view.oy) || 0;
      return { x0: -ox, y0: -oy, x1: W + ox, y1: H + oy };
    },

    /* 포인터 위치(client px) → 가상 좌표. rect 는 캔버스의 getBoundingClientRect */
    toVirtual(clientX, clientY, rect, view) {
      const ox = (view && view.ox) || 0, oy = (view && view.oy) || 0;
      return {
        x: ((clientX - rect.left) / rect.width) * (W + 2 * ox) - ox,
        y: ((clientY - rect.top) / rect.height) * (H + 2 * oy) - oy,
      };
    },
  };
})();

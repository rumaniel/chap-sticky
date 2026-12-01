/* 찐득이 토스 - 방의 면 좌표 (DOM 없음 — tools/sim/room.js 가 Node 에서 읽는다)
 *
 * 벽 바깥의 방(천장·옆벽·바닥)은 물리 카메라(Physics.project)의 투영이 아니라 양식화된 그림이다:
 * 벽 네 모서리에서 (−60,−60)·(540,−60)·(−60,800)·(540,800) 으로 뻗는 이음선 네 줄이 면을 나눈다.
 * 화면이 3:5 보다 길거나 넓으면 그 이음선을 같은 방향으로 더 늘려 방이 이어져 보이게 한다.
 *
 * 여기서는 각 면 위의 점을 면 좌표로 준다. 방 그림(main.js buildSceneCache)과 소품
 * (materials.js drawProps)이 같은 함수를 쓰므로 체크 무늬·이음선·소품의 원근이 저절로 맞는다.
 * 모든 면 함수는 { x, y, s } 를 돌려준다 — s 는 벽에 닿는 자리(=1) 대비 축척.
 */
window.ST = window.ST || {};

(function () {
  // 이음선이 향하는 점 (가상 좌표). 480×800 화면에서 지금 그림과 같으려면 바꾸면 안 된다
  const X0 = -60, X1 = 540, Y0 = -60, Y1 = 800;
  const ROW_POW = 1.7; // 바닥 행 간격 — 가까울수록 넓다
  const lerp = (a, b, t) => a + (b - a) * t;

  ST.Room = {
    /* r: 벽 사각형 {x,y,w,h},  b: 보이는 가상 영역 {x0,y0,x1,y1} (ST.View.bounds) */
    make(r, b) {
      const L = r.x, R = r.x + r.w, T = r.y, B = r.y + r.h;

      const room = {
        r, b,
        /* 바닥. u: 0 왼쪽 이음선 ~ 1 오른쪽 이음선,  v: 0 벽 밑 ~ 1 가상 y=800, 1 초과는 앞으로 */
        floor(u, v) {
          const k = Math.pow(Math.max(0, v), ROW_POW);
          return {
            x: lerp(L + r.w * u, X0 + (X1 - X0) * u, k),
            y: lerp(B, Y1, k),
            s: lerp(1, (X1 - X0) / r.w, k),
          };
        },
        /* 천장. u: 0 왼쪽 ~ 1 오른쪽,  t: 0 벽 위 ~ 1 가상 y=−60, 1 초과는 위로 */
        ceil(u, t) {
          const xl = lerp(L, X0, t), xr = lerp(R, X1, t);
          return { x: lerp(xl, xr, u), y: lerp(T, Y0, t), s: (xr - xl) / r.w };
        },
        /* 옆벽. t: 0 벽 모서리 ~ 1 가상 x=−60(왼)/540(오), 1 초과는 바깥으로,  v: 0 천장 이음선 ~ 1 바닥 이음선 */
        sideL(t, v) { return side(L, X0, t, v); },
        sideR(t, v) { return side(R, X1, t, v); },
      };
      function side(xw, xo, t, v) {
        const yt = lerp(T, Y0, t), yb = lerp(B, Y1, t);
        return { x: lerp(xw, xo, t), y: lerp(yt, yb, v), s: (yb - yt) / r.h };
      }

      // 보이는 영역을 다 덮는 데 필요한 매개값 (480×800 이면 전부 1)
      const tTop = (T - b.y0) / (T - Y0);      // 천장 이음선이 보이는 상단에 닿는 t
      const tBot = (b.y1 - B) / (Y1 - B);      // 바닥 이음선이 보이는 하단에 닿는 t
      const tSide = Math.max((L - b.x0) / (L - X0), (b.x1 - R) / (X1 - R));
      room.vMax = Math.max(1, Math.pow(Math.max(0, tBot), 1 / ROW_POW));
      room.tMaxCeil = Math.max(1, tTop);
      room.tMaxSide = Math.max(1, tSide, tTop, tBot);
      return room;
    },
  };
})();

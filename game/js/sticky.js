/* 찹! 찐득이 - 부착/크롤 물리 (그립 주도). 크롤은 v3 가 기본 — 아래 V3 주석
 *
 * 부착: 접촉한 각 끈적 패드 위치의 머테리얼로 개별 연산 (멀티 머테리얼 존)
 * 크롤 v2:
 *  - 패드별 그립 HP: 하중 분배(무게중심 위 패드 = 장력 집중)에 따라 개별 감쇠
 *  - 지지 패드 소진 → "뽁" 분리 → 남은 지지가 무게중심 아래면 토크로 끝-넘기 롤
 *    (역진자: 천천히 기울다 가속 — 피벗 중심 실제 회전으로 하강이 물리적으로 발생)
 *  - 롤 완료 시 반대편 패드 재부착: 새 HP = 찐득 주스 × 그 위치 머테리얼
 *    주스는 재부착마다 감소 → 결국 반드시 낙하
 *  - 지지가 위쪽뿐(매달림)이면 롤 없이 버티다 패드가 하나씩 죽고,
 *    마지막 패드는 진자 스윙 → 낙하 (필-오프)
 *  - 노그립 존: 그 위치 패드는 재부착 실패 → 비대칭 크롤/조기 낙하
 */
window.ST = window.ST || {};

(function () {
  const K_MAX = 2.45;      // 튕김 한계 — 첫 경험 관대하게
  const TOY_R = 0.17;
  const SWEET = 0.62;
  const SWEET_HARD = 0.55; // 과속 쪽 품질 하락 완만화 (기존 1-SWEET=0.38)
  /* ── 충격량·게이지·퍼펙트 수식 ─────────────────────────────────────────
   * 게임(main.js)과 시뮬 하네스(tools/sim)가 여기 함수를 그대로 쓴다. 복사본을 두지
   * 않는다 — 복사본은 반드시 원본과 어긋난다 (R15 적대적 리뷰가 실제로 잡아냈다).
   *
   * 충격량 = (vz + TANGENT_K·tangent)·질량,   r = 충격량 / (접착 × K_MAX)
   *
   * 똑바로 던지면(vx=0) 벽까지의 z 거리 d = WALL_Z − HOLD_Z 가 고정이라 r(s) 에 닫힌 식이 있다:
   *   vz = KZ·s,  비행시간 = d/vz,  vy = KY·s − G/s   (G = g·d/KZ)
   *   r(s) = (KZ·s + TANGENT_K·|KY·s − G/s|)·질량 / 한계
   * |vy| 때문에 도착이 궤적 정점이 되는 s0 = √(G/KY) ≈ 1.29 px/ms 에서 식이 갈린다.
   * 그 아래로 던지면 벽에 닿을 때 이미 하강 중이라, 세게 던질수록 |vy| 가 줄어 vz 증가를
   * 상쇄한다 — r 이 세기에 둔감해진다. 위면 반대로 민감해진다 (R15). */
  const TANGENT_K = 0.35;   // 접선 성분이 충격량에 기여하는 비율
  const TANGENT_DIV = 1.21; // 게이지 limit — 최악(비스듬한 던지기) 기준 안전 하한. 스윕으로 정함

  function impulseOf(impact, shape) {
    return (impact.vz + TANGENT_K * Math.hypot(impact.vx, impact.vy)) * shape.mass;
  }

  function flightConsts() {
    const T = ST.Physics.TUNE;
    const G = T.GRAVITY * (T.WALL_Z - T.HOLD_Z) / T.KZ;
    return { T, G, s0: Math.sqrt(G / T.KY) };
  }

  /* 똑바로 던졌을 때 단위질량 충격량 (연속 모델). */
  function straightImpulse(s) {
    const c = flightConsts();
    return c.T.KZ * s + TANGENT_K * Math.abs(c.T.KY * s - c.G / s);
  }

  /* 전패드 접촉 시 접착 한계. */
  function adhesionLimit(shape, map) {
    const sumGrip = shape.stickyPoints.reduce((a, p) => a + p.grip, 0);
    return sumGrip * map.mat.grip * K_MAX;
  }

  /* r(s) = SWEET 인 던지기 세기. 상승 구간(s ≥ s0)은 양근 하나, 하강 구간은 두 근 중
   * 큰 것 ("세게 = 강하게" 직관과 맞는 쪽). 근이 없으면(저그립 벽) 하강식의 최소점을
   * 준다 — SWEET 에 가장 가까운 r 이고, exact=false 로 알린다. */
  function solveSweet(shape, limit) {
    const { T, G, s0 } = flightConsts();
    const C = SWEET * limit / shape.mass;
    const aHi = T.KZ + TANGENT_K * T.KY, c = TANGENT_K * G;
    const sHi = (C + Math.sqrt(C * C + 4 * aHi * c)) / (2 * aHi);
    if (sHi >= s0) return { s: sHi, exact: true, branch: 'ascending' };
    const aLo = T.KZ - TANGENT_K * T.KY;
    const disc = C * C - 4 * aLo * c;
    if (disc < 0) return { s: Math.sqrt(c / aLo), exact: false, branch: 'no-root' };
    return { s: Math.min(s0, (C + Math.sqrt(disc)) / (2 * aLo)), exact: true, branch: 'descending' };
  }

  /* 게이지 밴드 (플릭 속도 px/ms). min ≤ sweet ≤ limit ≤ max 를 보장한다 — 저그립
   * 벽을 추가해도 sweet 마커가 빨간 존에 그려지거나 초록 존이 뒤집히지 않는다. */
  function gaugeBand(shape, map, minFlick) {
    const T = ST.Physics.TUNE;
    const lim = adhesionLimit(shape, map);
    const max = T.VZ_MAX / T.KZ;
    const limit = Math.max(minFlick, Math.min(max, lim / shape.mass / TANGENT_DIV / T.KZ));
    const sw = solveSweet(shape, lim);
    const sweet = Math.max(minFlick, Math.min(limit, sw.s));
    return { min: minFlick, sweet, limit, max, exact: sw.exact && sweet === sw.s, branch: sw.branch };
  }

  /* 퍼펙트 판정 폭 |r − SWEET|.
   * 예전 기준 q>0.9 는 r 0.42~0.79 로 부착 범위의 37% 라 평균 플레이어의 78% 가
   * 퍼펙트를 받았다 (R10). 고정 폭 0.035 로 좁혔더니, 이번엔 세기 기준 폭이 맵마다
   * 달라졌다 — 칠판 8% / 냉장고 28% (r(s) 의 기울기가 s0 위·아래에서 3배 차이) —
   * 퍼펙트율이 22% vs 62% 로 갈렸다 (R15).
   *
   * 그래서 폭을 조합(모형×맵)마다 sweet 지점의 민감도에 비례시킨다. 던지기마다 재지
   * 않는다 — 첫 구현이 그랬는데, 정점(vy=0)에서 부호가 뒤집혀 퍼펙트 구간이 네 개의
   * 섬으로 쪼개졌다(세게 던지면 퍼펙트→아님→다시 퍼펙트). 조합당 한 값이면 구간이
   * 하나다. 민감도는 sweet ±PERFECT_HALF 의 할선 기울기라 정점에 걸쳐도 매끄럽다.
   * 검증: node tools/sim/gauge.js */
  const PERFECT_BASE = 0.0245;  // 기준 기울기(접선 항 없음)에서의 밴드
  const PERFECT_HALF = 0.04;    // 할선 반폭 (sweet 대비) ≈ 의도한 세기 창
  const PERFECT_SENS_MIN = 0.35, PERFECT_SENS_MAX = 1.80;

  function perfectBand(shape, map) {
    const { T } = flightConsts();
    const lim = adhesionLimit(shape, map);
    const s = solveSweet(shape, lim).s;
    const a = s * (1 - PERFECT_HALF), b = s * (1 + PERFECT_HALF);
    const scale = (straightImpulse(b) - straightImpulse(a)) / (T.KZ * (b - a));
    return PERFECT_BASE * Math.max(PERFECT_SENS_MIN, Math.min(PERFECT_SENS_MAX, scale));
  }
  const SWING_MAX = 1.05;

  /* ── 크롤 v3 (기본. 2026-12-01 부터) ────────────────────────────────────────
   * v2 는 매판 같은 대본이 돈다 (칠판×찐득맨: 구르기 2~3회가 95%, 간격의 변동계수 0.11,
   * 결말의 97% 가 "구른 뒤 재부착 실패" — tools/sim/crawl.js). v3 는 동작을 지지 형태에서 끌어낸다.
   *   PIVOT  아래 지지가 버티다 약한 쪽이 떨어지고, 남은 한 점을 축으로 옆돌기.
   *          방향은 동전이 아니라 무게중심이 축의 어느 쪽인가 (진자 운동 그대로)
   *   CHAIN  착지는 확률이다. 못 붙으면 멈추지 않고 벽을 타고 한 번 더 구른다
   *   SWING  위 한 점에 매달리면 진자. 흔들림 끝에서 빈 팔이 벽을 짚으면 이어진다
   *   NOISE  패드 수명을 로그정규로 (짧은 멈춤이 많고 가끔 아주 길다)
   *   MICRO  버티는 동안의 잔움직임 (패드 하나가 떨어졌다 붙는다)
   * 예전 동작과 비교: 주소에 ?crawl=v2, 또는 ST.Sticky.crawl = 'v2'. 스위치 다섯 개는 따로 끌 수 있다.
   * v2 경로에는 난수 호출을 하나도 더하지 않았다 — v2 로 돌리면 2026-12-01 이전과 같은 결과가 나온다
   * (tools/sim/crawl.js 가 두 버전을 같은 던지기로 나란히 잰다).
   * 끝나는 보장: 다시 붙는 모든 경로(착지·짚기·잔움직임)가 주스를 쓰고, 주스가 바닥나면 붙을 확률이 0 이다. */
  const V3 = {
    PIVOT: true, CHAIN: true, SWING: true, NOISE: true, MICRO: true,
    PIV_G: 7.5, PIV_LMIN: 0.11, PIV_DAMP: 0.9,   // 진자: 유효 중력 / 최소 팔 길이 / 감쇠
    SW_DAMP: 0.55, SW_STRESS: 1.6,                // 매달림: 감쇠 / 축 패드가 닳는 배율
    SW_KICK_MIN: 1.4, SW_KICK_VAR: 1.4,           // 매달리기 시작할 때의 첫 흔들림 (rad/s)
    CATCH: 0.9,                                   // 흔들림 끝에서 짚을 확률 = 착지 확률 × 이 값
    P_MIN: 0.06, P_MAX: 0.97, P_POW: 0.8,         // 착지 확률: 남은 주스 비율의 함수
    COST: 0.14, COST_FAIL: 0.4, COST_CATCH: 0.3,   // 착지당 주스 / 실패한 시도 / 짚기 시도 (COST 의 배율)
    CHAIN_DECAY: 0.72, CHAIN_MAX: 4,              // 연속 실패마다 확률 감쇠 / 최대 연쇄
    OFF_MIN: 0.25, OFF_VAR: 0.6,                  // 착지를 놓친 뒤 벽에서 아예 떨어질 확률 = MIN + VAR×(1−주스 비율).
                                                  // 기운이 남았으면 벽을 타고 더 구르고, 바닥났으면 그 자리에서 떨어진다
    T_G: 6.5, T_VMAX: 2.2,                        // 벽을 타고 구를 때의 가속 / 종단 속도 (m/s)
    RJ_SIG: 0.34,                                 // 패드 수명 로그정규 σ. 품질과 무관하게 둔다 —
                                                  // 나쁜 던지기의 σ 를 키웠더니 오래 사는 패드가 생겨 오히려 더 버텼다
    PACE: 1.8,                                    // 패드가 닳는 속도 배율 (v2 대비)
    PACE_Q: 0.5,                                  // 잘 던질수록 한 자세로 오래 버틴다: 배율 × (1 + PACE_Q×(0.7 − 품질))
    MICRO_RATE: 0.16,                             // 잔움직임 빈도 (/s)
  };
  let CRAWL = 'v3';
  try {
    if (typeof location !== 'undefined' && /[?&]crawl=v2\b/.test(location.search)) CRAWL = 'v2';
  } catch (e) { /* 주소를 못 읽으면 기본값 */ }

  function gaussR() {
    const u = Math.max(1e-9, Math.random()), v = Math.random();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }
  function v3Rj(q) {
    return Math.max(0.55, Math.min(2.4, Math.exp(V3.RJ_SIG * gaussR())));
  }
  /* 한 점(P.pivot)에 매인 강체 진자 한 스텝. th = 축에서 본 무게중심의 각 (위쪽 수직이 0, +x 쪽이 +).
   * 위에 있으면 넘어지고(역진자) 아래 있으면 흔들린다 — 옆돌기와 매달림이 같은 식이다. */
  function pendStep(st, P, dt, damp) {
    const rx = st.x - P.pivot.x, ry = st.y - P.pivot.y;
    const L = Math.max(0.05, Math.hypot(rx, ry));
    let th = Math.atan2(rx, ry);
    P.w += ((V3.PIV_G / Math.max(V3.PIV_LMIN, L)) * Math.sin(th) - damp * P.w) * dt;
    const d = Math.max(-0.3, Math.min(0.3, P.w * dt));   // 프레임당 회전 상한 (안정성)
    th += d;
    st.x = P.pivot.x + Math.sin(th) * L;
    st.y = P.pivot.y + Math.cos(th) * L;
    st.angle += d;   // 화면(y 아래+)의 시계 방향 = 월드에서 위→+x 로 도는 방향
    P.turned += Math.abs(d);
    return { th, L };
  }

  // v2 튜닝 (시뮬로 조정)
  const V2 = {
    PADK: 6.0,          // 패드 감쇠 배율
    LOAD_TOP: 0.85,     // 위쪽 패드 하중 가중 (대체로 위부터 벗겨지되 예외 허용)
    // 주스 = 크롤 수명. 품질 비중을 키워 "잘 던지면 바닥까지 라이드" 가능하게
    JUICE0: 0.45, JUICE_Q: 1.0,  // 초기치 = JUICE0 + JUICE_Q×품질그립
    JUICE_COST: 0.11,   // 재부착당 주스 소모 (롤 상한 ~6-8회)
    JUICE_VELCOST: 0.02,
    JUICE_WEAK: 0.22,   // 이하로는 재부착 약화
    JUICE_FAIL: 0.09,   // 이하는 재부착 실패
    RESTICK_HP: 1.45,   // 재부착 HP 배율 — 플립 후에도 확실히 버티게
    TOPPLE_RATIO: 0.35, // 지지 HP가 초기 대비 이 비율 미만이면 topple (빠른 템포)
    TORQUE_STRESS: 1.35,
    ROLL_L: TOY_R * 1.15,
    ROLL_NUDGE: 0.14,   // 초기 기울기(rad)
    ROLL_CONTACT: TOY_R * 0.75, // 재접촉 판정 깊이 — 완전한 끝넘기(~π)와 회당 ~0.28m 하강
    ROLL_MAXPHI: Math.PI * 1.5,
    SETTLE: 0.35,
    // 크롤 다이나믹스 — 던지기 개성이 크롤 서사로 이어지게
    GEO_ALIGN: 0.22,    // 접선 진행 방향 쪽 패드 눌림(강) / 반대쪽 스침(약) 계수
    GEO_SPIN: 0.14,     // 커브 스핀 쪽 사이드 비틀림 약화 계수
    JIT_BASE: 0.15,     // 패드 HP 지터 최소폭 (퍼펙트 부착 ±15% — 롱라이드 꼬리 유지)
    JIT_Q: 0.18,        // 품질 나쁠수록 지터 확대 (최대 ±33%) — 대충 붙으면 카오스
    SLIP_RATE: 0.35,    // 저품질 미끄덩 기본 확률/s (×(1-q)×경과 가중)
    // 롤 방향 확률 샘플링 — 한쪽 고정 방지, 지그재그 라이드
    ROLL_MOMENTUM: 0.12,   // 직전 롤 방향 관성 가중
    ROLL_HP_BIAS: 0.25,    // 좌우 잔여 HP 비대칭 가중 (약한 쪽으로)
    CURVE_BIAS: 30,        // driftX → 방향 가중 환산 (커브 초반 지배)
    CURVE_ROLL_DECAY: 0.55, // 롤 한 번마다 커브 편향 감쇠 (1~2롤 후 자유)
  };

  function bell(r) {
    const d = (r - SWEET) / (r < SWEET ? SWEET : SWEET_HARD);
    return Math.max(0, 1 - d * d);
  }

  function rotPt(p, a) {
    const c = Math.cos(a), s = Math.sin(a);
    return { x: p.x * c - p.y * s, y: p.x * s + p.y * c };
  }

  // 패드 월드 좌표 (로컬 y아래+ → 월드 y위+)
  function pointWorld(st, p) {
    const r = rotPt(p, st.angle);
    return { x: st.x + r.x * TOY_R, y: st.y - r.y * TOY_R };
  }

  const Sticky = {
    TOY_R, V2, V3, pointWorld, K_MAX, SWEET,
    get crawl() { return CRAWL; },
    set crawl(v) { CRAWL = v === 'v3' ? 'v3' : 'v2'; },
    TANGENT_K, TANGENT_DIV, PERFECT_BASE,
    impulseOf, straightImpulse, adhesionLimit, solveSweet, gaugeBand, perfectBand,

    /* ---------------- 충돌 해석 (포인트 단위 머테리얼) ---------------- */
    resolveImpact(impact, shape, map) {
      const speed = Math.hypot(impact.vx, impact.vy, impact.vz);
      const incidence = impact.vz / speed;

      const geo = new Set();
      if (incidence > 0.86) {
        shape.stickyPoints.forEach((p) => geo.add(p.id));
      } else {
        const ld = { x: impact.vx, y: -impact.vy };
        const l = Math.hypot(ld.x, ld.y) || 1;
        ld.x /= l; ld.y /= l;
        shape.stickyPoints.forEach((p) => {
          const rp = rotPt(p, impact.angle);
          if (rp.x * ld.x + rp.y * ld.y > -0.15) geo.add(p.id);
        });
        if (geo.size === 0) geo.add(shape.stickyPoints[0].id);
      }

      const fake = { x: impact.x, y: impact.y, angle: impact.angle };
      const contacts = new Set();
      let adhesion = 0;
      let centerMat = ST.Materials.materialAt(map, impact.x, impact.y);
      const wpos = {};
      shape.stickyPoints.forEach((p) => {
        if (!geo.has(p.id)) return;
        const w = pointWorld(fake, p);
        const m = ST.Materials.materialAt(map, w.x, w.y);
        if (m) {
          contacts.add(p.id);
          adhesion += p.grip * m.grip;
          wpos[p.id] = w;
          if (!centerMat) centerMat = m;
        }
      });

      // 충격 기하 → 패드별 초기 HP 계수 (결정론적): 가로 미끄러짐 진행 쪽 = 눌림(강),
      // 반대쪽 = 스침(약), 커브 스핀 도는 쪽 사이드 = 비틀림(약).
      // 수직 성분은 제외 — 모든 던지기가 위로 스치므로 넣으면 아래 패드 상시 약화 편향.
      // 가로·스핀은 조준·커브에 따라 던지기마다 달라져 "어느 패드부터 죽는지"가 매판 바뀐다.
      const geoF = {};
      const tvx = impact.vx;
      const sp = impact.spin || 0;
      const spN = Math.min(1, Math.abs(sp) / 18);
      contacts.forEach((id) => {
        const w = wpos[id];
        const dx = w.x - impact.x;
        const dmag = Math.hypot(dx, w.y - impact.y) || 1;
        let f = 1;
        if (Math.abs(tvx) > 0.25) {
          f += V2.GEO_ALIGN * (dx / dmag) * Math.sign(tvx) * Math.min(1, Math.abs(tvx) / 1.5);
        }
        if (spN > 0.15 && Math.abs(dx) > 0.02) {
          f -= V2.GEO_SPIN * spN * (Math.sign(dx) === Math.sign(sp) ? 1 : -0.3);
        }
        geoF[id] = Math.max(0.72, Math.min(1.28, f));
      });

      if (contacts.size === 0 || adhesion < 0.3) {
        return { stuck: false, reason: 'nogrip', contacts: geo, speed };
      }

      const impulse = impulseOf(impact, shape);
      const limit = adhesion * K_MAX;

      if (impulse > limit) {
        return { stuck: false, reason: 'bounce', contacts, adhesion, impulse, speed };
      }

      const r = impulse / limit;
      const q = bell(r);
      const spinPenalty = Math.min(0.25, Math.abs(impact.spin) * 0.006);
      const gh = Math.max(0.15, (0.42 + 0.58 * q) * (1 - spinPenalty));

      return {
        stuck: true, contacts, adhesion, impulse, speed, geoF,
        quality: q, gh, perfect: Math.abs(r - SWEET) < perfectBand(shape, map), mat: centerMat || map.mat,
      };
    },

    /* ---------------- 부착 상태 생성 (v2: 패드 HP + 주스) ---------------- */
    createStuck(res, impact, shape, map) {
      const st = {
        shape, map,
        mat: res.mat || map.mat,
        x: impact.x, y: impact.y,
        angle: impact.angle % (Math.PI * 2),
        t: 0, holdTime: 0,
        phase: 'settle', phaseT: 0,
        driftX: (impact.spin || 0) * 0.0012,
        // 충돌 팬케이크 — 충격 속도 비례 (살살 0.68 ~ 강타 0.53), 스프링이 젤리 바운스로 복원
        wob: 1.0, squash: Math.max(0.53, Math.min(0.68, 0.78 - (impact.vz || 6) * 0.025)), sqV: 0,

        mood: 'happy',
        peel: null, roll: null,
        contacts: new Set(),
        pads: [],
      };
      st.q = res.quality != null ? res.quality : 0.5;

      // 주스: 던지기 품질이 좋을수록 오래 산다 (개체 랜덤 — 품질 나쁠수록 폭 확대)
      // shape.juiceMod: 모형별 라이드 여력 보정 (별 = 데굴이 정체성 유지)
      const jm = 0.05 + 0.10 * (1 - st.q);
      st.juiceMax = (V2.JUICE0 + V2.JUICE_Q * res.gh) * (shape.juiceMod || 1) * (1 - jm + Math.random() * 2 * jm);
      st.juice = st.juiceMax;
      st.gh = 1;

      // 패드 초기화: HP = 품질 × 그 위치 머테리얼 × 충격 기하 계수(geoF) × 지터.
      // 지터 폭은 품질 연동(퍼펙트 ±10% ~ 슬로피 ±30%) — 잘 붙으면 안정, 대충이면 카오스
      const jAmp = V2.JIT_BASE + V2.JIT_Q * (1 - st.q);
      const rjAmp = jAmp * 0.9;
      shape.stickyPoints.forEach((p) => {
        const w = pointWorld(st, p);
        const m = ST.Materials.materialAt(map, w.x, w.y);
        const stuck = res.contacts.has(p.id) && !!m;
        const gf = (res.geoF && res.geoF[p.id]) || 1;
        const jitter = 1 - jAmp + Math.random() * 2 * jAmp;
        // 캡은 베이스에만 — 지터·기하 계수까지 뭉개면 패드 분산이 사라진다 (경향성 원인)
        const hp = stuck ? Math.min(1.2, (0.55 + 0.7 * res.gh) * m.grip) * gf * jitter : 0;
        st.pads.push({
          id: p.id, def: p, stuck, hp, hp0: Math.max(0.001, hp),
          rj: 1 - rjAmp + Math.random() * 2 * rjAmp,
        });
        if (stuck) st.contacts.add(p.id);
      });
      if (CRAWL === 'v3' && V3.NOISE) st.pads.forEach((p) => { p.rj = v3Rj(st.q); });
      return st;
    },

    stuckPads(st) { return st.pads.filter((p) => p.stuck); },

    // 렌더용: 부착 패드 (약한 패드는 깜빡)
    displayContacts(st, time) {
      const out = new Set();
      for (const p of st.pads) {
        if (!p.stuck || p.flick > 0) continue;
        if (p.hp > 0.3 || Math.sin(time * 14 + p.id.length) > -0.2) out.add(p.id);
      }
      return out;
    },

    /* ---------------- 매 프레임 갱신 ---------------- */
    update(st, dt) {
      const ev = [];
      st.t += dt;
      st.phaseT += dt;

      st.wob = Math.max(0, st.wob - dt * 2.2);
      // 스쿼시 = 감쇠 스프링 (오버슈트 젤리 바운스). slip/land이 즉시값 세팅해도 자연 복원
      st.sqV = (st.sqV || 0) + (1 - st.squash) * 170 * dt;
      st.sqV *= Math.exp(-dt * 6);
      st.squash += st.sqV * dt;
      st.gh = Math.max(0, st.juice / st.juiceMax);
      if (CRAWL === 'v3') for (const p of st.pads) if (p.flick > 0) p.flick -= dt;

      if (st.phase === 'peel') {
        this._updatePeel(st, dt, ev);
        return ev;
      }

      // 벽에서 떨어져 구르는 중 — 버티는 시간으로 세지 않는다 (v3)
      if (st.phase === 'tumble') {
        this._v3Tumble(st, dt, ev);
        return ev;
      }

      st.holdTime += dt;
      const T = ST.Physics.TUNE;

      if (st.phase === 'swing') {
        this._v3Swing(st, dt, ev);
        return ev;
      }

      if (st.phase === 'settle') {
        if (st.phaseT > V2.SETTLE) { st.phase = 'hold'; st.phaseT = 0; }
        return ev;
      }

      if (st.phase === 'roll') {
        if (st.roll.v3) this._v3Pivot(st, dt, ev);
        else this._updateRoll(st, dt, ev);
        return ev;
      }
      const v3 = CRAWL === 'v3';

      // ---------- hold: 패드 하중 감쇠 ----------
      const matC = ST.Materials.materialAt(st.map, st.x, st.y);
      if (matC) st.mat = matC;
      const mat = st.mat;

      // 연속 미끄러짐 (유리)
      if (mat.slideCont) {
        st.y -= (mat.slideCont / 300) * dt;
        if (Math.random() < dt * 2.2) ev.push('slip');
      } else {
        // 저품질 미끄덩: 대충 붙은 부착은 가끔 찔끔 미끄러진다.
        // 확률 ∝ (1-품질)×경과 — 이산 사건이라 매판 다른 전개로 읽힌다
        const prog = Math.min(1, st.holdTime / 6);
        if (Math.random() < dt * V2.SLIP_RATE * (1 - (st.q || 0.5)) * (0.25 + 0.75 * prog)) {
          st.y -= 0.03 + Math.random() * 0.03;
          st.wob = Math.min(1, st.wob + 0.5);
          st.squash = 1.12;
          ev.push('slip');
        }
      }

      const stuck = this.stuckPads(st);
      // 스탠스 분류: 위/아래 지지 여부 → 안정(둘 다) / 매달림(위만) / 토크 버팀(아래만)
      let hasAbove = false, hasBelow = false;
      stuck.forEach((p) => {
        const wy = pointWorld(st, p.def).y;
        if (wy > st.y + 0.01) hasAbove = true;
        else if (wy < st.y - 0.01) hasBelow = true;
      });
      const belowOnly = hasBelow && !hasAbove;
      // v3: 한 번 버티는 시간을 줄이고 움직임을 늘린다. 잘 던진 판은 자세마다 더 오래 버틴다
      const pace = v3 ? V3.PACE * (1 + V3.PACE_Q * (0.7 - (st.q == null ? 0.5 : st.q))) : 1;
      if (stuck.length) {
        // 하중 분배: 무게중심보다 위(장력) 패드가 더 소모.
        // 아래만 지지 = 넘어지려는 토크를 그립이 버팀 → 추가 스트레스
        const stress = belowOnly ? V2.TORQUE_STRESS : 1.0;
        let wsum = 0;
        const ws = stuck.map((p) => {
          const w = pointWorld(st, p.def);
          const hi = (w.y - st.y) / TOY_R; // +위
          const load = 1 + V2.LOAD_TOP * Math.max(0, hi);
          wsum += load;
          return { p, load, wpos: w };
        });
        for (const { p, load, wpos } of ws) {
          const m = ST.Materials.materialAt(st.map, wpos.x, wpos.y);
          if (!m) { p.hp = 0; continue; } // 크롤로 노그립 존 진입
          const share = (load / wsum) * stuck.length; // 평균 1
          p.hp -= m.decay * st.shape.decayMod * share * stress * V2.PADK * (p.rj || 1) * pace * dt;
        }
      }

      if (v3 && V3.MICRO) this._v3Micro(st, dt, ev, stuck);

      // 죽은 패드 정리
      for (const p of st.pads) {
        if (p.stuck && p.hp <= 0) {
          p.stuck = false;
          st.contacts.delete(p.id);
          st.wob = Math.min(1, st.wob + 0.45);
          const w = pointWorld(st, p.def);
          ev.push({ type: 'pop', x: w.x, y: w.y });
        }
      }

      const left = this.stuckPads(st);
      st.mood = st.juice / st.juiceMax > 0.45 ? 'happy' : 'worry';

      if (left.length === 0) {
        if (v3 && V3.CHAIN && st.juice > V2.JUICE_FAIL) {
          this._v3StartTumble(st, ev, st.driftX * 20, -0.1, (Math.random() < 0.5 ? -1 : 1) * 4);
          return ev;
        }
        ev.push('fall');
        st.end = 'drop';
        st.fallKick = { vx: st.driftX * 20, vy: 0.1, rotV: (Math.random() < 0.5 ? -1 : 1) * 3 };
        return ev;
      }

      if (left.length === 1) {
        // 마지막 패드: 아래 지지면 1점 topple 롤로 체인 연장 (바닥 라이드 핵심),
        // 위에 매달린 상태면 진자 스윙 낙하
        const wy = pointWorld(st, left[0].def).y;
        if (wy < st.y - 0.01 && st.juice > V2.JUICE_FAIL) {
          if (left[0].hp / left[0].hp0 < V2.TOPPLE_RATIO) {
            if (v3 && V3.PIVOT) this._v3StartPivot(st, ev, left[0]);
            else this._startRoll(st, ev, left);
          }
        } else if (v3 && V3.SWING && wy >= st.y - 0.01 && st.juice > V2.JUICE_FAIL) {
          this._v3StartSwing(st, ev, left[0], null);
        } else {
          st.end = 'hang';
          this._startPeel(st, ev, 0.05, true);
        }
        return ev;
      }

      // 아래만 지지: 그립이 topple 토크를 버티다 소진(32% 미만) → 끝-넘기 롤
      let above2 = false, below2 = false;
      left.forEach((p) => {
        const wy = pointWorld(st, p.def).y;
        if (wy > st.y + 0.01) above2 = true;
        else if (wy < st.y - 0.01) below2 = true;
      });
      if (below2 && !above2) {
        const minRatio = Math.min(...left.map((p) => p.hp / p.hp0));
        if (minRatio < V2.TOPPLE_RATIO) {
          if (v3 && V3.PIVOT) this._v3TopplePivot(st, ev, left);
          else this._startRoll(st, ev, left);
          return ev;
        }
      }

      // 벽 하단/노그립 중심 → 필-오프
      if (st.y < T.WALL_BOTTOM + TOY_R * 0.4) {
        st.end = 'ride';
        this._startPeel(st, ev, 0.07);
      } else if (!matC) {
        st.end = 'nogrip';
        this._startPeel(st, ev, 0.06);
      }
      return ev;
    },

    /* ---------------- 토크 롤 (끝-넘기) ---------------- */
    _startRoll(st, ev, support) {
      let px = 0, py = 0;
      support.forEach((p) => { const w = pointWorld(st, p.def); px += w.x; py += w.y; });
      px /= support.length; py /= support.length;
      // 방향: 매 롤 확률 샘플링 — 커브 편향(롤마다 감쇠) + 좌우 HP 비대칭(약한 쪽)
      // + 직전 방향 관성. 클램프 [0.15,0.85]라 한쪽 영구 고정이 없고 지그재그가 나온다.
      let bias = Math.max(-0.35, Math.min(0.35, st.driftX * V2.CURVE_BIAS));
      let lh = 0, rh = 0;
      support.forEach((p) => {
        const w = pointWorld(st, p.def);
        if (w.x < st.x - 0.01) lh += p.hp;
        else if (w.x > st.x + 0.01) rh += p.hp;
      });
      const tot = lh + rh;
      if (tot > 0.01) bias += ((lh - rh) / tot) * V2.ROLL_HP_BIAS; // 약한 쪽(-작은 합)으로
      if (st.lastRollDir) bias += st.lastRollDir * V2.ROLL_MOMENTUM;
      const pRight = Math.max(0.15, Math.min(0.85, 0.5 + bias));
      const dir = Math.random() < pRight ? 1 : -1;
      st.lastRollDir = dir;
      st.driftX *= V2.CURVE_ROLL_DECAY; // 커브 지배력은 초반 1~2롤로 제한
      st.roll = {
        pivot: { x: px, y: py },
        pivotIds: support.map((p) => p.id),
        phi: 0, vel: Math.random() * 0.6, dir,
        step: st.shape.rollStep || Math.PI,
      };
      st.phase = 'roll';
      st.phaseT = 0;
      ev.push('roll');
    },

    _updateRoll(st, dt, ev) {
      const R = st.roll;
      const T = ST.Physics.TUNE;
      // 역진자: 기울수록 가속 (π/2 이후는 관성 유지)
      if (R.nudge == null) R.nudge = V2.ROLL_NUDGE * (0.7 + Math.random() * 0.7);
      const acc = (9.8 / V2.ROLL_L) * Math.sin(Math.min(R.phi + R.nudge, Math.PI / 2));
      R.vel += acc * dt;
      let d = Math.min(0.3, R.vel * dt); // 프레임당 회전 상한(안정성)
      R.phi += d;

      // 피벗 중심 실제 회전 → 하강이 물리로 발생
      // 주의: 바디 각도는 화면(y아래+) 기준 시계방향이 +. 월드(y위+)에서 같은 회전은
      // 수학적 음의 방향이므로 궤도는 -a 로 돌려야 몸통과 궤도가 일치한다.
      const a = d * R.dir;
      const c = Math.cos(a), s = Math.sin(a);
      const dx = st.x - R.pivot.x, dy = st.y - R.pivot.y;
      st.x = R.pivot.x + dx * c + dy * s;
      st.y = R.pivot.y - dx * s + dy * c;
      st.angle += a;
      st.x += st.driftX * dt * 30;

      // 완료 = 완전한 topple: 규정 스텝을 돌고 무게중심이 피벗 아래로 넘어간 순간 착지.
      // 중심이 피벗 위에 있는 동안은 계속 굴러감 → 상승 궤도 불가 + 회당 하강 극대화.
      const relX = st.x - R.pivot.x, relY = st.y - R.pivot.y;
      const relL = Math.hypot(relX, relY) || 0.01;
      let complete = R.phi >= V2.ROLL_MAXPHI ||
        (R.phi >= (R.step || Math.PI) && relY < -0.35 * relL);
      if (complete) {
        // 롤 완료: 피벗 패드 해제, 새 아래쪽 패드 재부착 시도
        const vel = R.vel;
        st.pads.forEach((p) => {
          if (R.pivotIds.includes(p.id)) { p.stuck = false; p.hp = 0; st.contacts.delete(p.id); }
        });
        ev.push('slip');

        st.juice -= V2.JUICE_COST + V2.JUICE_VELCOST * vel;
        let candidates = st.pads.filter((p) => !p.stuck && rotPt(p.def, st.angle).y > 0.2);
        if (!candidates.length) {
          candidates = st.pads.slice().sort((a2, b2) => rotPt(b2.def, st.angle).y - rotPt(a2.def, st.angle).y).slice(0, 2);
        }
        let stickN = 0;
        if (st.juice > V2.JUICE_FAIL) {
          for (const p of candidates) {
            const w = pointWorld(st, p.def);
            const m = ST.Materials.materialAt(st.map, w.x, w.y);
            if (!m) continue;
            let hp = st.juice * V2.RESTICK_HP * m.grip * (0.78 + Math.random() * 0.5);
            if (st.juice < V2.JUICE_WEAK) hp *= 0.45;
            p.stuck = true;
            p.hp = Math.min(1.2, hp);
            p.hp0 = Math.max(0.001, p.hp);
            p.rj = 0.86 + Math.random() * 0.28;
            st.contacts.add(p.id);
            stickN++;
          }
        }
        st.roll = null;

        if (!stickN) {
          st.end = 'miss';
          ev.push('fall');
          st.fallKick = { vx: st.driftX * 25, vy: -0.15, rotV: vel * R.dir * 0.7 };
          return;
        }
        st.phase = 'hold';
        st.phaseT = 0;
        st.wob = 0.85;
        st.squash = 0.7; // 착지 = 눌림 (스프링이 복원)
        ev.push('land');
        // 착지 직후 하단/노그립 즉시 판정
        const T2 = ST.Physics.TUNE;
        if (st.y < T2.WALL_BOTTOM + TOY_R * 0.4) { st.end = 'ride'; this._startPeel(st, ev, 0.07); }
      }
    },

    /* ---------------- 필-오프 (순차 분리 → 진자) ---------------- */
    _startPeel(st, ev, interval, swingOnly) {
      st.phase = 'peel';
      st.phaseT = 0;
      st.mood = 'worry';
      let ids = [...st.contacts];
      if (!ids.length) ids = st.pads.filter((p) => p.hp > 0).map((p) => p.id);
      if (!ids.length) ids = [st.pads[0].id];
      const byId = {};
      st.shape.stickyPoints.forEach((p) => { byId[p.id] = p; });
      ids.sort((a, b) => pointWorld(st, byId[b]).y - pointWorld(st, byId[a]).y);
      if (swingOnly) ids = ids.slice(-1);
      st.peel = {
        order: ids, byId,
        timer: 0.0001,
        interval: Math.max(0.05, (interval || 0.14) * (ids.length > 5 ? 0.6 : 1)),
        swing: null, swingT: 0,
      };
      st.contacts = new Set(ids);
      ev.push('peelstart');
    },

    _updatePeel(st, dt, ev) {
      const P = st.peel;

      if (!P.swing) {
        P.timer -= dt;
        if (P.timer <= 0) {
          if (P.order.length > 1) {
            const id = P.order.shift();
            const pw = pointWorld(st, P.byId[id]);
            st.contacts.delete(id);
            st.wob = Math.min(1, st.wob + 0.5);
            P.timer = P.interval;
            ev.push({ type: 'pop', x: pw.x, y: pw.y });
          }
          if (P.order.length === 1 && !P.swing) {
            const pivotP = P.byId[P.order[0]];
            const pw = pointWorld(st, pivotP);
            const dx = st.x - pw.x, dy = st.y - pw.y;
            const L = Math.max(0.06, Math.hypot(dx, dy));
            P.swing = {
              pivot: pw, L,
              a: Math.atan2(dx, -dy),
              v: (Math.random() < 0.5 ? 1 : -1) * (0.5 + Math.random()),
            };
            ev.push('swing');
          }
        }
      } else {
        const S = P.swing;
        P.swingT += dt;
        const acc = -(9.8 / S.L) * Math.sin(S.a) - 1.6 * S.v;
        S.v += acc * dt;
        const prev = S.a;
        S.a += S.v * dt;
        st.angle -= S.a - prev; // 화면 좌표계(y아래+)에선 반대 부호
        st.x = S.pivot.x + Math.sin(S.a) * S.L;
        st.y = S.pivot.y - Math.cos(S.a) * S.L;
        if (P.swingT > SWING_MAX) {
          st.contacts.clear();
          st.end = st.end || 'peel';
          ev.push('fall');
          st.fallKick = {
            vx: S.v * S.L * Math.cos(S.a),
            vy: S.v * S.L * Math.sin(S.a) * 0.5,
            rotV: S.v * 1.2,
          };
        }
      }
    },
  };

  Object.assign(Sticky, {
    /* 지금 자리에서 착지가 붙을 확률. 주스가 바닥이거나 그립 없는 자리면 0 */
    _v3PStick(st) {
      const m = ST.Materials.materialAt(st.map, st.x, st.y);
      if (!m || st.juice <= V2.JUICE_FAIL) return 0;
      // 분모는 퍼펙트 던지기의 주스(고정값)다. 자기 최대치로 나누면 던지기 품질이 약분돼
      // 대충 던져도 똑같이 붙는다 — 실력이 여기서 이어진다
      const jr = Math.max(0, Math.min(1, (st.juice - V2.JUICE_FAIL) / (V2.JUICE0 + V2.JUICE_Q - V2.JUICE_FAIL)));
      return (V3.P_MIN + (V3.P_MAX - V3.P_MIN) * Math.pow(jr, V3.P_POW)) * Math.sqrt(Math.min(1, m.grip));
    },

    /* 후보 패드를 벽에 붙인다. slap = 닿는 속도(m/s) — 세게 닿을수록 단단하다. 붙은 수를 돌려준다 */
    _v3Stick(st, cand, slap) {
      const slapF = 0.8 + 0.4 * Math.min(1, slap / 1.5);
      let n = 0;
      for (const p of cand) {
        if (p.stuck) continue;
        const w = pointWorld(st, p.def);
        const m = ST.Materials.materialAt(st.map, w.x, w.y);
        if (!m) continue;
        if (n > 0 && Math.random() > 0.8) continue;   // 전부 붙지는 않는다
        let hp = st.juice * V2.RESTICK_HP * m.grip * (0.78 + Math.random() * 0.5) * slapF;
        if (st.juice < V2.JUICE_WEAK) hp *= 0.45;
        p.stuck = true;
        p.hp = Math.min(1.2, hp);
        p.hp0 = Math.max(0.001, p.hp);
        p.rj = V3.NOISE ? v3Rj(st.q) : 0.86 + Math.random() * 0.28;
        st.contacts.add(p.id);
        n++;
      }
      return n;
    },

    /* 착지 후보: 지금 몸 아래쪽을 향한 빈 패드. 없으면 가장 아래 둘 */
    _v3LowPads(st) {
      const free = st.pads.filter((p) => !p.stuck);
      const low = free.filter((p) => rotPt(p.def, st.angle).y > 0.2);
      if (low.length) return low;
      return free.sort((a, b) => rotPt(b.def, st.angle).y - rotPt(a.def, st.angle).y).slice(0, 2);
    },

    _v3Landed(st, ev) {
      st.roll = null; st.swing = null; st.tumble = null;
      st.phase = 'hold';
      st.phaseT = 0;
      st.wob = 0.85;
      st.squash = 0.7;
      st.mood = st.juice / st.juiceMax > 0.45 ? 'happy' : 'worry';
      ev.push('land');
      if (st.y < ST.Physics.TUNE.WALL_BOTTOM + TOY_R * 0.4) { st.end = 'ride'; this._startPeel(st, ev, 0.07); }
    },

    _v3Release(st, pad, ev) {
      if (!pad.stuck) return;
      pad.stuck = false;
      pad.hp = 0;
      st.contacts.delete(pad.id);
      const w = pointWorld(st, pad.def);
      ev.push({ type: 'pop', x: w.x, y: w.y });
    },

    /* 아래 지지 여럿이 버티다 한계: 가장 약한 쪽이 떨어지고, 거기서 가장 먼 패드가 축으로 남는다 */
    _v3TopplePivot(st, ev, left) {
      const weak = left.reduce((a, p) => (p.hp / p.hp0 < a.hp / a.hp0 ? p : a));
      const wx = pointWorld(st, weak.def).x;
      const rest = left.filter((p) => p !== weak);
      const pivot = rest.reduce((a, p) =>
        (Math.abs(pointWorld(st, p.def).x - wx) > Math.abs(pointWorld(st, a.def).x - wx) ? p : a));
      left.forEach((p) => { if (p !== pivot) this._v3Release(st, p, ev); });
      st.wob = Math.min(1, st.wob + 0.45);
      this._v3StartPivot(st, ev, pivot);
    },

    _v3StartPivot(st, ev, pad) {
      const pw = pointWorld(st, pad.def);
      const side = st.x - pw.x;   // 무게중심이 축의 어느 쪽인가
      const dir = Math.abs(side) > 0.012 ? Math.sign(side) : (Math.random() < 0.5 ? 1 : -1);
      st.roll = {
        v3: true, pivot: pw, pivotIds: [pad.id],
        w: dir * (0.4 + Math.random() * 0.8), turned: 0, dir,
        step: st.shape.rollStep || Math.PI, side0: Math.sign(side) || dir,
      };
      st.lastRollDir = dir;
      st.phase = 'roll';
      st.phaseT = 0;
      ev.push('roll');
    },

    _v3Pivot(st, dt, ev) {
      const R = st.roll;
      const r = pendStep(st, R, dt, V3.PIV_DAMP);
      const below = Math.cos(r.th) < -0.35;
      // 규정 스텝을 돌았거나, 그 전에 축 바로 아래를 지나면 착지 (아래를 지나 반대편으로 올라가지 않는다)
      const crossed = below && Math.sign(Math.sin(r.th)) === -R.side0;
      if (!((below && R.turned >= R.step) || crossed || R.turned >= V2.ROLL_MAXPHI)) return;

      const slap = Math.abs(R.w) * r.L;
      ev.push('slip');
      st.juice -= V3.COST * (0.6 + 0.8 * Math.random()) * (1 + 0.5 * Math.min(1, slap / 1.5));
      const pad = st.pads.find((p) => p.id === R.pivotIds[0]);
      const ok = !V3.CHAIN ? st.juice > V2.JUICE_FAIL : Math.random() < this._v3PStick(st);
      if (ok && this._v3Stick(st, this._v3LowPads(st), slap)) {
        this._v3Landed(st, ev);
        return;
      }
      if (!V3.CHAIN) {   // v2 와 같은 결말: 못 붙으면 낙하
        this._v3Release(st, pad, ev);
        st.roll = null;
        st.end = 'miss';
        ev.push('fall');
        st.fallKick = { vx: st.driftX * 25, vy: -0.15, rotV: R.w * 0.7 };
        return;
      }
      // 못 붙었다. 축이 아직 버티면 그대로 매달려 흔들리고, 아니면 벽을 타고 구른다
      if (V3.SWING && pad.stuck && pad.hp > 0) {
        this._v3StartSwing(st, ev, pad, R);
      } else {
        this._v3Release(st, pad, ev);
        this._v3StartTumble(st, ev, R.w * r.L * Math.cos(r.th), -R.w * r.L * Math.sin(r.th), R.w);
      }
    },

    /* 위 한 점에 매달림. from = 방금까지의 옆돌기(그 흔들림을 잇는다), 없으면 제자리에서 툭 */
    _v3StartSwing(st, ev, pad, from) {
      st.swing = {
        pivot: from ? from.pivot : pointWorld(st, pad.def), id: pad.id,
        w: from ? from.w : (Math.random() < 0.5 ? -1 : 1) * (V3.SW_KICK_MIN + Math.random() * V3.SW_KICK_VAR),
        turned: 0, t: 0, last: 0,
      };
      st.roll = null;
      st.phase = 'swing';
      st.phaseT = 0;
      st.mood = 'worry';
      ev.push('swing');
    },

    _v3Swing(st, dt, ev) {
      const S = st.swing;
      const pad = st.pads.find((p) => p.id === S.id);
      S.t += dt;
      const prevW = S.w;
      const r = pendStep(st, S, dt, V3.SW_DAMP);
      const m = ST.Materials.materialAt(st.map, S.pivot.x, S.pivot.y);
      pad.hp = m ? pad.hp - m.decay * st.shape.decayMod * V2.PADK * V3.SW_STRESS * (pad.rj || 1) * dt : 0;

      // 흔들림의 끝(속도가 뒤집히는 순간)에서 빈 팔이 벽을 짚어 본다. 거의 멈춘 흔들림은 짚지 못한다
      if (prevW * S.w < 0 && S.t - S.last > 0.12 && Math.abs(Math.sin(r.th)) > 0.12) {
        S.last = S.t;
        st.juice -= V3.COST * V3.COST_CATCH * (0.6 + 0.8 * Math.random());
        if (Math.random() < this._v3PStick(st) * V3.CATCH) {
          // 축에서 먼 팔부터 둘까지
          const far = st.pads.filter((p) => !p.stuck).sort((a, b) => {
            const wa = pointWorld(st, a.def), wb = pointWorld(st, b.def);
            return Math.hypot(wb.x - S.pivot.x, wb.y - S.pivot.y) - Math.hypot(wa.x - S.pivot.x, wa.y - S.pivot.y);
          }).slice(0, 2);
          if (this._v3Stick(st, far, 0.4)) { this._v3Landed(st, ev); return; }
        }
      }
      if (pad.hp <= 0) {
        this._v3Release(st, pad, ev);
        if (this._v3PStick(st) <= 0) {
          // 기운이 다했다: 구르지도 못하고 그 자리에서 뚝 떨어진다
          st.swing = null;
          st.end = 'hang';
          ev.push('fall');
          st.fallKick = { vx: S.w * r.L * Math.cos(r.th), vy: -0.1, rotV: S.w * 0.8 };
          return;
        }
        this._v3StartTumble(st, ev, S.w * r.L * Math.cos(r.th), -S.w * r.L * Math.sin(r.th), S.w);
      }
    },

    /* 벽에서 떨어져 벽을 타고 구른다. 반 스텝 돌 때마다 다시 붙어 본다 */
    _v3StartTumble(st, ev, vx, vy, w) {
      st.pads.forEach((p) => { p.stuck = false; p.hp = 0; });
      st.contacts.clear();
      const sgn = Math.sign(w) || (Math.random() < 0.5 ? -1 : 1);
      st.tumble = { vx, vy: Math.min(0, vy), w: sgn * Math.max(4, Math.abs(w)), n: 0, rot: 0, t: 0 };
      st.roll = null; st.swing = null;
      st.phase = 'tumble';
      st.phaseT = 0;
      st.mood = 'worry';
      ev.push('slip');
    },

    _v3Tumble(st, dt, ev) {
      const U = st.tumble;
      const T = ST.Physics.TUNE;
      U.t += dt;
      U.vy = Math.max(-V3.T_VMAX, U.vy - V3.T_G * dt);
      U.vx *= Math.exp(-2.5 * dt);
      st.x += U.vx * dt;
      st.y += U.vy * dt;
      const d = U.w * dt;
      st.angle += d;
      U.rot += Math.abs(d);
      // 결말: 한 번 놓치고 떨어지면 miss, 벽을 타고 여러 번 구르다 떨어지면 cascade
      const fall = (kind) => {
        st.tumble = null;
        st.end = kind || (U.n >= 2 ? 'cascade' : 'miss');
        ev.push('fall');
        st.fallKick = { vx: U.vx, vy: Math.max(-0.4, U.vy * 0.2), rotV: U.w * 0.7 };
      };
      if (st.y < T.WALL_BOTTOM + TOY_R * 0.4) { fall('cascade'); return; }
      if (Math.abs(st.x) > T.WALL_W / 2 + TOY_R) { fall('edge'); return; }
      if (U.rot < Math.max(0.6, (st.shape.rollStep || Math.PI) * 0.5) || U.t < 0.1) return;
      U.rot = 0;
      st.juice -= V3.COST * V3.COST_FAIL * (0.6 + 0.8 * Math.random());
      const p = this._v3PStick(st) * Math.pow(V3.CHAIN_DECAY, U.n + 1);
      if (Math.random() < p && this._v3Stick(st, this._v3LowPads(st), Math.abs(U.vy))) {
        this._v3Landed(st, ev);
        return;
      }
      U.n++;
      const jr = Math.max(0, Math.min(1, (st.juice - V2.JUICE_FAIL) / (V2.JUICE0 + V2.JUICE_Q - V2.JUICE_FAIL)));
      if (U.n >= V3.CHAIN_MAX || st.juice <= V2.JUICE_FAIL || Math.random() < V3.OFF_MIN + V3.OFF_VAR * (1 - jr)) fall();
    },

    /* 버티는 동안의 잔움직임: 패드 하나가 잠깐 떨어졌다 붙는다. 그립은 깎이기만 한다 (절대 늘지 않는다).
     * 스탠스(위/아래 지지)를 바꾸지 않는 패드만 고른다 */
    _v3Micro(st, dt, ev, stuck) {
      if (stuck.length < 3 || Math.random() >= dt * V3.MICRO_RATE * (1.5 - (st.q || 0.5))) return;
      const p = stuck[Math.floor(Math.random() * stuck.length)];
      const up = (q) => pointWorld(st, q.def).y > st.y;
      if (stuck.filter((q) => up(q) === up(p)).length < 2) return;
      p.hp *= 0.7 + Math.random() * 0.25;
      p.rj = V3.NOISE ? v3Rj(st.q) : p.rj;
      p.flick = 0.16;
      st.juice -= 0.01;
      st.wob = Math.min(1, st.wob + 0.35);
      const w = pointWorld(st, p.def);
      ev.push({ type: 'pop', x: w.x, y: w.y });
    },
  });

  ST.Sticky = Sticky;
})();

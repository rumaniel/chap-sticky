/* 찐득이 토스 - 점수(버티기 시간×링 배율 + 보너스), 플로터, 리더보드/해금(localStorage) */
window.ST = window.ST || {};

(function () {
  const KEY = 'stickytoss_v1';
  const HOLD_RATE = 15; // 초당 기본 점수

  // 업적용 통계. 판정은 achievements.js 가 하고 여기서는 저장만 한다
  // lbScore · lbHold 는 전역 순위표에 낼 기록이다 (연습 모드만 — 파티가 섞이는 bestHold 와 다르다)
  const STATS0 = () => ({ sticks: 0, curves: 0, perfects: 0, bestHold: 0, spotsBest: 0, mapsDone: [], party8: false, unlocked: [],
                          lbScore: 0, lbHold: 0 });

  let store = { board: [], earned: 0, muted: false, stats: STATS0() };
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) store = Object.assign(store, JSON.parse(raw));
  } catch (e) { /* localStorage 불가(file:// 일부 브라우저) 시 메모리로만 */ }
  // 업적이 생기기 전 세이브에는 stats 가 없고, 나중에 통계가 늘면 일부 필드만 있다 — 기본값 위에 얹는다
  store.stats = Object.assign(STATS0(), store.stats);

  function persist() {
    try { localStorage.setItem(KEY, JSON.stringify(store)); } catch (e) { /* 무시 */ }
  }

  // 과녁 월드 좌표 헬퍼
  function ringWorld(map) {
    const T = ST.Physics.TUNE;
    return {
      x: (map.rings.cx - 0.5) * T.WALL_W,
      y: T.WALL_BOTTOM + (1 - map.rings.cy) * T.WALL_H,
      unit: Math.min(T.WALL_W, T.WALL_H),
    };
  }

  function spotWorld(map, sp) {
    const T = ST.Physics.TUNE;
    return {
      x: (sp.x - 0.5) * T.WALL_W,
      y: T.WALL_BOTTOM + (1 - sp.y) * T.WALL_H,
      r: sp.r * Math.min(T.WALL_W, T.WALL_H),
    };
  }

  const floaters = [];

  ST.Score = {
    HOLD_RATE,
    ringWorld, spotWorld,

    ringMult(map, x, y) {
      const rw = ringWorld(map);
      const d = Math.hypot(x - rw.x, y - rw.y);
      const R = map.rings;
      for (let i = 0; i < R.radii.length; i++) {
        if (d < R.radii[i] * rw.unit) return R.mults[i];
      }
      return 0.5; // 링 밖 벽면
    },

    beginThrow() {
      return { throwBonus: 0, holdScore: 0, holdTime: 0, spotsHit: new Set(), bonuses: [] };
    },

    onStick(ts, res, impact, map) {
      if (Math.abs(impact.spin) > 6) {
        const b = Math.round(60 + Math.abs(impact.spin) * 6);
        ts.throwBonus += b;
        ts.curve = true;
        ts.bonuses.push({ text: ST.I18N.t('float.curve', b), color: '#8ad6ff' });
      }
      if (res.perfect) {
        ts.perfect = true;
        ts.throwBonus += 200;
        ts.bonuses.push({ text: ST.I18N.t('float.perfect', 200), color: '#ffe27a' });
      }
    },

    tickHold(ts, st, dt) {
      const mult = this.ringMult(st.map, st.x, st.y);
      ts.holdScore += HOLD_RATE * mult * dt;
      ts.holdTime = st.holdTime;
      // 보너스 스팟 진입
      st.map.spots.forEach((sp, i) => {
        if (ts.spotsHit.has(i)) return;
        const w = spotWorld(st.map, sp);
        if (Math.hypot(st.x - w.x, st.y - w.y) < w.r + ST.Sticky.TOY_R * 0.5) {
          ts.spotsHit.add(i);
          ts.throwBonus += sp.bonus;
          ts.bonuses.push({ text: ST.I18N.t('float.spot', sp.icon, sp.bonus), color: '#ffb3f2', live: true });
          ST.Audio.play('spot');
        }
      });
      return mult;
    },

    finalize(ts) {
      ts.total = Math.round(ts.holdScore + ts.throwBonus);
      return ts.total;
    },

    // ---------- 플로터 (화면 좌표 점수 텍스트) ----------
    float(x, y, text, opt) {
      opt = opt || {};
      floaters.push({
        x, y, text,
        color: opt.color || '#fff',
        size: opt.size || 22,
        life: 1, dur: opt.dur || 1.1,
        vy: opt.vy != null ? opt.vy : -55,
      });
    },
    updateFloaters(dt) {
      for (let i = floaters.length - 1; i >= 0; i--) {
        const f = floaters[i];
        f.life -= dt / f.dur;
        if (f.life <= 0) { floaters.splice(i, 1); continue; }
        f.y += f.vy * dt;
      }
    },
    drawFloaters(ctx) {
      for (const f of floaters) {
        // 잉크 테두리 글자 + 등장 순간 톡 튀는 팝 (0.5 → 1.15 → 1)
        const k = 1 - f.life;
        const pop = k < 0.1 ? 0.5 + (k / 0.1) * 0.65 : Math.max(1, 1.15 - (k - 0.1) * 1.5);
        ctx.globalAlpha = Math.min(1, f.life * 2.5);
        ctx.save();
        ctx.translate(f.x, f.y);
        ctx.scale(pop, pop);
        ST.Art.text(ctx, f.text, 0, 0, { size: f.size, fill: f.color });
        ctx.restore();
      }
      ctx.globalAlpha = 1;
    },
    clearFloaters() { floaters.length = 0; },

    // ---------- 리더보드 / 해금 ----------
    addBoard(entry) {
      entry.date = new Date().toISOString().slice(0, 10);
      store.board.push(entry);
      store.board.sort((a, b) => b.score - a.score);
      store.board = store.board.slice(0, 10);
      persist();
      return store.board.indexOf(entry) + 1; // 순위 (0 = 순위권 밖)
    },
    top() { return store.board; },
    addEarned(pts) { store.earned += Math.max(0, Math.round(pts)); persist(); },
    earned() { return store.earned; },
    unlocked(def) { return store.earned >= (def.unlock || 0); },
    stats() { return store.stats; },   // 살아 있는 객체 — 고친 뒤 saveStats()
    saveStats: persist,
  };
})();

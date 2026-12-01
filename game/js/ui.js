/* 찐득이 토스 - DOM UI (전 스트링 i18n) */
window.ST = window.ST || {};

(function () {
  const $ = (id) => document.getElementById(id);
  const t = (...a) => ST.I18N.t(...a);
  let partyN = 2;
  let throwsN = 5;
  let simMode = true;
  let nextMode = 'practice';
  let titleAnim = null;

  ST.sel = { shape: 'man', map: 'chalk' }; // 첫 맵 = 관대한 칠판 (튜토리얼 역할)

  function show(id) {
    $('overlay').classList.add('show');
    document.querySelectorAll('.screen').forEach((s) => s.classList.remove('show'));
    $(id).classList.add('show');
    if (id === 'scr-title') startTitleAnim(); else stopTitleAnim();
    syncBackdrop();
  }

  /* 캔버스 밖 색을 지금 보이는 화면에 맞춘다: 메뉴면 햇살의 중간 톤(index.html 의 기본값),
   * 게임이면 그 방의 천장·바닥 (Game.backdrop). */
  function syncBackdrop() {
    const menu = $('overlay').classList.contains('show');
    document.body.style.background = menu || !ST.Game ? '' : ST.Game.backdrop || '';
  }

  /* 타이틀 아트 — 로고 글자와 찐득이를 한 캔버스에 그린다 (논리 400×330, 2배 밀도).
   * 로고는 흰 테 → 잉크 테 + 아래로 밀린 잉크(두께) → 색 그라디언트 순으로 쌓는다.
   * CSS text-stroke 로는 이 겹을 못 만들고, 웹폰트 없이 "로고"로 보이게 하는 유일한 길이다. */
  let logoCache = null; // { lang, cv } — 굵은 글자 테를 열 겹 긋는 건 언어당 한 번이면 된다
  function logoLayer(density) {
    const d = density || 2; // 타이틀은 2배. 커버처럼 더 크게 쓰는 곳은 직접 밀도를 준다 (캐시 안 함)
    if (d === 2 && logoCache && logoCache.lang === ST.I18N.lang) return logoCache.cv;
    const cv = document.createElement('canvas');
    cv.width = 400 * d; cv.height = 230 * d;
    drawLogo(cv.getContext('2d'), d);
    if (d === 2) logoCache = { lang: ST.I18N.lang, cv };
    return cv;
  }

  function drawTitle(ctx, tt) {
    const A = ST.Art;
    ctx.setTransform(2, 0, 0, 2, 0, 0);
    ctx.clearRect(0, 0, 400, 330);
    ctx.drawImage(logoLayer(), 0, 0, 400, 230);
    // 반짝이 (제자리에서 숨쉬듯 커졌다 작아진다)
    [[52, 52, 11, 0], [352, 78, 9, 1.7], [334, 178, 7, 3.1], [60, 170, 7, 4.4]].forEach(([x, y, s, ph]) => {
      A.icon(ctx, 'star', x, y, s * (1 + 0.18 * Math.sin(tt * 3 + ph)));
    });
    // 찐득이
    const bob = Math.sin(tt * 2) * 5;
    ctx.fillStyle = 'rgba(24,84,140,0.3)';
    ctx.beginPath();
    ctx.ellipse(200, 322, 46 - bob * 0.8, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.save();
    ctx.translate(200, 268 + bob);
    ctx.rotate(Math.sin(tt * 1.3) * 0.12);
    ST.Shapes.get('man').draw(ctx, 44, { wob: 0.5, t: tt, mood: 'excited' });
    ctx.restore();
  }

  function drawLogo(ctx, d) {
    const A = ST.Art, C = A.C;
    ctx.setTransform(d, 0, 0, d, 0, 0);
    const lines = t('logo').split('<br>');
    const fills = [[C.yellowHi, C.yellow, '#ff9a3c'], ['#e6ffb0', C.green, '#3fae2e']];
    ctx.save();
    ctx.translate(200, 108);
    ctx.rotate(-0.055);
    ctx.lineJoin = 'round';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    const rows = lines.map((s, i) => {
      let size = i === 0 && lines.length > 1 ? 74 : 86;
      ctx.font = A.font(size);
      const w = ctx.measureText(s).width;
      if (w > 330) size = Math.floor((size * 330) / w);
      return { s, size, y: lines.length > 1 ? (i === 0 ? -22 : 62) : 30 };
    });
    const pass = (fn) => rows.forEach((r, i) => { ctx.font = A.font(r.size); fn(r, i); });
    pass((r) => {                                              // 흰 테
      ctx.strokeStyle = '#fff'; ctx.lineWidth = r.size * 0.36;
      ctx.strokeText(r.s, 0, r.y); ctx.strokeText(r.s, 0, r.y + 7);
    });
    pass((r) => {                                              // 잉크 테 + 두께
      ctx.strokeStyle = C.ink; ctx.lineWidth = r.size * 0.22;
      ctx.strokeText(r.s, 0, r.y + 7); ctx.strokeText(r.s, 0, r.y);
    });
    pass((r, i) => {                                           // 색
      const f = fills[lines.length > 1 ? i % 2 : 1];
      const g = ctx.createLinearGradient(0, r.y - r.size * 0.8, 0, r.y + r.size * 0.08);
      g.addColorStop(0, f[0]); g.addColorStop(0.5, f[1]); g.addColorStop(1, f[2]);
      ctx.fillStyle = g;
      ctx.fillText(r.s, 0, r.y);
    });
    ctx.restore();
    A.text(ctx, t('logoSub'), 200, 212, { size: 15, fill: '#fff' });
  }

  function startTitleAnim() {
    const ctx = $('titleArt').getContext('2d');
    const t0 = performance.now();
    cancelAnimationFrame(titleAnim);
    (function loop() {
      drawTitle(ctx, (performance.now() - t0) / 1000);
      titleAnim = requestAnimationFrame(loop);
    })();
  }
  function stopTitleAnim() { cancelAnimationFrame(titleAnim); }

  function updateSimToggle() {
    $('btnSimToggle').textContent = t('party.sim', t(simMode ? 'common.on' : 'common.off'));
  }
  function updateLangBtn() {
    $('langToggle').textContent = ST.I18N.lang === 'ko' ? 'EN' : '한';
  }

  function buildCards() {
    const earned = ST.Score.earned();
    const mk = (wrap, defs, kind) => {
      wrap.innerHTML = '';
      defs.forEach((d) => {
        const kindKey = kind === 'shape' ? 'shape.' : 'map.';
        const locked = !ST.Score.unlocked(d);
        const el = document.createElement('div');
        el.className = 'card' + (locked ? ' lock' : '') + (ST.sel[kind] === d.id ? ' sel' : '');
        const cv = document.createElement('canvas');
        cv.width = 144; cv.height = 144; // CSS 72px 의 2배
        cv.className = kind === 'shape' ? 'pv-shape' : 'pv-map';
        el.appendChild(cv);
        const nm = document.createElement('div');
        nm.className = 'nm';
        if (locked) {
          const ic = document.createElement('span');
          ic.className = 'ic';
          ic.innerHTML = ST.Art.svg('lock');
          nm.appendChild(ic);
        }
        nm.appendChild(document.createTextNode(t(kindKey + d.id + '.name')));
        el.appendChild(nm);
        const ds = document.createElement('div');
        ds.className = 'desc';
        ds.textContent = locked ? t('sel.lock', d.unlock.toLocaleString()) : t(kindKey + d.id + '.desc');
        el.appendChild(ds);
        if (kind === 'shape') ST.Shapes.preview(cv, d.id);
        else ST.Materials.preview(cv, d.id);
        el.addEventListener('click', () => {
          ST.Audio.unlock();
          if (locked) { ST.Audio.play('tick'); return; }
          ST.Audio.play('ui');
          ST.sel[kind] = d.id;
          buildCards();
        });
        wrap.appendChild(el);
      });
      if (kind === 'map') {
        const hint = document.createElement('div');
        hint.className = 'hint';
        hint.style.width = '100%';
        hint.textContent = t('sel.earned', earned.toLocaleString());
        wrap.appendChild(hint);
      }
    };
    mk($('shapeCards'), ST.Shapes.list, 'shape');
    mk($('mapCards'), ST.Materials.list, 'map');
  }

  // 화면별 상위 화면. scr-select 는 진입 경로에 따라 갈리므로 back()에서 따로 처리한다.
  const BACK_PARENT = {
    'scr-mode': 'scr-title',
    'scr-party': 'scr-mode',
    'scr-board': 'scr-title',
    'scr-ach': 'scr-title',
    'scr-result': 'scr-title',
  };
  const BACK_WINDOW_MS = 2000;
  let backArmedAt = 0;

  // 되돌릴 수 없는 뒤로가기(라운드 포기·앱 종료)는 2초 안에 두 번 눌러야 한다.
  function armBack() {
    const now = performance.now();
    if (now - backArmedAt < BACK_WINDOW_MS) { backArmedAt = 0; return true; }
    backArmedAt = now;
    return false;
  }

  let toastTimer = null;
  function toast(msg) {
    const el = $('toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 1800);
  }

  // ---------- 업적 ----------
  /* 누적 점수 업적의 설명에 들어갈 임계값 — 해금 수치와 같은 곳에서 읽는다 */
  const ACH_NEED = {
    GLASS: () => ST.Materials.get('glass').unlock, OCTO: () => ST.Shapes.get('octo').unlock,
    FRIDGE: () => ST.Materials.get('fridge').unlock, STAR: () => ST.Shapes.get('star').unlock,
  };
  const achName = (id) => t('ach.' + id + '.name');
  const achDesc = (id) => t('ach.' + id + '.desc', ACH_NEED[id] ? ACH_NEED[id]().toLocaleString() : '');

  /* 업적 아이콘 (ST.Art.achIcon). 한 번 그린 것은 다시 쓴다. on=false 면 회색 (CSS) */
  const achIcCache = {};
  function achIc(id, on) {
    if (!achIcCache[id]) {
      const cv = document.createElement('canvas');
      cv.width = cv.height = 96;
      ST.Art.achIcon(cv.getContext('2d'), id, 96);
      achIcCache[id] = cv.toDataURL('image/png');
    }
    const el = document.createElement('span');
    el.className = 'ic achIc' + (on === false ? ' off' : '');
    const img = document.createElement('img');
    img.src = achIcCache[id];
    img.alt = '';
    el.appendChild(img);
    return el;
  }

  function showAch() {
    show('scr-ach');
    const list = ST.Achievements.list();
    $('achCount').textContent = t('ach.count', list.filter((a) => a.unlocked).length, list.length);
    const wrap = $('achWrap');
    wrap.innerHTML = '';
    list.forEach((a) => {
      const secret = a.hidden && !a.unlocked;       // 히든은 달성 전까지 이름·조건을 가린다
      const el = document.createElement('div');
      el.className = 'ach' + (a.unlocked ? ' on' : '');
      let ic;
      if (secret) {                                  // 히든은 그림도 가린다
        ic = document.createElement('span');
        ic.className = 'ic';
        ic.innerHTML = ST.Art.svg('lock');
      } else {
        ic = achIc(a.id, a.unlocked);
      }
      const tx = document.createElement('div');
      tx.className = 'tx';
      const nm = document.createElement('div');
      nm.className = 'nm';
      nm.textContent = secret ? t('ach.hidden.name') : achName(a.id);
      const ds = document.createElement('div');
      ds.className = 'ds';
      ds.textContent = secret ? t('ach.hidden.desc') : achDesc(a.id) + (a.steps && !a.unlocked ? '  ' + a.value + '/' + a.steps : '');
      tx.appendChild(nm); tx.appendChild(ds);
      if (a.steps && !a.unlocked) {
        const pg = document.createElement('div');
        pg.className = 'pg';
        const bar = document.createElement('i');
        bar.style.width = Math.round((a.value / a.steps) * 100) + '%';
        pg.appendChild(bar); tx.appendChild(pg);
      }
      el.appendChild(ic); el.appendChild(tx);
      wrap.appendChild(el);
    });
  }

  /* 달성 토스트. 한 던지기에 둘 이상이면 차례로 보여준다 */
  const achQueue = [];
  let achBusy = false;
  function achNext() {
    const id = achQueue.shift();
    if (!id) { achBusy = false; return; }
    achBusy = true;
    const el = $('achToast');
    el.replaceChild(achIc(id), el.querySelector('.ic'));
    el.querySelector('.k').textContent = t('ach.toast');
    el.querySelector('.n').textContent = achName(id);
    el.classList.add('show');
    ST.Audio.play('spot');
    setTimeout(() => { el.classList.remove('show'); setTimeout(achNext, 320); }, 2000);
  }
  function achToast(ids) {
    ids.forEach((id) => achQueue.push(id));
    if (!achBusy) achNext();
  }

  /* 결과 화면: 이번 라운드에 달성한 업적을 다시 모아 보여준다 */
  function fillRoundAch(ids) {
    const box = $('resAch');
    box.innerHTML = '';
    box.classList.toggle('show', ids.length > 0);
    if (!ids.length) return;
    const lb = document.createElement('div');
    lb.className = 'hint';
    lb.textContent = t('ach.round');
    const chips = document.createElement('div');
    chips.className = 'achChips';
    ids.forEach((id) => {
      const c = document.createElement('span');
      c.className = 'achChip';
      c.appendChild(achIc(id));
      c.appendChild(document.createTextNode(achName(id)));
      chips.appendChild(c);
    });
    box.appendChild(lb); box.appendChild(chips);
  }

  const UI = {
    show,
    toast,
    achToast,
    showGame() {
      stopTitleAnim();
      $('overlay').classList.remove('show');
      syncBackdrop();
    },
    syncBackdrop,

    showResult(session) {
      show('scr-result');
      // 마지막 던지기의 토스트가 결과 제목을 덮지 않게 거둔다 — 같은 내용을 아래 요약이 보여준다
      achQueue.length = 0;
      $('achToast').classList.remove('show');
      fillRoundAch(session.achieved || []);
      const p0 = session.players[0];
      if (session.mode === 'practice') {
        $('resTitle').textContent = t('res.practice');
        $('resScore').textContent = t('res.points', p0.total.toLocaleString());
        $('resSub').innerHTML = t('res.bestHold', p0.bestHold.toFixed(1), session.throwsPer);
        let html = '<table class="rtable"><tr><th>' + t('th.throw') + '</th><th>' + t('th.score') + '</th><th>' + t('th.hold') + '</th></tr>';
        p0.throws.forEach((tr, i) => {
          html += '<tr><td>' + (i + 1) + '</td><td>' + tr.total.toLocaleString() +
            '</td><td>' + (tr.holdTime || 0).toFixed(1) + 's</td></tr>';
        });
        html += '</table>';
        $('resTableWrap').innerHTML = html;
        const canRank = p0.total > 0;
        $('nameEntry').style.display = canRank ? 'flex' : 'none';
        $('nameInput').value = '';
        $('btnSaveScore').disabled = false;
        this._pending = { score: p0.total, holdTime: p0.bestHold, shape: session.shapeId, map: session.mapId };
      } else {
        const ranked = session.players.slice().sort((a, b) => b.total - a.total);
        $('resTitle').textContent = t('res.party');
        $('resScore').innerHTML = '<span class="ic">' + ST.Art.svg('crown') + '</span>';
        $('resScore').appendChild(document.createTextNode(ranked[0].name));
        $('resSub').textContent = t('res.winnerSub', ranked[0].total.toLocaleString());
        let html = '<table class="rtable"><tr><th>' + t('th.rank') + '</th><th>' + t('th.name') + '</th><th>' + t('th.score') + '</th><th>' + t('th.bestHold') + '</th></tr>';
        ranked.forEach((p, i) => {
          html += '<tr' + (i === 0 ? ' class="me"' : '') + '><td>' + (i + 1) + '</td><td>' +
            '<span style="color:' + p.color + '">●</span> ' + p.name + '</td><td>' +
            p.total.toLocaleString() + '</td><td>' + p.bestHold.toFixed(1) + 's</td></tr>';
        });
        html += '</table>';
        $('resTableWrap').innerHTML = html;
        $('nameEntry').style.display = 'none';
      }
    },

    showBoard() {
      show('scr-board');
      const list = ST.Score.top();
      if (!list.length) {
        $('boardWrap').innerHTML = '<div class="hint">' + t('board.empty') + '</div>';
        return;
      }
      let html = '<table class="rtable"><tr><th>#</th><th>' + t('th.name') + '</th><th>' + t('th.score') + '</th><th>' + t('th.hold') + '</th><th>' + t('th.combo') + '</th></tr>';
      list.forEach((e, i) => {
        html += '<tr><td>' + (i + 1) + '</td><td>' + e.name + '</td><td>' +
          e.score.toLocaleString() + '</td><td>' + (e.holdTime || 0).toFixed(1) + 's</td><td>' +
          t('shape.' + e.shape + '.name') + '·' + t('map.' + e.map + '.name') + '</td></tr>';
      });
      html += '</table>';
      $('boardWrap').innerHTML = html;
    },

    /* Android 뒤로가기 진입점. 처리했으면 true, 최상위(타이틀)면 false 를 돌려주고
     * 앱 종료 여부는 플랫폼 셸이 결정하게 둔다. 웹에서는 호출되지 않는다. */
    back() {
      // 오버레이가 닫혀 있으면 플레이 중이다. 실수로 라운드를 날리지 않게 두 번 눌러야 한다.
      if (!$('overlay').classList.contains('show')) {
        if (!armBack()) { toast(t('back.toMenu')); return true; }
        ST.Modes.toTitle();
        return true;
      }
      const cur = document.querySelector('.screen.show');
      const id = cur ? cur.id : 'scr-title';
      if (id === 'scr-select') { show(nextMode === 'party' ? 'scr-party' : 'scr-mode'); return true; }
      const parent = BACK_PARENT[id];
      if (parent) { show(parent); return true; }
      if (!armBack()) { toast(t('back.exit')); return true; }
      return false;
    },

    // 언어 전환 시 열려 있는 동적 화면 갱신
    onLangChange() {
      updateSimToggle();
      updateLangBtn();
      if ($('scr-select').classList.contains('show')) buildCards();
      if ($('scr-board').classList.contains('show')) this.showBoard();
      if ($('scr-ach').classList.contains('show')) showAch();
    },

    init() {
      ST.I18N.applyDOM();
      updateSimToggle();
      updateLangBtn();
      document.querySelectorAll('[data-ic]').forEach((el) => { el.innerHTML = ST.Art.svg(el.dataset.ic); });
      $('sndToggle').innerHTML = ST.Art.svg('soundOn');

      const wire = (id, fn) => $(id).addEventListener('click', () => { ST.Audio.unlock(); ST.Audio.play('ui'); fn(); });

      const setThrows = (n) => {
        throwsN = Math.max(1, Math.min(10, n));
        $('tCount').textContent = throwsN;
      };
      wire('btnStart', () => show('scr-mode'));
      wire('btnBoard', () => this.showBoard());
      wire('btnBoardBack', () => show('scr-title'));
      wire('btnAch', showAch);
      wire('btnAchBack', () => show('scr-title'));
      wire('btnModeBack', () => show('scr-title'));
      wire('btnPractice', () => { nextMode = 'practice'; setThrows(5); buildCards(); show('scr-select'); });
      wire('btnParty', () => { show('scr-party'); });
      wire('btnPartyBack', () => show('scr-mode'));
      wire('btnPartyGo', () => { nextMode = 'party'; setThrows(3); buildCards(); show('scr-select'); });
      wire('btnSelBack', () => show(nextMode === 'party' ? 'scr-party' : 'scr-mode'));
      wire('btnPlay', () => {
        if (nextMode === 'party') ST.Modes.startParty(partyN, ST.sel.shape, ST.sel.map, throwsN, simMode);
        else ST.Modes.startPractice(ST.sel.shape, ST.sel.map, throwsN);
      });
      wire('btnRetry', () => ST.Modes.retry());
      wire('btnResMenu', () => show('scr-title'));
      wire('pMinus', () => { partyN = Math.max(2, partyN - 1); $('pCount').textContent = partyN; });
      wire('pPlus', () => { partyN = Math.min(8, partyN + 1); $('pCount').textContent = partyN; });
      wire('tMinus', () => setThrows(throwsN - 1));
      wire('tPlus', () => setThrows(throwsN + 1));
      wire('btnSimToggle', () => { simMode = !simMode; updateSimToggle(); });
      wire('langToggle', () => ST.I18N.toggle());

      $('btnSaveScore').addEventListener('click', () => {
        ST.Audio.play('ui');
        const name = ($('nameInput').value || t('player.me')).trim().slice(0, 8);
        if (this._pending) {
          const rank = ST.Score.addBoard(Object.assign({ name }, this._pending));
          this._pending = null;
          $('btnSaveScore').disabled = true;
          $('nameEntry').style.display = 'none';
          $('resSub').innerHTML = rank > 0 ? t('res.savedRank', rank) : t('res.savedOk');
        }
      });

      $('sndToggle').addEventListener('click', () => {
        const m = ST.Audio.toggleMute();
        $('sndToggle').innerHTML = ST.Art.svg(m ? 'soundOff' : 'soundOn');
      });

      window.addEventListener('pointerdown', () => ST.Audio.unlock(), { once: true });

      show('scr-title');
    },
  };

  UI.logoLayer = logoLayer; // 피처 그래픽이 같은 로고를 쓴다 (tools/capture/brand.js)
  ST.UI = UI;
})();

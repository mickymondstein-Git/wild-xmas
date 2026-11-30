/* =====================================================================
   Top Secret – TV
   Frage im Lichterrahmen, darunter die verdeckte Tafel mit den Plätzen.
   Aufgedeckte Antworten drehen sich in der Farbe des Teams um, das sie
   gefunden hat. Dazu: Duell-Anzeige, ❌-Zähler, Topf und Klau-Moment.
   ===================================================================== */

export default function mount(el, ctx) {
  const { esc, patch, addBulbs } = ctx.ui;
  const { play } = ctx.sound;

  el.innerHTML = `
    <div class="td-tv">
      <div class="td-top"></div>
      <div class="marquee td-qframe"><div class="marquee-inner td-qinner"><div class="td-question"></div></div></div>
      <div class="td-board"></div>
      <div class="td-status"></div>
      <div class="td-x" aria-hidden="true"></div>
    </div>`;
  addBulbs(el.querySelector('.td-qframe'), { spacing: 34, size: 12 });
  const $ = (s) => el.querySelector(s);
  const xEl = $('.td-x');
  let prev = null;
  let xTimer = 0;

  const name = (uid) => ctx.player(uid)?.name || '?';
  const teamName = (id) => ctx.team(id)?.name || '';
  const bankOf = (shown) => Object.values(shown || {}).filter((s) => s && s.by).length;

  function showX(n) {
    clearTimeout(xTimer);
    xEl.innerHTML = '<span>✖</span>'.repeat(Math.max(1, n));
    xEl.classList.remove('is-on');
    void xEl.offsetWidth;            // Animation neu starten
    xEl.classList.add('is-on');
    xTimer = setTimeout(() => xEl.classList.remove('is-on'), 1500);
  }

  const unsub = ctx.subscribe((s) => {
    const g = s.game;
    if (!g) return;
    const mod = ctx.moderator;
    const d = g.duel || {};
    const shown = g.shown || {};
    const [A, B] = g.teams || [];

    // ---- Sounds, ❌ und Moderator nur bei echten Wechseln ----
    if (prev) {
      if (g.step === 'duel' && (prev.qNo !== g.qNo || prev.duelKey !== `${d.a}|${d.b}|${g.k}`)) {
        mod?.release(); mod?.react('ansage', 2400);
      }
      if (g.buzz && !d.first && prev.buzzAt !== g.buzz.at) { play('buzz'); }
      if (g.hit && prev.hitAt !== g.hit.at) {
        if (g.hit.team) { play('correct'); mod?.react('richtig', 2200); } else play('reveal');
      }
      if (g.miss && prev.missAt !== g.miss.at) {
        play('wrong'); mod?.react('falsch', 2200);
        showX(g.miss.strikes || 1);
      }
      if (g.step === 'steal' && prev.step !== 'steal') setTimeout(() => ctx.moderator?.hold('spannung'), 1600);
      if (g.step === 'end' && prev.step !== 'end') {
        mod?.release();
        setTimeout(() => { play('reveal'); ctx.moderator?.react('jubel', 3500); }, 900);
      }
    }
    prev = { qNo: g.qNo, step: g.step, duelKey: `${d.a}|${d.b}|${g.k}`, buzzAt: g.buzz?.at, hitAt: g.hit?.at, missAt: g.miss?.at };

    // ---- Kopf: die beiden Teams und der Topf ----
    const side = (t) => {
      if (!t) return '<span></span>';
      const active = (g.step === 'play' && g.control === t) || (g.step === 'steal' && g.control !== t)
        || (g.step === 'end' && g.winner === t);
      return `<span class="td-team ${active ? 'is-active' : ''}" style="--team:${ctx.teamColor(t)}">
        <span class="td-dot"></span>${esc(teamName(t))}</span>`;
    };
    patch($('.td-top'), g.step === 'idle' ? '' : `
      ${side(A)}
      <span class="td-bank"><span class="label">Topf</span><b>${bankOf(shown)}</b></span>
      ${side(B)}`);

    // ---- Frage ----
    const q = g.step === 'idle' ? 'Gleich geht’s los …' : (g.question || '');
    const qEl = $('.td-question');
    qEl.classList.toggle('is-waiting', g.step === 'idle');
    qEl.classList.toggle('is-long', q.length > 70);
    patch(qEl, esc(q));

    // ---- Tafel ----
    const ranks = g.step === 'idle' ? [] : (g.ranks || []);
    const rows = (ranks.length <= 4 ? ranks.length : Math.ceil(ranks.length / 2)) || 1;   // bis 4: eine Spalte
    const board = $('.td-board');
    board.style.setProperty('--rows', rows);
    board.classList.toggle('is-single', ranks.length <= 4);
    patch(board, g.step === 'idle' ? '<div class="td-idle">🔐</div>' : ranks.map((r, i) => {
      const sh = shown[i];
      return `<div class="td-slot ${sh ? (sh.by ? 'is-found' : 'is-revealed') : ''}" ${sh?.by ? `style="--team:${ctx.teamColor(sh.by)}"` : ''}>
        <span class="td-rank">${r}</span>
        <span class="td-answer">${sh ? esc(sh.text) : ''}</span>
        ${sh?.by ? '<span class="td-dot"></span>' : ''}
      </div>`;
    }).join(''));

    // ---- Status ----
    let status = '';
    const face = (uid) => ctx.face(uid, null, 'td-face');
    if (g.step === 'duel') {
      if (!g.buzz) {
        status = `<div class="td-duel">
          <span class="td-duellist" style="--team:${ctx.teamColor(A)}">${face(d.a)}<b>${esc(name(d.a))}</b></span>
          <span class="td-vs">VS</span>
          <span class="td-duellist" style="--team:${ctx.teamColor(B)}">${face(d.b)}<b>${esc(name(d.b))}</b></span></div>`;
      } else {
        const fi = d.first?.i;
        status = `<div class="td-who" style="--team:${ctx.teamColor(g.buzz.teamId)}">${face(g.buzz.uid)}
          <div><b>${esc(g.buzz.name)}</b><span class="label">${d.first
            ? (fi >= 0 ? `Geht’s höher als Platz ${g.ranks?.[fi]}?` : 'Jetzt du!')
            : 'antwortet …'}</span></div></div>`;
      }
    } else if (g.step === 'play') {
      const uid = g.order?.length ? g.order[(g.turn || 0) % g.order.length] : null;
      status = `<div class="td-who" style="--team:${ctx.teamColor(g.control)}">${uid ? face(uid) : ''}
          <div><b>${esc(name(uid))}</b><span class="label">${esc(teamName(g.control))} spielt</span></div>
          <span class="td-strikes">${[0, 1, 2].map((n) => `<span class="${n < (g.strikes || 0) ? 'is-on' : ''}">✖</span>`).join('')}</span></div>`;
    } else if (g.step === 'steal') {
      const thief = g.control === A ? B : A;
      status = `<div class="td-who td-steal" style="--team:${ctx.teamColor(thief)}">🦊
          <div><b>${esc(teamName(thief))}</b><span class="label">darf klauen – eine Antwort für ${bankOf(shown) + 1} Punkte!</span></div></div>`;
    } else if (g.step === 'end') {
      status = `<div class="td-who td-win" style="--team:${ctx.teamColor(g.winner)}">🏆
          <div><b>${esc(teamName(g.winner))}</b><span class="label">gewinnt die Runde</span></div>
          <span class="td-plus">+${g.bank || 0}</span></div>`;
    }
    patch($('.td-status'), status);
  });

  return () => { unsub(); clearTimeout(xTimer); ctx.moderator?.release(); };
}

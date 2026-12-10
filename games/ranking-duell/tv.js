/* =====================================================================
   Hitparade – TV
   Frage im Lichterrahmen, darunter die verdeckte Tafel mit den Plätzen.
   Aufgedeckte Antworten drehen sich in der Farbe des Teams um, das sie
   gefunden hat. Dazu: welches Team am Zug ist, ❌-Zähler, Topf und Klau-Moment.
   ===================================================================== */

import { freshIn } from '../../js/core/fx.js';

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
    const shown = g.shown || {};
    const [A, B] = g.teams || [];

    // ---- Sounds, ❌ und Moderator nur bei echten Wechseln ----
    if (prev) {
      if (g.step === 'play' && prev.qNo !== g.qNo) { mod?.release(); mod?.react('ansage', 2400); }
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
    prev = { qNo: g.qNo, step: g.step, hitAt: g.hit?.at, missAt: g.miss?.at };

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
    freshIn(qEl, g.step === 'idle' ? '' : q);

    // ---- Tafel ----
    const ranks = g.step === 'idle' ? [] : (g.ranks || []);
    const rows = (ranks.length <= 4 ? ranks.length : Math.ceil(ranks.length / 2)) || 1;   // bis 4: eine Spalte
    const board = $('.td-board');
    board.style.setProperty('--rows', rows);
    board.classList.toggle('is-single', ranks.length <= 4);
    patch(board, g.step === 'idle' ? '<div class="td-idle">📊</div>' : ranks.map((r, i) => {
      const sh = shown[i];
      return `<div class="td-slot ${sh ? (sh.by ? 'is-found' : 'is-revealed') : ''}" ${sh?.by ? `style="--team:${ctx.teamColor(sh.by)}"` : ''}>
        <span class="td-rank">${r}</span>
        <span class="td-answer">${sh ? esc(sh.text) : ''}</span>
        ${sh?.by ? '<span class="td-dot"></span>' : ''}
      </div>`;
    }).join(''));

    // ---- Status ----
    let status = '';
    if (g.step === 'play') {
      status = `<div class="td-who td-turn" style="--team:${ctx.teamColor(g.control)}">💬
          <div><b>${esc(teamName(g.control))}</b><span class="label">ist am Zug – beratet euch!</span></div>
          <span class="td-strikes">${[0, 1, 2].map((n) => `<span class="${n < (g.strikes || 0) ? 'is-on' : ''}">✖</span>`).join('')}</span></div>`;
    } else if (g.step === 'steal') {
      const thief = g.control === A ? B : A;
      status = `<div class="td-who td-steal" style="--team:${ctx.teamColor(thief)}">🦊
          <div><b>${esc(teamName(thief))}</b><span class="label">Klau-Chance – eine Antwort für ${bankOf(shown) + 1} Punkte!</span></div></div>`;
    } else if (g.step === 'end') {
      status = `<div class="td-who td-win" style="--team:${ctx.teamColor(g.winner)}">🏆
          <div><b>${esc(teamName(g.winner))}</b><span class="label">Rundensieg!</span></div>
          <span class="td-plus">+${g.bank || 0}</span></div>
        ${g.source ? `<div class="td-source">Quelle: ${esc(g.source)}</div>` : ''}`;
    }
    patch($('.td-status'), status);
  });

  return () => { unsub(); clearTimeout(xTimer); ctx.moderator?.release(); };
}

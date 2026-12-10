/* =====================================================================
   Gleich gedacht – TV
   Frage groß, während des Tippens pro Team „3 / 4 haben geantwortet“.
   Nach dem Schließen je Team verdeckte Karten („?“); die Moderation deckt
   eine nach der anderen auf. Treffer-Gruppen leuchten in der Teamfarbe,
   dazu die Punkte. Korrekturen der Moderation erscheinen live.
   ===================================================================== */

import { freshIn } from '../../js/core/fx.js';
import { isShown } from './index.js';

export default function mount(el, ctx) {
  const { esc, patch, addBulbs } = ctx.ui;
  const { play } = ctx.sound;
  el.innerHTML = `
    <div class="gg-tv">
      <div class="gg-top label"></div>
      <div class="marquee gg-qframe"><div class="marquee-inner gg-qinner"><div class="gg-question"></div></div></div>
      <div class="gg-stage"></div>
    </div>`;
  addBulbs(el.querySelector('.gg-qframe'), { spacing: 34, size: 13 });
  const $ = (s) => el.querySelector(s);
  let prev = null;

  const unsub = ctx.subscribe((s) => {
    const g = s.game;
    if (!g) return;
    const mod = ctx.moderator;
    const tb = g.tiebreakTeams;
    const teams = ctx.teams().filter((t) => (!tb || tb[t.id]) && ctx.players(t.id).length);
    const answerOf = (uid) => {
      const a = g.inputs?.[uid];
      return a && a.q === g.qNo ? String(a.text || '').trim() : '';
    };

    if (prev) {
      if (g.step === 'answer' && prev.qNo !== g.qNo) { mod?.release(); mod?.react('ansage', 2400); setTimeout(() => ctx.moderator?.hold('spannung'), 2500); }
      if (g.step === 'reveal' && prev.step !== 'reveal') { mod?.release(); play('reveal'); mod?.hold('spannung'); }
      // neu aufgedeckte Gruppe: Treffer → Jubel, Einzelgänger → Plopp
      if (g.step === 'reveal' && prev.step === 'reveal') {
        const fresh = Object.keys(g.shown || {}).filter((u) => !prev.shown[u]);
        if (fresh.length) {
          const grp = Object.values(g.groups || {}).flat().find((x) => x.includes(fresh[0]));
          if (grp && grp.length >= 2) { play('correct'); mod?.release(); mod?.react('richtig', 2600); }
          else play('pop');
        }
      }
    } else if (g.step === 'answer') mod?.hold('spannung');
    prev = { step: g.step, qNo: g.qNo, shown: { ...(g.shown || {}) } };

    patch($('.gg-top'), g.step === 'idle' ? '' : `🧠 Frage ${g.qNo}${g.step === 'answer' ? ' · alle tippen geheim' : ' · Wer hat gleich gedacht?'}`);
    const hiddenCard = '<div class="gg-grp is-hidden"><div class="gg-grp-text">?</div></div>';
    const q = g.step === 'idle' ? 'Gleich gedacht – wer denkt wie sein Team?' : (g.question || '');
    const qEl = $('.gg-question');
    qEl.classList.toggle('is-waiting', g.step === 'idle');
    qEl.classList.toggle('is-long', q.length > 70);
    patch(qEl, esc(q));
    freshIn(qEl, g.step === 'idle' ? '' : q);

    let stage = '';
    if (g.step === 'idle') {
      stage = '<div class="gg-idle">🧠</div><div class="gg-idle-text">Jede Übereinstimmung im eigenen Team = 1 Punkt</div>';
    } else if (g.step === 'answer') {
      stage = `<div class="gg-progress">${teams.map((t) => {
        const ps = ctx.players(t.id);
        const n = ps.filter((p) => answerOf(p.uid)).length;
        return `<div class="gg-prog-team ${n === ps.length ? 'is-done' : ''}" style="--team:${ctx.teamColor(t.id)}">
          <div class="gg-prog-name"><span class="gg-dot"></span>${esc(t.name)}</div>
          <div class="gg-prog-faces">${ps.map((p) => `<span class="gg-prog-face ${answerOf(p.uid) ? 'is-in' : ''}">${ctx.face(p.uid, null, 'gg-face')}</span>`).join('')}</div>
          <div class="gg-prog-count">${n} / ${ps.length}</div>
        </div>`;
      }).join('')}</div>`;
    } else {
      stage = `<div class="gg-reveal" data-n="${teams.length}">${teams.map((t) => {
        const groups = g.groups?.[t.id] || [];
        return `<div class="gg-col" style="--team:${ctx.teamColor(t.id)}">
          <div class="gg-col-head"><span class="gg-dot"></span>${esc(t.name)} <b class="gg-col-pts">+${Number(g.pts?.[t.id]) || 0}</b></div>
          <div class="gg-col-groups">${groups.map((grp) => (!isShown(grp, g.shown) ? hiddenCard : `
            <div class="gg-grp ${grp.length >= 2 ? 'is-match' : ''}">
              <div class="gg-grp-text">${esc(answerOf(grp[0]))}${grp.length >= 2 ? ` <span class="gg-grp-n">×${grp.length}</span>` : ''}</div>
              ${grp.length >= 2 ? `<div class="gg-grp-alt">${grp.map((u) => esc(answerOf(u))).filter((x, i, a) => a.indexOf(x) === i).slice(1).map((x) => `= ${x}`).join(' ')}</div>` : ''}
              <div class="gg-grp-faces">${grp.map((u) => `<span title="${esc(ctx.player(u)?.name || '')}">${ctx.face(u, null, 'gg-face')}</span>`).join('')}</div>
            </div>`)).join('') || '<div class="gg-grp">–</div>'}
          </div>
        </div>`;
      }).join('')}</div>`;
    }
    patch($('.gg-stage'), stage);
  });

  return () => { unsub(); ctx.moderator?.release(); };
}

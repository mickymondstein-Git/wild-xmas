/* =====================================================================
   Poker Face – TV
   Frage, wer gerade erzählt, danach „Wer hat gelogen?“ mit allen
   Erzählenden und welche Teams getippt haben – dann die Auflösung.
   ===================================================================== */

import { freshIn } from '../../js/core/fx.js';
import { ROLLE } from './index.js';

export default function mount(el, ctx) {
  const { esc, patch, addBulbs } = ctx.ui;
  const { play } = ctx.sound;

  el.innerHTML = `
    <div class="pf-tv">
      <div class="pf-top"><span class="label pf-teamline"></span><span class="label pf-progress"></span></div>
      <div class="marquee pf-qframe"><div class="marquee-inner pf-qinner"><div class="pf-question"></div></div></div>
      <div class="pf-stage"></div>
    </div>`;
  addBulbs(el.querySelector('.pf-qframe'), { spacing: 34, size: 13 });
  const $ = (s) => el.querySelector(s);
  let prev = null;
  let suspenseAt = null;     // frische Auflösung → Trommelwirbel, dann erst der Name

  const unsub = ctx.subscribe((s) => {
    const g = s.game;
    if (!g) return;
    const mod = ctx.moderator;
    const uid = g.tellers?.[g.tellerIdx];
    const sig = `${g.round}|${g.tellerIdx}`;

    // ---- Sounds & Moderator nur bei echten Wechseln ----
    if (prev) {
      if (g.step === 'story' && prev.sig !== sig) { mod?.release(); mod?.react('ansage', 2600); setTimeout(() => ctx.moderator?.hold('spannung'), 2700); }
      if (g.step === 'guess' && prev.step !== 'guess') { mod?.release(); mod?.hold('spannung'); }
      if (g.step === 'revealed' && g.reveal && prev.revealAt !== g.reveal.at) {
        mod?.release();
        suspenseAt = g.reveal.at;
        play('drumroll');
        const anyRight = Object.values(g.reveal.right || {}).some(Boolean);
        setTimeout(() => play('impact'), 1500);
        setTimeout(() => {
          play(anyRight ? 'correct' : 'wrong');
          mod?.react(anyRight ? 'richtig' : 'falsch', 3500);
        }, 2300);
      }
    } else if (g.step === 'story' || g.step === 'guess') mod?.hold('spannung');
    prev = { sig, step: g.step, revealAt: g.reveal?.at };

    // ---- Kopf ----
    const team = ctx.team(g.tellTeam);
    patch($('.pf-teamline'), team && g.step !== 'idle'
      ? `<span class="pf-dot" style="--team:${ctx.teamColor(g.tellTeam)}"></span>Erzählrunde: ${esc(team.name)}` : '');
    patch($('.pf-progress'), g.step === 'story' && g.tellers?.length
      ? `Geschichte ${Math.min(g.tellerIdx + 1, g.tellers.length)} / ${g.tellers.length}` : g.step === 'guess' ? 'Wer lügt?' : '');

    // ---- Frage ----
    const q = g.step === 'idle' ? 'Gleich geht’s los …' : (g.question || '');
    const qEl = $('.pf-question');
    qEl.classList.toggle('is-waiting', g.step === 'idle');
    qEl.classList.toggle('is-long', q.length > 90);
    patch(qEl, esc(q));
    freshIn(qEl, g.step === 'idle' ? '' : q);

    // ---- Bühne ----
    let stage = '';
    if (g.step === 'story' && uid) {
      const p = ctx.player(uid);
      const gts = ctx.teams().filter((t) => t.id !== g.tellTeam && (!g.tiebreakTeams || g.tiebreakTeams[t.id]));
      stage = `
        <div class="pf-teller" style="--team:${ctx.teamColor(g.tellTeam)}">
          <span class="pf-teller-face">${ctx.face(uid, null, 'pf-face')}</span>
          <div><div class="pf-teller-name">${esc(p?.name || '?')}</div><div class="label pf-teller-sub">erzählt …</div></div>
        </div>
        <div class="pf-chips">${gts.map((t) => `
          <span class="pf-chip ${g.guesses?.[t.id] ? 'is-in' : ''}" style="--team:${ctx.teamColor(t.id)}">
            <span class="pf-dot"></span>${esc(t.name)} ${g.guesses?.[t.id] ? '✔ getippt' : '🤔'}</span>`).join('')}</div>`;
    } else if (g.step === 'guess') {
      const gts = ctx.teams().filter((t) => t.id !== g.tellTeam && (!g.tiebreakTeams || g.tiebreakTeams[t.id]));
      stage = `
        <div class="pf-whoq">🤥 Wer hat gelogen?</div>
        <div class="pf-suspects">${(g.tellers || []).map((u) => `
          <div class="pf-suspect" style="--team:${ctx.teamColor(g.tellTeam)}">${ctx.face(u, null, 'pf-face-md')}
            <span>${esc(ctx.player(u)?.name || '?')}</span></div>`).join('')}</div>
        <div class="pf-chips">${gts.map((t) => `
          <span class="pf-chip ${g.guesses?.[t.id] ? 'is-in' : ''}" style="--team:${ctx.teamColor(t.id)}">
            <span class="pf-dot"></span>${esc(t.name)} ${g.guesses?.[t.id] ? '✔ getippt' : '🤔'}</span>`).join('')}</div>`;
    } else if (g.step === 'revealed' && g.reveal) {
      const r = g.reveal;
      const p = ctx.player(r.uid);
      const sus = suspenseAt === r.at ? 'is-suspense' : '';
      stage = `
        <div class="pf-drum ${sus}">🥁 Und gelogen hat …</div>
        <div class="pf-verdict pf-luege ${sus}" key="${esc(String(r.at))}">
          <span class="pf-verdict-face">${ctx.face(r.uid, null, 'pf-face')}</span>
          <div><div class="pf-verdict-name">${esc(p?.name || '?')}</div>
          <div class="pf-verdict-word">🤥 hat gelogen!</div></div>
        </div>
        <div class="pf-chips pf-result-chips ${sus}">
          ${Object.entries(r.right || {}).map(([tid, ok]) => `
            <span class="pf-chip is-result ${ok ? 'is-ok' : 'is-bad'}" style="--team:${ctx.teamColor(tid)}">
              <span class="pf-dot"></span>${esc(ctx.team(tid)?.name || '')} ${ok ? '✅ +1' : '❌ reingelegt'}</span>`).join('')}
          ${r.fooled ? `<span class="pf-chip is-result is-gold" style="--team:${ctx.teamColor(g.tellTeam)}">
            <span class="pf-dot"></span>${esc(team?.name || '')} +${r.fooled} 🃏</span>` : ''}
        </div>`;
    } else if (g.step === 'idle') {
      stage = '<div class="pf-idle">🃏</div>';
    }
    patch($('.pf-stage'), stage);
  });

  return () => { unsub(); ctx.moderator?.release(); };
}

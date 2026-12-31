/* =====================================================================
   Klugscheißer – TV
   Das Wort groß; beim Ausdenken Uhr und das schreibende Team; danach
   die gemischten Erklärungen (A, B, C …) in Großbuchstaben. Zuerst sieht
   man, wer was getippt hat, dann die Auflösung mit Urhebern und Punkten.
   ===================================================================== */

import { freshIn } from '../../js/core/fx.js';
import { WRITE_MS, LETTERS } from './index.js';
import { elapsed } from '../../js/core/live-game.js';

export default function mount(el, ctx) {
  const { esc, patch, addBulbs } = ctx.ui;
  const { play } = ctx.sound;
  el.innerHTML = `
    <div class="ks-tv">
      <div class="ks-top label"></div>
      <div class="marquee ks-qframe"><div class="marquee-inner ks-qinner"><div class="ks-word"></div></div></div>
      <div class="ks-stage"></div>
    </div>`;
  addBulbs(el.querySelector('.ks-qframe'), { spacing: 34, size: 13 });
  const $ = (s) => el.querySelector(s);
  let prev = null;
  let lastSec = null;

  const tick = () => {
    const g = ctx.game();
    const c = el.querySelector('.ks-clock');
    if (!c || g.step !== 'write') return;
    const ms = Math.max(0, (g.timer?.limit || WRITE_MS) - elapsed(g.timer, ctx.api.now()));
    const sec = Math.ceil(ms / 1000);
    c.textContent = ms > 0 ? `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}` : 'ZEIT!';
    c.classList.toggle('is-last', ms > 0 && ms <= 15000);
    if (sec !== lastSec && sec <= 5 && sec > 0) play('tick');
    lastSec = sec;
  };

  const unsub = ctx.subscribe((s) => {
    const g = s.game;
    if (!g) return;
    const mod = ctx.moderator;
    const tb = g.tiebreakTeams;
    const teams = ctx.teams().filter((t) => (!tb || tb[t.id]) && ctx.players(t.id).length);
    const inp = (uid) => { const a = g.inputs?.[uid]; return a?.q === g.qNo ? a : null; };
    const wt = ctx.team(g.writeTeam);
    const guess = teams.filter((t) => t.id !== g.writeTeam);
    const guessName = guess.length === 1 ? guess[0].name : 'Die anderen Teams';

    const key = `${g.qNo}/${g.step}/${g.word}`;
    if (prev !== null && prev !== key) {
      mod?.release();
      if (g.step === 'write') mod?.react('ansage', 2600);
      if (g.step === 'vote') { play('reveal'); mod?.hold('spannung'); }
      if (g.step === 'votes') { play('pop'); mod?.hold('spannung'); }
      if (g.step === 'reveal') { play('tusch'); mod?.react((g.by || []).some((b, i) => b === 'echt' && Object.values(g.votes || {}).includes(i)) ? 'richtig' : 'falsch', 2800); }
    } else if (prev === null && (g.step === 'vote' || g.step === 'votes')) mod?.hold('spannung');
    prev = key;

    const top = { write: `✍️ ${wt?.name || ''} erfinden Bedeutungen`, check: 'Die Erklärungen werden gemischt …', vote: `${guessName}: Welche Erklärung stimmt?`, votes: 'Der Tipp steht fest', reveal: 'Die Auflösung' };
    patch($('.ks-top'), g.step === 'idle' ? '' : `🧐 Wort ${g.qNo} · ${esc(top[g.step] || '')}`);
    const wEl = $('.ks-word');
    const word = g.step === 'idle' ? 'Klugscheißer – wer flunkert am besten?' : (g.word || '');
    wEl.classList.toggle('is-waiting', g.step === 'idle');
    wEl.classList.toggle('is-long', word.length > 22);
    patch(wEl, esc(word));
    freshIn(wEl, g.step === 'idle' ? '' : word);

    $('.ks-tv').classList.toggle('has-opts', ['vote', 'votes', 'reveal'].includes(g.step));
    let stage = '';
    if (g.step === 'idle') {
      stage = '<div class="ks-idle">🧐</div><div class="ks-idle-text">Ein Team erfindet falsche Bedeutungen, das andere sucht die echte.<br>Echte gefunden: 2 Punkte · Reingelegt: 1 Punkt</div>';
    } else if (g.step === 'write' || g.step === 'check') {
      stage = `${g.step === 'write' ? '<div class="ks-clock"></div>' : '<div class="ks-idle">🥁</div>'}
        <div class="ks-teams">${ctx.players(g.writeTeam).map((p) => `
          <div class="ks-team ${inp(p.uid)?.text ? 'is-done' : ''}" style="--team:${ctx.teamColor(g.writeTeam)}">
            <span class="ks-team-face">${ctx.face(p.uid, null, 'ks-face')}</span>
            <div><div class="ks-team-name">${esc(p.name)}</div>
            <div class="ks-team-sub">${inp(p.uid)?.text ? '✔ fertig' : g.step === 'check' ? '–' : '✍️ schreibt'}</div></div>
          </div>`).join('')}${g.extra ? `
          <div class="ks-team is-done" style="--team:${ctx.teamColor(g.writeTeam)}">
            <span class="ks-team-face">🎩</span>
            <div><div class="ks-team-name">Spielleitung</div><div class="ks-team-sub">hilft mit</div></div>
          </div>` : ''}</div>`;
    } else {
      const opts = g.opts || [];
      const rev = g.step === 'reveal';
      stage = `<div class="ks-opts" data-n="${opts.length}">${opts.map((t, i) => {
        const a = rev ? g.by?.[i] : null;
        const liar = a === 'mod' ? 'Spielleitung' : a && a !== 'echt' ? ctx.player(a)?.name || wt?.name || '?' : '';
        const voters = g.step === 'vote' ? [] : teams.filter((x) => g.votes?.[x.id] === i);
        return `<div class="ks-opt ${rev ? (a === 'echt' ? 'is-true' : 'is-lie') : ''}">
          <span class="ks-letter">${LETTERS[i]}</span>
          <span class="ks-text">${esc(t)}</span>
          <span class="ks-side">${voters.map((x) => `<span class="ks-tag" style="--team:${ctx.teamColor(x.id)}">👉 ${esc(x.name)}</span>`).join('')}${
            rev ? `<span class="ks-by" ${liar ? `style="--team:${ctx.teamColor(g.writeTeam)}"` : ''}>${a === 'echt' ? '✔ STIMMT' : `🤥 ${esc(liar)}`}</span>` : ''}</span>
        </div>`;
      }).join('')}</div>
      <div class="ks-foot">${(rev ? teams : guess).map((t) => `<div class="ks-chip ${rev || inp(g.voters?.[t.id])?.vote != null ? 'is-done' : ''}" style="--team:${ctx.teamColor(t.id)}">
        <span class="ks-dot"></span>${esc(t.name)} <b>${rev ? `+${Number(g.award?.[t.id]) || 0}` : g.step === 'votes' ? (g.votes?.[t.id] == null ? 'kein Tipp' : LETTERS[g.votes[t.id]]) : inp(g.voters?.[t.id])?.vote != null ? '✔ getippt' : 'beraten …'}</b></div>`).join('')}</div>`;
    }
    patch($('.ks-stage'), stage);
    tick();
  });

  const iv = setInterval(tick, 200);
  return () => { unsub(); clearInterval(iv); ctx.moderator?.release(); };
}

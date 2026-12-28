/* =====================================================================
   Grauzone – TV
   Gegensatzpaar groß links/rechts, dazwischen die Skala 1 … 10 als
   Verlauf von Schwarz nach Weiß. Wer dran ist und wer den Begriff nennt.
   Tipp des Teams als Stecknadel in Teamfarbe, Einschätzung des Gegners
   als Pfeil. Bei der Auflösung leuchtet die richtige Zahl, ±2 als
   Punktezone (3/2/1), dazu die verbuchten Punkte.
   ===================================================================== */

import { freshIn } from '../../js/core/fx.js';
import { CALLS } from './index.js';

export default function mount(el, ctx) {
  const { esc, patch } = ctx.ui;
  const { play } = ctx.sound;
  el.innerHTML = `
    <div class="gz-tv">
      <div class="gz-top label"></div>
      <div class="gz-stage"></div>
    </div>`;
  const $ = (s) => el.querySelector(s);
  let prev = null;

  const unsub = ctx.subscribe((s) => {
    const g = s.game;
    if (!g) return;
    const mod = ctx.moderator;
    if (prev) {
      if (g.step === 'clue' && prev.turn !== g.turn) { mod?.release(); mod?.react('ansage', 2400); play('reveal'); }
      if (g.step === 'clue' && prev.turn === g.turn && g.links !== prev.links) play('reveal');   // 🔄 Anderes Paar
      if (g.guess && g.guess !== prev.guess) play('pop');
      if (g.call && g.call !== prev.call) play('buzz');
      if (g.step === 'reveal' && prev.step !== 'reveal') {
        play('tusch');
        const hit = (g.award?.[g.team] || 0);
        setTimeout(() => { play(hit >= 2 ? 'correct' : hit ? 'pop' : 'wrong'); ctx.moderator?.react(hit >= 2 ? 'richtig' : hit ? 'punkte' : 'falsch', 2800); }, 900);
      }
    }
    prev = { step: g.step, turn: g.turn, links: g.links, guess: g.guess, call: g.call };

    const team = ctx.team(g.team);
    const counter = g.counterTeam ? ctx.team(g.counterTeam) : null;
    patch($('.gz-top'), g.step === 'idle' ? '' : `🌗 Runde ${(g.round || 0) + 1} · Zug ${(g.turn || 0) + 1}`);

    if (g.step === 'idle') {
      patch($('.gz-stage'), `<div class="gz-idle">🌗</div>
        <div class="gz-idle-title script gold-text">Grauzone</div>
        <div class="gz-idle-text">Eine Zahl, ein Begriff – wo liegt er zwischen den Gegensätzen?</div>`);
      return;
    }

    const reveal = g.step === 'reveal';
    const t = Number(g.target) || 0;
    const zone = (n) => (reveal ? [3, 2, 1][Math.abs(n - t)] || 0 : 0);
    const slots = Array.from({ length: 10 }, (_, i) => i + 1).map((n) => `
      <div class="gz-slot ${reveal && n === t ? 'is-target' : ''} ${zone(n) ? `is-z${zone(n)}` : ''}" style="--i:${n - 1}">
        <span class="gz-slot-n">${n}</span>
        ${reveal && zone(n) ? `<span class="gz-slot-pts">${zone(n)}</span>` : ''}
      </div>`).join('');
    const pin = g.guess ? `<div class="gz-pin" style="--pos:${g.guess - 1};--team:${ctx.teamColor(g.team)}">
        <span class="gz-pin-head">${g.guess}</span><span class="gz-pin-who">${esc(team?.name || '')}</span></div>` : '';
    const call = g.call && counter ? `<div class="gz-call" style="--pos:${g.guess - 1};--team:${ctx.teamColor(g.counterTeam)}">
        <span class="gz-call-arrow">${CALLS[g.call].arrow}</span>
        <span class="gz-call-txt">${esc(counter.name)}: ${esc(CALLS[g.call].label)}</span></div>` : '';

    const giver = ctx.player(g.giver);
    const info = reveal
      ? `<div class="gz-award">${Object.entries(g.award || {}).map(([tid, pts]) => `
          <div class="gz-award-row ${pts ? 'is-plus' : ''}" style="--team:${ctx.teamColor(tid)}"><span class="gz-dot"></span>${esc(ctx.team(tid)?.name || '')} <b>+${pts}</b></div>`).join('')}</div>`
      : `<div class="gz-who" style="--team:${ctx.teamColor(g.team)}">
          <span class="gz-who-face">${g.giver ? ctx.face(g.giver, null, 'gz-face') : ''}</span>
          <div><div class="gz-who-name">${esc(giver?.name || '')}</div>
            <div class="gz-who-team">${esc(team?.name || '')} · ${g.guess ? (counter && !g.call ? `${esc(counter.name)}: zu hoch, genau oder zu niedrig?` : 'gleich wird aufgelöst …') : 'nennt einen Begriff – das Team tippt die Zahl'}</div></div>
        </div>`;

    freshIn($('.gz-stage'), `${g.links}|${g.rechts}`);
    patch($('.gz-stage'), `
      <div class="gz-pair">
        <div class="gz-end is-l">${esc(g.links || '')}</div>
        <div class="gz-end is-r">${esc(g.rechts || '')}</div>
      </div>
      <div class="gz-scale-wrap">
        ${pin}
        <div class="gz-scale">${slots}</div>
        ${call}
      </div>
      ${info}`);
  });

  return () => { unsub(); ctx.moderator?.release(); };
}

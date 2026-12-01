/* =====================================================================
   Funkstille – Handy
   Wer darstellt: zur Moderation gehen, Begriff holen. Eigenes Team:
   raten! Die anderen: zuschauen. Der Begriff steht NIE auf dem Handy.
   ===================================================================== */

import { kat } from './index.js';

export default function mount(el, ctx) {
  const { esc, patch, vibrate } = ctx.ui;
  el.innerHTML = '<div class="pm-player"></div>';
  const box = el.firstElementChild;
  let buzzedFor = null;

  const unsub = ctx.subscribe((s) => {
    const g = s.game;
    const me = ctx.me();
    if (!g || !me) return;
    const actorName = ctx.player(g.actor)?.name || '';
    let icon = '🤫';
    let status;
    let hint;
    if (g.phase === 'result') { icon = '🏁'; status = 'Spiel vorbei'; hint = 'Schau auf den Fernseher!'; }
    else if (g.step === 'idle') { status = 'Gleich geht’s los …'; hint = 'Schau auf den Fernseher.'; }
    else if (g.tiebreakTeams && !g.tiebreakTeams[me.teamId]) { icon = '⚡'; status = 'Tiebreak'; hint = 'Jetzt spielen nur die Teams mit Gleichstand.'; }
    else if (g.actor === ctx.uid && g.step !== 'over') {
      if (buzzedFor !== g.turn) { buzzedFor = g.turn; vibrate([80, 60, 80]); }
      icon = '🎭';
      status = 'Du bist dran!';
      hint = g.step === 'ready'
        ? 'Geh zur Moderation – dort siehst du deinen Begriff. Kein Wort, keine Geräusche!'
        : 'Stell dar – kein Wort! Neue Begriffe zeigt dir die Moderation.';
    } else if (g.team === me.teamId) {
      icon = g.step === 'over' ? '⏱' : '🗣️';
      status = g.step === 'over' ? `${(g.guessed || []).length} erraten!` : g.step === 'play' ? 'Raten, raten, raten!' : 'Euer Team ist dran';
      const k = g.step === 'play' ? kat(g.kategorie) : null;
      hint = g.step === 'over' ? 'Zeit um.' : `${k ? `${k.icon} ${k.label} · ` : ''}${actorName} stellt dar – ruft laut, was ihr seht!`;
    } else {
      icon = '👀';
      status = 'Zuschauen';
      hint = `${actorName} stellt für ein anderes Team dar. Nicht vorsagen! 🤐`;
    }
    patch(box, `<div class="pm-p-icon">${icon}</div><div class="pm-p-status">${esc(status)}</div><p class="pm-p-hint">${esc(hint)}</p>`);
  });
  return () => unsub();
}

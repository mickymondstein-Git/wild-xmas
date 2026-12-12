/* =====================================================================
   Funkstille – Handy
   Das Team, das dran ist: abwechselnd darstellen (Begriff bei der
   Moderation holen) und raten. Die anderen: zuschauen.
   Der Begriff steht NIE auf dem Handy.
   ===================================================================== */

import { kat, modus } from './index.js';

export default function mount(el, ctx) {
  const { esc, patch, vibrate } = ctx.ui;
  el.innerHTML = '<div class="pm-player"></div>';
  const box = el.firstElementChild;
  let buzzedFor = null;

  const unsub = ctx.subscribe((s) => {
    const g = s.game;
    const me = ctx.me();
    if (!g || !me) return;
    const teamName = ctx.team(g.team)?.name || '';
    let icon = '🤫';
    let status;
    let hint;
    if (g.phase === 'result') { icon = '🏁'; status = 'Spiel vorbei'; hint = 'Geduld, gleich geht’s weiter!'; }
    else if (g.step === 'idle') { status = 'Gleich geht’s los …'; hint = 'Geduld, gleich geht’s weiter!'; }
    else if (g.tiebreakTeams && !g.tiebreakTeams[me.teamId]) { icon = '⚡'; status = 'Tiebreak'; hint = 'Jetzt spielen nur die Teams mit Gleichstand.'; }
    else if (g.team === me.teamId) {
      if (buzzedFor !== g.turn && g.step === 'ready') { buzzedFor = g.turn; vibrate([80, 60, 80]); }
      const k = g.step === 'play' ? kat(g.kategorie) : null;
      const m = modus(g.round);
      icon = g.step === 'over' ? '⏱' : m.icon;
      status = g.step === 'over' ? `${(g.guessed || []).length} erraten!` : g.step === 'play' ? 'Euer Team ist dran!' : 'Gleich seid ihr dran!';
      hint = g.step === 'over' ? 'Zeit um.'
        : g.step === 'ready' ? `${m.label}: ${m.rule} Die erste Person holt sich den Begriff bei der Moderation.`
        : `${k ? `${k.icon} ${k.label} · ` : ''}${m.perPerson > 1
          ? `${m.id === 'neandertal' ? 'Nur Wörter mit EINER Silbe, keine Gesten!' : 'Nur Worte, keine Gesten!'} Jede Person erklärt ${m.perPerson} Begriffe am Stück (gerade: ${(g.personCount || 0) + 1} von ${m.perPerson}), dann Spielerwechsel.`
          : 'Kein Wort! Erraten? Dann ist die nächste Person dran und holt sich den neuen Begriff bei der Moderation.'}`;
    } else {
      icon = '👀';
      status = 'Zuschauen';
      hint = `Am Zug: ${teamName}. Nicht vorsagen! 🤐`;
    }
    patch(box, `<div class="pm-p-icon">${icon}</div><div class="pm-p-status">${esc(status)}</div><p class="pm-p-hint">${esc(hint)}</p>`);
  });
  return () => unsub();
}

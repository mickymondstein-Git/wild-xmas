/* =====================================================================
   Hitparade – Handy
   Der gemeinsame Buzzer – frei nur für die beiden Duellanten. Alle
   anderen sehen, was gerade los ist (wer dran ist, ob geklaut wird …).
   ===================================================================== */

import { mountBuzzer } from '../../js/core/buzzer.js';

export default function mount(el, ctx) {
  const name = (uid) => ctx.player(uid)?.name || '?';
  const teamName = (id) => ctx.team(id)?.name || '';
  let lastTurnSig = '';

  return mountBuzzer(el, ctx, {
    waiting(g) {
      const me = ctx.me();
      const my = me?.teamId;
      const d = g.duel || {};
      if (g.step === 'idle') return { status: '📊 Gleich geht’s los …', hint: 'Schau auf den Fernseher.' };
      if (!(g.teams || []).includes(my)) return { status: '👀 Zuschauen', hint: 'Diese Runde spielen zwei andere Teams.' };

      if (g.step === 'duel') {
        if (ctx.uid === d.a || ctx.uid === d.b) return null;      // Buzzer frei
        const mine = my === ctx.player(d.a)?.teamId ? d.a : d.b;
        return { status: '⚡ Duell', hint: `${name(d.a)} gegen ${name(d.b)}. Für euch buzzert ${name(mine)}.` };
      }
      if (g.step === 'play') {
        const uid = g.order?.length ? g.order[(g.turn || 0) % g.order.length] : null;
        if (g.control !== my) return { status: '🤞 Das andere Team spielt', hint: 'Nach drei ❌ dürft ihr klauen – überlegt schon mal!' };
        if (uid === ctx.uid) {
          const sig = `${g.qNo}|${g.turn}`;
          if (lastTurnSig !== sig) { lastTurnSig = sig; ctx.ui.vibrate([80, 60, 80]); }
          return { status: '🎤 Du bist dran!', hint: 'Sag laut eine Antwort, die noch fehlt.' };
        }
        return { status: '💪 Dein Team spielt', hint: `${name(uid)} ist dran. ${'❌'.repeat(g.strikes || 0)}` };
      }
      if (g.step === 'steal') {
        if (g.control === my) return { status: '😬 Jetzt wird geklaut …', hint: `Klau-Chance für ${teamName((g.teams || []).find((t) => t !== my))}: eine Antwort.` };
        return { status: '🦊 Klauen!', hint: 'Beratet euch – eine richtige Antwort reicht, dann gehören alle Punkte euch.' };
      }
      if (g.step === 'end') {
        return g.winner === my
          ? { status: '🏆 Runde gewonnen!', hint: `+${g.bank || 0} für euer Team.` }
          : { status: '😵 Runde verloren', hint: 'Nächste Frage, neues Glück!' };
      }
      return null;
    },
  });
}

/* =====================================================================
   Hitparade – Handy
   Kein Buzzer mehr: Das Team berät sich und sagt der Moderation die
   Antwort. Das Handy zeigt nur, was gerade los ist.
   ===================================================================== */

export default function mount(el, ctx) {
  const { esc, patch, vibrate } = ctx.ui;
  el.innerHTML = '<div class="td-player"></div>';
  const box = el.firstElementChild;
  const teamName = (id) => ctx.team(id)?.name || '';
  let buzzedFor = '';

  const unsub = ctx.subscribe((s) => {
    const g = s.game;
    const me = ctx.me();
    if (!g || !me) return;
    const my = me.teamId;
    let icon = '📊';
    let status;
    let hint;
    if (g.phase === 'result') { icon = '🏁'; status = 'Spiel vorbei'; hint = 'Geduld, gleich geht’s weiter!'; }
    else if (g.step === 'idle') { status = 'Gleich geht’s los …'; hint = 'Geduld, gleich geht’s weiter!'; }
    else if (!(g.teams || []).includes(my)) { icon = '👀'; status = 'Zuschauen'; hint = 'Diese Runde spielen zwei andere Teams.'; }
    else if (g.step === 'play') {
      if (g.control === my) {
        const sig = `${g.qNo}|play`;
        if (buzzedFor !== sig) { buzzedFor = sig; vibrate([80, 60, 80]); }
        icon = '💬'; status = 'Euer Team ist dran!';
        hint = `Beratet euch und sagt der Moderation eine Antwort. ${'❌'.repeat(g.strikes || 0)}`;
      } else {
        icon = '🤞'; status = 'Das andere Team spielt';
        hint = 'Nach drei ❌ dürft ihr klauen – überlegt schon mal leise!';
      }
    } else if (g.step === 'steal') {
      if (g.control === my) { icon = '😬'; status = 'Jetzt wird geklaut …'; hint = `Klau-Chance für ${teamName((g.teams || []).find((t) => t !== my))}.`; }
      else {
        const sig = `${g.qNo}|steal`;
        if (buzzedFor !== sig) { buzzedFor = sig; vibrate([80, 60, 80]); }
        icon = '🦊'; status = 'Klauen!'; hint = 'Beratet euch – eine richtige Antwort reicht, dann gehören alle Punkte euch.';
      }
    } else if (g.step === 'end') {
      if (g.winner === my) { icon = '🏆'; status = 'Runde gewonnen!'; hint = `+${g.bank || 0} für euer Team.`; }
      else { icon = '😵'; status = 'Runde verloren'; hint = 'Nächste Frage, neues Glück!'; }
    }
    patch(box, `<div class="td-p-icon">${icon}</div><div class="td-p-status">${esc(status || '')}</div><p class="td-p-hint">${esc(hint || '')}</p>`);
  });
  return () => unsub();
}

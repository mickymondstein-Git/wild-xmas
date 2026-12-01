/* =====================================================================
   Doppelpack – Moderation
   Stoppuhr für den TV (optional) und Punkte pro Team mit −/+.
   ===================================================================== */

import { elapsed, fmt } from './index.js';

export default function mount(el, ctx) {
  const { esc, patch, onAction, toast } = ctx.ui;
  el.innerHTML = '<div class="dp-host"></div>';
  const box = el.firstElementChild;
  let busy = false;

  async function once(fn) {
    if (busy) return;
    busy = true;
    try { await fn(); } catch (e) { toast(e.message || 'Das ging schief.', 'bad'); } finally { busy = false; }
  }
  const teams = () => {
    const tb = ctx.game().tiebreakTeams;
    return ctx.teams().filter((t) => !tb || tb[t.id]);
  };

  onAction(box, {
    start: () => once(async () => {
      const t = ctx.game().timer || {};
      if (t.running) return;
      await ctx.updateGame({ timer: { running: true, startAt: ctx.api.now(), elapsed: t.elapsed || 0 } });
    }),
    stop: () => once(async () => {
      const t = ctx.game().timer || {};
      if (!t.running) return;
      await ctx.updateGame({ timer: { running: false, startAt: 0, elapsed: elapsed(t, ctx.api.now()) } });
    }),
    reset: () => once(() => ctx.updateGame({ timer: { running: false, startAt: 0, elapsed: 0 } })),
    point: (d) => once(async () => {
      const delta = Number(d.delta);
      const cur = ctx.game().roundScores?.[d.team] || 0;
      if (cur + delta < 0) return;
      await ctx.addRoundPoints(d.team, delta);
      await ctx.updateGame({ lastPoint: { teamId: d.team, delta, at: ctx.api.TS } });
    }),
  });

  const draw = () => {
    const g = ctx.game();
    if (!g.id) return;
    const dis = g.phase === 'result' ? 'disabled' : '';
    const t = g.timer || {};
    patch(box, `
      <div class="panel h-card">
        <p class="dp-h-intro">Läuft im Raum: Du erklärst die Regeln und vergibst die Punkte.</p>
        <div class="dp-h-timer">
          <span class="dp-h-clock ${t.running ? 'is-running' : ''}">⏱ ${fmt(elapsed(t, ctx.api.now()))}</span>
          ${t.running
            ? `<button class="btn btn-red" data-action="stop" ${dis}>⏸ Anhalten</button>`
            : `<button class="btn btn-green" data-action="start" ${dis}>▶ ${t.elapsed ? 'Weiter' : 'Stoppuhr starten'}</button>`}
          ${!t.running && t.elapsed ? `<button class="btn btn-dark" data-action="reset" ${dis}>↺ Auf 0</button>` : ''}
        </div>
        <p class="muted small">Die Stoppuhr ist freiwillig – sie erscheint groß auf dem TV.</p>
        <div class="label muted">Punkte</div>
        <div class="dp-h-teams">
          ${teams().map((tm) => `
            <div class="dp-h-team" style="--team:${ctx.teamColor(tm.id)}">
              <span class="dp-h-name"><span class="dp-dot"></span>${esc(tm.name)}</span>
              <button class="btn btn-dark dp-h-btn" data-action="point" data-team="${tm.id}" data-delta="-1" ${dis || ((g.roundScores?.[tm.id] || 0) > 0 ? '' : 'disabled')}>−</button>
              <b class="dp-h-score">${g.roundScores?.[tm.id] || 0}</b>
              <button class="btn btn-green dp-h-btn" data-action="point" data-team="${tm.id}" data-delta="1" ${dis}>+</button>
            </div>`).join('')}
        </div>
      </div>`);
  };

  const unsub = ctx.subscribe(draw);
  const iv = setInterval(() => { if (ctx.game().timer?.running) draw(); }, 200);
  return () => { unsub(); clearInterval(iv); };
}

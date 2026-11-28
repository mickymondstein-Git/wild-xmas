/* =====================================================================
   Buzzer-Quiz – Moderation
   Sieht Frage UND Lösung, wertet Antworten, gibt Buzzer frei.
   ===================================================================== */

export default function mount(el, ctx) {
  const { esc, patch, onAction, toast } = ctx.ui;
  el.innerHTML = '<div class="bq-host"></div>';
  const box = el.firstElementChild;

  const questions = () => ctx.hostGame().questions || [];
  const current = () => questions()[ctx.game().qIndex] || null;

  onAction(box, {
    async next() {
      const g = ctx.game();
      const i = (g.qIndex ?? -1) + 1;
      if (i >= questions().length) return toast('Das war die letzte Frage. Jetzt „Spiel beenden & werten“.');
      await ctx.updateGame({
        qIndex: i,
        question: questions()[i].frage,
        answer: null,
        step: 'open',
        buzz: null,
        lockedPlayers: null,
        lastWrong: null,
        lastCorrect: null,
        buzzerOpen: true,
      });
    },
    async correct() {
      const g = ctx.game();
      if (!g.buzz) return;
      await ctx.addRoundPoints(g.buzz.teamId, 1);
      await ctx.updateGame({
        step: 'correct',
        answer: current()?.antwort || '',
        buzzerOpen: false,
        lastCorrect: { ...g.buzz, at: ctx.api.TS },
      });
    },
    async wrong() {
      const g = ctx.game();
      if (!g.buzz) return;
      await ctx.updateGame({
        [`lockedPlayers/${g.buzz.uid}`]: true,
        lastWrong: { ...g.buzz, at: ctx.api.TS },
        buzz: null,
        buzzerOpen: true,
        step: 'open',
      });
    },
    async reveal() {
      await ctx.updateGame({ answer: current()?.antwort || '', step: 'revealed', buzzerOpen: false });
    },
    async toggle() {
      const g = ctx.game();
      const open = !g.buzzerOpen;
      await ctx.updateGame(open ? { buzzerOpen: true, buzz: null } : { buzzerOpen: false });
    },
    async unlockAll() {
      await ctx.updateGame({ lockedPlayers: null });
      toast('Alle Sperren aufgehoben.');
    },
  });

  const unsub = ctx.subscribe((s) => {
    const g = s.game;
    if (!g) return;
    const qs = questions();
    const q = current();
    const next = qs[(g.qIndex ?? -1) + 1];
    const done = g.phase === 'result';
    const locked = Object.keys(g.lockedPlayers || {}).map((uid) => ctx.player(uid)).filter(Boolean);
    const buzzTeam = g.buzz ? ctx.team(g.buzz.teamId) : null;

    let main;
    if (!q) {
      main = `
        <p class="bq-h-intro">${qs.length} Fragen bereit. ${esc(g.contentSource === 'beispiel' ? '(Beispielfragen)' : '')}</p>
        <button class="btn btn-lg btn-block btn-green" data-action="next" ${done ? 'disabled' : ''}>▶ Erste Frage zeigen</button>`;
    } else {
      main = `
        <div class="bq-h-q">
          <div class="label muted">Frage ${g.qIndex + 1} von ${qs.length}</div>
          <div class="bq-h-qtext">${esc(q.frage)}</div>
          <div class="bq-h-answer"><span class="label">Lösung</span> ${esc(q.antwort)}
            ${g.answer ? '<span class="h-pill ok">auf dem TV</span>' : ''}</div>
        </div>
        ${g.buzz ? `
          <div class="bq-h-buzz" style="--team:${ctx.teamColor(g.buzz.teamId)}">
            <div class="bq-h-buzz-who">🔔 <span class="bq-h-emoji">${esc(g.buzz.emoji || '')}</span> <b>${esc(g.buzz.name)}</b>
              <span class="muted">· ${esc(buzzTeam?.name || '')}</span></div>
            ${g.step === 'correct' ? '<div class="bq-h-verdict ok">✅ Richtig gewertet</div>' : `
              <div class="bq-h-judge">
                <button class="btn btn-lg btn-green" data-action="correct" ${done ? 'disabled' : ''}>✓ Richtig +1</button>
                <button class="btn btn-lg btn-red" data-action="wrong" ${done ? 'disabled' : ''}>✗ Falsch</button>
              </div>`}
          </div>` : `
          <div class="bq-h-state ${g.buzzerOpen ? 'is-open' : ''}">
            ${g.buzzerOpen ? '🟢 Buzzer frei – warte auf den Ersten …' : '🔴 Buzzer gesperrt'}
          </div>`}
        <div class="h-actions">
          ${g.step !== 'correct' && g.step !== 'revealed' ? `<button class="btn btn-dark" data-action="toggle" ${done ? 'disabled' : ''}>
            ${g.buzzerOpen ? '🔒 Buzzer sperren' : '🔓 Buzzer freigeben'}</button>` : ''}
          ${!g.answer ? `<button class="btn btn-dark" data-action="reveal" ${done ? 'disabled' : ''}>👁 Lösung zeigen</button>` : ''}
          ${locked.length ? `<button class="btn btn-dark btn-sm" data-action="unlockAll" ${done ? 'disabled' : ''}>Sperren aufheben</button>` : ''}
        </div>
        ${locked.length ? `<p class="muted small">🙊 Gesperrt: ${locked.map((p) => esc(p.name)).join(', ')}</p>` : ''}
        <button class="btn btn-lg btn-block" data-action="next" ${!next || done ? 'disabled' : ''}>
          ${next ? 'Nächste Frage ▶' : 'Keine Fragen mehr'}</button>
        ${next ? `<p class="muted small bq-h-next">Als Nächstes: ${esc(next.frage)}</p>` : ''}`;
    }

    patch(box, `<div class="panel h-card">${main}</div>`);
  });

  return () => unsub();
}

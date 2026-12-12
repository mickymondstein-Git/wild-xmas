/* =====================================================================
   Grauzone – Handy
   Wer den Begriff nennt, sieht hier GEHEIM seine Zahl auf der Skala
   (gedrückt halten zum Anzeigen). Alle anderen: wer dran ist, was zu tun ist.
   ===================================================================== */

export default function mount(el, ctx) {
  const { esc, patch, vibrate } = ctx.ui;
  el.innerHTML = '<div class="gz-player"></div>';
  const box = el.firstElementChild;
  let buzzed = null;

  // Zahl nur zeigen, solange der Finger drauf ist
  box.addEventListener('pointerdown', (e) => {
    const c = e.target.closest('.gz-p-secret');
    if (!c) return;
    e.preventDefault();
    c.classList.add('is-open');
  });
  const close = () => box.querySelector('.gz-p-secret.is-open')?.classList.remove('is-open');
  window.addEventListener('pointerup', close);
  window.addEventListener('pointercancel', close);
  box.addEventListener('contextmenu', (e) => { if (e.target.closest('.gz-p-secret')) e.preventDefault(); });

  function render() {
    const g = ctx.state.game;
    const me = ctx.me();
    if (!g || !me) return;
    const priv = ctx.myPrivate()?.gz;
    const team = ctx.team(g.team);

    if (g.phase === 'result') { patch(box, '<div class="gz-p-status">🏁 Spiel vorbei</div><p class="gz-p-hint">Geduld, gleich geht’s weiter!</p>'); return; }
    if (g.tiebreakTeams && !g.tiebreakTeams[me.teamId]) { patch(box, '<div class="gz-p-status">⚡ Tiebreak</div><p class="gz-p-hint">Jetzt spielen nur die Teams mit Gleichstand.</p>'); return; }
    if (g.step === 'idle') { patch(box, '<div class="gz-p-status">🌗 Gleich geht’s los …</div><p class="gz-p-hint">Geduld, gleich geht’s weiter!</p>'); return; }

    if (g.step === 'clue' && g.giver === ctx.uid && priv && priv.turn === g.turn) {
      if (buzzed !== g.turn) { buzzed = g.turn; vibrate([80, 60, 80]); }
      const isOpen = !!box.querySelector('.gz-p-secret.is-open');
      patch(box, `<div class="gz-p-status">🤫 Du bist dran!</div>
        <div class="gz-p-pair"><span>1 · ${esc(priv.links)}</span><span>${esc(priv.rechts)} · 10</span></div>
        <div class="gz-p-secret ${isOpen ? 'is-open' : ''}" role="button" aria-label="Gedrückt halten zum Anzeigen">
          <div class="gz-p-back">👆 Gedrückt halten – deine Zahl</div>
          <div class="gz-p-front"><b>${priv.zahl}</b>
            <div class="gz-p-bar">${Array.from({ length: 10 }, (_, i) => `<i class="${i + 1 === priv.zahl ? 'is-on' : ''}"></i>`).join('')}</div></div>
        </div>
        <p class="gz-p-hint">Nenne laut einen Begriff, der auf der Skala genau an diese Stelle passt. Zahl nicht verraten!</p>`);
      return;
    }

    if (g.step === 'clue') {
      const mine = g.team === me.teamId;
      const counter = g.counterTeam === me.teamId;
      patch(box, `<div class="gz-p-status">${mine ? '🗣 Euer Team ist dran!' : counter ? '🤔 Gleich schätzt ihr!' : '👀 Zuschauen'}</div>
        <div class="gz-p-pair"><span>1 · ${esc(g.links || '')}</span><span>${esc(g.rechts || '')} · 10</span></div>
        <p class="gz-p-hint">${mine
          ? `${esc(ctx.player(g.giver)?.name || 'Jemand')} nennt einen Begriff. Beratet euch: welche Zahl ist gemeint? Sagt den Tipp laut.`
          : counter ? `Wenn ${esc(team?.name || 'das andere Team')} getippt hat: Ist der Tipp zu hoch, genau richtig oder zu niedrig?`
          : `Am Zug: ${esc(team?.name || '')}.`}</p>`);
      return;
    }

    const pts = Number(g.award?.[me.teamId]) || 0;
    patch(box, `<div class="gz-p-status">${pts ? `🎉 +${pts} für euch!` : '🌗 Aufgelöst'}</div>
      <p class="gz-p-hint">Die Zahl war <b>${g.target}</b>. Schau auf den Fernseher!</p>`);
  }

  const unsub = ctx.subscribe(render);
  render();
  return () => { unsub(); window.removeEventListener('pointerup', close); window.removeEventListener('pointercancel', close); };
}

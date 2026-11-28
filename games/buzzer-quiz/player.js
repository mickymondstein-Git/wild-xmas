/* =====================================================================
   Buzzer-Quiz – Handy
   Großer roter Buzzer (wie im Startbild) mit Rand in der Teamfarbe.
   Fair: Wer zuerst in der Datenbank steht, gewinnt – entschieden per
   Firebase-Transaktion, nicht nach der Uhr des Handys.
   ===================================================================== */

export default function mount(el, ctx) {
  const { esc, vibrate } = ctx.ui;
  el.innerHTML = `
    <div class="bq-player">
      <div class="bq-p-status"></div>
      <div class="bq-p-stage">
        <button class="buzzer" aria-label="Buzzer">
          <span class="buzzer-base"></span>
          <span class="buzzer-dome"><span class="buzzer-shine"></span><span class="buzzer-label">BUZZ</span></span>
        </button>
      </div>
      <div class="bq-p-hint"></div>
    </div>`;
  const statusEl = el.querySelector('.bq-p-status');
  const hintEl = el.querySelector('.bq-p-hint');
  const btn = el.querySelector('.buzzer');
  let canPress = false;
  let busy = false;

  // pointerdown statt click → reagiert ohne Verzögerung
  btn.addEventListener('pointerdown', async (e) => {
    e.preventDefault();
    if (!canPress || busy) return;
    busy = true;
    btn.classList.add('is-pressed');
    vibrate(50);
    const me = ctx.me();
    try {
      const res = await ctx.api.transaction(ctx.gamePath('buzz'), (cur) => {
        if (cur) return undefined;               // schon jemand anderes → abbrechen
        return { uid: ctx.uid, teamId: me.teamId, name: me.name, emoji: me.emoji || '' };
      });
      if (res.committed && res.value?.uid === ctx.uid) vibrate([90, 50, 160]);
    } catch {
      /* Regel hat abgelehnt (z. B. gerade gesperrt) – Anzeige regelt das */
    } finally {
      busy = false;
      setTimeout(() => btn.classList.remove('is-pressed'), 180);
    }
  });

  const unsub = ctx.subscribe((s) => {
    const g = s.game;
    const me = ctx.me();
    if (!g || !me) return;
    const myTeam = me.teamId;
    const lockedMe = !!g.lockedPlayers?.[ctx.uid];
    const outOfTiebreak = g.tiebreakTeams && !g.tiebreakTeams[myTeam];
    const buzz = g.buzz;

    let status = '';
    let hint = '';
    let mode = 'off';           // off | ready | mine | team | other
    if (g.phase === 'result') {
      status = '🏁 Spiel vorbei';
      hint = 'Schau auf den Fernseher!';
    } else if (outOfTiebreak) {
      status = '⚡ Tiebreak';
      hint = 'Jetzt spielen nur die Teams mit Gleichstand. Daumen drücken!';
    } else if (!g.question) {
      status = 'Gleich geht’s los …';
      hint = 'Die erste Frage kommt auf dem Fernseher.';
    } else if (buzz) {
      if (buzz.uid === ctx.uid) {
        mode = 'mine';
        status = g.step === 'correct' ? '✅ Richtig!' : '🎤 Du bist dran!';
        hint = g.step === 'correct' ? 'Ein Punkt für dein Team!' : 'Sag laut deine Antwort!';
      } else if (buzz.teamId === myTeam) {
        mode = 'team';
        status = `${esc(buzz.emoji || '')} ${esc(buzz.name)} antwortet`;
        hint = 'Dein Team ist dran – Daumen drücken!';
      } else {
        mode = 'other';
        status = `${esc(buzz.emoji || '')} ${esc(buzz.name)} war schneller`;
        hint = g.step === 'correct' ? 'Leider richtig …' : 'Mal sehen, ob’s stimmt …';
      }
    } else if (g.step === 'revealed') {
      status = '👁 Lösung auf dem TV';
      hint = 'Gleich kommt die nächste Frage.';
    } else if (lockedMe) {
      status = '🙊 Für diese Frage gesperrt';
      hint = 'Falsch geraten – bei der nächsten Frage bist du wieder dabei.';
    } else if (g.buzzerOpen) {
      mode = 'ready';
      status = 'JETZT DRÜCKEN!';
      hint = 'Wer zuerst buzzert, darf antworten.';
    } else {
      status = '🔒 Buzzer gesperrt';
      hint = 'Warte auf die Freigabe.';
    }

    canPress = mode === 'ready';
    btn.disabled = !canPress;
    btn.dataset.mode = mode;
    el.querySelector('.bq-player').dataset.mode = mode;
    statusEl.innerHTML = status;
    hintEl.textContent = hint;
  });

  return () => unsub();
}

/* =====================================================================
   Buzzer-Quiz – TV
   Zeigt Frage, wer gebuzzert hat und (erst nach Freigabe) die Lösung.
   ===================================================================== */

export default function mount(el, ctx) {
  const { esc, patch, addBulbs } = ctx.ui;
  const { play } = ctx.sound;

  el.innerHTML = `
    <div class="bq-tv">
      <div class="bq-top">
        <span class="label bq-progress"></span>
        <span class="label bq-state"></span>
      </div>
      <div class="marquee bq-qframe">
        <div class="marquee-inner bq-qinner"><div class="bq-question"></div></div>
      </div>
      <div class="bq-bottom"></div>
    </div>`;
  addBulbs(el.querySelector('.bq-qframe'), { spacing: 34, size: 13 });

  const $ = (sel) => el.querySelector(sel);
  let prev = null;   // vorheriger Zustand – für Sounds bei Änderungen

  const unsub = ctx.subscribe((s) => {
    const g = s.game;
    if (!g) return;

    // ---- Sounds nur bei echten Änderungen (nicht beim Neuladen) ----
    const mod = ctx.moderator;
    if (prev) {
      if (g.buzz && g.buzz.uid !== prev.buzzUid) { play('buzz'); mod?.hold('spannung'); }
      if (g.lastCorrect && g.lastCorrect.at !== prev.correctAt) { play('correct'); mod?.release(); mod?.react('richtig', 3500); }
      if (g.lastWrong && g.lastWrong.at !== prev.wrongAt) { play('wrong'); mod?.release(); mod?.react('falsch', 3200); }
      if (g.step === 'revealed' && prev.step !== 'revealed') play('reveal');
      if (!g.buzz && prev.buzzUid && g.lastWrong?.at === prev.wrongAt && g.lastCorrect?.at === prev.correctAt) mod?.release();
      if (g.qIndex !== prev.qIndex && g.qIndex >= 0) { mod?.release(); mod?.react('ansage', 2600); }
    } else if (g.buzz && g.step !== 'correct') {
      mod?.hold('spannung');   // TV neu geladen, während jemand antwortet
    }
    prev = { buzzUid: g.buzz?.uid, correctAt: g.lastCorrect?.at, wrongAt: g.lastWrong?.at, step: g.step, qIndex: g.qIndex };

    // ---- Kopf ----
    patch($('.bq-progress'), g.qIndex >= 0 ? `Frage ${g.qIndex + 1} / ${g.qTotal}` : `${g.qTotal} Fragen warten`);
    let state = '';
    if (g.phase !== 'result' && g.question && !g.buzz && g.step === 'open') {
      state = g.buzzerOpen ? '<span class="bq-open">● Buzzer frei!</span>' : '<span class="bq-closed">● Buzzer gesperrt</span>';
    }
    patch($('.bq-state'), state);

    // ---- Frage ----
    const qtext = g.question || 'Gleich geht’s los – Finger auf die Buzzer!';
    const qEl = $('.bq-question');
    qEl.classList.toggle('is-waiting', !g.question);
    qEl.classList.toggle('is-long', qtext.length > 110);
    patch(qEl, esc(qtext));

    // ---- Unten: Buzz / Lösung / Falsch ----
    let bottom = '';
    if (g.buzz) {
      const t = ctx.team(g.buzz.teamId);
      const ok = g.step === 'correct';
      bottom = `
        <div class="bq-buzz ${ok ? 'is-correct' : ''}" style="--team:${ctx.teamColor(g.buzz.teamId)}">
          <span class="bq-buzz-emoji">${ctx.face(g.buzz.uid, g.buzz.emoji || '🔔', 'bq-buzz-face')}</span>
          <div class="bq-buzz-text">
            <div class="bq-buzz-name">${esc(g.buzz.name)}</div>
            <div class="label bq-buzz-team">${esc(t?.name || '')}</div>
          </div>
          <span class="bq-buzz-badge label">${ok ? '✅ Richtig! +1' : '🔔 Buzz!'}</span>
        </div>`;
    } else if (g.lastWrong && g.step === 'open') {
      bottom = `
        <div class="bq-wrong" key="${esc(String(g.lastWrong.at))}">
          ❌ ${esc(g.lastWrong.name)} lag daneben – die anderen dürfen wieder!
        </div>`;
    }
    if (g.answer) {
      bottom += `
        <div class="bq-answer">
          <span class="label bq-answer-label">Lösung</span>
          <span class="bq-answer-text">${esc(g.answer)}</span>
        </div>`;
    }
    const locked = Object.keys(g.lockedPlayers || {}).map((uid) => ctx.player(uid)?.name).filter(Boolean);
    if (locked.length && !g.answer && g.step === 'open' && !g.buzz) {
      bottom += `<div class="bq-locked">🙊 Gesperrt: ${locked.map(esc).join(', ')}</div>`;
    }
    patch($('.bq-bottom'), bottom);
  });

  return () => { unsub(); ctx.moderator?.release(); };
}

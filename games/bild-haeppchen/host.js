/* =====================================================================
   Bild-Häppchen – Moderation
   Sieht das ganze Bild (verdeckte Häppchen nur abgedunkelt) und die
   Lösung, wertet Antworten, kann pausieren und auflösen.
   ===================================================================== */

import { revealedCount, total, msToNext, pieces, spreadOrder, clipPath, newSeed } from './logic.js';

export default function mount(el, ctx) {
  const { esc, patch, onAction, toast } = ctx.ui;
  el.innerHTML = '<div class="bh-host"></div>';
  const box = el.firstElementChild;
  const now = () => ctx.api.now();

  const items = () => ctx.hostGame().items || [];
  const current = () => items()[ctx.game().imgIndex] || null;

  /** Bild-Daten eines Eintrags: aus dem Bild-Editor (key) oder als Adresse (src). */
  function imageOf(item) {
    if (!item) return null;
    if (item.src) return item.src;
    const c = ctx.state.library?.['bild-haeppchen'];
    return c?.[item.key]?.bild || null;
  }

  onAction(box, {
    async next() {
      const g = ctx.game();
      const i = (g.imgIndex ?? -1) + 1;
      const item = items()[i];
      if (!item) return toast('Das war das letzte Bild. Jetzt „Spiel beenden & werten“.');
      const bild = imageOf(item);
      if (!bild) return toast('Dieses Bild fehlt in der Datenbank – bitte unter ⚙️ Raum prüfen.', 'bad');
      const R = `rooms/${ctx.roomId}`;
      const seed = newSeed();
      const order = spreadOrder(pieces({ ...g, seed }));
      // Bild und Spielzustand in EINEM Schritt schreiben → TV zeigt nie ein falsches Bild
      await ctx.api.update('', {
        [`${R}/gameMedia`]: { bild, n: i },
        [`${R}/game/imgIndex`]: i,
        [`${R}/game/step`]: 'running',
        [`${R}/game/seed`]: seed,
        [`${R}/game/order`]: order,
        [`${R}/game/base`]: 0,
        [`${R}/game/runningSince`]: ctx.api.TS,
        [`${R}/game/buzz`]: null,
        [`${R}/game/lockedPlayers`]: null,
        [`${R}/game/lastWrong`]: null,
        [`${R}/game/lastCorrect`]: null,
        [`${R}/game/answer`]: null,
        [`${R}/game/kategorie`]: item.kategorie || 'promi',
        [`${R}/game/buzzerOpen`]: true,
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
      // Die Uhr stand seit dem Buzz – genau dort geht es weiter
      const c = revealedCount(g, Number(g.buzz.at) || now());
      await ctx.updateGame({
        [`lockedPlayers/${g.buzz.uid}`]: true,
        lastWrong: { ...g.buzz, at: ctx.api.TS },
        buzz: null,
        base: c,
        runningSince: ctx.api.TS,
        buzzerOpen: true,
      });
    },
    async pause() {
      const g = ctx.game();
      await ctx.updateGame({ base: revealedCount(g, now()), runningSince: null, buzzerOpen: false });
    },
    async resume() {
      await ctx.updateGame({ runningSince: ctx.api.TS, buzzerOpen: true, buzz: null });
    },
    async reveal() {
      await ctx.updateGame({ step: 'revealed', answer: current()?.antwort || '', buzzerOpen: false });
    },
    async unlockAll() {
      await ctx.updateGame({ lockedPlayers: null });
      toast('Alle Sperren aufgehoben.');
    },
  });

  let last = null;
  // Gerüst: Bild bleibt stehen (kein Flackern), nur Häppchen & Knöpfe werden aktualisiert
  box.innerHTML = `
    <div class="panel h-card">
      <div class="bh-h-head"></div>
      <div class="bh-h-pic" hidden><img alt=""><div class="bh-h-grid"></div></div>
      <div class="bh-h-rest"></div>
    </div>`;
  const headEl = box.querySelector('.bh-h-head');
  const picEl = box.querySelector('.bh-h-pic');
  const imgEl = picEl.querySelector('img');
  const gridEl = picEl.querySelector('.bh-h-grid');
  const restEl = box.querySelector('.bh-h-rest');

  function render() {
    const s = ctx.state;
    const g = s.game;
    if (!g) return;
    const its = items();
    const item = current();
    const next = its[(g.imgIndex ?? -1) + 1];
    const done = g.phase === 'result';
    const n = total(g);
    const planned = g.rounds ? Math.min(g.rounds, its.length) : its.length;
    const open = revealedCount(g, now());
    const locked = Object.keys(g.lockedPlayers || {}).map((uid) => ctx.player(uid)).filter(Boolean);
    const buzzTeam = g.buzz ? ctx.team(g.buzz.teamId) : null;
    const paused = g.step === 'running' && !g.runningSince;
    const finished = g.step === 'correct' || g.step === 'revealed';

    if (!item) {
      picEl.hidden = true;
      patch(headEl, '');
      patch(restEl, `
        <p class="bh-h-intro">${planned} von ${its.length} Bildern zufällig gezogen. ${g.contentSource === 'beispiel' ? '(Beispielbilder – eigene unter ⚙️ Raum → Inhalte)' : ''}</p>
        <button class="btn btn-lg btn-block btn-green" data-action="next" ${done ? 'disabled' : ''}>▶ Erstes Bild starten</button>`);
      return;
    }

    const t = msToNext(g, now());
    patch(headEl, `
      <div class="bh-h-top">
        <span class="label muted">Bild ${g.imgIndex + 1} von ${Math.max(planned, g.imgIndex + 1)}</span>
        <span class="label bh-h-count">${open} / ${n} offen${t != null && open < n ? ` · nächstes in ${Math.ceil(t / 1000)} s` : ''}</span>
      </div>`);

    // Vorschau: verdeckte Häppchen nur abgedunkelt
    picEl.hidden = false;
    const src = imageOf(item) || '';
    if (imgEl.dataset.src !== src) { imgEl.src = src; imgEl.dataset.src = src; }
    const shapeKey = `${g.seed}:${g.imgIndex}:${n}`;
    if (gridEl.dataset.key !== shapeKey) {
      gridEl.dataset.key = shapeKey;
      gridEl.innerHTML = pieces(g).map((pc) => `<i style="left:${pc.box.x}%;top:${pc.box.y}%;width:${pc.box.w}%;height:${pc.box.h}%;clip-path:${clipPath(pc, 0.3)}"></i>`).join('')
        + `<svg class="bh-h-lines" viewBox="0 0 100 100" preserveAspectRatio="none">${pieces(g).map((pc) => `<polygon points="${pc.pts.map((p) => p.join(',')).join(' ')}"/>`).join('')}</svg>`;
    }
    const shown = new Set((g.order || []).slice(0, open));
    [...gridEl.querySelectorAll('i')].forEach((c, i) => c.classList.toggle('is-open', finished || shown.has(i)));

    patch(restEl, `
      <div class="bh-h-answer"><span class="label">Lösung</span> ${esc(item.antwort)}
        ${g.answer ? '<span class="h-pill ok">auf dem TV</span>' : ''}</div>
      ${g.buzz ? `
        <div class="bh-h-buzz" style="--team:${ctx.teamColor(g.buzz.teamId)}">
          <div class="bh-h-buzz-who">🔔 ${ctx.face(g.buzz.uid, g.buzz.emoji, 'face-lg')} <b>${esc(g.buzz.name)}</b>
            <span class="muted">· ${esc(buzzTeam?.name || '')}</span></div>
          ${g.step === 'correct' ? '<div class="bh-h-verdict">✅ Richtig gewertet</div>' : `
            <div class="bh-h-judge">
              <button class="btn btn-lg btn-green" data-action="correct" ${done ? 'disabled' : ''}>✓ Richtig +1</button>
              <button class="btn btn-lg btn-red" data-action="wrong" ${done ? 'disabled' : ''}>✗ Falsch</button>
            </div>`}
        </div>` : `
        <div class="bh-h-state ${g.buzzerOpen ? 'is-open' : ''}">
          ${finished ? '👀 Aufgelöst' : paused ? '⏸ Pause – Uhr steht' : '🟢 Läuft – Buzzer frei'}
        </div>`}
      <div class="h-actions">
        ${!finished && !g.buzz ? (paused
          ? `<button class="btn btn-dark" data-action="resume" ${done ? 'disabled' : ''}>▶ Weiter</button>`
          : `<button class="btn btn-dark" data-action="pause" ${done ? 'disabled' : ''}>⏸ Pause</button>`) : ''}
        ${!finished ? `<button class="btn btn-dark" data-action="reveal" ${done ? 'disabled' : ''}>👁 Auflösen (ohne Punkt)</button>` : ''}
        ${locked.length ? `<button class="btn btn-dark btn-sm" data-action="unlockAll" ${done ? 'disabled' : ''}>Sperren aufheben</button>` : ''}
      </div>
      ${locked.length ? `<p class="muted small">🙊 Gesperrt: ${locked.map((p) => esc(p.name)).join(', ')}</p>` : ''}
      <button class="btn btn-lg btn-block" data-action="next" ${!next || done ? 'disabled' : ''}>
        ${next ? 'Nächstes Bild ▶' : 'Keine Bilder mehr'}</button>
      ${next ? `<p class="muted small bh-h-next">Als Nächstes: ${esc(next.antwort)}</p>` : ''}`);
  }

  const unsub = ctx.subscribe((s) => { last = s; render(); });
  // Zähler „x / 24 offen“ läuft mit
  const timer = setInterval(() => { if (last) render(); }, 500);

  return () => { unsub(); clearInterval(timer); };
}

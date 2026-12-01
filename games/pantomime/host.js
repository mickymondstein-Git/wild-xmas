/* =====================================================================
   Funkstille – Moderation
   Wer ist dran → Bereit (Begriff gedrückt halten & der Person zeigen)
   → 2:00 starten → ✓ Erraten / ⏭ Überspringen → Zeit um → nächster Zug.
   ===================================================================== */

import { TURN_MS, kat } from './index.js';
import { elapsed, fmt } from '../../js/core/live-game.js';

export default function mount(el, ctx) {
  const { esc, patch, onAction, toast, confirmDialog } = ctx.ui;
  el.innerHTML = '<div class="pm-host"></div>';
  const box = el.firstElementChild;
  let busy = false;
  let lastUndo = null;          // { team, text } – letztes Erraten

  const hg = () => ctx.hostGame();
  const name = (uid) => ctx.player(uid)?.name || '?';
  const teams = () => {
    const tb = ctx.game().tiebreakTeams;
    return ctx.teams().filter((t) => (!tb || tb[t.id]) && ctx.players(t.id).length);
  };
  /** Wer ist im Zug n dran? */
  function plan(n) {
    const ts = teams();
    if (!ts.length) return null;
    const round = Math.floor(n / ts.length);
    const team = ts[n % ts.length].id;
    const members = ctx.players(team);
    return { round, team, actor: members[round % members.length].uid };
  }
  const totalTurns = (g) => (g.rounds || 2) * teams().length;
  const left = (t) => (t?.limit || TURN_MS) - elapsed(t, ctx.api.now());

  async function once(fn) {
    if (busy) return;
    busy = true;
    try { await fn(); } catch (e) { console.error(e); toast(e.message || 'Das ging schief.', 'bad'); } finally { busy = false; }
  }

  /** Nächsten Begriff ziehen (nur in hostOnly). */
  async function nextTerm() {
    const terms = hg().terms || [];
    const termIdx = (hg().termIdx ?? -1) + 1;
    const raw = terms[termIdx] ?? null;
    const current = raw && typeof raw === 'object' ? raw : raw ? { begriff: String(raw), kategorie: '' } : null;
    await ctx.updateHostGame({ termIdx: Math.min(termIdx, terms.length), current });
    await ctx.updateGame({ kategorie: current?.kategorie || null });
    if (!current) toast('Keine Begriffe mehr übrig!', 'bad');
    return current;
  }

  async function endTurn(g) {
    await ctx.updateGame({
      step: 'over',
      timer: { ...g.timer, running: false, startAt: 0, elapsed: Math.min(elapsed(g.timer, ctx.api.now()), g.timer?.limit || TURN_MS) },
    });
  }

  onAction(box, {
    ready: (d) => once(async () => {
      const g = ctx.game();
      const p = plan(g.step === 'idle' ? 0 : (g.turn || 0) + 1);
      if (!p) return toast('Keine Teams mit Mitspielern.', 'bad');
      lastUndo = null;
      await nextTerm();
      await ctx.updateGame({
        step: 'ready', turn: g.step === 'idle' ? 0 : (g.turn || 0) + 1,
        team: p.team, actor: d.uid || p.actor, round: p.round,
        timer: { running: false, startAt: 0, elapsed: 0, limit: TURN_MS },
        guessed: null, skipped: 0, hit: null, skip: null,
      });
    }),

    actor: (d) => once(() => ctx.updateGame({ actor: d.uid })),

    start: () => once(async () => {
      const g = ctx.game();
      const t = g.timer || {};
      if (t.running) return;
      if (!hg().current) await nextTerm();
      await ctx.updateGame({ step: 'play', timer: { ...t, limit: t.limit || TURN_MS, running: true, startAt: ctx.api.now() } });
    }),

    pause: () => once(async () => {
      const g = ctx.game();
      if (!g.timer?.running) return;
      await ctx.updateGame({ timer: { ...g.timer, running: false, startAt: 0, elapsed: elapsed(g.timer, ctx.api.now()) } });
    }),

    hit: () => once(async () => {
      const g = ctx.game();
      const text = hg().current?.begriff;
      if (!text || !['play', 'over'].includes(g.step)) return;
      await ctx.addRoundPoints(g.team, 1);
      lastUndo = { team: g.team, text };
      await ctx.updateGame({ guessed: [...(g.guessed || []), text], hit: { at: ctx.api.TS } });
      if (g.step === 'play') await nextTerm(); else await ctx.updateHostGame({ current: null });
    }),

    skip: () => once(async () => {
      const g = ctx.game();
      if (g.step !== 'play') return;
      await ctx.updateGame({ skipped: (g.skipped || 0) + 1, skip: { at: ctx.api.TS } });
      await nextTerm();
    }),

    undoHit: () => once(async () => {
      const g = ctx.game();
      if (!lastUndo || !(g.guessed || []).length) return;
      const u = lastUndo;
      lastUndo = null;
      await ctx.addRoundPoints(u.team, -1);
      await ctx.updateGame({ guessed: (g.guessed || []).slice(0, -1) });
      toast(`„${u.text}“ zurückgenommen (−1).`, 'ok');
    }),

    endTurn: () => once(async () => {
      if (!(await confirmDialog('Zug beenden?', 'Die Uhr stoppt, die Person ist fertig.', 'Beenden'))) return;
      await endTurn(ctx.game());
    }),

    extraRound: () => once(async () => {
      const g = ctx.game();
      await ctx.updateGame({ rounds: (g.rounds || 2) + 1 });
    }),
  });

  // Begriff nur zeigen, solange der Finger drauf ist
  box.addEventListener('pointerdown', (e) => {
    const card = e.target.closest('.pm-term');
    if (!card) return;
    e.preventDefault();
    card.classList.add('is-open');
  });
  const close = () => box.querySelector('.pm-term.is-open')?.classList.remove('is-open');
  window.addEventListener('pointerup', close);
  window.addEventListener('pointercancel', close);
  box.addEventListener('contextmenu', (e) => { if (e.target.closest('.pm-term')) e.preventDefault(); });

  const draw = () => {
    const g = ctx.game();
    if (!g.id) return;
    const dis = g.phase === 'result' ? 'disabled' : '';
    const total = totalTurns(g);
    const termsLeft = (hg().terms || []).length - ((hg().termIdx ?? -1) + 1);
    const t = g.timer || {};
    const team = ctx.team(g.team);
    const color = ctx.teamColor(g.team);
    const cur = hg().current;
    const current = cur?.begriff || null;
    const k = kat(cur?.kategorie);
    const isOpen = !!box.querySelector('.pm-term.is-open');

    const termCard = (hint) => `
      ${k ? `<div class="pm-h-kat">${k.icon} ${esc(k.label)} <span class="muted small">(steht auf dem TV)</span></div>` : ''}
      <div class="pm-term ${isOpen ? 'is-open' : ''}" role="button" aria-label="Gedrückt halten zum Anzeigen">
        <div class="pm-term-back">🤫 ${esc(hint)}</div>
        <div class="pm-term-front">${k ? `<span class="pm-term-kat">${k.icon} ${esc(k.label)}</span>` : ''}${current ? esc(current) : '– keine Begriffe mehr –'}</div>
      </div>`;
    const guessedList = (g.guessed || []).length
      ? `<p class="small">✓ Erraten: ${(g.guessed || []).map((x) => `<b>${esc(x)}</b>`).join(', ')}${g.skipped ? ` · ⏭ ${g.skipped} übersprungen` : ''}</p>`
      : g.skipped ? `<p class="small muted">⏭ ${g.skipped} übersprungen</p>` : '';

    // ---- Zwischen den Zügen ----
    if (g.step === 'idle' || g.step === 'over') {
      const nextN = g.step === 'idle' ? 0 : (g.turn || 0) + 1;
      const p = nextN < total ? plan(nextN) : null;
      const doneAll = !p;
      patch(box, `<div class="panel h-card">
        ${g.step === 'over' ? `
          <div class="pm-h-result" style="--team:${color}">
            ⏱ Zeit um – <b>${esc(name(g.actor))}</b> (${esc(team?.name || '')}): <b>${(g.guessed || []).length}</b> erraten
            ${guessedList}
            ${current && (g.guessed || []).slice(-1)[0] !== current ? `<button class="btn btn-sm btn-green" data-action="hit" ${dis}>✓ „${esc(current)}“ doch noch erraten</button>` : ''}
            ${lastUndo ? '<button class="btn btn-sm btn-dark" data-action="undoHit">↩ Letztes Erraten zurück</button>' : ''}
          </div>` : '<p class="pm-h-intro">Jedes Team ist zweimal dran, jeweils 2 Minuten. Die Begriffe siehst nur du.</p>'}
        ${doneAll ? `
          <p class="pm-h-done">🏁 Alle Runden gespielt. Jetzt unten „Spiel beenden &amp; werten“ – oder:</p>
          <button class="btn btn-dark" data-action="extraRound" ${dis}>＋ Zusatzrunde</button>` : `
          <div class="label muted">Als Nächstes · Zug ${nextN + 1} von ${total} · Runde ${p.round + 1}</div>
          <div class="pm-h-next" style="--team:${ctx.teamColor(p.team)}">
            <span class="pm-dot"></span>${esc(ctx.team(p.team)?.name || '')}
          </div>
          <div class="pm-h-actors">
            ${ctx.players(p.team).map((pl) => `<button class="btn ${pl.uid === p.actor ? 'btn-green' : 'btn-dark'}" data-action="ready" data-uid="${pl.uid}" ${dis}>
              ${ctx.face(pl.uid, null, 'face-sm')} ${esc(pl.name)}${pl.uid === p.actor ? ' ▶' : ''}</button>`).join('')}
          </div>
          <p class="muted small">Tipp auf die Person, die darstellt (vorgeschlagen: grün). Noch ${termsLeft} ${termsLeft === 1 ? 'Begriff' : 'Begriffe'}${g.contentSource === 'beispiel' ? ' (Beispielbegriffe)' : ''}.</p>`}
      </div>`);
      return;
    }

    // ---- Bereit / läuft ----
    const ms = left(t);
    patch(box, `<div class="panel h-card">
      <div class="label muted">Zug ${(g.turn || 0) + 1} von ${total} · Runde ${(g.round || 0) + 1}</div>
      <div class="pm-h-who" style="--team:${color}">${ctx.face(g.actor, null, 'face-lg')}
        <div><b>${esc(name(g.actor))}</b><div class="small"><span class="pm-dot"></span>${esc(team?.name || '')}</div></div>
        <span class="pm-h-clock ${t.running ? 'is-running' : ''} ${ms <= 10000 ? 'is-last' : ''}">${fmt(ms)}</span>
      </div>
      ${g.step === 'ready' ? `
        ${termCard('Gedrückt halten – Begriff der Person zeigen')}
        <div class="pm-h-actors">
          <span class="muted small">Andere Person:</span>
          ${ctx.players(g.team).filter((pl) => pl.uid !== g.actor).map((pl) => `<button class="btn btn-sm btn-dark" data-action="actor" data-uid="${pl.uid}" ${dis}>${esc(pl.name)}</button>`).join('')}
        </div>
        <button class="btn btn-lg btn-block btn-green" data-action="start" ${dis}>▶ 2:00 starten</button>` : `
        ${termCard('Gedrückt halten zum Anzeigen')}
        <div class="pm-h-btns">
          <button class="btn btn-lg btn-green" data-action="hit" ${dis || (current ? '' : 'disabled')}>✓ Erraten</button>
          <button class="btn btn-lg btn-dark" data-action="skip" ${dis || (current ? '' : 'disabled')}>⏭ Überspringen</button>
        </div>
        ${guessedList}
        <div class="h-actions">
          ${t.running ? `<button class="btn btn-sm btn-dark" data-action="pause" ${dis}>⏸ Pause</button>` : `<button class="btn btn-sm btn-green" data-action="start" ${dis}>▶ Weiter</button>`}
          ${lastUndo ? '<button class="btn btn-sm btn-dark" data-action="undoHit">↩ Letztes Erraten zurück</button>' : ''}
          <button class="btn btn-sm btn-dark" data-action="endTurn" ${dis}>⏹ Zug beenden</button>
        </div>`}
    </div>`);
  };

  const unsub = ctx.subscribe(draw);
  const iv = setInterval(() => {
    const g = ctx.game();
    if (g.step !== 'play' || !g.timer?.running) return;
    if (left(g.timer) <= 0 && !busy) once(() => endTurn(g));
    else draw();
  }, 200);
  return () => {
    unsub();
    clearInterval(iv);
    window.removeEventListener('pointerup', close);
    window.removeEventListener('pointercancel', close);
  };
}

/* =====================================================================
   Funkstille – Moderation
   Welches Team ist dran → Bereit (Begriff gedrückt halten & zeigen)
   → 2:00 starten → ✓ Erraten / ⏭ Überspringen → Zeit um → nächstes Team.
   Personenwechsel (regelt das Team selbst, die Moderation sagt es an):
   Korken nach 3 Begriffen, Pantomime nach jedem Treffer (siehe MODI).
   ===================================================================== */

import { TURN_MS, NEANDERTAL, kat, modus } from './index.js';
import { elapsed, fmt } from '../../js/core/live-game.js';

export default function mount(el, ctx) {
  const { esc, patch, onAction, toast, confirmDialog } = ctx.ui;
  el.innerHTML = '<div class="pm-host"></div>';
  const box = el.firstElementChild;
  let busy = false;
  let lastUndo = null;          // { team, text } – letztes Erraten

  const hg = () => ctx.hostGame();
  const teams = () => {
    const tb = ctx.game().tiebreakTeams;
    return ctx.teams().filter((t) => (!tb || tb[t.id]) && ctx.players(t.id).length);
  };
  /** Welches Team ist im Zug n dran? */
  function plan(n) {
    const ts = teams();
    if (!ts.length) return null;
    return { round: Math.floor(n / ts.length), team: ts[n % ts.length].id };
  }
  const totalTurns = (g) => (g.rounds || 3) * teams().length;
  const left = (t) => (t?.limit || TURN_MS) - elapsed(t, ctx.api.now());

  async function once(fn) {
    if (busy) return;
    // Sicherung: Kommt vom Server keine Bestätigung (WLAN weg), Sperre nach 8 s wieder lösen
    const mine = {};
    busy = mine;
    const guard = setTimeout(() => {
      if (busy !== mine) return;
      busy = false;
      toast('Keine Antwort vom Server – Verbindung prüfen, dann nochmal tippen.', 'bad');
    }, 8000);
    try { await fn(); } catch (e) { console.error(e); toast(e.message || 'Das ging schief.', 'bad'); } finally { clearTimeout(guard); if (busy === mine) busy = false; }
  }

  /** Topf für die Runde: Pantomime-Runde → Pantomime-Topf, sonst Korken-Topf.
   *  Ist der passende Topf leer/aufgebraucht, hilft der andere aus. */
  function pool(round) {
    const h = hg();
    const pm = { list: h.pmTerms || [], key: 'pmIdx', idx: h.pmIdx ?? -1 };
    const ko = { list: h.terms || [], key: 'termIdx', idx: h.termIdx ?? -1 };
    const [first, second] = modus(round).id === 'pantomime' ? [pm, ko] : [ko, pm];
    return first.idx + 1 < first.list.length || second.idx + 1 >= second.list.length ? first : second;
  }
  const termsLeftFor = (round) => { const p = pool(round); return Math.max(0, p.list.length - (p.idx + 1)); };

  /** Nächsten Begriff ziehen (nur in hostOnly). */
  async function nextTerm(round = ctx.game().round) {
    const p = pool(round);
    const idx = p.idx + 1;
    const raw = p.list[idx] ?? null;
    const current = raw && typeof raw === 'object' ? raw : raw ? { begriff: String(raw), kategorie: '' } : null;
    await ctx.updateHostGame({ [p.key]: Math.min(idx, p.list.length), current });
    await ctx.updateGame({ kategorie: current?.kategorie || null });
    if (!current) toast('Keine Begriffe mehr übrig!', 'bad');
    return current;
  }

  /** Zählt einen Begriff der aktuellen Person; true = jetzt ist die nächste Person dran. */
  function countTerm(g, isHit) {
    const m = modus(g.round);
    if (!isHit && !m.skipCounts) return { personCount: g.personCount || 0, next: false };
    const n = (g.personCount || 0) + 1;
    return n >= (m.perPerson || 1) ? { personCount: 0, next: true } : { personCount: n, next: false };
  }

  async function endTurn(g) {
    await ctx.updateGame({
      step: 'over',
      timer: { ...g.timer, running: false, startAt: 0, elapsed: Math.min(elapsed(g.timer, ctx.api.now()), g.timer?.limit || TURN_MS) },
    });
  }

  onAction(box, {
    ready: () => once(async () => {
      const g = ctx.game();
      const p = plan(g.step === 'idle' ? 0 : (g.turn || 0) + 1);
      if (!p) return toast('Keine Teams mit Mitspielern.', 'bad');
      lastUndo = null;
      await nextTerm(p.round);
      await ctx.updateGame({
        step: 'ready', turn: g.step === 'idle' ? 0 : (g.turn || 0) + 1,
        team: p.team, round: p.round,
        timer: { running: false, startAt: 0, elapsed: 0, limit: modus(p.round).ms || TURN_MS },
        guessed: null, skipped: 0, fouls: 0, hit: null, skip: null, personCount: 0,
      });
    }),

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
      const c = g.step === 'play' ? countTerm(g, true) : { personCount: g.personCount || 0, next: false };
      await ctx.updateGame({ guessed: [...(g.guessed || []), text], personCount: c.personCount, hit: { at: ctx.api.TS, next: c.next } });
      if (g.step === 'play') await nextTerm(); else await ctx.updateHostGame({ current: null });
    }),

    skip: () => once(async () => {
      const g = ctx.game();
      if (g.step !== 'play') return;
      const c = countTerm(g, false);
      await ctx.updateGame({ skipped: (g.skipped || 0) + 1, personCount: c.personCount, skip: { at: ctx.api.TS, next: c.next } });
      await nextTerm();
    }),

    // Neandertal: mehrsilbiges Wort gefallen → Begriff verloren (zählt wie Überspringen)
    foul: () => once(async () => {
      const g = ctx.game();
      if (g.step !== 'play' || !modus(g.round).foul) return;
      const c = countTerm(g, false);
      await ctx.updateGame({ skipped: (g.skipped || 0) + 1, fouls: (g.fouls || 0) + 1, personCount: c.personCount, skip: { at: ctx.api.TS, next: c.next, foul: true } });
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

    // Rückfrage vor der Sperre – sonst zählt die Bedenkzeit zur 8-s-Sicherung
    endTurn: async () => {
      if (!(await confirmDialog('Zug beenden?', 'Die Uhr stoppt, das Team ist fertig.', 'Beenden'))) return;
      await once(() => endTurn(ctx.game()));
    },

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
    const nextRound = g.step === 'idle' ? 0 : (plan((g.turn || 0) + 1)?.round ?? g.round);
    const termsLeft = termsLeftFor(nextRound);
    const t = g.timer || {};
    const team = ctx.team(g.team);
    const color = ctx.teamColor(g.team);
    const cur = hg().current;
    const current = cur?.begriff || null;
    const k = kat(cur?.kategorie);
    const isOpen = !!box.querySelector('.pm-term.is-open');
    const m = modus(g.round);
    const per = m.perPerson || 1;
    const pc = g.personCount || 0;
    const lastOfPerson = pc + 1 >= per;
    const whoLine = per > 1
      ? (pc === 0 && ((g.guessed || []).length || g.skipped) ? `🔄 Spielerwechsel – ${m.ready} Begriff 1 von ${per}` : `Begriff ${pc + 1} von ${per} für diese Person`)
      : (g.guessed || []).length ? `🔄 ${(g.guessed || []).length} erraten – Spielerwechsel!` : 'Erste Person holt sich den Begriff';

    // Großer Hinweis „Spielerwechsel!“ – 4 s nach dem Treffer/Überspringen, das den Wechsel auslöst
    const switchNow = g.step === 'play' && [g.hit, g.skip].some((x) => x?.next && typeof x.at === 'number' && ctx.api.now() - x.at < 4000);
    const termCard = (hint) => `
      ${k ? `<div class="pm-h-kat">${k.icon} ${esc(k.label)} <span class="muted small">(steht auf dem TV)</span></div>` : ''}
      <div class="pm-term ${isOpen ? 'is-open' : ''}" role="button" aria-label="Gedrückt halten zum Anzeigen">
        <div class="pm-term-back">👆 ${esc(hint)}</div>
        <div class="pm-term-front">${k ? `<span class="pm-term-kat">${k.icon} ${esc(k.label)}</span>` : ''}${current ? esc(current) : '– keine Begriffe mehr –'}</div>
      </div>`;
    const guessedList = (g.guessed || []).length
      ? `<p class="small">✓ Erraten: ${(g.guessed || []).map((x) => `<b>${esc(x)}</b>`).join(', ')}${g.skipped ? ` · ⏭ ${g.skipped} übersprungen` : ''}${g.fouls ? ` (davon ❌ ${g.fouls} Regelverstoß)` : ''}</p>`
      : g.skipped ? `<p class="small muted">⏭ ${g.skipped} übersprungen${g.fouls ? ` (davon ❌ ${g.fouls} Regelverstoß)` : ''}</p>` : '';

    // ---- Zwischen den Zügen ----
    if (g.step === 'idle' || g.step === 'over') {
      const nextN = g.step === 'idle' ? 0 : (g.turn || 0) + 1;
      const p = nextN < total ? plan(nextN) : null;
      const doneAll = !p;
      patch(box, `<div class="panel h-card">
        ${g.step === 'over' ? `
          <div class="pm-h-result" style="--team:${color}">
            ⏱ Zeit um – <b>${esc(team?.name || '')}</b>: <b>${(g.guessed || []).length}</b> erraten
            ${guessedList}
            ${current && (g.guessed || []).slice(-1)[0] !== current ? `<button class="btn btn-sm btn-green" data-action="hit" ${dis}>✓ „${esc(current)}“ doch noch erraten</button>` : ''}
            ${lastUndo ? '<button class="btn btn-sm btn-dark" data-action="undoHit">↩ Letztes Erraten zurück</button>' : ''}
          </div>` : `<p class="pm-h-intro">Jedes Team ist ${g.rounds || 3}× dran, jeweils 3 Minuten. Runde 1: 🤫 Pantomime (nach jedem Treffer die nächste Person). Runde 2: 🍾 Korken (nur Worte).${NEANDERTAL ? ' Runde 3: 🦴 Neandertal (nur einsilbige Wörter, sonst ❌ Regelverstoß).' : ''} Bei Korken${NEANDERTAL ? ' und Neandertal' : ''} erklärt jede Person 3 Begriffe am Stück. Die Begriffe siehst nur du.</p>`}
        ${doneAll ? `
          <p class="pm-h-done">🏁 Alle Runden gespielt. Jetzt „Spiel beenden &amp; werten“ – oder „＋ Zusatzrunde“.</p>` : `
          <div class="label muted">Als Nächstes · Zug ${nextN + 1} von ${total} · Runde ${p.round + 1}</div>
          <div class="pm-h-next" style="--team:${ctx.teamColor(p.team)}">
            <span class="pm-dot"></span>${esc(ctx.team(p.team)?.name || '')}
          </div>
          <div class="pm-h-mode"><b>${modus(p.round).icon} ${esc(modus(p.round).label)}</b> – ${esc(modus(p.round).rule)}</div>
          <button class="btn btn-lg btn-block btn-green" data-action="ready" ${dis}>▶ Am Zug: ${esc(ctx.team(p.team)?.name || '')}</button>
          <p class="muted small">Noch ${termsLeft} ${termsLeft === 1 ? 'Begriff' : 'Begriffe'}${g.contentSource === 'beispiel' ? ' (Beispielbegriffe)' : ''}.</p>`}
      </div>`);
      return;
    }

    // ---- Bereit / läuft ----
    const ms = left(t);
    patch(box, `<div class="panel h-card">
      <div class="label muted">Zug ${(g.turn || 0) + 1} von ${total} · Runde ${(g.round || 0) + 1} · ${modus(g.round).icon} ${esc(modus(g.round).label)}</div>
      <div class="pm-h-who" style="--team:${color}">
        <div><b><span class="pm-dot"></span>${esc(team?.name || '')}</b>
          <div class="small muted pm-h-person">${esc(g.step === 'ready' && per > 1 ? `Erste Person – ${m.ready} Sie erklärt ${per} Begriffe am Stück.` : whoLine)}</div></div>
        <span class="pm-h-clock ${t.running ? 'is-running' : ''} ${ms <= 10000 ? 'is-last' : ''}">${fmt(ms)}</span>
      </div>
      ${switchNow ? `<div class="pm-h-switch">🔄 Spielerwechsel!<small>${esc(m.switchHint)}</small></div>` : ''}
      ${g.step === 'ready' ? `
        ${termCard('Gedrückt halten – Begriff der ersten Person zeigen')}
        <button class="btn btn-lg btn-block btn-green" data-action="start" ${dis}>▶ 2:00 starten</button>` : `
        ${termCard('Gedrückt halten – Begriff der Person zeigen')}
        <div class="pm-h-btns">
          <button class="btn btn-lg btn-green" data-action="hit" ${dis || (current ? '' : 'disabled')}>✓ Erraten → ${lastOfPerson ? 'nächste Person' : 'nächster Begriff'}</button>
          <button class="btn btn-lg btn-dark" data-action="skip" ${dis || (current ? '' : 'disabled')}>⏭ Überspringen${m.skipCounts && lastOfPerson ? ' → nächste Person' : ''}</button>
          ${m.foul ? `<button class="btn btn-lg btn-red pm-h-foul" data-action="foul" ${dis || (current ? '' : 'disabled')}>❌ Regelverstoß${lastOfPerson ? ' → nächste Person' : ''}</button>` : ''}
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

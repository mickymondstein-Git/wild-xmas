/* =====================================================================
   Grauzone – Moderation
   ▶ Nächster Zug (Paar + Zahl werden gezogen, die Person bekommt die Zahl
   aufs Handy; passt das Paar nicht: 🔄 Anderes Paar) → Tipp des Teams eintippen (1–10) → Einschätzung des
   Gegners (zu hoch / genau / zu niedrig) → 🎬 Auflösen (Punkte werden
   verbucht) → nächster Zug (das andere Team).
   ===================================================================== */

import { drawNumber, guessPoints, callRight, CALLS } from './index.js';

export default function mount(el, ctx) {
  const { esc, patch, onAction, toast } = ctx.ui;
  el.innerHTML = '<div class="gz-host"></div>';
  const box = el.firstElementChild;
  let busy = false;
  let showNum = false;

  const hg = () => ctx.hostGame();
  const teams = () => {
    const tb = ctx.game().tiebreakTeams;
    return ctx.teams().filter((t) => (!tb || tb[t.id]) && ctx.players(t.id).length);
  };
  /** Wer ist im Zug n dran? Team reihum, im Team die Person reihum. */
  function plan(n) {
    const ts = teams();
    if (!ts.length) return null;
    const team = ts[n % ts.length];
    const ps = ctx.players(team.id);
    const k = Math.floor(n / ts.length);
    return {
      round: k, team: team.id,
      counter: ts.length > 1 ? ts[(n + 1) % ts.length].id : null,
      giver: ps.length ? ps[k % ps.length].uid : null,
    };
  }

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

  onAction(box, {
    next: () => once(async () => {
      const g = ctx.game();
      const n = g.step === 'idle' ? 0 : (g.turn || 0) + 1;
      const p = plan(n);
      if (!p) return toast('Keine Teams mit Mitspielern.', 'bad');
      const pairs = hg().pairs || [];
      const pIdx = (hg().pIdx ?? -1) + 1;
      const pair = pairs[pIdx];
      if (!pair) return toast('Keine Gegensatzpaare mehr übrig. Jetzt „Spiel beenden & werten“.', 'bad');
      const zahl = drawNumber();
      showNum = false;
      if (g.giver && g.giver !== p.giver) await ctx.setPrivate(g.giver, null);
      if (p.giver) await ctx.setPrivate(p.giver, { gz: { zahl, turn: n, links: pair.links, rechts: pair.rechts } });
      await ctx.updateHostGame({ pIdx, target: zahl });
      await ctx.updateGame({
        step: 'clue', turn: n, round: p.round, team: p.team, counterTeam: p.counter, giver: p.giver,
        links: pair.links, rechts: pair.rechts, guess: null, call: null, target: null, award: null, clueAt: ctx.api.TS,
      });
    }),
    // Paar passt nicht? Neues Paar und neue Zahl für dieselbe Person – solange noch kein Tipp steht
    swap: () => once(async () => {
      const g = ctx.game();
      if (g.step !== 'clue' || g.guess) return;
      const pIdx = (hg().pIdx ?? -1) + 1;
      const pair = (hg().pairs || [])[pIdx];
      if (!pair) return toast('Keine Gegensatzpaare mehr übrig.', 'bad');
      const zahl = drawNumber();
      showNum = false;
      if (g.giver) await ctx.setPrivate(g.giver, { gz: { zahl, turn: g.turn, links: pair.links, rechts: pair.rechts } });
      await ctx.updateHostGame({ pIdx, target: zahl });
      await ctx.updateGame({ links: pair.links, rechts: pair.rechts, guess: null, call: null, clueAt: ctx.api.TS });
    }),
    guess: (d) => once(() => ctx.updateGame({ guess: Number(d.n) })),
    call: (d) => once(() => ctx.updateGame({ call: ctx.game().call === d.c ? null : d.c })),
    peek: () => { showNum = !showNum; draw(); },
    reveal: () => once(async () => {
      const g = ctx.game();
      const target = hg().target;
      if (g.step !== 'clue' || !g.guess || !target) return;
      const award = {};
      award[g.team] = guessPoints(g.guess, target);
      if (g.counterTeam && g.call) award[g.counterTeam] = callRight(g.call, g.guess, target) ? 1 : 0;
      await ctx.updateGame({ step: 'reveal', target, award, revealAt: ctx.api.TS });
      for (const [t, pts] of Object.entries(award)) if (pts) await ctx.addRoundPoints(t, pts);
    }),
  });

  function draw() {
    const g = ctx.game();
    if (!g.id) return;
    const dis = g.phase === 'result' ? 'disabled' : '';
    const left = (hg().pairs || []).length - ((hg().pIdx ?? -1) + 1);
    const nextN = g.step === 'idle' ? 0 : (g.turn || 0) + 1;
    const p = plan(nextN);
    const nextBtn = p ? `<button class="btn btn-lg btn-block btn-green" data-action="next" ${dis || (left ? '' : 'disabled')}>
        ▶ ${g.step === 'idle' ? 'Erster Zug' : 'Nächster Zug'}: ${esc(ctx.team(p.team)?.name || '')}</button>
      <p class="muted small">${p.giver ? `Die Zahl bekommt: <b>${esc(ctx.player(p.giver)?.name || '')}</b> · ` : ''}noch ${left} ${left === 1 ? 'Paar' : 'Paare'}${g.contentSource === 'beispiel' ? ' (Beispiele)' : ''}.</p>` : '';

    if (g.step === 'idle') {
      patch(box, `<div class="panel h-card">
        <p>Die Teams sind abwechselnd dran. Eine Person bekommt geheim eine Zahl (1–10) aufs Handy und nennt laut einen Begriff, der auf der Skala an diese Stelle passt.
          Das Team tippt die Zahl, das andere Team schätzt: <b>zu hoch, genau oder zu niedrig</b>.</p>
        <p class="small muted">Punkte: genau 3 · 1 daneben 2 · 2 daneben 1 · richtige Einschätzung des Gegners 1.</p>
        ${nextBtn}</div>`);
      return;
    }

    const team = ctx.team(g.team);
    const counter = g.counterTeam ? ctx.team(g.counterTeam) : null;
    const head = `<div class="label muted">Zug ${(g.turn || 0) + 1} · Runde ${(g.round || 0) + 1}</div>
      <div class="gz-h-pair"><span>1 · ${esc(g.links || '')}</span><span>${esc(g.rechts || '')} · 10</span></div>
      <div class="gz-h-who" style="--team:${ctx.teamColor(g.team)}"><span class="gz-dot"></span><b>${esc(team?.name || '')}</b>
        · Begriff von <b>${esc(ctx.player(g.giver)?.name || '–')}</b></div>`;

    if (g.step === 'clue') {
      const target = hg().target;
      patch(box, `<div class="panel h-card">${head}
        <button class="btn btn-sm btn-dark gz-h-peek" data-action="peek">${showNum ? `🔢 Zahl: <b>${target}</b> (nur du)` : '👁 Zahl ansehen (nur du)'}</button>
        <button class="btn btn-sm btn-dark" data-action="swap" ${dis || (g.guess || !left ? 'disabled' : '')} title="Neues Paar und neue Zahl">🔄 Anderes Paar</button>
        <div class="label muted gz-h-step">1 · Tipp von ${esc(team?.name || '')}</div>
        <div class="gz-h-nums">${Array.from({ length: 10 }, (_, i) => i + 1).map((n) => `
          <button class="gz-h-num ${g.guess === n ? 'is-on' : ''}" style="--team:${ctx.teamColor(g.team)}" data-action="guess" data-n="${n}" ${dis}>${n}</button>`).join('')}</div>
        ${counter ? `
          <div class="label muted gz-h-step">2 · Einschätzung von ${esc(counter.name)}</div>
          <div class="gz-h-calls">${['tiefer', 'genau', 'hoeher'].map((c) => `
            <button class="btn ${g.call === c ? 'btn-green' : 'btn-dark'}" data-action="call" data-c="${c}" ${dis || (g.guess ? '' : 'disabled')}>${CALLS[c].arrow} ${CALLS[c].label}</button>`).join('')}</div>` : ''}
        <button class="btn btn-lg btn-block ${g.guess ? 'btn-green' : 'btn-dark'}" data-action="reveal" ${dis || (g.guess ? '' : 'disabled')}>🎬 Auflösen</button>
        ${g.guess && counter && !g.call ? '<p class="small muted">Ohne Einschätzung bekommt das andere Team keinen Punkt.</p>' : ''}
      </div>`);
      return;
    }

    // ---- aufgelöst ----
    const award = g.award || {};
    patch(box, `<div class="panel h-card">${head}
      <div class="gz-h-result">Zahl <b>${g.target}</b> · Tipp <b>${g.guess}</b>${g.call ? ` · Einschätzung: ${CALLS[g.call].label}` : ''}</div>
      <div class="gz-h-award">${Object.entries(award).map(([t, pts]) => `<span style="--team:${ctx.teamColor(t)}"><span class="gz-dot"></span>${esc(ctx.team(t)?.name || '')} <b>+${pts}</b></span>`).join('')}</div>
      ${nextBtn || '<p class="small muted">Alle Runden gespielt? Dann „Spiel beenden & werten“ – oder ＋ Zusatzrunde.</p>'}
    </div>`);
  }

  const unsub = ctx.subscribe(draw);
  draw();
  return () => unsub();
}

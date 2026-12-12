/* =====================================================================
   Gleich gedacht – Handy
   Frage lesen, geheim eine Antwort tippen (bis zum Aufdecken änderbar).
   Danach: eigene Antwort und wie viele aus dem Team gleich gedacht haben.
   ===================================================================== */

import { MAX_LEN } from './index.js';

export default function mount(el, ctx) {
  const { esc, patch, vibrate, toast } = ctx.ui;
  el.innerHTML = '<div class="gg-player"></div>';
  const box = el.firstElementChild;
  let shownQ = null;          // für welche Frage das Eingabefeld gebaut ist
  let editing = false;

  box.addEventListener('submit', async (e) => {
    e.preventDefault();
    e.stopPropagation();          // sonst greift das Beitritts-Formular der Handy-Seite
    const inp = box.querySelector('.gg-p-input');
    const text = inp.value.trim().slice(0, MAX_LEN);
    if (!text) { inp.focus(); return; }
    const g = ctx.game();
    try {
      await ctx.api.set(ctx.gamePath(`inputs/${ctx.uid}`), { text, q: g.qNo });
      editing = false;
      inp.blur();
      vibrate(40);
    } catch (err) {
      toast('Ging nicht – ist die Frage schon geschlossen?', 'bad');
    }
  });
  box.addEventListener('click', (e) => {
    if (e.target.closest('.gg-p-change')) { editing = true; shownQ = null; render(); }
  });

  function render() {
    const s = ctx.state;
    const g = s.game;
    const me = ctx.me();
    if (!g || !me) return;
    const mine = g.inputs?.[ctx.uid]?.q === g.qNo ? g.inputs[ctx.uid].text : '';

    if (g.phase === 'result') { shownQ = null; patch(box, '<div class="gg-p-status">🏁 Spiel vorbei</div><p class="gg-p-hint">Geduld, gleich geht’s weiter!</p>'); return; }
    if (g.tiebreakTeams && !g.tiebreakTeams[me.teamId]) { shownQ = null; patch(box, '<div class="gg-p-status">⚡ Tiebreak</div><p class="gg-p-hint">Jetzt spielen nur die Teams mit Gleichstand.</p>'); return; }
    if (g.step === 'idle') { shownQ = null; patch(box, '<div class="gg-p-status">🧠 Gleich geht’s los …</div><p class="gg-p-hint">Gleich kommt eine Frage. Tippe, was dein Team wohl auch tippt!</p>'); return; }

    if (g.step === 'answer') {
      if (mine && !editing) {
        shownQ = null;
        patch(box, `<div class="gg-p-status">✔ Abgegeben</div>
          <p class="gg-p-q">${esc(g.question || '')}</p>
          <div class="gg-p-mine">${esc(mine)}</div>
          <button class="btn btn-dark gg-p-change">✏️ Ändern</button>
          <p class="gg-p-hint">Nicht verraten! 🤐 Warte, bis aufgedeckt wird.</p>`);
        return;
      }
      if (shownQ === g.qNo) return;        // Eingabefeld nicht neu bauen, während getippt wird
      shownQ = g.qNo;
      box.innerHTML = `<div class="gg-p-status">🧠 Frage ${g.qNo}</div>
        <p class="gg-p-q">${esc(g.question || '')}</p>
        <form class="gg-p-form" autocomplete="off">
          <input class="field gg-p-input" maxlength="${MAX_LEN}" placeholder="Deine Antwort …" value="${esc(mine)}" enterkeyhint="send">
          <button class="btn btn-lg btn-block btn-green" type="submit">Abschicken</button>
        </form>
        <p class="gg-p-hint">Geheim tippen! Punkte gibt’s, wenn jemand aus deinem Team dasselbe schreibt.</p>`;
      if (!mine) vibrate([60, 40, 60]);
      return;
    }

    // Eingabe geschlossen – wird aufgedeckt
    shownQ = null;
    editing = false;
    const grp = (g.groups?.[me.teamId] || []).find((x) => x.includes(ctx.uid));
    if (mine && grp && !grp.some((u) => g.shown?.[u])) {
      patch(box, `<div class="gg-p-status">🥁 Gleich wird aufgedeckt …</div>
        <div class="gg-p-mine">${esc(mine)}</div>
        <p class="gg-p-hint">Hat noch jemand aus deinem Team das getippt? Schau auf den Fernseher!</p>`);
      return;
    }
    const n = grp ? grp.length : 0;
    const pts = Number(g.pts?.[me.teamId]) || 0;
    patch(box, `<div class="gg-p-status">${!mine ? '😶 Keine Antwort' : n >= 2 ? `🎉 Gleich gedacht! (${n}×)` : '🙃 Nur du …'}</div>
      ${mine ? `<div class="gg-p-mine">${esc(mine)}</div>` : ''}
      <p class="gg-p-hint">Dein Team hat bisher <b>${pts} ${pts === 1 ? 'Punkt' : 'Punkte'}</b> für diese Frage. Schau auf den Fernseher!</p>`);
  }

  const unsub = ctx.subscribe(render);
  render();
  return () => unsub();
}

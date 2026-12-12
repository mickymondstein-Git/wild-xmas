/* =====================================================================
   Doppelt hält schlechter – Handy
   Kategorie lesen, geheim EINEN Begriff tippen (bis zum Schließen änderbar),
   Uhr läuft mit. Danach: zählt mein Begriff, war er doppelt oder falsch?
   ===================================================================== */

import { MAX_LEN, ANSWER_MS, judge } from './index.js';
import { elapsed } from '../../js/core/live-game.js';

export default function mount(el, ctx) {
  const { esc, patch, vibrate, toast } = ctx.ui;
  el.innerHTML = '<div class="dn-player"></div>';
  const box = el.firstElementChild;
  let shownQ = null;          // für welche Runde das Eingabefeld gebaut ist
  let editing = false;

  box.addEventListener('submit', async (e) => {
    e.preventDefault();
    e.stopPropagation();          // sonst greift das Beitritts-Formular der Handy-Seite
    const inp = box.querySelector('.dn-p-input');
    const text = inp.value.trim().slice(0, MAX_LEN);
    if (!text) { inp.focus(); return; }
    const g = ctx.game();
    try {
      await ctx.api.set(ctx.gamePath(`inputs/${ctx.uid}`), { text, q: g.qNo });
      editing = false;
      inp.blur();
      vibrate(40);
    } catch (err) {
      toast('Ging nicht – ist die Zeit schon um?', 'bad');
    }
  });
  box.addEventListener('click', (e) => {
    if (e.target.closest('.dn-p-change')) { editing = true; shownQ = null; render(); }
  });

  const tick = () => {
    const c = box.querySelector('.dn-p-clock');
    const g = ctx.game();
    if (!c || g.step !== 'answer') return;
    const ms = Math.max(0, (g.timer?.limit || ANSWER_MS) - elapsed(g.timer, ctx.api.now()));
    c.textContent = ms > 0 ? `⏱ noch ${Math.ceil(ms / 1000)} s` : '⏱ Zeit um!';
    c.classList.toggle('is-last', ms <= 10000);
  };

  function render() {
    const s = ctx.state;
    const g = s.game;
    const me = ctx.me();
    if (!g || !me) return;
    const mine = g.inputs?.[ctx.uid]?.q === g.qNo ? g.inputs[ctx.uid].text : '';

    if (g.phase === 'result') { shownQ = null; patch(box, '<div class="dn-p-status">🏁 Spiel vorbei</div><p class="dn-p-hint">Geduld, gleich geht’s weiter!</p>'); return; }
    if (g.tiebreakTeams && !g.tiebreakTeams[me.teamId]) { shownQ = null; patch(box, '<div class="dn-p-status">⚡ Tiebreak</div><p class="dn-p-hint">Jetzt spielen nur die Teams mit Gleichstand.</p>'); return; }
    if (g.step === 'idle') { shownQ = null; patch(box, '<div class="dn-p-status">🧩 Gleich geht’s los …</div><p class="dn-p-hint">Gleich kommt eine Kategorie. Tippe einen Begriff, den sonst keiner aus deinem Team nimmt!</p>'); return; }

    if (g.step === 'answer') {
      if (mine && !editing) {
        shownQ = null;
        patch(box, `<div class="dn-p-status">✔ Abgegeben</div>
          <p class="dn-p-q">${esc(g.question || '')}</p>
          <div class="dn-p-mine">${esc(mine)}</div>
          <div class="dn-p-clock"></div>
          <button class="btn btn-dark dn-p-change">✏️ Ändern</button>
          <p class="dn-p-hint">Nicht verraten! 🤐</p>`);
        tick();
        return;
      }
      if (shownQ === g.qNo) return;        // Eingabefeld nicht neu bauen, während getippt wird
      shownQ = g.qNo;
      box.innerHTML = `<div class="dn-p-status">🧩 Runde ${g.qNo}</div>
        <p class="dn-p-q">${esc(g.question || '')}</p>
        <div class="dn-p-clock"></div>
        <form class="dn-p-form" autocomplete="off">
          <input class="field dn-p-input" maxlength="${MAX_LEN}" placeholder="Dein Begriff …" value="${esc(mine)}" enterkeyhint="send">
          <button class="btn btn-lg btn-block btn-green" type="submit">Abschicken</button>
        </form>
        <p class="dn-p-hint">Geheim tippen! Punkt nur, wenn den Begriff sonst keiner aus deinem Team nennt.</p>`;
      tick();
      if (!mine) vibrate([60, 40, 60]);
      return;
    }

    // ausgewertet
    shownQ = null;
    editing = false;
    const r = judge(g.result?.[me.teamId] || []).find((x) => x.uid === ctx.uid);
    const pts = Number(g.pts?.[me.teamId]) || 0;
    if (mine && r && !g.shown?.[ctx.uid]) {
      patch(box, `<div class="dn-p-status">🥁 Gleich wird aufgedeckt …</div>
        <div class="dn-p-mine">${esc(mine)}</div>
        <p class="dn-p-hint">Hat noch jemand aus deinem Team das getippt? Schau auf den Fernseher!</p>`);
      return;
    }
    const status = !mine ? '😶 Kein Begriff' : !r ? '🥁 Wird ausgewertet …' : r.status === 'ok' ? '🎉 Zählt! +1' : r.status === 'dup' ? '🙈 Doppelt – zählt nicht' : '❌ Leider falsch';
    patch(box, `<div class="dn-p-status">${status}</div>
      ${mine ? `<div class="dn-p-mine">${esc(mine)}</div>` : ''}
      <p class="dn-p-hint">Dein Team: <b>${pts} ${pts === 1 ? 'Punkt' : 'Punkte'}</b> in dieser Runde. Schau auf den Fernseher!</p>`);
  }

  const unsub = ctx.subscribe(render);
  const iv = setInterval(tick, 500);
  render();
  return () => { unsub(); clearInterval(iv); };
}

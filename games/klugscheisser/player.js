/* =====================================================================
   Klugscheißer – Handy
   Schreibendes Team: Jede Person tippt eine eigene falsche Erklärung.
   Ratendes Team: wartet, dann berät es sich; eine Person (reihum) gibt
   den Tipp des Teams ab, die anderen sehen ihn mit.
   ===================================================================== */

import { MAX_LEN, WRITE_MS, LETTERS, caps } from './index.js';
import { elapsed } from '../../js/core/live-game.js';

export default function mount(el, ctx) {
  const { esc, patch, vibrate, toast } = ctx.ui;
  el.innerHTML = '<div class="ks-player"></div>';
  const box = el.firstElementChild;
  let formFor = null;         // für welches Wort das Eingabefeld gebaut ist
  let editing = false;
  let buzzed = '';

  const show = (html) => { formFor = null; patch(box, html); };

  async function send(val) {
    try {
      await ctx.api.set(ctx.gamePath(`inputs/${ctx.uid}`), val);
      vibrate(40);
      return true;
    } catch (err) {
      toast('Ging nicht – ist die Eingabe schon geschlossen?', 'bad');
      return false;
    }
  }

  box.addEventListener('submit', async (e) => {
    e.preventDefault();
    e.stopPropagation();          // sonst greift das Beitritts-Formular der Handy-Seite
    const inp = box.querySelector('.ks-p-input');
    const text = inp.value.replace(/\s+/g, ' ').trim().slice(0, MAX_LEN);
    if (!caps(text)) { inp.focus(); return; }
    inp.blur();
    if (await send({ q: ctx.game().qNo, text })) { editing = false; render(); }
  });
  box.addEventListener('input', (e) => {
    const c = box.querySelector('.ks-p-count');
    if (c && e.target.matches('.ks-p-input')) c.textContent = `${e.target.value.length} / ${MAX_LEN}`;
  });
  box.addEventListener('click', (e) => {
    if (e.target.closest('.ks-p-change')) { editing = true; formFor = null; render(); return; }
    const o = e.target.closest('.ks-p-opt');
    if (o && !o.disabled) send({ q: ctx.game().qNo, vote: Number(o.dataset.i) });
  });

  const tick = () => {
    const c = box.querySelector('.ks-p-clock');
    const g = ctx.game();
    if (!c || g.step !== 'write') return;
    const ms = Math.max(0, (g.timer?.limit || WRITE_MS) - elapsed(g.timer, ctx.api.now()));
    c.textContent = ms > 0 ? `⏱ noch ${Math.ceil(ms / 1000)} s` : '⏱ Zeit um – schnell abschicken!';
    c.classList.toggle('is-last', ms <= 15000);
  };

  function render() {
    const g = ctx.state.game;
    const me = ctx.me();
    if (!g || !me) return;
    const iWrite = !!g.writeTeam && me.teamId === g.writeTeam;     // mein Team schreibt
    const vUid = g.voters?.[me.teamId];
    const iVote = !iWrite && vUid === ctx.uid;
    const vName = esc(ctx.player(vUid)?.name || 'Jemand');
    const src = iWrite ? ctx.uid : vUid;
    const inp = g.inputs?.[src]?.q === g.qNo ? g.inputs[src] : null;
    const word = `<div class="ks-p-word">${esc(g.word || '')}</div>`;

    if (g.phase === 'result') return show('<div class="ks-p-status">🏁 Spiel vorbei</div><p class="ks-p-hint">Geduld, gleich geht’s weiter!</p>');
    if (g.tiebreakTeams && !g.tiebreakTeams[me.teamId]) return show('<div class="ks-p-status">⚡ Tiebreak</div><p class="ks-p-hint">Jetzt spielen nur die Teams mit Gleichstand.</p>');
    if (g.step === 'idle') return show('<div class="ks-p-status">🧐 Gleich geht’s los …</div><p class="ks-p-hint">Gleich kommt ein seltsames Wort. Ein Team erfindet falsche Bedeutungen, das andere sucht die echte.</p>');

    const key = `${g.qNo}/${g.step}`;
    if (buzzed !== key && ((iWrite && g.step === 'write') || (iVote && g.step === 'vote'))) { buzzed = key; vibrate([80, 60, 80]); }

    if (g.step === 'write') {
      const mine = inp?.text || '';
      if (!iWrite) {
        return finish(`<div class="ks-p-status">⏳ Die anderen schreiben</div>${word}
          <div class="ks-p-clock"></div>
          <p class="ks-p-hint">Gleich müsst ihr die echte Bedeutung finden. Nicht nachschlagen!</p>`);
      }
      if (mine && !editing) {
        return finish(`<div class="ks-p-status">✔ Abgeschickt</div>${word}
          <div class="ks-p-mine">${esc(mine)}</div>
          <div class="ks-p-clock"></div>
          <button class="btn btn-dark ks-p-change">✏️ Ändern</button>
          <p class="ks-p-hint">Auf dem Fernseher steht später alles in Großbuchstaben, Tippfehler werden ausgebessert.</p>`);
      }
      if (formFor === g.qNo) return undefined;       // Eingabefeld nicht neu bauen, während getippt wird
      formFor = g.qNo;
      box._html = null;
      box.innerHTML = `<div class="ks-p-status">✍️ Erfinde eine Bedeutung!</div>${word}
        <div class="ks-p-clock"></div>
        <form class="ks-p-form" autocomplete="off">
          <textarea class="field ks-p-input" rows="3" maxlength="${MAX_LEN}" placeholder="Deine falsche Erklärung …" enterkeyhint="done">${esc(mine)}</textarea>
          <div class="ks-p-count small muted">${mine.length} / ${MAX_LEN}</div>
          <button class="btn btn-lg btn-block btn-green" type="submit">Abschicken</button>
        </form>
        <p class="ks-p-hint">Kurz und glaubwürdig, wie im Lexikon. Zeig sie nur deinem Team. Tippfehler werden ausgebessert.</p>`;
      tick();
      return undefined;
    }
    editing = false;

    if (g.step === 'check') return show(`<div class="ks-p-status">🥁 Gleich geht’s weiter …</div>${word}<p class="ks-p-hint">Alle Erklärungen werden gemischt. Schaut auf den Fernseher!</p>`);

    if (g.step === 'vote' || g.step === 'votes') {
      if (iWrite) return show(`<div class="ks-p-status">😇 Pokerface!</div>${word}<p class="ks-p-hint">Die anderen raten. Verratet nichts, auch nicht mit den Augen!</p>`);
      const vote = Number.isInteger(inp?.vote) ? inp.vote : null;
      const open = g.step === 'vote' && iVote;
      return show(`<div class="ks-p-status">${g.step === 'votes' ? '🔒 Euer Tipp steht fest' : iVote ? '🤔 Was stimmt?' : '🤔 Beratet euch leise!'}</div>${word}
        <div class="ks-p-opts">${(g.opts || []).map((t, i) => `
          <button class="ks-p-opt ${vote === i ? 'is-on' : ''}" data-i="${i}" ${open ? '' : 'disabled'}>
            <b>${LETTERS[i]}</b><span>${esc(t)}</span></button>`).join('')}</div>
        <p class="ks-p-hint">${g.step === 'votes' ? 'Schaut auf den Fernseher!' : iVote ? (vote == null ? 'Einigt euch und tippe eure Antwort an.' : `Euer Tipp: <b>${LETTERS[vote]}</b>. Bis zum Schließen kannst du noch wechseln.`) : `<b>${vName}</b> tippt für euch${vote == null ? '.' : `: <b>${LETTERS[vote]}</b>`}`}</p>`);
    }

    const pts = Number(g.award?.[me.teamId]) || 0;
    const right = (g.by || []).indexOf('echt');
    return show(`<div class="ks-p-status">${pts ? `🎉 +${pts} für euch!` : '🙈 Diesmal leider nichts'}</div>${word}
      <div class="ks-p-mine">${esc(g.opts?.[right] || '')}</div>
      <p class="ks-p-hint">Das ist die echte Bedeutung.</p>`);
  }
  function finish(html) { show(html); tick(); }

  const unsub = ctx.subscribe(render);
  const iv = setInterval(tick, 500);
  render();
  return () => { unsub(); clearInterval(iv); };
}

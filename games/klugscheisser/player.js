/* =====================================================================
   Klugscheißer – Handy
   Eine Person pro Team (reihum) tippt die ausgedachte Erklärung und gibt
   später den Tipp des Teams ab. Alle anderen denken mit und sehen, was
   ihr Team abgeschickt hat. Die eigene Erklärung ist beim Tippen gesperrt.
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
    const wUid = g.writers?.[me.teamId];
    const iWrite = wUid === ctx.uid;
    const wName = esc(ctx.player(wUid)?.name || 'Jemand');
    const inp = g.inputs?.[wUid]?.q === g.qNo ? g.inputs[wUid] : null;
    const word = `<div class="ks-p-word">${esc(g.word || '')}</div>`;

    if (g.phase === 'result') return show('<div class="ks-p-status">🏁 Spiel vorbei</div><p class="ks-p-hint">Geduld, gleich geht’s weiter!</p>');
    if (g.tiebreakTeams && !g.tiebreakTeams[me.teamId]) return show('<div class="ks-p-status">⚡ Tiebreak</div><p class="ks-p-hint">Jetzt spielen nur die Teams mit Gleichstand.</p>');
    if (g.step === 'idle') return show('<div class="ks-p-status">🧐 Gleich geht’s los …</div><p class="ks-p-hint">Gleich kommt ein seltsames Wort. Denkt euch eine Erklärung aus, auf die die anderen reinfallen!</p>');

    const key = `${g.qNo}/${g.step}`;
    if (iWrite && buzzed !== key && (g.step === 'write' || g.step === 'vote')) { buzzed = key; vibrate([80, 60, 80]); }

    if (g.step === 'write') {
      const mine = inp?.text || '';
      if (!iWrite) {
        return finish(`<div class="ks-p-status">🤫 Denkt euch was aus!</div>${word}
          ${mine ? `<div class="ks-p-mine">${esc(mine)}</div>` : ''}
          <div class="ks-p-clock"></div>
          <p class="ks-p-hint"><b>${wName}</b> ${mine ? 'hat eure Erklärung abgeschickt.' : 'tippt für euer Team. Flüstert zusammen eine Erklärung, die echt klingt!'}</p>`);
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
      box.innerHTML = `<div class="ks-p-status">✍️ Du tippst für euer Team</div>${word}
        <div class="ks-p-clock"></div>
        <form class="ks-p-form" autocomplete="off">
          <textarea class="field ks-p-input" rows="3" maxlength="${MAX_LEN}" placeholder="Eure Erklärung …" enterkeyhint="done">${esc(mine)}</textarea>
          <div class="ks-p-count small muted">${mine.length} / ${MAX_LEN}</div>
          <button class="btn btn-lg btn-block btn-green" type="submit">Abschicken</button>
        </form>
        <p class="ks-p-hint">Kurz und glaubwürdig, wie im Lexikon. Tippfehler sind egal, die werden ausgebessert.</p>`;
      tick();
      return undefined;
    }
    editing = false;

    if (g.step === 'check') return show(`<div class="ks-p-status">🥁 Gleich geht’s weiter …</div>${word}<p class="ks-p-hint">Alle Erklärungen werden gemischt. Schaut auf den Fernseher!</p>`);

    if (g.step === 'vote' || g.step === 'votes') {
      if (g.knows?.[me.teamId]) return show(`<div class="ks-p-status">🎓 Ihr habt’s gewusst!</div>${word}<p class="ks-p-hint">Das gibt 2 Punkte. Verratet nichts, die anderen tippen noch!</p>`);
      const priv = ctx.myPrivate()?.ks;
      const own = priv?.q === g.qNo ? priv.own : -1;
      const vote = Number.isInteger(inp?.vote) ? inp.vote : null;
      const open = g.step === 'vote' && iWrite;
      return show(`<div class="ks-p-status">${g.step === 'votes' ? '🔒 Tipps stehen fest' : iWrite ? '🤔 Was stimmt?' : '🤔 Beratet euch leise!'}</div>${word}
        <div class="ks-p-opts">${(g.opts || []).map((t, i) => `
          <button class="ks-p-opt ${vote === i ? 'is-on' : ''} ${own === i ? 'is-own' : ''}" data-i="${i}" ${!open || own === i ? 'disabled' : ''}>
            <b>${LETTERS[i]}</b><span>${esc(t)}${own === i ? ' <small>(eure)</small>' : ''}</span></button>`).join('')}</div>
        <p class="ks-p-hint">${g.step === 'votes' ? 'Schaut auf den Fernseher!' : iWrite ? (vote == null ? 'Einigt euch und tippe eure Antwort an.' : `Euer Tipp: <b>${LETTERS[vote]}</b>. Bis zum Schließen kannst du noch wechseln.`) : `<b>${wName}</b> tippt für euch${vote == null ? '.' : `: <b>${LETTERS[vote]}</b>`}`}</p>`);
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

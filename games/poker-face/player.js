/* =====================================================================
   Poker Face – Handy
   Erzählende sehen ihre geheime Rolle (nur solange der Finger drauf
   ist – damit die Nachbarn nicht mitlesen). Alle anderen hören zu.
   ===================================================================== */

import { ROLLE } from './index.js';

export default function mount(el, ctx) {
  const { esc, patch, vibrate } = ctx.ui;
  el.innerHTML = '<div class="pf-player"></div>';
  const box = el.firstElementChild;
  let lastBuzzSig = '';

  // Gedrückt halten → Rolle zeigen, loslassen → wieder verdecken
  box.addEventListener('pointerdown', (e) => {
    const card = e.target.closest('.pf-card');
    if (!card) return;
    e.preventDefault();
    card.classList.add('is-open');
  });
  const close = () => box.querySelector('.pf-card.is-open')?.classList.remove('is-open');
  window.addEventListener('pointerup', close);
  window.addEventListener('pointercancel', close);
  box.addEventListener('contextmenu', (e) => e.preventDefault());

  const unsub = ctx.subscribe((s) => {
    const g = s.game;
    const me = ctx.me();
    if (!g || !me) return;
    const pf = ctx.myPrivate()?.pf;
    const myIdx = (g.tellers || []).indexOf(ctx.uid);
    const iTell = g.step !== 'idle' && myIdx >= 0 && pf?.round === g.round;
    const nowUid = g.tellers?.[g.tellerIdx];
    const nowName = ctx.player(nowUid)?.name || '';
    let html;

    if (g.phase === 'result') {
      html = '<div class="pf-p-status">🏁 Spiel vorbei</div><p class="pf-p-hint">Geduld, gleich geht’s weiter!</p>';
    } else if (g.step === 'idle') {
      html = '<div class="pf-p-status">🃏 Gleich geht’s los …</div><p class="pf-p-hint">Geduld, gleich geht’s weiter!</p>';
    } else if (iTell) {
      const r = ROLLE[pf.rolle];
      const mineNow = myIdx === g.tellerIdx && g.step === 'story';
      const doneMine = g.step !== 'story' || myIdx < g.tellerIdx;
      const sig = `${g.round}|${g.tellerIdx}`;
      if (mineNow && lastBuzzSig !== sig) { lastBuzzSig = sig; vibrate([80, 60, 80]); }
      html = `
        <div class="pf-p-status">${mineNow ? '🎤 Du bist dran!' : doneMine ? '✓ Du hast erzählt' : `Gleich bist du dran – Platz ${myIdx + 1}`}</div>
        <div class="pf-card pf-${pf.rolle}" role="button" aria-label="Gedrückt halten zum Anschauen">
          <div class="pf-card-back">🃏<span>Gedrückt halten<br>zum Anschauen</span></div>
          <div class="pf-card-front">
            <div class="pf-card-icon">${r.icon}</div>
            <div class="pf-card-word">${esc(r.label)}</div>
            <div class="pf-card-hint">${pf.rolle === 'wahrheit'
              ? 'Erzähl eine wahre Geschichte.'
              : 'Du bist der Lügner! Erfinde eine Geschichte – so glaubwürdig wie möglich.'}</div>
          </div>
        </div>
        <p class="pf-p-q">${esc(g.question || '')}</p>
        <p class="pf-p-hint">Pssst – nichts verraten! 🤫</p>`;
    } else if (g.tellTeam === me.teamId) {
      html = `<div class="pf-p-status">Dein Team erzählt</div>
        <p class="pf-p-q">${esc(g.question || '')}</p>
        <p class="pf-p-hint">${nowName ? `${esc(nowName)} ist dran. ` : ''}Pokerface aufsetzen! 😐</p>`;
    } else if (g.tiebreakTeams && !g.tiebreakTeams[me.teamId]) {
      html = '<div class="pf-p-status">⚡ Tiebreak</div><p class="pf-p-hint">Jetzt spielen nur die Teams mit Gleichstand.</p>';
    } else if (g.step === 'revealed' && g.reveal) {
      const ok = g.reveal.right?.[me.teamId];
      html = `<div class="pf-p-status">${ok === true ? '✅ Richtig getippt!' : ok === false ? '😵 Reingelegt!' : '👀 Aufgelöst'}</div>
        <p class="pf-p-hint">🤥 Gelogen hat: <b>${esc(ctx.player(g.reveal.uid)?.name || '')}</b></p>`;
    } else if (g.step === 'guess') {
      const tip = g.guesses?.[me.teamId];
      html = `<div class="pf-p-status">🤔 Wer hat gelogen?</div>
        <p class="pf-p-hint">Einigt euch im Team auf <b>eine</b> Person – die Moderation tippt euren Tipp ein.${tip ? '<br>✔ Euer Tipp ist abgegeben.' : ''}</p>`;
    } else {
      html = `<div class="pf-p-status">👂 Hört gut zu!</div>
        <p class="pf-p-q">${esc(g.question || '')}</p>
        <p class="pf-p-hint">${nowName ? `<b>${esc(nowName)}</b> erzählt. ` : ''}Eine*r aus dem Team lügt – wer?
          Merkt euch alles, geraten wird nach der letzten Geschichte.</p>`;
    }
    patch(box, html);
  });

  return () => {
    unsub();
    window.removeEventListener('pointerup', close);
    window.removeEventListener('pointercancel', close);
  };
}

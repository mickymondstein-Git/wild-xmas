/* =====================================================================
   Mind the Gap – Handy
   Wer dran ist: Song aus vier Vorschlägen wählen, dann im stummen
   Moment den Buzzer drücken, wenn der Refrain einsetzen würde.
   Der Tipp-Zeitpunkt wird in Serverzeit gemeldet (js/core/clock.js).
   ===================================================================== */

import { syncClock, serverNow, serverAt } from '../../js/core/clock.js';
import { fmtDiff } from './audio.js';

export default function mount(el, ctx) {
  const { esc, patch, vibrate, toast } = ctx.ui;
  syncClock(ctx.api);

  el.innerHTML = `
    <div class="rf-player">
      <div class="rf-p-status"></div>
      <div class="rf-p-body"></div>
      <div class="rf-p-stage" hidden>
        <button class="buzzer" aria-label="Buzzer">
          <span class="buzzer-base"></span>
          <span class="buzzer-dome"><span class="buzzer-shine"></span><span class="buzzer-label">JETZT</span></span>
        </button>
      </div>
      <div class="rf-p-hint"></div>
    </div>`;
  const $ = (s) => el.querySelector(s);
  const btn = $('.buzzer');
  let g = null;
  let tappedFor = null;      // playId, für den schon gedrückt wurde
  let pickedFor = null;      // Auswahl schon gesendet (Zug-Kennung)
  let syncedFor = null;
  let timer = 0;

  btn.addEventListener('pointerdown', async (e) => {
    e.preventDefault();
    if (btn.disabled || !g || tappedFor === g.playId) return;
    const tap = Math.round(serverAt(e.timeStamp || performance.now()));
    tappedFor = g.playId;
    btn.classList.add('is-pressed');
    vibrate([90, 50, 160]);
    render();
    try {
      await ctx.api.set(ctx.gamePath(`inputs/${ctx.uid}`), { tap, playId: g.playId });
    } catch {
      tappedFor = null;
      toast('Das ging nicht durch – bitte nochmal drücken!', 'bad');
      render();
    } finally {
      setTimeout(() => btn.classList.remove('is-pressed'), 180);
    }
  });

  el.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-pick]');
    if (!b || !g || g.step !== 'choose') return;
    const turnKey = `${g.round}|${g.turn?.uid}|${g.choices?.map((c) => c.i).join(',')}`;
    if (pickedFor === turnKey) return;
    pickedFor = turnKey;
    vibrate(40);
    try {
      await ctx.api.set(ctx.gamePath(`inputs/${ctx.uid}`), { pick: Number(b.dataset.pick) });
    } catch {
      pickedFor = null;
      toast('Das ging nicht durch – bitte nochmal tippen.', 'bad');
    }
    render();
  });

  function render() {
    clearTimeout(timer);
    const me = ctx.me();
    if (!g || !me) return;
    const mine = g.turn?.uid === ctx.uid;
    const turnName = esc(ctx.player(g.turn?.uid)?.name || '');
    let status = '';
    let body = '';
    let hint = '';
    let showBtn = false;
    let canPress = false;

    if (mine && (g.step === 'choose' || g.step === 'ready') && syncedFor !== g.turn.uid + g.round) {
      syncedFor = g.turn.uid + g.round;
      syncClock(ctx.api);              // kurz vorm eigenen Zug nochmal genau abgleichen
    }

    if (g.phase === 'result') {
      status = '🏁 Spiel vorbei';
      hint = 'Geduld, gleich geht’s weiter!';
    } else if (g.tiebreakTeams && !g.tiebreakTeams[me.teamId]) {
      status = '⚡ Tiebreak';
      hint = 'Jetzt spielen nur die Teams mit Gleichstand.';
    } else if (g.step === 'idle' || !g.turn) {
      status = '🚇 Gleich geht’s los …';
      hint = 'Geduld, gleich geht’s weiter!';
    } else if (!mine) {
      const r = g.reveal;
      status = g.step === 'revealed' && r ? `${turnName}: ${esc(fmtDiff(r.diff))}` : `${turnName} ist dran`;
      hint = g.step === 'playing' ? '🤫 Psst – nicht helfen!' : g.step === 'choose' ? 'sucht sich gerade einen Song aus …' : '';
    } else if (g.step === 'choose') {
      const turnKey = `${g.round}|${g.turn?.uid}|${g.choices?.map((c) => c.i).join(',')}`;
      status = '🎵 Such dir einen Song aus!';
      body = pickedFor === turnKey ? '<p class="rf-p-wait">✔ Gewählt – einen Moment …</p>' : `<div class="rf-p-choices">${(g.choices || []).map((c) => `
        <button class="btn btn-block rf-p-choice" data-pick="${c.i}"><b>${esc(c.titel)}</b><span>${esc(c.interpret)}</span></button>`).join('')}</div>`;
      hint = 'Am besten einen, den du gut kennst 😉';
    } else if (g.step === 'loading' || g.step === 'ready') {
      status = `🎵 ${esc(g.song?.titel || '')}`;
      hint = 'Gleich geht’s los. Wenn die Musik stumm wird: drücken, sobald der Refrain einsetzen würde!';
      showBtn = true;
    } else if (g.step === 'playing') {
      showBtn = true;
      const muteAt = g.startAt + (g.song?.stumm || 0) * 1000;
      const now = serverNow();
      if (tappedFor === g.playId || (g.inputs?.[ctx.uid]?.playId === g.playId)) {
        status = '🔔 Gedrückt!';
        hint = 'Gleich kommt die Auflösung …';
      } else if (now < muteAt) {
        status = now < g.startAt ? 'Gleich geht’s los …' : '🎧 Hör genau hin …';
        hint = 'Wenn die Musik stumm wird: drücken, sobald der Refrain einsetzen würde!';
        timer = setTimeout(render, Math.min(1000, Math.max(20, muteAt - now)));
      } else {
        canPress = true;
        status = 'JETZT – wenn der Refrain kommt!';
        hint = 'Im Kopf weitersingen …';
      }
    } else if (g.step === 'revealed' && g.reveal) {
      const d = g.reveal.diff;
      status = d != null && Math.abs(d) < 150 ? '🎯 Wahnsinn!' : '👀 Auflösung';
      hint = fmtDiff(d);
    }

    $('.rf-player').dataset.mode = canPress ? 'ready' : '';
    patch($('.rf-p-status'), status);
    patch($('.rf-p-body'), body);
    $('.rf-p-hint').textContent = hint.replace(/<[^>]+>/g, '');
    $('.rf-p-stage').hidden = !showBtn;
    btn.disabled = !canPress;
    btn.dataset.mode = canPress ? 'ready' : tappedFor === g.playId && g.step === 'playing' ? 'mine' : 'off';
  }

  const unsub = ctx.subscribe((s) => { g = s.game; render(); });
  return () => { unsub(); clearTimeout(timer); };
}

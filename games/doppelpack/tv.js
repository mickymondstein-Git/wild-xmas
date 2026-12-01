/* =====================================================================
   Doppelpack – TV
   Eine Schleife bindet sich immer wieder selbst: von links und rechts
   kommt je eine Hand, die Schlaufen wachsen, es wird festgezogen.
   Darunter die Stoppuhr, sobald die Moderation sie startet.
   ===================================================================== */

import { elapsed, fmt } from './index.js';

const BOW = `
  <svg class="dp-bow" viewBox="0 0 600 420" aria-hidden="true">
    <defs>
      <linearGradient id="dpRib" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#ff5a6b"/><stop offset=".55" stop-color="#d4142b"/><stop offset="1" stop-color="#8a0616"/>
      </linearGradient>
      <linearGradient id="dpGold" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#fff3c4"/><stop offset=".5" stop-color="#f0c95c"/><stop offset="1" stop-color="#a8721f"/>
      </linearGradient>
    </defs>
    <!-- Bänder, die herunterhängen -->
    <path class="dp-tail dp-tail-l" d="M292 222 L230 392 L262 376 L276 408 L314 230 Z" fill="url(#dpRib)" stroke="#5a0410" stroke-width="4" stroke-linejoin="round"/>
    <path class="dp-tail dp-tail-r" d="M308 222 L370 392 L338 376 L324 408 L286 230 Z" fill="url(#dpRib)" stroke="#5a0410" stroke-width="4" stroke-linejoin="round"/>
    <!-- Schlaufen -->
    <g class="dp-loop dp-loop-l">
      <path d="M300 205 C240 110 90 90 100 190 C108 270 230 255 300 205 Z" fill="url(#dpRib)" stroke="#5a0410" stroke-width="5" stroke-linejoin="round"/>
      <path d="M285 200 C230 150 150 140 140 190" fill="none" stroke="rgba(255,255,255,.35)" stroke-width="8" stroke-linecap="round"/>
    </g>
    <g class="dp-loop dp-loop-r">
      <path d="M300 205 C360 110 510 90 500 190 C492 270 370 255 300 205 Z" fill="url(#dpRib)" stroke="#5a0410" stroke-width="5" stroke-linejoin="round"/>
      <path d="M315 200 C370 150 450 140 460 190" fill="none" stroke="rgba(255,255,255,.35)" stroke-width="8" stroke-linecap="round"/>
    </g>
    <!-- Knoten -->
    <rect class="dp-knot" x="270" y="176" width="60" height="62" rx="18" fill="url(#dpRib)" stroke="#5a0410" stroke-width="5"/>
    <rect x="280" y="184" width="16" height="44" rx="8" fill="rgba(255,255,255,.25)"/>
    <!-- Glitzer beim Festziehen -->
    <g class="dp-spark" fill="url(#dpGold)">
      <path d="M300 120 l8 22 22 8 -22 8 -8 22 -8 -22 -22 -8 22 -8z"/>
      <path d="M180 120 l5 14 14 5 -14 5 -5 14 -5 -14 -14 -5 14 -5z"/>
      <path d="M420 120 l5 14 14 5 -14 5 -5 14 -5 -14 -14 -5 14 -5z"/>
    </g>
  </svg>`;

export default function mount(el, ctx) {
  const { esc, patch } = ctx.ui;
  const { play } = ctx.sound;
  el.innerHTML = `
    <div class="dp-tv">
      <div class="dp-stage">
        <span class="dp-hand dp-hand-l">🫱</span>
        ${BOW}
        <span class="dp-hand dp-hand-r">🫲</span>
      </div>
      <div class="dp-caption">Zwei Hände · eine Schleife</div>
      <div class="dp-clock" hidden></div>
      <div class="dp-pop"></div>
    </div>`;
  const clock = el.querySelector('.dp-clock');
  const pop = el.querySelector('.dp-pop');
  let prev = null;
  let popTimer = 0;

  const tick = () => {
    const t = ctx.game().timer || {};
    const show = t.running || (t.elapsed || 0) > 0;
    clock.hidden = !show;
    clock.classList.toggle('is-running', !!t.running);
    if (show) clock.textContent = fmt(elapsed(t, ctx.api.now()));
  };

  const unsub = ctx.subscribe((s) => {
    const g = s.game;
    if (!g) return;
    const t = g.timer || {};
    const mod = ctx.moderator;
    if (prev) {
      if (t.running && !prev.running) { play('reveal'); mod?.hold('spannung'); }
      if (!t.running && prev.running) { play('buzz'); mod?.release(); mod?.react('jubel', 3000); }
      if (g.lastPoint && g.lastPoint.at !== prev.pointAt) {
        const lp = g.lastPoint;
        if (lp.delta > 0) { play('correct'); mod?.react('punkte', 2500); }
        clearTimeout(popTimer);
        patch(pop, `<span class="dp-pop-in" style="--team:${ctx.teamColor(lp.teamId)}">
          ${esc(ctx.team(lp.teamId)?.name || '')} <b>${lp.delta > 0 ? '+' : '−'}${Math.abs(lp.delta)}</b></span>`);
        popTimer = setTimeout(() => patch(pop, ''), 2600);
      }
    } else if (t.running) mod?.hold('spannung');
    prev = { running: !!t.running, pointAt: g.lastPoint?.at };
    tick();
  });
  const iv = setInterval(tick, 100);

  return () => { unsub(); clearInterval(iv); clearTimeout(popTimer); ctx.moderator?.release(); };
}

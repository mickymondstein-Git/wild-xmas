/* =====================================================================
   Bild-Häppchen – TV
   70er-Fernsehtruhe mit Holzrahmen; das Bild liegt unter Häppchen im
   Tapetenmuster, die alle 4 Sekunden einzeln wegklappen.
   Zeigt die Lösung erst nach „Richtig“ oder „Auflösen“.
   ===================================================================== */

import { APP_NAME } from '../../js/config.js';
import { freshIn } from '../../js/core/fx.js';
import { revealedCount, total, msToNext, pieces, clipPath, rng } from './logic.js';
import { kat } from './index.js';

// 70er-Tapete: Orange, Braun, Senf, Oliv
const PALETTE = [
  ['#e2711d', '#8a3f12', '#f2b33d'],
  ['#c9961a', '#5a2d0c', '#e98a2b'],
  ['#6f7d2a', '#3b2208', '#d9a521'],
  ['#b5541a', '#f0c060', '#6b3510'],
];

export default function mount(el, ctx) {
  const { esc, patch } = ctx.ui;
  const { play } = ctx.sound;
  const now = () => ctx.api.now();

  el.innerHTML = `
    <div class="bh-tv">
      <div class="bh-top">
        <span class="label bh-progress"></span>
        <span class="bh-kat"></span>
        <span class="label bh-state"></span>
      </div>
      <div class="bh-stage">
        <div class="bh-set">
          <div class="bh-screen">
            <img class="bh-img" alt="">
            <div class="bh-covers"></div>
            <div class="bh-glass"></div>
          </div>
          <div class="bh-knobs"><i></i><i></i><span class="bh-brand">${esc(APP_NAME).replace(' ', '&nbsp;')} · Color</span></div>
        </div>
      </div>
      <div class="bh-bottom"></div>
    </div>`;
  const $ = (sel) => el.querySelector(sel);
  const stageEl = $('.bh-stage');
  const screen = $('.bh-screen');
  const img = $('.bh-img');
  const covers = $('.bh-covers');

  let media = null;      // { bild, n }
  let g = {};
  let prev = null;
  let lastOpen = -1;
  let gridKey = '';

  /* ---- Bild einpassen (Seitenverhältnis des Fotos, so groß wie möglich) ---- */
  function fit() {
    const w0 = img.naturalWidth || 4;
    const h0 = img.naturalHeight || 3;
    const pad = 2 * 34;                                    // Holzrahmen
    const W = stageEl.clientWidth - pad;
    const H = stageEl.clientHeight - pad - 56;            // Platz für Knopfleiste
    const k = Math.min(W / w0, H / h0);
    screen.style.width = `${Math.round(w0 * k)}px`;
    screen.style.height = `${Math.round(h0 * k)}px`;
  }
  img.addEventListener('load', fit);
  const ro = new ResizeObserver(() => fit());
  ro.observe(stageEl);

  /* ---- Großbild: schmale Kopfzeile, kein Moderator, solange ein Bild läuft ---- */
  const stageRoot = el.closest('#stage') || document.body;
  let wide = null;
  function setWide(on) {
    if (on === wide) return;
    wide = on;
    stageRoot.classList.toggle('bh-wide', on);
    requestAnimationFrame(fit);
  }

  /* ---- Abdeckung aufbauen ---- */
  function buildCovers() {
    const key = `${g.cols}x${g.rows}:${g.imgIndex}:${g.seed}`;
    if (key === gridKey) return;
    gridKey = key;
    lastOpen = -1;
    const ps = pieces(g);
    const rand = rng((g.seed || 1) + 17);
    const SHAPES = ['is-ring', 'is-flower', 'is-wave'];
    covers.innerHTML = ps.map((pc, i) => {
      const [a, b, c] = PALETTE[i % PALETTE.length];
      const shape = SHAPES[(i * 2 + (g.imgIndex || 0)) % SHAPES.length];
      // beim Aufklappen fällt jeder Schnipsel etwas anders weg
      const rot = Math.round((rand() - 0.5) * 50);
      const dx = Math.round((rand() - 0.5) * 30);
      return `<i class="bh-cover ${shape}" style="left:${pc.box.x}%;top:${pc.box.y}%;width:${pc.box.w}%;height:${pc.box.h}%;`
        + `clip-path:${clipPath(pc)};--a:${a};--b:${b};--c:${c};--rot:${rot}deg;--dx:${dx}%"></i>`;
    }).join('')
      + `<svg class="bh-lines" viewBox="0 0 100 100" preserveAspectRatio="none">${ps.map((pc, i) =>
        `<polygon data-i="${i}" points="${pc.pts.map((p) => p.map((v) => v.toFixed(2)).join(',')).join(' ')}"/>`).join('')}</svg>`;
  }

  /* ---- Häppchen nach Uhr aufdecken ---- */
  function tick() {
    if (!g || g.imgIndex == null || g.imgIndex < 0) return;
    const n = total(g);
    const open = revealedCount(g, now());
    if (open !== lastOpen) {
      const shown = new Set((g.order || []).slice(0, open));
      const all = g.step === 'correct' || g.step === 'revealed';
      const lines = [...covers.querySelectorAll('.bh-lines polygon')];
      [...covers.querySelectorAll('.bh-cover')].forEach((c, i) => {
        const o = all || shown.has(i);
        if (o && !c.classList.contains('is-open') && all) c.style.transitionDelay = `${(i % 5) * 70}ms`;
        c.classList.toggle('is-open', o);
        lines[i]?.classList.toggle('is-open', o);
      });
      if (lastOpen >= 0 && open > lastOpen && open < n && g.step === 'running') play('pop');
      lastOpen = open;
    }
    const t = msToNext(g, now());
    const paused = g.step === 'running' && !g.runningSince;
    let state = '';
    if (g.phase !== 'result' && g.step === 'running' && !g.buzz) {
      state = paused ? '<span class="bh-paused">⏸ Pause</span>'
        : `<span class="bh-open">● Buzzer frei</span>${t != null && open < n ? `<span class="bh-next">${Math.ceil(t / 1000)}</span>` : ''}`;
    }
    patch($('.bh-state'), state);
  }
  const timer = setInterval(tick, 200);

  /* ---- aktuelles Bild (eigener Datenbank-Zweig, damit Handys es nicht laden) ---- */
  const offMedia = ctx.api.on(`rooms/${ctx.roomId}/gameMedia`, (m) => {
    media = m;
    sync();
  });

  function sync() {
    // Bild nur zeigen, wenn es zum aktuellen Spielstand passt
    const ok = media && g && media.n === g.imgIndex && media.bild;
    if (ok && img.dataset.n !== String(media.n)) {
      img.dataset.n = String(media.n);
      img.src = media.bild;
    }
    screen.classList.toggle('has-img', !!ok);
  }

  const unsub = ctx.subscribe((s) => {
    g = s.game;
    if (!g) return;
    const mod = ctx.moderator;

    // ---- Sounds & Moderator nur bei echten Änderungen ----
    if (prev) {
      if (g.buzz && g.buzz.uid !== prev.buzzUid) { play('buzz'); mod?.hold('spannung'); }
      if (g.lastCorrect && g.lastCorrect.at !== prev.correctAt) { play('correct'); mod?.release(); mod?.react('richtig', 3500); }
      if (g.lastWrong && g.lastWrong.at !== prev.wrongAt) { play('wrong'); mod?.release(); mod?.react('falsch', 3200); }
      if (g.step === 'revealed' && prev.step !== 'revealed') { play('reveal'); mod?.release(); mod?.react('ansage', 3000); }
      if (g.imgIndex !== prev.imgIndex && g.imgIndex >= 0) { mod?.release(); mod?.react('ansage', 2600); }
    } else if (g.buzz && g.step !== 'correct') {
      mod?.hold('spannung');
    }
    prev = { buzzUid: g.buzz?.uid, correctAt: g.lastCorrect?.at, wrongAt: g.lastWrong?.at, step: g.step, imgIndex: g.imgIndex };
    freshIn($('.bh-set'), g.imgIndex >= 0 ? g.imgIndex : '');

    // ---- Kopf ----
    const planned = g.rounds ? Math.min(g.rounds, g.imgTotal) : g.imgTotal;   // gespielt werden so viele, wie Runden eingestellt sind
    patch($('.bh-progress'), g.imgIndex >= 0 ? `Bild ${g.imgIndex + 1} / ${Math.max(planned, g.imgIndex + 1)}` : `${planned} Bilder warten`);

    // ---- Bildschirm ----
    const idle = g.step === 'idle' || g.imgIndex < 0;
    setWide(!idle && g.phase !== 'result');
    const k = !idle ? kat(g.kategorie || 'promi') : null;
    patch($('.bh-kat'), k ? `<span class="bh-kat-chip">${k.icon} ${esc(k.tv)}</span>` : '');
    screen.classList.toggle('is-idle', idle);
    buildCovers();
    if (!img.naturalWidth) fit();
    sync();
    lastOpen = -1;          // Zustand neu anwenden
    tick();

    // ---- Unten: Buzz / Falsch / Lösung ----
    let bottom = '';
    if (idle) {
      bottom = '<div class="bh-hint">Gleich geht’s los – was steckt dahinter?</div>';
    } else if (g.buzz) {
      const t = ctx.team(g.buzz.teamId);
      const ok = g.step === 'correct';
      bottom = `
        <div class="bh-buzz ${ok ? 'is-correct' : ''}" style="--team:${ctx.teamColor(g.buzz.teamId)}">
          <span class="bh-buzz-face">${ctx.face(g.buzz.uid, g.buzz.emoji || '🔔', 'bh-face')}</span>
          <div class="bh-buzz-text">
            <div class="bh-buzz-name">${esc(g.buzz.name)}</div>
            <div class="label bh-buzz-team">${esc(t?.name || '')}</div>
          </div>
          <span class="bh-buzz-badge label">${ok ? '✅ Richtig! +1' : '🔔 Buzz!'}</span>
        </div>`;
    } else if (g.lastWrong && g.step === 'running') {
      bottom = `<div class="bh-wrong">❌ ${esc(g.lastWrong.name)} lag daneben – es geht weiter!</div>`;
    }
    if (g.answer) {
      const who = g.step === 'correct' && g.buzz
        ? `<span class="bh-answer-who" style="--team:${ctx.teamColor(g.buzz.teamId)}">✅ ${esc(g.buzz.name)} +1</span>` : '';
      bottom = `
        <div class="bh-answer">
          <span class="label bh-answer-label">Des Rätsels Lösung</span>
          <span class="bh-answer-text">${esc(g.answer)}</span>
          ${who}
        </div>`;
    }
    patch($('.bh-bottom'), bottom);
  });

  return () => { unsub(); offMedia?.(); clearInterval(timer); ro.disconnect(); stageRoot.classList.remove('bh-wide'); ctx.moderator?.release(); };
}

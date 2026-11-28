/* =====================================================================
   Wild Xmas – Glücksrad
   ---------------------------------------------------------------------
   Die Segmente entstehen automatisch aus den registrierten Spielen.
   Gibt es weniger als 8 Spiele, werden sie wiederholt, damit das Rad
   immer schön voll aussieht.

   Ablauf: Die Moderation „plant“ einen Dreh (planSpin) und speichert
   ihn unter rooms/{id}/wheel. Der TV animiert ihn (createWheel →
   spin) mit Tick-Sound und zeigt danach das Ergebnis.
   ===================================================================== */

import { rid } from './ui.js';

const MIN_SEGMENTS = 8;

/** Segmentliste aus den Spielen. */
export function wheelSegments(games) {
  if (!games.length) return [];
  const reps = Math.max(1, Math.ceil(MIN_SEGMENTS / games.length));
  const segs = [];
  for (let r = 0; r < reps; r++) {
    for (const g of games) segs.push({ gameId: g.id, icon: g.icon, label: g.wheelLabel || g.title });
  }
  return segs;
}

/**
 * Einen Dreh auslosen. Bereits gespielte Spiele werden übersprungen,
 * solange es noch ungespielte gibt.
 */
export function planSpin(games, playedIds = []) {
  const segs = wheelSegments(games);
  const unplayed = games.filter((g) => !playedIds.includes(g.id));
  const pool = unplayed.length ? unplayed : games;
  const game = pool[Math.floor(Math.random() * pool.length)];
  const candidates = segs.map((s, i) => (s.gameId === game.id ? i : -1)).filter((i) => i >= 0);
  const segIndex = candidates[Math.floor(Math.random() * candidates.length)];
  const a = 360 / segs.length;
  const jitter = (Math.random() - 0.5) * a * 0.6;           // nicht immer exakt mittig
  const turns = 6 + Math.floor(Math.random() * 3);
  return {
    spinId: rid(6),
    gameId: game.id,
    segIndex,
    rotation: turns * 360 - (segIndex + 0.5) * a + jitter,
    duration: 7000,
  };
}

/* ---------------------------------------------------------------------
   SVG-Zeichnung (TV)
   --------------------------------------------------------------------- */

const R = 100;   // Radius der Segmente

function segPath(i, n) {
  const a = (2 * Math.PI) / n;
  const t1 = i * a - Math.PI / 2;
  const t2 = (i + 1) * a - Math.PI / 2;
  const p = (t) => `${(R * Math.cos(t)).toFixed(2)},${(R * Math.sin(t)).toFixed(2)}`;
  return `M0,0 L${p(t1)} A${R},${R} 0 0,1 ${p(t2)} Z`;
}

/**
 * Zeichnet das Rad in container und liefert Steuerfunktionen.
 * onTick wird bei jedem Segmentwechsel unter dem Zeiger aufgerufen.
 */
export function createWheel(container, segs, { onTick } = {}) {
  const n = segs.length;
  const a = 360 / n;
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  const segments = segs.map((s, i) => {
    const gold = i % 2 === 1;
    return `
      <path d="${segPath(i, n)}" fill="url(#${gold ? 'wSegGold' : 'wSegRed'})" stroke="url(#wGoldLine)" stroke-width="1.6"/>
      <g transform="rotate(${(i + 0.5) * a})">
        <text y="-62" text-anchor="middle" dominant-baseline="middle" font-size="24">${esc(s.icon)}</text>
        <text y="-36" text-anchor="middle" dominant-baseline="middle" class="w-label"
              fill="${gold ? '#5a1408' : '#ffe9a8'}" font-size="${s.label.length > 9 ? 7.5 : 9.5}">${esc(s.label.toUpperCase())}</text>
      </g>`;
  }).join('');

  const BULBS = 28;
  const bulbs = Array.from({ length: BULBS }, (_, i) => {
    const t = (i / BULBS) * 2 * Math.PI;
    return `<circle class="w-bulb w-bulb-${i % 2}" cx="${(108 * Math.cos(t)).toFixed(2)}" cy="${(108 * Math.sin(t)).toFixed(2)}" r="3.4"/>`;
  }).join('');

  container.innerHTML = `
  <svg class="wheel-svg" viewBox="-128 -136 256 268" aria-label="Glücksrad">
    <defs>
      <radialGradient id="wSegRed" cx="0" cy="0" r="100" gradientUnits="userSpaceOnUse">
        <stop offset="0" stop-color="#ff5a5f"/><stop offset=".55" stop-color="#b5132a"/><stop offset="1" stop-color="#6e0715"/>
      </radialGradient>
      <radialGradient id="wSegGold" cx="0" cy="0" r="100" gradientUnits="userSpaceOnUse">
        <stop offset="0" stop-color="#fff6d0"/><stop offset=".55" stop-color="#f0c45a"/><stop offset="1" stop-color="#b07a22"/>
      </radialGradient>
      <linearGradient id="wGoldLine" x1="0" y1="-1" x2="0" y2="1">
        <stop offset="0" stop-color="#fff2c0"/><stop offset=".5" stop-color="#c8902a"/><stop offset="1" stop-color="#ffe08a"/>
      </linearGradient>
      <linearGradient id="wRim" x1="0" y1="-120" x2="0" y2="120" gradientUnits="userSpaceOnUse">
        <stop offset="0" stop-color="#fff4cc"/><stop offset=".25" stop-color="#e2b04a"/><stop offset=".5" stop-color="#8e5d16"/>
        <stop offset=".75" stop-color="#e8bd57"/><stop offset="1" stop-color="#7a4d10"/>
      </linearGradient>
      <radialGradient id="wHub" cx="-.3" cy="-.3" r="1.2">
        <stop offset="0" stop-color="#fffbe6"/><stop offset=".4" stop-color="#f0c95c"/><stop offset="1" stop-color="#7a4d10"/>
      </radialGradient>
      <radialGradient id="wShine" cx="-.35" cy="-.55" r=".9">
        <stop offset="0" stop-color="#fff" stop-opacity=".38"/><stop offset=".6" stop-color="#fff" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="wBulb" cx=".35" cy=".3" r=".8">
        <stop offset="0" stop-color="#fff"/><stop offset=".35" stop-color="#fff3c0"/><stop offset=".8" stop-color="#ffc94a"/><stop offset="1" stop-color="#b8740f"/>
      </radialGradient>
      <filter id="wShadow" x="-30%" y="-30%" width="160%" height="160%">
        <feDropShadow dx="0" dy="6" stdDeviation="6" flood-color="#000" flood-opacity=".6"/>
      </filter>
      <filter id="wGlow" x="-50%" y="-50%" width="200%" height="200%">
        <feGaussianBlur stdDeviation="2.2" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
      </filter>
    </defs>
    <g filter="url(#wShadow)">
      <circle r="118" fill="#2a0409"/>
      <circle r="113" fill="none" stroke="url(#wRim)" stroke-width="11"/>
      <circle r="118" fill="none" stroke="#5a3a0a" stroke-width="1.5"/>
    </g>
    <g class="wheel-rotor">
      ${segments}
    </g>
    <circle r="100" fill="url(#wShine)" pointer-events="none"/>
    <circle r="101" fill="none" stroke="#5a3a0a" stroke-width="2"/>
    <g filter="url(#wGlow)">${bulbs}</g>
    <circle r="17" fill="url(#wHub)" stroke="#6e4a12" stroke-width="1.5"/>
    <circle r="7" fill="#b5132a" stroke="#ffe08a" stroke-width="1.5"/>
    <g class="wheel-pointer" filter="url(#wShadow)">
      <path d="M0,-90 L-13,-124 Q0,-131 13,-124 Z" fill="url(#wHub)" stroke="#6e4a12" stroke-width="1.5"/>
      <circle cy="-120" r="5" fill="#e8343f" stroke="#fff2c0" stroke-width="1.2"/>
    </g>
  </svg>`;

  const rotor = container.querySelector('.wheel-rotor');
  const pointer = container.querySelector('.wheel-pointer');
  let current = 0;      // aktuelle Endrotation in Grad
  let raf = 0;

  const setInstant = (deg) => {
    rotor.style.transition = 'none';
    rotor.style.transform = `rotate(${deg}deg)`;
    current = deg;
  };

  const readAngle = () => {
    const m = getComputedStyle(rotor).transform;
    if (!m || m === 'none') return 0;
    const v = m.match(/matrix\(([^)]+)\)/);
    if (!v) return 0;
    const [ca, sb] = v[1].split(',').map(Number);
    return Math.atan2(sb, ca) * 180 / Math.PI;
  };

  /** Dreht zum Ziel (Grad) in ms Millisekunden; Promise endet beim Stopp. */
  function spin(target, ms) {
    cancelAnimationFrame(raf);
    const start = ((current % 360) + 360) % 360;
    setInstant(start);
    void rotor.getBoundingClientRect();           // Neuberechnung erzwingen
    rotor.style.transition = `transform ${ms}ms cubic-bezier(.13,.72,.1,1)`;
    rotor.style.transform = `rotate(${target}deg)`;
    current = target;

    // Tick-Erkennung: Segmentgrenzen, die den Zeiger passieren
    let last = readAngle();
    let acc = start;
    let lastSeg = Math.floor(acc / a);
    const t0 = performance.now();
    return new Promise((resolve) => {
      const loop = () => {
        const ang = readAngle();
        let d = ang - last;
        if (d < -180) d += 360;
        if (d > 180) d -= 360;
        last = ang;
        acc += d;
        const seg = Math.floor(acc / a);
        if (seg !== lastSeg) {
          lastSeg = seg;
          onTick && onTick();
          pointer.classList.remove('tick');
          void pointer.getBoundingClientRect();
          pointer.classList.add('tick');
        }
        if (performance.now() - t0 < ms + 120) raf = requestAnimationFrame(loop);
        else resolve();
      };
      raf = requestAnimationFrame(loop);
    });
  }

  // Startstellung: Zeiger mittig über dem ersten Segment
  setInstant(-a / 2);

  return { spin, setInstant, get current() { return current; } };
}

/* =====================================================================
   Luftbrücke – TV
   Ein Strohhalm taucht in die linke Schale, saugt eine bunte Linse an,
   trägt sie rüber und lässt sie in die rechte Schale plumpsen.
   ===================================================================== */

import { mountLiveTv } from '../../js/core/live-game.js';

const COLORS = ['#e8434f', '#f5c042', '#3fbf7f', '#3b82f6', '#f97316', '#a855f7', '#ec4899', '#8b5a2b'];
// Linsen in der linken Schale: [x, y, Farbe]
const PILE = [
  [150, 300, 0], [178, 296, 1], [206, 302, 2], [234, 297, 3], [262, 301, 4],
  [164, 288, 5], [194, 285, 6], [224, 287, 7], [252, 289, 1], [208, 276, 3], [180, 278, 2], [238, 278, 0],
];
const lens = (x, y, c, cls = '') => `<ellipse class="${cls}" cx="${x}" cy="${y}" rx="15" ry="9" fill="${COLORS[c]}" stroke="rgba(0,0,0,.35)" stroke-width="2"/>
  <ellipse cx="${x - 4}" cy="${y - 3}" rx="6" ry="3" fill="rgba(255,255,255,.45)"/>`;

const bowl = (cx) => `
  <ellipse cx="${cx}" cy="300" rx="110" ry="22" fill="#3a0a12"/>
  <path d="M${cx - 110} 300 Q${cx - 100} 392 ${cx} 395 Q${cx + 100} 392 ${cx + 110} 300 Z" fill="url(#lbBowl)" stroke="#5a0410" stroke-width="4"/>
  <path d="M${cx - 80} 330 Q${cx - 60} 372 ${cx - 10} 380" fill="none" stroke="rgba(255,255,255,.3)" stroke-width="8" stroke-linecap="round"/>`;

const STAGE = `
  <svg class="lb-scene" viewBox="0 0 800 430" aria-hidden="true">
    <defs>
      <linearGradient id="lbBowl" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#fff3c4"/><stop offset=".45" stop-color="#f0c95c"/><stop offset="1" stop-color="#a8721f"/>
      </linearGradient>
      <pattern id="lbStripes" width="16" height="34" patternUnits="userSpaceOnUse" patternTransform="rotate(-35)">
        <rect width="16" height="34" fill="#fff"/><rect width="16" height="14" fill="#e8434f"/>
      </pattern>
    </defs>
    ${bowl(200)}
    ${PILE.map(([x, y, c]) => lens(x, y, c)).join('')}
    ${bowl(600)}
    <g class="lb-landed">${lens(578, 296, 3)}${lens(612, 299, 1)}</g>
    <!-- die Linse, die gerade fällt -->
    <g class="lb-drop"><ellipse class="lb-candy" cx="0" cy="0" rx="15" ry="9" stroke="rgba(0,0,0,.35)" stroke-width="2"/></g>
    <!-- Strohhalm mit angesaugter Linse an der Spitze -->
    <g class="lb-straw">
      <g class="lb-tilt">
        <rect x="-9" y="-210" width="18" height="210" rx="6" fill="url(#lbStripes)" stroke="rgba(0,0,0,.35)" stroke-width="2"/>
        <rect x="-9" y="-210" width="6" height="210" rx="3" fill="rgba(255,255,255,.35)"/>
        <g class="lb-carry"><ellipse class="lb-candy" cx="0" cy="8" rx="15" ry="9" stroke="rgba(0,0,0,.35)" stroke-width="2"/></g>
        <g class="lb-puff"><circle cx="-22" cy="-230" r="8"/><circle cx="18" cy="-240" r="6"/><circle cx="-4" cy="-252" r="5"/></g>
      </g>
    </g>
  </svg>`;

export default (el, ctx) => mountLiveTv(el, ctx, { stage: STAGE, caption: 'Ganz ruhig atmen …', cls: 'lb-tv' });

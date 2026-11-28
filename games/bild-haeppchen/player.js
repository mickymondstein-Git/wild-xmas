/* =====================================================================
   Bild-Häppchen – Handy: der gemeinsame rote Buzzer
   ===================================================================== */

import { mountBuzzer } from '../../js/core/buzzer.js';

export default function mount(el, ctx) {
  return mountBuzzer(el, ctx, {
    waiting(g) {
      if (g.step === 'idle' || g.imgIndex < 0) return { status: 'Gleich geht’s los …', hint: 'Das erste Bild kommt auf dem Fernseher.' };
      if (g.step === 'correct' || g.step === 'revealed') return { status: '👀 Aufgelöst!', hint: 'Gleich kommt das nächste Bild.' };
      if (g.step === 'running' && !g.runningSince) return { status: '⏸ Kurze Pause', hint: 'Gleich geht’s weiter.' };
      return null;
    },
  });
}

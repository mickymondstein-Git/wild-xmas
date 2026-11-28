/* =====================================================================
   Buzzer-Quiz – Handy
   Der rote Buzzer kommt aus dem gemeinsamen Bauteil js/core/buzzer.js.
   ===================================================================== */

import { mountBuzzer } from '../../js/core/buzzer.js';

export default function mount(el, ctx) {
  return mountBuzzer(el, ctx, {
    waiting(g) {
      if (!g.question) return { status: 'Gleich geht’s los …', hint: 'Die erste Frage kommt auf dem Fernseher.' };
      if (g.step === 'revealed') return { status: '👁 Lösung auf dem TV', hint: 'Gleich kommt die nächste Frage.' };
      return null;
    },
  });
}

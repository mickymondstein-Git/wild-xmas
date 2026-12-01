/* =====================================================================
   Spielmodul: LUFTBRÜCKE 🍬  (Arbeitstitel)
   ---------------------------------------------------------------------
   Ein Spiel im Raum, nicht am Bildschirm: Die Teams transportieren
   Schoko-Linsen mit dem Strohhalm (ansaugen, rübertragen, fallen
   lassen). Die Moderation erklärt die Regeln live und vergibt die
   Punkte am Tablet.

   Der TV zeigt eine Strohhalm-Animation und auf Wunsch Stoppuhr oder
   Countdown. Es gibt keine Fragen oder Bilder (noContent).

   Uhr, Punkte und Handy-Ansicht: js/core/live-game.js
   ===================================================================== */

import { liveSetup } from '../../js/core/live-game.js';

export default {
  id: 'luftbruecke',
  title: 'Luftbrücke',
  icon: '🍬',
  wheelLabel: 'Luftbrücke',
  noContent: true,
  rules: 'Läuft im Raum: Die Teams transportieren Schoko-Linsen mit dem Strohhalm. Du erklärst die Regeln, startest bei Bedarf Stoppuhr oder Countdown auf dem TV und vergibst die Punkte mit −/+.',
  styles: new URL('./style.css', import.meta.url).href,
  sample: null,
  contentLabel: () => 'ohne Inhalte',
  validateContent: () => ({ ok: true, items: [] }),
  setup: liveSetup,
  views: {
    tv: () => import('./tv.js'),
    host: () => import('./host.js'),
    player: () => import('./player.js'),
  },
};

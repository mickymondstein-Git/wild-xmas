/* =====================================================================
   Spielmodul: DOPPELPACK 🤝  (Arbeitstitel)
   ---------------------------------------------------------------------
   Ein Spiel im Raum, nicht am Bildschirm: Je zwei Personen binden mit
   je EINER Hand gemeinsam eine Schleife. Die Moderation erklärt die
   Regeln live und vergibt die Punkte am Tablet.

   Der TV zeigt eine Schleifen-Animation und auf Wunsch eine Stoppuhr.
   Es gibt keine Fragen oder Bilder (noContent).

   Uhr, Punkte und Handy-Ansicht: js/core/live-game.js
   ===================================================================== */

import { liveSetup } from '../../js/core/live-game.js';

export default {
  id: 'doppelpack',
  title: 'Doppelpack',
  icon: '🤝',
  defaultRounds: 1,
  roundUnit: '1 Runde = ein Durchgang (Runden zählst du per Knopf weiter)',
  noContent: true,
  rules: 'Läuft im Raum: Je zwei Personen binden mit je einer Hand gemeinsam eine Schleife. Du erklärst die Regeln, startest bei Bedarf Stoppuhr oder Countdown auf dem TV und vergibst die Punkte mit −/+.',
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

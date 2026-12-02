/* =====================================================================
   Spielmodul: LUFTBRÜCKE 🍬  (Arbeitstitel)
   ---------------------------------------------------------------------
   Ein Spiel im Raum, nicht am Bildschirm: ALLE Teams transportieren
   GLEICHZEITIG 2 Minuten lang Schoko-Linsen mit dem Strohhalm
   (ansaugen, rübertragen, fallen lassen). Danach zählt die Moderation
   und tippt pro Team die Anzahl ein – wer am meisten hat, gewinnt.

   Der TV zeigt eine Strohhalm-Animation und den 2:00-Countdown.
   Es gibt keine Fragen oder Bilder (noContent).

   Uhr, Punkte und Handy-Ansicht: js/core/live-game.js
   ===================================================================== */

import { liveSetupWith } from '../../js/core/live-game.js';

export default {
  id: 'luftbruecke',
  title: 'Luftbrücke',
  icon: '🍬',
  defaultRounds: 1,
  roundUnit: '1 Runde = ein 2-Minuten-Durchgang (Runden zählst du per Knopf weiter)',
  noContent: true,
  rules: 'Läuft im Raum: Alle Teams transportieren gleichzeitig 2 Minuten lang Schoko-Linsen mit dem Strohhalm. Du startest den Countdown, danach zählst du und tippst pro Team die Anzahl ein – wer am meisten hat, gewinnt.',
  styles: new URL('./style.css', import.meta.url).href,
  sample: null,
  contentLabel: () => 'ohne Inhalte',
  validateContent: () => ({ ok: true, items: [] }),
  setup: liveSetupWith(120000),     // 2:00 Countdown voreingestellt
  views: {
    tv: () => import('./tv.js'),
    host: () => import('./host.js'),
    player: () => import('./player.js'),
  },
};

/* =====================================================================
   Wild Xmas – Liste aller Spiele
   ---------------------------------------------------------------------
   NEUES SPIEL HINZUFÜGEN:
     1. Ordner games/<spiel-id>/ anlegen (am besten buzzer-quiz kopieren)
     2. Hier eine import-Zeile ergänzen und das Spiel in GAMES eintragen.
   Kacheln, Glücksrad und Moderation bauen sich daraus automatisch.
   ===================================================================== */

import buzzerQuiz from './buzzer-quiz/index.js';

export const GAMES = [
  buzzerQuiz,
];

export const getGame = (id) => GAMES.find((g) => g.id === id) || null;

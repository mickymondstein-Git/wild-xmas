/* =====================================================================
   Wild Xmas – Liste aller Spiele
   ---------------------------------------------------------------------
   NEUES SPIEL HINZUFÜGEN:
     1. Ordner games/<spiel-id>/ anlegen (am besten buzzer-quiz kopieren)
     2. Hier eine import-Zeile ergänzen und das Spiel in GAMES eintragen.
   Kacheln, Glücksrad und Moderation bauen sich daraus automatisch.
   ===================================================================== */

import bildHaeppchen from './bild-haeppchen/index.js';
import buzzerQuiz from './buzzer-quiz/index.js';
import doppelpack from './doppelpack/index.js';
import luftbruecke from './luftbruecke/index.js';
import pokerFace from './poker-face/index.js';
import rankingDuell from './ranking-duell/index.js';
import refrain from './refrain/index.js';

export const GAMES = [
  bildHaeppchen,
  pokerFace,
  refrain,
  rankingDuell,
  doppelpack,
  luftbruecke,
  buzzerQuiz,     // klassisches Quiz – in der Hinterhand
];

export const getGame = (id) => GAMES.find((g) => g.id === id) || null;

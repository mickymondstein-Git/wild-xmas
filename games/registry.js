/* =====================================================================
   Wild Xmas – Liste aller Spiele
   ---------------------------------------------------------------------
   NEUES SPIEL HINZUFÜGEN:
     1. Ordner games/<spiel-id>/ anlegen (am besten poker-face kopieren)
     2. Hier eine import-Zeile ergänzen und das Spiel in GAMES eintragen.
   Kacheln, Ablauf und Moderation bauen sich daraus automatisch.
   ===================================================================== */

import bildHaeppchen from './bild-haeppchen/index.js';
import doppelpack from './doppelpack/index.js';
import doppeltNicht from './doppelt-nicht/index.js';
import grauzone from './grauzone/index.js';
import gleichGedacht from './gleich-gedacht/index.js';
import klugscheisser from './klugscheisser/index.js';
import luftbruecke from './luftbruecke/index.js';
import pantomime from './pantomime/index.js';
import pokerFace from './poker-face/index.js';
import rankingDuell from './ranking-duell/index.js';
import refrain from './refrain/index.js';

export const GAMES = [
  bildHaeppchen,
  gleichGedacht,
  pokerFace,
  refrain,
  rankingDuell,
  doppelpack,
  luftbruecke,
  pantomime,
  doppeltNicht,
  grauzone,
  klugscheisser,
];

export const getGame = (id) => GAMES.find((g) => g.id === id) || null;

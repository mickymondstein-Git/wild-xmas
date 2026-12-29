/* =====================================================================
   Wild Xmas – Ablauf des Abends & Runden
   ---------------------------------------------------------------------
   Die Moderation legt die Reihenfolge der Spiele selbst fest (kein
   Glücksrad mehr) und pro Spiel die Zahl der Runden.

   rooms/{id}/meta/plan       [{ id, rounds }]   Reihenfolge + Runden
   rooms/{id}/meta/revealed   { gameId: true }   schon aufgerufen → Name
                                                 auf der TV-Kachel sichtbar
   rooms/{id}/meta/freiwahl   true               alle Namen von Anfang an sichtbar,
                                                 die Moderation wählt jedes Spiel frei
   rooms/{id}/game/rounds     geplante Runden des laufenden Spiels
                              (＋ Zusatzrunde erhöht sie)
   rooms/{id}/game/roundNo    nur bei Spielen ohne eigene Rundenzählung
                              (Live-Spiele): laufende Runde, per Knopf

   Was eine Runde ist, sagt jedes Spiel selbst:
     roundUnit             Text für die Moderation („1 Runde = 1 Bild“)
     defaultRounds         Vorschlag, solange nichts eingestellt ist
     roundsDone(game, s)   wie viele Runden schon fertig gespielt sind
   ===================================================================== */

import { GAMES, getGame } from '../../games/registry.js';

export const MAX_ROUNDS = 30;

const clampRounds = (n) => Math.max(1, Math.min(MAX_ROUNDS, Math.round(Number(n) || 1)));

/** Ablauf des Abends: gespeicherte Reihenfolge, sonst alle Spiele in Registry-Reihenfolge. */
export function planOf(state) {
  const raw = state.meta?.plan;
  const list = Array.isArray(raw) ? raw : raw && typeof raw === 'object' ? Object.values(raw) : null;
  if (!list) return GAMES.map((g) => ({ id: g.id, rounds: clampRounds(g.defaultRounds || 1) }));
  const seen = new Set();
  return list
    .filter((e) => e && getGame(e.id) && !seen.has(e.id) && seen.add(e.id))
    .map((e) => ({ id: e.id, rounds: clampRounds(e.rounds ?? getGame(e.id).defaultRounds) }));
}

/** Freie Wahl: Die TV-Tafel zeigt alle Namen, es gibt kein festes „nächstes Spiel“. */
export const isFreeChoice = (state) => !!state.meta?.freiwahl;

/** Spiele, die (noch) nicht im Ablauf stehen. */
export const unplannedGames = (state) => {
  const ids = new Set(planOf(state).map((e) => e.id));
  return GAMES.filter((g) => !ids.has(g.id));
};

/** Geplante Runden für ein Spiel (auch wenn es nicht im Ablauf steht). */
export function plannedRounds(state, gameId) {
  const e = planOf(state).find((x) => x.id === gameId);
  return clampRounds(e ? e.rounds : getGame(gameId)?.defaultRounds || 1);
}

/** Letzte Wertung eines Spiels (falls schon gespielt). */
export function lastMatchOf(state, gameId) {
  return Object.values(state.matches || {})
    .filter((m) => m.gameId === gameId)
    .sort((a, b) => (a.matchNo ?? 0) - (b.matchNo ?? 0))
    .at(-1) || null;
}

/** Nächstes Spiel laut Ablauf, das noch nicht gespielt wurde. */
export function nextPlanned(state) {
  return planOf(state).find((e) => !lastMatchOf(state, e.id) && state.game?.id !== e.id) || null;
}

/**
 * Rundenstand des laufenden Spiels.
 * → { planned, done, current, finished, manual }
 *   current  Runde, die gerade läuft bzw. als Nächstes kommt (1 …)
 *   finished alle geplanten Runden sind gespielt
 *   manual   Spiel zählt nicht selbst (Live-Spiele) → Knopf „Nächste Runde“
 */
export function roundInfo(state) {
  const g = state.game;
  if (!g) return null;
  const def = getGame(g.id);
  const planned = clampRounds(g.rounds ?? plannedRounds(state, g.id));
  const manual = typeof def?.roundsDone !== 'function';
  let done;
  if (manual) done = Math.max(0, (Number(g.roundNo) || 1) - 1);
  else {
    try { done = Math.max(0, Number(def.roundsDone(g, state)) || 0); } catch { done = 0; }
  }
  // Live-Spiele: „fertig“ heißt hier „die letzte Runde läuft“ – gewertet wird danach von Hand.
  const finished = manual ? (Number(g.roundNo) || 1) >= planned : done >= planned;
  const current = manual ? Math.min(Number(g.roundNo) || 1, planned) : Math.min(done + 1, planned);
  return { planned, done, current, finished, manual };
}

/* =====================================================================
   Wild Xmas – Gesamtwertung
   ---------------------------------------------------------------------
   Regel: Wer das n-te gespielte Spiel gewinnt, bekommt n Punkte
   (Spiel 1 → 1 Punkt, Spiel 2 → 2 Punkte …).
   Gespeichert wird jedes gewonnene Spiel unter rooms/{id}/matches,
   Korrekturen der Moderation unter rooms/{id}/bonus.
   Der Punktestand wird daraus berechnet – so bleibt er nachvollziehbar
   und lässt sich jederzeit korrigieren.
   ===================================================================== */

import { sortedTeams } from './teams.js';

/** Punkte pro Team: { teamId: punkte } */
export function totals(state) {
  const t = {};
  for (const id of Object.keys(state.teams || {})) t[id] = 0;
  for (const m of Object.values(state.matches || {})) {
    if (m.winnerTeamId in t) t[m.winnerTeamId] += Number(m.points) || 0;
  }
  for (const b of Object.values(state.bonus || {})) {
    if (b.teamId in t) t[b.teamId] += Number(b.delta) || 0;
  }
  return t;
}

/** Teams nach Punkten sortiert, mit Platz (gleiche Punkte = gleicher Platz). */
export function ranking(state) {
  const pts = totals(state);
  const list = sortedTeams(state.teams).map((t) => ({ ...t, points: pts[t.id] || 0 }));
  list.sort((a, b) => b.points - a.points || (a.order ?? 0) - (b.order ?? 0));
  let place = 0, last = null;
  list.forEach((t, i) => {
    if (t.points !== last) { place = i + 1; last = t.points; }
    t.place = place;
  });
  return list;
}

/** Anzahl bereits gewerteter Spiele. */
export const matchCount = (state) => Object.keys(state.matches || {}).length;

/** Welche Nummer bekommt das nächste Spiel? (= Punkte für den Sieg) */
export const nextMatchNo = (state) => matchCount(state) + 1;

/** Liste der gewerteten Spiele, älteste zuerst. */
export function matchList(state) {
  return Object.entries(state.matches || {})
    .map(([key, m]) => ({ key, ...m }))
    .sort((a, b) => (a.matchNo ?? 0) - (b.matchNo ?? 0));
}

/**
 * Wer führt im laufenden Spiel? Ausgewertet wird game.roundScores
 * (der spielinterne Zähler). Liefert { leaders: [teamId…], unique, best }.
 * Im Tiebreak zählen nur die beteiligten Teams.
 */
export function gameLeaders(state) {
  const g = state.game || {};
  const scores = g.roundScores || {};
  let ids = Object.keys(state.teams || {});
  if (g.tiebreakTeams) ids = ids.filter((id) => g.tiebreakTeams[id]);
  let best = -Infinity;
  for (const id of ids) best = Math.max(best, Number(scores[id]) || 0);
  const leaders = ids.filter((id) => (Number(scores[id]) || 0) === best);
  return { leaders, unique: leaders.length === 1, best: best === -Infinity ? 0 : best };
}

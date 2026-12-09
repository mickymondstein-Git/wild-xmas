/* =====================================================================
   Spielmodul: GRAUZONE 🌗
   ---------------------------------------------------------------------
   Die Teams sind abwechselnd dran. Der TV zeigt ein Gegensatzpaar als
   Skala 1 … 10 („alt ◀──▶ jung“). Eine Person des Teams (reihum) bekommt
   geheim aufs Handy eine Zahl (2–9 häufig, 1 und 10 selten) und nennt laut
   einen Begriff, der an diese Stelle der Skala passt.
   Das Team berät und tippt eine Zahl → die Moderation gibt sie ein.
   Das andere Team sagt „zu hoch“, „stimmt genau“ oder „zu niedrig“ →
   Moderation gibt es ein. Dann Auflösung:
     Team am Zug:  genau 3 Punkte · 1 daneben 2 · 2 daneben 1 · sonst 0
     Gegner:       richtige Einschätzung 1 Punkt
   Bei mehr als zwei Teams schätzt das nächste Team in der Reihe ein.

   Datenstruktur (rooms/{id}/game, öffentlich):
     step     'idle' | 'clue' | 'reveal'
     turn     laufender Zug (0 …) · round · team · counterTeam · giver (uid)
     links / rechts   das Gegensatzpaar
     guess    Tipp des Teams am Zug (1–10)
     call     'hoeher' | 'genau' | 'tiefer'  (Einschätzung des Gegners: echte Zahl liegt …)
     target   die Zahl – erst bei der Auflösung öffentlich
     award    { [teamId]: punkte } dieses Zugs (verbucht)
   rooms/{id}/private/{giver}: { gz: { zahl, turn } }   ← nur die Person selbst
   hostOnly/{id}/game: { pairs: [{ links, rechts }] (gemischt), pIdx, target }
   library/grauzone: [{ links, rechts }]
   ===================================================================== */

import { shuffle } from '../gleich-gedacht/index.js';

import { activeTeamCount } from '../../js/core/picks.js';

export const ID = 'grauzone';

/** Zufallszahl 1–10: 2–9 je 11,25 %, 1 und 10 je 5 %. */
export function drawNumber(rnd = Math.random) {
  const r = rnd();
  if (r < 0.05) return 1;
  if (r >= 0.95) return 10;
  return 2 + Math.min(7, Math.floor(((r - 0.05) / 0.9) * 8));
}

/** Punkte fürs Team am Zug. */
export const guessPoints = (guess, target) => [3, 2, 1][Math.abs(guess - target)] || 0;
/** Richtige Einschätzung des Gegners? (call = wo die echte Zahl liegt, verglichen mit dem Tipp) */
export const callRight = (call, guess, target) =>
  (call === 'genau' && guess === target) || (call === 'hoeher' && target > guess) || (call === 'tiefer' && target < guess);
export const CALLS = {
  hoeher: { label: 'Tipp zu niedrig', short: 'zu niedrig', arrow: '⬆' },
  genau: { label: 'Tipp stimmt genau', short: 'genau!', arrow: '🎯' },
  tiefer: { label: 'Tipp zu hoch', short: 'zu hoch', arrow: '⬇' },
};

export default {
  id: ID,
  title: 'Grauzone',
  icon: '🌗',
  defaultRounds: 3,
  roundUnit: '1 Runde = jedes Team ist einmal dran',
  itemsPerRound: (s) => activeTeamCount(s),   // jedes Team ist pro Runde einmal dran
  roundsDone: (g, s) => {
    const ids = Object.keys(s.teams || {}).filter((id) =>
      (!g.tiebreakTeams || g.tiebreakTeams[id]) &&
      Object.values(s.players || {}).some((p) => p.approved && p.teamId === id));
    const n = ids.length || 1;
    const finished = g.step === 'reveal' ? (g.turn || 0) + 1 : g.step === 'idle' ? 0 : (g.turn || 0);
    return Math.floor(finished / n);
  },
  rules: 'Die Teams sind abwechselnd dran. Der TV zeigt ein Gegensatzpaar als Skala von 1 bis 10. Eine Person des Teams am Zug (reihum) bekommt geheim eine Zahl aufs Handy und nennt laut einen Begriff, der an diese Stelle passt. Das Team berät und sagt seinen Tipp – du tippst ihn ein. Dann sagt das andere Team: Tipp zu hoch, stimmt genau oder zu niedrig – auch das tippst du ein. Auflösung: genau getroffen 3 Punkte, 1 daneben 2, 2 daneben 1. Richtige Einschätzung des Gegners: 1 Punkt.',
  styles: new URL('./style.css', import.meta.url).href,
  sample: new URL('./beispiel.json', import.meta.url).href,
  contentEditLabel: '✏️ Gegensatzpaare bearbeiten',

  contentLabel: (n) => `${n} ${n === 1 ? 'Gegensatzpaar' : 'Gegensatzpaare'}`,

  /** Erwartet: [ { "links": "alt", "rechts": "jung" } ] oder [ "alt – jung" ] */
  validateContent(raw) {
    if (!Array.isArray(raw)) return { ok: false, error: 'Erwartet wird eine Liste: [ { "links": "alt", "rechts": "jung" } ]' };
    const items = raw
      .map((p) => {
        if (typeof p === 'string') {
          const [l, r] = p.split(/\s*(?:◀─*▶|<->|–|—|\s-\s|\|)\s*/);
          return { links: String(l || '').trim(), rechts: String(r || '').trim() };
        }
        return { links: String(p?.links ?? '').trim(), rechts: String(p?.rechts ?? '').trim() };
      })
      .map((p) => ({ links: p.links.slice(0, 60), rechts: p.rechts.slice(0, 60) }))
      .filter((p) => p.links && p.rechts);
    if (!items.length) return { ok: false, error: 'Keine Gegensatzpaare gefunden.' };
    return { ok: true, items };
  },

  setup({ content, ordered }) {
    return {
      public: { step: 'idle', turn: 0 },
      hostOnly: { pairs: (ordered ? (a) => a : shuffle)(content.map((p) => ({ links: p.links, rechts: p.rechts }))), pIdx: -1, target: null },
    };
  },

  views: {
    tv: () => import('./tv.js'),
    host: () => import('./host.js'),
    player: () => import('./player.js'),
    content: () => import('./content.js'),
  },
};

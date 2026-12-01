/* =====================================================================
   Spielmodul: FUNKSTILLE 🤫  (Arbeitstitel – Pantomime)
   ---------------------------------------------------------------------
   Ein Team ist 2 Minuten dran: Eine Person stellt einen Begriff
   pantomimisch dar, der Rest rät. Nach jedem Treffer stellt die
   NÄCHSTE Person dar (das Team wechselt selbst durch).
   Die Begriffe stehen NUR auf dem Tablet der Moderation (gedrückt halten zum Anzeigen) – die
   Moderation zeigt sie der Person, die dran ist.
     ✓ Erraten     → +1 fürs Team, nächster Begriff
     ⏭ Überspringen → nächster Begriff (ohne Punkt)
   Jedes Team ist zwei Runden lang dran (mit wechselnden Personen).

   Reihenfolge: Zug n → Runde = n ÷ Teams, Team = Teams[n mod Teams].
   Personen werden nicht erfasst – nur Teams.

   Datenstruktur (rooms/{id}/game, öffentlich – OHNE Begriffe):
     step      'idle' | 'ready' | 'play' | 'over'
     rounds    Anzahl Runden (2, „Zusatzrunde“ erhöht)
     turn      laufender Zug (0 …)
     team      welches Team gerade dran ist
     timer     { running, startAt, elapsed, limit }  (js/core/live-game.js)
     guessed   [Begriff …]  erratene Begriffe dieses Zugs (erst NACH dem Erraten öffentlich)
     skipped   Anzahl übersprungen
     hit / skip { at }  für Sound & Animation
     kategorie Themengebiet des aktuellen Begriffs (öffentlich – hilft beim Raten)
   hostOnly/{id}/game: { terms: [{ begriff, kategorie }] (gemischt), termIdx, current }
   library/pantomime: [{ begriff, kategorie }]

   Themengebiete (KATEGORIEN): Filmtitel, Prominente, Sprichwörter &
   Redewendungen, Songtitel. Die Begriffe werden über alle Gebiete
   gemischt gezogen; das Gebiet steht groß auf dem TV.
   ===================================================================== */

export const ID = 'pantomime';

export const KATEGORIEN = [
  { id: 'film', label: 'Filmtitel', icon: '🎬' },
  { id: 'promi', label: 'Prominente', icon: '⭐' },
  { id: 'spruch', label: 'Sprichwörter & Redewendungen', icon: '💬' },
  { id: 'song', label: 'Songtitel', icon: '🎵' },
];
export const kat = (id) => KATEGORIEN.find((k) => k.id === id) || null;
/** Themengebiet aus Text oder Kennung erkennen (für JSON-Uploads). */
function katId(v) {
  const s = String(v || '').toLowerCase();
  if (!s) return '';
  if (kat(s)) return s;
  if (s.startsWith('film')) return 'film';
  if (s.startsWith('prom') || s.startsWith('pers')) return 'promi';
  if (s.startsWith('sprich') || s.startsWith('rede') || s.startsWith('spruch')) return 'spruch';
  if (s.startsWith('song') || s.startsWith('lied') || s.startsWith('musik')) return 'song';
  return '';
}
export const TURN_MS = 120000;
export const ROUNDS = 2;

export function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export default {
  id: ID,
  title: 'Funkstille',
  icon: '🤫',
  wheelLabel: 'Funkstille',
  rules: 'Pantomime: Ein Team ist 2 Minuten dran, nach jedem erratenen Begriff stellt die nächste Person dar. Begriffe (Filmtitel, Prominente, Sprichwörter & Redewendungen, Songtitel – das Gebiet steht auf dem TV). Die Begriffe siehst nur du am Tablet (gedrückt halten) – zeig sie der Person. ✓ Erraten = +1 und nächster Begriff, ⏭ Überspringen = nächster ohne Punkt. Jedes Team ist zweimal dran.',
  styles: new URL('./style.css', import.meta.url).href,
  sample: new URL('./beispiel.json', import.meta.url).href,
  contentEditLabel: '✏️ Begriffe bearbeiten',

  contentLabel: (n) => `${n} ${n === 1 ? 'Begriff' : 'Begriffe'}`,

  /** Erwartet: [ { "begriff": "…", "kategorie": "film" | "promi" | "spruch" | "song" } ] */
  validateContent(raw) {
    if (!Array.isArray(raw)) return { ok: false, error: 'Erwartet wird eine Liste: [ { "begriff": "…", "kategorie": "film" } ]' };
    const items = raw
      .map((b) => ({
        begriff: String(typeof b === 'string' ? b : b?.begriff ?? b?.text ?? '').trim().slice(0, 120),
        kategorie: katId(typeof b === 'object' ? b?.kategorie ?? b?.category : ''),
      }))
      .filter((b) => b.begriff);
    if (!items.length) return { ok: false, error: 'Keine Begriffe gefunden.' };
    return { ok: true, items };
  },

  setup({ content }) {
    return {
      public: {
        step: 'idle', rounds: ROUNDS, turn: 0, termTotal: content.length,
        timer: { running: false, startAt: 0, elapsed: 0, limit: TURN_MS },
      },
      hostOnly: { terms: shuffle(content.map((b) => ({ begriff: b.begriff, kategorie: b.kategorie || '' }))), termIdx: -1, current: null },
    };
  },

  views: {
    tv: () => import('./tv.js'),
    host: () => import('./host.js'),
    player: () => import('./player.js'),
    content: () => import('./content.js'),
  },
};

/* =====================================================================
   Spielmodul: FUNKSTILLE 🤫  (Arbeitstitel – Korken & Pantomime)
   ---------------------------------------------------------------------
   Ein Team ist 2 Minuten dran: Eine Person erklärt bzw. stellt einen
   Begriff dar, der Rest rät. Der Modus wechselt je Runde (MODI):
     Runde 1 🍾 Korken    – Korken im Mund, NUR Worte, keine Gesten
     Runde 2 🤫 Pantomime – kein Wort, nur darstellen
   (Zusatzrunden wechseln weiter ab.) Die Begriffe passen für beides.
   Wann die NÄCHSTE Person dran ist (das Team wechselt selbst durch):
     Korken    – nach 3 Begriffen am Stück (erratene UND übersprungene zählen),
                 damit nicht ständig der Korken gewechselt wird
     Pantomime – nach jedem erratenen Begriff
   Die Begriffe stehen NUR auf dem Tablet der Moderation (gedrückt halten zum Anzeigen) – die
   Moderation zeigt sie der Person, die dran ist.
     ✓ Erraten     → +1 fürs Team, nächster Begriff
     ⏭ Überspringen → nächster Begriff (ohne Punkt)
   Jedes Team ist zwei Runden lang dran (mit wechselnden Personen).

   Reihenfolge: Zug n → Runde = n ÷ Teams, Team = Teams[n mod Teams].
   Personen werden nicht erfasst – nur Teams.

   Datenstruktur (rooms/{id}/game, öffentlich – OHNE Begriffe):
     step      'idle' | 'ready' | 'play' | 'over'
     rounds    Anzahl Runden (aus dem Ablauf; „＋ Zusatzrunde“ in der Moderation erhöht)
     turn      laufender Zug (0 …)
     team      welches Team gerade dran ist
     timer     { running, startAt, elapsed, limit }  (js/core/live-game.js)
     guessed   [Begriff …]  erratene Begriffe dieses Zugs (erst NACH dem Erraten öffentlich)
     skipped   Anzahl übersprungen
     personCount  Begriffe der aktuellen Person (Korken: bis 3, dann 0)
     hit / skip { at, next }  für Sound & Animation; next = jetzt ist die nächste Person dran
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
/** Modus je Runde: gerade Runden (1., 3. …) Korken, ungerade Pantomime. */
export const MODI = [
  { id: 'korken', icon: '🍾', label: 'Korken-Runde', tv: 'Korken rein – nur Worte!', perPerson: 3, skipCounts: true,
    rule: 'Korken in den Mund und den Begriff nur mit Worten erklären – keine Gesten. Der Begriff und Teile davon sind tabu. Jede Person erklärt 3 Begriffe am Stück (übersprungene zählen mit), dann ist die nächste dran.' },
  { id: 'pantomime', icon: '🤫', label: 'Pantomime-Runde', tv: 'kein Wort – nur darstellen!', perPerson: 1, skipCounts: false,
    rule: 'Den Begriff nur pantomimisch darstellen – kein Wort, keine Geräusche. Nach jedem erratenen Begriff ist die nächste Person dran.' },
];
export const modus = (round) => MODI[(Number(round) || 0) % MODI.length];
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
  defaultRounds: 2,
  roundUnit: '1 Runde = jedes Team ist einmal 2 Minuten dran',
  /** Abgeschlossene Züge ÷ Teams. */
  roundsDone: (g, s) => {
    const ids = Object.keys(s.teams || {}).filter((id) =>
      (!g.tiebreakTeams || g.tiebreakTeams[id]) &&
      Object.values(s.players || {}).some((p) => p.approved && p.teamId === id));
    const n = ids.length || 1;
    const finishedTurns = g.step === 'over' ? (g.turn || 0) + 1 : g.step === 'idle' ? 0 : (g.turn || 0);
    return Math.floor(finishedTurns / n);
  },
  rules: 'Runde 1 Korken (Korken im Mund, nur Worte, keine Gesten), Runde 2 Pantomime (kein Wort). Ein Team ist 2 Minuten dran. Korken: jede Person erklärt 3 Begriffe am Stück (übersprungene zählen mit), dann wechselt sie. Pantomime: nach jedem erratenen Begriff ist die nächste Person dran. Begriffe (Filmtitel, Prominente, Sprichwörter & Redewendungen, Songtitel – das Gebiet steht auf dem TV). Die Begriffe siehst nur du am Tablet (gedrückt halten) – zeig sie der Person. ✓ Erraten = +1 und nächster Begriff, ⏭ Überspringen = nächster ohne Punkt. Jede Runde ist jedes Team einmal dran; die Rundenzahl legst du im Ablauf fest.',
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

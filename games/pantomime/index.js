/* =====================================================================
   Spielmodul: FUNKSTILLE 🤫  (Arbeitstitel – Korken & Pantomime)
   ---------------------------------------------------------------------
   Ein Team ist 3 Minuten dran (MODI.ms): Eine Person erklärt bzw. stellt einen
   Begriff dar, der Rest rät. Modus je Runde (MODI):
     Runde 1      🤫 Pantomime  – kein Wort, nur darstellen
     Runde 2      🍾 Korken     – Korken im Mund, NUR Worte, keine Gesten
     Runde 3      🦴 Neandertal – NUR einsilbige Wörter, keine Gesten
                  (Zusatzrunden wechseln Korken / Neandertal ab)
     Neandertal: Fällt ein mehrsilbiges Wort, tippt die Moderation
     „❌ Regelverstoß“ – Begriff verloren (kein Punkt), nächster Begriff.
   Zwei Begriffs-Töpfe: Pantomime zieht aus den Pantomime-Kategorien
   (Tätigkeiten, Berufe, Sport, Tiere, Dinge), Korken und Neandertal aus dem Rest
   (Filme, Promis, Sprüche, Songs). Ist ein Topf leer, hilft der andere aus.
   Wann die NÄCHSTE Person dran ist (das Team wechselt selbst durch):
     Korken/Neandertal – nach 3 Begriffen am Stück (erratene, übersprungene und Regelverstöße zählen),
                 damit nicht ständig der Korken gewechselt wird
     Pantomime – nach jedem erratenen Begriff
   Die Begriffe stehen NUR auf dem Tablet der Moderation (gedrückt halten zum Anzeigen) – die
   Moderation zeigt sie der Person, die dran ist.
     ✓ Erraten     → +1 fürs Team, nächster Begriff
     ⏭ Überspringen → nächster Begriff (ohne Punkt)
   Jedes Team ist pro Runde einmal dran (mit wechselnden Personen).
   Neandertal ist zurzeit AUS (Schalter NEANDERTAL): Zusatzrunden wechseln
   dann zwischen Pantomime und Korken.

   Reihenfolge: Zug n → Runde = n ÷ Teams, Team = Teams[n mod Teams].
   Personen werden nicht erfasst – nur Teams.

   Datenstruktur (rooms/{id}/game, öffentlich – OHNE Begriffe):
     step      'idle' | 'ready' | 'play' | 'over'
     rounds    Anzahl Runden (aus dem Ablauf; „＋ Zusatzrunde“ in der Moderation erhöht)
     turn      laufender Zug (0 …)
     team      welches Team gerade dran ist
     timer     { running, startAt, elapsed, limit }  (js/core/live-game.js)
     guessed   [Begriff …]  erratene Begriffe dieses Zugs (erst NACH dem Erraten öffentlich)
     skipped   Anzahl übersprungen (inkl. Regelverstöße)
     fouls     davon Regelverstöße (Neandertal)
     personCount  Begriffe der aktuellen Person (Korken: bis 3, dann 0)
     hit / skip { at, next, foul? }  für Sound & Animation; next = jetzt ist die nächste Person dran
     kategorie Themengebiet des aktuellen Begriffs (öffentlich – hilft beim Raten)
   hostOnly/{id}/game: { terms: [{ begriff, kategorie }] (Korken-Topf, gemischt), termIdx,
                         pmTerms (Pantomime-Topf, gemischt), pmIdx, current }
   library/pantomime: [{ begriff, kategorie }]

   Themengebiete (KATEGORIEN): Korken – Filmtitel, Prominente, Sprichwörter &
   Redewendungen, Songtitel; Pantomime – Tätigkeiten & Situationen, Berufe,
   Sport, Tiere, Dinge & Maschinen. Innerhalb eines Topfs wird gemischt
   gezogen; das Gebiet steht groß auf dem TV.
   ===================================================================== */

export const ID = 'pantomime';

export const KATEGORIEN = [
  { id: 'film', label: 'Filmtitel', icon: '🎬' },
  { id: 'promi', label: 'Prominente', icon: '⭐' },
  { id: 'spruch', label: 'Sprichwörter & Redewendungen', icon: '💬' },
  { id: 'song', label: 'Songtitel', icon: '🎵' },
  { id: 'taetig', label: 'Tätigkeiten & Situationen', icon: '🏃', pool: 'pantomime' },
  { id: 'beruf', label: 'Berufe', icon: '👷', pool: 'pantomime' },
  { id: 'sport', label: 'Sport', icon: '🏅', pool: 'pantomime' },
  { id: 'tier', label: 'Tiere', icon: '🐾', pool: 'pantomime' },
  { id: 'ding', label: 'Dinge & Maschinen', icon: '⚙️', pool: 'pantomime' },
];
/** Gehört der Begriff in den Pantomime-Topf? */
export const isPantomime = (b) => kat(b?.kategorie)?.pool === 'pantomime';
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
  if (s.startsWith('tät') || s.startsWith('taet') || s.startsWith('tat') || s.startsWith('situ')) return 'taetig';
  if (s.startsWith('beruf')) return 'beruf';
  if (s.startsWith('sport')) return 'sport';
  if (s.startsWith('tier')) return 'tier';
  if (s.startsWith('ding') || s.startsWith('masch') || s.startsWith('gegen')) return 'ding';
  return '';
}
/** Neandertal-Runde mitspielen? false = nur Pantomime und Korken. */
export const NEANDERTAL = false;
/** Modus je Runde: 1. Pantomime, 2. Korken, 3. Neandertal – Zusatzrunden wechseln Korken/Neandertal ab.
 *  Ohne Neandertal: Pantomime und Korken im Wechsel. */
export const MODI = [
  { id: 'pantomime', icon: '🤫', title: 'Pantomime', label: 'Pantomime-Runde', tv: 'kein Wort – nur darstellen!', ms: 180000, perPerson: 1, skipCounts: false,
    ready: 'Psst!', switchHint: 'Die nächste Person stellt dar',
    tvRule: 'Kein Wort, kein Geräusch – nur darstellen! Nach jedem Treffer: die nächste Person.',
    rule: 'Den Begriff nur pantomimisch darstellen – kein Wort, keine Geräusche. Nach jedem erratenen Begriff ist die nächste Person dran.' },
  { id: 'korken', icon: '🍾', title: 'Korken', label: 'Korken-Runde', tv: 'Korken rein – nur Worte!', ms: 180000, perPerson: 3, skipCounts: true,
    ready: 'Korken rein!', switchHint: 'Korken an die nächste Person',
    tvRule: 'Korken in den Mund – nur Worte, keine Gesten! Nach 3 Begriffen: Spielerwechsel.',
    rule: 'Korken in den Mund und den Begriff nur mit Worten erklären – keine Gesten. Der Begriff und Teile davon sind tabu. Jede Person erklärt 3 Begriffe am Stück (übersprungene zählen mit), dann ist die nächste dran.' },
  { id: 'neandertal', icon: '🦴', title: 'Neandertal', label: 'Neandertal-Runde', tv: 'nur Wörter mit einer Silbe!', ms: 180000, perPerson: 3, skipCounts: true, foul: true,
    ready: 'Ugh – eine Silbe!', switchHint: 'Die nächste Person erklärt',
    tvRule: 'Nur Wörter mit EINER Silbe – keine Gesten! Ein Wort mit mehr Silben: Begriff weg. Nach 3 Begriffen: Spielerwechsel.',
    rule: 'Den Begriff nur mit einsilbigen Wörtern erklären („Mann, Hut, groß, rot …“) – keine Gesten. Der Begriff und Teile davon sind tabu. Fällt ein Wort mit mehr Silben, tippst du ❌ Regelverstoß: Begriff verloren, nächster Begriff. Jede Person erklärt 3 Begriffe am Stück, dann ist die nächste dran.' },
];
export const modus = (round) => {
  const r = Number(round) || 0;
  if (!NEANDERTAL) return MODI[r % 2];
  return MODI[r === 0 ? 0 : r % 2 === 1 ? 1 : 2];
};
export const TURN_MS = 180000;
export const ROUNDS = NEANDERTAL ? 3 : 2;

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
  defaultRounds: ROUNDS,
  roundUnit: '1 Runde = jedes Team ist einmal dran (3 Minuten)',
  itemsPerRound: null,   // Begriffe sind nicht an Runden gebunden
  /** Abgeschlossene Züge ÷ Teams. */
  roundsDone: (g, s) => {
    const ids = Object.keys(s.teams || {}).filter((id) =>
      (!g.tiebreakTeams || g.tiebreakTeams[id]) &&
      Object.values(s.players || {}).some((p) => p.approved && p.teamId === id));
    const n = ids.length || 1;
    const finishedTurns = g.step === 'over' ? (g.turn || 0) + 1 : g.step === 'idle' ? 0 : (g.turn || 0);
    return Math.floor(finishedTurns / n);
  },
  rules: `Runde 1 Pantomime (kein Wort), Runde 2 Korken (Korken im Mund, nur Worte, keine Gesten)${NEANDERTAL ? ', Runde 3 Neandertal (nur einsilbige Wörter, keine Gesten – bei einem längeren Wort tippst du ❌ Regelverstoß, der Begriff ist weg)' : ''}. Ein Team ist jeweils 3 Minuten dran. Pantomime: nach jedem erratenen Begriff ist die nächste Person dran – Begriffe aus Tätigkeiten, Berufe, Sport, Tiere, Dinge. ${NEANDERTAL ? 'Korken und Neandertal' : 'Korken'}: jede Person erklärt 3 Begriffe am Stück (übersprungene zählen mit), dann Spielerwechsel – Begriffe aus Filmtitel, Prominente, Sprichwörter & Redewendungen, Songtitel. Das Gebiet steht auf dem TV. Die Begriffe siehst nur du am Tablet (gedrückt halten) – zeig sie der Person. ✓ Erraten = +1 und nächster Begriff, ⏭ Überspringen = nächster ohne Punkt. Jede Runde ist jedes Team einmal dran; die Rundenzahl legst du im Ablauf fest.`,
  styles: new URL('./style.css', import.meta.url).href,
  sample: new URL('./beispiel.json', import.meta.url).href,
  contentEditLabel: '✏️ Begriffe bearbeiten',

  contentLabel: (n) => `${n} ${n === 1 ? 'Begriff' : 'Begriffe'}`,

  /** Erwartet: [ { "begriff": "…", "kategorie": "film" | "promi" | "spruch" | "song" | "taetig" | "beruf" | "sport" | "tier" | "ding" } ] */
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

  setup({ content, ordered }) {
    const all = content.map((b) => ({ begriff: b.begriff, kategorie: b.kategorie || '' }));
    return {
      public: {
        step: 'idle', rounds: ROUNDS, turn: 0, termTotal: content.length,
        timer: { running: false, startAt: 0, elapsed: 0, limit: TURN_MS },
      },
      hostOnly: {
        terms: (ordered ? (a) => a : shuffle)(all.filter((b) => !isPantomime(b))), termIdx: -1,
        pmTerms: (ordered ? (a) => a : shuffle)(all.filter(isPantomime)), pmIdx: -1,
        current: null,
      },
    };
  },

  views: {
    tv: () => import('./tv.js'),
    host: () => import('./host.js'),
    player: () => import('./player.js'),
    content: () => import('./content.js'),
  },
};

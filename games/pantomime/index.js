/* =====================================================================
   Spielmodul: FUNKSTILLE 🤫  (Arbeitstitel – Pantomime)
   ---------------------------------------------------------------------
   Reihum stellt je eine Person eines Teams 2 Minuten lang Begriffe
   pantomimisch dar, das eigene Team rät. Die Begriffe stehen NUR auf
   dem Tablet der Moderation (gedrückt halten zum Anzeigen) – die
   Moderation zeigt sie der Person, die dran ist.
     ✓ Erraten     → +1 fürs Team, nächster Begriff
     ⏭ Überspringen → nächster Begriff (ohne Punkt)
   Jedes Team ist zwei Runden lang dran (mit wechselnden Personen).

   Reihenfolge: Zug n → Runde = n ÷ Teams, Team = Teams[n mod Teams],
   Person = Mitglieder[Runde mod Anzahl] (änderbar vor dem Start).

   Datenstruktur (rooms/{id}/game, öffentlich – OHNE Begriffe):
     step      'idle' | 'ready' | 'play' | 'over'
     rounds    Anzahl Runden (2, „Zusatzrunde“ erhöht)
     turn      laufender Zug (0 …)
     team, actor   wer gerade dran ist
     timer     { running, startAt, elapsed, limit }  (js/core/live-game.js)
     guessed   [Begriff …]  erratene Begriffe dieses Zugs (erst NACH dem Erraten öffentlich)
     skipped   Anzahl übersprungen
     hit / skip { at }  für Sound & Animation
   hostOnly/{id}/game: { terms: [Begriff …] (gemischt), termIdx, current }
   library/pantomime: [{ begriff }]
   ===================================================================== */

export const ID = 'pantomime';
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
  rules: 'Pantomime: Reihum stellt je eine Person 2 Minuten lang Begriffe dar, das eigene Team rät. Die Begriffe siehst nur du am Tablet (gedrückt halten) – zeig sie der Person. ✓ Erraten = +1 und nächster Begriff, ⏭ Überspringen = nächster ohne Punkt. Jedes Team ist zweimal dran.',
  styles: new URL('./style.css', import.meta.url).href,
  sample: new URL('./beispiel.json', import.meta.url).href,
  contentEditLabel: '✏️ Begriffe bearbeiten',

  contentLabel: (n) => `${n} ${n === 1 ? 'Begriff' : 'Begriffe'}`,

  /** Erwartet: [ "Begriff", … ]  oder  [ { "begriff": "…" } ] */
  validateContent(raw) {
    if (!Array.isArray(raw)) return { ok: false, error: 'Erwartet wird eine Liste: [ "Begriff", … ] oder [ { "begriff": "…" } ]' };
    const items = raw
      .map((b) => String(typeof b === 'string' ? b : b?.begriff ?? b?.text ?? '').trim())
      .filter(Boolean)
      .map((begriff) => ({ begriff: begriff.slice(0, 120) }));
    if (!items.length) return { ok: false, error: 'Keine Begriffe gefunden.' };
    return { ok: true, items };
  },

  setup({ content }) {
    return {
      public: {
        step: 'idle', rounds: ROUNDS, turn: 0, termTotal: content.length,
        timer: { running: false, startAt: 0, elapsed: 0, limit: TURN_MS },
      },
      hostOnly: { terms: shuffle(content.map((b) => b.begriff)), termIdx: -1, current: null },
    };
  },

  views: {
    tv: () => import('./tv.js'),
    host: () => import('./host.js'),
    player: () => import('./player.js'),
    content: () => import('./content.js'),
  },
};

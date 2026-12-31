/* =====================================================================
   Spielmodul: KLUGSCHEISSER 🧐
   ---------------------------------------------------------------------
   Auf dem TV steht ein echtes, aber kaum bekanntes Wort. EIN Team
   schreibt: Jede Person tippt am Handy eine eigene falsche Erklärung. Ist
   das Team kleiner als das andere, schreibt die Moderation eine dazu. Die
   Moderation liest gegen. Dann zeigt der TV gemischt alle falschen und die
   echte Erklärung, und das ANDERE Team einigt sich auf eine. Beim nächsten
   Wort wird gewechselt (bei 3–4 Teams schreibt eins, die übrigen raten).
     Punkte:  echte Erklärung gefunden   +2 fürs ratende Team
              reingefallen               +1 fürs schreibende Team
   Damit sich nichts verrät: Alle Erklärungen erscheinen in
   GROSSBUCHSTABEN, ohne Schlusspunkt, Anführungszeichen und Emojis.

   Datenstruktur (rooms/{id}/game, öffentlich):
     step        'idle' | 'write' | 'check' | 'vote' | 'votes' | 'reveal'
     qNo         laufendes Wort (1 …)   ·   word   das Wort
     writeTeam   teamId, das schreibt   ·   extra  true = Moderation schreibt mit
     wrote       { teamId: Anzahl }     wie oft das Team schon dran war (inkl. jetzt)
     voters      { teamId: uid }        wer für ein ratendes Team tippt
     inputsOpen  Handys dürfen schreiben (Security Rules)
     timer       { startAt, limit }   Uhr fürs Ausdenken (schließt nicht selbst)
     inputs/{uid} { q, text }  bzw. beim Abstimmen  { q, vote }
     opts        ['ERKLÄRUNG', …]   gemischt, ab 'vote' – ohne Urheber
     votes       { teamId: Nummer } ab 'votes'
     by          ['echt' | 'mod' | uid, …]  erst ab 'reveal'
     award       { teamId: Punkte }  ab 'reveal' (verbucht)
   hostOnly/{id}/game: { words: [{ wort, echt, falsch }], qIdx, by, modText }
   library/klugscheisser: [{ wort, echt, falsch }]   falsch = Vorschlag für die Moderation
   ===================================================================== */

import { shuffle } from '../gleich-gedacht/index.js';
import { activeTeamCount } from '../../js/core/picks.js';

export const ID = 'klugscheisser';
export const MAX_LEN = 80;
export const WRITE_MS = 120000;
export const LETTERS = 'ABCDEFGH';

/** Erklärung vereinheitlichen, damit Form und Zeichensetzung nichts verraten. */
export function clean(text) {
  return String(text || '')
    .replace(/[\p{Extended_Pictographic}\u200d\ufe0f]/gu, ' ')
    .replace(/["„“”«»‚‘]/g, '')
    .replace(/[–—]/g, '-')
    .replace(/\s+/g, ' ')
    .replace(/\s+([,.;:!?])/g, '$1')
    .trim()
    .replace(/[\s.,;:!?…-]+$/, '')
    .slice(0, MAX_LEN)
    .trim();
}
/** So steht die Erklärung überall: komplett groß (ß wird SS). */
export const caps = (text) => clean(text).toLocaleUpperCase('de');

/** Antwort-Liste mischen: [{ text, by }]   texts: { uid | 'mod': Erklärung } */
export function buildOptions(word, texts, mix = shuffle) {
  return mix([
    { text: caps(word.echt), by: 'echt' },
    ...Object.entries(texts).map(([by, text]) => ({ text: caps(text), by })),
  ]);
}
/** Punkte je Team: { teamId: n } */
export function points(by, votes, writeTeam) {
  const out = {};
  const add = (id, n) => { out[id] = (out[id] || 0) + n; };
  for (const [id, v] of Object.entries(votes || {})) {
    if (by[v] === 'echt') add(id, 2);
    else if (by[v]) add(writeTeam, 1);
  }
  return out;
}
/** Wer schreibt als Nächstes? Das Team, das am seltensten dran war (sonst Team-Reihenfolge). */
export const nextWriteTeam = (ids, wrote = {}) =>
  ids.reduce((best, id) => (best == null || (wrote[id] || 0) < (wrote[best] || 0) ? id : best), null);

export default {
  id: ID,
  title: 'Klugscheißer',
  icon: '🧐',
  defaultRounds: 3,
  roundUnit: '1 Runde = jedes Team schreibt einmal',
  itemsPerRound: (s) => activeTeamCount(s),   // pro Runde ein Wort je Team
  roundsDone: (g, s) => {
    const n = activeTeamCount(s) || 1;
    const words = g.step === 'reveal' ? Number(g.qNo) || 0 : Math.max(0, (Number(g.qNo) || 0) - 1);
    return Math.floor(words / n);
  },
  rules: 'Auf dem TV steht ein echtes, aber kaum bekanntes Wort. Ein Team schreibt: Jede Person tippt eine eigene falsche Erklärung ins Handy. Ist das Team kleiner als das andere, schreibst du am Tablet eine dazu. Du liest gegen und besserst Tippfehler aus. Dann zeigt der TV alle falschen und die echte Erklärung gemischt, und das andere Team einigt sich auf eine. Echte gefunden: 2 Punkte fürs ratende Team. Reingefallen: 1 Punkt fürs schreibende Team. Beim nächsten Wort wird gewechselt.',
  styles: new URL('./style.css', import.meta.url).href,
  sample: new URL('./beispiel.json', import.meta.url).href,
  contentEditLabel: '✏️ Wörter bearbeiten',

  contentLabel: (n) => `${n} ${n === 1 ? 'Wort' : 'Wörter'}`,

  /** Erwartet: [ { "wort": "…", "echt": "…", "falsch": "…" } ] */
  validateContent(raw) {
    if (!Array.isArray(raw)) return { ok: false, error: 'Erwartet wird eine Liste: [ { "wort": "…", "echt": "…", "falsch": "…" } ]' };
    const items = raw
      .map((w) => ({ wort: String(w?.wort ?? '').trim().slice(0, 60), echt: clean(w?.echt), falsch: clean(w?.falsch) }))
      .filter((w) => w.wort && w.echt && w.falsch);
    if (!items.length) return { ok: false, error: 'Keine Wörter gefunden (nötig: wort, echt, falsch).' };
    return { ok: true, items };
  },

  setup({ content, ordered }) {
    return {
      public: { step: 'idle', qNo: 0, inputsOpen: false },
      hostOnly: { words: (ordered ? (a) => a : shuffle)(content.map((w) => ({ wort: w.wort, echt: w.echt, falsch: w.falsch }))), qIdx: -1 },
    };
  },

  views: {
    tv: () => import('./tv.js'),
    host: () => import('./host.js'),
    player: () => import('./player.js'),
    content: () => import('./content.js'),
  },
};

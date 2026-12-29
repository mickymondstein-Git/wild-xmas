/* =====================================================================
   Spielmodul: KLUGSCHEISSER 🧐
   ---------------------------------------------------------------------
   Auf dem TV steht ein echtes, aber kaum bekanntes Wort. Jedes Team denkt
   sich gemeinsam eine glaubwürdige Erklärung aus, eine Person (reihum)
   tippt sie ins Handy. Die Moderation liest gegen und bessert Tippfehler
   aus. Dann zeigt der TV gemischt: die echte Erklärung, eine falsche aus
   der Vorbereitung und die der Teams. Jedes Team tippt geheim, was stimmt.
     Punkte:  echte Erklärung gefunden             +2
              ein anderes Team fällt auf uns rein  +1 (je Team)
              Team hat das Wort wirklich gewusst   +2 (und tippt nicht mit)
   Damit sich nichts verrät: Alle Erklärungen erscheinen in
   GROSSBUCHSTABEN, ohne Schlusspunkt, Anführungszeichen und Emojis.

   Datenstruktur (rooms/{id}/game, öffentlich):
     step        'idle' | 'write' | 'check' | 'vote' | 'votes' | 'reveal'
     qNo         laufendes Wort (1 …)   ·   word   das Wort
     writers     { teamId: uid }   wer für sein Team tippt und abstimmt
     inputsOpen  Handys dürfen schreiben (Security Rules)
     timer       { startAt, limit }   Uhr fürs Ausdenken (schließt nicht selbst)
     inputs/{uid} { q, text }  bzw. beim Abstimmen  { q, vote }
     opts        ['ERKLÄRUNG', …]   gemischt, ab 'vote' – ohne Urheber
     knows       { teamId: true }   Team hat das Wort gewusst
     votes       { teamId: Nummer } ab 'votes'
     by          ['echt' | 'falsch' | teamId, …]  erst ab 'reveal'
     award       { teamId: Punkte }  ab 'reveal' (verbucht)
   rooms/{id}/private/{uid}: { ks: { q, own } }  Nummer der eigenen Erklärung (-1 = keine)
   hostOnly/{id}/game: { words: [{ wort, echt, falsch }], qIdx, by, knows }
   library/klugscheisser: [{ wort, echt, falsch }]
   ===================================================================== */

import { shuffle } from '../gleich-gedacht/index.js';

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

/** Antwort-Liste mischen: [{ text, by }] */
export function buildOptions(word, texts, mix = shuffle) {
  return mix([
    { text: caps(word.echt), by: 'echt' },
    { text: caps(word.falsch), by: 'falsch' },
    ...Object.entries(texts).map(([by, text]) => ({ text: caps(text), by })),
  ]);
}
/** Punkte je Team: { teamId: n } */
export function points(by, votes, knows = {}) {
  const out = {};
  const add = (id, n) => { out[id] = (out[id] || 0) + n; };
  for (const id of Object.keys(knows || {})) if (knows[id]) add(id, 2);
  for (const [id, v] of Object.entries(votes || {})) {
    if (knows?.[id]) continue;
    const author = by[v];
    if (author === 'echt') add(id, 2);
    else if (author && author !== 'falsch' && author !== id) add(author, 1);
  }
  return out;
}

export default {
  id: ID,
  title: 'Klugscheißer',
  icon: '🧐',
  defaultRounds: 5,
  roundUnit: '1 Runde = 1 Wort (alle Teams gleichzeitig)',
  roundsDone: (g) => (g.step === 'reveal' ? Number(g.qNo) || 0 : Math.max(0, (Number(g.qNo) || 0) - 1)),
  rules: 'Auf dem TV steht ein echtes, aber kaum bekanntes Wort. Jedes Team denkt sich gemeinsam eine glaubwürdige Erklärung aus, eine Person (reihum) tippt sie ins Handy. Du liest gegen und besserst Tippfehler aus. Dann zeigt der TV alle Erklärungen gemischt – die echte, eine falsche von uns und die der Teams. Jedes Team tippt geheim, was stimmt. Echte Erklärung gefunden: 2 Punkte. Ein anderes Team reingelegt: 1 Punkt.',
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

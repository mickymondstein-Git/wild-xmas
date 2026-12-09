/* =====================================================================
   Spielmodul: DOPPELT HÄLT SCHLECHTER 🧩
   ---------------------------------------------------------------------
   Alle Teams bekommen gleichzeitig dieselbe Kategorie mit begrenzt vielen
   Lösungen („Mitglieder der Beatles“ – 4). Jede Person tippt geheim am
   Handy EINEN Begriff, 1 Minute Zeit.
     Punkte: Jeder richtige Begriff, den im eigenen Team nur EINE Person
             genannt hat, bringt 1 Punkt. Doppelt Genanntes zählt für
             keinen, Falsches zählt 0 (kein Abzug).
   Nach dem Schließen deckt die Moderation pro Team eine Antwort nach der
   anderen auf (falsche zuerst, dann doppelte, die gültigen zum Schluss) –
   Punkte gibt es erst beim Aufdecken.
   Die App prüft gegen die hinterlegte Lösungsliste (großzügig: Groß/klein,
   Umlaute, kleine Tippfehler, Kurzformen aus der Liste). Zweifelsfälle
   entscheidet die Moderation per Antippen (richtig ↔ falsch); die Punkte
   rechnen sich neu. Danach zeigt der TV die komplette Lösungsliste.

   Datenstruktur (rooms/{id}/game, öffentlich):
     step        'idle' | 'answer' | 'reveal'
     qNo         Nummer der Runde (1 …)
     question    Kategorie   ·   total  Anzahl Lösungen
     inputsOpen  Handys dürfen antworten (Security Rules)
     timer       { startAt, limit }  Eingabe-Uhr (60 s)
     inputs/{uid} { text, q }
     result/{teamId}  [{ uid, key, ok }]   ab dem Schließen (Aufdeck-Reihenfolge); key = Lösungs-Nr. bzw. Text
     shown/{uid}      true = diese Antwort ist aufgedeckt
     pts/{teamId}     verbuchte Punkte dieser Runde (nur aufgedeckte)
     solution    [Lösung …]  (erst ab dem Schließen öffentlich)
     showSolution true = TV zeigt die komplette Liste
   hostOnly/{id}/game: { cats: [{ kategorie, begriffe }] (gemischt), qIdx }
   library/doppelt-nicht: [{ kategorie, begriffe: ["John Lennon|Lennon|John", …] }]
     (pro Lösung: Anzeigename, dann mit | weitere akzeptierte Schreibweisen)
   ===================================================================== */

import { same, norm, shuffle } from '../gleich-gedacht/index.js';

export const ID = 'doppelt-nicht';
export const MAX_LEN = 40;
export const ANSWER_MS = 60000;

/** Lösung aufteilen: "John Lennon|Lennon" → { name: 'John Lennon', alts: ['John Lennon', 'Lennon'] } */
export const splitItem = (s) => {
  const alts = String(s || '').split('|').map((x) => x.trim()).filter(Boolean);
  return { name: alts[0] || '', alts };
};

/** Passt die Antwort zu einer Lösung? → Index oder -1 */
export function matchItem(text, items) {
  const t = String(text || '').trim();
  if (!t) return -1;
  // erst exakt (normalisiert), dann großzügig – damit „Mars“ nicht bei „Mai“ landet
  for (let i = 0; i < items.length; i++) if (splitItem(items[i]).alts.some((a) => norm(a) === norm(t))) return i;
  for (let i = 0; i < items.length; i++) if (splitItem(items[i]).alts.some((a) => same(a, t))) return i;
  return -1;
}

/** Bewertung eines Teams: [{ uid, text, key, ok }] → jede Antwort mit status 'ok' | 'dup' | 'wrong' */
export function judge(rows) {
  const count = {};
  for (const r of rows) if (r.ok) count[r.key] = (count[r.key] || 0) + 1;
  return rows.map((r) => ({ ...r, status: !r.ok ? 'wrong' : count[r.key] > 1 ? 'dup' : 'ok' }));
}
/** Punkte nur der aufgedeckten Antworten (ohne shown: alle). */
export const teamPoints = (rows, shown) => judge(rows || []).filter((r) => r.status === 'ok' && (!shown || shown[r.uid])).length;
/** Aufdeck-Reihenfolge: falsch → doppelt → gültig (Spannung bis zum Schluss). */
const RANK = { wrong: 0, dup: 1, ok: 2 };
export const revealOrder = (rows) => {
  const st = Object.fromEntries(judge(rows).map((r) => [r.uid, r.status]));
  return [...rows].sort((a, b) => RANK[st[a.uid]] - RANK[st[b.uid]]);
};

export default {
  id: ID,
  title: 'Doppelt hält schlechter',
  icon: '🧩',
  defaultRounds: 3,
  roundUnit: '1 Runde = 1 Kategorie (alle Teams gleichzeitig)',
  roundsDone: (g) => (g.step === 'reveal' ? Number(g.qNo) || 0 : Math.max(0, (Number(g.qNo) || 0) - 1)),
  rules: 'Alle Teams bekommen dieselbe Kategorie mit begrenzt vielen Lösungen (z. B. „Mitglieder der Beatles“). Jede Person tippt geheim EINEN Begriff ins Handy – 1 Minute Zeit. Punkte gibt es nur für richtige Begriffe, die im eigenen Team nur eine Person genannt hat: Doppeltes zählt für keinen. Die App prüft gegen die Lösungsliste; Zweifelsfälle tippst du an (richtig ↔ falsch). Danach deckst du pro Team eine Antwort nach der anderen auf (Punkte gibt es beim Aufdecken) und zeigst zum Schluss die komplette Liste.',
  styles: new URL('./style.css', import.meta.url).href,
  sample: new URL('./beispiel.json', import.meta.url).href,
  contentEditLabel: '✏️ Kategorien bearbeiten',

  contentLabel: (n) => `${n} ${n === 1 ? 'Kategorie' : 'Kategorien'}`,

  /** Erwartet: [ { "kategorie": "…", "begriffe": ["Lösung|Kurzform", …] } ] */
  validateContent(raw) {
    if (!Array.isArray(raw)) return { ok: false, error: 'Erwartet wird eine Liste: [ { "kategorie": "…", "begriffe": ["…"] } ]' };
    const items = raw
      .map((c) => ({
        kategorie: String(c?.kategorie ?? c?.category ?? '').trim().slice(0, 120),
        begriffe: (Array.isArray(c?.begriffe) ? c.begriffe : String(c?.begriffe || '').split(/[\n,;]/))
          .map((b) => String(b).trim().slice(0, 120)).filter(Boolean),
      }))
      .filter((c) => c.kategorie && c.begriffe.length);
    if (!items.length) return { ok: false, error: 'Keine Kategorien gefunden.' };
    return { ok: true, items };
  },

  setup({ content, ordered }) {
    return {
      public: { step: 'idle', qNo: 0, inputsOpen: false },
      hostOnly: { cats: (ordered ? (a) => a : shuffle)(content.map((c) => ({ kategorie: c.kategorie, begriffe: c.begriffe }))), qIdx: -1 },
    };
  },

  views: {
    tv: () => import('./tv.js'),
    host: () => import('./host.js'),
    player: () => import('./player.js'),
    content: () => import('./content.js'),
  },
};

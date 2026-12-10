/* =====================================================================
   Spielmodul: HITPARADE 📊  (interne ID bleibt ranking-duell)
   ---------------------------------------------------------------------
   Zwei Teams, eine Frage mit Rangliste (3–8 Antworten), z. B.
   „Top 8: Länder nach Einwohnerzahl“. Auf dem TV steht eine verdeckte
   Tafel mit den Plätzen.

   1. SPIELEN: Das Startteam wechselt mit jeder Frage (A, B, A …).
      Das Team berät sich und sagt der Moderation jeweils eine Antwort.
      Richtig → aufdecken. Falsch → ❌. Sind alle Antworten gefunden,
      gewinnt das Team die Runde. (Kein Duell, kein Buzzer – Testabend 08.12.)
   2. KLAUEN: Nach drei ❌ darf das andere Team EINE fehlende Antwort
      nennen. Richtig → es bekommt alle Punkte der Runde.
   3. Punkte: 1 pro gefundene Antwort.
      Danach deckt die Moderation die fehlenden Antworten auf (ohne Punkte).

   Gleichstand in der Rangliste: gleiche Platznummer (z. B. drei Filme
   mit je 11 Oscars = alle Platz 1).

   Datenstruktur (rooms/{id}/game, öffentlich):
     step     'idle' | 'play' | 'steal' | 'end'
     teams    [teamA, teamB]        die beiden spielenden Teams
     qNo      laufende Nummer der Frage
     question Fragetext
     ranks    [1, 2, 3, 3, 5 …]     Platznummern der Tafel (ohne Text)
     shown    { i: { text, by } }   aufgedeckt; by = Team oder null (ohne Punkte)
     control  Team, das spielt
     strikes  0–3
     winner, bank                    Ergebnis der Runde (step 'end')
     hit / miss  { …, at }           für Sounds & Animation auf dem TV
   hostOnly/{id}/game: { questions: [{ frage, antworten: [{ text, rang }], quelle? }], qIndex }
   library/ranking-duell: [{ frage, antworten: [{ text, rang }], quelle? }]
   quelle (optional): steht klein in der Moderation und am TV ab der Auflösung (game.source).
   ===================================================================== */

export const ID = 'ranking-duell';
export const MIN_ANSWERS = 3;
export const MAX_ANSWERS = 8;

export function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Eine Frage säubern: Antworten nach Platz sortieren, Plätze ergänzen. */
export function normalizeQuestion(q) {
  const frage = String(q?.frage ?? q?.question ?? '').trim().slice(0, 300);
  const raw = Array.isArray(q?.antworten) ? q.antworten : Array.isArray(q?.answers) ? q.answers : [];
  const antworten = raw
    .map((a, i) => {
      const text = String(typeof a === 'string' ? a : a?.text ?? '').trim().slice(0, 80);
      const r = Number(typeof a === 'object' && a ? a.rang ?? a.rank : NaN);
      return { text, rang: Number.isFinite(r) && r >= 1 ? Math.round(r) : i + 1, i };
    })
    .filter((a) => a.text)
    .sort((a, b) => a.rang - b.rang || a.i - b.i)
    .map(({ text, rang }) => ({ text, rang }));
  const quelle = String(q?.quelle ?? q?.source ?? '').trim().slice(0, 120);
  return quelle ? { frage, antworten, quelle } : { frage, antworten };
}

/** Fehler einer Frage als Text – oder '' wenn alles passt. */
export function questionError(q) {
  if (!q.frage) return 'Die Frage fehlt.';
  if (q.antworten.length < MIN_ANSWERS) return `Mindestens ${MIN_ANSWERS} Antworten nötig.`;
  if (q.antworten.length > MAX_ANSWERS) return `Höchstens ${MAX_ANSWERS} Antworten (es sind ${q.antworten.length}).`;
  return '';
}

/**
 * Text aus dem Editor lesen. Ein Block pro Frage, Blöcke durch eine
 * Leerzeile getrennt. Erste Zeile = Frage, danach „1. Antwort“ – gleiche
 * Nummer = Gleichstand. Zeilen ohne Nummer bekommen den nächsten Platz.
 * Optional eine Zeile „Quelle: …“ (wird klein angezeigt).
 */
export function parseText(text) {
  const blocks = String(text || '').replace(/\r/g, '').split(/\n\s*\n/);
  const out = [];
  for (const block of blocks) {
    let lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
    const srcLine = lines.find((l) => /^quelle\s*:/i.test(l));
    const quelle = srcLine ? srcLine.replace(/^quelle\s*:\s*/i, '') : '';
    lines = lines.filter((l) => l !== srcLine);
    if (!lines.length) continue;
    const frage = lines[0].replace(/^\d+[.)]\s*/, '').replace(/\*\*/g, '').trim();
    let last = 0;
    const antworten = lines.slice(1).map((l, idx) => {
      const m = l.match(/^(\d+)\s*[.)]?\s+(.+)$/) || l.match(/^(\d+)[.)](.+)$/);
      const text = (m ? m[2] : l.replace(/^[-*•]\s*/, '')).replace(/\*\*/g, '').trim();
      const rang = m ? Number(m[1]) : Math.max(last + 1, idx + 1);
      last = rang;
      return { text, rang };
    });
    const q = normalizeQuestion({ frage, antworten, quelle });
    out.push({ ...q, error: questionError(q) });
  }
  return out;
}

/** Zurück in Text (für den Editor). */
export function toText(list) {
  return list.map((q) => [q.frage, ...(q.antworten || []).map((a) => `${a.rang}. ${a.text}`), ...(q.quelle ? [`Quelle: ${q.quelle}`] : [])].join('\n')).join('\n\n');
}

export const topRank = (ranks) => Math.min(...ranks);

export default {
  id: ID,
  title: 'Hitparade',
  icon: '📊',
  defaultRounds: 4,
  roundUnit: '1 Runde = 1 Frage',
  roundsDone: (g) => (g.step === 'end' ? Number(g.qNo) || 0 : Math.max(0, (Number(g.qNo) || 0) - 1)),
  rules: 'Zwei Teams, eine Rangliste. Das Startteam wechselt mit jeder Frage. Das Team berät sich und nennt der Moderation Antwort um Antwort; nach drei ❌ darf das andere Team mit EINER gemeinsamen richtigen Antwort alle Punkte klauen. 1 Punkt pro gefundene Antwort.',
  styles: new URL('./style.css', import.meta.url).href,
  sample: new URL('./beispiel.json', import.meta.url).href,
  contentEditLabel: '✏️ Fragen bearbeiten',

  contentLabel: (n) => `${n} ${n === 1 ? 'Frage' : 'Fragen'}`,

  /** Erwartet: [ { "frage": "…", "antworten": [ "A", "B" ] oder [ { "text": "A", "rang": 1 } ] } ] */
  validateContent(raw) {
    if (!Array.isArray(raw)) return { ok: false, error: 'Erwartet wird eine Liste: [ { "frage": "…", "antworten": [ … ] } ]' };
    const items = [];
    for (const [n, q] of raw.entries()) {
      const nq = normalizeQuestion(q);
      const err = questionError(nq);
      if (err) return { ok: false, error: `Frage ${n + 1}: ${err}` };
      items.push(nq);
    }
    if (!items.length) return { ok: false, error: 'Keine Fragen gefunden.' };
    return { ok: true, items };
  },

  setup({ content, state, ordered }) {
    const teamIds = Object.entries(state.teams || {})
      .sort(([, a], [, b]) => (a.order ?? 0) - (b.order ?? 0))
      .map(([id]) => id);
    const withPlayers = teamIds.filter((id) => Object.values(state.players || {}).some((p) => p.approved && p.teamId === id));
    const teams = (withPlayers.length >= 2 ? withPlayers : teamIds).slice(0, 2);
    const questions = (ordered ? (a) => a : shuffle)(content.map(normalizeQuestion).filter((q) => !questionError(q)));
    return {
      public: { step: 'idle', teams, qNo: 0, qTotal: questions.length },
      hostOnly: { questions, qIndex: -1 },
    };
  },

  views: {
    tv: () => import('./tv.js'),
    host: () => import('./host.js'),
    player: () => import('./player.js'),
    content: () => import('./content.js'),
  },
};

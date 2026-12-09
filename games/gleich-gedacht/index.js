/* =====================================================================
   Spielmodul: GLEICH GEDACHT 🧠
   ---------------------------------------------------------------------
   Alle Teams bekommen gleichzeitig dieselbe Frage („Nenne ein typisches
   Weihnachtsessen“). Jede Person tippt geheim am Handy eine Antwort.
   Danach schließt die Moderation die Eingabe; die App bildet aus Antworten,
   die im EIGENEN Team übereinstimmen, Gruppen. Die Moderation „entblättert“
   pro Team eine Antwort nach der anderen (Einzelgänger zuerst, die größte
   Übereinstimmung zum Schluss) – Punkte gibt es erst beim Aufdecken.
     Punkte: Jede Person, deren Antwort mit mindestens einer anderen
             aus ihrem Team übereinstimmt, bringt ihrem Team 1 Punkt.
             (3× „Gans“ + 1× „Raclette“ → 3 Punkte)
   Die App erkennt Gleiches großzügig (Groß/klein, Artikel, Umlaute,
   kleine Tippfehler). Was Menschen als gleich ansehen, die App aber
   nicht („Weihnachtsgans“ / „Gans“), legt die Moderation per Antippen
   zusammen – oder trennt, was die App zu großzügig vereint hat.

   Datenstruktur (rooms/{id}/game, öffentlich):
     step        'idle' | 'answer' | 'reveal'
     qNo         Nummer der aktuellen Frage (1 …)
     question    Fragetext
     inputsOpen  Handys dürfen antworten (Security Rules)
     inputs/{uid} { text, q }   Antwort der Person (q = qNo)
     groups/{teamId}  [[uid, uid], [uid] …]   ab dem Schließen (Aufdeck-Reihenfolge)
     shown/{uid}      true = diese Antwort (und ihre Gruppe) ist aufgedeckt
     pts/{teamId}     bereits verbuchte Punkte dieser Frage (nur aufgedeckte Gruppen)
     revealAt         für Sound & Animation
   hostOnly/{id}/game: { questions: [frage …] (gemischt), qIdx }
   library/gleich-gedacht: [{ frage }]
   ===================================================================== */

export const ID = 'gleich-gedacht';
export const MAX_LEN = 40;

export function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/* ---------- Gleiches erkennen ---------- */
const ARTIKEL = /^(der|die|das|den|dem|des|ein|eine|einen|einem|einer|eines|the|a|an)\s+/;

/** Antwort vereinheitlichen: klein, ohne Artikel, Umlaute ausgeschrieben, nur Buchstaben/Ziffern. */
export function norm(text) {
  let s = String(text || '').toLowerCase().trim()
    .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
  s = s.replace(ARTIKEL, '');
  return s.replace(/ /g, '');
}

function lev(a, b) {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > 2) return 99;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[b.length];
}

/** Gelten zwei Antworten als gleich? (Tippfehler und Plural-Endungen verzeiht die App) */
export function same(a, b) {
  const x = norm(a);
  const y = norm(b);
  if (!x || !y) return false;
  if (x === y) return true;
  const short = Math.min(x.length, y.length);
  if (short < 3) return false;
  // Plural/Endungen: „Keks“ = „Kekse“, „Kind“ = „Kinder“, „Tanne“ = „Tannen“
  const stem = (w) => w.replace(/(en|er|n|e|s)$/, '');
  if (stem(x) === stem(y) || stem(x) === y || x === stem(y)) return true;
  // Tippfehler erst bei längeren Wörtern („Rind“ ≠ „Kind“, aber „Lebkuchen“ = „Lebkuchn“)
  if (short < 6) return false;
  return lev(x, y) <= (short >= 9 ? 2 : 1);
}

/** Antworten eines Teams automatisch gruppieren. answers: [{ uid, text }] → [[uid …] …] */
export function autoGroups(answers) {
  const groups = [];
  for (const a of answers) {
    const g = groups.find((grp) => grp.some((o) => same(o.text, a.text)));
    if (g) g.push(a); else groups.push([a]);
  }
  return groups.map((g) => g.map((a) => a.uid));
}

/** Punkte eines Teams: alle Personen in Gruppen mit mindestens zwei Antworten. */
export const teamPoints = (groups) => (groups || []).reduce((n, g) => n + (g.length >= 2 ? g.length : 0), 0);

/** Ist eine Gruppe schon aufgedeckt? (sobald eine ihrer Antworten aufgedeckt ist) */
export const isShown = (grp, shown) => grp.some((uid) => shown?.[uid]);
/** Punkte nur der bereits aufgedeckten Gruppen – so verrät der Punktestand nichts vorab. */
export const shownPoints = (groups, shown) => teamPoints((groups || []).filter((grp) => isShown(grp, shown)));
/** Aufdeck-Reihenfolge: erst die Einzelgänger, die größte Übereinstimmung zum Schluss. */
export const revealOrder = (groups) => [...groups].sort((a, b) => a.length - b.length);

export default {
  id: ID,
  title: 'Gleich gedacht',
  icon: '🧠',
  defaultRounds: 6,
  roundUnit: '1 Runde = 1 Frage (alle Teams gleichzeitig)',
  roundsDone: (g) => (g.step === 'reveal' ? Number(g.qNo) || 0 : Math.max(0, (Number(g.qNo) || 0) - 1)),
  rules: 'Alle Teams bekommen dieselbe Frage, jede Person tippt geheim eine Antwort ins Handy. Danach schließt du die Eingabe und deckst pro Team eine Antwort nach der anderen auf (Einzelgänger zuerst, die größte Übereinstimmung zum Schluss). Es zählt jede Person, deren Antwort mit mindestens einer anderen aus dem eigenen Team übereinstimmt: 1 Punkt fürs Team. Erkennt die App zwei Antworten nicht als gleich (oder zu großzügig), tippst du sie an und legst sie zusammen bzw. trennst sie – die Punkte rechnen sich neu.',
  styles: new URL('./style.css', import.meta.url).href,
  sample: new URL('./beispiel.json', import.meta.url).href,
  contentEditLabel: '✏️ Fragen bearbeiten',

  contentLabel: (n) => `${n} ${n === 1 ? 'Frage' : 'Fragen'}`,

  /** Erwartet: [ "Frage", … ] oder [ { "frage": "…" } ] */
  validateContent(raw) {
    if (!Array.isArray(raw)) return { ok: false, error: 'Erwartet wird eine Liste: [ "Nenne …", … ]' };
    const items = raw
      .map((q) => ({ frage: String(typeof q === 'string' ? q : q?.frage ?? q?.question ?? '').trim().slice(0, 160) }))
      .filter((q) => q.frage);
    if (!items.length) return { ok: false, error: 'Keine Fragen gefunden.' };
    return { ok: true, items };
  },

  setup({ content, ordered }) {
    return {
      public: { step: 'idle', qNo: 0, inputsOpen: false },
      hostOnly: { questions: (ordered ? (a) => a : shuffle)(content.map((q) => q.frage)), qIdx: -1 },
    };
  },

  views: {
    tv: () => import('./tv.js'),
    host: () => import('./host.js'),
    player: () => import('./player.js'),
    content: () => import('./content.js'),
  },
};

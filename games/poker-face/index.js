/* =====================================================================
   Spielmodul: POKER FACE 🃏
   ---------------------------------------------------------------------
   Ein Team erzählt. Jedes Mitglied bekommt geheim aufs Handy:
   „Wahrheit“ oder „Lüge“ (zufällig 50:50 – es kann also auch nur
   Wahrheiten oder nur Lügen geben). Alle erzählen nacheinander eine
   Geschichte zur Frage auf dem TV. Nach jeder Geschichte einigen sich
   die anderen Teams; die Moderation tippt den Tipp jedes Teams ein.
   Sind alle Tipps da, wird auf dem TV aufgelöst.
     • Ratendes Team richtig   → +1 für das ratende Team
     • Ratendes Team reingelegt → +1 für das erzählende Team
   Dann erzählt das nächste Team – mit einer neuen Frage.

   Datenstruktur (rooms/{id}/game, öffentlich – OHNE Rollen):
     step       'idle' | 'story' | 'revealed'
     round      laufende Nummer der Erzählrunde
     tellTeam   Team, das gerade erzählt
     question   Frage dieser Runde
     tellers    [uid, …] Reihenfolge der Erzählenden
     tellerIdx  wer gerade erzählt
     guesses    { teamId: 'wahrheit' | 'luege' }
     reveal     { uid, rolle, right: { teamId: true|false } }
     told       { teamId: Anzahl Runden, in denen das Team erzählt hat }
   rooms/{id}/private/{uid}: { pf: { rolle, round } }  ← nur die Person selbst
   hostOnly/{id}/game:       { questions: [{ frage }], qIndex, roles: { uid: rolle } }
   library/poker-face:       [{ frage }]   (⚙️ Raum → Inhalte → ✏️ Fragen bearbeiten)
   ===================================================================== */

export const ROLLE = {
  wahrheit: { label: 'Wahrheit', tv: 'Wahrheit!', icon: '😇' },
  luege: { label: 'Lüge', tv: 'Gelogen!', icon: '🤥' },
};

export function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export default {
  id: 'poker-face',
  title: 'Poker Face',
  icon: '🃏',
  wheelLabel: 'Poker Face',
  rules: 'Ein Team erzählt: Jede*r bekommt geheim „Wahrheit“ oder „Lüge“ aufs Handy und erzählt eine Geschichte zur Frage. Die anderen Teams einigen sich – du tippst ihren Tipp ein, dann auflösen. Richtig geraten: +1 fürs ratende Team. Reingelegt: +1 fürs erzählende Team.',
  styles: new URL('./style.css', import.meta.url).href,
  sample: new URL('./beispiel.json', import.meta.url).href,
  contentEditLabel: '✏️ Fragen bearbeiten',

  contentLabel: (n) => `${n} ${n === 1 ? 'Frage' : 'Fragen'}`,

  /** Erwartet: [ "Frage …", … ]  oder  [ { "frage": "…" } ] */
  validateContent(raw) {
    if (!Array.isArray(raw)) return { ok: false, error: 'Erwartet wird eine Liste: [ { "frage": "…" } ]' };
    const items = raw
      .map((q) => String(typeof q === 'string' ? q : q?.frage ?? q?.question ?? '').trim())
      .filter(Boolean)
      .map((frage) => ({ frage: frage.slice(0, 400) }));
    if (!items.length) return { ok: false, error: 'Keine Fragen gefunden.' };
    return { ok: true, items };
  },

  setup({ content }) {
    return {
      public: { step: 'idle', round: 0, qTotal: content.length },
      hostOnly: { questions: shuffle(content.map((q) => ({ frage: q.frage }))), qIndex: -1 },
    };
  },

  views: {
    tv: () => import('./tv.js'),
    host: () => import('./host.js'),
    player: () => import('./player.js'),
    content: () => import('./content.js'),
  },
};

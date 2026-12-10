/* =====================================================================
   Spielmodul: POKER FACE 🃏
   ---------------------------------------------------------------------
   Ein Team erzählt. Jedes Mitglied bekommt geheim aufs Handy:
   „Wahrheit“ oder „Lüge“ – pro Team und Runde gibt es GENAU EINEN
   Lügner. Alle erzählen nacheinander eine Geschichte zur Frage auf dem
   TV. Danach einigen sich die anderen Teams: Wer lügt? Die Moderation
   tippt je Team eine Person ein, dann wird auf dem TV aufgelöst.
     • Lügner erraten        → +1 für das ratende Team
     • Daneben (reingelegt)  → +1 für das erzählende Team (je Team)
   Dann erzählt das nächste Team – mit einer neuen Frage.

   Datenstruktur (rooms/{id}/game, öffentlich – OHNE Rollen):
     step       'idle' | 'story' | 'guess' | 'revealed'
     round      laufende Nummer der Erzählrunde
     tellTeam   Team, das gerade erzählt
     question   Frage dieser Runde
     tellers    [uid, …] Reihenfolge der Erzählenden
     tellerIdx  wer gerade erzählt
     guesses    { teamId: uid }   Tipp „Wer lügt?“
     reveal     { uid (Lügner), rolle: 'luege', right: { teamId: true|false }, fooled }
     told       { teamId: Anzahl Runden, in denen das Team erzählt hat }
   rooms/{id}/private/{uid}: { pf: { rolle, round } }  ← nur die Person selbst
   hostOnly/{id}/game:       { questions: [{ frage }], qIndex, roles: { uid: rolle } }
   library/poker-face:       [{ frage }]   (⚙️ Raum → Inhalte → ✏️ Fragen bearbeiten)
   ===================================================================== */

import { activeTeamCount } from '../../js/core/picks.js';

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
  defaultRounds: 1,
  roundUnit: '1 Runde = jedes Team erzählt einmal',
  itemsPerRound: (s) => activeTeamCount(s),   // jedes Team ist pro Runde einmal dran
  /** Runde fertig, wenn jedes spielende Team einmal komplett erzählt hat. */
  roundsDone: (g, s) => {
    const told = g.told || {};
    const roundOver = g.step === 'revealed';
    const ids = Object.keys(s.teams || {}).filter((id) =>
      (!g.tiebreakTeams || g.tiebreakTeams[id]) &&
      Object.values(s.players || {}).some((p) => p.approved && p.teamId === id));
    if (!ids.length) return 0;
    return Math.min(...ids.map((id) => (told[id] || 0) - (id === g.tellTeam && !roundOver && g.step !== 'idle' ? 1 : 0)));
  },
  rules: 'Ein Team erzählt: Jede*r bekommt geheim „Wahrheit“ oder „Lüge“ aufs Handy – genau eine Person lügt. Alle erzählen nacheinander eine Geschichte zur Frage. Danach einigen sich die anderen Teams: Wer lügt? Du tippst ihren Tipp ein, dann auflösen. Lügner erraten: +1 fürs ratende Team. Daneben: +1 fürs erzählende Team.',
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

  setup({ content, ordered }) {
    return {
      public: { step: 'idle', round: 0, qTotal: content.length },
      hostOnly: { questions: (ordered ? (a) => a : shuffle)(content.map((q) => ({ frage: q.frage }))), qIndex: -1 },
    };
  },

  views: {
    tv: () => import('./tv.js'),
    host: () => import('./host.js'),
    player: () => import('./player.js'),
    content: () => import('./content.js'),
  },
};

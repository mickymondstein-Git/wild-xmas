/* =====================================================================
   Spielmodul: MIND THE GAP 🚇  (Arbeitstitel – Refrain-Spiel)
   ---------------------------------------------------------------------
   Wer dran ist, bekommt vier Songs zur Auswahl und sucht sich einen aus.
   Der Song läuft auf dem TV und wird kurz vor dem Refrain stumm. Die
   Person drückt am Handy genau dann, wenn sie glaubt, dass der Refrain
   einsetzt. Danach läuft der Song an der Stelle weiter, und eine
   Zeitleiste zeigt, wie weit der Druck daneben lag.
   Eine Runde = je eine Person pro Team. Wer am nächsten dran ist, holt
   +1 fürs Team (Gleichstand: alle Gleichen).

   Zeitmessung: TV und Handys gleichen ihre Uhr mit dem Server ab
   (js/core/clock.js). Die Moderation legt den Startzeitpunkt in
   Serverzeit fest, der TV spielt exakt dann los, das Handy meldet den
   Tipp-Zeitpunkt in Serverzeit. Lautsprecher-Verzögerung trifft alle
   gleich.

   Datenstruktur (rooms/{id}/game, öffentlich):
     step      'idle' | 'choose' | 'loading' | 'ready' | 'playing' | 'revealed'
     round     laufende Runde
     turn      { uid, teamId }   wer gerade dran ist
     choices   [{ i, titel, interpret }]   vier Songs zur Auswahl
     song      { i, titel, interpret, stumm, dauer }   gewählter Song (stumm = s im Ausschnitt)
     used      { i: true }   schon gespielte Songs
     plays     { uid: Anzahl }
     playId, startAt   aktueller Abspielvorgang, Start in Serverzeit (ms)
     inputs/{uid}      { pick: i } bzw. { tap: Serverzeit, playId }   ← vom Handy
     reveal    { uid, diff (ms, − = zu früh, null = kein Buzz), refrain, stumm, at }
     results/{round}/{uid}   { teamId, diff, titel }
     roundWin/{round}        { teamId: true }  (sobald alle Teams der Runde gespielt haben)
   rooms/{id}/gameMedia: { i, audio (Data-URL) | demo }   ← nur der aktuelle Song
   hostOnly/{id}/game:   { songs: [{ key|demo, titel, interpret, stumm, refrain, dauer }] }
   library/refrain/{key}:      { titel, interpret, stumm, refrain, dauer, n }
   libraryMedia/refrain/{key}: Data-URL des Ausschnitts (nur Moderation)
     ← Song-Editor in der Moderation (⚙️ Raum → Inhalte → 🎵 Songs verwalten)
   ===================================================================== */

import { activeTeamCount } from '../../js/core/picks.js';

export const ID = 'refrain';
export const CHOICES = 4;

export default {
  id: ID,
  title: 'Mind the Gap',
  icon: '🚇',
  defaultRounds: 3,
  roundUnit: '1 Runde = je eine Person pro Team',
  itemsPerRound: (s) => activeTeamCount(s),   // jedes Team ist pro Runde einmal dran
  playedInOrder: false,                        // Songs werden live aus einer Auswahl gewählt
  roundsDone: (g) => {
    const r = Number(g.round) || 1;
    return g.roundWin?.[r] ? r : r - 1;
  },
  rules: 'Wer dran ist, sucht sich am Handy einen von vier Songs aus. Der Song wird kurz vor dem Refrain stumm – genau dann drücken, wenn der Refrain einsetzen würde. Pro Runde spielt je eine Person pro Team, die genaueste holt +1 fürs Team.',
  styles: new URL('./style.css', import.meta.url).href,
  sample: new URL('./beispiel.json', import.meta.url).href,
  contentEditLabel: '🎵 Songs verwalten',

  contentLabel: (n) => `${n} ${n === 1 ? 'Song' : 'Songs'}`,

  /** JSON-Upload ist hier nicht sinnvoll (Musik kommt über den Song-Editor) – nur Demo-Lieder. */
  validateContent(raw) {
    if (!Array.isArray(raw)) return { ok: false, error: 'Songs bitte über „🎵 Songs verwalten“ hinzufügen.' };
    const items = raw
      .filter((s) => s?.titel && Number(s.refrain) > Number(s.stumm))
      .map((s) => ({
        titel: String(s.titel).slice(0, 120), interpret: String(s.interpret || '').slice(0, 120),
        stumm: Number(s.stumm), refrain: Number(s.refrain), dauer: Number(s.dauer) || Number(s.refrain) + 10,
        ...(s.demo ? { demo: Number(s.demo) } : {}),
      }));
    if (!items.length) return { ok: false, error: 'Keine gültigen Songs.' };
    return { ok: true, items };
  },

  setup({ content, pickedCount = 0 }) {
    const songs = content
      .filter((s) => s._key || s.demo)
      .map((s) => ({
        ...(s._key ? { key: s._key } : { demo: s.demo }),
        titel: s.titel || '?', interpret: s.interpret || '',
        stumm: Number(s.stumm), refrain: Number(s.refrain), dauer: Number(s.dauer),
      }));
    return {
      public: { step: 'idle', round: 1, songTotal: songs.length },
      hostOnly: { songs, picked: Math.min(pickedCount, songs.length) },   // die ersten „picked“ Songs hat die Moderation ausgewählt
    };
  },

  views: {
    tv: () => import('./tv.js'),
    host: () => import('./host.js'),
    player: () => import('./player.js'),
    content: () => import('./content.js'),
  },
};

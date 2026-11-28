/* =====================================================================
   Spielmodul: BUZZER-QUIZ
   ---------------------------------------------------------------------
   Die Moderation zeigt eine Frage, alle Handys werden zum Buzzer.
   Wer zuerst drückt, darf für sein Team antworten.
     • Richtig  → +1 im spielinternen Zähler des Teams
     • Falsch   → NUR diese Person ist für die aktuelle Frage gesperrt,
                  alle anderen dürfen wieder buzzern.
   Am Ende wertet der Kern das Team mit den meisten richtigen Antworten
   (bei Gleichstand Tiebreak).

   Datenstruktur (rooms/{id}/game, öffentlich – OHNE Lösung):
     step          'idle' | 'open' | 'correct' | 'revealed'
     qIndex/qTotal Fortschritt
     question      aktueller Fragetext (erst wenn gezeigt)
     answer        Lösung – erst nach „richtig“ oder „Lösung zeigen“
     buzzerOpen    true = Buzzer freigegeben
     buzz          { uid, teamId, name, emoji } – wer zuerst gedrückt hat
                   (per Firebase-Transaktion, Security Rule: nur wenn leer)
     lockedPlayers { uid: true } – für diese Frage gesperrt
     lastWrong / lastCorrect  für Animationen und Sounds
   hostOnly/{id}/game:
     questions     [{ frage, antwort }]  – alle Fragen inkl. Lösungen
   ===================================================================== */

export default {
  id: 'buzzer-quiz',
  title: 'Buzzer-Quiz',
  icon: '🔔',
  wheelLabel: 'Buzzer',
  tagline: 'Wer zuerst drückt, darf antworten!',
  rules: 'Frage zeigen → alle buzzern → Schnellste*r antwortet. Richtig: +1 fürs Team. Falsch: nur diese Person ist für die Frage gesperrt.',
  styles: new URL('./style.css', import.meta.url).href,
  sample: new URL('./beispiel.json', import.meta.url).href,

  contentLabel: (n) => `${n} ${n === 1 ? 'Frage' : 'Fragen'}`,

  /** Hochgeladene Inhalte prüfen. Erwartet: [{ "frage": "…", "antwort": "…" }] */
  validateContent(raw) {
    if (!Array.isArray(raw)) {
      return { ok: false, error: 'Erwartet wird eine Liste: [ { "frage": "…", "antwort": "…" } ]' };
    }
    const items = [];
    for (const q of raw) {
      const frage = String(q?.frage ?? q?.question ?? '').trim();
      const antwort = String(q?.antwort ?? q?.answer ?? '').trim();
      if (frage && antwort) items.push({ frage: frage.slice(0, 500), antwort: antwort.slice(0, 300) });
    }
    if (!items.length) return { ok: false, error: 'Keine gültigen Fragen gefunden – jede braucht "frage" und "antwort".' };
    return { ok: true, items };
  },

  /** Anfangszustand beim Spielstart. */
  setup({ content }) {
    return {
      public: { step: 'idle', qIndex: -1, qTotal: content.length, buzzerOpen: false },
      hostOnly: { questions: content },
    };
  },

  views: {
    tv: () => import('./tv.js'),
    host: () => import('./host.js'),
    player: () => import('./player.js'),
  },
};

/* =====================================================================
   Spielmodul: DOPPELPACK 🤝  (Arbeitstitel)
   ---------------------------------------------------------------------
   Ein Spiel im Raum, nicht am Bildschirm: Je zwei Personen binden mit
   je EINER Hand gemeinsam eine Schleife. Die Moderation erklärt die
   Regeln live und vergibt die Punkte am Tablet.

   Der TV zeigt eine Schleifen-Animation und auf Wunsch eine Stoppuhr.
   Es gibt keine Fragen oder Bilder (noContent).

   Datenstruktur (rooms/{id}/game):
     timer   { running, startAt, elapsed }   Stoppuhr (ms, Serverzeit)
     lastPoint { teamId, delta, at }         für Sound/Animation am TV
   ===================================================================== */

export default {
  id: 'doppelpack',
  title: 'Doppelpack',
  icon: '🤝',
  wheelLabel: 'Doppelpack',
  noContent: true,
  rules: 'Läuft im Raum: Je zwei Personen binden mit je einer Hand gemeinsam eine Schleife. Du erklärst die Regeln, startest bei Bedarf die Stoppuhr auf dem TV und vergibst die Punkte mit −/+.',
  styles: new URL('./style.css', import.meta.url).href,
  sample: null,
  contentLabel: () => 'ohne Inhalte',
  validateContent: () => ({ ok: true, items: [] }),

  setup() {
    return { public: { timer: { running: false, startAt: 0, elapsed: 0 } }, hostOnly: {} };
  },

  views: {
    tv: () => import('./tv.js'),
    host: () => import('./host.js'),
    player: () => import('./player.js'),
  },
};

/** Laufende Zeit der Stoppuhr in ms. */
export function elapsed(timer, now) {
  if (!timer) return 0;
  return (timer.elapsed || 0) + (timer.running ? Math.max(0, now - (timer.startAt || now)) : 0);
}

/** 83 450 ms → „1:23,4“ */
export function fmt(ms) {
  const t = Math.floor(ms / 100);
  const m = Math.floor(t / 600);
  const s = Math.floor((t % 600) / 10);
  return `${m}:${String(s).padStart(2, '0')},${t % 10}`;
}

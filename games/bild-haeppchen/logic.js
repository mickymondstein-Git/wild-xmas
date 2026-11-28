/* =====================================================================
   Bild-Häppchen – gemeinsame Rechenlogik (TV, Moderation)
   ---------------------------------------------------------------------
   Wie viele Häppchen sind gerade offen? Das rechnet jedes Gerät selbst
   aus der Serverzeit aus – so laufen TV und Tablet synchron, ohne dass
   alle 4 Sekunden etwas in die Datenbank geschrieben werden muss.

     base          Häppchen, die beim letzten Start/Weiterlaufen offen waren
     runningSince  Serverzeit seit dem Weiterlaufen (null = Pause)
     interval      ms pro Häppchen
     buzz.at       Zeitpunkt des Buzzers → die Uhr steht ab da still
   ===================================================================== */

export const GRID = { cols: 6, rows: 4 };   // 24 Häppchen
export const INTERVAL = 4000;               // alle 4 Sekunden eins

export const total = (g) => (g.cols || GRID.cols) * (g.rows || GRID.rows);

/** Anzahl offener Häppchen zum Zeitpunkt now (Serverzeit). */
export function revealedCount(g, now) {
  const n = total(g);
  if (!g || g.step === 'idle' || g.imgIndex == null || g.imgIndex < 0) return 0;
  if (g.step === 'correct' || g.step === 'revealed') return n;
  const base = Number(g.base) || 0;
  const since = Number(g.runningSince);
  if (!since) return Math.min(n, base);                     // Pause
  const until = g.buzz ? Math.min(now, Number(g.buzz.at) || now) : now;
  const steps = Math.max(0, Math.floor((until - since) / (g.interval || INTERVAL)));
  return Math.min(n, base + steps);
}

/** Millisekunden bis zum nächsten Häppchen (für einen kleinen Countdown). */
export function msToNext(g, now) {
  const since = Number(g.runningSince);
  if (!since || g.buzz || g.step !== 'running') return null;
  const iv = g.interval || INTERVAL;
  return iv - ((now - since) % iv);
}

/** Zufällige Aufdeck-Reihenfolge der Häppchen. */
export function shuffledOrder(n) {
  const a = Array.from({ length: n }, (_, i) => i);
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

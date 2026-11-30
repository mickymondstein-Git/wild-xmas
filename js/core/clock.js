/* =====================================================================
   Wild Xmas – genaue Serveruhr (für Spiele, bei denen Millisekunden zählen)
   ---------------------------------------------------------------------
   Firebase kennt die Abweichung der Geräteuhr nur grob. Hier messen wir
   selbst: Serverzeit an clock/{uid} schreiben, Antwortzeit messen,
   zurücklesen. Die Messung mit der kürzesten Laufzeit gewinnt
   (Genauigkeit ≈ halbe Laufzeit, im WLAN meist unter 30 ms).

     await syncClock(api)        abgleichen (mehrere Messungen)
     serverNow()                 jetzt in Serverzeit (ms)
     serverAt(perfTime)          performance.now()-Zeitpunkt → Serverzeit
                                 (z. B. e.timeStamp eines Fingertipps)
   Braucht die Regel "clock/$uid" in database.rules.json.
   ===================================================================== */

let offset = null;       // Serverzeit − performance.now()
let quality = Infinity;  // Laufzeit (ms) der besten Messung
let fallback = null;     // () => Serverzeit nach Firebase-Schätzung
let running = null;

export const serverAt = (perf) => perf + (offset ?? ((fallback ? fallback() : Date.now()) - performance.now()));
export const serverNow = () => serverAt(performance.now());
export const clockQuality = () => quality;

/** Uhr abgleichen. Mehrfachaufrufe teilen sich eine laufende Messung. */
export function syncClock(api, samples = 6) {
  fallback = () => api.now();
  if (running) return running;
  running = (async () => {
    let best = null;
    for (let i = 0; i < samples; i++) {
      try {
        const t0 = performance.now();
        await api.set(`clock/${api.uid}`, api.TS);
        const t1 = performance.now();
        const s = await api.get(`clock/${api.uid}`);
        if (typeof s !== 'number') continue;
        const rtt = t1 - t0;
        if (!best || rtt < best.rtt) best = { rtt, off: s - (t0 + rtt / 2) };
      } catch (e) {
        console.warn('[Wild Xmas] Uhrabgleich', e.message);
        break;
      }
    }
    if (best) { offset = best.off; quality = best.rtt; }
    running = null;
    return quality;
  })();
  return running;
}

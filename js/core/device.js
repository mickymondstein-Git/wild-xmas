/* =====================================================================
   Wild Xmas – Geräte-Helfer: Bildschirm wach halten
   ---------------------------------------------------------------------
   Nutzt die Screen Wake Lock API (wo verfügbar), damit Handys und TV
   nicht in den Standby gehen. Der Browser gibt die Sperre frei, sobald
   der Tab im Hintergrund ist – deshalb wird sie bei jeder Rückkehr und
   bei jedem Tippen erneut angefordert.
   ===================================================================== */

export function keepAwake() {
  if (!('wakeLock' in navigator)) return;
  let lock = null;
  const request = async () => {
    if (document.visibilityState !== 'visible' || lock) return;
    try {
      lock = await navigator.wakeLock.request('screen');
      lock.addEventListener('release', () => { lock = null; });
    } catch { /* z. B. Energiesparmodus – dann eben nicht */ }
  };
  request();
  document.addEventListener('visibilitychange', request);
  document.addEventListener('click', request, { passive: true });
  document.addEventListener('touchend', request, { passive: true });
}

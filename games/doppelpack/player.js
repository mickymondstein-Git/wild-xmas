/* =====================================================================
   Doppelpack – Handy
   Hier passiert nichts am Handy: weglegen, Hände frei!
   ===================================================================== */

export default function mount(el, ctx) {
  const { patch } = ctx.ui;
  el.innerHTML = '<div class="dp-player"></div>';
  const box = el.firstElementChild;
  const unsub = ctx.subscribe((s) => {
    const g = s.game;
    if (!g) return;
    patch(box, g.phase === 'result'
      ? '<div class="dp-p-icon">🏁</div><div class="dp-p-status">Spiel vorbei</div><p class="dp-p-hint">Schau auf den Fernseher!</p>'
      : `<div class="dp-p-icon">🤝</div><div class="dp-p-status">Handy weg, Hände frei!</div>
         <p class="dp-p-hint">Dieses Spiel läuft im Raum. Hör gut zu, was die Moderation erklärt.</p>`);
  });
  return () => unsub();
}

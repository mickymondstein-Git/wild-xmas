/* =====================================================================
   Klugscheißer – Wörter bearbeiten (Moderation, ⚙️ Raum → Inhalte)
   Ein Wort pro Zeile:  Wort | echte Erklärung | falsche Erklärung
   Gespeichert in library/klugscheisser als [{ wort, echt, falsch }].
   ===================================================================== */

import { ID, MAX_LEN, clean } from './index.js';

export default function mount(el, ctx) {
  const { toast } = ctx.ui;
  const cur = ctx.state.library?.[ID];
  const list = (Array.isArray(cur) ? cur : Object.values(cur || {})).filter(Boolean);
  el.innerHTML = `
    <div class="ks-ce">
      <p class="small">Ein Wort pro Zeile: <code>Wort | echte Erklärung | falsche Erklärung</code>. Je Erklärung höchstens ${MAX_LEN} Zeichen, kurz und knapp wie im Lexikon. Die falsche ist ein Vorschlag für dich, wenn du beim kleineren Team mitschreibst.</p>
      <textarea class="ks-ce-text" rows="16" spellcheck="true" placeholder="Mumpitz | großer Unsinn | Hügel aus Schnee am Wegrand"></textarea>
      <div class="ks-ce-foot">
        <span class="small muted ks-ce-count"></span>
        <button class="btn btn-green ks-ce-save">💾 Speichern</button>
      </div>
    </div>`;
  const ta = el.querySelector('.ks-ce-text');
  ta.value = list.map((w) => `${w.wort} | ${w.echt} | ${w.falsch}`).join('\n');
  const lines = () => ta.value.split('\n').filter((l) => l.trim());
  const parse = () => lines()
    .map((l) => l.split('|'))
    .map(([w, e, f]) => ({ wort: String(w || '').trim().slice(0, 60), echt: clean(e), falsch: clean(f) }))
    .filter((w) => w.wort && w.echt && w.falsch);
  const upd = () => {
    const n = parse().length;
    const bad = lines().length - n;
    el.querySelector('.ks-ce-count').textContent = `${n} ${n === 1 ? 'Wort' : 'Wörter'}${bad ? ` · ⚠️ ${bad} unvollständig` : ''}`;
  };
  ta.addEventListener('input', upd);
  upd();
  el.querySelector('.ks-ce-save').addEventListener('click', async () => {
    const data = parse();
    if (data.length < lines().length) { toast('Mindestens eine Zeile ist unvollständig – bitte erst ergänzen.', 'bad'); return; }
    try {
      await ctx.api.set(`library/${ID}`, data.length ? data : null);
      toast(data.length ? `${data.length} Wörter gespeichert.` : 'Wörter gelöscht – es gelten die Beispiele.', 'ok');
    } catch (e) {
      toast(e.message || 'Speichern ging nicht.', 'bad');
    }
  });
  return () => {};
}

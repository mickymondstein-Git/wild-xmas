/* =====================================================================
   Gleich gedacht – Fragen bearbeiten (Moderation, ⚙️ Raum → Inhalte)
   Eine Frage pro Zeile. Gespeichert in library/gleich-gedacht als
   [{ frage }] – gilt für jeden Abend, nur für die Moderation lesbar.
   ===================================================================== */

import { ID } from './index.js';

export default function mount(el, ctx) {
  const { toast } = ctx.ui;
  const cur = ctx.state.library?.[ID];
  const list = (Array.isArray(cur) ? cur : Object.values(cur || {})).filter(Boolean);
  el.innerHTML = `
    <div class="gg-ce">
      <p class="small">Eine Frage pro Zeile. Gute Fragen haben <b>viele mögliche, aber naheliegende</b> Antworten –
        z. B. „Nenne ein typisches Weihnachtsessen“ oder „Was liegt garantiert unter jedem Baum?“. Gespielt wird in zufälliger Reihenfolge.</p>
      <textarea class="gg-ce-text" rows="14" spellcheck="true" placeholder="Nenne ein typisches Weihnachtsessen"></textarea>
      <div class="gg-ce-foot">
        <span class="small muted gg-ce-count"></span>
        <button class="btn btn-green gg-ce-save">💾 Speichern</button>
      </div>
    </div>`;
  const ta = el.querySelector('.gg-ce-text');
  ta.value = list.map((q) => q.frage).join('\n');
  const lines = () => ta.value.split('\n').map((l) => l.replace(/^\s*(\d+[.)]|[-*•])\s*/, '').trim()).filter(Boolean);
  const upd = () => { const n = lines().length; el.querySelector('.gg-ce-count').textContent = `${n} ${n === 1 ? 'Frage' : 'Fragen'}`; };
  ta.addEventListener('input', upd);
  upd();
  el.querySelector('.gg-ce-save').addEventListener('click', async () => {
    const data = lines().map((frage) => ({ frage: frage.slice(0, 160) }));
    try {
      await ctx.api.set(`library/${ID}`, data.length ? data : null);
      toast(data.length ? `${data.length} Fragen gespeichert.` : 'Fragen gelöscht – es gelten die Beispielfragen.', 'ok');
    } catch (e) {
      toast(e.message || 'Speichern ging nicht.', 'bad');
    }
  });
  return () => {};
}

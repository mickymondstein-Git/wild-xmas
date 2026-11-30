/* =====================================================================
   Poker Face – Fragen bearbeiten (Moderation, ⚙️ Raum → Inhalte)
   Eine Frage pro Zeile. Gespeichert in library/poker-face – gilt für
   jeden Abend, nur für die Moderation lesbar.
   ===================================================================== */

const ID = 'poker-face';

export default function mount(el, ctx) {
  const { toast } = ctx.ui;
  const cur = ctx.state.library?.[ID];
  const list = Array.isArray(cur) ? cur : Object.values(cur || {});
  el.innerHTML = `
    <div class="pf-ce">
      <p class="small">Eine Frage pro Zeile. Gut sind offene Fragen, auf die man mit einer <b>Geschichte</b> antwortet.
        Die Reihenfolge im Spiel ist zufällig.</p>
      <textarea class="pf-ce-text" rows="16" spellcheck="true" placeholder="Erzähl von einem seltsamen Geschenk …"></textarea>
      <div class="pf-ce-foot">
        <span class="small muted pf-ce-count"></span>
        <button class="btn btn-green pf-ce-save">💾 Speichern</button>
      </div>
    </div>`;
  const ta = el.querySelector('.pf-ce-text');
  const count = el.querySelector('.pf-ce-count');
  ta.value = list.map((q) => q?.frage || '').filter(Boolean).join('\n');
  const lines = () => ta.value.split('\n')
    .map((l) => l.replace(/^\s*(\d+[.)]|[-*•])\s*/, '').trim())   // „1.“ oder „- “ vorne weg
    .filter(Boolean);
  const upd = () => { const n = lines().length; count.textContent = `${n} ${n === 1 ? 'Frage' : 'Fragen'}`; };
  ta.addEventListener('input', upd);
  upd();

  el.querySelector('.pf-ce-save').addEventListener('click', async () => {
    const qs = lines().map((frage) => ({ frage: frage.slice(0, 400) }));
    try {
      await ctx.api.set(`library/${ID}`, qs.length ? qs : null);
      toast(qs.length ? `${qs.length} Fragen gespeichert.` : 'Fragen gelöscht – es gelten die Beispielfragen.', 'ok');
    } catch (e) {
      toast(e.message || 'Speichern ging nicht.', 'bad');
    }
  });
  return () => {};
}

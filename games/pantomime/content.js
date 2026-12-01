/* =====================================================================
   Funkstille – Begriffe bearbeiten (Moderation, ⚙️ Raum → Inhalte)
   Ein Begriff pro Zeile. Gespeichert in library/pantomime – gilt für
   jeden Abend, nur für die Moderation lesbar.
   ===================================================================== */

const ID = 'pantomime';

export default function mount(el, ctx) {
  const { toast } = ctx.ui;
  const cur = ctx.state.library?.[ID];
  const list = Array.isArray(cur) ? cur : Object.values(cur || {});
  el.innerHTML = `
    <div class="pm-ce">
      <p class="small">Ein Begriff pro Zeile. Gut sind Dinge, Tätigkeiten oder Filme, die man <b>ohne Worte</b> darstellen kann.
        Die Reihenfolge im Spiel ist zufällig. Nur du siehst die Begriffe – nie der TV oder die Handys.</p>
      <textarea class="pm-ce-text" rows="16" spellcheck="true" placeholder="Schneemann bauen"></textarea>
      <div class="pm-ce-foot">
        <span class="small muted pm-ce-count"></span>
        <button class="btn btn-green pm-ce-save">💾 Speichern</button>
      </div>
    </div>`;
  const ta = el.querySelector('.pm-ce-text');
  const count = el.querySelector('.pm-ce-count');
  ta.value = list.map((q) => q?.begriff || '').filter(Boolean).join('\n');
  const lines = () => ta.value.split('\n')
    .map((l) => l.replace(/^\s*(\d+[.)]|[-*•])\s*/, '').trim())   // „1.“ oder „- “ vorne weg
    .filter(Boolean);
  const upd = () => { const n = lines().length; count.textContent = `${n} ${n === 1 ? 'Begriff' : 'Begriffe'}`; };
  ta.addEventListener('input', upd);
  upd();

  el.querySelector('.pm-ce-save').addEventListener('click', async () => {
    const qs = lines().map((begriff) => ({ begriff: begriff.slice(0, 120) }));
    try {
      await ctx.api.set(`library/${ID}`, qs.length ? qs : null);
      toast(qs.length ? `${qs.length} Begriffe gespeichert.` : 'Begriffe gelöscht – es gelten die Beispielbegriffe.', 'ok');
    } catch (e) {
      toast(e.message || 'Speichern ging nicht.', 'bad');
    }
  });
  return () => {};
}

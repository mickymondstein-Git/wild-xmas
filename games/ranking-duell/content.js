/* =====================================================================
   Hitparade – Fragen bearbeiten (Moderation, ⚙️ Raum → Inhalte)
   Ein Block pro Frage, Blöcke durch eine Leerzeile getrennt:
     Top 6: Bond-Darsteller nach Anzahl Filme
     1. Roger Moore (7)
     2. Sean Connery (6)
     …
   Gleiche Nummer = Gleichstand. Gespeichert in library/ranking-duell.
   ===================================================================== */

import { ID, parseText, toText, MIN_ANSWERS, MAX_ANSWERS } from './index.js';

export default function mount(el, ctx) {
  const { esc, toast } = ctx.ui;
  const cur = ctx.state.library?.[ID];
  const list = Array.isArray(cur) ? cur.filter(Boolean) : Object.values(cur || {});
  el.innerHTML = `
    <div class="td-ce">
      <p class="small">Ein Block pro Frage, dazwischen eine <b>Leerzeile</b>. Erste Zeile: die Frage.
        Darunter die Antworten mit Platz, z. B. <code>1. Roger Moore (7)</code>.
        Gleiche Nummer = Gleichstand. ${MIN_ANSWERS}–${MAX_ANSWERS} Antworten pro Frage.
        Die Reihenfolge der Fragen im Spiel ist zufällig.</p>
      <textarea class="td-ce-text" rows="18" spellcheck="true" placeholder="Top 5: Tiere nach Anzahl der Beine&#10;1. Spinne (8)&#10;2. Käfer (6)&#10;3. Hund (4)&#10;3. Katze (4)&#10;5. Huhn (2)"></textarea>
      <div class="td-ce-check small"></div>
      <div class="td-ce-foot">
        <span class="small muted td-ce-count"></span>
        <button class="btn btn-green td-ce-save">💾 Speichern</button>
      </div>
    </div>`;
  const ta = el.querySelector('.td-ce-text');
  const check = el.querySelector('.td-ce-check');
  const count = el.querySelector('.td-ce-count');
  const saveBtn = el.querySelector('.td-ce-save');
  ta.value = toText(list);

  function upd() {
    const qs = parseText(ta.value);
    const bad = qs.filter((q) => q.error);
    count.textContent = `${qs.length} ${qs.length === 1 ? 'Frage' : 'Fragen'}`;
    check.innerHTML = bad.length
      ? bad.map((q) => `<div class="td-ce-err">⚠️ <b>${esc(q.frage || '(ohne Frage)')}</b>: ${esc(q.error)}</div>`).join('')
      : qs.length ? '<span class="td-ce-ok">✔ Alles lesbar.</span>' : '';
    saveBtn.disabled = bad.length > 0;
    return qs;
  }
  ta.addEventListener('input', upd);
  upd();

  saveBtn.addEventListener('click', async () => {
    const qs = upd();
    if (qs.some((q) => q.error)) return;
    const data = qs.map(({ frage, antworten, quelle }) => (quelle ? { frage, antworten, quelle } : { frage, antworten }));
    try {
      await ctx.api.set(`library/${ID}`, data.length ? data : null);
      toast(data.length ? `${data.length} Fragen gespeichert.` : 'Fragen gelöscht – es gelten die Beispielfragen.', 'ok');
    } catch (e) {
      toast(e.message || 'Speichern ging nicht.', 'bad');
    }
  });
  return () => {};
}

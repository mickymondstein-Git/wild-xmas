/* =====================================================================
   Funkstille – Begriffe bearbeiten (Moderation, ⚙️ Raum → Inhalte)
   Neun Felder, eins pro Themengebiet (4 Korken, 5 Pantomime), ein Begriff pro Zeile.
   Gespeichert in library/pantomime als [{ begriff, kategorie }] – gilt
   für jeden Abend, nur für die Moderation lesbar.
   ===================================================================== */

import { ID, KATEGORIEN } from './index.js';

const PLACEHOLDER = {
  film: 'Der weiße Hai',
  promi: 'Albert Einstein',
  spruch: 'Mit dem Kopf durch die Wand',
  song: 'Atemlos durch die Nacht',
  taetig: 'Einen Reifen wechseln',
  beruf: 'Bademeister',
  sport: 'Kugelstoßen',
  tier: 'Robbe',
  ding: 'Scheibenwischer',
};

export default function mount(el, ctx) {
  const { esc, toast } = ctx.ui;
  const cur = ctx.state.library?.[ID];
  const list = (Array.isArray(cur) ? cur : Object.values(cur || {})).filter(Boolean);
  const loose = list.filter((b) => !KATEGORIEN.some((k) => k.id === b.kategorie));
  el.innerHTML = `
    <div class="pm-ce">
      <p class="small">Ein Begriff pro Zeile, sortiert nach Themengebiet. Die 🤫 Pantomime-Runde zieht nur aus Tätigkeiten, Berufe, Sport, Tiere, Dinge – die 🍾 Korken-Runden aus Filmtitel, Prominente, Sprüche, Songtitel (jeweils gemischt);
        das Gebiet steht groß auf dem TV, der Begriff nur auf deinem Tablet.</p>
      ${KATEGORIEN.map((k) => `
        <label class="pm-ce-kat">
          <span class="pm-ce-head"><b>${k.icon} ${esc(k.label)}</b> <span class="small muted" data-count="${k.id}"></span></span>
          <textarea class="pm-ce-text" data-kat="${k.id}" rows="6" spellcheck="true" placeholder="${esc(PLACEHOLDER[k.id])}"></textarea>
        </label>`).join('')}
      ${loose.length ? `<p class="small muted">${loose.length} ältere Begriffe ohne Themengebiet stehen unter Filmtitel – bitte verschieben.</p>` : ''}
      <div class="pm-ce-foot">
        <span class="small muted pm-ce-count"></span>
        <button class="btn btn-green pm-ce-save">💾 Speichern</button>
      </div>
    </div>`;
  const areas = [...el.querySelectorAll('.pm-ce-text')];
  for (const ta of areas) {
    const k = ta.dataset.kat;
    ta.value = list.filter((b) => b.kategorie === k || (k === 'film' && loose.includes(b))).map((b) => b.begriff).join('\n');
  }
  const lines = (ta) => ta.value.split('\n')
    .map((l) => l.replace(/^\s*(\d+[.)]|[-*•])\s*/, '').trim())
    .filter(Boolean);
  const upd = () => {
    let total = 0;
    for (const ta of areas) {
      const n = lines(ta).length;
      total += n;
      el.querySelector(`[data-count="${ta.dataset.kat}"]`).textContent = `· ${n}`;
    }
    el.querySelector('.pm-ce-count').textContent = `${total} ${total === 1 ? 'Begriff' : 'Begriffe'} insgesamt`;
  };
  areas.forEach((ta) => ta.addEventListener('input', upd));
  upd();

  el.querySelector('.pm-ce-save').addEventListener('click', async () => {
    const data = areas.flatMap((ta) => lines(ta).map((begriff) => ({ begriff: begriff.slice(0, 120), kategorie: ta.dataset.kat })));
    try {
      await ctx.api.set(`library/${ID}`, data.length ? data : null);
      toast(data.length ? `${data.length} Begriffe gespeichert.` : 'Begriffe gelöscht – es gelten die Beispielbegriffe.', 'ok');
    } catch (e) {
      toast(e.message || 'Speichern ging nicht.', 'bad');
    }
  });
  return () => {};
}

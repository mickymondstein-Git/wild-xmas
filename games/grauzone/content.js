/* =====================================================================
   Grauzone – Gegensatzpaare bearbeiten (Moderation, ⚙️ Raum → Inhalte)
   Ein Paar pro Zeile: „alt – jung“ (links = 1, rechts = 10).
   Gespeichert in library/grauzone als [{ links, rechts }].
   ===================================================================== */

import { ID } from './index.js';

export default function mount(el, ctx) {
  const { toast } = ctx.ui;
  const cur = ctx.state.library?.[ID];
  const list = (Array.isArray(cur) ? cur : Object.values(cur || {})).filter(Boolean);
  el.innerHTML = `
    <div class="gz-ce">
      <p class="small">Ein Gegensatzpaar pro Zeile, getrennt mit <b>–</b>: links steht die 1, rechts die 10 (z. B. <code>alt – jung</code>). Gespielt wird in zufälliger Reihenfolge.</p>
      <textarea class="gz-ce-text" rows="16" spellcheck="true" placeholder="alt – jung&#10;billig – teuer"></textarea>
      <div class="gz-ce-foot">
        <span class="small muted gz-ce-count"></span>
        <button class="btn btn-green gz-ce-save">💾 Speichern</button>
      </div>
    </div>`;
  const ta = el.querySelector('.gz-ce-text');
  ta.value = list.map((p) => `${p.links} – ${p.rechts}`).join('\n');
  const parse = () => ta.value.split('\n')
    .map((l) => l.split(/\s+[–—-]\s+|\s*◀─*▶\s*/))
    .map(([l, r]) => ({ links: String(l || '').trim().slice(0, 60), rechts: String(r || '').trim().slice(0, 60) }))
    .filter((p) => p.links && p.rechts);
  const upd = () => { const n = parse().length; el.querySelector('.gz-ce-count').textContent = `${n} ${n === 1 ? 'Paar' : 'Paare'}`; };
  ta.addEventListener('input', upd);
  upd();
  el.querySelector('.gz-ce-save').addEventListener('click', async () => {
    const data = parse();
    try {
      await ctx.api.set(`library/${ID}`, data.length ? data : null);
      toast(data.length ? `${data.length} Paare gespeichert.` : 'Paare gelöscht – es gelten die Beispiele.', 'ok');
    } catch (e) {
      toast(e.message || 'Speichern ging nicht.', 'bad');
    }
  });
  return () => {};
}

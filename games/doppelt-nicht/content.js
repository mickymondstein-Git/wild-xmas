/* =====================================================================
   Doppelt hält schlechter – Kategorien bearbeiten (Moderation, ⚙️ Raum → Inhalte)
   Format: eine Zeile mit „# Kategorie“, darunter eine Lösung pro Zeile;
   weitere akzeptierte Schreibweisen mit | dahinter („John Lennon|Lennon“).
   Gespeichert in library/doppelt-nicht als [{ kategorie, begriffe }].
   ===================================================================== */

import { ID } from './index.js';

export default function mount(el, ctx) {
  const { toast } = ctx.ui;
  const cur = ctx.state.library?.[ID];
  const list = (Array.isArray(cur) ? cur : Object.values(cur || {})).filter(Boolean);
  el.innerHTML = `
    <div class="dn-ce">
      <p class="small">Jede Kategorie beginnt mit <b>#</b>, darunter eine Lösung pro Zeile. Weitere Schreibweisen, die auch zählen sollen,
        mit <b>|</b> dahinter – z. B. <code>John Lennon|Lennon</code>. Gespielt wird in zufälliger Reihenfolge.</p>
      <textarea class="dn-ce-text" rows="18" spellcheck="false" placeholder="# Mitglieder der Beatles&#10;John Lennon|Lennon&#10;Paul McCartney|McCartney&#10;…"></textarea>
      <div class="dn-ce-foot">
        <span class="small muted dn-ce-count"></span>
        <button class="btn btn-green dn-ce-save">💾 Speichern</button>
      </div>
    </div>`;
  const ta = el.querySelector('.dn-ce-text');
  ta.value = list.map((c) => `# ${c.kategorie}\n${(c.begriffe || []).join('\n')}`).join('\n\n');
  const parse = () => {
    const out = [];
    for (const raw of ta.value.split('\n')) {
      const l = raw.trim();
      if (!l) continue;
      if (l.startsWith('#')) out.push({ kategorie: l.replace(/^#+\s*/, '').slice(0, 120), begriffe: [] });
      else if (out.length) out[out.length - 1].begriffe.push(l.replace(/^\s*(\d+[.)]|[-*•])\s*/, '').slice(0, 120));
    }
    return out.filter((c) => c.kategorie && c.begriffe.length);
  };
  const upd = () => { const n = parse().length; el.querySelector('.dn-ce-count').textContent = `${n} ${n === 1 ? 'Kategorie' : 'Kategorien'}`; };
  ta.addEventListener('input', upd);
  upd();
  el.querySelector('.dn-ce-save').addEventListener('click', async () => {
    const data = parse();
    try {
      await ctx.api.set(`library/${ID}`, data.length ? data : null);
      toast(data.length ? `${data.length} Kategorien gespeichert.` : 'Kategorien gelöscht – es gelten die Beispiele.', 'ok');
    } catch (e) {
      toast(e.message || 'Speichern ging nicht.', 'bad');
    }
  });
  return () => {};
}

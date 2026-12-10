/* =====================================================================
   Bild-Häppchen – Bilder verwalten (Moderation, ⚙️ Raum → Inhalte)
   ---------------------------------------------------------------------
   Fotos vom Tablet/Handy auswählen → werden im Browser verkleinert
   (max. 1600 px, JPEG) und NUR in hostOnly gespeichert. Erst wenn ein
   Bild im Spiel drankommt, wird genau dieses eine für den TV freigegeben.
   Die Lösung wird aus dem Dateinamen vorgeschlagen und ist änderbar.
   ===================================================================== */

import { fileToJpeg } from '../../js/core/image.js';
import { KATEGORIEN, katOf } from './index.js';

const ID = 'bild-haeppchen';

export default function mount(el, ctx) {
  const { esc, patch, toast, confirmDialog } = ctx.ui;
  const base = `library/${ID}`;     // gehört zum Spiel, gilt für jeden Abend

  el.innerHTML = `
    <div class="bh-ce">
      <p class="small">Die Bilder gehören zum Spiel und gelten an <b>jedem Abend</b>, bis du sie austauschst.
        Sie werden automatisch verkleinert und sind nur für die Moderation sichtbar. Der <b>Dateiname wird zur Lösung</b>, z. B. <code>Helene Fischer.jpg</code>.
        Eine Nummer vorne legt die Reihenfolge fest und wird weggelassen: <code>03 Eiffelturm.jpg</code> → „Eiffelturm“.</p>
      <div class="bh-ce-adds">
        <label class="btn btn-block btn-green bh-ce-add">📁 Ganzen Ordner importieren
          <input type="file" class="bh-ce-folder" webkitdirectory multiple hidden></label>
        <label class="btn btn-block btn-dark bh-ce-add">＋ Einzelne Bilder
          <input type="file" class="bh-ce-files" accept="image/*" multiple hidden></label>
      </div>
      <label class="bh-ce-newkat small">Kategorie für neue Bilder:
        <select class="field bh-ce-katsel">${KATEGORIEN.map((k) => `<option value="${k.id}">${k.icon} ${k.label}</option>`).join('')}</select></label>
      <div class="bh-ce-drop small">… oder Bilder bzw. einen Ordner einfach hierher ziehen</div>
      <div class="bh-ce-progress small" hidden></div>
      <div class="bh-ce-list"></div>
    </div>`;
  const list = el.querySelector('.bh-ce-list');
  const prog = el.querySelector('.bh-ce-progress');

  const items = () => {
    const c = ctx.state.library?.[ID];
    if (!c || Array.isArray(c)) return [];
    return Object.entries(c).map(([k, v]) => ({ ...v, key: k })).sort((a, b) => (a.n || 0) - (b.n || 0));
  };

  // Lösung aus dem Dateinamen: "03_der-weihnachtsmann_2.jpg" → "Der weihnachtsmann"
  const guess = (name) => {
    let s = name.replace(/\.[^.]+$/, '')
      .replace(/^\s*\d+\s*[-_.)]?\s*/, '')           // Nummer vorne (nur Reihenfolge)
      .replace(/_+/g, ' ');
    if (!/\s/.test(s)) s = s.replace(/-+/g, ' ');     // "helene-fischer" → "helene fischer", "Jean-Claude Van Damme" bleibt
    s = s.replace(/\s*\(\d+\)$|\s+\d+$/, '')          // „(2)“ oder Nummer hinten
      .replace(/\s+/g, ' ').trim();
    return s ? s[0].toUpperCase() + s.slice(1) : '';
  };
  const isImage = (f) => /^image\//.test(f.type) || /\.(jpe?g|png|webp|gif|avif|bmp)$/i.test(f.name);

  /** Bilder importieren: nach Dateiname sortiert, bereits vorhandene Lösungen werden übersprungen. */
  async function importFiles(list) {
    const all = [...list].filter((f) => !f.name.startsWith('.'));
    const files = all.filter(isImage)
      .sort((a, b) => a.name.localeCompare(b.name, 'de', { numeric: true, sensitivity: 'base' }));
    if (!files.length) return toast(all.length ? 'Keine Bilder gefunden (JPG, PNG, WEBP …).' : 'Nichts ausgewählt.', 'bad');
    const have = new Set(items().map((it) => (it.antwort || '').toLowerCase()));
    const maxN = Math.max(0, ...items().map((it) => Number(it.n) || 0));
    prog.hidden = false;
    let n = 0, added = 0, skipped = 0, failed = 0;
    for (const f of files) {
      prog.textContent = `⏳ Bild ${++n} von ${files.length}: ${f.name}`;
      const antwort = guess(f.name);
      if (antwort && have.has(antwort.toLowerCase())) { skipped++; continue; }
      try {
        const bild = await fileToJpeg(f);
        const key = ctx.api.newKey(base);
        const kategorie = el.querySelector('.bh-ce-katsel').value || 'promi';
        await ctx.api.set(`${base}/${key}`, { bild, antwort, n: maxN + n, kategorie });
        have.add(antwort.toLowerCase());
        added++;
      } catch (err) {
        failed++;
        toast(`„${f.name}“ ging nicht: ${err.message || 'unbekannter Fehler'}`, 'bad');
      }
    }
    prog.hidden = true;
    const parts = [`${added} ${added === 1 ? 'Bild' : 'Bilder'} hinzugefügt`];
    if (skipped) parts.push(`${skipped} schon vorhanden`);
    if (failed) parts.push(`${failed} fehlgeschlagen`);
    toast(`${parts.join(' · ')}. Lösungen prüfen!`, added ? 'ok' : '');
  }

  el.querySelectorAll('.bh-ce-folder, .bh-ce-files').forEach((inp) => inp.addEventListener('change', (e) => {
    const files = [...e.target.files];
    e.target.value = '';
    importFiles(files);
  }));

  // Ziehen & Ablegen – auch ganze Ordner (Unterordner werden mit eingelesen)
  const box = el.querySelector('.bh-ce');
  const readEntry = (entry) => new Promise((resolve) => {
    if (entry.isFile) entry.file((f) => resolve([f]), () => resolve([]));
    else if (entry.isDirectory) {
      const reader = entry.createReader();
      const out = [];
      const next = () => reader.readEntries(async (batch) => {
        if (!batch.length) return resolve((await Promise.all(out.map(readEntry))).flat());
        out.push(...batch);
        next();
      }, () => resolve([]));
      next();
    } else resolve([]);
  });
  box.addEventListener('dragover', (e) => { e.preventDefault(); box.classList.add('is-drag'); });
  box.addEventListener('dragleave', (e) => { if (!box.contains(e.relatedTarget)) box.classList.remove('is-drag'); });
  box.addEventListener('drop', async (e) => {
    e.preventDefault();
    box.classList.remove('is-drag');
    const entries = [...(e.dataTransfer.items || [])].map((it) => it.webkitGetAsEntry?.()).filter(Boolean);
    const files = entries.length ? (await Promise.all(entries.map(readEntry))).flat() : [...e.dataTransfer.files];
    importFiles(files);
  });

  // Lösung ändern (beim Verlassen des Feldes speichern)
  list.addEventListener('change', (e) => {
    const inp = e.target.closest('[data-answer]');
    if (inp) ctx.api.set(`${base}/${inp.dataset.answer}/antwort`, inp.value.trim().slice(0, 200));
    const ks = e.target.closest('[data-kat]');
    if (ks) ctx.api.set(`${base}/${ks.dataset.kat}/kategorie`, ks.value);
  });

  list.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const its = items();
    const i = its.findIndex((x) => x.key === b.dataset.key);
    if (b.dataset.act === 'del') {
      if (!(await confirmDialog('Bild löschen?', `„${its[i]?.antwort || 'Ohne Lösung'}“ wird aus dem Spiel entfernt (für alle Abende).`, 'Löschen', 'btn-red'))) return;
      await ctx.api.remove(`${base}/${b.dataset.key}`);
    }
    if (b.dataset.act === 'up' || b.dataset.act === 'down') {
      const j = b.dataset.act === 'up' ? i - 1 : i + 1;
      if (j < 0 || j >= its.length) return;
      await ctx.api.update(base, { [`${its[i].key}/n`]: its[j].n || 0, [`${its[j].key}/n`]: its[i].n || 0 });
    }
  });

  function render() {
    const its = items();
    if (!its.length) {
      patch(list, '<p class="muted bh-ce-empty">Noch keine eigenen Bilder – im Spiel gelten die Beispielbilder.</p>');
      return;
    }
    patch(list, `
      <div class="label muted">${its.length} ${its.length === 1 ? 'Bild' : 'Bilder'} · Reihenfolge = Spielreihenfolge</div>
      ${its.map((it, i) => `
        <div class="bh-ce-item">
          <span class="bh-ce-no">${i + 1}</span>
          <img class="bh-ce-thumb" src="${esc(it.bild)}" alt="">
          <div class="bh-ce-fields">
            <input class="field bh-ce-answer ${it.antwort ? '' : 'is-missing'}" data-answer="${esc(it.key)}" value="${esc(it.antwort || '')}" placeholder="Lösung eintragen …" maxlength="200">
            <select class="field bh-ce-kat" data-kat="${esc(it.key)}">${KATEGORIEN.map((k) => `<option value="${k.id}" ${katOf(it) === k.id ? 'selected' : ''}>${k.icon} ${k.label}</option>`).join('')}</select>
          </div>
          <div class="bh-ce-btns">
            <button class="btn btn-sm btn-dark" data-act="up" data-key="${esc(it.key)}" ${i === 0 ? 'disabled' : ''} title="nach oben">▲</button>
            <button class="btn btn-sm btn-dark" data-act="down" data-key="${esc(it.key)}" ${i === its.length - 1 ? 'disabled' : ''} title="nach unten">▼</button>
            <button class="btn btn-sm btn-red" data-act="del" data-key="${esc(it.key)}" title="löschen">🗑</button>
          </div>
        </div>`).join('')}`);
  }

  const unsub = ctx.subscribe(render);
  render();
  return () => unsub();
}

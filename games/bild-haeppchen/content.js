/* =====================================================================
   Bild-Häppchen – Bilder verwalten (Moderation, ⚙️ Raum → Inhalte)
   ---------------------------------------------------------------------
   Fotos vom Tablet/Handy auswählen → werden im Browser verkleinert
   (max. 1600 px, JPEG) und NUR in hostOnly gespeichert. Erst wenn ein
   Bild im Spiel drankommt, wird genau dieses eine für den TV freigegeben.
   Die Lösung wird aus dem Dateinamen vorgeschlagen und ist änderbar.
   ===================================================================== */

import { fileToJpeg } from '../../js/core/image.js';

const ID = 'bild-haeppchen';

export default function mount(el, ctx) {
  const { esc, patch, toast, confirmDialog } = ctx.ui;
  const base = `hostOnly/${ctx.roomId}/content/${ID}`;

  el.innerHTML = `
    <div class="bh-ce">
      <p class="small">Wähle Fotos aus – sie werden automatisch verkleinert und nur in diesem Raum gespeichert
        (nur für die Moderation sichtbar). Trag bei jedem Bild die <b>Lösung</b> ein.</p>
      <label class="btn btn-block btn-green bh-ce-add">＋ Bilder hinzufügen
        <input type="file" accept="image/*" multiple hidden></label>
      <div class="bh-ce-progress small" hidden></div>
      <div class="bh-ce-list"></div>
    </div>`;
  const list = el.querySelector('.bh-ce-list');
  const prog = el.querySelector('.bh-ce-progress');

  const items = () => {
    const c = ctx.state.hostOnly?.content?.[ID];
    if (!c || Array.isArray(c)) return [];
    return Object.entries(c).map(([k, v]) => ({ ...v, key: k })).sort((a, b) => (a.n || 0) - (b.n || 0));
  };

  // Vorschlag für die Lösung aus dem Dateinamen: "der-weihnachtsmann_2.jpg" → "Der Weihnachtsmann"
  const guess = (name) => {
    const s = name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').replace(/\s*\d+$/, '').trim();
    return s ? s[0].toUpperCase() + s.slice(1) : '';
  };

  el.querySelector('input[type=file]').addEventListener('change', async (e) => {
    const files = [...e.target.files];
    e.target.value = '';
    if (!files.length) return;
    prog.hidden = false;
    let n = 0;
    const t0 = Date.now();
    for (const f of files) {
      prog.textContent = `⏳ Bild ${++n} von ${files.length} wird vorbereitet …`;
      try {
        const bild = await fileToJpeg(f);
        const key = ctx.api.newKey(base);
        await ctx.api.set(`${base}/${key}`, { bild, antwort: guess(f.name), n: t0 + n });
      } catch (err) {
        toast(err.message || `„${f.name}“ ging nicht.`, 'bad');
      }
    }
    prog.hidden = true;
    toast(`${files.length} ${files.length === 1 ? 'Bild' : 'Bilder'} hinzugefügt. Lösungen prüfen!`, 'ok');
  });

  // Lösung ändern (beim Verlassen des Feldes speichern)
  list.addEventListener('change', (e) => {
    const inp = e.target.closest('[data-answer]');
    if (inp) ctx.api.set(`${base}/${inp.dataset.answer}/antwort`, inp.value.trim().slice(0, 200));
  });

  list.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const its = items();
    const i = its.findIndex((x) => x.key === b.dataset.key);
    if (b.dataset.act === 'del') {
      if (!(await confirmDialog('Bild löschen?', `„${its[i]?.antwort || 'Ohne Lösung'}“ wird aus diesem Raum entfernt.`, 'Löschen', 'btn-red'))) return;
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
          <input class="field bh-ce-answer ${it.antwort ? '' : 'is-missing'}" data-answer="${esc(it.key)}" value="${esc(it.antwort || '')}" placeholder="Lösung eintragen …" maxlength="200">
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

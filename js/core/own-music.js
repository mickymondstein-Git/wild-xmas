/* =====================================================================
   Wild Xmas – eigene Lobby-Musik vom TV-Gerät (nur TV)
   ---------------------------------------------------------------------
   Eine MP3 vom Laptop auf die TV-Seite ziehen oder über den Knopf
   „📁 Lobby-Musik“ wählen. Die Datei bleibt NUR in diesem Browser
   (IndexedDB) – sie geht weder ins Repo noch in die Datenbank. Gedacht
   für Musik, die nicht öffentlich im Netz stehen darf.
   Je Anlass (js/config.js) eine Datei. Ohne eigene Datei läuft LOBBY_MUSIC.
   ===================================================================== */

const DB = 'wx-tv';
const STORE = 'musik';
const MAX_MB = 60;

const open = () => new Promise((ok, no) => {
  const r = indexedDB.open(DB, 1);
  r.onupgradeneeded = () => r.result.createObjectStore(STORE);
  r.onsuccess = () => ok(r.result);
  r.onerror = () => no(r.error);
});
async function run(mode, fn) {
  const db = await open();
  try {
    return await new Promise((ok, no) => {
      const t = db.transaction(STORE, mode);
      const r = fn(t.objectStore(STORE));
      t.oncomplete = () => ok(r.result);
      t.onerror = t.onabort = () => no(t.error);
    });
  } finally { db.close(); }
}

/**
 * controls: Leiste mit den Bedienknöpfen
 * opts: { key (Anlass), setFile(url | null), toast(text, art) }
 */
export function initOwnMusic(controls, { key, setFile, toast }) {
  const pick = document.createElement('button');
  pick.className = 'btn btn-sm btn-dark own-music-btn';
  const del = document.createElement('button');
  del.className = 'btn btn-sm btn-dark own-music-del';
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'audio/*,.mp3';
  input.hidden = true;
  controls.append(pick, del, input);

  let url = null;
  let armed = 0;
  function show(rec) {
    if (url) URL.revokeObjectURL(url);
    url = rec ? URL.createObjectURL(rec.blob) : null;
    setFile(url);
    pick.textContent = rec ? `📁 ${rec.name.replace(/\.\w+$/, '').slice(0, 28)}` : '📁 Lobby-Musik';
    pick.title = 'Musik fürs Anmeldebild wählen – bleibt nur auf diesem Gerät';
    del.hidden = !rec;
    del.textContent = '✖ Entfernen';
    armed = 0;
  }

  async function save(file) {
    if (!file) return;
    if (!/^audio\//.test(file.type) && !/\.(mp3|m4a|ogg|wav)$/i.test(file.name)) return toast('Das ist keine Musikdatei.', 'bad');
    if (file.size > MAX_MB * 1048576) return toast(`Die Datei ist zu groß (höchstens ${MAX_MB} MB).`, 'bad');
    const rec = { name: file.name, blob: new Blob([await file.arrayBuffer()], { type: file.type || 'audio/mpeg' }) };
    show(rec);
    try {
      await run('readwrite', (s) => s.put(rec, key));
      navigator.storage?.persist?.().catch(() => {});
      toast(`🎵 „${file.name}“ läuft jetzt auf dem Anmeldebild`, 'ok');
    } catch (e) {
      console.warn('Lobby-Musik nicht gespeichert', e);
      toast('Läuft jetzt, konnte aber nicht dauerhaft gespeichert werden.', 'bad');
    }
  }

  pick.addEventListener('click', () => { pick.blur(); input.click(); });
  input.addEventListener('change', () => { save(input.files[0]); input.value = ''; });
  // Zwei Klicks zum Entfernen, damit es nicht aus Versehen passiert
  del.addEventListener('click', async () => {
    del.blur();
    if (Date.now() - armed > 4000) {
      armed = Date.now();
      del.textContent = 'Wirklich?';
      setTimeout(() => { if (Date.now() - armed >= 4000) del.textContent = '✖ Entfernen'; }, 4100);
      return;
    }
    await run('readwrite', (s) => s.delete(key)).catch(() => {});
    show(null);
    toast('Eigene Lobby-Musik entfernt', 'ok');
  });
  const hasFile = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
  addEventListener('dragover', (e) => { if (hasFile(e)) e.preventDefault(); });
  addEventListener('drop', (e) => { if (hasFile(e)) { e.preventDefault(); save(e.dataTransfer.files[0]); } });

  del.hidden = true;
  pick.textContent = '📁 Lobby-Musik';
  run('readonly', (s) => s.get(key)).then((rec) => { if (rec?.blob) show(rec); })
    .catch((e) => console.warn('Lobby-Musik nicht lesbar', e));
}

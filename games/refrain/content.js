/* =====================================================================
   Mind the Gap – Song-Editor (Moderation, ⚙️ Raum → Inhalte → 🎵 Songs verwalten)
   ---------------------------------------------------------------------
   1. MP3s auswählen (einzeln, ganzer Ordner oder hineinziehen)
   2. Song öffnen, anhören, zwei Marken setzen:
        🔇 Stumm ab hier   🎶 Refrain (erstes Wort des Refrains)
   3. Speichern → nur ein Ausschnitt (Anlauf + Lücke + ein paar Sekunden
      Refrain) wird gespeichert. MP3s werden dabei nicht neu kodiert,
      sondern bildgenau zerschnitten (volle Qualität, ca. 0,5–1,5 MB).
   Gespeichert: library/refrain/{key} (Marken) + libraryMedia/refrain/{key}
   (Musik) – nur für die Moderation lesbar, gilt für jeden Abend.
   ===================================================================== */

import { ID } from './index.js';
import { mp3Frames, mp3Slice, readTags, wavClip, alignOffset, toDataUrl, decode } from './audio.js';

const TAIL = 12;          // so viele Sekunden Refrain bleiben im Ausschnitt
const MAX_URL = 9.5e6;    // Firebase erlaubt max. 10 MB pro Text

const fmt = (t) => {
  if (t == null || Number.isNaN(t)) return '–';
  const m = Math.floor(t / 60);
  const s = (t - m * 60).toFixed(1).padStart(4, '0').replace('.', ',');
  return `${m}:${s}`;
};
const isAudio = (f) => /^audio\//.test(f.type) || /\.(mp3|m4a|aac|wav|ogg|flac)$/i.test(f.name);
/** Zusätze wie „(Remastered 2011)“, „(2020 Remaster)“, „(Original Version)“, „[Explicit]“ weglassen – auf dem Handy stört das. */
const cleanTitle = (t) => String(t || '')
  .replace(/\s*[([][^)\]]*\b(remaster(ed)?|original version|explicit|digitally|mono|stereo|single version|radio edit)\b[^)\]]*[)\]]/gi, '')
  .replace(/\s*-\s*\d{4}\s*-?\s*remaster(ed)?\b.*$/i, '')
  .replace(/\s{2,}/g, ' ').trim();
const guessName = (f) => cleanTitle(f.name.replace(/\.[^.]+$/, '').replace(/^\s*(\d+-)?\d+\s*[-_.)]?\s*/, '').replace(/_+/g, ' ').trim());

export default function mount(el, ctx) {
  const { esc, patch, toast, confirmDialog } = ctx.ui;
  const base = `library/${ID}`;
  const mediaBase = `libraryMedia/${ID}`;
  let queue = [];           // [{ id, file, name, folder }]
  let filter = '';
  let ed = null;            // offener Editor
  let ac = null;
  let closed = false;

  el.innerHTML = `
    <div class="rf-ce">
      <p class="small">Die Songs gehören zum Spiel und gelten an <b>jedem Abend</b>. Gespeichert wird nur ein kurzer Ausschnitt
        rund um den Refrain – nur für die Moderation lesbar. So geht’s: MP3 auswählen → anhören →
        <b>🔇 Stumm</b> kurz vor dem Refrain setzen (gern am Ende einer Zeile) → <b>🎶 Refrain</b> genau aufs erste Wort → speichern.</p>
      <div class="rf-ce-adds">
        <label class="btn btn-green">🎵 MP3s auswählen<input type="file" class="rf-ce-files" accept="audio/*,.mp3" multiple hidden></label>
        <label class="btn btn-dark">📁 Ganzen Ordner<input type="file" class="rf-ce-folder" webkitdirectory multiple hidden></label>
        <span class="rf-ce-drop small">… oder Dateien/Ordner hierher ziehen</span>
      </div>
      <div class="rf-ce-queue" hidden>
        <h3 class="rf-ce-h rf-ce-qtitle"></h3>
        <input class="rf-ce-filter" type="search" placeholder="🔍 Suchen (Titel oder Ordner) …">
        <div class="rf-ce-qlist"></div>
      </div>
      <div class="rf-ce-editor"></div>
      <div class="rf-ce-saved"></div>
    </div>`;
  const $ = (s) => el.querySelector(s);
  const saved = () => {
    const c = ctx.state.library?.[ID];
    if (!c || Array.isArray(c)) return [];
    return Object.entries(c).map(([k, v]) => ({ ...v, key: k })).sort((a, b) => (a.n || 0) - (b.n || 0));
  };
  const audioCtx = () => {
    if (!ac) ac = new (window.AudioContext || window.webkitAudioContext)();
    if (ac.state === 'suspended') ac.resume();
    return ac;
  };

  /* ---------------- Import ---------------- */
  function addFiles(list) {
    const files = [...list].filter((f) => !f.name.startsWith('.') && isAudio(f));
    if (!files.length) return toast('Keine Musikdateien gefunden (MP3 …).', 'bad');
    const have = new Set(queue.map((q) => q.file.name + q.file.size));
    for (const f of files) {
      if (have.has(f.name + f.size)) continue;
      const parts = (f.webkitRelativePath || f._path || '').split('/').filter(Boolean);
      queue.push({ id: Math.random().toString(36).slice(2), file: f, name: guessName(f), folder: parts.slice(-3, -1).join(' / ') });
    }
    queue.sort((a, b) => (a.folder + a.name).localeCompare(b.folder + b.name, 'de', { numeric: true }));
    toast(`${files.length} ${files.length === 1 ? 'Datei' : 'Dateien'} in der Liste.`, 'ok');
    renderQueue();
  }
  $('.rf-ce-files').addEventListener('change', (e) => { addFiles(e.target.files); e.target.value = ''; });
  $('.rf-ce-folder').addEventListener('change', (e) => { addFiles(e.target.files); e.target.value = ''; });

  // Hineinziehen (auch ganze Ordner)
  async function walk(entry, path, out) {
    if (entry.isFile) {
      const f = await new Promise((res, rej) => entry.file(res, rej));
      f._path = `${path}/${f.name}`;
      out.push(f);
    } else if (entry.isDirectory) {
      const r = entry.createReader();
      let batch;
      do {
        batch = await new Promise((res, rej) => r.readEntries(res, rej));
        for (const e of batch) await walk(e, `${path}/${entry.name}`, out);
      } while (batch.length);
    }
  }
  const zone = el.querySelector('.rf-ce');
  zone.addEventListener('dragover', (e) => { e.preventDefault(); zone.classList.add('is-drag'); });
  zone.addEventListener('dragleave', (e) => { if (!zone.contains(e.relatedTarget)) zone.classList.remove('is-drag'); });
  zone.addEventListener('drop', async (e) => {
    e.preventDefault();
    zone.classList.remove('is-drag');
    const entries = [...(e.dataTransfer.items || [])].map((i) => i.webkitGetAsEntry?.()).filter(Boolean);
    if (!entries.length) return addFiles(e.dataTransfer.files);
    const out = [];
    for (const en of entries) await walk(en, '', out);
    addFiles(out);
  });

  function renderQueue() {
    $('.rf-ce-queue').hidden = !queue.length;
    if (!queue.length) return;
    const savedNames = new Set(saved().map((s) => (s.titel || '').toLowerCase()));
    const f = filter.toLowerCase();
    const hits = queue.filter((q) => !f || `${q.name} ${q.folder}`.toLowerCase().includes(f));
    $('.rf-ce-qtitle').textContent = `Ausgewählte Dateien (${queue.length})`;
    $('.rf-ce-filter').hidden = queue.length <= 8;
    patch($('.rf-ce-qlist'), `
        ${hits.slice(0, 60).map((q) => `
          <div class="rf-ce-q">
            <div><b>${esc(q.name)}</b> ${savedNames.has(q.name.toLowerCase()) ? '<span class="h-pill ok">schon gespeichert</span>' : ''}
              <div class="muted small">${esc(q.folder)}</div></div>
            <button class="btn btn-sm" data-open="${q.id}">✂️ Öffnen</button>
            <button class="btn btn-sm btn-dark" data-drop="${q.id}" title="Aus der Liste nehmen">✕</button>
          </div>`).join('')}
        ${hits.length > 60 ? `<p class="muted small">… und ${hits.length - 60} weitere – bitte die Suche nutzen.</p>` : ''}
        ${!hits.length ? '<p class="muted small">Nichts gefunden.</p>' : ''}`);
  }
  $('.rf-ce-filter').addEventListener('input', (e) => { filter = e.target.value; renderQueue(); });

  /* ---------------- Gespeicherte Songs ---------------- */
  function renderSaved() {
    const list = saved();
    patch($('.rf-ce-saved'), `
      <h3 class="rf-ce-h">Gespeicherte Songs (${list.length})</h3>
      ${list.length ? list.map((s, i) => `
        <div class="rf-ce-q ${ed?.key === s.key ? 'is-open' : ''}">
          <div><b>${i + 1}. ${esc(s.titel || '?')}</b> <span class="muted">${esc(s.interpret || '')}</span>
            <div class="muted small">Lücke ${(s.refrain - s.stumm).toFixed(1).replace('.', ',')} s · Ausschnitt ${Math.round(s.dauer || 0)} s</div></div>
          <button class="btn btn-sm" data-edit="${s.key}">✂️ Marken</button>
          <button class="btn btn-sm btn-dark" data-del="${s.key}" title="Löschen">🗑</button>
        </div>`).join('') : '<p class="muted small">Noch keine – im Spiel gelten dann die Testlieder.</p>'}`);
  }

  el.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-open],[data-drop],[data-edit],[data-del],[data-ed]');
    if (!b) return;
    if (b.dataset.drop) { queue = queue.filter((q) => q.id !== b.dataset.drop); renderQueue(); return; }
    if (b.dataset.open) return openNew(queue.find((q) => q.id === b.dataset.open));
    if (b.dataset.edit) return openSaved(b.dataset.edit);
    if (b.dataset.del) {
      const s = saved().find((x) => x.key === b.dataset.del);
      if (!(await confirmDialog('Song löschen?', `„${s?.titel || ''}“ wird mit Marken und Musik gelöscht – für alle Abende.`, 'Löschen', 'btn-red'))) return;
      if (ed?.key === b.dataset.del) closeEditor();
      await ctx.api.update('', { [`${base}/${b.dataset.del}`]: null, [`${mediaBase}/${b.dataset.del}`]: null });
      toast('Gelöscht.', 'ok');
      return;
    }
    if (b.dataset.ed) edAction(b.dataset.ed, b.dataset);
  });

  /* ---------------- Editor ---------------- */
  async function openNew(q) {
    if (!q) return;
    closeEditor();
    const A = audioCtx();
    patch($('.rf-ce-editor'), `<div class="rf-ed panel"><p>⏳ „${esc(q.name)}“ wird geladen …</p></div>`);
    try {
      const bytes = new Uint8Array(await q.file.arrayBuffer());
      const tags = readTags(bytes);
      const buffer = await decode(A, bytes.buffer);
      openEditor({ mode: 'new', q, bytes, buffer, titel: cleanTitle(tags.titel) || q.name,
        // Ordner nur dann als Interpret, wenn er wie „Interpret / Album“ aussieht
        interpret: tags.interpret || (q.folder.includes(' / ') ? q.folder.split(' / ')[0] : ''), stumm: null, refrain: null, lead: 20 });
    } catch (err) {
      console.error(err);
      patch($('.rf-ce-editor'), '');
      toast(`„${q.name}“ lässt sich nicht abspielen.`, 'bad');
    }
  }

  async function openSaved(key) {
    closeEditor();
    const s = saved().find((x) => x.key === key);
    if (!s) return;
    const A = audioCtx();
    patch($('.rf-ce-editor'), `<div class="rf-ed panel"><p>⏳ „${esc(s.titel)}“ wird geladen …</p></div>`);
    try {
      const url = await ctx.api.get(`${mediaBase}/${key}`);
      if (!url) throw new Error('Musik fehlt');
      const buffer = await decode(A, url);
      openEditor({ mode: 'saved', key, buffer, titel: s.titel, interpret: s.interpret || '', stumm: s.stumm, refrain: s.refrain });
    } catch (err) {
      console.error(err);
      patch($('.rf-ce-editor'), '');
      toast(`„${s.titel}“ ließ sich nicht laden: ${err.message}`, 'bad');
    }
  }

  function openEditor(state) {
    ed = { ...state, pos: state.stumm != null ? Math.max(0, state.stumm - 5) : 0, playing: null, center: state.refrain ?? 5 };
    const dur = ed.buffer.duration;
    $('.rf-ce-editor').innerHTML = `
      <div class="rf-ed panel">
        <div class="rf-ed-fields">
          <label>Titel <input class="rf-ed-titel" value="${esc(ed.titel)}" maxlength="120"></label>
          <label>Interpret <input class="rf-ed-interpret" value="${esc(ed.interpret)}" maxlength="120"></label>
        </div>
        <canvas class="rf-ed-wave" width="1800" height="150"></canvas>
        <div class="label muted rf-ed-zl">Lupe (±4 s)</div>
        <canvas class="rf-ed-zoom" width="1800" height="110"></canvas>
        <div class="rf-ed-transport">
          <button class="btn btn-dark btn-sm" data-ed="seek" data-d="-5">⏪ 5 s</button>
          <button class="btn btn-sm rf-ed-play" data-ed="toggle">▶ Abspielen</button>
          <button class="btn btn-dark btn-sm" data-ed="seek" data-d="5">5 s ⏩</button>
          <span class="rf-ed-time"></span>
        </div>
        <div class="rf-ed-marks">
          <div class="rf-ed-mark is-mute">
            <span>🔇 Stumm ab <b class="rf-ed-v-stumm"></b></span>
            <button class="btn btn-sm" data-ed="set" data-m="stumm">⬇ Hier setzen</button>
            <button class="btn btn-sm btn-dark" data-ed="nudge" data-m="stumm" data-d="-0.1">−0,1</button>
            <button class="btn btn-sm btn-dark" data-ed="nudge" data-m="stumm" data-d="0.1">+0,1</button>
            <button class="btn btn-sm btn-dark" data-ed="from" data-m="stumm">▶ kurz davor</button>
          </div>
          <div class="rf-ed-mark is-ref">
            <span>🎶 Refrain ab <b class="rf-ed-v-refrain"></b></span>
            <button class="btn btn-sm" data-ed="set" data-m="refrain">⬇ Hier setzen</button>
            <button class="btn btn-sm btn-dark" data-ed="nudge" data-m="refrain" data-d="-0.05">−0,05</button>
            <button class="btn btn-sm btn-dark" data-ed="nudge" data-m="refrain" data-d="0.05">+0,05</button>
            <button class="btn btn-sm btn-dark" data-ed="from" data-m="refrain">▶ kurz davor</button>
          </div>
          ${ed.mode === 'new' ? `<label class="rf-ed-lead">Anlauf vor dem Stummschalten: <b class="rf-ed-v-lead">${ed.lead} s</b>
            <input type="range" class="rf-ed-leadr" min="8" max="40" step="1" value="${ed.lead}"></label>` : ''}
        </div>
        <p class="small muted rf-ed-info"></p>
        <div class="rf-ed-actions">
          <button class="btn btn-lg" data-ed="probe">🎧 Probehören wie im Spiel</button>
          <button class="btn btn-lg btn-green" data-ed="save">💾 Speichern</button>
          <button class="btn btn-dark" data-ed="close">Abbrechen</button>
        </div>
      </div>`;
    ed.peaks = peaks(ed.buffer, 1800, 0, dur);
    $('.rf-ed-leadr')?.addEventListener('input', (e) => { ed.lead = Number(e.target.value); updateInfo(); });
    for (const cls of ['.rf-ed-wave', '.rf-ed-zoom']) {
      $(cls).addEventListener('pointerdown', (e) => {
        const r = e.target.getBoundingClientRect();
        const k = (e.clientX - r.left) / r.width;
        const t = cls === '.rf-ed-wave' ? k * dur : ed.center - 4 + k * 8;
        if (cls === '.rf-ed-wave') ed.center = t;
        seekTo(t);
      });
    }
    updateInfo();
    renderSaved();
    $('.rf-ed').scrollIntoView({ behavior: 'smooth', block: 'start' });
    loop();
  }

  function closeEditor() {
    stopPlay();
    ed = null;
    $('.rf-ce-editor').innerHTML = '';
    $('.rf-ce-editor')._html = null;
    renderSaved();
  }

  /** Min/Max je Pixel */
  function peaks(buf, w, from, to) {
    const d = buf.getChannelData(0);
    const sr = buf.sampleRate;
    const out = new Float32Array(w * 2);
    const a = Math.floor(from * sr);
    const per = ((to - from) * sr) / w;
    for (let x = 0; x < w; x++) {
      let mn = 0, mx = 0;
      const s0 = a + Math.floor(x * per);
      const s1 = Math.min(d.length, a + Math.floor((x + 1) * per));
      const step = Math.max(1, Math.floor((s1 - s0) / 200));
      for (let i = Math.max(0, s0); i < s1; i += step) { const v = d[i]; if (v < mn) mn = v; if (v > mx) mx = v; }
      out[x * 2] = mn; out[x * 2 + 1] = mx;
    }
    return out;
  }

  function drawWave(canvas, pk, from, to) {
    const c = canvas.getContext('2d');
    const W = canvas.width, H = canvas.height;
    c.clearRect(0, 0, W, H);
    const X = (t) => ((t - from) / (to - from)) * W;
    // Bereich, der gespeichert wird (nur neue Songs)
    if (ed.mode === 'new' && ed.stumm != null) {
      const a = Math.max(0, ed.stumm - ed.lead);
      const b = Math.min(ed.buffer.duration, (ed.refrain ?? ed.stumm + 5) + TAIL);
      c.fillStyle = 'rgba(245,192,66,.12)';
      c.fillRect(X(a), 0, X(b) - X(a), H);
    }
    if (ed.stumm != null && ed.refrain != null) {
      c.fillStyle = 'rgba(0,0,0,.45)';
      c.fillRect(X(ed.stumm), 0, X(ed.refrain) - X(ed.stumm), H);
    }
    c.fillStyle = '#e9c46a';
    for (let x = 0; x < W; x++) {
      const mn = pk[x * 2], mx = pk[x * 2 + 1];
      c.fillRect(x, H / 2 - mx * H / 2, 1, Math.max(1, (mx - mn) * H / 2));
    }
    const line = (t, color, w = 3) => { if (t == null) return; c.fillStyle = color; c.fillRect(X(t) - w / 2, 0, w, H); };
    line(ed.stumm, '#ff5a6a', 4);
    line(ed.refrain, '#3fd98a', 4);
    line(ed.pos, '#ffffff', 2);
  }

  let raf = 0;
  function loop() {
    cancelAnimationFrame(raf);
    const step = () => {
      if (!ed || closed) return;
      if (ed.playing) {
        ed.pos = ed.playing.from + (ac.currentTime - ed.playing.t0);
        if (ed.pos >= ed.buffer.duration) stopPlay();
        if (ed.pos > ed.center + 3.5 || ed.pos < ed.center - 4) ed.center = ed.pos + 3;
      }
      drawWave($('.rf-ed-wave'), ed.peaks, 0, ed.buffer.duration);
      drawWave($('.rf-ed-zoom'), peaks(ed.buffer, 1800, ed.center - 4, ed.center + 4), ed.center - 4, ed.center + 4);
      $('.rf-ed-time').textContent = `${fmt(ed.pos)} / ${fmt(ed.buffer.duration)}`;
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
  }

  /** Abspielen ab `from`; optional stumm zwischen muteA und muteB (Probehören). */
  function startPlay(from, { muteA = null, muteB = null, until = null } = {}) {
    stopPlay();
    const A = audioCtx();
    const src = A.createBufferSource();
    src.buffer = ed.buffer;
    const gain = A.createGain();
    src.connect(gain).connect(A.destination);
    const t0 = A.currentTime + 0.05;
    if (muteA != null && muteA > from) {
      gain.gain.setValueAtTime(1, t0 + (muteA - from) - 0.015);
      gain.gain.linearRampToValueAtTime(0, t0 + (muteA - from));
      gain.gain.setValueAtTime(0, t0 + (muteB - from) - 0.001);
      gain.gain.linearRampToValueAtTime(1, t0 + (muteB - from) + 0.01);
    }
    src.start(t0, Math.max(0, from));
    if (until) src.stop(t0 + (until - from));
    src.onended = () => { if (ed?.playing?.src === src) { ed.playing = null; updatePlayBtn(); } };
    ed.playing = { src, from, t0 };
    updatePlayBtn();
  }
  function stopPlay() {
    if (!ed?.playing) return;
    try { ed.playing.src.stop(); } catch { /* schon aus */ }
    ed.playing = null;
    updatePlayBtn();
  }
  const updatePlayBtn = () => { const b = $('.rf-ed-play'); if (b) b.textContent = ed?.playing ? '⏸ Pause' : '▶ Abspielen'; };
  function seekTo(t) {
    ed.pos = Math.max(0, Math.min(ed.buffer.duration - 0.05, t));
    if (ed.playing) startPlay(ed.pos);
  }

  function updateInfo() {
    if (!ed) return;
    $('.rf-ed-v-stumm').textContent = fmt(ed.stumm);
    $('.rf-ed-v-refrain').textContent = fmt(ed.refrain);
    const lv = $('.rf-ed-v-lead');
    if (lv) lv.textContent = `${ed.lead} s`;
    let info = '';
    if (ed.stumm != null && ed.refrain != null) {
      const gap = ed.refrain - ed.stumm;
      info = gap <= 0.5 ? '⚠️ Der Refrain muss nach dem Stummschalten kommen.'
        : `Lücke: ${gap.toFixed(2).replace('.', ',')} s${gap > 12 ? ' – ziemlich lang, eher 3–8 s.' : ''}`;
      if (ed.mode === 'new') {
        const len = Math.min(ed.buffer.duration, ed.refrain + TAIL) - Math.max(0, ed.stumm - ed.lead);
        info += ` · Ausschnitt ca. ${Math.round(len)} s`;
      }
    } else info = 'Song anhören und beide Marken setzen. Klick in die Wellenform springt an die Stelle.';
    $('.rf-ed-info').textContent = info;
  }

  async function edAction(act, d) {
    if (!ed) return;
    const dur = ed.buffer.duration;
    if (act === 'toggle') return ed.playing ? (ed.pos = ed.playing.from + (ac.currentTime - ed.playing.t0), stopPlay()) : startPlay(ed.pos);
    if (act === 'seek') return seekTo(ed.pos + Number(d.d));
    if (act === 'set') {
      const t = ed.playing ? ed.playing.from + (ac.currentTime - ed.playing.t0) : ed.pos;
      ed[d.m] = Math.round(t * 100) / 100;
      ed.center = ed[d.m];
      return updateInfo();
    }
    if (act === 'nudge') {
      if (ed[d.m] == null) return toast('Erst die Marke setzen.', 'bad');
      ed[d.m] = Math.round(Math.max(0, Math.min(dur, ed[d.m] + Number(d.d))) * 100) / 100;
      ed.center = ed[d.m];
      return updateInfo();
    }
    if (act === 'from') {
      if (ed[d.m] == null) return toast('Erst die Marke setzen.', 'bad');
      ed.center = ed[d.m];
      return startPlay(Math.max(0, ed[d.m] - 3));
    }
    if (act === 'probe') {
      if (ed.stumm == null || ed.refrain == null || ed.refrain <= ed.stumm) return toast('Erst beide Marken setzen.', 'bad');
      ed.center = ed.refrain;
      return startPlay(Math.max(0, ed.stumm - 6), { muteA: ed.stumm, muteB: ed.refrain, until: Math.min(dur, ed.refrain + 6) });
    }
    if (act === 'close') return closeEditor();
    if (act === 'save') return save();
  }

  async function save() {
    const titel = $('.rf-ed-titel').value.trim();
    const interpret = $('.rf-ed-interpret').value.trim();
    if (!titel) return toast('Bitte einen Titel eintragen.', 'bad');
    if (ed.stumm == null || ed.refrain == null) return toast('Bitte beide Marken setzen.', 'bad');
    if (ed.refrain - ed.stumm < 0.5) return toast('Der Refrain muss mindestens 0,5 s nach dem Stummschalten kommen.', 'bad');
    const btn = el.querySelector('[data-ed="save"]');
    btn.disabled = true;
    btn.textContent = '⏳ Speichere …';
    stopPlay();
    try {
      if (ed.mode === 'saved') {
        await ctx.api.update(`${base}/${ed.key}`, { titel, interpret, stumm: ed.stumm, refrain: ed.refrain });
        toast(`„${titel}“ gespeichert.`, 'ok');
        return closeEditor();
      }
      const from = Math.max(0, ed.stumm - ed.lead);
      const to = Math.min(ed.buffer.duration, ed.refrain + TAIL);
      let bytes, type, start;
      const frames = mp3Frames(ed.bytes);
      if (frames.length) {
        const sl = mp3Slice(ed.bytes, frames, from, to);
        const clip = await decode(audioCtx(), sl.bytes.buffer);
        start = alignOffset(ed.buffer, clip, sl.start);     // exakter Versatz im Original
        bytes = sl.bytes;
        type = 'audio/mpeg';
      } else {
        bytes = await wavClip(ed.buffer, from, to);
        start = from;
        type = 'audio/wav';
      }
      const url = await toDataUrl(bytes, type);
      if (url.length > MAX_URL) throw new Error('Der Ausschnitt ist zu groß – bitte den Anlauf kürzer stellen.');
      const clip = await decode(audioCtx(), url);
      const r2 = (x) => Math.round(x * 1000) / 1000;
      const key = ctx.api.newKey(base);
      const n = Math.max(0, ...saved().map((s) => Number(s.n) || 0)) + 1;
      await ctx.api.set(`${mediaBase}/${key}`, url);
      await ctx.api.set(`${base}/${key}`, {
        titel, interpret, n,
        stumm: r2(ed.stumm - start), refrain: r2(ed.refrain - start), dauer: r2(clip.duration),
      });
      queue = queue.filter((q) => q !== ed.q);
      toast(`„${titel}“ gespeichert (${(url.length / 1.37 / 1e6).toFixed(1).replace('.', ',')} MB).`, 'ok');
      closeEditor();
      renderQueue();
    } catch (err) {
      console.error(err);
      toast(err.message || 'Speichern ging nicht.', 'bad');
      btn.disabled = false;
      btn.textContent = '💾 Speichern';
    }
  }

  const unsub = ctx.subscribe(() => { renderSaved(); });
  renderQueue();

  return () => {
    closed = true;
    unsub();
    stopPlay();
    cancelAnimationFrame(raf);
    ac?.close();
  };
}

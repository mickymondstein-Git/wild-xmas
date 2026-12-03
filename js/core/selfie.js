/* =====================================================================
   Wild Xmas – Selfie/Foto → Avatar (läuft komplett im Handy)
   ---------------------------------------------------------------------
   openSelfieEditor(file) öffnet einen Dialog:
     • Bild verschieben (ziehen) und zoomen (Regler)
   Ergebnis: das Foto als kleines quadratisches JPEG (240 px, meist
   20–35 KB) als Data-URL – ohne Filter, ohne Deko. Kein Fremddienst,
   gespeichert im Raum, löschbar.
   ===================================================================== */

const WORK = 480;          // Vorschau/Arbeitsauflösung
const OUT = 240;           // Größe des gespeicherten Avatars
const MAX_LEN = 55000;     // Datenbank erlaubt < 60 000 Zeichen

/** Bilddatei laden und auf max. 1024 px verkleinern (spart Speicher). */
async function loadImage(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = () => rej(new Error('Bild konnte nicht gelesen werden.'));
      i.src = url;
    });
    const scale = Math.min(1, 1024 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * scale);
    c.height = Math.round(img.naturalHeight * scale);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return c;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Quadrat als JPEG; Qualität sinkt notfalls, bis es in die Datenbank passt. */
function toJpeg(canvas) {
  let url = '';
  for (const q of [0.85, 0.78, 0.7, 0.6, 0.5]) {
    url = canvas.toDataURL('image/jpeg', q);
    if (url.length < MAX_LEN) break;
  }
  return url;
}

/* ---------------------------------------------------------------------
   Editor-Dialog
   --------------------------------------------------------------------- */
export async function openSelfieEditor(file) {
  const src = await loadImage(file);
  const W = src.width, H = src.height;

  let zoom = 1;
  let cx = W / 2, cy = H / 2;           // Mittelpunkt des Ausschnitts

  const bd = document.createElement('div');
  bd.className = 'modal-backdrop';
  bd.innerHTML = `
    <div class="modal panel selfie">
      <div class="script gold-text selfie-title">Dein Foto</div>
      <p class="selfie-help">Zieh dein Gesicht in die Mitte und zoome mit dem Regler.</p>
      <div class="selfie-stage">
        <canvas class="selfie-canvas" width="${WORK}" height="${WORK}"></canvas>
        <div class="selfie-guide" aria-hidden="true"></div>
      </div>
      <label class="selfie-slider"><span>🔍 Zoom</span>
        <input class="selfie-zoom" type="range" min="1" max="3" step="0.01" value="1"></label>
      <div class="modal-actions">
        <button type="button" class="btn btn-dark" data-res="cancel">Abbrechen</button>
        <button type="button" class="btn btn-green" data-res="ok">✓ Fertig</button>
      </div>
    </div>`;
  document.body.append(bd);

  const view = bd.querySelector('.selfie-canvas');
  const vctx = view.getContext('2d');
  vctx.imageSmoothingQuality = 'high';
  const zoomEl = bd.querySelector('.selfie-zoom');

  const cropSize = () => Math.min(W, H) / zoom;
  const clamp = () => {
    const s = cropSize() / 2;
    cx = Math.min(W - s, Math.max(s, cx));
    cy = Math.min(H - s, Math.max(s, cy));
  };

  /** Ausschnitt in ein Quadrat der Größe n zeichnen. */
  function draw(ctx, n) {
    clamp();
    const s = cropSize();
    ctx.drawImage(src, cx - s / 2, cy - s / 2, s, s, 0, 0, n, n);
  }
  const render = () => draw(vctx, WORK);
  render();

  // Verschieben per Ziehen
  let drag = null;
  view.addEventListener('pointerdown', (e) => {
    drag = { x: e.clientX, y: e.clientY, cx, cy };
    view.setPointerCapture(e.pointerId);
  });
  view.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const k = cropSize() / view.clientWidth;
    cx = drag.cx - (e.clientX - drag.x) * k;
    cy = drag.cy - (e.clientY - drag.y) * k;
    render();
  });
  const end = () => { drag = null; };
  view.addEventListener('pointerup', end);
  view.addEventListener('pointercancel', end);

  zoomEl.addEventListener('input', () => { zoom = +zoomEl.value; render(); });

  return new Promise((resolve) => {
    bd.addEventListener('click', (e) => {
      const b = e.target.closest('[data-res]');
      if (!b) return;
      let result = null;
      if (b.dataset.res === 'ok') {
        const out = document.createElement('canvas');
        out.width = out.height = OUT;
        const octx = out.getContext('2d');
        octx.imageSmoothingQuality = 'high';
        draw(octx, OUT);
        result = toJpeg(out);
      }
      bd.remove();
      resolve(result);
    });
  });
}

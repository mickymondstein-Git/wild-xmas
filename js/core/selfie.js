/* =====================================================================
   Wild Xmas – Selfie → Comic-Avatar (läuft komplett im Handy)
   ---------------------------------------------------------------------
   openSelfieEditor(file) öffnet einen Dialog:
     • Bild verschieben (ziehen) und zoomen (Regler)
     • sanfter Comic-Filter (40 %): weichzeichnen → Farben in Stufen
       → feine Konturen → warmer Farbton, gemischt mit dem Original
   Ergebnis: kleines quadratisches JPEG (192 px, ca. 10–15 KB) als
   Data-URL. Kein Fremddienst, das Foto verlässt das Handy nur als
   dieses kleine Comic-Bild (gespeichert im Raum, löschbar).
   ===================================================================== */

const WORK = 256;      // Arbeitsauflösung des Filters
const OUT = 192;       // Größe des gespeicherten Avatars
const STRENGTH = 0.4;  // Comic-Stärke: 0 = Foto, 1 = kräftiger Comic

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

/* ---------------------------------------------------------------------
   Comic-Filter
   --------------------------------------------------------------------- */
function boxBlur(src, w, h, r) {
  // separierbarer Weichzeichner auf RGB (Kanalweise), 2 Durchgänge
  const tmp = new Float32Array(w * h * 3);
  const out = new Float32Array(w * h * 3);
  const win = 2 * r + 1;
  for (let y = 0; y < h; y++) {
    for (let ch = 0; ch < 3; ch++) {
      let acc = 0;
      for (let x = -r; x <= r; x++) acc += src[(y * w + Math.min(w - 1, Math.max(0, x))) * 4 + ch];
      for (let x = 0; x < w; x++) {
        tmp[(y * w + x) * 3 + ch] = acc / win;
        const xa = Math.min(w - 1, x + r + 1), xr = Math.max(0, x - r);
        acc += src[(y * w + xa) * 4 + ch] - src[(y * w + xr) * 4 + ch];
      }
    }
  }
  for (let x = 0; x < w; x++) {
    for (let ch = 0; ch < 3; ch++) {
      let acc = 0;
      for (let y = -r; y <= r; y++) acc += tmp[(Math.min(h - 1, Math.max(0, y)) * w + x) * 3 + ch];
      for (let y = 0; y < h; y++) {
        out[(y * w + x) * 3 + ch] = acc / win;
        const ya = Math.min(h - 1, y + r + 1), yr = Math.max(0, y - r);
        acc += tmp[(ya * w + x) * 3 + ch] - tmp[(yr * w + x) * 3 + ch];
      }
    }
  }
  return out;
}

/**
 * strength 0…1: 0 = Originalfoto, 0.4 = sanfter Comic-Look (Standard),
 * 1 = kräftiger Comic. Das Ergebnis wird mit dem Original gemischt, damit
 * Gesichter natürlich bleiben und nicht fleckig/verzerrt wirken.
 */
function comicify(ctx, n, strength = 0.4) {
  if (strength <= 0) return;
  const img = ctx.getImageData(0, 0, n, n);
  const d = img.data;
  const orig = new Uint8ClampedArray(d);
  const soft = boxBlur(d, n, n, strength > 0.6 ? 2 : 1);

  // Graustufen des weichgezeichneten Bildes für die Kanten
  const gray = new Float32Array(n * n);
  for (let i = 0; i < n * n; i++) gray[i] = 0.299 * soft[i * 3] + 0.587 * soft[i * 3 + 1] + 0.114 * soft[i * 3 + 2];

  const LEVELS = strength > 0.6 ? 5 : 7;
  const sat = 1 + 0.3 * strength;      // Farbverstärkung
  const post = 0.35 + 0.4 * strength;  // Anteil der Helligkeitsstufen
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const i = y * n + x;
      let r = soft[i * 3], g = soft[i * 3 + 1], b = soft[i * 3 + 2];
      const L = gray[i];

      // Kräftigere Farben
      r = L + (r - L) * sat;
      g = L + (g - L) * sat;
      b = L + (b - L) * sat;

      // Helligkeit in Stufen (Cel-Shading), abgemildert
      let Lq = Math.round((L / 255) * (LEVELS - 1)) / (LEVELS - 1) * 255;
      Lq = post * Lq + (1 - post) * L;
      const f = Lq / Math.max(8, L);
      r *= f; g *= f; b *= f;

      // warmer „Bühnenlicht“-Ton
      r = r * 1.03 + 3;
      b = b * 0.96;

      // Kanten (Sobel)
      if (x > 0 && y > 0 && x < n - 1 && y < n - 1) {
        const p = (dx, dy) => gray[(y + dy) * n + (x + dx)];
        const gx = -p(-1, -1) - 2 * p(-1, 0) - p(-1, 1) + p(1, -1) + 2 * p(1, 0) + p(1, 1);
        const gy = -p(-1, -1) - 2 * p(0, -1) - p(1, -1) + p(-1, 1) + 2 * p(0, 1) + p(1, 1);
        const mag = Math.hypot(gx, gy);
        // nur deutliche Konturen nachziehen, feine Hautstrukturen ignorieren
        const thr = 120 - 55 * strength;
        const a = Math.min(1, Math.max(0, (mag - thr) / 80)) * (0.35 + 0.5 * strength);
        if (a > 0) {
          r = r * (1 - a) + 30 * a;
          g = g * (1 - a) + 8 * a;
          b = b * (1 - a) + 12 * a;
        }
      }
      // mit dem Original mischen (Stärke)
      const k = 0.25 + 0.75 * strength;
      const o = i * 4;
      d[o] = orig[o] + (r - orig[o]) * k;
      d[o + 1] = orig[o + 1] + (g - orig[o + 1]) * k;
      d[o + 2] = orig[o + 2] + (b - orig[o + 2]) * k;
      d[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
}

/* ---------------------------------------------------------------------
   Editor-Dialog
   --------------------------------------------------------------------- */
export async function openSelfieEditor(file) {
  const src = await loadImage(file);
  const W = src.width, H = src.height;

  const work = document.createElement('canvas');
  work.width = work.height = WORK;
  const wctx = work.getContext('2d', { willReadFrequently: true });

  let zoom = 1;
  let cx = W / 2, cy = H / 2;           // Mittelpunkt des Ausschnitts

  const bd = document.createElement('div');
  bd.className = 'modal-backdrop';
  bd.innerHTML = `
    <div class="modal panel selfie">
      <div class="script gold-text selfie-title">Dein Comic-Ich</div>
      <p class="selfie-help">Zieh dein Gesicht ins Oval und zoome mit dem Regler.</p>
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
  const zoomEl = bd.querySelector('.selfie-zoom');

  const cropSize = () => Math.min(W, H) / zoom;
  const clamp = () => {
    const s = cropSize() / 2;
    cx = Math.min(W - s, Math.max(s, cx));
    cy = Math.min(H - s, Math.max(s, cy));
  };

  /** Ausschnitt zeichnen; comic=true wendet den Filter an. */
  function render(comic) {
    clamp();
    const s = cropSize();
    wctx.drawImage(src, cx - s / 2, cy - s / 2, s, s, 0, 0, WORK, WORK);
    if (comic) comicify(wctx, WORK, STRENGTH);
    vctx.drawImage(work, 0, 0);
  }

  let timer = 0;
  const renderSoon = () => {
    render(false);
    clearTimeout(timer);
    timer = setTimeout(() => render(true), 160);
  };
  render(true);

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
    renderSoon();
  });
  const end = () => { if (drag) { drag = null; render(true); } };
  view.addEventListener('pointerup', end);
  view.addEventListener('pointercancel', end);

  zoomEl.addEventListener('input', () => { zoom = +zoomEl.value; renderSoon(); });

  return new Promise((resolve) => {
    bd.addEventListener('click', (e) => {
      const b = e.target.closest('[data-res]');
      if (!b) return;
      let result = null;
      if (b.dataset.res === 'ok') {
        render(true);
        const out = document.createElement('canvas');
        out.width = out.height = OUT;
        const octx = out.getContext('2d');
        octx.imageSmoothingQuality = 'high';
        octx.drawImage(work, 0, 0, OUT, OUT);
        result = out.toDataURL('image/jpeg', 0.82);
      }
      bd.remove();
      resolve(result);
    });
  });
}

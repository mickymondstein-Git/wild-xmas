/* =====================================================================
   Wild Xmas – Bilder für die Datenbank vorbereiten
   ---------------------------------------------------------------------
   Fotos vom Handy/Tablet sind oft 5–15 MB groß. Für die Datenbank
   werden sie im Browser verkleinert und als JPEG-Data-URL gespeichert
   (typisch 150–350 KB bei 1600 px).
   ===================================================================== */

/** Bilddatei → verkleinerte JPEG-Data-URL. */
export async function fileToJpeg(file, { max = 1600, quality = 0.82 } = {}) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = () => rej(new Error(`„${file.name}“ ist kein lesbares Bild.`));
      i.src = url;
    });
    const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * k);
    c.height = Math.round(img.naturalHeight * k);
    const g = c.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', quality);
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Kleine Vorschau (für Listen in der Moderation). */
export function thumbOf(src, size = 160) {
  return new Promise((res) => {
    const i = new Image();
    i.onload = () => {
      const k = size / Math.max(i.naturalWidth, i.naturalHeight);
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(i.naturalWidth * k));
      c.height = Math.max(1, Math.round(i.naturalHeight * k));
      c.getContext('2d').drawImage(i, 0, 0, c.width, c.height);
      res(c.toDataURL('image/jpeg', 0.7));
    };
    i.onerror = () => res(null);
    i.src = src;
  });
}

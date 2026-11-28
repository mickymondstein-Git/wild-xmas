/* =====================================================================
   Wild Xmas – QR-Codes (nur für TV- und Moderations-Link!)
   ---------------------------------------------------------------------
   Der Spieler-QR-Code steckt fest im Startbild – die App erzeugt ihn
   bewusst NICHT. Hier entstehen nur QR-Codes, mit denen du den TV-Link
   bzw. den Moderations-Link schnell auf einem anderen Gerät öffnest.
   Bibliothek: qrcode-generator (MIT), per CDN geladen.
   ===================================================================== */

let loader = null;

function loadLib() {
  if (window.qrcode) return Promise.resolve(window.qrcode);
  if (!loader) {
    loader = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = 'https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js';
      s.onload = () => resolve(window.qrcode);
      s.onerror = () => { loader = null; reject(new Error('QR-Bibliothek nicht ladbar')); };
      document.head.append(s);
    });
  }
  return loader;
}

/** Liefert einen SVG-String für den Text. */
export async function qrSvg(text) {
  const qrcode = await loadLib();
  const q = qrcode(0, 'M');
  q.addData(text);
  q.make();
  return q.createSvgTag({ cellSize: 6, margin: 2, scalable: true });
}

/* =====================================================================
   Wild Xmas – Glühbirnen-Rahmen
   ---------------------------------------------------------------------
   addBulbs(element) setzt kleine Glühbirnen gleichmäßig entlang eines
   abgerundeten Rahmens (Klasse .marquee). Das Lauflicht selbst ist
   reines CSS (theme.css → .bulb). Ändert sich die Größe des Elements,
   werden die Birnen automatisch neu verteilt.
   ===================================================================== */

export function addBulbs(el, { spacing = 30, size = null } = {}) {
  if (!el) return;
  let ring = el.querySelector(':scope > .bulb-ring');
  if (!ring) {
    ring = document.createElement('div');
    ring.className = 'bulb-ring';
    ring.setAttribute('aria-hidden', 'true');
    el.prepend(ring);
  }
  if (size) ring.style.setProperty('--bulb-size', size + 'px');

  const draw = () => {
    // Koordinaten relativ zur Innenkante des Rahmens (padding box)
    const w = el.clientWidth;
    const h = el.clientHeight;
    if (!w || !h) return;
    const cs = getComputedStyle(el);
    const pad = parseFloat(cs.paddingTop) || 20;
    const border = parseFloat(cs.borderTopWidth) || 0;
    const outerR = parseFloat(cs.borderTopLeftRadius) || 0;
    const ins = pad / 2;                                   // Mitte der Birnenleiste
    const W = w - 2 * ins;
    const H = h - 2 * ins;
    const r = Math.max(0, Math.min(outerR - border - ins, W / 2, H / 2));

    const x0 = ins, y0 = ins, x1 = ins + W, y1 = ins + H;
    const q = Math.PI * r / 2;                             // Länge eines Viertelkreises
    const segs = [
      { len: W - 2 * r, at: (t) => [x0 + r + t, y0] },
      { len: q, at: (t) => arc(x1 - r, y0 + r, -90 + 90 * t / (q || 1)) },
      { len: H - 2 * r, at: (t) => [x1, y0 + r + t] },
      { len: q, at: (t) => arc(x1 - r, y1 - r, 0 + 90 * t / (q || 1)) },
      { len: W - 2 * r, at: (t) => [x1 - r - t, y1] },
      { len: q, at: (t) => arc(x0 + r, y1 - r, 90 + 90 * t / (q || 1)) },
      { len: H - 2 * r, at: (t) => [x0, y1 - r - t] },
      { len: q, at: (t) => arc(x0 + r, y0 + r, 180 + 90 * t / (q || 1)) },
    ];
    function arc(cx, cy, deg) {
      const a = deg * Math.PI / 180;
      return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
    }
    const L = segs.reduce((s, g) => s + g.len, 0);
    const n = Math.max(8, Math.round(L / spacing));
    // Anzahl durch 3 teilbar → das Lauflicht läuft nahtlos um
    const count = n - (n % 3);

    if (ring.childElementCount !== count) {
      ring.innerHTML = '<i class="bulb"></i>'.repeat(count);
    }
    const bulbs = ring.children;
    for (let i = 0; i < count; i++) {
      let s = (i * L) / count;
      let k = 0;
      while (k < segs.length - 1 && s > segs[k].len) { s -= segs[k].len; k++; }
      const [x, y] = segs[k].at(s);
      bulbs[i].style.left = x.toFixed(1) + 'px';
      bulbs[i].style.top = y.toFixed(1) + 'px';
    }
  };

  draw();
  if ('ResizeObserver' in window) {
    const ro = new ResizeObserver(() => draw());
    ro.observe(el);
  }
}

/** Alle .marquee-Elemente innerhalb von root mit Birnen versehen. */
export function bulbifyAll(root = document, opts) {
  root.querySelectorAll('.marquee').forEach((el) => {
    if (!el._bulbs) { el._bulbs = true; addBulbs(el, opts); }
  });
}

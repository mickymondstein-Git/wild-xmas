/* =====================================================================
   Bild-Häppchen – gemeinsame Rechenlogik (TV, Moderation)
   ---------------------------------------------------------------------
   Wie viele Häppchen sind gerade offen? Das rechnet jedes Gerät selbst
   aus der Serverzeit aus – so laufen TV und Tablet synchron, ohne dass
   alle 4 Sekunden etwas in die Datenbank geschrieben werden muss.

     base          Häppchen, die beim letzten Start/Weiterlaufen offen waren
     runningSince  Serverzeit seit dem Weiterlaufen (null = Pause)
     interval      ms pro Häppchen
     buzz.at       Zeitpunkt des Buzzers → die Uhr steht ab da still
   ===================================================================== */

export const GRID = { cols: 3, rows: 3 };   // 9 Schnipsel
export const INTERVAL = 4000;               // alle 4 Sekunden eins

export const total = (g) => (g.cols || GRID.cols) * (g.rows || GRID.rows);

/** Anzahl offener Häppchen zum Zeitpunkt now (Serverzeit). */
export function revealedCount(g, now) {
  const n = total(g);
  if (!g || g.step === 'idle' || g.imgIndex == null || g.imgIndex < 0) return 0;
  if (g.step === 'correct' || g.step === 'revealed') return n;
  const base = Number(g.base) || 0;
  const since = Number(g.runningSince);
  if (!since) return Math.min(n, base);                     // Pause
  const until = g.buzz ? Math.min(now, Number(g.buzz.at) || now) : now;
  const steps = Math.max(0, Math.floor((until - since) / (g.interval || INTERVAL)));
  return Math.min(n, base + steps);
}

/** Millisekunden bis zum nächsten Häppchen (für einen kleinen Countdown). */
export function msToNext(g, now) {
  const since = Number(g.runningSince);
  if (!since || g.buzz || g.step !== 'running') return null;
  const iv = g.interval || INTERVAL;
  return iv - ((now - since) % iv);
}

/* ---------------------------------------------------------------------
   Schnipsel: unregelmäßige Vielecke (Voronoi-Zerlegung). Aus einem
   Zufalls-Startwert (seed) berechnet jedes Gerät dieselben Formen.
   Koordinaten in Prozent (0–100) der Bildfläche.
   --------------------------------------------------------------------- */

/** Kleiner, deterministischer Zufallsgenerator. */
export function rng(seed) {
  let a = (Number(seed) >>> 0) || 1;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const newSeed = () => Math.floor(Math.random() * 2 ** 31) + 1;

// Vieleck an der Geraden zwischen zwei Startpunkten abschneiden (Sutherland-Hodgman)
function clip(poly, si, sj) {
  const nx = sj[0] - si[0], ny = sj[1] - si[1];
  const mx = (si[0] + sj[0]) / 2, my = (si[1] + sj[1]) / 2;
  const side = (p) => (p[0] - mx) * nx + (p[1] - my) * ny;   // ≤ 0: Seite von si
  const out = [];
  for (let k = 0; k < poly.length; k++) {
    const a = poly[k], b = poly[(k + 1) % poly.length];
    const da = side(a), db = side(b);
    if (da <= 0) out.push(a);
    if ((da < 0 && db > 0) || (da > 0 && db < 0)) {
      const t = da / (da - db);
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
  }
  return out;
}

/** Schnipsel für ein Bild: [{ pts:[[x,y]…], cx, cy, box:{x,y,w,h} }] in Prozent. */
export function pieces(g) {
  const cols = g.cols || GRID.cols, rows = g.rows || GRID.rows;
  const rand = rng(g.seed || (Number(g.imgIndex) + 1) * 7919);
  const W = 4 / 3, H = 1;                      // rechnen im 4:3-Format, dann auf % strecken
  const cw = W / cols, ch = H / rows;
  const seeds = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      // kräftig verwackelt → schiefe, ungleiche Schnipsel
      seeds.push([(c + 0.5 + (rand() - 0.5) * 0.9) * cw, (r + 0.5 + (rand() - 0.5) * 0.9) * ch]);
    }
  }
  return seeds.map((si, i) => {
    let poly = [[0, 0], [W, 0], [W, H], [0, H]];
    seeds.forEach((sj, j) => { if (j !== i && poly.length) poly = clip(poly, si, sj); });
    const pts = poly.map(([x, y]) => [(x / W) * 100, (y / H) * 100]);
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    const x0 = Math.min(...xs), y0 = Math.min(...ys);
    const box = { x: x0, y: y0, w: Math.max(...xs) - x0, h: Math.max(...ys) - y0 };
    const cx = xs.reduce((a, b) => a + b, 0) / xs.length;
    const cy = ys.reduce((a, b) => a + b, 0) / ys.length;
    return { pts, cx, cy, box };
  });
}

/** CSS clip-path eines Schnipsels relativ zu seinem eigenen Rahmen (leicht vergrößert gegen Haarrisse). */
export function clipPath(pc, grow = 0.6) {
  const { x, y, w, h } = pc.box;
  return `polygon(${pc.pts.map(([px, py]) => {
    const dx = px - pc.cx, dy = py - pc.cy, d = Math.hypot(dx, dy) || 1;
    const gx = px + (dx / d) * grow, gy = py + (dy / d) * grow;
    return `${(((gx - x) / w) * 100).toFixed(2)}% ${(((gy - y) / h) * 100).toFixed(2)}%`;
  }).join(', ')})`;
}

/**
 * Aufdeck-Reihenfolge: zufällig, aber möglichst weit weg von den
 * zuletzt geöffneten Schnipseln – so gehen nie zwei Nachbarn direkt
 * nacheinander auf, und das Bild öffnet sich verstreut.
 */
export function spreadOrder(ps) {
  const left = ps.map((_, i) => i);
  const order = [left.splice(Math.floor(Math.random() * left.length), 1)[0]];
  while (left.length) {
    const recent = order.slice(-3).map((i) => ps[i]);
    const scored = left.map((i) => ({
      i,
      d: Math.min(...recent.map((r, k) => Math.hypot(ps[i].cx - r.cx, (ps[i].cy - r.cy) * 0.75) * (k === recent.length - 1 ? 1 : 1.6))),
    })).sort((a, b) => b.d - a.d);
    const pick = scored[Math.floor(Math.random() * Math.min(2, scored.length))].i;
    order.push(pick);
    left.splice(left.indexOf(pick), 1);
  }
  return order;
}

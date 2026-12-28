/* =====================================================================
   Wild Xmas – Goldfunken & Raketen (Silvester, Canvas)
   Funken schweben langsam herunter und glitzern, wie von einer
   Wunderkerze. Raketen steigen nur auf, solange rockets() true liefert
   (Startbild, Hauptseite) – nie während eines Spiels.
   finale(ms) lässt es um Mitternacht richtig krachen.
   Pausiert automatisch, wenn der Tab nicht sichtbar ist.
   ===================================================================== */

const COLORS = ['255,214,110', '255,240,200', '255,170,70', '255,110,90', '255,255,255'];
const MAX_BITS = 1400;

export function startSparks(canvas, { count = 60, rockets = () => false } = {}) {
  const off = { finale() {} };
  if (!canvas || matchMedia('(prefers-reduced-motion: reduce)').matches) return off;
  const ctx = canvas.getContext('2d');
  let w = 0, h = 0;
  const resize = () => {
    const dpr = Math.min(1.5, devicePixelRatio || 1);
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  resize();
  addEventListener('resize', resize);

  const rnd = (a, b) => a + Math.random() * (b - a);
  const sparks = Array.from({ length: count }, () => ({
    x: Math.random() * w, y: Math.random() * h, r: rnd(0.8, 2.4), v: rnd(0.2, 0.75),
    drift: rnd(0, 6.28), tw: rnd(0, 6.28), tv: rnd(0.04, 0.12), c: COLORS[Math.random() < 0.7 ? 0 : 1],
  }));
  const shells = [];           // aufsteigende Raketen
  const bits = [];             // Funken der Explosionen
  let nextAt = performance.now() + 2500;
  let finaleUntil = 0;

  function launch() {
    const y = rnd(h * 0.1, h * 0.42);
    shells.push({ x: rnd(w * 0.08, w * 0.92), y: h + 5, ty: y, vx: rnd(-0.6, 0.6), v: rnd(9, 12) * (h / 900), c: COLORS[Math.floor(Math.random() * COLORS.length)] });
  }
  function burst(s) {
    const n = Math.min(MAX_BITS - bits.length, Math.round(rnd(55, 85)));
    const speed = rnd(2.6, 4.4) * (h / 900);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.283 + rnd(-0.05, 0.05);
      const v = speed * rnd(0.35, 1);
      bits.push({ x: s.x, y: s.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1, fade: rnd(0.009, 0.018), c: s.c });
    }
  }

  let last = performance.now();
  const frame = (now) => {
    const dt = Math.min(50, now - last) / 16.7;
    last = now;
    ctx.clearRect(0, 0, w, h);

    for (const f of sparks) {
      f.drift += 0.01 * dt;
      f.tw += f.tv * dt;
      f.y += f.v * dt;
      f.x += Math.sin(f.drift) * 0.4 * dt;
      if (f.y > h + 5) { f.y = -5; f.x = Math.random() * w; }
      const a = 0.25 + 0.6 * Math.abs(Math.sin(f.tw));
      ctx.fillStyle = `rgba(${f.c},${(a * 0.25).toFixed(3)})`;
      ctx.beginPath(); ctx.arc(f.x, f.y, f.r * 3, 0, 6.283); ctx.fill();
      ctx.fillStyle = `rgba(${f.c},${a.toFixed(3)})`;
      ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, 6.283); ctx.fill();
    }

    const finale = now < finaleUntil;
    if (now >= nextAt) {
      if (finale) { launch(); if (Math.random() < 0.6) launch(); nextAt = now + rnd(180, 480); }
      else { if (rockets()) { launch(); if (Math.random() < 0.35) launch(); } nextAt = now + rnd(5000, 11000); }
    }
    for (let i = shells.length - 1; i >= 0; i--) {
      const s = shells[i];
      s.y -= s.v * dt;
      s.x += s.vx * dt;
      const g = ctx.createLinearGradient(s.x, s.y, s.x, s.y + 46);
      g.addColorStop(0, `rgba(${s.c},.9)`);
      g.addColorStop(1, `rgba(${s.c},0)`);
      ctx.fillStyle = g;
      ctx.fillRect(s.x - 1.2, s.y, 2.4, 46);
      if (s.y <= s.ty) { shells.splice(i, 1); burst(s); }
    }
    ctx.lineWidth = 2;
    for (let i = bits.length - 1; i >= 0; i--) {
      const b = bits[i];
      b.vx *= 0.985 ** dt;
      b.vy = b.vy * 0.985 ** dt + 0.035 * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= b.fade * dt;
      if (b.life <= 0) { bits.splice(i, 1); continue; }
      ctx.strokeStyle = `rgba(${b.c},${b.life.toFixed(3)})`;
      ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(b.x - b.vx * 3, b.y - b.vy * 3); ctx.stroke();
    }
    if (!document.hidden) requestAnimationFrame(frame);
  };
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) { last = performance.now(); requestAnimationFrame(frame); }
  });
  requestAnimationFrame(frame);

  return { finale(ms) { finaleUntil = performance.now() + ms; nextAt = 0; } };
}

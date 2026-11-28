/* =====================================================================
   Wild Xmas – dezenter Schneefall (Canvas, sehr sparsam)
   Pausiert automatisch, wenn der Tab nicht sichtbar ist.
   ===================================================================== */

export function startSnow(canvas, { count = 70 } = {}) {
  if (!canvas || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const ctx = canvas.getContext('2d');
  let w = 0, h = 0, dpr = 1;
  const flakes = [];

  const resize = () => {
    dpr = Math.min(2, devicePixelRatio || 1);
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  resize();
  addEventListener('resize', resize);

  for (let i = 0; i < count; i++) {
    flakes.push({
      x: Math.random() * w,
      y: Math.random() * h,
      r: 0.8 + Math.random() * 2.6,
      v: 0.25 + Math.random() * 0.7,
      drift: Math.random() * Math.PI * 2,
      a: 0.35 + Math.random() * 0.5,
    });
  }

  let last = performance.now();
  const frame = (now) => {
    const dt = Math.min(50, now - last) / 16.7;
    last = now;
    ctx.clearRect(0, 0, w, h);
    for (const f of flakes) {
      f.drift += 0.01 * dt;
      f.y += f.v * dt;
      f.x += Math.sin(f.drift) * 0.35 * dt;
      if (f.y > h + 5) { f.y = -5; f.x = Math.random() * w; }
      ctx.beginPath();
      ctx.fillStyle = `rgba(255, 250, 235, ${f.a})`;
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fill();
    }
    if (!document.hidden) requestAnimationFrame(frame);
  };
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) { last = performance.now(); requestAnimationFrame(frame); }
  });
  requestAnimationFrame(frame);
}

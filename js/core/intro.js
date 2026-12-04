/* =====================================================================
   Wild Xmas – Vorhang & Gameshow-Opener (nur TV)
   ---------------------------------------------------------------------
   Beim Öffnen des TV ist der Vorhang zu, in der Mitte „Los geht's!“.
   Klick → Ton wird freigeschaltet, die Musik startet, der Vorhang hebt
   sich und ein bunter Opener (ca. 18 s) begrüßt alle:
     Scheinwerfer · „Meine Damen und Herren …“ · Logo mit Tusch ·
     Moderator winkt · die Spiele des Abends fliegen ein ·
     „Viel Vergnügen!“ mit Konfetti → danach das normale Startbild.
   Klick/Taste während des Openers überspringt ihn.

   createIntro(stage, { games, onStart, onDone })
     games   [{ icon, title }] oder Funktion, die sie liefert – fliegen im Opener ein
     full    Funktion → true = ganzer Opener, false = nur Vorhang auf
             (Abend läuft schon, TV wurde neu geladen)
     onStart(full) Klick auf „Los geht's!“ (Ton freischalten; full = Opener läuft)
     onDone  Opener fertig oder übersprungen
   Rückgabe: { skip() }  – Vorhang sofort entfernen (ohne Opener)
   ===================================================================== */

import { esc } from './ui.js';
import { play } from './sound.js';

const MOD_IMG = 'Media/Pictures/Moderator/moderator-winken.png';
const CONFETTI = ['#ffd968', '#ff5a6a', '#3fbf7a', '#5ab4ff', '#ff8ad8', '#fff0c2', '#ff9b3d'];

export function createIntro(stage, { games = [], full = null, onStart, onDone } = {}) {
  const el = document.createElement('div');
  el.className = 'intro';
  el.innerHTML = `
    <div class="in-show">
      <div class="in-rays"></div>
      <div class="in-spot in-spot-l"></div>
      <div class="in-spot in-spot-r"></div>
      <canvas class="in-confetti" width="1920" height="1080"></canvas>
      <div class="in-card in-c1"><span>Meine Damen</span><span>und Herren …</span></div>
      <div class="in-card in-c2"><span class="label">Herzlich willkommen zu</span></div>
      <div class="in-card in-c3">
        <div class="in-logo"><span class="script gold-text">Wilde</span><span class="script gold-text">Weihnachten</span></div>
        <div class="in-ribbon label">Der schräge Spieleabend</div>
      </div>
      <div class="in-card in-c4">
        <img class="in-mod" src="${MOD_IMG}" alt="">
        <div class="in-bubble">Schön, dass <b>ihr alle</b> da seid! 🎉</div>
      </div>
      <div class="in-card in-c5">
        <div class="label in-games-head">Heute im Programm</div>
        <div class="in-games"></div>
      </div>
      <div class="in-card in-c6"><span class="script gold-text">Viel Vergnügen!</span><span class="label">Und möge das beste Team gewinnen 🏆</span></div>
    </div>
    <div class="in-curtain">
      <div class="in-half in-left"></div>
      <div class="in-half in-right"></div>
      <div class="in-valance"></div>
      <div class="in-door">
        <div class="script gold-text in-door-title">Wild Xmas</div>
        <button class="btn btn-lg in-go">🎬 Los geht’s!</button>
        <div class="label in-door-hint">Ton an – und Vorhang auf!</div>
      </div>
    </div>`;
  stage.append(el);
  document.body.classList.add('intro-on');

  const timers = [];
  const at = (ms, fn) => timers.push(setTimeout(fn, ms));
  let state = 'closed';          // closed → running → done
  let raf = 0;

  function finish() {
    if (state === 'done') return;
    state = 'done';
    removeEventListener('keydown', onKey);
    timers.forEach(clearTimeout);
    cancelAnimationFrame(raf);
    el.classList.add('is-out');
    document.body.classList.remove('intro-on');
    setTimeout(() => el.remove(), 900);
    onDone?.();
  }

  function start() {
    if (state !== 'closed') return;
    state = 'running';
    const isFull = !full || full();
    onStart?.(isFull);
    // Spiele erst jetzt eintragen – dann steht der Ablauf des Abends fest
    const list = (typeof games === 'function' ? games() : games) || [];
    el.querySelector('.in-games').innerHTML = list.map((g, i) => `
      <div class="in-game" style="--i:${i}"><span class="in-game-icon">${esc(g.icon)}</span><span class="label">${esc(g.title)}</span></div>`).join('');
    el.classList.add('is-open');                          // Vorhang hebt sich
    if (!isFull) {                                        // Abend läuft schon: nur Vorhang auf
      el.querySelector('.in-show').style.background = 'none';
      at(2900, finish);
      return;
    }
    // Ablauf (ms nach dem Klick)
    const step = (n) => () => { el.dataset.step = n; };
    at(1600, step(1));                                     // Meine Damen und Herren …
    at(4200, step(2));                                     // Herzlich willkommen zu
    at(6000, () => { step(3)(); play('tusch'); burst(260); }); // Logo
    at(9600, step(4));                                     // Moderator winkt
    at(12600, step(5));                                    // Spiele fliegen ein
    at(16200, () => { step(6)(); burst(420); rain(); });   // Viel Vergnügen!
    at(20500, finish);
  }

  el.querySelector('.in-go').addEventListener('click', (e) => { e.stopPropagation(); start(); });
  // Während des Openers: Klick oder Taste überspringt
  el.addEventListener('click', () => { if (state === 'running') finish(); });
  const onKey = (e) => {
    if (state === 'closed' && (e.key === 'Enter' || e.key === ' ')) start();
    else if (state === 'running') finish();
  };
  addEventListener('keydown', onKey);

  /* ---------------- Konfetti ---------------- */
  const cv = el.querySelector('.in-confetti');
  const c2 = cv.getContext('2d');
  let bits = [];
  function burst(n) {
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.2;
      const v = 14 + Math.random() * 20;
      bits.push({ x: 960, y: 640, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: Math.random() * 6.3, vr: (Math.random() - 0.5) * 0.4,
        w: 10 + Math.random() * 12, h: 6 + Math.random() * 8, c: CONFETTI[i % CONFETTI.length], life: 1 });
    }
    loop();
  }
  function rain() {
    for (let i = 0; i < 260; i++) {
      bits.push({ x: Math.random() * 1920, y: -40 - Math.random() * 900, vx: (Math.random() - 0.5) * 2, vy: 3 + Math.random() * 4,
        r: Math.random() * 6.3, vr: (Math.random() - 0.5) * 0.3, w: 10 + Math.random() * 10, h: 6 + Math.random() * 6,
        c: CONFETTI[i % CONFETTI.length], life: 1, slow: true });
    }
    loop();
  }
  function loop() {
    cancelAnimationFrame(raf);
    const tick = () => {
      c2.clearRect(0, 0, 1920, 1080);
      bits = bits.filter((b) => b.y < 1140 && b.life > 0);
      for (const b of bits) {
        b.vy += b.slow ? 0.03 : 0.45;
        b.vx *= 0.99;
        b.x += b.vx; b.y += b.vy; b.r += b.vr;
        c2.save();
        c2.translate(b.x, b.y);
        c2.rotate(b.r);
        c2.scale(1, Math.abs(Math.cos(b.r * 1.7)) + 0.15);
        c2.fillStyle = b.c;
        c2.fillRect(-b.w / 2, -b.h / 2, b.w, b.h);
        c2.restore();
      }
      if (bits.length && state !== 'done') raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  }

  return {
    /** Vorhang sofort entfernen (ohne Opener). */
    skip() {
      if (state !== 'closed') return;
      removeEventListener('keydown', onKey);
      state = 'done';
      el.remove();
      document.body.classList.remove('intro-on');
    },
    get state() { return state; },
  };
}

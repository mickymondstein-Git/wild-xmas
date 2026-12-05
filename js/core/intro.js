/* =====================================================================
   Wild Xmas – Vorhang & Gameshow-Opener (nur TV)
   ---------------------------------------------------------------------
   Beim Öffnen des TV ist der Vorhang zu, in der Mitte „Los geht's!“.
   Klick → Vollbild an, Ton wird freigeschaltet, die Musik startet, der Vorhang hebt
   sich und ein bunter Opener (1:25, so lang wie OPENER_MUSIC) begrüßt alle:
     „Meine Damen und Herren …“ · „Handys raus …“ · „Zwei Teams. Acht
     Spiele. Ein Pokal.“ · Logo · „Heute dabei …“: jedes Spiel einzeln
     mit vager Andeutung · Ansage des Gastgebers (HOST_NAME) ·
     „Viel Vergnügen!“ → danach das normale Startbild.
   Bewusst ohne Weihnachts-Anspielungen (wird auch an Silvester genutzt)
   und ohne eigene Sounds – nur der Opener-Song läuft (OPENER_MUSIC in
   js/config.js); Opener und Song enden zusammen.
   Klick/Taste während des Openers überspringt ihn.

   createIntro(stage, { games, teams, full, onStart, onDone })
     games   [{ id, icon, title }] oder Funktion, die sie liefert
     teams   Anzahl Teams oder Funktion, die sie liefert
     full    Funktion → true = ganzer Opener, false = nur Vorhang auf
             (Abend läuft schon, TV wurde neu geladen)
     onStart(full) Klick auf „Los geht's!“ (Ton freischalten; full = Opener läuft)
     onDone  Opener fertig oder übersprungen
   Rückgabe: { skip() }  – Vorhang sofort entfernen (ohne Opener)
   ===================================================================== */

import { esc } from './ui.js';

const HOST_NAME = 'Micky Mondstein';
const MOD_IMG = 'Media/Pictures/Moderator/moderator-winken.png';

/** Vage Andeutungen pro Spiel (Schlüssel = Spiel-ID) – nichts verraten! */
const TAGLINES = {
  'bild-haeppchen': 'Hier wird ausgepackt. Aber anders, als ihr denkt.',
  doppelpack: 'Teamwork auf engstem Raum. Fingerspitzengefühl dringend empfohlen.',
  'poker-face': 'Ab jetzt glaubt ihr niemandem mehr. Nicht mal euch selbst.',
  luftbruecke: 'Kleine Teile, große Puste. Mehr verraten wir nicht.',
  'gleich-gedacht': 'Wie gut kennt ihr euer Team wirklich? Gleich wissen wir’s.',
  'ranking-duell': 'Ganz oben ist die Luft dünn – und die Punkte sind dick.',
  refrain: 'Gute Ohren, gutes Timing. Und bloß nicht zu früh.',
  pantomime: 'Ab hier wird’s still. Und sehr, sehr albern.',
};
// Zeitplan, abgestimmt auf den Opener-Song (1:25, blendet ab ca. 1:19 aus):
// Bei 8 Spielen endet der Opener nach 84,5 s – zusammen mit dem Song.
const GAMES_FROM = 24000, GAMES_UNTIL = 64000;   // Block „Heute dabei“ (ms nach dem Klick)
const GAME_MIN = 3600, GAME_MAX = 6000;          // so lange steht ein Spiel auf der Bühne
const WORDS = ['null', 'ein', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht', 'neun', 'zehn', 'elf', 'zwölf'];
const word = (n) => WORDS[n] || String(n);
const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);

const CONFETTI = ['#ffd968', '#ff5a6a', '#3fbf7a', '#5ab4ff', '#ff8ad8', '#fff0c2', '#ff9b3d'];

export function createIntro(stage, { games = [], teams = 2, full = null, onStart, onDone } = {}) {
  const el = document.createElement('div');
  el.className = 'intro';
  el.innerHTML = `
    <div class="in-show">
      <div class="in-rays"></div>
      <div class="in-spot in-spot-l"></div>
      <div class="in-spot in-spot-r"></div>
      <canvas class="in-confetti" width="1920" height="1080"></canvas>
      <div class="in-card in-c1"><span>Meine Damen und Herren,</span><span>liebe Spielwütige …</span></div>
      <div class="in-card in-c2"><span class="label">Handys raus –</span><span class="label">Würde an der Garderobe abgeben!</span></div>
      <div class="in-card in-c8"></div>
      <div class="in-card in-c3">
        <div class="in-logo"><span class="script gold-text">Der schräge</span><span class="script gold-text">Spieleabend</span></div>
        <div class="in-ribbon label">Live · ungeprobt · gnadenlos</div>
      </div>
      <div class="in-card in-c5"><div class="in-today label">Heute dabei …</div></div>
      <div class="in-card in-c7"><div class="in-slide"></div></div>
      <div class="in-card in-c9"><span class="label">Und jetzt begrüßt mit mir</span><span class="label">euren Gastgeber …</span></div>
      <div class="in-card in-c4">
        <img class="in-mod" src="${MOD_IMG}" alt="">
        <div class="in-host">
          <div class="label in-host-pre">The one and only</div>
          <div class="script gold-text in-host-name">${esc(HOST_NAME)}!</div>
          <div class="in-bubble">Schön, dass <b>ihr alle</b> da seid! 🎉</div>
        </div>
      </div>
      <div class="in-card in-c6"><span class="script gold-text">Viel Vergnügen!</span><span class="label">Möge das beste Team gewinnen – der Rest kriegt Applaus 👏</span></div>
    </div>
    <div class="in-curtain">
      <div class="in-half in-left"></div>
      <div class="in-half in-right"></div>
      <div class="in-valance"></div>
      <div class="in-door">
        <div class="script gold-text in-door-title">Vorhang auf!</div>
        <button class="btn btn-lg in-go">🎬 Los geht’s!</button>
        <div class="label in-door-hint">Ton an, Vollbild an – die Show beginnt</div>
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
    // Jetzt geht's richtig los → gleich auf Vollbild (geht nur direkt nach Klick/Taste)
    if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
    const isFull = !full || full();
    onStart?.(isFull);
    // Spiele/Teams erst jetzt holen – dann steht der Ablauf des Abends fest
    const list = (typeof games === 'function' ? games() : games) || [];
    const nTeams = Math.max(2, Number(typeof teams === 'function' ? teams() : teams) || 2);
    el.querySelector('.in-c8').innerHTML = `
      <span>${cap(word(nTeams))} Teams.</span>
      <span>${cap(word(list.length || 8))} Spiele.</span>
      <span class="gold-text">Ein Pokal. 🏆</span>`;
    el.classList.add('is-open');                          // Vorhang hebt sich
    if (!isFull) {                                        // Abend läuft schon: nur Vorhang auf
      el.querySelector('.in-show').style.background = 'none';
      at(2900, finish);
      return;
    }
    // Ablauf (ms nach dem Klick) – keine eigenen Sounds, nur der Song läuft
    const step = (n) => () => { el.dataset.step = n; };
    at(1800, step(1));                                     // Meine Damen und Herren …
    at(6500, step(2));                                     // Handys raus …
    at(11500, step(8));                                    // Zwei Teams. Acht Spiele. Ein Pokal.
    at(16500, () => { step(3)(); burst(260); });           // Logo
    at(21500, step(5));                                    // Heute dabei …
    const GAME_MS = Math.max(GAME_MIN, Math.min(GAME_MAX, (GAMES_UNTIL - GAMES_FROM) / (list.length || 1)));
    let t = GAMES_FROM;
    const slide = el.querySelector('.in-slide');
    list.forEach((g, i) => {                               // jedes Spiel einzeln
      at(t, () => {
        step(7)();
        slide.innerHTML = `
          <div class="in-game-no label">Spiel ${i + 1} von ${list.length}</div>
          <div class="in-game-icon">${esc(g.icon)}</div>
          <div class="in-game-title script gold-text">${esc(g.title)}</div>
          ${TAGLINES[g.id] ? `<div class="in-game-tag">${esc(TAGLINES[g.id])}</div>` : ''}`;
        slide.classList.remove('is-in');
        void slide.offsetWidth;                            // Animation neu starten
        slide.classList.add('is-in');
        burst(70, i % 2 ? 1500 : 420);
      });
      t += GAME_MS;
    });
    at(t, step(9));                                        // Und jetzt begrüßt mit mir …
    at(t + 4000, () => { step(4)(); burst(320, 1300); });  // The one and only …
    at(t + 12500, () => { step(6)(); burst(420); rain(); }); // Viel Vergnügen!
    at(t + 20500, finish);                                 // = Songende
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
  function burst(n, x0 = 960) {
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.2;
      const v = 14 + Math.random() * 20;
      bits.push({ x: x0, y: 640, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: Math.random() * 6.3, vr: (Math.random() - 0.5) * 0.4,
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

/* =====================================================================
   Wild Xmas – Vorhang & Gameshow-Opener (nur TV)
   ---------------------------------------------------------------------
   1. TV öffnen: Der Vorhang ist zu, in der Mitte „Los geht's!“. Klick →
      Vollbild, Ton frei, der Vorhang hebt sich → Anmeldebild mit Musik.
   2. Moderation drückt „🎬 Show starten!“ → der Vorhang fällt, hebt sich
      wieder und der Opener läuft (1:25, so lang wie OPENER_MUSIC):
        „Meine Damen und Herren …“ · „Handys raus …“ · „Zwei Teams. Acht
        Spiele. Ein Pokal.“ · Logo · die Teams laufen ein (jeder Spieler
        als Wackelkopf-Figur mit seinem Selfie) · „Heute dabei …“ (alle
        Spiele auf einer Tafel, mit vager Andeutung) · Ansage des
        Gastgebers (HOST_NAME) · „Viel Vergnügen!“ → Hauptseite.
   Bewusst ohne Weihnachts-Anspielungen (wird auch an Silvester genutzt)
   und ohne eigene Sounds – nur der Opener-Song läuft; Opener und Song
   enden zusammen. Klick/Taste während des Openers überspringt ihn.

   createIntro(stage, { data, forceShow, onUnlock, onShow, onCovered, onDone })
     data()      → { games: [{ id, icon, title }],
                     teams: [{ name, color, players: [{ name, photo, emoji }] }] }
     forceShow() → true = schon beim ersten Klick den Opener spielen (tv.html?opener)
     onUnlock()  Klick auf „Los geht's!“ (Ton freischalten)
     onShow()    Opener beginnt (Song starten)
     onCovered() Vorhang ist ganz gefallen (TV darf darunter umschalten)
     onDone(wasShow) Vorhang weg / Opener fertig oder übersprungen
   Rückgabe: { show() → true, wenn der Vorhang jetzt fällt; skip(); state }
   ===================================================================== */

import { esc } from './ui.js';

const HOST_NAME = 'Micky Mondstein';
const MOD_IMG = 'Media/Pictures/Moderator/moderator-winken.png';

/** Vage Andeutungen pro Spiel (Schlüssel = Spiel-ID) – nichts verraten! */
const TAGLINES = {
  'bild-haeppchen': 'Hier wird ausgepackt. Aber anders, als ihr denkt.',
  doppelpack: 'Teamwork auf engstem Raum.',
  'poker-face': 'Ab jetzt glaubt ihr niemandem mehr.',
  luftbruecke: 'Kleine Teile, große Puste.',
  'gleich-gedacht': 'Wie gut kennt ihr euer Team wirklich?',
  'ranking-duell': 'Ganz oben ist die Luft dünn.',
  refrain: 'Gute Ohren. Und bloß nicht zu früh.',
  pantomime: 'Ab hier wird’s still. Und albern.',
};

// Zeitplan (ms nach dem Hochziehen des Vorhangs), abgestimmt auf den
// Opener-Song (1:25, blendet ab ca. 1:19 aus) – endet bei 84,5 s mit ihm.
const T_TEAMS = 19500;     // Teams laufen ein …
const T_GAMES = 50000;     // … „Heute dabei“-Tafel …
const T_HOST = 64000;      // … Ansage des Gastgebers …
const T_FUN = 76500;       // … „Viel Vergnügen!“ …
const T_END = 84500;       // … Ende (= Songende)
const DROP_MS = 2000;      // so lange fällt der Vorhang

const WORDS = ['null', 'ein', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht', 'neun', 'zehn', 'elf', 'zwölf'];
const word = (n) => WORDS[n] || String(n);
const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);

const CONFETTI = ['#ffd968', '#ff5a6a', '#3fbf7a', '#5ab4ff', '#ff8ad8', '#fff0c2', '#ff9b3d'];

/** Comic-Körper einer Wackelkopf-Figur (Farbe über --team). */
const BODY_SVG = `
  <svg class="wk-body" viewBox="0 0 200 300" aria-hidden="true">
    <g class="wk-leg wk-leg-l"><rect class="wk-pants" x="66" y="176" width="30" height="96" rx="14"/><ellipse class="wk-shoe" cx="74" cy="278" rx="28" ry="14"/></g>
    <g class="wk-leg wk-leg-r"><rect class="wk-pants" x="104" y="176" width="30" height="96" rx="14"/><ellipse class="wk-shoe" cx="126" cy="278" rx="28" ry="14"/></g>
    <g class="wk-arm wk-arm-l"><path class="wk-sleeve" d="M56 84 Q24 124 30 174"/><circle class="wk-hand" cx="30" cy="180" r="15"/></g>
    <g class="wk-arm wk-arm-r"><path class="wk-sleeve" d="M144 84 Q178 64 176 22"/><circle class="wk-hand" cx="176" cy="16" r="15"/></g>
    <path class="wk-torso" d="M52 70 Q100 50 148 70 L158 194 Q100 212 42 194 Z"/>
    <path class="wk-shine" d="M62 80 Q72 140 60 188" />
    <path class="wk-collar" d="M78 62 Q100 84 122 62"/>
    <text class="wk-no" x="100" y="160" text-anchor="middle"></text>
  </svg>`;

export function createIntro(stage, { data, forceShow, onUnlock, onShow, onCovered, onDone } = {}) {
  let el = null;
  let state = 'closed';        // closed (Tür) → open (Anmeldung) → running (Opener) → done
  let pending = false;         // Show wurde gestartet, während die Tür noch zu war
  let wasShow = false;
  let timers = [];
  let raf = 0;
  let bits = [];
  const at = (ms, fn) => timers.push(setTimeout(fn, ms));

  /* ---------------- Aufbau ---------------- */
  function build(withDoor) {
    el = document.createElement('div');
    el.className = 'intro';
    el.innerHTML = `
      <div class="in-show">
        <div class="in-rays"></div>
        <div class="in-spot in-spot-l"></div>
        <div class="in-spot in-spot-r"></div>
        <div class="in-card in-c1"><span>Meine Damen und Herren,</span><span>liebe Spielwütige …</span></div>
        <div class="in-card in-c2"><span class="label">Handys raus –</span><span class="label">Würde an der Garderobe abgeben!</span></div>
        <div class="in-card in-c8"></div>
        <div class="in-card in-c3">
          <div class="in-logo"><span class="script gold-text">Der schräge</span><span class="script gold-text">Spieleabend</span></div>
          <div class="in-ribbon label">Live · ungeprobt · gnadenlos</div>
        </div>
        <div class="in-card in-cT"></div>
        <div class="in-card in-c5"></div>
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
        <canvas class="in-confetti" width="1920" height="1080"></canvas>
      </div>
      <div class="in-curtain">
        <div class="in-half in-left"></div>
        <div class="in-half in-right"></div>
        <div class="in-valance"></div>
        ${withDoor ? `
        <div class="in-door">
          <div class="script gold-text in-door-title">Vorhang auf!</div>
          <button class="btn btn-lg in-go">🎬 Los geht’s!</button>
          <div class="label in-door-hint">Ton an, Vollbild an – die Show beginnt</div>
        </div>` : ''}
      </div>`;
    stage.append(el);
    document.body.classList.add('intro-on');
    el.querySelector('.in-go')?.addEventListener('click', (e) => { e.stopPropagation(); openDoor(); });
    el.addEventListener('click', () => { if (state === 'running') finish(); });
    bits = [];
  }

  function finish() {
    if (!el || state === 'done' || state === 'open') return;
    const old = el;
    state = 'done';
    timers.forEach(clearTimeout);
    timers = [];
    cancelAnimationFrame(raf);
    old.classList.add('is-out');
    document.body.classList.remove('intro-on');
    setTimeout(() => old.remove(), 900);
    el = null;
    const ws = wasShow;
    wasShow = false;
    onDone?.(ws);
  }

  /** „Los geht's!“: Vollbild, Ton – dann Vorhang auf (Anmeldebild) oder gleich die Show. */
  function openDoor() {
    if (state !== 'closed') return;
    if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
    onUnlock?.();
    if (pending || forceShow?.()) { pending = false; runShow(); return; }
    state = 'open';
    el.classList.add('is-open', 'is-bare');                // Vorhang hebt sich, dahinter das Anmeldebild
    at(2900, () => { state = 'running'; finish(); });
  }

  /** Moderation hat „Show starten“ gedrückt. */
  function show() {
    if (state === 'closed') {                              // Tür noch zu (kein Ton) → Show beim Klick
      pending = true;
      const hint = el.querySelector('.in-door-hint');
      if (hint) hint.textContent = 'Die Show wartet – einmal klicken!';
      return false;
    }
    if (state === 'running' || state === 'open') return false;
    build(false);
    state = 'dropping';
    el.classList.add('is-open', 'is-bare', 'is-instant');  // Vorhang oben, unsichtbare Bühne
    void el.offsetWidth;
    el.classList.remove('is-instant', 'is-open');
    el.classList.add('is-drop');                           // … und runter damit
    at(DROP_MS + 300, () => {
      el.classList.remove('is-drop', 'is-bare');
      onCovered?.();
      runShow();
    });
    return true;
  }

  /* ---------------- Der Opener ---------------- */
  function runShow() {
    state = 'running';
    wasShow = true;
    timers.forEach(clearTimeout);
    timers = [];
    onShow?.();
    const d = data?.() || {};
    const games = d.games || [];
    const teams = (d.teams || []).filter((t) => t.players?.length);
    const nTeams = Math.max(2, d.teams?.length || 2);
    el.querySelector('.in-c8').innerHTML = `
      <span>${cap(word(nTeams))} Teams.</span>
      <span>${cap(word(games.length || 8))} Spiele.</span>
      <span class="gold-text">Ein Pokal. 🏆</span>`;
    void el.offsetWidth;
    el.classList.add('is-open');                           // Vorhang hebt sich
    const step = (n) => () => { el.dataset.step = n; };
    at(1800, step(1));                                     // Meine Damen und Herren …
    at(6000, step(2));                                     // Handys raus …
    at(10500, step(8));                                    // Zwei Teams. Acht Spiele. Ein Pokal.
    at(15000, () => { step(3)(); burst(260); });           // Logo
    if (teams.length) teamsBlock(teams, T_TEAMS, T_GAMES, step);
    gamesBlock(games, teams.length ? T_GAMES : T_TEAMS, T_HOST, step);
    at(T_HOST, step(9));                                   // Und jetzt begrüßt mit mir …
    at(T_HOST + 4000, () => { step(4)(); burst(320, 1300); }); // The one and only …
    at(T_FUN, () => { step(6)(); burst(420); rain(); });   // Viel Vergnügen!
    at(T_END, finish);                                     // = Songende
  }

  /** Die Teams laufen ein – jeder Spieler als Wackelkopf-Figur. */
  function teamsBlock(teams, from, until, step) {
    const card = el.querySelector('.in-cT');
    const span = (until - from) / teams.length;
    teams.forEach((t, ti) => {
      const t0 = from + ti * span;
      const n = t.players.length;
      const per = Math.min(4500, (span - 3000) / n);       // Auftritt pro Spieler
      at(t0, () => {
        step('T')();
        const w = Math.min(300, Math.floor(1700 / n) - 20);
        card.innerHTML = `
          <div class="in-team" style="--team:${esc(t.color || '#f5c042')};--wk:${w}px">
            <div class="in-team-head">
              <div class="label in-team-no">Team ${ti + 1}</div>
              <div class="script in-team-name">${esc(t.name)}</div>
            </div>
            <div class="in-team-floor">
              ${t.players.map((p, i) => `
                <div class="wk" style="--i:${i};--d:${(i * 0.37) % 1.1}s">
                  <div class="wk-fig">
                    ${BODY_SVG.replace('<text class="wk-no" x="100" y="160" text-anchor="middle"></text>', `<text class="wk-no" x="100" y="160" text-anchor="middle">${i + 1}</text>`)}
                    <div class="wk-head">${p.photo ? `<img src="${esc(p.photo)}" alt="">` : `<span>${esc(p.emoji || '😎')}</span>`}</div>
                  </div>
                  <div class="wk-name">${esc(p.name)}</div>
                </div>`).join('')}
            </div>
          </div>`;
        burst(90, 960);
      });
      t.players.forEach((p, i) => at(t0 + 1800 + i * per, () => {
        const figs = card.querySelectorAll('.wk');
        figs.forEach((f) => f.classList.remove('is-star'));
        figs[i]?.classList.add('is-in', 'is-star');
        burst(40, 260 + (i + 0.5) * (1400 / n));
      }));
      at(t0 + 1800 + n * per, () => {                     // alle zusammen: Jubel
        card.querySelectorAll('.wk').forEach((f) => f.classList.remove('is-star'));
        card.querySelector('.in-team')?.classList.add('is-all');
        burst(160, 960);
      });
    });
  }

  /** „Heute dabei …“: alle Spiele nacheinander auf einer Tafel. */
  function gamesBlock(games, from, until, step) {
    const card = el.querySelector('.in-c5');
    card.innerHTML = `
      <div class="in-today label">Heute dabei …</div>
      <div class="in-board" style="--cols:${Math.min(4, Math.max(1, Math.ceil(games.length / 2)))}">
        ${games.map((g) => `
          <div class="in-tile">
            <div class="in-tile-icon">${esc(g.icon)}</div>
            <div class="in-tile-title script gold-text">${esc(g.title)}</div>
            ${TAGLINES[g.id] ? `<div class="in-tile-tag">${esc(TAGLINES[g.id])}</div>` : ''}
          </div>`).join('')}
      </div>`;
    at(from, step(5));
    const per = Math.min(2500, (until - from - 2500) / Math.max(1, games.length));
    games.forEach((g, i) => at(from + 1200 + i * per, () => {
      card.querySelectorAll('.in-tile')[i]?.classList.add('is-in');
      burst(30, 330 + (i % 4) * 420);
    }));
  }

  /* ---------------- Tasten ---------------- */
  addEventListener('keydown', (e) => {
    if (state === 'closed' && (e.key === 'Enter' || e.key === ' ')) openDoor();
    else if (state === 'running') finish();
  });

  /* ---------------- Konfetti ---------------- */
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
    const cv = el?.querySelector('.in-confetti');
    if (!cv) return;
    const c2 = cv.getContext('2d');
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
      if (bits.length && state === 'running') raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  }

  build(true);

  return {
    show,
    /** Vorhang sofort entfernen (ohne Opener). */
    skip() {
      if (state !== 'closed') return;
      state = 'done';
      el?.remove();
      el = null;
      document.body.classList.remove('intro-on');
    },
    get state() { return state; },
  };
}

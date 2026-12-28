/* =====================================================================
   Wild Xmas – Vorhang & Gameshow-Opener (nur TV)
   ---------------------------------------------------------------------
   1. TV öffnen: Der Vorhang ist zu, darauf „Gleich geht's los …“ – kein
      Knopf. Die Moderation drückt „🎭 Abend starten“ → der Vorhang hebt
      sich → Anmeldebild mit Musik. (Ton und Vollbild ohne Klick am TV gibt
      es nur über die TV-Verknüpfung im Kiosk-Modus, siehe README; zur Not
      reicht ein Klick/Enter auf den Vorhang.)
   2. Moderation drückt „🎬 Show starten!“ → der Vorhang fällt, hebt sich
      wieder und der Opener läuft (1:25, so lang wie OPENER_MUSIC):
        „Meine Damen und Herren …“ · „Handys raus …“ · „Zwei Teams. Acht
        spektakuläre Spiele. Ein Pokal.“ · Logo · Kandidatenvorstellung:
        jeder Spieler hat seinen großen Auftritt (Selfie groß im Goldring,
        „Hier kommt …“ + Name), dann fliegt das Foto auf sein Kandidatenpult –
        abwechselnd Team 1 links, Team 2 rechts · Ansage des Gastgebers
        (HOST_NAME): Winnetou erscheint in der Mitte, alle jubeln ·
        „Viel Vergnügen!“ → Hauptseite.
   Spielnamen werden bewusst NICHT verraten – die lüften wir erst im
   Laufe des Abends.
   Bewusst ohne Weihnachts-Anspielungen (wird auch an Silvester genutzt)
   und ohne eigene Sounds – nur der Opener-Song läuft; Opener und Song
   enden zusammen. Klick/Taste während des Openers überspringt ihn.

   createIntro(stage, { data, forceShow, onUnlock, onShow, onCovered, onDone })
     data()      → { games: [{ id, icon, title }],   (nur die Anzahl zählt)
                     teams: [{ name, color, players: [{ name, photo, emoji }] }] }
     forceShow() → true = schon beim ersten Klick den Opener spielen (tv.html?opener)
     onUnlock()  Vorhang geht auf (Ton freischalten)
     onShow()    Opener beginnt (Song starten)
     onCovered() Vorhang ist ganz gefallen (TV darf darunter umschalten)
     onDone(wasShow) Vorhang weg / Opener fertig oder übersprungen
   Rückgabe: { open() Vorhang auf (Moderation); show() → true, wenn der
               Vorhang jetzt fällt; skip(); state }
   ===================================================================== */

import { esc } from './ui.js';

const HOST_NAME = 'Winnetou Häberle';
const MOD_IMG = 'Media/Pictures/Moderator/moderator-jubel.png';

// Zeitplan (ms nach dem Hochziehen des Vorhangs), abgestimmt auf den
// Opener-Song (1:25, je Anlass in js/config.js) – endet mit ihm.
const T_TEAMS = 19500;     // Teams laufen ein …
const T_WALK = 22000;      // … erster Spieler …
const T_WALK_END = 58000;  // … spätestens hier kommt der letzte …
const T_HOST = 64000;      // … Ansage des Gastgebers, dann Winnetou …
const T_FUN = 76500;       // … „Viel Vergnügen!“ …
const T_END = 85000;       // … Ende (= Songende, Silvester 85,2 s · Weihnachten 84,6 s)
const DROP_MS = 2000;      // so lange fällt der Vorhang
const FLY_MS = 750;        // so lange fliegt ein Foto auf sein Pult (= css .kd-big)

const WORDS = ['null', 'ein', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht', 'neun', 'zehn', 'elf', 'zwölf'];
const word = (n) => WORDS[n] || String(n);
const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);

const CONFETTI = ['#ffd968', '#ff5a6a', '#3fbf7a', '#5ab4ff', '#ff8ad8', '#fff0c2', '#ff9b3d'];

/** Jubel-Körper für die Siegerehrung (Wackelkopf-Figur): beide Arme hoch, rechts ein Pokal. */
export const CHAMP_SVG = `
  <svg class="wk-body" viewBox="0 0 200 300" aria-hidden="true">
    <g class="wk-leg wk-leg-l"><rect class="wk-pants" x="66" y="176" width="30" height="96" rx="14"/><ellipse class="wk-shoe" cx="74" cy="278" rx="28" ry="14"/></g>
    <g class="wk-leg wk-leg-r"><rect class="wk-pants" x="104" y="176" width="30" height="96" rx="14"/><ellipse class="wk-shoe" cx="126" cy="278" rx="28" ry="14"/></g>
    <g class="wk-arm wk-arm-l"><path class="wk-sleeve" d="M56 84 Q8 66 -2 0"/><circle class="wk-hand" cx="-2" cy="-6" r="15"/></g>
    <g class="wk-arm wk-arm-r"><path class="wk-sleeve" d="M144 84 Q192 66 202 0"/>
      <text class="wk-cup" x="204" y="-14" text-anchor="middle">🏆</text><circle class="wk-hand" cx="202" cy="-6" r="15"/></g>
    <path class="wk-torso" d="M52 70 Q100 50 148 70 L158 194 Q100 212 42 194 Z"/>
    <path class="wk-shine" d="M62 80 Q72 140 60 188" />
    <path class="wk-collar" d="M78 62 Q100 84 122 62"/>
    <text class="wk-no" x="100" y="160" text-anchor="middle">1</text>
  </svg>`;

export function createIntro(stage, { data, forceShow, onUnlock, onShow, onCovered, onDone } = {}) {
  let el = null;
  let state = 'closed';        // closed (Tür) → open (Anmeldung) → running (Opener) → done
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
        <div class="in-top in-t9"><span class="label">Und jetzt begrüßt mit mir</span><span class="label">euren Gastgeber …</span></div>
        <div class="in-top in-t4">
          <div class="label in-host-pre">The one and only</div>
          <div class="script gold-text in-host-name">${esc(HOST_NAME)}!</div>
        </div>
        <div class="in-top in-t6"><span class="script gold-text">Viel Vergnügen!</span><span class="label">Möge das beste Team gewinnen – der Rest kriegt Applaus 👏</span></div>
        <canvas class="in-confetti" width="1920" height="1080"></canvas>
      </div>
      <div class="in-curtain">
        <div class="in-half in-left"></div>
        <div class="in-half in-right"></div>
        <div class="in-valance"></div>
        ${withDoor ? `
        <div class="in-door">
          <div class="script gold-text in-door-title">Gleich geht’s los …</div>
          <div class="in-door-wlan"></div>
        </div>` : ''}
      </div>`;
    stage.append(el);
    document.body.classList.add('intro-on');
    el.addEventListener('click', () => {
      if (state === 'closed') openDoor();                  // Notlösung: Klick auf den Vorhang
      else if (state === 'running') finish();
    });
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

  /**
   * Vorhang hochziehen – erst, wenn der Bildschirm ruhig ist (das Umschalten
   * auf Vollbild ruckelt sonst die Bewegung weg), und `then` erst, wenn er
   * wirklich oben ist (nicht nach fester Zeit).
   */
  function lift(then, waitFs) {
    const cur = el;
    let started = false;
    const go = () => {
      if (started || cur !== el) return;
      started = true;
      void el.offsetWidth;                                 // (kein requestAnimationFrame: läuft im Hintergrund-Tab nicht)
      at(30, () => {
        if (cur !== el) return;
        el.classList.add('is-open');
        if (!then) return;
        let fired = false;
        const end = () => { if (!fired && cur === el) { fired = true; then(); } };
        el.querySelector('.in-curtain').addEventListener('transitionend', (e) => {
          if (e.propertyName === 'transform' && e.target.classList.contains('in-curtain')) end();
        });
        at(3400, end);                                     // Notbremse
      });
    };
    if (!waitFs) { go(); return; }
    if (document.fullscreenElement || !document.fullscreenEnabled) { at(250, go); return; }
    addEventListener('fullscreenchange', () => at(250, go), { once: true });
    at(700, go);                                           // Vollbild abgelehnt / dauert → trotzdem los
  }

  /**
   * Vorhang auf: per „🎭 Abend starten“ (remote) oder zur Not per Klick am TV.
   * Ein Klick schaltet zusätzlich Vollbild ein (geht nur mit Klick).
   */
  function openDoor(remote = false) {
    if (state !== 'closed') return;
    const click = !remote;
    if (click && !document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
    onUnlock?.();
    if (forceShow?.()) { runShow(click); return; }
    state = 'open';
    el.classList.add('is-leaving', 'is-bare');             // Schrift weg, dahinter das Anmeldebild
    lift(() => { state = 'running'; finish(); }, click);   // Vorhang hebt sich
  }

  /** Moderation hat „Show starten“ gedrückt. */
  function show() {
    if (state === 'closed') {                              // Vorhang noch zu → er hebt sich direkt zum Opener
      onUnlock?.();
      runShow(false);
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
  function runShow(fromDoor) {
    state = 'running';
    wasShow = true;
    timers.forEach(clearTimeout);
    timers = [];
    onShow?.();
    const d = data?.() || {};
    const nGames = d.games?.length || 8;
    const teams = (d.teams || []).slice(0, 2);
    const nTeams = Math.max(2, d.teams?.length || 2);
    el.querySelector('.in-c8').innerHTML = `
      <span>${cap(word(nTeams))} Teams.</span>
      <span>${cap(word(nGames))} spektakuläre Spiele.</span>
      <span class="gold-text">Ein Pokal. 🏆</span>`;
    el.classList.add('is-leaving');
    lift(null, fromDoor);                                  // Vorhang hebt sich
    const step = (n) => () => { el.dataset.step = n; };
    at(1800, step(1));                                     // Meine Damen und Herren …
    at(6000, step(2));                                     // Handys raus …
    at(10500, step(8));                                    // Zwei Teams. Acht spektakuläre Spiele. Ein Pokal.
    at(15000, () => { step(3)(); burst(260); });           // Logo
    stageBlock(teams, step);                               // Teams laufen ein, dann Winnetou
    at(T_FUN, () => { step(6)(); burst(420); rain(); });   // Viel Vergnügen!
    at(T_END, finish);                                     // = Songende
  }

  const face = (p) => (p.photo ? `<img src="${esc(p.photo)}" alt="">` : `<span>${esc(p.emoji || '😎')}</span>`);
  /** Kandidatenpult: Foto obenauf, vorne Nummer und Name. */
  const podium = (p, i) => `
    <div class="kd" style="--i:${i}">
      <div class="kd-face">${face(p)}</div>
      <div class="kd-desk"><span class="kd-no">${i + 1}</span><span class="kd-name">${esc(p.name)}</span></div>
    </div>`;

  /**
   * Die Bühne: Team 1 links, Team 2 rechts. Abwechselnd hat jeder Spieler
   * seinen großen Auftritt auf seiner Teamseite, dann fliegt sein Foto auf
   * sein Pult. Zum Schluss erscheint Winnetou in der Mitte – und alle jubeln.
   */
  function stageBlock(teams, step) {
    const card = el.querySelector('.in-cT');
    const most = Math.max(1, ...teams.map((t) => t.players?.length || 0));
    const w = Math.min(220, Math.floor(740 / most) - 18);
    const side = (t, ti) => t ? `
      <div class="in-side in-side-${ti ? 'r' : 'l'}" style="--team:${esc(t.color || '#f5c042')}">
        <div class="in-team-head">
          <div class="label in-team-no">Team ${ti + 1}</div>
          <div class="script in-team-name">${esc(t.name)}</div>
        </div>
        <div class="kd-star"></div>
        <div class="in-floor">${(t.players || []).map(podium).join('')}</div>
      </div>` : '';
    card.innerHTML = `
      <div class="in-stage" style="--wk:${w}px">
        ${side(teams[0], 0)}
        <div class="in-mid"><div class="in-vs label">VS</div><img class="in-hostfig" src="${MOD_IMG}" alt=""></div>
        ${side(teams[1], 1)}
      </div>`;
    const stage = card.firstElementChild;
    at(T_TEAMS, () => { step('T')(); stage.classList.add('is-l'); burst(80, 420); });
    at(T_TEAMS + 1200, () => { stage.classList.add('is-r'); burst(80, 1500); });

    // Reihenfolge: links 1, rechts 1, links 2, rechts 2, …
    const sides = [0, 1].map((ti) => card.querySelector(`.in-side-${ti ? 'r' : 'l'}`));
    const order = [];
    for (let i = 0; i < most; i++) {
      [0, 1].forEach((ti) => {
        const p = teams[ti]?.players?.[i];
        if (p) order.push({ p, i, ti, slot: sides[ti].querySelectorAll('.kd')[i], star: sides[ti].querySelector('.kd-star') });
      });
    }
    const per = order.length ? Math.min(6000, (T_WALK_END - T_WALK) / order.length) : 0;
    const cx = (ti) => (ti ? 1500 : 420);
    order.forEach((o, k) => {
      const t0 = T_WALK + k * per;
      at(t0, () => {                                       // großer Auftritt
        o.star.innerHTML = `
          <div class="kd-star-in">
            <div class="kd-rays"></div>
            <div class="label kd-pre">Hier kommt …</div>
            <div class="kd-big">${face(o.p)}</div>
            <div class="script kd-big-name">${esc(o.p.name)}</div>
          </div>`;
        o.star.classList.remove('is-fly');
        burst(70, cx(o.ti));
      });
      at(t0 + per - FLY_MS - 150, () => {                  // Foto fliegt aufs Pult
        const big = o.star.querySelector('.kd-big');
        const target = o.slot?.querySelector('.kd-face');
        if (!big || !target) return;
        const k = el.offsetWidth ? el.getBoundingClientRect().width / el.offsetWidth : 1;
        const a = big.getBoundingClientRect();
        const b = target.getBoundingClientRect();
        const dx = (b.left + b.width / 2 - (a.left + a.width / 2)) / k;
        const dy = (b.top + b.height / 2 - (a.top + a.height / 2)) / k;
        o.star.classList.add('is-fly');
        big.style.transform = `translate(${dx}px, ${dy}px) scale(${(b.width / a.width).toFixed(3)})`;
      });
      at(t0 + per - 150, () => {                           // gelandet
        o.slot?.classList.add('is-in');
        o.star.innerHTML = '';
        o.star.classList.remove('is-fly');
      });
    });
    const lastIn = T_WALK + order.length * per;
    if (order.length) {
      at(lastIn + 400, () => {                             // alle da: kurzer Jubel
        stage.classList.add('is-cheer');
        burst(140, 960);
      });
      at(Math.min(lastIn + 4000, T_HOST), () => stage.classList.remove('is-cheer'));
    }
    at(T_HOST, () => { step(9)(); stage.classList.add('is-host'); });   // Und jetzt begrüßt mit mir …
    at(T_HOST + 4000, () => {                              // The one and only … Winnetou!
      step(4)();
      stage.classList.add('is-hostfig', 'is-cheer');
      burst(320, 960);
      at(900, () => { burst(140, 420); burst(140, 1500); });
    });
    at(T_HOST + 4000 + 2200, () => { burst(140, 420); burst(140, 1500); });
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
    open: () => openDoor(true),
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

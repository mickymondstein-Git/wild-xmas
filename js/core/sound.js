/* =====================================================================
   Wild Xmas – Sound
   ---------------------------------------------------------------------
   play('fanfare') spielt die in js/config.js hinterlegte Datei
   (SOUND_FILES: Ausschnitt, Lautstärke, Ausblenden über WebAudio).
   Ist dort keine Datei eingetragen, erzeugt der Browser einen
   Platzhalter-Klang (WebAudio) – ganz ohne fremde Audiodateien.

   Browser spielen Ton erst nach einer Benutzeraktion ab. Deshalb ruft
   die TV-Ansicht unlockAudio() beim Klick auf „Ton an“ auf.
   ===================================================================== */

import { SOUND_FILES, LOBBY_MUSIC, CEREMONY_MUSIC } from '../config.js';
import * as CFG from '../config.js';   // Namensraum: neue Einträge brechen alte, gecachte config.js nicht

let ctx = null;
const files = {};          // name → { cfg, el (HTML-Audio, Notlösung), data (Bytes), buf (dekodiert) }

// Eigene Sounddateien vorladen
for (const [name, v] of Object.entries(SOUND_FILES)) {
  const cfg = typeof v === 'string' ? { src: v } : v;
  if (!cfg?.src) continue;
  const el = new Audio(encodeURI(cfg.src));
  el.preload = 'auto';
  const data = fetch(encodeURI(cfg.src)).then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null);
  files[name] = { cfg, el, data, buf: null, decoding: false };
}

/** Dateien für WebAudio dekodieren (geht erst, wenn es einen AudioContext gibt). */
function decodeAll() {
  for (const f of Object.values(files)) {
    if (f.buf || f.decoding) continue;
    f.decoding = true;
    f.data
      .then((ab) => (ab ? new Promise((res, rej) => ctx.decodeAudioData(ab.slice(0), res, rej)) : null))
      .then((b) => { f.buf = b || null; })
      .catch(() => {});
  }
}

/** Audio freischalten (muss in einem Klick/Tipp passieren). */
export function unlockAudio() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) ctx = new AC();
  }
  if (ctx && ctx.state === 'suspended') ctx.resume();
  if (ctx) decodeAll();
  // auch HTML-Audio „anwärmen“ (Notlösung, falls WebAudio fehlt)
  for (const { el: a } of Object.values(files)) { a.muted = true; a.play().then(() => { a.pause(); a.currentTime = 0; a.muted = false; }).catch(() => {}); }
  if (musicWanted) applyMusic();
}

export const audioReady = () => !!ctx && ctx.state === 'running';
/** Der gemeinsame AudioContext (erst nach unlockAudio vorhanden) – z. B. fürs Musikspiel. */
export const audioContext = () => ctx;

/** Sound abspielen. */
export function play(name) {
  const f = files[name];
  if (f) {
    const { start = 0, dur = 0, vol = 1, fade = 0 } = f.cfg;
    if (f.buf && audioReady()) {
      const len = dur || Math.max(0.01, f.buf.duration - start);
      const t0 = ctx.currentTime;
      const src = ctx.createBufferSource();
      const g = ctx.createGain();
      src.buffer = f.buf;
      g.gain.setValueAtTime(vol, t0);
      if (fade) {
        g.gain.setValueAtTime(vol, t0 + Math.max(0, len - fade));
        g.gain.linearRampToValueAtTime(0.0001, t0 + len);
      }
      src.connect(g).connect(ctx.destination);
      src.start(t0, start, len);
      return;
    }
    const a = f.el.cloneNode();
    a.volume = Math.min(1, vol);
    try { a.currentTime = start; } catch { /* noch nicht geladen */ }
    a.play().catch(() => {});
    if (dur) setTimeout(() => a.pause(), dur * 1000);
    return;
  }
  if (!audioReady()) return;
  synth[name]?.();
}

/* ---------- Hintergrundmusik (Startseite) ---------- */
let music = null;
let musicWanted = false;   // soll gerade laufen (z. B. Lobby sichtbar)
let musicMuted = false;    // vom Bediener stummgeschaltet
let fadeTimer = 0;
let ownLobby = null;       // eigene Datei vom TV-Gerät (js/core/own-music.js)

function fadeTo(target, ms, done) {
  clearInterval(fadeTimer);
  const start = music.volume;
  const t0 = performance.now();
  fadeTimer = setInterval(() => {
    const k = Math.min(1, (performance.now() - t0) / ms);
    music.volume = start + (target - start) * k;
    if (k >= 1) { clearInterval(fadeTimer); done?.(); }
  }, 50);
}

/** Eigene Lobby-Musik (Blob-Adresse) statt LOBBY_MUSIC; null = wieder die normale. */
export function setLobbyFile(url) {
  if (ownLobby === url) return;
  ownLobby = url;
  if (music) { clearInterval(fadeTimer); music.pause(); music = null; }
  applyLobby();
}

function applyMusic() {
  applyLobby();
  applyPause();
}

function applyLobby() {
  if (!LOBBY_MUSIC?.file && !ownLobby) return;
  if (!music) {
    const own = ownLobby;
    music = new Audio(own || encodeURI(LOBBY_MUSIC.file));
    if (own) music.addEventListener('error', () => { if (ownLobby === own) setLobbyFile(null); });   // kaputt → normale Musik
    music.loop = true;
    music.preload = 'auto';
    music.volume = 0;
  }
  if (musicWanted && !musicMuted && !anthem && !opener) {
    if (music.paused) { music.loop = true; music.play().catch(() => {}); }   // klappt erst nach „Ton an“
    fadeTo(LOBBY_MUSIC.volume ?? 0.5, 1500);
  } else if (!music.paused) {
    fadeTo(0, 1800, () => music.pause());
  }
}

/* ---------- Siegerhymne (Siegerehrung) ---------- */
let anthem = null;

/** Hymne einmal abspielen, danach (falls eingetragen) nahtlos der Song in voller Länge
 *  (CEREMONY_MUSIC.after). Danach Stille, bis die Ansicht wechselt. Fallback: Fanfare. */
export function playAnthem() {
  if (anthem) return;
  if (!CEREMONY_MUSIC?.file || musicMuted) { play('fanfare'); return; }
  const a = new Audio(encodeURI(CEREMONY_MUSIC.file));
  a.volume = CEREMONY_MUSIC.volume ?? 0.9;
  // Song danach schon vorladen, damit der Übergang ohne Lücke klappt
  const b = CEREMONY_MUSIC.after ? new Audio(encodeURI(CEREMONY_MUSIC.after)) : null;
  if (b) { b.preload = 'auto'; b.volume = CEREMONY_MUSIC.afterVolume ?? a.volume; }
  anthem = a;
  applyMusic();                       // Hintergrundmusik ausblenden
  const done = (x) => { if (anthem === x) { anthem = null; applyMusic(); } };
  a.addEventListener('ended', () => {
    if (anthem !== a) return;         // inzwischen gestoppt
    if (!b) return done(a);
    anthem = b;
    // Nach dem Song bleibt es still: anthem bleibt gesetzt, bis stopAnthem() (Ansicht wechselt)
    b.addEventListener('error', () => done(b));
    b.play().catch(() => done(b));
  });
  a.addEventListener('error', () => { done(a); play('fanfare'); });
  a.play().catch(() => { done(a); play('fanfare'); });
}

/** Hymne sanft ausblenden (z. B. „Zurück ins Spiel“). */
export function stopAnthem() {
  const a = anthem;
  if (!a) return;
  anthem = null;
  const v0 = a.volume;
  const t0 = performance.now();
  const iv = setInterval(() => {
    const k = Math.min(1, (performance.now() - t0) / 1200);
    a.volume = v0 * (1 - k);
    if (k >= 1) { clearInterval(iv); a.pause(); }
  }, 50);
  applyMusic();
}

/* ---------- Opener-Song (TV, nach „Los geht's!“) ---------- */
let opener = null;
let openerAudio = null;
const openerCfg = () => CFG.OPENER_MUSIC;

/** Opener-Song vorab laden, damit er beim Klick sofort startet. */
export function prepareOpener() {
  if (!openerAudio && openerCfg()?.file) {
    openerAudio = new Audio(encodeURI(openerCfg().file));
    openerAudio.preload = 'auto';
  }
}

/** Opener-Song einmal abspielen (Startseiten-Musik pausiert). false = keiner da. */
export function playOpener() {
  if (!openerCfg()?.file || musicMuted) return false;
  prepareOpener();
  const a = openerAudio;
  a.currentTime = 0;
  a.volume = openerCfg().volume ?? 0.55;
  opener = a;
  applyMusic();
  const done = () => { if (opener === a) { opener = null; if (music?.paused) music.currentTime = 0; applyMusic(); } };
  a.addEventListener('ended', done, { once: true });
  a.addEventListener('error', done, { once: true });
  a.play().catch(done);
  return true;
}

/** Opener-Song sanft beenden (Opener übersprungen oder fertig). */
export function stopOpener() {
  const a = opener;
  if (!a) return;
  opener = null;
  const v0 = a.volume;
  const t0 = performance.now();
  const iv = setInterval(() => {
    const k = Math.min(1, (performance.now() - t0) / 1200);
    a.volume = v0 * (1 - k);
    if (k >= 1) { clearInterval(iv); a.pause(); }
  }, 50);
  if (music?.paused) music.currentTime = 0;   // Hintergrund-Song von vorn einblenden
  applyMusic();
}

/**
 * Den laufenden Song bis zu seinem Ende spielen (ohne Schleife) und
 * danach `done` aufrufen – z. B. nach dem Opener, wenn der TV nicht auf
 * der Startseite steht. Läuft gerade keine Musik, kommt `done` sofort.
 */
export function playMusicToEnd(done) {
  if (!music || music.paused) { done?.(); return; }
  music.loop = false;
  music.addEventListener('ended', () => { music.loop = true; done?.(); }, { once: true });
}

/* ---------- Pausenmusik (TV-Hauptseite zwischen den Spielen) ---------- */
let pauseWanted = false;
let pauseAudio = null;      // aktueller Song (pausiert während der Spiele, läuft danach weiter)
let pauseQueue = [];        // gemischte Reihenfolge; ist sie leer, wird neu gemischt
let pauseLast = null;
let pauseFails = 0;         // fehlen alle Dateien, nicht endlos weiterprobieren
let pauseFadeTimer = 0;
const pauseCfg = () => CFG.PAUSE_MUSIC;

function nextPauseSong() {
  const list = pauseCfg()?.files || [];
  if (!list.length || pauseFails >= list.length) return null;
  if (!pauseQueue.length) {
    pauseQueue = [...list];
    for (let i = pauseQueue.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pauseQueue[i], pauseQueue[j]] = [pauseQueue[j], pauseQueue[i]];
    }
    // nicht zweimal hintereinander derselbe Song
    if (pauseQueue.length > 1 && pauseQueue[0] === pauseLast) pauseQueue.push(pauseQueue.shift());
  }
  pauseLast = pauseQueue.shift();
  const a = new Audio(encodeURI(pauseLast));
  a.preload = 'auto';
  a.volume = 0;
  a.addEventListener('playing', () => { pauseFails = 0; });
  a.addEventListener('ended', () => { if (pauseAudio === a) { pauseAudio = null; applyPause(); } });
  a.addEventListener('error', () => { if (pauseAudio === a) { pauseFails++; pauseAudio = null; applyPause(); } });
  return a;
}

function applyPause() {
  const on = pauseWanted && !musicMuted && !anthem && !opener;
  if (on) {
    if (!pauseAudio) pauseAudio = nextPauseSong();
    const a = pauseAudio;
    if (!a) return;
    if (a.paused) a.play().catch(() => {});   // klappt erst nach „Ton an“
    fadeEl(a, pauseCfg()?.volume ?? 0.4, 1500);
  } else if (pauseAudio && !pauseAudio.paused) {
    const a = pauseAudio;
    fadeEl(a, 0, 1800, () => a.pause());
  }
}

function fadeEl(a, target, ms, done) {
  clearInterval(pauseFadeTimer);
  const start = a.volume;
  const t0 = performance.now();
  pauseFadeTimer = setInterval(() => {
    const k = Math.min(1, (performance.now() - t0) / ms);
    a.volume = start + (target - start) * k;
    if (k >= 1) { clearInterval(pauseFadeTimer); done?.(); }
  }, 50);
}

/** Pausenmusik an/aus (TV-Hauptseite mit dem Spielstand). */
export function pauseMusic(on) {
  if (!on && !pauseWanted) return;
  pauseWanted = on;              // bei „an“ jedes Mal neu versuchen (Ton evtl. gerade erst freigegeben)
  applyPause();
}

/** Startseiten-Musik an/aus (z. B. je nach sichtbarer Ebene). */
export function lobbyMusic(on) { musicWanted = on; applyMusic(); }
/** Musik stumm schalten/wieder an; liefert den neuen Zustand (true = stumm). */
export function toggleMusicMute() { musicMuted = !musicMuted; if (musicMuted) stopAnthem(); applyMusic(); return musicMuted; }
export const hasMusic = () => !!LOBBY_MUSIC?.file;

/* ---------- Platzhalter-Klänge ---------- */
function tone(freq, dur, { type = 'sine', gain = 0.2, when = 0, slideTo = null } = {}) {
  const t0 = ctx.currentTime + when;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(ctx.destination);
  o.start(t0);
  o.stop(t0 + dur + 0.05);
}

/* ---------- Show-Effekte (selbst erzeugt, ohne Audiodateien) ---------- */
let noiseBuf = null;
function noise() {
  if (!noiseBuf) {
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  src.loop = true;
  return src;
}
/** Rauschen durch einen Filter, dessen Frequenz von f0 nach f1 gleitet (Whoosh, Riser). */
function sweep({ dur, f0, f1, q = 1.2, gain = 0.3, when = 0, type = 'bandpass', attack = 0.4 }) {
  const t0 = ctx.currentTime + when;
  const src = noise();
  const f = ctx.createBiquadFilter();
  const g = ctx.createGain();
  f.type = type; f.Q.value = q;
  f.frequency.setValueAtTime(f0, t0);
  f.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + dur * attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(f).connect(g).connect(ctx.destination);
  src.start(t0, Math.random());
  src.stop(t0 + dur + 0.05);
}
/** Kurzer Rauschschlag (Snare / Becken). */
function hit({ when = 0, dur = 0.12, gain = 0.25, freq = 1800, type = 'highpass' }) {
  const t0 = ctx.currentTime + when;
  const src = noise();
  const f = ctx.createBiquadFilter();
  const g = ctx.createGain();
  f.type = type; f.frequency.value = freq;
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(f).connect(g).connect(ctx.destination);
  src.start(t0, Math.random());
  src.stop(t0 + dur + 0.02);
}

const synth = {
  // neue Frage / neues Bild fliegt ein
  whoosh: () => sweep({ dur: 0.55, f0: 300, f1: 4200, q: 1.6, gain: 0.32, attack: 0.55 }),
  // Spannung steigt (vor einem großen Auftritt)
  riser: () => {
    sweep({ dur: 1.3, f0: 200, f1: 7000, q: 2.5, gain: 0.22, attack: 0.95 });
    tone(220, 1.3, { type: 'sawtooth', gain: 0.05, slideTo: 880 });
  },
  // großer Auftritt: tiefer Schlag + Becken
  impact: () => {
    tone(110, 0.7, { type: 'sine', gain: 0.55, slideTo: 38 });
    tone(55, 0.9, { type: 'triangle', gain: 0.3 });
    hit({ dur: 1.2, gain: 0.22, freq: 5000 });
    hit({ dur: 0.18, gain: 0.3, freq: 900, type: 'lowpass' });
  },
  // Trommelwirbel (1,5 s, lauter werdend) mit Beckenschlag am Ende
  drumroll: () => {
    const n = 30;
    for (let i = 0; i < n; i++) hit({ when: i * 0.05, dur: 0.06, gain: 0.05 + 0.2 * (i / n), freq: 1500, type: 'bandpass' });
    hit({ when: n * 0.05, dur: 1.4, gain: 0.28, freq: 4500 });
    tone(90, 0.5, { type: 'sine', gain: 0.45, when: n * 0.05, slideTo: 45 });
  },
  // Glitzern (Punkte, Lösung)
  sparkle: () => [2093, 2637, 3136, 4186, 3520].forEach((f, i) => tone(f, 0.28, { type: 'sine', gain: 0.07, when: i * 0.06 })),
  // Münz-Ding beim Punktezählen
  coin: () => { tone(1319, 0.09, { type: 'square', gain: 0.06 }); tone(1976, 0.4, { type: 'square', gain: 0.06, when: 0.08 }); },
  tick: () => tone(2200, 0.035, { type: 'square', gain: 0.08 }),
  fanfare: () => {
    // kleine Show-Fanfare: C – E – G – C' (gehalten)
    [[523, 0], [659, 0.13], [784, 0.26]].forEach(([f, w]) => {
      tone(f, 0.16, { type: 'sawtooth', gain: 0.09, when: w });
      tone(f * 2, 0.16, { type: 'triangle', gain: 0.06, when: w });
    });
    tone(1047, 0.9, { type: 'sawtooth', gain: 0.1, when: 0.4 });
    tone(1319, 0.9, { type: 'triangle', gain: 0.07, when: 0.4 });
    tone(784, 0.9, { type: 'triangle', gain: 0.07, when: 0.4 });
  },
  buzz: () => {
    tone(180, 0.55, { type: 'sawtooth', gain: 0.18 });
    tone(186, 0.55, { type: 'square', gain: 0.08 });
  },
  correct: () => {
    tone(880, 0.14, { type: 'triangle', gain: 0.18 });
    tone(1320, 0.35, { type: 'triangle', gain: 0.18, when: 0.12 });
  },
  wrong: () => {
    tone(320, 0.25, { type: 'square', gain: 0.12, slideTo: 220 });
    tone(220, 0.45, { type: 'square', gain: 0.12, when: 0.24, slideTo: 140 });
  },
  join: () => {
    tone(1568, 0.25, { type: 'sine', gain: 0.12 });
    tone(2093, 0.4, { type: 'sine', gain: 0.1, when: 0.08 });
  },
  reveal: () => {
    tone(660, 0.12, { type: 'triangle', gain: 0.15 });
    tone(990, 0.4, { type: 'triangle', gain: 0.15, when: 0.1 });
  },
  zeit: () => tone(196, 0.9, { type: 'sawtooth', gain: 0.16 }),
  tusch: () => {
    tone(523, 0.12, { type: 'sawtooth', gain: 0.09 });
    tone(784, 0.6, { type: 'sawtooth', gain: 0.1, when: 0.12 });
    tone(1047, 0.6, { type: 'triangle', gain: 0.08, when: 0.12 });
  },
  pop: () => tone(900, 0.06, { type: 'sine', gain: 0.12, slideTo: 300 }),
};

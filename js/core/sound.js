/* =====================================================================
   Wild Xmas – Sound
   ---------------------------------------------------------------------
   play('fanfare') spielt die in js/config.js hinterlegte Datei.
   Ist dort keine Datei eingetragen, erzeugt der Browser einen
   Platzhalter-Klang (WebAudio) – ganz ohne fremde Audiodateien.

   Browser spielen Ton erst nach einer Benutzeraktion ab. Deshalb ruft
   die TV-Ansicht unlockAudio() beim Klick auf „Ton an“ auf.
   ===================================================================== */

import { SOUND_FILES, LOBBY_MUSIC, CEREMONY_MUSIC } from '../config.js';

let ctx = null;
const files = {};

// Eigene Sounddateien vorladen
for (const [name, path] of Object.entries(SOUND_FILES)) {
  if (path) {
    const a = new Audio(encodeURI(path));
    a.preload = 'auto';
    files[name] = a;
  }
}

/** Audio freischalten (muss in einem Klick/Tipp passieren). */
export function unlockAudio() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) ctx = new AC();
  }
  if (ctx && ctx.state === 'suspended') ctx.resume();
  // auch HTML-Audio „anwärmen“
  for (const a of Object.values(files)) { a.muted = true; a.play().then(() => { a.pause(); a.currentTime = 0; a.muted = false; }).catch(() => {}); }
  if (musicWanted) applyMusic();
}

export const audioReady = () => !!ctx && ctx.state === 'running';
/** Der gemeinsame AudioContext (erst nach unlockAudio vorhanden) – z. B. fürs Musikspiel. */
export const audioContext = () => ctx;

/** Sound abspielen. */
export function play(name) {
  const f = files[name];
  if (f) {
    const a = f.cloneNode();
    a.play().catch(() => {});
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

function applyMusic() {
  if (!LOBBY_MUSIC?.file) return;
  if (!music) {
    music = new Audio(encodeURI(LOBBY_MUSIC.file));
    music.loop = true;
    music.preload = 'auto';
    music.volume = 0;
  }
  if (musicWanted && !musicMuted && !anthem) {
    if (music.paused) music.play().catch(() => {});   // klappt erst nach „Ton an“
    fadeTo(LOBBY_MUSIC.volume ?? 0.5, 1500);
  } else if (!music.paused) {
    fadeTo(0, 1800, () => music.pause());
  }
}

/* ---------- Siegerhymne (Siegerehrung) ---------- */
let anthem = null;

/** Hymne einmal abspielen; die Startseiten-Musik pausiert solange. Fallback: Fanfare. */
export function playAnthem() {
  if (anthem) return;
  if (!CEREMONY_MUSIC?.file || musicMuted) { play('fanfare'); return; }
  const a = new Audio(encodeURI(CEREMONY_MUSIC.file));
  a.volume = CEREMONY_MUSIC.volume ?? 0.9;
  anthem = a;
  applyMusic();                       // Hintergrundmusik ausblenden
  const done = () => { if (anthem === a) { anthem = null; applyMusic(); } };
  a.addEventListener('ended', done);
  a.addEventListener('error', () => { done(); play('fanfare'); });
  a.play().catch(() => { done(); play('fanfare'); });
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

const synth = {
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
};

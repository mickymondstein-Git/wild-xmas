/* =====================================================================
   Refrain-Spiel – Audio-Werkzeuge (ohne Abhängigkeiten)
   ---------------------------------------------------------------------
   • mp3Frames / mp3Slice   MP3 bildgenau zerschneiden (keine Neukodierung,
                            volle Qualität, kleine Datei)
   • readTags               Titel/Interpret aus dem ID3-Tag
   • wavClip                Fallback für andere Formate: WAV, mono, 22 kHz
   • alignOffset            exakten Versatz eines Ausschnitts im Original finden
   • demoSong               synthetisches Testlied (kein Urheberrecht nötig)
   • toDataUrl / decode     Hilfen
   ===================================================================== */

const BR1 = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320];
const BR2 = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160];
const SR = [44100, 48000, 32000];

function id3Size(b) {
  if (b[0] !== 0x49 || b[1] !== 0x44 || b[2] !== 0x33) return 0;
  const size = ((b[6] & 0x7f) << 21) | ((b[7] & 0x7f) << 14) | ((b[8] & 0x7f) << 7) | (b[9] & 0x7f);
  return 10 + size + (b[5] & 0x10 ? 10 : 0);
}

function frameHeader(b, p) {
  if (b[p] !== 0xff || (b[p + 1] & 0xe0) !== 0xe0) return null;
  const ver = (b[p + 1] >> 3) & 3;          // 3 = MPEG1, 2 = MPEG2, 0 = MPEG2.5
  const layer = (b[p + 1] >> 1) & 3;        // 1 = Layer III
  const bri = b[p + 2] >> 4;
  const sri = (b[p + 2] >> 2) & 3;
  if (ver === 1 || layer !== 1 || bri === 0 || bri === 15 || sri === 3) return null;
  const mpeg1 = ver === 3;
  const sr = SR[sri] / (mpeg1 ? 1 : ver === 2 ? 2 : 4);
  const br = (mpeg1 ? BR1 : BR2)[bri];
  const pad = (b[p + 2] >> 1) & 1;
  const len = Math.floor(((mpeg1 ? 144 : 72) * br * 1000) / sr) + pad;
  return { sr, len, samples: mpeg1 ? 1152 : 576 };
}

/** Alle MP3-Frames: [{ pos, len, t }] (t = Startzeit in s). Leer, wenn keine MP3. */
export function mp3Frames(bytes) {
  const frames = [];
  let p = id3Size(bytes);
  let t = 0;
  let sr = 0;
  while (p + 4 <= bytes.length) {
    const h = frameHeader(bytes, p);
    // Neuer Sync nur gültig, wenn auch der nächste Frame passt (sonst Zufallstreffer in den Daten)
    if (!h || (sr && h.sr !== sr) || (!frames.length && !frameHeader(bytes, p + h.len) && p + h.len < bytes.length)) { p++; continue; }
    sr = h.sr;
    frames.push({ pos: p, len: h.len, t });
    t += h.samples / h.sr;
    p += h.len;
  }
  return frames.length > 10 ? frames : [];
}

/** Ausschnitt [from, to] (s) als MP3-Bytes. start = tatsächliche Startzeit des ersten Frames. */
export function mp3Slice(bytes, frames, from, to) {
  let a = frames.findIndex((f) => f.t >= from);
  if (a < 0) a = frames.length - 1;
  a = Math.max(0, a - 1);                      // ein Frame früher (Bit-Reservoir)
  let b = frames.findIndex((f) => f.t > to);
  if (b < 0) b = frames.length;
  const first = frames[a];
  const last = frames[b - 1];
  return { bytes: bytes.slice(first.pos, last.pos + last.len), start: first.t };
}

/** ID3v2-Tag lesen: { titel, interpret } (leer, wenn nicht vorhanden). */
export function readTags(bytes) {
  const out = {};
  if (bytes[0] !== 0x49 || bytes[1] !== 0x44 || bytes[2] !== 0x33) return out;
  const v = bytes[3];
  const end = id3Size(bytes);
  let p = 10;
  const txt = (s, e) => {
    const enc = bytes[s];
    const d = bytes.subarray(s + 1, e);
    try {
      if (enc === 0) return new TextDecoder('latin1').decode(d);
      if (enc === 1) return new TextDecoder('utf-16').decode(d);
      if (enc === 2) return new TextDecoder('utf-16be').decode(d);
      return new TextDecoder('utf-8').decode(d);
    } catch { return ''; }
  };
  // ID3v2.2 (ältere iTunes-Dateien): 3-Zeichen-Kennungen, 6 Byte Kopf
  const v22 = v === 2;
  if (v22) {
    while (p + 6 < end) {
      const id = String.fromCharCode(bytes[p], bytes[p + 1], bytes[p + 2]);
      if (!/^[A-Z0-9]{3}$/.test(id)) break;
      const size = (bytes[p + 3] << 16) | (bytes[p + 4] << 8) | bytes[p + 5];
      if (id === 'TT2') out.titel = txt(p + 6, p + 6 + size);
      if (id === 'TP1') out.interpret = txt(p + 6, p + 6 + size);
      p += 6 + size;
    }
  }
  while (!v22 && v >= 3 && p + 10 < end) {
    const id = String.fromCharCode(bytes[p], bytes[p + 1], bytes[p + 2], bytes[p + 3]);
    // manche Programme schreiben 2.2-Kennungen mit Null aufgefüllt („TT2\0“)
    if (!/^[A-Z0-9]{3}[A-Z0-9\0]$/.test(id)) break;
    const size = v >= 4
      ? ((bytes[p + 4] & 0x7f) << 21) | ((bytes[p + 5] & 0x7f) << 14) | ((bytes[p + 6] & 0x7f) << 7) | (bytes[p + 7] & 0x7f)
      : (bytes[p + 4] << 24) | (bytes[p + 5] << 16) | (bytes[p + 6] << 8) | bytes[p + 7];
    if (id === 'TIT2' || id === 'TT2\0') out.titel = txt(p + 10, p + 10 + size);
    if (id === 'TPE1' || id === 'TP1\0') out.interpret = txt(p + 10, p + 10 + size);
    p += 10 + size;
  }
  for (const k of Object.keys(out)) out[k] = out[k].replace(/\0/g, '').trim();
  return out;
}

/** Fallback: Ausschnitt als WAV (mono, 22 050 Hz, 16 Bit). */
export async function wavClip(buffer, from, to) {
  const rate = 22050;
  const len = Math.ceil((to - from) * rate);
  const oc = new OfflineAudioContext(1, len, rate);
  const src = oc.createBufferSource();
  src.buffer = buffer;
  src.connect(oc.destination);
  src.start(0, from, to - from);
  const out = (await oc.startRendering()).getChannelData(0);
  const data = new DataView(new ArrayBuffer(44 + out.length * 2));
  const str = (o, s) => [...s].forEach((c, i) => data.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF'); data.setUint32(4, 36 + out.length * 2, true); str(8, 'WAVE');
  str(12, 'fmt '); data.setUint32(16, 16, true); data.setUint16(20, 1, true); data.setUint16(22, 1, true);
  data.setUint32(24, rate, true); data.setUint32(28, rate * 2, true); data.setUint16(32, 2, true); data.setUint16(34, 16, true);
  str(36, 'data'); data.setUint32(40, out.length * 2, true);
  for (let i = 0; i < out.length; i++) data.setInt16(44 + i * 2, Math.max(-1, Math.min(1, out[i])) * 0x7fff, true);
  return new Uint8Array(data.buffer);
}

const mono = (buf) => {
  const a = buf.getChannelData(0);
  if (buf.numberOfChannels < 2) return a;
  const b = buf.getChannelData(1);
  const m = new Float32Array(a.length);
  for (let i = 0; i < a.length; i++) m[i] = (a[i] + b[i]) / 2;
  return m;
};

/**
 * Wo genau beginnt der dekodierte Ausschnitt im dekodierten Original?
 * guess = geschätzte Startzeit (s). Sucht ±0,2 s per Kreuzkorrelation.
 */
export function alignOffset(full, clip, guess) {
  const sr = full.sampleRate;
  const F = mono(full);
  const C = mono(clip);
  const at = Math.min(Math.floor(2 * sr), Math.floor(C.length / 3));
  const N = Math.min(8192, C.length - at);
  const range = Math.floor(0.2 * sr);
  const base = Math.round(guess * sr) + at;
  let bestLag = 0;
  let best = -Infinity;
  for (let lag = -range; lag <= range; lag += 2) {
    const s = base + lag;
    if (s < 0 || s + N > F.length) continue;
    let dot = 0, en = 0;
    for (let i = 0; i < N; i += 2) { const f = F[s + i]; dot += f * C[at + i]; en += f * f; }
    const score = dot / Math.sqrt(en + 1e-9);
    if (score > best) { best = score; bestLag = lag; }
  }
  // fein nachjustieren (±2 Samples, volle Auflösung)
  let fine = bestLag;
  for (let lag = bestLag - 2; lag <= bestLag + 2; lag++) {
    const s = base + lag;
    if (s < 0 || s + N > F.length) continue;
    let dot = 0, en = 0;
    for (let i = 0; i < N; i++) { const f = F[s + i]; dot += f * C[at + i]; en += f * f; }
    const score = dot / Math.sqrt(en + 1e-9);
    if (score > best) { best = score; fine = lag; }
  }
  return guess + fine / sr;
}

export const toDataUrl = (bytes, type) => new Promise((res, rej) => {
  const r = new FileReader();
  r.onload = () => res(r.result);
  r.onerror = () => rej(r.error);
  r.readAsDataURL(new Blob([bytes], { type }));
});

/** Data-URL oder ArrayBuffer → AudioBuffer */
export async function decode(ac, src) {
  const ab = typeof src === 'string' ? await (await fetch(src)).arrayBuffer() : src.slice(0);
  return ac.decodeAudioData(ab);
}

/**
 * Synthetisches Testlied: Strophe (ruhig) → Refrain (hell, laut, Glocke).
 * Gleiche Länge/Marken wie in beispiel.json angegeben.
 */
export function demoSong(ac, { dauer = 26, refrain = 16, demo = 1 } = {}) {
  const sr = 22050;
  const buf = ac.createBuffer(1, Math.ceil(dauer * sr), sr);
  const d = buf.getChannelData(0);
  const bpm = [112, 124, 100, 132][(demo - 1) % 4];
  const beat = 60 / bpm;
  const key = [220, 196, 247, 233][(demo - 1) % 4];
  const verse = [0, 3, 5, 3, 7, 5, 3, 0];
  const chorus = [12, 12, 15, 17, 15, 12, 10, 12];
  const semi = (n) => key * 2 ** (n / 12);
  let seed = demo * 99991;
  const noise = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
  for (let i = 0; i < d.length; i++) {
    const t = i / sr;
    const inChorus = t >= refrain;
    const b = t / beat;
    const bt = (b % 1) * beat;                 // Zeit seit letztem Schlag
    let v = Math.sin(2 * Math.PI * 55 * bt * (1 + 2 * Math.exp(-bt * 30))) * Math.exp(-bt * 9) * 0.5; // Kick
    const et = ((b * 2) % 1) * beat / 2;
    v += noise() * Math.exp(-et * 60) * (inChorus ? 0.18 : 0.08);  // Hi-Hat
    const step = Math.floor(b / 2) % 8;
    const nt = (b / 2 % 1) * beat * 2;
    const f = semi((inChorus ? chorus : verse)[step]);
    const env = Math.exp(-nt * (inChorus ? 1.2 : 2.5));
    v += (Math.sin(2 * Math.PI * f * t) + (inChorus ? 0.5 * Math.sign(Math.sin(2 * Math.PI * f * 2 * t)) : 0)) * env * (inChorus ? 0.28 : 0.16);
    v += Math.sin(2 * Math.PI * semi(-12 + (inChorus ? 5 : 0)) * t) * 0.12;   // Bass
    if (inChorus && t - refrain < 1.5) v += Math.sin(2 * Math.PI * 1760 * t) * Math.exp(-(t - refrain) * 3) * 0.3; // Glocke
    d[i] = Math.tanh(v);
  }
  return buf;
}

/** Abweichung lesbar: -420 → „0,42 s zu früh“ */
export function fmtDiff(ms) {
  if (ms == null) return 'kein Buzz';
  const s = (Math.abs(ms) / 1000).toFixed(2).replace('.', ',');
  if (Math.abs(ms) < 50) return `${s} s – Volltreffer!`;
  return `${s} s zu ${ms < 0 ? 'früh' : 'spät'}`;
}

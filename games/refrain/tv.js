/* =====================================================================
   Mind the Gap – TV
   Spielt den Song exakt zum festgelegten Serverzeitpunkt, macht ihn an
   der Marke stumm und zeigt bei der Auflösung die Zeitleiste:
   🔇 stumm  ·  🔔 gedrückt  ·  🎶 Refrain.
   ===================================================================== */

import { audioContext, audioReady } from '../../js/core/sound.js';
import { syncClock, serverNow } from '../../js/core/clock.js';
import { decode, demoSong, fmtDiff } from './audio.js';

export default function mount(el, ctx) {
  const { esc, patch } = ctx.ui;
  const { play } = ctx.sound;
  syncClock(ctx.api);

  el.innerHTML = `
    <div class="rf-tv">
      <div class="rf-top"><span class="label rf-round"></span><span class="label rf-state"></span></div>
      <div class="rf-main"><div class="rf-head"></div><div class="rf-msg"></div></div>
      <div class="rf-eqwrap"><canvas class="rf-eq" width="1400" height="190"></canvas></div>
      <div class="rf-line" hidden>
        <div class="rf-line-track"><div class="rf-line-fill"></div><div class="rf-line-head"></div></div>
        <div class="rf-line-marks"></div>
      </div>
      <div class="rf-table"></div>
      <div class="rf-point" hidden></div>
      <div class="rf-sound" hidden>🔈 Der Ton ist noch aus – bitte einmal auf den Fernseher klicken.</div>
    </div>`;
  const $ = (s) => el.querySelector(s);
  const canvas = $('.rf-eq');
  const c2d = canvas.getContext('2d');

  let g = null;
  let media = null;
  let analyser = null;
  let cur = null;                 // laufende Wiedergabe { src, gain }
  let playedId = null;            // für welchen playId schon geplant wurde
  let revealedAt = null;
  let line = null;                // Zeitleiste { from, until, start, marks }
  let prev = null;
  let pointShown = null;          // „Dieser Punkt geht an …“ – schon gezeigt für Runde …
  let pointTimers = [];
  const buffers = new Map();      // i → Promise<AudioBuffer>

  /* ---------------- Audio ---------------- */
  function graph() {
    const A = audioContext();
    if (!A) return null;
    if (!analyser || analyser.context !== A) {
      analyser = A.createAnalyser();
      analyser.fftSize = 512;
      analyser.smoothingTimeConstant = 0.7;
      analyser.connect(A.destination);
    }
    return A;
  }

  function bufferFor(m) {
    const A = graph();
    if (!A || !m) return null;
    const k = `${m.i}`;
    if (!buffers.has(k)) {
      buffers.set(k, m.demo ? Promise.resolve(demoSong(A, m)) : decode(A, m.audio));
      buffers.get(k).catch(() => buffers.delete(k));
    }
    return buffers.get(k);
  }

  function stop() {
    if (!cur) return;
    try { cur.src.stop(); } catch { /* schon aus */ }
    cur = null;
  }

  /**
   * Abspielen so, dass Ausschnitt-Sekunde `from` zur Serverzeit startServer
   * aus dem Lautsprecher kommt. muteAt: ab hier stumm (s im Ausschnitt).
   */
  function schedule(buf, startServer, from, until, muteAt = null) {
    stop();
    const A = graph();
    if (!A) return;
    const lat = A.outputLatency || A.baseLatency || 0;
    let when = A.currentTime + (startServer - serverNow()) / 1000 - lat;
    let off = from;
    const min = A.currentTime + 0.03;
    if (when < min) { off += min - when; when = min; }      // zu spät dran → mitten hinein, Takt bleibt
    if (off >= until) return;
    const src = A.createBufferSource();
    src.buffer = buf;
    const gain = A.createGain();
    src.connect(gain).connect(analyser);
    const end = when + (until - off);
    gain.gain.setValueAtTime(off > from + 0.05 ? 0 : 1, when);
    if (off > from + 0.05) gain.gain.linearRampToValueAtTime(1, when + 0.08);
    if (muteAt != null) {
      if (muteAt <= off) gain.gain.setValueAtTime(0, when);
      else {
        const tm = when + (muteAt - off);
        gain.gain.setValueAtTime(1, tm - 0.015);
        gain.gain.linearRampToValueAtTime(0, tm);
      }
    } else {
      gain.gain.setValueAtTime(1, Math.max(when, end - 1.5));
      gain.gain.linearRampToValueAtTime(0, end);
    }
    src.start(when, off);
    src.stop(end + 0.05);
    cur = { src, gain };
    src.onended = () => { if (cur?.src === src) cur = null; };
  }

  async function startPlaying() {
    if (!g || g.step !== 'playing' || playedId === g.playId) return;
    if (!media || media.i !== g.song?.i) return;          // Musik noch nicht da
    const buf = await bufferFor(media);
    if (!buf || g.step !== 'playing' || playedId === g.playId) return;
    playedId = g.playId;
    schedule(buf, g.startAt, 0, g.song.dauer || buf.duration, g.song.stumm);
  }

  async function startReveal() {
    const r = g?.reveal;
    if (!r || revealedAt === r.at || !media) return;
    revealedAt = r.at;
    const buf = await bufferFor(media);
    if (!buf) return;
    const from = Math.max(0, r.stumm - 2.5);
    const tap = r.diff == null ? null : r.refrain + r.diff / 1000;
    const until = Math.min(buf.duration, Math.max(r.refrain, tap ?? 0) + 6);
    const start = serverNow() + 1200;          // kurz Luft holen, dann Wiederholung
    line = { from, until, start, stumm: r.stumm, refrain: r.refrain, tap, hitTap: false, hitRef: false };
    buildLine();
    schedule(buf, start, from, until);
  }

  /* ---------------- Zeitleiste ---------------- */
  function buildLine() {
    const L = line;
    const pct = (t) => `${Math.max(0, Math.min(100, ((t - L.from) / (L.until - L.from)) * 100))}%`;
    const p = ctx.player(g.reveal.uid);
    $('.rf-line').hidden = false;
    $('.rf-line-marks').innerHTML = `
      <span class="rf-mark is-mute" style="left:${pct(L.stumm)}">🔇<b>stumm</b></span>
      <span class="rf-mark is-ref" style="left:${pct(L.refrain)}">🎶<b>Refrain</b></span>
      ${L.tap != null ? `<span class="rf-mark is-tap ${L.tap < L.from || L.tap > L.until ? 'is-out' : ''}" style="left:${pct(L.tap)}">
        ${ctx.face(g.reveal.uid, null, 'rf-mark-face')}<b>${esc(p?.name || '')}</b></span>` : ''}`;
  }

  function tickLine() {
    if (!line || $('.rf-line').hidden) return;
    const pos = line.from + (serverNow() - line.start) / 1000;
    const k = Math.max(0, Math.min(1, (pos - line.from) / (line.until - line.from)));
    $('.rf-line-fill').style.width = `${k * 100}%`;
    $('.rf-line-head').style.left = `${k * 100}%`;
    if (line.tap != null && !line.hitTap && pos >= line.tap) { line.hitTap = true; el.querySelector('.rf-mark.is-tap')?.classList.add('is-hit'); }
    if (!line.hitRef && pos >= line.refrain) { line.hitRef = true; el.querySelector('.rf-mark.is-ref')?.classList.add('is-hit'); }
  }

  /* ---------------- Equalizer ---------------- */
  const bins = new Uint8Array(256);
  function drawEq() {
    const W = canvas.width, H = canvas.height;
    c2d.clearRect(0, 0, W, H);
    const n = 48;
    if (analyser && cur) analyser.getByteFrequencyData(bins); else bins.fill(0);
    const bw = W / n;
    for (let i = 0; i < n; i++) {
      const v = bins[Math.min(255, Math.round(1.5 * 1.105 ** i))] / 255;   // logarithmisch: Bässe links, Höhen rechts
      const h = Math.max(6, v * H);
      const grad = c2d.createLinearGradient(0, H - h, 0, H);
      grad.addColorStop(0, '#ffe7a3');
      grad.addColorStop(1, '#c8891f');
      c2d.fillStyle = grad;
      c2d.fillRect(i * bw + bw * 0.18, H - h, bw * 0.64, h);
    }
  }

  let raf = 0;
  const loop = () => { drawEq(); tickLine(); raf = requestAnimationFrame(loop); };
  raf = requestAnimationFrame(loop);
  const soundTimer = setInterval(() => { $('.rf-sound').hidden = audioReady(); startPlaying(); }, 500);

  /* ---------------- Daten ---------------- */
  const offMedia = ctx.api.on(`rooms/${ctx.roomId}/gameMedia`, (m) => {
    media = m;
    if (m) bufferFor(m);          // schon mal dekodieren
    startPlaying();
    startReveal();
  });

  /** Große Einblendung: Wer bekommt den Punkt dieses Duells? */
  function showPoint(teamIds) {
    pointTimers.forEach(clearTimeout);
    const box = $('.rf-point');
    const both = teamIds.length > 1;
    const color = both ? '#f5c042' : ctx.teamColor(teamIds[0]);
    pointTimers = [
      setTimeout(() => {
        box.innerHTML = `<div class="rf-point-card" style="--team:${color}">
          <div class="label rf-point-kicker">Dieser Punkt geht an …</div>
          <div class="script rf-point-name">${both ? 'beide Teams!' : `${esc(ctx.team(teamIds[0])?.name || '')}!`}</div>
          <div class="label rf-point-plus">+1 Punkt</div></div>`;
        box.hidden = false;
        play('fanfare');
        ctx.moderator?.react('jubel', 3500);
      }, 4800),                                    // erst die Zeitleiste der Auflösung zu Ende laufen lassen
      setTimeout(() => { box.hidden = true; }, 4800 + 5000),
    ];
  }

  function render() {
    const mod = ctx.moderator;
    const turnP = g.turn ? ctx.player(g.turn.uid) : null;
    const tap = g.turn ? g.inputs?.[g.turn.uid] : null;
    const tapped = g.step === 'playing' && tap?.tap && tap.playId === g.playId;

    // ---- Reaktionen nur bei echten Wechseln ----
    if (prev) {
      if (g.step === 'choose' && prev.step !== 'choose') { mod?.release(); mod?.react('ansage', 2600); syncClock(ctx.api); }
      if (g.step === 'playing' && prev.playId !== g.playId) { mod?.release(); mod?.hold('spannung'); }
      if (tapped && !prev.tapped) play('buzz');
      if (g.step === 'revealed' && g.reveal && prev.revealAt !== g.reveal.at) {
        mod?.release();
        const d = g.reveal.diff;
        setTimeout(() => ctx.moderator?.react(d != null && Math.abs(d) < 400 ? 'richtig' : 'falsch', 3500), 1500);
      }
    }
    // ---- Duell entschieden: „Dieser Punkt geht an …“ (nach der Zeitleiste) ----
    const wonBy = Object.keys(g.roundWin?.[g.round] || {});
    const winKey = wonBy.length ? `${g.round}:${wonBy.join(',')}` : null;
    if (winKey && winKey !== pointShown) {
      const fresh = prev && g.step === 'revealed';   // nicht nach dem Neuladen wiederholen
      pointShown = winKey;
      if (fresh) showPoint(wonBy);
    }
    if (!winKey && g.step !== 'revealed') { pointTimers.forEach(clearTimeout); $('.rf-point').hidden = true; }
    prev = { step: g.step, playId: g.playId, tapped, revealAt: g.reveal?.at };
    if (g.step !== 'playing' && g.step !== 'revealed') { stop(); line = null; }
    if (g.step !== 'revealed') $('.rf-line').hidden = true;

    patch($('.rf-round'), `Runde ${g.round || 1}`);

    // ---- Mitte ----
    const who = turnP ? `<span class="rf-who" style="--team:${ctx.teamColor(g.turn.teamId)}">
      <span class="rf-who-face">${ctx.face(g.turn.uid, null, 'rf-face')}</span><span class="rf-who-name">${esc(turnP.name)}</span></span>` : '';
    const songCard = g.song ? `<div class="rf-song"><div class="rf-song-t">${esc(g.song.titel)}</div><div class="rf-song-a">${esc(g.song.interpret || '')}</div></div>` : '';
    let head = '';
    let main = '';
    let state = '';
    if (g.step === 'idle') {
      main = '<div class="rf-idle">🚇</div><div class="rf-big">Gleich geht’s los …</div>';
    } else if (g.step === 'choose') {
      head = who;
      main = `<div class="rf-big">sucht sich einen Song aus …</div>
        <div class="rf-choices">${(g.choices || []).map((c) => `
          <div class="rf-choice"><b>${esc(c.titel)}</b><span>${esc(c.interpret)}</span></div>`).join('')}</div>`;
    } else if (g.step === 'loading' || g.step === 'ready') {
      head = who + songCard;
      main = '<div class="rf-big">Finger auf den Buzzer!</div>';
    } else if (g.step === 'playing') {
      const muted = serverNow() >= g.startAt + (g.song?.stumm || 0) * 1000;
      head = who + songCard;
      main = `<div class="rf-big ${muted ? 'is-muted' : ''}">${tapped ? '🔔 Gedrückt!' : muted ? '🔇 … und jetzt?' : serverNow() < g.startAt ? 'Gleich geht’s los …' : '🎧 Gut zuhören …'}</div>`;
      state = muted ? '' : '<span class="rf-live">● Läuft</span>';
    } else if (g.step === 'revealed' && g.reveal) {
      const d = g.reveal.diff;
      const cls = d == null ? 'is-none' : Math.abs(d) < 150 ? 'is-top' : Math.abs(d) < 600 ? 'is-ok' : 'is-off';
      head = who + songCard;
      main = `<div class="rf-diff ${cls}">${esc(fmtDiff(d))}</div>`;
    }
    patch($('.rf-head'), head);
    patch($('.rf-msg'), main);
    patch($('.rf-state'), state);
    $('.rf-eqwrap').classList.toggle('is-on', g.step === 'playing' || g.step === 'revealed');

    // ---- Rundentabelle ----
    const res = g.results?.[g.round] || {};
    const win = g.roundWin?.[g.round] || {};
    const teams = ctx.teams().filter((t) => !g.tiebreakTeams || g.tiebreakTeams[t.id]);
    patch($('.rf-table'), teams.map((t) => {
      const e = Object.entries(res).find(([, r]) => r.teamId === t.id);
      return `<div class="rf-chip ${win[t.id] ? 'is-win' : ''} ${e ? 'is-done' : ''}" style="--team:${ctx.teamColor(t.id)}">
        <span class="rf-dot"></span>${esc(t.name)}
        <b>${e ? `${esc(ctx.player(e[0])?.name || '')}: ${esc(fmtDiff(e[1].diff).replace(' – Volltreffer!', ' 🎯'))}` : '…'}</b>${win[t.id] ? ' 🏆' : ''}</div>`;
    }).join(''));

    startPlaying();
    if (g.step === 'revealed') startReveal();
  }

  const unsub = ctx.subscribe((s) => {
    g = s.game;
    if (g) render();
  });
  // Anzeige „… und jetzt?“ pünktlich zum Stummschalten
  const stateTimer = setInterval(() => { if (g?.step === 'playing') render(); }, 250);

  return () => {
    pointTimers.forEach(clearTimeout);
    unsub();
    offMedia();
    stop();
    cancelAnimationFrame(raf);
    clearInterval(soundTimer);
    clearInterval(stateTimer);
    ctx.moderator?.release();
  };
}

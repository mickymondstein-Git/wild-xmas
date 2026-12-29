/* =====================================================================
   Wild Xmas – TV-ANSICHT
   ---------------------------------------------------------------------
   Für alle sichtbar, 16:9. Alles wird auf einer festen Bühne von
   1920 × 1080 Pixeln gezeichnet und dann auf den Bildschirm skaliert –
   so sieht es auf Laptop und Fernseher gleich aus.
   Zeigt NIE Lösungen oder geheime Begriffe (die liegen gar nicht in
   den Daten, die der TV lesen darf).

   Aufruf:  tv.html?room=<id>   oder   tv.html (folgt dem aktiven Raum)
   ===================================================================== */

import { connect, isDemo } from '../fb.js';
import { START_IMAGE, LOBBY_PANEL, PLAYER_URL_LABEL, APP_NAME, THEME, THEME_ID } from '../config.js';
import { roomStore } from '../core/store.js';
import { $, esc, patch, params, showDemoBanner, face, baseUrl, applyTheme, toast } from '../core/ui.js';
import { sortedTeams, playerList, isOnline, teamColor } from '../core/teams.js';
import { totals, ranking, pointsFor, pointsText, isFinale, scoringOf } from '../core/scoring.js';
import { GAMES, getGame } from '../../games/registry.js';
import { planOf, nextPlanned, isFreeChoice, lastMatchOf, roundInfo } from '../core/plan.js';
import { makeCtx, mountGameView, ensureStyles } from '../core/games.js';
import { unlockAudio, audioReady, play, lobbyMusic, toggleMusicMute, hasMusic, playAnthem, stopAnthem } from '../core/sound.js';
// als Namensraum: fehlt die Funktion in einer noch zwischengespeicherten sound.js, bricht nichts
import * as soundExtra from '../core/sound.js';
import { keepAwake } from '../core/device.js';
import { bulbifyAll } from '../core/bulbs.js';
import { startSnow } from '../core/snow.js';
import { startSparks } from '../core/sparks.js';
import { initOwnMusic } from '../core/own-music.js';
import { startMidnight } from '../core/midnight.js';
import { createModerator } from '../core/moderator.js';
import { createIntro, CHAMP_SVG } from '../core/intro.js';
import { qrSvg } from '../core/qr.js';

const stage = $('#stage');

/* ---------- Bühne auf Bildschirmgröße skalieren ---------- */
function fitStage() {
  const s = Math.min(innerWidth / 1920, innerHeight / 1080);
  stage.style.transform = `translate(-50%, -50%) scale(${s})`;
}
addEventListener('resize', fitStage);
fitStage();

/* ---------- Grundgerüst der Bühne ---------- */
stage.innerHTML = `
  <div class="layer layer-wait"></div>
  <div class="layer layer-lobby"></div>
  <div class="layer layer-hub"></div>
  <div class="layer layer-game"></div>
  <div class="layer layer-end"></div>
  <div class="overlay"></div>`;
const L = {
  wait: $('.layer-wait', stage),
  lobby: $('.layer-lobby', stage),
  hub: $('.layer-hub', stage),
  game: $('.layer-game', stage),
  end: $('.layer-end', stage),
};
const overlay = $('.overlay', stage);

// Animierter Moderator: in der Lobby aus (er ist im Startbild),
// auf der Hauptseite steht er neben den Kacheln, im Spiel rechts neben dem Geschehen.
const mod = createModerator(stage);

let layerNow = 'wait';
let introMusic = false;      // nach dem Opener läuft die Hintergrundmusik weiter, bis die Ansicht wechselt
let openerOn = false;        // eigener Opener-Song läuft
soundExtra.prepareOpener?.();
function showLayer(name) {
  // wechselt die Ansicht (z. B. Spiel startet), endet die Musik nach dem Opener
  if (introMusic && name !== layerNow) introMusic = false;
  layerNow = name;
  for (const [k, el] of Object.entries(L)) el.classList.toggle('is-active', k === name);
  stage.classList.toggle('is-ending', name === 'end');    // Siegerehrung: Moderator links
  lobbyMusic(introMusic || name === 'lobby' || name === 'wait');   // Siegerehrung: nur Hymne + Song, danach still
  // Pause zwischen den Spielen (Hauptseite mit Spielstand): Songs der Poker-App
  soundExtra.pauseMusic?.(!introMusic && name === 'hub');
  mod.setMode(name === 'hub' ? 'stand' : name === 'game' || name === 'end' ? 'side' : 'off');
}

/* ---------- Bedienknöpfe (Ton, Vollbild) ---------- */
const controls = document.createElement('div');
controls.className = 'tv-controls';
controls.innerHTML = `
  <button class="btn btn-sm sound-btn">🔊 Ton an</button>
  ${hasMusic() ? '<button class="btn btn-sm btn-dark music-btn" title="Hintergrundmusik">🎵 Musik aus</button>' : ''}
  <button class="btn btn-sm btn-dark fs-btn" title="Vollbild">⛶ Vollbild</button>`;
document.body.append(controls);
$('.music-btn', controls)?.addEventListener('click', (e) => {
  const muted = toggleMusicMute();
  e.currentTarget.textContent = muted ? '🎵 Musik an' : '🎵 Musik aus';
});
// Eigene Lobby-Musik vom Laptop (bleibt nur in diesem Browser)
initOwnMusic(controls, { key: THEME_ID, setFile: (url) => soundExtra.setLobbyFile?.(url), toast });
const soundBtn = $('.sound-btn', controls);
const updateSoundBtn = () => { soundBtn.hidden = audioReady(); };
document.addEventListener('click', () => { unlockAudio(); setTimeout(updateSoundBtn, 100); });
$('.fs-btn', controls).addEventListener('click', () => {
  if (document.fullscreenElement) document.exitFullscreen();
  else document.documentElement.requestFullscreen?.().catch(() => {});
});
// Knöpfe ausblenden, wenn die Maus ruht
let idleTimer = 0;
const wake = () => {
  controls.classList.remove('is-idle');
  clearTimeout(idleTimer);
  idleTimer = setTimeout(() => { if (audioReady()) controls.classList.add('is-idle'); }, 3500);
};
addEventListener('mousemove', wake);
wake();

/* ---------- Vorhang & Opener ----------
   Beim Öffnen ist der Vorhang zu. „Los geht's!“ schaltet Vollbild und
   Ton ein, der Vorhang hebt sich → Anmeldebild mit Hintergrundmusik.
   Drückt die Moderation „🎬 Show starten!“ (meta.showAt), fällt der
   Vorhang, und der Opener läuft mit eigenem Song – inklusive aller Teams
   und Spieler als Wackelkopf-Figuren. Danach: Hauptseite, die
   Hintergrundmusik läuft dort weiter, bis die Ansicht wechselt.
   tv.html?opener spielt den Opener schon beim ersten Klick (zum Ausprobieren). */
const forceOpener = params().has('opener');
let seenShowAt;              // zuletzt gesehener Show-Start (undefined = Raum noch nicht geladen)
let seenOpenAt;              // zuletzt gesehenes „Abend starten“ (Vorhang auf)
let holdLobby = false;       // Vorhang fällt gerade → solange noch das Anmeldebild zeigen
const roomState = () => { try { return store?.state; } catch { return null; } };  // vor dem Verbinden noch nicht da
const intro = createIntro(stage, {
  data: () => {
    const st = roomState();
    const games = (st?.meta ? planOf(st) : GAMES.map((g) => ({ id: g.id })))
      .map((e) => getGame(e.id)).filter(Boolean).map((g) => ({ id: g.id, icon: g.icon, title: g.title }));
    const teams = sortedTeams(st?.teams).map((t) => ({
      name: t.name,
      color: teamColor(t),
      players: playerList(st.players, t.id).filter((p) => p.approved)
        .map((p) => ({ name: p.name, emoji: p.emoji, photo: st.photos?.[p.uid] || null })),
    }));
    return { games, teams };
  },
  forceShow: () => forceOpener,
  onUnlock: () => { unlockAudio(); setTimeout(updateSoundBtn, 100); },
  onCovered: () => { holdLobby = false; const st = roomState(); if (st?.loaded) render(st); },
  onShow: () => {
    if (soundExtra.playOpener?.()) openerOn = true;     // eigener, auf den Opener abgestimmter Song
    else { introMusic = true; lobbyMusic(true); }      // Notlösung: Hintergrundmusik
  },
  // Opener-Song endet mit dem Opener (beim Überspringen wird er ausgeblendet);
  // danach läuft die Hintergrundmusik weiter, bis die Ansicht wechselt.
  onDone: (wasShow) => {
    if (!wasShow) return;
    if (openerOn) { openerOn = false; soundExtra.stopOpener?.(); }
    introMusic = true;
    showLayer(layerNow);
  },
});

/* ---------- Start ---------- */
if (isDemo) showDemoBanner();
applyTheme('TV');
// Schnee (Weihnachten) oder Goldfunken mit Raketen (Silvester). Raketen nur auf Startbild und Hauptseite.
const fxCanvas = document.getElementById('snow');
const sparks = THEME.effect === 'funken'
  ? startSparks(fxCanvas, { rockets: () => (layerNow === 'lobby' || layerNow === 'hub') && ['open', 'done'].includes(intro.state) })
  : (startSnow(fxCanvas), null);
keepAwake();
L.wait.innerHTML = waitHtml('Verbinde …', '');
showLayer('wait');

const api = await connect();
let store = null;
let currentRoom = null;
if (THEME.midnight) {
  startMidnight(stage, {
    now: () => api.now(),
    meta: () => roomState()?.meta,
    clockEl: () => $('.hub-clock', L.hub),
    play,
    finale: (ms) => sparks?.finale(ms),
  });
}
let unsubStore = null;
let knownRevealed = null;   // aufgedeckte Kacheln – neue bekommen einen Tusch

const roomParam = params().get('room');
// erst nach dem Laden des ganzen Moduls öffnen (alle Variablen sind dann angelegt)
if (roomParam) setTimeout(() => openRoom(roomParam), 0);
else api.on('activeRoom', (id) => openRoom(id));

function openRoom(id) {
  if (id === currentRoom && store) return;
  unsubStore?.();
  store?.close();
  teardownGame();
  resetHub();
  knownRevealed = null;
  seenShowAt = undefined;
  seenOpenAt = undefined;
  currentRoom = id;
  if (!id) {
    L.wait.innerHTML = waitHtml('Gleich geht’s los!', 'Noch ist kein Spieleabend aktiv. Die Moderation legt ihn gerade an …');
    showLayer('wait');
    return;
  }
  store = roomStore(api, id);
  unsubStore = store.subscribe(render);
}

function waitHtml(title, text) {
  return `
    <div class="wait-box">
      <div class="script gold-text wait-title">${esc(APP_NAME)}</div>
      <div class="label wait-sub">Der schräge Spieleabend</div>
      <div class="panel wait-panel">
        <div class="wait-head">${esc(title)}</div>
        ${text ? `<p>${esc(text)}</p>` : ''}
      </div>
    </div>`;
}

/* =====================================================================
   Rendern je nach Ansicht
   ===================================================================== */
/* ---------- Zwei QR-Codes für die Gäste auf dem Vorhang ----------
   1. ins WLAN (rooms/{id}/meta/wlan: { name, pass } – pro Abend in der
   Datenbank, nicht im Code), 2. zur Anmeldung (Spieler-Seite, folgt dem
   aktiven Raum). Ohne WLAN-Daten erscheint nur der Anmelde-Code. */
function showWlan(s) {
  const w = s.meta?.wlan;
  const join = baseUrl();
  const sig = s.meta ? `${w?.name || ''}|${w?.pass || ''}|${join}` : '';
  const box = document.querySelector('.in-door-wlan');
  if (!box || box.dataset.sig === sig) return;   // Vorhang wird ggf. neu gebaut → Karte am Element merken
  box.dataset.sig = sig;
  if (!sig) { box.innerHTML = ''; return; }
  const q = (v) => String(v).replace(/([\\;,:"])/g, '\\$1');
  const codes = [];
  if (w?.name) codes.push({ label: 'Ins WLAN', icon: '📶', text: `WIFI:T:${w.pass ? 'WPA' : 'nopass'};S:${q(w.name)};${w.pass ? `P:${q(w.pass)};` : ''};` });
  codes.push({ label: 'Anmelden', icon: '🎮', text: join });
  box.innerHTML = `<div class="in-wlan">${codes.map((c, i) => `
      <div class="in-qr">
        <div class="in-wlan-qr"></div>
        <div class="in-qr-label">${codes.length > 1 ? `<span class="in-qr-num">${i + 1}</span>` : ''}${c.icon} ${c.label}</div>
      </div>`).join('')}
    </div>`;
  const slots = box.querySelectorAll('.in-wlan-qr');
  codes.forEach((c, i) => qrSvg(c.text)
    .then((svg) => { if (box.dataset.sig === sig) slots[i].innerHTML = svg; })
    .catch(() => slots[i].closest('.in-qr')?.remove()));
}

setInterval(() => { const st = roomState(); if (st?.loaded) showWlan(st); }, 1000);

function render(s) {
  if (!s.loaded) return;
  showWlan(s);
  if (!s.meta) {
    L.wait.innerHTML = waitHtml('Raum nicht gefunden', 'Bitte den TV-Link aus der Moderation verwenden.');
    showLayer('wait');
    return;
  }
  const view = s.meta.view || 'lobby';
  // „Show starten“ in der Moderation → Vorhang fällt, Opener läuft
  // „🎭 Abend starten“ → Vorhang auf. War der Abend beim Laden schon gestartet
  // (TV neu geladen), kommt kein Vorhang mehr – direkt weiter.
  const openAt = s.meta.openAt || 0;
  if (seenOpenAt === undefined) {
    seenOpenAt = openAt;
    if ((openAt || s.meta.showAt) && intro.state === 'closed' && !forceOpener) { intro.skip(); unlockAudio(); }
  } else if (openAt !== seenOpenAt) { seenOpenAt = openAt; if (openAt) intro.open(); }
  const showAt = s.meta.showAt || 0;
  if (seenShowAt === undefined) seenShowAt = showAt;
  else if (showAt !== seenShowAt) { seenShowAt = showAt; if (showAt && intro.show()) holdLobby = true; }
  // „Tataaa“, sobald die Moderation ein Spiel aufruft (Kachel wird aufgedeckt)
  const revealed = Object.keys(s.meta.revealed || {});
  if (knownRevealed && revealed.some((id) => !knownRevealed.has(id))) play('tusch');
  knownRevealed = new Set(revealed);
  if (view === 'ended') {
    showLayer('end');      // zuerst: Moduswechsel setzt die Moderator-Pose zurück
    renderEnd(s);
    renderOverlay(s, view);
    return;
  }
  if (endHeld) { endHeld = false; mod.release(); stopAnthem(); }
  lastView = view;
  renderLobby(s);
  renderHub(s);
  renderGame(s);
  showLayer(holdLobby ? 'lobby' : view === 'game' && s.game ? 'game' : view === 'hub' ? 'hub' : 'lobby');
  renderOverlay(s, view);
}

/* ---------------------------------------------------------------------
   LOBBY – Startbild + Team-Panel
   --------------------------------------------------------------------- */
let lobbyBuilt = false;
let knownPlayers = null;

function buildLobby() {
  const p = LOBBY_PANEL;
  const qc = THEME.qrCircle;      // leerer Kreis im Startbild → QR-Code der Spieler-Seite
  L.lobby.innerHTML = `
    <img class="lobby-img" src="${encodeURI(START_IMAGE)}" alt="${esc(THEME.startAlt)}">
    <div class="lobby-panel panel" style="left:${p.left}%;top:${p.top}%;width:${p.width}%;height:${p.height}%">
      <div class="lp-head">
        <span class="label lp-title gold-text">Die Teams</span>
        <span class="label lp-count"></span>
      </div>
      <div class="lp-teams"></div>
      <div class="lp-foot label"></div>
    </div>
    ${qc ? `<div class="lobby-qr" style="left:${qc.x}%;top:${qc.y}%;width:${qc.size}%"><div class="lobby-qr-code"></div><div class="label">Hier anmelden!</div></div>`
      : `<div class="lobby-url">📱 ${esc(PLAYER_URL_LABEL)}</div>`}`;
  if (qc) qrSvg(baseUrl()).then((svg) => { $('.lobby-qr-code', L.lobby).innerHTML = svg; })
    .catch(() => { $('.lobby-qr', L.lobby).textContent = PLAYER_URL_LABEL; });
  lobbyBuilt = true;
  // Schrift lädt evtl. erst nach dem ersten Rendern → dann noch einmal einpassen
  document.fonts?.ready.then(() => fitLobby($('.lp-teams', L.lobby)));
}

function renderLobby(s) {
  if (!lobbyBuilt) buildLobby();
  const teams = sortedTeams(s.teams);
  const players = playerList(s.players).filter((p) => p.approved);
  const noTeam = players.filter((p) => !p.teamId || !s.teams[p.teamId]);

  // Neue Spieler mit einem kleinen „Pling“ begrüßen
  const ids = new Set(players.map((p) => p.uid));
  let fresh = new Set();
  if (knownPlayers) {
    fresh = new Set([...ids].filter((x) => !knownPlayers.has(x)));
    if (fresh.size && s.meta.view === 'lobby') play('join');
  }
  knownPlayers = ids;

  const html = teams.map((t) => {
    const members = players.filter((p) => p.teamId === t.id);
    return `
      <div class="lp-team" style="--team:${teamColor(t)}">
        <div class="lp-team-name"><span class="team-swatch"></span><span>${esc(t.name)}</span></div>
        <div class="lp-members">
          ${members.map((p) => memberChip(p, s, fresh)).join('') || '<span class="lp-empty">noch frei …</span>'}
        </div>
      </div>`;
  }).join('') + (noTeam.length ? `
      <div class="lp-team lp-noteam">
        <div class="lp-team-name"><span>Noch ohne Team</span></div>
        <div class="lp-members">${noTeam.map((p) => memberChip(p, s, fresh)).join('')}</div>
      </div>` : '');

  const box = $('.lp-teams', L.lobby);
  box.classList.toggle('cols-1', teams.length <= 1);
  patch(box, html);
  fitLobby(box);
  patch($('.lp-count', L.lobby), `${players.length} ${players.length === 1 ? 'Spieler' : 'Spieler'}`);
  patch($('.lp-foot', L.lobby), s.meta.lobbyOpen
    ? '<div class="lp-go">Anmeldung läuft – gleich geht’s los …</div>'
    : '🔒 Lobby geschlossen – Nachzügler bitte bei der Moderation melden');
}

/** Namen-Chips so weit verkleinern, bis in jedem Teamkasten alle zu sehen sind. */
function fitLobby(box) {
  const overflows = () => [...box.querySelectorAll('.lp-team')].some((el) => el.scrollHeight > el.clientHeight + 1);
  let fit = 1;
  box.style.setProperty('--fit', fit);
  if (!box.offsetParent) return;          // Lobby gerade unsichtbar → beim nächsten Rendern
  while (fit > 0.5 && overflows()) {
    fit = Math.round((fit - 0.05) * 100) / 100;
    box.style.setProperty('--fit', fit);
  }
}

function memberChip(p, s, fresh) {
  const t = s.teams?.[p.teamId];
  return `<span class="chip ${isOnline(s.presence, p.uid) ? '' : 'is-offline'} ${fresh.has(p.uid) ? 'is-new' : ''}" style="--team:${teamColor(t)}">
    ${face(s.photos?.[p.uid], p.emoji, 'chip-emoji')}${esc(p.name)}</span>`;
}

/* ---------------------------------------------------------------------
   HAUPTSEITE – Kacheln in der Reihenfolge der Moderation, Punktestand
   Eine Kachel bleibt verdeckt („Spiel 3 · ?“), bis die Moderation das
   Spiel aufruft. Danach zeigt sie den Namen, nach der Wertung das Ergebnis.
   Bei freier Wahl (meta.freiwahl) stehen alle Namen sofort da, ohne Nummer;
   die Nummer kommt erst mit dem Spielen dazu.
   --------------------------------------------------------------------- */
let hubBuilt = false;

function buildHub() {
  L.hub.innerHTML = `
    <header class="hub-head">
      <div class="hub-title script gold-text">${esc(APP_NAME)}</div>
      <div class="hub-sub label">Der schräge Spieleabend</div>
      <div class="hub-clock label" hidden></div>
    </header>
    <section class="hub-tiles"></section>
    <footer class="scoreboard"></footer>`;
  GAMES.forEach(ensureStyles);
  hubBuilt = true;
}

function resetHub() {}

function renderHub(s) {
  if (!hubBuilt) buildHub();

  const plan = planOf(s);
  const free = isFreeChoice(s);
  const next = free ? null : nextPlanned(s);
  const tiles = plan.map((e, i) => {
    const g = getGame(e.id);
    const m = lastMatchOf(s, e.id);
    const running = s.game?.id === e.id;
    const no = !free ? i + 1 : m ? m.matchNo : running ? s.game.matchNo : null;
    const shown = free || !!s.meta?.revealed?.[e.id] || !!m || running;
    const wt = m ? s.teams?.[m.winnerTeamId] : null;
    const cls = [
      'tile', 'marquee',
      shown ? 'is-shown' : 'is-hidden',
      m ? 'is-played' : '',
      running || (!m && next?.id === e.id) ? 'is-picked' : '',
    ].join(' ');
    return `
      <article class="${cls}" ${wt ? `style="--team:${teamColor(wt)}"` : ''}>
        <div class="marquee-inner tile-inner">
          ${no ? `<div class="tile-no label">Spiel ${no}</div>` : ''}
          ${shown ? `
            <div class="tile-icon">${esc(g.icon)}</div>
            <div class="tile-title script gold-text ${g.title.length > 10 ? 'is-xlong' : g.title.length > 7 ? 'is-long' : ''}">${esc(g.title)}</div>` : `
            <div class="tile-icon tile-q">?</div>`}
          ${m ? `<div class="tile-badge tile-result label"><span class="team-swatch"></span>${esc(wt?.name || '')} <b>+${m.points}</b></div>`
            : running ? '<div class="tile-badge tile-live label">● läuft gerade</div>' : ''}
        </div>
      </article>`;
  }).join('');
  const tilesEl = $('.hub-tiles', L.hub);
  tilesEl.dataset.count = String(Math.min(plan.length, 9));
  tilesEl.classList.toggle('is-many', plan.length > 8);
  patch(tilesEl, tiles);
  bulbifyAll(tilesEl, { spacing: 30 });

  // Punktestand
  patch($('.scoreboard', L.hub), scoreboardHtml(s));
}

function scoreboardHtml(s) {
  const r = ranking(s);
  const leader = r[0]?.points > 0 ? r[0].points : null;
  return r.map((t) => `
    <div class="score-plaque ${leader !== null && t.points === leader ? 'is-leader' : ''}" style="--team:${teamColor(t)}">
      <span class="team-swatch"></span>
      <span class="sp-name">${esc(t.name)}</span>
      <span class="sp-points">${t.points}</span>
    </div>`).join('');
}


const rerender = () => store && render(store.state);

/* ---------------------------------------------------------------------
   SPIEL – Kopfzeile + Spielmodul
   --------------------------------------------------------------------- */
let gameBuilt = false;
let lastScoreSig = null;
let mountedKey = null;
let unmountGame = null;

function buildGame() {
  L.game.innerHTML = `
    <header class="game-bar">
      <div class="gb-title">
        <span class="gb-icon"></span>
        <div>
          <div class="label gb-no"></div>
          <div class="script gold-text gb-name"></div>
        </div>
      </div>
      <div class="gb-scores"></div>
    </header>
    <div class="tiebreak-banner label" hidden></div>
    <main class="game-main"></main>
    <div class="gs-slam" aria-hidden="true"></div>`;
  gameBuilt = true;
}

/* ---------- Show-Effekte für alle Spiele ---------- */
let slamTimer = 0;
/** Spielstart: Riser, dann knallt der Spieltitel mit Lichtblitz ins Bild. */
function slam(def, g, pts) {
  const el = $('.gs-slam', L.game);
  if (!el || !def) return;
  clearTimeout(slamTimer);
  el.innerHTML = `
    <div class="gs-flash"></div>
    <div class="gs-in">
      <div class="gs-rays"></div>
      <div class="gs-icon">${esc(def.icon || '🎲')}</div>
      <div class="label gs-no">Spiel ${g.matchNo || 1} · um ${esc(pointsText(pts))}</div>
      <div class="script gold-text gs-title">${esc(def.title)}</div>
    </div>`;
  el.classList.remove('is-on', 'is-out');
  void el.offsetWidth;
  el.classList.add('is-on');
  play('riser');
  setTimeout(() => play('impact'), 1050);
  slamTimer = setTimeout(() => {
    el.classList.add('is-out');
    slamTimer = setTimeout(() => { el.classList.remove('is-on', 'is-out'); el.innerHTML = ''; }, 700);
  }, 4200);
}

let lastScores = null;     // { key, scores } – für „+N“ an der Punktetafel
// Spiele mit Trommelwirbel vor der Auflösung: so lange bleiben die Punkte oben noch verdeckt
const SUSPENSE_MS = { 'poker-face': 2300 };
let holdTimer = 0;
/** Punkte gestiegen: Zahl springt, „+N“ steigt auf, Münz-Ding. */
function scorePops(g, shown) {
  const key = String(g.startedAt);
  const now = { ...(shown || {}) };
  const before = lastScores?.key === key ? lastScores.scores : null;
  lastScores = { key, scores: now };
  if (!before) return;
  let any = 0;
  for (const [tid, v] of Object.entries(now)) {
    const d = (Number(v) || 0) - (Number(before[tid]) || 0);
    if (d <= 0) continue;
    const box = L.game.querySelector(`.gb-team[data-team="${tid}"]`);
    if (!box) continue;
    box.classList.remove('is-pop');
    void box.offsetWidth;
    box.classList.add('is-pop');
    const plus = document.createElement('span');
    plus.className = 'gb-plus';
    plus.textContent = `+${d}`;
    box.append(plus);
    setTimeout(() => plus.remove(), 1700);
    any = Math.max(any, d);
  }
  if (any) {
    setTimeout(() => play('coin'), 180);
    if (any >= 3) setTimeout(() => play('sparkle'), 420);
  }
}

function teardownGame() {
  unmountGame?.();
  unmountGame = null;
  mountedKey = null;
}

function renderGame(s) {
  if (!gameBuilt) buildGame();
  const g = s.game;
  if (!g) { teardownGame(); return; }
  const def = getGame(g.id);
  const tot = totals(s);

  patch($('.gb-icon', L.game), esc(def?.icon || '🎲'));
  const ri = roundInfo(s);
  const roundTxt = ri && g.phase !== 'result' ? ` · Runde ${ri.finished && !ri.manual ? ri.planned : ri.current} von ${ri.planned}` : '';
  const pts = g.points ?? pointsFor(s, g.matchNo || 1, g.id);
  patch($('.gb-no', L.game), `Spiel ${g.matchNo || 1} · um ${pointsText(pts)}${isFinale(s, g.id) && scoringOf(s).finale ? ' · Finale' : ''}${roundTxt}`);
  patch($('.gb-name', L.game), esc(def?.title || g.id));

  // Frische Auflösung mit Trommelwirbel: Punkte erst danach zeigen (sonst verrät die Tafel alles)
  let shown = g.roundScores || {};
  const hold = SUSPENSE_MS[g.id];
  const since = g.reveal?.at ? api.now() - g.reveal.at : Infinity;
  if (hold && since < hold && lastScores?.key === String(g.startedAt)) {
    shown = lastScores.scores;
    clearTimeout(holdTimer);
    holdTimer = setTimeout(() => { const st = roomState(); if (st?.game) renderGame(st); }, hold - since + 50);
  }
  const scores = sortedTeams(s.teams).map((t) => {
    const out = g.tiebreakTeams && !g.tiebreakTeams[t.id];
    return `
      <div class="gb-team ${out ? 'is-out' : ''}" data-team="${esc(t.id)}" style="--team:${teamColor(t)}">
        <div class="gb-team-name"><span class="team-swatch"></span>${esc(t.name)}</div>
        <div class="gb-team-score">${Number(shown[t.id]) || 0}</div>
        <div class="gb-team-total label">Gesamt ${tot[t.id] || 0}</div>
      </div>`;
  }).join('');
  patch($('.gb-scores', L.game), scores);
  scorePops(g, shown);

  // Punkte geändert → Moderator zeigt die Punktetafel (wenn das Spiel
  // nicht gerade selbst reagiert, z. B. mit „Richtig!“)
  const scoreSig = `${g.startedAt}|${JSON.stringify(shown)}`;
  if (lastScoreSig && scoreSig !== lastScoreSig && scoreSig.split('|')[0] === lastScoreSig.split('|')[0]) {
    mod.suggest('punkte');
  }
  lastScoreSig = scoreSig;

  const tb = $('.tiebreak-banner', L.game);
  if (g.tiebreakTeams && g.phase !== 'result') {
    tb.hidden = false;
    patch(tb, `⚡ Tiebreak: ${Object.keys(g.tiebreakTeams).map((id) => esc(s.teams?.[id]?.name || '')).join(' gegen ')} ⚡`);
  } else tb.hidden = true;

  // Spielmodul (neu) montieren, wenn ein anderes Spiel startet
  const key = `${g.id}:${g.startedAt}`;
  if (key !== mountedKey) {
    teardownGame();
    mountedKey = key;
    // frisch gestartetes Spiel → Moderator kündigt es an
    if (Math.abs(api.now() - (Number(g.startedAt) || 0)) < 15000) {
      setTimeout(() => mod.react('ansage', 3500), 400);
      slam(def, g, pts);
    }
    const ctx = makeCtx({ api, store, roomId: currentRoom, role: 'tv', moderator: mod });
    mountGameView('tv', $('.game-main', L.game), ctx, g.id).then((un) => {
      if (mountedKey === key) unmountGame = un; else un();
    });
  }
}

/* ---------------------------------------------------------------------
   SIEGEREHRUNG – nur auf Kommando der Moderation („🏆 Siegerehrung“):
   Siegerteam als Wackelkopf-Figuren, jede mit Pokal, jubelnd; Konfetti;
   Moderator links im Bild. Keine Zweitplatzierten. Hymne → voller Song.
   --------------------------------------------------------------------- */
let endHeld = false;
let lastView = null;

function renderEnd(s) {
  teardownGame();
  // Hymne nur, wenn die Siegerehrung gerade eben gestartet wurde (nicht beim Neuladen)
  if (lastView && lastView !== 'ended') playAnthem();
  lastView = 'ended';
  if (mod.pose !== 'jubel') mod.hold('jubel');
  endHeld = true;
  // Direkt nach dem Laden sind die Posen-Bilder evtl. noch nicht da → kurz danach nochmal
  setTimeout(() => { if (endHeld && mod.pose !== 'jubel') mod.hold('jubel'); }, 1500);

  const rk = ranking(s);
  const top = rk.filter((t) => t.place === 1 && t.points > 0);
  const winners = top.flatMap((t) => playerList(s.players, t.id).filter((p) => p.approved)
    .map((p) => ({ ...p, color: teamColor(t) })));
  const pts = (n) => `${n} ${n === 1 ? 'Punkt' : 'Punkte'}`;
  // Figurenbreite: alle Sieger nebeneinander in ca. 1300 px, höchstens 230 px
  const w = Math.max(110, Math.min(230, Math.floor(1300 / Math.max(1, winners.length)) - 24));
  const fig = (p, i) => `
    <div class="wk is-in end-wk" style="--team:${p.color};--i:${i}">
      <div class="wk-fig">
        ${CHAMP_SVG}
        <div class="wk-head">${s.photos?.[p.uid] ? `<img src="${esc(s.photos[p.uid])}" alt="">` : `<span>${esc(p.emoji || '😎')}</span>`}</div>
      </div>
      <div class="wk-name">${esc(p.name)}</div>
    </div>`;
  patch(L.end, `
    <div class="end-wrap">
      ${confetti(90)}
      ${sparkles(20)}
      <div class="label end-kicker">🏆 Siegerehrung · ${esc(s.meta.name || APP_NAME)}</div>
      ${top.length ? `
        <div class="end-champ" style="--team:${teamColor(top[0])}">
          <div class="label end-champ-kicker">${top.length > 1 ? '🤝 Gleichstand an der Spitze – Sieger des Abends' : 'Sieger des Abends'}</div>
          <div class="script end-champ-name">${top.map((t) => esc(t.name)).join(' &amp; ')}</div>
          <div class="end-champ-pts">${pts(top[0].points)}</div>
        </div>
        ${winners.length ? `<div class="end-stage" style="--wk:${w}px">${winners.map(fig).join('')}</div>` : ''}` : '<div class="script gold-text end-title">Siegerehrung</div>'}
      <div class="label end-foot">Danke fürs Mitspielen – ${THEME.bye}</div>
    </div>`);
}

/** Konfetti-Regen (feste Werte, damit patch() nichts neu baut). */
function confetti(n) {
  const colors = ['#f5c042', '#e63946', '#ffffff', '#4ade80', '#60a5fa', '#f472b6'];
  let out = '';
  for (let i = 0; i < n; i++) {
    const x = (i * 47.3) % 100;
    const d = 3.5 + ((i * 7) % 10) * 0.35;
    const delay = ((i * 0.53) % 6).toFixed(2);
    const w = 10 + ((i * 5) % 4) * 4;
    out += `<i class="confetto" style="left:${x.toFixed(1)}%;width:${w}px;background:${colors[i % colors.length]};animation-duration:${d.toFixed(2)}s;animation-delay:-${delay}s"></i>`;
  }
  return out;
}

/* ---------------------------------------------------------------------
   OVERLAY – Spielsieger (Show-Moment)
   --------------------------------------------------------------------- */
let lastResultKey = null;
let firstOverlay = true;
let jubelHeld = false;

function renderOverlay(s, view) {
  const g = s.game;
  let html = '';

  if (view === 'game' && g?.phase === 'result' && g.winnerTeamId) {
    const t = s.teams?.[g.winnerTeamId];
    const key = `${g.startedAt}:${g.winnerTeamId}`;
    if (key !== lastResultKey) {
      if (!firstOverlay) play('fanfare');
      lastResultKey = key;
    }
    if (mod.pose !== 'jubel') mod.hold('jubel');
    jubelHeld = true;
    html = `
      <div class="show-moment" style="--team:${teamColor(t)}">
        ${sparkles(26)}
        <div class="sm-kicker label">Und der Sieg in Spiel ${g.matchNo} geht an …</div>
        <div class="sm-trophy">🏆</div>
        <div class="sm-title script gold-text">${esc(t?.name || 'Unbekannt')}</div>
        <div class="sm-points label">+ ${g.points} ${g.points === 1 ? 'Punkt' : 'Punkte'}</div>
      </div>`;
  }
  if (jubelHeld && !(view === 'game' && g?.phase === 'result')) { jubelHeld = false; if (view !== 'ended') mod.release(); }
  firstOverlay = false;
  patch(overlay, html);
}

function sparkles(n) {
  let out = '';
  for (let i = 0; i < n; i++) {
    const x = (i * 37.7) % 100;
    const y = (i * 61.3) % 100;
    const d = ((i * 0.37) % 2.4).toFixed(2);
    const size = 12 + ((i * 13) % 10) * 3;
    out += `<i class="sparkle" style="left:${x}%;top:${y}%;width:${size}px;height:${size}px;animation-delay:-${d}s"></i>`;
  }
  return out;
}

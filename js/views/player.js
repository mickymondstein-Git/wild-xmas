/* =====================================================================
   Wild Xmas – SPIELER-ANSICHT (Smartphone, Hoch- und Querformat)
   ---------------------------------------------------------------------
   Feste Adresse ohne Raum-Code: Die App verbindet automatisch mit dem
   aktiven Raum. Spieler werden über ihre (anonyme) Firebase-ID wieder
   erkannt – nach Standby, Netzverlust oder Neuladen landen sie direkt
   wieder in ihrem Team und im laufenden Spiel.
   ===================================================================== */

import { connect, isDemo, testSlot } from '../fb.js';
import { APP_NAME } from '../config.js';
import { roomStore } from '../core/store.js';
import { $, esc, patch, onAction, toast, showDemoBanner, fehlertext, vibrate, face } from '../core/ui.js';
import { openSelfieEditor } from '../core/selfie.js';
import { sortedTeams, playerList, teamColor } from '../core/teams.js';
import { ranking } from '../core/scoring.js';
import { getGame } from '../../games/registry.js';
import { makeCtx, mountGameView } from '../core/games.js';
import { keepAwake } from '../core/device.js';

const app = $('#app');
if (isDemo) showDemoBanner();
keepAwake();

app.innerHTML = `
  <div class="p-app">
    <header class="p-head" hidden></header>
    <main class="p-main"><div class="p-screen"></div><div class="p-game"></div></main>
  </div>`;
const headEl = $('.p-head', app);
const screenEl = $('.p-screen', app);
const gameEl = $('.p-game', app);
showScreen(centerCard('🎄', 'Verbinde …', 'Einen Moment, wir suchen die Bühne.'));

const api = await connect();
const profileKey = 'wx-profile' + (testSlot() ? '-' + testSlot() : '');
const profile = (() => { try { return JSON.parse(localStorage.getItem(profileKey)) || {}; } catch { return {}; } })();

let store = null;
let roomId = null;
let unsub = null;
let presenceOff = null;
let editing = false;
let draft = { name: profile.name || '', emoji: profile.emoji || '', photo: profile.photo || null, teamId: null };

// Verbindungsanzeige
let online = true;
api.onConnected((c) => { online = c; if (store) render(store.state); });

// Dem aktiven Raum folgen
api.on('activeRoom', (id) => openRoom(id));

function openRoom(id) {
  if (id === roomId && store) return;
  unsub?.(); store?.close(); presenceOff?.(); presenceOff = null;
  teardownGame();
  roomId = id;
  editing = false;
  if (!id) {
    headEl.hidden = true;
    showScreen(centerCard('🎅', 'Gleich geht’s los!',
      'Noch ist kein Spieleabend gestartet. Lass diese Seite einfach offen – sobald es losgeht, bist du automatisch dabei.'));
    return;
  }
  store = roomStore(api, id, { privateUid: api.uid });
  unsub = store.subscribe(render);
}

/* ---------- Aktionen ---------- */
onAction(app, {
  team: (d) => { draft.teamId = d.team; render(store.state); },
  join: () => join(),
  edit: () => {
    const me = store.state.players[api.uid];
    draft = { name: me.name, emoji: me.emoji, photo: store.state.photos[api.uid] || null, teamId: me.teamId };
    editing = true;
    render(store.state);
  },
  cancelEdit: () => { editing = false; render(store.state); },
});
app.addEventListener('input', (e) => {
  if (e.target.id === 'pName') draft.name = e.target.value;
});
// Selfie aufnehmen/auswählen → Comic-Editor
app.addEventListener('change', async (e) => {
  if (!e.target.classList.contains('selfie-input')) return;
  const file = e.target.files?.[0];
  e.target.value = '';
  if (!file) return;
  try {
    const photo = await openSelfieEditor(file);
    if (photo) { draft.photo = photo; vibrate(30); }
  } catch (err) {
    toast(err.message || 'Das Foto ging leider nicht.', 'bad');
  }
  render(store.state);
});
app.addEventListener('submit', (e) => { e.preventDefault(); join(); });

async function join() {
  const s = store.state;
  const name = (draft.name || '').trim().slice(0, 24);
  if (!name) return toast('Bitte gib deinen Namen ein.', 'bad');
  if (!draft.photo) return toast('Mach bitte noch ein Selfie.', 'bad');
  if (!draft.teamId || !s.teams[draft.teamId]) return toast('Wähle ein Team.', 'bad');
  const me = s.players[api.uid];
  const emoji = draft.emoji || '🎅';                 // Ersatz, falls das Foto mal fehlt
  const data = { name, emoji, teamId: draft.teamId };
  if (!me) Object.assign(data, { approved: !!s.meta.lobbyOpen, joinedAt: api.TS });
  try {
    await api.update(`rooms/${roomId}/players/${api.uid}`, data);
    const photoPath = `rooms/${roomId}/photos/${api.uid}`;
    if (draft.photo) await api.set(photoPath, draft.photo);
    else if (s.photos[api.uid]) await api.remove(photoPath);
    try {
      localStorage.setItem(profileKey, JSON.stringify({ name, emoji, photo: draft.photo || null }));
    } catch { /* Speicher voll – egal */ }
    editing = false;
    vibrate(40);
  } catch (err) {
    toast(/permission/i.test(err.message) ? 'Das geht gerade nicht – frag die Moderation.' : fehlertext(err), 'bad');
  }
}

/* =====================================================================
   RENDERN
   ===================================================================== */
function render(s) {
  if (!s.loaded) return;
  if (!s.meta) {
    headEl.hidden = true;
    teardownGame();
    showScreen(centerCard('🎅', 'Gleich geht’s los!', 'Der Spieleabend wird gerade vorbereitet …'));
    return;
  }
  const me = s.players[api.uid];

  // Online-Status melden, sobald man Teil des Raums ist
  if (me && !presenceOff) {
    presenceOff = api.presence(`rooms/${roomId}/presence/${api.uid}`, { online: true, at: api.TS }, { online: false, at: api.TS });
  }

  // Abend beendet → alle bekommen den Abschied (auch wer nie beigetreten ist)
  if (s.meta.view === 'ended') {
    headEl.hidden = true;
    teardownGame();
    showScreen(centerCard('🌙', 'Danke fürs Mitspielen!', endText(s, me)));
    return;
  }

  if (!me || editing) {
    headEl.hidden = true;
    teardownGame();
    showScreen(joinScreen(s, me));
    return;
  }

  const team = s.teams[me.teamId];
  document.documentElement.style.setProperty('--team', teamColor(team));
  headEl.hidden = false;
  patch(headEl, `
    ${face(s.photos[api.uid], me.emoji, 'face-md')}
    <div class="p-who">
      <div class="p-name">${esc(me.name)}</div>
      <div class="p-team">${team ? `<span class="team-swatch"></span> ${esc(team.name)}` : 'noch ohne Team'}</div>
    </div>
    <span class="dot ${online ? 'on' : ''}" title="${online ? 'verbunden' : 'Verbindung weg …'}"></span>`);

  if (!me.approved) {
    teardownGame();
    showScreen(centerCard('✋', 'Fast geschafft!', 'Die Lobby ist schon geschlossen. Die Moderation gibt dich gleich frei – einfach kurz warten.'));
    return;
  }
  if (!team) {
    teardownGame();
    showScreen(centerCard('🧭', 'Wohin mit dir?', 'Die Moderation teilt dich gleich einem Team zu.'));
    return;
  }

  const view = s.meta.view || 'lobby';
  if (view === 'game' && s.game) {
    showGame(s);
    return;
  }
  teardownGame();
  if (view === 'hub') {
    showScreen(centerCard('🎡', 'Gleich geht’s weiter!', 'Schau auf den Fernseher – das Glücksrad entscheidet, was als Nächstes gespielt wird.'));
  } else {
    const mates = playerList(s.players, me.teamId).filter((p) => p.approved);
    showScreen(`
      <div class="p-card panel p-lobby">
        ${face(s.photos[api.uid], me.emoji, 'face-xl')}
        <div class="label muted">Du spielst im Team</div>
        <div class="script gold-text p-teamname">${esc(team.name)}</div>
        <div class="p-mates">${mates.map((p) => `<span class="chip" style="--team:${teamColor(team)}">${face(s.photos[p.uid], p.emoji, 'face-sm')} ${esc(p.name)}</span>`).join('')}</div>
        <p class="p-hint">📺 Schau auf den Fernseher – gleich geht’s los!</p>
        ${s.meta.lobbyOpen ? '<button class="btn btn-dark btn-sm" data-action="edit">✏️ Name, Selfie oder Team ändern</button>' : ''}
      </div>`);
  }
}

/** Abschiedstext mit Siegerteam des Abends. */
function endText(s, me) {
  const rk = ranking(s);
  const top = rk.filter((t) => t.place === 1 && t.points > 0);
  let win = '';
  if (top.length === 1) {
    win = me?.teamId === top[0].id
      ? `Euer Team „${top[0].name}“ hat den Abend gewonnen! 🏆 `
      : `Gewonnen hat „${top[0].name}“ mit ${top[0].points} ${top[0].points === 1 ? 'Punkt' : 'Punkten'}. `;
  } else if (top.length > 1) {
    win = `Gleichstand an der Spitze: ${top.map((t) => `„${t.name}“`).join(' und ')}! `;
  }
  return `${win}Der Abend ist vorbei – frohe Weihnachten! 🎄`;
}

function showScreen(html) {
  screenEl.hidden = false;
  gameEl.hidden = true;
  patch(screenEl, html);
}

function centerCard(icon, title, text) {
  return `
    <div class="p-card panel">
      <div class="p-icon">${icon}</div>
      <div class="script gold-text p-title">${esc(title)}</div>
      <p>${esc(text)}</p>
      <div class="p-brand label muted">${esc(APP_NAME)}</div>
    </div>`;
}

/* ---------- Beitreten ---------- */
function joinScreen(s, me) {
  const teams = sortedTeams(s.teams);
  if (!draft.teamId && teams.length) {
    // Vorschlag: Team mit den wenigsten Mitgliedern
    const counts = teams.map((t) => [t.id, playerList(s.players, t.id).length]);
    counts.sort((a, b) => a[1] - b[1]);
    draft.teamId = counts[0][0];
  }
  return `
    <form class="p-card panel p-join" autocomplete="off">
      <div class="script gold-text p-title">${me ? 'Profil ändern' : 'Willkommen!'}</div>
      ${!me && !s.meta.lobbyOpen ? '<p class="p-note">Die Lobby ist geschlossen – nach dem Beitreten gibt dich die Moderation frei.</p>' : ''}
      <label class="label p-label" for="pName">Dein Name</label>
      <input id="pName" class="field" maxlength="24" placeholder="z. B. Tante Gisela" value="${esc(draft.name)}" enterkeyhint="done">
      <div class="label p-label">Dein Avatar</div>
      <div class="p-selfie">
        ${face(draft.photo, '📸', 'face-xl')}
        <div class="p-selfie-actions">
          <div class="p-selfie-row">
            <label class="btn btn-sm btn-red p-selfie-btn">📸 ${draft.photo ? 'Neues Selfie' : 'Selfie'}
              <input type="file" class="selfie-input" accept="image/*" capture="user" hidden></label>
            <label class="btn btn-sm btn-dark p-selfie-btn">🖼️ Foto
              <input type="file" class="selfie-input" accept="image/*" hidden></label>
          </div>
          <p class="p-selfie-note">Tipp: Handy auf Armlänge halten, dann wirkt das Gesicht nicht verzerrt. Wird nur für diesen Abend gespeichert.</p>
        </div>
      </div>
      <div class="label p-label">Dein Team</div>
      <div class="p-teams">
        ${teams.map((t) => {
          const n = playerList(s.players, t.id).filter((p) => p.approved).length;
          return `<button type="button" class="p-teambtn ${draft.teamId === t.id ? 'is-on' : ''}" style="--team:${teamColor(t)}" data-action="team" data-team="${t.id}">
            <span class="team-swatch"></span><span class="p-teambtn-name">${esc(t.name)}</span><span class="p-teambtn-n">${n}</span></button>`;
        }).join('')}
      </div>
      <button type="submit" class="btn btn-lg btn-block btn-red">${me ? 'Speichern' : '🎉 Mitspielen!'}</button>
      ${me ? '<button type="button" class="btn btn-dark btn-sm btn-block" data-action="cancelEdit">Abbrechen</button>' : ''}
    </form>`;
}

/* ---------- Laufendes Spiel ---------- */
let mountedKey = null;
let unmountGame = null;

function showGame(s) {
  screenEl.hidden = true;
  gameEl.hidden = false;
  const g = s.game;
  const key = `${g.id}:${g.startedAt}`;
  if (key === mountedKey) return;
  teardownGame();
  mountedKey = key;
  if (!getGame(g.id)) return;
  const ctx = makeCtx({ api, store, roomId, role: 'player' });
  mountGameView('player', gameEl, ctx, g.id).then((un) => {
    if (mountedKey === key) unmountGame = un; else un();
  });
}

function teardownGame() {
  unmountGame?.();
  unmountGame = null;
  mountedKey = null;
}

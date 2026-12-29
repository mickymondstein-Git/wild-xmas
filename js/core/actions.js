/* =====================================================================
   Wild Xmas – Aktionen der Moderation
   ---------------------------------------------------------------------
   Alles, was die Moderation verändert, läuft über diese Funktionen.
   Die Security Rules sorgen dafür, dass nur Moderation/Admins
   schreiben dürfen.
   ===================================================================== */

import { THEME_ID } from '../config.js';
import { orderedContent, plannedItems, itemId } from './picks.js';
import { buildTemplate, TPL_PATH, PLAYED_PATH } from './templates.js';
import { profilePhotoKey } from './profiles.js';
import { rid } from './ui.js';
import { makeTeams, freeColor, randomTeamName, sortedTeams, shuffleIntoTeams } from './teams.js';
import { matchList, nextMatchNo, pointsFor } from './scoring.js';
import { getGame } from '../../games/registry.js';
import { loadSample } from './games.js';
import { plannedRounds, MAX_ROUNDS } from './plan.js';

const room = (id) => `rooms/${id}`;

/* ---------------------------------------------------------------------
   Admin & Raum
   --------------------------------------------------------------------- */

/** Ist dieses Gerät Admin (Master-Passwort einmal eingegeben)? */
export async function isAdmin(api) {
  return !!(await api.get(`admins/${api.uid}`).catch(() => null));
}

/** Mit Master-Passwort als Admin anmelden. Wirft bei falschem Passwort. */
export async function loginAdmin(api, masterKey) {
  await api.set(`admins/${api.uid}`, masterKey);
}

/** Ist dieses Gerät Moderation für den Raum? */
export async function isHost(api, roomId) {
  const [h, a] = await Promise.all([
    api.get(`${room(roomId)}/hosts/${api.uid}`).catch(() => null),
    isAdmin(api),
  ]);
  return !!h || a;
}

/** Mit dem Token aus dem Moderations-Link als Moderation anmelden. */
export async function claimHost(api, roomId, token) {
  await api.set(`${room(roomId)}/hosts/${api.uid}`, token);
}

/**
 * Neuen Spieleabend anlegen. Er wird sofort der aktive Raum.
 * Liefert { id, token }.
 */
export async function createRoom(api, { name, teamCount }) {
  const id = rid(8);
  const token = rid(24);
  await api.update('', {
    [`secrets/rooms/${id}/hostToken`]: token,
    [`${room(id)}/meta`]: { name, createdAt: api.TS, lobbyOpen: true, view: 'lobby' },
    [`${room(id)}/teams`]: makeTeams(teamCount),
    activeRoom: id,
  });
  return { id, token };
}

/** Neuen Moderations-Token erzeugen (alter Link bleibt für bereits angemeldete Geräte gültig). */
export async function renewHostToken(api, roomId) {
  const token = rid(24);
  await api.set(`secrets/rooms/${roomId}/hostToken`, token);
  return token;
}

export const setActiveRoom = (api, roomId) => api.set('activeRoom', roomId);

/* ---------------------------------------------------------------------
   Ansicht & Lobby
   --------------------------------------------------------------------- */

/** Was zeigt der TV? 'lobby' | 'hub' | 'game' */
export const setView = (api, roomId, view) => api.update(`${room(roomId)}/meta`, { view });
/** Show starten: TV lässt den Vorhang fallen, spielt den Opener, danach die Hauptseite. */
export const startShow = (api, roomId) => api.update(`${room(roomId)}/meta`, { view: 'hub', showAt: api.TS });
/** Abend starten: Vorhang am TV hebt sich → Anmeldebild. Lobby wird dabei geöffnet. */
export const openEvening = (api, roomId) => api.update(`${room(roomId)}/meta`, { openAt: api.TS, lobbyOpen: true, view: 'lobby' });

/** Mitternachts-Countdown: { midnightOff } oder { midnightTest } (js/core/midnight.js). */
export const setMidnight = (api, roomId, obj) => api.update(`${room(roomId)}/meta`, obj);

export const setLobbyOpen = (api, roomId, open) => api.update(`${room(roomId)}/meta`, { lobbyOpen: !!open });

/* ---------------------------------------------------------------------
   Teams & Spieler
   --------------------------------------------------------------------- */

export function addTeam(api, state) {
  const teams = state.teams || {};
  const order = Math.max(-1, ...Object.values(teams).map((t) => t.order ?? 0)) + 1;
  const id = 't' + Date.now().toString(36);
  return api.set(`${room(state.roomId)}/teams/${id}`, {
    name: randomTeamName(Object.values(teams).map((t) => t.name)),
    color: freeColor(teams),
    order,
  });
}

/** Team löschen – Mitglieder werden teamlos und müssen neu zugeteilt werden. */
export function removeTeam(api, state, teamId) {
  const upd = { [`teams/${teamId}`]: null };
  for (const [uid, p] of Object.entries(state.players || {})) {
    if (p.teamId === teamId) upd[`players/${uid}/teamId`] = null;
  }
  return api.update(room(state.roomId), upd);
}

export const renameTeam = (api, roomId, teamId, name) =>
  api.update(`${room(roomId)}/teams/${teamId}`, { name: String(name).trim().slice(0, 40) || 'Team' });

export const setTeamColor = (api, roomId, teamId, color) =>
  api.update(`${room(roomId)}/teams/${teamId}`, { color });

export const movePlayer = (api, roomId, uid, teamId) =>
  api.update(`${room(roomId)}/players/${uid}`, { teamId: teamId || null });

export const approvePlayer = (api, roomId, uid) =>
  api.update(`${room(roomId)}/players/${uid}`, { approved: true });

export const removePlayer = (api, roomId, uid) =>
  api.update(room(roomId), { [`players/${uid}`]: null, [`presence/${uid}`]: null, [`photos/${uid}`]: null });

/** Alle Selfies des Raums löschen (z. B. nach dem Abend). */
/** Alle Selfies löschen – Vorab-Fotos der Profile (p_…) bleiben. */
export function clearPhotos(api, state) {
  const upd = {};
  for (const k of Object.keys(state.photos || {})) if (!k.startsWith('p_')) upd[k] = null;
  return Object.keys(upd).length ? api.update(`${room(state.roomId)}/photos`, upd) : Promise.resolve();
}

export function shuffleTeams(api, state) {
  return api.update(`${room(state.roomId)}/players`, shuffleIntoTeams(state.players, state.teams));
}

/* ---------------------------------------------------------------------
   Punkte
   --------------------------------------------------------------------- */

/** Manuelle Korrektur (+/-) für ein Team. */
export function addBonus(api, roomId, teamId, delta, reason = 'Korrektur') {
  const key = api.newKey(`${room(roomId)}/bonus`);
  return api.set(`${room(roomId)}/bonus/${key}`, { teamId, delta, reason, at: api.TS });
}

export const removeBonus = (api, roomId, key) => api.remove(`${room(roomId)}/bonus/${key}`);

/**
 * Gewertetes Spiel löschen. Danach werden die Spielnummern (und damit
 * die Punkte) der späteren Spiele nachgezogen, damit die Punkte-Regel stimmt.
 */
export function removeMatch(api, state, key) {
  const rest = matchList(state).filter((m) => m.key !== key);
  const upd = { [`matches/${key}`]: null };
  rest.forEach((m, i) => {
    upd[`matches/${m.key}/matchNo`] = i + 1;
    upd[`matches/${m.key}/points`] = pointsFor(state, i + 1, m.gameId);
  });
  return api.update(room(state.roomId), upd);
}

/**
 * Punkte-Regel des Abends speichern. Schon gewertete Spiele (und das
 * laufende) werden nach der neuen Regel umgerechnet – eine Regel für alle.
 */
export function saveScoring(api, state, scoring) {
  const next = { ...state, meta: { ...state.meta, scoring } };
  const upd = { 'meta/scoring': scoring };
  matchList(state).forEach((m) => { upd[`matches/${m.key}/points`] = pointsFor(next, m.matchNo, m.gameId); });
  if (state.game && state.game.phase !== 'result') upd['game/points'] = pointsFor(next, state.game.matchNo, state.game.id);
  return api.update(room(state.roomId), upd);
}

/* ---------------------------------------------------------------------
   Ablauf & Spiele
   --------------------------------------------------------------------- */

/** Ablauf des Abends speichern: [{ id, rounds }] in der gewünschten Reihenfolge. */
export const savePlan = (api, roomId, plan) =>
  api.set(`${room(roomId)}/meta/plan`, plan.map((e) => ({ id: e.id, rounds: e.rounds })));

/** Freie Wahl an/aus: alle Spielnamen auf dem TV zeigen, Reihenfolge offen. */
export const saveFreeChoice = (api, roomId, on) => api.set(`${room(roomId)}/meta/freiwahl`, on ? true : null);

/** Runden des laufenden Spiels ändern (＋ Zusatzrunde / −). */
export const setGameRounds = (api, roomId, rounds) =>
  api.update(`${room(roomId)}/game`, { rounds: Math.max(1, Math.min(MAX_ROUNDS, rounds)) });

/** Live-Spiele ohne eigene Rundenzählung: nächste Runde. */
export const nextLiveRound = (api, roomId, roundNo) =>
  api.update(`${room(roomId)}/game`, { roundNo });

/** Spiel starten: Inhalte laden, Anfangszustand schreiben, TV umschalten. */
/**
 * Eigene Inhalte eines Spiels als Liste. Sie gehören zum Spiel (library/{spiel})
 * und gelten für jeden Abend, bis sie ausgetauscht werden. Gespeichert sind sie entweder als
 * Liste (JSON-Upload) oder als Objekt mit Schlüsseln (z. B. Bilder aus dem
 * Bild-Editor, sortiert nach n). Jedes Element bekommt seinen Schlüssel als _key.
 */
export function contentItems(state, gameId) {
  const c = state.library?.[gameId];
  if (!c) return [];
  if (Array.isArray(c)) return c.filter(Boolean);
  return Object.entries(c)
    .map(([k, v]) => ({ ...v, _key: k }))
    .sort((a, b) => (a.n || 0) - (b.n || 0));
}

/**
 * Inhalte, die beim aktuellen Anlass drankommen dürfen: library/_nurFuer/{anlass}/{spiel}
 * nennt Inhalte ({ itemId: true }), die nur zu diesem Anlass passen – z. B. Weihnachtslieder.
 * Zum Bearbeiten immer contentItems() nehmen, sonst gingen die ausgeblendeten verloren.
 */
export function playableItems(state, gameId) {
  const out = new Set();
  for (const [anlass, spiele] of Object.entries(state.library?._nurFuer || {})) {
    if (anlass !== THEME_ID) for (const x of Object.keys(spiele?.[gameId] || {})) out.add(x);
  }
  const all = contentItems(state, gameId);
  return out.size ? all.filter((it) => !out.has(itemId(it))) : all;
}

export async function startGame(api, state, gameId, rounds = plannedRounds(state, gameId)) {
  const game = getGame(gameId);
  if (!game) throw new Error('Unbekanntes Spiel');
  let content = playableItems(state, gameId);
  let source = 'upload';
  if (game.noContent) {
    content = [];                 // Spiel ohne Fragen/Bilder (läuft live im Raum)
    source = 'ohne';
  } else if (!content || !content.length) {
    content = await loadSample(game);
    source = 'beispiel';
  }
  if (!content.length && !game.noContent) throw new Error('Keine Inhalte für dieses Spiel vorhanden.');

  // Selbst ausgewählte Inhalte zuerst, in Reihenfolge (js/core/picks.js)
  const picked = orderedContent(state, gameId, content, game);
  const { public: pub = {}, hostOnly = {} } = game.setup({ content: picked.content, ordered: picked.ordered, pickedCount: picked.count, state });
  // Was voraussichtlich drankommt, für spätere Abende markieren (nur eigene Inhalte)
  const playedUpd = {};
  if (source === 'upload') {
    for (const it of plannedItems(game, state, picked.content, rounds, picked.count)) {
      playedUpd[`${PLAYED_PATH}/${gameId}/${itemId(it)}`] = { at: api.TS, abend: state.meta?.name || '' };
    }
  }
  const roundScores = {};
  for (const t of sortedTeams(state.teams)) roundScores[t.id] = 0;

  await api.update('', {
    [`${room(state.roomId)}/game`]: {
      ...pub,
      id: gameId,
      matchNo: nextMatchNo(state),
      points: pointsFor(state, nextMatchNo(state), gameId),
      phase: 'running',
      rounds,
      roundNo: 1,
      roundScores,
      startedAt: api.TS,
      contentSource: source,
    },
    [`hostOnly/${state.roomId}/game`]: hostOnly,
    [`${room(state.roomId)}/private`]: null,
    [`${room(state.roomId)}/gameMedia`]: null,
    [`${room(state.roomId)}/meta/revealed/${gameId}`]: true,
    [`${room(state.roomId)}/meta/view`]: 'game',
    [`${room(state.roomId)}/meta/currentGame`]: gameId,
  });
  // Markierung „schon gespielt“ getrennt schreiben – darf den Start nie verhindern
  if (Object.keys(playedUpd).length) api.update('', playedUpd).catch((e) => console.warn('Markierung nicht gespeichert', e));
  return source;
}

/** Tiebreak: nur die gleichauf liegenden Teams spielen weiter. */
export function startTiebreak(api, roomId, teamIds) {
  const tb = {};
  teamIds.forEach((id) => { tb[id] = true; });
  return api.update(`${room(roomId)}/game`, { tiebreakTeams: tb, phase: 'running' });
}

/** Spiel werten: Sieger bekommt Punkte nach der Punkte-Regel des Abends. */
export async function finishGame(api, state, winnerTeamId) {
  const g = state.game;
  const matchNo = nextMatchNo(state);       // frisch berechnen (falls inzwischen korrigiert)
  const points = pointsFor(state, matchNo, g.id);
  const key = api.newKey(`${room(state.roomId)}/matches`);
  await api.update(room(state.roomId), {
    [`matches/${key}`]: { gameId: g.id, matchNo, points, winnerTeamId, at: api.TS },
    'game/phase': 'result',
    'game/winnerTeamId': winnerTeamId,
    'game/points': points,
    'game/matchNo': matchNo,
    'game/buzzerOpen': false,
    'game/inputsOpen': false,
  });
}

/** Spiel schließen (nach Wertung oder als Abbruch) → zurück zur Hauptseite. */
export function closeGame(api, roomId) {
  return api.update('', {
    [`${room(roomId)}/game`]: null,
    [`${room(roomId)}/private`]: null,
    [`${room(roomId)}/gameMedia`]: null,
    [`hostOnly/${roomId}/game`]: null,
    [`${room(roomId)}/meta/view`]: 'hub',
    [`${room(roomId)}/meta/currentGame`]: null,
  });
}

/**
 * Abend beenden: ein laufendes Spiel wird ohne Wertung geschlossen, die
 * Lobby geht zu, TV und Handys zeigen den Endstand. Punkte, Teams und
 * Selfies bleiben erhalten – der Abend lässt sich wieder öffnen.
 */
export function endEvening(api, roomId) {
  return api.update('', {
    [`${room(roomId)}/game`]: null,
    [`${room(roomId)}/private`]: null,
    [`${room(roomId)}/gameMedia`]: null,
    [`hostOnly/${roomId}/game`]: null,
    [`${room(roomId)}/meta/view`]: 'ended',
    [`${room(roomId)}/meta/currentGame`]: null,
    [`${room(roomId)}/meta/lobbyOpen`]: false,
    [`${room(roomId)}/meta/endedAt`]: api.TS,
  });
}

/** Beendeten Abend wieder öffnen → zurück zur Hauptseite. */
export const reopenEvening = (api, roomId) => api.update(`${room(roomId)}/meta`, { view: 'hub', endedAt: null });

/* ---------------------------------------------------------------------
   Inhalte (Fragen/Begriffe/Bilder) – liegen in library/{spiel}, nie im Repo.
   Sie gehören zum Spiel, nicht zu einem Abend.
   --------------------------------------------------------------------- */

/**
 * Hochgeladene JSON prüfen und speichern.
 * Format: { "<spiel-id>": [ … ], … }
 * Liefert Liste von Meldungen pro Spiel.
 */
export async function uploadContent(api, raw, games) {
  const report = [];
  const upd = {};
  for (const g of games) {
    if (!(g.id in raw)) continue;
    const res = g.validateContent(raw[g.id]);
    if (res.ok) {
      upd[g.id] = res.items;
      report.push({ ok: true, text: `${g.icon} ${g.title}: ${g.contentLabel(res.items.length)} geladen` });
    } else {
      report.push({ ok: false, text: `${g.icon} ${g.title}: ${res.error}` });
    }
  }
  const unknown = Object.keys(raw).filter((k) => !games.some((g) => g.id === k));
  for (const k of unknown) report.push({ ok: false, text: `„${k}“ ist kein bekanntes Spiel – ignoriert.` });
  if (Object.keys(upd).length) await api.update('library', upd);
  return report;
}

/** Eigene Inhalte eines Spiels löschen – samt Musik/Medien (libraryMedia, z. B. Mind the Gap). */
export const clearContent = (api, gameId) => api.update('', { [`library/${gameId}`]: null, [`libraryMedia/${gameId}`]: null });

/* ---------------------------------------------------------------------
   Mitspielerprofile (vorab, js/core/profiles.js)
   --------------------------------------------------------------------- */

export function addProfile(api, state, name) {
  const pid = api.newKey(`${room(state.roomId)}/meta/profiles`);
  const order = Object.keys(state.meta?.profiles || {}).length;
  return api.set(`${room(state.roomId)}/meta/profiles/${pid}`, { name: String(name).trim().slice(0, 24), order });
}

export const setProfileTeam = (api, roomId, pid, teamId) =>
  api.set(`${room(roomId)}/meta/profiles/${pid}/teamId`, teamId || null);

export const setProfilePhoto = (api, roomId, pid, photo) =>
  api.set(`${room(roomId)}/photos/p_${pid}`, photo || null);

export const removeProfile = (api, roomId, pid) => api.update(room(roomId), {
  [`meta/profiles/${pid}`]: null,
  [`photos/p_${pid}`]: null,
});

/** Inhalte eines Spiels für die Auswahl: eigene, sonst Beispielinhalte. */
export async function pickableContent(state, gameId) {
  const game = getGame(gameId);
  if (!game || game.noContent) return [];
  const own = playableItems(state, gameId);
  return own.length ? own : loadSample(game);
}

/** Auswahl speichern ([] = wieder 🎲 zufällig). */
export const savePicks = (api, roomId, gameId, ids) =>
  api.set(`${room(roomId)}/meta/picks/${gameId}`, ids.length ? ids : null);

/** Kategorien für die Zufallsauswahl (leer = alle). */
export const saveCats = (api, roomId, gameId, ids) =>
  api.set(`${room(roomId)}/meta/cats/${gameId}`, ids.length ? ids : null);

/* ---------------------------------------------------------------------
   Vorlagen (js/core/templates.js)
   --------------------------------------------------------------------- */

export function saveTemplate(api, state, name) {
  const key = api.newKey(TPL_PATH);
  return api.set(`${TPL_PATH}/${key}`, { ...buildTemplate(state, name), savedAt: api.TS });
}

export const deleteTemplate = (api, tid) => api.remove(`${TPL_PATH}/${tid}`);

/** Vorlage in diesen Abend laden: ersetzt Ablauf, Punkte-Regel, Mitspieler und Auswahl. */
export function applyTemplate(api, state, t) {
  const R = room(state.roomId);
  const upd = {
    [`${R}/meta/plan`]: Array.isArray(t.plan) ? t.plan : Object.values(t.plan || {}),
    [`${R}/meta/scoring`]: t.scoring || null,
    [`${R}/meta/freiwahl`]: t.freiwahl || null,
    [`${R}/meta/picks`]: t.picks || null,
    [`${R}/meta/cats`]: t.cats || null,
    [`${R}/meta/profiles`]: null,
  };
  // alte Vorab-Fotos entfernen
  for (const pid of Object.keys(state.meta?.profiles || {})) upd[`${R}/photos/${profilePhotoKey(pid)}`] = null;
  for (const [pid, p] of Object.entries(t.profiles || {})) {
    const teamId = p.teamId && state.teams?.[p.teamId] ? p.teamId : null;
    upd[`${R}/meta/profiles/${pid}`] = { name: p.name, order: p.order ?? 0, ...(teamId ? { teamId } : {}) };
    if (t.photos?.[pid]) upd[`${R}/photos/${profilePhotoKey(pid)}`] = t.photos[pid];
  }
  // meta/profiles erst löschen, dann neu schreiben → zwei Schritte vermeiden Pfad-Konflikte
  const { [`${R}/meta/profiles`]: _drop, ...rest } = upd;
  return api.set(`${R}/meta/profiles`, null).then(() => api.update('', rest));
}

/** Alle „schon gespielt“-Markierungen löschen. */
export const clearPlayed = (api) => api.remove(PLAYED_PATH);

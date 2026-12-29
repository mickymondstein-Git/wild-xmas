/* =====================================================================
   Wild Xmas – MODERATIONS-ANSICHT (Tablet, Hoch- und Querformat)
   ---------------------------------------------------------------------
   Aufrufe:
     host.html                     → Admin-Anmeldung (Master-Passwort),
                                      Abend anlegen / aktiven Raum öffnen
     host.html?room=<id>#t=<token> → Moderations-Link eines Raums
   Hier wird ALLES gesteuert: Lobby, Teams, Ablauf der Spiele, Runden, Punkte.
   ===================================================================== */

import { connect, isDemo } from '../fb.js';
import { APP_NAME, TEAM_LIMITS, PLAYER_URL, THEME } from '../config.js';
import { roomStore } from '../core/store.js';
import {
  $, esc, patch, onAction, toast, modal, confirmDialog, copyText, params, baseUrl, applyTheme, showDemoBanner, fehlertext, face,
} from '../core/ui.js';
import { sortedTeams, playerList, isOnline, teamColor, TEAM_COLORS, randomTeamName } from '../core/teams.js';
import { ranking, matchList, gameLeaders, nextMatchNo, pointsFor, pointsText, scoringOf, isFinale, MAX_EACH } from '../core/scoring.js';
import { GAMES, getGame } from '../../games/registry.js';
import { planOf, unplannedGames, lastMatchOf, nextPlanned, isFreeChoice, roundInfo, MAX_ROUNDS } from '../core/plan.js';
import { makeCtx, mountGameView, ensureStyles } from '../core/games.js';
import { qrSvg } from '../core/qr.js';
import { keepAwake } from '../core/device.js';
import * as A from '../core/actions.js';
import { profileList, claimedBy, profilePhoto, isProfilePhotoKey } from '../core/profiles.js';
import { openSelfieEditor } from '../core/selfie.js';
import { itemId, itemLabel, pickedIds, perRound, pickedCats, catOf } from '../core/picks.js';
import { templateList, templateSummary, playedInfo } from '../core/templates.js';
import { openFeedback, feedbackListHtml, feedbackText } from '../core/feedback.js';

const app = $('#app');
if (isDemo) showDemoBanner();
keepAwake();
app.innerHTML = `<div class="h-center"><div class="panel">Verbinde …</div></div>`;

const api = await connect();
const roomId = params().get('room');
const hashToken = new URLSearchParams(location.hash.slice(1)).get('t');
const tokenKey = (id) => `wx-host-token-${id}`;
if (roomId && hashToken) localStorage.setItem(tokenKey(roomId), hashToken);

if (!roomId) {
  showAdminScreen();
} else {
  await enterRoom(roomId);
}

/* =====================================================================
   ADMIN: Anmeldung, Abend anlegen
   ===================================================================== */
async function showAdminScreen() {
  const admin = await A.isAdmin(api);
  if (!admin) {
    app.innerHTML = `
      <div class="h-center">
        <div class="panel h-login">
          <div class="script gold-text h-logo">${esc(APP_NAME)}</div>
          <div class="label h-logo-sub">Moderation</div>
          <hr class="divider-gold">
          <form class="h-form" id="loginForm">
            <label for="mk">Master-Passwort</label>
            <input id="mk" class="field" type="password" autocomplete="current-password" required
                   placeholder="${isDemo ? 'Demo: beliebiges Wort' : 'aus der Firebase-Konsole'}">
            <button class="btn btn-lg btn-block">Anmelden</button>
          </form>
          <p class="muted small">Das Passwort wird nur einmal pro Gerät gebraucht.</p>
        </div>
      </div>`;
    $('#loginForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        await A.loginAdmin(api, $('#mk').value);
        toast(`Angemeldet! ${THEME.face}`, 'ok');
        showAdminScreen();
      } catch (err) {
        toast(/permission/i.test(err.message) ? 'Falsches Master-Passwort.' : fehlertext(err), 'bad');
      }
    });
    return;
  }

  const active = await api.get('activeRoom');
  const activeMeta = active ? await api.get(`rooms/${active}/meta`) : null;
  const today = new Date().toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });
  app.innerHTML = `
    <div class="h-center">
      <div class="panel h-login">
        <div class="script gold-text h-logo">${esc(APP_NAME)}</div>
        <div class="label h-logo-sub">Moderation</div>
        <hr class="divider-gold">
        ${activeMeta ? `
          <div class="h-active">
            <div><span class="label muted">Aktiver Abend</span><br><b>${esc(activeMeta.name)}</b></div>
            <a class="btn btn-green" href="host.html?room=${encodeURIComponent(active)}">Moderieren ▶</a>
          </div>
          <hr class="divider-gold">` : ''}
        <form class="h-form" id="createForm">
          <h2 class="label gold-text h-h2">Neuen Abend anlegen</h2>
          <label for="rn">Name des Abends</label>
          <input id="rn" class="field" value="${esc(APP_NAME)} ${today}" maxlength="60" required>
          <label>Anzahl Teams</label>
          <div class="seg" id="teamCount">
            ${range(TEAM_LIMITS.min, TEAM_LIMITS.max).map((n) => `
              <button type="button" class="seg-btn ${n === TEAM_LIMITS.default ? 'is-on' : ''}" data-n="${n}">${n}</button>`).join('')}
          </div>
          <button class="btn btn-lg btn-block">${THEME.icon} Abend anlegen</button>
          <p class="muted small">Der neue Abend wird sofort der aktive Raum. Spieler landen automatisch dort.</p>
        </form>
      </div>
    </div>`;
  let teamCount = TEAM_LIMITS.default;
  $('#teamCount').addEventListener('click', (e) => {
    const b = e.target.closest('[data-n]');
    if (!b) return;
    teamCount = +b.dataset.n;
    $('#teamCount').querySelectorAll('.seg-btn').forEach((x) => x.classList.toggle('is-on', x === b));
  });
  $('#createForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const { id, token } = await A.createRoom(api, { name: $('#rn').value.trim(), teamCount });
      localStorage.setItem(tokenKey(id), token);
      localStorage.setItem('wx-host-tab', 'plan');     // neuer Abend → zuerst den Ablauf einrichten
      location.href = `host.html?room=${encodeURIComponent(id)}#t=${token}`;
    } catch (err) { toast(fehlertext(err), 'bad'); }
  });
}

const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

/* =====================================================================
   RAUM BETRETEN
   ===================================================================== */
async function enterRoom(id) {
  let ok = await A.isHost(api, id);
  const token = hashToken || localStorage.getItem(tokenKey(id));
  if (!ok && token) {
    try { await A.claimHost(api, id, token); ok = true; } catch { ok = false; }
  }
  if (!ok) {
    app.innerHTML = `
      <div class="h-center"><div class="panel h-login">
        <div class="script gold-text h-logo">${esc(APP_NAME)}</div>
        <hr class="divider-gold">
        <p>Dieser Moderations-Link ist ungültig oder unvollständig.</p>
        <a class="btn btn-block" href="host.html">Mit Master-Passwort anmelden</a>
      </div></div>`;
    return;
  }
  const store = roomStore(api, id, { host: true });
  buildRoomUI(store, id);
}

/* =====================================================================
   HAUPTOBERFLÄCHE
   ===================================================================== */
function buildRoomUI(store, id) {
  const S = () => store.state;
  let tab = localStorage.getItem('wx-host-tab') || 'control';
  let qrOpen = null;

  app.innerHTML = `
    <div class="host">
      <header class="h-top">
        <div class="h-brand">
          <span class="script gold-text">${esc(APP_NAME)}</span>
          <span class="h-conn dot" title="Verbindung"></span>
          <button class="h-bug" data-action="feedback" title="Feedback geben" aria-label="Feedback geben">🐞</button>
        </div>
        <div class="h-room"></div>
        <nav class="h-views seg" aria-label="TV zeigt">
          <span class="label h-views-label">TV:</span>
          <button class="seg-btn" data-action="view" data-view="lobby">Lobby</button>
          <button class="seg-btn" data-action="view" data-view="hub">Hauptseite</button>
          <button class="seg-btn" data-action="view" data-view="game">Spiel</button>
        </nav>
      </header>
      <nav class="h-tabs">
        <button class="h-tab" data-action="tab" data-tab="control">🎬 Steuerung</button>
        <button class="h-tab" data-action="tab" data-tab="plan">🗓 Ablauf</button>
        <button class="h-tab" data-action="tab" data-tab="teams">👥 Teams <span class="badge" id="pendingBadge" hidden></span></button>
        <button class="h-tab" data-action="tab" data-tab="points">🏆 Punkte</button>
        <button class="h-tab" data-action="tab" data-tab="room">⚙️ Raum</button>
      </nav>
      <main class="h-main">
        <section class="h-sec" data-sec="control">
          <div class="ctl-lobby"></div>
          <div class="ctl-hub"></div>
          <div class="ctl-ended"></div>
          <div class="ctl-game">
            <div class="ctl-game-head"></div>
            <div class="ctl-game-grid">
              <div class="ctl-game-module"></div>
              <div class="ctl-game-core"></div>
            </div>
          </div>
        </section>
        <section class="h-sec" data-sec="plan"></section>
        <section class="h-sec" data-sec="teams"></section>
        <section class="h-sec" data-sec="points"></section>
        <section class="h-sec" data-sec="room"></section>
      </main>
    </div>`;

  const root = $('.host');
  const sec = (name) => $(`[data-sec="${name}"]`, root);
  api.onConnected((c) => $('.h-conn', root).classList.toggle('on', c));
  GAMES.forEach(ensureStyles);

  /* ---------------- Aktionen ---------------- */
  onAction(root, {
    tab: (d) => { tab = d.tab; localStorage.setItem('wx-host-tab', tab); render(S()); },
    openEvening: async () => {
      await A.openEvening(api, id);
      toast('🎭 Vorhang auf – das Anmeldebild läuft auf dem TV!', 'ok');
    },
    startShow: async () => {
      const s = S();
      const loose = playerList(s.players).filter((p) => p.approved && !s.teams?.[p.teamId]).length;
      if (loose && !(await confirmDialog('Show trotzdem starten?',
        `${loose} Spieler ${loose === 1 ? 'hat' : 'haben'} noch kein Team und ${loose === 1 ? 'kommt' : 'kommen'} im Opener nicht vor.`, 'Show starten'))) return;
      await A.startShow(api, id);
      toast('🎬 Vorhang fällt – die Show beginnt auf dem TV!', 'ok');
    },
    view: async (d) => {
      if (d.view === 'game' && !S().game) return toast('Es läuft gerade kein Spiel.');
      await A.setView(api, id, d.view);
    },

    // Lobby & Teams
    lobbyToggle: () => A.setLobbyOpen(api, id, !S().meta?.lobbyOpen),
    shuffle: async () => {
      if (!(await confirmDialog('Zufällig verteilen?', 'Alle Spieler werden neu und gleichmäßig auf die Teams verteilt.', 'Verteilen'))) return;
      await A.shuffleTeams(api, S());
      toast('Neu gemischt! 🎲', 'ok');
    },
    addTeam: () => {
      if (Object.keys(S().teams).length >= TEAM_LIMITS.max) return toast(`Höchstens ${TEAM_LIMITS.max} Teams.`);
      return A.addTeam(api, S());
    },
    removeTeam: async (d) => {
      if (Object.keys(S().teams).length <= TEAM_LIMITS.min) return toast(`Mindestens ${TEAM_LIMITS.min} Teams.`);
      const t = S().teams[d.team];
      if (!(await confirmDialog('Team löschen?', `„${t?.name}“ wird gelöscht. Die Mitglieder musst du danach neu zuteilen.`, 'Löschen', 'btn-red'))) return;
      await A.removeTeam(api, S(), d.team);
    },
    suggestName: (d) => {
      const taken = Object.values(S().teams).map((t) => t.name);
      return A.renameTeam(api, id, d.team, randomTeamName(taken));
    },
    cycleColor: (d) => {
      const cur = S().teams[d.team]?.color;
      const i = TEAM_COLORS.findIndex((c) => c.hex === cur);
      return A.setTeamColor(api, id, d.team, TEAM_COLORS[(i + 1) % TEAM_COLORS.length].hex);
    },
    approve: (d) => A.approvePlayer(api, id, d.uid),
    assign: (d) => A.movePlayer(api, id, d.uid, d.team).catch((err) => toast(fehlertext(err), 'bad')),
    kick: async (d) => {
      const p = S().players[d.uid];
      if (!(await confirmDialog('Spieler entfernen?', `${p?.name || 'Diese Person'} wird aus dem Raum entfernt (kann sich neu anmelden).`, 'Entfernen', 'btn-red'))) return;
      await A.removePlayer(api, id, d.uid);
    },

    // Hauptseite & Ablauf
    planMove: (d) => {
      const plan = planOf(S());
      const i = Number(d.i), j = i + Number(d.dir);
      if (j < 0 || j >= plan.length) return;
      [plan[i], plan[j]] = [plan[j], plan[i]];
      return A.savePlan(api, id, plan);
    },
    planRounds: (d) => {
      const plan = planOf(S());
      const e = plan[Number(d.i)];
      if (!e) return;
      e.rounds = Math.max(1, Math.min(MAX_ROUNDS, e.rounds + Number(d.delta)));
      return A.savePlan(api, id, plan);
    },
    // Inhalte selbst auswählen
    editPicks: (d) => openPicker(d.game),
    // Vorlagen
    tplSave: async () => {
      let name = S().meta?.name || '';
      const onIn = (e) => { if (e.target.id === 'tplName') name = e.target.value; };
      document.addEventListener('input', onIn);
      const ok = await modal({
        title: 'Als Vorlage speichern',
        html: `<p>Gespeichert werden Spiele &amp; Runden, die Punkte-Regel, die Mitspieler (mit Vorab-Fotos) und die Inhalte-Auswahl.</p>
          <input id="tplName" class="field" maxlength="40" value="${esc(name)}" placeholder="z. B. Silvester">`,
        buttons: [{ label: 'Abbrechen', value: false, cls: 'btn-dark' }, { label: '💾 Speichern', value: true, cls: 'btn-green' }],
      });
      document.removeEventListener('input', onIn);
      if (!ok) return;
      if (!name.trim()) return toast('Bitte einen Namen eingeben.', 'bad');
      try { await A.saveTemplate(api, S(), name); toast(`Vorlage „${name.trim()}“ gespeichert.`, 'ok'); } catch (err) { toast(fehlertext(err), 'bad'); }
    },
    tplLoad: async (d) => {
      const t = templateList(S()).find((x) => x.id === d.tid);
      if (!t) return;
      if (!(await confirmDialog(`Vorlage „${t.name}“ laden?`,
        'Ablauf, Runden, Punkte-Regel, Mitspieler-Liste und Inhalte-Auswahl dieses Abends werden durch die Vorlage ersetzt. Angemeldete Spieler, Teams und Punkte bleiben.', '📥 Laden'))) return;
      try { await A.applyTemplate(api, S(), t); toast(`Vorlage „${t.name}“ geladen.`, 'ok'); } catch (err) { toast(fehlertext(err), 'bad'); }
    },
    tplDelete: async (d) => {
      const t = templateList(S()).find((x) => x.id === d.tid);
      if (!t) return;
      if (!(await confirmDialog(`Vorlage „${t.name}“ löschen?`, 'Die Vorlage wird endgültig gelöscht. Abende, die schon damit angelegt sind, bleiben unverändert.', '🗑 Löschen', 'btn-red'))) return;
      await A.deleteTemplate(api, t.id);
    },
    playedClear: async () => {
      if (!(await confirmDialog('Markierungen löschen?', 'Alle „schon dran gewesen“-Hinweise in der Inhalte-Auswahl werden entfernt – für alle Spiele.', '🧹 Löschen', 'btn-red'))) return;
      await A.clearPlayed(api);
      toast('Markierungen gelöscht.', 'ok');
    },
    freeChoice: () => A.saveFreeChoice(api, id, !isFreeChoice(S())),
    // Punkte-Regel des Abends
    scoringMode: (d) => A.saveScoring(api, S(), { ...scoringOf(S()), mode: d.mode }),
    scoringEach: (d) => {
      const sc = scoringOf(S());
      return A.saveScoring(api, S(), { ...sc, each: Math.max(1, Math.min(MAX_EACH, sc.each + Number(d.delta))) });
    },
    scoringFinale: () => {
      const sc = scoringOf(S());
      return A.saveScoring(api, S(), { ...sc, finale: !sc.finale });
    },
    // Mitspielerprofile (vorab)
    profileTeam: (d) => {
      const p = S().meta?.profiles?.[d.pid];
      return A.setProfileTeam(api, id, d.pid, p?.teamId === d.team ? null : d.team);
    },
    profilePhotoRemove: (d) => A.setProfilePhoto(api, id, d.pid, null),
    profileRemove: async (d) => {
      const p = S().meta?.profiles?.[d.pid];
      if (!(await confirmDialog('Profil löschen?', `„${p?.name || ''}“ wird aus der Liste genommen. Wer schon angemeldet ist, bleibt dabei.`, 'Löschen', 'btn-red'))) return;
      await A.removeProfile(api, id, d.pid);
    },
    planRemove: (d) => A.savePlan(api, id, planOf(S()).filter((_, i) => i !== Number(d.i))),
    planAdd: (d) => {
      const g = getGame(d.game);
      return A.savePlan(api, id, [...planOf(S()), { id: d.game, rounds: g?.defaultRounds || 1 }]);
    },
    // Silvester: Mitternachts-Countdown am TV (js/core/midnight.js)
    midnightToggle: () => A.setMidnight(api, id, { midnightOff: S().meta?.midnightOff ? null : true }),
    midnightTest: async () => {
      if (!(await confirmDialog('Probelauf starten?', 'Auf dem TV läuft ein Countdown von 15 Sekunden mit Feuerwerk, danach geht es normal weiter.', 'Starten'))) return;
      await A.setMidnight(api, id, { midnightTest: api.TS });
      toast('🎆 Probelauf läuft auf dem TV', 'ok');
    },
    startGame: async (d) => {
      if (S().game) return toast('Es läuft schon ein Spiel.');
      const g = getGame(d.game);
      // Bei freier Wahl liegen alle Spiele nebeneinander – ein Fehltipp soll nichts starten
      if (d.ask && !(await confirmDialog(`${g.title} starten?`, 'Das Spiel erscheint sofort auf dem TV und auf den Handys.', '▶ Starten', 'btn-green'))) return;
      const src = await A.startGame(api, S(), d.game);
      toast(`${g.icon} ${g.title} gestartet${src === 'beispiel' ? ' (mit Beispielinhalten)' : ''}!`, 'ok');
      tab = 'control';
      render(S());
    },

    // Runden des laufenden Spiels
    gameRounds: (d) => {
      const ri = roundInfo(S());
      if (!ri) return;
      const n = ri.planned + Number(d.delta);
      if (n < Math.max(1, ri.manual ? ri.current : ri.done)) return toast('So viele Runden sind schon gespielt.');
      return A.setGameRounds(api, id, n).then(() => {
        if (Number(d.delta) > 0) toast(`＋ Zusatzrunde – jetzt ${n} ${n === 1 ? 'Runde' : 'Runden'}.`, 'ok');
      });
    },
    liveNextRound: () => {
      const ri = roundInfo(S());
      if (!ri || ri.current >= ri.planned) return;
      return A.nextLiveRound(api, id, ri.current + 1);
    },

    // Spielende
    roundPoint: (d) => api.transaction(`rooms/${id}/game/roundScores/${d.team}`, (v) => (Number(v) || 0) + Number(d.delta)),
    endGame: () => endGameFlow(),
    abortGame: async () => {
      if (!(await confirmDialog('Spiel abbrechen?', 'Das Spiel wird ohne Wertung beendet. Niemand bekommt Punkte.', 'Abbrechen ohne Wertung', 'btn-red'))) return;
      await A.closeGame(api, id);
    },
    closeGame: () => A.closeGame(api, id),

    // Punkte
    bonus: (d) => A.addBonus(api, id, d.team, Number(d.delta)),
    removeBonus: (d) => A.removeBonus(api, id, d.key),
    removeMatch: async (d) => {
      if (!(await confirmDialog('Wertung löschen?', 'Die Punkte dieses Spiels werden entfernt, spätere Spiele rücken nach.', 'Löschen', 'btn-red'))) return;
      await A.removeMatch(api, S(), d.key);
    },

    // Raum
    copy: (d) => copyText(d.text),
    feedback: () => openFeedback({ api, roomId: id, state: S, tab: () => tab }),
    fbDone: async (d) => {
      const f = feedbackList.find((x) => x.key === d.key);
      if (f) await api.update(`feedback/${d.key}`, { done: !f.done });
    },
    fbDelete: async (d) => {
      if (!(await confirmDialog('Feedback löschen?', 'Dieser Eintrag wird endgültig entfernt.', 'Löschen', 'btn-red'))) return;
      await api.remove(`feedback/${d.key}`);
    },
    fbCopy: () => copyText(feedbackText(feedbackList)),
    qr: async (d) => {
      qrOpen = qrOpen === d.which ? null : d.which;
      render(S());
    },
    makeActive: () => A.setActiveRoom(api, id).then(() => toast('Dieser Abend ist jetzt aktiv.', 'ok')),
    renewToken: async () => {
      const token = await A.renewHostToken(api, id);
      localStorage.setItem(tokenKey(id), token);
      history.replaceState(null, '', `#t=${token}`);
      toast('Neuer Moderations-Link erzeugt.', 'ok');
      render(S());
    },
    /** Inhalts-Editor eines Spiels (z. B. Bilder hochladen) als Vollbild-Dialog */
    editContent: async (d) => {
      const game = getGame(d.game);
      if (!game?.views.content) return;
      ensureStyles(game);
      const bd = document.createElement('div');
      bd.className = 'modal-backdrop content-editor-backdrop';
      bd.innerHTML = `
        <div class="modal panel content-editor">
          <div class="ce-head">
            <h2 class="script gold-text h-title">${esc(game.icon)} ${esc(game.title)}</h2>
            <button class="btn btn-sm btn-dark ce-close">✕ Schließen</button>
          </div>
          <div class="ce-body"></div>
        </div>`;
      document.body.append(bd);
      const ctx = makeCtx({ api, store, roomId: id, role: 'host' });
      const mod = await game.views.content();
      const cleanup = mod.default(bd.querySelector('.ce-body'), ctx);
      bd.querySelector('.ce-close').addEventListener('click', () => {
        try { cleanup?.(); } catch (e) { console.error(e); }
        bd.remove();
      });
    },
    clearContent: async (d) => {
      const g = getGame(d.game);
      const n = A.contentItems(S(), d.game)?.length || 0;
      const what = g?.contentLabel ? g.contentLabel(n) : `${n} Einträge`;
      if (!(await confirmDialog(`${g?.icon || ''} ${g?.title || 'Spiel'}: ${n === 1 ? '' : 'alle '}${what} löschen?`,
        `Alle eigenen Inhalte von „${g?.title || d.game}“ werden endgültig gelöscht – für alle Abende. Das lässt sich nicht rückgängig machen. Danach gelten wieder die Beispielinhalte.`,
        `🗑 ${what} löschen`, 'btn-red'))) return;
      await A.clearContent(api, d.game);
      toast(`${g?.title || 'Spiel'}: Inhalte gelöscht.`, 'ok');
    },
    clearPhotos: async () => {
      if (!(await confirmDialog('Alle Selfies löschen?', 'Die Selfies aller Spieler werden aus der Datenbank gelöscht. Es bleiben Ersatz-Symbole.', 'Löschen', 'btn-red'))) return;
      await A.clearPhotos(api, S());
      toast('Alle Selfies gelöscht.', 'ok');
    },
    endEvening: async () => {
      const running = !!S().game;
      if (!(await confirmDialog('Siegerehrung starten?',
        `Der Fernseher feiert das Siegerteam mit Podest, Konfetti und Siegerhymne, die Handys verabschieden sich und die Lobby wird geschlossen.${running ? ' Das laufende Spiel wird OHNE Wertung abgebrochen.' : ''} Punkte und Selfies bleiben erhalten – mit „↩ Zurück ins Spiel“ geht es danach weiter.`,
        '🏆 Siegerehrung', 'btn-red'))) return;
      await A.endEvening(api, id);
      tab = 'control'; localStorage.setItem('wx-host-tab', tab);
      toast('Siegerehrung läuft! 🏆', 'ok');
    },
    reopenEvening: async () => {
      await A.reopenEvening(api, id);
      toast('Zurück im Spiel.', 'ok');
    },
    newEvening: () => { location.href = 'host.html'; },
    demoReset: async () => {
      if (!(await confirmDialog('Demo zurücksetzen?', 'Alle Demo-Daten in diesem Browser werden gelöscht.', 'Zurücksetzen', 'btn-red'))) return;
      localStorage.removeItem('wx-demo-db');
      location.href = 'host.html';
    },
  });

  // Umbenennen & Verschieben (Eingabefelder / Auswahllisten)
  root.addEventListener('change', (e) => {
    const t = e.target;
    if (t.matches('[data-rename]')) A.renameTeam(api, id, t.dataset.rename, t.value).catch((err) => toast(fehlertext(err), 'bad'));
    if (t.matches('[data-move]')) A.movePlayer(api, id, t.dataset.move, t.value).catch((err) => toast(fehlertext(err), 'bad'));
    if (t.matches('#contentFile')) handleUpload(t);
    if (t.matches('.h-prof-photo-input')) handleProfilePhoto(t);
  });
  // Profil hinzufügen (Name + Enter oder Knopf)
  root.addEventListener('submit', async (e) => {
    if (!e.target.matches('.h-prof-add')) return;
    e.preventDefault();
    const input = e.target.querySelector('input');
    const name = input.value.trim();
    if (!name) return;
    const taken = profileList(S()).some((p) => p.name.trim().toLowerCase() === name.toLowerCase());
    if (taken) return toast('Diesen Namen gibt es schon.', 'bad');
    try {
      await A.addProfile(api, S(), name);
      input.value = '';
      input.focus();
    } catch (err) { toast(fehlertext(err), 'bad'); }
  });

  async function handleProfilePhoto(input) {
    const file = input.files?.[0];
    const pid = input.dataset.pid;
    input.value = '';
    if (!file) return;
    try {
      const photo = await openSelfieEditor(file);
      if (photo) await A.setProfilePhoto(api, id, pid, photo);
    } catch (err) { toast(err.message || 'Das Foto ging leider nicht.', 'bad'); }
  }
  root.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.target.matches('[data-rename]')) e.target.blur();
  });

  async function handleUpload(input) {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    try {
      const raw = JSON.parse(await file.text());
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('Die Datei muss ein JSON-Objekt sein: { "poker-face": [ … ] }');
      const report = await A.uploadContent(api, raw, GAMES);
      await modal({
        title: 'Inhalte hochgeladen',
        html: report.length
          ? `<ul class="h-report">${report.map((r) => `<li class="${r.ok ? 'ok' : 'bad'}">${r.ok ? '✅' : '⚠️'} ${esc(r.text)}</li>`).join('')}</ul>`
          : '<p>In der Datei wurde kein bekanntes Spiel gefunden.</p>',
      });
    } catch (err) {
      toast(err instanceof SyntaxError ? 'Die Datei ist kein gültiges JSON.' : fehlertext(err), 'bad');
    }
  }

  /* ---------------- Spielende ---------------- */
  async function endGameFlow() {
    const s = S();
    const { leaders, unique, best } = gameLeaders(s);
    const n = nextMatchNo(s);
    const pts = pointsFor(s, n, s.game?.id);
    if (unique) {
      const t = s.teams[leaders[0]];
      const ok = await modal({
        title: 'Spiel werten?',
        html: `<p class="h-big"><span class="team-swatch" style="--team:${teamColor(t)}"></span> Sieger: <b>${esc(t.name)}</b> mit ${best} im Spiel.</p>
               <p>Das ist Spiel ${n} → <b>+${pointsText(pts)}</b> für die Gesamtwertung.</p>`,
        buttons: [{ label: 'Weiterspielen', value: false, cls: 'btn-dark' }, { label: '🏆 Werten', value: true, cls: 'btn-green' }],
      });
      if (ok) await A.finishGame(api, s, leaders[0]);
    } else {
      const names = leaders.map((l) => s.teams[l]?.name).join(' und ');
      const ok = await modal({
        title: 'Gleichstand!',
        html: `<p><b>${esc(names)}</b> liegen mit ${best} gleichauf. Gespielt wird, bis es einen eindeutigen Sieger gibt.</p>`,
        buttons: [{ label: 'Weiterspielen', value: false, cls: 'btn-dark' }, { label: '⚡ Tiebreak starten', value: true }],
      });
      if (ok) {
        await A.startTiebreak(api, id, leaders);
        toast('Tiebreak! Nur noch diese Teams spielen.', 'ok');
      }
    }
  }

  /* ---------------- Spielmodul montieren ---------------- */
  let mountedKey = null;
  let unmount = null;
  function syncModule(s) {
    const g = s.game;
    const key = g ? `${g.id}:${g.startedAt}` : null;
    if (key === mountedKey) return;
    unmount?.();
    unmount = null;
    mountedKey = key;
    if (!g) return;
    const ctx = makeCtx({ api, store, roomId: id, role: 'host' });
    mountGameView('host', $('.ctl-game-module', root), ctx, g.id).then((un) => {
      if (mountedKey === key) unmount = un; else un();
    });
  }

  /* =====================================================================
     RENDERN
     ===================================================================== */
  function render(s) {
    if (!s.loaded) return;
    if (!s.meta) {
      app.innerHTML = `<div class="h-center"><div class="panel">Dieser Raum existiert nicht (mehr). <a class="btn" href="host.html">Zur Übersicht</a></div></div>`;
      return;
    }
    const view = s.meta.view || 'lobby';

    // Kopf
    patch($('.h-room', root), `<span class="label muted">Abend</span> <b>${esc(s.meta.name)}</b>
      <span class="h-pill ${s.meta.lobbyOpen ? 'ok' : ''}">${s.meta.lobbyOpen ? 'Lobby offen' : 'Lobby zu'}</span>`);
    root.querySelectorAll('[data-action="view"]').forEach((b) => b.classList.toggle('is-on', b.dataset.view === view));
    root.querySelectorAll('.h-tab').forEach((b) => b.classList.toggle('is-on', b.dataset.tab === tab));
    root.querySelectorAll('.h-sec').forEach((x) => { x.hidden = x.dataset.sec !== tab; });

    const pending = playerList(s.players).filter((p) => !p.approved);
    const badge = $('#pendingBadge');
    badge.hidden = !pending.length;
    badge.textContent = pending.length;

    // Steuerung
    $('.ctl-ended', root).hidden = view !== 'ended';
    if (view === 'ended') renderEndedCtl(s);
    $('.ctl-lobby', root).hidden = !(view === 'lobby' && !s.game);
    $('.ctl-hub', root).hidden = !(view === 'hub' && !s.game);
    $('.ctl-game', root).hidden = !s.game;
    if (view === 'lobby' && !s.game) renderLobbyCtl(s, pending);
    if (view === 'hub' && !s.game) renderHubCtl(s);
    if (s.game) renderGameCtl(s);
    syncModule(s);

    if (tab === 'plan') renderPlan(s);
    if (tab === 'teams') renderTeams(s, pending);
    if (tab === 'points') renderPoints(s);
    if (tab === 'room') renderRoom(s);
  }

  /* ---------- Steuerung: Lobby ---------- */
  function renderLobbyCtl(s, pending) {
    const players = playerList(s.players).filter((p) => p.approved);
    const online = players.filter((p) => isOnline(s.presence, p.uid)).length;
    patch($('.ctl-lobby', root), `
      <div class="panel h-card">
        <h2 class="script gold-text h-title">Lobby</h2>
        <p class="h-stat"><b>${players.length}</b> Spieler · <b>${online}</b> online
          ${pending.length ? ` · <b class="warn">${pending.length}</b> warten auf Freigabe` : ''}</p>
        <div class="h-actions">
          <button class="btn ${s.meta.lobbyOpen ? 'btn-dark' : 'btn-green'}" data-action="lobbyToggle">
            ${s.meta.lobbyOpen ? '🔒 Lobby schließen' : '🔓 Lobby öffnen'}</button>
          <button class="btn btn-dark" data-action="shuffle">🎲 Zufällig verteilen</button>
          ${pending.length ? `<button class="btn" data-action="tab" data-tab="teams">✋ Freigaben (${pending.length})</button>` : ''}
        </div>
        ${unassigned(s)}
        <hr class="divider-gold">
        ${teamOverview(s)}
        <hr class="divider-gold">
        ${s.meta.openAt || s.meta.showAt ? `
        <button class="btn btn-lg btn-block btn-green" data-action="startShow">🎬 Show starten!</button>
        <p class="muted small">Auf dem TV fällt der Vorhang, dann läuft der Opener mit allen Teams und Spielern (1:25) – danach kommt die Hauptseite.
          Ohne Opener weiter: oben „Hauptseite“.</p>` : `
        <button class="btn btn-lg btn-block btn-green" data-action="openEvening">🎭 Abend starten – Vorhang auf!</button>
        <p class="muted small">Auf dem TV steht noch „Gleich geht’s los …“. Mit dem Knopf hebt sich der Vorhang, und das Anmeldebild mit QR-Code und Musik erscheint.
          Danach: Gäste anmelden lassen, Teams verteilen, dann „🎬 Show starten!“.</p>`}
      </div>`);
  }

  /** Gäste ohne Team – mit einem Tipp aufs Team zuteilen. */
  function unassigned(s) {
    const list = playerList(s.players).filter((p) => p.approved && (!p.teamId || !s.teams[p.teamId]));
    if (!list.length) return '';
    const teams = sortedTeams(s.teams);
    return `
      <div class="h-assign">
        <h3 class="label gold-text h-h3">🧭 Noch ohne Team (${list.length}) – antippen, wohin</h3>
        ${list.map((p) => `
          <div class="h-assign-row">
            <span class="h-player-name">${face(s.photos[p.uid], p.emoji, 'face-md')} ${esc(p.name)}</span>
            <span class="h-assign-btns">${teams.map((t) => `
              <button class="btn btn-sm h-assign-btn" style="--team:${teamColor(t)}" data-action="assign" data-uid="${p.uid}" data-team="${t.id}">
                <span class="team-swatch"></span> ${esc(t.name)}</button>`).join('')}</span>
          </div>`).join('')}
      </div>`;
  }

  function teamOverview(s) {
    return `<div class="h-teamgrid">${sortedTeams(s.teams).map((t) => {
      const members = playerList(s.players, t.id).filter((p) => p.approved);
      return `
        <div class="h-team" style="--team:${teamColor(t)}">
          <div class="h-team-name"><span class="team-swatch"></span>${esc(t.name)} <span class="muted">(${members.length})</span></div>
          <div class="h-members">${members.map((p) => `
            <span class="chip ${isOnline(s.presence, p.uid) ? '' : 'is-offline'}">${face(s.photos[p.uid], p.emoji, 'face-sm')} ${esc(p.name)}</span>`).join('') || '<span class="muted">noch leer</span>'}
          </div>
        </div>`;
    }).join('')}</div>`;
  }

  /* ---------- Steuerung: Hauptseite (Ablauf statt Glücksrad) ---------- */
  function renderHubCtl(s) {
    const next = nextPlanned(s);
    const nextDef = next ? getGame(next.id) : null;
    const n = nextMatchNo(s);
    const open = isFreeChoice(s) ? planOf(s).filter((e) => !lastMatchOf(s, e.id)) : [];
    patch($('.ctl-hub', root), `
      <div class="panel h-card">
        <h2 class="script gold-text h-title">${open.length ? 'Was spielen wir?' : 'Als Nächstes'}</h2>
        ${open.length ? `
          <div class="label muted">Spiel ${n}${scoringOf(s).finale ? '' : ` · Sieg = ${pointsText(pointsFor(s, n))}`}</div>
          <div class="h-choice">${open.map((e) => {
            const g = getGame(e.id);
            return `<button class="btn btn-green" data-action="startGame" data-ask="1" data-game="${e.id}"><span>${esc(g.icon)} ${esc(g.title)}</span><small>${e.rounds} ${e.rounds === 1 ? 'Runde' : 'Runden'}</small></button>`;
          }).join('')}</div>
          <p class="muted small">Auf dem TV sind alle Namen zu sehen. Tippe an, was als Nächstes gespielt wird.</p>` : nextDef ? `
          <div class="h-picked">
            <span class="h-picked-icon">${esc(nextDef.icon)}</span>
            <div><div class="label muted">Spiel ${n} · ${next.rounds} ${next.rounds === 1 ? 'Runde' : 'Runden'} · Sieg = ${pointsText(pointsFor(s, n, next.id))}</div>
              <div class="h-picked-name">${esc(nextDef.title)}</div></div>
          </div>
          <button class="btn btn-lg btn-block btn-green" data-action="startGame" data-game="${next.id}">▶ ${esc(nextDef.title)} aufrufen &amp; starten</button>
          ${nextDef.noContent ? '' : `<button class="btn btn-dark btn-block" data-action="editPicks" data-game="${next.id}">📋 Inhalte prüfen: ${pickedIds(s, next.id).length ? `${pickedIds(s, next.id).length} ausgewählt` : '🎲 zufällig'}</button>`}
          <p class="muted small">Auf dem TV wird die Kachel erst beim Aufrufen aufgedeckt.</p>` : `
          <p>🏁 Alle Spiele im Ablauf sind gespielt. Im Reiter 🗓 Ablauf könnt ihr ein Spiel nochmal starten – oder zur 🏆 Siegerehrung.</p>`}
        <button class="btn btn-dark btn-block" data-action="tab" data-tab="plan">🗓 Ablauf ansehen &amp; ändern</button>
      </div>
      <div class="h-actions">
        <button class="btn btn-dark" data-action="view" data-view="lobby">◀ Zurück zur Lobby</button>
        <button class="btn btn-red" data-action="endEvening">🏆 Siegerehrung</button>
      </div>`);
  }

  /* ---------- 🗓 Ablauf: Punkte-Regel, Spiele, Reihenfolge, Runden ---------- */
  function renderPlan(s) {
    const plan = planOf(s);
    const free = isFreeChoice(s);
    const next = free ? null : nextPlanned(s);
    const extra = unplannedGames(s);
    const sc = scoringOf(s);
    const contentInfo = (g) => {
      if (g.noContent) return 'Ohne Inhalte – läuft live im Raum';
      const own = A.contentItems(s, g.id);
      return own?.length ? `Eigene Inhalte: ${esc(g.contentLabel(own.length))}` : '<span class="warn">Beispielinhalte</span> (eigene unter ⚙️ Raum → Inhalte)';
    };
    const rows = plan.map((e, i) => {
      const g = getGame(e.id);
      const m = lastMatchOf(s, e.id);
      const wt = m ? s.teams[m.winnerTeamId] : null;
      const revealed = !!s.meta?.revealed?.[e.id];
      const status = m
        ? `<span class="h-pill ok">✓ Spiel ${m.matchNo}: ${esc(wt?.name || '?')} +${m.points}</span>`
        : free ? '' : revealed ? '<span class="h-pill">aufgerufen</span>' : '<span class="h-pill">verdeckt</span>';
      return `
        <div class="h-plan-row ${m ? 'is-done' : ''} ${next?.id === e.id ? 'is-next' : ''}">
          <div class="h-plan-pos">${i + 1}</div>
          <span class="h-game-icon">${esc(g.icon)}</span>
          <div class="h-game-text">
            <b>${esc(g.title)}</b> ${status}
            ${m || (free && !(sc.finale && isFinale(s, e.id))) ? '' : free ? '<span class="h-pill warn">Finale ×2</span>' : `<span class="h-pill ${isFinale(s, e.id) && sc.finale ? 'warn' : ''}">Sieg = ${pointsText(pointsFor(s, i + 1, e.id))}${isFinale(s, e.id) && sc.finale ? ' · Finale ×2' : ''}</span>`}
            <div class="muted small">${esc(g.roundUnit || '')} · ${contentInfo(g)}</div>
            ${g.noContent ? '' : `<button class="btn btn-sm btn-dark h-pick-btn" data-action="editPicks" data-game="${e.id}">📋 Inhalte: ${pickedIds(s, e.id).length ? `<b>${pickedIds(s, e.id).length} ausgewählt</b>` : '🎲 zufällig'}${catsText(g, s)}</button>`}
          </div>
          <div class="h-plan-ctrls">
          <div class="h-plan-rounds" title="Runden">
            <button class="btn btn-sm btn-dark btn-icon" data-action="planRounds" data-i="${i}" data-delta="-1" ${e.rounds <= 1 ? 'disabled' : ''} aria-label="Eine Runde weniger">−</button>
            <span class="h-plan-rval"><b>${e.rounds}</b><span class="muted small">${e.rounds === 1 ? 'Runde' : 'Runden'}</span></span>
            <button class="btn btn-sm btn-icon" data-action="planRounds" data-i="${i}" data-delta="1" aria-label="Eine Runde mehr">+</button>
          </div>
          <div class="h-plan-move">
            <button class="btn btn-sm btn-dark btn-icon" data-action="planMove" data-i="${i}" data-dir="-1" ${i === 0 ? 'disabled' : ''} aria-label="Nach oben">▲</button>
            <button class="btn btn-sm btn-dark btn-icon" data-action="planMove" data-i="${i}" data-dir="1" ${i === plan.length - 1 ? 'disabled' : ''} aria-label="Nach unten">▼</button>
          </div>
          <div class="h-plan-acts">
            <button class="btn btn-sm" data-action="startGame" data-game="${e.id}">▶ Starten</button>
            ${m ? '' : `<button class="btn btn-sm btn-dark" data-action="planRemove" data-i="${i}" title="Aus dem Ablauf nehmen">✕</button>`}
          </div>
          </div>
        </div>`;
    }).join('');
    const total = plan.reduce((n, e, i) => n + pointsFor(s, i + 1, e.id), 0);
    // Einmal aufbauen: Teil, der neu gezeichnet wird, und die Profil-Karte mit festem Eingabefeld
    // (patch() wartet sonst, solange im Namensfeld getippt wird)
    if (!sec('plan').querySelector('.plan-body')) {
      sec('plan').innerHTML = `<div class="plan-body"></div>
        <div class="panel h-card">
          <h2 class="script gold-text h-title">👤 Mitspieler vorab</h2>
          <p class="muted small">Wer kommt? Am Handy tippen die Gäste dann nur noch ihren Namen an. Team (Farbpunkt) und 📷 Foto sind freiwillig – das Foto kann der Gast am Handy durch ein Selfie ersetzen.</p>
          <div class="h-prof-list"></div>
          <form class="h-prof-add" autocomplete="off">
            <input class="field" maxlength="24" placeholder="Name, z. B. Tante Gisela" enterkeyhint="done">
            <button type="submit" class="btn">＋ Hinzufügen</button>
          </form>
        </div>`;
    }
    patch(sec('plan').querySelector('.h-prof-list'), profileRows(s));
    const tpls = templateList(s);
    const playedN = Object.values(s.library?._gespielt || {}).reduce((n, g) => n + Object.keys(g || {}).length, 0);
    const dateTxt = (ts) => (ts ? new Date(ts).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '');
    patch(sec('plan').querySelector('.plan-body'), `
      <div class="panel h-card">
        <h2 class="script gold-text h-title">💾 Vorlagen</h2>
        <p class="muted small">Einen eingerichteten Abend speichern und später wieder laden – z. B. für Silvester.</p>
        ${tpls.length ? `<div class="h-tpl-list">${tpls.map((t) => `
          <div class="h-tpl-row">
            <div class="h-tpl-text"><b>${esc(t.name)}</b> <span class="muted small">${esc(dateTxt(t.savedAt))}</span>
              <div class="muted small">${esc(templateSummary(t))}</div></div>
            <button class="btn btn-sm" data-action="tplLoad" data-tid="${t.id}">📥 Laden</button>
            <button class="btn btn-sm btn-dark" data-action="tplDelete" data-tid="${t.id}" title="Vorlage löschen">🗑</button>
          </div>`).join('')}</div>` : ''}
        <div class="h-actions">
          <button class="btn btn-dark" data-action="tplSave">💾 Diesen Abend als Vorlage speichern</button>
          ${playedN ? `<button class="btn btn-sm btn-dark" data-action="playedClear">🧹 „Schon dran“-Markierungen löschen (${playedN})</button>` : ''}
        </div>
      </div>
      <div class="panel h-card">
        <h2 class="script gold-text h-title">🏆 Punkte für den ganzen Abend</h2>
        <div class="seg h-score-mode">
          <button class="seg-btn ${sc.mode === 'steigend' ? 'is-on' : ''}" data-action="scoringMode" data-mode="steigend">📈 Steigend 1, 2, 3 …</button>
          <button class="seg-btn ${sc.mode === 'gleich' ? 'is-on' : ''}" data-action="scoringMode" data-mode="gleich">🟰 Jedes Spiel gleich</button>
        </div>
        ${sc.mode === 'gleich' ? `
          <div class="h-plan-rounds h-score-each">
            <button class="btn btn-sm btn-dark btn-icon" data-action="scoringEach" data-delta="-1" ${sc.each <= 1 ? 'disabled' : ''} aria-label="Ein Punkt weniger">−</button>
            <span class="h-plan-rval"><b>${sc.each}</b><span class="muted small">${sc.each === 1 ? 'Punkt' : 'Punkte'} pro Spiel</span></span>
            <button class="btn btn-sm btn-icon" data-action="scoringEach" data-delta="1" ${sc.each >= MAX_EACH ? 'disabled' : ''} aria-label="Ein Punkt mehr">+</button>
          </div>` : '<p class="muted small">Spiel 1 bringt 1 Punkt, Spiel 2 bringt 2 Punkte … – spätere Spiele zählen mehr.</p>'}
        <label class="h-check">
          <input type="checkbox" data-action="scoringFinale" ${sc.finale ? 'checked' : ''}>
          <span><b>Finale doppelt</b> – das letzte Spiel im Ablauf zählt doppelt</span>
        </label>
        <p class="muted small">Im ganzen Abend zu holen: <b>${total}</b> Punkte. Eine Änderung gilt auch für schon gewertete Spiele.</p>
      </div>
      <div class="panel h-card">
        <h2 class="script gold-text h-title">🗓 Ablauf des Abends</h2>
        <label class="h-check">
          <input type="checkbox" data-action="freeChoice" ${free ? 'checked' : ''}>
          <span><b>Freie Wahl</b> – der TV zeigt alle Spielnamen von Anfang an, du suchst jedes Mal das nächste Spiel aus</span>
        </label>
        <p class="muted small">Reihenfolge mit ▲▼, Runden mit −/+. Mit ▶ Starten geht ein Spiel auch außer der Reihe los.</p>
        <div class="h-plan">${rows || '<p class="muted">Kein Spiel im Ablauf.</p>'}</div>
        ${extra.length ? `
          <div class="h-plan-add">
            <span class="label muted">Hinzufügen:</span>
            ${extra.map((g) => `<button class="btn btn-sm btn-dark" data-action="planAdd" data-game="${g.id}">＋ ${esc(g.icon)} ${esc(g.title)}</button>`).join('')}
          </div>` : ''}
      </div>
`);
  }

  const selfieCount = (s) => Object.keys(s.photos || {}).filter((k) => !isProfilePhotoKey(k)).length;

  /** 👤 Mitspieler vorab: Zeilen mit Name, Team und Foto. */
  function profileRows(s) {
    const teams = sortedTeams(s.teams);
    const list = profileList(s);
    const rows = list.map((p) => {
      const uid = claimedBy(s, p);
      const photo = profilePhoto(s, p.id);
      return `
        <div class="h-prof-row ${uid ? 'is-claimed' : ''}">
          ${face(photo || (uid ? s.photos[uid] : null), '👤', 'face-md')}
          <div class="h-prof-name"><b>${esc(p.name)}</b>
            <span class="h-pill ${uid ? 'ok' : ''}">${uid ? '✔ angemeldet' : 'noch nicht da'}</span></div>
          <div class="h-prof-teams" title="Team (freiwillig)">
            ${teams.map((t) => `<button class="h-prof-team ${p.teamId === t.id ? 'is-on' : ''}" style="--team:${teamColor(t)}"
              data-action="profileTeam" data-pid="${p.id}" data-team="${t.id}" aria-label="${esc(t.name)}" title="${esc(t.name)}"><span class="team-swatch"></span></button>`).join('')}
          </div>
          <div class="h-prof-acts">
            <label class="btn btn-sm btn-dark" title="Foto vorab">📷<input type="file" class="h-prof-photo-input" data-pid="${p.id}" accept="image/*" hidden></label>
            ${photo ? `<button class="btn btn-sm btn-dark" data-action="profilePhotoRemove" data-pid="${p.id}" title="Foto entfernen">🚫</button>` : ''}
            <button class="btn btn-sm btn-dark" data-action="profileRemove" data-pid="${p.id}" title="Profil löschen">✕</button>
          </div>
        </div>`;
    }).join('');
    return rows || '<p class="muted">Noch niemand angelegt – dann tippen alle ihren Namen selbst ein.</p>';
  }

  /* ---------- 📋 Inhalte auswählen (Dialog) ---------- */
  /** „ · ⭐🦸 “ – gewählte Kategorien kurz für die Ablauf-Zeile. */
  function catsText(game, s) {
    if (!game.categories) return '';
    const cs = pickedCats(s, game.id).map((c) => game.categories.find((k) => k.id === c)).filter(Boolean);
    return cs.length ? ` · ${cs.map((k) => k.icon).join('')}` : '';
  }

  async function openPicker(gameId) {
    const game = getGame(gameId);
    if (!game || game.noContent) return;
    let items;
    try { items = await A.pickableContent(S(), gameId); } catch (err) { return toast(fehlertext(err), 'bad'); }
    if (!items.length) return toast('Für dieses Spiel gibt es keine Inhalte.', 'bad');
    const own = A.contentItems(S(), gameId).length > 0;
    const byId = new Map(items.map((it) => [itemId(it), it]));
    let sel = pickedIds(S(), gameId).filter((x) => byId.has(x));
    let filter = '';
    const cats = game.categories || null;
    let selCats = cats ? pickedCats(S(), gameId).filter((c) => cats.some((k) => k.id === c)) : [];
    const catLabel = (it) => { const k = cats?.find((c) => c.id === catOf(game, it)); return k ? `${k.icon} ` : ''; };

    const bd = document.createElement('div');
    bd.className = 'modal-backdrop content-editor-backdrop';
    bd.innerHTML = `
      <div class="modal panel content-editor pk">
        <div class="ce-head">
          <h2 class="script gold-text h-title">${esc(game.icon)} ${esc(game.title)}: Inhalte</h2>
          <button class="btn btn-sm btn-dark" data-pk="close">✕</button>
        </div>
        <p class="muted small">${own ? '' : '<span class="warn">Beispielinhalte</span> – eigene unter ⚙️ Raum → Inhalte. '}Anhaken, was gespielt werden soll; Reihenfolge mit ▲▼. Nichts angehakt = 🎲 zufällig. „schon dran“ = an einem früheren Abend eingeplant. Sind mehr Runden geplant als angehakt, wird der Rest zufällig ergänzt.</p>
        <div class="pk-info"></div>
        ${cats ? '<div class="pk-cats"></div>' : ''}
        <div class="ce-body pk-body">
          <div class="pk-sel"></div>
          <input class="field pk-filter" placeholder="🔍 Suchen …" ${items.length > 12 ? '' : 'hidden'}>
          <div class="pk-all"></div>
        </div>
        <div class="h-actions pk-foot">
          <button class="btn btn-dark" data-pk="random">🎲 Alles zufällig</button>
          <button class="btn btn-green" data-pk="save">✔ Übernehmen</button>
        </div>
      </div>`;
    document.body.append(bd);
    const $$ = (q) => bd.querySelector(q);

    const draw = () => {
      const s = S();
      const per = perRound(game, s);
      const planned = planOf(s).find((e) => e.id === gameId)?.rounds;
      const need = per && sel.length ? Math.ceil(sel.length / per) : 0;
      const full = per ? Math.floor(sel.length / per) : 0;
      $$('.pk-info').innerHTML = sel.length
        ? `<b>${sel.length} ausgewählt</b>${per ? ` → reicht für ${full} ${full === 1 ? 'Runde' : 'Runden'}${per > 1 ? ` (${per} pro Runde)` : ''}` : ''}${planned ? ` · geplant: ${planned}` : ''}${planned && need > planned ? ` → <b>wird auf ${need} erhöht</b>` : ''}`
        : '🎲 Zufällig – nichts angehakt.';
      if (cats) {
        $$('.pk-cats').innerHTML = `<div class="label muted">Kategorien – zufällig nur aus den markierten (keine markiert = alle)</div>
          <div class="pk-cat-row">${cats.map((k) => {
            const n = items.filter((it) => catOf(game, it) === k.id).length;
            return `<button class="btn btn-sm ${selCats.includes(k.id) ? 'btn-green' : 'btn-dark'}" data-pk="cat" data-cat="${k.id}" ${n ? '' : 'disabled'}>${k.icon} ${esc(k.label)} (${n})</button>`;
          }).join('')}</div>`;
      }
      $$('.pk-sel').innerHTML = sel.length ? '<div class="label muted">Reihenfolge</div>' + sel.map((x, i) => `
        <div class="pk-row is-on">
          <span class="pk-no">${i + 1}</span><span class="pk-text">${esc(catLabel(byId.get(x)) + itemLabel(byId.get(x)))}</span>
          <button class="btn btn-sm btn-dark btn-icon" data-pk="up" data-i="${i}" ${i === 0 ? 'disabled' : ''} aria-label="Nach oben">▲</button>
          <button class="btn btn-sm btn-dark btn-icon" data-pk="down" data-i="${i}" ${i === sel.length - 1 ? 'disabled' : ''} aria-label="Nach unten">▼</button>
          <button class="btn btn-sm btn-dark btn-icon" data-pk="toggle" data-id="${esc(x)}" aria-label="Entfernen">✕</button>
        </div>`).join('') : '';
      const f = filter.trim().toLowerCase();
      const shownItems = items.filter((it) => !selCats.length || selCats.includes(catOf(game, it)));
      $$('.pk-all').innerHTML = `<div class="label muted">${selCats.length ? 'In den markierten Kategorien' : 'Alle'} (${shownItems.length})</div>` + shownItems
        .filter((it) => !f || itemLabel(it).toLowerCase().includes(f))
        .map((it) => {
          const x = itemId(it);
          const on = sel.includes(x);
          const pl = playedInfo(S(), gameId, x);
          return `<button class="pk-row ${on ? 'is-on' : ''} ${pl ? 'is-played' : ''}" data-pk="toggle" data-id="${esc(x)}">
            <span class="pk-box">${on ? '✔' : ''}</span><span class="pk-text">${esc(catLabel(it) + itemLabel(it))}</span>
            ${pl ? `<span class="pk-played">schon dran${pl.abend ? `: ${esc(pl.abend)}` : ''}</span>` : ''}</button>`;
        }).join('');
    };

    let unsubPk = () => {};
    const close = () => { unsubPk(); bd.remove(); };
    unsubPk = store.subscribe(() => { if (bd.isConnected) draw(); });
    bd.addEventListener('input', (e) => { if (e.target.matches('.pk-filter')) { filter = e.target.value; draw(); } });
    bd.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-pk]');
      if (!b) { if (e.target === bd) close(); return; }
      const act = b.dataset.pk;
      if (act === 'close') return close();
      if (act === 'toggle') {
        const x = b.dataset.id;
        sel = sel.includes(x) ? sel.filter((y) => y !== x) : [...sel, x];
      }
      if (act === 'up' || act === 'down') {
        const i = Number(b.dataset.i);
        const j = act === 'up' ? i - 1 : i + 1;
        if (j >= 0 && j < sel.length) [sel[i], sel[j]] = [sel[j], sel[i]];
      }
      if (act === 'random') { sel = []; selCats = []; }
      if (act === 'cat') {
        const c = b.dataset.cat;
        selCats = selCats.includes(c) ? selCats.filter((y) => y !== c) : [...selCats, c];
      }
      if (act === 'save') {
        try {
          await A.savePicks(api, id, gameId, sel);
          if (cats) await A.saveCats(api, id, gameId, selCats);
          // Mehr angehakt als Runden geplant → Runden erhöhen
          const per = perRound(game, S());
          const plan = planOf(S());
          const e2 = plan.find((x) => x.id === gameId);
          const need = per && sel.length ? Math.ceil(sel.length / per) : 0;
          if (e2 && need > e2.rounds) { e2.rounds = Math.min(MAX_ROUNDS, need); await A.savePlan(api, id, plan); }
          toast(sel.length ? `${game.title}: ${sel.length} ausgewählt.` : `${game.title}: zufällig${selCats.length ? ` aus ${selCats.length} ${selCats.length === 1 ? 'Kategorie' : 'Kategorien'}` : ''}.`, 'ok');
          return close();
        } catch (err) { return toast(fehlertext(err), 'bad'); }
      }
      draw();
    });
    draw();
  }

  /* ---------- Steuerung: Abend beendet ---------- */
  function renderEndedCtl(s) {
    const rk = ranking(s);
    const photos = selfieCount(s);
    patch($('.ctl-ended', root), `
      <div class="panel h-card">
        <h2 class="script gold-text h-title">🏆 Siegerehrung</h2>
        <p>Der Fernseher feiert das Siegerteam, die Handys verabschieden sich. Wollt ihr doch weiterspielen: „↩ Zurück ins Spiel“.</p>
        <div class="h-end-rank">
          ${rk.map((t) => `<div class="h-end-row" style="--team:${teamColor(t)}"><b>${t.place}.</b> <span class="team-swatch"></span> ${esc(t.name)} <span class="muted">· ${t.points} ${t.points === 1 ? 'Punkt' : 'Punkte'}</span></div>`).join('')}
        </div>
        <div class="h-actions">
          <button class="btn" data-action="reopenEvening">↩ Zurück ins Spiel</button>
          ${photos ? `<button class="btn btn-dark" data-action="clearPhotos">🗑 Alle Selfies löschen (${photos})</button>` : ''}
          <button class="btn btn-dark" data-action="newEvening">＋ Neuen Abend anlegen</button>
        </div>
      </div>`);
  }

  /* ---------- Steuerung: laufendes Spiel ---------- */
  function renderGameCtl(s) {
    const g = s.game;
    const def = getGame(g.id);
    patch($('.ctl-game-head', root), `
      <div class="panel h-gamehead">
        <span class="h-game-icon">${esc(def?.icon || '🎲')}</span>
        <div>
          <div class="label muted">Spiel ${g.matchNo} · um ${pointsText(g.points ?? pointsFor(s, g.matchNo, g.id))}</div>
          <div class="script gold-text h-title">${esc(def?.title || g.id)}</div>
        </div>
        ${g.contentSource === 'beispiel' ? '<span class="h-pill warn">Beispielinhalte</span>' : ''}
        ${s.meta.view !== 'game' ? '<button class="btn btn-sm" data-action="view" data-view="game">📺 Auf TV zeigen</button>' : ''}
      </div>`);

    const tb = g.tiebreakTeams;
    const rows = sortedTeams(s.teams).map((t) => {
      const out = tb && !tb[t.id];
      return `
        <div class="h-score-row ${out ? 'is-out' : ''}" style="--team:${teamColor(t)}">
          <span class="team-swatch"></span>
          <span class="h-score-name">${esc(t.name)}</span>
          <button class="btn btn-sm btn-dark btn-icon" data-action="roundPoint" data-team="${t.id}" data-delta="-1" ${g.phase === 'result' ? 'disabled' : ''}>−</button>
          <span class="h-score-val">${Number(g.roundScores?.[t.id]) || 0}</span>
          <button class="btn btn-sm btn-icon" data-action="roundPoint" data-team="${t.id}" data-delta="1" ${g.phase === 'result' ? 'disabled' : ''}>+</button>
        </div>`;
    }).join('');

    let foot;
    if (g.phase === 'result') {
      const w = s.teams[g.winnerTeamId];
      foot = `
        <div class="h-winner" style="--team:${teamColor(w)}">🏆 Sieger: <b>${esc(w?.name)}</b> · +${g.points}</div>
        <button class="btn btn-lg btn-block btn-green" data-action="closeGame">Zurück zur Hauptseite ▶</button>`;
    } else {
      foot = `
        <button class="btn btn-lg btn-block" data-action="endGame">🏁 Spiel beenden &amp; werten</button>
        <button class="btn btn-sm btn-dark btn-block" data-action="abortGame">✖ Abbrechen ohne Wertung</button>`;
    }
    const ri = roundInfo(s);
    const live = g.phase !== 'result' && !tb;
    const roundsBox = ri ? `
        <div class="h-rounds ${ri.finished && !ri.manual && live ? 'is-finished' : ''}">
          <div class="h-rounds-row">
            <span class="label muted">Runde</span>
            <b class="h-rounds-val">${ri.finished && !ri.manual ? ri.planned : ri.current} / ${ri.planned}</b>
            <button class="btn btn-sm btn-dark btn-icon" data-action="gameRounds" data-delta="-1" ${ri.planned <= 1 || !live ? 'disabled' : ''} aria-label="Eine Runde weniger">−</button>
            <button class="btn btn-sm" data-action="gameRounds" data-delta="1" ${live ? '' : 'disabled'}>＋ Zusatzrunde</button>
          </div>
          ${ri.manual && live && ri.current < ri.planned ? `<button class="btn btn-block btn-green" data-action="liveNextRound">▶ Runde ${ri.current + 1} starten</button>` : ''}
          ${ri.manual && live && ri.current >= ri.planned ? '<p class="small">Das ist die letzte Runde – danach werten.</p>' : ''}
          ${!ri.manual && ri.finished && live ? `<p class="h-rounds-done">🏁 ${ri.planned === 1 ? "Die Runde ist" : `Alle ${ri.planned} Runden sind`} gespielt – jetzt werten oder ＋ Zusatzrunde.</p>` : ''}
        </div>
        <hr class="divider-gold">` : '';
    patch($('.ctl-game-core', root), `
      <div class="panel h-card">
        ${roundsBox}
        <h3 class="label gold-text h-h3">Spielstand ${tb ? '<span class="h-pill warn">Tiebreak</span>' : ''}</h3>
        <div class="h-scores">${rows}</div>
        <hr class="divider-gold">
        ${foot}
      </div>`);
  }

  /* ---------- Tab: Teams ---------- */
  function renderTeams(s, pending) {
    const teams = sortedTeams(s.teams);
    const teamOptions = (sel) => `<option value="">– ohne Team –</option>` +
      teams.map((t) => `<option value="${t.id}" ${t.id === sel ? 'selected' : ''}>${esc(t.name)}</option>`).join('');
    const playerRow = (p) => `
      <div class="h-player">
        <span class="dot ${isOnline(s.presence, p.uid) ? 'on' : ''}"></span>
        <span class="h-player-name">${face(s.photos[p.uid], p.emoji, 'face-md')} ${esc(p.name)}</span>
        <select class="field field-sm" data-move="${p.uid}" aria-label="Team von ${esc(p.name)}">${teamOptions(p.teamId)}</select>
        <button class="btn btn-sm btn-dark btn-icon" data-action="kick" data-uid="${p.uid}" title="Entfernen">✕</button>
      </div>`;
    const noTeam = playerList(s.players).filter((p) => p.approved && (!p.teamId || !s.teams[p.teamId]));

    patch(sec('teams'), `
      <div class="panel h-card">
        <div class="h-actions">
          <button class="btn ${s.meta.lobbyOpen ? 'btn-dark' : 'btn-green'}" data-action="lobbyToggle">
            ${s.meta.lobbyOpen ? '🔒 Lobby schließen' : '🔓 Lobby öffnen'}</button>
          <button class="btn btn-dark" data-action="shuffle">🎲 Zufällig verteilen</button>
          <button class="btn btn-dark" data-action="addTeam" ${teams.length >= TEAM_LIMITS.max ? 'disabled' : ''}>＋ Team</button>
        </div>
        <p class="muted small">${s.meta.lobbyOpen
          ? 'Lobby offen: Wer die Adresse öffnet, kann sofort mitspielen.'
          : 'Lobby geschlossen: Neuankömmlinge erscheinen unten und brauchen deine Freigabe.'}</p>
      </div>

      ${pending.length ? `
        <div class="panel h-card h-pending">
          <h3 class="label gold-text h-h3">✋ Warten auf Freigabe</h3>
          ${pending.map((p) => `
            <div class="h-player">
              <span class="dot ${isOnline(s.presence, p.uid) ? 'on' : ''}"></span>
              <span class="h-player-name">${face(s.photos[p.uid], p.emoji, 'face-md')} ${esc(p.name)}</span>
              <select class="field field-sm" data-move="${p.uid}">${teamOptions(p.teamId)}</select>
              <button class="btn btn-sm btn-green" data-action="approve" data-uid="${p.uid}">✓ Freigeben</button>
              <button class="btn btn-sm btn-dark btn-icon" data-action="kick" data-uid="${p.uid}">✕</button>
            </div>`).join('')}
        </div>` : ''}

      <div class="h-teamcards">
        ${noTeam.length ? `
          <div class="panel h-teamcard" style="--team:#8a7a60">
            <div class="h-teamcard-head"><b>Ohne Team</b></div>
            <div class="h-players">${noTeam.map(playerRow).join('')}</div>
          </div>` : ''}
        ${teams.map((t) => {
          const members = playerList(s.players, t.id).filter((p) => p.approved);
          return `
            <div class="panel h-teamcard" style="--team:${teamColor(t)}">
              <div class="h-teamcard-head">
                <button class="team-swatch h-swatch-btn" data-action="cycleColor" data-team="${t.id}" title="Farbe wechseln"></button>
                <input class="field" data-rename="${t.id}" value="${esc(t.name)}" maxlength="40" aria-label="Teamname">
                <button class="btn btn-sm btn-dark btn-icon" data-action="suggestName" data-team="${t.id}" title="Schräger Namensvorschlag">🎲</button>
                <button class="btn btn-sm btn-dark btn-icon" data-action="removeTeam" data-team="${t.id}" title="Team löschen" ${teams.length <= TEAM_LIMITS.min ? 'disabled' : ''}>🗑</button>
              </div>
              <div class="h-players">${members.map(playerRow).join('') || '<p class="muted small">Noch niemand in diesem Team.</p>'}</div>
            </div>`;
        }).join('')}

      </div>`);
  }

  /* ---------- Tab: Punkte ---------- */
  function renderPoints(s) {
    const r = ranking(s);
    const matches = matchList(s);
    const bonus = Object.entries(s.bonus).map(([key, b]) => ({ key, ...b })).sort((a, b) => (a.at ?? 0) - (b.at ?? 0));
    patch(sec('points'), `
      <div class="panel h-card">
        <h2 class="script gold-text h-title">Gesamtwertung</h2>
        <p class="muted small">Regel: Wer Spiel n gewinnt, bekommt n Punkte. Mit −/+ korrigierst du von Hand.</p>
        <div class="h-scores">
          ${r.map((t) => `
            <div class="h-score-row" style="--team:${teamColor(t)}">
              <span class="h-place">${t.place}.</span>
              <span class="team-swatch"></span>
              <span class="h-score-name">${esc(t.name)}</span>
              <button class="btn btn-sm btn-dark btn-icon" data-action="bonus" data-team="${t.id}" data-delta="-1">−</button>
              <span class="h-score-val">${t.points}</span>
              <button class="btn btn-sm btn-icon" data-action="bonus" data-team="${t.id}" data-delta="1">+</button>
            </div>`).join('')}
        </div>
      </div>
      <div class="panel h-card">
        <h3 class="label gold-text h-h3">Gewertete Spiele</h3>
        ${matches.length ? matches.map((m) => {
          const g = getGame(m.gameId);
          const t = s.teams[m.winnerTeamId];
          return `
            <div class="h-line">
              <span>Spiel ${m.matchNo} · ${esc(g?.icon || '')} ${esc(g?.title || m.gameId)}</span>
              <span style="--team:${teamColor(t)}"><span class="team-swatch"></span> ${esc(t?.name || '–')} <b>+${m.points}</b></span>
              <button class="btn btn-sm btn-dark btn-icon" data-action="removeMatch" data-key="${m.key}" title="Wertung löschen">🗑</button>
            </div>`;
        }).join('') : '<p class="muted">Noch kein Spiel gewertet.</p>'}
      </div>
      <div class="panel h-card">
        <h3 class="label gold-text h-h3">Korrekturen</h3>
        ${bonus.length ? bonus.map((b) => `
          <div class="h-line">
            <span style="--team:${teamColor(s.teams[b.teamId])}"><span class="team-swatch"></span> ${esc(s.teams[b.teamId]?.name || '–')}</span>
            <b>${b.delta > 0 ? '+' : ''}${b.delta}</b>
            <button class="btn btn-sm btn-dark btn-icon" data-action="removeBonus" data-key="${b.key}">🗑</button>
          </div>`).join('') : '<p class="muted">Keine Korrekturen.</p>'}
      </div>`);
  }

  /* ---------- Tab: Raum ---------- */
  let activeRoomId = null;
  let feedbackList = [];
  api.on('activeRoom', (v) => { activeRoomId = v; render(S()); });
  // Feedback (nur für Admins lesbar – sonst bleibt die Liste leer)
  api.on('feedback', (v) => {
    feedbackList = Object.entries(v || {}).map(([key, f]) => ({ key, ...f })).sort((a, b) => (b.at || 0) - (a.at || 0));
    const open = feedbackList.filter((f) => !f.done).length;
    const bug = $('.h-bug', root);
    if (bug) bug.dataset.count = open || '';
    if (tab === 'room') render(S());
  });

  function renderRoom(s) {
    const tvUrl = `${baseUrl()}tv.html?room=${encodeURIComponent(id)}`;
    const token = localStorage.getItem(tokenKey(id));
    const hostUrl = token ? `${baseUrl()}host.html?room=${encodeURIComponent(id)}#t=${token}` : null;
    const isActive = activeRoomId === id;

    sec('room').hidden = false;
    patch(sec('room'), `
      ${THEME.midnight ? `
      <div class="panel h-card">
        <h2 class="script gold-text h-title">🕛 Mitternacht</h2>
        <p>Countdown um 23:59 Uhr: <b>${s.meta.midnightOff ? 'aus' : 'an'}</b></p>
        <p class="muted small">Er legt sich am 31.12. auf dem TV über alles, um 0:00 Uhr kommt das Feuerwerk. Nach 30 Sekunden geht es weiter. Ein laufendes Spiel hält dabei nicht von selbst an.</p>
        <div class="h-actions">
          <button class="btn btn-sm ${s.meta.midnightOff ? 'btn-green' : 'btn-dark'}" data-action="midnightToggle">${s.meta.midnightOff ? 'Einschalten' : 'Ausschalten'}</button>
          <button class="btn btn-sm btn-dark" data-action="midnightTest">🎆 Probelauf</button>
        </div>
      </div>` : ''}
      <div class="panel h-card">
        <h2 class="script gold-text h-title">Links</h2>
        <div class="h-link">
          <div><b>📺 TV-Link</b><div class="h-url">${esc(tvUrl)}</div></div>
          <div class="h-actions">
            <button class="btn btn-sm" data-action="copy" data-text="${esc(tvUrl)}">Kopieren</button>
            <a class="btn btn-sm btn-dark" href="${esc(tvUrl)}" target="_blank" rel="noopener">Öffnen</a>
            <button class="btn btn-sm btn-dark" data-action="qr" data-which="tv">QR-Code</button>
          </div>
        </div>
        <div class="h-qr" data-qr="tv" ${qrOpen === 'tv' ? '' : 'hidden'}></div>
        <hr class="divider-gold">
        <div class="h-link">
          <div><b>🎬 Moderations-Link</b> <span class="h-pill warn">geheim</span>
            <div class="h-url">${hostUrl ? 'Öffnet die Moderation auf einem weiteren Gerät – nicht weitergeben!' : 'Auf diesem Gerät nicht gespeichert.'}</div></div>
          <div class="h-actions">
            ${hostUrl ? `
              <button class="btn btn-sm" data-action="copy" data-text="${esc(hostUrl)}">Kopieren</button>
              <button class="btn btn-sm btn-dark" data-action="qr" data-which="host">QR-Code</button>` : ''}
            <button class="btn btn-sm btn-dark" data-action="renewToken">Neuen Link erzeugen</button>
          </div>
        </div>
        <div class="h-qr" data-qr="host" ${qrOpen === 'host' ? '' : 'hidden'}></div>
        <hr class="divider-gold">
        <div class="h-link">
          <div><b>📱 Spieler-Adresse</b> <span class="muted small">(steckt im QR-Code im Startbild)</span><div class="h-url">${esc(PLAYER_URL)}</div></div>
        </div>
      </div>

      <div class="panel h-card">
        <h2 class="script gold-text h-title">🐞 Feedback</h2>
        <div class="h-actions">
          <button class="btn btn-sm" data-action="feedback">＋ Neues Feedback</button>
          ${feedbackList.length ? `<button class="btn btn-sm btn-dark" data-action="fbCopy">📋 Alles als Text kopieren</button>` : ''}
          <span class="muted small">${feedbackList.filter((f) => !f.done).length} offen · ${feedbackList.filter((f) => f.done).length} erledigt</span>
        </div>
        ${feedbackListHtml(feedbackList)}
      </div>

      <div class="panel h-card">
        <h2 class="script gold-text h-title">Inhalte</h2>
        <p class="small">Inhalte gehören zum <b>Spiel</b>, nicht zum Abend: einmal hochgeladen, gelten sie an jedem Abend,
          bis du sie austauschst. Lesen kann sie nur die Moderation – an die Handys geht nur, was gerade gezeigt wird.
          Fragen/Begriffe lädst du als JSON-Datei hoch.</p>
        <label class="btn btn-block h-upload">📂 JSON-Datei hochladen
          <input type="file" id="contentFile" accept=".json,application/json" hidden></label>
        <div class="h-gamelist">
          ${GAMES.filter((g) => !g.noContent).map((g) => {
            const own = A.contentItems(s, g.id);
            return `
              <div class="h-game">
                <span class="h-game-icon">${esc(g.icon)}</span>
                <div class="h-game-text"><b>${esc(g.title)}</b>
                  <div class="muted small">${own?.length ? `✅ Eigene Inhalte: ${esc(g.contentLabel(own.length))}` : '⚠️ Noch keine – es gelten die Beispielinhalte'}</div>
                  <div class="muted small">Schlüssel in der JSON: <code>"${esc(g.id)}"</code> · <a href="${esc(g.sample)}" target="_blank" rel="noopener">Vorlage ansehen</a></div>
                </div>
                ${g.views.content ? `<button class="btn btn-sm" data-action="editContent" data-game="${g.id}">${esc(g.contentEditLabel || '✏️ Bearbeiten')}</button>` : ''}
                ${own?.length ? `<button class="btn btn-sm btn-dark" data-action="clearContent" data-game="${g.id}" title="Alle eigenen Inhalte dieses Spiels löschen">🗑 Löschen</button>` : ''}
              </div>`;
          }).join('')}
        </div>
      </div>

      <div class="panel h-card">
        <h2 class="script gold-text h-title">Raum</h2>
        <p>Name: <b>${esc(s.meta.name)}</b> · ID: <code>${esc(id)}</code>
          ${isActive ? '<span class="h-pill ok">aktiver Raum</span>' : '<span class="h-pill warn">nicht aktiv</span>'}</p>
        <div class="h-actions">
          ${isActive ? '' : '<button class="btn" data-action="makeActive">Als aktiven Raum festlegen</button>'}
          ${selfieCount(s) ? `<button class="btn btn-dark" data-action="clearPhotos">🗑 Alle Selfies löschen (${selfieCount(s)})</button>` : ''}
          ${s.meta.view === 'ended'
            ? '<button class="btn" data-action="reopenEvening">↩ Zurück ins Spiel</button>'
            : '<button class="btn btn-red" data-action="endEvening">🏆 Siegerehrung</button>'}
          <button class="btn btn-dark" data-action="newEvening">＋ Neuen Abend anlegen</button>
          ${isDemo ? '<button class="btn btn-red" data-action="demoReset">Demo zurücksetzen</button>' : ''}
        </div>
      </div>`);

    // QR-Codes nachladen
    if (qrOpen) {
      const box = $(`[data-qr="${qrOpen}"]`, root);
      const url = qrOpen === 'tv' ? tvUrl : hostUrl;
      if (box && url && box.dataset.url !== url) {
        box.dataset.url = url;
        box.innerHTML = '<p class="muted">QR-Code wird erzeugt …</p>';
        qrSvg(url).then((svg) => { box.innerHTML = svg; }).catch(() => { box.innerHTML = '<p class="muted">QR-Code konnte nicht geladen werden.</p>'; });
      }
    }
  }

  store.subscribe(render);
}

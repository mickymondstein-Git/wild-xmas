/* =====================================================================
   Wild Xmas – Laufzeit für Spielmodule
   ---------------------------------------------------------------------
   SCHNITTSTELLE EINES SPIELMODULS (games/<id>/index.js):

   export default {
     id: 'poker-face',             eindeutig, = Ordnername, = Schlüssel in der Inhalts-JSON
     title: 'Buzzer-Quiz',         Kachel-Titel
     icon: '🔔',                   Emoji für die Kachel
     defaultRounds: 3,             Runden-Vorschlag für den Ablauf (js/core/plan.js)
     roundUnit: '1 Runde = …',     was eine Runde ist (Text für die Moderation)
     roundsDone(game, state)       optional: fertig gespielte Runden; fehlt es,
                                   zählt die Moderation per Knopf (Live-Spiele)
     rules: '…',                   kurze Regeln (Moderation)
     styles: URL der style.css     (optional)
     sample: URL der beispiel.json (Beispielinhalte, falls nichts hochgeladen)
     contentLabel: (n) => '10 Fragen'
     validateContent(raw) → { ok, items, error }
     setup({ content, state }) → { public: {...}, hostOnly: {...} }
                                   Anfangszustand beim Spielstart
     views: { tv, host, player }   je () => import('./tv.js') usw.
   }

   Jede View-Datei exportiert:  export default function mount(el, ctx) { …; return cleanup; }

   Der Kern kümmert sich um: Start/Ende, Spielnummer, spielinternen
   Zähler (game.roundScores), Sieger, Tiebreak, Punkte in der
   Gesamtwertung. Das Modul kümmert sich nur um sein eigenes Spiel.
   ===================================================================== */

import { getGame } from '../../games/registry.js';
import { esc, patch, onAction, toast, vibrate, confirmDialog, face } from './ui.js';
import { play } from './sound.js';
import { addBulbs } from './bulbs.js';
import { sortedTeams, playerList, teamColor } from './teams.js';

const cssLoaded = new Set();

/** style.css eines Spiels einmalig einbinden. */
export function ensureStyles(game) {
  if (!game?.styles || cssLoaded.has(game.styles)) return;
  cssLoaded.add(game.styles);
  const l = document.createElement('link');
  l.rel = 'stylesheet';
  l.href = game.styles;
  document.head.append(l);
}

/**
 * Kontext-Objekt, das jedes Spielmodul bekommt.
 * role: 'tv' | 'host' | 'player'
 */
export function makeCtx({ api, store, roomId, role, moderator = null }) {
  const S = () => store.state;
  return {
    api,
    roomId,
    role,
    /**
     * Nur TV: animierter Moderator. Spiele können ihn reagieren lassen:
     *   ctx.moderator?.react('richtig')        kurz zeigen (ca. 3 s)
     *   ctx.moderator?.hold('spannung')        bleibt, bis release()
     *   ctx.moderator?.release()
     * Posen: stehen, winken, rad, ansage, spannung, richtig, falsch, punkte, jubel
     */
    moderator,
    uid: api.uid,
    get state() { return S(); },
    subscribe: (fn) => store.subscribe(fn),

    /* --- Daten des laufenden Spiels --- */
    game: () => S().game || {},
    /** öffentlichen Spielzustand ändern (nur Moderation) */
    updateGame: (obj) => api.update(`rooms/${roomId}/game`, obj),
    /** geheimen Spielzustand lesen/ändern (nur Moderation) */
    hostGame: () => S().hostOnly?.game || {},
    updateHostGame: (obj) => api.update(`hostOnly/${roomId}/game`, obj),
    /** nur für eine Person sichtbare Daten (z. B. geheimer Begriff) */
    setPrivate: (uid, val) => api.set(`rooms/${roomId}/private/${uid}`, val),
    myPrivate: () => S().priv,
    /** spielinternen Zähler eines Teams ändern */
    addRoundPoints: (teamId, delta) =>
      api.transaction(`rooms/${roomId}/game/roundScores/${teamId}`, (v) => (Number(v) || 0) + delta),
    /** Pfad unterhalb von game (z. B. für Transaktionen wie den Buzzer) */
    gamePath: (rel) => `rooms/${roomId}/game/${rel}`,

    /* --- Teams & Spieler --- */
    me: () => S().players?.[api.uid] || null,
    team: (id) => S().teams?.[id] || null,
    teams: () => sortedTeams(S().teams),
    player: (uid) => S().players?.[uid] || null,
    players: (teamId) => playerList(S().players, teamId).filter((p) => p.approved),
    teamColor: (id) => teamColor(S().teams?.[id]),
    /** Selfie einer Person (Data-URL) oder null */
    photo: (uid) => S().photos?.[uid] || null,
    /** fertiges Avatar-HTML: Selfie oder Emoji */
    face: (uid, emoji, cls) => face(S().photos?.[uid], emoji ?? S().players?.[uid]?.emoji, cls),

    /* --- Werkzeuge --- */
    sound: { play },
    ui: { esc, patch, onAction, toast, vibrate, confirmDialog, addBulbs },
  };
}

/**
 * Montiert die passende Ansicht des laufenden Spiels in el.
 * Liefert eine Funktion zum Abbauen.
 *
 * Jede Montage bekommt einen EIGENEN Behälter (display: contents, stört
 * das Layout nicht) und räumt beim Abbau nur diesen weg. Sonst kann eine
 * veraltete Montage, die später fertig lädt als die gültige, beim Abbau die
 * gültige Ansicht mit löschen (passiert beim Spielstart: der Server-
 * Zeitstempel startedAt kommt zweimal an → zwei Montagen kurz nacheinander).
 * Lädt die Ansicht nicht, steht statt einer leeren Fläche eine Meldung da.
 */
export async function mountGameView(role, el, ctx, gameId) {
  const box = document.createElement('div');
  box.style.display = 'contents';
  el.append(box);
  const remove = () => box.remove();
  const game = getGame(gameId);
  if (!game) {
    box.innerHTML = `<div class="panel" style="margin:auto">Unbekanntes Spiel „${esc(gameId)}“.</div>`;
    return remove;
  }
  let cleanup;
  try {
    ensureStyles(game);
    const mod = await game.views[role]();
    if (!box.isConnected) return remove;        // schon wieder abgebaut, während geladen wurde
    cleanup = mod.default(box, ctx);
  } catch (err) {
    console.error(err);
    box.innerHTML = `<div class="panel" style="margin:auto;max-width:640px;padding:24px">
      <p><b>⚠️ Dieser Teil des Spiels konnte nicht geladen werden.</b></p>
      <p class="muted small">${esc(err?.message || String(err))}</p>
      <button class="btn btn-lg btn-block" onclick="location.reload()">🔄 Seite neu laden</button></div>`;
    return remove;
  }
  return () => {
    try { cleanup && cleanup(); } catch (e) { console.error(e); }
    remove();
  };
}

/** Beispielinhalte eines Spiels aus seiner beispiel.json laden. */
export async function loadSample(game) {
  if (!game.sample) return [];
  const raw = await fetch(game.sample).then((r) => r.json());
  const res = game.validateContent(raw[game.id] ?? raw);
  return res.ok ? res.items : [];
}

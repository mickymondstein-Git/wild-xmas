/* =====================================================================
   Wild Xmas – Live-Zustand eines Raums
   ---------------------------------------------------------------------
   Hört auf alle Teilbereiche eines Raums in der Datenbank und bündelt
   sie zu EINEM Zustandsobjekt. Ansichten melden sich mit subscribe()
   an und werden bei jeder Änderung (gesammelt) neu gezeichnet.

   Firebase-Struktur eines Raums (siehe README / database.rules.json):
     rooms/{roomId}/meta       Name, Lobby offen?, aktuelle Ansicht …
     rooms/{roomId}/teams      Teams
     rooms/{roomId}/players    Spieler
     rooms/{roomId}/photos     Comic-Selfies der Spieler (kleine JPEGs)
     rooms/{roomId}/presence   wer gerade online ist
     rooms/{roomId}/matches    gewonnene Spiele (Gesamtwertung)
     rooms/{roomId}/bonus      manuelle Punktekorrekturen
     rooms/{roomId}/wheel      letzter Glücksrad-Dreh
     rooms/{roomId}/game       öffentlicher Zustand des laufenden Spiels
     rooms/{roomId}/private/{uid}  nur für diese Person (geheime Begriffe)
     hostOnly/{roomId}         nur Moderation: Lösungen des laufenden Spiels
     library/{gameId}          nur Moderation: Inhalte je Spiel (für JEDEN Abend)
   ===================================================================== */

const PARTS = ['meta', 'teams', 'players', 'photos', 'presence', 'matches', 'bonus', 'wheel', 'game'];
const OBJECT_PARTS = new Set(['teams', 'players', 'photos', 'presence', 'matches', 'bonus']);

/**
 * @param api     Datenbank-Schnittstelle aus fb.js
 * @param roomId  Raum-ID
 * @param opts.privateUid  eigene uid → private Daten mitladen (Spieler)
 * @param opts.host        true → hostOnly-Daten mitladen (Moderation)
 */
export function roomStore(api, roomId, { privateUid = null, host = false } = {}) {
  const state = {
    roomId,
    loaded: false,      // true, sobald meta einmal geladen wurde
    meta: null,
    teams: {},
    players: {},
    photos: {},
    presence: {},
    matches: {},
    bonus: {},
    wheel: null,
    game: null,
    priv: null,
    hostOnly: {},
    library: {},        // Inhalte je Spiel (unabhängig vom Abend)
  };

  const subs = new Set();
  let queued = false;
  const emit = () => {
    if (queued) return;
    queued = true;
    queueMicrotask(() => {
      queued = false;
      for (const f of subs) {
        try { f(state); } catch (e) { console.error(e); }
      }
    });
  };

  const unsubs = PARTS.map((k) =>
    api.on(`rooms/${roomId}/${k}`, (v) => {
      state[k] = v ?? (OBJECT_PARTS.has(k) ? {} : null);
      if (k === 'meta') state.loaded = true;
      emit();
    }));

  if (privateUid) {
    unsubs.push(api.on(`rooms/${roomId}/private/${privateUid}`, (v) => { state.priv = v; emit(); }));
  }
  if (host) {
    unsubs.push(api.on(`hostOnly/${roomId}`, (v) => { state.hostOnly = v || {}; emit(); }));
    unsubs.push(api.on('library', (v) => { state.library = v || {}; emit(); }));
  }

  return {
    state,
    subscribe(fn) {
      subs.add(fn);
      fn(state);
      return () => subs.delete(fn);
    },
    close() {
      unsubs.forEach((u) => u && u());
      subs.clear();
    },
  };
}

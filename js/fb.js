/* =====================================================================
   Wild Xmas – Datenbank-Anbindung
   ---------------------------------------------------------------------
   Eine kleine, einheitliche Schnittstelle („api“) für alle Ansichten.
   Dahinter steckt entweder
     • die echte Firebase Realtime Database (sobald js/config.js
       ausgefüllt ist), oder
     • ein DEMO-Speicher im localStorage dieses Browsers – damit kann man
       die App ohne Firebase in mehreren Tabs ausprobieren.

   Alle Pfade sind Strings wie 'rooms/abc/meta'. Leerer Pfad = Wurzel.

   api.uid                 eigene Benutzer-ID (anonyme Anmeldung)
   api.on(path, cb)        live zuhören → gibt Abmelde-Funktion zurück
   api.get(path)           einmal lesen
   api.set / update / remove
   api.newKey(path)        neuen, eindeutigen Schlüssel erzeugen
   api.transaction(path, fn)  atomar ändern (Buzzer!)
   api.presence(path, on, off) Online-Status inkl. Abmeldung bei Verbindungsverlust
   api.onConnected(cb)     Verbindungsstatus
   api.now()               Serverzeit (ms)
   api.TS                  Platzhalter „Serverzeit“ zum Speichern
   ===================================================================== */

import { FIREBASE_CONFIG } from './config.js';

const SDK = 'https://www.gstatic.com/firebasejs/11.0.2/';

/** true, solange keine Firebase-Konfiguration eingetragen ist. */
export const isDemo = !FIREBASE_CONFIG.apiKey || FIREBASE_CONFIG.apiKey.startsWith('HIER') || forceDemo();

/** Test-Hilfe: …?demo erzwingt den Demo-Modus (pro Tab gemerkt), echte Daten bleiben unberührt. */
function forceDemo() {
  try {
    if (new URLSearchParams(location.search).has('demo')) sessionStorage.setItem('wx-demo', '1');
    return sessionStorage.getItem('wx-demo') === '1';
  } catch { return false; }
}

/**
 * Test-Hilfe: index.html?testspieler=2 erzeugt im selben Browser eine
 * zweite, unabhängige Spieler-Identität (für Probeläufe mit Tabs).
 */
export function testSlot() {
  const n = new URLSearchParams(location.search).get('testspieler');
  return n && /^\d{1,2}$/.test(n) ? n : null;
}

let apiPromise = null;

/** Verbindet (einmalig) und liefert die api. */
export function connect() {
  if (!apiPromise) apiPromise = isDemo ? Promise.resolve(createDemo()) : createFirebase();
  return apiPromise;
}

/* ---------------------------------------------------------------------
   Echte Firebase-Anbindung
   --------------------------------------------------------------------- */
async function createFirebase() {
  const [appMod, A, D] = await Promise.all([
    import(SDK + 'firebase-app.js'),
    import(SDK + 'firebase-auth.js'),
    import(SDK + 'firebase-database.js'),
  ]);

  const slot = testSlot();
  const app = appMod.initializeApp(FIREBASE_CONFIG, slot ? 'wx-test-' + slot : undefined);

  // Anonyme Anmeldung, gespeichert im localStorage → nach Neuladen,
  // Standby oder Netzverlust ist das Gerät wieder „dieselbe Person“.
  const auth = A.initializeAuth(app, { persistence: A.browserLocalPersistence });
  await auth.authStateReady();
  if (!auth.currentUser) await A.signInAnonymously(auth);
  const uid = auth.currentUser.uid;

  const db = D.getDatabase(app);
  const r = (p) => (p ? D.ref(db, p) : D.ref(db));

  // Abweichung der Geräteuhr von der Serveruhr (für Animationen)
  let offset = 0;
  D.onValue(r('.info/serverTimeOffset'), (s) => { offset = s.val() || 0; });

  return {
    mode: 'firebase',
    uid,
    on(path, cb) {
      return D.onValue(r(path), (s) => cb(s.val()), (err) => {
        console.warn('[Wild Xmas] Kein Lesezugriff auf', path, err.message);
        cb(null);
      });
    },
    async get(path) { return (await D.get(r(path))).val(); },
    set: (path, val) => D.set(r(path), val),
    update: (path, obj) => D.update(r(path), obj),
    remove: (path) => D.remove(r(path)),
    newKey: (path) => D.push(r(path)).key,
    async transaction(path, fn) {
      const res = await D.runTransaction(r(path), fn, { applyLocally: false });
      return { committed: res.committed, value: res.snapshot.val() };
    },
    presence(path, onlineVal, offlineVal) {
      // Bei jeder (Wieder-)Verbindung: erst „offline bei Abbruch“ beim
      // Server hinterlegen, dann „online“ setzen.
      return D.onValue(r('.info/connected'), (s) => {
        if (s.val() !== true) return;
        D.onDisconnect(r(path)).set(offlineVal)
          .then(() => D.set(r(path), onlineVal))
          .catch((e) => console.warn('[Wild Xmas] Presence', e.message));
      });
    },
    onConnected(cb) { return D.onValue(r('.info/connected'), (s) => cb(s.val() === true)); },
    now: () => Date.now() + offset,
    TS: D.serverTimestamp(),
  };
}

/* ---------------------------------------------------------------------
   DEMO-Speicher (nur dieser Browser, alle Tabs teilen sich die Daten)
   Bildet die Firebase-Funktionen so weit nach, wie die App sie braucht.
   Security Rules werden hier NICHT geprüft.
   --------------------------------------------------------------------- */
function createDemo() {
  const KEY = 'wx-demo-db';
  const slot = testSlot();
  // Eigene ID pro „Testspieler“ – in normalen Tabs teilen sich alle eine ID
  // (genau wie bei Firebase im selben Browser).
  const uidKey = 'wx-demo-uid' + (slot ? '-' + slot : '');
  let uid = localStorage.getItem(uidKey);
  if (!uid) {
    uid = 'demo-' + Math.random().toString(36).slice(2, 10);
    localStorage.setItem(uidKey, uid);
  }

  const load = () => {
    try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; }
  };
  let data = load();
  const listeners = new Set();

  const parts = (p) => String(p || '').split('/').filter(Boolean);
  const clone = (v) => (v === undefined || v === null ? null : JSON.parse(JSON.stringify(v)));
  const getAt = (p) => {
    let o = data;
    for (const k of parts(p)) {
      if (o === null || typeof o !== 'object') return null;
      o = o[k];
    }
    return o === undefined ? null : o;
  };
  // Server-Zeitstempel-Platzhalter durch aktuelle Zeit ersetzen
  const resolve = (v) => {
    if (v && typeof v === 'object') {
      if (v['.sv'] === 'timestamp') return Date.now();
      const out = Array.isArray(v) ? [] : {};
      for (const [k, x] of Object.entries(v)) out[k] = resolve(x);
      return out;
    }
    return v;
  };
  // Leere Objekte / null-Werte entfernen (wie Firebase)
  const prune = (v) => {
    if (v === null || v === undefined) return null;
    if (typeof v !== 'object') return v;
    const out = Array.isArray(v) ? [] : {};
    let any = false;
    for (const [k, x] of Object.entries(v)) {
      const p = prune(x);
      if (p !== null) { out[k] = p; any = true; }
    }
    return any ? out : null;
  };
  const setAt = (p, val) => {
    const ks = parts(p);
    if (!ks.length) { data = prune(resolve(val)) || {}; return; }
    let o = data;
    for (const k of ks.slice(0, -1)) {
      if (o[k] === null || typeof o[k] !== 'object') o[k] = {};
      o = o[k];
    }
    o[ks.at(-1)] = resolve(val);
    data = prune(data) || {};
  };

  let pending = false;
  const notify = () => {
    if (pending) return;
    pending = true;
    queueMicrotask(() => {
      pending = false;
      for (const l of listeners) {
        const v = getAt(l.path);
        const s = JSON.stringify(v);
        if (s !== l.last) { l.last = s; l.cb(clone(v)); }
      }
    });
  };
  const commit = () => {
    localStorage.setItem(KEY, JSON.stringify(data));
    notify();
  };
  // Änderungen aus anderen Tabs übernehmen
  window.addEventListener('storage', (e) => {
    if (e.key === KEY) { data = load(); notify(); }
  });

  const keyChars = '-0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ_abcdefghijklmnopqrstuvwxyz';
  const newKey = () => {
    let t = Date.now(), s = '';
    for (let i = 0; i < 8; i++) { s = keyChars[t % 64] + s; t = Math.floor(t / 64); }
    for (let i = 0; i < 12; i++) s += keyChars[Math.floor(Math.random() * 64)];
    return s;
  };

  return {
    mode: 'demo',
    uid,
    on(path, cb) {
      const l = { path, cb, last: undefined };
      listeners.add(l);
      notify();
      return () => listeners.delete(l);
    },
    async get(path) { return clone(getAt(path)); },
    async set(path, val) { setAt(path, val); commit(); },
    async update(path, obj) {
      for (const [k, v] of Object.entries(obj)) setAt((path ? path + '/' : '') + k, v);
      commit();
    },
    async remove(path) { setAt(path, null); commit(); },
    newKey,
    async transaction(path, fn) {
      data = load();                       // frischen Stand aller Tabs holen
      const cur = clone(getAt(path));
      const next = fn(cur);
      if (next === undefined) return { committed: false, value: cur };
      setAt(path, next);
      commit();
      return { committed: true, value: clone(getAt(path)) };
    },
    presence(path, onlineVal, offlineVal) {
      setAt(path, onlineVal); commit();
      const off = () => { data = load(); setAt(path, offlineVal); commit(); };
      const on = () => { if (document.visibilityState === 'visible') { data = load(); setAt(path, onlineVal); commit(); } };
      window.addEventListener('pagehide', off);
      document.addEventListener('visibilitychange', on);
      return () => {
        window.removeEventListener('pagehide', off);
        document.removeEventListener('visibilitychange', on);
      };
    },
    onConnected(cb) { queueMicrotask(() => cb(true)); return () => {}; },
    now: () => Date.now(),
    TS: { '.sv': 'timestamp' },
  };
}

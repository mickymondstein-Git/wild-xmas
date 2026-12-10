/* =====================================================================
   Spielmodul: BILD-HÄPPCHEN
   ---------------------------------------------------------------------
   Ein Foto ist auf dem TV komplett verdeckt. Alle 4 Sekunden fällt ein
   Häppchen der Abdeckung weg, das Motiv wird nach und nach sichtbar.
   Wer es erkennt, buzzert – die Uhr bleibt stehen – und antwortet.
     • Richtig  → +1 fürs Team, Bild wird ganz aufgedeckt, nächstes Bild
     • Falsch   → nur diese Person ist für dieses Bild gesperrt,
                  das Aufdecken läuft weiter
   Am Ende wertet der Kern das Team mit den meisten Treffern.

   Datenstruktur (rooms/{id}/game, öffentlich – OHNE Lösung):
     step          'idle' | 'running' | 'correct' | 'revealed'
     imgIndex/imgTotal  Fortschritt
     cols/rows/interval Raster und Takt
     order         Reihenfolge, in der die Häppchen aufgehen
     base/runningSince  Uhr (siehe logic.js); runningSince = null → Pause
     buzzerOpen, buzz {uid,teamId,name,at}, lockedPlayers, lastWrong/lastCorrect
     answer        Lösung – erst nach „richtig“ oder „Auflösen“
   rooms/{id}/gameMedia: { bild, n }  – das aktuelle Bild (nur das eine)
   hostOnly/{id}/game:   { items: [{ antwort, kategorie, src | key }] }
   library/bild-haeppchen/{key}: { bild, antwort, n, kategorie? }   (gilt für jeden Abend)
   kategorie: siehe KATEGORIEN (ohne Angabe = Promis). In der Inhalte-Auswahl
   wählt die Moderation pro Abend, aus welchen Kategorien gezogen wird; die
   Kategorie steht beim Bild als Hinweis auf dem TV (game.kategorie).
   Großbild: Solange ein Bild läuft, schaltet der TV auf „bh-wide“ – schmale
   Kopfzeile, kein Moderator, Bild fast bildschirmfüllend.
     ← Bilder aus dem Bild-Editor in der Moderation (⚙️ Raum → Inhalte)
   ===================================================================== */

import { GRID, INTERVAL } from './logic.js';

export const KATEGORIEN = [
  { id: 'promi', label: 'Promis', icon: '⭐', tv: 'Promi' },
  { id: 'comic', label: 'Comic & Trickfilm', icon: '🦸', tv: 'Comic- oder Trickfilmfigur' },
  { id: 'ding', label: 'Alltagsgegenstände', icon: '🧺', tv: 'Gegenstand aus dem Alltag' },
  { id: 'ort', label: 'Orte & Sehenswürdigkeiten', icon: '🏛', tv: 'Sehenswürdigkeit' },
  { id: 'bekannt', label: 'Leute, die alle kennen', icon: '👥', tv: 'Jemand, den alle kennen' },
];
export const katOf = (it) => (KATEGORIEN.some((k) => k.id === it?.kategorie) ? it.kategorie : 'promi');
export const kat = (id) => KATEGORIEN.find((k) => k.id === id) || null;

export default {
  id: 'bild-haeppchen',
  title: 'Unwrapped',
  icon: '🎁',
  defaultRounds: 15,
  roundUnit: '1 Runde = 1 Bild',
  /** Fertig ist ein Bild, sobald es erraten oder aufgelöst ist. */
  roundsDone: (g) => {
    const i = Number(g.imgIndex ?? -1);
    if (i < 0) return 0;
    return g.step === 'correct' || g.step === 'revealed' ? i + 1 : i;
  },
  rules: 'Bild starten → alle 4 s fällt einer von 9 Schnipseln weg. Wer buzzert, hält die Uhr an und antwortet. Richtig: +1 fürs Team. Falsch: nur diese Person ist für das Bild gesperrt, es geht weiter.',
  styles: new URL('./style.css', import.meta.url).href,
  sample: new URL('./beispiel.json', import.meta.url).href,
  contentEditLabel: '🖼️ Bilder verwalten',

  contentLabel: (n) => `${n} ${n === 1 ? 'Bild' : 'Bilder'}`,
  categories: KATEGORIEN,
  categoryOf: katOf,

  /**
   * JSON-Upload (optional): [{ "bild": "https://… oder data:image/…", "antwort": "…" }]
   * Bequemer: Bilder direkt in der Moderation hochladen (⚙️ Raum → Inhalte).
   */
  validateContent(raw) {
    if (!Array.isArray(raw)) {
      return { ok: false, error: 'Erwartet wird eine Liste: [ { "bild": "…", "antwort": "…" } ]' };
    }
    const items = [];
    for (const it of raw) {
      const bild = String(it?.bild ?? it?.image ?? '').trim();
      const antwort = String(it?.antwort ?? it?.answer ?? '').trim();
      if (bild && antwort) items.push({ bild, antwort: antwort.slice(0, 200), kategorie: katOf(it) });
    }
    if (!items.length) return { ok: false, error: 'Keine gültigen Bilder – jedes braucht "bild" und "antwort".' };
    return { ok: true, items };
  },

  /** Anfangszustand. Große Bilder werden NICHT kopiert, nur referenziert.
      Die Bilder werden bei jedem Spielstart neu gemischt → jedes Spiel
      zieht eine andere, zufällige Auswahl (so viele, wie Runden eingestellt sind). */
  setup({ content, ordered }) {
    const mixed = [...content];
    // ordered: Moderation hat Bilder selbst ausgewählt → Reihenfolge behalten
    if (!ordered) for (let i = mixed.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [mixed[i], mixed[j]] = [mixed[j], mixed[i]]; }
    const items = mixed.map((it) => (it._key
      ? { antwort: it.antwort || '', kategorie: katOf(it), key: it._key }
      : { antwort: it.antwort || '', kategorie: katOf(it), src: it.bild }));
    return {
      public: {
        step: 'idle', imgIndex: -1, imgTotal: items.length,
        cols: GRID.cols, rows: GRID.rows, interval: INTERVAL,
        buzzerOpen: false,
      },
      hostOnly: { items },
    };
  },

  views: {
    tv: () => import('./tv.js'),
    host: () => import('./host.js'),
    player: () => import('./player.js'),
    content: () => import('./content.js'),
  },
};

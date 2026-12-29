/* =====================================================================
   Wild Xmas – Vorlagen für einen ganzen Abend
   ---------------------------------------------------------------------
   Ein eingerichteter Abend (Spiele & Runden, Punkte-Regel, Mitspieler
   samt Vorab-Fotos, Inhalte-Auswahl) lässt sich im Reiter 🗓 Ablauf als
   Vorlage speichern und in einen neuen Abend laden – z. B. für Silvester.

   library/_vorlagen/{tid}            { name, savedAt, plan, scoring, freiwahl, profiles, photos, picks }
   library/_gespielt/{gameId}/{itemId} { at, abend }   eingeplante/gespielte Inhalte

   library/ ist nur für die Moderation lesbar (Security Rules) – Gäste
   sehen weder Vorlagen noch Markierungen. Die Schlüssel mit „_“ sind
   keine Spiele und werden von contentItems() nie abgefragt.
   ===================================================================== */

import { planOf } from './plan.js';
import { profilePhotoKey } from './profiles.js';

export const TPL_PATH = 'library/_vorlagen';
export const PLAYED_PATH = 'library/_gespielt';

/** Gespeicherte Vorlagen, neueste zuerst: [{ id, name, savedAt, … }] */
export function templateList(state) {
  return Object.entries(state.library?._vorlagen || {})
    .map(([id, t]) => ({ id, ...t }))
    .filter((t) => t.name)
    .sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0));
}

/** Aktuellen Abend als Vorlage zusammenstellen. */
export function buildTemplate(state, name) {
  const profiles = state.meta?.profiles || null;
  const photos = {};
  for (const pid of Object.keys(profiles || {})) {
    const ph = state.photos?.[profilePhotoKey(pid)];
    if (ph) photos[pid] = ph;
  }
  return {
    name: String(name).trim().slice(0, 40),
    plan: planOf(state).map((e) => ({ id: e.id, rounds: e.rounds })),
    scoring: state.meta?.scoring || null,
    freiwahl: state.meta?.freiwahl || null,
    profiles,
    photos: Object.keys(photos).length ? photos : null,
    picks: state.meta?.picks || null,
    cats: state.meta?.cats || null,
  };
}

/** Kurzbeschreibung einer Vorlage für die Liste. */
export function templateSummary(t) {
  const games = Array.isArray(t.plan) ? t.plan.length : Object.keys(t.plan || {}).length;
  const people = Object.keys(t.profiles || {}).length;
  const picks = Object.keys(t.picks || {}).length;
  return [`${games} ${games === 1 ? 'Spiel' : 'Spiele'}`, people ? `${people} Mitspieler` : '', picks ? `Auswahl bei ${picks} ${picks === 1 ? 'Spiel' : 'Spielen'}` : '']
    .filter(Boolean).join(' · ');
}

/** Wann/wo war ein Inhalt schon dran? → { at, abend } oder null */
export const playedInfo = (state, gameId, id) => state.library?._gespielt?.[gameId]?.[id] || null;

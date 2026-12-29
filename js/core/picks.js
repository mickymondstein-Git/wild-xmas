/* =====================================================================
   Wild Xmas – Inhalte pro Spiel selbst auswählen
   ---------------------------------------------------------------------
   Statt „🎲 zufällig“ kann die Moderation im Reiter 🗓 Ablauf (oder kurz
   vor dem Start) einzelne Fragen, Songs, Kategorien … anhaken und mit
   ▲▼ in Reihenfolge bringen.

   rooms/{id}/meta/picks/{gameId}   [itemId …]   gewählte Inhalte, in Reihenfolge
                                                 (fehlt = 🎲 zufällig)
   rooms/{id}/meta/cats/{gameId}    [katId …]    nur für Spiele mit Kategorien
                                                 (game.categories / game.categoryOf):
                                                 zufällig nur aus diesen Kategorien
                                                 (fehlt = alle Kategorien)

   Beim Start kommen die gewählten Inhalte zuerst und in dieser
   Reihenfolge, der Rest gemischt dahinter (falls mehr Runden gespielt
   werden als ausgewählt). Die Spiele mischen dann nicht mehr selbst
   (setup bekommt ordered: true).

   Runden: Jedes Spiel sagt mit itemsPerRound(state), wie viele Inhalte
   eine Runde verbraucht (Vorgabe 1; null = nicht an Runden gebunden,
   z. B. Funkstille). Wer mehr anhakt, bekommt automatisch mehr Runden.
   ===================================================================== */

/** Stabile ID eines Inhalts: Datenbank-Schlüssel oder Prüfsumme des Inhalts. */
export function itemId(item) {
  if (item?._key) return `k_${item._key}`;
  const { _key, n, ...rest } = item || {};
  const txt = JSON.stringify(rest);
  let h = 5381;
  for (let i = 0; i < txt.length; i++) h = ((h * 33) ^ txt.charCodeAt(i)) >>> 0;
  return `h_${h.toString(36)}`;
}

/** Kurzer Text für die Auswahlliste. */
export function itemLabel(item) {
  if (!item) return '?';
  if (typeof item === 'string') return item;
  if (item.frage) return item.frage;
  if (item.kategorie && item.begriffe) return item.kategorie;
  if (item.begriff) return item.kategorie ? `${item.begriff} · ${item.kategorie}` : item.begriff;
  if (item.links || item.rechts) return `${item.links || '?'} ↔ ${item.rechts || '?'}`;
  if (item.wort) return item.wort;
  if (item.titel) return item.interpret ? `${item.titel} – ${item.interpret}` : item.titel;
  if (item.antwort) return `🖼 ${item.antwort}`;
  return JSON.stringify(item).slice(0, 60);
}

/** Gewählte IDs eines Spiels (leer = zufällig). */
export function pickedIds(state, gameId) {
  const raw = state.meta?.picks?.[gameId];
  const list = Array.isArray(raw) ? raw : raw && typeof raw === 'object' ? Object.values(raw) : [];
  return list.filter((x) => typeof x === 'string');
}

/** Gewählte Kategorien eines Spiels (leer = alle). */
export function pickedCats(state, gameId) {
  const raw = state.meta?.cats?.[gameId];
  const list = Array.isArray(raw) ? raw : raw && typeof raw === 'object' ? Object.values(raw) : [];
  return list.filter((x) => typeof x === 'string');
}

/** Kategorie eines Inhalts (nur bei Spielen mit Kategorien, sonst null). */
export const catOf = (game, item) => (typeof game?.categoryOf === 'function' ? game.categoryOf(item) : null);

/** Wie viele Inhalte verbraucht eine Runde? (null = nicht an Runden gebunden) */
export function perRound(game, state) {
  if (typeof game?.itemsPerRound === 'function') {
    try { return game.itemsPerRound(state); } catch { return 1; }
  }
  return game?.itemsPerRound === null ? null : 1;
}

/** Teams mit Mitspielern (für Spiele, in denen jedes Team pro Runde dran ist). */
export function activeTeamCount(state) {
  const ids = Object.keys(state.teams || {});
  const withPlayers = ids.filter((id) => Object.values(state.players || {}).some((p) => p.approved && p.teamId === id));
  return Math.max(1, (withPlayers.length || ids.length));
}

const shuffle = (arr) => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

/**
 * Welche Inhalte kommen voraussichtlich dran? (für die Markierung „schon gespielt“)
 * Spiele mit playedInOrder: false (Mind the Gap: Songs werden live gewählt)
 * und ohne Rundenbindung markieren nur die selbst ausgewählten.
 */
export function plannedItems(game, state, content, rounds, count) {
  const per = perRound(game, state);
  const n = per && game.playedInOrder !== false ? Math.max(count, rounds * per) : count;
  return content.slice(0, n);
}

/**
 * Inhalte für den Spielstart: gewählte zuerst (in Reihenfolge), Rest gemischt (Ungespieltes vor Gespieltem).
 * → { content, ordered, count }   ordered: Reihenfolge steht fest (das Spiel mischt nicht mehr);
 *   count = Anzahl der gewählten Inhalte (sie stehen vorne).
 */
export function orderedContent(state, gameId, all, game = null) {
  const ids = pickedIds(state, gameId);
  // Kategorien gewählt → zufällig nur aus diesen (selbst Angehakte kommen trotzdem dran)
  const cats = game?.categories ? pickedCats(state, gameId) : [];
  if (cats.length) {
    const want = new Set(ids);
    const inCats = all.filter((it) => cats.includes(catOf(game, it)) || want.has(itemId(it)));
    if (inCats.length) all = inCats;
  }
  // Ohne Auswahl wird hier gemischt (statt im Spiel) – so ist bekannt, was drankommt.
  // Noch nie Gespieltes kommt zuerst, schon Gespieltes nur, wenn sonst nichts übrig ist.
  const played = state.library?._gespielt?.[gameId] || {};
  const mix = (list) => [...shuffle(list.filter((it) => !played[itemId(it)])), ...shuffle(list.filter((it) => played[itemId(it)]))];
  if (!ids.length) return { content: mix(all), ordered: true, count: 0 };
  const byId = new Map(all.map((it) => [itemId(it), it]));
  const chosen = ids.map((id) => byId.get(id)).filter(Boolean);
  if (!chosen.length) return { content: mix(all), ordered: true, count: 0 };
  const taken = new Set(chosen);
  return { content: [...chosen, ...mix(all.filter((it) => !taken.has(it)))], ordered: true, count: chosen.length };
}

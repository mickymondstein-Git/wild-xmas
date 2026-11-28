/* =====================================================================
   Wild Xmas – Teams: Farben, schräge Namen, Hilfsfunktionen
   ===================================================================== */

/** Feste Teamfarben (Reihenfolge = Vergabe-Reihenfolge). */
export const TEAM_COLORS = [
  { key: 'rot', hex: '#e8343f', label: 'Rot' },
  { key: 'gold', hex: '#f5c042', label: 'Gold' },
  { key: 'gruen', hex: '#2fb36d', label: 'Grün' },
  { key: 'blau', hex: '#4aa8ec', label: 'Eisblau' },
];

/** Vorschläge für schräge, weihnachtliche Teamnamen. */
export const TEAM_NAMES = [
  'Die Glühwein-Gangster',
  'Rentier-Rowdys',
  'Lametta-Lümmel',
  'Die Plätzchen-Piraten',
  'Schneemann-Mafia',
  'Zimtstern-Zocker',
  'Wichtel-Wahnsinn',
  'Spekulatius-Spezialisten',
  'Die Bratapfel-Bande',
  'Geschenkpapier-Gauner',
  'Stille-Nacht-Störer',
  'Rudolfs rote Nasen',
  'Punsch-Profis',
  'Die Elch-Elite',
  'Lebkuchen-Legenden',
  'Krippen-Krawallos',
  'Die Christbaum-Kugeln',
  'Last-Christmas-Leugner',
  'Mandel-Mafiosi',
  'Die Rauschgold-Rocker',
  'Kekskrümel-Kommando',
  'Socken-am-Kamin-Clan',
  'Die Tannenzapfen-Truppe',
  'Jingle-Bells-Junkies',
];

/** Zufälligen Namen wählen, der noch nicht vergeben ist. */
export function randomTeamName(taken = []) {
  const free = TEAM_NAMES.filter((n) => !taken.includes(n));
  const list = free.length ? free : TEAM_NAMES;
  return list[Math.floor(Math.random() * list.length)];
}

/** Teams als sortierte Liste [{id, name, color, order}]. */
export function sortedTeams(teams) {
  return Object.entries(teams || {})
    .map(([id, t]) => ({ id, ...t }))
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
}

/** Spieler als Liste [{uid, ...}] – optional nur ein Team. */
export function playerList(players, teamId = undefined) {
  return Object.entries(players || {})
    .map(([uid, p]) => ({ uid, ...p }))
    .filter((p) => teamId === undefined || p.teamId === teamId)
    .sort((a, b) => (a.joinedAt ?? 0) - (b.joinedAt ?? 0));
}

/** Ist jemand gerade online? */
export const isOnline = (presence, uid) => !!presence?.[uid]?.online;

/** Farbe eines Teams (Fallback Gold). */
export const teamColor = (team) => team?.color || '#f5c042';

/** Erste Farbe, die noch kein Team hat. */
export function freeColor(teams) {
  const used = Object.values(teams || {}).map((t) => t.color);
  return (TEAM_COLORS.find((c) => !used.includes(c.hex)) || TEAM_COLORS[0]).hex;
}

/** n neue Teams mit Farben und zufälligen Namen erzeugen. */
export function makeTeams(n) {
  const teams = {};
  const names = [];
  for (let i = 0; i < n; i++) {
    const name = randomTeamName(names);
    names.push(name);
    teams['t' + (i + 1)] = { name, color: TEAM_COLORS[i % TEAM_COLORS.length].hex, order: i };
  }
  return teams;
}

/**
 * Alle freigegebenen Spieler zufällig und gleichmäßig auf die Teams
 * verteilen. Liefert ein Update-Objekt { 'uid/teamId': teamId, … }.
 */
export function shuffleIntoTeams(players, teams) {
  const ids = sortedTeams(teams).map((t) => t.id);
  const list = playerList(players).filter((p) => p.approved);
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  // Startteam zufällig, damit nicht immer Team 1 den Extra-Spieler bekommt
  const start = Math.floor(Math.random() * ids.length);
  const upd = {};
  list.forEach((p, i) => { upd[`${p.uid}/teamId`] = ids[(start + i) % ids.length]; });
  return upd;
}

/** Emojis, aus denen Spieler ihren Avatar wählen. */
export const AVATARS = [
  '🎅', '🤶', '🦌', '⛄', '🎄', '🎁', '🍪', '🥨', '🍷', '🔔',
  '⭐', '❄️', '🧦', '🕯️', '🐧', '🦊', '🐻‍❄️', '🧸', '🍊', '🌰',
  '🥶', '🤪', '😎', '👑', '🦄', '🐸', '🍕', '🎸', '🚀', '🧙',
];

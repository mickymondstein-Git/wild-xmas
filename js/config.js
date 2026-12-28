/* =====================================================================
   Wild Xmas – zentrale Einstellungen
   ---------------------------------------------------------------------
   Alles, was du als Veranstalter*in anpassen möchtest, steht HIER.
   Der restliche Code liest diese Werte nur.
   ===================================================================== */

/**
 * ANLASS – der Umschalter: 'silvester' oder 'xmas'.
 * Name, Startbild, Musik, Texte, Teamnamen, Symbole und der Effekt auf dem
 * TV wechseln damit gemeinsam. Inhalte, die in der Datenbank unter
 * library/_nurFuer/<anlass> stehen, kommen nur bei diesem Anlass dran.
 * Zum Anschauen ohne Umstellen: …/tv.html?anlass=xmas (gilt nur für diese Adresse).
 */
const ANLASS = 'silvester';

/**
 * startImage   Startbild der Lobby (exakte Groß-/Kleinschreibung!)
 * lobbyPanel   Lage des Team-Panels in Prozent des 16:9-Bildes
 * qrCircle     Mitte und Größe (Prozent der Bildbreite) des leeren Kreises im
 *              Startbild – dort erscheint der QR-Code der Spieler-Seite.
 *              null = der QR-Code steckt schon im Bild.
 * songs        lobby: Endlosschleife · opener: 1:25 lang (Zeiten in
 *              js/core/intro.js) · after: einmal nach der Siegerhymne
 * effect       'schnee' | 'funken' (Goldfunken, dazu Raketen auf Startbild
 *              und Hauptseite)
 * midnight     Uhr und Mitternachts-Countdown am 31.12. (js/core/midnight.js)
 */
const THEMES = {
  xmas: {
    name: 'Wild Xmas',
    startImage: 'Media/Pictures/Wilde Weihnachten - Startseite.png',
    startAlt: 'Wilde Weihnachten – Der schräge Spieleabend',
    lobbyPanel: { left: 38, top: 53.5, width: 27, height: 35 },
    qrCircle: null,
    songs: {
      lobby: 'Media/Music/Wild Xmas Song Instrumental.mp3',
      opener: 'Media/Music/Wild Xmas Song Opener.mp3',
      after: 'Media/Music/Wild Xmas Song.mp3',
    },
    icon: '🎄',
    face: '🎅',
    bye: 'frohe Weihnachten! 🎄',
    effect: 'schnee',
    midnight: false,
    teamNames: [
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
    ],
    avatars: [
      '🎅', '🤶', '🦌', '⛄', '🎄', '🎁', '🍪', '🥨', '🍷', '🔔',
      '⭐', '❄️', '🧦', '🕯️', '🐧', '🦊', '🐻‍❄️', '🧸', '🍊', '🌰',
      '🥶', '🤪', '😎', '👑', '🦄', '🐸', '🍕', '🎸', '🚀', '🧙',
    ],
  },
  silvester: {
    name: 'Wilder Rutsch',
    startImage: 'Media/Pictures/Wilder Rutsch - Startseite.webp',
    startAlt: 'Wilder Rutsch – mit Winnetou Häberle',
    lobbyPanel: { left: 39.5, top: 52.5, width: 30, height: 27 },
    qrCircle: { x: 84.7, y: 63.2, size: 23.5 },
    songs: {   // lobby: nur Ersatz, falls am TV-Laptop keine eigene Lobby-Musik gewählt ist
      lobby: 'Media/Music/Wild Xmas Song Instrumental.mp3',
      opener: 'Media/Music/Wild New Years Eve Opener.mp3',
      after: 'Media/Music/Wild New Years Eve Opener.mp3',   // bewusst nochmal die 1:25-Fassung
    },
    icon: '🎆',
    face: '🎩',
    bye: 'guten Rutsch! 🎆',
    effect: 'funken',
    midnight: true,
    teamNames: [
      'Raketen-Rabauken',
      'Sektkorken-Knaller',
      'Glücksschwein-Gang',
      'Böller-Bande',
      'Bleigieß-Banausen',
      'Raclette-Rowdys',
      'Fondue-Fanatiker',
      'Konfetti-Kanonen',
      'Luftschlangen-Lümmel',
      'Mitternachts-Meute',
      'Prosit-Profis',
      'Kleeblatt-Klub',
      'Schornsteinfeger-Schwadron',
    ],
    avatars: [
      '🎩', '🎆', '🥂', '🍾', '🎉', '🐷', '🍀', '🕛', '🎇', '🪩',
      '⭐', '🌙', '🎈', '🕺', '💃', '🐧', '🦊', '🧸', '🍩', '🥨',
      '🥳', '🤪', '😎', '👑', '🦄', '🐸', '🍕', '🎸', '🚀', '🧙',
    ],
  },
};

/** Kennung des aktiven Anlasses ('xmas' | 'silvester'). */
export const THEME_ID = (() => {
  try {
    const q = new URLSearchParams(location.search).get('anlass');
    if (THEMES[q]) return q;
  } catch { /* kein Browser (Tests) */ }
  return ANLASS;
})();
export const THEME = THEMES[THEME_ID];

/** Name der App (Fenstertitel, Überschriften). */
export const APP_NAME = THEME.name;

/**
 * Feste Spieler-Adresse. Sie steckt im QR-Code im Startbild und wird
 * in der Lobby als kleiner Text unter dem Glücksrad angezeigt.
 */
export const PLAYER_URL = 'https://mickymondstein-git.github.io/wild-xmas/';
export const PLAYER_URL_LABEL = 'mickymondstein-git.github.io/wild-xmas';

/** Startbild der Lobby und Lage des Team-Panels (siehe THEMES oben). */
export const START_IMAGE = THEME.startImage;
export const LOBBY_PANEL = THEME.lobbyPanel;

/**
 * FIREBASE-KONFIGURATION – aus der Firebase-Konsole kopieren
 * (Projekteinstellungen → Allgemein → Deine Apps → Web-App → Konfiguration).
 * Diese Werte sind KEIN Geheimnis; geschützt wird alles über die
 * Security Rules (database.rules.json).
 *
 * Solange hier noch "HIER_EINTRAGEN" steht, läuft die App im
 * DEMO-MODUS: alles funktioniert, aber nur innerhalb dieses einen
 * Browsers (zum Ausprobieren mit mehreren Tabs).
 */
export const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyBXhIKaB5dEc0ia4JNttJ1o-lYfm5qmFrE',
  authDomain: 'wild-xmas.firebaseapp.com',
  databaseURL: 'https://wild-xmas-default-rtdb.europe-west1.firebasedatabase.app',
  projectId: 'wild-xmas',
  appId: '1:763082585344:web:ece84b6ce034f03967efe5',
};

/**
 * Teams: erlaubte Anzahl und Voreinstellung beim Anlegen eines Abends.
 */
export const TEAM_LIMITS = { min: 2, max: 4, default: 2 };

/**
 * SOUNDS. Steht hier null, erzeugt der Browser einen Platzhalter-Klang.
 * Für eigene Sounds: Datei z. B. nach Media/Sounds/ legen und den Pfad
 * eintragen, etwa  fanfare: 'Media/Sounds/fanfare.mp3'.
 */
/**
 * HINTERGRUNDMUSIK der Startseite (TV: Warten + Lobby). Läuft in
 * Endlosschleife und blendet beim Wechsel zur Hauptseite sanft aus.
 * volume: 0 … 1.  file: null = keine Musik.
 */
export const LOBBY_MUSIC = {
  file: THEME.songs.lobby,   // instrumental – stört nicht beim Reden
  volume: 0.55,
};

/**
 * OPENER-SONG (TV, Gameshow-Opener nach „Los geht's!“). Läuft einmal;
 * der Opener ist auf seine Länge abgestimmt (1:25 – Zeiten in
 * js/core/intro.js). Danach übernimmt wieder LOBBY_MUSIC.
 */
export const OPENER_MUSIC = {
  file: THEME.songs.opener,
  volume: 0.55,
};

/**
 * SIEGERHYMNE der Siegerehrung (TV, nach „🏆 Siegerehrung“). Läuft
 * einmal bis zum Ende, danach nahtlos `after` (der Song des Anlasses).
 * Danach bleibt es still, bis die Ansicht wechselt.
 * Fehlt die Datei oder blockiert der Browser, kommt die Fanfare.
 */
export const CEREMONY_MUSIC = {
  file: 'Media/Music/Champions Anthem.mp3',
  volume: 0.9,
  after: THEME.songs.after,
  afterVolume: 0.75,
};

/**
 * PAUSENMUSIK (TV-Hauptseite mit dem Spielstand, zwischen den Spielen):
 * die Rotation der Hell-of-Poker-App (Stand 28.12.2026, 20 Songs) in zufälliger Reihenfolge, einer nach
 * dem anderen. Startet ein Spiel, blendet sie aus; in der nächsten Pause
 * geht der Song weiter. Der Knopf „🎵 Musik aus“ schaltet auch sie stumm.
 */
export const PAUSE_MUSIC = {
  volume: 0.4,
  files: [
    '01-welcome-to-the-hell-of-poker', '02-beware-of-the-hork', '03-the-tale-of-bluff-sultan',
    '04-vision-vince', '05-kindness-has-its-price-the-poker-pope',
    '06-never-trust-the-man-with-the-beard-tribute-to-bert-igerman',
    '01-welcome-to-the-hell-of-poker-gospel', '02-beware-of-the-hork-nu-blues-version',
    '03-the-tale-of-bluff-sultan-nu-jazz-version', '04-vision-vince-nu-jazz-version',
    '05-kindness-has-its-price-the-poker-pope-nu-jazz-version',
    '06-never-trust-the-man-with-the-beard-nu-blues-version',
    '01-poker-im-wald',
    '07-vision-vince-alternate-take-bonus-track',
    '01-welcome-to-the-hell-of-poker-govinda-remix', '02-everybody-loves-a-family-pot',
    '03-learn-your-lesson-jencel-s-theme', '04-pocket-rockets', '05-set-over-set',
    '06-poker-with-the-lads',
  ].map((f) => `Media/Music/Pausenmusik/${f}.mp3`),
};

// Soundeffekte (alle CC0 von freesound.org, Quellen: Media/Sounds/QUELLEN.md).
// Pro Effekt: src = Datei, optional start/dur (Sekunden, Ausschnitt), vol (Lautstärke,
// darf über 1 liegen), fade (Ausblenden am Ende, Sekunden). null = Platzhalter-Klang.
export const SOUND_FILES = {
  tick:    { src: 'Media/Sounds/tick.mp3', start: 0.24, dur: 0.2, vol: 1.4 },     // letzte 5 Sekunden
  zeit:    { src: 'Media/Sounds/zeit.mp3', vol: 1.0 },                            // Countdown abgelaufen
  tusch:   { src: 'Media/Sounds/tusch.mp3', vol: 1.3 },                           // Kachel aufgedeckt („Tataaa“)
  fanfare: { src: 'Media/Sounds/fanfare.mp3', vol: 0.7 },                         // Spielsieg
  buzz:    { src: 'Media/Sounds/buzz.mp3', vol: 0.8 },                            // jemand hat gebuzzert
  correct: { src: 'Media/Sounds/correct.mp3', vol: 1.0 },                         // richtige Antwort
  wrong:   { src: 'Media/Sounds/wrong.mp3', vol: 0.8 },                           // falsche Antwort
  join:    { src: 'Media/Sounds/join.mp3', start: 0.75, dur: 2.4, fade: 0.8, vol: 1.2 }, // neuer Spieler in der Lobby
  reveal:  { src: 'Media/Sounds/reveal.mp3', vol: 2.0 },                          // Lösung / Start
  pop:     { src: 'Media/Sounds/pop.mp3', vol: 0.6 },                             // Schnipsel fällt, Begriff übersprungen
};

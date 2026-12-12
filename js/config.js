/* =====================================================================
   Wild Xmas – zentrale Einstellungen
   ---------------------------------------------------------------------
   Alles, was du als Veranstalter*in anpassen möchtest, steht HIER.
   Der restliche Code liest diese Werte nur.
   ===================================================================== */

/** Name der App (Fenstertitel, Überschriften). */
export const APP_NAME = 'Wild Xmas';

/**
 * Feste Spieler-Adresse. Sie steckt im QR-Code im Startbild und wird
 * in der Lobby als kleiner Text unter dem Glücksrad angezeigt.
 */
export const PLAYER_URL = 'https://mickymondstein-git.github.io/wild-xmas/';
export const PLAYER_URL_LABEL = 'mickymondstein-git.github.io/wild-xmas';

/**
 * STARTBILD der Lobby – die EINZIGE Stelle, an der der Dateiname steht.
 * Wenn du die Version mit QR-Code hast: Datei nach Media/Pictures legen
 * und hier den Namen eintragen (exakte Groß-/Kleinschreibung!).
 */
export const START_IMAGE = 'Media/Pictures/Wilde Weihnachten - Startseite.png';

/**
 * Lage des Team-Panels in der Lobby, in Prozent des 16:9-Bildes.
 * So gewählt, dass Moderator (links), Glücksrad (rechts) und Buzzer
 * frei bleiben. Bei einem neuen Startbild ggf. hier nachjustieren.
 */
export const LOBBY_PANEL = { left: 38, top: 53.5, width: 27, height: 35 };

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
  file: 'Media/Music/Wild Xmas Song Instrumental.mp3',   // instrumental – stört nicht beim Reden
  volume: 0.55,
};

/**
 * OPENER-SONG (TV, Gameshow-Opener nach „Los geht's!“). Läuft einmal;
 * der Opener ist auf seine Länge abgestimmt (1:25 – Zeiten in
 * js/core/intro.js). Danach übernimmt wieder LOBBY_MUSIC.
 */
export const OPENER_MUSIC = {
  file: 'Media/Music/Wild Xmas Song Opener.mp3',
  volume: 0.55,
};

/**
 * SIEGERHYMNE der Siegerehrung (TV, nach „🏆 Siegerehrung“). Läuft
 * einmal bis zum Ende, danach nahtlos `after` (der Song in voller Länge).
 * Die Startseiten-Musik pausiert solange.
 * Fehlt die Datei oder blockiert der Browser, kommt die Fanfare.
 */
export const CEREMONY_MUSIC = {
  file: 'Media/Music/Champions Anthem.mp3',
  volume: 0.9,
  after: 'Media/Music/Wild Xmas Song.mp3',
  afterVolume: 0.75,
};

/**
 * PAUSENMUSIK (TV-Hauptseite mit dem Spielstand, zwischen den Spielen):
 * die Songs der Hell-of-Poker-App in zufälliger Reihenfolge, einer nach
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
    '01-poker-im-wald', '02-poker-im-wald-live-at-millerntor-stadium-hamburg',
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

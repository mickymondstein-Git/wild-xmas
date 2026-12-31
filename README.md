# 🎄 Wild Xmas – Wilde Weihnachten, der schräge Spieleabend

Eine Party-Quiz-Konsole für den Browser, gedacht für 8–16 Personen in Teams, die in einem Raum spielen.

| Ansicht | Gerät | Adresse |
|---|---|---|
| 📺 **TV** | Laptop/Browser am Fernseher | `tv.html?room=…` (Link aus der Moderation) |
| 🎬 **Moderation** | Tablet | `host.html` |
| 📱 **Spieler** | Smartphones | **https://mickymondstein-git.github.io/wild-xmas/** (steckt im QR-Code im Startbild) |

Die App ist rein statisch und wird über GitHub Pages ausgeliefert. Den Spielstand gleicht die Firebase Realtime Database in Echtzeit zwischen allen Geräten ab, und zwar im kostenlosen Spark-Tarif.

---

## Inhalt

1. [Sofort ausprobieren (Demo-Modus)](#1-sofort-ausprobieren-demo-modus)
2. [Firebase-Projekt anlegen](#2-firebase-projekt-anlegen)
3. [Konfiguration eintragen](#3-konfiguration-eintragen)
4. [Security Rules einspielen](#4-security-rules-einspielen)
5. [Master-Passwort festlegen](#5-master-passwort-festlegen)
6. [GitHub Pages aktivieren](#6-github-pages-aktivieren)
7. [Probelauf mit mehreren Geräten](#7-probelauf-mit-mehreren-geräten)
8. [Der Spieleabend – Ablauf](#8-der-spieleabend--ablauf)
9. [Eigene Fragen hochladen](#9-eigene-fragen-hochladen)
10. [Startbild austauschen & Hintergrundmusik](#10-startbild-austauschen)
11. [Sounds](#11-sounds)
12. [Ein neues Spiel hinzufügen](#12-ein-neues-spiel-hinzufügen)
13. [Technik im Überblick](#13-technik-im-überblick)
14. [Hilfe, es klappt nicht!](#14-hilfe-es-klappt-nicht)

---

## 1. Sofort ausprobieren (Demo-Modus)

Solange in `js/config.js` noch `HIER_EINTRAGEN` steht, läuft die App im **Demo-Modus**. Das erkennst du an einer kleinen goldenen Leiste am unteren Rand. Alles funktioniert, aber die Daten liegen nur in **diesem einen Browser**. Zum Ausprobieren mit mehreren Tabs reicht das völlig.

Moderne Browser laden die Programmteile (ES-Module) nicht direkt von der Festplatte. Du brauchst deshalb einen kleinen lokalen Webserver. Am einfachsten geht das mit Python, das auf deinem Rechner schon installiert ist:

```powershell
cd "C:\Users\thoma\Documents\Privat\Claude\Claude Game Studio\Wild Xmas"
```

```powershell
python -m http.server 5500
```

Danach öffnest du im Browser:

- **Moderation:** http://localhost:5500/host.html. Im Demo-Modus kannst du ein beliebiges Wort als Master-Passwort eingeben und dann „Abend anlegen“ wählen.
- **TV:** http://localhost:5500/tv.html
- **Spieler 1:** http://localhost:5500/index.html?testspieler=1
- **Spieler 2:** http://localhost:5500/index.html?testspieler=2 (und so weiter)

> `?testspieler=N` erzeugt im selben Browser eine eigene Spieler-Identität. Ohne diesen Zusatz teilen sich alle Tabs eines Browsers dieselbe Person.

> **Demo trotz eingetragenem Firebase:** Häng `?demo` an die Adresse (z. B. `tv.html?demo`, `host.html?demo`). Der Tab bleibt dann im Demo-Modus, bis du ihn schließt – praktisch zum Ausprobieren, ohne die echte Datenbank anzufassen.

Zum Zurücksetzen gehst du in der Moderation auf ⚙️ **Raum** → **Demo zurücksetzen**.

---

## 2. Firebase-Projekt anlegen

1. Öffne https://console.firebase.google.com und melde dich mit einem Google-Konto an.
2. Klicke auf **„Projekt hinzufügen“** bzw. **„Create a project“**.
   - Als Name eignet sich z. B. `wild-xmas`.
   - **Google Analytics** brauchst du nicht, schalte es aus.
   - Klicke auf **Projekt erstellen**.
3. **Realtime Database anlegen**
   - Links im Menü: **Build → Realtime Database → Datenbank erstellen**.
   - Standort: **Belgien (europe-west1)**.
   - Wähle **„Im gesperrten Modus starten“**. Die richtigen Regeln spielen wir in Schritt 4 ein.
4. **Anonyme Anmeldung einschalten**
   - Links: **Build → Authentication → Jetzt starten**.
   - Reiter **Anmeldemethode** → **Anonym** → **Aktivieren** → **Speichern**.
   - Reiter **Einstellungen → Autorisierte Domains → Domain hinzufügen**: `mickymondstein-git.github.io`.
5. **Web-App registrieren**
   - Klicke oben links auf das Zahnrad ⚙️ und dann auf **Projekteinstellungen**.
   - Scrolle nach unten zu **„Meine Apps“** und klicke auf das Symbol **`</>`** (Web).
   - Als Spitzname eignet sich `Wild Xmas`. **Firebase Hosting** brauchst du **nicht**, weil wir GitHub Pages nutzen. Klicke auf **App registrieren**.
   - Firebase zeigt dir jetzt einen Block `const firebaseConfig = { … }`. Lass dieses Fenster offen.

> 💰 Der Spark-Tarif ist kostenlos und erlaubt 100 gleichzeitige Verbindungen. Für einen Spieleabend reicht das locker.

---

## 3. Konfiguration eintragen

Öffne `js/config.js` und ersetze den Block `FIREBASE_CONFIG` durch deine Werte:

```js
export const FIREBASE_CONFIG = {
  apiKey: 'AIza…',
  authDomain: 'wild-xmas-xxxxx.firebaseapp.com',
  databaseURL: 'https://wild-xmas-xxxxx-default-rtdb.europe-west1.firebasedatabase.app',
  projectId: 'wild-xmas-xxxxx',
  appId: '1:…:web:…',
};
```

- **Wichtig:** Die Zeile `databaseURL` muss mit drin sein. Falls sie im Firebase-Block fehlt, kopierst du die Adresse oben auf der Seite **Realtime Database → Daten**.
- Diese Werte sind **kein Geheimnis** und dürfen im öffentlichen Repo stehen. Geschützt werden die Daten über die Security Rules.
- Danach speichern, committen und pushen.

---

## 4. Security Rules einspielen

Die Regeln stehen in der Datei `database.rules.json`.

1. Firebase-Konsole → **Realtime Database** → Reiter **Regeln**.
2. Lösche den vorhandenen Text komplett.
3. Öffne `database.rules.json`, kopiere den **gesamten Inhalt** und füge ihn ein.
4. Klicke auf **Veröffentlichen**.

**Oder per Firebase CLI** (eingerichtet, `firebase.json` und `.firebaserc` liegen im Repo):

```powershell
firebase.cmd deploy --only database
```

Einmalig vorher: `npm.cmd install -g firebase-tools` und `firebase.cmd login` mit einem Konto, das **Inhaber** des Projekts ist. Mit `--dry-run` wird nur geprüft, nichts veröffentlicht. Achtung: Das ersetzt die Regeln in der Konsole komplett durch die Datei.

**Was die Regeln bewirken:**

- Lesen und schreiben kann nur, wer sich anonym angemeldet hat, also jedes Gerät, das die App öffnet.
- **Admins** sind Geräte, auf denen einmal das Master-Passwort eingegeben wurde. Nur sie dürfen Abende anlegen und den „aktiven Raum“ setzen.
- **Moderation** sind Admins sowie Geräte mit dem geheimen Moderations-Link. Nur sie steuern das Spiel, vergeben Punkte und verwalten Teams.
- **Spieler** dürfen nur ihren eigenen Eintrag (Name, Emoji, Team) ändern. Nach Schließen der Lobby dürfen sie sich nicht mehr selbst freischalten oder das Team wechseln.
- **Buzzer:** Ein Buzz kann nur geschrieben werden, solange noch keiner da ist, der Buzzer freigegeben ist und die Person nicht gesperrt ist. So ist garantiert, dass wirklich nur der Erste zählt.
- **Eigene Inhalte** (Fragen, Bilder) liegen spielweise in `library/…` und gelten für jeden Abend. Lesen und ändern dürfen sie nur Admins und die Moderation des **aktiven** Abends.
- **Bilder für Unwrapped** liegen dort ebenfalls. Erst wenn ein Bild drankommt, gibt die Moderation genau dieses eine unter `rooms/{id}/gameMedia` für den TV frei.
- **Musik für Mind the Gap** liegt in `libraryMedia/…` (gleiche Rechte wie `library`, aber getrennt, damit die Moderation nicht bei jedem Start alle Songs lädt). Auch hier gibt die Moderation nur den gerade gespielten Ausschnitt unter `gameMedia` für den TV frei.
- **Uhrabgleich:** Unter `clock/{uid}` schreibt jedes Gerät nur seinen eigenen Server-Zeitstempel. Damit messen TV und Handys im Musikspiel die Zeit auf wenige Hundertstel genau.
- **Fragen und Lösungen** (`hostOnly/…`) kann nur die Moderation lesen. **Geheime Begriffe** für einzelne Personen (`private/{id}`) kann nur diese Person lesen. TV und Handys sehen also nie mehr, als sie sollen.

---

## 5. Master-Passwort festlegen

Das Master-Passwort steht **nur** in der Datenbank und **nie** im Repo.

1. Firebase-Konsole → **Realtime Database** → Reiter **Daten**.
2. Fahre mit der Maus über die oberste Zeile (die Datenbank-Adresse) und klicke auf **＋**.
3. Gib als Schlüssel `secrets` ein. Den Wert lässt du leer und klickst stattdessen beim neuen Eintrag noch einmal auf **＋**.
4. Darunter legst du den Schlüssel `masterKey` an. Als Wert trägst du dein Passwort ein, z. B. `Glühwein-2026!`.
5. Klicke auf **Hinzufügen**.

So sieht das Ergebnis aus:

```
(deine Datenbank)
└── secrets
    └── masterKey: "Glühwein-2026!"
```

Auf dem Tablet öffnest du `…/wild-xmas/host.html` und gibst das Passwort **einmal** ein. Das Tablet merkt sich die Anmeldung.

---

## 6. GitHub Pages aktivieren

*(Nachdem der Code zum ersten Mal nach GitHub gepusht wurde.)*

1. Öffne https://github.com/mickymondstein-Git/wild-xmas → **Settings** → links **Pages**.
2. Unter **Build and deployment**:
   - **Source:** `Deploy from a branch`
   - **Branch:** `main`, Ordner **`/ (root)`** → **Save**
3. Nach 1–2 Minuten ist die App erreichbar unter **https://mickymondstein-git.github.io/wild-xmas/**.

Jeder weitere Push wird automatisch veröffentlicht. Das dauert jeweils etwa eine Minute. Falls du danach noch die alte Version siehst, lade die Seite mit Strg+F5 neu.

---

## 7. Probelauf mit mehreren Geräten

Mit **Firebase** (nach Schritt 2–6):

1. **Tablet bzw. erster Browser:** `…/wild-xmas/host.html` → Master-Passwort → **Abend anlegen**.
2. **TV:** Unter ⚙️ **Raum → TV-Link** auf „Öffnen“ tippen oder den QR-Code mit dem TV-Gerät scannen. Der TV zeigt den geschlossenen Vorhang mit **„Gleich geht’s los …“** – ohne Knopf. Am Tablet hebt **🎭 Abend starten – Vorhang auf!** (Lobby-Karte) den Vorhang: dahinter das Anmeldebild mit QR-Code und Hintergrundmusik (Instrumental, `LOBBY_MUSIC` in `js/config.js`). Damit Ton und Vollbild am TV ohne Klick gehen, startet der TV-Laptop die Seite über die Desktop-Verknüpfung **„Wild Xmas TV“**: Chrome im Kiosk-Modus (Vollbild ohne Leisten) mit erlaubtem Autoplay, eigenem Profil (läuft neben dem normalen Chrome) und `tv.html` ohne Raum-Angabe (folgt dem aktiven Abend). Ziel der Verknüpfung: `chrome.exe --kiosk --autoplay-policy=no-user-gesture-required --user-data-dir="%LOCALAPPDATA%\WildXmasTV" --no-first-run https://mickymondstein-git.github.io/wild-xmas/tv.html`. Beenden mit **Alt+F4**, neu laden mit **Strg+Shift+R**. Ohne Verknüpfung genügt notfalls ein Klick auf den Vorhang. Der eigentliche Opener startet erst mit **🎬 Show starten!** in der Moderation (siehe Abschnitt 8). Zum Ausprobieren spielt `tv.html?opener` den Opener schon beim ersten Klick.
3. **Spieler:** `https://mickymondstein-git.github.io/wild-xmas/` öffnen.
   - Am Rechner reichen **Inkognito-Fenster** oder **verschiedene Browser** (Chrome, Edge, Firefox). Jedes Fenster ist eine eigene Person.
   - Alternativ geht `…/wild-xmas/?testspieler=1`, `?testspieler=2` … in normalen Tabs.
4. Teste auch das Unangenehme: einen Spieler-Tab neu laden, das WLAN kurz aus- und wieder einschalten, das Handy drehen und in den Standby schicken. Danach sollte jede Person wieder in ihrem Team und im laufenden Spiel landen.

---

## 8. Der Spieleabend – Ablauf

1. **Abend anlegen** (Tablet). Er wird automatisch der aktive Raum.
2. **Lobby** (TV zeigt das Startbild). Gäste scannen den QR-Code im Startbild, geben einen Namen ein, machen ein **Selfie** (oder nehmen ein Foto aus der Galerie) und warten. **Das Team teilst du zu:** In der Lobby-Steuerung stehen alle Gäste ohne Team unter „🧭 Noch ohne Team“ – Team antippen, fertig. Dazu läuft die Hintergrundmusik (am TV einmal „🔊 Ton an“ klicken, mit „🎵 Musik aus“ stummschalten).
   - **Selfie:** „📸 Selfie“ öffnet direkt die Frontkamera, „🖼️ Foto“ die Galerie. Man rückt das Gesicht in die Mitte und zoomt – kein Filter, keine Deko. Gespeichert wird nur ein kleines quadratisches Foto (240 px, ca. 20–35 KB) im Raum, ganz ohne Fremddienst. Es erscheint in der Lobby, am Tablet und groß auf dem TV, wenn die Person buzzert.
   - **Nach dem Abend:** Unter ⚙️ **Raum → Alle Selfies löschen** entfernst du alle Fotos mit einem Klick.
   - Unter 👥 **Teams** kannst du Teams umbenennen (🎲 = schräger Vorschlag), die Farbe ändern (Farbpunkt antippen), Spieler verschieben (Auswahlfeld) und **zufällig verteilen**. Gäste können ihr Team selbst nicht wählen oder ändern.
   - Mit **🔒 Lobby schließen** müssen Nachzügler danach von dir freigegeben werden (Hinweis am Reiter 👥 Teams).
3. **🎬 Show starten!** (Lobby-Steuerung), wenn alle angemeldet und eingeteilt sind. Auf dem TV fällt der Vorhang, hebt sich wieder, und der Gameshow-Opener läuft mit eigenem Song (`Media/Music/Wild Xmas Song Opener.mp3`, 1:25 – `OPENER_MUSIC`; Opener und Song enden zusammen): Begrüßung, „Zwei Teams. Acht spektakuläre Spiele. Ein Pokal.“ (Spielnamen werden bewusst nicht verraten), dann laufen **die Teams ein – jeder Spieler als Wackelkopf-Figur** (Selfie als Kopf, Comic-Körper im Trikot der Teamfarbe; ohne Selfie das Emoji), abwechselnd Team 1 von links und Team 2 von rechts. Zum Schluss erscheint der Gastgeber (`HOST_NAME` in `js/core/intro.js`) in der Mitte, alle jubeln, dann „Viel Vergnügen!“. Die Einlaufzeit teilt sich automatisch auf alle auf – bei 8 Spielern gut 4 Sekunden pro Kopf, bei 6 Spielern 6. Ohne eigene Sounds und ohne Weihnachtsbezug (passt auch an Silvester). Ein Klick am TV überspringt den Opener. Spieler ohne Team kommen nicht vor – die Moderation fragt dann nach. War der TV-Vorhang noch zu, startet die Show mit dem Klick auf „Los geht’s!“. Danach läuft auf der Hauptseite die Hintergrundmusik, bis das erste Spiel startet. Ohne Opener weiter: oben „TV: Hauptseite“.
4. **Hauptseite** (TV): Die Spielkacheln erscheinen in eurer Reihenfolge, zunächst **verdeckt** („Spiel 3 · ?“), dazu der Punktestand.
5. **🗓 Ablauf des Abends** (Moderation, Hauptseite): Reihenfolge mit **▲▼** festlegen, pro Spiel die **Rundenzahl** mit **−/+** (was eine Runde ist, steht dabei, z. B. „1 Runde = 1 Bild“). Mit ✕ nimmst du ein Spiel heraus, mit ＋ kommt es wieder dazu.
   - **▶ … aufrufen & starten** startet das nächste Spiel laut Ablauf. Erst jetzt zeigt die TV-Kachel den Namen. Jedes Spiel lässt sich auch außer der Reihe starten.
   - **Freie Wahl** (Häkchen im Ablauf): Der TV zeigt alle Spielnamen von Anfang an, ohne Nummern. Du tippst in der Steuerung jedes Mal an, was als Nächstes gespielt wird. Die Punkte richten sich danach, als wievieltes ein Spiel drankommt.
   - Nach der Wertung zeigt die Kachel das **Ergebnis** (Siegerteam und Punkte).
6. **Spielen.** Oben in der Moderation steht **Runde x / n**. Mit **＋ Zusatzrunde** verlängerst du spontan (z. B. wenn es Spaß macht oder ein Entscheidungsspiel gebraucht wird), mit **−** kürzt du. Sind alle Runden gespielt, erscheint ein Hinweis. Bei den Live-Spielen (Doppelpack, Luftbrücke) schaltest du mit **▶ Runde n starten** weiter. Am Ende tippst du auf **🏁 Spiel beenden & werten**.
   - Der Sieger des *n*-ten Spiels bekommt ***n* Punkte**: Spiel 1 bringt 1 Punkt, Spiel 2 bringt 2 Punkte und so weiter.
   - Bei **Gleichstand** startest du einen **⚡ Tiebreak**. Dann spielen nur noch die gleichauf liegenden Teams weiter, bis es einen eindeutigen Sieger gibt.
7. **Die Spiele:**
   - **🎁 Unwrapped** (intern `bild-haeppchen`): Ein Foto liegt unter 9 schief geschnittenen Schnipseln im 70er-Tapetenmuster. Alle 4 Sekunden fällt einer weg – in zufälliger Reihenfolge, verstreut übers Bild, nie zwei Nachbarn direkt nacheinander. Wer das Motiv erkennt, buzzert und antwortet dir. **✓ Richtig** gibt einen Punkt fürs Team und deckt alles auf; danach **Nächstes Bild**. **✗ Falsch** sperrt die Person für dieses Bild, und das Aufdecken läuft genau dort weiter, wo es beim Buzz stand. Außerdem gibt es **⏸ Pause** und **👁 Auflösen** (ohne Punkt). Am Tablet siehst du das ganze Bild, die verdeckten Häppchen nur abgedunkelt.
   - **🧠 Gleich gedacht** (intern `gleich-gedacht`): Alle Teams bekommen gleichzeitig dieselbe Frage (z. B. „Nenne ein typisches Weihnachtsessen“), jede Person tippt geheim eine Antwort ins Handy. Mit **⏹ Eingabe schließen** gruppiert die App gleiche Antworten im eigenen Team – großzügig bei Groß/klein, Artikeln, Umlauten, Plural und kleinen Tippfehlern. Jede Person, deren Antwort mit mindestens einer anderen aus dem Team übereinstimmt, bringt **1 Punkt** (3× „Gans“ + 1× „Raclette“ = 3 Punkte). Zunächst ist alles verdeckt: Du **entblätterst pro Team eine Antwort nach der anderen** (**▶ Nächste aufdecken** – Einzelgänger zuerst, die größte Übereinstimmung zum Schluss; **👁** deckt gezielt eine Gruppe auf, **👁 Alles aufdecken** den Rest). Punkte gibt es erst beim Aufdecken, damit der Punktestand nichts verrät. Seht ihr zwei Antworten als gleich an, die App aber nicht („Weihnachtsgans“ / „Gans“): erst die eine, dann die andere antippen → zusammengelegt. **✂** löst eine Antwort wieder heraus. Die Punkte rechnen sich bei jeder Korrektur neu. Fragen unter ⚙️ Raum → Inhalte → ✏️ Fragen bearbeiten (eine pro Zeile).
   - **🃏 Poker Face** (intern `poker-face`): Ein Team erzählt. Jede*r im Team bekommt geheim aufs Handy **Wahrheit** oder **Lüge** (zufällig, Karte gedrückt halten zum Anschauen) und erzählt nacheinander eine Geschichte zur Frage auf dem TV. Nach jeder Geschichte einigen sich die anderen Teams, du tippst ihren Tipp ein (😇/🤥) und tippst auf **👁 Auflösen**. Richtig geraten: +1 fürs ratende Team. Reingelegt: +1 fürs erzählende Team. Danach erzählt das nächste Team mit einer neuen Frage. Du siehst am Tablet alle Rollen.
   - **🚇 Mind the Gap** (intern `refrain`, Arbeitstitel): Wer dran ist, bekommt **vier Songs** aufs Handy und wählt einen. Du startest den Song, er läuft auf dem TV und wird kurz vor dem Refrain stumm. Die Person drückt am Handy genau dann, wenn der Refrain einsetzen würde. Danach läuft der Song an der Stelle weiter, eine Zeitleiste zeigt Stummschaltung, Druck und Refrain. Pro Runde spielt je eine Person pro Team, die genaueste holt +1. Wichtig: Am TV einmal klicken („Ton an“), sonst bleibt es stumm.
   - **📊 Hitparade** (intern `ranking-duell`): Zwei Teams, eine Rangliste mit 3–8 Plätzen (z. B. „Top 6: Bond-Darsteller nach Anzahl Filme“), auf dem TV verdeckt. **Duell:** Je eine Person pro Team hat den Buzzer frei (reihum wechselnd). Wer zuerst drückt, antwortet; du tippst die passende Zeile an oder **❌ Falsch**. Platz 1 (bei Gleichstand jeder Platz 1) holt das Team sofort ans Spiel. Sonst darf die andere Person kontern und braucht einen **höheren** Platz (war die erste Antwort falsch, reicht jede richtige). Liegen beide daneben, kommt automatisch das nächste Paar. **Spielen:** Das Team antwortet reihum, du wertest jede Antwort. **Klauen:** Nach drei ❌ darf das andere Team nach Absprache **eine** Antwort nennen – richtig, dann bekommt es alle Punkte der Runde. Punkte: 1 pro gefundene Antwort (auch die aus dem Duell). Danach deckst du die fehlenden Antworten nacheinander auf und startest die nächste Frage. **↩ Rückgängig** nimmt den letzten Schritt zurück (auch vergebene Punkte). Gibt es mehr als zwei Teams, wählst du vor jeder Frage, welche zwei spielen.
   - **🤝 Doppelpack** (intern `doppelpack`, Arbeitstitel): läuft im Raum, nicht am Bildschirm. Je zwei Personen binden mit je einer Hand gemeinsam eine Schleife. Du erklärst die Regeln live. Der TV zeigt eine Schleifen-Animation.
   - **🍬 Luftbrücke** (intern `luftbruecke`, Arbeitstitel): läuft im Raum. **Alle Teams gleichzeitig** transportieren **2 Minuten** lang Schoko-Linsen mit dem Strohhalm (der 2:00-Countdown ist voreingestellt). Danach zählst du und tippst pro Team die **Anzahl** ein – das ist direkt der Spielstand, wer am meisten hat, gewinnt. Der TV zeigt einen Strohhalm, der Linsen von Schale zu Schale trägt.
   - **🧩 Doppelt hält schlechter** (intern `doppelt-nicht`): Alle Teams bekommen gleichzeitig dieselbe **Kategorie mit begrenzt vielen Lösungen** (4–20, z. B. „Mitglieder der Beatles“). Jede Person tippt geheim am Handy **einen** Begriff, **1 Minute** Zeit (die Eingabe schließt von selbst oder per ⏹). **1 Punkt** für jeden richtigen Begriff, den im eigenen Team nur eine Person genannt hat – doppelt Genanntes zählt für keinen, Falsches zählt 0. Die App prüft gegen die hinterlegte Lösungsliste (großzügig bei Groß/klein, Umlauten, kleinen Tippfehlern und hinterlegten Kurzformen); Zweifelsfälle tippst du am Tablet an (richtig ↔ falsch, Punkte rechnen sich neu). Nach dem Schließen sind alle Antworten verdeckt; du deckst pro Team **eine nach der anderen** auf (▶ Nächste aufdecken – falsche zuerst, dann doppelte, die gültigen zum Schluss; oder 👁 Alles aufdecken). Punkte gibt es erst beim Aufdecken. Der TV zeigt die Karten (grün +1, „doppelt!“ durchgestrichen, falsch rot), auf Knopfdruck die komplette Lösungsliste. Kategorien: ⚙️ Raum → Inhalte → ✏️ Kategorien bearbeiten (`# Kategorie`, darunter eine Lösung pro Zeile, Kurzformen mit `|`). Standard 3 Runden.
   - **🌗 Grauzone** (intern `grauzone`): Die Teams sind **abwechselnd** dran. Ein Gegensatzpaar (z. B. „alt ◀▶ jung“, links = 1, rechts = 10) erscheint auf dem TV, eine Person des Teams (reihum) bekommt **geheim eine Zahl** aufs Handy (gedrückt halten zum Anzeigen; 2–9 gleich häufig, 1 und 10 nur selten) und nennt laut einen Begriff, der an diese Stelle passt. Das Team berät sich und sagt einen Tipp, das andere Team schätzt: zu hoch, genau oder zu niedrig. Du gibst beides am Tablet ein (👁 Zahl ansehen geht auch), dann 🎬 Auflösen. Passt ein Paar nicht, zieht **🔄 Anderes Paar** ein neues Paar und eine neue Zahl für dieselbe Person – solange noch kein Tipp eingetippt ist. Punkte: genau 3, eins daneben 2, zwei daneben 1; richtige Einschätzung des Gegners 1 (bei „genau“ nur, wenn der Tipp exakt stimmt). Paare: ⚙️ Raum → Inhalte → ✏️ Gegensatzpaare bearbeiten (eine Zeile `links – rechts`). Standard 3 Runden (1 Runde = jedes Team einmal).
   - **🧐 Klugscheißer** (intern `klugscheisser`): Auf dem TV steht ein echtes, aber kaum bekanntes **Wort**. **Ein Team schreibt:** Jede Person tippt eine eigene falsche Erklärung ins Handy (Uhr 2:00, schließt nicht von selbst). Ist das Team kleiner als das andere, schreibst du am Tablet **eine dazu** (💡 übernimmt einen Vorschlag; per Knopf auch an- und abschaltbar). Mit **⏹ Eingabe schließen** liest du **gegen** und besserst Tippfehler direkt aus – der TV zeigt noch nichts. Trifft jemand zufällig die echte Bedeutung, formulierst du sie um oder leerst das Feld. **📺 Alle Erklärungen zeigen** mischt die falschen mit der echten; alles steht in GROSSBUCHSTABEN ohne Schlusspunkt, damit die Schreibweise nichts verrät. **Das andere Team rät:** Es einigt sich, eine Person (reihum) tippt, dann **👀 Tipp zeigen** und **🎬 Auflösen**. Punkte: echte Erklärung gefunden **2** fürs ratende Team, reingefallen **1** fürs schreibende. Beim nächsten Wort wird gewechselt. Kennt jemand das Wort schon vorher: **🔄 Anderes Wort**. Wörter: ⚙️ Raum → Inhalte → ✏️ Wörter bearbeiten (eine Zeile `Wort | echt | falsch`). Standard 3 Runden (1 Runde = jedes Team schreibt einmal).
   - **🤫 Funkstille** (intern `pantomime`, Arbeitstitel): Begriffe raten in zwei Runden – **Runde 1 🤫 Pantomime** (kein Wort), **Runde 2 🍾 Korken** (Korken im Mund, nur mit Worten erklären, keine Gesten, Begriff und Wortteile tabu). Zu Beginn jeder Runde blendet der TV groß „Runde 1: Pantomime“ bzw. „Runde 2: Korken“ ein. Zwei **getrennte Begriffs-Töpfe**: Pantomime zieht aus 🏃 Tätigkeiten & Situationen, 👷 Berufe, 🏅 Sport, 🐾 Tiere, ⚙️ Dinge & Maschinen; Korken aus 🎬 Filmtitel, ⭐ Prominente, 💬 Sprichwörter & Redewendungen, 🎵 Songtitel (ist ein Topf leer, hilft der andere aus; das Gebiet steht groß auf dem TV). Ein Team ist **3 Minuten** dran: eine Person erklärt bzw. stellt dar, der Rest rät, dann wechselt die Person – **mit Korken nach 3 Begriffen am Stück** (übersprungene zählen mit; TV und Tablet zeigen groß „🔄 Spielerwechsel!“), **bei Pantomime nach jedem Treffer**. Die App kennt nur Teams, das Team wechselt selbst durch. Jedes Team ist einmal pro Runde dran (Rundenzahl im Ablauf, Standard 2; Zusatzrunden wechseln Pantomime und Korken ab). Die Begriffe stehen **nur auf deinem Tablet** – gedrückt halten, der Person zeigen. **▶ 3:00 starten**, dann **✓ Erraten** (+1, nächster Begriff) oder **⏭ Überspringen**. Erratene Begriffe erscheinen danach auf dem TV. Nach 3:00 endet der Zug von selbst („doch noch erraten“ ist danach noch möglich). Danach schlägt die App das nächste Team vor; sind alle Runden gespielt, „Spiel beenden & werten“ oder ＋ Zusatzrunde.
   - **Für beide Live-Spiele** (gemeinsamer Baustein `js/core/live-game.js`): Du erklärst die Regeln live. Am Tablet wählst du ⏱ Stoppuhr oder ⏳ Countdown (0:30 bis 2:00) – die Uhr erscheint groß auf dem TV, die letzten 5 Sekunden ticken, bei 0 kommt „ZEIT!“. Punkte vergibst du mit −/+. Keine Inhalte nötig.
   - Der **Moderator** auf dem TV reagiert mit: Spannung beim Buzz, Jubel bei richtig, Kopfschütteln bei falsch.
8. **Korrekturen** machst du jederzeit unter 🏆 **Punkte**, mit −/+ oder indem du eine Wertung löschst.

9. **🏆 Siegerehrung** (Steuerung → Hauptseite oder ⚙️ Raum, mit Nachfrage – startet **nie automatisch**, auch wenn der Sieg nach Punkten schon feststeht): Der Fernseher feiert das Siegerteam: alle Spieler als **jubelnde Wackelkopf-Figuren mit Pokal** (Selfie als Kopf), Konfetti, Micky links im Bild – ohne Podest und ohne Zweitplatzierte (bei Gleichstand an der Spitze beide Teams). Dazu die **Siegerhymne** (`Media/Music/Champions Anthem.mp3`) und nahtlos danach einmal der **Song des Anlasses** (`songs.after` in `js/config.js`), dann bleibt es still; „🎵 Musik aus“ stoppt sie. Die Handys verabschieden sich, die Lobby schließt. Ein laufendes Spiel wird ohne Wertung abgebrochen. Punkte und Selfies bleiben erhalten; mit **↩ Zurück ins Spiel** wird weitergespielt.

**🐞 Feedback** (Knopf oben neben dem Logo): Fällt dir beim Testen etwas auf, tipp drauf und schreib es auf. Abend, Uhrzeit, offener Reiter, was der TV zeigt, das laufende Spiel mit Schritt und Frage, Gerät und die letzten Skriptfehler werden automatisch mitgespeichert. Die Liste steht unter ⚙️ **Raum → 🐞 Feedback** (abhaken, löschen, alles als Text kopieren). Lesen können sie nur Admins (`feedback/` in der Datenbank).

Über die Knöpfe **TV: Lobby / Hauptseite / Spiel** oben im Tablet bestimmst du jederzeit, was der Fernseher zeigt.

---

## 9. Eigene Fragen hochladen

**Echte Fragen gehören NICHT ins Repo**, denn es ist öffentlich. Lege deine Datei irgendwo auf deinem Rechner ab. Wenn du sie im Projektordner speichern willst, nimm den Unterordner `inhalte/`, den Git automatisch ignoriert.

Format: **eine** JSON-Datei mit einem Abschnitt pro Spiel.

```json
{
  "poker-face": [
    { "frage": "Erzähl von einem Geschenk, das gar nicht gut ankam." },
    { "frage": "…" }
  ],
  "pantomime": [
    { "begriff": "Der weiße Hai", "kategorie": "film" },
    { "begriff": "…" }
  ]
}
```

In der Moderation gehst du auf ⚙️ **Raum → 📂 JSON-Datei hochladen**. Die Inhalte gehören zum **Spiel**, nicht zum Abend: Sie gelten an jedem Abend, bis du sie austauschst oder unter ⚙️ Raum → Inhalte löschst. Lesbar sind sie nur für die Moderation. Hast du für ein Spiel nichts hochgeladen, nimmt die App die Beispielinhalte aus dem Repo (`games/<spiel>/beispiel.json`).

**Fotos für Unwrapped** lädst du nicht per JSON hoch, sondern direkt am Tablet: ⚙️ **Raum → Inhalte → 🖼️ Bilder verwalten**.

1. Lege die Bilder in einen Ordner auf deinem PC, am besten `inhalte/unwrapped/` im Projektordner (Git ignoriert ihn, nichts davon landet im öffentlichen Repo).
2. **Der Dateiname ist die Lösung:** `Helene Fischer.jpg` → „Helene Fischer“. Eine Nummer vorne legt die Reihenfolge fest und wird weggelassen: `03 Eiffelturm.jpg` → „Eiffelturm“.
3. In der Moderation am PC: **📁 Ganzen Ordner importieren** und den Ordner wählen – oder den Ordner einfach ins Fenster ziehen. Die Bilder werden auf max. 1600 px verkleinert und gehören zum Spiel – sie gelten an jedem Abend, bis du sie austauschst (z. B. nächstes Jahr: alte löschen, neuen Ordner importieren).
4. Kommen später Bilder dazu: einfach nochmal importieren. Bilder mit schon vorhandener Lösung werden übersprungen.
5. Lösungen bei Bedarf korrigieren, mit ▲/▼ umsortieren, 🗑 löscht ein Bild.

Ohne eigene Fotos spielt die App vier gezeichnete Beispielbilder.

**Fragen für Poker Face:** ⚙️ **Raum → Inhalte → ✏️ Fragen bearbeiten**, eine Frage pro Zeile, dann 💾 Speichern.

**Begriffe für Funkstille:** ⚙️ **Raum → Inhalte → ✏️ Begriffe bearbeiten** – neun Felder (Korken: Filmtitel, Prominente, Sprichwörter & Redewendungen, Songtitel · Pantomime: Tätigkeiten & Situationen, Berufe, Sport, Tiere, Dinge & Maschinen), ein Begriff pro Zeile, dann 💾 Speichern.

**Fragen für die Hitparade:** ⚙️ **Raum → Inhalte → ✏️ Fragen bearbeiten**. Ein Block pro Frage, dazwischen eine Leerzeile. Erste Zeile die Frage, darunter die Antworten mit Platz:

```
Top 5: Tiere nach Anzahl der Beine
1. Spinne (8)
2. Käfer (6)
3. Hund (4)
3. Katze (4)
5. Huhn (2)
```

Gleiche Nummer = Gleichstand (zählt im Duell gleich hoch). Was in Klammern steht, erscheint beim Aufdecken mit auf dem TV.

**Songs für Mind the Gap** am PC: ⚙️ **Raum → Inhalte → 🎵 Songs verwalten**.

1. **🎵 MP3s auswählen** (oder einen Ordner bzw. die Dateien ins Fenster ziehen). Bei vielen Dateien hilft die Suche.
2. Song **✂️ Öffnen**: Titel und Interpret kommen aus der MP3. Anhören, in die Wellenform klicken zum Springen.
3. **🔇 Stumm ab hier** kurz vor dem Refrain setzen (am besten am Ende einer Zeile, 3–8 s vorher), **🎶 Refrain** genau aufs erste Wort. Feinjustieren mit −/+ und der Lupe.
4. **🎧 Probehören wie im Spiel**, dann **💾 Speichern**. Gespeichert wird der Song ab Beginn bis 12 s nach dem Refrain-Einsatz (zum Reinhören), ohne Neukodierung, meist 1–3 MB. Gleicher Titel noch mal gespeichert = ersetzt.
5. Unter „Gespeicherte Songs“ kannst du die Marken später nachjustieren oder Songs löschen.

Ohne eigene Songs spielt die App sechs synthetische Testlieder.

---

## 10. Startbild austauschen

**Weihnachten oder Silvester:** In `js/config.js` steht oben `const ANLASS = 'silvester';`. Mit `'xmas'` ist wieder die Weihnachtsfassung aktiv. Der Umschalter wechselt Name, Startbild, Musik, Texte, Teamnamen, Symbole und den Effekt am TV (Schnee oder Goldfunken mit Raketen). Alles steht je Anlass im Block `THEMES`. Zum Anschauen ohne Umstellen hängst du `?anlass=xmas` an die Adresse. Inhalte, die nur zu einem Anlass passen (z. B. Weihnachtslieder), stehen in der Datenbank unter `library/_nurFuer/{anlass}/{spiel}` und kommen bei anderen Anlässen nicht dran.

**Mitternacht (nur Silvester):** Am 31.12. zeigt die Hauptseite eine kleine Uhr. Um 23:59 Uhr legt sich am TV ein Countdown über alles, um 0:00 Uhr kommen Feuerwerk und „Frohes neues Jahr“, nach 30 Sekunden geht es weiter. Unter ⚙️ **Raum → 🕛 Mitternacht** lässt er sich ausschalten und mit **🎆 Probelauf** ausprobieren. Es zählt die Uhrzeit am TV-Laptop.

Die Startbilder liegen in `Media/Pictures/`. Beim Weihnachtsbild steckt der QR-Code im Bild, beim Silvesterbild setzt ihn die App in den leeren Kreis (`qrCircle`).

1. Willst du ein anderes Bild verwenden, lege es nach `Media/Pictures/`.
2. Trage den Dateinamen in `js/config.js` beim Anlass unter `startImage` ein. Das ist die **einzige** Stelle im Code. **Groß- und Kleinschreibung müssen exakt stimmen**, denn GitHub Pages unterscheidet sie, Windows nicht.
3. Falls das Team-Panel etwas verdeckt, passt du `lobbyPanel` in derselben Datei an. Die Werte sind Prozent des Bildes.
4. Committen und pushen.

**Hintergrundmusik:** `LOBBY_MUSIC` in `js/config.js` (Datei und Lautstärke). Sie läuft auf Warte- und Lobby-Bildschirm und blendet bei der Hauptseite aus.

**Eigene Lobby-Musik nur vom Laptop:** Am TV die Maus bewegen und **📁 Lobby-Musik** klicken (oder eine MP3 auf die Seite ziehen). Die Datei ersetzt `LOBBY_MUSIC` und bleibt nur in diesem Browser gespeichert – nicht auf GitHub, nicht in der Datenbank. Gedacht für Musik, die nicht öffentlich sein darf. Sie gilt je Browser-Profil, also im Fenster der Verknüpfung „Wild Xmas TV“ wählen. **✖ Entfernen** (zweimal klicken) stellt die normale Musik wieder her.

---

## 11. Sounds

Die Soundeffekte liegen in `Media/Sounds/` (alle **CC0** von freesound.org, Quellen in `Media/Sounds/QUELLEN.md`) und sind in `js/config.js` unter `SOUND_FILES` eingetragen. Pro Effekt lassen sich ein Ausschnitt (`start`, `dur` in Sekunden), die Lautstärke (`vol`, auch über 1) und ein Ausblenden am Ende (`fade`) einstellen. Steht dort `null`, erzeugt der Browser einen einfachen Platzhalter-Klang.

| Name | Wann |
|---|---|
| `tick` | Uhr tickt in den letzten 5 Sekunden eines Countdowns |
| `zeit` | Countdown abgelaufen („ZEIT!“) |
| `tusch` | „Tataaa“, sobald die Moderation ein Spiel aufruft (Kachel wird aufgedeckt) |
| `fanfare` | Spielsieg |
| `buzz` | jemand buzzert |
| `correct` / `wrong` | richtig / falsch |
| `join` | neue Person in der Lobby (Weihnachtsglocken) |
| `reveal` | Lösung wird gezeigt, Uhr startet |
| `pop` | Schnipsel fällt weg (Unwrapped), Begriff übersprungen (Funkstille) |

Die **Siegerhymne** steht separat in `js/config.js` unter `CEREMONY_MUSIC` (fehlt sie, kommt die Fanfare).

---

## 12. Ein neues Spiel hinzufügen

Jedes Spiel ist ein eigenes Modul in einem eigenen Ordner. Der Kern muss dafür nicht angefasst werden.

1. Kopiere ein ähnliches Spiel, z. B. `games/poker-face/`, nach `games/<neue-id>/`. Für Spiele, die im Raum laufen (ohne Inhalte), reicht der Baustein `js/core/live-game.js` – siehe `games/luftbruecke/`.
2. Passe `index.js` an: `id` (= Ordnername), Titel, Icon, Regeln, `validateContent`, `setup` – und für den Ablauf `defaultRounds`, `roundUnit` (was eine Runde ist) sowie `roundsDone(game, state)` (fertig gespielte Runden; ohne diese Funktion zählt die Moderation per Knopf).
3. Schreibe die drei Ansichten `tv.js`, `host.js` und `player.js`. Jede exportiert `mount(el, ctx)` und gibt eine Aufräum-Funktion zurück.
4. Trage das Spiel in `games/registry.js` ein, das ist eine Import-Zeile.

Kachel, Eintrag im Ablauf, Moderations-Liste und Inhalts-Upload entstehen danach automatisch.

Was `ctx` den Ansichten anbietet, steht ausführlich kommentiert in `js/core/games.js`. Das Wichtigste:

- `ctx.subscribe(fn)`: live auf den Zustand hören
- `ctx.updateGame({...})`: öffentlichen Spielzustand ändern (nur Moderation)
- `ctx.hostGame()` / `ctx.updateHostGame()`: geheime Daten (nur Moderation)
- `ctx.setPrivate(uid, daten)`: z. B. einen Begriff **nur** an die erklärende Person schicken
- `ctx.addRoundPoints(teamId, +1)`: spielinterner Zähler. Daraus ermittelt der Kern den Sieger.
- `game.inputs/{uid}` und `game.teamInputs/{teamId}`: Eingaben der Spieler (Schätzfragen, Multiple Choice), solange `game.inputsOpen` true ist. Die Security Rules dafür gibt es schon.

---

## 13. Technik im Überblick

```
index.html            Spieler (feste Adresse)
tv.html               TV
host.html             Moderation
css/                  theme.css (Designsystem) · tv.css · host.css · player.css
js/config.js          ← alle Einstellungen (Firebase, Startbild, Sounds, Teams)
js/fb.js              Datenbank-Anbindung (Firebase oder Demo-Speicher)
js/core/              Kern: Store, Teams, Punkte, Ablauf & Runden (plan.js), Sound, Aktionen …
js/views/             tv.js · host.js · player.js
games/registry.js     Liste der Spiele
games/<spiel>/        ein Ordner pro Spiel
database.rules.json   Firebase Security Rules
Media/Pictures/       Bilder
```

**Datenmodell (Realtime Database):**

```
activeRoom                 ID des gerade aktiven Abends
admins/{uid}               Geräte mit Master-Passwort
secrets/masterKey          Master-Passwort (nur über die Konsole)
secrets/rooms/{id}/hostToken   Geheimnis im Moderations-Link
rooms/{id}/
  meta                     Name, lobbyOpen, view (lobby|hub|game), currentGame,
                           plan [{ id, rounds }] (Ablauf), revealed { spiel: true } (Kachel aufgedeckt)
  hosts/{uid}              Geräte mit Moderations-Link
  teams/{teamId}           Name, Farbe, Reihenfolge
  players/{uid}            Name, Emoji, Team, freigegeben
  photos/{uid}             Selfie als kleines JPEG (Data-URL, < 60 KB)
  presence/{uid}           online ja/nein (für die Moderation)
  matches/{key}            gewertete Spiele: Spielnummer, Sieger, Punkte
  bonus/{key}              manuelle Korrekturen
  game                     öffentlicher Zustand des laufenden Spiels
  gameMedia                aktuelles Bild bzw. aktueller Song-Ausschnitt für den TV
  private/{uid}            nur für diese Person
library/{spiel}            eigene Inhalte je Spiel (Fragen/Bilder/Song-Marken) – für jeden Abend
library/_nurFuer/{anlass}  Inhalte, die nur bei diesem Anlass drankommen
libraryMedia/{spiel}/{key} große Medien (Song-Ausschnitte), nur Moderation
clock/{uid}                Uhrabgleich (jedes Gerät nur sein eigener Eintrag)
hostOnly/{id}/
  game                     geheimer Spielzustand (z. B. alle Lösungen)
```

**Robustheit:**

- **Wiedererkennung:** Jedes Gerät meldet sich anonym bei Firebase an. Die Anmeldung liegt im `localStorage`, deshalb erkennt die App Spieler nach Neuladen, Standby oder Netzverlust automatisch wieder.
- **Kein Zustand im Browser:** Der gesamte Spielstand liegt in Firebase. TV und Moderation können jederzeit neu geladen werden, ohne dass etwas verloren geht.
- **Bildschirm wach:** Wo der Browser es kann, verhindert die Screen Wake Lock API, dass Handy und TV in den Standby gehen.
- **Online-Anzeige:** Wer online ist, zeigt die Moderation (grüner Punkt). Wer offline ist, erscheint am TV blasser.

---

## 14. Hilfe, es klappt nicht!

| Problem | Lösung |
|---|---|
| Goldene Leiste „DEMO-MODUS“ | `js/config.js` ist noch nicht ausgefüllt (Schritt 3). |
| „Falsches Master-Passwort“ | Steht der Wert in der Konsole wirklich unter `secrets` → `masterKey`? Sind die Rules veröffentlicht (Schritt 4)? |
| „Keine Berechtigung“ | Rules veröffentlicht? Anonyme Anmeldung aktiviert (Schritt 2.4)? |
| Seite bleibt bei „Verbinde …“ | `databaseURL` in `js/config.js` prüfen. In der Browser-Konsole (F12) stehen Details. |
| Startbild fehlt | Dateiname in `startImage` (`js/config.js`) exakt mit Groß-/Kleinschreibung prüfen. |
| Kein Ton am TV | Einmal auf **🔊 Ton an** klicken (Browser-Vorgabe). |
| Spieler landen im falschen Abend | Unter ⚙️ Raum „Als aktiven Raum festlegen“ wählen. |
| Lokale Dateien öffnen geht nicht | Über einen lokalen Webserver öffnen (siehe Abschnitt 1), nicht per Doppelklick. |

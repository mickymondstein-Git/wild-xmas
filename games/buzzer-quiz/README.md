# 🔔 Buzzer-Quiz

Die Moderation zeigt eine Frage. Alle Handys werden zum Buzzer, und wer zuerst drückt, darf für sein Team antworten.

## Regeln

| Situation | Was passiert |
|---|---|
| Frage erscheint | Alle Buzzer werden freigegeben. |
| Jemand buzzert | Alle Buzzer sind gesperrt. TV und Tablet zeigen Person und Team. |
| **Richtig** | Das Team bekommt **+1** im spielinternen Zähler. Die Lösung erscheint auf dem TV. |
| **Falsch** | **Nur diese Person** ist für die aktuelle Frage gesperrt. Alle anderen (auch das eigene Team) dürfen wieder buzzern. |
| Niemand weiß es | Die Moderation tippt auf „Lösung zeigen“. |
| Spielende | Die Moderation tippt auf „Spiel beenden & werten“. Das Team mit den meisten richtigen Antworten gewinnt das Spiel. Bei Gleichstand gibt es einen Tiebreak. |

Fair geht es so zu: Wer zuerst gebuzzert hat, entscheidet eine Firebase-Transaktion zusammen mit einer Security Rule („nur schreiben, wenn noch leer“). Die Uhr des Handys spielt dabei keine Rolle.

## Eigene Fragen (Upload-Format)

Datei z. B. `meine-fragen.json`. Lege sie **nicht** ins Repo, lade sie stattdessen in der Moderation unter ⚙️ Raum hoch:

```json
{
  "buzzer-quiz": [
    { "frage": "Wie heißt das Rentier mit der roten Nase?", "antwort": "Rudolph" },
    { "frage": "…", "antwort": "…" }
  ]
}
```

- Die Fragen kommen in der Reihenfolge der Datei dran.
- Weitere Spiele kommen später als zusätzliche Schlüssel in **dieselbe** Datei.

## Daten in Firebase

- `rooms/{raum}/game`: öffentlicher Zustand, **ohne Lösung**. Enthält Frage, Buzz, Sperren und Zähler. Die Lösung landet hier erst, wenn die Moderation sie freigibt.
- `hostOnly/{raum}/game/questions`: alle Fragen samt Lösungen. Nur die Moderation kann sie lesen.

## Dateien

| Datei | Inhalt |
|---|---|
| `index.js` | Metadaten, Prüfung der Inhalte, Anfangszustand |
| `tv.js` | Anzeige am Fernseher |
| `host.js` | Bedienung am Tablet |
| `player.js` | Buzzer am Handy |
| `style.css` | Gestaltung |
| `beispiel.json` | 10 harmlose Beispielfragen (zugleich Vorlage) |

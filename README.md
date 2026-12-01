# TeamSelector

Ein Browser-Tool für Pitch-Veranstaltungen: Es lost per Murmelrennen aus, welches Team wann präsentiert, zeigt einen Pitch-Timer und enthüllt am Ende das Jury-Ranking auf der Bühne.

Alles läuft lokal im Browser. Es gibt keinen Server und kein Konto; Einstellungen, Teams und Logos bleiben im Browser gespeichert.

## Was es kann

- **Auslosung:** Alle Teams starten als Murmeln in einer Murmelbahn. Wer zuerst im Ziel ist, ist als Nächstes dran.
- **Zwei Abläufe:** Entweder wird die ganze Reihenfolge am Anfang gezogen, oder nach jedem Pitch das nächste Team.
- **Pitch-Timer:** Mit Vorwarnung, Überziehungsanzeige und optionalem schwebendem Timer-Fenster.
- **Bühne und Steuerung getrennt:** Die Bühne läuft in einem eigenen Fenster für den Beamer, gesteuert wird vom Laptop.
- **Lobby:** Begrüßungsbild mit Titel, Logos und optionalem Countdown bis zum Start.
- **Video:** Ein Video (Datei oder YouTube-/Vimeo-Link) kann jederzeit auf der Bühne eingeblendet werden.
- **Jury-Auswertung:** Bewertungen kommen aus einer Excel-Datei; das Ranking wird Platz für Platz aufgedeckt, mit Podium für die ersten drei.

## Starten

Voraussetzung ist [Node.js](https://nodejs.org) (aktuelle LTS-Version oder neuer).

```bash
npm install
npm run dev
```

Danach die angezeigte Adresse öffnen (normalerweise http://localhost:5173).

Für eine fertige Version zum Hosten:

```bash
npm run build
```

Der Ordner `dist/` enthält dann eine statische Website, die auf jedem Webserver läuft.

## So läuft eine Veranstaltung ab

1. **Setup:** Teams eintragen (eine Liste mit einem Team pro Zeile lässt sich direkt einfügen), Ablauf und Timer wählen.
2. **Veranstaltung und Branding:** Name der Veranstaltung, Titel, Akzentfarbe und bis zu zwei Logos festlegen.
3. **Bühne öffnen:** Das Bühnenfenster auf den Beamer ziehen und mit `F` ins Vollbild schalten.
4. **Präsentation starten:** Die Bühne zeigt die Lobby. Von der Steuerung aus geht es weiter zur Auslosung und zu den Pitches.
5. **Auswertung:** Unter „Auswertung“ die Excel mit den Jury-Punkten hochladen und das Ranking auf der Bühne zeigen.

## Tasten

| Taste | Funktion |
| --- | --- |
| Leertaste, Enter, Pfeil rechts, Bild ab | Weiter (auch per Presenter-Klicker) |
| Pfeil links, Bild auf | Zurück |
| `T` | Timer starten oder anhalten |
| `F` | Vollbild |
| `M` | Ton an oder aus |
| `P` | Schwebendes Timer-Fenster |

## Jury-Auswertung mit Excel

Unter „Auswertung“ lässt sich eine Excel-Vorlage herunterladen. Sie enthält Beispielteams und Beispielpunkte, damit man das Ranking sofort ausprobieren kann. Für die echte Veranstaltung die Teamnamen und Punkte ersetzen und die Datei wieder hochladen.

Pro Team und Kriterium wird die Summe der Punkte aller Jury-Mitglieder eingetragen. Wie viele Jury-Mitglieder es gibt und wie viele Punkte jedes vergeben darf, stellt man in der Auswertung ein.

Die mitgelieferte Vorlage (`public/Bewertungsbogen.xlsx`) wird mit `npm run vorlage` neu erzeugt; Teams und Beispielwerte stehen in `scripts/vorlage.ts`. Eine zweite Beispieldatei liegt unter `testdaten/`.

## Technik

React, TypeScript, Vite und Tailwind CSS. Die Murmelbahn rechnet mit matter-js, die Excel-Dateien liest und schreibt exceljs.

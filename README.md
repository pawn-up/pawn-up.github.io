# Pawn Up

Kostenlose Schach-App auf Deutsch und Englisch: tägliches Rätsel, Taktikaufgaben, Lektionen, Bots und Damen-Rätsel.

- Website: https://pawn-up.github.io
- Android: dieselbe App, verpackt als APK (`android/`), zum Laden: https://pawn-up.github.io/pawn-up.apk

## Aufbau

| Ordner | Inhalt |
| --- | --- |
| `index.html`, `style.css`, `js/`, `data/` | die App, ohne Build-Schritt |
| `engine/` | Stockfish 19 Lite mit einem Thread |
| `android/` | Android-Hülle, `android/build.sh` baut die APK |
| `ios/` | iPhone-Hülle, `ios/build.sh` baut die IPA (auf einem Mac oder über GitHub Actions), `ios/check.sh` prüft sie im Simulator |
| `supabase/` | Datenbank für das freiwillige Konto (`setup.sql`) und 1v1 (`duel.sql`), geprüft mit `tools/setup_test.sql` und `tools/duel_test.sql`; Projekt-Adresse und öffentlicher Schlüssel stehen in `js/config.js` |
| `tools/` | Erzeugen und Prüfen der Aufgaben, Browsertest `tools/test.mjs` |

Neue Version: `VERSION` in `js/update.js`, `android/AndroidManifest.xml` und `ios/Info.plist` erhöhen, APK und IPA bauen, dann `node tools/release.mjs`. Quelle für Feather: https://pawn-up.github.io/feather.json

Lokal starten: `python3 -m http.server` und http://localhost:8000 öffnen.

## Herkunft und Lizenzen

- Pawn Up: GPL-3.0, siehe `LICENSE`
- [Stockfish.js](https://github.com/nmrugg/stockfish.js) 19 Lite (npm-Paket `stockfish`): GPL-3.0
- [chess.js](https://github.com/jhlywa/chess.js) 1.4.0: BSD-2-Clause, siehe `js/chess.LICENSE.txt`
- [three.js](https://threejs.org) 0.170: MIT, siehe `js/vendor/three.LICENSE.txt`
- Schrift Inter: SIL Open Font License 1.1, siehe `fonts/Inter-OFL.txt`
- Figuren auf dem Brett: „Cburnett“ von Colin M. L. Burnett, GPL
- Online-Aufgaben: [Lichess](https://database.lichess.org/), CC0
- 3D-Figuren, Holzbrett, Klänge, Lektionen, Mattaufgaben und Damen-Rätsel sind eigene Arbeit. Keine Verbindung zu chess.com oder Lichess.

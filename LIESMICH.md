# Beatbuster

Web-App ohne Installation und ohne Zusatzprogramme, für Android, iPhone und PC.

## Am PC testen
`Beatbuster starten.cmd` doppelklicken. Der Browser öffnet http://127.0.0.1:8765/

## Aufs Handy bringen
1. Den Ordner bei einem Anbieter mit https-Adresse hochladen.
2. Adresse am Handy öffnen: iPhone in Safari (Teilen > Zum Home-Bildschirm), Android in Chrome (Menü > App installieren).

## Eigene Musik
Dateien ohne Kopierschutz (MP3, M4A, FLAC, WAV) auswählen. Sie bleiben auf dem Gerät.
Rubriken entstehen aus Genre und Jahr in den Dateien, sonst gilt der Dateiname `Interpret - Titel.mp3`.

## Spotify
1. https://developer.spotify.com/dashboard : App anlegen, Web API und Web Playback SDK ankreuzen.
2. Redirect URI eintragen, genau wie im Spiel angezeigt (am PC `http://127.0.0.1:8765/`).
3. Client-ID im Spiel einfügen und verbinden. Das Client Secret wird nie gebraucht.

Nötig ist Spotify Premium (kein reines Handy-Abo), höchstens 5 freigeschaltete Nutzer.
Spotifys Regeln untersagen Quizspiele: nur privat ausprobieren, Spotify kann den Zugang sperren.
Für eine Top 40 die Lieder in eine eigene Spotify-Playlist legen, sie erscheint als Rubrik.

## Profimodus
Keine Vorschläge: Lösung ins Mikrofon sagen oder eintippen, zwei Versuche.
Titel = doppelte Punkte, mit Interpret 50 % Bonus, nur Interpret = halbe Punkte.
Die Stimme wird vom Dienst des Browsers erkannt (meist Google oder Apple) und braucht in der Regel Internet.

## Mehrspieler (2 bis 8 an einem Gerät)
- Reihum: Jeder bekommt gleich viele eigene Lieder, höchstens fünf.
- Buzzer: Alle hören dasselbe Lied, wer zuerst drückt, antwortet. Bei falscher Antwort raten die anderen weiter.

## Veröffentlichen mit GitHub Pages
1. Auf https://github.com/new ein leeres, öffentliches Repository `beatbuster` anlegen (ohne README).
2. In diesem Ordner, mit dem eigenen GitHub-Namen statt `NAME`:
   `git remote add origin https://github.com/NAME/beatbuster.git`
   `git push -u origin main`
3. Im Repository: Settings > Pages > Deploy from a branch > `main` und `/ (root)` > Save.
4. Nach kurzer Zeit läuft das Spiel unter `https://NAME.github.io/beatbuster/`.
5. Für Spotify genau diese Adresse (mit `/` am Ende) zusätzlich als Redirect URI eintragen.

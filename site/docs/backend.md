# Backend: Wochenangebote und Google-Bewertungen

Stand: 2026-12-27 (Bewertungen gehen täglich automatisch auf die Website, die erste Antwort ist über die API veröffentlicht).
Entscheidungen und Begründungen. Verfahrensdetails stehen als Kommentar am Code in `backend/` (Kopf jeder Datei).

## Was es tut

Die wöchentlichen Angebotsblätter (zwei Docx: Laden, Wochenmarkt) gehen als
Entwurf ins Backend, Claude liest sie aus, eine feste Prüfung kontrolliert das
Ergebnis, Manuel gibt auf backend.albert-wilts.de frei. Die Freigabe schreibt
`site/src/data/angebote-wochen.js` per GitHub-API, der vorhandene Webhook baut
und veröffentlicht die Website (siehe `deploy.md`). Danach prüft das Backend bis
zu zwölf Minuten, ob die Woche auf `/aktuelle-angebote/` steht.

## Entscheidungen

- **Freigabe von Hand, nicht vollautomatisch.** Preise und Zeiträume sind durch
  die Prüfung abgesichert: jeder Preis muss wörtlich auf dem Blatt des
  jeweiligen Orts stehen. Die Texte formuliert das Modell aber teils frei. Nach
  einigen Wochen ohne Korrektur kann die Freigabe automatisch werden.
- **Quelle ist Fruity Notes, Fruity schiebt.** Die Blätter kommen per Mail und
  landen in Fruity. Fruity hat keinen öffentlichen Endpunkt, also holt das
  Backend nicht ab, sondern Fruity schickt an `POST /eingang` (Vertrag am Code,
  Funktion `eingang` in `backend/server.mjs`, und in der Systemkarte). Der
  IMAP-Abruf im Backend bleibt als ungenutzter Ausweichweg.
- **Eigene Datendatei `angebote-wochen.js`.** Das Backend schreibt nur sie,
  Kommentare und feste Teile bleiben in `angebote.js`. Schlüssel ohne
  Anführungszeichen, weil der Preflight Textfelder nur als `titel: "..."` erkennt.
- **Zuordnung ohne Modell.** Laden oder Markt und die Woche (über den Freitag)
  werden am Text erkannt. Blätter, die nicht passen (Weihnachtsverkauf als PDF),
  werden gemeldet und von Hand eingetragen.
- **Wächter auf die Angebotsseite, weil Stillstand sich sonst nicht meldet.**
  Die Kette meldet sich nur, wenn ein Blatt eingeht oder eine Freigabe läuft.
  Bleibt die Freigabe liegen, passiert gar nichts, und das fällt erst auf, wenn
  die Seite leer ist. Genau so geschehen am 13.12.2026: Das Blatt lag seit dem
  07.12. als Entwurf, die Woche davor lief Samstag ab, und die Angebotsseite
  stand den Sonntagvormittag über leer. `backend/lib/waechter.mjs` sieht deshalb
  täglich um 17 Uhr nach und meldet drei Lagen per Mail: keine gültige Woche
  mehr, letzte Woche endet heute oder morgen ohne Nachfolger, oder die Datei hat
  Angebote und die Website zeigt sie trotzdem nicht. Die letzte Lage deckt die
  Lücke nach der Freigabe ab: `pruefeLive` schaut nur zwölf Minuten lang hin.
  Gemeldet wird nur bei Befund, höchstens einmal am Tag, aber täglich erneut,
  solange die Lage besteht.
- **Eigene Coolify-App, Deploy nur manuell.** `albert-wilts-backend`, Base
  Directory `/backend`, Volume `/data`. Kein Webhook-Secret, damit nicht jede
  Freigabe auch das Backend neu startet. Nach Änderungen am Backend-Code per
  API deployen (wie in `deploy.md`, mit der UUID der Backend-App).

## Social-Media-Grafiken

Zu jedem Entwurf erzeugt das Backend ein Karussell (1080 × 1350) und eine Story
(1080 × 1920) aus denselben geprüften Daten wie die Website. Vorschau und ZIP stehen
auf der Entwurfsseite, ohne Mail und ohne eigene Freigabe (Manuel, 29.11.2026).

- **Vorlage sind die Claude-Design-Grafiken zum Weihnachtsverkauf.** Aufbau, Farben,
  Foto und Wortmarke wie dort. Abweichungen mit Absicht: Öffnungszeit nach Projektregel
  „8 bis 18 Uhr“, Produktnamen so wie in den Daten, Überschrift jede Woche gleich.
- **Nur Ladenverkauf.** Die Grafik wirbt für den Freitag, Angebote nur für den
  Wochenmarkt fehlen darauf.
- **Ohne Browser gerendert** (satori und resvg), damit der Container schlank bleibt.
- **Fußzone fest bei y = 1090 auf allen Karussellseiten.** Nebeneinander im Karussell
  müssen Linie und Fläche durchlaufen; die Vorschau zeigt die Seiten deshalb als Streifen.
- **Story: Text endet immer bei y = 1690.** Facebook zeigt die Story im Feed mittig
  beschnitten, gemessen an einer Vorschau vom 06.12.2026 sichtbar y = 206 bis 1714. Unten
  bleibt deshalb ein fester weißer Rand, das Foto oben gibt je nach Angebotszahl nach.
  Vorher lief der Text bis etwa 1735 und albert-wilts.de fiel aus der Vorschau. Eine grüne
  Fußzone bis zum Rand war am selben Tag ein Fehlversuch (Manuel, 06.12.2026).
  Die Öffnungszeit steht in der Story im Datumsband („Freitag, 11. Dezember, 8 bis
  18 Uhr“), unten nur noch Adresse und albert-wilts.de.

## Google-Bewertungen

Zweiter Bereich im Portal (`/bewertungen`) für die beiden Unternehmensprofile
Albert Wilts e.K. und Wilts Box 24/7: Abruf zweimal täglich, Mail bei neuer oder
geänderter Bewertung, dazu ein Antwortvorschlag von Claude. Einrichtung und
Umgebungsvariablen stehen im Kopf von `backend/lib/google.mjs`, Ablauf und
Statusfolge in `backend/lib/bewertungen.mjs`, der Ton der Antworten im Prompt in
`backend/lib/antwort.mjs`.

- **Business Profile API, nicht Places.** Places liefert höchstens fünf
  Bewertungen, nach Relevanz sortiert und ohne Antwort des Inhabers. Eine neue
  Bewertung findet man damit nicht verlässlich (gegen die Google-Doku geprüft am
  07.12.2026). Preis dafür: Google muss den Zugang erst freigeben.
- **Abruf nach Zeitplan, kein Pub/Sub.** Zweimal täglich war die Vorgabe
  (Manuel, 07.12.2026), Default 8 und 18 Uhr. Die Benachrichtigung von Google
  per Pub/Sub wäre schneller, braucht aber ein weiteres Cloud-Stück ohne Nutzen
  für diesen Takt. Verpasste Termine (Neustart) werden nachgeholt.
- **Veröffentlicht wird nur auf Knopfdruck.** Der Vorschlag ist ein Entwurf. Eine
  Antwort steht öffentlich unter dem Namen des Kunden, und der Text der Bewertung
  ist fremde Eingabe: eine Bewertung mit eingebauter Anweisung an das Modell wurde
  im Test ignoriert, die Freigabe von Hand bleibt trotzdem die Sicherung.
- **Bewertungen kommen einmal täglich automatisch auf die Website** (Manuel,
  27.12.2026), ohne Freigabe von Hand: Schnitt, Anzahl und neue Bewertungen mit
  fünf Sternen und Text. Der Weg ist derselbe wie bei den Wochenangeboten, ein
  Commit nur bei Änderung. Aussagen zu Herkunft und Herstellung stellt die Regel
  zurück, weil sie auf der eigenen Seite wie eine Aussage des Betriebs wirken.
  Zeigen und Ausblenden geht im Portal. Regel und Schutz gegen unvollständige
  Abrufe: `backend/lib/website-bewertungen.mjs`. Vorher lief das von Hand über
  den Rezension-Downloader (Outscraper), zuletzt am 15.09.2026.
- **Der Erstabgleich meldet nichts.** Was beim ersten Abruf schon da ist, löst
  weder Mail noch Vorschlag aus. Unbeantwortetes der letzten 60 Tage bleibt
  offen, Älteres wandert abgehakt ins Archiv und lässt sich dort wieder öffnen
  (`ALTBESTAND_TAGE`). Sonst stünde am ersten Tag der Rückstand mehrerer Jahre
  als offene Liste da.
- **Eine Mail je Lauf, höchstens zehn Vorschläge je Lauf.** Der Deckel schützt
  vor Kosten, falls ein Lauf unerwartet viele Bewertungen als neu sieht.
- **Die Antwort verspricht nichts und gibt nichts zu.** Keine Gutscheine,
  Erstattungen oder Zusagen, bei Kritik die Einladung zum direkten Gespräch.
  Schwere Vorwürfe (Gesundheit, Hygiene) bekommen einen internen Hinweis, was
  vor dem Veröffentlichen zu klären ist. Die Schreibregeln aus `CLAUDE.md`
  prüft `pruefeAntwort` zusätzlich ohne Modell.
- **Getestet gegen ein nachgebautes Google** (`backend/test/google-attrappe.mjs`),
  nicht gegen das echte: Anmeldung, Blättern über mehrere Seiten, Antworten.
  Die Weiterleitungs-URI der sslip.io-Adresse hat Google angenommen (08.12.2026).
  Gegen das echte Google geprüft am 09.12.2026: Standortliste und Abruf der
  Bewertungen. Das Veröffentlichen einer Antwort über die API ist noch
  ungeprüft, es war keine Bewertung offen.
- **Einmal-Import aus dem Dashboard als Überbrückung** (Manuel, 08.12.2026).
  Solange das Kontingent auf 0 steht, kommen die Bewertungen einmalig als Datei
  ins Portal, ausgelesen im Unternehmensprofil-Dashboard. Lesen, Vorschlag und
  Entwurf gehen damit sofort, veröffentlichen nicht: Die Antwort wird bis zur
  Freigabe bei Google eingefügt. Kein regelmäßiges Auslesen des Dashboards, das
  hinge an einer Browser-Sitzung und ist der Zweck der API. Der erste Abruf
  über die API ersetzt den Import und behält Entwurf, Status und Verlauf. Ob
  die Kennungen aus dem Dashboard denen der API entsprechen, ist ungeprüft,
  deshalb greift ersatzweise der Abgleich über Autor, Sterne und Text
  (`importiereDashboard` und `fuehreZusammen` in `backend/lib/bewertungen.mjs`).
  Der erste Abruf am 09.12.2026 ergab dieselben Zahlen wie der Import (155 und
  18 Bewertungen, keine neu, keine doppelt), die ungefähren Datumsangaben sind
  durch die von Google ersetzt.
- **Ein Cloud-Projekt der Agentur für alle Profile.** Projekt `Kundenrezensionen`
  (`kundenrezensionen-491419`, Projektnummer 30692348778) in der Organisation
  vonheugel.de, Antragsteller bei Google ist das Profil „von Heugel Marketing“
  (Manuel, 08.12.2026). Grund: Googles Freigabe gilt je Projekt, und die
  Mail-Domain des Kontos passt zur Website der Agentur, nicht zu der des Kunden.
  Das Konto verwaltet alle Profile, ein weiterer Kunde braucht also keinen
  neuen Antrag. Antrag gestellt am 08.12.2026, Anfrage-ID 9-1083000042132,
  freigegeben am 09.12.2026 mit 300 Anfragen pro Minute. Die „Google My
  Business API“ ist seitdem im Projekt aktiviert.

## Übergang bis zum DNS-Eintrag (seit 29.11.2026)

`backend.albert-wilts.de` zeigt noch per Wildcard auf den alten Webspace. Bis JCC
den A-Eintrag auf 178.104.134.190 setzt, läuft alles über die sslip.io-Adresse
der Coolify-App (`https://f3qca8tmwb1bbs6eirrsy307.178.104.134.190.sslip.io`):
sie hängt als zweite Domain an der App, `PUBLIC_URL` zeigt darauf (Links in den
Mails, Herkunftsprüfung), und in Fruity steht sie in `data/angebotsblaetter.aktiv`.

Nach der DNS-Umstellung, wenn `https://backend.albert-wilts.de/gesund` mit
gültigem Zertifikat antwortet: Markerdatei in Fruity leeren (nicht löschen, sonst
ist die Übergabe aus), `PUBLIC_URL` zurück auf `https://backend.albert-wilts.de`,
Backend neu deployen, sslip-Domain aus der App nehmen.

## Zugänge

Passwort der Anmeldung und Eingang-Token stehen in `env.local`
(`AW_BACKEND_PASSWORT`, `AW_BACKEND_EINGANG_TOKEN`) und als Variablen an der
Coolify-App. Der Benutzername ist beliebig.

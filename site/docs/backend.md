# Backend: Wochenangebote aus den Angebotsblättern

Stand: 2026-12-06 (Story an die Facebook-Vorschau angepasst). Entscheidungen und Begründungen. Verfahrensdetails stehen
als Kommentar am Code in `backend/` (Kopf jeder Datei).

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

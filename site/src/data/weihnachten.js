/*
  Ein Stichtag fuer alles, was zur Weihnachtsvorbestellung 2026 gehoert.

  Bestellschluss ist Freitag, der 18.12.2026. Um 18 Uhr schliesst der Ladenverkauf,
  danach nuetzt der Hinweis niemandem mehr, deshalb 18 Uhr und nicht Mitternacht.

  Wer diesen Wert liest:
  - components/WeihnachtsPopup.astro   Popup auf /aktuelle-angebote
  - components/WeihnachtsTeaser.astro  Teaser auf Start, Wochenmarkt, Ladenverkauf
  - data/angebote.js                   Saisonhinweis unter dem Angebotsraster
  - server.mjs                         Weiterleitung von /weihnachtsverkauf und der QR-Domain

  Die ersten drei schalten beim Build um, die Weiterleitung im Server zur Laufzeit.
  Ohne Deploy nach dem Stichtag stehen die gebauten Teile also noch, die Weiterleitung
  greift sofort. Vorher lagen vier Kopien des Datums im Code, das war die Fehlerquelle.

  Fuer das naechste Jahr: hier das Datum setzen, die vier Stellen folgen von selbst.
  Texte und Termine stehen weiterhin an ihrer jeweiligen Komponente.
*/
export const bestellschluss = new Date('2026-12-18T18:00:00+01:00');

export const vorbestellungLaeuft = (jetzt = new Date()) => jetzt < bestellschluss;

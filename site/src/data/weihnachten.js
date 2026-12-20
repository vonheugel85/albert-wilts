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

/*
  Zweiter Stichtag: die Feiertagspause. Nach dem Abholtag bleibt der Ladenverkauf bis zum
  08.01.2027 zu, am 25. und 26.12. entfallen die Marktstaende. Ohne Hinweis behaupten
  Angebotsseite, Ladenverkauf, Wochenmarkt, Startseite und Footer weiter "Freitag 8 bis
  18 Uhr" und fuenf Markttage (Manuel, 20.12.2026).

  Die Texte werden gerendert und clientseitig entfernt, sobald ihr Stichtag vorbei ist,
  nicht beim Build weggeschaltet wie die Vorbestellung: zwischen den Jahren laeuft kein
  Deploy. Der naechste faellt auf die Freigabe der Woche 5. bis 9. Januar und damit vor
  den 8.1., ein reiner Build-Schalter liesse die Hinweise danach stehen.

  Quellen, woertlich: weihnachtswoche und "Zwischen den Jahren" in
  pages/weihnachtsverkauf.astro (deren Seite seit dem Bestellschluss auf /ladenverkauf
  weiterleitet) und das Angebotsblatt 24.12.2026.docx ("Nach Weihnachten sind wir am
  Dienstag, 29.12.2026 wie gewohnt in Emden auf dem Wochenmarkt").

  Offen und deshalb nirgends behauptet: ob zwischen dem 30.12. und dem 02.01. Maerkte
  stattfinden. Belegt ist nur der 29.12. Steht das fest, gehoert es hierher.
*/
export const abholtagEnde    = new Date('2026-12-23T13:00:00+01:00');
export const marktPauseEnde  = new Date('2026-12-29T08:00:00+01:00');
export const ladenOeffnetWieder = new Date('2027-01-08T08:00:00+01:00');

const imFenster = (jetzt) => jetzt >= bestellschluss && jetzt < ladenOeffnetWieder;

// Abholtag: eigener Satz, weil er am 23.12. um 13 Uhr vorbei ist, der Rest aber bleibt.
export const abholtagHinweis = (jetzt = new Date()) =>
  imFenster(jetzt) && jetzt < abholtagEnde
    ? {
        text: 'Am Mittwoch, 23. Dezember, geben wir von 8 bis 13 Uhr vorbestellte Weihnachtsware aus, einen regulären Ladenverkauf gibt es an diesem Tag nicht.',
        bis: abholtagEnde.toISOString(),
      }
    : null;

export const ladenHinweis = (jetzt = new Date()) =>
  imFenster(jetzt)
    ? {
        text: 'Nach dem Abholtag bleibt der Ladenverkauf geschlossen, ab Freitag, 8. Januar 2027, sind wir wieder wie gewohnt für Sie da.',
        kurz: 'Vom 24. Dezember bis 7. Januar geschlossen',
        bis: ladenOeffnetWieder.toISOString(),
      }
    : null;

export const marktHinweis = (jetzt = new Date()) =>
  imFenster(jetzt) && jetzt < marktPauseEnde
    ? {
        text: 'Am Freitag, 25. Dezember, und Samstag, 26. Dezember, entfallen unsere Marktstände. Am Dienstag, 29. Dezember, sind wir wieder in Emden.',
        bis: marktPauseEnde.toISOString(),
      }
    : null;

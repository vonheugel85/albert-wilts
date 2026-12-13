// Stichtag der Weihnachtsvorbestellung, fuer die Social-Media-Grafiken.
//
// Zweitschrift von site/src/data/weihnachten.js. Das Backend ist ein eigenes Projekt mit
// eigenem Deploy und kann die Datei der Website nicht importieren, deshalb steht der Wert
// hier noch einmal. Wer das Datum fuer das naechste Jahr setzt, setzt es an beiden Stellen;
// der Test in test/weihnachten.mjs liest die Datei der Website und schlaegt an, wenn die
// beiden Werte auseinanderlaufen.
//
// Solange die Vorbestellung laeuft, haengt das Karussell eine letzte Seite an, die fuer die
// Vorbestellung wirbt (Manuel, 13.12.2026). Danach faellt sie von selbst weg: Es gibt keinen
// Schalter, den jemand zuruecksetzen muesste, und keine Grafik, die im Januar noch fuer
// Weihnachten wirbt.
export const bestellschluss = new Date('2026-12-18T18:00:00+01:00');

export const vorbestellungLaeuft = (jetzt = new Date()) => jetzt < bestellschluss;

// Texte der Seite. Belegt auf site/src/pages/weihnachtsverkauf.astro: Bestellschluss und
// die Liste aus `vorbestellbar`, der Abholtag aus `weihnachtswoche`. Nichts davon ist hier
// frei formuliert, damit Grafik und Website nicht auseinanderlaufen.
export const VORBESTELLUNG = {
  ueberschrift: 'Weihnachtsvorbestellung',
  waren: 'Ganze Puten, Flugenten, Gänse, Kaninchen und Wildfleisch',
  schluss: { was: 'Bestellschluss', wann: 'Freitag, 18. Dezember', zusatz: '18 Uhr' },
  abholung: { was: 'Abholtag', wann: 'Mittwoch, 23. Dezember', zusatz: '8 bis 13 Uhr' },
  telefon: '04934 91060',
  wege: 'Telefonisch, im Ladenverkauf und am Marktstand',
};

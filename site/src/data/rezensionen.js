// Google-Bewertungen für Startseite, /box und /bewertungen.
// Schnitt, Anzahl und Texte stehen in rezensionen-google.json. Diese Datei schreibt das Backend
// einmal täglich (backend/lib/website-bewertungen.mjs, dort auch die Auswahlregel). Nicht von Hand ändern,
// der nächste Abgleich überschreibt es. Ausblenden geht im Portal unter Bewertungen.
// Kein Live-Abruf im Browser, kein Google-Script auf der Seite (DSGVO).
// Texte wörtlich, nur Zeilenumbrüche entfernt, Namen auf Vorname plus Initiale gekürzt.
import google from './rezensionen-google.json' with { type: 'json' };

const zahlen = ({ rating, count, stand }) => ({ rating, count, stand });

export const profile = {
  wilts: {
    name: 'Albert Wilts e.K.',
    ...zahlen(google.wilts),
    profilUrl: 'https://www.google.com/maps/place/Albert+Wilts+e.K./@53.513262999999995,7.284403999999999,14z/data=!4m8!1m2!2m1!1sAlbert+Wilts+e.K.!3m4!1s0x47b63fd5d7faa73b:0x9b3bb6953ae7a23a!8m2!3d53.513262999999995!4d7.284403999999999',
    // » eintragen: Direktlink "Bewertung schreiben" aus dem Unternehmensprofil (g.page/r/.../review)
    bewertenUrl: null,
  },
  box: {
    name: 'Wilts Box 24/7',
    ...zahlen(google.box),
    profilUrl: 'https://www.google.com/maps/place/Wilts+Box+24%2F7/@53.5138253,7.2852216,14z/data=!4m8!1m2!2m1!1sWilts+Box+24%2F7!3m4!1s0x47b63fc38b4ca677:0x1dfed9496d5958f3!8m2!3d53.5138253!4d7.2852216',
    bewertenUrl: null,
  },
};

export const rezensionen = {
  wilts: google.wilts.bewertungen,
  box: google.box.bewertungen,
};

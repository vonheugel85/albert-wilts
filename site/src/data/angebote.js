// Zentrale Wochenangebote. Die Seite /aktuelle-angebote speist sich ausschliesslich hieraus.
// Pflege der Wochen: seit 29.11.2026 ueber das Backend (backend/), das die Angebotsblaetter
// aus dem Postfach liest und nach Freigabe angebote-wochen.js schreibt. Hier stehen die festen Teile.
//
// wochen ist eine Liste aus hoechstens zwei Eintraegen:
//   [0] = laufende Woche, [1] = naechste Woche (optional, sobald die neuen Blaetter da sind).
// Die Seite zeigt beide als Reiter/Swipe (orange = aktuelle, gruen = naechste Woche) und
// startet nach Datum automatisch auf der gueltigen Woche. Beim naechsten Update faellt die
// alte Woche raus: Eintrag [1] rueckt auf [0], die neue Woche kommt als [1] dazu.
// Sind alle Wochen abgelaufen, raeumt die Seite sich clientseitig leer.
//
// orte:      'laden' | 'markt' (ein Angebot kann an beiden Orten gelten)
// dauerhaft: true fuer Standardartikel, die jede Woche gelten. Sie stehen im Raster immer am Ende.
// preis:     normalerweise ein Betrag; 'Vorrätig' fuer Besonderheiten ohne Preisangabe.
// Das Mittagsgericht steht zuerst (eigener Block ueber dem Raster). Es ist optional: eine Woche
// ohne Freitag hat keinen Ladenverkauf und damit kein Mittagsgericht, dann faellt der Block weg.
// orteDetail: optional pro Woche, ueberschreibt einzelne Zeilen aus ortDetail unten. Noetig in
// Sonderwochen, in denen die Standardzeile nicht stimmt (Weihnachten: keine Maerkte am 25./26.12.).

export const ortLabel = {
  laden: 'Laden',
  markt: 'Markt',
};

// Verfuegbarkeits-Zeilen fuer die Detailansicht
export const ortDetail = {
  laden: 'Ladenverkauf Upgant-Schott, Freitag 8 bis 18 Uhr',
  markt: 'Wochenmärkte: Dienstag, Donnerstag, Freitag und Samstag in Emden, Mittwoch auf Norderney',
};

// Die Wochen selbst stehen in angebote-wochen.js, die das Backend bei jeder Freigabe schreibt.
export { wochen } from './angebote-wochen.js';

// Saisonaler Hinweis unter dem Angebotsraster. Auf null setzen, wenn keiner ansteht.
// Der Weihnachtshinweis endet mit dem Bestellschluss aus data/weihnachten.js, sonst stuende
// hier im Januar noch "ab sofort moeglich". Umschaltung beim Build.
import { vorbestellungLaeuft } from './weihnachten.js';

export const saisonHinweis = vorbestellungLaeuft()
  ? {
      titel: 'Weihnachtsvorbestellung ab sofort möglich',
      text: 'Ganze Puten, Flugenten, Gänse, Kaninchen, Wildfleisch und mehr: Sprechen Sie unser Team am Marktstand oder im Ladenverkauf an.',
      linkHref: '/weihnachtsverkauf/#vorbestellen',
      linkLabel: 'Jetzt vorbestellen',
    }
  : null;

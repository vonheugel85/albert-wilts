// Datenform einer Angebotswoche, wie sie site/src/data/angebote.js in `wochen` erwartet.
//
// Das Modell fuellt nur die Felder, die Urteil brauchen (Titel, Texte, Kategorie, Zuordnung).
// Feste Felder setzt der Code: Label des Zeitraums, Badge und Hinweis des Mittagsgerichts,
// Reihenfolge (dauerhafte Angebote ans Ende). So kann das Modell sie nicht falsch schreiben.
import { z } from 'zod';

const Ort = z.enum(['laden', 'markt']);

export const AngebotModell = z.object({
  id: z.string().describe('URL-tauglicher Schluessel aus dem Titel: Kleinbuchstaben, Umlaute als ae/oe/ue/ss, Bindestriche. Gleiches Produkt wie in der Vorwoche: gleiche id.'),
  kategorie: z.string().describe('Eine der bekannten Kategorien, nur wenn keine passt eine neue. Dauerhafte Angebote: "Jede Woche für Sie".'),
  titel: z.string().describe('Produktname wie auf dem Blatt, ohne Menge und Preis.'),
  beschreibung: z.string().describe('Ein kurzer Satz fuer die Kachel.'),
  preis: z.string().describe('Betrag wie auf dem Blatt im Format "10,90 €", oder "Vorrätig" fuer Besonderheiten ohne Preis.'),
  einheit: z.string().describe('Bezugsgroesse, z. B. "pro kg", "pro Stück", "pro 100 g", "pro Portion", "je 5 Stück", "je 4 kg".'),
  orte: z.array(Ort).describe('Auf welchem Blatt das Angebot steht: laden (Ladenangebote), markt (Wochenmarkt). Beide, wenn es auf beiden Blaettern steht.'),
  dauerhaft: z.boolean().describe('true nur fuer Standardartikel, die jede Woche gelten (bisher: Frische Hähnchenkeulen).'),
  detail: z.string().describe('Zwei kurze Saetze fuer den Detaildialog.'),
  quelle: z.string().describe('Die Zeile vom Blatt, aus der das Angebot stammt, woertlich.'),
});

export const MittagsgerichtModell = z.object({
  titel: z.string(),
  beschreibung: z.string().describe('Ein kurzer Satz fuer die Kachel.'),
  preis: z.string(),
  einheit: z.string(),
  detail: z.string(),
  quelle: z.string(),
});

export const WocheModell = z.object({
  von: z.string().describe('Erster Gueltigkeitstag, ISO-Datum JJJJ-MM-TT.'),
  bis: z.string().describe('Letzter Gueltigkeitstag, ISO-Datum JJJJ-MM-TT.'),
  mittagsgericht: MittagsgerichtModell.nullable().describe('null, wenn das Ladenblatt kein Mittagsgericht nennt.'),
  angebote: z.array(AngebotModell),
  nicht_uebernommen: z.array(z.string()).describe('Zeilen der Blaetter, die bewusst kein Angebot wurden (Saisonhinweise, Marktzeiten, Weihnachtsverkauf), jeweils mit kurzem Grund.'),
  unsicher: z.array(z.string()).describe('Alles, was beim Lesen unklar war und ein Mensch ansehen sollte. Leer, wenn nichts unklar war.'),
});

const MONATE = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];

/** "Gültig vom 10. bis 14. November 2026", ueber Monats- und Jahresgrenzen ausgeschrieben. */
export function zeitraumLabel(von, bis) {
  const [vj, vm, vt] = von.split('-').map(Number);
  const [bj, bm, bt] = bis.split('-').map(Number);
  if (vj === bj && vm === bm) return `Gültig vom ${vt}. bis ${bt}. ${MONATE[bm - 1]} ${bj}`;
  if (vj === bj) return `Gültig vom ${vt}. ${MONATE[vm - 1]} bis ${bt}. ${MONATE[bm - 1]} ${bj}`;
  return `Gültig vom ${vt}. ${MONATE[vm - 1]} ${vj} bis ${bt}. ${MONATE[bm - 1]} ${bj}`;
}

/** Modellausgabe in die Form von angebote.js bringen. `quelle` bleibt nur im Pruefbericht. */
export function alsWoche(m) {
  const ohneQuelle = ({ quelle, ...rest }) => rest;
  const angebote = m.angebote
    .map((a) => {
      const { dauerhaft, ...rest } = ohneQuelle(a);
      return dauerhaft ? { ...rest, dauerhaft: true } : rest;
    })
    // dauerhafte Angebote stehen im Raster immer am Ende (Regel aus angebote.js)
    .sort((a, b) => Number(Boolean(a.dauerhaft)) - Number(Boolean(b.dauerhaft)));
  const woche = { zeitraum: { von: m.von, bis: m.bis, label: zeitraumLabel(m.von, m.bis) } };
  if (m.mittagsgericht) {
    const g = ohneQuelle(m.mittagsgericht);
    woche.mittagsgericht = {
      id: 'mittagsgericht',
      badge: 'Mittagsgericht am Freitag',
      titel: g.titel,
      beschreibung: g.beschreibung,
      preis: g.preis,
      einheit: g.einheit,
      orte: ['laden'],
      detail: g.detail,
      hinweis: 'Tipp für die Mittagspause: am besten vorbestellen unter 04934 91060.',
    };
  }
  woche.angebote = angebote;
  return woche;
}

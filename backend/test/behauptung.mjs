// Prueft BEHAUPTUNG in pruefen.mjs: Aussagen ueber Herkunft, Haltung und Qualitaet, die
// nicht auf dem Blatt stehen.
//
// Anlass ist der Fall vom 13.12.2026: "Hiesige Klei-Kartoffeln, festkochend" stand auf der
// Seite und in der geposteten Social-Media-Grafik, das Blatt sagte "Herkunft: Deutschland".
// Der Text stammte aus einer Vorwoche und wurde Woche fuer Woche mitgeschleppt.
//
// Lauf: node test/behauptung.mjs
import { pruefeWoche } from '../lib/pruefen.mjs';

let fehler = 0;
const pruefe = (name, ok, zusatz = '') => {
  if (!ok) { fehler++; console.log(`FEHL: ${name}${zusatz ? '\n      ' + zusatz : ''}`); }
};

/** Baut eine Minimalwoche mit einem Angebot und dessen Quellzeile, liefert die Hinweise dazu. */
function hinweiseZu({ titel = 'Testware', beschreibung = '', detail = '', quelle }) {
  const woche = {
    zeitraum: { von: '2026-12-15', bis: '2026-12-19', label: 'Gültig vom 15. bis 19. Dezember 2026' },
    angebote: [{
      id: 'testware', kategorie: 'Feinkost', titel,
      beschreibung, detail, preis: '8,95 €', einheit: 'pro kg', orte: ['laden'],
    }],
  };
  const blatt = { laden: `Freitag, den 18. Dezember 2026\n${quelle}`, markt: '' };
  const quellenzeilen = new Map([['testware', quelle]]);
  return pruefeWoche(woche, blatt, { quellenzeilen }).hinweise
    .filter((h) => /steht nicht auf dem Blatt/.test(h.text));
}

const meldet = (fall) => hinweiseZu(fall).length > 0;

// ── Der Fall, der den Anlass gab ──
const kartoffeln = {
  titel: 'Klei-Kartoffeln Glorietta',
  beschreibung: 'Hiesige Klei-Kartoffeln, festkochend.',
  quelle: 'Klei-Kartoffeln Glorietta 5 kg 7,95 € / Herkunft: Deutschland. Festkochen',
};
pruefe('Klei-Kartoffeln 13.12.2026: "Hiesige" ohne Deckung', meldet(kartoffeln));
pruefe('Die Meldung nennt das Wort und die Quellzeile',
  /"Hiesige"/.test(hinweiseZu(kartoffeln)[0]?.text ?? '')
  && /Herkunft: Deutschland/.test(hinweiseZu(kartoffeln)[0]?.text ?? ''),
  hinweiseZu(kartoffeln)[0]?.text);

// Der korrigierte Text meldet nicht mehr.
pruefe('Korrigierter Kartoffeltext meldet nicht',
  !meldet({ ...kartoffeln, beschreibung: 'Festkochend.' }));

// Auch im detail, nicht nur in der beschreibung.
pruefe('Behauptung im detail wird gefunden',
  meldet({ ...kartoffeln, beschreibung: 'Festkochend.', detail: 'Hiesige Kartoffeln im Gebinde.' }));

// ── Gedeckt, also erlaubt ──
pruefe('Das Blatt nennt die Herkunft selbst',
  !meldet({ titel: 'Kartoffeln', beschreibung: 'Regionale Ware vom Hof.', quelle: 'Kartoffeln 5 kg 7,95 € / Regional vom Hof Janssen' }));
// Der Titel kommt selbst vom Blatt und traegt deshalb.
pruefe('Wort im Titel trägt, auch wenn die Quellzeile es nicht wiederholt',
  !meldet({ titel: 'Regionale Kartoffeln', beschreibung: 'Regionale Kartoffeln, festkochend.', quelle: 'Regionale Kartoffeln 5 kg 7,95 €' }));
pruefe('Bio auf dem Blatt ist erlaubt',
  !meldet({ titel: 'Eier', beschreibung: 'Bio-Eier aus Freilandhaltung.', quelle: 'Bio-Eier Freiland 10 Stück 4,50 €' }));

// Gerichtsnamen qualifizieren das Gericht, nicht die Ware. Deshalb bewusst nicht in der
// Liste, nach dem Fehlalarm an der Woche 15. bis 19.12.2026 (Manuel, 13.12.2026).
pruefe('"ostfriesisch" ist bewusst draußen, es meint das Gericht',
  !meldet({ titel: 'Frischer Schweine-Snirtjebraten', detail: 'Schweinefleisch für den ostfriesischen Snirtjebraten, bratfertig gewürzt.', quelle: 'Frischer Schweine-Snirtjebraten 1 kg 8,95 € / Bratfertig gewürzt' }));
pruefe('"norddeutsch" ebenso',
  !meldet({ titel: 'Grünkohl', beschreibung: 'Für den norddeutschen Grünkohl mit Pinkel.', quelle: 'Grünkohl 1 kg 3,50 €' }));

// ── Nicht gedeckt, also gemeldet ──
pruefe('"regional" ohne Blattdeckung',
  meldet({ titel: 'Kartoffeln', beschreibung: 'Regionale Kartoffeln aus der Nachbarschaft.', quelle: 'Kartoffeln 5 kg 7,95 €' }));
pruefe('"artgerecht" ohne Blattdeckung',
  meldet({ titel: 'Hähnchen', beschreibung: 'Aus artgerechter Haltung.', quelle: 'Hähnchen 1 kg 9,90 €' }));
pruefe('"deutsch" ohne Blattdeckung',
  meldet({ titel: 'Rinderbraten', beschreibung: 'Deutsches Rindfleisch aus der Unterschale.', quelle: 'Rinderbraten 1 kg 15,90 €' }));
pruefe('"tagesfrisch" ohne Blattdeckung',
  meldet({ titel: 'Eier', beschreibung: 'Tagesfrische Eier im Karton.', quelle: 'Eier 10 Stück 2,90 €' }));
// "hiesig" bleibt gemeldet, auch wenn es wie ein Gerichtsname danebensteht: es sagt etwas
// ueber die Ware, nicht ueber das Gericht.
pruefe('"hiesig" neben einem Gerichtsnamen meldet weiter',
  meldet({ titel: 'Frischer Schweine-Snirtjebraten', detail: 'Hiesiges Schweinefleisch für den ostfriesischen Snirtjebraten.', quelle: 'Frischer Schweine-Snirtjebraten 1 kg 8,95 € / Bratfertig gewürzt' }));

// ── Wortgrenzen, der Fehler aus der Zubereitungspruefung ──
pruefe('"Biskuit" ist kein Bio',
  !meldet({ titel: 'Biskuitrolle', beschreibung: 'Biskuitrolle mit Sahne.', quelle: 'Biskuitrolle Stück 3,50 €' }));
pruefe('"wildes" in Wildfleisch meldet nicht fälschlich',
  !meldet({ titel: 'Frisches Wildfleisch', beschreibung: 'Reh, Hirsch und Wildschwein.', quelle: 'Frisches Wildfleisch vorrätig' }));

// ── Ohne Quellzeile wird nicht geprüft ──
{
  const woche = {
    zeitraum: { von: '2026-12-15', bis: '2026-12-19', label: 'Gültig vom 15. bis 19. Dezember 2026' },
    angebote: [{ id: 'x', kategorie: 'Feinkost', titel: 'Ware', beschreibung: 'Hiesige Ware.', detail: '', preis: '8,95 €', einheit: 'pro kg', orte: ['laden'] }],
  };
  const ohne = pruefeWoche(woche, { laden: '', markt: '' }).hinweise.filter((h) => /steht nicht auf dem Blatt/.test(h.text));
  pruefe('Ohne Quellzeile keine Meldung', ohne.length === 0, JSON.stringify(ohne.map((h) => h.text)));
}

console.log(fehler ? `\n${fehler} Fehler` : 'Alle Fälle bestanden');
process.exit(fehler ? 1 : 0);

// Prueft die von Hand eingetragenen Wochen KW 46 und KW 47 gegen ihre Blaetter.
// Erwartung: keine Fehler. Meldet die Pruefung hier Fehler, ist sie zu streng, nicht die Daten.
//
// Aufruf: node test/pruefen-referenz.mjs <ordner-mit-blaettern> <ordner-mit-referenz-json>
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { docxText } from '../lib/docx-text.mjs';
import { pruefeWoche } from '../lib/pruefen.mjs';

const [blaetter, referenz] = process.argv.slice(2);
const faelle = [
  { name: 'KW 46', laden: '2026-11-02_13112026.docx', markt: '2026-11-02_13112026_2.docx', ref: 'wochen-adb7ee8.json', index: 0 },
  { name: 'KW 47', laden: '2026-11-10_20112026_2.docx', markt: '2026-11-10_20112026.docx', ref: 'wochen-adb7ee8.json', index: 1 },
];
let fehlerGesamt = 0;
for (const f of faelle) {
  const woche = JSON.parse(readFileSync(join(referenz, f.ref), 'utf8'))[f.index];
  const quellen = { laden: docxText(join(blaetter, f.laden)), markt: docxText(join(blaetter, f.markt)) };
  const { fehler, hinweise } = pruefeWoche(woche, quellen);
  fehlerGesamt += fehler.length;
  console.log(`\n${f.name}: ${fehler.length} Fehler, ${hinweise.length} Hinweise`);
  for (const x of fehler) console.log('  FEHLER  ', x.feld, '|', x.text);
  for (const x of hinweise) console.log('  hinweis ', x.feld, '|', x.text);
}
// Gegentest: absichtlich eingebaute Fehler muessen gefunden werden
const basis = JSON.parse(readFileSync(join(referenz, 'wochen-adb7ee8.json'), 'utf8'))[1];
const q47 = { laden: docxText(join(blaetter, '2026-11-10_20112026_2.docx')), markt: docxText(join(blaetter, '2026-11-10_20112026.docx')) };
const manipulationen = [
  ['Preis verrutscht', (w) => { w.angebote[0].preis = '10,95 €'; }],
  ['Preis vom falschen Blatt', (w) => { w.angebote.find((a) => a.id === 'kasseler-nacken').orte = ['laden', 'markt']; }],
  ['hausgemacht ohne Hersteller', (w) => { w.mittagsgericht.titel = 'Hausgemachte Erbsensuppe'; }],
  ['Gedankenstrich', (w) => { w.angebote[1].detail = 'Fertig gebraten – zum Mitnehmen.'; }],
  ['Binnenform', (w) => { w.angebote[1].detail = 'Fragen Sie unsere Verkäufer-innen.'; }],
  ['Prozentzeichen', (w) => { w.angebote[1].beschreibung = 'Aus 100% Geflügelfleisch.'; }],
  ['Zeitraum falsch', (w) => { w.zeitraum.bis = '2026-11-22'; }],
  ['Laden-Freitag außerhalb', (w) => { w.zeitraum.von = '2026-11-24'; w.zeitraum.bis = '2026-11-28'; }],
  ['doppelte id', (w) => { w.angebote[1].id = w.angebote[0].id; }],
];
let verfehlt = 0;
for (const [name, aendern] of manipulationen) {
  const w = structuredClone(basis);
  aendern(w);
  const { fehler } = pruefeWoche(w, q47);
  const ok = fehler.length > 0;
  if (!ok) verfehlt++;
  console.log(`  Gegentest ${ok ? 'erkannt ' : 'VERFEHLT'} ${name}${ok ? ': ' + fehler[0].text : ''}`);
}
process.exit(fehlerGesamt || verfehlt ? 1 : 0);

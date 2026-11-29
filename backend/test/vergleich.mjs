// Vergleicht eine ausgelesene Woche mit der von Hand eingetragenen.
//
//   node test/vergleich.mjs <ergebnis.json (Ausgabe von --aus)> <referenz.json> [index]
//
// Harte Felder (Preis, Einheit, Orte, Zeitraum, Mittagsgericht) muessen stimmen.
// Texte (beschreibung, detail) werden nur nebeneinander gezeigt, die beurteilt ein Mensch.
import { readFileSync } from 'node:fs';

const [ergebnisPfad, refPfad, index = '0'] = process.argv.slice(2);
const erg = JSON.parse(readFileSync(ergebnisPfad, 'utf8')).woche;
let ref = JSON.parse(readFileSync(refPfad, 'utf8'));
if (Array.isArray(ref)) ref = ref[Number(index)];

const abw = [];
const gleich = (a, b) => JSON.stringify(a) === JSON.stringify(b);
if (erg.zeitraum.von !== ref.zeitraum.von || erg.zeitraum.bis !== ref.zeitraum.bis) {
  abw.push(`Zeitraum: ${erg.zeitraum.von} bis ${erg.zeitraum.bis}, von Hand ${ref.zeitraum.von} bis ${ref.zeitraum.bis}`);
}
const mg = (w) => w.mittagsgericht && `${w.mittagsgericht.titel} | ${w.mittagsgericht.preis} ${w.mittagsgericht.einheit}`;
if (mg(erg) !== mg(ref)) abw.push(`Mittagsgericht: "${mg(erg)}", von Hand "${mg(ref)}"`);

const nachId = new Map(ref.angebote.map((a) => [a.id, a]));
const gesehen = new Set();
const texte = [];
for (const a of erg.angebote) {
  const r = nachId.get(a.id) ?? ref.angebote.find((x) => x.titel === a.titel);
  if (!r) { abw.push(`Zusätzlich: ${a.id} (${a.titel}, ${a.preis})`); continue; }
  gesehen.add(r.id);
  for (const f of ['preis', 'einheit', 'orte', 'kategorie', 'titel', 'dauerhaft']) {
    if (!gleich(a[f] ?? null, r[f] ?? null)) abw.push(`${a.id}.${f}: ${JSON.stringify(a[f])}, von Hand ${JSON.stringify(r[f])}`);
  }
  if (a.id !== r.id) abw.push(`id: ${a.id}, von Hand ${r.id}`);
  if (a.beschreibung !== r.beschreibung || a.detail !== r.detail) texte.push([a, r]);
}
for (const r of ref.angebote) if (!gesehen.has(r.id)) abw.push(`Fehlt: ${r.id} (${r.titel}, ${r.preis})`);
if (erg.angebote.map((a) => a.id).join() !== ref.angebote.map((a) => a.id).join()) {
  abw.push(`Reihenfolge: ${erg.angebote.map((a) => a.id).join(', ')}`);
}

console.log(`${ref.zeitraum.label}: ${abw.length} Abweichungen in harten Feldern`);
for (const x of abw) console.log('  ', x);
console.log(`\nTexte anders formuliert: ${texte.length} von ${erg.angebote.length}`);
for (const [a, r] of texte) {
  console.log(`\n  ${a.id}`);
  console.log(`    neu:      ${a.beschreibung}`);
  console.log(`    von Hand: ${r.beschreibung}`);
  console.log(`    neu:      ${a.detail}`);
  console.log(`    von Hand: ${r.detail}`);
}

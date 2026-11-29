// Kommandozeile: Angebotsblaetter einer Woche auslesen und pruefen.
//
//   node angebote-auslesen.mjs --laden <docx> --markt <docx> [--vorwoche <json>] [--aus <json>]
//
// --vorwoche: eine Woche in der Form von angebote.js (ein Objekt, kein Array).
// Ohne --vorwoche wird die letzte Woche aus site/src/data/angebote.js genommen.
// Exit-Code 1, wenn die Pruefung Fehler meldet. Dann geht die Woche so nicht online.
import { readFileSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { docxText } from './lib/docx-text.mjs';
import { liesWoche } from './lib/auslesen.mjs';

const { values } = parseArgs({
  options: {
    laden: { type: 'string' },
    markt: { type: 'string' },
    vorwoche: { type: 'string' },
    aus: { type: 'string' },
    effort: { type: 'string', default: 'high' },
  },
});

let vorwoche;
if (values.vorwoche) {
  vorwoche = JSON.parse(readFileSync(values.vorwoche, 'utf8'));
} else {
  const { wochen } = await import('../site/src/data/angebote.js');
  vorwoche = wochen.at(-1);
}

const eingabe = {
  laden: values.laden ? docxText(values.laden) : undefined,
  markt: values.markt ? docxText(values.markt) : undefined,
  vorwoche,
};
const { woche, modell, pruefung, nutzung } = await liesWoche(eingabe, { effort: values.effort });

if (values.aus) writeFileSync(values.aus, JSON.stringify({ woche, modell, pruefung, nutzung }, null, 2));
console.log(JSON.stringify(woche, null, 2));
console.error(`\n${woche.zeitraum.label}: ${woche.angebote.length} Angebote${woche.mittagsgericht ? ' plus Mittagsgericht' : ''}`);
console.error(`Prüfung: ${pruefung.fehler.length} Fehler, ${pruefung.hinweise.length} Hinweise`);
for (const f of pruefung.fehler) console.error('  FEHLER  ', f.feld, '|', f.text);
for (const h of pruefung.hinweise) console.error('  hinweis ', h.feld, '|', h.text);
for (const n of modell.nicht_uebernommen) console.error('  nicht übernommen |', n);
console.error(`Tokens: ${nutzung.input_tokens} ein, ${nutzung.output_tokens} aus (${nutzung.modell})`);
process.exit(pruefung.fehler.length ? 1 : 0);

// Prueft den Stichtag der Weihnachtsvorbestellung und die Seite, die daran haengt.
//
// Der wichtigste Fall ist der erste: lib/weihnachten.mjs ist eine Zweitschrift von
// site/src/data/weihnachten.js. Zwei Kopien desselben Datums laufen irgendwann auseinander,
// darum liest der Test die Datei der Website und vergleicht. Schlaegt er an, wurde das Datum
// nur an einer Stelle gesetzt.
import { readFileSync } from 'node:fs';
import { bestellschluss, vorbestellungLaeuft, VORBESTELLUNG } from '../lib/weihnachten.mjs';
import { planeGrafiken } from '../lib/social.mjs';

let fehler = 0;
const pruefe = (name, bedingung, zusatz = '') => {
  if (bedingung) return;
  fehler++;
  console.error(`FEHL: ${name}${zusatz ? ' — ' + zusatz : ''}`);
};

// ── Stichtag stimmt mit der Website ueberein ──
const quelle = new URL('../../site/src/data/weihnachten.js', import.meta.url);
const text = readFileSync(quelle, 'utf8');
const treffer = text.match(/bestellschluss = new Date\('([^']+)'\)/);
pruefe('Stichtag der Website ist lesbar', Boolean(treffer), 'Muster in weihnachten.js geaendert?');
if (treffer) {
  const derWebsite = new Date(treffer[1]);
  pruefe('Stichtag Backend == Website', derWebsite.getTime() === bestellschluss.getTime(),
    `Website ${derWebsite.toISOString()}, Backend ${bestellschluss.toISOString()}`);
}

// ── vorbestellungLaeuft ──
pruefe('vor dem Schluss laeuft sie', vorbestellungLaeuft(new Date('2026-12-18T17:59:00+01:00')));
pruefe('zur vollen Stunde ist Schluss', !vorbestellungLaeuft(new Date('2026-12-18T18:00:00+01:00')));
pruefe('danach laeuft sie nicht mehr', !vorbestellungLaeuft(new Date('2026-12-19T09:00:00+01:00')));
pruefe('im Januar laeuft sie nicht', !vorbestellungLaeuft(new Date('2027-01-05T12:00:00+01:00')));

// ── Seite haengt am Stichtag ──
const woche = {
  zeitraum: { von: '2026-12-15', bis: '2026-12-19', label: 'Gültig vom 15. bis 19. Dezember 2026' },
  mittagsgericht: { titel: 'Suppe', beschreibung: 'Test', preis: '5,50 €', einheit: 'pro Portion', badge: 'Mittagsgericht' },
  angebote: [
    { id: 'a', kategorie: 'Rind', titel: 'Braten', beschreibung: 'Test', preis: '15,90 €', einheit: 'pro kg', orte: ['laden'] },
    { id: 'b', kategorie: 'Kartoffeln', titel: 'Kartoffeln Cilena', beschreibung: 'Test', preis: '4,99 €', einheit: 'je 4 kg', orte: ['laden'] },
  ],
};
const davor = planeGrafiken(woche, { jetzt: new Date('2026-12-13T12:00:00+01:00') });
const danach = planeGrafiken(woche, { jetzt: new Date('2026-12-19T12:00:00+01:00') });
pruefe('vor dem Schluss ist die Seite dabei', davor.weihnachten === true);
pruefe('nach dem Schluss fehlt sie', danach.weihnachten === false);
pruefe('sie zaehlt genau eine Seite', davor.anzahl === danach.anzahl + 1,
  `davor ${davor.anzahl}, danach ${danach.anzahl}`);

// ── Texte der Seite stehen so auch auf der Website ──
const seite = readFileSync(new URL('../../site/src/pages/weihnachtsverkauf.astro', import.meta.url), 'utf8');
for (const wort of ['Ganze Puten', 'Flugenten', 'Gänse', 'Kaninchen', 'Wildfleisch']) {
  pruefe(`"${wort}" steht auf der Website`, seite.includes(wort));
  pruefe(`"${wort}" steht in der Grafik`, VORBESTELLUNG.waren.includes(wort));
}
pruefe('Abholtag stimmt mit der Website', seite.includes('Mittwoch, 23. Dezember') && seite.includes('8 bis 13 Uhr'));
pruefe('Telefonnummer nach Projektregel', VORBESTELLUNG.telefon === '04934 91060');

// ── Schreibregeln (CLAUDE.md) ──
const alle = Object.values(VORBESTELLUNG).flatMap((v) => (typeof v === 'string' ? [v] : Object.values(v)));
for (const s of alle) {
  pruefe(`kein Gedankenstrich in "${s}"`, !/[–—]| - /.test(s));
  pruefe(`kein kaufmaennisches Und in "${s}"`, !/ & /.test(s));
  pruefe(`keine Umschrift in "${s}"`, !/\b(ae|oe|ue)\b/i.test(s));
}

console.log(fehler ? `\n${fehler} Fehler` : `Alle Fälle bestanden`);
process.exit(fehler ? 1 : 0);

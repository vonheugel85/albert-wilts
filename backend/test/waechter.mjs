// Prueft die Lagebestimmung des Waechters gegen gebaute Faelle, darunter der echte vom
// 13.12.2026: eine Woche bis 12.12. in der Datei, ein Entwurf fuer 15. bis 19.12. im Status
// "bereit", Seite leer. Erwartung: Lage "leer" und eine Meldung, die den Entwurf nennt.
//
// Aufruf: node test/waechter.mjs   (ohne Netz, ohne Mailversand)
import { lage, meldungZu, tageBis, faelligerTag } from '../lib/waechter.mjs';

let fehler = 0;
const pruefe = (name, ist, soll) => {
  const ok = JSON.stringify(ist) === JSON.stringify(soll);
  if (!ok) fehler++;
  console.log(`${ok ? '  ok    ' : '  FEHLER'} ${name}${ok ? '' : `\n           ist:  ${JSON.stringify(ist)}\n           soll: ${JSON.stringify(soll)}`}`);
};

const woche = (von, bis, label) => ({ zeitraum: { von, bis, label } });
const entwurf = (freitag, von, bis, label, status) => ({
  freitag, status,
  ergebnis: { woche: { zeitraum: { von, bis, label } } },
  verlauf: [{ zeit: `${von}T10:37:00.000Z`, text: 'Ausgelesen' }],
});

console.log('\ntageBis');
pruefe('gleicher Tag', tageBis('2026-12-13', '2026-12-13'), 0);
pruefe('ein Tag', tageBis('2026-12-13', '2026-12-14'), 1);
pruefe('rueckwaerts', tageBis('2026-12-13', '2026-12-12'), -1);
// Zeitumstellung: in der Nacht zum 25.10.2026 hat ein Tag 25 Stunden. Datumsangaben sind
// UTC-Mitternacht, deshalb darf das nichts aendern.
pruefe('ueber die Zeitumstellung', tageBis('2026-10-24', '2026-10-26'), 2);

console.log('\nLage');
const heute = '2026-12-13';
const echteWochen = [woche('2026-12-08', '2026-12-12', 'Gültig vom 8. bis 12. Dezember 2026')];
const echterEntwurf = entwurf('2026-12-18', '2026-12-15', '2026-12-19', 'Gültig vom 15. bis 19. Dezember 2026', 'bereit');

const echt = lage(echteWochen, [echterEntwurf], heute);
pruefe('13.12.2026, echter Fall: leer', echt.art, 'leer');
pruefe('13.12.2026: Entwurf gefunden', echt.wartend.length, 1);

pruefe('laufende Woche, Folgewoche da: ok',
  lage([echteWochen[0], woche('2026-12-15', '2026-12-19', 'B')], [], '2026-12-10').art, 'ok');
pruefe('endet heute, nichts folgt: laeuft_aus',
  lage(echteWochen, [], '2026-12-12').art, 'laeuft_aus');
pruefe('endet morgen, nichts folgt: laeuft_aus',
  lage(echteWochen, [], '2026-12-11').art, 'laeuft_aus');
pruefe('endet in zwei Tagen: noch ok',
  lage(echteWochen, [], '2026-12-10').art, 'ok');
pruefe('Datei in Ordnung, Seite zeigt sie nicht: nicht_live',
  lage(echteWochen, [], '2026-12-10', { seiteZeigtWoche: false }).art, 'nicht_live');
pruefe('Seite zeigt die Woche: ok',
  lage(echteWochen, [], '2026-12-10', { seiteZeigtWoche: true }).art, 'ok');
pruefe('Leer schlaegt nicht_live, sonst meldet er den falschen Grund',
  lage([], [], heute, { seiteZeigtWoche: false }).art, 'leer');

console.log('\nWelche Entwuerfe als wartend zaehlen');
const staende = ['bereit', 'wartet', 'fehler', 'freigegeben', 'live', 'nicht_live', 'verworfen']
  .map((s) => entwurf('2026-12-18', '2026-12-15', '2026-12-19', 'B', s));
pruefe('nur bereit, wartet, fehler',
  lage(echteWochen, staende, heute).wartend.map((e) => e.status), ['bereit', 'wartet', 'fehler']);
pruefe('abgelaufener Entwurf zaehlt nicht',
  lage(echteWochen, [entwurf('2026-12-11', '2026-12-08', '2026-12-12', 'A', 'bereit')], heute).wartend.length, 0);

console.log('\nMeldungen');
pruefe('ok meldet nichts', meldungZu(lage([echteWochen[0], woche('2026-12-15', '2026-12-19', 'B')], [], '2026-12-10'), '2026-12-10'), null);
const mLeer = meldungZu(echt, heute);
pruefe('leer: Betreff', mLeer.betreff, 'Angebotsseite ist leer');
pruefe('leer: nennt den Entwurf', mLeer.text.includes('Gültig vom 15. bis 19. Dezember 2026'), true);
pruefe('leer: nennt den Link', mLeer.text.includes('/entwurf/2026-12-18'), true);
const mOhne = meldungZu(lage(echteWochen, [], heute), heute);
pruefe('leer ohne Entwurf: sagt, dass kein Blatt da ist', mOhne.text.includes('noch kein Angebotsblatt angekommen'), true);
pruefe('laeuft_aus heute', meldungZu(lage(echteWochen, [], '2026-12-12'), '2026-12-12').betreff,
  'Angebote laufen heute aus, keine Folgewoche freigegeben');
pruefe('laeuft_aus morgen', meldungZu(lage(echteWochen, [], '2026-12-11'), '2026-12-11').betreff,
  'Angebote laufen morgen aus, keine Folgewoche freigegeben');
pruefe('nicht_live nennt Coolify',
  meldungZu(lage(echteWochen, [], '2026-12-10', { seiteZeigtWoche: false }), '2026-12-10').text.includes('Coolify'), true);

console.log('\nUhrzeit');
const um = (s) => new Date(s);
pruefe('16:59 deutscher Zeit: noch nicht faellig', faelligerTag(um('2026-12-13T15:59:00Z'), 17), null);
pruefe('17:00 deutscher Zeit: faellig', faelligerTag(um('2026-12-13T16:00:00Z'), 17), '2026-12-13');
pruefe('23:30 deutscher Zeit: noch derselbe Tag', faelligerTag(um('2026-12-13T22:30:00Z'), 17), '2026-12-13');
// Im Sommer ist Berlin UTC+2: 17 Uhr deutscher Zeit ist 15 Uhr UTC.
pruefe('Sommerzeit, 16:59 deutscher Zeit', faelligerTag(um('2026-07-01T14:59:00Z'), 17), null);
pruefe('Sommerzeit, 17:00 deutscher Zeit', faelligerTag(um('2026-07-01T15:00:00Z'), 17), '2026-07-01');

console.log(`\n${fehler ? `${fehler} FEHLER` : 'Alle Fälle bestanden.'}`);
process.exit(fehler ? 1 : 0);

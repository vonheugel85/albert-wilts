// Prueft die Zubereitungs-Erkennung in lib/pruefen.mjs.
//
// Anlass sind zwei echte Rueckmeldungen von Anke Wilts innerhalb von zwei Tagen, beide hier
// als erste Faelle. Wer die Wortlisten aendert, laesst diesen Test laufen: Die Grenze liegt
// zwischen "die Ware hat den Schritt hinter sich" und "so koennen Sie sie zubereiten", und
// sie ist schmaler, als sie aussieht.
import { pruefeWoche } from '../lib/pruefen.mjs';

let fehler = 0;
const pruefe = (name, bedingung, zusatz = '') => {
  if (bedingung) return;
  fehler++;
  console.error(`FEHL: ${name}${zusatz ? ' — ' + zusatz : ''}`);
};

// Minimalwoche, die alle uebrigen Pruefungen besteht. Das Blatt traegt den Preis woertlich.
const QUELLE = { laden: 'Freitag, den 18. Dezember 2026\nTestware 8,95 €' };
// mittag: true legt den Text ins Mittagsgericht statt ins Angebot. Beides gleichzeitig mit
// demselben Satz zu fuellen wuerde immer melden, egal was die Ausnahme tut.
function hinweiseZu({ titel = 'Frische Testware', beschreibung = '', detail = '', mittag = false } = {}) {
  const neutral = { id: 'testware', kategorie: 'Schwein', titel: 'Frische Testware', beschreibung: 'Ohne Befund.', detail: '', preis: '8,95 €', einheit: 'pro kg', orte: ['laden'] };
  const woche = {
    zeitraum: { von: '2026-12-15', bis: '2026-12-19', label: 'Gültig vom 15. bis 19. Dezember 2026' },
    angebote: [mittag ? neutral : { ...neutral, titel, beschreibung, detail }],
    ...(mittag ? { mittagsgericht: { titel, beschreibung, detail, preis: '5,50 €', einheit: 'pro Portion', badge: 'Mittagsgericht' } } : {}),
  };
  const { hinweise } = pruefeWoche(woche, QUELLE);
  return hinweise.filter((h) => /sich als Zustand der Ware/.test(h.text));
}
const meldet = (o) => hinweiseZu(o).length > 0;

// ── Die beiden echten Faelle ──
pruefe('Rinderrouladen 11.12.2026',
  meldet({ titel: 'Frische Rinderrouladen', beschreibung: 'Aus der Oberschale. Klassisch gefüllt und lange geschmort.' }));
pruefe('Snirtjebraten 13.12.2026',
  meldet({ titel: 'Frischer Schweine-Snirtjebraten', detail: 'Schweinefleisch für den ostfriesischen Snirtjebraten, bratfertig gewürzt. Klassisch mit Zwiebeln geschmort.' }));

// ── Der richtige erste Satz darf den falschen zweiten nicht decken ──
const snirtje = hinweiseZu({ titel: 'Frischer Schweine-Snirtjebraten', detail: 'Schweinefleisch für den ostfriesischen Snirtjebraten, bratfertig gewürzt. Klassisch mit Zwiebeln geschmort.' });
pruefe('nur der zweite Satz wird zitiert', snirtje.length === 1 && /Klassisch mit Zwiebeln geschmort/.test(snirtje[0].text) && !/bratfertig/.test(snirtje[0].text),
  JSON.stringify(snirtje.map((h) => h.text)));

// ── Zustandsworte der rohen Ware bleiben erlaubt ──
for (const satz of [
  'Bratfertig gewürzt.',
  'Schweinefleisch für Snirtjebraten, bratfertig gewürzt.',
  'Pfannenfertig gewürzt für den ostfriesischen Sonntagstisch.',
  'Zarter Braten aus der Rinderunterschale.',
  'Saftiges Hähnchenkeulenfleisch, fertig gewürzt.',
  'Im Haus mariniert.',
  'Mild geräuchert und gepökelt.',
  'Reh, Hirsch, Wildschwein, Hasen, Fasane und Wildbratwurst.',
]) {
  pruefe(`erlaubt: "${satz}"`, !meldet({ beschreibung: satz }));
}

// ── Erkennbare Vorschlaege bleiben erlaubt ──
for (const satz of [
  'Gut geeignet zum Schmoren.',
  'Eignet sich zum Braten in der Pfanne.',
  'Ideal für Schmorgerichte, wird besonders zart geschmort.',
  'Unser Tipp: mit Zwiebeln geschmort.',
  'Schmeckt klassisch mit Zwiebeln geschmort.',
]) {
  pruefe(`Vorschlag erlaubt: "${satz}"`, !meldet({ beschreibung: satz }), JSON.stringify(hinweiseZu({ beschreibung: satz }).map((h) => h.text)));
}

// ── Weitere Faelle, die melden sollen ──
for (const satz of [
  'Klassisch gefüllt und lange geschmort.',
  'Butterzart gegart.',
  'Im Ofen überbacken.',
  'Über Nacht durchgezogen.',
]) {
  pruefe(`meldet: "${satz}"`, meldet({ beschreibung: satz }));
}

// ── Ausnahmen ──
pruefe('Wort im Titel gehört zur Ware',
  !meldet({ titel: 'Gefüllte Paprika', beschreibung: 'Mit Hackfleisch gefüllt.' }));
pruefe('Mittagsgericht ist fertig und wird nicht gemeldet',
  !meldet({ titel: 'Rindergulasch', beschreibung: 'Lange geschmort, herzhaft.', mittag: true }));

// ── Die drei Fehlalarme aus dem Durchlauf durch die bisherigen Wochen (13.12.2026) ──
// Der korrigierte Rouladen-Text sagt ausdruecklich, was die Ware nicht ist.
pruefe('Verneinung meldet nicht',
  !meldet({ titel: 'Frische Rinderrouladen', detail: 'Sie sind nicht gefüllt und nicht gebraten, das Füllen übernehmen Sie zu Hause.' }),
  JSON.stringify(hinweiseZu({ titel: 'Frische Rinderrouladen', detail: 'Sie sind nicht gefüllt und nicht gebraten, das Füllen übernehmen Sie zu Hause.' }).map((h) => h.text)));
// Die KIKOK-Roulade Italia aus KW 48 ist wirklich gefuellt, das ist die Ware.
pruefe('"gefüllt mit <Zutat>" meldet nicht',
  !meldet({ titel: 'KIKOK-Roulade Italia', beschreibung: 'Hähnchenkeulenfleisch vom Maishähnchen, gefüllt mit Gemüse und Mozzarella.' }),
  JSON.stringify(hinweiseZu({ titel: 'KIKOK-Roulade Italia', beschreibung: 'Hähnchenkeulenfleisch vom Maishähnchen, gefüllt mit Gemüse und Mozzarella.' }).map((h) => h.text)));
// Aber die Verneinung darf einen spaeteren echten Treffer im selben Satz nicht decken.
pruefe('Verneinung deckt nur ihr eigenes Wort',
  meldet({ titel: 'Frische Rinderrouladen', detail: 'Nicht gefüllt, aber lange geschmort.' }));
// Und "gefüllt mit" deckt kein zweites Partizip.
pruefe('"gefüllt mit" deckt kein zweites Wort',
  meldet({ titel: 'Frische Roulade', beschreibung: 'Gefüllt mit Gemüse und fertig gebraten.' }));

// ── Gegenprobe an der echten Woche: nach der Korrektur ist sie sauber ──
const jetzt = await import('../../site/src/data/angebote.js');
const woche = jetzt.wochen.at(-1);
const { hinweise } = pruefeWoche(woche, { laden: '', markt: '' });
const zustand = hinweise.filter((h) => /sich als Zustand der Ware/.test(h.text));
pruefe('laufende Woche ohne Zustandsbefund', zustand.length === 0,
  JSON.stringify(zustand.map((h) => `${h.feld}: ${h.text}`)));

console.log(fehler ? `\n${fehler} Fehler` : 'Alle Fälle bestanden');
process.exit(fehler ? 1 : 0);

// Abgleichslogik, Zeitplan und Regelpruefung der Google-Bewertungen, ohne Netz und ohne Modell.
// Aufruf: node test/bewertungen.mjs   (legt nichts im echten Datenordner ab)
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';

process.env.DATA_DIR = mkdtempSync(join(tmpdir(), 'aw-bewertungen-'));
const { fuehreZusammen, faelligerTermin, leseImport, uebernimmImport, importiereDashboard, ladeProfil, letzteAntworten } = await import('../lib/bewertungen.mjs');
const { pruefeAntwort, schlageAntwortVor } = await import('../lib/antwort.mjs');

const ORT = 'accounts/1/locations/11';
const r = (id, extra = {}) => ({ id, name: `${ORT}/reviews/${id}`, autor: 'Erika P.', sterne: 5, text: 'Alles frisch.', erstellt: '2026-12-01T10:00:00Z', geaendert: '2026-12-01T10:00:00Z', antwort: null, ...extra });
const g = (liste, vollstaendig = true) => ({ durchschnitt: 4.5, anzahl: liste.length, bewertungen: liste, vollstaendig });
const antwort = (zeit) => ({ text: 'Danke.', zeit, zustand: 'APPROVED' });
const JETZT = '2026-12-07T12:00:00Z'; // fester Zeitpunkt, sonst kippt der Altbestand mit dem Kalender
let n = 0;
const fall = (name, fn) => { fn(); n++; console.log('ok  ', name); };

fall('Erstabgleich übernimmt still: nichts neu, Status nach Antwort', () => {
  const e = fuehreZusammen(null, 'wilts', ORT, g([r('a'), r('b', { antwort: antwort('2026-12-02T10:00:00Z') })]), JETZT);
  assert.equal(e.neue.length, 0);
  assert.deepEqual(e.daten.bewertungen.map((b) => b.status).sort(), ['beantwortet', 'offen']);
});
fall('Erstabgleich legt alten Rückstand ab, Unbeantwortetes der letzten 60 Tage bleibt offen', () => {
  const e = fuehreZusammen(null, 'wilts', ORT, g([r('neu'), r('alt', { erstellt: '2025-03-01T10:00:00Z' }), r('grenze', { erstellt: '2026-10-09T10:00:00Z' }), r('altB', { erstellt: '2024-01-01T10:00:00Z', antwort: antwort('2024-01-02T10:00:00Z') })]), JETZT);
  const status = Object.fromEntries(e.daten.bewertungen.map((b) => [b.id, b.status]));
  assert.deepEqual(status, { neu: 'offen', grenze: 'offen', alt: 'erledigt', altB: 'beantwortet' });
  assert.equal(e.neue.length, 0);
  // Nach dem Erstabgleich gilt die Grenze nicht mehr: eine spaet entdeckte alte Bewertung wird gemeldet
  const z = fuehreZusammen(e.daten, 'wilts', ORT, g([r('spaet', { erstellt: '2025-01-01T10:00:00Z' }), ...e.daten.bewertungen]), JETZT);
  assert.deepEqual(z.neue.map((b) => b.id), ['spaet']);
});
const basis = fuehreZusammen(null, 'wilts', ORT, g([r('a'), r('b', { antwort: antwort('2026-12-02T10:00:00Z') })]), JETZT).daten;

fall('Neue Bewertung wird gemeldet, bekannte nicht', () => {
  const e = fuehreZusammen(basis, 'wilts', ORT, g([r('c', { erstellt: '2026-12-07T09:00:00Z' }), ...basis.bewertungen]));
  assert.deepEqual(e.neue.map((b) => b.id), ['c']);
  assert.equal(e.daten.bewertungen[0].id, 'c'); // neueste zuerst
});
fall('Neue Bewertung, die schon beantwortet ist, wird nicht gemeldet', () => {
  const e = fuehreZusammen(basis, 'wilts', ORT, g([r('c', { antwort: antwort('2026-12-07T12:00:00Z') }), ...basis.bewertungen]));
  assert.equal(e.neue.length, 0);
});
fall('Zweiter Lauf ohne Änderung meldet nichts und behält den Vorschlag', () => {
  const mitVorschlag = structuredClone(basis);
  mitVorschlag.bewertungen.find((b) => b.id === 'a').vorschlag = { text: 'Hallo', zeit: 'x' };
  const e = fuehreZusammen(mitVorschlag, 'wilts', ORT, g([r('a'), r('b', { antwort: antwort('2026-12-02T10:00:00Z') })]));
  assert.equal(e.neue.length + e.geaenderte.length, 0);
  assert.equal(e.daten.bewertungen.find((b) => b.id === 'a').vorschlag.text, 'Hallo');
});
fall('Geänderter Text nach der Antwort öffnet die Bewertung wieder', () => {
  const e = fuehreZusammen(basis, 'wilts', ORT, g([r('a'), r('b', { text: 'Doch nicht gut.', sterne: 2, geaendert: '2026-12-06T10:00:00Z', antwort: antwort('2026-12-02T10:00:00Z') })]));
  assert.deepEqual(e.geaenderte.map((b) => b.id), ['b']);
  assert.equal(e.daten.bewertungen.find((b) => b.id === 'b').status, 'offen');
});
fall('Neu berechnete Übersetzung von Google gilt nicht als Änderung, ein geänderter Originaltext schon', () => {
  const de = (o, u) => `${o}\n\n(Translated by Google)\n${u}`, en = (u, o) => `(Translated by Google) ${u}\n\n(Original)\n${o}`;
  const lauf = (vorher, nachher, extra = {}) => {
    const alt = fuehreZusammen(null, 'wilts', ORT, g([r('a', { text: vorher })]), JETZT).daten;
    alt.bewertungen[0].status = 'erledigt';
    const e = fuehreZusammen(alt, 'wilts', ORT, g([r('a', { text: nachher, ...extra })]), JETZT);
    return [e.geaenderte.length, e.daten.bewertungen[0].status, e.daten.bewertungen[0].text === nachher];
  };
  const spaeter = { geaendert: '2026-12-06T10:00:00Z' };
  assert.deepEqual(lauf(de('Gut.', 'Good.'), de('Gut.', 'Nice.')), [0, 'erledigt', true]);
  assert.deepEqual(lauf(de('Gut.', 'Good.'), de('Gut.', 'Nice.'), spaeter), [0, 'erledigt', true]);
  assert.deepEqual(lauf('Gut.', de('Gut.', 'Good.'), spaeter), [0, 'erledigt', true]);
  assert.deepEqual(lauf(en('Gut.', 'Good.'), en('Prima.', 'Good.'), spaeter), [0, 'erledigt', true]);
  assert.deepEqual(lauf(de('Gut.', 'Good.'), de('Schlecht.', 'Bad.'), spaeter), [1, 'offen', true]);
  assert.deepEqual(lauf(en('Gut.', 'Good.'), en('Schlecht.', 'Bad.'), spaeter), [1, 'offen', true]);
  assert.deepEqual(lauf('Gut.', 'Gut.', { ...spaeter, sterne: 1 }), [1, 'offen', true]);
});
fall('Antwort von außerhalb des Portals schließt die Bewertung', () => {
  const e = fuehreZusammen(basis, 'wilts', ORT, g([r('a', { antwort: antwort('2026-12-07T10:00:00Z') }), basis.bewertungen.find((b) => b.id === 'b')]));
  assert.equal(e.daten.bewertungen.find((b) => b.id === 'a').status, 'beantwortet');
});
fall('Abgehakt bleibt abgehakt', () => {
  const alt = structuredClone(basis);
  alt.bewertungen.find((b) => b.id === 'a').status = 'erledigt';
  const e = fuehreZusammen(alt, 'wilts', ORT, g([r('a'), r('b', { antwort: antwort('2026-12-02T10:00:00Z') })]));
  assert.equal(e.daten.bewertungen.find((b) => b.id === 'a').status, 'erledigt');
});
fall('Frisch veröffentlichte Antwort übersteht einen Lauf, in dem Google sie noch nicht liefert', () => {
  const alt = structuredClone(basis);
  Object.assign(alt.bewertungen.find((b) => b.id === 'a'), { status: 'beantwortet', antwort: antwort('2026-12-07T08:00:00Z') });
  const frisch = fuehreZusammen(alt, 'wilts', ORT, g([r('a'), r('b', { antwort: antwort('2026-12-02T10:00:00Z') })]), '2026-12-07T18:00:00Z');
  assert.equal(frisch.daten.bewertungen.find((b) => b.id === 'a').status, 'beantwortet');
  const spaeter = fuehreZusammen(alt, 'wilts', ORT, g([r('a'), r('b', { antwort: antwort('2026-12-02T10:00:00Z') })]), '2026-12-09T18:00:00Z');
  assert.equal(spaeter.daten.bewertungen.find((b) => b.id === 'a').status, 'offen');
});
fall('Fehlende Bewertung: entfernt nur bei vollständiger Liste', () => {
  const voll = fuehreZusammen(basis, 'wilts', ORT, g([r('a')], true));
  assert.equal(voll.daten.bewertungen.find((b) => b.id === 'b').entfernt, true);
  const teil = fuehreZusammen(basis, 'wilts', ORT, g([r('a')], false));
  assert.equal(teil.daten.bewertungen.find((b) => b.id === 'b').entfernt, false);
});
fall('Anderer Standort zugeordnet: wieder stiller Erstabgleich', () => {
  const e = fuehreZusammen(basis, 'wilts', 'accounts/1/locations/99', g([r('x'), r('y')]));
  assert.equal(e.neue.length, 0);
  assert.equal(e.daten.bewertungen.length, 2);
});

// ── Dashboard-Import ───────────────────────────────────────────────────────
const d = (id, extra = {}) => ({ id, autor: 'Erika P.', sterne: 5, text: 'Alles frisch.', erstellt: '2026-12-01T12:00:00Z', ungefaehr: true, antwort: null, ...extra });
const datei = (profile) => ({ quelle: 'dashboard', gelesen: JETZT, profile });

fall('Import: Status wie beim Erstabgleich, keine Adresse, ungefähres Datum bleibt markiert', () => {
  const { gelesen, profile } = leseImport(JSON.stringify(datei({ wilts: [d('neu'), d('alt', { erstellt: '2025-06-13T12:00:00Z', ungefaehr: false, sterne: 1 }), d('mitA', { erstellt: '2026-04-01T12:00:00Z', antwort: { text: 'Danke.', zeit: '2026-04-02T12:00:00Z', ungefaehr: true } })] })));
  const p = uebernimmImport(null, 'wilts', profile.wilts, gelesen, JETZT);
  assert.deepEqual(Object.fromEntries(p.bewertungen.map((b) => [b.id, b.status])), { neu: 'offen', alt: 'erledigt', mitA: 'beantwortet' });
  assert.equal(p.standort, null);
  assert.equal(p.quelle, 'dashboard');
  assert.equal(p.bewertungen.every((b) => b.name === null), true);
  assert.equal(p.bewertungen.find((b) => b.id === 'neu').erstelltUngefaehr, true);
  assert.equal('erstelltUngefaehr' in p.bewertungen.find((b) => b.id === 'alt'), false);
  assert.equal(p.anzahl, 3);
  assert.equal(Math.round(p.durchschnitt * 100), 367);
});
fall('Import: fehlerhafte Dateien werden abgelehnt', () => {
  const schlecht = [
    'kein json', JSON.stringify({ quelle: 'anders', profile: {} }), JSON.stringify(datei({})), JSON.stringify(datei({ fremd: [] })),
    JSON.stringify(datei({ wilts: [d('a'), d('a')] })), JSON.stringify(datei({ wilts: [d('a/b')] })), JSON.stringify(datei({ wilts: [d('a', { sterne: 6 })] })),
    JSON.stringify(datei({ wilts: [d('a', { erstellt: 'Vor 3 Wochen' })] })), JSON.stringify(datei({ wilts: [d('a', { antwort: { text: '', zeit: JETZT } })] })),
    JSON.stringify({ ...datei({ wilts: [d('a')] }), gelesen: undefined }),
  ];
  for (const s of schlecht) assert.throws(() => leseImport(s), undefined, s.slice(0, 60));
});
fall('Import: erneuter Import behält Entwurf und Handstatus, ein API-Stand wird nicht überschrieben', () => {
  const { gelesen, profile } = leseImport(datei({ wilts: [d('a'), d('b')] }));
  const erster = uebernimmImport(null, 'wilts', profile.wilts, gelesen, JETZT);
  erster.bewertungen.find((b) => b.id === 'a').vorschlag = { text: 'Hallo', zeit: 'x' };
  erster.bewertungen.find((b) => b.id === 'b').status = 'erledigt';
  const zweiter = uebernimmImport(erster, 'wilts', leseImport(datei({ wilts: [d('a'), d('b'), d('c')] })).profile.wilts, gelesen, JETZT);
  assert.equal(zweiter.bewertungen.find((b) => b.id === 'a').vorschlag.text, 'Hallo');
  assert.equal(zweiter.bewertungen.find((b) => b.id === 'b').status, 'erledigt');
  assert.equal(zweiter.bewertungen.length, 3);
  assert.throws(() => uebernimmImport(basis, 'wilts', profile.wilts, gelesen, JETZT), /über die API abgeglichen/);
});
fall('Import: zwei Profile in einer Datei, beim Fehler im zweiten wird nichts geschrieben', () => {
  assert.throws(() => importiereDashboard(datei({ wilts: [d('a')], box: [d('b', { sterne: 0 })] })));
  assert.equal(ladeProfil('wilts'), null);
  const meldung = importiereDashboard(datei({ wilts: [d('a')], box: [d('b'), d('c', { erstellt: '2026-01-01T12:00:00Z' })] }));
  assert.equal(meldung, 'Albert Wilts: 1 Bewertung, 1 offen · Wilts Box: 2 Bewertungen, 1 offen');
  assert.equal(ladeProfil('box').bewertungen.length, 2);
});
fall('Erster API-Abgleich nach Import: still, Entwurf und Handstatus bleiben, Treffer über Kennung oder Inhalt', () => {
  const { gelesen, profile } = leseImport(datei({ wilts: [
    d('gleich'), // Kennung stimmt mit der API ueberein
    d('dash-1', { autor: 'Ole E.', text: 'Gute  Ware,\nnette Leute.' }), // andere Kennung, Treffer ueber den Inhalt
    d('dash-2', { autor: 'Lisa S.', text: '', erstellt: '2026-11-01T12:00:00Z' }),
    d('dash-3', { autor: 'Zwilling', text: '' }), d('dash-4', { autor: 'Zwilling', text: '' }), // nicht eindeutig
    d('weg', { autor: 'Geloescht', text: 'Gibt es bei Google nicht mehr.' }),
  ] }));
  const imp = uebernimmImport(null, 'wilts', profile.wilts, gelesen, JETZT);
  imp.bewertungen.find((b) => b.id === 'gleich').vorschlag = { text: 'Entwurf A', zeit: 'x' };
  imp.bewertungen.find((b) => b.id === 'dash-1').vorschlag = { text: 'Entwurf B', zeit: 'x' };
  imp.bewertungen.find((b) => b.id === 'dash-2').status = 'erledigt'; // von Hand abgehakt, obwohl juenger als 60 Tage
  const e = fuehreZusammen(imp, 'wilts', ORT, g([
    r('gleich'), r('api-1', { autor: 'Ole E.', text: 'Gute Ware, nette Leute.' }), r('api-2', { autor: 'Lisa S.', text: '', erstellt: '2026-11-01T09:13:00Z' }),
    r('api-3', { autor: 'Zwilling', text: '' }), r('api-4', { autor: 'Zwilling', text: '' }),
    r('api-5', { autor: 'Neu seit dem Import', erstellt: '2026-12-06T10:00:00Z' }), r('api-6', { autor: 'Alt', erstellt: '2020-01-01T10:00:00Z' }),
  ]), JETZT);
  const nach = Object.fromEntries(e.daten.bewertungen.map((b) => [b.id, b]));
  assert.equal(e.neue.length + e.geaenderte.length, 0); // keine Mail, kein Vorschlag
  assert.equal(nach.gleich.vorschlag.text, 'Entwurf A');
  assert.equal(nach['api-1'].vorschlag.text, 'Entwurf B');
  assert.equal(nach['api-2'].status, 'erledigt');
  assert.equal(nach['api-3'].vorschlag, null);
  assert.equal(nach['api-5'].status, 'offen');
  assert.equal(nach['api-6'].status, 'erledigt');
  assert.equal(e.daten.bewertungen.length, 7); // der Eintrag ohne Gegenstueck faellt weg
  assert.equal(e.daten.bewertungen.every((b) => b.name && !('erstelltUngefaehr' in b) && !('quelle' in b)), true);
  assert.deepEqual({ z: e.daten.import.zusammengefuehrt, o: e.daten.import.ohneTreffer }, { z: 3, o: 3 });
  assert.equal(e.daten.standort, ORT);
  assert.equal('quelle' in e.daten, false);
  // Danach gilt der normale Ablauf: eine wirklich neue Bewertung wird gemeldet
  const z = fuehreZusammen(e.daten, 'wilts', ORT, g([r('frisch', { erstellt: '2026-12-07T11:00:00Z' }), ...e.daten.bewertungen]), JETZT);
  assert.deepEqual(z.neue.map((b) => b.id), ['frisch']);
  assert.equal(z.daten.import.zusammengefuehrt, 3);
});
fall('Erster API-Abgleich nach Import: Antwort bei Google geht vor, fehlende Antwort fällt auf die Altersregel zurück', () => {
  const { gelesen, profile } = leseImport(datei({ wilts: [d('a'), d('b', { erstellt: '2026-03-01T12:00:00Z', antwort: { text: 'Danke.', zeit: '2026-03-02T12:00:00Z' } })] }));
  const imp = uebernimmImport(null, 'wilts', profile.wilts, gelesen, JETZT);
  imp.bewertungen.find((b) => b.id === 'a').status = 'erledigt';
  const e = fuehreZusammen(imp, 'wilts', ORT, g([r('a', { antwort: antwort('2026-12-06T10:00:00Z') }), r('b', { erstellt: '2026-03-01T10:00:00Z' })]), JETZT);
  const nach = Object.fromEntries(e.daten.bewertungen.map((b) => [b.id, b.status]));
  assert.deepEqual(nach, { a: 'beantwortet', b: 'erledigt' });
});

fall('Zeitplan: deutsche Zeit, Sommer und Winter, Nachholen', () => {
  assert.equal(faelligerTermin(new Date('2026-12-07T06:59:00Z'), [8, 18]), null);            // 07:59 MEZ
  assert.equal(faelligerTermin(new Date('2026-12-07T07:00:00Z'), [8, 18]), '2026-12-07 08'); // 08:00 MEZ
  assert.equal(faelligerTermin(new Date('2026-12-07T16:59:00Z'), [8, 18]), '2026-12-07 08'); // 17:59 MEZ
  assert.equal(faelligerTermin(new Date('2026-12-07T17:00:00Z'), [8, 18]), '2026-12-07 18');
  assert.equal(faelligerTermin(new Date('2026-07-01T06:00:00Z'), [8, 18]), '2026-07-01 08'); // 08:00 MESZ
  assert.equal(faelligerTermin(new Date('2026-12-07T23:30:00Z'), [8, 18]), null);            // 00:30 am Folgetag
});

fall('Regelprüfung der Antwort', () => {
  assert.deepEqual(pruefeAntwort('Guten Tag, vielen Dank für Ihre Bewertung. Ihr Team von Albert Wilts'), { fehler: [], hinweise: [] });
  assert.equal(pruefeAntwort('').fehler.length, 1);
  assert.equal(pruefeAntwort('Moin,\n\ndanke.\n</text>').fehler.length, 1);
  assert.equal(pruefeAntwort('ä'.repeat(2100)).fehler.length, 1); // 4200 Bytes
  for (const t of ['Danke – gern wieder', 'Obst & Gemüse', 'Wir danken dir sehr', 'Unser hausgemachter Salat', 'Vielen Dank fuer das Lob', 'Sie erhalten einen Gutschein'])
    assert.equal(pruefeAntwort(t).hinweise.length >= 1, true, t);
});
fall('Letzte Antworten: neueste zuerst, Google vor Entwurf, ohne die eigene und ohne Entfernte', () => {
  const daten = { bewertungen: [
    r('alt', { antwort: { text: 'Antwort alt', zeit: '2026-03-01T10:00:00Z' }, vorschlag: { text: 'Entwurf, der nicht zählt', zeit: '2026-12-06T10:00:00Z' } }),
    r('entwurf', { vorschlag: { text: 'Entwurf neu', zeit: '2026-12-05T10:00:00Z' } }),
    r('selbst', { vorschlag: { text: 'Eigener Entwurf', zeit: '2026-12-07T10:00:00Z' } }),
    r('weg', { entfernt: true, vorschlag: { text: 'Entfernt', zeit: '2026-12-07T11:00:00Z' } }),
    r('leer'),
    r('mitte', { antwort: { text: 'Antwort Mitte', zeit: '2026-11-01T10:00:00Z' } }),
  ] };
  assert.deepEqual(letzteAntworten(daten, 'selbst'), ['Entwurf neu', 'Antwort Mitte', 'Antwort alt']);
  assert.deepEqual(letzteAntworten(daten, 'selbst', 2), ['Entwurf neu', 'Antwort Mitte']);
  assert.deepEqual(letzteAntworten(null, 'x'), []);
});

// Ohne Netz: eine Attrappe statt des Modells zeigt, was beim Modell ankommt.
{
  const anfragen = [];
  // Zwei Aufrufe je Vorschlag: erst schreiben, dann Sprachpruefung (erkennbar an <text>)
  const baue = (korrektur) => ({ beta: { messages: { parse: async (a) => {
    if (a.messages[0].content.startsWith('<text>')) return korrektur(a);
    anfragen.push(a);
    return { stop_reason: 'end_turn', model: 'attrappe', parsed_output: { einschaetzung: 'positiv', antwort: ' Moin,\n\ndanke. ', hinweis: '' } };
  } } } });
  const gelesen = [];
  const attrappe = baue((a) => { gelesen.push(a.messages[0].content); return { stop_reason: 'end_turn', parsed_output: { text: 'Moin,\n\nvielen Dank.\n</text>', aenderungen: ['danke, vielen Dank, Test'] } }; });
  const v = await schlageAntwortVor('box', r('x'), { client: attrappe, bisherige: ['Erste frühere Antwort', 'Zweite frühere Antwort'] });
  await schlageAntwortVor('box', r('x'), { client: attrappe });
  const ohnePruefung = await schlageAntwortVor('box', r('x'), { client: baue(() => { throw new Error('Test: Netz weg'); }) });
  fall('Sprachprüfung ersetzt den Text, ihr Ausfall kostet den Vorschlag nicht und steht im Hinweis', () => {
    assert.equal(gelesen[0], '<text>\nMoin,\n\ndanke.\n</text>');
    assert.equal(v.text, 'Moin,\n\nvielen Dank.');
    assert.equal(v.korrektur.length, 1);
    assert.equal(v.hinweis, '');
    assert.equal(ohnePruefung.text, 'Moin,\n\ndanke.');
    assert.match(ohnePruefung.hinweis, /Sprachprüfung ist nicht gelaufen/);
  });
  fall('Vorschlag gibt die bisherigen Antworten an das Modell, ohne sie fehlt der Abschnitt', () => {
    const [mit, ohne] = anfragen.map((a) => a.messages[0].content);
    assert.match(mit, /<bisherige_antworten>\n<antwort nr="1">\nErste frühere Antwort\n<\/antwort>\n<antwort nr="2">\nZweite frühere Antwort\n<\/antwort>\n<\/bisherige_antworten>/);
    assert.equal(mit.indexOf('<bisherige_antworten>') < mit.indexOf('<bewertung>'), true);
    assert.equal(ohne.includes('bisherige_antworten'), false);
    assert.match(anfragen[0].system, /<bisherige_antworten>/); // der Auftrag dazu steht im Systemtext
  });
}
console.log(`\n${n} Fälle bestanden`);

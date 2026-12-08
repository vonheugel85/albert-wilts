// Abgleichslogik, Zeitplan und Regelpruefung der Google-Bewertungen, ohne Netz und ohne Modell.
// Aufruf: node test/bewertungen.mjs   (legt nichts im echten Datenordner ab)
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';

process.env.DATA_DIR = mkdtempSync(join(tmpdir(), 'aw-bewertungen-'));
const { fuehreZusammen, faelligerTermin } = await import('../lib/bewertungen.mjs');
const { pruefeAntwort } = await import('../lib/antwort.mjs');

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
  assert.equal(pruefeAntwort('ä'.repeat(2100)).fehler.length, 1); // 4200 Bytes
  for (const t of ['Danke – gern wieder', 'Obst & Gemüse', 'Wir danken dir sehr', 'Unser hausgemachter Salat', 'Vielen Dank fuer das Lob', 'Sie erhalten einen Gutschein'])
    assert.equal(pruefeAntwort(t).hinweise.length >= 1, true, t);
});
console.log(`\n${n} Fälle bestanden`);

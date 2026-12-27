// Auswahl und Schutz des taeglichen Abgleichs der Bewertungen mit der Website, ohne Netz.
// Aufruf: node test/website-bewertungen.mjs   (legt nichts im echten Datenordner ab)
import { mkdtempSync, mkdirSync, writeFileSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { mock } from 'node:test';

const DIR = mkdtempSync(join(tmpdir(), 'aw-website-'));
Object.assign(process.env, { DATA_DIR: DIR, GITHUB_TROCKEN: '1', BEWERTUNGEN_UHRZEITEN: '0', GOOGLE_CLIENT_ID: 'test', GOOGLE_CLIENT_SECRET: 'test', GOOGLE_REFRESH_TOKEN: 'test' });
const { websiteStand, kurzName, baueDatei, pruefeDatei, stelleOnline } = await import('../lib/website-bewertungen.mjs');
const { setzeWebsite, ladeProfil, starteZeitplan } = await import('../lib/bewertungen.mjs');

const b = (id, extra = {}) => ({ id, name: `x/${id}`, autor: 'Erika Petersen', sterne: 5, text: 'Alles frisch und sehr freundlich.', erstellt: '2026-12-01T10:00:00Z', geaendert: '2026-12-01T10:00:00Z', status: 'offen', ...extra });
const zeigt = (extra) => websiteStand(b('a', extra)).zeigen;
let n = 0;
const fall = async (name, fn) => { await fn(); n++; console.log('ok  ', name); };

await fall('Regel: nur fünf Sterne mit eigenem Text', () => {
  assert.equal(zeigt(), true);
  for (const x of [{ sterne: 4 }, { text: '' }, { text: '\n\n(Translated by Google)\nAll fresh and friendly.' }, { entfernt: true }, { text: 'Alles gut.' }]) assert.equal(zeigt(x), false, JSON.stringify(x));
  assert.equal(zeigt({ erstellt: '2025-01-01T10:00:00Z', geaendert: '2025-01-01T10:00:00Z' }), false); // vor der Handauswahl
});
await fall('Regel: Herkunft, Herstellung und Links werden zurückgestellt', () => {
  for (const t of ['Tolles Fleisch aus der Region.', 'Fleisch aus hiesigen Raum, super.', 'Toller Hofladen, gern wieder.', 'Der Salat ist hausgemacht, lecker.', 'Alles bio und sehr frisch.', 'Mehr dazu auf www.beispiel.de']) {
    const s = websiteStand(b('a', { text: t }));
    assert.equal(s.zeigen, false, t);
    assert.match(s.grund, /zurückgestellt/);
    assert.equal(t.includes(s.wartet) && s.wartet.length > 2, true, `${t}: ${s.wartet}`);
  }
});
await fall('Namen: Vorname plus Initiale', () => {
  assert.deepEqual(['Erik Gülle', 'tobias klinkowski', 'Eike Tobias Hoffmann', 'Nina', 'Der Hesse', 'A. Bhan', ' '].map(kurzName), ['Erik G.', 'Tobias K.', 'Eike H.', 'Nina', 'Der Hesse', 'A. B.', 'Anonym']);
});
const d = (liste, extra = {}) => ({ standort: 'x', durchschnitt: 4.800000190734863, anzahl: 19, abgerufen: '2026-12-27T07:00:00Z', bewertungen: liste, ...extra });
await fall('Datei: Schnitt gerundet, neueste zuerst, ohne Übersetzung und ohne vollen Namen', () => {
  const j = baueDatei({ box: d([b('a', { erstellt: '2026-11-01T10:00:00Z' }), b('c', { text: 'Sehr\nschön hier.\n\n(Translated by Google)\nVery nice.' })]) }).box;
  assert.deepEqual([j.rating, j.count, j.stand], [4.8, 19, '2026-12-27']);
  assert.deepEqual(j.bewertungen[0], { text: 'Sehr schön hier.', name: 'Erika P.', rating: 5, datum: '2026-12-01' });
  assert.equal(JSON.stringify(j).includes('Petersen'), false);
});
await fall('Schutz: unvollständiger Abruf wird nicht veröffentlicht', () => {
  const gut = baueDatei({ wilts: d([b('a')], { anzahl: 154 }), box: d([b('a')]) });
  pruefeDatei(gut, gut);
  assert.throws(() => pruefeDatei({ ...gut, wilts: { ...gut.wilts, count: 50 } }, gut), /fällt von 154 auf 50/);
  assert.throws(() => pruefeDatei({ ...gut, box: { ...gut.box, rating: NaN } }, gut), /Schnitt oder Anzahl/);
  assert.throws(() => pruefeDatei({ ...gut, box: { ...gut.box, bewertungen: [] } }, gut), /keine Bewertung/);
});
await fall('Lauf: schreibt nur bei Änderung, Ausblenden von Hand gilt bis der Text sich ändert', async () => {
  mkdirSync(join(DIR, 'bewertungen'), { recursive: true });
  const lege = (p, x) => writeFileSync(join(DIR, 'bewertungen', `${p}.json`), JSON.stringify({ profil: p, ...x }));
  lege('wilts', d([b('a'), b('b', { autor: 'Ole Ennen' })], { anzahl: 160, durchschnitt: 4.5 })); lege('box', d([b('a')], { anzahl: 20 }));
  const geschrieben = () => readdirSync(join(DIR, 'trocken')).length;
  assert.match(await stelleOnline(), /Albert Wilts 4,5 bei 160, Wilts Box 4,8 bei 20/);
  assert.match(await stelleOnline(), /nichts zu tun/);
  assert.equal(geschrieben(), 1);
  setzeWebsite('wilts', 'b', false);
  await stelleOnline();
  assert.equal(geschrieben(), 2);
  const x = ladeProfil('wilts').bewertungen.find((y) => y.id === 'b');
  assert.equal(websiteStand(x).zeigen, false);
  assert.equal(websiteStand({ ...x, text: 'Neuer Text, alles bestens.' }).zeigen, true);
  assert.throws(() => setzeWebsite('wilts', 'fehlt', true), /nicht gefunden/);
});
await fall('Portalseite: Knopf passend zum Stand, nichts bei Bewertungen, die nicht infrage kommen', async () => {
  const { bewertungenSeite } = await import('../lib/seiten-bewertungen.mjs');
  writeFileSync(join(DIR, 'bewertungen', 'wilts.json'), JSON.stringify({ profil: 'wilts', ...d([b('ja'), b('halt', { text: 'Toller Hofladen, gern wieder.' }), b('vier', { sterne: 4 })]) }));
  const seite = bewertungenSeite({ abgleich: {}, uhrzeiten: [8, 18], publicUrl: 'http://localhost' });
  assert.match(seite, /bewertungen\/wilts\/ja\/ausblenden/);
  assert.match(seite, /bewertungen\/wilts\/halt\/zeigen/);
  assert.doesNotMatch(seite, /wilts\/vier\/(zeigen|ausblenden)/);
  // Offenes steht vor jedem zugeklappten Bereich, sonst findet es niemand
  assert.equal(seite.indexOf('wilts/halt/zeigen') < seite.indexOf('<details'), true);
  assert.match(seite, /Im Text steht „Hofladen“/);
  setzeWebsite('wilts', 'halt', false);
  assert.doesNotMatch(bewertungenSeite({ abgleich: {}, uhrzeiten: [8], publicUrl: 'x' }), /Im Text steht/);
});
// Ohne zugeordnete Standorte holt der Abruf nichts, der Zeitplan laeuft trotzdem durch
await fall('Zeitplan: einmal am Tag nach dem Abruf, nach einem Fehler beim nächsten Termin erneut', async () => {
  mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  const still = mock.method(console, 'error', () => {});
  const ruhe = async () => { for (let i = 0; i < 20; i++) await new Promise((ok) => setImmediate(ok)); };
  let laeufe = 0, kaputt = true;
  starteZeitplan(async () => { laeufe++; if (kaputt) throw new Error('Test: GitHub weg'); });
  mock.timers.tick(20_000); await ruhe();
  const plan = join(DIR, 'bewertungen', 'zeitplan.json');
  const lies = () => JSON.parse(readFileSync(plan, 'utf8'));
  assert.equal(laeufe, 1);
  assert.equal(lies().website, undefined); // Fehler: Tag nicht abgehakt
  kaputt = false;
  writeFileSync(plan, JSON.stringify({ ...lies(), termin: 'früherer Termin' }));
  mock.timers.tick(60_000); await ruhe();
  assert.equal(laeufe, 2);
  assert.match(lies().website, /^\d{4}-\d{2}-\d{2}$/);
  writeFileSync(plan, JSON.stringify({ ...lies(), termin: 'früherer Termin' })); // zweiter Termin am selben Tag
  mock.timers.tick(60_000); await ruhe();
  assert.equal(laeufe, 2);
  still.mock.restore(); mock.timers.reset();
});
console.log(`\n${n} Fälle bestanden`);

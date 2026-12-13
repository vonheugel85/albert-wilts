// Social-Media-Grafiken aus einer freigegebenen Woche: Karussell (1080x1350, Instagram-Feed)
// und eine Story-Grafik (1080x1920, Instagram-Story und Facebook).
//
// Vorlage sind die von Hand in Claude Design gebauten Grafiken zum Weihnachtsverkauf
// (27.11.2026). Gerendert wird ohne Browser: satori baut aus dem Elementbaum ein SVG,
// resvg macht daraus PNG. Schriften und Bilder liegen in oeffentlich/social/.
//
// Inhalt nur aus den geprueften Wochendaten, nur Angebote mit Ort "laden" (die Grafik wirbt
// fuer den Ladenverkauf am Freitag). Preise werden unveraendert uebernommen.
//
// Aufteilung des Karussells:
//   1. Titel: Foto, Ueberschrift, Freitag, Mittagsgericht
//   2. bis n. Angebote mit Preis (ohne Kartoffeln), danach die vorraetigen ohne Preis
//   letzte: Kartoffeln (falls vorhanden), Oeffnungszeit, Adresse, Website und Newsletter
// Die Seiten werden nach geschaetzter Hoehe gefuellt, nicht nach fester Anzahl.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { crc32 } from 'node:zlib';
import satori from 'satori';
import { Resvg } from '@resvg/resvg-js';
import { vorbestellungLaeuft, VORBESTELLUNG } from './weihnachten.mjs';

const ORDNER = new URL('../oeffentlich/social/', import.meta.url);
const datei = (n) => readFileSync(new URL(n, ORDNER));
const datenUri = (n, typ) => `data:${typ};base64,${datei(n).toString('base64')}`;

let _fonts;
function fonts() {
  _fonts ??= [
    { name: 'Caladea', data: datei('caladea-latin-400-normal.woff'), weight: 400, style: 'normal' },
    { name: 'Caladea', data: datei('caladea-latin-700-normal.woff'), weight: 700, style: 'normal' },
    { name: 'Arimo', data: datei('arimo-latin-400-normal.woff'), weight: 400, style: 'normal' },
    { name: 'Arimo', data: datei('arimo-latin-700-normal.woff'), weight: 700, style: 'normal' },
  ];
  return _fonts;
}
let _bilder;
function bilder() {
  _bilder ??= {
    wortmarke: datenUri('wortmarke-weiss.svg', 'image/svg+xml'),
    fotoTitel: datenUri('foto-titel.jpg', 'image/jpeg'),
    fotoStory: datenUri('foto-story.jpg', 'image/jpeg'),
    // Dieselbe Illustration wie auf /weihnachtsverkauf, dort als webp. Hier als PNG mit
    // Transparenz in Anzeigegroesse (390x500): resvg liest kein webp, und ein groesseres
    // Bild braechte nichts, weil die Grafik mit 1080 px Breite ausgegeben wird.
    hirsch: datenUri('hirsch.png', 'image/png'),
  };
  return _bilder;
}

const F = {
  orange: '#EF7F1A',
  preis: '#C9650C',
  gruen: '#4E7346',
  gruenDunkel: '#3B5534',
  schrift: '#3D5A36',
  text: '#222222',
  linie: '#E3E3E3',
};
const SERIF = 'Caladea';
const SANS = 'Arimo';
const RAND = 72;

// ── Elementbaum ohne JSX ──
function h(style, ...kinder) {
  const children = kinder.flat().filter((k) => k !== null && k !== undefined && k !== false);
  return { type: 'div', props: { style: { display: 'flex', flexDirection: 'column', ...style }, children } };
}
const t = (style, text) => ({ type: 'div', props: { style: { display: 'flex', ...style }, children: text } });
const img = (src, width, height, style = {}) => ({ type: 'img', props: { src, width, height, style } });

// ── Texte aus den Daten ──
const MONATE = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
const TAGE = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];

/** Der Ladentag der Woche: der Freitag im Zeitraum, sonst das Enddatum. */
export function ladentag(zeitraum) {
  const tage = [];
  for (let d = new Date(`${zeitraum.von}T12:00:00Z`); d <= new Date(`${zeitraum.bis}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + 1)) tage.push(new Date(d));
  const tag = tage.find((d) => d.getUTCDay() === 5) ?? new Date(`${zeitraum.bis}T12:00:00Z`);
  return `${TAGE[tag.getUTCDay()]}, ${tag.getUTCDate()}. ${MONATE[tag.getUTCMonth()]}`;
}

/** "pro kg" -> "1 kg", "pro Stück" -> "Stück", "je 4 kg" -> "4 kg". */
export function einheitKurz(e = '') {
  const s = e.trim();
  if (/^pro kg$/i.test(s)) return '1 kg';
  if (/^pro\s+/i.test(s)) return s.replace(/^pro\s+/i, '');
  if (/^je\s+/i.test(s)) return s.replace(/^je\s+/i, '');
  return s;
}
const ohnePunkt = (s = '') => s.trim().replace(/\.$/, '');
const hatPreis = (a) => /\d/.test(a.preis ?? '');
const istKartoffel = (a) => /kartoffel/i.test(`${a.kategorie} ${a.titel}`);

// Grobe Hoehenschaetzung fuer die Seitenaufteilung (Zeichen pro Zeile aus der Schriftgroesse).
function zeilen(text, px, breite, faktor) {
  if (!text) return 0;
  const proZeile = Math.floor(breite / (px * faktor));
  let n = 1, laenge = 0;
  for (const wort of text.split(/\s+/)) {
    if (laenge && laenge + 1 + wort.length > proZeile) { n++; laenge = wort.length; } else laenge += (laenge ? 1 : 0) + wort.length;
  }
  return n;
}
const BREITE = 1080 - 2 * RAND;
function hoehe(a) {
  const textBreite = hatPreis(a) ? BREITE - 230 : BREITE;
  return 56 + zeilen(a.titel, 44, textBreite, 0.5) * 50 + zeilen(ohnePunkt(a.beschreibung), 31, textBreite, 0.5) * 44;
}

// ── Bausteine ──
const kopf = (tag) =>
  h({ height: 160, flexShrink: 0, backgroundColor: F.orange, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: `0 ${RAND}px` },
    t({ fontFamily: SERIF, fontWeight: 700, fontSize: 46, color: '#fff' }, tag),
    img(bilder().wortmarke, 340, 84));

// Alle Karussellseiten teilen dieselbe Fusszone: orange Linie ab y=1090, 3 px stark, darunter
// 257 px Flaeche. Nebeneinander im Karussell laufen Linie und Flaeche so ohne Versatz durch.
// Die Bereiche darueber haben feste Hoehen (flexShrink 0), damit nichts die Fusszone verschiebt.
const FUSS_Y = 1090;
const INHALT_H = FUSS_Y - 160; // unter dem orangen Kopf
const fuss = (farbe, ...kinder) =>
  h({ position: 'absolute', left: 0, top: FUSS_Y, width: 1080, height: 1350 - FUSS_Y, backgroundColor: farbe, borderTop: `3px solid ${F.orange}`, padding: `28px ${RAND}px 0` }, ...kinder);

const fussWischen = (text) =>
  fuss(F.gruenDunkel,
    h({ width: 1080 - 2 * RAND, flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
      h({}, ...text.split('\n').map((z) => t({ fontFamily: SERIF, fontWeight: 700, fontSize: 46, lineHeight: 1.22, color: '#fff' }, z))),
      t({ fontFamily: SERIF, fontWeight: 700, fontSize: 110, lineHeight: 1, color: F.orange, marginTop: -6 }, '›')));

const seite = (hintergrund, ...kinder) =>
  h({ width: 1080, height: 1350, backgroundColor: hintergrund, position: 'relative' }, ...kinder);

const ueberschrift = (text) =>
  h({ borderBottom: `3px solid ${F.orange}`, paddingBottom: 14, marginBottom: 6 },
    t({ fontFamily: SERIF, fontWeight: 700, fontSize: 44, color: F.schrift }, text));

function zeile(a, letzte) {
  const preis = hatPreis(a)
    ? h({ alignItems: 'flex-end', marginLeft: 24, flexShrink: 0 },
        t({ fontFamily: SANS, fontSize: 32, color: F.text }, einheitKurz(a.einheit)),
        t({ fontFamily: SERIF, fontWeight: 700, fontSize: 64, lineHeight: 1.05, color: F.preis }, a.preis))
    : /vorrätig/i.test(a.beschreibung ?? '')
      ? null
      : h({ alignItems: 'flex-end', marginLeft: 24, flexShrink: 0 },
          t({ fontFamily: SANS, fontSize: 30, color: F.gruen }, 'vorrätig'));
  return h({ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: '24px 0', borderBottom: letzte ? 'none' : `1.5px solid ${F.linie}` },
    h({ flexShrink: 1 },
      t({ fontFamily: SERIF, fontWeight: 700, fontSize: 44, lineHeight: 1.15, color: F.schrift }, a.titel),
      a.beschreibung ? t({ fontFamily: SANS, fontSize: 31, lineHeight: 1.4, color: F.text, marginTop: 4 }, ohnePunkt(a.beschreibung)) : null),
    preis);
}

const kontakt = () => [
  t({ fontFamily: SERIF, fontWeight: 700, fontSize: 44, color: F.schrift, marginBottom: 14 }, 'So erreichen Sie uns'),
  t({ fontFamily: SERIF, fontWeight: 700, fontSize: 52, lineHeight: 1.15, color: F.schrift }, 'Freitag 8 bis 18 Uhr'),
  t({ fontFamily: SERIF, fontWeight: 700, fontSize: 52, lineHeight: 1.15, color: F.schrift }, 'durchgehend geöffnet'),
  t({ fontFamily: SANS, fontSize: 36, color: F.text, marginTop: 14 }, 'Hansestraße 4, 26529 Upgant-Schott'),
];

// ── Seiten ──
function titelSeite(woche, titel) {
  const m = woche.mittagsgericht;
  return seite(F.gruenDunkel,
    h({ height: 660, flexShrink: 0, position: 'relative' },
      img(bilder().fotoTitel, 1080, 660, { position: 'absolute', top: 0, left: 0 }),
      h({ position: 'absolute', top: 0, left: 0, width: 1080, height: 660, backgroundImage: 'linear-gradient(180deg, rgba(20,24,18,0.35) 0%, rgba(20,24,18,0.25) 45%, rgba(20,24,18,0.6) 100%)' }),
      img(bilder().wortmarke, 600, 148, { position: 'absolute', top: 92, left: RAND }),
      h({ position: 'absolute', left: RAND, right: RAND, bottom: 44 },
        t({ fontFamily: SERIF, fontWeight: 700, fontSize: 84, lineHeight: 1.0, color: '#fff' }, titel))),
    h({ height: 160, flexShrink: 0, backgroundColor: F.orange, justifyContent: 'center', padding: `0 ${RAND}px` },
      t({ fontFamily: SERIF, fontWeight: 700, fontSize: 46, color: '#fff' }, ladentag(woche.zeitraum))),
    m
      ? h({ height: FUSS_Y - 660 - 160, flexShrink: 0, backgroundColor: F.gruen, justifyContent: 'center', padding: `0 ${RAND}px` },
          t({ fontFamily: SANS, fontSize: 34, color: '#fff' }, 'Mittagsgericht'),
          t({ fontFamily: SERIF, fontWeight: 700, fontSize: 54, lineHeight: 1.2, color: '#fff', marginTop: 6 }, m.titel),
          h({ flexDirection: 'row', alignItems: 'baseline', marginTop: 4 },
            t({ fontFamily: SANS, fontSize: 36, color: '#fff', marginRight: 26 }, einheitKurz(m.einheit)),
            t({ fontFamily: SERIF, fontWeight: 700, fontSize: 82, color: F.orange }, m.preis)))
      : null,
    fussWischen('Weiter wischen für\nalle Angebote'));
}

function angebotsSeite(tag, abschnitte, weiter) {
  const inhalt = [];
  for (const ab of abschnitte) {
    if (ab.titel) inhalt.push(h({ marginTop: inhalt.length ? 30 : 0 }, ueberschrift(ab.titel)));
    ab.angebote.forEach((a, i) => inhalt.push(zeile(a, i === ab.angebote.length - 1)));
  }
  return seite('#fff',
    kopf(tag),
    h({ height: INHALT_H, flexShrink: 0, justifyContent: 'center', padding: `24px ${RAND}px`, overflow: 'hidden' }, ...inhalt),
    fussWischen(weiter));
}

// `weiter` steht nur, wenn noch eine Seite folgt (zurzeit die Weihnachtsseite). Ohne den
// Hinweis endet das Karussell hier fuer den Leser, und die letzte Seite sieht niemand.
function schlussSeite(tag, kartoffeln, weiter = false) {
  return seite('#fff',
    kopf(tag),
    h({ height: INHALT_H, flexShrink: 0, justifyContent: 'center', padding: `0 ${RAND}px`, overflow: 'hidden' },
      kartoffeln.length ? h({ marginBottom: 70 }, ueberschrift('Kartoffel-Angebote'), ...kartoffeln.map((a, i) => zeile(a, i === kartoffeln.length - 1))) : null,
      ...kontakt()),
    fuss('#fff',
      h({ width: 1080 - 2 * RAND, flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
        h({ flexShrink: 1 },
          h({ flexDirection: 'row', alignItems: 'baseline' },
            t({ fontFamily: SANS, fontSize: 34, color: F.text, marginRight: 12 }, 'Alle Angebote auch auf'),
            t({ fontFamily: SERIF, fontWeight: 700, fontSize: 52, color: F.schrift }, 'albert-wilts.de')),
          t({ fontFamily: SANS, fontSize: 32, lineHeight: 1.4, color: F.text, marginTop: 8 }, 'Newsletter anmelden und die Angebote jede Woche'),
          t({ fontFamily: SANS, fontSize: 32, lineHeight: 1.4, color: F.text }, 'direkt per E-Mail erhalten')),
        weiter
          ? h({ flexShrink: 0, alignItems: 'flex-end', marginLeft: 20 },
              t({ fontFamily: SANS, fontSize: 30, color: F.text }, 'Weihnachten'),
              t({ fontFamily: SERIF, fontWeight: 700, fontSize: 92, lineHeight: 1, color: F.orange }, '›'))
          : null)));
}

// Letzte Seite, solange die Vorbestellung laeuft (siehe weihnachten.mjs). Sie kommt hinter
// die Schlussseite, weil Manuel die Werbung am Ende des Karussells wollte (13.12.2026) und
// die Schlussseite mit Kartoffeln und Kontakt schon voll ist.
//
// Grund ist das Flyer-Creme #F7F4E5 der Weihnachtsseite (dort als `.wv-hero`), nicht Weiss
// und nicht Gruen. Zwei Gruende: Der Hirsch steht damit frei, so wie auf der Website, und
// die Seite setzt sich trotzdem von den weissen Angebotsseiten ab. Auf gruenem Grund ginge
// die Strichzeichnung unter, ein weisser Kasten um sie herum sah nach Aufkleber aus
// (Manuel, 13.12.2026).
//
// Der Hirsch steht rechts in seiner eigenen Groesse und wird nicht skaliert. Termine stehen
// als Paare (was / wann), damit niemand den Bestellschluss mit dem Abholtag verwechselt:
// genau das war im Laden schon passiert.
const CREME = '#F7F4E5';
const CREME_LINIE = '#E8E2CB';

function weihnachtsSeite(tag) {
  const v = VORBESTELLUNG;
  const termin = (x) => h({ marginBottom: 30 },
    t({ fontFamily: SANS, fontSize: 30, color: '#6B6B5E' }, x.was),
    t({ fontFamily: SERIF, fontWeight: 700, fontSize: 44, lineHeight: 1.2, color: F.schrift }, x.wann),
    t({ fontFamily: SERIF, fontWeight: 700, fontSize: 44, lineHeight: 1.2, color: F.preis }, x.zusatz));
  return seite(CREME,
    kopf(tag),
    h({ height: INHALT_H, flexShrink: 0, justifyContent: 'center', padding: `0 ${RAND}px`, overflow: 'hidden' },
      // Ueberschrift ueber die volle Breite, nicht neben dem Bild: bei 62 px lief
      // "Weihnachtsvorbestellung" sonst unter den Hirsch.
      h({ borderBottom: `3px solid ${F.orange}`, paddingBottom: 16, marginBottom: 36, flexShrink: 0 },
        t({ fontFamily: SERIF, fontWeight: 700, fontSize: 62, lineHeight: 1.05, color: F.schrift }, v.ueberschrift)),
      // flex-start, sonst zieht satori die Bildspalte auf die volle Zeilenhoehe. Die 510 der
      // Textspalte sind gemessen: bei 470 brach "Mittwoch, 23. Dezember" um.
      h({ flexDirection: 'row', alignItems: 'flex-start' },
        h({ width: 510, flexShrink: 0, marginRight: 28 },
          t({ fontFamily: SANS, fontSize: 33, lineHeight: 1.45, color: F.text, marginBottom: 40 }, v.waren),
          termin(v.schluss),
          termin(v.abholung)),
        img(bilder().hirsch, 390, 500, { flexShrink: 0 }))),
    fuss(CREME,
      t({ fontFamily: SANS, fontSize: 32, color: '#6B6B5E' }, v.wege),
      h({ flexDirection: 'row', alignItems: 'baseline', marginTop: 6 },
        t({ fontFamily: SERIF, fontWeight: 700, fontSize: 56, color: F.schrift, marginRight: 20 }, v.telefon),
        t({ fontFamily: SANS, fontSize: 32, color: '#6B6B5E' }, 'oder albert-wilts.de'))));
}

// Facebook zeigt die Story im Feed nur mittig beschnitten: gemessen an einer Vorschau vom
// 06.12.2026 sichtbar y = 206 bis 1714 von 1920 (500 px breit, 698 px hoch). Deshalb endet
// der Text immer bei STORY_TEXT_ENDE, egal wie viele Angebote es sind; das Foto oben nimmt
// den Unterschied auf, sein oberer Rand darf in der Vorschau fehlen.
const STORY_TEXT_ENDE = 1690;

function storySeite(woche, titel, liste, hinweis) {
  const m = woche.mittagsgericht;
  return h({ width: 1080, height: 1920, backgroundColor: '#fff' },
    h({ flexGrow: 1, flexShrink: 1, position: 'relative', overflow: 'hidden' },
      img(bilder().fotoStory, 1080, 559, { position: 'absolute', top: 0, left: 0, width: 1080, height: '100%', objectFit: 'cover' }),
      h({ position: 'absolute', top: 0, left: 0, width: 1080, height: '100%', backgroundImage: 'linear-gradient(180deg, rgba(20,24,18,0) 45%, rgba(20,24,18,0.45) 100%)' }),
      img(bilder().wortmarke, 420, 104, { position: 'absolute', left: RAND, bottom: 40 })),
    h({ padding: `18px ${RAND}px 14px`, flexShrink: 0 },
      t({ fontFamily: SERIF, fontWeight: 700, fontSize: 84, lineHeight: 1.0, color: F.schrift }, titel)),
    // Oeffnungszeit steht mit im Datumsband (Manuel, 06.12.2026)
    h({ height: 96, backgroundColor: F.orange, justifyContent: 'center', padding: `0 ${RAND}px`, flexShrink: 0 },
      t({ fontFamily: SERIF, fontWeight: 700, fontSize: 50, color: '#fff' }, `${ladentag(woche.zeitraum)}, 8 bis 18 Uhr`)),
    m
      ? h({ backgroundColor: F.gruen, padding: `14px ${RAND}px 12px`, flexShrink: 0 },
          t({ fontFamily: SANS, fontSize: 34, color: '#fff' }, 'Mittagsgericht'),
          h({ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
            t({ fontFamily: SERIF, fontWeight: 700, fontSize: 48, lineHeight: 1.15, color: '#fff', flexShrink: 1, maxWidth: 600 }, m.titel),
            h({ flexDirection: 'row', alignItems: 'baseline', flexShrink: 0 },
              t({ fontFamily: SANS, fontSize: 34, color: '#fff', marginRight: 26 }, einheitKurz(m.einheit)),
              t({ fontFamily: SERIF, fontWeight: 700, fontSize: 72, color: F.orange }, m.preis))))
      : null,
    h({ padding: `4px ${RAND}px 0`, flexShrink: 0 },
      ...liste.map((a) =>
        h({ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', borderBottom: `1.5px solid ${F.linie}`, padding: '6px 0 2px' },
          t({ fontFamily: SERIF, fontWeight: 700, fontSize: 38, color: F.schrift, flexShrink: 1 }, a.titel),
          h({ flexDirection: 'row', alignItems: 'baseline', flexShrink: 0 },
            t({ fontFamily: SANS, fontSize: 34, color: F.text, width: 170, justifyContent: 'flex-end' }, einheitKurz(a.einheit)),
            t({ fontFamily: SERIF, fontWeight: 700, fontSize: 56, color: F.preis, width: 210, justifyContent: 'flex-end' }, a.preis))))),
    // Kein Hintergrund bis zum Rand: Eine gruene Fusszone (Versuch 06.12.2026) schob Kontakt
    // und Oeffnungszeit aus der Facebook-Vorschau (Manuel, 06.12.2026).
    h({ padding: `16px ${RAND}px 0`, flexShrink: 0 },
      hinweis
        ? h({ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', marginBottom: 10 },
            t({ fontFamily: SERIF, fontWeight: 700, fontSize: 40, color: F.preis, marginRight: 10 }, `${hinweis.titel}:`),
            t({ fontFamily: SANS, fontSize: 34, color: F.text }, ohnePunkt(hinweis.beschreibung)))
        : null,
      t({ fontFamily: SANS, fontSize: 38, color: F.text }, 'Hansestraße 4, Upgant-Schott'),
      h({ flexDirection: 'row', alignItems: 'baseline', marginTop: 8 },
        t({ fontFamily: SANS, fontSize: 34, color: F.text, marginRight: 10 }, 'Alle Angebote auch auf'),
        t({ fontFamily: SERIF, fontWeight: 700, fontSize: 38, color: F.schrift }, 'albert-wilts.de'))),
    h({ height: 1920 - STORY_TEXT_ENDE, flexShrink: 0 }));
}

// ── Aufteilung ──
const PLATZ = INHALT_H - 48; // zwischen Kopf und Fusszone, abzueglich Innenabstand

function verteile(mitPreis, vorraetig) {
  const seiten = [];
  let seite = { abschnitte: [], hoehe: 0 };
  const neu = () => { if (seite.abschnitte.length) seiten.push(seite); seite = { abschnitte: [], hoehe: 0 }; };
  const lege = (a, abschnittTitel) => {
    const kopfHoehe = abschnittTitel && seite.abschnitte.at(-1)?.titel !== abschnittTitel ? 100 : 0;
    if (seite.hoehe + kopfHoehe + hoehe(a) > PLATZ) neu();
    let ab = seite.abschnitte.at(-1);
    if (!ab || ab.titel !== abschnittTitel) { ab = { titel: abschnittTitel, angebote: [] }; seite.abschnitte.push(ab); seite.hoehe += abschnittTitel ? 100 : 0; }
    ab.angebote.push(a);
    seite.hoehe += hoehe(a);
  };
  mitPreis.forEach((a) => lege(a, null));
  vorraetig.forEach((a) => lege(a, 'Außerdem frisch vorrätig'));
  neu();
  return seiten;
}

function weiterText(seite, istLetzte, kartoffeln) {
  if (istLetzte) return kartoffeln.length ? 'Weiter wischen:\nKartoffeln und Öffnungszeiten' : 'Weiter wischen:\nÖffnungszeiten und Anfahrt';
  const kategorien = [...new Set(seite.abschnitte.flatMap((ab) => ab.angebote.map((a) => a.kategorie)).filter((k) => k && k !== 'Jede Woche für Sie'))];
  if (!kategorien.length) return 'Weiter wischen:\nweitere Angebote';
  return `Weiter wischen:\n${kategorien.slice(0, 2).join(', ')}${kategorien.length > 2 ? ' und mehr' : ''}`;
}

// Ueberschrift der Titelseite und der Story: jede Woche gleich (Manuel, 29.11.2026)
export const TITEL = 'Frische Angebote im Ladenverkauf';

/** Plant Inhalt und Seiten ohne zu rendern (fuer Tests und die Vorschau im Backend). */
export function planeGrafiken(woche, { titel = TITEL, jetzt = new Date() } = {}) {
  const laden = woche.angebote.filter((a) => a.orte?.includes('laden'));
  const kartoffeln = laden.filter(istKartoffel);
  const mitPreis = laden.filter((a) => hatPreis(a) && !istKartoffel(a));
  const vorraetig = laden.filter((a) => !hatPreis(a) && !istKartoffel(a));
  const seiten = verteile(mitPreis, vorraetig);
  const weihnachten = vorbestellungLaeuft(jetzt);
  return { titel, kartoffeln, mitPreis, vorraetig, seiten, weihnachten, anzahl: seiten.length + 2 + (weihnachten ? 1 : 0) };
}

async function png(element, width, height) {
  const svg = await satori(element, { width, height, fonts: fonts() });
  return new Resvg(svg, { fitTo: { mode: 'width', value: width } }).render().asPng();
}

/**
 * Rendert Karussell und Story als PNG-Buffer.
 * @returns {Promise<{karussell: Buffer[], story: Buffer, plan: object}>}
 */
export async function erzeugeGrafiken(woche, optionen = {}) {
  const plan = planeGrafiken(woche, optionen);
  const tag = ladentag(woche.zeitraum);
  const elemente = [titelSeite(woche, plan.titel)];
  plan.seiten.forEach((s, i) => {
    const naechste = plan.seiten[i + 1];
    elemente.push(angebotsSeite(tag, s.abschnitte, weiterText(naechste ?? s, !naechste, plan.kartoffeln)));
  });
  elemente.push(schlussSeite(tag, plan.kartoffeln, plan.weihnachten));
  if (plan.weihnachten) elemente.push(weihnachtsSeite(tag));
  const karussell = [];
  for (const e of elemente) karussell.push(await png(e, 1080, 1350));

  // Story: Angebote mit Preis, solange Platz ist, dazu das erste vorraetige als Hinweiszeile
  const liste = plan.mitPreis.filter((a) => !a.dauerhaft).concat(plan.mitPreis.filter((a) => a.dauerhaft)).slice(0, 5);
  const story = await png(storySeite(woche, plan.titel, liste, plan.vorraetig[0]), 1080, 1920);
  return { karussell, story, plan };
}

// ── Zwischenspeicher und ZIP fuer das Backend ──
// Gerendert wird bei Bedarf und je Wochenstand einmal (Schluessel: Hash der Wochendaten).
// Die Weihnachtsseite haengt nicht an den Wochendaten, sondern am Stichtag, deshalb geht sie
// mit in den Schluessel: sonst liefe nach dem Bestellschluss die gespeicherte Fassung mit der
// Werbung weiter, ohne dass sich an der Woche etwas geaendert haette.
const cache = new Map();
export const stand = (woche, jetzt = new Date()) =>
  createHash('sha256').update(JSON.stringify(woche)).update(vorbestellungLaeuft(jetzt) ? '+wv' : '').digest('hex').slice(0, 16);

export async function grafikenZu(woche) {
  const schluessel = stand(woche);
  if (!cache.has(schluessel)) {
    cache.set(schluessel, erzeugeGrafiken(woche).catch((e) => { cache.delete(schluessel); throw e; }));
    while (cache.size > 6) cache.delete(cache.keys().next().value);
  }
  return { schluessel, ...(await cache.get(schluessel)) };
}

// DOS-Zeitstempel fuer ZIP. ZIP kennt keine Zeitzone, Entpacker lesen die Zeit als Ortszeit,
// deshalb Berliner Zeit (der Server laeuft in UTC). Ohne Stempel zeigen Finder und Co. 1980.
function dosZeit(jetzt) {
  const t = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Berlin', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric', hourCycle: 'h23' })
    .formatToParts(jetzt).map((x) => [x.type, Number(x.value)]));
  return { zeit: (t.hour << 11) | (t.minute << 5) | (t.second >> 1), datum: ((t.year - 1980) << 9) | (t.month << 5) | t.day };
}

/** ZIP ohne Kompression (PNG ist schon komprimiert). dateien: [{name, daten: Buffer}] */
export function zip(dateien, jetzt = new Date()) {
  const { zeit, datum } = dosZeit(jetzt);
  const lokal = [], zentral = [];
  let versatz = 0;
  for (const { name, daten } of dateien) {
    const n = Buffer.from(name, 'utf8');
    const crc = crc32(daten);
    const kopf = Buffer.alloc(30);
    kopf.writeUInt32LE(0x04034b50, 0); kopf.writeUInt16LE(20, 4); kopf.writeUInt16LE(0x0800, 6);
    kopf.writeUInt16LE(zeit, 10); kopf.writeUInt16LE(datum, 12);
    kopf.writeUInt32LE(crc, 14); kopf.writeUInt32LE(daten.length, 18); kopf.writeUInt32LE(daten.length, 22); kopf.writeUInt16LE(n.length, 26);
    const z = Buffer.alloc(46);
    z.writeUInt32LE(0x02014b50, 0); z.writeUInt16LE(20, 4); z.writeUInt16LE(20, 6); z.writeUInt16LE(0x0800, 8);
    z.writeUInt16LE(zeit, 12); z.writeUInt16LE(datum, 14);
    z.writeUInt32LE(crc, 16); z.writeUInt32LE(daten.length, 20); z.writeUInt32LE(daten.length, 24); z.writeUInt16LE(n.length, 28); z.writeUInt32LE(versatz, 42);
    lokal.push(kopf, n, daten); zentral.push(z, n);
    versatz += 30 + n.length + daten.length;
  }
  const zGroesse = zentral.reduce((s, b) => s + b.length, 0);
  const ende = Buffer.alloc(22);
  ende.writeUInt32LE(0x06054b50, 0); ende.writeUInt16LE(dateien.length, 8); ende.writeUInt16LE(dateien.length, 10);
  ende.writeUInt32LE(zGroesse, 12); ende.writeUInt32LE(versatz, 16);
  return Buffer.concat([...lokal, ...zentral, ende]);
}

// Taeglicher Blick auf die Angebotsseite: meldet, wenn sie leer zu laufen droht.
//
// Anlass (Manuel, 13.12.2026): Anke schickte das Blatt fuer den 15. bis 19. Dezember am 07.12.,
// das Backend meldete es am selben Tag zur Freigabe, die Freigabe blieb aber liegen. Als die
// Woche vom 8. bis 12.12. am Samstag ablief, stand /aktuelle-angebote ab Sonntag ohne ein
// einziges Angebot da. Gemerkt hat das niemand, weil nichts kaputt war: die Kette meldet sich
// nur, wenn ein Blatt eingeht oder eine Freigabe laeuft, nicht wenn nichts passiert.
//
// Geprueft werden drei Dinge, alle gegen die Quelle, nicht gegen den Entwurfsbestand:
//   leer         keine Woche mehr gueltig, die Seite zeigt "erscheinen in Kuerze"
//   laeuft_aus   die letzte Woche endet in hoechstens VORLAUF Tagen, keine Folgewoche
//   nicht_live   die Datei haette Angebote, die Website zeigt sie aber nicht (Deploy haengt)
// Liegt ein Entwurf zur Freigabe bereit, nennt die Meldung ihn samt Link. Das ist fast immer
// der Fall, denn genau dieser letzte Klick ist der einzige Schritt der Kette ohne Automatik.
//
// Gemeldet wird hoechstens einmal pro Tag und nur, wenn etwas nicht stimmt. Besteht die Lage
// fort, kommt die Meldung taeglich erneut: lieber eine Mail zu viel als eine leere Angebotsseite.
import { join } from 'node:path';
import { existsSync, readFileSync, writeFileSync, renameSync } from 'node:fs';
import { holeWochenDatei } from './github.mjs';
import { liesWochenDatei, heuteBerlin } from './wochen-datei.mjs';
import { alleEntwuerfe } from './speicher.mjs';
import { melde } from './melden.mjs';

const PUBLIC_URL = process.env.PUBLIC_URL ?? 'http://localhost:8080';
const SITE_URL = process.env.SITE_URL ?? 'https://albert-wilts.de';
const DATA = process.env.DATA_DIR ?? './data';
const MERKDATEI = join(DATA, 'waechter.json');

// Volle Stunde deutscher Zeit. 17 Uhr: frueh genug, um am selben Abend noch freizugeben.
const UHRZEIT = Number(process.env.WAECHTER_UHRZEIT ?? 17);
// Tage vor dem Ende der letzten Woche, ab denen gewarnt wird. 1 trifft Freitag und Samstag,
// bevor die Luecke am Sonntag aufgeht.
const VORLAUF = Number(process.env.WAECHTER_VORLAUF ?? 1);

// Entwuerfe in diesen Staenden warten auf einen Menschen. 'fehler' gehoert dazu: auch er
// bleibt liegen, bis jemand ihn ansieht.
const WARTET = new Set(['bereit', 'wartet', 'fehler']);

const lies = (p) => (existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : null);
function schreibe(p, daten) {
  writeFileSync(p + '.tmp', JSON.stringify(daten, null, 2));
  renameSync(p + '.tmp', p);
}

/** Ganze Tage zwischen zwei ISO-Datumsangaben. Beide sind UTC-Mitternacht, also exakt. */
export function tageBis(von, bis) {
  return Math.round((Date.parse(bis) - Date.parse(von)) / 86_400_000);
}

/**
 * Lage aus den Daten, ohne Netz und ohne Uhr: so bleibt sie testbar.
 * @param {object[]} wochen      Stand aus angebote-wochen.js
 * @param {object[]} entwuerfe   alle Entwuerfe des Backends
 * @param {string} heute         ISO-Datum (Europe/Berlin)
 * @param {{vorlauf?: number, seiteZeigtWoche?: boolean|null}} opt
 *        seiteZeigtWoche: true/false aus der Live-Pruefung, null wenn sie nicht lief
 */
export function lage(wochen, entwuerfe, heute, { vorlauf = VORLAUF, seiteZeigtWoche = null } = {}) {
  const gueltig = [...wochen]
    .filter((w) => w?.zeitraum?.bis >= heute)
    .sort((a, b) => a.zeitraum.von.localeCompare(b.zeitraum.von));
  const wartend = entwuerfe
    .filter((e) => WARTET.has(e.status) && (e.ergebnis?.woche?.zeitraum?.bis ?? '') >= heute)
    .sort((a, b) => a.freitag.localeCompare(b.freitag));

  if (!gueltig.length) return { art: 'leer', gueltig, wartend };
  // Die Datei ist in Ordnung, die Seite zeigt sie aber nicht: dann haengt der Deploy.
  if (seiteZeigtWoche === false) return { art: 'nicht_live', gueltig, wartend };
  const letzte = gueltig.at(-1);
  const tage = tageBis(heute, letzte.zeitraum.bis);
  if (tage <= vorlauf) return { art: 'laeuft_aus', tage, letzte, gueltig, wartend };
  return { art: 'ok', gueltig, wartend };
}

/** Meldungstext zur Lage, oder null, wenn nichts zu melden ist. */
export function meldungZu(l, heute) {
  if (l.art === 'ok') return null;
  const offen = l.wartend.length
    ? l.wartend
        .map((e) => {
          const label = e.ergebnis?.woche?.zeitraum?.label ?? `Woche mit Freitag ${e.freitag}`;
          const seit = e.verlauf?.at(-1)?.zeit ? ` (Stand ${e.verlauf.at(-1).zeit.slice(0, 10)}, Status ${e.status})` : '';
          return `  ${label}${seit}\n  ${PUBLIC_URL}/entwurf/${e.freitag}`;
        })
        .join('\n\n')
    : '  Kein Entwurf im Backend. Es ist also noch kein Angebotsblatt angekommen.';

  if (l.art === 'leer') {
    return {
      betreff: 'Angebotsseite ist leer',
      text: `Auf ${SITE_URL}/aktuelle-angebote/ steht heute (${heute}) keine gültige Woche mehr.\nBesucher sehen nur "Die neuen Angebote der Woche erscheinen in Kürze."\n\nZur Freigabe bereit:\n${offen}`,
    };
  }
  if (l.art === 'nicht_live') {
    const labels = l.gueltig.map((w) => w.zeitraum.label).join(', ');
    return {
      betreff: 'Angebotsseite zeigt die freigegebene Woche nicht',
      text: `In angebote-wochen.js steht: ${labels}.\nAuf ${SITE_URL}/aktuelle-angebote/ ist davon nichts zu finden.\n\nAlso hängt der Deploy oder der Build ist gescheitert. In Coolify nachsehen, Preflight prüfen.`,
    };
  }
  const wann = l.tage <= 0 ? 'heute' : l.tage === 1 ? 'morgen' : `in ${l.tage} Tagen`;
  return {
    betreff: `Angebote laufen ${wann} aus, keine Folgewoche freigegeben`,
    text: `Die letzte freigegebene Woche ist ${l.letzte.zeitraum.label}, sie endet ${wann}.\nDanach steht ${SITE_URL}/aktuelle-angebote/ leer, bis die nächste Woche freigegeben ist.\n\nZur Freigabe bereit:\n${offen}`,
  };
}

/** Prueft, ob die Website eine der gueltigen Wochen zeigt. null, wenn der Abruf scheitert. */
async function seiteZeigtWoche(gueltig) {
  if (!gueltig.length) return null;
  try {
    const r = await fetch(`${SITE_URL}/aktuelle-angebote/`, { headers: { 'Cache-Control': 'no-cache' } });
    if (!r.ok) return null;
    const html = await r.text();
    return gueltig.some((w) => html.includes(w.zeitraum.label));
  } catch {
    return null; // Netzfehler ist kein Befund, sonst meldet ein Aussetzer einen haengenden Deploy
  }
}

/** Einmal nachsehen und bei Bedarf melden. Gibt die Lage zurueck, fuer Log und Test. */
export async function sieNach({ melden = true } = {}) {
  const heute = heuteBerlin();
  const { inhalt } = await holeWochenDatei();
  const wochen = liesWochenDatei(inhalt);
  const entwuerfe = alleEntwuerfe();
  // Erst ohne Live-Pruefung rechnen: ist die Datei schon leer, braucht es den Abruf nicht.
  const vorab = lage(wochen, entwuerfe, heute);
  const l = vorab.art === 'leer' ? vorab : lage(wochen, entwuerfe, heute, { seiteZeigtWoche: await seiteZeigtWoche(vorab.gueltig) });
  const m = meldungZu(l, heute);
  if (m && melden) await melde(m.betreff, m.text);
  return l;
}

/** Faelliger Termin als "JJJJ-MM-TT", oder null vor der Uhrzeit. Muster: bewertungen.mjs. */
export function faelligerTag(jetzt = new Date(), uhrzeit = UHRZEIT) {
  const t = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' })
      .formatToParts(jetzt)
      .map((p) => [p.type, p.value]),
  );
  return Number(t.hour) >= uhrzeit ? `${t.year}-${t.month}-${t.day}` : null;
}

export function starteWaechter() {
  const pruefe = async () => {
    try {
      const tag = faelligerTag();
      if (!tag || lies(MERKDATEI)?.tag === tag) return;
      schreibe(MERKDATEI, { tag }); // vor dem Lauf: ein Fehler soll nicht jede Minute neu anlaufen
      const l = await sieNach();
      schreibe(MERKDATEI, { tag, art: l.art, zeit: new Date().toISOString() });
      console.log(`[waechter] ${tag}: ${l.art}`);
    } catch (e) {
      console.error('[waechter]', e);
    }
  };
  setTimeout(pruefe, 30_000);
  setInterval(pruefe, 60_000).unref();
  return { uhrzeit: UHRZEIT, vorlauf: VORLAUF };
}

// Lesen und Schreiben von site/src/data/angebote-wochen.js, der Datei, die das Backend pflegt.
//
// Format: JSON mit Schluesseln ohne Anfuehrungszeichen. Grund ist der Preflight
// (site/scripts/preflight.mjs): er erkennt Textfelder nur als `titel: "..."`, bei `"titel": "..."`
// wuerde er die Titel nicht mehr pruefen. Eingelesen wird ohne eval: jeder Schluessel steht am
// Zeilenanfang, er wird wieder in Anfuehrungszeichen gesetzt und das Ganze per JSON.parse gelesen.

export const PFAD = 'site/src/data/angebote-wochen.js';

const KOPF = `// Wochenangebote fuer /aktuelle-angebote. Diese Datei schreibt das Backend
// (backend.albert-wilts.de) bei jeder Freigabe neu. Von Hand aendern geht, die naechste
// Freigabe uebernimmt den Stand dann als Grundlage. Format und Regeln: backend/lib/wochen-datei.mjs,
// Feldbedeutungen: angebote.js.
`;

export function schreibeWochenDatei(wochen) {
  const json = JSON.stringify(wochen, null, 2).replace(/^(\s*)"([A-Za-z_][A-Za-z0-9_]*)":/gm, '$1$2:');
  return `${KOPF}\nexport const wochen = ${json};\n`;
}

export function liesWochenDatei(inhalt) {
  const start = inhalt.indexOf('export const wochen = ');
  if (start < 0) throw new Error(`${PFAD}: "export const wochen = " nicht gefunden`);
  const roh = inhalt.slice(start + 'export const wochen = '.length).replace(/;\s*$/, '');
  return JSON.parse(roh.replace(/^(\s*)([A-Za-z_][A-Za-z0-9_]*):/gm, '$1"$2":'));
}

/**
 * Neue Woche einsetzen und abgelaufene entfernen. Regel aus angebote.js: hoechstens zwei
 * Eintraege, laufende und naechste Woche. Eine Woche mit gleichem Zeitraum wird ersetzt.
 * @param {object[]} wochen  bisheriger Stand
 * @param {object} neu       freigegebene Woche
 * @param {string} heute     ISO-Datum (Europe/Berlin)
 */
export function setzeWocheEin(wochen, neu, heute) {
  const rest = wochen.filter((w) => w.zeitraum.bis >= heute && !(w.zeitraum.von === neu.zeitraum.von && w.zeitraum.bis === neu.zeitraum.bis));
  return [...rest, neu].sort((a, b) => a.zeitraum.von.localeCompare(b.zeitraum.von)).slice(-2);
}

/** Vorwoche fuer das Auslesen: die letzte Woche, die vor der neuen beginnt. */
export function vorwocheZu(wochen, freitag) {
  return [...wochen].filter((w) => w.zeitraum.von < freitag).sort((a, b) => a.zeitraum.von.localeCompare(b.zeitraum.von)).at(-1);
}

export function heuteBerlin() {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin' }).format(new Date());
}

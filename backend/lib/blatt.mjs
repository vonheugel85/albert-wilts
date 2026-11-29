// Ordnet ein Angebotsblatt zu, ohne Modell: Laden oder Wochenmarkt, und zu welcher Woche.
//
// Die Woche wird ueber ihren Freitag geschluesselt (ISO-Datum). Laden- und Wochenmarktblatt
// derselben Woche landen so im selben Entwurf, auch wenn sie in getrennten Mails kommen.
// Erkennung am Inhalt, nicht am Dateinamen: beide Blaetter heissen nach dem Freitag ("20.11.2026.docx").

const MONATE = ['januar', 'februar', 'märz', 'april', 'mai', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'dezember'];
const iso = (j, m, t) => `${j}-${String(m).padStart(2, '0')}-${String(t).padStart(2, '0')}`;

function freitagIn(von, bis) {
  for (let d = new Date(von + 'T12:00:00Z'); d <= new Date(bis + 'T12:00:00Z'); d = new Date(d.getTime() + 86400000)) {
    if (d.getUTCDay() === 5) return d.toISOString().slice(0, 10);
  }
  return null;
}

/**
 * @param {string} text  Text des Blatts (docxText)
 * @returns {{art: 'laden'|'markt', freitag: string, von?: string, bis?: string} | {art: null, grund: string}}
 */
export function erkenneBlatt(text) {
  const kopf = text.slice(0, 400);
  if (/Wochenmarkt\s+Angebote/i.test(kopf)) {
    const m = text.match(/(\d{1,2})\.(\d{1,2})\.(\d{4})\s*\S\s*(\d{1,2})\.(\d{1,2})\.(\d{4})/);
    if (!m) return { art: null, grund: 'Wochenmarktblatt ohne erkennbaren Zeitraum' };
    const von = iso(m[3], m[2], m[1]);
    const bis = iso(m[6], m[5], m[4]);
    const freitag = freitagIn(von, bis);
    if (!freitag) return { art: null, grund: `Zeitraum ${von} bis ${bis} enthält keinen Freitag` };
    return { art: 'markt', freitag, von, bis };
  }
  if (/Ladenangebote/i.test(kopf)) {
    const m = text.match(/Freitag,?\s*den\s*(\d{1,2})\.\s*(\S+)\s+(\d{4})/);
    const monat = m ? MONATE.indexOf(m[2].toLowerCase()) + 1 : 0;
    if (!m || monat < 1) return { art: null, grund: 'Ladenblatt ohne erkennbaren Freitag' };
    return { art: 'laden', freitag: iso(m[3], monat, m[1]) };
  }
  return { art: null, grund: 'Weder "Ladenangebote" noch "Wochenmarkt Angebote" im Kopf des Blatts' };
}

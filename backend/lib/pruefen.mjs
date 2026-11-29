// Prueft eine Angebotswoche gegen die Quelle und die Schreibregeln des Projekts (CLAUDE.md).
//
// Zwei Stufen:
//   fehler   blockiert die Freigabe. Die Woche geht so nicht online.
//   hinweis  wird in der Vorschau markiert, blockiert aber nichts.
//
// Wichtigste Pruefung gegen Lesefehler: Jeder Preis muss woertlich auf dem Blatt stehen,
// auf dem das Angebot laut `orte` steht. Ein vom Modell erfundener oder verrutschter Preis
// faellt damit auf, egal wie plausibel er aussieht.

// Gleiche Liste wie site/scripts/preflight.mjs (TRANSLITERATIONS). Der Preflight laeuft beim
// Build ohnehin noch einmal ueber die fertige Datei; hier geht es um die fruehe Meldung.
const UMSCHRIFTEN = [
  'ueber', 'fuer', 'koenn', 'moegl', 'loesch', 'oeffn', 'schliess',
  'naechst', 'spaet', 'guenstig', 'waehr', 'gemaess', 'maessig',
  'zusaetz', 'gewaehr', 'behoerde', 'grundsaetz', 'datenuebertrag',
  'strasse', 'fuehl', 'tuer', 'beitraege', 'bestaetig',
  'einschraenk', 'vervielfaelt', 'europaeisch', 'verstoess',
];

const HERSTELLER = /Heinemann|Bedford/;
const BEKANNTE_KATEGORIEN = new Set([
  'Geflügel', 'Schwein', 'Rind', 'Wild', 'Schinken', 'Hausmannskost', 'Feinkost',
  'Kartoffeln', 'Obst und Gemüse', 'Jede Woche für Sie',
]);
const EINHEIT = /^(pro (kg|Stück|Portion|100 g|Packung|Glas|Schale|Bund|Liter)|je \d+ (kg|g|Stück))$/;
const PREIS = /^\d{1,3},\d{2} €$/;

function textregeln(text) {
  const funde = [];
  if (/[–—−]/.test(text) || /\s-\s/.test(text)) funde.push('Gedankenstrich');
  if (text.includes('&')) funde.push('kaufmännisches Und, "und" ausschreiben');
  if (/\w[-*:_]innen\b|\w\*in\b|\w[a-zäöü]Innen\b/.test(text)) funde.push('Gendersternchen oder Binnenform');
  if (/\b(du|dich|dir|dein|deine[mnrs]?|euch|euer|eure[mnrs]?)\b/i.test(text)) funde.push('Du-Form, auf der Website gilt Sie');
  if (text.includes('%')) funde.push('Prozentzeichen, "Prozent" ausschreiben');
  for (const u of UMSCHRIFTEN) if (text.toLowerCase().includes(u)) funde.push(`Umschrift "${u}", echte Umlaute verwenden`);
  if (/scheinbar/i.test(text)) funde.push('"scheinbar", gemeint ist meist "anscheinend"');
  if (/Hofladen|Lagerverkauf/i.test(text)) funde.push('Der Laden heißt Ladenverkauf');
  if (/Frischwarengroßhandel/i.test(text)) funde.push('Selbstbezeichnung ist Lebensmittel-Großhandel');
  if (/hausgemacht|Manufaktur|selbst gemacht|selbstgemacht|eigene[nr]? (Herstellung|Produktion|Schlachtung)/i.test(text) && !HERSTELLER.test(text)) {
    funde.push('Herstellerangabe ohne Hersteller: "hausgemacht" und ähnliches nur mit Nennung von Heinemann oder Bedford');
  }
  return funde;
}

const betrag = (preis) => preis.replace(/\s*€$/, '');

/**
 * @param woche   Woche in der Form von angebote.js (zeitraum, mittagsgericht?, angebote)
 * @param quellen { laden?: string, markt?: string } Text der Blaetter
 * @param extra   { quellenzeilen?: Map<id, string> } woertliche Quellzeilen aus der Modellausgabe
 * @returns {{ fehler: {feld:string, text:string}[], hinweise: {feld:string, text:string}[] }}
 */
export function pruefeWoche(woche, quellen, extra = {}) {
  const fehler = [];
  const hinweise = [];
  const F = (feld, text) => fehler.push({ feld, text });
  const H = (feld, text) => hinweise.push({ feld, text });
  const alleQuellen = [quellen.laden, quellen.markt].filter(Boolean).join('\n');

  // Zeitraum
  const { von, bis, label } = woche.zeitraum ?? {};
  const iso = /^\d{4}-\d{2}-\d{2}$/;
  if (!iso.test(von ?? '') || !iso.test(bis ?? '')) {
    F('zeitraum', `Ungültiges Datum: von ${von}, bis ${bis}`);
  } else {
    const dv = new Date(von + 'T12:00:00Z');
    const db = new Date(bis + 'T12:00:00Z');
    const tage = (db - dv) / 86400000;
    if (tage < 0) F('zeitraum', 'bis liegt vor von');
    if (tage > 6) F('zeitraum', `Zeitraum über ${tage + 1} Tage, erwartet höchstens eine Woche`);
    let freitag = false;
    for (let d = new Date(dv); d <= db; d = new Date(d.getTime() + 86400000)) if (d.getUTCDay() === 5) freitag = true;
    if (!freitag) H('zeitraum', 'Zeitraum enthält keinen Freitag (Ladenverkauf)');
    // Abgleich mit dem Wochenmarktblatt: "gültig vom 10.11.2026 – 14.11.2026"
    const m = quellen.markt?.match(/(\d{1,2})\.(\d{1,2})\.(\d{4})\s*\S\s*(\d{1,2})\.(\d{1,2})\.(\d{4})/);
    if (m) {
      const mv = `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
      const mb = `${m[6]}-${m[5].padStart(2, '0')}-${m[4].padStart(2, '0')}`;
      if (mv !== von || mb !== bis) F('zeitraum', `Wochenmarktblatt nennt ${mv} bis ${mb}, Woche hat ${von} bis ${bis}`);
    }
    // Abgleich mit dem Ladenblatt: "Freitag, den 13. November 2026"
    const l = quellen.laden?.match(/Freitag,?\s*den\s*(\d{1,2})\.\s*(\S+)\s+(\d{4})/);
    if (l) {
      const monat = ['januar', 'februar', 'märz', 'april', 'mai', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'dezember'].indexOf(l[2].toLowerCase()) + 1;
      const fr = `${l[3]}-${String(monat).padStart(2, '0')}-${l[1].padStart(2, '0')}`;
      if (monat < 1) H('zeitraum', `Monat im Ladenblatt nicht erkannt: ${l[2]}`);
      else if (fr < von || fr > bis) F('zeitraum', `Ladenblatt nennt Freitag ${fr}, liegt nicht in ${von} bis ${bis}`);
    }
  }
  if (label) for (const r of textregeln(label)) F('zeitraum.label', r);

  // Angebote und Mittagsgericht
  const posten = [...(woche.mittagsgericht ? [{ ...woche.mittagsgericht, _mittag: true }] : []), ...(woche.angebote ?? [])];
  const ids = new Set();
  for (const a of posten) {
    const feld = a._mittag ? 'mittagsgericht' : `angebot ${a.id}`;
    if (!a._mittag) {
      if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(a.id ?? '')) F(feld, `id "${a.id}" ist kein gültiger Schlüssel`);
      if (ids.has(a.id)) F(feld, `id "${a.id}" doppelt`);
      ids.add(a.id);
      if (!BEKANNTE_KATEGORIEN.has(a.kategorie)) H(feld, `Neue Kategorie "${a.kategorie}"`);
      if (a.dauerhaft && a.kategorie !== 'Jede Woche für Sie') H(feld, 'Dauerhaftes Angebot außerhalb der Kategorie "Jede Woche für Sie"');
    }
    if (!Array.isArray(a.orte) || a.orte.length === 0 || a.orte.some((o) => o !== 'laden' && o !== 'markt')) {
      F(feld, `orte ungültig: ${JSON.stringify(a.orte)}`);
    }

    // Preis gegen das Blatt, auf dem das Angebot laut orte steht
    if (a.preis === 'Vorrätig') {
      H(feld, 'Ohne Preis als "Vorrätig"');
    } else if (!PREIS.test(a.preis ?? '')) {
      F(feld, `Preisformat "${a.preis}", erwartet z. B. "10,90 €"`);
    } else {
      for (const ort of a.orte ?? []) {
        const q = quellen[ort];
        if (q === undefined) F(feld, `Steht unter ${ort}, aber für ${ort} liegt kein Blatt vor`);
        else if (!q.includes(betrag(a.preis))) F(feld, `Preis ${a.preis} steht nicht auf dem Blatt ${ort === 'laden' ? 'Laden' : 'Wochenmarkt'}`);
      }
    }
    if (!EINHEIT.test(a.einheit ?? '')) H(feld, `Ungewöhnliche Einheit "${a.einheit}"`);

    // Quellzeile: muss es auf einem Blatt geben, sonst hat das Modell sie umformuliert oder erfunden
    const quelle = extra.quellenzeilen?.get(a._mittag ? 'mittagsgericht' : a.id);
    if (quelle !== undefined) {
      // Mehrzeilige Angebote gibt das Modell als "Zeile 1 / Zeile 2" zurueck; jede Zeile einzeln suchen
      const norm = (s) => s.replace(/\s+/g, ' ').trim();
      const fehlend = quelle.split(/\s+\/\s+|\n/).map(norm).filter((z) => z && !norm(alleQuellen).includes(z));
      if (fehlend.length) H(feld, `Quellzeile nicht wörtlich auf einem Blatt gefunden: "${fehlend.join(' / ')}"`);
    }

    for (const f of ['titel', 'beschreibung', 'detail', 'einheit', 'kategorie', 'hinweis', 'badge']) {
      if (typeof a[f] !== 'string') continue;
      for (const r of textregeln(a[f])) F(`${feld}.${f}`, r);
    }
    for (const f of ['beschreibung', 'detail']) {
      const t = a[f] ?? '';
      // Zahlen bis zwoelf im Fliesstext ausschreiben; Mengen mit Einheit und Prozentwerte ausgenommen
      const ziffer = t.match(/(?<![\d,.])([1-9]|1[0-2])(?![\d,.])(?!\s*(kg|g|Stück|Prozent|€|Uhr|cm|l)\b)/);
      if (ziffer) H(`${feld}.${f}`, `Zahl "${ziffer[1]}" im Fließtext, bis zwölf ausschreiben`);
    }
    if ((a.beschreibung ?? '').length > 90) H(`${feld}.beschreibung`, `Kachelsatz mit ${a.beschreibung.length} Zeichen, lang für die Kachel`);
  }
  if ((woche.angebote ?? []).length === 0) F('angebote', 'Keine Angebote');

  // Jede Preiszeile der Blaetter sollte irgendwo gelandet sein
  const genutzt = new Set(posten.map((a) => a.preis && betrag(a.preis)));
  for (const [ort, q] of Object.entries(quellen)) {
    if (!q) continue;
    for (const m of q.matchAll(/(\d{1,3},\d{2})\s*€/g)) {
      if (!genutzt.has(m[1])) H('vollständigkeit', `Preis ${m[1]} € vom Blatt ${ort === 'laden' ? 'Laden' : 'Wochenmarkt'} ist in keinem Angebot`);
    }
  }
  return { fehler, hinweise };
}

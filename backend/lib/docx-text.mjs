// Liest den sichtbaren Text eines Angebotsblatts (Docx) als Absatzliste.
//
// Nur Node-Standardbibliothek: ein Docx ist ein ZIP, gebraucht wird allein word/document.xml.
// Die Blaetter aus dem Buero von Albert Wilts sind frei gesetzte Textrahmen ohne Tabellen.
// Word speichert jeden Textrahmen doppelt, einmal modern (mc:Choice) und einmal als
// VML-Fallback (mc:Fallback). Ohne das Entfernen des Fallbacks steht jedes Blatt zweimal im Text.
import { readFileSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';

function zipEintrag(buf, name) {
  // End of Central Directory suchen (Signatur 0x06054b50), von hinten
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('Keine ZIP-Datei (Docx erwartet)');
  const anzahl = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  for (let n = 0; n < anzahl; n++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error('ZIP-Verzeichnis beschädigt');
    const methode = buf.readUInt16LE(p + 10);
    const groesse = buf.readUInt32LE(p + 20);
    const nameLen = buf.readUInt16LE(p + 28);
    const extraLen = buf.readUInt16LE(p + 30);
    const kommLen = buf.readUInt16LE(p + 32);
    const lokal = buf.readUInt32LE(p + 42);
    const eintrag = buf.toString('utf8', p + 46, p + 46 + nameLen);
    if (eintrag === name) {
      const lNameLen = buf.readUInt16LE(lokal + 26);
      const lExtraLen = buf.readUInt16LE(lokal + 28);
      const start = lokal + 30 + lNameLen + lExtraLen;
      const daten = buf.subarray(start, start + groesse);
      if (methode === 0) return daten;
      if (methode === 8) return inflateRawSync(daten);
      throw new Error(`ZIP-Methode ${methode} nicht unterstützt`);
    }
    p += 46 + nameLen + extraLen + kommLen;
  }
  throw new Error(`${name} fehlt im Docx`);
}

const entities = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const dekodiere = (s) =>
  s.replace(/&(#x?[0-9a-fA-F]+|\w+);/g, (m, e) =>
    e[0] === '#' ? String.fromCodePoint(e[1] === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) : entities[e] ?? m);

/** Absaetze des Dokuments in Lesereihenfolge, leere entfernt, Tabs als Tabulator. */
export function docxAbsaetze(pfadOderBuffer) {
  const buf = Buffer.isBuffer(pfadOderBuffer) ? pfadOderBuffer : readFileSync(pfadOderBuffer);
  let xml = zipEintrag(buf, 'word/document.xml').toString('utf8');
  xml = xml.replace(/<mc:Fallback>[\s\S]*?<\/mc:Fallback>/g, '');
  // Textrahmen stecken als Absaetze in einem Absatz. Eine Regex ueber <w:p>...</w:p> endet am
  // ersten inneren </w:p> und verliert so die erste Zeile jedes Rahmens (meist die Ueberschrift).
  // Deshalb ein Stapel: Text gehoert immer zum innersten offenen Absatz.
  const absaetze = [];
  const stapel = [];
  const token = /<w:p(?=[\s>/])[^>]*?(\/)?>|<\/w:p>|<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>|<w:tab\/>|<w:br\/>/g;
  for (const m of xml.matchAll(token)) {
    const t = m[0];
    if (t.startsWith('<w:p') && !t.startsWith('<w:pP')) {
      if (!m[1]) stapel.push('');
    } else if (t === '</w:p>') {
      const text = (stapel.pop() ?? '').replace(/[  ]+/g, ' ').trim();
      if (text) absaetze.push(text);
    } else if (stapel.length) {
      const i = stapel.length - 1;
      if (t === '<w:tab/>') stapel[i] += '\t';
      else if (t === '<w:br/>') stapel[i] += '\n';
      else stapel[i] += dekodiere(m[2]);
    }
  }
  // Die Blaetter stehen meist zweimal auf einer Seite (zwei A5 auf A4). Dann nur eine Haelfte.
  const h = absaetze.length / 2;
  if (Number.isInteger(h) && absaetze.slice(0, h).join('\n') === absaetze.slice(h).join('\n')) {
    return absaetze.slice(0, h);
  }
  return absaetze;
}

/** Text fuer das Modell: Absaetze zeilenweise. */
export function docxText(pfadOderBuffer) {
  return docxAbsaetze(pfadOderBuffer).join('\n');
}

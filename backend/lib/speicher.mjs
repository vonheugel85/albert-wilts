// Ablage des Backends im Datenverzeichnis (Coolify-Volume, DATA_DIR).
//
//   <DATA_DIR>/blaetter/<freitag>-<art>-<zeit>.docx   Originale, wie sie ankamen
//   <DATA_DIR>/entwuerfe/<freitag>.json                ein Entwurf je Woche
//
// Ein Entwurf haelt die Blaetter der Woche (Text und Datei), das letzte Ausleseergebnis,
// den Status und einen Verlauf. Statusfolge:
//   wartet       nur ein Blatt da, das zweite kommt vielleicht noch (wird trotzdem ausgelesen)
//   bereit       ausgelesen, wartet auf Freigabe
//   fehler       Auslesen gescheitert oder Pruefung mit Fehlern
//   freigegeben  nach GitHub geschrieben, Deploy laeuft
//   live         neue Woche auf albert-wilts.de gesehen
//   nicht_live   nach der Wartezeit nicht auf der Seite, Deploy pruefen
//   verworfen    von Hand verworfen
import { mkdirSync, readFileSync, writeFileSync, readdirSync, existsSync, renameSync } from 'node:fs';
import { join } from 'node:path';

const DATA = process.env.DATA_DIR ?? './data';
const ENTWUERFE = join(DATA, 'entwuerfe');
const BLAETTER = join(DATA, 'blaetter');
mkdirSync(ENTWUERFE, { recursive: true });
mkdirSync(BLAETTER, { recursive: true });

const pfad = (freitag) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(freitag)) throw new Error(`Ungültiger Schlüssel ${freitag}`);
  return join(ENTWUERFE, `${freitag}.json`);
};

export function ladeEntwurf(freitag) {
  const p = pfad(freitag);
  return existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : null;
}

export function speichereEntwurf(e) {
  const p = pfad(e.freitag);
  writeFileSync(p + '.tmp', JSON.stringify(e, null, 2));
  renameSync(p + '.tmp', p); // atomar, ein Absturz hinterlaesst keine halbe Datei
}

export function alleEntwuerfe() {
  return readdirSync(ENTWUERFE)
    .filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f))
    .map((f) => JSON.parse(readFileSync(join(ENTWUERFE, f), 'utf8')))
    .sort((a, b) => b.freitag.localeCompare(a.freitag));
}

export function verlauf(e, text) {
  e.verlauf = [...(e.verlauf ?? []), { zeit: new Date().toISOString(), text }];
}

export function legeBlattAb(freitag, art, buffer) {
  const name = `${freitag}-${art}-${Date.now()}.docx`;
  writeFileSync(join(BLAETTER, name), buffer);
  return name;
}

export function blattDatei(name) {
  if (!/^[\w.-]+\.docx$/.test(name)) throw new Error('Ungültiger Dateiname');
  return readFileSync(join(BLAETTER, name));
}

// Ablauf eines Entwurfs: Blatt annehmen, auslesen, bearbeiten, freigeben, live pruefen.
// Statusbedeutungen: lib/speicher.mjs.
import { createHash } from 'node:crypto';
import { docxText } from './docx-text.mjs';
import { erkenneBlatt } from './blatt.mjs';
import { liesWoche } from './auslesen.mjs';
import { pruefeWoche } from './pruefen.mjs';
import { ladeEntwurf, speichereEntwurf, legeBlattAb, verlauf } from './speicher.mjs';
import { holeWochenDatei, schreibeWochenDateiNachGitHub } from './github.mjs';
import { liesWochenDatei, schreibeWochenDatei, setzeWocheEin, vorwocheZu, heuteBerlin } from './wochen-datei.mjs';
import { melde } from './melden.mjs';

const PUBLIC_URL = process.env.PUBLIC_URL ?? 'http://localhost:8080';
const SITE_URL = process.env.SITE_URL ?? 'https://albert-wilts.de';
const FREIGEBBAR = new Set(['bereit', 'wartet', 'nicht_live', 'live', 'freigegeben']);

/**
 * Mehrere Blaetter (eine Mail, ein Upload) annehmen und jede betroffene Woche genau einmal
 * auslesen. Kommen Laden- und Marktblatt zusammen, gibt es so einen Claude-Aufruf statt zwei.
 */
export async function nimmBlaetterAuf(blaetter, { imHintergrund = false } = {}) {
  const ergebnisse = [];
  const wochen = new Set();
  for (const b of blaetter) {
    const r = await nimmBlattAuf(b, { auslesen: false });
    ergebnisse.push({ dateiname: b.dateiname, ...r });
    if (r.ok && !r.doppelt) wochen.add(r.freitag);
  }
  // imHintergrund: Aufrufer (Fruity) bekommt die Zuordnung sofort, das Auslesen dauert eine Minute
  const auslesen = async () => { for (const freitag of wochen) await lies(ladeEntwurf(freitag)); };
  if (imHintergrund) auslesen().catch((e) => console.error('[auslesen]', e));
  else await auslesen();
  return ergebnisse;
}

/** Neues Blatt aus Postfach oder Upload. Liest danach die Woche (neu) aus, ausser auslesen: false. */
export async function nimmBlattAuf({ dateiname, buffer, herkunft }, { auslesen = true } = {}) {
  let text;
  try {
    text = docxText(buffer);
  } catch (e) {
    await melde('Angebotsblatt nicht lesbar', `${dateiname} (${herkunft}): ${e.message}`);
    return { ok: false, grund: e.message };
  }
  const blatt = erkenneBlatt(text);
  if (!blatt.art) {
    await melde('Angebotsblatt nicht zugeordnet', `${dateiname} (${herkunft}): ${blatt.grund}. Sonderfälle wie der Weihnachtsverkauf werden von Hand eingetragen.`);
    return { ok: false, grund: blatt.grund };
  }
  const e = ladeEntwurf(blatt.freitag) ?? { freitag: blatt.freitag, blaetter: {}, status: 'wartet', verlauf: [] };
  // Gleiches Blatt noch einmal (Fruity schickt erneut, doppelter Upload): nichts tun, kein neuer Claude-Aufruf
  const hash = createHash('sha256').update(buffer).digest('hex');
  if (e.blaetter[blatt.art]?.hash === hash) return { ok: true, freitag: e.freitag, art: blatt.art, doppelt: true };
  const vorher = e.status;
  e.blaetter[blatt.art] = { dateiname, datei: legeBlattAb(blatt.freitag, blatt.art, buffer), hash, text, eingang: new Date().toISOString(), herkunft };
  verlauf(e, `${blatt.art === 'laden' ? 'Ladenblatt' : 'Wochenmarktblatt'} eingegangen (${herkunft}, ${dateiname})`);
  if (vorher === 'live' || vorher === 'freigegeben') verlauf(e, 'Achtung: Die Woche war schon freigegeben, das neue Blatt braucht eine neue Freigabe.');
  speichereEntwurf(e);
  if (auslesen) await lies(e);
  return { ok: true, freitag: e.freitag, art: blatt.art };
}

/** Woche (neu) auslesen. Vorwoche ist der aktuelle Stand auf GitHub. */
export async function lies(e) {
  try {
    const { inhalt } = await holeWochenDatei();
    const vorwoche = vorwocheZu(liesWochenDatei(inhalt), e.freitag);
    const r = await liesWoche({ laden: e.blaetter.laden?.text, markt: e.blaetter.markt?.text, vorwoche });
    e.ergebnis = { woche: r.woche, modell: r.modell, pruefung: r.pruefung, nutzung: r.nutzung, zeit: new Date().toISOString() };
    e.bearbeitet = false;
    const beide = Boolean(e.blaetter.laden && e.blaetter.markt);
    e.status = r.pruefung.fehler.length ? 'fehler' : beide ? 'bereit' : 'wartet';
    verlauf(e, `Ausgelesen: ${r.woche.angebote.length} Angebote, ${r.pruefung.fehler.length} Fehler, ${r.pruefung.hinweise.length} Hinweise`);
    speichereEntwurf(e);
    const fehlt = beide ? '' : `\nEs liegt nur das ${e.blaetter.laden ? 'Ladenblatt' : 'Wochenmarktblatt'} vor.`;
    await melde(
      `Angebote ${r.woche.zeitraum.label}: ${e.status === 'fehler' ? 'mit Fehlern' : 'zur Freigabe'}`,
      `${r.woche.angebote.length} Angebote${r.woche.mittagsgericht ? ' plus Mittagsgericht' : ''}, ${r.pruefung.fehler.length} Fehler, ${r.pruefung.hinweise.length} Hinweise.${fehlt}\n\n${PUBLIC_URL}/entwurf/${e.freitag}`,
    );
  } catch (err) {
    e.status = 'fehler';
    e.ergebnis = { ...(e.ergebnis ?? {}), abbruch: err.message, zeit: new Date().toISOString() };
    verlauf(e, `Auslesen gescheitert: ${err.message}`);
    speichereEntwurf(e);
    await melde('Angebote auslesen gescheitert', `Woche mit Freitag ${e.freitag}: ${err.message}\n\n${PUBLIC_URL}/entwurf/${e.freitag}`);
  }
}

/** Aenderungen aus dem Formular uebernehmen und neu pruefen. */
export function bearbeite(e, woche) {
  if (!e.ergebnis?.modell) throw new Error('Kein Ausleseergebnis zum Bearbeiten');
  const quellenzeilen = new Map(e.ergebnis.modell.angebote.map((a) => [a.id, a.quelle]));
  if (e.ergebnis.modell.mittagsgericht) quellenzeilen.set('mittagsgericht', e.ergebnis.modell.mittagsgericht.quelle);
  const pruefung = pruefeWoche(woche, { laden: e.blaetter.laden?.text, markt: e.blaetter.markt?.text }, { quellenzeilen });
  for (const u of e.ergebnis.modell.unsicher ?? []) pruefung.hinweise.push({ feld: 'modell', text: `Unsicher: ${u}` });
  e.ergebnis.woche = woche;
  e.ergebnis.pruefung = pruefung;
  e.bearbeitet = true;
  if (e.status !== 'verworfen') e.status = pruefung.fehler.length ? 'fehler' : e.blaetter.laden && e.blaetter.markt ? 'bereit' : 'wartet';
  verlauf(e, `Von Hand bearbeitet: ${pruefung.fehler.length} Fehler, ${pruefung.hinweise.length} Hinweise`);
  speichereEntwurf(e);
}

/** Nach GitHub schreiben. Der Webhook am Repo baut und veroeffentlicht die Website. */
export async function gibFrei(e) {
  if (!FREIGEBBAR.has(e.status)) throw new Error(`Status "${e.status}" lässt keine Freigabe zu`);
  if (!e.ergebnis?.woche) throw new Error('Kein Ergebnis zum Freigeben');
  if (e.ergebnis.pruefung.fehler.length) throw new Error('Die Prüfung meldet Fehler, Freigabe gesperrt');
  const { inhalt, sha } = await holeWochenDatei();
  const neu = setzeWocheEin(liesWochenDatei(inhalt), e.ergebnis.woche, heuteBerlin());
  const w = e.ergebnis.woche;
  const nachricht = `Wochenangebote ${w.zeitraum.label}: ${w.angebote.map((a) => a.titel).slice(0, 4).join(', ')}${w.angebote.length > 4 ? ' und weitere' : ''} (Backend-Freigabe)`;
  const { commit } = await schreibeWochenDateiNachGitHub(schreibeWochenDatei(neu), sha, nachricht);
  e.status = 'freigegeben';
  e.freigabe = { zeit: new Date().toISOString(), commit, label: w.zeitraum.label };
  verlauf(e, `Freigegeben, Commit ${commit}`);
  speichereEntwurf(e);
  pruefeLive(e.freitag);
  return commit;
}

export function verwirf(e) {
  e.status = 'verworfen';
  verlauf(e, 'Verworfen');
  speichereEntwurf(e);
}

/**
 * Wartet, bis die freigegebene Woche auf der Angebotsseite steht (Deploy dauert etwa zwei
 * Minuten). Nach zwoelf Minuten ohne Treffer: nicht_live und Meldung, dann Coolify ansehen.
 */
export function pruefeLive(freitag, { versuche = 12, abstand = 60_000 } = {}) {
  let n = 0;
  const lauf = async () => {
    const e = ladeEntwurf(freitag);
    if (!e || e.status !== 'freigegeben') return;
    n++;
    try {
      const r = await fetch(`${SITE_URL}/aktuelle-angebote/`, { headers: { 'Cache-Control': 'no-cache' } });
      const html = await r.text();
      if (r.ok && html.includes(e.freigabe.label)) {
        e.status = 'live';
        verlauf(e, `Live auf ${SITE_URL}/aktuelle-angebote/`);
        speichereEntwurf(e);
        await melde(`Angebote live: ${e.freigabe.label}`, `${SITE_URL}/aktuelle-angebote/`);
        return;
      }
    } catch { /* naechster Versuch */ }
    if (n >= versuche) {
      e.status = 'nicht_live';
      verlauf(e, `Nach ${versuche} Minuten nicht auf der Seite. Deploy in Coolify prüfen.`);
      speichereEntwurf(e);
      await melde(`Angebote NICHT live: ${e.freigabe.label}`, `Commit ${e.freigabe.commit} ist geschrieben, die Seite zeigt die Woche aber nicht. Deploy in Coolify prüfen (Preflight?).\n\n${PUBLIC_URL}/entwurf/${freitag}`);
      return;
    }
    setTimeout(lauf, abstand);
  };
  setTimeout(lauf, abstand);
}

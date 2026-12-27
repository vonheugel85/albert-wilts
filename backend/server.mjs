// backend.albert-wilts.de: Wochenangebote aus dem Postfach auslesen, pruefen, freigeben.
//
// Nur fuer Manuel. Anmeldung per Formular (/anmelden, Passwort BACKEND_PASSWORT) mit signiertem
// Sitzungs-Cookie, Details in lib/anmeldung.mjs. Fehlversuche je IP begrenzt. POST-Anfragen nur
// mit passendem Origin (zusaetzlich zu SameSite=Strict), damit keine fremde Seite eine Freigabe ausloest.
//
// Umgebungsvariablen:
//   BACKEND_PASSWORT   Pflicht
//   ANTHROPIC_API_KEY  Pflicht, Claude fuer das Auslesen
//   GITHUB_TOKEN       Pflicht, Contents read/write auf vonheugel85/albert-wilts
//   GITHUB_REPO, GITHUB_BRANCH   Default vonheugel85/albert-wilts, main
//   GITHUB_TROCKEN=1   nichts nach GitHub schreiben (Test)
//   EINGANG_TOKEN      Pflicht fuer /eingang (Fruity Notes schickt die Blaetter), mindestens 24 Zeichen
//   IMAP_HOST, IMAP_USER, IMAP_PASS, IMAP_PORT (993)   optionaler Postfach-Abruf, derzeit nicht genutzt
//   POLL_MINUTEN       Abrufabstand, Default 15
//   BREVO_API_KEY, MELDUNG_AN, MELDUNG_VON   Mails an Manuel; ohne sie nur Log
//   PUBLIC_URL         z. B. https://backend.albert-wilts.de (Links in Mails, Origin-Pruefung)
//   SITE_URL           Default https://albert-wilts.de (Live-Pruefung nach Freigabe)
//   GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET   Google-Bewertungen, Einrichtung siehe lib/google.mjs
//   GOOGLE_REFRESH_TOKEN   optional, statt der Anmeldung im Portal
//   BEWERTUNGEN_UHRZEITEN  Abruf der Bewertungen, volle Stunden deutscher Zeit, Default 8,18
//   WAECHTER_UHRZEIT   taeglicher Blick auf die Angebotsseite, volle Stunde deutscher Zeit, Default 17
//   WAECHTER_VORLAUF   Tage vor Ablauf der letzten Woche, ab denen gewarnt wird, Default 1
//   DATA_DIR           Default ./data, in Coolify ein Volume
//   PORT               Default 8080
import http from 'node:http';
import { timingSafeEqual, createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { passwortStimmt, neueSitzung, sitzungLoeschen, sitzungGueltig, basicGueltig, sicheresZiel } from './lib/anmeldung.mjs';
import { alleEntwuerfe, ladeEntwurf } from './lib/speicher.mjs';
import { uebersicht, entwurfSeite, wocheAusFormular, anmeldeSeite } from './lib/seiten.mjs';
import { nimmBlaetterAuf, lies, bearbeite, gibFrei, verwirf, pruefeLive } from './lib/ablauf.mjs';
import { holePostfach, postfachKonfiguriert } from './lib/postfach.mjs';
import { melde } from './lib/melden.mjs';
import { grafikenZu, zip } from './lib/social.mjs';
import * as google from './lib/google.mjs';
import { abgleich, gleicheAb, starteZeitplan, speichereVorschlag, schlageNeuVor, veroeffentliche, setzeStatus, setzeWebsite, importiereDashboard, PROFIL_IDS } from './lib/bewertungen.mjs';
import { bewertungenSeite, rueckrufSeite } from './lib/seiten-bewertungen.mjs';
import { stelleOnline } from './lib/website-bewertungen.mjs';
import { starteWaechter, sieNach } from './lib/waechter.mjs';

const PORT = Number(process.env.PORT ?? 8080);
const PASSWORT = process.env.BACKEND_PASSWORT;
const PUBLIC_URL = process.env.PUBLIC_URL ?? `http://localhost:${PORT}`;
const POLL_MINUTEN = Number(process.env.POLL_MINUTEN ?? 15);
if (!PASSWORT || PASSWORT.length < 12) {
  console.error('BACKEND_PASSWORT fehlt oder ist kürzer als zwölf Zeichen');
  process.exit(1);
}

// ── Anmeldung ──────────────────────────────────────────────────────────────
const hash = (s) => createHash('sha256').update(s).digest();
const fehlversuche = new Map(); // ip -> [zeitstempel]
const clientIp = (req) => req.headers['x-forwarded-for']?.split(',')[0].trim() ?? req.socket.remoteAddress;
function gesperrt(ip) {
  const liste = (fehlversuche.get(ip) ?? []).filter((t) => Date.now() - t < 15 * 60_000);
  fehlversuche.set(ip, liste);
  return liste.length >= 10;
}
const fehlversuch = (ip) => fehlversuche.get(ip).push(Date.now());
const angemeldet = (req) => sitzungGueltig(req, PASSWORT) || basicGueltig(req, PASSWORT);

// Schriften und Logo fuer Anmeldeseite und Kopf, ohne Anmeldung abrufbar
const OEFFENTLICH = new URL('./oeffentlich/', import.meta.url);
const TYPEN = { '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
async function oeffentlich(res, pfad) {
  const name = pfad.slice('/oeffentlich/'.length);
  if (!/^(fonts|logo)\/[\w.-]+\.(woff2|svg)$/.test(name)) { res.writeHead(404); return res.end(); }
  try {
    const inhalt = await readFile(new URL(name, OEFFENTLICH));
    res.writeHead(200, { 'Content-Type': TYPEN[name.slice(name.lastIndexOf('.'))], 'Cache-Control': 'public, max-age=86400' });
    res.end(inhalt);
  } catch { res.writeHead(404); res.end(); }
}

function originOk(req) {
  const o = req.headers.origin ?? req.headers.referer ?? '';
  try { return new URL(o).host === new URL(PUBLIC_URL).host; } catch { return false; }
}

// ── Postfach-Abruf ─────────────────────────────────────────────────────────
let bewertungsUhrzeiten = [];
const postfach = { konfiguriert: postfachKonfiguriert(), minuten: POLL_MINUTEN, letzter: null, ergebnis: null, laeuft: false };
async function rufePostfachAb() {
  if (!postfach.konfiguriert || postfach.laeuft) return;
  postfach.laeuft = true;
  try {
    const r = await holePostfach((bs) => nimmBlaetterAuf(bs.map((b) => ({ dateiname: b.dateiname, buffer: b.buffer, herkunft: `Mail "${b.betreff}"` }))));
    postfach.ergebnis = `${r.mails} neue Mails, ${r.blaetter} Blätter`;
  } catch (e) {
    postfach.ergebnis = `Fehler: ${e.message}`;
    console.error('[postfach]', e);
    await melde('Backend: Postfach-Abruf gescheitert', e.message);
  } finally {
    postfach.letzter = new Date().toISOString();
    postfach.laeuft = false;
  }
}

// ── Antworten ──────────────────────────────────────────────────────────────
const html = (res, code, body) => { res.writeHead(code, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'same-origin' }); res.end(body); };
const weiter = (res, ziel, meldung) => { res.writeHead(303, { Location: meldung ? `${ziel}?m=${encodeURIComponent(meldung)}` : ziel }); res.end(); };

async function formular(req) {
  // Request aus der Node-Fetch-Implementierung kann urlencoded und multipart lesen
  const r = new Request(`http://x${req.url}`, { method: 'POST', headers: req.headers, body: req, duplex: 'half' });
  return r.formData();
}

// ── Eingang fuer Fruity Notes ──────────────────────────────────────────────
// Vertrag (auch in fruity-notes und in der Systemkarte festhalten):
//   POST /eingang, Header "Authorization: Bearer <EINGANG_TOKEN>", multipart/form-data
//   Felder: blatt (eine oder mehrere .docx, je hoechstens 10 MB), betreff, mail_id (optional)
//   Antwort 200 JSON { ergebnisse: [{ dateiname, ok, art, freitag, doppelt?, grund? }] }
//   Das Auslesen laeuft danach im Hintergrund; das Ergebnis meldet das Backend per Mail.
//   Gleiches Blatt erneut: ok mit doppelt: true, kein neuer Ausleselauf. Erneut senden ist also sicher.
//   401 falscher Token, 400 kein Docx, 503 EINGANG_TOKEN nicht gesetzt.
async function eingang(req, res) {
  const json = (code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(obj)); };
  if (req.method !== 'POST') return json(405, { fehler: 'Nur POST' });
  const token = process.env.EINGANG_TOKEN;
  if (!token || token.length < 24) return json(503, { fehler: 'EINGANG_TOKEN nicht gesetzt' });
  const m = /^Bearer (.+)$/.exec(req.headers.authorization ?? '');
  if (!m || !timingSafeEqual(hash(m[1]), hash(token))) return json(401, { fehler: 'Token falsch' });
  const f = await formular(req);
  const betreff = String(f.get('betreff') ?? '');
  const mailId = String(f.get('mail_id') ?? '');
  const dateien = f.getAll('blatt').filter((d) => typeof d === 'object' && /\.docx$/i.test(d.name) && d.size > 0 && d.size <= 10 * 1024 * 1024);
  if (!dateien.length) return json(400, { fehler: 'Kein Docx-Blatt im Feld "blatt"' });
  const blaetter = [];
  for (const d of dateien.slice(0, 4)) {
    blaetter.push({ dateiname: d.name, buffer: Buffer.from(await d.arrayBuffer()), herkunft: `Fruity${mailId ? ` Mail ${mailId}` : ''}${betreff ? ` "${betreff}"` : ''}` });
  }
  const ergebnisse = await nimmBlaetterAuf(blaetter, { imHintergrund: true });
  return json(200, { ergebnisse: ergebnisse.map(({ dateiname, ok, art, freitag, doppelt, grund }) => ({ dateiname, ok, art, freitag, doppelt, grund })) });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  if (url.pathname === '/gesund') { res.writeHead(200, { 'Content-Type': 'text/plain' }); return res.end('ok'); }
  if (url.pathname === '/eingang') return eingang(req, res);
  if (url.pathname.startsWith('/oeffentlich/')) return oeffentlich(res, url.pathname);

  // Anmeldung
  if (url.pathname === '/anmelden') {
    if (req.method === 'GET') {
      if (angemeldet(req)) return weiter(res, sicheresZiel(url.searchParams.get('weiter')));
      return html(res, 200, anmeldeSeite({ weiter: sicheresZiel(url.searchParams.get('weiter')), meldung: url.searchParams.get('m') }));
    }
    if (req.method === 'POST') {
      const ip = clientIp(req);
      if (!originOk(req)) return html(res, 403, 'Herkunft der Anfrage passt nicht zu PUBLIC_URL');
      if (gesperrt(ip)) return html(res, 429, anmeldeSeite({ weiter: '/', meldung: 'Zu viele Fehlversuche. Bitte 15 Minuten warten.' }));
      const f = await formular(req);
      const ziel = sicheresZiel(String(f.get('weiter') ?? '/'));
      if (!passwortStimmt(f.get('passwort'), PASSWORT)) {
        fehlversuch(ip);
        return html(res, 401, anmeldeSeite({ weiter: ziel, meldung: 'Das Passwort stimmt nicht.' }));
      }
      res.writeHead(303, { Location: ziel, 'Set-Cookie': neueSitzung(PASSWORT, PUBLIC_URL) });
      return res.end();
    }
  }
  if (url.pathname === '/abmelden' && req.method === 'POST') {
    res.writeHead(303, { Location: '/anmelden', 'Set-Cookie': sitzungLoeschen(PUBLIC_URL) });
    return res.end();
  }
  // Rueckruf der Google-Anmeldung. Kommt von accounts.google.com und traegt deshalb kein Sitzungs-Cookie
  // (SameSite=Strict); er weist sich ueber "state" aus, den nur eine angemeldete Sitzung anlegen kann.
  if (url.pathname === '/google/rueckruf' && req.method === 'GET') {
    try {
      if (url.searchParams.get('error')) throw new Error(`Google meldet: ${url.searchParams.get('error')}`);
      await google.schliesseAnmeldungAb({ state: url.searchParams.get('state'), code: url.searchParams.get('code') }, PUBLIC_URL);
      return html(res, 200, rueckrufSeite(true, 'Mit Google verbunden. Jetzt die Standorte zuordnen.'));
    } catch (e) {
      console.error('[google] Rückruf', e.message);
      return html(res, 400, rueckrufSeite(false, `Verbindung mit Google gescheitert: ${e.message}`));
    }
  }
  if (!angemeldet(req)) {
    if (req.method === 'GET') return weiter(res, `/anmelden?weiter=${encodeURIComponent(url.pathname + url.search)}`);
    return html(res, 401, 'Anmeldung erforderlich');
  }
  const m = url.searchParams.get('m');

  try {
    if (req.method === 'GET' && url.pathname === '/') return html(res, 200, uebersicht({ entwuerfe: alleEntwuerfe(), postfach, meldung: m }));
    const ew = /^\/entwurf\/(\d{4}-\d{2}-\d{2})(?:\/([a-z-]+))?$/.exec(url.pathname);
    if (req.method === 'GET' && ew && !ew[2]) {
      const seite = entwurfSeite(ew[1], m);
      return seite ? html(res, 200, seite) : html(res, 404, 'Entwurf nicht gefunden');
    }
    // Social-Media-Grafiken zum Entwurf: einzelne PNG fuer die Vorschau, alle als ZIP
    const gr = /^\/entwurf\/(\d{4}-\d{2}-\d{2})\/(?:grafik\/(karussell-\d{1,2}|story)\.png|(grafiken)\.zip)$/.exec(url.pathname);
    if (req.method === 'GET' && gr) {
      const w = ladeEntwurf(gr[1])?.ergebnis?.woche;
      if (!w) return html(res, 404, 'Entwurf ohne Woche');
      const g = await grafikenZu(w);
      const dateien = [...g.karussell.map((daten, i) => ({ name: `karussell-${i + 1}`, daten })), { name: 'story', daten: g.story }];
      if (gr[3]) {
        res.writeHead(200, { 'Content-Type': 'application/zip', 'Content-Disposition': `attachment; filename="albert-wilts-${gr[1]}-social.zip"`, 'Cache-Control': 'no-store' });
        return res.end(zip(dateien.map((d) => ({ name: `albert-wilts-${gr[1]}-${d.name}.png`, daten: d.daten }))));
      }
      const d = dateien.find((x) => x.name === gr[2]);
      if (!d) return html(res, 404, 'Grafik nicht gefunden');
      res.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'private, max-age=86400' });
      return res.end(d.daten);
    }
    if (req.method === 'GET' && url.pathname === '/bewertungen') {
      // Standortliste nur auf Wunsch oder solange nichts zugeordnet ist: jeder Aufruf kostet Google-Anfragen
      let standortListe, standortFehler;
      const zugeordnet = Object.values(google.ladeGoogle().standorte ?? {}).some(Boolean);
      if (google.verbunden() && (url.searchParams.has('standorte') || !zugeordnet)) {
        try { standortListe = await google.standorte(); } catch (e) { standortFehler = e.message; }
      }
      return html(res, 200, bewertungenSeite({ meldung: m, abgleich, uhrzeiten: bewertungsUhrzeiten, publicUrl: PUBLIC_URL, standortListe, standortFehler }));
    }
    if (req.method !== 'POST') return html(res, 404, 'Nicht gefunden');
    if (!originOk(req)) return html(res, 403, 'Herkunft der Anfrage passt nicht zu PUBLIC_URL');

    // Google-Anbindung
    if (url.pathname === '/google/verbinden') { res.writeHead(303, { Location: google.anmeldeUrl(PUBLIC_URL) }); return res.end(); }
    if (url.pathname === '/google/trennen') { google.trenne(); return weiter(res, '/bewertungen', 'Verbindung zu Google getrennt'); }
    if (url.pathname === '/google/standorte') {
      const f = await formular(req);
      const liste = await google.standorte();
      const zuordnung = {}, titel = {};
      for (const p of PROFIL_IDS) {
        const ort = liste.find((s) => s.standort === String(f.get(p) ?? ''));
        zuordnung[p] = ort?.standort ?? '';
        titel[p] = ort?.titel ?? '';
      }
      if (zuordnung.wilts && zuordnung.wilts === zuordnung.box) return weiter(res, '/bewertungen', 'Beide Profile zeigen auf denselben Standort, bitte prüfen');
      google.ordneStandorteZu(zuordnung, titel);
      const r = await gleicheAb({ anlass: 'Zuordnung' });
      return weiter(res, '/bewertungen', `Zuordnung gespeichert. ${r.ergebnis}`);
    }
    if (url.pathname === '/bewertungen/abrufen') {
      const r = await gleicheAb({ anlass: 'von Hand' });
      return weiter(res, '/bewertungen', r.ergebnis);
    }
    if (url.pathname === '/bewertungen/website') {
      try { return weiter(res, '/bewertungen', await stelleOnline()); }
      catch (e) { return weiter(res, '/bewertungen', `Website nicht aktualisiert: ${e.message}`); }
    }
    // Einmal-Import aus dem Unternehmensprofil-Dashboard, Format und Regeln in bewertungen.mjs
    if (url.pathname === '/bewertungen/import') {
      const d = (await formular(req)).get('datei');
      if (!d || typeof d !== 'object' || !d.size) return weiter(res, '/bewertungen', 'Keine Datei ausgewählt');
      if (d.size > 3 * 1024 * 1024) return weiter(res, '/bewertungen', 'Import: Datei zu groß');
      try { return weiter(res, '/bewertungen', `Import übernommen. ${importiereDashboard(await d.text())}`); }
      catch (e) { return weiter(res, '/bewertungen', `Import abgelehnt: ${e.message}`); }
    }
    const bw = /^\/bewertungen\/([a-z]+)\/([\w-]{1,200})\/(speichern|vorschlagen|veroeffentlichen|erledigt|oeffnen|zeigen|ausblenden)$/.exec(url.pathname);
    if (bw) {
      const [, profil, id, aktion] = bw;
      const zurueck = (text) => { res.writeHead(303, { Location: `/bewertungen?m=${encodeURIComponent(text)}#b-${id}` }); res.end(); };
      switch (aktion) {
        case 'speichern': return zurueck(speichereVorschlag(profil, id, (await formular(req)).get('text')) ? 'Entwurf gespeichert' : 'Keine Änderung am Text');
        case 'vorschlagen': await schlageNeuVor(profil, id); return zurueck('Antwortvorschlag erstellt');
        case 'veroeffentlichen': await veroeffentliche(profil, id, (await formular(req)).get('text')); return zurueck('Antwort bei Google veröffentlicht');
        case 'erledigt': setzeStatus(profil, id, 'erledigt'); return weiter(res, '/bewertungen', 'Abgehakt');
        case 'oeffnen': setzeStatus(profil, id, 'offen'); return zurueck('Wieder geöffnet');
        case 'zeigen': case 'ausblenden': {
          setzeWebsite(profil, id, aktion === 'zeigen');
          try { return weiter(res, '/bewertungen', `${aktion === 'zeigen' ? 'Wird auf der Website gezeigt' : 'Wird auf der Website nicht gezeigt'}. ${await stelleOnline()}. Eine Änderung ist nach ein paar Minuten online.`); }
          catch (e) { return weiter(res, '/bewertungen', `Gemerkt, aber nicht online gestellt: ${e.message}`); }
        }
      }
    }

    if (url.pathname === '/postfach') {
      await rufePostfachAb();
      return weiter(res, '/', `Postfach: ${postfach.ergebnis}`);
    }
    // Waechterlauf von Hand, zum Pruefen ohne auf die Uhrzeit zu warten. Schickt dieselbe
    // Mail wie der taegliche Lauf, aendert aber den Merker nicht: der Abendlauf kommt trotzdem.
    if (url.pathname === '/waechter') {
      const l = await sieNach();
      const zahl = `${l.gueltig.length} gültige Woche(n), ${l.wartend.length} Entwurf/Entwürfe offen`;
      return weiter(res, '/', `Wächter: ${l.art === 'ok' ? `alles in Ordnung, ${zahl}` : `${l.art}, ${zahl}, Meldung verschickt`}`);
    }
    if (url.pathname === '/hochladen') {
      const f = await formular(req);
      const dateien = f.getAll('blatt').filter((d) => typeof d === 'object' && d.size > 0);
      if (!dateien.length) return weiter(res, '/', 'Keine Datei ausgewählt');
      const zuGross = dateien.filter((d) => d.size > 10 * 1024 * 1024).map((d) => `${d.name}: zu groß`);
      const blaetter = [];
      for (const d of dateien.slice(0, 4).filter((d) => d.size <= 10 * 1024 * 1024)) {
        blaetter.push({ dateiname: d.name, buffer: Buffer.from(await d.arrayBuffer()), herkunft: 'Upload' });
      }
      const ergebnisse = (await nimmBlaetterAuf(blaetter)).map((r) => r.ok ? `${r.dateiname}: ${r.art === 'laden' ? 'Laden' : 'Markt'}, Freitag ${r.freitag}` : `${r.dateiname}: ${r.grund}`);
      return weiter(res, '/', [...ergebnisse, ...zuGross].join(' · '));
    }
    if (ew && ew[2]) {
      const e = ladeEntwurf(ew[1]);
      if (!e) return html(res, 404, 'Entwurf nicht gefunden');
      const ziel = `/entwurf/${e.freitag}`;
      switch (ew[2]) {
        case 'speichern': bearbeite(e, wocheAusFormular(e.ergebnis.woche, await formular(req))); return weiter(res, ziel, 'Gespeichert und geprüft');
        case 'neu-auslesen': await lies(e); return weiter(res, ziel, 'Neu ausgelesen');
        case 'freigeben': { const c = await gibFrei(e); return weiter(res, ziel, `Freigegeben (${c}). Die Seite wird gebaut, Prüfung läuft.`); }
        case 'verwerfen': verwirf(e); return weiter(res, '/', 'Verworfen');
      }
    }
    return html(res, 404, 'Nicht gefunden');
  } catch (e) {
    console.error(e);
    const zurueck = req.headers.referer ? new URL(req.headers.referer).pathname : '/';
    return weiter(res, zurueck, `Fehler: ${e.message}`);
  }
});

server.listen(PORT, () => {
  console.log(`Backend auf Port ${PORT}, Postfach ${postfach.konfiguriert ? `alle ${POLL_MINUTEN} min` : 'nicht eingerichtet'}${process.env.GITHUB_TROCKEN === '1' ? ', GitHub TROCKEN' : ''}`);
  // Nach einem Neustart laufende Live-Pruefungen wieder aufnehmen
  for (const e of alleEntwuerfe()) if (e.status === 'freigegeben') pruefeLive(e.freitag, { versuche: 3 });
  bewertungsUhrzeiten = starteZeitplan(async () => {
    try { console.log('[website-bewertungen]', await stelleOnline()); }
    catch (e) {
      await melde('Backend: Bewertungen auf der Website nicht aktualisiert', `${e.message}\n\nDie Website zeigt weiter den letzten Stand.\n${PUBLIC_URL}/bewertungen`);
      throw e;
    }
  });
  console.log(`Google-Bewertungen: ${google.verbunden() ? `Abruf um ${bewertungsUhrzeiten.join(' und ')} Uhr` : google.konfiguriert() ? 'noch nicht verbunden' : 'nicht eingerichtet'}`);
  const w = starteWaechter();
  console.log(`Wächter Angebotsseite: täglich ${w.uhrzeit} Uhr, Vorwarnung ${w.vorlauf} Tag(e) vor Ablauf`);
  if (postfach.konfiguriert) {
    setTimeout(rufePostfachAb, 10_000);
    setInterval(rufePostfachAb, POLL_MINUTEN * 60_000);
  }
});

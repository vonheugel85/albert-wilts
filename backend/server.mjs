// backend.albert-wilts.de: Wochenangebote aus dem Postfach auslesen, pruefen, freigeben.
//
// Nur fuer Manuel. Schutz per HTTP-Basic-Auth (Passwort BACKEND_PASSWORT, Benutzername egal),
// Fehlversuche je IP begrenzt. POST-Anfragen nur mit passendem Origin, sonst koennte eine fremde
// Seite mit den gespeicherten Basic-Auth-Daten des Browsers eine Freigabe ausloesen.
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
//   DATA_DIR           Default ./data, in Coolify ein Volume
//   PORT               Default 8080
import http from 'node:http';
import { timingSafeEqual, createHash } from 'node:crypto';
import { alleEntwuerfe, ladeEntwurf } from './lib/speicher.mjs';
import { uebersicht, entwurfSeite, wocheAusFormular } from './lib/seiten.mjs';
import { nimmBlaetterAuf, lies, bearbeite, gibFrei, verwirf, pruefeLive } from './lib/ablauf.mjs';
import { holePostfach, postfachKonfiguriert } from './lib/postfach.mjs';
import { melde } from './lib/melden.mjs';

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
function angemeldet(req) {
  const ip = req.headers['x-forwarded-for']?.split(',')[0].trim() ?? req.socket.remoteAddress;
  const jetzt = Date.now();
  const liste = (fehlversuche.get(ip) ?? []).filter((t) => jetzt - t < 15 * 60_000);
  if (liste.length >= 10) return { ok: false, gesperrt: true };
  const m = /^Basic (.+)$/.exec(req.headers.authorization ?? '');
  const pw = m ? Buffer.from(m[1], 'base64').toString('utf8').split(':').slice(1).join(':') : '';
  if (m && timingSafeEqual(hash(pw), hash(PASSWORT))) return { ok: true };
  if (m) { liste.push(jetzt); fehlversuche.set(ip, liste); }
  return { ok: false };
}

function originOk(req) {
  const o = req.headers.origin ?? req.headers.referer ?? '';
  try { return new URL(o).host === new URL(PUBLIC_URL).host; } catch { return false; }
}

// ── Postfach-Abruf ─────────────────────────────────────────────────────────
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

  const a = angemeldet(req);
  if (!a.ok) {
    res.writeHead(a.gesperrt ? 429 : 401, a.gesperrt ? { 'Content-Type': 'text/plain; charset=utf-8' } : { 'WWW-Authenticate': 'Basic realm="Albert Wilts Backend", charset="UTF-8"' });
    return res.end(a.gesperrt ? 'Zu viele Fehlversuche, 15 Minuten warten.' : 'Anmeldung erforderlich');
  }
  const m = url.searchParams.get('m');

  try {
    if (req.method === 'GET' && url.pathname === '/') return html(res, 200, uebersicht({ entwuerfe: alleEntwuerfe(), postfach, meldung: m }));
    const ew = /^\/entwurf\/(\d{4}-\d{2}-\d{2})(?:\/([a-z-]+))?$/.exec(url.pathname);
    if (req.method === 'GET' && ew && !ew[2]) {
      const seite = entwurfSeite(ew[1], m);
      return seite ? html(res, 200, seite) : html(res, 404, 'Entwurf nicht gefunden');
    }
    if (req.method !== 'POST') return html(res, 404, 'Nicht gefunden');
    if (!originOk(req)) return html(res, 403, 'Herkunft der Anfrage passt nicht zu PUBLIC_URL');

    if (url.pathname === '/postfach') {
      await rufePostfachAb();
      return weiter(res, '/', `Postfach: ${postfach.ergebnis}`);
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
  if (postfach.konfiguriert) {
    setTimeout(rufePostfachAb, 10_000);
    setInterval(rufePostfachAb, POLL_MINUTEN * 60_000);
  }
});

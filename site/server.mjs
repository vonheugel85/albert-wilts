/**
 * Static-Server für den Astro-Build (dist/), nur Node-Standardbibliothek, keine Dependencies.
 * Läuft in Coolify (Nixpacks) hinter Traefik, siehe nixpacks.toml.
 *
 * Aufgaben:
 * - 301 www.albert-wilts.de/* -> https://albert-wilts.de/* (Pfad + Query erhalten).
 *   WICHTIG: Der Redirect greift NUR, wenn der Host exakt `www.${CANONICAL_HOST}` ist.
 *   Alle anderen Hosts (dev.albert-wilts.de, localhost, sslip.io) werden unverändert
 *   ausgeliefert. Sonst würde die Entwicklungsdomain auf die Live-Domain umleiten.
 * - 301 auf Trailing-Slash-Form für Verzeichnisrouten (/presse -> /presse/ -> dist/presse/index.html).
 * - Cache-Control: immutable für gehashte Assets (/_astro/) und Fonts, kurz für /bilder/ und /logo/,
 *   no-cache für HTML/XML/TXT, sonst eine Stunde.
 * - gzip oder Brotli fuer Textformate, je nach Accept-Encoding des Browsers (F11, 2026-10-27).
 *   Vorher ging alles unkomprimiert raus, die Startseite mit 85 KB statt rund 15 KB.
 * - ETag + Last-Modified + 304, Range-Anfragen (206, fuer Video), Path-Traversal-Schutz, nur GET/HEAD (sonst 405).
 * - 404 über dist/404.html, falls vorhanden, sonst Text-Fallback.
 *
 * - POST /api/formular: nimmt Kontakt-, Chefslist- und Newsletter-Formular entgegen und schickt eine Mail
 *   ueber die Brevo-HTTP-API (F3, 2026-10-23). Umgebungsvariablen:
 *     BREVO_API_KEY    Pflicht, Brevo "API keys" (v3), ohne Key antwortet der Endpunkt 503
 *     FORM_TO          Empfaenger, Default info@albert-wilts.de
 *     FORM_FROM_EMAIL  Absender, muss in Brevo als Sender/Domain verifiziert sein, Default website@albert-wilts.de
 *     FORM_FROM_NAME   Absendername, Default "Albert Wilts Website"
 *     BREVO_API_URL    nur fuer Tests (lokaler Mock), Default https://api.brevo.com/v3/smtp/email
 *     LISTMONK_URL     Basis-URL der Listmonk-Instanz; nur fuer die Newsletter-Anmeldung
 *     LISTMONK_LIST_UUID  UUID der Liste, in die eingetragen wird (Double-Opt-in dort einstellen)
 *   Keepalive: woechentliche Leseabfrage, damit der Schluessel nicht nach 90 Tagen Inaktivitaet verfaellt.
 *   Schutz: Rechenzentrums-Sperre (siehe RZ), Honeypot-Felder _gotcha und geburtstag, Spampunkte (Zeitfalle _ts und Links im Freitext, siehe spamPunkte),
 *           Groessenlimit 32 KB, Ratenbegrenzung 8 Anfragen je IP und 10 Minuten,
 *           Notbremse gegen Mail-Bombing (Versandgrenzen, eine Newsletter-Bestaetigung je Adresse und Tag, siehe VERSAND),
 *   Pflichtfelder und E-Mail-Format je Formulartyp. Antwort JSON bei Accept: application/json,
 *   sonst eine kleine HTML-Bestaetigungsseite (Formular ohne JavaScript).
 *
 * - 301 Legacy-Redirects der alten WordPress-Seite auf die inhaltlich naechste neue Seite,
 *   siehe LEGACY. Ersetzt die urspruengliche Entscheidung, auf eine solche Tabelle zu verzichten:
 *   nach dem Livegang am 27.10.2026 liefen sieben indexierte Adressen ins Leere.
 */
import http from 'node:http';
import zlib from 'node:zlib';
import { createReadStream, statSync } from 'node:fs';
import { stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PORT = Number(process.env.PORT || 3000);
const DIST = path.join(path.dirname(fileURLToPath(import.meta.url)), 'dist');
const CANONICAL_HOST = 'albert-wilts.de';

// Bestellschluss der Weihnachtsvorbestellung, dieselbe Quelle wie fuer Popup, Teaser und
// Saisonhinweis. Hier zur Laufzeit geprueft, nicht beim Build: die Weiterleitung greift
// damit zum Stichtag, auch wenn danach kein Deploy laeuft.
// Dynamischer Import mit Auffanglinie: fehlt die Datei einmal im Image, bleibt nur die
// Weiterleitung aus. Der Server startet trotzdem, die Seite ist dann weiter erreichbar.
let bestellschluss = null;
try {
  ({ bestellschluss } = await import('./src/data/weihnachten.js'));
} catch (e) {
  console.warn('Bestellschluss nicht lesbar, Weihnachts-Weiterleitung bleibt aus:', e.message);
}
const vorbestellungVorbei = () => bestellschluss !== null && new Date() >= bestellschluss;

// Adressen der alten WordPress-Seite, die bis zum 27.10.2026 lief. Quelle ist deren
// wp-sitemap.xml, am 27.10.2026 ueber die alte Server-IP abgerufen, abgeglichen mit dem
// Google-Index. Ziel ist jeweils die inhaltlich naechste neue Seite, damit Besucher und
// Suchmaschinen nicht auf 404 laufen. Schluessel ohne Schlussstrich, der Vergleich
// normalisiert darauf.
const LEGACY = new Map([
  ['/belieferung',                   '/fuer-gewerbekunden/'],  // Grosshandel, Sortiment, Bestellung per App
  ['/standorte',                     '/wochenmarkt/'],         // war die Uebersicht Wochenmarkt und Ladenverkauf
  ['/ladenverkauf-in-upgant-schott', '/ladenverkauf/'],
  ['/wochenmarkt-in-emden',          '/wochenmarkt/'],
  ['/our-menu',                      '/aktuelle-angebote/'],   // Ladenangebote der Woche (bis 07.11.2026 auf /ladenverkauf/, solange die Angebotsseite ausgeblendet war)
  ['/screenshot',                    '/aktuelle-angebote/'],   // derselbe Inhalt wie /our-menu
  ['/contact',                       '/kontakt/'],
  // Keine /angebote*-Pfade: die gab es auf der alten Site nie, die Suchanfrage
  // "wilts angebote" fuehrte auf /our-menu (Search Console, 09.11.2026).
]);

const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.webp': 'image/webp', '.avif': 'image/avif', '.ico': 'image/x-icon', '.woff': 'font/woff', '.woff2': 'font/woff2',
  '.pdf': 'application/pdf', '.webmanifest': 'application/manifest+json',
  '.mp4': 'video/mp4', '.webm': 'video/webm',
};

// Nur Textformate lohnen die Kompression. Bilder, Video und woff2 sind bereits komprimiert,
// ein zweiter Durchgang kostet CPU und bringt nichts.
const KOMPRIMIERBAR = new Set(['.html', '.css', '.js', '.mjs', '.json', '.xml', '.txt', '.svg']);
// Unter dieser Groesse lohnt es nicht: gzip haengt einen Kopf an und macht kleine Dateien
// groesser, gemessen am 27.10.2026 an robots.txt (75 Bytes roh, 91 Bytes gzip).
const KOMPRESSION_AB = 1024;

// Brotli spart gegenueber gzip noch einmal rund 15 Prozent, kann aber nicht jeder Browser.
function encodingWaehlen(req) {
  const a = (req.headers['accept-encoding'] || '').toLowerCase();
  if (/(^|,)\s*br\s*(,|;|$)/.test(a)) return 'br';
  if (/(^|,)\s*gzip\s*(,|;|$)/.test(a)) return 'gzip';
  return null;
}

function cacheControl(urlPath, ext) {
  if (urlPath.startsWith('/_astro/') || ext === '.woff2' || ext === '.woff') return 'public, max-age=31536000, immutable';
  if (urlPath.startsWith('/bilder/') || urlPath.startsWith('/logo/')) return 'public, max-age=300';
  if (urlPath.startsWith('/video/')) return 'public, max-age=86400';
  if (ext === '.html' || ext === '.xml' || ext === '.txt') return 'no-cache';
  return 'public, max-age=3600';
}

// Sicherheits-Header für jede Antwort (2026-12-05). Bis dahin ging nur nosniff raus, kein HSTS, keine CSP.
// CSP mit 'unsafe-inline' für Skripte und Styles: Astro 6 schreibt die Seitenskripte inline in jede Seite, dazu
// kommen gut 2000 style-Attribute. Die Liste begrenzt trotzdem, woher nachgeladen wird: Google Analytics (erst nach
// Einwilligung, ConsentBanner.astro), Google-Maps-Karten (iframe nach Einwilligung, kontakt, ladenverkauf, box,
// wochenmarkt). Font Awesome von cdnjs ist seit 2026-12-05 raus (Inline-SVG). Neue Fremdquelle = hier eintragen,
// sonst blockt der Browser sie.
// Strikte Variante ohne 'unsafe-inline' siehe _system/web/BLUEPRINT.md, E6.
// HSTS nur hinter HTTPS (x-forwarded-proto von Traefik) und ohne includeSubDomains: nicht jede Subdomain hat TLS.
const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-Frame-Options': 'SAMEORIGIN',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), interest-cohort=()',
  'Content-Security-Policy': [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline' https://*.googletagmanager.com",
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self'",
    "img-src 'self' data: https://*.google-analytics.com https://*.googletagmanager.com",
    "connect-src 'self' https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com",
    // maps.google.com/maps?output=embed leitet auf www.google.com/maps/embed weiter
    "frame-src https://maps.google.com https://www.google.com",
    "object-src 'none'",
    "frame-ancestors 'self'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; '),
};
const HSTS = 'max-age=31536000';

function redirect(res, location, status = 301) {
  res.writeHead(status, { Location: location, 'Cache-Control': 'no-cache', 'Content-Length': '0' });
  res.end();
}

async function fileInfo(filePath) {
  try {
    const s = await stat(filePath);
    return s.isFile() ? s : null;
  } catch {
    return null;
  }
}

function send404(req, res) {
  const notFound = path.join(DIST, '404.html');
  const s = (() => { try { return statSync(notFound); } catch { return null; } })();
  if (s && s.isFile()) {
    res.writeHead(404, { 'Content-Type': MIME['.html'], 'Content-Length': s.size, 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff' });
    if (req.method === 'HEAD') return res.end();
    return createReadStream(notFound).pipe(res);
  }
  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff' });
  res.end('Seite nicht gefunden.');
}

// ---------------------------------------------------------------------------------------------
// Formularversand ueber Brevo
// ---------------------------------------------------------------------------------------------
// Newsletter laeuft nicht ueber Mail an Wilts, sondern ueber die selbst gehostete Listmonk-Instanz.
// Wichtig: Die Liste muss in Listmonk oeffentlich ("public") und auf Double-Opt-in gestellt sein.
// Eine private Liste beantwortet /api/public/subscription mit 400 "Ungueltige UUID" (gemessen 26.10.2026).
// Deren oeffentlicher Endpunkt loest die Bestaetigungsmail (Double-Opt-in) selbst aus, sofern die Liste
// so eingestellt ist. CORS erlaubt kein Absenden aus dem Browser, deshalb geht die Anfrage ueber diesen
// Server. Variablen: LISTMONK_URL, LISTMONK_LIST_UUID (F8, 2026-10-26).
const LISTMONK = {
  url: (process.env.LISTMONK_URL || '').replace(/\/$/, ''),
  liste: process.env.LISTMONK_LIST_UUID || '',
};

const FORM = {
  to: process.env.FORM_TO || 'info@albert-wilts.de',
  fromEmail: process.env.FORM_FROM_EMAIL || 'website@albert-wilts.de',
  fromName: process.env.FORM_FROM_NAME || 'Albert Wilts Website',
  apiKey: process.env.BREVO_API_KEY || '',
  apiUrl: process.env.BREVO_API_URL || 'https://api.brevo.com/v3/smtp/email',
  maxBytes: 32 * 1024,
  rateLimit: 8,
  rateWindowMs: 10 * 60 * 1000,
};
const FORMULARE = {
  kontakt: {
    betreff: (d) => `Anfrage über die Website: ${d.anliegen || 'Kontakt'}`,
    pflicht: ['name', 'email', 'nachricht', 'datenschutz'],
    felder: [['name', 'Name'], ['firma', 'Firma'], ['email', 'E-Mail'], ['telefon', 'Telefon'], ['anliegen', 'Anliegen'], ['nachricht', 'Nachricht']],
    danke: 'Vielen Dank für Ihre Nachricht. Wir melden uns so schnell wie möglich.',
  },
  chefslist: {
    betreff: (d) => `Chefslist-Zugang angefordert: ${d.unternehmen || ''}`,
    pflicht: ['unternehmen', 'bestandskunde', 'name', 'email', 'datenschutz'],
    felder: [['unternehmen', 'Unternehmen'], ['bestandskunde', 'Bereits Kunde'], ['kundennummer', 'Kundennummer'], ['name', 'Name'], ['handy', 'Handynummer'], ['email', 'E-Mail']],
    danke: 'Danke! Wir schicken Ihnen in Kürze Ihren Registrierungscode zu.',
  },
  newsletter: {
    betreff: () => 'Newsletter-Anmeldung über die Website',
    pflicht: ['email', 'vorname', 'nachname'], // Namen seit 2026-12-07, siehe .nl-namen in subpages.css
    felder: [['email', 'E-Mail']],
    danke: 'Fast geschafft. Wir haben Ihnen eine E-Mail geschickt, bitte bestätigen Sie darin Ihre Anmeldung.',
    ziel: 'listmonk',
  },
};
const rateMap = new Map(); // ip -> [timestamps]
function rateOk(ip) {
  const now = Date.now();
  const list = (rateMap.get(ip) || []).filter((t) => now - t < FORM.rateWindowMs);
  if (list.length >= FORM.rateLimit) { rateMap.set(ip, list); return false; }
  list.push(now); rateMap.set(ip, list);
  if (rateMap.size > 5000) for (const [k, v] of rateMap) if (!v.length || now - v[v.length - 1] > FORM.rateWindowMs) rateMap.delete(k);
  return true;
}
// Notbremse gegen Mail-Bombing (2026-12-07). Seit 05.12.2026 traegt ein Bot fremde Adressen in Kontakt- und
// Newsletterformular ein, damit deren Postfaecher mit Bestaetigungsmails volllaufen: am 07.12. 88 Kontaktmails
// ("Test"/"Test") und 242 Bestaetigungsmails ueber Brevo, bei sonst null bis fuenf am Tag. Er besteht Origin- und
// Zeitpruefung und kommt von wechselnden IPs, deshalb greifen hier drei Grenzen, die nicht an der IP haengen:
//   1. dieselbe Adresse loest hoechstens eine Newsletter-Bestaetigung in 24 Stunden aus (Gmail-Punkte und +Zusatz
//      zaehlen nicht, der Bot nutzte eine Adresse in bis zu neun Punkt-Varianten). Nur Newsletter: eine zweite
//      Kontaktnachricht desselben Menschen am selben Tag ist normal und darf nicht still verschwinden,
//   2. jedes Ziel (Brevo-Mail, Listmonk-Anmeldung) sendet hoechstens VERSAND.proStunde bzw. VERSAND.proTag.
//      Darueber bekommt der Besucher die Bitte, anzurufen oder zu mailen, statt einer stillen Bestaetigung,
//   3. Nachricht nur "Test" (Kontakt) oder Vor- bzw. Nachname "Test" (Newsletter) wird still verworfen.
//      Wer das Formular selbst testet: anderen Text schreiben.
// Die Grenzen liegen im Speicher und beginnen nach einem Neustart neu. Das reicht als Bremse, sie ersetzen kein Captcha.
const VERSAND = {
  proStunde: 6,      // echter Hoechstwert vor dem Angriff: drei Kontaktmails oder 15 Anmeldungen an einem Tag
  proTag: 25,
  sperreAdresseMs: 24 * 60 * 60 * 1000,
};
const versandLog = { brevo: [], listmonk: [] }; // ziel -> [timestamps]
const adressLog = new Map();                     // `${formular}:${adresse}` -> timestamp
function adresseNormal(email) {
  let [lokal, domain] = String(email).toLowerCase().split('@');
  if (domain === 'googlemail.com') domain = 'gmail.com';
  lokal = lokal.split('+')[0];
  if (domain === 'gmail.com') lokal = lokal.replace(/\./g, '');
  return `${lokal}@${domain}`;
}
function adresseFrei(formular, email) {
  const now = Date.now();
  const key = `${formular}:${adresseNormal(email)}`;
  const zuletzt = adressLog.get(key);
  if (zuletzt && now - zuletzt < VERSAND.sperreAdresseMs) return false;
  adressLog.set(key, now);
  if (adressLog.size > 20000) for (const [k, t] of adressLog) if (now - t >= VERSAND.sperreAdresseMs) adressLog.delete(k);
  return true;
}
function versandFrei(ziel) {
  const now = Date.now();
  const list = versandLog[ziel].filter((t) => now - t < 24 * 60 * 60 * 1000);
  versandLog[ziel] = list;
  const stunde = list.filter((t) => now - t < 60 * 60 * 1000).length;
  if (stunde >= VERSAND.proStunde || list.length >= VERSAND.proTag) return false;
  list.push(now);
  return true;
}
const nurTest = (d) => /^\s*test\s*[.!]?\s*$/i.test(d.nachricht || '');

// Rechenzentrums-Sperre (2026-12-07). Der Bot vom Dezember kam von gemieteten Servern: 78 von 88 Einsendungen aus
// einem Netz von Eternity Networks, der Rest ueberwiegend Vultr. Echte Kunden schreiben ueber DSL, Kabel, Glasfaser
// oder Mobilfunk. Formulare aus den Netzen in RZ.asn werden abgewiesen, mit der Bitte anzurufen oder zu mailen.
// Daten: iptoasn.com (Public Domain, PDDL), einmal beim Start und dann taeglich geladen. Gesucht wird lokal, die IP
// des Besuchers verlaesst den Server nicht. Laedt die Liste nicht, ruht die Sperre (Logzeile), Formulare gehen weiter.
// Bewusst NICHT gesperrt: Akamai (36183), Cloudflare (13335), Fastly (54113). Ueber sie laeuft Apples iCloud Private
// Relay, damit wuerden iPhone-Nutzer gesperrt. Nur IPv4, die Datei deckt IPv6 nicht ab.
// Namen geprueft gegen die Datenbank vom 01.11.2026. Neue Netze aus dem Log ergaenzen: Zeile "Rechenzentrum AS...".
const RZ = {
  quelle: process.env.RZ_QUELLE || 'https://iptoasn.com/data/ip2asn-v4.tsv.gz',
  asn: new Map([
    [16509, 'Amazon'], [14618, 'Amazon'], [8075, 'Microsoft'], [396982, 'Google Cloud'], [31898, 'Oracle Cloud'],
    [14061, 'DigitalOcean'], [20473, 'Vultr'], [63949, 'Linode'], [24940, 'Hetzner'], [213230, 'Hetzner Cloud'],
    [16276, 'OVH'], [51167, 'Contabo'], [40021, 'Contabo'], [12876, 'Scaleway'], [197540, 'netcup'], [9009, 'M247'],
    [60781, 'Leaseweb'], [28753, 'Leaseweb'], [45102, 'Alibaba Cloud'], [132203, 'Tencent Cloud'], [136907, 'Huawei Cloud'],
    [36352, 'ColoCrossing'], [53667, 'FranTech'], [62240, 'Clouvider'], [46606, 'Unified Layer'],
    [212743, 'Eternity'], [57169, 'EDIS'], [207483, 'Netvia'],
  ]),
  bereiche: null, // { start, ende, asn } als Uint32Array, nach start sortiert
};
function ipZahl(ip) {
  const teile = String(ip).replace(/^::ffff:/, '').split('.');
  if (teile.length !== 4) return -1;
  let n = 0;
  for (const t of teile) { const v = Number(t); if (!/^\d{1,3}$/.test(t) || v > 255) return -1; n = n * 256 + v; }
  return n;
}
async function rzLaden() {
  try {
    const r = await fetch(RZ.quelle, { signal: AbortSignal.timeout(120000) });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const gz = Buffer.from(await r.arrayBuffer());
    const text = (await new Promise((ok, nein) => zlib.gunzip(gz, (e, b) => (e ? nein(e) : ok(b))))).toString('utf8');
    const liste = [];
    for (const zeile of text.split('\n')) {
      const [von, bis, asn] = zeile.split('\t', 3);
      if (!RZ.asn.has(Number(asn))) continue;
      const a = ipZahl(von), b = ipZahl(bis);
      if (a >= 0 && b >= a) liste.push([a, b, Number(asn)]);
    }
    if (liste.length < 1000) throw new Error(`nur ${liste.length} Bereiche, Datei unvollstaendig?`);
    liste.sort((x, y) => x[0] - y[0]);
    RZ.bereiche = { start: Uint32Array.from(liste, (x) => x[0]), ende: Uint32Array.from(liste, (x) => x[1]), asn: Uint32Array.from(liste, (x) => x[2]) };
    console.log(`rechenzentren: ${liste.length} Adressbereiche geladen`);
  } catch (e) {
    console.error('rechenzentren: Liste nicht geladen,', RZ.bereiche ? 'alte Liste bleibt' : 'Sperre ruht', e.message);
  }
}
function rechenzentrum(ip) {
  const b = RZ.bereiche, v = ipZahl(ip);
  if (!b || v < 0) return null;
  let lo = 0, hi = b.start.length - 1, i = -1;
  while (lo <= hi) { const m = (lo + hi) >> 1; if (b.start[m] <= v) { i = m; lo = m + 1; } else hi = m - 1; }
  return i >= 0 && v <= b.ende[i] ? b.asn[i] : null;
}
rzLaden();
setInterval(rzLaden, 24 * 60 * 60 * 1000).unref();

// Spamerkennung (F9, 2026-10-27). Am 27.10.2026 kam vier Stunden nach dem Livegang Linkspam
// ueber /kontakt/ durch: der Honeypot greift nur bei Bots, die blind alle Felder ausfuellen.
// Einzelne Signale sind zu unscharf fuer eine harte Ablehnung, deshalb Punkte ab SPAM.schwelle.
// Ein Mensch ohne JavaScript hat nur den fehlenden Zeitstempel und bleibt damit unter der Schwelle.
const SPAM = {
  schwelle: 2,
  minSekunden: 3,      // schneller tippt niemand ein Formular aus
  maxStunden: 24,      // aelterer Zeitstempel: Seite lag lange offen oder wurde gefaelscht
};
function spamPunkte(d, { ohneOrigin = false } = {}) {
  let punkte = 0;
  const gruende = [];
  // Browser schicken bei jedem POST einen Origin-Header mit, auch ohne JavaScript (2026-12-05)
  if (ohneOrigin) { punkte += 1; gruende.push('kein Origin-Header'); }
  // Zeitfalle: _ts setzt das Layout-Skript beim Laden. Fehlt es, kam die Anfrage nicht ueber
  // das Formular, sondern direkt an den Endpunkt.
  const ts = Number(d._ts || 0);
  if (!ts) { punkte += 1; gruende.push('kein Zeitstempel'); }
  else {
    const sek = (Date.now() - ts) / 1000;
    if (sek < SPAM.minSekunden) { punkte += 2; gruende.push(`abgeschickt nach ${sek.toFixed(1)} s`); }
    else if (sek < 0 || sek > SPAM.maxStunden * 3600) { punkte += 1; gruende.push('Zeitstempel unplausibel'); }
  }
  // Links im Freitext. Eine echte Anfrage an einen Lebensmittel-Grosshandel enthaelt praktisch nie
  // eine URL, Linkspam dagegen immer. Ein einzelner Link bleibt erlaubt, solange sonst nichts auffaellt.
  const text = [d.nachricht, d.name, d.firma, d.unternehmen].filter(Boolean).join(' ');
  const links = (text.match(/https?:\/\/|www\.|\[url|<a\s/gi) || []).length;
  if (links > 1) { punkte += 2; gruende.push(`${links} Links`); }
  else if (links === 1) { punkte += 1; gruende.push('ein Link'); }
  return { punkte, gruende };
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []; let size = 0;
    req.on('data', (c) => { size += c.length; if (size > FORM.maxBytes) { chunks.length = 0; reject(new Error('zu gross')); } else chunks.push(c); });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}
function parseBody(raw, contentType) {
  const d = {};
  if (contentType.includes('application/json')) {
    const j = JSON.parse(raw || '{}');
    for (const [k, v] of Object.entries(j)) d[k] = String(v ?? '').trim().slice(0, 4000);
  } else {
    for (const [k, v] of new URLSearchParams(raw)) d[k] = String(v).trim().slice(0, 4000);
  }
  return d;
}
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function antwort(req, res, status, ok, text, zurueck = '/') {
  const wantsJson = (req.headers.accept || '').includes('application/json');
  if (wantsJson) {
    const body = JSON.stringify({ ok, text });
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Length': Buffer.byteLength(body) });
    return res.end(body);
  }
  const html = `<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${ok ? 'Nachricht gesendet' : 'Senden fehlgeschlagen'} | Albert Wilts</title><style>body{font-family:system-ui,sans-serif;background:#F8F8F8;color:#3B3C42;margin:0;display:grid;place-items:center;min-height:100vh;padding:24px;box-sizing:border-box}main{background:#fff;border:1px solid #E9E9E9;border-radius:6px;padding:32px;max-width:560px}h1{font-size:24px;margin:0 0 12px;color:${ok ? '#4F7146' : '#B23B2E'}}p{font-size:17px;line-height:28px;margin:0 0 20px}a{color:#4F7146;font-weight:700}</style></head><body><main><h1>${ok ? 'Vielen Dank' : 'Das hat nicht geklappt'}</h1><p>${esc(text)}</p><p><a href="${esc(zurueck)}">Zurück zur Seite</a></p></main></body></html>`;
  res.writeHead(status, { 'Content-Type': MIME['.html'], 'Cache-Control': 'no-store', 'Content-Length': Buffer.byteLength(html) });
  res.end(html);
}
async function handleFormular(req, res) {
  const ip = (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').toString().split(',')[0].trim();
  const fallback = 'Das Senden hat nicht geklappt. Rufen Sie uns an unter 04934 91060 oder schreiben Sie an info@albert-wilts.de.';
  // Herkunft (2026-12-05): Browser senden bei jedem POST einen Origin-Header. Kommt er von einem fremden Host, hat
  // eine andere Seite das Formular abgeschickt: ablehnen. Ohne Origin (Skripte, alte Clients) greifen weiter
  // Honeypot und Spampunkte.
  const origin = req.headers.origin;
  if (origin) {
    let originHost = '';
    try { originHost = new URL(origin).host.toLowerCase(); } catch { /* "null" oder kaputt: fremd */ }
    const eigenerHost = String(req.headers.host || '').toLowerCase();
    if (originHost !== eigenerHost && originHost !== CANONICAL_HOST) {
      console.warn(`formular: fremde Herkunft abgewiesen (${originHost || origin})`, ip);
      return antwort(req, res, 403, false, fallback);
    }
  }
  let d;
  try { d = parseBody(await readBody(req), (req.headers['content-type'] || '').toLowerCase()); }
  catch (e) { return antwort(req, res, e.message === 'zu gross' ? 413 : 400, false, fallback); }
  const zurueck = { kontakt: '/kontakt/', chefslist: '/fuer-gewerbekunden/', newsletter: '/' }[d.formular] || '/';
  // hasOwn: sonst wäre formular=constructor ein "Formular" (Object.prototype) und def.pflicht würfe
  const def = Object.hasOwn(FORMULARE, d.formular) ? FORMULARE[d.formular] : null;
  if (!def) return antwort(req, res, 400, false, fallback, zurueck);
  const rzAsn = rechenzentrum(ip);
  if (rzAsn) {
    console.warn(`${d.formular}: Rechenzentrum AS${rzAsn} (${RZ.asn.get(rzAsn)}), abgewiesen`, ip);
    return antwort(req, res, 403, false, fallback, zurueck);
  }
  if (d._gotcha) return antwort(req, res, 200, true, def.danke, zurueck); // Honeypot: still bestaetigen, nichts senden
  // Zweiter Honeypot mit plausiblem Namen (2026-12-07): _gotcha ist der bekannte Formspree-Name, den Bots auslassen.
  // Das Feld "geburtstag" ist fuer Menschen unsichtbar (sub-form-hp), ein Bot, der Formulare ausfuellt, haelt es fuer echt.
  if (d.geburtstag) {
    console.warn(`${d.formular}: Honeypot geburtstag ausgefuellt, verworfen`, ip);
    return antwort(req, res, 200, true, def.danke, zurueck);
  }
  // Wie beim Honeypot still bestaetigen: der Absender soll nicht erfahren, woran die Erkennung haengt,
  // sonst probiert der naechste Versuch gezielt daran vorbei.
  const bewertung = spamPunkte(d, { ohneOrigin: !origin });
  if (bewertung.punkte >= SPAM.schwelle) {
    console.warn(`formular: als Spam verworfen (${bewertung.punkte} Punkte: ${bewertung.gruende.join(', ')})`, ip);
    return antwort(req, res, 200, true, def.danke, zurueck);
  }
  if (!rateOk(ip)) return antwort(req, res, 429, false, 'Zu viele Anfragen in kurzer Zeit. Bitte versuchen Sie es in ein paar Minuten erneut.', zurueck);
  const fehlt = def.pflicht.filter((k) => !d[k]);
  if (fehlt.length) {
    if (d.formular === 'newsletter') console.warn(`newsletter: Pflichtfeld fehlt (${fehlt.join(', ')}), abgewiesen`, ip);
    return antwort(req, res, 422, false, 'Bitte füllen Sie alle Pflichtfelder aus.', zurueck);
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email || '')) return antwort(req, res, 422, false, 'Bitte geben Sie eine gültige E-Mail-Adresse an.', zurueck);
  // Notbremse, siehe VERSAND
  if ((d.formular === 'kontakt' && nurTest(d)) || (d.formular === 'newsletter' && [d.vorname, d.nachname].some((n) => /^\s*test\s*$/i.test(n)))) {
    console.warn(`${d.formular}: nur "Test" eingetragen, verworfen`, ip);
    return antwort(req, res, 200, true, def.danke, zurueck);
  }
  if (d.formular === 'newsletter' && !adresseFrei(d.formular, d.email)) {
    console.warn('newsletter: Adresse in den letzten 24 Stunden schon angemeldet, keine neue Bestaetigung', ip);
    return antwort(req, res, 200, true, def.danke, zurueck);
  }
  const ziel = def.ziel === 'listmonk' ? 'listmonk' : 'brevo';
  if (!versandFrei(ziel)) {
    console.warn(`formular: Versandgrenze ${ziel} erreicht (${VERSAND.proStunde}/h, ${VERSAND.proTag}/Tag), ${d.formular} nicht gesendet`, ip);
    return antwort(req, res, 503, false, fallback, zurueck);
  }
  if (def.ziel === 'listmonk') {
    if (!LISTMONK.url || !LISTMONK.liste) { console.error('newsletter: LISTMONK_URL oder LISTMONK_LIST_UUID fehlt'); return antwort(req, res, 503, false, fallback, zurueck); }
    const name = `${d.vorname} ${d.nachname}`.slice(0, 160);
    try {
      const r = await fetch(`${LISTMONK.url}/api/public/subscription`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ email: d.email, name, list_uuids: [LISTMONK.liste] }),
        signal: AbortSignal.timeout(10000),
      });
      const text = await r.text();
      // Eine bereits eingetragene Adresse meldet Listmonk als Konflikt. Fuer den Besucher ist das kein
      // Fehler, er soll nicht erfahren, wer sonst noch angemeldet ist.
      if (!r.ok && !/bereits|already/i.test(text)) { console.error('newsletter: Listmonk antwortet', r.status, text.slice(0, 300)); return antwort(req, res, 502, false, fallback, zurueck); }
    } catch (e) {
      console.error('newsletter: Listmonk nicht erreichbar', e.message); return antwort(req, res, 502, false, fallback, zurueck);
    }
    return antwort(req, res, 200, true, def.danke, zurueck);
  }

  if (!FORM.apiKey) { console.error('formular: BREVO_API_KEY fehlt, Anfrage nicht gesendet'); return antwort(req, res, 503, false, fallback, zurueck); }
  const zeilen = def.felder.filter(([k]) => d[k]).map(([k, label]) => [label, d[k]]);
  const text = zeilen.map(([l, v]) => `${l}: ${v}`).join('\n') + `\n\nGesendet über albert-wilts.de am ${new Date().toLocaleString('de-DE', { timeZone: 'Europe/Berlin' })}`;
  const html = `<table style="font-family:system-ui,sans-serif;font-size:15px;border-collapse:collapse">${zeilen.map(([l, v]) => `<tr><td style="padding:4px 12px 4px 0;color:#666;vertical-align:top">${esc(l)}</td><td style="padding:4px 0;white-space:pre-wrap">${esc(v)}</td></tr>`).join('')}</table><p style="font-family:system-ui,sans-serif;font-size:13px;color:#888">Gesendet über albert-wilts.de</p>`;
  const payload = {
    sender: { name: FORM.fromName, email: FORM.fromEmail },
    to: [{ email: FORM.to }],
    replyTo: { email: d.email, name: d.name || d.unternehmen || d.email },
    subject: def.betreff(d),
    textContent: text,
    htmlContent: html, // Brevo haengt ein Oeffnungs-Pixel an, auch an reine Textmails (geprueft 24.10.2026); abschaltbar nur in den Brevo-Kontoeinstellungen
    tags: ['website', d.formular],
  };
  try {
    const r = await fetch(FORM.apiUrl, { method: 'POST', headers: { 'api-key': FORM.apiKey, 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(payload), signal: AbortSignal.timeout(10000) });
    if (!r.ok) { console.error('formular: Brevo antwortet', r.status, (await r.text()).slice(0, 300)); return antwort(req, res, 502, false, fallback, zurueck); }
  } catch (e) {
    console.error('formular: Brevo nicht erreichbar', e.message); return antwort(req, res, 502, false, fallback, zurueck);
  }
  return antwort(req, res, 200, true, def.danke, zurueck);
}

// Brevo laesst API-Schluessel nach 90 Tagen ohne Verwendung verfallen. Ein Kontaktformular kann so lange still sein,
// deshalb einmal pro Woche eine harmlose Abfrage (Liste blockierter Kontakte, 1 Eintrag), nur damit der Schluessel aktiv bleibt.
if (FORM.apiKey && !process.env.BREVO_API_URL) {
  const anfassen = () => fetch('https://api.brevo.com/v3/smtp/blockedContacts?limit=1', { headers: { 'api-key': FORM.apiKey }, signal: AbortSignal.timeout(10000) })
    .then((r) => { if (!r.ok) console.error('brevo keepalive:', r.status); })
    .catch((e) => console.error('brevo keepalive:', e.message));
  setTimeout(anfassen, 60 * 1000);
  setInterval(anfassen, 7 * 24 * 60 * 60 * 1000).unref();
}

const server = http.createServer(async (req, res) => {
  // Per setHeader, writeHead führt sie mit den übrigen Headern zusammen: gilt auch für Redirects, 404 und Formular
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) res.setHeader(k, v);
  if (req.headers['x-forwarded-proto'] === 'https') res.setHeader('Strict-Transport-Security', HSTS);
  const host = (req.headers.host || '').split(':')[0].toLowerCase();
  const url = new URL(req.url || '/', `http://${host || CANONICAL_HOST}`);
  const search = url.search || '';

  // www -> non-www, ausschließlich bei exakt www.albert-wilts.de (dev.* bleibt unberührt)
  if (host === `www.${CANONICAL_HOST}`) {
    return redirect(res, `https://${CANONICAL_HOST}${url.pathname}${search}`);
  }

  // Zweitdomain ohne Bindestrich. Zeigt seit November 2026 auf diesen Server (A-Record bei JCC),
  // dauerhaft auf die kanonische Domain, Pfad und Parameter bleiben.
  if (host === 'albertwilts.de' || host === 'www.albertwilts.de') {
    return redirect(res, `https://${CANONICAL_HOST}${url.pathname}${search}`);
  }

  // QR-Codes auf Flyer, Plakat und Bauzaunbanner zum Weihnachtsverkauf 2026 zeigen auf
  // https://weihnachtsaktion.albert-wilts.de/?utm_source=<flyer|plakat|...>&utm_medium=qr&utm_campaign=weihnachtsverkauf-2026
  // 302, weil die Adresse nur fuer die Kampagne lebt. Ziel ist die Newsletter-Aktion auf der
  // Weihnachtsseite, die utm-Parameter bleiben fuer die Auswertung erhalten. Der Pfad zaehlt nicht.
  // Ziel war bis zum 12.12.2026 die Newsletter-Aktion mit der Knabbersalami (#dankeschoen).
  // Der Vorrat ist aufgebraucht, der Abschnitt ist von der Seite entfernt, der Anker liefe
  // ins Leere. Die gedruckten QR-Codes bleiben im Umlauf, deshalb jetzt auf die Vorbestellung
  // und nach dem Bestellschluss auf den Ladenverkauf.
  if (host === `weihnachtsaktion.${CANONICAL_HOST}`) {
    const ziel = vorbestellungVorbei()
      ? `/ladenverkauf/${search}`
      : `/weihnachtsverkauf/${search}#vorbestellen`;
    return redirect(res, `https://${CANONICAL_HOST}${ziel}`, 302);
  }

  // Saisonseite: nach dem Bestellschluss auf den Ladenverkauf. 302, nicht 301, weil die
  // Seite naechstes Jahr wiederkommt und ein 301 dauerhaft in Browser-Caches haengt.
  // Greift auch fuer /weihnachtsverkauf ohne Schlussstrich, vor der Trailing-Slash-Logik,
  // sonst entstuenden zwei Spruenge.
  if (vorbestellungVorbei() && /^\/weihnachtsverkauf\/?$/.test(url.pathname)) {
    return redirect(res, `https://${CANONICAL_HOST}/ladenverkauf/${search}`, 302);
  }

  // Legacy-Redirects vor der Trailing-Slash-Logik, sonst entstuenden zwei Spruenge
  // (/contact -> /contact/ -> /kontakt/).
  const legacyZiel = LEGACY.get(url.pathname.replace(/\/+$/, '').toLowerCase() || '/');
  if (legacyZiel) return redirect(res, `${legacyZiel}${search}`);

  if (url.pathname === '/api/formular') {
    if (req.method !== 'POST') { res.writeHead(405, { Allow: 'POST', 'Content-Length': '0' }); return res.end(); }
    return handleFormular(req, res);
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { Allow: 'GET, HEAD', 'Content-Length': '0' });
    return res.end();
  }

  let pathname;
  try {
    pathname = decodeURIComponent(url.pathname);
  } catch {
    return send404(req, res);
  }

  // Path-Traversal-Schutz
  const safePath = path.normalize(pathname).replace(/^(\.\.[/\\])+/, '');
  const abs = path.join(DIST, safePath);
  if (!abs.startsWith(DIST + path.sep) && abs !== DIST) return send404(req, res);

  // Verzeichnisroute: /presse -> /presse/ (301), /presse/ -> /presse/index.html
  let filePath = abs;
  let info = await fileInfo(filePath);
  if (!info) {
    const asIndex = path.join(abs, 'index.html');
    const idx = await fileInfo(asIndex);
    if (idx) {
      if (!pathname.endsWith('/')) return redirect(res, `${pathname}/${search}`);
      filePath = asIndex;
      info = idx;
    }
  }
  if (!info) return send404(req, res);

  const ext = path.extname(filePath).toLowerCase();
  // Bei Range-Anfragen nicht komprimieren: Byte-Bereiche beziehen sich auf die Rohdatei.
  const enc = (KOMPRIMIERBAR.has(ext) && info.size >= KOMPRESSION_AB && !req.headers.range)
    ? encodingWaehlen(req) : null;
  // Das Encoding gehoert in den ETag, sonst bekommt ein Client vom Cache die falsche Kodierung.
  const etag = `W/"${info.size.toString(16)}-${Math.floor(info.mtimeMs).toString(16)}${enc ? `-${enc}` : ''}"`;
  const lastModified = info.mtime.toUTCString();
  const headers = {
    'Content-Type': MIME[ext] || 'application/octet-stream',
    'Cache-Control': cacheControl(pathname, ext),
    ETag: etag,
    'Last-Modified': lastModified,
    'X-Content-Type-Options': 'nosniff',
  };
  // Vary auch ohne gewaehltes Encoding, damit Caches die Varianten auseinanderhalten.
  if (KOMPRIMIERBAR.has(ext)) headers.Vary = 'Accept-Encoding';
  // Nur die Live-Domain darf in den Index; dev.albert-wilts.de und alle anderen Hosts bekommen noindex (L1, 23.10.2026)
  if (host !== CANONICAL_HOST) headers['X-Robots-Tag'] = 'noindex, nofollow';

  const inm = req.headers['if-none-match'];
  const ims = req.headers['if-modified-since'];
  if ((inm && inm === etag) || (!inm && ims && new Date(ims).getTime() >= Math.floor(info.mtimeMs / 1000) * 1000)) {
    res.writeHead(304, headers);
    return res.end();
  }

  // Range-Anfragen (Video): Safari spielt <video> nur, wenn der Server 206 mit Content-Range liefert.
  if (!enc) headers['Accept-Ranges'] = 'bytes';
  const range = req.headers.range;
  if (range) {
    const m = /^bytes=(\d*)-(\d*)$/.exec(range);
    let start = m && m[1] !== '' ? Number(m[1]) : NaN;
    let end = m && m[2] !== '' ? Number(m[2]) : info.size - 1;
    if (m && m[1] === '' && m[2] !== '') { start = Math.max(0, info.size - Number(m[2])); end = info.size - 1; }
    if (!m || Number.isNaN(start) || start >= info.size || start > end) {
      res.writeHead(416, { 'Content-Range': `bytes */${info.size}` });
      return res.end();
    }
    end = Math.min(end, info.size - 1);
    headers['Content-Range'] = `bytes ${start}-${end}/${info.size}`;
    headers['Content-Length'] = end - start + 1;
    res.writeHead(206, headers);
    if (req.method === 'HEAD') return res.end();
    return createReadStream(filePath, { start, end }).pipe(res);
  }

  if (enc) {
    // Laenge ist vorher nicht bekannt, deshalb chunked statt Content-Length.
    headers['Content-Encoding'] = enc;
    res.writeHead(200, headers);
    if (req.method === 'HEAD') return res.end();
    const packer = enc === 'br'
      // Qualitaet 5 statt der Vorgabe 11: ab etwa 6 kostet jede Stufe deutlich mehr Rechenzeit,
      // ohne dass die Datei nennenswert kleiner wird.
      ? zlib.createBrotliCompress({ params: {
          [zlib.constants.BROTLI_PARAM_QUALITY]: 5,
          [zlib.constants.BROTLI_PARAM_SIZE_HINT]: info.size,
        } })
      : zlib.createGzip({ level: 6 });
    return createReadStream(filePath).pipe(packer).pipe(res);
  }

  headers['Content-Length'] = info.size;
  res.writeHead(200, headers);
  if (req.method === 'HEAD') return res.end();
  createReadStream(filePath).pipe(res);
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`site: serving ${DIST} on :${PORT}`);
});

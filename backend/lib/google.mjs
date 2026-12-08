// Zugang zu den Google-Unternehmensprofilen (Business Profile APIs): Anmeldung per OAuth,
// Standorte auflisten, Bewertungen lesen, Antwort veroeffentlichen.
//
// Warum diese API und nicht die Places API: Places liefert hoechstens fuenf Bewertungen, nach
// "Relevanz" sortiert und ohne Antwort des Inhabers. Eine neue Bewertung samt Text bekommt man
// verlaesslich nur hier (geprueft gegen die Google-Doku am 07.12.2026).
//
// Einrichtung, einmalig (Manuel):
//   1. Google-Cloud-Projekt anlegen, Projektnummer notieren.
//   2. Zugang beantragen: https://support.google.com/business/contact/api_default, Auswahl
//      "Application for Basic API Access", mit der Mail-Adresse, die Inhaber oder Administrator
//      beider Profile ist. Bis zur Freigabe steht das Kontingent auf 0 Anfragen pro Minute,
//      danach auf 300 (Cloud Console, APIs, Kontingente).
//   3. Nach der Freigabe im Projekt aktivieren: "Google My Business API" (Bewertungen, erst nach
//      der Freigabe sichtbar), "My Business Account Management API", "My Business Business
//      Information API".
//   4. OAuth-Zustimmungsbildschirm: Nutzertyp "Intern", wenn das Konto zur Workspace-Organisation
//      gehoert. Bei "Extern" im Status "Test" verfaellt das Refresh-Token nach sieben Tagen
//      (https://developers.google.com/identity/protocols/oauth2#expiration), dann auf
//      "In Produktion" stellen.
//   5. OAuth-Client vom Typ "Webanwendung", Weiterleitungs-URI <PUBLIC_URL>/google/rueckruf.
//   6. GOOGLE_CLIENT_ID und GOOGLE_CLIENT_SECRET als Variablen an die Coolify-App, deployen.
//   7. Im Portal unter Bewertungen "Mit Google verbinden", danach die beiden Standorte zuordnen.
// Nimmt Google die Weiterleitungs-URI der Uebergangsadresse (sslip.io) nicht an: Backend lokal
// starten (PUBLIC_URL=http://localhost:<port>, diese URI am Client eintragen), dort verbinden und
// das Refresh-Token aus data/google.json als GOOGLE_REFRESH_TOKEN an die Coolify-App geben.
//
// Antworten veroeffentlichen verlangt laut Google zusaetzlich, dass im Workspace die Dienste
// Google Suche bzw. Maps und Unternehmensprofil fuer das Konto eingeschaltet sind.
//
// Umgebungsvariablen:
//   GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET   Pflicht fuer die Anbindung
//   GOOGLE_REFRESH_TOKEN                     optional, hat Vorrang vor dem im Portal geholten Token
//   GOOGLE_TEST_BASIS                        nur fuer Tests: http://localhost:<port> eines nachgebauten Google
//                                            (test/google-attrappe.mjs), andere Hosts werden ignoriert
import { readFileSync, writeFileSync, existsSync, renameSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';

const DATA = process.env.DATA_DIR ?? './data';
const DATEI = join(DATA, 'google.json');
mkdirSync(DATA, { recursive: true });

// Nur lokale Adressen: ein Tippfehler in der Umgebung darf keine Tokens an einen fremden Host schicken
const TEST = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/?$/.test(process.env.GOOGLE_TEST_BASIS ?? '') ? process.env.GOOGLE_TEST_BASIS.replace(/\/$/, '') : '';
const URLS = TEST
  ? { anmeldung: `${TEST}/oauth/auth`, token: `${TEST}/oauth/token`, konten: `${TEST}/konten/v1`, standorte: `${TEST}/standorte/v1`, bewertungen: `${TEST}/bewertungen/v4` }
  : {
      anmeldung: 'https://accounts.google.com/o/oauth2/v2/auth',
      token: 'https://oauth2.googleapis.com/token',
      konten: 'https://mybusinessaccountmanagement.googleapis.com/v1',
      standorte: 'https://mybusinessbusinessinformation.googleapis.com/v1',
      bewertungen: 'https://mybusiness.googleapis.com/v4',
    };
const SCOPE = 'https://www.googleapis.com/auth/business.manage';
export const ANTWORT_MAX_BYTES = 4096; // ReviewReply.comment, laut Referenz in Bytes, nicht Zeichen

// ── Ablage ─────────────────────────────────────────────────────────────────
// data/google.json: { refreshToken, verbundenAm, standorte: { wilts, box }, standortTitel: {...} }
export function ladeGoogle() {
  return existsSync(DATEI) ? JSON.parse(readFileSync(DATEI, 'utf8')) : {};
}
function speichereGoogle(g) {
  writeFileSync(DATEI + '.tmp', JSON.stringify(g, null, 2), { mode: 0o600 });
  renameSync(DATEI + '.tmp', DATEI);
}

export const konfiguriert = () => Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
const refreshToken = () => process.env.GOOGLE_REFRESH_TOKEN || ladeGoogle().refreshToken || '';
export const verbunden = () => konfiguriert() && Boolean(refreshToken());

// ── Anmeldung ──────────────────────────────────────────────────────────────
// Der Rueckruf von Google kommt ohne Sitzungs-Cookie an (SameSite=Strict), deshalb weist er sich
// ueber "state" aus: ein Zufallswert, den nur eine angemeldete Sitzung anlegen kann, einmal
// gueltig, zehn Minuten lang.
const offeneAnmeldungen = new Map(); // state -> ablauf
export function anmeldeUrl(publicUrl) {
  if (!konfiguriert()) throw new Error('GOOGLE_CLIENT_ID oder GOOGLE_CLIENT_SECRET fehlt');
  const state = randomBytes(24).toString('hex');
  for (const [k, t] of offeneAnmeldungen) if (t < Date.now()) offeneAnmeldungen.delete(k);
  offeneAnmeldungen.set(state, Date.now() + 10 * 60_000);
  const q = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID,
    redirect_uri: `${publicUrl}/google/rueckruf`,
    response_type: 'code',
    scope: SCOPE,
    access_type: 'offline', // sonst kein Refresh-Token
    prompt: 'consent',      // Google gibt das Refresh-Token nur bei der ersten Zustimmung, damit jedes Mal
    state,
  });
  return `${URLS.anmeldung}?${q}`;
}

export async function schliesseAnmeldungAb({ state, code }, publicUrl) {
  const ablauf = offeneAnmeldungen.get(state ?? '');
  offeneAnmeldungen.delete(state ?? '');
  if (!ablauf || ablauf < Date.now()) throw new Error('Anmeldung abgelaufen oder nicht von hier gestartet. Bitte im Portal neu verbinden.');
  if (!code) throw new Error('Google hat keinen Code geliefert');
  const t = await tokenAnfrage({ code, redirect_uri: `${publicUrl}/google/rueckruf`, grant_type: 'authorization_code' });
  if (!t.refresh_token) throw new Error('Google hat kein Refresh-Token geliefert. Zugriff unter myaccount.google.com/permissions entfernen und neu verbinden.');
  speichereGoogle({ ...ladeGoogle(), refreshToken: t.refresh_token, verbundenAm: new Date().toISOString() });
  zugriff = { token: t.access_token, bis: Date.now() + (t.expires_in - 60) * 1000 };
}

export function trenne() {
  const { refreshToken: _weg, verbundenAm: _auch, ...rest } = ladeGoogle();
  speichereGoogle(rest);
  zugriff = null;
}

async function tokenAnfrage(felder) {
  const r = await fetch(URLS.token, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: process.env.GOOGLE_CLIENT_ID, client_secret: process.env.GOOGLE_CLIENT_SECRET, ...felder }),
    signal: AbortSignal.timeout(20_000),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    // invalid_grant: Token widerrufen oder (Status "Test") nach sieben Tagen verfallen
    const grund = j.error === 'invalid_grant' ? 'Zugang abgelaufen oder widerrufen, im Portal neu mit Google verbinden' : (j.error_description ?? j.error ?? `HTTP ${r.status}`);
    throw new Error(`Google-Anmeldung: ${grund}`);
  }
  return j;
}

let zugriff = null; // { token, bis }
async function zugriffstoken() {
  if (zugriff && zugriff.bis > Date.now()) return zugriff.token;
  const rt = refreshToken();
  if (!rt) throw new Error('Nicht mit Google verbunden');
  const t = await tokenAnfrage({ refresh_token: rt, grant_type: 'refresh_token' });
  zugriff = { token: t.access_token, bis: Date.now() + (t.expires_in - 60) * 1000 };
  return zugriff.token;
}

async function api(url, { method = 'GET', body } = {}) {
  const r = await fetch(url, {
    method,
    headers: { Authorization: `Bearer ${await zugriffstoken()}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(30_000),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    const m = j.error?.message ?? `HTTP ${r.status}`;
    // 429 mit Kontingent 0: der API-Zugang ist noch nicht freigegeben
    const zusatz = r.status === 429 || /quota/i.test(m) ? ' (Kontingent: ist der API-Zugang von Google schon freigegeben?)' : r.status === 403 ? ' (Berechtigung: ist das Konto Inhaber oder Administrator des Profils, ist die API im Projekt aktiviert?)' : '';
    throw new Error(`Google ${r.status}: ${m}${zusatz}`);
  }
  return j;
}

// ── Standorte ──────────────────────────────────────────────────────────────
/** Alle Standorte, die das verbundene Konto sieht. standort ist der Schluessel fuer die Bewertungen. */
export async function standorte() {
  const liste = [];
  let seite = '';
  do {
    const k = await api(`${URLS.konten}/accounts?pageSize=20${seite ? `&pageToken=${encodeURIComponent(seite)}` : ''}`);
    for (const konto of k.accounts ?? []) {
      let s = '';
      do {
        const l = await api(`${URLS.standorte}/${konto.name}/locations?readMask=name,title,storefrontAddress,metadata&pageSize=100${s ? `&pageToken=${encodeURIComponent(s)}` : ''}`);
        for (const ort of l.locations ?? []) {
          const a = ort.storefrontAddress;
          liste.push({
            standort: `${konto.name}/${ort.name}`, // accounts/{id}/locations/{id}
            titel: ort.title ?? ort.name,
            adresse: a ? [...(a.addressLines ?? []), [a.postalCode, a.locality].filter(Boolean).join(' ')].filter(Boolean).join(', ') : '',
            konto: konto.accountName ?? konto.name,
            mapsUri: ort.metadata?.mapsUri ?? '',
          });
        }
        s = l.nextPageToken ?? '';
      } while (s);
    }
    seite = k.nextPageToken ?? '';
  } while (seite);
  return liste;
}

export function ordneStandorteZu(zuordnung, titel = {}) {
  for (const v of Object.values(zuordnung)) if (v && !/^accounts\/[\w-]+\/locations\/[\w-]+$/.test(v)) throw new Error(`Ungültiger Standort ${v}`);
  speichereGoogle({ ...ladeGoogle(), standorte: zuordnung, standortTitel: titel });
}

// ── Bewertungen ────────────────────────────────────────────────────────────
const STERNE = { ONE: 1, TWO: 2, THREE: 3, FOUR: 4, FIVE: 5 };

/** Alle Bewertungen eines Standorts, neueste Aenderung zuerst. vollstaendig ist false, wenn die
 * Seitengrenze erreicht wurde (dann darf aus "fehlt in der Liste" nicht "geloescht" werden). */
export async function bewertungen(standort, { maxSeiten = 40 } = {}) {
  const liste = [];
  let seite = '', n = 0, kopf = {};
  do {
    const j = await api(`${URLS.bewertungen}/${standort}/reviews?pageSize=50&orderBy=${encodeURIComponent('updateTime desc')}${seite ? `&pageToken=${encodeURIComponent(seite)}` : ''}`);
    if (!n) kopf = { durchschnitt: j.averageRating ?? null, anzahl: j.totalReviewCount ?? null };
    for (const b of j.reviews ?? []) {
      liste.push({
        id: b.reviewId,
        name: b.name, // accounts/{id}/locations/{id}/reviews/{id}, Adresse fuer die Antwort
        autor: b.reviewer?.isAnonymous ? 'Anonym' : (b.reviewer?.displayName ?? 'Unbekannt'),
        sterne: STERNE[b.starRating] ?? null,
        text: b.comment ?? '',
        erstellt: b.createTime,
        geaendert: b.updateTime,
        antwort: b.reviewReply ? { text: b.reviewReply.comment ?? '', zeit: b.reviewReply.updateTime ?? null, zustand: b.reviewReply.reviewReplyState ?? null } : null,
      });
    }
    seite = j.nextPageToken ?? '';
    n++;
  } while (seite && n < maxSeiten);
  return { ...kopf, bewertungen: liste, vollstaendig: !seite };
}

/** Antwort des Inhabers anlegen oder ersetzen. Liefert den Stand, wie Google ihn zurueckgibt. */
export async function antworte(name, text) {
  if (!/^accounts\/[\w-]+\/locations\/[\w-]+\/reviews\/[\w-]+$/.test(name)) throw new Error('Ungültige Bewertungsadresse');
  if (Buffer.byteLength(text, 'utf8') > ANTWORT_MAX_BYTES) throw new Error(`Antwort zu lang, Google erlaubt ${ANTWORT_MAX_BYTES} Bytes`);
  const j = await api(`${URLS.bewertungen}/${name}/reply`, { method: 'PUT', body: { comment: text } });
  return { text: j.comment ?? text, zeit: j.updateTime ?? new Date().toISOString(), zustand: j.reviewReplyState ?? null };
}

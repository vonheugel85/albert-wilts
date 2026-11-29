// Anmeldung am Backend: Formular statt HTTP-Basic-Auth.
//
// Grund: Basic Auth zeigt manche eingebettete Browser (etwa die Browserflaeche der Claude-App)
// nur als Fehlerseite ohne Eingabefeld, und das Browserfenster laesst sich nicht im CI gestalten.
//
// Sitzung als signiertes Cookie ohne Serverspeicher: "<ablauf>.<hmac>". Schluessel ist aus
// BACKEND_PASSWORT abgeleitet, ein neues Passwort meldet also alle Sitzungen ab. Ueberlebt
// Neustarts und Deploys. HttpOnly, SameSite=Strict, Secure bei https.
//
// Basic Auth bleibt fuer Skripte und Tests gueltig (Header wird geprueft), der Browser wird aber
// nie mehr danach gefragt (kein WWW-Authenticate).
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

const COOKIE = 'aw_sitzung';
const DAUER_TAGE = 30;

const sha = (s) => createHash('sha256').update(s).digest();
export const passwortStimmt = (eingabe, passwort) => timingSafeEqual(sha(String(eingabe ?? '')), sha(passwort));

function schluessel(passwort) {
  return sha(`albert-wilts-backend-sitzung:${passwort}`);
}

export function neueSitzung(passwort, publicUrl) {
  const ablauf = Date.now() + DAUER_TAGE * 86400_000;
  const sig = createHmac('sha256', schluessel(passwort)).update(String(ablauf)).digest('hex');
  const secure = publicUrl.startsWith('https://') ? '; Secure' : '';
  return `${COOKIE}=${ablauf}.${sig}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${DAUER_TAGE * 86400}${secure}`;
}

export function sitzungLoeschen(publicUrl) {
  const secure = publicUrl.startsWith('https://') ? '; Secure' : '';
  return `${COOKIE}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0${secure}`;
}

export function sitzungGueltig(req, passwort) {
  const m = new RegExp(`(?:^|;\\s*)${COOKIE}=(\\d+)\\.([0-9a-f]{64})`).exec(req.headers.cookie ?? '');
  if (!m) return false;
  if (Number(m[1]) < Date.now()) return false;
  const soll = createHmac('sha256', schluessel(passwort)).update(m[1]).digest();
  return timingSafeEqual(Buffer.from(m[2], 'hex'), soll);
}

export function basicGueltig(req, passwort) {
  const m = /^Basic (.+)$/.exec(req.headers.authorization ?? '');
  if (!m) return false;
  const pw = Buffer.from(m[1], 'base64').toString('utf8').split(':').slice(1).join(':');
  return passwortStimmt(pw, passwort);
}

/** Nur eigene, relative Pfade als Ziel nach der Anmeldung (kein offener Redirect). */
export function sicheresZiel(weiter) {
  return typeof weiter === 'string' && /^\/(?!\/)[\w\-./?=&%]*$/.test(weiter) ? weiter : '/';
}

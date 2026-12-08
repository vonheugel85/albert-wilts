// Nachgebautes Google fuer lokale Tests der Bewertungen: Anmeldung, Standorte, Bewertungen, Antwort.
// Bildet nur nach, was lib/google.mjs benutzt (Feldnamen laut Google-Referenz, Stand 07.12.2026).
//
// Aufruf: node test/google-attrappe.mjs [port]      Default 8092
// Backend dazu starten mit GOOGLE_TEST_BASIS=http://localhost:8092, GOOGLE_CLIENT_ID=test, GOOGLE_CLIENT_SECRET=test
// Steuerung:  POST /steuerung/neu?ort=11|22  JSON { autor, sterne, text }   legt eine neue Bewertung an
//             GET  /steuerung/stand                                           zeigt Antworten und Zaehler
import http from 'node:http';

const PORT = Number(process.argv[2] ?? 8092);
const STERNE = ['', 'ONE', 'TWO', 'THREE', 'FOUR', 'FIVE'];
let lfd = 0;
const neu = (ort, autor, sterne, text, tag, antwort) => {
  const id = `AbFvOq${String(++lfd).padStart(4, '0')}-${ort}_x`;
  return { name: `accounts/1/locations/${ort}/reviews/${id}`, reviewId: id, reviewer: { displayName: autor, isAnonymous: false }, starRating: STERNE[sterne], ...(text ? { comment: text } : {}), createTime: `${tag}T10:00:00Z`, updateTime: `${tag}T10:00:00Z`, ...(antwort ? { reviewReply: { comment: antwort, updateTime: `${tag}T15:00:00Z`, reviewReplyState: 'APPROVED' } } : {}) };
};
const orte = {
  11: { title: 'Albert Wilts e.K.', adresse: ['Hansestraße 4'], reviews: [
    neu(11, 'Erik G.', 5, 'Immer einen Besuch wert, wenn man frisches Fleisch oder Gemüse braucht. Sehr freundliche Mitarbeiter.', '2026-01-10', 'Hallo Erik G., vielen Dank. Ihr Team von Albert Wilts'),
    neu(11, 'Richard S.', 5, 'Sehr gutes Angebot an Wild und Geflügel', '2025-12-06'),
    neu(11, 'Nicole U.', 5, '', '2025-03-30'),
    // 60 weitere, damit das Blaettern (50 je Seite) mitgetestet wird
    ...Array.from({ length: 60 }, (_, i) => neu(11, `Gast ${i + 1}`, 4 + (i % 2), 'Gute Ware.', `2024-${String((i % 12) + 1).padStart(2, '0')}-15`, 'Vielen Dank. Ihr Team von Albert Wilts')),
  ] },
  22: { title: 'Wilts Box 24/7', adresse: ['Hansestraße 4'], reviews: [neu(22, 'Jan B.', 5, 'Praktisch, auch sonntags.', '2026-05-02')] },
};
const zaehler = { token: 0, liste: 0, antworten: [] };

const json = (res, code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(obj)); };
const koerper = (req) => new Promise((ok) => { let b = ''; req.on('data', (c) => (b += c)); req.on('end', () => ok(b)); });

http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  const p = url.pathname;
  if (p === '/oauth/auth') { // stimmt sofort zu, wie ein Klick auf "Zulassen"
    const ziel = new URL(url.searchParams.get('redirect_uri'));
    ziel.searchParams.set('code', 'testcode');
    ziel.searchParams.set('state', url.searchParams.get('state'));
    ziel.searchParams.set('scope', url.searchParams.get('scope'));
    res.writeHead(302, { Location: ziel.href }); return res.end();
  }
  if (p === '/oauth/token') {
    const f = new URLSearchParams(await koerper(req));
    zaehler.token++;
    if (f.get('grant_type') === 'authorization_code') return f.get('code') === 'testcode' ? json(res, 200, { access_token: 'zugriff', expires_in: 3599, refresh_token: 'test-refresh' }) : json(res, 400, { error: 'invalid_grant' });
    return f.get('refresh_token') === 'test-refresh' ? json(res, 200, { access_token: 'zugriff', expires_in: 3599 }) : json(res, 400, { error: 'invalid_grant' });
  }
  if (p === '/steuerung/stand') return json(res, 200, { ...zaehler, anzahl: Object.fromEntries(Object.entries(orte).map(([k, o]) => [k, o.reviews.length])) });
  if (p === '/steuerung/neu' && req.method === 'POST') {
    const d = JSON.parse(await koerper(req));
    const b = neu(url.searchParams.get('ort') ?? 11, d.autor, d.sterne, d.text, new Date().toISOString().slice(0, 10));
    b.createTime = b.updateTime = new Date().toISOString();
    orte[url.searchParams.get('ort') ?? 11].reviews.unshift(b);
    return json(res, 200, { reviewId: b.reviewId });
  }
  if (req.headers.authorization !== 'Bearer zugriff') return json(res, 401, { error: { message: 'Request had invalid authentication credentials.' } });
  if (p === '/konten/v1/accounts') return json(res, 200, { accounts: [{ name: 'accounts/1', accountName: 'Testkonto', type: 'PERSONAL' }] });
  if (p === '/standorte/v1/accounts/1/locations') {
    if (!url.searchParams.get('readMask')) return json(res, 400, { error: { message: 'readMask is required' } });
    return json(res, 200, { locations: Object.entries(orte).map(([k, o]) => ({ name: `locations/${k}`, title: o.title, storefrontAddress: { addressLines: o.adresse, postalCode: '26529', locality: 'Upgant-Schott' }, metadata: { mapsUri: 'https://maps.google.com/?cid=1' } })) });
  }
  const liste = /^\/bewertungen\/v4\/accounts\/1\/locations\/(\d+)\/reviews$/.exec(p);
  if (liste && orte[liste[1]]) {
    zaehler.liste++;
    const alle = [...orte[liste[1]].reviews].sort((a, b) => b.updateTime.localeCompare(a.updateTime));
    const ab = Number(url.searchParams.get('pageToken') ?? 0), n = Math.min(Number(url.searchParams.get('pageSize') ?? 50), 50);
    return json(res, 200, { reviews: alle.slice(ab, ab + n), averageRating: 4.5, totalReviewCount: alle.length, ...(ab + n < alle.length ? { nextPageToken: String(ab + n) } : {}) });
  }
  const antwort = /^\/bewertungen\/v4\/(accounts\/1\/locations\/(\d+)\/reviews\/([\w-]+))\/reply$/.exec(p);
  if (antwort && req.method === 'PUT') {
    const b = orte[antwort[2]]?.reviews.find((x) => x.reviewId === antwort[3]);
    if (!b) return json(res, 404, { error: { message: 'Requested entity was not found.' } });
    b.reviewReply = { comment: JSON.parse(await koerper(req)).comment, updateTime: new Date().toISOString(), reviewReplyState: 'PENDING' };
    zaehler.antworten.push({ bewertung: b.reviewId, text: b.reviewReply.comment });
    return json(res, 200, b.reviewReply);
  }
  json(res, 404, { error: { message: `Attrappe kennt ${req.method} ${p} nicht` } });
}).listen(PORT, () => console.log(`Google-Attrappe auf Port ${PORT}`));

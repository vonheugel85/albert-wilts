// HTML-Seiten des Backends. Bewusst schlicht: ein Nutzer, wenige Seiten, kein Build-Schritt.
import { ladeEntwurf } from './speicher.mjs';
import { planeGrafiken, stand } from './social.mjs';
import { zuTunAnzahl } from './website-bewertungen.mjs';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const STATUS = {
  wartet: ['Ein Blatt fehlt noch', '#8a6d00', '#fff4cc'],
  bereit: ['Bereit zur Freigabe', '#2f5a27', '#e3efdf'],
  fehler: ['Fehler', '#9b1c1c', '#fde2e2'],
  freigegeben: ['Freigegeben, Deploy läuft', '#1e4f8a', '#e0ecfa'],
  live: ['Live', '#ffffff', '#4F7146'],
  nicht_live: ['Nicht live, Deploy prüfen', '#9b1c1c', '#fde2e2'],
  verworfen: ['Verworfen', '#555', '#eee'],
};
const badge = (s) => {
  const [t, c, b] = STATUS[s] ?? [s, '#333', '#eee'];
  return `<span class="badge" style="color:${c};background:${b}">${esc(t)}</span>`;
};
export const datum = (iso) => iso ? new Date(iso).toLocaleString('de-DE', { timeZone: 'Europe/Berlin', dateStyle: 'short', timeStyle: 'short' }) : '';

// Erscheinungsbild wie albert-wilts.de (site/src/styles/global.css): Caladea fuer Ueberschriften,
// IBM Plex Sans fuer Text, Gruen #4F7146, Orange #EF7F1A fuer Hauptaktionen, Creme #F7F4E5.
// Schriften und Logo liegen als Kopie unter backend/oeffentlich/ (eigene Coolify-App, kein Zugriff auf site/).
const STIL = `
@font-face{font-family:'Caladea';font-weight:400;font-display:swap;src:url('/oeffentlich/fonts/caladea-latin-400-normal.woff2') format('woff2')}
@font-face{font-family:'Caladea';font-weight:700;font-display:swap;src:url('/oeffentlich/fonts/caladea-latin-700-normal.woff2') format('woff2')}
@font-face{font-family:'IBM Plex Sans';font-weight:400;font-display:swap;src:url('/oeffentlich/fonts/ibm-plex-sans-latin-400-normal.woff2') format('woff2')}
@font-face{font-family:'IBM Plex Sans';font-weight:700;font-display:swap;src:url('/oeffentlich/fonts/ibm-plex-sans-latin-700-normal.woff2') format('woff2')}
:root{--gruen:#4F7146;--gruen-dunkel:#3D5A36;--orange:#EF7F1A;--orange-dunkel:#d9700f;--creme:#F7F4E5;--creme-rand:#E8E2CB;
--text:#555555;--ueberschrift:#3B3C42;--leise:#7F7F7F;--rand:#E5E5E5;--flaeche:#F8F8F8;
--sans:'IBM Plex Sans',Arial,Helvetica,sans-serif;--display:'Caladea',Cambria,Georgia,serif}
*{box-sizing:border-box}
body{margin:0;font:17px/1.6 var(--sans);color:var(--text);background:var(--flaeche)}
a{color:var(--gruen)}
h1,h2,h3{font-family:var(--display);color:var(--ueberschrift);font-weight:700}
h1{font-size:30px;line-height:1.25;margin:8px 0 6px}h2{font-size:22px;margin:28px 0 10px}
.kopf{background:#fff;border-bottom:1px solid var(--rand)}
.kopf-innen{max-width:1180px;margin:0 auto;padding:10px 20px;display:flex;align-items:center;gap:16px}
.kopf img{display:block;height:56px;width:auto}
.kopf nav{display:flex;gap:6px 22px;flex-wrap:wrap;margin-right:auto}
.kopf nav a{font-family:var(--display);font-size:20px;color:var(--leise);text-decoration:none;border-bottom:2px solid transparent}
.kopf nav a.aktiv{color:var(--gruen);border-bottom-color:var(--gruen)}
.kopf nav .zahl{display:inline-block;min-width:22px;padding:0 6px;border-radius:11px;background:var(--orange);color:#fff;font:700 13px/22px var(--sans);text-align:center;vertical-align:middle}
.kopf form{margin:0}
.leiste{height:4px;background:var(--gruen)}
main{max-width:1180px;margin:0 auto;padding:20px}
.badge{display:inline-block;padding:2px 10px;border-radius:12px;font-size:13px;font-weight:700}
table{width:100%;border-collapse:collapse;background:#fff;border:1px solid var(--rand)}
td,th{padding:10px 12px;border-bottom:1px solid var(--rand);text-align:left;vertical-align:top}
th{font-size:14px;color:var(--leise);font-weight:400}
.box{background:#fff;border:1px solid var(--rand);border-radius:6px;padding:14px 18px;margin:14px 0}
.fehler li{color:#9b1c1c}.hinweise li{color:#7a5a00}
.raster{display:grid;grid-template-columns:repeat(auto-fill,minmax(320px,1fr));gap:14px}
.kachel{background:#fff;border:1px solid var(--rand);border-radius:6px;padding:14px}
.kachel.mittag{border-color:var(--orange);background:#fff8f0}
.kachel .vorschau h3{margin:0 0 2px;font-size:20px}
.kachel .preis{color:var(--orange);font-weight:700;font-size:22px;font-family:var(--display)}
.kachel .kat{font-size:12px;text-transform:uppercase;letter-spacing:.06em;color:var(--gruen)}
.ort{display:inline-block;font-size:12px;background:var(--creme);border:1px solid var(--creme-rand);border-radius:10px;padding:0 8px;margin-right:4px}
.quelle{font-size:12px;color:var(--leise);font-family:ui-monospace,monospace;margin-top:6px}
label{display:block;font-size:14px;color:var(--text);margin-top:10px}
input[type=text],input[type=password],textarea{width:100%;font:inherit;font-size:16px;padding:8px 10px;border:1px solid #ccc;border-radius:6px;background:#fff;color:var(--ueberschrift)}
input:focus,textarea:focus{outline:2px solid var(--gruen);outline-offset:1px;border-color:var(--gruen)}
textarea{min-height:64px}
.zeile{display:flex;gap:10px}.zeile>*{flex:1}
button{font:inherit;font-size:16px;padding:9px 18px;border-radius:6px;border:1px solid var(--gruen);background:#fff;color:var(--gruen);cursor:pointer}
button:hover{background:#f1f5ef}
button.haupt{background:var(--orange);border-color:var(--orange);color:#fff}button.haupt:hover{background:var(--orange-dunkel)}
button[disabled]{opacity:.4;cursor:not-allowed}
a.knopf{display:inline-block;font-size:16px;padding:9px 18px;border-radius:6px;background:var(--orange);color:#fff;text-decoration:none}a.knopf:hover{background:var(--orange-dunkel)}
button.weg{border-color:#9b1c1c;color:#9b1c1c}button.leise{border-color:var(--rand);color:var(--text);padding:6px 14px;font-size:15px}
.aktionen{display:flex;gap:10px;flex-wrap:wrap;margin:18px 0}
pre{white-space:pre-wrap;font-size:13px;background:var(--flaeche);padding:10px;border-radius:4px}
details summary{cursor:pointer;color:var(--gruen)}
.anmelden{min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px 16px;background:var(--creme)}
.anmelden .karte{background:#fff;border:1px solid var(--creme-rand);border-radius:8px;padding:32px 28px;width:100%;max-width:400px;text-align:center}
.anmelden img{height:110px;width:auto;margin:0 auto 8px;display:block}
.anmelden h1{font-size:26px;margin:4px 0 20px}
.anmelden form{text-align:left}
.anmelden button{width:100%;margin-top:16px}
.anmelden .meldung{background:#fde2e2;color:#9b1c1c;border-radius:6px;padding:8px 12px;font-size:15px;margin-bottom:12px;text-align:left}
@media (max-width:600px){.zeile{flex-direction:column}.kopf img{height:44px}.kopf nav a{font-size:17px}h1{font-size:25px}}
`;

/** bereich: 'angebote' oder 'bewertungen', markiert den Reiter im Kopf. */
export function rahmen(titel, inhalt, bereich = 'angebote') {
  const offen = zuTunAnzahl();
  return `<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><meta name="theme-color" content="#4F7146">
<title>${esc(titel)} · Albert Wilts Backend</title><style>${STIL}</style></head><body>
<header class="kopf"><div class="kopf-innen"><a href="/"><img src="/oeffentlich/logo/albert-wilts-logo.svg" alt="Albert Wilts" width="92" height="56"></a>
<nav><a href="/"${bereich === 'angebote' ? ' class="aktiv"' : ''}>Wochenangebote</a>
<a href="/bewertungen"${bereich === 'bewertungen' ? ' class="aktiv"' : ''}>Bewertungen${offen ? ` <span class="zahl">${offen}</span>` : ''}</a></nav>
<form method="post" action="/abmelden"><button class="leise">Abmelden</button></form></div></header>
<div class="leiste"></div><main>${inhalt}</main></body></html>`;
}

export function anmeldeSeite({ weiter, meldung }) {
  return `<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><meta name="theme-color" content="#4F7146">
<title>Anmelden · Albert Wilts Backend</title><style>${STIL}</style></head><body>
<div class="anmelden"><div class="karte">
<img src="/oeffentlich/logo/albert-wilts-logo.svg" alt="Albert Wilts" width="180" height="110">
<h1>Albert Wilts Portal</h1>
${meldung ? `<div class="meldung">${esc(meldung)}</div>` : ''}
<form method="post" action="/anmelden">
<input type="hidden" name="weiter" value="${esc(weiter)}">
<input type="text" name="benutzer" value="manuel" autocomplete="username" hidden>
<label for="pw">Passwort</label>
<input type="password" id="pw" name="passwort" autocomplete="current-password" required autofocus>
<button class="haupt">Anmelden</button>
</form></div></div></body></html>`;
}

export function uebersicht({ entwuerfe, postfach, meldung }) {
  const zeilen = entwuerfe.map((e) => {
    const w = e.ergebnis?.woche;
    return `<tr><td><a href="/entwurf/${e.freitag}">${esc(w?.zeitraum.label ?? `Woche mit Freitag ${e.freitag}`)}</a></td>
<td>${badge(e.status)}</td><td>${e.blaetter.laden ? 'Laden' : ''}${e.blaetter.laden && e.blaetter.markt ? ', ' : ''}${e.blaetter.markt ? 'Markt' : ''}</td>
<td>${w ? w.angebote.length : ''}</td><td>${datum(e.verlauf?.at(-1)?.zeit)}</td></tr>`;
  }).join('');
  return rahmen('Übersicht', `
${meldung ? `<div class="box">${esc(meldung)}</div>` : ''}
<h1>Wochenangebote</h1>
<div class="box">Postfach: ${postfach.konfiguriert ? `alle ${postfach.minuten} Minuten, letzter Abruf ${esc(datum(postfach.letzter) || 'noch keiner')}${postfach.ergebnis ? `, ${esc(postfach.ergebnis)}` : ''}` : 'nicht eingerichtet (IMAP_HOST, IMAP_USER, IMAP_PASS fehlen)'}
${postfach.konfiguriert ? `<form method="post" action="/postfach" style="display:inline;margin-left:12px"><button>Jetzt abrufen</button></form>` : ''}</div>
<div class="box">Wächter: sieht täglich nach, ob die Angebotsseite leer zu laufen droht, und meldet es per Mail.
<form method="post" action="/waechter" style="display:inline;margin-left:12px"><button>Jetzt nachsehen</button></form></div>
<div style="overflow-x:auto"><table><tr><th>Woche</th><th>Status</th><th>Blätter</th><th>Angebote</th><th>Zuletzt</th></tr>${zeilen || '<tr><td colspan="5">Noch keine Entwürfe.</td></tr>'}</table></div>
<h2>Blätter von Hand hochladen</h2>
<form class="box" method="post" action="/hochladen" enctype="multipart/form-data">
<p style="margin-top:0">Ein oder zwei Docx-Blätter (Laden, Wochenmarkt). Zuordnung zu Woche und Ort erfolgt am Inhalt.</p>
<input type="file" name="blatt" accept=".docx" multiple required> <button class="haupt">Hochladen und auslesen</button></form>`);
}

function kachel(a, i, mittag, quelle) {
  const p = mittag ? 'm' : `a${i}`;
  const ort = (o) => `<label style="display:inline;margin-right:12px"><input type="checkbox" name="${p}.orte" value="${o}"${a.orte?.includes(o) ? ' checked' : ''}${mittag ? ' disabled' : ''}> ${o === 'laden' ? 'Laden' : 'Markt'}</label>`;
  return `<div class="kachel${mittag ? ' mittag' : ''}">
<div class="vorschau"><div class="kat">${esc(mittag ? a.badge : a.kategorie)}${a.dauerhaft ? ' · dauerhaft' : ''}</div>
<h3>${esc(a.titel)}</h3><div>${esc(a.beschreibung)}</div>
<div class="preis">${esc(a.preis)} <span style="font-size:14px;color:#555;font-weight:400">${esc(a.einheit)}</span></div>
<div>${(a.orte ?? []).map((o) => `<span class="ort">${o === 'laden' ? 'Laden' : 'Markt'}</span>`).join('')}</div>
${quelle ? `<div class="quelle">Blatt: ${esc(quelle)}</div>` : ''}</div>
<details><summary>Bearbeiten</summary>
${mittag ? '' : `<input type="hidden" name="${p}.id" value="${esc(a.id)}">`}
<label>Titel<input type="text" name="${p}.titel" value="${esc(a.titel)}"></label>
${mittag ? '' : `<label>Kategorie<input type="text" name="${p}.kategorie" value="${esc(a.kategorie)}"></label>`}
<div class="zeile"><label>Preis<input type="text" name="${p}.preis" value="${esc(a.preis)}"></label><label>Einheit<input type="text" name="${p}.einheit" value="${esc(a.einheit)}"></label></div>
<label>Kachelsatz<textarea name="${p}.beschreibung">${esc(a.beschreibung)}</textarea></label>
<label>Detail<textarea name="${p}.detail">${esc(a.detail)}</textarea></label>
${mittag ? '' : `<div style="margin-top:8px">${ort('laden')}${ort('markt')}<label style="display:inline;margin-right:12px"><input type="checkbox" name="${p}.dauerhaft" value="1"${a.dauerhaft ? ' checked' : ''}> dauerhaft</label>
<label style="display:inline;color:#9b1c1c"><input type="checkbox" name="${p}.entfernen" value="1"> entfernen</label></div>`}
</details></div>`;
}

export function entwurfSeite(freitag, meldung) {
  const e = ladeEntwurf(freitag);
  if (!e) return null;
  const r = e.ergebnis ?? {};
  const w = r.woche;
  const quellen = new Map((r.modell?.angebote ?? []).map((a) => [a.id, a.quelle]));
  const fehler = r.pruefung?.fehler ?? [];
  const hinweise = r.pruefung?.hinweise ?? [];
  const freigabeMoeglich = w && !fehler.length && ['bereit', 'wartet', 'nicht_live', 'live', 'freigegeben'].includes(e.status);
  const liste = (cls, xs) => xs.length ? `<ul class="${cls}">${xs.map((x) => `<li><b>${esc(x.feld)}</b>: ${esc(x.text)}</li>`).join('')}</ul>` : '';
  return rahmen(w?.zeitraum.label ?? freitag, `
${meldung ? `<div class="box">${esc(meldung)}</div>` : ''}
<p><a href="/">← Übersicht</a></p>
<h1>${esc(w?.zeitraum.label ?? `Woche mit Freitag ${freitag}`)}</h1>
<p>${badge(e.status)} ${e.bearbeitet ? '<span class="badge" style="background:#eee">von Hand bearbeitet</span>' : ''}
 Blätter: ${e.blaetter.laden ? `Laden (${esc(e.blaetter.laden.dateiname)})` : '<b>Laden fehlt</b>'}, ${e.blaetter.markt ? `Wochenmarkt (${esc(e.blaetter.markt.dateiname)})` : '<b>Wochenmarkt fehlt</b>'}</p>
${r.abbruch ? `<div class="box fehler"><b>Auslesen gescheitert:</b> ${esc(r.abbruch)}</div>` : ''}
${fehler.length || hinweise.length ? `<div class="box">${fehler.length ? `<b>${fehler.length} Fehler, Freigabe gesperrt</b>${liste('fehler', fehler)}` : ''}${hinweise.length ? `<b>${hinweise.length} Hinweise</b>${liste('hinweise', hinweise)}` : ''}</div>` : (w ? '<div class="box">Prüfung ohne Befund.</div>' : '')}
${w ? `<form method="post" action="/entwurf/${freitag}/speichern">
${w.mittagsgericht ? `<h2>Mittagsgericht</h2><div class="raster">${kachel(w.mittagsgericht, 0, true, r.modell?.mittagsgericht?.quelle)}</div>` : '<h2>Kein Mittagsgericht</h2>'}
<h2>${w.angebote.length} Angebote</h2>
<input type="hidden" name="anzahl" value="${w.angebote.length}">
<div class="raster">${w.angebote.map((a, i) => kachel(a, i, false, quellen.get(a.id))).join('')}</div>
<div class="aktionen"><button>Änderungen speichern und prüfen</button></div></form>` : ''}
<div class="aktionen">
<form method="post" action="/entwurf/${freitag}/freigeben" onsubmit="return confirm('Woche auf albert-wilts.de veröffentlichen?')"><button class="haupt"${freigabeMoeglich ? '' : ' disabled'}>Freigeben</button></form>
<form method="post" action="/entwurf/${freitag}/neu-auslesen" onsubmit="return confirm('Neu auslesen? Änderungen von Hand gehen verloren.')"><button>Neu auslesen</button></form>
<form method="post" action="/entwurf/${freitag}/verwerfen" onsubmit="return confirm('Entwurf verwerfen?')"><button class="weg">Verwerfen</button></form>
</div>
${w ? grafikBereich(freitag, w) : ''}
${r.modell?.nicht_uebernommen?.length ? `<details class="box"><summary>Nicht übernommen (${r.modell.nicht_uebernommen.length})</summary><ul>${r.modell.nicht_uebernommen.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></details>` : ''}
${['laden', 'markt'].filter((k) => e.blaetter[k]).map((k) => `<details class="box"><summary>Text ${k === 'laden' ? 'Ladenblatt' : 'Wochenmarktblatt'}</summary><pre>${esc(e.blaetter[k].text)}</pre></details>`).join('')}
<details class="box"><summary>Verlauf</summary><ul>${(e.verlauf ?? []).map((v) => `<li>${esc(datum(v.zeit))}: ${esc(v.text)}</li>`).join('')}</ul></details>
${e.freigabe ? `<p>Letzte Freigabe ${esc(datum(e.freigabe.zeit))}, Commit <code>${esc(e.freigabe.commit)}</code></p>` : ''}`);
}

/** Social-Media-Grafiken: Karussell als Streifen aneinander (so faellt Versatz zwischen den Seiten
 * auf), daneben die Story, dazu alles als ZIP. ?v= wechselt mit dem Wochenstand, damit nach
 * dem Speichern keine alte Grafik aus dem Browser-Cache kommt. */
function grafikBereich(freitag, w) {
  const plan = planeGrafiken(w);
  const v = stand(w);
  const bild = (name, hoehe) => `<img src="/entwurf/${freitag}/grafik/${name}.png?v=${v}" alt="${name}" loading="lazy" style="height:${hoehe}px;width:auto;display:block;flex:none">`;
  return `<h2>Social-Media-Grafiken</h2>
<p>Karussell (${plan.anzahl} Seiten, 1080 × 1350) und Story (1080 × 1920), nur Angebote für den Ladenverkauf. Stand wie oben gespeichert.</p>
<div style="display:flex;overflow-x:auto;border:1px solid #ddd;background:#fff">${Array.from({ length: plan.anzahl }, (_, i) => bild(`karussell-${i + 1}`, 340)).join('')}</div>
<div style="display:flex;gap:16px;align-items:flex-end;margin-top:16px;flex-wrap:wrap">${bild('story', 420)}
<a class="knopf" href="/entwurf/${freitag}/grafiken.zip">Alle Grafiken als ZIP herunterladen</a></div>`;
}

/** Formular zurueck in eine Woche. Felder, die nicht im Formular stehen, bleiben wie sie sind. */
export function wocheAusFormular(alt, f) {
  const w = structuredClone(alt);
  const t = (k) => (f.get(k) ?? '').trim();
  if (w.mittagsgericht) for (const k of ['titel', 'preis', 'einheit', 'beschreibung', 'detail']) w.mittagsgericht[k] = t(`m.${k}`);
  const n = Number(f.get('anzahl'));
  if (n !== w.angebote.length) throw new Error('Formular passt nicht zum Entwurf, Seite neu laden');
  const angebote = [];
  for (let i = 0; i < n; i++) {
    if (f.get(`a${i}.entfernen`)) continue;
    const a = { ...w.angebote[i] };
    for (const k of ['titel', 'kategorie', 'preis', 'einheit', 'beschreibung', 'detail']) a[k] = t(`a${i}.${k}`);
    a.orte = f.getAll(`a${i}.orte`).filter((o) => o === 'laden' || o === 'markt');
    if (f.get(`a${i}.dauerhaft`)) a.dauerhaft = true; else delete a.dauerhaft;
    angebote.push(a);
  }
  // Schluesselreihenfolge wie in angebote.js; dauerhafte ans Ende
  w.angebote = angebote
    .map(({ id, kategorie, titel, beschreibung, preis, einheit, orte, dauerhaft, detail }) => ({ id, kategorie, titel, beschreibung, preis, einheit, orte, ...(dauerhaft ? { dauerhaft } : {}), detail }))
    .sort((a, b) => Number(Boolean(a.dauerhaft)) - Number(Boolean(b.dauerhaft)));
  return w;
}

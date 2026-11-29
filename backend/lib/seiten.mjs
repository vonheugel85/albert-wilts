// HTML-Seiten des Backends. Bewusst schlicht: ein Nutzer, wenige Seiten, kein Build-Schritt.
import { ladeEntwurf } from './speicher.mjs';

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
const datum = (iso) => iso ? new Date(iso).toLocaleString('de-DE', { timeZone: 'Europe/Berlin', dateStyle: 'short', timeStyle: 'short' }) : '';

function rahmen(titel, inhalt) {
  return `<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(titel)} · Albert Wilts Backend</title>
<style>
:root{--gruen:#4F7146;--orange:#EF7F1A;--creme:#F7F4E5;--text:#3B3C42}
*{box-sizing:border-box}body{margin:0;font:16px/1.5 system-ui,-apple-system,sans-serif;color:var(--text);background:#fafaf7}
header{background:var(--gruen);color:#fff;padding:12px 16px}header a{color:#fff;text-decoration:none;font-weight:600}
main{max-width:1100px;margin:0 auto;padding:16px}
h1{font-size:24px;margin:8px 0 4px}h2{font-size:19px;margin:24px 0 8px}
.badge{display:inline-block;padding:2px 10px;border-radius:12px;font-size:13px;font-weight:600}
table{width:100%;border-collapse:collapse;background:#fff}td,th{padding:8px;border-bottom:1px solid #e5e5e0;text-align:left;vertical-align:top}
.box{background:#fff;border:1px solid #e5e5e0;border-radius:6px;padding:12px 16px;margin:12px 0}
.fehler li{color:#9b1c1c}.hinweise li{color:#7a5a00}
.raster{display:grid;grid-template-columns:repeat(auto-fill,minmax(320px,1fr));gap:12px}
.kachel{background:#fff;border:1px solid #e5e5e0;border-radius:6px;padding:12px}
.kachel.mittag{border-color:var(--orange);background:#fff8f0}
.kachel .vorschau h3{margin:0 0 2px;font-size:17px}.kachel .preis{color:var(--orange);font-weight:700;font-size:20px}
.kachel .kat{font-size:12px;text-transform:uppercase;letter-spacing:.04em;color:var(--gruen)}
.ort{display:inline-block;font-size:12px;background:var(--creme);border:1px solid #e8e2cb;border-radius:10px;padding:0 8px;margin-right:4px}
.quelle{font-size:12px;color:#777;font-family:ui-monospace,monospace;margin-top:6px}
label{display:block;font-size:13px;color:#555;margin-top:8px}
input[type=text],textarea{width:100%;font:inherit;padding:6px 8px;border:1px solid #ccc;border-radius:4px}textarea{min-height:60px}
.zeile{display:flex;gap:8px}.zeile>*{flex:1}
button{font:inherit;padding:8px 16px;border-radius:5px;border:1px solid var(--gruen);background:#fff;color:var(--gruen);cursor:pointer}
button.haupt{background:var(--gruen);color:#fff}button[disabled]{opacity:.4;cursor:not-allowed}
button.weg{border-color:#9b1c1c;color:#9b1c1c}
.aktionen{display:flex;gap:8px;flex-wrap:wrap;margin:16px 0}
pre{white-space:pre-wrap;font-size:13px;background:#f4f4f0;padding:8px;border-radius:4px}
details summary{cursor:pointer;color:var(--gruen)}
@media (max-width:600px){.zeile{flex-direction:column}}
</style></head><body><header><a href="/">Albert Wilts · Wochenangebote</a></header><main>${inhalt}</main></body></html>`;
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
${r.modell?.nicht_uebernommen?.length ? `<details class="box"><summary>Nicht übernommen (${r.modell.nicht_uebernommen.length})</summary><ul>${r.modell.nicht_uebernommen.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></details>` : ''}
${['laden', 'markt'].filter((k) => e.blaetter[k]).map((k) => `<details class="box"><summary>Text ${k === 'laden' ? 'Ladenblatt' : 'Wochenmarktblatt'}</summary><pre>${esc(e.blaetter[k].text)}</pre></details>`).join('')}
<details class="box"><summary>Verlauf</summary><ul>${(e.verlauf ?? []).map((v) => `<li>${esc(datum(v.zeit))}: ${esc(v.text)}</li>`).join('')}</ul></details>
${e.freigabe ? `<p>Letzte Freigabe ${esc(datum(e.freigabe.zeit))}, Commit <code>${esc(e.freigabe.commit)}</code></p>` : ''}`);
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

// Portalseite "Bewertungen": Stand der Google-Anbindung, offene Bewertungen mit Antwortvorschlag,
// Archiv der beantworteten. Ablauf und Statusfolge stehen in bewertungen.mjs.
import { rahmen, esc, datum } from './seiten.mjs';
import { PROFILE, pruefeAntwort } from './antwort.mjs';
import { ladeProfil, PROFIL_IDS } from './bewertungen.mjs';
import * as google from './google.mjs';
import { website, websiteStand } from './website-bewertungen.mjs';

const STIL = `<style>
.bew{scroll-margin-top:16px}
.bew .kopfzeile{display:flex;gap:6px 12px;flex-wrap:wrap;align-items:baseline}
.sterne{color:var(--orange);font-size:20px;letter-spacing:1px;white-space:nowrap}
.bew .wer{font-weight:700;color:var(--ueberschrift)}
.bew .wann{color:var(--leise);font-size:14px}
.bew blockquote{margin:8px 0 12px;padding:2px 0 2px 14px;border-left:3px solid var(--creme-rand);color:var(--ueberschrift);white-space:pre-wrap}
.bew .ohne{color:var(--leise);font-style:italic}
.bew textarea{min-height:150px;max-height:70vh;field-sizing:content}
.bew .hinweis{background:#fff4cc;color:#6b5300;border-radius:6px;padding:8px 12px;font-size:15px;margin:10px 0}
.bew .regeln{color:#7a5a00;font-size:14px;margin:6px 0 0;padding-left:18px}
.bew .regeln.fehler{color:#9b1c1c}
.bew .antwort{background:var(--creme);border:1px solid var(--creme-rand);border-radius:6px;padding:10px 14px;white-space:pre-wrap;font-size:16px}
.bew .aktionen{margin:12px 0 0}
.schritte li{margin-bottom:6px}
.profilkopf{display:flex;gap:8px 16px;flex-wrap:wrap;align-items:baseline;margin-top:34px}
.profilkopf h2{margin:0}
select{font:inherit;font-size:16px;padding:8px 10px;border:1px solid #ccc;border-radius:6px;background:#fff;max-width:100%}
code{font-size:14px;background:var(--flaeche);padding:1px 5px;border-radius:4px;word-break:break-all}
</style>`;

const DASHBOARD = 'https://business.google.com/reviews';
const sterne = (n) => (n ? `<span class="sterne" aria-label="${n} von 5 Sternen">${'★'.repeat(n)}${'☆'.repeat(5 - n)}</span>` : '<span class="wann">ohne Sterne</span>');
const tag = (iso) => (iso ? new Date(iso).toLocaleDateString('de-DE', { timeZone: 'Europe/Berlin', dateStyle: 'medium' }) : '');
const marke = (text, farbe, grund) => `<span class="badge" style="color:${farbe};background:${grund}">${esc(text)}</span>`;
const EINSCHAETZUNG = { positiv: ['Lob', '#2f5a27', '#e3efdf'], gemischt: ['Lob mit Kritik', '#8a6d00', '#fff4cc'], kritisch: ['Kritik', '#9b1c1c', '#fde2e2'] };
const knopf = (profil, id, aktion, text, { klasse = '', frage = '' } = {}) =>
  `<form method="post" action="/bewertungen/${profil}/${esc(id)}/${aktion}"${frage ? ` onsubmit="return confirm('${frage}')"` : ''}><button${klasse ? ` class="${klasse}"` : ''}>${esc(text)}</button></form>`;

// Nur bei Bewertungen, die ueberhaupt auf die Website koennen (fuenf Sterne mit Text)
function websiteZeile(profil, b) {
  const w = websiteStand(b);
  if (!w.grund) return '';
  return `<div class="aktionen" style="align-items:center"><span class="wann">Website: ${w.zeigen ? 'wird gezeigt' : 'wird nicht gezeigt'} (${esc(w.grund)})</span>${w.zeigen ? knopf(profil, b.id, 'ausblenden', 'Ausblenden', { klasse: 'leise' }) : knopf(profil, b.id, 'zeigen', 'Auf Website zeigen', { klasse: 'leise', frage: 'Diese Bewertung öffentlich auf der Website zeigen?' })}</div>`;
}

function kopfzeile(b, zusatz = '') {
  return `<div class="kopfzeile">${sterne(b.sterne)}<span class="wer">${esc(b.autor)}</span><span class="wann">${b.erstelltUngefaehr ? 'ca. ' : ''}${esc(tag(b.erstellt))}${b.geaendert && b.geaendert.slice(0, 10) !== (b.erstellt ?? '').slice(0, 10) ? `, geändert ${esc(tag(b.geaendert))}` : ''}</span>${zusatz}</div>
${b.text ? `<blockquote>${esc(b.text)}</blockquote>` : '<blockquote class="ohne">Ohne Text, nur Sterne.</blockquote>'}`;
}

// Hoehe des Textfelds nach dem Text, fuer Browser ohne field-sizing: grob 95 Zeichen je Zeile
const zeilen = (t) => Math.min(24, Math.max(6, String(t ?? '').split('\n').reduce((n, z) => n + Math.max(1, Math.ceil(z.length / 95)), 1)));

function offeneKarte(profil, b) {
  const v = b.vorschlag;
  const e = v?.einschaetzung && EINSCHAETZUNG[v.einschaetzung];
  const p = v?.text ? pruefeAntwort(v.text) : { fehler: [], hinweise: [] };
  const basis = `/bewertungen/${profil}/${esc(b.id)}`;
  return `<div class="box bew" id="b-${esc(b.id)}">
${kopfzeile(b, `${e ? marke(...e) : ''}${b.entfernt ? marke('bei Google entfernt', '#555', '#eee') : ''}`)}
${b.antwort?.text ? `<p style="margin:0 0 4px;font-size:14px">Bisherige Antwort bei Google (${esc(tag(b.antwort.zeit))}), die Bewertung wurde danach geändert:</p><div class="antwort">${esc(b.antwort.text)}</div>` : ''}
${v?.hinweis ? `<div class="hinweis"><b>Vor dem Veröffentlichen klären:</b> ${esc(v.hinweis)}</div>` : ''}
<form method="post" action="${basis}/speichern">
<label for="t-${esc(b.id)}">${v?.text ? `Antwortvorschlag${v.bearbeitet ? ', von Hand geändert' : ''}` : 'Antwort'}</label>
<textarea id="t-${esc(b.id)}" name="text" rows="${zeilen(v?.text)}" placeholder="Noch kein Vorschlag. Anfordern oder selbst schreiben.">${esc(v?.text ?? '')}</textarea>
${p.fehler.length ? `<ul class="regeln fehler">${p.fehler.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
${p.hinweise.length ? `<ul class="regeln">${p.hinweise.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
<div class="aktionen">
${b.name ? `<button class="haupt" formaction="${basis}/veroeffentlichen" onclick="return confirm('Diese Antwort öffentlich bei Google unter die Bewertung stellen?')"${b.entfernt ? ' disabled' : ''}>Antwort veröffentlichen</button>` : ''}
<button${b.name ? '' : ' class="haupt"'}>Entwurf speichern</button>
</div></form>
${b.name ? '' : `<p class="wann" style="margin:10px 0 0">Aus dem Dashboard importiert: Veröffentlichen aus dem Portal geht erst nach der API-Freigabe. Bis dahin den Text <a href="${DASHBOARD}" target="_blank" rel="noopener">bei Google einfügen</a> und hier abhaken.</p>`}
<div class="aktionen">
${knopf(profil, b.id, 'vorschlagen', v?.text ? 'Neu vorschlagen' : 'Antwort vorschlagen', { klasse: 'leise', frage: v?.text ? 'Neuen Vorschlag erstellen? Der jetzige Text wird ersetzt.' : '' })}
${knopf(profil, b.id, 'erledigt', b.name ? 'Ohne Antwort abhaken' : 'Abhaken', { klasse: 'leise' })}
</div>
${websiteZeile(profil, b)}</div>`;
}

function archivZeile(profil, b) {
  return `<div class="box bew" id="b-${esc(b.id)}">
${kopfzeile(b, `${b.status === 'erledigt' ? marke(b.name ? 'ohne Antwort abgehakt' : 'abgehakt', '#555', '#eee') : ''}${b.entfernt ? marke('bei Google entfernt', '#555', '#eee') : ''}${b.antwort?.zustand && b.antwort.zustand !== 'APPROVED' ? marke(`Google: ${b.antwort.zustand}`, '#8a6d00', '#fff4cc') : ''}`)}
${b.antwort?.text ? `<div class="antwort">${esc(b.antwort.text)}</div><p class="wann" style="margin:4px 0 0">Antwort vom ${b.antwort.ungefaehr ? 'ca. ' : ''}${esc(tag(b.antwort.zeit))}</p>` : ''}
${b.status === 'erledigt' ? `<div class="aktionen">${knopf(profil, b.id, 'oeffnen', 'Wieder öffnen', { klasse: 'leise' })}</div>` : ''}
${websiteZeile(profil, b)}</div>`;
}

function profilBereich(profil, zuordnung) {
  const p = PROFILE[profil];
  const d = ladeProfil(profil);
  const kopf = (rest) => `<div class="profilkopf"><h2>${esc(p.name)}</h2>${rest}</div>`;
  // Ein Dashboard-Import zeigt sich auch ohne zugeordneten Standort
  if (!d) return `${kopf('')}<div class="box">${zuordnung?.[profil] ? 'Noch nicht abgerufen.' : 'Noch kein Standort zugeordnet.'}</div>`;
  const ausDashboard = d.quelle === 'dashboard';
  const offen = d.bewertungen.filter((b) => b.status === 'offen' && !b.entfernt);
  const rest = d.bewertungen.filter((b) => !(b.status === 'offen' && !b.entfernt));
  // Neu eingegangene (mit Vorschlag) vor dem unbeantworteten Altbestand
  offen.sort((a, b) => Number(Boolean(b.vorschlag)) - Number(Boolean(a.vorschlag)) || String(b.erstellt).localeCompare(String(a.erstellt)));
  const schnitt = d.durchschnitt ? `${Number(d.durchschnitt).toLocaleString('de-DE', { maximumFractionDigits: 1 })} von 5 bei ${d.anzahl ?? d.bewertungen.length} Bewertungen` : `${d.bewertungen.length} Bewertungen`;
  return `${kopf(`<span>${esc(schnitt)}</span><span class="wann">${ausDashboard ? 'aus dem Dashboard importiert, ' : ''}Stand ${esc(datum(d.abgerufen))}</span>`)}
${ausDashboard ? '<p class="wann" style="margin:6px 0 0">Einmaliger Import: Neue Bewertungen kommen erst nach der API-Freigabe von selbst dazu. Ein Datum mit „ca.“ ist aus Angaben wie „vor drei Wochen“ zurückgerechnet.</p>' : ''}
${offen.length ? `<p style="margin:8px 0 0"><b>${offen.length} ohne Antwort</b></p>${offen.map((b) => offeneKarte(profil, b)).join('')}` : '<div class="box">Alle Bewertungen sind beantwortet oder abgehakt.</div>'}
${rest.length ? `<details style="margin-top:10px"><summary>Beantwortet und abgehakt (${rest.length})</summary>${rest.map((b) => archivZeile(profil, b)).join('')}</details>` : ''}`;
}

function einrichtung(publicUrl) {
  return `<div class="box"><b>Die Google-Anbindung ist noch nicht eingerichtet.</b>
<ol class="schritte">
<li>Google-Cloud-Projekt anlegen und die Projektnummer notieren.</li>
<li>API-Zugang beantragen: <a href="https://support.google.com/business/contact/api_default" target="_blank" rel="noopener">Formular von Google</a>, Auswahl „Application for Basic API Access“, mit der Adresse, die Inhaber oder Administrator beider Profile ist. Bis zur Freigabe steht das Kontingent auf 0.</li>
<li>Nach der Freigabe im Projekt aktivieren: Google My Business API, My Business Account Management API, My Business Business Information API.</li>
<li>OAuth-Zustimmungsbildschirm einrichten: Nutzertyp „Intern“ oder, bei „Extern“, auf „In Produktion“ stellen. Im Status „Test“ läuft die Verbindung nach sieben Tagen ab.</li>
<li>OAuth-Client vom Typ „Webanwendung“ anlegen, Weiterleitungs-URI: <code>${esc(publicUrl)}/google/rueckruf</code></li>
<li><code>GOOGLE_CLIENT_ID</code> und <code>GOOGLE_CLIENT_SECRET</code> als Variablen an die Coolify-App geben und neu deployen.</li>
<li>Hier „Mit Google verbinden“ und die beiden Standorte zuordnen.</li>
</ol></div>`;
}

function zuordnungFormular(liste, zuordnung) {
  const vorschlag = (profil) => zuordnung?.[profil]
    ?? liste.find((s) => (profil === 'box' ? /box/i.test(s.titel) : /wilts/i.test(s.titel) && !/box/i.test(s.titel)))?.standort ?? '';
  const auswahl = (profil) => `<label>${esc(PROFILE[profil].name)}<br><select name="${profil}"><option value="">nicht zugeordnet</option>${liste.map((s) => `<option value="${esc(s.standort)}"${s.standort === vorschlag(profil) ? ' selected' : ''}>${esc(s.titel)}${s.adresse ? `, ${esc(s.adresse)}` : ''}</option>`).join('')}</select></label>`;
  return `<form class="box" method="post" action="/google/standorte"><b>Standorte zuordnen</b>
<p style="margin:4px 0 0">Das verbundene Konto sieht ${liste.length} ${liste.length === 1 ? 'Standort' : 'Standorte'}. Die Vorauswahl richtet sich nach dem Namen, bitte prüfen.</p>
${PROFIL_IDS.map(auswahl).join('')}
<div class="aktionen"><button class="haupt">Zuordnung speichern und abrufen</button></div></form>`;
}

// Nur solange ein Profil noch nicht ueber die API abgeglichen ist, danach waere der Import ein Rueckschritt
function importFormular() {
  return `<details class="box"><summary>Bewertungen aus dem Dashboard importieren</summary>
<p style="margin:8px 0 0">Überbrückung bis zur API-Freigabe: die im Unternehmensprofil-Dashboard ausgelesene Datei hochladen. Es geht keine Mail raus und es entsteht kein Vorschlag von allein. Der erste Abruf über die API ersetzt den Import und behält Entwürfe und Status.</p>
<form method="post" action="/bewertungen/import" enctype="multipart/form-data">
<label>Datei (JSON)<br><input type="file" name="datei" accept=".json,application/json" required></label>
<div class="aktionen"><button>Importieren</button></div></form></details>`;
}

/** @param {{meldung?: string, abgleich: object, uhrzeiten: number[], publicUrl: string, standortListe?: object[], standortFehler?: string}} o */
export function bewertungenSeite({ meldung, abgleich, uhrzeiten, publicUrl, standortListe, standortFehler }) {
  const g = google.ladeGoogle();
  const zuordnung = g.standorte ?? {};
  let anbindung;
  if (!google.konfiguriert()) anbindung = einrichtung(publicUrl);
  else if (!google.verbunden()) {
    anbindung = `<div class="box"><b>Noch nicht mit Google verbunden.</b>
<p style="margin:4px 0 12px">Anmeldung mit dem Google-Konto, das Inhaber oder Administrator beider Unternehmensprofile ist.</p>
<form method="post" action="/google/verbinden"><button class="haupt">Mit Google verbinden</button></form></div>`;
  } else {
    const zeiten = uhrzeiten.map((h) => `${h} Uhr`).join(' und ');
    anbindung = `<div class="box">Mit Google verbunden${g.verbundenAm ? ` seit ${esc(datum(g.verbundenAm))}` : ''}. Abruf täglich um ${esc(zeiten)}, letzter Abruf ${esc(datum(abgleich.letzter) || 'noch keiner seit dem Start')}${abgleich.ergebnis ? `: ${esc(abgleich.ergebnis)}` : ''}
<p class="wann" style="margin:6px 0 0">Die Website übernimmt Schnitt, Anzahl und neue Bewertungen mit fünf Sternen einmal täglich nach dem ersten Abruf.${website.ergebnis ? ` Zuletzt ${esc(datum(website.letzter))}: ${esc(website.ergebnis)}` : ''}</p>
<div class="aktionen" style="margin-bottom:0">
<form method="post" action="/bewertungen/abrufen"><button>Jetzt abrufen</button></form>
<form method="post" action="/bewertungen/website"><button>Website abgleichen</button></form>
<a href="/bewertungen?standorte=1" style="align-self:center">Standorte zuordnen</a>
<form method="post" action="/google/trennen" onsubmit="return confirm('Verbindung zu Google trennen? Der Abruf ruht, bis neu verbunden wird.')"><button class="leise">Verbindung trennen</button></form>
</div></div>
${standortFehler ? `<div class="box fehler"><b>Standorte konnten nicht geladen werden:</b> ${esc(standortFehler)}</div>` : ''}
${standortListe ? zuordnungFormular(standortListe, zuordnung) : ''}`;
  }
  return rahmen('Bewertungen', `${STIL}
${meldung ? `<div class="box">${esc(meldung)}</div>` : ''}
<h1>Google-Bewertungen</h1>
${anbindung}
${PROFIL_IDS.some((p) => (ladeProfil(p)?.quelle ?? 'dashboard') === 'dashboard') ? importFormular() : ''}
${PROFIL_IDS.map((p) => profilBereich(p, zuordnung)).join('')}`, 'bewertungen');
}

/** Kurze Zwischenseite nach dem Rueckruf von Google. Der Rueckruf selbst traegt kein Sitzungs-Cookie
 * (SameSite=Strict), die Weiterleitung von hier aus schon. */
export function rueckrufSeite(ok, text) {
  return `<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="robots" content="noindex,nofollow">
<meta http-equiv="refresh" content="${ok ? 1 : 30};url=/bewertungen?${ok ? 'standorte=1&' : ''}m=${encodeURIComponent(text)}"><title>Google-Anmeldung</title></head>
<body style="font:17px/1.6 Arial,sans-serif;padding:40px;color:#3B3C42"><p>${esc(text)}</p><p><a href="/bewertungen?${ok ? 'standorte=1&' : ''}m=${encodeURIComponent(text)}">Weiter zu den Bewertungen</a></p></body></html>`;
}

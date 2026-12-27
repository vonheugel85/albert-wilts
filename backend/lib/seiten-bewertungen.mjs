// Portalseite "Bewertungen": Stand der Google-Anbindung, offene Bewertungen mit Antwortvorschlag,
// Archiv der beantworteten. Ablauf und Statusfolge stehen in bewertungen.mjs.
// Reihenfolge: erst was Manuel tun muss, ueber beide Profile, dann der Ueberblick, die Technik
// zugeklappt am Ende. Offenes darf nie in einem zugeklappten Bereich stehen (Manuel, 27.12.2026).
import { rahmen, esc, datum } from './seiten.mjs';
import { PROFILE, pruefeAntwort } from './antwort.mjs';
import { ladeProfil, original, PROFIL_IDS } from './bewertungen.mjs';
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
select{font:inherit;font-size:16px;padding:8px 10px;border:1px solid #ccc;border-radius:6px;background:#fff;max-width:100%}
.zutun{border-left:4px solid var(--orange)}
.zutun .frage{font:700 19px/1.35 var(--display);color:var(--ueberschrift);margin:0 0 8px}
.zutun .profil{color:var(--gruen);font-size:14px;font-weight:700;margin:0 0 2px}
.fertig{border-left:4px solid var(--gruen)}
.profile{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,340px),1fr));gap:14px;align-items:start}
.profile>.box{margin:0;min-width:0}.profile h3{margin:0;font-size:20px}
.profile .wert{font:700 30px/1.2 var(--display);color:var(--ueberschrift);margin:6px 0 0}
.profile details{border-top:1px solid var(--rand);margin-top:12px;padding-top:10px}
.profile details .box{padding:12px 14px}
.technik{margin-top:34px}
code{font-size:14px;background:var(--flaeche);padding:1px 5px;border-radius:4px;word-break:break-all}
</style>`;

const DASHBOARD = 'https://business.google.com/reviews';
const sterne = (n) => (n ? `<span class="sterne" aria-label="${n} von 5 Sternen">${'★'.repeat(n)}${'☆'.repeat(5 - n)}</span>` : '<span class="wann">ohne Sterne</span>');
const tag = (iso) => (iso ? new Date(iso).toLocaleDateString('de-DE', { timeZone: 'Europe/Berlin', dateStyle: 'medium' }) : '');
const marke = (text, farbe, grund) => `<span class="badge" style="color:${farbe};background:${grund}">${esc(text)}</span>`;
const EINSCHAETZUNG = { positiv: ['Lob', '#2f5a27', '#e3efdf'], gemischt: ['Lob mit Kritik', '#8a6d00', '#fff4cc'], kritisch: ['Kritik', '#9b1c1c', '#fde2e2'] };
const knopf = (profil, id, aktion, text, { klasse = '', frage = '' } = {}) =>
  `<form method="post" action="/bewertungen/${profil}/${esc(id)}/${aktion}"${frage ? ` onsubmit="return confirm('${frage}')"` : ''}><button${klasse ? ` class="${klasse}"` : ''}>${esc(text)}</button></form>`;

const entscheidung = (profil, b) => `<div class="aktionen">${knopf(profil, b.id, 'zeigen', 'Auf Website zeigen', { klasse: 'haupt' })}${knopf(profil, b.id, 'ausblenden', 'Nicht zeigen')}</div>`;
const warum = (w) => `<p style="margin:0">Im Text steht „${esc(w.wartet)}“. Auf der eigenen Website kann das wie eine Aussage des Betriebs wirken, deshalb entscheidest du.</p>`;

// Nur bei Bewertungen, die ueberhaupt auf die Website koennen (fuenf Sterne mit Text)
function websiteZeile(profil, b) {
  const w = websiteStand(b);
  if (!w.grund) return '';
  if (w.wartet) return `<div style="border-top:1px solid var(--rand);margin-top:14px;padding-top:12px"><p class="frage">Auf der Website zeigen?</p>${warum(w)}${entscheidung(profil, b)}</div>`;
  return `<div class="aktionen" style="align-items:center"><span class="wann">${w.zeigen ? 'Auf der Website' : 'Nicht auf der Website'}</span>${w.zeigen ? knopf(profil, b.id, 'ausblenden', 'Ausblenden', { klasse: 'leise' }) : knopf(profil, b.id, 'zeigen', 'Auf Website zeigen', { klasse: 'leise', frage: 'Diese Bewertung öffentlich auf der Website zeigen?' })}</div>`;
}

const websiteKarte = (profil, b) => `<div class="box bew zutun" id="b-${esc(b.id)}">
<p class="profil">${esc(PROFILE[profil].name)}</p><p class="frage">Auf der Website zeigen?</p>
${kopfzeile(b)}
${warum(websiteStand(b))}${entscheidung(profil, b)}</div>`;

// Googles englische Uebersetzung stoert beim Lesen. Bei fremdsprachigen Texten ist sie nuetzlich, dort bleibt sie.
const ohneUebersetzung = (t) => (t.startsWith('(Translated by Google)') ? t : t.split('(Translated by Google)')[0].trim());

function kopfzeile(b, zusatz = '') {
  return `<div class="kopfzeile">${sterne(b.sterne)}<span class="wer">${esc(b.autor)}</span><span class="wann">${b.erstelltUngefaehr ? 'ca. ' : ''}${esc(tag(b.erstellt))}${b.geaendert && b.geaendert.slice(0, 10) !== (b.erstellt ?? '').slice(0, 10) ? `, geändert ${esc(tag(b.geaendert))}` : ''}</span>${zusatz}</div>
${original(b.text) ? `<blockquote>${esc(ohneUebersetzung(b.text))}</blockquote>` : '<blockquote class="ohne">Ohne Text, nur Sterne.</blockquote>'}`;
}

// Hoehe des Textfelds nach dem Text, fuer Browser ohne field-sizing: grob 95 Zeichen je Zeile
const zeilen = (t) => Math.min(24, Math.max(6, String(t ?? '').split('\n').reduce((n, z) => n + Math.max(1, Math.ceil(z.length / 95)), 1)));

function offeneKarte(profil, b) {
  const v = b.vorschlag;
  const e = v?.einschaetzung && EINSCHAETZUNG[v.einschaetzung];
  const p = v?.text ? pruefeAntwort(v.text) : { fehler: [], hinweise: [] };
  const basis = `/bewertungen/${profil}/${esc(b.id)}`;
  return `<div class="box bew zutun" id="b-${esc(b.id)}">
<p class="profil">${esc(PROFILE[profil].name)}</p><p class="frage">Antwort prüfen und veröffentlichen</p>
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
  return `<div class="box bew">
${kopfzeile(b, `${b.status === 'erledigt' ? marke(b.name ? 'ohne Antwort abgehakt' : 'abgehakt', '#555', '#eee') : ''}${b.entfernt ? marke('bei Google entfernt', '#555', '#eee') : ''}${b.antwort?.zustand && b.antwort.zustand !== 'APPROVED' ? marke(`Google: ${b.antwort.zustand}`, '#8a6d00', '#fff4cc') : ''}`)}
${b.antwort?.text ? `<div class="antwort">${esc(b.antwort.text)}</div><p class="wann" style="margin:4px 0 0">Antwort vom ${b.antwort.ungefaehr ? 'ca. ' : ''}${esc(tag(b.antwort.zeit))}</p>` : ''}
${b.status === 'erledigt' ? `<div class="aktionen">${knopf(profil, b.id, 'oeffnen', 'Wieder öffnen', { klasse: 'leise' })}</div>` : ''}
${websiteZeile(profil, b)}</div>`;
}

const istOffen = (b) => b.status === 'offen' && !b.entfernt;

/** Alles, worauf Manuel reagieren muss, ueber beide Profile. */
function zuTun() {
  const alle = PROFIL_IDS.flatMap((p) => (ladeProfil(p)?.bewertungen ?? []).map((b) => ({ p, b })));
  // Neu eingegangene (mit Vorschlag) vor dem unbeantworteten Altbestand
  const antworten = alle.filter(({ b }) => istOffen(b))
    .sort((x, y) => Number(Boolean(y.b.vorschlag)) - Number(Boolean(x.b.vorschlag)) || String(y.b.erstellt).localeCompare(String(x.b.erstellt)));
  const website = alle.filter(({ b }) => !istOffen(b) && websiteStand(b).wartet);
  return [...antworten.map(({ p, b }) => offeneKarte(p, b)), ...website.map(({ p, b }) => websiteKarte(p, b))];
}

function profilKarte(profil, zuordnung) {
  const d = ladeProfil(profil);
  const kopf = `<h3>${esc(PROFILE[profil].name)}</h3>`;
  // Ein Dashboard-Import zeigt sich auch ohne zugeordneten Standort
  if (!d) return `<div class="box">${kopf}<p style="margin:6px 0 0">${zuordnung?.[profil] ? 'Noch nicht abgerufen.' : 'Noch kein Standort zugeordnet.'}</p></div>`;
  const ausDashboard = d.quelle === 'dashboard';
  const gezeigt = d.bewertungen.filter((b) => websiteStand(b).zeigen);
  const rest = d.bewertungen.filter((b) => !istOffen(b) && !websiteStand(b).wartet);
  const klapp = (titel, liste) => (liste.length ? `<details><summary>${titel} (${liste.length})</summary>${liste.map((b) => archivZeile(profil, b)).join('')}</details>` : '');
  return `<div class="box">${kopf}
<p class="wert">${d.durchschnitt ? Number(d.durchschnitt).toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) : 'ohne'} <span class="sterne">★</span></p>
<p style="margin:0">${d.anzahl ?? d.bewertungen.length} Bewertungen bei Google</p>
<p class="wann" style="margin:4px 0 0">${ausDashboard ? 'Aus dem Dashboard importiert, neue kommen erst nach der API-Freigabe von selbst dazu. ' : ''}Stand ${esc(datum(d.abgerufen))}</p>
${klapp('Auf der Website', gezeigt)}
${klapp('Erledigte Bewertungen', rest)}</div>`;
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
  let anbindung, technik = '';
  if (!google.konfiguriert()) anbindung = einrichtung(publicUrl);
  else if (!google.verbunden()) {
    anbindung = `<div class="box"><b>Noch nicht mit Google verbunden.</b>
<p style="margin:4px 0 12px">Anmeldung mit dem Google-Konto, das Inhaber oder Administrator beider Unternehmensprofile ist.</p>
<form method="post" action="/google/verbinden"><button class="haupt">Mit Google verbinden</button></form></div>`;
  } else {
    const zeiten = uhrzeiten.map((h) => `${h} Uhr`).join(' und ');
    technik = `<p style="margin:10px 0 0">Mit Google verbunden${g.verbundenAm ? ` seit ${esc(datum(g.verbundenAm))}` : ''}. Abruf täglich um ${esc(zeiten)}, letzter Abruf ${esc(datum(abgleich.letzter) || 'noch keiner seit dem Start')}${abgleich.ergebnis ? `: ${esc(abgleich.ergebnis)}` : ''}</p>
<p style="margin:8px 0 0">Die Website übernimmt Schnitt, Anzahl und neue Bewertungen mit fünf Sternen einmal täglich nach dem ersten Abruf.${website.ergebnis ? ` Zuletzt ${esc(datum(website.letzter))}: ${esc(website.ergebnis)}` : ''}</p>
<div class="aktionen" style="margin-bottom:0">
<form method="post" action="/bewertungen/abrufen"><button>Jetzt bei Google abrufen</button></form>
<form method="post" action="/bewertungen/website"><button>Website jetzt abgleichen</button></form>
<a href="/bewertungen?standorte=1" style="align-self:center">Standorte zuordnen</a>
<form method="post" action="/google/trennen" onsubmit="return confirm('Verbindung zu Google trennen? Der Abruf ruht, bis neu verbunden wird.')"><button class="leise">Verbindung trennen</button></form>
</div>`;
    anbindung = `${standortFehler ? `<div class="box fehler"><b>Standorte konnten nicht geladen werden:</b> ${esc(standortFehler)}</div>` : ''}
${standortListe ? zuordnungFormular(standortListe, zuordnung) : ''}`;
  }
  const aufgaben = zuTun();
  const mitImport = PROFIL_IDS.some((p) => { const d = ladeProfil(p); return !d || d.quelle === 'dashboard'; });
  return rahmen('Bewertungen', `${STIL}
<h1>Google-Bewertungen</h1>
${meldung ? `<div class="box fertig">${esc(meldung)}</div>` : ''}
${anbindung}
${abgleich.fehler ? `<div class="box fehler"><b>Der letzte Abruf ist gescheitert:</b> ${esc(abgleich.ergebnis)}</div>` : ''}
${aufgaben.length ? `<h2>Zu tun (${aufgaben.length})</h2>${aufgaben.join('')}` : '<div class="box fertig"><b>Nichts zu tun.</b> Neue Bewertungen und offene Entscheidungen erscheinen hier.</div>'}
<h2>Überblick</h2>
<div class="profile">${PROFIL_IDS.map((p) => profilKarte(p, zuordnung)).join('')}</div>
${mitImport ? importFormular() : ''}
${technik ? `<details class="box technik"><summary>Abruf und Einstellungen</summary>${technik}</details>` : ''}`, 'bewertungen');
}

/** Kurze Zwischenseite nach dem Rueckruf von Google. Der Rueckruf selbst traegt kein Sitzungs-Cookie
 * (SameSite=Strict), die Weiterleitung von hier aus schon. */
export function rueckrufSeite(ok, text) {
  return `<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="robots" content="noindex,nofollow">
<meta http-equiv="refresh" content="${ok ? 1 : 30};url=/bewertungen?${ok ? 'standorte=1&' : ''}m=${encodeURIComponent(text)}"><title>Google-Anmeldung</title></head>
<body style="font:17px/1.6 Arial,sans-serif;padding:40px;color:#3B3C42"><p>${esc(text)}</p><p><a href="/bewertungen?${ok ? 'standorte=1&' : ''}m=${encodeURIComponent(text)}">Weiter zu den Bewertungen</a></p></body></html>`;
}

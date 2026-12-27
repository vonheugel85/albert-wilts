// Google-Bewertungen der beiden Unternehmensprofile: Ablage, Abgleich mit Google, Antworten.
//
//   <DATA_DIR>/bewertungen/<profil>.json    Stand je Profil (wilts, box)
//   <DATA_DIR>/bewertungen/zeitplan.json    letzter gelaufener Termin
//
// Abgleich (gleicheAb): holt alle Bewertungen beider Profile und vergleicht sie mit der Ablage.
//   - Der erste Abgleich eines Profils uebernimmt den Bestand still: keine Mail, kein Vorschlag
//     (bei Albert Wilts sind das rund 150 Bewertungen). Vorschlaege gibt es dort auf Knopfdruck.
//   - Danach: neue Bewertung oder geaenderter Text bzw. geaenderte Sterne ohne Antwort danach
//     ergibt Status "offen", einen Antwortvorschlag und eine Mail je Lauf (nicht je Bewertung).
//   - Steht bei Google eine Antwort, ist die Bewertung "beantwortet", egal von wo geantwortet wurde.
//   - Fehlt eine Bewertung in der vollstaendigen Liste, wird sie als entfernt markiert, nicht geloescht.
//
// Status je Bewertung: offen (Antwort fehlt), beantwortet (Antwort steht bei Google),
// erledigt (von Hand ohne Antwort abgehakt).
//
// Dashboard-Import (importiereDashboard): Ueberbrueckung, solange Google den API-Zugang nicht
// freigegeben hat (Manuel, 08.12.2026). Die Bewertungen werden einmal im Unternehmensprofil-Dashboard
// ausgelesen und als Datei hochgeladen. Ein solches Profil hat quelle "dashboard" und keinen standort.
// Der erste Abgleich ueber die API ersetzt den Import und nimmt Entwurf, Status und Verlauf mit.
//
// Zeitplan: zweimal taeglich zur vollen Stunde nach deutscher Zeit, BEWERTUNGEN_UHRZEITEN
// (Default "8,18"). Lief der Server zur Stunde nicht, holt er den Termin nach dem Start nach.
// Polling statt Pub/Sub-Benachrichtigung von Google: zwei Abrufe am Tag brauchen keine weitere
// Infrastruktur, und Manuel wollte ausdruecklich zweimal taeglich (07.12.2026).
import { mkdirSync, readFileSync, writeFileSync, existsSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import * as google from './google.mjs';
import { websiteStand } from './website-bewertungen.mjs';
import { schlageAntwortVor, pruefeAntwort, PROFILE } from './antwort.mjs';
import { melde } from './melden.mjs';

const DATA = process.env.DATA_DIR ?? './data';
const ORDNER = join(DATA, 'bewertungen');
mkdirSync(ORDNER, { recursive: true });
const PUBLIC_URL = process.env.PUBLIC_URL ?? `http://localhost:${process.env.PORT ?? 8080}`;
const BISHERIGE_ANTWORTEN = 10; // so viele fruehere Antworten sieht das Modell je Vorschlag
const MAX_VORSCHLAEGE_JE_LAUF = 10; // Deckel gegen Kosten, falls ein Lauf unerwartet viele "neue" sieht
// Erstabgleich: Unbeantwortetes, das aelter ist, gilt als Altbestand und wandert abgehakt ins Archiv
// (dort "Wieder oeffnen"). Sonst stuende am ersten Tag der ganze Rueckstand der letzten Jahre offen.
export const ALTBESTAND_TAGE = 60;

export const PROFIL_IDS = Object.keys(PROFILE);
const pfad = (profil) => {
  if (!PROFIL_IDS.includes(profil)) throw new Error(`Unbekanntes Profil ${profil}`);
  return join(ORDNER, `${profil}.json`);
};
const lies = (p) => (existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : null);
function schreibe(p, daten) {
  writeFileSync(p + '.tmp', JSON.stringify(daten, null, 2));
  renameSync(p + '.tmp', p);
}

export const ladeProfil = (profil) => lies(pfad(profil));
const speichereProfil = (d) => schreibe(pfad(d.profil), d);
const vermerke = (b, text) => { b.verlauf = [...(b.verlauf ?? []), { zeit: new Date().toISOString(), text }]; };

function finde(profil, id) {
  const d = ladeProfil(profil);
  const b = d?.bewertungen.find((x) => x.id === id);
  if (!b) throw new Error('Bewertung nicht gefunden');
  return { d, b };
}

// ── Abgleich ───────────────────────────────────────────────────────────────
export const abgleich = { laeuft: false, letzter: null, ergebnis: null };

// Google haengt an jeden Text eine maschinelle Uebersetzung an und rechnet sie gelegentlich neu.
// Zum Vergleich zaehlt nur, was die Person selbst geschrieben hat.
export const original = (text) => {
  const t = String(text ?? '');
  const o = t.match(/\(Original\)\s*([\s\S]*)$/); // fremdsprachige Fassung: Uebersetzung zuerst, Original danach
  return (o && t.startsWith('(Translated by Google)') ? o[1] : t.split('(Translated by Google)')[0]).replace(/\s+/g, ' ').trim();
};

/** Hat die Person ihre Bewertung geaendert? Bleibt Googles Aenderungszeit gleich, war sie es nicht,
 * egal was sich am gelieferten Text getan hat (27.12.2026: eine Bewertung von 2020 galt als geaendert). */
const vonPersonGeaendert = (b, r) => (b.text !== r.text || b.sterne !== r.sterne)
  && !(b.geaendert && b.geaendert === r.geaendert)
  && (original(b.text) !== original(r.text) || b.sterne !== r.sterne);

/** Vergleicht eine frisch geholte Liste mit der Ablage. Reine Funktion, damit sie ohne Google testbar ist.
 * @returns {{daten: object, neue: object[], geaenderte: object[]}} */
export function fuehreZusammen(alt, profil, standort, g, jetzt = new Date().toISOString()) {
  const erst = !alt || alt.standort !== standort; // anderer Standort zugeordnet: wie ein Erstabgleich
  const bekannt = new Map((erst ? [] : alt.bewertungen).map((b) => [b.id, b]));
  // Liegt ein Dashboard-Import vor, ist dies sein erster Abgleich ueber die API
  const importiert = erst && alt?.quelle === 'dashboard' ? alt.bewertungen : null;
  const ausImport = importiert ? importZuordner(importiert) : () => null;
  let zusammengefuehrt = 0;
  const neue = [], geaenderte = [], liste = [];
  for (const r of g.bewertungen) {
    const b = bekannt.get(r.id);
    bekannt.delete(r.id);
    if (!b) {
      const alter = (Date.parse(jetzt) - Date.parse(r.erstellt)) / 86_400_000;
      const altbestand = erst && !r.antwort && !(alter <= ALTBESTAND_TAGE); // ohne Datum: Altbestand
      const eintrag = { ...r, status: r.antwort ? 'beantwortet' : altbestand ? 'erledigt' : 'offen', vorschlag: null, gesehen: jetzt, entfernt: false, verlauf: [] };
      const imp = ausImport(r);
      if (imp) {
        // Entwurf, Verlauf und der von Hand gesetzte Status bleiben. Eine Antwort bei Google geht vor.
        zusammengefuehrt++;
        eintrag.vorschlag = imp.vorschlag ?? null;
        eintrag.verlauf = [...(imp.verlauf ?? [])];
        if (!r.antwort && imp.status !== 'beantwortet') eintrag.status = imp.status;
        vermerke(eintrag, 'Beim ersten Abgleich über die API mit dem Dashboard-Import zusammengeführt');
      } else vermerke(eintrag, altbestand ? `Beim ersten Abgleich als Altbestand abgelegt (älter als ${ALTBESTAND_TAGE} Tage)` : erst ? 'Beim ersten Abgleich übernommen' : 'Neu bei Google gefunden');
      if (!erst && !r.antwort) neue.push(eintrag);
      liste.push(eintrag);
      continue;
    }
    const inhaltNeu = vonPersonGeaendert(b, r);
    const antwortDanach = r.antwort?.zeit && r.geaendert && r.antwort.zeit >= r.geaendert;
    const eintrag = { ...b, ...r, entfernt: false };
    if (inhaltNeu && !antwortDanach) {
      eintrag.status = 'offen';
      eintrag.vorschlag = null;
      vermerke(eintrag, `Bewertung geändert (vorher ${b.sterne} Sterne)`);
      geaenderte.push(eintrag);
    } else if (r.antwort) {
      if (b.status !== 'beantwortet') vermerke(eintrag, 'Antwort steht bei Google');
      eintrag.status = 'beantwortet';
    } else if (b.status === 'beantwortet') {
      // Antwort bei Google verschwunden. Frisch aus dem Portal veroeffentlichte Antworten tauchen
      // in der Liste manchmal erst spaeter auf, deshalb einen Tag Schonfrist.
      const frisch = b.antwort?.zeit && Date.parse(jetzt) - Date.parse(b.antwort.zeit) < 24 * 3600_000;
      if (frisch) eintrag.antwort = b.antwort;
      else { eintrag.status = 'offen'; vermerke(eintrag, 'Antwort bei Google nicht mehr vorhanden'); }
    }
    liste.push(eintrag);
  }
  // Was Google nicht mehr liefert: behalten und markieren, aber nur bei vollstaendiger Liste
  for (const b of bekannt.values()) {
    if (g.vollstaendig && !b.entfernt) vermerke(b, 'Bei Google nicht mehr vorhanden');
    liste.push({ ...b, entfernt: g.vollstaendig ? true : b.entfernt });
  }
  liste.sort((a, b) => String(b.erstellt).localeCompare(String(a.erstellt)));
  const daten = { profil, standort, durchschnitt: g.durchschnitt, anzahl: g.anzahl, abgerufen: jetzt, erstabgleich: erst ? jetzt : alt.erstabgleich, bewertungen: liste };
  // Importierte ohne Gegenstueck bei der API fallen weg: sie hatten nie eine Adresse bei Google
  if (importiert) daten.import = { importiert: alt.importiert ?? null, zusammengefuehrt, ohneTreffer: importiert.length - zusammengefuehrt };
  else if (!erst && alt.import) daten.import = alt.import;
  return { daten, neue, geaenderte };
}

// ── Import aus dem Dashboard ───────────────────────────────────────────────
const inhalt = (b) => `${b.autor}\n${b.sterne}\n${String(b.text ?? '').replace(/\s+/g, ' ').trim()}`;

/** Sucht zu einer Bewertung aus der API den importierten Eintrag: ueber die Kennung, sonst ueber
 * Autor, Sterne und Text, aber nur bei genau einem Kandidaten. Jeder Eintrag wird einmal vergeben. */
function importZuordner(liste) {
  const frei = new Set(liste);
  const nachId = new Map(liste.map((b) => [b.id, b]));
  const nachInhalt = new Map();
  for (const b of liste) nachInhalt.set(inhalt(b), [...(nachInhalt.get(inhalt(b)) ?? []), b]);
  return (r) => {
    let b = nachId.get(r.id);
    if (!b || !frei.has(b)) {
      const kandidaten = (nachInhalt.get(inhalt(r)) ?? []).filter((x) => frei.has(x));
      b = kandidaten.length === 1 ? kandidaten[0] : null;
    }
    if (b) frei.delete(b);
    return b ?? null;
  };
}

const IMPORT_MAX = 3000;
const istDatum = (t) => typeof t === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(t) && !Number.isNaN(Date.parse(t));

/** Prueft die hochgeladene Datei und bringt sie in die Form der Ablage. Wirft mit lesbarem Grund.
 * Format: { quelle: "dashboard", gelesen: ISO, profile: { wilts: [...], box: [...] } }, je Eintrag
 * { id, autor, sterne, text, erstellt: ISO, ungefaehr: bool, antwort: null | { text, zeit: ISO, ungefaehr } }. */
export function leseImport(roh) {
  let j;
  try { j = typeof roh === 'string' ? JSON.parse(roh) : roh; } catch { throw new Error('Die Datei ist kein gültiges JSON'); }
  if (j?.quelle !== 'dashboard' || !j.profile || typeof j.profile !== 'object') throw new Error('Die Datei ist kein Dashboard-Import');
  if (!istDatum(j.gelesen)) throw new Error('In der Datei fehlt der Zeitpunkt des Auslesens');
  const profile = {};
  for (const [profil, liste] of Object.entries(j.profile)) {
    if (!PROFIL_IDS.includes(profil)) throw new Error(`Unbekanntes Profil ${profil}`);
    if (!Array.isArray(liste) || liste.length > IMPORT_MAX) throw new Error(`${PROFILE[profil].kurz}: keine Liste oder mehr als ${IMPORT_MAX} Einträge`);
    const ids = new Set();
    profile[profil] = liste.map((e, i) => {
      const wo = `${PROFILE[profil].kurz}, Eintrag ${i + 1}`;
      if (typeof e?.id !== 'string' || !/^[\w-]{1,200}$/.test(e.id)) throw new Error(`${wo}: Kennung fehlt oder hat unerlaubte Zeichen`);
      if (ids.has(e.id)) throw new Error(`${wo}: Kennung doppelt`);
      ids.add(e.id);
      if (typeof e.autor !== 'string' || !e.autor.trim() || e.autor.length > 200) throw new Error(`${wo}: Autor fehlt`);
      if (!Number.isInteger(e.sterne) || e.sterne < 1 || e.sterne > 5) throw new Error(`${wo}: Sterne müssen 1 bis 5 sein`);
      if (typeof e.text !== 'string' || e.text.length > 8000) throw new Error(`${wo}: Text fehlt oder ist zu lang`);
      if (!istDatum(e.erstellt)) throw new Error(`${wo}: Datum fehlt`);
      const a = e.antwort;
      if (a != null && (typeof a.text !== 'string' || !a.text.trim() || a.text.length > 8000 || !istDatum(a.zeit))) throw new Error(`${wo}: Antwort unvollständig`);
      return {
        id: e.id, name: null, autor: e.autor.trim(), sterne: e.sterne, text: e.text.trim(), erstellt: e.erstellt, geaendert: null,
        ...(e.ungefaehr ? { erstelltUngefaehr: true } : {}),
        antwort: a ? { text: a.text.trim(), zeit: a.zeit, zustand: null, ...(a.ungefaehr ? { ungefaehr: true } : {}) } : null,
      };
    });
  }
  if (!Object.keys(profile).length) throw new Error('Die Datei enthält kein Profil');
  return { gelesen: j.gelesen, profile };
}

/** Legt die importierte Liste eines Profils ab. Reine Funktion. Status wie beim Erstabgleich: mit
 * Antwort beantwortet, aelter als ALTBESTAND_TAGE abgehakt, sonst offen. Ein erneuter Import behaelt
 * Entwurf, Verlauf und den von Hand gesetzten Status; was in der neuen Datei fehlt, bleibt stehen. */
export function uebernimmImport(alt, profil, eintraege, gelesen, jetzt = new Date().toISOString()) {
  if (alt && alt.quelle !== 'dashboard') throw new Error(`${PROFILE[profil].kurz} ist schon über die API abgeglichen, ein Import würde diesen Stand überschreiben`);
  const bekannt = new Map((alt?.bewertungen ?? []).map((b) => [b.id, b]));
  const liste = eintraege.map((r) => {
    const b = bekannt.get(r.id);
    bekannt.delete(r.id);
    const alter = (Date.parse(gelesen) - Date.parse(r.erstellt)) / 86_400_000;
    const status = r.antwort ? 'beantwortet' : b && b.status !== 'beantwortet' ? b.status : alter <= ALTBESTAND_TAGE ? 'offen' : 'erledigt';
    const eintrag = { ...r, status, vorschlag: b?.vorschlag ?? null, gesehen: b?.gesehen ?? jetzt, entfernt: false, verlauf: [...(b?.verlauf ?? [])] };
    if (!b) vermerke(eintrag, status === 'erledigt' ? `Aus dem Dashboard importiert, als Altbestand abgelegt (älter als ${ALTBESTAND_TAGE} Tage)` : 'Aus dem Dashboard importiert');
    else if (b.status !== status) vermerke(eintrag, status === 'beantwortet' ? 'Antwort steht bei Google (erneuter Import)' : 'Antwort bei Google nicht mehr vorhanden (erneuter Import)');
    return eintrag;
  });
  liste.push(...bekannt.values());
  liste.sort((a, b) => String(b.erstellt).localeCompare(String(a.erstellt)));
  const sichtbar = liste.filter((b) => !b.entfernt);
  return {
    profil, standort: null, quelle: 'dashboard', importiert: jetzt,
    durchschnitt: sichtbar.length ? sichtbar.reduce((n, b) => n + b.sterne, 0) / sichtbar.length : null, anzahl: sichtbar.length,
    abgerufen: gelesen, erstabgleich: null, bewertungen: liste,
  };
}

/** Nimmt die hochgeladene Datei an und legt sie ab. Keine Mail, kein Vorschlag: wie ein Erstabgleich.
 * @returns {string} Kurzmeldung fuer die Portalseite */
export function importiereDashboard(roh) {
  const { gelesen, profile } = leseImport(roh);
  // Erst alles rechnen, dann schreiben: ein Fehler im zweiten Profil laesst das erste unberuehrt
  const fertig = Object.entries(profile).map(([profil, eintraege]) => uebernimmImport(ladeProfil(profil), profil, eintraege, gelesen));
  for (const d of fertig) speichereProfil(d);
  return fertig.map((d) => `${PROFILE[d.profil].kurz}: ${anzahlText(d.bewertungen.length)}, ${d.bewertungen.filter((b) => b.status === 'offen').length} offen`).join(' · ');
}

const websiteSatz = (b) => {
  const w = websiteStand(b);
  if (w.wartet) return [`Website: Bitte im Portal entscheiden, ob sie gezeigt wird (im Text steht „${w.wartet}“).`, ''];
  return w.zeigen ? ['Website: erscheint mit dem täglichen Abgleich von allein.', ''] : [];
};
const anzahlText = (n) => `${n} ${n === 1 ? 'Bewertung' : 'Bewertungen'}`;
const sterne = (n) => (n ? `${n} ${n === 1 ? 'Stern' : 'Sterne'}` : 'ohne Sterne');

/** Holt beide Profile, legt Vorschlaege an und meldet Neues per Mail. Wirft nicht, das Ergebnis steht in abgleich. */
export async function gleicheAb({ anlass = 'Zeitplan' } = {}) {
  if (abgleich.laeuft) return abgleich;
  if (!google.verbunden()) { abgleich.ergebnis = 'Nicht mit Google verbunden'; return abgleich; }
  abgleich.laeuft = true;
  const meldungen = [], fehler = [], teile = [];
  let budget = MAX_VORSCHLAEGE_JE_LAUF;
  try {
    const zuordnung = google.ladeGoogle().standorte ?? {};
    for (const profil of PROFIL_IDS) {
      const standort = zuordnung[profil];
      if (!standort) { teile.push(`${PROFILE[profil].kurz}: kein Standort zugeordnet`); continue; }
      try {
        const g = await google.bewertungen(standort);
        const { daten, neue, geaenderte } = fuehreZusammen(ladeProfil(profil), profil, standort, g);
        for (const b of [...neue, ...geaenderte]) {
          if (budget-- <= 0) { vermerke(b, 'Kein Vorschlag in diesem Lauf (Obergrenze), bitte von Hand anfordern'); continue; }
          try {
            b.vorschlag = await schlageAntwortVor(profil, b, { bisherige: letzteAntworten(daten, b.id) });
            vermerke(b, 'Antwortvorschlag erstellt');
          } catch (e) {
            vermerke(b, `Antwortvorschlag gescheitert: ${e.message}`);
            console.error('[bewertungen] Vorschlag', profil, b.id, e.message);
          }
        }
        speichereProfil(daten);
        for (const b of neue) meldungen.push({ profil, b, art: 'Neue Bewertung' });
        for (const b of geaenderte) meldungen.push({ profil, b, art: 'Geänderte Bewertung' });
        teile.push(`${PROFILE[profil].kurz}: ${anzahlText(daten.bewertungen.filter((b) => !b.entfernt).length)}, ${neue.length} neu${geaenderte.length ? `, ${geaenderte.length} geändert` : ''}`);
      } catch (e) {
        fehler.push(`${PROFILE[profil].kurz}: ${e.message}`);
        console.error('[bewertungen]', profil, e);
      }
    }
    if (meldungen.length) {
      const eine = meldungen.length === 1 ? meldungen[0] : null;
      const betreff = eine
        ? `${eine.art} bei Google: ${PROFILE[eine.profil].kurz}, ${sterne(eine.b.sterne)} von ${eine.b.autor}`
        : `${meldungen.length} neue oder geänderte Google-Bewertungen`;
      const text = meldungen.map(({ profil, b, art }) => [
        `${art}: ${PROFILE[profil].name}`,
        `${sterne(b.sterne)} von ${b.autor}, ${(b.erstellt ?? '').slice(0, 10)}`,
        b.text ? `„${b.text}“` : '(ohne Text)',
        '',
        b.vorschlag ? `Antwortvorschlag:\n${b.vorschlag.text}${b.vorschlag.hinweis ? `\n\nHinweis: ${b.vorschlag.hinweis}` : ''}` : 'Kein Antwortvorschlag, bitte im Portal anfordern.',
        '',
        ...websiteSatz(b),
        `${PUBLIC_URL}/bewertungen#b-${b.id}`,
      ].join('\n')).join('\n\n────────\n\n');
      await melde(betreff, `${text}\n\nAntworten gehen erst nach deinem Klick im Portal zu Google.`);
    }
    if (fehler.length) await melde('Backend: Abgleich der Google-Bewertungen gescheitert', `${fehler.join('\n')}\n\n${PUBLIC_URL}/bewertungen`);
    abgleich.ergebnis = [...teile, ...fehler.map((f) => `Fehler ${f}`)].join(' · ') || 'Nichts zu tun';
  } finally {
    abgleich.letzter = new Date().toISOString();
    abgleich.fehler = fehler.length;
    abgleich.anlass = anlass;
    abgleich.laeuft = false;
  }
  return abgleich;
}

// ── Aktionen aus dem Portal ────────────────────────────────────────────────
// Formulare schicken Zeilenumbrueche als CRLF: vereinheitlichen, sonst gilt jeder Text als geaendert
// und das CR ginge mit zu Google.
const rein = (text) => String(text ?? '').replace(/\r\n?/g, '\n').trim();

/** @returns {boolean} ob sich der Text geaendert hat */
export function speichereVorschlag(profil, id, text) {
  const { d, b } = finde(profil, id);
  const t = rein(text);
  if (t === (b.vorschlag?.text ?? '')) return false;
  b.vorschlag = { ...(b.vorschlag ?? {}), text: t, zeit: new Date().toISOString(), bearbeitet: true };
  vermerke(b, 'Vorschlag von Hand geändert');
  speichereProfil(d);
  return true;
}

/**
 * Die letzten Antworten eines Profils, neueste zuerst: was bei Google steht, sonst der eigene Entwurf
 * (auch der abgehakter Import-Eintraege, deren Antwort von Hand bei Google eingefuegt wurde).
 * Geht in den Vorschlag, damit er sich daneben nicht wiederholt, siehe antwort.mjs.
 */
export function letzteAntworten(daten, ausserId, anzahl = BISHERIGE_ANTWORTEN) {
  const liste = [];
  for (const b of daten?.bewertungen ?? []) {
    if (b.id === ausserId || b.entfernt) continue;
    const a = b.antwort?.text ? b.antwort : b.vorschlag?.text ? b.vorschlag : null;
    if (a) liste.push({ text: a.text, zeit: String(a.zeit ?? '') });
  }
  return liste.sort((x, y) => y.zeit.localeCompare(x.zeit)).slice(0, anzahl).map((a) => a.text);
}

export async function schlageNeuVor(profil, id) {
  const { d, b } = finde(profil, id);
  b.vorschlag = await schlageAntwortVor(profil, b, { bisherige: letzteAntworten(d, id) });
  vermerke(b, 'Antwortvorschlag neu erstellt');
  speichereProfil(d);
}

/** Schreibt die Antwort zu Google. Der Text kommt aus dem Formular, damit genau das Gelesene rausgeht. */
export async function veroeffentliche(profil, id, text) {
  const { d, b } = finde(profil, id);
  const t = rein(text);
  // Erst als Entwurf sichern: scheitert die Pruefung oder Google, ist der getippte Text nicht weg
  if (t && t !== b.vorschlag?.text) { b.vorschlag = { ...(b.vorschlag ?? {}), text: t, zeit: new Date().toISOString(), bearbeitet: true }; speichereProfil(d); }
  const { fehler } = pruefeAntwort(t);
  if (fehler.length) throw new Error(fehler.join(' '));
  if (b.entfernt) throw new Error('Die Bewertung ist bei Google nicht mehr vorhanden');
  if (!b.name) throw new Error('Diese Bewertung stammt aus dem Dashboard-Import. Veröffentlichen aus dem Portal geht erst nach dem ersten Abruf über die API, bis dahin die Antwort bei Google einfügen.');
  b.antwort = await google.antworte(b.name, t);
  b.status = 'beantwortet';
  vermerke(b, `Antwort veröffentlicht${b.antwort.zustand ? ` (Google: ${b.antwort.zustand})` : ''}`);
  speichereProfil(d);
}

export function setzeStatus(profil, id, status) {
  if (!['offen', 'erledigt'].includes(status)) throw new Error('Ungültiger Status');
  const { d, b } = finde(profil, id);
  if (b.status === 'beantwortet') throw new Error('Die Bewertung ist schon beantwortet');
  b.status = status;
  vermerke(b, status !== 'erledigt' ? 'Wieder geöffnet' : b.name ? 'Ohne Antwort abgehakt' : 'Abgehakt');
  speichereProfil(d);
}

/** Zeigen oder Ausblenden auf der Website von Hand. Gilt fuer genau diesen Text, siehe website-bewertungen.mjs. */
export function setzeWebsite(profil, id, zeigen) {
  const { d, b } = finde(profil, id);
  if (zeigen && (b.sterne !== 5 || !original(b.text) || b.entfernt)) throw new Error('Auf die Website kommen nur Bewertungen mit fünf Sternen und Text');
  b.website = { zeigen, text: original(b.text), zeit: new Date().toISOString() };
  vermerke(b, zeigen ? 'Für die Website freigegeben' : 'Auf der Website ausgeblendet');
  speichereProfil(d);
}

// ── Zeitplan ───────────────────────────────────────────────────────────────
const UHRZEITEN = (process.env.BEWERTUNGEN_UHRZEITEN ?? '8,18').split(',').map(Number).filter((h) => Number.isInteger(h) && h >= 0 && h <= 23).sort((a, b) => a - b);
const ZEITPLAN = join(ORDNER, 'zeitplan.json');

/** Letzter faelliger Termin als "JJJJ-MM-TT HH" nach deutscher Zeit, oder null vor dem ersten Termin des Tages. */
export function faelligerTermin(jetzt = new Date(), uhrzeiten = UHRZEITEN) {
  const t = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' }).formatToParts(jetzt).map((p) => [p.type, p.value]));
  const h = uhrzeiten.filter((u) => u <= Number(t.hour)).at(-1);
  return h === undefined ? null : `${t.year}-${t.month}-${t.day} ${String(h).padStart(2, '0')}`;
}

/** @param {() => Promise<void>} [nachErstem] laeuft einmal am Tag nach dem ersten fehlerfreien Abruf */
export function starteZeitplan(nachErstem) {
  const pruefe = async () => {
    try {
      const termin = faelligerTermin();
      if (!termin || !google.verbunden() || abgleich.laeuft) return;
      if (lies(ZEITPLAN)?.termin === termin) return;
      schreibe(ZEITPLAN, { ...lies(ZEITPLAN), termin }); // vor dem Lauf: ein Fehler soll nicht jede Minute neu anlaufen
      await gleicheAb({ anlass: `Zeitplan ${termin} Uhr` });
      const tag = termin.slice(0, 10);
      if (nachErstem && !abgleich.fehler && lies(ZEITPLAN)?.website !== tag) {
        await nachErstem();
        schreibe(ZEITPLAN, { ...lies(ZEITPLAN), website: tag });
      }
    } catch (e) { console.error('[bewertungen] Zeitplan', e); }
  };
  setTimeout(pruefe, 20_000);
  setInterval(pruefe, 60_000).unref();
  return UHRZEITEN;
}

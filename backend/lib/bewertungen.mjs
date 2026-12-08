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
// Zeitplan: zweimal taeglich zur vollen Stunde nach deutscher Zeit, BEWERTUNGEN_UHRZEITEN
// (Default "8,18"). Lief der Server zur Stunde nicht, holt er den Termin nach dem Start nach.
// Polling statt Pub/Sub-Benachrichtigung von Google: zwei Abrufe am Tag brauchen keine weitere
// Infrastruktur, und Manuel wollte ausdruecklich zweimal taeglich (07.12.2026).
import { mkdirSync, readFileSync, writeFileSync, existsSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import * as google from './google.mjs';
import { schlageAntwortVor, pruefeAntwort, PROFILE } from './antwort.mjs';
import { melde } from './melden.mjs';

const DATA = process.env.DATA_DIR ?? './data';
const ORDNER = join(DATA, 'bewertungen');
mkdirSync(ORDNER, { recursive: true });
const PUBLIC_URL = process.env.PUBLIC_URL ?? `http://localhost:${process.env.PORT ?? 8080}`;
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

export function offeneAnzahl() {
  return PROFIL_IDS.reduce((n, p) => n + (ladeProfil(p)?.bewertungen.filter((b) => b.status === 'offen' && !b.entfernt).length ?? 0), 0);
}

// ── Abgleich ───────────────────────────────────────────────────────────────
export const abgleich = { laeuft: false, letzter: null, ergebnis: null };

/** Vergleicht eine frisch geholte Liste mit der Ablage. Reine Funktion, damit sie ohne Google testbar ist.
 * @returns {{daten: object, neue: object[], geaenderte: object[]}} */
export function fuehreZusammen(alt, profil, standort, g, jetzt = new Date().toISOString()) {
  const erst = !alt || alt.standort !== standort; // anderer Standort zugeordnet: wie ein Erstabgleich
  const bekannt = new Map((erst ? [] : alt.bewertungen).map((b) => [b.id, b]));
  const neue = [], geaenderte = [], liste = [];
  for (const r of g.bewertungen) {
    const b = bekannt.get(r.id);
    bekannt.delete(r.id);
    if (!b) {
      const alter = (Date.parse(jetzt) - Date.parse(r.erstellt)) / 86_400_000;
      const altbestand = erst && !r.antwort && !(alter <= ALTBESTAND_TAGE); // ohne Datum: Altbestand
      const eintrag = { ...r, status: r.antwort ? 'beantwortet' : altbestand ? 'erledigt' : 'offen', vorschlag: null, gesehen: jetzt, entfernt: false, verlauf: [] };
      vermerke(eintrag, altbestand ? `Beim ersten Abgleich als Altbestand abgelegt (älter als ${ALTBESTAND_TAGE} Tage)` : erst ? 'Beim ersten Abgleich übernommen' : 'Neu bei Google gefunden');
      if (!erst && !r.antwort) neue.push(eintrag);
      liste.push(eintrag);
      continue;
    }
    const inhaltNeu = b.text !== r.text || b.sterne !== r.sterne;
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
  return {
    daten: { profil, standort, durchschnitt: g.durchschnitt, anzahl: g.anzahl, abgerufen: jetzt, erstabgleich: erst ? jetzt : alt.erstabgleich, bewertungen: liste },
    neue, geaenderte,
  };
}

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
            b.vorschlag = await schlageAntwortVor(profil, b);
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
        `${PUBLIC_URL}/bewertungen#b-${b.id}`,
      ].join('\n')).join('\n\n────────\n\n');
      await melde(betreff, `${text}\n\nVeröffentlicht wird nichts von allein: erst nach Freigabe im Portal.`);
    }
    if (fehler.length) await melde('Backend: Abgleich der Google-Bewertungen gescheitert', `${fehler.join('\n')}\n\n${PUBLIC_URL}/bewertungen`);
    abgleich.ergebnis = [...teile, ...fehler.map((f) => `Fehler ${f}`)].join(' · ') || 'Nichts zu tun';
  } finally {
    abgleich.letzter = new Date().toISOString();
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

export async function schlageNeuVor(profil, id) {
  const { d, b } = finde(profil, id);
  b.vorschlag = await schlageAntwortVor(profil, b);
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
  vermerke(b, status === 'erledigt' ? 'Ohne Antwort abgehakt' : 'Wieder geöffnet');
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

export function starteZeitplan() {
  const pruefe = async () => {
    try {
      const termin = faelligerTermin();
      if (!termin || !google.verbunden() || abgleich.laeuft) return;
      if (lies(ZEITPLAN)?.termin === termin) return;
      schreibe(ZEITPLAN, { termin }); // vor dem Lauf: ein Fehler soll nicht jede Minute neu anlaufen
      await gleicheAb({ anlass: `Zeitplan ${termin} Uhr` });
    } catch (e) { console.error('[bewertungen] Zeitplan', e); }
  };
  setTimeout(pruefe, 20_000);
  setInterval(pruefe, 60_000).unref();
  return UHRZEITEN;
}

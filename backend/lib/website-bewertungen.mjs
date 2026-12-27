// Stellt Schnitt, Anzahl und ausgewaehlte Google-Bewertungen einmal am Tag auf die Website.
//
// Weg wie bei den Wochenangeboten: Datei per GitHub-API ins Repo, der Webhook baut die Website neu.
// Geschrieben wird nur, wenn sich etwas geaendert hat, sonst entsteht kein Commit und kein Deploy.
// So bleibt die Seite statisch und ohne Google-Script (DSGVO).
//
// Auswahl (Manuel, 27.12.2026: automatisch, ohne Freigabe von Hand): fuenf Sterne und eigener Text.
// Zurueckgestellt wird, was auf der Website wie eine Aussage des Betriebs gelesen wuerde, vor allem zu
// Herkunft und Herstellung (CLAUDE.md, "Manufaktur und hausgemacht"). Im Portal laesst sich jede
// Bewertung zeigen oder ausblenden, das geht der Regel vor, solange der Text derselbe bleibt.
// Was bei Google verschwindet, verschwindet auch hier.
import { ladeProfil, original, PROFIL_IDS } from './bewertungen.mjs';
import { PROFILE } from './antwort.mjs';
import { holeDatei, schreibeDatei } from './github.mjs';

export const PFAD = 'site/src/data/rezensionen-google.json';
const JE_PROFIL = 24; // mehr macht den Slider nur lang
const SEIT = '2026-09-15'; // bis hierhin gilt die Auswahl von Hand, danach die Regel

// Auswahl von Hand vom 15.09.2026: Kennung bei Google und Anzeigename
const VON_HAND = new Map([
  ['AbFvOqnQ1oty9jag0rp3mEjC3CGu_MqtO_51OhCWxSWaFe0CBW-thfpiUcPxzA5WAZdnHFUok6Kt2Q', 'Erik G.'],
  ['AbFvOqnSuUgRcFo6O680xG7LgrEUvbbBhMJa2MpsfXlFdYLaMm8bB-vmS1pf_mNH53qLbaK5iWCv5g', 'Richard S.'],
  ['AbFvOqkvjmVIn4uU6Eb-eOn6gbEcm46A8hlyvT9vt8QTrwjNB1IcChZSZHB4ogIkj8eMllwVW5xMTw', 'Jörg S.'],
  ['AbFvOqmsG0yLyfYIsRlzHDJNHcKr4Ggavk7n0AGNBDGxkPUj4I7XI9_vLJJAWUiEZuE9FzrlvpmGRg', 'Nicole U.'],
  ['AbFvOqka6XwcxaZAmQkwH4hTY2h2poYpeU5gmbAqj3tZ9J3YVcyUS5ryxZ-gI5bdSlG3d9DsOZfI', 'Karin S.'],
  ['AbFvOqmro2yrWMIbvkK_rV4q0EroULNQhfE3NXw0oH7nNCHjX_uGTvsVpNBfeE3x5b6t-3-HBcmsLA', 'Heike S.'],
  ['AbFvOqmJOG6WYtUzAsdZqSDig6Y_hj3AbffOpz05GfgVKnBv5mhN9XzgUuYNuW4vg51FDdPZmQVm', 'Juergen R.'],
  ['AbFvOqkJ-u69FVHMl25XhMQ359OdDAHkyiMnrBRk5-lvpcRDk5_kdVaN2-sJ35dQmiumHtmbDji1rA', 'Der Ostfriese'],
  ['AbFvOqnMrikHk-VMMVtoJdSE_d3C9z5O53b5Ih7LdYRcFgTvAHQU--NvWCvwCM9FHg1jcRo64Ov8VA', 'Ralf M.'],
  ['AbFvOqkhLW6qB_cYMWP9yYdUSnagR64xqM4uyt2IghuFDTm4VYvkUqEYvZzzJa8LQU4JlJz9wzC9KQ', 'Sabrina K.'],
  ['AbFvOqmhKuxQn6oQCyCghQ0q1vf5QaLAkkrDPP7bnYbsXb9LKrr3sr_6UNWzJVdbvrb90MFbQU_Ggg', 'Florian T.'],
  ['AbFvOqkC6_lVN-q0E5goDIUXwI9Rsu4ikS83pbiZOJWWXRkqiTAcOOwNz4lI8k4uHhMq0iKoxbsmeg', 'Patrick M.'],
  ['AbFvOqk4EICFF88gRzEoKQMAux_VrT8rD2Hrryqc1b_3dV5rziJdIRmffx3QZJEEOl_uB530WXl5Cw', 'Inge J.'],
  ['AbFvOqmOb7cdkATHZHn5wjhVjE4JF5oDCEQUtXthp1ngwEY8HvwAxJerSHD80lw0K2O37whfRuC6IA', 'Nina'],
  ['AbFvOqkHqhBBjU8KliZmp-9P1ctN7c1OZHgpxFCMsXxN1AZkQqkcy0uYrrwjUtwHCwGe-9PKQn5tLA', 'Bianca S.'],
  ['AbFvOqnOSfvUhZUeCgrAmt3O83rBcr6SSxJ77SjUdgfGPjHnuWg8mELm6-RxfQPUKAknJnEyC2Ofog', 'Mike S.'],
  ['AbFvOqnwnNK4_WT4sgBXPVHBpe9ZHscn2112AgaxvEdLrh4T0BWU8yYpBykNIngNF8HTYGOWMM_OCQ', 'Peter S.'],
  ['AbFvOqnIwLO3_b0OORpYyxffz7xfG6znDHF0XgBmf7pBxGotGZN4xOtGtZQjZ1UaWO7bgKQeQYk-pQ', 'Eike H.'],
  ['AbFvOqktIuq9HoySTqdpf4c1Tq2DM3g75y0mTSLYQgHqNMXR5ijEljbTTPu_XHfcVheZNm9b2QoUKw', 'Kristin H.'],
  ['AbFvOqmlq4TOidm7R8FyFV-PRKNYO59OfnGdKdPDQdUWOPyDg-Cu0zY2o2wkdkTikbh2ATQApKAbag', 'Bettina B.'],
  ['AbFvOqn1sN8pbo5vKDqHpkMHnHRj6mlzIhs-KrgHQfOsvUds-THxSLkrJNs3fNl5d_3dOJETNHUw-Q', 'Dietmar B.'],
]);

const BEDENKEN = [
  [/regional|region\b|hiesig|umgebung|umland|einheimisch|von hier|aus der gegend|\bbio\b|biologisch|artgerecht|tierwohl|freiland/i, 'Aussage zu Herkunft oder Haltung'],
  [/haus ?gemacht|selbst ?gemacht|selbst ?hergestellt|eigene[rnms]? (herstellung|produktion|schlachtung)|manufaktur|hofladen|bauernhof/i, 'Aussage zu Herstellung oder Betrieb'],
  [/https?:|www\.|\S@\S|\d{5,}/i, 'Link oder Kontaktdaten'],
];

/** @returns {{zeigen: boolean, grund: string, wartet?: string}} grund ist leer, wenn die Bewertung nicht infrage
 * kommt. wartet ist die beanstandete Stelle, wenn Manuel entscheiden soll. */
export function websiteStand(b) {
  const text = original(b.text);
  if (b.entfernt || b.sterne !== 5 || !text) return { zeigen: false, grund: '' };
  if (b.website && b.website.text === text) return { zeigen: b.website.zeigen, grund: 'von Hand festgelegt' };
  const stand = String(b.geaendert ?? b.erstellt ?? '').slice(0, 10);
  if (stand <= SEIT) return VON_HAND.has(b.id) ? { zeigen: true, grund: 'Auswahl vom 15.09.2026' } : { zeigen: false, grund: 'vor dem 15.09.2026, nicht ausgewählt' };
  if (text.length < 15 || text.length > 600) return { zeigen: false, grund: 'zu kurz oder zu lang' };
  for (const [re, was] of BEDENKEN) {
    const m = re.exec(text);
    if (!m) continue;
    // Das ganze Wort zeigen, nicht nur den Treffer ("regionale" statt "regional")
    const von = text.slice(0, m.index).search(/\S*$/), bis = m.index + m[0].length;
    const wartet = text.slice(von, bis) + /^[\wäöüß]*/i.exec(text.slice(bis))[0];
    return { zeigen: false, grund: `zurückgestellt: ${was}`, wartet };
  }
  return { zeigen: true, grund: 'automatisch' };
}

/** Zahl am Reiter: unbeantwortete Bewertungen und offene Entscheidungen fuer die Website */
export function zuTunAnzahl() {
  return PROFIL_IDS.reduce((n, p) => n + (ladeProfil(p)?.bewertungen.filter((b) => !b.entfernt && (b.status === 'offen' || websiteStand(b).wartet)).length ?? 0), 0);
}

/** Vorname plus Initiale des Nachnamens. Ein einzelnes Wort und "Der ..." bleiben, wie sie sind. */
export function kurzName(autor) {
  const gross = (w) => w.charAt(0).toLocaleUpperCase('de-DE') + w.slice(1);
  const w = String(autor ?? '').trim().split(/\s+/).filter(Boolean).map(gross);
  if (w.length < 2 || /^(Der|Die|Das)$/.test(w[0])) return w.join(' ') || 'Anonym';
  return `${w[0]} ${w.at(-1).charAt(0)}.`;
}

/** Inhalt der Datei aus der Ablage. Reine Funktion, stand ist der Tag des Abrufs. */
export function baueDatei(profile) {
  const aus = {};
  for (const [profil, d] of Object.entries(profile)) {
    aus[profil] = {
      rating: Math.round(Number(d.durchschnitt) * 10) / 10,
      count: d.anzahl,
      stand: String(d.abgerufen).slice(0, 10),
      bewertungen: d.bewertungen.filter((b) => websiteStand(b).zeigen)
        .sort((a, b) => String(b.erstellt).localeCompare(String(a.erstellt))).slice(0, JE_PROFIL)
        .map((b) => ({ text: original(b.text), name: VON_HAND.get(b.id) ?? kurzName(b.autor), rating: b.sterne, datum: b.erstellt.slice(0, 10) })),
    };
  }
  return aus;
}

const ohneStand = (j) => JSON.stringify(Object.fromEntries(Object.entries(j ?? {}).map(([p, { stand, ...rest }]) => [p, rest])));

/** Prueft den neuen Stand gegen den alten. Wirft, wenn er nach einem unvollstaendigen Abruf aussieht. */
export function pruefeDatei(neu, alt) {
  for (const p of PROFIL_IDS) {
    const n = neu[p], a = alt?.[p];
    if (!n || !(n.rating >= 1 && n.rating <= 5) || !(n.count > 0)) throw new Error(`${PROFILE[p].kurz}: Schnitt oder Anzahl fehlt`);
    if (!n.bewertungen.length) throw new Error(`${PROFILE[p].kurz}: keine Bewertung zum Anzeigen`);
    if (a && n.count < a.count * 0.8) throw new Error(`${PROFILE[p].kurz}: Anzahl fällt von ${a.count} auf ${n.count}, bitte prüfen`);
  }
}

export const website = { letzter: null, ergebnis: null };

/** @returns {Promise<string>} lesbares Ergebnis. Wirft bei Fehlern, der Aufrufer meldet. */
export async function stelleOnline() {
  const profile = {};
  for (const p of PROFIL_IDS) {
    const d = ladeProfil(p);
    if (!d || d.quelle === 'dashboard') throw new Error(`${PROFILE[p].kurz}: noch nicht über die API abgerufen`);
    profile[p] = d;
  }
  const neu = baueDatei(profile);
  const { inhalt, sha } = await holeDatei(PFAD);
  const alt = JSON.parse(inhalt);
  pruefeDatei(neu, alt);
  let ergebnis = 'Website ist aktuell, nichts zu tun';
  if (ohneStand(neu) !== ohneStand(alt)) {
    const zahlen = PROFIL_IDS.map((p) => `${PROFILE[p].kurz} ${String(neu[p].rating.toFixed(1)).replace('.', ',')} bei ${neu[p].count}`).join(', ');
    const { commit } = await schreibeDatei(PFAD, JSON.stringify(neu, null, 2) + '\n', sha, `Google-Bewertungen aktualisiert: ${zahlen} (Backend, täglicher Abgleich)`);
    ergebnis = `Website aktualisiert: ${zahlen} (${commit.slice(0, 7)})`;
  }
  Object.assign(website, { letzter: new Date().toISOString(), ergebnis });
  return ergebnis;
}

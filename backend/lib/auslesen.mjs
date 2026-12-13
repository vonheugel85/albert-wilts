// Liest Laden- und Wochenmarktblatt einer Woche mit Claude aus und liefert die Woche
// in der Form von angebote.js plus Pruefbericht.
//
// Das Modell bekommt die Vorwoche als Vorlage fuer Ton, Satzbau und Laenge, und als Quelle
// fuer id und kategorie, damit Verweise und Sortierung stabil bleiben. Die Texte uebernimmt
// es nicht.
//
// Das war bis zum 13.12.2026 anders: Der System-Prompt wies an, beschreibung und detail eines
// wiederkehrenden Produkts "unveraendert" zu uebernehmen, "solange das Blatt nichts anderes
// sagt". Diese Einschraenkung hat nicht getragen. Beim Blatt der Woche 15. bis 19.12. stand
// neu "Herkunft: Deutschland" bei den Klei-Kartoffeln, das Modell hat das bemerkt und in
// unsicher geschrieben, den Text der Vorwoche ("Hiesige Klei-Kartoffeln, festkochend") aber
// trotzdem uebernommen. "Hiesig" ging so auf die Seite und in die Social-Media-Grafik,
// obwohl kein Blatt es je gesagt hatte. Eine Eigenschaft, die einmal im Text steht, wandert
// auf diesem Weg Woche fuer Woche weiter, ohne dass sie noch jemand gegen ein Blatt prueft.
//
// Seitdem gilt: jedes Angebot aus dem Blatt dieser Woche, jede Eigenschaft im Text muss dort
// stehen. Vorwochentexte sind Vorlage, nicht Vorrat (Manuel, 13.12.2026). Das Netz darunter
// ist BEHAUPTUNG in pruefen.mjs.
//
// Zubereitung gehoert nicht in die Zustandsbeschreibung: Am 11.12.2026 standen die frischen
// Rinderrouladen mit "Klassisch gefuellt und lange geschmort" auf der Seite. Kunden kamen in den
// Ladenverkauf und wollten fertig gebratene, gefuellte Rouladen mit Sosse (Anke Wilts). Der Satz
// war als Zubereitungsidee gemeint, las sich aber als Eigenschaft der Ware. Daher die Regel im
// System-Prompt, dass Zubereitungsschritte erkennbar ein Vorschlag sein muessen.
//
// Zugang: ANTHROPIC_API_KEY in der Umgebung.
import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import { WocheModell, alsWoche } from './schema.mjs';
import { pruefeWoche } from './pruefen.mjs';

export const MODELL = 'claude-opus-5-5';

const SYSTEM = `Du überträgst die wöchentlichen Angebotsblätter von Albert Wilts e.K., einem Lebensmittel-Großhandel in Upgant-Schott, in die Angebotsseite der Website.

Es gibt zwei Blätter pro Woche:
- Ladenangebote: gelten am Freitag im Ladenverkauf in Upgant-Schott. Dort steht auch das Mittagsgericht.
- Wochenmarkt Angebote: gelten auf den Wochenmärkten, mit Gültigkeitszeitraum.
Ein Produkt, das auf beiden Blättern steht, ist ein Angebot mit beiden Orten. Der Zeitraum der Woche ist der Zeitraum vom Wochenmarktblatt. Fehlt das Wochenmarktblatt, gilt Dienstag bis Samstag der Woche, in der der Freitag vom Ladenblatt liegt.

Was ein Angebot ist: eine Zeile mit Produkt, Menge und Preis, meist gefolgt von einer Beschreibungszeile. Kein Angebot sind Saisonhinweise (Weihnachtsvorbestellung, Weihnachtsverkauf), die Liste der Marktorte und Überschriften. Diese Zeilen gehören in nicht_uebernommen.

Preise und Mengen übernimmst du exakt vom Blatt, nie gerundet oder geschätzt. Aus "1 kg 10,90 €" wird preis "10,90 €" und einheit "pro kg", aus "Stück 1,50 €" wird "pro Stück", aus "5 Stück 5,00 €" wird "je 5 Stück", aus "100g 1,49 €" wird "pro 100 g", aus "4 kg 4,99 €" wird "je 4 kg", aus "Portion" wird "pro Portion".

Texte schreibst du für Kundinnen und Kunden auf der Website, sachlich und appetitlich, ohne Werbesprech. Titel ist der Produktname vom Blatt. beschreibung ist ein kurzer Satz für die Kachel, detail sind zwei kurze Sätze für den Detaildialog.

Jedes Angebot schreibst du aus dem Blatt dieser Woche, auch wenn dasselbe Produkt schon in der Vorwoche stand. Die Vorwoche ist kein Vorrat an Texten, sondern eine Vorlage für Ton, Satzbau und Länge. Aus ihr übernimmst du nur id und kategorie, damit Verweise und Sortierung stabil bleiben.

beschreibung und detail übernimmst du nie wörtlich aus der Vorwoche. Jede Eigenschaft, die darin steht, muss auf dem Blatt dieser Woche stehen: Herkunft, Sorte, Haltung, Qualität, Zustand, Zubereitung. Steht sie dort nicht, lässt du sie weg, auch wenn sie in der Vorwoche stand und plausibel wirkt. Du ergänzt nichts aus eigenem Wissen über das Produkt. Weicht das Blatt von der Vorwoche ab, folgst du dem Blatt und schreibst die Abweichung in unsicher.

Ein Beispiel für den Fehler, der nicht passieren darf: Das Blatt nennt "Klei-Kartoffeln Glorietta, Herkunft: Deutschland". In der Vorwoche stand "Hiesige Klei-Kartoffeln, festkochend". Richtig ist dann "Festkochend", nicht "Hiesige", denn hiesig steht nicht auf dem Blatt und Deutschland ist nicht hiesig.

Schreibregeln, ohne Ausnahme:
- Echte Umlaute und ß.
- Keine Gedankenstriche, keine Bindestriche als Satzzeichen. Komma, Punkt oder Doppelpunkt.
- Kein kaufmännisches Und, kein Prozentzeichen: "und", "Prozent".
- Keine Gendersternchen oder Binnenformen.
- Ansprache Sie, nie du.
- Zahlen bis zwölf im Fließtext ausschreiben.
- Der Laden heißt Ladenverkauf.
- Du beschreibst die Ware in dem Zustand, in dem sie über die Theke geht. Zubereitungsschritte wie füllen, braten, schmoren oder garen schreibst du nur so, dass sie erkennbar ein Vorschlag für zu Hause sind ("Gut geeignet zum Schmoren"), nie als Eigenschaft der Ware ("Klassisch gefüllt und lange geschmort"). Rohe Ware darf nie klingen, als wäre sie fertig zubereitet, gefüllt, gepökelt oder gebraten. Steht ein solcher Schritt auf dem Blatt und ist unklar, ob die Ware ihn schon hinter sich hat, lässt du ihn weg und schreibst die Zeile in unsicher.
- "Hausgemacht", "Manufaktur", "eigene Herstellung" und ähnliches übernimmst du nicht vom Blatt. Albert Wilts stellt nur marinierte Pfannengerichte selbst her, Feinkost kommt von Zulieferern. Lass solche Wörter weg: aus "Hausgemachter Geflügelsalat" wird "Geflügelsalat".

dauerhaft ist nur für Standardartikel, die jede Woche gelten. Bisher ist das nur "Frische Hähnchenkeulen", Kategorie "Jede Woche für Sie".

Bekannte Kategorien: Geflügel, Schwein, Rind, Wild, Schinken, Hausmannskost, Feinkost, Kartoffeln, Jede Woche für Sie. Eine neue nur, wenn keine passt.

Feste Felder setzt das Programm selbst, du lieferst sie nicht: Badge und Vorbestellhinweis des Mittagsgerichts, das Label des Zeitraums und die Reihenfolge. In quelle stehen die Zeilen vom Blatt wörtlich, mehrere Zeilen getrennt durch " / ".

Was unklar ist (unleserliche Zeile, Preis ohne Menge, widersprüchliche Angaben zwischen den Blättern), schreibst du in unsicher, statt zu raten.`;

function nutzerText({ laden, markt, vorwoche }) {
  const teile = [];
  teile.push(laden ? `<ladenblatt>\n${laden}\n</ladenblatt>` : '<ladenblatt>liegt diese Woche nicht vor</ladenblatt>');
  teile.push(markt ? `<wochenmarktblatt>\n${markt}\n</wochenmarktblatt>` : '<wochenmarktblatt>liegt diese Woche nicht vor</wochenmarktblatt>');
  if (vorwoche) teile.push(`<vorwoche>\n${JSON.stringify(vorwoche, null, 2)}\n</vorwoche>`);
  teile.push('Übertrage die Angebote dieser Woche.');
  return teile.join('\n\n');
}

/**
 * @param {{laden?: string, markt?: string, vorwoche?: object}} eingabe  Text der Blaetter, Vorwoche aus angebote.js
 * @returns {Promise<{woche: object, modell: object, pruefung: {fehler: any[], hinweise: any[]}, nutzung: object}>}
 */
export async function liesWoche(eingabe, { client = new Anthropic(), effort = 'high' } = {}) {
  if (!eingabe.laden && !eingabe.markt) throw new Error('Weder Laden- noch Wochenmarktblatt übergeben');
  const antwort = await client.beta.messages.parse({
    model: MODELL,
    max_tokens: 16000,
    // Fallback bei einer Ablehnung durch die Sicherheitsfilter; bei Angebotsblaettern nicht zu
    // erwarten, kostet aber nichts, solange es nicht greift.
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    system: SYSTEM,
    messages: [{ role: 'user', content: nutzerText(eingabe) }],
    output_config: { effort, format: betaZodOutputFormat(WocheModell) },
  });
  if (antwort.stop_reason === 'refusal') throw new Error(`Modell hat abgelehnt: ${antwort.stop_details?.category ?? 'ohne Kategorie'}`);
  if (antwort.stop_reason === 'max_tokens') throw new Error('Antwort abgeschnitten (max_tokens)');
  const modell = antwort.parsed_output;
  if (!modell) throw new Error('Antwort ließ sich nicht als Woche lesen');

  const woche = alsWoche(modell);
  const quellenzeilen = new Map(modell.angebote.map((a) => [a.id, a.quelle]));
  if (modell.mittagsgericht) quellenzeilen.set('mittagsgericht', modell.mittagsgericht.quelle);
  const pruefung = pruefeWoche(woche, { laden: eingabe.laden, markt: eingabe.markt }, { quellenzeilen });
  for (const u of modell.unsicher) pruefung.hinweise.push({ feld: 'modell', text: `Unsicher: ${u}` });
  return { woche, modell, pruefung, nutzung: { modell: antwort.model, ...antwort.usage } };
}

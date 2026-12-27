// Wochenangebote fuer /aktuelle-angebote. Diese Datei schreibt das Backend
// (backend.albert-wilts.de) bei jeder Freigabe neu. Von Hand aendern geht, die naechste
// Freigabe uebernimmt den Stand dann als Grundlage. Format und Regeln: backend/lib/wochen-datei.mjs,
// Feldbedeutungen: angebote.js.

export const wochen = [
  {
    zeitraum: {
      von: "2027-01-05",
      bis: "2027-01-09",
      label: "Gültig vom 5. bis 9. Januar 2027"
    },
    mittagsgericht: {
      id: "mittagsgericht",
      badge: "Mittagsgericht am Freitag",
      titel: "Halbes gebratenes Hähnchen",
      beschreibung: "Ein halbes gebratenes Hähnchen, am Freitag im Ladenverkauf.",
      preis: "3,90 €",
      einheit: "pro Stück",
      orte: [
        "laden"
      ],
      detail: "Ein halbes gebratenes Hähnchen als Mittagsgericht. Am Freitag im Ladenverkauf erhältlich.",
      hinweis: "Tipp für die Mittagspause: am besten vorbestellen unter 04934 91060."
    },
    angebote: [
      {
        id: "haehnchen-balipfanne",
        kategorie: "Geflügel",
        titel: "Frische Hähnchen-Balipfanne",
        beschreibung: "Zartes Hähnchenbrustfilet mit Lauchzwiebeln und Paprika, fertig gewürzt.",
        preis: "11,90 €",
        einheit: "pro kg",
        orte: [
          "laden"
        ],
        detail: "Zartes Hähnchenbrustfilet mit Lauchzwiebeln und Paprika, fertig gewürzt. Am Freitag im Ladenverkauf erhältlich."
      },
      {
        id: "entenkeulen",
        kategorie: "Geflügel",
        titel: "Frische Entenkeulen",
        beschreibung: "Frische Oldenburger Entenkeulen, vier Stück im Angebot.",
        preis: "12,00 €",
        einheit: "je 4 Stück",
        orte: [
          "laden"
        ],
        detail: "Frische Oldenburger Entenkeulen. Vier Stück zusammen im Ladenverkauf am Freitag."
      },
      {
        id: "schweinegeschnetzeltes",
        kategorie: "Schwein",
        titel: "Frisches Schweinegeschnetzeltes",
        beschreibung: "Schweinegeschnetzeltes nach Gyros-Art, fertig gewürzt.",
        preis: "8,95 €",
        einheit: "pro kg",
        orte: [
          "laden"
        ],
        detail: "Frisches Schweinegeschnetzeltes, fertig gewürzt nach Gyros-Art. Am Freitag im Ladenverkauf erhältlich."
      },
      {
        id: "kartoffeln-cilena",
        kategorie: "Kartoffeln",
        titel: "Kartoffeln Cilena",
        beschreibung: "Festkochend, Herkunft Deutschland.",
        preis: "4,99 €",
        einheit: "je 4 kg",
        orte: [
          "laden"
        ],
        detail: "Festkochende Kartoffeln der Sorte Cilena aus Deutschland. Im Gebinde zu vier Kilogramm im Ladenverkauf."
      },
      {
        id: "klei-kartoffeln-glorietta",
        kategorie: "Kartoffeln",
        titel: "Klei-Kartoffeln Glorietta",
        beschreibung: "Festkochend, Herkunft Deutschland.",
        preis: "7,95 €",
        einheit: "je 5 kg",
        orte: [
          "laden"
        ],
        detail: "Festkochende Klei-Kartoffeln der Sorte Glorietta aus Deutschland. Im Gebinde zu fünf Kilogramm im Ladenverkauf."
      },
      {
        id: "haehnchenkeulen",
        kategorie: "Jede Woche für Sie",
        titel: "Frische Hähnchenkeulen",
        beschreibung: "Frische Hähnchenkeulen zum Stückpreis.",
        preis: "1,50 €",
        einheit: "pro Stück",
        orte: [
          "laden"
        ],
        detail: "Frische Hähnchenkeulen, die Sie einzeln kaufen können. Ein Standardangebot, das jede Woche gilt.",
        dauerhaft: true
      }
    ]
  }
];

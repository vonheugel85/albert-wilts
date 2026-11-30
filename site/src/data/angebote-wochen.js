// Wochenangebote fuer /aktuelle-angebote. Diese Datei schreibt das Backend
// (backend.albert-wilts.de) bei jeder Freigabe neu. Von Hand aendern geht, die naechste
// Freigabe uebernimmt den Stand dann als Grundlage. Format und Regeln: backend/lib/wochen-datei.mjs,
// Feldbedeutungen: angebote.js.

export const wochen = [
  {
    zeitraum: {
      von: "2026-12-01",
      bis: "2026-12-05",
      label: "Gültig vom 1. bis 5. Dezember 2026"
    },
    mittagsgericht: {
      id: "mittagsgericht",
      badge: "Mittagsgericht am Freitag",
      titel: "Gebratene Schweine-Koteletts",
      beschreibung: "Frisch gebraten im Ladenverkauf, ideal für die Mittagspause.",
      preis: "2,90 €",
      einheit: "pro Stück",
      orte: [
        "laden"
      ],
      detail: "Gebratene Schweinekoteletts direkt zum Mitnehmen. Am Freitag frisch im Ladenverkauf, solange der Vorrat reicht.",
      hinweis: "Tipp für die Mittagspause: am besten vorbestellen unter 04934 91060."
    },
    angebote: [
      {
        id: "oldenburger-ente",
        kategorie: "Geflügel",
        titel: "Oldenburger Ente",
        beschreibung: "Tiefgefroren, rund 2100 bis 2200 g schwer.",
        preis: "10,00 €",
        einheit: "pro Stück",
        orte: [
          "laden",
          "markt"
        ],
        detail: "Ganze Oldenburger Ente, tiefgefroren, mit einem Gewicht von rund 2100 bis 2200 g. Ein klassischer Braten für die Adventszeit."
      },
      {
        id: "haehnchen-koteletts",
        kategorie: "Geflügel",
        titel: "Frische Hähnchen-Koteletts",
        beschreibung: "Saftige Hähnchenoberkeulen, fertig gewürzt.",
        preis: "5,90 €",
        einheit: "pro kg",
        orte: [
          "laden",
          "markt"
        ],
        detail: "Saftige Hähnchenoberkeulen, fertig gewürzt. Nur noch ab in die Pfanne oder in den Ofen."
      },
      {
        id: "rindergulasch",
        kategorie: "Rind",
        titel: "Frisches Rindergulasch",
        beschreibung: "Zartes Gulasch aus der vorderen Rinderkeule.",
        preis: "19,90 €",
        einheit: "pro kg",
        orte: [
          "laden"
        ],
        detail: "Zartes Rindergulasch aus dem vorderen Teil der Rinderkeule. Ideal zum langsamen Schmoren."
      },
      {
        id: "torfstecherbraten",
        kategorie: "Schwein",
        titel: "Frischer Torfstecherbraten",
        beschreibung: "Saftiger Schweinenackenbraten, fertig gepökelt.",
        preis: "7,95 €",
        einheit: "pro kg",
        orte: [
          "laden"
        ],
        detail: "Saftiger Schweinenackenbraten, fertig gepökelt. Bereit für den Ofen."
      },
      {
        id: "wildfleisch",
        kategorie: "Wild",
        titel: "Frisches Wildfleisch",
        beschreibung: "Reh, Hirsch, Wildschwein, Hasen, Fasane und Wildbratwurst.",
        preis: "Vorrätig",
        einheit: "",
        orte: [
          "laden"
        ],
        detail: "Frisches Wildfleisch im Ladenverkauf: Reh, Hirsch, Wildschwein, Hasen und Fasane. Dazu Wildbratwurst, solange der Vorrat reicht."
      },
      {
        id: "clementinen-orangen-nuesse",
        kategorie: "Obst und Nüsse",
        titel: "Orangen, Clementinen und Nüsse",
        beschreibung: "Frisch vorrätig für die Adventszeit.",
        preis: "Vorrätig",
        einheit: "",
        orte: [
          "laden"
        ],
        detail: "Orangen, Clementinen und Nüsse, frisch vorrätig im Ladenverkauf. Passend für die Adventszeit."
      },
      {
        id: "kartoffeln-cilena",
        kategorie: "Kartoffeln",
        titel: "Kartoffeln Cilena",
        beschreibung: "Festkochend.",
        preis: "4,99 €",
        einheit: "je 4 kg",
        orte: [
          "laden"
        ],
        detail: "Festkochende Speisekartoffel im praktischen Gebinde."
      },
      {
        id: "klei-kartoffeln-glorietta",
        kategorie: "Kartoffeln",
        titel: "Klei-Kartoffeln Glorietta",
        beschreibung: "Hiesige Klei-Kartoffeln, festkochend.",
        preis: "7,95 €",
        einheit: "je 5 kg",
        orte: [
          "laden"
        ],
        detail: "Hiesige Klei-Kartoffeln der Sorte Glorietta, festkochend, im praktischen Gebinde."
      },
      {
        id: "gefluegelsalat",
        kategorie: "Feinkost",
        titel: "Geflügelsalat",
        beschreibung: "Klassisch mit Salatmayonnaise, Ananas, Spargel und Mandarinen.",
        preis: "1,49 €",
        einheit: "pro 100 g",
        orte: [
          "markt"
        ],
        detail: "Geflügelsalat nach klassischer Art mit Salatmayonnaise, Ananas, Spargel und Mandarinen. Erhältlich auf den Wochenmärkten."
      },
      {
        id: "haehnchenkeulen",
        kategorie: "Jede Woche für Sie",
        titel: "Frische Hähnchenkeulen",
        beschreibung: "Frische Hähnchenkeulen, einzeln erhältlich.",
        preis: "1,50 €",
        einheit: "pro Stück",
        orte: [
          "laden",
          "markt"
        ],
        detail: "Frische Hähnchenkeulen, jede Woche im Angebot. Ideal zum Braten im Ofen oder in der Pfanne.",
        dauerhaft: true
      }
    ]
  }
];

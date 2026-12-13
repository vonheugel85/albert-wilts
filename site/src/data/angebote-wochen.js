// Wochenangebote fuer /aktuelle-angebote. Diese Datei schreibt das Backend
// (backend.albert-wilts.de) bei jeder Freigabe neu. Von Hand aendern geht, die naechste
// Freigabe uebernimmt den Stand dann als Grundlage. Format und Regeln: backend/lib/wochen-datei.mjs,
// Feldbedeutungen: angebote.js.

export const wochen = [
  {
    zeitraum: {
      von: "2026-12-15",
      bis: "2026-12-19",
      label: "Gültig vom 15. bis 19. Dezember 2026"
    },
    mittagsgericht: {
      id: "mittagsgericht",
      badge: "Mittagsgericht am Freitag",
      titel: "Rindergulaschsuppe",
      beschreibung: "Herzhafte Suppe mit Rindfleisch, am Freitag im Ladenverkauf.",
      preis: "5,50 €",
      einheit: "pro Portion",
      orte: [
        "laden"
      ],
      detail: "Rindergulaschsuppe als Portion zum Mitnehmen. Am Freitag im Ladenverkauf, solange der Vorrat reicht.",
      hinweis: "Tipp für die Mittagspause: am besten vorbestellen unter 04934 91060."
    },
    angebote: [
      {
        id: "haehnchen-gyros",
        kategorie: "Geflügel",
        titel: "Frisches Hähnchen-Gyros",
        beschreibung: "Saftiges Hähnchenkeulenfleisch, fertig gewürzt.",
        preis: "10,90 €",
        einheit: "pro kg",
        orte: [
          "laden",
          "markt"
        ],
        detail: "Saftiges Hähnchenkeulenfleisch, fertig gewürzt für die Pfanne. Im Ladenverkauf und auf den Wochenmärkten erhältlich."
      },
      {
        id: "kikok-haehnchenbrustfilet",
        kategorie: "Geflügel",
        titel: "Frisches KIKOK-Hähnchenbrustfilet",
        beschreibung: "Zartes Maishähnchenfilet mit Haut.",
        preis: "13,90 €",
        einheit: "pro kg",
        orte: [
          "laden",
          "markt"
        ],
        detail: "Zartes Brustfilet vom Maishähnchen, mit Haut. Im Ladenverkauf und auf den Wochenmärkten erhältlich."
      },
      {
        id: "rinderbraten",
        kategorie: "Rind",
        titel: "Frischer Rinderbraten",
        beschreibung: "Zarter Braten aus der Rinderunterschale.",
        preis: "15,90 €",
        einheit: "pro kg",
        orte: [
          "laden"
        ],
        detail: "Zarter Rinderbraten, geschnitten aus der Unterschale vom Rind. Gut geeignet zum Schmoren im Ofen oder Bräter."
      },
      {
        id: "schweine-snirtjebraten",
        kategorie: "Schwein",
        titel: "Frischer Schweine-Snirtjebraten",
        beschreibung: "Schweinefleisch für Snirtjebraten, bratfertig gewürzt.",
        preis: "8,95 €",
        einheit: "pro kg",
        orte: [
          "laden"
        ],
        detail: "Schweinefleisch für den ostfriesischen Snirtjebraten, bratfertig gewürzt. Klassisch mit Zwiebeln geschmort."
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

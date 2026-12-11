// Wochenangebote fuer /aktuelle-angebote. Diese Datei schreibt das Backend
// (backend.albert-wilts.de) bei jeder Freigabe neu. Von Hand aendern geht, die naechste
// Freigabe uebernimmt den Stand dann als Grundlage. Format und Regeln: backend/lib/wochen-datei.mjs,
// Feldbedeutungen: angebote.js.

export const wochen = [
  {
    zeitraum: {
      von: "2026-12-08",
      bis: "2026-12-12",
      label: "Gültig vom 8. bis 12. Dezember 2026"
    },
    mittagsgericht: {
      id: "mittagsgericht",
      badge: "Mittagsgericht am Freitag",
      titel: "Gebratene Party-Schnitzel",
      beschreibung: "Frisch gebraten im Ladenverkauf, ideal für die Mittagspause.",
      preis: "1,90 €",
      einheit: "pro Stück",
      orte: [
        "laden"
      ],
      detail: "Gebratene Party-Schnitzel direkt zum Mitnehmen. Am Freitag frisch im Ladenverkauf, solange der Vorrat reicht.",
      hinweis: "Tipp für die Mittagspause: am besten vorbestellen unter 04934 91060."
    },
    angebote: [
      {
        id: "kaninchenkeulen",
        kategorie: "Wild",
        titel: "Kaninchenkeulen",
        beschreibung: "Tiefgefrorene Hinterläufe vom Kaninchen.",
        preis: "14,90 €",
        einheit: "pro kg",
        orte: [
          "laden",
          "markt"
        ],
        detail: "Kaninchenkeulen aus den Hinterläufen, tiefgefroren. Gut geeignet zum Schmoren für ein Festtagsessen."
      },
      {
        id: "putenoberkeule",
        kategorie: "Geflügel",
        titel: "Frische Putenoberkeule",
        beschreibung: "Frische Oberkeule von der Pute.",
        preis: "7,50 €",
        einheit: "pro kg",
        orte: [
          "laden",
          "markt"
        ],
        detail: "Frische Putenoberkeule, im Ladenverkauf und auf den Wochenmärkten erhältlich. Gut geeignet als Braten aus dem Ofen."
      },
      {
        id: "rinderrouladen",
        kategorie: "Rind",
        titel: "Frische Rinderrouladen",
        beschreibung: "Roh und ungefüllt, aus der Rinderoberschale geschnitten.",
        preis: "17,90 €",
        einheit: "pro kg",
        orte: [
          "laden"
        ],
        detail: "Frische Rinderrouladen, roh aus der Oberschale vom Rind geschnitten. Sie sind nicht gefüllt und nicht gebraten, das Füllen und Schmoren übernehmen Sie zu Hause."
      },
      {
        id: "schweine-backschinken",
        kategorie: "Schwein",
        titel: "Frischer Schweine-Backschinken",
        beschreibung: "Saftige Schweineunterschale, fertig gepökelt.",
        preis: "7,95 €",
        einheit: "pro kg",
        orte: [
          "laden"
        ],
        detail: "Saftige Schweineunterschale, fertig gepökelt. Bereit für den Ofen."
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
        dauerhaft: true,
        detail: "Frische Hähnchenkeulen, jede Woche im Angebot. Ideal zum Braten im Ofen oder in der Pfanne."
      }
    ]
  }
];

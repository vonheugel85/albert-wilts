// Wochenangebote fuer /aktuelle-angebote. Diese Datei schreibt das Backend
// (backend.albert-wilts.de) bei jeder Freigabe neu. Von Hand aendern geht, die naechste
// Freigabe uebernimmt den Stand dann als Grundlage. Format und Regeln: backend/lib/wochen-datei.mjs,
// Feldbedeutungen: angebote.js.

export const wochen = [
  {
    zeitraum: {
      von: "2026-12-22",
      bis: "2026-12-24",
      label: "Gültig vom 22. bis 24. Dezember 2026"
    },
    orteDetail: {
      markt: "Wochenmärkte diese Woche: Dienstag in Emden, Mittwoch auf Norderney, Donnerstag bis 12 Uhr in Emden"
    },
    angebote: [
      {
        id: "haehnchenbrustfilet",
        kategorie: "Geflügel",
        titel: "Frisches Hähnchenbrustfilet",
        beschreibung: "Zart und saftig.",
        preis: "10,90 €",
        einheit: "pro kg",
        orte: [
          "markt"
        ],
        detail: "Zartes und saftiges Hähnchenbrustfilet. Auf den Wochenmärkten erhältlich."
      },
      {
        id: "gefluegel-wiener",
        kategorie: "Feinkost",
        titel: "Geflügel-Wiener Würstchen",
        beschreibung: "100 % Geflügelfleisch, mild geräuchert.",
        preis: "6,50 €",
        einheit: "pro 5 Stück",
        orte: [
          "markt"
        ],
        detail: "Wiener Würstchen aus 100 % Geflügelfleisch, mild geräuchert. Auf den Wochenmärkten erhältlich."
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
        detail: "Geflügelsalat, klassisch mit Salatmayonnaise, Ananas, Spargel und Mandarinen. Auf den Wochenmärkten erhältlich."
      },
      {
        id: "haehnchenkeulen",
        kategorie: "Jede Woche für Sie",
        titel: "Frische Hähnchenkeulen",
        beschreibung: "Frische Hähnchenkeulen, einzeln erhältlich.",
        preis: "1,50 €",
        einheit: "pro Stück",
        orte: [
          "markt"
        ],
        dauerhaft: true,
        detail: "Frische Hähnchenkeulen, einzeln erhältlich. Auf den Wochenmärkten erhältlich."
      }
    ]
  }
];

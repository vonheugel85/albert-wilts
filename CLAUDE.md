# Regeln für dieses Projekt

Diese Datei gilt für jede Sitzung in diesem Repo, ohne dass sie in den
Prompt kopiert werden muss.

## Schreibweise, hart
- Echte Umlaute und ß. Keine Umschrift zu ae, oe, ue, ss.
- Keine Gedankenstriche, weder - noch die langen Varianten. Komma,
  Punkt oder Doppelpunkt.
- Keine Gendersternchen.
- Kein kaufmännisches Und. Immer "und" ausschreiben.
- Ansprache auf der Website durchgängig Sie.
- "anscheinend" statt "scheinbar".

## Feste Schreibweisen
- Firmierung: Albert Wilts e.K.
- Adresse: Hansestraße 4, 26529 Upgant-Schott
- Telefon sichtbar: 04934 91060, im tel:-Attribut +49493491060
- Uhrzeiten: 8 bis 18 Uhr, halbe Stunden als 7.30 bis 12.30 Uhr
- Zahlen bis zwölf im Fließtext ausschreiben: sechs Tage, nicht 6 Tage
- Der Laden heißt Ladenverkauf. Nicht Hofladen, nicht Lagerverkauf.
- Eier: Stangenware und im Karton
- Selbstbezeichnung: Lebensmittel-Großhandel, ergänzend
  Frische-Vollsortimenter. Nicht Frischwarengroßhandel.
- Produktname Ready Cut. In Zusammensetzungen durchkoppeln:
  Ready-Cut-Service, Ready-Cut-Ware.
- Markenclaim: Frische aus Tradition. Nicht abwandeln.

## Fakten, die feststehen
- Markttage: Dienstag Emden, Mittwoch Norderney, Donnerstag
  Emden-Borssum, Freitag Emden, Samstag Emden.
- Ladenverkauf: freitags 8 bis 18 Uhr.
- Liefergebiet Festland: Emden, Aurich, Norden und Norddeich,
  Krummhörn mit Greetsiel, Esens.
- Liefergebiet Inseln: Norderney, Juist, Baltrum, Langeoog.
  Spiekeroog wird nicht beliefert (Manuel, 26.10.2026). Juist dagegen schon,
  so auch in Andrees Ortsliste vom 15.10.2026. Eine zwischenzeitliche
  Streichung von Juist am 25.10.2026 war ein Irrtum und ist zurueckgenommen.
- Generation: Familie Wilts führt das Unternehmen in der dritten
  Generation. Der Beitrag im ahoi! Magazin, Ausgabe 44, nennt die sechste
  Generation, das ist falsch (Manuel, 26.10.2026). Der Widerspruch ist
  damit geklärt, die Website bleibt bei der dritten Generation.
- Eigene Herstellung sind ausschließlich die marinierten
  Pfannengerichte. Feinkost und Schnittware kommen von Heinemann,
  essfertige Geflügelspezialitäten von Bedford. Diese Dreiteilung darf
  nicht verwischt werden.

## Manufaktur und hausgemacht
Beide Woerter sind erlaubt, sie muessen sich aber auf den richtigen
Hersteller beziehen. Ist das Produkt bei Bedford oder Heinemann
hausgemacht, darf das so stehen, dann aber mit Nennung des Herstellers.
Verboten ist nur der Eindruck, Albert Wilts habe etwas selbst gemacht,
was von einem Zulieferer kommt. Im Zweifel den Hersteller nennen oder
die Zuordnung weglassen, nicht raten.

## Jedes Angebot für sich
Der Kunde legt hohen Wert darauf, dass übernommen wird, was auf dem
Angebotsblatt steht, und sonst nichts. Also: nicht interpretieren, nicht
aus eigenem Wissen ergänzen, nicht aus der Vorwoche abschreiben.

Jede Eigenschaft in einem Angebotstext muss auf dem Blatt dieser Woche
stehen. Das gilt für Herkunft, Sorte, Haltung, Qualität, Zustand und
Zubereitung. Steht sie dort nicht, bleibt sie weg, auch wenn sie
plausibel ist und in der Vorwoche stand.

Die Vorwoche ist Vorlage, nicht Vorrat: Ton, Satzbau, Länge, Kategorien
und ids darf sie vorgeben, Texte nicht. Weicht das Blatt von ihr ab,
gilt das Blatt, und die Abweichung gehört in die Unsicherheiten.

Anlass war der 13.12.2026: "Hiesige Klei-Kartoffeln" stand auf der Seite
und in der bereits geposteten Grafik, das Blatt sagte nur "Herkunft:
Deutschland". Das Wort stammte aus einer Vorwoche und war nie geprüft
worden. Die Regel steht im System-Prompt (backend/lib/auslesen.mjs), die
maschinelle Gegenprobe ist BEHAUPTUNG in backend/lib/pruefen.mjs.

## Vor jedem Commit
npm run build führt den Preflight automatisch mit aus. Schlägt er an,
wird behoben, nicht umgangen.

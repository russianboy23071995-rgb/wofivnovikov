/** Corporate Design und Standardtexte – NOVIKOV | PLAN & MAß. */

export const COMPANY_NAME = "NOVIKOV | PLAN & MAß";
export const COMPANY_TAGLINE = "Immobilien Erfassen, Digitalisieren & Visualisieren";
export const FOOTER_WEBSITE = "www.novikov-plan-mass.de";
export const FOOTER_EMAIL = "info@novikov-plan-mass.de";

export const DOCUMENT_TITLE_LINE_1 = "Wohn-, und";
export const DOCUMENT_TITLE_LINE_2 = "Nutzflächenberechnung";
export const DOCUMENT_SUBTITLE = "nach (WoFlV)";

/** Titel über den Grundflächen eines Raums im Rechenweg. */
export const BASE_AREA_TITLE = "Nettoraumfläche ohne Abzüge";

/** Titel des Abzugsabschnitts im Rechenweg (Anzeige; intern bleibt das Markerwort „Abzüge…“). */
export const DEDUCTION_SECTION_TITLE = "Abzüge nach WoFlV:";

export const PREFACE_TITLE =
  "Vorbemerkungen zur Wohn-, und Nutzflächenberechnung sowie zum Aufmaß";

export const PREFACE_ON_SITE = `1. Grundlagen der Ermittlung
Die vorliegende Wohnflächenberechnung wurde gemäß der Verordnung zur Berechnung der Wohnfläche (Wohnflächenverordnung – WoFlV) in der jeweils gültigen Fassung erstellt.

2. Methodik des Aufmaßes
Die Datenerhebung erfolgte vor Ort durch eine fachkundige Person (Bachelor of Architecture) unter Anwendung eines hybriden Aufmaß-Verfahrens. Hierbei wurde die digitale LiDAR-gestützte Raum-Erfassung durch manuelle Referenzmessungen (Laser-Distanzmessung), mechanische Winkelprüfung sowie eine bautechnische Plausibilitätskontrolle validiert.
Diese methodische Kombination garantiert eine präzise Abbildung der baulichen Gegebenheiten und erfüllt die Anforderungen für Bankfinanzierungen und notarielle Unterlagen.

3. Stichtag der Aufnahme
Die Wohnflächenberechnung gibt die zum Zeitpunkt des Vor-Ort-Aufmaßes festgestellten baulichen Gegebenheiten wieder. Nachträgliche bauliche Veränderungen sind nicht Bestandteil dieser Berechnung.
Aufmaß erfolgt am: 

4. Messgenauigkeit und Toleranzen
Abweichungen im Bereich üblicher Messtoleranzen sind aufgrund von Putzstärken, Bauteilunebenheiten sowie konstruktiven und materialbedingten Verformungen möglich.
Alle Flächenangaben wurden auf zwei Dezimalstellen gerundet. (z.B. 10,445 → 10,45)

5. Zweck und Geltungsbereich der Berechnung
Diese Wohnflächenberechnung dient ausschließlich der Flächenermittlung nach WoFlV.
Sie stellt keine baurechtliche Prüfung, keine Genehmigungsbewertung und keine statische oder technische Zustandsbeurteilung des Gebäudes dar.

6. Haftungshinweis
Die vorliegende Wohnflächenberechnung sowie die zugehörigen Grundrissdarstellungen wurden auf Grundlage eines Vor-Ort Aufmaßes erstellt. Eine Gewähr für die Richtigkeit, Vollständigkeit sowie Maßhaltigkeit der Angaben wird ausdrücklich nicht übernommen. Abweichungen zum tatsächlichen Bestand können nicht ausgeschlossen werden.`;

export const PREFACE_FROM_PLANS = `1. Grundlagen der Ermittlung
Die vorliegende Wohnflächenberechnung wurde gemäß der Verordnung zur Berechnung der Wohnfläche (Wohnflächenverordnung – WoFlV) in der jeweils gültigen Fassung erstellt.

2. Berechnungsgrundlage
Die Wohnflächenberechnung wurde auf Grundlage der zur Verfügung gestellten Plan- und Bauunterlagen erstellt. Die für die Berechnung erforderlichen Maße und Angaben wurden diesen Unterlagen entnommen.
Seitens des Auftraggebers wurde bestätigt, dass die zur Verfügung gestellten Planunterlagen dem aktuellen bzw. tatsächlich ausgeführten Stand des Gebäudes entsprechen.

3. Stichtag der Aufnahme
Es wurde kein Aufmaß erstellt. Die folgende Berechnung wurde anhand von vorliegenden Bestandsunterlagen erstellt.

4. Messgenauigkeit und Toleranzen
Abweichungen im Bereich üblicher Messtoleranzen sind aufgrund von Putzstärken, Bauteilunebenheiten sowie konstruktiven und materialbedingten Verformungen möglich.
Alle Flächenangaben wurden auf zwei Dezimalstellen gerundet. (z.B. 10,445 → 10,45)

5. Zweck und Geltungsbereich der Berechnung
Diese Wohnflächenberechnung dient ausschließlich der Flächenermittlung nach WoFlV.
Sie stellt keine baurechtliche Prüfung, keine Genehmigungsbewertung und keine statische oder technische Zustandsbeurteilung des Gebäudes dar.

6. Haftungshinweis
Die vorliegende Wohnflächenberechnung wurde auf Grundlage vorliegender Bestandsunterlagen erstellt. Eine Gewähr für die Richtigkeit, Vollständigkeit sowie Maßhaltigkeit der Angaben wird ausdrücklich nicht übernommen. Abweichungen zum tatsächlichen Bestand können nicht ausgeschlossen werden.`;

export const DEFAULT_FLOOR_NAMES = [
  "Kellergeschoss",
  "Erdgeschoss",
  "1. Obergeschoss",
  "Dachgeschoss",
];

export const DEDUCTION_NAMES = ["Fensternische", "1-2 m Höhe", "kleiner 1 m Höhe", "Schornstein"] as const;

export const DEFAULT_DEDUCTION_FACTORS: Record<string, string> = { "1-2 m Höhe": "50 %", "kleiner 1 m Höhe": "100 %", "Schornstein": "100 %", "Fensternische": "100 %" };

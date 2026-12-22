/** Außenflächen nach § 4 Nr. 4 WoFlV: Flächenart, Text der Anrechnung und Grenzen des Faktors. */

export const OUTDOOR_KINDS = ["Terrasse", "Freisitz", "Loggia", "Balkon", "Dachgarten"] as const;
export type OutdoorKind = (typeof OUTDOOR_KINDS)[number];

/** Flächenart aus dem Raumnamen vorschlagen (früheste Nennung gewinnt), sonst „Terrasse“. */
export function suggestOutdoorKind(name: string | undefined): OutdoorKind {
  const n = (name ?? "").toLowerCase();
  let best: { kind: OutdoorKind; at: number } | null = null;
  for (const kind of OUTDOOR_KINDS) {
    const at = n.indexOf(kind.toLowerCase());
    if (at >= 0 && (!best || at < best.at)) best = { kind, at };
  }
  return best?.kind ?? "Terrasse";
}

/** Gewählte Flächenart; ältere Projekte ohne Angabe erhalten den Vorschlag aus dem Namen. */
export function outdoorKindOf(room: {
  name: string;
  outdoorKind?: OutdoorKind | undefined;
}): OutdoorKind {
  return room.outdoorKind && (OUTDOOR_KINDS as readonly string[]).includes(room.outdoorKind)
    ? room.outdoorKind
    : suggestOutdoorKind(room.name);
}

/** „Loggia: angerechnet zu 25 %“ */
export const outdoorLabel = (kind: OutdoorKind, factor: string) =>
  `${kind}: angerechnet zu ${factor.trim()}`;

export const OUTDOOR_DEFAULT_FACTOR = "25 %";

const pctNumber = (factor: string) => Number.parseFloat(factor.replace(",", "."));

/** Prüfung des Faktors: über 50 % gesperrt, über 25 % nur mit Begründung (§ 4 Nr. 4 WoFlV). */
export function outdoorFactorIssue(
  factor: string,
  reason: string | undefined,
): "blocked" | "reason" | null {
  const v = pctNumber(factor);
  if (!Number.isFinite(v)) return null;
  if (v > 50) return "blocked";
  if (v > 25 && !reason?.trim()) return "reason";
  return null;
}

/** Vermerk im PDF, wenn eine Außenfläche über den Regelfall (25 %) hinaus angerechnet wird. */
export function outdoorNote(factor: string, reason: string | undefined): string | null {
  const text = reason?.trim().replace(/\s+/g, " ");
  if (!text || !(pctNumber(factor) > 25)) return null;
  const sentence = /[.!?]$/.test(text) ? text : `${text}.`;
  return `Abweichende Anrechnung nach § 4 Nr. 4 WoFlV (Regelfall 25 %): ${sentence}`;
}

export const OUTDOOR_FACTOR_BLOCKED = (factor: string) => pctNumber(factor) > 50;

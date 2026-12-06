import {
  DEFAULT_FLOOR_NAMES,
  LEGACY_PREFACE_FROM_PLANS,
  LEGACY_PREFACE_ON_SITE,
  PREFACE_FROM_PLANS,
  PREFACE_ON_SITE,
} from "./defaults";
import type { ProjectState } from "./types";

export const SIGNATURE_LOCATION = "Hamburg";

export function todayGerman() {
  return new Date().toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" });
}

export function emptyProject(): ProjectState {
  return {
    info: {
      objectName: "",
      address: "",
      objectDescription: "",
      prefaceVariant: "onSite",
      prefaceText: PREFACE_ON_SITE,
      footerLocation: SIGNATURE_LOCATION,
      footerDate: todayGerman(),
      customerName: "",
      customerAddress: "",
      orderTitle: "",
    },
    floors: DEFAULT_FLOOR_NAMES.map((name, index) => ({ id: `floor-${index}`, name })),
    rooms: [],
  };
}

/** Gespeicherten Auftragsstand mit Standardwerten auffüllen. */
export function normalizeProject(raw: unknown): ProjectState {
  const stored = raw as Partial<ProjectState> | null;
  const base = emptyProject();
  if (!stored || !stored.info) return { ...base, ...(stored?.offerId ? { offerId: stored.offerId } : {}) };
  return {
    info: {
      ...base.info,
      ...stored.info,
      ...(stored.info.prefaceText !== undefined ? { prefaceText: updatePreface(stored.info.prefaceText) } : {}),
      footerLocation: SIGNATURE_LOCATION,
    },
    floors: stored.floors?.length ? stored.floors : base.floors,
    rooms: stored.rooms ?? [],
    ...(stored.offerId ? { offerId: stored.offerId } : {}),
    ...(stored.volume ? { volume: stored.volume } : {}),
  };
}

export function prefaceFor(variant: "onSite" | "fromPlans") {
  return variant === "onSite" ? PREFACE_ON_SITE : PREFACE_FROM_PLANS;
}

const DATE_LINE = /^Aufmaß erfolgte? am:.*$/m;

/** Unveränderte frühere Vorgabetexte durch die aktuellen ersetzen; ein eingetragenes Aufmaßdatum bleibt. */
export function updatePreface(text: string): string {
  if (text === LEGACY_PREFACE_FROM_PLANS) return PREFACE_FROM_PLANS;
  const date = text.match(/^Aufmaß erfolgte? am:(.*)$/m)?.[1]?.trim() ?? "";
  if (text.replace(DATE_LINE, "Aufmaß erfolgt am: ") === LEGACY_PREFACE_ON_SITE) {
    return PREFACE_ON_SITE.replace(DATE_LINE, `Aufmaß erfolgte am: ${date}`);
  }
  return text;
}

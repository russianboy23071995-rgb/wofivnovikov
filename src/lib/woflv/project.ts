import { DEFAULT_FLOOR_NAMES, PREFACE_FROM_PLANS, PREFACE_ON_SITE } from "./defaults";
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
    info: { ...base.info, ...stored.info, footerLocation: SIGNATURE_LOCATION },
    floors: stored.floors?.length ? stored.floors : base.floors,
    rooms: stored.rooms ?? [],
    ...(stored.offerId ? { offerId: stored.offerId } : {}),
  };
}

export function prefaceFor(variant: "onSite" | "fromPlans") {
  return variant === "onSite" ? PREFACE_ON_SITE : PREFACE_FROM_PLANS;
}

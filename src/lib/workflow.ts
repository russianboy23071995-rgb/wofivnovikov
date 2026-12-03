/** Ablauf: Auftrag → Angebot → Berechnung → Rechnung. Verknüpfungen liegen in den JSON-Daten
 *  (auftraege.data.offerId und angebote.data.orderId), daher ist keine Datenbank-Änderung nötig. */
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import { DEFAULT_OFFER_NOTES, emptyInvoice, newItemId, normalizeInvoice, type Invoice } from "@/lib/invoice/invoice";
import { emptyProject, normalizeProject, prefaceFor } from "@/lib/woflv/project";
import type { ProjectState } from "@/lib/woflv/types";

export interface NewOrderInput {
  customerName: string;
  customerAddress: string;
  objectAddress: string;
  objectName: string;
  orderTitle: string;
  prefaceVariant: "onSite" | "fromPlans";
}

export function offerNumberFrom(existing: string[], year = new Date().getFullYear()): string {
  const yy = String(year).slice(2);
  const re = new RegExp(`^AN-${yy}-(\\d+)$`);
  const max = existing.reduce((m, n) => {
    const x = n.match(re);
    return x ? Math.max(m, Number(x[1])) : m;
  }, 0);
  return `AN-${yy}-${String(max + 1).padStart(4, "0")}`;
}

export async function nextOfferNumber(): Promise<string> {
  const { data } = await supabase.from("angebote").select("offer_number");
  return offerNumberFrom((data ?? []).map((r) => r.offer_number));
}

/** Angebotsentwurf aus den Auftragsdaten. */
export function offerDraft(project: ProjectState, orderId: string): Invoice {
  const info = project.info;
  const title = info.orderTitle?.trim() || "Wohn- und Nutzflächenberechnung nach WoFlV";
  const objectText = [info.objectName, info.address].filter((s) => s?.trim()).join(", ");
  return {
    ...emptyInvoice(null),
    paymentDays: 30,
    recipientName: info.customerName ?? "",
    recipientAddress: info.customerAddress ?? "",
    subjectLine: objectText ? `Objekt: ${objectText}` : "",
    items: [
      { id: newItemId(), kind: "position", quantity: 1, unit: "psch.", title, unitPrice: 0 },
      {
        id: newItemId(),
        kind: "text",
        quantity: 0,
        unit: "",
        title:
          info.prefaceVariant === "fromPlans"
            ? "Berechnung auf Grundlage der zur Verfügung gestellten Plan- und Bauunterlagen, inkl. PDF-Ausfertigung."
            : "Aufmaß vor Ort (LiDAR-gestützt mit Referenzmessungen), Berechnung je Raum mit nachvollziehbarem Rechenweg, inkl. PDF-Ausfertigung mit Stempel und Unterschrift.",
        unitPrice: 0,
      },
    ],
    notes: DEFAULT_OFFER_NOTES,
    notesOnNewPage: true,
    orderId,
  };
}

export async function createOfferForOrder(orderId: string, project: ProjectState): Promise<string | null> {
  const { data, error } = await supabase
    .from("angebote")
    .insert({ offer_number: await nextOfferNumber(), data: offerDraft(project, orderId) as unknown as NonNullable<Json> })
    .select("id")
    .single();
  if (error || !data) {
    toast.error("Angebot konnte nicht angelegt werden.");
    return null;
  }
  const next: ProjectState = { ...project, offerId: data.id };
  await supabase.from("auftraege").update({ data: next as unknown as NonNullable<Json> }).eq("id", orderId);
  return data.id;
}

/** Legt den Auftrag mit Kunden- und Objektdaten an und erstellt direkt das Angebot. */
export async function createOrderWithOffer(input: NewOrderInput): Promise<{ orderId: string; offerId: string | null } | null> {
  const base = emptyProject();
  const project: ProjectState = {
    ...base,
    info: {
      ...base.info,
      customerName: input.customerName,
      customerAddress: input.customerAddress,
      address: input.objectAddress,
      objectName: input.objectName,
      orderTitle: input.orderTitle,
      prefaceVariant: input.prefaceVariant,
      prefaceText: prefaceFor(input.prefaceVariant),
    },
  };
  const { data, error } = await supabase
    .from("auftraege")
    .insert({ data: project as unknown as NonNullable<Json>, address: input.objectAddress, object_name: input.objectName })
    .select("id")
    .single();
  if (error || !data) {
    toast.error("Auftrag konnte nicht angelegt werden.");
    return null;
  }
  const offerId = await createOfferForOrder(data.id, project);
  return { orderId: data.id, offerId };
}

export interface OfferSummary {
  id: string;
  number: string;
  invoice: Invoice;
}

export async function loadOrderProject(orderId: string): Promise<ProjectState | null> {
  const { data } = await supabase.from("auftraege").select("data").eq("id", orderId).maybeSingle();
  return data ? normalizeProject(data.data) : null;
}

export async function loadOffer(offerId: string): Promise<OfferSummary | null> {
  const { data } = await supabase.from("angebote").select("id,offer_number,data").eq("id", offerId).maybeSingle();
  if (!data) return null;
  return { id: data.id, number: data.offer_number, invoice: normalizeInvoice(data.data, null) };
}

/** Testauftrag in einen richtigen Auftrag umwandeln: vergibt die fortlaufende Rechnungsnummer (nicht umkehrbar). */
export async function authorizeOrder(orderId: string): Promise<string | null> {
  const { data, error } = await supabase.rpc("assign_invoice_number", { _auftrag_id: orderId });
  if (error || !data) {
    toast.error("Rechnungsnummer konnte nicht vergeben werden.");
    return null;
  }
  toast.success(`Rechnungsnummer ${data} vergeben.`);
  return String(data);
}

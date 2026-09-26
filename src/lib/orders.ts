import { useEffect, useState } from "react";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import { computeTotals, normalizeInvoice } from "@/lib/invoice/invoice";

export interface OrderRow {
  id: string;
  address: string;
  object_name: string;
  room_count: number;
  living_area: number;
  usable_area: number;
  updated_at: string;
  created_at: string;
  order_type: string;
  status: string;
  invoice_number: string | null;
  invoice_assigned_at: string | null;
  closed_at: string | null;
  invoice: unknown;
}

export function useOrders() {
  const [rows, setRows] = useState<OrderRow[] | null>(null);
  async function reload() {
    const { data, error } = await supabase
      .from("auftraege")
      .select(
        "id,address,object_name,room_count,living_area,usable_area,updated_at,created_at,order_type,status,invoice_number,invoice_assigned_at,closed_at,invoice",
      )
      .order("updated_at", { ascending: false });
    if (error) toast.error("Aufträge konnten nicht geladen werden.");
    setRows((data as OrderRow[]) ?? []);
  }
  useEffect(() => {
    void reload();
  }, []);
  return { rows, setRows, reload };
}

export function invoiceTotal(row: OrderRow): number {
  const inv = row.invoice && typeof row.invoice === "object" && "items" in (row.invoice as object)
    ? normalizeInvoice(row.invoice, row.invoice_number)
    : null;
  return inv ? computeTotals(inv).total : 0;
}

export async function createOrder(authorized: boolean): Promise<string | null> {
  const { data, error } = await supabase.from("auftraege").insert({}).select("id").single();
  if (error || !data) {
    toast.error("Auftrag konnte nicht angelegt werden.");
    return null;
  }
  if (authorized) {
    const res = await supabase.rpc("assign_invoice_number", { _auftrag_id: data.id });
    if (res.error) toast.error("Rechnungsnummer konnte nicht vergeben werden.");
    else toast.success(`Rechnungsnummer ${res.data} vergeben.`);
  }
  return data.id;
}

export const fmtDate = (s: string | null) => (s ? new Date(s).toLocaleDateString("de-DE") : "—");

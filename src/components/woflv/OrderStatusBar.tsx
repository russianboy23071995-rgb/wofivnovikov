import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Link, useNavigate } from "@tanstack/react-router";

import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";

interface Meta {
  order_type: string;
  status: string;
  invoice_number: string | null;
  closed_at: string | null;
}

export function OrderStatusBar({ orderId }: { orderId: string }) {
  const [meta, setMeta] = useState<Meta | null>(null);
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();

  async function load() {
    const { data } = await supabase
      .from("auftraege")
      .select("order_type,status,invoice_number,closed_at")
      .eq("id", orderId)
      .maybeSingle();
    if (data) setMeta(data as Meta);
  }

  useEffect(() => {
    void load();
  }, [orderId]);

  async function authorize() {
    if (
      !confirm(
        "Als autorisierten Auftrag festlegen? Es wird sofort eine fortlaufende Rechnungsnummer vergeben. Das kann nicht rückgängig gemacht werden.",
      )
    )
      return;
    setBusy(true);
    const { data, error } = await supabase.rpc("assign_invoice_number", { _auftrag_id: orderId });
    setBusy(false);
    if (error) { toast.error("Rechnungsnummer konnte nicht vergeben werden."); return; }
    toast.success(`Rechnungsnummer ${data} vergeben.`);
    void load();
  }

  async function setClosed(closed: boolean) {
    if (closed && !confirm("Auftrag abschließen?")) return;
    setBusy(true);
    const { error } = await supabase
      .from("auftraege")
      .update({ status: closed ? "closed" : "open", closed_at: closed ? new Date().toISOString() : null })
      .eq("id", orderId);
    setBusy(false);
    if (error) { toast.error("Status konnte nicht geändert werden."); return; }
    toast.success(closed ? "Auftrag abgeschlossen." : "Auftrag wieder geöffnet.");
    if (closed) { void navigate({ to: "/rechnung/$id", params: { id: orderId } }); return; }
    void load();
  }

  if (!meta) return null;
  const authorized = meta.order_type === "authorized";
  const closed = meta.status === "closed";

  return (
    <div className="flex items-center gap-2 text-xs">
      <span
        className={`rounded-full border px-2 py-0.5 font-medium ${
          authorized ? "border-primary text-primary" : "border-border text-muted-foreground"
        }`}
      >
        {authorized ? `Autorisiert · ${meta.invoice_number}` : "Testauftrag"}
      </span>
      {closed ? (
        <span className="rounded-full bg-muted px-2 py-0.5 text-muted-foreground">Abgeschlossen</span>
      ) : null}
      {!authorized ? (
        <Button size="sm" variant="outline" disabled={busy} onClick={authorize}>
          Autorisieren
        </Button>
      ) : null}
      {closed ? (
        <Button asChild size="sm" variant="outline">
          <Link to="/rechnung/$id" params={{ id: orderId }}>Rechnung</Link>
        </Button>
      ) : null}
      <Button size="sm" variant={closed ? "ghost" : "secondary"} disabled={busy} onClick={() => setClosed(!closed)}>
        {closed ? "Wieder öffnen" : "Auftrag abschließen"}
      </Button>
    </div>
  );
}

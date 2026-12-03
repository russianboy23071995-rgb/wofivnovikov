import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useNavigate } from "@tanstack/react-router";

import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";

interface Meta {
  order_type: string;
  status: string;
  invoice_number: string | null;
  closed_at: string | null;
}

/** Kompakter Status: Test/Autorisiert und Abschließen. Die Umwandlung in einen richtigen
 *  Auftrag (Rechnungsnummer) erfolgt erst auf der Rechnungsseite. */
export function OrderStatusBar({ orderId }: { orderId: string }) {
  const [meta, setMeta] = useState<Meta | null>(null);
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    void supabase
      .from("auftraege")
      .select("order_type,status,invoice_number,closed_at")
      .eq("id", orderId)
      .maybeSingle()
      .then(({ data }) => {
        if (data) setMeta(data as Meta);
      });
  }, [orderId]);

  async function setClosed(closed: boolean) {
    if (closed && !confirm("Auftrag abschließen und zur Rechnung wechseln?")) return;
    setBusy(true);
    const { error } = await supabase
      .from("auftraege")
      .update({ status: closed ? "closed" : "open", closed_at: closed ? new Date().toISOString() : null })
      .eq("id", orderId);
    setBusy(false);
    if (error) {
      toast.error("Status konnte nicht geändert werden.");
      return;
    }
    toast.success(closed ? "Auftrag abgeschlossen." : "Auftrag wieder geöffnet.");
    if (closed) {
      void navigate({ to: "/rechnung/$id", params: { id: orderId } });
      return;
    }
    setMeta((m) => (m ? { ...m, status: "open", closed_at: null } : m));
  }

  if (!meta) return null;
  const authorized = !!meta.invoice_number;
  const closed = meta.status === "closed";

  return (
    <div className="flex items-center gap-2 text-xs">
      <span
        className={`rounded-full border px-2 py-0.5 font-medium ${
          authorized ? "border-primary text-primary" : "border-border text-muted-foreground"
        }`}
      >
        {authorized ? meta.invoice_number : "Testauftrag"}
      </span>
      <Button size="sm" variant={closed ? "ghost" : "secondary"} disabled={busy} onClick={() => void setClosed(!closed)}>
        {closed ? "Wieder öffnen" : "Abschließen"}
      </Button>
    </div>
  );
}

import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { createOrderWithOffer, type NewOrderInput } from "@/lib/workflow";

const EMPTY: NewOrderInput = {
  customerName: "",
  customerAddress: "",
  objectAddress: "",
  objectName: "",
  orderTitle: "Wohn- und Nutzflächenberechnung nach WoFlV",
  prefaceVariant: "onSite",
  authorized: true,
};

/** Schritt 1: Auftrag mit Kunde, Objekt und Leistung anlegen – danach öffnet sich das Angebot. */
export function NewOrderButton({ label = "+ Neuer Auftrag" }: { label?: string }) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState<NewOrderInput>(EMPTY);
  const set = (p: Partial<NewOrderInput>) => setForm((f) => ({ ...f, ...p }));

  async function submit() {
    if (form.authorized && !confirm("Autorisierter Auftrag: Es wird sofort eine fortlaufende Rechnungsnummer vergeben. Fortfahren?")) return;
    setBusy(true);
    const res = await createOrderWithOffer(form);
    setBusy(false);
    if (!res) return;
    setOpen(false);
    setForm(EMPTY);
    if (res.offerId) void navigate({ to: "/angebot/$id", params: { id: res.offerId } });
    else void navigate({ to: "/auftrag/$id", params: { id: res.orderId } });
  }

  return (
    <>
      <Button onClick={() => setOpen(true)}>{label}</Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Neuer Auftrag</DialogTitle>
            <DialogDescription>Kunde, Objekt und Leistung erfassen. Im nächsten Schritt wird daraus das Angebot erstellt.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-3">
              <h3 className="text-sm font-semibold">Auftraggeber</h3>
              <div>
                <Label>Name</Label>
                <Input value={form.customerName} placeholder="Herr Max Mustermann" onChange={(e) => set({ customerName: e.target.value })} />
              </div>
              <div>
                <Label>Kundenadresse</Label>
                <Textarea rows={3} value={form.customerAddress} placeholder={"Musterweg 1\n20095 Hamburg"} onChange={(e) => set({ customerAddress: e.target.value })} />
              </div>
            </div>
            <div className="space-y-3">
              <h3 className="text-sm font-semibold">Objekt &amp; Leistung</h3>
              <div>
                <Label>Objektadresse</Label>
                <Input value={form.objectAddress} placeholder="Musterweg 1, 20095 Hamburg" onChange={(e) => set({ objectAddress: e.target.value })} />
                <button type="button" className="mt-1 text-xs text-muted-foreground underline"
                  onClick={() => set({ objectAddress: form.customerAddress.split("\n").map((s) => s.trim()).filter(Boolean).join(", ") })}>
                  = Kundenadresse übernehmen
                </button>
              </div>
              <div>
                <Label>Objektbezeichnung</Label>
                <Input value={form.objectName} placeholder="Einfamilienhaus / Wohnung 3. OG links" onChange={(e) => set({ objectName: e.target.value })} />
              </div>
              <div>
                <Label>Leistung (was soll es werden?)</Label>
                <Input value={form.orderTitle} onChange={(e) => set({ orderTitle: e.target.value })} />
              </div>
              <div className="flex gap-2">
                <Button type="button" size="sm" variant={form.prefaceVariant === "onSite" ? "default" : "outline"} onClick={() => set({ prefaceVariant: "onSite" })}>Vor-Ort-Aufmaß</Button>
                <Button type="button" size="sm" variant={form.prefaceVariant === "fromPlans" ? "default" : "outline"} onClick={() => set({ prefaceVariant: "fromPlans" })}>Nach Planunterlagen</Button>
              </div>
            </div>
          </div>
          <DialogFooter className="items-center gap-3 sm:justify-between">
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={!form.authorized} onChange={(e) => set({ authorized: !e.target.checked })} />
              nur Testauftrag (keine Rechnungsnummer)
            </label>
            <div className="flex gap-2">
              <Button variant="ghost" onClick={() => setOpen(false)}>Abbrechen</Button>
              <Button disabled={busy} onClick={() => void submit()}>{busy ? "Wird angelegt …" : "Auftrag anlegen → Angebot"}</Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

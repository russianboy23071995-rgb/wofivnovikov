import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";

import { AppShell, GlassCard, pageHead } from "@/components/app/AppShell";
import { DeductionNamesSettings } from "@/components/app/DeductionNamesSettings";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated/einstellungen")({
  head: () => pageHead("Einstellungen", "Konto, Firmendaten und Kataloge verwalten."),
  component: SettingsPage,
});

function SettingsPage() {
  const [email, setEmail] = useState("");
  useEffect(() => { void supabase.auth.getUser().then(({ data }) => setEmail(data.user?.email ?? "")); }, []);

  return (
    <AppShell title="Einstellungen" subtitle="Konto und Stammdaten">
      <div className="grid gap-6 lg:grid-cols-2">
        <GlassCard>
          <p className="label-caps mb-3">Konto</p>
          <p className="text-sm">Angemeldet als <span className="font-medium">{email}</span></p>
        </GlassCard>
        <GlassCard>
          <p className="label-caps mb-3">Firmendaten (auf Rechnung & Berechnung)</p>
          <div className="space-y-1 text-sm">
            <p className="font-medium">NOVIKOV | PLAN &amp; MAß – Christoph Novikov</p>
            <p>Kieler Straße 601d, 22525 Hamburg</p>
            <p>Tel. 0172 14 29 59 2 · info@novikov-plan-mass.de</p>
            <p>N26 · IBAN DE28 1001 1001 2045 6709 16 · BIC NTSBDEB1XXX</p>
            <p>Steuer-Nr. 45/173/04226 · Finanzamt Hamburg Eimsbüttel</p>
          </div>
        </GlassCard>
        <GlassCard>
          <p className="label-caps mb-3">Kataloge</p>
          <p className="mb-3 text-sm text-muted-foreground">Wiederkehrende Leistungen für Ihre Rechnungen.</p>
          <Button asChild variant="outline"><Link to="/leistungskatalog">Leistungskatalog öffnen</Link></Button>
        </GlassCard>
        <DeductionNamesSettings />
        <GlassCard>
          <p className="label-caps mb-3">Rechnungsnummern</p>
          <p className="text-sm text-muted-foreground">Format RE-JJ-NNNN, lückenlos fortlaufend. 2026 weiter ab 0016.</p>
        </GlassCard>
      </div>
    </AppShell>
  );
}

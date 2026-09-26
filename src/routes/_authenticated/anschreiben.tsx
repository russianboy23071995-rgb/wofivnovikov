import { createFileRoute } from "@tanstack/react-router";

import { AppShell, EmptyState, pageHead } from "@/components/app/AppShell";

export const Route = createFileRoute("/_authenticated/anschreiben")({
  head: () => pageHead("Anschreiben", "Ablage für Anschreiben an Kunden."),
  component: () => (
    <AppShell title="Anschreiben" subtitle="Briefe und Begleitschreiben zu Ihren Aufträgen">
      <EmptyState
        title="Noch keine Anschreiben-Vorlage"
        description="Schicken Sie mir eine Vorlage für Ihr Anschreiben – dann richte ich sie hier genauso ein wie die Rechnung."
      />
    </AppShell>
  ),
});

import { Link } from "@tanstack/react-router";

import { cn } from "@/lib/utils";

type Step = "auftrag" | "angebot" | "berechnung" | "rechnung";

/** Schrittleiste Auftrag → Angebot → Berechnung → Rechnung. */
export function OrderSteps({ orderId, offerId, active }: { orderId: string | null | undefined; offerId?: string | null | undefined; active: Step }) {
  if (!orderId) return null;
  const steps: { key: Step; label: string; link: React.ReactNode | null }[] = [
    { key: "angebot", label: "1 Angebot", link: offerId ? <Link to="/angebot/$id" params={{ id: offerId }}>1 Angebot</Link> : null },
    { key: "berechnung", label: "2 Berechnung", link: <Link to="/auftrag/$id" params={{ id: orderId }}>2 Berechnung</Link> },
    { key: "rechnung", label: "3 Rechnung", link: <Link to="/rechnung/$id" params={{ id: orderId }}>3 Rechnung</Link> },
  ];
  return (
    <nav className="flex items-center gap-1 text-xs" aria-label="Auftragsschritte">
      {steps.map((s, i) => (
        <span key={s.key} className="flex items-center gap-1">
          {i > 0 ? <span className="text-muted-foreground">→</span> : null}
          <span
            className={cn(
              "rounded-full border px-2.5 py-1",
              s.key === active ? "border-primary bg-primary text-primary-foreground" : "border-border text-muted-foreground hover:bg-accent",
            )}
          >
            {s.key === active || !s.link ? s.label : s.link}
          </span>
        </span>
      ))}
    </nav>
  );
}

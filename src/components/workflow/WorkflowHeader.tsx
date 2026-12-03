import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { OrderSteps } from "@/components/workflow/OrderSteps";

/** Einheitliche Kopfleiste für Angebot, Berechnung und Rechnung:
 *  feste Höhe, Schrittleiste immer an derselben Stelle (Mitte). */
export function WorkflowHeader({
  title,
  subtitle,
  orderId,
  offerId,
  active,
  actions,
  back,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  orderId: string | null | undefined;
  offerId?: string | null | undefined;
  active: "angebot" | "berechnung" | "rechnung";
  actions?: ReactNode;
  back?: ReactNode;
}) {
  return (
    <header className="no-print sticky top-0 z-20 h-14 border-b border-border bg-card/95 backdrop-blur">
      <div className="mx-auto grid h-full max-w-[2560px] grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-4 px-4">
        <div className="flex min-w-0 items-center gap-2">
          <Button asChild variant="ghost" size="sm" className="shrink-0">
            <Link to="/dashboard">⌂ Dashboard</Link>
          </Button>
          {back}
          <div className="min-w-0 leading-tight">
            <div className="truncate text-sm font-semibold">{title}</div>
            <div className="h-4 truncate text-xs text-muted-foreground">{subtitle}</div>
          </div>
        </div>
        <div className="flex justify-center">
          <OrderSteps orderId={orderId} offerId={offerId} active={active} />
        </div>
        <div className="flex min-w-0 items-center justify-end gap-2 whitespace-nowrap">{actions}</div>
      </div>
    </header>
  );
}

import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import {
  Calculator,
  Car,
  FileSignature,
  FolderOpen,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Menu,
  Receipt,
  Settings as SettingsIcon,
  ClipboardList,
} from "lucide-react";
import { useState, type ReactNode } from "react";

import logoIcon from "@/assets/logo_icon.png.asset.json";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";

const GROUPS = [
  {
    title: "Übersicht",
    items: [
      { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
      { to: "/auftraege", label: "Aufträge", icon: ClipboardList },
      { to: "/fahrtenbuch", label: "Fahrtenbuch", icon: Car },
    ],
  },
  {
    title: "Ablage",
    items: [
      { to: "/berechnungen", label: "Berechnungen", icon: Calculator },
      { to: "/rechnungen", label: "Rechnungen", icon: Receipt },
      { to: "/anschreiben", label: "Anschreiben", icon: FileSignature },
      { to: "/unterlagen", label: "Unterlagen", icon: FolderOpen },
    ],
  },
  {
    title: "Einstellungen",
    items: [
      { to: "/leistungskatalog", label: "Leistungskatalog", icon: ListChecks },
      { to: "/einstellungen", label: "Einstellungen", icon: SettingsIcon },
    ],
  },
] as const;

function NavLinks({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  return (
    <nav className="flex flex-col gap-5">
      {GROUPS.map((g) => (
        <div key={g.title}>
          <p className="label-caps mb-2 px-3">{g.title}</p>
          <div className="flex flex-col gap-1">
            {g.items.map(({ to, label, icon: Icon }) => {
              const active = pathname === to;
              return (
                <Link
                  key={to}
                  to={to}
                  onClick={onNavigate}
                  className={cn(
                    "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-colors",
                    active
                      ? "bg-primary text-primary-foreground shadow-sm"
                      : "text-muted-foreground hover:bg-accent hover:text-foreground",
                  )}
                >
                  <Icon className="size-4 shrink-0" strokeWidth={1.75} />
                  <span className="font-medium">{label}</span>
                </Link>
              );
            })}
          </div>
        </div>
      ))}
    </nav>
  );
}

function Brand() {
  return (
    <div className="flex items-center gap-3 px-3 py-1">
      <img src={logoIcon.url} alt="" className="h-8 w-auto" />
      <div>
        <p className="font-display text-sm leading-tight font-semibold">NOVIKOV | PLAN &amp; MAß</p>
        <p className="label-caps mt-0.5">Auftragsverwaltung</p>
      </div>
    </div>
  );
}

export function AppShell({
  title,
  subtitle,
  actions,
  children,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  async function signOut() {
    await supabase.auth.signOut();
    void navigate({ to: "/auth", replace: true });
  }

  return (
    <div className="flex min-h-screen">
      <aside className="glass sticky top-0 hidden print:!hidden h-screen w-64 shrink-0 flex-col gap-6 overflow-y-auto rounded-none border-y-0 border-l-0 p-4 lg:flex">
        <Brand />
        <NavLinks />
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="glass sticky top-0 z-30 flex print:hidden flex-wrap items-center gap-3 rounded-none border-x-0 border-t-0 px-4 py-3 sm:px-6">
          <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" className="lg:hidden">
                <Menu className="size-5" />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="w-72 p-4">
              <div className="mt-6 flex flex-col gap-6">
                <Brand />
                <NavLinks onNavigate={() => setMobileOpen(false)} />
              </div>
            </SheetContent>
          </Sheet>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-lg font-semibold sm:text-xl">{title}</h1>
            {subtitle ? <p className="truncate text-xs text-muted-foreground sm:text-sm">{subtitle}</p> : null}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {actions}
            <Button variant="ghost" size="icon" title="Abmelden" onClick={() => void signOut()}>
              <LogOut className="size-4" />
            </Button>
          </div>
        </header>
        <main className="fade-in-up mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 sm:py-8">{children}</main>
      </div>
    </div>
  );
}

export function GlassCard({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("glass p-5", className)}>{children}</div>;
}

export function KpiCard({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="glass glass-hover p-5">
      <p className="label-caps">{label}</p>
      <p className="num mt-3 text-2xl font-semibold sm:text-[1.75rem]">{value}</p>
      {hint ? <p className="mt-1.5 text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

export function EmptyState({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  return (
    <div className="glass flex flex-col items-center justify-center gap-3 p-12 text-center">
      <p className="font-display text-base font-semibold">{title}</p>
      {description ? <p className="max-w-sm text-sm text-muted-foreground">{description}</p> : null}
      {action}
    </div>
  );
}

export function pageHead(title: string, description: string) {
  const t = `${title} – NOVIKOV | PLAN & MAß`;
  return {
    meta: [
      { title: t },
      { name: "description", content: description },
      { property: "og:title", content: t },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  };
}

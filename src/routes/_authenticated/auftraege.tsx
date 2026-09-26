import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import logoIcon from "@/assets/logo_icon.png.asset.json";
import { supabase } from "@/integrations/supabase/client";
import { COMPANY_NAME, COMPANY_TAGLINE } from "@/lib/woflv/defaults";
import { formatArea } from "@/lib/woflv/format";

export const Route = createFileRoute("/_authenticated/auftraege")({
  head: () => ({
    meta: [
      { title: "Aufträge – Wohnflächenberechnung WoFlV" },
      { name: "description", content: "Übersicht aller gespeicherten WoFlV-Aufträge." },
      { property: "og:title", content: "Aufträge – Wohnflächenberechnung WoFlV" },
      { property: "og:description", content: "Alle Aufträge auf einen Blick." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Dashboard,
});

interface Row {
  id: string;
  address: string;
  object_name: string;
  room_count: number;
  living_area: number;
  usable_area: number;
  updated_at: string;
}

function Dashboard() {
  const navigate = useNavigate();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [query, setQuery] = useState("");

  async function load() {
    const { data, error } = await supabase
      .from("auftraege")
      .select("id,address,object_name,room_count,living_area,usable_area,updated_at")
      .order("updated_at", { ascending: false });
    if (error) toast.error("Aufträge konnten nicht geladen werden.");
    setRows((data as Row[]) ?? []);
  }

  useEffect(() => {
    void load();
  }, []);

  async function create() {
    const { data, error } = await supabase.from("auftraege").insert({}).select("id").single();
    if (error || !data) {
      toast.error("Auftrag konnte nicht angelegt werden.");
      return;
    }
    navigate({ to: "/auftrag/$id", params: { id: data.id } });
  }

  async function remove(row: Row) {
    if (!confirm(`Auftrag „${row.address || "ohne Adresse"}" wirklich löschen?`)) return;
    const { error } = await supabase.from("auftraege").delete().eq("id", row.id);
    if (error) {
      toast.error("Löschen fehlgeschlagen.");
      return;
    }
    setRows((prev) => prev?.filter((r) => r.id !== row.id) ?? null);
  }

  async function signOut() {
    await supabase.auth.signOut();
    navigate({ to: "/auth" });
  }

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!rows) return [];
    if (!q) return rows;
    return rows.filter((r) => `${r.address} ${r.object_name}`.toLowerCase().includes(q));
  }, [rows, query]);

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-20 border-b border-border bg-card/95 backdrop-blur">
        <div className="mx-auto flex max-w-[2560px] items-center gap-4 px-6 py-3">
          <img src={logoIcon.url} alt="" className="h-9 w-auto" />
          <div className="mr-auto">
            <h1 className="text-base font-semibold leading-tight">{COMPANY_NAME}</h1>
            <p className="text-xs text-muted-foreground">{COMPANY_TAGLINE}</p>
          </div>
          <Button variant="ghost" onClick={signOut}>
            Abmelden
          </Button>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-6 py-10">
        <div className="flex flex-wrap items-end gap-4">
          <div className="mr-auto">
            <h2 className="text-3xl font-semibold">Aufträge</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {rows ? `${rows.length} gespeichert` : "Wird geladen …"}
            </p>
          </div>
          <Input
            className="w-64"
            placeholder="Adresse suchen …"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <Button onClick={create}>+ Neuer Auftrag</Button>
        </div>

        <div className="mt-6 overflow-hidden rounded-lg border border-border bg-card">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-left text-xs uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-4 py-2">Objektadresse</th>
                <th className="px-4 py-2">Bezeichnung</th>
                <th className="px-4 py-2 text-right">Räume</th>
                <th className="px-4 py-2 text-right">Wohnfläche</th>
                <th className="px-4 py-2 text-right">Nutzfläche</th>
                <th className="px-4 py-2">Zuletzt bearbeitet</th>
                <th className="px-4 py-2" />
              </tr>
            </thead>
            <tbody>
              {filtered.map((row) => (
                <tr key={row.id} className="border-t border-border hover:bg-muted/30">
                  <td className="px-4 py-2 font-medium">
                    <Link to="/auftrag/$id" params={{ id: row.id }} className="hover:underline">
                      {row.address || "Neuer Auftrag (ohne Adresse)"}
                    </Link>
                  </td>
                  <td className="px-4 py-2 text-muted-foreground">{row.object_name || "—"}</td>
                  <td className="px-4 py-2 text-right">{row.room_count}</td>
                  <td className="px-4 py-2 text-right">{formatArea(Number(row.living_area))}</td>
                  <td className="px-4 py-2 text-right">{formatArea(Number(row.usable_area))}</td>
                  <td className="px-4 py-2 text-muted-foreground">
                    {new Date(row.updated_at).toLocaleString("de-DE", {
                      dateStyle: "medium",
                      timeStyle: "short",
                    })}
                  </td>
                  <td className="px-4 py-2 text-right">
                    <Button asChild size="sm" variant="outline">
                      <Link to="/auftrag/$id" params={{ id: row.id }}>
                        Öffnen
                      </Link>
                    </Button>
                    <Button size="sm" variant="ghost" className="ml-1 text-destructive" onClick={() => remove(row)}>
                      Löschen
                    </Button>
                  </td>
                </tr>
              ))}
              {rows && filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center text-muted-foreground">
                    {rows.length === 0
                      ? "Noch keine Aufträge – legen Sie Ihren ersten Auftrag an."
                      : "Keine Treffer."}
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </main>
    </div>
  );
}

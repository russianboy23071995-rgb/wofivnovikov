import { useEffect, useState } from "react";
import { toast } from "sonner";

import { GlassCard } from "@/components/app/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { saveDeductionNames, useDeductionNames } from "@/lib/settings";

export function DeductionNamesSettings() {
  const { names, factors: savedFactors, loaded } = useDeductionNames();
  const [list, setList] = useState<string[]>([]);
  const [factors, setFactors] = useState<Record<string, string>>({});
  const [draft, setDraft] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  useEffect(() => { if (loaded) { setList(names); setFactors(savedFactors); } }, [loaded, names, savedFactors]);

  const persist = async (next: string[], nextFactors = factors) => {
    setList(next);
    const kept = Object.fromEntries(next.filter((n) => nextFactors[n]).map((n) => [n, nextFactors[n]!]));
    setFactors(kept);
    try { await saveDeductionNames(next, kept); toast.success("Gespeichert"); }
    catch { toast.error("Speichern fehlgeschlagen"); }
  };
  const add = () => {
    const v = draft.trim();
    if (!v || list.includes(v)) return;
    setDraft("");
    void persist([...list, v]);
  };

  return (
    <GlassCard>
      <p className="label-caps mb-3">Bezeichnungen für Abzüge</p>
      <p className="mb-3 text-sm text-muted-foreground">Auswahl bei den Abzugsflächen in der Berechnung. Der Faktor wird bei Auswahl automatisch übernommen.</p>
      <ul className="mb-3 space-y-2">
        {list.map((name, i) => (
          <li key={i} className="flex items-center gap-2">
            <Input
              value={name}
              onChange={(e) => setList(list.map((n, j) => (j === i ? e.target.value : n)))}
              onFocus={() => setEditing(name)}
              onBlur={() => {
                const next = list.map((n) => n.trim());
                const old = editing ?? name;
                const f = { ...factors };
                if (old !== next[i] && f[old]) { f[next[i]!] = f[old]!; delete f[old]; }
                setEditing(null);
                void persist(next.filter(Boolean), f);
              }}
            />
            <select
              aria-label={`Faktor für ${name}`}
              className="h-9 rounded-md border border-input bg-background px-2 text-sm"
              value={factors[name] ?? ""}
              onChange={(e) => void persist(list, { ...factors, [name]: e.target.value })}
            >
              <option value="">Faktor …</option>
              {["100 %", "75 %", "50 %", "25 %", "0 %"].map((f) => <option key={f} value={f}>{f}</option>)}
            </select>
            <Button variant="outline" size="sm" aria-label={`${name} entfernen`} onClick={() => void persist(list.filter((_, j) => j !== i))}>−</Button>
          </li>
        ))}
      </ul>
      <div className="flex gap-2">
        <Input placeholder="Neue Bezeichnung" value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => e.key === "Enter" && add()} />
        <Button onClick={add}>Hinzufügen</Button>
      </div>
    </GlassCard>
  );
}

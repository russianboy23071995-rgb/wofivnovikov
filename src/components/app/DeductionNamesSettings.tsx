import { useEffect, useState } from "react";
import { toast } from "sonner";

import { GlassCard } from "@/components/app/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { saveDeductionNames, useDeductionNames } from "@/lib/settings";

export function DeductionNamesSettings() {
  const { names, loaded } = useDeductionNames();
  const [list, setList] = useState<string[]>([]);
  const [draft, setDraft] = useState("");
  useEffect(() => { if (loaded) setList(names); }, [loaded, names]);

  const persist = async (next: string[]) => {
    setList(next);
    try { await saveDeductionNames(next); toast.success("Gespeichert"); }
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
      <p className="mb-3 text-sm text-muted-foreground">Auswahl bei den Abzugsflächen in der Berechnung.</p>
      <ul className="mb-3 space-y-2">
        {list.map((name, i) => (
          <li key={i} className="flex items-center gap-2">
            <Input
              value={name}
              onChange={(e) => setList(list.map((n, j) => (j === i ? e.target.value : n)))}
              onBlur={() => void persist(list.map((n) => n.trim()).filter(Boolean))}
            />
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

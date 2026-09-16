import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { DocumentPreview } from "@/components/woflv/DocumentPreview";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import logoIcon from "@/assets/logo_icon.png.asset.json";
import {
  COMPANY_NAME,
  COMPANY_TAGLINE,
  DEFAULT_FLOOR_NAMES,
  PREFACE_FROM_PLANS,
  PREFACE_ON_SITE,
} from "@/lib/woflv/defaults";
import { formatArea } from "@/lib/woflv/format";
import { parseWoflvWorkbook } from "@/lib/woflv/parse";
import type { AreaKind, Factor, ProjectState, RoomItem } from "@/lib/woflv/types";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Wohnflächenberechnung nach WoFlV – Excel zu PDF" },
      {
        name: "description",
        content:
          "Archicad-Excel hochladen, Geschosse und Flächenarten zuordnen und die fertige Wohn- und Nutzflächenberechnung nach WoFlV als PDF ausgeben.",
      },
      { property: "og:title", content: "Wohnflächenberechnung nach WoFlV – Excel zu PDF" },
      {
        property: "og:description",
        content:
          "Automatisierte Wohn- und Nutzflächenberechnung nach WoFlV: Excel importieren, prüfen, PDF im Corporate Design erzeugen.",
      },
    ],
  }),
  component: Index,
});

const STORAGE_KEY = "woflv-project-v1";

const FLOORS = DEFAULT_FLOOR_NAMES.map((name, index) => ({ id: `floor-${index}`, name }));

function todayGerman() {
  return new Date().toLocaleDateString("de-DE", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

function emptyProject(): ProjectState {
  return {
    info: {
      objectName: "",
      address: "",
      objectDescription: "",
      prefaceVariant: "onSite",
      prefaceText: PREFACE_ON_SITE,
      footerLocation: "Hamburg",
      footerDate: todayGerman(),
    },
    floors: FLOORS,
    rooms: [],
  };
}

function Index() {
  const [project, setProject] = useState<ProjectState>(emptyProject);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      try {
        setProject(JSON.parse(stored) as ProjectState);
      } catch {
        /* ignoriert – beschädigter Speicherstand */
      }
    }
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (loaded) localStorage.setItem(STORAGE_KEY, JSON.stringify(project));
  }, [project, loaded]);

  const { info, floors, rooms } = project;

  const totals = useMemo(() => {
    const living = rooms
      .filter((room) => room.areaKind === "living")
      .reduce((sum, room) => sum + room.rawArea, 0);
    const usable = rooms
      .filter((room) => room.areaKind === "usable")
      .reduce((sum, room) => sum + room.rawArea, 0);
    return { living, usable };
  }, [rooms]);

  async function handleFile(file: File) {
    setBusy(true);
    try {
      const parsed = await parseWoflvWorkbook(file);
      if (parsed.length === 0) {
        toast.error("In dieser Datei wurden keine Räume gefunden.");
        return;
      }
      const imported: RoomItem[] = parsed.map((room, index) => ({
        id: `${room.number || "raum"}-${index}`,
        number: room.number,
        name: room.name,
        rawArea: room.rawArea,
        calculationLines: room.calculationLines,
        floorId: floors[0]?.id ?? "floor-0",
        areaKind: "living",
        factor: "100 %",
      }));
      setProject((prev) => ({ ...prev, rooms: imported }));
      toast.success(`${imported.length} Räume übernommen.`);
    } catch {
      toast.error("Die Datei konnte nicht gelesen werden.");
    } finally {
      setBusy(false);
    }
  }

  function updateRoom(id: string, patch: Partial<RoomItem>) {
    setProject((prev) => ({
      ...prev,
      rooms: prev.rooms.map((room) => (room.id === id ? { ...room, ...patch } : room)),
    }));
  }

  function setInfo<K extends keyof ProjectState["info"]>(key: K, value: ProjectState["info"][K]) {
    setProject((prev) => ({ ...prev, info: { ...prev.info, [key]: value } }));
  }

  function setFloorName(id: string, name: string) {
    setProject((prev) => ({
      ...prev,
      floors: prev.floors.map((floor) => (floor.id === id ? { ...floor, name } : floor)),
    }));
  }

  function applyFromHere(index: number, floorId: string) {
    setProject((prev) => ({
      ...prev,
      rooms: prev.rooms.map((room, roomIndex) =>
        roomIndex >= index ? { ...room, floorId } : room,
      ),
    }));
  }

  function resetAll() {
    setProject(emptyProject());
    toast.success("Projekt zurückgesetzt.");
  }

  const selectClass =
    "h-9 w-full rounded-md border border-input bg-card px-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring";

  return (
    <div className="min-h-screen bg-background">
      <header className="no-print sticky top-0 z-20 border-b border-border bg-card/95 backdrop-blur">
        <div className="mx-auto flex max-w-[1600px] items-center gap-4 px-6 py-3">
          <img src={logoIcon.url} alt="" className="h-9 w-auto" />
          <div className="mr-auto">
            <h1 className="text-base font-semibold leading-tight">{COMPANY_NAME}</h1>
            <p className="text-xs text-muted-foreground">{COMPANY_TAGLINE}</p>
          </div>
          {rooms.length > 0 ? (
            <>
              <div className="hidden text-right text-xs text-muted-foreground md:block">
                <div>Wohnfläche gesamt: {formatArea(totals.living)}</div>
                <div>Nutzfläche gesamt: {formatArea(totals.usable)}</div>
              </div>
              <Button variant="ghost" onClick={resetAll}>
                Neu starten
              </Button>
              <Button onClick={() => window.print()}>PDF erstellen</Button>
            </>
          ) : null}
        </div>
      </header>

      {rooms.length === 0 ? (
        <main className="no-print mx-auto max-w-3xl px-6 py-20">
          <h2 className="text-3xl font-semibold">Wohn- und Nutzflächenberechnung nach WoFlV</h2>
          <p className="mt-3 text-muted-foreground">
            Laden Sie Ihre Archicad-Rohdaten als Excel-Datei hoch. Räume, Rechenwege und Flächen
            werden automatisch übernommen. Anschließend ordnen Sie Geschosse und Flächenarten zu und
            erzeugen das fertige PDF in Ihrer Vorlage.
          </p>

          <div
            className="mt-10 rounded-lg border-2 border-dashed border-border bg-card p-14 text-center"
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => {
              event.preventDefault();
              const file = event.dataTransfer.files[0];
              if (file) void handleFile(file);
            }}
          >
            <p className="text-sm text-muted-foreground">
              Excel-Datei hierher ziehen oder auswählen
            </p>
            <Button
              className="mt-5"
              disabled={busy}
              onClick={() => fileRef.current?.click()}
            >
              {busy ? "Wird gelesen …" : "Excel-Datei auswählen"}
            </Button>
            <input
              ref={fileRef}
              type="file"
              accept=".xlsx,.xls"
              className="hidden"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void handleFile(file);
                event.target.value = "";
              }}
            />
          </div>
        </main>
      ) : (
        <main className="mx-auto grid max-w-[1600px] gap-8 px-6 py-8 xl:grid-cols-[minmax(0,1fr)_auto]">
          <section className="no-print space-y-8">
            <div className="rounded-lg border border-border bg-card p-6">
              <h2 className="text-lg font-semibold">Objektangaben</h2>
              <div className="mt-4 grid gap-4 md:grid-cols-2">
                <div>
                  <Label htmlFor="objectName">Bezeichnung</Label>
                  <Input
                    id="objectName"
                    value={info.objectName}
                    placeholder="Reihenhaus"
                    onChange={(event) => setInfo("objectName", event.target.value)}
                  />
                </div>
                <div>
                  <Label htmlFor="address">Adresse</Label>
                  <Input
                    id="address"
                    value={info.address}
                    placeholder="Josef-Uebele-Straße 45, 86807 Buchloe"
                    onChange={(event) => setInfo("address", event.target.value)}
                  />
                </div>
                <div>
                  <Label htmlFor="footerLocation">Ort (Unterschrift)</Label>
                  <Input
                    id="footerLocation"
                    value={info.footerLocation}
                    onChange={(event) => setInfo("footerLocation", event.target.value)}
                  />
                </div>
                <div>
                  <Label htmlFor="footerDate">Datum</Label>
                  <Input
                    id="footerDate"
                    value={info.footerDate}
                    onChange={(event) => setInfo("footerDate", event.target.value)}
                  />
                </div>
                <div className="md:col-span-2">
                  <Label htmlFor="objectDescription">Objektbeschreibung (optional)</Label>
                  <Textarea
                    id="objectDescription"
                    rows={2}
                    value={info.objectDescription}
                    onChange={(event) => setInfo("objectDescription", event.target.value)}
                  />
                </div>
              </div>
            </div>

            <div className="rounded-lg border border-border bg-card p-6">
              <div className="flex flex-wrap items-center gap-3">
                <h2 className="mr-auto text-lg font-semibold">Vorbemerkungen</h2>
                <Button
                  variant={info.prefaceVariant === "onSite" ? "default" : "outline"}
                  size="sm"
                  onClick={() => {
                    setInfo("prefaceVariant", "onSite");
                    setInfo("prefaceText", PREFACE_ON_SITE);
                  }}
                >
                  Vor-Ort-Aufmaß
                </Button>
                <Button
                  variant={info.prefaceVariant === "fromPlans" ? "default" : "outline"}
                  size="sm"
                  onClick={() => {
                    setInfo("prefaceVariant", "fromPlans");
                    setInfo("prefaceText", PREFACE_FROM_PLANS);
                  }}
                >
                  Nach Planunterlagen
                </Button>
              </div>
              <Textarea
                className="mt-4 font-mono text-xs"
                rows={12}
                value={info.prefaceText}
                onChange={(event) => setInfo("prefaceText", event.target.value)}
              />
            </div>

            <div className="rounded-lg border border-border bg-card p-6">
              <h2 className="text-lg font-semibold">Geschosse</h2>
              <div className="mt-4 grid gap-3 md:grid-cols-2">
                {floors.map((floor) => (
                  <Input
                    key={floor.id}
                    value={floor.name}
                    onChange={(event) => setFloorName(floor.id, event.target.value)}
                  />
                ))}
              </div>
            </div>

            <div className="rounded-lg border border-border bg-card p-6">
              <h2 className="text-lg font-semibold">Räume ({rooms.length})</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                „Ab hier“ ordnet alle folgenden Räume demselben Geschoss zu.
              </p>
              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[820px] text-sm">
                  <thead>
                    <tr className="border-b border-border text-left text-xs uppercase text-muted-foreground">
                      <th className="py-2 pr-2">Nr.</th>
                      <th className="py-2 pr-2">Bezeichnung</th>
                      <th className="py-2 pr-2 text-right">Fläche</th>
                      <th className="py-2 pr-2">Geschoss</th>
                      <th className="py-2 pr-2">Art</th>
                      <th className="py-2 pr-2">Faktor</th>
                      <th className="py-2" />
                    </tr>
                  </thead>
                  <tbody>
                    {rooms.map((room, index) => (
                      <tr key={room.id} className="border-b border-border/60 align-middle">
                        <td className="py-2 pr-2 text-muted-foreground">{room.number}</td>
                        <td className="py-2 pr-2">
                          <Input
                            className="h-9"
                            value={room.name}
                            onChange={(event) => updateRoom(room.id, { name: event.target.value })}
                          />
                        </td>
                        <td className="py-2 pr-2 text-right whitespace-nowrap">
                          {formatArea(room.rawArea)}
                        </td>
                        <td className="py-2 pr-2">
                          <select
                            className={selectClass}
                            value={room.floorId}
                            onChange={(event) =>
                              updateRoom(room.id, { floorId: event.target.value })
                            }
                          >
                            {floors.map((floor) => (
                              <option key={floor.id} value={floor.id}>
                                {floor.name}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="py-2 pr-2">
                          <select
                            className={selectClass}
                            value={room.areaKind}
                            onChange={(event) =>
                              updateRoom(room.id, { areaKind: event.target.value as AreaKind })
                            }
                          >
                            <option value="living">Wohnfläche</option>
                            <option value="usable">Nutzfläche</option>
                            <option value="none">keine</option>
                          </select>
                        </td>
                        <td className="py-2 pr-2">
                          <select
                            className={selectClass}
                            value={room.factor}
                            onChange={(event) =>
                              updateRoom(room.id, { factor: event.target.value as Factor })
                            }
                          >
                            <option value="100 %">100 %</option>
                            <option value="50 %">50 %</option>
                            <option value="25 %">25 %</option>
                            <option value="0 %">0 %</option>
                          </select>
                        </td>
                        <td className="py-2">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => applyFromHere(index, room.floorId)}
                          >
                            Ab hier
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </section>

          <section className="print-area xl:sticky xl:top-24 xl:h-[calc(100vh-8rem)] xl:overflow-y-auto">
            <div className="doc-scale origin-top scale-[0.55] 2xl:scale-[0.68]">
              <DocumentPreview info={info} floors={floors} rooms={rooms} />
            </div>
          </section>
        </main>
      )}
    </div>
  );
}

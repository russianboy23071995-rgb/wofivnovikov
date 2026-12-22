import { useDeductionNames } from "@/lib/settings";
import { createFileRoute, Link } from "@tanstack/react-router";
import { OrderStatusBar } from "@/components/woflv/OrderStatusBar";
import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import { mergeRooms, newRoom } from "@/lib/woflv/merge";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { toast } from "sonner";

import { DocumentPreview } from "@/components/woflv/DocumentPreview";
import { RoomSketch } from "@/components/woflv/RoomSketch";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import logoIcon from "@/assets/logo_icon.png.asset.json";
import { COMPANY_NAME, PREFACE_FROM_PLANS, PREFACE_ON_SITE } from "@/lib/woflv/defaults";
import { emptyProject, normalizeProject } from "@/lib/woflv/project";
import { WorkflowHeader } from "@/components/workflow/WorkflowHeader";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { createOfferForOrder } from "@/lib/workflow";
import { cn } from "@/lib/utils";
import { useNavigate } from "@tanstack/react-router";
import { formatArea, formatNumber, toCalcLines } from "@/lib/woflv/format";
import { parseWoflvWorkbook, type ParsedRoom } from "@/lib/woflv/parse";
import { applyCadInfo, CadImportError, isWoflvJsonFile, readWoflvJson, type CadImportResult } from "@/lib/woflv/cad-import";
import { emptyDeductionLines, negligibleParts, roomArea, roomBreakdown, sumAreas } from "@/lib/woflv/area";
import { FIXED_DEDUCTION_FACTOR } from "@/lib/woflv/deduction-kind";
import {
  OUTDOOR_DEFAULT_FACTOR,
  OUTDOOR_FACTOR_BLOCKED,
  OUTDOOR_KINDS,
  outdoorFactorIssue,
  outdoorKindOf,
  suggestOutdoorKind,
  type OutdoorKind,
} from "@/lib/woflv/outdoor";
import type { AreaKind, CadDeductionKind, Factor, ProjectState, RoomItem } from "@/lib/woflv/types";
import { DEDUCTION_COLORS, subscript } from "@/lib/woflv/sketch";
import { isOvermeasured, kindFromName, letterFor, visibleCad } from "@/lib/woflv/room-card";

const FACTOR_OPTIONS: Factor[] = ["100 %", "75 %", "50 %", "25 %", "0 %"];

/** Buchstabe (A, C₁ …) und Art je Abzugszeile: aus der CAD-Geometrie, sonst aus der Bezeichnung. */
function deductionMeta(room: RoomItem, lines: number[]) {
  // group: alle Zeilen desselben Bauteils (C₁ + C₂), für die 0,10-m²-Grenze zählt die Summe
  const meta = new Map<number, { letter: string; kind: CadDeductionKind; group: number[] }>();
  visibleCad(room)?.deductions.forEach((d) => {
    const group = d.pieces.map((p) => p.line);
    d.pieces.forEach((piece) =>
      meta.set(piece.line, {
        letter: d.pieces.length > 1 ? `${d.letter}${subscript(piece.index)}` : d.letter,
        kind: d.kind,
        group,
      }),
    );
  });
  lines.forEach((line, i) => {
    if (!meta.has(line))
      meta.set(line, { letter: letterFor(i), kind: kindFromName(room.deductionNames?.[line]), group: [line] });
  });
  return meta;
}

export const Route = createFileRoute("/_authenticated/auftrag/$id")({
  head: () => ({
    meta: [
      { title: "Auftrag bearbeiten – Wohnflächenberechnung WoFlV" },
      {
        name: "description",
        content:
          "Archicad-Excel hochladen, Geschosse und Flächenarten zuordnen und die fertige Wohn- und Nutzflächenberechnung nach WoFlV als PDF ausgeben.",
      },
      { property: "og:title", content: "Auftrag bearbeiten – Wohnflächenberechnung WoFlV" },
      {
        property: "og:description",
        content:
          "Automatisierte Wohn- und Nutzflächenberechnung nach WoFlV: Excel importieren, prüfen, PDF im Corporate Design erzeugen.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Index,
});

const UI_KEY = "woflv-ui-v1";

/** Verstellbare Spalten der Raumübersicht (px); die letzte Spalte „Abzugsflächen“ füllt den Rest. */
const COLS = {
  nr: { label: "Nr.", width: 64, min: 48, max: 160 },
  bez: { label: "Bezeichnung", width: 170, min: 90, max: 600 },
  netto: { label: "Netto-Grundfläche", width: 232, min: 140, max: 520 },
  flaeche: { label: "Fläche", width: 96, min: 70, max: 200 },
  geschoss: { label: "Geschoss", width: 128, min: 80, max: 320 },
  art: { label: "Art", width: 120, min: 70, max: 320 },
  faktor: { label: "Faktor", width: 96, min: 72, max: 200 },
} as const;
type ColKey = keyof typeof COLS;
const DEFAULT_COL_WIDTHS = Object.fromEntries(
  Object.entries(COLS).map(([k, c]) => [k, c.width]),
) as Record<ColKey, number>;
const ABZUG_MIN = 300;

function readUi(): { previewWidth?: number; colWidths?: Partial<Record<ColKey, number>> } | null {
  try {
    return typeof window === "undefined" ? null : JSON.parse(localStorage.getItem(UI_KEY) ?? "null");
  } catch {
    return null; // beschädigter Speicherstand wird ignoriert
  }
}
const AREA_LABEL: Record<AreaKind, string> = {
  living: "Wohnfläche",
  usable: "Nutzfläche",
  none: "keine",
};

function Index() {
  const { id: orderId } = Route.useParams();
  const navigate = useNavigate();
  async function makeOffer() {
    const offerId = await createOfferForOrder(orderId, project);
    if (!offerId) return;
    setProject((prev) => ({ ...prev, offerId }));
    void navigate({ to: "/angebot/$id", params: { id: offerId } });
  }
  const [project, setProject] = useState<ProjectState>(emptyProject);
  const [loaded, setLoaded] = useState(false);
  const { names: deductionNameOptions, factors: deductionNameFactors } = useDeductionNames();
  const [saveState, setSaveState] = useState<"saved" | "saving" | "error">("saved");
  const [busy, setBusy] = useState(false);
  const [sketchRoomId, setSketchRoomId] = useState<string | null>(null);
  const [prefaceOpen, setPrefaceOpen] = useState(false);
  const [prefaceDraft, setPrefaceDraft] = useState("");
  const [showPreview, setShowPreview] = useState(true);
  const [settingsOpen, setSettingsOpen] = useState(true);
  const [floorsOpen, setFloorsOpen] = useState(true);
  const [selected, setSelected] = useState<string[]>([]);
  const [anchor, setAnchor] = useState<number | null>(null);
  const [dropFloor, setDropFloor] = useState<string | null>(null);
  // Gespeicherte Breiten schon beim ersten Rendern lesen, damit sie nicht von den Standardwerten überschrieben werden
  const [previewWidth, setPreviewWidth] = useState(() => {
    const w = readUi()?.previewWidth;
    return typeof w === "number" ? Math.min(1100, Math.max(280, w)) : 416;
  });
  const [colWidths, setColWidths] = useState<Record<ColKey, number>>(() => {
    const next = { ...DEFAULT_COL_WIDTHS };
    const saved = readUi()?.colWidths;
    (Object.keys(COLS) as ColKey[]).forEach((k) => {
      const v = saved?.[k];
      if (typeof v === "number") next[k] = Math.min(COLS[k].max, Math.max(COLS[k].min, v));
    });
    return next;
  });
  const fileRef = useRef<HTMLInputElement>(null);
  const updateRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let cancelled = false;
    setLoaded(false);
    supabase
      .from("auftraege")
      .select("data")
      .eq("id", orderId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error || !data) {
          toast.error("Auftrag nicht gefunden.");
          return;
        }
        const next = normalizeProject(data.data);
        setProject(next);
        setLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, [orderId]);

  useEffect(() => {
    if (!loaded) return;
    setSaveState("saving");
    const timer = setTimeout(async () => {
      const living = sumAreas(project.rooms.filter((r) => r.areaKind === "living").map(roomArea));
      const usable = sumAreas(project.rooms.filter((r) => r.areaKind === "usable").map(roomArea));
      const { error } = await supabase
        .from("auftraege")
        .update({
          data: project as unknown as NonNullable<Json>,
          address: project.info.address,
          object_name: project.info.objectName,
          room_count: project.rooms.length,
          living_area: living,
          usable_area: usable,
        })
        .eq("id", orderId);
      setSaveState(error ? "error" : "saved");
    }, 800);
    return () => clearTimeout(timer);
  }, [project, loaded, orderId]);

  useEffect(() => {
    try {
      localStorage.setItem(UI_KEY, JSON.stringify({ previewWidth, colWidths }));
    } catch {
      /* Speicher nicht verfügbar: Breiten gelten nur bis zum Neuladen */
    }
  }, [previewWidth, colWidths]);

  const { info, floors, rooms } = project;

  const floorTint = useMemo(() => {
    const map: Record<string, string> = {};
    floors.forEach((floor, index) => {
      map[floor.id] = `tint-${(index % 5) + 1}`;
    });
    return map;
  }, [floors]);

  const totals = useMemo(() => {
    const living = sumAreas(rooms.filter((room) => room.areaKind === "living").map(roomArea));
    const usable = sumAreas(rooms.filter((room) => room.areaKind === "usable").map(roomArea));
    return { living, usable };
  }, [rooms]);

  /** Excel (Archicad) oder `.woflv.json` (Novikov CAD) lesen. */
  async function readRoomsFile(file: File): Promise<{ parsed: ParsedRoom[]; cad?: CadImportResult }> {
    if (isWoflvJsonFile(file)) {
      const cad = readWoflvJson(await file.text(), floors);
      return { parsed: cad.rooms, cad };
    }
    return { parsed: await parseWoflvWorkbook(file) };
  }

  /** Hinweise nach dem CAD-Import: nicht berechnete Räume und Abweichungen zur CAD. */
  function reportCad(cad: CadImportResult | undefined) {
    if (!cad) return;
    if (cad.excluded.length > 0) {
      toast.warning(`${cad.excluded.length} Raum/Räume aus der CAD nicht übernommen.`, {
        duration: 15000,
        description: cad.excluded.map((r) => `${r.number || "?"} ${r.name}: ${r.problem}`).join(" · "),
      });
    }
    if (cad.deviations.length > 0) {
      toast.warning(`${cad.deviations.length} Raumfläche(n) weichen von der CAD ab (eigene Rundung).`, {
        duration: 15000,
        description: cad.deviations
          .map((d) => `${d.number} ${d.name}: hier ${formatNumber(d.app)} m², CAD ${formatNumber(d.cad)} m²`)
          .join(" · "),
      });
    }
  }

  function readError(error: unknown) {
    toast.error(error instanceof CadImportError ? error.message : "Die Datei konnte nicht gelesen werden.");
  }

  async function handleFile(file: File) {
    setBusy(true);
    try {
      const { parsed, cad } = await readRoomsFile(file);
      if (parsed.length === 0) {
        toast.error("In dieser Datei wurden keine Räume gefunden.");
        return;
      }
      const imported: RoomItem[] = parsed.map((room, index) =>
        newRoom(room, index, floors[0]?.id ?? "floor-0"),
      );
      const fileAddress = file.name.replace(/(\.woflv)?\.(xlsx?|json)$/i, "").trim();
      setProject((prev) => {
        const info = cad ? applyCadInfo(prev.info, cad.info) : prev.info;
        return {
          ...prev,
          ...(cad ? { floors: cad.floors } : {}),
          // Objektadresse aus dem Auftrag behalten, Dateiname nur als Notlösung
          info: { ...info, address: info.address.trim() ? info.address : fileAddress },
          rooms: imported,
        };
      });
      setSelected([]);
      toast.success(`${imported.length} Räume übernommen${cad ? " (Novikov CAD)" : ""}.`, {
        ...(cad ? { description: "Geschosse sind gesetzt; Flächenart und Faktor bitte je Raum bestätigen." } : {}),
      });
      reportCad(cad);
    } catch (error) {
      readError(error);
    } finally {
      setBusy(false);
    }
  }

  async function handleUpdateFile(file: File) {
    setBusy(true);
    try {
      const { parsed, cad } = await readRoomsFile(file);
      if (parsed.length === 0) {
        toast.error("In dieser Datei wurden keine Räume gefunden.");
        return;
      }
      const result = mergeRooms(rooms, parsed, floors[0]?.id ?? "floor-0");
      setProject((prev) => ({ ...prev, ...(cad ? { floors: cad.floors } : {}), rooms: result.rooms }));
      setSelected([...result.changed, ...result.added]);
      toast.success(cad ? "Räume aus Novikov CAD aktualisiert." : "Excel aktualisiert.", {
        duration: 12000,
        description: [
          `${result.kept.length} unverändert (Zuordnung behalten)`,
          `${result.changed.length} geändert, ${result.added.length} neu – bitte neu zuordnen (markiert)`,
          result.removed.length
            ? `${result.removed.length} entfernt: ${result.removed.slice(0, 5).join(", ")}${result.removed.length > 5 ? " …" : ""}`
            : "",
        ]
          .filter(Boolean)
          .join(" · "),
      });
      reportCad(cad);
    } catch (error) {
      readError(error);
    } finally {
      setBusy(false);
    }
  }

  function applyPatch(room: RoomItem, patch: Partial<RoomItem>): RoomItem {
    const confirmed = { ...(room.confirmed ?? {}) };
    if ("floorId" in patch) confirmed.floor = true;
    if ("areaKind" in patch) confirmed.kind = true;
    if ("factor" in patch) confirmed.factor = true;
    // Raumfaktor gilt nur für Terrassen: ein- oder ausschalten verlangt neue Wahl bzw. setzt 100 %
    if ("terrace" in patch && !("factor" in patch) && !!patch.terrace !== !!room.terrace) {
      // Außenfläche: Standardfaktor 25 % und Flächenart aus dem Namen vorschlagen; zurück: 100 %
      if (patch.terrace) {
        confirmed.factor = true;
        return {
          ...room,
          ...patch,
          factor: OUTDOOR_DEFAULT_FACTOR as Factor,
          factorChanged: false,
          outdoorKind: room.outdoorKind ?? suggestOutdoorKind(room.name),
          confirmed,
        };
      }
      confirmed.factor = false;
      return { ...room, ...patch, factor: "100 %", factorChanged: false, confirmed };
    }
    return { ...room, ...patch, confirmed };
  }

  function updateRoom(id: string, patch: Partial<RoomItem>) {
    setProject((prev) => ({
      ...prev,
      rooms: prev.rooms.map((room) => (room.id === id ? applyPatch(room, patch) : room)),
    }));
  }

  function patchSelected(patch: Partial<RoomItem>) {
    if (selected.length === 0) {
      toast.error("Bitte zuerst Räume markieren.");
      return;
    }
    setProject((prev) => ({
      ...prev,
      rooms: prev.rooms.map((room) =>
        selected.includes(room.id) ? applyPatch(room, patch) : room,
      ),
    }));
  }

  function missingFields(room: RoomItem): string[] {
    const missing: string[] = [];
    if (!room.confirmed?.floor) missing.push("Geschoss");
    if (!room.confirmed?.kind) missing.push("Art");
    if (room.terrace && !room.confirmed?.factor) missing.push("Faktor");
    const outdoorIssue = room.terrace ? outdoorFactorIssue(room.factor, room.outdoorFactorReason) : null;
    if (outdoorIssue === "blocked") missing.push("Faktor über 50 % (§ 4 Nr. 4 WoFlV)");
    if (outdoorIssue === "reason") missing.push("Begründung für mehr als 25 %");
    const empty = emptyDeductionLines(room);
    const dedLines = toCalcLines(room.calculationLines, room.measureDigits).filter(
      (l) => l.deduction && !l.section && !empty.has(l.sourceIndex),
    );
    const fixed = (line: number) => FIXED_DEDUCTION_FACTOR[deductionMeta(room, [line]).get(line)?.kind ?? "other"];
    if (!room.terrace && dedLines.some((l) => !room.deductionFactors?.[l.sourceIndex] && !fixed(l.sourceIndex))) {
      missing.push("Abzüge nach WoFlV");
    }
    return missing;
  }

  function handleExport() {
    const incomplete = project.rooms.filter((room) => missingFields(room).length > 0);
    if (incomplete.length > 0) {
      setSelected(incomplete.map((room) => room.id));
      const first = incomplete[0]!;
      toast.error(
        `Export gesperrt: ${incomplete.length} Raum/Räume unvollständig (markiert).`,
        {
          description: `z. B. ${first.number} ${first.name}: ${missingFields(first).join(", ")} fehlt.`,
        },
      );
      return;
    }
    window.print();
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

  function addFloor() {
    setProject((prev) => ({
      ...prev,
      floors: [
        ...prev.floors,
        { id: `floor-${Date.now()}`, name: `Geschoss ${prev.floors.length + 1}` },
      ],
    }));
  }

  function removeFloor(id: string) {
    setProject((prev) => {
      if (prev.floors.length <= 1) return prev;
      const remaining = prev.floors.filter((floor) => floor.id !== id);
      const fallback = remaining[0]!.id;
      return {
        ...prev,
        floors: remaining,
        rooms: prev.rooms.map((room) =>
          room.floorId === id ? { ...room, floorId: fallback } : room,
        ),
      };
    });
  }

  function handleRowClick(index: number, event: React.MouseEvent, toggle = false) {
    const room = rooms[index]!;
    if (event.shiftKey && anchor !== null) {
      const [from, to] = anchor < index ? [anchor, index] : [index, anchor];
      const range = rooms.slice(from, to + 1).map((item) => item.id);
      setSelected((prev) => Array.from(new Set([...prev, ...range])));
      setAnchor(index);
      return;
    }
    if (event.metaKey || event.ctrlKey) {
      setSelected((prev) =>
        prev.includes(room.id) ? prev.filter((id) => id !== room.id) : [...prev, room.id],
      );
      setAnchor(index);
      return;
    }
    setSelected([room.id]);
    setAnchor(index);
  }


  function assignFloor(floorId: string) {
    patchSelected({ floorId });
  }

  function resetAll() {
    if (!confirm("Alle importierten Räume und Geschosse verwerfen? Kunden- und Objektdaten bleiben erhalten.")) return;
    setProject((prev) => ({ ...emptyProject(), info: { ...prev.info }, ...(prev.offerId ? { offerId: prev.offerId } : {}) }));
    setSelected([]);
    toast.success("Auftrag zurückgesetzt.");
  }

  const prefaceIsDefault =
    info.prefaceText === PREFACE_ON_SITE || info.prefaceText === PREFACE_FROM_PLANS;

  const previewScale = Math.min(1, Math.max(0.2, (previewWidth - 36) / 794));

  const startPreviewResize = (event: ReactPointerEvent) => {
    event.preventDefault();
    const startX = event.clientX;
    const startWidth = previewWidth;
    const onMove = (move: PointerEvent) => {
      const next = Math.min(1100, Math.max(280, startWidth + (startX - move.clientX)));
      setPreviewWidth(next);
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const startColResize = (key: ColKey) => (event: ReactPointerEvent) => {
    event.preventDefault();
    event.stopPropagation();
    const startX = event.clientX;
    const start = colWidths[key];
    const { min, max } = COLS[key];
    const onMove = (move: PointerEvent) => {
      const next = Math.min(max, Math.max(min, start + (move.clientX - startX)));
      setColWidths((prev) => ({ ...prev, [key]: next }));
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const selectClass =
    "h-8 w-full rounded-md border border-input bg-card px-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring";

  return (
    <div className="min-h-screen bg-background">
      <WorkflowHeader
        title={info.address || info.objectName || "Berechnung"}
        subtitle={
          saveState === "saving"
            ? "Wird gespeichert …"
            : saveState === "error"
              ? "Speichern fehlgeschlagen"
              : loaded
                ? rooms.length > 0
                  ? `Gespeichert · Wohnfl. ${formatArea(totals.living)} · Nutzfl. ${formatArea(totals.usable)}`
                  : "Gespeichert"
                : "Wird geladen …"
        }
        orderId={orderId}
        offerId={project.offerId}
        active="berechnung"
        actions={
          <>
            {loaded && !project.offerId ? (
              <Button size="sm" variant="outline" onClick={() => void makeOffer()}>Angebot erstellen</Button>
            ) : null}
            <OrderStatusBar orderId={orderId} />
            {rooms.length > 0 ? (
              <>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button size="sm" variant="outline">Mehr ▾</Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem disabled={busy} onSelect={() => updateRef.current?.click()}>Excel / CAD-Datei aktualisieren</DropdownMenuItem>
                    <DropdownMenuItem
                      onSelect={() => setInfo("layout", info.layout === "classic" ? "raumkarte" : "classic")}
                    >
                      {info.layout === "classic" ? "Layout: Raumkarten (neu)" : "Layout: klassische Tabelle"}
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => setShowPreview((value) => !value)}>
                      {showPreview ? "Vorschau ausblenden" : "Vorschau anzeigen"}
                    </DropdownMenuItem>
                    <DropdownMenuItem className="text-destructive" onSelect={resetAll}>Neu starten</DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
                <input
                  ref={updateRef}
                  type="file"
                  accept=".xlsx,.xls,.json"
                  className="hidden"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) void handleUpdateFile(file);
                    event.target.value = "";
                  }}
                />
                <Button size="sm" onClick={handleExport}>PDF erstellen</Button>
              </>
            ) : null}
          </>
        }
      />

      {rooms.length === 0 ? (
        <main className="no-print mx-auto max-w-3xl px-6 py-20">
          {info.customerName || info.address ? (
            <div className="mb-8 rounded-lg border border-border bg-card p-4 text-sm">
              <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Auftrag</div>
              <div className="mt-2 grid gap-3 md:grid-cols-3">
                <div><div className="text-xs text-muted-foreground">Auftraggeber</div><div className="whitespace-pre-line">{[info.customerName, info.customerAddress].filter(Boolean).join("\n") || "—"}</div></div>
                <div><div className="text-xs text-muted-foreground">Objekt</div><div>{info.objectName || "—"}</div><div>{info.address || "—"}</div></div>
                <div><div className="text-xs text-muted-foreground">Leistung</div><div>{info.orderTitle || "—"}</div></div>
              </div>
            </div>
          ) : null}
          <h2 className="text-3xl font-semibold">Wohn- und Nutzflächenberechnung nach WoFlV</h2>
          <p className="mt-3 text-muted-foreground">
            Laden Sie die WoFlV-Datei aus Novikov CAD (.woflv.json) oder Ihre Archicad-Rohdaten als
            Excel-Datei hoch. Räume, Rechenwege und Flächen werden automatisch übernommen. Anschließend ordnen Sie Geschosse und Flächenarten zu und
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
              CAD-Datei (.woflv.json) oder Excel-Datei hierher ziehen oder auswählen
            </p>
            <Button className="mt-5" disabled={busy} onClick={() => fileRef.current?.click()}>
              {busy ? "Wird gelesen …" : "Datei auswählen"}
            </Button>
            <input
              ref={fileRef}
              type="file"
              accept=".xlsx,.xls,.json"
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
        <main
          className={`app-main mx-auto grid max-w-[2560px] gap-4 px-6 py-4 ${
            showPreview ? "xl:grid-cols-[minmax(0,1fr)_var(--preview-w)]" : "grid-cols-1"
          }`}
          style={{ ["--preview-w" as string]: `${previewWidth}px` }}
        >
          <section className="no-print min-w-0 space-y-3">
            {/* Kopfzeile: Objektangaben + Vorbemerkungen als eine Zeile */}
            <div className="rounded-lg border border-border bg-card">
              <button
                type="button"
                className="flex w-full items-center gap-3 px-4 py-2.5 text-left"
                onClick={() => setSettingsOpen((value) => !value)}
              >
                <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Objektangaben &amp; Vorbemerkungen
                </span>
                <span className="truncate text-xs text-muted-foreground">
                  {info.objectName || "ohne Bezeichnung"} · {info.address || "ohne Adresse"} ·{" "}
                  {info.footerDate} ·{" "}
                  {info.prefaceVariant === "onSite" ? "Vor-Ort-Aufmaß" : "Nach Planunterlagen"}
                  {prefaceIsDefault ? "" : " (angepasst)"}
                </span>
                <span className="ml-auto text-xs text-muted-foreground">
                  {settingsOpen ? "▲" : "▼"}
                </span>
              </button>

              {settingsOpen ? (
                <div className="grid gap-4 border-t border-border p-4 lg:grid-cols-[2fr_1fr]">
                  <div className="grid gap-3 md:grid-cols-3">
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
                      <Label htmlFor="customerName">Auftraggeber</Label>
                      <Input
                        id="customerName"
                        value={info.customerName ?? ""}
                        onChange={(event) => setInfo("customerName", event.target.value)}
                      />
                    </div>
                    <div>
                      <Label htmlFor="customerAddress">Kundenadresse</Label>
                      <Textarea
                        id="customerAddress"
                        rows={2}
                        value={info.customerAddress ?? ""}
                        onChange={(event) => setInfo("customerAddress", event.target.value)}
                      />
                    </div>
                    <div>
                      <Label htmlFor="orderTitle">Leistung</Label>
                      <Input
                        id="orderTitle"
                        value={info.orderTitle ?? ""}
                        onChange={(event) => setInfo("orderTitle", event.target.value)}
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
                  </div>

                  <div className="flex flex-wrap items-end gap-2">
                    <Button
                      size="sm"
                      variant={
                        info.prefaceVariant === "onSite" && prefaceIsDefault ? "default" : "outline"
                      }
                      onClick={() => {
                        setInfo("prefaceVariant", "onSite");
                        setInfo("prefaceText", PREFACE_ON_SITE);
                      }}
                    >
                      Vor-Ort-Aufmaß
                    </Button>
                    <Button
                      size="sm"
                      variant={
                        info.prefaceVariant === "fromPlans" && prefaceIsDefault
                          ? "default"
                          : "outline"
                      }
                      onClick={() => {
                        setInfo("prefaceVariant", "fromPlans");
                        setInfo("prefaceText", PREFACE_FROM_PLANS);
                      }}
                    >
                      Nach Planunterlagen
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setPrefaceDraft(info.prefaceText);
                        setPrefaceOpen(true);
                      }}
                    >
                      Text bearbeiten
                    </Button>
                  </div>
                </div>
              ) : null}
            </div>

            {/* Geschosse */}
            <div className="rounded-lg border border-border bg-card">
              <button
                type="button"
                className="flex w-full items-center gap-3 px-4 py-2.5 text-left"
                onClick={() => setFloorsOpen((value) => !value)}
              >
                <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Geschosse ({floors.length})
                </span>
                <span className="truncate text-xs text-muted-foreground">
                  {floors.map((floor) => floor.name).join(" · ")}
                </span>
                <span className="ml-auto text-xs text-muted-foreground">
                  {floorsOpen ? "▲" : "▼"}
                </span>
              </button>

              {floorsOpen ? (
                <div className="border-t border-border p-4">
                  <div className="grid gap-2 md:grid-cols-3 xl:grid-cols-4">
                    {floors.map((floor) => (
                      <div key={floor.id} className="flex items-center gap-1">
                        <span
                          className={`${floorTint[floor.id]} h-6 w-1.5 rounded-full`}
                          style={{ background: "var(--tint)" }}
                        />
                        <Input
                          className="h-8"
                          value={floor.name}
                          onChange={(event) => setFloorName(floor.id, event.target.value)}
                        />
                        <Button
                          size="icon"
                          variant="ghost"
                          aria-label={`${floor.name} entfernen`}
                          disabled={floors.length <= 1}
                          onClick={() => removeFloor(floor.id)}
                        >
                          −
                        </Button>
                      </div>
                    ))}
                    <Button size="sm" variant="outline" onClick={addFloor}>
                      + Geschoss
                    </Button>
                  </div>
                </div>
              ) : null}
            </div>

            {/* Räume */}
            <div className="rounded-lg border border-border bg-card p-4">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="mr-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Räume ({rooms.length}) · {selected.length} markiert
                </h2>
                <Button size="sm" variant="outline" onClick={() => patchSelected({ areaKind: "living" })}>
                  Wohnfläche
                </Button>
                <Button size="sm" variant="outline" onClick={() => patchSelected({ areaKind: "usable" })}>
                  Nutzfläche
                </Button>
                <Button size="sm" variant="ghost" onClick={() => patchSelected({ areaKind: "none" })}>
                  keine
                </Button>
                <span className="mx-1 h-5 w-px bg-border" />
                {floors.map((floor) => (
                  <button
                    key={floor.id}
                    type="button"
                    className={`floor-chip ${floorTint[floor.id]} ${
                      dropFloor === floor.id ? "is-drop-target" : ""
                    } rounded-md px-3 py-1.5 text-sm`}
                    onClick={() => assignFloor(floor.id)}
                    onDragOver={(event) => {
                      event.preventDefault();
                      setDropFloor(floor.id);
                    }}
                    onDragLeave={() => setDropFloor((id) => (id === floor.id ? null : id))}
                    onDrop={(event) => {
                      event.preventDefault();
                      setDropFloor(null);
                      assignFloor(floor.id);
                    }}
                  >
                    {floor.name}
                  </button>
                ))}
                <Button
                  size="sm"
                  variant="ghost"
                  className="ml-auto"
                  onClick={() => setSelected(rooms.map((room) => room.id))}
                >
                  Alle markieren
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setSelected([])}>
                  Auswahl aufheben
                </Button>
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                Zeile anklicken zum Markieren, mit Shift einen Bereich, mit Strg/Cmd einzeln
                hinzufügen. Markierte Räume lassen sich auf ein Geschoss oben ziehen.
              </p>

              <div className="mt-3 overflow-x-auto">
                <table
                  className="w-full table-fixed text-sm"
                  style={{ minWidth: 32 + Object.values(colWidths).reduce((a, b) => a + b, 0) + ABZUG_MIN }}
                >
                  <colgroup>
                    <col className="w-8" />
                    {(Object.keys(COLS) as ColKey[]).map((k) => (
                      <col key={k} style={{ width: colWidths[k] }} />
                    ))}
                    <col />
                  </colgroup>
                  <thead>
                    <tr className="border-b border-border text-left text-xs uppercase text-muted-foreground">
                      <th className="py-2 pr-2 pl-2 w-8" />
                      {(Object.keys(COLS) as ColKey[]).map((k) => (
                        <th key={k} className={cn("relative py-2 pr-2", k === "flaeche" && "text-right")}>
                          {COLS[k].label}
                          <span
                            className="absolute top-0 -right-1 z-10 h-full w-2 cursor-col-resize border-r-2 border-transparent hover:border-primary/60"
                            onPointerDown={startColResize(k)}
                            onDoubleClick={() => setColWidths((prev) => ({ ...prev, [k]: COLS[k].width }))}
                            title="Spaltenbreite ziehen · Doppelklick: Standardbreite"
                          />
                        </th>
                      ))}
                      <th className="py-2 pr-2">Abzugsflächen nach WoFlV</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rooms.map((room, index) => {
                      const isSelected = selected.includes(room.id);
                      const hasDeductions = room.calculationLines.some((line) =>
                        line.trim().startsWith("Abzüge"),
                      );
                      const breakdown = roomBreakdown(room);
                      const lineInfo = new Map(breakdown.lines.map((l) => [l.sourceIndex, l]));
                      const calcLines = toCalcLines(room.calculationLines, room.measureDigits, negligibleParts(room));
                      const baseLines = calcLines.filter((line) => !line.deduction && !line.section);
                      const emptyDed = emptyDeductionLines(room);
                      const dedLines = calcLines.filter((line) => line.deduction && !line.section && !emptyDed.has(line.sourceIndex));
                      const dedMeta = deductionMeta(room, dedLines.map((l) => l.sourceIndex));
                      const factorShown = room.terrace || room.factorChanged ? room.factor : null;
                      const baseSum = baseLines.reduce((sum, l) => sum + (lineInfo.get(l.sourceIndex)?.value ?? 0), 0);
                      return (
                        <tr
                          key={room.id}
                          draggable
                          onDragStart={(event) => {
                            if (!isSelected) {
                              setSelected([room.id]);
                              setAnchor(index);
                            }
                            event.dataTransfer.effectAllowed = "move";
                            event.dataTransfer.setData("text/plain", room.id);
                          }}
                          onClick={(event) => handleRowClick(index, event)}
                          className={`room-row ${floorTint[room.floorId] ?? ""} ${
                            isSelected ? "is-selected" : ""
                          } cursor-pointer border-b-2 border-foreground/15 align-top`}
                        >
                          <td className="py-1 pl-2 pr-2">
                            <input
                              type="checkbox"
                              aria-label={`${room.name} markieren`}
                              checked={isSelected}
                              onClick={(event) => {
                                event.stopPropagation();
                                handleRowClick(index, event, true);
                              }}
                              onChange={() => undefined}
                            />
                          </td>
                          <td className="py-1 pr-2 text-muted-foreground">
                            {room.number}
                            {room.cad ? (
                              <button
                                type="button"
                                className="block text-xs text-primary underline-offset-2 hover:underline"
                                onClick={(event) => {
                                  event.stopPropagation();
                                  setSketchRoomId(room.id);
                                }}
                              >
                                Skizze
                              </button>
                            ) : null}
                          </td>

                          <td className="py-1 pr-2">
                            <Input
                              className="h-8"
                              value={room.name}
                              onClick={(event) => event.stopPropagation()}
                              onChange={(event) =>
                                updateRoom(room.id, { name: event.target.value })
                              }
                            />
                          </td>
                          <td className="py-1.5 pr-2">
                            {baseLines.length > 0 ? (
                              <div className="flex flex-col gap-0.5 text-xs tabular-nums" title="Teilflächen aus dem Rechenweg">
                                {baseLines.map((line, n) => (
                                  <div key={line.sourceIndex} className="flex items-baseline gap-1.5">
                                    <span className="w-3 shrink-0 text-right text-muted-foreground">{n + 1}</span>
                                    <span className="min-w-0 flex-1 truncate">{line.body}</span>
                                    <span className="shrink-0 text-muted-foreground">
                                      {lineInfo.get(line.sourceIndex) ? `${formatNumber(lineInfo.get(line.sourceIndex)!.value)} m²` : "?"}
                                    </span>
                                  </div>
                                ))}
                                <div className="mt-0.5 flex justify-end gap-1 border-t border-border/70 pt-0.5 font-semibold">
                                  {factorShown ? (
                                    <span className="font-normal text-muted-foreground">
                                      {formatNumber(baseSum)} m² × {factorShown} =
                                    </span>
                                  ) : null}
                                  <span>{formatNumber(breakdown.base)} m²</span>
                                </div>
                              </div>
                            ) : (
                              <span className="text-xs text-muted-foreground">{formatNumber(room.rawArea)} m² (ohne Rechenweg)</span>
                            )}
                          </td>
                          <td
                            className="whitespace-nowrap py-1 pr-2 text-right align-top"
                            title={calcLines.map((l) => `${l.prefix} ${l.body}`.trim()).join("\n")}
                          >
                            <div className="font-medium">{formatArea(breakdown.area)}</div>
                            {hasDeductions && !room.terrace ? (
                              <div className="text-[11px] leading-tight text-muted-foreground" title="Grundfläche − gewichtete Abzüge">
                                {formatNumber(breakdown.base)} − {formatNumber(breakdown.deductions)}
                              </div>
                            ) : null}
                          </td>
                          <td className="py-1 pr-2" onClick={(event) => event.stopPropagation()}>
                            <select
                              className={`${selectClass} ${room.confirmed?.floor ? "" : missingClass}`}
                              value={room.confirmed?.floor ? room.floorId : ""}
                              onChange={(event) =>
                                updateRoom(room.id, { floorId: event.target.value })
                              }
                            >
                              <option value="" disabled>Bitte wählen</option>
                              {floors.map((floor) => (
                                <option key={floor.id} value={floor.id}>
                                  {floor.name}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="py-1 pr-2" onClick={(event) => event.stopPropagation()}>
                            <select
                              className={`${selectClass} ${room.confirmed?.kind ? "" : missingClass}`}
                              value={room.confirmed?.kind ? room.areaKind : ""}
                              onChange={(event) =>
                                updateRoom(room.id, { areaKind: event.target.value as AreaKind })
                              }
                            >
                              <option value="" disabled>Bitte wählen</option>
                              <option value="living">{AREA_LABEL.living}</option>
                              <option value="usable">{AREA_LABEL.usable}</option>
                              <option value="none">{AREA_LABEL.none}</option>
                            </select>
                            {room.cad && !room.confirmed?.kind ? (
                              <button
                                type="button"
                                className="mt-1 block text-left text-xs text-primary underline-offset-2 hover:underline"
                                title="Flächenart wie von Novikov CAD vorgeschlagen bestätigen"
                                onClick={() => updateRoom(room.id, { areaKind: room.areaKind })}
                              >
                                CAD-Vorschlag: {AREA_LABEL[room.areaKind]} übernehmen
                              </button>
                            ) : null}
                          </td>
                          <td className="py-1 pr-2" onClick={(event) => event.stopPropagation()}>
                            {room.terrace ? (
                              <select
                                className={`${selectClass} ${room.confirmed?.factor ? "" : missingClass}`}
                                value={room.confirmed?.factor ? room.factor : ""}
                                title="Terrasse: Grundfläche × Faktor"
                                onChange={(event) =>
                                  updateRoom(room.id, { factor: event.target.value as Factor })
                                }
                              >
                                <option value="" disabled>Bitte wählen</option>
                                {FACTOR_OPTIONS.map((f) => (
                                  <option key={f} value={f} disabled={OUTDOOR_FACTOR_BLOCKED(f)}>
                                    {f}
                                    {OUTDOOR_FACTOR_BLOCKED(f) ? " (gesperrt)" : ""}
                                  </option>
                                ))}
                              </select>
                            ) : room.factorChanged ? (
                              <select
                                className={selectClass}
                                value={room.factor}
                                title="Raum zählt nur anteilig: Grundfläche × Faktor; 100 % nimmt die Änderung zurück"
                                onChange={(event) => {
                                  const factor = event.target.value as Factor;
                                  updateRoom(room.id, { factor, factorChanged: factor !== "100 %" });
                                }}
                              >
                                {FACTOR_OPTIONS.map((f) => (
                                  <option key={f} value={f}>{f}</option>
                                ))}
                              </select>
                            ) : (
                              <span className="block px-1 text-sm">100 %</span>
                            )}
                            {!room.terrace ? (
                              <label className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
                                <input
                                  type="checkbox"
                                  checked={!!room.factorChanged}
                                  onChange={(event) =>
                                    updateRoom(
                                      room.id,
                                      event.target.checked
                                        ? { factor: "25 %", factorChanged: true }
                                        : { factor: "100 %", factorChanged: false },
                                    )
                                  }
                                />
                                Ändern
                              </label>
                            ) : null}
                            <label className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
                              <input
                                type="checkbox"
                                checked={!!room.terrace}
                                onChange={(event) => updateRoom(room.id, { terrace: event.target.checked })}
                              />
                              Außenfläche
                            </label>
                            {room.terrace ? (
                              <>
                                <select
                                  className={cn(selectClass, "mt-1 h-7 text-xs")}
                                  value={outdoorKindOf(room)}
                                  title="Flächenart der Außenfläche (Pflichtfeld)"
                                  onChange={(event) =>
                                    updateRoom(room.id, { outdoorKind: event.target.value as OutdoorKind })
                                  }
                                >
                                  {OUTDOOR_KINDS.map((k) => (
                                    <option key={k} value={k}>{k}</option>
                                  ))}
                                </select>
                                {outdoorFactorIssue(room.factor, "x") === "blocked" ? (
                                  <span className="mt-1 block text-[11px] leading-tight font-medium text-destructive">
                                    Über 50 % gesperrt (§ 4 Nr. 4 WoFlV)
                                  </span>
                                ) : Number.parseFloat(room.factor) > 25 ? (
                                  <Input
                                    className={cn(
                                      "mt-1 h-7 text-xs",
                                      room.outdoorFactorReason?.trim() ? "" : missingClass,
                                    )}
                                    placeholder="Begründung, z. B. Südlage, überdacht, unverbaubarer Blick"
                                    title="Erscheint im PDF als „Abweichende Anrechnung nach § 4 Nr. 4 WoFlV (Regelfall 25 %): …“"
                                    value={room.outdoorFactorReason ?? ""}
                                    onChange={(event) => updateRoom(room.id, { outdoorFactorReason: event.target.value })}
                                  />
                                ) : null}
                              </>
                            ) : null}
                          </td>
                          <td className="py-1.5 pr-2" onClick={(event) => event.stopPropagation()}>
                            {room.terrace ? (
                              <span className="block text-xs text-muted-foreground">{outdoorKindOf(room)}: Grundfläche × Faktor, keine Abzüge</span>
                            ) : dedLines.length > 0 ? (
                              <div className="flex flex-col gap-1">
                                {dedLines.map((line) => {
                                  const info = lineInfo.get(line.sourceIndex);
                                  const meta = dedMeta.get(line.sourceIndex) ?? { letter: "?", kind: "other" as const, group: [line.sourceIndex] };
                                  const color = DEDUCTION_COLORS[meta.kind];
                                  const factor = FIXED_DEDUCTION_FACTOR[meta.kind] ?? room.deductionFactors?.[line.sourceIndex];
                                  const over = isOvermeasured(
                                    meta.kind,
                                    meta.group.reduce((sum, l) => sum + (lineInfo.get(l)?.value ?? 0), 0),
                                  );
                                  return (
                                    <div
                                      key={line.sourceIndex}
                                      className="grid grid-cols-[1.75rem_minmax(0,1fr)_4.75rem] items-center gap-x-2 gap-y-0.5 rounded-md py-1 pr-1 pl-1.5"
                                      style={{
                                        background: `color-mix(in oklab, ${color.hatch} 10%, transparent)`,
                                        boxShadow: `inset 3px 0 0 ${color.hatch}`,
                                      }}
                                    >
                                      <span
                                        className="row-span-2 flex h-6 items-center justify-center self-center rounded text-xs font-bold text-white"
                                        style={{ background: color.hatch }}
                                      >
                                        {meta.letter}
                                      </span>
                                      <select
                                        className={cn(selectClass, "h-7 text-xs")}
                                        value={room.deductionNames?.[line.sourceIndex] ?? ""}
                                        onChange={(event) =>
                                          updateRoom(room.id, {
                                            deductionNames: {
                                              ...(room.deductionNames ?? {}),
                                              [line.sourceIndex]: event.target.value,
                                            },
                                            ...(deductionNameFactors[event.target.value]
                                              ? {
                                                  deductionFactors: {
                                                    ...(room.deductionFactors ?? {}),
                                                    // kleine Schornsteine/Vormauerungen (≤ 0,10 m²) werden übermessen
                                                    [line.sourceIndex]: (room.cad
                                                      ? over
                                                      : isOvermeasured(kindFromName(event.target.value), info?.value ?? 0))
                                                      ? "0 %"
                                                      : (deductionNameFactors[event.target.value] as Factor),
                                                  },
                                                }
                                              : {}),
                                          })
                                        }
                                      >
                                        <option value="">Bezeichnung …</option>
                                        {[...new Set([...deductionNameOptions, ...(room.deductionNames?.[line.sourceIndex] ? [room.deductionNames[line.sourceIndex]!] : [])])].map((name) => (
                                          <option key={name} value={name}>{name}</option>
                                        ))}
                                      </select>
                                      {FIXED_DEDUCTION_FACTOR[meta.kind] ? (
                                        <span
                                          className="flex h-7 items-center px-1 text-xs"
                                          title="Fläche unter 1 m lichter Höhe wird immer zu 100 % abgezogen"
                                        >
                                          {FIXED_DEDUCTION_FACTOR[meta.kind]} fest
                                        </span>
                                      ) : (
                                      <select
                                        className={cn(selectClass, "h-7 px-1 text-xs", factor ? "" : missingClass)}
                                        value={factor ?? ""}
                                        title="Abzug der Fläche in %"
                                        onChange={(event) =>
                                          updateRoom(room.id, {
                                            deductionFactors: {
                                              ...(room.deductionFactors ?? {}),
                                              [line.sourceIndex]: event.target.value as Factor,
                                            },
                                          })
                                        }
                                      >
                                        <option value="" disabled>wählen</option>
                                        {FACTOR_OPTIONS.map((f) => (
                                          <option key={f} value={f}>{f}</option>
                                        ))}
                                      </select>
                                      )}
                                      <span className="col-span-2 flex flex-wrap items-baseline gap-x-1.5 text-xs tabular-nums" title="Rechenweg der Abzugsfläche">
                                        <span>{line.body}</span>
                                        {info ? (
                                          <span className="text-muted-foreground">
                                            = {formatNumber(info.value)} m²
                                            {factor ? (
                                              <>
                                                {" "}× {factor} ={" "}
                                                <span className="font-semibold text-foreground">{formatNumber(info.value * info.factor)} m²</span>
                                              </>
                                            ) : null}
                                          </span>
                                        ) : (
                                          <span className="text-destructive">nicht lesbar</span>
                                        )}
                                      </span>
                                      {over ? (
                                        <span className="col-span-2 flex flex-wrap items-center gap-x-2 text-[11px] leading-tight">
                                          <span className={factor === "0 %" ? "text-muted-foreground" : "font-medium text-destructive"}>
                                            {factor === "0 %"
                                              ? "Übermessen: Grundfläche ≤ 0,10 m² (§ 3 Abs. 3 Nr. 1 WoFlV)"
                                              : "Grundfläche ≤ 0,10 m²: nach WoFlV zu übermessen"}
                                          </span>
                                          {factor !== "0 %" ? (
                                            <button
                                              type="button"
                                              className="text-primary underline-offset-2 hover:underline"
                                              onClick={() =>
                                                updateRoom(room.id, {
                                                  deductionFactors: { ...(room.deductionFactors ?? {}), [line.sourceIndex]: "0 %" },
                                                })
                                              }
                                            >
                                              auf 0 % setzen
                                            </button>
                                          ) : null}
                                        </span>
                                      ) : null}
                                    </div>
                                  );
                                })}
                                <div className="flex justify-end gap-1 pr-1 text-xs font-semibold tabular-nums">
                                  <span className="font-normal text-muted-foreground">Abzüge gesamt</span>
                                  {formatNumber(breakdown.deductions)} m²
                                </div>
                              </div>
                            ) : (
                              <span className="block text-muted-foreground/40">—</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </section>

          <section
            className={`print-area relative ${showPreview ? "" : "hidden xl:hidden"} xl:sticky xl:top-24 xl:h-[calc(100vh-8rem)] xl:overflow-y-auto`}
          >
            <div
              className="no-print absolute top-0 left-0 z-10 hidden h-full w-2.5 cursor-col-resize xl:block"
              style={{ transform: "translateX(-3px)" }}
              onPointerDown={startPreviewResize}
              title="Vorschau in der Breite ziehen"
            />
            <div className="doc-scale" style={{ transform: `scale(${previewScale})` }}>
              <DocumentPreview info={info} floors={floors} rooms={rooms} />
            </div>
          </section>
        </main>
      )}

      <Dialog open={sketchRoomId !== null} onOpenChange={(open) => !open && setSketchRoomId(null)}>
        <DialogContent className="max-w-xl">
          {(() => {
            const room = rooms.find((r) => r.id === sketchRoomId);
            if (!room?.cad) return null;
            return (
              <>
                <DialogHeader>
                  <DialogTitle>
                    {room.number} {room.name}
                  </DialogTitle>
                  <DialogDescription>
                    Skizze aus Novikov CAD: Teilflächen 1, 2 …, Abzüge farbig mit Buchstaben, Maße in m.
                  </DialogDescription>
                </DialogHeader>
                <div className="flex justify-center rounded-md border border-border bg-white p-4">
                  <RoomSketch cad={visibleCad(room)!} name={room.name} scale={1.4} />
                </div>
                {room.cad.notes.length > 0 ? (
                  <ul className="list-disc pl-5 text-xs text-muted-foreground">
                    {room.cad.notes.map((note, i) => (
                      <li key={i}>{note}</li>
                    ))}
                  </ul>
                ) : null}
              </>
            );
          })()}
        </DialogContent>
      </Dialog>

      <Dialog open={prefaceOpen} onOpenChange={setPrefaceOpen}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>Vorbemerkungen bearbeiten</DialogTitle>
            <DialogDescription>
              Änderungen gelten nur für dieses Projekt. Über die beiden Schaltflächen laden Sie
              jederzeit den Standardtext zurück.
            </DialogDescription>
          </DialogHeader>
          <Textarea
            className="min-h-[55vh] font-mono text-xs"
            value={prefaceDraft}
            onChange={(event) => setPrefaceDraft(event.target.value)}
          />
          <DialogFooter>
            <Button variant="ghost" onClick={() => setPrefaceOpen(false)}>
              Abbrechen
            </Button>
            <Button
              onClick={() => {
                setInfo("prefaceText", prefaceDraft);
                setPrefaceOpen(false);
                toast.success("Vorbemerkungen aktualisiert.");
              }}
            >
              Übernehmen
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
const missingClass = "border-destructive ring-1 ring-destructive/40 text-destructive";

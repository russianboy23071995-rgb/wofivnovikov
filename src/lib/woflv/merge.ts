import type { ParsedRoom } from "./parse";
import type { RoomItem } from "./types";

export function newRoom(room: ParsedRoom, index: number, floorId: string): RoomItem {
  return {
    id: `${room.number || "raum"}-${index}-${Date.now().toString(36)}`,
    number: room.number,
    name: room.name,
    rawArea: room.rawArea,
    calculationLines: room.calculationLines,
    floorId: room.floorId ?? floorId,
    areaKind: room.areaKind ?? "living",
    factor: room.factor ?? "100 %",
    deductionFactor: "100 %",
    ...(room.measureDigits ? { measureDigits: room.measureDigits } : {}),
    ...(room.deductionFactors ? { deductionFactors: room.deductionFactors } : {}),
    ...(room.deductionNames ? { deductionNames: room.deductionNames } : {}),
    // Geschoss kommt aus der CAD und gilt als gesetzt; Flächenart und Faktor bestätigt der Nutzer (E2).
    ...(room.cad ? { cad: room.cad, confirmed: { floor: room.floorId !== undefined } } : {}),
  };
}

const sameCalc = (a: string[], b: string[]) =>
  a.length === b.length && a.every((line, i) => line.trim() === (b[i] ?? "").trim());

/**
 * Ein Raum gilt als unverändert, wenn Raumnummer, Rechenweg und Fläche gleich sind.
 * Unveränderte Räume behalten ihre komplette Zuordnung, geänderte/neue müssen neu bestätigt werden.
 */
export function mergeRooms(old: RoomItem[], parsed: ParsedRoom[], defaultFloor: string) {
  const byNumber = new Map<string, RoomItem>();
  old.forEach((room) => byNumber.set(room.number.trim(), room));
  const kept: string[] = [];
  const changed: string[] = [];
  const added: string[] = [];
  const rooms = parsed.map((p, index) => {
    const prev = byNumber.get(p.number.trim());
    if (prev) byNumber.delete(p.number.trim());
    if (
      prev &&
      sameCalc(prev.calculationLines, p.calculationLines) &&
      Math.abs(prev.rawArea - p.rawArea) < 0.00005
    ) {
      kept.push(prev.id);
      return {
        ...prev,
        name: p.name,
        ...(p.cad ? { cad: p.cad } : {}),
        ...(p.measureDigits ? { measureDigits: p.measureDigits } : {}),
      };
    }
    const fresh = newRoom(p, index, prev?.floorId ?? defaultFloor);
    (prev ? changed : added).push(fresh.id);
    return fresh;
  });
  const removed = Array.from(byNumber.values()).map((r) => `${r.number} ${r.name}`.trim());
  return { rooms, kept, changed, added, removed };
}

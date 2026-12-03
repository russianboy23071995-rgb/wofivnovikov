/** Automatischer Seitenumbruch für A4-Dokumente (Vorschau und Druck/PDF).
 *  Inhalte werden als Blöcke übergeben (Absätze oder Tabellenzeilen-Gruppen), unsichtbar gemessen
 *  und dann so auf Seiten verteilt, dass nichts in Fuß- oder Kopfzeile ragt.
 *  Tabellen werden auf jeder Folgeseite mit ihrem Tabellenkopf fortgesetzt. */
import { Fragment, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

export interface DocBlock {
  key: string;
  /** Inhalt; bei Tabellenblöcken eine oder mehrere <tr>. */
  node: ReactNode;
  /** Tabellen-Schlüssel: aufeinanderfolgende Blöcke derselben Tabelle bilden eine Tabelle. */
  table?: string;
  /** Block beginnt immer auf einer neuen Seite. */
  breakBefore?: boolean;
  /** Block bleibt mit dem folgenden Block auf derselben Seite (z. B. Überschriften). */
  keepWithNext?: boolean;
}

export interface DocTable {
  className?: string;
  colgroup?: ReactNode;
  head?: ReactNode;
}

interface Props {
  blocks: DocBlock[];
  tables?: Record<string, DocTable>;
  /** Rahmen einer Seite. Der Seiteninhalt muss in einem Element mit `data-page-body` stehen. */
  renderPage: (body: ReactNode, pageIndex: number, pageCount: number) => ReactNode;
}

/** Sicherheitsabstand (px) – deckt Rundung und den etwas kürzeren Druckbereich ab. */
const SAFETY = 10;

const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

function renderBody(blocks: DocBlock[], tables: Record<string, DocTable>, measure: boolean): ReactNode {
  const out: ReactNode[] = [];
  let i = 0;
  while (i < blocks.length) {
    const b = blocks[i]!;
    if (b.table) {
      const group: DocBlock[] = [];
      while (i < blocks.length && blocks[i]!.table === b.table) group.push(blocks[i++]!);
      const def = tables[b.table] ?? {};
      out.push(
        <table key={`t-${group[0]!.key}`} className={def.className} data-table-start={measure ? group[0]!.key : undefined}>
          {def.colgroup}
          {def.head ? <thead>{def.head}</thead> : null}
          {group.map((g) => (
            <tbody key={g.key} data-block={measure ? g.key : undefined}>
              {g.node}
            </tbody>
          ))}
        </table>,
      );
      continue;
    }
    out.push(
      <div key={b.key} className="doc-flow" data-block={measure ? b.key : undefined}>
        {b.node}
      </div>,
    );
    i += 1;
  }
  return out;
}

interface Metrics {
  firstBody: number;
  otherBody: number;
  /** Höhe je Block inkl. Abstand bis zum nächsten Block. */
  height: Record<string, number>;
  /** Zusätzliche Höhe, wenn der Block eine Seite (oder Tabellenfortsetzung) beginnt. */
  head: Record<string, number>;
  marginTop: Record<string, number>;
}

function paginate(blocks: DocBlock[], m: Metrics): DocBlock[][] {
  const pages: DocBlock[][] = [[]];
  let used = 0;
  const capacity = () => (pages.length === 1 ? m.firstBody : m.otherBody) - SAFETY;
  const cost = (b: DocBlock, idxOnPage: number, prev: DocBlock | undefined) => {
    let h = m.height[b.key] ?? 0;
    const startsSegment = b.table && (idxOnPage === 0 || prev?.table !== b.table);
    if (startsSegment) h += m.head[b.key] ?? 0;
    if (idxOnPage === 0) h += m.marginTop[b.key] ?? 0;
    return h;
  };

  let i = 0;
  while (i < blocks.length) {
    // Gruppe aus keepWithNext-Ketten bilden
    let j = i;
    while (j < blocks.length - 1 && blocks[j]!.keepWithNext) j++;
    const group = blocks.slice(i, j + 1);
    const page = pages[pages.length - 1]!;

    if (group[0]!.breakBefore && page.length > 0) {
      pages.push([]);
      used = 0;
      continue;
    }
    const groupCost = (onPage: DocBlock[]) =>
      group.reduce((sum, b, k) => sum + cost(b, onPage.length + k, k === 0 ? onPage[onPage.length - 1] : group[k - 1]), 0);

    if (used + groupCost(page) <= capacity() || page.length === 0) {
      if (page.length === 0 && groupCost(page) > capacity() && group.length > 1) {
        // Gruppe passt auf keine Seite: blockweise verteilen
        for (const b of group) {
          const cur = pages[pages.length - 1]!;
          const c = cost(b, cur.length, cur[cur.length - 1]);
          if (used + c > capacity() && cur.length > 0) {
            pages.push([b]);
            used = cost(b, 0, undefined);
          } else {
            cur.push(b);
            used += c;
          }
        }
      } else {
        used += groupCost(page);
        page.push(...group);
      }
      i = j + 1;
    } else {
      pages.push([]);
      used = 0;
    }
  }
  return pages.filter((p, idx) => p.length > 0 || idx === 0);
}

function sameMetrics(a: Metrics | null, b: Metrics) {
  return a !== null && JSON.stringify(a) === JSON.stringify(b);
}

export function Paginated({ blocks, tables = {}, renderPage }: Props) {
  const [mounted, setMounted] = useState(false);
  const [metrics, setMetrics] = useState<Metrics | null>(null);
  const [fontsTick, setFontsTick] = useState(0);
  const measureRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMounted(true);
    if (typeof document !== "undefined" && document.fonts?.ready) {
      void document.fonts.ready.then(() => setFontsTick((t) => t + 1));
    }
  }, []);

  useIsoLayoutEffect(() => {
    const root = measureRef.current;
    if (!root) return;
    const bodies = root.querySelectorAll<HTMLElement>("[data-page-body]");
    if (bodies.length < 3) return;
    const firstBody = bodies[0]!.clientHeight;
    const otherBody = bodies[1]!.clientHeight;
    const content = bodies[2]!;
    const origin = content.getBoundingClientRect().top;

    const starts: { key: string; top: number }[] = [];
    const head: Record<string, number> = {};
    const marginTop: Record<string, number> = {};
    let contentBottom = 0;
    content.querySelectorAll<HTMLElement>("[data-block]").forEach((el) => {
      const key = el.dataset["block"]!;
      let top = el.getBoundingClientRect().top - origin;
      const table = el.parentElement?.tagName === "TABLE" ? el.parentElement : null;
      if (table) {
        const tableRect = table.getBoundingClientRect();
        const firstBody = table.querySelector("tbody");
        const headHeight = firstBody ? firstBody.getBoundingClientRect().top - tableRect.top : 0;
        const isStart = table.dataset["tableStart"] === key;
        // Erster Block trägt den Tabellenkopf bereits in seiner Höhe, Folgeblöcke brauchen ihn bei Seitenwechsel.
        head[key] = isStart ? 0 : headHeight;
        if (isStart) top = tableRect.top - origin;
        marginTop[key] = Number.parseFloat(getComputedStyle(table).marginTop) || 0;
        contentBottom = Math.max(contentBottom, tableRect.bottom - origin);
      } else {
        // .doc-flow ist flow-root: Außenabstände des Inhalts stecken bereits in der Blockhöhe
        marginTop[key] = 0;
        contentBottom = Math.max(contentBottom, el.getBoundingClientRect().bottom - origin);
      }
      starts.push({ key, top });
    });
    const height: Record<string, number> = {};
    starts.forEach((s, idx) => {
      const next = starts[idx + 1];
      height[s.key] = Math.max(0, (next ? next.top : contentBottom) - s.top);
    });
    const next: Metrics = { firstBody, otherBody, height, head, marginTop };
    if (!sameMetrics(metrics, next)) setMetrics(next);
  });

  const pages = metrics
    ? paginate(blocks, metrics)
    : blocks.reduce<DocBlock[][]>((acc, b) => {
        if (b.breakBefore && acc[acc.length - 1]!.length > 0) acc.push([]);
        acc[acc.length - 1]!.push(b);
        return acc;
      }, [[]]);

  const measurer =
    mounted && typeof document !== "undefined"
      ? createPortal(
          <div ref={measureRef} className="doc-root doc-measure no-print" aria-hidden data-fonts={fontsTick}>
            {renderPage(<div />, 0, 2)}
            {renderPage(<div />, 1, 2)}
            {renderPage(renderBody(blocks, tables, true), 0, 1)}
          </div>,
          document.body,
        )
      : null;

  return (
    <>
      {pages.map((pageBlocks, idx) => (
        <Fragment key={idx}>{renderPage(renderBody(pageBlocks, tables, false), idx, pages.length)}</Fragment>
      ))}
      {measurer}
    </>
  );
}

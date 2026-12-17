"use client";

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';

const STORAGE_KEY = 'bsis_global_table_col_widths_v1';

const EXCLUDED_CONTAINER_SELECTOR = [
  '[contenteditable="true"]',
  '.ql-editor',
  '.bsis-print-doc-editor',
  '[data-no-col-resize="true"]',
].join(',');

const PRINT_SCOPE_SELECTOR = [
  '#payment-print-portal-root',
  '.receipt-a4-sheet',
  '.receipt-a4-sheets-container',
  '[data-print-grid="true"]',
  '.print-preview-stage',
  '.print-area',
  '.bsis-print-sheet',
].join(',');

type PersistedWidthsMap = Record<string, Record<string, number>>;

function readPersistedWidths(): PersistedWidthsMap {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as PersistedWidthsMap) : {};
  } catch {
    return {};
  }
}

function writePersistedWidths(map: PersistedWidthsMap): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore quota errors
  }
}

function getHeaderRows(table: HTMLTableElement): HTMLTableRowElement[] {
  if (table.tHead && table.tHead.rows.length > 0) {
    return Array.from(table.tHead.rows);
  }
  const firstRow = table.rows[0];
  if (firstRow && firstRow.querySelectorAll('th').length >= 2) {
    return [firstRow];
  }
  return [];
}

function getLeafHeaderCells(row: HTMLTableRowElement): HTMLTableCellElement[] {
  return Array.from(row.cells).filter(
    (cell): cell is HTMLTableCellElement =>
      cell.tagName === 'TH' && (cell.colSpan || 1) === 1
  );
}

function getTableSignature(table: HTMLTableElement, pathname: string): string {
  const explicit = table.getAttribute('data-resize-key') || table.id;
  if (explicit) return `${pathname}::${explicit}`;
  const headerRows = getHeaderRows(table);
  const lastRow = headerRows[headerRows.length - 1];
  if (!lastRow) return '';
  const labels = Array.from(lastRow.cells)
    .slice(0, 6)
    .map((c) => (c.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 18))
    .join('|');
  return `${pathname}::cols_${lastRow.cells.length}::${labels}`;
}

function getMatchingColElement(
  table: HTMLTableElement,
  colIndex: number
): HTMLTableColElement | null {
  const colgroup = table.querySelector(':scope > colgroup');
  if (!colgroup) return null;
  const cols = Array.from(colgroup.querySelectorAll<HTMLTableColElement>('col'));
  let cursor = 0;
  for (const col of cols) {
    const span = Math.max(1, col.span || 1);
    if (colIndex >= cursor && colIndex < cursor + span) {
      return span === 1 ? col : null;
    }
    cursor += span;
  }
  return null;
}

function applyColumnWidth(
  table: HTMLTableElement,
  th: HTMLTableCellElement,
  colIndex: number,
  widthPx: number,
  lockMax: boolean
): void {
  const px = `${Math.round(widthPx)}px`;
  th.style.width = px;
  th.style.minWidth = px;
  if (lockMax) {
    th.style.maxWidth = px;
  } else {
    th.style.removeProperty('max-width');
  }
  th.dataset.bsisResizedWidth = String(Math.round(widthPx));

  const colEl = getMatchingColElement(table, colIndex);
  if (colEl) {
    colEl.style.width = px;
  }
}

function clearColumnWidth(
  table: HTMLTableElement,
  th: HTMLTableCellElement,
  colIndex: number
): void {
  th.style.removeProperty('width');
  th.style.removeProperty('min-width');
  th.style.removeProperty('max-width');
  delete th.dataset.bsisResizedWidth;
  const colEl = getMatchingColElement(table, colIndex);
  if (colEl) {
    colEl.style.removeProperty('width');
  }
}

function getLogicalColIndex(row: HTMLTableRowElement, targetTh: HTMLTableCellElement): number {
  let idx = 0;
  for (const cell of Array.from(row.cells)) {
    if (cell === targetTh) return idx;
    idx += Math.max(1, cell.colSpan || 1);
  }
  return -1;
}

function findSiblingPrintTables(table: HTMLTableElement, colCount: number): HTMLTableElement[] {
  const container = table.closest(
    '#payment-print-portal-root, .receipt-a4-sheets-container, .print-preview-stage, .print-area'
  );
  if (!container) return [table];
  const allTables = Array.from(container.querySelectorAll<HTMLTableElement>('table'));
  return allTables.filter((t) => {
    const rows = getHeaderRows(t);
    const last = rows[rows.length - 1];
    return Boolean(last && last.cells.length === colCount);
  });
}

/**
 * Universally attaches Google Sheets / Excel-style column width resize handles
 * to every `<table>` across the entire app — including all Dashboard pages and
 * all Print Modals/Portals (handles CSS-scaled A4 previews 1:1 and hides handles
 * automatically when printing or exporting PDF/PNG).
 */
export default function GlobalTableColumnResizer() {
  const pathname = usePathname();

  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;

    let rafId: number | null = null;
    const persisted = readPersistedWidths();

    const enhanceAllTables = () => {
      rafId = null;
      const tables = document.body.querySelectorAll<HTMLTableElement>('table');

      tables.forEach((table) => {
        if (!table.isConnected) return;
        if (table.closest(EXCLUDED_CONTAINER_SELECTOR)) return;

        const headerRows = getHeaderRows(table);
        if (headerRows.length === 0) return;

        const isPrintTable = Boolean(table.closest(PRINT_SCOPE_SELECTOR));
        const sig = !isPrintTable ? getTableSignature(table, pathname) : '';
        const savedForTable = sig ? persisted[sig] : undefined;

        headerRows.forEach((row) => {
          const leafThs = getLeafHeaderCells(row);
          if (leafThs.length < 2) return;

          leafThs.forEach((th) => {
            // Do not double-inject if Payments' dedicated sticky column resizer or our handle already exists
            if (
              th.querySelector(':scope > .pay-col-resize-handle') ||
              th.querySelector(':scope > .bsis-col-resize-handle')
            ) {
              return;
            }

            const cs = window.getComputedStyle(th);
            if (cs.position === 'static') {
              th.classList.add('bsis-resizable-th');
            }

            const handle = document.createElement('span');
            handle.className = 'bsis-col-resize-handle no-print';
            handle.setAttribute('data-bsis-col-resize', '1');
            handle.setAttribute(
              'title',
              'អូសដើម្បីប្ដូរទទឹងជួរឈរ (ចុច ២ ដង ដើម្បីកំណត់លំនាំដើម)'
            );
            th.appendChild(handle);

            // Restore persisted width for dashboard tables (once per mount)
            if (savedForTable && !th.dataset.bsisRestored) {
              const colIdx = getLogicalColIndex(row, th);
              const savedW = savedForTable[String(colIdx)];
              if (typeof savedW === 'number' && Number.isFinite(savedW) && savedW >= 36) {
                applyColumnWidth(table, th, colIdx, savedW, true);
              }
              th.dataset.bsisRestored = '1';
            }
          });
        });
      });
    };

    const scheduleEnhance = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(enhanceAllTables);
    };

    enhanceAllTables();

    const mo = new MutationObserver((mutations) => {
      for (const m of mutations) {
        if (m.addedNodes.length > 0) {
          scheduleEnhance();
          return;
        }
      }
    });
    mo.observe(document.body, { childList: true, subtree: true });

    // Prevent clicks on resize handles from triggering sort/filter headers
    const onDocumentClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-bsis-col-resize="1"]')) {
        e.preventDefault();
        e.stopPropagation();
      }
    };

    // Double-click handle to reset column width back to auto/default
    const onDocumentDblClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      const handle = target?.closest('[data-bsis-col-resize="1"]') as HTMLElement | null;
      if (!handle) return;

      e.preventDefault();
      e.stopPropagation();

      const th = handle.closest('th') as HTMLTableCellElement | null;
      const row = th?.parentElement as HTMLTableRowElement | null;
      const table = th?.closest('table') as HTMLTableElement | null;
      if (!th || !row || !table) return;

      const isPrintTable = Boolean(table.closest(PRINT_SCOPE_SELECTOR));
      const colIdx = getLogicalColIndex(row, th);
      if (colIdx < 0) return;

      if (isPrintTable) {
        const siblings = findSiblingPrintTables(table, row.cells.length);
        siblings.forEach((t) => {
          const rows = getHeaderRows(t);
          const targetRow = rows[rows.length - 1];
          if (!targetRow) return;
          Array.from(targetRow.cells).forEach((cell) => {
            if (cell.tagName === 'TH') {
              clearColumnWidth(t, cell as HTMLTableCellElement, getLogicalColIndex(targetRow, cell as HTMLTableCellElement));
            }
          });
          t.style.removeProperty('table-layout');
        });
      } else {
        clearColumnWidth(table, th, colIdx);
        const sig = getTableSignature(table, pathname);
        if (sig) {
          const currentMap = readPersistedWidths();
          if (currentMap[sig]) {
            delete currentMap[sig][String(colIdx)];
            if (Object.keys(currentMap[sig]).length === 0) {
              delete currentMap[sig];
            }
            writePersistedWidths(currentMap);
          }
        }
      }
    };

    // Active drag handler
    const onDocumentPointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      const handle = target?.closest('[data-bsis-col-resize="1"]') as HTMLElement | null;
      if (!handle) return;

      const th = handle.closest('th') as HTMLTableCellElement | null;
      const row = th?.parentElement as HTMLTableRowElement | null;
      const table = th?.closest('table') as HTMLTableElement | null;
      if (!th || !row || !table) return;

      e.preventDefault();
      e.stopPropagation();

      const isPrintTable = Boolean(table.closest(PRINT_SCOPE_SELECTOR));
      const colIdx = getLogicalColIndex(row, th);
      if (colIdx < 0) return;

      const thRect = th.getBoundingClientRect();
      const scaleX = th.offsetWidth > 0 ? thRect.width / th.offsetWidth : 1;
      const startClientX = e.clientX;
      const startWidth = th.offsetWidth || thRect.width;
      const startTableWidth = table.offsetWidth;

      // For Print Modal tables, keep table strictly inside A4 page by pairing with adjacent column
      const rowCells = Array.from(row.cells).filter(
        (c): c is HTMLTableCellElement => c.tagName === 'TH' && (c.colSpan || 1) === 1
      );
      const cellPosInRow = rowCells.indexOf(th);
      const neighborTh =
        isPrintTable && rowCells.length >= 2
          ? rowCells[cellPosInRow + 1] || rowCells[cellPosInRow - 1] || null
          : null;
      const neighborColIdx = neighborTh ? getLogicalColIndex(row, neighborTh) : -1;
      const startNeighborWidth = neighborTh ? neighborTh.offsetWidth : 0;
      const isRightNeighbor =
        neighborTh !== null && rowCells[cellPosInRow + 1] === neighborTh;

      const siblingPrintTables = isPrintTable
        ? findSiblingPrintTables(table, row.cells.length)
        : [table];

      // Snapshot widths on print tables before dragging so sibling columns never jump
      if (isPrintTable) {
        const snapshotWidths = rowCells.map((c) => ({
          idx: getLogicalColIndex(row, c),
          w: c.offsetWidth,
        }));
        siblingPrintTables.forEach((t) => {
          const rows = getHeaderRows(t);
          const lastRow = rows[rows.length - 1];
          if (!lastRow) return;
          const tCells = getLeafHeaderCells(lastRow);
          snapshotWidths.forEach(({ idx, w }, i) => {
            const c = tCells[i];
            if (c && w > 0) {
              applyColumnWidth(t, c, idx, w, true);
            }
          });
          t.style.tableLayout = 'fixed';
        });
      }

      handle.classList.add('is-dragging');
      document.body.style.cursor = 'col-resize';
      document.body.style.userSelect = 'none';

      // Create visual drag guide line + width badge
      const tableRect = table.getBoundingClientRect();
      const guide = document.createElement('div');
      guide.className = 'bsis-col-resize-guide no-print';
      guide.style.top = `${Math.max(0, tableRect.top)}px`;
      guide.style.height = `${Math.min(window.innerHeight - Math.max(0, tableRect.top), tableRect.height)}px`;
      guide.style.left = `${thRect.right}px`;

      const badge = document.createElement('span');
      badge.className = 'bsis-col-resize-badge';
      badge.textContent = `${Math.round(startWidth)}px`;
      guide.appendChild(badge);
      document.body.appendChild(guide);

      let latestWidth = startWidth;

      const onPointerMove = (moveEv: PointerEvent) => {
        const rawDelta = (moveEv.clientX - startClientX) / (scaleX || 1);

        if (isPrintTable && neighborTh && neighborColIdx >= 0) {
          const minCol = 20;
          const totalPair = startWidth + startNeighborWidth;
          const signedDelta = isRightNeighbor ? rawDelta : -rawDelta;
          const nextW = Math.max(minCol, Math.min(totalPair - minCol, Math.round(startWidth + signedDelta)));
          const nextNeighborW = Math.max(minCol, Math.round(totalPair - nextW));
          latestWidth = nextW;

          siblingPrintTables.forEach((t) => {
            const rows = getHeaderRows(t);
            const lastRow = rows[rows.length - 1];
            if (!lastRow) return;
            const tCells = getLeafHeaderCells(lastRow);
            const targetCell = tCells[cellPosInRow];
            const sibCell = isRightNeighbor
              ? tCells[cellPosInRow + 1]
              : tCells[cellPosInRow - 1];
            if (targetCell) applyColumnWidth(t, targetCell, colIdx, nextW, true);
            if (sibCell) applyColumnWidth(t, sibCell, neighborColIdx, nextNeighborW, true);
          });

          const updatedRect = th.getBoundingClientRect();
          guide.style.left = `${updatedRect.right}px`;
          badge.textContent = `${nextW}px`;
        } else {
          const minCol = 44;
          const maxCol = 640;
          const nextW = Math.max(minCol, Math.min(maxCol, Math.round(startWidth + rawDelta)));
          const appliedDelta = nextW - startWidth;
          latestWidth = nextW;

          applyColumnWidth(table, th, colIdx, nextW, true);

          if (startTableWidth > 0) {
            const nextTableW = Math.max(300, Math.round(startTableWidth + appliedDelta));
            table.style.minWidth = `${nextTableW}px`;
          }

          const updatedRect = th.getBoundingClientRect();
          guide.style.left = `${updatedRect.right}px`;
          badge.textContent = `${nextW}px`;
        }
      };

      const cleanup = () => {
        handle.classList.remove('is-dragging');
        document.body.style.cursor = '';
        document.body.style.userSelect = '';
        guide.remove();
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointerup', cleanup);
        window.removeEventListener('pointercancel', cleanup);

        // Save persisted width for dashboard tables
        if (!isPrintTable && Math.abs(latestWidth - startWidth) >= 2) {
          const sig = getTableSignature(table, pathname);
          if (sig) {
            const currentMap = readPersistedWidths();
            if (!currentMap[sig]) currentMap[sig] = {};
            currentMap[sig][String(colIdx)] = Math.round(latestWidth);
            writePersistedWidths(currentMap);
          }
        }
      };

      window.addEventListener('pointermove', onPointerMove);
      window.addEventListener('pointerup', cleanup);
      window.addEventListener('pointercancel', cleanup);
    };

    document.addEventListener('click', onDocumentClick, true);
    document.addEventListener('dblclick', onDocumentDblClick, true);
    document.addEventListener('pointerdown', onDocumentPointerDown, true);

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      mo.disconnect();
      document.removeEventListener('click', onDocumentClick, true);
      document.removeEventListener('dblclick', onDocumentDblClick, true);
      document.removeEventListener('pointerdown', onDocumentPointerDown, true);
    };
  }, [pathname]);

  return null;
}

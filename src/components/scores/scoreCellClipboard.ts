export interface ScoreCellRange {
  groupKey: string;
  startRow: number;
  startCol: number;
  endRow: number;
  endCol: number;
}

export interface ScoreCellBounds {
  groupKey: string;
  r1: number;
  r2: number;
  c1: number;
  c2: number;
}

export function normalizeScoreCellRange(rng: ScoreCellRange): ScoreCellBounds {
  return {
    groupKey: rng.groupKey,
    r1: Math.min(rng.startRow, rng.endRow),
    r2: Math.max(rng.startRow, rng.endRow),
    c1: Math.min(rng.startCol, rng.endCol),
    c2: Math.max(rng.startCol, rng.endCol),
  };
}

/**
 * Converts Khmer numerals (០-៩) to ASCII (0-9) and strips commas/spaces
 * so numbers copied from Telegram, Word, or Khmer spreadsheets paste cleanly.
 */
export function normalizeNumericPasteToken(raw: string): string {
  const converted = String(raw ?? '')
    .trim()
    .replace(/[\u17E0-\u17E9]/g, (ch) => String(ch.charCodeAt(0) - 0x17e0));
  return converted.replace(/[,\s]/g, '');
}

export function parseScoreClipboardMatrix(text: string): string[][] {
  const cleaned = String(text ?? '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const lines = cleaned.split('\n');
  // Drop trailing empty lines often appended by mobile/spreadsheet copy
  while (lines.length > 1 && lines[lines.length - 1] === '') {
    lines.pop();
  }
  return lines.map((line) => line.split('\t').map((cell) => cell.trim()));
}

export function serializeScoreMatrixToTsv(matrix: string[][]): string {
  return matrix.map((row) => row.join('\t')).join('\n');
}

/**
 * Resolves destination bounds for pasting a source matrix.
 * When pasting a multi-cell block into a single 1x1 cell, expands automatically from (r1, c1).
 */
export function computeTargetPasteBounds(
  matrix: string[][],
  target: ScoreCellRange,
  maxRows: number,
  maxCols: number
): ScoreCellBounds {
  const { groupKey, r1, r2, c1, c2 } = normalizeScoreCellRange(target);
  const clampedR1 = Math.max(0, Math.min(Math.max(0, maxRows - 1), r1));
  const clampedC1 = Math.max(0, Math.min(Math.max(0, maxCols - 1), c1));
  const srcRows = matrix.length;
  const srcCols = matrix[0]?.length || 0;
  const selRows = r2 - r1 + 1;
  const selCols = c2 - c1 + 1;

  const isSingleTargetWithMultiSrc =
    selRows === 1 && selCols === 1 && (srcRows > 1 || srcCols > 1);

  const destR2 = isSingleTargetWithMultiSrc
    ? Math.min(Math.max(0, maxRows - 1), clampedR1 + srcRows - 1)
    : Math.min(Math.max(0, maxRows - 1), r2);
  const destC2 = isSingleTargetWithMultiSrc
    ? Math.min(Math.max(0, maxCols - 1), clampedC1 + srcCols - 1)
    : Math.min(Math.max(0, maxCols - 1), c2);

  return {
    groupKey,
    r1: clampedR1,
    r2: Math.max(clampedR1, destR2),
    c1: clampedC1,
    c2: Math.max(clampedC1, destC2),
  };
}

export function extendRangeToColumn(
  sel: ScoreCellRange,
  totalRows: number,
  fromCurrentDown = false
): ScoreCellRange {
  const { groupKey, r1, c1, c2 } = normalizeScoreCellRange(sel);
  const lastRow = Math.max(0, totalRows - 1);
  return {
    groupKey,
    startRow: fromCurrentDown ? Math.min(r1, lastRow) : 0,
    endRow: lastRow,
    startCol: c1,
    endCol: c2,
  };
}

export function extendRangeToRow(sel: ScoreCellRange, totalCols: number): ScoreCellRange {
  const { groupKey, r1, r2 } = normalizeScoreCellRange(sel);
  const lastCol = Math.max(0, totalCols - 1);
  return {
    groupKey,
    startRow: r1,
    endRow: r2,
    startCol: 0,
    endCol: lastCol,
  };
}

export function shouldShowScoreClipboardBar(params: {
  isCompactViewport: boolean;
  mobileBarOpen: boolean;
  touchSelectMode: boolean;
  tapExtendPending: boolean;
  selCellsTotal: number;
  hasCopiedMatrix: boolean;
  hasToast: boolean;
  hasUndo: boolean;
}): boolean {
  if (params.isCompactViewport) {
    return Boolean(params.mobileBarOpen || params.touchSelectMode || params.tapExtendPending);
  }
  return Boolean(
    params.selCellsTotal > 1 ||
      params.hasCopiedMatrix ||
      params.hasToast ||
      params.hasUndo ||
      params.touchSelectMode ||
      params.tapExtendPending ||
      params.mobileBarOpen
  );
}

/**
 * Copies plain text to system clipboard using Async Clipboard API with a hidden textarea
 * `execCommand('copy')` fallback so non-HTTPS LAN / mobile browsers still copy cleanly.
 */
export async function copyTextWithFallback(text: string): Promise<boolean> {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to execCommand fallback
  }

  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '0';
    ta.style.left = '-9999px';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    ta.setSelectionRange(0, text.length);
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return Boolean(ok);
  } catch {
    return false;
  }
}

/**
 * Safely reads text from system clipboard; returns `{ ok: false, text: '' }`
 * when permission is denied or Clipboard API is unavailable (e.g. HTTP LAN).
 */
export async function readClipboardTextSafe(): Promise<{ ok: boolean; text: string }> {
  if (typeof navigator === 'undefined' || !navigator.clipboard?.readText) {
    return { ok: false, text: '' };
  }
  try {
    const text = await navigator.clipboard.readText();
    return { ok: true, text: String(text ?? '') };
  } catch {
    return { ok: false, text: '' };
  }
}

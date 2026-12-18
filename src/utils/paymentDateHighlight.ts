import {
  DEFAULT_UPCOMING_PAYMENT_DAYS,
  formatDMYSlash,
  parseLocalDate,
} from './paymentBilling';

export type PaymentDateTone =
  | 'overdue'
  | 'due'
  | 'upcoming'
  | 'paid'
  | 'printed'
  | 'neutral';

export interface HighlightedDateParts {
  day: string;
  rest: string;
  full: string;
}

export const PAYMENTS_TABLE_SIG_PREFIX = '/dashboard/payments::payments_';

/**
 * Splits a date string into a prominent Day segment ("18") and trailing Month/Year ("/12/2026").
 * Accepts ISO strings (`YYYY-MM-DD`), slash dates (`DD/MM/YYYY`), or Date objects via `formatDMYSlash`.
 */
export function splitDateForHighlight(
  dateInput?: string | Date | null
): HighlightedDateParts | null {
  const formatted = formatDMYSlash(dateInput).trim();
  if (!formatted) return null;
  const match = formatted.match(/^(\d{1,2})([/\-.]\d{1,2}[/\-.]\d{2,4})$/);
  if (!match) return null;
  return {
    day: match[1],
    rest: match[2],
    full: formatted,
  };
}

/**
 * Computes visual urgency tone for a date relative to today's local midnight
 * (or supplied referenceDate for deterministic testing).
 */
export function getPaymentDateTone(
  dateInput?: string | Date | null,
  options?: {
    upcomingWindowDays?: number;
    futureTone?: 'paid' | 'neutral';
    referenceDate?: Date;
  }
): PaymentDateTone {
  const parsed =
    dateInput instanceof Date
      ? Number.isNaN(dateInput.getTime())
        ? null
        : dateInput
      : parseLocalDate(dateInput);
  if (!parsed) return 'neutral';

  const ref = options?.referenceDate ? new Date(options.referenceDate) : new Date();
  ref.setHours(0, 0, 0, 0);

  const target = new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate());
  const diffDays = Math.round((target.getTime() - ref.getTime()) / 86_400_000);
  const windowDays =
    typeof options?.upcomingWindowDays === 'number' && options.upcomingWindowDays >= 0
      ? options.upcomingWindowDays
      : DEFAULT_UPCOMING_PAYMENT_DAYS;

  if (diffDays < 0) return 'overdue';
  if (diffDays === 0) return 'due';
  if (diffDays <= windowDays) return 'upcoming';
  return options?.futureTone ?? 'paid';
}

export type TableWidthsRecord = Record<string, Record<string, number>>;

/**
 * Filters a global column-width map down to valid numeric entries for Payments tables
 * (`.../payments_...`) plus optional tab names if present.
 */
export function sanitizePaymentsTableWidths(raw: unknown): TableWidthsRecord {
  if (!raw || typeof raw !== 'object') return {};
  const result: TableWidthsRecord = {};
  for (const [sig, cols] of Object.entries(raw as Record<string, unknown>)) {
    if (!sig.startsWith(PAYMENTS_TABLE_SIG_PREFIX)) continue;
    if (!cols || typeof cols !== 'object') continue;
    const cleanCols: Record<string, number> = {};
    for (const [colKey, val] of Object.entries(cols as Record<string, unknown>)) {
      if (typeof val === 'number' && Number.isFinite(val) && val >= 36) {
        cleanCols[colKey] = Math.round(val);
      }
    }
    const nonMetaKeys = Object.keys(cleanCols).filter((k) => k !== '__tableMinWidth');
    if (nonMetaKeys.length > 0) {
      result[sig] = cleanCols;
    }
  }
  return result;
}

/**
 * Merges Firestore-persisted Payments table column widths with localStorage's full map
 * without losing other dashboard pages' widths.
 */
export function mergePaymentsTableWidths(
  fullLocalMap: TableWidthsRecord,
  remotePaymentsMap: TableWidthsRecord,
  preferRemote = true
): TableWidthsRecord {
  const next: TableWidthsRecord = { ...fullLocalMap };
  const cleanRemote = sanitizePaymentsTableWidths(remotePaymentsMap);
  if (preferRemote) {
    for (const key of Object.keys(next)) {
      if (key.startsWith(PAYMENTS_TABLE_SIG_PREFIX)) {
        delete next[key];
      }
    }
    for (const [sig, cols] of Object.entries(cleanRemote)) {
      next[sig] = { ...cols };
    }
  } else {
    for (const [sig, cols] of Object.entries(cleanRemote)) {
      if (!next[sig]) {
        next[sig] = { ...cols };
      }
    }
  }
  return next;
}

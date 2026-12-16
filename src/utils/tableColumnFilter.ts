import type { SortRule } from '@/components/MultiSortDropdown';
import { compareMultiSortValues } from '@/utils/multiSort';

export type ColumnFiltersMap = Record<string, string[]>;

export const EMPTY_FILTER_TOKEN = '__EMPTY__';

export interface ColumnFilterOption {
  value: string;
  label: string;
  count: number;
}

export function normalizeColumnFilterValue(raw: unknown): string {
  if (raw === null || raw === undefined) return EMPTY_FILTER_TOKEN;
  const str = String(raw).trim();
  if (!str || str === '-' || str === '—') return EMPTY_FILTER_TOKEN;
  return str;
}

export function formatColumnFilterLabel(value: string): string {
  return value === EMPTY_FILTER_TOKEN ? '(ទទេ)' : value;
}

function toNormalizedValues(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    if (raw.length === 0) return [EMPTY_FILTER_TOKEN];
    const set = new Set<string>();
    for (const item of raw) {
      set.add(normalizeColumnFilterValue(item));
    }
    return Array.from(set);
  }
  return [normalizeColumnFilterValue(raw)];
}

export function extractColumnFilterOptions<T>(
  rows: readonly T[],
  getValue: (row: T) => unknown
): ColumnFilterOption[] {
  const counts = new Map<string, number>();
  for (const row of rows) {
    const vals = toNormalizedValues(getValue(row));
    for (const v of vals) {
      counts.set(v, (counts.get(v) || 0) + 1);
    }
  }

  return Array.from(counts.entries())
    .map(([value, count]) => ({
      value,
      label: formatColumnFilterLabel(value),
      count,
    }))
    .sort((a, b) => {
      if (a.value === EMPTY_FILTER_TOKEN && b.value !== EMPTY_FILTER_TOKEN) return 1;
      if (b.value === EMPTY_FILTER_TOKEN && a.value !== EMPTY_FILTER_TOKEN) return -1;
      return a.label.localeCompare(b.label, 'km', { numeric: true });
    });
}

/**
 * Extracts filter options for a specific column using all rows filtered by OTHER columns
 * (Excel-style cascading filter options so users still see all options in the column they are editing).
 */
export function extractCascadingColumnOptions<T>(
  baseRows: readonly T[],
  filters: ColumnFiltersMap,
  targetKey: string,
  extractors: Record<string, (row: T) => unknown>
): ColumnFilterOption[] {
  const targetExtractor = extractors[targetKey];
  if (!targetExtractor) return [];

  const otherEntries = Object.entries(filters).filter(
    ([k, vals]) => k !== targetKey && Array.isArray(vals) && vals.length > 0 && extractors[k]
  );

  const relevantRows =
    otherEntries.length === 0
      ? baseRows
      : baseRows.filter((row) =>
          otherEntries.every(([k, allowed]) => {
            const allowedSet = new Set(allowed);
            const vals = toNormalizedValues(extractors[k](row));
            return vals.some((v) => allowedSet.has(v));
          })
        );

  return extractColumnFilterOptions(relevantRows, targetExtractor);
}

export function applyColumnFilters<T>(
  rows: readonly T[],
  filters: ColumnFiltersMap,
  extractors: Record<string, (row: T) => unknown>
): T[] {
  const activeEntries = Object.entries(filters).filter(
    ([k, vals]) => Array.isArray(vals) && vals.length > 0 && typeof extractors[k] === 'function'
  );
  if (activeEntries.length === 0) return rows as T[];

  const activeSets = activeEntries.map(([k, vals]) => ({
    key: k,
    extractor: extractors[k],
    allowed: new Set(vals),
  }));

  return rows.filter((row) =>
    activeSets.every(({ extractor, allowed }) => {
      const vals = toNormalizedValues(extractor(row));
      return vals.some((v) => allowed.has(v));
    })
  );
}

export function setColumnFilterValues(
  prev: ColumnFiltersMap,
  columnKey: string,
  values: string[]
): ColumnFiltersMap {
  if (!values || values.length === 0) {
    if (!(columnKey in prev)) return prev;
    const next = { ...prev };
    delete next[columnKey];
    return next;
  }
  return {
    ...prev,
    [columnKey]: values,
  };
}

export function countActiveColumnFilters(filters: ColumnFiltersMap): number {
  let count = 0;
  for (const vals of Object.values(filters)) {
    if (Array.isArray(vals) && vals.length > 0) count += 1;
  }
  return count;
}

export function promoteSortRule(
  rules: SortRule[],
  field: string,
  order: 'asc' | 'desc' | null
): SortRule[] {
  const rest = rules.filter((r) => r.field !== field);
  if (order === null) return rest;
  return [{ field, order }, ...rest];
}

export function getSortRuleMeta(
  rules: SortRule[] | undefined,
  field: string | undefined
): { order: 'asc' | 'desc'; priority: number } | null {
  if (!rules || !field) return null;
  const idx = rules.findIndex((r) => r.field === field);
  if (idx < 0) return null;
  return { order: rules[idx].order, priority: idx + 1 };
}

export function sortRowsByRules<T>(
  rows: readonly T[],
  rules: SortRule[],
  getValue: (row: T, field: string) => unknown
): T[] {
  if (!rules || rules.length === 0) return rows as T[];
  return [...rows].sort((a, b) => {
    for (const rule of rules) {
      const cmp = compareMultiSortValues(getValue(a, rule.field), getValue(b, rule.field));
      if (cmp !== 0) return rule.order === 'asc' ? cmp : -cmp;
    }
    return 0;
  });
}

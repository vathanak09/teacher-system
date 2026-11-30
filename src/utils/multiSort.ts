"use client";

import { useCallback, useEffect, useRef, useState } from 'react';
import type { SortRule } from '@/components/MultiSortDropdown';

function sanitizeSortRules(
  raw: unknown,
  validFields: Set<string>
): SortRule[] | null {
  if (!Array.isArray(raw)) return null;
  const seen = new Set<string>();
  const cleaned: SortRule[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const field = String((item as any).field || '').trim();
    const order = (item as any).order === 'desc' ? 'desc' : 'asc';
    if (!field || !validFields.has(field) || seen.has(field)) continue;
    seen.add(field);
    cleaned.push({ field, order });
  }
  return cleaned;
}

/**
 * Persists MultiSortDropdown rules in localStorage so each page remembers the
 * user's last selected checkboxes, priority order, and asc/desc sort direction.
 */
export function usePersistedSortRules(
  storageKey: string,
  validFieldList: readonly string[],
  defaultRules: SortRule[],
  migrateLegacy?: () => SortRule[] | null
): [SortRule[], (next: SortRule[] | ((prev: SortRule[]) => SortRule[])) => void] {
  const [rules, setRulesState] = useState<SortRule[]>(defaultRules);
  const validKey = validFieldList.join('|');
  const hydratedKeyRef = useRef<string>('');

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (hydratedKeyRef.current === storageKey) return;
    hydratedKeyRef.current = storageKey;

    const validSet = new Set(validKey.split('|').filter(Boolean));
    try {
      const raw = window.localStorage.getItem(storageKey);
      if (raw !== null) {
        const parsed = JSON.parse(raw);
        const sanitized = sanitizeSortRules(parsed, validSet);
        if (sanitized !== null) {
          setRulesState(sanitized);
          return;
        }
      }
      if (migrateLegacy) {
        const legacy = migrateLegacy();
        if (legacy) {
          const sanitizedLegacy = sanitizeSortRules(legacy, validSet);
          if (sanitizedLegacy !== null) {
            setRulesState(sanitizedLegacy);
            window.localStorage.setItem(storageKey, JSON.stringify(sanitizedLegacy));
            return;
          }
        }
      }
    } catch {
      // Ignore malformed storage entries and keep defaults
    }
  }, [storageKey, validKey, migrateLegacy]);

  const setRules = useCallback(
    (next: SortRule[] | ((prev: SortRule[]) => SortRule[])) => {
      setRulesState((prev) => {
        const resolved = typeof next === 'function' ? next(prev) : next;
        try {
          if (typeof window !== 'undefined') {
            window.localStorage.setItem(storageKey, JSON.stringify(resolved));
          }
        } catch {
          // Ignore storage quota errors
        }
        return resolved;
      });
    },
    [storageKey]
  );

  return [rules, setRules];
}

/** Compares numbers, numeric strings, or Khmer/English strings with natural numeric ordering. */
export function compareMultiSortValues(a: unknown, b: unknown): number {
  const isEmptyA = a === undefined || a === null || a === '';
  const isEmptyB = b === undefined || b === null || b === '';
  if (isEmptyA && isEmptyB) return 0;
  if (isEmptyA) return 1;
  if (isEmptyB) return -1;

  if (typeof a === 'number' && typeof b === 'number') {
    if (Number.isNaN(a) && Number.isNaN(b)) return 0;
    if (Number.isNaN(a)) return 1;
    if (Number.isNaN(b)) return -1;
    return a - b;
  }

  const strA = String(a).trim();
  const strB = String(b).trim();
  const numA = Number(strA);
  const numB = Number(strB);
  if (strA !== '' && strB !== '' && Number.isFinite(numA) && Number.isFinite(numB)) {
    return numA - numB;
  }

  return strA.localeCompare(strB, 'km', { numeric: true });
}

export function sortListByRules<T>(
  items: T[],
  rules: SortRule[],
  getFieldValue: (item: T, field: string) => unknown,
  fallbackCompare?: (a: T, b: T) => number
): T[] {
  if (rules.length === 0 && !fallbackCompare) return [...items];
  return [...items].sort((a, b) => {
    for (const rule of rules) {
      const cmp = compareMultiSortValues(
        getFieldValue(a, rule.field),
        getFieldValue(b, rule.field)
      );
      if (cmp !== 0) {
        return rule.order === 'asc' ? cmp : -cmp;
      }
    }
    return fallbackCompare ? fallbackCompare(a, b) : 0;
  });
}

export function parseDateTimestampForSort(raw: unknown): number | string {
  const s = String(raw || '').trim();
  if (!s) return '';
  // Match DD/MM/YYYY or D/M/YYYY
  const dmy = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  if (dmy) {
    const ts = new Date(Number(dmy[3]), Number(dmy[2]) - 1, Number(dmy[1])).getTime();
    return Number.isFinite(ts) ? ts : s;
  }
  const ts = Date.parse(s);
  return Number.isFinite(ts) ? ts : s;
}

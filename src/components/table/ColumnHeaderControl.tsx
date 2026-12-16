"use client";

import React, { useCallback, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { AppIcon } from '@/components/AppIcons';
import type { SortRule } from '@/components/MultiSortDropdown';
import { usePortalMenuPosition } from '@/utils/usePortalMenuPosition';
import {
  formatColumnFilterLabel,
  getSortRuleMeta,
  promoteSortRule,
  type ColumnFilterOption,
  type ColumnFiltersMap,
} from '@/utils/tableColumnFilter';

export type ColumnSortType = 'text' | 'number' | 'date';

export interface ColumnHeaderControlProps {
  label: React.ReactNode;
  align?: 'left' | 'center' | 'right';
  sortField?: string;
  sortRules?: SortRule[];
  onSortRulesChange?: (next: SortRule[]) => void;
  sortOrder?: 'asc' | 'desc' | null;
  onSortOrderChange?: (order: 'asc' | 'desc' | null) => void;
  sortType?: ColumnSortType;
  filterOptions?: ColumnFilterOption[];
  selectedValues?: string[];
  onFilterChange?: (values: string[]) => void;
  preferAlignRight?: boolean;
}

function getSortLabels(sortType: ColumnSortType): { asc: string; desc: string } {
  if (sortType === 'number') {
    return { asc: 'តម្រៀប តូច → ធំ', desc: 'តម្រៀប ធំ → តូច' };
  }
  if (sortType === 'date') {
    return { asc: 'តម្រៀប ចាស់ → ថ្មី', desc: 'តម្រៀប ថ្មី → ចាស់' };
  }
  return { asc: 'តម្រៀប ក → អ (A–Z)', desc: 'តម្រៀប អ → ក (Z–A)' };
}

export default function ColumnHeaderControl({
  label,
  align = 'left',
  sortField,
  sortRules,
  onSortRulesChange,
  sortOrder,
  onSortOrderChange,
  sortType = 'text',
  filterOptions,
  selectedValues = [],
  onFilterChange,
  preferAlignRight = false,
}: ColumnHeaderControlProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState('');

  const handleClose = useCallback(() => {
    setIsOpen(false);
    setSearch('');
  }, []);

  const { containerRef, triggerRef, menuRef, menuStyle, maxListHeight } = usePortalMenuPosition({
    isOpen,
    onClose: handleClose,
    minWidth: 255,
    maxPreferredHeight: 380,
    preferAlignRight: preferAlignRight || align === 'right',
  });

  const canSort = Boolean((sortField && onSortRulesChange) || onSortOrderChange);
  const canFilter = Boolean(filterOptions && onFilterChange);

  const ruleMeta = useMemo(
    () => (sortField && sortRules ? getSortRuleMeta(sortRules, sortField) : null),
    [sortRules, sortField]
  );

  const activeOrder: 'asc' | 'desc' | null =
    ruleMeta?.order ?? (sortOrder === 'asc' || sortOrder === 'desc' ? sortOrder : null);
  const sortPriority = ruleMeta?.priority ?? (activeOrder ? 1 : 0);

  const activeFilterCount = selectedValues.length;
  const hasFilter = activeFilterCount > 0;
  const isHighlighted = Boolean(activeOrder) || hasFilter;

  const selectedSet = useMemo(() => new Set(selectedValues), [selectedValues]);

  const filteredOptions = useMemo(() => {
    if (!filterOptions) return [];
    const q = search.trim().toLowerCase();
    if (!q) return filterOptions;
    return filterOptions.filter((opt) => opt.label.toLowerCase().includes(q));
  }, [filterOptions, search]);

  const applySort = (nextOrder: 'asc' | 'desc' | null) => {
    if (sortField && onSortRulesChange && sortRules) {
      onSortRulesChange(promoteSortRule(sortRules, sortField, nextOrder));
    } else if (onSortOrderChange) {
      onSortOrderChange(nextOrder);
    }
    if (!canFilter) {
      handleClose();
    }
  };

  const toggleFilterValue = (val: string) => {
    if (!onFilterChange) return;
    if (selectedSet.has(val)) {
      onFilterChange(selectedValues.filter((v) => v !== val));
    } else {
      onFilterChange([...selectedValues, val]);
    }
  };

  const selectAllVisible = () => {
    if (!onFilterChange) return;
    if (!search.trim()) {
      // Selecting all options = no filter needed
      onFilterChange([]);
      return;
    }
    const merged = new Set(selectedValues);
    for (const opt of filteredOptions) merged.add(opt.value);
    onFilterChange(Array.from(merged));
  };

  const clearFilter = () => {
    if (!onFilterChange) return;
    onFilterChange([]);
  };

  const sortLabels = getSortLabels(sortType);
  const justify =
    align === 'center' ? 'center' : align === 'right' ? 'flex-end' : 'flex-start';

  const menuNode = isOpen && (
    <div
      ref={menuRef}
      onClick={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
      style={{
        ...menuStyle,
        background: 'var(--modal-bg, #ffffff)',
        borderWidth: '1px',
        borderStyle: 'solid',
        borderColor: 'var(--border-color)',
        borderRadius: '12px',
        boxShadow: '0 14px 34px rgba(15, 23, 42, 0.22)',
        padding: '0.5rem',
        display: 'flex',
        flexDirection: 'column',
        gap: '0.45rem',
        color: 'var(--text-primary)',
        fontWeight: 500,
        textAlign: 'left',
      }}
    >
      {/* Sort Actions */}
      {canSort && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.24rem' }}>
          <button
            type="button"
            onClick={() => applySort(activeOrder === 'asc' ? null : 'asc')}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '0.45rem',
              width: '100%',
              padding: '0.42rem 0.6rem',
              borderRadius: '8px',
              borderWidth: '1px',
              borderStyle: 'solid',
              borderColor: activeOrder === 'asc' ? '#2563eb' : 'transparent',
              background: activeOrder === 'asc' ? 'rgba(37, 99, 235, 0.12)' : 'transparent',
              color: activeOrder === 'asc' ? '#2563eb' : 'var(--text-primary)',
              fontSize: '0.78rem',
              fontWeight: activeOrder === 'asc' ? 800 : 600,
              cursor: 'pointer',
              textAlign: 'left',
            }}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
              <AppIcon name="arrow-up" size={14} />
              <span>{sortLabels.asc}</span>
            </span>
            {activeOrder === 'asc' && <AppIcon name="check" size={13} />}
          </button>

          <button
            type="button"
            onClick={() => applySort(activeOrder === 'desc' ? null : 'desc')}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '0.45rem',
              width: '100%',
              padding: '0.42rem 0.6rem',
              borderRadius: '8px',
              borderWidth: '1px',
              borderStyle: 'solid',
              borderColor: activeOrder === 'desc' ? '#2563eb' : 'transparent',
              background: activeOrder === 'desc' ? 'rgba(37, 99, 235, 0.12)' : 'transparent',
              color: activeOrder === 'desc' ? '#2563eb' : 'var(--text-primary)',
              fontSize: '0.78rem',
              fontWeight: activeOrder === 'desc' ? 800 : 600,
              cursor: 'pointer',
              textAlign: 'left',
            }}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
              <AppIcon name="arrow-down" size={14} />
              <span>{sortLabels.desc}</span>
            </span>
            {activeOrder === 'desc' && <AppIcon name="check" size={13} />}
          </button>

          {activeOrder && (
            <button
              type="button"
              onClick={() => applySort(null)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.35rem',
                width: '100%',
                padding: '0.32rem 0.6rem',
                borderRadius: '7px',
                border: 'none',
                background: 'transparent',
                color: 'var(--text-secondary)',
                fontSize: '0.73rem',
                fontWeight: 700,
                cursor: 'pointer',
                textAlign: 'left',
              }}
            >
              <AppIcon name="x" size={12} />
              <span>ដកការតម្រៀបជួរឈរនេះ</span>
            </button>
          )}
        </div>
      )}

      {canSort && canFilter && (
        <div
          style={{
            height: '1px',
            background: 'var(--border-color)',
            margin: '0.05rem 0',
          }}
        />
      )}

      {/* Value Filter Section */}
      {canFilter && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.38rem' }}>
          <div style={{ position: 'relative' }}>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ស្វែងរកក្នុងជួរឈរ..."
              style={{
                width: '100%',
                padding: '0.36rem 1.7rem 0.36rem 0.58rem',
                borderRadius: '8px',
                borderWidth: '1px',
                borderStyle: 'solid',
                borderColor: 'var(--border-color)',
                background: 'var(--main-bg)',
                color: 'var(--text-primary)',
                fontSize: '0.76rem',
                outline: 'none',
              }}
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                title="សម្អាត"
                style={{
                  position: 'absolute',
                  right: '0.35rem',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  border: 'none',
                  background: 'transparent',
                  color: 'var(--text-secondary)',
                  cursor: 'pointer',
                  padding: '2px',
                  display: 'inline-flex',
                }}
              >
                <AppIcon name="x" size={12} />
              </button>
            )}
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '0.4rem',
              padding: '0 0.15rem',
            }}
          >
            <button
              type="button"
              onClick={selectAllVisible}
              style={{
                border: 'none',
                background: 'transparent',
                color: '#2563eb',
                fontSize: '0.72rem',
                fontWeight: 700,
                cursor: 'pointer',
                padding: 0,
              }}
            >
              {search.trim() ? 'ជ្រើសលទ្ធផលរកឃើញ' : 'បង្ហាញទាំងអស់'}
            </button>
            {hasFilter && (
              <button
                type="button"
                onClick={clearFilter}
                style={{
                  border: 'none',
                  background: 'transparent',
                  color: '#dc2626',
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  padding: 0,
                }}
              >
                សម្អាត ({activeFilterCount})
              </button>
            )}
          </div>

          <div
            style={{
              maxHeight: `${Math.max(120, Math.min(220, maxListHeight - 150))}px`,
              overflowY: 'auto',
              display: 'flex',
              flexDirection: 'column',
              gap: '2px',
              paddingRight: '2px',
            }}
          >
            {filteredOptions.length === 0 ? (
              <div
                style={{
                  padding: '0.7rem 0.5rem',
                  textAlign: 'center',
                  fontSize: '0.74rem',
                  color: 'var(--text-secondary)',
                }}
              >
                មិនមានទិន្នន័យត្រូវគ្នាទេ
              </div>
            ) : (
              filteredOptions.map((opt) => {
                const checked = selectedSet.has(opt.value);
                return (
                  <label
                    key={opt.value}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '0.45rem',
                      padding: '0.32rem 0.45rem',
                      borderRadius: '7px',
                      background: checked ? 'rgba(16, 185, 129, 0.11)' : 'transparent',
                      cursor: 'pointer',
                      fontSize: '0.76rem',
                    }}
                  >
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.42rem',
                        minWidth: 0,
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleFilterValue(opt.value)}
                        style={{ accentColor: '#059669', flexShrink: 0, cursor: 'pointer' }}
                      />
                      <span
                        style={{
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                          fontWeight: checked ? 700 : 500,
                          color: 'var(--text-primary)',
                        }}
                        title={opt.label}
                      >
                        {opt.label}
                      </span>
                    </span>
                    <span
                      style={{
                        fontSize: '0.68rem',
                        fontWeight: 700,
                        color: 'var(--text-secondary)',
                        padding: '0.04rem 0.35rem',
                        borderRadius: '999px',
                        background: 'var(--main-bg)',
                        flexShrink: 0,
                      }}
                    >
                      {opt.count}
                    </span>
                  </label>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div
      ref={containerRef}
      style={{
        display: 'flex',
        justifyContent: justify,
        alignItems: 'center',
        width: '100%',
      }}
    >
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        title="ចុចដើម្បី Sort ឬ Filter ជួរឈរនេះ"
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '0.28rem',
          padding: '0.16rem 0.36rem',
          margin: '-0.16rem -0.36rem',
          borderRadius: '7px',
          border: 'none',
          background: hasFilter
            ? 'rgba(16, 185, 129, 0.16)'
            : activeOrder
              ? 'rgba(37, 99, 235, 0.12)'
              : isOpen
                ? 'rgba(100, 116, 139, 0.12)'
                : 'transparent',
          color: hasFilter
            ? '#059669'
            : activeOrder
              ? '#2563eb'
              : 'inherit',
          font: 'inherit',
          fontWeight: 'inherit',
          cursor: 'pointer',
          whiteSpace: 'nowrap',
          maxWidth: '100%',
        }}
      >
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{label}</span>

        {activeOrder && (
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '1px', flexShrink: 0 }}>
            <AppIcon name={activeOrder === 'asc' ? 'arrow-up' : 'arrow-down'} size={12} />
            {sortPriority > 1 && (
              <span style={{ fontSize: '0.62rem', fontWeight: 800, lineHeight: 1 }}>
                {sortPriority}
              </span>
            )}
          </span>
        )}

        {hasFilter ? (
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '2px',
              padding: '0.02rem 0.3rem',
              borderRadius: '999px',
              background: '#059669',
              color: '#ffffff',
              fontSize: '0.63rem',
              fontWeight: 800,
              lineHeight: 1.2,
              flexShrink: 0,
            }}
          >
            <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
              <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" />
            </svg>
            <span>{activeFilterCount}</span>
          </span>
        ) : (
          <svg
            width="12"
            height="12"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            style={{ opacity: isHighlighted || isOpen ? 0.85 : 0.42, flexShrink: 0 }}
          >
            {canFilter ? (
              <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" />
            ) : (
              <>
                <path d="M8 9l4-4 4 4" />
                <path d="M16 15l-4 4-4-4" />
              </>
            )}
          </svg>
        )}
      </button>

      {typeof document !== 'undefined' && menuNode && createPortal(menuNode, document.body)}
    </div>
  );
}

export function ActiveColumnFiltersBar({
  filters,
  labels,
  onRemoveKey,
  onClearAll,
}: {
  filters: ColumnFiltersMap;
  labels: Record<string, string>;
  onRemoveKey: (key: string) => void;
  onClearAll: () => void;
}) {
  const activeEntries = Object.entries(filters).filter(
    ([, vals]) => Array.isArray(vals) && vals.length > 0
  );
  if (activeEntries.length === 0) return null;

  return (
    <div
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: '0.4rem',
        padding: '0.48rem 0.72rem',
        marginBottom: '0.6rem',
        borderRadius: '10px',
        background: 'rgba(16, 185, 129, 0.08)',
        borderWidth: '1px',
        borderStyle: 'solid',
        borderColor: 'rgba(16, 185, 129, 0.25)',
        fontSize: '0.75rem',
      }}
    >
      <span
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '0.3rem',
          fontWeight: 800,
          color: '#059669',
        }}
      >
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3">
          <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" />
        </svg>
        <span>កំពុងច្រោះក្បាលតារាង៖</span>
      </span>

      {activeEntries.map(([key, vals]) => {
        const preview =
          vals.length <= 2
            ? vals.map(formatColumnFilterLabel).join(', ')
            : `${formatColumnFilterLabel(vals[0])} +${vals.length - 1}`;
        return (
          <button
            key={key}
            type="button"
            onClick={() => onRemoveKey(key)}
            title="ចុចដើម្បីដកការច្រោះនេះ"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.3rem',
              padding: '0.18rem 0.52rem',
              borderRadius: '999px',
              borderWidth: '1px',
              borderStyle: 'solid',
              borderColor: 'rgba(16, 185, 129, 0.38)',
              background: 'var(--card-bg)',
              color: 'var(--text-primary)',
              fontSize: '0.73rem',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            <span style={{ color: '#059669' }}>{labels[key] || key}៖</span>
            <span>{preview}</span>
            <AppIcon name="x" size={11} />
          </button>
        );
      })}

      <button
        type="button"
        onClick={onClearAll}
        style={{
          marginLeft: 'auto',
          border: 'none',
          background: 'transparent',
          color: '#dc2626',
          fontSize: '0.73rem',
          fontWeight: 800,
          cursor: 'pointer',
          padding: '0.12rem 0.35rem',
        }}
      >
        សម្អាតទាំងអស់
      </button>
    </div>
  );
}

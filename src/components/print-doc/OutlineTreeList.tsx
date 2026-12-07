"use client";

import React from 'react';
import type { OutlineTreeSourceItem, VisibleOutlineRow } from '@/utils/outlineTree';

export interface OutlineTreeListProps<T extends OutlineTreeSourceItem> {
  rows: VisibleOutlineRow<T>[];
  getLevelBadge: (item: T) => string;
  onJump: (item: T) => void;
  onToggleCollapse: (id: string) => void;
  isDarkMode: boolean;
  isMobile: boolean;
  accentLight?: string;
  accentDark?: string;
}

export default function OutlineTreeList<T extends OutlineTreeSourceItem>({
  rows,
  getLevelBadge,
  onJump,
  onToggleCollapse,
  isDarkMode,
  isMobile,
  accentLight = '#1d4ed8',
  accentDark = '#60a5fa',
}: OutlineTreeListProps<T>) {
  const activeColor = isDarkMode ? accentDark : accentLight;
  const activeTint = isDarkMode ? 'rgba(96, 165, 250, 0.16)' : 'rgba(37, 99, 235, 0.11)';
  const ancestorTint = isDarkMode ? 'rgba(96, 165, 250, 0.08)' : 'rgba(37, 99, 235, 0.06)';
  const pillActiveBg = isDarkMode ? 'rgba(96, 165, 250, 0.24)' : 'rgba(37, 99, 235, 0.16)';
  const pillIdleBg = isDarkMode ? 'rgba(148, 163, 184, 0.16)' : 'rgba(148, 163, 184, 0.18)';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.18rem' }}>
      {rows.map((row) => {
        const clampedDepth = Math.min(4, Math.max(0, row.depth));
        const badge = getLevelBadge(row.item);

        const rowBg = row.isActive
          ? activeTint
          : row.hasActiveDescendant
          ? ancestorTint
          : 'transparent';

        const rowBorderLeft = row.isActive
          ? `3px solid ${activeColor}`
          : row.hasActiveDescendant
          ? `3px dashed ${activeColor}`
          : '3px solid transparent';

        return (
          <div
            key={row.item.id}
            style={{
              marginLeft: `${clampedDepth * 0.72}rem`,
              paddingLeft: clampedDepth > 0 ? '0.26rem' : 0,
              borderLeft: clampedDepth > 0 ? '1.5px solid var(--border-color)' : 'none',
            }}
          >
            <div
              className="bsis-outline-item-btn"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.2rem',
                borderRadius: '8px',
                borderLeft: rowBorderLeft,
                background: rowBg,
                padding: '0.16rem 0.24rem 0.16rem 0.18rem',
              }}
            >
              {/* Expand / Collapse Chevron (for parents) or subtle alignment dot (for leaves) */}
              {row.hasChildren ? (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleCollapse(row.item.id);
                  }}
                  aria-expanded={!row.isCollapsed}
                  title={row.isCollapsed ? 'បង្ហាញកូនខាងក្នុង' : 'លាក់កូនខាងក្នុង'}
                  style={{
                    width: '24px',
                    height: '24px',
                    padding: 0,
                    border: 'none',
                    borderRadius: '6px',
                    background: 'transparent',
                    color: row.isActive || row.hasActiveDescendant ? activeColor : 'var(--text-secondary)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                    flexShrink: 0,
                  }}
                >
                  <svg
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                    style={{
                      transform: row.isCollapsed ? 'rotate(0deg)' : 'rotate(90deg)',
                      transition: 'transform 0.16s ease',
                    }}
                  >
                    <polyline points="9 18 15 12 9 6" />
                  </svg>
                </button>
              ) : (
                <span
                  aria-hidden="true"
                  style={{
                    width: '18px',
                    height: '24px',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <span
                    style={{
                      width: '4px',
                      height: '4px',
                      borderRadius: '999px',
                      background: row.isActive ? activeColor : 'var(--text-secondary)',
                      opacity: row.isActive ? 0.95 : 0.4,
                    }}
                  />
                </span>
              )}

              {/* Main Heading Navigation Button */}
              <button
                type="button"
                onClick={() => {
                  onJump(row.item);
                  if (!isMobile && row.hasChildren) {
                    if (row.isCollapsed || row.isActive) {
                      onToggleCollapse(row.item.id);
                    }
                  }
                }}
                title={`${badge} · ${row.item.text}`}
                style={{
                  flex: 1,
                  minWidth: 0,
                  textAlign: 'left',
                  padding: '0.28rem 0.22rem',
                  border: 'none',
                  background: 'transparent',
                  color:
                    row.isActive || row.hasActiveDescendant
                      ? activeColor
                      : 'var(--text-primary)',
                  fontSize:
                    clampedDepth === 0 ? '0.84rem' : clampedDepth === 1 ? '0.8rem' : '0.77rem',
                  fontWeight:
                    row.isActive || clampedDepth === 0 ? 700 : clampedDepth === 1 ? 600 : 500,
                  lineHeight: 1.4,
                  cursor: 'pointer',
                  wordBreak: 'break-word',
                  display: 'flex',
                  alignItems: 'baseline',
                  gap: '0.35rem',
                }}
              >
                <span
                  style={{
                    fontSize: '0.64rem',
                    fontWeight: 800,
                    color:
                      row.isActive || row.hasActiveDescendant
                        ? activeColor
                        : 'var(--text-secondary)',
                    opacity: row.isActive ? 1 : 0.78,
                    flexShrink: 0,
                  }}
                >
                  {badge}
                </span>
                <span style={{ flex: 1, minWidth: 0 }}>{row.item.text}</span>
              </button>

              {/* Child Count Toggle Pill */}
              {row.hasChildren && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleCollapse(row.item.id);
                  }}
                  aria-label={
                    row.isCollapsed
                      ? `បង្ហាញ ${row.descendantCount} ចំណុចខាងក្នុង`
                      : `លាក់ ${row.descendantCount} ចំណុចខាងក្នុង`
                  }
                  title={
                    row.isCollapsed
                      ? `បង្ហាញ ${row.descendantCount} ចំណុចខាងក្នុង`
                      : `លាក់ ${row.descendantCount} ចំណុចខាងក្នុង`
                  }
                  style={{
                    height: '20px',
                    minWidth: '22px',
                    padding: '0 0.36rem',
                    borderRadius: '999px',
                    border: 'none',
                    background: row.isCollapsed ? pillActiveBg : pillIdleBg,
                    color: row.isCollapsed ? activeColor : 'var(--text-secondary)',
                    fontSize: '0.68rem',
                    fontWeight: 800,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  {row.descendantCount}
                </button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

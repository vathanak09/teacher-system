"use client";

import React from 'react';

export interface SearchClearButtonProps {
  visible: boolean;
  onClear: () => void;
  title?: string;
  size?: number;
  rightOffset?: string;
}

/** Consistent inline `×` clear button positioned inside search inputs. */
export default function SearchClearButton({
  visible,
  onClear,
  title = 'សម្អាតការស្វែងរក',
  size = 20,
  rightOffset = '0.42rem',
}: SearchClearButtonProps) {
  return (
    <button
      type="button"
      data-search-clear="true"
      disabled={!visible}
      aria-disabled={!visible}
      onMouseDown={(e) => e.preventDefault()}
      onClick={(e) => {
        if (!visible) return;
        e.stopPropagation();
        onClear();
      }}
      title={visible ? title : 'សម្អាត'}
      aria-label={title}
      style={{
        position: 'absolute',
        right: rightOffset,
        top: '50%',
        transform: 'translateY(-50%)',
        width: `${size}px`,
        height: `${size}px`,
        borderRadius: '999px',
        border: visible ? '1px solid rgba(148, 163, 184, 0.35)' : '1px solid transparent',
        background: visible ? 'rgba(148, 163, 184, 0.24)' : 'rgba(148, 163, 184, 0.12)',
        color: visible ? 'var(--text-primary)' : 'var(--text-secondary)',
        opacity: visible ? 1 : 0.48,
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        cursor: visible ? 'pointer' : 'default',
        pointerEvents: visible ? 'auto' : 'none',
        padding: 0,
        zIndex: 5,
        transition: 'opacity 0.14s ease, background 0.14s ease, color 0.14s ease',
      }}
    >
      <svg
        width={Math.max(10, Math.round(size * 0.56))}
        height={Math.max(10, Math.round(size * 0.56))}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.6"
        strokeLinecap="round"
      >
        <line x1="18" y1="6" x2="6" y2="18" />
        <line x1="6" y1="6" x2="18" y2="18" />
      </svg>
    </button>
  );
}

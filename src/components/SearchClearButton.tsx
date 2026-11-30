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
  if (!visible) return null;
  return (
    <button
      type="button"
      onMouseDown={(e) => e.preventDefault()}
      onClick={(e) => {
        e.stopPropagation();
        onClear();
      }}
      title={title}
      aria-label={title}
      style={{
        position: 'absolute',
        right: rightOffset,
        top: '50%',
        transform: 'translateY(-50%)',
        width: `${size}px`,
        height: `${size}px`,
        borderRadius: '999px',
        border: 'none',
        background: 'rgba(148, 163, 184, 0.24)',
        color: 'var(--text-secondary)',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        cursor: 'pointer',
        padding: 0,
        zIndex: 2,
        transition: 'background 0.14s ease, color 0.14s ease',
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

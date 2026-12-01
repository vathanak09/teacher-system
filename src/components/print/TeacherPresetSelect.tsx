"use client";

import React from 'react';
import { AppIcon } from '../AppIcons';

export interface TeacherPresetOption {
  id: string;
  name: string;
}

export interface TeacherPresetSelectProps {
  presets: TeacherPresetOption[];
  activePresetId: string;
  onSelectPresetId: (id: string) => void;
  defaultLabel?: string;
  label?: string;
  feedback?: string;
}

/**
 * Compact read-only Preset / Template selector shown in print toolbars for
 * non-admin users (teachers) so they can apply existing Admin-saved presets
 * without any create, edit, save, or delete controls.
 */
export default function TeacherPresetSelect({
  presets,
  activePresetId,
  onSelectPresetId,
  defaultLabel = 'គំរូលំនាំដើម (Default)',
  label = 'គំរូ៖',
  feedback,
}: TeacherPresetSelectProps) {
  if (!presets || presets.length === 0) return null;

  const hasActive = Boolean(activePresetId && presets.some((p) => p.id === activePresetId));

  return (
    <div
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '0.35rem',
        padding: '0.24rem 0.48rem',
        borderRadius: '8px',
        background: hasActive ? 'rgba(14, 165, 233, 0.16)' : '#1e293b',
        border: hasActive
          ? '1px solid rgba(56, 189, 248, 0.7)'
          : '1px solid rgba(148, 163, 184, 0.35)',
      }}
      title="ជ្រើសរើសគំរូ (Preset) ដែល Admin បានរក្សាទុក"
    >
      <AppIcon
        name="layers"
        size={14}
        style={{ color: hasActive ? '#38bdf8' : '#94a3b8', flexShrink: 0 }}
      />
      <span
        style={{
          fontSize: '0.75rem',
          fontWeight: 700,
          color: hasActive ? '#bae6fd' : '#cbd5e1',
          whiteSpace: 'nowrap',
        }}
      >
        {label}
      </span>
      <select
        value={hasActive ? activePresetId : ''}
        onChange={(e) => onSelectPresetId(e.target.value)}
        aria-label={label}
        style={{
          padding: '0.22rem 0.45rem',
          borderRadius: '6px',
          border: '1px solid #475569',
          background: '#0f172a',
          color: '#f8fafc',
          fontSize: '0.77rem',
          fontWeight: 700,
          cursor: 'pointer',
          maxWidth: '200px',
          outline: 'none',
        }}
      >
        <option value="">{defaultLabel}</option>
        {presets.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name}
          </option>
        ))}
      </select>
      {feedback ? (
        <span
          style={{
            fontSize: '0.7rem',
            fontWeight: 700,
            color: '#34d399',
            whiteSpace: 'nowrap',
          }}
        >
          {feedback}
        </span>
      ) : null}
    </div>
  );
}

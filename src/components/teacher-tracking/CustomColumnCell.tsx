"use client";
import React from 'react';
import CustomDatePicker from '@/components/CustomDatePicker';
import { AppIcon } from '@/components/AppIcons';
import { IntStepper } from './TrackingControls';
import {
  CustomTrackingColumn,
  TeacherWeekEntry,
  WeekKey,
  buildCustomColumnMonthlySummary,
  normalizeExternalUrl,
  toNonNegInt,
} from './trackingModel';

/** Interactive table cell for any user-defined custom tracking column. */
export function CustomColumnCell({
  column,
  value,
  onChange,
}: {
  column: CustomTrackingColumn;
  value: string | number | boolean | undefined;
  onChange: (nextVal: string | number | boolean, immediate: boolean) => void;
}) {
  const accent = column.color || '#0d9488';

  if (column.type === 'checkbox') {
    const checked = Boolean(value);
    return (
      <div style={{ display: 'flex', justifyContent: 'center' }}>
        <button
          type="button"
          onClick={() => onChange(!checked, true)}
          style={{
            height: '30px',
            minWidth: '94px',
            padding: '0 0.65rem',
            borderRadius: '8px',
            border: checked ? `1px solid ${accent}` : '1px solid var(--border-color)',
            background: checked ? `color-mix(in srgb, ${accent} 14%, transparent)` : 'var(--main-bg)',
            color: checked ? accent : 'var(--text-secondary)',
            fontWeight: 700,
            fontSize: '0.76rem',
            cursor: 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '0.28rem',
            whiteSpace: 'nowrap',
          }}
        >
          {checked && <AppIcon name="check" size={12} strokeWidth={2.8} />}
          <span>{checked ? 'រួចរាល់' : 'មិនទាន់'}</span>
        </button>
      </div>
    );
  }

  if (column.type === 'number') {
    const numVal = toNonNegInt(value);
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.32rem' }}>
        <IntStepper
          value={numVal}
          onChange={(next, imm) => onChange(next, imm)}
          accentColor={accent}
          highlightWhenPositive={true}
          badgeBg={`color-mix(in srgb, ${accent} 14%, transparent)`}
        />
        {column.unit && (
          <span style={{ fontSize: '0.71rem', fontWeight: 700, color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>
            {column.unit}
          </span>
        )}
      </div>
    );
  }

  if (column.type === 'select') {
    const current = typeof value === 'string' ? value : '';
    const opts = column.options && column.options.length > 0
      ? column.options
      : ['ល្អណាស់', 'ល្អ', 'មធ្យម', 'ត្រូវកែលម្អ'];
    return (
      <select
        value={current}
        onChange={(e) => onChange(e.target.value, true)}
        style={{
          width: '100%',
          minWidth: '120px',
          height: '30px',
          padding: '0 0.45rem',
          borderRadius: '8px',
          border: current ? `1px solid ${accent}` : '1px solid var(--border-color)',
          background: current ? `color-mix(in srgb, ${accent} 12%, transparent)` : 'var(--main-bg)',
          color: current ? accent : 'var(--text-secondary)',
          fontWeight: 700,
          fontSize: '0.76rem',
          outline: 'none',
          cursor: 'pointer',
        }}
      >
        <option value="" style={{ background: 'var(--modal-bg)', color: 'var(--text-secondary)' }}>
          — ជ្រើសរើស —
        </option>
        {opts.map((opt) => (
          <option
            key={opt}
            value={opt}
            style={{ background: 'var(--modal-bg)', color: 'var(--text-primary)' }}
          >
            {opt}
          </option>
        ))}
      </select>
    );
  }

  if (column.type === 'rating') {
    const stars = Math.max(0, Math.min(5, Math.round(Number(value || 0))));
    return (
      <div style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '2px', width: '100%' }}>
        {[1, 2, 3, 4, 5].map((n) => {
          const filled = n <= stars;
          return (
            <button
              key={n}
              type="button"
              onClick={() => onChange(stars === n ? 0 : n, true)}
              title={`${n}/5 ផ្កាយ`}
              style={{
                border: 'none',
                background: 'transparent',
                cursor: 'pointer',
                padding: '2px',
                color: filled ? '#f59e0b' : 'var(--border-color)',
                display: 'inline-flex',
                alignItems: 'center',
              }}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill={filled ? '#f59e0b' : 'none'} stroke={filled ? '#d97706' : 'var(--text-secondary)'} strokeWidth="2">
                <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
              </svg>
            </button>
          );
        })}
      </div>
    );
  }

  if (column.type === 'date') {
    const dateStr = typeof value === 'string' ? value : '';
    return (
      <div style={{ minWidth: '132px' }}>
        <CustomDatePicker
          selected={dateStr}
          onChange={(iso) => onChange(iso, true)}
          placeholderText="dd/mm/yyyy"
          style={{
            padding: '0.28rem 0.5rem',
            fontSize: '0.75rem',
            fontWeight: 600,
            borderRadius: '7px',
            height: '30px',
            background: 'var(--main-bg)',
          }}
        />
      </div>
    );
  }

  if (column.type === 'link') {
    const rawUrl = typeof value === 'string' ? value : '';
    const href = rawUrl ? normalizeExternalUrl(rawUrl) : '';
    return (
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', minWidth: '150px' }}>
        <input
          type="url"
          value={rawUrl}
          onChange={(e) => onChange(e.target.value, false)}
          placeholder="https://..."
          style={{
            flex: 1,
            minWidth: 0,
            padding: '0.34rem 0.48rem',
            borderRadius: '7px',
            border: '1px solid var(--border-color)',
            background: 'var(--main-bg)',
            color: 'var(--text-primary)',
            fontSize: '0.75rem',
            outline: 'none',
          }}
        />
        {href && (
          <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            title="បើកមើល"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '3px',
              padding: '0.28rem 0.45rem',
              borderRadius: '6px',
              background: `color-mix(in srgb, ${accent} 14%, transparent)`,
              color: accent,
              fontWeight: 700,
              fontSize: '0.72rem',
              textDecoration: 'none',
              whiteSpace: 'nowrap',
            }}
          >
            <AppIcon name="external-link" size={12} />
            <span>បើក</span>
          </a>
        )}
      </div>
    );
  }

  // Default: 'text'
  const textVal = typeof value === 'string' ? value : '';
  return (
    <input
      type="text"
      value={textVal}
      onChange={(e) => onChange(e.target.value, false)}
      placeholder="បញ្ចូលអក្សរ..."
      style={{
        width: '100%',
        minWidth: '130px',
        padding: '0.36rem 0.5rem',
        borderRadius: '7px',
        border: '1px solid var(--border-color)',
        background: 'var(--main-bg)',
        color: 'var(--text-primary)',
        fontSize: '0.76rem',
        outline: 'none',
      }}
    />
  );
}

/** Monthly roll-up readout cell for custom columns. */
export function CustomColumnMonthlyCell({
  column,
  perWeek,
  activeWeeks,
}: {
  column: CustomTrackingColumn;
  perWeek: Record<WeekKey, { entry: TeacherWeekEntry }>;
  activeWeeks: { key: WeekKey; label: string; shortLabel: string }[];
}) {
  const accent = column.color || '#0d9488';
  const summary = buildCustomColumnMonthlySummary(column, perWeek, activeWeeks);

  if (summary.applicableCount === 0) {
    return <span style={{ color: 'var(--text-secondary)', fontSize: '0.75rem' }}>—</span>;
  }

  if (column.type === 'checkbox' || column.type === 'number' || column.type === 'rating') {
    const active = summary.filledCount > 0 || summary.sum > 0;
    return (
      <span
        style={{
          padding: '0.2rem 0.55rem',
          borderRadius: '999px',
          fontWeight: 700,
          fontSize: '0.75rem',
          background: active ? `color-mix(in srgb, ${accent} 14%, transparent)` : 'var(--main-bg)',
          color: active ? accent : 'var(--text-secondary)',
          whiteSpace: 'nowrap',
        }}
      >
        {summary.summaryText}
      </span>
    );
  }

  if (summary.detailItems.length === 0) {
    return <span style={{ color: 'var(--text-secondary)', fontSize: '0.75rem' }}>—</span>;
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', textAlign: 'left', maxWidth: '190px', margin: '0 auto' }}>
      {summary.detailItems.map((it) => (
        <div
          key={it.shortLabel}
          style={{ fontSize: '0.71rem', color: 'var(--text-secondary)', lineHeight: 1.35, wordBreak: 'break-word' }}
        >
          <strong style={{ color: accent }}>{it.shortLabel}:</strong> {it.text}
        </div>
      ))}
    </div>
  );
}

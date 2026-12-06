"use client";

import React, { useState } from 'react';
import { AppIcon } from '@/components/AppIcons';
import {
  formatAuditDateTimeKh,
  formatDurationKh,
  formatRelativeTimeKh,
  getAuditModuleMeta,
  type AuditAction,
  type AuditLogEntry,
} from '@/utils/auditLogTypes';

const ACTION_BADGE_MAP: Record<
  AuditAction,
  { label: string; bg: string; color: string; border: string }
> = {
  create: {
    label: 'បង្កើតថ្មី',
    bg: 'rgba(59, 130, 246, 0.12)',
    color: '#2563eb',
    border: 'rgba(59, 130, 246, 0.28)',
  },
  update: {
    label: 'កែប្រែ',
    bg: 'rgba(245, 158, 11, 0.14)',
    color: '#d97706',
    border: 'rgba(245, 158, 11, 0.3)',
  },
  delete: {
    label: 'លុប',
    bg: 'rgba(239, 68, 68, 0.13)',
    color: '#dc2626',
    border: 'rgba(239, 68, 68, 0.3)',
  },
  restore: {
    label: 'ស្តារឡើងវិញ',
    bg: 'rgba(16, 185, 129, 0.14)',
    color: '#059669',
    border: 'rgba(16, 185, 129, 0.3)',
  },
};

export interface AuditLogEntryCardProps {
  log: AuditLogEntry;
  canRestore?: boolean;
  isRestoring?: boolean;
  onRestore?: (log: AuditLogEntry) => void;
  compact?: boolean;
}

/**
 * Displays a single detailed Audit Log card with action/severity pills, timing metadata,
 * Khmer field-level diffs, deleted snapshot preview, and optional Restore control.
 */
export default function AuditLogEntryCard({
  log,
  canRestore = false,
  isRestoring = false,
  onRestore,
  compact = false,
}: AuditLogEntryCardProps) {
  const [showAllChanges, setShowAllChanges] = useState(false);
  const [showSnapshot, setShowSnapshot] = useState(false);

  const actionMeta = ACTION_BADGE_MAP[log.action] || ACTION_BADGE_MAP.update;
  const moduleMeta = getAuditModuleMeta(log.module);
  const maxVisible = compact ? 5 : 6;
  const visibleChanges = showAllChanges ? log.changes : log.changes.slice(0, maxVisible);
  const hiddenCount = Math.max(0, log.changes.length - visibleChanges.length);

  return (
    <div
      style={{
        background: 'var(--bg-secondary)',
        border:
          log.severity === 'high'
            ? '1px solid rgba(239, 68, 68, 0.32)'
            : '1px solid var(--border-color)',
        borderLeft:
          log.severity === 'high'
            ? '4px solid #ef4444'
            : log.severity === 'medium'
            ? '4px solid #f59e0b'
            : '4px solid rgba(100, 116, 139, 0.35)',
        borderRadius: '14px',
        padding: compact ? '0.85rem 1rem' : '1rem 1.15rem',
        display: 'flex',
        flexDirection: 'column',
        gap: '0.65rem',
      }}
    >
      {/* Top Row: Badges + Time */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          flexWrap: 'wrap',
          gap: '0.5rem',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '0.4rem' }}>
          <span
            style={{
              padding: '0.18rem 0.55rem',
              borderRadius: '999px',
              fontSize: '0.75rem',
              fontWeight: 700,
              background: actionMeta.bg,
              color: actionMeta.color,
              border: `1px solid ${actionMeta.border}`,
            }}
          >
            {actionMeta.label}
          </span>

          <span
            style={{
              padding: '0.18rem 0.55rem',
              borderRadius: '999px',
              fontSize: '0.75rem',
              fontWeight: 700,
              background: `${moduleMeta.color}18`,
              color: moduleMeta.color,
              border: `1px solid ${moduleMeta.color}30`,
            }}
          >
            {log.moduleLabel || moduleMeta.label}
          </span>

          {log.severity === 'high' && (
            <span
              style={{
                padding: '0.18rem 0.52rem',
                borderRadius: '999px',
                fontSize: '0.72rem',
                fontWeight: 700,
                background: 'rgba(239, 68, 68, 0.12)',
                color: '#dc2626',
              }}
            >
              សំខាន់ខ្ពស់
            </span>
          )}

          {log.restoredAt && (
            <span
              style={{
                padding: '0.18rem 0.52rem',
                borderRadius: '999px',
                fontSize: '0.72rem',
                fontWeight: 700,
                background: 'rgba(16, 185, 129, 0.14)',
                color: '#059669',
              }}
            >
              បានស្តារឡើងវិញ ({log.restoredBy || 'Admin'})
            </span>
          )}
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.45rem',
            flexWrap: 'wrap',
            fontSize: '0.78rem',
            color: 'var(--text-secondary)',
          }}
        >
          <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
            {formatAuditDateTimeKh(log.timestamp)}
          </span>
          <span
            style={{
              padding: '0.12rem 0.45rem',
              borderRadius: '6px',
              background: 'var(--main-bg)',
              border: '1px solid var(--border-color)',
              fontSize: '0.72rem',
              fontWeight: 600,
            }}
          >
            {formatRelativeTimeKh(log.timestamp)}
          </span>
        </div>
      </div>

      {/* Summary + Actor + Durations */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
        <div style={{ fontSize: '0.94rem', fontWeight: 700, color: 'var(--text-primary)' }}>
          {log.summary || `${log.moduleLabel} — ${log.entityLabel}`}
        </div>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '0.5rem',
            fontSize: '0.78rem',
            color: 'var(--text-secondary)',
          }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.28rem', fontWeight: 600 }}>
            <AppIcon name="user-check" size={13} />
            {log.actorName || 'System'} ({log.actorRole || 'system'})
          </span>

          {log.studentName && (
            <span style={{ color: '#0284c7', fontWeight: 600 }}>
              សិស្ស៖ {log.studentName}
            </span>
          )}

          {typeof log.editDurationMs === 'number' && log.editDurationMs > 0 && (
            <span
              style={{
                padding: '0.12rem 0.48rem',
                borderRadius: '999px',
                background: 'rgba(99, 102, 241, 0.1)',
                color: '#4f46e5',
                fontWeight: 600,
              }}
              title="រយៈពេលចំណាយតាំងពីបើកផ្ទាំងកែប្រែរហូតដល់ចុចរក្សាទុក"
            >
              ⏱ រយៈពេលកែ៖ {formatDurationKh(log.editDurationMs)}
            </span>
          )}

          {typeof log.sincePreviousEditMs === 'number' && log.sincePreviousEditMs > 0 && (
            <span
              style={{
                padding: '0.12rem 0.48rem',
                borderRadius: '999px',
                background: 'rgba(14, 165, 233, 0.1)',
                color: '#0369a1',
                fontWeight: 600,
              }}
              title="គម្លាតពេលវេលាចាប់ពីការកែប្រែមុនលើឯកសារដូចគ្នា"
            >
              🔄 ក្រោយការកែមុន៖ {formatDurationKh(log.sincePreviousEditMs)}
            </span>
          )}
        </div>
      </div>

      {/* Optional Reason Box */}
      {log.reason && (
        <div
          style={{
            padding: '0.45rem 0.72rem',
            borderRadius: '8px',
            background: 'rgba(245, 158, 11, 0.1)',
            border: '1px solid rgba(245, 158, 11, 0.25)',
            color: 'var(--text-primary)',
            fontSize: '0.82rem',
            fontWeight: 600,
          }}
        >
          មូលហេតុ៖ {log.reason}
        </div>
      )}

      {/* Field-Level Changes */}
      {visibleChanges.length > 0 && (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '0.32rem',
            padding: '0.55rem 0.7rem',
            borderRadius: '10px',
            background: 'var(--main-bg)',
            border: '1px solid var(--border-color)',
          }}
        >
          {visibleChanges.map((ch, idx) => (
            <div
              key={`${ch.field}-${idx}`}
              style={{
                display: 'flex',
                alignItems: 'baseline',
                flexWrap: 'wrap',
                gap: '0.42rem',
                fontSize: '0.8rem',
                lineHeight: 1.45,
              }}
            >
              <span style={{ fontWeight: 700, color: 'var(--text-primary)', minWidth: '120px' }}>
                {ch.label}:
              </span>
              {log.action === 'create' || log.action === 'restore' ? (
                <span
                  style={{
                    padding: '0.08rem 0.42rem',
                    borderRadius: '6px',
                    background: 'rgba(16, 185, 129, 0.12)',
                    color: '#059669',
                    fontWeight: 600,
                    wordBreak: 'break-word',
                  }}
                >
                  {ch.after}
                </span>
              ) : (
                <>
                  <span
                    style={{
                      padding: '0.08rem 0.42rem',
                      borderRadius: '6px',
                      background: 'rgba(239, 68, 68, 0.1)',
                      color: '#dc2626',
                      textDecoration: ch.before !== '—' ? 'line-through' : 'none',
                      wordBreak: 'break-word',
                    }}
                  >
                    {ch.before}
                  </span>
                  <span style={{ color: 'var(--text-secondary)', fontWeight: 700 }}>→</span>
                  <span
                    style={{
                      padding: '0.08rem 0.42rem',
                      borderRadius: '6px',
                      background: 'rgba(16, 185, 129, 0.12)',
                      color: '#059669',
                      fontWeight: 600,
                      wordBreak: 'break-word',
                    }}
                  >
                    {ch.after}
                  </span>
                </>
              )}
            </div>
          ))}

          {hiddenCount > 0 && (
            <button
              type="button"
              onClick={() => setShowAllChanges(true)}
              style={{
                alignSelf: 'flex-start',
                marginTop: '0.18rem',
                border: 'none',
                background: 'transparent',
                color: 'var(--accent-primary)',
                fontSize: '0.78rem',
                fontWeight: 700,
                cursor: 'pointer',
                padding: 0,
              }}
            >
              មើលបន្ថែម +{hiddenCount} field ទៀត
            </button>
          )}
          {showAllChanges && log.changes.length > maxVisible && (
            <button
              type="button"
              onClick={() => setShowAllChanges(false)}
              style={{
                alignSelf: 'flex-start',
                marginTop: '0.18rem',
                border: 'none',
                background: 'transparent',
                color: 'var(--text-secondary)',
                fontSize: '0.76rem',
                fontWeight: 600,
                cursor: 'pointer',
                padding: 0,
              }}
            >
              បង្រួមវិញ
            </button>
          )}
        </div>
      )}

      {/* Deleted Snapshot Inspector & Restore Button */}
      {log.action === 'delete' && log.deletedSnapshot && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '0.5rem',
          }}
        >
          <button
            type="button"
            onClick={() => setShowSnapshot((v) => !v)}
            style={{
              padding: '0.32rem 0.68rem',
              borderRadius: '8px',
              border: '1px solid var(--border-color)',
              background: 'var(--main-bg)',
              color: 'var(--text-secondary)',
              fontSize: '0.78rem',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            {showSnapshot ? 'លាក់ទិន្នន័យដើមមុនលុប' : 'មើលទិន្នន័យដើមមុនលុប'}
          </button>

          {canRestore && !log.restoredAt && onRestore && (
            <button
              type="button"
              disabled={isRestoring}
              onClick={() => onRestore(log)}
              className="btn"
              style={{
                padding: '0.35rem 0.85rem',
                borderRadius: '8px',
                background: 'rgba(16, 185, 129, 0.14)',
                color: '#059669',
                border: '1px solid rgba(16, 185, 129, 0.35)',
                fontSize: '0.8rem',
                fontWeight: 700,
                cursor: isRestoring ? 'wait' : 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem',
              }}
            >
              <AppIcon name="refresh-cw" size={13} />
              <span>{isRestoring ? 'កំពុងស្តារ...' : 'ស្តារឡើងវិញ (Restore)'}</span>
            </button>
          )}
        </div>
      )}

      {showSnapshot && log.deletedSnapshot && (
        <pre
          style={{
            margin: 0,
            padding: '0.65rem 0.8rem',
            borderRadius: '8px',
            background: 'var(--main-bg)',
            border: '1px solid var(--border-color)',
            color: 'var(--text-secondary)',
            fontSize: '0.75rem',
            maxHeight: '220px',
            overflow: 'auto',
            whiteSpace: 'pre-wrap',
            wordBreak: 'break-word',
          }}
        >
          {JSON.stringify(log.deletedSnapshot, null, 2)}
        </pre>
      )}
    </div>
  );
}

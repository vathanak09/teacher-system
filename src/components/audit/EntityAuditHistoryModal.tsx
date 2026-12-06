"use client";

import React, { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AppIcon } from '@/components/AppIcons';
import { useConfirm } from '@/components/ConfirmDialog';
import { fetchEntityAuditLogs, restoreAuditLogEntry } from '@/services/db';
import type { AuditLogEntry } from '@/utils/auditLogTypes';
import AuditLogEntryCard from './AuditLogEntryCard';

export interface EntityAuditHistoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  entityId?: string;
  studentId?: string;
  canRestore?: boolean;
  onRestored?: (log: AuditLogEntry) => void;
}

/**
 * Portal modal rendering the full modification timeline (create, update, delete, restore)
 * for a single entity or student (including linked student payments).
 */
export default function EntityAuditHistoryModal({
  isOpen,
  onClose,
  title,
  subtitle,
  entityId,
  studentId,
  canRestore = true,
  onRestored,
}: EntityAuditHistoryModalProps) {
  const confirmDialog = useConfirm();
  const [mounted, setMounted] = useState(false);
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [restoringId, setRestoringId] = useState<string | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  const loadLogs = useCallback(async () => {
    if (!isOpen || (!entityId && !studentId)) return;
    setLoading(true);
    setError(null);
    try {
      const list = await fetchEntityAuditLogs({ entityId, studentId });
      setLogs(list);
    } catch (err) {
      console.error('Failed to load entity audit logs:', err);
      setError('មិនអាចទាញយកប្រវត្តិកែប្រែបានទេ។');
    } finally {
      setLoading(false);
    }
  }, [isOpen, entityId, studentId]);

  useEffect(() => {
    if (isOpen) {
      void loadLogs();
    } else {
      setLogs([]);
      setError(null);
    }
  }, [isOpen, loadLogs]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  const handleRestore = async (log: AuditLogEntry) => {
    const ok = await confirmDialog({
      title: 'បញ្ជាក់ការស្តារទិន្នន័យឡើងវិញ',
      message: `តើអ្នកចង់ស្តារ "${log.entityLabel}" (${log.moduleLabel}) ត្រឡប់ទៅក្នុងប្រព័ន្ធវិញមែនទេ?`,
      confirmText: 'ស្តារឡើងវិញ',
      variant: 'info',
    });
    if (!ok) return;

    setRestoringId(log.id);
    try {
      await restoreAuditLogEntry(log);
      onRestored?.(log);
      await loadLogs();
    } catch (err: any) {
      console.error('Failed to restore audit entry:', err);
      alert(err?.message || 'បរាជ័យក្នុងការស្តារទិន្នន័យឡើងវិញ!');
    } finally {
      setRestoringId(null);
    }
  };

  if (!mounted || !isOpen) return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 25000,
        background: 'rgba(15, 23, 42, 0.58)',
        backdropFilter: 'blur(4px)',
        WebkitBackdropFilter: 'blur(4px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '1rem',
      }}
    >
      <div
        className="glass-panel"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: '780px',
          maxHeight: '88vh',
          display: 'flex',
          flexDirection: 'column',
          background: 'var(--modal-bg)',
          border: '1px solid var(--border-color)',
          borderRadius: '20px',
          overflow: 'hidden',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.45)',
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: '1.1rem 1.35rem',
            borderBottom: '1px solid var(--border-color)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '0.75rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', minWidth: 0 }}>
            <div
              style={{
                width: '40px',
                height: '40px',
                borderRadius: '12px',
                background: 'rgba(124, 58, 237, 0.12)',
                color: '#7c3aed',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <AppIcon name="clock" size={20} />
            </div>
            <div style={{ minWidth: 0 }}>
              <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                {title}
              </h3>
              {subtitle && (
                <p style={{ margin: '0.15rem 0 0 0', fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                  {subtitle}
                </p>
              )}
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
            <button
              type="button"
              onClick={() => void loadLogs()}
              disabled={loading}
              style={{
                padding: '0.42rem 0.7rem',
                borderRadius: '8px',
                border: '1px solid var(--border-color)',
                background: 'var(--bg-secondary)',
                color: 'var(--text-primary)',
                fontSize: '0.8rem',
                fontWeight: 600,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.32rem',
              }}
              title="ផ្ទុកឡើងវិញ"
            >
              <AppIcon name="refresh-cw" size={14} />
              <span>ធ្វើបច្ចុប្បន្នភាព</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              style={{
                padding: '0.4rem',
                borderRadius: '8px',
                border: '1px solid var(--border-color)',
                background: 'transparent',
                color: 'var(--text-secondary)',
                cursor: 'pointer',
                display: 'inline-flex',
              }}
              title="បិទ"
            >
              <AppIcon name="x" size={18} />
            </button>
          </div>
        </div>

        {/* Body */}
        <div
          style={{
            flex: 1,
            overflowY: 'auto',
            padding: '1.1rem 1.35rem',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.75rem',
          }}
        >
          {loading ? (
            <div style={{ padding: '3rem 1rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
              កំពុងទាញយកប្រវត្តិកែប្រែ...
            </div>
          ) : error ? (
            <div style={{ padding: '2rem 1rem', textAlign: 'center', color: '#ef4444', fontWeight: 600 }}>
              {error}
            </div>
          ) : logs.length === 0 ? (
            <div style={{ padding: '3rem 1rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
              មិនទាន់មានកំណត់ត្រាប្រវត្តិកែប្រែសម្រាប់ទិន្នន័យនេះនៅឡើយទេ។
            </div>
          ) : (
            logs.map((item) => (
              <AuditLogEntryCard
                key={item.id}
                log={item}
                compact
                canRestore={canRestore}
                isRestoring={restoringId === item.id}
                onRestore={handleRestore}
              />
            ))
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}

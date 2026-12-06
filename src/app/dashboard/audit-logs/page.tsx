"use client";

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { QueryDocumentSnapshot } from 'firebase/firestore';
import { AppIcon } from '@/components/AppIcons';
import { useConfirm } from '@/components/ConfirmDialog';
import CustomSelectDropdown from '@/components/CustomSelectDropdown';
import SearchClearButton from '@/components/SearchClearButton';
import AuditLogEntryCard from '@/components/audit/AuditLogEntryCard';
import { fetchAuditLogsPage, restoreAuditLogEntry } from '@/services/db';
import {
  AUDITED_MODULES,
  formatAuditDateTimeKh,
  formatDurationKh,
  getAuditModuleMeta,
  toLocalDateKey,
  type AuditLogEntry,
} from '@/utils/auditLogTypes';

type FocusChip = 'all' | 'high' | 'finance' | 'students' | 'deletes';

const FINANCE_MODULES = new Set(['payments', 'monthlyPayments', 'generalInvoices']);

function escapeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  return `"${str.replace(/"/g, '""')}"`;
}

export default function AuditLogsPage() {
  const confirmDialog = useConfirm();

  const [roleChecked, setRoleChecked] = useState(false);
  const [role, setRole] = useState('');

  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [lastDoc, setLastDoc] = useState<QueryDocumentSnapshot | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [restoringId, setRestoringId] = useState<string | null>(null);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [focusFilter, setFocusFilter] = useState<FocusChip>('all');
  const [filterModule, setFilterModule] = useState('all');
  const [filterAction, setFilterAction] = useState('all');
  const [filterActor, setFilterActor] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  useEffect(() => {
    if (typeof window !== 'undefined') {
      setRole(localStorage.getItem('userRole') || '');
    }
    setRoleChecked(true);
  }, []);

  const loadInitialLogs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchAuditLogsPage({
        pageSize: 150,
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
      });
      setLogs(res.logs);
      setLastDoc(res.lastDoc);
      setHasMore(res.hasMore);
    } catch (err) {
      console.error('Failed to load audit logs:', err);
      setError('មិនអាចទាញយកកំណត់ត្រា Audit Log បានទេ។ សូមព្យាយាមម្តងទៀត!');
    } finally {
      setLoading(false);
    }
  }, [dateFrom, dateTo]);

  useEffect(() => {
    if (roleChecked && role === 'admin') {
      void loadInitialLogs();
    } else if (roleChecked) {
      setLoading(false);
    }
  }, [roleChecked, role, loadInitialLogs]);

  const handleLoadMore = async () => {
    if (!hasMore || loadingMore || !lastDoc) return;
    setLoadingMore(true);
    try {
      const res = await fetchAuditLogsPage({
        pageSize: 150,
        cursor: lastDoc,
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
      });
      setLogs((prev) => {
        const seen = new Set(prev.map((item) => item.id));
        const next = [...prev];
        for (const item of res.logs) {
          if (!seen.has(item.id)) next.push(item);
        }
        return next;
      });
      setLastDoc(res.lastDoc);
      setHasMore(res.hasMore);
    } catch (err) {
      console.error('Failed to load more audit logs:', err);
    } finally {
      setLoadingMore(false);
    }
  };

  const handleRestore = async (log: AuditLogEntry) => {
    const ok = await confirmDialog({
      title: 'បញ្ជាក់ការស្តារទិន្នន័យឡើងវិញ',
      message: `តើអ្នកពិតជាចង់ស្តារ "${log.entityLabel}" (${log.moduleLabel}) ត្រឡប់ទៅក្នុងប្រព័ន្ធវិញមែនទេ?`,
      confirmText: 'ស្តារឡើងវិញ',
      variant: 'info',
    });
    if (!ok) return;

    setRestoringId(log.id);
    try {
      await restoreAuditLogEntry(log);
      await loadInitialLogs();
    } catch (err: any) {
      console.error('Failed to restore entry:', err);
      alert(err?.message || 'បរាជ័យក្នុងការស្តារទិន្នន័យឡើងវិញ!');
    } finally {
      setRestoringId(null);
    }
  };

  const todayKey = useMemo(() => toLocalDateKey(Date.now()), []);

  const kpiStats = useMemo(() => {
    let todayCount = 0;
    let financeChanges = 0;
    let studentChanges = 0;
    let totalDeletes = 0;
    let restorableDeletes = 0;

    for (const item of logs) {
      if (item.dateKey === todayKey) todayCount += 1;
      if (
        FINANCE_MODULES.has(item.module) &&
        (item.action === 'update' || item.action === 'delete')
      ) {
        financeChanges += 1;
      }
      if (
        item.module === 'students' &&
        (item.action === 'update' || item.action === 'delete')
      ) {
        studentChanges += 1;
      }
      if (item.action === 'delete') {
        totalDeletes += 1;
        if (item.deletedSnapshot && !item.restoredAt) {
          restorableDeletes += 1;
        }
      }
    }

    return { todayCount, financeChanges, studentChanges, totalDeletes, restorableDeletes };
  }, [logs, todayKey]);

  const moduleOptions = useMemo(() => {
    const keys = Array.from(
      new Set([...AUDITED_MODULES, ...logs.map((l) => l.module).filter(Boolean)])
    );
    return [
      { value: 'all', label: 'ផ្នែកទាំងអស់' },
      ...keys.map((key) => ({ value: key, label: getAuditModuleMeta(key).label })),
    ];
  }, [logs]);

  const actorOptions = useMemo(() => {
    const names = Array.from(
      new Set(logs.map((l) => (l.actorName || '').trim()).filter(Boolean))
    ).sort((a, b) => a.localeCompare(b));
    return [
      { value: 'all', label: 'អ្នកប្រើទាំងអស់' },
      ...names.map((name) => ({ value: name, label: name })),
    ];
  }, [logs]);

  const filteredLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return logs.filter((item) => {
      if (focusFilter === 'high' && item.severity !== 'high') return false;
      if (focusFilter === 'finance' && !FINANCE_MODULES.has(item.module)) return false;
      if (focusFilter === 'students' && item.module !== 'students') return false;
      if (focusFilter === 'deletes' && item.action !== 'delete') return false;

      if (filterModule !== 'all' && item.module !== filterModule) return false;
      if (filterAction !== 'all' && item.action !== filterAction) return false;
      if (filterActor !== 'all' && item.actorName !== filterActor) return false;

      if (q) {
        const matchesMain =
          (item.entityLabel || '').toLowerCase().includes(q) ||
          (item.studentName || '').toLowerCase().includes(q) ||
          (item.actorName || '').toLowerCase().includes(q) ||
          (item.summary || '').toLowerCase().includes(q) ||
          (item.reason || '').toLowerCase().includes(q) ||
          (item.moduleLabel || '').toLowerCase().includes(q);
        const matchesChanges = item.changes.some(
          (c) =>
            (c.label || '').toLowerCase().includes(q) ||
            (c.before || '').toLowerCase().includes(q) ||
            (c.after || '').toLowerCase().includes(q)
        );
        if (!matchesMain && !matchesChanges) return false;
      }

      return true;
    });
  }, [logs, focusFilter, filterModule, filterAction, filterActor, searchQuery]);

  const handleExportCsv = () => {
    const headers = [
      'ពេលវេលា',
      'អ្នកធ្វើ',
      'តួនាទី',
      'ផ្នែក',
      'សកម្មភាព',
      'កម្រិត',
      'គោលដៅ',
      'ឈ្មោះសិស្ស',
      'មូលហេតុ',
      'រយៈពេលកែ',
      'ចន្លោះពីការកែមុន',
      'ព័ត៌មានលម្អិត',
    ];
    const rows = filteredLogs.map((item) => {
      const detail =
        item.changes.length > 0
          ? item.changes.map((c) => `${c.label}: ${c.before} -> ${c.after}`).join(' | ')
          : item.summary;
      return [
        formatAuditDateTimeKh(item.timestamp),
        item.actorName,
        item.actorRole,
        item.moduleLabel,
        item.action,
        item.severity,
        item.entityLabel,
        item.studentName || '',
        item.reason || '',
        typeof item.editDurationMs === 'number' ? formatDurationKh(item.editDurationMs) : '',
        typeof item.sincePreviousEditMs === 'number'
          ? formatDurationKh(item.sincePreviousEditMs)
          : '',
        detail,
      ].map(escapeCsvCell);
    });

    const csvContent = `\uFEFF${[headers.map(escapeCsvCell).join(','), ...rows.map((r) => r.join(','))].join('\n')}`;
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `audit_logs_${todayKey}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  if (!roleChecked) {
    return (
      <div className="page-container" style={{ padding: '3rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
        កំពុងផ្ទៀងផ្ទាត់សិទ្ធិចូលប្រើប្រាស់...
      </div>
    );
  }

  if (role !== 'admin') {
    return (
      <div className="page-container">
        <div
          className="glass-panel"
          style={{
            padding: '2.5rem',
            maxWidth: '520px',
            margin: '3rem auto',
            textAlign: 'center',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '0.8rem',
          }}
        >
          <AppIcon name="lock" size={38} style={{ color: '#ef4444' }} />
          <h2 style={{ margin: 0 }}>ទំព័រនេះសម្រាប់តែ Admin ប៉ុណ្ណោះ</h2>
          <p style={{ margin: 0, color: 'var(--text-secondary)' }}>
            អ្នកមិនមានសិទ្ធិចូលមើលកំណត់ត្រាប្រវត្តិកែប្រែប្រព័ន្ធ (Audit Log) ទេ។
          </p>
        </div>
      </div>
    );
  }

  const FOCUS_CHIPS: { key: FocusChip; label: string }[] = [
    { key: 'all', label: 'ទាំងអស់' },
    { key: 'high', label: '🔴 សំខាន់ខ្ពស់' },
    { key: 'finance', label: '💵 ការបង់ប្រាក់ & វិក្កយបត្រ' },
    { key: 'students', label: '🎓 ព័ត៌មានសិស្ស' },
    { key: 'deletes', label: '🗑️ ការលុបទាំងអស់' },
  ];

  return (
    <div className="page-container animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      {/* Header */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          flexWrap: 'wrap',
          gap: '0.85rem',
        }}
      >
        <div>
          <h1 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
            <AppIcon name="clock" size={24} style={{ color: '#7c3aed' }} />
            <span>ប្រវត្តិកែប្រែប្រព័ន្ធ (Audit Log)</span>
          </h1>
          <p style={{ margin: '0.35rem 0 0 0', color: 'var(--text-secondary)', fontSize: '0.92rem' }}>
            កត់ត្រាតែទិន្នន័យសំខាន់ៗ (សិស្ស ការបង់ប្រាក់ វិក្កយបត្រ ថ្នាក់រៀន គ្រូ វគ្គសិក្សា និងការកំណត់សំខាន់) — មិនរួមបញ្ចូលពិន្ទុ វត្តមាន និងកំណត់ត្រាទូទៅ
          </p>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.55rem', alignItems: 'center' }}>
          <button
            type="button"
            onClick={() => void loadInitialLogs()}
            disabled={loading}
            className="btn btn-outline"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', padding: '0.55rem 0.95rem' }}
          >
            <AppIcon name="refresh-cw" size={15} />
            <span>{loading ? 'កំពុងផ្ទុក...' : 'ផ្ទុកឡើងវិញ'}</span>
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filteredLogs.length === 0}
            className="btn btn-primary"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', padding: '0.55rem 1rem' }}
          >
            <AppIcon name="download" size={15} />
            <span>ទាញយក CSV ({filteredLogs.length})</span>
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
          gap: '0.8rem',
        }}
      >
        <div className="glass-panel" style={{ padding: '1rem 1.15rem', borderLeft: '4px solid #3b82f6' }}>
          <div style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)' }}>សកម្មភាពថ្ងៃនេះ</div>
          <div style={{ fontSize: '1.65rem', fontWeight: 800, color: '#2563eb', marginTop: '0.2rem' }}>
            {kpiStats.todayCount}
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>កាលបរិច្ឆេទ {todayKey}</div>
        </div>

        <div className="glass-panel" style={{ padding: '1rem 1.15rem', borderLeft: '4px solid #16a34a' }}>
          <div style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)' }}>កែ/លុប ការបង់ប្រាក់</div>
          <div style={{ fontSize: '1.65rem', fontWeight: 800, color: '#16a34a', marginTop: '0.2rem' }}>
            {kpiStats.financeChanges}
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>វិក្កយបត្រ & បង់ប្រាក់ប្រចាំខែ</div>
        </div>

        <div className="glass-panel" style={{ padding: '1rem 1.15rem', borderLeft: '4px solid #0ea5e9' }}>
          <div style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)' }}>កែ/លុប ព័ត៌មានសិស្ស</div>
          <div style={{ fontSize: '1.65rem', fontWeight: 800, color: '#0284c7', marginTop: '0.2rem' }}>
            {kpiStats.studentChanges}
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>ប្តូរថ្លៃសិក្សា ថ្នាក់ និងស្ថានភាព</div>
        </div>

        <div className="glass-panel" style={{ padding: '1rem 1.15rem', borderLeft: '4px solid #ef4444' }}>
          <div style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)' }}>ការលុបសរុប</div>
          <div style={{ fontSize: '1.65rem', fontWeight: 800, color: '#dc2626', marginTop: '0.2rem' }}>
            {kpiStats.totalDeletes}
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
            {kpiStats.restorableDeletes} កំណត់ត្រាអាចស្តារឡើងវិញ
          </div>
        </div>
      </div>

      {/* Filters Panel */}
      <div className="glass-panel" style={{ padding: '0.9rem 1rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
        {/* Focus Chips */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem', alignItems: 'center' }}>
          {FOCUS_CHIPS.map((chip) => {
            const active = focusFilter === chip.key;
            return (
              <button
                key={chip.key}
                type="button"
                onClick={() => setFocusFilter(chip.key)}
                style={{
                  padding: '0.38rem 0.8rem',
                  borderRadius: '999px',
                  border: active ? '1px solid #7c3aed' : '1px solid var(--border-color)',
                  background: active ? '#7c3aed' : 'var(--main-bg)',
                  color: active ? '#ffffff' : 'var(--text-primary)',
                  fontSize: '0.8rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                {chip.label}
              </button>
            );
          })}
        </div>

        {/* Search & Dropdowns */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.55rem', alignItems: 'center' }}>
          <div style={{ flex: '1 1 240px', position: 'relative' }}>
            <input
              type="text"
              className="input-field"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ស្វែងរកតាមឈ្មោះសិស្ស លេខវិក្កយបត្រ អ្នកធ្វើ មូលហេតុ ឬតម្លៃប្តូរ..."
              style={{ paddingRight: '2.1rem', background: 'var(--main-bg)' }}
            />
            <SearchClearButton
              visible={Boolean(searchQuery)}
              onClear={() => setSearchQuery('')}
              title="សម្អាតការស្វែងរក"
            />
          </div>

          <CustomSelectDropdown
            value={filterModule}
            onChange={setFilterModule}
            options={moduleOptions}
            searchable={moduleOptions.length > 8}
            style={{ width: 'auto', minWidth: '170px', background: 'var(--main-bg)', padding: '0.48rem 0.75rem' }}
          />

          <CustomSelectDropdown
            value={filterAction}
            onChange={setFilterAction}
            searchable={false}
            options={[
              { value: 'all', label: 'សកម្មភាពទាំងអស់' },
              { value: 'create', label: 'បង្កើតថ្មី (Create)' },
              { value: 'update', label: 'កែប្រែ (Update)' },
              { value: 'delete', label: 'លុប (Delete)' },
              { value: 'restore', label: 'ស្តារឡើងវិញ (Restore)' },
            ]}
            style={{ width: 'auto', minWidth: '165px', background: 'var(--main-bg)', padding: '0.48rem 0.75rem' }}
          />

          <CustomSelectDropdown
            value={filterActor}
            onChange={setFilterActor}
            options={actorOptions}
            searchable={actorOptions.length > 8}
            style={{ width: 'auto', minWidth: '160px', background: 'var(--main-bg)', padding: '0.48rem 0.75rem' }}
          />

          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
            <input
              type="date"
              className="input-field"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              title="ចាប់ពីថ្ងៃ"
              style={{ width: 'auto', background: 'var(--main-bg)', padding: '0.44rem 0.6rem', fontSize: '0.84rem' }}
            />
            <span style={{ color: 'var(--text-secondary)', fontSize: '0.82rem' }}>ដល់</span>
            <input
              type="date"
              className="input-field"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              title="ដល់ថ្ងៃ"
              style={{ width: 'auto', background: 'var(--main-bg)', padding: '0.44rem 0.6rem', fontSize: '0.84rem' }}
            />
            {(dateFrom || dateTo) && (
              <button
                type="button"
                onClick={() => {
                  setDateFrom('');
                  setDateTo('');
                }}
                className="btn btn-outline"
                style={{ padding: '0.4rem 0.65rem', fontSize: '0.78rem' }}
              >
                លុបថ្ងៃ
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Timeline Feed */}
      {loading ? (
        <div className="glass-panel" style={{ padding: '3rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
          កំពុងទាញយកទិន្នន័យ Audit Log...
        </div>
      ) : error ? (
        <div className="glass-panel" style={{ padding: '2.5rem', textAlign: 'center', color: '#ef4444', fontWeight: 600 }}>
          {error}
        </div>
      ) : filteredLogs.length === 0 ? (
        <div className="glass-panel" style={{ padding: '3rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
          មិនមានកំណត់ត្រាប្រវត្តិកែប្រែត្រូវនឹងលក្ខខណ្ឌស្វែងរកទេ។
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          {filteredLogs.map((log) => (
            <AuditLogEntryCard
              key={log.id}
              log={log}
              canRestore
              isRestoring={restoringId === log.id}
              onRestore={handleRestore}
            />
          ))}
        </div>
      )}

      {/* Load More Pagination */}
      {hasMore && !loading && (
        <div style={{ display: 'flex', justifyContent: 'center', padding: '0.5rem 0 1.5rem' }}>
          <button
            type="button"
            onClick={() => void handleLoadMore()}
            disabled={loadingMore}
            className="btn btn-outline"
            style={{ padding: '0.6rem 1.5rem', fontWeight: 700 }}
          >
            {loadingMore ? 'កំពុងផ្ទុកបន្ថែម...' : 'ផ្ទុកកំណត់ត្រាចាស់ៗបន្ថែម'}
          </button>
        </div>
      )}
    </div>
  );
}

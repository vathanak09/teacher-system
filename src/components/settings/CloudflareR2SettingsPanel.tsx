"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppIcon } from '@/components/AppIcons';
import { useConfirm } from '@/components/ConfirmDialog';
import type { SortRule } from '@/components/MultiSortDropdown';
import ColumnHeaderControl, { ActiveColumnFiltersBar } from '@/components/table/ColumnHeaderControl';
import {
  applyColumnFilters,
  extractCascadingColumnOptions,
  setColumnFilterValues,
  sortRowsByRules,
  type ColumnFiltersMap,
} from '@/utils/tableColumnFilter';
import {
  deleteR2File,
  getR2ConnectionStatus,
  listR2Files,
  type R2StatusResponse,
  type R2StoredFileItem,
  uploadFileToR2,
} from '@/services/db/StorageService';

const FOLDER_PRESETS = [
  { key: 'general_files', label: 'ឯកសារទូទៅ (general_files)' },
  { key: 'school_documents', label: 'ឯកសារសាលា (school_documents)' },
  { key: 'lesson_materials', label: 'ឯកសារមេរៀន (lesson_materials)' },
  { key: 'student_records', label: 'ឯកសារសិស្ស (student_records)' },
  { key: 'backup_archives', label: 'បម្រុងទុក (backup_archives)' },
];

const ENV_TEMPLATE = `# Cloudflare R2 Storage (S3-compatible)
R2_ACCOUNT_ID=your_cloudflare_account_id
R2_ACCESS_KEY_ID=your_r2_access_key_id
R2_SECRET_ACCESS_KEY=your_r2_secret_access_key
R2_BUCKET_NAME=your_bucket_name
R2_PUBLIC_URL=`;

const R2_CORS_TEMPLATE = `[
  {
    "AllowedOrigins": ["http://localhost:3000", "https://your-domain.com"],
    "AllowedMethods": ["GET", "PUT", "POST", "HEAD"],
    "AllowedHeaders": ["*"],
    "ExposeHeaders": ["ETag"],
    "MaxAgeSeconds": 3600
  }
]`;

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function formatDateTime(iso: string | null): string {
  if (!iso) return '—';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '—';
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(dt);
}

interface CloudflareR2SettingsPanelProps {
  onNotify?: (msg: string) => void;
}

export default function CloudflareR2SettingsPanel({
  onNotify,
}: CloudflareR2SettingsPanelProps) {
  const confirmDialog = useConfirm();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [status, setStatus] = useState<R2StatusResponse | null>(null);
  const [isLoadingStatus, setIsLoadingStatus] = useState(true);
  const [isTesting, setIsTesting] = useState(false);

  const [prefix, setPrefix] = useState<string>('');
  const [uploadFolder, setUploadFolder] = useState<string>('general_files');
  const [files, setFiles] = useState<R2StoredFileItem[]>([]);
  const [folders, setFolders] = useState<string[]>([]);
  const [isLoadingFiles, setIsLoadingFiles] = useState(false);
  const [filesError, setFilesError] = useState<string | null>(null);

  const [isUploading, setIsUploading] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [deletingKey, setDeletingKey] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [showSetupGuide, setShowSetupGuide] = useState(false);
  const [r2SortRules, setR2SortRules] = useState<SortRule[]>([
    { field: 'lastModified', order: 'desc' },
  ]);
  const [r2ColFilters, setR2ColFilters] = useState<ColumnFiltersMap>({});

  const r2ColExtractors = useMemo(
    (): Record<string, (item: R2StoredFileItem) => unknown> => ({
      fileName: (item) => item.fileName || '',
      sizeBytes: (item) => formatBytes(item.sizeBytes),
      lastModified: (item) => formatDateTime(item.lastModified),
    }),
    []
  );

  const displayedFiles = useMemo(() => {
    const filtered = applyColumnFilters(files, r2ColFilters, r2ColExtractors);
    return sortRowsByRules(filtered, r2SortRules, (item, field) => {
      if (field === 'sizeBytes') return item.sizeBytes || 0;
      if (field === 'lastModified') return item.lastModified ? Date.parse(item.lastModified) : 0;
      return item.fileName || '';
    });
  }, [files, r2ColFilters, r2ColExtractors, r2SortRules]);

  const loadFiles = useCallback(async (nextPrefix: string) => {
    setIsLoadingFiles(true);
    setFilesError(null);
    try {
      const data = await listR2Files({ prefix: nextPrefix, limit: 150 });
      setFiles(data.files || []);
      setFolders(data.folders || []);
    } catch (err: unknown) {
      const e = err as { message?: string };
      setFilesError(e?.message || 'មិនអាចទាញបញ្ជីឯកសារ R2 បានទេ');
      setFiles([]);
      setFolders([]);
    } finally {
      setIsLoadingFiles(false);
    }
  }, []);

  const refreshStatusAndTest = useCallback(
    async (withLiveTest: boolean) => {
      if (withLiveTest) {
        setIsTesting(true);
      } else {
        setIsLoadingStatus(true);
      }
      try {
        const res = await getR2ConnectionStatus(withLiveTest);
        setStatus(res);
        if (withLiveTest && res.connected) {
          onNotify?.(`ភ្ជាប់ Cloudflare R2 (${res.bucketName}) បានជោគជ័យ!`);
        }
        if (res.configured) {
          await loadFiles(prefix);
        }
      } catch (err: unknown) {
        const e = err as { message?: string };
        setStatus((prev) =>
          prev
            ? { ...prev, connected: false, error: e?.message || 'Test failed' }
            : null
        );
      } finally {
        setIsLoadingStatus(false);
        setIsTesting(false);
      }
    },
    [loadFiles, onNotify, prefix]
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await getR2ConnectionStatus(true);
        if (cancelled) return;
        setStatus(res);
        if (res.configured) {
          const data = await listR2Files({ prefix: '', limit: 150 });
          if (cancelled) return;
          setFiles(data.files || []);
          setFolders(data.folders || []);
        }
      } catch (err: unknown) {
        if (cancelled) return;
        const e = err as { message?: string };
        setStatus((prev) =>
          prev ? { ...prev, connected: false, error: e?.message || 'Test failed' } : null
        );
      } finally {
        if (!cancelled) setIsLoadingStatus(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const handlePrefixChange = async (nextPrefix: string) => {
    setPrefix(nextPrefix);
    if (nextPrefix) {
      setUploadFolder(nextPrefix.replace(/\/+$/, ''));
    }
    if (status?.configured) {
      await loadFiles(nextPrefix);
    }
  };

  const handleUploadFiles = async (selectedList: FileList | File[] | null) => {
    if (!selectedList || selectedList.length === 0) return;
    if (!status?.configured) {
      onNotify?.('សូមបំពេញ Cloudflare R2 keys ក្នុង .env.local ជាមុនសិន!');
      return;
    }

    const list = Array.from(selectedList);
    setIsUploading(true);
    let successCount = 0;
    try {
      for (const f of list) {
        await uploadFileToR2(f, {
          folder: uploadFolder.trim() || 'general_files',
          fileName: f.name,
        });
        successCount += 1;
      }
      onNotify?.(`បាន Upload ${successCount} ឯកសារទៅ Cloudflare R2 ដោយជោគជ័យ!`);
      await loadFiles(prefix);
    } catch (err: unknown) {
      const e = err as { message?: string };
      setFilesError(e?.message || 'Upload ទៅ Cloudflare R2 បរាជ័យ');
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDelete = async (item: R2StoredFileItem) => {
    const ok = await confirmDialog(
      `តើអ្នកពិតជាចង់លុបឯកសារ "${item.fileName}" ចេញពី Cloudflare R2 មែនទេ?`
    );
    if (!ok) return;

    setDeletingKey(item.key);
    try {
      await deleteR2File(item.key);
      setFiles((prev) => prev.filter((f) => f.key !== item.key));
      onNotify?.(`បានលុប "${item.fileName}" ពី R2!`);
    } catch (err: unknown) {
      const e = err as { message?: string };
      setFilesError(e?.message || 'លុបឯកសារពី R2 បរាជ័យ');
    } finally {
      setDeletingKey(null);
    }
  };

  const handleCopyText = async (text: string, keyTag: string) => {
    try {
      const absolute =
        text.startsWith('/') && typeof window !== 'undefined'
          ? `${window.location.origin}${text}`
          : text;
      await navigator.clipboard.writeText(absolute);
      setCopiedKey(keyTag);
      window.setTimeout(() => {
        setCopiedKey((curr) => (curr === keyTag ? null : curr));
      }, 2000);
      onNotify?.('បានចម្លងរួចរាល់!');
    } catch {
      onNotify?.('មិនអាចចម្លងបានទេ');
    }
  };

  const isConnected = Boolean(status?.configured && status?.connected);

  const envRows: { key: string; label: string; value: string; optional?: boolean }[] = [
    {
      key: 'R2_ACCOUNT_ID',
      label: 'Account ID',
      value: status?.accountIdMasked || '',
    },
    {
      key: 'R2_BUCKET_NAME',
      label: 'Bucket Name',
      value: status?.bucketName || '',
    },
    {
      key: 'R2_ACCESS_KEY_ID',
      label: 'Access Key ID',
      value: status?.accessKeyMasked || '',
    },
    {
      key: 'R2_SECRET_ACCESS_KEY',
      label: 'Secret Access Key',
      value: status?.configured
        ? '••••••••'
        : status?.missingKeys.includes('R2_SECRET_ACCESS_KEY')
          ? ''
          : '••••••••',
    },
    {
      key: 'R2_PUBLIC_URL',
      label: 'Public URL (r2.dev / Custom Domain)',
      value: status?.publicUrl || '',
      optional: true,
    },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.2rem' }}>
      {/* 1. Connection Overview Card */}
      <div
        className="glass-panel"
        style={{
          padding: '1.25rem 1.35rem',
          borderRadius: '16px',
          display: 'flex',
          flexDirection: 'column',
          gap: '1rem',
        }}
      >
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.8rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.8rem' }}>
            <div
              style={{
                width: '44px',
                height: '44px',
                borderRadius: '12px',
                background: 'rgba(249, 115, 22, 0.14)',
                color: '#ea580c',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <AppIcon name="package" size={22} />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                <h2 style={{ margin: 0, fontSize: '1.08rem', fontWeight: 800 }}>
                  ការភ្ជាប់ Cloudflare R2 Storage
                </h2>
                {isLoadingStatus ? (
                  <span
                    style={{
                      padding: '0.16rem 0.55rem',
                      borderRadius: '999px',
                      fontSize: '0.72rem',
                      fontWeight: 700,
                      background: 'var(--main-bg)',
                      color: 'var(--text-secondary)',
                    }}
                  >
                    កំពុងពិនិត្យ...
                  </span>
                ) : isConnected ? (
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.28rem',
                      padding: '0.16rem 0.6rem',
                      borderRadius: '999px',
                      fontSize: '0.73rem',
                      fontWeight: 800,
                      background: 'rgba(16, 185, 129, 0.14)',
                      color: '#059669',
                    }}
                  >
                    <AppIcon name="check-circle" size={13} />
                    <span>
                      បានភ្ជាប់ ({status?.bucketName})
                      {typeof status?.latencyMs === 'number' ? ` · ${status.latencyMs}ms` : ''}
                    </span>
                  </span>
                ) : (
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.28rem',
                      padding: '0.16rem 0.6rem',
                      borderRadius: '999px',
                      fontSize: '0.73rem',
                      fontWeight: 800,
                      background: 'rgba(245, 158, 11, 0.16)',
                      color: '#d97706',
                    }}
                  >
                    <AppIcon name="alert-triangle" size={13} />
                    <span>មិនទាន់ភ្ជាប់ពេញលេញ</span>
                  </span>
                )}
              </div>
              <p style={{ margin: '0.22rem 0 0 0', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                ប្រព័ន្ធទុកឯកសារបន្ថែម (PDF, រូបភាព, ឯកសារសាលា, វីដេអូ ឬ Backup) ដោយរក្សាទុកសោសម្ងាត់ក្នុង <code>.env.local</code> (Server-only)
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
            <button
              type="button"
              onClick={() => setShowSetupGuide((prev) => !prev)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem',
                padding: '0.48rem 0.85rem',
                borderRadius: '10px',
                borderWidth: '1px',
                borderStyle: 'solid',
                borderColor: showSetupGuide ? '#4f46e5' : 'var(--border-color)',
                background: showSetupGuide ? 'rgba(79, 70, 229, 0.12)' : 'var(--main-bg)',
                color: showSetupGuide ? '#4f46e5' : 'var(--text-primary)',
                fontSize: '0.8rem',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              <AppIcon name="book-open" size={14} />
              <span>របៀបដាក់ Keys & CORS</span>
            </button>

            <button
              type="button"
              disabled={isTesting}
              onClick={() => refreshStatusAndTest(true)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem',
                padding: '0.48rem 0.92rem',
                borderRadius: '10px',
                border: 'none',
                background: 'linear-gradient(135deg, #ea580c, #d97706)',
                color: '#ffffff',
                fontSize: '0.8rem',
                fontWeight: 800,
                cursor: isTesting ? 'wait' : 'pointer',
                opacity: isTesting ? 0.72 : 1,
              }}
            >
              <AppIcon name="refresh-cw" size={14} />
              <span>{isTesting ? 'កំពុងសាកល្បង...' : 'សាកល្បងភ្ជាប់ R2'}</span>
            </button>
          </div>
        </div>

        {/* Status Pills Grid for Env Vars */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
            gap: '0.55rem',
          }}
        >
          {envRows.map((row) => {
            const ok = Boolean(row.value);
            return (
              <div
                key={row.key}
                style={{
                  padding: '0.58rem 0.75rem',
                  borderRadius: '10px',
                  background: 'var(--main-bg)',
                  borderWidth: '1px',
                  borderStyle: 'solid',
                  borderColor: ok
                    ? 'rgba(16, 185, 129, 0.35)'
                    : row.optional
                      ? 'var(--border-color)'
                      : 'rgba(245, 158, 11, 0.4)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '2px',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '0.35rem',
                  }}
                >
                  <code style={{ fontSize: '0.72rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                    {row.key}
                  </code>
                  <span
                    style={{
                      fontSize: '0.67rem',
                      fontWeight: 800,
                      padding: '0.06rem 0.42rem',
                      borderRadius: '999px',
                      background: ok
                        ? 'rgba(16, 185, 129, 0.14)'
                        : row.optional
                          ? 'rgba(100, 116, 139, 0.14)'
                          : 'rgba(245, 158, 11, 0.16)',
                      color: ok ? '#059669' : row.optional ? 'var(--text-secondary)' : '#d97706',
                    }}
                  >
                    {ok ? 'រួចរាល់' : row.optional ? 'ស្រេចចិត្ត' : 'ខ្វះ'}
                  </span>
                </div>
                <div
                  style={{
                    fontSize: '0.72rem',
                    color: 'var(--text-secondary)',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {row.value || row.label}
                </div>
              </div>
            );
          })}
        </div>

        {/* Connection Error Alert */}
        {status?.error && (
          <div
            style={{
              padding: '0.7rem 0.9rem',
              borderRadius: '10px',
              background: 'rgba(239, 68, 68, 0.1)',
              borderWidth: '1px',
              borderStyle: 'solid',
              borderColor: 'rgba(239, 68, 68, 0.35)',
              color: '#dc2626',
              fontSize: '0.8rem',
              fontWeight: 700,
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
            }}
          >
            <AppIcon name="alert-triangle" size={16} />
            <span>{status.error}</span>
          </div>
        )}

        {/* Setup Guide & Copyable Snippets */}
        {(showSetupGuide || !status?.configured) && (
          <div
            style={{
              padding: '0.9rem 1rem',
              borderRadius: '12px',
              background: 'var(--main-bg)',
              borderWidth: '1px',
              borderStyle: 'solid',
              borderColor: 'var(--border-color)',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.75rem',
            }}
          >
            <div style={{ fontSize: '0.85rem', fontWeight: 800, color: 'var(--text-primary)' }}>
              ជំហានបញ្ចូល Cloudflare R2 Keys ចូលឯកសារ <code>.env.local</code>
            </div>
            <ol
              style={{
                margin: 0,
                paddingLeft: '1.25rem',
                fontSize: '0.78rem',
                color: 'var(--text-secondary)',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.32rem',
                lineHeight: 1.5,
              }}
            >
              <li>
                ចូលទៅ <strong>Cloudflare Dashboard → R2 Object Storage</strong> ហើយយក <strong>Account ID</strong> និងឈ្មោះ <strong>Bucket</strong> របស់អ្នក។
              </li>
              <li>
                ចូល <strong>Manage R2 API Tokens → Create API Token</strong> ជ្រើសសិទ្ធិ <strong>Object Read &amp; Write</strong> ដើម្បីយក <code>Access Key ID</code> និង <code>Secret Access Key</code>។
              </li>
              <li>
                បើកឯកសារ <code>.env.local</code> ក្នុងគម្រោង ហើយបំពេញតម្លៃខាងក្រោម (រួច Restart server ប្រសិនបើទើបបន្ថែមថ្មី) ឬទាញយកដោយសុវត្ថិភាពតាម <code>/api/r2/file</code> ទោះបីមិនបើក Public URL ក៏ដោយ។
              </li>
            </ol>

            <div style={{ position: 'relative' }}>
              <pre
                style={{
                  margin: 0,
                  padding: '0.75rem 0.9rem',
                  borderRadius: '9px',
                  background: '#0f172a',
                  color: '#e2e8f0',
                  fontSize: '0.75rem',
                  overflowX: 'auto',
                }}
              >
                {ENV_TEMPLATE}
              </pre>
              <button
                type="button"
                onClick={() => handleCopyText(ENV_TEMPLATE, '__env__')}
                style={{
                  position: 'absolute',
                  top: '0.45rem',
                  right: '0.45rem',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.28rem',
                  padding: '0.26rem 0.58rem',
                  borderRadius: '7px',
                  border: 'none',
                  background: 'rgba(255, 255, 255, 0.16)',
                  color: '#ffffff',
                  fontSize: '0.71rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                <AppIcon name={copiedKey === '__env__' ? 'check' : 'copy'} size={12} />
                <span>{copiedKey === '__env__' ? 'បានចម្លង!' : 'ចម្លង .env'}</span>
              </button>
            </div>

            {showSetupGuide && (
              <div>
                <div
                  style={{
                    fontSize: '0.76rem',
                    fontWeight: 700,
                    color: 'var(--text-secondary)',
                    marginBottom: '0.32rem',
                  }}
                >
                  CORS Policy (សម្រាប់ពេលអនាគតបើចង់ Upload ឯកសារធំៗ &gt; 50MB ពី Browser ផ្ទាល់តាម Presigned URL)៖
                </div>
                <div style={{ position: 'relative' }}>
                  <pre
                    style={{
                      margin: 0,
                      padding: '0.7rem 0.9rem',
                      borderRadius: '9px',
                      background: '#0f172a',
                      color: '#cbd5e1',
                      fontSize: '0.72rem',
                      overflowX: 'auto',
                    }}
                  >
                    {R2_CORS_TEMPLATE}
                  </pre>
                  <button
                    type="button"
                    onClick={() => handleCopyText(R2_CORS_TEMPLATE, '__cors__')}
                    style={{
                      position: 'absolute',
                      top: '0.45rem',
                      right: '0.45rem',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.28rem',
                      padding: '0.26rem 0.58rem',
                      borderRadius: '7px',
                      border: 'none',
                      background: 'rgba(255, 255, 255, 0.16)',
                      color: '#ffffff',
                      fontSize: '0.71rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    <AppIcon name={copiedKey === '__cors__' ? 'check' : 'copy'} size={12} />
                    <span>{copiedKey === '__cors__' ? 'បានចម្លង!' : 'ចម្លង CORS'}</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* 2. R2 File Vault & Test Uploader */}
      <div
        className="glass-panel"
        style={{
          padding: '1.25rem 1.35rem',
          borderRadius: '16px',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.95rem',
          opacity: status?.configured ? 1 : 0.72,
        }}
      >
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.7rem',
          }}
        >
          <div>
            <h3 style={{ margin: 0, fontSize: '0.98rem', fontWeight: 800 }}>
              ឃ្លាំងផ្ទុកឯកសារ Cloudflare R2 (File Vault &amp; Test Upload)
            </h3>
            <p style={{ margin: '0.18rem 0 0 0', fontSize: '0.77rem', color: 'var(--text-secondary)' }}>
              {status?.endpointHost ? `Endpoint: ${status.endpointHost}` : 'ត្រៀម Upload និងគ្រប់គ្រងឯកសារផ្សេងៗតាមថត'}
            </p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
            <button
              type="button"
              disabled={!status?.configured || isLoadingFiles}
              onClick={() => loadFiles(prefix)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.32rem',
                padding: '0.42rem 0.78rem',
                borderRadius: '9px',
                borderWidth: '1px',
                borderStyle: 'solid',
                borderColor: 'var(--border-color)',
                background: 'var(--main-bg)',
                color: 'var(--text-primary)',
                fontSize: '0.78rem',
                fontWeight: 700,
                cursor: status?.configured ? 'pointer' : 'not-allowed',
              }}
            >
              <AppIcon name="refresh-cw" size={14} />
              <span>ផ្ទុកបញ្ជីឡើងវិញ</span>
            </button>

            <input
              ref={fileInputRef}
              type="file"
              multiple
              style={{ display: 'none' }}
              onChange={(e) => handleUploadFiles(e.target.files)}
            />
            <button
              type="button"
              disabled={!status?.configured || isUploading}
              onClick={() => fileInputRef.current?.click()}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem',
                padding: '0.45rem 0.88rem',
                borderRadius: '9px',
                border: 'none',
                background: 'linear-gradient(135deg, #0d9488, #0284c7)',
                color: '#ffffff',
                fontSize: '0.8rem',
                fontWeight: 800,
                cursor: status?.configured && !isUploading ? 'pointer' : 'not-allowed',
              }}
            >
              <AppIcon name="upload" size={14} />
              <span>{isUploading ? 'កំពុង Upload...' : 'Upload ឯកសារទៅ R2'}</span>
            </button>
          </div>
        </div>

        {/* Upload Folder & Drag Drop Area */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            if (status?.configured) setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            handleUploadFiles(e.dataTransfer?.files || null);
          }}
          style={{
            padding: '0.85rem 1rem',
            borderRadius: '12px',
            borderWidth: '1.5px',
            borderStyle: 'dashed',
            borderColor: isDragging ? '#0d9488' : 'var(--border-color)',
            background: isDragging ? 'rgba(13, 148, 136, 0.08)' : 'var(--main-bg)',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.75rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '0.77rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
              ថតរក្សាទុក (Folder)៖
            </span>
            <select
              value={FOLDER_PRESETS.some((p) => p.key === uploadFolder) ? uploadFolder : '__custom__'}
              onChange={(e) => {
                if (e.target.value !== '__custom__') {
                  setUploadFolder(e.target.value);
                }
              }}
              style={{
                padding: '0.38rem 0.62rem',
                borderRadius: '8px',
                borderWidth: '1px',
                borderStyle: 'solid',
                borderColor: 'var(--border-color)',
                background: 'var(--card-bg)',
                color: 'var(--text-primary)',
                fontSize: '0.78rem',
                fontWeight: 700,
              }}
            >
              {FOLDER_PRESETS.map((p) => (
                <option key={p.key} value={p.key}>
                  {p.label}
                </option>
              ))}
              <option value="__custom__">ឈ្មោះថតផ្ទាល់ខ្លួន...</option>
            </select>
            <input
              type="text"
              value={uploadFolder}
              onChange={(e) => setUploadFolder(e.target.value)}
              placeholder="general_files"
              style={{
                width: '170px',
                padding: '0.38rem 0.6rem',
                borderRadius: '8px',
                borderWidth: '1px',
                borderStyle: 'solid',
                borderColor: 'var(--border-color)',
                background: 'var(--card-bg)',
                color: 'var(--text-primary)',
                fontSize: '0.78rem',
              }}
            />
          </div>

          <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
            អូសឯកសារទម្លាក់ទីនេះ ឬចុច Upload (អតិបរមា 50MB/ឯកសារ)
          </div>
        </div>

        {/* Folder Navigation Pills */}
        {status?.configured && (
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.38rem' }}>
            <button
              type="button"
              onClick={() => handlePrefixChange('')}
              style={{
                padding: '0.3rem 0.68rem',
                borderRadius: '999px',
                borderWidth: '1px',
                borderStyle: 'solid',
                borderColor: prefix === '' ? '#4f46e5' : 'var(--border-color)',
                background: prefix === '' ? 'rgba(79, 70, 229, 0.14)' : 'var(--main-bg)',
                color: prefix === '' ? '#4f46e5' : 'var(--text-primary)',
                fontSize: '0.74rem',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              ថតដើម (Root)
            </button>
            {prefix && (
              <button
                type="button"
                onClick={() => {
                  const parts = prefix.replace(/\/+$/, '').split('/');
                  parts.pop();
                  handlePrefixChange(parts.length > 0 ? `${parts.join('/')}/` : '');
                }}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.24rem',
                  padding: '0.3rem 0.68rem',
                  borderRadius: '999px',
                  borderWidth: '1px',
                  borderStyle: 'solid',
                  borderColor: 'var(--border-color)',
                  background: 'var(--main-bg)',
                  color: 'var(--text-primary)',
                  fontSize: '0.74rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                <AppIcon name="chevron-left" size={12} />
                <span>ថយក្រោយ ({prefix})</span>
              </button>
            )}
            {folders.map((folderPrefix) => (
              <button
                key={folderPrefix}
                type="button"
                onClick={() => handlePrefixChange(folderPrefix)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.28rem',
                  padding: '0.3rem 0.68rem',
                  borderRadius: '999px',
                  borderWidth: '1px',
                  borderStyle: 'solid',
                  borderColor: 'var(--border-color)',
                  background: 'var(--main-bg)',
                  color: 'var(--text-primary)',
                  fontSize: '0.74rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                <AppIcon name="folder" size={13} style={{ color: '#f59e0b' }} />
                <span>{folderPrefix.replace(/\/$/, '')}</span>
              </button>
            ))}
          </div>
        )}

        {filesError && (
          <div
            style={{
              padding: '0.65rem 0.85rem',
              borderRadius: '10px',
              background: 'rgba(239, 68, 68, 0.1)',
              color: '#dc2626',
              fontSize: '0.78rem',
              fontWeight: 700,
            }}
          >
            {filesError}
          </div>
        )}

        {/* Files Table */}
        {status?.configured && (
          <div>
            <ActiveColumnFiltersBar
              filters={r2ColFilters}
              labels={{
                fileName: 'ឈ្មោះឯកសារ',
                sizeBytes: 'ទំហំ',
                lastModified: 'កែប្រែចុងក្រោយ',
              }}
              onRemoveKey={(key) =>
                setR2ColFilters((prev) => setColumnFilterValues(prev, key, []))
              }
              onClearAll={() => setR2ColFilters({})}
            />
            <div style={{ overflowX: 'auto' }}>
            {isLoadingFiles ? (
              <div style={{ padding: '1.5rem', textAlign: 'center', color: 'var(--text-secondary)', fontSize: '0.84rem' }}>
                កំពុងទាញបញ្ជីឯកសារពី Cloudflare R2...
              </div>
            ) : files.length === 0 ? (
              <div
                style={{
                  padding: '1.6rem 1rem',
                  textAlign: 'center',
                  borderRadius: '12px',
                  background: 'var(--main-bg)',
                  color: 'var(--text-secondary)',
                  fontSize: '0.82rem',
                }}
              >
                {folders.length > 0
                  ? 'សូមជ្រើសរើសថតខាងលើ ឬ Upload ឯកសារថ្មីចូលថតនេះ'
                  : 'មិនទាន់មានឯកសារនៅទីនេះនៅឡើយទេ។ សាកល្បង Upload ឯកសារដំបូងខាងលើ!'}
              </div>
            ) : (
              <table
                style={{
                  width: '100%',
                  borderCollapse: 'collapse',
                  fontSize: '0.8rem',
                }}
              >
                <thead>
                  <tr
                    style={{
                      borderBottomWidth: '1px',
                      borderBottomStyle: 'solid',
                      borderBottomColor: 'var(--border-color)',
                      color: 'var(--text-secondary)',
                      textAlign: 'left',
                    }}
                  >
                    <th style={{ padding: '0.52rem 0.6rem', fontWeight: 700 }}>
                      <ColumnHeaderControl
                        label="ឈ្មោះឯកសារ"
                        sortField="fileName"
                        sortRules={r2SortRules}
                        onSortRulesChange={setR2SortRules}
                        filterOptions={extractCascadingColumnOptions(files, r2ColFilters, 'fileName', r2ColExtractors)}
                        selectedValues={r2ColFilters.fileName || []}
                        onFilterChange={(vals) => setR2ColFilters((prev) => setColumnFilterValues(prev, 'fileName', vals))}
                      />
                    </th>
                    <th style={{ padding: '0.52rem 0.6rem', fontWeight: 700, whiteSpace: 'nowrap' }}>
                      <ColumnHeaderControl
                        label="ទំហំ"
                        sortField="sizeBytes"
                        sortRules={r2SortRules}
                        onSortRulesChange={setR2SortRules}
                        sortType="number"
                        filterOptions={extractCascadingColumnOptions(files, r2ColFilters, 'sizeBytes', r2ColExtractors)}
                        selectedValues={r2ColFilters.sizeBytes || []}
                        onFilterChange={(vals) => setR2ColFilters((prev) => setColumnFilterValues(prev, 'sizeBytes', vals))}
                      />
                    </th>
                    <th style={{ padding: '0.52rem 0.6rem', fontWeight: 700, whiteSpace: 'nowrap' }}>
                      <ColumnHeaderControl
                        label="កែប្រែចុងក្រោយ"
                        sortField="lastModified"
                        sortRules={r2SortRules}
                        onSortRulesChange={setR2SortRules}
                        sortType="date"
                        filterOptions={extractCascadingColumnOptions(files, r2ColFilters, 'lastModified', r2ColExtractors)}
                        selectedValues={r2ColFilters.lastModified || []}
                        onFilterChange={(vals) => setR2ColFilters((prev) => setColumnFilterValues(prev, 'lastModified', vals))}
                      />
                    </th>
                    <th style={{ padding: '0.52rem 0.6rem', fontWeight: 700, textAlign: 'right' }}>សកម្មភាព</th>
                  </tr>
                </thead>
                <tbody>
                  {displayedFiles.map((item) => {
                    const preferredLink = item.publicUrl || item.proxyUrl;
                    return (
                      <tr
                        key={item.key}
                        style={{
                          borderBottomWidth: '1px',
                          borderBottomStyle: 'solid',
                          borderBottomColor: 'var(--border-color)',
                        }}
                      >
                        <td style={{ padding: '0.55rem 0.6rem' }}>
                          <div style={{ fontWeight: 700, color: 'var(--text-primary)' }}>
                            {item.fileName}
                          </div>
                          <div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)' }}>
                            {item.key}
                          </div>
                        </td>
                        <td style={{ padding: '0.55rem 0.6rem', whiteSpace: 'nowrap', color: 'var(--text-secondary)', fontWeight: 600 }}>
                          {formatBytes(item.sizeBytes)}
                        </td>
                        <td style={{ padding: '0.55rem 0.6rem', whiteSpace: 'nowrap', color: 'var(--text-secondary)', fontSize: '0.74rem' }}>
                          {formatDateTime(item.lastModified)}
                        </td>
                        <td style={{ padding: '0.55rem 0.6rem', textAlign: 'right', whiteSpace: 'nowrap' }}>
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.32rem' }}>
                            <a
                              href={preferredLink}
                              target="_blank"
                              rel="noopener noreferrer"
                              title="បើកមើលឯកសារ"
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '0.24rem',
                                padding: '0.28rem 0.56rem',
                                borderRadius: '7px',
                                borderWidth: '1px',
                                borderStyle: 'solid',
                                borderColor: 'var(--border-color)',
                                background: 'var(--main-bg)',
                                color: 'var(--text-primary)',
                                fontSize: '0.72rem',
                                fontWeight: 700,
                                textDecoration: 'none',
                              }}
                            >
                              <AppIcon name="external-link" size={12} />
                              <span>បើក</span>
                            </a>

                            <a
                              href={item.downloadUrl}
                              title="ទាញយក"
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                padding: '0.28rem 0.48rem',
                                borderRadius: '7px',
                                borderWidth: '1px',
                                borderStyle: 'solid',
                                borderColor: 'var(--border-color)',
                                background: 'var(--main-bg)',
                                color: 'var(--text-primary)',
                                textDecoration: 'none',
                              }}
                            >
                              <AppIcon name="download" size={13} />
                            </a>

                            <button
                              type="button"
                              onClick={() => handleCopyText(preferredLink, item.key)}
                              title="ចម្លង Link"
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                padding: '0.28rem 0.48rem',
                                borderRadius: '7px',
                                borderWidth: '1px',
                                borderStyle: 'solid',
                                borderColor: 'var(--border-color)',
                                background: 'var(--main-bg)',
                                color: copiedKey === item.key ? '#059669' : 'var(--text-primary)',
                                cursor: 'pointer',
                              }}
                            >
                              <AppIcon name={copiedKey === item.key ? 'check' : 'copy'} size={13} />
                            </button>

                            <button
                              type="button"
                              disabled={deletingKey === item.key}
                              onClick={() => handleDelete(item)}
                              title="លុបឯកសារ"
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                padding: '0.28rem 0.48rem',
                                borderRadius: '7px',
                                borderWidth: '1px',
                                borderStyle: 'solid',
                                borderColor: 'rgba(239, 68, 68, 0.3)',
                                background: 'rgba(239, 68, 68, 0.1)',
                                color: '#dc2626',
                                cursor: deletingKey === item.key ? 'wait' : 'pointer',
                              }}
                            >
                              <AppIcon name="trash" size={13} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

"use client";

import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { settingsService } from '@/services/db';
import { AppIcon } from '@/components/AppIcons';
import { useBackClose } from '@/utils/useBackClose';
import {
  DEFAULT_TOPIC_PRINT_DRIVE_FOLDER_ID,
  DEFAULT_TOPIC_PRINT_DRIVE_FOLDER_URL,
  TOPIC_PRINT_DRIVE_SETTINGS_DOC_ID,
  TopicPrintDriveConfig,
  extractDriveFolderIdFromInput,
} from './topicPrintModel';

export interface TopicPrintDriveSetupModalProps {
  isOpen: boolean;
  config: TopicPrintDriveConfig | null;
  currentUserName: string;
  onClose: () => void;
  onSaved?: (next: TopicPrintDriveConfig) => void;
}

function generateSecretToken(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  let out = 'BSIS_TOPIC_';
  for (let i = 0; i < 18; i++) {
    out += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return out;
}

function buildTopicAppsScriptSnippet(secretToken: string, folderId: string): string {
  const safeToken = (secretToken || 'CHANGE_ME_SECRET').replace(/\\/g, '\\\\').replace(/'/g, "\\'");
  const safeFolder = (folderId || DEFAULT_TOPIC_PRINT_DRIVE_FOLDER_ID)
    .replace(/\\/g, '\\\\')
    .replace(/'/g, "\\'");

  return `const SECRET_TOKEN = '${safeToken}';
const DEFAULT_FOLDER_ID = '${safeFolder}';
const MAX_BYTES = 20 * 1024 * 1024; // អតិបរមា 20MB ក្នុង ១ ហ្វាល់

function getTargetFolder_(requestedFolderId) {
  const fid = (requestedFolderId || DEFAULT_FOLDER_ID || '').trim();
  if (fid) {
    return DriveApp.getFolderById(fid);
  }
  return DriveApp.getRootFolder();
}

function jsonOut_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  try {
    const body = JSON.parse((e && e.postData && e.postData.contents) || '{}');

    // 1. ផ្ទៀងផ្ទាត់ពាក្យសម្ងាត់ (Secret Token)
    if (!SECRET_TOKEN || body.token !== SECRET_TOKEN) {
      return jsonOut_({ ok: false, error: 'ពាក្យសម្ងាត់ (Secret Token) មិនត្រឹមត្រូវ!' });
    }

    const folder = getTargetFolder_(body.folderId);

    // 2. សាកល្បងការតភ្ជាប់ (មិនបង្កើតឯកសារទេ)
    if (body.action === 'ping') {
      return jsonOut_({
        ok: true,
        folderName: folder.getName(),
        folderId: folder.getId(),
      });
    }

    // 3. ទទួលហ្វាល់ (រូបភាព, PDF, Word, Excel, PowerPoint, ។ល។)
    if (!body.base64) {
      return jsonOut_({ ok: false, error: 'មិនមានទិន្នន័យឯកសារសម្រាប់ Upload ទេ!' });
    }

    const bytes = Utilities.base64Decode(body.base64);
    if (!bytes || bytes.length === 0 || bytes.length > MAX_BYTES) {
      return jsonOut_({ ok: false, error: 'ទំហំឯកសារមិនត្រឹមត្រូវ ឬលើស 20MB!' });
    }

    const mimeType = String(body.mimeType || 'application/octet-stream').trim();
    const fileName = String(body.fileName || ('Topic_' + Date.now())).replace(/[\\\\/:*?"<>|]/g, '_');
    const blob = Utilities.newBlob(bytes, mimeType, fileName);

    // 4. រក្សាទុកក្នុង Google Drive Folder គោលដៅ និងបើកសិទ្ធិមើលតាម Link
    const file = folder.createFile(blob);
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);

    const fileId = file.getId();
    return jsonOut_({
      ok: true,
      fileId: fileId,
      fileName: file.getName(),
      mimeType: file.getMimeType(),
      viewUrl: 'https://drive.google.com/file/d/' + fileId + '/view?usp=sharing',
      previewUrl: 'https://drive.google.com/file/d/' + fileId + '/preview',
      downloadUrl: 'https://drive.google.com/uc?export=download&id=' + fileId,
    });
  } catch (err) {
    return jsonOut_({ ok: false, error: String(err && err.message ? err.message : err) });
  }
}`;
}

export default function TopicPrintDriveSetupModal({
  isOpen,
  config,
  currentUserName,
  onClose,
  onSaved,
}: TopicPrintDriveSetupModalProps) {
  useBackClose(isOpen, onClose, 'topic-print-drive-setup-modal');

  const [mounted, setMounted] = useState(false);
  const [scriptUrl, setScriptUrl] = useState('');
  const [secretToken, setSecretToken] = useState('');
  const [folderInput, setFolderInput] = useState(DEFAULT_TOPIC_PRINT_DRIVE_FOLDER_URL);
  const [copiedCode, setCopiedCode] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; msg: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    setScriptUrl(config?.scriptUrl || '');
    setSecretToken(config?.secretToken || generateSecretToken());
    setFolderInput(config?.folderId || DEFAULT_TOPIC_PRINT_DRIVE_FOLDER_URL);
    setTestResult(null);
    setErrorMsg('');
    setCopiedCode(false);
  }, [isOpen, config]);

  const cleanFolderId = useMemo(
    () => extractDriveFolderIdFromInput(folderInput) || DEFAULT_TOPIC_PRINT_DRIVE_FOLDER_ID,
    [folderInput]
  );

  const scriptSnippet = useMemo(
    () => buildTopicAppsScriptSnippet(secretToken, cleanFolderId),
    [secretToken, cleanFolderId]
  );

  const handleCopyScript = async () => {
    try {
      await navigator.clipboard.writeText(scriptSnippet);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2400);
    } catch {
      setErrorMsg('មិនអាចចម្លងដោយស្វ័យប្រវត្តិបានទេ — សូមជ្រើសកូដខាងក្រោមរួចចុច Ctrl+C');
    }
  };

  const handleTestConnection = async () => {
    setErrorMsg('');
    setTestResult(null);
    if (!scriptUrl.trim()) {
      setErrorMsg('សូម Paste តំណភ្ជាប់ Web App URL ពី Google Apps Script ជាមុនសិន!');
      return;
    }

    setTesting(true);
    try {
      const res = await fetch('/api/upload-topic-drive', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'ping',
          scriptUrl: scriptUrl.trim(),
          secretToken: secretToken.trim(),
          folderId: cleanFolderId,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        setTestResult({ ok: false, msg: data?.error || 'តភ្ជាប់មិនបានសម្រេច!' });
      } else {
        setTestResult({
          ok: true,
          msg: `តភ្ជាប់ជោគជ័យ! Folder គោលដៅ៖ "${data.folderName}"`,
        });
      }
    } catch (err: any) {
      setTestResult({ ok: false, msg: err?.message || 'មានបញ្ហាក្នុងការសាកល្បងការតភ្ជាប់' });
    } finally {
      setTesting(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const cleanUrl = scriptUrl.trim();
    if (cleanUrl && !cleanUrl.startsWith('https://script.google.com/macros/s/')) {
      setErrorMsg('Web App URL ត្រូវតែផ្តើមដោយ https://script.google.com/macros/s/...');
      return;
    }

    setSaving(true);
    try {
      const payload: TopicPrintDriveConfig = {
        scriptUrl: cleanUrl,
        secretToken: secretToken.trim(),
        folderId: cleanFolderId,
        updatedAt: Date.now(),
        updatedByName: currentUserName,
      };
      await settingsService.add(payload, TOPIC_PRINT_DRIVE_SETTINGS_DOC_ID);
      onSaved?.(payload);
      onClose();
    } catch (err: any) {
      setErrorMsg(err?.message || 'មិនអាចរក្សាទុកការកំណត់បានទេ');
    } finally {
      setSaving(false);
    }
  };

  if (!mounted || !isOpen || typeof document === 'undefined') return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="កំណត់ Google Drive សម្រាប់ Print Topic"
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) onClose();
      }}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 10660,
        background: 'rgba(15, 23, 42, 0.65)',
        backdropFilter: 'blur(6px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '1rem',
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: '720px',
          maxHeight: '92dvh',
          overflowY: 'auto',
          background: 'var(--modal-bg, var(--card-bg, #ffffff))',
          border: '1px solid var(--border-color)',
          borderRadius: '18px',
          boxShadow: '0 24px 60px rgba(0, 0, 0, 0.34)',
          padding: '1.25rem 1.35rem',
        }}
      >
        {/* Header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.75rem',
            paddingBottom: '0.8rem',
            marginBottom: '0.95rem',
            borderBottom: '1px solid var(--border-color)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <div
              style={{
                width: '38px',
                height: '38px',
                borderRadius: '11px',
                background: 'rgba(16, 185, 129, 0.14)',
                color: '#059669',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <AppIcon name="folder" size={19} />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: '1.04rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                ភ្ជាប់ Google Drive Folder (Print Topic)
              </h3>
              <p style={{ margin: '0.15rem 0 0', fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
                ឱ្យគ្រូ Upload រូបភាព, PDF និងឯកសារផ្សេងៗ ចូល Folder Google Drive របស់អ្នកដោយផ្ទាល់
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{
              width: '32px',
              height: '32px',
              borderRadius: '9px',
              border: '1px solid var(--border-color)',
              background: 'var(--bg-secondary)',
              color: 'var(--text-primary)',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
            }}
          >
            <AppIcon name="x" size={16} />
          </button>
        </div>

        <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
          {/* Step 1: Folder & Token */}
          <div
            style={{
              padding: '0.85rem',
              borderRadius: '12px',
              background: 'var(--bg-secondary)',
              border: '1px solid var(--border-color)',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.7rem',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '0.82rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                ១. Folder គោលដៅ Google Drive
              </span>
              <a
                href={`https://drive.google.com/drive/folders/${cleanFolderId}`}
                target="_blank"
                rel="noopener noreferrer"
                style={{
                  fontSize: '0.74rem',
                  fontWeight: 700,
                  color: '#2563eb',
                  textDecoration: 'none',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.25rem',
                }}
              >
                <span>បើក Folder ក្នុង Drive</span>
                <AppIcon name="external-link" size={12} />
              </a>
            </div>
            <input
              type="text"
              value={folderInput}
              onChange={(e) => setFolderInput(e.target.value)}
              placeholder="Paste Google Drive Folder Link ឬ Folder ID..."
              className="input-field"
              style={{ fontSize: '0.82rem' }}
            />
            <div style={{ fontSize: '0.73rem', color: 'var(--text-secondary)' }}>
              Folder ID បច្ចុប្បន្ន៖ <code style={{ fontWeight: 700, color: '#059669' }}>{cleanFolderId}</code>
            </div>

            <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
              <div style={{ flex: '1 1 220px' }}>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.22rem' }}>
                  Secret Token (ការពារសុវត្ថិភាព)
                </label>
                <input
                  type="text"
                  value={secretToken}
                  onChange={(e) => setSecretToken(e.target.value)}
                  className="input-field"
                  style={{ fontSize: '0.8rem', fontFamily: 'monospace' }}
                />
              </div>
              <button
                type="button"
                onClick={() => setSecretToken(generateSecretToken())}
                className="btn"
                style={{ marginTop: '1.15rem', fontSize: '0.76rem' }}
              >
                បង្កើត Token ថ្មី
              </button>
            </div>
          </div>

          {/* Step 2: Copy Apps Script */}
          <div
            style={{
              padding: '0.85rem',
              borderRadius: '12px',
              background: 'var(--bg-secondary)',
              border: '1px solid var(--border-color)',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.55rem',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '0.82rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                ២. ចម្លងកូដទៅ <a href="https://script.google.com/home/start" target="_blank" rel="noopener noreferrer" style={{ color: '#2563eb' }}>script.google.com</a> → Deploy → Web app
              </span>
              <button
                type="button"
                onClick={handleCopyScript}
                className="btn btn-primary"
                style={{ fontSize: '0.75rem', padding: '0.32rem 0.72rem', gap: '0.3rem' }}
              >
                <AppIcon name={copiedCode ? 'check' : 'copy'} size={13} />
                <span>{copiedCode ? 'បានចម្លងរួច!' : 'ចម្លងកូដ Apps Script'}</span>
              </button>
            </div>
            <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
              ចូល <strong>script.google.com</strong> (គណនីម្ចាស់ Folder) → New Project → Paste កូដខាងក្រោម → <strong>Deploy → New deployment → Web app</strong> → ជ្រើស <strong>Execute as: Me</strong> និង <strong>Who has access: Anyone</strong> → ចម្លង <strong>Web app URL</strong> មកដាក់នៅជំហានទី ៣។
            </div>
            <pre
              style={{
                margin: 0,
                maxHeight: '165px',
                overflow: 'auto',
                padding: '0.7rem',
                borderRadius: '9px',
                background: '#0f172a',
                color: '#e2e8f0',
                fontSize: '0.72rem',
                lineHeight: 1.45,
                userSelect: 'all',
              }}
            >
              {scriptSnippet}
            </pre>
          </div>

          {/* Step 3: Paste Web App URL & Test */}
          <div
            style={{
              padding: '0.85rem',
              borderRadius: '12px',
              background: 'var(--bg-secondary)',
              border: '1px solid var(--border-color)',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.55rem',
            }}
          >
            <label style={{ fontSize: '0.82rem', fontWeight: 800, color: 'var(--text-primary)' }}>
              ៣. Paste Web App URL (https://script.google.com/macros/s/.../exec)
            </label>
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              <input
                type="url"
                value={scriptUrl}
                onChange={(e) => setScriptUrl(e.target.value)}
                placeholder="https://script.google.com/macros/s/AKfycb.../exec"
                className="input-field"
                style={{ flex: '1 1 280px', fontSize: '0.82rem' }}
              />
              <button
                type="button"
                onClick={handleTestConnection}
                disabled={testing}
                className="btn"
                style={{ fontSize: '0.78rem', gap: '0.3rem' }}
              >
                <AppIcon name="zap" size={14} />
                <span>{testing ? 'កំពុងសាកល្បង...' : 'សាកល្បងតភ្ជាប់'}</span>
              </button>
            </div>

            {testResult && (
              <div
                style={{
                  padding: '0.5rem 0.7rem',
                  borderRadius: '8px',
                  background: testResult.ok ? 'rgba(16, 185, 129, 0.14)' : 'rgba(239, 68, 68, 0.12)',
                  color: testResult.ok ? '#059669' : '#dc2626',
                  fontSize: '0.77rem',
                  fontWeight: 700,
                }}
              >
                {testResult.msg}
              </div>
            )}
          </div>

          {errorMsg && (
            <div
              style={{
                padding: '0.5rem 0.75rem',
                borderRadius: '8px',
                background: 'rgba(239, 68, 68, 0.12)',
                color: '#ef4444',
                fontSize: '0.78rem',
                fontWeight: 700,
              }}
            >
              {errorMsg}
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.55rem' }}>
            <button type="button" onClick={onClose} className="btn">
              បិទ
            </button>
            <button type="submit" disabled={saving} className="btn btn-primary" style={{ gap: '0.35rem' }}>
              <AppIcon name="check" size={15} />
              <span>{saving ? 'កំពុងរក្សាទុក...' : 'រក្សាទុកការភ្ជាប់ Google Drive'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}

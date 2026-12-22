"use client";

import React, { useMemo, useRef, useState } from 'react';
import { AppIcon, AppIconName } from '@/components/AppIcons';
import {
  PostAttachedFile,
  PostAttachedFileKind,
  createPostLinkAttachment,
  formatPostFileSize,
  getPostFileTypeMeta,
  resolvePostAttachmentUrls,
  uploadPostAttachmentToR2,
} from '@/utils/postAttachments';
import type { PostGoogleDocAttachment } from '@/utils/googleDocs';
import type { PostPdfAttachment } from './printDocTypes';

export interface PostAttachedFilesTabProps {
  files: PostAttachedFile[];
  onChange: (next: PostAttachedFile[]) => void;
  onRemoveSavedR2Key?: (storageKey: string) => void;
  postCode?: string;
  postId?: string;
  /** Existing linked PDFs & Google Docs so teachers see every attachment in one place */
  pdfFiles?: PostPdfAttachment[];
  googleDocs?: PostGoogleDocAttachment[];
  onOpenPdfSection?: () => void;
  onOpenGoogleDocsSection?: () => void;
}

function getKindIconName(kind: PostAttachedFileKind): AppIconName {
  switch (kind) {
    case 'image':
      return 'image';
    case 'audio':
      return 'volume';
    case 'video':
      return 'disc';
    case 'archive':
      return 'package';
    case 'link':
      return 'external-link';
    default:
      return 'file-text';
  }
}

export default function PostAttachedFilesTab({
  files,
  onChange,
  onRemoveSavedR2Key,
  postCode,
  postId,
  pdfFiles = [],
  googleDocs = [],
  onOpenPdfSection,
  onOpenGoogleDocsSection,
}: PostAttachedFilesTabProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadStatus, setUploadStatus] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [linkName, setLinkName] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [linkNote, setLinkNote] = useState('');
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const totalSizeBytes = useMemo(
    () => files.reduce((sum, f) => sum + (f.sizeBytes || 0), 0),
    [files]
  );

  const handleUploadList = async (rawFiles: FileList | File[] | null) => {
    const selected = rawFiles ? Array.from(rawFiles) : [];
    if (selected.length === 0 || isUploading) return;

    setErrorMsg('');
    setIsUploading(true);
    const uploaded: PostAttachedFile[] = [];
    const errors: string[] = [];

    try {
      for (let i = 0; i < selected.length; i += 1) {
        const f = selected[i];
        setUploadStatus(`កំពុង Upload (${i + 1}/${selected.length})៖ ${f.name}...`);
        try {
          const item = await uploadPostAttachmentToR2(f, { postCode, postId });
          uploaded.push(item);
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : 'Upload បរាជ័យ';
          errors.push(`${f.name}: ${msg}`);
        }
      }
      if (uploaded.length > 0) {
        onChange([...files, ...uploaded]);
      }
      if (errors.length > 0) {
        setErrorMsg(errors.join(' | '));
      }
    } finally {
      setIsUploading(false);
      setUploadStatus('');
    }
  };

  const handleAddLink = () => {
    setErrorMsg('');
    const result = createPostLinkAttachment({
      url: linkUrl,
      name: linkName,
      note: linkNote,
    });
    if (result.error || !result.attachment) {
      setErrorMsg(result.error || 'មិនអាចបន្ថែម Link បានទេ');
      return;
    }
    onChange([...files, result.attachment]);
    setLinkName('');
    setLinkUrl('');
    setLinkNote('');
  };

  const handleDelete = (item: PostAttachedFile) => {
    if (item.source === 'r2' && item.storageKey) {
      onRemoveSavedR2Key?.(item.storageKey);
    }
    if (previewId === item.id) {
      setPreviewId(null);
    }
    onChange(files.filter((f) => f.id !== item.id));
  };

  const handleCopyUrl = async (item: PostAttachedFile) => {
    const resolved = resolvePostAttachmentUrls(item);
    const targetUrl =
      item.source === 'r2' && resolved.openUrl.startsWith('/') && typeof window !== 'undefined'
        ? `${window.location.origin}${resolved.openUrl}`
        : resolved.openUrl;
    try {
      await navigator.clipboard.writeText(targetUrl);
      setCopiedId(item.id);
      window.setTimeout(() => setCopiedId((cur) => (cur === item.id ? null : cur)), 1800);
    } catch {
      setErrorMsg('មិនអាចចម្លង Link ដោយស្វ័យប្រវត្តិបានទេ។');
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
    const items = e.clipboardData?.items;
    if (!items || items.length === 0) return;
    const pasted: File[] = [];
    for (let i = 0; i < items.length; i += 1) {
      const it = items[i];
      if (it.kind === 'file') {
        const f = it.getAsFile();
        if (f) pasted.push(f);
      }
    }
    if (pasted.length > 0) {
      e.preventDefault();
      handleUploadList(pasted);
    }
  };

  return (
    <div
      onPaste={handlePaste}
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '0.9rem',
      }}
    >
      {/* Header Summary */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.6rem',
          padding: '0.7rem 0.9rem',
          borderRadius: '12px',
          background: 'var(--bg-secondary)',
          border: '1px solid var(--border-color)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', minWidth: 0 }}>
          <div
            style={{
              width: '34px',
              height: '34px',
              borderRadius: '9px',
              background: 'rgba(13, 148, 136, 0.14)',
              color: '#0f766e',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <AppIcon name="folder" size={17} />
          </div>
          <div>
            <div style={{ fontWeight: 800, fontSize: '0.92rem', color: 'var(--text-primary)' }}>
              ឯកសារភ្ជាប់ (Attached Files)
            </div>
            <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
              រក្សាទុកលើ <strong>Cloudflare R2</strong> (រហូតដល់ 100MB/ឯកសារ) ឬបិទភ្ជាប់ Link ខាងក្រៅ / Google Drive
              {totalSizeBytes > 0 ? ` · សរុប ${formatPostFileSize(totalSizeBytes)}` : ''}
            </div>
          </div>
        </div>
        <span
          style={{
            padding: '0.25rem 0.65rem',
            borderRadius: '999px',
            background: 'rgba(13, 148, 136, 0.12)',
            color: '#0f766e',
            border: '1px solid rgba(13, 148, 136, 0.28)',
            fontSize: '0.76rem',
            fontWeight: 700,
          }}
        >
          {files.length} ឯកសារ
        </span>
      </div>

      {/* Drag & Drop Upload Zone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!isUploading) setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          if (!isUploading) handleUploadList(e.dataTransfer.files);
        }}
        onClick={() => {
          if (!isUploading) fileInputRef.current?.click();
        }}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if ((e.key === 'Enter' || e.key === ' ') && !isUploading) {
            e.preventDefault();
            fileInputRef.current?.click();
          }
        }}
        style={{
          border: isDragging
            ? '2px dashed #0d9488'
            : '2px dashed var(--border-color)',
          background: isDragging
            ? 'rgba(13, 148, 136, 0.08)'
            : 'var(--main-bg)',
          borderRadius: '12px',
          padding: '1.25rem 1rem',
          textAlign: 'center',
          cursor: isUploading ? 'wait' : 'pointer',
          transition: 'all 0.16s ease',
        }}
      >
        <input
          ref={fileInputRef}
          type="file"
          multiple
          disabled={isUploading}
          style={{ display: 'none' }}
          onChange={(e) => {
            handleUploadList(e.target.files);
            e.target.value = '';
          }}
        />
        <div
          style={{
            display: 'inline-flex',
            width: '42px',
            height: '42px',
            borderRadius: '12px',
            background: 'rgba(13, 148, 136, 0.12)',
            color: '#0d9488',
            alignItems: 'center',
            justifyContent: 'center',
            marginBottom: '0.45rem',
          }}
        >
          <AppIcon name="upload" size={20} />
        </div>
        <div style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--text-primary)' }}>
          {isUploading
            ? uploadStatus || 'កំពុង Upload...'
            : 'ចុចជ្រើសឯកសារ ឬទាញទម្លាក់ទីនេះ (Drag & Drop / Ctrl+V)'}
        </div>
        <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', marginTop: '0.25rem' }}>
          គាំទ្រ PDF, Word, Excel, PowerPoint, រូបភាព, សំឡេង, វីដេអូ, ZIP, TXT... (មិនអនុញ្ញាត .exe/.apk/.bat)
        </div>
      </div>

      {/* Add External / Drive Link Bar */}
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: '0.45rem',
          padding: '0.75rem',
          borderRadius: '10px',
          background: 'var(--bg-secondary)',
          border: '1px solid var(--border-color)',
        }}
      >
        <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-primary)' }}>
          ឬបន្ថែម Link ឯកសារ (Google Drive / OneDrive / Canva / Website)
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
          <input
            type="text"
            className="input-field"
            value={linkName}
            onChange={(e) => setLinkName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleAddLink();
              }
            }}
            placeholder="ឈ្មោះឯកសារ (ស្រេចចិត្ត)"
            style={{
              flex: '1 1 170px',
              padding: '0.45rem 0.65rem',
              background: 'var(--main-bg)',
              fontSize: '0.82rem',
            }}
          />
          <input
            type="text"
            className="input-field"
            value={linkUrl}
            onChange={(e) => setLinkUrl(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleAddLink();
              }
            }}
            placeholder="https://..."
            style={{
              flex: '2 1 250px',
              padding: '0.45rem 0.65rem',
              background: 'var(--main-bg)',
              fontSize: '0.82rem',
            }}
          />
          <input
            type="text"
            className="input-field"
            value={linkNote}
            onChange={(e) => setLinkNote(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleAddLink();
              }
            }}
            placeholder="កំណត់ចំណាំ (ស្រេចចិត្ត)"
            style={{
              flex: '1 1 160px',
              padding: '0.45rem 0.65rem',
              background: 'var(--main-bg)',
              fontSize: '0.82rem',
            }}
          />
          <button
            type="button"
            onClick={handleAddLink}
            className="btn"
            style={{
              padding: '0.45rem 0.85rem',
              background: '#0d9488',
              color: '#ffffff',
              border: 'none',
              fontSize: '0.8rem',
              fontWeight: 700,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.3rem',
              whiteSpace: 'nowrap',
            }}
          >
            <AppIcon name="plus" size={14} />
            <span>បន្ថែម Link</span>
          </button>
        </div>
      </div>

      {/* Error Banner */}
      {errorMsg && (
        <div
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            gap: '0.5rem',
            padding: '0.55rem 0.8rem',
            borderRadius: '9px',
            background: 'rgba(239, 68, 68, 0.1)',
            border: '1px solid rgba(239, 68, 68, 0.3)',
            color: '#dc2626',
            fontSize: '0.8rem',
            fontWeight: 600,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <AppIcon name="alert-triangle" size={15} />
            <span>{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMsg('')}
            style={{
              background: 'transparent',
              border: 'none',
              color: '#dc2626',
              cursor: 'pointer',
              padding: 0,
            }}
            aria-label="បិទសារ"
          >
            <AppIcon name="x" size={14} />
          </button>
        </div>
      )}

      {/* Attached Files List */}
      {files.length > 0 ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
          {files.map((item) => {
            const meta = getPostFileTypeMeta(item);
            const resolved = resolvePostAttachmentUrls(item);
            const isPreviewing = previewId === item.id;
            const sizeLabel = formatPostFileSize(item.sizeBytes);

            return (
              <div
                key={item.id}
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.5rem',
                  padding: '0.6rem 0.75rem',
                  borderRadius: '10px',
                  background: 'var(--main-bg)',
                  border: '1px solid var(--border-color)',
                }}
              >
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.5rem' }}>
                  <div
                    style={{
                      width: '32px',
                      height: '32px',
                      borderRadius: '8px',
                      background: meta.bg,
                      color: meta.color,
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                    title={meta.label}
                  >
                    <AppIcon name={getKindIconName(item.kind)} size={16} />
                  </div>

                  <div style={{ flex: '1 1 220px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: '0.28rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
                      <input
                        type="text"
                        value={item.name}
                        onChange={(e) =>
                          onChange(
                            files.map((f) =>
                              f.id === item.id ? { ...f, name: e.target.value } : f
                            )
                          )
                        }
                        style={{
                          flex: '1 1 160px',
                          minWidth: 0,
                          border: '1px solid var(--border-color)',
                          borderRadius: '6px',
                          padding: '0.24rem 0.48rem',
                          background: 'transparent',
                          color: 'var(--text-primary)',
                          fontSize: '0.84rem',
                          fontWeight: 700,
                        }}
                      />
                      <span
                        style={{
                          fontSize: '0.66rem',
                          fontWeight: 800,
                          padding: '0.1rem 0.4rem',
                          borderRadius: '4px',
                          background: meta.bg,
                          color: meta.color,
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {meta.badge}
                      </span>
                      <span
                        style={{
                          fontSize: '0.66rem',
                          fontWeight: 700,
                          padding: '0.1rem 0.4rem',
                          borderRadius: '4px',
                          background:
                            item.source === 'r2'
                              ? 'rgba(249, 115, 22, 0.12)'
                              : item.source === 'drive'
                              ? 'rgba(15, 157, 88, 0.12)'
                              : 'rgba(100, 116, 139, 0.12)',
                          color:
                            item.source === 'r2'
                              ? '#ea580c'
                              : item.source === 'drive'
                              ? '#0f9d58'
                              : 'var(--text-secondary)',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {item.source === 'r2' ? 'R2' : item.source === 'drive' ? 'Drive' : 'Link'}
                      </span>
                      {sizeLabel && (
                        <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>
                          {sizeLabel}
                        </span>
                      )}
                    </div>

                    <input
                      type="text"
                      value={item.note || ''}
                      onChange={(e) =>
                        onChange(
                          files.map((f) =>
                            f.id === item.id ? { ...f, note: e.target.value } : f
                          )
                        )
                      }
                      placeholder="កំណត់ចំណាំ (ស្រេចចិត្ត)..."
                      style={{
                        border: 'none',
                        borderBottom: '1px dashed var(--border-color)',
                        padding: '0.12rem 0.25rem',
                        background: 'transparent',
                        color: 'var(--text-secondary)',
                        fontSize: '0.75rem',
                        width: '100%',
                      }}
                    />
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.32rem', flexWrap: 'wrap' }}>
                    {resolved.canInlinePreview && resolved.previewUrl && (
                      <button
                        type="button"
                        onClick={() => setPreviewId((cur) => (cur === item.id ? null : item.id))}
                        style={{
                          padding: '0.28rem 0.55rem',
                          borderRadius: '6px',
                          border: 'none',
                          background: isPreviewing ? '#0d9488' : 'rgba(13, 148, 136, 0.12)',
                          color: isPreviewing ? '#ffffff' : '#0f766e',
                          fontSize: '0.74rem',
                          fontWeight: 700,
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.24rem',
                        }}
                      >
                        <AppIcon name="eye" size={13} />
                        <span>{isPreviewing ? 'បិទ' : 'មើល'}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => handleCopyUrl(item)}
                      style={{
                        padding: '0.28rem 0.5rem',
                        borderRadius: '6px',
                        border: '1px solid var(--border-color)',
                        background: 'var(--bg-secondary)',
                        color: copiedId === item.id ? '#059669' : 'var(--text-secondary)',
                        fontSize: '0.74rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.22rem',
                      }}
                      title="ចម្លង Link ឯកសារ"
                    >
                      <AppIcon name={copiedId === item.id ? 'check' : 'copy'} size={13} />
                      <span>{copiedId === item.id ? 'បានចម្លង' : 'Copy'}</span>
                    </button>

                    <a
                      href={resolved.openUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{
                        padding: '0.28rem 0.5rem',
                        borderRadius: '6px',
                        background: 'rgba(79, 70, 229, 0.12)',
                        color: '#4f46e5',
                        fontSize: '0.74rem',
                        fontWeight: 700,
                        textDecoration: 'none',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.22rem',
                      }}
                      title="បើកក្នុងផ្ទាំងថ្មី"
                    >
                      <AppIcon name="external-link" size={13} />
                      <span>បើក</span>
                    </a>

                    <a
                      href={resolved.downloadUrl}
                      download={item.name}
                      style={{
                        padding: '0.28rem 0.5rem',
                        borderRadius: '6px',
                        background: 'rgba(59, 130, 246, 0.12)',
                        color: '#2563eb',
                        fontSize: '0.74rem',
                        fontWeight: 700,
                        textDecoration: 'none',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.22rem',
                      }}
                      title="ទាញយកឯកសារ"
                    >
                      <AppIcon name="download" size={13} />
                    </a>

                    <button
                      type="button"
                      onClick={() => handleDelete(item)}
                      style={{
                        padding: '0.28rem 0.45rem',
                        borderRadius: '6px',
                        border: 'none',
                        background: 'rgba(239, 68, 68, 0.12)',
                        color: '#dc2626',
                        cursor: 'pointer',
                      }}
                      title="លុបឯកសារនេះ (នឹងលុបចេញពី R2 ពេលចុចរក្សាទុក)"
                    >
                      <AppIcon name="trash" size={13} />
                    </button>
                  </div>
                </div>

                {/* Inline Preview */}
                {isPreviewing && resolved.previewUrl && (
                  <div
                    style={{
                      marginTop: '0.2rem',
                      padding: '0.5rem',
                      borderRadius: '8px',
                      background: 'var(--bg-secondary)',
                      border: '1px solid var(--border-color)',
                    }}
                  >
                    {item.kind === 'image' && !item.driveFileId ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={resolved.previewUrl}
                        alt={item.name}
                        style={{
                          maxWidth: '100%',
                          maxHeight: '420px',
                          display: 'block',
                          margin: '0 auto',
                          borderRadius: '6px',
                          objectFit: 'contain',
                        }}
                      />
                    ) : item.kind === 'audio' && !item.driveFileId ? (
                      <audio controls src={resolved.previewUrl} style={{ width: '100%' }} />
                    ) : item.kind === 'video' && !item.driveFileId ? (
                      <video
                        controls
                        src={resolved.previewUrl}
                        style={{ width: '100%', maxHeight: '420px', borderRadius: '6px' }}
                      />
                    ) : (
                      <iframe
                        src={resolved.previewUrl}
                        title={item.name}
                        style={{
                          width: '100%',
                          height: '460px',
                          border: 'none',
                          borderRadius: '6px',
                          background: '#ffffff',
                        }}
                      />
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div
          style={{
            textAlign: 'center',
            padding: '1.1rem',
            borderRadius: '10px',
            background: 'var(--bg-secondary)',
            color: 'var(--text-secondary)',
            fontSize: '0.82rem',
          }}
        >
          មិនទាន់មានឯកសារភ្ជាប់នៅក្នុង Tab នេះទេ។ ចុច Upload ឬបិទភ្ជាប់ Link ខាងលើ។
        </div>
      )}

      {/* Existing Google Docs & PDF Web Reader Summary */}
      {(googleDocs.length > 0 || pdfFiles.length > 0) && (
        <div
          style={{
            padding: '0.7rem 0.85rem',
            borderRadius: '10px',
            background: 'rgba(59, 130, 246, 0.06)',
            border: '1px solid rgba(59, 130, 246, 0.25)',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.45rem',
          }}
        >
          <div style={{ fontSize: '0.79rem', fontWeight: 700, color: 'var(--text-primary)' }}>
            ឯកសារដែលបានភ្ជាប់រួចនៅផ្នែកផ្សេងទៀតនៃផុសនេះ៖
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
            {googleDocs.length > 0 && (
              <button
                type="button"
                onClick={onOpenGoogleDocsSection}
                className="btn"
                style={{
                  padding: '0.32rem 0.65rem',
                  fontSize: '0.76rem',
                  fontWeight: 700,
                  background: 'rgba(26, 115, 232, 0.12)',
                  color: '#1a73e8',
                  border: '1px solid rgba(26, 115, 232, 0.3)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.3rem',
                }}
              >
                <AppIcon name="file-text" size={13} />
                <span>Google Docs ({googleDocs.length}) — កែប្រែ</span>
              </button>
            )}
            {pdfFiles.length > 0 && (
              <button
                type="button"
                onClick={onOpenPdfSection}
                className="btn"
                style={{
                  padding: '0.32rem 0.65rem',
                  fontSize: '0.76rem',
                  fontWeight: 700,
                  background: 'rgba(220, 38, 38, 0.1)',
                  color: '#dc2626',
                  border: '1px solid rgba(220, 38, 38, 0.28)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.3rem',
                }}
              >
                <AppIcon name="file-text" size={13} />
                <span>PDF Web Reader ({pdfFiles.length}) — កែប្រែ</span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

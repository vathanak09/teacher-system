"use client";

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AppIcon } from '@/components/AppIcons';
import { useBackClose } from '@/utils/useBackClose';
import {
  TopicPrintAttachment,
  formatFileSizeCompact,
  getAttachmentFileTypeMeta,
} from './topicPrintModel';

export interface TopicAttachmentViewerModalProps {
  isOpen: boolean;
  attachments: TopicPrintAttachment[];
  initialIndex?: number;
  title?: string;
  onClose: () => void;
}

function getProxyImageSrc(att: TopicPrintAttachment): string {
  const src = att.viewUrl || (att.fileId ? `https://drive.google.com/file/d/${att.fileId}/view` : '');
  if (!src) return '';
  if (src.startsWith('/') || src.startsWith('data:') || src.startsWith('blob:')) {
    return src;
  }
  return `/api/proxy-image?url=${encodeURIComponent(src)}`;
}

function getProxyPdfSrc(att: TopicPrintAttachment, download = false): string {
  const src = att.viewUrl || (att.fileId ? `https://drive.google.com/file/d/${att.fileId}/view` : '');
  if (!src) return '';
  if (src.startsWith('/') || src.startsWith('data:') || src.startsWith('blob:')) {
    if (!download) return src;
    if (att.downloadUrl) return att.downloadUrl;
    return src.includes('?') ? `${src}&download=1` : `${src}?download=1`;
  }
  const qs = new URLSearchParams({
    url: src,
    name: att.fileName || att.originalName || 'topic.pdf',
  });
  if (download) qs.set('download', '1');
  return `/api/view-pdf?${qs.toString()}`;
}

export function TopicAttachmentViewerModal({
  isOpen,
  attachments,
  initialIndex = 0,
  title,
  onClose,
}: TopicAttachmentViewerModalProps) {
  useBackClose(isOpen, onClose, 'topic-attachment-viewer-modal');

  const [mounted, setMounted] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [imgFailed, setImgFailed] = useState(false);
  const [pdfMode, setPdfMode] = useState<'native' | 'drive'>('native');
  const pdfIframeRef = useRef<HTMLIFrameElement | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const clamped = Math.max(0, Math.min(attachments.length - 1, initialIndex));
    setActiveIdx(clamped);
    setZoom(1);
    setRotation(0);
    setImgFailed(false);
    const isMobile = typeof window !== 'undefined' && window.innerWidth <= 768;
    setPdfMode(isMobile ? 'drive' : 'native');
  }, [isOpen, initialIndex, attachments.length]);

  useEffect(() => {
    setZoom(1);
    setRotation(0);
    setImgFailed(false);
  }, [activeIdx]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowLeft' && attachments.length > 1) {
        setActiveIdx((i) => (i - 1 + attachments.length) % attachments.length);
      } else if (e.key === 'ArrowRight' && attachments.length > 1) {
        setActiveIdx((i) => (i + 1) % attachments.length);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose, attachments.length]);

  const current = attachments[activeIdx] || null;
  const currentTypeMeta = useMemo(
    () =>
      current
        ? getAttachmentFileTypeMeta(current.fileName || current.originalName, current.mimeType)
        : null,
    [current]
  );

  const imageSrc = useMemo(
    () => (current && current.kind === 'image' ? getProxyImageSrc(current) : ''),
    [current]
  );

  const pdfNativeSrc = useMemo(
    () => (current && current.kind === 'pdf' ? getProxyPdfSrc(current, false) : ''),
    [current]
  );

  const drivePreviewSrc = useMemo(() => {
    if (!current) return '';
    if (current.previewUrl) return current.previewUrl;
    if (current.fileId) {
      return `https://drive.google.com/file/d/${encodeURIComponent(current.fileId)}/preview`;
    }
    return current.viewUrl;
  }, [current]);

  const handlePrintCurrent = () => {
    if (!current) return;
    if (current.kind === 'image' && imageSrc) {
      const iframe = document.createElement('iframe');
      iframe.style.position = 'fixed';
      iframe.style.right = '0';
      iframe.style.bottom = '0';
      iframe.style.width = '0';
      iframe.style.height = '0';
      iframe.style.border = '0';
      document.body.appendChild(iframe);
      const doc = iframe.contentDocument || iframe.contentWindow?.document;
      if (doc) {
        doc.open();
        doc.write(
          `<!doctype html><html><head><title>${current.fileName.replace(/</g, '&lt;')}</title>` +
            `<style>@page{margin:8mm;}body{margin:0;display:flex;align-items:center;justify-content:center;min-height:100vh;}img{max-width:100%;max-height:100vh;object-fit:contain;transform:rotate(${rotation}deg);}</style>` +
            `</head><body><img src="${imageSrc}" onload="setTimeout(function(){window.print();},120);" /></body></html>`
        );
        doc.close();
      }
      setTimeout(() => {
        try {
          document.body.removeChild(iframe);
        } catch {
          // ignore
        }
      }, 60_000);
      return;
    }

    if (current.kind === 'pdf' && pdfMode === 'native' && pdfIframeRef.current?.contentWindow) {
      try {
        pdfIframeRef.current.contentWindow.focus();
        pdfIframeRef.current.contentWindow.print();
        return;
      } catch {
        // Fallback: open native PDF URL in new tab for direct browser print
      }
    }

    if (current.kind === 'pdf' && pdfNativeSrc) {
      window.open(pdfNativeSrc, '_blank', 'noopener,noreferrer');
      return;
    }

    if (current.viewUrl) {
      window.open(current.viewUrl, '_blank', 'noopener,noreferrer');
    }
  };

  if (!isOpen || !mounted || !current || typeof document === 'undefined') return null;

  const downloadHref =
    current.kind === 'pdf'
      ? getProxyPdfSrc(current, true)
      : current.downloadUrl || current.viewUrl;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="មើលឯកសារភ្ជាប់"
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 10650,
        background: 'rgba(15, 23, 42, 0.78)',
        backdropFilter: 'blur(6px)',
        display: 'flex',
        flexDirection: 'column',
        padding: '0.75rem',
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: '1120px',
          height: '92dvh',
          margin: 'auto',
          borderRadius: '16px',
          background: 'var(--modal-bg, var(--card-bg, #ffffff))',
          border: '1px solid var(--border-color)',
          boxShadow: '0 24px 64px rgba(0, 0, 0, 0.4)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        }}
      >
        {/* Top Toolbar */}
        <div
          style={{
            padding: '0.68rem 0.95rem',
            borderBottom: '1px solid var(--border-color)',
            background: 'var(--bg-secondary)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.65rem',
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', minWidth: 0, flex: '1 1 240px' }}>
            <div
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '9px',
                background: currentTypeMeta?.bg || 'rgba(59, 130, 246, 0.14)',
                color: currentTypeMeta?.color || '#2563eb',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <AppIcon name={current.kind === 'image' ? 'image' : 'file-text'} size={16} />
            </div>
            <div style={{ minWidth: 0, flex: 1 }}>
              <div
                style={{
                  fontSize: '0.86rem',
                  fontWeight: 800,
                  color: 'var(--text-primary)',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
                title={current.fileName}
              >
                {current.fileName}
              </div>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', display: 'flex', gap: '0.4rem', flexWrap: 'wrap', alignItems: 'center' }}>
                {currentTypeMeta && (
                  <span
                    style={{
                      padding: '0.02rem 0.36rem',
                      borderRadius: '4px',
                      background: currentTypeMeta.bg,
                      color: currentTypeMeta.color,
                      fontSize: '0.66rem',
                      fontWeight: 800,
                    }}
                  >
                    {currentTypeMeta.badge}
                  </span>
                )}
                {title && <span>{title}</span>}
                {current.sizeBytes > 0 && <span>• {formatFileSizeCompact(current.sizeBytes)}</span>}
                {attachments.length > 1 && (
                  <span>• ហ្វាល់ {activeIdx + 1}/{attachments.length}</span>
                )}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
            {/* Image controls */}
            {current.kind === 'image' && !imgFailed && (
              <>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.25).toFixed(2))))}
                  title="បង្រួម"
                  style={toolBtnStyle}
                >
                  <AppIcon name="zoom-out" size={14} />
                </button>
                <button
                  type="button"
                  onClick={() => setZoom(1)}
                  title="ទំហំដើម"
                  style={{ ...toolBtnStyle, width: 'auto', padding: '0 0.5rem', fontSize: '0.73rem', fontWeight: 700 }}
                >
                  {Math.round(zoom * 100)}%
                </button>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(3, Number((z + 0.25).toFixed(2))))}
                  title="ពង្រីក"
                  style={toolBtnStyle}
                >
                  <AppIcon name="zoom-in" size={14} />
                </button>
                <button
                  type="button"
                  onClick={() => setRotation((r) => (r + 90) % 360)}
                  title="បង្វិល 90°"
                  style={toolBtnStyle}
                >
                  <AppIcon name="rotate-cw" size={14} />
                </button>
              </>
            )}

            {/* PDF viewer mode toggle */}
            {current.kind === 'pdf' && (
              <div
                style={{
                  display: 'inline-flex',
                  borderRadius: '8px',
                  border: '1px solid var(--border-color)',
                  overflow: 'hidden',
                  background: 'var(--main-bg)',
                }}
              >
                <button
                  type="button"
                  onClick={() => setPdfMode('native')}
                  style={{
                    height: '28px',
                    padding: '0 0.55rem',
                    border: 'none',
                    background: pdfMode === 'native' ? '#2563eb' : 'transparent',
                    color: pdfMode === 'native' ? '#ffffff' : 'var(--text-secondary)',
                    fontSize: '0.72rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  PDF ផ្ទាល់
                </button>
                <button
                  type="button"
                  onClick={() => setPdfMode('drive')}
                  style={{
                    height: '28px',
                    padding: '0 0.55rem',
                    border: 'none',
                    background: pdfMode === 'drive' ? '#2563eb' : 'transparent',
                    color: pdfMode === 'drive' ? '#ffffff' : 'var(--text-secondary)',
                    fontSize: '0.72rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  Drive Viewer
                </button>
              </div>
            )}

            {(current.kind === 'image' || current.kind === 'pdf') && (
              <button
                type="button"
                onClick={handlePrintCurrent}
                style={{
                  ...toolBtnStyle,
                  width: 'auto',
                  padding: '0 0.65rem',
                  gap: '0.3rem',
                  background: '#2563eb',
                  borderColor: '#2563eb',
                  color: '#ffffff',
                  fontSize: '0.75rem',
                  fontWeight: 700,
                }}
              >
                <AppIcon name="printer" size={14} />
                <span>Print</span>
              </button>
            )}

            {downloadHref && (
              <a
                href={downloadHref}
                target="_blank"
                rel="noopener noreferrer"
                download={current.fileName}
                style={{
                  ...toolBtnStyle,
                  width: 'auto',
                  padding: '0 0.6rem',
                  gap: '0.28rem',
                  textDecoration: 'none',
                  fontSize: '0.74rem',
                  fontWeight: 700,
                }}
              >
                <AppIcon name="download" size={14} />
                <span>ទាញយក</span>
              </a>
            )}

            {current.viewUrl && (
              <a
                href={current.viewUrl}
                target="_blank"
                rel="noopener noreferrer"
                style={{
                  ...toolBtnStyle,
                  width: 'auto',
                  padding: '0 0.6rem',
                  gap: '0.28rem',
                  textDecoration: 'none',
                  fontSize: '0.74rem',
                  fontWeight: 700,
                }}
                title="បើកក្នុង Google Drive"
              >
                <AppIcon name="external-link" size={13} />
                <span>Drive</span>
              </a>
            )}

            <button
              type="button"
              onClick={onClose}
              title="បិទ"
              style={toolBtnStyle}
            >
              <AppIcon name="x" size={15} />
            </button>
          </div>
        </div>

        {/* Viewer Stage */}
        <div
          style={{
            flex: 1,
            minHeight: 0,
            position: 'relative',
            background: 'var(--main-bg)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            overflow: 'auto',
          }}
        >
          {current.kind === 'image' && imageSrc && !imgFailed ? (
            <div
              style={{
                width: '100%',
                height: '100%',
                overflow: 'auto',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '1rem',
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={imageSrc}
                alt={current.fileName}
                onError={() => setImgFailed(true)}
                style={{
                  maxWidth: zoom <= 1 ? '100%' : 'none',
                  maxHeight: zoom <= 1 ? '100%' : 'none',
                  width: zoom > 1 ? `${Math.round(zoom * 100)}%` : undefined,
                  objectFit: 'contain',
                  transform: `rotate(${rotation}deg)`,
                  transition: 'transform 0.18s ease',
                  borderRadius: '8px',
                  boxShadow: '0 10px 30px rgba(15, 23, 42, 0.2)',
                }}
              />
            </div>
          ) : current.kind === 'pdf' && pdfMode === 'native' && pdfNativeSrc ? (
            <iframe
              ref={pdfIframeRef}
              key={`${current.id}-native`}
              src={pdfNativeSrc}
              title={current.fileName}
              style={{ width: '100%', height: '100%', border: 'none', background: '#ffffff' }}
            />
          ) : (
            <iframe
              key={`${current.id}-drive`}
              src={drivePreviewSrc}
              title={current.fileName}
              allow="autoplay; fullscreen"
              style={{ width: '100%', height: '100%', border: 'none', background: '#ffffff' }}
            />
          )}

          {attachments.length > 1 && (
            <>
              <button
                type="button"
                onClick={() => setActiveIdx((i) => (i - 1 + attachments.length) % attachments.length)}
                title="ហ្វាល់មុន"
                style={{
                  position: 'absolute',
                  left: '12px',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  width: '36px',
                  height: '36px',
                  borderRadius: '999px',
                  border: '1px solid var(--border-color)',
                  background: 'rgba(15, 23, 42, 0.65)',
                  color: '#ffffff',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                }}
              >
                <AppIcon name="chevron-left" size={18} />
              </button>
              <button
                type="button"
                onClick={() => setActiveIdx((i) => (i + 1) % attachments.length)}
                title="ហ្វាល់បន្ទាប់"
                style={{
                  position: 'absolute',
                  right: '12px',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  width: '36px',
                  height: '36px',
                  borderRadius: '999px',
                  border: '1px solid var(--border-color)',
                  background: 'rgba(15, 23, 42, 0.65)',
                  color: '#ffffff',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                }}
              >
                <AppIcon name="chevron-right" size={18} />
              </button>
            </>
          )}
        </div>

        {/* Multi-file strip */}
        {attachments.length > 1 && (
          <div
            style={{
              padding: '0.5rem 0.85rem',
              borderTop: '1px solid var(--border-color)',
              background: 'var(--bg-secondary)',
              display: 'flex',
              alignItems: 'center',
              gap: '0.45rem',
              overflowX: 'auto',
            }}
          >
            {attachments.map((att, idx) => {
              const active = idx === activeIdx;
              return (
                <button
                  key={att.id || `${att.fileId}-${idx}`}
                  type="button"
                  onClick={() => setActiveIdx(idx)}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                    padding: '0.3rem 0.6rem',
                    borderRadius: '8px',
                    border: active ? '1.5px solid #2563eb' : '1px solid var(--border-color)',
                    background: active ? 'rgba(37, 99, 235, 0.14)' : 'var(--modal-bg, var(--main-bg))',
                    color: active ? '#2563eb' : 'var(--text-primary)',
                    fontSize: '0.73rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    whiteSpace: 'nowrap',
                    maxWidth: '240px',
                    flexShrink: 0,
                  }}
                >
                  <AppIcon name={att.kind === 'image' ? 'image' : 'file-text'} size={13} />
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {att.fileName}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}

const toolBtnStyle: React.CSSProperties = {
  width: '30px',
  height: '30px',
  padding: 0,
  borderRadius: '8px',
  border: '1px solid var(--border-color)',
  background: 'var(--modal-bg, var(--main-bg))',
  color: 'var(--text-primary)',
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  cursor: 'pointer',
};

/**
 * Reusable clickable attachment chip row used across TopicPrintCellList,
 * TopicPrintQueuePanel, and TopicPrintBellMenu.
 */
export function TopicAttachmentChips({
  attachments,
  onOpenAttachment,
  compact = false,
}: {
  attachments: TopicPrintAttachment[];
  onOpenAttachment: (index: number) => void;
  compact?: boolean;
}) {
  if (!attachments || attachments.length === 0) return null;

  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem', marginTop: '0.12rem' }}>
      {attachments.map((att, idx) => {
        const isImg = att.kind === 'image';
        const meta = getAttachmentFileTypeMeta(att.fileName || att.originalName, att.mimeType);

        return (
          <button
            key={att.id || `${att.fileId}-${idx}`}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenAttachment(idx);
            }}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.26rem',
              padding: compact ? '0.1rem 0.4rem' : '0.14rem 0.48rem',
              borderRadius: '6px',
              border: `1px solid ${meta.color}33`,
              background: meta.bg,
              color: meta.color,
              fontSize: compact ? '0.67rem' : '0.7rem',
              fontWeight: 700,
              cursor: 'pointer',
              maxWidth: '235px',
            }}
            title={`ចុចដើម្បីមើលក្នុងកម្មវិធី (${meta.label})៖ ${att.fileName}`}
          >
            <AppIcon name={isImg ? 'image' : 'file-text'} size={11} />
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {meta.badge}: {att.originalName || att.fileName}
            </span>
          </button>
        );
      })}
    </div>
  );
}

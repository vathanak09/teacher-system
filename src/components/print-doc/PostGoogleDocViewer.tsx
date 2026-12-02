"use client";

import React, { useEffect, useState } from 'react';
import { AppIcon } from '@/components/AppIcons';
import {
  GoogleDocDisplayMode,
  PostGoogleDocAttachment,
  resolveGoogleDocAttachmentUrls,
} from '@/utils/googleDocs';

export interface PostGoogleDocViewerProps {
  googleDocs: PostGoogleDocAttachment[];
  compact?: boolean;
}

function GoogleDocBrandIcon({ size = 18 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      style={{ flexShrink: 0, display: 'inline-block' }}
    >
      <path
        d="M6 2h8l6 6v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2z"
        fill="#1a73e8"
      />
      <path d="M14 2v6h6" fill="#8ab4f8" />
      <rect x="7.5" y="11" width="9" height="1.6" rx="0.8" fill="#ffffff" />
      <rect x="7.5" y="14.2" width="9" height="1.6" rx="0.8" fill="#ffffff" />
      <rect x="7.5" y="17.4" width="6" height="1.6" rx="0.8" fill="#ffffff" />
    </svg>
  );
}

export default function PostGoogleDocViewer({
  googleDocs,
  compact = false,
}: PostGoogleDocViewerProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [viewerHeightVh, setViewerHeightVh] = useState(compact ? 64 : 84);
  const [isMobile, setIsMobile] = useState(false);
  const [viewMode, setViewMode] = useState<GoogleDocDisplayMode>('preview');
  const [reloadNonce, setReloadNonce] = useState(0);
  const [isFrameLoading, setIsFrameLoading] = useState(true);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const sync = () => setIsMobile(window.innerWidth < 768);
    sync();
    window.addEventListener('resize', sync);
    return () => window.removeEventListener('resize', sync);
  }, []);

  useEffect(() => {
    if (activeIndex >= googleDocs.length) {
      setActiveIndex(0);
    }
  }, [activeIndex, googleDocs.length]);

  const activeDoc = googleDocs[activeIndex] || googleDocs[0];

  useEffect(() => {
    if (!activeDoc) return;
    setViewMode(activeDoc.displayMode === 'edit' ? 'edit' : 'preview');
    setIsFrameLoading(true);
  }, [activeDoc?.id, activeDoc?.displayMode, activeDoc?.url]);

  if (!googleDocs || googleDocs.length === 0 || !activeDoc) return null;

  const resolved = resolveGoogleDocAttachmentUrls(activeDoc);
  const canSwitchToEdit = Boolean(resolved.editEmbedUrl);
  const effectiveMode: GoogleDocDisplayMode =
    viewMode === 'edit' && canSwitchToEdit ? 'edit' : 'preview';

  const iframeSrc =
    effectiveMode === 'edit' && resolved.editEmbedUrl
      ? resolved.editEmbedUrl
      : resolved.previewUrl || activeDoc.url;

  const openUrl = resolved.openUrl || activeDoc.url;
  const pdfExportUrl = resolved.pdfExportUrl;
  const viewerId = `bsis-google-doc-viewer-${activeDoc.id}`;

  const sourceLabel =
    resolved.sourceType === 'google-doc-published'
      ? 'Published Google Doc'
      : resolved.sourceType === 'google-drive-file'
      ? 'Google Drive Document'
      : 'Google Docs';

  return (
    <div
      id={viewerId}
      className="glass-panel"
      style={{
        marginBottom: compact ? '0' : '1.25rem',
        borderRadius: '14px',
        overflow: 'hidden',
        border: '1px solid rgba(26, 115, 232, 0.28)',
        background: 'var(--card-bg)',
      }}
    >
      {/* Top Google Docs Viewer Bar */}
      <div
        style={{
          padding: '0.65rem 0.9rem',
          background: 'var(--bg-secondary)',
          borderBottom: '1px solid var(--border-color)',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.5rem',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
            minWidth: 0,
            flex: '1 1 200px',
          }}
        >
          <div
            style={{
              width: '32px',
              height: '32px',
              borderRadius: '8px',
              background: 'rgba(26, 115, 232, 0.12)',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <GoogleDocBrandIcon size={20} />
          </div>
          <div style={{ minWidth: 0 }}>
            <div
              style={{
                fontWeight: 700,
                fontSize: '0.9rem',
                color: 'var(--text-primary)',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
              title={activeDoc.name}
            >
              {activeDoc.name}
            </div>
            <div style={{ fontSize: '0.73rem', color: 'var(--text-secondary)' }}>
              {sourceLabel}
              {googleDocs.length > 1 ? ` (${activeIndex + 1}/${googleDocs.length})` : ''}
              {canSwitchToEdit
                ? effectiveMode === 'edit'
                  ? ' · ទម្រង់ Google Docs'
                  : ' · ទម្រង់មើលស្អាត'
                : ''}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.35rem' }}>
          {/* Mode Switcher: Preview vs Interactive Google Docs */}
          {canSwitchToEdit && (
            <div
              style={{
                display: 'inline-flex',
                borderRadius: '7px',
                overflow: 'hidden',
                border: '1px solid var(--border-color)',
                background: 'var(--main-bg)',
              }}
              title="ប្តូររបៀបបង្ហាញរវាង មើលស្អាត (Preview) និង ទម្រង់ Google Docs"
            >
              <button
                type="button"
                onClick={() => {
                  if (effectiveMode !== 'preview') {
                    setViewMode('preview');
                    setIsFrameLoading(true);
                  }
                }}
                style={{
                  padding: '0.32rem 0.58rem',
                  border: 'none',
                  background: effectiveMode === 'preview' ? '#1a73e8' : 'transparent',
                  color: effectiveMode === 'preview' ? '#ffffff' : 'var(--text-secondary)',
                  fontSize: '0.74rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                }}
              >
                មើលស្អាត
              </button>
              <button
                type="button"
                onClick={() => {
                  if (effectiveMode !== 'edit') {
                    setViewMode('edit');
                    setIsFrameLoading(true);
                  }
                }}
                style={{
                  padding: '0.32rem 0.58rem',
                  border: 'none',
                  borderLeft: '1px solid var(--border-color)',
                  background: effectiveMode === 'edit' ? '#1a73e8' : 'transparent',
                  color: effectiveMode === 'edit' ? '#ffffff' : 'var(--text-secondary)',
                  fontSize: '0.74rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                }}
              >
                Google Docs
              </button>
            </div>
          )}

          {!isMobile && (
            <div
              style={{
                display: 'inline-flex',
                borderRadius: '7px',
                overflow: 'hidden',
                border: '1px solid var(--border-color)',
              }}
            >
              <button
                type="button"
                onClick={() => setViewerHeightVh((h) => Math.max(48, h - 15))}
                style={{
                  padding: '0.3rem 0.48rem',
                  border: 'none',
                  background: 'var(--main-bg)',
                  color: 'var(--text-primary)',
                  fontSize: '0.74rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
                title="បង្រួមកម្ពស់ប្រអប់អាន"
              >
                −
              </button>
              <button
                type="button"
                onClick={() => setViewerHeightVh((h) => Math.min(130, h + 15))}
                style={{
                  padding: '0.3rem 0.48rem',
                  border: 'none',
                  borderLeft: '1px solid var(--border-color)',
                  background: 'var(--main-bg)',
                  color: 'var(--text-primary)',
                  fontSize: '0.74rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
                title="ពង្រីកកម្ពស់ប្រអប់អាន"
              >
                +
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              setIsFrameLoading(true);
              setReloadNonce((n) => n + 1);
            }}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.26rem',
              padding: '0.34rem 0.52rem',
              borderRadius: '7px',
              border: '1px solid var(--border-color)',
              background: 'var(--main-bg)',
              color: 'var(--text-primary)',
              fontSize: '0.75rem',
              fontWeight: 700,
              cursor: 'pointer',
            }}
            title="ផ្ទុកឯកសារឡើងវិញ"
          >
            <AppIcon name="refresh-cw" size={13} />
          </button>

          <button
            type="button"
            onClick={() => {
              const el = document.getElementById(viewerId);
              if (!document.fullscreenElement && el) {
                el.requestFullscreen().catch(() => undefined);
              } else if (document.fullscreenElement) {
                document.exitFullscreen().catch(() => undefined);
              }
            }}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.28rem',
              padding: '0.34rem 0.6rem',
              borderRadius: '7px',
              border: '1px solid var(--border-color)',
              background: 'var(--main-bg)',
              color: 'var(--text-primary)',
              fontSize: '0.75rem',
              fontWeight: 700,
              cursor: 'pointer',
            }}
            title="មើលពេញអេក្រង់"
          >
            <AppIcon name="maximize" size={13} />
            <span>ពេញអេក្រង់</span>
          </button>

          {pdfExportUrl && (
            <a
              href={pdfExportUrl}
              target="_blank"
              rel="noopener noreferrer"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.28rem',
                padding: '0.34rem 0.62rem',
                borderRadius: '7px',
                border: '1px solid rgba(26, 115, 232, 0.35)',
                background: 'rgba(26, 115, 232, 0.1)',
                color: '#1a73e8',
                fontSize: '0.75rem',
                fontWeight: 700,
                textDecoration: 'none',
              }}
              title="ទាញយកឯកសារនេះជា PDF"
            >
              <AppIcon name="download" size={13} />
              <span>ទាញយក PDF</span>
            </a>
          )}

          <a
            href={openUrl}
            target="_blank"
            rel="noopener noreferrer"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.3rem',
              padding: '0.34rem 0.7rem',
              borderRadius: '7px',
              border: 'none',
              background: '#1a73e8',
              color: '#ffffff',
              fontSize: '0.75rem',
              fontWeight: 700,
              textDecoration: 'none',
            }}
            title="បើកឯកសារផ្ទាល់ក្នុង Google Docs (Tab ថ្មី)"
          >
            <AppIcon name="external-link" size={13} />
            <span>បើកក្នុង Google Docs</span>
          </a>
        </div>
      </div>

      {/* Multi-Google-Doc Switcher Tabs */}
      {googleDocs.length > 1 && (
        <div
          style={{
            display: 'flex',
            gap: '0.35rem',
            padding: '0.45rem 0.85rem',
            background: 'var(--main-bg)',
            borderBottom: '1px solid var(--border-color)',
            overflowX: 'auto',
          }}
        >
          {googleDocs.map((doc, idx) => {
            const active = idx === activeIndex;
            return (
              <button
                key={doc.id}
                type="button"
                onClick={() => setActiveIndex(idx)}
                style={{
                  padding: '0.3rem 0.68rem',
                  borderRadius: '999px',
                  borderWidth: '1px',
                  borderStyle: 'solid',
                  borderColor: active ? '#1a73e8' : 'var(--border-color)',
                  background: active ? 'rgba(26, 115, 232, 0.12)' : 'transparent',
                  color: active ? '#1a73e8' : 'var(--text-secondary)',
                  fontSize: '0.76rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.3rem',
                }}
              >
                <GoogleDocBrandIcon size={13} />
                <span>
                  {idx + 1}. {doc.name}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Embedded Google Docs Frame */}
      <div style={{ width: '100%', background: '#f8fafc', position: 'relative' }}>
        {isFrameLoading && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              background: 'rgba(248, 250, 252, 0.85)',
              color: '#475569',
              fontSize: '0.86rem',
              fontWeight: 600,
              zIndex: 2,
              pointerEvents: 'none',
            }}
          >
            កំពុងផ្ទុកឯកសារ Google Docs...
          </div>
        )}
        <iframe
          key={`${activeDoc.id}-${effectiveMode}-${reloadNonce}`}
          src={iframeSrc}
          title={activeDoc.name}
          allow="clipboard-read; clipboard-write; fullscreen"
          referrerPolicy="no-referrer-when-downgrade"
          onLoad={() => setIsFrameLoading(false)}
          style={{
            width: '100%',
            height: isMobile ? '76vh' : `${viewerHeightVh}vh`,
            minHeight: compact ? '380px' : '500px',
            border: 'none',
            display: 'block',
            background: '#ffffff',
          }}
        />
      </div>

      {/* Subtle Permission / Fallback Tip */}
      <div
        style={{
          padding: '0.45rem 0.9rem',
          background: 'var(--bg-secondary)',
          borderTop: '1px solid var(--border-color)',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.4rem',
          fontSize: '0.74rem',
          color: 'var(--text-secondary)',
        }}
      >
        <span>
          ចំណាំ៖ ប្រសិនបើឯកសារមិនបង្ហាញ ឬសុំសិទ្ធិចូល សូមពិនិត្យការចែករំលែក (Share) ក្នុង Google Docs ឱ្យទៅជា &ldquo;Anyone with the link&rdquo;។
        </span>
        <a
          href={openUrl}
          target="_blank"
          rel="noopener noreferrer"
          style={{
            color: '#1a73e8',
            fontWeight: 700,
            textDecoration: 'none',
            whiteSpace: 'nowrap',
          }}
        >
          បើកឯកសារដើមក្នុង Google Docs →
        </a>
      </div>
    </div>
  );
}

"use client";

import React, { useEffect, useState } from 'react';
import { AppIcon } from '@/components/AppIcons';
import { PostPdfAttachment, buildPdfViewProxyUrl } from './printDocTypes';

export interface PostPdfWebViewerProps {
  pdfFiles: PostPdfAttachment[];
}

export default function PostPdfWebViewer({ pdfFiles }: PostPdfWebViewerProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [viewerHeightVh, setViewerHeightVh] = useState(82);
  const [isMobile, setIsMobile] = useState(false);
  const [mobileRenderMode, setMobileRenderMode] = useState<'native' | 'google'>('native');

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const sync = () => {
      const compact = window.innerWidth < 768;
      setIsMobile(compact);
    };
    sync();
    window.addEventListener('resize', sync);
    return () => window.removeEventListener('resize', sync);
  }, []);

  useEffect(() => {
    if (activeIndex >= pdfFiles.length) {
      setActiveIndex(0);
    }
  }, [activeIndex, pdfFiles.length]);

  if (!pdfFiles || pdfFiles.length === 0) return null;

  const activePdf = pdfFiles[activeIndex] || pdfFiles[0];
  const inlineUrl = buildPdfViewProxyUrl(activePdf, false);
  const downloadUrl = buildPdfViewProxyUrl(activePdf, true);

  // On mobile Android Chrome, Google Docs Viewer allows smooth multi-page scrolling inside iframe
  // when the PDF URL is publicly reachable (https://...), while desktop uses native inline browser PDF viewer.
  const canUseGoogleViewer = /^https:\/\//i.test(activePdf.url);
  const iframeSrc =
    isMobile && mobileRenderMode === 'google' && canUseGoogleViewer
      ? `https://docs.google.com/gview?embedded=true&url=${encodeURIComponent(activePdf.url)}`
      : `${inlineUrl}#toolbar=1&view=FitH`;

  const viewerId = `bsis-pdf-web-viewer-${activePdf.id}`;

  return (
    <div
      id={viewerId}
      className="glass-panel"
      style={{
        marginBottom: '1.25rem',
        borderRadius: '14px',
        overflow: 'hidden',
        border: '1px solid var(--border-color)',
        background: 'var(--card-bg)',
      }}
    >
      {/* Top PDF Viewer Bar */}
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
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', minWidth: 0, flex: '1 1 200px' }}>
          <div
            style={{
              width: '30px',
              height: '30px',
              borderRadius: '8px',
              background: 'rgba(220, 38, 38, 0.14)',
              color: '#dc2626',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <AppIcon name="file-text" size={16} />
          </div>
          <div style={{ minWidth: 0 }}>
            <div
              style={{
                fontWeight: 700,
                fontSize: '0.88rem',
                color: 'var(--text-primary)',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
              title={activePdf.name}
            >
              {activePdf.name}
            </div>
            <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
              ឯកសារ PDF {pdfFiles.length > 1 ? `(${activeIndex + 1}/${pdfFiles.length})` : ''}
              {activePdf.sizeBytes ? ` · ${(activePdf.sizeBytes / (1024 * 1024)).toFixed(2)} MB` : ''}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.35rem' }}>
          {isMobile && canUseGoogleViewer && (
            <button
              type="button"
              onClick={() =>
                setMobileRenderMode((m) => (m === 'native' ? 'google' : 'native'))
              }
              style={{
                padding: '0.34rem 0.6rem',
                borderRadius: '7px',
                border: '1px solid var(--border-color)',
                background: 'var(--main-bg)',
                color: 'var(--text-primary)',
                fontSize: '0.74rem',
                fontWeight: 700,
                cursor: 'pointer',
              }}
              title="ប្តូររបៀបអាន PDF លើទូរស័ព្ទ"
            >
              {mobileRenderMode === 'native' ? 'របៀប Web Scroll' : 'របៀបដើម'}
            </button>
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
                onClick={() => setViewerHeightVh((h) => Math.max(50, h - 15))}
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

          <a
            href={inlineUrl}
            target="_blank"
            rel="noopener noreferrer"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.28rem',
              padding: '0.34rem 0.62rem',
              borderRadius: '7px',
              border: '1px solid rgba(79, 70, 229, 0.35)',
              background: 'rgba(79, 70, 229, 0.12)',
              color: '#4338ca',
              fontSize: '0.75rem',
              fontWeight: 700,
              textDecoration: 'none',
            }}
            title="បើកមើល PDF លើ Tab ថ្មី"
          >
            <AppIcon name="external-link" size={13} />
            <span>បើកផ្ទាំងថ្មី</span>
          </a>

          <a
            href={downloadUrl}
            download={activePdf.name}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.28rem',
              padding: '0.34rem 0.65rem',
              borderRadius: '7px',
              border: 'none',
              background: '#dc2626',
              color: '#ffffff',
              fontSize: '0.75rem',
              fontWeight: 700,
              textDecoration: 'none',
            }}
          >
            <AppIcon name="download" size={13} />
            <span>ទាញយក</span>
          </a>
        </div>
      </div>

      {/* Multi-PDF Switcher Tabs */}
      {pdfFiles.length > 1 && (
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
          {pdfFiles.map((pdf, idx) => {
            const active = idx === activeIndex;
            return (
              <button
                key={pdf.id}
                type="button"
                onClick={() => setActiveIndex(idx)}
                style={{
                  padding: '0.3rem 0.65rem',
                  borderRadius: '999px',
                  borderWidth: '1px',
                  borderStyle: 'solid',
                  borderColor: active ? '#dc2626' : 'var(--border-color)',
                  background: active ? 'rgba(220, 38, 38, 0.12)' : 'transparent',
                  color: active ? '#dc2626' : 'var(--text-secondary)',
                  fontSize: '0.76rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                }}
              >
                {idx + 1}. {pdf.name}
              </button>
            );
          })}
        </div>
      )}

      {/* Inline Web PDF Frame */}
      <div style={{ width: '100%', background: '#1e293b', position: 'relative' }}>
        <iframe
          key={`${activePdf.id}-${mobileRenderMode}`}
          src={iframeSrc}
          title={activePdf.name}
          style={{
            width: '100%',
            height: isMobile ? '74vh' : `${viewerHeightVh}vh`,
            minHeight: '420px',
            border: 'none',
            display: 'block',
            background: '#ffffff',
          }}
        />
      </div>
    </div>
  );
}

"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppIcon } from '@/components/AppIcons';
import {
  PostGoogleDocAttachment,
  resolveGoogleDocAttachmentUrls,
} from '@/utils/googleDocs';
import type {
  GoogleDocLinkItem,
  GoogleDocOutlineItem,
} from '@/utils/googleDocHtmlParser';

export interface PostGoogleDocViewerProps {
  googleDocs: PostGoogleDocAttachment[];
  compact?: boolean;
}

type ViewerMode = 'reader' | 'preview' | 'edit';
type SidebarTab = 'outline' | 'links';

interface LoadedGoogleDocHtml {
  ok: boolean;
  requiresAuth?: boolean;
  unsupported?: boolean;
  error?: string;
  title?: string;
  styles?: string;
  bodyHtml?: string;
  outline: GoogleDocOutlineItem[];
  links: GoogleDocLinkItem[];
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

function OutlineListIcon({ size = 14 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.1"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      style={{ flexShrink: 0, display: 'inline-block' }}
    >
      <line x1="8" y1="6" x2="21" y2="6" />
      <line x1="11" y1="12" x2="21" y2="12" />
      <line x1="11" y1="18" x2="21" y2="18" />
      <circle cx="4" cy="6" r="1.2" fill="currentColor" stroke="none" />
      <circle cx="7" cy="12" r="1.2" fill="currentColor" stroke="none" />
      <circle cx="7" cy="18" r="1.2" fill="currentColor" stroke="none" />
    </svg>
  );
}

function buildReaderSrcDoc(styles: string, bodyHtml: string): string {
  return `<!DOCTYPE html>
<html lang="km">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <style>
    @import url('https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&family=Kantumruy+Pro:wght@300;400;500;600;700&family=Battambang:wght@300;400;700;900&family=Hanuman:wght@300;400;700;900&family=Moul&display=swap');
  </style>
  <style>
    ${styles || ''}
  </style>
  <style>
    html {
      scroll-behavior: smooth;
      background: #eef2f6;
    }
    body {
      margin: 0 !important;
      padding: 18px 14px 36px !important;
      background: #eef2f6 !important;
      max-width: none !important;
      font-family: 'Kantumruy Pro', 'Battambang', 'Inter', Arial, sans-serif;
      color: #0f172a;
      -webkit-font-smoothing: antialiased;
    }
    .bsis-gdoc-root {
      max-width: 840px !important;
      width: 100% !important;
      margin: 0 auto !important;
      background: #ffffff !important;
      border-radius: 10px !important;
      box-shadow: 0 2px 14px rgba(15, 23, 42, 0.08) !important;
      padding: 40px 48px !important;
      box-sizing: border-box !important;
      overflow-wrap: break-word;
      word-wrap: break-word;
    }
    .bsis-gdoc-root img {
      max-width: 100% !important;
      height: auto !important;
    }
    .bsis-gdoc-root table {
      max-width: 100% !important;
    }
    .bsis-gdoc-root a[href] {
      color: #1a73e8 !important;
      text-decoration: underline !important;
      text-underline-offset: 2px;
      cursor: pointer !important;
      transition: background-color 0.15s ease, color 0.15s ease;
    }
    .bsis-gdoc-root a[href]:hover {
      color: #1558b0 !important;
      background: rgba(26, 115, 232, 0.1);
      border-radius: 3px;
    }
    [id] {
      scroll-margin-top: 22px;
    }
    .bsis-jump-flash {
      background: rgba(26, 115, 232, 0.18) !important;
      border-radius: 6px !important;
      outline: 2px solid rgba(26, 115, 232, 0.35);
      transition: background-color 0.6s ease, outline-color 0.6s ease;
    }
    @media (max-width: 720px) {
      body {
        padding: 0 !important;
        background: #ffffff !important;
      }
      .bsis-gdoc-root {
        border-radius: 0 !important;
        box-shadow: none !important;
        padding: 18px 16px 32px !important;
      }
    }
  </style>
</head>
<body>
  ${bodyHtml}
</body>
</html>`;
}

export default function PostGoogleDocViewer({
  googleDocs,
  compact = false,
}: PostGoogleDocViewerProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [viewerHeightVh, setViewerHeightVh] = useState(compact ? 64 : 84);
  const [isMobile, setIsMobile] = useState(false);
  const [viewMode, setViewMode] = useState<ViewerMode>('reader');
  const [reloadNonce, setReloadNonce] = useState(0);
  const [isFrameLoading, setIsFrameLoading] = useState(true);

  // Outline & Hyperlinks sidebar state
  const [showOutline, setShowOutline] = useState(false);
  const [sidebarTab, setSidebarTab] = useState<SidebarTab>('outline');
  const [sidebarFilter, setSidebarFilter] = useState('');
  const [activeHeadingId, setActiveHeadingId] = useState<string | null>(null);

  // Fetched Google Doc HTML/Outline cache (per URL)
  const [docData, setDocData] = useState<LoadedGoogleDocHtml | null>(null);
  const [isLoadingDocData, setIsLoadingDocData] = useState(false);

  const readerIframeRef = useRef<HTMLIFrameElement | null>(null);
  const pendingJumpIdRef = useRef<string | null>(null);
  const cleanupListenersRef = useRef<(() => void) | null>(null);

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
  const resolved = useMemo(
    () => (activeDoc ? resolveGoogleDocAttachmentUrls(activeDoc) : null),
    [activeDoc]
  );

  // Reset initial mode & fetch Google Doc HTML/Outline whenever active doc or reloadNonce changes
  useEffect(() => {
    if (!activeDoc || !resolved) return;

    const initialMode: ViewerMode =
      activeDoc.displayMode === 'edit' && resolved.editEmbedUrl
        ? 'edit'
        : resolved.htmlExportUrl
        ? 'reader'
        : 'preview';

    setViewMode(initialMode);
    setIsFrameLoading(true);
    setActiveHeadingId(null);
    setSidebarFilter('');
    pendingJumpIdRef.current = null;

    if (!resolved.htmlExportUrl) {
      setDocData({
        ok: false,
        unsupported: true,
        outline: [],
        links: [],
        error: 'ឯកសារ Google Drive នេះប្រើទម្រង់ Preview ផ្ទាល់។',
      });
      setIsLoadingDocData(false);
      return;
    }

    let cancelled = false;
    setIsLoadingDocData(true);

    fetch(`/api/google-doc-html?url=${encodeURIComponent(activeDoc.url)}`, {
      cache: 'no-store',
    })
      .then((res) => res.json())
      .then((json) => {
        if (cancelled) return;
        const parsedData: LoadedGoogleDocHtml = {
          ok: Boolean(json?.ok),
          requiresAuth: Boolean(json?.requiresAuth),
          unsupported: Boolean(json?.unsupported),
          error: typeof json?.error === 'string' ? json.error : undefined,
          title: typeof json?.title === 'string' ? json.title : undefined,
          styles: typeof json?.styles === 'string' ? json.styles : '',
          bodyHtml: typeof json?.bodyHtml === 'string' ? json.bodyHtml : '',
          outline: Array.isArray(json?.outline) ? json.outline : [],
          links: Array.isArray(json?.links) ? json.links : [],
        };
        setDocData(parsedData);

        if (parsedData.ok) {
          // If no headings exist but links exist, default sidebar tab to Links for immediate usefulness
          if (parsedData.outline.length === 0 && parsedData.links.length > 0) {
            setSidebarTab('links');
          } else {
            setSidebarTab('outline');
          }
          if (parsedData.outline.length > 0) {
            setActiveHeadingId(parsedData.outline[0].id);
          }
        } else {
          // Automatically fall back to Google's native Preview iframe if doc requires sign-in or HTML export fails
          setViewMode((cur) => (cur === 'reader' ? 'preview' : cur));
        }
      })
      .catch(() => {
        if (cancelled) return;
        setDocData({
          ok: false,
          outline: [],
          links: [],
          error: 'មិនអាចទាញមាតិកា (Outline) បានទេ។',
        });
        setViewMode((cur) => (cur === 'reader' ? 'preview' : cur));
      })
      .finally(() => {
        if (!cancelled) setIsLoadingDocData(false);
      });

    return () => {
      cancelled = true;
    };
  }, [activeDoc?.id, activeDoc?.url, activeDoc?.displayMode, resolved, reloadNonce]);

  useEffect(() => {
    return () => {
      cleanupListenersRef.current?.();
      cleanupListenersRef.current = null;
    };
  }, []);

  const scrollToTargetInReader = useCallback((targetId: string) => {
    const iframe = readerIframeRef.current;
    if (!iframe) return false;
    try {
      const doc = iframe.contentDocument;
      if (!doc) return false;
      const decodedId = (() => {
        try {
          return decodeURIComponent(targetId);
        } catch {
          return targetId;
        }
      })();
      let el: Element | null = doc.getElementById(decodedId) || doc.getElementById(targetId);
      if (!el && typeof CSS !== 'undefined' && typeof CSS.escape === 'function') {
        el = doc.querySelector(`[name="${CSS.escape(decodedId)}"]`);
      }
      if (!el) return false;

      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      el.classList.remove('bsis-jump-flash');
      // Force reflow so repeat jumps replay the highlight flash
      void (el as HTMLElement).offsetWidth;
      el.classList.add('bsis-jump-flash');
      window.setTimeout(() => {
        try {
          el?.classList.remove('bsis-jump-flash');
        } catch {
          // ignore
        }
      }, 1500);

      setActiveHeadingId(decodedId);
      return true;
    } catch {
      return false;
    }
  }, []);

  const handleJumpToTarget = useCallback(
    (targetId: string) => {
      if (!targetId) return;
      if (isMobile) setShowOutline(false);

      if (viewMode === 'reader' && docData?.ok) {
        const scrolled = scrollToTargetInReader(targetId);
        if (!scrolled) {
          pendingJumpIdRef.current = targetId;
        }
        return;
      }

      if (docData?.ok) {
        pendingJumpIdRef.current = targetId;
        setIsFrameLoading(true);
        setViewMode('reader');
      }
    },
    [docData?.ok, isMobile, scrollToTargetInReader, viewMode]
  );

  const handleReaderIframeLoad = useCallback(() => {
    setIsFrameLoading(false);
    cleanupListenersRef.current?.();
    cleanupListenersRef.current = null;

    const iframe = readerIframeRef.current;
    if (!iframe) return;

    try {
      const doc = iframe.contentDocument;
      const win = iframe.contentWindow;
      if (!doc || !win) return;

      // Delegate clicks on all hyperlinks inside the Google Doc:
      // - Internal (#...) anchors smooth-scroll right inside the document
      // - External (http/https/mailto/tel) open safely in a new tab
      const onDocClick = (evt: MouseEvent) => {
        const target = evt.target as HTMLElement | null;
        const anchor = target?.closest?.('a[href]') as HTMLAnchorElement | null;
        if (!anchor) return;
        const rawHref = (anchor.getAttribute('href') || '').trim();
        if (!rawHref) return;

        if (rawHref.startsWith('#')) {
          evt.preventDefault();
          const targetId = rawHref.slice(1).replace(/^heading=/i, '');
          if (targetId) scrollToTargetInReader(targetId);
          return;
        }

        if (/^(https?:|mailto:|tel:)/i.test(rawHref)) {
          anchor.setAttribute('target', '_blank');
          anchor.setAttribute('rel', 'noopener noreferrer');
        }
      };

      doc.addEventListener('click', onDocClick);

      // Lightweight scroll spy to highlight active heading in Outline sidebar
      const outlineIds = (docData?.outline || []).map((item) => item.id);
      let scrollTimer: number | null = null;
      const onScroll = () => {
        if (outlineIds.length === 0) return;
        if (scrollTimer !== null) window.clearTimeout(scrollTimer);
        scrollTimer = window.setTimeout(() => {
          let currentId = outlineIds[0];
          for (const id of outlineIds) {
            const el = doc.getElementById(id);
            if (!el) continue;
            const top = el.getBoundingClientRect().top;
            if (top <= 90) {
              currentId = id;
            } else {
              break;
            }
          }
          setActiveHeadingId(currentId);
        }, 70);
      };
      win.addEventListener('scroll', onScroll, { passive: true });

      cleanupListenersRef.current = () => {
        try {
          doc.removeEventListener('click', onDocClick);
          win.removeEventListener('scroll', onScroll);
          if (scrollTimer !== null) window.clearTimeout(scrollTimer);
        } catch {
          // ignore
        }
      };

      // Execute any pending Outline jump immediately after load
      if (pendingJumpIdRef.current) {
        const jumpId = pendingJumpIdRef.current;
        pendingJumpIdRef.current = null;
        window.setTimeout(() => scrollToTargetInReader(jumpId), 40);
      }
    } catch {
      // ignore cross-origin issues if any
    }
  }, [docData?.outline, scrollToTargetInReader]);

  const readerSrcDoc = useMemo(() => {
    if (!docData?.ok || !docData.bodyHtml) return '';
    return buildReaderSrcDoc(docData.styles || '', docData.bodyHtml);
  }, [docData]);

  if (!googleDocs || googleDocs.length === 0 || !activeDoc || !resolved) return null;

  const canUseReader = Boolean(resolved.htmlExportUrl) && (isLoadingDocData || Boolean(docData?.ok));
  const canSwitchToEdit = Boolean(resolved.editEmbedUrl);
  const effectiveMode: ViewerMode =
    viewMode === 'reader' && canUseReader
      ? 'reader'
      : viewMode === 'edit' && canSwitchToEdit
      ? 'edit'
      : 'preview';

  const externalIframeSrc =
    effectiveMode === 'edit' && resolved.editEmbedUrl
      ? resolved.editEmbedUrl
      : resolved.previewUrl || activeDoc.url;

  const openUrl = resolved.openUrl || activeDoc.url;
  const pdfExportUrl = resolved.pdfExportUrl;
  const viewerId = `bsis-google-doc-viewer-${activeDoc.id}`;

  const outlineItems = docData?.outline || [];
  const linkItems = docData?.links || [];
  const outlineBadgeCount = outlineItems.length > 0 ? outlineItems.length : linkItems.length;

  const normalizedFilter = sidebarFilter.trim().toLowerCase();
  const filteredOutline = normalizedFilter
    ? outlineItems.filter((item) => item.text.toLowerCase().includes(normalizedFilter))
    : outlineItems;
  const filteredLinks = normalizedFilter
    ? linkItems.filter(
        (item) =>
          item.text.toLowerCase().includes(normalizedFilter) ||
          (item.hostLabel || '').toLowerCase().includes(normalizedFilter) ||
          item.href.toLowerCase().includes(normalizedFilter)
      )
    : linkItems;

  const minOutlineLevel = outlineItems.reduce(
    (min, item) => Math.min(min, item.level),
    outlineItems[0]?.level ?? 1
  );

  const sourceLabel =
    resolved.sourceType === 'google-doc-published'
      ? 'Published Google Doc'
      : resolved.sourceType === 'google-drive-file'
      ? 'Google Drive Document'
      : 'Google Docs';

  const handleToggleOutline = () => {
    const nextOpen = !showOutline;
    setShowOutline(nextOpen);
    // When user opens Outline and interactive reader is available, switch to Reader so jumps & doc hyperlinks work seamlessly
    if (nextOpen && docData?.ok && effectiveMode !== 'reader') {
      setIsFrameLoading(true);
      setViewMode('reader');
    }
  };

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
              {docData?.ok
                ? ` · មាតិកា ${outlineItems.length}${linkItems.length > 0 ? ` · តំណភ្ជាប់ ${linkItems.length}` : ''}`
                : effectiveMode === 'edit'
                ? ' · ទម្រង់ Google Docs'
                : ' · ទម្រង់មើលស្អាត'}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.35rem' }}>
          {/* OUTLINE & HYPERLINKS BUTTON */}
          {Boolean(resolved.htmlExportUrl) && (
            <button
              type="button"
              onClick={handleToggleOutline}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.32rem',
                padding: '0.34rem 0.68rem',
                borderRadius: '7px',
                border: showOutline
                  ? '1px solid #1a73e8'
                  : '1px solid rgba(26, 115, 232, 0.35)',
                background: showOutline ? '#1a73e8' : 'rgba(26, 115, 232, 0.1)',
                color: showOutline ? '#ffffff' : '#1a73e8',
                fontSize: '0.76rem',
                fontWeight: 700,
                cursor: 'pointer',
                whiteSpace: 'nowrap',
              }}
              title="បើក/បិទមាតិកា (Outline) និងតំណភ្ជាប់ក្នុងឯកសារ (Hyperlinks)"
            >
              <OutlineListIcon size={14} />
              <span>Outline</span>
              {!isLoadingDocData && docData?.ok && outlineBadgeCount > 0 && (
                <span
                  style={{
                    fontSize: '0.68rem',
                    padding: '0.05rem 0.38rem',
                    borderRadius: '999px',
                    background: showOutline
                      ? 'rgba(255, 255, 255, 0.24)'
                      : 'rgba(26, 115, 232, 0.18)',
                    color: showOutline ? '#ffffff' : '#1a73e8',
                    fontWeight: 700,
                  }}
                >
                  {outlineBadgeCount}
                </span>
              )}
            </button>
          )}

          {/* Mode Switcher: Interactive Reader (Links) | Preview | Google Docs */}
          {(canUseReader || canSwitchToEdit) && (
            <div
              style={{
                display: 'inline-flex',
                borderRadius: '7px',
                overflow: 'hidden',
                border: '1px solid var(--border-color)',
                background: 'var(--main-bg)',
              }}
              title="ប្តូររបៀបបង្ហាញឯកសារ"
            >
              {canUseReader && (
                <button
                  type="button"
                  onClick={() => {
                    if (effectiveMode !== 'reader') {
                      setIsFrameLoading(true);
                      setViewMode('reader');
                    }
                  }}
                  style={{
                    padding: '0.32rem 0.56rem',
                    border: 'none',
                    background: effectiveMode === 'reader' ? '#1a73e8' : 'transparent',
                    color: effectiveMode === 'reader' ? '#ffffff' : 'var(--text-secondary)',
                    fontSize: '0.74rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    whiteSpace: 'nowrap',
                  }}
                  title="មើលឯកសារដែលអាចចុច Hyperlink និង Outline បានផ្ទាល់"
                >
                  អាន + Links
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  if (effectiveMode !== 'preview') {
                    setViewMode('preview');
                    setIsFrameLoading(true);
                  }
                }}
                style={{
                  padding: '0.32rem 0.56rem',
                  border: 'none',
                  borderLeft: canUseReader ? '1px solid var(--border-color)' : 'none',
                  background: effectiveMode === 'preview' ? '#1a73e8' : 'transparent',
                  color: effectiveMode === 'preview' ? '#ffffff' : 'var(--text-secondary)',
                  fontSize: '0.74rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                }}
                title="ទម្រង់ Preview របស់ Google Docs"
              >
                Preview
              </button>
              {canSwitchToEdit && (
                <button
                  type="button"
                  onClick={() => {
                    if (effectiveMode !== 'edit') {
                      setViewMode('edit');
                      setIsFrameLoading(true);
                    }
                  }}
                  style={{
                    padding: '0.32rem 0.56rem',
                    border: 'none',
                    borderLeft: '1px solid var(--border-color)',
                    background: effectiveMode === 'edit' ? '#1a73e8' : 'transparent',
                    color: effectiveMode === 'edit' ? '#ffffff' : 'var(--text-secondary)',
                    fontSize: '0.74rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    whiteSpace: 'nowrap',
                  }}
                  title="ទម្រង់ Google Docs ពេញ"
                >
                  Google Docs
                </button>
              )}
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
            title="ផ្ទុកឯកសារ និង Outline ឡើងវិញ"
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

      {/* Main Viewer Body: Optional Left Outline/Links Sidebar + Document Frame */}
      <div
        style={{
          display: 'flex',
          position: 'relative',
          width: '100%',
          height: isMobile ? '76vh' : `${viewerHeightVh}vh`,
          minHeight: compact ? '380px' : '500px',
          background: '#eef2f6',
          overflow: 'hidden',
        }}
      >
        {/* Outline & Hyperlinks Sidebar */}
        {showOutline && (
          <aside
            style={
              isMobile
                ? {
                    position: 'absolute',
                    inset: 0,
                    zIndex: 15,
                    background: 'var(--card-bg)',
                    display: 'flex',
                    flexDirection: 'column',
                    overflow: 'hidden',
                  }
                : {
                    width: '275px',
                    flexShrink: 0,
                    background: 'var(--card-bg)',
                    borderRight: '1px solid var(--border-color)',
                    display: 'flex',
                    flexDirection: 'column',
                    overflow: 'hidden',
                    zIndex: 5,
                  }
            }
          >
            {/* Sidebar Header + Tabs */}
            <div
              style={{
                padding: '0.55rem 0.65rem',
                borderBottom: '1px solid var(--border-color)',
                background: 'var(--bg-secondary)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '0.35rem',
              }}
            >
              <div
                style={{
                  display: 'inline-flex',
                  borderRadius: '7px',
                  overflow: 'hidden',
                  border: '1px solid var(--border-color)',
                  background: 'var(--main-bg)',
                  flex: 1,
                }}
              >
                <button
                  type="button"
                  onClick={() => setSidebarTab('outline')}
                  style={{
                    flex: 1,
                    padding: '0.3rem 0.45rem',
                    border: 'none',
                    background: sidebarTab === 'outline' ? '#1a73e8' : 'transparent',
                    color: sidebarTab === 'outline' ? '#ffffff' : 'var(--text-secondary)',
                    fontSize: '0.75rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    whiteSpace: 'nowrap',
                  }}
                >
                  មាតិកា ({outlineItems.length})
                </button>
                <button
                  type="button"
                  onClick={() => setSidebarTab('links')}
                  style={{
                    flex: 1,
                    padding: '0.3rem 0.45rem',
                    border: 'none',
                    borderLeft: '1px solid var(--border-color)',
                    background: sidebarTab === 'links' ? '#1a73e8' : 'transparent',
                    color: sidebarTab === 'links' ? '#ffffff' : 'var(--text-secondary)',
                    fontSize: '0.75rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    whiteSpace: 'nowrap',
                  }}
                >
                  តំណភ្ជាប់ ({linkItems.length})
                </button>
              </div>
              <button
                type="button"
                onClick={() => setShowOutline(false)}
                style={{
                  padding: '0.28rem',
                  borderRadius: '6px',
                  border: '1px solid var(--border-color)',
                  background: 'var(--main-bg)',
                  color: 'var(--text-secondary)',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
                title="បិទផ្ទាំង Outline"
              >
                <AppIcon name="x" size={14} />
              </button>
            </div>

            {/* Search Filter inside Outline/Links when list is long */}
            {docData?.ok &&
              ((sidebarTab === 'outline' && outlineItems.length > 6) ||
                (sidebarTab === 'links' && linkItems.length > 6)) && (
                <div
                  style={{
                    padding: '0.45rem 0.6rem',
                    borderBottom: '1px solid var(--border-color)',
                    background: 'var(--main-bg)',
                    position: 'relative',
                  }}
                >
                  <input
                    type="text"
                    value={sidebarFilter}
                    onChange={(e) => setSidebarFilter(e.target.value)}
                    placeholder={
                      sidebarTab === 'outline'
                        ? 'ស្វែងរកចំណងជើង...'
                        : 'ស្វែងរកតំណភ្ជាប់...'
                    }
                    style={{
                      width: '100%',
                      padding: '0.35rem 1.8rem 0.35rem 0.55rem',
                      borderRadius: '7px',
                      border: '1px solid var(--border-color)',
                      background: 'var(--bg-secondary)',
                      color: 'var(--text-primary)',
                      fontSize: '0.78rem',
                      outline: 'none',
                      boxSizing: 'border-box',
                    }}
                  />
                  {sidebarFilter && (
                    <button
                      type="button"
                      onClick={() => setSidebarFilter('')}
                      style={{
                        position: 'absolute',
                        right: '0.9rem',
                        top: '50%',
                        transform: 'translateY(-50%)',
                        border: 'none',
                        background: 'transparent',
                        color: 'var(--text-secondary)',
                        cursor: 'pointer',
                        padding: '0.15rem',
                        display: 'inline-flex',
                      }}
                      title="សម្អាត"
                    >
                      <AppIcon name="x" size={13} />
                    </button>
                  )}
                </div>
              )}

            {/* Sidebar Scrollable Content */}
            <div style={{ flex: 1, overflowY: 'auto', padding: '0.5rem' }}>
              {isLoadingDocData ? (
                <div
                  style={{
                    padding: '1.25rem 0.75rem',
                    textAlign: 'center',
                    color: 'var(--text-secondary)',
                    fontSize: '0.8rem',
                  }}
                >
                  កំពុងទាញមាតិកា (Outline) និងតំណភ្ជាប់...
                </div>
              ) : !docData?.ok ? (
                <div
                  style={{
                    padding: '0.75rem',
                    borderRadius: '8px',
                    background: 'rgba(245, 158, 11, 0.1)',
                    border: '1px solid rgba(245, 158, 11, 0.3)',
                    color: 'var(--text-primary)',
                    fontSize: '0.78rem',
                    lineHeight: 1.55,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.55rem',
                  }}
                >
                  <div style={{ fontWeight: 700, color: '#b45309', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                    <AppIcon name="alert-triangle" size={14} />
                    <span>មិនអាចទាញ Outline បានទេ</span>
                  </div>
                  <div>
                    {docData?.error ||
                      'សូមបើកការចែករំលែក Share ក្នុង Google Docs ឱ្យទៅជា "Anyone with the link" ដើម្បីប្រើ Outline និងចុច Hyperlinks ផ្ទាល់។'}
                  </div>
                  <a
                    href={openUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '0.3rem',
                      padding: '0.4rem 0.65rem',
                      borderRadius: '7px',
                      background: '#1a73e8',
                      color: '#ffffff',
                      fontWeight: 700,
                      textDecoration: 'none',
                      fontSize: '0.76rem',
                    }}
                  >
                    <AppIcon name="external-link" size={13} />
                    <span>បើកក្នុង Google Docs</span>
                  </a>
                </div>
              ) : sidebarTab === 'outline' ? (
                filteredOutline.length === 0 ? (
                  <div
                    style={{
                      padding: '1rem 0.65rem',
                      textAlign: 'center',
                      color: 'var(--text-secondary)',
                      fontSize: '0.78rem',
                      lineHeight: 1.55,
                    }}
                  >
                    {normalizedFilter ? (
                      <span>រកមិនឃើញចំណងជើងដែលត្រូវគ្នាទេ។</span>
                    ) : (
                      <>
                        <div>ឯកសារនេះមិនទាន់មានចំណងជើង (Heading 1, 2, 3) ក្នុង Google Docs ទេ។</div>
                        {linkItems.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setSidebarTab('links')}
                            style={{
                              marginTop: '0.6rem',
                              padding: '0.35rem 0.68rem',
                              borderRadius: '7px',
                              border: '1px solid rgba(26, 115, 232, 0.35)',
                              background: 'rgba(26, 115, 232, 0.1)',
                              color: '#1a73e8',
                              fontSize: '0.76rem',
                              fontWeight: 700,
                              cursor: 'pointer',
                            }}
                          >
                            មើលតំណភ្ជាប់ទាំង {linkItems.length} ក្នុងឯកសារ →
                          </button>
                        )}
                      </>
                    )}
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.18rem' }}>
                    {filteredOutline.map((item) => {
                      const depth = Math.max(0, Math.min(3, item.level - minOutlineLevel));
                      const isActive = activeHeadingId === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleJumpToTarget(item.id)}
                          style={{
                            width: '100%',
                            textAlign: 'left',
                            padding: '0.42rem 0.55rem',
                            paddingLeft: `${0.55 + depth * 0.72}rem`,
                            borderRadius: '7px',
                            border: 'none',
                            borderLeft: isActive
                              ? '3px solid #1a73e8'
                              : '3px solid transparent',
                            background: isActive
                              ? 'rgba(26, 115, 232, 0.12)'
                              : 'transparent',
                            color: isActive ? '#1a73e8' : 'var(--text-primary)',
                            fontSize: depth === 0 ? '0.82rem' : depth === 1 ? '0.79rem' : '0.76rem',
                            fontWeight: depth === 0 ? 700 : depth === 1 ? 600 : 500,
                            lineHeight: 1.38,
                            cursor: 'pointer',
                            wordBreak: 'break-word',
                          }}
                          title={`លោតទៅកាន់៖ ${item.text}`}
                        >
                          {item.text}
                        </button>
                      );
                    })}
                  </div>
                )
              ) : filteredLinks.length === 0 ? (
                <div
                  style={{
                    padding: '1rem 0.65rem',
                    textAlign: 'center',
                    color: 'var(--text-secondary)',
                    fontSize: '0.78rem',
                  }}
                >
                  {normalizedFilter
                    ? 'រកមិនឃើញតំណភ្ជាប់ដែលត្រូវគ្នាទេ។'
                    : 'មិនមានតំណភ្ជាប់ (Hyperlink) ក្នុងឯកសារនេះទេ។'}
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.32rem' }}>
                  {filteredLinks.map((link) =>
                    link.isInternal && link.targetId ? (
                      <button
                        key={link.id}
                        type="button"
                        onClick={() => handleJumpToTarget(link.targetId!)}
                        style={{
                          width: '100%',
                          textAlign: 'left',
                          padding: '0.46rem 0.58rem',
                          borderRadius: '8px',
                          border: '1px solid var(--border-color)',
                          background: 'var(--main-bg)',
                          color: 'var(--text-primary)',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'flex-start',
                          gap: '0.4rem',
                        }}
                        title={`លោតទៅផ្នែកក្នុងឯកសារ៖ ${link.text}`}
                      >
                        <AppIcon
                          name="hash"
                          size={13}
                          style={{ color: '#1a73e8', marginTop: '0.15rem' }}
                        />
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div
                            style={{
                              fontSize: '0.79rem',
                              fontWeight: 600,
                              color: '#1a73e8',
                              lineHeight: 1.35,
                              wordBreak: 'break-word',
                            }}
                          >
                            {link.text}
                          </div>
                          <div style={{ fontSize: '0.69rem', color: 'var(--text-secondary)' }}>
                            លោតទៅផ្នែកក្នុងឯកសារ
                          </div>
                        </div>
                      </button>
                    ) : (
                      <a
                        key={link.id}
                        href={link.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{
                          padding: '0.46rem 0.58rem',
                          borderRadius: '8px',
                          border: '1px solid var(--border-color)',
                          background: 'var(--main-bg)',
                          color: 'var(--text-primary)',
                          textDecoration: 'none',
                          display: 'flex',
                          alignItems: 'flex-start',
                          gap: '0.4rem',
                        }}
                        title={link.href}
                      >
                        <AppIcon
                          name="external-link"
                          size={13}
                          style={{ color: '#1a73e8', marginTop: '0.15rem' }}
                        />
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div
                            style={{
                              fontSize: '0.79rem',
                              fontWeight: 600,
                              color: '#1a73e8',
                              lineHeight: 1.35,
                              wordBreak: 'break-word',
                            }}
                          >
                            {link.text}
                          </div>
                          {link.hostLabel && (
                            <div
                              style={{
                                fontSize: '0.69rem',
                                color: 'var(--text-secondary)',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {link.hostLabel}
                            </div>
                          )}
                        </div>
                      </a>
                    )
                  )}
                </div>
              )}
            </div>
          </aside>
        )}

        {/* Document Viewport */}
        <div style={{ flex: 1, minWidth: 0, position: 'relative', height: '100%' }}>
          {(isFrameLoading || (effectiveMode === 'reader' && isLoadingDocData)) && (
            <div
              style={{
                position: 'absolute',
                inset: 0,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                background: 'rgba(248, 250, 252, 0.88)',
                color: '#475569',
                fontSize: '0.86rem',
                fontWeight: 600,
                zIndex: 3,
                pointerEvents: 'none',
              }}
            >
              កំពុងផ្ទុកឯកសារ Google Docs...
            </div>
          )}

          {effectiveMode === 'reader' && docData?.ok && readerSrcDoc ? (
            <iframe
              ref={readerIframeRef}
              key={`reader-${activeDoc.id}-${reloadNonce}`}
              srcDoc={readerSrcDoc}
              title={activeDoc.name}
              onLoad={handleReaderIframeLoad}
              style={{
                width: '100%',
                height: '100%',
                border: 'none',
                display: 'block',
                background: '#eef2f6',
              }}
            />
          ) : effectiveMode !== 'reader' ? (
            <iframe
              key={`embed-${activeDoc.id}-${effectiveMode}-${reloadNonce}`}
              src={externalIframeSrc}
              title={activeDoc.name}
              allow="clipboard-read; clipboard-write; fullscreen"
              referrerPolicy="no-referrer-when-downgrade"
              onLoad={() => setIsFrameLoading(false)}
              style={{
                width: '100%',
                height: '100%',
                border: 'none',
                display: 'block',
                background: '#ffffff',
              }}
            />
          ) : null}
        </div>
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
          {effectiveMode === 'reader'
            ? 'កំពុងប្រើទម្រង់ អាន + Links — អាចចុចប៊ូតុង Outline ដើម្បីលោតទៅចំណងជើង និងចុច Hyperlink ក្នុងឯកសារបានផ្ទាល់។'
            : 'ចំណាំ៖ ប្រសិនបើឯកសារមិនបង្ហាញ ឬសុំសិទ្ធិចូល សូមពិនិត្យការចែករំលែក (Share) ក្នុង Google Docs ឱ្យទៅជា "Anyone with the link"។'}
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

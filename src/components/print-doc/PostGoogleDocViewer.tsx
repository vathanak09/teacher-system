"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppIcon } from '@/components/AppIcons';
import {
  PostGoogleDocAttachment,
  resolveGoogleDocAttachmentUrls,
} from '@/utils/googleDocs';
import type { GoogleDocOutlineItem } from '@/utils/googleDocHtmlParser';
import { useIsDarkTheme } from '@/utils/useIsDarkTheme';
import {
  buildOutlineTree,
  collectAllParentOutlineIds,
  flattenVisibleOutlineNodes,
  getDefaultCollapsedOutlineIds,
  toggleOutlineCollapseId,
} from '@/utils/outlineTree';
import OutlineTreeList from './OutlineTreeList';
import MultiLangTypographyPanel from '@/components/MultiLangTypographyPopover';
import {
  MultiLangTypographyConfig,
  ScriptLangKey,
  createDefaultLangTypography,
  hasActiveLangTypography,
  loadLangTypographyFonts,
  loadSavedViewerLangTypography,
  saveViewerLangTypography,
  stripLangSpansFromRoot,
  tagLangSpansInRoot,
} from '@/utils/langTypography';
import {
  extractPrimaryFontName,
  getGoogleFontStylesheetUrl,
  isPreloadedOrSystemFont,
} from '@/utils/editorFonts';

export interface PostGoogleDocViewerProps {
  googleDocs: PostGoogleDocAttachment[];
  compact?: boolean;
}

type ViewerMode = 'preview' | 'edit';

interface LoadedGoogleDocHtml {
  ok: boolean;
  requiresAuth?: boolean;
  unsupported?: boolean;
  error?: string;
  title?: string;
  styles?: string;
  bodyHtml?: string;
  outline: GoogleDocOutlineItem[];
}

const DEFAULT_PREVIEW_FONT = 'Kantumruy Pro';
const DEFAULT_PREVIEW_FONT_SIZE_PT = 8;
const MIN_FONT_SIZE_PT = 6;
const MAX_FONT_SIZE_PT = 24;
const DEFAULT_PREVIEW_LINE_HEIGHT = 1.5;
const MIN_LINE_HEIGHT = 0.8;
const MAX_LINE_HEIGHT = 2.5;
const DEFAULT_PREVIEW_SPACE_BEFORE_PT = 2;
const DEFAULT_PREVIEW_SPACE_AFTER_PT = 2;
const MIN_PARAGRAPH_SPACING_PT = 0;
const MAX_PARAGRAPH_SPACING_PT = 24;
const OUTLINE_LEVELS_STORAGE_KEY = 'bsis_gdoc_outline_levels_v3';
const ALL_HEADING_LEVELS = [0, 1, 2, 3, 4, 5, 6];
const DEFAULT_OUTLINE_LEVELS = ALL_HEADING_LEVELS;

const PREVIEW_FONT_OPTIONS: { value: string; label: string }[] = [
  { value: 'LXGW WenKai Screen', label: 'LXGW WenKai (霞鹜文楷)' },
  { value: 'ToneOZ-Pinyin-WenKai-Regular', label: 'ToneOZ Pinyin WenKai (拼音文楷)' },
  { value: 'Kantumruy Pro', label: 'Kantumruy Pro' },
  { value: 'Battambang', label: 'Battambang' },
  { value: 'Hanuman', label: 'Hanuman' },
  { value: 'Suwannaphum', label: 'Suwannaphum' },
  { value: 'Noto Sans Khmer', label: 'Noto Sans Khmer' },
  { value: 'Siemreap', label: 'Siemreap' },
  { value: 'Khmer', label: 'Khmer' },
  { value: 'Moul', label: 'Moul' },
  { value: 'Inter', label: 'Inter' },
  { value: '__original__', label: 'ដើម (Google Docs)' },
];

const FONT_SIZE_PRESETS = [6, 7, 8, 9, 10, 11, 12, 14, 16, 18, 20, 22, 24];
const LINE_HEIGHT_PRESETS = [0.9, 1, 1.15, 1.25, 1.4, 1.5, 1.65, 1.8, 2, 2.5];
const PARAGRAPH_SPACING_PRESETS = [0, 0.5, 1, 1.5, 2, 3, 4, 6, 8, 10, 12, 16];

function getHeadingLevelLabel(level: number): string {
  if (level === 0) return 'Title';
  return `H${level}`;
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

function LineSpacingIcon({ size = 13 }: { size?: number }) {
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
      <path d="M6 4v16" />
      <polyline points="3 7 6 4 9 7" />
      <polyline points="3 17 6 20 9 17" />
      <line x1="12" y1="6" x2="21" y2="6" />
      <line x1="12" y1="12" x2="21" y2="12" />
      <line x1="12" y1="18" x2="21" y2="18" />
    </svg>
  );
}

function buildPreviewTypographyCss(
  fontFamily: string,
  fontSizePt: number,
  lineHeight: number,
  spaceBeforePt: number,
  spaceAfterPt: number
): string {
  const safeSize = Math.max(
    MIN_FONT_SIZE_PT,
    Math.min(MAX_FONT_SIZE_PT, Number(fontSizePt) || DEFAULT_PREVIEW_FONT_SIZE_PT)
  );
  const safeLineHeight = Math.max(
    MIN_LINE_HEIGHT,
    Math.min(MAX_LINE_HEIGHT, Number(lineHeight) || DEFAULT_PREVIEW_LINE_HEIGHT)
  );
  const rawBefore = Number(spaceBeforePt);
  const safeBeforePt = Math.max(
    MIN_PARAGRAPH_SPACING_PT,
    Math.min(
      MAX_PARAGRAPH_SPACING_PT,
      Number.isFinite(rawBefore) ? rawBefore : DEFAULT_PREVIEW_SPACE_BEFORE_PT
    )
  );
  const rawAfter = Number(spaceAfterPt);
  const safeAfterPt = Math.max(
    MIN_PARAGRAPH_SPACING_PT,
    Math.min(
      MAX_PARAGRAPH_SPACING_PT,
      Number.isFinite(rawAfter) ? rawAfter : DEFAULT_PREVIEW_SPACE_AFTER_PT
    )
  );
  const titleSize = (safeSize * 1.65).toFixed(2);
  const h1Size = (safeSize * 1.45).toFixed(2);
  const h2Size = (safeSize * 1.28).toFixed(2);
  const h3Size = (safeSize * 1.15).toFixed(2);
  const h4Size = (safeSize * 1.06).toFixed(2);

  const fontRule =
    fontFamily && fontFamily !== '__original__'
      ? `font-family: '${fontFamily.replace(/'/g, '')}', 'Kantumruy Pro', 'Battambang', 'Inter', Arial, sans-serif !important;`
      : '';

  return `
    body,
    .bsis-gdoc-root,
    .bsis-gdoc-root p,
    .bsis-gdoc-root span,
    .bsis-gdoc-root li,
    .bsis-gdoc-root td,
    .bsis-gdoc-root th,
    .bsis-gdoc-root div,
    .bsis-gdoc-root a,
    .bsis-gdoc-root blockquote {
      ${fontRule}
      font-size: ${safeSize}pt !important;
      line-height: ${safeLineHeight} !important;
    }
    .bsis-gdoc-root p,
    .bsis-gdoc-root li,
    .bsis-gdoc-root h1,
    .bsis-gdoc-root h2,
    .bsis-gdoc-root h3,
    .bsis-gdoc-root h4,
    .bsis-gdoc-root h5,
    .bsis-gdoc-root h6,
    .bsis-gdoc-root blockquote {
      margin-top: 0 !important;
      margin-bottom: 0 !important;
      padding-top: ${safeBeforePt}pt !important;
      padding-bottom: ${safeAfterPt}pt !important;
    }
    .bsis-gdoc-root p.title,
    .bsis-gdoc-root p.title *,
    .bsis-gdoc-root p.subtitle,
    .bsis-gdoc-root p.subtitle * {
      ${fontRule}
      font-size: ${titleSize}pt !important;
      line-height: ${safeLineHeight} !important;
    }
    .bsis-gdoc-root h1,
    .bsis-gdoc-root h1 * {
      ${fontRule}
      font-size: ${h1Size}pt !important;
      line-height: ${safeLineHeight} !important;
    }
    .bsis-gdoc-root h2,
    .bsis-gdoc-root h2 * {
      ${fontRule}
      font-size: ${h2Size}pt !important;
      line-height: ${safeLineHeight} !important;
    }
    .bsis-gdoc-root h3,
    .bsis-gdoc-root h3 * {
      ${fontRule}
      font-size: ${h3Size}pt !important;
      line-height: ${safeLineHeight} !important;
    }
    .bsis-gdoc-root h4,
    .bsis-gdoc-root h4 *,
    .bsis-gdoc-root h5,
    .bsis-gdoc-root h5 *,
    .bsis-gdoc-root h6,
    .bsis-gdoc-root h6 * {
      ${fontRule}
      font-size: ${h4Size}pt !important;
      line-height: ${safeLineHeight} !important;
    }
  `;
}

function buildReaderSrcDoc(
  styles: string,
  bodyHtml: string,
  initialFontFamily: string,
  initialFontSizePt: number,
  initialLineHeight: number,
  initialSpaceBeforePt: number,
  initialSpaceAfterPt: number
): string {
  return `<!DOCTYPE html>
<html lang="km">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <style>
    @import url('https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&family=Kantumruy+Pro:wght@300;400;500;600;700&family=Battambang:wght@100;300;400;700;900&family=Hanuman:wght@100;300;400;700;900&family=Suwannaphum:wght@100;300;400;700;900&family=Noto+Sans+Khmer:wght@300;400;500;600;700&family=Siemreap&family=Khmer&family=Moul&display=swap');
    @import url('https://cdn.jsdelivr.net/npm/lxgw-wenkai-screen-webfont@1.1.0/style.css');
    @import url('https://cdn.jsdelivr.net/npm/@chinese-fonts/toneoz-pinyin-wenkai/dist/ToneOZ-Pinyin-WenKai-Regular/result.css');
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
      padding: 36px 44px !important;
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
  <style id="bsis-preview-typography">
    ${buildPreviewTypographyCss(
      initialFontFamily,
      initialFontSizePt,
      initialLineHeight,
      initialSpaceBeforePt,
      initialSpaceAfterPt
    )}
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
  // Always open default in Preview mode
  const [viewMode, setViewMode] = useState<ViewerMode>('preview');
  const [reloadNonce, setReloadNonce] = useState(0);
  const [isFrameLoading, setIsFrameLoading] = useState(true);

  // Preview Typography Controls (Default: Kantumruy Pro, 8pt, Line spacing 1.5, Before/After 2pt)
  const [previewFont, setPreviewFont] = useState<string>(DEFAULT_PREVIEW_FONT);
  const [previewFontSizePt, setPreviewFontSizePt] = useState<number>(DEFAULT_PREVIEW_FONT_SIZE_PT);
  const [previewLineHeight, setPreviewLineHeight] = useState<number>(DEFAULT_PREVIEW_LINE_HEIGHT);
  const [previewSpaceBeforePt, setPreviewSpaceBeforePt] = useState<number>(
    DEFAULT_PREVIEW_SPACE_BEFORE_PT
  );
  const [previewSpaceAfterPt, setPreviewSpaceAfterPt] = useState<number>(
    DEFAULT_PREVIEW_SPACE_AFTER_PT
  );
  const [langTypography, setLangTypography] = useState<MultiLangTypographyConfig>(() =>
    createDefaultLangTypography('pt')
  );
  const [showLangPopover, setShowLangPopover] = useState(false);
  const langPopoverRef = useRef<HTMLDivElement | null>(null);
  const langTypographyRef = useRef<MultiLangTypographyConfig>(langTypography);

  // Outline sidebar & Heading-level checkbox dropdown state (Default: H1 only)
  const [showOutline, setShowOutline] = useState(false);
  const [sidebarFilter, setSidebarFilter] = useState('');
  const [activeHeadingId, setActiveHeadingId] = useState<string | null>(null);
  const [selectedLevels, setSelectedLevels] = useState<number[]>(DEFAULT_OUTLINE_LEVELS);
  const [showLevelDropdown, setShowLevelDropdown] = useState(false);

  // Fetched Google Doc HTML/Outline cache
  const [docData, setDocData] = useState<LoadedGoogleDocHtml | null>(null);
  const [isLoadingDocData, setIsLoadingDocData] = useState(false);

  const readerIframeRef = useRef<HTMLIFrameElement | null>(null);
  const pendingJumpIdRef = useRef<string | null>(null);
  const cleanupListenersRef = useRef<(() => void) | null>(null);
  const levelDropdownRef = useRef<HTMLDivElement | null>(null);
  const previewFontRef = useRef<string>(previewFont);
  const previewFontSizeRef = useRef<number>(previewFontSizePt);
  const previewLineHeightRef = useRef<number>(previewLineHeight);
  const previewSpaceBeforeRef = useRef<number>(previewSpaceBeforePt);
  const previewSpaceAfterRef = useRef<number>(previewSpaceAfterPt);

  useEffect(() => {
    previewFontRef.current = previewFont;
    previewFontSizeRef.current = previewFontSizePt;
    previewLineHeightRef.current = previewLineHeight;
    previewSpaceBeforeRef.current = previewSpaceBeforePt;
    previewSpaceAfterRef.current = previewSpaceAfterPt;
    langTypographyRef.current = langTypography;
  }, [previewFont, previewFontSizePt, previewLineHeight, previewSpaceBeforePt, previewSpaceAfterPt, langTypography]);

  useEffect(() => {
    if (!showLangPopover) return;
    const onDown = (e: MouseEvent) => {
      if (langPopoverRef.current && !langPopoverRef.current.contains(e.target as Node)) {
        setShowLangPopover(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [showLangPopover]);

  // Restore saved Outline heading-level checkbox selection
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const saved = localStorage.getItem(OUTLINE_LEVELS_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          const valid = parsed.filter(
            (n): n is number => typeof n === 'number' && n >= 0 && n <= 6
          );
          if (valid.length > 0) setSelectedLevels(valid);
        }
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const sync = () => setIsMobile(window.innerWidth < 768);
    sync();
    window.addEventListener('resize', sync);
    return () => window.removeEventListener('resize', sync);
  }, []);

  // Close heading-level dropdown on outside click
  useEffect(() => {
    if (!showLevelDropdown) return;
    const onPointerDown = (e: MouseEvent) => {
      if (levelDropdownRef.current && !levelDropdownRef.current.contains(e.target as Node)) {
        setShowLevelDropdown(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, [showLevelDropdown]);

  useEffect(() => {
    if (activeIndex >= googleDocs.length) {
      setActiveIndex(0);
    }
  }, [activeIndex, googleDocs.length]);

  const activeDoc = googleDocs[activeIndex] || googleDocs[0];
  const activeDocId = activeDoc?.id || '';
  const activeDocUrl = activeDoc?.url || '';
  const resolved = useMemo(
    () => (activeDocUrl ? resolveGoogleDocAttachmentUrls({ url: activeDocUrl }) : null),
    [activeDocUrl]
  );

  const updateSelectedLevels = (next: number[]) => {
    setSelectedLevels(next);
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(OUTLINE_LEVELS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
    }
  };

  // Always default to Preview when switching docs or reloading, and fetch Google Doc HTML/Outline
  useEffect(() => {
    if (!activeDocUrl || !resolved) return;

    setViewMode('preview');
    setIsFrameLoading(true);
    setActiveHeadingId(null);
    setSidebarFilter('');
    setShowLevelDropdown(false);
    pendingJumpIdRef.current = null;

    if (!resolved.htmlExportUrl) {
      setDocData({
        ok: false,
        unsupported: true,
        outline: [],
        error: 'ឯកសារ Google Drive នេះប្រើទម្រង់ Preview ផ្ទាល់។',
      });
      setIsLoadingDocData(false);
      return;
    }

    let cancelled = false;
    setIsLoadingDocData(true);

    fetch(`/api/google-doc-html?url=${encodeURIComponent(activeDocUrl)}`, {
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
        };
        setDocData(parsedData);

        if (parsedData.ok && parsedData.outline.length > 0) {
          setActiveHeadingId(parsedData.outline[0].id);
        }
      })
      .catch(() => {
        if (cancelled) return;
        setDocData({
          ok: false,
          outline: [],
          error: 'មិនអាចទាញមាតិកា (Outline) បានទេ។',
        });
      })
      .finally(() => {
        if (!cancelled) setIsLoadingDocData(false);
      });

    return () => {
      cancelled = true;
    };
  }, [activeDocId, activeDocUrl, resolved, reloadNonce]);

  useEffect(() => {
    return () => {
      cleanupListenersRef.current?.();
      cleanupListenersRef.current = null;
    };
  }, []);

  // Apply Preview typography changes live inside the reader iframe without reloading or losing scroll position
  const applyTypographyToReader = useCallback(
    (
      fontFamily: string,
      fontSizePt: number,
      lineHeight: number,
      spaceBeforePt: number,
      spaceAfterPt: number
    ) => {
      const iframe = readerIframeRef.current;
      if (!iframe) return;
      try {
        const doc = iframe.contentDocument;
        if (!doc || !doc.head) return;
        let styleEl = doc.getElementById('bsis-preview-typography') as HTMLStyleElement | null;
        if (!styleEl) {
          styleEl = doc.createElement('style');
          styleEl.id = 'bsis-preview-typography';
          doc.head.appendChild(styleEl);
        }
        styleEl.textContent = buildPreviewTypographyCss(
          fontFamily,
          fontSizePt,
          lineHeight,
          spaceBeforePt,
          spaceAfterPt
        );

        const activeLang = langTypographyRef.current;
        const langEnabled = hasActiveLangTypography(activeLang);
        if (doc.body) {
          if (langEnabled) {
            tagLangSpansInRoot(doc.body, activeLang);
          } else {
            stripLangSpansFromRoot(doc.body);
          }
        }
        let langStyleEl = doc.getElementById('bsis-preview-lang-typography') as HTMLStyleElement | null;
        if (langEnabled) {
          if (!langStyleEl) {
            langStyleEl = doc.createElement('style');
            langStyleEl.id = 'bsis-preview-lang-typography';
            doc.head.appendChild(langStyleEl);
          }
          const basePt = Math.max(6, fontSizePt || 10);
          const rules: string[] = [];
          for (const k of ['km', 'en', 'zh'] as ScriptLangKey[]) {
            const item = activeLang[k];
            const decls: string[] = [];
            if (item?.fontFamily?.trim()) {
              const fam = item.fontFamily.replace(/[;{}<>]/g, '').trim();
              decls.push(`font-family: ${fam} !important;`);
              const primary = extractPrimaryFontName(fam);
              if (primary && !isPreloadedOrSystemFont(primary)) {
                const href = getGoogleFontStylesheetUrl(primary);
                const linkId = `bsis-gdoc-gfont-${primary.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
                if (href && !doc.getElementById(linkId)) {
                  const lk = doc.createElement('link');
                  lk.id = linkId;
                  lk.rel = 'stylesheet';
                  lk.href = href;
                  doc.head.appendChild(lk);
                }
              }
            }
            if (item?.fontSize !== null && Number.isFinite(item?.fontSize)) {
              const ratio = Math.max(0.4, Math.min(4, Number(item.fontSize) / basePt));
              decls.push(`font-size: calc(${ratio.toFixed(4)} * 1em) !important;`);
            }
            if (decls.length > 0) {
              rules.push(`span[data-bsis-lang="${k}"] { ${decls.join(' ')} }`);
            }
          }
          langStyleEl.textContent = rules.join('\n');
        } else if (langStyleEl) {
          langStyleEl.textContent = '';
        }
      } catch {
        // ignore
      }
    },
    []
  );

  useEffect(() => {
    if (viewMode === 'preview' && docData?.ok) {
      applyTypographyToReader(
        previewFont,
        previewFontSizePt,
        previewLineHeight,
        previewSpaceBeforePt,
        previewSpaceAfterPt
      );
    }
  }, [
    previewFont,
    previewFontSizePt,
    previewLineHeight,
    previewSpaceBeforePt,
    previewSpaceAfterPt,
    langTypography,
    viewMode,
    docData?.ok,
    applyTypographyToReader,
  ]);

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

      if (viewMode === 'preview' && docData?.ok) {
        const scrolled = scrollToTargetInReader(targetId);
        if (!scrolled) {
          pendingJumpIdRef.current = targetId;
        }
        return;
      }

      if (docData?.ok) {
        pendingJumpIdRef.current = targetId;
        setIsFrameLoading(true);
        setViewMode('preview');
      }
    },
    [docData?.ok, isMobile, scrollToTargetInReader, viewMode]
  );

  const handleReaderIframeLoad = useCallback(() => {
    setIsFrameLoading(false);
    cleanupListenersRef.current?.();
    cleanupListenersRef.current = null;

    // Ensure latest selected font, size, line spacing & paragraph spacing are applied immediately on load
    applyTypographyToReader(
      previewFontRef.current,
      previewFontSizeRef.current,
      previewLineHeightRef.current,
      previewSpaceBeforeRef.current,
      previewSpaceAfterRef.current
    );

    const iframe = readerIframeRef.current;
    if (!iframe) return;

    try {
      const doc = iframe.contentDocument;
      const win = iframe.contentWindow;
      if (!doc || !win) return;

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

      if (pendingJumpIdRef.current) {
        const jumpId = pendingJumpIdRef.current;
        pendingJumpIdRef.current = null;
        window.setTimeout(() => scrollToTargetInReader(jumpId), 40);
      }
    } catch {
      // ignore
    }
  }, [applyTypographyToReader, docData?.outline, scrollToTargetInReader]);

  // Build srcDoc ONLY when fetched HTML changes (so adjusting font/size/spacing never reloads the iframe)
  const readerSrcDoc = useMemo(() => {
    if (!docData?.ok || docData.bodyHtml === undefined) return '';
    return buildReaderSrcDoc(
      docData.styles || '',
      docData.bodyHtml,
      previewFontRef.current,
      previewFontSizeRef.current,
      previewLineHeightRef.current,
      previewSpaceBeforeRef.current,
      previewSpaceAfterRef.current
    );
  }, [docData]);

  const outlineItems = useMemo(() => docData?.outline || [], [docData]);

  // Count headings per level & determine checkbox options (Title if present, plus H1..max(3, maxLevel))
  const levelCounts = useMemo(() => {
    const counts: Record<number, number> = {};
    for (const item of outlineItems) {
      counts[item.level] = (counts[item.level] || 0) + 1;
    }
    return counts;
  }, [outlineItems]);

  const availableLevelOptions = useMemo(() => {
    const levels: number[] = [];
    if ((levelCounts[0] || 0) > 0) levels.push(0);
    const maxFound = outlineItems.reduce((m, item) => Math.max(m, item.level), 3);
    const upper = Math.min(6, Math.max(3, maxFound));
    for (let lv = 1; lv <= upper; lv++) {
      levels.push(lv);
    }
    return levels;
  }, [levelCounts, outlineItems]);

  const selectedLevelSet = useMemo(() => new Set(selectedLevels), [selectedLevels]);

  const levelFilteredOutline = useMemo(
    () => outlineItems.filter((item) => selectedLevelSet.has(item.level)),
    [outlineItems, selectedLevelSet]
  );

  const isDarkMode = useIsDarkTheme();

  const outlineTree = useMemo(
    () => buildOutlineTree(levelFilteredOutline),
    [levelFilteredOutline]
  );

  const allParentIds = useMemo(
    () => collectAllParentOutlineIds(outlineTree),
    [outlineTree]
  );

  const outlineTreeKey = useMemo(
    () => levelFilteredOutline.map((it) => `${it.id}:${it.level}`).join('|'),
    [levelFilteredOutline]
  );

  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(() =>
    getDefaultCollapsedOutlineIds(outlineTree)
  );

  useEffect(() => {
    setCollapsedIds(getDefaultCollapsedOutlineIds(outlineTree));
    // Intentionally keyed by outlineTreeKey so activeHeadingId scroll updates never reset toggles
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [outlineTreeKey]);

  const visibleOutlineRows = useMemo(
    () => flattenVisibleOutlineNodes(outlineTree, collapsedIds, activeHeadingId, sidebarFilter),
    [outlineTree, collapsedIds, activeHeadingId, sidebarFilter]
  );

  const allParentsCollapsed = useMemo(
    () =>
      allParentIds.size > 0 &&
      Array.from(allParentIds).every((id) => collapsedIds.has(id)),
    [allParentIds, collapsedIds]
  );

  const selectedLevelSummary = useMemo(() => {
    const activeInAvail = availableLevelOptions.filter((lv) => selectedLevelSet.has(lv));
    if (activeInAvail.length === 0) return 'គ្មាន';
    if (activeInAvail.length === availableLevelOptions.length) return 'គ្រប់កម្រិត';
    return activeInAvail.map(getHeadingLevelLabel).join(', ');
  }, [availableLevelOptions, selectedLevelSet]);

  if (!googleDocs || googleDocs.length === 0 || !activeDoc || !resolved) return null;

  const canSwitchToEdit = Boolean(resolved.editEmbedUrl);
  const effectiveMode: ViewerMode =
    viewMode === 'edit' && canSwitchToEdit ? 'edit' : 'preview';
  const isHtmlPreviewActive = effectiveMode === 'preview' && Boolean(docData?.ok);

  const externalIframeSrc =
    effectiveMode === 'edit' && resolved.editEmbedUrl
      ? resolved.editEmbedUrl
      : resolved.previewUrl || activeDoc.url;

  const viewerId = `bsis-google-doc-viewer-${activeDoc.id}`;

  const normalizedFilter = sidebarFilter.trim().toLowerCase();

  const sourceLabel =
    resolved.sourceType === 'google-doc-published'
      ? 'Published Google Doc'
      : resolved.sourceType === 'google-drive-file'
      ? 'Google Drive Document'
      : 'Google Docs';

  const handleToggleOutline = () => {
    const nextOpen = !showOutline;
    setShowOutline(nextOpen);
    if (!nextOpen) setShowLevelDropdown(false);
    if (nextOpen && docData?.ok && effectiveMode !== 'preview') {
      setIsFrameLoading(true);
      setViewMode('preview');
    }
  };

  const toggleHeadingLevel = (level: number) => {
    const exists = selectedLevelSet.has(level);
    const next = exists
      ? selectedLevels.filter((l) => l !== level)
      : [...selectedLevels, level].sort((a, b) => a - b);
    updateSelectedLevels(next);
  };

  const adjustFontSize = (delta: number) => {
    setPreviewFontSizePt((prev) => {
      const next = Math.round((prev + delta) * 2) / 2;
      return Math.max(MIN_FONT_SIZE_PT, Math.min(MAX_FONT_SIZE_PT, next));
    });
  };

  return (
    <div
      id={viewerId}
      style={{
        marginBottom: compact ? '0' : '1.25rem',
        borderRadius: '14px',
        overflow: 'visible',
        border: '1px solid rgba(26, 115, 232, 0.28)',
        background: 'var(--modal-bg, #ffffff)',
        boxShadow: 'var(--shadow-md)',
      }}
    >
      {/* Top Google Docs Viewer Bar */}
      <div
        style={{
          padding: '0.65rem 0.9rem',
          background: 'var(--main-bg, #f8fafc)',
          borderBottom: '1px solid rgba(148, 163, 184, 0.28)',
          borderTopLeftRadius: '13px',
          borderTopRightRadius: '13px',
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
            flex: '1 1 180px',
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
                ? ` · មាតិកា ${outlineItems.length}`
                : effectiveMode === 'edit'
                ? ' · Google Docs'
                : ' · Preview'}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.35rem' }}>
          {/* OUTLINE TOGGLE BUTTON */}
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
              title="បើក/បិទមាតិកា (Outline)"
            >
              <OutlineListIcon size={14} />
              <span>Outline</span>
              {!isLoadingDocData && docData?.ok && outlineItems.length > 0 && (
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
                  {levelFilteredOutline.length}
                </span>
              )}
            </button>
          )}

          {/* PREVIEW TYPOGRAPHY CONTROLS: Font Family + Font Size (Default: Kantumruy Pro 8pt) */}
          {isHtmlPreviewActive && (
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.3rem',
                flexWrap: 'wrap',
              }}
            >
              <select
                value={previewFont}
                onChange={(e) => setPreviewFont(e.target.value)}
                aria-label="ជ្រើសរើស Font"
                title="ប្តូរពុម្ពអក្សរ (Font) ក្នុង Preview"
                style={{
                  padding: '0.3rem 0.5rem',
                  borderRadius: '7px',
                  border: '1px solid rgba(148, 163, 184, 0.45)',
                  background: 'var(--modal-bg, #ffffff)',
                  color: 'var(--text-primary)',
                  fontSize: '0.75rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                  maxWidth: '145px',
                  outline: 'none',
                }}
              >
                {PREVIEW_FONT_OPTIONS.map((f) => (
                  <option key={f.value} value={f.value}>
                    {f.label}
                  </option>
                ))}
              </select>

              <div ref={langPopoverRef} style={{ position: 'relative' }}>
                <button
                  type="button"
                  onClick={() => setShowLangPopover((v) => !v)}
                  title="កំណត់ពុម្ពអក្សរ និងទំហំអក្សរដោយឡែកសម្រាប់ភាសាខ្មែរ អង់គ្លេស និងចិន"
                  style={{
                    padding: '0.3rem 0.52rem',
                    borderRadius: '7px',
                    border:
                      showLangPopover || hasActiveLangTypography(langTypography)
                        ? '1px solid #4f46e5'
                        : '1px solid rgba(148, 163, 184, 0.45)',
                    background:
                      showLangPopover || hasActiveLangTypography(langTypography)
                        ? '#4f46e5'
                        : 'var(--modal-bg, #ffffff)',
                    color:
                      showLangPopover || hasActiveLangTypography(langTypography)
                        ? '#ffffff'
                        : 'var(--text-primary)',
                    fontSize: '0.73rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    whiteSpace: 'nowrap',
                  }}
                >
                  🌐 តាមភាសា
                </button>
                {showLangPopover && (
                  <div
                    style={{
                      position: 'absolute',
                      top: 'calc(100% + 6px)',
                      left: 0,
                      zIndex: 10050,
                      width: 'min(370px, calc(100vw - 1.5rem))',
                      background: 'var(--modal-bg, var(--main-bg, #ffffff))',
                      border: '1px solid var(--border-color)',
                      borderRadius: '12px',
                      boxShadow: '0 14px 36px rgba(15, 23, 42, 0.28)',
                      padding: '0.75rem',
                    }}
                  >
                    <MultiLangTypographyPanel
                      unit="pt"
                      value={langTypography}
                      onChange={(next) => {
                        setLangTypography(next);
                        loadLangTypographyFonts(next);
                      }}
                    />
                  </div>
                )}
              </div>

              <div
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  borderRadius: '7px',
                  overflow: 'hidden',
                  border: '1px solid rgba(148, 163, 184, 0.45)',
                  background: 'var(--modal-bg, #ffffff)',
                }}
                title="កែទំហំអក្សរ (Font Size)"
              >
                <button
                  type="button"
                  onClick={() => adjustFontSize(-1)}
                  disabled={previewFontSizePt <= MIN_FONT_SIZE_PT}
                  style={{
                    padding: '0.28rem 0.46rem',
                    border: 'none',
                    background: 'var(--modal-bg, #ffffff)',
                    color: 'var(--text-primary)',
                    fontSize: '0.76rem',
                    fontWeight: 700,
                    cursor: previewFontSizePt <= MIN_FONT_SIZE_PT ? 'not-allowed' : 'pointer',
                    opacity: previewFontSizePt <= MIN_FONT_SIZE_PT ? 0.45 : 1,
                  }}
                  title="បន្ថយទំហំអក្សរ"
                >
                  A−
                </button>
                <select
                  value={previewFontSizePt}
                  onChange={(e) => setPreviewFontSizePt(Number(e.target.value) || DEFAULT_PREVIEW_FONT_SIZE_PT)}
                  aria-label="ទំហំអក្សរ (pt)"
                  style={{
                    padding: '0.28rem 0.32rem',
                    border: 'none',
                    borderLeft: '1px solid rgba(148, 163, 184, 0.3)',
                    borderRight: '1px solid rgba(148, 163, 184, 0.3)',
                    background: 'var(--modal-bg, #ffffff)',
                    color: 'var(--text-primary)',
                    fontSize: '0.74rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    outline: 'none',
                  }}
                >
                  {(!FONT_SIZE_PRESETS.includes(previewFontSizePt)
                    ? [...FONT_SIZE_PRESETS, previewFontSizePt].sort((a, b) => a - b)
                    : FONT_SIZE_PRESETS
                  ).map((pt) => (
                    <option key={pt} value={pt}>
                      {pt}pt
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => adjustFontSize(1)}
                  disabled={previewFontSizePt >= MAX_FONT_SIZE_PT}
                  style={{
                    padding: '0.28rem 0.46rem',
                    border: 'none',
                    background: 'var(--modal-bg, #ffffff)',
                    color: 'var(--text-primary)',
                    fontSize: '0.76rem',
                    fontWeight: 700,
                    cursor: previewFontSizePt >= MAX_FONT_SIZE_PT ? 'not-allowed' : 'pointer',
                    opacity: previewFontSizePt >= MAX_FONT_SIZE_PT ? 0.45 : 1,
                  }}
                  title="បង្កើនទំហំអក្សរ"
                >
                  A+
                </button>
              </div>

              {/* Line Spacing Selector (Default: 1.5) */}
              <div
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.22rem',
                  padding: '0.12rem 0.35rem 0.12rem 0.45rem',
                  borderRadius: '7px',
                  border: '1px solid rgba(148, 163, 184, 0.45)',
                  background: 'var(--modal-bg, #ffffff)',
                  color: 'var(--text-secondary)',
                }}
                title="កំណត់គម្លាតបន្ទាត់ (Line Spacing)"
              >
                <LineSpacingIcon size={13} />
                <select
                  value={previewLineHeight}
                  onChange={(e) =>
                    setPreviewLineHeight(Number(e.target.value) || DEFAULT_PREVIEW_LINE_HEIGHT)
                  }
                  aria-label="គម្លាតបន្ទាត់ (Line spacing)"
                  style={{
                    padding: '0.18rem 0.15rem',
                    border: 'none',
                    background: 'var(--modal-bg, #ffffff)',
                    color: 'var(--text-primary)',
                    fontSize: '0.74rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    outline: 'none',
                  }}
                >
                  {LINE_HEIGHT_PRESETS.map((lh) => (
                    <option key={lh} value={lh}>
                      {lh}
                    </option>
                  ))}
                </select>
              </div>

              {/* Paragraph Before & After Spacing Controls (Default: 2pt / 2pt) */}
              <div
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  borderRadius: '7px',
                  overflow: 'hidden',
                  border: '1px solid rgba(148, 163, 184, 0.45)',
                  background: 'var(--modal-bg, #ffffff)',
                  color: 'var(--text-secondary)',
                }}
                title="គម្លាតខាងលើ (Before) និងខាងក្រោម (After) កថាខណ្ឌ"
              >
                <span
                  style={{
                    padding: '0 0.25rem 0 0.42rem',
                    fontSize: '0.7rem',
                    fontWeight: 700,
                    color: 'var(--text-secondary)',
                    userSelect: 'none',
                  }}
                  title="Before spacing (pt)"
                >
                  ↑
                </span>
                <select
                  value={previewSpaceBeforePt}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setPreviewSpaceBeforePt(
                      Number.isFinite(v) ? v : DEFAULT_PREVIEW_SPACE_BEFORE_PT
                    );
                  }}
                  aria-label="គម្លាតខាងលើ (Before spacing)"
                  title="គម្លាតខាងលើ (Before spacing pt)"
                  style={{
                    padding: '0.28rem 0.2rem 0.28rem 0.05rem',
                    border: 'none',
                    background: 'var(--modal-bg, #ffffff)',
                    color: 'var(--text-primary)',
                    fontSize: '0.73rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    outline: 'none',
                  }}
                >
                  {PARAGRAPH_SPACING_PRESETS.map((pt) => (
                    <option key={pt} value={pt}>
                      {pt}
                    </option>
                  ))}
                </select>
                <span
                  style={{
                    padding: '0 0.25rem 0 0.35rem',
                    borderLeft: '1px solid rgba(148, 163, 184, 0.3)',
                    fontSize: '0.7rem',
                    fontWeight: 700,
                    color: 'var(--text-secondary)',
                    userSelect: 'none',
                  }}
                  title="After spacing (pt)"
                >
                  ↓
                </span>
                <select
                  value={previewSpaceAfterPt}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setPreviewSpaceAfterPt(
                      Number.isFinite(v) ? v : DEFAULT_PREVIEW_SPACE_AFTER_PT
                    );
                  }}
                  aria-label="គម្លាតខាងក្រោម (After spacing)"
                  title="គម្លាតខាងក្រោម (After spacing pt)"
                  style={{
                    padding: '0.28rem 0.32rem 0.28rem 0.05rem',
                    border: 'none',
                    background: 'var(--modal-bg, #ffffff)',
                    color: 'var(--text-primary)',
                    fontSize: '0.73rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    outline: 'none',
                  }}
                >
                  {PARAGRAPH_SPACING_PRESETS.map((pt) => (
                    <option key={pt} value={pt}>
                      {pt}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {/* Mode Switcher: Preview (Default) | Google Docs */}
          {canSwitchToEdit && (
            <div
              style={{
                display: 'inline-flex',
                borderRadius: '7px',
                overflow: 'hidden',
                border: '1px solid rgba(148, 163, 184, 0.45)',
                background: 'var(--modal-bg, #ffffff)',
              }}
              title="ប្តូររបៀបបង្ហាញឯកសារ"
            >
              <button
                type="button"
                onClick={() => {
                  if (effectiveMode !== 'preview') {
                    setIsFrameLoading(true);
                    setViewMode('preview');
                  }
                }}
                style={{
                  padding: '0.32rem 0.6rem',
                  border: 'none',
                  background: effectiveMode === 'preview' ? '#1a73e8' : 'transparent',
                  color: effectiveMode === 'preview' ? '#ffffff' : 'var(--text-secondary)',
                  fontSize: '0.74rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                }}
              >
                Preview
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
                  padding: '0.32rem 0.6rem',
                  border: 'none',
                  borderLeft: '1px solid rgba(148, 163, 184, 0.35)',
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
                border: '1px solid rgba(148, 163, 184, 0.45)',
              }}
            >
              <button
                type="button"
                onClick={() => setViewerHeightVh((h) => Math.max(48, h - 15))}
                style={{
                  padding: '0.3rem 0.48rem',
                  border: 'none',
                  background: 'var(--modal-bg, #ffffff)',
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
                  borderLeft: '1px solid rgba(148, 163, 184, 0.35)',
                  background: 'var(--modal-bg, #ffffff)',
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
              border: '1px solid rgba(148, 163, 184, 0.45)',
              background: 'var(--modal-bg, #ffffff)',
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
              border: '1px solid rgba(148, 163, 184, 0.45)',
              background: 'var(--modal-bg, #ffffff)',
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
        </div>
      </div>

      {/* Multi-Google-Doc Switcher Tabs */}
      {googleDocs.length > 1 && (
        <div
          style={{
            display: 'flex',
            gap: '0.35rem',
            padding: '0.45rem 0.85rem',
            background: 'var(--modal-bg, #ffffff)',
            borderBottom: '1px solid rgba(148, 163, 184, 0.25)',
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
                  borderColor: active ? '#1a73e8' : 'rgba(148, 163, 184, 0.4)',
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

      {/* Main Viewer Body: Optional Solid Left Outline Sidebar + Document Frame */}
      <div
        style={{
          display: 'flex',
          position: 'relative',
          width: '100%',
          height: isMobile ? '76vh' : `${viewerHeightVh}vh`,
          minHeight: compact ? '380px' : '500px',
          background: '#eef2f6',
          borderBottomLeftRadius: '13px',
          borderBottomRightRadius: '13px',
          overflow: 'hidden',
        }}
      >
        {/* Solid Outline Sidebar (Heading Level Checkbox Dropdown + Outline List ONLY) */}
        {showOutline && (
          <aside
            style={
              isMobile
                ? {
                    position: 'absolute',
                    inset: 0,
                    zIndex: 20,
                    background: 'var(--modal-bg, #ffffff)',
                    display: 'flex',
                    flexDirection: 'column',
                    overflow: 'hidden',
                  }
                : {
                    width: '285px',
                    flexShrink: 0,
                    background: 'var(--modal-bg, #ffffff)',
                    borderRight: '1px solid rgba(148, 163, 184, 0.32)',
                    display: 'flex',
                    flexDirection: 'column',
                    overflow: 'hidden',
                    zIndex: 10,
                  }
            }
          >
            {/* Solid Sidebar Header */}
            <div
              style={{
                padding: '0.55rem 0.65rem',
                borderBottom: '1px solid rgba(148, 163, 184, 0.28)',
                background: 'var(--main-bg, #f8fafc)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '0.4rem',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.35rem',
                  fontWeight: 700,
                  fontSize: '0.82rem',
                  color: 'var(--text-primary)',
                  minWidth: 0,
                }}
              >
                <OutlineListIcon size={15} />
                <span>
                  មាតិកា ({normalizedFilter ? visibleOutlineRows.length : levelFilteredOutline.length})
                </span>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                {docData?.ok && allParentIds.size > 0 && !normalizedFilter && (
                  <button
                    type="button"
                    onClick={() =>
                      setCollapsedIds(allParentsCollapsed ? new Set() : new Set(allParentIds))
                    }
                    style={{
                      height: '24px',
                      padding: '0 0.45rem',
                      borderRadius: '6px',
                      border: '1px solid rgba(148, 163, 184, 0.45)',
                      background: 'var(--modal-bg, #ffffff)',
                      color: isDarkMode ? '#60a5fa' : '#1a73e8',
                      fontSize: '0.7rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      whiteSpace: 'nowrap',
                    }}
                    title={allParentsCollapsed ? 'បង្ហាញកូនទាំងអស់' : 'លាក់កូនទាំងអស់'}
                  >
                    <span>{allParentsCollapsed ? 'ពង្រីក' : 'បង្រួម'}</span>
                  </button>
                )}

                {/* H1, H2, H3... Multi-Checkbox Filter Dropdown */}
                {docData?.ok && outlineItems.length > 0 && (
                  <div ref={levelDropdownRef} style={{ position: 'relative' }}>
                    <button
                      type="button"
                      onClick={() => setShowLevelDropdown((v) => !v)}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.25rem',
                        padding: '0.26rem 0.5rem',
                        borderRadius: '6px',
                        border: showLevelDropdown
                          ? '1px solid #1a73e8'
                          : '1px solid rgba(148, 163, 184, 0.45)',
                        background: 'var(--modal-bg, #ffffff)',
                        color: 'var(--text-primary)',
                        fontSize: '0.72rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                        whiteSpace: 'nowrap',
                        maxWidth: '122px',
                      }}
                      title="ជ្រើសរើសកម្រិតចំណងជើង (H1, H2, H3...)"
                    >
                      <span
                        style={{
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {selectedLevelSummary}
                      </span>
                      <AppIcon
                        name="chevron-down"
                        size={12}
                        style={{
                          transform: showLevelDropdown ? 'rotate(180deg)' : 'none',
                          transition: 'transform 0.15s',
                        }}
                      />
                    </button>

                    {showLevelDropdown && (
                      <div
                        style={{
                          position: 'absolute',
                          top: 'calc(100% + 5px)',
                          right: 0,
                          width: '205px',
                          background: 'var(--modal-bg, #ffffff)',
                          border: '1px solid rgba(148, 163, 184, 0.45)',
                          borderRadius: '10px',
                          boxShadow: '0 10px 28px rgba(15, 23, 42, 0.22)',
                          padding: '0.45rem',
                          zIndex: 50,
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '0.25rem',
                        }}
                      >
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            padding: '0.15rem 0.25rem 0.35rem',
                            borderBottom: '1px solid rgba(148, 163, 184, 0.25)',
                            marginBottom: '0.15rem',
                          }}
                        >
                          <span
                            style={{
                              fontSize: '0.72rem',
                              fontWeight: 700,
                              color: 'var(--text-secondary)',
                            }}
                          >
                            បង្ហាញកម្រិត Heading
                          </span>
                          <div style={{ display: 'flex', gap: '0.35rem' }}>
                            <button
                              type="button"
                              onClick={() => updateSelectedLevels(ALL_HEADING_LEVELS)}
                              style={{
                                border: 'none',
                                background: 'transparent',
                                color: '#1a73e8',
                                fontSize: '0.7rem',
                                fontWeight: 700,
                                cursor: 'pointer',
                                padding: 0,
                              }}
                            >
                              ទាំងអស់
                            </button>
                            <button
                              type="button"
                              onClick={() => updateSelectedLevels([])}
                              style={{
                                border: 'none',
                                background: 'transparent',
                                color: 'var(--text-secondary)',
                                fontSize: '0.7rem',
                                fontWeight: 700,
                                cursor: 'pointer',
                                padding: 0,
                              }}
                            >
                              ជម្រះ
                            </button>
                          </div>
                        </div>

                        {availableLevelOptions.map((lv) => {
                          const checked = selectedLevelSet.has(lv);
                          const count = levelCounts[lv] || 0;
                          return (
                            <label
                              key={lv}
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                gap: '0.45rem',
                                padding: '0.32rem 0.42rem',
                                borderRadius: '6px',
                                background: checked
                                  ? 'rgba(26, 115, 232, 0.09)'
                                  : 'transparent',
                                cursor: 'pointer',
                                fontSize: '0.78rem',
                                fontWeight: 600,
                                color: 'var(--text-primary)',
                                userSelect: 'none',
                              }}
                            >
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem' }}>
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => toggleHeadingLevel(lv)}
                                  style={{
                                    width: '14px',
                                    height: '14px',
                                    accentColor: '#1a73e8',
                                    cursor: 'pointer',
                                    margin: 0,
                                  }}
                                />
                                <span>{getHeadingLevelLabel(lv)}</span>
                              </span>
                              <span
                                style={{
                                  fontSize: '0.7rem',
                                  fontWeight: 700,
                                  padding: '0.05rem 0.4rem',
                                  borderRadius: '999px',
                                  background: 'var(--main-bg, #f8fafc)',
                                  color: count > 0 ? 'var(--text-secondary)' : 'rgba(148, 163, 184, 0.7)',
                                }}
                              >
                                {count}
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setShowOutline(false);
                    setShowLevelDropdown(false);
                  }}
                  style={{
                    padding: '0.26rem',
                    borderRadius: '6px',
                    border: '1px solid rgba(148, 163, 184, 0.4)',
                    background: 'var(--modal-bg, #ffffff)',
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
            </div>

            {/* Search Filter inside Outline when list is long */}
            {docData?.ok && outlineItems.length > 6 && (
              <div
                style={{
                  padding: '0.45rem 0.6rem',
                  borderBottom: '1px solid rgba(148, 163, 184, 0.25)',
                  background: 'var(--modal-bg, #ffffff)',
                  position: 'relative',
                }}
              >
                <input
                  type="text"
                  value={sidebarFilter}
                  onChange={(e) => setSidebarFilter(e.target.value)}
                  placeholder="ស្វែងរកចំណងជើង..."
                  style={{
                    width: '100%',
                    padding: '0.35rem 1.8rem 0.35rem 0.55rem',
                    borderRadius: '7px',
                    border: '1px solid rgba(148, 163, 184, 0.4)',
                    background: 'var(--main-bg, #f8fafc)',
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

            {/* Solid Sidebar Scrollable Outline List */}
            <div
              style={{
                flex: 1,
                overflowY: 'auto',
                padding: '0.5rem',
                background: 'var(--modal-bg, #ffffff)',
              }}
            >
              {isLoadingDocData ? (
                <div
                  style={{
                    padding: '1.25rem 0.75rem',
                    textAlign: 'center',
                    color: 'var(--text-secondary)',
                    fontSize: '0.8rem',
                  }}
                >
                  កំពុងទាញមាតិកា (Outline)...
                </div>
              ) : !docData?.ok ? (
                <div
                  style={{
                    padding: '0.75rem',
                    borderRadius: '8px',
                    background: 'rgba(245, 158, 11, 0.12)',
                    border: '1px solid rgba(245, 158, 11, 0.35)',
                    color: 'var(--text-primary)',
                    fontSize: '0.78rem',
                    lineHeight: 1.55,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.45rem',
                  }}
                >
                  <div
                    style={{
                      fontWeight: 700,
                      color: '#b45309',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.35rem',
                    }}
                  >
                    <AppIcon name="alert-triangle" size={14} />
                    <span>មិនអាចទាញ Outline បានទេ</span>
                  </div>
                  <div>
                    {docData?.error ||
                      'សូមបើកការចែករំលែក Share ក្នុង Google Docs ឱ្យទៅជា "Anyone with the link" ដើម្បីប្រើ Outline។'}
                  </div>
                </div>
              ) : visibleOutlineRows.length === 0 ? (
                <div
                  style={{
                    padding: '1rem 0.65rem',
                    textAlign: 'center',
                    color: 'var(--text-secondary)',
                    fontSize: '0.78rem',
                    lineHeight: 1.55,
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: '0.55rem',
                  }}
                >
                  <span>
                    {normalizedFilter
                      ? 'រកមិនឃើញចំណងជើងដែលត្រូវគ្នាទេ។'
                      : outlineItems.length > 0
                      ? 'មិនមានចំណងជើងសម្រាប់កម្រិត Heading ដែលបានជ្រើសទេ។'
                      : 'ឯកសារនេះមិនទាន់មានចំណងជើង (Heading 1, 2, 3) ក្នុង Google Docs ទេ។'}
                  </span>
                  {outlineItems.length > 0 && levelFilteredOutline.length === 0 && (
                    <button
                      type="button"
                      onClick={() => updateSelectedLevels(ALL_HEADING_LEVELS)}
                      style={{
                        padding: '0.32rem 0.65rem',
                        borderRadius: '7px',
                        border: '1px solid rgba(26, 115, 232, 0.35)',
                        background: 'rgba(26, 115, 232, 0.1)',
                        color: '#1a73e8',
                        fontSize: '0.75rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      បង្ហាញគ្រប់កម្រិត
                    </button>
                  )}
                </div>
              ) : (
                <OutlineTreeList
                  rows={visibleOutlineRows}
                  getLevelBadge={(item) => getHeadingLevelLabel(item.level)}
                  onJump={(item) => handleJumpToTarget(item.id)}
                  onToggleCollapse={(id) =>
                    setCollapsedIds((prev) => toggleOutlineCollapseId(prev, id))
                  }
                  isDarkMode={isDarkMode}
                  isMobile={isMobile}
                  accentLight="#1a73e8"
                  accentDark="#60a5fa"
                />
              )}
            </div>
          </aside>
        )}

        {/* Document Viewport */}
        <div style={{ flex: 1, minWidth: 0, position: 'relative', height: '100%' }}>
          {(isFrameLoading || (effectiveMode === 'preview' && isLoadingDocData)) && (
            <div
              style={{
                position: 'absolute',
                inset: 0,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                background: 'rgba(248, 250, 252, 0.9)',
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

          {isHtmlPreviewActive && readerSrcDoc ? (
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
          ) : !isLoadingDocData || effectiveMode === 'edit' ? (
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
    </div>
  );
}

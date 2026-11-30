"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AppIcon } from '@/components/AppIcons';
import {
  BUILTIN_RICH_FONT_CHOICES,
  formatLocalFontFamilyCss,
} from '@/components/scores/certificateRichText';
import {
  LessonPrintPage,
  PageBorderStyle,
  PRINT_TEMPLATE_LIST,
  PRINT_TEMPLATE_MAP,
  PrintFloatingElement,
  PrintOrientation,
  PrintTemplateId,
  STARTER_TEMPLATES,
  createContinuationPrintPage,
  createDefaultPrintPage,
  createFloatingElement,
  generateFloatingElementId,
  generatePrintPageId,
  getA4TilingSpec,
  getPageDimensions,
} from './printDocTypes';
import PrintDocFloatingLayer, {
  FloatingElementInspectorBar,
} from './PrintDocFloatingLayer';
import {
  applyPullBackToPages,
  cascadeDownwardOverflow,
  cascadeUpwardPullBack,
  extractOverflowFromEditor,
  flowOverflowIntoNestedPage,
  isCaretAtVeryStart,
  isHtmlVisuallyEmpty,
  pullBackContentFromNextPage,
  shouldFollowCaretOnOverflow,
} from './printDocAutoFlow';
import PrintDocPageRenderer, {
  PRINT_DOC_CONTENT_CSS,
  getPageContentColumnsStyle,
  getPageInnerBorderProps,
} from './PrintDocPageRenderer';
import { sanitizePastedRichHtmlForPrintDoc } from '@/utils/postRichTextExtractor';
import {
  ActiveTableContext,
  CalloutPreset,
  ColumnsBlockPreset,
  DOC_FONT_SIZES_PT,
  DOC_HIGHLIGHT_COLORS,
  DOC_LETTER_SPACINGS_PX,
  DOC_LINE_HEIGHTS,
  DOC_SPECIAL_SYMBOLS,
  DOC_TEXT_COLORS,
  FormatBrushStyle,
  ImageAlignMode,
  InlineToggleFormat,
  TableBorderMode,
  TableInsertPreset,
  TablePaddingPreset,
  addTableColumn,
  addTableRow,
  applyAlignmentToSelection,
  applyBlockStyleToSelection,
  applyFormatBrushToSelection,
  applyHeadingFormat,
  applyImageStyle,
  applyIndentToSelection,
  applyInlineStyleToSelection,
  applyTableBorders,
  applyTablePadding,
  applyTableZebraStriping,
  buildCalloutHtml,
  buildColumnsBlockHtml,
  buildTableHtml,
  buildWritingLinesHtml,
  captureFormatBrushFromSelection,
  clearInlineFormattingOnSelection,
  deleteTableColumn,
  deleteTableRow,
  equalizeTableColumns,
  getActiveRange,
  getActiveTableContext,
  insertHtmlAtCaret,
  isRangeValidInRoot,
  mergeTableCellDown,
  mergeTableCellRight,
  restoreRange,
  splitTableCell,
  toggleInlineFormatOnSelection,
  toggleListOnSelection,
  toggleTableHeaderRow,
} from './printDocDomCommands';

export interface PrintDocEditorProps {
  pages: LessonPrintPage[];
  onChange: (pages: LessonPrintPage[]) => void;
  postTitle?: string;
  postCode?: string;
  onQuickSave?: (pages: LessonPrintPage[]) => Promise<void> | void;
  onOpenPrintPreview?: () => void;
}

const FLOATING_CLIPBOARD_MARKER = '__BSIS_FLOATING_CLIP__:';

type OpenPopover =
  | null
  | 'textColor'
  | 'highlight'
  | 'lineSpacing'
  | 'letterSpacing'
  | 'columns'
  | 'table'
  | 'image'
  | 'insert'
  | 'margins'
  | 'border'
  | 'headerFooter'
  | 'starter'
  | 'fontSize';

const btnBase: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: '0.25rem',
  height: '28px',
  minWidth: '28px',
  padding: '0 0.42rem',
  borderRadius: '6px',
  border: '1px solid transparent',
  background: 'transparent',
  color: '#1e293b',
  fontSize: '0.78rem',
  fontWeight: 600,
  cursor: 'pointer',
  whiteSpace: 'nowrap',
  transition: 'background 0.15s, border-color 0.15s',
};

const btnActive: React.CSSProperties = {
  ...btnBase,
  background: '#e0e7ff',
  border: '1px solid #a5b4fc',
  color: '#3730a3',
};

const fontStepperBtnBase: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  height: '28px',
  background: '#ffffff',
  color: '#1e293b',
  fontSize: '0.78rem',
  fontWeight: 600,
  cursor: 'pointer',
  whiteSpace: 'nowrap',
};

const sepStyle: React.CSSProperties = {
  width: '1px',
  height: '20px',
  background: '#cbd5e1',
  margin: '0 0.18rem',
  flexShrink: 0,
};

const popoverStyle: React.CSSProperties = {
  position: 'absolute',
  top: 'calc(100% + 6px)',
  left: 0,
  zIndex: 120,
  background: '#ffffff',
  border: '1px solid #cbd5e1',
  borderRadius: '10px',
  boxShadow: '0 12px 30px rgba(15, 23, 42, 0.18)',
  padding: '0.65rem',
  minWidth: '220px',
  maxWidth: 'calc(100vw - 24px)',
  color: '#0f172a',
};

function stripEditorMarkers(rawHtml: string): string {
  return rawHtml
    .replace(/\sdata-selected-img="true"/g, '')
    .replace(/\sdata-active-cell="true"/g, '');
}

async function uploadImageFile(file: File, postCode?: string): Promise<string> {
  const { uploadLessonPrintImage } = await import('@/services/db/StorageService');
  let blobToUpload: Blob | File = file;
  // Preserve PNG transparency unless file exceeds 1.2 MB
  if (!(file.type === 'image/png' && file.size <= 1.2 * 1024 * 1024)) {
    const { compressImage } = await import('@/utils/imageCompressor');
    blobToUpload = await compressImage(file, 450, 1400);
  }
  const safePrefix = (postCode || 'doc').replace(/[^a-zA-Z0-9_-]/g, '');
  const uniqueName = `print_${safePrefix}_${Date.now()}`;
  return uploadLessonPrintImage(blobToUpload, uniqueName);
}

export default function PrintDocEditor({
  pages,
  onChange,
  postTitle,
  postCode,
  onQuickSave,
  onOpenPrintPreview,
}: PrintDocEditorProps) {
  const [activePageId, setActivePageId] = useState<string>(() => pages[0]?.id || '');
  const [openPopover, setOpenPopover] = useState<OpenPopover>(null);
  const [zoomMode, setZoomMode] = useState<'auto' | number>('auto');
  const [canvasContainerWidth, setCanvasContainerWidth] = useState<number>(820);

  // Responsive & collapsible toolbar / sidebar options for spacious mobile editing
  const [isCompactViewport, setIsCompactViewport] = useState<boolean>(false);
  const [showPagesPanel, setShowPagesPanel] = useState<boolean>(true);
  const [showTextRow, setShowTextRow] = useState<boolean>(true);
  const [showFormatRow, setShowFormatRow] = useState<boolean>(true);
  const [showPageSetupRow, setShowPageSetupRow] = useState<boolean>(true);
  const initializedViewportRef = useRef<boolean>(false);

  // Active formatting feedback
  const [activeFontSizePt, setActiveFontSizePt] = useState<number>(12);
  const [activeFontFamily, setActiveFontFamily] = useState<string>(
    "'Kantumruy Pro', 'Battambang', 'Inter', sans-serif"
  );
  const [activeTextColor, setActiveTextColor] = useState<string>('#0f172a');
  const [activeHighlightColor, setActiveHighlightColor] = useState<string>('#fef08a');
  const [activeLineHeight, setActiveLineHeight] = useState<number>(1.5);
  const [activeLetterSpacingPx, setActiveLetterSpacingPx] = useState<number>(0);
  const [activeParaGapPt, setActiveParaGapPt] = useState<number>(4);
  const [customFontInput, setCustomFontInput] = useState<string>('');

  // Table insert picker state
  const [tableHover, setTableHover] = useState<{ r: number; c: number }>({ r: 3, c: 3 });
  const [tableCustomRows, setTableCustomRows] = useState<number>(4);
  const [tableCustomCols, setTableCustomCols] = useState<number>(3);
  const [tableInsertPreset, setTableInsertPreset] = useState<TableInsertPreset>('header');
  const [tableBorderColor, setTableBorderColor] = useState<string>('#475569');
  const [tableZebraOn, setTableZebraOn] = useState<boolean>(false);

  // Image insert & selection state
  const [imageUrlInput, setImageUrlInput] = useState<string>('');
  const [isUploadingImage, setIsUploadingImage] = useState<boolean>(false);
  const [selectedImageInfo, setSelectedImageInfo] = useState<{
    widthPct: number;
    bordered: boolean;
  } | null>(null);

  // Contextual table selection indicator
  const [inTableInfo, setInTableInfo] = useState<{
    rows: number;
    cols: number;
    canSplit: boolean;
  } | null>(null);

  // Quick save status
  const [quickSaveState, setQuickSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');

  // Floating draggable elements & auto-flow nested continuation state
  const [selectedFloatingId, setSelectedFloatingId] = useState<string | null>(null);
  const [imageInsertAsFloating, setImageInsertAsFloating] = useState<boolean>(true);
  const [calloutInsertAsFloating, setCalloutInsertAsFloating] = useState<boolean>(true);
  const [autoFlowToast, setAutoFlowToast] = useState<string | null>(null);
  const [selectedTextPreview, setSelectedTextPreview] = useState<string>('');

  // Full-screen edit mode, cross-page floating drag/copy-paste, and MS Word Format Brush
  const [isFullScreen, setIsFullScreen] = useState<boolean>(false);
  const [copiedFloatingElement, setCopiedFloatingElement] = useState<PrintFloatingElement | null>(null);
  const [crossPageDropTargetId, setCrossPageDropTargetId] = useState<string | null>(null);
  const [isDraggingFloating, setIsDraggingFloating] = useState<boolean>(false);
  const [formatBrushMode, setFormatBrushMode] = useState<'off' | 'once' | 'locked'>('off');
  const [formatBrushStyle, setFormatBrushStyle] = useState<FormatBrushStyle | null>(null);
  const [formatBrushFloatingStyle, setFormatBrushFloatingStyle] =
    useState<Partial<PrintFloatingElement> | null>(null);

  // Refs
  const editorRef = useRef<HTMLDivElement | null>(null);
  const canvasWrapRef = useRef<HTMLDivElement | null>(null);
  const savedRangeRef = useRef<Range | null>(null);
  const lastExpandedRangeRef = useRef<Range | null>(null);
  const selectedImgRef = useRef<HTMLImageElement | null>(null);
  const activeTableCtxRef = useRef<ActiveTableContext | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const toolbarWrapRef = useRef<HTMLDivElement | null>(null);
  const starterBtnRef = useRef<HTMLButtonElement | null>(null);
  const starterPopoverRef = useRef<HTMLDivElement | null>(null);
  const [starterPopoverPos, setStarterPopoverPos] = useState<{ top: number; left: number } | null>(null);
  const pagesRef = useRef<LessonPrintPage[]>(pages);
  pagesRef.current = pages;
  const overflowTimerRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const lastBrushClickAtRef = useRef<number>(0);
  const keepSelectedFloatingIdRef = useRef<string | null>(null);
  const pageCardRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const focusEndOnPageIdRef = useRef<string | null>(null);
  const pullBackOnPageIdRef = useRef<string | null>(null);

  // Undo / Redo history per pageId
  const historyRef = useRef<Record<string, { stack: string[]; index: number }>>({});
  const lastLoadedPageKeyRef = useRef<string>('');
  const typingTimerRef = useRef<number | null>(null);

  // Keep activePageId valid whenever pages array changes
  useEffect(() => {
    if (pages.length === 0) {
      if (activePageId !== '') setActivePageId('');
      return;
    }
    if (!pages.some((p) => p.id === activePageId)) {
      setActivePageId(pages[0].id);
    }
  }, [pages, activePageId]);

  const activePage = useMemo(
    () => pages.find((p) => p.id === activePageId) || pages[0] || null,
    [pages, activePageId]
  );

  const selectedFloatingElement = useMemo(
    () => (activePage?.floatingItems || []).find((el) => el.id === selectedFloatingId) || null,
    [activePage?.floatingItems, selectedFloatingId]
  );

  const showQuickToast = useCallback((message: string, durationMs = 2800) => {
    setAutoFlowToast(message);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setAutoFlowToast(null);
      toastTimerRef.current = null;
    }, durationMs);
  }, []);

  // Lock page background scrolling while Post Print Full-Screen edit mode is active
  useEffect(() => {
    if (!isFullScreen || typeof document === 'undefined') return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isFullScreen]);

  // Detect compact / mobile viewport and default secondary panels collapsed on phones
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const syncViewport = () => {
      const compact = window.innerWidth < 860;
      setIsCompactViewport(compact);
      if (!initializedViewportRef.current) {
        initializedViewportRef.current = true;
        if (compact) {
          setShowPagesPanel(false);
          setShowFormatRow(false);
          setShowPageSetupRow(false);
        }
      }
    };
    syncViewport();
    window.addEventListener('resize', syncViewport);
    return () => window.removeEventListener('resize', syncViewport);
  }, []);

  // Observe available canvas width for smart Auto-Fit zoom
  useEffect(() => {
    const el = canvasWrapRef.current;
    if (!el) return;
    const updateWidth = () => {
      const pad = window.innerWidth < 860 ? 16 : 48;
      setCanvasContainerWidth(Math.max(240, el.clientWidth - pad));
    };
    updateWidth();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(updateWidth);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', updateWidth);
    return () => window.removeEventListener('resize', updateWidth);
  }, [pages.length, showPagesPanel, isCompactViewport, isFullScreen]);

  // Close popovers when tapping/clicking outside toolbar or starter popover
  useEffect(() => {
    if (!openPopover) return;
    const handleOutside = (e: Event) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (toolbarWrapRef.current?.contains(target)) return;
      if (starterBtnRef.current?.contains(target)) return;
      if (starterPopoverRef.current?.contains(target)) return;
      setOpenPopover(null);
    };
    document.addEventListener('pointerdown', handleOutside);
    return () => document.removeEventListener('pointerdown', handleOutside);
  }, [openPopover]);

  // Continuously track text selection on mobile (Android Chrome & iOS Safari fire
  // `selectionchange` — NOT mouseup/keyup — when dragging selection handles!).
  // Never clear `lastExpandedRangeRef` here on blur/collapse so tapping any toolbar button,
  // popover, or native <select> preserves the user's selected text.
  useEffect(() => {
    const handleSelectionChange = () => {
      const root = editorRef.current;
      if (!root) return;
      const sel = window.getSelection();
      if (!sel || sel.rangeCount === 0) return;
      const r = sel.getRangeAt(0);
      if (!isRangeValidInRoot(root, r)) return;
      savedRangeRef.current = r.cloneRange();
      if (!r.collapsed && r.toString().length > 0) {
        lastExpandedRangeRef.current = r.cloneRange();
        const preview = r.toString().replace(/\s+/g, ' ').trim();
        setSelectedTextPreview(preview.length > 22 ? `${preview.slice(0, 22)}…` : preview);
      }
    };
    document.addEventListener('selectionchange', handleSelectionChange);
    return () => document.removeEventListener('selectionchange', handleSelectionChange);
  }, []);

  // Compute viewport-safe position for the Starter Templates portal popover
  useEffect(() => {
    if (openPopover !== 'starter') {
      setStarterPopoverPos(null);
      return;
    }
    const updatePos = () => {
      const btn = starterBtnRef.current;
      if (!btn) return;
      const rect = btn.getBoundingClientRect();
      const popW = 280;
      const popH = 290;
      const left = Math.max(8, Math.min(rect.left, window.innerWidth - popW - 8));
      const fitsBelow = rect.bottom + 6 + popH <= window.innerHeight - 8;
      const top = fitsBelow ? rect.bottom + 6 : Math.max(8, rect.top - popH - 6);
      setStarterPopoverPos({ top, left });
    };
    updatePos();
    window.addEventListener('resize', updatePos);
    window.addEventListener('scroll', updatePos, true);
    return () => {
      window.removeEventListener('resize', updatePos);
      window.removeEventListener('scroll', updatePos, true);
    };
  }, [openPopover]);

  const pushHistorySnapshot = useCallback((pageId: string, html: string) => {
    const entry = historyRef.current[pageId] || { stack: [], index: -1 };
    if (entry.stack[entry.index] === html) return;
    const nextStack = entry.stack.slice(0, entry.index + 1);
    nextStack.push(html);
    if (nextStack.length > 50) nextStack.shift();
    historyRef.current[pageId] = {
      stack: nextStack,
      index: nextStack.length - 1,
    };
  }, []);

  const updateActivePage = useCallback(
    (patch: Partial<LessonPrintPage>) => {
      if (!activePage) return;
      const rootId = activePage.parentPageId || activePage.id;
      // Sync shared document layout properties (columns, margins, typography, frame, header/footer, autoFlow)
      // across the entire linked nested page group just like Google Docs!
      const sharedKeys: (keyof LessonPrintPage)[] = [
        'pageColumns',
        'pageColumnGapMm',
        'pageColumnRule',
        'marginTopMm',
        'marginRightMm',
        'marginBottomMm',
        'marginLeftMm',
        'fontFamily',
        'fontSizePt',
        'lineHeight',
        'letterSpacingPx',
        'textColor',
        'backgroundColor',
        'borderStyle',
        'borderColor',
        'borderWidthPt',
        'showHeader',
        'headerText',
        'showFooter',
        'footerText',
        'autoFlow',
      ];
      const sharedPatch: Partial<LessonPrintPage> = {};
      let hasShared = false;
      for (const k of sharedKeys) {
        if (Object.prototype.hasOwnProperty.call(patch, k)) {
          (sharedPatch as any)[k] = (patch as any)[k];
          hasShared = true;
        }
      }

      const now = Date.now();
      const nextPages = pagesRef.current.map((p) => {
        if (p.id === activePage.id) {
          return { ...p, ...patch, updatedAt: now };
        }
        if (hasShared && (p.id === rootId || p.parentPageId === rootId)) {
          return { ...p, ...sharedPatch, updatedAt: now };
        }
        return p;
      });
      pagesRef.current = nextPages;
      onChange(nextPages);
    },
    [activePage, onChange]
  );

  // Full Google Docs bidirectional cascading auto-flow:
  // 1) Supports 1-col vertical overflow AND 2/3-col horizontal column overflow (Split Page!)
  // 2) Cascades atomically across Page 1 -> Page 2 -> Page 3 -> Page 4... in ONE smooth pass
  // 3) Pulls content back UP across Page 1 <- Page 2 <- Page 3... and removes empty trailing pages
  // 4) Follows caret onto next page when typing/pasting at the end, keeps caret in place mid-page!
  const scheduleOverflowCheck = useCallback(
    (delayMs = 240, cascadeWholeGroup = false) => {
      if (overflowTimerRef.current) window.clearTimeout(overflowTimerRef.current);
      overflowTimerRef.current = window.setTimeout(() => {
        const el = editorRef.current;
        const currPages = pagesRef.current;
        const currIdx = currPages.findIndex((p) => p.id === activePage?.id);
        const currPage = currIdx >= 0 ? currPages[currIdx] : null;
        if (!el || !currPage || currPage.autoFlow === false) return;

        // Check before splitting whether the user's caret is at the end or inside overflowing text
        const followCaret = !cascadeWholeGroup && shouldFollowCaretOnOverflow(el);

        // 1. Check DOWNWARD overflow on live editor first
        const split = extractOverflowFromEditor(el);
        if (split) {
          const flowed = flowOverflowIntoNestedPage(
            currPages,
            currPage.id,
            split.remainingHtml,
            split.overflowHtml
          );
          // Immediately cascade downstream Page 2 -> Page 3 -> Page 4... in one atomic pass!
          const cascaded = cascadeDownwardOverflow(flowed.nextPages, flowed.targetPageId);
          const finalPages = cascaded.nextPages;
          const totalCreated = (flowed.createdNew ? 1 : 0) + cascaded.pagesCreated;
          const finalTargetId = cascaded.changed ? cascaded.lastTargetPageId : flowed.targetPageId;
          const finalTargetTitle = cascaded.changed ? cascaded.lastTargetTitle : flowed.targetTitle;

          onChange(finalPages);
          pushHistorySnapshot(currPage.id, split.remainingHtml);

          if (followCaret && finalTargetId !== currPage.id) {
            focusEndOnPageIdRef.current = finalTargetId;
            lastLoadedPageKeyRef.current = '';
            setActivePageId(finalTargetId);
          }

          setAutoFlowToast(
            totalCreated > 1
              ? `ខ្លឹមសារលើសទំហំ — បានបន្តស្វ័យប្រវត្តិបង្កើត ${totalCreated} ទំព័រត (ដល់ «${finalTargetTitle}»)`
              : `ខ្លឹមសារលើសទំហំ — បានបន្តស្វ័យប្រវត្តិទៅ «${finalTargetTitle}»`
          );
          window.setTimeout(() => setAutoFlowToast(null), 3500);
          return;
        }

        // 2. Check UPWARD pull-back from linked next continuation page AND cascade Page 2 <- Page 3...
        const rootId = currPage.parentPageId || currPage.id;
        const nextSibling = currPages[currIdx + 1];
        if (nextSibling && nextSibling.parentPageId === rootId) {
          let workingPages = currPages;
          let didPullCurrent = false;
          let removedAny = false;

          if (!isHtmlVisuallyEmpty(nextSibling.html)) {
            const pulled = pullBackContentFromNextPage(el, nextSibling.html);
            if (pulled && pulled.pulledAny) {
              const applied = applyPullBackToPages(workingPages, currPage.id, nextSibling.id, pulled);
              workingPages = applied.nextPages;
              didPullCurrent = true;
              if (applied.removedEmptyNext) removedAny = true;
              pushHistorySnapshot(currPage.id, pulled.updatedCurrentHtml);
            }
          } else {
            const applied = applyPullBackToPages(workingPages, currPage.id, nextSibling.id, {
              pulledAny: true,
              updatedCurrentHtml: currPage.html,
              remainingNextHtml: '',
              nextIsEmpty: true,
            });
            if (applied.removedEmptyNext) {
              workingPages = applied.nextPages;
              didPullCurrent = true;
              removedAny = true;
            }
          }

          // Cascade upward pull-back through remaining downstream pages (Page 2 <- Page 3 <- Page 4...)
          const cascadeStartId = removedAny ? currPage.id : nextSibling.id;
          const upCascade = cascadeUpwardPullBack(workingPages, cascadeStartId);
          workingPages = upCascade.nextPages;
          let anyChanged = didPullCurrent || upCascade.changed;

          // If layout/columns/font changed across the whole group, also check downstream downward overflow
          if (cascadeWholeGroup) {
            const nextAfterUp = workingPages[workingPages.findIndex((p) => p.id === currPage.id) + 1];
            if (nextAfterUp && nextAfterUp.parentPageId === rootId) {
              const downCascade = cascadeDownwardOverflow(workingPages, nextAfterUp.id);
              if (downCascade.changed) {
                workingPages = downCascade.nextPages;
                anyChanged = true;
              }
            }
          }

          if (anyChanged) {
            const updatedCurr = workingPages.find((p) => p.id === currPage.id);
            if (
              removedAny &&
              upCascade.changed &&
              updatedCurr &&
              editorRef.current &&
              stripEditorMarkers(editorRef.current.innerHTML) !== updatedCurr.html
            ) {
              editorRef.current.innerHTML = updatedCurr.html || '<p><br /></p>';
            }
            pagesRef.current = workingPages;
            onChange(workingPages);
            setAutoFlowToast(
              removedAny || upCascade.removedCount > 0
                ? 'បានទាញខ្លឹមសារពីទំព័រតចូលវិញ និងលុបទំព័រទទេស្វ័យប្រវត្តិ'
                : 'បានរៀបចំលំហូរទំព័រតឡើងវិញដោយស្វ័យប្រវត្តិ'
            );
            window.setTimeout(() => setAutoFlowToast(null), 2800);
          }
        }
      }, delayMs);
    },
    [activePage?.id, onChange, pushHistorySnapshot]
  );

  // Re-run bidirectional cascading reflow automatically whenever page-level typography,
  // line-height, letter-spacing, margins, columns, template, orientation, border, or header/footer change!
  const activePageLayoutKey = activePage
    ? [
        activePage.id,
        activePage.template,
        activePage.orientation,
        activePage.autoFlow !== false ? '1' : '0',
        activePage.fontSizePt,
        activePage.lineHeight,
        activePage.letterSpacingPx,
        activePage.fontFamily,
        activePage.marginTopMm,
        activePage.marginRightMm,
        activePage.marginBottomMm,
        activePage.marginLeftMm,
        activePage.pageColumns,
        activePage.pageColumnGapMm,
        activePage.pageColumnRule ? '1' : '0',
        activePage.showHeader ? activePage.headerText : '',
        activePage.showFooter ? activePage.footerText : '',
        activePage.borderStyle,
        activePage.borderWidthPt,
      ].join('|')
    : '';
  const prevLayoutKeyRef = useRef<string>('');

  useEffect(() => {
    if (!activePage || activePage.autoFlow === false) return;
    const prev = prevLayoutKeyRef.current;
    prevLayoutKeyRef.current = activePageLayoutKey;
    if (!prev) return;
    // Only auto-reflow when layout properties changed on the SAME page
    const prevPageId = prev.split('|')[0];
    if (prevPageId === activePage.id && prev !== activePageLayoutKey) {
      scheduleOverflowCheck(120, true);
    }
  }, [activePage, activePageLayoutKey, scheduleOverflowCheck]);

  useEffect(() => {
    return () => {
      if (overflowTimerRef.current) window.clearTimeout(overflowTimerRef.current);
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  // Sync HTML into contentEditable ONLY when switching pages or toggling portal mount
  useEffect(() => {
    if (!activePage || !editorRef.current) return;
    if (lastLoadedPageKeyRef.current !== activePage.id) {
      editorRef.current.innerHTML = activePage.html || '<p><br /></p>';
      lastLoadedPageKeyRef.current = activePage.id;
      savedRangeRef.current = null;
      lastExpandedRangeRef.current = null;
      setSelectedTextPreview('');
      selectedImgRef.current = null;
      activeTableCtxRef.current = null;
      setSelectedImageInfo(null);
      setInTableInfo(null);
      if (keepSelectedFloatingIdRef.current) {
        setSelectedFloatingId(keepSelectedFloatingIdRef.current);
        keepSelectedFloatingIdRef.current = null;
      } else {
        setSelectedFloatingId(null);
      }
      setActiveFontSizePt(activePage.fontSizePt || 12);
      setActiveFontFamily(activePage.fontFamily || "'Kantumruy Pro', 'Battambang', 'Inter', sans-serif");
      setActiveLineHeight(activePage.lineHeight || 1.5);
      setActiveLetterSpacingPx(activePage.letterSpacingPx || 0);
      if (!historyRef.current[activePage.id]) {
        historyRef.current[activePage.id] = {
          stack: [activePage.html || '<p><br /></p>'],
          index: 0,
        };
      }
      // If we just auto-flowed onto this nested continuation page (or backed into previous page), focus caret at its end smoothly
      if (focusEndOnPageIdRef.current === activePage.id) {
        focusEndOnPageIdRef.current = null;
        window.requestAnimationFrame(() => {
          const el = editorRef.current;
          if (!el) return;
          const cardNode = pageCardRefs.current[activePage.id];
          if (cardNode) {
            cardNode.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
          }
          el.focus();
          const r = document.createRange();
          r.selectNodeContents(el);
          r.collapse(false);
          restoreRange(r);
          savedRangeRef.current = r.cloneRange();
          if (pullBackOnPageIdRef.current === activePage.id) {
            pullBackOnPageIdRef.current = null;
            scheduleOverflowCheck(80);
          }
        });
      } else if (pullBackOnPageIdRef.current === activePage.id) {
        pullBackOnPageIdRef.current = null;
        scheduleOverflowCheck(80);
      }
    }
  }, [activePage, scheduleOverflowCheck, isFullScreen]);

  const commitEditorHtml = useCallback(
    (recordHistory = true) => {
      if (!editorRef.current || !activePage) return;
      const cleanHtml = stripEditorMarkers(editorRef.current.innerHTML);
      if (recordHistory) {
        pushHistorySnapshot(activePage.id, cleanHtml);
      }
      if (cleanHtml !== activePage.html) {
        updateActivePage({ html: cleanHtml });
      }
      if (activePage.autoFlow !== false) {
        scheduleOverflowCheck(220);
      }
    },
    [activePage, pushHistorySnapshot, scheduleOverflowCheck, updateActivePage]
  );

  const handleEditorInput = useCallback(() => {
    if (!editorRef.current || !activePage) return;
    lastExpandedRangeRef.current = null;
    setSelectedTextPreview('');
    const cleanHtml = stripEditorMarkers(editorRef.current.innerHTML);
    updateActivePage({ html: cleanHtml });
    if (typingTimerRef.current) window.clearTimeout(typingTimerRef.current);
    typingTimerRef.current = window.setTimeout(() => {
      pushHistorySnapshot(activePage.id, cleanHtml);
    }, 450);
    if (activePage.autoFlow !== false) {
      scheduleOverflowCheck(320);
    }
  }, [activePage, pushHistorySnapshot, scheduleOverflowCheck, updateActivePage]);

  const handleUndo = useCallback(() => {
    if (!activePage || !editorRef.current) return;
    const entry = historyRef.current[activePage.id];
    if (!entry || entry.index <= 0) return;
    entry.index -= 1;
    const prevHtml = entry.stack[entry.index];
    editorRef.current.innerHTML = prevHtml;
    lastExpandedRangeRef.current = null;
    setSelectedTextPreview('');
    updateActivePage({ html: prevHtml });
  }, [activePage, updateActivePage]);

  const handleRedo = useCallback(() => {
    if (!activePage || !editorRef.current) return;
    const entry = historyRef.current[activePage.id];
    if (!entry || entry.index >= entry.stack.length - 1) return;
    entry.index += 1;
    const nextHtml = entry.stack[entry.index];
    editorRef.current.innerHTML = nextHtml;
    lastExpandedRangeRef.current = null;
    setSelectedTextPreview('');
    updateActivePage({ html: nextHtml });
  }, [activePage, updateActivePage]);

  const clearVisualEditorMarkers = useCallback(() => {
    if (!editorRef.current) return;
    editorRef.current
      .querySelectorAll('[data-selected-img="true"]')
      .forEach((el) => el.removeAttribute('data-selected-img'));
    editorRef.current
      .querySelectorAll('[data-active-cell="true"]')
      .forEach((el) => el.removeAttribute('data-active-cell'));
  }, []);

  const getPreferredSavedRange = useCallback((): Range | null => {
    const root = editorRef.current;
    if (!root) return null;
    const sel = typeof window !== 'undefined' ? window.getSelection() : null;
    if (sel && sel.rangeCount > 0) {
      const live = sel.getRangeAt(0);
      if (isRangeValidInRoot(root, live) && !live.collapsed) {
        return live.cloneRange();
      }
    }
    if (
      isRangeValidInRoot(root, lastExpandedRangeRef.current) &&
      lastExpandedRangeRef.current &&
      !lastExpandedRangeRef.current.collapsed
    ) {
      return lastExpandedRangeRef.current.cloneRange();
    }
    if (isRangeValidInRoot(root, savedRangeRef.current) && savedRangeRef.current) {
      return savedRangeRef.current.cloneRange();
    }
    return null;
  }, []);

  const rememberRange = useCallback((range: Range | null, allowClearExpanded = false) => {
    const root = editorRef.current;
    if (range && isRangeValidInRoot(root, range)) {
      savedRangeRef.current = range.cloneRange();
      if (!range.collapsed && range.toString().length > 0) {
        lastExpandedRangeRef.current = range.cloneRange();
        const preview = range.toString().replace(/\s+/g, ' ').trim();
        setSelectedTextPreview(preview.length > 22 ? `${preview.slice(0, 22)}…` : preview);
        return;
      }
    }
    if (allowClearExpanded) {
      lastExpandedRangeRef.current = null;
      setSelectedTextPreview('');
    }
  }, []);

  const clearRememberedSelection = useCallback(() => {
    lastExpandedRangeRef.current = null;
    setSelectedTextPreview('');
    const sel = typeof window !== 'undefined' ? window.getSelection() : null;
    if (sel) {
      try {
        sel.removeAllRanges();
      } catch {
        // ignore
      }
    }
  }, []);

  const syncSelectionContext = useCallback(() => {
    const root = editorRef.current;
    if (!root) return;
    const r = getActiveRange(root, null);
    if (r) {
      rememberRange(r, false);
    }

    // Detect table context
    root
      .querySelectorAll('[data-active-cell="true"]')
      .forEach((el) => el.removeAttribute('data-active-cell'));
    const tblCtx = getActiveTableContext(root, getPreferredSavedRange());
    activeTableCtxRef.current = tblCtx;
    if (tblCtx) {
      tblCtx.cell.setAttribute('data-active-cell', 'true');
      setInTableInfo({
        rows: tblCtx.table.rows.length,
        cols: tblCtx.row.cells.length,
        canSplit: (tblCtx.cell.colSpan || 1) > 1 || (tblCtx.cell.rowSpan || 1) > 1,
      });
    } else {
      setInTableInfo(null);
    }

    // Detect computed font size at caret
    const anchor = r?.startContainer;
    const el =
      anchor?.nodeType === Node.ELEMENT_NODE
        ? (anchor as HTMLElement)
        : anchor?.parentElement;
    if (el && root.contains(el)) {
      const cs = window.getComputedStyle(el);
      const px = parseFloat(cs.fontSize);
      if (Number.isFinite(px) && px > 0) {
        setActiveFontSizePt(Math.round((px * 72) / 96 * 2) / 2);
      }
    }
  }, [getPreferredSavedRange, rememberRange]);

  const handleEditorClick = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      const target = e.target as HTMLElement | null;
      if (target && target.tagName === 'IMG') {
        clearVisualEditorMarkers();
        const img = target as HTMLImageElement;
        img.setAttribute('data-selected-img', 'true');
        selectedImgRef.current = img;
        const pctMatch = img.style.width?.match(/^(\d+(?:\.\d+)?)%$/);
        const pct = pctMatch
          ? Math.round(Number(pctMatch[1]))
          : editorRef.current
          ? Math.min(100, Math.max(10, Math.round((img.clientWidth / Math.max(1, editorRef.current.clientWidth)) * 100)))
          : 50;
        setSelectedImageInfo({
          widthPct: pct,
          bordered: Boolean(img.style.border && img.style.border !== 'none'),
        });
      } else {
        if (selectedImgRef.current) {
          selectedImgRef.current.removeAttribute('data-selected-img');
          selectedImgRef.current = null;
          setSelectedImageInfo(null);
        }
        // Tapping directly inside the document clears a previously locked selection if live caret is collapsed
        const root = editorRef.current;
        const sel = typeof window !== 'undefined' ? window.getSelection() : null;
        if (root && sel && sel.rangeCount > 0) {
          const live = sel.getRangeAt(0);
          if (isRangeValidInRoot(root, live)) {
            rememberRange(live, live.collapsed);
          }
        }
        syncSelectionContext();
      }
    },
    [clearVisualEditorMarkers, rememberRange, syncSelectionContext]
  );

  // Support Ctrl+Z, Ctrl+Y, Tab inside tables
  const handleEditorKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        if (e.shiftKey) {
          e.preventDefault();
          handleRedo();
        } else {
          e.preventDefault();
          handleUndo();
        }
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
        return;
      }
      // Pressing Backspace at the very start of a nested continuation page jumps back
      // to the previous linked page and triggers pull-back reflow!
      if (e.key === 'Backspace' && editorRef.current && activePage?.parentPageId) {
        if (isCaretAtVeryStart(editorRef.current)) {
          const currPages = pagesRef.current;
          const currIdx = currPages.findIndex((p) => p.id === activePage.id);
          const prevPage = currIdx > 0 ? currPages[currIdx - 1] : null;
          const rootId = activePage.parentPageId;
          if (prevPage && (prevPage.id === rootId || prevPage.parentPageId === rootId)) {
            e.preventDefault();
            const currentClean = stripEditorMarkers(editorRef.current.innerHTML);
            const hasFloating = Boolean(activePage.floatingItems && activePage.floatingItems.length > 0);
            if (isHtmlVisuallyEmpty(currentClean) && !hasFloating) {
              const cleaned = applyPullBackToPages(currPages, prevPage.id, activePage.id, {
                pulledAny: true,
                updatedCurrentHtml: prevPage.html,
                remainingNextHtml: '',
                nextIsEmpty: true,
              });
              onChange(cleaned.nextPages);
            } else {
              pullBackOnPageIdRef.current = prevPage.id;
            }
            focusEndOnPageIdRef.current = prevPage.id;
            lastLoadedPageKeyRef.current = '';
            setActivePageId(prevPage.id);
            return;
          }
        }
      }
      if (e.key === 'Tab' && editorRef.current) {
        const tblCtx = getActiveTableContext(editorRef.current, savedRangeRef.current);
        if (tblCtx) {
          e.preventDefault();
          const allCells = Array.from(tblCtx.table.querySelectorAll('td, th')) as HTMLTableCellElement[];
          const idx = allCells.indexOf(tblCtx.cell);
          const nextIdx = e.shiftKey ? idx - 1 : idx + 1;
          if (nextIdx >= 0 && nextIdx < allCells.length) {
            const nextRange = document.createRange();
            nextRange.selectNodeContents(allCells[nextIdx]);
            nextRange.collapse(false);
            restoreRange(nextRange);
            syncSelectionContext();
          } else if (!e.shiftKey) {
            addTableRow(tblCtx, 'below');
            commitEditorHtml(true);
          }
        }
      }
    },
    [activePage, commitEditorHtml, handleRedo, handleUndo, onChange, syncSelectionContext]
  );

  // Paste copied floating element (image, textbox, callout) onto active or specified page
  const handlePasteFloatingElement = useCallback(
    (targetPageId?: string) => {
      if (!copiedFloatingElement) return;
      const currPages = pagesRef.current;
      const targetId = targetPageId || activePage?.id;
      const targetPage = currPages.find((p) => p.id === targetId);
      if (!targetPage) return;

      const targetDims = getPageDimensions(targetPage.template, targetPage.orientation);
      const pageWMm = targetDims.widthCm * 10;
      const pageHMm = targetDims.heightCm * 10;
      const widthMm = Number(
        Math.min(copiedFloatingElement.widthMm || 55, Math.max(18, pageWMm - 4)).toFixed(1)
      );
      const existing = targetPage.floatingItems || [];
      const maxZ = existing.reduce((acc, item) => Math.max(acc, item.zIndex || 1), 1);

      const hasOverlapAtSameSpot = existing.some(
        (item) =>
          Math.abs((item.xMm || 0) - (copiedFloatingElement.xMm || 0)) < 1.5 &&
          Math.abs((item.yMm || 0) - (copiedFloatingElement.yMm || 0)) < 1.5
      );
      const rawX = (copiedFloatingElement.xMm || 8) + (hasOverlapAtSameSpot ? 5 : 0);
      const rawY = (copiedFloatingElement.yMm || 8) + (hasOverlapAtSameSpot ? 5 : 0);
      const xMm = Number(Math.max(0, Math.min(Math.max(0, pageWMm - widthMm), rawX)).toFixed(1));
      const yMm = Number(Math.max(0, Math.min(Math.max(0, pageHMm - 12), rawY)).toFixed(1));

      const pasted: PrintFloatingElement = {
        ...copiedFloatingElement,
        id: generateFloatingElementId(),
        xMm,
        yMm,
        widthMm,
        zIndex: maxZ + 1,
      };

      onChange(
        currPages.map((p) =>
          p.id === targetPage.id
            ? { ...p, floatingItems: [...existing, pasted], updatedAt: Date.now() }
            : p
        )
      );
      setSelectedFloatingId(pasted.id);
      const targetIdx = currPages.findIndex((p) => p.id === targetPage.id);
      showQuickToast(
        `បានបិទភ្ជាប់${pasted.kind === 'image' ? 'រូបភាព' : 'ប្រអប់អក្សរ'}ចូល «${targetPage.title || `ទំព័រ ${targetIdx + 1}`}» រួចរាល់!`
      );
    },
    [activePage?.id, copiedFloatingElement, onChange, showQuickToast]
  );

  // Support pasting images directly AND rich formatted HTML (preserving Bold, Headings, Colors, Fonts, Tables)
  const handleEditorPaste = useCallback(
    async (e: React.ClipboardEvent<HTMLDivElement>) => {
      if (!editorRef.current) return;
      const plainClip = e.clipboardData?.getData('text/plain') || '';
      if (copiedFloatingElement && plainClip.startsWith(FLOATING_CLIPBOARD_MARKER)) {
        e.preventDefault();
        handlePasteFloatingElement();
        return;
      }
      const items = Array.from(e.clipboardData?.items || []);
      const imgItem = items.find((item) => item.type.startsWith('image/'));
      if (imgItem) {
        const file = imgItem.getAsFile();
        if (!file) return;
        e.preventDefault();
        try {
          setIsUploadingImage(true);
          const url = await uploadImageFile(file, postCode);
          if (imageInsertAsFloating && activePage) {
            const created = createFloatingElement('image', activePage, { imageUrl: url });
            updateActivePage({ floatingItems: [...(activePage.floatingItems || []), created] });
            setSelectedFloatingId(created.id);
          } else {
            const imgHtml = `<img src="${url}" alt="Print Image" style="width: 55%; display: block; margin: 6pt auto; max-width: 100%; height: auto;" />`;
            const pastedRange = insertHtmlAtCaret(editorRef.current, getPreferredSavedRange(), imgHtml);
            rememberRange(pastedRange, true);
            commitEditorHtml(true);
          }
        } catch (err) {
          console.error('Failed to upload pasted image:', err);
          alert('បរាជ័យក្នុងការបញ្ចូលរូបភាពពី Clipboard។ សូមសាកល្បងម្តងទៀត!');
        } finally {
          setIsUploadingImage(false);
        }
        return;
      }

      // Rich HTML paste (from "View as Text", Word, Google Docs) — cleanly preserve Bold, Headings, Colors, Fonts, Tables!
      const rawHtml = e.clipboardData?.getData('text/html');
      if (rawHtml && rawHtml.trim()) {
        const cleaned = sanitizePastedRichHtmlForPrintDoc(rawHtml);
        if (cleaned) {
          e.preventDefault();
          const pastedRange = insertHtmlAtCaret(editorRef.current, getPreferredSavedRange(), cleaned);
          rememberRange(pastedRange, true);
          syncSelectionContext();
          commitEditorHtml(true);
        }
      }
    },
    [activePage, commitEditorHtml, copiedFloatingElement, getPreferredSavedRange, handlePasteFloatingElement, imageInsertAsFloating, postCode, rememberRange, syncSelectionContext, updateActivePage]
  );

  // Mobile-bulletproof inline format toggle (Bold, Italic, Underline, Strike, Sub, Super)
  const handleToggleInlineFormat = useCallback(
    (format: InlineToggleFormat) => {
      const root = editorRef.current;
      if (!root) return;
      const nextRange = toggleInlineFormatOnSelection(root, getPreferredSavedRange(), format);
      if (nextRange) rememberRange(nextRange, false);
      commitEditorHtml(true);
    },
    [commitEditorHtml, getPreferredSavedRange, rememberRange]
  );

  const handleClearFormatting = useCallback(() => {
    const root = editorRef.current;
    if (!root) return;
    const nextRange = clearInlineFormattingOnSelection(root, getPreferredSavedRange());
    if (nextRange) rememberRange(nextRange, false);
    commitEditorHtml(true);
  }, [commitEditorHtml, getPreferredSavedRange, rememberRange]);

  const handleApplyAlignment = useCallback(
    (align: 'left' | 'center' | 'right' | 'justify') => {
      const root = editorRef.current;
      if (!root) return;
      const nextRange = applyAlignmentToSelection(root, getPreferredSavedRange(), align);
      if (nextRange) rememberRange(nextRange, false);
      commitEditorHtml(true);
    },
    [commitEditorHtml, getPreferredSavedRange, rememberRange]
  );

  const handleApplyIndent = useCallback(
    (direction: 'indent' | 'outdent') => {
      const root = editorRef.current;
      if (!root) return;
      const nextRange = applyIndentToSelection(root, getPreferredSavedRange(), direction);
      if (nextRange) rememberRange(nextRange, false);
      commitEditorHtml(true);
    },
    [commitEditorHtml, getPreferredSavedRange, rememberRange]
  );

  const handleToggleList = useCallback(
    (listType: 'ul' | 'ol') => {
      const root = editorRef.current;
      if (!root) return;
      const nextRange = toggleListOnSelection(root, getPreferredSavedRange(), listType);
      if (nextRange) rememberRange(nextRange, false);
      commitEditorHtml(true);
    },
    [commitEditorHtml, getPreferredSavedRange, rememberRange]
  );

  const handleApplyInlineStyle = useCallback(
    (
      styles: Parameters<typeof applyInlineStyleToSelection>[2],
      closeAfter = false
    ) => {
      const root = editorRef.current;
      if (!root) return;
      const nextRange = applyInlineStyleToSelection(root, getPreferredSavedRange(), styles);
      if (nextRange) rememberRange(nextRange, false);
      commitEditorHtml(true);
      if (closeAfter) setOpenPopover(null);
    },
    [commitEditorHtml, getPreferredSavedRange, rememberRange]
  );

  const handleApplyBlockStyle = useCallback(
    (
      styles: Parameters<typeof applyBlockStyleToSelection>[2],
      closeAfter = false
    ) => {
      const root = editorRef.current;
      if (!root) return;
      const nextRange = applyBlockStyleToSelection(root, getPreferredSavedRange(), styles);
      if (nextRange) rememberRange(nextRange, false);
      commitEditorHtml(true);
      if (closeAfter) setOpenPopover(null);
    },
    [commitEditorHtml, getPreferredSavedRange, rememberRange]
  );

  const handleInsertSnippet = useCallback(
    (html: string, closeAfter = true) => {
      const root = editorRef.current;
      if (!root) return;
      const nextRange = insertHtmlAtCaret(root, getPreferredSavedRange(), html);
      rememberRange(nextRange, true);
      syncSelectionContext();
      commitEditorHtml(true);
      if (closeAfter) setOpenPopover(null);
    },
    [commitEditorHtml, getPreferredSavedRange, rememberRange, syncSelectionContext]
  );

  // Floating Draggable Elements CRUD (Textboxes, Callout Notes, Images)
  const handleAddFloatingElement = useCallback(
    (kind: 'textbox' | 'callout' | 'image', overrides: Partial<PrintFloatingElement> = {}) => {
      if (!activePage) return;
      const created = createFloatingElement(kind, activePage, overrides);
      const nextItems = [...(activePage.floatingItems || []), created];
      updateActivePage({ floatingItems: nextItems });
      setSelectedFloatingId(created.id);
      setOpenPopover(null);
    },
    [activePage, updateActivePage]
  );

  const handleAddFloatingCallout = useCallback(
    (preset: CalloutPreset) => {
      const cfgMap: Record<
        CalloutPreset,
        { fill: string; stroke: string; title: string }
      > = {
        info: { fill: '#eff6ff', stroke: '#2563eb', title: 'ចំណាំសំខាន់ (Note)' },
        note: { fill: '#fffbeb', stroke: '#d97706', title: 'សំគាល់ / គន្លឹះ (Tip)' },
        success: { fill: '#ecfdf5', stroke: '#059669', title: 'ឧទាហរណ៍ (Example)' },
        question: { fill: '#f5f3ff', stroke: '#7c3aed', title: 'សំណួរអនុវត្តន៍ (Exercise)' },
      };
      const cfg = cfgMap[preset];
      handleAddFloatingElement('callout', {
        fillColor: cfg.fill,
        strokeColor: cfg.stroke,
        calloutAccent: cfg.stroke,
        calloutTitle: cfg.title,
      });
    },
    [handleAddFloatingElement]
  );

  const handleUpdateFloatingElement = useCallback(
    (id: string, patch: Partial<PrintFloatingElement>) => {
      const currPages = pagesRef.current;
      const currPage = currPages.find((p) => p.id === activePage?.id);
      if (!currPage) return;
      const nextItems = (currPage.floatingItems || []).map((el) =>
        el.id === id ? { ...el, ...patch } : el
      );
      onChange(
        currPages.map((p) =>
          p.id === currPage.id ? { ...p, floatingItems: nextItems, updatedAt: Date.now() } : p
        )
      );
    },
    [activePage?.id, onChange]
  );

  const handleDeleteFloatingElement = useCallback(
    (id: string) => {
      if (!activePage) return;
      const nextItems = (activePage.floatingItems || []).filter((el) => el.id !== id);
      updateActivePage({ floatingItems: nextItems });
      if (selectedFloatingId === id) setSelectedFloatingId(null);
    },
    [activePage, selectedFloatingId, updateActivePage]
  );

  const handleDuplicateFloatingElement = useCallback(
    (el: PrintFloatingElement) => {
      if (!activePage) return;
      const maxZ = (activePage.floatingItems || []).reduce((acc, item) => Math.max(acc, item.zIndex || 1), 1);
      const copy: PrintFloatingElement = {
        ...el,
        id: generateFloatingElementId(),
        xMm: Number((el.xMm + 5).toFixed(1)),
        yMm: Number((el.yMm + 5).toFixed(1)),
        zIndex: maxZ + 1,
      };
      updateActivePage({ floatingItems: [...(activePage.floatingItems || []), copy] });
      setSelectedFloatingId(copy.id);
    },
    [activePage, updateActivePage]
  );

  const handleShiftFloatingZ = useCallback(
    (id: string, delta: number) => {
      if (!activePage) return;
      const target = (activePage.floatingItems || []).find((el) => el.id === id);
      if (!target) return;
      handleUpdateFloatingElement(id, { zIndex: Math.max(1, (target.zIndex || 2) + delta) });
    },
    [activePage, handleUpdateFloatingElement]
  );

  const handleCopyFloatingElement = useCallback(
    (el?: PrintFloatingElement | null) => {
      const target = el || selectedFloatingElement;
      if (!target) return;
      setCopiedFloatingElement({ ...target });
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(`${FLOATING_CLIPBOARD_MARKER}${target.id}`).catch(() => {});
      }
      showQuickToast(
        `បានចម្លង${target.kind === 'image' ? 'រូបភាព' : 'ប្រអប់អក្សរ'} — ប្តូរទៅទំព័រផ្សេង រួចចុច Paste ឬ Ctrl+V`
      );
    },
    [selectedFloatingElement, showQuickToast]
  );

  const handleCutFloatingElement = useCallback(
    (el?: PrintFloatingElement | null) => {
      const target = el || selectedFloatingElement;
      if (!target) return;
      setCopiedFloatingElement({ ...target });
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(`${FLOATING_CLIPBOARD_MARKER}${target.id}`).catch(() => {});
      }
      handleDeleteFloatingElement(target.id);
      showQuickToast(
        `បានកាត់${target.kind === 'image' ? 'រូបភាព' : 'ប្រអប់អក្សរ'} — ប្តូរទៅទំព័រផ្សេង រួចចុច Paste ឬ Ctrl+V`
      );
    },
    [handleDeleteFloatingElement, selectedFloatingElement, showQuickToast]
  );

  const handleMoveFloatingToPage = useCallback(
    (elementId: string, targetPageId: string, targetXMm?: number, targetYMm?: number) => {
      const currPages = pagesRef.current;
      const sourcePage = currPages.find((p) =>
        (p.floatingItems || []).some((el) => el.id === elementId)
      );
      const targetPage = currPages.find((p) => p.id === targetPageId);
      if (!sourcePage || !targetPage || sourcePage.id === targetPage.id) {
        setCrossPageDropTargetId(null);
        setIsDraggingFloating(false);
        return;
      }

      const movingEl = (sourcePage.floatingItems || []).find((el) => el.id === elementId);
      if (!movingEl) return;

      const targetDims = getPageDimensions(targetPage.template, targetPage.orientation);
      const pageWMm = targetDims.widthCm * 10;
      const pageHMm = targetDims.heightCm * 10;
      const widthMm = Number(
        Math.min(movingEl.widthMm || 55, Math.max(18, pageWMm - 4)).toFixed(1)
      );
      const maxTargetZ = (targetPage.floatingItems || []).reduce(
        (acc, item) => Math.max(acc, item.zIndex || 1),
        1
      );

      const xMm = Number(
        Math.max(
          0,
          Math.min(
            Math.max(0, pageWMm - widthMm),
            targetXMm !== undefined ? targetXMm : movingEl.xMm || 8
          )
        ).toFixed(1)
      );
      const yMm = Number(
        Math.max(
          0,
          Math.min(
            Math.max(0, pageHMm - 12),
            targetYMm !== undefined ? targetYMm : movingEl.yMm || 8
          )
        ).toFixed(1)
      );

      const movedEl: PrintFloatingElement = {
        ...movingEl,
        xMm,
        yMm,
        widthMm,
        zIndex: maxTargetZ + 1,
      };

      const nextPages = currPages.map((p) => {
        if (p.id === sourcePage.id) {
          return {
            ...p,
            floatingItems: (p.floatingItems || []).filter((el) => el.id !== elementId),
            updatedAt: Date.now(),
          };
        }
        if (p.id === targetPage.id) {
          return {
            ...p,
            floatingItems: [...(p.floatingItems || []), movedEl],
            updatedAt: Date.now(),
          };
        }
        return p;
      });

      commitEditorHtml(false);
      keepSelectedFloatingIdRef.current = movedEl.id;
      onChange(nextPages);
      setActivePageId(targetPage.id);
      setSelectedFloatingId(movedEl.id);
      setCrossPageDropTargetId(null);
      setIsDraggingFloating(false);

      const targetIdx = currPages.findIndex((p) => p.id === targetPage.id);
      showQuickToast(
        `បានផ្លាស់ទី${movedEl.kind === 'image' ? 'រូបភាព' : 'ប្រអប់អក្សរ'}ទៅ «${targetPage.title || `ទំព័រ ${targetIdx + 1}`}» រួចរាល់!`
      );
    },
    [commitEditorHtml, onChange, showQuickToast]
  );

  const handleToggleFullScreen = useCallback(
    (forceNext?: boolean) => {
      commitEditorHtml(false);
      lastLoadedPageKeyRef.current = '';
      setOpenPopover(null);
      setIsFullScreen((prev) => (typeof forceNext === 'boolean' ? forceNext : !prev));
    },
    [commitEditorHtml]
  );

  // MS Word-style Format Painter / Format Brush (single click = 1×, double click = 🔒 locked)
  const captureCurrentFormatForBrush = useCallback((): boolean => {
    if (selectedFloatingElement) {
      const boxStyle: Partial<PrintFloatingElement> = {
        fillColor: selectedFloatingElement.fillColor,
        strokeColor: selectedFloatingElement.strokeColor,
        strokeWidthPt: selectedFloatingElement.strokeWidthPt,
        strokeStyle: selectedFloatingElement.strokeStyle,
        borderRadiusMm: selectedFloatingElement.borderRadiusMm,
        paddingMm: selectedFloatingElement.paddingMm,
        shadow: selectedFloatingElement.shadow,
        fontFamily: selectedFloatingElement.fontFamily,
        fontSizePt: selectedFloatingElement.fontSizePt,
        textColor: selectedFloatingElement.textColor,
        textAlign: selectedFloatingElement.textAlign,
        calloutAccent: selectedFloatingElement.calloutAccent,
      };
      setFormatBrushFloatingStyle(boxStyle);
      setFormatBrushStyle(null);
      return true;
    }

    const captured = captureFormatBrushFromSelection(editorRef.current, getPreferredSavedRange());
    if (captured) {
      setFormatBrushStyle(captured);
      setFormatBrushFloatingStyle(null);
      return true;
    }
    showQuickToast('សូមដាក់ Cursor លើអក្សរ ឬជ្រើសប្រអប់ដែលចង់ចម្លងទម្រង់ជាមុនសិន!', 2400);
    return false;
  }, [getPreferredSavedRange, selectedFloatingElement, showQuickToast]);

  const handleFormatBrushClick = useCallback(() => {
    const now = Date.now();
    const isRapidSecondClick = now - lastBrushClickAtRef.current < 380;
    lastBrushClickAtRef.current = now;

    // Rapid second click on Format Brush upgrades immediately to MS Word Locked mode
    if (isRapidSecondClick && formatBrushMode === 'once') {
      setFormatBrushMode('locked');
      showQuickToast('បានចាក់សោជក់ទម្រង់ 🔒 — អូសជ្រើស ឬចុចលើអក្សរច្រើនកន្លែងបានជាប់ (ចុច Esc ដើម្បីបិទ)', 3000);
      return;
    }

    if (formatBrushMode !== 'off') {
      setFormatBrushMode('off');
      return;
    }

    if (captureCurrentFormatForBrush()) {
      setFormatBrushMode('once');
    }
  }, [captureCurrentFormatForBrush, formatBrushMode, showQuickToast]);

  const handleFormatBrushDoubleClick = useCallback(() => {
    if (formatBrushMode === 'locked') {
      setFormatBrushMode('off');
      return;
    }
    if (formatBrushStyle || formatBrushFloatingStyle || captureCurrentFormatForBrush()) {
      setFormatBrushMode('locked');
      showQuickToast('បានចាក់សោជក់ទម្រង់ 🔒 — អាចលាបទម្រង់ច្រើនដង និងឆ្លងទំព័របាន (ចុច Esc ដើម្បីបិទ)', 3000);
    }
  }, [captureCurrentFormatForBrush, formatBrushFloatingStyle, formatBrushMode, formatBrushStyle, showQuickToast]);

  const handleApplyFormatBrushToEditor = useCallback(() => {
    if (formatBrushMode === 'off' || !formatBrushStyle || !editorRef.current) {
      syncSelectionContext();
      return;
    }
    const applied = applyFormatBrushToSelection(editorRef.current, null, formatBrushStyle);
    if (applied && !applied.collapsed) {
      rememberRange(applied, false);
      commitEditorHtml(true);
      syncSelectionContext();
      if (formatBrushMode === 'once') {
        setFormatBrushMode('off');
      }
    } else {
      syncSelectionContext();
    }
  }, [commitEditorHtml, formatBrushMode, formatBrushStyle, rememberRange, syncSelectionContext]);

  const handleSelectFloatingElement = useCallback(
    (id: string | null) => {
      if (id && formatBrushMode !== 'off' && formatBrushFloatingStyle) {
        handleUpdateFloatingElement(id, formatBrushFloatingStyle);
        setSelectedFloatingId(id);
        if (formatBrushMode === 'once') {
          setFormatBrushMode('off');
        }
        showQuickToast('បានអនុវត្តទម្រង់ជក់លើប្រអប់នេះរួចរាល់!', 2000);
        return;
      }
      setSelectedFloatingId(id);
    },
    [formatBrushFloatingStyle, formatBrushMode, handleUpdateFloatingElement, showQuickToast]
  );

  // Global keyboard shortcuts: Escape (Popover -> Brush -> Selection -> Full-Screen), Floating Ctrl+C/X/V & Delete
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onGlobalKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (openPopover) {
          setOpenPopover(null);
          return;
        }
        if (formatBrushMode !== 'off') {
          setFormatBrushMode('off');
          return;
        }
        if (selectedFloatingId) {
          setSelectedFloatingId(null);
          return;
        }
        if (isFullScreen) {
          handleToggleFullScreen(false);
          return;
        }
      }

      const activeEl = document.activeElement as HTMLElement | null;
      const isFormField = Boolean(
        activeEl && ['INPUT', 'TEXTAREA', 'SELECT'].includes(activeEl.tagName)
      );
      const isInsideMainEditor = Boolean(
        editorRef.current && (activeEl === editorRef.current || editorRef.current.contains(activeEl))
      );
      const isInsideFloatingEditable = Boolean(
        activeEl?.isContentEditable && !isInsideMainEditor
      );
      const sel = window.getSelection();
      const hasTextSelection = Boolean(sel && !sel.isCollapsed && sel.toString().length > 0);
      const mod = e.ctrlKey || e.metaKey;

      if (mod && !e.altKey) {
        const key = e.key.toLowerCase();
        if (
          key === 'c' &&
          selectedFloatingElement &&
          !isFormField &&
          !isInsideFloatingEditable &&
          !hasTextSelection
        ) {
          e.preventDefault();
          handleCopyFloatingElement(selectedFloatingElement);
          return;
        }
        if (
          key === 'x' &&
          selectedFloatingElement &&
          !isFormField &&
          !isInsideFloatingEditable &&
          !hasTextSelection
        ) {
          e.preventDefault();
          handleCutFloatingElement(selectedFloatingElement);
          return;
        }
        if (
          key === 'v' &&
          copiedFloatingElement &&
          !isFormField &&
          !isInsideFloatingEditable &&
          !isInsideMainEditor
        ) {
          e.preventDefault();
          handlePasteFloatingElement();
          return;
        }
      }

      if (
        (e.key === 'Delete' || e.key === 'Backspace') &&
        selectedFloatingElement &&
        !isFormField &&
        !isInsideFloatingEditable &&
        !isInsideMainEditor
      ) {
        e.preventDefault();
        handleDeleteFloatingElement(selectedFloatingElement.id);
      }
    };

    window.addEventListener('keydown', onGlobalKeyDown);
    return () => window.removeEventListener('keydown', onGlobalKeyDown);
  }, [
    copiedFloatingElement,
    formatBrushMode,
    handleCopyFloatingElement,
    handleCutFloatingElement,
    handleDeleteFloatingElement,
    handlePasteFloatingElement,
    handleToggleFullScreen,
    isFullScreen,
    openPopover,
    selectedFloatingElement,
    selectedFloatingId,
  ]);

  const handleUploadImageFromFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (e.target) e.target.value = '';
    if (!file || !editorRef.current) return;

    try {
      setIsUploadingImage(true);
      const url = await uploadImageFile(file, postCode);
      if (imageInsertAsFloating) {
        handleAddFloatingElement('image', { imageUrl: url });
      } else {
        const imgHtml = `<img src="${url}" alt="${file.name.replace(/"/g, '')}" style="width: 55%; display: block; margin: 6pt auto; max-width: 100%; height: auto;" />`;
        handleInsertSnippet(imgHtml, true);
      }
    } catch (err) {
      console.error('Upload print image failed:', err);
      alert('បរាជ័យក្នុងការបញ្ចូលរូបភាព។ សូមពិនិត្យអ៊ីនធឺណិត ឬប្រើ URL រូបភាព។');
    } finally {
      setIsUploadingImage(false);
    }
  };

  const handleInsertImageByUrl = () => {
    const trimmed = imageUrlInput.trim();
    if (!trimmed) return;
    if (imageInsertAsFloating) {
      handleAddFloatingElement('image', { imageUrl: trimmed });
    } else {
      const imgHtml = `<img src="${trimmed.replace(/"/g, '&quot;')}" alt="Image" style="width: 55%; display: block; margin: 6pt auto; max-width: 100%; height: auto;" />`;
      handleInsertSnippet(imgHtml, true);
    }
    setImageUrlInput('');
  };

  const handleConvertInlineImageToFloating = () => {
    const img = selectedImgRef.current;
    if (!img || !img.src) return;
    const src = img.src;
    img.remove();
    selectedImgRef.current = null;
    setSelectedImageInfo(null);
    commitEditorHtml(true);
    handleAddFloatingElement('image', { imageUrl: src });
  };

  // Page management handlers
  const handleAddPage = (template: PrintTemplateId, initialHtml?: string, customTitle?: string) => {
    const nextIdx = pages.length + 1;
    const created = createDefaultPrintPage(template, nextIdx, initialHtml);
    if (customTitle) created.title = customTitle;
    const nextPages = [...pages, created];
    onChange(nextPages);
    setActivePageId(created.id);
    setOpenPopover(null);
  };

  const handleAddNestedContinuationPage = (parentPage: LessonPrintPage) => {
    const rootId = parentPage.parentPageId || parentPage.id;
    const rootPage = pages.find((p) => p.id === rootId) || parentPage;
    const existingChildren = pages.filter((p) => p.parentPageId === rootId);
    const nextContIdx = existingChildren.length + 2;
    const created = createContinuationPrintPage(rootPage, rootId, nextContIdx);
    // Insert right after the last page in this nested link group
    let insertIdx = pages.findIndex((p) => p.id === rootId);
    for (let i = insertIdx + 1; i < pages.length; i++) {
      if (pages[i].parentPageId === rootId) insertIdx = i;
      else break;
    }
    const nextPages = [...pages];
    nextPages.splice(insertIdx + 1, 0, created);
    onChange(nextPages);
    setActivePageId(created.id);
  };

  const handleDuplicatePage = (page: LessonPrintPage) => {
    const copy: LessonPrintPage = {
      ...page,
      id: generatePrintPageId(),
      parentPageId: undefined,
      continuationIndex: undefined,
      title: `${page.title} (ចម្លង)`,
      updatedAt: Date.now(),
    };
    const idx = pages.findIndex((p) => p.id === page.id);
    const nextPages = [...pages];
    nextPages.splice(idx + 1, 0, copy);
    onChange(nextPages);
    setActivePageId(copy.id);
  };

  const handleMovePage = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= pages.length) return;
    const nextPages = [...pages];
    const [moved] = nextPages.splice(idx, 1);
    nextPages.splice(target, 0, moved);
    onChange(nextPages);
  };

  const handleDeletePage = (id: string) => {
    // If deleting a root page that has nested children, promote the first child cleanly
    const children = pages.filter((p) => p.parentPageId === id);
    const nextPages = pages
      .filter((p) => p.id !== id)
      .map((p) => {
        if (p.parentPageId !== id) return p;
        if (children[0] && p.id === children[0].id) {
          return { ...p, parentPageId: undefined, continuationIndex: undefined };
        }
        return { ...p, parentPageId: children[0]?.id };
      });
    onChange(nextPages);
    if (activePageId === id) {
      setActivePageId(nextPages[0]?.id || '');
    }
  };

  const handleTemplateSwitch = (nextTemplate: PrintTemplateId) => {
    if (!activePage) return;
    const meta = PRINT_TEMPLATE_MAP[nextTemplate];
    const rootId = activePage.parentPageId || activePage.id;
    const patch: Partial<LessonPrintPage> = {
      template: nextTemplate,
      marginTopMm: meta.defaultMarginMm,
      marginRightMm: meta.defaultMarginMm,
      marginBottomMm: meta.defaultMarginMm,
      marginLeftMm: meta.defaultMarginMm,
      fontSizePt: meta.defaultFontSizePt,
    };
    // Sync template & dimensions across the entire nested linked page group
    onChange(
      pagesRef.current.map((p) =>
        p.id === rootId || p.parentPageId === rootId
          ? { ...p, ...patch, updatedAt: Date.now() }
          : p
      )
    );
    setActiveFontSizePt(meta.defaultFontSizePt);
    if (activePage.autoFlow !== false) {
      scheduleOverflowCheck(300);
    }
  };

  const handleOrientationSwitch = (nextOrientation: PrintOrientation) => {
    if (!activePage) return;
    const rootId = activePage.parentPageId || activePage.id;
    onChange(
      pagesRef.current.map((p) =>
        p.id === rootId || p.parentPageId === rootId
          ? { ...p, orientation: nextOrientation, updatedAt: Date.now() }
          : p
      )
    );
    if (activePage.autoFlow !== false) {
      scheduleOverflowCheck(300);
    }
  };

  const handleQuickSaveClick = async () => {
    if (!onQuickSave) return;
    const latestHtml = editorRef.current ? stripEditorMarkers(editorRef.current.innerHTML) : null;
    const latestPages =
      activePage && latestHtml !== null
        ? pagesRef.current.map((p) =>
            p.id === activePage.id ? { ...p, html: latestHtml, updatedAt: Date.now() } : p
          )
        : pagesRef.current;
    if (activePage && latestHtml !== null && latestHtml !== activePage.html) {
      onChange(latestPages);
    }
    try {
      setQuickSaveState('saving');
      await onQuickSave(latestPages);
      setQuickSaveState('saved');
      window.setTimeout(() => setQuickSaveState('idle'), 2200);
    } catch (err) {
      console.error('Quick save print pages failed:', err);
      setQuickSaveState('error');
      window.setTimeout(() => setQuickSaveState('idle'), 3000);
    }
  };

  // Run table operation cleanly
  const runTableAction = (fn: (ctx: ActiveTableContext) => void) => {
    const ctx =
      activeTableCtxRef.current ||
      getActiveTableContext(editorRef.current, getPreferredSavedRange());
    if (!ctx) return;
    fn(ctx);
    syncSelectionContext();
    commitEditorHtml(true);
  };

  // Run image operation cleanly
  const runImageAction = (fn: (img: HTMLImageElement) => void) => {
    const img = selectedImgRef.current;
    if (!img) return;
    fn(img);
    const pctMatch = img.style.width?.match(/^(\d+(?:\.\d+)?)%$/);
    setSelectedImageInfo({
      widthPct: pctMatch ? Math.round(Number(pctMatch[1])) : selectedImageInfo?.widthPct || 50,
      bordered: Boolean(img.style.border && img.style.border !== 'none'),
    });
    commitEditorHtml(true);
  };

  // Empty state: Invite teacher/admin to pick a paper template right away!
  if (pages.length === 0 || !activePage) {
    return (
      <div
        style={{
          border: '1px solid var(--border-color)',
          borderRadius: '14px',
          background: 'linear-gradient(180deg, #f8fafc 0%, #f1f5f9 100%)',
          padding: '2rem 1.5rem',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: '1.25rem',
          color: '#0f172a',
        }}
      >
        <div
          style={{
            width: '54px',
            height: '54px',
            borderRadius: '14px',
            background: '#e0e7ff',
            color: '#4338ca',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <AppIcon name="printer" size={28} />
        </div>
        <div style={{ textAlign: 'center', maxWidth: '580px' }}>
          <h3 style={{ margin: '0 0 0.4rem 0', fontSize: '1.15rem', color: '#0f172a' }}>
            បង្កើតខ្លឹមសារសម្រាប់ Print (បែប Google Docs)
          </h3>
          <p style={{ margin: 0, fontSize: '0.88rem', color: '#475569', lineHeight: 1.6 }}>
            ជ្រើសទំហំក្រដាសខាងក្រោមដើម្បីចាប់ផ្តើមសរសេរ។ អាចបង្កើតបានច្រើនទំព័រក្នុងផុសតែមួយ រក្សាទុកក្នុងប្រព័ន្ធ
            និងតម្រៀបព្រីនលើក្រដាស A4 ឬទាញយកជា PDF / រូបភាពបានភ្លាម។
          </p>
        </div>

        {/* 4 Paper Size Templates */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
            gap: '0.85rem',
            width: '100%',
            maxWidth: '860px',
          }}
        >
          {PRINT_TEMPLATE_LIST.map((tpl) => (
            <button
              key={tpl.id}
              type="button"
              onClick={() => handleAddPage(tpl.id)}
              style={{
                background: '#ffffff',
                border: '1.5px solid #cbd5e1',
                borderRadius: '12px',
                padding: '1rem',
                textAlign: 'left',
                cursor: 'pointer',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.4rem',
                transition: 'border-color 0.15s, box-shadow 0.15s, transform 0.15s',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.borderColor = '#4f46e5';
                e.currentTarget.style.boxShadow = '0 8px 20px rgba(79, 70, 229, 0.12)';
                e.currentTarget.style.transform = 'translateY(-2px)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.borderColor = '#cbd5e1';
                e.currentTarget.style.boxShadow = 'none';
                e.currentTarget.style.transform = 'none';
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontWeight: 800, fontSize: '1rem', color: '#1e293b' }}>
                  {tpl.shortLabel}
                </span>
                <span
                  style={{
                    fontSize: '0.7rem',
                    fontWeight: 700,
                    padding: '0.16rem 0.45rem',
                    borderRadius: '999px',
                    background: '#eef2ff',
                    color: '#4338ca',
                  }}
                >
                  {tpl.badgeText}
                </span>
              </div>
              <div style={{ fontSize: '0.76rem', fontWeight: 600, color: '#64748b' }}>
                {tpl.baseWidthCm}cm × {tpl.baseHeightCm}cm
              </div>
              <div style={{ fontSize: '0.76rem', color: '#475569', lineHeight: 1.4 }}>
                {tpl.descriptionKh}
              </div>
            </button>
          ))}
        </div>

        {/* Starter Quick Layouts */}
        <div style={{ width: '100%', maxWidth: '860px', marginTop: '0.25rem' }}>
          <div style={{ fontSize: '0.8rem', fontWeight: 700, color: '#475569', marginBottom: '0.5rem' }}>
            ឬចាប់ផ្តើមពីគម្រូស្រាប់ (Starter Templates)៖
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
            {STARTER_TEMPLATES.map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => handleAddPage(st.template, st.html, st.label)}
                style={{
                  padding: '0.45rem 0.8rem',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  background: '#ffffff',
                  color: '#1e293b',
                  fontSize: '0.8rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.35rem',
                }}
              >
                <AppIcon name="file-text" size={14} style={{ color: '#4f46e5' }} />
                {st.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // Active page dimensions & scale calculation
  const dims = getPageDimensions(activePage.template, activePage.orientation);
  const tilingSpec = getA4TilingSpec(activePage.template, activePage.orientation);
  const effectiveZoom =
    zoomMode === 'auto'
      ? Math.min(1, Math.max(0.32, canvasContainerWidth / dims.widthPx))
      : zoomMode;

  const { outerFrameStyle, hasDoubleInner, innerBorderStyle } = getPageInnerBorderProps(activePage);
  const hasFrame = activePage.borderStyle !== 'none';
  const frameOuterGapMm = hasFrame
    ? activePage.template === 'a4'
      ? 6
      : activePage.template === 'a5'
      ? 4.5
      : 3
    : 0;
  const innerPadTop = Math.max(2, activePage.marginTopMm - frameOuterGapMm);
  const innerPadRight = Math.max(2, activePage.marginRightMm - frameOuterGapMm);
  const innerPadBottom = Math.max(2, activePage.marginBottomMm - frameOuterGapMm);
  const innerPadLeft = Math.max(2, activePage.marginLeftMm - frameOuterGapMm);
  const columnsStyle = getPageContentColumnsStyle(activePage);

  const historyEntry = historyRef.current[activePage.id];
  const canUndo = Boolean(historyEntry && historyEntry.index > 0);
  const canRedo = Boolean(historyEntry && historyEntry.index < historyEntry.stack.length - 1);

  const paperEditableBody = (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        flex: 1,
        minHeight: 0,
        width: '100%',
        height: '100%',
        paddingTop: `${innerPadTop}mm`,
        paddingRight: `${innerPadRight}mm`,
        paddingBottom: `${innerPadBottom}mm`,
        paddingLeft: `${innerPadLeft}mm`,
        overflow: 'hidden',
      }}
    >
      {activePage.showHeader && activePage.headerText ? (
        <div
          style={{
            fontSize: '0.78em',
            color: '#64748b',
            borderBottom: '0.5pt solid #cbd5e1',
            paddingBottom: '1.5mm',
            marginBottom: '2.5mm',
            flexShrink: 0,
          }}
        >
          {activePage.headerText}
        </div>
      ) : null}

      <div
        style={{
          flex: 1,
          minHeight: 0,
          width: '100%',
          position: 'relative',
          overflow: 'hidden',
        }}
      >
        <div
          ref={editorRef}
          contentEditable
          suppressContentEditableWarning
          className="bsis-print-doc-content"
          data-page-columns={activePage.pageColumns || 1}
          onInput={handleEditorInput}
          onKeyUp={syncSelectionContext}
          onMouseUp={handleApplyFormatBrushToEditor}
          onTouchEnd={handleApplyFormatBrushToEditor}
          onClick={(e) => {
            setSelectedFloatingId(null);
            handleEditorClick(e);
          }}
          onKeyDown={handleEditorKeyDown}
          onPaste={handleEditorPaste}
          style={{
            position: 'absolute',
            top: 0,
            right: 0,
            bottom: 0,
            left: 0,
            width: '100%',
            height: '100%',
            cursor: formatBrushMode !== 'off' && formatBrushStyle ? 'cell' : 'text',
            overflowY: activePage.autoFlow !== false || activePage.pageColumns > 1 ? 'hidden' : 'auto',
            overflowX: activePage.autoFlow === false && activePage.pageColumns > 1 ? 'auto' : 'hidden',
            ...columnsStyle,
          }}
        />
      </div>

      {activePage.showFooter && activePage.footerText ? (
        <div
          style={{
            fontSize: '0.76em',
            color: '#64748b',
            borderTop: '0.5pt solid #cbd5e1',
            paddingTop: '1.5mm',
            marginTop: '2.5mm',
            flexShrink: 0,
            textAlign: 'center',
          }}
        >
          {activePage.footerText}
        </div>
      ) : null}
    </div>
  );

  const editorShell = (
    <div
      className="bsis-print-doc-editor"
      style={
        isFullScreen
          ? {
              position: 'fixed',
              inset: 0,
              zIndex: 9500,
              width: '100vw',
              height: '100dvh',
              display: 'flex',
              flexDirection: 'column',
              border: 'none',
              borderRadius: 0,
              overflow: 'hidden',
              background: '#f8fafc',
              color: '#0f172a',
            }
          : {
              display: 'flex',
              flexDirection: 'column',
              border: '1px solid #cbd5e1',
              borderRadius: '12px',
              overflow: 'visible',
              background: '#f8fafc',
              color: '#0f172a',
              minHeight: '640px',
            }
      }
    >
      <style dangerouslySetInnerHTML={{ __html: PRINT_DOC_CONTENT_CSS }} />

      {/* Hidden File Input for Image Upload */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        style={{ display: 'none' }}
        onChange={handleUploadImageFromFile}
      />

      {/* GOOGLE DOCS-STYLE COLLAPSIBLE MULTI-ROW TOOLBAR */}
      <div
        ref={toolbarWrapRef}
        onMouseDown={(e) => {
          const tag = (e.target as HTMLElement | null)?.tagName;
          if (tag !== 'SELECT' && tag !== 'INPUT' && tag !== 'OPTION' && tag !== 'TEXTAREA') {
            e.preventDefault();
          }
        }}
        style={{
          background: '#f1f5f9',
          borderBottom: '1px solid #cbd5e1',
          borderRadius: isFullScreen ? 0 : '12px 12px 0 0',
          padding: isCompactViewport ? '0.4rem 0.45rem' : '0.45rem 0.65rem',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.35rem',
          position: 'relative',
          zIndex: 40,
          flexShrink: 0,
        }}
      >
        {/* COMPACT PANEL TOGGLE STRIP (Hide/Show any option row to maximize mobile screen) */}
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: '0.3rem',
            paddingBottom: showTextRow || showFormatRow || showPageSetupRow ? '0.32rem' : 0,
            borderBottom: showTextRow || showFormatRow || showPageSetupRow ? '1px solid #e2e8f0' : 'none',
          }}
        >
          {selectedTextPreview && (
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.28rem',
                height: '28px',
                padding: '0 0.45rem',
                borderRadius: '6px',
                background: '#eef2ff',
                border: '1px solid #818cf8',
                color: '#3730a3',
                fontSize: '0.73rem',
                fontWeight: 700,
                maxWidth: '210px',
              }}
              title="អក្សរដែលបានជ្រើសត្រូវបានរក្សាទុក — អាចចុច Format ភ្លាមបាន"
            >
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                បានជ្រើស៖ «{selectedTextPreview}»
              </span>
              <button
                type="button"
                onClick={clearRememberedSelection}
                style={{
                  border: 'none',
                  background: 'transparent',
                  color: '#4338ca',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  padding: '0 2px',
                  flexShrink: 0,
                }}
                title="បោះបង់ការជ្រើសអក្សរ"
                aria-label="បោះបង់ការជ្រើសអក្សរ"
              >
                <AppIcon name="x" size={12} />
              </button>
            </span>
          )}
          <button
            type="button"
            onClick={() => setShowPagesPanel((v) => !v)}
            style={showPagesPanel ? btnActive : { ...btnBase, background: '#ffffff', border: '1px solid #cbd5e1' }}
            title="បង្ហាញ ឬលាក់បញ្ជីទំព័រ Print"
          >
            <AppIcon name="layers" size={13} />
            <span>
              ទំព័រ ({pages.findIndex((p) => p.id === activePage.id) + 1}/{pages.length})
            </span>
          </button>

          <button
            type="button"
            onClick={() => setShowTextRow((v) => !v)}
            style={showTextRow ? btnActive : { ...btnBase, background: '#ffffff', border: '1px solid #cbd5e1' }}
            title="បង្ហាញ ឬលាក់ឧបករណ៍ពុម្ពអក្សរ និងពណ៌"
          >
            <span>អក្សរ & ពណ៌</span>
          </button>

          <button
            type="button"
            onClick={() => setShowFormatRow((v) => !v)}
            style={showFormatRow ? btnActive : { ...btnBase, background: '#ffffff', border: '1px solid #cbd5e1' }}
            title="បង្ហាញ ឬលាក់តារាង ជួរឈរ រូបភាព និងគម្លាត"
          >
            <span>តារាង / រូប / គម្លាត</span>
          </button>

          <button
            type="button"
            onClick={() => setShowPageSetupRow((v) => !v)}
            style={showPageSetupRow ? btnActive : { ...btnBase, background: '#ffffff', border: '1px solid #cbd5e1' }}
            title="បង្ហាញ ឬលាក់ការកំណត់ក្រដាស A4/A5/A6/10.5×9.9"
          >
            <span>
              ក្រដាស: {PRINT_TEMPLATE_MAP[activePage.template]?.shortLabel || 'A4'}
            </span>
          </button>

          {/* Right side quick actions: Paste Copied Element, Full-Screen, Print Preview & Quick Save */}
          <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: '0.3rem', flexWrap: 'wrap' }}>
            {copiedFloatingElement && (
              <div
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  borderRadius: '6px',
                  overflow: 'hidden',
                  border: '1px solid #6ee7b7',
                  background: '#ecfdf5',
                }}
              >
                <button
                  type="button"
                  onClick={() => handlePasteFloatingElement()}
                  style={{
                    ...btnBase,
                    borderRadius: 0,
                    background: 'transparent',
                    color: '#047857',
                    height: '26px',
                    padding: '0 0.5rem',
                    fontWeight: 700,
                  }}
                  title="បិទភ្ជាប់ប្រអប់/រូបភាពដែលបានចម្លងចូលទំព័រនេះ (Ctrl+V)"
                >
                  <AppIcon name="clipboard-check" size={13} />
                  <span>
                    Paste {copiedFloatingElement.kind === 'image' ? 'រូបភាព' : 'ប្រអប់'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setCopiedFloatingElement(null)}
                  style={{
                    border: 'none',
                    borderLeft: '1px solid #a7f3d0',
                    background: 'transparent',
                    color: '#047857',
                    height: '26px',
                    padding: '0 0.3rem',
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                  }}
                  title="សម្អាតប្រអប់ដែលបានចម្លង"
                  aria-label="សម្អាតប្រអប់ដែលបានចម្លង"
                >
                  <AppIcon name="x" size={12} />
                </button>
              </div>
            )}
            <button
              type="button"
              onClick={() => handleToggleFullScreen()}
              style={{
                ...btnBase,
                background: isFullScreen ? '#e0e7ff' : '#ffffff',
                border: isFullScreen ? '1.5px solid #4f46e5' : '1px solid #cbd5e1',
                color: isFullScreen ? '#3730a3' : '#0f172a',
                padding: '0 0.55rem',
                height: '28px',
                fontWeight: 700,
              }}
              title={
                isFullScreen
                  ? 'ចេញពីផ្ទាំងពេញអេក្រង់ (Esc)'
                  : 'ពង្រីកផ្ទាំងកែសម្រួលពេញអេក្រង់ ងាយស្រួលមើល'
              }
            >
              {isFullScreen ? (
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M8 3v3a2 2 0 0 1-2 2H3" />
                  <path d="M21 8h-3a2 2 0 0 1-2-2V3" />
                  <path d="M3 16h3a2 2 0 0 1 2 2v3" />
                  <path d="M16 21v-3a2 2 0 0 1 2-2h3" />
                </svg>
              ) : (
                <AppIcon name="maximize" size={13} />
              )}
              <span>{isFullScreen ? 'បង្រួមវិញ' : 'ពេញអេក្រង់'}</span>
            </button>
            {onOpenPrintPreview && (
              <button
                type="button"
                onClick={() => {
                  commitEditorHtml(false);
                  onOpenPrintPreview();
                }}
                style={{
                  ...btnBase,
                  background: '#4f46e5',
                  color: '#ffffff',
                  padding: '0 0.6rem',
                  height: '28px',
                }}
                title="មើលការតម្រៀបលើក្រដាស A4 និងព្រីន / Download PDF & រូបភាព"
              >
                <AppIcon name="printer" size={14} />
                <span>ព្រីន ({pages.length})</span>
              </button>
            )}
            {onQuickSave && (
              <button
                type="button"
                onClick={handleQuickSaveClick}
                disabled={quickSaveState === 'saving'}
                style={{
                  ...btnBase,
                  background:
                    quickSaveState === 'saved'
                      ? '#10b981'
                      : quickSaveState === 'error'
                      ? '#ef4444'
                      : '#0f172a',
                  color: '#ffffff',
                  padding: '0 0.6rem',
                  height: '28px',
                }}
                title="រក្សាទុកទំព័រ Print ទាំងអស់ចូល Database ភ្លាម"
              >
                <AppIcon name="check" size={14} />
                <span>
                  {quickSaveState === 'saving'
                    ? 'កំពុងរក្សាទុក...'
                    : quickSaveState === 'saved'
                    ? 'បានរក្សាទុក!'
                    : quickSaveState === 'error'
                    ? 'បរាជ័យ'
                    : 'រក្សាទុក Print'}
                </span>
              </button>
            )}
          </div>
        </div>

        {/* ROW 1: History, Headings, Font, Font Size, Inline Formatting, Colors */}
        {showTextRow && (
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.2rem' }}>
          {/* Undo / Redo */}
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={handleUndo}
            disabled={!canUndo}
            style={{ ...btnBase, opacity: canUndo ? 1 : 0.4 }}
            title="ត្រឡប់ក្រោយ (Ctrl+Z)"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
              <path d="M3 7v6h6" />
              <path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13" />
            </svg>
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={handleRedo}
            disabled={!canRedo}
            style={{ ...btnBase, opacity: canRedo ? 1 : 0.4 }}
            title="ធ្វើម្តងទៀត (Ctrl+Y)"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
              <path d="M21 7v6h-6" />
              <path d="M3 17a9 9 0 0 1 9-9 9 9 0 0 1 6 2.3L21 13" />
            </svg>
          </button>

          {/* MS Word Format Painter / Format Brush (1× click = single use, Double-click = Locked) */}
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={handleFormatBrushClick}
            onDoubleClick={handleFormatBrushDoubleClick}
            style={{
              ...btnBase,
              padding: '0 0.48rem',
              background:
                formatBrushMode === 'locked'
                  ? '#4f46e5'
                  : formatBrushMode === 'once'
                  ? '#fef3c7'
                  : '#ffffff',
              color:
                formatBrushMode === 'locked'
                  ? '#ffffff'
                  : formatBrushMode === 'once'
                  ? '#92400e'
                  : '#1e293b',
              border:
                formatBrushMode === 'locked'
                  ? '1.5px solid #3730a3'
                  : formatBrushMode === 'once'
                  ? '1.5px solid #f59e0b'
                  : '1px solid #cbd5e1',
              fontWeight: formatBrushMode !== 'off' ? 800 : 600,
              boxShadow:
                formatBrushMode === 'locked'
                  ? '0 0 0 2px rgba(79, 70, 229, 0.22)'
                  : 'none',
            }}
            title="ជក់ចម្លងទម្រង់ (Format Brush) — ចុច ១ដង: លាបម្តង · ចុច ២ដងជាប់គ្នា (Double-click): ចាក់សោលាបបានច្រើនដង"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="m14.622 17.897-10.68-2.913" />
              <path d="M18.376 2.622a1 1 0 1 1 3.002 3.002L17.36 9.643a.5.5 0 0 0 0 .707l.944.944a2.41 2.41 0 0 1 0 3.408l-.944.944a.5.5 0 0 1-.707 0L8.354 7.348a.5.5 0 0 1 0-.707l.944-.944a2.41 2.41 0 0 1 3.408 0l.944.944a.5.5 0 0 0 .707 0z" />
              <path d="M9 8c-1.804 2.71-3.97 3.46-6.583 3.948a.507.507 0 0 0-.302.819l7.32 8.883a1 1 0 0 0 1.185.204C12.735 20.405 16 16.792 16 15" />
            </svg>
            <span>ជក់ទម្រង់</span>
            {formatBrushMode === 'locked' && <AppIcon name="lock" size={11} />}
          </button>

          <div style={sepStyle} />

          {/* Block Style / Heading */}
          <select
            aria-label="រចនាប័ទ្មអត្ថបទ"
            defaultValue="p"
            onChange={(e) => {
              const val = e.target.value as any;
              if (editorRef.current) {
                const nextRange = applyHeadingFormat(editorRef.current, getPreferredSavedRange(), val);
                if (nextRange) rememberRange(nextRange, false);
                commitEditorHtml(true);
              }
              e.target.value = 'p';
            }}
            style={{
              height: '28px',
              borderRadius: '6px',
              border: '1px solid #cbd5e1',
              background: '#ffffff',
              color: '#0f172a',
              fontSize: '0.76rem',
              fontWeight: 600,
              padding: '0 0.4rem',
              cursor: 'pointer',
            }}
          >
            <option value="p">ធម្មតា (Normal)</option>
            <option value="title">ចំណងជើងធំ (Title)</option>
            <option value="subtitle">ចំណងជើងរង (Subtitle)</option>
            <option value="h1">Heading 1</option>
            <option value="h2">Heading 2</option>
            <option value="h3">Heading 3</option>
            <option value="h4">Heading 4</option>
            <option value="blockquote">ប្រអប់ដកស្រង់ (Quote)</option>
          </select>

          {/* Font Family */}
          <select
            aria-label="ពុម្ពអក្សរ"
            value={activeFontFamily}
            onChange={(e) => {
              const val = e.target.value;
              if (val === '__custom__') {
                const name = window.prompt('វាយឈ្មោះពុម្ពអក្សរក្នុងកុំព្យូទ័រ (ឧ. Khmer OS Muol Light ឬ Tacteing):', customFontInput);
                if (name && name.trim()) {
                  const cssVal = formatLocalFontFamilyCss(name.trim());
                  setCustomFontInput(name.trim());
                  setActiveFontFamily(cssVal);
                  const r = getPreferredSavedRange();
                  if (r && !r.collapsed) {
                    handleApplyInlineStyle({ fontFamily: cssVal });
                  } else {
                    updateActivePage({ fontFamily: cssVal });
                  }
                }
                return;
              }
              setActiveFontFamily(val);
              const r = getPreferredSavedRange();
              if (r && !r.collapsed) {
                handleApplyInlineStyle({ fontFamily: val });
              } else {
                updateActivePage({ fontFamily: val });
              }
            }}
            style={{
              height: '28px',
              maxWidth: '175px',
              borderRadius: '6px',
              border: '1px solid #cbd5e1',
              background: '#ffffff',
              color: '#0f172a',
              fontSize: '0.76rem',
              fontWeight: 600,
              padding: '0 0.4rem',
              cursor: 'pointer',
            }}
            title="ប្តូរពុម្ពអក្សរ (បើបានជ្រើសអក្សរនឹងប្តូរតែផ្នែកនោះ បើមិនជ្រើសនឹងប្តូរទំព័រទាំងមូល)"
          >
            <optgroup label="ពុម្ពអក្សរខ្មែរ (Web)">
              {BUILTIN_RICH_FONT_CHOICES.filter((f) => f.group === 'khmer_web').map((f) => (
                <option key={f.value} value={f.value}>{f.label}</option>
              ))}
            </optgroup>
            <optgroup label="ពុម្ពអក្សរខ្មែរក្នុងម៉ាស៊ីន (PC)">
              {BUILTIN_RICH_FONT_CHOICES.filter((f) => f.group === 'khmer_pc').map((f) => (
                <option key={f.value} value={f.value}>{f.label}</option>
              ))}
            </optgroup>
            <optgroup label="English Fonts (Web)">
              {BUILTIN_RICH_FONT_CHOICES.filter((f) => f.group === 'english_web').map((f) => (
                <option key={f.value} value={f.value}>{f.label}</option>
              ))}
            </optgroup>
            <optgroup label="English Fonts (PC)">
              {BUILTIN_RICH_FONT_CHOICES.filter((f) => f.group === 'english_pc').map((f) => (
                <option key={f.value} value={f.value}>{f.label}</option>
              ))}
            </optgroup>
            <option value="__custom__">+ បញ្ចូលឈ្មោះ Font ផ្ទាល់ខ្លួន...</option>
          </select>

          {/* Font Size Stepper + Dropdown */}
          <div style={{ position: 'relative', display: 'inline-flex', alignItems: 'center' }}>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                const next = Math.max(6, Number((activeFontSizePt - 1).toFixed(1)));
                setActiveFontSizePt(next);
                handleApplyInlineStyle({ fontSize: `${next}pt` });
              }}
              style={{
                ...fontStepperBtnBase,
                borderTop: '1px solid #cbd5e1',
                borderBottom: '1px solid #cbd5e1',
                borderLeft: '1px solid #cbd5e1',
                borderRight: 'none',
                borderRadius: '6px 0 0 6px',
                minWidth: '22px',
                padding: '0 4px',
              }}
              title="បន្ថយទំហំអក្សរ (-1pt)"
            >
              −
            </button>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setOpenPopover(openPopover === 'fontSize' ? null : 'fontSize')}
              style={{
                ...fontStepperBtnBase,
                borderTop: '1px solid #cbd5e1',
                borderBottom: '1px solid #cbd5e1',
                borderLeft: '1px solid #cbd5e1',
                borderRight: '1px solid #cbd5e1',
                borderRadius: 0,
                minWidth: '46px',
                padding: '0 4px',
              }}
              title="ជ្រើសទំហំអក្សរ (pt)"
            >
              {activeFontSizePt}pt
            </button>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                const next = Math.min(96, Number((activeFontSizePt + 1).toFixed(1)));
                setActiveFontSizePt(next);
                handleApplyInlineStyle({ fontSize: `${next}pt` });
              }}
              style={{
                ...fontStepperBtnBase,
                borderTop: '1px solid #cbd5e1',
                borderBottom: '1px solid #cbd5e1',
                borderRight: '1px solid #cbd5e1',
                borderLeft: 'none',
                borderRadius: '0 6px 6px 0',
                minWidth: '22px',
                padding: '0 4px',
              }}
              title="បង្កើនទំហំអក្សរ (+1pt)"
            >
              +
            </button>

            {openPopover === 'fontSize' && (
              <div style={{ ...popoverStyle, minWidth: '170px', maxHeight: '260px', overflowY: 'auto' }}>
                <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#475569', marginBottom: '0.35rem' }}>
                  ទំហំអក្សរ (pt)
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '0.25rem', marginBottom: '0.5rem' }}>
                  {DOC_FONT_SIZES_PT.map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        setActiveFontSizePt(sz);
                        handleApplyInlineStyle({ fontSize: `${sz}pt` }, true);
                      }}
                      style={{
                        padding: '0.25rem',
                        borderRadius: '5px',
                        border: activeFontSizePt === sz ? '1px solid #4f46e5' : '1px solid #e2e8f0',
                        background: activeFontSizePt === sz ? '#eef2ff' : '#ffffff',
                        fontSize: '0.74rem',
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      {sz}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    updateActivePage({ fontSizePt: activeFontSizePt });
                    setOpenPopover(null);
                  }}
                  style={{
                    width: '100%',
                    padding: '0.35rem',
                    borderRadius: '6px',
                    border: '1px solid #cbd5e1',
                    background: '#f8fafc',
                    fontSize: '0.72rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  កំណត់ {activeFontSizePt}pt ជាទំហំដើមទំព័រ
                </button>
              </div>
            )}
          </div>

          <div style={sepStyle} />

          {/* Bold, Italic, Underline, Strike, Sub, Super */}
          <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => handleToggleInlineFormat('bold')} style={{ ...btnBase, fontWeight: 900 }} title="ដិត (Ctrl+B)">B</button>
          <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => handleToggleInlineFormat('italic')} style={{ ...btnBase, fontStyle: 'italic', fontFamily: 'Georgia, serif' }} title="ទ្រេត (Ctrl+I)">I</button>
          <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => handleToggleInlineFormat('underline')} style={{ ...btnBase, textDecoration: 'underline' }} title="គូសបន្ទាត់ក្រោម (Ctrl+U)">U</button>
          <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => handleToggleInlineFormat('strikeThrough')} style={{ ...btnBase, textDecoration: 'line-through' }} title="គូសឆូតកណ្តាល">S</button>
          <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => handleToggleInlineFormat('subscript')} style={btnBase} title="សន្ទស្សន៍ក្រោម (Subscript)">X<sub>2</sub></button>
          <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => handleToggleInlineFormat('superscript')} style={btnBase} title="ស្វ័យគុណលើ (Superscript)">X<sup>2</sup></button>

          <div style={sepStyle} />

          {/* Text Color Popover */}
          <div style={{ position: 'relative' }}>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setOpenPopover(openPopover === 'textColor' ? null : 'textColor')}
              style={openPopover === 'textColor' ? btnActive : btnBase}
              title="ពណ៌អក្សរ (Text Color)"
            >
              <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', lineHeight: 1 }}>
                <span style={{ fontWeight: 800, fontSize: '0.82rem' }}>A</span>
                <span style={{ width: '14px', height: '3px', background: activeTextColor, borderRadius: '2px', marginTop: '1px' }} />
              </span>
            </button>
            {openPopover === 'textColor' && (
              <div style={popoverStyle}>
                <div style={{ fontSize: '0.74rem', fontWeight: 700, marginBottom: '0.4rem', color: '#334155' }}>
                  ពណ៌អក្សរ (Text Color)
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: '0.3rem', marginBottom: '0.5rem' }}>
                  {DOC_TEXT_COLORS.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        setActiveTextColor(hex);
                        handleApplyInlineStyle({ color: hex }, true);
                      }}
                      style={{
                        width: '26px',
                        height: '22px',
                        borderRadius: '4px',
                        border: hex === '#ffffff' ? '1px solid #cbd5e1' : '1px solid rgba(0,0,0,0.12)',
                        background: hex,
                        cursor: 'pointer',
                      }}
                      title={hex}
                    />
                  ))}
                </div>
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.75rem', fontWeight: 600 }}>
                  <span>ពណ៌ផ្សេងទៀត៖</span>
                  <input
                    type="color"
                    value={activeTextColor}
                    onChange={(e) => {
                      setActiveTextColor(e.target.value);
                      handleApplyInlineStyle({ color: e.target.value }, false);
                    }}
                    style={{ width: '32px', height: '24px', border: 'none', cursor: 'pointer' }}
                  />
                </label>
              </div>
            )}
          </div>

          {/* Highlight Color Popover */}
          <div style={{ position: 'relative' }}>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setOpenPopover(openPopover === 'highlight' ? null : 'highlight')}
              style={openPopover === 'highlight' ? btnActive : btnBase}
              title="ពណ៌ Highlight"
            >
              <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', lineHeight: 1 }}>
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                  <path d="m9 11-6 6v3h9l3-3" />
                  <path d="m22 12-4.6 4.6a2 2 0 0 1-2.8 0l-5.2-5.2a2 2 0 0 1 0-2.8L14 4" />
                </svg>
                <span style={{ width: '14px', height: '3px', background: activeHighlightColor === 'transparent' ? '#cbd5e1' : activeHighlightColor, borderRadius: '2px', marginTop: '1px' }} />
              </span>
            </button>
            {openPopover === 'highlight' && (
              <div style={popoverStyle}>
                <div style={{ fontSize: '0.74rem', fontWeight: 700, marginBottom: '0.4rem', color: '#334155' }}>
                  ពណ៌ Highlight (ផ្ទៃក្រោយអក្សរ)
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: '0.3rem', marginBottom: '0.5rem' }}>
                  {DOC_HIGHLIGHT_COLORS.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        setActiveHighlightColor(hex);
                        handleApplyInlineStyle({ backgroundColor: hex }, true);
                      }}
                      style={{
                        width: '26px',
                        height: '22px',
                        borderRadius: '4px',
                        border: '1px solid #cbd5e1',
                        background:
                          hex === 'transparent'
                            ? 'linear-gradient(135deg, #fff 44%, #ef4444 48%, #ef4444 52%, #fff 56%)'
                            : hex,
                        cursor: 'pointer',
                      }}
                      title={hex === 'transparent' ? 'គ្មាន Highlight' : hex}
                    />
                  ))}
                </div>
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.75rem', fontWeight: 600 }}>
                  <span>ពណ៌ផ្សេងទៀត៖</span>
                  <input
                    type="color"
                    value={activeHighlightColor === 'transparent' ? '#fef08a' : activeHighlightColor}
                    onChange={(e) => {
                      setActiveHighlightColor(e.target.value);
                      handleApplyInlineStyle({ backgroundColor: e.target.value }, false);
                    }}
                    style={{ width: '32px', height: '24px', border: 'none', cursor: 'pointer' }}
                  />
                </label>
              </div>
            )}
          </div>

          {/* Clear Formatting */}
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={handleClearFormatting}
            style={btnBase}
            title="លុបទម្រង់អក្សរ (Clear Formatting)"
          >
            Tx
          </button>
        </div>
        )}

        {/* ROW 2: Alignment, Line Spacing, Letter Spacing, Lists, Columns, Table, Image, Insert */}
        {showFormatRow && (
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.2rem', borderTop: showTextRow ? '1px solid #e2e8f0' : 'none', paddingTop: showTextRow ? '0.35rem' : 0 }}>
          {/* Alignment */}
          <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => handleApplyAlignment('left')} style={btnBase} title="តម្រឹមឆ្វេង">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"><line x1="3" y1="6" x2="21" y2="6" /><line x1="3" y1="12" x2="15" y2="12" /><line x1="3" y1="18" x2="18" y2="18" /></svg>
          </button>
          <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => handleApplyAlignment('center')} style={btnBase} title="តម្រឹមកណ្តាល">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"><line x1="3" y1="6" x2="21" y2="6" /><line x1="6" y1="12" x2="18" y2="12" /><line x1="4" y1="18" x2="20" y2="18" /></svg>
          </button>
          <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => handleApplyAlignment('right')} style={btnBase} title="តម្រឹមស្តាំ">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"><line x1="3" y1="6" x2="21" y2="6" /><line x1="9" y1="12" x2="21" y2="12" /><line x1="6" y1="18" x2="21" y2="18" /></svg>
          </button>
          <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => handleApplyAlignment('justify')} style={btnBase} title="តម្រឹមសងខាង (Justify)">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"><line x1="3" y1="6" x2="21" y2="6" /><line x1="3" y1="12" x2="21" y2="12" /><line x1="3" y1="18" x2="21" y2="18" /></svg>
          </button>

          <div style={sepStyle} />

          {/* Line Spacing Popover */}
          <div style={{ position: 'relative' }}>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setOpenPopover(openPopover === 'lineSpacing' ? null : 'lineSpacing')}
              style={openPopover === 'lineSpacing' ? btnActive : btnBase}
              title="គម្លាតបន្ទាត់ និងគម្លាតកថាខណ្ឌ (Line & Paragraph Spacing)"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1">
                <path d="M6 5v14M3 8l3-3 3 3M3 16l3 3 3-3" />
                <line x1="12" y1="6" x2="21" y2="6" />
                <line x1="12" y1="12" x2="21" y2="12" />
                <line x1="12" y1="18" x2="21" y2="18" />
              </svg>
              <span>បន្ទាត់ {activeLineHeight}</span>
            </button>
            {openPopover === 'lineSpacing' && (
              <div style={{ ...popoverStyle, minWidth: '250px' }}>
                <div style={{ fontSize: '0.75rem', fontWeight: 700, marginBottom: '0.45rem' }}>
                  គម្លាតបន្ទាត់ (Line Height)
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.28rem', marginBottom: '0.55rem' }}>
                  {DOC_LINE_HEIGHTS.map((lh) => (
                    <button
                      key={lh}
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        setActiveLineHeight(lh);
                        handleApplyBlockStyle({ lineHeight: String(lh) });
                      }}
                      style={{
                        padding: '0.25rem 0.5rem',
                        borderRadius: '5px',
                        border: activeLineHeight === lh ? '1px solid #4f46e5' : '1px solid #cbd5e1',
                        background: activeLineHeight === lh ? '#eef2ff' : '#ffffff',
                        fontSize: '0.74rem',
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      {lh}
                    </button>
                  ))}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', marginBottom: '0.55rem' }}>
                  <input
                    type="range"
                    min={0.75}
                    max={3.0}
                    step={0.05}
                    value={activeLineHeight}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setActiveLineHeight(val);
                      handleApplyBlockStyle({ lineHeight: String(val) });
                    }}
                    style={{ flex: 1 }}
                  />
                  <span style={{ fontSize: '0.74rem', fontWeight: 700, minWidth: '34px' }}>{activeLineHeight}</span>
                </div>
                <div style={{ fontSize: '0.74rem', fontWeight: 700, marginBottom: '0.35rem' }}>
                  គម្លាតក្រោមកថាខណ្ឌ ({activeParaGapPt}pt)
                </div>
                <input
                  type="range"
                  min={0}
                  max={24}
                  step={1}
                  value={activeParaGapPt}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    setActiveParaGapPt(val);
                    handleApplyBlockStyle({ marginBottom: `${val}pt` });
                  }}
                  style={{ width: '100%', marginBottom: '0.5rem' }}
                />
                <button
                  type="button"
                  onClick={() => {
                    updateActivePage({ lineHeight: activeLineHeight });
                    setOpenPopover(null);
                  }}
                  style={{
                    width: '100%',
                    padding: '0.36rem',
                    borderRadius: '6px',
                    border: '1px solid #4f46e5',
                    background: '#eef2ff',
                    color: '#3730a3',
                    fontSize: '0.74rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  អនុវត្តគម្លាតបន្ទាត់ {activeLineHeight} លើទំព័រទាំងមូល
                </button>
              </div>
            )}
          </div>

          {/* Letter Spacing Popover */}
          <div style={{ position: 'relative' }}>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setOpenPopover(openPopover === 'letterSpacing' ? null : 'letterSpacing')}
              style={openPopover === 'letterSpacing' ? btnActive : btnBase}
              title="គម្លាតអក្សរ (Letter Spacing)"
            >
              <span style={{ letterSpacing: '1.5px', fontWeight: 800 }}>AV</span>
              <span>{activeLetterSpacingPx}px</span>
            </button>
            {openPopover === 'letterSpacing' && (
              <div style={{ ...popoverStyle, minWidth: '245px' }}>
                <div style={{ fontSize: '0.75rem', fontWeight: 700, marginBottom: '0.45rem' }}>
                  គម្លាតអក្សរ (Letter Spacing)
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.28rem', marginBottom: '0.5rem' }}>
                  {DOC_LETTER_SPACINGS_PX.map((sp) => (
                    <button
                      key={sp}
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        setActiveLetterSpacingPx(sp);
                        const r = getPreferredSavedRange();
                        if (r && !r.collapsed) {
                          handleApplyInlineStyle({ letterSpacing: `${sp}px` });
                        } else {
                          handleApplyBlockStyle({ letterSpacing: `${sp}px` });
                        }
                      }}
                      style={{
                        padding: '0.25rem 0.45rem',
                        borderRadius: '5px',
                        border: activeLetterSpacingPx === sp ? '1px solid #4f46e5' : '1px solid #cbd5e1',
                        background: activeLetterSpacingPx === sp ? '#eef2ff' : '#ffffff',
                        fontSize: '0.74rem',
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      {sp}px
                    </button>
                  ))}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', marginBottom: '0.5rem' }}>
                  <input
                    type="range"
                    min={-2}
                    max={8}
                    step={0.25}
                    value={activeLetterSpacingPx}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setActiveLetterSpacingPx(val);
                      const r = getPreferredSavedRange();
                      if (r && !r.collapsed) {
                        handleApplyInlineStyle({ letterSpacing: `${val}px` });
                      } else {
                        handleApplyBlockStyle({ letterSpacing: `${val}px` });
                      }
                    }}
                    style={{ flex: 1 }}
                  />
                  <span style={{ fontSize: '0.74rem', fontWeight: 700, minWidth: '40px' }}>{activeLetterSpacingPx}px</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    updateActivePage({ letterSpacingPx: activeLetterSpacingPx });
                    setOpenPopover(null);
                  }}
                  style={{
                    width: '100%',
                    padding: '0.36rem',
                    borderRadius: '6px',
                    border: '1px solid #4f46e5',
                    background: '#eef2ff',
                    color: '#3730a3',
                    fontSize: '0.74rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  អនុវត្តគម្លាតអក្សរ {activeLetterSpacingPx}px លើទំព័រទាំងមូល
                </button>
              </div>
            )}
          </div>

          <div style={sepStyle} />

          {/* Lists & Indent */}
          <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => handleToggleList('ul')} style={btnBase} title="បញ្ជីចំណុច (Bullet List)">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"><line x1="8" y1="6" x2="21" y2="6" /><line x1="8" y1="12" x2="21" y2="12" /><line x1="8" y1="18" x2="21" y2="18" /><circle cx="4" cy="6" r="1.2" fill="currentColor" /><circle cx="4" cy="12" r="1.2" fill="currentColor" /><circle cx="4" cy="18" r="1.2" fill="currentColor" /></svg>
          </button>
          <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => handleToggleList('ol')} style={btnBase} title="បញ្ជីលេខរៀង (Numbered List)">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1"><line x1="10" y1="6" x2="21" y2="6" /><line x1="10" y1="12" x2="21" y2="12" /><line x1="10" y1="18" x2="21" y2="18" /><path d="M4 6h1v4" /><path d="M4 10h2" /><path d="M6 18H4c0-1 2-2 2-3s-1-1.5-2-1" /></svg>
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() =>
              handleInsertSnippet(
                '<p style="margin: 0 0 4pt 0;"><span style="display:inline-block;width:9pt;height:9pt;border:1.1pt solid #334155;border-radius:1.5pt;margin-right:5pt;vertical-align:-1.2pt;"></span>ចំណុចត្រូវពិនិត្យ...</p>',
                false
              )
            }
            style={btnBase}
            title="បញ្ចូលប្រអប់ធីក (Checklist)"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1">
              <rect x="3" y="4" width="16" height="16" rx="2" />
              <polyline points="8 12 11 15 16 9" />
            </svg>
          </button>
          <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => handleApplyIndent('outdent')} style={btnBase} title="បន្ថយចូលបន្ទាត់ (Outdent)">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"><polyline points="7 8 3 12 7 16" /><line x1="21" y1="12" x2="11" y2="12" /><line x1="21" y1="6" x2="11" y2="6" /><line x1="21" y1="18" x2="11" y2="18" /></svg>
          </button>
          <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => handleApplyIndent('indent')} style={btnBase} title="រំកិលចូលបន្ទាត់ (Indent)">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"><polyline points="3 8 7 12 3 16" /><line x1="21" y1="12" x2="11" y2="12" /><line x1="21" y1="6" x2="11" y2="6" /><line x1="21" y1="18" x2="11" y2="18" /></svg>
          </button>

          <div style={sepStyle} />

          {/* Table Insert Popover */}
          <div style={{ position: 'relative' }}>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setOpenPopover(openPopover === 'table' ? null : 'table')}
              style={openPopover === 'table' ? btnActive : btnBase}
              title="បញ្ចូលតារាង (Insert Table)"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <rect x="3" y="3" width="18" height="18" rx="2" />
                <line x1="3" y1="9" x2="21" y2="9" />
                <line x1="3" y1="15" x2="21" y2="15" />
                <line x1="9" y1="3" x2="9" y2="21" />
                <line x1="15" y1="3" x2="15" y2="21" />
              </svg>
              <span>តារាង</span>
            </button>
            {openPopover === 'table' && (
              <div style={{ ...popoverStyle, minWidth: '250px' }}>
                <div style={{ fontSize: '0.75rem', fontWeight: 700, marginBottom: '0.4rem' }}>
                  បញ្ចូលតារាង ({tableHover.r} ជួរ × {tableHover.c} ជួរឈរ)
                </div>

                {/* Preset style selector */}
                <div style={{ display: 'flex', gap: '0.25rem', flexWrap: 'wrap', marginBottom: '0.5rem' }}>
                  {(
                    [
                      { id: 'header', label: 'មានក្បាល' },
                      { id: 'grid', label: 'ធម្មតា' },
                      { id: 'striped', label: 'ឆ្លាស់ពណ៌' },
                      { id: 'borderless', label: 'គ្មានបន្ទាត់' },
                    ] as { id: TableInsertPreset; label: string }[]
                  ).map((pr) => (
                    <button
                      key={pr.id}
                      type="button"
                      onClick={() => setTableInsertPreset(pr.id)}
                      style={{
                        padding: '0.2rem 0.45rem',
                        borderRadius: '5px',
                        border: tableInsertPreset === pr.id ? '1px solid #4f46e5' : '1px solid #cbd5e1',
                        background: tableInsertPreset === pr.id ? '#eef2ff' : '#ffffff',
                        fontSize: '0.7rem',
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      {pr.label}
                    </button>
                  ))}
                </div>

                {/* Visual 8x8 Grid */}
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(8, 22px)',
                    gap: '3px',
                    marginBottom: '0.55rem',
                  }}
                >
                  {Array.from({ length: 8 }).map((_, rIdx) =>
                    Array.from({ length: 8 }).map((__, cIdx) => {
                      const r = rIdx + 1;
                      const c = cIdx + 1;
                      const lit = r <= tableHover.r && c <= tableHover.c;
                      return (
                        <button
                          key={`${r}-${c}`}
                          type="button"
                          onMouseEnter={() => setTableHover({ r, c })}
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() =>
                            handleInsertSnippet(buildTableHtml(r, c, tableInsertPreset), true)
                          }
                          style={{
                            width: '22px',
                            height: '20px',
                            borderRadius: '3px',
                            border: lit ? '1px solid #4f46e5' : '1px solid #cbd5e1',
                            background: lit ? '#c7d2fe' : '#f8fafc',
                            cursor: 'pointer',
                            padding: 0,
                          }}
                          title={`${r} × ${c}`}
                        />
                      );
                    })
                  )}
                </div>

                {/* Custom Rows x Cols */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', borderTop: '1px solid #e2e8f0', paddingTop: '0.45rem' }}>
                  <input
                    type="number"
                    min={1}
                    max={30}
                    value={tableCustomRows}
                    onChange={(e) => setTableCustomRows(Math.max(1, Number(e.target.value) || 1))}
                    style={{ width: '48px', padding: '0.25rem', borderRadius: '5px', border: '1px solid #cbd5e1', fontSize: '0.75rem' }}
                  />
                  <span style={{ fontSize: '0.75rem' }}>×</span>
                  <input
                    type="number"
                    min={1}
                    max={12}
                    value={tableCustomCols}
                    onChange={(e) => setTableCustomCols(Math.max(1, Number(e.target.value) || 1))}
                    style={{ width: '48px', padding: '0.25rem', borderRadius: '5px', border: '1px solid #cbd5e1', fontSize: '0.75rem' }}
                  />
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() =>
                      handleInsertSnippet(buildTableHtml(tableCustomRows, tableCustomCols, tableInsertPreset), true)
                    }
                    style={{
                      flex: 1,
                      padding: '0.28rem 0.5rem',
                      borderRadius: '6px',
                      border: 'none',
                      background: '#4f46e5',
                      color: '#ffffff',
                      fontSize: '0.74rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    បញ្ចូល
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Columns Popover (Page-level Columns + Inline Multi-Column Blocks) */}
          <div style={{ position: 'relative' }}>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setOpenPopover(openPopover === 'columns' ? null : 'columns')}
              style={openPopover === 'columns' || activePage.pageColumns > 1 ? btnActive : btnBase}
              title="ជួរឈរ (Columns Layout)"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <rect x="3" y="4" width="7" height="16" rx="1" />
                <rect x="14" y="4" width="7" height="16" rx="1" />
              </svg>
              <span>ជួរឈរ{activePage.pageColumns > 1 ? ` (${activePage.pageColumns})` : ''}</span>
            </button>
            {openPopover === 'columns' && (
              <div style={{ ...popoverStyle, minWidth: '270px' }}>
                <div style={{ fontSize: '0.75rem', fontWeight: 700, marginBottom: '0.4rem' }}>
                  បែងចែកជួរឈរទំព័រទាំងមូល (Page Columns)
                </div>
                <div style={{ display: 'flex', gap: '0.35rem', marginBottom: '0.5rem' }}>
                  {([1, 2, 3] as (1 | 2 | 3)[]).map((col) => (
                    <button
                      key={col}
                      type="button"
                      onClick={() => updateActivePage({ pageColumns: col })}
                      style={{
                        flex: 1,
                        padding: '0.35rem',
                        borderRadius: '6px',
                        border: activePage.pageColumns === col ? '1.5px solid #4f46e5' : '1px solid #cbd5e1',
                        background: activePage.pageColumns === col ? '#eef2ff' : '#ffffff',
                        fontSize: '0.75rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      {col} ជួរឈរ
                    </button>
                  ))}
                </div>
                {activePage.pageColumns > 1 && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.6rem', fontSize: '0.74rem' }}>
                    <span>គម្លាត:</span>
                    <input
                      type="number"
                      min={2}
                      max={20}
                      value={activePage.pageColumnGapMm}
                      onChange={(e) => updateActivePage({ pageColumnGapMm: Math.max(2, Number(e.target.value) || 6) })}
                      style={{ width: '48px', padding: '0.2rem', borderRadius: '5px', border: '1px solid #cbd5e1' }}
                    />
                    <span>mm</span>
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem', marginLeft: 'auto', cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={activePage.pageColumnRule}
                        onChange={(e) => updateActivePage({ pageColumnRule: e.target.checked })}
                      />
                      បន្ទាត់ខ័ណ្ឌ
                    </label>
                  </div>
                )}

                <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: '0.5rem', fontSize: '0.75rem', fontWeight: 700, marginBottom: '0.4rem' }}>
                  បញ្ចូលប្រអប់ជួរឈរក្នុងអត្ថបទ (Insert Column Block)
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.35rem' }}>
                  {(
                    [
                      { id: '2_equal', label: '2 ជួរឈរ (50/50)' },
                      { id: '3_equal', label: '3 ជួរឈរស្មើគ្នា' },
                      { id: '2_60_40', label: '2 ជួរឈរ (60/40)' },
                      { id: '2_40_60', label: '2 ជួរឈរ (40/60)' },
                      { id: '2_boxed', label: '2 ប្រអប់មានស៊ុម' },
                      { id: '3_boxed', label: '3 ប្រអប់មានស៊ុម' },
                    ] as { id: ColumnsBlockPreset; label: string }[]
                  ).map((blk) => (
                    <button
                      key={blk.id}
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => handleInsertSnippet(buildColumnsBlockHtml(blk.id), true)}
                      style={{
                        padding: '0.35rem 0.45rem',
                        borderRadius: '6px',
                        border: '1px solid #cbd5e1',
                        background: '#f8fafc',
                        fontSize: '0.73rem',
                        fontWeight: 600,
                        cursor: 'pointer',
                        textAlign: 'left',
                      }}
                    >
                      {blk.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Direct Draggable Textbox Button */}
          <button
            type="button"
            onClick={() => handleAddFloatingElement('textbox')}
            style={{ ...btnBase, background: '#fffbeb', border: '1px solid #fcd34d', color: '#92400e' }}
            title="បន្ថែមប្រអប់អក្សរអូសផ្លាស់ទីបាន (Draggable Textbox — មាន Fill, Stroke, កម្រាស់)"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1">
              <rect x="3" y="4" width="18" height="16" rx="2" strokeDasharray="3 2" />
              <path d="M8 9h8M12 9v7" />
            </svg>
            <span>+ Textbox</span>
          </button>

          {/* Image Insert Popover */}
          <div style={{ position: 'relative' }}>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setOpenPopover(openPopover === 'image' ? null : 'image')}
              style={openPopover === 'image' ? btnActive : btnBase}
              title="បញ្ចូលរូបភាព (Upload ឬ URL ឬ Paste Ctrl+V)"
            >
              <AppIcon name="image" size={14} />
              <span>{isUploadingImage ? 'កំពុង Upload...' : 'រូបភាព'}</span>
            </button>
            {openPopover === 'image' && (
              <div style={{ ...popoverStyle, minWidth: '280px' }}>
                <div style={{ fontSize: '0.75rem', fontWeight: 700, marginBottom: '0.4rem' }}>
                  បញ្ចូលរូបភាព (Image)
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.3rem', marginBottom: '0.5rem' }}>
                  <button
                    type="button"
                    onClick={() => setImageInsertAsFloating(true)}
                    style={{
                      padding: '0.28rem 0.4rem',
                      borderRadius: '6px',
                      border: imageInsertAsFloating ? '1.5px solid #4f46e5' : '1px solid #cbd5e1',
                      background: imageInsertAsFloating ? '#eef2ff' : '#ffffff',
                      color: imageInsertAsFloating ? '#3730a3' : '#334155',
                      fontSize: '0.71rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    អូសផ្លាស់ទីបាន (Drag)
                  </button>
                  <button
                    type="button"
                    onClick={() => setImageInsertAsFloating(false)}
                    style={{
                      padding: '0.28rem 0.4rem',
                      borderRadius: '6px',
                      border: !imageInsertAsFloating ? '1.5px solid #4f46e5' : '1px solid #cbd5e1',
                      background: !imageInsertAsFloating ? '#eef2ff' : '#ffffff',
                      color: !imageInsertAsFloating ? '#3730a3' : '#334155',
                      fontSize: '0.71rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    ក្នុងជួរអត្ថបទ (Inline)
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isUploadingImage}
                  style={{
                    width: '100%',
                    padding: '0.5rem',
                    borderRadius: '8px',
                    border: '1.5px dashed #6366f1',
                    background: '#eef2ff',
                    color: '#3730a3',
                    fontSize: '0.78rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '0.4rem',
                    marginBottom: '0.55rem',
                  }}
                >
                  <AppIcon name="upload" size={15} />
                  {isUploadingImage ? 'កំពុងផ្ទុករូបភាព...' : 'ជ្រើសរូបភាពពីកុំព្យូទ័រ'}
                </button>
                <div style={{ display: 'flex', gap: '0.35rem', marginBottom: '0.4rem' }}>
                  <input
                    type="text"
                    value={imageUrlInput}
                    onChange={(e) => setImageUrlInput(e.target.value)}
                    placeholder="ឬបិទភ្ជាប់ URL រូបភាព..."
                    style={{
                      flex: 1,
                      padding: '0.35rem 0.5rem',
                      borderRadius: '6px',
                      border: '1px solid #cbd5e1',
                      fontSize: '0.76rem',
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleInsertImageByUrl();
                      }
                    }}
                  />
                  <button
                    type="button"
                    onClick={handleInsertImageByUrl}
                    style={{
                      padding: '0.35rem 0.6rem',
                      borderRadius: '6px',
                      border: 'none',
                      background: '#0f172a',
                      color: '#ffffff',
                      fontSize: '0.75rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    ដាក់
                  </button>
                </div>
                <div style={{ fontSize: '0.7rem', color: '#64748b' }}>
                  គន្លឹះ៖ អាចចុច Ctrl+V ដើម្បី Paste រូបភាពចូលក្នុងទំព័រផ្ទាល់ ហើយចុចលើរូបភាពដើម្បីសារ៉េទំហំ និងទីតាំង។
                </div>
              </div>
            )}
          </div>

          {/* Insert Extras Popover (Callouts, Writing Lines, Dividers, Symbols) */}
          <div style={{ position: 'relative' }}>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setOpenPopover(openPopover === 'insert' ? null : 'insert')}
              style={openPopover === 'insert' ? btnActive : btnBase}
              title="បញ្ចូលបន្ទាត់ ប្រអប់ចំណាំ បន្ទាត់សរសេរ និងនិមិត្តសញ្ញា"
            >
              <AppIcon name="plus" size={14} />
              <span>បញ្ចូលផ្សេងៗ</span>
            </button>
            {openPopover === 'insert' && (
              <div style={{ ...popoverStyle, minWidth: '295px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.35rem' }}>
                  <span style={{ fontSize: '0.74rem', fontWeight: 700 }}>
                    ប្រអប់ចំណាំ / សំណួរ (Callout)
                  </span>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '0.7rem', fontWeight: 700, color: '#4338ca', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={calloutInsertAsFloating}
                      onChange={(e) => setCalloutInsertAsFloating(e.target.checked)}
                    />
                    អូសផ្លាស់ទីបាន (Drag)
                  </label>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.3rem', marginBottom: '0.55rem' }}>
                  {(
                    [
                      { id: 'info', label: 'ចំណាំ (ពណ៌ខៀវ)', color: '#2563eb' },
                      { id: 'note', label: 'គន្លឹះ (ពណ៌លឿង)', color: '#d97706' },
                      { id: 'success', label: 'ឧទាហរណ៍ (បៃតង)', color: '#059669' },
                      { id: 'question', label: 'លំហាត់ (ស្វាយ)', color: '#7c3aed' },
                    ] as { id: CalloutPreset; label: string; color: string }[]
                  ).map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        if (calloutInsertAsFloating) {
                          handleAddFloatingCallout(c.id);
                        } else {
                          handleInsertSnippet(buildCalloutHtml(c.id), true);
                        }
                      }}
                      style={{
                        padding: '0.3rem 0.45rem',
                        borderRadius: '6px',
                        border: `1px solid ${c.color}44`,
                        background: `${c.color}10`,
                        color: c.color,
                        fontSize: '0.72rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                        textAlign: 'left',
                      }}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>

                <div style={{ fontSize: '0.74rem', fontWeight: 700, marginBottom: '0.35rem' }}>
                  បន្ទាត់ខ័ណ្ឌ & បន្ទាត់សម្រាប់សិស្សសរសេរ
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem', marginBottom: '0.55rem' }}>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => handleInsertSnippet('<hr style="border: none; border-top: 1px solid #475569; margin: 6pt 0;" /><p><br /></p>', true)}
                    style={{ padding: '0.25rem 0.45rem', borderRadius: '5px', border: '1px solid #cbd5e1', background: '#fff', fontSize: '0.72rem', cursor: 'pointer' }}
                  >
                    បន្ទាត់ត្រង់
                  </button>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => handleInsertSnippet('<hr style="border: none; border-top: 1.5px dashed #64748b; margin: 6pt 0;" /><p><br /></p>', true)}
                    style={{ padding: '0.25rem 0.45rem', borderRadius: '5px', border: '1px solid #cbd5e1', background: '#fff', fontSize: '0.72rem', cursor: 'pointer' }}
                  >
                    បន្ទាត់ដាច់ៗ
                  </button>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => handleInsertSnippet('<span>______________________</span>', true)}
                    style={{ padding: '0.25rem 0.45rem', borderRadius: '5px', border: '1px solid #cbd5e1', background: '#fff', fontSize: '0.72rem', cursor: 'pointer' }}
                  >
                    ចន្លោះបំពេញ
                  </button>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => handleInsertSnippet(buildWritingLinesHtml(4, 'dotted'), true)}
                    style={{ padding: '0.25rem 0.45rem', borderRadius: '5px', border: '1px solid #cbd5e1', background: '#fff', fontSize: '0.72rem', cursor: 'pointer' }}
                  >
                    បន្ទាត់សរសេរ (4 ជួរ)
                  </button>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => handleInsertSnippet(buildWritingLinesHtml(8, 'solid'), true)}
                    style={{ padding: '0.25rem 0.45rem', borderRadius: '5px', border: '1px solid #cbd5e1', background: '#fff', fontSize: '0.72rem', cursor: 'pointer' }}
                  >
                    បន្ទាត់សរសេរ (8 ជួរ)
                  </button>
                </div>

                <div style={{ fontSize: '0.74rem', fontWeight: 700, marginBottom: '0.35rem' }}>
                  និមិត្តសញ្ញាខ្មែរ & គណិតវិទ្យា
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(9, 1fr)', gap: '0.22rem' }}>
                  {DOC_SPECIAL_SYMBOLS.map((sym) => (
                    <button
                      key={sym}
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => handleInsertSnippet(sym, false)}
                      style={{
                        height: '26px',
                        borderRadius: '4px',
                        border: '1px solid #e2e8f0',
                        background: '#ffffff',
                        fontSize: '0.82rem',
                        cursor: 'pointer',
                      }}
                    >
                      {sym}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
        )}

        {/* ROW 3: Page Setup (Title, Template A4/A5/A6/10.5x9.9cm, Orientation, Margins, Border, Header/Footer, Zoom) */}
        {showPageSetupRow && (
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: '0.35rem',
            borderTop: showTextRow || showFormatRow ? '1px solid #e2e8f0' : 'none',
            paddingTop: showTextRow || showFormatRow ? '0.35rem' : 0,
            fontSize: '0.76rem',
          }}
        >
          <input
            type="text"
            value={activePage.title}
            onChange={(e) => updateActivePage({ title: e.target.value })}
            placeholder="ឈ្មោះទំព័រ Print..."
            style={{
              width: '155px',
              height: '28px',
              padding: '0 0.5rem',
              borderRadius: '6px',
              border: '1px solid #cbd5e1',
              background: '#ffffff',
              fontSize: '0.76rem',
              fontWeight: 700,
              color: '#0f172a',
            }}
            title="ឈ្មោះទំព័រ Print បច្ចុប្បន្ន"
          />

          {/* Paper Template Selector */}
          <select
            aria-label="ទំហំក្រដាស Template"
            value={activePage.template}
            onChange={(e) => handleTemplateSwitch(e.target.value as PrintTemplateId)}
            style={{
              height: '28px',
              borderRadius: '6px',
              border: '1px solid #6366f1',
              background: '#eef2ff',
              color: '#3730a3',
              fontSize: '0.76rem',
              fontWeight: 700,
              padding: '0 0.45rem',
              cursor: 'pointer',
            }}
            title="ជ្រើសទំហំ Template ក្រដាស"
          >
            {PRINT_TEMPLATE_LIST.map((tpl) => (
              <option key={tpl.id} value={tpl.id}>
                {tpl.label} — {tpl.badgeText}
              </option>
            ))}
          </select>

          {/* Orientation */}
          <div style={{ display: 'inline-flex', borderRadius: '6px', overflow: 'hidden', border: '1px solid #cbd5e1' }}>
            {(['portrait', 'landscape'] as PrintOrientation[]).map((ori) => (
              <button
                key={ori}
                type="button"
                onClick={() => handleOrientationSwitch(ori)}
                style={{
                  height: '26px',
                  padding: '0 0.45rem',
                  border: 'none',
                  background: activePage.orientation === ori ? '#1e293b' : '#ffffff',
                  color: activePage.orientation === ori ? '#ffffff' : '#334155',
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                {ori === 'portrait' ? 'បញ្ឈរ' : 'ផ្តេក'}
              </button>
            ))}
          </div>

          {/* Auto-Flow Linked Continuation Page Toggle */}
          <label
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.3rem',
              height: '26px',
              padding: '0 0.48rem',
              borderRadius: '6px',
              border: activePage.autoFlow !== false ? '1px solid #818cf8' : '1px solid #cbd5e1',
              background: activePage.autoFlow !== false ? '#eef2ff' : '#ffffff',
              color: activePage.autoFlow !== false ? '#3730a3' : '#475569',
              fontSize: '0.71rem',
              fontWeight: 700,
              cursor: 'pointer',
              whiteSpace: 'nowrap',
            }}
            title="ពេលខ្លឹមសារលើសទំហំក្រដាស វានឹងលោតបន្តស្វ័យប្រវត្តិទៅទំព័រត Nested ទំហំដូចគ្នា"
          >
            <input
              type="checkbox"
              checked={activePage.autoFlow !== false}
              onChange={(e) => {
                const enabled = e.target.checked;
                updateActivePage({ autoFlow: enabled });
                if (enabled) scheduleOverflowCheck(150);
              }}
            />
            <span>បន្តទំព័រស្វ័យប្រវត្តិ</span>
          </label>

          {/* Margins Popover */}
          <div style={{ position: 'relative' }}>
            <button
              type="button"
              onClick={() => setOpenPopover(openPopover === 'margins' ? null : 'margins')}
              style={openPopover === 'margins' ? btnActive : { ...btnBase, border: '1px solid #cbd5e1', background: '#ffffff' }}
            >
              គែម {activePage.marginTopMm}mm
            </button>
            {openPopover === 'margins' && (
              <div style={{ ...popoverStyle, minWidth: '250px' }}>
                <div style={{ fontSize: '0.75rem', fontWeight: 700, marginBottom: '0.4rem' }}>
                  គែមក្រដាស (Margins mm)
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.25rem', marginBottom: '0.55rem' }}>
                  {[0, 3, 5, 8, 12, 15, 20].map((mm) => (
                    <button
                      key={mm}
                      type="button"
                      onClick={() =>
                        updateActivePage({
                          marginTopMm: mm,
                          marginRightMm: mm,
                          marginBottomMm: mm,
                          marginLeftMm: mm,
                        })
                      }
                      style={{
                        padding: '0.22rem 0.45rem',
                        borderRadius: '5px',
                        border: '1px solid #cbd5e1',
                        background: activePage.marginTopMm === mm ? '#eef2ff' : '#fff',
                        fontSize: '0.72rem',
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      {mm}mm
                    </button>
                  ))}
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.4rem', fontSize: '0.73rem' }}>
                  <label>លើ (mm)<input type="number" min={0} max={40} value={activePage.marginTopMm} onChange={(e) => updateActivePage({ marginTopMm: Math.max(0, Number(e.target.value) || 0) })} style={{ width: '100%', padding: '0.22rem', borderRadius: '5px', border: '1px solid #cbd5e1', marginTop: '2px' }} /></label>
                  <label>ក្រោម (mm)<input type="number" min={0} max={40} value={activePage.marginBottomMm} onChange={(e) => updateActivePage({ marginBottomMm: Math.max(0, Number(e.target.value) || 0) })} style={{ width: '100%', padding: '0.22rem', borderRadius: '5px', border: '1px solid #cbd5e1', marginTop: '2px' }} /></label>
                  <label>ឆ្វេង (mm)<input type="number" min={0} max={40} value={activePage.marginLeftMm} onChange={(e) => updateActivePage({ marginLeftMm: Math.max(0, Number(e.target.value) || 0) })} style={{ width: '100%', padding: '0.22rem', borderRadius: '5px', border: '1px solid #cbd5e1', marginTop: '2px' }} /></label>
                  <label>ស្តាំ (mm)<input type="number" min={0} max={40} value={activePage.marginRightMm} onChange={(e) => updateActivePage({ marginRightMm: Math.max(0, Number(e.target.value) || 0) })} style={{ width: '100%', padding: '0.22rem', borderRadius: '5px', border: '1px solid #cbd5e1', marginTop: '2px' }} /></label>
                </div>
              </div>
            )}
          </div>

          {/* Page Border & Background Popover */}
          <div style={{ position: 'relative' }}>
            <button
              type="button"
              onClick={() => setOpenPopover(openPopover === 'border' ? null : 'border')}
              style={openPopover === 'border' || activePage.borderStyle !== 'none' ? btnActive : { ...btnBase, border: '1px solid #cbd5e1', background: '#ffffff' }}
            >
              ស៊ុម & ផ្ទៃ
            </button>
            {openPopover === 'border' && (
              <div style={{ ...popoverStyle, minWidth: '250px' }}>
                <div style={{ fontSize: '0.75rem', fontWeight: 700, marginBottom: '0.4rem' }}>ស៊ុមជុំវិញក្រដាស</div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.28rem', marginBottom: '0.55rem' }}>
                  {(
                    [
                      { id: 'none', label: 'គ្មាន' },
                      { id: 'solid', label: 'បន្ទាត់ត្រង់' },
                      { id: 'double', label: 'ពីរជាន់' },
                      { id: 'rounded', label: 'កោង' },
                      { id: 'dashed', label: 'ដាច់ៗ' },
                    ] as { id: PageBorderStyle; label: string }[]
                  ).map((bs) => (
                    <button
                      key={bs.id}
                      type="button"
                      onClick={() => updateActivePage({ borderStyle: bs.id })}
                      style={{
                        padding: '0.24rem 0.45rem',
                        borderRadius: '5px',
                        border: activePage.borderStyle === bs.id ? '1.5px solid #4f46e5' : '1px solid #cbd5e1',
                        background: activePage.borderStyle === bs.id ? '#eef2ff' : '#fff',
                        fontSize: '0.72rem',
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      {bs.label}
                    </button>
                  ))}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginBottom: '0.5rem', fontSize: '0.73rem' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                    ពណ៌ស៊ុម:
                    <input type="color" value={activePage.borderColor} onChange={(e) => updateActivePage({ borderColor: e.target.value })} style={{ width: '28px', height: '22px', border: 'none' }} />
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                    កម្រាស់:
                    <input type="number" min={0.5} max={5} step={0.5} value={activePage.borderWidthPt} onChange={(e) => updateActivePage({ borderWidthPt: Math.max(0.5, Number(e.target.value) || 1) })} style={{ width: '44px', padding: '0.18rem', border: '1px solid #cbd5e1', borderRadius: '4px' }} />
                    pt
                  </label>
                </div>
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.73rem', borderTop: '1px solid #e2e8f0', paddingTop: '0.45rem' }}>
                  <span>ពណ៌ផ្ទៃក្រដាស:</span>
                  <input type="color" value={activePage.backgroundColor} onChange={(e) => updateActivePage({ backgroundColor: e.target.value })} style={{ width: '28px', height: '22px', border: 'none' }} />
                  <button type="button" onClick={() => updateActivePage({ backgroundColor: '#ffffff' })} style={{ padding: '0.15rem 0.4rem', borderRadius: '4px', border: '1px solid #cbd5e1', background: '#fff', fontSize: '0.7rem', cursor: 'pointer' }}>ស (Reset)</button>
                </label>
              </div>
            )}
          </div>

          {/* Header / Footer Popover */}
          <div style={{ position: 'relative' }}>
            <button
              type="button"
              onClick={() => setOpenPopover(openPopover === 'headerFooter' ? null : 'headerFooter')}
              style={openPopover === 'headerFooter' || activePage.showHeader || activePage.showFooter ? btnActive : { ...btnBase, border: '1px solid #cbd5e1', background: '#ffffff' }}
            >
              ក្បាល/ជើង
            </button>
            {openPopover === 'headerFooter' && (
              <div style={{ ...popoverStyle, minWidth: '260px' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.75rem', fontWeight: 700, marginBottom: '0.3rem' }}>
                  <input type="checkbox" checked={Boolean(activePage.showHeader)} onChange={(e) => updateActivePage({ showHeader: e.target.checked })} />
                  បង្ហាញក្បាលទំព័រ (Header)
                </label>
                <input
                  type="text"
                  value={activePage.headerText || ''}
                  onChange={(e) => updateActivePage({ headerText: e.target.value, showHeader: true })}
                  placeholder={postTitle || 'ឧ. សាលាអន្តរជាតិប្រេនស្តម...'}
                  style={{ width: '100%', padding: '0.3rem 0.45rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.75rem', marginBottom: '0.55rem' }}
                />
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.75rem', fontWeight: 700, marginBottom: '0.3rem' }}>
                  <input type="checkbox" checked={Boolean(activePage.showFooter)} onChange={(e) => updateActivePage({ showFooter: e.target.checked })} />
                  បង្ហាញជើងទំព័រ (Footer)
                </label>
                <input
                  type="text"
                  value={activePage.footerText || ''}
                  onChange={(e) => updateActivePage({ footerText: e.target.value, showFooter: true })}
                  placeholder={postCode ? `លេខកូដមេរៀន #${postCode}` : 'អត្ថបទជើងទំព័រ...'}
                  style={{ width: '100%', padding: '0.3rem 0.45rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.75rem' }}
                />
              </div>
            )}
          </div>

          {/* A4 Tiling Info Pill & Zoom */}
          <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <span
              style={{
                fontSize: '0.72rem',
                fontWeight: 700,
                color: '#0369a1',
                background: '#e0f2fe',
                padding: '0.2rem 0.5rem',
                borderRadius: '999px',
              }}
              title="របៀបតម្រៀបលើក្រដាស A4 ពេលព្រីន"
            >
              {dims.widthCm}×{dims.heightCm}cm · {tilingSpec.perSheet} ផ្ទាំង/A4 ({tilingSpec.cols}×{tilingSpec.rows})
            </span>

            <select
              aria-label="Zoom"
              value={zoomMode === 'auto' ? 'auto' : String(zoomMode)}
              onChange={(e) => setZoomMode(e.target.value === 'auto' ? 'auto' : Number(e.target.value))}
              style={{
                height: '26px',
                borderRadius: '6px',
                border: '1px solid #cbd5e1',
                background: '#ffffff',
                fontSize: '0.72rem',
                fontWeight: 700,
                padding: '0 0.35rem',
                cursor: 'pointer',
              }}
            >
              <option value="auto">សមល្មម ({Math.round(effectiveZoom * 100)}%)</option>
              <option value="0.65">65%</option>
              <option value="0.8">80%</option>
              <option value="1">100%</option>
              <option value="1.2">120%</option>
              <option value="1.4">140%</option>
            </select>
          </div>
        </div>
        )}
      </div>

      {/* ACTIVE MS WORD FORMAT BRUSH BANNER */}
      {formatBrushMode !== 'off' && (formatBrushStyle || formatBrushFloatingStyle) && (
        <div
          style={{
            background: formatBrushMode === 'locked' ? '#eef2ff' : '#fffbeb',
            borderBottom: formatBrushMode === 'locked' ? '1px solid #818cf8' : '1px solid #fcd34d',
            padding: '0.35rem 0.7rem',
            color: formatBrushMode === 'locked' ? '#312e81' : '#92400e',
            fontSize: '0.75rem',
            fontWeight: 700,
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: '0.45rem',
            flexShrink: 0,
          }}
        >
          {formatBrushStyle ? (
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '0.08rem 0.45rem',
                borderRadius: '5px',
                border: '1px solid #cbd5e1',
                background:
                  formatBrushStyle.backgroundColor && formatBrushStyle.backgroundColor !== 'transparent'
                    ? formatBrushStyle.backgroundColor
                    : '#ffffff',
                color: formatBrushStyle.color || '#0f172a',
                fontFamily: formatBrushStyle.fontFamily,
                fontWeight: formatBrushStyle.bold ? 700 : 400,
                fontStyle: formatBrushStyle.italic ? 'italic' : 'normal',
                textDecoration: [
                  formatBrushStyle.underline ? 'underline' : '',
                  formatBrushStyle.strike ? 'line-through' : '',
                ]
                  .filter(Boolean)
                  .join(' '),
                fontSize: '0.82rem',
              }}
            >
              កខ Aa
            </span>
          ) : (
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                padding: '0.1rem 0.45rem',
                borderRadius: '5px',
                background: formatBrushFloatingStyle?.fillColor || '#ffffff',
                border: `2px ${formatBrushFloatingStyle?.strokeStyle || 'solid'} ${formatBrushFloatingStyle?.strokeColor || '#4f46e5'}`,
                color: formatBrushFloatingStyle?.textColor || '#0f172a',
                fontSize: '0.72rem',
              }}
            >
              ប្រអប់
            </span>
          )}
          <span>
            {formatBrushMode === 'locked'
              ? 'ជក់ទម្រង់បានចាក់សោ 🔒 — អូសជ្រើស ឬចុចលើពាក្យ/ប្រអប់ច្រើនកន្លែងបានជាប់'
              : 'ជក់ទម្រង់សកម្ម (១ដង) — អូសជ្រើស ឬចុចលើពាក្យ/ប្រអប់ដើម្បីលាបទម្រង់ (Double-click ដើម្បីចាក់សោ)'}
          </span>
          {formatBrushStyle?.fontSizePt && (
            <span style={{ opacity: 0.85, fontWeight: 600 }}>
              · {formatBrushStyle.fontSizePt}pt
            </span>
          )}
          <div style={{ marginLeft: 'auto', display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() =>
                setFormatBrushMode((m) => (m === 'locked' ? 'once' : 'locked'))
              }
              style={{
                ...btnBase,
                height: '24px',
                padding: '0 0.45rem',
                background: formatBrushMode === 'locked' ? '#4f46e5' : '#ffffff',
                color: formatBrushMode === 'locked' ? '#ffffff' : '#92400e',
                border: formatBrushMode === 'locked' ? '1px solid #3730a3' : '1px solid #f59e0b',
              }}
            >
              <AppIcon name="lock" size={11} />
              <span>{formatBrushMode === 'locked' ? 'ដោះសោ' : 'ចាក់សោជក់'}</span>
            </button>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setFormatBrushMode('off')}
              style={{
                ...btnBase,
                height: '24px',
                padding: '0 0.45rem',
                background: '#ffffff',
                border: '1px solid #cbd5e1',
                color: '#334155',
              }}
            >
              <AppIcon name="x" size={12} />
              <span>បិទ (Esc)</span>
            </button>
          </div>
        </div>
      )}

      {/* AUTO-FLOW NESTED CONTINUATION & ACTION NOTICE */}
      {autoFlowToast && (
        <div
          style={{
            background: '#eef2ff',
            borderBottom: '1px solid #c7d2fe',
            padding: '0.35rem 0.7rem',
            color: '#3730a3',
            fontSize: '0.76rem',
            fontWeight: 700,
            display: 'flex',
            alignItems: 'center',
            gap: '0.4rem',
            flexShrink: 0,
          }}
        >
          <AppIcon name="layers" size={14} />
          <span>{autoFlowToast}</span>
        </div>
      )}

      {/* CONTEXTUAL FLOATING ELEMENT BAR (Textbox Fill/Stroke/Thickness, Callout, Draggable Image) */}
      {selectedFloatingElement && (
        <FloatingElementInspectorBar
          element={selectedFloatingElement}
          onUpdate={(patch) => handleUpdateFloatingElement(selectedFloatingElement.id, patch)}
          onBringForward={() => handleShiftFloatingZ(selectedFloatingElement.id, 1)}
          onSendBackward={() => handleShiftFloatingZ(selectedFloatingElement.id, -1)}
          onCopy={() => handleCopyFloatingElement(selectedFloatingElement)}
          onCut={() => handleCutFloatingElement(selectedFloatingElement)}
          onPaste={() => handlePasteFloatingElement()}
          hasCopiedElement={Boolean(copiedFloatingElement)}
          onDuplicate={() => handleDuplicateFloatingElement(selectedFloatingElement)}
          onDelete={() => handleDeleteFloatingElement(selectedFloatingElement.id)}
          onClose={() => setSelectedFloatingId(null)}
        />
      )}

      {/* CONTEXTUAL TABLE FORMAT BAR (Visible when cursor is inside a table) */}
      {inTableInfo && (
        <div
          style={{
            background: '#eef2ff',
            borderBottom: '1px solid #c7d2fe',
            padding: '0.35rem 0.65rem',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: '0.25rem',
            fontSize: '0.73rem',
          }}
        >
          <span style={{ fontWeight: 800, color: '#3730a3', marginRight: '0.2rem' }}>
            តារាង ({inTableInfo.rows}×{inTableInfo.cols}):
          </span>
          <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => runTableAction((c) => addTableRow(c, 'above'))} style={{ ...btnBase, background: '#fff', border: '1px solid #c7d2fe', height: '24px' }}>+ជួរលើ</button>
          <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => runTableAction((c) => addTableRow(c, 'below'))} style={{ ...btnBase, background: '#fff', border: '1px solid #c7d2fe', height: '24px' }}>+ជួរក្រោម</button>
          <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => runTableAction((c) => addTableColumn(c, 'left'))} style={{ ...btnBase, background: '#fff', border: '1px solid #c7d2fe', height: '24px' }}>+ជួរឈរឆ្វេង</button>
          <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => runTableAction((c) => addTableColumn(c, 'right'))} style={{ ...btnBase, background: '#fff', border: '1px solid #c7d2fe', height: '24px' }}>+ជួរឈរស្តាំ</button>
          <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => runTableAction((c) => deleteTableRow(c))} style={{ ...btnBase, background: '#fff', border: '1px solid #fecaca', color: '#dc2626', height: '24px' }}>−ជួរ</button>
          <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => runTableAction((c) => deleteTableColumn(c))} style={{ ...btnBase, background: '#fff', border: '1px solid #fecaca', color: '#dc2626', height: '24px' }}>−ជួរឈរ</button>

          <div style={sepStyle} />

          <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => runTableAction((c) => mergeTableCellRight(c))} style={{ ...btnBase, background: '#fff', border: '1px solid #c7d2fe', height: '24px' }} title="រួមក្រឡាជាមួយខាងស្តាំ">រួមស្តាំ</button>
          <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => runTableAction((c) => mergeTableCellDown(c))} style={{ ...btnBase, background: '#fff', border: '1px solid #c7d2fe', height: '24px' }} title="រួមក្រឡាជាមួយខាងក្រោម">រួមក្រោម</button>
          {inTableInfo.canSplit && (
            <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => runTableAction((c) => splitTableCell(c))} style={{ ...btnBase, background: '#fff', border: '1px solid #c7d2fe', height: '24px' }}>បំបែកក្រឡា</button>
          )}
          <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => runTableAction((c) => equalizeTableColumns(c.table))} style={{ ...btnBase, background: '#fff', border: '1px solid #c7d2fe', height: '24px' }}>ស្មើជួរឈរ</button>

          <div style={sepStyle} />

          {/* Column width */}
          <select
            aria-label="ទទឹងជួរឈរ"
            defaultValue=""
            onChange={(e) => {
              const v = e.target.value;
              if (!v) return;
              runTableAction((c) => {
                c.cell.style.width = v === 'auto' ? '' : v;
              });
              e.target.value = '';
            }}
            style={{ height: '24px', borderRadius: '5px', border: '1px solid #c7d2fe', background: '#fff', fontSize: '0.72rem' }}
          >
            <option value="">ទទឹងក្រឡា...</option>
            <option value="auto">Auto</option>
            <option value="10%">10%</option>
            <option value="15%">15%</option>
            <option value="20%">20%</option>
            <option value="25%">25%</option>
            <option value="33%">33%</option>
            <option value="40%">40%</option>
            <option value="50%">50%</option>
            <option value="65%">65%</option>
          </select>

          {/* Cell Background */}
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', fontWeight: 600 }}>
            ផ្ទៃក្រឡា:
            <input
              type="color"
              defaultValue="#e2e8f0"
              onChange={(e) => runTableAction((c) => { c.cell.style.backgroundColor = e.target.value; })}
              style={{ width: '22px', height: '20px', border: 'none', cursor: 'pointer' }}
            />
          </label>
          <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => runTableAction((c) => { c.cell.style.backgroundColor = ''; })} style={{ ...btnBase, background: '#fff', border: '1px solid #cbd5e1', height: '24px' }} title="លុបពណ៌ផ្ទៃក្រឡា">ស</button>

          {/* Borders */}
          <select
            aria-label="បន្ទាត់តារាង"
            defaultValue=""
            onChange={(e) => {
              const mode = e.target.value as TableBorderMode;
              if (!mode) return;
              runTableAction((c) => applyTableBorders(c.table, mode, tableBorderColor, 1));
              e.target.value = '';
            }}
            style={{ height: '24px', borderRadius: '5px', border: '1px solid #c7d2fe', background: '#fff', fontSize: '0.72rem' }}
          >
            <option value="">បន្ទាត់តារាង...</option>
            <option value="all">បន្ទាត់ទាំងអស់</option>
            <option value="outer">ស៊ុមក្រៅប៉ុណ្ណោះ</option>
            <option value="horizontal">បន្ទាត់ដេកប៉ុណ្ណោះ</option>
            <option value="dashed">បន្ទាត់ដាច់ៗ</option>
            <option value="borderless">គ្មានបន្ទាត់ (Borderless)</option>
          </select>

          <input
            type="color"
            value={tableBorderColor}
            onChange={(e) => {
              setTableBorderColor(e.target.value);
              runTableAction((c) => applyTableBorders(c.table, 'all', e.target.value, 1));
            }}
            style={{ width: '22px', height: '20px', border: 'none', cursor: 'pointer' }}
            title="ពណ៌បន្ទាត់តារាង"
          />

          {/* Padding */}
          <select
            aria-label="គម្លាតក្នុងក្រឡា"
            defaultValue=""
            onChange={(e) => {
              const p = e.target.value as TablePaddingPreset;
              if (!p) return;
              runTableAction((c) => applyTablePadding(c.table, p));
              e.target.value = '';
            }}
            style={{ height: '24px', borderRadius: '5px', border: '1px solid #c7d2fe', background: '#fff', fontSize: '0.72rem' }}
          >
            <option value="">Padding...</option>
            <option value="compact">តូច (Compact)</option>
            <option value="normal">ធម្មតា (Normal)</option>
            <option value="relaxed">ធំ (Relaxed)</option>
          </select>

          {/* Header & Zebra */}
          <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => runTableAction((c) => toggleTableHeaderRow(c.table))} style={{ ...btnBase, background: '#fff', border: '1px solid #c7d2fe', height: '24px' }}>ជួរក្បាល</button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              const next = !tableZebraOn;
              setTableZebraOn(next);
              runTableAction((c) => applyTableZebraStriping(c.table, next));
            }}
            style={{ ...btnBase, background: '#fff', border: '1px solid #c7d2fe', height: '24px' }}
          >
            ឆ្លាស់ពណ៌
          </button>

          {/* Vertical Align */}
          <select
            aria-label="តម្រឹមឈរ"
            defaultValue=""
            onChange={(e) => {
              const v = e.target.value;
              if (!v) return;
              runTableAction((c) => { c.cell.style.verticalAlign = v; });
              e.target.value = '';
            }}
            style={{ height: '24px', borderRadius: '5px', border: '1px solid #c7d2fe', background: '#fff', fontSize: '0.72rem' }}
          >
            <option value="">តម្រឹមឈរ...</option>
            <option value="top">លើ (Top)</option>
            <option value="middle">កណ្តាល (Middle)</option>
            <option value="bottom">ក្រោម (Bottom)</option>
          </select>

          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => runTableAction((c) => c.table.remove())}
            style={{ ...btnBase, background: '#fee2e2', color: '#dc2626', height: '24px', marginLeft: 'auto' }}
          >
            លុបតារាង
          </button>
        </div>
      )}

      {/* CONTEXTUAL IMAGE FORMAT BAR (Visible when an image is selected) */}
      {selectedImageInfo && (
        <div
          style={{
            background: '#ecfeff',
            borderBottom: '1px solid #a5f3fc',
            padding: '0.35rem 0.65rem',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: '0.3rem',
            fontSize: '0.73rem',
          }}
        >
          <span style={{ fontWeight: 800, color: '#0e7490' }}>កែរូបភាព:</span>
          <span>ទទឹង {selectedImageInfo.widthPct}%</span>
          <input
            type="range"
            min={10}
            max={100}
            value={selectedImageInfo.widthPct}
            onChange={(e) => runImageAction((img) => applyImageStyle(img, { widthPct: Number(e.target.value) }))}
            style={{ width: '95px' }}
          />
          {[25, 40, 60, 80, 100].map((pct) => (
            <button
              key={pct}
              type="button"
              onClick={() => runImageAction((img) => applyImageStyle(img, { widthPct: pct }))}
              style={{ ...btnBase, background: '#fff', border: '1px solid #a5f3fc', height: '24px' }}
            >
              {pct}%
            </button>
          ))}
          <div style={sepStyle} />
          {(
            [
              { id: 'left', label: 'ឆ្វេង' },
              { id: 'center', label: 'កណ្តាល' },
              { id: 'right', label: 'ស្តាំ' },
              { id: 'float-left', label: 'រុំអក្សរឆ្វេង' },
              { id: 'float-right', label: 'រុំអក្សរស្តាំ' },
              { id: 'inline', label: 'ក្នុងជួរ' },
            ] as { id: ImageAlignMode; label: string }[]
          ).map((al) => (
            <button
              key={al.id}
              type="button"
              onClick={() => runImageAction((img) => applyImageStyle(img, { align: al.id }))}
              style={{ ...btnBase, background: '#fff', border: '1px solid #a5f3fc', height: '24px' }}
            >
              {al.label}
            </button>
          ))}
          <div style={sepStyle} />
          <button type="button" onClick={() => runImageAction((img) => applyImageStyle(img, { borderRadiusPx: 0 }))} style={{ ...btnBase, background: '#fff', border: '1px solid #a5f3fc', height: '24px' }}>ជ្រុង</button>
          <button type="button" onClick={() => runImageAction((img) => applyImageStyle(img, { borderRadiusPx: 10 }))} style={{ ...btnBase, background: '#fff', border: '1px solid #a5f3fc', height: '24px' }}>កោង</button>
          <button type="button" onClick={() => runImageAction((img) => applyImageStyle(img, { borderRadiusPx: 50 }))} style={{ ...btnBase, background: '#fff', border: '1px solid #a5f3fc', height: '24px' }}>មូល</button>
          <button
            type="button"
            onClick={() => runImageAction((img) => applyImageStyle(img, { bordered: !selectedImageInfo.bordered }))}
            style={{ ...btnBase, background: selectedImageInfo.bordered ? '#cffafe' : '#fff', border: '1px solid #06b6d4', height: '24px' }}
          >
            ស៊ុម
          </button>
          <button
            type="button"
            onClick={handleConvertInlineImageToFloating}
            style={{ ...btnBase, background: '#eef2ff', border: '1px solid #818cf8', color: '#3730a3', height: '24px' }}
            title="បំប្លែងជារូបភាពអូសផ្លាស់ទីដោយសេរីលើក្រដាស"
          >
            <AppIcon name="move" size={12} />
            <span>អូសផ្លាស់ទី (Drag)</span>
          </button>
          <button
            type="button"
            onClick={() => {
              selectedImgRef.current?.remove();
              selectedImgRef.current = null;
              setSelectedImageInfo(null);
              commitEditorHtml(true);
            }}
            style={{ ...btnBase, background: '#fee2e2', color: '#dc2626', height: '24px', marginLeft: 'auto' }}
          >
            លុបរូប
          </button>
        </div>
      )}

      {/* WORKSPACE BODY: Responsive Collapsible Pages Panel + Center Paper Canvas */}
      <div
        style={{
          display: 'flex',
          flexDirection: isCompactViewport ? 'column' : 'row',
          flex: 1,
          minHeight: isFullScreen ? 0 : isCompactViewport ? '420px' : '520px',
          overflow: isFullScreen ? 'hidden' : 'visible',
          borderRadius: isFullScreen ? 0 : '0 0 12px 12px',
        }}
      >
        {/* COLLAPSIBLE PAGES MANAGER (Left sidebar on desktop, top drawer on mobile) */}
        {showPagesPanel && (
        <aside
          style={{
            width: isCompactViewport ? '100%' : '256px',
            minWidth: isCompactViewport ? 0 : '240px',
            maxHeight: isCompactViewport ? '300px' : 'none',
            height: isFullScreen && !isCompactViewport ? '100%' : 'auto',
            flexShrink: 0,
            background: '#ffffff',
            borderRight: isCompactViewport ? 'none' : '1px solid #cbd5e1',
            borderBottom: isCompactViewport ? '1px solid #cbd5e1' : 'none',
            borderRadius: isFullScreen || isCompactViewport ? 0 : '0 0 0 12px',
            display: 'flex',
            flexDirection: 'column',
            overflow: isFullScreen ? 'hidden' : 'visible',
          }}
        >
          <div
            style={{
              padding: '0.6rem 0.65rem',
              borderBottom: '1px solid #e2e8f0',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.45rem',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.35rem' }}>
              <span style={{ fontSize: '0.8rem', fontWeight: 800, color: '#0f172a' }}>
                ទំព័រ Print ({pages.length})
              </span>
              <button
                ref={starterBtnRef}
                type="button"
                onClick={() => setOpenPopover(openPopover === 'starter' ? null : 'starter')}
                style={{
                  padding: '0.22rem 0.52rem',
                  borderRadius: '6px',
                  border: openPopover === 'starter' ? '1.5px solid #4f46e5' : '1px solid #cbd5e1',
                  background: openPopover === 'starter' ? '#eef2ff' : '#f8fafc',
                  color: openPopover === 'starter' ? '#3730a3' : '#0f172a',
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                }}
              >
                + គម្រូ
              </button>
            </div>

            {/* Quick Add by Template */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.32rem' }}>
              {PRINT_TEMPLATE_LIST.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => handleAddPage(tpl.id)}
                  style={{
                    padding: '0.32rem 0.35rem',
                    borderRadius: '6px',
                    border: '1px solid #cbd5e1',
                    background: '#f8fafc',
                    color: '#1e293b',
                    fontSize: '0.7rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    whiteSpace: 'nowrap',
                  }}
                  title={`បន្ថែមទំព័រ ${tpl.label}`}
                >
                  + {tpl.id === 'card_105x99' ? '10.5×9.9' : tpl.shortLabel}
                </button>
              ))}
            </div>
          </div>

          {/* Pages List (with visual Nested Continuation Link tree) */}
          <div style={{ flex: 1, overflowY: 'auto', padding: '0.5rem', display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
            {pages.map((pg, idx) => {
              const isSelected = pg.id === activePage.id;
              const meta = PRINT_TEMPLATE_MAP[pg.template] || PRINT_TEMPLATE_MAP.a4;
              const isNestedChild = Boolean(pg.parentPageId);
              const parentIndex = isNestedChild
                ? pages.findIndex((p) => p.id === pg.parentPageId)
                : -1;
              const isSidebarDropTarget = crossPageDropTargetId === pg.id;
              return (
                <div
                  key={pg.id}
                  data-sidebar-drop-page-id={pg.id}
                  onClick={() => {
                    setActivePageId(pg.id);
                    if (isCompactViewport) setShowPagesPanel(false);
                  }}
                  style={{
                    marginLeft: isNestedChild ? '14px' : 0,
                    padding: '0.5rem 0.55rem',
                    borderRadius: '8px',
                    borderTop: isSidebarDropTarget
                      ? '2px dashed #2563eb'
                      : isSelected
                      ? '1.5px solid #4f46e5'
                      : '1px solid #e2e8f0',
                    borderRight: isSidebarDropTarget
                      ? '2px dashed #2563eb'
                      : isSelected
                      ? '1.5px solid #4f46e5'
                      : '1px solid #e2e8f0',
                    borderBottom: isSidebarDropTarget
                      ? '2px dashed #2563eb'
                      : isSelected
                      ? '1.5px solid #4f46e5'
                      : '1px solid #e2e8f0',
                    borderLeft: isSidebarDropTarget
                      ? '3px dashed #2563eb'
                      : isNestedChild
                      ? '3px solid #6366f1'
                      : isSelected
                      ? '1.5px solid #4f46e5'
                      : '1px solid #e2e8f0',
                    background: isSidebarDropTarget
                      ? '#dbeafe'
                      : isSelected
                      ? '#eef2ff'
                      : isNestedChild
                      ? '#f8fafc'
                      : '#ffffff',
                    boxShadow: isSidebarDropTarget ? '0 0 0 3px rgba(37, 99, 235, 0.2)' : 'none',
                    cursor: 'pointer',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.35rem',
                    transition: 'background 0.12s, box-shadow 0.12s',
                  }}
                >
                  {isSidebarDropTarget && (
                    <div
                      style={{
                        fontSize: '0.66rem',
                        fontWeight: 800,
                        color: '#1d4ed8',
                        background: '#eff6ff',
                        border: '1px solid #93c5fd',
                        borderRadius: '5px',
                        padding: '0.12rem 0.38rem',
                        textAlign: 'center',
                      }}
                    >
                      ទម្លាក់ដើម្បីផ្លាស់មកទំព័រនេះ ↓
                    </div>
                  )}
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.25rem' }}>
                    <span
                      style={{
                        fontSize: '0.77rem',
                        fontWeight: 700,
                        color: isSelected ? '#312e81' : '#1e293b',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {isNestedChild ? '↳ ' : `${idx + 1}. `}
                      {pg.title || `ទំព័រ ${idx + 1}`}
                    </span>
                  </div>
                  {isNestedChild && (
                    <div
                      style={{
                        fontSize: '0.64rem',
                        fontWeight: 700,
                        color: '#4f46e5',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.25rem',
                      }}
                    >
                      <span>
                        Nested Link · បន្តពីទំព័រ {parentIndex >= 0 ? parentIndex + 1 : 1}
                      </span>
                    </div>
                  )}
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.25rem', flexWrap: 'wrap' }}>
                    <span
                      style={{
                        fontSize: '0.66rem',
                        fontWeight: 700,
                        padding: '0.12rem 0.38rem',
                        borderRadius: '4px',
                        background: isSelected ? '#c7d2fe' : '#f1f5f9',
                        color: isSelected ? '#3730a3' : '#475569',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {meta.shortLabel} · {pg.orientation === 'landscape' ? 'ផ្តេក' : 'បញ្ឈរ'}
                    </span>
                    <div
                      style={{ display: 'flex', gap: '2px', flexShrink: 0, marginLeft: 'auto' }}
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => handleAddNestedContinuationPage(pg)}
                        style={{
                          ...btnBase,
                          height: '22px',
                          padding: '0 4px',
                          fontSize: '0.66rem',
                          color: '#4338ca',
                          background: '#eef2ff',
                          border: '1px solid #c7d2fe',
                        }}
                        title="បន្ថែមទំព័រត Nested Link ទំហំដូចគ្នា"
                      >
                        +ត
                      </button>
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => handleMovePage(idx, -1)}
                        style={{ ...btnBase, height: '22px', minWidth: '22px', padding: 0, opacity: idx === 0 ? 0.3 : 0.85 }}
                        title="ឡើងលើ"
                      >
                        <AppIcon name="arrow-up" size={12} />
                      </button>
                      <button
                        type="button"
                        disabled={idx === pages.length - 1}
                        onClick={() => handleMovePage(idx, 1)}
                        style={{ ...btnBase, height: '22px', minWidth: '22px', padding: 0, opacity: idx === pages.length - 1 ? 0.3 : 0.85 }}
                        title="ចុះក្រោម"
                      >
                        <AppIcon name="arrow-down" size={12} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDuplicatePage(pg)}
                        style={{ ...btnBase, height: '22px', minWidth: '22px', padding: 0 }}
                        title="ចម្លងទំព័រ"
                      >
                        <AppIcon name="copy" size={12} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeletePage(pg.id)}
                        style={{ ...btnBase, height: '22px', minWidth: '22px', padding: 0, color: '#dc2626' }}
                        title="លុបទំព័រ"
                      >
                        <AppIcon name="trash" size={12} />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </aside>
        )}

        {/* Starter Templates Portal Popover (rendered into document.body so it is never clipped) */}
        {openPopover === 'starter' && starterPopoverPos && typeof document !== 'undefined' &&
          createPortal(
            <div
              ref={starterPopoverRef}
              style={{
                position: 'fixed',
                top: `${starterPopoverPos.top}px`,
                left: `${starterPopoverPos.left}px`,
                zIndex: 10040,
                background: '#ffffff',
                border: '1px solid #cbd5e1',
                borderRadius: '10px',
                boxShadow: '0 14px 36px rgba(15, 23, 42, 0.24)',
                padding: '0.65rem',
                width: '280px',
                maxWidth: 'calc(100vw - 16px)',
                maxHeight: 'calc(100vh - 24px)',
                overflowY: 'auto',
                color: '#0f172a',
              }}
            >
              <div style={{ fontSize: '0.78rem', fontWeight: 800, marginBottom: '0.45rem', color: '#0f172a' }}>
                បន្ថែមពីគម្រូស្រាប់
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                {STARTER_TEMPLATES.map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => handleAddPage(st.template, st.html, st.label)}
                    style={{
                      padding: '0.48rem 0.58rem',
                      borderRadius: '8px',
                      border: '1px solid #e2e8f0',
                      background: '#f8fafc',
                      textAlign: 'left',
                      cursor: 'pointer',
                      transition: 'border-color 0.15s, background 0.15s',
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.borderColor = '#4f46e5';
                      e.currentTarget.style.background = '#eef2ff';
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.borderColor = '#e2e8f0';
                      e.currentTarget.style.background = '#f8fafc';
                    }}
                  >
                    <div style={{ fontSize: '0.78rem', fontWeight: 700, color: '#0f172a' }}>{st.label}</div>
                    <div style={{ fontSize: '0.7rem', color: '#64748b', marginTop: '2px', lineHeight: 1.4 }}>{st.description}</div>
                  </button>
                ))}
              </div>
            </div>,
            document.body
          )}

        {/* CENTER GOOGLE DOCS CONTINUOUS MULTI-PAGE PAPER CANVAS */}
        <div
          ref={canvasWrapRef}
          style={{
            flex: 1,
            minHeight: 0,
            background: '#dde3ec',
            borderRadius: isFullScreen
              ? 0
              : showPagesPanel && !isCompactViewport
              ? '0 0 12px 0'
              : '0 0 12px 12px',
            overflow: 'auto',
            padding: isCompactViewport ? '0.6rem 0.4rem 1.4rem' : '1.15rem 1.25rem 2.4rem',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '1.1rem',
          }}
        >
          {(() => {
            const stackPages = pages.length > 0 ? pages : [activePage];

            return stackPages.map((pg, stackIdx) => {
              const isCurrent = pg.id === activePage.id;
              const isDropTarget = crossPageDropTargetId === pg.id;
              const pgDims = getPageDimensions(pg.template, pg.orientation);

              return (
                <div
                  key={pg.id}
                  ref={(node) => {
                    pageCardRefs.current[pg.id] = node;
                  }}
                  style={{
                    position: 'relative',
                    zIndex: isCurrent && isDraggingFloating ? 60 : isCurrent ? 5 : 1,
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: '0.32rem',
                    flexShrink: 0,
                  }}
                >
                  {stackPages.length > 1 && (
                    <div
                      style={{
                        width: `${pgDims.widthPx * effectiveZoom}px`,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        fontSize: '0.72rem',
                        fontWeight: 700,
                        color: isCurrent ? '#3730a3' : '#475569',
                        padding: '0 0.15rem',
                      }}
                    >
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.35rem',
                          padding: '0.1rem 0.5rem',
                          borderRadius: '999px',
                          background: isDropTarget
                            ? '#dbeafe'
                            : isCurrent
                            ? '#e0e7ff'
                            : 'rgba(255,255,255,0.78)',
                          border: isDropTarget
                            ? '1.5px solid #2563eb'
                            : isCurrent
                            ? '1px solid #818cf8'
                            : '1px solid #cbd5e1',
                          color: isDropTarget ? '#1d4ed8' : undefined,
                        }}
                      >
                        ទំព័រ {stackIdx + 1} / {stackPages.length}
                        {pg.title ? ` · ${pg.title}` : ''}
                        {pg.pageColumns > 1 ? ` · ${pg.pageColumns} ជួរឈរ` : ''}
                      </span>
                      {!isCurrent && (
                        <button
                          type="button"
                          onClick={() => {
                            focusEndOnPageIdRef.current = pg.id;
                            setActivePageId(pg.id);
                          }}
                          style={{
                            border: 'none',
                            background: 'transparent',
                            color: '#4f46e5',
                            fontSize: '0.71rem',
                            fontWeight: 700,
                            cursor: 'pointer',
                          }}
                        >
                          ចុចដើម្បីកែទំព័រនេះ →
                        </button>
                      )}
                    </div>
                  )}

                  {/* Scaled Paper Wrapper so scrollbars reflect zoomed dimensions & cross-page drop hit-testing */}
                  <div
                    data-print-drop-page-id={pg.id}
                    onClick={
                      !isCurrent
                        ? () => {
                            focusEndOnPageIdRef.current = pg.id;
                            setActivePageId(pg.id);
                          }
                        : undefined
                    }
                    title={!isCurrent ? 'ចុចដើម្បីកែសម្រួលទំព័រនេះ ឬអូសប្រអប់មកទម្លាក់ទីនេះ' : undefined}
                    style={{
                      width: `${pgDims.widthPx * effectiveZoom}px`,
                      height: `${pgDims.heightPx * effectiveZoom}px`,
                      position: 'relative',
                      flexShrink: 0,
                      cursor: isCurrent ? 'default' : 'text',
                      outline: isDropTarget
                        ? '3px dashed #2563eb'
                        : stackPages.length > 1 && isCurrent
                        ? '2px solid rgba(79, 70, 229, 0.55)'
                        : 'none',
                      boxShadow: isDropTarget
                        ? '0 0 0 6px rgba(37, 99, 235, 0.22)'
                        : 'none',
                      borderRadius: '2px',
                      transition: 'outline-color 0.12s, box-shadow 0.12s',
                    }}
                  >
                    {isCurrent ? (
                      <div
                        className="bsis-print-doc-sheet"
                        style={{
                          position: 'relative',
                          width: `${dims.widthCm}cm`,
                          height: `${dims.heightCm}cm`,
                          transform: `scale(${effectiveZoom})`,
                          transformOrigin: 'top left',
                          backgroundColor: activePage.backgroundColor || '#ffffff',
                          color: activePage.textColor || '#0f172a',
                          fontFamily:
                            activePage.fontFamily ||
                            "'Kantumruy Pro', 'Battambang', 'Inter', sans-serif",
                          fontSize: `${activePage.fontSizePt || 11}pt`,
                          lineHeight: activePage.lineHeight || 1.5,
                          letterSpacing: activePage.letterSpacingPx
                            ? `${activePage.letterSpacingPx}px`
                            : 'normal',
                          boxShadow: '0 10px 30px rgba(15, 23, 42, 0.2)',
                          borderRadius: '2px',
                          display: 'flex',
                          flexDirection: 'column',
                          overflow: 'visible',
                          padding: hasFrame ? `${frameOuterGapMm}mm` : 0,
                        }}
                      >
                        {hasFrame ? (
                          <div
                            style={{
                              flex: 1,
                              minHeight: 0,
                              display: 'flex',
                              flexDirection: 'column',
                              width: '100%',
                              height: '100%',
                              ...outerFrameStyle,
                            }}
                          >
                            {hasDoubleInner ? (
                              <div style={innerBorderStyle}>{paperEditableBody}</div>
                            ) : (
                              paperEditableBody
                            )}
                          </div>
                        ) : (
                          paperEditableBody
                        )}

                        {/* Draggable & Resizable Floating Elements Layer (Textboxes, Callouts, Images) */}
                        <PrintDocFloatingLayer
                          page={activePage}
                          effectiveZoom={effectiveZoom}
                          selectedId={selectedFloatingId}
                          onSelect={handleSelectFloatingElement}
                          onUpdateElement={handleUpdateFloatingElement}
                          onCrossPageHover={setCrossPageDropTargetId}
                          onDraggingChange={setIsDraggingFloating}
                          onMoveToOtherPage={handleMoveFloatingToPage}
                        />
                      </div>
                    ) : (
                      <>
                        <div
                          style={{
                            transform: `scale(${effectiveZoom})`,
                            transformOrigin: 'top left',
                            width: `${pgDims.widthCm}cm`,
                            height: `${pgDims.heightCm}cm`,
                            boxShadow: '0 8px 24px rgba(15, 23, 42, 0.16)',
                            borderRadius: '2px',
                            overflow: 'hidden',
                            pointerEvents: 'none',
                          }}
                        >
                          <PrintDocPageRenderer page={pg} />
                        </div>
                        {isDropTarget && (
                          <div
                            style={{
                              position: 'absolute',
                              inset: 0,
                              background: 'rgba(37, 99, 235, 0.08)',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              pointerEvents: 'none',
                              zIndex: 20,
                            }}
                          >
                            <span
                              style={{
                                background: '#2563eb',
                                color: '#ffffff',
                                padding: '0.45rem 0.9rem',
                                borderRadius: '999px',
                                fontSize: '0.8rem',
                                fontWeight: 800,
                                boxShadow: '0 6px 20px rgba(37, 99, 235, 0.35)',
                              }}
                            >
                              ទម្លាក់ទីនេះដើម្បីផ្លាស់មកទំព័រទី {stackIdx + 1}
                            </span>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                </div>
              );
            });
          })()}
        </div>
      </div>
    </div>
  );

  if (isFullScreen && typeof document !== 'undefined') {
    return createPortal(editorShell, document.body);
  }
  return editorShell;
}

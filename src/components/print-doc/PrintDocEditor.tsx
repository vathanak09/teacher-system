"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AppIcon } from '@/components/AppIcons';
import { settingsService } from '@/services/db';
import {
  BUILTIN_RICH_FONT_CHOICES,
  formatLocalFontFamilyCss,
} from '@/components/scores/certificateRichText';
import {
  GOOGLE_FONT_CATALOG,
  ensureGoogleFontsInHtmlLoaded,
  extractPrimaryFontName,
  formatFontFamilyCss,
  loadGoogleFontFamily,
  loadLocalPcFonts,
  sanitizeFontName,
} from '@/utils/editorFonts';
import {
  MultiLangTypographyConfig,
  applyLangTypographyToSelection,
  buildLangTypographyCssVars,
  clearLangTypographyFromSelection,
  createDefaultLangTypography,
  hasActiveLangTypography,
  loadLangTypographyFonts,
  normalizeMultiLangTypography,
  stripLangSpansFromRoot,
  tagLangSpansInRoot,
} from '@/utils/langTypography';
import MultiLangTypographyPanel from '@/components/MultiLangTypographyPopover';
import EmojiSvgPickerPopover from './EmojiSvgPickerPopover';
import {
  FloatingRepeatRole,
  HEADER_FOOTER_TOKEN_DEFS,
  HeaderFooterAlign,
  HeaderFooterDividerStyle,
  HeaderFooterTokenContext,
  LessonPrintPage,
  PageBorderStyle,
  PageNumberFormat,
  PageNumberPosition,
  PRINT_TEMPLATE_LIST,
  PRINT_TEMPLATE_MAP,
  PrintDocStylePreset,
  PrintDocumentGroup,
  PrintFloatingElement,
  PrintOrientation,
  PrintTemplateId,
  STARTER_TEMPLATES,
  WatermarkLayout,
  WatermarkType,
  applyStylePresetToPage,
  applyStylePresetTypographyToHtml,
  createContinuationPrintPage,
  createDefaultPrintPage,
  createFloatingElement,
  extractStylePresetFromPage,
  flattenPrintDocumentGroups,
  generateFloatingElementId,
  generatePrintPageId,
  getA4TilingSpec,
  getPageDimensions,
  groupPrintPagesIntoDocuments,
  normalizePrintDocStylePresetsList,
  resolveHeaderFooterTokens,
  serializePrintDocStylePresetsForDb,
} from './printDocTypes';
import {
  canDeletePreset,
  canEditPrintPage,
  isUserPostOwner,
  stampPrintPageOwner,
} from './printDocPermissions';
import {
  PRINT_ZOOM_MAX,
  PRINT_ZOOM_MIN,
  PRINT_ZOOM_PRESETS,
  stepPrintZoom,
  usePinchAndWheelZoom,
} from './printDocZoom';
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
  PrintPageFooterBand,
  PrintPageHeaderBand,
  PrintPageWatermarkLayer,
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
  charOffsetsToRange,
  clearInlineFormattingOnSelection,
  deleteCharRangeInContainer,
  deleteTableColumn,
  deleteTableRow,
  equalizeTableColumns,
  extractHtmlAndTextInCharRange,
  getActiveRange,
  getActiveTableContext,
  getCaretOffsetFromClientPoint,
  getContainerTextLength,
  insertHtmlAtCaret,
  isRangeValidInRoot,
  mergeTableCellDown,
  mergeTableCellRight,
  pointToCharOffset,
  restoreRange,
  runDomMutationInSandbox,
  splitTableCell,
  toggleInlineFormatOnSelection,
  toggleListOnSelection,
  toggleTableHeaderRow,
} from './printDocDomCommands';

interface CrossPagePoint {
  pageId: string;
  charOffset: number;
}

interface CrossPageSlice {
  pageId: string;
  pageIndex: number;
  startChar: number;
  endChar: number;
  text: string;
}

interface CrossPageSelectionState {
  anchor: CrossPagePoint;
  focus: CrossPagePoint;
  slices: CrossPageSlice[];
  previewText: string;
  totalChars: number;
  startPageNumber: number;
  endPageNumber: number;
}

export interface PrintDocEditorProps {
  pages: LessonPrintPage[];
  onChange: (pages: LessonPrintPage[]) => void;
  postTitle?: string;
  postCode?: string;
  userRole?: string;
  userId?: string;
  userName?: string;
  isPostOwner?: boolean;
  postAuthorName?: string;
  onQuickSave?: (pages: LessonPrintPage[], dirtyDocIds?: string[]) => Promise<void> | void;
  onOpenPrintPreview?: (activeDocId?: string) => void;
}

const FLOATING_CLIPBOARD_MARKER = '__BSIS_FLOATING_CLIP__:';
const STYLE_PRESETS_STORAGE_KEY = 'bsis_print_doc_style_presets_v1';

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
  | 'watermark'
  | 'stylePresets'
  | 'starter'
  | 'fontSize'
  | 'moreFonts'
  | 'langTypography'
  | 'emojiSvg';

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

interface PopoverKeyboardHandlers {
  onMouseDownCapture: (e: React.MouseEvent<HTMLElement>) => void;
  onPointerDownCapture: (e: React.PointerEvent<HTMLElement>) => void;
  onClick: (e: React.MouseEvent<HTMLElement>) => void;
  onChange: (e: React.FormEvent<HTMLElement>) => void;
  onBackdropCloseRestore?: () => void;
}

const PopoverKeyboardContext = createContext<PopoverKeyboardHandlers | null>(null);

function ResponsivePopoverPanel({
  open,
  isMobile,
  onClose,
  desktopStyle,
  panelRef,
  children,
}: {
  open: boolean;
  isMobile: boolean;
  onClose: () => void;
  desktopStyle?: React.CSSProperties;
  panelRef?: React.Ref<HTMLDivElement>;
  children: React.ReactNode;
}) {
  const kbHandlers = useContext(PopoverKeyboardContext);
  if (!open) return null;
  if (!isMobile) {
    return (
      <div ref={panelRef} style={{ ...popoverStyle, ...desktopStyle }}>
        {children}
      </div>
    );
  }
  if (typeof document === 'undefined') return null;
  return createPortal(
    <div
      className="bsis-mobile-popover-backdrop"
      onMouseDownCapture={(e) => {
        if ((e.target as HTMLElement | null)?.classList?.contains('bsis-mobile-popover-backdrop')) {
          e.preventDefault();
        }
      }}
      onPointerDownCapture={(e) => kbHandlers?.onPointerDownCapture(e)}
      onClick={() => {
        onClose();
        kbHandlers?.onBackdropCloseRestore?.();
      }}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 10045,
        background: 'rgba(15, 23, 42, 0.42)',
        backdropFilter: 'blur(2px)',
        display: 'flex',
        alignItems: 'flex-end',
        justifyContent: 'center',
        padding: '0.5rem',
      }}
    >
      <div
        ref={panelRef}
        className="bsis-mobile-popover-sheet"
        onMouseDownCapture={(e) => kbHandlers?.onMouseDownCapture(e)}
        onPointerDownCapture={(e) => kbHandlers?.onPointerDownCapture(e)}
        onClick={(e) => {
          e.stopPropagation();
          kbHandlers?.onClick(e);
        }}
        onChange={(e) => kbHandlers?.onChange(e)}
        onMouseDown={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: '540px',
          maxHeight: '78dvh',
          overflowY: 'auto',
          WebkitOverflowScrolling: 'touch',
          background: '#ffffff',
          color: '#0f172a',
          borderRadius: '18px 18px 14px 14px',
          border: '1px solid #cbd5e1',
          boxShadow: '0 -12px 40px rgba(15, 23, 42, 0.28)',
          padding: '0.55rem 0.9rem calc(1rem + env(safe-area-inset-bottom, 0px))',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: '0.5rem',
            paddingBottom: '0.35rem',
            borderBottom: '1px solid #f1f5f9',
          }}
        >
          <span
            style={{
              width: '38px',
              height: '4px',
              borderRadius: '999px',
              background: '#cbd5e1',
              marginLeft: 'calc(50% - 19px)',
            }}
          />
          <button
            type="button"
            onClick={onClose}
            style={{
              border: '1px solid #e2e8f0',
              background: '#f8fafc',
              color: '#475569',
              borderRadius: '999px',
              padding: '0.2rem 0.6rem',
              fontSize: '0.75rem',
              fontWeight: 700,
              cursor: 'pointer',
              minHeight: '30px',
            }}
          >
            បិទ ✕
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body
  );
}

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
  userRole,
  userId,
  userName,
  isPostOwner,
  postAuthorName,
  onQuickSave,
  onOpenPrintPreview,
}: PrintDocEditorProps) {
  const [activePageId, setActivePageId] = useState<string>(() => pages[0]?.id || '');
  const [openPopover, setOpenPopover] = useState<OpenPopover>(null);
  const [zoomMode, setZoomMode] = useState<'auto' | number>('auto');
  const [canvasContainerWidth, setCanvasContainerWidth] = useState<number>(820);
  const [resolvedUser, setResolvedUser] = useState<{
    role: string;
    userId: string;
    authorName: string;
  }>(() => ({
    role: userRole || '',
    userId: userId || '',
    authorName: userName || '',
  }));

  useEffect(() => {
    let nextRole = userRole || '';
    let nextUid = userId || '';
    let nextName = userName || '';
    if (typeof window !== 'undefined') {
      if (!nextRole) nextRole = localStorage.getItem('userRole') || '';
      if (!nextUid) nextUid = localStorage.getItem('userId') || '';
      if (!nextName) nextName = localStorage.getItem('authorName') || '';
    }
    setResolvedUser({ role: nextRole, userId: nextUid, authorName: nextName });
  }, [userRole, userId, userName]);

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
  const [activeWordSpacingPx, setActiveWordSpacingPx] = useState<number>(0);
  const [activeParaGapPt, setActiveParaGapPt] = useState<number>(4);
  const [activeBlockStyle, setActiveBlockStyle] = useState<
    Parameters<typeof applyHeadingFormat>[2]
  >('p');
  const [langTypoDraft, setLangTypoDraft] = useState<MultiLangTypographyConfig>(() => ({
    ...createDefaultLangTypography('pt'),
    enabled: true,
  }));
  const [floatingLangDraft, setFloatingLangDraft] = useState<MultiLangTypographyConfig | null>(null);
  const [customFontInput, setCustomFontInput] = useState<string>('');
  const [moreFontTab, setMoreFontTab] = useState<'google' | 'pc'>('google');
  const [moreFontSearch, setMoreFontSearch] = useState<string>('');
  const [customGoogleFontInput, setCustomGoogleFontInput] = useState<string>('');
  const [localPcFonts, setLocalPcFonts] = useState<string[]>([]);
  const [localPcFontsLoading, setLocalPcFontsLoading] = useState<boolean>(false);
  const [localPcFontsError, setLocalPcFontsError] = useState<string | null>(null);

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

  // Reusable Page Formatting & Layout Style Presets (saved to Firestore + localStorage)
  const [stylePresets, setStylePresets] = useState<PrintDocStylePreset[]>([]);
  const [selectedStylePresetId, setSelectedStylePresetId] = useState<string | null>(null);
  const [stylePresetNameInput, setStylePresetNameInput] = useState<string>('');
  const [presetIncludeHF, setPresetIncludeHF] = useState<boolean>(true);
  const [presetSyncContentTypography, setPresetSyncContentTypography] = useState<boolean>(true);
  const [stylePresetSaving, setStylePresetSaving] = useState<boolean>(false);

  // Header / Footer / Page Number popover UI state
  const [hfTab, setHfTab] = useState<'header' | 'footer' | 'pageNumber'>('header');
  const [hfUploadTarget, setHfUploadTarget] = useState<
    'headerBand' | 'footerBand' | 'headerFloat' | 'footerFloat' | 'watermarkImage' | null
  >(null);
  const [isUploadingHfImage, setIsUploadingHfImage] = useState<boolean>(false);
  const hfFileInputRef = useRef<HTMLInputElement | null>(null);

  // Floating draggable elements & auto-flow nested continuation state
  const [selectedFloatingId, setSelectedFloatingId] = useState<string | null>(null);
  const [imageInsertAsFloating, setImageInsertAsFloating] = useState<boolean>(true);
  const [calloutInsertAsFloating, setCalloutInsertAsFloating] = useState<boolean>(true);
  const [autoFlowToast, setAutoFlowToast] = useState<string | null>(null);
  const [selectedTextPreview, setSelectedTextPreview] = useState<string>('');
  const [crossPageSelection, setCrossPageSelection] = useState<CrossPageSelectionState | null>(null);
  const [touchCrossAnchor, setTouchCrossAnchor] = useState<CrossPagePoint | null>(null);

  // Full-screen edit mode, cross-page floating drag/copy-paste, and MS Word Format Brush
  const [isFullScreen, setIsFullScreen] = useState<boolean>(false);
  const [copiedFloatingElement, setCopiedFloatingElement] = useState<PrintFloatingElement | null>(null);
  const [crossPageDropTargetId, setCrossPageDropTargetId] = useState<string | null>(null);
  const [renamingDocId, setRenamingDocId] = useState<string | null>(null);
  const [renamingDocTitle, setRenamingDocTitle] = useState<string>('');
  const [isDraggingFloating, setIsDraggingFloating] = useState<boolean>(false);
  const [formatBrushMode, setFormatBrushMode] = useState<'off' | 'once' | 'locked'>('off');
  const [formatBrushStyle, setFormatBrushStyle] = useState<FormatBrushStyle | null>(null);
  const [formatBrushFloatingStyle, setFormatBrushFloatingStyle] =
    useState<Partial<PrintFloatingElement> | null>(null);

  // Refs
  const editorShellRef = useRef<HTMLDivElement | null>(null);
  const editorRef = useRef<HTMLDivElement | null>(null);
  const canvasWrapRef = useRef<HTMLDivElement | null>(null);
  const isKeyboardIntendedRef = useRef<boolean>(false);
  const lastKeepKeyboardAtRef = useRef<number>(0);
  const keyboardTargetRef = useRef<'doc' | 'floating'>('doc');
  const activeFloatingBodyRef = useRef<{ elementId: string; dom: HTMLDivElement } | null>(null);
  const savedFloatingRangeRef = useRef<Range | null>(null);
  const headerInputRef = useRef<HTMLInputElement | null>(null);
  const footerInputRef = useRef<HTMLInputElement | null>(null);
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
  const pendingCaretOffsetRef = useRef<{
    pageId: string;
    startChar: number;
    endChar?: number;
    skipFocus?: boolean;
  } | null>(null);
  const crossPageSelectionRef = useRef<CrossPageSelectionState | null>(null);
  const crossDragCleanupRef = useRef<(() => void) | null>(null);
  const crossAutoScrollTimerRef = useRef<number | null>(null);
  const touchHoldActiveRef = useRef<boolean>(false);
  const touchHoldJustEndedAtRef = useRef<number>(0);

  // Undo / Redo history per pageId
  const historyRef = useRef<Record<string, { stack: string[]; index: number }>>({});
  const lastLoadedPageKeyRef = useRef<string>('');
  const typingTimerRef = useRef<number | null>(null);

  // Load & subscribe to reusable Print Document Style Presets (localStorage + Firestore global settings)
  useEffect(() => {
    if (typeof window !== 'undefined') {
      try {
        const raw = localStorage.getItem(STYLE_PRESETS_STORAGE_KEY);
        if (raw) {
          const parsed = normalizePrintDocStylePresetsList(JSON.parse(raw));
          if (parsed.length > 0) setStylePresets(parsed);
        }
      } catch {
        // ignore storage errors
      }
    }

    const unsub = settingsService.subscribeOne('printDocStylePresets', (data: any) => {
      if (data && Array.isArray(data.presets)) {
        const normalized = normalizePrintDocStylePresetsList(data.presets);
        setStylePresets(normalized);
        if (typeof window !== 'undefined') {
          try {
            localStorage.setItem(STYLE_PRESETS_STORAGE_KEY, JSON.stringify(normalized));
          } catch {
            // ignore
          }
        }
      }
    });

    return () => {
      unsub();
    };
  }, []);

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

  const documentGroups: PrintDocumentGroup[] = useMemo(
    () => groupPrintPagesIntoDocuments(pages),
    [pages]
  );

  const activeDocId = useMemo(
    () => activePage?.parentPageId || activePage?.id || documentGroups[0]?.docId || '',
    [activePage, documentGroups]
  );

  const activeDocGroup = useMemo(
    () => documentGroups.find((g) => g.docId === activeDocId) || documentGroups[0] || null,
    [documentGroups, activeDocId]
  );

  const activeDocPages = useMemo(
    () => (activeDocGroup ? activeDocGroup.pages : activePage ? [activePage] : []),
    [activeDocGroup, activePage]
  );

  const isPostOwnerResolved = useMemo(() => {
    if (typeof isPostOwner === 'boolean') return isPostOwner;
    if (postAuthorName) {
      return isUserPostOwner({ author: postAuthorName }, resolvedUser);
    }
    return false;
  }, [isPostOwner, postAuthorName, resolvedUser]);

  const canManagePresetsDelete = useMemo(
    () => canDeletePreset({ role: resolvedUser.role }),
    [resolvedUser.role]
  );

  const isPageEditable = useCallback(
    (pg: LessonPrintPage | null | undefined) => {
      if (!pg) return false;
      if (!resolvedUser.role) return true;
      return canEditPrintPage(pg, isPostOwnerResolved, resolvedUser);
    },
    [isPostOwnerResolved, resolvedUser]
  );

  const isActivePageEditable = useMemo(
    () => isPageEditable(activePage),
    [activePage, isPageEditable]
  );

  const editorTokenContext: HeaderFooterTokenContext = useMemo(
    () => ({
      postTitle,
      postCode,
      printPageName: activePage?.title || activeDocGroup?.title,
      docName: activeDocGroup?.title || activePage?.title,
      authorName: activePage?.createdByName || postAuthorName || resolvedUser.authorName,
    }),
    [
      activeDocGroup?.title,
      activePage?.createdByName,
      activePage?.title,
      postAuthorName,
      postCode,
      postTitle,
      resolvedUser.authorName,
    ]
  );

  const earlyDims = useMemo(
    () =>
      activePage
        ? getPageDimensions(activePage.template, activePage.orientation)
        : getPageDimensions('a4', 'portrait'),
    [activePage]
  );

  const effectiveZoom =
    zoomMode === 'auto'
      ? Math.min(1, Math.max(0.32, canvasContainerWidth / earlyDims.widthPx))
      : zoomMode;

  const getSelectedFloatingDom = useCallback(
    (targetId: string | null | undefined): HTMLDivElement | null => {
      if (!targetId) return null;
      if (
        activeFloatingBodyRef.current?.elementId === targetId &&
        activeFloatingBodyRef.current.dom.isConnected
      ) {
        return activeFloatingBodyRef.current.dom;
      }
      if (canvasWrapRef.current) {
        const found = canvasWrapRef.current.querySelector<HTMLDivElement>(
          `[data-floating-editable-id="${targetId}"]`
        );
        if (found) {
          activeFloatingBodyRef.current = { elementId: targetId, dom: found };
          return found;
        }
      }
      return null;
    },
    []
  );

  const restoreEditorKeyboardIfActive = useCallback(
    (explicitRange?: Range | null) => {
      if (!isActivePageEditable || !isKeyboardIntendedRef.current) return;
      if (typeof document === 'undefined') return;
      const activeEl = document.activeElement as HTMLElement | null;
      if (
        activeEl &&
        (activeEl.tagName === 'INPUT' ||
          activeEl.tagName === 'TEXTAREA' ||
          activeEl.tagName === 'SELECT')
      ) {
        return;
      }

      if (keyboardTargetRef.current === 'floating') {
        const floatEl = (activePage?.floatingItems || []).find(
          (fi) => fi.id === selectedFloatingId
        );
        if (floatEl && floatEl.kind !== 'image') {
          const floatDom = getSelectedFloatingDom(floatEl.id);
          if (floatDom) {
            if (document.activeElement !== floatDom) {
              try {
                floatDom.focus({ preventScroll: true });
              } catch {
                floatDom.focus();
              }
            }
            const rangeToRestore = explicitRange || savedFloatingRangeRef.current;
            if (rangeToRestore && isRangeValidInRoot(floatDom, rangeToRestore)) {
              const sel = window.getSelection();
              const liveRange = sel && sel.rangeCount > 0 ? sel.getRangeAt(0) : null;
              const alreadySame =
                liveRange &&
                liveRange.startContainer === rangeToRestore.startContainer &&
                liveRange.startOffset === rangeToRestore.startOffset &&
                liveRange.endContainer === rangeToRestore.endContainer &&
                liveRange.endOffset === rangeToRestore.endOffset;
              if (!alreadySame) {
                restoreRange(rangeToRestore);
              }
            }
            return;
          }
        }
      }

      const el = editorRef.current;
      if (!el) return;
      if (activeEl && activeEl !== el && Boolean(activeEl.closest('[data-floating-box]'))) {
        return;
      }
      if (document.activeElement !== el) {
        try {
          el.focus({ preventScroll: true });
        } catch {
          el.focus();
        }
      }
      const rangeToRestore = explicitRange || savedRangeRef.current;
      if (rangeToRestore && isRangeValidInRoot(el, rangeToRestore)) {
        const sel = window.getSelection();
        const liveRange = sel && sel.rangeCount > 0 ? sel.getRangeAt(0) : null;
        const alreadySame =
          liveRange &&
          liveRange.startContainer === rangeToRestore.startContainer &&
          liveRange.startOffset === rangeToRestore.startOffset &&
          liveRange.endContainer === rangeToRestore.endContainer &&
          liveRange.endOffset === rangeToRestore.endOffset;
        if (!alreadySame) {
          restoreRange(rangeToRestore);
        }
      }
    },
    [activePage?.floatingItems, getSelectedFloatingDom, isActivePageEditable, selectedFloatingId]
  );

  // Clear keyboard-intent when user deliberately taps outside the PrintDocEditor shell & its portaled popovers
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onGlobalPointerDown = (e: Event) => {
      if (!isKeyboardIntendedRef.current) return;
      const target = e.target as Node | null;
      if (!target) return;
      const el = target as Element | null;
      if (editorShellRef.current?.contains(target)) return;
      if (el?.closest?.('.bsis-mobile-popover-backdrop, .bsis-mobile-popover-sheet')) return;
      if (starterPopoverRef.current?.contains(target)) return;
      isKeyboardIntendedRef.current = false;
      lastKeepKeyboardAtRef.current = 0;
    };
    document.addEventListener('pointerdown', onGlobalPointerDown, true);
    return () => document.removeEventListener('pointerdown', onGlobalPointerDown, true);
  }, []);

  const handleShellPointerDownCapture = useCallback((e: React.PointerEvent<HTMLElement>) => {
    const target = e.target as HTMLElement | null;
    if (!target) return;
    if (target.closest('input, textarea, [data-bsis-no-refocus="true"]')) {
      isKeyboardIntendedRef.current = false;
      return;
    }
    if (target.closest('[data-floating-editable-id]')) {
      keyboardTargetRef.current = 'floating';
      lastKeepKeyboardAtRef.current = Date.now();
      return;
    }
    if (target.closest('[data-floating-box]')) {
      // Tapping drag handle / box frame without focusing editable body
      return;
    }
    if (target.closest('.bsis-print-doc-content')) {
      keyboardTargetRef.current = 'doc';
      lastKeepKeyboardAtRef.current = Date.now();
      return;
    }
    if (isKeyboardIntendedRef.current) {
      lastKeepKeyboardAtRef.current = Date.now();
    }
  }, []);

  const handleShellMouseDownCapture = useCallback((e: React.MouseEvent<HTMLElement>) => {
    const target = e.target as HTMLElement | null;
    if (!target) return;
    if (
      target.closest(
        '[data-floating-editable-id], .bsis-print-doc-content, input, textarea, [data-floating-box], [data-bsis-no-refocus="true"]'
      )
    ) {
      return;
    }
    if (target.closest('select, option')) {
      if (isKeyboardIntendedRef.current) {
        lastKeepKeyboardAtRef.current = Date.now();
      }
      return;
    }
    const closestLabel = target.closest('label');
    if (
      closestLabel &&
      closestLabel.querySelector('input[type="checkbox"], input[type="radio"]')
    ) {
      return;
    }
    if (
      isKeyboardIntendedRef.current ||
      target.closest('button, [role="button"], label, .bsis-touch-ribbon')
    ) {
      lastKeepKeyboardAtRef.current = Date.now();
      e.preventDefault();
    }
  }, []);

  const handleShellClickBubble = useCallback(
    (e: React.MouseEvent<HTMLElement>) => {
      const target = e.target as HTMLElement | null;
      if (!target || !isKeyboardIntendedRef.current) return;
      if (
        target.closest(
          '[data-floating-editable-id], .bsis-print-doc-content, input, textarea, select, option, label, [data-floating-box], [data-bsis-no-refocus="true"], [data-bsis-popover-toggle="true"]'
        )
      ) {
        return;
      }
      lastKeepKeyboardAtRef.current = Date.now();
      restoreEditorKeyboardIfActive();
    },
    [restoreEditorKeyboardIfActive]
  );

  const handleShellChangeBubble = useCallback(
    (e: React.FormEvent<HTMLElement>) => {
      const target = e.target as HTMLElement | null;
      if (!target || target.tagName !== 'SELECT' || !isKeyboardIntendedRef.current) return;
      lastKeepKeyboardAtRef.current = Date.now();
      restoreEditorKeyboardIfActive();
      if (typeof window !== 'undefined') {
        window.requestAnimationFrame(() => restoreEditorKeyboardIfActive());
      }
    },
    [restoreEditorKeyboardIfActive]
  );

  const popoverKeyboardHandlers = useMemo<PopoverKeyboardHandlers>(
    () => ({
      onMouseDownCapture: handleShellMouseDownCapture,
      onPointerDownCapture: handleShellPointerDownCapture,
      onClick: handleShellClickBubble,
      onChange: handleShellChangeBubble,
      onBackdropCloseRestore: () => {
        lastKeepKeyboardAtRef.current = Date.now();
        restoreEditorKeyboardIfActive();
      },
    }),
    [
      handleShellChangeBubble,
      handleShellClickBubble,
      handleShellMouseDownCapture,
      handleShellPointerDownCapture,
      restoreEditorKeyboardIfActive,
    ]
  );

  usePinchAndWheelZoom({
    containerRef: canvasWrapRef,
    effectiveZoom,
    setZoomMode,
    enabled: Boolean(activePage),
    onPinchStart: () => {
      lastKeepKeyboardAtRef.current = Date.now();
    },
    onPinchEnd: () => {
      lastKeepKeyboardAtRef.current = Date.now();
      restoreEditorKeyboardIfActive();
    },
    onWheelZoom: () => {
      lastKeepKeyboardAtRef.current = Date.now();
    },
  });

  const getActiveDocPagesFromRef = useCallback(
    (sourcePages: LessonPrintPage[] = pagesRef.current, targetPageId?: string): LessonPrintPage[] => {
      const refPage =
        (targetPageId ? sourcePages.find((p) => p.id === targetPageId) : null) ||
        sourcePages.find((p) => p.id === activePageId) ||
        sourcePages[0];
      if (!refPage) return [];
      const rootId = refPage.parentPageId || refPage.id;
      return sourcePages.filter((p) => p.id === rootId || p.parentPageId === rootId);
    },
    [activePageId]
  );

  // Snapshot of last saved per-document JSON to compute dirtyDocIds accurately on Quick Save
  const lastSavedGroupJsonRef = useRef<Map<string, string>>(
    new Map(
      groupPrintPagesIntoDocuments(pages).map((g) => [g.docId, JSON.stringify(g.pages)])
    )
  );

  const selectedFloatingElement = useMemo(
    () => (activePage?.floatingItems || []).find((el) => el.id === selectedFloatingId) || null,
    [activePage?.floatingItems, selectedFloatingId]
  );

  useEffect(() => {
    setFloatingLangDraft(null);
  }, [selectedFloatingId]);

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

  // Close popovers when tapping/clicking outside toolbar, mobile bottom-sheet backdrop, or starter popover
  useEffect(() => {
    if (!openPopover) return;
    const handleOutside = (e: Event) => {
      const target = e.target as Node | null;
      if (!target) return;
      const el = target as Element | null;
      if (el?.closest?.('.bsis-mobile-popover-backdrop')) return;
      if (toolbarWrapRef.current?.contains(target)) return;
      if (starterBtnRef.current?.contains(target)) return;
      if (starterPopoverRef.current?.contains(target)) return;
      setOpenPopover(null);
    };
    document.addEventListener('pointerdown', handleOutside);
    return () => document.removeEventListener('pointerdown', handleOutside);
  }, [openPopover]);

  const syncSinglePageHighlight = useCallback((range: Range | null) => {
    if (crossPageSelectionRef.current) return;
    if (typeof window === 'undefined' || typeof CSS === 'undefined') return;
    const cssAny = CSS as any;
    const HighlightCtor = (window as any).Highlight;
    if (!cssAny?.highlights) return;
    if (!range || range.collapsed || !HighlightCtor) {
      try {
        cssAny.highlights.delete('bsis-cross-sel');
      } catch {
        // ignore
      }
      return;
    }
    try {
      cssAny.highlights.set('bsis-cross-sel', new HighlightCtor(range));
    } catch {
      // ignore
    }
  }, []);

  // Continuously track text selection on mobile (Android Chrome & iOS Safari fire
  // `selectionchange` — NOT mouseup/keyup — when dragging selection handles!).
  // Never clear `lastExpandedRangeRef` here on blur/collapse so tapping any toolbar button,
  // mobile bottom-sheet popover, or native <select> preserves the user's selected text.
  useEffect(() => {
    const handleSelectionChange = () => {
      if (touchHoldActiveRef.current) return;
      const root = editorRef.current;
      const sel = window.getSelection();
      if (!sel || sel.rangeCount === 0) return;
      const r = sel.getRangeAt(0);
      if (root && isRangeValidInRoot(root, r)) {
        savedRangeRef.current = r.cloneRange();
        if (!r.collapsed && r.toString().length > 0) {
          lastExpandedRangeRef.current = r.cloneRange();
          const preview = r.toString().replace(/\s+/g, ' ').trim();
          setSelectedTextPreview(preview.length > 22 ? `${preview.slice(0, 22)}…` : preview);
          if (window.innerWidth < 860) {
            syncSinglePageHighlight(r);
          }
        }
        return;
      }

      // If browser native long-press selected text inside an inactive page, promote it to active selection
      if (!r.collapsed && r.toString().trim().length > 0) {
        const startEl =
          r.startContainer.nodeType === Node.ELEMENT_NODE
            ? (r.startContainer as HTMLElement)
            : r.startContainer.parentElement;
        const pageContent = startEl?.closest?.('[data-page-content-id]') as HTMLElement | null;
        const pid = pageContent?.getAttribute('data-page-content-id');
        if (pid && pageContent && pageContent.contains(r.endContainer)) {
          const startChar = pointToCharOffset(pageContent, r.startContainer, r.startOffset);
          const endChar = pointToCharOffset(pageContent, r.endContainer, r.endOffset);
          if (endChar > startChar) {
            pendingCaretOffsetRef.current = {
              pageId: pid,
              startChar,
              endChar,
              skipFocus: window.innerWidth < 860,
            };
            setActivePageId(pid);
          }
        }
      }
    };
    document.addEventListener('selectionchange', handleSelectionChange);
    return () => document.removeEventListener('selectionchange', handleSelectionChange);
  }, [syncSinglePageHighlight]);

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
      if (!activePage || !isActivePageEditable) return;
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
        'paragraphSpacingPt',
        'langTypography',
        'textColor',
        'backgroundColor',
        'borderStyle',
        'borderColor',
        'borderWidthPt',
        'showHeader',
        'headerText',
        'headerAlign',
        'headerTextColor',
        'headerFontSizePt',
        'headerImageUrl',
        'headerImageHeightMm',
        'headerImagePosition',
        'headerDividerStyle',
        'headerDividerColor',
        'headerDividerWidthPt',
        'showFooter',
        'footerText',
        'footerAlign',
        'footerTextColor',
        'footerFontSizePt',
        'footerImageUrl',
        'footerImageHeightMm',
        'footerImagePosition',
        'footerDividerStyle',
        'footerDividerColor',
        'footerDividerWidthPt',
        'showPageNumber',
        'pageNumberPosition',
        'pageNumberFormat',
        'pageNumberStart',
        'pageNumberColor',
        'pageNumberFontSizePt',
        'hidePageNumberOnFirst',
        'watermarkEnabled',
        'watermarkType',
        'watermarkText',
        'watermarkImageUrl',
        'watermarkColor',
        'watermarkOpacity',
        'watermarkFontSizePt',
        'watermarkImageWidthMm',
        'watermarkRotationDeg',
        'watermarkLayout',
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
    [activePage, isActivePageEditable, onChange]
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
        activePage.paragraphSpacingPt ?? '',
        activePage.langTypography ? JSON.stringify(activePage.langTypography) : '',
        activePage.fontFamily,
        activePage.marginTopMm,
        activePage.marginRightMm,
        activePage.marginBottomMm,
        activePage.marginLeftMm,
        activePage.pageColumns,
        activePage.pageColumnGapMm,
        activePage.pageColumnRule ? '1' : '0',
        activePage.showHeader
          ? `${activePage.headerText || ''}:${activePage.headerImageUrl || ''}:${activePage.headerImageHeightMm || 8}:${activePage.headerDividerStyle || 'solid'}`
          : '',
        activePage.showFooter
          ? `${activePage.footerText || ''}:${activePage.footerImageUrl || ''}:${activePage.footerImageHeightMm || 7}:${activePage.footerDividerStyle || 'solid'}`
          : '',
        activePage.showPageNumber ? `${activePage.pageNumberPosition || 'footer-right'}` : '',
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
      setActiveWordSpacingPx(0);
      setActiveTextColor(activePage.textColor || '#0f172a');
      setActiveParaGapPt(activePage.paragraphSpacingPt ?? 4);
      ensureGoogleFontsInHtmlLoaded(`${activePage.fontFamily ? `font-family: ${activePage.fontFamily};` : ''} ${activePage.html || ''}`);
      loadLangTypographyFonts(activePage.langTypography);
      clearRememberedSelection();
      setOpenPopover(null);
      if (!historyRef.current[activePage.id]) {
        historyRef.current[activePage.id] = {
          stack: [activePage.html || '<p><br /></p>'],
          index: 0,
        };
      }
      if (pendingCaretOffsetRef.current?.pageId === activePage.id) {
        const pending = pendingCaretOffsetRef.current;
        pendingCaretOffsetRef.current = null;
        window.requestAnimationFrame(() => {
          const el = editorRef.current;
          if (!el) return;
          const r = charOffsetsToRange(el, pending.startChar, pending.endChar ?? pending.startChar);
          if (!pending.skipFocus) {
            el.focus({ preventScroll: true });
          }
          if (r) {
            if (!pending.skipFocus) {
              restoreRange(r);
            } else {
              syncSinglePageHighlight(r);
            }
            rememberRange(r, r.collapsed);
          }
          syncSelectionContext();
        });
      } else if (focusEndOnPageIdRef.current === activePage.id) {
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
    (recordHistory = true, extraPagePatch?: Partial<LessonPrintPage>) => {
      if (!editorRef.current || !activePage) return;
      const cleanHtml = stripEditorMarkers(editorRef.current.innerHTML);
      if (recordHistory) {
        pushHistorySnapshot(activePage.id, cleanHtml);
      }
      if (cleanHtml !== activePage.html || (extraPagePatch && Object.keys(extraPagePatch).length > 0)) {
        updateActivePage({ ...(extraPagePatch || {}), html: cleanHtml });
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

  const rememberRange = useCallback(
    (range: Range | null, allowClearExpanded = false) => {
      const root = editorRef.current;
      if (range && isRangeValidInRoot(root, range)) {
        savedRangeRef.current = range.cloneRange();
        if (!range.collapsed && range.toString().length > 0) {
          lastExpandedRangeRef.current = range.cloneRange();
          const preview = range.toString().replace(/\s+/g, ' ').trim();
          setSelectedTextPreview(preview.length > 22 ? `${preview.slice(0, 22)}…` : preview);
          if (typeof window !== 'undefined' && window.innerWidth < 860 && !crossPageSelectionRef.current) {
            syncSinglePageHighlight(range);
            if (document.activeElement !== root) {
              try {
                window.getSelection()?.removeAllRanges();
              } catch {
                // ignore
              }
            }
          }
          return;
        }
      }
      if (allowClearExpanded) {
        lastExpandedRangeRef.current = null;
        setSelectedTextPreview('');
        if (!crossPageSelectionRef.current) {
          syncSinglePageHighlight(null);
        }
      }
    },
    [syncSinglePageHighlight]
  );

  const clearRememberedSelection = useCallback(() => {
    if (savedRangeRef.current) {
      try {
        savedRangeRef.current.collapse(false);
      } catch {
        // ignore
      }
    }
    lastExpandedRangeRef.current = null;
    setSelectedTextPreview('');
    if (!crossPageSelectionRef.current) {
      syncSinglePageHighlight(null);
    }
    const sel = typeof window !== 'undefined' ? window.getSelection() : null;
    if (sel) {
      try {
        if (
          isKeyboardIntendedRef.current &&
          savedRangeRef.current &&
          isRangeValidInRoot(editorRef.current, savedRangeRef.current)
        ) {
          sel.removeAllRanges();
          sel.addRange(savedRangeRef.current);
        } else {
          sel.removeAllRanges();
        }
      } catch {
        // ignore
      }
    }
  }, [syncSinglePageHighlight]);

  const findPageContentElement = useCallback((pageId: string): HTMLElement | null => {
    const wrap = canvasWrapRef.current;
    if (!wrap) return null;
    const candidates = wrap.querySelectorAll<HTMLElement>('[data-page-content-id]');
    for (let i = 0; i < candidates.length; i++) {
      if (candidates[i].getAttribute('data-page-content-id') === pageId) {
        return candidates[i];
      }
    }
    return null;
  }, []);

  const syncCrossPageCssHighlight = useCallback(
    (selState: CrossPageSelectionState | null) => {
      if (typeof window === 'undefined' || typeof CSS === 'undefined') return;
      const cssAny = CSS as any;
      const HighlightCtor = (window as any).Highlight;
      if (!cssAny?.highlights) return;
      if (!selState || !HighlightCtor) {
        try {
          cssAny.highlights.delete('bsis-cross-sel');
        } catch {
          // ignore
        }
        return;
      }
      const ranges: Range[] = [];
      for (const slice of selState.slices) {
        if (slice.endChar <= slice.startChar) continue;
        const container = findPageContentElement(slice.pageId);
        if (!container) continue;
        const r = charOffsetsToRange(container, slice.startChar, slice.endChar);
        if (r && !r.collapsed) {
          ranges.push(r);
        }
      }
      if (ranges.length === 0) {
        try {
          cssAny.highlights.delete('bsis-cross-sel');
        } catch {
          // ignore
        }
        return;
      }
      try {
        cssAny.highlights.set('bsis-cross-sel', new HighlightCtor(...ranges));
      } catch {
        // ignore browsers with partial Highlight API
      }
    },
    [findPageContentElement]
  );

  const clearCrossPageSelection = useCallback(() => {
    crossPageSelectionRef.current = null;
    setCrossPageSelection(null);
    setTouchCrossAnchor(null);
    syncCrossPageCssHighlight(null);
  }, [syncCrossPageCssHighlight]);

  const buildCrossPageSelection = useCallback(
    (anchor: CrossPagePoint, focus: CrossPagePoint): CrossPageSelectionState | null => {
      const currPages = getActiveDocPagesFromRef(pagesRef.current, anchor.pageId);
      const aIdx = currPages.findIndex((p) => p.id === anchor.pageId);
      const fIdx = currPages.findIndex((p) => p.id === focus.pageId);
      if (aIdx === -1 || fIdx === -1 || aIdx === fIdx) return null;

      const forward = aIdx < fIdx || (aIdx === fIdx && anchor.charOffset <= focus.charOffset);
      const startPt = forward ? anchor : focus;
      const endPt = forward ? focus : anchor;
      const startIdx = forward ? aIdx : fIdx;
      const endIdx = forward ? fIdx : aIdx;

      const slices: CrossPageSlice[] = [];
      let totalChars = 0;
      const previewParts: string[] = [];

      for (let i = startIdx; i <= endIdx; i++) {
        const pg = currPages[i];
        const container = findPageContentElement(pg.id);
        const totalLen = container ? getContainerTextLength(container) : 0;
        const startChar = i === startIdx ? Math.max(0, Math.min(startPt.charOffset, totalLen)) : 0;
        const endChar = i === endIdx ? Math.max(0, Math.min(endPt.charOffset, totalLen)) : totalLen;
        let text = '';
        if (container && endChar > startChar) {
          text = charOffsetsToRange(container, startChar, endChar)?.toString() || '';
        }
        slices.push({
          pageId: pg.id,
          pageIndex: i,
          startChar,
          endChar,
          text,
        });
        totalChars += text.length;
        if (text.trim()) previewParts.push(text.trim());
      }

      if (totalChars === 0 && endIdx === startIdx) return null;
      const joinedPreview = previewParts.join(' ').replace(/\s+/g, ' ').trim();
      return {
        anchor,
        focus,
        slices,
        previewText:
          joinedPreview.length > 26 ? `${joinedPreview.slice(0, 26)}…` : joinedPreview,
        totalChars,
        startPageNumber: startIdx + 1,
        endPageNumber: endIdx + 1,
      };
    },
    [findPageContentElement, getActiveDocPagesFromRef]
  );

  const handleStartTouchCrossSelect = useCallback(() => {
    if (touchCrossAnchor) {
      setTouchCrossAnchor(null);
      return;
    }
    if (!activePage || !editorRef.current) return;
    const activeRange = getActiveRange(editorRef.current, savedRangeRef.current);
    const startOff = activeRange
      ? pointToCharOffset(
          editorRef.current,
          activeRange.startContainer,
          activeRange.startOffset
        )
      : 0;
    setTouchCrossAnchor({ pageId: activePage.id, charOffset: startOff });
    showQuickToast('សូមអូសទៅទំព័រផ្សេង រួចចុចប៉ះលើពាក្យចុងក្រោយដើម្បី Select ឆ្លងទំព័រ!');
  }, [activePage, showQuickToast, touchCrossAnchor]);

  const handleQuickSelectToAdjacentPage = useCallback(
    (direction: 'next' | 'prev' = 'next') => {
      const currPages = getActiveDocPagesFromRef(pagesRef.current, touchCrossAnchor?.pageId);
      const baseAnchor: CrossPagePoint | null =
        touchCrossAnchor ||
        (activePage
          ? {
              pageId: activePage.id,
              charOffset:
                editorRef.current && getActiveRange(editorRef.current, savedRangeRef.current)
                  ? pointToCharOffset(
                      editorRef.current,
                      getActiveRange(editorRef.current, savedRangeRef.current)!.startContainer,
                      getActiveRange(editorRef.current, savedRangeRef.current)!.startOffset
                    )
                  : 0,
            }
          : null);
      if (!baseAnchor) return;
      const baseIdx = currPages.findIndex((p) => p.id === baseAnchor.pageId);
      if (baseIdx === -1) return;
      const targetIdx =
        direction === 'next'
          ? Math.min(currPages.length - 1, baseIdx + 1)
          : Math.max(0, baseIdx - 1);
      if (targetIdx === baseIdx) return;
      const targetPg = currPages[targetIdx];
      const targetEl = findPageContentElement(targetPg.id);
      const focusOff =
        direction === 'next' ? (targetEl ? getContainerTextLength(targetEl) : 0) : 0;
      const nextCross = buildCrossPageSelection(baseAnchor, {
        pageId: targetPg.id,
        charOffset: focusOff,
      });
      if (nextCross) {
        crossPageSelectionRef.current = nextCross;
        setCrossPageSelection(nextCross);
        setTouchCrossAnchor(null);
        clearRememberedSelection();
      }
    },
    [
      activePage,
      buildCrossPageSelection,
      clearRememberedSelection,
      findPageContentElement,
      getActiveDocPagesFromRef,
      touchCrossAnchor,
    ]
  );

  // Re-apply CSS custom highlights after page edits/renders and cleanup on unmount
  useEffect(() => {
    syncCrossPageCssHighlight(crossPageSelection);
  }, [crossPageSelection, pages, syncCrossPageCssHighlight]);

  const applyMutatorAcrossCrossSelection = useCallback(
    (
      mutator: (sandboxRoot: HTMLElement, range: Range) => void,
      options?: { keepSelection?: boolean }
    ): boolean => {
      const cross = crossPageSelectionRef.current;
      if (!cross || cross.slices.length === 0) return false;

      const updatedHtmlByPageId = new Map<string, string>();
      for (const slice of cross.slices) {
        const container = findPageContentElement(slice.pageId);
        if (!container) continue;
        const nextHtml = runDomMutationInSandbox(
          container,
          slice.startChar,
          slice.endChar,
          (sandbox, range) => mutator(sandbox, range)
        );
        updatedHtmlByPageId.set(slice.pageId, nextHtml);
      }
      if (updatedHtmlByPageId.size === 0) return false;

      const currPages = pagesRef.current;
      const now = Date.now();
      const nextPages = currPages.map((p) => {
        const updatedHtml = updatedHtmlByPageId.get(p.id);
        if (updatedHtml === undefined) return p;
        return { ...p, html: updatedHtml, updatedAt: now };
      });

      if (activePage && updatedHtmlByPageId.has(activePage.id)) {
        const activeHtml = updatedHtmlByPageId.get(activePage.id)!;
        if (editorRef.current) {
          editorRef.current.innerHTML = activeHtml || '<p><br /></p>';
          lastLoadedPageKeyRef.current = activePage.id;
        }
        pushHistorySnapshot(activePage.id, activeHtml);
      }

      pagesRef.current = nextPages;
      onChange(nextPages);

      if (!isKeyboardIntendedRef.current) {
        const sel = typeof window !== 'undefined' ? window.getSelection() : null;
        if (sel) {
          try {
            sel.removeAllRanges();
          } catch {
            // ignore
          }
        }
      } else {
        restoreEditorKeyboardIfActive();
      }
      if (!options?.keepSelection) {
        clearCrossPageSelection();
      }
      return true;
    },
    [
      activePage,
      clearCrossPageSelection,
      findPageContentElement,
      onChange,
      pushHistorySnapshot,
      restoreEditorKeyboardIfActive,
    ]
  );

  const buildCrossClipboardPayload = useCallback(() => {
    const cross = crossPageSelectionRef.current;
    if (!cross) return null;
    const htmlParts: string[] = [];
    const textParts: string[] = [];
    for (const slice of cross.slices) {
      if (slice.endChar <= slice.startChar) continue;
      const container = findPageContentElement(slice.pageId);
      if (!container) continue;
      const extracted = extractHtmlAndTextInCharRange(container, slice.startChar, slice.endChar);
      if (extracted.html) htmlParts.push(extracted.html);
      if (extracted.text) textParts.push(extracted.text);
    }
    return {
      html: htmlParts.join('\n'),
      text: textParts.join('\n\n'),
    };
  }, [findPageContentElement]);

  const handleCopyCrossPageSelection = useCallback(async () => {
    const payload = buildCrossClipboardPayload();
    if (!payload || (!payload.text && !payload.html)) return;
    try {
      const ClipboardItemCtor = (window as any).ClipboardItem;
      if (navigator.clipboard?.write && ClipboardItemCtor && payload.html) {
        await navigator.clipboard.write([
          new ClipboardItemCtor({
            'text/html': new Blob([payload.html], { type: 'text/html' }),
            'text/plain': new Blob([payload.text], { type: 'text/plain' }),
          }),
        ]);
      } else if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(payload.text);
      }
      showQuickToast('បានចម្លងអត្ថបទឆ្លងទំព័ររួចរាល់!');
    } catch {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(payload.text).catch(() => {});
        showQuickToast('បានចម្លងអត្ថបទឆ្លងទំព័ររួចរាល់!');
      }
    }
  }, [buildCrossClipboardPayload, showQuickToast]);

  const handleDeleteCrossPageSelection = useCallback(
    async (isCut = false) => {
      const cross = crossPageSelectionRef.current;
      if (!cross || cross.slices.length === 0) return;
      if (isCut) {
        await handleCopyCrossPageSelection();
      }
      const firstSlice = cross.slices[0];
      const updatedHtmlByPageId = new Map<string, string>();
      for (const slice of cross.slices) {
        const container = findPageContentElement(slice.pageId);
        if (!container) continue;
        const nextHtml = deleteCharRangeInContainer(container, slice.startChar, slice.endChar);
        updatedHtmlByPageId.set(slice.pageId, nextHtml);
      }
      if (updatedHtmlByPageId.size === 0) return;

      const currPages = pagesRef.current;
      const now = Date.now();
      const nextPages = currPages.map((p) => {
        const updatedHtml = updatedHtmlByPageId.get(p.id);
        return updatedHtml !== undefined ? { ...p, html: updatedHtml, updatedAt: now } : p;
      });

      if (activePage && updatedHtmlByPageId.has(activePage.id) && editorRef.current) {
        const activeHtml = updatedHtmlByPageId.get(activePage.id)!;
        editorRef.current.innerHTML = activeHtml || '<p><br /></p>';
        pushHistorySnapshot(activePage.id, activeHtml);
      }

      clearCrossPageSelection();
      pagesRef.current = nextPages;
      onChange(nextPages);

      pendingCaretOffsetRef.current = {
        pageId: firstSlice.pageId,
        startChar: firstSlice.startChar,
        endChar: firstSlice.startChar,
      };
      if (activePage?.id === firstSlice.pageId) {
        window.requestAnimationFrame(() => {
          const el = editorRef.current;
          if (!el) return;
          pendingCaretOffsetRef.current = null;
          el.focus({ preventScroll: true });
          const r = charOffsetsToRange(el, firstSlice.startChar, firstSlice.startChar);
          if (r) {
            restoreRange(r);
            rememberRange(r, true);
          }
          scheduleOverflowCheck(120, true);
        });
      } else {
        setActivePageId(firstSlice.pageId);
        window.setTimeout(() => scheduleOverflowCheck(160, true), 60);
      }
      showQuickToast(isCut ? 'បានកាត់អត្ថបទឆ្លងទំព័ររួចរាល់!' : 'បានលុបអត្ថបទឆ្លងទំព័ររួចរាល់!');
    },
    [
      activePage?.id,
      clearCrossPageSelection,
      findPageContentElement,
      handleCopyCrossPageSelection,
      onChange,
      pushHistorySnapshot,
      rememberRange,
      scheduleOverflowCheck,
      showQuickToast,
    ]
  );

  // Keyboard shortcuts (Ctrl+C, Ctrl+X, Backspace, Delete, Escape) + native Copy when cross-page selection is active
  useEffect(() => {
    if (!crossPageSelection) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c') {
        e.preventDefault();
        handleCopyCrossPageSelection();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'x') {
        e.preventDefault();
        handleDeleteCrossPageSelection(true);
        return;
      }
      if (e.key === 'Backspace' || e.key === 'Delete') {
        e.preventDefault();
        handleDeleteCrossPageSelection(false);
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        clearCrossPageSelection();
      }
    };
    const onCopy = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const payload = buildCrossClipboardPayload();
      if (!payload || (!payload.text && !payload.html)) return;
      e.preventDefault();
      if (payload.html) e.clipboardData?.setData('text/html', payload.html);
      e.clipboardData?.setData('text/plain', payload.text);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('copy', onCopy);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('copy', onCopy);
    };
  }, [
    buildCrossClipboardPayload,
    clearCrossPageSelection,
    crossPageSelection,
    handleCopyCrossPageSelection,
    handleDeleteCrossPageSelection,
  ]);

  const handleCanvasPointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.button !== 0 || isDraggingFloating) return;
      if (openPopover && !isCompactViewport) {
        setOpenPopover(null);
      }
      const targetEl = e.target as HTMLElement | null;
      if (
        targetEl?.closest('[data-floating-box], [data-floating-element-id]') ||
        targetEl?.closest('button, input, select, textarea, a') ||
        targetEl?.tagName === 'IMG'
      ) {
        return;
      }

      const dropCard = targetEl?.closest<HTMLElement>('[data-print-drop-page-id]');
      if (!dropCard) {
        if (crossPageSelectionRef.current) clearCrossPageSelection();
        return;
      }

      const startPageId = dropCard.getAttribute('data-print-drop-page-id');
      if (!startPageId) return;
      const startContentEl = findPageContentElement(startPageId);
      if (!startContentEl) return;

      // Touch screens: NEVER intercept touch-move swipes so native vertical scrolling & OS text handles stay buttery smooth.
      // Only activate inactive pages (or complete touchCrossAnchor selection) on a clean deliberate tap!
      if (e.pointerType === 'touch') {
        const touchStartX = e.clientX;
        const touchStartY = e.clientY;
        const touchStartAt = Date.now();
        const isInactiveTouchStart = startPageId !== activePage?.id;
        const pickingEnd = Boolean(touchCrossAnchor);

        const onTouchUp = (ev: PointerEvent) => {
          window.removeEventListener('pointerup', onTouchUp);
          window.removeEventListener('pointercancel', onTouchCancel);
          const dist = Math.hypot(ev.clientX - touchStartX, ev.clientY - touchStartY);
          const elapsed = Date.now() - touchStartAt;
          if (dist >= 12 || elapsed >= 450) return; // User scrolled or long-pressed natively

          const tappedOff =
            getCaretOffsetFromClientPoint(startContentEl, ev.clientX, ev.clientY) ?? 0;

          if (pickingEnd && touchCrossAnchor) {
            if (startPageId === touchCrossAnchor.pageId) {
              showQuickToast('សូមប៉ះលើទំព័រផ្សេងដើម្បីជ្រើសឆ្លងទំព័រ (ឬចុច "+ ទំព័របន្ទាប់")!', 2600);
              return;
            }
            const nextCross = buildCrossPageSelection(touchCrossAnchor, {
              pageId: startPageId,
              charOffset: tappedOff,
            });
            if (nextCross) {
              crossPageSelectionRef.current = nextCross;
              setCrossPageSelection(nextCross);
              setTouchCrossAnchor(null);
              clearRememberedSelection();
            }
            return;
          }

          if (crossPageSelectionRef.current) {
            clearCrossPageSelection();
          }

          if (isInactiveTouchStart) {
            if (isKeyboardIntendedRef.current && editorRef.current) {
              try {
                editorRef.current.focus({ preventScroll: true });
              } catch {
                // ignore
              }
            }
            pendingCaretOffsetRef.current = {
              pageId: startPageId,
              startChar: tappedOff,
              endChar: tappedOff,
              skipFocus: !isKeyboardIntendedRef.current,
            };
            setSelectedFloatingId(null);
            setActivePageId(startPageId);
          } else if (isKeyboardIntendedRef.current) {
            lastKeepKeyboardAtRef.current = Date.now();
            restoreEditorKeyboardIfActive();
          }
        };

        const onTouchCancel = () => {
          window.removeEventListener('pointerup', onTouchUp);
          window.removeEventListener('pointercancel', onTouchCancel);
        };

        window.addEventListener('pointerup', onTouchUp);
        window.addEventListener('pointercancel', onTouchCancel);
        return;
      }

      const startOffset =
        getCaretOffsetFromClientPoint(startContentEl, e.clientX, e.clientY) ?? 0;

      // Shift+Click extends from current caret or existing cross-page anchor
      if (e.shiftKey) {
        let anchor: CrossPagePoint | null = crossPageSelectionRef.current?.anchor || null;
        if (!anchor && activePage && editorRef.current) {
          const activeRange = getActiveRange(editorRef.current, savedRangeRef.current);
          const off = activeRange
            ? pointToCharOffset(
                editorRef.current,
                activeRange.startContainer,
                activeRange.startOffset
              )
            : 0;
          anchor = { pageId: activePage.id, charOffset: off };
        }
        if (anchor && anchor.pageId !== startPageId) {
          e.preventDefault();
          const nextCross = buildCrossPageSelection(anchor, {
            pageId: startPageId,
            charOffset: startOffset,
          });
          if (nextCross) {
            crossPageSelectionRef.current = nextCross;
            setCrossPageSelection(nextCross);
            clearRememberedSelection();
          }
          return;
        }
      }

      if (crossPageSelectionRef.current) {
        clearCrossPageSelection();
      }

      // Clean up any leftover drag session
      if (crossDragCleanupRef.current) {
        crossDragCleanupRef.current();
        crossDragCleanupRef.current = null;
      }

      const isInactiveStart = startPageId !== activePage?.id;
      if (isInactiveStart) {
        // Prevent browser's non-editable grey block flash while dragging/clicking an inactive page
        e.preventDefault();
      }

      const anchor: CrossPagePoint = { pageId: startPageId, charOffset: startOffset };
      const startX = e.clientX;
      const startY = e.clientY;
      let isCross = false;
      let lastX = e.clientX;
      let lastY = e.clientY;

      const resolvePointAtViewport = (cx: number, cy: number): CrossPagePoint | null => {
        const currPages = getActiveDocPagesFromRef(pagesRef.current, anchor.pageId);
        if (currPages.length === 0) return null;
        const wrap = canvasWrapRef.current;
        if (!wrap) return null;

        const aIdx = currPages.findIndex((p) => p.id === anchor.pageId);
        const cards = currPages.map((pg, idx) => {
          const card = wrap.querySelector<HTMLElement>(`[data-print-drop-page-id="${pg.id}"]`);
          const rect = card ? card.getBoundingClientRect() : null;
          return { pg, idx, rect };
        });

        for (const item of cards) {
          if (item.rect && cy >= item.rect.top && cy <= item.rect.bottom) {
            const contentEl = findPageContentElement(item.pg.id);
            const off = contentEl
              ? (getCaretOffsetFromClientPoint(contentEl, cx, cy) ?? 0)
              : 0;
            return { pageId: item.pg.id, charOffset: off };
          }
        }

        // Above first card or below last card or inside gap between pages
        const validCards = cards.filter((c) => c.rect !== null) as {
          pg: LessonPrintPage;
          idx: number;
          rect: DOMRect;
        }[];
        if (validCards.length === 0) return null;
        if (cy < validCards[0].rect.top) {
          return { pageId: validCards[0].pg.id, charOffset: 0 };
        }
        const lastCard = validCards[validCards.length - 1];
        if (cy > lastCard.rect.bottom) {
          const lastEl = findPageContentElement(lastCard.pg.id);
          return {
            pageId: lastCard.pg.id,
            charOffset: lastEl ? getContainerTextLength(lastEl) : 0,
          };
        }

        for (let i = 0; i < validCards.length - 1; i++) {
          const curr = validCards[i];
          const next = validCards[i + 1];
          if (cy > curr.rect.bottom && cy < next.rect.top) {
            if (aIdx <= curr.idx) {
              const el = findPageContentElement(curr.pg.id);
              return { pageId: curr.pg.id, charOffset: el ? getContainerTextLength(el) : 0 };
            }
            return { pageId: next.pg.id, charOffset: 0 };
          }
        }
        return null;
      };

      const applyPointUpdate = (cx: number, cy: number) => {
        const pt = resolvePointAtViewport(cx, cy);
        if (!pt) return;
        if (pt.pageId !== anchor.pageId) {
          isCross = true;
          const sel = window.getSelection();
          if (sel && sel.rangeCount > 0) {
            try {
              sel.removeAllRanges();
            } catch {
              // ignore
            }
          }
          const nextCross = buildCrossPageSelection(anchor, pt);
          if (nextCross) {
            crossPageSelectionRef.current = nextCross;
            setCrossPageSelection(nextCross);
          }
        } else {
          if (isCross) {
            isCross = false;
            clearCrossPageSelection();
          }
          // Single inactive-page drag live highlight preview before pointerup activates it
          if (isInactiveStart && Math.hypot(cx - startX, cy - startY) >= 5) {
            const container = findPageContentElement(startPageId);
            const cssAny = typeof CSS !== 'undefined' ? (CSS as any) : null;
            const HighlightCtor = (window as any).Highlight;
            if (container && cssAny?.highlights && HighlightCtor) {
              const r = charOffsetsToRange(
                container,
                Math.min(anchor.charOffset, pt.charOffset),
                Math.max(anchor.charOffset, pt.charOffset)
              );
              if (r && !r.collapsed) {
                try {
                  cssAny.highlights.set('bsis-cross-sel', new HighlightCtor(r));
                } catch {
                  // ignore
                }
              }
            }
          }
        }
      };

      const startAutoScroll = () => {
        if (crossAutoScrollTimerRef.current) return;
        crossAutoScrollTimerRef.current = window.setInterval(() => {
          const wrap = canvasWrapRef.current;
          if (!wrap) return;
          const wrapRect = wrap.getBoundingClientRect();
          let delta = 0;
          if (lastY < wrapRect.top + 48) {
            delta = -Math.min(26, Math.max(8, Math.round((wrapRect.top + 48 - lastY) * 0.5)));
          } else if (lastY > wrapRect.bottom - 48) {
            delta = Math.min(26, Math.max(8, Math.round((lastY - (wrapRect.bottom - 48)) * 0.5)));
          }
          if (delta !== 0) {
            wrap.scrollTop += delta;
            applyPointUpdate(lastX, lastY);
          }
        }, 45);
      };

      const stopAutoScroll = () => {
        if (crossAutoScrollTimerRef.current) {
          window.clearInterval(crossAutoScrollTimerRef.current);
          crossAutoScrollTimerRef.current = null;
        }
      };

      const onPointerMove = (ev: PointerEvent) => {
        lastX = ev.clientX;
        lastY = ev.clientY;
        const wrap = canvasWrapRef.current;
        if (wrap) {
          const wrapRect = wrap.getBoundingClientRect();
          if (
            (isCross || isInactiveStart || Math.hypot(lastX - startX, lastY - startY) > 6) &&
            (lastY < wrapRect.top + 48 || lastY > wrapRect.bottom - 48)
          ) {
            startAutoScroll();
          } else {
            stopAutoScroll();
          }
        }
        applyPointUpdate(ev.clientX, ev.clientY);
      };

      const onPointerUp = (ev: PointerEvent) => {
        cleanup();
        const dist = Math.hypot(ev.clientX - startX, ev.clientY - startY);
        if (isCross && crossPageSelectionRef.current) {
          clearRememberedSelection();
          return;
        }
        if (isInactiveStart) {
          syncCrossPageCssHighlight(null);
          const finalPt = resolvePointAtViewport(ev.clientX, ev.clientY);
          const endOff =
            finalPt && finalPt.pageId === startPageId ? finalPt.charOffset : startOffset;
          if (dist < 5) {
            pendingCaretOffsetRef.current = {
              pageId: startPageId,
              startChar: startOffset,
              endChar: startOffset,
            };
          } else {
            pendingCaretOffsetRef.current = {
              pageId: startPageId,
              startChar: Math.min(startOffset, endOff),
              endChar: Math.max(startOffset, endOff),
            };
          }
          setSelectedFloatingId(null);
          setActivePageId(startPageId);
        }
      };

      const cleanup = () => {
        stopAutoScroll();
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointerup', onPointerUp);
        window.removeEventListener('pointercancel', onPointerUp);
        crossDragCleanupRef.current = null;
      };

      crossDragCleanupRef.current = cleanup;
      window.addEventListener('pointermove', onPointerMove);
      window.addEventListener('pointerup', onPointerUp);
      window.addEventListener('pointercancel', onPointerUp);
    },
    [
      activePage,
      buildCrossPageSelection,
      clearCrossPageSelection,
      clearRememberedSelection,
      findPageContentElement,
      isCompactViewport,
      isDraggingFloating,
      openPopover,
      showQuickToast,
      syncCrossPageCssHighlight,
      touchCrossAnchor,
    ]
  );

  // Touch Hold-Drag Selection Engine (Mobile / Tablet):
  // - Quick swipe (>9px before 220ms) scrolls natively at 60fps
  // - Short tap (<220ms) places normal typing caret & opens keyboard
  // - Holding ~220ms without moving enters Hold-Drag Selection mode: blocks OS native Copy/Share popup,
  //   locks scroll with non-passive touchmove.preventDefault(), highlights held word -> extends smoothly
  //   within the same page OR across multiple pages + edge auto-scroll, keeping formatting 100% active!
  useEffect(() => {
    const wrap = canvasWrapRef.current;
    if (!wrap) return;

    let timer: number | null = null;
    let autoScrollTimer: number | null = null;
    let tracking = false;
    let movedBeforeHold = false;
    let startX = 0;
    let startY = 0;
    let lastX = 0;
    let lastY = 0;
    let anchorPageId = '';
    let anchorWordStart = 0;
    let anchorWordEnd = 0;

    const expandCharOffsetToWord = (container: HTMLElement, off: number) => {
      const r = charOffsetsToRange(container, off, off);
      if (r && r.startContainer.nodeType === Node.TEXT_NODE) {
        const tn = r.startContainer as Text;
        const txt = tn.data || '';
        const isBoundary = (ch: string) => /[\s\u200B.,;:!?()[\]{}"'«»។៖/]/.test(ch);
        let s = Math.min(r.startOffset, txt.length);
        let e = s;
        while (s > 0 && !isBoundary(txt[s - 1])) s -= 1;
        while (e < txt.length && !isBoundary(txt[e])) e += 1;
        if (e > s) {
          return {
            wordStart: pointToCharOffset(container, tn, s),
            wordEnd: pointToCharOffset(container, tn, e),
          };
        }
      }
      return { wordStart: off, wordEnd: off };
    };

    const resolveTouchPoint = (cx: number, cy: number): CrossPagePoint | null => {
      const currPages = getActiveDocPagesFromRef(pagesRef.current, anchorPageId);
      if (currPages.length === 0) return null;
      const aIdx = currPages.findIndex((p) => p.id === anchorPageId);
      const cards = currPages.map((pg, idx) => {
        const card = wrap.querySelector<HTMLElement>(`[data-print-drop-page-id="${pg.id}"]`);
        return { pg, idx, rect: card ? card.getBoundingClientRect() : null };
      });
      for (const item of cards) {
        if (item.rect && cy >= item.rect.top && cy <= item.rect.bottom) {
          const contentEl = findPageContentElement(item.pg.id);
          const off = contentEl ? (getCaretOffsetFromClientPoint(contentEl, cx, cy) ?? 0) : 0;
          return { pageId: item.pg.id, charOffset: off };
        }
      }
      const validCards = cards.filter((c) => c.rect !== null) as {
        pg: LessonPrintPage;
        idx: number;
        rect: DOMRect;
      }[];
      if (validCards.length === 0) return null;
      if (cy < validCards[0].rect.top) {
        return { pageId: validCards[0].pg.id, charOffset: 0 };
      }
      const lastCard = validCards[validCards.length - 1];
      if (cy > lastCard.rect.bottom) {
        const lastEl = findPageContentElement(lastCard.pg.id);
        return {
          pageId: lastCard.pg.id,
          charOffset: lastEl ? getContainerTextLength(lastEl) : 0,
        };
      }
      for (let i = 0; i < validCards.length - 1; i++) {
        const curr = validCards[i];
        const next = validCards[i + 1];
        if (cy > curr.rect.bottom && cy < next.rect.top) {
          if (aIdx <= curr.idx) {
            const el = findPageContentElement(curr.pg.id);
            return { pageId: curr.pg.id, charOffset: el ? getContainerTextLength(el) : 0 };
          }
          return { pageId: next.pg.id, charOffset: 0 };
        }
      }
      return null;
    };

    const applyHoldSelectionAtPoint = (cx: number, cy: number) => {
      const pt = resolveTouchPoint(cx, cy);
      if (!pt) return;
      try {
        window.getSelection()?.removeAllRanges();
      } catch {
        // ignore
      }
      const currPages = pagesRef.current;
      const aIdx = currPages.findIndex((p) => p.id === anchorPageId);
      const pIdx = currPages.findIndex((p) => p.id === pt.pageId);
      if (aIdx === -1 || pIdx === -1) return;

      if (pIdx !== aIdx) {
        const effAnchorOffset = pIdx > aIdx ? anchorWordStart : anchorWordEnd;
        const nextCross = buildCrossPageSelection(
          { pageId: anchorPageId, charOffset: effAnchorOffset },
          pt
        );
        if (nextCross) {
          crossPageSelectionRef.current = nextCross;
          setCrossPageSelection(nextCross);
        }
        return;
      }

      if (crossPageSelectionRef.current) {
        crossPageSelectionRef.current = null;
        setCrossPageSelection(null);
      }

      const contentEl = findPageContentElement(anchorPageId);
      if (!contentEl) return;
      const minOff = Math.min(anchorWordStart, pt.charOffset);
      const maxOff = Math.max(anchorWordEnd, pt.charOffset);
      const r = charOffsetsToRange(contentEl, minOff, maxOff);
      if (r && !r.collapsed) {
        syncSinglePageHighlight(r);
      }
    };

    const stopAutoScroll = () => {
      if (autoScrollTimer !== null) {
        window.clearInterval(autoScrollTimer);
        autoScrollTimer = null;
      }
    };

    const startAutoScroll = () => {
      if (autoScrollTimer !== null) return;
      autoScrollTimer = window.setInterval(() => {
        if (!touchHoldActiveRef.current) {
          stopAutoScroll();
          return;
        }
        const wrapRect = wrap.getBoundingClientRect();
        let delta = 0;
        if (lastY < wrapRect.top + 56) {
          delta = -Math.min(28, Math.max(8, Math.round((wrapRect.top + 56 - lastY) * 0.5)));
        } else if (lastY > wrapRect.bottom - 56) {
          delta = Math.min(28, Math.max(8, Math.round((lastY - (wrapRect.bottom - 56)) * 0.5)));
        }
        if (delta !== 0) {
          wrap.scrollTop += delta;
          applyHoldSelectionAtPoint(lastX, lastY);
        }
      }, 45);
    };

    const stopHoldSession = () => {
      if (timer !== null) {
        window.clearTimeout(timer);
        timer = null;
      }
      stopAutoScroll();
      wrap.classList.remove('bsis-touch-selecting');
      tracking = false;
      touchHoldActiveRef.current = false;
    };

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1 || isDraggingFloating) {
        stopHoldSession();
        return;
      }
      const targetEl = e.target as HTMLElement | null;
      if (
        targetEl?.closest('[data-floating-box], [data-floating-element-id]') ||
        targetEl?.closest('button, input, select, textarea, a') ||
        targetEl?.tagName === 'IMG'
      ) {
        return;
      }
      const dropCard = targetEl?.closest<HTMLElement>('[data-print-drop-page-id]');
      if (!dropCard) return;
      const startPageId = dropCard.getAttribute('data-print-drop-page-id');
      if (!startPageId) return;
      const startContentEl = findPageContentElement(startPageId);
      if (!startContentEl) return;

      const touch = e.touches[0];
      tracking = true;
      movedBeforeHold = false;
      startX = touch.clientX;
      startY = touch.clientY;
      lastX = touch.clientX;
      lastY = touch.clientY;
      anchorPageId = startPageId;

      const hitOffset =
        getCaretOffsetFromClientPoint(startContentEl, touch.clientX, touch.clientY) ?? 0;
      const { wordStart, wordEnd } = expandCharOffsetToWord(startContentEl, hitOffset);
      anchorWordStart = wordStart;
      anchorWordEnd = wordEnd;

      const activeEl = typeof document !== 'undefined' ? document.activeElement : null;
      const wasFocusedAtStart = Boolean(
        activeEl &&
          editorRef.current &&
          (activeEl === editorRef.current || editorRef.current.contains(activeEl))
      );
      if (wasFocusedAtStart) {
        isKeyboardIntendedRef.current = true;
        lastKeepKeyboardAtRef.current = Date.now();
      }

      if (timer !== null) window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        if (!tracking || movedBeforeHold) return;
        touchHoldActiveRef.current = true;
        wrap.classList.add('bsis-touch-selecting');
        try {
          if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
            navigator.vibrate(15);
          }
          if (!isKeyboardIntendedRef.current) {
            window.getSelection()?.removeAllRanges();
          }
        } catch {
          // ignore
        }
        applyHoldSelectionAtPoint(lastX, lastY);
      }, 220);
    };

    const onTouchMove = (e: TouchEvent) => {
      if (!tracking) return;
      if (e.touches.length !== 1) {
        stopHoldSession();
        return;
      }
      const touch = e.touches[0];
      lastX = touch.clientX;
      lastY = touch.clientY;

      if (!touchHoldActiveRef.current) {
        if (Math.hypot(lastX - startX, lastY - startY) > 9) {
          movedBeforeHold = true;
          stopHoldSession();
        }
        return;
      }

      // Hold-drag is active: lock browser scroll & OS handle takeover, track finger seamlessly!
      e.preventDefault();
      const wrapRect = wrap.getBoundingClientRect();
      if (lastY < wrapRect.top + 56 || lastY > wrapRect.bottom - 56) {
        startAutoScroll();
      } else {
        stopAutoScroll();
      }
      applyHoldSelectionAtPoint(lastX, lastY);
    };

    const finishHoldTouch = () => {
      const wasActive = touchHoldActiveRef.current;
      const finalX = lastX;
      const finalY = lastY;
      stopHoldSession();
      if (!wasActive) return;

      touchHoldJustEndedAtRef.current = Date.now();
      lastKeepKeyboardAtRef.current = Date.now();
      if (!isKeyboardIntendedRef.current) {
        try {
          window.getSelection()?.removeAllRanges();
        } catch {
          // ignore
        }
      }

      if (crossPageSelectionRef.current) {
        clearRememberedSelection();
        if (isKeyboardIntendedRef.current) restoreEditorKeyboardIfActive();
        return;
      }

      const finalPt = resolveTouchPoint(finalX, finalY) || {
        pageId: anchorPageId,
        charOffset: anchorWordEnd,
      };
      const minOff = Math.min(anchorWordStart, finalPt.charOffset);
      const maxOff = Math.max(anchorWordEnd, finalPt.charOffset);
      if (maxOff <= minOff) {
        if (isKeyboardIntendedRef.current) restoreEditorKeyboardIfActive();
        return;
      }

      if (anchorPageId === activePage?.id && editorRef.current) {
        const r = charOffsetsToRange(editorRef.current, minOff, maxOff);
        if (r && !r.collapsed) {
          rememberRange(r, false);
          syncSinglePageHighlight(r);
          if (isKeyboardIntendedRef.current) {
            restoreEditorKeyboardIfActive(r);
          }
        }
      } else {
        pendingCaretOffsetRef.current = {
          pageId: anchorPageId,
          startChar: minOff,
          endChar: maxOff,
          skipFocus: !isKeyboardIntendedRef.current,
        };
        setSelectedFloatingId(null);
        setActivePageId(anchorPageId);
      }
    };

    const onContextMenu = (e: Event) => {
      if (
        touchHoldActiveRef.current ||
        Date.now() - touchHoldJustEndedAtRef.current < 800 ||
        window.innerWidth < 860
      ) {
        e.preventDefault();
      }
    };

    const onSelectStart = (e: Event) => {
      if (touchHoldActiveRef.current || Date.now() - touchHoldJustEndedAtRef.current < 400) {
        e.preventDefault();
      }
    };

    wrap.addEventListener('touchstart', onTouchStart, { passive: true });
    wrap.addEventListener('touchmove', onTouchMove, { passive: false });
    wrap.addEventListener('touchend', finishHoldTouch, { passive: true });
    wrap.addEventListener('touchcancel', finishHoldTouch, { passive: true });
    wrap.addEventListener('contextmenu', onContextMenu, { capture: true });
    wrap.addEventListener('selectstart', onSelectStart, { capture: true });

    return () => {
      stopHoldSession();
      wrap.removeEventListener('touchstart', onTouchStart);
      wrap.removeEventListener('touchmove', onTouchMove);
      wrap.removeEventListener('touchend', finishHoldTouch);
      wrap.removeEventListener('touchcancel', finishHoldTouch);
      wrap.removeEventListener('contextmenu', onContextMenu, { capture: true });
      wrap.removeEventListener('selectstart', onSelectStart, { capture: true });
    };
  }, [
    activePage?.id,
    buildCrossPageSelection,
    clearRememberedSelection,
    findPageContentElement,
    isDraggingFloating,
    restoreEditorKeyboardIfActive,
    rememberRange,
    syncSinglePageHighlight,
  ]);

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

    // Detect computed typography at caret (font size, font family, line height, letter spacing, color)
    const anchor = r?.startContainer;
    const el =
      anchor?.nodeType === Node.ELEMENT_NODE
        ? (anchor as HTMLElement)
        : anchor?.parentElement;
    if (el && root.contains(el)) {
      const cs = window.getComputedStyle(el);
      const px = parseFloat(cs.fontSize);
      if (Number.isFinite(px) && px > 0) {
        setActiveFontSizePt(Math.round(((px * 72) / 96) * 2) / 2);
        const lhPx = parseFloat(cs.lineHeight);
        if (Number.isFinite(lhPx) && lhPx > 0) {
          const ratio = Math.round((lhPx / px) * 20) / 20;
          if (ratio >= 0.7 && ratio <= 4) setActiveLineHeight(ratio);
        }
      }
      const lsPx = parseFloat(cs.letterSpacing);
      if (Number.isFinite(lsPx)) {
        setActiveLetterSpacingPx(Math.round(lsPx * 4) / 4);
      }
      const wsPx = parseFloat(cs.wordSpacing);
      if (Number.isFinite(wsPx)) {
        setActiveWordSpacingPx(Math.round(wsPx * 2) / 2);
      }

      const blockEl = el.closest('h1, h2, h3, h4, h5, h6, blockquote, p') as HTMLElement | null;
      if (blockEl && root.contains(blockEl)) {
        const tag = blockEl.tagName.toLowerCase();
        const blockFontPt =
          parseFloat(blockEl.style.fontSize) ||
          (Number.isFinite(px) && px > 0 ? (px * 72) / 96 : 0);
        if (tag === 'h1') {
          setActiveBlockStyle(
            blockEl.style.fontSize === '22pt' || blockFontPt >= 20 ? 'title' : 'h1'
          );
        } else if (tag === 'h2' || tag === 'h3' || tag === 'h4' || tag === 'blockquote') {
          setActiveBlockStyle(tag as 'h2' | 'h3' | 'h4' | 'blockquote');
        } else if (
          tag === 'p' &&
          blockEl.style.fontSize === '14pt' &&
          (blockEl.style.color === 'rgb(71, 85, 105)' || blockEl.style.color === '#475569')
        ) {
          setActiveBlockStyle('subtitle');
        } else {
          setActiveBlockStyle('p');
        }
      } else {
        setActiveBlockStyle('p');
      }
    }
  }, [getPreferredSavedRange, rememberRange]);

  const isWholeEditorSelected = useCallback((root: HTMLElement | null, range: Range | null): boolean => {
    if (!root || !range || range.collapsed) return false;
    const totalLen = (root.innerText || root.textContent || '').replace(/\s+/g, '').length;
    if (totalLen === 0) return true;
    const selLen = range.toString().replace(/\s+/g, '').length;
    return selLen >= Math.max(1, totalLen * 0.85);
  }, []);

  const handleEditorClick = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      // Ignore synthetic click emitted immediately after finishing a mobile hold-drag selection
      if (Date.now() - touchHoldJustEndedAtRef.current < 450) {
        return;
      }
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

  const handleUpdateFloatingElement = useCallback(
    (id: string, patch: Partial<PrintFloatingElement>) => {
      const currPages = pagesRef.current;
      const currPage = currPages.find((p) => p.id === activePage?.id);
      if (!currPage || !isPageEditable(currPage)) return;
      const targetEl = (currPage.floatingItems || []).find((el) => el.id === id);
      if (!targetEl) return;
      const syncGroupId =
        targetEl.repeatRole === 'header' || targetEl.repeatRole === 'footer'
          ? targetEl.repeatGroupId || targetEl.id
          : null;
      const now = Date.now();
      const { id: _ignoreId, ...syncPatch } = patch;

      const nextPages = currPages.map((p) => {
        if (p.id === currPage.id) {
          const nextItems = (p.floatingItems || []).map((el) =>
            el.id === id ? { ...el, ...patch } : el
          );
          return { ...p, floatingItems: nextItems, updatedAt: now };
        }
        if (syncGroupId && isPageEditable(p)) {
          const hasMatch = (p.floatingItems || []).some(
            (el) => el.repeatGroupId === syncGroupId || el.id === syncGroupId
          );
          if (hasMatch) {
            const nextItems = (p.floatingItems || []).map((el) =>
              el.repeatGroupId === syncGroupId || el.id === syncGroupId
                ? { ...el, ...syncPatch }
                : el
            );
            return { ...p, floatingItems: nextItems, updatedAt: now };
          }
        }
        return p;
      });
      pagesRef.current = nextPages;
      onChange(nextPages);
    },
    [activePage?.id, isPageEditable, onChange]
  );

  // Mobile-bulletproof unified command router for both Main Document & Selected Floating Textbox
  const getSelectedFloatingEditableContext = useCallback(() => {
    if (!activePage || !isActivePageEditable || !selectedFloatingId) return null;
    const el = (activePage.floatingItems || []).find((fi) => fi.id === selectedFloatingId);
    if (!el || el.kind === 'image') return null;
    const dom = getSelectedFloatingDom(el.id);
    return { element: el, dom };
  }, [activePage, getSelectedFloatingDom, isActivePageEditable, selectedFloatingId]);

  const applyCommandToSelectedFloating = useCallback(
    (
      executor: (dom: HTMLElement, range: Range | null) => Range | null,
      options?: {
        elementPatch?: Partial<PrintFloatingElement>;
        isSnippet?: boolean;
        forceSyncBoxPatch?: boolean;
      }
    ): boolean => {
      const ctx = getSelectedFloatingEditableContext();
      if (!ctx) return false;
      const { element, dom } = ctx;
      if (!dom) {
        if (options?.elementPatch) {
          handleUpdateFloatingElement(element.id, options.elementPatch);
        }
        return true;
      }

      const curRange = getActiveRange(dom, savedFloatingRangeRef.current);
      const isWholeOrUnfocused =
        !curRange || (curRange.collapsed && !options?.isSnippet) || isWholeEditorSelected(dom, curRange);
      let targetRange = curRange;
      if (!targetRange) {
        const fallback = document.createRange();
        fallback.selectNodeContents(dom);
        if (options?.isSnippet) {
          fallback.collapse(false);
        }
        targetRange = fallback;
      }

      const nextRange = executor(dom, targetRange);
      if (nextRange && isRangeValidInRoot(dom, nextRange)) {
        savedFloatingRangeRef.current = nextRange.cloneRange();
      }
      const cleanHtml = stripEditorMarkers(dom.innerHTML);
      const shouldSyncBox = Boolean(
        options?.elementPatch && (options?.forceSyncBoxPatch || isWholeOrUnfocused)
      );
      handleUpdateFloatingElement(element.id, {
        html: cleanHtml,
        ...(shouldSyncBox ? options?.elementPatch : undefined),
      });
      if (keyboardTargetRef.current === 'floating') {
        restoreEditorKeyboardIfActive(nextRange);
      }
      return true;
    },
    [
      getSelectedFloatingEditableContext,
      handleUpdateFloatingElement,
      isWholeEditorSelected,
      restoreEditorKeyboardIfActive,
    ]
  );

  // Mobile-bulletproof inline format toggle (Bold, Italic, Underline, Strike, Sub, Super)
  const handleToggleInlineFormat = useCallback(
    (format: InlineToggleFormat) => {
      if (
        applyCommandToSelectedFloating((dom, range) =>
          toggleInlineFormatOnSelection(dom, range, format)
        )
      ) {
        return;
      }
      if (
        applyMutatorAcrossCrossSelection(
          (sandbox, range) => toggleInlineFormatOnSelection(sandbox, range, format),
          { keepSelection: true }
        )
      ) {
        return;
      }
      const root = editorRef.current;
      if (!root) return;
      const nextRange = toggleInlineFormatOnSelection(root, getPreferredSavedRange(), format);
      if (nextRange) rememberRange(nextRange, false);
      commitEditorHtml(true);
      restoreEditorKeyboardIfActive(nextRange);
    },
    [
      applyCommandToSelectedFloating,
      applyMutatorAcrossCrossSelection,
      commitEditorHtml,
      getPreferredSavedRange,
      rememberRange,
      restoreEditorKeyboardIfActive,
    ]
  );

  const handleClearFormatting = useCallback(() => {
    if (
      applyCommandToSelectedFloating(
        (dom, range) => clearInlineFormattingOnSelection(dom, range),
        {
          forceSyncBoxPatch: true,
          elementPatch: {
            fontWeight: 'normal',
            letterSpacingPx: 0,
            wordSpacingPx: 0,
          },
        }
      )
    ) {
      return;
    }
    if (
      applyMutatorAcrossCrossSelection(
        (sandbox, range) => clearInlineFormattingOnSelection(sandbox, range),
        { keepSelection: true }
      )
    ) {
      return;
    }
    const root = editorRef.current;
    if (!root) return;
    const nextRange = clearInlineFormattingOnSelection(root, getPreferredSavedRange());
    if (nextRange) rememberRange(nextRange, false);
    commitEditorHtml(true);
    restoreEditorKeyboardIfActive(nextRange);
  }, [
    applyCommandToSelectedFloating,
    applyMutatorAcrossCrossSelection,
    commitEditorHtml,
    getPreferredSavedRange,
    rememberRange,
    restoreEditorKeyboardIfActive,
  ]);

  const handleApplyAlignment = useCallback(
    (align: 'left' | 'center' | 'right' | 'justify') => {
      if (
        applyCommandToSelectedFloating(
          (dom, range) => applyAlignmentToSelection(dom, range, align),
          { elementPatch: { textAlign: align } }
        )
      ) {
        return;
      }
      if (
        applyMutatorAcrossCrossSelection(
          (sandbox, range) => applyAlignmentToSelection(sandbox, range, align),
          { keepSelection: true }
        )
      ) {
        return;
      }
      const root = editorRef.current;
      if (!root) return;
      const nextRange = applyAlignmentToSelection(root, getPreferredSavedRange(), align);
      if (nextRange) rememberRange(nextRange, false);
      commitEditorHtml(true);
      restoreEditorKeyboardIfActive(nextRange);
    },
    [
      applyCommandToSelectedFloating,
      applyMutatorAcrossCrossSelection,
      commitEditorHtml,
      getPreferredSavedRange,
      rememberRange,
      restoreEditorKeyboardIfActive,
    ]
  );

  const handleApplyIndent = useCallback(
    (direction: 'indent' | 'outdent') => {
      if (
        applyCommandToSelectedFloating((dom, range) =>
          applyIndentToSelection(dom, range, direction)
        )
      ) {
        return;
      }
      if (
        applyMutatorAcrossCrossSelection(
          (sandbox, range) => applyIndentToSelection(sandbox, range, direction),
          { keepSelection: true }
        )
      ) {
        return;
      }
      const root = editorRef.current;
      if (!root) return;
      const nextRange = applyIndentToSelection(root, getPreferredSavedRange(), direction);
      if (nextRange) rememberRange(nextRange, false);
      commitEditorHtml(true);
      restoreEditorKeyboardIfActive(nextRange);
    },
    [
      applyCommandToSelectedFloating,
      applyMutatorAcrossCrossSelection,
      commitEditorHtml,
      getPreferredSavedRange,
      rememberRange,
      restoreEditorKeyboardIfActive,
    ]
  );

  const handleToggleList = useCallback(
    (listType: 'ul' | 'ol') => {
      if (
        applyCommandToSelectedFloating((dom, range) =>
          toggleListOnSelection(dom, range, listType)
        )
      ) {
        return;
      }
      if (
        applyMutatorAcrossCrossSelection(
          (sandbox, range) => toggleListOnSelection(sandbox, range, listType),
          { keepSelection: true }
        )
      ) {
        return;
      }
      const root = editorRef.current;
      if (!root) return;
      const nextRange = toggleListOnSelection(root, getPreferredSavedRange(), listType);
      if (nextRange) rememberRange(nextRange, false);
      commitEditorHtml(true);
      restoreEditorKeyboardIfActive(nextRange);
    },
    [
      applyCommandToSelectedFloating,
      applyMutatorAcrossCrossSelection,
      commitEditorHtml,
      getPreferredSavedRange,
      rememberRange,
      restoreEditorKeyboardIfActive,
    ]
  );

  const handleApplyInlineStyle = useCallback(
    (
      styles: Parameters<typeof applyInlineStyleToSelection>[2],
      closeAfter = false,
      extraPagePatch?: Partial<LessonPrintPage>,
      extraFloatingPatch?: Partial<PrintFloatingElement>
    ) => {
      const mappedFloatingPatch: Partial<PrintFloatingElement> | undefined =
        extraPagePatch || extraFloatingPatch
          ? {
              ...(extraPagePatch?.fontSizePt !== undefined
                ? { fontSizePt: extraPagePatch.fontSizePt }
                : {}),
              ...(extraPagePatch?.fontFamily !== undefined
                ? { fontFamily: extraPagePatch.fontFamily }
                : {}),
              ...(extraPagePatch?.textColor !== undefined
                ? { textColor: extraPagePatch.textColor }
                : {}),
              ...(extraPagePatch?.letterSpacingPx !== undefined
                ? { letterSpacingPx: extraPagePatch.letterSpacingPx }
                : {}),
              ...extraFloatingPatch,
            }
          : undefined;
      if (
        applyCommandToSelectedFloating(
          (dom, range) => applyInlineStyleToSelection(dom, range, styles),
          {
            elementPatch: mappedFloatingPatch,
            forceSyncBoxPatch: Boolean(mappedFloatingPatch),
          }
        )
      ) {
        if (closeAfter) setOpenPopover(null);
        return;
      }
      if (
        applyMutatorAcrossCrossSelection(
          (sandbox, range) => applyInlineStyleToSelection(sandbox, range, styles),
          { keepSelection: true }
        )
      ) {
        if (closeAfter) setOpenPopover(null);
        return;
      }
      const root = editorRef.current;
      if (!root) return;
      const nextRange = applyInlineStyleToSelection(root, getPreferredSavedRange(), styles);
      if (nextRange) rememberRange(nextRange, false);
      commitEditorHtml(true, extraPagePatch);
      if (closeAfter) setOpenPopover(null);
      restoreEditorKeyboardIfActive(nextRange);
    },
    [
      applyCommandToSelectedFloating,
      applyMutatorAcrossCrossSelection,
      commitEditorHtml,
      getPreferredSavedRange,
      rememberRange,
      restoreEditorKeyboardIfActive,
    ]
  );

  const handleApplyBlockStyle = useCallback(
    (
      styles: Parameters<typeof applyBlockStyleToSelection>[2],
      closeAfter = false,
      extraPagePatch?: Partial<LessonPrintPage>,
      extraFloatingPatch?: Partial<PrintFloatingElement>
    ) => {
      const mappedFloatingPatch: Partial<PrintFloatingElement> | undefined =
        extraPagePatch || extraFloatingPatch
          ? {
              ...(extraPagePatch?.lineHeight !== undefined
                ? { lineHeight: extraPagePatch.lineHeight }
                : {}),
              ...(extraPagePatch?.letterSpacingPx !== undefined
                ? { letterSpacingPx: extraPagePatch.letterSpacingPx }
                : {}),
              ...(extraPagePatch?.paragraphSpacingPt !== undefined
                ? { paragraphSpacingPt: extraPagePatch.paragraphSpacingPt }
                : {}),
              ...extraFloatingPatch,
            }
          : undefined;
      if (
        applyCommandToSelectedFloating(
          (dom, range) => applyBlockStyleToSelection(dom, range, styles),
          {
            elementPatch: mappedFloatingPatch,
            forceSyncBoxPatch: Boolean(mappedFloatingPatch),
          }
        )
      ) {
        if (closeAfter) setOpenPopover(null);
        return;
      }
      if (
        applyMutatorAcrossCrossSelection(
          (sandbox, range) => applyBlockStyleToSelection(sandbox, range, styles),
          { keepSelection: true }
        )
      ) {
        if (closeAfter) setOpenPopover(null);
        return;
      }
      const root = editorRef.current;
      if (!root) return;
      const nextRange = applyBlockStyleToSelection(root, getPreferredSavedRange(), styles);
      if (nextRange) rememberRange(nextRange, false);
      commitEditorHtml(true, extraPagePatch);
      if (closeAfter) setOpenPopover(null);
      restoreEditorKeyboardIfActive(nextRange);
    },
    [
      applyCommandToSelectedFloating,
      applyMutatorAcrossCrossSelection,
      commitEditorHtml,
      getPreferredSavedRange,
      rememberRange,
      restoreEditorKeyboardIfActive,
    ]
  );

  const handleInsertSnippet = useCallback(
    (html: string, closeAfter = true) => {
      if (
        applyCommandToSelectedFloating(
          (dom, range) => insertHtmlAtCaret(dom, range, html),
          { isSnippet: true }
        )
      ) {
        if (closeAfter) setOpenPopover(null);
        return;
      }
      const root = editorRef.current;
      if (!root) return;
      const nextRange = insertHtmlAtCaret(root, getPreferredSavedRange(), html);
      rememberRange(nextRange, true);
      syncSelectionContext();
      commitEditorHtml(true);
      if (closeAfter) setOpenPopover(null);
      restoreEditorKeyboardIfActive(nextRange);
    },
    [
      applyCommandToSelectedFloating,
      commitEditorHtml,
      getPreferredSavedRange,
      rememberRange,
      restoreEditorKeyboardIfActive,
      syncSelectionContext,
    ]
  );

  const handleApplyHeadingChoice = useCallback(
    (val: Parameters<typeof applyHeadingFormat>[2]) => {
      if (
        applyCommandToSelectedFloating((dom, range) => applyHeadingFormat(dom, range, val))
      ) {
        setActiveBlockStyle(val);
        return;
      }
      if (
        !applyMutatorAcrossCrossSelection(
          (sandbox, range) => applyHeadingFormat(sandbox, range, val),
          { keepSelection: true }
        ) &&
        editorRef.current
      ) {
        const nextRange = applyHeadingFormat(editorRef.current, getPreferredSavedRange(), val);
        if (!nextRange) {
          showQuickToast('សូមចុចលើជួរអក្សរដែលចង់ប្ដូរទម្រង់ជាមុនសិន!');
          return;
        }
        rememberRange(nextRange, false);
        setActiveBlockStyle(val);
        commitEditorHtml(true);
        syncSelectionContext();
        restoreEditorKeyboardIfActive(nextRange);
      } else {
        setActiveBlockStyle(val);
      }
    },
    [
      applyCommandToSelectedFloating,
      applyMutatorAcrossCrossSelection,
      commitEditorHtml,
      getPreferredSavedRange,
      rememberRange,
      restoreEditorKeyboardIfActive,
      showQuickToast,
      syncSelectionContext,
    ]
  );

  const handleApplyFontFamilyChoice = useCallback(
    (cssVal: string, closePopoverAfter = true) => {
      setActiveFontFamily(cssVal);
      const floatingCtx = getSelectedFloatingEditableContext();
      if (floatingCtx) {
        const { dom } = floatingCtx;
        const r = dom ? getActiveRange(dom, savedFloatingRangeRef.current) : null;
        const whole = !dom || !r || r.collapsed || isWholeEditorSelected(dom, r);
        if (r && !r.collapsed) {
          handleApplyInlineStyle({ fontFamily: cssVal }, false, whole ? { fontFamily: cssVal } : undefined);
        } else {
          // Format whole floating box + update box fontFamily
          applyCommandToSelectedFloating(
            (boxDom) => {
              const full = document.createRange();
              full.selectNodeContents(boxDom);
              return applyInlineStyleToSelection(boxDom, full, { fontFamily: cssVal });
            },
            { elementPatch: { fontFamily: cssVal }, forceSyncBoxPatch: true }
          );
        }
        if (closePopoverAfter) setOpenPopover(null);
        return;
      }

      const r = getPreferredSavedRange();
      const whole = isWholeEditorSelected(editorRef.current, r);
      if (r && !r.collapsed) {
        handleApplyInlineStyle(
          { fontFamily: cssVal },
          false,
          whole ? { fontFamily: cssVal } : undefined
        );
      } else {
        updateActivePage({ fontFamily: cssVal });
      }
      if (closePopoverAfter) setOpenPopover(null);
    },
    [
      applyCommandToSelectedFloating,
      getPreferredSavedRange,
      getSelectedFloatingEditableContext,
      handleApplyInlineStyle,
      isWholeEditorSelected,
      updateActivePage,
    ]
  );

  const handleApplyFontSizeChoice = useCallback(
    (rawPt: number, closePopoverAfter = false) => {
      const next = Math.max(3, Math.min(96, Number(rawPt.toFixed(1))));
      setActiveFontSizePt(next);
      const floatingCtx = getSelectedFloatingEditableContext();
      if (floatingCtx) {
        const { dom } = floatingCtx;
        const r = dom ? getActiveRange(dom, savedFloatingRangeRef.current) : null;
        const syncBox = !dom || !r || r.collapsed || isWholeEditorSelected(dom, r);
        if (r && !r.collapsed) {
          handleApplyInlineStyle(
            { fontSize: `${next}pt` },
            closePopoverAfter,
            syncBox ? { fontSizePt: next } : undefined
          );
        } else {
          // Format full Textbox cleanly down to 3pt so existing text inside box reflects 3pt right away
          applyCommandToSelectedFloating(
            (boxDom) => {
              const full = document.createRange();
              full.selectNodeContents(boxDom);
              return applyInlineStyleToSelection(boxDom, full, { fontSize: `${next}pt` });
            },
            { elementPatch: { fontSizePt: next }, forceSyncBoxPatch: true }
          );
          if (closePopoverAfter) setOpenPopover(null);
        }
        return;
      }

      const r = getPreferredSavedRange();
      const syncPage = !r || r.collapsed || isWholeEditorSelected(editorRef.current, r);
      handleApplyInlineStyle(
        { fontSize: `${next}pt` },
        closePopoverAfter,
        syncPage ? { fontSizePt: next } : undefined
      );
    },
    [
      applyCommandToSelectedFloating,
      getPreferredSavedRange,
      getSelectedFloatingEditableContext,
      handleApplyInlineStyle,
      isWholeEditorSelected,
    ]
  );

  const handleApplyInlinePopoverStyle = useCallback(
    (
      styles: Parameters<typeof applyInlineStyleToSelection>[2],
      extraPagePatch?: Partial<LessonPrintPage>,
      extraFloatingPatch?: Partial<PrintFloatingElement>,
      closeAfter = false
    ) => {
      const floatingCtx = getSelectedFloatingEditableContext();
      if (floatingCtx) {
        const { dom } = floatingCtx;
        const r = dom ? getActiveRange(dom, savedFloatingRangeRef.current) : null;
        if (r && !r.collapsed) {
          const syncBox = !dom || isWholeEditorSelected(dom, r);
          handleApplyInlineStyle(
            styles,
            closeAfter,
            syncBox ? extraPagePatch : undefined,
            syncBox ? extraFloatingPatch : undefined
          );
        } else {
          applyCommandToSelectedFloating(
            (boxDom) => {
              const full = document.createRange();
              full.selectNodeContents(boxDom);
              return applyInlineStyleToSelection(boxDom, full, styles);
            },
            {
              elementPatch: extraFloatingPatch,
              forceSyncBoxPatch: Boolean(extraFloatingPatch),
            }
          );
          if (closeAfter) setOpenPopover(null);
        }
        return;
      }
      const r = getPreferredSavedRange();
      const whole = isWholeEditorSelected(editorRef.current, r);
      handleApplyInlineStyle(styles, closeAfter, whole ? extraPagePatch : undefined);
    },
    [
      applyCommandToSelectedFloating,
      getPreferredSavedRange,
      getSelectedFloatingEditableContext,
      handleApplyInlineStyle,
      isWholeEditorSelected,
    ]
  );

  const handleApplyLineSpacingChoice = useCallback(
    (lh: number, closeAfter = false) => {
      setActiveLineHeight(lh);
      const floatingCtx = getSelectedFloatingEditableContext();
      if (floatingCtx) {
        const { dom } = floatingCtx;
        const r = dom ? getActiveRange(dom, savedFloatingRangeRef.current) : null;
        const syncBox = !dom || !r || r.collapsed || isWholeEditorSelected(dom, r);
        applyCommandToSelectedFloating(
          (boxDom, range) => {
            let targetRange = range;
            if (syncBox) {
              const full = document.createRange();
              full.selectNodeContents(boxDom);
              targetRange = full;
            }
            return applyBlockStyleToSelection(boxDom, targetRange, { lineHeight: String(lh) });
          },
          syncBox ? { elementPatch: { lineHeight: lh }, forceSyncBoxPatch: true } : undefined
        );
        if (closeAfter) setOpenPopover(null);
        return;
      }
      const r = getPreferredSavedRange();
      const syncPage = !r || r.collapsed || isWholeEditorSelected(editorRef.current, r);
      handleApplyBlockStyle(
        { lineHeight: String(lh) },
        closeAfter,
        syncPage ? { lineHeight: lh } : undefined
      );
    },
    [
      applyCommandToSelectedFloating,
      getPreferredSavedRange,
      getSelectedFloatingEditableContext,
      handleApplyBlockStyle,
      isWholeEditorSelected,
    ]
  );

  const handleApplyWordSpacingChoice = useCallback(
    (wsp: number) => {
      setActiveWordSpacingPx(wsp);
      const cssWord = wsp === 0 ? 'normal' : `${wsp}px`;
      const floatingCtx = getSelectedFloatingEditableContext();
      if (floatingCtx) {
        const { dom } = floatingCtx;
        const r = dom ? getActiveRange(dom, savedFloatingRangeRef.current) : null;
        const syncBox = !dom || !r || r.collapsed || isWholeEditorSelected(dom, r);
        if (r && !r.collapsed) {
          handleApplyInlineStyle(
            { wordSpacing: cssWord },
            false,
            undefined,
            syncBox ? { wordSpacingPx: wsp } : undefined
          );
        } else {
          applyCommandToSelectedFloating(
            (boxDom) => {
              const full = document.createRange();
              full.selectNodeContents(boxDom);
              return applyInlineStyleToSelection(boxDom, full, { wordSpacing: cssWord });
            },
            { elementPatch: { wordSpacingPx: wsp }, forceSyncBoxPatch: true }
          );
        }
        return;
      }
      const r = getPreferredSavedRange();
      if (r && !r.collapsed) {
        handleApplyInlineStyle({ wordSpacing: cssWord }, false);
      } else {
        handleApplyBlockStyle({ wordSpacing: cssWord }, false);
      }
    },
    [
      applyCommandToSelectedFloating,
      getPreferredSavedRange,
      getSelectedFloatingEditableContext,
      handleApplyBlockStyle,
      handleApplyInlineStyle,
      isWholeEditorSelected,
    ]
  );

  const handleFloatingBodyContextUpdate = useCallback(
    (elementId: string, bodyEl: HTMLDivElement) => {
      activeFloatingBodyRef.current = { elementId, dom: bodyEl };
      if (typeof document !== 'undefined' && document.activeElement === bodyEl) {
        keyboardTargetRef.current = 'floating';
        isKeyboardIntendedRef.current = true;
        lastKeepKeyboardAtRef.current = Date.now();
      }
      const r = getActiveRange(bodyEl, null);
      if (r && isRangeValidInRoot(bodyEl, r)) {
        savedFloatingRangeRef.current = r.cloneRange();
      }
      if (typeof window !== 'undefined') {
        const anchor = r?.startContainer;
        const inspectEl =
          anchor?.nodeType === Node.ELEMENT_NODE
            ? (anchor as HTMLElement)
            : anchor?.parentElement || bodyEl;
        if (inspectEl && bodyEl.contains(inspectEl)) {
          const cs = window.getComputedStyle(inspectEl);
          const px = parseFloat(cs.fontSize);
          if (Number.isFinite(px) && px > 0) {
            setActiveFontSizePt(Math.max(3, Math.round(((px * 72) / 96) * 2) / 2));
            const lhPx = parseFloat(cs.lineHeight);
            if (Number.isFinite(lhPx) && lhPx > 0) {
              const ratio = Math.round((lhPx / px) * 20) / 20;
              if (ratio >= 0.7 && ratio <= 4) setActiveLineHeight(ratio);
            }
          }
          const lsPx = parseFloat(cs.letterSpacing);
          if (Number.isFinite(lsPx)) {
            setActiveLetterSpacingPx(Math.round(lsPx * 4) / 4);
          }
          const wsPx = parseFloat(cs.wordSpacing);
          if (Number.isFinite(wsPx)) {
            setActiveWordSpacingPx(Math.round(wsPx * 2) / 2);
          }
        }
      }
    },
    []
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

  const insertTokenIntoHeaderFooterField = useCallback(
    (target: 'header' | 'footer', token: string) => {
      if (!activePage || !isActivePageEditable) return;
      const inputEl = target === 'header' ? headerInputRef.current : footerInputRef.current;
      const currentVal =
        target === 'header' ? activePage.headerText || '' : activePage.footerText || '';
      const startPos =
        inputEl && typeof inputEl.selectionStart === 'number'
          ? inputEl.selectionStart
          : currentVal.length;
      const endPos =
        inputEl && typeof inputEl.selectionEnd === 'number'
          ? inputEl.selectionEnd
          : startPos;
      const before = currentVal.slice(0, startPos);
      const after = currentVal.slice(endPos);
      const needsLeadingSpace = before.length > 0 && !/\s$/.test(before);
      const needsTrailingSpace = after.length > 0 && !/^\s/.test(after);
      const insertStr = `${needsLeadingSpace ? ' ' : ''}${token}${needsTrailingSpace ? ' ' : ''}`;
      const nextVal = `${before}${insertStr}${after}`;
      const nextCursor = before.length + insertStr.length;
      if (target === 'header') {
        updateActivePage({ headerText: nextVal, showHeader: true });
      } else {
        updateActivePage({ footerText: nextVal, showFooter: true });
      }
      if (inputEl && typeof window !== 'undefined') {
        window.requestAnimationFrame(() => {
          inputEl.focus();
          try {
            inputEl.setSelectionRange(nextCursor, nextCursor);
          } catch {
            // ignore
          }
        });
      }
    },
    [activePage, isActivePageEditable, updateActivePage]
  );

  const handleInjectTokenToFloating = useCallback(
    (elementId: string, token: string) => {
      if (!activePage || !isActivePageEditable) return;
      const targetEl = (activePage.floatingItems || []).find((el) => el.id === elementId);
      if (!targetEl || targetEl.kind === 'image') return;
      const raw = (targetEl.html || '').trim() || '<p style="margin:0;"></p>';
      let nextHtml = raw;
      if (/<\/(p|div|span)>\s*$/i.test(raw)) {
        nextHtml = raw.replace(/<\/(p|div|span)>\s*$/i, (closing) => ` ${token}${closing}`);
      } else {
        nextHtml = `${raw} ${token}`;
      }
      handleUpdateFloatingElement(elementId, { html: nextHtml });
      showQuickToast(`បានបញ្ចូល ${token} ទៅក្នុង ${targetEl.repeatRole === 'footer' ? 'Footer' : 'Header'}!`);
    },
    [activePage, handleUpdateFloatingElement, isActivePageEditable, showQuickToast]
  );

  const handleDeleteFloatingElement = useCallback(
    (id: string) => {
      if (!activePage || !isPageEditable(activePage)) return;
      const currPages = pagesRef.current;
      const targetEl = (activePage.floatingItems || []).find((el) => el.id === id);
      const syncGroupId =
        targetEl && (targetEl.repeatRole === 'header' || targetEl.repeatRole === 'footer')
          ? targetEl.repeatGroupId || targetEl.id
          : null;
      const now = Date.now();
      const nextPages = currPages.map((p) => {
        if (p.id === activePage.id) {
          return {
            ...p,
            floatingItems: (p.floatingItems || []).filter((el) => el.id !== id),
            updatedAt: now,
          };
        }
        if (syncGroupId && isPageEditable(p)) {
          const filtered = (p.floatingItems || []).filter(
            (el) => el.repeatGroupId !== syncGroupId && el.id !== syncGroupId
          );
          if (filtered.length !== (p.floatingItems || []).length) {
            return { ...p, floatingItems: filtered, updatedAt: now };
          }
        }
        return p;
      });
      pagesRef.current = nextPages;
      onChange(nextPages);
      if (selectedFloatingId === id) setSelectedFloatingId(null);
    },
    [activePage, onChange, selectedFloatingId]
  );

  const handleSetFloatingRepeatRole = useCallback(
    (id: string, nextRole: FloatingRepeatRole) => {
      if (!activePage) return;
      const currPages = pagesRef.current;
      const targetEl = (activePage.floatingItems || []).find((el) => el.id === id);
      if (!targetEl) return;
      const groupId = targetEl.repeatGroupId || targetEl.id;
      const now = Date.now();

      if (nextRole === 'none') {
        // Keep only on active page, clear repeat role, remove synced copies from other pages
        const nextPages = currPages.map((p) => {
          if (p.id === activePage.id) {
            return {
              ...p,
              floatingItems: (p.floatingItems || []).map((el) =>
                el.id === id ? { ...el, repeatRole: undefined, repeatGroupId: undefined } : el
              ),
              updatedAt: now,
            };
          }
          const filtered = (p.floatingItems || []).filter(
            (el) => el.repeatGroupId !== groupId && el.id !== groupId
          );
          if (filtered.length !== (p.floatingItems || []).length) {
            return { ...p, floatingItems: filtered, updatedAt: now };
          }
          return p;
        });
        pagesRef.current = nextPages;
        onChange(nextPages);
        showQuickToast('បានប្តូរជាធាតុធម្មតា (សម្រាប់តែទំព័រនេះ)');
        return;
      }

      const updatedMaster: PrintFloatingElement = {
        ...targetEl,
        repeatRole: nextRole,
        repeatGroupId: groupId,
      };
      const nextPages = currPages.map((p) => {
        if (p.id === activePage.id) {
          return {
            ...p,
            floatingItems: (p.floatingItems || []).map((el) =>
              el.id === id ? updatedMaster : el
            ),
            updatedAt: now,
          };
        }
        const existingIdx = (p.floatingItems || []).findIndex(
          (el) => el.repeatGroupId === groupId || el.id === groupId
        );
        const list = [...(p.floatingItems || [])];
        if (existingIdx >= 0) {
          list[existingIdx] = { ...updatedMaster, id: list[existingIdx].id };
        } else {
          list.push({ ...updatedMaster, id: generateFloatingElementId() });
        }
        return { ...p, floatingItems: list, updatedAt: now };
      });
      pagesRef.current = nextPages;
      onChange(nextPages);
      showQuickToast(
        nextRole === 'header'
          ? 'បានកំណត់ជា Header លើគ្រប់ទំព័រ! (អាចអូសកែទីតាំង និងទំហំបាន)'
          : 'បានកំណត់ជា Footer លើគ្រប់ទំព័រ! (អាចអូសកែទីតាំង និងទំហំបាន)'
      );
    },
    [activePage, onChange, showQuickToast]
  );

  // Create/Convert Header or Footer Moveable Floating Elements
  const handleCreateHeaderFooterFloating = useCallback(
    (
      role: 'header' | 'footer',
      kind: 'image' | 'textbox',
      imageUrl?: string,
      options?: { fromBand?: boolean }
    ) => {
      if (!activePage || !isActivePageEditable) return;
      const dims = getPageDimensions(activePage.template, activePage.orientation);
      const pageWMm = dims.widthCm * 10;
      const pageHMm = dims.heightCm * 10;
      const groupId = generateFloatingElementId();
      const rootId = activePage.parentPageId || activePage.id;

      const rawBandText =
        options?.fromBand
          ? role === 'header'
            ? (activePage.headerText || '').trim()
            : (activePage.footerText || '').trim()
          : '';
      const escapedBandHtml = rawBandText
        ? `<p style="margin:0;">${rawBandText
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')}</p>`
        : role === 'header'
        ? `<p style="margin:0;">${postTitle ? postTitle.replace(/</g, '&lt;') : 'ក្បាលទំព័រ (Header) — សាលា...'}</p>`
        : `<p style="margin:0;">ជើងទំព័រ (Footer) — ទំព័រ {{page}} / {{total}}</p>`;

      const bandFontSize =
        role === 'header'
          ? activePage.headerFontSizePt || Math.max(3, Number(((activePage.fontSizePt || 11) * 0.78).toFixed(1)))
          : activePage.footerFontSizePt || Math.max(3, Number(((activePage.fontSizePt || 11) * 0.76).toFixed(1)));

      const overrides: Partial<PrintFloatingElement> =
        kind === 'image'
          ? {
              imageUrl: imageUrl || '',
              widthMm: Math.round(Math.min(pageWMm * 0.25, 36)),
              xMm: Math.max(4, activePage.marginLeftMm || 10),
              yMm: role === 'header' ? 3 : Math.max(4, Math.round(pageHMm - 16)),
              repeatRole: role,
              repeatGroupId: groupId,
            }
          : {
              widthMm: Math.round(Math.max(40, pageWMm - (activePage.marginLeftMm || 10) - (activePage.marginRightMm || 10))),
              xMm: Math.max(4, activePage.marginLeftMm || 10),
              yMm: role === 'header' ? 3 : Math.max(4, Math.round(pageHMm - 13)),
              html: escapedBandHtml,
              fillColor: 'transparent',
              strokeStyle: 'none',
              strokeWidthPt: 0,
              paddingMm: 1,
              fontFamily: activePage.fontFamily || "'Kantumruy Pro', 'Battambang', 'Inter', sans-serif",
              fontSizePt: Math.max(3, bandFontSize),
              textColor:
                options?.fromBand
                  ? role === 'header'
                    ? activePage.headerTextColor || '#475569'
                    : activePage.footerTextColor || '#475569'
                  : '#475569',
              textAlign:
                options?.fromBand
                  ? role === 'header'
                    ? activePage.headerAlign || 'left'
                    : activePage.footerAlign || 'center'
                  : role === 'footer'
                  ? 'center'
                  : 'left',
              repeatRole: role,
              repeatGroupId: groupId,
            };

      const created = createFloatingElement(kind, activePage, overrides);
      const now = Date.now();
      const nextPages = pagesRef.current.map((p) => {
        const inActiveDoc = p.id === rootId || p.parentPageId === rootId;
        if (!inActiveDoc || !isPageEditable(p)) return p;
        const clone = p.id === activePage.id ? created : { ...created, id: generateFloatingElementId() };
        const clearBandPatch: Partial<LessonPrintPage> = options?.fromBand
          ? role === 'header'
            ? {
                headerText: '',
                showHeader: Boolean(p.headerImageUrl?.trim()) || (p.headerDividerStyle && p.headerDividerStyle !== 'none') ? p.showHeader : false,
              }
            : {
                footerText: '',
                showFooter: Boolean(p.footerImageUrl?.trim()) || (p.footerDividerStyle && p.footerDividerStyle !== 'none') ? p.showFooter : false,
              }
          : {};
        return {
          ...p,
          ...clearBandPatch,
          floatingItems: [...(p.floatingItems || []), clone],
          updatedAt: now,
        };
      });
      pagesRef.current = nextPages;
      onChange(nextPages);
      setSelectedFloatingId(created.id);
      setOpenPopover(null);
      showQuickToast(
        options?.fromBand
          ? role === 'header'
            ? 'បានបំប្លែង Header ជាប្រអប់ Float អូសផ្លាស់ទីបាន — ចុចអូស ឬកែទំហំ/អក្សរតាមចិត្ត!'
            : 'បានបំប្លែង Footer ជាប្រអប់ Float អូសផ្លាស់ទីបាន — ចុចអូស ឬកែទំហំ/អក្សរតាមចិត្ត!'
          : role === 'header'
          ? `បានបន្ថែម ${kind === 'image' ? 'រូបភាព' : 'Textbox'} Header អូសផ្លាស់ទីបាន!`
          : `បានបន្ថែម ${kind === 'image' ? 'រូបភាព' : 'Textbox'} Footer អូសផ្លាស់ទីបាន!`
      );
    },
    [activePage, isActivePageEditable, isPageEditable, onChange, postTitle, showQuickToast]
  );

  const handleApplyHeaderFooterToAllPages = useCallback(() => {
    if (!activePage) return;
    const rootId = activePage.parentPageId || activePage.id;
    const pinnedHF = (activePage.floatingItems || [])
      .filter((fi) => fi.repeatRole === 'header' || fi.repeatRole === 'footer')
      .map((fi) => ({ ...fi, repeatGroupId: fi.repeatGroupId || fi.id }));
    const now = Date.now();
    let docPageCount = 0;

    const nextPages = pagesRef.current.map((p) => {
      const inActiveDoc = p.id === rootId || p.parentPageId === rootId;
      if (!inActiveDoc) return p;
      docPageCount += 1;
      if (p.id === activePage.id) return p;
      const bodyFloating = (p.floatingItems || []).filter(
        (fi) => fi.repeatRole !== 'header' && fi.repeatRole !== 'footer'
      );
      const clonedHF = pinnedHF.map((fi) => ({ ...fi, id: generateFloatingElementId() }));
      return {
        ...p,
        showHeader: activePage.showHeader,
        headerText: activePage.headerText,
        headerAlign: activePage.headerAlign,
        headerTextColor: activePage.headerTextColor,
        headerFontSizePt: activePage.headerFontSizePt,
        headerImageUrl: activePage.headerImageUrl,
        headerImageHeightMm: activePage.headerImageHeightMm,
        headerImagePosition: activePage.headerImagePosition,
        headerDividerStyle: activePage.headerDividerStyle,
        headerDividerColor: activePage.headerDividerColor,
        headerDividerWidthPt: activePage.headerDividerWidthPt,
        showFooter: activePage.showFooter,
        footerText: activePage.footerText,
        footerAlign: activePage.footerAlign,
        footerTextColor: activePage.footerTextColor,
        footerFontSizePt: activePage.footerFontSizePt,
        footerImageUrl: activePage.footerImageUrl,
        footerImageHeightMm: activePage.footerImageHeightMm,
        footerImagePosition: activePage.footerImagePosition,
        footerDividerStyle: activePage.footerDividerStyle,
        footerDividerColor: activePage.footerDividerColor,
        footerDividerWidthPt: activePage.footerDividerWidthPt,
        showPageNumber: activePage.showPageNumber,
        pageNumberPosition: activePage.pageNumberPosition,
        pageNumberFormat: activePage.pageNumberFormat,
        pageNumberStart: activePage.pageNumberStart,
        pageNumberColor: activePage.pageNumberColor,
        pageNumberFontSizePt: activePage.pageNumberFontSizePt,
        hidePageNumberOnFirst: activePage.hidePageNumberOnFirst,
        floatingItems: [...bodyFloating, ...clonedHF],
        updatedAt: now,
      };
    });

    pagesRef.current = nextPages;
    onChange(nextPages);
    showQuickToast(
      `បានអនុវត្ត Header / Footer & លេខទំព័រ លើគ្រប់ ${Math.max(1, docPageCount)} ទំព័រក្នុងឯកសារនេះ!`
    );
  }, [activePage, onChange, showQuickToast]);

  const handleUploadHfImageFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (e.target) e.target.value = '';
    const target = hfUploadTarget;
    setHfUploadTarget(null);
    if (!file || !target) return;

    try {
      setIsUploadingHfImage(true);
      const url = await uploadImageFile(file, postCode);
      if (target === 'headerBand') {
        updateActivePage({ headerImageUrl: url, showHeader: true });
        showQuickToast('បានបញ្ចូលរូបភាពក្បាលទំព័រ (Header) រួចរាល់!');
      } else if (target === 'footerBand') {
        updateActivePage({ footerImageUrl: url, showFooter: true });
        showQuickToast('បានបញ្ចូលរូបភាពជើងទំព័រ (Footer) រួចរាល់!');
      } else if (target === 'headerFloat') {
        handleCreateHeaderFooterFloating('header', 'image', url);
      } else if (target === 'footerFloat') {
        handleCreateHeaderFooterFloating('footer', 'image', url);
      } else if (target === 'watermarkImage') {
        updateActivePage({ watermarkImageUrl: url, watermarkEnabled: true, watermarkType: 'image' });
        showQuickToast('បានបញ្ចូលរូបភាព Watermark រួចរាល់!');
      }
    } catch (err) {
      console.error('Upload header/footer image failed:', err);
      alert('បរាជ័យក្នុងការបញ្ចូលរូបភាព។ សូមសាកល្បងម្តងទៀត!');
    } finally {
      setIsUploadingHfImage(false);
    }
  };

  const handleApplyWatermarkToAllPages = useCallback(() => {
    if (!activePage) return;
    const rootId = activePage.parentPageId || activePage.id;
    const now = Date.now();
    let docPageCount = 0;
    const nextPages = pagesRef.current.map((p) => {
      const inActiveDoc = p.id === rootId || p.parentPageId === rootId;
      if (!inActiveDoc) return p;
      docPageCount += 1;
      return p.id === activePage.id
        ? p
        : {
            ...p,
            watermarkEnabled: Boolean(activePage.watermarkEnabled),
            watermarkType: activePage.watermarkType || 'text',
            watermarkText: activePage.watermarkText ?? 'CONFIDENTIAL',
            watermarkImageUrl: activePage.watermarkImageUrl || '',
            watermarkColor: activePage.watermarkColor || '#64748b',
            watermarkOpacity: activePage.watermarkOpacity ?? 0.12,
            watermarkFontSizePt: activePage.watermarkFontSizePt ?? 42,
            watermarkImageWidthMm: activePage.watermarkImageWidthMm ?? 75,
            watermarkRotationDeg: activePage.watermarkRotationDeg ?? -32,
            watermarkLayout: activePage.watermarkLayout || 'single',
            updatedAt: now,
          };
    });
    pagesRef.current = nextPages;
    onChange(nextPages);
    showQuickToast(`បានអនុវត្ត Watermark លើគ្រប់ ${Math.max(1, docPageCount)} ទំព័រក្នុងឯកសារនេះ!`);
  }, [activePage, onChange, showQuickToast]);

  // --- Reusable Style Presets (Save / Apply / Default / Delete) ---
  const persistStylePresets = useCallback(async (nextList: PrintDocStylePreset[]) => {
    const serialized = serializePrintDocStylePresetsForDb(nextList);
    setStylePresets(serialized);
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(STYLE_PRESETS_STORAGE_KEY, JSON.stringify(serialized));
      } catch {
        // ignore
      }
    }
    try {
      setStylePresetSaving(true);
      await settingsService.add({ presets: serialized }, 'printDocStylePresets');
    } catch (err) {
      console.error('Failed to save print doc style presets to Firestore:', err);
    } finally {
      setStylePresetSaving(false);
    }
  }, []);

  const handleSaveStylePreset = useCallback(
    async (mode: 'new' | 'update') => {
      if (!activePage) return;
      const existing =
        mode === 'update' && selectedStylePresetId
          ? stylePresets.find((pr) => pr.id === selectedStylePresetId)
          : undefined;
      const chosenName =
        stylePresetNameInput.trim() ||
        existing?.name ||
        `${PRINT_TEMPLATE_MAP[activePage.template]?.shortLabel || 'A4'} · ${activePage.fontSizePt}pt · ${activePage.pageColumns}ជួរ`;

      const captured = extractStylePresetFromPage(activePage, chosenName, {
        id: existing?.id,
        isDefault: existing?.isDefault,
        includeHeaderFooter: presetIncludeHF,
        paragraphSpacingPt: activePage.paragraphSpacingPt ?? activeParaGapPt,
        createdById: existing?.createdById || resolvedUser.userId || undefined,
        createdByName: existing?.createdByName || resolvedUser.authorName || undefined,
      });

      const nextList = existing
        ? stylePresets.map((pr) => (pr.id === existing.id ? captured : pr))
        : [captured, ...stylePresets];

      await persistStylePresets(nextList);
      setSelectedStylePresetId(captured.id);
      setStylePresetNameInput(captured.name);
      showQuickToast(
        existing
          ? `បានធ្វើបច្ចុប្បន្នភាព Preset «${captured.name}» រួចរាល់!`
          : `បានរក្សាទុក Preset «${captured.name}» រួចរាល់!`
      );
    },
    [
      activePage,
      activeParaGapPt,
      persistStylePresets,
      presetIncludeHF,
      selectedStylePresetId,
      resolvedUser.authorName,
      resolvedUser.userId,
      showQuickToast,
      stylePresetNameInput,
      stylePresets,
    ]
  );

  const handleApplyStylePreset = useCallback(
    (preset: PrintDocStylePreset, scope: 'current' | 'all') => {
      if (!activePage || !isActivePageEditable) return;
      const rootId = activePage.parentPageId || activePage.id;
      const syncOptions = { syncContentTypography: presetSyncContentTypography };
      const nextPages = pagesRef.current.map((p) => {
        const shouldApply =
          scope === 'all' || p.id === activePage.id || p.id === rootId || p.parentPageId === rootId;
        return shouldApply && isPageEditable(p)
          ? applyStylePresetToPage(p, preset, syncOptions)
          : p;
      });
      const updatedActive = nextPages.find((p) => p.id === activePage.id);
      if (updatedActive) {
        if (editorRef.current) {
          editorRef.current.innerHTML = updatedActive.html || '<p><br /></p>';
          lastLoadedPageKeyRef.current = updatedActive.id;
        }
        pushHistorySnapshot(updatedActive.id, updatedActive.html || '<p><br /></p>');
      }
      pagesRef.current = nextPages;
      onChange(nextPages);
      savedRangeRef.current = null;
      lastExpandedRangeRef.current = null;
      setSelectedTextPreview('');
      setActiveFontFamily(preset.fontFamily);
      setActiveFontSizePt(preset.fontSizePt);
      setActiveLineHeight(preset.lineHeight);
      setActiveLetterSpacingPx(preset.letterSpacingPx);
      setActiveTextColor(preset.textColor);
      setActiveParaGapPt(preset.paragraphSpacingPt ?? 4);
      setSelectedStylePresetId(preset.id);
      setStylePresetNameInput(preset.name);
      setOpenPopover(null);
      showQuickToast(
        scope === 'all'
          ? `បានអនុវត្ត Preset «${preset.name}» លើគ្រប់ ${nextPages.length} ទំព័រ!`
          : `បានអនុវត្ត Preset «${preset.name}» លើទំព័រនេះ!`
      );
    },
    [activePage, onChange, presetSyncContentTypography, pushHistorySnapshot, showQuickToast]
  );

  const handleToggleDefaultStylePreset = useCallback(
    async (presetId: string) => {
      const target = stylePresets.find((pr) => pr.id === presetId);
      if (!target) return;
      const nextDefault = !target.isDefault;
      const nextList = stylePresets.map((pr) => ({
        ...pr,
        isDefault: pr.id === presetId ? nextDefault : false,
      }));
      await persistStylePresets(nextList);
      showQuickToast(
        nextDefault
          ? `បានកំណត់ «${target.name}» ជា Preset លំនាំដើមសម្រាប់ទំព័រថ្មី!`
          : 'បានដកការកំណត់ Preset លំនាំដើម។'
      );
    },
    [persistStylePresets, showQuickToast, stylePresets]
  );

  const handleDeleteStylePreset = useCallback(
    async (presetId: string) => {
      if (!canManagePresetsDelete) return;
      const target = stylePresets.find((pr) => pr.id === presetId);
      if (!target) return;
      if (!window.confirm(`លុប Preset «${target.name}» មែនទេ?`)) return;
      const nextList = stylePresets.filter((pr) => pr.id !== presetId);
      await persistStylePresets(nextList);
      if (selectedStylePresetId === presetId) {
        setSelectedStylePresetId(null);
        setStylePresetNameInput('');
      }
      showQuickToast(`បានលុប Preset «${target.name}»`);
    },
    [canManagePresetsDelete, persistStylePresets, selectedStylePresetId, showQuickToast, stylePresets]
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
      if (!id) {
        activeFloatingBodyRef.current = null;
        savedFloatingRangeRef.current = null;
        keyboardTargetRef.current = 'doc';
      } else if (activeFloatingBodyRef.current?.elementId !== id) {
        savedFloatingRangeRef.current = null;
      }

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
      if (id && activePage) {
        const picked = (activePage.floatingItems || []).find((fi) => fi.id === id);
        if (picked && picked.kind !== 'image') {
          if (picked.fontSizePt) setActiveFontSizePt(picked.fontSizePt);
          if (picked.fontFamily) setActiveFontFamily(picked.fontFamily);
          if (picked.textColor) setActiveTextColor(picked.textColor);
          if (picked.lineHeight) setActiveLineHeight(picked.lineHeight);
          setActiveLetterSpacingPx(picked.letterSpacingPx || 0);
          setActiveWordSpacingPx(picked.wordSpacingPx || 0);
          setActiveParaGapPt(picked.paragraphSpacingPt ?? 4);
        }
      }
    },
    [
      activePage,
      formatBrushFloatingStyle,
      formatBrushMode,
      handleUpdateFloatingElement,
      showQuickToast,
    ]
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
    const nextDocNum = documentGroups.length + 1;
    let created = createDefaultPrintPage(template, nextDocNum, initialHtml);
    const defaultPreset = stylePresets.find((pr) => pr.isDefault);
    if (defaultPreset) {
      created = {
        ...applyStylePresetToPage(created, defaultPreset),
        template,
      };
    }
    created.title =
      customTitle || `ឯកសារ ${nextDocNum} (${PRINT_TEMPLATE_MAP[template].shortLabel})`;
    created = stampPrintPageOwner(created, resolvedUser);
    const nextPages = [...pages, created];
    onChange(nextPages);
    setActivePageId(created.id);
    setOpenPopover(null);
  };

  const handleAddNestedContinuationPage = (parentPage: LessonPrintPage) => {
    const rootId = parentPage.parentPageId || parentPage.id;
    const rootPage = pages.find((p) => p.id === rootId) || parentPage;
    if (!isPageEditable(rootPage)) return;
    const existingChildren = pages.filter((p) => p.parentPageId === rootId);
    const nextContIdx = existingChildren.length + 2;
    const created = stampPrintPageOwner(
      createContinuationPrintPage(rootPage, rootId, nextContIdx),
      resolvedUser
    );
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

  const handleRenameDocumentGroup = (docId: string, rawTitle: string) => {
    const trimmed = rawTitle.trim();
    setRenamingDocId(null);
    if (!trimmed) return;
    const rootTarget = pagesRef.current.find((p) => p.id === docId);
    if (rootTarget && !isPageEditable(rootTarget)) return;
    const now = Date.now();
    onChange(
      pagesRef.current.map((p) => (p.id === docId ? { ...p, title: trimmed, updatedAt: now } : p))
    );
  };

  const handleDuplicateDocumentGroup = (group: PrintDocumentGroup) => {
    const now = Date.now();
    const newRootId = generatePrintPageId();
    const clonedPages: LessonPrintPage[] = group.pages.map((pg, idx) =>
      stampPrintPageOwner(
        {
          ...pg,
          id: idx === 0 ? newRootId : generatePrintPageId(),
          parentPageId: idx === 0 ? undefined : newRootId,
          continuationIndex: idx === 0 ? undefined : pg.continuationIndex || idx + 1,
          title: idx === 0 ? `${group.title} (ចម្លង)` : pg.title,
          updatedAt: now,
        },
        resolvedUser
      )
    );
    const idx = documentGroups.findIndex((g) => g.docId === group.docId);
    const nextGroups = [...documentGroups];
    const copiedGroup: PrintDocumentGroup = {
      ...group,
      docId: newRootId,
      rootPage: clonedPages[0],
      pages: clonedPages,
      title: clonedPages[0].title,
      updatedAt: now,
    };
    nextGroups.splice(idx + 1, 0, copiedGroup);
    onChange(flattenPrintDocumentGroups(nextGroups));
    setActivePageId(newRootId);
  };

  const handleMoveDocumentGroup = (docIdx: number, dir: -1 | 1) => {
    const target = docIdx + dir;
    if (target < 0 || target >= documentGroups.length) return;
    const nextGroups = [...documentGroups];
    const [moved] = nextGroups.splice(docIdx, 1);
    nextGroups.splice(target, 0, moved);
    onChange(flattenPrintDocumentGroups(nextGroups));
  };

  const handleDeleteDocumentGroup = (group: PrintDocumentGroup) => {
    if (!isPageEditable(group.rootPage)) return;
    if (
      group.pageCount > 1 &&
      typeof window !== 'undefined' &&
      !window.confirm(`លុបឯកសារ «${group.title}» ទាំង ${group.pageCount} ទំព័រមែនទេ?`)
    ) {
      return;
    }
    const nextPages = pagesRef.current.filter(
      (p) => p.id !== group.docId && p.parentPageId !== group.docId
    );
    onChange(nextPages);
    if (activeDocGroup?.docId === group.docId) {
      setActivePageId(nextPages[0]?.id || '');
    }
  };

  const handleDeletePage = (id: string) => {
    const targetPage = pages.find((p) => p.id === id);
    if (!isPageEditable(targetPage)) return;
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
      const targetGroup = nextPages.find((p) => p.id === activeDocGroup?.docId || p.parentPageId === activeDocGroup?.docId);
      setActivePageId(targetGroup?.id || nextPages[0]?.id || '');
    }
  };

  const handleTemplateSwitch = (nextTemplate: PrintTemplateId) => {
    if (!activePage || !isActivePageEditable) return;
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
        (p.id === rootId || p.parentPageId === rootId) && isPageEditable(p)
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
    if (!activePage || !isActivePageEditable) return;
    const rootId = activePage.parentPageId || activePage.id;
    onChange(
      pagesRef.current.map((p) =>
        (p.id === rootId || p.parentPageId === rootId) && isPageEditable(p)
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
      activePage && isActivePageEditable && latestHtml !== null
        ? pagesRef.current.map((p) =>
            p.id === activePage.id ? { ...p, html: latestHtml, updatedAt: Date.now() } : p
          )
        : pagesRef.current;
    if (activePage && isActivePageEditable && latestHtml !== null && latestHtml !== activePage.html) {
      onChange(latestPages);
    }
    const nextGroups = groupPrintPagesIntoDocuments(latestPages);
    const dirtyDocIds = nextGroups
      .filter((g) => lastSavedGroupJsonRef.current.get(g.docId) !== JSON.stringify(g.pages))
      .map((g) => g.docId);

    try {
      setQuickSaveState('saving');
      await onQuickSave(latestPages, dirtyDocIds);
      lastSavedGroupJsonRef.current = new Map(
        nextGroups.map((g) => [g.docId, JSON.stringify(g.pages)])
      );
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
  const dims = earlyDims;
  const tilingSpec = getA4TilingSpec(activePage.template, activePage.orientation);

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

  const activePageIdx = Math.max(
    0,
    activeDocPages.findIndex((p) => p.id === activePage.id)
  );
  const totalPagesCount = Math.max(1, activeDocPages.length);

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
        position: 'relative',
        zIndex: 1,
      }}
    >
      <div style={{ position: 'relative' }}>
        <PrintPageHeaderBand
          page={activePage}
          pageNumber={activePageIdx + 1}
          totalPages={totalPagesCount}
          tokenContext={editorTokenContext}
        />
        {isActivePageEditable && activePage.showHeader && activePage.headerText?.trim() ? (
          <button
            type="button"
            data-bsis-no-refocus="true"
            onMouseDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
            onClick={(e) => {
              e.stopPropagation();
              handleCreateHeaderFooterFloating('header', 'textbox', undefined, { fromBand: true });
            }}
            title="បំប្លែង Header នេះជាប្រអប់ Float អូសផ្លាស់ទីបានសេរី"
            style={{
              position: 'absolute',
              right: '2px',
              top: '1px',
              zIndex: 5,
              padding: '1px 6px',
              borderRadius: '4px',
              border: '1px solid #93c5fd',
              background: 'rgba(239, 246, 255, 0.94)',
              color: '#1d4ed8',
              fontSize: '9px',
              fontWeight: 700,
              cursor: 'pointer',
              lineHeight: 1.35,
            }}
          >
            ✋ Float Header
          </button>
        ) : null}
      </div>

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
          contentEditable={isActivePageEditable}
          suppressContentEditableWarning
          className="bsis-print-doc-content"
          data-page-content-id={activePage.id}
          data-page-columns={activePage.pageColumns || 1}
          onFocus={() => {
            keyboardTargetRef.current = 'doc';
            savedFloatingRangeRef.current = null;
            if (isActivePageEditable) {
              isKeyboardIntendedRef.current = true;
            }
          }}
          onBlur={(e) => {
            const related = e.relatedTarget as HTMLElement | null;
            if (
              related &&
              (related.tagName === 'INPUT' ||
                related.tagName === 'TEXTAREA' ||
                Boolean(related.closest('[data-floating-box], [data-bsis-no-refocus="true"]')))
            ) {
              isKeyboardIntendedRef.current = false;
              return;
            }
            if (
              Date.now() - lastKeepKeyboardAtRef.current < 700 &&
              isKeyboardIntendedRef.current &&
              isActivePageEditable &&
              typeof window !== 'undefined'
            ) {
              window.requestAnimationFrame(() => {
                if (
                  Date.now() - lastKeepKeyboardAtRef.current < 850 &&
                  isKeyboardIntendedRef.current
                ) {
                  restoreEditorKeyboardIfActive();
                }
              });
              return;
            }
            isKeyboardIntendedRef.current = false;
          }}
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
            cursor: !isActivePageEditable
              ? 'default'
              : formatBrushMode !== 'off' && formatBrushStyle
              ? 'cell'
              : 'text',
            overflowY: activePage.autoFlow !== false || activePage.pageColumns > 1 ? 'hidden' : 'auto',
            overflowX: activePage.autoFlow === false && activePage.pageColumns > 1 ? 'auto' : 'hidden',
            ...columnsStyle,
          }}
        />
      </div>

      <div style={{ position: 'relative' }}>
        <PrintPageFooterBand
          page={activePage}
          pageNumber={activePageIdx + 1}
          totalPages={totalPagesCount}
          tokenContext={editorTokenContext}
        />
        {isActivePageEditable && activePage.showFooter && activePage.footerText?.trim() ? (
          <button
            type="button"
            data-bsis-no-refocus="true"
            onMouseDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
            onClick={(e) => {
              e.stopPropagation();
              handleCreateHeaderFooterFloating('footer', 'textbox', undefined, { fromBand: true });
            }}
            title="បំប្លែង Footer នេះជាប្រអប់ Float អូសផ្លាស់ទីបានសេរី"
            style={{
              position: 'absolute',
              right: '2px',
              bottom: '1px',
              zIndex: 5,
              padding: '1px 6px',
              borderRadius: '4px',
              border: '1px solid #6ee7b7',
              background: 'rgba(236, 253, 245, 0.94)',
              color: '#047857',
              fontSize: '9px',
              fontWeight: 700,
              cursor: 'pointer',
              lineHeight: 1.35,
            }}
          >
            ✋ Float Footer
          </button>
        ) : null}
      </div>
    </div>
  );

  const editorShell = (
    <PopoverKeyboardContext.Provider value={popoverKeyboardHandlers}>
    <div
      ref={editorShellRef}
      onMouseDownCapture={handleShellMouseDownCapture}
      onPointerDownCapture={handleShellPointerDownCapture}
      onClick={handleShellClickBubble}
      onChange={handleShellChangeBubble}
      className={`bsis-print-doc-editor ${isCompactViewport ? 'bsis-compact-ui' : ''}`.trim()}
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
              height: isCompactViewport ? 'calc(100dvh - 74px)' : 'calc(100dvh - 96px)',
              minHeight: isCompactViewport ? '420px' : '500px',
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
      <input
        ref={hfFileInputRef}
        type="file"
        accept="image/*"
        style={{ display: 'none' }}
        onChange={handleUploadHfImageFile}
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
          position: 'sticky',
          top: 0,
          zIndex: 40,
          flexShrink: 0,
        }}
      >
        {/* COMPACT PANEL TOGGLE STRIP (Hide/Show any option row to maximize mobile screen) */}
        <div
          className={isCompactViewport ? 'bsis-touch-ribbon' : undefined}
          style={{
            display: 'flex',
            flexWrap: isCompactViewport ? 'nowrap' : 'wrap',
            alignItems: 'center',
            gap: '0.3rem',
            overflowX: isCompactViewport ? 'auto' : 'visible',
            WebkitOverflowScrolling: 'touch',
            scrollbarWidth: 'none',
            paddingBottom: showTextRow || showFormatRow || showPageSetupRow ? '0.32rem' : 0,
            borderBottom: showTextRow || showFormatRow || showPageSetupRow ? '1px solid #e2e8f0' : 'none',
          }}
        >
          {crossPageSelection && (
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.28rem',
                height: '28px',
                padding: '0 0.45rem',
                borderRadius: '6px',
                background: '#dbeafe',
                border: '1px solid #3b82f6',
                color: '#1e3a8a',
                fontSize: '0.72rem',
                fontWeight: 700,
              }}
              title="អាចចុច Format (Bold, Color, Size, Line Height...), Copy (Ctrl+C), ឬ Delete (Backspace) ឆ្លងទំព័របាន"
            >
              <span>
                ឆ្លងទំព័រ {crossPageSelection.startPageNumber}→{crossPageSelection.endPageNumber}
              </span>
              <button
                type="button"
                onClick={handleCopyCrossPageSelection}
                style={{
                  border: '1px solid #93c5fd',
                  background: '#ffffff',
                  color: '#1d4ed8',
                  borderRadius: '4px',
                  padding: '0 4px',
                  height: '18px',
                  fontSize: '0.66rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
                title="ចម្លង (Ctrl+C)"
              >
                ចម្លង
              </button>
              <button
                type="button"
                onClick={() => handleDeleteCrossPageSelection(false)}
                style={{
                  border: '1px solid #fca5a5',
                  background: '#fee2e2',
                  color: '#b91c1c',
                  borderRadius: '4px',
                  padding: '0 4px',
                  height: '18px',
                  fontSize: '0.66rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
                title="លុប (Delete)"
              >
                លុប
              </button>
              <button
                type="button"
                onClick={clearCrossPageSelection}
                style={{
                  border: 'none',
                  background: 'transparent',
                  color: '#1e40af',
                  cursor: 'pointer',
                  fontSize: '0.82rem',
                  lineHeight: 1,
                  padding: 0,
                  fontWeight: 800,
                }}
                title="បោះបង់ការជ្រើស"
              >
                ×
              </button>
            </span>
          )}
          {selectedTextPreview && !crossPageSelection && (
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
            title="បង្ហាញ ឬលាក់ Folder ឯកសារ Print"
          >
            <AppIcon name="folder" size={13} />
            <span>
              ឯកសារ ({Math.max(1, documentGroups.findIndex((g) => g.docId === activeDocGroup?.docId) + 1)}/{Math.max(1, documentGroups.length)})
              {activeDocPages.length > 1 ? ` · ទំព័រ ${activePageIdx + 1}/${activeDocPages.length}` : ''}
            </span>
          </button>

          {activeDocPages.length > 1 && !crossPageSelection && (
            <button
              type="button"
              onClick={handleStartTouchCrossSelect}
              style={
                touchCrossAnchor
                  ? {
                      ...btnActive,
                      background: '#dbeafe',
                      border: '1px solid #2563eb',
                      color: '#1d4ed8',
                    }
                  : { ...btnBase, background: '#ffffff', border: '1px solid #cbd5e1' }
              }
              title="ជ្រើសអត្ថបទឆ្លងទំព័រងាយស្រួលលើទូរស័ព្ទ (Touch)"
            >
              <span>{touchCrossAnchor ? 'កំពុងរង់ចាំប៉ះចុង...' : 'ឆ្លងទំព័រ'}</span>
            </button>
          )}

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

          {/* SAVE & APPLY STYLE PRESET POPOVER */}
          <div style={{ position: 'relative' }}>
            <button
              type="button"
              onClick={() =>
                setOpenPopover(openPopover === 'stylePresets' ? null : 'stylePresets')
              }
              style={
                openPopover === 'stylePresets'
                  ? {
                      ...btnActive,
                      background: '#4f46e5',
                      color: '#ffffff',
                      border: '1px solid #4338ca',
                    }
                  : {
                      ...btnBase,
                      background: '#eef2ff',
                      color: '#3730a3',
                      border: '1px solid #a5b4fc',
                      fontWeight: 700,
                    }
              }
              title="រក្សាទុក ឬជ្រើសប្រើ Preset ការកំណត់ទំព័រ (អក្សរ ទំហំ គម្លាត ជួរឈរ គែម Header/Footer លេខទំព័រ...)"
            >
              <AppIcon name="star" size={13} />
              <span>Save Preset ({stylePresets.length})</span>
              <AppIcon name="chevron-down" size={12} />
            </button>

            <ResponsivePopoverPanel
              open={openPopover === 'stylePresets'}
              isMobile={isCompactViewport}
              onClose={() => setOpenPopover(null)}
              desktopStyle={{
                minWidth: '330px',
                width: 'min(370px, calc(100vw - 24px))',
                maxHeight: '76vh',
                overflowY: 'auto',
                background: '#ffffff',
              }}
            >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    marginBottom: '0.45rem',
                  }}
                >
                  <span style={{ fontSize: '0.8rem', fontWeight: 800, color: '#0f172a' }}>
                    រក្សាទុកការកំណត់បច្ចុប្បន្នជា Preset
                  </span>
                  <button
                    type="button"
                    onClick={() => setOpenPopover(null)}
                    style={{
                      border: 'none',
                      background: 'transparent',
                      color: '#64748b',
                      cursor: 'pointer',
                      padding: '2px',
                    }}
                  >
                    <AppIcon name="x" size={14} />
                  </button>
                </div>

                {/* Live Summary of Current Page Settings */}
                <div
                  style={{
                    padding: '0.4rem 0.55rem',
                    borderRadius: '7px',
                    background: '#f8fafc',
                    border: '1px solid #e2e8f0',
                    fontSize: '0.7rem',
                    color: '#475569',
                    lineHeight: 1.5,
                    marginBottom: '0.45rem',
                  }}
                >
                  <strong style={{ color: '#1e293b' }}>ការកំណត់បច្ចុប្បន្ន៖ </strong>
                  {PRINT_TEMPLATE_MAP[activePage.template]?.shortLabel || 'A4'}{' '}
                  ({activePage.orientation === 'landscape' ? 'ផ្តេក' : 'បញ្ឈរ'}) ·{' '}
                  {activePage.fontSizePt}pt · គម្លាតបន្ទាត់ {activePage.lineHeight} ·{' '}
                  {activePage.letterSpacingPx ? `អក្សរ ${activePage.letterSpacingPx}px · ` : ''}
                  {activePage.pageColumns} ជួរឈរ · គែម {activePage.marginTopMm}mm
                  {activePage.borderStyle !== 'none' ? ` · ស៊ុម (${activePage.borderStyle})` : ''}
                  {activePage.showHeader ? ' · Header' : ''}
                  {activePage.showFooter ? ' · Footer' : ''}
                  {activePage.showPageNumber ? ' · លេខទំព័រ' : ''}
                  {activePage.watermarkEnabled ? ' · Watermark' : ''}
                </div>

                <input
                  type="text"
                  value={stylePresetNameInput}
                  onChange={(e) => setStylePresetNameInput(e.target.value)}
                  placeholder="ឈ្មោះ Preset (ឧ. វិញ្ញាសា A4 2-ជួរឈរ)..."
                  style={{
                    width: '100%',
                    padding: '0.38rem 0.55rem',
                    borderRadius: '7px',
                    border: '1px solid #cbd5e1',
                    background: '#ffffff',
                    color: '#0f172a',
                    fontSize: '0.77rem',
                    marginBottom: '0.4rem',
                  }}
                />

                <label
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                    fontSize: '0.73rem',
                    color: '#334155',
                    fontWeight: 600,
                    marginBottom: '0.5rem',
                    cursor: 'pointer',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={presetIncludeHF}
                    onChange={(e) => setPresetIncludeHF(e.target.checked)}
                  />
                  <span>រួមបញ្ចូល Header / Footer (រូបភាព/Textbox) & លេខទំព័រ</span>
                </label>

                <div style={{ display: 'flex', gap: '0.35rem', marginBottom: '0.65rem' }}>
                  <button
                    type="button"
                    disabled={stylePresetSaving}
                    onClick={() => handleSaveStylePreset('new')}
                    style={{
                      flex: 1,
                      padding: '0.4rem 0.55rem',
                      borderRadius: '7px',
                      border: 'none',
                      background: '#4f46e5',
                      color: '#ffffff',
                      fontSize: '0.76rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    + រក្សាទុកជា Preset ថ្មី
                  </button>
                  {selectedStylePresetId &&
                    stylePresets.some((pr) => pr.id === selectedStylePresetId) && (
                      <button
                        type="button"
                        disabled={stylePresetSaving}
                        onClick={() => handleSaveStylePreset('update')}
                        style={{
                          padding: '0.4rem 0.6rem',
                          borderRadius: '7px',
                          border: '1px solid #4f46e5',
                          background: '#eef2ff',
                          color: '#3730a3',
                          fontSize: '0.75rem',
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                        title="កែប្រែ Preset ដែលកំពុងជ្រើសតាមការកំណត់បច្ចុប្បន្ន"
                      >
                        Update
                      </button>
                    )}
                </div>

                <div
                  style={{
                    borderTop: '1px solid #e2e8f0',
                    paddingTop: '0.5rem',
                    fontSize: '0.75rem',
                    fontWeight: 800,
                    color: '#0f172a',
                    marginBottom: '0.32rem',
                  }}
                >
                  Preset ដែលបានរក្សាទុក ({stylePresets.length})
                </div>

                <label
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                    fontSize: '0.71rem',
                    color: '#475569',
                    fontWeight: 600,
                    marginBottom: '0.42rem',
                    cursor: 'pointer',
                  }}
                  title="ដកទម្រង់ Font / ទំហំ / គម្លាតបន្ទាត់ចាស់ក្នុងអត្ថបទចេញ ដើម្បីឱ្យបង្ហាញដូច Preset ១០០%"
                >
                  <input
                    type="checkbox"
                    checked={presetSyncContentTypography}
                    onChange={(e) => setPresetSyncContentTypography(e.target.checked)}
                  />
                  <span>ប្តូរទម្រង់អក្សរ/គម្លាតបន្ទាត់ក្នុងអត្ថបទតាម Preset</span>
                </label>

                {stylePresets.length === 0 ? (
                  <div
                    style={{
                      padding: '0.75rem',
                      textAlign: 'center',
                      fontSize: '0.73rem',
                      color: '#64748b',
                      background: '#f8fafc',
                      borderRadius: '8px',
                      border: '1px dashed #cbd5e1',
                    }}
                  >
                    មិនទាន់មាន Preset នៅឡើយទេ។ រៀបចំទំព័រតាមចិត្ត ហើយចុច &ldquo;+ រក្សាទុកជា Preset ថ្មី&rdquo;។
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                    {stylePresets.map((preset) => {
                      const isSel = selectedStylePresetId === preset.id;
                      const hfCount = (preset.headerFooterFloatingItems || []).length;
                      return (
                        <div
                          key={preset.id}
                          style={{
                            padding: '0.48rem 0.55rem',
                            borderRadius: '8px',
                            border: isSel ? '1.5px solid #4f46e5' : '1px solid #e2e8f0',
                            background: isSel ? '#eef2ff' : '#f8fafc',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '0.32rem',
                          }}
                        >
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              gap: '0.3rem',
                            }}
                          >
                            <div
                              style={{
                                fontWeight: 700,
                                fontSize: '0.77rem',
                                color: '#0f172a',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                              }}
                              title={preset.name}
                            >
                              {preset.isDefault ? '★ ' : ''}
                              {preset.name}
                            </div>
                            <div style={{ display: 'flex', gap: '3px', flexShrink: 0 }}>
                              <button
                                type="button"
                                onClick={() => handleToggleDefaultStylePreset(preset.id)}
                                style={{
                                  padding: '2px 5px',
                                  borderRadius: '5px',
                                  border: '1px solid #cbd5e1',
                                  background: preset.isDefault ? '#fef3c7' : '#ffffff',
                                  color: preset.isDefault ? '#b45309' : '#64748b',
                                  fontSize: '0.68rem',
                                  fontWeight: 700,
                                  cursor: 'pointer',
                                }}
                                title="កំណត់ជា Preset លំនាំដើមសម្រាប់ទំព័រថ្មី"
                              >
                                ★
                              </button>
                              {canManagePresetsDelete && (
                              <button
                                type="button"
                                onClick={() => handleDeleteStylePreset(preset.id)}
                                style={{
                                  padding: '2px 5px',
                                  borderRadius: '5px',
                                  border: '1px solid #fecaca',
                                  background: '#fee2e2',
                                  color: '#dc2626',
                                  fontSize: '0.68rem',
                                  cursor: 'pointer',
                                }}
                                title="លុប Preset"
                              >
                                <AppIcon name="trash" size={11} />
                              </button>
                              )}
                            </div>
                          </div>

                          <div style={{ fontSize: '0.68rem', color: '#475569', lineHeight: 1.4 }}>
                            {PRINT_TEMPLATE_MAP[preset.template]?.shortLabel || 'A4'}{' '}
                            ({preset.orientation === 'landscape' ? 'ផ្តេក' : 'បញ្ឈរ'}) ·{' '}
                            {preset.fontSizePt}pt · បន្ទាត់ {preset.lineHeight} ·{' '}
                            {preset.pageColumns}ជួរ · គែម {preset.marginTopMm}mm
                            {preset.showHeader ? ' · Header' : ''}
                            {preset.showFooter ? ' · Footer' : ''}
                            {preset.showPageNumber ? ' · លេខទំព័រ' : ''}
                            {preset.watermarkEnabled ? ' · Watermark' : ''}
                            {hfCount > 0 ? ` · ${hfCount} រូប/Box` : ''}
                          </div>

                          <div style={{ display: 'flex', gap: '0.3rem' }}>
                            <button
                              type="button"
                              onClick={() => handleApplyStylePreset(preset, 'current')}
                              style={{
                                flex: 1,
                                padding: '0.26rem 0.45rem',
                                borderRadius: '6px',
                                border: '1px solid #4f46e5',
                                background: '#ffffff',
                                color: '#4338ca',
                                fontSize: '0.71rem',
                                fontWeight: 700,
                                cursor: 'pointer',
                              }}
                            >
                              {activeDocPages.length > 1
                                ? `ប្រើឯកសារនេះ (${activeDocPages.length})`
                                : 'ប្រើឯកសារនេះ'}
                            </button>
                            {(documentGroups.length > 1 || pages.length > activeDocPages.length) && (
                              <button
                                type="button"
                                onClick={() => handleApplyStylePreset(preset, 'all')}
                                style={{
                                  flex: 1,
                                  padding: '0.26rem 0.45rem',
                                  borderRadius: '6px',
                                  border: 'none',
                                  background: '#4f46e5',
                                  color: '#ffffff',
                                  fontSize: '0.71rem',
                                  fontWeight: 700,
                                  cursor: 'pointer',
                                }}
                              >
                                គ្រប់ឯកសារ ({documentGroups.length})
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
            </ResponsivePopoverPanel>
          </div>

          {/* Right side quick actions: Paste Copied Element, Full-Screen, Print Preview & Quick Save */}
          <div style={{ marginLeft: isCompactViewport ? 0 : 'auto', display: 'flex', alignItems: 'center', gap: '0.3rem', flexWrap: isCompactViewport ? 'nowrap' : 'wrap', flexShrink: 0 }}>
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
                data-bsis-no-refocus="true"
                onClick={() => {
                  isKeyboardIntendedRef.current = false;
                  lastKeepKeyboardAtRef.current = 0;
                  commitEditorHtml(false);
                  onOpenPrintPreview(activeDocGroup?.docId);
                }}
                style={{
                  ...btnBase,
                  background: '#4f46e5',
                  color: '#ffffff',
                  padding: '0 0.6rem',
                  height: '28px',
                }}
                title="ព្រីន / Download PDF & រូបភាពសម្រាប់ឯកសារបច្ចុប្បន្ន"
              >
                <AppIcon name="printer" size={14} />
                <span>ព្រីន ({activeDocPages.length})</span>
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
        <div
          className={isCompactViewport ? 'bsis-touch-ribbon' : undefined}
          style={{
            display: 'flex',
            flexWrap: isCompactViewport ? 'nowrap' : 'wrap',
            alignItems: 'center',
            gap: isCompactViewport ? '0.28rem' : '0.2rem',
            overflowX: isCompactViewport ? 'auto' : 'visible',
            WebkitOverflowScrolling: 'touch',
            scrollbarWidth: 'none',
          }}
        >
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
            value={activeBlockStyle}
            onChange={(e) => {
              const val = e.target.value as Parameters<typeof applyHeadingFormat>[2];
              handleApplyHeadingChoice(val);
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
                  handleApplyFontFamilyChoice(cssVal, false);
                }
                return;
              }
              handleApplyFontFamilyChoice(val, false);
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
            {activeFontFamily &&
              !BUILTIN_RICH_FONT_CHOICES.some((f) => f.value === activeFontFamily) && (
                <option value={activeFontFamily}>
                  {extractPrimaryFontName(activeFontFamily) || activeFontFamily} (ផ្ទាល់ខ្លួន)
                </option>
              )}
            <optgroup label="ពុម្ពអក្សរចិន & Pinyin (Webfonts)">
              {BUILTIN_RICH_FONT_CHOICES.filter((f) => f.group === 'chinese_web').map((f) => (
                <option key={f.value} value={f.value}>{f.label}</option>
              ))}
            </optgroup>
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
            {localPcFonts.length > 0 && (
              <optgroup label={`Font ក្នុងកុំព្យូទ័រ (${localPcFonts.length})`}>
                {localPcFonts.map((fam) => (
                  <option key={fam} value={formatLocalFontFamilyCss(fam)}>
                    {fam} (PC)
                  </option>
                ))}
              </optgroup>
            )}
            <option value="__custom__">+ បញ្ចូលឈ្មោះ Font ផ្ទាល់ខ្លួន...</option>
          </select>

          {/* PC & Google Fonts Popover */}
          <div style={{ position: 'relative' }}>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setOpenPopover(openPopover === 'moreFonts' ? null : 'moreFonts')}
              style={openPopover === 'moreFonts' ? btnActive : btnBase}
              title="ជ្រើសរើស Font ពី Google Fonts ឬ ពីកុំព្យូទ័រ (PC)"
            >
              <span style={{ fontSize: '0.72rem', fontWeight: 700 }}>+PC/Google</span>
            </button>
            <ResponsivePopoverPanel
              open={openPopover === 'moreFonts'}
              isMobile={isCompactViewport}
              onClose={() => setOpenPopover(null)}
              desktopStyle={{ width: '320px' }}
            >
              <div style={{ display: 'flex', gap: '0.3rem', marginBottom: '0.5rem' }}>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => setMoreFontTab('google')}
                  style={{
                    flex: 1,
                    padding: '0.32rem 0.5rem',
                    borderRadius: '6px',
                    border: 'none',
                    background: moreFontTab === 'google' ? '#4f46e5' : '#f1f5f9',
                    color: moreFontTab === 'google' ? '#ffffff' : '#0f172a',
                    fontSize: '0.75rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  Google Fonts
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => setMoreFontTab('pc')}
                  style={{
                    flex: 1,
                    padding: '0.32rem 0.5rem',
                    borderRadius: '6px',
                    border: 'none',
                    background: moreFontTab === 'pc' ? '#4f46e5' : '#f1f5f9',
                    color: moreFontTab === 'pc' ? '#ffffff' : '#0f172a',
                    fontSize: '0.75rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  Font ពីកុំព្យូទ័រ (PC)
                </button>
              </div>

              {moreFontTab === 'google' ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                  <div style={{ display: 'flex', gap: '0.3rem' }}>
                    <input
                      type="text"
                      value={customGoogleFontInput}
                      onChange={(e) => setCustomGoogleFontInput(e.target.value)}
                      placeholder="វាយឈ្មោះ Google Font (ឧ. Poppins, Klee One)..."
                      style={{
                        flex: 1,
                        padding: '0.34rem 0.45rem',
                        borderRadius: '6px',
                        border: '1px solid #cbd5e1',
                        fontSize: '0.75rem',
                      }}
                    />
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        const clean = sanitizeFontName(customGoogleFontInput);
                        if (!clean) return;
                        loadGoogleFontFamily(clean);
                        const cssVal = formatFontFamilyCss(clean, 'sans-serif');
                        handleApplyFontFamilyChoice(cssVal, true);
                        setCustomGoogleFontInput('');
                      }}
                      style={{
                        padding: '0.34rem 0.55rem',
                        borderRadius: '6px',
                        border: 'none',
                        background: '#4f46e5',
                        color: '#ffffff',
                        fontSize: '0.73rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      ផ្ទុក &amp; ប្រើ
                    </button>
                  </div>
                  <input
                    type="text"
                    value={moreFontSearch}
                    onChange={(e) => setMoreFontSearch(e.target.value)}
                    placeholder="ស្វែងរក Google Fonts..."
                    style={{
                      padding: '0.32rem 0.45rem',
                      borderRadius: '6px',
                      border: '1px solid #cbd5e1',
                      fontSize: '0.74rem',
                    }}
                  />
                  <div style={{ maxHeight: '210px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
                    {GOOGLE_FONT_CATALOG.filter((item) => {
                      const q = moreFontSearch.trim().toLowerCase();
                      if (!q) return true;
                      return item.name.toLowerCase().includes(q) || item.label.toLowerCase().includes(q);
                    }).map((gf) => (
                      <button
                        key={gf.name}
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => {
                          loadGoogleFontFamily(gf.name);
                          const cssVal = formatFontFamilyCss(gf.name, gf.fallback);
                          handleApplyFontFamilyChoice(cssVal, true);
                        }}
                        style={{
                          textAlign: 'left',
                          padding: '0.34rem 0.48rem',
                          borderRadius: '6px',
                          border: '1px solid #e2e8f0',
                          background: '#f8fafc',
                          color: '#0f172a',
                          fontSize: '0.77rem',
                          cursor: 'pointer',
                        }}
                      >
                        {gf.label}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    disabled={localPcFontsLoading}
                    onClick={async () => {
                      setLocalPcFontsLoading(true);
                      setLocalPcFontsError(null);
                      const res = await loadLocalPcFonts(localPcFonts.length === 0);
                      setLocalPcFontsLoading(false);
                      if (res.fonts.length > 0) setLocalPcFonts(res.fonts);
                      if (res.error) setLocalPcFontsError(res.error);
                    }}
                    style={{
                      padding: '0.4rem 0.6rem',
                      borderRadius: '6px',
                      border: '1px solid #4f46e5',
                      background: '#eef2ff',
                      color: '#3730a3',
                      fontSize: '0.76rem',
                      fontWeight: 700,
                      cursor: localPcFontsLoading ? 'wait' : 'pointer',
                    }}
                  >
                    {localPcFontsLoading
                      ? 'កំពុងអាន Font ក្នុង PC...'
                      : localPcFonts.length > 0
                        ? `ផ្ទុកឡើងវិញ (${localPcFonts.length} Fonts ក្នុង PC)`
                        : '🖥️ ទាញ Font ទាំងអស់ពីកុំព្យូទ័រ (PC)'}
                  </button>
                  {localPcFontsError && (
                    <div style={{ fontSize: '0.72rem', color: '#b45309', background: '#fef3c7', padding: '0.35rem 0.45rem', borderRadius: '6px' }}>
                      {localPcFontsError}
                    </div>
                  )}
                  <div style={{ display: 'flex', gap: '0.3rem' }}>
                    <input
                      type="text"
                      value={customFontInput}
                      onChange={(e) => setCustomFontInput(e.target.value)}
                      placeholder="វាយឈ្មោះ Font ក្នុង PC ផ្ទាល់..."
                      style={{
                        flex: 1,
                        padding: '0.32rem 0.45rem',
                        borderRadius: '6px',
                        border: '1px solid #cbd5e1',
                        fontSize: '0.74rem',
                      }}
                    />
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        const clean = sanitizeFontName(customFontInput);
                        if (!clean) return;
                        const cssVal = formatLocalFontFamilyCss(clean);
                        handleApplyFontFamilyChoice(cssVal, true);
                      }}
                      style={{
                        padding: '0.32rem 0.55rem',
                        borderRadius: '6px',
                        border: 'none',
                        background: '#4f46e5',
                        color: '#ffffff',
                        fontSize: '0.73rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      ប្រើ
                    </button>
                  </div>
                  {localPcFonts.length > 0 && (
                    <>
                      <input
                        type="text"
                        value={moreFontSearch}
                        onChange={(e) => setMoreFontSearch(e.target.value)}
                        placeholder={`ស្វែងរកក្នុង ${localPcFonts.length} Fonts...`}
                        style={{
                          padding: '0.32rem 0.45rem',
                          borderRadius: '6px',
                          border: '1px solid #cbd5e1',
                          fontSize: '0.74rem',
                        }}
                      />
                      <div style={{ maxHeight: '190px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
                        {localPcFonts
                          .filter((fam) => !moreFontSearch.trim() || fam.toLowerCase().includes(moreFontSearch.trim().toLowerCase()))
                          .slice(0, 150)
                          .map((fam) => (
                            <button
                              key={fam}
                              type="button"
                              onMouseDown={(e) => e.preventDefault()}
                              onClick={() => {
                                const cssVal = formatLocalFontFamilyCss(fam);
                                handleApplyFontFamilyChoice(cssVal, true);
                              }}
                              style={{
                                textAlign: 'left',
                                padding: '0.34rem 0.48rem',
                                borderRadius: '6px',
                                border: '1px solid #e2e8f0',
                                background: '#f8fafc',
                                color: '#0f172a',
                                fontFamily: `'${fam}', sans-serif`,
                                fontSize: '0.8rem',
                                cursor: 'pointer',
                              }}
                            >
                              {fam}
                            </button>
                          ))}
                      </div>
                    </>
                  )}
                </div>
              )}
            </ResponsivePopoverPanel>
          </div>

          {/* Per-Language Font & Size (Khmer / English / Chinese) */}
          <div style={{ position: 'relative' }}>
            <button
              type="button"
              data-bsis-popover-toggle="true"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                if (openPopover === 'langTypography') {
                  setOpenPopover(null);
                  return;
                }
                if (selectedFloatingElement && selectedFloatingElement.kind !== 'image') {
                  if (!floatingLangDraft) {
                    setFloatingLangDraft({
                      ...normalizeMultiLangTypography(activePage.langTypography, 'pt'),
                      enabled: true,
                    });
                  }
                } else if (hasActiveLangTypography(activePage.langTypography)) {
                  setLangTypoDraft({
                    ...normalizeMultiLangTypography(activePage.langTypography, 'pt'),
                    enabled: true,
                  });
                }
                setOpenPopover('langTypography');
              }}
              style={
                openPopover === 'langTypography' || hasActiveLangTypography(activePage.langTypography)
                  ? btnActive
                  : btnBase
              }
              title="កំណត់ពុម្ពអក្សរ និងទំហំអក្សរដោយឡែកសម្រាប់ភាសាខ្មែរ អង់គ្លេស និងចិន (លើផ្នែកដែលជ្រើស)"
            >
              <span style={{ fontSize: '0.73rem', fontWeight: 700 }}>🌐 តាមភាសា</span>
            </button>
            <ResponsivePopoverPanel
              open={openPopover === 'langTypography'}
              isMobile={isCompactViewport}
              onClose={() => setOpenPopover(null)}
              desktopStyle={{ width: '385px', maxWidth: 'calc(100vw - 24px)' }}
            >
              <MultiLangTypographyPanel
                unit="pt"
                showEnableToggle={false}
                value={
                  selectedFloatingElement && selectedFloatingElement.kind !== 'image' && floatingLangDraft
                    ? floatingLangDraft
                    : langTypoDraft
                }
                selectionHint={
                  selectedFloatingElement && selectedFloatingElement.kind !== 'image'
                    ? 'អូសជ្រើសអក្សរក្នុងប្រអប់ → កែ style → ចុច ON ឬ OFF (ដាក់ខុសគ្នាតាមផ្នែកបាន)'
                    : crossPageSelection || selectedTextPreview
                    ? '✓ បានជ្រើសអក្សរ — ចុច ON ឬ OFF ដើម្បីកែតែផ្នែកនេះ'
                    : 'សូមអូសជ្រើសអក្សរជាមុនសិន (ដាក់ style ខុសគ្នាតាមផ្នែកបាន)'
                }
                onChange={(nextCfg) => {
                  const normalized: MultiLangTypographyConfig = { ...nextCfg, enabled: true };
                  loadLangTypographyFonts(normalized);
                  if (selectedFloatingElement && selectedFloatingElement.kind !== 'image') {
                    setFloatingLangDraft(normalized);
                  } else {
                    setLangTypoDraft(normalized);
                  }
                }}
                onApply={(cfg) => {
                  const nextCfg: MultiLangTypographyConfig = { ...cfg, enabled: true };
                  loadLangTypographyFonts(nextCfg);
                  if (selectedFloatingElement && selectedFloatingElement.kind !== 'image') {
                    setFloatingLangDraft(nextCfg);
                    const floatingDom = getSelectedFloatingDom(selectedFloatingElement.id);
                    if (floatingDom) {
                      const fRange = getActiveRange(floatingDom, savedFloatingRangeRef.current);
                      if (!fRange || fRange.collapsed) {
                        showQuickToast('សូមអូសជ្រើសអក្សរក្នុងប្រអប់ដែលចង់ដាក់ 3 ភាសាជាមុនសិន!');
                        return;
                      }
                      const nextRange = applyLangTypographyToSelection(floatingDom, fRange, nextCfg, 'pt');
                      if (nextRange) {
                        savedFloatingRangeRef.current = nextRange.cloneRange();
                        restoreRange(nextRange);
                      }
                      handleUpdateFloatingElement(selectedFloatingElement.id, {
                        html: stripEditorMarkers(floatingDom.innerHTML),
                      });
                      setOpenPopover(null);
                    }
                    return;
                  }
                  if (
                    applyMutatorAcrossCrossSelection(
                      (sandbox, range) =>
                        applyLangTypographyToSelection(sandbox, range, nextCfg, 'pt'),
                      { keepSelection: true }
                    )
                  ) {
                    setOpenPopover(null);
                    return;
                  }
                  const rootEl = editorRef.current;
                  const savedR = getPreferredSavedRange();
                  if (!rootEl || !savedR || savedR.collapsed) {
                    showQuickToast('សូមអូសជ្រើសអក្សរដែលចង់ដាក់ 3 ភាសាជាមុនសិន!');
                    return;
                  }
                  const nextRange = applyLangTypographyToSelection(rootEl, savedR, nextCfg, 'pt');
                  if (nextRange) {
                    restoreRange(nextRange);
                    rememberRange(nextRange, false);
                  }
                  commitEditorHtml(true);
                  setOpenPopover(null);
                }}
                applyLabel="អនុវត្តលើផ្នែកជ្រើស (ON)"
                onClearSelection={() => {
                  const protectFromPage = hasActiveLangTypography(activePage.langTypography);
                  if (selectedFloatingElement && selectedFloatingElement.kind !== 'image') {
                    const floatingDom = getSelectedFloatingDom(selectedFloatingElement.id);
                    if (floatingDom) {
                      const fRange = getActiveRange(floatingDom, savedFloatingRangeRef.current);
                      if (!fRange || fRange.collapsed) {
                        showQuickToast('សូមអូសជ្រើសអក្សរក្នុងប្រអប់ដែលចង់បិទ 3 ភាសាជាមុនសិន!');
                        return;
                      }
                      const nextRange = clearLangTypographyFromSelection(floatingDom, fRange, {
                        protectFromPageRule: false,
                      });
                      if (nextRange) {
                        savedFloatingRangeRef.current = nextRange.cloneRange();
                        restoreRange(nextRange);
                      }
                      handleUpdateFloatingElement(selectedFloatingElement.id, {
                        html: stripEditorMarkers(floatingDom.innerHTML),
                      });
                      setOpenPopover(null);
                    }
                    return;
                  }
                  if (
                    applyMutatorAcrossCrossSelection(
                      (sandbox, range) =>
                        clearLangTypographyFromSelection(sandbox, range, {
                          protectFromPageRule: protectFromPage,
                        }),
                      { keepSelection: true }
                    )
                  ) {
                    setOpenPopover(null);
                    return;
                  }
                  const rootEl = editorRef.current;
                  const savedR = getPreferredSavedRange();
                  if (!rootEl || !savedR || savedR.collapsed) {
                    showQuickToast('សូមអូសជ្រើសអក្សរដែលចង់បិទ 3 ភាសាជាមុនសិន!');
                    return;
                  }
                  const nextRange = clearLangTypographyFromSelection(rootEl, savedR, {
                    protectFromPageRule: protectFromPage,
                  });
                  if (nextRange) {
                    restoreRange(nextRange);
                    rememberRange(nextRange, false);
                  }
                  commitEditorHtml(true);
                  setOpenPopover(null);
                }}
                clearSelectionLabel="បិទលើផ្នែកជ្រើស (OFF)"
                onApplyAll={(cfg) => {
                  const nextCfg: MultiLangTypographyConfig = { ...cfg, enabled: true };
                  loadLangTypographyFonts(nextCfg);
                  if (selectedFloatingElement && selectedFloatingElement.kind !== 'image') {
                    setFloatingLangDraft(nextCfg);
                    const floatingDom = getSelectedFloatingDom(selectedFloatingElement.id);
                    if (floatingDom) {
                      const fullRange = document.createRange();
                      fullRange.selectNodeContents(floatingDom);
                      applyLangTypographyToSelection(floatingDom, fullRange, nextCfg, 'pt');
                      handleUpdateFloatingElement(selectedFloatingElement.id, {
                        html: stripEditorMarkers(floatingDom.innerHTML),
                      });
                    }
                    setOpenPopover(null);
                    return;
                  }
                  if (editorRef.current) {
                    const rootEl = editorRef.current;
                    const savedR = getPreferredSavedRange();
                    const savedOffsets = savedR
                      ? {
                          start: pointToCharOffset(rootEl, savedR.startContainer, savedR.startOffset),
                          end: pointToCharOffset(rootEl, savedR.endContainer, savedR.endOffset),
                        }
                      : null;
                    tagLangSpansInRoot(rootEl, nextCfg);
                    if (savedOffsets) {
                      const restored = charOffsetsToRange(rootEl, savedOffsets.start, savedOffsets.end);
                      if (restored) rememberRange(restored, restored.collapsed);
                    }
                    commitEditorHtml(true, { langTypography: nextCfg });
                  } else {
                    updateActivePage({ langTypography: nextCfg });
                  }
                  setOpenPopover(null);
                }}
                applyAllLabel={
                  selectedFloatingElement && selectedFloatingElement.kind !== 'image'
                    ? 'អនុវត្តប្រអប់ទាំងមូល'
                    : 'អនុវត្តទំព័រទាំងមូល'
                }
                onDisablePageWide={
                  hasActiveLangTypography(activePage.langTypography)
                    ? () => {
                        const disabledCfg: MultiLangTypographyConfig = {
                          ...normalizeMultiLangTypography(activePage.langTypography, 'pt'),
                          enabled: false,
                        };
                        if (editorRef.current) {
                          stripLangSpansFromRoot(editorRef.current);
                          commitEditorHtml(true, { langTypography: disabledCfg });
                        } else {
                          updateActivePage({ langTypography: disabledCfg });
                        }
                        showQuickToast('បានបិទ 3 ភាសាទូទាំងទំព័រ (រក្សា style តាមផ្នែកជ្រើសទុកដដែល)');
                        setOpenPopover(null);
                      }
                    : undefined
                }
              />
            </ResponsivePopoverPanel>
          </div>

          {/* Font Size Stepper + Dropdown */}
          <div style={{ position: 'relative', display: 'inline-flex', alignItems: 'center' }}>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                const step = activeFontSizePt <= 6 ? 0.5 : 1;
                const next = Math.max(3, Number((activeFontSizePt - step).toFixed(1)));
                handleApplyFontSizeChoice(next, false);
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
              title="បន្ថយទំហំអក្សរ (តូចបំផុត 3pt)"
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
                const step = activeFontSizePt < 6 ? 0.5 : 1;
                const next = Math.min(96, Number((activeFontSizePt + step).toFixed(1)));
                handleApplyFontSizeChoice(next, false);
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
              title="បង្កើនទំហំអក្សរ"
            >
              +
            </button>

            <ResponsivePopoverPanel
              open={openPopover === 'fontSize'}
              isMobile={isCompactViewport}
              onClose={() => setOpenPopover(null)}
              desktopStyle={{ minWidth: '188px', maxHeight: '300px', overflowY: 'auto' }}
            >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.35rem', marginBottom: '0.4rem' }}>
                  <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#475569' }}>
                    ទំហំអក្សរ (3–96 pt)
                  </span>
                  <input
                    type="number"
                    min={3}
                    max={96}
                    step={0.5}
                    value={activeFontSizePt}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      if (!Number.isFinite(val)) return;
                      handleApplyFontSizeChoice(Math.max(3, Math.min(96, val)), false);
                    }}
                    style={{
                      width: '56px',
                      padding: '0.18rem 0.3rem',
                      borderRadius: '5px',
                      border: '1px solid #cbd5e1',
                      fontSize: '0.73rem',
                      fontWeight: 700,
                      textAlign: 'center',
                    }}
                  />
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '0.25rem', marginBottom: '0.5rem' }}>
                  {DOC_FONT_SIZES_PT.map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => handleApplyFontSizeChoice(sz, true)}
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
                    if (getSelectedFloatingEditableContext()) {
                      handleApplyFontSizeChoice(activeFontSizePt, true);
                    } else {
                      updateActivePage({ fontSizePt: activeFontSizePt });
                      setOpenPopover(null);
                    }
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
                  {selectedFloatingElement && selectedFloatingElement.kind !== 'image'
                    ? `កំណត់ ${activeFontSizePt}pt លើប្រអប់នេះទាំងមូល`
                    : `កំណត់ ${activeFontSizePt}pt ជាទំហំដើមទំព័រ`}
                </button>
            </ResponsivePopoverPanel>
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
            <ResponsivePopoverPanel
              open={openPopover === 'textColor'}
              isMobile={isCompactViewport}
              onClose={() => setOpenPopover(null)}
            >
                <div style={{ fontSize: '0.74rem', fontWeight: 700, marginBottom: '0.4rem', color: '#334155' }}>
                  ពណ៌អក្សរ (Text Color)
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: '0.35rem', marginBottom: '0.5rem' }}>
                  {DOC_TEXT_COLORS.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        setActiveTextColor(hex);
                        handleApplyInlinePopoverStyle(
                          { color: hex },
                          { textColor: hex },
                          { textColor: hex },
                          true
                        );
                      }}
                      style={{
                        width: isCompactViewport ? '100%' : '26px',
                        height: isCompactViewport ? '34px' : '22px',
                        borderRadius: '5px',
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
                      const val = e.target.value;
                      setActiveTextColor(val);
                      handleApplyInlinePopoverStyle(
                        { color: val },
                        { textColor: val },
                        { textColor: val },
                        false
                      );
                    }}
                    style={{ width: '36px', height: '28px', border: 'none', cursor: 'pointer' }}
                  />
                </label>
            </ResponsivePopoverPanel>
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
            <ResponsivePopoverPanel
              open={openPopover === 'highlight'}
              isMobile={isCompactViewport}
              onClose={() => setOpenPopover(null)}
            >
                <div style={{ fontSize: '0.74rem', fontWeight: 700, marginBottom: '0.4rem', color: '#334155' }}>
                  ពណ៌ Highlight (ផ្ទៃក្រោយអក្សរ)
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: '0.35rem', marginBottom: '0.5rem' }}>
                  {DOC_HIGHLIGHT_COLORS.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        setActiveHighlightColor(hex);
                        handleApplyInlinePopoverStyle(
                          { backgroundColor: hex },
                          undefined,
                          undefined,
                          true
                        );
                      }}
                      style={{
                        width: isCompactViewport ? '100%' : '26px',
                        height: isCompactViewport ? '34px' : '22px',
                        borderRadius: '5px',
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
                    style={{ width: '36px', height: '28px', border: 'none', cursor: 'pointer' }}
                  />
                </label>
            </ResponsivePopoverPanel>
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
        <div
          className={isCompactViewport ? 'bsis-touch-ribbon' : undefined}
          style={{
            display: 'flex',
            flexWrap: isCompactViewport ? 'nowrap' : 'wrap',
            alignItems: 'center',
            gap: isCompactViewport ? '0.28rem' : '0.2rem',
            overflowX: isCompactViewport ? 'auto' : 'visible',
            WebkitOverflowScrolling: 'touch',
            scrollbarWidth: 'none',
            borderTop: showTextRow ? '1px solid #e2e8f0' : 'none',
            paddingTop: showTextRow ? '0.35rem' : 0,
          }}
        >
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
            <ResponsivePopoverPanel
              open={openPopover === 'lineSpacing'}
              isMobile={isCompactViewport}
              onClose={() => setOpenPopover(null)}
              desktopStyle={{ minWidth: '250px' }}
            >
                <div style={{ fontSize: '0.75rem', fontWeight: 700, marginBottom: '0.45rem' }}>
                  គម្លាតបន្ទាត់ (Line Height)
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.28rem', marginBottom: '0.55rem' }}>
                  {DOC_LINE_HEIGHTS.map((lh) => (
                    <button
                      key={lh}
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => handleApplyLineSpacingChoice(lh, false)}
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
                    onChange={(e) => handleApplyLineSpacingChoice(Number(e.target.value), false)}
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
                    handleApplyBlockStyle({ marginBottom: `${val}pt` }, false, { paragraphSpacingPt: val });
                  }}
                  style={{ width: '100%', marginBottom: '0.5rem' }}
                />
                <button
                  type="button"
                  onClick={() => {
                    if (getSelectedFloatingEditableContext()) {
                      handleApplyLineSpacingChoice(activeLineHeight, true);
                    } else {
                      updateActivePage({ lineHeight: activeLineHeight });
                      setOpenPopover(null);
                    }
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
                  {selectedFloatingElement && selectedFloatingElement.kind !== 'image'
                    ? `អនុវត្តគម្លាតបន្ទាត់ ${activeLineHeight} លើប្រអប់នេះ`
                    : `អនុវត្តគម្លាតបន្ទាត់ ${activeLineHeight} លើទំព័រទាំងមូល`}
                </button>
            </ResponsivePopoverPanel>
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
            <ResponsivePopoverPanel
              open={openPopover === 'letterSpacing'}
              isMobile={isCompactViewport}
              onClose={() => setOpenPopover(null)}
              desktopStyle={{ minWidth: '245px' }}
            >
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
                        if (getSelectedFloatingEditableContext()) {
                          handleApplyInlinePopoverStyle(
                            { letterSpacing: `${sp}px` },
                            { letterSpacingPx: sp },
                            { letterSpacingPx: sp },
                            false
                          );
                          return;
                        }
                        const r = getPreferredSavedRange();
                        const syncPage = !r || r.collapsed || isWholeEditorSelected(editorRef.current, r);
                        if (r && !r.collapsed) {
                          handleApplyInlineStyle(
                            { letterSpacing: `${sp}px` },
                            false,
                            syncPage ? { letterSpacingPx: sp } : undefined
                          );
                        } else {
                          handleApplyBlockStyle(
                            { letterSpacing: `${sp}px` },
                            false,
                            syncPage ? { letterSpacingPx: sp } : undefined
                          );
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
                      if (getSelectedFloatingEditableContext()) {
                        handleApplyInlinePopoverStyle(
                          { letterSpacing: `${val}px` },
                          { letterSpacingPx: val },
                          { letterSpacingPx: val },
                          false
                        );
                        return;
                      }
                      const r = getPreferredSavedRange();
                      const syncPage = !r || r.collapsed || isWholeEditorSelected(editorRef.current, r);
                      if (r && !r.collapsed) {
                        handleApplyInlineStyle(
                          { letterSpacing: `${val}px` },
                          false,
                          syncPage ? { letterSpacingPx: val } : undefined
                        );
                      } else {
                        handleApplyBlockStyle(
                          { letterSpacing: `${val}px` },
                          false,
                          syncPage ? { letterSpacingPx: val } : undefined
                        );
                      }
                    }}
                    style={{ flex: 1 }}
                  />
                  <span style={{ fontSize: '0.74rem', fontWeight: 700, minWidth: '40px' }}>{activeLetterSpacingPx}px</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (getSelectedFloatingEditableContext()) {
                      handleApplyInlinePopoverStyle(
                        { letterSpacing: `${activeLetterSpacingPx}px` },
                        { letterSpacingPx: activeLetterSpacingPx },
                        { letterSpacingPx: activeLetterSpacingPx },
                        true
                      );
                    } else {
                      updateActivePage({ letterSpacingPx: activeLetterSpacingPx });
                      setOpenPopover(null);
                    }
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
                  {selectedFloatingElement && selectedFloatingElement.kind !== 'image'
                    ? `អនុវត្តគម្លាតអក្សរ ${activeLetterSpacingPx}px លើប្រអប់នេះ`
                    : `អនុវត្តគម្លាតអក្សរ ${activeLetterSpacingPx}px លើទំព័រទាំងមូល`}
                </button>

                {/* Word Spacing */}
                <div style={{ marginTop: '0.6rem', paddingTop: '0.55rem', borderTop: '1px solid #e2e8f0' }}>
                  <div style={{ fontSize: '0.75rem', fontWeight: 700, marginBottom: '0.4rem' }}>
                    គម្លាតពាក្យ (Word Spacing)
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.26rem', marginBottom: '0.45rem' }}>
                    {[0, 2, 4, 6, 10, 14, 20].map((wsp) => (
                      <button
                        key={wsp}
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => handleApplyWordSpacingChoice(wsp)}
                        style={{
                          padding: '0.22rem 0.42rem',
                          borderRadius: '5px',
                          border: activeWordSpacingPx === wsp ? '1px solid #4f46e5' : '1px solid #cbd5e1',
                          background: activeWordSpacingPx === wsp ? '#eef2ff' : '#ffffff',
                          fontSize: '0.73rem',
                          fontWeight: 600,
                          cursor: 'pointer',
                        }}
                      >
                        {wsp}px
                      </button>
                    ))}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                    <input
                      type="range"
                      min={-2}
                      max={24}
                      step={0.5}
                      value={activeWordSpacingPx}
                      onChange={(e) => handleApplyWordSpacingChoice(Number(e.target.value))}
                      style={{ flex: 1 }}
                    />
                    <span style={{ fontSize: '0.74rem', fontWeight: 700, minWidth: '40px' }}>{activeWordSpacingPx}px</span>
                  </div>
                </div>
            </ResponsivePopoverPanel>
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
            <ResponsivePopoverPanel
              open={openPopover === 'table'}
              isMobile={isCompactViewport}
              onClose={() => setOpenPopover(null)}
              desktopStyle={{ minWidth: '250px' }}
            >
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
            </ResponsivePopoverPanel>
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
            <ResponsivePopoverPanel
              open={openPopover === 'columns'}
              isMobile={isCompactViewport}
              onClose={() => setOpenPopover(null)}
              desktopStyle={{ minWidth: '270px' }}
            >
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
            </ResponsivePopoverPanel>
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

          {/* Emoji (iOS / Android / Twemoji) & SVG Library Popover */}
          <div style={{ position: 'relative' }}>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setOpenPopover(openPopover === 'emojiSvg' ? null : 'emojiSvg')}
              style={openPopover === 'emojiSvg' ? btnActive : btnBase}
              title="បញ្ចូល Emoji (iOS / Android / Twemoji) ឬ Library SVG តុបតែង (ក្នុងអត្ថបទ ឬ Float)"
            >
              <span>😊 Emoji/SVG</span>
            </button>
            <ResponsivePopoverPanel
              open={openPopover === 'emojiSvg'}
              isMobile={isCompactViewport}
              onClose={() => setOpenPopover(null)}
              desktopStyle={{ width: '370px' }}
            >
              <EmojiSvgPickerPopover
                onInsertInlineEmojiText={(emojiChar) => {
                  handleInsertSnippet(emojiChar, false);
                }}
                onInsertInlineImage={(src, alt, heightCss) => {
                  const safeSrc = src.replace(/"/g, '&quot;');
                  const safeAlt = alt.replace(/"/g, '&quot;');
                  handleInsertSnippet(
                    `<img src="${safeSrc}" alt="${safeAlt}" style="display:inline-block;height:${heightCss};width:auto;vertical-align:-0.2em;margin:0 0.08em;" />`,
                    false
                  );
                }}
                onInsertFloatingImage={(src, widthMm) => {
                  handleAddFloatingElement('image', {
                    imageUrl: src,
                    widthMm,
                    objectFit: 'contain',
                    fillColor: 'transparent',
                    fillOpacity: 0,
                    strokeStyle: 'none',
                    strokeWidthPt: 0,
                    paddingMm: 0,
                  });
                }}
                onInsertFloatingEmojiText={(emojiChar, fontSizePt) => {
                  handleAddFloatingElement('textbox', {
                    html: `<p style="margin:0;text-align:center;">${emojiChar}</p>`,
                    fontSizePt,
                    widthMm: Math.max(16, Math.round(fontSizePt * 0.65)),
                    fillColor: 'transparent',
                    fillOpacity: 0,
                    strokeStyle: 'none',
                    strokeWidthPt: 0,
                    paddingMm: 0.5,
                  });
                }}
                onClose={() => setOpenPopover(null)}
              />
            </ResponsivePopoverPanel>
          </div>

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
            <ResponsivePopoverPanel
              open={openPopover === 'image'}
              isMobile={isCompactViewport}
              onClose={() => setOpenPopover(null)}
              desktopStyle={{ minWidth: '280px' }}
            >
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
            </ResponsivePopoverPanel>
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
            <ResponsivePopoverPanel
              open={openPopover === 'insert'}
              isMobile={isCompactViewport}
              onClose={() => setOpenPopover(null)}
              desktopStyle={{ minWidth: '295px' }}
            >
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
                  បន្ទាត់ខ័ណ្ឌ & បន្ទាត់ផ្សេងៗ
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
                    onClick={() => handleInsertSnippet('<hr style="border: none; border-top: 2.5pt solid #1e3a8a; margin: 6pt 0;" /><p><br /></p>', true)}
                    style={{ padding: '0.25rem 0.45rem', borderRadius: '5px', border: '1px solid #cbd5e1', background: '#fff', fontSize: '0.72rem', cursor: 'pointer' }}
                  >
                    បន្ទាត់ក្រាស់
                  </button>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => handleInsertSnippet('<hr style="border: none; border-top: 3pt double #334155; margin: 6pt 0;" /><p><br /></p>', true)}
                    style={{ padding: '0.25rem 0.45rem', borderRadius: '5px', border: '1px solid #cbd5e1', background: '#fff', fontSize: '0.72rem', cursor: 'pointer' }}
                  >
                    បន្ទាត់ពីរជាន់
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
                    onClick={() => handleInsertSnippet('<hr style="border: none; border-top: 1.5pt dotted #64748b; margin: 6pt 0;" /><p><br /></p>', true)}
                    style={{ padding: '0.25rem 0.45rem', borderRadius: '5px', border: '1px solid #cbd5e1', background: '#fff', fontSize: '0.72rem', cursor: 'pointer' }}
                  >
                    បន្ទាត់ចំណុច
                  </button>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => handleInsertSnippet('<div style="height: 2pt; width: 100%; background: linear-gradient(90deg, transparent, #2563eb, transparent); margin: 7pt 0;"></div><p><br /></p>', true)}
                    style={{ padding: '0.25rem 0.45rem', borderRadius: '5px', border: '1px solid #cbd5e1', background: '#fff', fontSize: '0.72rem', cursor: 'pointer' }}
                  >
                    បន្ទាត់រសាត់
                  </button>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => handleInsertSnippet('<div style="text-align: center; color: #475569; margin: 6pt 0; letter-spacing: 2px; font-size: 0.9em;">──────── ❖ ────────</div><p><br /></p>', true)}
                    style={{ padding: '0.25rem 0.45rem', borderRadius: '5px', border: '1px solid #cbd5e1', background: '#fff', fontSize: '0.72rem', cursor: 'pointer' }}
                  >
                    បន្ទាត់ក្បាច់ ❖
                  </button>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => handleInsertSnippet('<div style="display: flex; align-items: center; gap: 6px; margin: 7pt 0; color: #64748b; font-size: 0.85em;"><span>✂</span><span style="flex: 1; border-top: 1pt dashed #64748b;"></span></div><p><br /></p>', true)}
                    style={{ padding: '0.25rem 0.45rem', borderRadius: '5px', border: '1px solid #cbd5e1', background: '#fff', fontSize: '0.72rem', cursor: 'pointer' }}
                  >
                    បន្ទាត់កាត់ ✂
                  </button>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => handleInsertSnippet('<table data-table-style="borderless" style="width: 100%; margin: 10pt 0; border-collapse: collapse;"><tbody><tr><td style="width: 50%; text-align: center; padding: 4pt;">........................................<br /><strong>ហត្ថលេខាគ្រូ</strong></td><td style="width: 50%; text-align: center; padding: 4pt;">........................................<br /><strong>ហត្ថលេខាអាណាព្យាបាល</strong></td></tr></tbody></table><p><br /></p>', true)}
                    style={{ padding: '0.25rem 0.45rem', borderRadius: '5px', border: '1px solid #cbd5e1', background: '#fff', fontSize: '0.72rem', cursor: 'pointer' }}
                  >
                    ជួរហត្ថលេខា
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
                        height: isCompactViewport ? '34px' : '26px',
                        borderRadius: '4px',
                        border: '1px solid #e2e8f0',
                        background: '#ffffff',
                        fontSize: isCompactViewport ? '0.95rem' : '0.82rem',
                        cursor: 'pointer',
                      }}
                    >
                      {sym}
                    </button>
                  ))}
                </div>
            </ResponsivePopoverPanel>
          </div>
        </div>
        )}

        {/* ROW 3: Page Setup (Title, Template A4/A5/A6/10.5x9.9cm, Orientation, Margins, Border, Header/Footer, Zoom) */}
        {showPageSetupRow && (
        <div
          className={isCompactViewport ? 'bsis-touch-ribbon' : undefined}
          style={{
            display: 'flex',
            flexWrap: isCompactViewport ? 'nowrap' : 'wrap',
            alignItems: 'center',
            gap: '0.35rem',
            overflowX: isCompactViewport ? 'auto' : 'visible',
            WebkitOverflowScrolling: 'touch',
            scrollbarWidth: 'none',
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
            <ResponsivePopoverPanel
              open={openPopover === 'margins'}
              isMobile={isCompactViewport}
              onClose={() => setOpenPopover(null)}
              desktopStyle={{ minWidth: '250px' }}
            >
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
            </ResponsivePopoverPanel>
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
            <ResponsivePopoverPanel
              open={openPopover === 'border'}
              isMobile={isCompactViewport}
              onClose={() => setOpenPopover(null)}
              desktopStyle={{ minWidth: '250px' }}
            >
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
            </ResponsivePopoverPanel>
          </div>

          {/* Header / Footer / Page Number Popover */}
          <div style={{ position: 'relative' }}>
            <button
              type="button"
              onClick={() => setOpenPopover(openPopover === 'headerFooter' ? null : 'headerFooter')}
              style={
                openPopover === 'headerFooter' ||
                activePage.showHeader ||
                activePage.showFooter ||
                activePage.showPageNumber
                  ? btnActive
                  : { ...btnBase, border: '1px solid #cbd5e1', background: '#ffffff' }
              }
              title="កំណត់ក្បាលទំព័រ (Header), ជើងទំព័រ (Footer), រូបភាព/Textbox, បន្ទាត់ខ័ណ្ឌ និងលេខទំព័រ"
            >
              <span>ក្បាល / ជើង / លេខទំព័រ</span>
              <AppIcon name="chevron-down" size={12} />
            </button>
            <ResponsivePopoverPanel
              open={openPopover === 'headerFooter'}
              isMobile={isCompactViewport}
              onClose={() => setOpenPopover(null)}
              desktopStyle={{
                minWidth: '335px',
                width: 'min(370px, calc(100vw - 24px))',
                maxHeight: '76vh',
                overflowY: 'auto',
                background: '#ffffff',
              }}
            >
                {/* 3 Tabs: Header | Footer | Page Number */}
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '1fr 1fr 1fr',
                    gap: '3px',
                    padding: '3px',
                    borderRadius: '8px',
                    background: '#f1f5f9',
                    marginBottom: '0.6rem',
                  }}
                >
                  {(
                    [
                      { id: 'header', label: `ក្បាល${activePage.showHeader ? ' ✓' : ''}` },
                      { id: 'footer', label: `ជើង${activePage.showFooter ? ' ✓' : ''}` },
                      { id: 'pageNumber', label: `លេខទំព័រ${activePage.showPageNumber ? ' ✓' : ''}` },
                    ] as const
                  ).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setHfTab(t.id)}
                      style={{
                        padding: '0.32rem 0.35rem',
                        borderRadius: '6px',
                        border: 'none',
                        background: hfTab === t.id ? '#4f46e5' : 'transparent',
                        color: hfTab === t.id ? '#ffffff' : '#334155',
                        fontSize: '0.73rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>

                {/* TAB 1: HEADER */}
                {hfTab === 'header' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.48rem' }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.76rem', fontWeight: 700, cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={Boolean(activePage.showHeader)}
                        onChange={(e) => updateActivePage({ showHeader: e.target.checked })}
                      />
                      <span>បង្ហាញក្បាលទំព័រ (Header)</span>
                    </label>

                    <div>
                      <input
                        ref={headerInputRef}
                        type="text"
                        value={activePage.headerText || ''}
                        onChange={(e) => updateActivePage({ headerText: e.target.value, showHeader: true })}
                        placeholder={postTitle || 'ឧ. សាលាអន្តរជាតិ... (អាចប្រើ {{page}}/{{total}})'}
                        style={{ width: '100%', padding: '0.34rem 0.5rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.75rem' }}
                      />
                      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.26rem', marginTop: '0.32rem' }}>
                        <span style={{ fontSize: '0.68rem', fontWeight: 700, color: '#475569' }}>
                          បញ្ចូលស្វ័យប្រវត្តិ:
                        </span>
                        {HEADER_FOOTER_TOKEN_DEFS.map((tok) => (
                          <button
                            key={tok.token}
                            type="button"
                            onClick={() => insertTokenIntoHeaderFooterField('header', tok.token)}
                            style={{
                              padding: '0.14rem 0.4rem',
                              borderRadius: '5px',
                              border: '1px solid #bfdbfe',
                              background: '#eff6ff',
                              color: '#1d4ed8',
                              fontSize: '0.67rem',
                              fontWeight: 700,
                              cursor: 'pointer',
                              whiteSpace: 'nowrap',
                            }}
                            title={`បញ្ចូល ${tok.hint} (${tok.token})`}
                          >
                            + {tok.label}
                          </button>
                        ))}
                      </div>
                      {activePage.headerText ? (
                        <div
                          style={{
                            marginTop: '0.3rem',
                            padding: '0.25rem 0.45rem',
                            borderRadius: '5px',
                            background: '#f8fafc',
                            border: '1px dashed #cbd5e1',
                            fontSize: '0.69rem',
                            color: '#334155',
                            wordBreak: 'break-word',
                          }}
                        >
                          <strong style={{ color: '#4f46e5' }}>មើលជាក់ស្តែង:</strong>{' '}
                          {resolveHeaderFooterTokens(
                            activePage.headerText,
                            activePageIdx + 1,
                            totalPagesCount,
                            editorTokenContext
                          )}
                        </div>
                      ) : null}
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', marginTop: '0.32rem', flexWrap: 'wrap' }}>
                        {(['left', 'center', 'right'] as HeaderFooterAlign[]).map((al) => (
                          <button
                            key={al}
                            type="button"
                            onClick={() => updateActivePage({ headerAlign: al, showHeader: true })}
                            style={{
                              padding: '0.18rem 0.45rem',
                              borderRadius: '5px',
                              border: (activePage.headerAlign || 'left') === al ? '1.5px solid #4f46e5' : '1px solid #cbd5e1',
                              background: (activePage.headerAlign || 'left') === al ? '#eef2ff' : '#fff',
                              fontSize: '0.7rem',
                              fontWeight: 700,
                              cursor: 'pointer',
                            }}
                          >
                            {al === 'left' ? 'ឆ្វេង' : al === 'center' ? 'កណ្តាល' : 'ស្តាំ'}
                          </button>
                        ))}
                        <input
                          type="color"
                          value={activePage.headerTextColor || '#64748b'}
                          onChange={(e) => updateActivePage({ headerTextColor: e.target.value, showHeader: true })}
                          title="ពណ៌អក្សរ Header"
                          style={{ width: '24px', height: '22px', border: '1px solid #cbd5e1', borderRadius: '4px', padding: 0, cursor: 'pointer' }}
                        />
                        <input
                          type="number"
                          min={3}
                          max={24}
                          step={0.5}
                          value={activePage.headerFontSizePt || Math.max(3, Math.round((activePage.fontSizePt || 11) * 0.78))}
                          onChange={(e) => updateActivePage({ headerFontSizePt: Math.max(3, Number(e.target.value) || 9), showHeader: true })}
                          title="ទំហំអក្សរ Header (pt)"
                          style={{ width: '48px', padding: '0.18rem 0.25rem', borderRadius: '5px', border: '1px solid #cbd5e1', fontSize: '0.71rem' }}
                        />
                        <span style={{ fontSize: '0.7rem', color: '#64748b' }}>pt</span>
                      </div>
                    </div>

                    {/* Header Inline Logo / Banner Image */}
                    <div style={{ padding: '0.45rem', borderRadius: '7px', background: '#f8fafc', border: '1px solid #e2e8f0' }}>
                      <div style={{ fontSize: '0.72rem', fontWeight: 700, marginBottom: '0.32rem', color: '#1e293b' }}>
                        រូបភាពក្នុងជួរ Header (Logo / Banner)
                      </div>
                      <div style={{ display: 'flex', gap: '0.3rem', marginBottom: '0.3rem' }}>
                        <input
                          type="text"
                          value={activePage.headerImageUrl || ''}
                          onChange={(e) => updateActivePage({ headerImageUrl: e.target.value, showHeader: true })}
                          placeholder="URL រូបភាព Header..."
                          style={{ flex: 1, minWidth: 0, padding: '0.26rem 0.4rem', borderRadius: '5px', border: '1px solid #cbd5e1', fontSize: '0.72rem' }}
                        />
                        <button
                          type="button"
                          disabled={isUploadingHfImage}
                          onClick={() => {
                            setHfUploadTarget('headerBand');
                            hfFileInputRef.current?.click();
                          }}
                          style={{ padding: '0.24rem 0.48rem', borderRadius: '5px', border: '1px solid #4f46e5', background: '#eef2ff', color: '#3730a3', fontSize: '0.71rem', fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap' }}
                        >
                          {isUploadingHfImage ? '...' : 'Upload'}
                        </button>
                        {activePage.headerImageUrl && (
                          <button
                            type="button"
                            onClick={() => updateActivePage({ headerImageUrl: '' })}
                            style={{ padding: '0.24rem 0.35rem', borderRadius: '5px', border: 'none', background: '#fee2e2', color: '#dc2626', cursor: 'pointer' }}
                            title="លុបរូប Header"
                          >
                            <AppIcon name="trash" size={11} />
                          </button>
                        )}
                      </div>
                      {activePage.headerImageUrl && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.7rem', flexWrap: 'wrap' }}>
                          <span>កម្ពស់:</span>
                          <input
                            type="number"
                            min={3}
                            max={35}
                            value={activePage.headerImageHeightMm || 8}
                            onChange={(e) => updateActivePage({ headerImageHeightMm: Math.max(3, Number(e.target.value) || 8) })}
                            style={{ width: '44px', padding: '0.16rem', borderRadius: '4px', border: '1px solid #cbd5e1', fontSize: '0.71rem' }}
                          />
                          <span>mm</span>
                          {(['left', 'center', 'right'] as HeaderFooterAlign[]).map((pos) => (
                            <button
                              key={pos}
                              type="button"
                              onClick={() => updateActivePage({ headerImagePosition: pos })}
                              style={{
                                padding: '0.14rem 0.35rem',
                                borderRadius: '4px',
                                border: (activePage.headerImagePosition || 'left') === pos ? '1px solid #4f46e5' : '1px solid #cbd5e1',
                                background: (activePage.headerImagePosition || 'left') === pos ? '#eef2ff' : '#fff',
                                fontSize: '0.68rem',
                                cursor: 'pointer',
                              }}
                            >
                              {pos === 'left' ? 'ឆ្វេង' : pos === 'center' ? 'កណ្តាល' : 'ស្តាំ'}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Header Divider Line */}
                    <div style={{ padding: '0.45rem', borderRadius: '7px', background: '#f8fafc', border: '1px solid #e2e8f0' }}>
                      <div style={{ fontSize: '0.72rem', fontWeight: 700, marginBottom: '0.3rem', color: '#1e293b' }}>
                        បន្ទាត់ខ័ណ្ឌក្រោម Header
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', flexWrap: 'wrap' }}>
                        <select
                          value={activePage.headerDividerStyle || 'solid'}
                          onChange={(e) => updateActivePage({ headerDividerStyle: e.target.value as HeaderFooterDividerStyle, showHeader: true })}
                          style={{ flex: 1, height: '24px', borderRadius: '5px', border: '1px solid #cbd5e1', background: '#fff', fontSize: '0.72rem' }}
                        >
                          <option value="none">គ្មានបន្ទាត់</option>
                          <option value="solid">បន្ទាត់ត្រង់</option>
                          <option value="dashed">បន្ទាត់ដាច់ៗ</option>
                          <option value="dotted">បន្ទាត់ចំណុច</option>
                          <option value="double">បន្ទាត់ពីរជាន់</option>
                          <option value="gradient">បន្ទាត់ពណ៌រសាត់</option>
                        </select>
                        <input
                          type="color"
                          value={activePage.headerDividerColor || '#cbd5e1'}
                          onChange={(e) => updateActivePage({ headerDividerColor: e.target.value, showHeader: true })}
                          style={{ width: '24px', height: '24px', border: '1px solid #cbd5e1', borderRadius: '4px', padding: 0 }}
                        />
                        <input
                          type="number"
                          min={0.5}
                          max={5}
                          step={0.25}
                          value={activePage.headerDividerWidthPt || 0.75}
                          onChange={(e) => updateActivePage({ headerDividerWidthPt: Math.max(0.5, Number(e.target.value) || 0.75), showHeader: true })}
                          style={{ width: '48px', height: '24px', padding: '0 4px', borderRadius: '5px', border: '1px solid #cbd5e1', fontSize: '0.71rem' }}
                        />
                        <span style={{ fontSize: '0.7rem', color: '#64748b' }}>pt</span>
                      </div>
                    </div>

                    {/* Draggable Floating Header Image / Textbox */}
                    <div style={{ padding: '0.45rem', borderRadius: '7px', background: '#eff6ff', border: '1px solid #bfdbfe', display: 'flex', flexDirection: 'column', gap: '0.32rem' }}>
                      <div style={{ fontSize: '0.71rem', fontWeight: 700, color: '#1d4ed8' }}>
                        Header ចល័ត (Float — អូសផ្លាស់ទីបានសេរី &amp; កែពុម្ព/ទំហំដល់ 3pt ពី Toolbar)
                      </div>
                      <div style={{ display: 'flex', gap: '0.35rem' }}>
                        <button
                          type="button"
                          disabled={isUploadingHfImage}
                          onClick={() => {
                            setHfUploadTarget('headerFloat');
                            hfFileInputRef.current?.click();
                          }}
                          style={{ flex: 1, padding: '0.3rem 0.45rem', borderRadius: '6px', border: '1px solid #3b82f6', background: '#ffffff', color: '#1d4ed8', fontSize: '0.72rem', fontWeight: 700, cursor: 'pointer' }}
                        >
                          + រូបភាព Header
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            handleCreateHeaderFooterFloating('header', 'textbox');
                            setOpenPopover(null);
                          }}
                          style={{ flex: 1, padding: '0.3rem 0.45rem', borderRadius: '6px', border: 'none', background: '#2563eb', color: '#ffffff', fontSize: '0.72rem', fontWeight: 700, cursor: 'pointer' }}
                        >
                          + Textbox Header
                        </button>
                      </div>
                      {activePage.headerText?.trim() ? (
                        <button
                          type="button"
                          onClick={() => {
                            handleCreateHeaderFooterFloating('header', 'textbox', undefined, { fromBand: true });
                            setOpenPopover(null);
                          }}
                          style={{ width: '100%', padding: '0.3rem 0.45rem', borderRadius: '6px', border: '1px dashed #2563eb', background: '#ffffff', color: '#1e40af', fontSize: '0.71rem', fontWeight: 700, cursor: 'pointer' }}
                        >
                          ✋ បំប្លែង Header ខាងលើជាប្រអប់ Float អូសផ្លាស់ទី
                        </button>
                      ) : null}
                    </div>
                  </div>
                )}

                {/* TAB 2: FOOTER */}
                {hfTab === 'footer' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.48rem' }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.76rem', fontWeight: 700, cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={Boolean(activePage.showFooter)}
                        onChange={(e) => updateActivePage({ showFooter: e.target.checked })}
                      />
                      <span>បង្ហាញជើងទំព័រ (Footer)</span>
                    </label>

                    <div>
                      <input
                        ref={footerInputRef}
                        type="text"
                        value={activePage.footerText || ''}
                        onChange={(e) => updateActivePage({ footerText: e.target.value, showFooter: true })}
                        placeholder={postCode ? `លេខកូដមេរៀន #${postCode} — ទំព័រ {{page}}/{{total}}` : 'អត្ថបទជើងទំព័រ...'}
                        style={{ width: '100%', padding: '0.34rem 0.5rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.75rem' }}
                      />
                      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.26rem', marginTop: '0.32rem' }}>
                        <span style={{ fontSize: '0.68rem', fontWeight: 700, color: '#475569' }}>
                          បញ្ចូលស្វ័យប្រវត្តិ:
                        </span>
                        {HEADER_FOOTER_TOKEN_DEFS.map((tok) => (
                          <button
                            key={tok.token}
                            type="button"
                            onClick={() => insertTokenIntoHeaderFooterField('footer', tok.token)}
                            style={{
                              padding: '0.14rem 0.4rem',
                              borderRadius: '5px',
                              border: '1px solid #a7f3d0',
                              background: '#ecfdf5',
                              color: '#047857',
                              fontSize: '0.67rem',
                              fontWeight: 700,
                              cursor: 'pointer',
                              whiteSpace: 'nowrap',
                            }}
                            title={`បញ្ចូល ${tok.hint} (${tok.token})`}
                          >
                            + {tok.label}
                          </button>
                        ))}
                      </div>
                      {activePage.footerText ? (
                        <div
                          style={{
                            marginTop: '0.3rem',
                            padding: '0.25rem 0.45rem',
                            borderRadius: '5px',
                            background: '#f8fafc',
                            border: '1px dashed #cbd5e1',
                            fontSize: '0.69rem',
                            color: '#334155',
                            wordBreak: 'break-word',
                          }}
                        >
                          <strong style={{ color: '#059669' }}>មើលជាក់ស្តែង:</strong>{' '}
                          {resolveHeaderFooterTokens(
                            activePage.footerText,
                            activePageIdx + 1,
                            totalPagesCount,
                            editorTokenContext
                          )}
                        </div>
                      ) : null}
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', marginTop: '0.32rem', flexWrap: 'wrap' }}>
                        {(['left', 'center', 'right'] as HeaderFooterAlign[]).map((al) => (
                          <button
                            key={al}
                            type="button"
                            onClick={() => updateActivePage({ footerAlign: al, showFooter: true })}
                            style={{
                              padding: '0.18rem 0.45rem',
                              borderRadius: '5px',
                              border: (activePage.footerAlign || 'center') === al ? '1.5px solid #4f46e5' : '1px solid #cbd5e1',
                              background: (activePage.footerAlign || 'center') === al ? '#eef2ff' : '#fff',
                              fontSize: '0.7rem',
                              fontWeight: 700,
                              cursor: 'pointer',
                            }}
                          >
                            {al === 'left' ? 'ឆ្វេង' : al === 'center' ? 'កណ្តាល' : 'ស្តាំ'}
                          </button>
                        ))}
                        <input
                          type="color"
                          value={activePage.footerTextColor || '#64748b'}
                          onChange={(e) => updateActivePage({ footerTextColor: e.target.value, showFooter: true })}
                          title="ពណ៌អក្សរ Footer"
                          style={{ width: '24px', height: '22px', border: '1px solid #cbd5e1', borderRadius: '4px', padding: 0, cursor: 'pointer' }}
                        />
                        <input
                          type="number"
                          min={3}
                          max={24}
                          step={0.5}
                          value={activePage.footerFontSizePt || Math.max(3, Math.round((activePage.fontSizePt || 11) * 0.76))}
                          onChange={(e) => updateActivePage({ footerFontSizePt: Math.max(3, Number(e.target.value) || 9), showFooter: true })}
                          title="ទំហំអក្សរ Footer (pt)"
                          style={{ width: '48px', padding: '0.18rem 0.25rem', borderRadius: '5px', border: '1px solid #cbd5e1', fontSize: '0.71rem' }}
                        />
                        <span style={{ fontSize: '0.7rem', color: '#64748b' }}>pt</span>
                      </div>
                    </div>

                    {/* Footer Inline Image */}
                    <div style={{ padding: '0.45rem', borderRadius: '7px', background: '#f8fafc', border: '1px solid #e2e8f0' }}>
                      <div style={{ fontSize: '0.72rem', fontWeight: 700, marginBottom: '0.32rem', color: '#1e293b' }}>
                        រូបភាពក្នុងជួរ Footer (Logo / Banner)
                      </div>
                      <div style={{ display: 'flex', gap: '0.3rem', marginBottom: '0.3rem' }}>
                        <input
                          type="text"
                          value={activePage.footerImageUrl || ''}
                          onChange={(e) => updateActivePage({ footerImageUrl: e.target.value, showFooter: true })}
                          placeholder="URL រូបភាព Footer..."
                          style={{ flex: 1, minWidth: 0, padding: '0.26rem 0.4rem', borderRadius: '5px', border: '1px solid #cbd5e1', fontSize: '0.72rem' }}
                        />
                        <button
                          type="button"
                          disabled={isUploadingHfImage}
                          onClick={() => {
                            setHfUploadTarget('footerBand');
                            hfFileInputRef.current?.click();
                          }}
                          style={{ padding: '0.24rem 0.48rem', borderRadius: '5px', border: '1px solid #4f46e5', background: '#eef2ff', color: '#3730a3', fontSize: '0.71rem', fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap' }}
                        >
                          {isUploadingHfImage ? '...' : 'Upload'}
                        </button>
                        {activePage.footerImageUrl && (
                          <button
                            type="button"
                            onClick={() => updateActivePage({ footerImageUrl: '' })}
                            style={{ padding: '0.24rem 0.35rem', borderRadius: '5px', border: 'none', background: '#fee2e2', color: '#dc2626', cursor: 'pointer' }}
                            title="លុបរូប Footer"
                          >
                            <AppIcon name="trash" size={11} />
                          </button>
                        )}
                      </div>
                      {activePage.footerImageUrl && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.7rem', flexWrap: 'wrap' }}>
                          <span>កម្ពស់:</span>
                          <input
                            type="number"
                            min={3}
                            max={30}
                            value={activePage.footerImageHeightMm || 7}
                            onChange={(e) => updateActivePage({ footerImageHeightMm: Math.max(3, Number(e.target.value) || 7) })}
                            style={{ width: '44px', padding: '0.16rem', borderRadius: '4px', border: '1px solid #cbd5e1', fontSize: '0.71rem' }}
                          />
                          <span>mm</span>
                          {(['left', 'center', 'right'] as HeaderFooterAlign[]).map((pos) => (
                            <button
                              key={pos}
                              type="button"
                              onClick={() => updateActivePage({ footerImagePosition: pos })}
                              style={{
                                padding: '0.14rem 0.35rem',
                                borderRadius: '4px',
                                border: (activePage.footerImagePosition || 'left') === pos ? '1px solid #4f46e5' : '1px solid #cbd5e1',
                                background: (activePage.footerImagePosition || 'left') === pos ? '#eef2ff' : '#fff',
                                fontSize: '0.68rem',
                                cursor: 'pointer',
                              }}
                            >
                              {pos === 'left' ? 'ឆ្វេង' : pos === 'center' ? 'កណ្តាល' : 'ស្តាំ'}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Footer Divider Line */}
                    <div style={{ padding: '0.45rem', borderRadius: '7px', background: '#f8fafc', border: '1px solid #e2e8f0' }}>
                      <div style={{ fontSize: '0.72rem', fontWeight: 700, marginBottom: '0.3rem', color: '#1e293b' }}>
                        បន្ទាត់ខ័ណ្ឌលើ Footer
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', flexWrap: 'wrap' }}>
                        <select
                          value={activePage.footerDividerStyle || 'solid'}
                          onChange={(e) => updateActivePage({ footerDividerStyle: e.target.value as HeaderFooterDividerStyle, showFooter: true })}
                          style={{ flex: 1, height: '24px', borderRadius: '5px', border: '1px solid #cbd5e1', background: '#fff', fontSize: '0.72rem' }}
                        >
                          <option value="none">គ្មានបន្ទាត់</option>
                          <option value="solid">បន្ទាត់ត្រង់</option>
                          <option value="dashed">បន្ទាត់ដាច់ៗ</option>
                          <option value="dotted">បន្ទាត់ចំណុច</option>
                          <option value="double">បន្ទាត់ពីរជាន់</option>
                          <option value="gradient">បន្ទាត់ពណ៌រសាត់</option>
                        </select>
                        <input
                          type="color"
                          value={activePage.footerDividerColor || '#cbd5e1'}
                          onChange={(e) => updateActivePage({ footerDividerColor: e.target.value, showFooter: true })}
                          style={{ width: '24px', height: '24px', border: '1px solid #cbd5e1', borderRadius: '4px', padding: 0 }}
                        />
                        <input
                          type="number"
                          min={0.5}
                          max={5}
                          step={0.25}
                          value={activePage.footerDividerWidthPt || 0.75}
                          onChange={(e) => updateActivePage({ footerDividerWidthPt: Math.max(0.5, Number(e.target.value) || 0.75), showFooter: true })}
                          style={{ width: '48px', height: '24px', padding: '0 4px', borderRadius: '5px', border: '1px solid #cbd5e1', fontSize: '0.71rem' }}
                        />
                        <span style={{ fontSize: '0.7rem', color: '#64748b' }}>pt</span>
                      </div>
                    </div>

                    {/* Draggable Floating Footer Image / Textbox */}
                    <div style={{ padding: '0.45rem', borderRadius: '7px', background: '#ecfdf5', border: '1px solid #a7f3d0', display: 'flex', flexDirection: 'column', gap: '0.32rem' }}>
                      <div style={{ fontSize: '0.71rem', fontWeight: 700, color: '#047857' }}>
                        Footer ចល័ត (Float — អូសផ្លាស់ទីបានសេរី &amp; កែពុម្ព/ទំហំដល់ 3pt ពី Toolbar)
                      </div>
                      <div style={{ display: 'flex', gap: '0.35rem' }}>
                        <button
                          type="button"
                          disabled={isUploadingHfImage}
                          onClick={() => {
                            setHfUploadTarget('footerFloat');
                            hfFileInputRef.current?.click();
                          }}
                          style={{ flex: 1, padding: '0.3rem 0.45rem', borderRadius: '6px', border: '1px solid #10b981', background: '#ffffff', color: '#047857', fontSize: '0.72rem', fontWeight: 700, cursor: 'pointer' }}
                        >
                          + រូបភាព Footer
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            handleCreateHeaderFooterFloating('footer', 'textbox');
                            setOpenPopover(null);
                          }}
                          style={{ flex: 1, padding: '0.3rem 0.45rem', borderRadius: '6px', border: 'none', background: '#059669', color: '#ffffff', fontSize: '0.72rem', fontWeight: 700, cursor: 'pointer' }}
                        >
                          + Textbox Footer
                        </button>
                      </div>
                      {activePage.footerText?.trim() ? (
                        <button
                          type="button"
                          onClick={() => {
                            handleCreateHeaderFooterFloating('footer', 'textbox', undefined, { fromBand: true });
                            setOpenPopover(null);
                          }}
                          style={{ width: '100%', padding: '0.3rem 0.45rem', borderRadius: '6px', border: '1px dashed #059669', background: '#ffffff', color: '#065f46', fontSize: '0.71rem', fontWeight: 700, cursor: 'pointer' }}
                        >
                          ✋ បំប្លែង Footer ខាងលើជាប្រអប់ Float អូសផ្លាស់ទី
                        </button>
                      ) : null}
                    </div>
                  </div>
                )}

                {/* TAB 3: PAGE NUMBERS */}
                {hfTab === 'pageNumber' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.76rem', fontWeight: 700, cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={Boolean(activePage.showPageNumber)}
                        onChange={(e) => updateActivePage({ showPageNumber: e.target.checked })}
                      />
                      <span>បង្ហាញលេខទំព័រស្វ័យប្រវត្តិ (Page Numbers)</span>
                    </label>

                    <div>
                      <div style={{ fontSize: '0.72rem', fontWeight: 700, marginBottom: '0.28rem', color: '#334155' }}>
                        ទីតាំងលេខទំព័រ
                      </div>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.25rem' }}>
                        {(
                          [
                            { id: 'header-left', label: 'លើ-ឆ្វេង' },
                            { id: 'header-center', label: 'លើ-កណ្តាល' },
                            { id: 'header-right', label: 'លើ-ស្តាំ' },
                            { id: 'footer-left', label: 'ក្រោម-ឆ្វេង' },
                            { id: 'footer-center', label: 'ក្រោម-កណ្តាល' },
                            { id: 'footer-right', label: 'ក្រោម-ស្តាំ' },
                          ] as { id: PageNumberPosition; label: string }[]
                        ).map((pos) => {
                          const active = (activePage.pageNumberPosition || 'footer-right') === pos.id;
                          return (
                            <button
                              key={pos.id}
                              type="button"
                              onClick={() => updateActivePage({ pageNumberPosition: pos.id, showPageNumber: true })}
                              style={{
                                padding: '0.28rem 0.3rem',
                                borderRadius: '6px',
                                border: active ? '1.5px solid #4f46e5' : '1px solid #cbd5e1',
                                background: active ? '#eef2ff' : '#ffffff',
                                color: active ? '#3730a3' : '#334155',
                                fontSize: '0.7rem',
                                fontWeight: 700,
                                cursor: 'pointer',
                              }}
                            >
                              {pos.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div>
                      <div style={{ fontSize: '0.72rem', fontWeight: 700, marginBottom: '0.25rem', color: '#334155' }}>
                        ទម្រង់លេខទំព័រ
                      </div>
                      <select
                        value={activePage.pageNumberFormat || 'kh_page_total'}
                        onChange={(e) =>
                          updateActivePage({
                            pageNumberFormat: e.target.value as PageNumberFormat,
                            showPageNumber: true,
                          })
                        }
                        style={{ width: '100%', height: '28px', borderRadius: '6px', border: '1px solid #cbd5e1', background: '#ffffff', fontSize: '0.74rem', padding: '0 0.4rem' }}
                      >
                        <option value="kh_page_total">ទំព័រ 1 / 5</option>
                        <option value="kh_page">ទំព័រ 1</option>
                        <option value="kh_digits_total">ទំព័រ ១ / ៥ (លេខខ្មែរ)</option>
                        <option value="kh_digits">១ (លេខខ្មែរ)</option>
                        <option value="number_total">1 / 5</option>
                        <option value="number">1</option>
                        <option value="dash_number">— 1 —</option>
                        <option value="en_page_total">Page 1 of 5</option>
                        <option value="en_page">Page 1</option>
                      </select>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap', fontSize: '0.72rem' }}>
                      <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                        <span>ចាប់ផ្តើមពី:</span>
                        <input
                          type="number"
                          min={0}
                          max={999}
                          value={activePage.pageNumberStart ?? 1}
                          onChange={(e) => updateActivePage({ pageNumberStart: Math.max(0, Number(e.target.value) || 0), showPageNumber: true })}
                          style={{ width: '50px', padding: '0.18rem 0.28rem', borderRadius: '5px', border: '1px solid #cbd5e1', fontSize: '0.72rem' }}
                        />
                      </label>
                      <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                        <span>ពណ៌:</span>
                        <input
                          type="color"
                          value={activePage.pageNumberColor || '#475569'}
                          onChange={(e) => updateActivePage({ pageNumberColor: e.target.value, showPageNumber: true })}
                          style={{ width: '24px', height: '22px', border: '1px solid #cbd5e1', borderRadius: '4px', padding: 0 }}
                        />
                      </label>
                      <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                        <span>ទំហំ:</span>
                        <input
                          type="number"
                          min={3}
                          max={24}
                          step={0.5}
                          value={activePage.pageNumberFontSizePt || Math.max(3, Math.round((activePage.fontSizePt || 11) * 0.8))}
                          onChange={(e) => updateActivePage({ pageNumberFontSizePt: Math.max(3, Number(e.target.value) || 9), showPageNumber: true })}
                          style={{ width: '46px', padding: '0.18rem 0.25rem', borderRadius: '5px', border: '1px solid #cbd5e1', fontSize: '0.72rem' }}
                        />
                        <span>pt</span>
                      </label>
                    </div>

                    <label style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.73rem', cursor: 'pointer', color: '#334155' }}>
                      <input
                        type="checkbox"
                        checked={Boolean(activePage.hidePageNumberOnFirst)}
                        onChange={(e) => updateActivePage({ hidePageNumberOnFirst: e.target.checked })}
                      />
                      <span>លាក់លេខទំព័រនៅទំព័រទី ១ (ទំព័រគម្រប)</span>
                    </label>
                  </div>
                )}

                {/* Apply Header/Footer/Page Numbers to ALL Pages in Active Document */}
                {activeDocPages.length > 1 && (
                  <div style={{ borderTop: '1px solid #e2e8f0', marginTop: '0.55rem', paddingTop: '0.5rem' }}>
                    <button
                      type="button"
                      onClick={handleApplyHeaderFooterToAllPages}
                      style={{
                        width: '100%',
                        padding: '0.36rem 0.5rem',
                        borderRadius: '7px',
                        border: 'none',
                        background: '#0f172a',
                        color: '#ffffff',
                        fontSize: '0.73rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      អនុវត្ត Header / Footer & លេខទំព័រ លើគ្រប់ {activeDocPages.length} ទំព័រនៃឯកសារនេះ
                    </button>
                  </div>
                )}
            </ResponsivePopoverPanel>
          </div>

          {/* Watermark Popover (Text or Image, Centered or Tiled) */}
          <div style={{ position: 'relative' }}>
            <button
              type="button"
              onClick={() => setOpenPopover(openPopover === 'watermark' ? null : 'watermark')}
              style={
                openPopover === 'watermark' || activePage.watermarkEnabled
                  ? btnActive
                  : btnBase
              }
              title="Watermark ផ្ទៃខាងក្រោយទំព័រ (អក្សរ ឬ រូបភាព/ឡូហ្គោ)"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z" />
              </svg>
              <span>Watermark</span>
            </button>

            <ResponsivePopoverPanel
              open={openPopover === 'watermark'}
              isMobile={isCompactViewport}
              onClose={() => setOpenPopover(null)}
              desktopStyle={{
                minWidth: '305px',
                width: 'min(340px, calc(100vw - 24px))',
                maxHeight: '76vh',
                overflowY: 'auto',
                background: '#ffffff',
              }}
            >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    marginBottom: '0.45rem',
                  }}
                >
                  <span style={{ fontSize: '0.8rem', fontWeight: 800, color: '#0f172a' }}>
                    កំណត់ Watermark ទំព័រ
                  </span>
                  <button
                    type="button"
                    onClick={() => setOpenPopover(null)}
                    style={{
                      border: 'none',
                      background: 'transparent',
                      color: '#64748b',
                      cursor: 'pointer',
                      padding: '2px',
                    }}
                  >
                    <AppIcon name="x" size={14} />
                  </button>
                </div>

                <label
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.4rem',
                    fontSize: '0.76rem',
                    fontWeight: 700,
                    color: '#0f172a',
                    padding: '0.35rem 0.5rem',
                    borderRadius: '7px',
                    background: activePage.watermarkEnabled ? '#eef2ff' : '#f8fafc',
                    border: activePage.watermarkEnabled ? '1px solid #818cf8' : '1px solid #e2e8f0',
                    marginBottom: '0.5rem',
                    cursor: 'pointer',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={Boolean(activePage.watermarkEnabled)}
                    onChange={(e) => updateActivePage({ watermarkEnabled: e.target.checked })}
                  />
                  <span>បើកប្រើ Watermark លើទំព័រ</span>
                </label>

                {/* Type & Layout Selectors */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.35rem', marginBottom: '0.45rem' }}>
                  <div>
                    <div style={{ fontSize: '0.68rem', fontWeight: 700, color: '#475569', marginBottom: '0.2rem' }}>
                      ប្រភេទ Watermark
                    </div>
                    <div style={{ display: 'flex', gap: '0.22rem' }}>
                      {(
                        [
                          { id: 'text', label: 'អក្សរ' },
                          { id: 'image', label: 'រូបភាព' },
                        ] as { id: WatermarkType; label: string }[]
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => updateActivePage({ watermarkType: opt.id, watermarkEnabled: true })}
                          style={{
                            flex: 1,
                            padding: '0.26rem 0.35rem',
                            borderRadius: '6px',
                            border: (activePage.watermarkType || 'text') === opt.id ? '1.5px solid #4f46e5' : '1px solid #cbd5e1',
                            background: (activePage.watermarkType || 'text') === opt.id ? '#eef2ff' : '#ffffff',
                            color: (activePage.watermarkType || 'text') === opt.id ? '#3730a3' : '#334155',
                            fontSize: '0.72rem',
                            fontWeight: 700,
                            cursor: 'pointer',
                          }}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize: '0.68rem', fontWeight: 700, color: '#475569', marginBottom: '0.2rem' }}>
                      របៀបតម្រៀប
                    </div>
                    <div style={{ display: 'flex', gap: '0.22rem' }}>
                      {(
                        [
                          { id: 'single', label: 'កណ្តាល ១' },
                          { id: 'tile', label: 'តម្រៀបពេញ' },
                        ] as { id: WatermarkLayout; label: string }[]
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => updateActivePage({ watermarkLayout: opt.id, watermarkEnabled: true })}
                          style={{
                            flex: 1,
                            padding: '0.26rem 0.35rem',
                            borderRadius: '6px',
                            border: (activePage.watermarkLayout || 'single') === opt.id ? '1.5px solid #4f46e5' : '1px solid #cbd5e1',
                            background: (activePage.watermarkLayout || 'single') === opt.id ? '#eef2ff' : '#ffffff',
                            color: (activePage.watermarkLayout || 'single') === opt.id ? '#3730a3' : '#334155',
                            fontSize: '0.72rem',
                            fontWeight: 700,
                            cursor: 'pointer',
                          }}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {(activePage.watermarkType || 'text') === 'text' ? (
                  <div style={{ marginBottom: '0.5rem' }}>
                    <div style={{ fontSize: '0.69rem', fontWeight: 700, color: '#475569', marginBottom: '0.2rem' }}>
                      អត្ថបទ Watermark (គាំទ្រ {`{page}`} / {`{total}`})
                    </div>
                    <input
                      type="text"
                      value={activePage.watermarkText ?? 'CONFIDENTIAL'}
                      onChange={(e) => updateActivePage({ watermarkText: e.target.value, watermarkEnabled: true })}
                      placeholder="CONFIDENTIAL / សម្ងាត់ / គំរូ..."
                      style={{
                        width: '100%',
                        padding: '0.34rem 0.5rem',
                        borderRadius: '6px',
                        border: '1px solid #cbd5e1',
                        fontSize: '0.76rem',
                        marginBottom: '0.35rem',
                      }}
                    />
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.22rem', marginBottom: '0.45rem' }}>
                      {['CONFIDENTIAL', 'DRAFT', 'SAMPLE', 'សម្ងាត់', 'ហាមថតចម្លង'].map((sample) => (
                        <button
                          key={sample}
                          type="button"
                          onClick={() => updateActivePage({ watermarkText: sample, watermarkEnabled: true })}
                          style={{
                            padding: '0.16rem 0.42rem',
                            borderRadius: '999px',
                            border: '1px solid #cbd5e1',
                            background: activePage.watermarkText === sample ? '#eef2ff' : '#f8fafc',
                            color: '#334155',
                            fontSize: '0.68rem',
                            fontWeight: 600,
                            cursor: 'pointer',
                          }}
                        >
                          {sample}
                        </button>
                      ))}
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
                      <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.71rem', fontWeight: 600 }}>
                        <span>ពណ៌:</span>
                        <input
                          type="color"
                          value={activePage.watermarkColor || '#64748b'}
                          onChange={(e) => updateActivePage({ watermarkColor: e.target.value, watermarkEnabled: true })}
                          style={{ width: '26px', height: '22px', border: '1px solid #cbd5e1', borderRadius: '4px', padding: 0 }}
                        />
                      </label>
                      <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem', fontSize: '0.71rem', fontWeight: 600 }}>
                        <span>ទំហំ:</span>
                        <input
                          type="number"
                          min={10}
                          max={160}
                          value={activePage.watermarkFontSizePt ?? 42}
                          onChange={(e) =>
                            updateActivePage({
                              watermarkFontSizePt: Math.max(10, Math.min(160, Number(e.target.value) || 42)),
                              watermarkEnabled: true,
                            })
                          }
                          style={{ width: '50px', padding: '0.18rem 0.28rem', borderRadius: '5px', border: '1px solid #cbd5e1', fontSize: '0.72rem' }}
                        />
                        <span>pt</span>
                      </label>
                    </div>
                  </div>
                ) : (
                  <div style={{ marginBottom: '0.5rem' }}>
                    <div style={{ display: 'flex', gap: '0.3rem', marginBottom: '0.35rem' }}>
                      <button
                        type="button"
                        disabled={isUploadingHfImage}
                        onClick={() => {
                          setHfUploadTarget('watermarkImage');
                          hfFileInputRef.current?.click();
                        }}
                        style={{
                          flex: 1,
                          padding: '0.32rem 0.5rem',
                          borderRadius: '6px',
                          border: '1px solid #4f46e5',
                          background: '#eef2ff',
                          color: '#3730a3',
                          fontSize: '0.72rem',
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        {isUploadingHfImage && hfUploadTarget === 'watermarkImage'
                          ? 'កំពុង Upload...'
                          : 'ជ្រើសរូបភាព / ឡូហ្គោ'}
                      </button>
                      {activePage.watermarkImageUrl && (
                        <button
                          type="button"
                          onClick={() => updateActivePage({ watermarkImageUrl: '' })}
                          style={{
                            padding: '0.32rem 0.5rem',
                            borderRadius: '6px',
                            border: '1px solid #fecaca',
                            background: '#fee2e2',
                            color: '#dc2626',
                            fontSize: '0.71rem',
                            fontWeight: 700,
                            cursor: 'pointer',
                          }}
                        >
                          លុបរូប
                        </button>
                      )}
                    </div>
                    <input
                      type="text"
                      value={activePage.watermarkImageUrl || ''}
                      onChange={(e) =>
                        updateActivePage({ watermarkImageUrl: e.target.value, watermarkType: 'image', watermarkEnabled: true })
                      }
                      placeholder="ឬដាក់ URL រូបភាព Watermark..."
                      style={{
                        width: '100%',
                        padding: '0.3rem 0.45rem',
                        borderRadius: '6px',
                        border: '1px solid #cbd5e1',
                        fontSize: '0.72rem',
                        marginBottom: '0.4rem',
                      }}
                    />
                    <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#475569', marginBottom: '0.18rem' }}>
                      ទទឹងរូបភាព ({activePage.watermarkImageWidthMm ?? 75} mm)
                    </div>
                    <input
                      type="range"
                      min={15}
                      max={200}
                      step={5}
                      value={activePage.watermarkImageWidthMm ?? 75}
                      onChange={(e) =>
                        updateActivePage({ watermarkImageWidthMm: Number(e.target.value), watermarkEnabled: true })
                      }
                      style={{ width: '100%' }}
                    />
                  </div>
                )}

                {/* Opacity & Rotation */}
                <div style={{ marginBottom: '0.45rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.7rem', fontWeight: 700, color: '#475569' }}>
                    <span>ភាពច្បាស់ (Opacity)</span>
                    <span>{Math.round((activePage.watermarkOpacity ?? 0.12) * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0.03}
                    max={0.65}
                    step={0.01}
                    value={activePage.watermarkOpacity ?? 0.12}
                    onChange={(e) => updateActivePage({ watermarkOpacity: Number(e.target.value) })}
                    style={{ width: '100%' }}
                  />
                </div>

                <div style={{ marginBottom: '0.5rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.7rem', fontWeight: 700, color: '#475569', marginBottom: '0.15rem' }}>
                    <span>មុំបង្វិល ({activePage.watermarkRotationDeg ?? -32}°)</span>
                    <div style={{ display: 'flex', gap: '4px' }}>
                      {[-32, 0, 32].map((deg) => (
                        <button
                          key={deg}
                          type="button"
                          onClick={() => updateActivePage({ watermarkRotationDeg: deg })}
                          style={{
                            padding: '1px 6px',
                            borderRadius: '4px',
                            border: '1px solid #cbd5e1',
                            background: (activePage.watermarkRotationDeg ?? -32) === deg ? '#eef2ff' : '#ffffff',
                            fontSize: '0.67rem',
                            fontWeight: 700,
                            cursor: 'pointer',
                          }}
                        >
                          {deg}°
                        </button>
                      ))}
                    </div>
                  </div>
                  <input
                    type="range"
                    min={-90}
                    max={90}
                    step={1}
                    value={activePage.watermarkRotationDeg ?? -32}
                    onChange={(e) => updateActivePage({ watermarkRotationDeg: Number(e.target.value) })}
                    style={{ width: '100%' }}
                  />
                </div>

                {activeDocPages.length > 1 && (
                  <button
                    type="button"
                    onClick={handleApplyWatermarkToAllPages}
                    style={{
                      width: '100%',
                      padding: '0.36rem 0.5rem',
                      borderRadius: '7px',
                      border: 'none',
                      background: '#0f172a',
                      color: '#ffffff',
                      fontSize: '0.73rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    អនុវត្ត Watermark លើគ្រប់ {activeDocPages.length} ទំព័រនៃឯកសារនេះ
                  </button>
                )}
            </ResponsivePopoverPanel>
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

            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.2rem' }}>
              <button
                type="button"
                onClick={() => setZoomMode(stepPrintZoom(effectiveZoom, -1))}
                disabled={effectiveZoom <= PRINT_ZOOM_MIN + 0.01}
                style={{
                  ...btnBase,
                  height: '26px',
                  minWidth: '24px',
                  padding: '0 0.3rem',
                  border: '1px solid #cbd5e1',
                  background: '#ffffff',
                  opacity: effectiveZoom <= PRINT_ZOOM_MIN + 0.01 ? 0.4 : 1,
                }}
                title="បង្រួម (Zoom Out)"
              >
                <AppIcon name="zoom-out" size={12} />
              </button>
              <select
                aria-label="Zoom"
                value={
                  zoomMode === 'auto'
                    ? 'auto'
                    : PRINT_ZOOM_PRESETS.includes(zoomMode)
                    ? String(zoomMode)
                    : String(zoomMode)
                }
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
                {typeof zoomMode === 'number' && !PRINT_ZOOM_PRESETS.includes(zoomMode) ? (
                  <option value={String(zoomMode)}>{Math.round(zoomMode * 100)}%</option>
                ) : null}
                {PRINT_ZOOM_PRESETS.map((z) => (
                  <option key={z} value={String(z)}>
                    {Math.round(z * 100)}%
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => setZoomMode(stepPrintZoom(effectiveZoom, 1))}
                disabled={effectiveZoom >= PRINT_ZOOM_MAX - 0.01}
                style={{
                  ...btnBase,
                  height: '26px',
                  minWidth: '24px',
                  padding: '0 0.3rem',
                  border: '1px solid #cbd5e1',
                  background: '#ffffff',
                  opacity: effectiveZoom >= PRINT_ZOOM_MAX - 0.01 ? 0.4 : 1,
                }}
                title="ពង្រីក (Zoom In រហូតដល់ 250%)"
              >
                <AppIcon name="zoom-in" size={12} />
              </button>
            </div>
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

      {/* TOUCH CROSS-PAGE PICKER HELPER BANNER */}
      {touchCrossAnchor && !crossPageSelection && (
        <div
          style={{
            background: '#dbeafe',
            borderBottom: '1px solid #93c5fd',
            padding: '0.42rem 0.65rem',
            color: '#1e3a8a',
            fontSize: '0.75rem',
            fontWeight: 700,
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: '0.4rem',
            flexShrink: 0,
          }}
        >
          <span>
            ជំហាន ២៖ អូសទៅទំព័រផ្សេង រួចប៉ះលើពាក្យចុងក្រោយដើម្បី Select ឆ្លងទំព័រ
          </span>
          <div style={{ marginLeft: 'auto', display: 'inline-flex', alignItems: 'center', gap: '0.3rem', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => handleQuickSelectToAdjacentPage('next')}
              style={{
                padding: '0.26rem 0.55rem',
                borderRadius: '6px',
                border: 'none',
                background: '#2563eb',
                color: '#ffffff',
                fontSize: '0.72rem',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              + ដល់ចុងទំព័របន្ទាប់
            </button>
            <button
              type="button"
              onClick={() => setTouchCrossAnchor(null)}
              style={{
                padding: '0.26rem 0.5rem',
                borderRadius: '6px',
                border: '1px solid #93c5fd',
                background: '#ffffff',
                color: '#1e3a8a',
                fontSize: '0.72rem',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              បោះបង់
            </button>
          </div>
        </div>
      )}

      {/* ACTIVE SELECTION MOBILE QUICK FORMATTING & CLIPBOARD STRIP (Works for Single-Page Hold-Drag AND Multi-Page Selection!) */}
      {isCompactViewport && (crossPageSelection || selectedTextPreview) && (
        <div
          className="bsis-touch-ribbon"
          style={{
            background: '#eff6ff',
            borderBottom: '1px solid #bfdbfe',
            padding: '0.35rem 0.55rem',
            display: 'flex',
            flexWrap: 'nowrap',
            alignItems: 'center',
            gap: '0.32rem',
            overflowX: 'auto',
            WebkitOverflowScrolling: 'touch',
            flexShrink: 0,
          }}
        >
          <span style={{ fontSize: '0.74rem', fontWeight: 800, color: '#1e3a8a', whiteSpace: 'nowrap' }}>
            {crossPageSelection
              ? `ទំព័រ ${crossPageSelection.startPageNumber}→${crossPageSelection.endPageNumber}:`
              : `«${selectedTextPreview}»`}
          </span>
          <button
            type="button"
            onClick={() => handleToggleInlineFormat('bold')}
            style={{ ...btnBase, background: '#fff', border: '1px solid #93c5fd', fontWeight: 900 }}
          >
            B
          </button>
          <button
            type="button"
            onClick={() => handleToggleInlineFormat('italic')}
            style={{ ...btnBase, background: '#fff', border: '1px solid #93c5fd', fontStyle: 'italic', fontFamily: 'Georgia, serif' }}
          >
            I
          </button>
          <button
            type="button"
            onClick={() => handleToggleInlineFormat('underline')}
            style={{ ...btnBase, background: '#fff', border: '1px solid #93c5fd', textDecoration: 'underline' }}
          >
            U
          </button>
          <button
            type="button"
            onClick={() => {
              const step = activeFontSizePt <= 6 ? 0.5 : 1;
              const next = Math.max(3, Number((activeFontSizePt - step).toFixed(1)));
              handleApplyFontSizeChoice(next, false);
            }}
            style={{ ...btnBase, background: '#fff', border: '1px solid #93c5fd' }}
          >
            A−
          </button>
          <button
            type="button"
            onClick={() => {
              const step = activeFontSizePt < 6 ? 0.5 : 1;
              const next = Math.min(96, Number((activeFontSizePt + step).toFixed(1)));
              handleApplyFontSizeChoice(next, false);
            }}
            style={{ ...btnBase, background: '#fff', border: '1px solid #93c5fd' }}
          >
            A+
          </button>
          <button
            type="button"
            onClick={() => setOpenPopover('textColor')}
            style={{ ...btnBase, background: '#fff', border: '1px solid #93c5fd' }}
          >
            ពណ៌អក្សរ
          </button>
          <button
            type="button"
            onClick={() => setOpenPopover('highlight')}
            style={{ ...btnBase, background: '#fff', border: '1px solid #93c5fd' }}
          >
            Highlight
          </button>
          <button
            type="button"
            onClick={() => setOpenPopover('lineSpacing')}
            style={{ ...btnBase, background: '#fff', border: '1px solid #93c5fd' }}
          >
            គម្លាតបន្ទាត់
          </button>
          <button
            type="button"
            onClick={async () => {
              if (crossPageSelection) {
                await handleCopyCrossPageSelection();
                return;
              }
              const r = getPreferredSavedRange();
              if (!r || r.collapsed) return;
              const txt = r.toString();
              const wrap = document.createElement('div');
              wrap.appendChild(r.cloneContents());
              try {
                const ClipboardItemCtor = (window as any).ClipboardItem;
                if (navigator.clipboard?.write && ClipboardItemCtor && wrap.innerHTML) {
                  await navigator.clipboard.write([
                    new ClipboardItemCtor({
                      'text/html': new Blob([wrap.innerHTML], { type: 'text/html' }),
                      'text/plain': new Blob([txt], { type: 'text/plain' }),
                    }),
                  ]);
                } else {
                  await navigator.clipboard?.writeText(txt);
                }
                showQuickToast('បានចម្លងអត្ថបទដែលបានជ្រើស!');
              } catch {
                await navigator.clipboard?.writeText(txt).catch(() => {});
                showQuickToast('បានចម្លងអត្ថបទដែលបានជ្រើស!');
              }
            }}
            style={{ ...btnBase, background: '#dbeafe', border: '1px solid #3b82f6', color: '#1d4ed8' }}
          >
            ចម្លង
          </button>
          <button
            type="button"
            onClick={() => {
              if (crossPageSelection) {
                handleDeleteCrossPageSelection(false);
                return;
              }
              const r = getPreferredSavedRange();
              if (!r || r.collapsed) return;
              r.deleteContents();
              commitEditorHtml(true);
              clearRememberedSelection();
            }}
            style={{ ...btnBase, background: '#fee2e2', border: '1px solid #fca5a5', color: '#dc2626' }}
          >
            លុប
          </button>
          <button
            type="button"
            onClick={() => {
              clearCrossPageSelection();
              clearRememberedSelection();
            }}
            style={{ ...btnBase, background: '#fff', border: '1px solid #cbd5e1' }}
          >
            បិទ ✕
          </button>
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
      {selectedFloatingElement && isActivePageEditable && (
        <FloatingElementInspectorBar
          element={selectedFloatingElement}
          onUpdate={(patch) => handleUpdateFloatingElement(selectedFloatingElement.id, patch)}
          onSetRepeatRole={(role) => handleSetFloatingRepeatRole(selectedFloatingElement.id, role)}
          onBringForward={() => handleShiftFloatingZ(selectedFloatingElement.id, 1)}
          onSendBackward={() => handleShiftFloatingZ(selectedFloatingElement.id, -1)}
          onCopy={() => handleCopyFloatingElement(selectedFloatingElement)}
          onCut={() => handleCutFloatingElement(selectedFloatingElement)}
          onPaste={() => handlePasteFloatingElement()}
          hasCopiedElement={Boolean(copiedFloatingElement)}
          onInjectToken={(token) => handleInjectTokenToFloating(selectedFloatingElement.id, token)}
          onDuplicate={() => handleDuplicateFloatingElement(selectedFloatingElement)}
          onDelete={() => handleDeleteFloatingElement(selectedFloatingElement.id)}
          onClose={() => setSelectedFloatingId(null)}
        />
      )}

      {/* CONTEXTUAL TABLE FORMAT BAR (Visible when cursor is inside a table) */}
      {inTableInfo && (
        <div
          className={isCompactViewport ? 'bsis-touch-ribbon' : undefined}
          style={{
            background: '#eef2ff',
            borderBottom: '1px solid #c7d2fe',
            padding: '0.35rem 0.65rem',
            display: 'flex',
            flexWrap: isCompactViewport ? 'nowrap' : 'wrap',
            alignItems: 'center',
            gap: '0.28rem',
            overflowX: isCompactViewport ? 'auto' : 'visible',
            WebkitOverflowScrolling: 'touch',
            fontSize: '0.73rem',
            flexShrink: 0,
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
            flexWrap: isCompactViewport ? 'nowrap' : 'wrap',
            alignItems: 'center',
            gap: '0.3rem',
            overflowX: isCompactViewport ? 'auto' : 'visible',
            WebkitOverflowScrolling: 'touch',
            fontSize: '0.73rem',
            flexShrink: 0,
          }}
          className={isCompactViewport ? 'bsis-touch-ribbon' : undefined}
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
          minHeight: 0,
          overflow: 'hidden',
          borderRadius: isFullScreen ? 0 : '0 0 12px 12px',
        }}
      >
        {/* COLLAPSIBLE PAGES MANAGER (Left sidebar on desktop, top drawer on mobile) */}
        {showPagesPanel && (
        <aside
          style={{
            width: isCompactViewport ? '100%' : '256px',
            minWidth: isCompactViewport ? 0 : '240px',
            maxHeight: isCompactViewport ? '240px' : 'none',
            height: isCompactViewport ? 'auto' : '100%',
            flexShrink: 0,
            background: '#ffffff',
            borderRight: isCompactViewport ? 'none' : '1px solid #cbd5e1',
            borderBottom: isCompactViewport ? '1px solid #cbd5e1' : 'none',
            borderRadius: isFullScreen || isCompactViewport ? 0 : '0 0 0 12px',
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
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
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', minWidth: 0 }}>
                <AppIcon name="folder" size={14} style={{ color: '#4f46e5', flexShrink: 0 }} />
                <span style={{ fontSize: '0.78rem', fontWeight: 800, color: '#0f172a', whiteSpace: 'nowrap' }}>
                  ឯកសារ ({documentGroups.length})
                </span>
                <span
                  style={{
                    fontSize: '0.66rem',
                    fontWeight: 700,
                    color: '#64748b',
                    whiteSpace: 'nowrap',
                  }}
                >
                  · {pages.length}ទំព័រ
                </span>
              </div>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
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
                {isCompactViewport && (
                  <button
                    type="button"
                    onClick={() => setShowPagesPanel(false)}
                    style={{
                      padding: '0.22rem 0.5rem',
                      borderRadius: '6px',
                      border: '1px solid #cbd5e1',
                      background: '#ffffff',
                      color: '#475569',
                      fontSize: '0.72rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    បិទ ✕
                  </button>
                )}
              </div>
            </div>

            {/* Quick Add Separate New Document in Folder */}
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
                  title={`បង្កើតឯកសារថ្មីដាច់ដោយឡែក (${tpl.label}) ក្នុង Folder នេះ`}
                >
                  + {tpl.id === 'card_105x99' ? '10.5×9.9' : tpl.shortLabel}
                </button>
              ))}
            </div>
          </div>

          {/* Folder Contents: 1 Document = Root Page + Continuation Pages (rendered isolated in canvas) */}
          <div style={{ flex: 1, overflowY: 'auto', padding: '0.5rem', display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
            {documentGroups.map((group, docIdx) => {
              const isDocOpen = group.docId === activeDocGroup?.docId;
              const meta = PRINT_TEMPLATE_MAP[group.template] || PRINT_TEMPLATE_MAP.a4;
              const isSidebarDropTarget = crossPageDropTargetId === group.rootPage.id;
              const isRenaming = renamingDocId === group.docId;
              const canEditGroup = isPageEditable(group.rootPage);
              const ownerLabel = group.rootPage.createdByName || postAuthorName || '';

              return (
                <div
                  key={group.docId}
                  data-sidebar-drop-page-id={group.rootPage.id}
                  onClick={() => {
                    if (isRenaming) return;
                    setActivePageId(group.rootPage.id);
                    if (isCompactViewport && group.pageCount <= 1) {
                      setShowPagesPanel(false);
                    }
                  }}
                  style={{
                    padding: '0.52rem 0.56rem',
                    borderRadius: '9px',
                    borderTop: isSidebarDropTarget
                      ? '2px dashed #2563eb'
                      : isDocOpen
                      ? '1.5px solid #4f46e5'
                      : '1px solid #e2e8f0',
                    borderRight: isSidebarDropTarget
                      ? '2px dashed #2563eb'
                      : isDocOpen
                      ? '1.5px solid #4f46e5'
                      : '1px solid #e2e8f0',
                    borderBottom: isSidebarDropTarget
                      ? '2px dashed #2563eb'
                      : isDocOpen
                      ? '1.5px solid #4f46e5'
                      : '1px solid #e2e8f0',
                    borderLeft: isSidebarDropTarget
                      ? '3px dashed #2563eb'
                      : isDocOpen
                      ? '4px solid #4f46e5'
                      : '1px solid #e2e8f0',
                    background: isSidebarDropTarget
                      ? '#dbeafe'
                      : isDocOpen
                      ? '#eef2ff'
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
                      ទម្លាក់ដើម្បីផ្លាស់មកឯកសារនេះ ↓
                    </div>
                  )}

                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.25rem' }}>
                    {isRenaming ? (
                      <div
                        style={{ display: 'flex', alignItems: 'center', gap: '4px', width: '100%' }}
                        onClick={(e) => e.stopPropagation()}
                      >
                        <input
                          type="text"
                          autoFocus
                          value={renamingDocTitle}
                          onChange={(e) => setRenamingDocTitle(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleRenameDocumentGroup(group.docId, renamingDocTitle);
                            } else if (e.key === 'Escape') {
                              setRenamingDocId(null);
                            }
                          }}
                          style={{
                            flex: 1,
                            minWidth: 0,
                            fontSize: '0.75rem',
                            fontWeight: 700,
                            padding: '0.2rem 0.35rem',
                            borderRadius: '5px',
                            border: '1px solid #6366f1',
                            outline: 'none',
                            background: '#ffffff',
                          }}
                        />
                        <button
                          type="button"
                          onClick={() => handleRenameDocumentGroup(group.docId, renamingDocTitle)}
                          style={{
                            ...btnBase,
                            height: '24px',
                            minWidth: '24px',
                            padding: '0 5px',
                            background: '#4f46e5',
                            color: '#ffffff',
                          }}
                          title="រក្សាទុកឈ្មោះ"
                        >
                          <AppIcon name="check" size={12} />
                        </button>
                      </div>
                    ) : (
                      <span
                        style={{
                          fontSize: '0.77rem',
                          fontWeight: 800,
                          color: isDocOpen ? '#312e81' : '#1e293b',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.25rem',
                        }}
                        title={group.title}
                      >
                        <AppIcon name="file-text" size={12} style={{ flexShrink: 0, color: isDocOpen ? '#4338ca' : '#64748b' }} />
                        <span>
                          {docIdx + 1}. {group.title || `ឯកសារ ${docIdx + 1}`}
                        </span>
                      </span>
                    )}
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.25rem', flexWrap: 'wrap' }}>
                    <span
                      style={{
                        fontSize: '0.65rem',
                        fontWeight: 700,
                        padding: '0.12rem 0.36rem',
                        borderRadius: '4px',
                        background: isDocOpen ? '#c7d2fe' : '#f1f5f9',
                        color: isDocOpen ? '#3730a3' : '#475569',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {meta.shortLabel} · {group.orientation === 'landscape' ? 'ផ្តេក' : 'បញ្ឈរ'} · {group.pageCount} ទំព័រ
                    </span>
                    {!canEditGroup && (
                      <span
                        style={{
                          fontSize: '0.63rem',
                          fontWeight: 700,
                          padding: '0.1rem 0.32rem',
                          borderRadius: '4px',
                          background: '#fef3c7',
                          color: '#92400e',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '2px',
                          maxWidth: '120px',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                        title={`បង្កើតដោយ ${ownerLabel || 'អ្នកផ្សេង'} (មើល/Print ប៉ុណ្ណោះ)`}
                      >
                        <AppIcon name="lock" size={9} />
                        {ownerLabel || 'មើលប៉ុណ្ណោះ'}
                      </span>
                    )}

                    <div
                      style={{ display: 'flex', gap: '2px', flexShrink: 0, marginLeft: 'auto' }}
                      onClick={(e) => e.stopPropagation()}
                    >
                      {canEditGroup && (
                        <button
                          type="button"
                          onClick={() => {
                            setRenamingDocId(group.docId);
                            setRenamingDocTitle(group.title);
                          }}
                          style={{ ...btnBase, height: isCompactViewport ? '28px' : '22px', minWidth: isCompactViewport ? '28px' : '22px', padding: 0 }}
                          title="ប្តូរឈ្មោះឯកសារ"
                        >
                          <AppIcon name="edit" size={12} />
                        </button>
                      )}
                      {canEditGroup && (
                        <button
                          type="button"
                          onClick={() => handleAddNestedContinuationPage(group.rootPage)}
                          style={{
                            ...btnBase,
                            height: isCompactViewport ? '28px' : '22px',
                            padding: isCompactViewport ? '0 6px' : '0 4px',
                            fontSize: '0.67rem',
                            color: '#4338ca',
                            background: '#eef2ff',
                            border: '1px solid #c7d2fe',
                          }}
                          title="បន្ថែមទំព័រតបន្តក្នុងឯកសារនេះ (រាប់ជាឯកសារតែ ១)"
                        >
                          +ត
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={docIdx === 0}
                        onClick={() => handleMoveDocumentGroup(docIdx, -1)}
                        style={{ ...btnBase, height: isCompactViewport ? '28px' : '22px', minWidth: isCompactViewport ? '28px' : '22px', padding: 0, opacity: docIdx === 0 ? 0.3 : 0.85 }}
                        title="រំកិលឯកសារឡើងលើ"
                      >
                        <AppIcon name="arrow-up" size={12} />
                      </button>
                      <button
                        type="button"
                        disabled={docIdx === documentGroups.length - 1}
                        onClick={() => handleMoveDocumentGroup(docIdx, 1)}
                        style={{ ...btnBase, height: isCompactViewport ? '28px' : '22px', minWidth: isCompactViewport ? '28px' : '22px', padding: 0, opacity: docIdx === documentGroups.length - 1 ? 0.3 : 0.85 }}
                        title="រំកិលឯកសារចុះក្រោម"
                      >
                        <AppIcon name="arrow-down" size={12} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDuplicateDocumentGroup(group)}
                        style={{
                          ...btnBase,
                          height: isCompactViewport ? '28px' : '22px',
                          minWidth: isCompactViewport ? '28px' : '22px',
                          padding: canEditGroup ? 0 : '0 5px',
                          background: canEditGroup ? undefined : '#eff6ff',
                          color: canEditGroup ? undefined : '#1d4ed8',
                          border: canEditGroup ? undefined : '1px solid #93c5fd',
                          fontSize: '0.66rem',
                        }}
                        title={canEditGroup ? 'ចម្លងឯកសារទាំងមូល' : 'ចម្លងជាឯកសារផ្ទាល់ខ្លួនរបស់ខ្ញុំ'}
                      >
                        <AppIcon name="copy" size={12} />
                      </button>
                      {canEditGroup && (
                        <button
                          type="button"
                          onClick={() => handleDeleteDocumentGroup(group)}
                          style={{ ...btnBase, height: isCompactViewport ? '28px' : '22px', minWidth: isCompactViewport ? '28px' : '22px', padding: 0, color: '#dc2626' }}
                          title="លុបឯកសារនេះ"
                        >
                          <AppIcon name="trash" size={12} />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Continuation pages inside active Document Group */}
                  {isDocOpen && group.pageCount > 1 && (
                    <div
                      style={{
                        marginTop: '0.25rem',
                        paddingTop: '0.32rem',
                        borderTop: '1px dashed #c7d2fe',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '0.24rem',
                      }}
                      onClick={(e) => e.stopPropagation()}
                    >
                      {group.pages.map((pg, pIdx) => {
                        const isPageSelected = pg.id === activePage.id;
                        const isDropChild = crossPageDropTargetId === pg.id;
                        return (
                          <div
                            key={pg.id}
                            data-sidebar-drop-page-id={pg.id}
                            onClick={() => {
                              setActivePageId(pg.id);
                              if (isCompactViewport) setShowPagesPanel(false);
                            }}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              gap: '0.25rem',
                              padding: '0.24rem 0.42rem',
                              borderRadius: '6px',
                              background: isDropChild
                                ? '#dbeafe'
                                : isPageSelected
                                ? '#4f46e5'
                                : '#ffffff',
                              color: isPageSelected ? '#ffffff' : '#334155',
                              border: isDropChild
                                ? '1px dashed #2563eb'
                                : isPageSelected
                                ? '1px solid #4338ca'
                                : '1px solid #e2e8f0',
                              fontSize: '0.7rem',
                              fontWeight: isPageSelected ? 700 : 600,
                              cursor: 'pointer',
                            }}
                          >
                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {pIdx === 0 ? `ទំព័រ ${pIdx + 1} (មេ)` : `↳ ទំព័រត ${pIdx + 1}`}
                            </span>
                            {pg.parentPageId && canEditGroup && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleDeletePage(pg.id);
                                }}
                                style={{
                                  border: 'none',
                                  background: 'transparent',
                                  color: isPageSelected ? '#e0e7ff' : '#ef4444',
                                  cursor: 'pointer',
                                  padding: '0 2px',
                                  fontSize: '0.7rem',
                                  fontWeight: 700,
                                }}
                                title="លុបទំព័រតនេះ"
                              >
                                ✕
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </aside>
        )}

        {/* Starter Templates Portal Popover (Bottom sheet on mobile, anchored popover on desktop) */}
        <ResponsivePopoverPanel
          open={openPopover === 'starter' && (isCompactViewport || Boolean(starterPopoverPos))}
          isMobile={isCompactViewport}
          onClose={() => setOpenPopover(null)}
          panelRef={starterPopoverRef}
          desktopStyle={
            starterPopoverPos
              ? {
                  position: 'fixed',
                  top: `${starterPopoverPos.top}px`,
                  left: `${starterPopoverPos.left}px`,
                  zIndex: 10040,
                  width: '280px',
                  maxWidth: 'calc(100vw - 16px)',
                  maxHeight: 'calc(100vh - 24px)',
                  overflowY: 'auto',
                  boxShadow: '0 14px 36px rgba(15, 23, 42, 0.24)',
                }
              : undefined
          }
        >
              <div style={{ fontSize: '0.82rem', fontWeight: 800, marginBottom: '0.45rem', color: '#0f172a' }}>
                បន្ថែមពីគម្រូស្រាប់
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.38rem' }}>
                {STARTER_TEMPLATES.map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => handleAddPage(st.template, st.html, st.label)}
                    style={{
                      padding: isCompactViewport ? '0.6rem 0.7rem' : '0.48rem 0.58rem',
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
                    <div style={{ fontSize: '0.8rem', fontWeight: 700, color: '#0f172a' }}>{st.label}</div>
                    <div style={{ fontSize: '0.72rem', color: '#64748b', marginTop: '2px', lineHeight: 1.4 }}>{st.description}</div>
                  </button>
                ))}
              </div>
        </ResponsivePopoverPanel>

        {/* CENTER COLUMN: Always-Visible Canvas Zoom & Controls Bar + Scrollable Paper Canvas */}
        <div
          style={{
            flex: 1,
            minWidth: 0,
            minHeight: 0,
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
            background: '#dde3ec',
            borderRadius: isFullScreen
              ? 0
              : showPagesPanel && !isCompactViewport
              ? '0 0 12px 0'
              : '0 0 12px 12px',
          }}
        >
          {/* STICKY CANVAS ZOOM & DOCUMENT BAR (Always visible on Mobile & Desktop up to 250%) */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '0.4rem',
              flexWrap: 'wrap',
              padding: isCompactViewport ? '0.35rem 0.5rem' : '0.38rem 0.85rem',
              background: '#e2e8f0',
              borderBottom: '1px solid #cbd5e1',
              flexShrink: 0,
              fontSize: '0.73rem',
            }}
          >
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', minWidth: 0 }}>
              <span
                style={{
                  fontWeight: 800,
                  color: '#1e293b',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  maxWidth: isCompactViewport ? '145px' : '260px',
                }}
                title={activeDocGroup?.title || activePage.title}
              >
                {activeDocGroup?.title || activePage.title}
              </span>
              {!isActivePageEditable && (
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '3px',
                    padding: '0.1rem 0.42rem',
                    borderRadius: '999px',
                    background: '#fef3c7',
                    color: '#92400e',
                    fontSize: '0.67rem',
                    fontWeight: 800,
                    whiteSpace: 'nowrap',
                  }}
                >
                  <AppIcon name="lock" size={10} />
                  មើលប៉ុណ្ណោះ
                </span>
              )}
              <button
                type="button"
                onClick={() => handleAddPage(activePage.template)}
                style={{
                  ...btnBase,
                  height: '25px',
                  padding: '0 0.48rem',
                  background: '#eef2ff',
                  border: '1px solid #818cf8',
                  color: '#3730a3',
                  fontSize: '0.7rem',
                }}
                title="បង្កើត Print Page ថ្មីជារបស់ខ្ញុំ"
              >
                + Print Page ថ្មី
              </button>
            </div>

            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem', marginLeft: 'auto' }}>
              {isCompactViewport && (
                <span
                  style={{
                    fontSize: '0.66rem',
                    fontWeight: 700,
                    color: '#475569',
                    padding: '0.1rem 0.35rem',
                    borderRadius: '5px',
                    background: 'rgba(255,255,255,0.65)',
                    whiteSpace: 'nowrap',
                  }}
                >
                  Pinch 2 ម្រាម
                </span>
              )}
              <button
                type="button"
                onClick={() => setZoomMode(stepPrintZoom(effectiveZoom, -1))}
                disabled={effectiveZoom <= PRINT_ZOOM_MIN + 0.01}
                style={{
                  ...btnBase,
                  height: '26px',
                  minWidth: '26px',
                  padding: '0 0.35rem',
                  background: '#ffffff',
                  border: '1px solid #cbd5e1',
                  opacity: effectiveZoom <= PRINT_ZOOM_MIN + 0.01 ? 0.4 : 1,
                }}
                title="បង្រួម Canvas (Zoom Out)"
              >
                <AppIcon name="zoom-out" size={13} />
              </button>
              <select
                aria-label="Canvas Zoom Preset"
                value={zoomMode === 'auto' ? 'auto' : String(zoomMode)}
                onChange={(e) => setZoomMode(e.target.value === 'auto' ? 'auto' : Number(e.target.value))}
                style={{
                  height: '26px',
                  borderRadius: '6px',
                  border: '1px solid #cbd5e1',
                  background: '#ffffff',
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  color: '#0f172a',
                  padding: '0 0.35rem',
                  cursor: 'pointer',
                }}
              >
                <option value="auto">សមល្មម ({Math.round(effectiveZoom * 100)}%)</option>
                {typeof zoomMode === 'number' && !PRINT_ZOOM_PRESETS.includes(zoomMode) ? (
                  <option value={String(zoomMode)}>{Math.round(zoomMode * 100)}%</option>
                ) : null}
                {PRINT_ZOOM_PRESETS.map((z) => (
                  <option key={z} value={String(z)}>
                    {Math.round(z * 100)}%
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => setZoomMode(stepPrintZoom(effectiveZoom, 1))}
                disabled={effectiveZoom >= PRINT_ZOOM_MAX - 0.01}
                style={{
                  ...btnBase,
                  height: '26px',
                  minWidth: '26px',
                  padding: '0 0.35rem',
                  background: '#ffffff',
                  border: '1px solid #cbd5e1',
                  opacity: effectiveZoom >= PRINT_ZOOM_MAX - 0.01 ? 0.4 : 1,
                }}
                title="ពង្រីក Canvas (រហូតដល់ 250%)"
              >
                <AppIcon name="zoom-in" size={13} />
              </button>
              <button
                type="button"
                onClick={() => setZoomMode(zoomMode === 'auto' ? 1 : 'auto')}
                style={{
                  ...btnBase,
                  height: '26px',
                  padding: '0 0.45rem',
                  background: zoomMode === 'auto' ? '#eef2ff' : '#ffffff',
                  border: zoomMode === 'auto' ? '1px solid #6366f1' : '1px solid #cbd5e1',
                  color: zoomMode === 'auto' ? '#3730a3' : '#334155',
                  fontSize: '0.7rem',
                }}
                title="ប្តូររវាង Auto-Fit និង 100%"
              >
                {zoomMode === 'auto' ? 'Auto' : 'សមល្មម'}
              </button>
            </div>
          </div>

          <div
            ref={canvasWrapRef}
            onPointerDown={handleCanvasPointerDown}
            style={{
              flex: 1,
              minHeight: 0,
              background: '#dde3ec',
              overflow: 'auto',
              WebkitOverflowScrolling: 'touch',
              touchAction: 'pan-x pan-y',
              padding: isCompactViewport ? '0.6rem 0.4rem 1.8rem' : '1.15rem 1.25rem 2.4rem',
            }}
          >
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                minWidth: '100%',
                width: 'max-content',
                gap: isCompactViewport ? '0.85rem' : '1.1rem',
              }}
            >
              {!isActivePageEditable && (
                <div
                  style={{
                    width: 'min(760px, 96%)',
                    padding: '0.55rem 0.85rem',
                    borderRadius: '10px',
                    background: '#fffbeb',
                    border: '1px solid #f59e0b',
                    color: '#92400e',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '0.65rem',
                    flexWrap: 'wrap',
                    fontSize: '0.76rem',
                    boxShadow: '0 2px 8px rgba(15, 23, 42, 0.06)',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontWeight: 700 }}>
                    <AppIcon name="lock" size={14} style={{ color: '#d97706', flexShrink: 0 }} />
                    <span>
                      ទំព័រ Print នេះបង្កើតដោយ <strong>{activePage.createdByName || postAuthorName || 'អ្នកផ្សេង'}</strong> — អ្នកអាចមើល/Print ឬចម្លងជាឯកសារខ្លួនឯងបាន ប៉ុន្តែមិនអាចកែឬលុបទំព័ររបស់អ្នកផ្សេងទេ។
                    </span>
                  </div>
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.38rem', flexShrink: 0 }}>
                    {activeDocGroup && (
                      <button
                        type="button"
                        onClick={() => handleDuplicateDocumentGroup(activeDocGroup)}
                        style={{
                          ...btnBase,
                          height: '28px',
                          padding: '0 0.65rem',
                          background: '#ffffff',
                          border: '1px solid #3b82f6',
                          color: '#1d4ed8',
                          fontSize: '0.73rem',
                        }}
                      >
                        <AppIcon name="copy" size={12} />
                        ចម្លងជាឯកសារខ្ញុំ
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleAddPage(activePage.template)}
                      style={{
                        ...btnBase,
                        height: '28px',
                        padding: '0 0.65rem',
                        background: '#4f46e5',
                        color: '#ffffff',
                        border: 'none',
                        fontSize: '0.73rem',
                      }}
                    >
                      + បង្កើត Print Page ថ្មី
                    </button>
                  </div>
                </div>
              )}
          {(() => {
            const stackPages =
              activeDocPages.length > 0 ? activeDocPages : activePage ? [activePage] : [];
            const activeDocIdx = Math.max(
              0,
              documentGroups.findIndex((g) => g.docId === activeDocGroup?.docId)
            );
            const docWidthPx = getPageDimensions(
              (activeDocGroup?.rootPage || activePage).template,
              (activeDocGroup?.rootPage || activePage).orientation
            ).widthPx * effectiveZoom;

            return (
              <>
                {documentGroups.length > 0 && (
                  <div
                    style={{
                      width: `${Math.max(260, docWidthPx)}px`,
                      maxWidth: '100%',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '0.4rem',
                      flexWrap: 'wrap',
                      padding: '0.35rem 0.65rem',
                      borderRadius: '10px',
                      background: 'rgba(255, 255, 255, 0.9)',
                      border: '1px solid #cbd5e1',
                      boxShadow: '0 2px 6px rgba(15, 23, 42, 0.06)',
                      fontSize: '0.74rem',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', minWidth: 0 }}>
                      <AppIcon name="folder" size={14} style={{ color: '#4f46e5', flexShrink: 0 }} />
                      <span style={{ fontWeight: 800, color: '#1e293b', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        ឯកសារទី {activeDocIdx + 1}/{documentGroups.length}: {activeDocGroup?.title || activePage.title}
                      </span>
                      <span
                        style={{
                          padding: '0.1rem 0.42rem',
                          borderRadius: '999px',
                          background: '#eef2ff',
                          color: '#4338ca',
                          fontWeight: 700,
                          fontSize: '0.68rem',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {stackPages.length} ទំព័រ
                      </span>
                    </div>
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                      {documentGroups.length > 1 && (
                        <>
                          <button
                            type="button"
                            disabled={activeDocIdx <= 0}
                            onClick={() => {
                              const prev = documentGroups[activeDocIdx - 1];
                              if (prev) setActivePageId(prev.rootPage.id);
                            }}
                            style={{
                              ...btnBase,
                              height: '24px',
                              padding: '0 0.45rem',
                              border: '1px solid #cbd5e1',
                              background: '#ffffff',
                              fontSize: '0.7rem',
                              opacity: activeDocIdx <= 0 ? 0.4 : 1,
                            }}
                            title="បើកឯកសារមុន"
                          >
                            ‹ មុន
                          </button>
                          <button
                            type="button"
                            disabled={activeDocIdx >= documentGroups.length - 1}
                            onClick={() => {
                              const next = documentGroups[activeDocIdx + 1];
                              if (next) setActivePageId(next.rootPage.id);
                            }}
                            style={{
                              ...btnBase,
                              height: '24px',
                              padding: '0 0.45rem',
                              border: '1px solid #cbd5e1',
                              background: '#ffffff',
                              fontSize: '0.7rem',
                              opacity: activeDocIdx >= documentGroups.length - 1 ? 0.4 : 1,
                            }}
                            title="បើកឯកសារបន្ទាប់"
                          >
                            បន្ទាប់ ›
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          handleAddPage((activeDocGroup?.rootPage || activePage).template)
                        }
                        style={{
                          ...btnBase,
                          height: '24px',
                          padding: '0 0.5rem',
                          background: '#eef2ff',
                          border: '1px solid #c7d2fe',
                          color: '#3730a3',
                          fontSize: '0.7rem',
                        }}
                        title="បង្កើតឯកសារ Print ថ្មីដាច់ដោយឡែកក្នុង Folder"
                      >
                        + ឯកសារថ្មី
                      </button>
                    </div>
                  </div>
                )}

                {stackPages.map((pg, stackIdx) => {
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

                  {/* Scaled Paper Wrapper so scrollbars reflect zoomed dimensions & cross-page drop/selection hit-testing */}
                  <div
                    data-print-drop-page-id={pg.id}
                    title={!isCurrent ? 'ចុច ឬអូសដើម្បីកែ និង Select អត្ថបទឆ្លងទំព័រ' : undefined}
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
                        data-bsis-lang-active={
                          hasActiveLangTypography(activePage.langTypography) ? 'true' : undefined
                        }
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
                          ...(activePage.paragraphSpacingPt !== undefined
                            ? ({ '--bsis-para-gap': `${activePage.paragraphSpacingPt}pt` } as React.CSSProperties)
                            : {}),
                          ...(buildLangTypographyCssVars(
                            activePage.langTypography,
                            activePage.fontSizePt || 11
                          ) as React.CSSProperties),
                        }}
                      >
                        <PrintPageWatermarkLayer
                          page={activePage}
                          pageNumber={activePageIdx + 1}
                          totalPages={totalPagesCount}
                          tokenContext={editorTokenContext}
                        />
                        {hasFrame ? (
                          <div
                            style={{
                              flex: 1,
                              minHeight: 0,
                              display: 'flex',
                              flexDirection: 'column',
                              width: '100%',
                              height: '100%',
                              position: 'relative',
                              zIndex: 1,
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
                          readOnly={!isActivePageEditable}
                          pageNumber={activePageIdx + 1}
                          totalPages={totalPagesCount}
                          tokenContext={editorTokenContext}
                          onSelect={handleSelectFloatingElement}
                          onUpdateElement={handleUpdateFloatingElement}
                          onBodyContextUpdate={handleFloatingBodyContextUpdate}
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
                            pointerEvents: 'auto',
                          }}
                        >
                          <PrintDocPageRenderer
                            page={pg}
                            pageNumber={stackIdx + 1}
                            totalPages={stackPages.length}
                            tokenContext={editorTokenContext}
                          />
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
            })}
              </>
            );
          })()}
            </div>
          </div>
        </div>
      </div>
    </div>
    </PopoverKeyboardContext.Provider>
  );

  if (isFullScreen && typeof document !== 'undefined') {
    return createPortal(editorShell, document.body);
  }
  return editorShell;
}

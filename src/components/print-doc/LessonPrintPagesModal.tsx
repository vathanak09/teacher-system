"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AppIcon } from '@/components/AppIcons';
import PrintExportControls from '@/components/print/PrintExportControls';
import { PrintSinglePageNavBar } from '@/components/print/PrintSinglePageControls';
import { collectPrintSheetElements } from '@/utils/printExport';
import {
  DuplexFlipMode,
  DuplexPrintFilter,
  DuplexSideChoice,
  HeaderFooterTokenContext,
  LessonPrintPage,
  LessonPrintPreset,
  PRINT_TEMPLATE_MAP,
  buildA4TiledSheets,
  buildDuplexA4TiledSheets,
  generatePrintPresetId,
  getA4TilingSpec,
  getPageDimensions,
  groupPrintPagesIntoDocuments,
  normalizePrintPagesList,
  normalizePrintPresetsList,
  serializePrintPresetsForDb,
} from './printDocTypes';
import { canDeletePreset, stampPresetOwner } from './printDocPermissions';
import {
  PRINT_ZOOM_MAX,
  PRINT_ZOOM_MIN,
  PRINT_ZOOM_PRESETS,
  stepPrintZoom,
  usePinchAndWheelZoom,
} from './printDocZoom';
import { loadPostPrintData, savePostPrintPresetsOnly } from '@/services/db';
import PrintDocPageRenderer, { PRINT_DOC_CONTENT_CSS } from './PrintDocPageRenderer';

export interface LessonPrintPagesModalProps {
  isOpen: boolean;
  onClose: () => void;
  postTitle: string;
  postCode?: string;
  postId?: string;
  postCollection?: 'lessons' | 'methodologies' | 'posts' | 'standalonePrints';
  pages: LessonPrintPage[];
  presets?: LessonPrintPreset[];
  sourcePost?: any;
  initialSelectedDocId?: string;
  userRole?: string;
  userId?: string;
  userName?: string;
  editPrintPagesLabel?: string;
  onSavePresets?: (presets: LessonPrintPreset[]) => Promise<void> | void;
  onEditPrintPages?: () => void;
}

export default function LessonPrintPagesModal({
  isOpen,
  onClose,
  postTitle,
  postCode,
  postId,
  postCollection,
  pages: rawPages,
  presets: rawPresets,
  sourcePost,
  initialSelectedDocId,
  userRole,
  userId,
  userName,
  editPrintPagesLabel,
  onSavePresets,
  onEditPrintPages,
}: LessonPrintPagesModalProps) {
  const [mounted, setMounted] = useState(false);
  const [layoutMode, setLayoutMode] = useState<'a4_tiled' | 'single_original'>('a4_tiled');
  const [showCutLines, setShowCutLines] = useState<boolean>(true);
  const [selectedIds, setSelectedIds] = useState<Record<string, boolean>>({});
  const [copiesMap, setCopiesMap] = useState<Record<string, number>>({});
  const [singleIndex, setSingleIndex] = useState<number>(0);
  const [previewWidth, setPreviewWidth] = useState<number>(840);
  const [zoomOverride, setZoomOverride] = useState<'auto' | number>('auto');
  const [isCompactViewport, setIsCompactViewport] = useState<boolean>(false);
  const [showControlsPanel, setShowControlsPanel] = useState<boolean>(true);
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
  }, [userRole, userId, userName, isOpen]);

  const canRemovePreset = useMemo(
    () => canDeletePreset({ role: resolvedUser.role }),
    [resolvedUser.role]
  );

  const modalTokenContext: HeaderFooterTokenContext = useMemo(
    () => ({
      postTitle,
      postCode,
      authorName: sourcePost?.author || resolvedUser.authorName,
    }),
    [postCode, postTitle, resolvedUser.authorName, sourcePost?.author]
  );

  // Duplex (Print ត្រឡប់ ២ មុខ) settings
  const [duplexEnabled, setDuplexEnabled] = useState<boolean>(false);
  const [pageSideMap, setPageSideMap] = useState<Record<string, DuplexSideChoice>>({});
  const [duplexFlipMode, setDuplexFlipMode] = useState<DuplexFlipMode>('long_edge');
  const [duplexSideFilter, setDuplexSideFilter] = useState<DuplexPrintFilter>('both');

  // Saved multiple print documents (presets) & top-bar dropdown checklist state
  const [savedPresets, setSavedPresets] = useState<LessonPrintPreset[]>([]);
  const [activePresetId, setActivePresetId] = useState<string | null>(null);
  const [presetNameInput, setPresetNameInput] = useState<string>('');
  const [presetSetAsDefault, setPresetSetAsDefault] = useState<boolean>(false);
  const [showPageCheckboxDropdown, setShowPageCheckboxDropdown] = useState<boolean>(false);
  const [checklistPopoverPos, setChecklistPopoverPos] = useState<{
    top: number;
    left: number;
    width: number;
    maxHeight: number;
  } | null>(null);
  const [presetSaveStatus, setPresetSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [subcollectionPages, setSubcollectionPages] = useState<LessonPrintPage[] | null>(null);
  const [subcollectionPresets, setSubcollectionPresets] = useState<LessonPrintPreset[] | null>(null);
  const [isLoadingSubcollection, setIsLoadingSubcollection] = useState<boolean>(false);
  const [activeDocFilterId, setActiveDocFilterId] = useState<string>('all');

  const previewAreaRef = useRef<HTMLDivElement | null>(null);
  const sheetsContainerRef = useRef<HTMLDivElement | null>(null);
  const checklistBtnRef = useRef<HTMLButtonElement | null>(null);
  const saveBtnRef = useRef<HTMLButtonElement | null>(null);
  const checklistPopoverRef = useRef<HTMLDivElement | null>(null);
  const presetNameInputRef = useRef<HTMLInputElement | null>(null);
  const wasOpenRef = useRef<boolean>(false);
  const appliedInitialSelectionRef = useRef<boolean>(false);

  const directNormalizedPages = useMemo(() => normalizePrintPagesList(rawPages), [rawPages]);
  const pages = useMemo(
    () => (directNormalizedPages.length > 0 ? directNormalizedPages : subcollectionPages || []),
    [directNormalizedPages, subcollectionPages]
  );
  const effectiveRawPresets = useMemo(
    () =>
      Array.isArray(rawPresets) && rawPresets.length > 0
        ? rawPresets
        : subcollectionPresets && subcollectionPresets.length > 0
          ? subcollectionPresets
          : rawPresets,
    [rawPresets, subcollectionPresets]
  );
  const documentGroups = useMemo(() => groupPrintPagesIntoDocuments(pages), [pages]);
  const presetStorageKey = useMemo(
    () => `bsis_print_presets_${postId || postCode || 'local'}`,
    [postId, postCode]
  );

  useEffect(() => {
    setMounted(true);
  }, []);

  const buildSmartDefaultSideMap = useCallback((list: LessonPrintPage[]) => {
    const hasAnyNested = list.some((p) => Boolean(p.parentPageId));
    const map: Record<string, DuplexSideChoice> = {};
    list.forEach((p, idx) => {
      if (hasAnyNested) {
        if (p.parentPageId) {
          const cont = p.continuationIndex ?? 2;
          map[p.id] = cont % 2 === 0 ? 'back' : 'front';
        } else {
          map[p.id] = 'front';
        }
      } else {
        map[p.id] = idx % 2 === 0 ? 'front' : 'back';
      }
    });
    return map;
  }, []);

  const applyDefaultAllPages = useCallback(
    (list: LessonPrintPage[]) => {
      const nextSel: Record<string, boolean> = {};
      const nextCopies: Record<string, number> = {};
      list.forEach((p) => {
        nextSel[p.id] = true;
        nextCopies[p.id] = 1;
      });
      setSelectedIds(nextSel);
      setCopiesMap(nextCopies);
      setPageSideMap(buildSmartDefaultSideMap(list));
      setDuplexEnabled(false);
      setDuplexSideFilter('both');
      setDuplexFlipMode('long_edge');
      setSingleIndex(0);
      setLayoutMode('a4_tiled');
      setShowCutLines(true);
      setActivePresetId(null);
      setPresetNameInput('');
      setPresetSetAsDefault(false);
      setActiveDocFilterId('all');
    },
    [buildSmartDefaultSideMap]
  );

  const applyBlankSelection = useCallback((list: LessonPrintPage[]) => {
    const nextSel: Record<string, boolean> = {};
    const nextCopies: Record<string, number> = {};
    const nextSides: Record<string, DuplexSideChoice> = {};
    list.forEach((p) => {
      nextSel[p.id] = false;
      nextCopies[p.id] = 1;
      nextSides[p.id] = 'skip';
    });
    setSelectedIds(nextSel);
    setCopiesMap(nextCopies);
    setPageSideMap(nextSides);
    setDuplexEnabled(false);
    setDuplexSideFilter('both');
    setDuplexFlipMode('long_edge');
    setSingleIndex(0);
    setLayoutMode('a4_tiled');
    setShowCutLines(true);
    setActivePresetId(null);
    setPresetNameInput('');
    setPresetSetAsDefault(false);
    setActiveDocFilterId('none');
  }, []);

  const applyDocFilterToState = useCallback(
    (docId: string | 'all', list: LessonPrintPage[]) => {
      if (docId === 'all') {
        applyDefaultAllPages(list);
        return;
      }
      const nextSel: Record<string, boolean> = {};
      const nextCopies: Record<string, number> = {};
      const defaultSides = buildSmartDefaultSideMap(list);
      const nextSideMap: Record<string, DuplexSideChoice> = {};
      list.forEach((p) => {
        const matches = p.id === docId || p.parentPageId === docId;
        nextSel[p.id] = matches;
        nextCopies[p.id] = copiesMap[p.id] || 1;
        nextSideMap[p.id] = matches ? defaultSides[p.id] || 'front' : 'skip';
      });
      setSelectedIds(nextSel);
      setCopiesMap((prev) => ({ ...nextCopies, ...prev }));
      setPageSideMap(nextSideMap);
      setSingleIndex(0);
      setActivePresetId(null);
      setActiveDocFilterId(docId);
    },
    [applyDefaultAllPages, buildSmartDefaultSideMap, copiesMap]
  );

  const applyPresetToState = useCallback(
    (preset: LessonPrintPreset, list: LessonPrintPage[]) => {
      const validIds = new Set(list.map((p) => p.id));
      const matchedSelected = preset.selectedPageIds.filter((id) => validIds.has(id));
      const selectedSet = new Set(matchedSelected);
      const fallbackSelectAll = matchedSelected.length === 0 && list.length > 0;

      const nextSel: Record<string, boolean> = {};
      const nextCopies: Record<string, number> = {};
      const defaultSides = buildSmartDefaultSideMap(list);
      const nextSideMap: Record<string, DuplexSideChoice> = {};

      list.forEach((p) => {
        nextSel[p.id] = fallbackSelectAll ? true : selectedSet.has(p.id);
        nextCopies[p.id] = Math.max(1, Math.min(60, preset.copiesMap[p.id] || 1));
        if (preset.pageSideMap[p.id]) {
          nextSideMap[p.id] = preset.pageSideMap[p.id];
        } else if (!fallbackSelectAll && !selectedSet.has(p.id)) {
          nextSideMap[p.id] = 'skip';
        } else {
          nextSideMap[p.id] = defaultSides[p.id] || 'front';
        }
      });

      setSelectedIds(nextSel);
      setCopiesMap(nextCopies);
      setPageSideMap(nextSideMap);
      setLayoutMode(preset.layoutMode);
      setShowCutLines(preset.showCutLines);
      setDuplexEnabled(preset.duplexEnabled);
      setDuplexFlipMode(preset.duplexFlipMode);
      setDuplexSideFilter(preset.duplexSideFilter);
      setSingleIndex(0);
      setActivePresetId(preset.id);
      setPresetNameInput(preset.name);
      setPresetSetAsDefault(Boolean(preset.isDefault));
    },
    [buildSmartDefaultSideMap]
  );

  // Close original-pages dropdown checklist when tapping outside
  useEffect(() => {
    if (!showPageCheckboxDropdown) return;
    const onOutside = (e: Event) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (checklistPopoverRef.current?.contains(target)) return;
      if (checklistBtnRef.current?.contains(target)) return;
      if (saveBtnRef.current?.contains(target)) return;
      setShowPageCheckboxDropdown(false);
    };
    document.addEventListener('pointerdown', onOutside);
    return () => document.removeEventListener('pointerdown', onOutside);
  }, [showPageCheckboxDropdown]);

  // Compute viewport-safe position for the top-bar Dropdown Checklist popover (never clipped on mobile/desktop)
  useEffect(() => {
    if (!showPageCheckboxDropdown || typeof window === 'undefined') {
      setChecklistPopoverPos(null);
      return;
    }
    const updatePos = () => {
      const anchor = checklistBtnRef.current || saveBtnRef.current;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const width = Math.min(360, vw - 16);
      if (!anchor) {
        setChecklistPopoverPos({
          top: 64,
          left: Math.max(8, Math.round((vw - width) / 2)),
          width,
          maxHeight: Math.max(240, vh - 80),
        });
        return;
      }
      const rect = anchor.getBoundingClientRect();
      const top = Math.min(rect.bottom + 6, vh - 260);
      const left = Math.max(8, Math.min(rect.left, vw - width - 8));
      const maxHeight = Math.max(240, vh - top - 12);
      setChecklistPopoverPos({ top, left, width, maxHeight });
    };
    updatePos();
    window.addEventListener('resize', updatePos);
    return () => window.removeEventListener('resize', updatePos);
  }, [showPageCheckboxDropdown]);

  // Lazy-load pages & presets from printData subcollection whenever opened without inline pages
  useEffect(() => {
    if (!isOpen) {
      setSubcollectionPages(null);
      setSubcollectionPresets(null);
      setIsLoadingSubcollection(false);
      return;
    }
    if (directNormalizedPages.length > 0 || !postId || !postCollection) {
      setIsLoadingSubcollection(false);
      return;
    }

    let cancelled = false;
    setIsLoadingSubcollection(true);
    loadPostPrintData(postCollection, postId, sourcePost)
      .then((loaded) => {
        if (cancelled) return;
        setSubcollectionPages(loaded.pages);
        if (loaded.presets.length > 0) {
          setSubcollectionPresets(loaded.presets);
        }
      })
      .catch((err) => {
        console.error('Failed to lazy load post printData:', err);
        if (!cancelled) setSubcollectionPages([]);
      })
      .finally(() => {
        if (!cancelled) setIsLoadingSubcollection(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, directNormalizedPages.length, postId, postCollection, sourcePost]);

  // Initialize selection, load saved presets (respecting initialSelectedDocId or Default preset), and responsive sidebar
  useEffect(() => {
    if (!isOpen) {
      wasOpenRef.current = false;
      appliedInitialSelectionRef.current = false;
      setShowPageCheckboxDropdown(false);
      return;
    }

    const fromProps = normalizePrintPresetsList(effectiveRawPresets);
    let loadedPresets = fromProps;
    if (loadedPresets.length === 0 && typeof window !== 'undefined') {
      try {
        const cached = localStorage.getItem(presetStorageKey);
        if (cached) {
          loadedPresets = normalizePrintPresetsList(JSON.parse(cached));
        }
      } catch {
        // ignore storage errors
      }
    }
    setSavedPresets(loadedPresets);

    if (!wasOpenRef.current) {
      wasOpenRef.current = true;
      if (typeof window !== 'undefined') {
        const compact = window.innerWidth < 860;
        setIsCompactViewport(compact);
        setShowControlsPanel(!compact);
      }
    }

    const dataReady =
      directNormalizedPages.length > 0 ||
      !postId ||
      !postCollection ||
      subcollectionPages !== null;

    if (dataReady && !appliedInitialSelectionRef.current) {
      appliedInitialSelectionRef.current = true;
      const hasTargetDoc =
        Boolean(initialSelectedDocId) &&
        documentGroups.some((g) => g.docId === initialSelectedDocId);
      if (hasTargetDoc && initialSelectedDocId) {
        applyDocFilterToState(initialSelectedDocId, pages);
      } else {
        // Start with a clean blank paper + document checklist so user ticks only the document(s) they want to print
        applyBlankSelection(pages);
      }
    }
  }, [
    isOpen,
    pages,
    effectiveRawPresets,
    presetStorageKey,
    directNormalizedPages.length,
    postId,
    postCollection,
    subcollectionPages,
    initialSelectedDocId,
    documentGroups,
    applyBlankSelection,
    applyDocFilterToState,
  ]);

  // Track viewport resize for responsive mobile/desktop switching
  useEffect(() => {
    if (!isOpen || typeof window === 'undefined') return;
    const onResize = () => {
      setIsCompactViewport(window.innerWidth < 860);
    };
    onResize();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [isOpen]);

  // Measure preview area width for auto-scaling A4 sheets cleanly
  useEffect(() => {
    if (!isOpen) return;
    const el = previewAreaRef.current;
    if (!el) return;
    const update = () => {
      const pad = window.innerWidth < 860 ? 16 : 48;
      setPreviewWidth(Math.max(240, el.clientWidth - pad));
    };
    update();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(update);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, [isOpen, showControlsPanel, isCompactViewport]);

  // Close on Escape
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  // Selected pages in order (respecting duplex side assignments when Duplex is ON)
  const selectedPages = useMemo(() => {
    if (!duplexEnabled) {
      return pages.filter((p) => selectedIds[p.id] === true);
    }
    return pages.filter((p) => {
      const side = pageSideMap[p.id] || 'front';
      if (side === 'skip') return false;
      if (duplexSideFilter === 'front_only') return side === 'front';
      if (duplexSideFilter === 'back_only') return side === 'back';
      return true;
    });
  }, [pages, selectedIds, duplexEnabled, pageSideMap, duplexSideFilter]);

  // Expanded flat lists respecting per-page copy count
  const expandedPages = useMemo(() => {
    const out: LessonPrintPage[] = [];
    selectedPages.forEach((p) => {
      const copies = Math.max(1, Math.min(60, copiesMap[p.id] || 1));
      for (let i = 0; i < copies; i++) {
        out.push(p);
      }
    });
    return out;
  }, [selectedPages, copiesMap]);

  const frontExpandedPages = useMemo(() => {
    const out: LessonPrintPage[] = [];
    pages.forEach((p) => {
      if ((pageSideMap[p.id] || 'front') !== 'front') return;
      const copies = Math.max(1, Math.min(60, copiesMap[p.id] || 1));
      for (let i = 0; i < copies; i++) out.push(p);
    });
    return out;
  }, [pages, pageSideMap, copiesMap]);

  const backExpandedPages = useMemo(() => {
    const out: LessonPrintPage[] = [];
    pages.forEach((p) => {
      if ((pageSideMap[p.id] || 'front') !== 'back') return;
      const copies = Math.max(1, Math.min(60, copiesMap[p.id] || 1));
      for (let i = 0; i < copies; i++) out.push(p);
    });
    return out;
  }, [pages, pageSideMap, copiesMap]);

  const tiledSheets = useMemo(() => {
    if (duplexEnabled) {
      return buildDuplexA4TiledSheets(
        frontExpandedPages,
        backExpandedPages,
        duplexFlipMode,
        duplexSideFilter
      );
    }
    return buildA4TiledSheets(expandedPages);
  }, [
    duplexEnabled,
    frontExpandedPages,
    backExpandedPages,
    duplexFlipMode,
    duplexSideFilter,
    expandedPages,
  ]);

  const safeSingleIdx = Math.min(Math.max(0, singleIndex), Math.max(0, selectedPages.length - 1));
  const currentSinglePage = selectedPages[safeSingleIdx] || null;

  const effectiveModalZoom = useMemo(() => {
    if (zoomOverride !== 'auto') return zoomOverride;
    if (layoutMode === 'a4_tiled') {
      const a4W = tiledSheets[0]?.spec?.a4WidthPx || 794;
      return Math.min(1, Math.max(0.26, previewWidth / a4W));
    }
    if (currentSinglePage) {
      const dims = getPageDimensions(currentSinglePage.template, currentSinglePage.orientation);
      return Math.min(1.15, Math.max(0.28, previewWidth / dims.widthPx));
    }
    return Math.min(1, Math.max(0.32, previewWidth / 794));
  }, [currentSinglePage, layoutMode, previewWidth, tiledSheets, zoomOverride]);

  usePinchAndWheelZoom({
    containerRef: previewAreaRef,
    effectiveZoom: effectiveModalZoom,
    setZoomMode: setZoomOverride,
    enabled: isOpen,
  });

  const setPageCopies = (pageId: string, nextCount: number) => {
    const clamped = Math.max(1, Math.min(60, nextCount));
    setCopiesMap((prev) => ({ ...prev, [pageId]: clamped }));
  };

  const handleFillOneA4ForPage = (page: LessonPrintPage) => {
    const spec = getA4TilingSpec(page.template, page.orientation);
    if (!duplexEnabled) {
      setSelectedIds((prev) => ({ ...prev, [page.id]: true }));
    } else if ((pageSideMap[page.id] || 'front') === 'skip') {
      setPageSideMap((prev) => ({ ...prev, [page.id]: 'front' }));
    }
    setPageCopies(page.id, spec.perSheet);
  };

  const handleSwapDuplexSides = () => {
    setPageSideMap((prev) => {
      const next: Record<string, DuplexSideChoice> = {};
      pages.forEach((p) => {
        const cur = prev[p.id] || 'front';
        next[p.id] = cur === 'front' ? 'back' : cur === 'back' ? 'front' : 'skip';
      });
      return next;
    });
  };

  const handleResetAllCopies = () => {
    const next: Record<string, number> = {};
    pages.forEach((p) => {
      next[p.id] = 1;
    });
    setCopiesMap(next);
  };

  const handleToggleAll = (checked: boolean) => {
    setActivePresetId(null);
    setActiveDocFilterId(checked ? 'all' : 'none');
    if (duplexEnabled) {
      if (checked) {
        setPageSideMap(buildSmartDefaultSideMap(pages));
      } else {
        const next: Record<string, DuplexSideChoice> = {};
        pages.forEach((p) => {
          next[p.id] = 'skip';
        });
        setPageSideMap(next);
      }
      return;
    }
    const next: Record<string, boolean> = {};
    pages.forEach((p) => {
      next[p.id] = checked;
    });
    setSelectedIds(next);
  };

  const handleToggleDocumentGroup = (docId: string, checked: boolean) => {
    setActivePresetId(null);
    const defaultSides = buildSmartDefaultSideMap(pages);
    if (duplexEnabled) {
      setPageSideMap((prev) => {
        const next = { ...prev };
        pages.forEach((p) => {
          if (p.id === docId || p.parentPageId === docId) {
            next[p.id] = checked ? defaultSides[p.id] || 'front' : 'skip';
          }
        });
        return next;
      });
      return;
    }
    setSelectedIds((prev) => {
      const next = { ...prev };
      pages.forEach((p) => {
        if (p.id === docId || p.parentPageId === docId) {
          next[p.id] = checked;
        }
      });
      return next;
    });
  };

  // Compute exact @page size rule for browser print dialog
  const printPageSizeCss = useMemo(() => {
    if (layoutMode === 'single_original' && currentSinglePage) {
      const dims = getPageDimensions(currentSinglePage.template, currentSinglePage.orientation);
      return `@page { size: ${dims.widthCm}cm ${dims.heightCm}cm; margin: 0; }`;
    }
    const firstSheet = tiledSheets[0];
    if (firstSheet && firstSheet.spec.a4Orientation === 'landscape') {
      return `@page { size: A4 landscape; margin: 0; }`;
    }
    return `@page { size: A4 portrait; margin: 0; }`;
  }, [layoutMode, currentSinglePage, tiledSheets]);

  const handlePrint = useCallback(() => {
    if (typeof window === 'undefined') return;
    document.body.classList.add('printing-receipt-a4');
    const cleanup = () => {
      document.body.classList.remove('printing-receipt-a4');
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    window.setTimeout(() => {
      window.print();
    }, 80);
  }, []);

  const getExportElements = useCallback(() => {
    return collectPrintSheetElements(sheetsContainerRef.current, '.receipt-a4-sheet');
  }, []);

  // IDs of original pages currently checked (works identically in normal & duplex modes)
  const checkedOriginalPageIds = useMemo(() => {
    return pages
      .filter((p) =>
        duplexEnabled ? (pageSideMap[p.id] || 'skip') !== 'skip' : selectedIds[p.id] === true
      )
      .map((p) => p.id);
  }, [pages, duplexEnabled, pageSideMap, selectedIds]);

  const handleToggleOriginalPageCheck = useCallback(
    (pageId: string, nextChecked: boolean) => {
      if (duplexEnabled) {
        setPageSideMap((prev) => ({
          ...prev,
          [pageId]: nextChecked ? (prev[pageId] === 'back' ? 'back' : 'front') : 'skip',
        }));
      } else {
        setSelectedIds((prev) => ({ ...prev, [pageId]: nextChecked }));
      }
    },
    [duplexEnabled]
  );

  const persistPresets = useCallback(
    async (nextList: LessonPrintPreset[]) => {
      const serialized = serializePrintPresetsForDb(nextList);
      setSavedPresets(serialized);
      if (typeof window !== 'undefined') {
        try {
          localStorage.setItem(presetStorageKey, JSON.stringify(serialized));
        } catch {
          // ignore localStorage quota errors
        }
      }
      setPresetSaveStatus('saving');
      try {
        if (onSavePresets) {
          await onSavePresets(serialized);
        } else if (postId && postCollection) {
          await savePostPrintPresetsOnly(postCollection, postId, serialized, pages);
        }
        setPresetSaveStatus('saved');
        window.setTimeout(() => setPresetSaveStatus('idle'), 2200);
      } catch (err) {
        console.error('Failed to save print presets:', err);
        setPresetSaveStatus('error');
        window.setTimeout(() => setPresetSaveStatus('idle'), 2800);
      }
    },
    [onSavePresets, postCollection, postId, presetStorageKey]
  );

  const handleSavePreset = useCallback(
    async (mode: 'new' | 'update') => {
      if (checkedOriginalPageIds.length === 0) return;
      const now = Date.now();
      const baseName =
        presetNameInput.trim() || `គំរូ Print ${savedPresets.length + 1}`;
      const cleanCopies: Record<string, number> = {};
      const cleanSides: Record<string, DuplexSideChoice> = {};
      pages.forEach((p) => {
        cleanCopies[p.id] = Math.max(1, Math.min(60, copiesMap[p.id] || 1));
        cleanSides[p.id] = pageSideMap[p.id] || 'front';
      });

      const targetId =
        mode === 'update' && activePresetId ? activePresetId : generatePrintPresetId();

      const nextPreset: LessonPrintPreset = stampPresetOwner(
        {
          id: targetId,
          name: baseName,
          selectedPageIds: checkedOriginalPageIds,
          copiesMap: cleanCopies,
          layoutMode,
          showCutLines,
          duplexEnabled,
          pageSideMap: cleanSides,
          duplexFlipMode,
          duplexSideFilter,
          ...(presetSetAsDefault ? { isDefault: true } : {}),
          updatedAt: now,
        },
        resolvedUser
      );

      const baseList = presetSetAsDefault
        ? savedPresets.map((pr) => {
            const copy = { ...pr };
            delete copy.isDefault;
            return copy;
          })
        : [...savedPresets];

      const existsIdx = baseList.findIndex((pr) => pr.id === targetId);
      const nextList =
        mode === 'update' && existsIdx >= 0
          ? baseList.map((pr, i) => (i === existsIdx ? nextPreset : pr))
          : [...baseList, nextPreset];

      setActivePresetId(targetId);
      setPresetNameInput(nextPreset.name);
      setShowPageCheckboxDropdown(false);
      await persistPresets(nextList);
    },
    [
      activePresetId,
      checkedOriginalPageIds,
      copiesMap,
      duplexEnabled,
      duplexFlipMode,
      duplexSideFilter,
      layoutMode,
      pageSideMap,
      pages,
      persistPresets,
      presetNameInput,
      presetSetAsDefault,
      savedPresets,
      showCutLines,
    ]
  );

  const handleToggleDefaultPreset = useCallback(
    async (presetId: string) => {
      const target = savedPresets.find((p) => p.id === presetId);
      if (!target) return;
      const willBeDefault = !target.isDefault;
      const nextList = savedPresets.map((pr) => {
        const copy = { ...pr };
        delete copy.isDefault;
        if (pr.id === presetId && willBeDefault) {
          copy.isDefault = true;
        }
        return copy;
      });
      if (activePresetId === presetId) {
        setPresetSetAsDefault(willBeDefault);
      }
      await persistPresets(nextList);
    },
    [activePresetId, persistPresets, savedPresets]
  );

  const handleDeletePreset = useCallback(
    async (presetId: string) => {
      if (!canRemovePreset) return;
      const nextList = savedPresets.filter((pr) => pr.id !== presetId);
      if (activePresetId === presetId) {
        setActivePresetId(null);
        setPresetNameInput('');
        setPresetSetAsDefault(false);
      }
      await persistPresets(nextList);
    },
    [activePresetId, canRemovePreset, persistPresets, savedPresets]
  );

  const handleQuickPrintPreset = useCallback(
    (preset: LessonPrintPreset) => {
      applyPresetToState(preset, pages);
      window.setTimeout(() => {
        handlePrint();
      }, 140);
    },
    [applyPresetToState, handlePrint, pages]
  );

  const fileNameBase = useMemo(() => {
    const cleanCode = (postCode || 'lesson').replace(/[^a-zA-Z0-9_-]/g, '');
    const activePreset = savedPresets.find((p) => p.id === activePresetId);
    const presetTag = activePreset ? `_${activePreset.name.slice(0, 24)}` : '';
    const suffix =
      layoutMode === 'single_original' && currentSinglePage
        ? `${currentSinglePage.template}_${safeSingleIdx + 1}`
        : `A4_${tiledSheets.length}p`;
    return `print_${cleanCode}${presetTag}_${suffix}`;
  }, [postCode, savedPresets, activePresetId, layoutMode, currentSinglePage, safeSingleIdx, tiledSheets.length]);

  if (!mounted || !isOpen) return null;

  const hasPrintableOutput =
    layoutMode === 'a4_tiled' ? tiledSheets.length > 0 : Boolean(currentSinglePage);

  const modalContent = (
    <div
      id="payment-print-portal-root"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 10050,
        background: '#0f172a',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
      }}
    >
      <style
        dangerouslySetInnerHTML={{
          __html: `
            ${PRINT_DOC_CONTENT_CSS}
            ${printPageSizeCss}
          `,
        }}
      />

      {/* TOP TOOLBAR (.no-print) */}
      <div
        className="no-print"
        style={{
          background: '#1e293b',
          borderBottom: '1px solid rgba(148, 163, 184, 0.25)',
          padding: isCompactViewport ? '0.5rem 0.65rem' : '0.65rem 1rem',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: isCompactViewport ? '0.45rem' : '0.65rem',
          color: '#f8fafc',
          flexShrink: 0,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', minWidth: 0, flex: isCompactViewport ? '1 1 180px' : '0 1 auto' }}>
          <div
            style={{
              width: isCompactViewport ? '30px' : '34px',
              height: isCompactViewport ? '30px' : '34px',
              borderRadius: '9px',
              background: 'rgba(99, 102, 241, 0.2)',
              color: '#a5b4fc',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <AppIcon name="printer" size={isCompactViewport ? 16 : 18} />
          </div>
          <div style={{ minWidth: 0 }}>
            <div
              style={{
                fontWeight: 800,
                fontSize: isCompactViewport ? '0.86rem' : '0.96rem',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                maxWidth: isCompactViewport ? '190px' : '340px',
              }}
            >
              {postTitle || 'ឯកសារសម្រាប់ Print'}
            </div>
            <div style={{ fontSize: '0.72rem', color: '#94a3b8', display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
              {postCode && <span>#{postCode}</span>}
              <span>
                {layoutMode === 'a4_tiled'
                  ? `${tiledSheets.length} A4 (${expandedPages.length} ផ្ទាំង)`
                  : `ទំហំដើម (${selectedPages.length} ផ្ទាំង)`}
              </span>
            </div>
          </div>
        </div>

        {/* Action Buttons */}
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.38rem' }}>
          {/* DROPDOWN CHECKLIST OF ORIGINAL PAGES */}
          <button
            ref={checklistBtnRef}
            type="button"
            onClick={() => {
              setShowPageCheckboxDropdown((v) => {
                const next = !v;
                if (next && !presetNameInput.trim()) {
                  setPresetNameInput(`ឯកសារ Print ${savedPresets.length + 1}`);
                }
                return next;
              });
            }}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.32rem',
              padding: '0.38rem 0.65rem',
              borderRadius: '8px',
              borderWidth: '1px',
              borderStyle: 'solid',
              borderColor: showPageCheckboxDropdown ? '#818cf8' : 'rgba(148, 163, 184, 0.4)',
              background: showPageCheckboxDropdown ? 'rgba(99, 102, 241, 0.3)' : '#0f172a',
              color: '#f8fafc',
              fontSize: '0.78rem',
              fontWeight: 700,
              cursor: 'pointer',
              whiteSpace: 'nowrap',
            }}
            title="ជ្រើសទំព័រដើមពី Dropdown Checklist ដើម្បី Save ទុកឯកសារ Print"
          >
            <AppIcon name="clipboard-check" size={14} style={{ color: '#a5b4fc' }} />
            <span>ទំព័រដើម ({checkedOriginalPageIds.length}/{pages.length})</span>
            <AppIcon
              name="chevron-down"
              size={13}
              style={{
                transform: showPageCheckboxDropdown ? 'rotate(180deg)' : 'none',
                transition: 'transform 0.15s',
                color: '#94a3b8',
              }}
            />
          </button>

          {/* DIRECT SAVE PRINT DOCUMENT BUTTON */}
          <button
            ref={saveBtnRef}
            type="button"
            disabled={pages.length === 0 || presetSaveStatus === 'saving'}
            onClick={() => {
              if (!presetNameInput.trim()) {
                setPresetNameInput(`ឯកសារ Print ${savedPresets.length + 1}`);
              }
              setShowPageCheckboxDropdown(true);
              window.setTimeout(() => {
                presetNameInputRef.current?.focus();
                presetNameInputRef.current?.select();
              }, 60);
            }}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.32rem',
              padding: '0.38rem 0.7rem',
              borderRadius: '8px',
              border: 'none',
              background:
                presetSaveStatus === 'saved'
                  ? '#10b981'
                  : presetSaveStatus === 'error'
                  ? '#ef4444'
                  : 'linear-gradient(135deg, #059669, #047857)',
              color: '#ffffff',
              fontSize: '0.78rem',
              fontWeight: 700,
              cursor: pages.length === 0 ? 'not-allowed' : 'pointer',
              whiteSpace: 'nowrap',
            }}
            title="Save ទុកឯកសារ Print ដែលបានជ្រើសពីទំព័រដើម ដើម្បីចូលមកព្រីនភ្លាមលើកក្រោយ"
          >
            <AppIcon name={presetSaveStatus === 'saved' ? 'check' : 'plus'} size={14} />
            <span>
              {presetSaveStatus === 'saving'
                ? 'កំពុង Save...'
                : presetSaveStatus === 'saved'
                ? 'បាន Save ទុក!'
                : 'Save ឯកសារ Print'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setShowControlsPanel((v) => !v)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.32rem',
              padding: '0.38rem 0.65rem',
              borderRadius: '8px',
              border: showControlsPanel
                ? '1px solid #818cf8'
                : '1px solid rgba(148, 163, 184, 0.35)',
              background: showControlsPanel ? 'rgba(99, 102, 241, 0.25)' : 'rgba(255,255,255,0.06)',
              color: '#f8fafc',
              fontSize: '0.78rem',
              fontWeight: 700,
              cursor: 'pointer',
              whiteSpace: 'nowrap',
            }}
            title="បង្ហាញ ឬលាក់ជម្រើសតម្រៀប A4 និង Print ត្រឡប់ ២ មុខ"
          >
            <AppIcon name="sliders" size={14} />
            <span>{showControlsPanel ? 'លាក់ជម្រើស' : 'ជម្រើស'}</span>
          </button>

          <PrintExportControls
            getExportElements={getExportElements}
            fileNameBase={fileNameBase}
            disabled={!hasPrintableOutput}
            variant="dark"
          />

          <button
            type="button"
            disabled={!hasPrintableOutput}
            onClick={handlePrint}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.35rem',
              padding: isCompactViewport ? '0.38rem 0.7rem' : '0.42rem 0.9rem',
              borderRadius: '8px',
              border: 'none',
              background: hasPrintableOutput ? '#4f46e5' : '#475569',
              color: '#ffffff',
              fontSize: '0.8rem',
              fontWeight: 700,
              cursor: hasPrintableOutput ? 'pointer' : 'not-allowed',
            }}
          >
            <AppIcon name="printer" size={15} />
            <span>ព្រីន</span>
          </button>

          {onEditPrintPages && (
            <button
              type="button"
              onClick={onEditPrintPages}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.3rem',
                padding: '0.38rem 0.65rem',
                borderRadius: '8px',
                border: '1px solid rgba(148, 163, 184, 0.35)',
                background: 'rgba(255,255,255,0.06)',
                color: '#e2e8f0',
                fontSize: '0.78rem',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              <AppIcon name="edit" size={14} />
              <span>{editPrintPagesLabel || 'កែប្រែ'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: '32px',
              height: '32px',
              borderRadius: '8px',
              border: '1px solid rgba(148, 163, 184, 0.35)',
              background: 'rgba(255,255,255,0.06)',
              color: '#f8fafc',
              cursor: 'pointer',
            }}
            title="បិទ"
          >
            <AppIcon name="x" size={16} />
          </button>
        </div>
      </div>

      {/* SAVED PRINT DOCUMENTS BAR (.no-print — Always visible on Mobile & Desktop for 1-click Print) */}
      <div
        className="no-print"
        style={{
          background: '#0f172a',
          borderBottom: '1px solid rgba(148, 163, 184, 0.2)',
          padding: isCompactViewport ? '0.42rem 0.65rem' : '0.45rem 1rem',
          display: 'flex',
          alignItems: 'center',
          gap: '0.42rem',
          overflowX: 'auto',
          flexShrink: 0,
        }}
      >
        <span
          style={{
            fontSize: '0.73rem',
            fontWeight: 700,
            color: '#94a3b8',
            whiteSpace: 'nowrap',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.28rem',
            flexShrink: 0,
          }}
        >
          <AppIcon name="layers" size={13} style={{ color: '#818cf8' }} />
          <span>ឯកសារ Print ({savedPresets.length}):</span>
        </span>

        {/* All original pages reset pill */}
        <button
          type="button"
          onClick={() => applyDefaultAllPages(pages)}
          style={{
            padding: '0.26rem 0.58rem',
            borderRadius: '999px',
            borderWidth: '1px',
            borderStyle: 'solid',
            borderColor: !activePresetId ? '#818cf8' : 'rgba(148, 163, 184, 0.28)',
            background: !activePresetId ? 'rgba(99, 102, 241, 0.28)' : 'rgba(255,255,255,0.05)',
            color: !activePresetId ? '#ffffff' : '#cbd5e1',
            fontSize: '0.73rem',
            fontWeight: 700,
            cursor: 'pointer',
            whiteSpace: 'nowrap',
            flexShrink: 0,
          }}
        >
          ទំព័រដើមទាំងអស់ ({pages.length})
        </button>

        {/* Saved Print Document Tabs */}
        {savedPresets.map((pr) => {
          const isActive = activePresetId === pr.id;
          const totalCopies = pr.selectedPageIds.reduce(
            (sum, id) => sum + (pr.copiesMap[id] || 1),
            0
          );
          return (
            <div
              key={pr.id}
              onClick={() => applyPresetToState(pr, pages)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.32rem',
                padding: '0.2rem 0.32rem 0.2rem 0.55rem',
                borderRadius: '999px',
                borderWidth: '1px',
                borderStyle: 'solid',
                borderColor: isActive ? '#34d399' : 'rgba(148, 163, 184, 0.28)',
                background: isActive ? 'rgba(16, 185, 129, 0.22)' : 'rgba(30, 41, 59, 0.9)',
                color: '#f8fafc',
                cursor: 'pointer',
                whiteSpace: 'nowrap',
                flexShrink: 0,
              }}
              title={`${pr.name} — ${pr.selectedPageIds.length} ទំព័រ (×${totalCopies})`}
            >
              {pr.isDefault && (
                <AppIcon name="star" size={11} style={{ color: '#fbbf24' }} />
              )}
              <span style={{ fontSize: '0.73rem', fontWeight: 700, maxWidth: '150px', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {pr.name}
              </span>
              <span
                style={{
                  fontSize: '0.65rem',
                  fontWeight: 700,
                  padding: '0.06rem 0.32rem',
                  borderRadius: '999px',
                  background: 'rgba(15, 23, 42, 0.65)',
                  color: '#cbd5e1',
                }}
              >
                {pr.selectedPageIds.length}ទំ·×{totalCopies}{pr.duplexEnabled ? '·2មុខ' : ''}
              </span>
              <div
                style={{ display: 'inline-flex', alignItems: 'center', gap: '0.16rem' }}
                onClick={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  onClick={() => handleQuickPrintPreset(pr)}
                  style={{
                    width: '22px',
                    height: '22px',
                    borderRadius: '999px',
                    border: 'none',
                    background: '#4f46e5',
                    color: '#ffffff',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                  }}
                  title="ព្រីនឯកសារនេះភ្លាម"
                >
                  <AppIcon name="printer" size={11} />
                </button>
                <button
                  type="button"
                  onClick={() => handleToggleDefaultPreset(pr.id)}
                  style={{
                    width: '22px',
                    height: '22px',
                    borderRadius: '999px',
                    border: 'none',
                    background: pr.isDefault ? 'rgba(251, 191, 36, 0.2)' : 'transparent',
                    color: pr.isDefault ? '#fbbf24' : '#94a3b8',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                  }}
                  title={pr.isDefault ? 'ដកចេញពីលំនាំដើម' : 'កំណត់ជាលំនាំដើម (ចូលមកផ្ទុកភ្លាម)'}
                >
                  <AppIcon name="star" size={11} />
                </button>
                {canRemovePreset && (
                <button
                  type="button"
                  onClick={() => handleDeletePreset(pr.id)}
                  style={{
                    width: '22px',
                    height: '22px',
                    borderRadius: '999px',
                    border: 'none',
                    background: 'transparent',
                    color: '#f87171',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                  }}
                  title="លុបឯកសារ Print នេះ"
                >
                  <AppIcon name="x" size={11} />
                </button>
                )}
              </div>
            </div>
          );
        })}

        {savedPresets.length === 0 && (
          <button
            type="button"
            onClick={() => {
              if (!presetNameInput.trim()) {
                setPresetNameInput('ឯកសារ Print 1');
              }
              setShowPageCheckboxDropdown(true);
              window.setTimeout(() => presetNameInputRef.current?.focus(), 60);
            }}
            style={{
              padding: '0.24rem 0.55rem',
              borderRadius: '999px',
              borderWidth: '1px',
              borderStyle: 'dashed',
              borderColor: 'rgba(52, 211, 153, 0.6)',
              background: 'rgba(16, 185, 129, 0.12)',
              color: '#6ee7b7',
              fontSize: '0.72rem',
              fontWeight: 700,
              cursor: 'pointer',
              whiteSpace: 'nowrap',
              flexShrink: 0,
            }}
          >
            + ជ្រើសទំព័រដើមពី Checklist ហើយ Save ទុកឯកសារ Print
          </button>
        )}
      </div>

      {/* FLOATING VIEWPORT-SAFE DROPDOWN CHECKLIST + SAVE PRINT DOCUMENT POPOVER (.no-print) */}
      {showPageCheckboxDropdown && checklistPopoverPos && (
        <div
          ref={checklistPopoverRef}
          className="no-print"
          style={{
            position: 'fixed',
            top: `${checklistPopoverPos.top}px`,
            left: `${checklistPopoverPos.left}px`,
            width: `${checklistPopoverPos.width}px`,
            maxHeight: `${checklistPopoverPos.maxHeight}px`,
            zIndex: 10090,
            background: '#0f172a',
            borderWidth: '1.5px',
            borderStyle: 'solid',
            borderColor: '#6366f1',
            borderRadius: '12px',
            boxShadow: '0 20px 48px rgba(0, 0, 0, 0.62)',
            color: '#f8fafc',
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
          }}
        >
          {/* Checklist Header */}
          <div
            style={{
              padding: '0.6rem 0.75rem',
              background: '#1e293b',
              borderBottom: '1px solid rgba(148, 163, 184, 0.22)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '0.4rem',
              flexShrink: 0,
            }}
          >
            <div style={{ fontSize: '0.78rem', fontWeight: 800, color: '#f8fafc', display: 'inline-flex', alignItems: 'center', gap: '0.32rem' }}>
              <AppIcon name="clipboard-check" size={14} style={{ color: '#a5b4fc' }} />
              <span>ជ្រើសទំព័រដើម ({checkedOriginalPageIds.length}/{pages.length})</span>
            </div>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
              <button
                type="button"
                onClick={() => handleToggleAll(true)}
                style={{ background: 'transparent', border: 'none', color: '#818cf8', fontSize: '0.72rem', fontWeight: 700, cursor: 'pointer', padding: 0 }}
              >
                ជ្រើសទាំងអស់
              </button>
              <button
                type="button"
                onClick={() => handleToggleAll(false)}
                style={{ background: 'transparent', border: 'none', color: '#94a3b8', fontSize: '0.72rem', fontWeight: 600, cursor: 'pointer', padding: 0 }}
              >
                ដកទាំងអស់
              </button>
              <button
                type="button"
                onClick={() => setShowPageCheckboxDropdown(false)}
                style={{ background: 'transparent', border: 'none', color: '#94a3b8', cursor: 'pointer', display: 'inline-flex', padding: '2px' }}
                title="បិទ"
              >
                <AppIcon name="x" size={14} />
              </button>
            </div>
          </div>

          {/* Document Folder Filter Pills (select 1 isolated Print Document quickly) */}
          {documentGroups.length > 1 && (
            <div
              style={{
                padding: '0.42rem 0.6rem',
                borderBottom: '1px solid rgba(148, 163, 184, 0.18)',
                background: 'rgba(15, 23, 42, 0.72)',
                display: 'flex',
                flexWrap: 'wrap',
                gap: '0.3rem',
                flexShrink: 0,
              }}
            >
              <button
                type="button"
                onClick={() => applyDocFilterToState('all', pages)}
                style={{
                  padding: '0.18rem 0.48rem',
                  borderRadius: '999px',
                  border: activeDocFilterId === 'all' ? '1px solid #818cf8' : '1px solid rgba(148,163,184,0.3)',
                  background: activeDocFilterId === 'all' ? '#4f46e5' : 'rgba(255,255,255,0.06)',
                  color: '#ffffff',
                  fontSize: '0.68rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                ទាំងអស់ ({documentGroups.length})
              </button>
              {documentGroups.map((grp, dIdx) => {
                const isSelectedDoc = activeDocFilterId === grp.docId;
                return (
                  <button
                    key={grp.docId}
                    type="button"
                    onClick={() => applyDocFilterToState(grp.docId, pages)}
                    style={{
                      padding: '0.18rem 0.48rem',
                      borderRadius: '999px',
                      border: isSelectedDoc ? '1px solid #38bdf8' : '1px solid rgba(148,163,184,0.3)',
                      background: isSelectedDoc ? '#0284c7' : 'rgba(255,255,255,0.06)',
                      color: '#ffffff',
                      fontSize: '0.68rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                      maxWidth: '170px',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                    title={`${grp.title} (${grp.pageCount} ទំព័រ)`}
                  >
                    {dIdx + 1}. {grp.title} ({grp.pageCount})
                  </button>
                );
              })}
            </div>
          )}

          {/* Scrollable Original Pages Checklist */}
          <div
            style={{
              flex: 1,
              minHeight: 0,
              overflowY: 'auto',
              padding: '0.5rem 0.6rem',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.32rem',
            }}
          >
            {pages.map((pg, idx) => {
              const isChecked = checkedOriginalPageIds.includes(pg.id);
              const meta = PRINT_TEMPLATE_MAP[pg.template] || PRINT_TEMPLATE_MAP.a4;
              const isNested = Boolean(pg.parentPageId);
              const copies = copiesMap[pg.id] || 1;
              const sideChoice = pageSideMap[pg.id] || 'front';

              return (
                <div
                  key={pg.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.45rem',
                    padding: '0.38rem 0.48rem',
                    paddingLeft: isNested ? '1.25rem' : '0.48rem',
                    borderRadius: '8px',
                    borderWidth: '1px',
                    borderStyle: 'solid',
                    borderColor: isChecked
                      ? 'rgba(129, 140, 248, 0.45)'
                      : 'rgba(148, 163, 184, 0.16)',
                    background: isChecked
                      ? 'rgba(99, 102, 241, 0.18)'
                      : 'rgba(255, 255, 255, 0.03)',
                  }}
                >
                  <label
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.45rem',
                      flex: 1,
                      minWidth: 0,
                      cursor: 'pointer',
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={(e) => handleToggleOriginalPageCheck(pg.id, e.target.checked)}
                      style={{ cursor: 'pointer', flexShrink: 0, width: '15px', height: '15px' }}
                    />
                    <span
                      style={{
                        flex: 1,
                        fontSize: '0.76rem',
                        fontWeight: isChecked ? 700 : 500,
                        color: isChecked ? '#f8fafc' : '#94a3b8',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                      title={pg.title}
                    >
                      {isNested ? '↳ ' : `${idx + 1}. `}{pg.title}
                    </span>
                  </label>

                  <span
                    style={{
                      fontSize: '0.64rem',
                      fontWeight: 700,
                      padding: '0.1rem 0.34rem',
                      borderRadius: '4px',
                      background: 'rgba(148, 163, 184, 0.2)',
                      color: '#cbd5e1',
                      whiteSpace: 'nowrap',
                      flexShrink: 0,
                    }}
                  >
                    {meta.shortLabel}
                  </span>

                  {isChecked && duplexEnabled && (
                    <button
                      type="button"
                      onClick={() =>
                        setPageSideMap((prev) => ({
                          ...prev,
                          [pg.id]: sideChoice === 'back' ? 'front' : 'back',
                        }))
                      }
                      style={{
                        padding: '0.12rem 0.34rem',
                        borderRadius: '4px',
                        border: 'none',
                        background: sideChoice === 'back' ? '#d97706' : '#4f46e5',
                        color: '#ffffff',
                        fontSize: '0.64rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                        flexShrink: 0,
                      }}
                      title="ចុចប្តូរខាងមុខ / ខាងក្រោយ"
                    >
                      {sideChoice === 'back' ? 'ក្រោយ' : 'មុខ'}
                    </button>
                  )}

                  {isChecked && layoutMode === 'a4_tiled' && (
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '2px', flexShrink: 0 }}>
                      <button
                        type="button"
                        onClick={() => setPageCopies(pg.id, copies - 1)}
                        style={{
                          width: '20px',
                          height: '20px',
                          borderRadius: '4px',
                          borderWidth: '1px',
                          borderStyle: 'solid',
                          borderColor: 'rgba(148,163,184,0.35)',
                          background: '#1e293b',
                          color: '#f8fafc',
                          fontSize: '0.75rem',
                          fontWeight: 700,
                          cursor: 'pointer',
                          padding: 0,
                        }}
                      >
                        −
                      </button>
                      <span style={{ fontSize: '0.7rem', fontWeight: 800, minWidth: '22px', textAlign: 'center', color: '#e2e8f0' }}>
                        ×{copies}
                      </span>
                      <button
                        type="button"
                        onClick={() => setPageCopies(pg.id, copies + 1)}
                        style={{
                          width: '20px',
                          height: '20px',
                          borderRadius: '4px',
                          borderWidth: '1px',
                          borderStyle: 'solid',
                          borderColor: 'rgba(148,163,184,0.35)',
                          background: '#1e293b',
                          color: '#f8fafc',
                          fontSize: '0.75rem',
                          fontWeight: 700,
                          cursor: 'pointer',
                          padding: 0,
                        }}
                      >
                        +
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* INTEGRATED SAVE PRINT DOCUMENT FOOTER INSIDE THE DROPDOWN CHECKLIST */}
          <div
            style={{
              padding: '0.65rem 0.75rem',
              background: '#1e293b',
              borderTop: '1px solid rgba(148, 163, 184, 0.25)',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.45rem',
              flexShrink: 0,
            }}
          >
            <div style={{ fontSize: '0.73rem', fontWeight: 700, color: '#a5b4fc' }}>
              Save ទុកឯកសារ Print ពីទំព័រដែលបានធីកខាងលើ៖
            </div>
            <input
              ref={presetNameInputRef}
              type="text"
              value={presetNameInput}
              onChange={(e) => setPresetNameInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && checkedOriginalPageIds.length > 0 && presetSaveStatus !== 'saving') {
                  e.preventDefault();
                  handleSavePreset('new');
                }
              }}
              placeholder={`ឈ្មោះឯកសារ Print (ឧ. ឯកសារ Print ${savedPresets.length + 1})...`}
              style={{
                width: '100%',
                padding: '0.42rem 0.55rem',
                borderRadius: '7px',
                borderWidth: '1px',
                borderStyle: 'solid',
                borderColor: 'rgba(148, 163, 184, 0.4)',
                background: '#0f172a',
                color: '#f8fafc',
                fontSize: '0.76rem',
                fontWeight: 600,
              }}
            />
            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.4rem',
                fontSize: '0.72rem',
                color: '#cbd5e1',
                cursor: 'pointer',
              }}
            >
              <input
                type="checkbox"
                checked={presetSetAsDefault}
                onChange={(e) => setPresetSetAsDefault(e.target.checked)}
              />
              <span>កំណត់ជាលំនាំដើម (ចូលទំព័រ Print ភ្លាមផ្ទុកឯកសារនេះ)</span>
            </label>
            <div style={{ display: 'flex', gap: '0.38rem' }}>
              <button
                type="button"
                disabled={checkedOriginalPageIds.length === 0 || presetSaveStatus === 'saving'}
                onClick={() => handleSavePreset('new')}
                style={{
                  flex: 1,
                  padding: '0.44rem 0.65rem',
                  borderRadius: '7px',
                  border: 'none',
                  background:
                    checkedOriginalPageIds.length === 0
                      ? '#475569'
                      : 'linear-gradient(135deg, #059669, #047857)',
                  color: '#ffffff',
                  fontSize: '0.76rem',
                  fontWeight: 800,
                  cursor: checkedOriginalPageIds.length === 0 ? 'not-allowed' : 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '0.32rem',
                }}
              >
                <AppIcon name="check" size={14} />
                <span>
                  {presetSaveStatus === 'saving'
                    ? 'កំពុង Save...'
                    : 'Save ទុកឯកសារ Print'}
                </span>
              </button>
              {activePresetId && (
                <button
                  type="button"
                  disabled={checkedOriginalPageIds.length === 0 || presetSaveStatus === 'saving'}
                  onClick={() => handleSavePreset('update')}
                  style={{
                    padding: '0.44rem 0.6rem',
                    borderRadius: '7px',
                    borderWidth: '1px',
                    borderStyle: 'solid',
                    borderColor: '#818cf8',
                    background: 'rgba(99, 102, 241, 0.22)',
                    color: '#e0e7ff',
                    fontSize: '0.74rem',
                    fontWeight: 700,
                    cursor: checkedOriginalPageIds.length === 0 ? 'not-allowed' : 'pointer',
                    whiteSpace: 'nowrap',
                  }}
                  title="រក្សាទុកជំនួសឯកសារ Print ដែលកំពុងបើក"
                >
                  កែជំនួស
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MAIN CONTENT: Responsive Collapsible Sidebar/Drawer (.no-print) + Printable Sheets Area */}
      <div
        style={{
          display: 'flex',
          flexDirection: isCompactViewport ? 'column' : 'row',
          flex: 1,
          minHeight: 0,
          overflow: 'hidden',
        }}
      >
        {/* CONTROL SIDEBAR / MOBILE TOP DRAWER (.no-print) */}
        {showControlsPanel && (
        <aside
          className="no-print"
          style={{
            width: isCompactViewport ? '100%' : '305px',
            maxHeight: isCompactViewport ? '46vh' : 'none',
            flexShrink: 0,
            background: '#111827',
            borderRight: isCompactViewport ? 'none' : '1px solid rgba(148, 163, 184, 0.2)',
            borderBottom: isCompactViewport ? '1px solid rgba(148, 163, 184, 0.25)' : 'none',
            color: '#e2e8f0',
            display: 'flex',
            flexDirection: 'column',
            overflowY: 'auto',
            padding: isCompactViewport ? '0.7rem' : '0.85rem',
            gap: '0.75rem',
          }}
        >
          {/* Layout Mode Selector */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
            <div style={{ fontSize: '0.76rem', fontWeight: 700, color: '#94a3b8' }}>
              របៀបបង្ហាញ & ព្រីន
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.35rem' }}>
              <button
                type="button"
                onClick={() => setLayoutMode('a4_tiled')}
                style={{
                  padding: '0.45rem 0.5rem',
                  borderRadius: '8px',
                  border: layoutMode === 'a4_tiled' ? '1.5px solid #818cf8' : '1px solid rgba(148, 163, 184, 0.25)',
                  background: layoutMode === 'a4_tiled' ? 'rgba(99, 102, 241, 0.22)' : 'rgba(255,255,255,0.04)',
                  color: '#f8fafc',
                  fontSize: '0.76rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                តម្រៀបលើ A4
              </button>
              <button
                type="button"
                onClick={() => setLayoutMode('single_original')}
                style={{
                  padding: '0.45rem 0.5rem',
                  borderRadius: '8px',
                  border: layoutMode === 'single_original' ? '1.5px solid #818cf8' : '1px solid rgba(148, 163, 184, 0.25)',
                  background: layoutMode === 'single_original' ? 'rgba(99, 102, 241, 0.22)' : 'rgba(255,255,255,0.04)',
                  color: '#f8fafc',
                  fontSize: '0.76rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                ម្ដង 1 ផ្ទាំង (ដើម)
              </button>
            </div>
          </div>

          {/* Duplex / Print ត្រឡប់ (2 មុខ) Controls */}
          <div
            style={{
              padding: '0.6rem 0.7rem',
              borderRadius: '10px',
              background: duplexEnabled ? 'rgba(99, 102, 241, 0.14)' : 'rgba(255,255,255,0.04)',
              borderTop: duplexEnabled ? '1px solid rgba(129, 140, 248, 0.5)' : '1px solid rgba(148, 163, 184, 0.16)',
              borderRight: duplexEnabled ? '1px solid rgba(129, 140, 248, 0.5)' : '1px solid rgba(148, 163, 184, 0.16)',
              borderBottom: duplexEnabled ? '1px solid rgba(129, 140, 248, 0.5)' : '1px solid rgba(148, 163, 184, 0.16)',
              borderLeft: duplexEnabled ? '1px solid rgba(129, 140, 248, 0.5)' : '1px solid rgba(148, 163, 184, 0.16)',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.5rem',
              fontSize: '0.76rem',
            }}
          >
            <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer', fontWeight: 700, color: '#f8fafc' }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
                <input
                  type="checkbox"
                  checked={duplexEnabled}
                  onChange={(e) => setDuplexEnabled(e.target.checked)}
                />
                <span>Print ត្រឡប់ ២ មុខ (Front / Back)</span>
              </span>
              {duplexEnabled && (
                <button
                  type="button"
                  onClick={handleSwapDuplexSides}
                  style={{
                    padding: '0.16rem 0.42rem',
                    borderRadius: '5px',
                    border: '1px solid rgba(148, 163, 184, 0.35)',
                    background: '#1e293b',
                    color: '#cbd5e1',
                    fontSize: '0.68rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                  title="ប្តូរត្រឡប់ខាងមុខ និងខាងក្រោយទាំងអស់"
                >
                  ប្តូរមុខ↔ក្រោយ
                </button>
              )}
            </label>

            {duplexEnabled && (
              <>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                  <span style={{ fontSize: '0.7rem', color: '#94a3b8' }}>ជ្រើសខាងត្រូវព្រីន៖</span>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.25rem' }}>
                    {(
                      [
                        { id: 'both', label: 'ទាំង ២ មុខ' },
                        { id: 'front_only', label: 'តែខាងមុខ' },
                        { id: 'back_only', label: 'តែខាងក្រោយ' },
                      ] as { id: DuplexPrintFilter; label: string }[]
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setDuplexSideFilter(opt.id)}
                        style={{
                          padding: '0.3rem 0.25rem',
                          borderRadius: '6px',
                          border:
                            duplexSideFilter === opt.id
                              ? '1.5px solid #818cf8'
                              : '1px solid rgba(148, 163, 184, 0.25)',
                          background:
                            duplexSideFilter === opt.id
                              ? 'rgba(99, 102, 241, 0.32)'
                              : '#1e293b',
                          color: '#f8fafc',
                          fontSize: '0.69rem',
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {layoutMode === 'a4_tiled' && (
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.4rem' }}>
                    <span style={{ fontSize: '0.7rem', color: '#94a3b8' }}>របៀបត្រឡប់:</span>
                    <select
                      aria-label="របៀបត្រឡប់ក្រដាស"
                      value={duplexFlipMode}
                      onChange={(e) => setDuplexFlipMode(e.target.value as DuplexFlipMode)}
                      style={{
                        flex: 1,
                        background: '#1e293b',
                        color: '#f8fafc',
                        border: '1px solid rgba(148, 163, 184, 0.3)',
                        borderRadius: '6px',
                        padding: '0.22rem 0.35rem',
                        fontSize: '0.7rem',
                      }}
                    >
                      <option value="long_edge">ជ្រុងវែង (ឆ្លុះឆ្វេង↔ស្តាំ)</option>
                      <option value="short_edge">ជ្រុងខ្លី (ឆ្លុះលើ↔ក្រោម)</option>
                      <option value="none">មិនឆ្លុះ (លំដាប់ដើម)</option>
                    </select>
                  </div>
                )}

                <div style={{ fontSize: '0.68rem', color: '#cbd5e1', lineHeight: 1.4 }}>
                  ជ្រើសខាងក្រោមថាទំព័រណាដាក់ <strong>ខាងមុខ</strong> និងទំព័រណាដាក់ <strong>ខាងក្រោយ</strong>។
                </div>
              </>
            )}
          </div>

          {/* Cut Lines & Zoom */}
          <div
            style={{
              padding: '0.6rem 0.7rem',
              borderRadius: '10px',
              background: 'rgba(255,255,255,0.04)',
              border: '1px solid rgba(148, 163, 184, 0.16)',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.5rem',
              fontSize: '0.78rem',
            }}
          >
            {layoutMode === 'a4_tiled' && (
              <label style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={showCutLines}
                  onChange={(e) => setShowCutLines(e.target.checked)}
                />
                <span>បង្ហាញបន្ទាត់កាត់ (Cut Lines)</span>
              </label>
            )}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.4rem', flexWrap: 'wrap' }}>
              <span style={{ color: '#94a3b8' }}>ទំហំមើល (Zoom):</span>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                <button
                  type="button"
                  onClick={() => setZoomOverride(stepPrintZoom(effectiveModalZoom, -1))}
                  disabled={effectiveModalZoom <= PRINT_ZOOM_MIN + 0.01}
                  style={{
                    background: '#1e293b',
                    color: '#f8fafc',
                    border: '1px solid rgba(148, 163, 184, 0.3)',
                    borderRadius: '6px',
                    height: '26px',
                    width: '26px',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                    opacity: effectiveModalZoom <= PRINT_ZOOM_MIN + 0.01 ? 0.4 : 1,
                  }}
                  title="បង្រួម"
                >
                  <AppIcon name="zoom-out" size={12} />
                </button>
                <select
                  value={zoomOverride === 'auto' ? 'auto' : String(zoomOverride)}
                  onChange={(e) => setZoomOverride(e.target.value === 'auto' ? 'auto' : Number(e.target.value))}
                  style={{
                    background: '#1e293b',
                    color: '#f8fafc',
                    border: '1px solid rgba(148, 163, 184, 0.3)',
                    borderRadius: '6px',
                    padding: '0.2rem 0.45rem',
                    fontSize: '0.75rem',
                  }}
                >
                  <option value="auto">សមល្មម ({Math.round(effectiveModalZoom * 100)}%)</option>
                  {typeof zoomOverride === 'number' && !PRINT_ZOOM_PRESETS.includes(zoomOverride) ? (
                    <option value={String(zoomOverride)}>{Math.round(zoomOverride * 100)}%</option>
                  ) : null}
                  {PRINT_ZOOM_PRESETS.map((z) => (
                    <option key={z} value={String(z)}>
                      {Math.round(z * 100)}%
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => setZoomOverride(stepPrintZoom(effectiveModalZoom, 1))}
                  disabled={effectiveModalZoom >= PRINT_ZOOM_MAX - 0.01}
                  style={{
                    background: '#1e293b',
                    color: '#f8fafc',
                    border: '1px solid rgba(148, 163, 184, 0.3)',
                    borderRadius: '6px',
                    height: '26px',
                    width: '26px',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                    opacity: effectiveModalZoom >= PRINT_ZOOM_MAX - 0.01 ? 0.4 : 1,
                  }}
                  title="ពង្រីក (រហូតដល់ 250%)"
                >
                  <AppIcon name="zoom-in" size={12} />
                </button>
              </div>
            </div>
          </div>

          {/* Saved Print Documents Checklist & Per-Page Copies */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', flex: 1 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.3rem', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '0.78rem', fontWeight: 800, color: '#f8fafc' }}>
                📁 ឯកសារដែលបានបង្កើត ({documentGroups.length})
              </span>
              <div style={{ display: 'flex', gap: '0.35rem' }}>
                <button
                  type="button"
                  onClick={() => handleToggleAll(true)}
                  style={{ background: 'transparent', border: 'none', color: '#818cf8', fontSize: '0.7rem', fontWeight: 700, cursor: 'pointer', padding: 0 }}
                >
                  គ្រីសទាំងអស់
                </button>
                <button
                  type="button"
                  onClick={() => handleToggleAll(false)}
                  style={{ background: 'transparent', border: 'none', color: '#f87171', fontSize: '0.7rem', fontWeight: 700, cursor: 'pointer', padding: 0 }}
                >
                  ក្រដាសទទេ
                </button>
                <button
                  type="button"
                  onClick={handleResetAllCopies}
                  style={{ background: 'transparent', border: 'none', color: '#94a3b8', fontSize: '0.7rem', fontWeight: 600, cursor: 'pointer', padding: 0 }}
                >
                  ×1
                </button>
              </div>
            </div>

            {documentGroups.length > 0 && (
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.3rem',
                  marginBottom: '0.35rem',
                  padding: '0.45rem',
                  borderRadius: '9px',
                  background: 'rgba(15, 23, 42, 0.7)',
                  border: '1px solid rgba(99, 102, 241, 0.35)',
                }}
              >
                <div style={{ fontSize: '0.68rem', fontWeight: 700, color: '#a5b4fc' }}>
                  ចុចគ្រីសជ្រើសឯកសារណាដែលចង់ Print៖
                </div>
                {documentGroups.map((grp, dIdx) => {
                  const grpPages = pages.filter(
                    (p) => p.id === grp.docId || p.parentPageId === grp.docId
                  );
                  const checkedCount = grpPages.filter((p) =>
                    duplexEnabled
                      ? (pageSideMap[p.id] || 'skip') !== 'skip'
                      : selectedIds[p.id] === true
                  ).length;
                  const allChecked = grpPages.length > 0 && checkedCount === grpPages.length;
                  const someChecked = checkedCount > 0 && checkedCount < grpPages.length;
                  const firstMeta = PRINT_TEMPLATE_MAP[grpPages[0]?.template || 'a4'] || PRINT_TEMPLATE_MAP.a4;

                  return (
                    <label
                      key={grp.docId}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.45rem',
                        padding: '0.38rem 0.48rem',
                        borderRadius: '7px',
                        border: allChecked
                          ? '1px solid rgba(56, 189, 248, 0.7)'
                          : someChecked
                            ? '1px solid rgba(129, 140, 248, 0.55)'
                            : '1px solid rgba(148, 163, 184, 0.2)',
                        background: allChecked
                          ? 'rgba(14, 165, 233, 0.18)'
                          : someChecked
                            ? 'rgba(99, 102, 241, 0.14)'
                            : 'rgba(255, 255, 255, 0.03)',
                        cursor: 'pointer',
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={allChecked}
                        ref={(el) => {
                          if (el) el.indeterminate = someChecked;
                        }}
                        onChange={(e) => handleToggleDocumentGroup(grp.docId, e.target.checked)}
                        style={{ cursor: 'pointer', flexShrink: 0 }}
                      />
                      <span
                        style={{
                          flex: 1,
                          minWidth: 0,
                          fontSize: '0.75rem',
                          fontWeight: 700,
                          color: allChecked || someChecked ? '#f8fafc' : '#cbd5e1',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                        title={grp.title}
                      >
                        {dIdx + 1}. {grp.title}
                      </span>
                      <span
                        style={{
                          fontSize: '0.65rem',
                          fontWeight: 700,
                          padding: '0.1rem 0.34rem',
                          borderRadius: '5px',
                          background: allChecked
                            ? 'rgba(56, 189, 248, 0.28)'
                            : 'rgba(148, 163, 184, 0.18)',
                          color: allChecked ? '#bae6fd' : '#cbd5e1',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {firstMeta.shortLabel} · {someChecked ? `${checkedCount}/${grp.pageCount}` : `${grp.pageCount}ទំ`}
                      </span>
                    </label>
                  );
                })}
              </div>
            )}

            <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#94a3b8' }}>
              ទំព័រលម្អិតទាំងអស់ ({pages.length})
            </div>

            {pages.map((pg, idx) => {
              const sideChoice: DuplexSideChoice = pageSideMap[pg.id] || 'skip';
              const checked = duplexEnabled ? sideChoice !== 'skip' : selectedIds[pg.id] === true;
              const copies = copiesMap[pg.id] || 1;
              const meta = PRINT_TEMPLATE_MAP[pg.template] || PRINT_TEMPLATE_MAP.a4;
              const spec = getA4TilingSpec(pg.template, pg.orientation);
              const isNested = Boolean(pg.parentPageId);

              const activeBorderColor =
                duplexEnabled && sideChoice === 'back'
                  ? 'rgba(251, 191, 36, 0.55)'
                  : checked
                  ? 'rgba(129, 140, 248, 0.5)'
                  : 'rgba(148, 163, 184, 0.16)';

              return (
                <div
                  key={pg.id}
                  style={{
                    marginLeft: isNested ? '14px' : 0,
                    padding: '0.55rem 0.65rem',
                    borderRadius: '9px',
                    borderTop: `1px solid ${activeBorderColor}`,
                    borderRight: `1px solid ${activeBorderColor}`,
                    borderBottom: `1px solid ${activeBorderColor}`,
                    borderLeft: isNested
                      ? `3px solid ${duplexEnabled && sideChoice === 'back' ? '#f59e0b' : '#818cf8'}`
                      : `1px solid ${activeBorderColor}`,
                    background:
                      duplexEnabled && sideChoice === 'back'
                        ? 'rgba(245, 158, 11, 0.1)'
                        : checked
                        ? 'rgba(99, 102, 241, 0.1)'
                        : 'rgba(255,255,255,0.03)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.4rem',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                    {!duplexEnabled && (
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) =>
                          setSelectedIds((prev) => ({ ...prev, [pg.id]: e.target.checked }))
                        }
                        style={{ cursor: 'pointer' }}
                      />
                    )}
                    <span
                      onClick={() => {
                        if (!duplexEnabled) {
                          setSelectedIds((prev) => ({ ...prev, [pg.id]: !checked }));
                        }
                      }}
                      style={{
                        fontSize: '0.79rem',
                        fontWeight: 700,
                        color: checked ? '#f8fafc' : '#94a3b8',
                        flex: 1,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                        cursor: duplexEnabled ? 'default' : 'pointer',
                      }}
                      title={pg.title}
                    >
                      {isNested ? '↳ ' : `${idx + 1}. `}{pg.title}
                    </span>
                    <span
                      style={{
                        fontSize: '0.66rem',
                        fontWeight: 700,
                        padding: '0.12rem 0.36rem',
                        borderRadius: '4px',
                        background: 'rgba(148, 163, 184, 0.2)',
                        color: '#cbd5e1',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {meta.shortLabel}
                    </span>
                  </div>

                  {/* Per-Page Front / Back / Skip selector when Duplex Print ត្រឡប់ is ON */}
                  {duplexEnabled && (
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.24rem' }}>
                      {(
                        [
                          { id: 'front', label: 'ខាងមុខ', activeBg: '#4f46e5', activeBorder: '#818cf8' },
                          { id: 'back', label: 'ខាងក្រោយ', activeBg: '#d97706', activeBorder: '#fbbf24' },
                          { id: 'skip', label: 'មិនព្រីន', activeBg: '#475569', activeBorder: '#94a3b8' },
                        ] as { id: DuplexSideChoice; label: string; activeBg: string; activeBorder: string }[]
                      ).map((sideOpt) => {
                        const isPicked = sideChoice === sideOpt.id;
                        return (
                          <button
                            key={sideOpt.id}
                            type="button"
                            onClick={() =>
                              setPageSideMap((prev) => ({ ...prev, [pg.id]: sideOpt.id }))
                            }
                            style={{
                              padding: '0.24rem 0.25rem',
                              borderRadius: '5px',
                              border: isPicked
                                ? `1px solid ${sideOpt.activeBorder}`
                                : '1px solid rgba(148, 163, 184, 0.22)',
                              background: isPicked ? sideOpt.activeBg : 'rgba(15, 23, 42, 0.55)',
                              color: isPicked ? '#ffffff' : '#94a3b8',
                              fontSize: '0.68rem',
                              fontWeight: 700,
                              cursor: 'pointer',
                            }}
                          >
                            {sideOpt.label}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {layoutMode === 'a4_tiled' && checked && (
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.35rem', paddingLeft: duplexEnabled ? 0 : '1.3rem' }}>
                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                        <span style={{ fontSize: '0.7rem', color: '#94a3b8' }}>ចំនួន:</span>
                        <button
                          type="button"
                          onClick={() => setPageCopies(pg.id, copies - 1)}
                          style={{
                            width: '22px',
                            height: '22px',
                            borderRadius: '5px',
                            border: '1px solid rgba(148,163,184,0.35)',
                            background: '#1e293b',
                            color: '#f8fafc',
                            cursor: 'pointer',
                            fontWeight: 700,
                          }}
                        >
                          −
                        </button>
                        <span style={{ fontSize: '0.76rem', fontWeight: 800, minWidth: '24px', textAlign: 'center' }}>
                          ×{copies}
                        </span>
                        <button
                          type="button"
                          onClick={() => setPageCopies(pg.id, copies + 1)}
                          style={{
                            width: '22px',
                            height: '22px',
                            borderRadius: '5px',
                            border: '1px solid rgba(148,163,184,0.35)',
                            background: '#1e293b',
                            color: '#f8fafc',
                            cursor: 'pointer',
                            fontWeight: 700,
                          }}
                        >
                          +
                        </button>
                      </div>

                      {spec.perSheet > 1 && (
                        <button
                          type="button"
                          onClick={() => handleFillOneA4ForPage(pg)}
                          style={{
                            padding: '0.18rem 0.45rem',
                            borderRadius: '5px',
                            border: '1px solid rgba(56, 189, 248, 0.45)',
                            background: 'rgba(14, 165, 233, 0.16)',
                            color: '#7dd3fc',
                            fontSize: '0.68rem',
                            fontWeight: 700,
                            cursor: 'pointer',
                            whiteSpace: 'nowrap',
                          }}
                          title={`កំណត់ចំនួន ${spec.perSheet} ដើម្បីបំពេញ 1 សន្លឹក A4 (${spec.cols}×${spec.rows})`}
                        >
                          បំពេញ A4 (×{spec.perSheet})
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </aside>
        )}

        {/* RIGHT PREVIEW & PRINTABLE SHEETS COLUMN */}
        <div
          style={{
            flex: 1,
            minWidth: 0,
            minHeight: 0,
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
            background: '#334155',
          }}
        >
          {/* STICKY PREVIEW ZOOM BAR (Always accessible up to 250% + Mobile Pinch hint) */}
          <div
            className="no-print"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '0.45rem',
              flexWrap: 'wrap',
              padding: isCompactViewport ? '0.35rem 0.55rem' : '0.4rem 0.9rem',
              background: '#1e293b',
              borderBottom: '1px solid rgba(148, 163, 184, 0.2)',
              color: '#e2e8f0',
              fontSize: '0.74rem',
              flexShrink: 0,
            }}
          >
            <span style={{ color: '#cbd5e1', fontWeight: 700, fontSize: '0.72rem' }}>
              {hasPrintableOutput
                ? `មើលមុនព្រីន · ${selectedPages.length} ទំព័រ`
                : 'ជ្រើសឯកសារ Print ខាងក្រោម ឬបន្ទះខាងឆ្វេង'}
            </span>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.28rem', marginLeft: 'auto' }}>
              {isCompactViewport && (
                <span style={{ fontSize: '0.67rem', color: '#94a3b8', fontWeight: 600 }}>
                  Pinch 2 ម្រាម
                </span>
              )}
              <button
                type="button"
                onClick={() => setZoomOverride(stepPrintZoom(effectiveModalZoom, -1))}
                disabled={effectiveModalZoom <= PRINT_ZOOM_MIN + 0.01}
                style={{
                  height: '26px',
                  minWidth: '26px',
                  padding: '0 0.35rem',
                  borderRadius: '6px',
                  border: '1px solid rgba(148, 163, 184, 0.35)',
                  background: 'rgba(255,255,255,0.08)',
                  color: '#f8fafc',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  opacity: effectiveModalZoom <= PRINT_ZOOM_MIN + 0.01 ? 0.4 : 1,
                }}
                title="បង្រួម (Zoom Out)"
              >
                <AppIcon name="zoom-out" size={13} />
              </button>
              <select
                aria-label="Preview Zoom Preset"
                value={zoomOverride === 'auto' ? 'auto' : String(zoomOverride)}
                onChange={(e) => setZoomOverride(e.target.value === 'auto' ? 'auto' : Number(e.target.value))}
                style={{
                  height: '26px',
                  borderRadius: '6px',
                  border: '1px solid rgba(148, 163, 184, 0.35)',
                  background: '#0f172a',
                  color: '#f8fafc',
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  padding: '0 0.35rem',
                  cursor: 'pointer',
                }}
              >
                <option value="auto">សមល្មម ({Math.round(effectiveModalZoom * 100)}%)</option>
                {typeof zoomOverride === 'number' && !PRINT_ZOOM_PRESETS.includes(zoomOverride) ? (
                  <option value={String(zoomOverride)}>{Math.round(zoomOverride * 100)}%</option>
                ) : null}
                {PRINT_ZOOM_PRESETS.map((z) => (
                  <option key={z} value={String(z)}>
                    {Math.round(z * 100)}%
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => setZoomOverride(stepPrintZoom(effectiveModalZoom, 1))}
                disabled={effectiveModalZoom >= PRINT_ZOOM_MAX - 0.01}
                style={{
                  height: '26px',
                  minWidth: '26px',
                  padding: '0 0.35rem',
                  borderRadius: '6px',
                  border: '1px solid rgba(148, 163, 184, 0.35)',
                  background: 'rgba(255,255,255,0.08)',
                  color: '#f8fafc',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  opacity: effectiveModalZoom >= PRINT_ZOOM_MAX - 0.01 ? 0.4 : 1,
                }}
                title="ពង្រីក (រហូតដល់ 250%)"
              >
                <AppIcon name="zoom-in" size={13} />
              </button>
              <button
                type="button"
                onClick={() => setZoomOverride(zoomOverride === 'auto' ? 1 : 'auto')}
                style={{
                  height: '26px',
                  padding: '0 0.48rem',
                  borderRadius: '6px',
                  border: zoomOverride === 'auto' ? '1px solid #818cf8' : '1px solid rgba(148, 163, 184, 0.35)',
                  background: zoomOverride === 'auto' ? 'rgba(99, 102, 241, 0.25)' : 'rgba(255,255,255,0.08)',
                  color: '#f8fafc',
                  fontSize: '0.7rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
                title="ប្តូររវាង Auto-Fit និង 100%"
              >
                {zoomOverride === 'auto' ? 'Auto' : 'សមល្មម'}
              </button>
            </div>
          </div>

          <div
            ref={previewAreaRef}
            style={{
              flex: 1,
              minHeight: 0,
              overflow: 'auto',
              WebkitOverflowScrolling: 'touch',
              touchAction: 'pan-x pan-y',
              padding: isCompactViewport ? '0.65rem 0.45rem' : '1.25rem',
              background: '#334155',
            }}
          >
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                minWidth: '100%',
                width: 'max-content',
                gap: '0.85rem',
              }}
            >
          {layoutMode === 'single_original' && selectedPages.length > 0 && (
            <div className="no-print" style={{ width: '100%', maxWidth: '820px' }}>
              <PrintSinglePageNavBar
                activeIdx={safeSingleIdx}
                pages={selectedPages.map((p, i) => ({
                  key: p.id,
                  label: `${i + 1}. ${p.title} (${PRINT_TEMPLATE_MAP[p.template].shortLabel})`,
                }))}
                onChangeIdx={setSingleIndex}
              />
            </div>
          )}

          {!hasPrintableOutput ? (
            <div
              className="no-print"
              style={{
                width: '100%',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '0.75rem',
              }}
            >
              {/* Clean Blank A4 Paper Sheet with Interactive Created-Documents Checklist */}
              <div
                style={{
                  width: `${Math.min(720, Math.max(290, previewWidth))}px`,
                  minHeight: isCompactViewport ? '420px' : '560px',
                  background: '#ffffff',
                  borderRadius: '4px',
                  boxShadow: '0 14px 36px rgba(15, 23, 42, 0.38)',
                  border: '1px solid #e2e8f0',
                  padding: isCompactViewport ? '1.1rem' : '2rem',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  boxSizing: 'border-box',
                  color: '#0f172a',
                }}
              >
                {isLoadingSubcollection ? (
                  <div style={{ color: '#475569', fontSize: '0.92rem', fontWeight: 700 }}>
                    កំពុងផ្ទុកទំព័រ Print ពី Database...
                  </div>
                ) : (
                  <div
                    style={{
                      width: '100%',
                      maxWidth: '470px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '0.85rem',
                    }}
                  >
                    <div style={{ textAlign: 'center' }}>
                      <div
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          width: '44px',
                          height: '44px',
                          borderRadius: '12px',
                          background: '#eef2ff',
                          color: '#4f46e5',
                          marginBottom: '0.45rem',
                        }}
                      >
                        <AppIcon name="printer" size={22} />
                      </div>
                      <div style={{ fontSize: '1rem', fontWeight: 800, color: '#0f172a' }}>
                        ក្រដាសទទេ — ជ្រើសឯកសារសម្រាប់ Print
                      </div>
                      <div style={{ fontSize: '0.79rem', color: '#64748b', marginTop: '0.2rem' }}>
                        សូមចុចគ្រីសឯកសារដែលបានបង្កើតរួចខាងក្រោម ដើម្បីបង្ហាញលើក្រដាស និង Print
                      </div>
                    </div>

                    {documentGroups.length === 0 ? (
                      <div
                        style={{
                          padding: '1rem',
                          borderRadius: '10px',
                          border: '1px dashed #cbd5e1',
                          background: '#f8fafc',
                          textAlign: 'center',
                          fontSize: '0.82rem',
                          color: '#64748b',
                        }}
                      >
                        មិនទាន់មានឯកសារសម្រាប់ Print នៅឡើយទេ។
                      </div>
                    ) : (
                      <div
                        style={{
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '0.42rem',
                          maxHeight: '300px',
                          overflowY: 'auto',
                          padding: '0.2rem',
                        }}
                      >
                        {documentGroups.map((grp, dIdx) => {
                          const grpPages = pages.filter(
                            (p) => p.id === grp.docId || p.parentPageId === grp.docId
                          );
                          const firstMeta =
                            PRINT_TEMPLATE_MAP[grpPages[0]?.template || 'a4'] ||
                            PRINT_TEMPLATE_MAP.a4;
                          return (
                            <label
                              key={`blank-doc-${grp.docId}`}
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: '0.6rem',
                                padding: '0.6rem 0.78rem',
                                borderRadius: '10px',
                                border: '1px solid #cbd5e1',
                                background: '#f8fafc',
                                cursor: 'pointer',
                              }}
                            >
                              <input
                                type="checkbox"
                                checked={false}
                                onChange={(e) =>
                                  handleToggleDocumentGroup(grp.docId, e.target.checked)
                                }
                                style={{ width: '16px', height: '16px', cursor: 'pointer' }}
                              />
                              <div style={{ flex: 1, minWidth: 0 }}>
                                <div
                                  style={{
                                    fontSize: '0.86rem',
                                    fontWeight: 700,
                                    color: '#0f172a',
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis',
                                    whiteSpace: 'nowrap',
                                  }}
                                >
                                  {dIdx + 1}. {grp.title}
                                </div>
                                <div style={{ fontSize: '0.72rem', color: '#64748b' }}>
                                  ទំហំ {firstMeta.shortLabel} · {grp.pageCount} ទំព័រ
                                </div>
                              </div>
                              <span
                                style={{
                                  fontSize: '0.72rem',
                                  fontWeight: 700,
                                  color: '#4f46e5',
                                  background: '#eef2ff',
                                  padding: '0.2rem 0.5rem',
                                  borderRadius: '6px',
                                  whiteSpace: 'nowrap',
                                }}
                              >
                                ចុចគ្រីស
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    )}

                    {documentGroups.length > 1 && (
                      <div style={{ display: 'flex', justifyContent: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          onClick={() => handleToggleAll(true)}
                          style={{
                            padding: '0.45rem 0.9rem',
                            borderRadius: '8px',
                            border: 'none',
                            background: '#4f46e5',
                            color: '#ffffff',
                            fontSize: '0.8rem',
                            fontWeight: 700,
                            cursor: 'pointer',
                          }}
                        >
                          គ្រីសជ្រើសឯកសារទាំងអស់ ({documentGroups.length})
                        </button>
                      </div>
                    )}

                    {savedPresets.length > 0 && (
                      <div
                        style={{
                          paddingTop: '0.55rem',
                          borderTop: '1px dashed #e2e8f0',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '0.35rem',
                        }}
                      >
                        <div style={{ fontSize: '0.73rem', fontWeight: 700, color: '#64748b', textAlign: 'center' }}>
                          ឬជ្រើសគំរូ Print ដែលបាន Save ទុក៖
                        </div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: '0.35rem' }}>
                          {savedPresets.map((pr) => (
                            <button
                              key={pr.id}
                              type="button"
                              onClick={() => applyPresetToState(pr, pages)}
                              style={{
                                padding: '0.3rem 0.65rem',
                                borderRadius: '7px',
                                border: '1px solid #c7d2fe',
                                background: '#eef2ff',
                                color: '#3730a3',
                                fontSize: '0.75rem',
                                fontWeight: 700,
                                cursor: 'pointer',
                              }}
                            >
                              {pr.isDefault ? '★ ' : ''}{pr.name}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div
              ref={sheetsContainerRef}
              className="receipt-a4-sheets-container"
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '1.25rem',
              }}
            >
              {layoutMode === 'a4_tiled'
                ? tiledSheets.map((sheet) => {
                    const { spec, slots } = sheet;
                    const scale =
                      zoomOverride === 'auto'
                        ? Math.min(1, Math.max(0.26, previewWidth / spec.a4WidthPx))
                        : zoomOverride;

                    return (
                      <div key={sheet.sheetIndex} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.35rem' }}>
                        <div className="no-print" style={{ fontSize: '0.75rem', fontWeight: 700, color: '#cbd5e1', display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap', justifyContent: 'center' }}>
                          {sheet.duplexSide && (
                            <span
                              style={{
                                padding: '0.14rem 0.5rem',
                                borderRadius: '999px',
                                fontSize: '0.7rem',
                                fontWeight: 800,
                                background: sheet.duplexSide === 'front' ? '#4f46e5' : '#d97706',
                                color: '#ffffff',
                              }}
                            >
                              {sheet.duplexSide === 'front'
                                ? `សន្លឹក ${sheet.duplexPairIndex} · ខាងមុខ (FRONT)`
                                : `សន្លឹក ${sheet.duplexPairIndex} · ខាងក្រោយ (BACK${
                                    duplexFlipMode === 'long_edge'
                                      ? ' · ឆ្លុះឆ្វេង↔ស្តាំ'
                                      : duplexFlipMode === 'short_edge'
                                      ? ' · ឆ្លុះលើ↔ក្រោម'
                                      : ''
                                  })`}
                            </span>
                          )}
                          <span>
                            សន្លឹក A4 ទី {sheet.sheetIndex + 1} ({spec.a4Orientation === 'landscape' ? 'A4 ផ្តេក' : 'A4 បញ្ឈរ'} · {PRINT_TEMPLATE_MAP[sheet.template].shortLabel} · {spec.cols}×{spec.rows})
                          </span>
                        </div>
                        <div
                          className="receipt-a4-page-wrapper"
                          style={{
                            width: `${spec.a4WidthPx * scale}px`,
                            height: `${spec.a4HeightPx * scale}px`,
                            position: 'relative',
                          }}
                        >
                          <div
                            className="receipt-a4-preview-scale"
                            style={{
                              width: `${spec.a4WidthCm}cm`,
                              height: `${spec.a4HeightCm}cm`,
                              transform: `scale(${scale})`,
                              transformOrigin: 'top left',
                            }}
                          >
                            <div
                              className="receipt-a4-sheet"
                              data-print-grid={spec.perSheet > 1 ? 'true' : undefined}
                              style={{
                                width: `${spec.a4WidthCm}cm`,
                                height: `${spec.a4HeightCm}cm`,
                                background: '#ffffff',
                                boxShadow: '0 14px 36px rgba(0, 0, 0, 0.35)',
                                display: 'grid',
                                gridTemplateColumns: `repeat(${spec.cols}, ${spec.cellWidthCm}cm)`,
                                gridTemplateRows: `repeat(${spec.rows}, ${spec.cellHeightCm}cm)`,
                                overflow: 'hidden',
                              }}
                            >
                              {slots.map((slotPage, slotIdx) => {
                                const colIdx = slotIdx % spec.cols;
                                const rowIdx = Math.floor(slotIdx / spec.cols);
                                const needRight = showCutLines && spec.cols > 1 && colIdx < spec.cols - 1;
                                const needBottom = showCutLines && spec.rows > 1 && rowIdx < spec.rows - 1;
                                const cutMode =
                                  needRight && needBottom
                                    ? 'both'
                                    : needRight
                                    ? 'right'
                                    : needBottom
                                    ? 'bottom'
                                    : 'none';

                                if (!slotPage) {
                                  return (
                                    <div
                                      key={`empty-${slotIdx}`}
                                      style={{
                                        width: `${spec.cellWidthCm}cm`,
                                        height: `${spec.cellHeightCm}cm`,
                                        background: '#ffffff',
                                        borderRight: needRight ? '0.5pt dashed #cbd5e1' : undefined,
                                        borderBottom: needBottom ? '0.5pt dashed #cbd5e1' : undefined,
                                      }}
                                    />
                                  );
                                }

                                const slotPageNum =
                                  Math.max(0, selectedPages.findIndex((sp) => sp.id === slotPage.id)) + 1;

                                return (
                                  <PrintDocPageRenderer
                                    key={`${slotPage.id}-${slotIdx}`}
                                    page={slotPage}
                                    pageNumber={slotPageNum}
                                    totalPages={Math.max(1, selectedPages.length)}
                                    tokenContext={modalTokenContext}
                                    cutLineMode={cutMode}
                                  />
                                );
                              })}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })
                : currentSinglePage
                ? (() => {
                    const dims = getPageDimensions(currentSinglePage.template, currentSinglePage.orientation);
                    const scale =
                      zoomOverride === 'auto'
                        ? Math.min(1.15, Math.max(0.28, previewWidth / dims.widthPx))
                        : zoomOverride;
                    return (
                      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.35rem' }}>
                        <div className="no-print" style={{ fontSize: '0.75rem', fontWeight: 700, color: '#cbd5e1' }}>
                          {currentSinglePage.title} ({dims.widthCm}cm × {dims.heightCm}cm)
                        </div>
                        <div
                          className="receipt-a4-page-wrapper"
                          style={{
                            width: `${dims.widthPx * scale}px`,
                            height: `${dims.heightPx * scale}px`,
                            position: 'relative',
                          }}
                        >
                          <div
                            className="receipt-a4-preview-scale"
                            style={{
                              width: `${dims.widthCm}cm`,
                              height: `${dims.heightCm}cm`,
                              transform: `scale(${scale})`,
                              transformOrigin: 'top left',
                            }}
                          >
                            <div
                              className="receipt-a4-sheet"
                              style={{
                                width: `${dims.widthCm}cm`,
                                height: `${dims.heightCm}cm`,
                                background: currentSinglePage.backgroundColor || '#ffffff',
                                boxShadow: '0 14px 36px rgba(0, 0, 0, 0.35)',
                                overflow: 'hidden',
                              }}
                            >
                              <PrintDocPageRenderer
                                page={currentSinglePage}
                                pageNumber={safeSingleIdx + 1}
                                totalPages={Math.max(1, selectedPages.length)}
                                tokenContext={modalTokenContext}
                              />
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })()
                : null}
            </div>
          )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
}

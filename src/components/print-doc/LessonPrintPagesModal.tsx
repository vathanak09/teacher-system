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
  LessonPrintPage,
  LessonPrintPreset,
  PRINT_TEMPLATE_MAP,
  buildA4TiledSheets,
  buildDuplexA4TiledSheets,
  generatePrintPresetId,
  getA4TilingSpec,
  getPageDimensions,
  normalizePrintPagesList,
  normalizePrintPresetsList,
  serializePrintPresetsForDb,
} from './printDocTypes';
import PrintDocPageRenderer, { PRINT_DOC_CONTENT_CSS } from './PrintDocPageRenderer';

export interface LessonPrintPagesModalProps {
  isOpen: boolean;
  onClose: () => void;
  postTitle: string;
  postCode?: string;
  postId?: string;
  postCollection?: 'lessons' | 'methodologies' | 'posts';
  pages: LessonPrintPage[];
  presets?: LessonPrintPreset[];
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

  // Duplex (Print ត្រឡប់ ២ មុខ) settings
  const [duplexEnabled, setDuplexEnabled] = useState<boolean>(false);
  const [pageSideMap, setPageSideMap] = useState<Record<string, DuplexSideChoice>>({});
  const [duplexFlipMode, setDuplexFlipMode] = useState<DuplexFlipMode>('long_edge');
  const [duplexSideFilter, setDuplexSideFilter] = useState<DuplexPrintFilter>('both');

  // Saved multiple print presets & checkbox dropdown state
  const [savedPresets, setSavedPresets] = useState<LessonPrintPreset[]>([]);
  const [activePresetId, setActivePresetId] = useState<string | null>(null);
  const [showPresetForm, setShowPresetForm] = useState<boolean>(false);
  const [presetNameInput, setPresetNameInput] = useState<string>('');
  const [presetSetAsDefault, setPresetSetAsDefault] = useState<boolean>(false);
  const [showPageCheckboxDropdown, setShowPageCheckboxDropdown] = useState<boolean>(false);
  const [presetSaveStatus, setPresetSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');

  const previewAreaRef = useRef<HTMLDivElement | null>(null);
  const sheetsContainerRef = useRef<HTMLDivElement | null>(null);
  const checkboxDropdownRef = useRef<HTMLDivElement | null>(null);
  const wasOpenRef = useRef<boolean>(false);

  const pages = useMemo(() => normalizePrintPagesList(rawPages), [rawPages]);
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
    },
    [buildSmartDefaultSideMap]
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

  // Close original-pages checkbox dropdown when tapping outside
  useEffect(() => {
    if (!showPageCheckboxDropdown) return;
    const onOutside = (e: Event) => {
      const target = e.target as Node | null;
      if (target && checkboxDropdownRef.current?.contains(target)) return;
      setShowPageCheckboxDropdown(false);
    };
    document.addEventListener('pointerdown', onOutside);
    return () => document.removeEventListener('pointerdown', onOutside);
  }, [showPageCheckboxDropdown]);

  // Initialize selection, load saved presets (auto-applying Default preset if set), and responsive sidebar
  useEffect(() => {
    if (!isOpen) {
      wasOpenRef.current = false;
      setShowPageCheckboxDropdown(false);
      return;
    }

    const fromProps = normalizePrintPresetsList(rawPresets);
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
      const defaultPreset = loadedPresets.find((pr) => pr.isDefault);
      if (defaultPreset) {
        applyPresetToState(defaultPreset, pages);
      } else {
        applyDefaultAllPages(pages);
      }
      setShowPresetForm(false);
      if (typeof window !== 'undefined') {
        const compact = window.innerWidth < 860;
        setIsCompactViewport(compact);
        setShowControlsPanel(!compact);
      }
    }
  }, [isOpen, pages, rawPresets, presetStorageKey, applyDefaultAllPages, applyPresetToState]);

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
      return pages.filter((p) => selectedIds[p.id] !== false);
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
        duplexEnabled ? (pageSideMap[p.id] || 'front') !== 'skip' : selectedIds[p.id] !== false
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
          const { lessonService, methodologyService, postService } = await import('@/services/db');
          const svc =
            postCollection === 'methodologies'
              ? methodologyService
              : postCollection === 'posts'
              ? postService
              : lessonService;
          await svc.update(postId, { printPresets: serialized });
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

      const nextPreset: LessonPrintPreset = {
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
      };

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
      setShowPresetForm(false);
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
      const nextList = savedPresets.filter((pr) => pr.id !== presetId);
      if (activePresetId === presetId) {
        setActivePresetId(null);
        setPresetNameInput('');
        setPresetSetAsDefault(false);
      }
      await persistPresets(nextList);
    },
    [activePresetId, persistPresets, savedPresets]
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
          {savedPresets.length > 0 && (
            <select
              aria-label="ជ្រើសគំរូ Print ដែលបានរក្សាទុក"
              value={activePresetId || '__all__'}
              onChange={(e) => {
                const val = e.target.value;
                if (val === '__all__') {
                  applyDefaultAllPages(pages);
                  return;
                }
                const found = savedPresets.find((pr) => pr.id === val);
                if (found) applyPresetToState(found, pages);
              }}
              style={{
                height: '32px',
                maxWidth: isCompactViewport ? '165px' : '220px',
                padding: '0 0.5rem',
                borderRadius: '8px',
                borderWidth: '1px',
                borderStyle: 'solid',
                borderColor: activePresetId ? '#818cf8' : 'rgba(148, 163, 184, 0.35)',
                background: activePresetId ? 'rgba(99, 102, 241, 0.25)' : '#0f172a',
                color: '#f8fafc',
                fontSize: '0.76rem',
                fontWeight: 700,
                cursor: 'pointer',
              }}
              title="ជ្រើសគំរូ Print ដែលបានរក្សាទុក ដើម្បីព្រីនភ្លាម"
            >
              <option value="__all__" style={{ background: '#0f172a', color: '#f8fafc' }}>
                គំរូដើមទាំងអស់ ({pages.length} ទំព័រ)
              </option>
              {savedPresets.map((pr) => (
                <option key={pr.id} value={pr.id} style={{ background: '#0f172a', color: '#f8fafc' }}>
                  {pr.isDefault ? '[លំនាំដើម] ' : ''}
                  {pr.name} ({pr.selectedPageIds.length} ទំព័រ)
                </option>
              ))}
            </select>
          )}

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
            title="បង្ហាញ ឬលាក់ជម្រើសតម្រៀប A4 និងបញ្ជីទំព័រ"
          >
            <AppIcon name="sliders" size={14} />
            <span>{showControlsPanel ? 'លាក់ជម្រើស' : `ជម្រើស (${pages.length})`}</span>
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
              <span>កែប្រែ</span>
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
            width: isCompactViewport ? '100%' : '320px',
            maxHeight: isCompactViewport ? '48vh' : 'none',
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
          {/* SAVED PRINT PRESETS & CHECKBOX DROPDOWN (Save multiple ready-to-print presets) */}
          <div
            style={{
              padding: '0.65rem 0.7rem',
              borderRadius: '10px',
              background: 'rgba(99, 102, 241, 0.1)',
              borderWidth: '1px',
              borderStyle: 'solid',
              borderColor: 'rgba(129, 140, 248, 0.35)',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.5rem',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.35rem' }}>
              <span style={{ fontSize: '0.77rem', fontWeight: 800, color: '#e0e7ff', display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                <AppIcon name="layers" size={14} style={{ color: '#a5b4fc' }} />
                <span>គំរូ Print ({savedPresets.length})</span>
              </span>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                {presetSaveStatus === 'saved' && (
                  <span style={{ fontSize: '0.68rem', fontWeight: 700, color: '#34d399' }}>
                    បានរក្សាទុក!
                  </span>
                )}
                {presetSaveStatus === 'error' && (
                  <span style={{ fontSize: '0.68rem', fontWeight: 700, color: '#f87171' }}>
                    បរាជ័យ
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setShowPresetForm((v) => {
                      const next = !v;
                      if (next && !presetNameInput.trim()) {
                        setPresetNameInput(`គំរូ Print ${savedPresets.length + 1}`);
                      }
                      return next;
                    });
                  }}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.22rem',
                    padding: '0.22rem 0.5rem',
                    borderRadius: '6px',
                    borderWidth: '1px',
                    borderStyle: 'solid',
                    borderColor: showPresetForm ? '#818cf8' : 'rgba(129, 140, 248, 0.45)',
                    background: showPresetForm ? '#4f46e5' : 'rgba(99, 102, 241, 0.22)',
                    color: '#ffffff',
                    fontSize: '0.7rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    whiteSpace: 'nowrap',
                  }}
                >
                  <AppIcon name="plus" size={12} />
                  <span>{showPresetForm ? 'បិទ' : 'រក្សាទុកគំរូ'}</span>
                </button>
              </div>
            </div>

            {/* CHECKBOX DROPDOWN TO PICK ORIGINAL PAGES FOR PRINTING / SAVING PRESET */}
            <div ref={checkboxDropdownRef} style={{ position: 'relative' }}>
              <button
                type="button"
                onClick={() => setShowPageCheckboxDropdown((v) => !v)}
                style={{
                  width: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '0.4rem',
                  padding: '0.42rem 0.55rem',
                  borderRadius: '7px',
                  borderWidth: '1px',
                  borderStyle: 'solid',
                  borderColor: showPageCheckboxDropdown ? '#818cf8' : 'rgba(148, 163, 184, 0.35)',
                  background: '#1e293b',
                  color: '#f8fafc',
                  fontSize: '0.74rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  textAlign: 'left',
                }}
              >
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  ជ្រើសគំរូដើម៖ {checkedOriginalPageIds.length}/{pages.length} ទំព័រ
                </span>
                <AppIcon
                  name="chevron-down"
                  size={14}
                  style={{
                    transform: showPageCheckboxDropdown ? 'rotate(180deg)' : 'none',
                    transition: 'transform 0.15s',
                    color: '#94a3b8',
                  }}
                />
              </button>

              {showPageCheckboxDropdown && (
                <div
                  style={{
                    position: 'absolute',
                    top: 'calc(100% + 4px)',
                    left: 0,
                    right: 0,
                    zIndex: 60,
                    background: '#0f172a',
                    borderWidth: '1px',
                    borderStyle: 'solid',
                    borderColor: 'rgba(129, 140, 248, 0.5)',
                    borderRadius: '8px',
                    boxShadow: '0 14px 32px rgba(0, 0, 0, 0.5)',
                    padding: '0.45rem',
                    maxHeight: '230px',
                    overflowY: 'auto',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.3rem',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      paddingBottom: '0.3rem',
                      borderBottom: '1px solid rgba(148, 163, 184, 0.2)',
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => handleToggleAll(true)}
                      style={{
                        background: 'transparent',
                        border: 'none',
                        color: '#818cf8',
                        fontSize: '0.7rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                        padding: '0.1rem 0.2rem',
                      }}
                    >
                      ជ្រើសទាំងអស់
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleAll(false)}
                      style={{
                        background: 'transparent',
                        border: 'none',
                        color: '#94a3b8',
                        fontSize: '0.7rem',
                        fontWeight: 600,
                        cursor: 'pointer',
                        padding: '0.1rem 0.2rem',
                      }}
                    >
                      ដកទាំងអស់
                    </button>
                  </div>

                  {pages.map((pg, idx) => {
                    const isChecked = checkedOriginalPageIds.includes(pg.id);
                    const meta = PRINT_TEMPLATE_MAP[pg.template] || PRINT_TEMPLATE_MAP.a4;
                    const isNested = Boolean(pg.parentPageId);
                    const copies = copiesMap[pg.id] || 1;
                    return (
                      <label
                        key={pg.id}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '0.42rem',
                          padding: '0.32rem 0.4rem',
                          paddingLeft: isNested ? '1.1rem' : '0.4rem',
                          borderRadius: '6px',
                          background: isChecked ? 'rgba(99, 102, 241, 0.18)' : 'transparent',
                          cursor: 'pointer',
                          fontSize: '0.73rem',
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={(e) => handleToggleOriginalPageCheck(pg.id, e.target.checked)}
                          style={{ cursor: 'pointer', flexShrink: 0 }}
                        />
                        <span
                          style={{
                            flex: 1,
                            color: isChecked ? '#f8fafc' : '#94a3b8',
                            fontWeight: isChecked ? 700 : 500,
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                          title={pg.title}
                        >
                          {isNested ? '↳ ' : `${idx + 1}. `}{pg.title}
                        </span>
                        <span
                          style={{
                            fontSize: '0.64rem',
                            fontWeight: 700,
                            padding: '0.08rem 0.3rem',
                            borderRadius: '4px',
                            background: 'rgba(148, 163, 184, 0.2)',
                            color: '#cbd5e1',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {meta.shortLabel}{copies > 1 ? ` ×${copies}` : ''}
                        </span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>

            {/* SAVE / UPDATE PRESET FORM */}
            {showPresetForm && (
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.42rem',
                  paddingTop: '0.4rem',
                  borderTop: '1px solid rgba(129, 140, 248, 0.25)',
                }}
              >
                <input
                  type="text"
                  value={presetNameInput}
                  onChange={(e) => setPresetNameInput(e.target.value)}
                  placeholder="ឈ្មោះគំរូ Print (ឧ. ព្រីនកាត 6 ផ្ទាំង/A4)..."
                  style={{
                    width: '100%',
                    padding: '0.38rem 0.5rem',
                    borderRadius: '6px',
                    borderWidth: '1px',
                    borderStyle: 'solid',
                    borderColor: 'rgba(148, 163, 184, 0.35)',
                    background: '#0f172a',
                    color: '#f8fafc',
                    fontSize: '0.74rem',
                    fontWeight: 600,
                  }}
                />

                <label
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.38rem',
                    fontSize: '0.71rem',
                    color: '#cbd5e1',
                    cursor: 'pointer',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={presetSetAsDefault}
                    onChange={(e) => setPresetSetAsDefault(e.target.checked)}
                  />
                  <span>កំណត់ជាលំនាំដើម (ចូល Print ភ្លាមផ្ទុកគំរូនេះ)</span>
                </label>

                <div style={{ display: 'flex', gap: '0.32rem' }}>
                  <button
                    type="button"
                    disabled={checkedOriginalPageIds.length === 0 || presetSaveStatus === 'saving'}
                    onClick={() => handleSavePreset('new')}
                    style={{
                      flex: 1,
                      padding: '0.38rem 0.5rem',
                      borderRadius: '6px',
                      border: 'none',
                      background:
                        checkedOriginalPageIds.length === 0 ? '#475569' : '#4f46e5',
                      color: '#ffffff',
                      fontSize: '0.72rem',
                      fontWeight: 700,
                      cursor: checkedOriginalPageIds.length === 0 ? 'not-allowed' : 'pointer',
                    }}
                  >
                    {presetSaveStatus === 'saving' ? 'កំពុងរក្សាទុក...' : 'រក្សាទុកគំរូថ្មី'}
                  </button>
                  {activePresetId && (
                    <button
                      type="button"
                      disabled={checkedOriginalPageIds.length === 0 || presetSaveStatus === 'saving'}
                      onClick={() => handleSavePreset('update')}
                      style={{
                        padding: '0.38rem 0.52rem',
                        borderRadius: '6px',
                        borderWidth: '1px',
                        borderStyle: 'solid',
                        borderColor: '#34d399',
                        background: 'rgba(16, 185, 129, 0.18)',
                        color: '#6ee7b7',
                        fontSize: '0.71rem',
                        fontWeight: 700,
                        cursor: checkedOriginalPageIds.length === 0 ? 'not-allowed' : 'pointer',
                        whiteSpace: 'nowrap',
                      }}
                      title="ធ្វើបច្ចុប្បន្នភាពគំរូដែលកំពុងជ្រើស"
                    >
                      រក្សាជំនួស
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* SAVED PRESETS QUICK LIST */}
            {savedPresets.length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.32rem' }}>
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
                        padding: '0.42rem 0.5rem',
                        borderRadius: '7px',
                        borderWidth: '1px',
                        borderStyle: 'solid',
                        borderColor: isActive
                          ? '#818cf8'
                          : 'rgba(148, 163, 184, 0.22)',
                        background: isActive
                          ? 'rgba(99, 102, 241, 0.28)'
                          : 'rgba(15, 23, 42, 0.65)',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '0.35rem',
                      }}
                    >
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div
                          style={{
                            fontSize: '0.74rem',
                            fontWeight: 700,
                            color: '#f8fafc',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '0.28rem',
                          }}
                          title={pr.name}
                        >
                          {pr.isDefault && (
                            <AppIcon name="star" size={11} style={{ color: '#fbbf24' }} />
                          )}
                          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {pr.name}
                          </span>
                        </div>
                        <div style={{ fontSize: '0.65rem', color: '#94a3b8' }}>
                          {pr.selectedPageIds.length} ទំព័រ · ×{totalCopies}
                          {pr.duplexEnabled ? ' · ២ មុខ' : ''}
                          {pr.layoutMode === 'single_original' ? ' · ទំហំដើម' : ' · A4'}
                        </div>
                      </div>

                      <div
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '0.2rem', flexShrink: 0 }}
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => handleQuickPrintPreset(pr)}
                          style={{
                            width: '24px',
                            height: '24px',
                            borderRadius: '5px',
                            border: 'none',
                            background: '#4f46e5',
                            color: '#ffffff',
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            cursor: 'pointer',
                          }}
                          title="ផ្ទុកគំរូនេះ និងព្រីនភ្លាម"
                        >
                          <AppIcon name="printer" size={12} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleDefaultPreset(pr.id)}
                          style={{
                            width: '24px',
                            height: '24px',
                            borderRadius: '5px',
                            borderWidth: '1px',
                            borderStyle: 'solid',
                            borderColor: pr.isDefault
                              ? 'rgba(251, 191, 36, 0.55)'
                              : 'rgba(148, 163, 184, 0.28)',
                            background: pr.isDefault
                              ? 'rgba(251, 191, 36, 0.16)'
                              : 'transparent',
                            color: pr.isDefault ? '#fbbf24' : '#94a3b8',
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            cursor: 'pointer',
                          }}
                          title={pr.isDefault ? 'ដកចេញពីលំនាំដើម' : 'កំណត់ជាលំនាំដើមពេលចូល Print'}
                        >
                          <AppIcon name="star" size={12} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeletePreset(pr.id)}
                          style={{
                            width: '24px',
                            height: '24px',
                            borderRadius: '5px',
                            borderWidth: '1px',
                            borderStyle: 'solid',
                            borderColor: 'rgba(248, 113, 113, 0.3)',
                            background: 'transparent',
                            color: '#f87171',
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            cursor: 'pointer',
                          }}
                          title="លុបគំរូនេះ"
                        >
                          <AppIcon name="trash" size={12} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div style={{ fontSize: '0.68rem', color: '#94a3b8', lineHeight: 1.45 }}>
                ជ្រើសទំព័រពី Dropdown ខាងលើ រៀបចំចំនួន/មុខក្រោយ រួចចុច <strong>«+ រក្សាទុកគំរូ»</strong> ដើម្បីចូលមកព្រីនភ្លាមលើកក្រោយ។
              </div>
            )}
          </div>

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
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
              <span style={{ color: '#94a3b8' }}>ទំហំមើល (Zoom):</span>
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
                <option value="auto">សមល្មម (Auto)</option>
                <option value="0.6">60%</option>
                <option value="0.75">75%</option>
                <option value="0.9">90%</option>
                <option value="1">100%</option>
                <option value="1.2">120%</option>
              </select>
            </div>
          </div>

          {/* Saved Print Pages List & Copies */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', flex: 1 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#cbd5e1' }}>
                ទំព័រដែលបានរក្សាទុក ({pages.length})
              </span>
              <div style={{ display: 'flex', gap: '0.35rem' }}>
                <button
                  type="button"
                  onClick={() => handleToggleAll(true)}
                  style={{ background: 'transparent', border: 'none', color: '#818cf8', fontSize: '0.72rem', fontWeight: 700, cursor: 'pointer' }}
                >
                  ជ្រើសទាំងអស់
                </button>
                <button
                  type="button"
                  onClick={handleResetAllCopies}
                  style={{ background: 'transparent', border: 'none', color: '#94a3b8', fontSize: '0.72rem', fontWeight: 600, cursor: 'pointer' }}
                >
                  Reset ×1
                </button>
              </div>
            </div>

            {pages.map((pg, idx) => {
              const sideChoice: DuplexSideChoice = pageSideMap[pg.id] || 'front';
              const checked = duplexEnabled ? sideChoice !== 'skip' : selectedIds[pg.id] !== false;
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

        {/* RIGHT PREVIEW & PRINTABLE SHEETS CONTAINER */}
        <div
          ref={previewAreaRef}
          style={{
            flex: 1,
            overflow: 'auto',
            padding: isCompactViewport ? '0.65rem 0.45rem' : '1.25rem',
            background: '#334155',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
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
                padding: '3rem',
                color: '#cbd5e1',
                textAlign: 'center',
                fontSize: '0.95rem',
              }}
            >
              សូមធីកជ្រើសទំព័រ Print យ៉ាងតិច ១ នៅផ្នែកខាងឆ្វេង។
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

                                return (
                                  <PrintDocPageRenderer
                                    key={`${slotPage.id}-${slotIdx}`}
                                    page={slotPage}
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
                              <PrintDocPageRenderer page={currentSinglePage} />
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
  );

  return createPortal(modalContent, document.body);
}

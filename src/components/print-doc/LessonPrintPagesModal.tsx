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
  PRINT_TEMPLATE_MAP,
  buildA4TiledSheets,
  buildDuplexA4TiledSheets,
  getA4TilingSpec,
  getPageDimensions,
  normalizePrintPagesList,
} from './printDocTypes';
import PrintDocPageRenderer, { PRINT_DOC_CONTENT_CSS } from './PrintDocPageRenderer';

export interface LessonPrintPagesModalProps {
  isOpen: boolean;
  onClose: () => void;
  postTitle: string;
  postCode?: string;
  pages: LessonPrintPage[];
  onEditPrintPages?: () => void;
}

export default function LessonPrintPagesModal({
  isOpen,
  onClose,
  postTitle,
  postCode,
  pages: rawPages,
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

  const previewAreaRef = useRef<HTMLDivElement | null>(null);
  const sheetsContainerRef = useRef<HTMLDivElement | null>(null);

  const pages = useMemo(() => normalizePrintPagesList(rawPages), [rawPages]);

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

  // Initialize selection, copy counts, duplex side map, and responsive sidebar state when modal opens
  useEffect(() => {
    if (!isOpen) return;
    const nextSel: Record<string, boolean> = {};
    const nextCopies: Record<string, number> = {};
    pages.forEach((p) => {
      nextSel[p.id] = true;
      nextCopies[p.id] = 1;
    });
    setSelectedIds(nextSel);
    setCopiesMap(nextCopies);
    setPageSideMap(buildSmartDefaultSideMap(pages));
    setDuplexEnabled(false);
    setDuplexSideFilter('both');
    setDuplexFlipMode('long_edge');
    setSingleIndex(0);
    setLayoutMode('a4_tiled');
    if (typeof window !== 'undefined') {
      const compact = window.innerWidth < 860;
      setIsCompactViewport(compact);
      setShowControlsPanel(!compact);
    }
  }, [isOpen, pages, buildSmartDefaultSideMap]);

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

  const fileNameBase = useMemo(() => {
    const cleanCode = (postCode || 'lesson').replace(/[^a-zA-Z0-9_-]/g, '');
    const suffix =
      layoutMode === 'single_original' && currentSinglePage
        ? `${currentSinglePage.template}_${safeSingleIdx + 1}`
        : `A4_${tiledSheets.length}p`;
    return `print_${cleanCode}_${suffix}`;
  }, [postCode, layoutMode, currentSinglePage, safeSingleIdx, tiledSheets.length]);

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

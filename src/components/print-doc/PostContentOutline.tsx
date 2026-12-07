"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AppIcon } from '@/components/AppIcons';
import { useBackClose } from '@/utils/useBackClose';
import {
  PostOutlineItem,
  computeActiveOutlineId,
  scanDocumentOutline,
  scrollToIframeOutlineItem,
  scrollToWordOutlineItem,
} from '@/utils/postOutlineExtractor';
import {
  buildOutlineTree,
  collectAllParentOutlineIds,
  flattenVisibleOutlineNodes,
  getDefaultCollapsedOutlineIds,
  toggleOutlineCollapseId,
} from '@/utils/outlineTree';
import OutlineTreeList from './OutlineTreeList';

function areOutlineListsEqual(a: PostOutlineItem[], b: PostOutlineItem[]): boolean {
  if (a === b) return true;
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    const x = a[i];
    const y = b[i];
    if (
      x.id !== y.id ||
      x.domId !== y.domId ||
      x.text !== y.text ||
      x.level !== y.level ||
      x.tagName !== y.tagName ||
      Boolean(x.inferred) !== Boolean(y.inferred)
    ) {
      return false;
    }
  }
  return true;
}

export function OutlineListIcon({ size = 15 }: { size?: number }) {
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

export interface UsePostContentOutlineParams {
  enabled: boolean;
  mode: 'word' | 'html';
  contentKey: string;
  wordContainerRef: React.RefObject<HTMLDivElement | null>;
  iframeRef: React.RefObject<HTMLIFrameElement | null>;
  contentAreaRef: React.RefObject<HTMLDivElement | null>;
  desktopMode: boolean;
  zoomLevel: number;
  topOffset: number;
  viewAsTextMode: boolean;
  onExitViewAsText: () => void;
}

export interface PostContentOutlineController {
  outlineItems: PostOutlineItem[];
  showOutline: boolean;
  setShowOutline: React.Dispatch<React.SetStateAction<boolean>>;
  activeOutlineId: string | null;
  showScrolledFab: boolean;
  rescanOutline: () => void;
  onIframeLoaded: () => void;
  toggleOutline: () => void;
  jumpToItem: (id: string, isMobile: boolean) => void;
}

export function usePostContentOutline({
  enabled,
  mode,
  contentKey,
  wordContainerRef,
  iframeRef,
  contentAreaRef,
  desktopMode,
  zoomLevel,
  topOffset,
  viewAsTextMode,
  onExitViewAsText,
}: UsePostContentOutlineParams): PostContentOutlineController {
  const [outlineItems, setOutlineItems] = useState<PostOutlineItem[]>([]);
  const [showOutline, setShowOutline] = useState(false);
  const [activeOutlineId, setActiveOutlineId] = useState<string | null>(null);
  const [showScrolledFab, setShowScrolledFab] = useState(false);

  const enabledRef = useRef(enabled);
  const modeRef = useRef(mode);
  const viewAsTextRef = useRef(viewAsTextMode);
  const desktopModeRef = useRef(desktopMode);
  const zoomLevelRef = useRef(zoomLevel);
  const topOffsetRef = useRef(topOffset);
  const outlineItemsRef = useRef<PostOutlineItem[]>(outlineItems);
  const iframeTimersRef = useRef<number[]>([]);
  const detachIframeScrollRef = useRef<(() => void) | null>(null);
  const iframeBindSeqRef = useRef(0);
  const pendingMobileJumpCleanupRef = useRef<(() => void) | null>(null);

  enabledRef.current = enabled;
  modeRef.current = mode;
  viewAsTextRef.current = viewAsTextMode;
  desktopModeRef.current = desktopMode;
  zoomLevelRef.current = zoomLevel;
  topOffsetRef.current = topOffset;
  outlineItemsRef.current = outlineItems;

  const clearIframeTimers = useCallback(() => {
    iframeTimersRef.current.forEach((tid) => window.clearTimeout(tid));
    iframeTimersRef.current = [];
  }, []);

  const rescanOutline = useCallback(() => {
    if (typeof window === 'undefined' || !enabledRef.current || viewAsTextRef.current) {
      return;
    }

    let items: PostOutlineItem[] = [];
    if (modeRef.current === 'word') {
      const wordEl = wordContainerRef.current;
      if (wordEl) {
        items = scanDocumentOutline(wordEl, document);
      }
    } else {
      try {
        const iframeDoc = iframeRef.current?.contentDocument || null;
        const root = iframeDoc?.body || iframeDoc;
        if (iframeDoc && root) {
          items = scanDocumentOutline(root, iframeDoc);
        }
      } catch {
        items = [];
      }
    }

    if (!areOutlineListsEqual(outlineItemsRef.current, items)) {
      outlineItemsRef.current = items;
      setOutlineItems(items);
    } else {
      outlineItemsRef.current = items;
    }
    setActiveOutlineId((prev) => {
      if (prev && items.some((it) => it.id === prev)) return prev;
      return items[0]?.id || null;
    });
  }, [iframeRef, wordContainerRef]);

  const syncScrollIndicators = useCallback(() => {
    if (typeof window === 'undefined') return;
    const areaEl = contentAreaRef.current;
    const scrolledDown = window.scrollY > 220 || (areaEl ? areaEl.scrollTop > 180 : false);
    setShowScrolledFab(scrolledDown);

    const items = outlineItemsRef.current;
    if (!enabledRef.current || viewAsTextRef.current || items.length === 0) return;

    const nextActive = computeActiveOutlineId(items, {
      mode: modeRef.current,
      wordContainerEl: wordContainerRef.current,
      iframeEl: iframeRef.current,
      desktopMode: desktopModeRef.current,
      zoomLevel: zoomLevelRef.current,
      thresholdPx: topOffsetRef.current + 68,
    });
    if (nextActive) {
      setActiveOutlineId(nextActive);
    }
  }, [contentAreaRef, iframeRef, wordContainerRef]);

  const attachIframeScrollListener = useCallback(() => {
    detachIframeScrollRef.current?.();
    detachIframeScrollRef.current = null;
    try {
      const iframeWin = iframeRef.current?.contentWindow;
      if (!iframeWin) return;
      let timer: number | null = null;
      const onIframeScroll = () => {
        if (timer !== null) window.clearTimeout(timer);
        timer = window.setTimeout(() => {
          syncScrollIndicators();
        }, 80);
      };
      iframeWin.addEventListener('scroll', onIframeScroll, { passive: true });
      detachIframeScrollRef.current = () => {
        try {
          iframeWin.removeEventListener('scroll', onIframeScroll);
        } catch {
          // ignore
        }
        if (timer !== null) window.clearTimeout(timer);
      };
    } catch {
      // ignore cross-origin restrictions
    }
  }, [iframeRef, syncScrollIndicators]);

  const onIframeLoaded = useCallback(() => {
    clearIframeTimers();
    const seq = ++iframeBindSeqRef.current;
    rescanOutline();
    attachIframeScrollListener();

    // Delayed scans handle dynamic JS-rendered HTML webpage sections
    const t1 = window.setTimeout(() => {
      if (iframeBindSeqRef.current === seq) {
        rescanOutline();
      }
    }, 350);
    const t2 = window.setTimeout(() => {
      if (iframeBindSeqRef.current === seq) {
        rescanOutline();
      }
    }, 1200);
    iframeTimersRef.current = [t1, t2];
  }, [attachIframeScrollListener, clearIframeTimers, rescanOutline]);

  // Scan Word content automatically after render (and clear if disabled)
  useEffect(() => {
    if (!enabled) {
      setOutlineItems([]);
      setActiveOutlineId(null);
      return;
    }
    if (viewAsTextMode) return;
    if (mode === 'word') {
      const rafId = window.requestAnimationFrame(() => {
        rescanOutline();
      });
      return () => window.cancelAnimationFrame(rafId);
    }
  }, [enabled, mode, contentKey, viewAsTextMode, rescanOutline]);

  // Track window & content-area scroll for FAB visibility and active heading highlight
  useEffect(() => {
    if (typeof window === 'undefined') return;
    let timer: number | null = null;
    const onScroll = () => {
      if (timer !== null) window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        syncScrollIndicators();
      }, 80);
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    const areaEl = contentAreaRef.current;
    areaEl?.addEventListener('scroll', onScroll, { passive: true });

    syncScrollIndicators();

    return () => {
      window.removeEventListener('scroll', onScroll);
      areaEl?.removeEventListener('scroll', onScroll);
      if (timer !== null) window.clearTimeout(timer);
    };
  }, [contentAreaRef, syncScrollIndicators, desktopMode, enabled, mode, contentKey]);

  useEffect(() => {
    return () => {
      clearIframeTimers();
      detachIframeScrollRef.current?.();
      detachIframeScrollRef.current = null;
      pendingMobileJumpCleanupRef.current?.();
      pendingMobileJumpCleanupRef.current = null;
    };
  }, [clearIframeTimers]);

  const toggleOutline = useCallback(() => {
    if (viewAsTextRef.current) {
      onExitViewAsText();
      setShowOutline(true);
      if (modeRef.current === 'word') {
        window.setTimeout(() => rescanOutline(), 80);
      }
      return;
    }

    setShowOutline((prev) => {
      const next = !prev;
      if (next) {
        window.requestAnimationFrame(() => rescanOutline());
      }
      return next;
    });
  }, [onExitViewAsText, rescanOutline]);

  const jumpToItem = useCallback(
    (id: string, isMobile: boolean) => {
      if (!id) return;
      pendingMobileJumpCleanupRef.current?.();
      pendingMobileJumpCleanupRef.current = null;

      if (viewAsTextRef.current) {
        onExitViewAsText();
      }

      const matchedItem = outlineItemsRef.current.find((it) => it.id === id);
      const executeScroll = () => {
        if (modeRef.current === 'word') {
          scrollToWordOutlineItem(id, {
            containerEl: wordContainerRef.current,
            contentAreaEl: contentAreaRef.current,
            desktopMode: desktopModeRef.current,
            topOffset: topOffsetRef.current,
            domId: matchedItem?.domId,
            fallbackText: matchedItem?.text,
          });
        } else {
          scrollToIframeOutlineItem(id, {
            iframeEl: iframeRef.current,
            contentAreaEl: contentAreaRef.current,
            desktopMode: desktopModeRef.current,
            zoomLevel: zoomLevelRef.current,
            topOffset: topOffsetRef.current,
            domId: matchedItem?.domId,
            fallbackText: matchedItem?.text,
          });
        }
        setActiveOutlineId(id);
      };

      if (!isMobile || typeof window === 'undefined') {
        executeScroll();
        return;
      }

      // Close drawer first on mobile so `useBackClose` (`history.go(-1)`) finishes before smooth scrolling
      let executed = false;
      let rafId: number | null = null;
      let fallbackTimer: number | null = null;

      const cleanup = () => {
        window.removeEventListener('popstate', onPopState);
        if (rafId !== null) {
          window.cancelAnimationFrame(rafId);
          rafId = null;
        }
        if (fallbackTimer !== null) {
          window.clearTimeout(fallbackTimer);
          fallbackTimer = null;
        }
      };

      const runOnce = () => {
        if (executed) return;
        executed = true;
        cleanup();
        if (pendingMobileJumpCleanupRef.current === cleanup) {
          pendingMobileJumpCleanupRef.current = null;
        }
        executeScroll();
      };

      const onPopState = () => {
        if (rafId !== null) return;
        rafId = window.requestAnimationFrame(runOnce);
      };

      pendingMobileJumpCleanupRef.current = cleanup;
      window.addEventListener('popstate', onPopState);
      fallbackTimer = window.setTimeout(runOnce, 140);
      setShowOutline(false);
    },
    [contentAreaRef, iframeRef, onExitViewAsText, wordContainerRef]
  );

  return {
    outlineItems,
    showOutline,
    setShowOutline,
    activeOutlineId,
    showScrolledFab,
    rescanOutline,
    onIframeLoaded,
    toggleOutline,
    jumpToItem,
  };
}

export function PostOutlineHeaderButton({
  isOpen,
  count,
  isDarkMode,
  onClick,
}: {
  isOpen: boolean;
  count: number;
  isDarkMode: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="btn"
      aria-expanded={isOpen}
      style={{
        padding: '0.35rem 0.72rem',
        background: isOpen ? '#2563eb' : 'rgba(59, 130, 246, 0.14)',
        color: isOpen ? '#ffffff' : isDarkMode ? '#60a5fa' : '#1d4ed8',
        borderWidth: '1px',
        borderStyle: 'solid',
        borderColor: isOpen ? '#2563eb' : 'rgba(59, 130, 246, 0.35)',
        borderRadius: '8px',
        display: 'inline-flex',
        alignItems: 'center',
        gap: '0.34rem',
        fontSize: '0.82rem',
        fontWeight: 700,
        cursor: 'pointer',
        whiteSpace: 'nowrap',
      }}
      title="បើក/បិទមាតិកាមេរៀន (Outline)"
    >
      <OutlineListIcon size={14} />
      <span>Outline</span>
      {count > 0 && (
        <span
          style={{
            fontSize: '0.68rem',
            padding: '0.04rem 0.36rem',
            borderRadius: '999px',
            background: isOpen
              ? 'rgba(255, 255, 255, 0.24)'
              : isDarkMode
              ? 'rgba(96, 165, 250, 0.22)'
              : 'rgba(37, 99, 235, 0.16)',
            color: isOpen ? '#ffffff' : isDarkMode ? '#93c5fd' : '#1d4ed8',
            fontWeight: 800,
          }}
        >
          {count}
        </span>
      )}
    </button>
  );
}

export function PostOutlineQuickButton({
  isOpen,
  count,
  isDarkMode,
  onClick,
}: {
  isOpen: boolean;
  count: number;
  isDarkMode: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="btn"
      aria-expanded={isOpen}
      style={{
        padding: '0.42rem 0.65rem',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '0.3rem',
        background: isOpen ? '#2563eb' : 'var(--bg-secondary)',
        color: isOpen ? '#ffffff' : isDarkMode ? '#93c5fd' : 'var(--text-primary)',
        border: isOpen ? '1px solid #2563eb' : '1px solid var(--border-color)',
        borderRadius: '8px',
        boxShadow: '0 2px 5px rgba(0,0,0,0.12)',
        fontSize: '0.78rem',
        fontWeight: 700,
        cursor: 'pointer',
      }}
      title="មាតិកាមេរៀន (Outline)"
    >
      <OutlineListIcon size={16} />
      <span>Outline</span>
      {count > 0 && (
        <span
          style={{
            fontSize: '0.66rem',
            padding: '0.03rem 0.32rem',
            borderRadius: '999px',
            background: isOpen ? 'rgba(255, 255, 255, 0.24)' : 'rgba(59, 130, 246, 0.15)',
            color: isOpen ? '#ffffff' : isDarkMode ? '#60a5fa' : '#2563eb',
            fontWeight: 800,
          }}
        >
          {count}
        </span>
      )}
    </button>
  );
}

export function PostOutlineScrolledFab({
  visible,
  isOpen,
  count,
  isMobile,
  onClick,
}: {
  visible: boolean;
  isOpen: boolean;
  count: number;
  isMobile: boolean;
  onClick: () => void;
}) {
  const [portalTarget, setPortalTarget] = useState<Element | null>(null);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const syncTarget = () => {
      setPortalTarget(document.fullscreenElement || document.body);
    };
    syncTarget();
    document.addEventListener('fullscreenchange', syncTarget);
    return () => document.removeEventListener('fullscreenchange', syncTarget);
  }, []);

  if (!visible || isOpen || !portalTarget) return null;

  return createPortal(
    <button
      type="button"
      onClick={onClick}
      style={{
        position: 'fixed',
        right: '1rem',
        bottom: isMobile ? '5.25rem' : '1.5rem',
        zIndex: 10040,
        display: 'inline-flex',
        alignItems: 'center',
        gap: '0.4rem',
        padding: '0.55rem 0.85rem',
        borderRadius: '999px',
        border: '1px solid rgba(255, 255, 255, 0.22)',
        background: '#2563eb',
        color: '#ffffff',
        boxShadow: '0 8px 24px rgba(37, 99, 235, 0.38)',
        fontSize: '0.82rem',
        fontWeight: 700,
        cursor: 'pointer',
      }}
      title="បើកមាតិកា (Outline)"
    >
      <OutlineListIcon size={15} />
      <span>Outline</span>
      {count > 0 && (
        <span
          style={{
            fontSize: '0.7rem',
            padding: '0.05rem 0.4rem',
            borderRadius: '999px',
            background: 'rgba(255, 255, 255, 0.24)',
            color: '#ffffff',
            fontWeight: 800,
          }}
        >
          {count}
        </span>
      )}
    </button>,
    portalTarget
  );
}

const ALL_OUTLINE_LEVELS = [0, 1, 2, 3, 4, 5, 6];

function getOutlineLevelBadge(item: PostOutlineItem): string {
  if (item.inferred) return '§';
  if (item.level === 0) return 'Title';
  return `H${item.level}`;
}

function getLevelOptionLabel(level: number): string {
  if (level === 0) return 'Title';
  return `H${level}`;
}

export interface PostContentOutlineDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  items: PostOutlineItem[];
  activeId: string | null;
  onSelectItem: (id: string) => void;
  onRescan: () => void;
  isDarkMode: boolean;
  isMobile: boolean;
  mode: 'word' | 'html';
}

export function PostContentOutlineDrawer({
  isOpen,
  onClose,
  items,
  activeId,
  onSelectItem,
  onRescan,
  isDarkMode,
  isMobile,
  mode,
}: PostContentOutlineDrawerProps) {
  useBackClose(isOpen, onClose, 'post-outline-drawer');

  const [portalTarget, setPortalTarget] = useState<Element | null>(null);
  const [searchText, setSearchText] = useState('');
  const [selectedLevels, setSelectedLevels] = useState<number[]>(ALL_OUTLINE_LEVELS);
  const [showLevelDropdown, setShowLevelDropdown] = useState(false);
  const levelDropdownRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const syncTarget = () => {
      setPortalTarget(document.fullscreenElement || document.body);
    };
    syncTarget();
    document.addEventListener('fullscreenchange', syncTarget);
    return () => document.removeEventListener('fullscreenchange', syncTarget);
  }, []);

  useEffect(() => {
    if (!isOpen) {
      setShowLevelDropdown(false);
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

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

  const levelCounts = useMemo(() => {
    const counts: Record<number, number> = {};
    for (const item of items) {
      counts[item.level] = (counts[item.level] || 0) + 1;
    }
    return counts;
  }, [items]);

  const availableLevels = useMemo(() => {
    const levels: number[] = [];
    if ((levelCounts[0] || 0) > 0) levels.push(0);
    const maxFound = items.reduce((m, item) => Math.max(m, item.level), 3);
    const upper = Math.min(6, Math.max(3, maxFound));
    for (let lv = 1; lv <= upper; lv++) {
      levels.push(lv);
    }
    return levels;
  }, [items, levelCounts]);

  const selectedLevelSet = useMemo(() => new Set(selectedLevels), [selectedLevels]);

  const levelFilteredItems = useMemo(
    () => items.filter((item) => selectedLevelSet.has(item.level)),
    [items, selectedLevelSet]
  );

  const normalizedSearch = searchText.trim().toLowerCase();

  const outlineTree = useMemo(
    () => buildOutlineTree(levelFilteredItems),
    [levelFilteredItems]
  );

  const allParentIds = useMemo(
    () => collectAllParentOutlineIds(outlineTree),
    [outlineTree]
  );

  const outlineTreeKey = useMemo(
    () => levelFilteredItems.map((it) => `${it.id}:${it.level}`).join('|'),
    [levelFilteredItems]
  );

  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(() =>
    getDefaultCollapsedOutlineIds(outlineTree)
  );

  useEffect(() => {
    setCollapsedIds(getDefaultCollapsedOutlineIds(outlineTree));
    // Intentionally keyed by outlineTreeKey so scroll highlight changes don't reset user toggles
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [outlineTreeKey]);

  const visibleRows = useMemo(
    () => flattenVisibleOutlineNodes(outlineTree, collapsedIds, activeId, searchText),
    [outlineTree, collapsedIds, activeId, searchText]
  );

  const allParentsCollapsed = useMemo(
    () =>
      allParentIds.size > 0 &&
      Array.from(allParentIds).every((id) => collapsedIds.has(id)),
    [allParentIds, collapsedIds]
  );

  const selectedLevelSummary = useMemo(() => {
    const activeInAvail = availableLevels.filter((lv) => selectedLevelSet.has(lv));
    if (activeInAvail.length === 0) return 'គ្មាន';
    if (activeInAvail.length === availableLevels.length) return 'គ្រប់កម្រិត';
    return activeInAvail.map(getLevelOptionLabel).join(', ');
  }, [availableLevels, selectedLevelSet]);

  const hasInferred = useMemo(() => items.some((it) => Boolean(it.inferred)), [items]);

  if (!isOpen || !portalTarget) return null;

  const panelBg = 'var(--modal-bg, var(--card-bg, var(--bg-secondary)))';
  const headerBg = 'var(--bg-secondary, var(--main-bg))';

  const toggleLevel = (lv: number) => {
    setSelectedLevels((prev) =>
      prev.includes(lv) ? prev.filter((x) => x !== lv) : [...prev, lv].sort((a, b) => a - b)
    );
  };

  const drawerContent = (
    <aside
      aria-label="មាតិកាមេរៀន Outline"
      style={
        isMobile
          ? {
              position: 'fixed',
              left: 0,
              right: 0,
              bottom: 0,
              maxHeight: '74vh',
              zIndex: 10050,
              background: panelBg,
              borderTop: '1px solid var(--border-color)',
              borderTopLeftRadius: '18px',
              borderTopRightRadius: '18px',
              boxShadow: '0 -12px 36px rgba(15, 23, 42, 0.28)',
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden',
            }
          : {
              position: 'fixed',
              top: '4.5rem',
              right: '1rem',
              bottom: '1rem',
              width: '310px',
              maxWidth: 'calc(100vw - 2rem)',
              zIndex: 10050,
              background: panelBg,
              border: '1px solid var(--border-color)',
              borderRadius: '14px',
              boxShadow: '0 14px 40px rgba(15, 23, 42, 0.24)',
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden',
            }
      }
    >
      {/* Mobile drag indicator */}
      {isMobile && (
        <div
          style={{
            display: 'flex',
            justifyContent: 'center',
            paddingTop: '0.45rem',
            paddingBottom: '0.15rem',
            background: headerBg,
          }}
        >
          <div
            style={{
              width: '36px',
              height: '4px',
              borderRadius: '999px',
              background: 'var(--border-color)',
            }}
          />
        </div>
      )}

      {/* Drawer Header */}
      <div
        style={{
          padding: '0.62rem 0.72rem',
          borderBottom: '1px solid var(--border-color)',
          background: headerBg,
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
            gap: '0.38rem',
            fontWeight: 800,
            fontSize: '0.86rem',
            color: 'var(--text-primary)',
            minWidth: 0,
          }}
        >
          <OutlineListIcon size={15} />
          <span style={{ whiteSpace: 'nowrap' }}>
            មាតិកា ({normalizedSearch ? visibleRows.length : levelFilteredItems.length})
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
          {/* Collapse All / Expand All Toggle */}
          {allParentIds.size > 0 && !normalizedSearch && (
            <button
              type="button"
              onClick={() =>
                setCollapsedIds(allParentsCollapsed ? new Set() : new Set(allParentIds))
              }
              style={{
                height: '26px',
                padding: '0 0.45rem',
                borderRadius: '7px',
                border: '1px solid var(--border-color)',
                background: panelBg,
                color: isDarkMode ? '#60a5fa' : '#1d4ed8',
                fontSize: '0.7rem',
                fontWeight: 700,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.2rem',
                whiteSpace: 'nowrap',
              }}
              title={allParentsCollapsed ? 'បង្ហាញកូនទាំងអស់' : 'លាក់កូនទាំងអស់'}
            >
              <span>{allParentsCollapsed ? 'ពង្រីក' : 'បង្រួម'}</span>
            </button>
          )}

          {/* Level Filter Dropdown */}
          {items.length > 0 && (
            <div ref={levelDropdownRef} style={{ position: 'relative' }}>
              <button
                type="button"
                onClick={() => setShowLevelDropdown((v) => !v)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.24rem',
                  padding: '0.26rem 0.48rem',
                  borderRadius: '7px',
                  border: showLevelDropdown
                    ? '1px solid #2563eb'
                    : '1px solid var(--border-color)',
                  background: panelBg,
                  color: 'var(--text-primary)',
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  maxWidth: '108px',
                }}
                title="ជ្រើសកម្រិតចំណងជើង"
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
                    transition: 'transform 0.15s ease',
                  }}
                />
              </button>

              {showLevelDropdown && (
                <div
                  style={{
                    position: 'absolute',
                    top: 'calc(100% + 5px)',
                    right: 0,
                    width: '200px',
                    background: panelBg,
                    border: '1px solid var(--border-color)',
                    borderRadius: '10px',
                    boxShadow: '0 10px 28px rgba(15, 23, 42, 0.25)',
                    padding: '0.45rem',
                    zIndex: 60,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.22rem',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '0.15rem 0.25rem 0.32rem',
                      borderBottom: '1px solid var(--border-color)',
                      marginBottom: '0.12rem',
                    }}
                  >
                    <span style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                      កម្រិតចំណងជើង
                    </span>
                    <div style={{ display: 'flex', gap: '0.4rem' }}>
                      <button
                        type="button"
                        onClick={() => setSelectedLevels(ALL_OUTLINE_LEVELS)}
                        style={{
                          border: 'none',
                          background: 'transparent',
                          color: isDarkMode ? '#60a5fa' : '#2563eb',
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
                        onClick={() => setSelectedLevels([])}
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

                  {availableLevels.map((lv) => {
                    const checked = selectedLevelSet.has(lv);
                    const count = levelCounts[lv] || 0;
                    return (
                      <label
                        key={lv}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '0.4rem',
                          padding: '0.3rem 0.4rem',
                          borderRadius: '6px',
                          background: checked ? 'rgba(59, 130, 246, 0.12)' : 'transparent',
                          cursor: 'pointer',
                          fontSize: '0.78rem',
                          fontWeight: 600,
                          color: 'var(--text-primary)',
                        }}
                      >
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem' }}>
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleLevel(lv)}
                            style={{
                              width: '14px',
                              height: '14px',
                              accentColor: '#2563eb',
                              cursor: 'pointer',
                              margin: 0,
                            }}
                          />
                          <span>{getLevelOptionLabel(lv)}</span>
                        </span>
                        <span
                          style={{
                            fontSize: '0.7rem',
                            fontWeight: 700,
                            padding: '0.04rem 0.38rem',
                            borderRadius: '999px',
                            background: headerBg,
                            color: count > 0 ? 'var(--text-secondary)' : 'var(--text-muted)',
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

          {/* Rescan Button */}
          <button
            type="button"
            onClick={onRescan}
            style={{
              padding: '0.28rem',
              borderRadius: '7px',
              border: '1px solid var(--border-color)',
              background: panelBg,
              color: 'var(--text-secondary)',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
            title="ស្កេនមាតិកាម្តងទៀត"
          >
            <AppIcon name="refresh-cw" size={14} />
          </button>

          {/* Close Button */}
          <button
            type="button"
            onClick={onClose}
            style={{
              padding: '0.28rem',
              borderRadius: '7px',
              border: '1px solid var(--border-color)',
              background: panelBg,
              color: 'var(--text-secondary)',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
            title="បិទ Outline"
          >
            <AppIcon name="x" size={14} />
          </button>
        </div>
      </div>

      {/* Subtle notice when inferred headings are active */}
      {hasInferred && (
        <div
          style={{
            padding: '0.32rem 0.72rem',
            background: isDarkMode ? 'rgba(59, 130, 246, 0.14)' : 'rgba(59, 130, 246, 0.08)',
            borderBottom: '1px solid var(--border-color)',
            color: isDarkMode ? '#93c5fd' : '#1d4ed8',
            fontSize: '0.72rem',
            fontWeight: 700,
            display: 'flex',
            alignItems: 'center',
            gap: '0.35rem',
          }}
        >
          <AppIcon name="sparkles" size={12} />
          <span>ស្វែងរកចំណុចស្វ័យប្រវត្តិ ({mode === 'html' ? 'HTML' : 'Word'})</span>
        </div>
      )}

      {/* Search input when outline has multiple entries */}
      {items.length > 5 && (
        <div
          style={{
            padding: '0.45rem 0.65rem',
            borderBottom: '1px solid var(--border-color)',
            background: panelBg,
            position: 'relative',
          }}
        >
          <input
            type="text"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            placeholder="ស្វែងរកចំណុចក្នុងមេរៀន..."
            style={{
              width: '100%',
              padding: '0.38rem 1.85rem 0.38rem 0.6rem',
              borderRadius: '8px',
              border: '1px solid var(--border-color)',
              background: headerBg,
              color: 'var(--text-primary)',
              fontSize: '0.8rem',
              outline: 'none',
              boxSizing: 'border-box',
            }}
          />
          {searchText && (
            <button
              type="button"
              onClick={() => setSearchText('')}
              style={{
                position: 'absolute',
                right: '0.95rem',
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

      {/* Scrollable Outline Items */}
      <div
        style={{
          flex: 1,
          overflowY: 'auto',
          padding: '0.5rem',
          background: panelBg,
        }}
      >
        {visibleRows.length === 0 ? (
          <div
            style={{
              padding: '1.25rem 0.75rem',
              textAlign: 'center',
              color: 'var(--text-secondary)',
              fontSize: '0.8rem',
              lineHeight: 1.6,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: '0.6rem',
            }}
          >
            <span>
              {normalizedSearch
                ? 'រកមិនឃើញចំណងជើងដែលត្រូវគ្នាទេ។'
                : items.length > 0 && levelFilteredItems.length === 0
                ? 'មិនមានចំណងជើងសម្រាប់កម្រិតដែលបានជ្រើសទេ។'
                : 'មិនទាន់រកឃើញចំណងជើង (Heading ឬចំណុចសំខាន់) ក្នុងមេរៀននេះទេ។'}
            </span>

            {items.length > 0 && levelFilteredItems.length === 0 ? (
              <button
                type="button"
                onClick={() => setSelectedLevels(ALL_OUTLINE_LEVELS)}
                style={{
                  padding: '0.35rem 0.75rem',
                  borderRadius: '8px',
                  border: '1px solid rgba(59, 130, 246, 0.35)',
                  background: 'rgba(59, 130, 246, 0.12)',
                  color: isDarkMode ? '#60a5fa' : '#2563eb',
                  fontSize: '0.76rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                បង្ហាញគ្រប់កម្រិត
              </button>
            ) : (
              <button
                type="button"
                onClick={onRescan}
                style={{
                  padding: '0.35rem 0.75rem',
                  borderRadius: '8px',
                  border: '1px solid rgba(59, 130, 246, 0.35)',
                  background: 'rgba(59, 130, 246, 0.12)',
                  color: isDarkMode ? '#60a5fa' : '#2563eb',
                  fontSize: '0.76rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.3rem',
                }}
              >
                <AppIcon name="refresh-cw" size={13} />
                <span>ស្កេនម្តងទៀត</span>
              </button>
            )}
          </div>
        ) : (
          <OutlineTreeList
            rows={visibleRows}
            getLevelBadge={getOutlineLevelBadge}
            onJump={(item) => onSelectItem(item.id)}
            onToggleCollapse={(id) =>
              setCollapsedIds((prev) => toggleOutlineCollapseId(prev, id))
            }
            isDarkMode={isDarkMode}
            isMobile={isMobile}
          />
        )}
      </div>
    </aside>
  );

  return createPortal(
    <>
      {isMobile && (
        <div
          onClick={onClose}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 10048,
            background: 'rgba(15, 23, 42, 0.45)',
            backdropFilter: 'blur(2px)',
          }}
        />
      )}
      {drawerContent}
    </>,
    portalTarget
  );
}

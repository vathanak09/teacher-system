"use client";

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';

const EXCLUDED_SELECTOR = [
  '[data-no-sticky-header="true"]',
  '.print-custom-scope',
  '#payment-print-portal-root',
  '.receipt-a4-sheet',
  '.bsis-print-doc-editor',
  '.bsis-print-doc-content',
  '.post-read-modal',
  '.settings-modal',
  '[role="dialog"]',
].join(',');

function shouldSkipTable(table: HTMLTableElement, scopeRoot: HTMLElement): boolean {
  if (!table.isConnected || table.offsetParent === null) return true;
  if (table.closest(EXCLUDED_SELECTOR)) return true;

  let cur: HTMLElement | null = table.parentElement;
  while (cur && cur !== scopeRoot && cur !== document.body) {
    const cs = window.getComputedStyle(cur);
    if (cs.position === 'fixed') return true;
    // Skip tables nested inside an intentional bounded vertical scroll container (e.g. modal body)
    // Horizontal-only wrappers (`overflow-x: auto`, maxHeight: none) always pass cleanly.
    if (
      (cs.overflowY === 'auto' || cs.overflowY === 'scroll') &&
      cs.maxHeight !== 'none' &&
      cur.scrollHeight > cur.clientHeight + 8
    ) {
      return true;
    }
    cur = cur.parentElement;
  }
  return false;
}

function clearStickyState(thead: HTMLTableSectionElement): void {
  if (thead.hasAttribute('data-sticky-active')) {
    thead.removeAttribute('data-sticky-active');
    thead.style.removeProperty('--bsis-sticky-y');
  }
}

function ensureCornerMarkers(thead: HTMLTableSectionElement): void {
  const thList = thead.querySelectorAll<HTMLTableCellElement>('th');
  const countStr = String(thList.length);
  if (thead.dataset.stickyThCount === countStr) return;
  thead.dataset.stickyThCount = countStr;

  // Temporarily clear active state while measuring native sticky-left columns
  const wasActive = thead.hasAttribute('data-sticky-active');
  if (wasActive) thead.removeAttribute('data-sticky-active');

  thList.forEach((th) => {
    const pos = window.getComputedStyle(th).position;
    if (pos === 'sticky' || th.classList.contains('pay-student-col')) {
      th.setAttribute('data-sticky-corner', 'true');
    } else if (th.hasAttribute('data-sticky-corner')) {
      th.removeAttribute('data-sticky-corner');
    }
  });

  if (wasActive) thead.setAttribute('data-sticky-active', 'true');
}

function getViewportStickyTop(): number {
  if (typeof window === 'undefined') return 0;
  // On mobile (<= 768px), respect visible auto-hiding .mobile-header
  if (window.innerWidth <= 768) {
    const mobileHeader = document.querySelector('.mobile-header') as HTMLElement | null;
    if (mobileHeader && !mobileHeader.classList.contains('bars-hidden')) {
      const rect = mobileHeader.getBoundingClientRect();
      if (rect.height > 0 && rect.bottom > 0) {
        return Math.round(rect.bottom);
      }
    }
    return 0;
  }
  // On desktop, sit flush underneath the sticky Chrome-style Header Bookmark Bar when active
  const desktopBookmarkBar = document.querySelector(
    '.desktop-bookmark-bar[data-sticky-bar="true"]'
  ) as HTMLElement | null;
  if (desktopBookmarkBar && desktopBookmarkBar.offsetParent !== null) {
    const rect = desktopBookmarkBar.getBoundingClientRect();
    if (rect.height > 0 && rect.bottom > 0) {
      return Math.round(rect.bottom);
    }
  }
  return 0;
}

/**
 * Automatically freezes table <thead> rows across all dashboard pages the instant
 * the header reaches the top edge of the viewport during full-page scrolling,
 * and smoothly un-freezes when scrolling back up to reveal page controls above.
 *
 * Translating <th> cells via a CSS variable on <thead> preserves:
 *  - Full horizontal scrolling (`overflow-x: auto`) with zero lag
 *  - Native sticky-left columns (`ឈ្មោះសិស្ស`) at the top-left intersection
 *  - All interactive controls inside <thead> (sort, checkboxes, toggles, resize handles)
 */
export default function DashboardStickyTableHeaders() {
  const pathname = usePathname();

  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;

    let rafId: number | null = null;
    let transitionEndTime = 0;
    let isPrinting = false;

    const updateAllTables = () => {
      rafId = null;
      const scopeRoot = document.querySelector('.dashboard-content') as HTMLElement | null;
      if (!scopeRoot) return;

      const tables = scopeRoot.querySelectorAll<HTMLTableElement>('table');
      if (isPrinting) {
        tables.forEach((t) => {
          const thead = t.tHead;
          if (thead) clearStickyState(thead);
        });
        return;
      }

      const stickyTop = getViewportStickyTop();

      tables.forEach((table) => {
        const thead = table.tHead;
        if (!thead) return;

        if (shouldSkipTable(table, scopeRoot)) {
          clearStickyState(thead);
          return;
        }

        const tbody = table.tBodies[0];
        if (!tbody || tbody.rows.length === 0) {
          clearStickyState(thead);
          return;
        }

        const theadRect = thead.getBoundingClientRect();
        const tableRect = table.getBoundingClientRect();
        const theadHeight = theadRect.height;

        if (theadHeight <= 0 || tableRect.height <= theadHeight + 12) {
          clearStickyState(thead);
          return;
        }

        const rawOffset = stickyTop - theadRect.top;
        const maxOffset = Math.max(0, tableRect.bottom - theadRect.top - theadHeight);

        if (rawOffset > 0.5 && maxOffset > 0) {
          ensureCornerMarkers(thead);
          const offset = Math.min(rawOffset, maxOffset);
          thead.setAttribute('data-sticky-active', 'true');
          thead.style.setProperty('--bsis-sticky-y', `${offset.toFixed(1)}px`);
        } else {
          clearStickyState(thead);
        }
      });

      // Keep syncing smoothly while mobile header animates in/out
      if (performance.now() < transitionEndTime) {
        rafId = window.requestAnimationFrame(updateAllTables);
      }
    };

    const scheduleUpdate = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(updateAllTables);
    };

    const scheduleMobileTransitionSync = () => {
      transitionEndTime = performance.now() + 340;
      scheduleUpdate();
    };

    const onBeforePrint = () => {
      isPrinting = true;
      updateAllTables();
    };
    const onAfterPrint = () => {
      isPrinting = false;
      scheduleUpdate();
    };

    window.addEventListener('scroll', scheduleUpdate, { passive: true });
    window.addEventListener('resize', scheduleUpdate, { passive: true });
    window.addEventListener('beforeprint', onBeforePrint);
    window.addEventListener('afterprint', onAfterPrint);

    // Watch DOM changes inside dashboard content (tab switches, filters, async loads)
    const scopeRoot = document.querySelector('.dashboard-content');
    let contentObserver: MutationObserver | null = null;
    if (scopeRoot && typeof MutationObserver !== 'undefined') {
      contentObserver = new MutationObserver(() => scheduleUpdate());
      contentObserver.observe(scopeRoot, { childList: true, subtree: true });
    }

    // Watch mobile header auto-hide class toggle so frozen table header tracks it smoothly
    const mobileHeader = document.querySelector('.mobile-header');
    let mobileHeaderObserver: MutationObserver | null = null;
    if (mobileHeader && typeof MutationObserver !== 'undefined') {
      mobileHeaderObserver = new MutationObserver(() => scheduleMobileTransitionSync());
      mobileHeaderObserver.observe(mobileHeader, {
        attributes: true,
        attributeFilter: ['class'],
      });
    }

    // Initial sync after mount/route change
    scheduleUpdate();
    const lateTimer = window.setTimeout(scheduleUpdate, 250);

    return () => {
      window.clearTimeout(lateTimer);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', scheduleUpdate);
      window.removeEventListener('resize', scheduleUpdate);
      window.removeEventListener('beforeprint', onBeforePrint);
      window.removeEventListener('afterprint', onAfterPrint);
      if (contentObserver) contentObserver.disconnect();
      if (mobileHeaderObserver) mobileHeaderObserver.disconnect();

      // Clean up any active transforms on unmount
      const root = document.querySelector('.dashboard-content');
      if (root) {
        root.querySelectorAll<HTMLTableSectionElement>('thead[data-sticky-active="true"]').forEach(clearStickyState);
      }
    };
  }, [pathname]);

  return null;
}

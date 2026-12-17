"use client";

import React, { useEffect, useRef, useState } from 'react';

export interface TopSyncedScrollTableProps {
  children: React.ReactNode;
  onScroll?: React.UIEventHandler<HTMLDivElement>;
  className?: string;
  style?: React.CSSProperties;
  /** Optional class applied to the bordered card wrapper around the table */
  cardClassName?: string;
  /** Optional style applied to the bordered card wrapper around the table */
  cardStyle?: React.CSSProperties;
}

interface BarRectState {
  visible: boolean;
  top: number;
  left: number;
  width: number;
  contentWidth: number;
}

/**
 * Renders a synchronized horizontal scrollbar pinned RIGHT BELOW the table's `<thead>`
 * and keeps it visible & synced even while `DashboardStickyTableHeaders` freezes the
 * table header at the top of the viewport during vertical scrolling.
 */
export default function TopSyncedScrollTable({
  children,
  onScroll,
  className = 'table-responsive',
  style,
  cardClassName,
  cardStyle,
}: TopSyncedScrollTableProps) {
  const barRef = useRef<HTMLDivElement | null>(null);
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const syncingRef = useRef<'bar' | 'body' | null>(null);
  const [barRect, setBarRect] = useState<BarRectState>({
    visible: false,
    top: 0,
    left: 0,
    width: 0,
    contentWidth: 0,
  });

  useEffect(() => {
    const bodyEl = bodyRef.current;
    if (!bodyEl || typeof window === 'undefined') return;

    let rafId: number | null = null;

    const measure = () => {
      rafId = null;
      if (!bodyEl.isConnected) return;

      const sw = bodyEl.scrollWidth;
      const cw = bodyEl.clientWidth;
      const hasOverflow = sw > cw + 2;

      if (!hasOverflow) {
        setBarRect((prev) =>
          prev.visible || prev.contentWidth !== sw
            ? { visible: false, top: 0, left: 0, width: 0, contentWidth: sw }
            : prev
        );
        return;
      }

      const tableEl = bodyEl.querySelector('table');
      const theadEl = tableEl?.tHead;
      const headerCell = theadEl?.querySelector('th') || theadEl;
      const bodyBox = bodyEl.getBoundingClientRect();

      if (!headerCell || bodyBox.width <= 0) {
        setBarRect((prev) => (prev.visible ? { ...prev, visible: false } : prev));
        return;
      }

      // `getBoundingClientRect()` on a <th> inside <thead> automatically reflects
      // both normal scroll position AND the sticky `--bsis-sticky-y` transform when frozen!
      const headerBox = headerCell.getBoundingClientRect();
      const barTop = Math.round(headerBox.bottom);
      const barLeft = Math.round(bodyBox.left);
      const barWidth = Math.round(bodyBox.width);

      // Hide when the table header is off-screen or scrolled past the bottom of the table
      const isVisible =
        headerBox.height > 0 &&
        barTop >= 0 &&
        barTop < window.innerHeight - 16 &&
        bodyBox.bottom > barTop + 20;

      setBarRect((prev) => {
        if (
          prev.visible === isVisible &&
          prev.top === barTop &&
          prev.left === barLeft &&
          prev.width === barWidth &&
          prev.contentWidth === sw
        ) {
          return prev;
        }
        return {
          visible: isVisible,
          top: barTop,
          left: barLeft,
          width: barWidth,
          contentWidth: sw,
        };
      });

      // Keep bar scrollLeft aligned after visibility / layout changes
      if (barRef.current && syncingRef.current !== 'bar') {
        barRef.current.scrollLeft = bodyEl.scrollLeft;
      }
    };

    const scheduleMeasure = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(measure);
    };

    measure();

    const ro = new ResizeObserver(scheduleMeasure);
    ro.observe(bodyEl);
    if (bodyEl.firstElementChild) {
      ro.observe(bodyEl.firstElementChild);
    }

    const mo = new MutationObserver(scheduleMeasure);
    mo.observe(bodyEl, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['style', 'class', 'data-sticky-active'],
    });

    window.addEventListener('scroll', scheduleMeasure, { passive: true });
    window.addEventListener('resize', scheduleMeasure);
    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      ro.disconnect();
      mo.disconnect();
      window.removeEventListener('scroll', scheduleMeasure);
      window.removeEventListener('resize', scheduleMeasure);
    };
  }, []);

  const handleBarScroll = () => {
    const barEl = barRef.current;
    const bodyEl = bodyRef.current;
    if (!barEl || !bodyEl) return;
    if (syncingRef.current === 'body') {
      syncingRef.current = null;
      return;
    }
    syncingRef.current = 'bar';
    bodyEl.scrollLeft = barEl.scrollLeft;
    window.requestAnimationFrame(() => {
      if (syncingRef.current === 'bar') syncingRef.current = null;
    });
  };

  const handleBodyScroll: React.UIEventHandler<HTMLDivElement> = (e) => {
    const barEl = barRef.current;
    const bodyEl = e.currentTarget;
    if (barEl && syncingRef.current !== 'bar') {
      syncingRef.current = 'body';
      barEl.scrollLeft = bodyEl.scrollLeft;
      window.requestAnimationFrame(() => {
        if (syncingRef.current === 'body') syncingRef.current = null;
      });
    }
    onScroll?.(e);
  };

  const hasOverflow = barRect.contentWidth > 0 && barRect.width > 0 && barRect.contentWidth > barRect.width + 2;

  const bodyContainer = (
    <div
      ref={bodyRef}
      className={`${className}${hasOverflow ? ' has-below-header-scrollbar' : ''}`}
      style={{ overflowX: 'auto', ...style }}
      onScroll={handleBodyScroll}
    >
      {children}
    </div>
  );

  return (
    <>
      {cardClassName || cardStyle ? (
        <div className={cardClassName} style={cardStyle}>
          {bodyContainer}
        </div>
      ) : (
        bodyContainer
      )}

      {barRect.visible && (
        <div
          ref={barRef}
          onScroll={handleBarScroll}
          className="top-sync-scrollbar below-header-sync-scrollbar no-print"
          aria-label="របាររំកិលតារាងផ្ដេកក្រោមក្បាលតារាង"
          style={{
            position: 'fixed',
            top: `${barRect.top}px`,
            left: `${barRect.left}px`,
            width: `${barRect.width}px`,
            zIndex: 35,
            overflowX: 'auto',
            overflowY: 'hidden',
            boxSizing: 'border-box',
          }}
        >
          <div style={{ width: `${barRect.contentWidth}px`, height: '1px' }} />
        </div>
      )}
    </>
  );
}

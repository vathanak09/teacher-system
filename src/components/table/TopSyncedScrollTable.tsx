"use client";

import React, { useEffect, useRef, useState } from 'react';

export interface TopSyncedScrollTableProps {
  children: React.ReactNode;
  onScroll?: React.UIEventHandler<HTMLDivElement>;
  className?: string;
  style?: React.CSSProperties;
  /** Optional class applied to the bordered card wrapper BELOW the outer top scrollbar */
  cardClassName?: string;
  /** Optional style applied to the bordered card wrapper BELOW the outer top scrollbar */
  cardStyle?: React.CSSProperties;
}

/**
 * Renders a synchronized horizontal scrollbar OUTSIDE (above) the table card/header
 * so wide tables can be scrolled cleanly from the top without intruding on the table header.
 */
export default function TopSyncedScrollTable({
  children,
  onScroll,
  className = 'table-responsive',
  style,
  cardClassName,
  cardStyle,
}: TopSyncedScrollTableProps) {
  const topBarRef = useRef<HTMLDivElement | null>(null);
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const syncingRef = useRef<'top' | 'body' | null>(null);
  const [contentWidth, setContentWidth] = useState(0);
  const [hasHorizontalOverflow, setHasHorizontalOverflow] = useState(false);

  useEffect(() => {
    const bodyEl = bodyRef.current;
    if (!bodyEl) return;

    const measure = () => {
      const sw = bodyEl.scrollWidth;
      const cw = bodyEl.clientWidth;
      setContentWidth(sw);
      setHasHorizontalOverflow(sw > cw + 2);
    };

    measure();

    const ro = new ResizeObserver(() => measure());
    ro.observe(bodyEl);
    if (bodyEl.firstElementChild) {
      ro.observe(bodyEl.firstElementChild);
    }

    const mo = new MutationObserver(() => {
      window.requestAnimationFrame(measure);
    });
    mo.observe(bodyEl, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['style', 'class'],
    });

    window.addEventListener('resize', measure);
    return () => {
      ro.disconnect();
      mo.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, []);

  const handleTopScroll = () => {
    const topEl = topBarRef.current;
    const bodyEl = bodyRef.current;
    if (!topEl || !bodyEl) return;
    if (syncingRef.current === 'body') {
      syncingRef.current = null;
      return;
    }
    syncingRef.current = 'top';
    bodyEl.scrollLeft = topEl.scrollLeft;
    window.requestAnimationFrame(() => {
      if (syncingRef.current === 'top') syncingRef.current = null;
    });
  };

  const handleBodyScroll: React.UIEventHandler<HTMLDivElement> = (e) => {
    const topEl = topBarRef.current;
    const bodyEl = e.currentTarget;
    if (topEl && syncingRef.current !== 'top') {
      syncingRef.current = 'body';
      topEl.scrollLeft = bodyEl.scrollLeft;
      window.requestAnimationFrame(() => {
        if (syncingRef.current === 'body') syncingRef.current = null;
      });
    }
    onScroll?.(e);
  };

  const bodyContainer = (
    <div
      ref={bodyRef}
      className={className}
      style={{ overflowX: 'auto', ...style }}
      onScroll={handleBodyScroll}
    >
      {children}
    </div>
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
      {hasHorizontalOverflow && (
        <div
          ref={topBarRef}
          onScroll={handleTopScroll}
          className="top-sync-scrollbar no-print"
          aria-label="របាររំកិលតារាងផ្ដេកខាងលើ"
          style={{
            overflowX: 'auto',
            overflowY: 'hidden',
            width: '100%',
            borderRadius: '999px',
            borderWidth: '1px',
            borderStyle: 'solid',
            borderColor: 'var(--border-color)',
            background: 'var(--card-bg)',
            boxSizing: 'border-box',
          }}
        >
          <div style={{ width: `${contentWidth}px`, height: '1px' }} />
        </div>
      )}

      {cardClassName || cardStyle ? (
        <div className={cardClassName} style={cardStyle}>
          {bodyContainer}
        </div>
      ) : (
        bodyContainer
      )}
    </div>
  );
}

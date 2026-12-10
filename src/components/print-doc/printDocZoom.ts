"use client";

import { useEffect, useRef } from 'react';
import type React from 'react';

export const PRINT_ZOOM_MIN = 0.35;
export const PRINT_ZOOM_MAX = 2.5;

export const PRINT_ZOOM_PRESETS: readonly number[] = [
  0.5,
  0.65,
  0.75,
  0.9,
  1,
  1.2,
  1.4,
  1.5,
  1.75,
  2,
  2.25,
  2.5,
];

export function clampPrintZoom(value: number): number {
  if (!Number.isFinite(value)) return 1;
  const clamped = Math.max(PRINT_ZOOM_MIN, Math.min(PRINT_ZOOM_MAX, value));
  return Math.round(clamped * 100) / 100;
}

export function stepPrintZoom(currentZoom: number, direction: -1 | 1): number {
  const safeCurrent = clampPrintZoom(currentZoom);
  if (direction > 0) {
    const next = PRINT_ZOOM_PRESETS.find((p) => p > safeCurrent + 0.02);
    return next !== undefined ? next : PRINT_ZOOM_MAX;
  }
  for (let i = PRINT_ZOOM_PRESETS.length - 1; i >= 0; i -= 1) {
    if (PRINT_ZOOM_PRESETS[i] < safeCurrent - 0.02) {
      return PRINT_ZOOM_PRESETS[i];
    }
  }
  return PRINT_ZOOM_MIN;
}

export interface UsePinchAndWheelZoomOptions {
  containerRef: React.RefObject<HTMLElement | null>;
  effectiveZoom: number;
  setZoomMode: React.Dispatch<React.SetStateAction<'auto' | number>>;
  enabled?: boolean;
  onPinchStart?: () => void;
  onPinchEnd?: () => void;
  onWheelZoom?: () => void;
}

/**
 * Enables smooth 2-finger touch pinch-to-zoom (35% - 250%) and Ctrl/Cmd + mouse wheel zoom
 * directly on a scrollable print canvas, keeping the pinch/cursor midpoint anchored.
 */
export function usePinchAndWheelZoom({
  containerRef,
  effectiveZoom,
  setZoomMode,
  enabled = true,
  onPinchStart,
  onPinchEnd,
  onWheelZoom,
}: UsePinchAndWheelZoomOptions) {
  const effectiveZoomRef = useRef(effectiveZoom);
  effectiveZoomRef.current = effectiveZoom;
  const callbacksRef = useRef({ onPinchStart, onPinchEnd, onWheelZoom });
  callbacksRef.current = { onPinchStart, onPinchEnd, onWheelZoom };

  useEffect(() => {
    const el = containerRef.current;
    if (!el || !enabled) return;

    let pinchActive = false;
    let startDist = 0;
    let startZoom = 1;
    let anchorContentX = 0;
    let anchorContentY = 0;
    let rafId: number | null = null;

    const getTouchDist = (t1: Touch, t2: Touch) =>
      Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);

    const scheduleScrollRestore = (
      targetContentX: number,
      targetContentY: number,
      viewportOffsetX: number,
      viewportOffsetY: number,
      nextZoom: number
    ) => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        if (!el) return;
        el.scrollLeft = Math.max(0, targetContentX * nextZoom - viewportOffsetX);
        el.scrollTop = Math.max(0, targetContentY * nextZoom - viewportOffsetY);
      });
    };

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 2) {
        return;
      }
      const dist = getTouchDist(e.touches[0], e.touches[1]);
      if (dist < 10) return;
      pinchActive = true;
      callbacksRef.current.onPinchStart?.();
      startDist = dist;
      startZoom = effectiveZoomRef.current || 1;
      const rect = el.getBoundingClientRect();
      const midX = (e.touches[0].clientX + e.touches[1].clientX) / 2 - rect.left;
      const midY = (e.touches[0].clientY + e.touches[1].clientY) / 2 - rect.top;
      anchorContentX = (el.scrollLeft + midX) / startZoom;
      anchorContentY = (el.scrollTop + midY) / startZoom;
    };

    const onTouchMove = (e: TouchEvent) => {
      if (!pinchActive || e.touches.length !== 2) return;
      e.preventDefault();
      const dist = getTouchDist(e.touches[0], e.touches[1]);
      if (startDist <= 0) return;
      const nextZoom = clampPrintZoom(startZoom * (dist / startDist));
      const rect = el.getBoundingClientRect();
      const midX = (e.touches[0].clientX + e.touches[1].clientX) / 2 - rect.left;
      const midY = (e.touches[0].clientY + e.touches[1].clientY) / 2 - rect.top;
      effectiveZoomRef.current = nextZoom;
      setZoomMode(nextZoom);
      scheduleScrollRestore(anchorContentX, anchorContentY, midX, midY, nextZoom);
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (pinchActive && e.touches.length < 2) {
        pinchActive = false;
        callbacksRef.current.onPinchEnd?.();
      }
    };

    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      callbacksRef.current.onWheelZoom?.();
      const currZoom = effectiveZoomRef.current || 1;
      const factor = e.deltaY < 0 ? 1.1 : 0.9;
      const nextZoom = clampPrintZoom(currZoom * factor);
      if (nextZoom === currZoom) return;
      const rect = el.getBoundingClientRect();
      const vx = e.clientX - rect.left;
      const vy = e.clientY - rect.top;
      const cx = (el.scrollLeft + vx) / currZoom;
      const cy = (el.scrollTop + vy) / currZoom;
      effectiveZoomRef.current = nextZoom;
      setZoomMode(nextZoom);
      scheduleScrollRestore(cx, cy, vx, vy, nextZoom);
    };

    el.addEventListener('touchstart', onTouchStart, { passive: true });
    el.addEventListener('touchmove', onTouchMove, { passive: false });
    el.addEventListener('touchend', onTouchEnd, { passive: true });
    el.addEventListener('touchcancel', onTouchEnd, { passive: true });
    el.addEventListener('wheel', onWheel, { passive: false });

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchmove', onTouchMove);
      el.removeEventListener('touchend', onTouchEnd);
      el.removeEventListener('touchcancel', onTouchEnd);
      el.removeEventListener('wheel', onWheel);
    };
  }, [containerRef, enabled, setZoomMode]);
}

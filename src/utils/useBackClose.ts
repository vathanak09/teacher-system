"use client";

import { useEffect, useId, useRef } from 'react';
import { registerBackLayer, unregisterBackLayer } from './backNavigationStack';

/**
 * Registers an active modal, drawer, popup, or master-detail sub-view with the browser's
 * history stack so pressing Mobile/Browser Back closes the topmost open panel instead of
 * navigating away from the current page.
 */
export function useBackClose(isOpen: boolean, onClose: () => void, layerKey?: string): void {
  const autoId = useId();
  const id = layerKey || autoId;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!isOpen) return;
    registerBackLayer(id, () => onCloseRef.current());
    return () => {
      unregisterBackLayer(id);
    };
  }, [isOpen, id]);
}

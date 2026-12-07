'use client';

import { useEffect, useState } from 'react';

function readIsDarkTheme(): boolean {
  if (typeof document === 'undefined') return false;
  return document.body?.getAttribute('data-theme') === 'dark';
}

/**
 * React hook that tracks `document.body[data-theme] === 'dark'` in real time
 * so rich-text viewers, iframes, and modals react immediately to theme toggles.
 */
export function useIsDarkTheme(): boolean {
  const [isDark, setIsDark] = useState<boolean>(false);

  useEffect(() => {
    const sync = () => setIsDark(readIsDarkTheme());
    sync();

    if (typeof MutationObserver === 'undefined' || !document.body) {
      return;
    }

    const observer = new MutationObserver(sync);
    observer.observe(document.body, {
      attributes: true,
      attributeFilter: ['data-theme'],
    });
    return () => observer.disconnect();
  }, []);

  return isDark;
}

export interface BackLayerEntry {
  id: string;
  routeKey: string;
  depth: number;
  onClose: () => void;
}

interface PendingBackRegistration {
  id: string;
  routeKey: string;
  onClose: () => void;
}

export interface BackNavAnchorInfo {
  pathname: string;
  search: string;
  sameOrigin: boolean;
  hasTargetBlank: boolean;
  hasDownload: boolean;
  modifiedClick: boolean;
}

export interface BackNavEnv {
  getState: () => any;
  pushState: (data: any, unused: string, url?: string | URL | null) => void;
  replaceState: (data: any, unused: string, url?: string | URL | null) => void;
  go: (delta?: number) => void;
  getRouteKey: () => string;
  addPopStateListener: (fn: (ev: { state: any }) => void) => () => void;
  addLinkClickListener: (fn: (anchor: BackNavAnchorInfo | null) => void) => () => void;
  now?: () => number;
  scheduleMicrotask?: (fn: () => void) => void;
  setTimeout?: (fn: () => void, ms: number) => any;
  clearTimeout?: (id: any) => void;
}

export interface BackNavigationManager {
  registerBackLayer: (id: string, onClose: () => void) => void;
  unregisterBackLayer: (id: string) => void;
  getActiveBackLayerCount: () => number;
  getLayersSnapshot: () => ReadonlyArray<BackLayerEntry>;
  destroy: () => void;
}

function createDefaultBrowserEnv(): BackNavEnv | null {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return null;
  }
  return {
    getState: () => window.history.state,
    pushState: (data, unused, url) => window.history.pushState(data, unused, url),
    replaceState: (data, unused, url) => window.history.replaceState(data, unused, url),
    go: (delta) => window.history.go(delta),
    getRouteKey: () => `${window.location.pathname}${window.location.search}`,
    addPopStateListener: (fn) => {
      const handler = (ev: PopStateEvent) => fn({ state: ev.state });
      window.addEventListener('popstate', handler);
      return () => window.removeEventListener('popstate', handler);
    },
    addLinkClickListener: (fn) => {
      const handler = (ev: MouseEvent) => {
        const target = ev.target as HTMLElement | null;
        const anchor = target?.closest?.('a[href]') as HTMLAnchorElement | null;
        if (!anchor) {
          fn(null);
          return;
        }
        try {
          const resolved = new URL(anchor.href, window.location.href);
          fn({
            pathname: resolved.pathname,
            search: resolved.search,
            sameOrigin: resolved.origin === window.location.origin,
            hasTargetBlank: anchor.target === '_blank',
            hasDownload: anchor.hasAttribute('download'),
            modifiedClick: Boolean(
              ev.button !== 0 || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey
            ),
          });
        } catch {
          fn(null);
        }
      };
      document.addEventListener('click', handler, true);
      return () => document.removeEventListener('click', handler, true);
    },
    now: () => Date.now(),
    scheduleMicrotask: (fn) => {
      if (typeof queueMicrotask === 'function') {
        queueMicrotask(fn);
      } else {
        Promise.resolve().then(fn);
      }
    },
    setTimeout: (fn, ms) => window.setTimeout(fn, ms),
    clearTimeout: (id) => window.clearTimeout(id),
  };
}

export function createBackNavigationManager(customEnv?: BackNavEnv | null): BackNavigationManager {
  const env = customEnv === undefined ? createDefaultBrowserEnv() : customEnv;
  if (!env) {
    return {
      registerBackLayer: () => {},
      unregisterBackLayer: () => {},
      getActiveBackLayerCount: () => 0,
      getLayersSnapshot: () => [],
      destroy: () => {},
    };
  }

  const nowFn = env.now ?? (() => Date.now());
  const scheduleMicrotaskFn =
    env.scheduleMicrotask ??
    ((fn: () => void) => {
      Promise.resolve().then(fn);
    });
  const setTimeoutFn = env.setTimeout ?? ((fn: () => void, ms: number) => setTimeout(fn, ms));
  const clearTimeoutFn = env.clearTimeout ?? ((id: any) => clearTimeout(id));

  const sessionToken = `bsis_${Math.random().toString(36).slice(2)}_${nowFn().toString(36)}`;
  let layers: BackLayerEntry[] = [];
  let pendingRegistrations: PendingBackRegistration[] = [];
  let pendingGoBackCount = 0;
  let pendingGoFallbackTimer: any = null;
  let syncScheduled = false;
  let suppressProgrammaticPopUntil = 0;
  let suppressedFromRouteKey = '';

  const buildHistoryPayload = (id: string, depth: number, routeKey: string) => ({
    __bsisBackToken: sessionToken,
    __bsisBackDepth: depth,
    __bsisBackId: id,
    __bsisBackRoute: routeKey,
  });

  const readMatchingHistoryDepth = (state: any, routeKey: string): number => {
    if (
      state &&
      state.__bsisBackToken === sessionToken &&
      state.__bsisBackRoute === routeKey &&
      typeof state.__bsisBackDepth === 'number' &&
      Number.isFinite(state.__bsisBackDepth) &&
      state.__bsisBackDepth > 0
    ) {
      return state.__bsisBackDepth;
    }
    return 0;
  };

  const clearFallbackTimer = () => {
    if (pendingGoFallbackTimer !== null) {
      clearTimeoutFn(pendingGoFallbackTimer);
      pendingGoFallbackTimer = null;
    }
  };

  const performRegister = (id: string, onClose: () => void) => {
    const currentRouteKey = env.getRouteKey();
    if (suppressedFromRouteKey && suppressedFromRouteKey !== currentRouteKey) {
      suppressProgrammaticPopUntil = 0;
      suppressedFromRouteKey = '';
    }

    layers = layers.filter((entry) => entry.routeKey === currentRouteKey);

    const existing = layers.find((entry) => entry.id === id);
    if (existing) {
      existing.onClose = onClose;
      return;
    }

    const topLayerDepth = layers.length > 0 ? layers[layers.length - 1].depth : 0;
    const currentHistoryDepth = readMatchingHistoryDepth(env.getState(), currentRouteKey);

    if (currentHistoryDepth === topLayerDepth + 1) {
      env.replaceState(
        buildHistoryPayload(id, currentHistoryDepth, currentRouteKey),
        ''
      );
      layers.push({ id, routeKey: currentRouteKey, depth: currentHistoryDepth, onClose });
      return;
    }

    const nextDepth = Math.max(topLayerDepth, currentHistoryDepth) + 1;
    env.pushState(buildHistoryPayload(id, nextDepth, currentRouteKey), '');
    layers.push({ id, routeKey: currentRouteKey, depth: nextDepth, onClose });
  };

  const flushPendingRegistrations = () => {
    if (pendingRegistrations.length === 0) return;
    const queue = pendingRegistrations;
    pendingRegistrations = [];
    const currentRouteKey = env.getRouteKey();
    for (const item of queue) {
      if (item.routeKey === currentRouteKey) {
        performRegister(item.id, item.onClose);
      }
    }
  };

  const flushHistorySync = () => {
    syncScheduled = false;
    if (pendingGoBackCount > 0) return;

    const currentRouteKey = env.getRouteKey();
    layers = layers.filter((entry) => entry.routeKey === currentRouteKey);

    if (nowFn() < suppressProgrammaticPopUntil) {
      return;
    }

    const historyDepth = readMatchingHistoryDepth(env.getState(), currentRouteKey);
    const desiredDepth = layers.length > 0 ? layers[layers.length - 1].depth : 0;
    if (historyDepth > desiredDepth) {
      const delta = historyDepth - desiredDepth;
      pendingGoBackCount += 1;
      clearFallbackTimer();
      pendingGoFallbackTimer = setTimeoutFn(() => {
        pendingGoFallbackTimer = null;
        if (pendingGoBackCount > 0) {
          pendingGoBackCount = 0;
          flushPendingRegistrations();
          scheduleHistorySync();
        }
      }, 150);
      env.go(-delta);
    }
  };

  const scheduleHistorySync = () => {
    if (syncScheduled) return;
    syncScheduled = true;
    scheduleMicrotaskFn(flushHistorySync);
  };

  const unsubPop = env.addPopStateListener((ev) => {
    if (pendingGoBackCount > 0) {
      pendingGoBackCount -= 1;
      if (pendingGoBackCount === 0) {
        clearFallbackTimer();
        flushPendingRegistrations();
        scheduleHistorySync();
      }
      return;
    }

    const currentRouteKey = env.getRouteKey();
    const landedDepth = readMatchingHistoryDepth(ev?.state, currentRouteKey);

    // User-initiated popstate (Back/Forward) supersedes any prior forward <Link> suppression.
    suppressProgrammaticPopUntil = 0;
    suppressedFromRouteKey = '';

    const kept: BackLayerEntry[] = [];
    const popped: BackLayerEntry[] = [];
    for (const entry of layers) {
      if (entry.routeKey === currentRouteKey && entry.depth <= landedDepth) {
        kept.push(entry);
      } else {
        popped.push(entry);
      }
    }

    // Mutate stack before invoking callbacks so React unmounts do not trigger duplicate history.go(-1).
    layers = kept;
    pendingRegistrations = pendingRegistrations.filter(
      (item) => item.routeKey === currentRouteKey && landedDepth > 0
    );

    for (let i = popped.length - 1; i >= 0; i -= 1) {
      try {
        popped[i].onClose();
      } catch (err) {
        console.warn('[BackNav] onClose callback error:', err);
      }
    }

    const topDepthAfter = layers.length > 0 ? layers[layers.length - 1].depth : 0;
    if (landedDepth > 0 && topDepthAfter < landedDepth) {
      scheduleHistorySync();
    }
  });

  const unsubLink = env.addLinkClickListener((anchor) => {
    if (!anchor) return;
    if (!anchor.sameOrigin || anchor.hasTargetBlank || anchor.hasDownload || anchor.modifiedClick) {
      return;
    }
    const targetRouteKey = `${anchor.pathname}${anchor.search}`;
    const currentRouteKey = env.getRouteKey();
    if (targetRouteKey !== currentRouteKey) {
      suppressProgrammaticPopUntil = nowFn() + 500;
      suppressedFromRouteKey = currentRouteKey;
    }
  });

  return {
    registerBackLayer: (id, onClose) => {
      if (!id) return;
      const currentRouteKey = env.getRouteKey();
      if (pendingGoBackCount > 0) {
        pendingRegistrations = pendingRegistrations.filter((item) => item.id !== id);
        pendingRegistrations.push({ id, routeKey: currentRouteKey, onClose });
        return;
      }
      performRegister(id, onClose);
    },
    unregisterBackLayer: (id) => {
      if (!id) return;
      const pendingIdx = pendingRegistrations.findIndex((item) => item.id === id);
      if (pendingIdx !== -1) {
        pendingRegistrations.splice(pendingIdx, 1);
        return;
      }
      const idx = layers.findIndex((entry) => entry.id === id);
      if (idx === -1) return;
      layers.splice(idx, 1);
      scheduleHistorySync();
    },
    getActiveBackLayerCount: () => layers.length,
    getLayersSnapshot: () => layers.slice(),
    destroy: () => {
      clearFallbackTimer();
      unsubPop();
      unsubLink();
      layers = [];
      pendingRegistrations = [];
      pendingGoBackCount = 0;
    },
  };
}

let browserManagerSingleton: BackNavigationManager | null = null;

function getBrowserBackManager(): BackNavigationManager {
  if (!browserManagerSingleton) {
    browserManagerSingleton = createBackNavigationManager();
  }
  return browserManagerSingleton;
}

export function registerBackLayer(id: string, onClose: () => void): void {
  getBrowserBackManager().registerBackLayer(id, onClose);
}

export function unregisterBackLayer(id: string): void {
  getBrowserBackManager().unregisterBackLayer(id);
}

export function getActiveBackLayerCount(): number {
  return getBrowserBackManager().getActiveBackLayerCount();
}

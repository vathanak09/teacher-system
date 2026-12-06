import { settingsService } from '@/services/db';
import {
  normalizeNavBookmarkLayout,
  type NavBookmarkLayoutConfig,
} from '@/utils/navBookmarkLayout';

const LOCAL_CACHE_PREFIX = 'bsis_nav_layout_v1_';

function sanitizeOwnerSegment(ownerKey: string): string {
  const safe = String(ownerKey || 'default')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_');
  return safe || 'default';
}

export function getNavLayoutDocId(ownerKey: string): string {
  return `navLayout_${sanitizeOwnerSegment(ownerKey)}`;
}

function getLocalCacheKey(ownerKey: string): string {
  return `${LOCAL_CACHE_PREFIX}${sanitizeOwnerSegment(ownerKey)}`;
}

export function readCachedNavLayout(
  ownerKey: string,
  allKnownPaths: string[]
): NavBookmarkLayoutConfig | null {
  if (typeof window === 'undefined' || !ownerKey) return null;
  try {
    const raw = window.localStorage.getItem(getLocalCacheKey(ownerKey));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return normalizeNavBookmarkLayout(parsed, allKnownPaths);
  } catch {
    return null;
  }
}

export function writeCachedNavLayout(
  ownerKey: string,
  config: NavBookmarkLayoutConfig
): void {
  if (typeof window === 'undefined' || !ownerKey) return;
  try {
    window.localStorage.setItem(getLocalCacheKey(ownerKey), JSON.stringify(config));
  } catch {
    // ignore storage quota errors
  }
}

export function subscribeUserNavLayout(
  ownerKey: string,
  allKnownPaths: string[],
  onChange: (config: NavBookmarkLayoutConfig) => void
): () => void {
  if (!ownerKey) return () => {};
  const docId = getNavLayoutDocId(ownerKey);

  return settingsService.subscribeOne(docId, (docData: any) => {
    const normalized = normalizeNavBookmarkLayout(docData, allKnownPaths);
    writeCachedNavLayout(ownerKey, normalized);
    onChange(normalized);
  });
}

export async function saveUserNavLayout(
  ownerKey: string,
  config: NavBookmarkLayoutConfig
): Promise<void> {
  if (!ownerKey) return;
  const docId = getNavLayoutDocId(ownerKey);
  const payload: NavBookmarkLayoutConfig = {
    version: 1,
    desktopMode: config.desktopMode,
    barNodes: config.barNodes,
    folders: config.folders,
    hiddenPaths: config.hiddenPaths,
    updatedAt: new Date().toISOString(),
  };

  writeCachedNavLayout(ownerKey, payload);
  await settingsService.add(payload, docId, { skipAudit: true });
}

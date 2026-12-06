export type DesktopNavMode = 'header' | 'sidebar';

export interface NavBookmarkFolder {
  id: string;
  name: string;
  color: string;
  itemPaths: string[];
}

export type NavBarNode =
  | { type: 'item'; path: string }
  | { type: 'folder'; folderId: string };

export interface NavBookmarkLayoutConfig {
  version: 1;
  desktopMode: DesktopNavMode;
  barNodes: NavBarNode[];
  folders: Record<string, NavBookmarkFolder>;
  hiddenPaths: string[];
  updatedAt?: string;
}

export type NavBarNodeKey = string;

export const FOLDER_COLOR_PRESETS = [
  '#3b82f6',
  '#8b5cf6',
  '#10b981',
  '#f59e0b',
  '#f97316',
  '#ec4899',
  '#64748b',
] as const;

const DEFAULT_PINNED_PATHS = [
  '/dashboard',
  '/dashboard/classes',
  '/dashboard/scores',
  '/dashboard/attendance',
  '/dashboard/schedule',
  '/dashboard/payments',
  '/dashboard/students',
  '/dashboard/teachers',
  '/dashboard/teacher-tracking',
  '/dashboard/courses',
];

const DEFAULT_RESOURCE_FOLDER_PATHS = [
  '/dashboard/lessons',
  '/dashboard/tools',
  '/dashboard/resources',
  '/dashboard/favorites',
];

const DEFAULT_SYSTEM_FOLDER_PATHS = [
  '/dashboard/posts',
  '/dashboard/audit-logs',
  '/dashboard/settings',
];

export function getNavBarNodeKey(node: NavBarNode): NavBarNodeKey {
  return node.type === 'item' ? `item:${node.path}` : `folder:${node.folderId}`;
}

export function createDefaultNavBookmarkLayout(
  allKnownPaths: string[]
): NavBookmarkLayoutConfig {
  const knownSet = new Set(allKnownPaths.filter(Boolean));
  const placed = new Set<string>();
  const barNodes: NavBarNode[] = [];

  for (const path of DEFAULT_PINNED_PATHS) {
    if (knownSet.has(path) && !placed.has(path)) {
      barNodes.push({ type: 'item', path });
      placed.add(path);
    }
  }

  const folders: Record<string, NavBookmarkFolder> = {};

  const resourceItems = DEFAULT_RESOURCE_FOLDER_PATHS.filter(
    (p) => knownSet.has(p) && !placed.has(p)
  );
  if (resourceItems.length > 0) {
    const id = 'folder_resources';
    folders[id] = {
      id,
      name: 'មេរៀន & ឧបករណ៍',
      color: '#f97316',
      itemPaths: resourceItems,
    };
    resourceItems.forEach((p) => placed.add(p));
    barNodes.push({ type: 'folder', folderId: id });
  }

  const systemItems = DEFAULT_SYSTEM_FOLDER_PATHS.filter(
    (p) => knownSet.has(p) && !placed.has(p)
  );
  if (systemItems.length > 0) {
    const id = 'folder_system';
    folders[id] = {
      id,
      name: 'ប្រព័ន្ធ',
      color: '#64748b',
      itemPaths: systemItems,
    };
    systemItems.forEach((p) => placed.add(p));
    barNodes.push({ type: 'folder', folderId: id });
  }

  for (const path of allKnownPaths) {
    if (path && !placed.has(path)) {
      barNodes.push({ type: 'item', path });
      placed.add(path);
    }
  }

  return {
    version: 1,
    desktopMode: 'header',
    barNodes,
    folders,
    hiddenPaths: [],
  };
}

export function normalizeNavBookmarkLayout(
  raw: any,
  allKnownPaths: string[]
): NavBookmarkLayoutConfig {
  const uniqueKnownPaths: string[] = [];
  const knownSet = new Set<string>();
  for (const p of allKnownPaths) {
    if (typeof p === 'string' && p && !knownSet.has(p)) {
      knownSet.add(p);
      uniqueKnownPaths.push(p);
    }
  }

  const hasValidShape =
    raw &&
    typeof raw === 'object' &&
    (Array.isArray(raw.barNodes) ||
      (raw.folders && typeof raw.folders === 'object' && !Array.isArray(raw.folders)) ||
      Array.isArray(raw.hiddenPaths));

  if (!hasValidShape) {
    return createDefaultNavBookmarkLayout(uniqueKnownPaths);
  }

  const desktopMode: DesktopNavMode = raw.desktopMode === 'sidebar' ? 'sidebar' : 'header';
  const rawFolders: Record<string, any> =
    raw.folders && typeof raw.folders === 'object' && !Array.isArray(raw.folders)
      ? raw.folders
      : {};

  const folders: Record<string, NavBookmarkFolder> = {};
  const seenFolders = new Set<string>();
  const seenPaths = new Set<string>();
  const barNodes: NavBarNode[] = [];

  const buildSanitizedFolder = (folderId: string): NavBookmarkFolder | null => {
    const src = rawFolders[folderId];
    if (!src || typeof src !== 'object') return null;
    const rawItems: unknown[] = Array.isArray(src.itemPaths) ? src.itemPaths : [];
    const itemPaths: string[] = [];
    for (const p of rawItems) {
      if (typeof p === 'string' && knownSet.has(p) && !seenPaths.has(p)) {
        seenPaths.add(p);
        itemPaths.push(p);
      }
    }
    const name = String(src.name || '').trim() || 'Folder';
    const color =
      typeof src.color === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(src.color.trim())
        ? src.color.trim()
        : '#3b82f6';
    return {
      id: folderId,
      name,
      color,
      itemPaths,
    };
  };

  const rawNodes: any[] = Array.isArray(raw.barNodes) ? raw.barNodes : [];
  for (const node of rawNodes) {
    if (!node || typeof node !== 'object') continue;
    if (node.type === 'item') {
      const path = typeof node.path === 'string' ? node.path : '';
      if (knownSet.has(path) && !seenPaths.has(path)) {
        seenPaths.add(path);
        barNodes.push({ type: 'item', path });
      }
    } else if (node.type === 'folder') {
      const folderId = typeof node.folderId === 'string' ? node.folderId.trim() : '';
      if (!folderId || seenFolders.has(folderId)) continue;
      const sanitized = buildSanitizedFolder(folderId);
      if (sanitized) {
        seenFolders.add(folderId);
        folders[folderId] = sanitized;
        barNodes.push({ type: 'folder', folderId });
      }
    }
  }

  // Re-attach any orphaned folders present in raw.folders
  for (const rawFolderId of Object.keys(rawFolders)) {
    const folderId = String(rawFolderId || '').trim();
    if (!folderId || seenFolders.has(folderId)) continue;
    const sanitized = buildSanitizedFolder(folderId);
    if (sanitized) {
      seenFolders.add(folderId);
      folders[folderId] = sanitized;
      barNodes.push({ type: 'folder', folderId });
    }
  }

  const hiddenPaths: string[] = [];
  const rawHidden: unknown[] = Array.isArray(raw.hiddenPaths) ? raw.hiddenPaths : [];
  for (const p of rawHidden) {
    if (typeof p === 'string' && knownSet.has(p) && !seenPaths.has(p)) {
      seenPaths.add(p);
      hiddenPaths.push(p);
    }
  }

  // Ensure future/newly registered routes automatically appear on the bar
  for (const path of uniqueKnownPaths) {
    if (!seenPaths.has(path)) {
      seenPaths.add(path);
      barNodes.push({ type: 'item', path });
    }
  }

  return {
    version: 1,
    desktopMode,
    barNodes,
    folders,
    hiddenPaths,
    ...(typeof raw.updatedAt === 'string' && raw.updatedAt ? { updatedAt: raw.updatedAt } : {}),
  };
}

export type ResolvedVisibleNode<T extends { path: string }> =
  | { type: 'item'; item: T; key: NavBarNodeKey }
  | { type: 'folder'; folder: NavBookmarkFolder; items: T[]; key: NavBarNodeKey };

export function resolveVisibleBookmarkBar<T extends { path: string }>(
  config: NavBookmarkLayoutConfig,
  allowedLinks: T[]
): { visibleNodes: ResolvedVisibleNode<T>[]; visibleHiddenItems: T[] } {
  const linkMap = new Map<string, T>();
  for (const link of allowedLinks) {
    if (link?.path) linkMap.set(link.path, link);
  }

  const visibleNodes: ResolvedVisibleNode<T>[] = [];
  for (const node of config.barNodes) {
    if (node.type === 'item') {
      const item = linkMap.get(node.path);
      if (item) {
        visibleNodes.push({
          type: 'item',
          item,
          key: getNavBarNodeKey(node),
        });
      }
    } else {
      const folder = config.folders[node.folderId];
      if (!folder) continue;
      const items = folder.itemPaths
        .map((p) => linkMap.get(p))
        .filter((it): it is T => Boolean(it));
      if (items.length > 0) {
        visibleNodes.push({
          type: 'folder',
          folder,
          items,
          key: getNavBarNodeKey(node),
        });
      }
    }
  }

  const visibleHiddenItems = config.hiddenPaths
    .map((p) => linkMap.get(p))
    .filter((it): it is T => Boolean(it));

  return { visibleNodes, visibleHiddenItems };
}

function collectKnownPathsFromConfig(config: NavBookmarkLayoutConfig): string[] {
  const paths: string[] = [];
  const seen = new Set<string>();
  const add = (p: string) => {
    if (p && !seen.has(p)) {
      seen.add(p);
      paths.push(p);
    }
  };
  for (const node of config.barNodes) {
    if (node.type === 'item') add(node.path);
    else config.folders[node.folderId]?.itemPaths.forEach(add);
  }
  Object.values(config.folders).forEach((f) => f.itemPaths.forEach(add));
  config.hiddenPaths.forEach(add);
  return paths;
}

function cloneConfig(config: NavBookmarkLayoutConfig): NavBookmarkLayoutConfig {
  const folders: Record<string, NavBookmarkFolder> = {};
  for (const [k, v] of Object.entries(config.folders)) {
    folders[k] = { ...v, itemPaths: [...v.itemPaths] };
  }
  return {
    version: 1,
    desktopMode: config.desktopMode,
    barNodes: config.barNodes.map((n) => ({ ...n })),
    folders,
    hiddenPaths: [...config.hiddenPaths],
    ...(config.updatedAt ? { updatedAt: config.updatedAt } : {}),
  };
}

function stripPathEverywhere(draft: NavBookmarkLayoutConfig, itemPath: string): void {
  draft.barNodes = draft.barNodes.filter(
    (n) => !(n.type === 'item' && n.path === itemPath)
  );
  for (const folder of Object.values(draft.folders)) {
    folder.itemPaths = folder.itemPaths.filter((p) => p !== itemPath);
  }
  draft.hiddenPaths = draft.hiddenPaths.filter((p) => p !== itemPath);
}

export function moveItemOutOfFolder(
  config: NavBookmarkLayoutConfig,
  itemPath: string,
  targetBarKey?: NavBarNodeKey,
  position: 'before' | 'after' = 'before'
): NavBookmarkLayoutConfig {
  const known = collectKnownPathsFromConfig(config);
  if (!known.includes(itemPath)) return config;

  const draft = cloneConfig(config);
  stripPathEverywhere(draft, itemPath);

  const newNode: NavBarNode = { type: 'item', path: itemPath };
  if (targetBarKey) {
    const targetIdx = draft.barNodes.findIndex(
      (n) => getNavBarNodeKey(n) === targetBarKey
    );
    if (targetIdx !== -1) {
      const insertAt = position === 'after' ? targetIdx + 1 : targetIdx;
      draft.barNodes.splice(insertAt, 0, newNode);
      return normalizeNavBookmarkLayout(draft, known);
    }
  }

  draft.barNodes.push(newNode);
  return normalizeNavBookmarkLayout(draft, known);
}

export function moveBarNodeRelative(
  config: NavBookmarkLayoutConfig,
  sourceKey: NavBarNodeKey,
  targetKey: NavBarNodeKey,
  position: 'before' | 'after'
): NavBookmarkLayoutConfig {
  if (!sourceKey || !targetKey || sourceKey === targetKey) return config;
  const known = collectKnownPathsFromConfig(config);
  const draft = cloneConfig(config);

  const srcIdx = draft.barNodes.findIndex((n) => getNavBarNodeKey(n) === sourceKey);
  if (srcIdx === -1) {
    if (sourceKey.startsWith('item:')) {
      return moveItemOutOfFolder(config, sourceKey.slice(5), targetKey, position);
    }
    return config;
  }

  const targetIdxBefore = draft.barNodes.findIndex((n) => getNavBarNodeKey(n) === targetKey);
  if (targetIdxBefore === -1) return config;

  const [moved] = draft.barNodes.splice(srcIdx, 1);
  const targetIdxAfter = draft.barNodes.findIndex((n) => getNavBarNodeKey(n) === targetKey);
  if (targetIdxAfter === -1) {
    draft.barNodes.push(moved);
  } else {
    const insertAt = position === 'after' ? targetIdxAfter + 1 : targetIdxAfter;
    draft.barNodes.splice(insertAt, 0, moved);
  }

  return normalizeNavBookmarkLayout(draft, known);
}

export function moveItemIntoFolder(
  config: NavBookmarkLayoutConfig,
  itemPath: string,
  folderId: string,
  insertIndex?: number
): NavBookmarkLayoutConfig {
  const known = collectKnownPathsFromConfig(config);
  if (!known.includes(itemPath) || !config.folders[folderId]) return config;

  const draft = cloneConfig(config);
  stripPathEverywhere(draft, itemPath);

  const folder = draft.folders[folderId];
  const clampedIdx =
    typeof insertIndex === 'number' && Number.isFinite(insertIndex)
      ? Math.max(0, Math.min(folder.itemPaths.length, Math.round(insertIndex)))
      : folder.itemPaths.length;
  folder.itemPaths.splice(clampedIdx, 0, itemPath);

  return normalizeNavBookmarkLayout(draft, known);
}

export function reorderFolderItems(
  config: NavBookmarkLayoutConfig,
  folderId: string,
  sourcePath: string,
  targetPath: string,
  position: 'before' | 'after'
): NavBookmarkLayoutConfig {
  if (!sourcePath || !targetPath || sourcePath === targetPath) return config;
  const folder = config.folders[folderId];
  if (!folder) return config;

  const known = collectKnownPathsFromConfig(config);
  const draft = cloneConfig(config);
  const targetFolder = draft.folders[folderId];
  const srcIdx = targetFolder.itemPaths.indexOf(sourcePath);
  const dstIdx = targetFolder.itemPaths.indexOf(targetPath);
  if (srcIdx === -1 || dstIdx === -1) return config;

  const [moved] = targetFolder.itemPaths.splice(srcIdx, 1);
  const newDstIdx = targetFolder.itemPaths.indexOf(targetPath);
  const insertAt = position === 'after' ? newDstIdx + 1 : newDstIdx;
  targetFolder.itemPaths.splice(insertAt, 0, moved);

  return normalizeNavBookmarkLayout(draft, known);
}

export function hideNavItem(
  config: NavBookmarkLayoutConfig,
  itemPath: string
): NavBookmarkLayoutConfig {
  const known = collectKnownPathsFromConfig(config);
  if (!known.includes(itemPath)) return config;

  const draft = cloneConfig(config);
  stripPathEverywhere(draft, itemPath);
  draft.hiddenPaths.push(itemPath);

  return normalizeNavBookmarkLayout(draft, known);
}

export function unhideNavItem(
  config: NavBookmarkLayoutConfig,
  itemPath: string
): NavBookmarkLayoutConfig {
  return moveItemOutOfFolder(config, itemPath);
}

export function createBookmarkFolder(
  config: NavBookmarkLayoutConfig,
  name: string,
  color = '#3b82f6'
): NavBookmarkLayoutConfig {
  const cleanName = String(name || '').trim() || 'Folder ថ្មី';
  const cleanColor =
    typeof color === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(color.trim())
      ? color.trim()
      : '#3b82f6';
  const known = collectKnownPathsFromConfig(config);
  const draft = cloneConfig(config);

  let folderId = `folder_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
  while (draft.folders[folderId]) {
    folderId = `${folderId}_1`;
  }

  draft.folders[folderId] = {
    id: folderId,
    name: cleanName,
    color: cleanColor,
    itemPaths: [],
  };
  draft.barNodes.push({ type: 'folder', folderId });

  return normalizeNavBookmarkLayout(draft, known);
}

export function updateBookmarkFolder(
  config: NavBookmarkLayoutConfig,
  folderId: string,
  patch: { name?: string; color?: string }
): NavBookmarkLayoutConfig {
  const existing = config.folders[folderId];
  if (!existing) return config;
  const known = collectKnownPathsFromConfig(config);
  const draft = cloneConfig(config);

  if (patch.name !== undefined) {
    const cleanName = String(patch.name).trim();
    if (cleanName) draft.folders[folderId].name = cleanName;
  }
  if (patch.color !== undefined && /^#[0-9a-fA-F]{3,8}$/.test(patch.color.trim())) {
    draft.folders[folderId].color = patch.color.trim();
  }

  return normalizeNavBookmarkLayout(draft, known);
}

export function deleteBookmarkFolder(
  config: NavBookmarkLayoutConfig,
  folderId: string,
  destination: 'bar' | 'hidden' = 'bar'
): NavBookmarkLayoutConfig {
  const existing = config.folders[folderId];
  if (!existing) return config;

  const known = collectKnownPathsFromConfig(config);
  const draft = cloneConfig(config);
  const folderItems = [...draft.folders[folderId].itemPaths];
  delete draft.folders[folderId];

  const folderNodeIdx = draft.barNodes.findIndex(
    (n) => n.type === 'folder' && n.folderId === folderId
  );

  if (destination === 'hidden') {
    if (folderNodeIdx !== -1) {
      draft.barNodes.splice(folderNodeIdx, 1);
    }
    draft.hiddenPaths.push(...folderItems);
  } else {
    const replacementNodes: NavBarNode[] = folderItems.map((path) => ({ type: 'item', path }));
    if (folderNodeIdx !== -1) {
      draft.barNodes.splice(folderNodeIdx, 1, ...replacementNodes);
    } else {
      draft.barNodes.push(...replacementNodes);
    }
  }

  return normalizeNavBookmarkLayout(draft, known);
}

export function setDesktopNavMode(
  config: NavBookmarkLayoutConfig,
  mode: DesktopNavMode
): NavBookmarkLayoutConfig {
  const known = collectKnownPathsFromConfig(config);
  return normalizeNavBookmarkLayout(
    {
      ...cloneConfig(config),
      desktopMode: mode === 'sidebar' ? 'sidebar' : 'header',
    },
    known
  );
}

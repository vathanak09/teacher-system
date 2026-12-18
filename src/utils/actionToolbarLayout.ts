import { FOLDER_COLOR_PRESETS } from './navBookmarkLayout';

export { FOLDER_COLOR_PRESETS };

export interface ToolbarFolderDef {
  id: string;
  name: string;
  color: string;
  itemIds: string[];
}

export type ToolbarNode =
  | { type: 'item'; id: string }
  | { type: 'folder'; folderId: string };

export type ToolbarNodeKey = string;

export interface ActionToolbarLayoutConfig {
  version: 1;
  barNodes: ToolbarNode[];
  folders: Record<string, ToolbarFolderDef>;
  updatedAt?: string;
}

export function getToolbarNodeKey(node: ToolbarNode): ToolbarNodeKey {
  return node.type === 'item' ? `item:${node.id}` : `folder:${node.folderId}`;
}

export function createDefaultToolbarLayout(allKnownIds: string[]): ActionToolbarLayoutConfig {
  const seen = new Set<string>();
  const barNodes: ToolbarNode[] = [];
  for (const rawId of allKnownIds) {
    const id = String(rawId || '').trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    barNodes.push({ type: 'item', id });
  }
  return {
    version: 1,
    barNodes,
    folders: {},
  };
}

/**
 * Normalizes a persisted toolbar layout against currently known item IDs:
 * - Drops unknown item IDs or orphan folder references
 * - Prevents duplicate placement across bar & folders
 * - Appends any newly added app buttons to the bar so new features stay visible
 */
export function normalizeToolbarLayout(
  raw: unknown,
  allKnownIds: string[]
): ActionToolbarLayoutConfig {
  if (!raw || typeof raw !== 'object') {
    return createDefaultToolbarLayout(allKnownIds);
  }

  const knownSet = new Set(allKnownIds.filter(Boolean));
  const rawObj = raw as Partial<ActionToolbarLayoutConfig>;
  const rawFolders =
    rawObj.folders && typeof rawObj.folders === 'object' ? rawObj.folders : {};
  const rawBarNodes = Array.isArray(rawObj.barNodes) ? rawObj.barNodes : [];

  const placedIds = new Set<string>();
  const cleanFolders: Record<string, ToolbarFolderDef> = {};
  const cleanBarNodes: ToolbarNode[] = [];
  const seenFolderIds = new Set<string>();

  for (const node of rawBarNodes) {
    if (!node || typeof node !== 'object') continue;
    if (node.type === 'item') {
      const id = String(node.id || '').trim();
      if (!id || !knownSet.has(id) || placedIds.has(id)) continue;
      placedIds.add(id);
      cleanBarNodes.push({ type: 'item', id });
    } else if (node.type === 'folder') {
      const folderId = String(node.folderId || '').trim();
      if (!folderId || seenFolderIds.has(folderId)) continue;
      const folderDef = rawFolders[folderId];
      if (!folderDef || typeof folderDef !== 'object') continue;

      seenFolderIds.add(folderId);
      const rawItemIds = Array.isArray(folderDef.itemIds) ? folderDef.itemIds : [];
      const cleanItemIds: string[] = [];
      for (const rawItemId of rawItemIds) {
        const itemId = String(rawItemId || '').trim();
        if (!itemId || !knownSet.has(itemId) || placedIds.has(itemId)) continue;
        placedIds.add(itemId);
        cleanItemIds.push(itemId);
      }

      const name = String(folderDef.name || '').trim() || 'Folder';
      const color = String(folderDef.color || '').trim() || FOLDER_COLOR_PRESETS[0];

      cleanFolders[folderId] = {
        id: folderId,
        name,
        color,
        itemIds: cleanItemIds,
      };
      cleanBarNodes.push({ type: 'folder', folderId });
    }
  }

  for (const rawId of allKnownIds) {
    const id = String(rawId || '').trim();
    if (id && !placedIds.has(id)) {
      placedIds.add(id);
      cleanBarNodes.push({ type: 'item', id });
    }
  }

  return {
    version: 1,
    barNodes: cleanBarNodes,
    folders: cleanFolders,
    ...(typeof rawObj.updatedAt === 'string' ? { updatedAt: rawObj.updatedAt } : {}),
  };
}

export function createToolbarFolder(
  config: ActionToolbarLayoutConfig,
  name: string,
  color: string = FOLDER_COLOR_PRESETS[0]
): ActionToolbarLayoutConfig {
  const cleanName = name.trim();
  if (!cleanName) return config;

  const folderId = `tf_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const folder: ToolbarFolderDef = {
    id: folderId,
    name: cleanName,
    color: color || FOLDER_COLOR_PRESETS[0],
    itemIds: [],
  };

  return {
    ...config,
    folders: {
      ...config.folders,
      [folderId]: folder,
    },
    barNodes: [...config.barNodes, { type: 'folder', folderId }],
  };
}

export function updateToolbarFolder(
  config: ActionToolbarLayoutConfig,
  folderId: string,
  patch: { name?: string; color?: string }
): ActionToolbarLayoutConfig {
  const existing = config.folders[folderId];
  if (!existing) return config;
  const nextName = patch.name !== undefined ? patch.name.trim() || existing.name : existing.name;
  const nextColor = patch.color !== undefined ? patch.color || existing.color : existing.color;
  return {
    ...config,
    folders: {
      ...config.folders,
      [folderId]: {
        ...existing,
        name: nextName,
        color: nextColor,
      },
    },
  };
}

export function deleteToolbarFolder(
  config: ActionToolbarLayoutConfig,
  folderId: string
): ActionToolbarLayoutConfig {
  const existing = config.folders[folderId];
  if (!existing) return config;

  const nextFolders = { ...config.folders };
  delete nextFolders[folderId];

  const nextBarNodes: ToolbarNode[] = [];
  for (const node of config.barNodes) {
    if (node.type === 'folder' && node.folderId === folderId) {
      // Unpack items back onto the bar at the folder's slot
      for (const itemId of existing.itemIds) {
        nextBarNodes.push({ type: 'item', id: itemId });
      }
    } else {
      nextBarNodes.push(node);
    }
  }

  return {
    ...config,
    barNodes: nextBarNodes,
    folders: nextFolders,
  };
}

export function moveToolbarBarNode(
  config: ActionToolbarLayoutConfig,
  sourceKey: ToolbarNodeKey,
  targetKeyOrDirection: ToolbarNodeKey | 'up' | 'down'
): ActionToolbarLayoutConfig {
  const idx = config.barNodes.findIndex((n) => getToolbarNodeKey(n) === sourceKey);
  if (idx < 0) return config;

  let targetIdx = idx;
  if (targetKeyOrDirection === 'up') {
    targetIdx = Math.max(0, idx - 1);
  } else if (targetKeyOrDirection === 'down') {
    targetIdx = Math.min(config.barNodes.length - 1, idx + 1);
  } else {
    targetIdx = config.barNodes.findIndex((n) => getToolbarNodeKey(n) === targetKeyOrDirection);
    if (targetIdx < 0) return config;
  }

  if (targetIdx === idx) return config;
  const nextNodes = [...config.barNodes];
  const [moved] = nextNodes.splice(idx, 1);
  nextNodes.splice(targetIdx, 0, moved);

  return {
    ...config,
    barNodes: nextNodes,
  };
}

export function moveToolbarItemIntoFolder(
  config: ActionToolbarLayoutConfig,
  itemId: string,
  targetFolderId: string
): ActionToolbarLayoutConfig {
  const targetFolder = config.folders[targetFolderId];
  if (!targetFolder) return config;

  const nextFolders: Record<string, ToolbarFolderDef> = {};
  for (const [fId, fDef] of Object.entries(config.folders)) {
    nextFolders[fId] = {
      ...fDef,
      itemIds: fDef.itemIds.filter((id) => id !== itemId),
    };
  }
  nextFolders[targetFolderId] = {
    ...nextFolders[targetFolderId],
    itemIds: [...nextFolders[targetFolderId].itemIds, itemId],
  };

  const nextBarNodes = config.barNodes.filter(
    (node) => !(node.type === 'item' && node.id === itemId)
  );

  return {
    ...config,
    barNodes: nextBarNodes,
    folders: nextFolders,
  };
}

export function moveToolbarItemOutOfFolder(
  config: ActionToolbarLayoutConfig,
  itemId: string,
  insertAfterFolderId?: string
): ActionToolbarLayoutConfig {
  const nextFolders: Record<string, ToolbarFolderDef> = {};
  let sourceFolderId = insertAfterFolderId;

  for (const [fId, fDef] of Object.entries(config.folders)) {
    if (fDef.itemIds.includes(itemId) && !sourceFolderId) {
      sourceFolderId = fId;
    }
    nextFolders[fId] = {
      ...fDef,
      itemIds: fDef.itemIds.filter((id) => id !== itemId),
    };
  }

  const alreadyOnBar = config.barNodes.some(
    (node) => node.type === 'item' && node.id === itemId
  );
  if (alreadyOnBar) {
    return { ...config, folders: nextFolders };
  }

  const nextBarNodes = [...config.barNodes];
  const folderBarIdx = sourceFolderId
    ? nextBarNodes.findIndex((n) => n.type === 'folder' && n.folderId === sourceFolderId)
    : -1;

  if (folderBarIdx >= 0) {
    nextBarNodes.splice(folderBarIdx + 1, 0, { type: 'item', id: itemId });
  } else {
    nextBarNodes.push({ type: 'item', id: itemId });
  }

  return {
    ...config,
    barNodes: nextBarNodes,
    folders: nextFolders,
  };
}

export function reorderToolbarFolderItem(
  config: ActionToolbarLayoutConfig,
  folderId: string,
  itemId: string,
  targetIdOrDirection: string | 'up' | 'down'
): ActionToolbarLayoutConfig {
  const folder = config.folders[folderId];
  if (!folder) return config;

  const idx = folder.itemIds.indexOf(itemId);
  if (idx < 0) return config;

  let targetIdx = idx;
  if (targetIdOrDirection === 'up') {
    targetIdx = Math.max(0, idx - 1);
  } else if (targetIdOrDirection === 'down') {
    targetIdx = Math.min(folder.itemIds.length - 1, idx + 1);
  } else {
    targetIdx = folder.itemIds.indexOf(targetIdOrDirection);
    if (targetIdx < 0) return config;
  }

  if (targetIdx === idx) return config;
  const nextIds = [...folder.itemIds];
  const [moved] = nextIds.splice(idx, 1);
  nextIds.splice(targetIdx, 0, moved);

  return {
    ...config,
    folders: {
      ...config.folders,
      [folderId]: {
        ...folder,
        itemIds: nextIds,
      },
    },
  };
}

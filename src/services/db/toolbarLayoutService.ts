import { settingsService } from '@/services/db';
import {
  createDefaultToolbarLayout,
  normalizeToolbarLayout,
  type ActionToolbarLayoutConfig,
} from '@/utils/actionToolbarLayout';

const DOC_ID = 'actionToolbarLayouts';
const LOCAL_STORAGE_KEY = 'bsis_action_toolbar_layouts_v1';
const LOCAL_EVENT = 'bsis-action-toolbar-layouts-changed';

type LayoutsMap = Record<string, ActionToolbarLayoutConfig>;

const lastLocalSaveIsoByKey = new Map<string, string>();
const pendingDebounceTimers = new Map<string, ReturnType<typeof setTimeout>>();
const inflightWritesByKey = new Set<string>();

function readLocalLayoutsMap(): LayoutsMap {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as LayoutsMap) : {};
  } catch {
    return {};
  }
}

function writeLocalLayoutsMap(map: LayoutsMap, dispatch = true): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(map));
    if (dispatch) {
      window.dispatchEvent(new CustomEvent(LOCAL_EVENT, { detail: map }));
    }
  } catch {
    // ignore storage quota errors
  }
}

export function readCachedToolbarLayout(
  toolbarKey: string,
  knownIds: string[]
): ActionToolbarLayoutConfig {
  const map = readLocalLayoutsMap();
  const raw = map[toolbarKey];
  return raw ? normalizeToolbarLayout(raw, knownIds) : createDefaultToolbarLayout(knownIds);
}

export function subscribeToolbarLayout(
  toolbarKey: string,
  knownIds: string[],
  onChange: (config: ActionToolbarLayoutConfig) => void
): () => void {
  const knownKey = knownIds.join('|');
  const resolveIds = () => (knownKey ? knownKey.split('|') : []);

  const notifyFromMap = (map: LayoutsMap) => {
    const raw = map[toolbarKey];
    const ids = resolveIds();
    onChange(raw ? normalizeToolbarLayout(raw, ids) : createDefaultToolbarLayout(ids));
  };

  const onLocalChanged = (ev: Event) => {
    const detail = (ev as CustomEvent<LayoutsMap>)?.detail;
    notifyFromMap(detail && typeof detail === 'object' ? detail : readLocalLayoutsMap());
  };

  if (typeof window !== 'undefined') {
    window.addEventListener(LOCAL_EVENT, onLocalChanged);
  }

  const unsubRemote = settingsService.subscribeOne(DOC_ID, (docData: unknown) => {
    if (pendingDebounceTimers.has(toolbarKey) || inflightWritesByKey.has(toolbarKey)) {
      return;
    }
    if (!docData || typeof docData !== 'object') return;
    const obj = docData as Record<string, unknown>;
    const layoutsObj =
      obj.layouts && typeof obj.layouts === 'object' ? (obj.layouts as LayoutsMap) : {};
    const remoteForKey = layoutsObj[toolbarKey];
    const lastLocalIso = lastLocalSaveIsoByKey.get(toolbarKey) || '';

    if (!remoteForKey) {
      // Do not erase a newer local layout if Firestore doesn't have this key yet
      if (lastLocalIso) return;
      notifyFromMap(readLocalLayoutsMap());
      return;
    }

    const remoteIso = typeof remoteForKey.updatedAt === 'string' ? remoteForKey.updatedAt : '';
    if (lastLocalIso && remoteIso && remoteIso < lastLocalIso) {
      return;
    }

    const currentLocal = readLocalLayoutsMap();
    const merged: LayoutsMap = { ...currentLocal, ...layoutsObj };
    writeLocalLayoutsMap(merged, false);
    onChange(normalizeToolbarLayout(remoteForKey, resolveIds()));
  });

  return () => {
    if (typeof window !== 'undefined') {
      window.removeEventListener(LOCAL_EVENT, onLocalChanged);
    }
    if (typeof unsubRemote === 'function') {
      unsubRemote();
    }
  };
}

export function saveToolbarLayout(
  toolbarKey: string,
  config: ActionToolbarLayoutConfig
): Promise<void> {
  const nowIso = new Date().toISOString();
  lastLocalSaveIsoByKey.set(toolbarKey, nowIso);

  const stampedConfig: ActionToolbarLayoutConfig = {
    version: 1,
    barNodes: config.barNodes,
    folders: config.folders,
    updatedAt: nowIso,
  };

  const localMap = readLocalLayoutsMap();
  const nextMap: LayoutsMap = {
    ...localMap,
    [toolbarKey]: stampedConfig,
  };
  writeLocalLayoutsMap(nextMap, true);

  const existingTimer = pendingDebounceTimers.get(toolbarKey);
  if (existingTimer) clearTimeout(existingTimer);

  return new Promise((resolve, reject) => {
    const timer = setTimeout(async () => {
      pendingDebounceTimers.delete(toolbarKey);
      inflightWritesByKey.add(toolbarKey);
      try {
        const latestLocalMap = readLocalLayoutsMap();
        const latestConfig = latestLocalMap[toolbarKey] || stampedConfig;

        let remoteLayouts: LayoutsMap = {};
        try {
          const remoteDoc = await settingsService.getById(DOC_ID);
          if (
            remoteDoc &&
            typeof remoteDoc === 'object' &&
            remoteDoc.layouts &&
            typeof remoteDoc.layouts === 'object'
          ) {
            remoteLayouts = remoteDoc.layouts as LayoutsMap;
          }
        } catch {
          // ignore read error; keep local changes
        }

        const finalLayouts: LayoutsMap = {
          ...remoteLayouts,
          ...latestLocalMap,
          [toolbarKey]: latestConfig,
        };

        await settingsService.add(
          {
            layouts: finalLayouts,
            updatedAt: new Date().toISOString(),
          },
          DOC_ID
        );
        resolve();
      } catch (err) {
        reject(err);
      } finally {
        inflightWritesByKey.delete(toolbarKey);
      }
    }, 320);

    pendingDebounceTimers.set(toolbarKey, timer);
  });
}

export async function resetToolbarLayout(
  toolbarKey: string,
  knownIds: string[]
): Promise<ActionToolbarLayoutConfig> {
  const defaultCfg = createDefaultToolbarLayout(knownIds);
  await saveToolbarLayout(toolbarKey, defaultCfg);
  return defaultCfg;
}

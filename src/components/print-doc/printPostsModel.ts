import {
  generatePrintPageId,
  getPrintDocumentCount,
  getPrintPageCount,
  hasSavedPrintPages,
  type LessonPrintPage,
} from './printDocTypes';

export type PrintPostSourceCollection = 'lessons' | 'methodologies' | 'standalonePrints';
export type PrintPostScopeFilter = 'all' | 'linked' | 'standalone';

export interface PrintPostRecord {
  id?: string;
  title?: string;
  postCode?: string | number;
  author?: string;
  authorId?: string;
  authorRole?: string;
  date?: string;
  timestamp?: number;
  createdAt?: number;
  updatedAt?: number;
  tags?: unknown[];
  collectionName?: PrintPostSourceCollection;
  hasPrintPages?: boolean;
  printPageCount?: number;
  printDocumentCount?: number;
  printPages?: LessonPrintPage[];
  printPresets?: unknown[];
  [key: string]: unknown;
}

export interface PrintPostTagOption {
  id: string | number;
  name: string;
  color: string;
}

export interface UnifiedPrintPostItem {
  id: string;
  title: string;
  postCode?: string;
  author?: string;
  authorId?: string;
  date?: string;
  timestamp: number;
  updatedAt: number;
  tags: number[];
  collectionName: PrintPostSourceCollection;
  isStandalone: boolean;
  documentCount: number;
  pageCount: number;
  raw: PrintPostRecord;
}

export function generateStandalonePrintCode(): string {
  return `P-${Math.floor(1000 + Math.random() * 9000)}`;
}

/**
 * Clones an array of LessonPrintPage with fresh IDs while preserving
 * parent-child continuation links (`parentPageId`) cleanly.
 */
export function clonePrintPagesWithFreshIds(
  pages: LessonPrintPage[],
  owner?: { userId?: string; authorName?: string }
): LessonPrintPage[] {
  if (!Array.isArray(pages) || pages.length === 0) return [];
  const idMap = new Map<string, string>();
  for (const page of pages) {
    if (page?.id) {
      idMap.set(page.id, generatePrintPageId());
    }
  }
  const now = Date.now();
  return pages.map((page) => {
    const newId = idMap.get(page.id) || generatePrintPageId();
    const mappedParent =
      page.parentPageId && idMap.has(page.parentPageId)
        ? idMap.get(page.parentPageId)
        : undefined;
    const cloned: LessonPrintPage = {
      ...page,
      id: newId,
      updatedAt: now,
    };
    if (mappedParent) {
      cloned.parentPageId = mappedParent;
    } else {
      delete cloned.parentPageId;
      delete cloned.continuationIndex;
    }
    if (owner) {
      const uid = String(owner.userId || '').trim();
      const uname = String(owner.authorName || '').trim();
      if (uid) cloned.createdById = uid;
      else delete cloned.createdById;
      if (uname) cloned.createdByName = uname;
      else delete cloned.createdByName;
    }
    return cloned;
  });
}

function toUnifiedItem(
  raw: PrintPostRecord,
  collectionName: PrintPostSourceCollection
): UnifiedPrintPostItem {
  const ts = Number(raw?.timestamp) || Number(raw?.createdAt) || 0;
  const upd = Number(raw?.updatedAt) || ts;
  return {
    id: String(raw?.id || ''),
    title: String(raw?.title || 'Print Post គ្មានចំណងជើង'),
    ...(raw?.postCode ? { postCode: String(raw.postCode) } : {}),
    ...(raw?.author ? { author: String(raw.author) } : {}),
    ...(raw?.authorId ? { authorId: String(raw.authorId) } : {}),
    ...(raw?.date ? { date: String(raw.date) } : {}),
    timestamp: ts,
    updatedAt: upd,
    tags: Array.isArray(raw?.tags) ? raw.tags.map(Number).filter(Number.isFinite) : [],
    collectionName,
    isStandalone: collectionName === 'standalonePrints',
    documentCount: getPrintDocumentCount(raw),
    pageCount: getPrintPageCount(raw),
    raw,
  };
}

export function buildUnifiedPrintPostsList(params: {
  lessonsPosts: PrintPostRecord[];
  methodsPosts: PrintPostRecord[];
  standalonePrints: PrintPostRecord[];
}): UnifiedPrintPostItem[] {
  const linkedLessons = (params.lessonsPosts || [])
    .filter((p) => hasSavedPrintPages(p))
    .map((p) => toUnifiedItem(p, 'lessons'));
  const linkedMethods = (params.methodsPosts || [])
    .filter((p) => hasSavedPrintPages(p))
    .map((p) => toUnifiedItem(p, 'methodologies'));
  const standalones = (params.standalonePrints || []).map((p) =>
    toUnifiedItem(p, 'standalonePrints')
  );

  return [...standalones, ...linkedLessons, ...linkedMethods].sort(
    (a, b) => (b.updatedAt || b.timestamp) - (a.updatedAt || a.timestamp)
  );
}

export function filterPrintPosts(
  items: UnifiedPrintPostItem[],
  opts: {
    scope: PrintPostScopeFilter;
    searchQuery: string;
    ownerFilter: 'all' | 'mine' | 'others';
    tagId: string;
    currentUserId?: string;
    currentUserName?: string;
  }
): UnifiedPrintPostItem[] {
  const q = opts.searchQuery.trim().toLowerCase();
  const uid = String(opts.currentUserId || '').trim();
  const uname = String(opts.currentUserName || '').trim().toLowerCase();
  const selectedTagNum = opts.tagId && opts.tagId !== 'all' ? Number(opts.tagId) : null;

  return items.filter((item) => {
    if (opts.scope === 'linked' && item.isStandalone) return false;
    if (opts.scope === 'standalone' && !item.isStandalone) return false;

    if (q) {
      const matchesTitle = item.title.toLowerCase().includes(q);
      const matchesCode = (item.postCode || '').toLowerCase().includes(q);
      const matchesAuthor = (item.author || '').toLowerCase().includes(q);
      if (!matchesTitle && !matchesCode && !matchesAuthor) return false;
    }

    if (opts.ownerFilter === 'mine' || opts.ownerFilter === 'others') {
      const isMine =
        (Boolean(uid) && item.authorId === uid) ||
        (!item.authorId && Boolean(uname) && (item.author || '').toLowerCase() === uname);
      if (opts.ownerFilter === 'mine' && !isMine) return false;
      if (opts.ownerFilter === 'others' && isMine) return false;
    }

    if (selectedTagNum !== null && Number.isFinite(selectedTagNum)) {
      if (!item.tags.includes(selectedTagNum)) return false;
    }

    return true;
  });
}

import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  writeBatch,
  type DocumentData,
} from 'firebase/firestore';
import { db } from '@/lib/firebaseClient';
import { uploadLessonPrintImage } from '@/services/db/StorageService';
import { recordAuditLog } from './auditLogService';
import {
  extractDataImageUris,
  groupPrintPagesIntoDocuments,
  normalizePrintPagesList,
  normalizePrintPresetsList,
  serializePrintPagesForDb,
  serializePrintPresetsForDb,
  type LessonPrintPage,
  type LessonPrintPreset,
  type PrintDocumentGroup,
  type PrintDocumentMeta,
} from '@/components/print-doc/printDocTypes';

const PRINT_SUBCOLLECTION = 'printData';
const META_DOC_ID = 'meta';
const SAFE_DOC_BYTE_LIMIT = 720_000;
const CHUNK_TARGET_BYTES = 620_000;
const BATCH_OP_LIMIT = 400;

export interface LoadedPostPrintData {
  pages: LessonPrintPage[];
  groups: PrintDocumentGroup[];
  presets: LessonPrintPreset[];
  fromSubcollection: boolean;
  updatedAt: number;
}

const memoryCache = new Map<string, LoadedPostPrintData>();

function cacheKey(collectionName: string, postId: string): string {
  return `${collectionName}:${postId}`;
}

export function invalidatePrintDataCache(collectionName?: string, postId?: string): void {
  if (!collectionName || !postId) {
    memoryCache.clear();
    return;
  }
  memoryCache.delete(cacheKey(collectionName, postId));
}

function sanitizeFirestoreDocKey(rawId: string): string {
  const safe = String(rawId || 'doc').replace(/[^a-zA-Z0-9_-]/g, '_');
  return safe || 'doc';
}

function docGroupKey(docId: string): string {
  return `doc_${sanitizeFirestoreDocKey(docId)}`;
}

function docChunkKey(docId: string, chunkIndex: number): string {
  return `${docGroupKey(docId)}_chunk_${chunkIndex}`;
}

function utf8ByteSize(value: unknown): number {
  const json = JSON.stringify(value) || '';
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(json).length;
  }
  return unescape(encodeURIComponent(json)).length;
}

function dataUriToBlob(dataUri: string): { blob: Blob; ext: string } | null {
  try {
    const commaIdx = dataUri.indexOf(',');
    if (commaIdx === -1) return null;
    const header = dataUri.slice(0, commaIdx);
    const base64Data = dataUri.slice(commaIdx + 1);
    const mimeMatch = header.match(/data:([^;]+);base64/i);
    const mime = mimeMatch ? mimeMatch[1] : 'image/png';
    const extRaw = mime.split('/')[1] || 'png';
    const ext = extRaw.replace(/[^a-z0-9]/gi, '').slice(0, 8) || 'png';
    const binary = atob(base64Data);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return {
      blob: new Blob([bytes], { type: mime }),
      ext,
    };
  } catch {
    return null;
  }
}

async function uploadDataImageOnce(
  dataUri: string,
  cache: Map<string, Promise<string>>,
  prefix: string,
): Promise<string> {
  if (!dataUri.startsWith('data:image/')) return dataUri;
  const existing = cache.get(dataUri);
  if (existing) return existing;

  const task = (async () => {
    const parsed = dataUriToBlob(dataUri);
    if (!parsed) return dataUri;
    try {
      const fileName = `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}.${parsed.ext}`;
      const uploadedUrl = await uploadLessonPrintImage(parsed.blob, fileName);
      return uploadedUrl || dataUri;
    } catch (err) {
      console.warn('Print data image upload fallback (kept original URI):', err);
      return dataUri;
    }
  })();

  cache.set(dataUri, task);
  return task;
}

async function replaceInlineHtmlDataImages(
  html: string,
  cache: Map<string, Promise<string>>,
  prefix: string,
): Promise<string> {
  if (!html || !html.includes('data:image/')) return html;
  const uris = extractDataImageUris(html);
  if (uris.length === 0) return html;
  let nextHtml = html;
  for (const uri of uris) {
    const cdnUrl = await uploadDataImageOnce(uri, cache, prefix);
    if (cdnUrl && cdnUrl !== uri) {
      nextHtml = nextHtml.split(uri).join(cdnUrl);
    }
  }
  return nextHtml;
}

/**
 * Replace any inline data:image/... URIs inside print pages with Cloudinary URLs
 * before persisting into Firestore subcollection documents.
 */
export async function sanitizePrintPagesImagesForDb(
  pages: LessonPrintPage[],
  targetPageIds?: Set<string>,
): Promise<LessonPrintPage[]> {
  const uploadCache = new Map<string, Promise<string>>();
  const result: LessonPrintPage[] = [];

  for (let i = 0; i < pages.length; i += 1) {
    const page = pages[i];
    if (targetPageIds && !targetPageIds.has(page.id)) {
      result.push(page);
      continue;
    }

    const prefix = `print_${sanitizeFirestoreDocKey(page.id)}`;
    let nextPage = page;
    let changed = false;

    const nextHtml = await replaceInlineHtmlDataImages(page.html, uploadCache, `${prefix}_html`);
    if (nextHtml !== page.html) {
      nextPage = { ...nextPage, html: nextHtml };
      changed = true;
    }

    if (page.headerImageUrl?.startsWith('data:image/')) {
      const url = await uploadDataImageOnce(page.headerImageUrl, uploadCache, `${prefix}_hdr`);
      if (url !== page.headerImageUrl) {
        nextPage = { ...nextPage, headerImageUrl: url };
        changed = true;
      }
    }

    if (page.footerImageUrl?.startsWith('data:image/')) {
      const url = await uploadDataImageOnce(page.footerImageUrl, uploadCache, `${prefix}_ftr`);
      if (url !== page.footerImageUrl) {
        nextPage = { ...nextPage, footerImageUrl: url };
        changed = true;
      }
    }

    if (page.watermarkImageUrl?.startsWith('data:image/')) {
      const url = await uploadDataImageOnce(page.watermarkImageUrl, uploadCache, `${prefix}_wm`);
      if (url !== page.watermarkImageUrl) {
        nextPage = { ...nextPage, watermarkImageUrl: url };
        changed = true;
      }
    }

    if (Array.isArray(page.floatingItems) && page.floatingItems.length > 0) {
      let floatingChanged = false;
      const nextFloating = await Promise.all(
        page.floatingItems.map(async (item, fIdx) => {
          let nextItem = item;
          if (item.imageUrl?.startsWith('data:image/')) {
            const url = await uploadDataImageOnce(item.imageUrl, uploadCache, `${prefix}_fl${fIdx}`);
            if (url !== item.imageUrl) {
              nextItem = { ...nextItem, imageUrl: url };
              floatingChanged = true;
            }
          }
          if (item.html && item.html.includes('data:image/')) {
            const cleaned = await replaceInlineHtmlDataImages(item.html, uploadCache, `${prefix}_flh${fIdx}`);
            if (cleaned !== item.html) {
              nextItem = { ...nextItem, html: cleaned };
              floatingChanged = true;
            }
          }
          return nextItem;
        }),
      );
      if (floatingChanged) {
        nextPage = { ...nextPage, floatingItems: nextFloating };
        changed = true;
      }
    }

    result.push(changed ? nextPage : page);
  }

  return result;
}

function splitPagesIntoChunks(pages: LessonPrintPage[], maxChunkBytes = CHUNK_TARGET_BYTES): LessonPrintPage[][] {
  const chunks: LessonPrintPage[][] = [];
  let current: LessonPrintPage[] = [];

  for (const page of pages) {
    const candidate = [...current, page];
    if (current.length > 0 && utf8ByteSize(candidate) > maxChunkBytes) {
      chunks.push(current);
      current = [page];
    } else {
      current = candidate;
    }
  }
  if (current.length > 0) {
    chunks.push(current);
  }
  return chunks;
}

interface BatchWriteOp {
  type: 'set' | 'update' | 'delete';
  ref: ReturnType<typeof doc>;
  data?: DocumentData;
  merge?: boolean;
}

async function commitBatchOperations(ops: BatchWriteOp[]): Promise<void> {
  for (let i = 0; i < ops.length; i += BATCH_OP_LIMIT) {
    const slice = ops.slice(i, i + BATCH_OP_LIMIT);
    const batch = writeBatch(db);
    for (const op of slice) {
      if (op.type === 'set') {
        if (op.merge) {
          batch.set(op.ref, op.data || {}, { merge: true });
        } else {
          batch.set(op.ref, op.data || {});
        }
      } else if (op.type === 'update') {
        batch.update(op.ref, op.data || {});
      } else {
        batch.delete(op.ref);
      }
    }
    await batch.commit();
  }
}

export async function loadPostPrintData(
  collectionName: string,
  postId: string,
  fallbackPost?: any,
  options?: { forceRefresh?: boolean },
): Promise<LoadedPostPrintData> {
  const key = cacheKey(collectionName, postId);
  if (!options?.forceRefresh && memoryCache.has(key)) {
    return memoryCache.get(key)!;
  }

  const subColRef = collection(db, collectionName, postId, PRINT_SUBCOLLECTION);
  const snapshot = await getDocs(subColRef);

  if (!snapshot.empty) {
    let metaData: any = null;
    const rawDocs = new Map<string, any>();

    snapshot.forEach((snapDoc) => {
      if (snapDoc.id === META_DOC_ID) {
        metaData = snapDoc.data();
      } else {
        rawDocs.set(snapDoc.id, snapDoc.data());
      }
    });

    const docOrder: string[] = Array.isArray(metaData?.docOrder)
      ? metaData.docOrder.filter((id: unknown) => typeof id === 'string' && id.trim().length > 0)
      : [];

    // Include any unindexed doc_ entries so nothing is ever hidden if meta lagged
    const orderedKeys = [...docOrder.map((id) => docGroupKey(id))];
    for (const keyId of rawDocs.keys()) {
      if (keyId.startsWith('doc_') && !keyId.includes('_chunk_') && !orderedKeys.includes(keyId)) {
        orderedKeys.push(keyId);
      }
    }

    const assembledPages: LessonPrintPage[] = [];
    for (const groupDocId of orderedKeys) {
      const header = rawDocs.get(groupDocId);
      if (!header) continue;
      const chunkCount = Number(header.chunkCount) || 0;
      if (chunkCount > 0) {
        const logicalDocId = typeof header.docId === 'string' && header.docId ? header.docId : groupDocId.slice(4);
        for (let c = 0; c < chunkCount; c += 1) {
          const chunk = rawDocs.get(docChunkKey(logicalDocId, c));
          if (Array.isArray(chunk?.pages)) {
            assembledPages.push(...chunk.pages);
          }
        }
      } else if (Array.isArray(header.pages)) {
        assembledPages.push(...header.pages);
      }
    }

    const normalizedPages = normalizePrintPagesList(assembledPages);
    const fallbackPresets =
      Array.isArray(metaData?.printPresets)
        ? metaData.printPresets
        : Array.isArray(fallbackPost?.printPresets)
          ? fallbackPost.printPresets
          : [];
    const normalizedPresets = normalizePrintPresetsList(fallbackPresets);
    const groups = groupPrintPagesIntoDocuments(normalizedPages);
    const result: LoadedPostPrintData = {
      pages: normalizedPages,
      groups,
      presets: normalizedPresets,
      fromSubcollection: true,
      updatedAt: Number(metaData?.updatedAt) || Date.now(),
    };
    memoryCache.set(key, result);
    return result;
  }

  // Subcollection is empty: dual-read from fallbackPost or fetch parent doc once if omitted
  let sourcePost = fallbackPost;
  if (!sourcePost) {
    try {
      const parentSnap = await getDoc(doc(db, collectionName, postId));
      if (parentSnap.exists()) {
        sourcePost = { id: parentSnap.id, ...parentSnap.data() };
      }
    } catch (err) {
      console.warn('Unable to read parent fallback for print data:', err);
    }
  }

  const normalizedPages = normalizePrintPagesList(sourcePost?.printPages);
  const normalizedPresets = normalizePrintPresetsList(sourcePost?.printPresets);
  const groups = groupPrintPagesIntoDocuments(normalizedPages);
  const result: LoadedPostPrintData = {
    pages: normalizedPages,
    groups,
    presets: normalizedPresets,
    fromSubcollection: false,
    updatedAt: Date.now(),
  };
  memoryCache.set(key, result);
  return result;
}

export async function savePostPrintData(
  collectionName: string,
  postId: string,
  rawPages: LessonPrintPage[],
  rawPresets?: LessonPrintPreset[],
  options?: {
    dirtyDocIds?: string[];
    stripLegacyParentFields?: boolean;
    skipImageUpload?: boolean;
  },
): Promise<LoadedPostPrintData> {
  const now = Date.now();
  const normalizedInput = normalizePrintPagesList(rawPages);

  let targetPageIds: Set<string> | undefined;
  if (options?.dirtyDocIds && options.dirtyDocIds.length > 0) {
    const dirtySet = new Set(options.dirtyDocIds);
    targetPageIds = new Set(
      normalizedInput
        .filter((p) => dirtySet.has(p.id) || (p.parentPageId && dirtySet.has(p.parentPageId)))
        .map((p) => p.id),
    );
  }

  const sanitizedPages = options?.skipImageUpload
    ? normalizedInput
    : await sanitizePrintPagesImagesForDb(normalizedInput, targetPageIds);

  const serializedPages = serializePrintPagesForDb(sanitizedPages);
  const groups = groupPrintPagesIntoDocuments(serializedPages);

  const subColRef = collection(db, collectionName, postId, PRINT_SUBCOLLECTION);
  const existingSnapshot = await getDocs(subColRef);
  const existingMetaDoc = existingSnapshot.docs.find((d) => d.id === META_DOC_ID)?.data();
  const existingDocIds = new Set(existingSnapshot.docs.map((d) => d.id));

  const nextPresets =
    rawPresets !== undefined
      ? serializePrintPresetsForDb(rawPresets)
      : serializePrintPresetsForDb(existingMetaDoc?.printPresets || []);

  const docsMeta: PrintDocumentMeta[] = groups.map((g) => ({
    docId: g.docId,
    title: g.title,
    template: g.template,
    orientation: g.orientation,
    pageCount: g.pageCount,
    updatedAt: g.updatedAt,
  }));

  const ops: BatchWriteOp[] = [];
  const metaRef = doc(db, collectionName, postId, PRINT_SUBCOLLECTION, META_DOC_ID);
  ops.push({
    type: 'set',
    ref: metaRef,
    data: {
      docOrder: groups.map((g) => g.docId),
      docsMeta,
      printPresets: nextPresets,
      migratedFromLegacy: true,
      updatedAt: now,
    },
  });

  const keepSubDocIds = new Set<string>([META_DOC_ID]);
  const dirtyDocSet = options?.dirtyDocIds ? new Set(options.dirtyDocIds) : null;

  for (const group of groups) {
    const groupDocId = docGroupKey(group.docId);
    keepSubDocIds.add(groupDocId);

    const existingHeader = existingSnapshot.docs.find((d) => d.id === groupDocId)?.data();
    const prevChunkCount = Number(existingHeader?.chunkCount) || 0;
    const mustWriteGroup =
      !dirtyDocSet || dirtyDocSet.has(group.docId) || !existingDocIds.has(groupDocId);

    if (!mustWriteGroup) {
      for (let c = 0; c < prevChunkCount; c += 1) {
        keepSubDocIds.add(docChunkKey(group.docId, c));
      }
      continue;
    }

    const singlePayload = {
      docId: group.docId,
      pages: group.pages,
      chunkCount: 0,
      updatedAt: now,
    };

    const groupDocRef = doc(db, collectionName, postId, PRINT_SUBCOLLECTION, groupDocId);
    if (utf8ByteSize(singlePayload) < SAFE_DOC_BYTE_LIMIT) {
      ops.push({
        type: 'set',
        ref: groupDocRef,
        data: singlePayload,
      });
    } else {
      const chunks = splitPagesIntoChunks(group.pages);
      ops.push({
        type: 'set',
        ref: groupDocRef,
        data: {
          docId: group.docId,
          pages: [],
          chunkCount: chunks.length,
          updatedAt: now,
        },
      });
      chunks.forEach((slice, cIdx) => {
        const chunkId = docChunkKey(group.docId, cIdx);
        keepSubDocIds.add(chunkId);
        ops.push({
          type: 'set',
          ref: doc(db, collectionName, postId, PRINT_SUBCOLLECTION, chunkId),
          data: {
            docId: group.docId,
            chunkIndex: cIdx,
            pages: slice,
            updatedAt: now,
          },
        });
      });
    }
  }

  for (const existingDoc of existingSnapshot.docs) {
    if (!keepSubDocIds.has(existingDoc.id)) {
      ops.push({
        type: 'delete',
        ref: doc(db, collectionName, postId, PRINT_SUBCOLLECTION, existingDoc.id),
      });
    }
  }

  const parentRef = doc(db, collectionName, postId);
  const parentSummaryUpdate: Record<string, any> = {
    hasPrintPages: groups.length > 0,
    printPageCount: serializedPages.length,
    printDocumentCount: groups.length,
  };
  if (options?.stripLegacyParentFields !== false) {
    parentSummaryUpdate.printPages = deleteField();
    parentSummaryUpdate.printPresets = deleteField();
  }
  ops.push({
    type: 'update',
    ref: parentRef,
    data: parentSummaryUpdate,
  });

  await commitBatchOperations(ops);

  void recordAuditLog({
    module: 'printData',
    storageTarget: 'primaryFirestore',
    collectionPath: `${collectionName}/${postId}/printData`,
    entityId: postId,
    action: existingSnapshot.empty ? 'create' : 'update',
    before: null,
    after: {
      printDocumentCount: groups.length,
      printPageCount: serializedPages.length,
      docTitles: groups.map((g) => g.title).join(', '),
    },
    meta: {
      entityLabel: `Print Folder (${groups.length} ឯកសារ · ${serializedPages.length} ទំព័រ)`,
      source: 'print_data_save',
    },
  });

  const result: LoadedPostPrintData = {
    pages: serializedPages,
    groups,
    presets: nextPresets,
    fromSubcollection: true,
    updatedAt: now,
  };
  memoryCache.set(cacheKey(collectionName, postId), result);
  return result;
}

export async function savePostPrintPresetsOnly(
  collectionName: string,
  postId: string,
  rawPresets: LessonPrintPreset[],
  fallbackPages?: LessonPrintPage[],
): Promise<LessonPrintPreset[]> {
  const serializedPresets = serializePrintPresetsForDb(rawPresets);
  const now = Date.now();
  const metaRef = doc(db, collectionName, postId, PRINT_SUBCOLLECTION, META_DOC_ID);
  const metaSnap = await getDoc(metaRef);

  if (metaSnap.exists()) {
    await setDoc(
      metaRef,
      {
        printPresets: serializedPresets,
        updatedAt: now,
      },
      { merge: true },
    );
    try {
      await updateDoc(doc(db, collectionName, postId), {
        printPresets: deleteField(),
      });
    } catch {
      // Ignore if parent doc was already cleaned or lacks field
    }
    const cached = memoryCache.get(cacheKey(collectionName, postId));
    if (cached) {
      memoryCache.set(cacheKey(collectionName, postId), {
        ...cached,
        presets: serializedPresets,
        updatedAt: now,
      });
    }
    return serializedPresets;
  }

  // If subcollection isn't created yet, load full fallback data (parent doc or caller pages) first
  const loaded = await loadPostPrintData(
    collectionName,
    postId,
    fallbackPages !== undefined
      ? { printPages: fallbackPages, printPresets: serializedPresets }
      : undefined,
    { forceRefresh: true },
  );
  await savePostPrintData(collectionName, postId, loaded.pages, serializedPresets, {
    stripLegacyParentFields: true,
  });
  return serializedPresets;
}

export async function deletePostPrintData(collectionName: string, postId: string): Promise<void> {
  invalidatePrintDataCache(collectionName, postId);
  const subColRef = collection(db, collectionName, postId, PRINT_SUBCOLLECTION);
  const snapshot = await getDocs(subColRef);
  if (snapshot.empty) return;
  const ops: BatchWriteOp[] = snapshot.docs.map((snapDoc) => ({
    type: 'delete',
    ref: doc(db, collectionName, postId, PRINT_SUBCOLLECTION, snapDoc.id),
  }));
  await commitBatchOperations(ops);
  void recordAuditLog({
    module: 'printData',
    storageTarget: 'primaryFirestore',
    collectionPath: `${collectionName}/${postId}/printData`,
    entityId: postId,
    action: 'delete',
    before: { docCount: snapshot.docs.length },
    after: null,
    meta: {
      entityLabel: `Print Folder (${snapshot.docs.length} ឯកសារ)`,
      source: 'print_data_delete',
    },
  });
}

export async function movePostPrintData(
  fromCollection: string,
  fromPostId: string,
  toCollection: string,
  toPostId: string,
  fallbackPost?: any,
): Promise<LoadedPostPrintData> {
  const loaded = await loadPostPrintData(fromCollection, fromPostId, fallbackPost, {
    forceRefresh: true,
  });
  let saved: LoadedPostPrintData;
  if (loaded.pages.length > 0 || loaded.presets.length > 0) {
    saved = await savePostPrintData(toCollection, toPostId, loaded.pages, loaded.presets, {
      stripLegacyParentFields: true,
    });
  } else {
    saved = {
      pages: [],
      groups: [],
      presets: [],
      fromSubcollection: false,
      updatedAt: Date.now(),
    };
  }
  await deletePostPrintData(fromCollection, fromPostId);
  return saved;
}

export async function migratePostPrintDataIfNeeded(
  collectionName: string,
  post: any,
): Promise<{ migrated: boolean; docCount: number; pageCount: number }> {
  if (!post?.id) return { migrated: false, docCount: 0, pageCount: 0 };
  const hasLegacyPages = Array.isArray(post.printPages) && post.printPages.length > 0;
  const hasLegacyPresets = Array.isArray(post.printPresets) && post.printPresets.length > 0;
  if (!hasLegacyPages && !hasLegacyPresets && !Array.isArray(post.printPages)) {
    return {
      migrated: false,
      docCount: Number(post.printDocumentCount) || 0,
      pageCount: Number(post.printPageCount) || 0,
    };
  }

  const subColRef = collection(db, collectionName, post.id, PRINT_SUBCOLLECTION);
  const existing = await getDocs(subColRef);
  if (!existing.empty && !hasLegacyPages) {
    // Empty legacy printPages array on already-migrated parent doc -> just strip legacy field
    await updateDoc(doc(db, collectionName, post.id), {
      printPages: deleteField(),
      printPresets: deleteField(),
    });
    return {
      migrated: true,
      docCount: Number(post.printDocumentCount) || 0,
      pageCount: Number(post.printPageCount) || 0,
    };
  }

  const loaded = await loadPostPrintData(collectionName, post.id, post, { forceRefresh: true });
  const saved = await savePostPrintData(collectionName, post.id, loaded.pages, loaded.presets, {
    stripLegacyParentFields: true,
  });
  return {
    migrated: true,
    docCount: saved.groups.length,
    pageCount: saved.pages.length,
  };
}

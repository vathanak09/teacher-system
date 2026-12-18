import {
  DeleteObjectCommand,
  GetObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
} from '@aws-sdk/client-s3';
import { NextRequest, NextResponse } from 'next/server';
import { getR2Client, getR2Status, sanitizeR2ObjectKey } from '@/lib/r2Client';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const INDEX_KEY = 'homework_db/index.json';
const MIGRATION_MARKER_KEY = 'homework_db/_rtdb_migrated.json';
const RECORD_PREFIX = 'homework_db/records/';

type HomeworkRecordPayload = Record<string, unknown> & {
  id: string;
  classId?: string;
  title?: string;
  attachments?: Array<{ key?: string }>;
  r2RecordKey?: string;
  createdAt?: string;
  updatedAt?: string;
  dueDate?: string;
};

interface IndexFileShape {
  version: 1;
  updatedAt: string;
  items: HomeworkRecordPayload[];
}

let writeQueue: Promise<unknown> = Promise.resolve();

function enqueueR2Write<T>(task: () => Promise<T>): Promise<T> {
  const next = writeQueue.then(task, task);
  writeQueue = next.catch(() => undefined);
  return next;
}

function sanitizeRecordId(rawId: unknown): string {
  const clean = String(rawId || '')
    .trim()
    .replace(/[^a-zA-Z0-9._-]/g, '_');
  return clean || `hw_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function recordKeyForId(id: string): string {
  return `${RECORD_PREFIX}${sanitizeRecordId(id)}.json`;
}

function sortRecordsNewestFirst<T extends HomeworkRecordPayload>(items: T[]): T[] {
  return [...items].sort((a, b) => {
    const ta = Date.parse(String(a.updatedAt || a.createdAt || a.dueDate || 0)) || 0;
    const tb = Date.parse(String(b.updatedAt || b.createdAt || b.dueDate || 0)) || 0;
    return tb - ta;
  });
}

function isNotFoundError(err: unknown): boolean {
  const e = err as { name?: string; Code?: string; $metadata?: { httpStatusCode?: number } };
  return (
    e?.$metadata?.httpStatusCode === 404 ||
    e?.name === 'NoSuchKey' ||
    e?.Code === 'NoSuchKey'
  );
}

async function readJsonFromR2<T>(key: string): Promise<T | null> {
  const { client, config } = getR2Client();
  try {
    const obj = await client.send(
      new GetObjectCommand({
        Bucket: config.bucketName,
        Key: key,
      })
    );
    if (!obj.Body) return null;
    const text = await obj.Body.transformToString('utf-8');
    if (!text.trim()) return null;
    return JSON.parse(text) as T;
  } catch (err) {
    if (isNotFoundError(err)) return null;
    throw err;
  }
}

async function writeJsonToR2(key: string, payload: unknown): Promise<void> {
  const { client, config } = getR2Client();
  const body = JSON.stringify(payload, null, 2);
  await client.send(
    new PutObjectCommand({
      Bucket: config.bucketName,
      Key: key,
      Body: Buffer.from(body, 'utf-8'),
      ContentType: 'application/json; charset=utf-8',
      CacheControl: 'no-store',
    })
  );
}

async function deleteObjectSafe(key: string): Promise<void> {
  const cleanKey = sanitizeR2ObjectKey(key);
  if (!cleanKey) return;
  const { client, config } = getR2Client();
  try {
    await client.send(
      new DeleteObjectCommand({
        Bucket: config.bucketName,
        Key: cleanKey,
      })
    );
  } catch (err) {
    if (!isNotFoundError(err)) {
      console.warn('[api/r2/homework deleteObjectSafe]', cleanKey, err);
    }
  }
}

async function rebuildIndexFromRecordObjects(): Promise<HomeworkRecordPayload[]> {
  const { client, config } = getR2Client();
  const keys: string[] = [];
  let token: string | undefined;

  do {
    const listRes = await client.send(
      new ListObjectsV2Command({
        Bucket: config.bucketName,
        Prefix: RECORD_PREFIX,
        ContinuationToken: token,
        MaxKeys: 500,
      })
    );
    (listRes.Contents || []).forEach((obj) => {
      if (obj.Key && obj.Key.endsWith('.json')) {
        keys.push(obj.Key);
      }
    });
    token = listRes.IsTruncated ? listRes.NextContinuationToken : undefined;
  } while (token);

  const loaded: HomeworkRecordPayload[] = [];
  const batchSize = 16;
  for (let i = 0; i < keys.length; i += batchSize) {
    const slice = keys.slice(i, i + batchSize);
    const results = await Promise.all(slice.map((k) => readJsonFromR2<HomeworkRecordPayload>(k)));
    for (const item of results) {
      if (item && typeof item === 'object' && item.id) {
        loaded.push(item);
      }
    }
  }

  const sorted = sortRecordsNewestFirst(loaded);
  if (sorted.length > 0) {
    await writeJsonToR2(INDEX_KEY, {
      version: 1,
      updatedAt: new Date().toISOString(),
      items: sorted,
    } satisfies IndexFileShape);
  }
  return sorted;
}

async function loadIndexItems(forceRebuild = false): Promise<HomeworkRecordPayload[]> {
  if (!forceRebuild) {
    const idx = await readJsonFromR2<IndexFileShape>(INDEX_KEY);
    if (idx && Array.isArray(idx.items)) {
      return sortRecordsNewestFirst(idx.items.filter((x) => x && typeof x === 'object' && x.id));
    }
  }
  return rebuildIndexFromRecordObjects();
}

async function saveIndexItems(items: HomeworkRecordPayload[]): Promise<HomeworkRecordPayload[]> {
  const sorted = sortRecordsNewestFirst(items);
  await writeJsonToR2(INDEX_KEY, {
    version: 1,
    updatedAt: new Date().toISOString(),
    items: sorted,
  } satisfies IndexFileShape);
  return sorted;
}

function r2NotConfiguredResponse() {
  const status = getR2Status();
  return NextResponse.json(
    {
      error: `Cloudflare R2 មិនទាន់បានកំណត់ទេ (ខ្វះ៖ ${status.missingKeys.join(', ')})`,
      configured: false,
    },
    { status: 400 }
  );
}

export async function GET(req: NextRequest) {
  const status = getR2Status();
  if (!status.configured) return r2NotConfiguredResponse();

  try {
    const rebuild = req.nextUrl.searchParams.get('rebuild') === '1';
    const [items, marker] = await Promise.all([
      loadIndexItems(rebuild),
      readJsonFromR2<{ done?: boolean }>(MIGRATION_MARKER_KEY),
    ]);

    return NextResponse.json({
      ok: true,
      source: 'cloudflare-r2',
      bucketName: status.bucketName,
      migratedFromRtdb: Boolean(marker?.done),
      items,
    });
  } catch (error: unknown) {
    const err = error as { message?: string };
    console.error('[api/r2/homework GET]', error);
    return NextResponse.json(
      { error: err?.message || 'មិនអាចទាញទិន្នន័យ Homework ពី Cloudflare R2 បានទេ' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const status = getR2Status();
  if (!status.configured) return r2NotConfiguredResponse();

  try {
    const body = (await req.json()) as {
      record?: Record<string, unknown>;
      records?: Record<string, unknown>[];
      markRtdbMigrated?: boolean;
      skipIfExists?: boolean;
    };

    const incomingRaw = Array.isArray(body?.records)
      ? body.records
      : body?.record
        ? [body.record]
        : [];

    if (incomingRaw.length === 0 && !body?.markRtdbMigrated) {
      return NextResponse.json({ error: 'មិនមានទិន្នន័យសម្រាប់រក្សាទុកទេ' }, { status: 400 });
    }

    const result = await enqueueR2Write(async () => {
      const currentItems = await loadIndexItems(false);
      const byId = new Map<string, HomeworkRecordPayload>();
      currentItems.forEach((it) => {
        if (it?.id) byId.set(String(it.id), it);
      });

      const nowIso = new Date().toISOString();
      const savedRecords: HomeworkRecordPayload[] = [];

      for (const raw of incomingRaw) {
        if (!raw || typeof raw !== 'object') continue;
        const id = sanitizeRecordId(raw.id);
        if (body.skipIfExists && byId.has(id)) {
          continue;
        }
        const key = recordKeyForId(id);
        const prepared: HomeworkRecordPayload = {
          ...raw,
          id,
          r2RecordKey: key,
          storageProvider: 'cloudflare-r2',
          createdAt: String(raw.createdAt || nowIso),
          updatedAt: String(raw.updatedAt || nowIso),
        };
        await writeJsonToR2(key, prepared);
        byId.set(id, prepared);
        savedRecords.push(prepared);
      }

      const allItems = await saveIndexItems(Array.from(byId.values()));

      if (body.markRtdbMigrated) {
        await writeJsonToR2(MIGRATION_MARKER_KEY, {
          done: true,
          migratedAt: nowIso,
          importedCount: savedRecords.length,
        });
      }

      return { savedRecords, allItems };
    });

    return NextResponse.json({
      ok: true,
      source: 'cloudflare-r2',
      createdIds: result.savedRecords.map((r) => r.id),
      saved: result.savedRecords,
      items: result.allItems,
    });
  } catch (error: unknown) {
    const err = error as { message?: string };
    console.error('[api/r2/homework POST]', error);
    return NextResponse.json(
      { error: err?.message || 'មិនអាចរក្សាទុក Homework ចូល Cloudflare R2 បានទេ' },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  const status = getR2Status();
  if (!status.configured) return r2NotConfiguredResponse();

  try {
    const body = (await req.json()) as {
      id?: string;
      patch?: Record<string, unknown>;
    };
    const id = sanitizeRecordId(body?.id);
    if (!body?.id || !body?.patch || typeof body.patch !== 'object') {
      return NextResponse.json({ error: 'ទិន្នន័យកែប្រែមិនត្រឹមត្រូវ' }, { status: 400 });
    }
    const patch = body.patch;

    const result = await enqueueR2Write(async () => {
      const currentItems = await loadIndexItems(false);
      const key = recordKeyForId(id);
      const existingFromIndex = currentItems.find((it) => it.id === id);
      const existingFromFile = existingFromIndex || (await readJsonFromR2<HomeworkRecordPayload>(key));
      if (!existingFromFile) {
        return null;
      }

      const nowIso = new Date().toISOString();
      const updated: HomeworkRecordPayload = {
        ...existingFromFile,
        ...patch,
        id,
        r2RecordKey: key,
        storageProvider: 'cloudflare-r2',
        updatedAt: String(patch.updatedAt || nowIso),
      };

      await writeJsonToR2(key, updated);

      const nextList = currentItems.map((it) => (it.id === id ? updated : it));
      if (!nextList.some((it) => it.id === id)) {
        nextList.unshift(updated);
      }
      const allItems = await saveIndexItems(nextList);
      return { updated, allItems };
    });

    if (!result) {
      return NextResponse.json({ error: 'រកមិនឃើញកិច្ចការនេះក្នុង Cloudflare R2 ទេ' }, { status: 404 });
    }

    return NextResponse.json({
      ok: true,
      source: 'cloudflare-r2',
      item: result.updated,
      items: result.allItems,
    });
  } catch (error: unknown) {
    const err = error as { message?: string };
    console.error('[api/r2/homework PATCH]', error);
    return NextResponse.json(
      { error: err?.message || 'មិនអាចកែប្រែទិន្នន័យ Homework ក្នុង Cloudflare R2 បានទេ' },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  const status = getR2Status();
  if (!status.configured) return r2NotConfiguredResponse();

  try {
    const rawId = req.nextUrl.searchParams.get('id') || '';
    if (!rawId.trim()) {
      return NextResponse.json({ error: 'ត្រូវការ ID សម្រាប់លុប' }, { status: 400 });
    }
    const id = sanitizeRecordId(rawId);

    const result = await enqueueR2Write(async () => {
      const currentItems = await loadIndexItems(false);
      const target = currentItems.find((it) => it.id === id) || null;
      const remaining = currentItems.filter((it) => it.id !== id);
      const allItems = await saveIndexItems(remaining);

      const key = recordKeyForId(id);
      await deleteObjectSafe(key);
      if (target?.r2RecordKey && target.r2RecordKey !== key) {
        await deleteObjectSafe(target.r2RecordKey);
      }

      // Clean up orphaned attached files only when no remaining R2 record references them
      const deletedAttachmentKeys: string[] = [];
      if (target && Array.isArray(target.attachments) && target.attachments.length > 0) {
        const stillUsed = new Set<string>();
        remaining.forEach((r) => {
          (r.attachments || []).forEach((att) => {
            if (att?.key) stillUsed.add(att.key);
          });
        });
        for (const att of target.attachments) {
          if (att?.key && !stillUsed.has(att.key)) {
            await deleteObjectSafe(att.key);
            deletedAttachmentKeys.push(att.key);
          }
        }
      }

      return { targetId: id, deletedAttachmentKeys, allItems };
    });

    return NextResponse.json({
      ok: true,
      id: result.targetId,
      deletedAttachmentKeys: result.deletedAttachmentKeys,
      items: result.allItems,
    });
  } catch (error: unknown) {
    const err = error as { message?: string };
    console.error('[api/r2/homework DELETE]', error);
    return NextResponse.json(
      { error: err?.message || 'មិនអាចលុប Homework ចេញពី Cloudflare R2 បានទេ' },
      { status: 500 }
    );
  }
}

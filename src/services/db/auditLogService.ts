import { db, studentDb, studentRtdb } from '@/lib/firebaseClient';
import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  setDoc,
  startAfter,
  updateDoc,
  where,
  type QueryConstraint,
  type QueryDocumentSnapshot,
  type DocumentData,
} from 'firebase/firestore';
import { ref, set } from 'firebase/database';
import {
  buildAuditSummary,
  classifyAuditSeverity,
  computeAuditDiff,
  extractEntityContext,
  getAuditModuleMeta,
  isAuditModuleEnabled,
  sanitizeSnapshotForAudit,
  shouldRecordAuditEvent,
  toLocalDateKey,
  type AuditAction,
  type AuditActionMeta,
  type AuditLogEntry,
  type AuditStorageTarget,
} from '@/utils/auditLogTypes';

const AUDIT_COLLECTION = 'auditLogs';
const lastMutationMap = new Map<string, number>();

export interface AuditActorInfo {
  actorId: string;
  actorName: string;
  actorRole: string;
}

export function getCurrentAuditActor(): AuditActorInfo {
  if (typeof window === 'undefined') {
    return { actorId: 'system', actorName: 'System', actorRole: 'system' };
  }
  try {
    const actorId = (window.localStorage.getItem('userId') || '').trim() || 'system';
    const actorName = (window.localStorage.getItem('userName') || '').trim() || 'System';
    const actorRole = (window.localStorage.getItem('userRole') || '').trim() || 'system';
    return { actorId, actorName, actorRole };
  } catch {
    return { actorId: 'system', actorName: 'System', actorRole: 'system' };
  }
}

function stripUndefinedForFirestore(value: unknown): any {
  if (value === undefined || typeof value === 'function') return undefined;
  if (value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) {
    return value
      .map((item) => stripUndefinedForFirestore(item))
      .filter((item) => item !== undefined);
  }
  const out: Record<string, any> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    const cleaned = stripUndefinedForFirestore(v);
    if (cleaned !== undefined) {
      out[k] = cleaned;
    }
  }
  return out;
}

function parseDateBoundMs(dateStr: string, endOfDay: boolean): number | null {
  const match = String(dateStr || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  const dt = endOfDay
    ? new Date(y, m - 1, d, 23, 59, 59, 999)
    : new Date(y, m - 1, d, 0, 0, 0, 0);
  const ms = dt.getTime();
  return Number.isFinite(ms) ? ms : null;
}

function mapDocToAuditLogEntry(docSnap: { id: string; data: () => DocumentData }): AuditLogEntry {
  const raw = docSnap.data() || {};
  const timestamp = Number.isFinite(Number(raw.timestamp)) ? Number(raw.timestamp) : Date.now();
  return {
    id: docSnap.id,
    timestamp,
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : new Date(timestamp).toISOString(),
    dateKey: typeof raw.dateKey === 'string' ? raw.dateKey : toLocalDateKey(timestamp),
    action: (raw.action as AuditAction) || 'update',
    severity: raw.severity === 'high' || raw.severity === 'medium' ? raw.severity : 'low',
    module: String(raw.module || ''),
    moduleLabel: String(raw.moduleLabel || raw.module || ''),
    storageTarget: (raw.storageTarget as AuditStorageTarget) || 'studentFirestore',
    collectionPath: String(raw.collectionPath || raw.module || ''),
    entityId: String(raw.entityId || ''),
    entityLabel: String(raw.entityLabel || raw.entityId || '—'),
    ...(raw.studentId ? { studentId: String(raw.studentId) } : {}),
    ...(raw.studentName ? { studentName: String(raw.studentName) } : {}),
    actorId: String(raw.actorId || 'system'),
    actorName: String(raw.actorName || 'System'),
    actorRole: String(raw.actorRole || 'system'),
    summary: String(raw.summary || ''),
    ...(raw.reason ? { reason: String(raw.reason) } : {}),
    ...(Number.isFinite(Number(raw.editDurationMs))
      ? { editDurationMs: Math.max(0, Math.round(Number(raw.editDurationMs))) }
      : {}),
    ...(Number.isFinite(Number(raw.sincePreviousEditMs))
      ? { sincePreviousEditMs: Math.max(0, Math.round(Number(raw.sincePreviousEditMs))) }
      : {}),
    changes: Array.isArray(raw.changes) ? raw.changes : [],
    changeCount: Number.isFinite(Number(raw.changeCount))
      ? Number(raw.changeCount)
      : Array.isArray(raw.changes)
      ? raw.changes.length
      : 0,
    deletedSnapshot:
      raw.deletedSnapshot && typeof raw.deletedSnapshot === 'object' ? raw.deletedSnapshot : null,
    ...(raw.restoredAt ? { restoredAt: String(raw.restoredAt) } : {}),
    ...(raw.restoredBy ? { restoredBy: String(raw.restoredBy) } : {}),
    ...(raw.source ? { source: String(raw.source) } : {}),
  };
}

export interface RecordAuditLogParams {
  module: string;
  storageTarget: AuditStorageTarget;
  collectionPath: string;
  entityId: string;
  action: AuditAction;
  before?: Record<string, any> | null;
  after?: Record<string, any> | null;
  meta?: AuditActionMeta;
}

/**
 * Records a non-blocking audit log entry into `studentDb/auditLogs`.
 * Never throws so business mutations cannot fail due to logging errors.
 */
export async function recordAuditLog(params: RecordAuditLogParams): Promise<void> {
  try {
    const { module, storageTarget, collectionPath, entityId, before = null, after = null, meta } =
      params;
    if (meta?.skipAudit || !entityId) return;
    if (collectionPath === AUDIT_COLLECTION || module === AUDIT_COLLECTION) return;

    const action: AuditAction = meta?.actionOverride || params.action;
    if (action !== 'restore' && !isAuditModuleEnabled(module, entityId)) {
      return;
    }

    const changes = computeAuditDiff(before, after, module, 40, action);
    if (
      !shouldRecordAuditEvent({
        module,
        action,
        changes,
        entityId,
        reason: meta?.reason,
      })
    ) {
      return;
    }

    const now = Date.now();
    const key = `${collectionPath}:${entityId}`;
    let sincePreviousEditMs: number | undefined;

    const prevTracked = lastMutationMap.get(key);
    if (typeof prevTracked === 'number' && prevTracked > 0 && prevTracked < now) {
      sincePreviousEditMs = now - prevTracked;
    } else if (before && typeof before.updatedAt === 'string') {
      const parsedPrev = Date.parse(before.updatedAt);
      if (Number.isFinite(parsedPrev) && parsedPrev > 0 && parsedPrev < now) {
        sincePreviousEditMs = now - parsedPrev;
      }
    }
    lastMutationMap.set(key, now);

    const moduleInfo = getAuditModuleMeta(module);
    const { entityLabel, studentId, studentName } = extractEntityContext(
      module,
      entityId,
      before,
      after,
      meta
    );
    const severity = classifyAuditSeverity(module, action, changes, entityId);
    const summary = buildAuditSummary(moduleInfo.label, action, entityLabel, changes);
    const actor = getCurrentAuditActor();

    const deletedSnapshot =
      action === 'delete' ? sanitizeSnapshotForAudit(before) : null;

    const payload = stripUndefinedForFirestore({
      timestamp: now,
      createdAt: new Date(now).toISOString(),
      dateKey: toLocalDateKey(now),
      action,
      severity,
      module,
      moduleLabel: moduleInfo.label,
      storageTarget,
      collectionPath,
      entityId,
      entityLabel,
      studentId,
      studentName,
      actorId: actor.actorId,
      actorName: actor.actorName,
      actorRole: actor.actorRole,
      summary,
      reason: meta?.reason?.trim() ? meta.reason.trim() : undefined,
      editDurationMs:
        typeof meta?.editDurationMs === 'number' && Number.isFinite(meta.editDurationMs)
          ? Math.max(0, Math.round(meta.editDurationMs))
          : undefined,
      sincePreviousEditMs,
      changes,
      changeCount: changes.length,
      deletedSnapshot,
      source: meta?.source,
    });

    await addDoc(collection(studentDb, AUDIT_COLLECTION), payload);
  } catch (err) {
    console.warn('[AuditLog] write failed:', err);
  }
}

export async function fetchAuditLogsPage(options?: {
  pageSize?: number;
  cursor?: QueryDocumentSnapshot | null;
  dateFrom?: string;
  dateTo?: string;
}): Promise<{
  logs: AuditLogEntry[];
  lastDoc: QueryDocumentSnapshot | null;
  hasMore: boolean;
}> {
  const pageSize = Math.max(1, Math.min(300, options?.pageSize ?? 150));
  const constraints: QueryConstraint[] = [];

  if (options?.dateFrom) {
    const fromMs = parseDateBoundMs(options.dateFrom, false);
    if (fromMs !== null) {
      constraints.push(where('timestamp', '>=', fromMs));
    }
  }
  if (options?.dateTo) {
    const toMs = parseDateBoundMs(options.dateTo, true);
    if (toMs !== null) {
      constraints.push(where('timestamp', '<=', toMs));
    }
  }

  // Single-field range + orderBy on `timestamp` requires zero composite Firestore indexes.
  constraints.push(orderBy('timestamp', 'desc'));
  if (options?.cursor) {
    constraints.push(startAfter(options.cursor));
  }
  constraints.push(limit(pageSize + 1));

  const snap = await getDocs(query(collection(studentDb, AUDIT_COLLECTION), ...constraints));
  const docs = snap.docs;
  const hasMore = docs.length > pageSize;
  const pageDocs = hasMore ? docs.slice(0, pageSize) : docs;

  return {
    logs: pageDocs.map((d) => mapDocToAuditLogEntry(d)),
    lastDoc: pageDocs.length > 0 ? pageDocs[pageDocs.length - 1] : options?.cursor || null,
    hasMore,
  };
}

/**
 * Fetches timeline logs matching an entity ID and/or student ID using single-field equality
 * queries sorted in JavaScript (no composite indexes required).
 */
export async function fetchEntityAuditLogs(params: {
  entityId?: string;
  studentId?: string;
}): Promise<AuditLogEntry[]> {
  const queriesToRun: Promise<AuditLogEntry[]>[] = [];

  if (params.entityId) {
    const qEntity = query(
      collection(studentDb, AUDIT_COLLECTION),
      where('entityId', '==', params.entityId)
    );
    queriesToRun.push(
      getDocs(qEntity).then((snap) => snap.docs.map((d) => mapDocToAuditLogEntry(d)))
    );
  }

  if (params.studentId && params.studentId !== params.entityId) {
    const qStudent = query(
      collection(studentDb, AUDIT_COLLECTION),
      where('studentId', '==', params.studentId)
    );
    queriesToRun.push(
      getDocs(qStudent).then((snap) => snap.docs.map((d) => mapDocToAuditLogEntry(d)))
    );
  } else if (params.studentId && !params.entityId) {
    const qStudent = query(
      collection(studentDb, AUDIT_COLLECTION),
      where('studentId', '==', params.studentId)
    );
    queriesToRun.push(
      getDocs(qStudent).then((snap) => snap.docs.map((d) => mapDocToAuditLogEntry(d)))
    );
  }

  if (queriesToRun.length === 0) return [];

  const results = await Promise.all(queriesToRun);
  const deduped = new Map<string, AuditLogEntry>();
  for (const list of results) {
    for (const item of list) {
      deduped.set(item.id, item);
    }
  }

  return Array.from(deduped.values()).sort((a, b) => b.timestamp - a.timestamp);
}

/**
 * Restores a deleted record from `log.deletedSnapshot`, marks the original delete log as restored,
 * and appends a new `'restore'` audit entry.
 */
export async function restoreAuditLogEntry(log: AuditLogEntry): Promise<void> {
  if (log.action !== 'delete' || !log.deletedSnapshot || !log.entityId) {
    throw new Error('មិនមានទិន្នន័យដើមសម្រាប់ស្តារឡើងវិញទេ។');
  }
  if (log.restoredAt) {
    throw new Error('ទិន្នន័យនេះត្រូវបានស្តារឡើងវិញរួចហើយ។');
  }

  const nowIso = new Date().toISOString();
  const actor = getCurrentAuditActor();
  const restoredPayload = stripUndefinedForFirestore({
    ...log.deletedSnapshot,
    id: log.entityId,
    updatedAt: nowIso,
  });

  if (log.storageTarget === 'studentRtdb') {
    await set(ref(studentRtdb, `${log.collectionPath}/${log.entityId}`), restoredPayload);
  } else {
    const targetDb = log.storageTarget === 'primaryFirestore' ? db : studentDb;
    const segments = log.collectionPath.split('/').filter(Boolean);
    const colRef = collection(targetDb, segments.join('/'));
    await setDoc(doc(colRef, log.entityId), restoredPayload, { merge: true });
  }

  // Re-align student nextPaymentDate if restoring a payment receipt whose validUntil is newer
  if (log.module === 'payments') {
    const studentDocId = restoredPayload.studentDocId || restoredPayload.studentId;
    const validUntil = restoredPayload.validUntil;
    if (studentDocId && typeof validUntil === 'string' && validUntil.trim()) {
      try {
        const stuRef = doc(studentDb, 'students', String(studentDocId));
        const stuSnap = await getDoc(stuRef);
        if (stuSnap.exists()) {
          const stuData = stuSnap.data() || {};
          const currentNext = String(stuData.nextPaymentDate || '').trim();
          const currentTime = Date.parse(currentNext);
          const restoredTime = Date.parse(validUntil);
          const shouldUpdate =
            !currentNext ||
            (Number.isFinite(restoredTime) &&
              (!Number.isFinite(currentTime) || restoredTime > currentTime)) ||
            validUntil > currentNext;

          if (shouldUpdate) {
            await updateDoc(stuRef, {
              nextPaymentDate: validUntil,
              updatedAt: nowIso,
            });
          }
        }
      } catch (err) {
        console.warn('[AuditLog] Failed to update student nextPaymentDate on payment restore:', err);
      }
    }
  }

  await updateDoc(doc(studentDb, AUDIT_COLLECTION, log.id), {
    restoredAt: nowIso,
    restoredBy: actor.actorName,
  });

  await recordAuditLog({
    module: log.module,
    storageTarget: log.storageTarget,
    collectionPath: log.collectionPath,
    entityId: log.entityId,
    action: 'restore',
    before: null,
    after: restoredPayload,
    meta: {
      entityLabel: log.entityLabel,
      studentId: log.studentId,
      studentName: log.studentName,
      reason: `ស្តារឡើងវិញពីកំណត់ត្រាលុប (${log.id})`,
      source: 'audit_restore',
    },
  });
}

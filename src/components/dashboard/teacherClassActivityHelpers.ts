export interface EnrichedTeachingRecord {
  id: string;
  classId: string;
  date: string;
  bookId: string;
  bookName: string;
  bookLevel: string;
  totalPages: number;
  pages: number;
  percent: number;
  content: string;
  other: string;
  createdAt: string;
  raw: any;
}

export interface EnrichedClassTask {
  id: string;
  classId: string;
  title: string;
  sourceType: 'post' | 'link';
  sourceValue: string;
  detail: string;
  durationType: string;
  durationValue: string;
  progress: number;
  success: boolean;
  isDone: boolean;
  createdAt: string;
  raw: any;
}

export interface ClassTeachingRecordsSlice {
  latest: EnrichedTeachingRecord[];
  all: EnrichedTeachingRecord[];
  totalCount: number;
}

export interface ClassTasksSlice {
  latest: EnrichedClassTask[];
  all: EnrichedClassTask[];
  totalCount: number;
  pendingCount: number;
  doneCount: number;
}

/**
 * Formats a Date as local `YYYY-MM-DD` to avoid UTC timezone off-by-one shifts.
 */
export function getLocalDateYMD(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseSortableTimestamp(val: unknown): number {
  const s = String(val || '').trim();
  if (!s) return 0;
  const isoYmd = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (isoYmd) {
    return new Date(Number(isoYmd[1]), Number(isoYmd[2]) - 1, Number(isoYmd[3])).getTime() || 0;
  }
  const ms = Date.parse(s);
  return Number.isNaN(ms) ? 0 : ms;
}

function compareDescByStringsOrDates(
  aDate: unknown,
  bDate: unknown,
  aTie: unknown,
  bTie: unknown,
  aId: unknown,
  bId: unknown
): number {
  const aMs = parseSortableTimestamp(aDate);
  const bMs = parseSortableTimestamp(bDate);
  if (bMs !== aMs) return bMs - aMs;

  const cmpPrimary = String(bDate || '').localeCompare(String(aDate || ''));
  if (cmpPrimary !== 0) return cmpPrimary;

  const aTieMs = parseSortableTimestamp(aTie);
  const bTieMs = parseSortableTimestamp(bTie);
  if (bTieMs !== aTieMs) return bTieMs - aTieMs;

  const cmpTie = String(bTie || '').localeCompare(String(aTie || ''));
  if (cmpTie !== 0) return cmpTie;

  return String(bId || '').localeCompare(String(aId || ''));
}

/**
 * Filters teaching records for a single class, resolves book metadata,
 * sorts newest-first, and returns both all records and the latest `limit` items.
 */
export function getLatestClassTeachingRecords(
  cls: any,
  teachingRecords: any[],
  limit = 3
): ClassTeachingRecordsSlice {
  const classId = String(cls?.id || '').trim();
  if (!classId || !Array.isArray(teachingRecords)) {
    return { latest: [], all: [], totalCount: 0 };
  }

  const books = Array.isArray(cls?.books) ? cls.books : [];
  const bookMap = new Map<string, any>();
  books.forEach((bk: any) => {
    if (bk?.id !== undefined && bk?.id !== null) {
      bookMap.set(String(bk.id), bk);
    }
  });

  const all: EnrichedTeachingRecord[] = teachingRecords
    .filter((r) => String(r?.classId || '').trim() === classId)
    .sort((a, b) =>
      compareDescByStringsOrDates(a?.date, b?.date, a?.createdAt, b?.createdAt, a?.id, b?.id)
    )
    .map((r) => {
      const bookId = String(r?.bookId || '').trim();
      const book = bookMap.get(bookId) || null;
      const bookName = String(book?.name || book?.title || r?.bookName || '').trim();
      const bookLevel = String(book?.level || '').trim();
      const totalPages = Math.max(0, Number(book?.totalPages) || 0);
      const rawPages = Number(r?.pages);
      const pages = Number.isFinite(rawPages) && rawPages > 0 ? rawPages : 0;
      const percent =
        totalPages > 0 ? Math.min(100, Math.max(0, Math.round((pages / totalPages) * 100))) : 0;

      return {
        id: String(r?.id || ''),
        classId,
        date: String(r?.date || '').trim(),
        bookId,
        bookName,
        bookLevel,
        totalPages,
        pages,
        percent,
        content: String(r?.content || '').trim(),
        other: String(r?.other || '').trim(),
        createdAt: String(r?.createdAt || '').trim(),
        raw: r,
      };
    });

  const safeLimit = Math.max(0, limit);
  return {
    latest: all.slice(0, safeLimit),
    all,
    totalCount: all.length,
  };
}

/**
 * Filters tasks for a single class, sorts newest-first, computes status counts,
 * and returns both all tasks and the latest `limit` items.
 */
export function getLatestClassTasks(
  classId: string,
  tasks: any[],
  limit = 3
): ClassTasksSlice {
  const targetId = String(classId || '').trim();
  if (!targetId || !Array.isArray(tasks)) {
    return { latest: [], all: [], totalCount: 0, pendingCount: 0, doneCount: 0 };
  }

  let pendingCount = 0;
  let doneCount = 0;

  const all: EnrichedClassTask[] = tasks
    .filter((t) => String(t?.classId || '').trim() === targetId)
    .sort((a, b) =>
      compareDescByStringsOrDates(
        a?.createdAt,
        b?.createdAt,
        a?.durationValue,
        b?.durationValue,
        a?.id,
        b?.id
      )
    )
    .map((t) => {
      const rawProgress = Number(t?.progress);
      const clampedProgress = Number.isFinite(rawProgress)
        ? Math.min(100, Math.max(0, Math.round(rawProgress)))
        : 0;
      const isDone = Boolean(t?.success) || clampedProgress >= 100;
      if (isDone) doneCount += 1;
      else pendingCount += 1;

      return {
        id: String(t?.id || ''),
        classId: targetId,
        title: String(t?.title || '').trim(),
        sourceType: t?.sourceType === 'link' ? 'link' : 'post',
        sourceValue: String(t?.sourceValue || '').trim(),
        detail: String(t?.detail || '').trim(),
        durationType: String(t?.durationType || 'date').trim() || 'date',
        durationValue: String(t?.durationValue || '').trim(),
        progress: isDone ? 100 : clampedProgress,
        success: Boolean(t?.success),
        isDone,
        createdAt: String(t?.createdAt || '').trim(),
        raw: t,
      };
    });

  const safeLimit = Math.max(0, limit);
  return {
    latest: all.slice(0, safeLimit),
    all,
    totalCount: all.length,
    pendingCount,
    doneCount,
  };
}

/**
 * Picks the most recent taught book still configured on the class,
 * falling back to the first configured book, or `''` if the class has no books.
 */
export function resolveDefaultRecordBookId(
  cls: any,
  classRecords: EnrichedTeachingRecord[]
): string {
  const books = Array.isArray(cls?.books) ? cls.books : [];
  if (books.length === 0) return '';

  const latestBookId = String(classRecords[0]?.bookId || '').trim();
  if (latestBookId && books.some((bk: any) => String(bk?.id || '') === latestBookId)) {
    return latestBookId;
  }
  return String(books[0]?.id || '');
}

/**
 * Returns the latest taught positive page number for a given bookId, or null if none exists.
 */
export function getLatestPageForBook(
  classRecords: EnrichedTeachingRecord[],
  bookId: string
): number | null {
  const targetBookId = String(bookId || '').trim();
  if (!targetBookId || !Array.isArray(classRecords)) return null;

  const match = classRecords.find((r) => r.bookId === targetBookId && r.pages > 0);
  return match ? match.pages : null;
}

/**
 * Builds the exact RTDB payload schema used by `/dashboard/classes` for teachingRecords.
 */
export function buildTeachingRecordPayload(input: {
  classId: string;
  date: string;
  bookId: string;
  pages: number | string;
  content: string;
  other: string;
  isEdit?: boolean;
}) {
  const numericPages =
    input.pages === '' || input.pages === null || input.pages === undefined || Number.isNaN(Number(input.pages))
      ? 0
      : Math.max(0, Number(input.pages));

  const payload: Record<string, unknown> = {
    classId: String(input.classId || '').trim(),
    date: String(input.date || '').trim(),
    bookId: String(input.bookId || '').trim(),
    pages: numericPages,
    content: String(input.content || '').trim(),
    other: String(input.other || '').trim(),
  };

  if (!input.isEdit) {
    payload.createdAt = new Date().toISOString();
  }

  return payload;
}

/**
 * Builds the exact RTDB payload schema used by `/dashboard/classes` for tasks.
 */
export function buildClassTaskPayload(input: {
  classId: string;
  title: string;
  sourceType: 'post' | 'link';
  sourceValue: string;
  detail: string;
  durationType?: string;
  durationValue: string;
  progress: number;
  success: boolean;
  isEdit?: boolean;
}) {
  const isSuccess = Boolean(input.success);
  const rawProgress = Number(input.progress);
  const clampedProgress = Number.isFinite(rawProgress)
    ? Math.min(100, Math.max(0, Math.round(rawProgress)))
    : 0;

  const payload: Record<string, unknown> = {
    classId: String(input.classId || '').trim(),
    title: String(input.title || '').trim(),
    sourceType: input.sourceType === 'link' ? 'link' : 'post',
    sourceValue: String(input.sourceValue || '').trim(),
    detail: String(input.detail || '').trim(),
    durationType: String(input.durationType || 'date').trim() || 'date',
    durationValue: String(input.durationValue || '').trim(),
    progress: isSuccess ? 100 : clampedProgress,
    success: isSuccess,
  };

  if (!input.isEdit) {
    payload.createdAt = new Date().toISOString();
  }

  return payload;
}

/**
 * Formats a safe href for a task's source (`post` -> `/p/<code>` or `link` -> `https://...`).
 */
export function formatTaskExternalHref(
  sourceType: 'post' | 'link',
  sourceValue: string
): string {
  const val = String(sourceValue || '').trim();
  if (!val) return '';
  if (sourceType === 'post') {
    return `/p/${encodeURIComponent(val)}`;
  }
  return /^https?:\/\//i.test(val) ? val : `https://${val}`;
}

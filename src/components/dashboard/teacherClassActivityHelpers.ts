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

export interface TodoChecklistItem {
  id: string;
  text: string;
  link?: string;
  done: boolean;
  doneAt?: string;
}

export interface EnrichedClassTask {
  id: string;
  classId: string;
  teacherId: string;
  teacherName: string;
  title: string;
  sourceType: 'post' | 'link';
  sourceValue: string;
  detail: string;
  durationType: string;
  durationValue: string;
  progress: number;
  success: boolean;
  isDone: boolean;
  completedAt: string;
  completedByName: string;
  checklistItems: TodoChecklistItem[];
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
  pending: EnrichedClassTask[];
  done: EnrichedClassTask[];
  latestPending: EnrichedClassTask[];
  latestDone: EnrichedClassTask[];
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

export function sanitizeChecklistItems(raw: unknown): TodoChecklistItem[] {
  if (!Array.isArray(raw)) return [];
  const out: TodoChecklistItem[] = [];
  raw.forEach((item, idx) => {
    if (!item || typeof item !== 'object') return;
    const obj = item as Record<string, unknown>;
    const text = String(obj.text || '').trim();
    const link = String(obj.link || '').trim();
    if (!text && !link) return;
    const id = String(obj.id || `item_${idx + 1}`).trim() || `item_${idx + 1}`;
    const cleanItem: TodoChecklistItem = {
      id,
      text: text || link,
      done: Boolean(obj.done),
    };
    if (link) cleanItem.link = link;
    if (typeof obj.doneAt === 'string' && obj.doneAt.trim()) {
      cleanItem.doneAt = obj.doneAt.trim();
    }
    out.push(cleanItem);
  });
  return out;
}

export function computeChecklistProgress(items: TodoChecklistItem[]): {
  doneCount: number;
  totalCount: number;
  percent: number;
  allDone: boolean;
} {
  const totalCount = items.length;
  if (totalCount === 0) {
    return { doneCount: 0, totalCount: 0, percent: 0, allDone: false };
  }
  const doneCount = items.filter((i) => i.done).length;
  const percent = Math.round((doneCount / totalCount) * 100);
  return {
    doneCount,
    totalCount,
    percent,
    allDone: doneCount === totalCount,
  };
}

/**
 * Parses quick inline To-Do text, extracting an inline URL into `sourceType: 'link'`
 * if no explicit Post code or Link was supplied separately.
 */
export function extractQuickTodoInput(
  rawText: string,
  explicitSourceType?: 'post' | 'link',
  explicitSourceValue?: string
): { title: string; sourceType: 'post' | 'link'; sourceValue: string } {
  const cleanedText = String(rawText || '').trim();
  const explicitVal = String(explicitSourceValue || '').trim();

  if (explicitVal) {
    return {
      title: cleanedText || explicitVal,
      sourceType: explicitSourceType === 'link' ? 'link' : 'post',
      sourceValue: explicitVal,
    };
  }

  const urlMatch = cleanedText.match(/https?:\/\/[^\s]+/i);
  if (urlMatch) {
    const foundUrl = urlMatch[0].replace(/[),.;!?]+$/, '');
    const remainder = cleanedText.replace(urlMatch[0], '').replace(/\s{2,}/g, ' ').trim();
    return {
      title: remainder || foundUrl,
      sourceType: 'link',
      sourceValue: foundUrl,
    };
  }

  return {
    title: cleanedText,
    sourceType: explicitSourceType === 'link' ? 'link' : 'post',
    sourceValue: '',
  };
}

export function doesTaskBelongToTeacher(
  task: any,
  teacherIds: string[],
  teacherName?: string,
  includeLegacyUnassigned = true
): boolean {
  const taskTeacherId = String(task?.teacherId || '').trim();
  const taskTeacherName = String(task?.teacherName || '').trim();
  if (!taskTeacherId && !taskTeacherName) {
    return includeLegacyUnassigned;
  }

  const normalizedIds = teacherIds.map((id) => String(id || '').trim()).filter(Boolean);
  if (taskTeacherId && normalizedIds.includes(taskTeacherId)) {
    return true;
  }
  const cleanTeacherName = String(teacherName || '').trim();
  if (cleanTeacherName && taskTeacherName && taskTeacherName.toLowerCase() === cleanTeacherName.toLowerCase()) {
    return true;
  }
  return false;
}

export function buildToggleTaskDonePatch(
  task: EnrichedClassTask,
  completedByName = '',
  nowIso = new Date().toISOString()
): Record<string, unknown> {
  const nextDone = !task.isDone;
  const patch: Record<string, unknown> = {
    success: nextDone,
    progress: nextDone ? 100 : 0,
    completedAt: nextDone ? nowIso : '',
    completedByName: nextDone ? String(completedByName || '').trim() : '',
  };
  if (task.checklistItems.length > 0) {
    patch.checklistItems = task.checklistItems.map((item) => ({
      ...item,
      done: nextDone,
      doneAt: nextDone ? item.doneAt || nowIso : '',
    }));
  }
  return patch;
}

export function buildToggleChecklistSubItemPatch(
  task: EnrichedClassTask,
  itemId: string,
  completedByName = '',
  nowIso = new Date().toISOString()
): Record<string, unknown> {
  const nextItems = task.checklistItems.map((item) => {
    if (item.id !== itemId) return item;
    const nextItemDone = !item.done;
    return {
      ...item,
      done: nextItemDone,
      doneAt: nextItemDone ? nowIso : '',
    };
  });
  const stats = computeChecklistProgress(nextItems);
  return {
    checklistItems: nextItems,
    progress: stats.percent,
    success: stats.allDone,
    completedAt: stats.allDone ? nowIso : '',
    completedByName: stats.allDone ? String(completedByName || '').trim() : '',
  };
}

/**
 * Filters tasks for a single class (and optional per-teacher scope), partitions into
 * pending To-Do items and completed archive (`done`), and returns slices.
 */
export function getLatestClassTasks(
  classId: string,
  tasks: any[],
  limit = 3,
  teacherScope?: {
    teacherIds?: string[];
    teacherName?: string;
    showAllTeachers?: boolean;
  }
): ClassTasksSlice {
  const targetId = String(classId || '').trim();
  if (!targetId || !Array.isArray(tasks)) {
    return {
      latest: [],
      all: [],
      pending: [],
      done: [],
      latestPending: [],
      latestDone: [],
      totalCount: 0,
      pendingCount: 0,
      doneCount: 0,
    };
  }

  const shouldFilterTeacher = Boolean(
    teacherScope &&
      !teacherScope.showAllTeachers &&
      ((teacherScope.teacherIds && teacherScope.teacherIds.some((x) => Boolean(String(x || '').trim()))) ||
        String(teacherScope.teacherName || '').trim())
  );

  const all: EnrichedClassTask[] = tasks
    .filter((t) => {
      if (String(t?.classId || '').trim() !== targetId) return false;
      if (shouldFilterTeacher && teacherScope) {
        return doesTaskBelongToTeacher(t, teacherScope.teacherIds || [], teacherScope.teacherName, true);
      }
      return true;
    })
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
      const checklistItems = sanitizeChecklistItems(t?.checklistItems);
      const rawProgress = Number(t?.progress);
      let clampedProgress = Number.isFinite(rawProgress)
        ? Math.min(100, Math.max(0, Math.round(rawProgress)))
        : 0;
      if (checklistItems.length > 0 && !t?.success) {
        clampedProgress = computeChecklistProgress(checklistItems).percent;
      }
      const isDone =
        Boolean(t?.success) ||
        clampedProgress >= 100 ||
        (checklistItems.length > 0 && computeChecklistProgress(checklistItems).allDone);

      return {
        id: String(t?.id || ''),
        classId: targetId,
        teacherId: String(t?.teacherId || '').trim(),
        teacherName: String(t?.teacherName || '').trim(),
        title: String(t?.title || '').trim(),
        sourceType: t?.sourceType === 'link' ? 'link' : 'post',
        sourceValue: String(t?.sourceValue || '').trim(),
        detail: String(t?.detail || '').trim(),
        durationType: String(t?.durationType || 'date').trim() || 'date',
        durationValue: String(t?.durationValue || '').trim(),
        progress: isDone ? 100 : clampedProgress,
        success: isDone,
        isDone,
        completedAt: String(t?.completedAt || '').trim(),
        completedByName: String(t?.completedByName || '').trim(),
        checklistItems,
        createdAt: String(t?.createdAt || '').trim(),
        raw: t,
      };
    });

  const pending = all.filter((item) => !item.isDone);
  const done = all
    .filter((item) => item.isDone)
    .sort((a, b) =>
      compareDescByStringsOrDates(
        a.completedAt || a.createdAt,
        b.completedAt || b.createdAt,
        a.createdAt,
        b.createdAt,
        a.id,
        b.id
      )
    );

  const safeLimit = Math.max(0, limit);
  return {
    latest: all.slice(0, safeLimit),
    all,
    pending,
    done,
    latestPending: pending.slice(0, safeLimit),
    latestDone: done.slice(0, safeLimit),
    totalCount: all.length,
    pendingCount: pending.length,
    doneCount: done.length,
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
  teacherId?: string;
  teacherName?: string;
  title: string;
  sourceType: 'post' | 'link';
  sourceValue: string;
  detail: string;
  durationType?: string;
  durationValue?: string;
  progress: number;
  success: boolean;
  checklistItems?: TodoChecklistItem[];
  completedAt?: string;
  completedByName?: string;
  isEdit?: boolean;
}) {
  const cleanChecklist = sanitizeChecklistItems(input.checklistItems);
  const checklistStats = computeChecklistProgress(cleanChecklist);
  const isSuccess =
    cleanChecklist.length > 0 ? Boolean(input.success) || checklistStats.allDone : Boolean(input.success);
  const rawProgress = Number(input.progress);
  const clampedProgress =
    cleanChecklist.length > 0
      ? checklistStats.percent
      : Number.isFinite(rawProgress)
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

  if (input.teacherId !== undefined && String(input.teacherId).trim()) {
    payload.teacherId = String(input.teacherId).trim();
  }
  if (input.teacherName !== undefined && String(input.teacherName).trim()) {
    payload.teacherName = String(input.teacherName).trim();
  }
  if (input.checklistItems !== undefined) {
    payload.checklistItems = cleanChecklist;
  }
  if (isSuccess) {
    payload.completedAt = String(input.completedAt || '').trim() || new Date().toISOString();
    if (input.completedByName !== undefined) {
      payload.completedByName = String(input.completedByName || '').trim();
    }
  } else if (input.isEdit) {
    payload.completedAt = '';
    payload.completedByName = '';
  }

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

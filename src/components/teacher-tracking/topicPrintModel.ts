import type { WeekKey } from './trackingModel';

export type TopicPrintStatus = 'pending' | 'printed';

export interface TopicPrintRequest {
  id: string;
  monthKey: string;
  weekKey: WeekKey;
  teacherId: string;
  teacherName: string;
  postCode: string;
  postId: string;
  postCollection: 'lessons' | 'methodologies' | '';
  topicTitle: string;
  classId: string;
  className: string;
  copies: number;
  neededDate: string;
  printNote: string;
  status: TopicPrintStatus;
  createdAt: string;
  updatedAt: string;
  printedAt: string;
  printedBy: string;
}

export interface CatalogPostOption {
  id: string;
  postCode: string;
  title: string;
  collectionName: 'lessons' | 'methodologies';
  hasPrintPages: boolean;
}

export interface TeacherClassCopyOption {
  id: string;
  name: string;
  activeStudentCount: number;
}

const VALID_WEEKS = new Set<WeekKey>(['w1', 'w2', 'w3', 'w4', 'w5']);

const KHMER_DIGITS: Record<string, string> = {
  '០': '0',
  '១': '1',
  '២': '2',
  '៣': '3',
  '៤': '4',
  '៥': '5',
  '៦': '6',
  '៧': '7',
  '៨': '8',
  '៩': '9',
};

function convertKhmerDigits(raw: string): string {
  return String(raw || '').replace(/[០-៩]/g, (ch) => KHMER_DIGITS[ch] ?? ch);
}

/**
 * Normalizes a Post ID input from Khmer digits, URLs (`/dashboard/view/4821`, `/p/4821`),
 * or prefixed formats (`#4821`, `ID: 4821`).
 */
export function normalizePostCodeInput(raw: string): string {
  let s = convertKhmerDigits(String(raw || '')).trim();
  if (!s) return '';

  const routeMatch = s.match(/(?:\/dashboard\/view\/|\/p\/)([^/?#\s]+)/i);
  if (routeMatch && routeMatch[1]) {
    try {
      s = decodeURIComponent(routeMatch[1]);
    } catch {
      s = routeMatch[1];
    }
  }

  s = s.replace(/^(?:id\s*:\s*|#+)/i, '').trim();
  return s;
}

/**
 * Builds the internal post viewer route `/dashboard/view/<code>` for clickable links.
 */
export function buildTopicPostViewHref(postCode?: string, postId?: string): string {
  const cleanCode = normalizePostCodeInput(postCode || '');
  const code = cleanCode || String(postId || '').trim();
  return code ? `/dashboard/view/${encodeURIComponent(code)}` : '';
}

/**
 * Computes default print copies for a class (`activeStudents + 1` for teacher; minimum `1`).
 */
export function computeDefaultCopiesForClass(
  activeStudentCount: number,
  includeTeacherCopy = true
): number {
  const n = Number(activeStudentCount);
  const safeCount = Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
  if (safeCount <= 0) return 1;
  return safeCount + (includeTeacherCopy ? 1 : 0);
}

/**
 * Searches lesson/methodology posts by Post ID or title keyword and returns both
 * an exact Post ID match (for auto-fill) and ranked dropdown suggestions.
 */
export function matchCatalogPosts(
  catalog: CatalogPostOption[],
  rawQuery: string,
  limit = 8
): { exactMatch: CatalogPostOption | null; suggestions: CatalogPostOption[] } {
  if (!Array.isArray(catalog) || catalog.length === 0) {
    return { exactMatch: null, suggestions: [] };
  }

  const trimmedRaw = String(rawQuery || '').trim();
  if (!trimmedRaw) {
    return { exactMatch: null, suggestions: catalog.slice(0, Math.max(1, limit)) };
  }

  const cleanCode = normalizePostCodeInput(trimmedRaw);
  const cleanCodeLower = cleanCode.toLowerCase();
  const rawLower = trimmedRaw.toLowerCase();

  let exactMatch: CatalogPostOption | null = null;
  if (cleanCodeLower) {
    exactMatch =
      catalog.find((item) => String(item.postCode || '').trim().toLowerCase() === cleanCodeLower) ||
      catalog.find((item) => String(item.id || '').trim().toLowerCase() === cleanCodeLower) ||
      null;
  }

  const scored: Array<{ item: CatalogPostOption; score: number }> = [];
  for (const item of catalog) {
    const code = String(item.postCode || '').trim().toLowerCase();
    const id = String(item.id || '').trim().toLowerCase();
    const title = String(item.title || '').trim().toLowerCase();

    let score: number | null = null;
    if (cleanCodeLower && code && code === cleanCodeLower) score = 0;
    else if (cleanCodeLower && id === cleanCodeLower) score = 0;
    else if (cleanCodeLower && code && code.startsWith(cleanCodeLower)) score = 1;
    else if (cleanCodeLower && code && code.includes(cleanCodeLower)) score = 2;
    else if (title.startsWith(rawLower)) score = 3;
    else if (title.includes(rawLower)) score = 4;
    else if (cleanCodeLower && id.includes(cleanCodeLower)) score = 5;

    if (score !== null) {
      scored.push({ item, score });
    }
  }

  scored.sort((a, b) => {
    if (a.score !== b.score) return a.score - b.score;
    return String(a.item.title || '').localeCompare(String(b.item.title || ''));
  });

  return {
    exactMatch,
    suggestions: scored.slice(0, Math.max(1, limit)).map((s) => s.item),
  };
}

/**
 * Validates and normalizes an RTDB topicPrintRequests record; returns null if malformed.
 */
export function normalizeTopicPrintRequest(raw: any): TopicPrintRequest | null {
  if (!raw || typeof raw !== 'object') return null;

  const id = String(raw.id || '').trim();
  const monthKey = String(raw.monthKey || '').trim();
  const weekKey = String(raw.weekKey || '').trim() as WeekKey;
  const teacherId = String(raw.teacherId || '').trim();
  const topicTitle = String(raw.topicTitle || '').trim();
  const postCode = normalizePostCodeInput(String(raw.postCode || ''));

  if (!id || !monthKey || !VALID_WEEKS.has(weekKey) || !teacherId) {
    return null;
  }
  if (!topicTitle && !postCode) {
    return null;
  }

  const rawCollection = String(raw.postCollection || '').trim();
  const postCollection: 'lessons' | 'methodologies' | '' =
    rawCollection === 'lessons' || rawCollection === 'methodologies' ? rawCollection : '';

  const rawCopies = Number(raw.copies);
  const copies = Number.isFinite(rawCopies) && rawCopies >= 1 ? Math.round(rawCopies) : 1;

  return {
    id,
    monthKey,
    weekKey,
    teacherId,
    teacherName: String(raw.teacherName || '').trim(),
    postCode,
    postId: String(raw.postId || '').trim(),
    postCollection,
    topicTitle: topicTitle || (postCode ? `Topic #${postCode}` : 'Topic'),
    classId: String(raw.classId || '').trim(),
    className: String(raw.className || '').trim(),
    copies,
    neededDate: String(raw.neededDate || '').trim(),
    printNote: String(raw.printNote || '').trim(),
    status: raw.status === 'printed' ? 'printed' : 'pending',
    createdAt: String(raw.createdAt || '').trim(),
    updatedAt: String(raw.updatedAt || '').trim(),
    printedAt: String(raw.printedAt || '').trim(),
    printedBy: String(raw.printedBy || '').trim(),
  };
}

/**
 * Builds an RTDB-safe payload (zero undefined values) for creating or editing a Topic Print Request.
 */
export function buildTopicPrintRequestPayload(input: {
  monthKey: string;
  weekKey: WeekKey;
  teacherId: string;
  teacherName: string;
  postCode?: string;
  postId?: string;
  postCollection?: 'lessons' | 'methodologies' | '';
  topicTitle: string;
  classId?: string;
  className?: string;
  copies: number;
  neededDate?: string;
  printNote?: string;
  status?: TopicPrintStatus;
  existing?: TopicPrintRequest | null;
  nowIso?: string;
}): Omit<TopicPrintRequest, 'id'> {
  const nowIso = String(input.nowIso || new Date().toISOString()).trim();
  const existing = input.existing || null;
  const cleanCode = normalizePostCodeInput(input.postCode || '');
  const cleanTitle = String(input.topicTitle || '').trim() || (cleanCode ? `Topic #${cleanCode}` : '');
  const rawCopies = Number(input.copies);
  const safeCopies = Number.isFinite(rawCopies) && rawCopies >= 1 ? Math.round(rawCopies) : 1;

  const status: TopicPrintStatus =
    input.status === 'printed' || input.status === 'pending'
      ? input.status
      : existing?.status || 'pending';

  const col: 'lessons' | 'methodologies' | '' =
    input.postCollection === 'lessons' || input.postCollection === 'methodologies'
      ? input.postCollection
      : '';

  return {
    monthKey: String(input.monthKey || '').trim(),
    weekKey: input.weekKey,
    teacherId: String(input.teacherId || '').trim(),
    teacherName: String(input.teacherName || '').trim(),
    postCode: cleanCode,
    postId: String(input.postId || '').trim(),
    postCollection: col,
    topicTitle: cleanTitle,
    classId: String(input.classId || '').trim(),
    className: String(input.className || '').trim(),
    copies: safeCopies,
    neededDate: String(input.neededDate || '').trim(),
    printNote: String(input.printNote || '').trim(),
    status,
    createdAt: existing?.createdAt || nowIso,
    updatedAt: nowIso,
    printedAt: status === 'printed' ? existing?.printedAt || nowIso : '',
    printedBy: status === 'printed' ? existing?.printedBy || '' : '',
  };
}

/**
 * Builds the patch object when Admin toggles `'pending'` <-> `'printed'`.
 */
export function buildTogglePrintStatusPatch(
  currentStatus: TopicPrintStatus,
  actorName = 'Admin',
  nowIso = new Date().toISOString()
): Record<string, unknown> {
  const nextStatus: TopicPrintStatus = currentStatus === 'printed' ? 'pending' : 'printed';
  return {
    status: nextStatus,
    updatedAt: nowIso,
    printedAt: nextStatus === 'printed' ? nowIso : '',
    printedBy: nextStatus === 'printed' ? String(actorName || 'Admin').trim() || 'Admin' : '',
  };
}

/**
 * Normalizes, filters, and sorts print requests (`pending` before `printed`, newest first).
 */
export function filterTopicPrintRequests(
  rawList: any[],
  filter?: {
    monthKey?: string;
    weekKey?: WeekKey;
    teacherId?: string;
    status?: TopicPrintStatus | 'all';
  }
): TopicPrintRequest[] {
  if (!Array.isArray(rawList)) return [];

  const monthKey = filter?.monthKey ? String(filter.monthKey).trim() : '';
  const weekKey = filter?.weekKey;
  const teacherId = filter?.teacherId ? String(filter.teacherId).trim() : '';
  const statusFilter = filter?.status && filter.status !== 'all' ? filter.status : null;

  const list: TopicPrintRequest[] = [];
  for (const raw of rawList) {
    const req = normalizeTopicPrintRequest(raw);
    if (!req) continue;
    if (monthKey && req.monthKey !== monthKey) continue;
    if (weekKey && req.weekKey !== weekKey) continue;
    if (teacherId && req.teacherId !== teacherId) continue;
    if (statusFilter && req.status !== statusFilter) continue;
    list.push(req);
  }

  list.sort((a, b) => {
    if (a.status !== b.status) {
      return a.status === 'pending' ? -1 : 1;
    }
    return (b.createdAt || '').localeCompare(a.createdAt || '');
  });

  return list;
}

/**
 * Appends a requested Topic title + Post ID onto a week's `topicTitle` note without duplicates.
 */
export function mergeRequestIntoTopicTitle(
  existingTopicTitle: string,
  postCode: string,
  topicTitle: string
): string {
  const existing = String(existingTopicTitle || '').trim();
  const cleanCode = normalizePostCodeInput(postCode);
  const cleanTitle = String(topicTitle || '').trim();
  if (!cleanTitle && !cleanCode) return existing;

  const snippet = cleanCode
    ? cleanTitle
      ? `[#${cleanCode}] ${cleanTitle}`
      : `[#${cleanCode}]`
    : cleanTitle;

  if (!existing) return snippet;

  const existingLower = existing.toLowerCase();
  if (cleanCode && existingLower.includes(`[#${cleanCode.toLowerCase()}]`)) {
    return existing;
  }
  if (cleanTitle && existingLower.includes(cleanTitle.toLowerCase())) {
    return existing;
  }

  return `${existing}\n${snippet}`;
}

import type { WeekKey } from './trackingModel';

export const DEFAULT_TOPIC_PRINT_DRIVE_FOLDER_ID = '1h3nBM9J3zru4LaAZtNjx5g2jPpa6Yffe';
export const DEFAULT_TOPIC_PRINT_DRIVE_FOLDER_URL =
  'https://drive.google.com/drive/folders/1h3nBM9J3zru4LaAZtNjx5g2jPpa6Yffe?usp=sharing';
export const TOPIC_PRINT_DRIVE_SETTINGS_DOC_ID = 'topicPrintDriveUpload';

export type TopicPrintStatus = 'pending' | 'printed';
export type TopicPrintAttachmentKind = 'image' | 'pdf' | 'document' | 'other';

export interface TopicPrintAttachment {
  id: string;
  fileId: string;
  fileName: string;
  originalName: string;
  mimeType: string;
  kind: TopicPrintAttachmentKind;
  sizeBytes: number;
  viewUrl: string;
  previewUrl: string;
  downloadUrl: string;
  uploadedAt: string;
}

export interface TopicPrintDriveConfig {
  scriptUrl: string;
  secretToken: string;
  folderId: string;
  updatedAt?: number;
  updatedByName?: string;
}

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
  /** Optional subtitle / specific lesson typed by the teacher inside that post */
  lessonSubtitle: string;
  /** Optional external link (Google Docs, Drive, website, etc.) */
  externalUrl: string;
  classId: string;
  className: string;
  copies: number;
  neededDate: string;
  printNote: string;
  attachments: TopicPrintAttachment[];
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

const KHMER_WEEKDAYS = ['អាទិត្យ', 'ចន្ទ', 'អង្គារ', 'ពុធ', 'ព្រហស្បតិ៍', 'សុក្រ', 'សៅរ៍'];

const WEEK_LABELS_SHORT: Record<WeekKey, string> = {
  w1: 'សប្តាហ៍១',
  w2: 'សប្តាហ៍២',
  w3: 'សប្តាហ៍៣',
  w4: 'សប្តាហ៍៤',
  w5: 'សប្តាហ៍៥',
};

export function extractDriveFolderIdFromInput(raw: string): string {
  const s = String(raw || '').trim();
  if (!s) return '';
  const folderMatch = s.match(/\/folders\/([a-zA-Z0-9_-]+)/);
  if (folderMatch?.[1]) return folderMatch[1];
  const idMatch = s.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (idMatch?.[1]) return idMatch[1];
  if (/^[a-zA-Z0-9_-]{10,}$/.test(s)) return s;
  return '';
}

export function extractDriveFileIdFromUrl(raw: string): string {
  const s = String(raw || '').trim();
  if (!s) return '';
  const m1 = s.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (m1?.[1]) return m1[1];
  const m2 = s.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (m2?.[1]) return m2[1];
  const m3 = s.match(/googleusercontent\.com\/d\/([a-zA-Z0-9_-]+)/);
  if (m3?.[1]) return m3[1];
  return '';
}

export function classifyAttachmentKind(
  mimeType?: string,
  fileName?: string
): TopicPrintAttachmentKind {
  const mime = String(mimeType || '').toLowerCase().trim();
  const name = String(fileName || '').toLowerCase().trim();
  if (
    mime.startsWith('image/') ||
    /\.(png|jpe?g|webp|gif|bmp|svg|heic|heif)$/i.test(name)
  ) {
    return 'image';
  }
  if (mime === 'application/pdf' || /\.pdf$/i.test(name)) {
    return 'pdf';
  }
  if (
    mime.includes('word') ||
    mime.includes('excel') ||
    mime.includes('spreadsheet') ||
    mime.includes('powerpoint') ||
    mime.includes('presentation') ||
    mime.startsWith('text/') ||
    /\.(docx?|xlsx?|pptx?|csv|txt|rtf|odt|ods|odp)$/i.test(name)
  ) {
    return 'document';
  }
  return 'other';
}

export interface AttachmentFileTypeMeta {
  ext: string;
  badge: string;
  label: string;
  color: string;
  bg: string;
}

export function getAttachmentFileTypeMeta(
  fileName?: string,
  mimeType?: string
): AttachmentFileTypeMeta {
  const ext = extractFileExtension(fileName || '', mimeType).replace(/^\./, '').toLowerCase();
  const mime = String(mimeType || '').toLowerCase().trim();

  if (ext === 'pdf' || mime === 'application/pdf') {
    return {
      ext: 'pdf',
      badge: 'PDF',
      label: 'ឯកសារ PDF',
      color: '#dc2626',
      bg: 'rgba(239, 68, 68, 0.13)',
    };
  }
  if (ext === 'doc' || ext === 'docx' || mime.includes('word')) {
    const e = ext || 'docx';
    return {
      ext: e,
      badge: e.toUpperCase(),
      label: `ឯកសារ Word (.${e})`,
      color: '#2563eb',
      bg: 'rgba(37, 99, 235, 0.13)',
    };
  }
  if (ext === 'xls' || ext === 'xlsx' || ext === 'csv' || mime.includes('excel') || mime.includes('spreadsheet')) {
    const e = ext || 'xlsx';
    return {
      ext: e,
      badge: e.toUpperCase(),
      label: `ឯកសារ Excel (.${e})`,
      color: '#15803d',
      bg: 'rgba(21, 128, 61, 0.13)',
    };
  }
  if (ext === 'ppt' || ext === 'pptx' || mime.includes('powerpoint') || mime.includes('presentation')) {
    const e = ext || 'pptx';
    return {
      ext: e,
      badge: e.toUpperCase(),
      label: `ឯកសារ PowerPoint (.${e})`,
      color: '#ea580c',
      bg: 'rgba(234, 88, 12, 0.13)',
    };
  }
  if (
    mime.startsWith('image/') ||
    /^(png|jpe?g|webp|gif|bmp|svg|heic|heif)$/i.test(ext)
  ) {
    const e = ext || 'img';
    return {
      ext: e,
      badge: e.toUpperCase(),
      label: `រូបភាព ${e.toUpperCase()}`,
      color: '#059669',
      bg: 'rgba(16, 185, 129, 0.13)',
    };
  }
  if (ext === 'txt' || ext === 'rtf' || mime.startsWith('text/')) {
    const e = ext || 'txt';
    return {
      ext: e,
      badge: e.toUpperCase(),
      label: `ឯកសារអត្ថបទ (.${e})`,
      color: '#475569',
      bg: 'rgba(100, 116, 139, 0.14)',
    };
  }
  const fallbackExt = ext || 'file';
  return {
    ext: fallbackExt,
    badge: fallbackExt.toUpperCase(),
    label: ext ? `ហ្វាល់ .${ext}` : 'ហ្វាល់ឯកសារ',
    color: '#7c3aed',
    bg: 'rgba(124, 58, 237, 0.13)',
  };
}

export function formatFileSizeCompact(bytes: number): string {
  const n = Number(bytes);
  if (!Number.isFinite(n) || n <= 0) return '';
  if (n < 1024) return `${Math.round(n)} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(n >= 100 * 1024 ? 0 : 1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

function sanitizeFileNamePart(raw: string, maxLen = 40): string {
  return String(raw || '')
    .replace(/[\\/:*?"<>|\r\n\t]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen)
    .trim();
}

function extractFileExtension(originalName: string, mimeType?: string): string {
  const clean = String(originalName || '').trim();
  const dotIdx = clean.lastIndexOf('.');
  if (dotIdx > 0 && dotIdx < clean.length - 1) {
    const ext = clean.slice(dotIdx).replace(/[^a-zA-Z0-9.]/g, '');
    if (ext.length >= 2 && ext.length <= 10) return ext.toLowerCase();
  }
  const mime = String(mimeType || '').toLowerCase();
  if (mime === 'application/pdf') return '.pdf';
  if (mime === 'image/png') return '.png';
  if (mime === 'image/jpeg' || mime === 'image/jpg') return '.jpg';
  if (mime === 'image/webp') return '.webp';
  if (mime === 'image/gif') return '.gif';
  if (mime.includes('wordprocessingml')) return '.docx';
  if (mime === 'application/msword') return '.doc';
  if (mime.includes('spreadsheetml')) return '.xlsx';
  if (mime.includes('presentationml')) return '.pptx';
  return '';
}

function resolveDateForFileName(neededDate?: string, fallbackDate?: Date): Date {
  const trimmed = String(neededDate || '').trim();
  const ymd = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (ymd) {
    const dt = new Date(Number(ymd[1]), Number(ymd[2]) - 1, Number(ymd[3]));
    if (!Number.isNaN(dt.getTime())) return dt;
  }
  return fallbackDate && !Number.isNaN(fallbackDate.getTime()) ? fallbackDate : new Date();
}

/**
 * Generates a structured, chronological Google Drive filename containing:
 * Date + Khmer Day of Week, Teacher Name, Week, Class, Topic Title, Post ID, Copies, and Note.
 */
export function buildTopicAttachmentFileName(params: {
  originalName: string;
  mimeType?: string;
  teacherName?: string;
  className?: string;
  topicTitle?: string;
  postCode?: string;
  weekKey?: WeekKey;
  copies?: number;
  neededDate?: string;
  printNote?: string;
  now?: Date;
}): string {
  const dt = resolveDateForFileName(params.neededDate, params.now);
  const yyyy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  const dayKh = KHMER_WEEKDAYS[dt.getDay()] || '';

  const ext = extractFileExtension(params.originalName, params.mimeType);
  const rawBase = String(params.originalName || '')
    .trim()
    .replace(/\.[^.]+$/, '');

  const parts: string[] = [`${yyyy}-${mm}-${dd} (${dayKh})`];

  const teacher = sanitizeFileNamePart(params.teacherName || 'គ្រូបង្រៀន', 32);
  if (teacher) parts.push(teacher);

  if (params.weekKey && WEEK_LABELS_SHORT[params.weekKey]) {
    parts.push(WEEK_LABELS_SHORT[params.weekKey]);
  }

  const cls = sanitizeFileNamePart(params.className || '', 24);
  if (cls) parts.push(cls);

  const title = sanitizeFileNamePart(params.topicTitle || rawBase || 'Topic', 42);
  if (title) parts.push(title);

  const cleanCode = normalizePostCodeInput(params.postCode || '');
  if (cleanCode) parts.push(`#${sanitizeFileNamePart(cleanCode, 18)}`);

  const copiesNum = Number(params.copies);
  if (Number.isFinite(copiesNum) && copiesNum >= 1) {
    parts.push(`${Math.round(copiesNum)}ច្បាប់`);
  }

  const note = sanitizeFileNamePart(params.printNote || '', 24);
  if (note) parts.push(note);

  const joined = parts.join('_').slice(0, 165).replace(/[_\s]+$/, '');
  return `${joined || `Topic_${yyyy}-${mm}-${dd}`}${ext}`;
}

export function normalizeTopicPrintAttachment(raw: any): TopicPrintAttachment | null {
  if (!raw || typeof raw !== 'object') return null;
  const viewUrl = String(raw.viewUrl || raw.url || '').trim();
  const fileId = String(raw.fileId || extractDriveFileIdFromUrl(viewUrl)).trim();
  const fileName = String(raw.fileName || raw.name || '').trim();
  if (!viewUrl && !fileId) return null;

  const resolvedViewUrl =
    viewUrl || `https://drive.google.com/file/d/${encodeURIComponent(fileId)}/view?usp=sharing`;
  const previewUrl =
    String(raw.previewUrl || '').trim() ||
    (fileId ? `https://drive.google.com/file/d/${encodeURIComponent(fileId)}/preview` : resolvedViewUrl);
  const downloadUrl =
    String(raw.downloadUrl || '').trim() ||
    (fileId
      ? `https://drive.google.com/uc?export=download&id=${encodeURIComponent(fileId)}`
      : resolvedViewUrl);
  const mimeType = String(raw.mimeType || '').trim();
  const originalName = String(raw.originalName || fileName || 'attachment').trim();
  const resolvedFileName = fileName || originalName;
  const kind: TopicPrintAttachmentKind =
    raw.kind === 'image' || raw.kind === 'pdf' || raw.kind === 'document' || raw.kind === 'other'
      ? raw.kind
      : classifyAttachmentKind(mimeType, resolvedFileName);
  const sizeBytes = Number.isFinite(Number(raw.sizeBytes)) ? Math.max(0, Math.round(Number(raw.sizeBytes))) : 0;

  return {
    id: String(raw.id || fileId || `att_${Date.now()}`).trim(),
    fileId,
    fileName: resolvedFileName,
    originalName,
    mimeType,
    kind,
    sizeBytes,
    viewUrl: resolvedViewUrl,
    previewUrl,
    downloadUrl,
    uploadedAt: String(raw.uploadedAt || '').trim(),
  };
}

export function normalizeTopicPrintAttachments(raw: any): TopicPrintAttachment[] {
  const arr = Array.isArray(raw)
    ? raw
    : raw && typeof raw === 'object'
      ? Object.values(raw)
      : [];
  const out: TopicPrintAttachment[] = [];
  for (const item of arr) {
    const clean = normalizeTopicPrintAttachment(item);
    if (clean) out.push(clean);
  }
  return out;
}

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

export function isExternalHttpUrl(raw: string): boolean {
  const s = String(raw || '').trim();
  if (!/^https?:\/\/\S+$/i.test(s)) return false;
  // Internal app post links (/dashboard/view/CODE or /p/CODE) should be parsed as Post IDs instead
  if (/(?:\/dashboard\/view\/|\/p\/)[^/?#\s]+/i.test(s)) return false;
  return true;
}

/**
 * Normalizes a Post ID input from Khmer digits, URLs (`/dashboard/view/4821`, `/p/4821`),
 * or prefixed formats (`#4821`, `ID: 4821`).
 * Returns empty string if input is an external http(s) URL (handled via externalUrl).
 */
export function normalizePostCodeInput(raw: string): string {
  let s = convertKhmerDigits(String(raw || '')).trim();
  if (!s) return '';
  if (isExternalHttpUrl(s)) return '';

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
 * Builds the clickable href (external URL or internal `/dashboard/view/<code>`) for opening in a new tab.
 */
export function buildTopicPostViewHref(
  postCode?: string,
  postId?: string,
  externalUrl?: string
): string {
  const cleanExternal = String(externalUrl || '').trim();
  if (/^https?:\/\/\S+$/i.test(cleanExternal)) {
    return cleanExternal;
  }
  const rawCode = String(postCode || '').trim();
  if (isExternalHttpUrl(rawCode)) {
    return rawCode;
  }
  const cleanCode = normalizePostCodeInput(rawCode);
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
  const lessonSubtitle = String(raw.lessonSubtitle || '').trim();
  const rawExternal = String(raw.externalUrl || '').trim();
  const externalUrl =
    /^https?:\/\/\S+$/i.test(rawExternal)
      ? rawExternal
      : isExternalHttpUrl(String(raw.postCode || ''))
        ? String(raw.postCode || '').trim()
        : '';
  const postCode = normalizePostCodeInput(String(raw.postCode || ''));
  const attachments = normalizeTopicPrintAttachments(raw.attachments);

  if (!id || !monthKey || !VALID_WEEKS.has(weekKey) || !teacherId) {
    return null;
  }
  if (!topicTitle && !postCode && !externalUrl && attachments.length === 0) {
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
    topicTitle:
      topicTitle ||
      (postCode ? `Topic #${postCode}` : externalUrl ? 'Topic Link' : attachments[0]?.originalName || 'Topic'),
    lessonSubtitle,
    externalUrl,
    classId: String(raw.classId || '').trim(),
    className: String(raw.className || '').trim(),
    copies,
    neededDate: String(raw.neededDate || '').trim(),
    printNote: String(raw.printNote || '').trim(),
    attachments,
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
  lessonSubtitle?: string;
  externalUrl?: string;
  classId?: string;
  className?: string;
  copies: number;
  neededDate?: string;
  printNote?: string;
  attachments?: TopicPrintAttachment[];
  status?: TopicPrintStatus;
  existing?: TopicPrintRequest | null;
  nowIso?: string;
}): Omit<TopicPrintRequest, 'id'> {
  const nowIso = String(input.nowIso || new Date().toISOString()).trim();
  const existing = input.existing || null;
  const cleanExternal = String(input.externalUrl || '').trim();
  const safeExternal =
    /^https?:\/\/\S+$/i.test(cleanExternal)
      ? cleanExternal
      : isExternalHttpUrl(input.postCode || '')
        ? String(input.postCode || '').trim()
        : '';
  const cleanCode = normalizePostCodeInput(input.postCode || '');
  const cleanAttachments = normalizeTopicPrintAttachments(
    input.attachments !== undefined ? input.attachments : existing?.attachments || []
  );
  const cleanTitle =
    String(input.topicTitle || '').trim() ||
    (cleanCode ? `Topic #${cleanCode}` : safeExternal ? 'Topic Link' : cleanAttachments[0]?.originalName || '');
  const cleanSubtitle = String(input.lessonSubtitle || '').trim();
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
    lessonSubtitle: cleanSubtitle,
    externalUrl: safeExternal,
    classId: String(input.classId || '').trim(),
    className: String(input.className || '').trim(),
    copies: safeCopies,
    neededDate: String(input.neededDate || '').trim(),
    printNote: String(input.printNote || '').trim(),
    attachments: cleanAttachments,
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

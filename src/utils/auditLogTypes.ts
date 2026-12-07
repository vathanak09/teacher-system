export type AuditAction = 'create' | 'update' | 'delete' | 'restore';
export type AuditSeverity = 'high' | 'medium' | 'low';
export type AuditStorageTarget = 'primaryFirestore' | 'studentFirestore' | 'studentRtdb';

export interface AuditFieldChange {
  field: string;
  label: string;
  before: string;
  after: string;
}

export interface AuditActionMeta {
  reason?: string;
  editDurationMs?: number;
  entityLabel?: string;
  studentId?: string;
  studentName?: string;
  source?: string;
  skipAudit?: boolean;
  actionOverride?: AuditAction;
}

export interface AuditLogEntry {
  id: string;
  timestamp: number;
  createdAt: string;
  dateKey: string; // YYYY-MM-DD local
  action: AuditAction;
  severity: AuditSeverity;
  module: string;
  moduleLabel: string;
  storageTarget: AuditStorageTarget;
  collectionPath: string;
  entityId: string;
  entityLabel: string;
  studentId?: string;
  studentName?: string;
  actorId: string;
  actorName: string;
  actorRole: string;
  summary: string;
  reason?: string;
  editDurationMs?: number;
  sincePreviousEditMs?: number;
  changes: AuditFieldChange[];
  changeCount: number;
  deletedSnapshot?: Record<string, any> | null;
  restoredAt?: string;
  restoredBy?: string;
  source?: string;
}

export interface AuditModuleInfo {
  label: string;
  color: string;
  category: 'finance' | 'student' | 'academic' | 'content' | 'system';
}

export const AUDIT_MODULE_META: Record<string, AuditModuleInfo> = {
  students: { label: 'ព័ត៌មានសិស្ស', color: '#0ea5e9', category: 'student' },
  payments: { label: 'ការបង់ប្រាក់', color: '#16a34a', category: 'finance' },
  monthlyPayments: { label: 'បង់ប្រាក់ប្រចាំខែ', color: '#15803d', category: 'finance' },
  generalInvoices: { label: 'វិក្កយបត្រទូទៅ', color: '#0d9488', category: 'finance' },
  generalInvoiceItemTemplates: { label: 'គម្រូទំនិញវិក្កយបត្រ', color: '#14b8a6', category: 'finance' },
  classes: { label: 'ថ្នាក់រៀន', color: '#6366f1', category: 'academic' },
  teachers: { label: 'ព័ត៌មានគ្រូ', color: '#8b5cf6', category: 'academic' },
  teacherTracking: { label: 'តាមដានការងារគ្រូ', color: '#0f766e', category: 'academic' },
  courses: { label: 'វគ្គសិក្សា', color: '#ec4899', category: 'academic' },
  scores: { label: 'ពិន្ទុសិស្ស', color: '#f59e0b', category: 'academic' },
  scoreCoefficients: { label: 'មេគុណពិន្ទុ', color: '#d97706', category: 'academic' },
  attendance: { label: 'វត្តមានសិស្ស', color: '#10b981', category: 'academic' },
  schedules: { label: 'កាលវិភាគ', color: '#06b6d4', category: 'academic' },
  teachingRecords: { label: 'កំណត់ត្រាបង្រៀន', color: '#3b82f6', category: 'academic' },
  tasks: { label: 'កិច្ចការគ្រូ', color: '#2563eb', category: 'academic' },
  lessons: { label: 'មេរៀន', color: '#f97316', category: 'content' },
  methodologies: { label: 'វិធីសាស្ត្របង្រៀន', color: '#ea580c', category: 'content' },
  posts: { label: 'ផុសព័ត៌មាន', color: '#0284c7', category: 'content' },
  printData: { label: 'ឯកសារ Print', color: '#4f46e5', category: 'content' },
  resources: { label: 'ធនធានសិក្សា', color: '#a855f7', category: 'content' },
  settings: { label: 'ការកំណត់ប្រព័ន្ធ', color: '#64748b', category: 'system' },
  photoFrameTemplates: { label: 'គម្រូស៊ុមរូប', color: '#7c3aed', category: 'content' },
  photoFrameConfig: { label: 'កំណត់ស៊ុមរូប', color: '#6d28d9', category: 'system' },
  blogCoverPresets: { label: 'គម្រូក្រប Cover', color: '#4f46e5', category: 'content' },
};

export const AUDITED_MODULES: readonly string[] = [
  'students',
  'payments',
  'monthlyPayments',
  'generalInvoices',
  'classes',
  'teachers',
  'courses',
  'settings',
];

export const AUDITED_MODULE_SET = new Set<string>(AUDITED_MODULES);

export const AUDITED_SETTINGS_DOC_IDS = new Set<string>([
  'global',
  'users',
  'paymentSyncSettings',
  'studentSettings',
  'schoolInfo',
]);

export const AUDIT_FIELD_LABELS: Record<string, string> = {
  // Student fields
  studentId: 'អត្តលេខសិស្ស',
  fullName: 'ឈ្មោះពេញ',
  englishName: 'ឈ្មោះអង់គ្លេស',
  gender: 'ភេទ',
  level: 'កម្រិតសិក្សា',
  shift: 'វេនសិក្សា',
  enrollDate: 'ថ្ងៃចូលរៀន',
  billingStartDate: 'ថ្ងៃចាប់ផ្តើមគិតថ្លៃ',
  nextPaymentDate: 'ថ្ងៃត្រូវបង់ប្រាក់បន្ទាប់',
  dueNoticePrintCount: 'ចំនួនដងព្រីនលិខិតរំលឹក',
  dueNoticeCycleKey: 'ជុំលិខិតរំលឹក',
  lastDueNoticePrintedAt: 'ថ្ងៃព្រីនលិខិតរំលឹកចុងក្រោយ',
  fee: 'ថ្លៃសិក្សា (ពាន់រៀល)',
  className: 'ថ្នាក់រៀន',
  teacherName: 'គ្រូបន្ទុកថ្នាក់',
  dob: 'ថ្ងៃខែឆ្នាំកំណើត',
  address: 'អាសយដ្ឋាន',
  location: 'ទីតាំង',
  transport: 'មធ្យោបាយធ្វើដំណើរ',
  photo: 'រូបថត',
  status: 'ស្ថានភាព',
  contact: 'អ្នកទំនាក់ទំនង',
  father: 'ឈ្មោះឪពុក',
  mother: 'ឈ្មោះម្តាយ',
  phoneNum: 'លេខទូរស័ព្ទ',

  // Payment & General Invoice fields
  receiptNo: 'លេខវិក្កយបត្រ',
  invoiceNo: 'លេខវិក្កយបត្រទូទៅ',
  studentDocId: 'ID សិស្សក្នុងប្រព័ន្ធ',
  studentName: 'ឈ្មោះសិស្ស',
  studentIdCode: 'អត្តលេខសិស្ស',
  courseName: 'វគ្គសិក្សា',
  teacherShortCode: 'កូដគ្រូ',
  roomAndTeacher: 'បន្ទប់ និងគ្រូ',
  paymentDate: 'ថ្ងៃបង់ប្រាក់',
  validFrom: 'សុពលភាពចាប់ពី',
  validUntil: 'សុពលភាពដល់',
  validityPeriod: 'រយៈពេលសុពលភាព',
  monthsPaid: 'ចំនួនខែបង់',
  unitFee: 'តម្លៃក្នុង ១ ខែ',
  discount: 'បញ្ចុះតម្លៃ',
  penaltyIncluded: 'បូកប្រាក់ពិន័យ',
  penaltyAmount: 'ចំនួនប្រាក់ពិន័យ',
  amount: 'ចំនួនប្រាក់សរុប',
  currency: 'រូបិយប័ណ្ណ',
  method: 'វិធីបង់ប្រាក់',
  note: 'កំណត់សម្គាល់',
  recordedBy: 'អ្នកកត់ត្រា',
  printStatus: 'ស្ថានភាពព្រីន',
  printedAt: 'ពេលព្រីន',
  printBatchId: 'លេខជុំព្រីន',
  totalUsd: 'សរុបដុល្លារ',
  totalKhr: 'សរុបរៀល',
  customerName: 'ឈ្មោះអតិថិជន',
  customerPhone: 'ទូរស័ព្ទអតិថិជន',
  customerAddress: 'អាសយដ្ឋានអតិថិជន',
  itemsSummary: 'បញ្ជីមុខទំនិញ',
  invoiceDate: 'កាលបរិច្ឆេទវិក្កយបត្រ',
  accentColor: 'ពណ៌សម្គាល់',
  currencyMode: 'ទម្រង់រូបិយប័ណ្ណ',
  data: 'ទិន្នន័យលម្អិត',

  // Class, Teacher, Content, System fields
  title: 'ចំណងជើង',
  name: 'ឈ្មោះ',
  classCode: 'លេខកូដថ្នាក់',
  studentIds: 'បញ្ជី ID សិស្សក្នុងថ្នាក់',
  deletedStudentsData: 'ទិន្នន័យសិស្សធ្លាប់លុប',
  records: 'កំណត់ត្រា',
  role: 'តួនាទី',
  username: 'ឈ្មោះគណនី',
  password: 'ពាក្យសម្ងាត់',
  tags: 'ស្លាក (Tags)',
  postCode: 'លេខកូដផុស',
  hasPrintPages: 'មានទំព័រ Print',
  printPageCount: 'ចំនួនទំព័រ Print',
  printDocumentCount: 'ចំនួនឯកសារ Print',
  docTitles: 'ចំណងជើងឯកសារ Print',
  docCount: 'ចំនួនឯកសារ',
  content: 'ខ្លឹមសារ',
  coverPhoto: 'រូបភាពក្រប',
  editorMode: 'ទម្រង់សរសេរ',
  author: 'អ្នកនិពន្ធ',
  month: 'ខែ',
  year: 'ឆ្នាំ',
  classId: 'ID ថ្នាក់',
  subject: 'មុខវិជ្ជា',
  date: 'កាលបរិច្ឆេទ',
  score: 'ពិន្ទុ',
  users: 'បញ្ជីអ្នកប្រើប្រាស់',
  appUsers: 'បញ្ជីគណនីអ្នកប្រើប្រាស់',
};

const AUDIT_NOISE_KEYS = new Set(['updatedAt', 'createdAt', 'views', 'likes', 'timestamp', 'id']);
const PRINT_ONLY_PAYMENT_FIELDS = new Set(['printStatus', 'printedAt', 'printBatchId']);
const PRINT_ONLY_STUDENT_FIELDS = new Set([
  'dueNoticePrintCount',
  'dueNoticeCycleKey',
  'lastDueNoticePrintedAt',
]);
const SCORE_TRACKING_CLASS_FIELDS = new Set(['completedMonths']);
const HIGH_IMPACT_STUDENT_FIELDS = new Set([
  'fee',
  'status',
  'nextPaymentDate',
  'billingStartDate',
  'className',
  'enrollDate',
  'studentId',
]);
const NESTED_DIFF_MODULES = new Set([
  'monthlyPayments',
  'teacherTracking',
  'scores',
  'attendance',
  'generalInvoices',
  'schedules',
]);

function isPlainObject(val: unknown): val is Record<string, any> {
  if (!val || typeof val !== 'object' || Array.isArray(val)) return false;
  const proto = Object.getPrototypeOf(val);
  return proto === Object.prototype || proto === null;
}

function isFirestoreSentinel(val: unknown): boolean {
  if (!val || typeof val !== 'object') return false;
  const anyVal = val as Record<string, any>;
  return typeof anyVal._methodName === 'string' && anyVal._methodName.includes('FieldValue');
}

function isSensitiveField(fieldPath?: string): boolean {
  return Boolean(fieldPath && /password|secret|token/i.test(fieldPath));
}

export function isAuditModuleEnabled(module: string, entityId?: string): boolean {
  if (!module || !AUDITED_MODULE_SET.has(module)) {
    return false;
  }
  if (module === 'settings' && entityId && entityId.trim() !== '') {
    return AUDITED_SETTINGS_DOC_IDS.has(entityId.trim());
  }
  return true;
}

export function shouldRecordAuditEvent(params: {
  module: string;
  action: AuditAction;
  changes: AuditFieldChange[];
  entityId?: string;
  reason?: string;
}): boolean {
  if (params.action === 'restore') {
    return true;
  }
  if (!isAuditModuleEnabled(params.module, params.entityId)) {
    return false;
  }
  if (params.action === 'update') {
    const hasReason = Boolean(params.reason && params.reason.trim());
    if (params.changes.length === 0 && !hasReason) {
      return false;
    }
    if (!hasReason && params.changes.length > 0) {
      if (
        params.module === 'payments' &&
        params.changes.every((ch) => PRINT_ONLY_PAYMENT_FIELDS.has(ch.field))
      ) {
        return false;
      }
      if (
        params.module === 'students' &&
        params.changes.every((ch) => PRINT_ONLY_STUDENT_FIELDS.has(ch.field))
      ) {
        return false;
      }
      if (
        params.module === 'classes' &&
        params.changes.every((ch) => SCORE_TRACKING_CLASS_FIELDS.has(ch.field))
      ) {
        return false;
      }
    }
  }
  return true;
}

export function getAuditModuleMeta(module: string): AuditModuleInfo {
  return (
    AUDIT_MODULE_META[module] || {
      label: module || 'ទូទៅ',
      color: '#64748b',
      category: 'system',
    }
  );
}

export function getAuditFieldLabel(fieldPath: string): string {
  if (!fieldPath) return 'ទិន្នន័យ';
  const normalized = fieldPath.replace(/\//g, '.');
  if (AUDIT_FIELD_LABELS[normalized]) return AUDIT_FIELD_LABELS[normalized];

  const segments = normalized.split('.').filter(Boolean);
  if (segments.length <= 1) {
    return AUDIT_FIELD_LABELS[segments[0] || normalized] || normalized;
  }
  return segments.map((seg) => AUDIT_FIELD_LABELS[seg] || seg).join(' › ');
}

export function formatAuditValue(value: unknown, fieldPath?: string): string {
  if (isFirestoreSentinel(value)) {
    const methodName = String((value as any)._methodName || '');
    return methodName.includes('delete') ? '(បានលុប Field)' : `(${methodName})`;
  }
  if (isSensitiveField(fieldPath)) {
    if (value === null || value === undefined || value === '') return '—';
    return '••••••';
  }
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value === 'boolean') return value ? 'បាទ/ចាស' : 'ទេ';
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : '—';

  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return '—';
    if (trimmed.includes('data:image/')) return '[រូបភាព]';
    const text =
      trimmed.length > 80 && /<[a-z][\s\S]*>/i.test(trimmed)
        ? trimmed.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
        : trimmed;
    if (!text) return '—';
    return text.length > 180 ? `${text.slice(0, 179)}…` : text;
  }

  if (Array.isArray(value)) {
    if (value.length === 0) return '[]';
    const allPrimitive = value.every(
      (item) =>
        item === null ||
        typeof item === 'string' ||
        typeof item === 'number' ||
        typeof item === 'boolean'
    );
    if (allPrimitive) {
      const joined = value.map((item) => formatAuditValue(item)).join(', ');
      if (joined.length <= 80) return joined;
    }
    return `[${value.length} ធាតុ]`;
  }

  if (typeof value === 'object') {
    const keys = Object.keys(value as Record<string, unknown>);
    if (keys.length === 0) return '{}';
    try {
      const compact = JSON.stringify(value);
      if (compact && compact.length <= 160) return compact;
    } catch {
      // ignore circular stringify
    }
    return `{${keys.length} fields}`;
  }

  return String(value);
}

function areAuditValuesEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (a === undefined && b === null) return false;
  if (typeof a !== typeof b || a === null || b === null) return false;

  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i += 1) {
      if (!areAuditValuesEqual(a[i], b[i])) return false;
    }
    return true;
  }

  if (isPlainObject(a) && isPlainObject(b)) {
    const keysA = Object.keys(a).filter((k) => a[k] !== undefined);
    const keysB = Object.keys(b).filter((k) => b[k] !== undefined);
    if (keysA.length !== keysB.length) return false;
    for (const k of keysA) {
      if (!Object.prototype.hasOwnProperty.call(b, k)) return false;
      if (!areAuditValuesEqual(a[k], b[k])) return false;
    }
    return true;
  }

  return false;
}

function collectNestedDiffs(
  beforeObj: Record<string, any>,
  afterObj: Record<string, any>,
  prefix: string,
  depth: number,
  maxChanges: number,
  out: AuditFieldChange[]
): void {
  const keys = Object.keys(afterObj);
  for (const rawKey of keys) {
    if (out.length >= maxChanges) break;
    const normalizedKey = rawKey.replace(/\//g, '.');
    const cleanKey = normalizedKey.split('.').pop() || normalizedKey;
    if (AUDIT_NOISE_KEYS.has(normalizedKey) || AUDIT_NOISE_KEYS.has(cleanKey)) continue;

    const afterVal = afterObj[rawKey];
    if (afterVal === undefined) continue;
    const fieldPath = prefix ? `${prefix}.${normalizedKey}` : normalizedKey;
    const beforeVal = beforeObj ? beforeObj[rawKey] : undefined;

    if (areAuditValuesEqual(beforeVal, afterVal)) continue;

    if (
      depth < 3 &&
      !isFirestoreSentinel(afterVal) &&
      isPlainObject(afterVal) &&
      (isPlainObject(beforeVal) || beforeVal === undefined || beforeVal === null)
    ) {
      collectNestedDiffs(
        isPlainObject(beforeVal) ? beforeVal : {},
        afterVal,
        fieldPath,
        depth + 1,
        maxChanges,
        out
      );
      continue;
    }

    out.push({
      field: fieldPath,
      label: getAuditFieldLabel(fieldPath),
      before: formatAuditValue(beforeVal, fieldPath),
      after: formatAuditValue(afterVal, fieldPath),
    });
  }
}

/**
 * Compute concise field-level changes for CREATE, UPDATE (including partial patches & nested RTDB maps),
 * DELETE, or RESTORE operations.
 */
export function computeAuditDiff(
  before: Record<string, any> | null,
  after: Record<string, any> | null,
  module: string,
  maxChanges = 40,
  action?: AuditAction
): AuditFieldChange[] {
  const resolvedAction: AuditAction =
    action ||
    (before && after ? 'update' : after ? 'create' : before ? 'delete' : 'update');

  const out: AuditFieldChange[] = [];

  if (resolvedAction === 'create' || resolvedAction === 'restore') {
    if (!after || typeof after !== 'object') return out;
    const limit = Math.min(12, maxChanges);
    for (const rawKey of Object.keys(after)) {
      if (out.length >= limit) break;
      if (AUDIT_NOISE_KEYS.has(rawKey)) continue;
      const val = after[rawKey];
      if (val === undefined || val === null || val === '') continue;
      out.push({
        field: rawKey,
        label: getAuditFieldLabel(rawKey),
        before: '—',
        after: formatAuditValue(val, rawKey),
      });
    }
    return out;
  }

  if (resolvedAction === 'delete') {
    if (!before || typeof before !== 'object') return out;
    const limit = Math.min(12, maxChanges);
    for (const rawKey of Object.keys(before)) {
      if (out.length >= limit) break;
      if (AUDIT_NOISE_KEYS.has(rawKey)) continue;
      const val = before[rawKey];
      if (val === undefined || val === null || val === '') continue;
      out.push({
        field: rawKey,
        label: getAuditFieldLabel(rawKey),
        before: formatAuditValue(val, rawKey),
        after: '(បានលុប)',
      });
    }
    return out;
  }

  // UPDATE: iterate ONLY over keys present in `after` so partial Firestore/RTDB patches
  // never misclassify omitted `before` fields as deleted.
  if (!after || typeof after !== 'object') return out;
  const baseBefore = before && typeof before === 'object' ? before : {};

  for (const rawKey of Object.keys(after)) {
    if (out.length >= maxChanges) break;
    const normalizedKey = rawKey.replace(/\//g, '.');
    const cleanKey = normalizedKey.split('.').pop() || normalizedKey;
    if (AUDIT_NOISE_KEYS.has(normalizedKey) || AUDIT_NOISE_KEYS.has(cleanKey)) continue;

    const afterVal = after[rawKey];
    if (afterVal === undefined) continue;
    const beforeVal = baseBefore[rawKey];

    if (before && areAuditValuesEqual(beforeVal, afterVal)) continue;

    const shouldRecurse =
      !isFirestoreSentinel(afterVal) &&
      isPlainObject(afterVal) &&
      (NESTED_DIFF_MODULES.has(module) || normalizedKey === 'records' || normalizedKey === 'data') &&
      (isPlainObject(beforeVal) || beforeVal === undefined || beforeVal === null);

    if (shouldRecurse) {
      collectNestedDiffs(
        isPlainObject(beforeVal) ? beforeVal : {},
        afterVal,
        normalizedKey,
        1,
        maxChanges,
        out
      );
      continue;
    }

    out.push({
      field: normalizedKey,
      label: getAuditFieldLabel(normalizedKey),
      before: formatAuditValue(beforeVal, normalizedKey),
      after: formatAuditValue(afterVal, normalizedKey),
    });
  }

  return out;
}

export function extractEntityContext(
  module: string,
  entityId: string,
  before: Record<string, any> | null | undefined,
  after: Record<string, any> | null | undefined,
  meta?: AuditActionMeta
): { entityLabel: string; studentId?: string; studentName?: string } {
  const src: Record<string, any> = {
    ...(before && typeof before === 'object' ? before : {}),
    ...(after && typeof after === 'object' ? after : {}),
  };

  let entityLabel = (meta?.entityLabel || '').trim();
  if (!entityLabel) {
    if (module === 'payments') {
      const parts = [src.receiptNo, src.studentName].filter(Boolean);
      entityLabel = parts.join(' - ');
    } else if (module === 'generalInvoices') {
      const parts = [src.invoiceNo, src.customerName].filter(Boolean);
      entityLabel = parts.join(' - ');
    } else if (module === 'students') {
      if (src.fullName) {
        entityLabel = src.studentId ? `${src.fullName} (${src.studentId})` : String(src.fullName);
      } else {
        entityLabel = String(src.englishName || src.studentId || '');
      }
    } else if (module === 'classes') {
      entityLabel = String(src.classCode || src.className || '');
    } else if (module === 'teachers') {
      entityLabel = String(src.fullName || src.name || '');
    } else {
      entityLabel = String(src.title || src.name || src.fullName || '');
    }
  }
  if (!entityLabel) {
    entityLabel = entityId || '—';
  }

  const rawStudentId =
    meta?.studentId ||
    src.studentDocId ||
    (module === 'students' ? entityId : src.studentId);
  const studentId =
    rawStudentId !== undefined && rawStudentId !== null && String(rawStudentId).trim() !== ''
      ? String(rawStudentId).trim()
      : undefined;

  const rawStudentName =
    meta?.studentName || src.studentName || (module === 'students' ? src.fullName : undefined);
  const studentName =
    rawStudentName !== undefined && rawStudentName !== null && String(rawStudentName).trim() !== ''
      ? String(rawStudentName).trim()
      : undefined;

  return { entityLabel, studentId, studentName };
}

export function classifyAuditSeverity(
  module: string,
  action: AuditAction,
  changes: AuditFieldChange[],
  entityId?: string
): AuditSeverity {
  const highDeleteModules = new Set([
    'students',
    'payments',
    'monthlyPayments',
    'generalInvoices',
    'classes',
    'teachers',
    'settings',
  ]);
  const financeModules = new Set(['payments', 'monthlyPayments', 'generalInvoices']);

  if (action === 'delete') {
    return highDeleteModules.has(module) ? 'high' : 'medium';
  }

  if (action === 'update') {
    if (financeModules.has(module)) {
      const isPrintOnly =
        changes.length > 0 && changes.every((ch) => PRINT_ONLY_PAYMENT_FIELDS.has(ch.field));
      return isPrintOnly ? 'low' : 'high';
    }
    if (module === 'students') {
      const touchesHighImpact = changes.some((ch) => HIGH_IMPACT_STUDENT_FIELDS.has(ch.field));
      return touchesHighImpact ? 'high' : 'medium';
    }
    if (module === 'settings') {
      const touchesAuth =
        entityId === 'users' ||
        changes.some((ch) => /users|role|password/i.test(ch.field));
      return touchesAuth ? 'high' : 'low';
    }
    return 'low';
  }

  if (action === 'create') {
    return financeModules.has(module) || module === 'students' ? 'medium' : 'low';
  }

  if (action === 'restore') {
    return 'medium';
  }

  return 'low';
}

export function buildAuditSummary(
  moduleLabel: string,
  action: AuditAction,
  entityLabel: string,
  changes: AuditFieldChange[]
): string {
  const actionVerb: Record<AuditAction, string> = {
    create: 'បង្កើតថ្មី',
    update: 'កែប្រែ',
    delete: 'លុប',
    restore: 'ស្តារឡើងវិញ',
  };
  const base = `${actionVerb[action]} ${moduleLabel} «${entityLabel}»`;
  if (action === 'update' && changes.length > 0) {
    const previewLabels = changes.slice(0, 3).map((c) => c.label);
    const suffix = changes.length > 3 ? ` +${changes.length - 3}` : '';
    return `${base} (${previewLabels.join(', ')}${suffix})`;
  }
  return base;
}

export function sanitizeSnapshotForAudit(
  obj: Record<string, any> | null,
  maxStringLength = 50_000,
  depth = 0
): Record<string, any> | null {
  if (!obj || typeof obj !== 'object') return null;

  const cleanAny = (val: unknown, keyPath: string, currentDepth: number): unknown => {
    if (val === undefined || typeof val === 'function' || isFirestoreSentinel(val)) {
      return undefined;
    }
    if (isSensitiveField(keyPath)) {
      return val === null || val === '' ? '' : '••••••';
    }
    if (val === null || typeof val === 'boolean' || typeof val === 'number') {
      return typeof val === 'number' && !Number.isFinite(val) ? 0 : val;
    }
    if (typeof val === 'string') {
      return val.length > maxStringLength ? val.slice(0, maxStringLength) : val;
    }
    if (currentDepth >= 6) {
      return Array.isArray(val) ? [] : null;
    }
    if (Array.isArray(val)) {
      return val
        .map((item, idx) => cleanAny(item, `${keyPath}[${idx}]`, currentDepth + 1))
        .filter((item) => item !== undefined);
    }
    if (typeof val === 'object') {
      const outObj: Record<string, any> = {};
      for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
        const cleaned = cleanAny(v, k, currentDepth + 1);
        if (cleaned !== undefined) outObj[k] = cleaned;
      }
      return outObj;
    }
    return undefined;
  };

  const result = cleanAny(obj, '', depth);
  return result && typeof result === 'object' && !Array.isArray(result)
    ? (result as Record<string, any>)
    : null;
}

export function toLocalDateKey(ts: number): string {
  const d = new Date(Number.isFinite(ts) ? ts : Date.now());
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function formatAuditDateTimeKh(ts: number): string {
  if (!Number.isFinite(ts) || ts <= 0) return '—';
  const d = new Date(ts);
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  return `${dd}/${mm}/${yyyy} ${hh}:${min}:${ss}`;
}

export function formatRelativeTimeKh(ts: number, now = Date.now()): string {
  if (!Number.isFinite(ts) || ts <= 0) return '—';
  const diffSec = Math.max(0, Math.floor((now - ts) / 1000));
  if (diffSec < 10) return 'អម្បាញ់មិញ';
  if (diffSec < 60) return `${diffSec} វិនាទីមុន`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} នាទីមុន`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour} ម៉ោងមុន`;
  const diffDay = Math.floor(diffHour / 24);
  if (diffDay < 30) return `${diffDay} ថ្ងៃមុន`;
  const diffMonth = Math.floor(diffDay / 30);
  if (diffMonth < 12) return `${diffMonth} ខែមុន`;
  return `${Math.floor(diffMonth / 12)} ឆ្នាំមុន`;
}

export function formatDurationKh(ms?: number): string {
  if (!Number.isFinite(ms) || ms === undefined || ms < 0) return '—';
  const totalSec = Math.max(1, Math.round(ms / 1000));
  if (ms < 1000) return `${Math.max(1, Math.round(ms))} មិល្លីវិនាទី`;
  if (totalSec < 60) return `${totalSec} វិនាទី`;
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  if (mins < 60) {
    return secs > 0 ? `${mins} នាទី ${secs} វិនាទី` : `${mins} នាទី`;
  }
  const hours = Math.floor(mins / 60);
  const remMins = mins % 60;
  if (hours < 24) {
    return remMins > 0 ? `${hours} ម៉ោង ${remMins} នាទី` : `${hours} ម៉ោង`;
  }
  const days = Math.floor(hours / 24);
  const remHours = hours % 24;
  return remHours > 0 ? `${days} ថ្ងៃ ${remHours} ម៉ោង` : `${days} ថ្ងៃ`;
}

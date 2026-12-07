export type WeekKey = 'w1' | 'w2' | 'w3' | 'w4' | 'w5';
export type ViewTab = WeekKey | 'monthly' | 'screenshot';
export type ScreenshotScope = WeekKey | 'monthly';
export type CompletionDropdownStatus = 'none' | 'partial' | 'done';

export type BuiltinColumnKey =
  | 'topic'
  | 'homework'
  | 'video'
  | 'exam'
  | 'task'
  | 'absence'
  | 'late'
  | 'note'
  | 'status';

export const TRACKING_BUILTIN_COLUMNS: {
  id: BuiltinColumnKey;
  label: string;
  shortLabel: string;
}[] = [
  { id: 'topic', label: '១. រៀន Topic (≥១/សប្តាហ៍)', shortLabel: 'រៀន Topic' },
  { id: 'homework', label: '២. កិច្ចការផ្ទះសិស្ស', shortLabel: 'កិច្ចការផ្ទះ' },
  { id: 'video', label: '៣. ថតវីដេអូ Topic', shortLabel: 'ថតវីដេអូ' },
  { id: 'exam', label: '៤. វិញ្ញាសាប្រឡង (សប្តាហ៍ទី ៤)', shortLabel: 'វិញ្ញាសាប្រឡង' },
  { id: 'task', label: 'Task (កិច្ចការពិសេស)', shortLabel: 'Task ពិសេស' },
  { id: 'absence', label: 'អវត្តមាន (ថ្ងៃគត់)', shortLabel: 'អវត្តមាន' },
  { id: 'late', label: 'មកយឺត & នាទីយឺត', shortLabel: 'មកយឺត' },
  { id: 'note', label: 'ចំណាំរួម', shortLabel: 'ចំណាំរួម' },
  { id: 'status', label: 'ស្ថានភាព / អត្រាសម្រេច', shortLabel: 'ស្ថានភាព' },
];

export type CustomColumnType =
  | 'checkbox'
  | 'number'
  | 'select'
  | 'text'
  | 'rating'
  | 'date'
  | 'link';

export const CUSTOM_COLUMN_TYPE_META: {
  type: CustomColumnType;
  label: string;
  desc: string;
  badge: string;
}[] = [
  { type: 'checkbox', label: 'ធីកបញ្ជាក់', desc: 'រួចរាល់ / មិនទាន់', badge: 'ធីក' },
  { type: 'number', label: 'ចំនួនលេខ', desc: 'បូកដកចំនួន ឬ ពិន្ទុ', badge: 'លេខ' },
  { type: 'select', label: 'ជម្រើសប្រអប់', desc: 'Dropdown កំណត់ជម្រើស', badge: 'ជម្រើស' },
  { type: 'text', label: 'អក្សរ / ចំណាំ', desc: 'សរសេរអត្ថបទខ្លី', badge: 'អក្សរ' },
  { type: 'rating', label: 'វាយតម្លៃផ្កាយ', desc: 'កម្រិត ១ ដល់ ៥ ផ្កាយ', badge: 'ផ្កាយ' },
  { type: 'date', label: 'កាលបរិច្ឆេទ', desc: 'ជ្រើសថ្ងៃខែឆ្នាំ', badge: 'ថ្ងៃខែ' },
  { type: 'link', label: 'តំណភ្ជាប់ Link', desc: 'URL + ប៊ូតុងបើកមើល', badge: 'Link' },
];

export const CUSTOM_COLUMN_COLORS: string[] = [
  '#0d9488',
  '#2563eb',
  '#7c3aed',
  '#d97706',
  '#e11d48',
  '#059669',
  '#475569',
];

export interface CustomTrackingColumn {
  id: string;
  label: string;
  type: CustomColumnType;
  unit?: string;
  options?: string[];
  color?: string;
  /** Optional week filter (e.g. ['w1','w2']); undefined or empty means active every week */
  weeks?: WeekKey[];
  /** Include in weekly completion percentage / missing check */
  requiredForCompletion?: boolean;
  createdAt?: string;
}

export interface TrackingColumnTemplate {
  customColumns: CustomTrackingColumn[];
  hiddenColumnsByTab: Record<string, string[]>;
  updatedAt?: string;
}

export interface ExamScheduleConfig {
  enabled?: boolean;
  prepareDate?: string;     // Deprecated manual override (legacy compat only; auto uses 20th)
  collectDate?: string;     // ថ្ងៃប្រមូលវិញ្ញាសាពីគ្រូ (YYYY-MM-DD)
  examDate?: string;        // ថ្ងៃត្រូវប្រឡង (YYYY-MM-DD)
  resultDate?: string;      // ថ្ងៃចេញលទ្ធផល (YYYY-MM-DD)
  noticeTitle?: string;     // ចំណងជើងលិខិតជូនដំណឹង (optional custom)
  noticeNote?: string;      // សេចក្តីណែនាំ / កំណត់សម្គាល់បន្ថែមជូនគ្រូ
  issuerName?: string;      // ឈ្មោះ Admin អ្នកចេញលិខិត (ក្រោមកាលបរិច្ឆេទ)
  popupEnabled?: boolean;   // បើក/បិទ Pop-up លើ Dashboard គ្រូ (default true when dates exist)
  popupStyle?: 'official' | 'modern'; // រចនាបទ Pop-up លើ Dashboard គ្រូ
  noticeUpdatedAt?: number; // timestamp bumped on date/notice edits or re-notify
}

export interface TeacherWeekEntry {
  // Col 1: រៀន Topic
  topicDone: boolean;
  topicCount: number;
  topicTitle: string;

  // Col 2: កិច្ចការផ្ទះសិស្ស
  homeworkStatus: CompletionDropdownStatus;
  homeworkCount: number;
  homeworkDone: boolean;
  homeworkNote: string;

  // Col 3: ថតវីដេអូ Topic
  videoStatus: CompletionDropdownStatus;
  videoCount: number;
  videoDone: boolean;
  videoUrl: string;
  videoNote: string;

  // Col 4: វិញ្ញាសាប្រឡង (3 ដំណាក់កាល)
  examStage1Submitted: boolean; // ១. ប្រគល់វិញ្ញាសា
  examStage2Scored: boolean;    // ២. បានបញ្ចូលពិន្ទុ
  examStage3Result: boolean;    // ៣. ចេញលទ្ធផលរួច
  examNote: string;

  // Col 5: Task (កិច្ចការពិសេសដាក់ដោយ Admin)
  taskCount: number;
  taskDescription: string;
  taskDone: boolean;

  // Col 6: អវត្តមាន (ថ្ងៃគត់)
  permissionDays: number;
  absentDays: number;

  // Col 7: មកយឺត (ដង) & នាទីយឺត
  lateCount: number;
  lateMinutes: number;

  // Col 8: ចំណាំ / មូលហេតុរួម
  note: string;

  // Custom dynamic columns data: { [columnId]: value }
  customValues?: Record<string, string | number | boolean>;
}

export interface MonthlyTrackingDoc {
  id?: string;
  month: string;
  enableWeek5?: boolean;
  hiddenTeacherIds?: string[];
  weekLabels?: Partial<Record<WeekKey, string>>;
  examSchedules?: Partial<Record<WeekKey, ExamScheduleConfig>>;
  customColumns?: CustomTrackingColumn[];
  hiddenColumnsByTab?: Record<string, string[]>;
  hasColumnConfig?: boolean;
  records?: Record<string, Partial<Record<WeekKey, Partial<TeacherWeekEntry>>>>;
  updatedAt?: string;
}

export interface TeacherMonthlySummary {
  teacher: any;
  perWeek: Record<WeekKey, { entry: TeacherWeekEntry; complete: boolean; status: WeekEvaluation }>;
  totalTopics: number;
  topicWeeksDone: number;
  totalHomeworkCount: number;
  homeworkFullWeeks: number;
  homeworkPartialWeeks: number;
  totalVideoCount: number;
  videoFullWeeks: number;
  videoPartialWeeks: number;
  examActiveWeeks: number;
  examCompletedWeeks: number;
  examTotalStagesDone: number;
  examTotalStagesTarget: number;
  totalTaskCount: number;
  assignedTaskWeeks: number;
  completedTaskWeeks: number;
  permissionDays: number;
  absentDays: number;
  totalAbsenceDays: number;
  lateCount: number;
  lateMinutes: number;
  fullWeeksCompleted: number;
  weeksCount: number;
  completionPct: number;
}

export interface WeekEvaluation {
  isComplete: boolean;
  missingLabels: string[];
  examStagesDone: number;
  examActive: boolean;
  taskAssigned: boolean;
  earnedPoints: number;
  totalPoints: number;
}

export const KHMER_MONTHS = [
  'មករា',
  'កុម្ភៈ',
  'មីនា',
  'មេសា',
  'ឧសភា',
  'មិថុនា',
  'កក្កដា',
  'សីហា',
  'កញ្ញា',
  'តុលា',
  'វិច្ឆិកា',
  'ធ្នូ',
];

export const WEEK_META: { key: WeekKey; label: string; shortLabel: string }[] = [
  { key: 'w1', label: 'សប្តាហ៍ទី ១', shortLabel: 'S1' },
  { key: 'w2', label: 'សប្តាហ៍ទី ២', shortLabel: 'S2' },
  { key: 'w3', label: 'សប្តាហ៍ទី ៣', shortLabel: 'S3' },
  { key: 'w4', label: 'សប្តាហ៍ទី ៤', shortLabel: 'S4' },
  { key: 'w5', label: 'សប្តាហ៍ទី ៥', shortLabel: 'S5' },
];

export const HOMEWORK_STATUS_LABELS: Record<CompletionDropdownStatus, string> = {
  none: 'មិនបានដាក់',
  partial: 'បានដាក់តិចតួច',
  done: 'បានដាក់',
};

export const VIDEO_STATUS_LABELS: Record<CompletionDropdownStatus, string> = {
  none: 'មិនបានថត',
  partial: 'បានថតតិចតួច',
  done: 'បានថត',
};

export const EXAM_STAGES: {
  key: 'examStage1Submitted' | 'examStage2Scored' | 'examStage3Result';
  step: number;
  label: string;
  shortLabel: string;
}[] = [
  { key: 'examStage1Submitted', step: 1, label: '១. ប្រគល់វិញ្ញាសា', shortLabel: 'ប្រគល់' },
  { key: 'examStage2Scored', step: 2, label: '២. បានបញ្ចូលពិន្ទុ', shortLabel: 'ពិន្ទុ' },
  { key: 'examStage3Result', step: 3, label: '៣. ចេញលទ្ធផលរួច', shortLabel: 'លទ្ធផល' },
];

export const DEFAULT_ENTRY: TeacherWeekEntry = {
  topicDone: false,
  topicCount: 0,
  topicTitle: '',
  homeworkStatus: 'none',
  homeworkCount: 0,
  homeworkDone: false,
  homeworkNote: '',
  videoStatus: 'none',
  videoCount: 0,
  videoDone: false,
  videoUrl: '',
  videoNote: '',
  examStage1Submitted: false,
  examStage2Scored: false,
  examStage3Result: false,
  examNote: '',
  taskCount: 0,
  taskDescription: '',
  taskDone: false,
  permissionDays: 0,
  absentDays: 0,
  lateCount: 0,
  lateMinutes: 0,
  note: '',
  customValues: {},
};

/** Strip undefined values from custom column values so Firebase RTDB writes never throw. */
export function sanitizeCustomValues(
  raw?: unknown
): Record<string, string | number | boolean> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: Record<string, string | number | boolean> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!k) continue;
    if (typeof v === 'string' || typeof v === 'boolean') {
      out[k] = v;
    } else if (typeof v === 'number' && Number.isFinite(v)) {
      out[k] = v;
    }
  }
  return out;
}

const VALID_COL_TYPES = new Set<CustomColumnType>([
  'checkbox',
  'number',
  'select',
  'text',
  'rating',
  'date',
  'link',
]);
const VALID_WEEK_KEYS = new Set<WeekKey>(['w1', 'w2', 'w3', 'w4', 'w5']);

export function sanitizeCustomColumns(raw: unknown): CustomTrackingColumn[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const clean: CustomTrackingColumn[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const id = String(obj.id || '').trim();
    const label = String(obj.label || '').trim();
    const type = obj.type as CustomColumnType;
    if (!id || !label || seen.has(id) || !VALID_COL_TYPES.has(type)) continue;
    seen.add(id);

    const col: CustomTrackingColumn = {
      id,
      label,
      type,
      color: typeof obj.color === 'string' && obj.color.trim() ? obj.color.trim() : '#0d9488',
      requiredForCompletion: Boolean(obj.requiredForCompletion),
    };
    if (typeof obj.unit === 'string' && obj.unit.trim()) {
      col.unit = obj.unit.trim();
    }
    if (Array.isArray(obj.options)) {
      const opts = obj.options.map((o) => String(o || '').trim()).filter(Boolean);
      if (opts.length > 0) col.options = Array.from(new Set(opts));
    }
    if (Array.isArray(obj.weeks)) {
      const wks = obj.weeks.filter((w): w is WeekKey => VALID_WEEK_KEYS.has(w as WeekKey));
      if (wks.length > 0 && wks.length < 5) col.weeks = wks;
    }
    if (typeof obj.createdAt === 'string' && obj.createdAt) {
      col.createdAt = obj.createdAt;
    }
    clean.push(col);
  }
  return clean;
}

export function sanitizeHiddenColumnsByTab(raw: unknown): Record<string, string[]> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const clean: Record<string, string[]> = {};
  for (const [tabKey, list] of Object.entries(raw as Record<string, unknown>)) {
    if (!tabKey || !Array.isArray(list)) continue;
    const ids = Array.from(new Set(list.map((v) => String(v || '').trim()).filter(Boolean)));
    if (ids.length > 0) clean[tabKey] = ids;
  }
  return clean;
}

export function isCustomColActiveInWeek(col: CustomTrackingColumn, weekKey: WeekKey): boolean {
  if (!col.weeks || col.weeks.length === 0) return true;
  return col.weeks.includes(weekKey);
}

export function isColumnHiddenForTab(
  hiddenByTab: Record<string, string[]> | undefined,
  tabKey: string,
  colId: string
): boolean {
  if (!hiddenByTab) return false;
  const list = hiddenByTab[tabKey] ?? hiddenByTab._default;
  return Array.isArray(list) ? list.includes(colId) : false;
}

export function isCustomValueFilled(col: CustomTrackingColumn, rawVal: unknown): boolean {
  if (col.type === 'checkbox') return Boolean(rawVal) === true;
  if (col.type === 'number' || col.type === 'rating') {
    return typeof rawVal === 'number' ? rawVal > 0 : Number(rawVal || 0) > 0;
  }
  return String(rawVal ?? '').trim().length > 0;
}

export function formatCustomValueSummary(col: CustomTrackingColumn, rawVal: unknown): string {
  if (col.type === 'checkbox') {
    return Boolean(rawVal) ? '✓ រួចរាល់' : '✕ មិនទាន់';
  }
  if (col.type === 'number') {
    const num = Number(rawVal || 0);
    const val = Number.isFinite(num) ? num : 0;
    return col.unit ? `${val} ${col.unit}` : String(val);
  }
  if (col.type === 'rating') {
    const stars = Math.max(0, Math.min(5, Math.round(Number(rawVal || 0))));
    return stars > 0 ? `${'★'.repeat(stars)} (${stars}/5)` : '—';
  }
  if (col.type === 'date') {
    const s = String(rawVal || '').trim();
    return s ? formatIsoDateKh(s) : '—';
  }
  const str = String(rawVal ?? '').trim();
  return str || '—';
}

export function buildCustomColumnMonthlySummary(
  col: CustomTrackingColumn,
  perWeek: Record<WeekKey, { entry: TeacherWeekEntry }>,
  activeWeeks: { key: WeekKey; label: string; shortLabel: string }[]
): {
  applicableCount: number;
  filledCount: number;
  sum: number;
  summaryText: string;
  detailItems: { shortLabel: string; text: string }[];
} {
  const applicableWeeks = activeWeeks.filter((w) => isCustomColActiveInWeek(col, w.key));
  let filledCount = 0;
  let sum = 0;
  const detailItems: { shortLabel: string; text: string }[] = [];

  for (const w of applicableWeeks) {
    const val = perWeek?.[w.key]?.entry?.customValues?.[col.id];
    const filled = isCustomValueFilled(col, val);
    if (filled) filledCount += 1;
    if (col.type === 'number' || col.type === 'rating') {
      const n = Number(val || 0);
      if (Number.isFinite(n)) sum += n;
    }
    if (filled && (col.type === 'text' || col.type === 'select' || col.type === 'date' || col.type === 'link')) {
      detailItems.push({ shortLabel: w.shortLabel, text: formatCustomValueSummary(col, val) });
    }
  }

  let summaryText = '—';
  if (applicableWeeks.length === 0) {
    summaryText = '—';
  } else if (col.type === 'checkbox') {
    summaryText = `${filledCount}/${applicableWeeks.length} សប្តាហ៍`;
  } else if (col.type === 'number') {
    summaryText = col.unit ? `${sum} ${col.unit}` : String(sum);
  } else if (col.type === 'rating') {
    const avg = filledCount > 0 ? (sum / filledCount).toFixed(1) : '0';
    summaryText = filledCount > 0 ? `★ ${avg}/5 (${filledCount})` : '—';
  } else {
    summaryText =
      detailItems.length > 0
        ? detailItems[detailItems.length - 1].text
        : '—';
  }

  return {
    applicableCount: applicableWeeks.length,
    filledCount,
    sum,
    summaryText,
    detailItems,
  };
}

/** Parse non-negative whole integers cleanly (never allows 0.5). */
export function toNonNegInt(val: unknown): number {
  const n = Number(val);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.round(n);
}

/** Normalize persisted entry with full backwards compatibility for earlier schema. */
export function normalizeEntry(raw?: Partial<TeacherWeekEntry> | null): TeacherWeekEntry {
  if (!raw) return { ...DEFAULT_ENTRY };

  const rawTopicCount = toNonNegInt(raw.topicCount);
  const topicDone = Boolean(raw.topicDone) || rawTopicCount >= 1;
  const topicCount = topicDone ? Math.max(1, rawTopicCount) : 0;

  const rawHwCount = toNonNegInt(raw.homeworkCount);
  const homeworkStatus: CompletionDropdownStatus =
    raw.homeworkStatus === 'partial' || raw.homeworkStatus === 'done' || raw.homeworkStatus === 'none'
      ? raw.homeworkStatus
      : raw.homeworkDone
        ? 'done'
        : rawHwCount > 0
          ? 'done'
          : 'none';
  const homeworkDone = homeworkStatus === 'done';
  const homeworkCount = homeworkStatus === 'none' ? 0 : Math.max(1, rawHwCount || 1);

  const rawVideoCount = toNonNegInt(raw.videoCount);
  const videoStatus: CompletionDropdownStatus =
    raw.videoStatus === 'partial' || raw.videoStatus === 'done' || raw.videoStatus === 'none'
      ? raw.videoStatus
      : raw.videoDone
        ? 'done'
        : rawVideoCount > 0
          ? 'done'
          : 'none';
  const videoDone = videoStatus === 'done';
  const videoCount = videoStatus === 'none' ? 0 : Math.max(1, rawVideoCount || 1);

  return {
    topicDone,
    topicCount,
    topicTitle: String(raw.topicTitle || ''),
    homeworkStatus,
    homeworkCount,
    homeworkDone,
    homeworkNote: String(raw.homeworkNote || ''),
    videoStatus,
    videoCount,
    videoDone,
    videoUrl: String(raw.videoUrl || ''),
    videoNote: String(raw.videoNote || ''),
    examStage1Submitted: Boolean(raw.examStage1Submitted),
    examStage2Scored: Boolean(raw.examStage2Scored),
    examStage3Result: Boolean(raw.examStage3Result),
    examNote: String(raw.examNote || ''),
    taskCount: toNonNegInt(raw.taskCount),
    taskDescription: String(raw.taskDescription || ''),
    taskDone: Boolean(raw.taskDone),
    permissionDays: toNonNegInt(raw.permissionDays),
    absentDays: toNonNegInt(raw.absentDays),
    lateCount: toNonNegInt(raw.lateCount),
    lateMinutes: toNonNegInt(raw.lateMinutes),
    note: String(raw.note || ''),
    customValues: sanitizeCustomValues(raw.customValues),
  };
}

export const EXAM_WEEK_KEY: WeekKey = 'w4';

export function isExamWeek(week: WeekKey): boolean {
  return week === EXAM_WEEK_KEY;
}

export function hasExamConfigActive(cfg?: ExamScheduleConfig | null): boolean {
  if (!cfg) return false;
  if (cfg.enabled === false) return false;
  return Boolean(
    cfg.enabled ||
      cfg.collectDate?.trim() ||
      cfg.examDate?.trim() ||
      cfg.resultDate?.trim()
  );
}

export function hasAnyExamScheduleDate(cfg?: ExamScheduleConfig | null): boolean {
  if (!cfg || cfg.enabled === false) return false;
  return Boolean(
    cfg.collectDate?.trim() ||
      cfg.examDate?.trim() ||
      cfg.resultDate?.trim()
  );
}

export const OFFICIAL_SCHOOL_NAME = 'សាលាអន្តរជាតិប្រេនស្តម';
export const OFFICIAL_OFFICE_NAME = 'ការិយាល័យសិក្សា';

export function normalizeOfficialSchoolName(raw?: string): string {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return OFFICIAL_SCHOOL_NAME;
  if (/ប្រេនស្តម|ប្រេនស្គម|bsis/i.test(trimmed)) {
    return OFFICIAL_SCHOOL_NAME;
  }
  return trimmed.replace(/\s*\(?BSIS\)?\s*/gi, ' ').replace(/\s+/g, ' ').trim() || OFFICIAL_SCHOOL_NAME;
}

export function getAutoExamPrepareDate(monthKey: string): string {
  const m = String(monthKey || '').trim().match(/^(\d{4})-(\d{1,2})$/);
  if (!m) return '';
  const year = Number(m[1]);
  const month = String(Number(m[2])).padStart(2, '0');
  return `${year}-${month}-20`;
}

export const DEFAULT_EXAM_NOTICE_NOTE =
  'សូមលោកគ្រូ អ្នកគ្រូទាំងអស់មេត្តារៀបចំវិញ្ញាសាប្រឡង ប្រគល់វិញ្ញាសាជូនការិយាល័យសិក្សា បញ្ចូលពិន្ទុ និងចេញលទ្ធផលជូនសិស្សានុសិស្សឱ្យបានទាន់ពេលវេលាកំណត់។';

export const DEFAULT_EXAM_ISSUER_NAME = 'Admin';

export const KHMER_WEEKDAYS = [
  'អាទិត្យ',
  'ច័ន្ទ',
  'អង្គារ',
  'ពុធ',
  'ព្រហស្បតិ៍',
  'សុក្រ',
  'សៅរ៍',
];

export function formatKhmerDateWithWeekday(isoDate?: string): {
  dmy: string;
  weekdayKh: string;
  fullKh: string;
  daysDiff: number | null;
} {
  const trimmed = String(isoDate || '').trim();
  const ymd = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!ymd) {
    return { dmy: trimmed || '—', weekdayKh: '', fullKh: trimmed || 'មិនទាន់កំណត់', daysDiff: null };
  }
  const y = Number(ymd[1]);
  const m = Number(ymd[2]);
  const d = Number(ymd[3]);
  const dt = new Date(y, m - 1, d);
  if (isNaN(dt.getTime())) {
    return { dmy: trimmed, weekdayKh: '', fullKh: trimmed, daysDiff: null };
  }
  const weekdayKh = KHMER_WEEKDAYS[dt.getDay()] || '';
  const monthKh = KHMER_MONTHS[m - 1] || String(m);
  const dd = String(d).padStart(2, '0');
  const mm = String(m).padStart(2, '0');
  const dmy = `${dd}/${mm}/${y}`;
  const fullKh = `ថ្ងៃ${weekdayKh} ទី${dd} ខែ${monthKh} ឆ្នាំ ${y}`;

  const now = new Date();
  const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const targetMidnight = dt.getTime();
  const daysDiff = Math.round((targetMidnight - todayMidnight) / (1000 * 60 * 60 * 24));

  return { dmy, weekdayKh, fullKh, daysDiff };
}

export function formatMonthKeyKh(monthKey: string): string {
  const m = String(monthKey || '').trim().match(/^(\d{4})-(\d{1,2})$/);
  if (!m) return monthKey;
  const year = Number(m[1]);
  const monthIdx = Number(m[2]) - 1;
  const khMonth = KHMER_MONTHS[monthIdx] || m[2];
  return `ខែ${khMonth} ឆ្នាំ ${year}`;
}

export function getNextYearMonth(ym: string): string {
  const m = String(ym || '').trim().match(/^(\d{4})-(\d{1,2})$/);
  if (!m) return ym;
  let y = Number(m[1]);
  let mo = Number(m[2]) + 1;
  if (mo > 12) {
    mo = 1;
    y += 1;
  }
  return `${y}-${String(mo).padStart(2, '0')}`;
}

export interface ActiveExamNotice {
  monthKey: string;
  monthDisplayKh: string;
  config: ExamScheduleConfig;
  signature: string;
}

export function buildExamNoticeSignature(monthKey: string, cfg?: ExamScheduleConfig | null): string {
  if (!cfg) return '';
  return [
    monthKey,
    cfg.collectDate || '',
    cfg.examDate || '',
    cfg.resultDate || '',
    cfg.noticeTitle || '',
    cfg.noticeNote || '',
    cfg.issuerName || '',
    cfg.popupStyle || 'official',
    cfg.noticeUpdatedAt || 0,
  ].join('|');
}

function areAllExamDatesOld(cfg: ExamScheduleConfig): boolean {
  const dates = [cfg.collectDate, cfg.examDate, cfg.resultDate]
    .map((s) => formatKhmerDateWithWeekday(s).daysDiff)
    .filter((d): d is number => d !== null);
  if (dates.length === 0) return false;
  return dates.every((d) => d < -3);
}

export function resolveActiveExamNotice(
  currentDoc: MonthlyTrackingDoc | null | undefined,
  currentMonth: string,
  nextDoc: MonthlyTrackingDoc | null | undefined,
  nextMonth: string
): ActiveExamNotice | null {
  const curCfg = currentDoc?.examSchedules?.[EXAM_WEEK_KEY];
  const nxtCfg = nextDoc?.examSchedules?.[EXAM_WEEK_KEY];

  const curEligible = Boolean(curCfg && hasAnyExamScheduleDate(curCfg) && curCfg.popupEnabled !== false);
  const nxtEligible = Boolean(nxtCfg && hasAnyExamScheduleDate(nxtCfg) && nxtCfg.popupEnabled !== false);

  if (curEligible && curCfg) {
    if (nxtEligible && nxtCfg && areAllExamDatesOld(curCfg)) {
      return {
        monthKey: nextMonth,
        monthDisplayKh: formatMonthKeyKh(nextMonth),
        config: nxtCfg,
        signature: buildExamNoticeSignature(nextMonth, nxtCfg),
      };
    }
    return {
      monthKey: currentMonth,
      monthDisplayKh: formatMonthKeyKh(currentMonth),
      config: curCfg,
      signature: buildExamNoticeSignature(currentMonth, curCfg),
    };
  }

  if (nxtEligible && nxtCfg) {
    return {
      monthKey: nextMonth,
      monthDisplayKh: formatMonthKeyKh(nextMonth),
      config: nxtCfg,
      signature: buildExamNoticeSignature(nextMonth, nxtCfg),
    };
  }

  return null;
}

export function buildExamNoticeGroupChatText(params: {
  schoolName: string;
  monthKey: string;
  monthDisplayKh: string;
  config: ExamScheduleConfig;
  adminName?: string;
}): string {
  const { schoolName, monthKey, monthDisplayKh, config, adminName } = params;
  const officialSchool = normalizeOfficialSchoolName(schoolName);
  const title =
    config.noticeTitle?.trim() ||
    `ស្តីពីកាលបរិច្ឆេទធ្វើវិញ្ញាសា ប្រមូលវិញ្ញាសា ប្រឡង និងចេញលទ្ធផល ប្រចាំ${monthDisplayKh}`;
  const note = config.noticeNote?.trim() || DEFAULT_EXAM_NOTICE_NOTE;
  const signer = config.issuerName?.trim() || adminName?.trim() || DEFAULT_EXAM_ISSUER_NAME;
  const autoPrepareIso = getAutoExamPrepareDate(monthKey);

  const lines: string[] = [
    officialSchool,
    OFFICIAL_OFFICE_NAME,
    `សេចក្តីជូនដំណឹង`,
    title,
    `━━━━━━━━━━━━━━━━━━━━`,
    `គោរពជម្រាបជូន៖ លោកគ្រូ អ្នកគ្រូបង្រៀនទាំងអស់`,
    ``,
  ];

  const milestones: { label: string; iso?: string }[] = [
    { label: 'ថ្ងៃធ្វើវិញ្ញាសា', iso: autoPrepareIso },
    { label: 'ថ្ងៃប្រមូលវិញ្ញាសាប្រឡង', iso: config.collectDate },
    { label: 'ថ្ងៃប្រឡង', iso: config.examDate },
    { label: 'ថ្ងៃចេញលទ្ធផល', iso: config.resultDate },
  ];

  const khNums = ['១', '២', '៣', '៤'];
  let added = 0;
  for (const m of milestones) {
    if (m.iso?.trim()) {
      const f = formatKhmerDateWithWeekday(m.iso);
      lines.push(`${khNums[added] || added + 1}. ${m.label}៖ ${f.fullKh} (${f.dmy})`);
      added += 1;
    }
  }
  if (added === 0) {
    lines.push('មិនទាន់បានកំណត់កាលបរិច្ឆេទនៅឡើយទេ។');
  }

  lines.push('');
  lines.push(`កំណត់សម្គាល់៖ ${note}`);
  lines.push(`━━━━━━━━━━━━━━━━━━━━`);
  lines.push(signer);
  return lines.join('\n');
}

export function isExamEnabledInWeek4(cfg?: ExamScheduleConfig | null): boolean {
  return cfg?.enabled !== false;
}

export function countExamStages(entry: TeacherWeekEntry): number {
  return (
    (entry.examStage1Submitted ? 1 : 0) +
    (entry.examStage2Scored ? 1 : 0) +
    (entry.examStage3Result ? 1 : 0)
  );
}

export function hasTeacherSpecialTask(entry: TeacherWeekEntry): boolean {
  return entry.taskCount > 0 || entry.taskDescription.trim().length > 0;
}

/**
 * Evaluate completion status & points for one teacher in a given week.
 * Exam milestones apply ONLY in Week 4 (once-a-month exam).
 * Special task counts only when Admin assigned a task for that teacher.
 */
export function evaluateWeekEntry(
  entry: TeacherWeekEntry,
  weekExamCfg?: ExamScheduleConfig | null,
  weekKey: WeekKey = 'w1',
  customColumns?: CustomTrackingColumn[]
): WeekEvaluation {
  const missingLabels: string[] = [];
  let earnedPoints = 0;
  let totalPoints = 3; // Topic + Homework + Video

  if (entry.topicDone && entry.topicCount >= 1) {
    earnedPoints += 1;
  } else {
    missingLabels.push('Topic');
  }

  if (entry.homeworkStatus === 'done') {
    earnedPoints += 1;
  } else if (entry.homeworkStatus === 'partial') {
    earnedPoints += 0.5;
    missingLabels.push('HW តិចតួច');
  } else {
    missingLabels.push('កិច្ចការផ្ទះ');
  }

  if (entry.videoStatus === 'done') {
    earnedPoints += 1;
  } else if (entry.videoStatus === 'partial') {
    earnedPoints += 0.5;
    missingLabels.push('វីដេអូតិចតួច');
  } else {
    missingLabels.push('វីដេអូ');
  }

  const examStagesDone = countExamStages(entry);
  const examActive = isExamWeek(weekKey) && (isExamEnabledInWeek4(weekExamCfg) || examStagesDone > 0);
  if (examActive) {
    totalPoints += 1;
    earnedPoints += examStagesDone / 3;
    if (examStagesDone < 3) {
      missingLabels.push(`វិញ្ញាសា (${examStagesDone}/3)`);
    }
  }

  const taskAssigned = hasTeacherSpecialTask(entry);
  if (taskAssigned) {
    totalPoints += 1;
    if (entry.taskDone) {
      earnedPoints += 1;
    } else {
      missingLabels.push('Task');
    }
  }

  if (Array.isArray(customColumns)) {
    for (const col of customColumns) {
      if (!col.requiredForCompletion || !isCustomColActiveInWeek(col, weekKey)) continue;
      totalPoints += 1;
      const val = entry.customValues?.[col.id];
      if (isCustomValueFilled(col, val)) {
        earnedPoints += 1;
      } else {
        missingLabels.push(col.label);
      }
    }
  }

  return {
    isComplete: missingLabels.length === 0,
    missingLabels,
    examStagesDone,
    examActive,
    taskAssigned,
    earnedPoints,
    totalPoints,
  };
}

/** Shared status-count updater for both Homework and Video columns. */
export function applyDropdownStatusChange(
  entry: TeacherWeekEntry,
  prefix: 'homework' | 'video',
  nextStatus: CompletionDropdownStatus
): TeacherWeekEntry {
  const currentCount = prefix === 'homework' ? entry.homeworkCount : entry.videoCount;
  const nextCount = nextStatus === 'none' ? 0 : Math.max(1, currentCount);
  const nextDone = nextStatus === 'done';

  if (prefix === 'homework') {
    return {
      ...entry,
      homeworkStatus: nextStatus,
      homeworkCount: nextCount,
      homeworkDone: nextDone,
    };
  }
  return {
    ...entry,
    videoStatus: nextStatus,
    videoCount: nextCount,
    videoDone: nextDone,
  };
}

export function applyStatusCountChange(
  entry: TeacherWeekEntry,
  prefix: 'homework' | 'video',
  nextCount: number
): TeacherWeekEntry {
  const safeCount = toNonNegInt(nextCount);
  const currentStatus = prefix === 'homework' ? entry.homeworkStatus : entry.videoStatus;
  const nextStatus: CompletionDropdownStatus =
    safeCount === 0 ? 'none' : currentStatus === 'none' ? 'done' : currentStatus;
  const nextDone = nextStatus === 'done';

  if (prefix === 'homework') {
    return {
      ...entry,
      homeworkCount: safeCount,
      homeworkStatus: nextStatus,
      homeworkDone: nextDone,
    };
  }
  return {
    ...entry,
    videoCount: safeCount,
    videoStatus: nextStatus,
    videoDone: nextDone,
  };
}

export function formatIsoDateKh(dateStr?: string): string {
  if (!dateStr) return '—';
  const trimmed = dateStr.trim();
  const ymd = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (ymd) return `${ymd[3]}/${ymd[2]}/${ymd[1]}`;
  return trimmed;
}

export function formatMinutesLabel(mins: number): string {
  if (mins <= 0) return '0 នាទី';
  if (mins < 60) return `${mins} នាទី`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m > 0 ? `${mins} នាទី (${h}ម៉ ${m}ន)` : `${mins} នាទី (${h} ម៉ោង)`;
}

export function normalizeExternalUrl(url: string): string {
  const trimmed = url.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

export function getStatusBadgePalette(status: CompletionDropdownStatus): {
  bg: string;
  border: string;
  color: string;
  iconName: 'check' | 'clock' | 'x';
} {
  if (status === 'done') {
    return {
      bg: 'rgba(16, 185, 129, 0.14)',
      border: '#10b981',
      color: '#059669',
      iconName: 'check',
    };
  }
  if (status === 'partial') {
    return {
      bg: 'rgba(245, 158, 11, 0.16)',
      border: '#f59e0b',
      color: '#d97706',
      iconName: 'clock',
    };
  }
  return {
    bg: 'rgba(239, 68, 68, 0.1)',
    border: 'rgba(239, 68, 68, 0.35)',
    color: '#dc2626',
    iconName: 'x',
  };
}

export function buildMonthlyTeacherSummaries(
  teachers: any[],
  activeWeeks: { key: WeekKey; label: string; shortLabel: string }[],
  records: Record<string, Partial<Record<WeekKey, Partial<TeacherWeekEntry>>>>,
  examSchedules: Partial<Record<WeekKey, ExamScheduleConfig>>,
  customColumns?: CustomTrackingColumn[]
): TeacherMonthlySummary[] {
  return teachers.map((teacher) => {
    let totalTopics = 0;
    let topicWeeksDone = 0;
    let totalHomeworkCount = 0;
    let homeworkFullWeeks = 0;
    let homeworkPartialWeeks = 0;
    let totalVideoCount = 0;
    let videoFullWeeks = 0;
    let videoPartialWeeks = 0;
    let examActiveWeeks = 0;
    let examCompletedWeeks = 0;
    let examTotalStagesDone = 0;
    let examTotalStagesTarget = 0;
    let totalTaskCount = 0;
    let assignedTaskWeeks = 0;
    let completedTaskWeeks = 0;
    let permissionDays = 0;
    let absentDays = 0;
    let lateCount = 0;
    let lateMinutes = 0;
    let fullWeeksCompleted = 0;
    let totalEarnedPoints = 0;
    let totalPossiblePoints = 0;

    const perWeek: Record<WeekKey, { entry: TeacherWeekEntry; complete: boolean; status: WeekEvaluation }> =
      {} as any;

    for (const w of activeWeeks) {
      const e = normalizeEntry(records?.[teacher.id]?.[w.key]);
      const ev = evaluateWeekEntry(e, examSchedules?.[w.key], w.key, customColumns);
      perWeek[w.key] = { entry: e, complete: ev.isComplete, status: ev };

      totalTopics += e.topicCount;
      if (e.topicDone && e.topicCount >= 1) topicWeeksDone += 1;

      totalHomeworkCount += e.homeworkCount;
      if (e.homeworkStatus === 'done') homeworkFullWeeks += 1;
      else if (e.homeworkStatus === 'partial') homeworkPartialWeeks += 1;

      totalVideoCount += e.videoCount;
      if (e.videoStatus === 'done') videoFullWeeks += 1;
      else if (e.videoStatus === 'partial') videoPartialWeeks += 1;

      if (ev.examActive) {
        examActiveWeeks += 1;
        examTotalStagesDone += ev.examStagesDone;
        examTotalStagesTarget += 3;
        if (ev.examStagesDone === 3) examCompletedWeeks += 1;
      }

      totalTaskCount += e.taskCount;
      if (ev.taskAssigned) {
        assignedTaskWeeks += 1;
        if (e.taskDone) completedTaskWeeks += 1;
      }

      permissionDays += e.permissionDays;
      absentDays += e.absentDays;
      lateCount += e.lateCount;
      lateMinutes += e.lateMinutes;

      if (ev.isComplete) fullWeeksCompleted += 1;
      totalEarnedPoints += ev.earnedPoints;
      totalPossiblePoints += ev.totalPoints;
    }

    const completionPct =
      totalPossiblePoints > 0 ? Math.round((totalEarnedPoints / totalPossiblePoints) * 100) : 0;

    return {
      teacher,
      perWeek,
      totalTopics,
      topicWeeksDone,
      totalHomeworkCount,
      homeworkFullWeeks,
      homeworkPartialWeeks,
      totalVideoCount,
      videoFullWeeks,
      videoPartialWeeks,
      examActiveWeeks,
      examCompletedWeeks,
      examTotalStagesDone,
      examTotalStagesTarget,
      totalTaskCount,
      assignedTaskWeeks,
      completedTaskWeeks,
      permissionDays,
      absentDays,
      totalAbsenceDays: permissionDays + absentDays,
      lateCount,
      lateMinutes,
      fullWeeksCompleted,
      weeksCount: activeWeeks.length,
      completionPct,
    };
  });
}

export function buildGroupChatSummaryText(params: {
  scope: ScreenshotScope;
  monthDisplayKh: string;
  weekLabels: Partial<Record<WeekKey, string>>;
  examSchedules: Partial<Record<WeekKey, ExamScheduleConfig>>;
  teachers: any[];
  records: Record<string, Partial<Record<WeekKey, Partial<TeacherWeekEntry>>>>;
  monthlySummaries: TeacherMonthlySummary[];
  customColumns?: CustomTrackingColumn[];
  hiddenColumnsByTab?: Record<string, string[]>;
  activeWeeks?: { key: WeekKey; label: string; shortLabel: string }[];
}): string {
  const {
    scope,
    monthDisplayKh,
    weekLabels,
    examSchedules,
    teachers,
    records,
    monthlySummaries,
    customColumns = [],
    hiddenColumnsByTab,
    activeWeeks = WEEK_META,
  } = params;
  const lines: string[] = [];

  if (scope === 'monthly') {
    const visibleCustomCols = customColumns.filter(
      (c) => !isColumnHiddenForTab(hiddenColumnsByTab, 'monthly', c.id)
    );
    lines.push(`របាយការណ៍បូកសរុបការងារគ្រូបង្រៀន — ${monthDisplayKh}`);
    lines.push(`━━━━━━━━━━━━━━━━━━━━`);
    monthlySummaries.forEach((s, idx) => {
      const badge = s.completionPct === 100 ? '[គ្រប់]' : s.completionPct >= 70 ? '[មធ្យម]' : '[ខ្វះ]';
      const absPart =
        s.totalAbsenceDays > 0
          ? `ច្បាប់:${s.permissionDays} | ឥតច្បាប់:${s.absentDays}`
          : 'អវត្តមាន:0';
      const latePart =
        s.lateCount > 0 || s.lateMinutes > 0
          ? `យឺត:${s.lateCount}ដង (${s.lateMinutes}ន)`
          : 'យឺត:0';
      const examPart =
        s.examActiveWeeks > 0
          ? ` | វិញ្ញាសា:${s.examTotalStagesDone}/${s.examTotalStagesTarget}`
          : '';
      const taskPart =
        s.assignedTaskWeeks > 0
          ? ` | Task:${s.totalTaskCount}(✓${s.completedTaskWeeks}/${s.assignedTaskWeeks})`
          : '';
      const customParts = visibleCustomCols
        .map((col) => {
          const sum = buildCustomColumnMonthlySummary(col, s.perWeek, activeWeeks);
          return sum.summaryText !== '—' ? `${col.label}:${sum.summaryText}` : '';
        })
        .filter(Boolean);
      const customLine = customParts.length > 0 ? `\n   • ${customParts.join(' | ')}` : '';

      lines.push(
        `${idx + 1}. ${badge} ${s.teacher.fullName} (${s.completionPct}%)\n   • Topic:${s.totalTopics} | HW:${s.totalHomeworkCount}(${s.homeworkFullWeeks}✓/${s.homeworkPartialWeeks}◔) | វីដេអូ:${s.totalVideoCount}(${s.videoFullWeeks}✓/${s.videoPartialWeeks}◔)${examPart}${taskPart}\n   • ${absPart} | ${latePart}${customLine}`
      );
    });
    return lines.join('\n');
  }

  const wMeta = WEEK_META.find((w) => w.key === scope)!;
  const dateTag = weekLabels[scope] ? ` (${weekLabels[scope]})` : '';
  const examCfg = examSchedules?.[scope];
  const scopeHasExam = isExamWeek(scope);
  const visibleWeekCustomCols = customColumns.filter(
    (c) =>
      isCustomColActiveInWeek(c, scope) &&
      !isColumnHiddenForTab(hiddenColumnsByTab, scope, c.id)
  );

  lines.push(`របាយការណ៍តាមដានការងារគ្រូ — ${wMeta.label}${dateTag} • ${monthDisplayKh}`);
  if (scopeHasExam && hasExamConfigActive(examCfg)) {
    lines.push(
      `កាលវិភាគប្រឡង៖ ប្រមូល ${formatIsoDateKh(examCfg?.collectDate)} | ប្រឡង ${formatIsoDateKh(examCfg?.examDate)} | លទ្ធផល ${formatIsoDateKh(examCfg?.resultDate)}`
    );
  }
  lines.push(`━━━━━━━━━━━━━━━━━━━━`);

  teachers.forEach((t, idx) => {
    const e = normalizeEntry(records?.[t.id]?.[scope]);
    const ev = evaluateWeekEntry(e, examCfg, scope, customColumns);
    const tStr = e.topicDone ? `✓(${e.topicCount})` : '✕';
    const hwIcon = e.homeworkStatus === 'done' ? '✓' : e.homeworkStatus === 'partial' ? '◔' : '✕';
    const hwStr = `${hwIcon}(${e.homeworkCount})`;
    const vIcon = e.videoStatus === 'done' ? '✓' : e.videoStatus === 'partial' ? '◔' : '✕';
    const vStr = `${vIcon}(${e.videoCount})`;
    const exStr = ev.examActive ? ` | វិញ្ញាសា:${ev.examStagesDone}/3` : '';
    const tkStr = ev.taskAssigned ? ` | Task:${e.taskCount}(${e.taskDone ? '✓' : '...'})` : '';
    const absStr =
      e.permissionDays > 0 || e.absentDays > 0
        ? `ច្បាប់:${e.permissionDays} ឥតច្បាប់:${e.absentDays}`
        : 'អវត្តមាន:0';
    const lateStr =
      e.lateCount > 0 || e.lateMinutes > 0 ? `យឺត:${e.lateCount}ដង(${e.lateMinutes}ន)` : 'យឺត:0';
    const customPart = visibleWeekCustomCols
      .map((col) => {
        const val = e.customValues?.[col.id];
        return `${col.label}:${formatCustomValueSummary(col, val)}`;
      })
      .join(' | ');
    const customSuffix = customPart ? ` | ${customPart}` : '';

    lines.push(
      `${idx + 1}. ${ev.isComplete ? '[គ្រប់]' : '[ខ្វះ]'} ${t.fullName} — Topic:${tStr} | HW:${hwStr} | វីដេអូ:${vStr}${exStr}${tkStr} | ${absStr} | ${lateStr}${customSuffix}`
    );
  });

  return lines.join('\n');
}

export async function exportTrackingExcel(params: {
  monthKey: string;
  monthDisplayKh: string;
  activeWeeks: { key: WeekKey; label: string; shortLabel: string }[];
  weekLabels: Partial<Record<WeekKey, string>>;
  examSchedules: Partial<Record<WeekKey, ExamScheduleConfig>>;
  teachers: any[];
  records: Record<string, Partial<Record<WeekKey, Partial<TeacherWeekEntry>>>>;
  monthlySummaries: TeacherMonthlySummary[];
  customColumns?: CustomTrackingColumn[];
  hiddenColumnsByTab?: Record<string, string[]>;
}) {
  const {
    monthKey,
    monthDisplayKh,
    activeWeeks,
    weekLabels,
    examSchedules,
    teachers,
    records,
    monthlySummaries,
    customColumns = [],
    hiddenColumnsByTab,
  } = params;

  const XLSX = await import('xlsx');
  const wb = XLSX.utils.book_new();
  const visibleMonthlyCustomCols = customColumns.filter(
    (c) => !isColumnHiddenForTab(hiddenColumnsByTab, 'monthly', c.id)
  );

  const summaryHeader = [
    'ល.រ',
    'អត្តលេខគ្រូ',
    'ឈ្មោះគ្រូបង្រៀន',
    'មុខវិជ្ជា',
    ...activeWeeks.map((w) => w.label),
    'សរុប Topic',
    'សប្តាហ៍ Topic គ្រប់',
    'ចំនួនកិច្ចការផ្ទះសរុប',
    'HW បានដាក់/តិចតួច',
    'ចំនួនវីដេអូសរុប',
    'វីដេអូ បានថត/តិចតួច',
    'វិញ្ញាសាប្រឡង (សប្តាហ៍ទី ៤)',
    'Task ពិសេស (ចំនួន / រួចរាល់)',
    'ច្បាប់សរុប (ថ្ងៃ)',
    'ឥតច្បាប់សរុប (ថ្ងៃ)',
    'អវត្តមានសរុប (ថ្ងៃ)',
    'មកយឺតសរុប (ដង)',
    'នាទីយឺតសរុប (នាទី)',
    ...visibleMonthlyCustomCols.map((c) => c.label),
    'អត្រាសម្រេច (%)',
  ];

  const summaryRows = monthlySummaries.map((s, idx) => [
    idx + 1,
    s.teacher.teacherId || '',
    s.teacher.fullName || '',
    s.teacher.subject || '',
    ...activeWeeks.map((w) => (s.perWeek[w.key]?.complete ? 'គ្រប់' : 'ខ្វះ')),
    s.totalTopics,
    `${s.topicWeeksDone}/${s.weeksCount}`,
    s.totalHomeworkCount,
    `${s.homeworkFullWeeks} ពេញ / ${s.homeworkPartialWeeks} តិចតួច`,
    s.totalVideoCount,
    `${s.videoFullWeeks} ពេញ / ${s.videoPartialWeeks} តិចតួច`,
    s.examActiveWeeks > 0 ? `${s.examTotalStagesDone}/${s.examTotalStagesTarget}` : 'គ្មានប្រឡង',
    s.assignedTaskWeeks > 0
      ? `${s.totalTaskCount} (${s.completedTaskWeeks}/${s.assignedTaskWeeks})`
      : 'គ្មាន',
    s.permissionDays,
    s.absentDays,
    s.totalAbsenceDays,
    s.lateCount,
    s.lateMinutes,
    ...visibleMonthlyCustomCols.map((c) =>
      buildCustomColumnMonthlySummary(c, s.perWeek, activeWeeks).summaryText
    ),
    `${s.completionPct}%`,
  ]);

  const wsSummary = XLSX.utils.aoa_to_sheet([
    [`របាយការណ៍បូកសរុបការងារគ្រូបង្រៀន — ${monthDisplayKh}`],
    [],
    summaryHeader,
    ...summaryRows,
  ]);
  XLSX.utils.book_append_sheet(wb, wsSummary, 'បូកសរុបប្រចាំខែ');

  for (const w of activeWeeks) {
    const includeExam = isExamWeek(w.key);
    const examCfg = examSchedules?.[w.key];
    const visibleWeekCustomCols = customColumns.filter(
      (c) =>
        isCustomColActiveInWeek(c, w.key) &&
        !isColumnHiddenForTab(hiddenColumnsByTab, w.key, c.id)
    );
    const examScheduleRow =
      includeExam && hasExamConfigActive(examCfg)
        ? [
            `កាលវិភាគវិញ្ញាសា៖ ប្រមូល ${formatIsoDateKh(examCfg?.collectDate)} | ថ្ងៃប្រឡង ${formatIsoDateKh(examCfg?.examDate)} | ចេញលទ្ធផល ${formatIsoDateKh(examCfg?.resultDate)}`,
          ]
        : [];

    const wHeader = [
      'ល.រ',
      'អត្តលេខគ្រូ',
      'ឈ្មោះគ្រូបង្រៀន',
      'មុខវិជ្ជា',
      'រៀន Topic',
      'ចំនួន Topic',
      'ចំណងជើង Topic',
      'ស្ថានភាពកិច្ចការផ្ទះ',
      'ចំនួនកិច្ចការផ្ទះ',
      'មតិ/ចំណាំ HW',
      'ស្ថានភាពថតវីដេអូ',
      'ចំនួនវីដេអូ',
      'Link វីដេអូ',
      'មតិ/ចំណាំវីដេអូ',
      ...(includeExam
        ? [
            'វិញ្ញាសា: ប្រគល់វិញ្ញាសា',
            'វិញ្ញាសា: បញ្ចូលពិន្ទុ',
            'វិញ្ញាសា: ចេញលទ្ធផលរួច',
            'ចំណាំវិញ្ញាសា',
          ]
        : []),
      'Task: ចំនួន',
      'Task: រៀបរាប់កិច្ចការ',
      'Task: ស្ថានភាព',
      'ច្បាប់ (ថ្ងៃ)',
      'ឥតច្បាប់ (ថ្ងៃ)',
      'មកយឺត (ដង)',
      'នាទីយឺត (នាទី)',
      'ចំណាំផ្សេងៗ',
      ...visibleWeekCustomCols.map((c) => c.label),
      'ស្ថានភាពសប្តាហ៍',
    ];

    const wRows = teachers.map((t, idx) => {
      const e = normalizeEntry(records?.[t.id]?.[w.key]);
      const ev = evaluateWeekEntry(e, examCfg, w.key, customColumns);
      return [
        idx + 1,
        t.teacherId || '',
        t.fullName || '',
        t.subject || '',
        e.topicDone ? 'បានរៀន' : 'មិនទាន់',
        e.topicCount,
        e.topicTitle,
        HOMEWORK_STATUS_LABELS[e.homeworkStatus],
        e.homeworkCount,
        e.homeworkNote,
        VIDEO_STATUS_LABELS[e.videoStatus],
        e.videoCount,
        e.videoUrl,
        e.videoNote,
        ...(includeExam
          ? [
              e.examStage1Submitted ? 'រួចរាល់' : 'មិនទាន់',
              e.examStage2Scored ? 'រួចរាល់' : 'មិនទាន់',
              e.examStage3Result ? 'រួចរាល់' : 'មិនទាន់',
              e.examNote,
            ]
          : []),
        e.taskCount,
        e.taskDescription,
        ev.taskAssigned ? (e.taskDone ? 'រួចរាល់' : 'កំពុងធ្វើ') : 'គ្មាន',
        e.permissionDays,
        e.absentDays,
        e.lateCount,
        e.lateMinutes,
        e.note,
        ...visibleWeekCustomCols.map((c) =>
          formatCustomValueSummary(c, e.customValues?.[c.id])
        ),
        ev.isComplete ? 'គ្រប់លក្ខខណ្ឌ' : `ខ្វះ (${ev.missingLabels.join(', ')})`,
      ];
    });

    const sheetRows: any[][] = [
      [`${w.label}${weekLabels[w.key] ? ` (${weekLabels[w.key]})` : ''} — ${monthDisplayKh}`],
    ];
    if (examScheduleRow.length > 0) sheetRows.push(examScheduleRow);
    sheetRows.push([], wHeader, ...wRows);

    const wsWeek = XLSX.utils.aoa_to_sheet(sheetRows);
    XLSX.utils.book_append_sheet(wb, wsWeek, w.label);
  }

  XLSX.writeFile(wb, `តាមដានការងារគ្រូ_${monthKey}.xlsx`);
}

const KHMER_TO_ARABIC_DIGITS: Record<string, string> = {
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

export function normalizeKhmerDigits(raw: string): string {
  return String(raw || '').replace(/[០-៩]/g, (ch) => KHMER_TO_ARABIC_DIGITS[ch] ?? ch);
}

export function getCurrentCalendarMonthKey(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function parseWeekLabelDayRange(label?: string | null): { start: number; end: number } | null {
  const normalized = normalizeKhmerDigits(String(label || '')).trim();
  if (!normalized) return null;
  const match = normalized.match(
    /(\d{1,2})(?:\s*\/\s*\d{1,2})?\s*(?:-|–|—|~|ដល់|to)\s*(\d{1,2})(?:\s*\/\s*\d{1,2})?/i
  );
  if (!match) return null;
  const start = Number(match[1]);
  let end = Number(match[2]);
  if (!Number.isFinite(start) || !Number.isFinite(end)) return null;
  if (start < 1 || start > 31 || end < 1 || end > 31) return null;
  if (end < start) {
    end = 31;
  }
  return { start, end };
}

/**
 * Resolves which WeekKey (`w1`..`w5`) corresponds to today within `monthKey`.
 * Uses Admin custom `weekLabels` day ranges first, falling back to Monday-based school weeks.
 */
export function resolveCurrentWeekForMonth(
  monthKey: string,
  hasWeek5: boolean,
  weekLabels?: Partial<Record<WeekKey, string>> | null,
  now: Date = new Date()
): WeekKey {
  if (monthKey !== getCurrentCalendarMonthKey(now)) {
    return 'w1';
  }

  const parsedYm = String(monthKey || '').trim().match(/^(\d{4})-(\d{1,2})$/);
  const year = parsedYm ? Number(parsedYm[1]) : now.getFullYear();
  const month = parsedYm ? Number(parsedYm[2]) : now.getMonth() + 1;
  const todayDay = now.getDate();
  const activeKeys: WeekKey[] = hasWeek5 ? ['w1', 'w2', 'w3', 'w4', 'w5'] : ['w1', 'w2', 'w3', 'w4'];

  if (weekLabels) {
    for (const wk of activeKeys) {
      const range = parseWeekLabelDayRange(weekLabels[wk]);
      if (range && todayDay >= range.start && todayDay <= range.end) {
        return wk;
      }
    }
  }

  const firstDow = new Date(year, month - 1, 1).getDay(); // 0=Sun..6=Sat
  let rawWeek = 1;
  if (firstDow >= 1 && firstDow <= 5) {
    rawWeek = Math.floor((todayDay + (firstDow - 1) - 1) / 7) + 1;
  } else if (firstDow === 6) {
    rawWeek = Math.floor(Math.max(0, todayDay - 3) / 7) + 1;
  } else {
    rawWeek = Math.floor(Math.max(0, todayDay - 2) / 7) + 1;
  }

  const clamped = Math.max(1, Math.min(rawWeek, hasWeek5 ? 5 : 4));
  return `w${clamped}` as WeekKey;
}

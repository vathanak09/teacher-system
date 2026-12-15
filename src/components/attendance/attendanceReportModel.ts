import {
  formatKhmerFullDate,
  formatShortDateKh,
  formatYearMonthKh,
  getClassMemberIds,
  getCurrentYearMonth,
  getLocalDateYmd,
  isFemaleGender,
  isStudentDropped,
  isStudentSuspended,
  parseYmdLocal,
  shiftYmdDays,
} from '@/components/dashboard/dashboardMetrics';
import type { ExportQualityScale } from '@/utils/printExport';

export type AttendanceReportPeriod = 'daily' | 'weekly' | 'monthly' | 'custom';
export type AbsenceStatusScope = 'both' | 'absent' | 'permission';
export type AttendanceReportGroupBy = 'class' | 'teacher' | 'flat';
export type AttendanceReportSortBy = 'missedDesc' | 'absentDesc' | 'nameAsc' | 'classAsc';
export type AttendanceBoardAccent =
  | 'ocean'
  | 'royal'
  | 'indigo'
  | 'violet'
  | 'rose'
  | 'crimson'
  | 'sunset'
  | 'amber'
  | 'emerald'
  | 'forest'
  | 'teal'
  | 'slate'
  | 'custom';
export type AttendanceCardColorMode =
  | 'pastel-multi'
  | 'pastel-vibrant'
  | 'pastel-soft'
  | 'match-accent'
  | 'clean';
export type AttendanceBoardSurface = 'white' | 'cream' | 'cool' | 'mint' | 'blush';
export type AttendanceBoardColumns = 'auto' | 1 | 2;
export type AttendanceTypographyKey = 'h1' | 'h2' | 'h3' | 'body';

export interface AttendanceTypographyLevelStyle {
  fontFamily: string;
  fontSizePx: number;
  fontWeight: number;
  /** Empty string '' means use automatic theme/palette color. */
  color: string;
}

export type AttendanceReportTypography = Record<
  AttendanceTypographyKey,
  AttendanceTypographyLevelStyle
>;

export interface ReportGoogleFontOption {
  value: string;
  label: string;
  category: 'modern' | 'display' | 'serif' | 'latin';
}

export const REPORT_GOOGLE_FONT_OPTIONS: ReportGoogleFontOption[] = [
  // Modern Khmer Google Fonts
  { value: 'Kantumruy Pro', label: 'Kantumruy Pro (ទំនើបស្អាត)', category: 'modern' },
  { value: 'Noto Sans Khmer', label: 'Noto Sans Khmer (Google ផ្លូវការ)', category: 'modern' },
  { value: 'Battambang', label: 'Battambang (បាត់ដំបង)', category: 'modern' },
  { value: 'Hanuman', label: 'Hanuman (ហនុមាន)', category: 'modern' },
  { value: 'Suwannaphum', label: 'Suwannaphum (សុវណ្ណភូមិ)', category: 'modern' },
  { value: 'Koh Santepheap', label: 'Koh Santepheap (កោះសន្តិភាព)', category: 'modern' },
  { value: 'Nokora', label: 'Nokora (នគរា)', category: 'modern' },
  { value: 'Siemreap', label: 'Siemreap (សៀមរាប)', category: 'modern' },
  { value: 'Content', label: 'Content (អត្ថបទស្អាត)', category: 'modern' },
  { value: 'Kdam Thmor Pro', label: 'Kdam Thmor Pro (ក្តាមថ្ម Pro)', category: 'modern' },
  { value: 'Khmer', label: 'Khmer (ខ្មែរ)', category: 'modern' },
  // Heading / Ceremonial Khmer Google Fonts (ideal for H1 / H2)
  { value: 'Moul', label: 'Moul (មូល — ចំណងជើងផ្លូវការ)', category: 'display' },
  { value: 'Moulpali', label: 'Moulpali (មូលបាលី)', category: 'display' },
  { value: 'Koulen', label: 'Koulen (គូលែន — ចំណងជើងធំដិត)', category: 'display' },
  { value: 'Bayon', label: 'Bayon (បាយ័ន)', category: 'display' },
  { value: 'Angkor', label: 'Angkor (អង្គរ)', category: 'display' },
  { value: 'Dangrek', label: 'Dangrek (ដងរែក)', category: 'display' },
  { value: 'Konkhmer Sleokchher', label: 'Konkhmer Sleokchher (កូនខ្មែរ)', category: 'display' },
  { value: 'Preahvihear', label: 'Preahvihear (ព្រះវិហារ)', category: 'display' },
  { value: 'Bokor', label: 'Bokor (បូកគោ)', category: 'display' },
  { value: 'Odor Mean Chey', label: 'Odor Mean Chey (ឧត្តរមានជ័យ)', category: 'display' },
  { value: 'Taprom', label: 'Taprom (តាព្រហ្ម)', category: 'display' },
  // Serif & Local / Latin Google Fonts
  { value: 'Noto Serif Khmer', label: 'Noto Serif Khmer (Serif ខ្មែរ)', category: 'serif' },
  { value: 'Niradei', label: 'Niradei (និរតី)', category: 'serif' },
  { value: 'Google Sans', label: 'Google Sans (EN + KH)', category: 'latin' },
  { value: 'Inter', label: 'Inter (EN + KH)', category: 'latin' },
  { value: 'Roboto', label: 'Roboto (EN + KH)', category: 'latin' },
  { value: 'Playfair Display', label: 'Playfair Display (Serif EN)', category: 'latin' },
];

export const PRELOADED_REPORT_FONTS = new Set<string>(
  REPORT_GOOGLE_FONT_OPTIONS.map((f) => f.value.toLowerCase())
);

export const REPORT_TYPOGRAPHY_LEVEL_META: Record<
  AttendanceTypographyKey,
  {
    tag: string;
    label: string;
    description: string;
    minPx: number;
    maxPx: number;
  }
> = {
  h1: {
    tag: 'H1',
    label: 'ចំណងជើងធំ',
    description: 'ឈ្មោះរបាយការណ៍ & ឈ្មោះសាលានៅរបារខាងលើ',
    minPx: 13,
    maxPx: 34,
  },
  h2: {
    tag: 'H2',
    label: 'ឈ្មោះថ្នាក់ / ក្រុម',
    description: 'ចំណងជើងកាតថ្នាក់រៀន ឬឈ្មោះគ្រូនីមួយៗ',
    minPx: 11,
    maxPx: 26,
  },
  h3: {
    tag: 'H3',
    label: 'ក្បាលតារាង & ស្ថិតិ',
    description: 'ជួរក្បាលតារាង កាតសង្ខេប និងព័ត៌មានរង',
    minPx: 9,
    maxPx: 20,
  },
  body: {
    tag: 'Body',
    label: 'អក្សរតារាង & សិស្ស',
    description: 'ឈ្មោះសិស្ស កាលបរិច្ឆេទ និងសារខាងក្រោម',
    minPx: 10,
    maxPx: 20,
  },
};

export const DEFAULT_ATTENDANCE_TYPOGRAPHY: AttendanceReportTypography = {
  h1: { fontFamily: 'Kantumruy Pro', fontSizePx: 19, fontWeight: 800, color: '' },
  h2: { fontFamily: 'Kantumruy Pro', fontSizePx: 14, fontWeight: 800, color: '' },
  h3: { fontFamily: 'Kantumruy Pro', fontSizePx: 12, fontWeight: 800, color: '' },
  body: { fontFamily: 'Kantumruy Pro', fontSizePx: 13, fontWeight: 600, color: '' },
};

export interface ReportTypographyPreset {
  key: string;
  label: string;
  typography: AttendanceReportTypography;
}

export const REPORT_TYPOGRAPHY_PRESETS: ReportTypographyPreset[] = [
  {
    key: 'modern',
    label: 'ទំនើបស្អាត',
    typography: {
      h1: { fontFamily: 'Kantumruy Pro', fontSizePx: 19, fontWeight: 800, color: '' },
      h2: { fontFamily: 'Kantumruy Pro', fontSizePx: 14, fontWeight: 800, color: '' },
      h3: { fontFamily: 'Kantumruy Pro', fontSizePx: 12, fontWeight: 800, color: '' },
      body: { fontFamily: 'Kantumruy Pro', fontSizePx: 13, fontWeight: 600, color: '' },
    },
  },
  {
    key: 'official',
    label: 'ផ្លូវការ (Moul)',
    typography: {
      h1: { fontFamily: 'Moul', fontSizePx: 18, fontWeight: 400, color: '' },
      h2: { fontFamily: 'Koh Santepheap', fontSizePx: 14, fontWeight: 700, color: '' },
      h3: { fontFamily: 'Kantumruy Pro', fontSizePx: 12, fontWeight: 700, color: '' },
      body: { fontFamily: 'Battambang', fontSizePx: 13, fontWeight: 700, color: '' },
    },
  },
  {
    key: 'bold',
    label: 'ច្បាស់ធំ (Koulen)',
    typography: {
      h1: { fontFamily: 'Koulen', fontSizePx: 23, fontWeight: 400, color: '' },
      h2: { fontFamily: 'Konkhmer Sleokchher', fontSizePx: 14, fontWeight: 400, color: '' },
      h3: { fontFamily: 'Noto Sans Khmer', fontSizePx: 12, fontWeight: 700, color: '' },
      body: { fontFamily: 'Hanuman', fontSizePx: 13, fontWeight: 700, color: '' },
    },
  },
  {
    key: 'editorial',
    label: 'ក្លាស៊ីក (Serif)',
    typography: {
      h1: { fontFamily: 'Moulpali', fontSizePx: 19, fontWeight: 400, color: '' },
      h2: { fontFamily: 'Noto Serif Khmer', fontSizePx: 14, fontWeight: 700, color: '' },
      h3: { fontFamily: 'Noto Sans Khmer', fontSizePx: 12, fontWeight: 700, color: '' },
      body: { fontFamily: 'Suwannaphum', fontSizePx: 13, fontWeight: 700, color: '' },
    },
  },
  {
    key: 'compact',
    label: 'បង្រួមស្អាត',
    typography: {
      h1: { fontFamily: 'Kantumruy Pro', fontSizePx: 17, fontWeight: 800, color: '' },
      h2: { fontFamily: 'Kantumruy Pro', fontSizePx: 13, fontWeight: 800, color: '' },
      h3: { fontFamily: 'Kantumruy Pro', fontSizePx: 11, fontWeight: 700, color: '' },
      body: { fontFamily: 'Kantumruy Pro', fontSizePx: 12, fontWeight: 600, color: '' },
    },
  },
];

export interface AccentPaletteOption {
  key: AttendanceBoardAccent;
  label: string;
  swatch: string;
  swatchEnd: string;
  lightGrad: string;
  darkGrad: string;
  primary: string;
  softBgLight: string;
  softBgDark: string;
}

export const ATTENDANCE_ACCENT_PALETTES: AccentPaletteOption[] = [
  {
    key: 'ocean',
    label: 'ខៀវសមុទ្រ',
    swatch: '#0369a1',
    swatchEnd: '#0f766e',
    lightGrad: 'linear-gradient(135deg, #0369a1 0%, #0f766e 100%)',
    darkGrad: 'linear-gradient(135deg, #1e3a8a 0%, #115e59 100%)',
    primary: '#0284c7',
    softBgLight: '#f0f9ff',
    softBgDark: 'rgba(14, 165, 233, 0.14)',
  },
  {
    key: 'royal',
    label: 'ខៀវរាជ',
    swatch: '#1d4ed8',
    swatchEnd: '#1e3a8a',
    lightGrad: 'linear-gradient(135deg, #1d4ed8 0%, #1e3a8a 100%)',
    darkGrad: 'linear-gradient(135deg, #1e40af 0%, #172554 100%)',
    primary: '#2563eb',
    softBgLight: '#eff6ff',
    softBgDark: 'rgba(37, 99, 235, 0.16)',
  },
  {
    key: 'indigo',
    label: 'ស្វាយខៀវ',
    swatch: '#4338ca',
    swatchEnd: '#1d4ed8',
    lightGrad: 'linear-gradient(135deg, #4338ca 0%, #1d4ed8 100%)',
    darkGrad: 'linear-gradient(135deg, #312e81 0%, #1e3a8a 100%)',
    primary: '#4f46e5',
    softBgLight: '#eef2ff',
    softBgDark: 'rgba(99, 102, 241, 0.15)',
  },
  {
    key: 'violet',
    label: 'ស្វាយផ្កា',
    swatch: '#6d28d9',
    swatchEnd: '#9333ea',
    lightGrad: 'linear-gradient(135deg, #6d28d9 0%, #9333ea 100%)',
    darkGrad: 'linear-gradient(135deg, #4c1d95 0%, #581c87 100%)',
    primary: '#7c3aed',
    softBgLight: '#f5f3ff',
    softBgDark: 'rgba(139, 92, 246, 0.16)',
  },
  {
    key: 'rose',
    label: 'ក្រហមផ្កាឈូក',
    swatch: '#be123c',
    swatchEnd: '#c2410c',
    lightGrad: 'linear-gradient(135deg, #be123c 0%, #c2410c 100%)',
    darkGrad: 'linear-gradient(135deg, #881337 0%, #7c2d12 100%)',
    primary: '#e11d48',
    softBgLight: '#fff1f2',
    softBgDark: 'rgba(244, 63, 94, 0.14)',
  },
  {
    key: 'crimson',
    label: 'ក្រហមចាស់',
    swatch: '#991b1b',
    swatchEnd: '#dc2626',
    lightGrad: 'linear-gradient(135deg, #991b1b 0%, #dc2626 100%)',
    darkGrad: 'linear-gradient(135deg, #7f1d1d 0%, #991b1b 100%)',
    primary: '#dc2626',
    softBgLight: '#fef2f2',
    softBgDark: 'rgba(220, 38, 38, 0.15)',
  },
  {
    key: 'sunset',
    label: 'ទឹកក្រូចថ្ងៃលិច',
    swatch: '#ea580c',
    swatchEnd: '#d97706',
    lightGrad: 'linear-gradient(135deg, #ea580c 0%, #d97706 100%)',
    darkGrad: 'linear-gradient(135deg, #9a3412 0%, #92400e 100%)',
    primary: '#ea580c',
    softBgLight: '#fff7ed',
    softBgDark: 'rgba(234, 88, 12, 0.15)',
  },
  {
    key: 'amber',
    label: 'មាសទឹកឃ្មុំ',
    swatch: '#b45309',
    swatchEnd: '#ca8a04',
    lightGrad: 'linear-gradient(135deg, #b45309 0%, #ca8a04 100%)',
    darkGrad: 'linear-gradient(135deg, #78350f 0%, #854d0e 100%)',
    primary: '#d97706',
    softBgLight: '#fffbeb',
    softBgDark: 'rgba(217, 119, 6, 0.16)',
  },
  {
    key: 'emerald',
    label: 'បៃតងមរកត',
    swatch: '#047857',
    swatchEnd: '#0f766e',
    lightGrad: 'linear-gradient(135deg, #047857 0%, #0f766e 100%)',
    darkGrad: 'linear-gradient(135deg, #065f46 0%, #115e59 100%)',
    primary: '#059669',
    softBgLight: '#ecfdf5',
    softBgDark: 'rgba(16, 185, 129, 0.14)',
  },
  {
    key: 'forest',
    label: 'បៃតងព្រៃ',
    swatch: '#15803d',
    swatchEnd: '#166534',
    lightGrad: 'linear-gradient(135deg, #15803d 0%, #166534 100%)',
    darkGrad: 'linear-gradient(135deg, #14532d 0%, #052e16 100%)',
    primary: '#16a34a',
    softBgLight: '#f0fdf4',
    softBgDark: 'rgba(22, 163, 74, 0.15)',
  },
  {
    key: 'teal',
    label: 'ខៀវបៃតង',
    swatch: '#0f766e',
    swatchEnd: '#0891b2',
    lightGrad: 'linear-gradient(135deg, #0f766e 0%, #0891b2 100%)',
    darkGrad: 'linear-gradient(135deg, #115e59 0%, #155e75 100%)',
    primary: '#0d9488',
    softBgLight: '#f0fdfa',
    softBgDark: 'rgba(13, 148, 136, 0.15)',
  },
  {
    key: 'slate',
    label: 'ប្រផេះថ្លៃថ្នូរ',
    swatch: '#1e293b',
    swatchEnd: '#334155',
    lightGrad: 'linear-gradient(135deg, #1e293b 0%, #334155 100%)',
    darkGrad: 'linear-gradient(135deg, #0f172a 0%, #1e293b 100%)',
    primary: '#334155',
    softBgLight: '#f8fafc',
    softBgDark: 'rgba(100, 116, 139, 0.18)',
  },
];

export function sanitizeFontName(val: unknown, fallback: string): string {
  const cleaned = String(val || '')
    .replace(/["';{}<>\\]/g, '')
    .trim();
  return cleaned || fallback;
}

export function buildReportFontCss(fontName: string): string {
  const clean = sanitizeFontName(fontName, 'Kantumruy Pro');
  return `'${clean}', 'Kantumruy Pro', 'Noto Sans Khmer', 'Inter', sans-serif`;
}

export function sanitizeOptionalHexColor(val: unknown, fallback = ''): string {
  const str = String(val ?? '').trim();
  if (!str) return '';
  if (/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(str)) {
    return str.toLowerCase();
  }
  return fallback;
}

export function sanitizeHexColor(val: unknown, fallback: string): string {
  const valid = sanitizeOptionalHexColor(val, '');
  return valid || fallback;
}

export interface AttendanceReportSettings {
  period: AttendanceReportPeriod;
  statusScope: AbsenceStatusScope;
  minMissedDays: number;
  groupBy: AttendanceReportGroupBy;
  sortBy: AttendanceReportSortBy;
  boardColumns: AttendanceBoardColumns;
  includeDroppedStudents: boolean;
  showSummaryCards: boolean;
  showStudentId: boolean;
  showEnglishName: boolean;
  showGender: boolean;
  showClassName: boolean;
  showParentPhone: boolean;
  showAbsentDates: boolean;
  showPresentCount: boolean;
  showSchoolLogo: boolean;
  showFooterNote: boolean;
  customTitle: string;
  footerNote: string;
  boardTheme: 'light' | 'dark';
  accentTheme: AttendanceBoardAccent;
  customAccentStart: string;
  customAccentEnd: string;
  cardColorMode: AttendanceCardColorMode;
  boardSurface: AttendanceBoardSurface;
  typography: AttendanceReportTypography;
  exportQuality: ExportQualityScale;
}

export const ATTENDANCE_REPORT_SETTINGS_LS_KEY = 'bsis_attendance_report_settings_v1';

export const DEFAULT_ATTENDANCE_REPORT_SETTINGS: AttendanceReportSettings = {
  period: 'daily',
  statusScope: 'both',
  minMissedDays: 1,
  groupBy: 'class',
  sortBy: 'missedDesc',
  boardColumns: 'auto',
  includeDroppedStudents: false,
  showSummaryCards: true,
  showStudentId: false,
  showEnglishName: false,
  showGender: true,
  showClassName: true,
  showParentPhone: false,
  showAbsentDates: true,
  showPresentCount: false,
  showSchoolLogo: true,
  showFooterNote: true,
  customTitle: '',
  footerNote:
    'សូមមាតាបិតា ឬអាណាព្យាបាលជួយតាមដានវត្តមាន និងការសិក្សារបស់បុត្រធីតា។ សូមអរគុណ!',
  boardTheme: 'light',
  accentTheme: 'ocean',
  customAccentStart: '#0369a1',
  customAccentEnd: '#0f766e',
  cardColorMode: 'pastel-multi',
  boardSurface: 'white',
  typography: {
    h1: { ...DEFAULT_ATTENDANCE_TYPOGRAPHY.h1 },
    h2: { ...DEFAULT_ATTENDANCE_TYPOGRAPHY.h2 },
    h3: { ...DEFAULT_ATTENDANCE_TYPOGRAPHY.h3 },
    body: { ...DEFAULT_ATTENDANCE_TYPOGRAPHY.body },
  },
  exportQuality: 4,
};

function sanitizeTypographyLevel(
  raw: unknown,
  key: AttendanceTypographyKey
): AttendanceTypographyLevelStyle {
  const def = DEFAULT_ATTENDANCE_TYPOGRAPHY[key];
  const meta = REPORT_TYPOGRAPHY_LEVEL_META[key];
  if (!raw || typeof raw !== 'object') {
    return { ...def };
  }
  const obj = raw as Record<string, unknown>;
  const sizeNum = Number(obj.fontSizePx);
  const weightNum = Number(obj.fontWeight);
  const validWeights = [400, 500, 600, 700, 800];
  return {
    fontFamily: sanitizeFontName(obj.fontFamily, def.fontFamily),
    fontSizePx:
      Number.isFinite(sizeNum)
        ? Math.max(meta.minPx, Math.min(meta.maxPx, Math.round(sizeNum)))
        : def.fontSizePx,
    fontWeight: validWeights.includes(weightNum) ? weightNum : def.fontWeight,
    color: sanitizeOptionalHexColor(obj.color, ''),
  };
}

export function sanitizeAttendanceReportSettings(
  raw: unknown
): AttendanceReportSettings {
  if (!raw || typeof raw !== 'object') {
    return {
      ...DEFAULT_ATTENDANCE_REPORT_SETTINGS,
      typography: {
        h1: { ...DEFAULT_ATTENDANCE_TYPOGRAPHY.h1 },
        h2: { ...DEFAULT_ATTENDANCE_TYPOGRAPHY.h2 },
        h3: { ...DEFAULT_ATTENDANCE_TYPOGRAPHY.h3 },
        body: { ...DEFAULT_ATTENDANCE_TYPOGRAPHY.body },
      },
    };
  }
  const obj = raw as Record<string, unknown>;
  const validPeriods: AttendanceReportPeriod[] = ['daily', 'weekly', 'monthly', 'custom'];
  const validScopes: AbsenceStatusScope[] = ['both', 'absent', 'permission'];
  const validGroups: AttendanceReportGroupBy[] = ['class', 'teacher', 'flat'];
  const validSorts: AttendanceReportSortBy[] = ['missedDesc', 'absentDesc', 'nameAsc', 'classAsc'];
  const validAccents: AttendanceBoardAccent[] = [
    'ocean',
    'royal',
    'indigo',
    'violet',
    'rose',
    'crimson',
    'sunset',
    'amber',
    'emerald',
    'forest',
    'teal',
    'slate',
    'custom',
  ];
  const validCardModes: AttendanceCardColorMode[] = [
    'pastel-multi',
    'pastel-vibrant',
    'pastel-soft',
    'match-accent',
    'clean',
  ];
  const validSurfaces: AttendanceBoardSurface[] = ['white', 'cream', 'cool', 'mint', 'blush'];
  const validScales: ExportQualityScale[] = [2, 3, 4, 5];

  const minDaysNum = Number(obj.minMissedDays);
  const scaleNum = Number(obj.exportQuality) as ExportQualityScale;
  const rawCols = obj.boardColumns;
  const boardColumns: AttendanceBoardColumns =
    rawCols === 1 || rawCols === 2 || rawCols === 'auto'
      ? rawCols
      : DEFAULT_ATTENDANCE_REPORT_SETTINGS.boardColumns;
  const rawTypo =
    obj.typography && typeof obj.typography === 'object'
      ? (obj.typography as Record<string, unknown>)
      : {};

  return {
    period: validPeriods.includes(obj.period as AttendanceReportPeriod)
      ? (obj.period as AttendanceReportPeriod)
      : DEFAULT_ATTENDANCE_REPORT_SETTINGS.period,
    statusScope: validScopes.includes(obj.statusScope as AbsenceStatusScope)
      ? (obj.statusScope as AbsenceStatusScope)
      : DEFAULT_ATTENDANCE_REPORT_SETTINGS.statusScope,
    minMissedDays:
      Number.isFinite(minDaysNum) && minDaysNum >= 1 && minDaysNum <= 31
        ? Math.floor(minDaysNum)
        : DEFAULT_ATTENDANCE_REPORT_SETTINGS.minMissedDays,
    groupBy: validGroups.includes(obj.groupBy as AttendanceReportGroupBy)
      ? (obj.groupBy as AttendanceReportGroupBy)
      : DEFAULT_ATTENDANCE_REPORT_SETTINGS.groupBy,
    sortBy: validSorts.includes(obj.sortBy as AttendanceReportSortBy)
      ? (obj.sortBy as AttendanceReportSortBy)
      : DEFAULT_ATTENDANCE_REPORT_SETTINGS.sortBy,
    boardColumns,
    includeDroppedStudents:
      typeof obj.includeDroppedStudents === 'boolean'
        ? obj.includeDroppedStudents
        : DEFAULT_ATTENDANCE_REPORT_SETTINGS.includeDroppedStudents,
    showSummaryCards:
      typeof obj.showSummaryCards === 'boolean'
        ? obj.showSummaryCards
        : DEFAULT_ATTENDANCE_REPORT_SETTINGS.showSummaryCards,
    showStudentId:
      typeof obj.showStudentId === 'boolean'
        ? obj.showStudentId
        : DEFAULT_ATTENDANCE_REPORT_SETTINGS.showStudentId,
    showEnglishName:
      typeof obj.showEnglishName === 'boolean'
        ? obj.showEnglishName
        : DEFAULT_ATTENDANCE_REPORT_SETTINGS.showEnglishName,
    showGender:
      typeof obj.showGender === 'boolean'
        ? obj.showGender
        : DEFAULT_ATTENDANCE_REPORT_SETTINGS.showGender,
    showClassName:
      typeof obj.showClassName === 'boolean'
        ? obj.showClassName
        : DEFAULT_ATTENDANCE_REPORT_SETTINGS.showClassName,
    showParentPhone:
      typeof obj.showParentPhone === 'boolean'
        ? obj.showParentPhone
        : DEFAULT_ATTENDANCE_REPORT_SETTINGS.showParentPhone,
    showAbsentDates:
      typeof obj.showAbsentDates === 'boolean'
        ? obj.showAbsentDates
        : DEFAULT_ATTENDANCE_REPORT_SETTINGS.showAbsentDates,
    showPresentCount:
      typeof obj.showPresentCount === 'boolean'
        ? obj.showPresentCount
        : DEFAULT_ATTENDANCE_REPORT_SETTINGS.showPresentCount,
    showSchoolLogo:
      typeof obj.showSchoolLogo === 'boolean'
        ? obj.showSchoolLogo
        : DEFAULT_ATTENDANCE_REPORT_SETTINGS.showSchoolLogo,
    showFooterNote:
      typeof obj.showFooterNote === 'boolean'
        ? obj.showFooterNote
        : DEFAULT_ATTENDANCE_REPORT_SETTINGS.showFooterNote,
    customTitle:
      typeof obj.customTitle === 'string'
        ? obj.customTitle
        : DEFAULT_ATTENDANCE_REPORT_SETTINGS.customTitle,
    footerNote:
      typeof obj.footerNote === 'string'
        ? obj.footerNote
        : DEFAULT_ATTENDANCE_REPORT_SETTINGS.footerNote,
    boardTheme:
      obj.boardTheme === 'dark' || obj.boardTheme === 'light'
        ? obj.boardTheme
        : DEFAULT_ATTENDANCE_REPORT_SETTINGS.boardTheme,
    accentTheme: validAccents.includes(obj.accentTheme as AttendanceBoardAccent)
      ? (obj.accentTheme as AttendanceBoardAccent)
      : DEFAULT_ATTENDANCE_REPORT_SETTINGS.accentTheme,
    customAccentStart: sanitizeHexColor(
      obj.customAccentStart,
      DEFAULT_ATTENDANCE_REPORT_SETTINGS.customAccentStart
    ),
    customAccentEnd: sanitizeHexColor(
      obj.customAccentEnd,
      DEFAULT_ATTENDANCE_REPORT_SETTINGS.customAccentEnd
    ),
    cardColorMode: validCardModes.includes(obj.cardColorMode as AttendanceCardColorMode)
      ? (obj.cardColorMode as AttendanceCardColorMode)
      : DEFAULT_ATTENDANCE_REPORT_SETTINGS.cardColorMode,
    boardSurface: validSurfaces.includes(obj.boardSurface as AttendanceBoardSurface)
      ? (obj.boardSurface as AttendanceBoardSurface)
      : DEFAULT_ATTENDANCE_REPORT_SETTINGS.boardSurface,
    typography: {
      h1: sanitizeTypographyLevel(rawTypo.h1, 'h1'),
      h2: sanitizeTypographyLevel(rawTypo.h2, 'h2'),
      h3: sanitizeTypographyLevel(rawTypo.h3, 'h3'),
      body: sanitizeTypographyLevel(rawTypo.body, 'body'),
    },
    exportQuality: validScales.includes(scaleNum)
      ? scaleNum
      : DEFAULT_ATTENDANCE_REPORT_SETTINGS.exportQuality,
  };
}

export interface ReportDateEntry {
  ymd: string;
  year: number;
  month: number;
  day: number;
}

export interface ResolvedPeriodRange {
  startYmd: string;
  endYmd: string;
  dates: ReportDateEntry[];
  periodLabelKh: string;
  periodBadgeKh: string;
  defaultTitleKh: string;
  fileDateSlug: string;
}

/** Returns Monday..Sunday bounds for the week containing `anchorYmd`. */
export function getWeekBoundsYmd(anchorYmd: string): { startYmd: string; endYmd: string } {
  const dt = parseYmdLocal(anchorYmd);
  const dow = dt.getDay(); // 0 = Sun, 1 = Mon, ... 6 = Sat
  const diffToMonday = dow === 0 ? -6 : 1 - dow;
  const startYmd = shiftYmdDays(anchorYmd, diffToMonday);
  const endYmd = shiftYmdDays(startYmd, 6);
  return { startYmd, endYmd };
}

export function enumerateDateRange(startYmd: string, endYmd: string): ReportDateEntry[] {
  let s = parseYmdLocal(startYmd);
  let e = parseYmdLocal(endYmd);
  if (s.getTime() > e.getTime()) {
    const tmp = s;
    s = e;
    e = tmp;
  }
  const result: ReportDateEntry[] = [];
  const cursor = new Date(s.getFullYear(), s.getMonth(), s.getDate());
  let guard = 0;
  while (cursor.getTime() <= e.getTime() && guard < 370) {
    result.push({
      ymd: getLocalDateYmd(cursor),
      year: cursor.getFullYear(),
      month: cursor.getMonth() + 1,
      day: cursor.getDate(),
    });
    cursor.setDate(cursor.getDate() + 1);
    guard += 1;
  }
  return result;
}

export function resolveReportPeriodRange({
  period,
  selectedDate,
  selectedMonth,
  customStartDate,
  customEndDate,
}: {
  period: AttendanceReportPeriod;
  selectedDate: string;
  selectedMonth: string;
  customStartDate: string;
  customEndDate: string;
}): ResolvedPeriodRange {
  if (period === 'daily') {
    const dt = parseYmdLocal(selectedDate);
    const ymd = getLocalDateYmd(dt);
    return {
      startYmd: ymd,
      endYmd: ymd,
      dates: [
        {
          ymd,
          year: dt.getFullYear(),
          month: dt.getMonth() + 1,
          day: dt.getDate(),
        },
      ],
      periodLabelKh: formatKhmerFullDate(dt),
      periodBadgeKh: 'ប្រចាំថ្ងៃ',
      defaultTitleKh: 'របាយការណ៍សិស្សអវត្តមានប្រចាំថ្ងៃ',
      fileDateSlug: ymd,
    };
  }

  if (period === 'weekly') {
    const { startYmd, endYmd } = getWeekBoundsYmd(selectedDate);
    const dates = enumerateDateRange(startYmd, endYmd);
    return {
      startYmd,
      endYmd,
      dates,
      periodLabelKh: `${formatShortDateKh(startYmd)} – ${formatShortDateKh(endYmd)}`,
      periodBadgeKh: 'ប្រចាំសប្តាហ៍',
      defaultTitleKh: 'របាយការណ៍សិស្សអវត្តមានប្រចាំសប្តាហ៍',
      fileDateSlug: `${startYmd}_to_${endYmd}`,
    };
  }

  if (period === 'monthly') {
    const match = String(selectedMonth || '').match(/^(\d{4})-(\d{2})$/);
    const now = new Date();
    const year = match ? Number(match[1]) : now.getFullYear();
    const month = match ? Number(match[2]) : now.getMonth() + 1;
    const daysInMonth = new Date(year, month, 0).getDate();
    const ym = `${year}-${String(month).padStart(2, '0')}`;
    const startYmd = `${ym}-01`;
    const endYmd = `${ym}-${String(daysInMonth).padStart(2, '0')}`;
    const dates = enumerateDateRange(startYmd, endYmd);
    return {
      startYmd,
      endYmd,
      dates,
      periodLabelKh: formatYearMonthKh(ym),
      periodBadgeKh: 'ប្រចាំខែ',
      defaultTitleKh: 'របាយការណ៍សិស្សអវត្តមានប្រចាំខែ',
      fileDateSlug: ym,
    };
  }

  // Custom range
  const safeStart = customStartDate || selectedDate;
  const safeEnd = customEndDate || selectedDate;
  const dates = enumerateDateRange(safeStart, safeEnd);
  const actualStart = dates[0]?.ymd || safeStart;
  const actualEnd = dates[dates.length - 1]?.ymd || safeEnd;
  return {
    startYmd: actualStart,
    endYmd: actualEnd,
    dates,
    periodLabelKh:
      actualStart === actualEnd
        ? formatKhmerFullDate(parseYmdLocal(actualStart))
        : `${formatShortDateKh(actualStart)} – ${formatShortDateKh(actualEnd)}`,
    periodBadgeKh: 'តាមកាលបរិច្ឆេទកំណត់',
    defaultTitleKh: 'របាយការណ៍សិស្សអវត្តមាន',
    fileDateSlug: actualStart === actualEnd ? actualStart : `${actualStart}_to_${actualEnd}`,
  };
}

export interface AbsenceDateItem {
  ymd: string;
  shortLabel: string;
  status: 'absent' | 'permission';
}

export interface StudentAbsenceRow {
  rowKey: string;
  studentId: string;
  studentCode: string;
  fullName: string;
  englishName: string;
  gender: string;
  isFemale: boolean;
  phoneNum: string;
  parentNames: string;
  studentStatus: string;
  classId: string;
  className: string;
  classCode: string;
  classColor: string;
  shift: string;
  time: string;
  teacherId: string;
  teacherName: string;
  teacherSubject: string;
  teacherPhoto: string;
  absentCount: number;
  permissionCount: number;
  presentCount: number;
  totalMissedCount: number;
  missedDates: AbsenceDateItem[];
}

export interface ClassAbsenceChip {
  classId: string;
  className: string;
  classCode: string;
  teacherName: string;
  shift: string;
  absentRowsCount: number;
  absentInstances: number;
  permissionInstances: number;
  hasAttendanceRecorded: boolean;
}

export interface AttendanceReportSummary {
  totalRows: number;
  uniqueStudentsMissed: number;
  uniqueFemaleMissed: number;
  uniqueMaleMissed: number;
  totalAbsentInstances: number;
  totalPermissionInstances: number;
  totalMissedInstances: number;
  classesWithAbsenceCount: number;
  totalScopedClasses: number;
  recordedScopedClasses: number;
}

export interface AttendanceReportGroup {
  groupKey: string;
  title: string;
  subtitle: string;
  accentColor: string;
  teacher?: { fullName: string; photo?: string; subject?: string };
  rows: StudentAbsenceRow[];
  absentInstances: number;
  permissionInstances: number;
}

export interface BuiltAttendanceReport {
  rows: StudentAbsenceRow[];
  groups: AttendanceReportGroup[];
  classChips: ClassAbsenceChip[];
  summary: AttendanceReportSummary;
}

interface RawRecordLike {
  id?: string;
  [key: string]: unknown;
}

function formatDayShortNoYear(ymd: string): string {
  const parts = formatShortDateKh(ymd).split(' ');
  return parts.length >= 2 ? `${parts[0]} ${parts[1]}` : ymd;
}

export function buildStudentAbsenceReport({
  classes,
  students,
  teachers,
  attendanceDocs,
  dateRange,
  settings,
  selectedTeacherIds,
  selectedClassIds,
  selectedShift,
  quickClassId,
  studentSearchQuery,
}: {
  classes: RawRecordLike[];
  students: RawRecordLike[];
  teachers: RawRecordLike[];
  attendanceDocs: RawRecordLike[];
  dateRange: ResolvedPeriodRange;
  settings: AttendanceReportSettings;
  selectedTeacherIds: string[];
  selectedClassIds: string[];
  selectedShift: string;
  quickClassId: string;
  studentSearchQuery: string;
}): BuiltAttendanceReport {
  const studentMap = new Map<string, RawRecordLike>();
  students.forEach((s) => {
    const sid = String(s?.id || '').trim();
    if (sid) studentMap.set(sid, s);
  });

  const teacherById = new Map<string, RawRecordLike>();
  const teacherByLinkedUid = new Map<string, RawRecordLike>();
  const teacherByName = new Map<string, RawRecordLike>();
  teachers.forEach((t) => {
    const id = String(t?.id || '').trim();
    const uid = String(t?.linkedUserId || '').trim();
    const name = String(t?.fullName || '').trim().toLowerCase();
    if (id) teacherById.set(id, t);
    if (uid) teacherByLinkedUid.set(uid, t);
    if (name) teacherByName.set(name, t);
  });

  const resolveTeacherForClass = (cls: RawRecordLike): RawRecordLike | null => {
    const cidTeacherId = String(cls?.teacherId || '').trim();
    const cidTeacherName = String(cls?.teacherName || '').trim().toLowerCase();
    if (cidTeacherId && teacherById.has(cidTeacherId)) return teacherById.get(cidTeacherId)!;
    if (cidTeacherId && teacherByLinkedUid.has(cidTeacherId)) {
      return teacherByLinkedUid.get(cidTeacherId)!;
    }
    if (cidTeacherName && teacherByName.has(cidTeacherName)) {
      return teacherByName.get(cidTeacherName)!;
    }
    return null;
  };

  // Index attendance docs by `${classId}_${year}_${month}`
  const attDocMap = new Map<string, Record<string, Record<string, string>>>();
  attendanceDocs.forEach((doc) => {
    const rawId = String(doc?.id || '');
    const idParts = rawId.split('_');
    const cid = String(doc?.classId || (idParts.length >= 3 ? idParts[0] : '')).trim();
    const year = Number(doc?.year || (idParts.length >= 3 ? idParts[1] : 0));
    const month = Number(doc?.month || (idParts.length >= 3 ? idParts[2] : 0));
    if (!cid || !year || !month) return;
    const records = doc?.records;
    if (records && typeof records === 'object') {
      attDocMap.set(`${cid}_${year}_${month}`, records as Record<string, Record<string, string>>);
    }
  });

  const teacherFilterSet = new Set(selectedTeacherIds);
  const classFilterSet = new Set(selectedClassIds);
  const q = studentSearchQuery.trim().toLowerCase();

  // Filter classes by Teacher / Class / Shift (before quickClassId so classChips remain visible)
  const scopedClasses = classes.filter((cls) => {
    const cid = String(cls?.id || '').trim();
    if (!cid) return false;
    if (String(cls?.status || '') === 'បានបញ្ចប់') return false;

    if (classFilterSet.size > 0 && !classFilterSet.has(cid)) return false;

    if (selectedShift && selectedShift !== 'all') {
      const clsShift = String(cls?.shift || '').trim();
      if (clsShift !== selectedShift) return false;
    }

    if (teacherFilterSet.size > 0) {
      const matchedT = resolveTeacherForClass(cls);
      const clsTid = String(cls?.teacherId || '').trim();
      const matchedId = String(matchedT?.id || '').trim();
      if (!teacherFilterSet.has(matchedId) && !teacherFilterSet.has(clsTid)) {
        return false;
      }
    }

    return true;
  });

  // Track unique year-month pairs needed in this date range
  const monthKeys = Array.from(
    new Set(dateRange.dates.map((d) => `${d.year}_${d.month}`))
  );

  const allRowsBeforeQuickClass: StudentAbsenceRow[] = [];
  const classChipsMap = new Map<string, ClassAbsenceChip>();
  let recordedScopedClasses = 0;

  scopedClasses.forEach((cls) => {
    const cid = String(cls.id || '');
    const clsName = String(cls.className || cls.classCode || 'ថ្នាក់រៀន');
    const clsCode = String(cls.classCode || '');
    const clsColor = String(cls.color || 'blue');
    const clsShift = String(cls.shift || '');
    const clsTime = String(cls.time || '');
    const matchedTeacher = resolveTeacherForClass(cls);
    const teacherId = String(matchedTeacher?.id || cls.teacherId || '');
    const teacherName = String(matchedTeacher?.fullName || cls.teacherName || 'មិនទាន់កំណត់');
    const teacherSubject = String(matchedTeacher?.subject || '');
    const teacherPhoto = String(matchedTeacher?.photo || '');

    // Gather docs for this class across all months in the period
    const docsForClass = new Map<string, Record<string, Record<string, string>>>();
    monthKeys.forEach((ymKey) => {
      const rec = attDocMap.get(`${cid}_${ymKey}`);
      if (rec) docsForClass.set(ymKey, rec);
    });

    // Resolve enrolled students for this class
    const memberIds = getClassMemberIds(cls);
    const classStudents: RawRecordLike[] = [];
    const seenStudentIds = new Set<string>();

    const pushStudentIfEligible = (st: RawRecordLike) => {
      const sid = String(st?.id || '').trim();
      if (!sid || seenStudentIds.has(sid)) return;
      const status = String(st?.status || '');
      if (!settings.includeDroppedStudents && (isStudentDropped(status) || isStudentSuspended(status))) {
        return;
      }
      seenStudentIds.add(sid);
      classStudents.push(st);
    };

    if (memberIds.length > 0) {
      memberIds.forEach((sid) => {
        const st = studentMap.get(sid);
        if (st) pushStudentIfEligible(st);
      });
    } else if (clsName) {
      students.forEach((st) => {
        if (String(st?.className || '') === clsName || (clsCode && String(st?.className || '') === clsCode)) {
          pushStudentIfEligible(st);
        }
      });
    }

    let classHasAnyRecordInPeriod = false;
    let chipRowsCount = 0;
    let chipAbsentInst = 0;
    let chipPermInst = 0;

    classStudents.forEach((st) => {
      const sid = String(st.id || '');
      let absentCount = 0;
      let permissionCount = 0;
      let presentCount = 0;
      const missedDates: AbsenceDateItem[] = [];

      dateRange.dates.forEach((d) => {
        const docRecs = docsForClass.get(`${d.year}_${d.month}`);
        if (!docRecs) return;
        const stuRec = docRecs[sid];
        if (!stuRec || typeof stuRec !== 'object') return;
        const val = stuRec[String(d.day)] ?? (stuRec as Record<number, string>)[d.day] ?? '';
        if (!val) return;

        classHasAnyRecordInPeriod = true;

        if (val === 'present') {
          presentCount += 1;
        } else if (val === 'absent') {
          absentCount += 1;
          if (settings.statusScope === 'both' || settings.statusScope === 'absent') {
            missedDates.push({
              ymd: d.ymd,
              shortLabel: formatDayShortNoYear(d.ymd),
              status: 'absent',
            });
          }
        } else if (val === 'permission') {
          permissionCount += 1;
          if (settings.statusScope === 'both' || settings.statusScope === 'permission') {
            missedDates.push({
              ymd: d.ymd,
              shortLabel: formatDayShortNoYear(d.ymd),
              status: 'permission',
            });
          }
        }
      });

      const relevantMissedCount =
        settings.statusScope === 'absent'
          ? absentCount
          : settings.statusScope === 'permission'
            ? permissionCount
            : absentCount + permissionCount;

      const minThreshold = dateRange.dates.length === 1 ? 1 : Math.max(1, settings.minMissedDays);
      if (relevantMissedCount < minThreshold) return;

      const fullName = String(st.fullName || st.name || 'សិស្ស');
      const englishName = String(st.englishName || '');
      const studentCode = String(st.studentId || '');
      const gender = String(st.gender || '');
      const phoneNum = String(st.phoneNum || st.phone || '').trim();
      const father = String(st.father || '').trim();
      const mother = String(st.mother || '').trim();
      const parentNames = [father, mother].filter(Boolean).join(' / ');

      if (q) {
        const haystack = `${fullName} ${englishName} ${studentCode} ${clsName} ${clsCode} ${teacherName} ${phoneNum}`.toLowerCase();
        if (!haystack.includes(q)) return;
      }

      const row: StudentAbsenceRow = {
        rowKey: `${cid}__${sid}`,
        studentId: sid,
        studentCode,
        fullName,
        englishName,
        gender,
        isFemale: isFemaleGender(gender),
        phoneNum,
        parentNames,
        studentStatus: String(st.status || ''),
        classId: cid,
        className: clsName,
        classCode: clsCode,
        classColor: clsColor,
        shift: String(st.shift || clsShift || ''),
        time: clsTime,
        teacherId,
        teacherName,
        teacherSubject,
        teacherPhoto,
        absentCount,
        permissionCount,
        presentCount,
        totalMissedCount: relevantMissedCount,
        missedDates,
      };

      allRowsBeforeQuickClass.push(row);
      chipRowsCount += 1;
      chipAbsentInst += settings.statusScope === 'permission' ? 0 : absentCount;
      chipPermInst += settings.statusScope === 'absent' ? 0 : permissionCount;
    });

    if (classHasAnyRecordInPeriod) recordedScopedClasses += 1;

    classChipsMap.set(cid, {
      classId: cid,
      className: clsName,
      classCode: clsCode,
      teacherName,
      shift: clsShift,
      absentRowsCount: chipRowsCount,
      absentInstances: chipAbsentInst,
      permissionInstances: chipPermInst,
      hasAttendanceRecorded: classHasAnyRecordInPeriod,
    });
  });

  // Apply quick single-class chip filter (if active)
  const filteredRows = quickClassId
    ? allRowsBeforeQuickClass.filter((r) => r.classId === quickClassId)
    : allRowsBeforeQuickClass;

  // Sort rows
  const sortedRows = [...filteredRows].sort((a, b) => {
    if (settings.sortBy === 'missedDesc') {
      if (b.totalMissedCount !== a.totalMissedCount) return b.totalMissedCount - a.totalMissedCount;
      if (b.absentCount !== a.absentCount) return b.absentCount - a.absentCount;
      return a.fullName.localeCompare(b.fullName, 'km');
    }
    if (settings.sortBy === 'absentDesc') {
      if (b.absentCount !== a.absentCount) return b.absentCount - a.absentCount;
      if (b.permissionCount !== a.permissionCount) return b.permissionCount - a.permissionCount;
      return a.fullName.localeCompare(b.fullName, 'km');
    }
    if (settings.sortBy === 'classAsc') {
      const cmpCls = a.className.localeCompare(b.className, 'km', { numeric: true });
      if (cmpCls !== 0) return cmpCls;
      return a.fullName.localeCompare(b.fullName, 'km');
    }
    return a.fullName.localeCompare(b.fullName, 'km');
  });

  // Build grouped structure
  const groups: AttendanceReportGroup[] = [];
  if (settings.groupBy === 'flat') {
    if (sortedRows.length > 0) {
      let absSum = 0;
      let permSum = 0;
      sortedRows.forEach((r) => {
        absSum += settings.statusScope === 'permission' ? 0 : r.absentCount;
        permSum += settings.statusScope === 'absent' ? 0 : r.permissionCount;
      });
      groups.push({
        groupKey: 'all',
        title: 'បញ្ជីសិស្សអវត្តមានរួម',
        subtitle: `${sortedRows.length} នាក់`,
        accentColor: '#2563eb',
        rows: sortedRows,
        absentInstances: absSum,
        permissionInstances: permSum,
      });
    }
  } else if (settings.groupBy === 'class') {
    const map = new Map<string, AttendanceReportGroup>();
    sortedRows.forEach((r) => {
      let grp = map.get(r.classId);
      if (!grp) {
        const subParts = [
          r.classCode ? `កូដ ${r.classCode}` : '',
          r.shift,
          r.time,
          r.teacherName ? `គ្រូ៖ ${r.teacherName}` : '',
        ].filter(Boolean);
        grp = {
          groupKey: r.classId,
          title: r.className,
          subtitle: subParts.join(' • '),
          accentColor: r.classColor,
          rows: [],
          absentInstances: 0,
          permissionInstances: 0,
        };
        map.set(r.classId, grp);
      }
      grp.rows.push(r);
      grp.absentInstances += settings.statusScope === 'permission' ? 0 : r.absentCount;
      grp.permissionInstances += settings.statusScope === 'absent' ? 0 : r.permissionCount;
    });
    groups.push(
      ...Array.from(map.values()).sort((a, b) =>
        a.title.localeCompare(b.title, 'km', { numeric: true })
      )
    );
  } else {
    // groupBy === 'teacher'
    const map = new Map<string, AttendanceReportGroup>();
    sortedRows.forEach((r) => {
      const key = r.teacherId || r.teacherName || 'unassigned';
      let grp = map.get(key);
      if (!grp) {
        grp = {
          groupKey: key,
          title: r.teacherName,
          subtitle: r.teacherSubject || 'គ្រូបង្រៀន',
          accentColor: '#0d9488',
          teacher: {
            fullName: r.teacherName,
            photo: r.teacherPhoto,
            subject: r.teacherSubject,
          },
          rows: [],
          absentInstances: 0,
          permissionInstances: 0,
        };
        map.set(key, grp);
      }
      grp.rows.push(r);
      grp.absentInstances += settings.statusScope === 'permission' ? 0 : r.absentCount;
      grp.permissionInstances += settings.statusScope === 'absent' ? 0 : r.permissionCount;
    });
    groups.push(
      ...Array.from(map.values()).sort((a, b) =>
        a.title.localeCompare(b.title, 'km', { numeric: true })
      )
    );
  }

  // Compute summary
  const uniqueStudentMap = new Map<string, boolean>();
  const classesWithAbsence = new Set<string>();
  let totalAbsentInstances = 0;
  let totalPermissionInstances = 0;

  sortedRows.forEach((r) => {
    uniqueStudentMap.set(r.studentId, r.isFemale);
    classesWithAbsence.add(r.classId);
    totalAbsentInstances += settings.statusScope === 'permission' ? 0 : r.absentCount;
    totalPermissionInstances += settings.statusScope === 'absent' ? 0 : r.permissionCount;
  });

  let uniqueFemaleMissed = 0;
  let uniqueMaleMissed = 0;
  uniqueStudentMap.forEach((isFemale) => {
    if (isFemale) uniqueFemaleMissed += 1;
    else uniqueMaleMissed += 1;
  });

  const classChips = Array.from(classChipsMap.values()).sort((a, b) => {
    if (b.absentRowsCount !== a.absentRowsCount) return b.absentRowsCount - a.absentRowsCount;
    return a.className.localeCompare(b.className, 'km', { numeric: true });
  });

  return {
    rows: sortedRows,
    groups,
    classChips,
    summary: {
      totalRows: sortedRows.length,
      uniqueStudentsMissed: uniqueStudentMap.size,
      uniqueFemaleMissed,
      uniqueMaleMissed,
      totalAbsentInstances,
      totalPermissionInstances,
      totalMissedInstances: totalAbsentInstances + totalPermissionInstances,
      classesWithAbsenceCount: classesWithAbsence.size,
      totalScopedClasses: quickClassId ? 1 : scopedClasses.length,
      recordedScopedClasses: quickClassId
        ? classChipsMap.get(quickClassId)?.hasAttendanceRecorded
          ? 1
          : 0
        : recordedScopedClasses,
    },
  };
}

/** Formats a clean, emoji-free Khmer text summary ready to copy & paste to parent Telegram groups. */
export function formatAbsenceTelegramSummary({
  schoolName,
  reportTitle,
  dateRange,
  report,
  settings,
  scopeSubtitle,
}: {
  schoolName: string;
  reportTitle: string;
  dateRange: ResolvedPeriodRange;
  report: BuiltAttendanceReport;
  settings: AttendanceReportSettings;
  scopeSubtitle?: string;
}): string {
  const isDaily = dateRange.dates.length === 1;
  const lines: string[] = [];
  lines.push(`${schoolName}`);
  lines.push(`${reportTitle} (${dateRange.periodLabelKh})`);
  if (scopeSubtitle) {
    lines.push(scopeSubtitle);
  }
  lines.push('--------------------------------');

  if (report.rows.length === 0) {
    lines.push('សិស្សទាំងអស់មករៀនពេញលេញ (មិនមានសិស្សអវត្តមានទេ)។');
  } else {
    lines.push(
      `សរុបសិស្សអវត្តមាន៖ ${report.summary.uniqueStudentsMissed} នាក់ (ឥតច្បាប់ ${report.summary.totalAbsentInstances} • មានច្បាប់ ${report.summary.totalPermissionInstances})`
    );
    lines.push('');
    report.groups.forEach((grp) => {
      if (settings.groupBy !== 'flat') {
        lines.push(`[${grp.title}]${grp.subtitle ? ` — ${grp.subtitle}` : ''}`);
      }
      grp.rows.forEach((row, idx) => {
        const statusPart = isDaily
          ? row.absentCount > 0
            ? 'អវត្តមាន (ឥតច្បាប់)'
            : 'មានច្បាប់'
          : [
              row.absentCount > 0 && settings.statusScope !== 'permission'
                ? `ឥតច្បាប់ ${row.absentCount} ថ្ងៃ`
                : '',
              row.permissionCount > 0 && settings.statusScope !== 'absent'
                ? `ច្បាប់ ${row.permissionCount} ថ្ងៃ`
                : '',
            ]
              .filter(Boolean)
              .join(', ');

        const metaParts = [
          settings.showClassName && settings.groupBy !== 'class' ? row.className : '',
          settings.showGender && row.gender ? row.gender : '',
          settings.showParentPhone && row.phoneNum ? `Tel: ${row.phoneNum}` : '',
        ].filter(Boolean);

        const datesPart =
          !isDaily && settings.showAbsentDates && row.missedDates.length > 0
            ? ` [${row.missedDates
                .map((d) => `${d.shortLabel}${d.status === 'permission' ? '(ច្បាប់)' : ''}`)
                .join(', ')}]`
            : '';

        lines.push(
          `${idx + 1}. ${row.fullName}${metaParts.length > 0 ? ` (${metaParts.join(' • ')})` : ''} — ${statusPart}${datesPart}`
        );
      });
      lines.push('');
    });
  }

  if (settings.showFooterNote && settings.footerNote.trim()) {
    lines.push(settings.footerNote.trim());
  }

  return lines.join('\n').trim();
}

export function getDefaultAttendanceMonth(): string {
  return getCurrentYearMonth();
}

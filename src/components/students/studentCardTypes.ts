export type StudentCardPrintMode = 'preprint_overlay' | 'modern_duplex';

export type PreprintPaperMode = 'a4_top_center' | 'exact_card_size';

export type ModernCardDesignId =
  | 'royal-wave'
  | 'emerald-tech'
  | 'midnight-gold'
  | 'sunset-coral'
  | 'minimal-sky';

export type DuplexSheetLayout =
  | 'a4_foldable_pair'
  | 'a4_cut_separated'
  | 'single_card_pages';

export interface StudentCardData {
  id: string;
  studentId?: string | null;
  fullName?: string | null;
  englishName?: string | null;
  gender?: string | null;
  shift?: string | null;
  className?: string | null;
  level?: string | null;
  status?: string | null;
  photo?: string | null;
}

export interface StudentCardCalibrationConfig {
  cardWidthMm: number;
  cardHeightMm: number;
  preprintTopMarginMm: number;
  offsetXMm: number;
  offsetYMm: number;
  idTopMm: number;
  photoLeftMm: number;
  photoTopMm: number;
  photoWidthMm: number;
  photoHeightMm: number;
  nameTopMm: number;
  engNameTopMm: number;
  infoTopMm: number;
  infoLeftMm: number;
  infoRowGapMm: number;
  fontScale: number;
  defaultPhotoPosY: number;
}

export interface StudentCardTypographyConfig {
  khNameFont: string;
  enFont: string;
  infoFont: string;
  khNameFontPt: number;
  enNameFontPt: number;
  idFontPt: number;
  infoFontPt: number;
  nameLetterSpacingPx: number;
  enLetterSpacingPx: number;
  nameToEngGapMm: number;
  engToInfoGapMm: number;
  infoRowGapMm: number;
  backLineHeight: number;
}

export interface CardFontChoice {
  label: string;
  value: string;
}

export type CardBoxKey =
  | 'id'
  | 'photo'
  | 'khName'
  | 'enName'
  | 'infoLabels'
  | 'infoValues'
  | 'classBadge'
  | 'backCurriculum';

export interface CardBoxTransform {
  dxMm: number;
  dyMm: number;
  widthMm?: number;
  heightMm?: number;
  fontFamily?: string;
  fontSizePt?: number;
  fontWeight?: number;
  color?: string;
  letterSpacingPx?: number;
  textAlign?: 'left' | 'center' | 'right';
}

export type CardBoxesLayoutMap = Record<CardBoxKey, CardBoxTransform>;

export const CARD_BOX_KEYS: CardBoxKey[] = [
  'id',
  'photo',
  'khName',
  'enName',
  'infoLabels',
  'infoValues',
  'classBadge',
  'backCurriculum',
];

export const CARD_BOX_META: Record<
  CardBoxKey,
  { labelKh: string; supportsFont: boolean; supportsResize: boolean }
> = {
  id: { labelKh: 'អត្តលេខ ID', supportsFont: true, supportsResize: false },
  photo: { labelKh: 'ប្រអប់រូបថត', supportsFont: false, supportsResize: true },
  khName: { labelKh: 'ឈ្មោះខ្មែរ', supportsFont: true, supportsResize: false },
  enName: { labelKh: 'ឈ្មោះឡាតាំង', supportsFont: true, supportsResize: false },
  infoLabels: { labelKh: 'ចំណងជើងព័ត៌មាន', supportsFont: true, supportsResize: false },
  infoValues: { labelKh: 'ទិន្នន័យសិស្ស', supportsFont: true, supportsResize: false },
  classBadge: { labelKh: 'ថ្នាក់រៀន', supportsFont: true, supportsResize: false },
  backCurriculum: { labelKh: 'កម្មវិធីសិក្សា (ក្រោយ)', supportsFont: true, supportsResize: false },
};

export interface StudentCardPreset {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  mode: StudentCardPrintMode;
  preprintPaperMode: PreprintPaperMode;
  designId: ModernCardDesignId;
  duplexLayout: DuplexSheetLayout;
  expiryDate: string;
  calibration: StudentCardCalibrationConfig;
  typography: StudentCardTypographyConfig;
  boxesLayout: CardBoxesLayoutMap;
  backContent: StudentCardBackContent;
  showCutGuides: boolean;
  showClassOnModern: boolean;
}

export interface StudentCardBackContent {
  schoolNameKh: string;
  schoolNameEn: string;
  frontAddress: string;
  frontPhones: string;
  curriculumTitle: string;
  curriculumLines: string[];
  email: string;
  website: string;
  telegram: string;
  facebook: string;
  qrImageUrl: string;
  showPartnerLogos: boolean;
}

export interface ModernCardDesignMeta {
  id: ModernCardDesignId;
  nameKh: string;
  nameEn: string;
  taglineKh: string;
  swatchGradient: string;
  accentHex: string;
  primaryHex: string;
  secondaryHex: string;
  surfaceBg: string;
  isDarkFrontHeader: boolean;
  isDarkBack: boolean;
}

export type PrintSheetDescriptor<T> =
  | {
      kind: 'preprint_single';
      key: string;
      student: T;
      label: string;
    }
  | {
      kind: 'a4_duplex_pairs';
      key: string;
      students: T[];
      label: string;
    }
  | {
      kind: 'single_front';
      key: string;
      student: T;
      label: string;
    }
  | {
      kind: 'single_back';
      key: string;
      student: T;
      label: string;
    };

/**
 * Default millimeter coordinates measured directly from the 745x1024 pre-printed
 * front card template scaled to 56mm (W) x 87mm (H).
 */
export const DEFAULT_CARD_CALIBRATION: StudentCardCalibrationConfig = {
  cardWidthMm: 56,
  cardHeightMm: 87,
  preprintTopMarginMm: 0,
  offsetXMm: 0,
  offsetYMm: 0,
  idTopMm: 18.2,
  photoLeftMm: 20.0,
  photoTopMm: 22.35,
  photoWidthMm: 14.6,
  photoHeightMm: 20.65,
  nameTopMm: 47.1,
  engNameTopMm: 54.2,
  infoTopMm: 59.2,
  infoLeftMm: 3.4,
  infoRowGapMm: 4.4,
  fontScale: 1.0,
  defaultPhotoPosY: 20,
};

export const DEFAULT_CARD_TYPOGRAPHY: StudentCardTypographyConfig = {
  khNameFont: "'Niradei', sans-serif",
  enFont: "'Niradei', sans-serif",
  infoFont: "'Niradei Medium', 'Niradei', sans-serif",
  khNameFontPt: 13.4,
  enNameFontPt: 8.2,
  idFontPt: 7.4,
  infoFontPt: 6.4,
  nameLetterSpacingPx: 0,
  enLetterSpacingPx: 0.2,
  nameToEngGapMm: 7.1,
  engToInfoGapMm: 5.0,
  infoRowGapMm: 4.4,
  backLineHeight: 1.34,
};

export const DEFAULT_CARD_BOXES_LAYOUT: CardBoxesLayoutMap = {
  id: { dxMm: 0, dyMm: 0 },
  photo: { dxMm: 0, dyMm: 0 },
  khName: { dxMm: 0, dyMm: 0 },
  enName: { dxMm: 0, dyMm: 0 },
  infoLabels: { dxMm: 0, dyMm: 0 },
  infoValues: { dxMm: 0, dyMm: 0 },
  classBadge: { dxMm: 0, dyMm: 0 },
  backCurriculum: { dxMm: 0, dyMm: 0 },
};

export const CARD_KHMER_FONT_CHOICES: CardFontChoice[] = [
  { label: 'Niradei (Auto Medium + Black) ★ ណែនាំ', value: "'Niradei', sans-serif" },
  { label: 'Niradei Medium (ស្អាតច្បាស់)', value: "'Niradei Medium', 'Niradei', sans-serif" },
  { label: 'Niradei Black (ដិតធំ)', value: "'Niradei Black', 'Niradei', sans-serif" },
  { label: 'Kantumruy Pro (កន្ទ្រុមរុយ Pro)', value: "'Kantumruy Pro', sans-serif" },
  { label: 'Battambang (បាត់ដំបង)', value: "'Battambang', 'Khmer OS Battambang', serif" },
  { label: 'Noto Sans Khmer (ណូតូ Sans)', value: "'Noto Sans Khmer', sans-serif" },
  { label: 'Moul (អក្សរមូល)', value: "'Moul', 'Khmer OS Muol Light', serif" },
  { label: 'Siemreap (សៀមរាប)', value: "'Siemreap', 'Khmer OS Siemreap', serif" },
  { label: 'Nokora (នគរា)', value: "'Nokora', sans-serif" },
  { label: 'Suwannaphum (សុវណ្ណភូមិ)', value: "'Suwannaphum', serif" },
  { label: 'Koulen (គូលែន)', value: "'Koulen', 'Khmer OS Muol', sans-serif" },
  { label: 'Dangrek (ដងរែក)', value: "'Dangrek', sans-serif" },
  { label: 'Koh Santepheap (កោះសន្តិភាព)', value: "'Koh Santepheap', serif" },
  { label: 'Hanuman (ហនុមាន)', value: "'Hanuman', serif" },
  { label: 'Bayon (បាយ័ន)', value: "'Bayon', sans-serif" },
  { label: 'Konkhmer Sleokchher (កូនខ្មែរស្លឹកឈើ)', value: "'Konkhmer Sleokchher', sans-serif" },
  { label: 'Khmer OS Muol Light (PC)', value: "'Khmer OS Muol Light', 'Moul', serif" },
  { label: 'Khmer OS Battambang (PC)', value: "'Khmer OS Battambang', 'Battambang', serif" },
  { label: 'Khmer OS Siemreap (PC)', value: "'Khmer OS Siemreap', 'Siemreap', serif" },
  { label: 'Khmer OS System (PC)', value: "'Khmer OS System', sans-serif" },
];

export const CARD_ENGLISH_FONT_CHOICES: CardFontChoice[] = [
  { label: 'Niradei (Auto Medium + Black) ★ ណែនាំ', value: "'Niradei', sans-serif" },
  { label: 'Niradei Medium (ស្អាតច្បាស់)', value: "'Niradei Medium', 'Niradei', sans-serif" },
  { label: 'Niradei Black (ដិតធំ)', value: "'Niradei Black', 'Niradei', sans-serif" },
  { label: 'Inter (Modern)', value: "'Inter', sans-serif" },
  { label: 'Roboto', value: "'Roboto', sans-serif" },
  { label: 'Open Sans', value: "'Open Sans', sans-serif" },
  { label: 'Playfair Display (Elegant)', value: "'Playfair Display', Georgia, serif" },
  { label: 'Cinzel (Classic)', value: "'Cinzel', Georgia, serif" },
  { label: 'Georgia (PC)', value: "'Georgia', 'Times New Roman', serif" },
  { label: 'Arial (PC)', value: "'Arial', Helvetica, sans-serif" },
  { label: 'Times New Roman (PC)', value: "'Times New Roman', Georgia, serif" },
  { label: 'Calibri (PC)', value: "'Calibri', sans-serif" },
  { label: 'Segoe UI (PC)', value: "'Segoe UI', sans-serif" },
];

export const DEFAULT_CARD_BACK_CONTENT: StudentCardBackContent = {
  schoolNameKh: 'សាលាអន្តរជាតិ ប្រេនស្តម',
  schoolNameEn: 'BRAINSTORM INTERNATIONAL SCHOOL',
  frontAddress: 'ផ្លូវជាតិលេខ២១ ស្ពានលេខ៧០ ភូមិកំពង់ថ្កុល សង្កាត់សំពៅពូន',
  frontPhones: '077 30 85 40 / 011 59 59 71',
  curriculumTitle: 'កម្មវិធីសិក្សា៖',
  curriculumLines: [
    'ថ្នាក់ភាសាអង់គ្លេសពេញម៉ោង និងក្រៅម៉ោងគ្រប់កម្រិត',
    'កម្មវិធីសិក្សាទំនើប ផ្តោតលើការបញ្ចេញសម្លេង',
    'ការសន្ទនា ធ្វើបទបង្ហាញ Project-based Learning',
    '+មានថ្នាក់ជំនាញកុំព្យូទ័រ រដ្ឋបាលកុំព្យូទ័រ Ms Office',
    'Word Excel PowerPoint កាត់តរូបភាព Photoshop',
    'បង្រៀនដោយគ្រូមានគរុកោសល្យ ក្របខណ្ឌរដ្ឋ',
    'កម្រិតឧត្តម ឯកទេសភាសាអង់គ្លេស បទពិសោធន៍បង្រៀនច្រើនឆ្នាំ',
  ],
  email: 'bsisacademy@gmail.com',
  website: 'bio.link/bsis',
  telegram: 'VATHANAK09',
  facebook: 'SOMRITH VATHANAK',
  qrImageUrl: '/images/student-card-qr.png',
  showPartnerLogos: true,
};

export const MODERN_CARD_DESIGNS: ModernCardDesignMeta[] = [
  {
    id: 'royal-wave',
    nameKh: 'ខៀវរាជ & មាស',
    nameEn: 'Royal Navy Wave',
    taglineKh: 'ផ្លូវការ ថ្លៃថ្នូរ និងរលកទំនើប',
    swatchGradient: 'linear-gradient(135deg, #1e3a8a 0%, #2563eb 60%, #f59e0b 100%)',
    accentHex: '#d97706',
    primaryHex: '#1e3a8a',
    secondaryHex: '#2563eb',
    surfaceBg: '#ffffff',
    isDarkFrontHeader: true,
    isDarkBack: false,
  },
  {
    id: 'emerald-tech',
    nameKh: 'បៃតងមរកតទំនើប',
    nameEn: 'Emerald Tech',
    taglineKh: 'ស្រស់ថ្លា ធរណីមាត្របៃតង-ខ្ទិះ',
    swatchGradient: 'linear-gradient(135deg, #064e3b 0%, #0d9488 65%, #34d399 100%)',
    accentHex: '#0d9488',
    primaryHex: '#064e3b',
    secondaryHex: '#0f766e',
    surfaceBg: '#f8fffc',
    isDarkFrontHeader: true,
    isDarkBack: false,
  },
  {
    id: 'midnight-gold',
    nameKh: 'ខ្មៅ-មាស ប្រណីត',
    nameEn: 'Midnight Luxury',
    taglineKh: 'ប្រណីតភាពពណ៌ខ្មៅរលោង និងមាស',
    swatchGradient: 'linear-gradient(135deg, #0f172a 0%, #1e293b 60%, #eab308 100%)',
    accentHex: '#d97706',
    primaryHex: '#0f172a',
    secondaryHex: '#ca8a04',
    surfaceBg: '#0f172a',
    isDarkFrontHeader: true,
    isDarkBack: true,
  },
  {
    id: 'sunset-coral',
    nameKh: 'ស្វាយ-ផ្កាឈូក ទំនើប',
    nameEn: 'Violet & Coral',
    taglineKh: 'ពណ៌ច្នៃប្រឌិត រស់រវើកទាក់ទាញ',
    swatchGradient: 'linear-gradient(135deg, #4c1d95 0%, #7c3aed 55%, #f43f5e 100%)',
    accentHex: '#e11d48',
    primaryHex: '#4c1d95',
    secondaryHex: '#7c3aed',
    surfaceBg: '#fffaff',
    isDarkFrontHeader: true,
    isDarkBack: false,
  },
  {
    id: 'minimal-sky',
    nameKh: 'ខៀវមេឃ សាមញ្ញស្អាត',
    nameEn: 'Nordic Sky Clean',
    taglineKh: 'សាមញ្ញ ស្អាត ងាយមើលគ្រប់ជ្រុង',
    swatchGradient: 'linear-gradient(135deg, #0284c7 0%, #38bdf8 60%, #e0f2fe 100%)',
    accentHex: '#0284c7',
    primaryHex: '#0369a1',
    secondaryHex: '#0ea5e9',
    surfaceBg: '#ffffff',
    isDarkFrontHeader: false,
    isDarkBack: false,
  },
];

export function clampNumber(
  value: unknown,
  min: number,
  max: number,
  fallback: number
): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, Math.round(num * 100) / 100));
}

export function sanitizeCalibrationConfig(
  raw?: Partial<StudentCardCalibrationConfig> | null
): StudentCardCalibrationConfig {
  const src = raw && typeof raw === 'object' ? raw : {};
  const d = DEFAULT_CARD_CALIBRATION;
  return {
    cardWidthMm: clampNumber(src.cardWidthMm, 40, 120, d.cardWidthMm),
    cardHeightMm: clampNumber(src.cardHeightMm, 60, 150, d.cardHeightMm),
    preprintTopMarginMm: clampNumber(src.preprintTopMarginMm, 0, 40, d.preprintTopMarginMm),
    offsetXMm: clampNumber(src.offsetXMm, -15, 15, d.offsetXMm),
    offsetYMm: clampNumber(src.offsetYMm, -15, 15, d.offsetYMm),
    idTopMm: clampNumber(src.idTopMm, 5, 45, d.idTopMm),
    photoLeftMm: clampNumber(src.photoLeftMm, 2, 65, d.photoLeftMm),
    photoTopMm: clampNumber(src.photoTopMm, 8, 60, d.photoTopMm),
    photoWidthMm: clampNumber(src.photoWidthMm, 8, 50, d.photoWidthMm),
    photoHeightMm: clampNumber(src.photoHeightMm, 10, 55, d.photoHeightMm),
    nameTopMm: clampNumber(src.nameTopMm, 25, 85, d.nameTopMm),
    engNameTopMm: clampNumber(src.engNameTopMm, 30, 90, d.engNameTopMm),
    infoTopMm: clampNumber(src.infoTopMm, 35, 92, d.infoTopMm),
    infoLeftMm: clampNumber(src.infoLeftMm, 1, 25, d.infoLeftMm),
    infoRowGapMm: clampNumber(src.infoRowGapMm, 2.5, 10, d.infoRowGapMm),
    fontScale: clampNumber(src.fontScale, 0.75, 1.3, d.fontScale),
    defaultPhotoPosY: clampNumber(src.defaultPhotoPosY, 0, 100, d.defaultPhotoPosY),
  };
}

export function sanitizeTypographyConfig(
  raw?: Partial<StudentCardTypographyConfig> | null
): StudentCardTypographyConfig {
  const src = raw && typeof raw === 'object' ? raw : {};
  const d = DEFAULT_CARD_TYPOGRAPHY;
  const pickFont = (val: unknown, fallback: string) =>
    typeof val === 'string' && val.trim() ? val.trim() : fallback;

  return {
    khNameFont: pickFont(src.khNameFont, d.khNameFont),
    enFont: pickFont(src.enFont, d.enFont),
    infoFont: pickFont(src.infoFont, d.infoFont),
    khNameFontPt: clampNumber(src.khNameFontPt, 7, 26, d.khNameFontPt),
    enNameFontPt: clampNumber(src.enNameFontPt, 5, 18, d.enNameFontPt),
    idFontPt: clampNumber(src.idFontPt, 5, 15, d.idFontPt),
    infoFontPt: clampNumber(src.infoFontPt, 4.5, 13, d.infoFontPt),
    nameLetterSpacingPx: clampNumber(src.nameLetterSpacingPx, -1, 6, d.nameLetterSpacingPx),
    enLetterSpacingPx: clampNumber(src.enLetterSpacingPx, -1, 6, d.enLetterSpacingPx),
    nameToEngGapMm: clampNumber(src.nameToEngGapMm, 2, 18, d.nameToEngGapMm),
    engToInfoGapMm: clampNumber(src.engToInfoGapMm, 1.5, 16, d.engToInfoGapMm),
    infoRowGapMm: clampNumber(src.infoRowGapMm, 2.5, 10, d.infoRowGapMm),
    backLineHeight: clampNumber(src.backLineHeight, 1.05, 2.0, d.backLineHeight),
  };
}

export function formatCustomFontCss(rawName: string): string {
  const clean = String(rawName || '').replace(/["'<>;&]/g, '').trim();
  if (!clean) return DEFAULT_CARD_TYPOGRAPHY.khNameFont;
  return `'${clean}', 'Niradei', 'Kantumruy Pro', sans-serif`;
}

export function formatBilingualGender(gender?: string | null): string {
  const raw = String(gender || '').trim();
  if (!raw) return '—';
  const lower = raw.toLowerCase();

  // Preserve custom string if it already includes both Khmer and English words
  const hasKhmer = /[\u1780-\u17FF]/.test(raw);
  const hasLatin = /[a-z]/i.test(raw);
  if (hasKhmer && hasLatin) return raw;

  if (
    raw === 'ប្រុស' ||
    lower === 'male' ||
    lower === 'm' ||
    lower === 'boy'
  ) {
    return 'ប្រុស Male';
  }
  if (
    raw === 'ស្រី' ||
    lower === 'female' ||
    lower === 'f' ||
    lower === 'girl'
  ) {
    return 'ស្រី Female';
  }
  return raw;
}

export function formatBilingualShift(shift?: string | null): string {
  const raw = String(shift || '').trim();
  if (!raw) return '—';
  const lower = raw.toLowerCase();

  const hasKhmer = /[\u1780-\u17FF]/.test(raw);
  const hasLatin = /[a-z]/i.test(raw);
  if (hasKhmer && hasLatin) return raw;

  if (raw.includes('ពេញម៉ោង') || lower.includes('full')) {
    return 'ពេញម៉ោង Full-time';
  }
  if (raw.includes('ព្រឹក') || lower.includes('morning')) {
    return 'វេនព្រឹក Morning';
  }
  if (raw.includes('រសៀល') || lower.includes('afternoon')) {
    return 'វេនរសៀល Afternoon';
  }
  if (raw.includes('ល្ងាច') || lower.includes('evening') || lower.includes('night')) {
    return 'វេនល្ងាច Evening';
  }
  if (raw.includes('សៅរ៍') || raw.includes('អាទិត្យ') || lower.includes('weekend')) {
    return 'សៅរ៍-អាទិត្យ Weekend';
  }
  if (raw.includes('ក្រៅម៉ោង') || lower.includes('part')) {
    return 'ក្រៅម៉ោង Part-time';
  }
  return raw;
}

export function computeAutoNameFontPt(
  text: string | null | undefined,
  basePt: number,
  thresholdLen: number,
  minPt: number
): number {
  const len = String(text || '').trim().length;
  if (len <= thresholdLen) return Math.round(basePt * 100) / 100;
  const excess = len - thresholdLen;
  const step = basePt * 0.036;
  const computed = Math.max(minPt, basePt - excess * step);
  return Math.round(computed * 100) / 100;
}

export function getDefaultExpiryDateString(now: Date = new Date()): string {
  return `31-12-${now.getFullYear() + 1}`;
}

export function getCardDisplayName<T extends StudentCardData>(student: T): string {
  const kh = String(student.fullName || '').trim();
  const en = String(student.englishName || '').trim();
  return kh || en || String(student.studentId || 'សិស្ស');
}

export function getA4DuplexPairsPerSheet(
  cardHeightMm: number = DEFAULT_CARD_CALIBRATION.cardHeightMm
): number {
  return Number.isFinite(cardHeightMm) && cardHeightMm <= 88 ? 3 : 2;
}

export function buildPrintSheets<T extends StudentCardData>(
  students: T[],
  mode: StudentCardPrintMode,
  duplexLayout: DuplexSheetLayout,
  cardHeightMm: number = DEFAULT_CARD_CALIBRATION.cardHeightMm
): PrintSheetDescriptor<T>[] {
  if (!Array.isArray(students) || students.length === 0) return [];

  if (mode === 'preprint_overlay') {
    return students.map((student, idx) => ({
      kind: 'preprint_single',
      key: `preprint-${student.id || idx}-${idx}`,
      student,
      label: `${getCardDisplayName(student)}${student.studentId ? ` (${student.studentId})` : ''}`,
    }));
  }

  if (duplexLayout === 'single_card_pages') {
    const pages: PrintSheetDescriptor<T>[] = [];
    students.forEach((student, idx) => {
      const name = getCardDisplayName(student);
      const idTag = student.studentId ? ` (${student.studentId})` : '';
      pages.push({
        kind: 'single_front',
        key: `single-front-${student.id || idx}-${idx}`,
        student,
        label: `${name}${idTag} — ខាងមុខ`,
      });
      pages.push({
        kind: 'single_back',
        key: `single-back-${student.id || idx}-${idx}`,
        student,
        label: `${name}${idTag} — ខាងក្រោយ`,
      });
    });
    return pages;
  }

  // A4 portrait cut-and-assemble modes fit 3 students cleanly at 56x87mm (<=88mm height), or 2 when larger
  const perSheet = getA4DuplexPairsPerSheet(cardHeightMm);
  const sheets: PrintSheetDescriptor<T>[] = [];
  for (let i = 0; i < students.length; i += perSheet) {
    const slice = students.slice(i, i + perSheet);
    const label = slice
      .map((s) => `${getCardDisplayName(s)}${s.studentId ? ` (${s.studentId})` : ''}`)
      .join(' • ');
    sheets.push({
      kind: 'a4_duplex_pairs',
      key: `a4-pair-${i}`,
      students: slice,
      label,
    });
  }
  return sheets;
}

export function resolveCardQrImageSrc(rawUrl?: string | null): string {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return '/images/student-card-qr.png';
  if (trimmed.startsWith('/') || trimmed.startsWith('data:') || trimmed.startsWith('blob:')) {
    return trimmed;
  }
  const lower = trimmed.toLowerCase();
  if (
    lower.includes('drive.google.com') ||
    lower.includes('lh3.googleusercontent.com') ||
    /\.(png|jpe?g|webp|gif|svg)(\?.*)?$/i.test(lower)
  ) {
    return trimmed;
  }
  return `https://api.qrserver.com/v1/create-qr-code/?size=200x200&margin=4&data=${encodeURIComponent(
    trimmed
  )}`;
}

const VALID_BOX_WEIGHTS = new Set([400, 500, 600, 700, 800, 900]);

export function sanitizeCardBoxTransform(
  raw?: Partial<CardBoxTransform> | null
): CardBoxTransform {
  const src = raw && typeof raw === 'object' ? raw : {};
  const result: CardBoxTransform = {
    dxMm: clampNumber(src.dxMm, -45, 45, 0),
    dyMm: clampNumber(src.dyMm, -60, 60, 0),
  };

  if (src.widthMm !== undefined && src.widthMm !== null && Number.isFinite(Number(src.widthMm))) {
    result.widthMm = clampNumber(src.widthMm, 6, 75, 20);
  }
  if (src.heightMm !== undefined && src.heightMm !== null && Number.isFinite(Number(src.heightMm))) {
    result.heightMm = clampNumber(src.heightMm, 6, 75, 24);
  }
  if (typeof src.fontFamily === 'string' && src.fontFamily.trim()) {
    result.fontFamily = src.fontFamily.trim();
  }
  if (src.fontSizePt !== undefined && src.fontSizePt !== null && Number.isFinite(Number(src.fontSizePt))) {
    result.fontSizePt = clampNumber(src.fontSizePt, 4, 32, 12);
  }
  if (
    src.fontWeight !== undefined &&
    src.fontWeight !== null &&
    VALID_BOX_WEIGHTS.has(Number(src.fontWeight))
  ) {
    result.fontWeight = Number(src.fontWeight);
  }
  if (typeof src.color === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(src.color.trim())) {
    result.color = src.color.trim();
  }
  if (
    src.letterSpacingPx !== undefined &&
    src.letterSpacingPx !== null &&
    Number.isFinite(Number(src.letterSpacingPx))
  ) {
    result.letterSpacingPx = clampNumber(src.letterSpacingPx, -2, 8, 0);
  }
  if (src.textAlign === 'left' || src.textAlign === 'center' || src.textAlign === 'right') {
    result.textAlign = src.textAlign;
  }

  return result;
}

export function sanitizeCardBoxesLayout(
  raw?: Partial<Record<CardBoxKey, Partial<CardBoxTransform>>> | Record<string, any> | null
): CardBoxesLayoutMap {
  const src = (raw && typeof raw === 'object' ? raw : {}) as Record<string, any>;
  const legacyInfo = src.info;
  return {
    id: sanitizeCardBoxTransform(src.id),
    photo: sanitizeCardBoxTransform(src.photo),
    khName: sanitizeCardBoxTransform(src.khName),
    enName: sanitizeCardBoxTransform(src.enName),
    infoLabels: sanitizeCardBoxTransform(src.infoLabels ?? legacyInfo),
    infoValues: sanitizeCardBoxTransform(src.infoValues ?? legacyInfo),
    classBadge: sanitizeCardBoxTransform(src.classBadge),
    backCurriculum: sanitizeCardBoxTransform(src.backCurriculum),
  };
}

export function sanitizeStudentCardPreset(raw: unknown): StudentCardPreset | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, any>;
  const id = String(r.id || '').trim();
  const name = String(r.name || '').trim();
  if (!id || !name) return null;

  const mode: StudentCardPrintMode =
    r.mode === 'modern_duplex' ? 'modern_duplex' : 'preprint_overlay';
  const preprintPaperMode: PreprintPaperMode =
    r.preprintPaperMode === 'exact_card_size' ? 'exact_card_size' : 'a4_top_center';
  const designId: ModernCardDesignId = MODERN_CARD_DESIGNS.some((d) => d.id === r.designId)
    ? r.designId
    : 'royal-wave';
  const duplexLayout: DuplexSheetLayout =
    r.duplexLayout === 'a4_cut_separated' || r.duplexLayout === 'single_card_pages'
      ? r.duplexLayout
      : 'a4_foldable_pair';

  const backRaw = r.backContent && typeof r.backContent === 'object' ? r.backContent : {};
  const backContent: StudentCardBackContent = {
    ...DEFAULT_CARD_BACK_CONTENT,
    ...backRaw,
    curriculumLines: Array.isArray(backRaw.curriculumLines)
      ? backRaw.curriculumLines.map((x: any) => String(x ?? ''))
      : DEFAULT_CARD_BACK_CONTENT.curriculumLines,
  };

  const nowIso = new Date().toISOString();
  return {
    id,
    name,
    createdAt: typeof r.createdAt === 'string' && r.createdAt ? r.createdAt : nowIso,
    updatedAt: typeof r.updatedAt === 'string' && r.updatedAt ? r.updatedAt : nowIso,
    mode,
    preprintPaperMode,
    designId,
    duplexLayout,
    expiryDate:
      typeof r.expiryDate === 'string' && r.expiryDate.trim()
        ? r.expiryDate.trim()
        : getDefaultExpiryDateString(),
    calibration: sanitizeCalibrationConfig(r.calibration),
    typography: sanitizeTypographyConfig(r.typography),
    boxesLayout: sanitizeCardBoxesLayout(r.boxesLayout),
    backContent,
    showCutGuides: typeof r.showCutGuides === 'boolean' ? r.showCutGuides : true,
    showClassOnModern: typeof r.showClassOnModern === 'boolean' ? r.showClassOnModern : true,
  };
}

export function sanitizeStudentCardPresetList(raw: unknown): StudentCardPreset[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: StudentCardPreset[] = [];
  for (const item of raw) {
    const clean = sanitizeStudentCardPreset(item);
    if (clean && !seen.has(clean.id)) {
      seen.add(clean.id);
      out.push(clean);
    }
  }
  return out;
}

export function upsertStudentCardPreset(
  list: StudentCardPreset[],
  preset: StudentCardPreset
): StudentCardPreset[] {
  const clean = sanitizeStudentCardPreset(preset);
  if (!clean) return list;
  const idx = list.findIndex((p) => p.id === clean.id);
  if (idx === -1) return [clean, ...list];
  const next = list.slice();
  next[idx] = clean;
  return next;
}

export function deleteStudentCardPreset(
  list: StudentCardPreset[],
  presetId: string
): StudentCardPreset[] {
  return list.filter((p) => p.id !== presetId);
}

export type StudentCardPrintMode = 'preprint_overlay' | 'modern_duplex';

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
 * front card template scaled to 75mm (W) x 103mm (H).
 */
export const DEFAULT_CARD_CALIBRATION: StudentCardCalibrationConfig = {
  cardWidthMm: 75,
  cardHeightMm: 103,
  offsetXMm: 0,
  offsetYMm: 0,
  idTopMm: 21.6,
  photoLeftMm: 26.78,
  photoTopMm: 26.45,
  photoWidthMm: 19.53,
  photoHeightMm: 24.44,
  nameTopMm: 56.8,
  engNameTopMm: 64.6,
  infoTopMm: 70.6,
  infoLeftMm: 5.5,
  infoRowGapMm: 5.4,
  fontScale: 1.0,
  defaultPhotoPosY: 20,
};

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
    cardWidthMm: clampNumber(src.cardWidthMm, 50, 120, d.cardWidthMm),
    cardHeightMm: clampNumber(src.cardHeightMm, 70, 150, d.cardHeightMm),
    offsetXMm: clampNumber(src.offsetXMm, -15, 15, d.offsetXMm),
    offsetYMm: clampNumber(src.offsetYMm, -15, 15, d.offsetYMm),
    idTopMm: clampNumber(src.idTopMm, 5, 45, d.idTopMm),
    photoLeftMm: clampNumber(src.photoLeftMm, 5, 65, d.photoLeftMm),
    photoTopMm: clampNumber(src.photoTopMm, 10, 60, d.photoTopMm),
    photoWidthMm: clampNumber(src.photoWidthMm, 10, 50, d.photoWidthMm),
    photoHeightMm: clampNumber(src.photoHeightMm, 12, 55, d.photoHeightMm),
    nameTopMm: clampNumber(src.nameTopMm, 35, 85, d.nameTopMm),
    engNameTopMm: clampNumber(src.engNameTopMm, 40, 90, d.engNameTopMm),
    infoTopMm: clampNumber(src.infoTopMm, 45, 92, d.infoTopMm),
    infoLeftMm: clampNumber(src.infoLeftMm, 1, 25, d.infoLeftMm),
    infoRowGapMm: clampNumber(src.infoRowGapMm, 3.5, 10, d.infoRowGapMm),
    fontScale: clampNumber(src.fontScale, 0.75, 1.3, d.fontScale),
    defaultPhotoPosY: clampNumber(src.defaultPhotoPosY, 0, 100, d.defaultPhotoPosY),
  };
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

export function buildPrintSheets<T extends StudentCardData>(
  students: T[],
  mode: StudentCardPrintMode,
  duplexLayout: DuplexSheetLayout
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

  // A4 portrait cut-and-assemble modes fit 2 students (Front + Back pairs = 150mm x 103mm each) per A4 sheet cleanly
  const sheets: PrintSheetDescriptor<T>[] = [];
  for (let i = 0; i < students.length; i += 2) {
    const slice = students.slice(i, i + 2);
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

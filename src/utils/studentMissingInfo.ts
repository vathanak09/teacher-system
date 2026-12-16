export const DEFAULT_PLACEHOLDER_PHOTO_ID = '1SvTDHG3zdMHxOkER5Tii3Ac0alK3EqHi';

export const MISSING_INFO_TEXT = 'ខ្វះព័ត៌មាន';
export const MISSING_INFO_COLOR = '#dc2626';

export interface StudentMissingFieldDef {
  key: string;
  label: string;
}

/**
 * Required student profile fields checked for missing-information indicators.
 * Intentionally excludes `location` (Google Maps link) per school policy.
 */
export const STUDENT_REQUIRED_INFO_FIELDS: readonly StudentMissingFieldDef[] = [
  { key: 'photo', label: 'រូបថត' },
  { key: 'studentId', label: 'អត្តលេខ' },
  { key: 'fullName', label: 'ឈ្មោះខ្មែរ' },
  { key: 'englishName', label: 'ឈ្មោះអង់គ្លេស' },
  { key: 'gender', label: 'ភេទ' },
  { key: 'level', label: 'កម្រិត' },
  { key: 'shift', label: 'វេន' },
  { key: 'enrollDate', label: 'ថ្ងៃចូលរៀន' },
  { key: 'dob', label: 'ថ្ងៃកំណើត' },
  { key: 'father', label: 'ឈ្មោះឪពុក' },
  { key: 'mother', label: 'ឈ្មោះម្តាយ' },
  { key: 'phoneNum', label: 'លេខទូរស័ព្ទ' },
  { key: 'transport', label: 'មធ្យោបាយ' },
  { key: 'address', label: 'អាសយដ្ឋាន' },
  { key: 'contact', label: 'បណ្តាញសង្គម (Facebook, Telegram, TikTok)' },
];

export function isBlankStudentValue(raw: unknown): boolean {
  if (raw === null || raw === undefined) return true;
  const trimmed = String(raw).trim();
  if (!trimmed) return true;
  const lower = trimmed.toLowerCase();
  return lower === 'n/a' || lower === 'na' || lower === 'none' || trimmed === '-' || trimmed === '—';
}

export function hasRealStudentPhoto(photo: unknown): boolean {
  if (isBlankStudentValue(photo)) return false;
  const str = String(photo).trim();
  return !str.includes(DEFAULT_PLACEHOLDER_PHOTO_ID);
}

export function isStudentFieldMissing(student: Record<string, unknown> | null | undefined, key: string): boolean {
  if (!student) return true;
  if (key === 'photo') {
    return !hasRealStudentPhoto(student.photo);
  }
  return isBlankStudentValue(student[key]);
}

export interface StudentMissingInfoSummary {
  count: number;
  fields: StudentMissingFieldDef[];
  labels: string[];
  tooltipText: string;
}

export function getStudentMissingInfo(
  student: Record<string, unknown> | null | undefined
): StudentMissingInfoSummary {
  const missing: StudentMissingFieldDef[] = [];
  for (const def of STUDENT_REQUIRED_INFO_FIELDS) {
    if (isStudentFieldMissing(student, def.key)) {
      missing.push(def);
    }
  }
  const labels = missing.map((f) => f.label);
  return {
    count: missing.length,
    fields: missing,
    labels,
    tooltipText:
      missing.length > 0
        ? `ខ្វះព័ត៌មាន (${missing.length})៖ ${labels.join(', ')}`
        : 'ព័ត៌មានពេញលេញ',
  };
}

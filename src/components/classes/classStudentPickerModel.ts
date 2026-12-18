import { convertDriveImageLink } from '@/utils/driveLink';
import { hasRealStudentPhoto } from '@/utils/studentMissingInfo';
import { getStudentsForClass } from './studentTaskTrackerModel';

export type PickerGender = 'male' | 'female' | 'unknown';
export type TodayAttendanceStatus = '' | 'present' | 'absent' | 'permission';
export type RaceThemeId = 'running' | 'bicycle' | 'car' | 'boat' | 'rocket';

export interface PickerClassRecord {
  id: string;
  className?: string;
  teacherName?: string;
  studentIds?: string[];
  studentsData?: Array<{ id?: string; [key: string]: unknown }>;
  [key: string]: unknown;
}

export interface PickerStudentRecord {
  id?: string;
  fullName?: string;
  name?: string;
  englishName?: string;
  gender?: unknown;
  photo?: unknown;
  className?: string;
  status?: string;
  [key: string]: unknown;
}

export interface PickerStudentEntry {
  id: string;
  name: string;
  displayName: string;
  gender: PickerGender;
  photoUrl: string | null;
  todayAttendance: TodayAttendanceStatus;
  isManual?: boolean;
}

export function normalizePickerGender(raw: unknown): PickerGender {
  const s = String(raw || '').trim().toLowerCase();
  if (!s) return 'unknown';
  if (s === 'ប្រុស' || s === 'male' || s === 'm' || s === 'boy') return 'male';
  if (s === 'ស្រី' || s === 'female' || s === 'f' || s === 'girl') return 'female';
  return 'unknown';
}

export function normalizeAttendanceStatus(raw: unknown): TodayAttendanceStatus {
  const s = String(raw || '').trim().toLowerCase();
  if (s === 'absent' || s === 'a' || s === 'អវត្តមាន') return 'absent';
  if (s === 'permission' || s === 'p' || s === 'ច្បាប់' || s === 'សុំច្បាប់') return 'permission';
  if (s === 'present') return 'present';
  return '';
}

export function isAbsentTodayStatus(status: TodayAttendanceStatus): boolean {
  return status === 'absent' || status === 'permission';
}

export function resolvePickerStudentPhoto(rawPhoto: unknown): string | null {
  if (!hasRealStudentPhoto(rawPhoto)) return null;
  const converted = convertDriveImageLink(String(rawPhoto).trim());
  return converted || null;
}

/**
 * Builds enriched picker entries for a class from `getStudentsForClass` + className fallback,
 * filtering out dropped/suspended students and tagging today's attendance status & photo URL.
 */
export function buildPickerEntriesForClass(
  cls: PickerClassRecord | null | undefined,
  allStudents: PickerStudentRecord[],
  attendanceRecordsMap?: Record<string, Record<number | string, string>>,
  referenceDate: Date = new Date()
): PickerStudentEntry[] {
  if (!cls) return [];

  const matched = getStudentsForClass(cls, allStudents) as PickerStudentRecord[];
  const seen = new Set(matched.map((s) => String(s?.id || '')));

  if (cls.className && Array.isArray(allStudents)) {
    allStudents.forEach((s) => {
      const id = String(s?.id || '');
      if (id && !seen.has(id) && s?.className === cls.className) {
        seen.add(id);
        matched.push(s);
      }
    });
  }

  const day = referenceDate.getDate();

  return matched
    .filter((s) => {
      const st = String(s?.status || '').trim();
      return st !== 'ឈប់សិក្សា' && st !== 'ព្យួរការសិក្សា' && st !== 'ឈប់រៀន';
    })
    .map((s) => {
      const id = String(s.id);
      const baseName = String(s.fullName || s.name || s.englishName || '').trim();
      const gender = normalizePickerGender(s.gender);
      const genderSuffix = gender === 'male' ? ' (ប)' : gender === 'female' ? ' (ស)' : '';
      const rawToday =
        attendanceRecordsMap?.[id]?.[day] ?? attendanceRecordsMap?.[id]?.[String(day)] ?? '';
      return {
        id,
        name: baseName,
        displayName: `${baseName}${genderSuffix}`,
        gender,
        photoUrl: resolvePickerStudentPhoto(s.photo),
        todayAttendance: normalizeAttendanceStatus(rawToday),
      };
    })
    .filter((entry) => entry.name.length > 0)
    .sort((a, b) => a.name.localeCompare(b.name, 'km'));
}

export function filterPickerEntries(
  entries: PickerStudentEntry[],
  options: {
    includeAbsent: boolean;
    excludedIds?: Set<string> | string[];
  }
): PickerStudentEntry[] {
  const excludedSet =
    options.excludedIds instanceof Set
      ? options.excludedIds
      : new Set(options.excludedIds || []);

  return entries.filter((e) => {
    if (excludedSet.has(e.id)) return false;
    if (!options.includeAbsent && isAbsentTodayStatus(e.todayAttendance)) return false;
    return true;
  });
}

export function fisherYatesShuffle<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Distributes students into `numGroups` randomized teams.
 * When `balanceGender` is true, balances female, male, and total headcounts evenly across groups.
 */
export function generateBalancedGroups(
  entries: PickerStudentEntry[],
  numGroups: number,
  balanceGender: boolean
): PickerStudentEntry[][] {
  if (entries.length === 0) return [];
  const k = Math.max(1, Math.min(Math.floor(numGroups) || 1, entries.length));
  const groups: PickerStudentEntry[][] = Array.from({ length: k }, () => []);

  if (!balanceGender) {
    const shuffled = fisherYatesShuffle(entries);
    shuffled.forEach((entry, idx) => {
      groups[idx % k].push(entry);
    });
    return groups;
  }

  const females = fisherYatesShuffle(entries.filter((e) => e.gender === 'female'));
  const males = fisherYatesShuffle(entries.filter((e) => e.gender === 'male'));
  const others = fisherYatesShuffle(entries.filter((e) => e.gender === 'unknown'));

  const assignBalanced = (bucket: PickerStudentEntry[], targetGender?: PickerGender) => {
    const randomTieOffset = Math.floor(Math.random() * k);
    for (const member of bucket) {
      let bestIdx = 0;
      let bestScore = Number.POSITIVE_INFINITY;
      for (let offset = 0; offset < k; offset++) {
        const gIdx = (offset + randomTieOffset) % k;
        const g = groups[gIdx];
        const sameGenderCount = targetGender
          ? g.filter((m) => m.gender === targetGender).length
          : 0;
        // Prioritize fewest members overall, then fewest of the same gender
        const score = g.length * 1000 + sameGenderCount * 10;
        if (score < bestScore) {
          bestScore = score;
          bestIdx = gIdx;
        }
      }
      groups[bestIdx].push(member);
    }
  };

  assignBalanced(females, 'female');
  assignBalanced(males, 'male');
  assignBalanced(others);

  return groups;
}

export interface ViewportDimensions {
  width: number;
  height: number;
}

export interface PickerLandscapeMetrics {
  isPortrait: boolean;
  isMobile: boolean;
  useCssRotation: boolean;
  isLandscapeLayout: boolean;
  stageWidthPx: number;
  stageHeightPx: number;
  wheelSizePx: number | undefined;
  compactStageHeightPx: number | undefined;
}

/**
 * Computes responsive layout and virtual-rotation metrics so Fullscreen Landscape works smoothly
 * on both Android (native fullscreen + screen.orientation.lock) and iPhone/iOS (CSS 90deg rotation fallback).
 */
export function computePickerLandscapeMetrics(params: {
  viewport: ViewportDimensions;
  landscapeFullscreen: boolean;
}): PickerLandscapeMetrics {
  const w = Math.max(1, Math.round(params.viewport.width || 1024));
  const h = Math.max(1, Math.round(params.viewport.height || 768));
  const isPortrait = h > w;
  const isMobile = w < 900 || h < 540;
  const useCssRotation = Boolean(params.landscapeFullscreen && isPortrait);
  const isLandscapeLayout = Boolean(params.landscapeFullscreen || (isMobile && !isPortrait));

  const stageWidthPx = useCssRotation ? h : w;
  const stageHeightPx = useCssRotation ? w : h;

  const isCompactMobileStage = isLandscapeLayout && isMobile;
  const wheelSizePx = isCompactMobileStage
    ? Math.max(180, Math.min(340, stageHeightPx - 84))
    : undefined;
  const compactStageHeightPx = isCompactMobileStage
    ? Math.max(175, Math.min(360, stageHeightPx - 108))
    : undefined;

  return {
    isPortrait,
    isMobile,
    useCssRotation,
    isLandscapeLayout,
    stageWidthPx,
    stageHeightPx,
    wheelSizePx,
    compactStageHeightPx,
  };
}

export interface SavedPickerSlot {
  id: string;
  name: string;
  historyIds: string[];
  excludedIds: string[];
  manualEntries: PickerStudentEntry[];
  removeWinner: boolean;
  includeAbsent: boolean;
  hidePhotos: boolean;
  updatedAt: string;
}

export interface SavedTeamSplitGroup {
  id: string;
  name: string;
  members: PickerStudentEntry[];
}

export interface SavedTeamSplitPreset {
  id: string;
  name: string;
  balanceGender: boolean;
  numGroups: number;
  groups: SavedTeamSplitGroup[];
  updatedAt: string;
}

export interface ClassPickerPresetsDoc {
  classId: string;
  slots: SavedPickerSlot[];
  teamSplits: SavedTeamSplitPreset[];
  activeSlotId?: string;
  updatedAt: string;
}

function normalizeManualEntry(raw: unknown): PickerStudentEntry | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const id = String(r.id || '').trim();
  const name = String(r.name || r.displayName || '').trim();
  if (!id || !name) return null;
  const g = r.gender === 'male' || r.gender === 'female' ? r.gender : 'unknown';
  return {
    id,
    name,
    displayName: String(r.displayName || name).trim(),
    gender: g,
    photoUrl: typeof r.photoUrl === 'string' && r.photoUrl.trim() ? r.photoUrl.trim() : null,
    todayAttendance: normalizeAttendanceStatus(r.todayAttendance),
    isManual: Boolean(r.isManual),
  };
}

export function normalizeSavedPickerSlot(raw: unknown): SavedPickerSlot | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const id = String(r.id || '').trim();
  if (!id) return null;
  const manualRaw = Array.isArray(r.manualEntries)
    ? r.manualEntries
    : r.manualEntries && typeof r.manualEntries === 'object'
      ? Object.values(r.manualEntries as Record<string, unknown>)
      : [];
  const manualEntries = manualRaw
    .map(normalizeManualEntry)
    .filter((m): m is PickerStudentEntry => Boolean(m));

  const histRaw = Array.isArray(r.historyIds)
    ? r.historyIds
    : r.historyIds && typeof r.historyIds === 'object'
      ? Object.values(r.historyIds as Record<string, unknown>)
      : [];
  const exclRaw = Array.isArray(r.excludedIds)
    ? r.excludedIds
    : r.excludedIds && typeof r.excludedIds === 'object'
      ? Object.values(r.excludedIds as Record<string, unknown>)
      : [];

  return {
    id,
    name: String(r.name || 'វគ្គហៅឈ្មោះ').trim(),
    historyIds: histRaw.map(String).filter(Boolean),
    excludedIds: exclRaw.map(String).filter(Boolean),
    manualEntries,
    removeWinner: Boolean(r.removeWinner),
    includeAbsent: Boolean(r.includeAbsent),
    hidePhotos: Boolean(r.hidePhotos),
    updatedAt: String(r.updatedAt || '').trim(),
  };
}

export function normalizeSavedTeamSplitPreset(raw: unknown): SavedTeamSplitPreset | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const id = String(r.id || '').trim();
  if (!id) return null;
  const groupsRaw = Array.isArray(r.groups)
    ? r.groups
    : r.groups && typeof r.groups === 'object'
      ? Object.values(r.groups as Record<string, unknown>)
      : [];
  const groups: SavedTeamSplitGroup[] = groupsRaw
    .map((g, idx) => {
      if (!g || typeof g !== 'object') return null;
      const gRec = g as Record<string, unknown>;
      const memRaw = Array.isArray(gRec.members)
        ? gRec.members
        : gRec.members && typeof gRec.members === 'object'
          ? Object.values(gRec.members as Record<string, unknown>)
          : [];
      const members = memRaw
        .map(normalizeManualEntry)
        .filter((m): m is PickerStudentEntry => Boolean(m));
      return {
        id: String(gRec.id || `grp_${idx + 1}`).trim(),
        name: String(gRec.name || `ក្រុមទី ${idx + 1}`).trim(),
        members,
      };
    })
    .filter((g): g is SavedTeamSplitGroup => Boolean(g));

  return {
    id,
    name: String(r.name || 'ក្រុមបានរក្សាទុក').trim(),
    balanceGender: Boolean(r.balanceGender),
    numGroups: Number(r.numGroups) > 0 ? Number(r.numGroups) : Math.max(1, groups.length),
    groups,
    updatedAt: String(r.updatedAt || '').trim(),
  };
}

export function normalizeClassPickerPresetsDoc(
  raw: unknown,
  classId: string
): ClassPickerPresetsDoc {
  const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const slotsRaw = Array.isArray(r.slots)
    ? r.slots
    : r.slots && typeof r.slots === 'object'
      ? Object.values(r.slots as Record<string, unknown>)
      : [];
  const splitsRaw = Array.isArray(r.teamSplits)
    ? r.teamSplits
    : r.teamSplits && typeof r.teamSplits === 'object'
      ? Object.values(r.teamSplits as Record<string, unknown>)
      : [];

  return {
    classId: String(r.classId || classId),
    slots: slotsRaw
      .map(normalizeSavedPickerSlot)
      .filter((s): s is SavedPickerSlot => Boolean(s))
      .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || '')),
    teamSplits: splitsRaw
      .map(normalizeSavedTeamSplitPreset)
      .filter((s): s is SavedTeamSplitPreset => Boolean(s))
      .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || '')),
    activeSlotId: typeof r.activeSlotId === 'string' ? r.activeSlotId.trim() : undefined,
    updatedAt: String(r.updatedAt || '').trim(),
  };
}

export function upsertSavedPickerSlot(
  slots: SavedPickerSlot[],
  nextSlot: SavedPickerSlot
): SavedPickerSlot[] {
  const filtered = slots.filter((s) => s.id !== nextSlot.id);
  return [nextSlot, ...filtered].sort((a, b) =>
    (b.updatedAt || '').localeCompare(a.updatedAt || '')
  );
}

export function upsertSavedTeamSplit(
  splits: SavedTeamSplitPreset[],
  nextSplit: SavedTeamSplitPreset
): SavedTeamSplitPreset[] {
  const filtered = splits.filter((s) => s.id !== nextSplit.id);
  return [nextSplit, ...filtered].sort((a, b) =>
    (b.updatedAt || '').localeCompare(a.updatedAt || '')
  );
}

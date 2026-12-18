import { scoreCoefficientService, scoreService, settingsService } from '@/services/db';
import {
  ActiveScoreSubjectColumn,
  ClassScoreColumnsConfig,
  buildStudentTraitLookup,
  computeNumericTotalForColumns,
  findStudentTraitSnapshot,
  getActiveSubjectColumns,
  getAllAvailableSubjectColumns,
  getPreviousMonthCandidates,
  isStandardYearMonth,
  resolveClassColumnsConfig,
  sanitizeGlobalDefaultColumnsConfig,
  type StudentTraitSnapshot,
} from '@/components/scores/scoreColumns';
import {
  findStudentGroupOnTracker,
  getStudentsForClass,
  isStudentDoneOnTracker,
  type ClassStudentTaskTracker,
  type ScoreSyncMode,
} from './studentTaskTrackerModel';

export type ScoreRecordData = Record<string, unknown> & {
  id?: string;
  classId?: string;
  studentId?: string;
  studentIdCode?: string;
  fullName?: string;
  gender?: string;
  month?: string;
  morality?: string;
  punctuality?: string;
  hygiene?: string;
  level?: string;
  totalScore?: string | number;
  average?: string | number;
  grade?: string;
  remarks?: string;
};

export interface ScoreSettingsDoc {
  coefficientType?: string;
  customMaxScore?: number | string;
  defaultColumnsConfig?: unknown;
  gradeA?: number | string;
  gradeB?: number | string;
  gradeC?: number | string;
  gradeD?: number | string;
  gradeE?: number | string;
  [key: string]: unknown;
}

export interface ClassCoeffDocEntry {
  coefficientType?: string;
  customMaxScore?: number | string;
  splitByLevel?: boolean;
  levelCoefficients?: Record<string, LevelCoeffEntry>;
  columnsConfig?: ClassScoreColumnsConfig;
  [key: string]: unknown;
}

export type MonthCoeffDoc = Record<string, ClassCoeffDocEntry | unknown> | null;

export interface ClassEntityLike {
  id: string;
  className?: string;
  classCode?: string;
  teacherId?: string;
  teacherName?: string;
  [key: string]: unknown;
}

export interface StudentEntityLike {
  id: string;
  studentId?: string;
  fullName?: string;
  name?: string;
  gender?: string;
  status?: string;
  level?: string;
  [key: string]: unknown;
}

const UNASSIGNED_LEVEL_LABEL = 'មិនទាន់កំណត់វគ្គ';

interface LevelCoeffEntry {
  coefficientType: 'auto' | 'custom';
  customMaxScore: number;
}

interface ClassCoeffConfig {
  coefficientType: 'auto' | 'custom';
  customMaxScore: number;
  splitByLevel?: boolean;
  levelCoefficients?: Record<string, LevelCoeffEntry>;
}

function roundScore(n: number): number {
  return Math.round(n * 1000) / 1000;
}

export function resolveTrackerTargetMonth(tracker: Partial<ClassStudentTaskTracker> | null | undefined): string {
  const explicit = String(tracker?.scoreTargetMonth || '').trim();
  if (isStandardYearMonth(explicit)) return explicit;
  const monthKey = String(tracker?.monthKey || '').trim();
  if (isStandardYearMonth(monthKey)) return monthKey;
  const due = String(tracker?.dueDate || '').trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(due)) {
    return due.slice(0, 7);
  }
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

/**
 * Resolves a single student's numeric score on one tracker:
 * - Individual mode: Unchecked -> 0, Checked + 'full' -> scoreMax, Checked + 'actual' -> studentScoresMap[studentId]
 * - Group mode: Unassigned student or unchecked group -> 0, Checked group -> group score (shared by all group members!)
 */
export function resolveStudentScoreForTracker(
  tracker: ClassStudentTaskTracker,
  studentId: string
): number {
  const maxVal = Number(tracker.scoreMax) > 0 ? roundScore(Number(tracker.scoreMax)) : 0;
  if (tracker.assignmentMode === 'group') {
    const grp = findStudentGroupOnTracker(tracker, studentId);
    if (!grp) return 0;
    if (!tracker.groupCheckedMap?.[grp.id]) return 0;
    if (tracker.scoreGradingMode === 'actual') {
      const custom = tracker.groupScoresMap?.[grp.id];
      if (typeof custom === 'number' && Number.isFinite(custom) && custom >= 0) {
        return roundScore(custom);
      }
    }
    return maxVal;
  }

  if (!tracker.checkedMap?.[studentId]) {
    return 0;
  }
  if (tracker.scoreGradingMode === 'actual') {
    const custom = tracker.studentScoresMap?.[studentId];
    if (typeof custom === 'number' && Number.isFinite(custom) && custom >= 0) {
      return roundScore(custom);
    }
  }
  return maxVal;
}

export interface TrackerContribution {
  trackerId: string;
  title: string;
  score: number;
  maxScore: number;
  isDone: boolean;
  groupName?: string;
}

export interface AggregatedStudentScoreResult {
  studentId: string;
  activeTrackerScore: number;
  totalLinkedScore: number;
  contributions: TrackerContribution[];
}

/**
 * Aggregates scores across either all linked trackers for (classId, targetMonth, columnKey)
 * in 'sum' mode, or only `activeTracker` in 'replace' mode.
 */
export function computeAggregatedStudentScores(options: {
  activeTracker: ClassStudentTaskTracker;
  allTrackers: ClassStudentTaskTracker[];
  studentIds: string[];
  targetMonth: string;
  targetColumnKey: string;
  syncMode: ScoreSyncMode;
}): {
  linkedTrackers: ClassStudentTaskTracker[];
  perStudent: Record<string, AggregatedStudentScoreResult>;
} {
  const { activeTracker, allTrackers, studentIds, targetMonth, targetColumnKey, syncMode } = options;

  const matchingTrackers =
    syncMode === 'replace'
      ? [activeTracker]
      : allTrackers.filter((t) => {
          if (t.id === activeTracker.id) return true;
          if (t.classId !== activeTracker.classId) return false;
          if (!t.scoreEnabled) return false;
          const tCol = String(t.scoreColumnKey || 'homework').trim() || 'homework';
          if (tCol !== targetColumnKey) return false;
          return resolveTrackerTargetMonth(t) === targetMonth;
        });

  // Sort oldest-first so contributions read chronologically (Week 1, Week 2, ...)
  const sortedLinked = [...matchingTrackers].sort((a, b) =>
    String(a.createdAt || '').localeCompare(String(b.createdAt || ''))
  );

  const perStudent: Record<string, AggregatedStudentScoreResult> = {};
  for (const sid of studentIds) {
    let sum = 0;
    const contributions: TrackerContribution[] = [];
    for (const tr of sortedLinked) {
      const trScore = resolveStudentScoreForTracker(tr, sid);
      const grp = findStudentGroupOnTracker(tr, sid);
      sum = roundScore(sum + trScore);
      contributions.push({
        trackerId: tr.id,
        title: tr.title,
        score: trScore,
        maxScore: Number(tr.scoreMax) > 0 ? roundScore(Number(tr.scoreMax)) : 0,
        isDone: isStudentDoneOnTracker(tr, sid),
        ...(grp ? { groupName: grp.name } : {}),
      });
    }
    perStudent[sid] = {
      studentId: sid,
      activeTrackerScore: resolveStudentScoreForTracker(activeTracker, sid),
      totalLinkedScore: sum,
      contributions,
    };
  }

  return { linkedTrackers: sortedLinked, perStudent };
}

function getClassMonthCoeffConfig(
  savedClassCoeff: ClassCoeffDocEntry | null | undefined,
  fallbackSettings: ScoreSettingsDoc | null | undefined
): ClassCoeffConfig {
  const splitByLevel = Boolean(savedClassCoeff?.splitByLevel);
  const levelCoefficients: Record<string, LevelCoeffEntry> =
    savedClassCoeff?.levelCoefficients && typeof savedClassCoeff.levelCoefficients === 'object'
      ? savedClassCoeff.levelCoefficients
      : {};

  if (
    savedClassCoeff &&
    (savedClassCoeff.coefficientType === 'custom' || savedClassCoeff.coefficientType === 'auto')
  ) {
    return {
      coefficientType: savedClassCoeff.coefficientType,
      customMaxScore:
        Number(savedClassCoeff.customMaxScore) > 0 ? Number(savedClassCoeff.customMaxScore) : 250,
      splitByLevel,
      levelCoefficients,
    };
  }
  return {
    coefficientType: fallbackSettings?.coefficientType === 'custom' ? 'custom' : 'auto',
    customMaxScore:
      Number(fallbackSettings?.customMaxScore) > 0 ? Number(fallbackSettings?.customMaxScore) : 250,
    splitByLevel,
    levelCoefficients,
  };
}

function computeCohortCoeff(scoreRows: ScoreRecordData[], cfg: ClassCoeffConfig): number {
  if (cfg.coefficientType === 'custom') {
    const c = (Number(cfg.customMaxScore) || 250) / 50;
    return c > 0 ? c : 1;
  }
  const validTotals = scoreRows
    .map((s) => parseFloat(String(s?.totalScore ?? '')))
    .filter((n) => !isNaN(n) && isFinite(n));
  let maxTotalScore = validTotals.length > 0 ? Math.max(...validTotals) : 0;
  if (maxTotalScore <= 0) maxTotalScore = 50;
  const c = (maxTotalScore + 5) / 50;
  return c > 0 ? c : 1;
}

function calculateGradeAndRemarks(avgNum: number, settings: ScoreSettingsDoc | null | undefined): { grade: string; remarks: string } {
  const avgPercentage = (avgNum / 50) * 100;
  let grade = 'F';
  if (avgPercentage >= (Number(settings?.gradeA) || 90)) grade = 'A';
  else if (avgPercentage >= (Number(settings?.gradeB) || 80)) grade = 'B';
  else if (avgPercentage >= (Number(settings?.gradeC) || 70)) grade = 'C';
  else if (avgPercentage >= (Number(settings?.gradeD) || 60)) grade = 'D';
  else if (avgPercentage >= (Number(settings?.gradeE) || 50)) grade = 'E';

  const remarksMap: Record<string, string> = {
    A: 'ល្អប្រសើរ',
    B: 'ល្អ',
    C: 'ល្អបង្គួរ',
    D: 'មធ្យម',
    E: 'មធ្យម',
    F: 'ខ្សោយ',
  };
  return { grade, remarks: remarksMap[grade] || '' };
}

/**
 * Pure helper that computes updated numeric totals, averages, grades, and remarks
 * across all rows in a class score table after patching `[columnKey]` values.
 */
export function recomputeClassScoreRows(options: {
  classScoreRows: ScoreRecordData[];
  columnKey: string;
  nextValueByScoreId: Record<string, string>;
  activeColumns: ActiveScoreSubjectColumn[];
  classCoeffConfig: ClassCoeffConfig;
  scoreSettings: ScoreSettingsDoc | null | undefined;
  studentMasterById?: Map<string, StudentEntityLike>;
}): Array<{ id: string; nextRow: Record<string, unknown> }> {
  const {
    classScoreRows,
    columnKey,
    nextValueByScoreId,
    activeColumns,
    classCoeffConfig,
    scoreSettings,
    studentMasterById,
  } = options;

  const drafted: ScoreRecordData[] = classScoreRows.map((row) => {
    const rowId = String(row.id || '');
    if (!(rowId in nextValueByScoreId)) return { ...row };
    const updated: ScoreRecordData = { ...row, [columnKey]: nextValueByScoreId[rowId] };
    const { totalScore } = computeNumericTotalForColumns(updated, activeColumns);
    updated.totalScore = totalScore;
    return updated;
  });

  const getRowLevel = (row: ScoreRecordData) => {
    const sid = String(row?.studentId || '').trim();
    const master = studentMasterById?.get(sid);
    return String(row?.level || master?.level || UNASSIGNED_LEVEL_LABEL).trim() || UNASSIGNED_LEVEL_LABEL;
  };

  const results: Array<{ id: string; nextRow: Record<string, unknown> }> = [];
  for (const row of drafted) {
    const rowId = String(row.id || '');
    if (!(rowId in nextValueByScoreId)) continue;
    let cohortRows = drafted;
    let cohortCfg: ClassCoeffConfig = classCoeffConfig;
    if (classCoeffConfig.splitByLevel) {
      const lvl = getRowLevel(row);
      cohortRows = drafted.filter((r) => getRowLevel(r) === lvl);
      const lvlSaved = classCoeffConfig.levelCoefficients?.[lvl];
      if (lvlSaved && (lvlSaved.coefficientType === 'custom' || lvlSaved.coefficientType === 'auto')) {
        cohortCfg = {
          coefficientType: lvlSaved.coefficientType,
          customMaxScore: Number(lvlSaved.customMaxScore) > 0 ? Number(lvlSaved.customMaxScore) : 250,
        };
      }
    }

    const coeff = computeCohortCoeff(cohortRows, cohortCfg);
    if (row.totalScore !== '' && row.totalScore !== undefined && row.totalScore !== null) {
      const avgNum = parseFloat(String(row.totalScore)) / coeff;
      const average = avgNum.toFixed(2).replace(/\.00$/, '');
      const { grade, remarks } = calculateGradeAndRemarks(avgNum, scoreSettings);
      results.push({
        id: String(row.id),
        nextRow: {
          [columnKey]: row[columnKey],
          totalScore: row.totalScore,
          average,
          grade,
          remarks,
        },
      });
    } else {
      results.push({
        id: String(row.id),
        nextRow: {
          [columnKey]: row[columnKey],
          totalScore: '',
          average: '',
          grade: '',
          remarks: '',
        },
      });
    }
  }

  return results;
}

export interface TargetScoreTableInspection {
  classId: string;
  targetMonth: string;
  targetColumnKey: string;
  targetColumnLabel: string;
  tableExists: boolean;
  classScoreRows: ScoreRecordData[];
  scoreRowByStudentId: Record<string, ScoreRecordData>;
  allAvailableColumns: ActiveScoreSubjectColumn[];
  activeColumns: ActiveScoreSubjectColumn[];
  columnConfig: ClassScoreColumnsConfig;
  columnExists: boolean;
  columnEnabled: boolean;
  columnInputMode: 'number' | 'evaluation';
  monthCoeffDoc: MonthCoeffDoc;
  scoreSettings: ScoreSettingsDoc;
}

export async function inspectTargetScoreTable(options: {
  classId: string;
  targetMonth: string;
  targetColumnKey: string;
}): Promise<TargetScoreTableInspection> {
  const { classId, targetMonth, targetColumnKey } = options;
  const [monthRowsRaw, monthCoeffDoc, scoreSettings] = await Promise.all([
    scoreService.getByQuery('month', '==', targetMonth),
    scoreCoefficientService.getById(targetMonth).catch(() => null),
    settingsService.getById('scoreSettings').catch(() => null),
  ]);

  const typedRows = (Array.isArray(monthRowsRaw) ? monthRowsRaw : []) as ScoreRecordData[];
  const classScoreRows = typedRows.filter(
    (s) => String(s?.classId || '') === classId
  );

  const typedSettings = (scoreSettings || {}) as ScoreSettingsDoc;
  const typedMonthCoeff = (monthCoeffDoc || null) as MonthCoeffDoc;
  const classCoeffEntry = typedMonthCoeff?.[classId] as ClassCoeffDocEntry | undefined;

  const globalDefaultCfg = sanitizeGlobalDefaultColumnsConfig(typedSettings?.defaultColumnsConfig);
  const columnConfig = resolveClassColumnsConfig(classCoeffEntry, globalDefaultCfg);
  const allAvailableColumns = getAllAvailableSubjectColumns(columnConfig);
  const activeColumns = getActiveSubjectColumns(columnConfig);

  const matchedCol =
    allAvailableColumns.find((c) => c.key === targetColumnKey) || allAvailableColumns[0];
  const columnEnabled = activeColumns.some((c) => c.key === targetColumnKey);

  const scoreRowByStudentId: Record<string, ScoreRecordData> = {};
  classScoreRows.forEach((r) => {
    const sid = String(r?.studentId || '').trim();
    if (sid) scoreRowByStudentId[sid] = r;
  });

  return {
    classId,
    targetMonth,
    targetColumnKey: matchedCol?.key || targetColumnKey,
    targetColumnLabel: matchedCol?.label || targetColumnKey,
    tableExists: classScoreRows.length > 0,
    classScoreRows,
    scoreRowByStudentId,
    allAvailableColumns,
    activeColumns,
    columnConfig,
    columnExists: allAvailableColumns.some((c) => c.key === targetColumnKey),
    columnEnabled,
    columnInputMode: matchedCol?.inputMode === 'evaluation' ? 'evaluation' : 'number',
    monthCoeffDoc: typedMonthCoeff,
    scoreSettings: typedSettings,
  };
}

export interface SelectableScoreColumn extends ActiveScoreSubjectColumn {
  isEnabled: boolean;
}

export async function loadAvailableScoreColumnsForClassMonth(
  classId: string,
  targetMonth: string
): Promise<SelectableScoreColumn[]> {
  const [monthCoeffDoc, scoreSettings] = await Promise.all([
    targetMonth ? scoreCoefficientService.getById(targetMonth).catch(() => null) : Promise.resolve(null),
    settingsService.getById('scoreSettings').catch(() => null),
  ]);
  const globalDefault = sanitizeGlobalDefaultColumnsConfig(scoreSettings?.defaultColumnsConfig);
  const cfg = resolveClassColumnsConfig(classId ? monthCoeffDoc?.[classId] : null, globalDefault);
  const enabledSet = new Set(cfg.enabledKeys);
  return getAllAvailableSubjectColumns(cfg).map((c) => ({
    ...c,
    isEnabled: c.isLocked || enabledSet.has(c.key),
  }));
}

/**
 * Automatically creates monthly score table rows for a class using active class students
 * and copies prior Morality / Punctuality / Hygiene conduct traits forward (matching scores/page.tsx).
 */
export async function autoCreateScoreTableForClassMonth(options: {
  cls: ClassEntityLike;
  allStudents: StudentEntityLike[];
  targetMonth: string;
  ensureColumnKey?: string;
}): Promise<number> {
  const { cls, allStudents, targetMonth, ensureColumnKey } = options;
  if (!cls?.id || !targetMonth) return 0;

  const activeStudents = getStudentsForClass(cls, allStudents).filter((s) => {
    const st = String(s?.status || '').trim();
    return st !== 'ឈប់រៀន' && st !== 'ឈប់សិក្សា' && st !== 'ព្យួរការសិក្សា';
  }) as StudentEntityLike[];
  if (activeStudents.length === 0) return 0;

  const existingMonthRows = (await scoreService.getByQuery('month', '==', targetMonth)) as ScoreRecordData[] | unknown;
  const existingForClass = (Array.isArray(existingMonthRows) ? existingMonthRows : []).filter(
    (r: ScoreRecordData) => String(r?.classId || '') === cls.id
  );
  const existingStudentIds = new Set(existingForClass.map((r) => String(r?.studentId || '')));

  // Copy latest traits from up to 6 prior months if standard YYYY-MM
  let traitLookup: {
    byStudentId: Map<string, StudentTraitSnapshot>;
    byStudentCode: Map<string, StudentTraitSnapshot>;
  } | null = null;
  let sourceTraitMonth = '';
  const prevMonths = getPreviousMonthCandidates(targetMonth, 6);
  for (const candMonth of prevMonths) {
    try {
      const prevRows = (await scoreService.getByQuery('month', '==', candMonth)) as ScoreRecordData[] | unknown;
      const classPrev = (Array.isArray(prevRows) ? prevRows : []).filter(
        (r: ScoreRecordData) => String(r?.classId || '') === cls.id
      );
      const hasTraits = classPrev.some(
        (r) => r?.morality || r?.punctuality || r?.hygiene
      );
      if (hasTraits) {
        sourceTraitMonth = candMonth;
        traitLookup = buildStudentTraitLookup(classPrev);
        break;
      }
    } catch {
      // ignore single-month fetch errors
    }
  }

  let createdCount = 0;
  for (const st of activeStudents) {
    if (!st?.id || existingStudentIds.has(String(st.id))) continue;
    const snap = traitLookup
      ? findStudentTraitSnapshot(traitLookup, st.id, st.studentId)
      : null;
    await scoreService.add({
      classId: cls.id,
      studentId: st.id,
      month: targetMonth,
      studentIdCode: st.studentId || '',
      fullName: st.fullName || st.name || '',
      gender: st.gender || '',
      morality: snap?.morality || '',
      punctuality: snap?.punctuality || '',
      hygiene: snap?.hygiene || '',
      ...(snap && sourceTraitMonth ? { traitsCopiedFrom: sourceTraitMonth } : {}),
      quiz: '',
      exercise: '',
      speaking: '',
      homework: '',
      test: '',
      totalScore: '',
      average: '',
      rank: '',
      grade: '',
      remarks: '',
    });
    createdCount++;
  }

  if (ensureColumnKey) {
    const [monthCoeffDoc, scoreSettings] = await Promise.all([
      scoreCoefficientService.getById(targetMonth).catch(() => null),
      settingsService.getById('scoreSettings').catch(() => null),
    ]);
    const globalDef = sanitizeGlobalDefaultColumnsConfig(scoreSettings?.defaultColumnsConfig);
    const colCfg = resolveClassColumnsConfig(monthCoeffDoc?.[cls.id], globalDef);
    if (!colCfg.enabledKeys.includes(ensureColumnKey)) {
      const nextEnabled = [...colCfg.enabledKeys, ensureColumnKey];
      const existingClassDoc = monthCoeffDoc?.[cls.id] || {};
      await scoreCoefficientService.update(targetMonth, {
        [cls.id]: {
          ...existingClassDoc,
          columnsConfig: {
            ...colCfg,
            enabledKeys: nextEnabled,
          },
        },
      });
    }
  }

  return createdCount;
}

export async function pushScoresDirectlyToScoreTable(options: {
  inspection: TargetScoreTableInspection;
  valueByScoreRowId: Record<string, string>;
  allStudents: StudentEntityLike[];
  enableColumnIfNeeded: boolean;
}): Promise<{ updatedCount: number }> {
  const { inspection, valueByScoreRowId, allStudents, enableColumnIfNeeded } = options;
  const {
    classId,
    targetMonth,
    targetColumnKey,
    classScoreRows,
    activeColumns,
    allAvailableColumns,
    columnConfig,
    columnEnabled,
    monthCoeffDoc,
    scoreSettings,
  } = inspection;

  let effectiveActiveColumns = activeColumns;
  const existingClassDoc = (monthCoeffDoc?.[classId] || {}) as ClassCoeffDocEntry;
  if (!columnEnabled && enableColumnIfNeeded) {
    const targetCol = allAvailableColumns.find((c) => c.key === targetColumnKey);
    if (targetCol) {
      const nextEnabled = [...columnConfig.enabledKeys, targetColumnKey];
      const nextCfg: ClassScoreColumnsConfig = {
        ...columnConfig,
        enabledKeys: nextEnabled,
      };
      effectiveActiveColumns = getActiveSubjectColumns(nextCfg);
      await scoreCoefficientService.update(targetMonth, {
        [classId]: {
          ...existingClassDoc,
          columnsConfig: nextCfg,
        },
      });
    }
  }

  const studentMasterById = new Map<string, StudentEntityLike>();
  allStudents.forEach((st) => {
    if (st?.id) studentMasterById.set(String(st.id).trim(), st);
  });

  const classCoeffCfg = getClassMonthCoeffConfig(existingClassDoc, scoreSettings);
  const updates = recomputeClassScoreRows({
    classScoreRows,
    columnKey: targetColumnKey,
    nextValueByScoreId: valueByScoreRowId,
    activeColumns: effectiveActiveColumns,
    classCoeffConfig: classCoeffCfg,
    scoreSettings,
    studentMasterById,
  });

  if (updates.length > 0) {
    await Promise.all(updates.map((u) => scoreService.update(u.id, u.nextRow)));
  }

  return { updatedCount: updates.length };
}

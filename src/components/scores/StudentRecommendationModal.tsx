"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { scoreService } from '@/services/db';
import { AppIcon } from '@/components/AppIcons';
import { useConfirm } from '@/components/ConfirmDialog';
import { useIsDarkTheme } from '@/utils/useIsDarkTheme';
import {
  ActiveScoreSubjectColumn,
  TRAIT_EVALUATION_COLUMNS,
  getColumnEvalValue,
  getColumnNumericValue,
  getPreviousMonthCandidates,
  isStandardYearMonth,
  normalizeEvaluationValue,
} from '@/components/scores/scoreColumns';
import { resolveSheetAssetSrc } from './MonthlyResultSheet';
import {
  AutoRecommendationInputRow,
  GROUP_ACCENT_COLORS,
  MAX_RECOMMENDED_CHARS,
  RECOMMENDATION_LEVEL_ORDER,
  RECOMMENDATION_SENTIMENT_META,
  RECOMMENDATION_SENTIMENT_ORDER,
  RecommendationLevelKey,
  RecommendationSentiment,
  RecommendationTemplateBank,
  StudentRecommendationHistoryItem,
  buildSmartAutoRecommendationKh,
  formatMonthKhShort,
  getDefaultRecommendationTemplateBank,
  getPhraseSentimentStyle,
  inferPhraseSentiment,
  makeTemplateItemId,
  mapGradeToLevelKey,
  resolvePhraseSentiment,
  smartAppendPhrase,
  sortPhrasesBySentiment,
} from '@/components/scores/studentRecommendationModel';

export interface RecommendationScoreRecord {
  id: string;
  studentId?: string;
  studentDocId?: string;
  studentIdCode?: string;
  displayStudentCode?: string;
  fullName?: string;
  displayFullName?: string;
  gender?: string;
  displayGender?: string;
  effectiveLevel?: string;
  level?: string;
  classId?: string;
  month?: string;
  totalScore?: number | string | null;
  dynAverage?: number | string | null;
  dynGrade?: string;
  dynRank?: number | string | null;
  dynRemarks?: string;
  recommendation?: string;
  recommendationMode?: 'auto' | 'custom' | string;
  recommendationCopiedFrom?: string;
  recommendationUpdatedAt?: string;
  recommendationUpdatedBy?: string;
  [key: string]: unknown;
}

export interface StudentRecommendationModalProps {
  isOpen: boolean;
  isAdmin?: boolean;
  allStudents?: any[];
  onClose: () => void;
  students: RecommendationScoreRecord[];
  initialScoreId: string | null;
  selectedMonth: string;
  classId: string;
  classNameLabel?: string;
  activeSubjectColumns: ActiveScoreSubjectColumn[];
  templateBank: RecommendationTemplateBank;
  onSaveTemplateBank: (nextBank: RecommendationTemplateBank) => Promise<void>;
  onSaveStudentRecommendation: (
    scoreId: string,
    payload: {
      recommendation: string;
      recommendationMode: 'auto' | 'custom';
      recommendationCopiedFrom?: string;
    }
  ) => Promise<void>;
  actorName?: string;
  attendanceCountsByStudent?: Record<string, { absent: number; permission: number }>;
}

type ModalTab = 'levels' | 'groups' | 'history';
type InsertMode = 'append' | 'replace';

function buildGradeBadgeColor(grade: string): { color: string; bg: string; border: string } {
  const g = String(grade || '').trim().toUpperCase();
  if (g === 'A') return { color: '#059669', bg: 'rgba(5, 150, 105, 0.12)', border: 'rgba(5, 150, 105, 0.35)' };
  if (g === 'B') return { color: '#2563eb', bg: 'rgba(37, 99, 235, 0.12)', border: 'rgba(37, 99, 235, 0.35)' };
  if (g === 'C') return { color: '#7c3aed', bg: 'rgba(124, 58, 237, 0.12)', border: 'rgba(124, 58, 237, 0.35)' };
  if (g === 'D' || g === 'E') return { color: '#d97706', bg: 'rgba(217, 119, 6, 0.12)', border: 'rgba(217, 119, 6, 0.35)' };
  if (g === 'F') return { color: '#dc2626', bg: 'rgba(220, 38, 38, 0.12)', border: 'rgba(220, 38, 38, 0.35)' };
  return { color: '#64748b', bg: 'rgba(100, 116, 139, 0.12)', border: 'rgba(100, 116, 139, 0.3)' };
}

function getStudentEvalRows(
  rec: RecommendationScoreRecord,
  activeSubjectColumns: ActiveScoreSubjectColumn[],
  numericMaxByCol: Map<string, number>
): AutoRecommendationInputRow[] {
  const rows: AutoRecommendationInputRow[] = [];

  activeSubjectColumns.forEach((col) => {
    if (col.inputMode === 'evaluation') {
      const ev = getColumnEvalValue(rec, col.key);
      rows.push({ labelKh: col.label, evaluation: ev, isTrait: false });
    } else {
      const raw = getColumnNumericValue(rec, col.key).trim();
      const parsed = raw ? parseFloat(raw) : NaN;
      const maxVal = numericMaxByCol.get(col.key) || 10;
      let ev = '';
      if (Number.isFinite(parsed) && maxVal > 0) {
        const pct = Math.min(100, (parsed / maxVal) * 100);
        if (pct >= 85) ev = 'ល្អណាស់';
        else if (pct >= 70) ev = 'ល្អ';
        else if (pct >= 50) ev = 'មធ្យម';
        else ev = 'ខ្សោយ';
      }
      rows.push({ labelKh: col.label, evaluation: ev, isTrait: false });
    }
  });

  TRAIT_EVALUATION_COLUMNS.forEach((trait) => {
    const ev = normalizeEvaluationValue(rec[trait.key]);
    rows.push({ labelKh: trait.labelKh, evaluation: ev, isTrait: true });
  });

  return rows;
}

function inferScaleMax(values: number[]): number {
  if (values.length === 0) return 10;
  const maxVal = Math.max(...values);
  if (maxVal <= 10) return 10;
  if (maxVal <= 15) return 15;
  if (maxVal <= 20) return 20;
  if (maxVal <= 25) return 25;
  if (maxVal <= 30) return 30;
  if (maxVal <= 50) return 50;
  if (maxVal <= 100) return 100;
  return maxVal;
}

export default function StudentRecommendationModal({
  isOpen,
  isAdmin = false,
  allStudents = [],
  onClose,
  students,
  initialScoreId,
  selectedMonth,
  classId,
  classNameLabel,
  activeSubjectColumns,
  templateBank,
  onSaveTemplateBank,
  onSaveStudentRecommendation,
  actorName,
  attendanceCountsByStudent,
}: StudentRecommendationModalProps) {
  const confirm = useConfirm();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!isOpen || !mounted) return null;

  return createPortal(
    <StudentRecommendationModalInner
      key={`${classId}_${selectedMonth}_${initialScoreId || 'first'}`}
      isAdmin={isAdmin}
      allStudents={allStudents}
      onClose={onClose}
      students={students}
      initialScoreId={initialScoreId}
      selectedMonth={selectedMonth}
      classId={classId}
      classNameLabel={classNameLabel}
      activeSubjectColumns={activeSubjectColumns}
      templateBank={templateBank}
      onSaveTemplateBank={onSaveTemplateBank}
      onSaveStudentRecommendation={onSaveStudentRecommendation}
      actorName={actorName}
      attendanceCountsByStudent={attendanceCountsByStudent}
      confirmFn={confirm}
    />,
    document.body
  );
}

interface InnerProps extends Omit<StudentRecommendationModalProps, 'isOpen'> {
  confirmFn: (opts: { title?: string; message: string; confirmText?: string; cancelText?: string; variant?: 'danger' | 'warning' | 'info' }) => Promise<boolean>;
}

function StudentRecommendationModalInner({
  isAdmin = false,
  allStudents = [],
  onClose,
  students,
  initialScoreId,
  selectedMonth,
  classId,
  classNameLabel,
  activeSubjectColumns,
  templateBank,
  onSaveTemplateBank,
  onSaveStudentRecommendation,
  attendanceCountsByStudent,
  confirmFn,
}: InnerProps) {
  const initialIndex = useMemo(() => {
    if (!initialScoreId) return 0;
    const found = students.findIndex((s) => s.id === initialScoreId);
    return found >= 0 ? found : 0;
  }, [students, initialScoreId]);

  const [activeIndex, setActiveIndex] = useState<number>(initialIndex);
  const [photoFailedForId, setPhotoFailedForId] = useState<string>('');
  const currentStudent = students[activeIndex] || students[0] || null;

  const currentStudentPhotoSrc = useMemo(() => {
    if (!currentStudent) return '';
    const directPhoto = String(currentStudent.photo || currentStudent.photoLink || '').trim();
    if (directPhoto) return resolveSheetAssetSrc(directPhoto) || '';
    const ids = new Set(
      [
        currentStudent.studentDocId,
        currentStudent.studentId,
        currentStudent.studentIdCode,
        currentStudent.displayStudentCode,
      ]
        .map((v) => String(v || '').trim())
        .filter(Boolean)
    );
    const nameLower = String(currentStudent.displayFullName || currentStudent.fullName || '')
      .trim()
      .toLowerCase();
    const matched = allStudents.find((st) => {
      if (!st) return false;
      const stIds = [st.id, st.studentId, st.studentIdCode]
        .map((v) => String(v || '').trim())
        .filter(Boolean);
      if (stIds.some((id) => ids.has(id))) return true;
      const stName = String(st.fullName || '').trim().toLowerCase();
      return Boolean(nameLower && stName && stName === nameLower);
    });
    const raw = String(matched?.photo || matched?.photoLink || '').trim();
    return raw ? resolveSheetAssetSrc(raw) || '' : '';
  }, [currentStudent, allStudents]);

  const numericMaxByCol = useMemo(() => {
    const map = new Map<string, number>();
    activeSubjectColumns.forEach((col) => {
      if (col.inputMode === 'evaluation') return;
      const vals: number[] = [];
      students.forEach((s) => {
        const raw = getColumnNumericValue(s, col.key).trim();
        const num = raw ? parseFloat(raw) : NaN;
        if (Number.isFinite(num) && num >= 0) vals.push(num);
      });
      map.set(col.key, inferScaleMax(vals));
    });
    return map;
  }, [activeSubjectColumns, students]);

  const getAttendanceForStudent = useCallback(
    (rec: RecommendationScoreRecord | null) => {
      if (!rec || !attendanceCountsByStudent) return { absent: 0, permission: 0 };
      const keys = [
        String(rec.studentDocId || ''),
        String(rec.studentId || ''),
        String(rec.studentIdCode || ''),
      ].filter(Boolean);
      for (const k of keys) {
        if (attendanceCountsByStudent[k]) return attendanceCountsByStudent[k];
      }
      return { absent: 0, permission: 0 };
    },
    [attendanceCountsByStudent]
  );

  const getAutoTextForStudent = useCallback(
    (rec: RecommendationScoreRecord | null) => {
      if (!rec) return '';
      const rows = getStudentEvalRows(rec, activeSubjectColumns, numericMaxByCol);
      const att = getAttendanceForStudent(rec);
      return buildSmartAutoRecommendationKh({
        rows,
        grade: String(rec.dynGrade || ''),
        absentCount: att.absent,
        permissionCount: att.permission,
        studentName: String(rec.displayFullName || rec.fullName || ''),
      });
    },
    [activeSubjectColumns, numericMaxByCol, getAttendanceForStudent]
  );

  const [draftText, setDraftText] = useState<string>(() => {
    if (!currentStudent) return '';
    if (currentStudent.recommendationMode === 'custom' && typeof currentStudent.recommendation === 'string') {
      return currentStudent.recommendation;
    }
    if (typeof currentStudent.recommendation === 'string' && currentStudent.recommendation.trim()) {
      return currentStudent.recommendation;
    }
    return getAutoTextForStudent(currentStudent);
  });

  const [draftMode, setDraftMode] = useState<'auto' | 'custom'>(() => {
    if (!currentStudent) return 'auto';
    if (currentStudent.recommendationMode === 'custom' && String(currentStudent.recommendation || '').trim()) {
      return 'custom';
    }
    return 'auto';
  });

  const [copiedFromMonth, setCopiedFromMonth] = useState<string>(
    () => String(currentStudent?.recommendationCopiedFrom || '')
  );

  const [isDirty, setIsDirty] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string>('');
  const [activeTab, setActiveTab] = useState<ModalTab>('groups');
  const [insertMode, setInsertMode] = useState<InsertMode>('append');

  // Level templates filter
  const [selectedLevelKey, setSelectedLevelKey] = useState<RecommendationLevelKey>(() =>
    mapGradeToLevelKey(String(currentStudent?.dynGrade || ''))
  );

  // Phrase groups filter (default to all groups)
  const isDark = useIsDarkTheme();
  const [selectedGroupId, setSelectedGroupId] = useState<string>('ALL');
  const [sentimentFilter, setSentimentFilter] = useState<'ALL' | RecommendationSentiment>('ALL');
  const [isGroupDropdownOpen, setIsGroupDropdownOpen] = useState<boolean>(false);
  const groupDropdownRef = useRef<HTMLDivElement | null>(null);
  const [phraseSearch, setPhraseSearch] = useState<string>('');
  const [isMobile, setIsMobile] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(max-width: 767px)');
    const sync = () => setIsMobile(mq.matches);
    sync();
    if (mq.addEventListener) {
      mq.addEventListener('change', sync);
      return () => mq.removeEventListener('change', sync);
    }
    mq.addListener(sync);
    return () => mq.removeListener(sync);
  }, []);

  useEffect(() => {
    if (!isGroupDropdownOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (groupDropdownRef.current && !groupDropdownRef.current.contains(e.target as Node)) {
        setIsGroupDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, [isGroupDropdownOpen]);

  // Template management state
  const [manageMode, setManageMode] = useState<boolean>(false);
  const [isSavingTemplates, setIsSavingTemplates] = useState<boolean>(false);
  const [newLevelTplText, setNewLevelTplText] = useState<string>('');
  const [editingLevelItemId, setEditingLevelItemId] = useState<string | null>(null);
  const [editingLevelItemText, setEditingLevelItemText] = useState<string>('');

  const [newGroupName, setNewGroupName] = useState<string>('');
  const [newGroupColor, setNewGroupColor] = useState<string>(GROUP_ACCENT_COLORS[0]);
  const [editingGroupId, setEditingGroupId] = useState<string | null>(null);
  const [editingGroupName, setEditingGroupName] = useState<string>('');
  const [newPhraseByGroup, setNewPhraseByGroup] = useState<Record<string, string>>({});
  const [newPhraseSentimentByGroup, setNewPhraseSentimentByGroup] = useState<
    Record<string, 'auto' | RecommendationSentiment>
  >({});
  const [editingPhraseKey, setEditingPhraseKey] = useState<string | null>(null);
  const [editingPhraseText, setEditingPhraseText] = useState<string>('');
  const [editingPhraseSentiment, setEditingPhraseSentiment] =
    useState<RecommendationSentiment>('neutral');

  // Previous months history cache (fetched once per modal open)
  const [priorMonthRows, setPriorMonthRows] = useState<Array<{ month: string; rows: RecommendationScoreRecord[] }>>([]);
  const [isLoadingHistory, setIsLoadingHistory] = useState<boolean>(false);
  const historyLoadedRef = useRef(false);

  // Hydrate draft when switching student
  const loadStudentDraft = useCallback(
    (rec: RecommendationScoreRecord | null) => {
      if (!rec) return;
      const isCustom = rec.recommendationMode === 'custom' && String(rec.recommendation || '').trim().length > 0;
      const initialText = isCustom
        ? String(rec.recommendation || '')
        : String(rec.recommendation || '').trim() || getAutoTextForStudent(rec);
      setDraftText(initialText);
      setDraftMode(isCustom ? 'custom' : 'auto');
      setCopiedFromMonth(String(rec.recommendationCopiedFrom || ''));
      setSelectedLevelKey(mapGradeToLevelKey(String(rec.dynGrade || '')));
      setIsDirty(false);
      setStatusMessage('');
    },
    [getAutoTextForStudent]
  );

  // Fetch up to 6 prior standard months for history & copy
  useEffect(() => {
    if (historyLoadedRef.current) return;
    historyLoadedRef.current = true;
    let cancelled = false;

    const loadHistory = async () => {
      if (!isStandardYearMonth(selectedMonth)) return;
      setIsLoadingHistory(true);
      try {
        const candidates = getPreviousMonthCandidates(selectedMonth, 6);
        const results = await Promise.all(
          candidates.map(async (m) => {
            try {
              const rows = await scoreService.getByQuery('month', '==', m);
              const classRows = (Array.isArray(rows) ? rows : []).filter(
                (r: any) => !classId || r?.classId === classId
              );
              return { month: m, rows: classRows as RecommendationScoreRecord[] };
            } catch {
              return { month: m, rows: [] as RecommendationScoreRecord[] };
            }
          })
        );
        if (!cancelled) {
          setPriorMonthRows(results.filter((item) => item.rows.length > 0));
        }
      } finally {
        if (!cancelled) setIsLoadingHistory(false);
      }
    };

    void loadHistory();
    return () => {
      cancelled = true;
    };
  }, [selectedMonth, classId]);

  const currentHistory: StudentRecommendationHistoryItem[] = useMemo(() => {
    if (!currentStudent) return [];
    const targetIds = new Set(
      [
        currentStudent.studentDocId,
        currentStudent.studentId,
        currentStudent.studentIdCode,
        currentStudent.displayStudentCode,
      ]
        .map((v) => String(v || '').trim())
        .filter(Boolean)
    );
    const targetName = String(currentStudent.displayFullName || currentStudent.fullName || '')
      .trim()
      .toLowerCase();

    const out: StudentRecommendationHistoryItem[] = [];
    priorMonthRows.forEach(({ month, rows }) => {
      const match = rows.find((r) => {
        const rIds = [r.studentDocId, r.studentId, r.studentIdCode]
          .map((v) => String(v || '').trim())
          .filter(Boolean);
        if (rIds.some((id) => targetIds.has(id))) return true;
        const rName = String(r.fullName || '').trim().toLowerCase();
        return Boolean(targetName && rName && rName === targetName);
      });
      if (!match) return;
      const recText = String(match.recommendation || '').trim();
      if (!recText) return;
      const avgVal = match.dynAverage ?? match.average;
      out.push({
        month,
        scoreId: match.id,
        recommendation: recText,
        recommendationMode: typeof match.recommendationMode === 'string' ? match.recommendationMode : undefined,
        grade: String(match.dynGrade || match.grade || ''),
        averageDisplay: avgVal !== undefined && avgVal !== null && String(avgVal).trim() ? String(avgVal) : '',
        rank: typeof match.dynRank === 'number' ? match.dynRank : typeof match.rank === 'number' ? match.rank : null,
      });
    });
    return out;
  }, [currentStudent, priorMonthRows]);

  const currentEvalRows = useMemo(
    () => (currentStudent ? getStudentEvalRows(currentStudent, activeSubjectColumns, numericMaxByCol) : []),
    [currentStudent, activeSubjectColumns, numericMaxByCol]
  );

  const weakSubjects = useMemo(
    () => currentEvalRows.filter((r) => !r.isTrait && r.evaluation === 'ខ្សោយ').map((r) => r.labelKh),
    [currentEvalRows]
  );
  const fairSubjects = useMemo(
    () => currentEvalRows.filter((r) => !r.isTrait && r.evaluation === 'មធ្យម').map((r) => r.labelKh),
    [currentEvalRows]
  );
  const currentAttendance = getAttendanceForStudent(currentStudent);
  const studentGrade = String(currentStudent?.dynGrade || '').trim();
  const gradeStyle = buildGradeBadgeColor(studentGrade);

  const applyTemplateText = (text: string, forcedMode?: InsertMode, sourceMonth?: string) => {
    const modeToUse = forcedMode || insertMode;
    const next =
      modeToUse === 'replace'
        ? text.trim()
        : smartAppendPhrase(draftText, text);
    setDraftText(next);
    setDraftMode('custom');
    setCopiedFromMonth(sourceMonth || '');
    setIsDirty(true);
    setStatusMessage(
      modeToUse === 'replace' ? 'បានជំនួសមតិរួចរាល់' : 'បានបន្ថែមមតិចូលប្រអប់'
    );
  };

  const handleRegenerateAuto = () => {
    const autoText = getAutoTextForStudent(currentStudent);
    if (!autoText) {
      setStatusMessage('មិនទាន់មានពិន្ទុ ឬការវាយតម្លៃមុខវិជ្ជាណាមួយសម្រាប់បង្កើតមតិស្វ័យប្រវត្តិទេ');
      return;
    }
    setDraftText(autoText);
    setDraftMode('auto');
    setCopiedFromMonth('');
    setIsDirty(true);
    setStatusMessage('បានបង្កើតមតិស្វ័យប្រវត្តិឡើងវិញតាមពិន្ទុ & ការវាយតម្លៃដែលមាន');
  };

  const handleResetToAutoAndSave = async () => {
    if (!currentStudent) return;
    setIsSaving(true);
    try {
      const autoText = getAutoTextForStudent(currentStudent);
      await onSaveStudentRecommendation(currentStudent.id, {
        recommendation: '',
        recommendationMode: 'auto',
        recommendationCopiedFrom: '',
      });
      setDraftText(autoText);
      setDraftMode('auto');
      setCopiedFromMonth('');
      setIsDirty(false);
      setStatusMessage('បានត្រឡប់ទៅប្រើមតិស្វ័យប្រវត្តិវិញ');
    } finally {
      setIsSaving(false);
    }
  };

  const handleSave = async (andNext = false) => {
    if (!currentStudent) return;
    setIsSaving(true);
    try {
      const cleaned = draftText.trim();
      const effectiveMode: 'auto' | 'custom' =
        !cleaned ? 'auto' : draftMode;
      await onSaveStudentRecommendation(currentStudent.id, {
        recommendation: effectiveMode === 'custom' ? cleaned : '',
        recommendationMode: effectiveMode,
        recommendationCopiedFrom: effectiveMode === 'custom' ? copiedFromMonth : '',
      });
      setIsDirty(false);
      setStatusMessage('បានរក្សាទុកមតិណែនាំរួចរាល់!');
      if (andNext && activeIndex < students.length - 1) {
        const nextIdx = activeIndex + 1;
        setActiveIndex(nextIdx);
        loadStudentDraft(students[nextIdx]);
      }
    } finally {
      setIsSaving(false);
    }
  };

  const switchStudent = async (targetIdx: number) => {
    if (targetIdx < 0 || targetIdx >= students.length || targetIdx === activeIndex) return;
    if (isDirty) {
      const ok = await confirmFn({
        title: 'មិនទាន់បានរក្សាទុក',
        message: 'អ្នកមានការកែប្រែមតិណែនាំដែលមិនទាន់បានរក្សាទុក។ តើចង់ប្ដូរទៅសិស្សផ្សេងដោយមិនរក្សាទុកឬ?',
        confirmText: 'ប្ដូរសិស្ស',
        cancelText: 'ត្រឡប់វិញ',
      });
      if (!ok) return;
    }
    setActiveIndex(targetIdx);
    loadStudentDraft(students[targetIdx]);
  };

  // Escape key closes cleanly
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  // Template management CRUD helpers
  const persistBank = async (nextBank: RecommendationTemplateBank, msg: string) => {
    setIsSavingTemplates(true);
    try {
      await onSaveTemplateBank(nextBank);
      setStatusMessage(msg);
    } finally {
      setIsSavingTemplates(false);
    }
  };

  const handleAddLevelTemplate = async () => {
    const t = newLevelTplText.trim();
    if (!t) return;
    const nextBank: RecommendationTemplateBank = {
      ...templateBank,
      levelTemplates: {
        ...templateBank.levelTemplates,
        [selectedLevelKey]: [
          ...(templateBank.levelTemplates[selectedLevelKey] || []),
          { id: makeTemplateItemId(`lvl_${selectedLevelKey}`), text: t },
        ],
      },
    };
    setNewLevelTplText('');
    await persistBank(nextBank, 'បានបន្ថែមគម្រូមតិថ្មី');
  };

  const handleSaveLevelItemEdit = async (itemId: string) => {
    if (!isAdmin) return;
    const t = editingLevelItemText.trim();
    if (!t) return;
    const nextBank: RecommendationTemplateBank = {
      ...templateBank,
      levelTemplates: {
        ...templateBank.levelTemplates,
        [selectedLevelKey]: (templateBank.levelTemplates[selectedLevelKey] || []).map((it) =>
          it.id === itemId ? { ...it, text: t } : it
        ),
      },
    };
    setEditingLevelItemId(null);
    setEditingLevelItemText('');
    await persistBank(nextBank, 'បានកែគម្រូមតិរួចរាល់');
  };

  const handleDeleteLevelItem = async (itemId: string) => {
    if (!isAdmin) return;
    const ok = await confirmFn({
      title: 'លុបគម្រូមតិ',
      message: 'តើអ្នកពិតជាចង់លុបគម្រូមតិនេះមែនទេ?',
      confirmText: 'លុប',
      cancelText: 'បោះបង់',
      variant: 'danger',
    });
    if (!ok) return;
    const nextBank: RecommendationTemplateBank = {
      ...templateBank,
      levelTemplates: {
        ...templateBank.levelTemplates,
        [selectedLevelKey]: (templateBank.levelTemplates[selectedLevelKey] || []).filter(
          (it) => it.id !== itemId
        ),
      },
    };
    await persistBank(nextBank, 'បានលុបគម្រូមតិរួចរាល់');
  };

  const handleAddGroup = async () => {
    const labelKh = newGroupName.trim();
    if (!labelKh) return;
    const newId = makeTemplateItemId('grp');
    const nextBank: RecommendationTemplateBank = {
      ...templateBank,
      phraseGroups: [
        ...templateBank.phraseGroups,
        { id: newId, labelKh, color: newGroupColor, phrases: [] },
      ],
    };
    setNewGroupName('');
    setNewGroupColor(GROUP_ACCENT_COLORS[(templateBank.phraseGroups.length + 1) % GROUP_ACCENT_COLORS.length]);
    setSelectedGroupId(newId);
    await persistBank(nextBank, 'បានបន្ថែមក្រុមមតិថ្មី');
  };

  const handleSaveGroupRename = async (groupId: string) => {
    if (!isAdmin) return;
    const name = editingGroupName.trim();
    if (!name) return;
    const nextBank: RecommendationTemplateBank = {
      ...templateBank,
      phraseGroups: templateBank.phraseGroups.map((g) =>
        g.id === groupId ? { ...g, labelKh: name } : g
      ),
    };
    setEditingGroupId(null);
    setEditingGroupName('');
    await persistBank(nextBank, 'បានកែឈ្មោះក្រុមរួចរាល់');
  };

  const handleDeleteGroup = async (groupId: string, labelKh: string) => {
    if (!isAdmin) return;
    const ok = await confirmFn({
      title: 'លុបក្រុមមតិ',
      message: `តើអ្នកពិតជាចង់លុបក្រុម "${labelKh}" និងឃ្លាទាំងអស់ក្នុងក្រុមនេះមែនទេ?`,
      confirmText: 'លុបក្រុម',
      cancelText: 'បោះបង់',
      variant: 'danger',
    });
    if (!ok) return;
    const nextBank: RecommendationTemplateBank = {
      ...templateBank,
      phraseGroups: templateBank.phraseGroups.filter((g) => g.id !== groupId),
    };
    if (selectedGroupId === groupId) setSelectedGroupId('ALL');
    await persistBank(nextBank, 'បានលុបក្រុមមតិរួចរាល់');
  };

  const handleAddPhrase = async (groupId: string) => {
    const text = String(newPhraseByGroup[groupId] || '').trim();
    if (!text) return;
    const chosenMode = newPhraseSentimentByGroup[groupId] || 'auto';
    const sentiment: RecommendationSentiment =
      chosenMode === 'auto' ? inferPhraseSentiment(text) : chosenMode;
    const nextBank: RecommendationTemplateBank = {
      ...templateBank,
      phraseGroups: templateBank.phraseGroups.map((g) =>
        g.id === groupId
          ? {
              ...g,
              phrases: [
                ...g.phrases,
                { id: makeTemplateItemId('ph'), text, sentiment },
              ],
            }
          : g
      ),
    };
    setNewPhraseByGroup((prev) => ({ ...prev, [groupId]: '' }));
    setNewPhraseSentimentByGroup((prev) => ({ ...prev, [groupId]: 'auto' }));
    await persistBank(nextBank, 'បានបន្ថែមឃ្លាមតិថ្មី');
  };

  const handleSavePhraseEdit = async (groupId: string, phraseId: string) => {
    if (!isAdmin) return;
    const text = editingPhraseText.trim();
    if (!text) return;
    const nextBank: RecommendationTemplateBank = {
      ...templateBank,
      phraseGroups: templateBank.phraseGroups.map((g) =>
        g.id === groupId
          ? {
              ...g,
              phrases: g.phrases.map((p) =>
                p.id === phraseId
                  ? { ...p, text, sentiment: editingPhraseSentiment }
                  : p
              ),
            }
          : g
      ),
    };
    setEditingPhraseKey(null);
    setEditingPhraseText('');
    await persistBank(nextBank, 'បានកែឃ្លាមតិរួចរាល់');
  };

  const handleDeletePhrase = async (groupId: string, phraseId: string) => {
    if (!isAdmin) return;
    const nextBank: RecommendationTemplateBank = {
      ...templateBank,
      phraseGroups: templateBank.phraseGroups.map((g) =>
        g.id === groupId
          ? { ...g, phrases: g.phrases.filter((p) => p.id !== phraseId) }
          : g
      ),
    };
    await persistBank(nextBank, 'បានលុបឃ្លាមតិ');
  };

  const handleResetTemplatesToDefault = async () => {
    if (!isAdmin) return;
    const ok = await confirmFn({
      title: 'ស្ដារគម្រូដើមឡើងវិញ',
      message: 'តើអ្នកចង់ស្ដារក្រុម និងគម្រូមតិស្រាប់ៗទាំងអស់ទៅជាលំនាំដើមវិញមែនទេ? ឃ្លាដែលបានបន្ថែមថ្មីនឹងត្រូវជំនួស។',
      confirmText: 'ស្ដារដើម',
      cancelText: 'បោះបង់',
      variant: 'danger',
    });
    if (!ok) return;
    await persistBank(getDefaultRecommendationTemplateBank(), 'បានស្ដារគម្រូមតិដើមឡើងវិញ');
  };

  const activeGroupObj = useMemo(
    () =>
      selectedGroupId === 'ALL'
        ? null
        : templateBank.phraseGroups.find((g) => g.id === selectedGroupId) || null,
    [selectedGroupId, templateBank.phraseGroups]
  );

  const cycleGroup = (dir: -1 | 1) => {
    const groups = templateBank.phraseGroups;
    if (groups.length === 0) return;
    const order = ['ALL', ...groups.map((g) => g.id)];
    const curIdx = order.indexOf(selectedGroupId);
    const nextIdx = (curIdx < 0 ? 0 : curIdx + dir + order.length) % order.length;
    setSelectedGroupId(order[nextIdx]);
  };

  const totalPhraseCount = useMemo(
    () => templateBank.phraseGroups.reduce((acc, g) => acc + g.phrases.length, 0),
    [templateBank.phraseGroups]
  );

  const scopedPhraseGroups = useMemo(() => {
    const q = phraseSearch.trim().toLowerCase();
    // Auto-search across all groups when query is entered so users never miss a phrase
    const baseGroups = q
      ? templateBank.phraseGroups
      : templateBank.phraseGroups.filter((g) => selectedGroupId === 'ALL' || g.id === selectedGroupId);
    return baseGroups.map((g) => ({
      ...g,
      phrases: sortPhrasesBySentiment(
        q
          ? g.phrases.filter(
              (p) =>
                p.text.toLowerCase().includes(q) || g.labelKh.toLowerCase().includes(q)
            )
          : g.phrases
      ),
    }));
  }, [templateBank.phraseGroups, selectedGroupId, phraseSearch]);

  const sentimentCounts = useMemo(() => {
    const counts = { ALL: 0, positive: 0, neutral: 0, negative: 0 };
    scopedPhraseGroups.forEach((g) => {
      g.phrases.forEach((p) => {
        const s = resolvePhraseSentiment(p);
        counts.ALL += 1;
        counts[s] += 1;
      });
    });
    return counts;
  }, [scopedPhraseGroups]);

  const filteredPhraseGroups = useMemo(() => {
    const q = phraseSearch.trim();
    return scopedPhraseGroups
      .map((g) => ({
        ...g,
        phrases:
          sentimentFilter === 'ALL'
            ? g.phrases
            : g.phrases.filter((p) => resolvePhraseSentiment(p) === sentimentFilter),
      }))
      .filter((g) => manageMode || (!q && sentimentFilter === 'ALL') || g.phrases.length > 0);
  }, [scopedPhraseGroups, sentimentFilter, phraseSearch, manageMode]);

  const charCount = draftText.trim().length;
  const isTooLong = charCount > MAX_RECOMMENDED_CHARS;

  if (!currentStudent) return null;

  const displayName = String(currentStudent.displayFullName || currentStudent.fullName || '');
  const displayCode = String(currentStudent.displayStudentCode || currentStudent.studentIdCode || '');
  const displayLevel = String(currentStudent.effectiveLevel || currentStudent.level || '');
  const studentMappedLevelKey = mapGradeToLevelKey(studentGrade);

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9999,
        background: 'rgba(15, 23, 42, 0.62)',
        backdropFilter: 'blur(3px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '0.75rem',
      }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        style={{
          width: 'min(1080px, 98vw)',
          maxHeight: '94vh',
          display: 'flex',
          flexDirection: 'column',
          borderRadius: '14px',
          background: 'var(--modal-bg, #ffffff)',
          color: 'var(--text-primary)',
          borderWidth: '1px',
          borderStyle: 'solid',
          borderColor: 'var(--border-color)',
          boxShadow: '0 24px 64px rgba(15, 23, 42, 0.28)',
          overflow: 'hidden',
        }}
      >
        {/* Header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.75rem',
            padding: '0.75rem 1rem',
            background: 'linear-gradient(135deg, rgba(37,99,235,0.08) 0%, rgba(124,58,237,0.08) 100%)',
            borderWidth: '0 0 1px 0',
            borderStyle: 'solid',
            borderColor: 'var(--border-color)',
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', minWidth: 0 }}>
            <span
              style={{
                width: '34px',
                height: '34px',
                borderRadius: '10px',
                background: 'rgba(37, 99, 235, 0.14)',
                color: '#2563eb',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <AppIcon name="message-square" size={18} strokeWidth={2.2} />
            </span>
            <div style={{ minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                <span style={{ fontWeight: 800, fontSize: '0.98rem' }}>
                  មតិណែនាំសិស្ស (Recommendation)
                </span>
                <span
                  style={{
                    fontSize: '0.72rem',
                    fontWeight: 700,
                    padding: '0.12rem 0.48rem',
                    borderRadius: '999px',
                    background: 'rgba(37, 99, 235, 0.12)',
                    color: '#2563eb',
                  }}
                >
                  {formatMonthKhShort(selectedMonth)}
                </span>
                {classNameLabel && (
                  <span style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
                    {classNameLabel}
                  </span>
                )}
              </div>
              <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', marginTop: '0.1rem' }}>
                សិស្សទី {activeIndex + 1} / {students.length} — កែនៅទីនេះ ភ្ជាប់ស្វ័យប្រវត្តិទៅសន្លឹកពិន្ទុ A5
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
            <button
              type="button"
              disabled={activeIndex <= 0}
              onClick={() => void switchStudent(activeIndex - 1)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.2rem',
                padding: '0.32rem 0.6rem',
                borderRadius: '8px',
                borderWidth: '1px',
                borderStyle: 'solid',
                borderColor: 'var(--border-color)',
                background: 'var(--bg-secondary)',
                color: activeIndex <= 0 ? 'var(--text-secondary)' : 'var(--text-primary)',
                opacity: activeIndex <= 0 ? 0.5 : 1,
                fontSize: '0.75rem',
                fontWeight: 700,
                cursor: activeIndex <= 0 ? 'not-allowed' : 'pointer',
              }}
            >
              <AppIcon name="chevron-left" size={14} />
              <span>មុន</span>
            </button>
            <button
              type="button"
              disabled={activeIndex >= students.length - 1}
              onClick={() => void switchStudent(activeIndex + 1)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.2rem',
                padding: '0.32rem 0.6rem',
                borderRadius: '8px',
                borderWidth: '1px',
                borderStyle: 'solid',
                borderColor: 'var(--border-color)',
                background: 'var(--bg-secondary)',
                color: activeIndex >= students.length - 1 ? 'var(--text-secondary)' : 'var(--text-primary)',
                opacity: activeIndex >= students.length - 1 ? 0.5 : 1,
                fontSize: '0.75rem',
                fontWeight: 700,
                cursor: activeIndex >= students.length - 1 ? 'not-allowed' : 'pointer',
              }}
            >
              <span>បន្ទាប់</span>
              <AppIcon name="chevron-right" size={14} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="បិទ"
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '8px',
                borderWidth: '1px',
                borderStyle: 'solid',
                borderColor: 'var(--border-color)',
                background: 'var(--bg-secondary)',
                color: 'var(--text-primary)',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
              }}
            >
              <AppIcon name="x" size={16} />
            </button>
          </div>
        </div>

        {/* Body — desktop sticky 2-column grid, mobile single scroll with frozen summary+editor */}
        <div
          style={
            isMobile
              ? {
                  flex: 1,
                  overflowY: 'auto',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.65rem',
                  padding: '0 0.75rem 0.75rem 0.75rem',
                  position: 'relative',
                }
              : {
                  flex: 1,
                  overflowY: 'auto',
                  padding: '0.9rem 1rem',
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 380px), 1fr))',
                  gap: '0.95rem',
                  alignItems: 'start',
                }
          }
        >
          {/* Left Column: Student Summary + Editor (frozen on scroll) + Quick History Preview */}
          <div
            style={
              isMobile
                ? { display: 'contents' }
                : {
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.75rem',
                    minWidth: 0,
                    position: 'sticky',
                    top: 0,
                  }
            }
          >
            {/* Frozen Top Block: Student Summary Card + Active Editor */}
            <div
              style={
                isMobile
                  ? {
                      position: 'sticky',
                      top: 0,
                      zIndex: 30,
                      background: 'var(--modal-bg, #ffffff)',
                      margin: '0 -0.75rem',
                      padding: '0.6rem 0.75rem 0.55rem 0.75rem',
                      borderWidth: '0 0 1px 0',
                      borderStyle: 'solid',
                      borderColor: 'var(--border-color)',
                      boxShadow: '0 6px 14px rgba(15, 23, 42, 0.08)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '0.5rem',
                    }
                  : {
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '0.75rem',
                      minWidth: 0,
                    }
              }
            >
            {/* Student Summary Card */}
            <div
              style={{
                padding: isMobile ? '0.52rem 0.65rem' : '0.7rem 0.85rem',
                borderRadius: '11px',
                background: 'var(--bg-secondary)',
                borderWidth: '1px',
                borderStyle: 'solid',
                borderColor: 'var(--border-color)',
                display: 'flex',
                flexDirection: 'column',
                gap: isMobile ? '0.32rem' : '0.45rem',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.55rem', flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', minWidth: 0 }}>
                  {currentStudentPhotoSrc && photoFailedForId !== currentStudent.id ? (
                    <img
                      src={currentStudentPhotoSrc}
                      alt={displayName}
                      onError={() => setPhotoFailedForId(currentStudent.id)}
                      style={{
                        width: '44px',
                        height: '44px',
                        borderRadius: '10px',
                        objectFit: 'cover',
                        objectPosition: 'center top',
                        borderWidth: '1.5px',
                        borderStyle: 'solid',
                        borderColor: 'var(--border-color)',
                        background: 'var(--modal-bg, #ffffff)',
                        flexShrink: 0,
                      }}
                    />
                  ) : (
                    <div
                      style={{
                        width: '44px',
                        height: '44px',
                        borderRadius: '10px',
                        background: 'linear-gradient(135deg, rgba(37,99,235,0.16), rgba(124,58,237,0.18))',
                        color: '#2563eb',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontWeight: 800,
                        fontSize: '0.95rem',
                        borderWidth: '1px',
                        borderStyle: 'solid',
                        borderColor: 'rgba(37, 99, 235, 0.25)',
                        flexShrink: 0,
                      }}
                    >
                      {displayName.trim().slice(0, 1) || '?'}
                    </div>
                  )}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.16rem', minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                      <span style={{ fontWeight: 800, fontSize: '0.96rem' }}>{displayName}</span>
                      {displayLevel && (
                        <span
                          style={{
                            fontSize: '0.68rem',
                            fontWeight: 700,
                            padding: '0.08rem 0.42rem',
                            borderRadius: '999px',
                            background: 'rgba(59, 130, 246, 0.1)',
                            color: '#2563eb',
                          }}
                        >
                          {displayLevel}
                        </span>
                      )}
                    </div>
                    {displayCode && (
                      <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
                        អត្តលេខ៖ {displayCode}
                      </span>
                    )}
                  </div>
                </div>
                <span
                  style={{
                    fontSize: '0.76rem',
                    fontWeight: 800,
                    padding: '0.16rem 0.56rem',
                    borderRadius: '999px',
                    background: gradeStyle.bg,
                    color: gradeStyle.color,
                    borderWidth: '1px',
                    borderStyle: 'solid',
                    borderColor: gradeStyle.border,
                  }}
                >
                  និទ្ទេស {studentGrade || '-'}
                </span>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap', fontSize: '0.76rem' }}>
                <span>
                  មធ្យមភាគ៖{' '}
                  <strong style={{ color: '#2563eb' }}>{currentStudent.dynAverage || '-'}</strong>
                </span>
                <span>
                  ចំណាត់ថ្នាក់៖{' '}
                  <strong style={{ color: '#d97706' }}>{currentStudent.dynRank || '-'}</strong>
                </span>
                <span>
                  មូលវិចារណ៍៖{' '}
                  <strong>{currentStudent.dynRemarks || '-'}</strong>
                </span>
                {currentAttendance.absent > 0 && (
                  <span style={{ color: '#dc2626', fontWeight: 700 }}>
                    អវត្តមានឥតច្បាប់៖ {currentAttendance.absent} ដង
                  </span>
                )}
              </div>

              {(weakSubjects.length > 0 || fairSubjects.length > 0) && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.32rem', paddingTop: '0.15rem' }}>
                  {weakSubjects.map((lbl) => (
                    <span
                      key={`weak_${lbl}`}
                      style={{
                        fontSize: '0.68rem',
                        fontWeight: 700,
                        padding: '0.1rem 0.42rem',
                        borderRadius: '999px',
                        background: 'rgba(220, 38, 38, 0.1)',
                        color: '#dc2626',
                      }}
                    >
                      ខ្សោយ៖ {lbl}
                    </span>
                  ))}
                  {fairSubjects.map((lbl) => (
                    <span
                      key={`fair_${lbl}`}
                      style={{
                        fontSize: '0.68rem',
                        fontWeight: 700,
                        padding: '0.1rem 0.42rem',
                        borderRadius: '999px',
                        background: 'rgba(217, 119, 6, 0.1)',
                        color: '#d97706',
                      }}
                    >
                      មធ្យម៖ {lbl}
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Editor Box */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '0.82rem', fontWeight: 800 }}>អត្ថបទមតិណែនាំ</span>
                  <span
                    style={{
                      fontSize: '0.68rem',
                      fontWeight: 700,
                      padding: '0.1rem 0.45rem',
                      borderRadius: '999px',
                      background:
                        draftMode === 'custom'
                          ? 'rgba(5, 150, 105, 0.12)'
                          : 'rgba(100, 116, 139, 0.14)',
                      color: draftMode === 'custom' ? '#059669' : 'var(--text-secondary)',
                    }}
                  >
                    {draftMode === 'custom'
                      ? copiedFromMonth
                        ? `កូពីពី ${formatMonthKhShort(copiedFromMonth)}`
                        : 'កែផ្ទាល់ (Custom)'
                      : 'ស្វ័យប្រវត្តិ (Auto)'}
                  </span>
                </div>

                {/* Insert mode switch */}
                <div
                  style={{
                    display: 'inline-flex',
                    borderRadius: '7px',
                    borderWidth: '1px',
                    borderStyle: 'solid',
                    borderColor: 'var(--border-color)',
                    overflow: 'hidden',
                    background: 'var(--bg-secondary)',
                  }}
                >
                  {(
                    [
                      ['append', 'បន្ថែមត'],
                      ['replace', 'ជំនួស'],
                    ] as const
                  ).map(([mk, mlbl], idx) => (
                    <button
                      key={mk}
                      type="button"
                      onClick={() => setInsertMode(mk)}
                      style={{
                        padding: '0.2rem 0.5rem',
                        borderWidth: idx === 0 ? '0 1px 0 0' : '0',
                        borderStyle: 'solid',
                        borderColor: 'var(--border-color)',
                        background: insertMode === mk ? '#2563eb' : 'transparent',
                        color: insertMode === mk ? '#ffffff' : 'var(--text-secondary)',
                        fontSize: '0.7rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      {mlbl}
                    </button>
                  ))}
                </div>
              </div>

              <textarea
                rows={isMobile ? 3 : 6}
                value={draftText}
                onChange={(e) => {
                  setDraftText(e.target.value);
                  setDraftMode('custom');
                  setCopiedFromMonth('');
                  setIsDirty(true);
                }}
                placeholder="វាយមតិណែនាំ ឬចុចជ្រើសពីគម្រូស្រាប់ៗ/មតិជាក្រុមនៅខាងស្ដាំ..."
                style={{
                  width: '100%',
                  padding: isMobile ? '0.5rem 0.65rem' : '0.68rem 0.78rem',
                  borderRadius: '10px',
                  borderWidth: '1.5px',
                  borderStyle: 'solid',
                  borderColor: isTooLong ? '#d97706' : 'var(--border-color)',
                  background: 'var(--input-bg, var(--modal-bg, #ffffff))',
                  color: 'var(--text-primary)',
                  fontSize: isMobile ? '0.82rem' : '0.88rem',
                  lineHeight: isMobile ? 1.5 : 1.65,
                  resize: 'vertical',
                  outline: 'none',
                  fontFamily: 'inherit',
                }}
              />

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.38rem', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    onClick={handleRegenerateAuto}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.26rem',
                      padding: '0.28rem 0.56rem',
                      borderRadius: '7px',
                      borderWidth: '1px',
                      borderStyle: 'solid',
                      borderColor: 'rgba(37, 99, 235, 0.35)',
                      background: 'rgba(37, 99, 235, 0.08)',
                      color: '#2563eb',
                      fontSize: '0.73rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    <AppIcon name="sparkles" size={13} />
                    <span>បង្កើត Auto ឡើងវិញ</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDraftText('');
                      setDraftMode('custom');
                      setCopiedFromMonth('');
                      setIsDirty(true);
                    }}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.24rem',
                      padding: '0.28rem 0.52rem',
                      borderRadius: '7px',
                      borderWidth: '1px',
                      borderStyle: 'solid',
                      borderColor: 'var(--border-color)',
                      background: 'var(--bg-secondary)',
                      color: 'var(--text-secondary)',
                      fontSize: '0.73rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    <AppIcon name="trash" size={12} />
                    <span>សម្អាត</span>
                  </button>
                  {currentStudent.recommendationMode === 'custom' && (
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() => void handleResetToAutoAndSave()}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.24rem',
                        padding: '0.28rem 0.52rem',
                        borderRadius: '7px',
                        borderWidth: '1px',
                        borderStyle: 'solid',
                        borderColor: 'rgba(217, 119, 6, 0.35)',
                        background: 'rgba(217, 119, 6, 0.08)',
                        color: '#d97706',
                        fontSize: '0.72rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      <AppIcon name="refresh-cw" size={12} />
                      <span>ប្រើ Auto វិញ</span>
                    </button>
                  )}
                </div>

                <span
                  style={{
                    fontSize: '0.72rem',
                    fontWeight: 700,
                    color: isTooLong ? '#d97706' : 'var(--text-secondary)',
                  }}
                >
                  {charCount} / {MAX_RECOMMENDED_CHARS} តួអក្សរ
                </span>
              </div>

              {isTooLong && (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                    fontSize: '0.73rem',
                    color: '#b45309',
                    background: 'rgba(245, 158, 11, 0.12)',
                    borderWidth: '1px',
                    borderStyle: 'solid',
                    borderColor: 'rgba(245, 158, 11, 0.35)',
                    borderRadius: '8px',
                    padding: '0.38rem 0.6rem',
                    fontWeight: 600,
                  }}
                >
                  <AppIcon name="alert-triangle" size={14} />
                  <span>អត្ថបទរាងវែង អាចហៀរប្រអប់មតិលើសន្លឹកពិន្ទុ A5 — គួរសង្ខេបក្រោម {MAX_RECOMMENDED_CHARS} តួអក្សរ។</span>
                </div>
              )}

              {!isMobile && statusMessage && (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.3rem',
                    fontSize: '0.74rem',
                    color: '#059669',
                    fontWeight: 700,
                  }}
                >
                  <AppIcon name="check-circle" size={13} />
                  <span>{statusMessage}</span>
                </div>
              )}
            </div>
            </div>

            {/* Compact Latest Prior Month Quick Copy */}
            {currentHistory.length > 0 && (
              <div
                style={{
                  padding: '0.6rem 0.72rem',
                  borderRadius: '10px',
                  background: 'rgba(99, 102, 241, 0.06)',
                  borderWidth: '1px',
                  borderStyle: 'solid',
                  borderColor: 'rgba(99, 102, 241, 0.24)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.36rem',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.4rem', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '0.74rem', fontWeight: 800, color: '#4f46e5', display: 'inline-flex', alignItems: 'center', gap: '0.28rem' }}>
                    <AppIcon name="clock" size={13} />
                    <span>មតិខែមុនចុងក្រោយ ({formatMonthKhShort(currentHistory[0].month)})</span>
                  </span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.28rem' }}>
                    <button
                      type="button"
                      onClick={() => applyTemplateText(currentHistory[0].recommendation, 'replace', currentHistory[0].month)}
                      style={{
                        padding: '0.16rem 0.45rem',
                        borderRadius: '6px',
                        borderWidth: '1px',
                        borderStyle: 'solid',
                        borderColor: 'rgba(79, 70, 229, 0.35)',
                        background: 'rgba(79, 70, 229, 0.1)',
                        color: '#4f46e5',
                        fontSize: '0.69rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      កូពីជំនួស
                    </button>
                    <button
                      type="button"
                      onClick={() => applyTemplateText(currentHistory[0].recommendation, 'append', currentHistory[0].month)}
                      style={{
                        padding: '0.16rem 0.45rem',
                        borderRadius: '6px',
                        borderWidth: '1px',
                        borderStyle: 'solid',
                        borderColor: 'var(--border-color)',
                        background: 'var(--modal-bg, #ffffff)',
                        color: 'var(--text-primary)',
                        fontSize: '0.69rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      បន្ថែមត
                    </button>
                  </div>
                </div>
                <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                  {currentHistory[0].recommendation}
                </div>
                {(currentHistory[0].grade || currentHistory[0].averageDisplay) && (
                  <div style={{ fontSize: '0.68rem', color: 'var(--text-secondary)', fontWeight: 700 }}>
                    {currentHistory[0].grade ? `និទ្ទេស ${currentHistory[0].grade}` : ''}
                    {currentHistory[0].grade && currentHistory[0].averageDisplay ? ' • ' : ''}
                    {currentHistory[0].averageDisplay ? `មធ្យម ${currentHistory[0].averageDisplay}` : ''}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right Column: Grouped Phrases / Level Templates / Previous Months */}
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '0.65rem',
              padding: '0.75rem',
              borderRadius: '11px',
              background: 'var(--bg-secondary)',
              borderWidth: '1px',
              borderStyle: 'solid',
              borderColor: 'var(--border-color)',
              minWidth: 0,
            }}
          >
            {/* Tab Bar + Manage Toggle */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.4rem', flexWrap: 'wrap' }}>
              <div
                style={{
                  display: 'inline-flex',
                  borderRadius: '9px',
                  borderWidth: '1px',
                  borderStyle: 'solid',
                  borderColor: 'var(--border-color)',
                  overflow: 'hidden',
                  background: 'var(--modal-bg, #ffffff)',
                }}
              >
                {(
                  [
                    ['groups', 'មតិជាក្រុម'],
                    ['levels', 'តាមកម្រិត'],
                    ['history', `ខែមុនៗ (${currentHistory.length})`],
                  ] as const
                ).map(([tk, tlbl], idx) => (
                  <button
                    key={tk}
                    type="button"
                    onClick={() => setActiveTab(tk)}
                    style={{
                      padding: '0.32rem 0.62rem',
                      borderWidth: idx < 2 ? '0 1px 0 0' : '0',
                      borderStyle: 'solid',
                      borderColor: 'var(--border-color)',
                      background: activeTab === tk ? '#2563eb' : 'transparent',
                      color: activeTab === tk ? '#ffffff' : 'var(--text-secondary)',
                      fontSize: '0.74rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {tlbl}
                  </button>
                ))}
              </div>

              {activeTab !== 'history' && (
                <button
                  type="button"
                  onClick={() => setManageMode((v) => !v)}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.26rem',
                    padding: '0.28rem 0.56rem',
                    borderRadius: '8px',
                    borderWidth: '1px',
                    borderStyle: 'solid',
                    borderColor: manageMode ? '#059669' : 'var(--border-color)',
                    background: manageMode ? 'rgba(5, 150, 105, 0.14)' : 'var(--modal-bg, #ffffff)',
                    color: manageMode ? '#059669' : 'var(--text-primary)',
                    fontSize: '0.72rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  <AppIcon name="sliders" size={13} />
                  <span>
                    {manageMode
                      ? 'បញ្ចប់'
                      : isAdmin
                        ? 'គ្រប់គ្រងគម្រូ'
                        : 'បន្ថែមគម្រូ'}
                  </span>
                </button>
              )}
            </div>

            {manageMode && activeTab !== 'history' && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '0.4rem',
                  padding: '0.42rem 0.6rem',
                  borderRadius: '8px',
                  background: 'rgba(5, 150, 105, 0.08)',
                  borderWidth: '1px',
                  borderStyle: 'solid',
                  borderColor: 'rgba(5, 150, 105, 0.25)',
                  fontSize: '0.72rem',
                  flexWrap: 'wrap',
                }}
              >
                <span style={{ color: '#047857', fontWeight: 700 }}>
                  {isAdmin
                    ? 'របៀបគ្រប់គ្រង៖ អាចបន្ថែម កែ ឬលុបក្រុម និងគម្រូមតិ (រក្សាទុកក្នុងប្រព័ន្ធ)'
                    : 'គ្រូអាចបន្ថែមក្រុម និងគម្រូមតិថ្មីបាន (មិនអនុញ្ញាតឱ្យលុបទេ)'}
                </span>
                {isAdmin && (
                  <button
                    type="button"
                    disabled={isSavingTemplates}
                    onClick={() => void handleResetTemplatesToDefault()}
                    style={{
                      padding: '0.18rem 0.48rem',
                      borderRadius: '6px',
                      borderWidth: '1px',
                      borderStyle: 'solid',
                      borderColor: 'rgba(220, 38, 38, 0.35)',
                      background: 'rgba(220, 38, 38, 0.08)',
                      color: '#dc2626',
                      fontSize: '0.69rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    ស្ដារដើម
                  </button>
                )}
              </div>
            )}

            {/* TAB 1: Grouped Quick Phrases */}
            {activeTab === 'groups' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
                {/* Compact Group Dropdown + Quick Prev/Next + Search */}
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: isMobile ? '1fr' : 'minmax(220px, 1.15fr) minmax(180px, 1fr)',
                    gap: '0.45rem',
                    alignItems: 'center',
                  }}
                >
                  {/* Group Dropdown Control */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', minWidth: 0 }}>
                    <div ref={groupDropdownRef} style={{ position: 'relative', flex: 1, minWidth: 0 }}>
                      <button
                        type="button"
                        onClick={() => setIsGroupDropdownOpen((v) => !v)}
                        aria-haspopup="listbox"
                        aria-expanded={isGroupDropdownOpen}
                        style={{
                          width: '100%',
                          minHeight: '40px',
                          padding: '0.38rem 0.65rem',
                          borderRadius: '9px',
                          borderWidth: '1.5px',
                          borderStyle: 'solid',
                          borderColor: isGroupDropdownOpen
                            ? activeGroupObj?.color || '#2563eb'
                            : activeGroupObj
                              ? `${activeGroupObj.color}66`
                              : 'var(--border-color)',
                          background: 'var(--input-bg, var(--modal-bg, #ffffff))',
                          color: 'var(--text-primary)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '0.45rem',
                          cursor: 'pointer',
                          textAlign: 'left',
                        }}
                      >
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.42rem', minWidth: 0, flex: 1 }}>
                          <span
                            style={{
                              width: '10px',
                              height: '10px',
                              borderRadius: '999px',
                              background: activeGroupObj ? activeGroupObj.color : '#2563eb',
                              flexShrink: 0,
                            }}
                          />
                          <span
                            style={{
                              fontSize: '0.8rem',
                              fontWeight: 700,
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                            }}
                          >
                            {activeGroupObj ? activeGroupObj.labelKh : 'ក្រុមទាំងអស់'}
                          </span>
                        </span>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', flexShrink: 0 }}>
                          <span
                            style={{
                              fontSize: '0.68rem',
                              fontWeight: 800,
                              padding: '0.08rem 0.42rem',
                              borderRadius: '999px',
                              background: activeGroupObj ? `${activeGroupObj.color}18` : 'rgba(37, 99, 235, 0.12)',
                              color: activeGroupObj ? activeGroupObj.color : '#2563eb',
                            }}
                          >
                            {activeGroupObj ? activeGroupObj.phrases.length : totalPhraseCount}
                          </span>
                          <AppIcon
                            name="chevron-down"
                            size={15}
                            style={{
                              color: 'var(--text-secondary)',
                              transform: isGroupDropdownOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                              transition: 'transform 0.16s ease',
                            }}
                          />
                        </span>
                      </button>

                      {isGroupDropdownOpen && (
                        <div
                          role="listbox"
                          style={{
                            position: 'absolute',
                            top: 'calc(100% + 5px)',
                            left: 0,
                            right: 0,
                            zIndex: 20,
                            maxHeight: isMobile ? '52vh' : '300px',
                            overflowY: 'auto',
                            borderRadius: '10px',
                            background: 'var(--modal-bg, #ffffff)',
                            borderWidth: '1px',
                            borderStyle: 'solid',
                            borderColor: 'var(--border-color)',
                            boxShadow: '0 14px 36px rgba(15, 23, 42, 0.2)',
                            padding: '0.3rem',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '0.16rem',
                          }}
                        >
                          <button
                            type="button"
                            role="option"
                            aria-selected={selectedGroupId === 'ALL'}
                            onClick={() => {
                              setSelectedGroupId('ALL');
                              setIsGroupDropdownOpen(false);
                            }}
                            style={{
                              width: '100%',
                              minHeight: '38px',
                              padding: '0.38rem 0.56rem',
                              borderRadius: '7px',
                              borderWidth: '0',
                              background: selectedGroupId === 'ALL' ? 'rgba(37, 99, 235, 0.12)' : 'transparent',
                              color: selectedGroupId === 'ALL' ? '#2563eb' : 'var(--text-primary)',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              gap: '0.45rem',
                              fontSize: '0.78rem',
                              fontWeight: selectedGroupId === 'ALL' ? 800 : 600,
                              cursor: 'pointer',
                              textAlign: 'left',
                            }}
                          >
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.42rem' }}>
                              <span
                                style={{
                                  width: '9px',
                                  height: '9px',
                                  borderRadius: '999px',
                                  background: '#2563eb',
                                  flexShrink: 0,
                                }}
                              />
                              <span>ក្រុមទាំងអស់ ({templateBank.phraseGroups.length} ក្រុម)</span>
                            </span>
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.28rem', fontSize: '0.7rem', opacity: 0.85 }}>
                              <span>{totalPhraseCount}</span>
                              {selectedGroupId === 'ALL' && <AppIcon name="check" size={13} strokeWidth={2.6} />}
                            </span>
                          </button>

                          <div
                            style={{
                              height: '1px',
                              background: 'var(--border-color)',
                              margin: '0.18rem 0.3rem',
                            }}
                          />

                          {templateBank.phraseGroups.map((g) => {
                            const isSel = selectedGroupId === g.id;
                            return (
                              <button
                                key={g.id}
                                type="button"
                                role="option"
                                aria-selected={isSel}
                                onClick={() => {
                                  setSelectedGroupId(g.id);
                                  setIsGroupDropdownOpen(false);
                                }}
                                style={{
                                  width: '100%',
                                  minHeight: '38px',
                                  padding: '0.38rem 0.56rem',
                                  borderRadius: '7px',
                                  borderWidth: '0',
                                  background: isSel ? `${g.color}18` : 'transparent',
                                  color: isSel ? g.color : 'var(--text-primary)',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'space-between',
                                  gap: '0.45rem',
                                  fontSize: '0.78rem',
                                  fontWeight: isSel ? 800 : 600,
                                  cursor: 'pointer',
                                  textAlign: 'left',
                                }}
                              >
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.42rem', minWidth: 0 }}>
                                  <span
                                    style={{
                                      width: '9px',
                                      height: '9px',
                                      borderRadius: '999px',
                                      background: g.color,
                                      flexShrink: 0,
                                    }}
                                  />
                                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                    {g.labelKh}
                                  </span>
                                </span>
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.28rem', fontSize: '0.7rem', flexShrink: 0 }}>
                                  <span style={{ opacity: 0.85 }}>{g.phrases.length}</span>
                                  {isSel && <AppIcon name="check" size={13} strokeWidth={2.6} />}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      title="ក្រុមមុន"
                      aria-label="ក្រុមមុន"
                      onClick={() => cycleGroup(-1)}
                      style={{
                        width: '36px',
                        height: '40px',
                        borderRadius: '9px',
                        borderWidth: '1px',
                        borderStyle: 'solid',
                        borderColor: 'var(--border-color)',
                        background: 'var(--modal-bg, #ffffff)',
                        color: 'var(--text-primary)',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        cursor: 'pointer',
                        flexShrink: 0,
                      }}
                    >
                      <AppIcon name="chevron-left" size={15} />
                    </button>
                    <button
                      type="button"
                      title="ក្រុមបន្ទាប់"
                      aria-label="ក្រុមបន្ទាប់"
                      onClick={() => cycleGroup(1)}
                      style={{
                        width: '36px',
                        height: '40px',
                        borderRadius: '9px',
                        borderWidth: '1px',
                        borderStyle: 'solid',
                        borderColor: 'var(--border-color)',
                        background: 'var(--modal-bg, #ffffff)',
                        color: 'var(--text-primary)',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        cursor: 'pointer',
                        flexShrink: 0,
                      }}
                    >
                      <AppIcon name="chevron-right" size={15} />
                    </button>
                  </div>

                  {/* Search Input */}
                  <div style={{ position: 'relative', minWidth: 0 }}>
                    <AppIcon
                      name="search"
                      size={14}
                      style={{
                        position: 'absolute',
                        left: '0.62rem',
                        top: '50%',
                        transform: 'translateY(-50%)',
                        color: 'var(--text-secondary)',
                        pointerEvents: 'none',
                      }}
                    />
                    <input
                      type="text"
                      value={phraseSearch}
                      onChange={(e) => setPhraseSearch(e.target.value)}
                      placeholder="ស្វែងរកឃ្លាមតិ..."
                      style={{
                        width: '100%',
                        minHeight: '40px',
                        padding: phraseSearch ? '0.4rem 1.9rem 0.4rem 1.95rem' : '0.4rem 0.65rem 0.4rem 1.95rem',
                        borderRadius: '9px',
                        borderWidth: '1px',
                        borderStyle: 'solid',
                        borderColor: 'var(--border-color)',
                        background: 'var(--input-bg, var(--modal-bg, #ffffff))',
                        color: 'var(--text-primary)',
                        fontSize: '0.78rem',
                        outline: 'none',
                      }}
                    />
                    {phraseSearch && (
                      <button
                        type="button"
                        aria-label="សម្អាតពាក្យស្វែងរក"
                        onClick={() => setPhraseSearch('')}
                        style={{
                          position: 'absolute',
                          right: '0.42rem',
                          top: '50%',
                          transform: 'translateY(-50%)',
                          borderWidth: '0',
                          background: 'transparent',
                          color: 'var(--text-secondary)',
                          cursor: 'pointer',
                          padding: '0.18rem',
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <AppIcon name="x" size={13} />
                      </button>
                    )}
                  </div>
                </div>

                {/* Sentiment Filter & Color Legend Pills (Green -> Yellow -> Red) */}
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.32rem',
                    flexWrap: 'wrap',
                  }}
                >
                  <button
                    type="button"
                    onClick={() => setSentimentFilter('ALL')}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.28rem',
                      padding: isMobile ? '0.28rem 0.62rem' : '0.2rem 0.52rem',
                      borderRadius: '999px',
                      borderWidth: sentimentFilter === 'ALL' ? '1.5px' : '1px',
                      borderStyle: 'solid',
                      borderColor:
                        sentimentFilter === 'ALL' ? '#2563eb' : 'var(--border-color)',
                      background:
                        sentimentFilter === 'ALL'
                          ? 'rgba(37, 99, 235, 0.14)'
                          : 'var(--modal-bg, #ffffff)',
                      color:
                        sentimentFilter === 'ALL' ? '#2563eb' : 'var(--text-secondary)',
                      fontSize: '0.7rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    <span>ទាំងអស់</span>
                    <span style={{ opacity: 0.85 }}>({sentimentCounts.ALL})</span>
                  </button>

                  {RECOMMENDATION_SENTIMENT_ORDER.map((sKey) => {
                    const meta = RECOMMENDATION_SENTIMENT_META[sKey];
                    const st = getPhraseSentimentStyle(sKey, isDark);
                    const isActive = sentimentFilter === sKey;
                    return (
                      <button
                        key={sKey}
                        type="button"
                        onClick={() => setSentimentFilter(isActive ? 'ALL' : sKey)}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.3rem',
                          padding: isMobile ? '0.28rem 0.62rem' : '0.2rem 0.54rem',
                          borderRadius: '999px',
                          borderWidth: isActive ? '1.5px' : '1px',
                          borderStyle: 'solid',
                          borderColor: isActive ? st.selectedBorder : st.border,
                          background: isActive ? st.selectedBg : st.bg,
                          color: st.color,
                          fontSize: '0.7rem',
                          fontWeight: isActive ? 800 : 700,
                          cursor: 'pointer',
                          whiteSpace: 'nowrap',
                        }}
                        title={`បង្ហាញតែឃ្លា${meta.labelKh}`}
                      >
                        <span
                          style={{
                            width: '7px',
                            height: '7px',
                            borderRadius: '999px',
                            background: st.dot,
                            flexShrink: 0,
                          }}
                        />
                        <span>{meta.labelKh}</span>
                        <span style={{ opacity: 0.85 }}>({sentimentCounts[sKey]})</span>
                      </button>
                    );
                  })}
                </div>

                {phraseSearch.trim().length > 0 && (
                  <div style={{ fontSize: '0.69rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
                    កំពុងស្វែងរកគ្រប់ក្រុមទាំងអស់ ({filteredPhraseGroups.reduce((a, g) => a + g.phrases.length, 0)} ឃ្លា)
                  </div>
                )}

                {/* Add New Group Form (manage mode) */}
                {manageMode && (
                  <div
                    style={{
                      padding: '0.52rem',
                      borderRadius: '9px',
                      background: 'var(--modal-bg, #ffffff)',
                      borderWidth: '1px',
                      borderStyle: 'dashed',
                      borderColor: '#2563eb',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '0.38rem',
                    }}
                  >
                    <div style={{ fontSize: '0.72rem', fontWeight: 800, color: '#2563eb' }}>
                      បន្ថែមក្រុមមតិថ្មី
                    </div>
                    <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap', alignItems: 'center' }}>
                      <input
                        type="text"
                        value={newGroupName}
                        onChange={(e) => setNewGroupName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') void handleAddGroup();
                        }}
                        placeholder="ឈ្មោះក្រុមថ្មី..."
                        style={{
                          flex: 1,
                          minWidth: '160px',
                          padding: '0.32rem 0.55rem',
                          borderRadius: '7px',
                          borderWidth: '1px',
                          borderStyle: 'solid',
                          borderColor: 'var(--border-color)',
                          background: 'var(--input-bg, var(--modal-bg, #ffffff))',
                          color: 'var(--text-primary)',
                          fontSize: '0.76rem',
                          outline: 'none',
                        }}
                      />
                      <div style={{ display: 'inline-flex', gap: '0.2rem', alignItems: 'center' }}>
                        {GROUP_ACCENT_COLORS.map((col) => (
                          <button
                            key={col}
                            type="button"
                            onClick={() => setNewGroupColor(col)}
                            aria-label={col}
                            style={{
                              width: '18px',
                              height: '18px',
                              borderRadius: '999px',
                              background: col,
                              borderWidth: newGroupColor === col ? '2px' : '1px',
                              borderStyle: 'solid',
                              borderColor: newGroupColor === col ? '#0f172a' : 'transparent',
                              cursor: 'pointer',
                            }}
                          />
                        ))}
                      </div>
                      <button
                        type="button"
                        disabled={isSavingTemplates || !newGroupName.trim()}
                        onClick={() => void handleAddGroup()}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.2rem',
                          padding: '0.32rem 0.6rem',
                          borderRadius: '7px',
                          borderWidth: '0',
                          background: '#2563eb',
                          color: '#ffffff',
                          fontSize: '0.73rem',
                          fontWeight: 700,
                          cursor: 'pointer',
                          opacity: !newGroupName.trim() ? 0.55 : 1,
                        }}
                      >
                        <AppIcon name="plus" size={13} />
                        <span>បន្ថែមក្រុម</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Groups & Clickable Phrase Chips */}
                <div
                  style={{
                    maxHeight: isMobile ? undefined : '380px',
                    overflowY: isMobile ? 'visible' : 'auto',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.55rem',
                    paddingRight: isMobile ? '0' : '0.2rem',
                  }}
                >
                  {filteredPhraseGroups.length === 0 ? (
                    <div style={{ padding: '1rem', textAlign: 'center', fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                      រកមិនឃើញឃ្លាមតិដែលត្រូវនឹងពាក្យស្វែងរកទេ
                    </div>
                  ) : (
                    filteredPhraseGroups.map((grp) => (
                      <div
                        key={grp.id}
                        style={{
                          padding: '0.55rem 0.62rem',
                          borderRadius: '9px',
                          background: 'var(--modal-bg, #ffffff)',
                          borderWidth: '1px',
                          borderStyle: 'solid',
                          borderColor: 'var(--border-color)',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '0.42rem',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.4rem', flexWrap: 'wrap' }}>
                          {editingGroupId === grp.id ? (
                            <div style={{ display: 'flex', gap: '0.3rem', flex: 1, minWidth: '140px' }}>
                              <input
                                type="text"
                                value={editingGroupName}
                                onChange={(e) => setEditingGroupName(e.target.value)}
                                style={{
                                  flex: 1,
                                  padding: '0.18rem 0.45rem',
                                  borderRadius: '6px',
                                  borderWidth: '1px',
                                  borderStyle: 'solid',
                                  borderColor: grp.color,
                                  fontSize: '0.75rem',
                                  background: 'var(--input-bg, #ffffff)',
                                  color: 'var(--text-primary)',
                                }}
                              />
                              <button
                                type="button"
                                onClick={() => void handleSaveGroupRename(grp.id)}
                                style={{
                                  padding: '0.18rem 0.45rem',
                                  borderRadius: '6px',
                                  borderWidth: '0',
                                  background: '#059669',
                                  color: '#ffffff',
                                  fontSize: '0.7rem',
                                  fontWeight: 700,
                                  cursor: 'pointer',
                                }}
                              >
                                រក្សាទុក
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingGroupId(null)}
                                style={{
                                  padding: '0.18rem 0.42rem',
                                  borderRadius: '6px',
                                  borderWidth: '1px',
                                  borderStyle: 'solid',
                                  borderColor: 'var(--border-color)',
                                  background: 'transparent',
                                  color: 'var(--text-secondary)',
                                  fontSize: '0.7rem',
                                  cursor: 'pointer',
                                }}
                              >
                                បោះបង់
                              </button>
                            </div>
                          ) : (
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.38rem' }}>
                              <span
                                style={{
                                  width: '9px',
                                  height: '9px',
                                  borderRadius: '999px',
                                  background: grp.color,
                                  flexShrink: 0,
                                }}
                              />
                              <span style={{ fontSize: '0.76rem', fontWeight: 800, color: grp.color }}>
                                {grp.labelKh}
                              </span>
                            </div>
                          )}

                          {manageMode && isAdmin && editingGroupId !== grp.id && (
                            <div style={{ display: 'inline-flex', gap: '0.25rem' }}>
                              <button
                                type="button"
                                title="កែឈ្មោះក្រុម"
                                onClick={() => {
                                  setEditingGroupId(grp.id);
                                  setEditingGroupName(grp.labelKh);
                                }}
                                style={{
                                  padding: '0.16rem 0.36rem',
                                  borderRadius: '6px',
                                  borderWidth: '1px',
                                  borderStyle: 'solid',
                                  borderColor: 'var(--border-color)',
                                  background: 'var(--bg-secondary)',
                                  color: 'var(--text-primary)',
                                  cursor: 'pointer',
                                }}
                              >
                                <AppIcon name="edit" size={12} />
                              </button>
                              <button
                                type="button"
                                title="លុបក្រុម"
                                onClick={() => void handleDeleteGroup(grp.id, grp.labelKh)}
                                style={{
                                  padding: '0.16rem 0.36rem',
                                  borderRadius: '6px',
                                  borderWidth: '1px',
                                  borderStyle: 'solid',
                                  borderColor: 'rgba(220, 38, 38, 0.3)',
                                  background: 'rgba(220, 38, 38, 0.08)',
                                  color: '#dc2626',
                                  cursor: 'pointer',
                                }}
                              >
                                <AppIcon name="trash" size={12} />
                              </button>
                            </div>
                          )}
                        </div>

                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.34rem' }}>
                          {grp.phrases.map((ph) => {
                            const phraseEditKey = `${grp.id}__${ph.id}`;
                            const phraseSentiment = resolvePhraseSentiment(ph);
                            const sentStyle = getPhraseSentimentStyle(phraseSentiment, isDark);
                            const isAlreadyInDraft =
                              draftText.includes(ph.text.replace(/[។!?]+$/g, '').trim());
                            if (manageMode && isAdmin && editingPhraseKey === phraseEditKey) {
                              return (
                                <div
                                  key={ph.id}
                                  style={{
                                    display: 'flex',
                                    flexDirection: 'column',
                                    gap: '0.28rem',
                                    width: '100%',
                                    padding: '0.34rem',
                                    borderRadius: '8px',
                                    background: 'var(--bg-secondary)',
                                    borderWidth: '1px',
                                    borderStyle: 'solid',
                                    borderColor: sentStyle.border,
                                  }}
                                >
                                  <div style={{ display: 'flex', gap: '0.25rem', width: '100%' }}>
                                    <input
                                      type="text"
                                      value={editingPhraseText}
                                      onChange={(e) => setEditingPhraseText(e.target.value)}
                                      style={{
                                        flex: 1,
                                        padding: '0.22rem 0.48rem',
                                        borderRadius: '6px',
                                        borderWidth: '1px',
                                        borderStyle: 'solid',
                                        borderColor: sentStyle.selectedBorder,
                                        fontSize: '0.73rem',
                                        background: 'var(--input-bg, #ffffff)',
                                        color: 'var(--text-primary)',
                                      }}
                                    />
                                    <button
                                      type="button"
                                      onClick={() => void handleSavePhraseEdit(grp.id, ph.id)}
                                      style={{
                                        padding: '0.2rem 0.48rem',
                                        borderRadius: '6px',
                                        borderWidth: '0',
                                        background: '#059669',
                                        color: '#ffffff',
                                        fontSize: '0.7rem',
                                        fontWeight: 700,
                                        cursor: 'pointer',
                                      }}
                                    >
                                      រក្សាទុក
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setEditingPhraseKey(null)}
                                      style={{
                                        padding: '0.2rem 0.42rem',
                                        borderRadius: '6px',
                                        borderWidth: '1px',
                                        borderStyle: 'solid',
                                        borderColor: 'var(--border-color)',
                                        background: 'transparent',
                                        color: 'var(--text-secondary)',
                                        fontSize: '0.7rem',
                                        cursor: 'pointer',
                                      }}
                                    >
                                      បិទ
                                    </button>
                                  </div>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', flexWrap: 'wrap' }}>
                                    <span style={{ fontSize: '0.67rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
                                      ពណ៌៖
                                    </span>
                                    {RECOMMENDATION_SENTIMENT_ORDER.map((sKey) => {
                                      const meta = RECOMMENDATION_SENTIMENT_META[sKey];
                                      const st = getPhraseSentimentStyle(sKey, isDark);
                                      const active = editingPhraseSentiment === sKey;
                                      return (
                                        <button
                                          key={sKey}
                                          type="button"
                                          onClick={() => setEditingPhraseSentiment(sKey)}
                                          style={{
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            gap: '0.22rem',
                                            padding: '0.14rem 0.44rem',
                                            borderRadius: '999px',
                                            borderWidth: active ? '1.5px' : '1px',
                                            borderStyle: 'solid',
                                            borderColor: active ? st.selectedBorder : st.border,
                                            background: active ? st.selectedBg : 'transparent',
                                            color: st.color,
                                            fontSize: '0.67rem',
                                            fontWeight: active ? 800 : 600,
                                            cursor: 'pointer',
                                          }}
                                        >
                                          <span
                                            style={{
                                              width: '6.5px',
                                              height: '6.5px',
                                              borderRadius: '999px',
                                              background: st.dot,
                                            }}
                                          />
                                          <span>{meta.labelKh}</span>
                                        </button>
                                      );
                                    })}
                                  </div>
                                </div>
                              );
                            }

                            return (
                              <div
                                key={ph.id}
                                style={{ display: 'inline-flex', alignItems: 'center', gap: '0.16rem' }}
                              >
                                <button
                                  type="button"
                                  onClick={() => applyTemplateText(ph.text)}
                                  title={`ប្រភេទ៖ ${RECOMMENDATION_SENTIMENT_META[phraseSentiment].labelKh}`}
                                  style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '0.28rem',
                                    padding: isMobile ? '0.36rem 0.66rem' : '0.24rem 0.54rem',
                                    borderRadius: '999px',
                                    borderWidth: isAlreadyInDraft ? '2px' : '1px',
                                    borderStyle: 'solid',
                                    borderColor: isAlreadyInDraft
                                      ? sentStyle.selectedBorder
                                      : sentStyle.border,
                                    background: isAlreadyInDraft
                                      ? sentStyle.selectedBg
                                      : sentStyle.bg,
                                    color: sentStyle.color,
                                    fontSize: isMobile ? '0.78rem' : '0.73rem',
                                    fontWeight: isAlreadyInDraft ? 700 : 600,
                                    cursor: 'pointer',
                                    textAlign: 'left',
                                    boxShadow: isAlreadyInDraft
                                      ? `0 0 0 2px ${sentStyle.bg}`
                                      : 'none',
                                  }}
                                >
                                  {isAlreadyInDraft ? (
                                    <AppIcon name="check" size={11} strokeWidth={2.8} />
                                  ) : (
                                    <span
                                      style={{
                                        width: '7px',
                                        height: '7px',
                                        borderRadius: '999px',
                                        background: sentStyle.dot,
                                        flexShrink: 0,
                                      }}
                                    />
                                  )}
                                  <span>{ph.text}</span>
                                </button>
                                {manageMode && isAdmin && (
                                  <>
                                    <button
                                      type="button"
                                      title="កែ"
                                      onClick={() => {
                                        setEditingPhraseKey(phraseEditKey);
                                        setEditingPhraseText(ph.text);
                                        setEditingPhraseSentiment(phraseSentiment);
                                      }}
                                      style={{
                                        padding: '0.12rem',
                                        borderRadius: '4px',
                                        borderWidth: '0',
                                        background: 'transparent',
                                        color: 'var(--text-secondary)',
                                        cursor: 'pointer',
                                      }}
                                    >
                                      <AppIcon name="edit" size={11} />
                                    </button>
                                    <button
                                      type="button"
                                      title="លុប"
                                      onClick={() => void handleDeletePhrase(grp.id, ph.id)}
                                      style={{
                                        padding: '0.12rem',
                                        borderRadius: '4px',
                                        borderWidth: '0',
                                        background: 'transparent',
                                        color: '#dc2626',
                                        cursor: 'pointer',
                                      }}
                                    >
                                      <AppIcon name="x" size={11} />
                                    </button>
                                  </>
                                )}
                              </div>
                            );
                          })}
                        </div>

                        {manageMode && (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.28rem', paddingTop: '0.2rem' }}>
                            <div style={{ display: 'flex', gap: '0.32rem' }}>
                              <input
                                type="text"
                                value={newPhraseByGroup[grp.id] || ''}
                                onChange={(e) =>
                                  setNewPhraseByGroup((prev) => ({ ...prev, [grp.id]: e.target.value }))
                                }
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') void handleAddPhrase(grp.id);
                                }}
                                placeholder="បន្ថែមឃ្លាថ្មីក្នុងក្រុមនេះ..."
                                style={{
                                  flex: 1,
                                  padding: '0.26rem 0.5rem',
                                  borderRadius: '7px',
                                  borderWidth: '1px',
                                  borderStyle: 'solid',
                                  borderColor: 'var(--border-color)',
                                  background: 'var(--input-bg, #ffffff)',
                                  color: 'var(--text-primary)',
                                  fontSize: '0.73rem',
                                  outline: 'none',
                                }}
                              />
                              <select
                                value={newPhraseSentimentByGroup[grp.id] || 'auto'}
                                onChange={(e) =>
                                  setNewPhraseSentimentByGroup((prev) => ({
                                    ...prev,
                                    [grp.id]: e.target.value as 'auto' | RecommendationSentiment,
                                  }))
                                }
                                title="ជ្រើសពណ៌សម្រាប់ឃ្លាថ្មី"
                                style={{
                                  padding: '0.24rem 0.4rem',
                                  borderRadius: '7px',
                                  borderWidth: '1px',
                                  borderStyle: 'solid',
                                  borderColor: 'var(--border-color)',
                                  background: 'var(--input-bg, #ffffff)',
                                  color: 'var(--text-primary)',
                                  fontSize: '0.7rem',
                                  fontWeight: 600,
                                  outline: 'none',
                                  cursor: 'pointer',
                                }}
                              >
                                <option value="auto">Auto</option>
                                <option value="positive">🟢 ល្អ</option>
                                <option value="neutral">🟡 មធ្យម</option>
                                <option value="negative">🔴 អវិជ្ជមាន</option>
                              </select>
                              <button
                                type="button"
                                disabled={isSavingTemplates || !(newPhraseByGroup[grp.id] || '').trim()}
                                onClick={() => void handleAddPhrase(grp.id)}
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '0.18rem',
                                  padding: '0.26rem 0.52rem',
                                  borderRadius: '7px',
                                  borderWidth: '0',
                                  background: grp.color,
                                  color: '#ffffff',
                                  fontSize: '0.71rem',
                                  fontWeight: 700,
                                  cursor: 'pointer',
                                }}
                              >
                                <AppIcon name="plus" size={12} />
                                <span>ថែម</span>
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {/* TAB 2: Level Templates (Poor -> Excellent) */}
            {activeTab === 'levels' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.58rem' }}>
                <div
                  style={{
                    display: 'flex',
                    flexWrap: isMobile ? 'nowrap' : 'wrap',
                    overflowX: isMobile ? 'auto' : 'visible',
                    gap: '0.32rem',
                    paddingBottom: isMobile ? '0.2rem' : '0',
                  }}
                >
                  {RECOMMENDATION_LEVEL_ORDER.map((meta) => {
                    const isSelected = selectedLevelKey === meta.key;
                    const isRecommendedForStudent = studentMappedLevelKey === meta.key;
                    return (
                      <button
                        key={meta.key}
                        type="button"
                        onClick={() => setSelectedLevelKey(meta.key)}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.26rem',
                          padding: isMobile ? '0.34rem 0.62rem' : '0.28rem 0.56rem',
                          borderRadius: '8px',
                          borderWidth: isRecommendedForStudent ? '1.5px' : '1px',
                          borderStyle: 'solid',
                          borderColor: isSelected ? meta.color : meta.borderColor,
                          background: isSelected ? meta.color : meta.softBg,
                          color: isSelected ? '#ffffff' : meta.color,
                          fontSize: '0.72rem',
                          fontWeight: 700,
                          cursor: 'pointer',
                          whiteSpace: 'nowrap',
                          flexShrink: 0,
                        }}
                      >
                        <span>{meta.labelKh}</span>
                        <span style={{ opacity: 0.85, fontSize: '0.66rem' }}>({meta.gradeHint})</span>
                        {isRecommendedForStudent && (
                          <AppIcon name="star" size={11} />
                        )}
                      </button>
                    );
                  })}
                </div>

                {manageMode && (
                  <div style={{ display: 'flex', gap: '0.35rem', alignItems: 'flex-start' }}>
                    <textarea
                      rows={2}
                      value={newLevelTplText}
                      onChange={(e) => setNewLevelTplText(e.target.value)}
                      placeholder="បន្ថែមគម្រូមតិពេញលេញសម្រាប់កម្រិតនេះ..."
                      style={{
                        flex: 1,
                        padding: '0.38rem 0.55rem',
                        borderRadius: '8px',
                        borderWidth: '1px',
                        borderStyle: 'solid',
                        borderColor: 'var(--border-color)',
                        background: 'var(--input-bg, var(--modal-bg, #ffffff))',
                        color: 'var(--text-primary)',
                        fontSize: '0.76rem',
                        resize: 'vertical',
                      }}
                    />
                    <button
                      type="button"
                      disabled={isSavingTemplates || !newLevelTplText.trim()}
                      onClick={() => void handleAddLevelTemplate()}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.2rem',
                        padding: '0.42rem 0.66rem',
                        borderRadius: '8px',
                        borderWidth: '0',
                        background: '#2563eb',
                        color: '#ffffff',
                        fontSize: '0.73rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      <AppIcon name="plus" size={13} />
                      <span>បន្ថែម</span>
                    </button>
                  </div>
                )}

                <div
                  style={{
                    maxHeight: isMobile ? undefined : '380px',
                    overflowY: isMobile ? 'visible' : 'auto',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.42rem',
                    paddingRight: isMobile ? '0' : '0.2rem',
                  }}
                >
                  {(templateBank.levelTemplates[selectedLevelKey] || []).length === 0 ? (
                    <div style={{ padding: '1rem', textAlign: 'center', fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                      មិនទាន់មានគម្រូមតិក្នុងកម្រិតនេះទេ
                    </div>
                  ) : (
                    (templateBank.levelTemplates[selectedLevelKey] || []).map((item) => {
                      const meta = RECOMMENDATION_LEVEL_ORDER.find((m) => m.key === selectedLevelKey)!;
                      if (manageMode && isAdmin && editingLevelItemId === item.id) {
                        return (
                          <div
                            key={item.id}
                            style={{
                              padding: '0.5rem',
                              borderRadius: '9px',
                              background: 'var(--modal-bg, #ffffff)',
                              borderWidth: '1px',
                              borderStyle: 'solid',
                              borderColor: meta.color,
                              display: 'flex',
                              flexDirection: 'column',
                              gap: '0.35rem',
                            }}
                          >
                            <textarea
                              rows={3}
                              value={editingLevelItemText}
                              onChange={(e) => setEditingLevelItemText(e.target.value)}
                              style={{
                                width: '100%',
                                padding: '0.36rem 0.5rem',
                                borderRadius: '6px',
                                borderWidth: '1px',
                                borderStyle: 'solid',
                                borderColor: 'var(--border-color)',
                                background: 'var(--input-bg, #ffffff)',
                                color: 'var(--text-primary)',
                                fontSize: '0.78rem',
                              }}
                            />
                            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.3rem' }}>
                              <button
                                type="button"
                                onClick={() => setEditingLevelItemId(null)}
                                style={{
                                  padding: '0.22rem 0.5rem',
                                  borderRadius: '6px',
                                  borderWidth: '1px',
                                  borderStyle: 'solid',
                                  borderColor: 'var(--border-color)',
                                  background: 'transparent',
                                  color: 'var(--text-secondary)',
                                  fontSize: '0.72rem',
                                  cursor: 'pointer',
                                }}
                              >
                                បោះបង់
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleSaveLevelItemEdit(item.id)}
                                style={{
                                  padding: '0.22rem 0.56rem',
                                  borderRadius: '6px',
                                  borderWidth: '0',
                                  background: '#059669',
                                  color: '#ffffff',
                                  fontSize: '0.72rem',
                                  fontWeight: 700,
                                  cursor: 'pointer',
                                }}
                              >
                                រក្សាទុក
                              </button>
                            </div>
                          </div>
                        );
                      }

                      return (
                        <div
                          key={item.id}
                          style={{
                            padding: '0.56rem 0.68rem',
                            borderRadius: '9px',
                            background: 'var(--modal-bg, #ffffff)',
                            borderWidth: '1px',
                            borderStyle: 'solid',
                            borderColor: 'var(--border-color)',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '0.38rem',
                          }}
                        >
                          <div style={{ fontSize: '0.78rem', lineHeight: 1.55, color: 'var(--text-primary)' }}>
                            {item.text}
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.3rem', flexWrap: 'wrap' }}>
                            <div style={{ display: 'flex', gap: '0.3rem' }}>
                              <button
                                type="button"
                                onClick={() => applyTemplateText(item.text, 'append')}
                                style={{
                                  padding: '0.18rem 0.48rem',
                                  borderRadius: '6px',
                                  borderWidth: '1px',
                                  borderStyle: 'solid',
                                  borderColor: meta.borderColor,
                                  background: meta.softBg,
                                  color: meta.color,
                                  fontSize: '0.69rem',
                                  fontWeight: 700,
                                  cursor: 'pointer',
                                }}
                              >
                                បន្ថែមត
                              </button>
                              <button
                                type="button"
                                onClick={() => applyTemplateText(item.text, 'replace')}
                                style={{
                                  padding: '0.18rem 0.48rem',
                                  borderRadius: '6px',
                                  borderWidth: '1px',
                                  borderStyle: 'solid',
                                  borderColor: 'var(--border-color)',
                                  background: 'var(--bg-secondary)',
                                  color: 'var(--text-primary)',
                                  fontSize: '0.69rem',
                                  fontWeight: 700,
                                  cursor: 'pointer',
                                }}
                              >
                                ជំនួស
                              </button>
                            </div>
                            {manageMode && isAdmin && (
                              <div style={{ display: 'flex', gap: '0.25rem' }}>
                                <button
                                  type="button"
                                  title="កែ"
                                  onClick={() => {
                                    setEditingLevelItemId(item.id);
                                    setEditingLevelItemText(item.text);
                                  }}
                                  style={{
                                    padding: '0.16rem 0.36rem',
                                    borderRadius: '6px',
                                    borderWidth: '1px',
                                    borderStyle: 'solid',
                                    borderColor: 'var(--border-color)',
                                    background: 'var(--bg-secondary)',
                                    color: 'var(--text-primary)',
                                    cursor: 'pointer',
                                  }}
                                >
                                  <AppIcon name="edit" size={12} />
                                </button>
                                <button
                                  type="button"
                                  title="លុប"
                                  onClick={() => void handleDeleteLevelItem(item.id)}
                                  style={{
                                    padding: '0.16rem 0.36rem',
                                    borderRadius: '6px',
                                    borderWidth: '1px',
                                    borderStyle: 'solid',
                                    borderColor: 'rgba(220, 38, 38, 0.3)',
                                    background: 'rgba(220, 38, 38, 0.08)',
                                    color: '#dc2626',
                                    cursor: 'pointer',
                                  }}
                                >
                                  <AppIcon name="trash" size={12} />
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            )}

            {/* TAB 3: Previous Months History */}
            {activeTab === 'history' && (
              <div
                style={{
                  maxHeight: '420px',
                  overflowY: 'auto',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.48rem',
                }}
              >
                {isLoadingHistory ? (
                  <div style={{ padding: '1rem', textAlign: 'center', fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                    កំពុងទាញយកមតិខែមុនៗ...
                  </div>
                ) : !isStandardYearMonth(selectedMonth) ? (
                  <div style={{ padding: '1rem', textAlign: 'center', fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                    ប្រវត្តិមតិខែមុនៗប្រើបានសម្រាប់ការប្រឡងប្រចាំខែប៉ុណ្ណោះ
                  </div>
                ) : currentHistory.length === 0 ? (
                  <div style={{ padding: '1rem', textAlign: 'center', fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                    មិនទាន់មានមតិណែនាំដែលបានរក្សាទុកពី 6 ខែមុនសម្រាប់សិស្សនេះទេ
                  </div>
                ) : (
                  currentHistory.map((item) => {
                    const hGrade = buildGradeBadgeColor(item.grade || '');
                    return (
                      <div
                        key={`${item.month}_${item.scoreId}`}
                        style={{
                          padding: '0.62rem 0.72rem',
                          borderRadius: '9px',
                          background: 'var(--modal-bg, #ffffff)',
                          borderWidth: '1px',
                          borderStyle: 'solid',
                          borderColor: 'var(--border-color)',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '0.38rem',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.4rem', flexWrap: 'wrap' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
                            <span style={{ fontWeight: 800, fontSize: '0.78rem', color: '#2563eb' }}>
                              {formatMonthKhShort(item.month)}
                            </span>
                            {item.grade && (
                              <span
                                style={{
                                  fontSize: '0.68rem',
                                  fontWeight: 700,
                                  padding: '0.08rem 0.4rem',
                                  borderRadius: '999px',
                                  background: hGrade.bg,
                                  color: hGrade.color,
                                }}
                              >
                                និទ្ទេស {item.grade}
                              </span>
                            )}
                            {item.averageDisplay && (
                              <span style={{ fontSize: '0.7rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
                                មធ្យម {item.averageDisplay}
                              </span>
                            )}
                          </div>
                          <div style={{ display: 'flex', gap: '0.28rem' }}>
                            <button
                              type="button"
                              onClick={() => applyTemplateText(item.recommendation, 'replace', item.month)}
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '0.2rem',
                                padding: '0.18rem 0.48rem',
                                borderRadius: '6px',
                                borderWidth: '1px',
                                borderStyle: 'solid',
                                borderColor: 'rgba(37, 99, 235, 0.35)',
                                background: 'rgba(37, 99, 235, 0.1)',
                                color: '#2563eb',
                                fontSize: '0.69rem',
                                fontWeight: 700,
                                cursor: 'pointer',
                              }}
                            >
                              <AppIcon name="copy" size={11} />
                              <span>កូពីជំនួស</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => applyTemplateText(item.recommendation, 'append', item.month)}
                              style={{
                                padding: '0.18rem 0.48rem',
                                borderRadius: '6px',
                                borderWidth: '1px',
                                borderStyle: 'solid',
                                borderColor: 'var(--border-color)',
                                background: 'var(--bg-secondary)',
                                color: 'var(--text-primary)',
                                fontSize: '0.69rem',
                                fontWeight: 700,
                                cursor: 'pointer',
                              }}
                            >
                              បន្ថែមត
                            </button>
                          </div>
                        </div>
                        <div style={{ fontSize: '0.78rem', lineHeight: 1.55, color: 'var(--text-primary)' }}>
                          {item.recommendation}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            )}
          </div>
        </div>

        {/* Footer Actions */}
        {isMobile && statusMessage && (
          <div
            style={{
              padding: '0.36rem 1rem',
              background: 'rgba(5, 150, 105, 0.12)',
              borderWidth: '1px 0 0 0',
              borderStyle: 'solid',
              borderColor: 'rgba(5, 150, 105, 0.3)',
              color: '#047857',
              fontSize: '0.74rem',
              fontWeight: 700,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '0.4rem',
            }}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
              <AppIcon name="check-circle" size={13} />
              <span>{statusMessage}</span>
            </span>
            <span style={{ fontSize: '0.69rem', opacity: 0.9 }}>
              {charCount}/{MAX_RECOMMENDED_CHARS}
            </span>
          </div>
        )}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.6rem',
            padding: '0.7rem 1rem',
            borderWidth: '1px 0 0 0',
            borderStyle: 'solid',
            borderColor: 'var(--border-color)',
            background: 'var(--bg-secondary)',
            flexWrap: 'wrap',
          }}
        >
          <span style={{ fontSize: '0.73rem', color: isDirty ? '#d97706' : 'var(--text-secondary)', fontWeight: 600 }}>
            {isDirty ? 'មានការកែប្រែមិនទាន់រក្សាទុក' : 'រាល់ការរក្សាទុកនឹង Sync ទៅសន្លឹកពិន្ទុ A5 ភ្លាមៗ'}
          </span>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={onClose}
              style={{
                padding: '0.42rem 0.85rem',
                borderRadius: '8px',
                borderWidth: '1px',
                borderStyle: 'solid',
                borderColor: 'var(--border-color)',
                background: 'var(--modal-bg, #ffffff)',
                color: 'var(--text-primary)',
                fontSize: '0.8rem',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              បិទ
            </button>
            <button
              type="button"
              disabled={isSaving}
              onClick={() => void handleSave(false)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.28rem',
                padding: '0.42rem 0.92rem',
                borderRadius: '8px',
                borderWidth: '0',
                background: '#2563eb',
                color: '#ffffff',
                fontSize: '0.8rem',
                fontWeight: 700,
                cursor: isSaving ? 'wait' : 'pointer',
                opacity: isSaving ? 0.7 : 1,
              }}
            >
              <AppIcon name="check" size={14} strokeWidth={2.5} />
              <span>{isSaving ? 'កំពុងរក្សាទុក...' : 'រក្សាទុក'}</span>
            </button>
            {activeIndex < students.length - 1 && (
              <button
                type="button"
                disabled={isSaving}
                onClick={() => void handleSave(true)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.28rem',
                  padding: '0.42rem 0.92rem',
                  borderRadius: '8px',
                  borderWidth: '0',
                  background: '#059669',
                  color: '#ffffff',
                  fontSize: '0.8rem',
                  fontWeight: 700,
                  cursor: isSaving ? 'wait' : 'pointer',
                  opacity: isSaving ? 0.7 : 1,
                }}
              >
                <span>រក្សាទុក & បន្ត</span>
                <AppIcon name="chevron-right" size={14} strokeWidth={2.5} />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

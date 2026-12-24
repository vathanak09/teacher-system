"use client";
import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import {
  classService,
  homeworkR2Service,
  patchTeacherTrackingMonth,
  settingsService,
  studentService,
  teacherService,
  teacherTrackingService,
  topicPrintRequestService,
} from '@/services/db';
import StudentTaskTrackerModal from '@/components/classes/StudentTaskTrackerModal';
import { HomeworkWeekCellList } from '@/components/classes/HomeworkWeekCellList';
import {
  filterHomeworksForTeacherWeek,
  getClassesForTeacher,
  normalizeTaskTracker,
  sortTrackersNewestFirst,
  type ClassStudentTaskTracker,
} from '@/components/classes/studentTaskTrackerModel';
import MultiSelectDropdown from '@/components/MultiSelectDropdown';
import MultiSortDropdown from '@/components/MultiSortDropdown';
import ColumnHeaderControl, { ActiveColumnFiltersBar } from '@/components/table/ColumnHeaderControl';
import {
  applyColumnFilters,
  extractCascadingColumnOptions,
  setColumnFilterValues,
  type ColumnFiltersMap,
} from '@/utils/tableColumnFilter';
import { useConfirm } from '@/components/ConfirmDialog';
import { AppIcon } from '@/components/AppIcons';
import SearchClearButton from '@/components/SearchClearButton';
import { sortListByRules, usePersistedSortRules } from '@/utils/multiSort';
import {
  BuiltinColumnKey,
  CompletionDropdownStatus,
  CustomTrackingColumn,
  EXAM_WEEK_KEY,
  ExamScheduleConfig,
  HOMEWORK_STATUS_LABELS,
  KHMER_MONTHS,
  MonthlyTrackingDoc,
  ScreenshotScope,
  TeacherWeekEntry,
  TrackingColumnTemplate,
  VIDEO_STATUS_LABELS,
  ViewTab,
  WEEK_META,
  WeekKey,
  applyDropdownStatusChange,
  applyStatusCountChange,
  buildGroupChatSummaryText,
  buildMonthlyTeacherSummaries,
  evaluateWeekEntry,
  exportTrackingExcel,
  formatIsoDateKh,
  formatMinutesLabel,
  getCurrentCalendarMonthKey,
  hasAnyExamScheduleDate,
  hasExamConfigActive,
  isColumnHiddenForTab,
  isCustomColActiveInWeek,
  isExamWeek,
  normalizeEntry,
  resolveCurrentWeekForMonth,
  sanitizeCustomColumns,
  sanitizeCustomValues,
  sanitizeHiddenColumnsByTab,
  toNonNegInt,
} from '@/components/teacher-tracking/trackingModel';
import {
  ExamHeaderConfig,
  ExamStagesCell,
  IntStepper,
  SpecialTaskCell,
  StatusCountNoteCell,
  TeacherAvatar,
} from '@/components/teacher-tracking/TrackingControls';
import {
  ColumnVisibilityPopover,
  CustomColumnEditorModal,
} from '@/components/teacher-tracking/ColumnManagerModal';
import {
  CustomColumnCell,
  CustomColumnMonthlyCell,
} from '@/components/teacher-tracking/CustomColumnCell';
import ScreenshotReportBoard from '@/components/teacher-tracking/ScreenshotReportBoard';
import {
  MobileMonthlySummaryCards,
  MobileTeacherWeeklyEvaluator,
} from '@/components/teacher-tracking/MobileTeacherEvaluator';
import TopicPrintQueuePanel from '@/components/teacher-tracking/TopicPrintQueuePanel';
import { TopicPrintCellList, TopicPrintRequestModal } from '@/components/teacher-tracking/TopicPrintRequestModal';
import {
  TopicPrintRequest,
  filterTopicPrintRequests,
  mergeRequestIntoTopicTitle,
} from '@/components/teacher-tracking/topicPrintModel';
import ExamNoticeModal from '@/components/teacher-tracking/ExamNoticeModal';
import CommentThreadButton from '@/components/communication/CommentThreadPopover';
import {
  ADMIN_PARTICIPANT_ID,
  CommentThreadsMap,
  buildTrackingTaskThreadKey,
  subscribeAllCommentThreads,
} from '@/services/db/communicationService';
import { useBackClose } from '@/utils/useBackClose';
import {
  EXPORT_QUALITY_OPTIONS,
  ExportQualityScale,
  exportWideBoardAsPng,
} from '@/utils/printExport';

const TRACKING_TEMPLATE_LS_KEY = 'bsis_teacher_tracking_template_v1';

function readLocalTrackingTemplate(): TrackingColumnTemplate {
  if (typeof window === 'undefined') {
    return { customColumns: [], hiddenColumnsByTab: {} };
  }
  try {
    const raw = localStorage.getItem(TRACKING_TEMPLATE_LS_KEY);
    if (!raw) return { customColumns: [], hiddenColumnsByTab: {} };
    const parsed = JSON.parse(raw);
    return {
      customColumns: sanitizeCustomColumns(parsed?.customColumns),
      hiddenColumnsByTab: sanitizeHiddenColumnsByTab(parsed?.hiddenColumnsByTab),
    };
  } catch {
    return { customColumns: [], hiddenColumnsByTab: {} };
  }
}

export default function TeacherTrackingPage() {
  const router = useRouter();
  const confirmDialog = useConfirm();
  const [mounted, setMounted] = useState(false);
  const [role, setRole] = useState('');

  // Month & Year state
  const now = useMemo(() => new Date(), []);
  const initialMonthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const initialHasWeek5 = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate() > 28;
  const initialCurrentWeek = resolveCurrentWeekForMonth(initialMonthKey, initialHasWeek5, null, now);

  const [selectedYear, setSelectedYear] = useState<number>(now.getFullYear());
  const [selectedMonthNum, setSelectedMonthNum] = useState<number>(now.getMonth() + 1);
  const daysInSelectedMonth = useMemo(
    () => new Date(selectedYear, selectedMonthNum, 0).getDate(),
    [selectedYear, selectedMonthNum]
  );
  const defaultHasWeek5 = daysInSelectedMonth > 28;
  const monthKey = useMemo(
    () => `${selectedYear}-${String(selectedMonthNum).padStart(2, '0')}`,
    [selectedYear, selectedMonthNum]
  );
  const monthDisplayKh = useMemo(
    () => `ខែ${KHMER_MONTHS[selectedMonthNum - 1]} ឆ្នាំ ${selectedYear}`,
    [selectedMonthNum, selectedYear]
  );

  // Teachers & Filters
  const [allTeachers, setAllTeachers] = useState<any[]>([]);
  const [showInactiveTeachers, setShowInactiveTeachers] = useState(false);
  const [hiddenTeacherIds, setHiddenTeacherIds] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'complete' | 'incomplete' | 'issue'>('all');
  const [sortRules, setSortRules] = usePersistedSortRules(
    'bsis_sort_rules_teacher_tracking_v1',
    [
      'teacherId',
      'fullName',
      'subject',
      'topic',
      'homework',
      'video',
      'exam',
      'task',
      'completionPct',
      'absences',
      'lateCount',
    ],
    []
  );
  const [trackingColFilters, setTrackingColFilters] = useState<ColumnFiltersMap>({});

  // Tracking Document State for current month
  const [enableWeek5, setEnableWeek5] = useState(defaultHasWeek5);
  const [weekLabels, setWeekLabels] = useState<Partial<Record<WeekKey, string>>>({});
  const [examSchedules, setExamSchedules] = useState<Partial<Record<WeekKey, ExamScheduleConfig>>>({});
  const [customColumns, setCustomColumns] = useState<CustomTrackingColumn[]>([]);
  const [hiddenColumnsByTab, setHiddenColumnsByTab] = useState<Record<string, string[]>>({});
  const [hasColumnConfig, setHasColumnConfig] = useState(false);
  const [records, setRecords] = useState<Record<string, Partial<Record<WeekKey, Partial<TeacherWeekEntry>>>>>({});
  const [isLoadingDoc, setIsLoadingDoc] = useState(true);
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');

  // Column Builder & Bulk Actions Modals/Popovers
  const [isColEditorOpen, setIsColEditorOpen] = useState(false);
  const [editingCustomCol, setEditingCustomCol] = useState<CustomTrackingColumn | null>(null);
  const [isBulkMenuOpen, setIsBulkMenuOpen] = useState(false);
  const bulkMenuRef = useRef<HTMLDivElement | null>(null);
  const templateRef = useRef<TrackingColumnTemplate>(readLocalTrackingTemplate());
  const monthHasColConfigRef = useRef(false);

  // Navigation Tabs, Screenshot Modal & Exam Notice Letter Modal
  const [activeTab, setActiveTab] = useState<ViewTab>(initialCurrentWeek);
  const [screenshotScope, setScreenshotScope] = useState<ScreenshotScope>(initialCurrentWeek);
  const userPickedTabRef = useRef(false);
  const [screenshotLightCard, setScreenshotLightCard] = useState(true);
  const [screenshotShowDetails, setScreenshotShowDetails] = useState(true);
  const [screenshotQuality, setScreenshotQuality] = useState<ExportQualityScale>(4);
  const [isExportingShotPng, setIsExportingShotPng] = useState(false);
  const [entryLayoutMode, setEntryLayoutMode] = useState<'table' | 'single'>('table');
  const [selectedMobileTeacherId, setSelectedMobileTeacherId] = useState<string>('');
  const [deepLinkedTeacherId, setDeepLinkedTeacherId] = useState<string>('');
  const inlineScreenshotWrapRef = useRef<HTMLDivElement | null>(null);
  const fullscreenScreenshotWrapRef = useRef<HTMLDivElement | null>(null);
  const [isFullscreenShot, setIsFullscreenShot] = useState(false);
  const [hideFullscreenToolbar, setHideFullscreenToolbar] = useState(false);

  useEffect(() => {
    if (typeof window !== 'undefined' && window.innerWidth <= 768) {
      setEntryLayoutMode('single');
    }
  }, []);

  const handleSaveScreenshotPng = async (source: 'inline' | 'fullscreen') => {
    if (isExportingShotPng) return;
    const wrap =
      source === 'fullscreen'
        ? fullscreenScreenshotWrapRef.current
        : inlineScreenshotWrapRef.current;
    const boardEl = (wrap?.firstElementChild as HTMLElement | null) || wrap;
    if (!boardEl) return;

    setIsExportingShotPng(true);
    try {
      const scopeName =
        screenshotScope === 'monthly'
          ? 'សរុបខែ'
          : WEEK_META.find((w) => w.key === screenshotScope)?.label || screenshotScope;
      await exportWideBoardAsPng({
        element: boardEl,
        fileNameBase: `BSIS-របាយការណ៍គ្រូ-${scopeName}-${monthKey}`,
        scale: screenshotQuality,
        compactAutoFit: true,
        minWidthPx: 640,
        maxWidthPx: 1280,
      });
    } catch (err) {
      console.error('Failed to save screenshot report PNG:', err);
    } finally {
      setIsExportingShotPng(false);
    }
  };
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [allPrintRequests, setAllPrintRequests] = useState<TopicPrintRequest[]>([]);
  const [allTrackers, setAllTrackers] = useState<ClassStudentTaskTracker[]>([]);
  const [allClasses, setAllClasses] = useState<any[]>([]);
  const [allStudents, setAllStudents] = useState<any[]>([]);
  const [commentThreads, setCommentThreads] = useState<CommentThreadsMap>({});
  const [printModalTarget, setPrintModalTarget] = useState<{
    teacherId: string;
    teacherName: string;
    weekKey: WeekKey;
    editingRequest?: TopicPrintRequest | null;
  } | null>(null);
  const [homeworkModalTarget, setHomeworkModalTarget] = useState<{
    teacherId: string;
    teacherName: string;
    weekKey: WeekKey;
    classId?: string | null;
    trackerId?: string | null;
    createNew?: boolean;
  } | null>(null);
  const [isExamNoticeOpen, setIsExamNoticeOpen] = useState(false);

  useBackClose(Boolean(homeworkModalTarget), () => setHomeworkModalTarget(null), 'teacher-tracking:homework-modal');
  useBackClose(isColEditorOpen, () => setIsColEditorOpen(false), 'teacher-tracking:col-editor');
  useBackClose(isExamNoticeOpen, () => setIsExamNoticeOpen(false), 'teacher-tracking:exam-notice');
  useBackClose(isFullscreenShot, () => setIsFullscreenShot(false), 'teacher-tracking:fullscreen-shot');
  const [adminName, setAdminName] = useState('Admin');
  const [schoolName, setSchoolName] = useState(() =>
    typeof window !== 'undefined'
      ? localStorage.getItem('schoolName') || 'សាលាអន្តរជាតិប្រេនស្តម'
      : 'សាលាអន្តរជាតិប្រេនស្តម'
  );

  // Safe Debounced Auto-Save Refs
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inFlightRef = useRef(false);
  const dirtyMetaFieldsRef = useRef<
    Set<
      | 'enableWeek5'
      | 'hiddenTeacherIds'
      | 'weekLabels'
      | 'examSchedules'
      | 'customColumns'
      | 'hiddenColumnsByTab'
      | 'hasColumnConfig'
    >
  >(new Set());
  const dirtyRecordPathsRef = useRef<Set<string>>(new Set());
  const latestPayloadRef = useRef<{
    month: string;
    enableWeek5: boolean;
    hiddenTeacherIds: string[];
    weekLabels: Partial<Record<WeekKey, string>>;
    examSchedules: Partial<Record<WeekKey, ExamScheduleConfig>>;
    customColumns: CustomTrackingColumn[];
    hiddenColumnsByTab: Record<string, string[]>;
    hasColumnConfig: boolean;
    records: Record<string, Partial<Record<WeekKey, Partial<TeacherWeekEntry>>>>;
  }>({
    month: monthKey,
    enableWeek5: defaultHasWeek5,
    hiddenTeacherIds: [],
    weekLabels: {},
    examSchedules: {},
    customColumns: [],
    hiddenColumnsByTab: {},
    hasColumnConfig: false,
    records: {},
  });

  useEffect(() => {
    setMounted(true);
    const currentRole = localStorage.getItem('userRole') || '';
    const currentName = localStorage.getItem('userName') || 'Admin';
    setRole(currentRole);
    setAdminName(currentName);

    if (currentRole !== 'admin') {
      router.push('/dashboard');
      return;
    }

    try {
      const params = new URLSearchParams(window.location.search);
      const deepTid = params.get('teacherId') || '';
      const deepMonth = params.get('month') || '';
      const deepMode = params.get('mode') || '';

      if (/^\d{4}-\d{2}$/.test(deepMonth)) {
        const [yy, mm] = deepMonth.split('-').map(Number);
        if (yy && mm >= 1 && mm <= 12) {
          setSelectedYear(yy);
          setSelectedMonthNum(mm);
        }
      }
      if (deepTid) {
        setEntryLayoutMode('single');
        setSelectedMobileTeacherId(deepTid);
        setDeepLinkedTeacherId(deepTid);
      } else if (deepMode === 'single') {
        setEntryLayoutMode('single');
      }
      if (deepTid || deepMonth || deepMode) {
        try {
          window.history.replaceState(window.history.state, '', window.location.pathname);
        } catch {
          // ignore history replace error
        }
      }
    } catch {
      // ignore URL parse error
    }

    const unsubTeachers = teacherService.subscribeAll((data) => {
      const sorted = [...data].sort((a: any, b: any) =>
        String(a.teacherId || a.fullName || '').localeCompare(
          String(b.teacherId || b.fullName || ''),
          undefined,
          { numeric: true }
        )
      );
      setAllTeachers(sorted);
    });

    const unsubSettings = settingsService.subscribeOne('global', (docData) => {
      if (docData?.schoolName) {
        setSchoolName(String(docData.schoolName));
      }
    });

    const unsubPrintRequests = topicPrintRequestService.subscribeAll((list) => {
      setAllPrintRequests(filterTopicPrintRequests(list, { status: 'all' }));
    });

    const unsubTrackers = homeworkR2Service.subscribeAll((list) => {
      setAllTrackers(
        sortTrackersNewestFirst(
          (list || [])
            .map(normalizeTaskTracker)
            .filter((it): it is ClassStudentTaskTracker => Boolean(it))
        )
      );
    });

    const unsubClasses = classService.subscribeAll(setAllClasses);
    const unsubStudents = studentService.subscribeAll(setAllStudents);

    const unsubComments = subscribeAllCommentThreads((map) => {
      setCommentThreads(map);
    });

    const unsubTemplate = teacherTrackingService.subscribeOne('_template', (tplDoc: any) => {
      if (!tplDoc) return;
      const tpl: TrackingColumnTemplate = {
        customColumns: sanitizeCustomColumns(tplDoc.customColumns),
        hiddenColumnsByTab: sanitizeHiddenColumnsByTab(tplDoc.hiddenColumnsByTab),
      };
      templateRef.current = tpl;
      try {
        localStorage.setItem(TRACKING_TEMPLATE_LS_KEY, JSON.stringify(tpl));
      } catch {
        // ignore storage errors
      }
      if (!monthHasColConfigRef.current) {
        setCustomColumns(tpl.customColumns);
        setHiddenColumnsByTab(tpl.hiddenColumnsByTab);
        latestPayloadRef.current = {
          ...latestPayloadRef.current,
          customColumns: tpl.customColumns,
          hiddenColumnsByTab: tpl.hiddenColumnsByTab,
        };
      }
    });

    return () => {
      unsubTeachers();
      unsubSettings();
      unsubPrintRequests();
      unsubTrackers();
      unsubClasses();
      unsubStudents();
      unsubComments();
      unsubTemplate();
    };
  }, [router]);

  // Close Bulk Action dropdown on outside click
  useEffect(() => {
    if (!isBulkMenuOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (bulkMenuRef.current && !bulkMenuRef.current.contains(e.target as Node)) {
        setIsBulkMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [isBulkMenuOpen]);

  // Subscribe to selected month's RTDB tracking doc
  useEffect(() => {
    if (role !== 'admin') return;
    setIsLoadingDoc(true);
    userPickedTabRef.current = false;
    const monthDefaultWeek = resolveCurrentWeekForMonth(monthKey, defaultHasWeek5, null);
    setActiveTab((prev) =>
      prev === 'monthly' || prev === 'screenshot' ? prev : monthDefaultWeek
    );
    setScreenshotScope((prev) => (prev === 'monthly' ? prev : monthDefaultWeek));

    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    dirtyMetaFieldsRef.current.clear();
    dirtyRecordPathsRef.current.clear();

    const unsubDoc = teacherTrackingService.subscribeOne(monthKey, (doc: MonthlyTrackingDoc | null) => {
      if (saveTimerRef.current || inFlightRef.current) {
        setIsLoadingDoc(false);
        return;
      }

      let storedHiddenFallback: string[] = [];
      try {
        const raw = localStorage.getItem('teacherTracking_hiddenIds');
        const parsed = raw ? JSON.parse(raw) : [];
        if (Array.isArray(parsed)) storedHiddenFallback = parsed;
      } catch {
        storedHiddenFallback = [];
      }

      const fallbackTpl = templateRef.current;

      if (doc) {
        const hasAnyW5Data =
          Boolean(doc.examSchedules?.w5 && hasExamConfigActive(doc.examSchedules.w5)) ||
          Object.values(doc.records || {}).some((teacherRec) => Boolean(teacherRec?.w5));
        const nextW5 =
          doc.enableWeek5 !== undefined
            ? Boolean(doc.enableWeek5) || hasAnyW5Data
            : defaultHasWeek5 || hasAnyW5Data;
        const nextHidden = Array.isArray(doc.hiddenTeacherIds) ? doc.hiddenTeacherIds : [];
        const nextLabels = doc.weekLabels || {};
        const nextExams = doc.examSchedules || {};
        const nextRecords = doc.records || {};
        const docHasConfig =
          Boolean(doc.hasColumnConfig) ||
          (Array.isArray(doc.customColumns) && doc.customColumns.length > 0) ||
          Boolean(doc.hiddenColumnsByTab && Object.keys(doc.hiddenColumnsByTab).length > 0);
        const nextCustomCols = docHasConfig
          ? sanitizeCustomColumns(doc.customColumns)
          : fallbackTpl.customColumns;
        const nextHiddenColsByTab = docHasConfig
          ? sanitizeHiddenColumnsByTab(doc.hiddenColumnsByTab)
          : fallbackTpl.hiddenColumnsByTab;

        monthHasColConfigRef.current = docHasConfig;
        setHasColumnConfig(docHasConfig);
        setEnableWeek5(nextW5);
        setHiddenTeacherIds(nextHidden);
        setWeekLabels(nextLabels);
        setExamSchedules(nextExams);
        setCustomColumns(nextCustomCols);
        setHiddenColumnsByTab(nextHiddenColsByTab);
        setRecords(nextRecords);
        latestPayloadRef.current = {
          month: monthKey,
          enableWeek5: nextW5,
          hiddenTeacherIds: nextHidden,
          weekLabels: nextLabels,
          examSchedules: nextExams,
          customColumns: nextCustomCols,
          hiddenColumnsByTab: nextHiddenColsByTab,
          hasColumnConfig: docHasConfig,
          records: nextRecords,
        };
        if (!userPickedTabRef.current) {
          const resolvedWeek = resolveCurrentWeekForMonth(monthKey, nextW5, nextLabels);
          setActiveTab((prev) =>
            prev === 'monthly' || prev === 'screenshot' ? prev : resolvedWeek
          );
          setScreenshotScope((prev) => (prev === 'monthly' ? prev : resolvedWeek));
        }
      } else {
        monthHasColConfigRef.current = false;
        setHasColumnConfig(false);
        setEnableWeek5(defaultHasWeek5);
        setHiddenTeacherIds(storedHiddenFallback);
        setWeekLabels({});
        setExamSchedules({});
        setCustomColumns(fallbackTpl.customColumns);
        setHiddenColumnsByTab(fallbackTpl.hiddenColumnsByTab);
        setRecords({});
        latestPayloadRef.current = {
          month: monthKey,
          enableWeek5: defaultHasWeek5,
          hiddenTeacherIds: storedHiddenFallback,
          weekLabels: {},
          examSchedules: {},
          customColumns: fallbackTpl.customColumns,
          hiddenColumnsByTab: fallbackTpl.hiddenColumnsByTab,
          hasColumnConfig: false,
          records: {},
        };
        if (!userPickedTabRef.current) {
          const resolvedWeek = resolveCurrentWeekForMonth(monthKey, defaultHasWeek5, null);
          setActiveTab((prev) =>
            prev === 'monthly' || prev === 'screenshot' ? prev : resolvedWeek
          );
          setScreenshotScope((prev) => (prev === 'monthly' ? prev : resolvedWeek));
        }
      }
      setIsLoadingDoc(false);
    });

    return () => {
      unsubDoc();
    };
  }, [monthKey, role, defaultHasWeek5]);

  // Close fullscreen screenshot on ESC
  useEffect(() => {
    if (!isFullscreenShot) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (hideFullscreenToolbar) setHideFullscreenToolbar(false);
        else setIsFullscreenShot(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isFullscreenShot, hideFullscreenToolbar]);

  // Keep activeTab & screenshotScope valid if Week 5 is disabled
  useEffect(() => {
    if (!enableWeek5) {
      if (activeTab === 'w5') setActiveTab('w4');
      if (screenshotScope === 'w5') setScreenshotScope('w4');
    }
  }, [enableWeek5, activeTab, screenshotScope]);

  const flushSave = useCallback(async () => {
    const payload = latestPayloadRef.current;
    const metaFieldsToSave = Array.from(dirtyMetaFieldsRef.current);
    const recordPathsToSave = Array.from(dirtyRecordPathsRef.current);

    if (metaFieldsToSave.length === 0 && recordPathsToSave.length === 0) {
      setSaveState('saved');
      return;
    }

    dirtyMetaFieldsRef.current.clear();
    dirtyRecordPathsRef.current.clear();

    const updatesMap: Record<string, unknown> = {};
    for (const metaKey of metaFieldsToSave) {
      if (metaKey === 'enableWeek5') updatesMap.enableWeek5 = payload.enableWeek5;
      else if (metaKey === 'hiddenTeacherIds') updatesMap.hiddenTeacherIds = payload.hiddenTeacherIds;
      else if (metaKey === 'weekLabels') updatesMap.weekLabels = payload.weekLabels;
      else if (metaKey === 'examSchedules') updatesMap.examSchedules = payload.examSchedules;
      else if (metaKey === 'customColumns')
        updatesMap.customColumns = sanitizeCustomColumns(payload.customColumns);
      else if (metaKey === 'hiddenColumnsByTab')
        updatesMap.hiddenColumnsByTab = sanitizeHiddenColumnsByTab(payload.hiddenColumnsByTab);
      else if (metaKey === 'hasColumnConfig') updatesMap.hasColumnConfig = payload.hasColumnConfig;
    }

    for (const pathKey of recordPathsToSave) {
      const slashIdx = pathKey.indexOf('/');
      if (slashIdx <= 0) continue;
      const tid = pathKey.slice(0, slashIdx);
      const wk = pathKey.slice(slashIdx + 1) as WeekKey;
      const entry = payload.records?.[tid]?.[wk];
      if (!entry) continue;
      const cleanEntry: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(entry)) {
        if (k === 'customValues') {
          const cleanCv = sanitizeCustomValues(v);
          cleanEntry.customValues = cleanCv;
        } else if (v !== undefined) {
          cleanEntry[k] = v;
        }
      }
      updatesMap[`records/${tid}/${wk}`] = cleanEntry;
    }

    if (Object.keys(updatesMap).length === 0) {
      setSaveState('saved');
      return;
    }

    inFlightRef.current = true;
    setSaveState('saving');
    let saveFailed = false;
    try {
      await patchTeacherTrackingMonth(payload.month, updatesMap);
      if (
        dirtyMetaFieldsRef.current.size === 0 &&
        dirtyRecordPathsRef.current.size === 0 &&
        !saveTimerRef.current
      ) {
        setSaveState('saved');
      }
    } catch (err) {
      saveFailed = true;
      for (const metaKey of metaFieldsToSave) dirtyMetaFieldsRef.current.add(metaKey);
      for (const pathKey of recordPathsToSave) dirtyRecordPathsRef.current.add(pathKey);
      console.error('Failed saving teacher tracking:', err);
      setSaveState('error');
    } finally {
      inFlightRef.current = false;
      if (
        !saveFailed &&
        !saveTimerRef.current &&
        (dirtyMetaFieldsRef.current.size > 0 || dirtyRecordPathsRef.current.size > 0)
      ) {
        void flushSave();
      }
    }
  }, []);

  const scheduleSavePatch = useCallback(
    (
      patch: Partial<{
        enableWeek5: boolean;
        hiddenTeacherIds: string[];
        weekLabels: Partial<Record<WeekKey, string>>;
        examSchedules: Partial<Record<WeekKey, ExamScheduleConfig>>;
        customColumns: CustomTrackingColumn[];
        hiddenColumnsByTab: Record<string, string[]>;
        hasColumnConfig: boolean;
        records: Record<string, Partial<Record<WeekKey, Partial<TeacherWeekEntry>>>>;
      }>,
      immediate = false
    ) => {
      if ('enableWeek5' in patch) dirtyMetaFieldsRef.current.add('enableWeek5');
      if ('hiddenTeacherIds' in patch) dirtyMetaFieldsRef.current.add('hiddenTeacherIds');
      if ('weekLabels' in patch) dirtyMetaFieldsRef.current.add('weekLabels');
      if ('examSchedules' in patch) dirtyMetaFieldsRef.current.add('examSchedules');
      if ('customColumns' in patch) dirtyMetaFieldsRef.current.add('customColumns');
      if ('hiddenColumnsByTab' in patch) dirtyMetaFieldsRef.current.add('hiddenColumnsByTab');
      if ('hasColumnConfig' in patch) dirtyMetaFieldsRef.current.add('hasColumnConfig');

      // Also persist template changes on column layout when modified explicitly
      if ('hasColumnConfig' in patch && patch.hasColumnConfig) {
        monthHasColConfigRef.current = true;
        setHasColumnConfig(true);
      }

      latestPayloadRef.current = {
        ...latestPayloadRef.current,
        month: monthKey,
        ...patch,
      };
      setSaveState('saving');
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      if (immediate) {
        void flushSave();
      } else {
        saveTimerRef.current = setTimeout(() => {
          saveTimerRef.current = null;
          void flushSave();
        }, 380);
      }
    },
    [monthKey, flushSave]
  );

  const activeWeeks = useMemo(
    () => (enableWeek5 ? WEEK_META : WEEK_META.slice(0, 4)),
    [enableWeek5]
  );

  const eligibleTeachers = useMemo(
    () => allTeachers.filter((t) => showInactiveTeachers || t.status !== 'ឈប់បង្រៀន'),
    [allTeachers, showInactiveTeachers]
  );

  const teacherFilterOptions = useMemo(
    () =>
      eligibleTeachers.map((t) => ({
        value: t.id,
        label: t.subject ? `${t.fullName} (${t.subject})` : t.fullName,
      })),
    [eligibleTeachers]
  );

  const selectedVisibleTeacherIds = useMemo(() => {
    const hiddenSet = new Set(hiddenTeacherIds);
    return eligibleTeachers.filter((t) => !hiddenSet.has(t.id)).map((t) => t.id);
  }, [eligibleTeachers, hiddenTeacherIds]);

  const handleVisibleTeachersChange = useCallback(
    (nextSelectedIds: string[]) => {
      const nextSelectedSet = new Set(nextSelectedIds);
      const eligibleIdSet = new Set(eligibleTeachers.map((t) => t.id));
      const preservedOtherHidden = hiddenTeacherIds.filter((id) => !eligibleIdSet.has(id));
      const newlyHiddenEligible = eligibleTeachers
        .filter((t) => !nextSelectedSet.has(t.id))
        .map((t) => t.id);
      const nextHidden = [...preservedOtherHidden, ...newlyHiddenEligible];

      setHiddenTeacherIds(nextHidden);
      try {
        localStorage.setItem('teacherTracking_hiddenIds', JSON.stringify(nextHidden));
      } catch {
        // ignore storage quota errors
      }
      scheduleSavePatch({ hiddenTeacherIds: nextHidden }, true);
    },
    [eligibleTeachers, hiddenTeacherIds, scheduleSavePatch]
  );

  const visibleTeachers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const hiddenSet = new Set(hiddenTeacherIds);
    const list = eligibleTeachers.filter((t) => {
      if (hiddenSet.has(t.id)) return false;
      if (!q) return true;
      return (
        String(t.fullName || '').toLowerCase().includes(q) ||
        String(t.englishName || '').toLowerCase().includes(q) ||
        String(t.subject || '').toLowerCase().includes(q) ||
        String(t.teacherId || '').toLowerCase().includes(q)
      );
    });
    if (deepLinkedTeacherId && !q && !list.some((t) => t.id === deepLinkedTeacherId)) {
      const focused = allTeachers.find((t) => t.id === deepLinkedTeacherId);
      if (focused) return [focused, ...list];
    }
    return list;
  }, [eligibleTeachers, allTeachers, hiddenTeacherIds, searchQuery, deepLinkedTeacherId]);

  const updateTeacherWeek = useCallback(
    (
      teacherId: string,
      week: WeekKey,
      updater: (prev: TeacherWeekEntry) => TeacherWeekEntry,
      immediate = false
    ) => {
      setRecords((prevRecords) => {
        const currentEntry = normalizeEntry(prevRecords?.[teacherId]?.[week]);
        const updatedEntry = updater(currentEntry);
        const nextRecords = {
          ...prevRecords,
          [teacherId]: {
            ...(prevRecords?.[teacherId] || {}),
            [week]: updatedEntry,
          },
        };
        dirtyRecordPathsRef.current.add(`${teacherId}/${week}`);
        scheduleSavePatch({ records: nextRecords }, immediate);
        return nextRecords;
      });
    },
    [scheduleSavePatch]
  );

  const handleToggleWeek5 = (checked: boolean, switchToW5 = false) => {
    setEnableWeek5(checked);
    if (checked && switchToW5) {
      userPickedTabRef.current = true;
      setActiveTab('w5');
      setScreenshotScope('w5');
    }
    scheduleSavePatch({ enableWeek5: checked }, true);
  };

  const handleSelectManualTab = (nextTab: ViewTab) => {
    userPickedTabRef.current = true;
    setActiveTab(nextTab);
    if (nextTab !== 'screenshot') {
      setScreenshotScope(nextTab);
    }
  };

  const realCurrentMonthKey = getCurrentCalendarMonthKey();
  const currentCalendarWeekKey: WeekKey | null = useMemo(() => {
    if (monthKey !== realCurrentMonthKey) return null;
    return resolveCurrentWeekForMonth(monthKey, enableWeek5, weekLabels);
  }, [monthKey, realCurrentMonthKey, enableWeek5, weekLabels]);

  const handleJumpToCurrentWeek = () => {
    const todayNow = new Date();
    const y = todayNow.getFullYear();
    const m = todayNow.getMonth() + 1;
    userPickedTabRef.current = false;
    if (selectedYear !== y || selectedMonthNum !== m) {
      setSelectedYear(y);
      setSelectedMonthNum(m);
    } else {
      const targetWk = resolveCurrentWeekForMonth(monthKey, enableWeek5, weekLabels, todayNow);
      setActiveTab(targetWk);
      setScreenshotScope(targetWk);
    }
  };

  const handleWeekLabelChange = (week: WeekKey, labelText: string) => {
    setWeekLabels((prev) => {
      const next = { ...prev, [week]: labelText };
      scheduleSavePatch({ weekLabels: next }, false);
      return next;
    });
  };

  const handleExamScheduleChange = (week: WeekKey, nextCfg: ExamScheduleConfig) => {
    const resolvedCfg: ExamScheduleConfig = {
      ...nextCfg,
      issuerName: nextCfg.issuerName !== undefined ? nextCfg.issuerName : adminName,
    };
    setExamSchedules((prev) => {
      const next = { ...prev, [week]: resolvedCfg };
      scheduleSavePatch({ examSchedules: next }, true);
      return next;
    });
  };

  const isWeekTab = activeTab !== 'monthly' && activeTab !== 'screenshot';
  const currentWeekKey: WeekKey = isWeekTab ? activeTab : 'w1';

  const persistTemplateMeta = useCallback(
    (nextCols: CustomTrackingColumn[], nextHiddenByTab: Record<string, string[]>) => {
      const cleanCols = sanitizeCustomColumns(nextCols);
      const cleanHidden = sanitizeHiddenColumnsByTab(nextHiddenByTab);
      templateRef.current = { customColumns: cleanCols, hiddenColumnsByTab: cleanHidden };
      try {
        localStorage.setItem(
          TRACKING_TEMPLATE_LS_KEY,
          JSON.stringify({ customColumns: cleanCols, hiddenColumnsByTab: cleanHidden })
        );
      } catch {
        // ignore storage quota errors
      }
      void patchTeacherTrackingMonth('_template', {
        customColumns: cleanCols,
        hiddenColumnsByTab: cleanHidden,
      }).catch((err) => {
        console.error('Failed saving tracking template:', err);
      });
    },
    []
  );

  const updateCustomCellValue = useCallback(
    (
      teacherId: string,
      week: WeekKey,
      colId: string,
      nextVal: string | number | boolean,
      immediate = false
    ) => {
      updateTeacherWeek(
        teacherId,
        week,
        (prev) => ({
          ...prev,
          customValues: {
            ...(prev.customValues || {}),
            [colId]: nextVal,
          },
        }),
        immediate
      );
    },
    [updateTeacherWeek]
  );

  const handleToggleColumnVisibility = useCallback(
    (colId: string, scope: 'thisTab' | 'allTabs') => {
      setHiddenColumnsByTab((prev) => {
        const next: Record<string, string[]> = { ...prev };
        const tabKey = activeTab === 'screenshot' ? screenshotScope : activeTab;

        if (scope === 'thisTab') {
          const curList = prev[tabKey] ?? prev._default ?? [];
          const has = curList.includes(colId);
          const updated = has ? curList.filter((id) => id !== colId) : [...curList, colId];
          if (updated.length > 0) next[tabKey] = updated;
          else delete next[tabKey];
        } else {
          const allScopes = ['w1', 'w2', 'w3', 'w4', 'w5', 'monthly', '_default'];
          const currentlyHidden = isColumnHiddenForTab(prev, tabKey, colId);
          for (const sk of allScopes) {
            const curList = prev[sk] ?? prev._default ?? [];
            const updated = currentlyHidden
              ? curList.filter((id) => id !== colId)
              : Array.from(new Set([...curList, colId]));
            if (updated.length > 0) next[sk] = updated;
            else delete next[sk];
          }
        }

        const sanitized = sanitizeHiddenColumnsByTab(next);
        scheduleSavePatch(
          { hiddenColumnsByTab: sanitized, customColumns, hasColumnConfig: true },
          true
        );
        persistTemplateMeta(customColumns, sanitized);
        return sanitized;
      });
    },
    [activeTab, screenshotScope, customColumns, scheduleSavePatch, persistTemplateMeta]
  );

  const handleApplyColumnPreset = useCallback(
    (preset: 'showAll' | 'compact', scope: 'thisTab' | 'allTabs') => {
      setHiddenColumnsByTab((prev) => {
        const next: Record<string, string[]> = { ...prev };
        const tabKey = activeTab === 'screenshot' ? screenshotScope : activeTab;
        const compactHidden: string[] = ['note', 'exam'];

        const scopesToUpdate =
          scope === 'thisTab'
            ? [tabKey]
            : ['w1', 'w2', 'w3', 'w4', 'w5', 'monthly', '_default'];

        for (const sk of scopesToUpdate) {
          if (preset === 'showAll') {
            delete next[sk];
          } else {
            next[sk] = compactHidden;
          }
        }

        const sanitized = sanitizeHiddenColumnsByTab(next);
        scheduleSavePatch(
          { hiddenColumnsByTab: sanitized, customColumns, hasColumnConfig: true },
          true
        );
        persistTemplateMeta(customColumns, sanitized);
        return sanitized;
      });
    },
    [activeTab, screenshotScope, customColumns, scheduleSavePatch, persistTemplateMeta]
  );

  const handleSaveCustomColumn = useCallback(
    (col: CustomTrackingColumn, saveToTemplate: boolean) => {
      setCustomColumns((prev) => {
        const exists = prev.some((c) => c.id === col.id);
        const nextCols = sanitizeCustomColumns(
          exists ? prev.map((c) => (c.id === col.id ? col : c)) : [...prev, col]
        );
        scheduleSavePatch(
          { customColumns: nextCols, hiddenColumnsByTab, hasColumnConfig: true },
          true
        );
        if (saveToTemplate) {
          persistTemplateMeta(nextCols, hiddenColumnsByTab);
        }
        return nextCols;
      });
    },
    [hiddenColumnsByTab, scheduleSavePatch, persistTemplateMeta]
  );

  const handleDeleteCustomColumn = useCallback(
    async (colId: string) => {
      const target = customColumns.find((c) => c.id === colId);
      const ok = await confirmDialog({
        title: 'លុប Column ផ្ទាល់ខ្លួន',
        message: `តើអ្នកប្រាកដជាចង់លុប Column "${target?.label || ''}" មែនទេ?`,
        confirmText: 'លុបចេញ',
        cancelText: 'បោះបង់',
        variant: 'danger',
      });
      if (!ok) return;

      const nextCols = customColumns.filter((c) => c.id !== colId);
      const nextHidden: Record<string, string[]> = {};
      for (const [k, arr] of Object.entries(hiddenColumnsByTab)) {
        const filtered = arr.filter((id) => id !== colId);
        if (filtered.length > 0) nextHidden[k] = filtered;
      }

      setCustomColumns(nextCols);
      setHiddenColumnsByTab(nextHidden);
      scheduleSavePatch(
        { customColumns: nextCols, hiddenColumnsByTab: nextHidden, hasColumnConfig: true },
        true
      );
      persistTemplateMeta(nextCols, nextHidden);
    },
    [customColumns, hiddenColumnsByTab, confirmDialog, scheduleSavePatch, persistTemplateMeta]
  );

  const handleMoveCustomColumn = useCallback(
    (colId: string, dir: -1 | 1) => {
      setCustomColumns((prev) => {
        const idx = prev.findIndex((c) => c.id === colId);
        if (idx < 0) return prev;
        const swapIdx = idx + dir;
        if (swapIdx < 0 || swapIdx >= prev.length) return prev;
        const nextCols = [...prev];
        [nextCols[idx], nextCols[swapIdx]] = [nextCols[swapIdx], nextCols[idx]];
        scheduleSavePatch(
          { customColumns: nextCols, hiddenColumnsByTab, hasColumnConfig: true },
          true
        );
        persistTemplateMeta(nextCols, hiddenColumnsByTab);
        return nextCols;
      });
    },
    [hiddenColumnsByTab, scheduleSavePatch, persistTemplateMeta]
  );

  const monthlySummaries = useMemo(
    () =>
      buildMonthlyTeacherSummaries(
        visibleTeachers,
        activeWeeks,
        records,
        examSchedules,
        customColumns
      ),
    [visibleTeachers, activeWeeks, records, examSchedules, customColumns]
  );

  const monthlySummaryByTeacherId = useMemo(() => {
    const map = new Map<string, (typeof monthlySummaries)[number]>();
    for (const s of monthlySummaries) {
      map.set(s.teacher.id, s);
    }
    return map;
  }, [monthlySummaries]);

  const trackingColExtractors = useMemo((): Record<string, (t: any) => unknown> => {
    const wkExamCfg = isExamWeek(currentWeekKey) ? examSchedules?.[currentWeekKey] : undefined;
    return {
      fullName: (t) => t.fullName || '',
      topic: (t) => {
        if (activeTab === 'monthly') {
          return `${monthlySummaryByTeacherId.get(t.id)?.totalTopics ?? 0} Topic`;
        }
        const entry = normalizeEntry(records?.[t.id]?.[currentWeekKey]);
        return entry.topicDone ? `រួច (${entry.topicCount})` : 'មិនទាន់';
      },
      homework: (t) => {
        if (activeTab === 'monthly') {
          return `${monthlySummaryByTeacherId.get(t.id)?.totalHomeworkCount ?? 0}`;
        }
        const entry = normalizeEntry(records?.[t.id]?.[currentWeekKey]);
        return HOMEWORK_STATUS_LABELS[entry.homeworkStatus] || entry.homeworkStatus || '';
      },
      video: (t) => {
        if (activeTab === 'monthly') {
          return `${monthlySummaryByTeacherId.get(t.id)?.totalVideoCount ?? 0}`;
        }
        const entry = normalizeEntry(records?.[t.id]?.[currentWeekKey]);
        return VIDEO_STATUS_LABELS[entry.videoStatus] || entry.videoStatus || '';
      },
      exam: (t) => {
        if (activeTab === 'monthly') {
          const s = monthlySummaryByTeacherId.get(t.id);
          return s && s.examCompletedWeeks > 0 ? 'រួចរាល់' : 'មិនទាន់';
        }
        const entry = normalizeEntry(records?.[t.id]?.[currentWeekKey]);
        const stages =
          (entry.examStage1Submitted ? 1 : 0) +
          (entry.examStage2Scored ? 1 : 0) +
          (entry.examStage3Result ? 1 : 0);
        return stages === 3 ? 'រួចរាល់ (3/3)' : stages > 0 ? `បាន ${stages}/3` : 'មិនទាន់';
      },
      task: (t) => {
        if (activeTab === 'monthly') {
          return `${monthlySummaryByTeacherId.get(t.id)?.completedTaskWeeks ?? 0}`;
        }
        const entry = normalizeEntry(records?.[t.id]?.[currentWeekKey]);
        const hasTask = entry.taskCount > 0 || Boolean(entry.taskDescription.trim());
        return hasTask ? (entry.taskDone ? 'សម្រេច' : 'កំពុងធ្វើ') : 'គ្មាន Task';
      },
      absences: (t) => {
        if (activeTab === 'monthly') {
          return `${monthlySummaryByTeacherId.get(t.id)?.totalAbsenceDays ?? 0} ថ្ងៃ`;
        }
        const entry = normalizeEntry(records?.[t.id]?.[currentWeekKey]);
        return `${entry.permissionDays + entry.absentDays} ថ្ងៃ`;
      },
      lateCount: (t) => {
        if (activeTab === 'monthly') {
          return `${monthlySummaryByTeacherId.get(t.id)?.lateCount ?? 0} ដង`;
        }
        const entry = normalizeEntry(records?.[t.id]?.[currentWeekKey]);
        return `${entry.lateCount} ដង`;
      },
      completionPct: (t) => {
        if (activeTab === 'monthly') {
          return `${monthlySummaryByTeacherId.get(t.id)?.completionPct ?? 0}%`;
        }
        const entry = normalizeEntry(records?.[t.id]?.[currentWeekKey]);
        const ev = evaluateWeekEntry(entry, wkExamCfg, currentWeekKey, customColumns);
        return ev.isComplete ? 'សម្រេច 100%' : 'មិនទាន់គ្រប់';
      },
    };
  }, [activeTab, currentWeekKey, examSchedules, records, customColumns, monthlySummaryByTeacherId]);

  const baseFilteredTeachers = useMemo(() => {
    const wkExamCfg = isExamWeek(currentWeekKey) ? examSchedules?.[currentWeekKey] : undefined;
    return visibleTeachers.filter((t) => {
      if (statusFilter === 'all') return true;
      if (activeTab === 'monthly') {
        const summary = monthlySummaryByTeacherId.get(t.id);
        if (!summary) return true;
        if (statusFilter === 'complete') return summary.completionPct === 100;
        if (statusFilter === 'incomplete') return summary.completionPct < 100;
        if (statusFilter === 'issue') return summary.totalAbsenceDays > 0 || summary.lateCount > 0;
        return true;
      }
      const entry = normalizeEntry(records?.[t.id]?.[currentWeekKey]);
      const ev = evaluateWeekEntry(entry, wkExamCfg, currentWeekKey, customColumns);
      if (statusFilter === 'complete') return ev.isComplete;
      if (statusFilter === 'incomplete') return !ev.isComplete;
      if (statusFilter === 'issue') {
        return entry.permissionDays > 0 || entry.absentDays > 0 || entry.lateCount > 0;
      }
      return true;
    });
  }, [
    visibleTeachers,
    statusFilter,
    activeTab,
    currentWeekKey,
    examSchedules,
    records,
    customColumns,
    monthlySummaryByTeacherId,
  ]);

  const displayedTeachers = useMemo(() => {
    const wkExamCfg = isExamWeek(currentWeekKey) ? examSchedules?.[currentWeekKey] : undefined;
    const filtered = applyColumnFilters(
      baseFilteredTeachers,
      trackingColFilters,
      trackingColExtractors
    );

    return sortListByRules(filtered, sortRules, (t, field) => {
      if (field === 'topic') {
        if (activeTab === 'monthly') return monthlySummaryByTeacherId.get(t.id)?.totalTopics ?? 0;
        const entry = normalizeEntry(records?.[t.id]?.[currentWeekKey]);
        return entry.topicDone ? Math.max(1, entry.topicCount || 1) : 0;
      }
      if (field === 'homework') {
        if (activeTab === 'monthly') return monthlySummaryByTeacherId.get(t.id)?.totalHomeworkCount ?? 0;
        const entry = normalizeEntry(records?.[t.id]?.[currentWeekKey]);
        return entry.homeworkCount || (entry.homeworkStatus === 'done' ? 1 : 0);
      }
      if (field === 'video') {
        if (activeTab === 'monthly') return monthlySummaryByTeacherId.get(t.id)?.totalVideoCount ?? 0;
        const entry = normalizeEntry(records?.[t.id]?.[currentWeekKey]);
        return entry.videoCount || (entry.videoStatus === 'done' ? 1 : 0);
      }
      if (field === 'exam') {
        if (activeTab === 'monthly') return monthlySummaryByTeacherId.get(t.id)?.examTotalStagesDone ?? 0;
        const entry = normalizeEntry(records?.[t.id]?.[currentWeekKey]);
        return (
          (entry.examStage1Submitted ? 1 : 0) +
          (entry.examStage2Scored ? 1 : 0) +
          (entry.examStage3Result ? 1 : 0)
        );
      }
      if (field === 'task') {
        if (activeTab === 'monthly') return monthlySummaryByTeacherId.get(t.id)?.completedTaskWeeks ?? 0;
        const entry = normalizeEntry(records?.[t.id]?.[currentWeekKey]);
        const hasTask = entry.taskCount > 0 || Boolean(entry.taskDescription.trim());
        return entry.taskDone ? 2 : hasTask ? 1 : 0;
      }
      if (field === 'completionPct') {
        if (activeTab === 'monthly') {
          return monthlySummaryByTeacherId.get(t.id)?.completionPct ?? 0;
        }
        const entry = normalizeEntry(records?.[t.id]?.[currentWeekKey]);
        const ev = evaluateWeekEntry(entry, wkExamCfg, currentWeekKey, customColumns);
        return ev.totalPoints > 0 ? Math.round((ev.earnedPoints / ev.totalPoints) * 100) : 0;
      }
      if (field === 'absences') {
        if (activeTab === 'monthly') {
          return monthlySummaryByTeacherId.get(t.id)?.totalAbsenceDays ?? 0;
        }
        const entry = normalizeEntry(records?.[t.id]?.[currentWeekKey]);
        return entry.permissionDays + entry.absentDays;
      }
      if (field === 'lateCount') {
        if (activeTab === 'monthly') {
          return monthlySummaryByTeacherId.get(t.id)?.lateCount ?? 0;
        }
        const entry = normalizeEntry(records?.[t.id]?.[currentWeekKey]);
        return entry.lateCount;
      }
      return t?.[field] ?? '';
    });
  }, [
    baseFilteredTeachers,
    trackingColFilters,
    trackingColExtractors,
    activeTab,
    currentWeekKey,
    examSchedules,
    records,
    customColumns,
    monthlySummaryByTeacherId,
    sortRules,
  ]);

  const displayedMonthlySummaries = useMemo(() => {
    return displayedTeachers
      .map((t) => monthlySummaryByTeacherId.get(t.id))
      .filter((s): s is NonNullable<typeof s> => Boolean(s));
  }, [displayedTeachers, monthlySummaryByTeacherId]);

  const handleBulkWeekAction = useCallback(
    async (
      action:
        | 'markAllTopicDone'
        | 'markAllHomeworkDone'
        | 'markAllVideoDone'
        | 'copyFromPrevWeek'
        | 'clearWeek'
    ) => {
      setIsBulkMenuOpen(false);
      if (displayedTeachers.length === 0) return;

      if (action === 'clearWeek') {
        const ok = await confirmDialog({
          title: `សម្អាតទិន្នន័យ (${WEEK_META.find((w) => w.key === currentWeekKey)?.label})`,
          message: `តើអ្នកប្រាកដជាចង់សម្អាតទិន្នន័យសប្តាហ៍នេះសម្រាប់គ្រូ ${displayedTeachers.length} នាក់មែនទេ?`,
          confirmText: 'សម្អាត',
          cancelText: 'បោះបង់',
          variant: 'danger',
        });
        if (!ok) return;
      }

      const weekIdx = WEEK_META.findIndex((w) => w.key === currentWeekKey);
      const prevWeekKey = weekIdx > 0 ? WEEK_META[weekIdx - 1].key : null;

      if (action === 'copyFromPrevWeek' && prevWeekKey) {
        const prevLabel = WEEK_META[weekIdx - 1].label;
        const ok = await confirmDialog({
          title: 'ចម្លងទិន្នន័យពីសប្តាហ៍មុន',
          message: `ចម្លងកិច្ចការពិសេស (Task), ចំណាំ និងតម្លៃ Column ថ្មី ពី ${prevLabel} មក ${WEEK_META[weekIdx].label}?`,
          confirmText: 'ចម្លងមក',
          cancelText: 'បោះបង់',
        });
        if (!ok) return;
      }

      setRecords((prevRecords) => {
        const nextRecords = { ...prevRecords };
        for (const teacher of displayedTeachers) {
          const cur = normalizeEntry(prevRecords?.[teacher.id]?.[currentWeekKey]);
          let updated: TeacherWeekEntry = cur;

          if (action === 'markAllTopicDone') {
            updated = {
              ...cur,
              topicDone: true,
              topicCount: Math.max(1, cur.topicCount),
            };
          } else if (action === 'markAllHomeworkDone') {
            updated = applyDropdownStatusChange(cur, 'homework', 'done');
          } else if (action === 'markAllVideoDone') {
            updated = applyDropdownStatusChange(cur, 'video', 'done');
          } else if (action === 'copyFromPrevWeek' && prevWeekKey) {
            const prevEntry = normalizeEntry(prevRecords?.[teacher.id]?.[prevWeekKey]);
            updated = {
              ...cur,
              taskCount: cur.taskCount || prevEntry.taskCount,
              taskDescription: cur.taskDescription || prevEntry.taskDescription,
              note: cur.note || prevEntry.note,
              customValues: {
                ...(prevEntry.customValues || {}),
                ...(cur.customValues || {}),
              },
            };
          } else if (action === 'clearWeek') {
            updated = normalizeEntry(null);
          }

          nextRecords[teacher.id] = {
            ...(nextRecords[teacher.id] || {}),
            [currentWeekKey]: updated,
          };
          dirtyRecordPathsRef.current.add(`${teacher.id}/${currentWeekKey}`);
        }
        scheduleSavePatch({ records: nextRecords }, true);
        return nextRecords;
      });
    },
    [displayedTeachers, currentWeekKey, confirmDialog, scheduleSavePatch]
  );

  const handleBulkToggleCustomCheckbox = useCallback(
    (col: CustomTrackingColumn) => {
      if (displayedTeachers.length === 0) return;
      const allChecked = displayedTeachers.every((t) =>
        Boolean(records?.[t.id]?.[currentWeekKey]?.customValues?.[col.id])
      );
      const nextBool = !allChecked;
      setRecords((prevRecords) => {
        const nextRecords = { ...prevRecords };
        for (const t of displayedTeachers) {
          const cur = normalizeEntry(prevRecords?.[t.id]?.[currentWeekKey]);
          nextRecords[t.id] = {
            ...(nextRecords[t.id] || {}),
            [currentWeekKey]: {
              ...cur,
              customValues: {
                ...(cur.customValues || {}),
                [col.id]: nextBool,
              },
            },
          };
          dirtyRecordPathsRef.current.add(`${t.id}/${currentWeekKey}`);
        }
        scheduleSavePatch({ records: nextRecords }, true);
        return nextRecords;
      });
    },
    [displayedTeachers, records, currentWeekKey, scheduleSavePatch]
  );

  // Global KPI totals across visible teachers
  const kpiStats = useMemo(() => {
    const teacherCount = monthlySummaries.length;
    const weeksCount = activeWeeks.length;
    let totalTopics = 0;
    let totalHomeworkCount = 0;
    let totalVideoCount = 0;
    let permissionTotal = 0;
    let absentTotal = 0;
    let lateCountTotal = 0;
    let lateMinutesTotal = 0;
    let perfectTeachers = 0;

    for (const s of monthlySummaries) {
      totalTopics += s.totalTopics;
      totalHomeworkCount += s.totalHomeworkCount;
      totalVideoCount += s.totalVideoCount;
      permissionTotal += s.permissionDays;
      absentTotal += s.absentDays;
      lateCountTotal += s.lateCount;
      lateMinutesTotal += s.lateMinutes;
      if (s.completionPct === 100 && weeksCount > 0) perfectTeachers += 1;
    }

    return {
      teacherCount,
      weeksCount,
      targetSlots: teacherCount * weeksCount,
      totalTopics,
      totalHomeworkCount,
      totalVideoCount,
      permissionTotal,
      absentTotal,
      totalAbsences: permissionTotal + absentTotal,
      lateCountTotal,
      lateMinutesTotal,
      perfectTeachers,
    };
  }, [monthlySummaries, activeWeeks]);

  const handleStepMonth = (delta: number) => {
    let m = selectedMonthNum + delta;
    let y = selectedYear;
    if (m < 1) {
      m = 12;
      y -= 1;
    } else if (m > 12) {
      m = 1;
      y += 1;
    }
    setSelectedMonthNum(m);
    setSelectedYear(y);
  };

  const openScreenshotView = (scope?: ScreenshotScope, fullscreen = false) => {
    const resolvedScope: ScreenshotScope =
      scope || (activeTab === 'screenshot' ? screenshotScope : activeTab);
    setScreenshotScope(resolvedScope);
    if (fullscreen) {
      setHideFullscreenToolbar(false);
      setIsFullscreenShot(true);
    } else {
      setActiveTab('screenshot');
    }
  };

  const handleCopyGroupChatSummary = async () => {
    const text = buildGroupChatSummaryText({
      scope: screenshotScope,
      monthDisplayKh,
      weekLabels,
      examSchedules,
      teachers: displayedTeachers,
      records,
      monthlySummaries: displayedMonthlySummaries,
      customColumns,
      hiddenColumnsByTab,
      activeWeeks,
    });
    try {
      await navigator.clipboard.writeText(text);
      setCopiedSummary(true);
      setTimeout(() => setCopiedSummary(false), 2400);
    } catch (e) {
      console.error('Copy failed:', e);
    }
  };

  const handleExportExcel = async () => {
    await exportTrackingExcel({
      monthKey,
      monthDisplayKh,
      activeWeeks,
      weekLabels,
      examSchedules,
      teachers: displayedTeachers,
      records,
      monthlySummaries: displayedMonthlySummaries,
      customColumns,
      hiddenColumnsByTab,
    });
  };

  if (role && role !== 'admin') return null;

  const activeColTabKey = activeTab === 'screenshot' ? screenshotScope : activeTab;
  const activeColTabLabel =
    activeColTabKey === 'monthly'
      ? 'បូកសរុបខែ'
      : WEEK_META.find((w) => w.key === activeColTabKey)?.label || 'សប្តាហ៍';
  const showCol = (colId: BuiltinColumnKey) =>
    !isColumnHiddenForTab(hiddenColumnsByTab, activeColTabKey, colId);
  const currentWeekHasExam = isExamWeek(currentWeekKey);
  const currentWeekInfo = WEEK_META.find((w) => w.key === currentWeekKey)!;
  const currentWeekIdx = activeWeeks.findIndex((w) => w.key === currentWeekKey);
  const currentExamCfg = currentWeekHasExam ? examSchedules?.[currentWeekKey] : undefined;
  const visibleWeekCustomCols = customColumns.filter(
    (c) =>
      isCustomColActiveInWeek(c, currentWeekKey) &&
      !isColumnHiddenForTab(hiddenColumnsByTab, currentWeekKey, c.id)
  );
  const visibleMonthlyCustomCols = customColumns.filter(
    (c) => !isColumnHiddenForTab(hiddenColumnsByTab, 'monthly', c.id)
  );
  const currentWeekCompletedCount = displayedTeachers.filter((t) =>
    evaluateWeekEntry(
      normalizeEntry(records?.[t.id]?.[currentWeekKey]),
      currentExamCfg,
      currentWeekKey,
      customColumns
    ).isComplete
  ).length;

  const w4ExamCfg = examSchedules?.[EXAM_WEEK_KEY];
  const activeMonthExamRibbons = hasExamConfigActive(w4ExamCfg)
    ? [{ label: 'សប្តាហ៍ទី ៤', cfg: w4ExamCfg! }]
    : [];

  const hiddenEligibleCount = eligibleTeachers.length - selectedVisibleTeacherIds.length;
  const teacherDropdownTriggerLabel =
    hiddenEligibleCount === 0
      ? `បង្ហាញគ្រូ៖ ទាំងអស់ (${eligibleTeachers.length})`
      : `បង្ហាញគ្រូ៖ ${selectedVisibleTeacherIds.length}/${eligibleTeachers.length} នាក់`;

  const renderTeacherVisibilityDropdown = () => (
    <MultiSelectDropdown
      options={teacherFilterOptions}
      selectedValues={selectedVisibleTeacherIds}
      onChange={handleVisibleTeachersChange}
      allLabel={`បង្ហាញគ្រូ៖ ទាំងអស់ (${eligibleTeachers.length})`}
      title="ជ្រើសរើសគ្រូបង្ហាញ"
      searchable={true}
      searchPlaceholder="ស្វែងរកឈ្មោះគ្រូ..."
      fixedTriggerLabel={teacherDropdownTriggerLabel}
      icon={
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
          <path d="M16 3.13a4 4 0 0 1 0 7.75" />
        </svg>
      }
    />
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.1rem', paddingBottom: '2.5rem' }}>
      {/* Top Page Title & Action Bar */}
      <div
        className="glass-panel"
        style={{
          padding: '1.15rem 1.35rem',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '1rem',
          borderLeft: '4px solid #0d9488',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
          <div
            style={{
              width: '44px',
              height: '44px',
              borderRadius: '12px',
              background: 'rgba(13, 148, 136, 0.14)',
              color: '#0d9488',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M9 11l3 3L22 4" />
              <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
            </svg>
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
              <h1 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                តាមដានការងារគ្រូបង្រៀន
              </h1>
              <span
                style={{
                  fontSize: '0.73rem',
                  fontWeight: 700,
                  padding: '0.2rem 0.55rem',
                  borderRadius: '999px',
                  background:
                    saveState === 'error'
                      ? 'rgba(239, 68, 68, 0.14)'
                      : saveState === 'saving'
                        ? 'rgba(245, 158, 11, 0.14)'
                        : 'rgba(16, 185, 129, 0.14)',
                  color:
                    saveState === 'error'
                      ? '#dc2626'
                      : saveState === 'saving'
                        ? '#d97706'
                        : '#059669',
                }}
              >
                {saveState === 'saving' ? (
                  'កំពុងរក្សាទុក...'
                ) : saveState === 'error' ? (
                  'បញ្ហាក្នុងការរក្សាទុក!'
                ) : (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                    <span>រក្សាទុក Auto តាមសប្តាហ៍ និងខែ</span>
                    <AppIcon name="check" size={11} strokeWidth={2.8} />
                  </span>
                )}
              </span>
            </div>
            <p style={{ margin: '0.2rem 0 0', fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
              Topic • កិច្ចការផ្ទះ • វីដេអូ • វិញ្ញាសាប្រឡង • Task ពិសេស • អវត្តមាន & មកយឺត
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.55rem', alignItems: 'center' }}>
          <button
            type="button"
            onClick={() => setIsExamNoticeOpen(true)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.45rem',
              padding: '0.55rem 0.95rem',
              borderRadius: '10px',
              border: 'none',
              background: 'linear-gradient(135deg, #7c3aed, #4f46e5)',
              color: '#ffffff',
              fontWeight: 700,
              fontSize: '0.83rem',
              cursor: 'pointer',
              boxShadow: '0 4px 12px rgba(124, 58, 237, 0.28)',
            }}
            title="បើកលិខិតជូនដំណឹងកាលបរិច្ឆេទប្រឡងសម្រាប់ Screenshot ចូល Group Chat និងជូនដំណឹងលើ Dashboard គ្រូ"
          >
            <AppIcon name="bell" size={16} />
            <span>លិខិតជូនដំណឹងប្រឡង</span>
            {hasAnyExamScheduleDate(w4ExamCfg) && (
              <span
                style={{
                  width: '8px',
                  height: '8px',
                  borderRadius: '50%',
                  background: '#34d399',
                  boxShadow: '0 0 0 2px rgba(255,255,255,0.35)',
                }}
              />
            )}
          </button>

          <button
            type="button"
            onClick={() =>
              openScreenshotView(
                activeTab === 'screenshot' ? screenshotScope : activeTab,
                true
              )
            }
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.45rem',
              padding: '0.55rem 0.95rem',
              borderRadius: '10px',
              border: 'none',
              background: 'linear-gradient(135deg, #0d9488, #0284c7)',
              color: '#ffffff',
              fontWeight: 700,
              fontSize: '0.83rem',
              cursor: 'pointer',
              boxShadow: '0 4px 12px rgba(13, 148, 136, 0.28)',
            }}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
              <circle cx="12" cy="13" r="4" />
            </svg>
            ផ្ទាំង Screenshot ចូល Group Chat
          </button>

          <button
            type="button"
            onClick={() =>
              router.push(`/dashboard/teacher-guide?month=${encodeURIComponent(monthKey)}`)
            }
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.45rem',
              padding: '0.55rem 0.9rem',
              borderRadius: '10px',
              border: '1px solid rgba(15, 118, 110, 0.35)',
              background: 'rgba(15, 118, 110, 0.08)',
              color: '#0f766e',
              fontWeight: 700,
              fontSize: '0.83rem',
              cursor: 'pointer',
            }}
            title="បើកមគ្គុទ្ទេសក៍កិច្ចការគ្រូប្រចាំខែ (A4) សម្រាប់ពន្យល់គ្រូ និងគ្រូថ្មី"
          >
            <AppIcon name="book-open" size={16} />
            <span>មគ្គុទ្ទេសក៍ A4</span>
          </button>

          <button
            type="button"
            onClick={handleExportExcel}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.45rem',
              padding: '0.55rem 0.9rem',
              borderRadius: '10px',
              border: '1px solid var(--border-color)',
              background: 'var(--modal-bg)',
              color: 'var(--text-primary)',
              fontWeight: 700,
              fontSize: '0.83rem',
              cursor: 'pointer',
            }}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#10b981" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
              <polyline points="7 10 12 15 17 10" />
              <line x1="12" y1="15" x2="12" y2="3" />
            </svg>
            ទាញយក Excel
          </button>
        </div>
      </div>

      {/* Month Picker & Search Filter Strip */}
      <div
        className="glass-panel"
        style={{
          padding: '0.85rem 1.15rem',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.85rem',
        }}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.5rem' }}>
          <button
            type="button"
            onClick={() => handleStepMonth(-1)}
            style={{
              padding: '0.42rem 0.6rem',
              borderRadius: '8px',
              border: '1px solid var(--border-color)',
              background: 'var(--main-bg)',
              color: 'var(--text-primary)',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
            title="ខែមុន"
          >
            <AppIcon name="chevron-left" size={15} />
          </button>

          <select
            value={selectedMonthNum}
            onChange={(e) => setSelectedMonthNum(Number(e.target.value))}
            style={{
              padding: '0.44rem 0.75rem',
              borderRadius: '8px',
              border: '1px solid var(--border-color)',
              background: 'var(--main-bg)',
              color: 'var(--text-primary)',
              fontWeight: 700,
              fontSize: '0.86rem',
              outline: 'none',
            }}
          >
            {KHMER_MONTHS.map((mName, i) => (
              <option key={mName} value={i + 1} style={{ background: 'var(--modal-bg)' }}>
                ខែ{mName}
              </option>
            ))}
          </select>

          <select
            value={selectedYear}
            onChange={(e) => setSelectedYear(Number(e.target.value))}
            style={{
              padding: '0.44rem 0.75rem',
              borderRadius: '8px',
              border: '1px solid var(--border-color)',
              background: 'var(--main-bg)',
              color: 'var(--text-primary)',
              fontWeight: 700,
              fontSize: '0.86rem',
              outline: 'none',
            }}
          >
            {[2024, 2025, 2026, 2027, 2028, 2029, 2030].map((yr) => (
              <option key={yr} value={yr} style={{ background: 'var(--modal-bg)' }}>
                ឆ្នាំ {yr}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => handleStepMonth(1)}
            style={{
              padding: '0.42rem 0.6rem',
              borderRadius: '8px',
              border: '1px solid var(--border-color)',
              background: 'var(--main-bg)',
              color: 'var(--text-primary)',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
            title="ខែបន្ទាប់"
          >
            <AppIcon name="chevron-right" size={15} />
          </button>

          <span
            style={{
              fontSize: '0.75rem',
              color: 'var(--text-secondary)',
              padding: '0.32rem 0.6rem',
              borderRadius: '7px',
              background: 'var(--main-bg)',
              fontWeight: 600,
            }}
          >
            {daysInSelectedMonth} ថ្ងៃ
          </span>

          <label
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem',
              padding: '0.38rem 0.7rem',
              borderRadius: '8px',
              border: '1px solid var(--border-color)',
              background: enableWeek5 ? 'rgba(13, 148, 136, 0.12)' : 'var(--main-bg)',
              color: enableWeek5 ? '#0d9488' : 'var(--text-secondary)',
              fontSize: '0.8rem',
              fontWeight: 700,
              cursor: 'pointer',
              userSelect: 'none',
            }}
          >
            <input
              type="checkbox"
              checked={enableWeek5}
              onChange={(e) => handleToggleWeek5(e.target.checked, false)}
              style={{ accentColor: '#0d9488' }}
            />
            មានសប្តាហ៍ទី ៥
          </label>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.55rem' }}>
          {renderTeacherVisibilityDropdown()}

          <ColumnVisibilityPopover
            activeTabKey={activeColTabKey}
            activeTabLabel={activeColTabLabel}
            hiddenColumnsByTab={hiddenColumnsByTab}
            customColumns={customColumns}
            onToggleColumn={handleToggleColumnVisibility}
            onApplyPreset={handleApplyColumnPreset}
            onOpenAddModal={() => {
              setEditingCustomCol(null);
              setIsColEditorOpen(true);
            }}
            onEditCustomColumn={(col) => {
              setEditingCustomCol(col);
              setIsColEditorOpen(true);
            }}
            onDeleteCustomColumn={handleDeleteCustomColumn}
            onMoveCustomColumn={handleMoveCustomColumn}
          />

          <button
            type="button"
            onClick={() => {
              setEditingCustomCol(null);
              setIsColEditorOpen(true);
            }}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.35rem',
              padding: '0.42rem 0.78rem',
              borderRadius: '8px',
              border: '1px solid rgba(13, 148, 136, 0.45)',
              background: 'rgba(13, 148, 136, 0.1)',
              color: '#0d9488',
              fontWeight: 700,
              fontSize: '0.78rem',
              cursor: 'pointer',
              whiteSpace: 'nowrap',
            }}
            title="បន្ថែម Column ថ្មី (អាចកំណត់ប្រភេទ)"
          >
            <AppIcon name="plus" size={14} strokeWidth={2.6} />
            <span>បន្ថែម Column</span>
          </button>

          <MultiSortDropdown
            options={[
              { value: 'teacherId', label: 'អត្តលេខគ្រូ' },
              { value: 'fullName', label: 'ឈ្មោះគ្រូ' },
              { value: 'subject', label: 'មុខវិជ្ជា' },
              { value: 'completionPct', label: 'អត្រាសម្រេច (%)' },
              { value: 'absences', label: 'អវត្តមាន' },
              { value: 'lateCount', label: 'មកយឺត' },
            ]}
            rules={sortRules}
            defaultRules={[]}
            onChange={setSortRules}
            title="តម្រៀបគ្រូបង្រៀន"
          />

          <div style={{ position: 'relative', minWidth: '185px' }}>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ស្វែងរកឈ្មោះគ្រូ ឬមុខវិជ្ជា..."
              style={{
                width: '100%',
                padding: '0.44rem 1.85rem 0.44rem 0.8rem',
                borderRadius: '8px',
                border: '1px solid var(--border-color)',
                background: 'var(--main-bg)',
                color: 'var(--text-primary)',
                fontSize: '0.83rem',
                outline: 'none',
              }}
            />
            <SearchClearButton
              visible={Boolean(searchQuery)}
              onClear={() => setSearchQuery('')}
              size={18}
              rightOffset="0.35rem"
              title="សម្អាតការស្វែងរក"
            />
          </div>
          <label
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.38rem',
              fontSize: '0.79rem',
              color: 'var(--text-secondary)',
              cursor: 'pointer',
              userSelect: 'none',
            }}
          >
            <input
              type="checkbox"
              checked={showInactiveTeachers}
              onChange={(e) => setShowInactiveTeachers(e.target.checked)}
            />
            បង្ហាញទាំងគ្រូឈប់បង្រៀន
          </label>
        </div>

        {/* Status Quick Filter Bar */}
        <div
          style={{
            width: '100%',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.5rem',
            paddingTop: '0.55rem',
            borderTop: '1px dashed var(--border-color)',
          }}
        >
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.35rem' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', marginRight: '0.2rem' }}>
              ច្រោះស្ថានភាព៖
            </span>
            {[
              { id: 'all', label: `ទាំងអស់ (${visibleTeachers.length})`, color: '#0d9488' },
              { id: 'complete', label: 'គ្រប់លក្ខខណ្ឌ ✓', color: '#059669' },
              { id: 'incomplete', label: 'មិនទាន់គ្រប់ ⚠', color: '#d97706' },
              { id: 'issue', label: 'មានអវត្តមាន / មកយឺត', color: '#dc2626' },
            ].map((pill) => {
              const active = statusFilter === pill.id;
              return (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setStatusFilter(pill.id as any)}
                  style={{
                    padding: '0.24rem 0.62rem',
                    borderRadius: '999px',
                    border: active ? `1px solid ${pill.color}` : '1px solid var(--border-color)',
                    background: active ? `color-mix(in srgb, ${pill.color} 14%, transparent)` : 'var(--main-bg)',
                    color: active ? pill.color : 'var(--text-secondary)',
                    fontWeight: 700,
                    fontSize: '0.74rem',
                    cursor: 'pointer',
                  }}
                >
                  {pill.label}
                </button>
              );
            })}
          </div>
          {statusFilter !== 'all' && (
            <span style={{ fontSize: '0.73rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
              កំពុងបង្ហាញ {displayedTeachers.length}/{visibleTeachers.length} នាក់
            </span>
          )}
        </div>
      </div>

      {/* 4 Monthly KPI Cards (2x2 on mobile, 4-col on desktop) */}
      <div className="dashboard-kpi-grid">
        <div className="glass-panel" style={{ padding: '0.95rem 1.1rem', borderTop: '3px solid #0d9488' }}>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
            គ្រូកំពុងតាមដាន ({monthDisplayKh})
          </div>
          <div style={{ fontSize: '1.45rem', fontWeight: 800, color: 'var(--text-primary)', margin: '0.2rem 0' }}>
            {kpiStats.teacherCount} នាក់
          </div>
          <div style={{ fontSize: '0.75rem', color: '#059669', fontWeight: 600 }}>
            សម្រេច 100% ពេញខែ៖ {kpiStats.perfectTeachers}/{kpiStats.teacherCount} នាក់
          </div>
        </div>

        <div className="glass-panel" style={{ padding: '0.95rem 1.1rem', borderTop: '3px solid #3b82f6' }}>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
            Topic បានរៀនសរុបក្នុងខែ
          </div>
          <div style={{ fontSize: '1.45rem', fontWeight: 800, color: '#3b82f6', margin: '0.2rem 0' }}>
            {kpiStats.totalTopics} Topics
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
            គោលដៅអប្បបរមា៖ {kpiStats.targetSlots} Topics ({kpiStats.weeksCount} សប្តាហ៍)
          </div>
        </div>

        <div className="glass-panel" style={{ padding: '0.95rem 1.1rem', borderTop: '3px solid #8b5cf6' }}>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
            កិច្ចការផ្ទះ & វីដេអូសរុបក្នុងខែ
          </div>
          <div style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--text-primary)', margin: '0.25rem 0' }}>
            HW: <span style={{ color: '#10b981' }}>{kpiStats.totalHomeworkCount} ដង</span> • វីដេអូ:{' '}
            <span style={{ color: '#8b5cf6' }}>{kpiStats.totalVideoCount} វីដេអូ</span>
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
            គិតលើ {kpiStats.targetSlots} សប្តាហ៍-គ្រូ សរុប
          </div>
        </div>

        <div className="glass-panel" style={{ padding: '0.95rem 1.1rem', borderTop: '3px solid #f43f5e' }}>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
            អវត្តមាន & មកយឺតសរុបក្នុងខែ
          </div>
          <div style={{ fontSize: '1.2rem', fontWeight: 800, color: 'var(--text-primary)', margin: '0.25rem 0' }}>
            អវត្តមាន <span style={{ color: '#ef4444' }}>{kpiStats.totalAbsences} ថ្ងៃ</span> • យឺត{' '}
            <span style={{ color: '#f97316' }}>{kpiStats.lateCountTotal} ដង</span>
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
            ច្បាប់ {kpiStats.permissionTotal} | ឥតច្បាប់ {kpiStats.absentTotal} | សរុប{' '}
            {formatMinutesLabel(kpiStats.lateMinutesTotal)}
          </div>
        </div>
      </div>

      {/* Mode Switcher Tabs (Weeks 1..5 + Quick +Week 5 + Monthly + Screenshot) */}
      <div
        className="glass-panel"
        style={{
          padding: '0.5rem',
          display: 'flex',
          flexWrap: 'wrap',
          gap: '0.4rem',
          alignItems: 'center',
        }}
      >
        {activeWeeks.map((w) => {
          const isSelected = activeTab === w.key;
          const isThisWeek = w.key === currentCalendarWeekKey;
          return (
            <button
              key={w.key}
              type="button"
              onClick={() => handleSelectManualTab(w.key)}
              style={{
                padding: '0.52rem 0.95rem',
                borderRadius: '9px',
                border: 'none',
                background: isSelected ? '#0d9488' : 'transparent',
                color: isSelected ? '#ffffff' : 'var(--text-secondary)',
                fontWeight: 700,
                fontSize: '0.84rem',
                cursor: 'pointer',
                transition: 'all 0.15s ease',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem',
              }}
            >
              <span>
                {w.label}
                {isExamWeek(w.key) ? ' (ប្រឡង)' : ''}
              </span>
              {isThisWeek && (
                <span
                  style={{
                    fontSize: '0.66rem',
                    fontWeight: 800,
                    padding: '0.08rem 0.42rem',
                    borderRadius: '999px',
                    background: isSelected ? 'rgba(255, 255, 255, 0.24)' : 'rgba(13, 148, 136, 0.14)',
                    color: isSelected ? '#ffffff' : '#0d9488',
                  }}
                >
                  សប្តាហ៍នេះ
                </span>
              )}
            </button>
          );
        })}

        {!enableWeek5 && (
          <button
            type="button"
            onClick={() => handleToggleWeek5(true, true)}
            style={{
              padding: '0.48rem 0.85rem',
              borderRadius: '9px',
              border: '1px dashed #0d9488',
              background: 'rgba(13, 148, 136, 0.06)',
              color: '#0d9488',
              fontWeight: 700,
              fontSize: '0.8rem',
              cursor: 'pointer',
            }}
            title="បន្ថែមសប្តាហ៍ទី ៥ ប្រសិនបើខែនេះមាន ៥ សប្តាហ៍"
          >
            + សប្តាហ៍ទី ៥
          </button>
        )}

        <div style={{ width: '1px', height: '24px', background: 'var(--border-color)', margin: '0 0.2rem' }} />

        <button
          type="button"
          onClick={() => handleSelectManualTab('monthly')}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.4rem',
            padding: '0.52rem 1rem',
            borderRadius: '9px',
            border: 'none',
            background: activeTab === 'monthly' ? '#2563eb' : 'transparent',
            color: activeTab === 'monthly' ? '#ffffff' : 'var(--text-secondary)',
            fontWeight: 700,
            fontSize: '0.84rem',
            cursor: 'pointer',
          }}
        >
          <AppIcon name="bar-chart" size={15} />
          <span>បូកសរុបប្រចាំខែ</span>
        </button>

        <button
          type="button"
          onClick={() => handleSelectManualTab('screenshot')}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.4rem',
            padding: '0.52rem 1rem',
            borderRadius: '9px',
            border: 'none',
            background: activeTab === 'screenshot' ? '#7c3aed' : 'transparent',
            color: activeTab === 'screenshot' ? '#ffffff' : 'var(--text-secondary)',
            fontWeight: 700,
            fontSize: '0.84rem',
            cursor: 'pointer',
          }}
        >
          <AppIcon name="camera" size={15} />
          <span>ផ្ទាំងមើលគ្រូទាំងអស់ (Screenshot)</span>
        </button>

        {(monthKey !== realCurrentMonthKey || activeTab !== currentCalendarWeekKey) && (
          <button
            type="button"
            onClick={handleJumpToCurrentWeek}
            style={{
              marginLeft: 'auto',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.32rem',
              padding: '0.42rem 0.78rem',
              borderRadius: '9px',
              border: '1px solid rgba(16, 185, 129, 0.38)',
              background: 'rgba(16, 185, 129, 0.12)',
              color: '#059669',
              fontWeight: 800,
              fontSize: '0.78rem',
              cursor: 'pointer',
            }}
            title="លោតមកកាន់សប្តាហ៍បច្ចុប្បន្ននៃខែនេះ"
          >
            <AppIcon name="calendar" size={14} />
            <span>សប្តាហ៍បច្ចុប្បន្ន</span>
          </button>
        )}
      </div>

      {/* Topic Print Queue Notification Panel */}
      <TopicPrintQueuePanel
        requests={allPrintRequests}
        monthKey={monthKey}
        actorName={adminName || 'Admin'}
        title={`សំណើ Print Topic ពីគ្រូ (${monthDisplayKh})`}
      />

      {/* TAB CONTENT 1: WEEKLY FAST-ENTRY TABLE */}
      {isWeekTab && (
        <div className="glass-panel" style={{ padding: '0', overflow: 'hidden' }}>
          <div
            style={{
              padding: '0.85rem 1.15rem',
              borderBottom: '1px solid var(--border-color)',
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '0.75rem',
              background: 'var(--main-bg)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
              <button
                type="button"
                disabled={currentWeekIdx <= 0}
                onClick={() => {
                  const prevW = activeWeeks[currentWeekIdx - 1];
                  if (prevW) {
                    handleSelectManualTab(prevW.key);
                  }
                }}
                style={{
                  width: '28px',
                  height: '28px',
                  padding: 0,
                  borderRadius: '7px',
                  border: '1px solid var(--border-color)',
                  background: 'var(--modal-bg)',
                  color: 'var(--text-primary)',
                  opacity: currentWeekIdx <= 0 ? 0.4 : 1,
                  cursor: currentWeekIdx <= 0 ? 'default' : 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
                title="សប្តាហ៍មុន"
              >
                <AppIcon name="chevron-left" size={14} />
              </button>
              <span
                style={{
                  background: '#0d9488',
                  color: '#ffffff',
                  padding: '0.26rem 0.7rem',
                  borderRadius: '8px',
                  fontWeight: 800,
                  fontSize: '0.84rem',
                }}
              >
                {currentWeekInfo.label}
              </span>
              <button
                type="button"
                disabled={currentWeekIdx < 0 || currentWeekIdx >= activeWeeks.length - 1}
                onClick={() => {
                  const nextW = activeWeeks[currentWeekIdx + 1];
                  if (nextW) {
                    handleSelectManualTab(nextW.key);
                  }
                }}
                style={{
                  width: '28px',
                  height: '28px',
                  padding: 0,
                  borderRadius: '7px',
                  border: '1px solid var(--border-color)',
                  background: 'var(--modal-bg)',
                  color: 'var(--text-primary)',
                  opacity: currentWeekIdx < 0 || currentWeekIdx >= activeWeeks.length - 1 ? 0.4 : 1,
                  cursor: currentWeekIdx < 0 || currentWeekIdx >= activeWeeks.length - 1 ? 'default' : 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
                title="សប្តាហ៍បន្ទាប់"
              >
                <AppIcon name="chevron-right" size={14} />
              </button>
              <input
                type="text"
                value={weekLabels[currentWeekKey] || ''}
                onChange={(e) => handleWeekLabelChange(currentWeekKey, e.target.value)}
                placeholder="កាលបរិច្ឆេទសប្តាហ៍ (ឧ. ០១ - ០៧ វិច្ឆិកា)..."
                style={{
                  padding: '0.36rem 0.7rem',
                  borderRadius: '8px',
                  border: '1px solid var(--border-color)',
                  background: 'var(--modal-bg)',
                  color: 'var(--text-primary)',
                  fontSize: '0.8rem',
                  minWidth: '220px',
                  outline: 'none',
                }}
              />
              <span
                style={{
                  padding: '0.24rem 0.58rem',
                  borderRadius: '999px',
                  fontSize: '0.73rem',
                  fontWeight: 800,
                  background:
                    currentWeekCompletedCount === displayedTeachers.length && displayedTeachers.length > 0
                      ? 'rgba(16, 185, 129, 0.14)'
                      : 'rgba(245, 158, 11, 0.14)',
                  color:
                    currentWeekCompletedCount === displayedTeachers.length && displayedTeachers.length > 0
                      ? '#059669'
                      : '#d97706',
                }}
              >
                គ្រប់ {currentWeekCompletedCount}/{displayedTeachers.length} នាក់
              </span>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem', alignItems: 'center' }}>
              {/* Quick Bulk Actions Dropdown */}
              <div style={{ position: 'relative' }} ref={bulkMenuRef}>
                <button
                  type="button"
                  onClick={() => setIsBulkMenuOpen((v) => !v)}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                    padding: '0.38rem 0.72rem',
                    borderRadius: '8px',
                    border: '1px solid var(--border-color)',
                    background: 'var(--modal-bg)',
                    color: 'var(--text-primary)',
                    fontWeight: 700,
                    fontSize: '0.77rem',
                    cursor: 'pointer',
                  }}
                >
                  <AppIcon name="zap" size={13} style={{ color: '#d97706' }} />
                  <span>សកម្មភាពរហ័ស</span>
                  <AppIcon name="chevron-down" size={12} />
                </button>
                {isBulkMenuOpen && (
                  <div
                    style={{
                      position: 'absolute',
                      top: 'calc(100% + 6px)',
                      right: 0,
                      minWidth: '250px',
                      background: 'var(--modal-bg, #ffffff)',
                      border: '1px solid var(--border-color)',
                      borderRadius: '11px',
                      boxShadow: '0 12px 30px rgba(0,0,0,0.22)',
                      padding: '0.45rem',
                      zIndex: 60,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '0.25rem',
                    }}
                  >
                    {[
                      { id: 'markAllTopicDone', label: '✓ ធីក "រៀន Topic" គ្រប់គ្រូ', color: '#059669' },
                      { id: 'markAllHomeworkDone', label: '✓ កំណត់ "កិច្ចការផ្ទះ = បានដាក់" ទាំងអស់', color: '#059669' },
                      { id: 'markAllVideoDone', label: '✓ កំណត់ "ថតវីដេអូ = បានថត" ទាំងអស់', color: '#059669' },
                      ...(currentWeekIdx > 0
                        ? [{ id: 'copyFromPrevWeek', label: 'ចម្លង Task/ចំណាំ/Column ពីសប្តាហ៍មុន', color: '#2563eb' }]
                        : []),
                      { id: 'clearWeek', label: 'សម្អាតទិន្នន័យសប្តាហ៍នេះ', color: '#dc2626' },
                    ].map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleBulkWeekAction(item.id as any)}
                        style={{
                          textAlign: 'left',
                          padding: '0.42rem 0.6rem',
                          borderRadius: '7px',
                          border: 'none',
                          background: 'transparent',
                          color: item.color,
                          fontWeight: 700,
                          fontSize: '0.76rem',
                          cursor: 'pointer',
                        }}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {!currentWeekHasExam && (
                <button
                  type="button"
                  onClick={() => handleSelectManualTab('w4')}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                    padding: '0.38rem 0.72rem',
                    borderRadius: '8px',
                    border: '1px solid rgba(139, 92, 246, 0.35)',
                    background: 'rgba(139, 92, 246, 0.08)',
                    color: '#7c3aed',
                    fontWeight: 700,
                    fontSize: '0.77rem',
                    cursor: 'pointer',
                  }}
                  title="វិញ្ញាសាប្រឡងមាននៅសប្តាហ៍ទី ៤"
                >
                  <AppIcon name="file-text" size={14} />
                  <span>វិញ្ញាសាប្រឡង (សប្តាហ៍ទី ៤)</span>
                  <AppIcon name="chevron-right" size={13} />
                </button>
              )}
              <div
                style={{
                  display: 'inline-flex',
                  borderRadius: '8px',
                  border: '1px solid var(--border-color)',
                  overflow: 'hidden',
                  background: 'var(--modal-bg)',
                }}
              >
                <button
                  type="button"
                  onClick={() => setEntryLayoutMode('single')}
                  style={{
                    padding: '0.35rem 0.65rem',
                    border: 'none',
                    background: entryLayoutMode === 'single' ? '#2563eb' : 'transparent',
                    color: entryLayoutMode === 'single' ? '#ffffff' : 'var(--text-secondary)',
                    fontWeight: 700,
                    fontSize: '0.75rem',
                    cursor: 'pointer',
                  }}
                >
                  ម្តងម្នាក់
                </button>
                <button
                  type="button"
                  onClick={() => setEntryLayoutMode('table')}
                  style={{
                    padding: '0.35rem 0.65rem',
                    border: 'none',
                    background: entryLayoutMode === 'table' ? '#2563eb' : 'transparent',
                    color: entryLayoutMode === 'table' ? '#ffffff' : 'var(--text-secondary)',
                    fontWeight: 700,
                    fontSize: '0.75rem',
                    cursor: 'pointer',
                  }}
                >
                  តារាង
                </button>
              </div>
              <button
                type="button"
                onClick={() => openScreenshotView(currentWeekKey, true)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  padding: '0.4rem 0.8rem',
                  borderRadius: '8px',
                  border: '1px solid rgba(13, 148, 136, 0.35)',
                  background: 'rgba(13, 148, 136, 0.1)',
                  color: '#0d9488',
                  fontWeight: 700,
                  fontSize: '0.79rem',
                  cursor: 'pointer',
                }}
              >
                <AppIcon name="camera" size={14} />
                <span>Screenshot {currentWeekInfo.label}</span>
              </button>
            </div>
          </div>

          {isLoadingDoc ? (
            <div style={{ padding: '2.5rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
              កំពុងទាញយកទិន្នន័យ...
            </div>
          ) : entryLayoutMode === 'single' ? (
            <MobileTeacherWeeklyEvaluator
              teachers={displayedTeachers}
              selectedTeacherId={selectedMobileTeacherId}
              onSelectTeacherId={setSelectedMobileTeacherId}
              monthKey={monthKey}
              currentWeekKey={currentWeekKey}
              currentWeekHasExam={currentWeekHasExam}
              currentExamCfg={currentExamCfg}
              onExamScheduleChange={(nextCfg) => handleExamScheduleChange(currentWeekKey, nextCfg)}
              onOpenExamNotice={() => setIsExamNoticeOpen(true)}
              records={records}
              customColumns={customColumns}
              visibleWeekCustomCols={visibleWeekCustomCols}
              showCol={showCol}
              allPrintRequests={allPrintRequests}
              allTrackers={allTrackers}
              allClasses={allClasses}
              allStudents={allStudents}
              adminName={adminName || 'Admin'}
              saveState={saveState}
              onUpdateTeacherWeek={updateTeacherWeek}
              onUpdateCustomCellValue={updateCustomCellValue}
              onOpenPrintModal={(target) => setPrintModalTarget(target)}
              onOpenHomeworkModal={(target) => setHomeworkModalTarget(target)}
            />
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <div style={{ padding: '0.5rem 0.75rem 0' }}>
                <ActiveColumnFiltersBar
                  filters={trackingColFilters}
                  labels={{
                    fullName: 'គ្រូបង្រៀន',
                    topic: 'Topic',
                    homework: 'កិច្ចការផ្ទះ',
                    video: 'វីដេអូ Topic',
                    exam: 'វិញ្ញាសា',
                    task: 'Task ពិសេស',
                    absences: 'អវត្តមាន',
                    lateCount: 'មកយឺត',
                    completionPct: 'ស្ថានភាព / អត្រាសម្រេច',
                  }}
                  onRemoveKey={(key) =>
                    setTrackingColFilters((prev) => setColumnFilterValues(prev, key, []))
                  }
                  onClearAll={() => setTrackingColFilters({})}
                />
              </div>
              <table
                style={{
                  width: '100%',
                  borderCollapse: 'collapse',
                  fontSize: '0.82rem',
                  minWidth: 'max-content',
                }}
              >
                <thead>
                  <tr
                    style={{
                      background: 'var(--main-bg)',
                      borderBottom: '2px solid var(--border-color)',
                      color: 'var(--text-secondary)',
                    }}
                  >
                    <th style={{ padding: '0.7rem 0.45rem', textAlign: 'center', width: '38px', verticalAlign: 'middle' }}>
                      ល.រ
                    </th>
                    <th
                      style={{
                        padding: '0.7rem 0.7rem',
                        textAlign: 'left',
                        minWidth: '175px',
                        position: 'sticky',
                        left: 0,
                        background: 'var(--modal-bg)',
                        zIndex: 3,
                        borderRight: '1px solid var(--border-color)',
                        verticalAlign: 'middle',
                      }}
                    >
                      <ColumnHeaderControl
                        label="គ្រូបង្រៀន"
                        sortField="fullName"
                        sortRules={sortRules}
                        onSortRulesChange={setSortRules}
                        filterOptions={extractCascadingColumnOptions(baseFilteredTeachers, trackingColFilters, 'fullName', trackingColExtractors)}
                        selectedValues={trackingColFilters.fullName || []}
                        onFilterChange={(vals) => setTrackingColFilters((prev) => setColumnFilterValues(prev, 'fullName', vals))}
                      />
                    </th>
                    {showCol('topic') && (
                      <th style={{ padding: '0.7rem 0.55rem', textAlign: 'left', minWidth: '195px', verticalAlign: 'middle' }}>
                        <ColumnHeaderControl
                          label="១. រៀន Topic (≥១/សប្តាហ៍)"
                          sortField="topic"
                          sortRules={sortRules}
                          onSortRulesChange={setSortRules}
                          sortType="number"
                          filterOptions={extractCascadingColumnOptions(baseFilteredTeachers, trackingColFilters, 'topic', trackingColExtractors)}
                          selectedValues={trackingColFilters.topic || []}
                          onFilterChange={(vals) => setTrackingColFilters((prev) => setColumnFilterValues(prev, 'topic', vals))}
                        />
                      </th>
                    )}
                    {showCol('homework') && (
                      <th style={{ padding: '0.7rem 0.55rem', textAlign: 'left', minWidth: '215px', verticalAlign: 'middle' }}>
                        <ColumnHeaderControl
                          label="២. កិច្ចការផ្ទះសិស្ស"
                          sortField="homework"
                          sortRules={sortRules}
                          onSortRulesChange={setSortRules}
                          sortType="number"
                          filterOptions={extractCascadingColumnOptions(baseFilteredTeachers, trackingColFilters, 'homework', trackingColExtractors)}
                          selectedValues={trackingColFilters.homework || []}
                          onFilterChange={(vals) => setTrackingColFilters((prev) => setColumnFilterValues(prev, 'homework', vals))}
                        />
                      </th>
                    )}
                    {showCol('video') && (
                      <th style={{ padding: '0.7rem 0.55rem', textAlign: 'left', minWidth: '225px', verticalAlign: 'middle' }}>
                        <ColumnHeaderControl
                          label="៣. ថតវីដេអូ Topic"
                          sortField="video"
                          sortRules={sortRules}
                          onSortRulesChange={setSortRules}
                          sortType="number"
                          filterOptions={extractCascadingColumnOptions(baseFilteredTeachers, trackingColFilters, 'video', trackingColExtractors)}
                          selectedValues={trackingColFilters.video || []}
                          onFilterChange={(vals) => setTrackingColFilters((prev) => setColumnFilterValues(prev, 'video', vals))}
                        />
                      </th>
                    )}

                    {/* Col 4 (Week 4 once-a-month only): វិញ្ញាសាប្រឡង */}
                    {currentWeekHasExam && showCol('exam') && (
                      <th
                        style={{
                          padding: '0.55rem 0.65rem',
                          textAlign: 'left',
                          minWidth: '262px',
                          verticalAlign: 'top',
                          background: 'rgba(139, 92, 246, 0.05)',
                          borderLeft: '1px solid var(--border-color)',
                          borderRight: '1px solid var(--border-color)',
                        }}
                      >
                        <ExamHeaderConfig
                          config={currentExamCfg}
                          onChange={(nextCfg) => handleExamScheduleChange(currentWeekKey, nextCfg)}
                          onOpenNotice={() => setIsExamNoticeOpen(true)}
                        />
                      </th>
                    )}

                    {/* Task (Special Task by Admin) */}
                    {showCol('task') && (
                      <th style={{ padding: '0.7rem 0.55rem', textAlign: 'left', minWidth: '205px', verticalAlign: 'middle' }}>
                        <ColumnHeaderControl
                          label={`${currentWeekHasExam ? '៥' : '៤'}. Task (កិច្ចការពិសេស)`}
                          sortField="task"
                          sortRules={sortRules}
                          onSortRulesChange={setSortRules}
                          filterOptions={extractCascadingColumnOptions(baseFilteredTeachers, trackingColFilters, 'task', trackingColExtractors)}
                          selectedValues={trackingColFilters.task || []}
                          onFilterChange={(vals) => setTrackingColFilters((prev) => setColumnFilterValues(prev, 'task', vals))}
                        />
                      </th>
                    )}

                    {showCol('absence') && (
                      <th style={{ padding: '0.7rem 0.55rem', textAlign: 'center', minWidth: '165px', verticalAlign: 'middle' }}>
                        <ColumnHeaderControl
                          label={`${currentWeekHasExam ? '៦' : '៥'}. អវត្តមាន (ថ្ងៃគត់)`}
                          align="center"
                          sortField="absences"
                          sortRules={sortRules}
                          onSortRulesChange={setSortRules}
                          sortType="number"
                          filterOptions={extractCascadingColumnOptions(baseFilteredTeachers, trackingColFilters, 'absences', trackingColExtractors)}
                          selectedValues={trackingColFilters.absences || []}
                          onFilterChange={(vals) => setTrackingColFilters((prev) => setColumnFilterValues(prev, 'absences', vals))}
                        />
                      </th>
                    )}
                    {showCol('late') && (
                      <th style={{ padding: '0.7rem 0.55rem', textAlign: 'center', minWidth: '175px', verticalAlign: 'middle' }}>
                        <ColumnHeaderControl
                          label={`${currentWeekHasExam ? '៧' : '៦'}. មកយឺត & នាទីយឺត`}
                          align="center"
                          sortField="lateCount"
                          sortRules={sortRules}
                          onSortRulesChange={setSortRules}
                          sortType="number"
                          filterOptions={extractCascadingColumnOptions(baseFilteredTeachers, trackingColFilters, 'lateCount', trackingColExtractors)}
                          selectedValues={trackingColFilters.lateCount || []}
                          onFilterChange={(vals) => setTrackingColFilters((prev) => setColumnFilterValues(prev, 'lateCount', vals))}
                        />
                      </th>
                    )}

                    {/* Dynamic Custom Columns */}
                    {visibleWeekCustomCols.map((col) => {
                      const accent = col.color || '#0d9488';
                      return (
                        <th
                          key={col.id}
                          style={{
                            padding: '0.55rem 0.55rem',
                            textAlign: col.type === 'text' || col.type === 'select' || col.type === 'link' ? 'left' : 'center',
                            minWidth: col.type === 'checkbox' ? '125px' : col.type === 'rating' ? '130px' : '155px',
                            verticalAlign: 'middle',
                            borderBottom: `2px solid ${accent}`,
                            background: `color-mix(in srgb, ${accent} 5%, var(--main-bg))`,
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.35rem' }}>
                            <span style={{ color: accent, fontWeight: 800, fontSize: '0.8rem' }}>
                              {col.label}
                              {col.requiredForCompletion && (
                                <span title="រាប់បញ្ចូលក្នុងអត្រាសម្រេច" style={{ color: '#ef4444', marginLeft: '2px' }}>*</span>
                              )}
                            </span>
                            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.2rem' }}>
                              {col.type === 'checkbox' && (
                                <button
                                  type="button"
                                  onClick={() => handleBulkToggleCustomCheckbox(col)}
                                  title="ធីក/ដកធីកទាំងអស់"
                                  style={{
                                    padding: '0.1rem 0.35rem',
                                    borderRadius: '5px',
                                    border: `1px solid color-mix(in srgb, ${accent} 40%, transparent)`,
                                    background: `color-mix(in srgb, ${accent} 12%, transparent)`,
                                    color: accent,
                                    fontSize: '0.66rem',
                                    fontWeight: 800,
                                    cursor: 'pointer',
                                  }}
                                >
                                  ✓ ទាំងអស់
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingCustomCol(col);
                                  setIsColEditorOpen(true);
                                }}
                                title="កែប្រែ Column នេះ"
                                style={{
                                  width: '20px',
                                  height: '20px',
                                  padding: 0,
                                  borderRadius: '5px',
                                  border: '1px solid var(--border-color)',
                                  background: 'var(--modal-bg)',
                                  color: 'var(--text-secondary)',
                                  cursor: 'pointer',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                }}
                              >
                                <AppIcon name="edit" size={11} />
                              </button>
                            </div>
                          </div>
                        </th>
                      );
                    })}

                    {showCol('note') && (
                      <th style={{ padding: '0.7rem 0.55rem', textAlign: 'left', minWidth: '130px', verticalAlign: 'middle' }}>
                        ចំណាំរួម
                      </th>
                    )}
                    {showCol('status') && (
                      <th style={{ padding: '0.7rem 0.55rem', textAlign: 'center', minWidth: '112px', verticalAlign: 'middle' }}>
                        <ColumnHeaderControl
                          label="ស្ថានភាព"
                          align="center"
                          sortField="completionPct"
                          sortRules={sortRules}
                          onSortRulesChange={setSortRules}
                          sortType="number"
                          filterOptions={extractCascadingColumnOptions(baseFilteredTeachers, trackingColFilters, 'completionPct', trackingColExtractors)}
                          selectedValues={trackingColFilters.completionPct || []}
                          onFilterChange={(vals) => setTrackingColFilters((prev) => setColumnFilterValues(prev, 'completionPct', vals))}
                          preferAlignRight
                        />
                      </th>
                    )}
                  </tr>
                </thead>

                <tbody>
                  {displayedTeachers.length === 0 ? (
                    <tr>
                      <td
                        colSpan={
                          2 +
                          (showCol('topic') ? 1 : 0) +
                          (showCol('homework') ? 1 : 0) +
                          (showCol('video') ? 1 : 0) +
                          (currentWeekHasExam && showCol('exam') ? 1 : 0) +
                          (showCol('task') ? 1 : 0) +
                          (showCol('absence') ? 1 : 0) +
                          (showCol('late') ? 1 : 0) +
                          visibleWeekCustomCols.length +
                          (showCol('note') ? 1 : 0) +
                          (showCol('status') ? 1 : 0)
                        }
                        style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-secondary)' }}
                      >
                        មិនមានឈ្មោះគ្រូបង្រៀនត្រូវនឹងការស្វែងរកទេ
                      </td>
                    </tr>
                  ) : (
                    displayedTeachers.map((teacher, idx) => {
                      const entry = normalizeEntry(records?.[teacher.id]?.[currentWeekKey]);
                      const ev = evaluateWeekEntry(entry, currentExamCfg, currentWeekKey, customColumns);

                      return (
                        <tr
                          key={teacher.id}
                          style={{
                            borderBottom: '1px solid var(--border-color)',
                            background: ev.isComplete ? 'rgba(16, 185, 129, 0.03)' : 'transparent',
                            verticalAlign: 'top',
                          }}
                        >
                          {/* ល.រ */}
                          <td
                            style={{
                              padding: '0.68rem 0.45rem',
                              textAlign: 'center',
                              fontWeight: 700,
                              color: 'var(--text-secondary)',
                              verticalAlign: 'middle',
                            }}
                          >
                            {idx + 1}
                          </td>

                          {/* គ្រូបង្រៀន (Sticky left with solid background) */}
                          <td
                            style={{
                              padding: '0.68rem 0.7rem',
                              position: 'sticky',
                              left: 0,
                              background: 'var(--modal-bg)',
                              zIndex: 2,
                              borderRight: '1px solid var(--border-color)',
                              verticalAlign: 'middle',
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
                              <TeacherAvatar teacher={teacher} size={34} />
                              <div style={{ minWidth: 0 }}>
                                <div
                                  style={{
                                    fontWeight: 700,
                                    color: 'var(--text-primary)',
                                    whiteSpace: 'nowrap',
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis',
                                  }}
                                >
                                  {teacher.fullName}
                                </div>
                                <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
                                  {teacher.subject || teacher.teacherId || 'គ្រូបង្រៀន'}
                                </div>
                              </div>
                            </div>
                          </td>

                          {/* Col 1: រៀន Topic */}
                          {showCol('topic') && (
                          <td style={{ padding: '0.65rem 0.55rem' }}>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.38rem' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '0.38rem' }}>
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateTeacherWeek(
                                      teacher.id,
                                      currentWeekKey,
                                      (prev) => {
                                        const nextDone = !prev.topicDone;
                                        return {
                                          ...prev,
                                          topicDone: nextDone,
                                          topicCount: nextDone ? Math.max(1, prev.topicCount) : 0,
                                        };
                                      },
                                      true
                                    )
                                  }
                                  style={{
                                    flex: 1,
                                    height: '30px',
                                    padding: '0 0.5rem',
                                    borderRadius: '8px',
                                    border: entry.topicDone
                                      ? '1px solid #10b981'
                                      : '1px solid var(--border-color)',
                                    background: entry.topicDone
                                      ? 'rgba(16, 185, 129, 0.14)'
                                      : 'var(--main-bg)',
                                    color: entry.topicDone ? '#059669' : 'var(--text-secondary)',
                                    fontWeight: 700,
                                    fontSize: '0.76rem',
                                    cursor: 'pointer',
                                    whiteSpace: 'nowrap',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '0.25rem',
                                  }}
                                >
                                  {entry.topicDone && <AppIcon name="check" size={12} strokeWidth={2.8} />}
                                  <span>{entry.topicDone ? 'បានរៀន' : 'មិនទាន់'}</span>
                                </button>

                                <IntStepper
                                  value={entry.topicCount}
                                  onChange={(val, imm) =>
                                    updateTeacherWeek(
                                      teacher.id,
                                      currentWeekKey,
                                      (prev) => ({
                                        ...prev,
                                        topicCount: val,
                                        topicDone: val >= 1,
                                      }),
                                      imm
                                    )
                                  }
                                  accentColor="#059669"
                                  highlightWhenPositive={true}
                                  badgeBg="rgba(16, 185, 129, 0.1)"
                                />
                              </div>

                              <textarea
                                value={entry.topicTitle}
                                rows={2}
                                onChange={(e) =>
                                  updateTeacherWeek(
                                    teacher.id,
                                    currentWeekKey,
                                    (prev) => ({ ...prev, topicTitle: e.target.value }),
                                    false
                                  )
                                }
                                placeholder="ចំណងជើង / បរិយាយ Topic..."
                                style={{
                                  width: '100%',
                                  padding: '0.32rem 0.5rem',
                                  borderRadius: '6px',
                                  border: '1px solid var(--border-color)',
                                  background: 'var(--main-bg)',
                                  color: 'var(--text-primary)',
                                  fontSize: '0.75rem',
                                  lineHeight: 1.35,
                                  resize: 'vertical',
                                  minHeight: '42px',
                                  fontFamily: 'inherit',
                                  outline: 'none',
                                }}
                              />

                              <TopicPrintCellList
                                requests={allPrintRequests.filter(
                                  (r) =>
                                    r.monthKey === monthKey &&
                                    r.weekKey === currentWeekKey &&
                                    r.teacherId === teacher.id
                                )}
                                canToggleStatus={true}
                                actorName={adminName || 'Admin'}
                                actorId={ADMIN_PARTICIPANT_ID}
                                actorRole="admin"
                                commentsMap={commentThreads}
                                compact={true}
                                onEdit={(req) =>
                                  setPrintModalTarget({
                                    teacherId: teacher.id,
                                    teacherName: teacher.fullName || teacher.name || 'គ្រូបង្រៀន',
                                    weekKey: currentWeekKey,
                                    editingRequest: req,
                                  })
                                }
                              />

                              <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPrintModalTarget({
                                      teacherId: teacher.id,
                                      teacherName: teacher.fullName || teacher.name || 'គ្រូបង្រៀន',
                                      weekKey: currentWeekKey,
                                      editingRequest: null,
                                    })
                                  }
                                  style={{
                                    height: '24px',
                                    padding: '0 0.48rem',
                                    borderRadius: '6px',
                                    borderWidth: '1px',
                                    borderStyle: 'dashed',
                                    borderColor: 'rgba(59, 130, 246, 0.45)',
                                    background: 'rgba(59, 130, 246, 0.08)',
                                    color: '#2563eb',
                                    fontSize: '0.7rem',
                                    fontWeight: 700,
                                    cursor: 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    gap: '0.24rem',
                                  }}
                                  title="បន្ថែមសំណើ Print Topic & ភ្ជាប់ Post ID"
                                >
                                  <AppIcon name="printer" size={11} />
                                  <span>+ ស្នើ Print</span>
                                </button>
                                <CommentThreadButton
                                  threadKey={buildTrackingTaskThreadKey(monthKey, teacher.id, currentWeekKey, 'topic')}
                                  title={`មតិលើ រៀន Topic (${currentWeekKey.toUpperCase()})`}
                                  subtitle={`${teacher.fullName || teacher.name || 'គ្រូបង្រៀន'} • ${monthKey}`}
                                  actorId={ADMIN_PARTICIPANT_ID}
                                  actorName={adminName || 'Admin'}
                                  actorRole="admin"
                                  notifyRecipientId={teacher.id}
                                  notifyHref="/dashboard"
                                  prefetchedComments={
                                    commentThreads[
                                      buildTrackingTaskThreadKey(monthKey, teacher.id, currentWeekKey, 'topic')
                                    ] || []
                                  }
                                  compact
                                />
                              </div>
                            </div>
                          </td>
                          )}

                          {/* Col 2: កិច្ចការផ្ទះ (Dropdown + Stepper + Homework Cards + Comment Note) */}
                          {showCol('homework') && (() => {
                            const teacherClassIds = new Set(
                              getClassesForTeacher(allClasses, teacher).map((c) => String(c.id))
                            );
                            const teacherWeekHws = filterHomeworksForTeacherWeek(allTrackers, {
                              monthKey,
                              weekKey: currentWeekKey,
                              teacherId: teacher.id,
                              teacherClassIds,
                            });
                            return (
                          <td style={{ padding: '0.65rem 0.55rem' }}>
                            <StatusCountNoteCell
                              status={entry.homeworkStatus}
                              count={entry.homeworkCount}
                              note={entry.homeworkNote}
                              labels={HOMEWORK_STATUS_LABELS}
                              notePlaceholder="មតិបន្ថែម / ចំណាំ HW..."
                              onStatusChange={(nextStatus: CompletionDropdownStatus) =>
                                updateTeacherWeek(
                                  teacher.id,
                                  currentWeekKey,
                                  (prev) => applyDropdownStatusChange(prev, 'homework', nextStatus),
                                  true
                                )
                              }
                              onCountChange={(val, imm) =>
                                updateTeacherWeek(
                                  teacher.id,
                                  currentWeekKey,
                                  (prev) => applyStatusCountChange(prev, 'homework', val),
                                  imm
                                )
                              }
                              onNoteChange={(text) =>
                                updateTeacherWeek(
                                  teacher.id,
                                  currentWeekKey,
                                  (prev) => ({ ...prev, homeworkNote: text }),
                                  false
                                )
                              }
                            />
                            {teacherWeekHws.length > 0 && (
                              <div style={{ marginTop: '0.35rem' }}>
                                <HomeworkWeekCellList
                                  items={teacherWeekHws}
                                  allTrackers={allTrackers}
                                  classes={allClasses}
                                  allStudents={allStudents}
                                  compact={true}
                                  onOpenTracker={(hw) =>
                                    setHomeworkModalTarget({
                                      teacherId: teacher.id,
                                      teacherName: teacher.fullName || teacher.name || 'គ្រូបង្រៀន',
                                      weekKey: currentWeekKey,
                                      classId: hw.classId,
                                      trackerId: hw.id,
                                      createNew: false,
                                    })
                                  }
                                />
                              </div>
                            )}
                            <div style={{ marginTop: '0.32rem', display: 'flex', alignItems: 'center', gap: '0.32rem', flexWrap: 'wrap' }}>
                              <button
                                type="button"
                                onClick={() =>
                                  setHomeworkModalTarget({
                                    teacherId: teacher.id,
                                    teacherName: teacher.fullName || teacher.name || 'គ្រូបង្រៀន',
                                    weekKey: currentWeekKey,
                                    classId: Array.from(teacherClassIds)[0] || null,
                                    createNew: true,
                                  })
                                }
                                style={{
                                  height: '24px',
                                  padding: '0 0.45rem',
                                  borderRadius: '6px',
                                  border: '1px dashed rgba(37, 99, 235, 0.5)',
                                  background: 'rgba(37, 99, 235, 0.08)',
                                  color: '#2563eb',
                                  fontSize: '0.69rem',
                                  fontWeight: 700,
                                  cursor: 'pointer',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '0.2rem',
                                  whiteSpace: 'nowrap',
                                }}
                              >
                                <AppIcon name="plus" size={11} />
                                <span>Add Homework</span>
                              </button>
                              <CommentThreadButton
                                threadKey={buildTrackingTaskThreadKey(monthKey, teacher.id, currentWeekKey, 'homework')}
                                title={`មតិលើ កិច្ចការផ្ទះ (${currentWeekKey.toUpperCase()})`}
                                subtitle={`${teacher.fullName || teacher.name || 'គ្រូបង្រៀន'} • ${monthKey}`}
                                actorId={ADMIN_PARTICIPANT_ID}
                                actorName={adminName || 'Admin'}
                                actorRole="admin"
                                notifyRecipientId={teacher.id}
                                notifyHref="/dashboard"
                                prefetchedComments={
                                  commentThreads[
                                    buildTrackingTaskThreadKey(monthKey, teacher.id, currentWeekKey, 'homework')
                                  ] || []
                                }
                                compact
                              />
                            </div>
                          </td>
                            );
                          })()}

                          {/* Col 3: ថតវីដេអូ Topic (Dropdown + Stepper + Video URL + Comment Note) */}
                          {showCol('video') && (
                          <td style={{ padding: '0.65rem 0.55rem' }}>
                            <StatusCountNoteCell
                              status={entry.videoStatus}
                              count={entry.videoCount}
                              note={entry.videoNote}
                              labels={VIDEO_STATUS_LABELS}
                              urlValue={entry.videoUrl}
                              urlPlaceholder="Link វីដេអូ (Telegram/Drive)..."
                              notePlaceholder="មតិបន្ថែម / ចំណាំវីដេអូ..."
                              onStatusChange={(nextStatus: CompletionDropdownStatus) =>
                                updateTeacherWeek(
                                  teacher.id,
                                  currentWeekKey,
                                  (prev) => applyDropdownStatusChange(prev, 'video', nextStatus),
                                  true
                                )
                              }
                              onCountChange={(val, imm) =>
                                updateTeacherWeek(
                                  teacher.id,
                                  currentWeekKey,
                                  (prev) => applyStatusCountChange(prev, 'video', val),
                                  imm
                                )
                              }
                              onUrlChange={(urlVal) =>
                                updateTeacherWeek(
                                  teacher.id,
                                  currentWeekKey,
                                  (prev) => ({
                                    ...prev,
                                    videoUrl: urlVal,
                                    videoStatus:
                                      urlVal.trim() && prev.videoStatus === 'none'
                                        ? 'done'
                                        : prev.videoStatus,
                                    videoDone:
                                      urlVal.trim() && prev.videoStatus === 'none'
                                        ? true
                                        : prev.videoDone,
                                    videoCount:
                                      urlVal.trim() && prev.videoCount === 0
                                        ? 1
                                        : prev.videoCount,
                                  }),
                                  false
                                )
                              }
                              onNoteChange={(text) =>
                                updateTeacherWeek(
                                  teacher.id,
                                  currentWeekKey,
                                  (prev) => ({ ...prev, videoNote: text }),
                                  false
                                )
                              }
                            />
                            <div style={{ marginTop: '0.32rem' }}>
                              <CommentThreadButton
                                threadKey={buildTrackingTaskThreadKey(monthKey, teacher.id, currentWeekKey, 'video')}
                                title={`មតិលើ ថតវីដេអូ (${currentWeekKey.toUpperCase()})`}
                                subtitle={`${teacher.fullName || teacher.name || 'គ្រូបង្រៀន'} • ${monthKey}`}
                                actorId={ADMIN_PARTICIPANT_ID}
                                actorName={adminName || 'Admin'}
                                actorRole="admin"
                                notifyRecipientId={teacher.id}
                                notifyHref="/dashboard"
                                prefetchedComments={
                                  commentThreads[
                                    buildTrackingTaskThreadKey(monthKey, teacher.id, currentWeekKey, 'video')
                                  ] || []
                                }
                                compact
                              />
                            </div>
                          </td>
                          )}

                          {/* Col 4 (Week 4 only): វិញ្ញាសាប្រឡង (3 Stages) */}
                          {currentWeekHasExam && showCol('exam') && (
                            <td
                              style={{
                                padding: '0.65rem 0.6rem',
                                background: 'rgba(139, 92, 246, 0.02)',
                                borderLeft: '1px solid var(--border-color)',
                                borderRight: '1px solid var(--border-color)',
                              }}
                            >
                              <ExamStagesCell
                                entry={entry}
                                onToggleStage={(field) =>
                                  updateTeacherWeek(
                                    teacher.id,
                                    currentWeekKey,
                                    (prev) => ({ ...prev, [field]: !prev[field] }),
                                    true
                                  )
                                }
                                onNoteChange={(text) =>
                                  updateTeacherWeek(
                                    teacher.id,
                                    currentWeekKey,
                                    (prev) => ({ ...prev, examNote: text }),
                                    false
                                  )
                                }
                              />
                              <div style={{ marginTop: '0.32rem' }}>
                                <CommentThreadButton
                                  threadKey={buildTrackingTaskThreadKey(monthKey, teacher.id, currentWeekKey, 'exam')}
                                  title={`មតិលើ វិញ្ញាសាប្រឡង (${currentWeekKey.toUpperCase()})`}
                                  subtitle={`${teacher.fullName || teacher.name || 'គ្រូបង្រៀន'} • ${monthKey}`}
                                  actorId={ADMIN_PARTICIPANT_ID}
                                  actorName={adminName || 'Admin'}
                                  actorRole="admin"
                                  notifyRecipientId={teacher.id}
                                  notifyHref="/dashboard"
                                  prefetchedComments={
                                    commentThreads[
                                      buildTrackingTaskThreadKey(monthKey, teacher.id, currentWeekKey, 'exam')
                                    ] || []
                                  }
                                  compact
                                />
                              </div>
                            </td>
                          )}

                          {/* Col 5: Task (កិច្ចការពិសេសពី Admin) */}
                          {showCol('task') && (
                          <td style={{ padding: '0.65rem 0.55rem' }}>
                            <SpecialTaskCell
                              entry={entry}
                              onCountChange={(val, imm) =>
                                updateTeacherWeek(
                                  teacher.id,
                                  currentWeekKey,
                                  (prev) => ({ ...prev, taskCount: val }),
                                  imm
                                )
                              }
                              onToggleDone={() =>
                                updateTeacherWeek(
                                  teacher.id,
                                  currentWeekKey,
                                  (prev) => {
                                    const nextDone = !prev.taskDone;
                                    return {
                                      ...prev,
                                      taskDone: nextDone,
                                      taskCount:
                                        nextDone && prev.taskCount === 0 && !prev.taskDescription.trim()
                                          ? 1
                                          : prev.taskCount,
                                    };
                                  },
                                  true
                                )
                              }
                              onDescriptionChange={(desc) =>
                                updateTeacherWeek(
                                  teacher.id,
                                  currentWeekKey,
                                  (prev) => ({ ...prev, taskDescription: desc }),
                                  false
                                )
                              }
                            />
                            <div style={{ marginTop: '0.32rem' }}>
                              <CommentThreadButton
                                threadKey={buildTrackingTaskThreadKey(monthKey, teacher.id, currentWeekKey, 'task')}
                                title={`មតិលើ កិច្ចការពិសេស (${currentWeekKey.toUpperCase()})`}
                                subtitle={`${teacher.fullName || teacher.name || 'គ្រូបង្រៀន'} • ${monthKey}`}
                                actorId={ADMIN_PARTICIPANT_ID}
                                actorName={adminName || 'Admin'}
                                actorRole="admin"
                                notifyRecipientId={teacher.id}
                                notifyHref="/dashboard"
                                prefetchedComments={
                                  commentThreads[
                                    buildTrackingTaskThreadKey(monthKey, teacher.id, currentWeekKey, 'task')
                                  ] || []
                                }
                                compact
                              />
                            </div>
                          </td>
                          )}

                          {/* Col 6: អវត្តមាន (integer only) */}
                          {showCol('absence') && (
                          <td style={{ padding: '0.65rem 0.55rem', textAlign: 'center', verticalAlign: 'middle' }}>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', alignItems: 'center' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '0.32rem' }}>
                                <span style={{ fontSize: '0.72rem', color: '#d97706', fontWeight: 700, width: '48px', textAlign: 'right' }}>
                                  ច្បាប់៖
                                </span>
                                <IntStepper
                                  value={entry.permissionDays}
                                  onChange={(val, imm) =>
                                    updateTeacherWeek(
                                      teacher.id,
                                      currentWeekKey,
                                      (prev) => ({ ...prev, permissionDays: val }),
                                      imm
                                    )
                                  }
                                  accentColor="#d97706"
                                  highlightWhenPositive={true}
                                  badgeBg="rgba(245, 158, 11, 0.12)"
                                />
                              </div>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '0.32rem' }}>
                                <span style={{ fontSize: '0.72rem', color: '#dc2626', fontWeight: 700, width: '48px', textAlign: 'right' }}>
                                  ឥតច្បាប់៖
                                </span>
                                <IntStepper
                                  value={entry.absentDays}
                                  onChange={(val, imm) =>
                                    updateTeacherWeek(
                                      teacher.id,
                                      currentWeekKey,
                                      (prev) => ({ ...prev, absentDays: val }),
                                      imm
                                    )
                                  }
                                  accentColor="#dc2626"
                                  highlightWhenPositive={true}
                                  badgeBg="rgba(239, 68, 68, 0.12)"
                                />
                              </div>
                            </div>
                          </td>
                          )}

                          {/* Col 7: មកយឺត & នាទីយឺត */}
                          {showCol('late') && (
                          <td style={{ padding: '0.65rem 0.55rem', textAlign: 'center', verticalAlign: 'middle' }}>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', alignItems: 'center' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '0.32rem' }}>
                                <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', fontWeight: 700, width: '34px', textAlign: 'right' }}>
                                  ដង៖
                                </span>
                                <IntStepper
                                  value={entry.lateCount}
                                  onChange={(val, imm) =>
                                    updateTeacherWeek(
                                      teacher.id,
                                      currentWeekKey,
                                      (prev) => ({
                                        ...prev,
                                        lateCount: val,
                                        lateMinutes: val === 0 ? 0 : prev.lateMinutes,
                                      }),
                                      imm
                                    )
                                  }
                                  accentColor="#ea580c"
                                  highlightWhenPositive={true}
                                  badgeBg="rgba(249, 115, 22, 0.12)"
                                />
                              </div>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '0.32rem' }}>
                                <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', fontWeight: 700, width: '34px', textAlign: 'right' }}>
                                  នាទី៖
                                </span>
                                <div
                                  style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    borderRadius: '8px',
                                    border:
                                      entry.lateMinutes > 0
                                        ? '1px solid #ea580c'
                                        : '1px solid var(--border-color)',
                                    background:
                                      entry.lateMinutes > 0
                                        ? 'rgba(249, 115, 22, 0.12)'
                                        : 'var(--main-bg)',
                                    height: '30px',
                                    overflow: 'hidden',
                                  }}
                                >
                                  <input
                                    type="number"
                                    min={0}
                                    step={1}
                                    inputMode="numeric"
                                    value={entry.lateMinutes}
                                    onChange={(e) => {
                                      const mins = toNonNegInt(e.target.value);
                                      updateTeacherWeek(
                                        teacher.id,
                                        currentWeekKey,
                                        (prev) => ({
                                          ...prev,
                                          lateMinutes: mins,
                                          lateCount: mins > 0 && prev.lateCount === 0 ? 1 : prev.lateCount,
                                        }),
                                        false
                                      );
                                    }}
                                    style={{
                                      width: '44px',
                                      height: '100%',
                                      border: 'none',
                                      background: 'transparent',
                                      textAlign: 'center',
                                      fontWeight: 700,
                                      fontSize: '0.82rem',
                                      color: entry.lateMinutes > 0 ? '#ea580c' : 'var(--text-primary)',
                                      outline: 'none',
                                    }}
                                  />
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateTeacherWeek(
                                        teacher.id,
                                        currentWeekKey,
                                        (prev) => ({
                                          ...prev,
                                          lateMinutes: prev.lateMinutes + 5,
                                          lateCount: prev.lateCount === 0 ? 1 : prev.lateCount,
                                        }),
                                        true
                                      )
                                    }
                                    style={{
                                      height: '100%',
                                      padding: '0 6px',
                                      border: 'none',
                                      borderLeft: '1px solid var(--border-color)',
                                      background: 'transparent',
                                      color: 'var(--text-secondary)',
                                      fontSize: '0.72rem',
                                      fontWeight: 700,
                                      cursor: 'pointer',
                                    }}
                                    title="បន្ថែម ៥ នាទី"
                                  >
                                    +5
                                  </button>
                                </div>
                              </div>
                            </div>
                          </td>
                          )}

                          {/* Dynamic Custom Columns */}
                          {visibleWeekCustomCols.map((col) => (
                            <td
                              key={col.id}
                              style={{
                                padding: '0.65rem 0.55rem',
                                verticalAlign: 'middle',
                                background: `color-mix(in srgb, ${col.color || '#0d9488'} 2.5%, transparent)`,
                              }}
                            >
                              <CustomColumnCell
                                column={col}
                                value={entry.customValues?.[col.id]}
                                onChange={(nextVal, imm) =>
                                  updateCustomCellValue(teacher.id, currentWeekKey, col.id, nextVal, imm)
                                }
                              />
                            </td>
                          ))}

                          {/* ចំណាំរួម */}
                          {showCol('note') && (
                          <td style={{ padding: '0.65rem 0.55rem', verticalAlign: 'middle' }}>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.32rem' }}>
                              <input
                                type="text"
                                value={entry.note}
                                onChange={(e) =>
                                  updateTeacherWeek(
                                    teacher.id,
                                    currentWeekKey,
                                    (prev) => ({ ...prev, note: e.target.value }),
                                    false
                                  )
                                }
                                placeholder="ចំណាំផ្សេងៗ..."
                                style={{
                                  width: '100%',
                                  padding: '0.38rem 0.5rem',
                                  borderRadius: '7px',
                                  borderWidth: '1px',
                                  borderStyle: 'solid',
                                  borderColor: 'var(--border-color)',
                                  background: 'var(--main-bg)',
                                  color: 'var(--text-primary)',
                                  fontSize: '0.76rem',
                                  outline: 'none',
                                }}
                              />
                              <CommentThreadButton
                                threadKey={buildTrackingTaskThreadKey(monthKey, teacher.id, currentWeekKey, 'general')}
                                title={`មតិរួមប្រចាំសប្តាហ៍ (${currentWeekKey.toUpperCase()})`}
                                subtitle={`${teacher.fullName || teacher.name || 'គ្រូបង្រៀន'} • ${monthKey}`}
                                actorId={ADMIN_PARTICIPANT_ID}
                                actorName={adminName || 'Admin'}
                                actorRole="admin"
                                notifyRecipientId={teacher.id}
                                notifyHref="/dashboard"
                                prefetchedComments={
                                  commentThreads[
                                    buildTrackingTaskThreadKey(monthKey, teacher.id, currentWeekKey, 'general')
                                  ] || []
                                }
                                compact
                              />
                            </div>
                          </td>
                          )}

                          {/* ស្ថានភាពសប្តាហ៍ */}
                          {showCol('status') && (
                          <td style={{ padding: '0.65rem 0.55rem', textAlign: 'center', verticalAlign: 'middle' }}>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '3px', alignItems: 'center' }}>
                              <span
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '0.25rem',
                                  padding: '0.26rem 0.6rem',
                                  borderRadius: '999px',
                                  fontWeight: 800,
                                  fontSize: '0.74rem',
                                  background: ev.isComplete
                                    ? 'rgba(16, 185, 129, 0.15)'
                                    : 'rgba(245, 158, 11, 0.15)',
                                  color: ev.isComplete ? '#059669' : '#d97706',
                                  whiteSpace: 'nowrap',
                                }}
                              >
                                {ev.isComplete && <AppIcon name="check" size={11} strokeWidth={2.8} />}
                                <span>
                                  {ev.isComplete
                                    ? 'គ្រប់លក្ខខណ្ឌ'
                                    : `ខ្វះ ${ev.missingLabels.length}`}
                                </span>
                              </span>
                              {!ev.isComplete && (
                                <span style={{ fontSize: '0.67rem', color: 'var(--text-secondary)', textAlign: 'center' }}>
                                  {ev.missingLabels.join(', ')}
                                </span>
                              )}
                            </div>
                          </td>
                          )}
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB CONTENT 2: MONTHLY ROLL-UP SUMMARY */}
      {activeTab === 'monthly' && (
        <div className="glass-panel" style={{ padding: '0', overflow: 'hidden' }}>
          <div
            style={{
              padding: '0.9rem 1.2rem',
              borderBottom: '1px solid var(--border-color)',
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '0.75rem',
              background: 'var(--main-bg)',
            }}
          >
            <div>
              <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                តារាងបូកសរុបលទ្ធផលការងារ និងអវត្តមានគ្រូប្រចាំខែ — {monthDisplayKh}
              </h3>
              <div style={{ fontSize: '0.77rem', color: 'var(--text-secondary)', marginTop: '2px' }}>
                ចុចលើស្លាក S1–S{activeWeeks.length} ដើម្បីចូលកែទិន្នន័យសប្តាហ៍នោះផ្ទាល់
              </div>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.45rem' }}>
              <div
                style={{
                  display: 'inline-flex',
                  borderRadius: '8px',
                  border: '1px solid var(--border-color)',
                  overflow: 'hidden',
                  background: 'var(--modal-bg)',
                }}
              >
                <button
                  type="button"
                  onClick={() => setEntryLayoutMode('single')}
                  style={{
                    padding: '0.35rem 0.65rem',
                    border: 'none',
                    background: entryLayoutMode === 'single' ? '#2563eb' : 'transparent',
                    color: entryLayoutMode === 'single' ? '#ffffff' : 'var(--text-secondary)',
                    fontWeight: 700,
                    fontSize: '0.75rem',
                    cursor: 'pointer',
                  }}
                >
                  កាតគ្រូ
                </button>
                <button
                  type="button"
                  onClick={() => setEntryLayoutMode('table')}
                  style={{
                    padding: '0.35rem 0.65rem',
                    border: 'none',
                    background: entryLayoutMode === 'table' ? '#2563eb' : 'transparent',
                    color: entryLayoutMode === 'table' ? '#ffffff' : 'var(--text-secondary)',
                    fontWeight: 700,
                    fontSize: '0.75rem',
                    cursor: 'pointer',
                  }}
                >
                  តារាង
                </button>
              </div>

              <button
                type="button"
                onClick={() => openScreenshotView('monthly', true)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  padding: '0.44rem 0.85rem',
                  borderRadius: '8px',
                  border: 'none',
                  background: '#2563eb',
                  color: '#ffffff',
                  fontWeight: 700,
                  fontSize: '0.8rem',
                  cursor: 'pointer',
                }}
              >
                <AppIcon name="camera" size={14} />
                <span>Screenshot តារាងបូកសរុបខែ</span>
              </button>
            </div>
          </div>

          {activeMonthExamRibbons.length > 0 && (
            <div
              style={{
                padding: '0.58rem 1.2rem',
                background: 'rgba(139, 92, 246, 0.08)',
                borderBottom: '1px solid var(--border-color)',
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                gap: '0.6rem',
                fontSize: '0.78rem',
                color: '#7c3aed',
                fontWeight: 700,
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                <AppIcon name="file-text" size={14} />
                <span>កាលវិភាគប្រឡងប្រចាំខែ៖</span>
              </span>
              {activeMonthExamRibbons.map((item) => (
                <span key={item.label}>
                  [{item.label}] ប្រមូល៖ {formatIsoDateKh(item.cfg.collectDate)} • ប្រឡង៖{' '}
                  {formatIsoDateKh(item.cfg.examDate)} • លទ្ធផល៖{' '}
                  {formatIsoDateKh(item.cfg.resultDate)}
                </span>
              ))}
            </div>
          )}

          {entryLayoutMode === 'single' ? (
            <MobileMonthlySummaryCards
              summaries={displayedMonthlySummaries}
              activeWeeks={activeWeeks}
              visibleMonthlyCustomCols={visibleMonthlyCustomCols}
              showCol={showCol}
              onJumpToWeekTeacher={(wk, tid) => {
                setSelectedMobileTeacherId(tid);
                handleSelectManualTab(wk);
              }}
            />
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <div style={{ padding: '0.5rem 0.75rem 0' }}>
                <ActiveColumnFiltersBar
                  filters={trackingColFilters}
                  labels={{
                    fullName: 'គ្រូបង្រៀន',
                    topic: 'សរុប Topic',
                    homework: 'កិច្ចការផ្ទះ',
                    video: 'វីដេអូ Topic',
                    exam: 'វិញ្ញាសា',
                    task: 'Task ពិសេស',
                    absences: 'អវត្តមានខែ',
                    lateCount: 'មកយឺតខែ',
                    completionPct: 'អត្រាសម្រេច',
                  }}
                  onRemoveKey={(key) =>
                    setTrackingColFilters((prev) => setColumnFilterValues(prev, key, []))
                  }
                  onClearAll={() => setTrackingColFilters({})}
                />
              </div>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.83rem', minWidth: 'max-content' }}>
                <thead>
                  <tr
                    style={{
                      background: 'var(--main-bg)',
                      borderBottom: '2px solid var(--border-color)',
                      color: 'var(--text-secondary)',
                    }}
                  >
                    <th style={{ padding: '0.7rem 0.5rem', textAlign: 'center', width: '42px' }}>ល.រ</th>
                    <th style={{ padding: '0.7rem 0.75rem', textAlign: 'left' }}>
                      <ColumnHeaderControl
                        label="គ្រូបង្រៀន"
                        sortField="fullName"
                        sortRules={sortRules}
                        onSortRulesChange={setSortRules}
                        filterOptions={extractCascadingColumnOptions(baseFilteredTeachers, trackingColFilters, 'fullName', trackingColExtractors)}
                        selectedValues={trackingColFilters.fullName || []}
                        onFilterChange={(vals) => setTrackingColFilters((prev) => setColumnFilterValues(prev, 'fullName', vals))}
                      />
                    </th>
                    <th style={{ padding: '0.7rem 0.55rem', textAlign: 'center' }}>សប្តាហ៍ (S1–S{activeWeeks.length})</th>
                    {showCol('topic') && (
                      <th style={{ padding: '0.7rem 0.55rem', textAlign: 'center' }}>
                        <ColumnHeaderControl
                          label="សរុប Topic"
                          align="center"
                          sortField="topic"
                          sortRules={sortRules}
                          onSortRulesChange={setSortRules}
                          sortType="number"
                          filterOptions={extractCascadingColumnOptions(baseFilteredTeachers, trackingColFilters, 'topic', trackingColExtractors)}
                          selectedValues={trackingColFilters.topic || []}
                          onFilterChange={(vals) => setTrackingColFilters((prev) => setColumnFilterValues(prev, 'topic', vals))}
                        />
                      </th>
                    )}
                    {showCol('homework') && (
                      <th style={{ padding: '0.7rem 0.55rem', textAlign: 'center' }}>
                        <ColumnHeaderControl
                          label="កិច្ចការផ្ទះ"
                          align="center"
                          sortField="homework"
                          sortRules={sortRules}
                          onSortRulesChange={setSortRules}
                          sortType="number"
                          filterOptions={extractCascadingColumnOptions(baseFilteredTeachers, trackingColFilters, 'homework', trackingColExtractors)}
                          selectedValues={trackingColFilters.homework || []}
                          onFilterChange={(vals) => setTrackingColFilters((prev) => setColumnFilterValues(prev, 'homework', vals))}
                        />
                      </th>
                    )}
                    {showCol('video') && (
                      <th style={{ padding: '0.7rem 0.55rem', textAlign: 'center' }}>
                        <ColumnHeaderControl
                          label="វីដេអូ Topic"
                          align="center"
                          sortField="video"
                          sortRules={sortRules}
                          onSortRulesChange={setSortRules}
                          sortType="number"
                          filterOptions={extractCascadingColumnOptions(baseFilteredTeachers, trackingColFilters, 'video', trackingColExtractors)}
                          selectedValues={trackingColFilters.video || []}
                          onFilterChange={(vals) => setTrackingColFilters((prev) => setColumnFilterValues(prev, 'video', vals))}
                        />
                      </th>
                    )}
                    {showCol('exam') && (
                      <th style={{ padding: '0.7rem 0.55rem', textAlign: 'center' }}>
                        <ColumnHeaderControl
                          label="វិញ្ញាសា (សប្តាហ៍ទី ៤)"
                          align="center"
                          sortField="exam"
                          sortRules={sortRules}
                          onSortRulesChange={setSortRules}
                          filterOptions={extractCascadingColumnOptions(baseFilteredTeachers, trackingColFilters, 'exam', trackingColExtractors)}
                          selectedValues={trackingColFilters.exam || []}
                          onFilterChange={(vals) => setTrackingColFilters((prev) => setColumnFilterValues(prev, 'exam', vals))}
                        />
                      </th>
                    )}
                    {showCol('task') && (
                      <th style={{ padding: '0.7rem 0.55rem', textAlign: 'center' }}>
                        <ColumnHeaderControl
                          label="Task ពិសេស"
                          align="center"
                          sortField="task"
                          sortRules={sortRules}
                          onSortRulesChange={setSortRules}
                          sortType="number"
                          filterOptions={extractCascadingColumnOptions(baseFilteredTeachers, trackingColFilters, 'task', trackingColExtractors)}
                          selectedValues={trackingColFilters.task || []}
                          onFilterChange={(vals) => setTrackingColFilters((prev) => setColumnFilterValues(prev, 'task', vals))}
                        />
                      </th>
                    )}
                    {showCol('absence') && (
                      <th style={{ padding: '0.7rem 0.55rem', textAlign: 'center' }}>
                        <ColumnHeaderControl
                          label="អវត្តមានខែ"
                          align="center"
                          sortField="absences"
                          sortRules={sortRules}
                          onSortRulesChange={setSortRules}
                          sortType="number"
                          filterOptions={extractCascadingColumnOptions(baseFilteredTeachers, trackingColFilters, 'absences', trackingColExtractors)}
                          selectedValues={trackingColFilters.absences || []}
                          onFilterChange={(vals) => setTrackingColFilters((prev) => setColumnFilterValues(prev, 'absences', vals))}
                        />
                      </th>
                    )}
                    {showCol('late') && (
                      <th style={{ padding: '0.7rem 0.55rem', textAlign: 'center' }}>
                        <ColumnHeaderControl
                          label="មកយឺតខែ"
                          align="center"
                          sortField="lateCount"
                          sortRules={sortRules}
                          onSortRulesChange={setSortRules}
                          sortType="number"
                          filterOptions={extractCascadingColumnOptions(baseFilteredTeachers, trackingColFilters, 'lateCount', trackingColExtractors)}
                          selectedValues={trackingColFilters.lateCount || []}
                          onFilterChange={(vals) => setTrackingColFilters((prev) => setColumnFilterValues(prev, 'lateCount', vals))}
                        />
                      </th>
                    )}
                    {visibleMonthlyCustomCols.map((col) => (
                      <th
                        key={col.id}
                        style={{
                          padding: '0.7rem 0.55rem',
                          textAlign: 'center',
                          color: col.color || undefined,
                          borderBottom: `2px solid ${col.color || '#0d9488'}`,
                        }}
                      >
                        {col.label}
                      </th>
                    ))}
                    {showCol('status') && (
                      <th style={{ padding: '0.7rem 0.75rem', textAlign: 'center', minWidth: '130px' }}>
                        <ColumnHeaderControl
                          label="អត្រាសម្រេច"
                          align="center"
                          sortField="completionPct"
                          sortRules={sortRules}
                          onSortRulesChange={setSortRules}
                          sortType="number"
                          filterOptions={extractCascadingColumnOptions(baseFilteredTeachers, trackingColFilters, 'completionPct', trackingColExtractors)}
                          selectedValues={trackingColFilters.completionPct || []}
                          onFilterChange={(vals) => setTrackingColFilters((prev) => setColumnFilterValues(prev, 'completionPct', vals))}
                          preferAlignRight
                        />
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {displayedMonthlySummaries.map((s, idx) => (
                  <tr key={s.teacher.id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                    <td style={{ padding: '0.65rem 0.5rem', textAlign: 'center', fontWeight: 700, color: 'var(--text-secondary)' }}>
                      {idx + 1}
                    </td>
                    <td style={{ padding: '0.65rem 0.75rem' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.58rem' }}>
                        <TeacherAvatar teacher={s.teacher} size={34} />
                        <div>
                          <div style={{ fontWeight: 700, color: 'var(--text-primary)' }}>
                            {s.teacher.fullName}
                          </div>
                          <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
                            {s.teacher.subject || s.teacher.teacherId || ''}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td style={{ padding: '0.65rem 0.55rem', textAlign: 'center' }}>
                      <div style={{ display: 'inline-flex', gap: '4px' }}>
                        {activeWeeks.map((w) => {
                          const done = s.perWeek[w.key]?.complete;
                          return (
                            <button
                              key={w.key}
                              type="button"
                              onClick={() => handleSelectManualTab(w.key)}
                              title={`ចូលមើល ${w.label}`}
                              style={{
                                width: '27px',
                                height: '24px',
                                borderRadius: '6px',
                                border: 'none',
                                cursor: 'pointer',
                                fontWeight: 800,
                                fontSize: '0.7rem',
                                background: done
                                  ? 'rgba(16, 185, 129, 0.16)'
                                  : 'rgba(239, 68, 68, 0.12)',
                                color: done ? '#059669' : '#dc2626',
                              }}
                            >
                              {w.shortLabel}
                            </button>
                          );
                        })}
                      </div>
                    </td>
                    {showCol('topic') && (
                    <td style={{ padding: '0.65rem 0.55rem', textAlign: 'center', fontWeight: 700 }}>
                      <span
                        style={{
                          padding: '0.22rem 0.55rem',
                          borderRadius: '999px',
                          background:
                            s.topicWeeksDone >= s.weeksCount
                              ? 'rgba(16, 185, 129, 0.14)'
                              : 'rgba(59, 130, 246, 0.12)',
                          color: s.topicWeeksDone >= s.weeksCount ? '#059669' : '#2563eb',
                          fontSize: '0.78rem',
                        }}
                      >
                        {s.totalTopics} Topics ({s.topicWeeksDone}/{s.weeksCount})
                      </span>
                    </td>
                    )}
                    {showCol('homework') && (
                    <td style={{ padding: '0.65rem 0.55rem', textAlign: 'center' }}>
                      <div style={{ fontWeight: 700, color: s.homeworkFullWeeks >= s.weeksCount ? '#059669' : 'var(--text-primary)' }}>
                        {s.totalHomeworkCount} ដង
                      </div>
                      <div style={{ fontSize: '0.71rem', color: 'var(--text-secondary)' }}>
                        {s.homeworkFullWeeks} ពេញ
                        {s.homeworkPartialWeeks > 0 ? ` • ${s.homeworkPartialWeeks} តិចតួច` : ''}
                      </div>
                    </td>
                    )}
                    {showCol('video') && (
                    <td style={{ padding: '0.65rem 0.55rem', textAlign: 'center' }}>
                      <div style={{ fontWeight: 700, color: s.videoFullWeeks >= s.weeksCount ? '#059669' : 'var(--text-primary)' }}>
                        {s.totalVideoCount} វីដេអូ
                      </div>
                      <div style={{ fontSize: '0.71rem', color: 'var(--text-secondary)' }}>
                        {s.videoFullWeeks} ពេញ
                        {s.videoPartialWeeks > 0 ? ` • ${s.videoPartialWeeks} តិចតួច` : ''}
                      </div>
                    </td>
                    )}
                    {showCol('exam') && (
                    <td style={{ padding: '0.65rem 0.55rem', textAlign: 'center' }}>
                      {s.examActiveWeeks === 0 ? (
                        <span style={{ color: 'var(--text-secondary)', fontSize: '0.76rem' }}>— (គ្មាន)</span>
                      ) : (
                        <span
                          style={{
                            padding: '0.22rem 0.55rem',
                            borderRadius: '999px',
                            fontWeight: 700,
                            fontSize: '0.76rem',
                            background:
                              s.examTotalStagesDone >= s.examTotalStagesTarget
                                ? 'rgba(16, 185, 129, 0.14)'
                                : 'rgba(139, 92, 246, 0.14)',
                            color:
                              s.examTotalStagesDone >= s.examTotalStagesTarget
                                ? '#059669'
                                : '#7c3aed',
                          }}
                        >
                          {s.examTotalStagesDone}/{s.examTotalStagesTarget} ដំណាក់កាល
                        </span>
                      )}
                    </td>
                    )}
                    {showCol('task') && (
                    <td style={{ padding: '0.65rem 0.55rem', textAlign: 'center' }}>
                      {s.assignedTaskWeeks === 0 ? (
                        <span style={{ color: 'var(--text-secondary)', fontSize: '0.76rem' }}>—</span>
                      ) : (
                        <span
                          style={{
                            padding: '0.22rem 0.55rem',
                            borderRadius: '999px',
                            fontWeight: 700,
                            fontSize: '0.76rem',
                            background:
                              s.completedTaskWeeks >= s.assignedTaskWeeks
                                ? 'rgba(16, 185, 129, 0.14)'
                                : 'rgba(2, 132, 199, 0.14)',
                            color:
                              s.completedTaskWeeks >= s.assignedTaskWeeks ? '#059669' : '#0284c7',
                          }}
                        >
                          {s.totalTaskCount} ({s.completedTaskWeeks}/{s.assignedTaskWeeks})
                        </span>
                      )}
                    </td>
                    )}
                    {showCol('absence') && (
                    <td style={{ padding: '0.65rem 0.55rem', textAlign: 'center' }}>
                      {s.totalAbsenceDays === 0 ? (
                        <span style={{ color: '#10b981', fontWeight: 700, fontSize: '0.79rem' }}>0 ថ្ងៃ</span>
                      ) : (
                        <div style={{ fontSize: '0.78rem', fontWeight: 700 }}>
                          <span style={{ color: '#d97706' }}>ច្បាប់ {s.permissionDays}</span>
                          {' • '}
                          <span style={{ color: '#dc2626' }}>ឥតច្បាប់ {s.absentDays}</span>
                          <div style={{ fontSize: '0.71rem', color: 'var(--text-secondary)' }}>
                            សរុប {s.totalAbsenceDays} ថ្ងៃ
                          </div>
                        </div>
                      )}
                    </td>
                    )}
                    {showCol('late') && (
                    <td style={{ padding: '0.65rem 0.55rem', textAlign: 'center' }}>
                      {s.lateCount === 0 && s.lateMinutes === 0 ? (
                        <span style={{ color: '#10b981', fontWeight: 700, fontSize: '0.79rem' }}>0 ដង</span>
                      ) : (
                        <div style={{ fontSize: '0.78rem', fontWeight: 700, color: '#ea580c' }}>
                          {s.lateCount} ដង
                          <div style={{ fontSize: '0.71rem', color: 'var(--text-secondary)' }}>
                            {formatMinutesLabel(s.lateMinutes)}
                          </div>
                        </div>
                      )}
                    </td>
                    )}
                    {visibleMonthlyCustomCols.map((col) => (
                      <td key={col.id} style={{ padding: '0.65rem 0.55rem', textAlign: 'center' }}>
                        <CustomColumnMonthlyCell
                          column={col}
                          perWeek={s.perWeek}
                          activeWeeks={activeWeeks}
                        />
                      </td>
                    ))}
                    {showCol('status') && (
                    <td style={{ padding: '0.65rem 0.75rem', textAlign: 'center' }}>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', alignItems: 'center' }}>
                        <span
                          style={{
                            fontWeight: 800,
                            fontSize: '0.82rem',
                            color:
                              s.completionPct === 100
                                ? '#059669'
                                : s.completionPct >= 70
                                  ? '#d97706'
                                  : '#dc2626',
                          }}
                        >
                          {s.completionPct}%
                        </span>
                        <div
                          style={{
                            width: '86px',
                            height: '6px',
                            borderRadius: '999px',
                            background: 'var(--border-color)',
                            overflow: 'hidden',
                          }}
                        >
                          <div
                            style={{
                              width: `${s.completionPct}%`,
                              height: '100%',
                              background:
                                s.completionPct === 100
                                  ? '#10b981'
                                  : s.completionPct >= 70
                                    ? '#f59e0b'
                                    : '#ef4444',
                            }}
                          />
                        </div>
                      </div>
                    </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
          )}
        </div>
      )}

      {/* TAB CONTENT 3: ADMIN ALL-TEACHERS SCREENSHOT BOARD */}
      {activeTab === 'screenshot' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
          <div
            className="glass-panel"
            style={{
              padding: '0.85rem 1.15rem',
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '0.75rem',
            }}
          >
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.45rem' }}>
              <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                ទិន្នន័យលើផ្ទាំង៖
              </span>
              {activeWeeks.map((w) => (
                <button
                  key={w.key}
                  type="button"
                  onClick={() => setScreenshotScope(w.key)}
                  style={{
                    padding: '0.36rem 0.7rem',
                    borderRadius: '7px',
                    border: '1px solid var(--border-color)',
                    background: screenshotScope === w.key ? '#0d9488' : 'var(--main-bg)',
                    color: screenshotScope === w.key ? '#ffffff' : 'var(--text-primary)',
                    fontWeight: 700,
                    fontSize: '0.78rem',
                    cursor: 'pointer',
                  }}
                >
                  {w.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setScreenshotScope('monthly')}
                style={{
                  padding: '0.36rem 0.75rem',
                  borderRadius: '7px',
                  border: '1px solid var(--border-color)',
                  background: screenshotScope === 'monthly' ? '#2563eb' : 'var(--main-bg)',
                  color: screenshotScope === 'monthly' ? '#ffffff' : 'var(--text-primary)',
                  fontWeight: 700,
                  fontSize: '0.78rem',
                  cursor: 'pointer',
                }}
              >
                សរុបពេញ ១ ខែ
              </button>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.55rem' }}>
              {renderTeacherVisibilityDropdown()}

              <button
                type="button"
                onClick={() => setScreenshotLightCard((v) => !v)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.35rem',
                  padding: '0.38rem 0.75rem',
                  borderRadius: '8px',
                  border: '1px solid var(--border-color)',
                  background: 'var(--main-bg)',
                  color: 'var(--text-primary)',
                  fontWeight: 700,
                  fontSize: '0.78rem',
                  cursor: 'pointer',
                }}
              >
                <AppIcon name={screenshotLightCard ? 'sun' : 'moon'} size={14} />
                <span>{screenshotLightCard ? 'ផ្ទៃភ្លឺច្បាស់' : 'ផ្ទៃងងឹត'}</span>
              </button>

              <label
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.35rem',
                  fontSize: '0.78rem',
                  color: 'var(--text-secondary)',
                  cursor: 'pointer',
                }}
              >
                <input
                  type="checkbox"
                  checked={screenshotShowDetails}
                  onChange={(e) => setScreenshotShowDetails(e.target.checked)}
                />
                បង្ហាញការបរិយាយ & មតិលម្អិត
              </label>

              <button
                type="button"
                onClick={handleCopyGroupChatSummary}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.35rem',
                  padding: '0.4rem 0.8rem',
                  borderRadius: '8px',
                  border: '1px solid var(--border-color)',
                  background: copiedSummary ? 'rgba(16, 185, 129, 0.15)' : 'var(--main-bg)',
                  color: copiedSummary ? '#059669' : 'var(--text-primary)',
                  fontWeight: 700,
                  fontSize: '0.78rem',
                  cursor: 'pointer',
                }}
              >
                <AppIcon name={copiedSummary ? 'check' : 'copy'} size={14} />
                <span>{copiedSummary ? 'បានចម្លងអត្ថបទ!' : 'ចម្លងអត្ថបទសង្ខេប'}</span>
              </button>

              <div
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  borderRadius: '8px',
                  border: '1px solid var(--border-color)',
                  overflow: 'hidden',
                  background: 'var(--main-bg)',
                }}
                title="ជ្រើសគុណភាពរូបភាព PNG"
              >
                <span
                  style={{
                    padding: '0 0.45rem',
                    fontSize: '0.73rem',
                    fontWeight: 700,
                    color: 'var(--text-secondary)',
                  }}
                >
                  គុណភាព
                </span>
                {EXPORT_QUALITY_OPTIONS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => setScreenshotQuality(q)}
                    style={{
                      padding: '0.35rem 0.5rem',
                      border: 'none',
                      background: screenshotQuality === q ? '#059669' : 'transparent',
                      color: screenshotQuality === q ? '#ffffff' : 'var(--text-primary)',
                      fontSize: '0.74rem',
                      fontWeight: 800,
                      cursor: 'pointer',
                    }}
                  >
                    x{q}
                  </button>
                ))}
              </div>

              <button
                type="button"
                disabled={isExportingShotPng}
                onClick={() => handleSaveScreenshotPng('inline')}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.38rem',
                  padding: '0.42rem 0.85rem',
                  borderRadius: '8px',
                  border: 'none',
                  background: '#059669',
                  color: '#ffffff',
                  fontWeight: 800,
                  fontSize: '0.79rem',
                  cursor: isExportingShotPng ? 'wait' : 'pointer',
                  opacity: isExportingShotPng ? 0.75 : 1,
                }}
              >
                <AppIcon name="download" size={14} />
                <span>
                  {isExportingShotPng
                    ? `កំពុងសេវ x${screenshotQuality}...`
                    : `សេវរូបភាព PNG (x${screenshotQuality})`}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setHideFullscreenToolbar(false);
                  setIsFullscreenShot(true);
                }}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.38rem',
                  padding: '0.42rem 0.85rem',
                  borderRadius: '8px',
                  border: 'none',
                  background: 'linear-gradient(135deg, #7c3aed, #2563eb)',
                  color: '#ffffff',
                  fontWeight: 700,
                  fontSize: '0.79rem',
                  cursor: 'pointer',
                }}
              >
                <AppIcon name="maximize" size={14} />
                <span>បើកពេញអេក្រង់ដើម្បី Screenshot</span>
              </button>
            </div>
          </div>

          <div ref={inlineScreenshotWrapRef}>
            <ScreenshotReportBoard
              isFullModal={false}
              lightMode={screenshotLightCard}
              showDetails={screenshotShowDetails}
              scope={screenshotScope}
              monthDisplayKh={monthDisplayKh}
              activeWeeks={activeWeeks}
              weekLabels={weekLabels}
              examSchedules={examSchedules}
              teachers={displayedTeachers}
              records={records}
              monthlySummaries={displayedMonthlySummaries}
              customColumns={customColumns}
              hiddenColumnsByTab={hiddenColumnsByTab}
            />
          </div>
        </div>
      )}

      {/* FULL-SCREEN CLEAN SCREENSHOT PORTAL FOR GROUP CHAT */}
      {mounted &&
        isFullscreenShot &&
        createPortal(
          <div
            style={{
              position: 'fixed',
              inset: 0,
              zIndex: 15000,
              background: screenshotLightCard ? '#e2e8f0' : '#020617',
              overflowY: 'auto',
              padding: hideFullscreenToolbar ? '1.25rem' : '0 1.25rem 2rem',
            }}
          >
            {!hideFullscreenToolbar ? (
              <div
                style={{
                  position: 'sticky',
                  top: 0,
                  zIndex: 10,
                  maxWidth: '1380px',
                  margin: '0 auto 1rem',
                  padding: '0.7rem 1rem',
                  borderRadius: '0 0 14px 14px',
                  background: 'rgba(15, 23, 42, 0.92)',
                  backdropFilter: 'blur(10px)',
                  color: '#ffffff',
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '0.65rem',
                  boxShadow: '0 8px 20px rgba(0,0,0,0.25)',
                }}
              >
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.4rem' }}>
                  {activeWeeks.map((w) => (
                    <button
                      key={w.key}
                      type="button"
                      onClick={() => setScreenshotScope(w.key)}
                      style={{
                        padding: '0.32rem 0.65rem',
                        borderRadius: '7px',
                        border: 'none',
                        background: screenshotScope === w.key ? '#14b8a6' : 'rgba(255,255,255,0.12)',
                        color: screenshotScope === w.key ? '#042f2e' : '#ffffff',
                        fontWeight: 700,
                        fontSize: '0.77rem',
                        cursor: 'pointer',
                      }}
                    >
                      {w.label}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setScreenshotScope('monthly')}
                    style={{
                      padding: '0.32rem 0.7rem',
                      borderRadius: '7px',
                      border: 'none',
                      background: screenshotScope === 'monthly' ? '#38bdf8' : 'rgba(255,255,255,0.12)',
                      color: screenshotScope === 'monthly' ? '#082f49' : '#ffffff',
                      fontWeight: 700,
                      fontSize: '0.77rem',
                      cursor: 'pointer',
                    }}
                  >
                    បូកសរុបខែ
                  </button>
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.45rem' }}>
                  {renderTeacherVisibilityDropdown()}

                  <button
                    type="button"
                    onClick={() => setScreenshotLightCard((v) => !v)}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.32rem',
                      padding: '0.34rem 0.68rem',
                      borderRadius: '7px',
                      border: '1px solid rgba(255,255,255,0.2)',
                      background: 'rgba(255,255,255,0.1)',
                      color: '#ffffff',
                      fontSize: '0.76rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    <AppIcon name={screenshotLightCard ? 'sun' : 'moon'} size={13} />
                    <span>{screenshotLightCard ? 'ផ្ទៃភ្លឺ' : 'ផ្ទៃងងឹត'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleCopyGroupChatSummary}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.32rem',
                      padding: '0.34rem 0.68rem',
                      borderRadius: '7px',
                      border: '1px solid rgba(255,255,255,0.2)',
                      background: copiedSummary ? '#10b981' : 'rgba(255,255,255,0.1)',
                      color: '#ffffff',
                      fontSize: '0.76rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    <AppIcon name={copiedSummary ? 'check' : 'copy'} size={13} />
                    <span>{copiedSummary ? 'បានចម្លង!' : 'ចម្លងអត្ថបទ'}</span>
                  </button>

                  <div
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      borderRadius: '7px',
                      border: '1px solid rgba(255,255,255,0.2)',
                      overflow: 'hidden',
                      background: 'rgba(255,255,255,0.08)',
                    }}
                  >
                    {EXPORT_QUALITY_OPTIONS.map((q) => (
                      <button
                        key={q}
                        type="button"
                        onClick={() => setScreenshotQuality(q)}
                        style={{
                          padding: '0.32rem 0.48rem',
                          border: 'none',
                          background: screenshotQuality === q ? '#10b981' : 'transparent',
                          color: '#ffffff',
                          fontSize: '0.74rem',
                          fontWeight: 800,
                          cursor: 'pointer',
                        }}
                      >
                        x{q}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    disabled={isExportingShotPng}
                    onClick={() => handleSaveScreenshotPng('fullscreen')}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.32rem',
                      padding: '0.34rem 0.72rem',
                      borderRadius: '7px',
                      border: 'none',
                      background: '#10b981',
                      color: '#ffffff',
                      fontSize: '0.76rem',
                      fontWeight: 800,
                      cursor: isExportingShotPng ? 'wait' : 'pointer',
                      opacity: isExportingShotPng ? 0.75 : 1,
                    }}
                  >
                    <AppIcon name="download" size={13} />
                    <span>
                      {isExportingShotPng
                        ? `កំពុងសេវ x${screenshotQuality}...`
                        : `សេវរូបភាព (x${screenshotQuality})`}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setHideFullscreenToolbar(true)}
                    style={{
                      padding: '0.34rem 0.68rem',
                      borderRadius: '7px',
                      border: '1px solid rgba(255,255,255,0.2)',
                      background: 'rgba(255,255,255,0.1)',
                      color: '#ffffff',
                      fontSize: '0.76rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                    title="លាក់របារខាងលើដើម្បីថតអេក្រង់ស្អាត ១០០%"
                  >
                    លាក់របារបញ្ជា
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsFullscreenShot(false)}
                    style={{
                      padding: '0.34rem 0.75rem',
                      borderRadius: '7px',
                      border: 'none',
                      background: '#ef4444',
                      color: '#ffffff',
                      fontSize: '0.77rem',
                      fontWeight: 800,
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.3rem',
                    }}
                  >
                    <AppIcon name="x" size={13} strokeWidth={2.6} />
                    <span>បិទ</span>
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setHideFullscreenToolbar(false)}
                style={{
                  position: 'fixed',
                  bottom: '14px',
                  right: '14px',
                  zIndex: 20,
                  padding: '0.35rem 0.7rem',
                  borderRadius: '999px',
                  border: 'none',
                  background: 'rgba(15, 23, 42, 0.45)',
                  color: '#ffffff',
                  fontSize: '0.72rem',
                  cursor: 'pointer',
                }}
              >
                បង្ហាញរបារបញ្ជា (ESC)
              </button>
            )}

            <div ref={fullscreenScreenshotWrapRef}>
              <ScreenshotReportBoard
                isFullModal={true}
                lightMode={screenshotLightCard}
                showDetails={screenshotShowDetails}
                scope={screenshotScope}
                monthDisplayKh={monthDisplayKh}
                activeWeeks={activeWeeks}
                weekLabels={weekLabels}
                examSchedules={examSchedules}
                teachers={displayedTeachers}
                records={records}
                monthlySummaries={displayedMonthlySummaries}
                customColumns={customColumns}
                hiddenColumnsByTab={hiddenColumnsByTab}
              />
            </div>
          </div>,
          document.body
        )}

      {/* Add / Edit Custom Column Modal */}
      <CustomColumnEditorModal
        isOpen={isColEditorOpen}
        editingColumn={editingCustomCol}
        currentWeekKey={currentWeekKey}
        onClose={() => {
          setIsColEditorOpen(false);
          setEditingCustomCol(null);
        }}
        onSave={handleSaveCustomColumn}
        onDelete={handleDeleteCustomColumn}
      />

      {/* Exam Notice Letter & Screenshot Modal */}
      <ExamNoticeModal
        isOpen={isExamNoticeOpen}
        onClose={() => setIsExamNoticeOpen(false)}
        monthKey={monthKey}
        monthDisplayKh={monthDisplayKh}
        schoolName={schoolName}
        adminName={adminName}
        config={examSchedules?.[EXAM_WEEK_KEY] || {}}
        onChangeConfig={(nextCfg) => handleExamScheduleChange(EXAM_WEEK_KEY, nextCfg)}
      />

      {printModalTarget && (
        <TopicPrintRequestModal
          isOpen={Boolean(printModalTarget)}
          onClose={() => setPrintModalTarget(null)}
          monthKey={monthKey}
          weekKey={printModalTarget.weekKey}
          weekLabel={
            WEEK_META.find((w) => w.key === printModalTarget.weekKey)?.label ||
            printModalTarget.weekKey
          }
          teacherId={printModalTarget.teacherId}
          teacherName={printModalTarget.teacherName}
          editingRequest={printModalTarget.editingRequest || null}
          onSaved={(saved, isNew) => {
            if (isNew && printModalTarget) {
              updateTeacherWeek(
                printModalTarget.teacherId,
                printModalTarget.weekKey,
                (prev) => ({
                  ...prev,
                  topicDone: true,
                  topicCount: Math.max(1, prev.topicCount),
                  topicTitle: mergeRequestIntoTopicTitle(
                    prev.topicTitle,
                    saved.postCode,
                    saved.topicTitle
                  ),
                }),
                true
              );
            }
          }}
        />
      )}

      {homeworkModalTarget && (
        <StudentTaskTrackerModal
          isOpen={Boolean(homeworkModalTarget)}
          onClose={() => setHomeworkModalTarget(null)}
          isAdmin={true}
          classes={(() => {
            const matchedTeacher = allTeachers.find((t) => t.id === homeworkModalTarget.teacherId);
            const tClasses = getClassesForTeacher(
              allClasses,
              matchedTeacher || {
                id: homeworkModalTarget.teacherId,
                fullName: homeworkModalTarget.teacherName,
              }
            );
            return tClasses.length > 0 ? tClasses : allClasses;
          })()}
          allStudents={allStudents}
          initialClassId={homeworkModalTarget.classId || null}
          initialTrackerId={homeworkModalTarget.trackerId || null}
          currentUserName={adminName || 'Admin'}
          defaultOpenCreateForm={Boolean(homeworkModalTarget.createNew)}
          defaultTaskKind="homework"
          weekContext={{
            monthKey,
            weekKey: homeworkModalTarget.weekKey,
            weekLabel:
              WEEK_META.find((w) => w.key === homeworkModalTarget.weekKey)?.label ||
              homeworkModalTarget.weekKey,
            teacherId: homeworkModalTarget.teacherId,
            teacherName: homeworkModalTarget.teacherName,
          }}
          onTrackersSaved={(savedList, isNew) => {
            const hwSaved = savedList.filter((s) => s.taskKind === 'homework');
            if (isNew && hwSaved.length > 0 && homeworkModalTarget) {
              updateTeacherWeek(
                homeworkModalTarget.teacherId,
                homeworkModalTarget.weekKey,
                (prev) => ({
                  ...prev,
                  homeworkDone: true,
                  homeworkStatus: prev.homeworkStatus === 'none' ? 'done' : prev.homeworkStatus,
                  homeworkCount: Math.max(1, prev.homeworkCount + hwSaved.length),
                  homeworkNote: prev.homeworkNote?.trim()
                    ? prev.homeworkNote
                    : Array.from(new Set(hwSaved.map((s) => s.title).filter(Boolean))).join(' · '),
                }),
                true
              );
            }
          }}
        />
      )}
    </div>
  );
}

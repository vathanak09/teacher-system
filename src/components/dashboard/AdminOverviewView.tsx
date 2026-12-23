"use client";
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Bar,
  BarChart,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CLASS_COLORS } from '@/constants/classAppearance';
import { formatRiels, parseLocalDate } from '@/utils/paymentBilling';
import { AppIcon } from '@/components/AppIcons';
import KhmerMonthPicker from '@/components/KhmerMonthPicker';
import MultiSelectDropdown from '@/components/MultiSelectDropdown';
import type { SortRule } from '@/components/MultiSortDropdown';
import ColumnHeaderControl, { ActiveColumnFiltersBar } from '@/components/table/ColumnHeaderControl';
import {
  applyColumnFilters,
  extractCascadingColumnOptions,
  setColumnFilterValues,
  sortRowsByRules,
  type ColumnFiltersMap,
} from '@/utils/tableColumnFilter';
import { TeacherAvatar } from '@/components/teacher-tracking/TrackingControls';
import TopicPrintQueuePanel from '@/components/teacher-tracking/TopicPrintQueuePanel';
import { filterTopicPrintRequests, TopicPrintRequest } from '@/components/teacher-tracking/topicPrintModel';
import { homeworkR2Service, topicPrintRequestService } from '@/services/db';
import StudentTaskTrackerModal from '@/components/classes/StudentTaskTrackerModal';
import {
  buildClassHomeworkOverview,
  normalizeTaskTracker,
  sortTrackersNewestFirst,
  type ClassStudentTaskTracker,
} from '@/components/classes/studentTaskTrackerModel';
import DashboardSection from './DashboardSection';
import {
  EnrichedClassSummary,
  TeacherReportRow,
  computeSchoolFinancialAnalytics,
  formatKhmerFullDate,
  formatShortDateKh,
  formatShortMonthKh,
  formatYearMonthKh,
  getCurrentYearMonth,
  getLocalDateYmd,
  isFemaleGender,
  isStudentActive,
  isStudentDropped,
  isStudentSuspended,
  shiftYearMonth,
  shiftYmdDays,
} from './dashboardMetrics';

type ReportDrilldownMode = 'classes' | 'attendance' | 'scores' | 'records';

interface ActiveClassPickerState {
  mode: ReportDrilldownMode;
  teacherReport: TeacherReportRow;
  anchorEl: HTMLElement;
}

function CompactPeriodStepper({
  prefix,
  label,
  onPrev,
  onNext,
  prevTitle,
  nextTitle,
  dateInputValue,
  onDateInputChange,
  resetLabel,
  onReset,
}: {
  prefix?: string;
  label: string;
  onPrev: () => void;
  onNext: () => void;
  prevTitle: string;
  nextTitle: string;
  dateInputValue?: string;
  onDateInputChange?: (ymd: string) => void;
  resetLabel?: string;
  onReset?: () => void;
}) {
  const arrowBtnStyle: React.CSSProperties = {
    width: '22px',
    height: '22px',
    borderRadius: '6px',
    border: '1px solid var(--border-color)',
    background: 'var(--modal-bg)',
    color: 'var(--text-primary)',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
    padding: 0,
    flexShrink: 0,
  };

  return (
    <div
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '0.25rem',
        flexWrap: 'wrap',
      }}
    >
      {prefix && (
        <span style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
          {prefix}
        </span>
      )}
      <div
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '0.2rem',
          padding: '0.14rem 0.22rem',
          borderRadius: '8px',
          border: '1px solid var(--border-color)',
          background: 'var(--card-bg)',
        }}
      >
        <button type="button" onClick={onPrev} title={prevTitle} style={arrowBtnStyle}>
          <AppIcon name="chevron-left" size={12} />
        </button>

        {dateInputValue && onDateInputChange ? (
          <label
            title="ចុចដើម្បីជ្រើសរើសថ្ងៃ"
            style={{
              position: 'relative',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.22rem',
              padding: '0 0.28rem',
              fontSize: '0.73rem',
              fontWeight: 800,
              color: 'var(--primary-color, #2563eb)',
              cursor: 'pointer',
              whiteSpace: 'nowrap',
            }}
          >
            <AppIcon name="calendar" size={11} />
            <span>{label}</span>
            <input
              type="date"
              value={dateInputValue}
              onChange={(e) => {
                if (e.target.value) onDateInputChange(e.target.value);
              }}
              style={{
                position: 'absolute',
                inset: 0,
                opacity: 0,
                width: '100%',
                height: '100%',
                cursor: 'pointer',
              }}
            />
          </label>
        ) : (
          <span
            style={{
              padding: '0 0.3rem',
              fontSize: '0.73rem',
              fontWeight: 800,
              color: 'var(--primary-color, #2563eb)',
              whiteSpace: 'nowrap',
            }}
          >
            {label}
          </span>
        )}

        <button type="button" onClick={onNext} title={nextTitle} style={arrowBtnStyle}>
          <AppIcon name="chevron-right" size={12} />
        </button>
      </div>

      {resetLabel && onReset && (
        <button
          type="button"
          onClick={onReset}
          style={{
            padding: '0.16rem 0.42rem',
            borderRadius: '6px',
            border: 'none',
            background: 'rgba(37, 99, 235, 0.12)',
            color: '#2563eb',
            fontSize: '0.68rem',
            fontWeight: 800,
            cursor: 'pointer',
            whiteSpace: 'nowrap',
          }}
        >
          {resetLabel}
        </button>
      )}
    </div>
  );
}

function formatCompactRiels(val: number): string {
  if (val >= 1_000_000) return `${(val / 1_000_000).toFixed(1)}M`;
  if (val >= 1_000) return `${Math.round(val / 1_000)}k`;
  return String(val);
}

export default function AdminOverviewView({
  students,
  teachers,
  enrichedClasses,
  teacherReports,
  payments,
  upcomingDays = 3,
  attendanceDate,
  onAttendanceDateChange,
  scoreMonth,
  onScoreMonthChange,
  trackingMonth,
  hiddenTeacherIds = [],
  onChangeHiddenTeacherIds,
}: {
  students: any[];
  teachers: any[];
  enrichedClasses: EnrichedClassSummary[];
  teacherReports: TeacherReportRow[];
  payments: any[];
  upcomingDays?: number;
  attendanceDate?: string;
  onAttendanceDateChange?: (ymd: string) => void;
  scoreMonth: string;
  onScoreMonthChange: (ym: string) => void;
  trackingMonth?: string;
  hiddenTeacherIds?: string[];
  onChangeHiddenTeacherIds?: (next: string[]) => void;
}) {
  const router = useRouter();
  const [teacherViewMode, setTeacherViewMode] = useState<'table' | 'cards'>('table');
  const [chartGroupMode, setChartGroupMode] = useState<'shift' | 'level'>('shift');
  const [topicPrintRequests, setTopicPrintRequests] = useState<TopicPrintRequest[]>([]);
  const [allTrackers, setAllTrackers] = useState<ClassStudentTaskTracker[]>([]);
  const [homeworkPeriodFilter, setHomeworkPeriodFilter] = useState<'this_week' | 'this_month' | 'all'>('this_month');
  const [homeworkKindFilter, setHomeworkKindFilter] = useState<'all' | 'homework' | 'task'>('all');
  const [homeworkModalState, setHomeworkModalState] = useState<{
    open: boolean;
    classId?: string | null;
    trackerId?: string | null;
    viewAll?: boolean;
    createNew?: boolean;
  }>({ open: false });
  const [adminActorName, setAdminActorName] = useState('Admin');
  const [activeClassPicker, setActiveClassPicker] = useState<ActiveClassPickerState | null>(null);
  const [classPickerStyle, setClassPickerStyle] = useState<React.CSSProperties>({});
  const [classPickerMaxHeight, setClassPickerMaxHeight] = useState<number>(300);
  const classPickerMenuRef = useRef<HTMLDivElement | null>(null);

  const closeClassPicker = useCallback(() => setActiveClassPicker(null), []);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const name = localStorage.getItem('userName');
      if (name) setAdminActorName(name);
    }
    const unsub = topicPrintRequestService.subscribeAll((list) => {
      setTopicPrintRequests(filterTopicPrintRequests(list, { status: 'all' }));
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
    return () => {
      unsub();
      unsubTrackers();
    };
  }, []);

  const today = useMemo(() => new Date(), []);
  const todayYmd = useMemo(() => getLocalDateYmd(today), [today]);
  const activeAttendanceDate = attendanceDate || todayYmd;
  const activeTrackingMonth = trackingMonth || getCurrentYearMonth(today);
  const isAttendanceToday = activeAttendanceDate === todayYmd;
  const attendanceDateShortKh = useMemo(
    () => formatShortDateKh(activeAttendanceDate),
    [activeAttendanceDate]
  );
  const todayFullKh = useMemo(() => formatKhmerFullDate(today), [today]);
  const scoreMonthKh = useMemo(() => formatYearMonthKh(scoreMonth), [scoreMonth]);
  const shortScoreMonthKh = useMemo(() => formatShortMonthKh(scoreMonth), [scoreMonth]);

  const computeClassPickerPosition = useCallback((anchorEl: HTMLElement) => {
    if (typeof window === 'undefined') return;
    const rect = anchorEl.getBoundingClientRect();
    const vv = window.visualViewport;
    const vw = vv ? vv.width : window.innerWidth;
    const vh = vv ? vv.height : window.innerHeight;
    const vvTop = vv ? vv.offsetTop : 0;

    const menuWidth = Math.min(Math.max(rect.width, 290), Math.max(220, vw - 16));
    const desiredLeft = rect.left + rect.width / 2 - menuWidth / 2;
    const maxLeft = Math.max(8, vw - menuWidth - 8);
    const left = Math.min(Math.max(8, desiredLeft), maxLeft);

    const spaceBelow = Math.max(0, vvTop + vh - rect.bottom - 12);
    const spaceAbove = Math.max(0, rect.top - vvTop - 12);
    const openUpward = spaceBelow < 210 && spaceAbove > spaceBelow;
    const available = openUpward ? spaceAbove : spaceBelow;

    setClassPickerMaxHeight(Math.max(150, Math.min(340, available)));
    setClassPickerStyle({
      position: 'fixed',
      left: `${left}px`,
      width: `${menuWidth}px`,
      maxWidth: 'calc(100vw - 16px)',
      ...(openUpward
        ? { bottom: `${window.innerHeight - rect.top + 6}px`, top: 'auto' }
        : { top: `${rect.bottom + 6}px`, bottom: 'auto' }),
      zIndex: 999990,
    });
  }, []);

  useEffect(() => {
    if (!activeClassPicker) return;
    computeClassPickerPosition(activeClassPicker.anchorEl);

    const handleOutside = (event: MouseEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (
        !activeClassPicker.anchorEl.contains(target) &&
        (!classPickerMenuRef.current || !classPickerMenuRef.current.contains(target))
      ) {
        setActiveClassPicker(null);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setActiveClassPicker(null);
    };
    const handleReposition = (event: Event) => {
      const target = event.target;
      if (target instanceof Node && classPickerMenuRef.current?.contains(target)) {
        return;
      }
      if (!document.body.contains(activeClassPicker.anchorEl)) {
        setActiveClassPicker(null);
        return;
      }
      computeClassPickerPosition(activeClassPicker.anchorEl);
    };

    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);
    window.visualViewport?.addEventListener('resize', handleReposition);
    window.visualViewport?.addEventListener('scroll', handleReposition);

    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
      window.visualViewport?.removeEventListener('resize', handleReposition);
      window.visualViewport?.removeEventListener('scroll', handleReposition);
    };
  }, [activeClassPicker, computeClassPickerPosition]);

  const getClassDestinationHref = useCallback(
    (mode: ReportDrilldownMode, classId: string) => {
      const encodedClassId = encodeURIComponent(classId);
      if (mode === 'classes') {
        return `/dashboard/classes?classId=${encodedClassId}&tab=students`;
      }
      if (mode === 'attendance') {
        return `/dashboard/attendance?classId=${encodedClassId}&date=${encodeURIComponent(activeAttendanceDate)}`;
      }
      if (mode === 'scores') {
        return `/dashboard/scores?classId=${encodedClassId}&month=${encodeURIComponent(scoreMonth)}`;
      }
      return `/dashboard/classes?classId=${encodedClassId}&tab=records`;
    },
    [activeAttendanceDate, scoreMonth]
  );

  const navigateToClassDestination = useCallback(
    (mode: ReportDrilldownMode, classId: string) => {
      setActiveClassPicker(null);
      router.push(getClassDestinationHref(mode, classId));
    },
    [router, getClassDestinationHref]
  );

  const getTeacherAttendanceListHref = useCallback(
    (tr: TeacherReportRow) => {
      const teacherName = String(tr.teacher?.fullName || '').trim();
      return `/dashboard/attendance?teacherName=${encodeURIComponent(teacherName)}&date=${encodeURIComponent(activeAttendanceDate)}`;
    },
    [activeAttendanceDate]
  );

  const navigateToTeacherTrackingProfile = useCallback(
    (tr: TeacherReportRow) => {
      setActiveClassPicker(null);
      const tid = String(tr.teacher?.id || '').trim();
      if (!tid) {
        router.push('/dashboard/teacher-tracking');
        return;
      }
      router.push(
        `/dashboard/teacher-tracking?teacherId=${encodeURIComponent(tid)}&month=${encodeURIComponent(activeTrackingMonth)}&mode=single`
      );
    },
    [router, activeTrackingMonth]
  );

  const handleReportCellClick = useCallback(
    (
      mode: ReportDrilldownMode,
      tr: TeacherReportRow,
      e: React.MouseEvent<HTMLElement>
    ) => {
      e.stopPropagation();
      if (tr.classes.length === 0) return;
      if (tr.classes.length === 1) {
        navigateToClassDestination(mode, String(tr.classes[0].cls.id));
        return;
      }
      const anchorEl = e.currentTarget;
      setActiveClassPicker((prev) => {
        if (
          prev &&
          prev.mode === mode &&
          prev.teacherReport.teacher.id === tr.teacher.id
        ) {
          return null;
        }
        return { mode, teacherReport: tr, anchorEl };
      });
    },
    [navigateToClassDestination]
  );

  // 1. School-wide Student Counts
  const studentMetrics = useMemo(() => {
    let active = 0;
    let girls = 0;
    let boys = 0;
    let suspended = 0;
    let dropped = 0;
    let newThisMonth = 0;

    const curY = today.getFullYear();
    const curM = today.getMonth();

    students.forEach((s) => {
      if (isStudentDropped(s.status)) {
        dropped += 1;
      } else if (isStudentSuspended(s.status)) {
        suspended += 1;
      } else {
        active += 1;
        if (isFemaleGender(s.gender)) girls += 1;
        else boys += 1;
      }

      const enrollDt = parseLocalDate(s.enrollDate);
      if (enrollDt && enrollDt.getFullYear() === curY && enrollDt.getMonth() === curM) {
        newThisMonth += 1;
      }
    });

    return { active, girls, boys, suspended, dropped, newThisMonth, totalAll: students.length };
  }, [students, today]);

  // 2. Financial & Billing Analytics
  const finance = useMemo(
    () =>
      computeSchoolFinancialAnalytics({
        students,
        payments,
        classes: enrichedClasses.map((ec) => ec.cls),
        upcomingDays,
        today,
      }),
    [students, payments, enrichedClasses, upcomingDays, today]
  );

  // 3. School-wide Attendance & Score Totals
  const schoolClassStats = useMemo(() => {
    let attClassesTaken = 0;
    let totalAbsentToday = 0;
    let totalPermissionToday = 0;
    let totalPresentToday = 0;
    let scoreClassesComplete = 0;

    enrichedClasses.forEach((ec) => {
      if (ec.attendanceToday.isTaken) attClassesTaken += 1;
      totalAbsentToday += ec.attendanceToday.absentCount;
      totalPermissionToday += ec.attendanceToday.permissionCount;
      totalPresentToday += ec.attendanceToday.presentCount;
      if (ec.scoreStatus.state === 'complete') scoreClassesComplete += 1;
    });

    const activeTeachersCount = teachers.filter((t) => t.status !== 'ឈប់បង្រៀន').length;

    return {
      totalClasses: enrichedClasses.length,
      activeTeachersCount,
      attClassesTaken,
      totalAbsentToday,
      totalPermissionToday,
      totalPresentToday,
      scoreClassesComplete,
    };
  }, [enrichedClasses, teachers]);

  const allClassesList = useMemo(
    () => enrichedClasses.map((ec) => ec.cls).filter(Boolean),
    [enrichedClasses]
  );

  const homeworkOverview = useMemo(
    () =>
      buildClassHomeworkOverview({
        trackers: allTrackers,
        classes: allClassesList,
        allStudents: students,
        periodFilter: homeworkPeriodFilter,
        kindFilter: homeworkKindFilter,
      }),
    [allTrackers, allClassesList, students, homeworkPeriodFilter, homeworkKindFilter]
  );

  // 4. Teacher Visibility Dropdown & Filtered Teacher Reports
  const eligibleTeacherReports = useMemo(
    () => teacherReports.filter((tr) => tr.teacher.status !== 'ឈប់បង្រៀន'),
    [teacherReports]
  );

  const hiddenTeacherSet = useMemo(() => new Set(hiddenTeacherIds), [hiddenTeacherIds]);

  const teacherVisibilityOptions = useMemo(
    () =>
      eligibleTeacherReports.map((tr) => ({
        value: tr.teacher.id,
        label: tr.teacher.subject
          ? `${tr.teacher.fullName} (${tr.teacher.subject})`
          : tr.teacher.fullName,
      })),
    [eligibleTeacherReports]
  );

  const selectedVisibleTeacherIds = useMemo(
    () =>
      eligibleTeacherReports
        .filter((tr) => !hiddenTeacherSet.has(tr.teacher.id))
        .map((tr) => tr.teacher.id),
    [eligibleTeacherReports, hiddenTeacherSet]
  );

  const handleVisibleTeachersChange = (nextSelectedIds: string[]) => {
    if (!onChangeHiddenTeacherIds) return;
    const nextSelectedSet = new Set(nextSelectedIds);
    const eligibleIdSet = new Set(eligibleTeacherReports.map((tr) => tr.teacher.id));
    const preservedOtherHidden = hiddenTeacherIds.filter((id) => !eligibleIdSet.has(id));
    const newlyHiddenEligible = eligibleTeacherReports
      .filter((tr) => !nextSelectedSet.has(tr.teacher.id))
      .map((tr) => tr.teacher.id);
    onChangeHiddenTeacherIds([...preservedOtherHidden, ...newlyHiddenEligible]);
  };

  const hiddenEligibleCount = eligibleTeacherReports.length - selectedVisibleTeacherIds.length;
  const teacherDropdownTriggerLabel =
    hiddenEligibleCount === 0
      ? `បង្ហាញគ្រូ៖ ទាំងអស់ (${eligibleTeacherReports.length})`
      : `បង្ហាញគ្រូ៖ ${selectedVisibleTeacherIds.length}/${eligibleTeacherReports.length} នាក់`;

  const [teacherReportSortRules, setTeacherReportSortRules] = useState<SortRule[]>([]);
  const [teacherReportColFilters, setTeacherReportColFilters] = useState<ColumnFiltersMap>({});

  const teacherReportColExtractors = useMemo(
    (): Record<string, (tr: TeacherReportRow) => unknown> => ({
      teacher: (tr) => tr.teacher.fullName || '',
      classes: (tr) => `${tr.classCount} ថ្នាក់`,
      attendance: (tr) =>
        tr.classCount === 0
          ? 'គ្មានថ្នាក់'
          : tr.attendanceClassesTaken >= tr.classCount
            ? 'ស្រង់រួច'
            : tr.attendanceClassesTaken > 0
              ? 'ស្រង់ខ្លះ'
              : 'មិនទាន់ស្រង់',
      scores: (tr) =>
        tr.classCount === 0
          ? 'គ្មានថ្នាក់'
          : tr.scoreClassesComplete >= tr.classCount
            ? 'រួចរាល់'
            : tr.scoreClassesComplete > 0 || tr.scoreClassesPartial > 0
              ? 'បានខ្លះ'
              : 'មិនទាន់បញ្ចូល',
      bookPct: (tr) => `${Math.round(tr.avgBookProgressPct || 0)}%`,
      trackingPct: (tr) => `${Math.round(tr.trackingSummary?.completionPct ?? 0)}%`,
    }),
    []
  );

  const baseTeacherReports = useMemo(() => {
    return eligibleTeacherReports.filter((tr) => !hiddenTeacherSet.has(tr.teacher.id));
  }, [eligibleTeacherReports, hiddenTeacherSet]);

  const filteredTeacherReports = useMemo(() => {
    const colFiltered = applyColumnFilters(
      baseTeacherReports,
      teacherReportColFilters,
      teacherReportColExtractors
    );
    return sortRowsByRules(colFiltered, teacherReportSortRules, (tr, field) => {
      switch (field) {
        case 'teacher':
          return tr.teacher.fullName || '';
        case 'classes':
          return tr.activeStudentsCount || 0;
        case 'attendance':
          return tr.classCount > 0 ? tr.attendanceClassesTaken / tr.classCount : -1;
        case 'scores':
          return tr.classCount > 0 ? tr.scoreClassesComplete / tr.classCount : -1;
        case 'bookPct':
          return tr.avgBookProgressPct || 0;
        case 'trackingPct':
          return tr.trackingSummary?.completionPct ?? 0;
        default:
          return tr.teacher.fullName || '';
      }
    });
  }, [
    baseTeacherReports,
    teacherReportColFilters,
    teacherReportColExtractors,
    teacherReportSortRules,
  ]);

  // 5. Payment Status Donut Data
  const paymentDonutData = useMemo(
    () =>
      [
        { name: 'បង់រួច', value: finance.paidUpCount, color: '#10b981' },
        { name: `ជិតដល់ថ្ងៃ (≤${upcomingDays}ថ្ងៃ)`, value: finance.upcomingCount, color: '#3b82f6' },
        { name: 'ដល់ថ្ងៃបង់', value: finance.dueTodayCount, color: '#f59e0b' },
        { name: 'ហួសថ្ងៃបង់', value: finance.overdueCount, color: '#ef4444' },
      ].filter((d) => d.value > 0),
    [finance, upcomingDays]
  );

  // 6. Active Students by Shift or Level Chart Data
  const studentBreakdownChart = useMemo(() => {
    const counts = new Map<string, number>();
    students.forEach((s) => {
      if (!isStudentActive(s.status)) return;
      const rawKey =
        chartGroupMode === 'shift'
          ? String(s.shift || '').trim() || 'មិនកំណត់វេន'
          : String(s.level || '').trim() || 'មិនកំណត់កម្រិត';
      counts.set(rawKey, (counts.get(rawKey) || 0) + 1);
    });
    return Array.from(counts.entries())
      .map(([name, ចំនួនសិស្ស]) => ({ name, ចំនួនសិស្ស }))
      .sort((a, b) => b.ចំនួនសិស្ស - a.ចំនួនសិស្ស)
      .slice(0, 10);
  }, [students, chartGroupMode]);

  // 7. Classes needing roster cleanup
  const classesNeedingCleanup = useMemo(
    () =>
      enrichedClasses
        .map((ec) => ec.rosterAlert)
        .filter(
          (ra) =>
            ra.deletedFromMainCount > 0 || ra.droppedOutCount > 0 || ra.multiClassCount > 0
        )
        .sort(
          (a, b) =>
            b.deletedFromMainCount * 3 +
            b.droppedOutCount * 2 +
            b.multiClassCount -
            (a.deletedFromMainCount * 3 + a.droppedOutCount * 2 + a.multiClassCount)
        ),
    [enrichedClasses]
  );

  const emptyTeachersNotice = (
    <>
      <div>
        {hiddenEligibleCount > 0
          ? 'គ្រូបង្រៀនត្រូវបានលាក់ទាំងអស់។ ចុចប៊ូតុងខាងក្រោមដើម្បីបង្ហាញវិញ។'
          : 'មិនមានឈ្មោះគ្រូបង្រៀនទេ'}
      </div>
      {hiddenEligibleCount > 0 && onChangeHiddenTeacherIds && (
        <button
          type="button"
          onClick={() => onChangeHiddenTeacherIds([])}
          style={{
            marginTop: '0.65rem',
            padding: '0.4rem 0.9rem',
            borderRadius: '8px',
            border: 'none',
            background: 'var(--primary-color, #2563eb)',
            color: '#ffffff',
            fontWeight: 700,
            fontSize: '0.78rem',
            cursor: 'pointer',
          }}
        >
          បង្ហាញគ្រូទាំងអស់វិញ
        </button>
      )}
    </>
  );

  return (
    <div className="dashboard-stack">
      {/* Executive Header Banner */}
      <div
        className="glass-panel"
        style={{
          padding: '1.15rem 1.3rem',
          borderRadius: '18px',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.9rem',
          background:
            'linear-gradient(135deg, color-mix(in srgb, var(--primary-color, #2563eb) 10%, var(--card-bg)) 0%, var(--card-bg) 100%)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
          <div
            style={{
              width: '44px',
              height: '44px',
              borderRadius: '12px',
              background: 'color-mix(in srgb, var(--primary-color, #2563eb) 15%, transparent)',
              color: 'var(--primary-color, #2563eb)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <AppIcon name="building" size={22} />
          </div>
          <div>
            <h1 style={{ margin: 0, fontSize: '1.22rem', fontWeight: 800, color: 'var(--text-primary)' }}>
              ទិដ្ឋភាពរួមសាលា
            </h1>
            <div
              style={{
                marginTop: '0.22rem',
                display: 'flex',
                alignItems: 'center',
                gap: '0.35rem',
                fontSize: '0.79rem',
                color: 'var(--text-secondary)',
              }}
            >
              <AppIcon name="calendar" size={14} style={{ color: 'var(--primary-color, #2563eb)' }} />
              <span>{todayFullKh}</span>
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.5rem' }}>
          <KhmerMonthPicker value={scoreMonth} onChange={onScoreMonthChange} label="ខែពិន្ទុ៖" />

          <Link
            href="/dashboard/teacher-tracking"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem',
              padding: '0.46rem 0.85rem',
              borderRadius: '10px',
              background: '#0d9488',
              color: '#ffffff',
              fontWeight: 700,
              fontSize: '0.79rem',
              textDecoration: 'none',
              boxShadow: '0 4px 10px rgba(13, 148, 136, 0.22)',
            }}
          >
            <AppIcon name="user-check" size={15} />
            <span>តាមដានការងារគ្រូ</span>
          </Link>

          <Link
            href="/dashboard/teacher-guide"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem',
              padding: '0.46rem 0.82rem',
              borderRadius: '10px',
              border: '1px solid rgba(15, 118, 110, 0.35)',
              background: 'rgba(15, 118, 110, 0.08)',
              color: '#0f766e',
              fontWeight: 700,
              fontSize: '0.79rem',
              textDecoration: 'none',
              whiteSpace: 'nowrap',
            }}
          >
            <AppIcon name="book-open" size={15} />
            <span>មគ្គុទ្ទេសក៍គ្រូ (A4)</span>
          </Link>
        </div>
      </div>

      {/* Admin Topic Print Notification Queue */}
      {topicPrintRequests.some((r) => r.status === 'pending' || r.monthKey === scoreMonth) && (
        <TopicPrintQueuePanel
          requests={topicPrintRequests}
          actorName={adminActorName}
          title="សំណើ Print Topic ពីគ្រូបង្រៀន"
          showTrackingPageLink={true}
        />
      )}

      {/* 1. Five School KPIs — Featured Span + 2x2 Grid on Mobile, 5 Columns on Desktop */}
      <DashboardSection
        title="ស្ថិតិសង្ខេបទូទាំងសាលា"
        subtitle="សិស្សកំពុងសិក្សា • ចំណូល • ដល់ថ្ងៃបង់ • វត្តមាន • គ្រូ និងថ្នាក់សកម្ម"
        icon="activity"
        accentColor="#0284c7"
        badge={`ខែ ${shortScoreMonthKh}`}
      >
      <div className="dashboard-admin-kpi-grid">
        {/* KPI 1: Total Students Across School (spans 2 cols on mobile for symmetrical 1 + 2x2 layout) */}
        <Link
          href="/dashboard/students"
          className="glass-panel glass-panel-hoverable dashboard-kpi-card dashboard-kpi-span-mobile"
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.4rem' }}>
            <span style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', fontWeight: 700 }}>
              សិស្សកំពុងសិក្សាទូទាំងសាលា
            </span>
            <div
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '9px',
                background: 'rgba(14, 165, 233, 0.14)',
                color: '#0284c7',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <AppIcon name="users" size={16} />
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.5rem', flexWrap: 'wrap' }}>
            <span className="dashboard-kpi-value" style={{ color: 'var(--text-primary)' }}>
              {studentMetrics.active}{' '}
              <span style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                នាក់
              </span>
            </span>
            <span
              style={{
                fontSize: '0.73rem',
                fontWeight: 800,
                padding: '0.12rem 0.5rem',
                borderRadius: '999px',
                background: 'rgba(16, 185, 129, 0.14)',
                color: '#059669',
              }}
            >
              +{studentMetrics.newThisMonth} ចូលថ្មីខែនេះ
            </span>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem', fontSize: '0.71rem', fontWeight: 700 }}>
            <span style={{ color: '#ec4899' }}>ស្រី {studentMetrics.girls}</span>
            <span style={{ color: 'var(--text-secondary)' }}>•</span>
            <span style={{ color: '#3b82f6' }}>ប្រុស {studentMetrics.boys}</span>
            <span style={{ color: 'var(--text-secondary)' }}>•</span>
            <span style={{ color: '#f59e0b' }}>ព្យួរ {studentMetrics.suspended}</span>
            <span style={{ color: 'var(--text-secondary)' }}>•</span>
            <span style={{ color: '#ef4444' }}>ឈប់រៀន {studentMetrics.dropped}</span>
          </div>
        </Link>

        {/* KPI 2: Revenue This Month */}
        <Link
          href="/dashboard/payments"
          className="glass-panel glass-panel-hoverable dashboard-kpi-card"
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.4rem' }}>
            <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', fontWeight: 700 }}>
              ចំណូលខែនេះ
            </span>
            <div
              style={{
                width: '30px',
                height: '30px',
                borderRadius: '8px',
                background: 'rgba(22, 163, 74, 0.14)',
                color: '#16a34a',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <AppIcon name="wallet" size={15} />
            </div>
          </div>

          <div
            className="dashboard-kpi-value"
            style={{ color: '#16a34a', fontSize: '1.18rem' }}
          >
            {formatRiels(finance.thisMonthRevenueRiels)}
          </div>

          <div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
            បានបង់ <strong>{finance.thisMonthReceiptCount}</strong> វិក្កយបត្រ
          </div>
        </Link>

        {/* KPI 3: Due & Overdue Students */}
        <Link
          href="/dashboard/payments"
          className="glass-panel glass-panel-hoverable dashboard-kpi-card"
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.4rem' }}>
            <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', fontWeight: 700 }}>
              ដល់ថ្ងៃ & ហួសថ្ងៃ
            </span>
            <div
              style={{
                width: '30px',
                height: '30px',
                borderRadius: '8px',
                background: 'rgba(239, 68, 68, 0.14)',
                color: '#dc2626',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <AppIcon name="alert-triangle" size={15} />
            </div>
          </div>

          <div className="dashboard-kpi-value" style={{ color: '#dc2626' }}>
            {finance.dueAndOverdueCount}{' '}
            <span style={{ fontSize: '0.78rem', fontWeight: 700 }}>នាក់</span>
          </div>

          <div
            style={{
              fontSize: '0.69rem',
              color: '#dc2626',
              fontWeight: 700,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {formatRiels(finance.totalDueAndOverdueRiels)}
          </div>
        </Link>

        {/* KPI 4: School Attendance Today */}
        <Link
          href="/dashboard/attendance"
          className="glass-panel glass-panel-hoverable dashboard-kpi-card"
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.4rem' }}>
            <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', fontWeight: 700 }}>
              {isAttendanceToday ? 'វត្តមានថ្ងៃនេះ' : `វត្តមាន (${attendanceDateShortKh})`}
            </span>
            <div
              style={{
                width: '30px',
                height: '30px',
                borderRadius: '8px',
                background: 'rgba(16, 185, 129, 0.14)',
                color: '#059669',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <AppIcon name="clipboard-check" size={15} />
            </div>
          </div>

          <div className="dashboard-kpi-value" style={{ color: 'var(--text-primary)' }}>
            {schoolClassStats.attClassesTaken}/{schoolClassStats.totalClasses}{' '}
            <span style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
              ថ្នាក់
            </span>
          </div>

          <div style={{ fontSize: '0.7rem', fontWeight: 700, display: 'flex', gap: '0.3rem', flexWrap: 'wrap' }}>
            <span style={{ color: '#ef4444' }}>អវត្តមាន {schoolClassStats.totalAbsentToday}</span>
            <span style={{ color: 'var(--text-secondary)' }}>•</span>
            <span style={{ color: '#f59e0b' }}>ច្បាប់ {schoolClassStats.totalPermissionToday}</span>
          </div>
        </Link>

        {/* KPI 5: Active Teachers & Classes */}
        <Link
          href="/dashboard/scores"
          className="glass-panel glass-panel-hoverable dashboard-kpi-card"
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.4rem' }}>
            <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', fontWeight: 700 }}>
              គ្រូ & ថ្នាក់សកម្ម
            </span>
            <div
              style={{
                width: '30px',
                height: '30px',
                borderRadius: '8px',
                background: 'rgba(139, 92, 246, 0.14)',
                color: '#7c3aed',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <AppIcon name="graduation-cap" size={15} />
            </div>
          </div>

          <div className="dashboard-kpi-value" style={{ color: '#7c3aed', fontSize: '1.22rem' }}>
            {schoolClassStats.activeTeachersCount} គ្រូ • {schoolClassStats.totalClasses} ថ្នាក់
          </div>

          <div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)', fontWeight: 700 }}>
            ពិន្ទុ ({shortScoreMonthKh})៖{' '}
            <strong style={{ color: '#059669' }}>
              {schoolClassStats.scoreClassesComplete}/{schoolClassStats.totalClasses}
            </strong>
          </div>
        </Link>
      </div>
      </DashboardSection>

      {/* 2. Per-Teacher Teaching Report & Drill-down */}
      <DashboardSection
        title="របាយការណ៍បង្រៀនតាមគ្រូម្នាក់ៗ"
        subtitle={`ស្ថានភាពវត្តមាន (${isAttendanceToday ? 'ថ្ងៃនេះ' : attendanceDateShortKh}) • ការបញ្ចូលពិន្ទុ (${scoreMonthKh}) • សៀវភៅបង្រៀន • ថ្ងៃទី ២០ រាប់ខែថ្មី`}
        icon="users"
        accentColor="#4f46e5"
        badge={`${filteredTeacherReports.length} នាក់`}
        noBodyPadding={true}
        actions={
          <>
            {onChangeHiddenTeacherIds && eligibleTeacherReports.length > 0 && (
              <MultiSelectDropdown
                options={teacherVisibilityOptions}
                selectedValues={selectedVisibleTeacherIds}
                onChange={handleVisibleTeachersChange}
                allLabel={`បង្ហាញគ្រូ៖ ទាំងអស់ (${eligibleTeacherReports.length})`}
                title="ជ្រើសរើសគ្រូបង្ហាញ"
                searchable={true}
                searchPlaceholder="ស្វែងរកឈ្មោះគ្រូ..."
                fixedTriggerLabel={teacherDropdownTriggerLabel}
                icon={<AppIcon name="users" size={15} />}
              />
            )}

            <Link
              href={`/dashboard/attendance/report?date=${encodeURIComponent(activeAttendanceDate)}`}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.4rem',
                padding: '0.42rem 0.82rem',
                borderRadius: '9px',
                border: 'none',
                background: 'linear-gradient(135deg, #0d9488, #0284c7)',
                color: '#ffffff',
                fontWeight: 700,
                fontSize: '0.79rem',
                textDecoration: 'none',
                whiteSpace: 'nowrap',
                boxShadow: '0 4px 10px rgba(13, 148, 136, 0.22)',
              }}
              title="បើកទំព័ររបាយការណ៍វត្តមាន និងសិស្សអវត្តមាន (ប្រចាំថ្ងៃ / សប្តាហ៍ / ខែ)"
            >
              <AppIcon name="clipboard-check" size={15} />
              <span>របាយការណ៍វត្តមានសិស្ស</span>
            </Link>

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
                onClick={() => setTeacherViewMode('cards')}
                style={{
                  padding: '0.36rem 0.68rem',
                  border: 'none',
                  background:
                    teacherViewMode === 'cards' ? '#4f46e5' : 'transparent',
                  color: teacherViewMode === 'cards' ? '#ffffff' : 'var(--text-secondary)',
                  fontWeight: 700,
                  fontSize: '0.75rem',
                  cursor: 'pointer',
                }}
              >
                កាតគ្រូ
              </button>
              <button
                type="button"
                onClick={() => setTeacherViewMode('table')}
                style={{
                  padding: '0.36rem 0.68rem',
                  border: 'none',
                  background:
                    teacherViewMode === 'table' ? '#4f46e5' : 'transparent',
                  color: teacherViewMode === 'table' ? '#ffffff' : 'var(--text-secondary)',
                  fontWeight: 700,
                  fontSize: '0.75rem',
                  cursor: 'pointer',
                }}
              >
                តារាង
              </button>
            </div>
          </>
        }
      >

        {teacherViewMode === 'table' ? (
          <div>
            <ActiveColumnFiltersBar
              filters={teacherReportColFilters}
              labels={{
                teacher: 'គ្រូបង្រៀន',
                classes: 'ថ្នាក់ & សិស្ស',
                attendance: 'វត្តមាន',
                scores: 'ការបញ្ចូលពិន្ទុ',
                bookPct: 'សៀវភៅមធ្យម',
                trackingPct: 'ការងារគ្រូខែនេះ',
              }}
              onRemoveKey={(key) =>
                setTeacherReportColFilters((prev) => setColumnFilterValues(prev, key, []))
              }
              onClearAll={() => setTeacherReportColFilters({})}
            />
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem', minWidth: '840px' }}>
                <thead>
                  <tr
                    style={{
                      background: 'var(--main-bg)',
                      borderBottom: '2px solid var(--border-color)',
                      color: 'var(--text-secondary)',
                    }}
                  >
                    <th style={{ padding: '0.68rem 0.75rem', textAlign: 'left' }}>
                      <ColumnHeaderControl
                        label="គ្រូបង្រៀន"
                        sortField="teacher"
                        sortRules={teacherReportSortRules}
                        onSortRulesChange={setTeacherReportSortRules}
                        filterOptions={extractCascadingColumnOptions(baseTeacherReports, teacherReportColFilters, 'teacher', teacherReportColExtractors)}
                        selectedValues={teacherReportColFilters.teacher || []}
                        onFilterChange={(vals) => setTeacherReportColFilters((prev) => setColumnFilterValues(prev, 'teacher', vals))}
                      />
                    </th>
                    <th style={{ padding: '0.68rem 0.55rem', textAlign: 'center' }}>
                      <ColumnHeaderControl
                        label="ថ្នាក់ & សិស្ស"
                        align="center"
                        sortField="classes"
                        sortRules={teacherReportSortRules}
                        onSortRulesChange={setTeacherReportSortRules}
                        sortType="number"
                        filterOptions={extractCascadingColumnOptions(baseTeacherReports, teacherReportColFilters, 'classes', teacherReportColExtractors)}
                        selectedValues={teacherReportColFilters.classes || []}
                        onFilterChange={(vals) => setTeacherReportColFilters((prev) => setColumnFilterValues(prev, 'classes', vals))}
                      />
                    </th>
                    <th style={{ padding: '0.58rem 0.55rem', textAlign: 'center' }}>
                      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.28rem' }}>
                        <ColumnHeaderControl
                          label={isAttendanceToday ? 'វត្តមានថ្ងៃនេះ' : 'វត្តមាន'}
                          align="center"
                          sortField="attendance"
                          sortRules={teacherReportSortRules}
                          onSortRulesChange={setTeacherReportSortRules}
                          sortType="number"
                          filterOptions={extractCascadingColumnOptions(baseTeacherReports, teacherReportColFilters, 'attendance', teacherReportColExtractors)}
                          selectedValues={teacherReportColFilters.attendance || []}
                          onFilterChange={(vals) => setTeacherReportColFilters((prev) => setColumnFilterValues(prev, 'attendance', vals))}
                        />
                        <CompactPeriodStepper
                          label={attendanceDateShortKh}
                          dateInputValue={activeAttendanceDate}
                          onDateInputChange={(ymd) => onAttendanceDateChange?.(ymd)}
                          onPrev={() =>
                            onAttendanceDateChange?.(shiftYmdDays(activeAttendanceDate, -1))
                          }
                          onNext={() =>
                            onAttendanceDateChange?.(shiftYmdDays(activeAttendanceDate, 1))
                          }
                          prevTitle="ថ្ងៃមុន"
                          nextTitle="ថ្ងៃបន្ទាប់"
                          resetLabel={!isAttendanceToday ? 'ថ្ងៃនេះ' : undefined}
                          onReset={() => onAttendanceDateChange?.(todayYmd)}
                        />
                      </div>
                    </th>
                    <th style={{ padding: '0.58rem 0.55rem', textAlign: 'center' }}>
                      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.28rem' }}>
                        <ColumnHeaderControl
                          label="ការបញ្ចូលពិន្ទុ"
                          align="center"
                          sortField="scores"
                          sortRules={teacherReportSortRules}
                          onSortRulesChange={setTeacherReportSortRules}
                          sortType="number"
                          filterOptions={extractCascadingColumnOptions(baseTeacherReports, teacherReportColFilters, 'scores', teacherReportColExtractors)}
                          selectedValues={teacherReportColFilters.scores || []}
                          onFilterChange={(vals) => setTeacherReportColFilters((prev) => setColumnFilterValues(prev, 'scores', vals))}
                        />
                        <CompactPeriodStepper
                          label={scoreMonthKh}
                          onPrev={() => onScoreMonthChange(shiftYearMonth(scoreMonth, -1))}
                          onNext={() => onScoreMonthChange(shiftYearMonth(scoreMonth, 1))}
                          prevTitle="ខែមុន"
                          nextTitle="ខែបន្ទាប់"
                        />
                      </div>
                    </th>
                    <th style={{ padding: '0.68rem 0.55rem', textAlign: 'center' }}>
                      <ColumnHeaderControl
                        label="សៀវភៅមធ្យម"
                        align="center"
                        sortField="bookPct"
                        sortRules={teacherReportSortRules}
                        onSortRulesChange={setTeacherReportSortRules}
                        sortType="number"
                        filterOptions={extractCascadingColumnOptions(baseTeacherReports, teacherReportColFilters, 'bookPct', teacherReportColExtractors)}
                        selectedValues={teacherReportColFilters.bookPct || []}
                        onFilterChange={(vals) => setTeacherReportColFilters((prev) => setColumnFilterValues(prev, 'bookPct', vals))}
                      />
                    </th>
                    <th style={{ padding: '0.68rem 0.75rem', textAlign: 'center' }}>
                      <ColumnHeaderControl
                        label="ការងារគ្រូខែនេះ"
                        align="center"
                        sortField="trackingPct"
                        sortRules={teacherReportSortRules}
                        onSortRulesChange={setTeacherReportSortRules}
                        sortType="number"
                        filterOptions={extractCascadingColumnOptions(baseTeacherReports, teacherReportColFilters, 'trackingPct', teacherReportColExtractors)}
                        selectedValues={teacherReportColFilters.trackingPct || []}
                        onFilterChange={(vals) => setTeacherReportColFilters((prev) => setColumnFilterValues(prev, 'trackingPct', vals))}
                        preferAlignRight
                      />
                    </th>
                  </tr>
                </thead>
              <tbody>
                {filteredTeacherReports.length === 0 ? (
                  <tr>
                    <td colSpan={6} style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
                      {emptyTeachersNotice}
                    </td>
                  </tr>
                ) : (
                  filteredTeacherReports.map((tr) => {
                    const allAttDone =
                      tr.classCount > 0 && tr.attendanceClassesTaken >= tr.classCount;
                    const allScoreDone =
                      tr.classCount > 0 && tr.scoreClassesComplete >= tr.classCount;
                    const someScoreDone =
                      tr.scoreClassesComplete > 0 || tr.scoreClassesPartial > 0;
                    const trackPct = tr.trackingSummary?.completionPct ?? 0;

                    return (
                      <tr key={tr.teacher.id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                        <td style={{ padding: '0.68rem 0.75rem' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                            <TeacherAvatar teacher={tr.teacher} size={40} />
                            <div>
                              <div
                                style={{
                                  fontWeight: 800,
                                  fontSize: '1.02rem',
                                  lineHeight: 1.3,
                                  color: 'var(--text-primary)',
                                }}
                              >
                                {tr.teacher.fullName}
                              </div>
                              <div style={{ fontSize: '0.73rem', color: 'var(--text-secondary)' }}>
                                {tr.teacher.subject || tr.teacher.teacherId || 'គ្រូបង្រៀន'}
                              </div>
                            </div>
                          </div>
                        </td>

                        <td style={{ padding: '0.52rem 0.45rem', textAlign: 'center' }}>
                          {tr.classCount === 0 ? (
                            <div>
                              <div style={{ fontWeight: 800, color: 'var(--text-secondary)' }}>
                                0 ថ្នាក់ • 0 សិស្ស
                              </div>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={(e) => handleReportCellClick('classes', tr, e)}
                              className={`admin-report-cell-btn${
                                activeClassPicker?.mode === 'classes' &&
                                activeClassPicker.teacherReport.teacher.id === tr.teacher.id
                                  ? ' is-open'
                                  : ''
                              }`}
                              title={
                                tr.classes.length > 1
                                  ? `ជ្រើសរើសថ្នាក់របស់គ្រូ ${tr.teacher.fullName}`
                                  : `បើកថ្នាក់ ${tr.classes[0]?.cls?.className || ''}`
                              }
                            >
                              <div
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '0.28rem',
                                  fontWeight: 800,
                                  color: 'var(--text-primary)',
                                }}
                              >
                                <span>
                                  {tr.classCount} ថ្នាក់ • {tr.activeStudentsCount} សិស្ស
                                </span>
                                {tr.classes.length > 1 && (
                                  <AppIcon
                                    name="chevron-down"
                                    size={13}
                                    style={{ color: 'var(--primary-color, #2563eb)' }}
                                  />
                                )}
                              </div>
                              <div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)' }}>
                                ស្រី {tr.girlsCount} • ប្រុស {tr.boysCount}
                              </div>
                            </button>
                          )}
                        </td>

                        <td style={{ padding: '0.52rem 0.45rem', textAlign: 'center' }}>
                          {tr.classCount === 0 ? (
                            <span style={{ color: 'var(--text-secondary)', fontSize: '0.75rem' }}>គ្មានថ្នាក់</span>
                          ) : (
                            <button
                              type="button"
                              onClick={(e) => handleReportCellClick('attendance', tr, e)}
                              className={`admin-report-cell-btn${
                                activeClassPicker?.mode === 'attendance' &&
                                activeClassPicker.teacherReport.teacher.id === tr.teacher.id
                                  ? ' is-open'
                                  : ''
                              }`}
                              title={
                                tr.classes.length > 1
                                  ? `ជ្រើសរើសថ្នាក់មើលវត្តមានរបស់គ្រូ ${tr.teacher.fullName}`
                                  : `បើកវត្តមានថ្នាក់ ${tr.classes[0]?.cls?.className || ''}`
                              }
                            >
                              <span
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '4px',
                                  padding: '0.18rem 0.55rem',
                                  borderRadius: '999px',
                                  fontWeight: 800,
                                  fontSize: '0.74rem',
                                  background: allAttDone
                                    ? 'rgba(16, 185, 129, 0.14)'
                                    : tr.attendanceClassesTaken > 0
                                      ? 'rgba(245, 158, 11, 0.15)'
                                      : 'rgba(239, 68, 68, 0.12)',
                                  color: allAttDone
                                    ? '#059669'
                                    : tr.attendanceClassesTaken > 0
                                      ? '#d97706'
                                      : '#dc2626',
                                }}
                              >
                                <AppIcon
                                  name={allAttDone ? 'check-circle' : 'clock'}
                                  size={13}
                                />
                                <span>
                                  {allAttDone ? 'ស្រង់រួច' : 'បាន'} {tr.attendanceClassesTaken}/{tr.classCount}
                                </span>
                                {tr.classes.length > 1 && <AppIcon name="chevron-down" size={11} />}
                              </span>
                              {(tr.absentTodayCount > 0 || tr.permissionTodayCount > 0) && (
                                <div
                                  style={{
                                    display: 'flex',
                                    flexDirection: 'column',
                                    alignItems: 'center',
                                    gap: '1px',
                                    fontSize: '0.69rem',
                                    fontWeight: 700,
                                    marginTop: '2px',
                                  }}
                                >
                                  {tr.absentTodayCount > 0 && (
                                    <span style={{ color: '#ef4444' }}>
                                      {isAttendanceToday ? 'អវត្តមានថ្ងៃនេះ៖' : 'អវត្តមាន៖'} {tr.absentTodayCount} នាក់
                                    </span>
                                  )}
                                  {tr.permissionTodayCount > 0 && (
                                    <span style={{ color: '#d97706' }}>
                                      {isAttendanceToday ? 'មានច្បាប់ថ្ងៃនេះ៖' : 'មានច្បាប់៖'} {tr.permissionTodayCount} នាក់
                                    </span>
                                  )}
                                </div>
                              )}
                            </button>
                          )}
                        </td>

                        <td style={{ padding: '0.52rem 0.45rem', textAlign: 'center' }}>
                          {tr.classCount === 0 ? (
                            <span style={{ color: 'var(--text-secondary)', fontSize: '0.75rem' }}>គ្មានថ្នាក់</span>
                          ) : (
                            <button
                              type="button"
                              onClick={(e) => handleReportCellClick('scores', tr, e)}
                              className={`admin-report-cell-btn${
                                activeClassPicker?.mode === 'scores' &&
                                activeClassPicker.teacherReport.teacher.id === tr.teacher.id
                                  ? ' is-open'
                                  : ''
                              }`}
                              title={
                                tr.classes.length > 1
                                  ? `ជ្រើសរើសថ្នាក់បញ្ចូលពិន្ទុ (${scoreMonthKh})`
                                  : `បើកទំព័របញ្ចូលពិន្ទុថ្នាក់ ${tr.classes[0]?.cls?.className || ''} (${scoreMonthKh})`
                              }
                            >
                              <span
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '4px',
                                  padding: '0.18rem 0.55rem',
                                  borderRadius: '999px',
                                  fontWeight: 800,
                                  fontSize: '0.74rem',
                                  background: allScoreDone
                                    ? 'rgba(16, 185, 129, 0.14)'
                                    : someScoreDone
                                      ? 'rgba(245, 158, 11, 0.15)'
                                      : 'rgba(239, 68, 68, 0.13)',
                                  color: allScoreDone
                                    ? '#059669'
                                    : someScoreDone
                                      ? '#d97706'
                                      : '#dc2626',
                                }}
                              >
                                <AppIcon
                                  name={
                                    allScoreDone
                                      ? 'check-circle'
                                      : someScoreDone
                                        ? 'clock'
                                        : 'x-circle'
                                  }
                                  size={13}
                                />
                                <span>
                                  {allScoreDone
                                    ? `រួចរាល់ (${tr.scoreClassesComplete}/${tr.classCount})`
                                    : someScoreDone
                                      ? `បានខ្លះ (${tr.scoreClassesComplete}/${tr.classCount})`
                                      : `មិនទាន់ (0/${tr.classCount})`}
                                </span>
                                {tr.classes.length > 1 && <AppIcon name="chevron-down" size={11} />}
                              </span>
                              <div style={{ fontSize: '0.69rem', color: 'var(--text-secondary)', marginTop: '1px' }}>
                                {tr.totalScoredStudents}/{tr.totalExpectedScoreStudents} សិស្ស
                              </div>
                            </button>
                          )}
                        </td>

                        <td style={{ padding: '0.52rem 0.45rem', textAlign: 'center' }}>
                          {tr.classCount === 0 ? (
                            <span style={{ color: 'var(--text-secondary)', fontSize: '0.74rem' }}>—</span>
                          ) : (
                            <button
                              type="button"
                              onClick={(e) => handleReportCellClick('records', tr, e)}
                              className={`admin-report-cell-btn${
                                activeClassPicker?.mode === 'records' &&
                                activeClassPicker.teacherReport.teacher.id === tr.teacher.id
                                  ? ' is-open'
                                  : ''
                              }`}
                              title={
                                tr.classes.length > 1
                                  ? `ជ្រើសរើសថ្នាក់មើលកំណត់ត្រាបង្រៀន`
                                  : `បើកកំណត់ត្រាបង្រៀនថ្នាក់ ${tr.classes[0]?.cls?.className || ''}`
                              }
                            >
                              <div
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '0.22rem',
                                  fontWeight: 800,
                                  fontSize: '0.78rem',
                                  color: '#2563eb',
                                }}
                              >
                                <span>{tr.avgBookProgressPct}%</span>
                                {tr.classes.length > 1 && <AppIcon name="chevron-down" size={11} />}
                              </div>
                              <div
                                style={{
                                  width: '74px',
                                  height: '6px',
                                  borderRadius: '999px',
                                  background: 'var(--border-color)',
                                  overflow: 'hidden',
                                }}
                              >
                                <div
                                  style={{
                                    width: `${tr.avgBookProgressPct}%`,
                                    height: '100%',
                                    background: '#3b82f6',
                                  }}
                                />
                              </div>
                            </button>
                          )}
                        </td>

                        <td style={{ padding: '0.52rem 0.55rem', textAlign: 'center' }}>
                          <button
                            type="button"
                            onClick={() => navigateToTeacherTrackingProfile(tr)}
                            className="admin-report-cell-btn"
                            title={`បើកទំព័រតាមដានការងារគ្រូ ${tr.teacher.fullName}`}
                          >
                            {tr.trackingSummary ? (
                              <div style={{ fontSize: '0.74rem', fontWeight: 700 }}>
                                <span
                                  style={{
                                    color:
                                      trackPct === 100
                                        ? '#059669'
                                        : trackPct >= 60
                                          ? '#d97706'
                                          : 'var(--text-secondary)',
                                  }}
                                >
                                  សម្រេច {trackPct}%
                                </span>
                                <div style={{ fontSize: '0.68rem', color: 'var(--text-secondary)' }}>
                                  Topic {tr.trackingSummary.totalTopics} • HW {tr.trackingSummary.totalHomeworkCount} • វីដេអូ {tr.trackingSummary.totalVideoCount}
                                </div>
                              </div>
                            ) : (
                              <span style={{ color: 'var(--text-secondary)', fontSize: '0.74rem', fontWeight: 700 }}>
                                —
                              </span>
                            )}
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
          </div>
        ) : (
          <div>
            <div
              style={{
                padding: '0.6rem 0.95rem',
                borderBottom: '1px solid var(--border-color)',
                background: 'var(--main-bg)',
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                gap: '0.65rem',
              }}
            >
              <CompactPeriodStepper
                prefix="វត្តមាន៖"
                label={attendanceDateShortKh}
                dateInputValue={activeAttendanceDate}
                onDateInputChange={(ymd) => onAttendanceDateChange?.(ymd)}
                onPrev={() => onAttendanceDateChange?.(shiftYmdDays(activeAttendanceDate, -1))}
                onNext={() => onAttendanceDateChange?.(shiftYmdDays(activeAttendanceDate, 1))}
                prevTitle="ថ្ងៃមុន"
                nextTitle="ថ្ងៃបន្ទាប់"
                resetLabel={!isAttendanceToday ? 'ថ្ងៃនេះ' : undefined}
                onReset={() => onAttendanceDateChange?.(todayYmd)}
              />
              <CompactPeriodStepper
                prefix="ពិន្ទុ៖"
                label={scoreMonthKh}
                onPrev={() => onScoreMonthChange(shiftYearMonth(scoreMonth, -1))}
                onNext={() => onScoreMonthChange(shiftYearMonth(scoreMonth, 1))}
                prevTitle="ខែមុន"
                nextTitle="ខែបន្ទាប់"
              />
            </div>

            {filteredTeacherReports.length === 0 ? (
              <div style={{ padding: '2rem 1rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
                {emptyTeachersNotice}
              </div>
            ) : (
              <div
                style={{
                  padding: '0.95rem',
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 290px), 1fr))',
                  gap: '0.85rem',
                }}
              >
                {filteredTeacherReports.map((tr) => {
                  const allAttDone =
                    tr.classCount > 0 && tr.attendanceClassesTaken >= tr.classCount;
                  const allScoreDone =
                    tr.classCount > 0 && tr.scoreClassesComplete >= tr.classCount;
                  const someScoreDone =
                    tr.scoreClassesComplete > 0 || tr.scoreClassesPartial > 0;

                  return (
                    <div
                      key={tr.teacher.id}
                      className="glass-panel glass-panel-hoverable"
                      style={{
                        padding: '1rem',
                        borderRadius: '15px',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '0.75rem',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', minWidth: 0 }}>
                        <TeacherAvatar teacher={tr.teacher} size={42} />
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div
                            style={{
                              fontWeight: 800,
                              fontSize: '1.06rem',
                              lineHeight: 1.3,
                              color: 'var(--text-primary)',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {tr.teacher.fullName}
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap', fontSize: '0.73rem', color: 'var(--text-secondary)' }}>
                            <span>{tr.teacher.subject || 'គ្រូបង្រៀន'}</span>
                            <span>•</span>
                            {tr.classCount > 0 ? (
                              <button
                                type="button"
                                onClick={(e) => handleReportCellClick('classes', tr, e)}
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '0.2rem',
                                  padding: '0.08rem 0.42rem',
                                  borderRadius: '6px',
                                  border: '1px solid var(--border-color)',
                                  background: 'var(--main-bg)',
                                  color: 'var(--primary-color, #2563eb)',
                                  fontWeight: 700,
                                  fontSize: '0.72rem',
                                  cursor: 'pointer',
                                }}
                              >
                                <span>
                                  {tr.classCount} ថ្នាក់ ({tr.activeStudentsCount} សិស្ស)
                                </span>
                                {tr.classes.length > 1 && <AppIcon name="chevron-down" size={11} />}
                              </button>
                            ) : (
                              <span>0 ថ្នាក់ (0 សិស្ស)</span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* 2-Column Side-by-Side Status Tiles */}
                      <div className="dashboard-status-pair">
                        <button
                          type="button"
                          disabled={tr.classCount === 0}
                          onClick={(e) => handleReportCellClick('attendance', tr, e)}
                          className={tr.classCount > 0 ? 'admin-report-card-btn' : undefined}
                          style={{
                            padding: '0.45rem 0.55rem',
                            borderRadius: '9px',
                            background: 'var(--main-bg)',
                            border: '1px solid var(--border-color)',
                            textAlign: 'left',
                            opacity: tr.classCount === 0 ? 0.65 : 1,
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', color: 'var(--text-secondary)', fontSize: '0.69rem', fontWeight: 600 }}>
                            <span>{isAttendanceToday ? 'វត្តមានថ្ងៃនេះ' : `វត្តមាន (${attendanceDateShortKh})`}</span>
                            {tr.classes.length > 1 && <AppIcon name="chevron-down" size={11} />}
                          </div>
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: '4px',
                              fontWeight: 800,
                              fontSize: '0.76rem',
                              marginTop: '2px',
                              color: allAttDone ? '#059669' : '#d97706',
                            }}
                          >
                            <AppIcon name={allAttDone ? 'check-circle' : 'clock'} size={13} />
                            <span>
                              {tr.attendanceClassesTaken}/{tr.classCount} ថ្នាក់
                            </span>
                          </div>
                          {(tr.absentTodayCount > 0 || tr.permissionTodayCount > 0) && (
                            <div
                              style={{
                                display: 'flex',
                                flexWrap: 'wrap',
                                gap: '0.28rem',
                                fontSize: '0.67rem',
                                fontWeight: 700,
                                marginTop: '3px',
                              }}
                            >
                              {tr.absentTodayCount > 0 && (
                                <span style={{ color: '#ef4444' }}>
                                  អវត្តមាន {tr.absentTodayCount}
                                </span>
                              )}
                              {tr.absentTodayCount > 0 && tr.permissionTodayCount > 0 && (
                                <span style={{ color: 'var(--text-secondary)' }}>•</span>
                              )}
                              {tr.permissionTodayCount > 0 && (
                                <span style={{ color: '#d97706' }}>
                                  ច្បាប់ {tr.permissionTodayCount}
                                </span>
                              )}
                            </div>
                          )}
                        </button>

                        <button
                          type="button"
                          disabled={tr.classCount === 0}
                          onClick={(e) => handleReportCellClick('scores', tr, e)}
                          className={tr.classCount > 0 ? 'admin-report-card-btn' : undefined}
                          style={{
                            padding: '0.45rem 0.55rem',
                            borderRadius: '9px',
                            background: 'var(--main-bg)',
                            border: '1px solid var(--border-color)',
                            textAlign: 'left',
                            opacity: tr.classCount === 0 ? 0.65 : 1,
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', color: 'var(--text-secondary)', fontSize: '0.69rem', fontWeight: 600 }}>
                            <span>ពិន្ទុ ({shortScoreMonthKh})</span>
                            {tr.classes.length > 1 && <AppIcon name="chevron-down" size={11} />}
                          </div>
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: '4px',
                              fontWeight: 800,
                              fontSize: '0.76rem',
                              marginTop: '2px',
                              color: allScoreDone ? '#059669' : someScoreDone ? '#d97706' : '#dc2626',
                            }}
                          >
                            <AppIcon
                              name={
                                allScoreDone ? 'check-circle' : someScoreDone ? 'clock' : 'x-circle'
                              }
                              size={13}
                            />
                            <span>
                              {tr.scoreClassesComplete}/{tr.classCount} ថ្នាក់
                            </span>
                          </div>
                        </button>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.45rem', flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          disabled={tr.classCount === 0}
                          onClick={(e) => handleReportCellClick('records', tr, e)}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.25rem',
                            padding: '0.22rem 0.55rem',
                            borderRadius: '7px',
                            border: '1px solid var(--border-color)',
                            background: 'var(--main-bg)',
                            fontSize: '0.73rem',
                            color: 'var(--text-secondary)',
                            fontWeight: 600,
                            cursor: tr.classCount > 0 ? 'pointer' : 'default',
                          }}
                        >
                          <span>សៀវភៅ៖</span>
                          <strong style={{ color: '#2563eb' }}>{tr.avgBookProgressPct}%</strong>
                          {tr.classes.length > 1 && <AppIcon name="chevron-down" size={11} />}
                        </button>

                        <button
                          type="button"
                          onClick={() => navigateToTeacherTrackingProfile(tr)}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.25rem',
                            padding: '0.22rem 0.55rem',
                            borderRadius: '7px',
                            border: '1px solid var(--border-color)',
                            background: 'var(--main-bg)',
                            fontSize: '0.73rem',
                            color: 'var(--text-secondary)',
                            fontWeight: 600,
                            cursor: 'pointer',
                          }}
                        >
                          <span>ការងារ៖</span>
                          <strong style={{ color: '#0d9488' }}>
                            {tr.trackingSummary ? `${tr.trackingSummary.completionPct}%` : '—'}
                          </strong>
                          <AppIcon name="chevron-right" size={11} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </DashboardSection>

      {/* 2b. School-wide Homework & Tasks Overview Across All Classes (Cloudflare R2) */}
      <DashboardSection
        title="កិច្ចការផ្ទះ & កិច្ចការរួមតាមថ្នាក់នីមួយៗ"
        subtitle="រាប់ទាំងកំពុងធ្វើ និងបានបញ្ចប់ (Homework & Task) តាមពេលវេលាដែលជ្រើសមើល"
        icon="book-open"
        accentColor="#2563eb"
        badge={`${homeworkOverview.summary.classesWithItems}/${homeworkOverview.summary.totalClasses} ថ្នាក់`}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.55rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
              <div
                style={{
                  display: 'inline-flex',
                  borderRadius: '9px',
                  borderWidth: '1px',
                  borderStyle: 'solid',
                  borderColor: 'var(--border-color)',
                  overflow: 'hidden',
                  background: 'var(--bg-secondary)',
                }}
              >
                {(
                  [
                    ['this_week', 'សប្តាហ៍នេះ'],
                    ['this_month', 'ខែនេះ'],
                    ['all', 'ទាំងអស់'],
                  ] as const
                ).map(([pk, plbl], idx) => (
                  <button
                    key={pk}
                    type="button"
                    onClick={() => setHomeworkPeriodFilter(pk)}
                    style={{
                      padding: '0.34rem 0.65rem',
                      borderWidth: idx < 2 ? '0 1px 0 0' : '0',
                      borderStyle: 'solid',
                      borderColor: 'var(--border-color)',
                      background: homeworkPeriodFilter === pk ? '#2563eb' : 'transparent',
                      color: homeworkPeriodFilter === pk ? '#ffffff' : 'var(--text-secondary)',
                      fontSize: '0.75rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    {plbl}
                  </button>
                ))}
              </div>

              <div
                style={{
                  display: 'inline-flex',
                  borderRadius: '9px',
                  borderWidth: '1px',
                  borderStyle: 'solid',
                  borderColor: 'var(--border-color)',
                  overflow: 'hidden',
                  background: 'var(--bg-secondary)',
                }}
              >
                {(
                  [
                    ['all', 'ទាំងអស់'],
                    ['homework', 'Homework'],
                    ['task', 'Task'],
                  ] as const
                ).map(([kk, klbl], idx) => (
                  <button
                    key={kk}
                    type="button"
                    onClick={() => setHomeworkKindFilter(kk)}
                    style={{
                      padding: '0.34rem 0.6rem',
                      borderWidth: idx < 2 ? '0 1px 0 0' : '0',
                      borderStyle: 'solid',
                      borderColor: 'var(--border-color)',
                      background: homeworkKindFilter === kk ? '#4f46e5' : 'transparent',
                      color: homeworkKindFilter === kk ? '#ffffff' : 'var(--text-secondary)',
                      fontSize: '0.74rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    {klbl}
                  </button>
                ))}
              </div>

              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.26rem', fontSize: '0.75rem', fontWeight: 700, padding: '0.24rem 0.56rem', borderRadius: '999px', background: 'rgba(16, 185, 129, 0.12)', color: '#059669' }}>
                <AppIcon name="check-circle" size={13} />
                <span>មានកិច្ចការ៖ {homeworkOverview.summary.classesWithItems} ថ្នាក់</span>
              </span>
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.26rem',
                  fontSize: '0.75rem',
                  fontWeight: 700,
                  padding: '0.24rem 0.56rem',
                  borderRadius: '999px',
                  background:
                    homeworkOverview.summary.classesWithoutItems > 0
                      ? 'rgba(245, 158, 11, 0.14)'
                      : 'rgba(16, 185, 129, 0.12)',
                  color: homeworkOverview.summary.classesWithoutItems > 0 ? '#b45309' : '#059669',
                }}
              >
                <AppIcon name="clock" size={13} />
                <span>មិនទាន់មាន៖ {homeworkOverview.summary.classesWithoutItems} ថ្នាក់</span>
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.26rem', fontSize: '0.75rem', fontWeight: 700, padding: '0.24rem 0.56rem', borderRadius: '999px', background: 'rgba(37, 99, 235, 0.12)', color: '#2563eb' }}>
                <AppIcon name="bar-chart" size={13} />
                <span>
                  សរុប {homeworkOverview.summary.totalItems} កិច្ចការ (កំពុង {homeworkOverview.summary.totalActiveCount} • បញ្ចប់ {homeworkOverview.summary.totalCompletedCount}) • មធ្យម {homeworkOverview.summary.avgCompletionPct}%
                </span>
              </span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={() =>
                  setHomeworkModalState({
                    open: true,
                    createNew: true,
                  })
                }
                disabled={allClassesList.length === 0}
                style={{
                  padding: '0.4rem 0.78rem',
                  borderRadius: '9px',
                  border: '1px solid rgba(37, 99, 235, 0.35)',
                  background: 'rgba(37, 99, 235, 0.1)',
                  color: '#2563eb',
                  fontSize: '0.76rem',
                  fontWeight: 800,
                  cursor: allClassesList.length === 0 ? 'not-allowed' : 'pointer',
                }}
              >
                + Add Homework
              </button>
              <button
                type="button"
                onClick={() =>
                  setHomeworkModalState({
                    open: true,
                    viewAll: true,
                  })
                }
                disabled={allClassesList.length === 0}
                style={{
                  padding: '0.42rem 0.85rem',
                  borderRadius: '9px',
                  border: 'none',
                  background: 'linear-gradient(135deg, #2563eb, #4f46e5)',
                  color: '#ffffff',
                  fontSize: '0.77rem',
                  fontWeight: 800,
                  cursor: allClassesList.length === 0 ? 'not-allowed' : 'pointer',
                }}
              >
                🌐 មើលគ្រប់ថ្នាក់ &amp; Screenshot
              </button>
            </div>
          </div>

          {homeworkOverview.classGroups.length > 0 && (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 275px), 1fr))',
                gap: '0.65rem',
              }}
            >
              {homeworkOverview.classGroups.slice(0, 8).map((grp) => {
                const latest = grp.items[0] || null;
                return (
                  <div
                    key={grp.classId}
                    onClick={() =>
                      setHomeworkModalState({
                        open: true,
                        classId: grp.classId,
                        trackerId: latest?.tracker.id || null,
                      })
                    }
                    className="glass-panel glass-panel-hoverable"
                    style={{
                      padding: '0.72rem 0.85rem',
                      borderRadius: '13px',
                      cursor: 'pointer',
                      border:
                        grp.items.length > 0
                          ? '1px solid rgba(37, 99, 235, 0.25)'
                          : '1px dashed var(--border-color)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '0.32rem',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.35rem' }}>
                      <div style={{ minWidth: 0 }}>
                        <div
                          style={{
                            fontSize: '0.84rem',
                            fontWeight: 800,
                            color: 'var(--text-primary)',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {grp.className}
                        </div>
                        <div style={{ fontSize: '0.69rem', color: 'var(--text-secondary)' }}>
                          {grp.teacherLabel ? `👨‍🏫 ${grp.teacherLabel} • ` : ''}
                          {grp.activeStudentsCount} សិស្ស
                        </div>
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '0.16rem', flexShrink: 0 }}>
                        <span
                          style={{
                            padding: '0.12rem 0.48rem',
                            borderRadius: '999px',
                            fontSize: '0.69rem',
                            fontWeight: 800,
                            background:
                              grp.items.length > 0
                                ? 'rgba(37, 99, 235, 0.14)'
                                : 'rgba(245, 158, 11, 0.14)',
                            color: grp.items.length > 0 ? '#2563eb' : '#d97706',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {grp.items.length > 0 ? `${grp.items.length} កិច្ចការ` : 'មិនទាន់មាន'}
                        </span>
                        {grp.items.length > 0 && (
                          <span style={{ fontSize: '0.62rem', fontWeight: 700, color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>
                            កំពុង {grp.activeCount} • រួច {grp.completedCount}
                          </span>
                        )}
                      </div>
                    </div>

                    {latest ? (
                      <div
                        style={{
                          fontSize: '0.73rem',
                          color: 'var(--text-primary)',
                          padding: '0.32rem 0.48rem',
                          borderRadius: '8px',
                          background: 'var(--bg-secondary)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '0.35rem',
                        }}
                      >
                        <span
                          style={{
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                            fontWeight: 700,
                          }}
                        >
                          {latest.tracker.title}
                        </span>
                        <span
                          style={{
                            fontWeight: 800,
                            color: latest.tracker.isCompleted || (latest.pct === 100 && latest.totalCount > 0) ? '#059669' : '#2563eb',
                            whiteSpace: 'nowrap',
                            flexShrink: 0,
                          }}
                        >
                          {latest.doneCount}/{latest.totalCount}
                          {latest.tracker.isCompleted ? ' (រួច)' : ''}
                        </span>
                      </div>
                    ) : (
                      <div style={{ fontSize: '0.71rem', color: 'var(--text-secondary)' }}>
                        ចុចដើម្បីដាក់កិច្ចការផ្ទះ ឬពិនិត្យថ្នាក់នេះ
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </DashboardSection>

      {/* 3. School Analytics Charts Row */}
      <DashboardSection
        title="ក្រាហ្វិកវិភាគហិរញ្ញវត្ថុ & ទិន្នន័យសិស្ស"
        subtitle="ចំណូលប្រចាំខែ (៦ ខែចុងក្រោយ) • ស្ថានភាពបង់ប្រាក់ • សិស្សសកម្មតាមវេន ឬកម្រិត"
        icon="bar-chart"
        accentColor="#059669"
        badge="3 ក្រាហ្វិក"
      >
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 305px), 1fr))',
          gap: '0.95rem',
        }}
      >
        <div className="glass-panel" style={{ padding: '1.15rem', borderRadius: '16px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', marginBottom: '0.9rem' }}>
            <AppIcon name="wallet" size={17} style={{ color: '#16a34a' }} />
            <h3 style={{ margin: 0, fontSize: '0.94rem', fontWeight: 800, color: 'var(--text-primary)' }}>
              ចំណូលប្រចាំខែ (៦ ខែចុងក្រោយ — រៀល)
            </h3>
          </div>
          <div style={{ width: '100%', height: '240px' }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={finance.last6Months} margin={{ top: 8, right: 10, left: -8, bottom: 8 }}>
                <XAxis dataKey="label" tick={{ fill: 'var(--text-secondary)', fontSize: 11 }} />
                <YAxis
                  tickFormatter={formatCompactRiels}
                  tick={{ fill: 'var(--text-secondary)', fontSize: 11 }}
                />
                <Tooltip
                  formatter={(value: any) => [formatRiels(Number(value) || 0), 'ចំណូលសរុប']}
                  contentStyle={{
                    borderRadius: '10px',
                    border: '1px solid var(--border-color)',
                    background: 'var(--modal-bg)',
                    color: 'var(--text-primary)',
                    fontSize: '0.82rem',
                  }}
                />
                <Bar dataKey="revenue" fill="#16a34a" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="glass-panel" style={{ padding: '1.15rem', borderRadius: '16px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', marginBottom: '0.9rem' }}>
            <AppIcon name="receipt" size={17} style={{ color: '#3b82f6' }} />
            <h3 style={{ margin: 0, fontSize: '0.94rem', fontWeight: 800, color: 'var(--text-primary)' }}>
              ស្ថានភាពការបង់ប្រាក់សិស្សសកម្ម
            </h3>
          </div>
          {paymentDonutData.length > 0 ? (
            <div style={{ width: '100%', height: '240px' }}>
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={paymentDonutData}
                    cx="50%"
                    cy="46%"
                    innerRadius={50}
                    outerRadius={82}
                    paddingAngle={4}
                    dataKey="value"
                  >
                    {paymentDonutData.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      borderRadius: '10px',
                      border: '1px solid var(--border-color)',
                      background: 'var(--modal-bg)',
                      color: 'var(--text-primary)',
                      fontSize: '0.82rem',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '0.75rem' }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div style={{ height: '210px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-secondary)' }}>
              មិនទាន់មានទិន្នន័យ
            </div>
          )}
        </div>

        <div className="glass-panel" style={{ padding: '1.15rem', borderRadius: '16px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', marginBottom: '0.85rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.42rem' }}>
              <AppIcon name="bar-chart" size={17} style={{ color: '#6366f1' }} />
              <h3 style={{ margin: 0, fontSize: '0.94rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                សិស្សសកម្មតាម{chartGroupMode === 'shift' ? 'វេន' : 'កម្រិត'}
              </h3>
            </div>
            <div style={{ display: 'inline-flex', gap: '4px' }}>
              <button
                type="button"
                onClick={() => setChartGroupMode('shift')}
                style={{
                  padding: '0.22rem 0.52rem',
                  borderRadius: '6px',
                  border: '1px solid var(--border-color)',
                  background: chartGroupMode === 'shift' ? '#6366f1' : 'var(--main-bg)',
                  color: chartGroupMode === 'shift' ? '#ffffff' : 'var(--text-secondary)',
                  fontSize: '0.71rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                វេន
              </button>
              <button
                type="button"
                onClick={() => setChartGroupMode('level')}
                style={{
                  padding: '0.22rem 0.52rem',
                  borderRadius: '6px',
                  border: '1px solid var(--border-color)',
                  background: chartGroupMode === 'level' ? '#6366f1' : 'var(--main-bg)',
                  color: chartGroupMode === 'level' ? '#ffffff' : 'var(--text-secondary)',
                  fontSize: '0.71rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                កម្រិត
              </button>
            </div>
          </div>

          <div style={{ width: '100%', height: '240px' }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={studentBreakdownChart} margin={{ top: 8, right: 10, left: -18, bottom: 16 }}>
                <XAxis dataKey="name" tick={{ fill: 'var(--text-secondary)', fontSize: 11 }} />
                <YAxis tick={{ fill: 'var(--text-secondary)', fontSize: 11 }} />
                <Tooltip
                  contentStyle={{
                    borderRadius: '10px',
                    border: '1px solid var(--border-color)',
                    background: 'var(--modal-bg)',
                    color: 'var(--text-primary)',
                    fontSize: '0.82rem',
                  }}
                />
                <Bar dataKey="ចំនួនសិស្ស" fill="#6366f1" radius={[5, 5, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
      </DashboardSection>

      {/* 4. Attention Needed Box */}
      <DashboardSection
        title="ចំណុចត្រូវយកចិត្តទុកដាក់បន្ទាន់"
        subtitle="សិស្សហួសថ្ងៃបង់ប្រាក់យូរជាងគេ និងថ្នាក់រៀនត្រូវពិនិត្យសម្អាតឈ្មោះសិស្ស"
        icon="alert-triangle"
        accentColor="#e11d48"
        badge={
          finance.dueAndOverdueCount + classesNeedingCleanup.length > 0
            ? `${finance.dueAndOverdueCount + classesNeedingCleanup.length} ករណី`
            : 'ស្អាតល្អ'
        }
      >
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 315px), 1fr))',
          gap: '0.95rem',
        }}
      >
        <div className="glass-panel" style={{ padding: '1.15rem', borderRadius: '16px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.85rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
              <AppIcon name="alert-triangle" size={17} style={{ color: '#dc2626' }} />
              <h3 style={{ margin: 0, fontSize: '0.94rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                សិស្សហួសថ្ងៃបង់ប្រាក់យូរជាងគេ
              </h3>
            </div>
            <Link
              href="/dashboard/payments"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.2rem',
                fontSize: '0.76rem',
                fontWeight: 700,
                color: '#dc2626',
                textDecoration: 'none',
              }}
            >
              <span>ទំព័របង់ប្រាក់</span>
              <AppIcon name="chevron-right" size={13} />
            </Link>
          </div>

          {finance.topOverdueStudents.length === 0 ? (
            <div
              style={{
                padding: '1.6rem 0',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '0.4rem',
                color: '#10b981',
                fontWeight: 700,
                fontSize: '0.84rem',
              }}
            >
              <AppIcon name="check-circle" size={16} />
              <span>មិនមានសិស្សដល់ថ្ងៃ ឬហួសថ្ងៃបង់ប្រាក់ទេ</span>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              {finance.topOverdueStudents.map((b) => (
                <div
                  key={b.student.id}
                  style={{
                    padding: '0.62rem 0.78rem',
                    borderRadius: '10px',
                    background: 'var(--main-bg)',
                    border: '1px solid var(--border-color)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '0.6rem',
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 800, fontSize: '0.83rem', color: 'var(--text-primary)' }}>
                      {b.student.fullName}{' '}
                      <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
                        ({b.student.studentId || 'គ្មានអត្តលេខ'})
                      </span>
                    </div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
                      {b.roomAndTeacher || 'មិនទាន់មានថ្នាក់'}
                    </div>
                  </div>

                  <div style={{ textAlign: 'right', flexShrink: 0 }}>
                    <span
                      style={{
                        display: 'inline-block',
                        padding: '0.12rem 0.48rem',
                        borderRadius: '999px',
                        fontSize: '0.71rem',
                        fontWeight: 800,
                        background:
                          b.overdueDays > 0
                            ? 'rgba(239, 68, 68, 0.14)'
                            : 'rgba(245, 158, 11, 0.15)',
                        color: b.overdueDays > 0 ? '#dc2626' : '#d97706',
                      }}
                    >
                      {b.overdueDays > 0 ? `លើស ${b.overdueDays} ថ្ងៃ` : 'ដល់ថ្ងៃនេះ'}
                    </span>
                    <div style={{ fontSize: '0.75rem', fontWeight: 800, color: 'var(--text-primary)', marginTop: '2px' }}>
                      {formatRiels(b.amountDue)}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="glass-panel" style={{ padding: '1.15rem', borderRadius: '16px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.85rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
              <AppIcon name="layers" size={17} style={{ color: '#d97706' }} />
              <h3 style={{ margin: 0, fontSize: '0.94rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                ថ្នាក់រៀនត្រូវពិនិត្យសម្អាតឈ្មោះសិស្ស
              </h3>
            </div>
            <Link
              href="/dashboard/classes"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.2rem',
                fontSize: '0.76rem',
                fontWeight: 700,
                color: '#d97706',
                textDecoration: 'none',
              }}
            >
              <span>ទំព័រថ្នាក់រៀន</span>
              <AppIcon name="chevron-right" size={13} />
            </Link>
          </div>

          {classesNeedingCleanup.length === 0 ? (
            <div
              style={{
                padding: '1.6rem 0',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '0.4rem',
                color: '#10b981',
                fontWeight: 700,
                fontSize: '0.84rem',
              }}
            >
              <AppIcon name="check-circle" size={16} />
              <span>បញ្ជីសិស្សតាមថ្នាក់ទាំងអស់ស្អាតត្រឹមត្រូវ</span>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              {classesNeedingCleanup.slice(0, 8).map((ra) => (
                <div
                  key={ra.classId}
                  style={{
                    padding: '0.62rem 0.78rem',
                    borderRadius: '10px',
                    background: 'var(--main-bg)',
                    border: '1px solid var(--border-color)',
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '0.5rem',
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 800, fontSize: '0.83rem', color: 'var(--text-primary)' }}>
                      {ra.className}
                    </div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
                      គ្រូ៖ {ra.teacherName}
                    </div>
                  </div>

                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.32rem' }}>
                    {ra.deletedFromMainCount > 0 && (
                      <span
                        style={{
                          padding: '0.14rem 0.45rem',
                          borderRadius: '999px',
                          fontSize: '0.7rem',
                          fontWeight: 700,
                          background: 'rgba(239, 68, 68, 0.13)',
                          color: '#dc2626',
                        }}
                      >
                        លុបពីបញ្ជីធំ៖ {ra.deletedFromMainCount}
                      </span>
                    )}
                    {ra.droppedOutCount > 0 && (
                      <span
                        style={{
                          padding: '0.14rem 0.45rem',
                          borderRadius: '999px',
                          fontSize: '0.7rem',
                          fontWeight: 700,
                          background: 'rgba(245, 158, 11, 0.14)',
                          color: '#d97706',
                        }}
                      >
                        ឈប់រៀន៖ {ra.droppedOutCount}
                      </span>
                    )}
                    {ra.multiClassCount > 0 && (
                      <span
                        style={{
                          padding: '0.14rem 0.45rem',
                          borderRadius: '999px',
                          fontSize: '0.7rem',
                          fontWeight: 700,
                          background: 'rgba(139, 92, 246, 0.14)',
                          color: '#7c3aed',
                        }}
                      >
                        ជាន់ថ្នាក់៖ {ra.multiClassCount}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
      </DashboardSection>
      {/* Multi-Class Drilldown Floating Dropdown Portal */}
      {activeClassPicker &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={classPickerMenuRef}
            className="glass-panel animate-fade-in"
            role="menu"
            style={{
              ...classPickerStyle,
              padding: '0.55rem',
              borderRadius: '14px',
              background: 'var(--modal-bg, var(--card-bg))',
              border: '1px solid var(--border-color)',
              boxShadow: '0 18px 40px rgba(15, 23, 42, 0.24)',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.35rem',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '0.5rem',
                padding: '0.28rem 0.45rem 0.45rem 0.45rem',
                borderBottom: '1px solid var(--border-color)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', minWidth: 0 }}>
                <TeacherAvatar teacher={activeClassPicker.teacherReport.teacher} size={26} />
                <div style={{ minWidth: 0 }}>
                  <div
                    style={{
                      fontSize: '0.8rem',
                      fontWeight: 800,
                      color: 'var(--text-primary)',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {activeClassPicker.teacherReport.teacher.fullName}
                  </div>
                  <div style={{ fontSize: '0.68rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
                    {activeClassPicker.mode === 'classes'
                      ? 'ជ្រើសរើសថ្នាក់ដើម្បីចូលមើល'
                      : activeClassPicker.mode === 'attendance'
                        ? `វត្តមាន (${isAttendanceToday ? 'ថ្ងៃនេះ' : attendanceDateShortKh})`
                        : activeClassPicker.mode === 'scores'
                          ? `បញ្ចូលពិន្ទុ (${scoreMonthKh})`
                          : 'កំណត់ត្រាបង្រៀនប្រចាំថ្ងៃ'}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={closeClassPicker}
                aria-label="បិទ"
                style={{
                  width: '24px',
                  height: '24px',
                  borderRadius: '7px',
                  border: '1px solid var(--border-color)',
                  background: 'var(--main-bg)',
                  color: 'var(--text-secondary)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  flexShrink: 0,
                }}
              >
                <AppIcon name="x" size={13} />
              </button>
            </div>

            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '0.22rem',
                maxHeight: `${Math.max(120, classPickerMaxHeight - 76)}px`,
                overflowY: 'auto',
              }}
            >
              {activeClassPicker.teacherReport.classes.map((ec) => {
                const colorHex =
                  CLASS_COLORS.find((co) => co.id === ec.cls.color)?.value ||
                  CLASS_COLORS[0].value;
                const href = getClassDestinationHref(activeClassPicker.mode, String(ec.cls.id));
                return (
                  <Link
                    key={ec.cls.id}
                    href={href}
                    role="menuitem"
                    className="admin-report-dropdown-item"
                    onClick={closeClassPicker}
                    style={{ textDecoration: 'none' }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', minWidth: 0 }}>
                      <span
                        style={{
                          width: '9px',
                          height: '9px',
                          borderRadius: '50%',
                          background: colorHex,
                          flexShrink: 0,
                        }}
                      />
                      <div style={{ minWidth: 0 }}>
                        <div
                          style={{
                            fontSize: '0.8rem',
                            fontWeight: 800,
                            color: 'var(--text-primary)',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {ec.cls.className || ec.cls.classCode || 'ថ្នាក់រៀន'}
                        </div>
                        <div style={{ fontSize: '0.69rem', color: 'var(--text-secondary)' }}>
                          {ec.cls.shift || 'មិនកំណត់វេន'}
                          {ec.cls.time ? ` • ${ec.cls.time}` : ''} • {ec.activeStudents.length} សិស្ស
                        </div>
                      </div>
                    </div>

                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', flexShrink: 0 }}>
                      {activeClassPicker.mode === 'attendance' && (
                        <span
                          style={{
                            padding: '0.12rem 0.45rem',
                            borderRadius: '999px',
                            fontSize: '0.68rem',
                            fontWeight: 800,
                            background: ec.attendanceToday.isTaken
                              ? 'rgba(16, 185, 129, 0.14)'
                              : 'rgba(245, 158, 11, 0.15)',
                            color: ec.attendanceToday.isTaken ? '#059669' : '#d97706',
                          }}
                        >
                          {ec.attendanceToday.isTaken
                            ? `រួច${ec.attendanceToday.absentCount > 0 ? ` • អវត្តមាន ${ec.attendanceToday.absentCount}` : ''}`
                            : 'មិនទាន់'}
                        </span>
                      )}
                      {activeClassPicker.mode === 'scores' && (
                        <span
                          style={{
                            padding: '0.12rem 0.45rem',
                            borderRadius: '999px',
                            fontSize: '0.68rem',
                            fontWeight: 800,
                            background:
                              ec.scoreStatus.state === 'complete'
                                ? 'rgba(16, 185, 129, 0.14)'
                                : ec.scoreStatus.state === 'partial'
                                  ? 'rgba(245, 158, 11, 0.15)'
                                  : 'rgba(239, 68, 68, 0.13)',
                            color:
                              ec.scoreStatus.state === 'complete'
                                ? '#059669'
                                : ec.scoreStatus.state === 'partial'
                                  ? '#d97706'
                                  : '#dc2626',
                          }}
                        >
                          {ec.scoreStatus.scoredCount}/{ec.scoreStatus.expectedCount}
                        </span>
                      )}
                      {activeClassPicker.mode === 'records' && (
                        <span
                          style={{
                            padding: '0.12rem 0.45rem',
                            borderRadius: '999px',
                            fontSize: '0.68rem',
                            fontWeight: 800,
                            background: 'rgba(37, 99, 235, 0.12)',
                            color: '#2563eb',
                          }}
                        >
                          {ec.bookProgress.hasBooks ? `${ec.bookProgress.percent}%` : '—'}
                        </span>
                      )}
                      <AppIcon
                        name="chevron-right"
                        size={13}
                        style={{ color: 'var(--text-secondary)' }}
                      />
                    </div>
                  </Link>
                );
              })}
            </div>

            {activeClassPicker.mode === 'attendance' && (
              <div style={{ paddingTop: '0.3rem', borderTop: '1px solid var(--border-color)' }}>
                <Link
                  href={getTeacherAttendanceListHref(activeClassPicker.teacherReport)}
                  onClick={closeClassPicker}
                  className="admin-report-dropdown-item"
                  style={{
                    justifyContent: 'center',
                    fontSize: '0.74rem',
                    fontWeight: 700,
                    color: 'var(--primary-color, #2563eb)',
                    padding: '0.42rem 0.6rem',
                    textDecoration: 'none',
                  }}
                >
                  <AppIcon name="clipboard-check" size={13} />
                  <span>មើលថ្នាក់ទាំងអស់របស់គ្រូនេះ</span>
                </Link>
              </div>
            )}
          </div>,
          document.body
        )}

      <StudentTaskTrackerModal
        isOpen={homeworkModalState.open}
        onClose={() => setHomeworkModalState({ open: false })}
        isAdmin={true}
        classes={allClassesList}
        allStudents={students}
        initialClassId={homeworkModalState.classId || null}
        initialTrackerId={homeworkModalState.trackerId || null}
        initialViewAllClasses={Boolean(homeworkModalState.viewAll)}
        defaultOpenCreateForm={Boolean(homeworkModalState.createNew)}
        defaultTaskKind="homework"
        currentUserName={adminActorName || 'Admin'}
      />
    </div>
  );
}

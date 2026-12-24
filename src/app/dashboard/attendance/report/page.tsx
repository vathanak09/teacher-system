"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  attendanceService,
  classService,
  settingsService,
  studentService,
  teacherService,
} from '@/services/db';
import { AppIcon } from '@/components/AppIcons';
import CustomSelectDropdown from '@/components/CustomSelectDropdown';
import MultiSelectDropdown from '@/components/MultiSelectDropdown';
import KhmerMonthPicker from '@/components/KhmerMonthPicker';
import SearchClearButton from '@/components/SearchClearButton';
import { useBackClose } from '@/utils/useBackClose';
import { exportWideBoardAsPng } from '@/utils/printExport';
import {
  getCurrentYearMonth,
  getLocalDateYmd,
  shiftYearMonth,
  shiftYmdDays,
} from '@/components/dashboard/dashboardMetrics';
import AttendanceReportBoard, {
  type AttendanceReportSchoolMeta,
} from '@/components/attendance/AttendanceReportBoard';
import AttendanceReportStylePanel from '@/components/attendance/AttendanceReportStylePanel';
import {
  ATTENDANCE_REPORT_SETTINGS_LS_KEY,
  type AbsenceStatusScope,
  type AttendanceBoardColumns,
  type AttendanceReportGroupBy,
  type AttendanceReportPeriod,
  type AttendanceReportSettings,
  type AttendanceReportSortBy,
  DEFAULT_ATTENDANCE_REPORT_SETTINGS,
  buildStudentAbsenceReport,
  formatAbsenceTelegramSummary,
  getWeekBoundsYmd,
  resolveReportPeriodRange,
  sanitizeAttendanceReportSettings,
} from '@/components/attendance/attendanceReportModel';

const PERIOD_TABS: { key: AttendanceReportPeriod; label: string }[] = [
  { key: 'daily', label: 'ប្រចាំថ្ងៃ' },
  { key: 'weekly', label: 'ប្រចាំសប្តាហ៍' },
  { key: 'monthly', label: 'ប្រចាំខែ' },
  { key: 'custom', label: 'កំណត់ថ្ងៃ' },
];

const BOARD_COLUMN_OPTIONS: {
  key: AttendanceBoardColumns;
  label: string;
  shortLabel: string;
}[] = [
  { key: 'auto', label: 'ស្វ័យប្រវត្តិ', shortLabel: 'Auto' },
  { key: 1, label: '1 ជួរ', shortLabel: '1 ជួរ' },
  { key: 2, label: '2 ជួរ', shortLabel: '2 ជួរ' },
];

function readUrlParam(key: string): string {
  if (typeof window === 'undefined') return '';
  try {
    return new URLSearchParams(window.location.search).get(key) || '';
  } catch {
    return '';
  }
}

function readCachedSettings(): AttendanceReportSettings {
  if (typeof window === 'undefined') {
    return { ...DEFAULT_ATTENDANCE_REPORT_SETTINGS };
  }
  let base = { ...DEFAULT_ATTENDANCE_REPORT_SETTINGS };
  try {
    const raw = window.localStorage.getItem(ATTENDANCE_REPORT_SETTINGS_LS_KEY);
    if (raw) base = sanitizeAttendanceReportSettings(JSON.parse(raw));
  } catch {
    // ignore storage parse error
  }
  const qPeriod = readUrlParam('period');
  if (qPeriod === 'daily' || qPeriod === 'weekly' || qPeriod === 'monthly' || qPeriod === 'custom') {
    return { ...base, period: qPeriod };
  }
  return base;
}

export default function StudentAttendanceReportPage() {
  const router = useRouter();
  const [role] = useState<string>(() =>
    typeof window !== 'undefined' ? window.localStorage.getItem('userRole') || '' : ''
  );

  // Live data streams
  const [classes, setClasses] = useState<Array<Record<string, unknown>>>([]);
  const [students, setStudents] = useState<Array<Record<string, unknown>>>([]);
  const [teachers, setTeachers] = useState<Array<Record<string, unknown>>>([]);
  const [attendanceDocs, setAttendanceDocs] = useState<Array<Record<string, unknown>>>([]);
  const [schoolMeta, setSchoolMeta] = useState<AttendanceReportSchoolMeta>(() => ({
    schoolName:
      typeof window !== 'undefined'
        ? window.localStorage.getItem('schoolName') || 'សាលាអន្តរជាតិប្រេនស្តម'
        : 'សាលាអន្តរជាតិប្រេនស្តម',
  }));

  // Persisted Admin settings
  const [settings, setSettings] = useState<AttendanceReportSettings>(readCachedSettings);
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved'>('idle');
  const saveTimerRef = useRef<number | null>(null);
  const hasRemoteSyncedRef = useRef(false);

  // Date & Period Controls
  const todayYmd = useMemo(() => getLocalDateYmd(), []);
  const currentYm = useMemo(() => getCurrentYearMonth(), []);
  const [selectedDate, setSelectedDate] = useState<string>(() => {
    const qDate = readUrlParam('date');
    return /^\d{4}-\d{2}-\d{2}$/.test(qDate) ? qDate : todayYmd;
  });
  const [selectedMonth, setSelectedMonth] = useState<string>(() => {
    const qMonth = readUrlParam('month');
    if (/^\d{4}-\d{2}$/.test(qMonth)) return qMonth;
    const qDate = readUrlParam('date');
    if (/^\d{4}-\d{2}-\d{2}$/.test(qDate)) return qDate.slice(0, 7);
    return currentYm;
  });
  const [customStartDate, setCustomStartDate] = useState<string>(() => {
    const qDate = readUrlParam('date');
    const anchor = /^\d{4}-\d{2}-\d{2}$/.test(qDate) ? qDate : todayYmd;
    return getWeekBoundsYmd(anchor).startYmd;
  });
  const [customEndDate, setCustomEndDate] = useState<string>(() => {
    const qDate = readUrlParam('date');
    return /^\d{4}-\d{2}-\d{2}$/.test(qDate) ? qDate : todayYmd;
  });

  // Scope Filters
  const [selectedTeacherIds, setSelectedTeacherIds] = useState<string[]>(() => {
    const qTid = readUrlParam('teacherId');
    return qTid ? [qTid] : [];
  });
  const [selectedClassIds, setSelectedClassIds] = useState<string[]>([]);
  const [selectedShift, setSelectedShift] = useState<string>('all');
  const [quickClassId, setQuickClassId] = useState<string>(() => readUrlParam('classId'));
  const [studentSearch, setStudentSearch] = useState<string>('');

  // UI controls
  const [isSettingsOpen, setIsSettingsOpen] = useState<boolean>(false);
  const [isExportingPng, setIsExportingPng] = useState<boolean>(false);
  const [copiedText, setCopiedText] = useState<boolean>(false);
  const [isFullscreenShot, setIsFullscreenShot] = useState<boolean>(false);
  const [hideFullscreenToolbar, setHideFullscreenToolbar] = useState<boolean>(false);

  const inlineBoardWrapRef = useRef<HTMLDivElement | null>(null);
  const fullscreenBoardWrapRef = useRef<HTMLDivElement | null>(null);

  useBackClose(isFullscreenShot, () => setIsFullscreenShot(false), 'attendance-report:fullscreen');

  // Auth & Firebase subscriptions
  useEffect(() => {
    if (role !== 'admin') {
      router.push('/dashboard');
      return;
    }

    const unsubs: Array<() => void> = [];
    unsubs.push(classService.subscribeAll((list) => setClasses(list as Array<Record<string, unknown>>)));
    unsubs.push(studentService.subscribeAll((list) => setStudents(list as Array<Record<string, unknown>>)));
    unsubs.push(
      teacherService.subscribeAll((list) => {
        const sorted = [...(list as Array<Record<string, unknown>>)].sort((a, b) =>
          String(a.teacherId || a.fullName || '').localeCompare(
            String(b.teacherId || b.fullName || ''),
            'km',
            { numeric: true }
          )
        );
        setTeachers(sorted);
      })
    );
    unsubs.push(
      attendanceService.subscribeAll((list) => setAttendanceDocs(list as Array<Record<string, unknown>>))
    );
    unsubs.push(
      settingsService.subscribeOne('global', (docData) => {
        if (!docData) return;
        setSchoolMeta({
          schoolName: String(docData.schoolName || 'សាលាអន្តរជាតិប្រេនស្តម'),
          schoolFullNameKh: docData.schoolFullNameKh ? String(docData.schoolFullNameKh) : undefined,
          schoolFullNameEn: docData.schoolFullNameEn ? String(docData.schoolFullNameEn) : undefined,
          schoolLogoUrl: docData.schoolLogoUrl ? String(docData.schoolLogoUrl) : undefined,
          schoolPhone: docData.schoolPhone ? String(docData.schoolPhone) : undefined,
          schoolPhoneSecondary: docData.schoolPhoneSecondary
            ? String(docData.schoolPhoneSecondary)
            : undefined,
        });
      })
    );
    unsubs.push(
      settingsService.subscribeOne('attendanceReportSettings', (docData) => {
        if (!docData || hasRemoteSyncedRef.current) return;
        hasRemoteSyncedRef.current = true;
        const sanitized = sanitizeAttendanceReportSettings(docData);
        const qPeriod = readUrlParam('period');
        const urlPeriod: AttendanceReportPeriod | null =
          qPeriod === 'daily' || qPeriod === 'weekly' || qPeriod === 'monthly' || qPeriod === 'custom'
            ? qPeriod
            : null;
        const merged: AttendanceReportSettings = urlPeriod
          ? { ...sanitized, period: urlPeriod }
          : sanitized;
        try {
          window.localStorage.setItem(ATTENDANCE_REPORT_SETTINGS_LS_KEY, JSON.stringify(merged));
        } catch {
          // ignore storage errors
        }
        setSettings(merged);
      })
    );

    return () => {
      unsubs.forEach((fn) => fn());
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    };
  }, [role, router]);

  // ESC closes fullscreen screenshot modal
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

  const updateSettings = useCallback(
    (patch: Partial<AttendanceReportSettings>) => {
      setSettings((prev) => {
        const next = sanitizeAttendanceReportSettings({ ...prev, ...patch });
        try {
          window.localStorage.setItem(ATTENDANCE_REPORT_SETTINGS_LS_KEY, JSON.stringify(next));
        } catch {
          // ignore storage quota errors
        }
        setSaveState('saving');
        if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = window.setTimeout(() => {
          settingsService
            .add(next, 'attendanceReportSettings')
            .then(() => {
              setSaveState('saved');
              window.setTimeout(() => setSaveState('idle'), 1800);
            })
            .catch(() => {
              setSaveState('idle');
            });
        }, 450);
        return next;
      });
    },
    []
  );

  const handleResetSettings = useCallback(() => {
    updateSettings({ ...DEFAULT_ATTENDANCE_REPORT_SETTINGS });
  }, [updateSettings]);

  // Filter options
  const activeTeachers = useMemo(
    () => teachers.filter((t) => String(t.status || '') !== 'ឈប់បង្រៀន'),
    [teachers]
  );

  const activeClasses = useMemo(
    () =>
      classes
        .filter((c) => String(c.status || '') !== 'បានបញ្ចប់')
        .sort((a, b) =>
          String(a.className || a.classCode || '').localeCompare(
            String(b.className || b.classCode || ''),
            'km',
            { numeric: true }
          )
        ),
    [classes]
  );

  const teacherOptions = useMemo(
    () =>
      activeTeachers.map((t) => ({
        value: String(t.id || ''),
        label: t.subject
          ? `${String(t.fullName || '')} (${String(t.subject)})`
          : String(t.fullName || ''),
      })),
    [activeTeachers]
  );

  const classOptions = useMemo(
    () =>
      activeClasses.map((c) => ({
        value: String(c.id || ''),
        label: c.teacherName
          ? `${String(c.className || c.classCode || '')} — ${String(c.teacherName)}`
          : String(c.className || c.classCode || ''),
      })),
    [activeClasses]
  );

  const shiftOptions = useMemo(() => {
    const set = new Set<string>();
    activeClasses.forEach((c) => {
      const sh = String(c.shift || '').trim();
      if (sh) set.add(sh);
    });
    return [
      { value: 'all', label: 'គ្រប់វេនសិក្សា' },
      ...Array.from(set).map((sh) => ({ value: sh, label: sh })),
    ];
  }, [activeClasses]);

  // Resolved period range
  const dateRange = useMemo(
    () =>
      resolveReportPeriodRange({
        period: settings.period,
        selectedDate,
        selectedMonth,
        customStartDate,
        customEndDate,
      }),
    [settings.period, selectedDate, selectedMonth, customStartDate, customEndDate]
  );

  // Built report
  const report = useMemo(
    () =>
      buildStudentAbsenceReport({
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
        studentSearchQuery: studentSearch,
      }),
    [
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
      studentSearch,
    ]
  );

  // Scope subtitle shown in header banner when filtered
  const scopeSubtitle = useMemo(() => {
    const parts: string[] = [];
    if (quickClassId) {
      const chip = report.classChips.find((c) => c.classId === quickClassId);
      if (chip) {
        parts.push(
          `ថ្នាក់៖ ${chip.className}${chip.shift ? ` (${chip.shift})` : ''}${chip.teacherName ? ` • គ្រូ៖ ${chip.teacherName}` : ''}`
        );
      }
    } else {
      if (selectedTeacherIds.length > 0) {
        const names = selectedTeacherIds
          .map((id) => String(teachers.find((t) => String(t.id) === id)?.fullName || ''))
          .filter(Boolean);
        if (names.length > 0) parts.push(`គ្រូ៖ ${names.join(', ')}`);
      }
      if (selectedClassIds.length > 0) {
        const names = selectedClassIds
          .map((id) => String(classes.find((c) => String(c.id) === id)?.className || ''))
          .filter(Boolean);
        if (names.length > 0) parts.push(`ថ្នាក់៖ ${names.join(', ')}`);
      }
      if (selectedShift !== 'all') {
        parts.push(`វេន៖ ${selectedShift}`);
      }
    }
    return parts.join(' • ');
  }, [quickClassId, report.classChips, selectedTeacherIds, selectedClassIds, selectedShift, teachers, classes]);

  const handleExportPng = async (source: 'inline' | 'fullscreen') => {
    if (isExportingPng) return;
    const wrap =
      source === 'fullscreen' ? fullscreenBoardWrapRef.current : inlineBoardWrapRef.current;
    const boardEl = (wrap?.firstElementChild as HTMLElement | null) || wrap;
    if (!boardEl) return;

    setIsExportingPng(true);
    try {
      const quickChip = quickClassId
        ? report.classChips.find((c) => c.classId === quickClassId)
        : null;
      const scopePart = quickChip ? `-${quickChip.className}` : '';
      await exportWideBoardAsPng({
        element: boardEl,
        fileNameBase: `BSIS-របាយការណ៍អវត្តមានសិស្ស-${dateRange.periodBadgeKh}${scopePart}-${dateRange.fileDateSlug}`,
        scale: settings.exportQuality,
        compactAutoFit: true,
        minWidthPx: 520,
        maxWidthPx: 1120,
      });
    } catch (err) {
      console.error('Failed to export student attendance report PNG:', err);
    } finally {
      setIsExportingPng(false);
    }
  };

  const handleCopyTelegramText = async () => {
    const title = settings.customTitle.trim() || dateRange.defaultTitleKh;
    const text = formatAbsenceTelegramSummary({
      schoolName: schoolMeta.schoolFullNameKh || schoolMeta.schoolName,
      reportTitle: title,
      dateRange,
      report,
      settings,
      scopeSubtitle,
    });
    try {
      await navigator.clipboard.writeText(text);
      setCopiedText(true);
      window.setTimeout(() => setCopiedText(false), 2200);
    } catch {
      // fallback textarea copy
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
      setCopiedText(true);
      window.setTimeout(() => setCopiedText(false), 2200);
    }
  };

  if (role !== 'admin') return null;

  const isMultiDay = dateRange.dates.length > 1;
  const totalAbsencesBeforeQuickChip = report.classChips.reduce(
    (sum, c) => sum + c.absentRowsCount,
    0
  );

  const toggleChipStyle = (active: boolean): React.CSSProperties => ({
    display: 'inline-flex',
    alignItems: 'center',
    gap: '0.32rem',
    padding: '0.36rem 0.68rem',
    borderRadius: '9px',
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: active ? 'rgba(37, 99, 235, 0.45)' : 'var(--border-color)',
    background: active ? 'rgba(37, 99, 235, 0.12)' : 'var(--main-bg)',
    color: active ? 'var(--primary-color, #2563eb)' : 'var(--text-secondary)',
    fontSize: '0.76rem',
    fontWeight: 700,
    cursor: 'pointer',
    whiteSpace: 'nowrap',
  });

  return (
    <div
      className="page-container animate-fade-in"
      style={{ display: 'flex', flexDirection: 'column', gap: '1.05rem', paddingBottom: '2.5rem' }}
    >
      {/* 1. Top Header Bar */}
      <div
        className="glass-panel"
        style={{
          padding: '1rem 1.2rem',
          borderRadius: '18px',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.85rem',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.8rem', minWidth: 0 }}>
          <Link
            href="/dashboard"
            title="ត្រឡប់ទៅ Dashboard"
            style={{
              width: '38px',
              height: '38px',
              borderRadius: '11px',
              borderWidth: '1px',
              borderStyle: 'solid',
              borderColor: 'var(--border-color)',
              background: 'var(--main-bg)',
              color: 'var(--text-primary)',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              textDecoration: 'none',
              flexShrink: 0,
            }}
          >
            <AppIcon name="chevron-left" size={18} />
          </Link>

          <div
            style={{
              width: '42px',
              height: '42px',
              borderRadius: '12px',
              background: 'rgba(13, 148, 136, 0.14)',
              color: '#0d9488',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <AppIcon name="clipboard-check" size={21} />
          </div>

          <div style={{ minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
              <h1 style={{ margin: 0, fontSize: '1.16rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                របាយការណ៍វត្តមាន និងអវត្តមានសិស្ស
              </h1>
              {saveState === 'saving' && (
                <span style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                  កំពុងរក្សាទុក...
                </span>
              )}
              {saveState === 'saved' && (
                <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#059669' }}>
                  បានរក្សាទុកការកំណត់
                </span>
              )}
            </div>
            <p style={{ margin: '0.15rem 0 0 0', fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
              រៀបចំរបាយការណ៍សិស្សអវត្តមានប្រចាំថ្ងៃ សប្តាហ៍ ឬខែ និងទាញយករូបភាព Screenshot ផ្ញើជូនមាតាបិតា
            </p>
          </div>
        </div>

        {/* Action Buttons */}
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.48rem' }}>
          <Link
            href="/dashboard/attendance"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.35rem',
              padding: '0.46rem 0.78rem',
              borderRadius: '10px',
              borderWidth: '1px',
              borderStyle: 'solid',
              borderColor: 'var(--border-color)',
              background: 'var(--main-bg)',
              color: 'var(--text-primary)',
              fontSize: '0.79rem',
              fontWeight: 700,
              textDecoration: 'none',
            }}
          >
            <AppIcon name="clipboard-check" size={14} />
            <span>ស្រង់វត្តមាន</span>
          </Link>

          <button
            type="button"
            onClick={() => updateSettings({ showSummaryCards: !settings.showSummaryCards })}
            title={
              settings.showSummaryCards
                ? 'លាក់កាតសង្ខេបទាំង ៤ ខាងលើ (កុំឱ្យជាប់ពេល Screenshot)'
                : 'បង្ហាញកាតសង្ខេបទាំង ៤ ខាងលើឡើងវិញ'
            }
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.35rem',
              padding: '0.46rem 0.82rem',
              borderRadius: '10px',
              borderWidth: '1px',
              borderStyle: 'solid',
              borderColor: settings.showSummaryCards ? 'var(--border-color)' : '#0284c7',
              background: settings.showSummaryCards
                ? 'var(--main-bg)'
                : 'rgba(2, 132, 199, 0.12)',
              color: settings.showSummaryCards ? 'var(--text-primary)' : '#0284c7',
              fontSize: '0.79rem',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            <AppIcon name="eye" size={14} />
            <span>{settings.showSummaryCards ? 'លាក់កាតសង្ខេប' : 'បង្ហាញកាតសង្ខេប'}</span>
          </button>

          <button
            type="button"
            onClick={() => setIsSettingsOpen((prev) => !prev)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.35rem',
              padding: '0.46rem 0.82rem',
              borderRadius: '10px',
              borderWidth: '1px',
              borderStyle: 'solid',
              borderColor: isSettingsOpen ? '#4f46e5' : 'var(--border-color)',
              background: isSettingsOpen ? 'rgba(79, 70, 229, 0.14)' : 'var(--main-bg)',
              color: isSettingsOpen ? '#4f46e5' : 'var(--text-primary)',
              fontSize: '0.79rem',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            <AppIcon name="sliders" size={14} />
            <span>ការកំណត់ Font & ពណ៌</span>
          </button>

          <button
            type="button"
            onClick={handleCopyTelegramText}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.35rem',
              padding: '0.46rem 0.82rem',
              borderRadius: '10px',
              borderWidth: '1px',
              borderStyle: 'solid',
              borderColor: copiedText ? 'rgba(16, 185, 129, 0.45)' : 'var(--border-color)',
              background: copiedText ? 'rgba(16, 185, 129, 0.14)' : 'var(--main-bg)',
              color: copiedText ? '#059669' : 'var(--text-primary)',
              fontSize: '0.79rem',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            <AppIcon name={copiedText ? 'check' : 'copy'} size={14} />
            <span>{copiedText ? 'បានចម្លង!' : 'ចម្លងអត្ថបទ'}</span>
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
              gap: '0.35rem',
              padding: '0.46rem 0.85rem',
              borderRadius: '10px',
              borderWidth: '1px',
              borderStyle: 'solid',
              borderColor: 'rgba(124, 58, 237, 0.35)',
              background: 'rgba(124, 58, 237, 0.12)',
              color: '#7c3aed',
              fontSize: '0.79rem',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            <AppIcon name="maximize" size={14} />
            <span>ពេញអេក្រង់</span>
          </button>

          <button
            type="button"
            disabled={isExportingPng}
            onClick={() => handleExportPng('inline')}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.38rem',
              padding: '0.48rem 0.92rem',
              borderRadius: '10px',
              border: 'none',
              background: 'linear-gradient(135deg, #0d9488, #0284c7)',
              color: '#ffffff',
              fontSize: '0.8rem',
              fontWeight: 800,
              cursor: isExportingPng ? 'wait' : 'pointer',
              opacity: isExportingPng ? 0.72 : 1,
              boxShadow: '0 4px 12px rgba(13, 148, 136, 0.25)',
            }}
          >
            <AppIcon name="camera" size={15} />
            <span>{isExportingPng ? 'កំពុងបង្កើតរូប...' : `ទាញយក PNG (${settings.exportQuality}x)`}</span>
          </button>
        </div>
      </div>

      {/* 2. Period Selector & Scope Filters Card */}
      <div
        className="glass-panel"
        style={{
          padding: '0.95rem 1.15rem',
          borderRadius: '16px',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.85rem',
        }}
      >
        {/* Row 1: Period Switcher + Date Controls */}
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.75rem',
          }}
        >
          {/* Period Segmented Tabs */}
          <div
            style={{
              display: 'inline-flex',
              padding: '3px',
              borderRadius: '11px',
              background: 'var(--main-bg)',
              borderWidth: '1px',
              borderStyle: 'solid',
              borderColor: 'var(--border-color)',
              gap: '3px',
              flexWrap: 'wrap',
            }}
          >
            {PERIOD_TABS.map((tab) => {
              const active = settings.period === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => updateSettings({ period: tab.key })}
                  style={{
                    padding: '0.4rem 0.82rem',
                    borderRadius: '8px',
                    border: 'none',
                    background: active
                      ? 'linear-gradient(135deg, #2563eb, #0d9488)'
                      : 'transparent',
                    color: active ? '#ffffff' : 'var(--text-secondary)',
                    fontSize: '0.8rem',
                    fontWeight: 800,
                    cursor: 'pointer',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Contextual Date Stepper */}
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.45rem' }}>
            {settings.period === 'daily' && (
              <>
                <button
                  type="button"
                  onClick={() => setSelectedDate((d) => shiftYmdDays(d, -1))}
                  title="ថ្ងៃមុន"
                  style={{
                    width: '32px',
                    height: '32px',
                    borderRadius: '8px',
                    borderWidth: '1px',
                    borderStyle: 'solid',
                    borderColor: 'var(--border-color)',
                    background: 'var(--main-bg)',
                    color: 'var(--text-primary)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                  }}
                >
                  <AppIcon name="chevron-left" size={15} />
                </button>
                <label
                  style={{
                    position: 'relative',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.4rem',
                    padding: '0.4rem 0.8rem',
                    borderRadius: '9px',
                    borderWidth: '1px',
                    borderStyle: 'solid',
                    borderColor: 'var(--border-color)',
                    background: 'var(--main-bg)',
                    color: 'var(--primary-color, #2563eb)',
                    fontSize: '0.82rem',
                    fontWeight: 800,
                    cursor: 'pointer',
                  }}
                >
                  <AppIcon name="calendar" size={14} />
                  <span>{dateRange.periodLabelKh}</span>
                  <input
                    type="date"
                    value={selectedDate}
                    onChange={(e) => {
                      if (e.target.value) setSelectedDate(e.target.value);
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
                <button
                  type="button"
                  onClick={() => setSelectedDate((d) => shiftYmdDays(d, 1))}
                  title="ថ្ងៃបន្ទាប់"
                  style={{
                    width: '32px',
                    height: '32px',
                    borderRadius: '8px',
                    borderWidth: '1px',
                    borderStyle: 'solid',
                    borderColor: 'var(--border-color)',
                    background: 'var(--main-bg)',
                    color: 'var(--text-primary)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                  }}
                >
                  <AppIcon name="chevron-right" size={15} />
                </button>
                {selectedDate !== todayYmd && (
                  <button
                    type="button"
                    onClick={() => setSelectedDate(todayYmd)}
                    style={{
                      padding: '0.4rem 0.7rem',
                      borderRadius: '8px',
                      border: 'none',
                      background: 'rgba(37, 99, 235, 0.12)',
                      color: '#2563eb',
                      fontSize: '0.76rem',
                      fontWeight: 800,
                      cursor: 'pointer',
                    }}
                  >
                    ថ្ងៃនេះ
                  </button>
                )}
              </>
            )}

            {settings.period === 'weekly' && (
              <>
                <button
                  type="button"
                  onClick={() => setSelectedDate((d) => shiftYmdDays(d, -7))}
                  title="សប្តាហ៍មុន"
                  style={{
                    width: '32px',
                    height: '32px',
                    borderRadius: '8px',
                    borderWidth: '1px',
                    borderStyle: 'solid',
                    borderColor: 'var(--border-color)',
                    background: 'var(--main-bg)',
                    color: 'var(--text-primary)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                  }}
                >
                  <AppIcon name="chevron-left" size={15} />
                </button>
                <label
                  style={{
                    position: 'relative',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.4rem',
                    padding: '0.4rem 0.8rem',
                    borderRadius: '9px',
                    borderWidth: '1px',
                    borderStyle: 'solid',
                    borderColor: 'var(--border-color)',
                    background: 'var(--main-bg)',
                    color: 'var(--primary-color, #2563eb)',
                    fontSize: '0.82rem',
                    fontWeight: 800,
                    cursor: 'pointer',
                  }}
                >
                  <AppIcon name="calendar" size={14} />
                  <span>{dateRange.periodLabelKh}</span>
                  <input
                    type="date"
                    value={selectedDate}
                    onChange={(e) => {
                      if (e.target.value) setSelectedDate(e.target.value);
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
                <button
                  type="button"
                  onClick={() => setSelectedDate((d) => shiftYmdDays(d, 7))}
                  title="សប្តាហ៍បន្ទាប់"
                  style={{
                    width: '32px',
                    height: '32px',
                    borderRadius: '8px',
                    borderWidth: '1px',
                    borderStyle: 'solid',
                    borderColor: 'var(--border-color)',
                    background: 'var(--main-bg)',
                    color: 'var(--text-primary)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                  }}
                >
                  <AppIcon name="chevron-right" size={15} />
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedDate(todayYmd)}
                  style={{
                    padding: '0.4rem 0.7rem',
                    borderRadius: '8px',
                    border: 'none',
                    background: 'rgba(37, 99, 235, 0.12)',
                    color: '#2563eb',
                    fontSize: '0.76rem',
                    fontWeight: 800,
                    cursor: 'pointer',
                  }}
                >
                  សប្តាហ៍នេះ
                </button>
              </>
            )}

            {settings.period === 'monthly' && (
              <>
                <button
                  type="button"
                  onClick={() => setSelectedMonth((m) => shiftYearMonth(m, -1))}
                  title="ខែមុន"
                  style={{
                    width: '32px',
                    height: '32px',
                    borderRadius: '8px',
                    borderWidth: '1px',
                    borderStyle: 'solid',
                    borderColor: 'var(--border-color)',
                    background: 'var(--main-bg)',
                    color: 'var(--text-primary)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                  }}
                >
                  <AppIcon name="chevron-left" size={15} />
                </button>
                <KhmerMonthPicker value={selectedMonth} onChange={setSelectedMonth} label="ខែ៖" />
                <button
                  type="button"
                  onClick={() => setSelectedMonth((m) => shiftYearMonth(m, 1))}
                  title="ខែបន្ទាប់"
                  style={{
                    width: '32px',
                    height: '32px',
                    borderRadius: '8px',
                    borderWidth: '1px',
                    borderStyle: 'solid',
                    borderColor: 'var(--border-color)',
                    background: 'var(--main-bg)',
                    color: 'var(--text-primary)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                  }}
                >
                  <AppIcon name="chevron-right" size={15} />
                </button>
                {selectedMonth !== currentYm && (
                  <button
                    type="button"
                    onClick={() => setSelectedMonth(currentYm)}
                    style={{
                      padding: '0.4rem 0.7rem',
                      borderRadius: '8px',
                      border: 'none',
                      background: 'rgba(37, 99, 235, 0.12)',
                      color: '#2563eb',
                      fontSize: '0.76rem',
                      fontWeight: 800,
                      cursor: 'pointer',
                    }}
                  >
                    ខែនេះ
                  </button>
                )}
              </>
            )}

            {settings.period === 'custom' && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                  ចាប់ពី៖
                </span>
                <input
                  type="date"
                  className="input-field"
                  value={customStartDate}
                  onChange={(e) => {
                    if (e.target.value) setCustomStartDate(e.target.value);
                  }}
                  style={{ width: 'auto', padding: '0.36rem 0.6rem', fontSize: '0.8rem', background: 'var(--main-bg)' }}
                />
                <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                  ដល់៖
                </span>
                <input
                  type="date"
                  className="input-field"
                  value={customEndDate}
                  onChange={(e) => {
                    if (e.target.value) setCustomEndDate(e.target.value);
                  }}
                  style={{ width: 'auto', padding: '0.36rem 0.6rem', fontSize: '0.8rem', background: 'var(--main-bg)' }}
                />
              </div>
            )}
          </div>
        </div>

        {/* Row 2: Teacher, Class, Shift, Status & Search Filters */}
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: '0.55rem',
            paddingTop: '0.65rem',
            borderTopWidth: '1px',
            borderTopStyle: 'solid',
            borderTopColor: 'var(--border-color)',
          }}
        >
          <MultiSelectDropdown
            options={teacherOptions}
            selectedValues={selectedTeacherIds}
            onChange={(vals) => {
              setSelectedTeacherIds(vals);
              setQuickClassId('');
            }}
            allLabel="គ្រូ៖ ទាំងអស់"
            title="ជ្រើសរើសគ្រូបង្រៀន"
            searchable={true}
            searchPlaceholder="ស្វែងរកគ្រូ..."
            icon={<AppIcon name="users" size={14} />}
          />

          <MultiSelectDropdown
            options={classOptions}
            selectedValues={selectedClassIds}
            onChange={(vals) => {
              setSelectedClassIds(vals);
              setQuickClassId('');
            }}
            allLabel="ថ្នាក់៖ ទាំងអស់"
            title="ជ្រើសរើសថ្នាក់រៀន"
            searchable={true}
            searchPlaceholder="ស្វែងរកថ្នាក់..."
            icon={<AppIcon name="graduation-cap" size={14} />}
          />

          <div style={{ minWidth: '145px' }}>
            <CustomSelectDropdown
              options={shiftOptions}
              value={selectedShift}
              onChange={(val) => {
                setSelectedShift(val);
                setQuickClassId('');
              }}
              searchable={false}
              style={{
                padding: '0.4rem 0.72rem',
                fontSize: '0.8rem',
                fontWeight: 700,
                borderRadius: '9px',
                background: 'var(--main-bg)',
              }}
            />
          </div>

          {/* Absence Type Filter Pills */}
          <div
            style={{
              display: 'inline-flex',
              borderRadius: '9px',
              borderWidth: '1px',
              borderStyle: 'solid',
              borderColor: 'var(--border-color)',
              overflow: 'hidden',
              background: 'var(--main-bg)',
            }}
          >
            {(
              [
                { key: 'both', label: 'ទាំងអស់' },
                { key: 'absent', label: 'ឥតច្បាប់' },
                { key: 'permission', label: 'មានច្បាប់' },
              ] as { key: AbsenceStatusScope; label: string }[]
            ).map((opt) => {
              const active = settings.statusScope === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => updateSettings({ statusScope: opt.key })}
                  style={{
                    padding: '0.38rem 0.68rem',
                    border: 'none',
                    background: active
                      ? opt.key === 'absent'
                        ? '#dc2626'
                        : opt.key === 'permission'
                          ? '#d97706'
                          : '#2563eb'
                      : 'transparent',
                    color: active ? '#ffffff' : 'var(--text-secondary)',
                    fontSize: '0.76rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          {/* Min Missed Days Filter (for Weekly / Monthly / Custom) */}
          {isMultiDay && (
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
              <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                យ៉ាងតិច៖
              </span>
              {[1, 2, 3, 5].map((n) => {
                const active = settings.minMissedDays === n;
                return (
                  <button
                    key={n}
                    type="button"
                    onClick={() => updateSettings({ minMissedDays: n })}
                    style={{
                      padding: '0.32rem 0.55rem',
                      borderRadius: '7px',
                      borderWidth: '1px',
                      borderStyle: 'solid',
                      borderColor: active ? '#2563eb' : 'var(--border-color)',
                      background: active ? 'rgba(37, 99, 235, 0.14)' : 'var(--main-bg)',
                      color: active ? '#2563eb' : 'var(--text-secondary)',
                      fontSize: '0.74rem',
                      fontWeight: 800,
                      cursor: 'pointer',
                    }}
                  >
                    ≥{n} ថ្ងៃ
                  </button>
                );
              })}
            </div>
          )}

          {/* Compact 1-Column / 2-Column Layout Switcher */}
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.32rem' }}>
            <span
              style={{
                fontSize: '0.74rem',
                fontWeight: 700,
                color: 'var(--text-secondary)',
                whiteSpace: 'nowrap',
              }}
            >
              ប្លង់តារាង៖
            </span>
            <div
              style={{
                display: 'inline-flex',
                borderRadius: '9px',
                borderWidth: '1px',
                borderStyle: 'solid',
                borderColor: 'var(--border-color)',
                overflow: 'hidden',
                background: 'var(--main-bg)',
              }}
            >
              {BOARD_COLUMN_OPTIONS.map((opt) => {
                const active = settings.boardColumns === opt.key;
                return (
                  <button
                    key={String(opt.key)}
                    type="button"
                    onClick={() => updateSettings({ boardColumns: opt.key })}
                    title={
                      opt.key === 'auto'
                        ? 'ដាក់ 2 ជួរដោយស្វ័យប្រវត្តិពេលតារាងវែង'
                        : opt.key === 2
                          ? 'បង្ហាញជា 2 ជួរទន្ទឹមគ្នា'
                          : 'បង្ហាញជា 1 ជួរពេញ'
                    }
                    style={{
                      padding: '0.36rem 0.62rem',
                      border: 'none',
                      background: active ? '#0d9488' : 'transparent',
                      color: active ? '#ffffff' : 'var(--text-secondary)',
                      fontSize: '0.74rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Student Search */}
          <div style={{ position: 'relative', minWidth: '175px', flex: '1 1 175px', maxWidth: '250px' }}>
            <input
              type="text"
              value={studentSearch}
              onChange={(e) => setStudentSearch(e.target.value)}
              placeholder="ស្វែងរកសិស្ស / អត្តលេខ..."
              style={{
                width: '100%',
                padding: '0.4rem 1.85rem 0.4rem 0.72rem',
                borderRadius: '9px',
                borderWidth: '1px',
                borderStyle: 'solid',
                borderColor: 'var(--border-color)',
                background: 'var(--main-bg)',
                color: 'var(--text-primary)',
                fontSize: '0.79rem',
                outline: 'none',
              }}
            />
            <SearchClearButton
              visible={Boolean(studentSearch)}
              onClear={() => setStudentSearch('')}
              size={18}
              rightOffset="0.35rem"
              title="សម្អាត"
            />
          </div>
        </div>
      </div>

      {/* 3. Collapsible Admin Report Settings Panel */}
      {isSettingsOpen && (
        <div
          className="glass-panel animate-fade-in"
          style={{
            padding: '1rem 1.2rem',
            borderRadius: '16px',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.95rem',
            borderWidth: '1.5px',
            borderStyle: 'solid',
            borderColor: 'rgba(79, 70, 229, 0.3)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.6rem', flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <AppIcon name="sliders" size={16} style={{ color: '#4f46e5' }} />
              <h3 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                ការកំណត់ទម្រង់របាយការណ៍ និងផ្ទាំង Screenshot
              </h3>
            </div>
            <button
              type="button"
              onClick={handleResetSettings}
              style={{
                padding: '0.32rem 0.7rem',
                borderRadius: '8px',
                borderWidth: '1px',
                borderStyle: 'solid',
                borderColor: 'var(--border-color)',
                background: 'var(--main-bg)',
                color: 'var(--text-secondary)',
                fontSize: '0.75rem',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              កំណត់លំនាំដើមវិញ
            </button>
          </div>

          {/* Grouping, Sorting, Appearance */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
              gap: '0.85rem',
            }}
          >
            {/* Group By */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.38rem' }}>
              <div style={{ fontSize: '0.76rem', fontWeight: 800, color: 'var(--text-secondary)' }}>
                របៀបបែងចែកក្រុម
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
                {(
                  [
                    { key: 'class', label: 'តាមថ្នាក់រៀន' },
                    { key: 'teacher', label: 'តាមគ្រូបង្រៀន' },
                    { key: 'flat', label: 'តារាងរួមតែមួយ' },
                  ] as { key: AttendanceReportGroupBy; label: string }[]
                ).map((g) => (
                  <button
                    key={g.key}
                    type="button"
                    onClick={() => updateSettings({ groupBy: g.key })}
                    style={toggleChipStyle(settings.groupBy === g.key)}
                  >
                    {g.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Sort By */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.38rem' }}>
              <div style={{ fontSize: '0.76rem', fontWeight: 800, color: 'var(--text-secondary)' }}>
                លំដាប់តម្រៀប
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
                {(
                  [
                    { key: 'missedDesc', label: 'អវត្តមានច្រើនជាងគេ' },
                    { key: 'absentDesc', label: 'ឥតច្បាប់ច្រើនជាងគេ' },
                    { key: 'nameAsc', label: 'ឈ្មោះ ក–អ' },
                    { key: 'classAsc', label: 'តាមថ្នាក់' },
                  ] as { key: AttendanceReportSortBy; label: string }[]
                ).map((s) => (
                  <button
                    key={s.key}
                    type="button"
                    onClick={() => updateSettings({ sortBy: s.key })}
                    style={toggleChipStyle(settings.sortBy === s.key)}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Board Columns Layout */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.38rem' }}>
              <div style={{ fontSize: '0.76rem', fontWeight: 800, color: 'var(--text-secondary)' }}>
                ប្លង់តារាង (1 ជួរ / 2 ជួរ)
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
                {BOARD_COLUMN_OPTIONS.map((colOpt) => (
                  <button
                    key={String(colOpt.key)}
                    type="button"
                    onClick={() => updateSettings({ boardColumns: colOpt.key })}
                    style={toggleChipStyle(settings.boardColumns === colOpt.key)}
                  >
                    {colOpt.key === 'auto' ? 'ស្វ័យប្រវត្តិ (2 ជួរពេលវែង)' : colOpt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Extended Color Studio & Google Fonts (H1 / H2 / H3 / Body) */}
          <AttendanceReportStylePanel
            settings={settings}
            onUpdateSettings={updateSettings}
          />

          {/* Column & Element Visibility Toggles */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
            <div style={{ fontSize: '0.76rem', fontWeight: 800, color: 'var(--text-secondary)' }}>
              ជ្រើសរើសព័ត៌មានបង្ហាញលើតារាង Screenshot
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
              {(
                [
                  { key: 'showSchoolLogo', label: 'Logo សាលា' },
                  { key: 'showSummaryCards', label: 'កាតសង្ខេបទាំង ៤ ខាងលើ' },
                  { key: 'showStudentId', label: 'អត្តលេខសិស្ស' },
                  { key: 'showEnglishName', label: 'ឈ្មោះអង់គ្លេស' },
                  { key: 'showGender', label: 'ភេទ' },
                  { key: 'showClassName', label: 'ឈ្មោះថ្នាក់ (តារាងរួម)' },
                  { key: 'showAbsentDates', label: 'កាលបរិច្ឆេទអវត្តមាន' },
                  { key: 'showPresentCount', label: 'ចំនួនថ្ងៃមករៀន' },
                  { key: 'showParentPhone', label: 'ទូរស័ព្ទអាណាព្យាបាល' },
                  { key: 'includeDroppedStudents', label: 'រាប់សិស្សឈប់/ព្យួរ' },
                  { key: 'showFooterNote', label: 'សារជូនមាតាបិតាខាងក្រោម' },
                ] as { key: keyof AttendanceReportSettings; label: string }[]
              ).map((item) => {
                const active = Boolean(settings[item.key]);
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => updateSettings({ [item.key]: !active })}
                    style={toggleChipStyle(active)}
                  >
                    <AppIcon name={active ? 'check' : 'plus'} size={12} />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Custom Title & Parent Footer Message */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))',
              gap: '0.75rem',
            }}
          >
            <div>
              <label
                style={{
                  display: 'block',
                  fontSize: '0.76rem',
                  fontWeight: 700,
                  color: 'var(--text-secondary)',
                  marginBottom: '0.3rem',
                }}
              >
                ចំណងជើងរបាយការណ៍ផ្ទាល់ខ្លួន (ទុកទទេដើម្បីប្រើលំនាំដើម)
              </label>
              <input
                type="text"
                className="input-field"
                value={settings.customTitle}
                onChange={(e) => updateSettings({ customTitle: e.target.value })}
                placeholder={dateRange.defaultTitleKh}
                style={{ background: 'var(--main-bg)', fontSize: '0.82rem' }}
              />
            </div>

            <div>
              <label
                style={{
                  display: 'block',
                  fontSize: '0.76rem',
                  fontWeight: 700,
                  color: 'var(--text-secondary)',
                  marginBottom: '0.3rem',
                }}
              >
                សារផ្ញើជូនមាតាបិតា ឬអាណាព្យាបាល (ខាងក្រោមតារាង)
              </label>
              <input
                type="text"
                className="input-field"
                value={settings.footerNote}
                onChange={(e) => updateSettings({ footerNote: e.target.value })}
                placeholder="សូមមាតាបិតាជួយតាមដានវត្តមាន..."
                style={{ background: 'var(--main-bg)', fontSize: '0.82rem' }}
              />
            </div>
          </div>
        </div>
      )}

      {/* 4. Quick Per-Class Screenshot Chips (for 1-click single-class screenshot to parent groups) */}
      {report.classChips.length > 1 && (
        <div
          className="glass-panel"
          style={{
            padding: '0.68rem 0.9rem',
            borderRadius: '14px',
            display: 'flex',
            alignItems: 'center',
            gap: '0.42rem',
            overflowX: 'auto',
          }}
        >
          <span
            style={{
              fontSize: '0.74rem',
              fontWeight: 800,
              color: 'var(--text-secondary)',
              whiteSpace: 'nowrap',
              flexShrink: 0,
              marginRight: '0.2rem',
            }}
          >
            ច្រោះថ្នាក់ផ្ញើក្រុម៖
          </span>
          <button
            type="button"
            onClick={() => setQuickClassId('')}
            style={{
              padding: '0.34rem 0.72rem',
              borderRadius: '999px',
              borderWidth: '1px',
              borderStyle: 'solid',
              borderColor: !quickClassId ? '#2563eb' : 'var(--border-color)',
              background: !quickClassId
                ? 'linear-gradient(135deg, #2563eb, #0d9488)'
                : 'var(--main-bg)',
              color: !quickClassId ? '#ffffff' : 'var(--text-primary)',
              fontSize: '0.76rem',
              fontWeight: 800,
              cursor: 'pointer',
              whiteSpace: 'nowrap',
              flexShrink: 0,
            }}
          >
            គ្រប់ថ្នាក់ ({totalAbsencesBeforeQuickChip})
          </button>

          {report.classChips.map((chip) => {
            const active = quickClassId === chip.classId;
            return (
              <button
                key={chip.classId}
                type="button"
                onClick={() => setQuickClassId(active ? '' : chip.classId)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.32rem',
                  padding: '0.34rem 0.7rem',
                  borderRadius: '999px',
                  borderWidth: '1px',
                  borderStyle: 'solid',
                  borderColor: active ? '#7c3aed' : 'var(--border-color)',
                  background: active
                    ? 'linear-gradient(135deg, #7c3aed, #2563eb)'
                    : 'var(--main-bg)',
                  color: active ? '#ffffff' : 'var(--text-primary)',
                  fontSize: '0.75rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                  flexShrink: 0,
                }}
                title={`${chip.className} • គ្រូ៖ ${chip.teacherName}`}
              >
                <span>{chip.className}</span>
                <span
                  style={{
                    padding: '0.06rem 0.4rem',
                    borderRadius: '999px',
                    fontSize: '0.68rem',
                    fontWeight: 800,
                    background: active
                      ? 'rgba(255, 255, 255, 0.22)'
                      : chip.absentRowsCount > 0
                        ? 'rgba(239, 68, 68, 0.14)'
                        : 'rgba(16, 185, 129, 0.14)',
                    color: active
                      ? '#ffffff'
                      : chip.absentRowsCount > 0
                        ? '#dc2626'
                        : '#059669',
                  }}
                >
                  {chip.absentRowsCount}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* 5. Screenshot-Ready Parent Report Board */}
      <div ref={inlineBoardWrapRef}>
        <AttendanceReportBoard
          report={report}
          dateRange={dateRange}
          settings={settings}
          school={schoolMeta}
          scopeSubtitle={scopeSubtitle}
        />
      </div>

      {/* 6. Fullscreen Screenshot Mode Portal */}
      {isFullscreenShot &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            style={{
              position: 'fixed',
              inset: 0,
              zIndex: 20080,
              background: settings.boardTheme === 'dark' ? '#020617' : '#e2e8f0',
              overflowY: 'auto',
              padding: hideFullscreenToolbar ? '1rem' : '4.5rem 1.25rem 2rem 1.25rem',
            }}
          >
            {/* Floating Toolbar */}
            {!hideFullscreenToolbar ? (
              <div
                style={{
                  position: 'fixed',
                  top: '0.85rem',
                  left: '50%',
                  transform: 'translateX(-50%)',
                  zIndex: 20090,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.45rem',
                  flexWrap: 'wrap',
                  padding: '0.45rem 0.7rem',
                  borderRadius: '14px',
                  background: 'rgba(15, 23, 42, 0.9)',
                  backdropFilter: 'blur(8px)',
                  color: '#ffffff',
                  boxShadow: '0 14px 32px rgba(0, 0, 0, 0.3)',
                  maxWidth: 'calc(100vw - 1.5rem)',
                }}
              >
                <button
                  type="button"
                  disabled={isExportingPng}
                  onClick={() => handleExportPng('fullscreen')}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                    padding: '0.42rem 0.8rem',
                    borderRadius: '9px',
                    border: 'none',
                    background: '#0d9488',
                    color: '#ffffff',
                    fontSize: '0.78rem',
                    fontWeight: 800,
                    cursor: isExportingPng ? 'wait' : 'pointer',
                  }}
                >
                  <AppIcon name="download" size={14} />
                  <span>{isExportingPng ? 'កំពុងបង្កើត...' : `Save PNG (${settings.exportQuality}x)`}</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    updateSettings({ showSummaryCards: !settings.showSummaryCards })
                  }
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.32rem',
                    padding: '0.42rem 0.72rem',
                    borderRadius: '9px',
                    borderWidth: '1px',
                    borderStyle: 'solid',
                    borderColor: settings.showSummaryCards
                      ? 'rgba(255,255,255,0.2)'
                      : 'rgba(56, 189, 248, 0.55)',
                    background: settings.showSummaryCards
                      ? 'rgba(255,255,255,0.1)'
                      : 'rgba(14, 165, 233, 0.25)',
                    color: '#ffffff',
                    fontSize: '0.76rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  <AppIcon name="eye" size={14} />
                  <span>{settings.showSummaryCards ? 'លាក់កាត' : 'បង្ហាញកាត'}</span>
                </button>

                <div
                  style={{
                    display: 'inline-flex',
                    borderRadius: '9px',
                    borderWidth: '1px',
                    borderStyle: 'solid',
                    borderColor: 'rgba(255,255,255,0.2)',
                    overflow: 'hidden',
                    background: 'rgba(255,255,255,0.08)',
                  }}
                >
                  {BOARD_COLUMN_OPTIONS.map((colOpt) => {
                    const active = settings.boardColumns === colOpt.key;
                    return (
                      <button
                        key={String(colOpt.key)}
                        type="button"
                        onClick={() => updateSettings({ boardColumns: colOpt.key })}
                        style={{
                          padding: '0.4rem 0.58rem',
                          border: 'none',
                          background: active ? '#0d9488' : 'transparent',
                          color: '#ffffff',
                          fontSize: '0.74rem',
                          fontWeight: 700,
                          cursor: 'pointer',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {colOpt.shortLabel}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() =>
                    updateSettings({
                      boardTheme: settings.boardTheme === 'light' ? 'dark' : 'light',
                    })
                  }
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.32rem',
                    padding: '0.42rem 0.72rem',
                    borderRadius: '9px',
                    borderWidth: '1px',
                    borderStyle: 'solid',
                    borderColor: 'rgba(255,255,255,0.2)',
                    background: 'rgba(255,255,255,0.1)',
                    color: '#ffffff',
                    fontSize: '0.76rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  <AppIcon name={settings.boardTheme === 'light' ? 'moon' : 'sun'} size={14} />
                  <span>{settings.boardTheme === 'light' ? 'ងងឹត' : 'ស'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setHideFullscreenToolbar(true)}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.32rem',
                    padding: '0.42rem 0.72rem',
                    borderRadius: '9px',
                    borderWidth: '1px',
                    borderStyle: 'solid',
                    borderColor: 'rgba(255,255,255,0.2)',
                    background: 'rgba(255,255,255,0.1)',
                    color: '#ffffff',
                    fontSize: '0.76rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  <AppIcon name="eye" size={14} />
                  <span>លាក់របារ</span>
                </button>

                <button
                  type="button"
                  onClick={() => setIsFullscreenShot(false)}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.3rem',
                    padding: '0.42rem 0.72rem',
                    borderRadius: '9px',
                    border: 'none',
                    background: '#ef4444',
                    color: '#ffffff',
                    fontSize: '0.76rem',
                    fontWeight: 800,
                    cursor: 'pointer',
                  }}
                >
                  <AppIcon name="x" size={14} />
                  <span>បិទ</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setHideFullscreenToolbar(false)}
                title="បង្ហាញរបារវិញ"
                style={{
                  position: 'fixed',
                  bottom: '1rem',
                  right: '1rem',
                  zIndex: 20090,
                  padding: '0.42rem 0.75rem',
                  borderRadius: '999px',
                  border: 'none',
                  background: 'rgba(15, 23, 42, 0.65)',
                  color: '#ffffff',
                  fontSize: '0.73rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                បង្ហាញរបារ (ESC)
              </button>
            )}

            <div ref={fullscreenBoardWrapRef}>
              <AttendanceReportBoard
                report={report}
                dateRange={dateRange}
                settings={settings}
                school={schoolMeta}
                scopeSubtitle={scopeSubtitle}
                isFullModal={true}
              />
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}

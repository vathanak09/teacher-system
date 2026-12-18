"use client";
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppIcon } from '@/components/AppIcons';
import {
  IntStepper,
  SpecialTaskCell,
  StatusCountNoteCell,
} from '@/components/teacher-tracking/TrackingControls';
import {
  CompletionDropdownStatus,
  HOMEWORK_STATUS_LABELS,
  MonthlyTrackingDoc,
  TeacherWeekEntry,
  VIDEO_STATUS_LABELS,
  WEEK_META,
  WeekKey,
  applyDropdownStatusChange,
  applyStatusCountChange,
  countExamStages,
  getCurrentCalendarMonthKey,
  hasExamConfigActive,
  isExamWeek,
  normalizeEntry,
  resolveCurrentWeekForMonth,
} from '@/components/teacher-tracking/trackingModel';
import {
  classStudentTaskTrackerService,
  topicPrintRequestService,
  updateTeacherTrackingWeekEntry,
} from '@/services/db';
import {
  ADMIN_PARTICIPANT_ID,
  CommentThreadsMap,
  buildTrackingTaskThreadKey,
  subscribeAllCommentThreads,
} from '@/services/db/communicationService';
import CommentThreadButton from '@/components/communication/CommentThreadPopover';
import type { EnrichedClassSummary } from './dashboardMetrics';
import { TopicPrintCellList, TopicPrintRequestModal } from '@/components/teacher-tracking/TopicPrintRequestModal';
import StudentTaskTrackerModal from '@/components/classes/StudentTaskTrackerModal';
import { HomeworkWeekCellList } from '@/components/classes/HomeworkWeekCellList';
import {
  filterHomeworksForTeacherWeek,
  normalizeTaskTracker,
  sortTrackersNewestFirst,
  type ClassStudentTaskTracker,
} from '@/components/classes/studentTaskTrackerModel';
import {
  TeacherClassCopyOption,
  TopicPrintRequest,
  filterTopicPrintRequests,
  mergeRequestIntoTopicTitle,
} from '@/components/teacher-tracking/topicPrintModel';

interface TeacherWeeklyTrackingCardProps {
  teacherId: string;
  teacherName?: string;
  classes?: EnrichedClassSummary[];
  trackingMonth: string;
  trackingMonthKh: string;
  trackingDoc: MonthlyTrackingDoc | null;
  isAdminInspecting?: boolean;
}

type SaveStatus = 'idle' | 'pending' | 'saving' | 'saved' | 'error';

/** Extracts only Teacher-owned fields so Admin-owned attendance/exam fields in RTDB are untouched. */
const extractTeacherEditableFields = (entry: TeacherWeekEntry): Record<string, unknown> => ({
  topicDone: entry.topicDone,
  topicCount: entry.topicCount,
  topicTitle: entry.topicTitle,
  homeworkDone: entry.homeworkDone,
  homeworkStatus: entry.homeworkStatus,
  homeworkCount: entry.homeworkCount,
  homeworkNote: entry.homeworkNote,
  videoDone: entry.videoDone,
  videoStatus: entry.videoStatus,
  videoCount: entry.videoCount,
  videoUrl: entry.videoUrl,
  videoNote: entry.videoNote,
  taskDone: entry.taskDone,
  taskCount: entry.taskCount,
  taskDescription: entry.taskDescription,
});

const hasWeekEntryActivity = (entry: TeacherWeekEntry): boolean =>
  entry.topicDone ||
  entry.topicCount > 0 ||
  Boolean(entry.topicTitle.trim()) ||
  entry.homeworkCount > 0 ||
  entry.homeworkStatus !== 'none' ||
  Boolean(entry.homeworkNote.trim()) ||
  entry.videoCount > 0 ||
  entry.videoStatus !== 'none' ||
  Boolean(entry.videoUrl.trim()) ||
  Boolean(entry.videoNote.trim()) ||
  entry.taskDone ||
  entry.taskCount > 0 ||
  Boolean(entry.taskDescription.trim());

export default function TeacherWeeklyTrackingCard({
  teacherId,
  teacherName = '',
  classes = [],
  trackingMonth,
  trackingMonthKh,
  trackingDoc,
  isAdminInspecting = false,
}: TeacherWeeklyTrackingCardProps) {
  const [allPrintRequests, setAllPrintRequests] = useState<TopicPrintRequest[]>([]);
  const [allTrackers, setAllTrackers] = useState<ClassStudentTaskTracker[]>([]);
  const [commentThreads, setCommentThreads] = useState<CommentThreadsMap>({});
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);
  const [editingPrintRequest, setEditingPrintRequest] = useState<TopicPrintRequest | null>(null);
  const [homeworkModalState, setHomeworkModalState] = useState<{
    open: boolean;
    createNew?: boolean;
    classId?: string | null;
    trackerId?: string | null;
  }>({ open: false });

  useEffect(() => {
    const unsub = topicPrintRequestService.subscribeAll((list) => {
      setAllPrintRequests(filterTopicPrintRequests(list, { status: 'all' }));
    });
    const unsubTrackers = classStudentTaskTrackerService.subscribeAll((list) => {
      setAllTrackers(
        sortTrackersNewestFirst(
          (list || [])
            .map(normalizeTaskTracker)
            .filter((it): it is ClassStudentTaskTracker => Boolean(it))
        )
      );
    });
    const unsubComments = subscribeAllCommentThreads((map) => {
      setCommentThreads(map);
    });
    return () => {
      unsub();
      unsubTrackers();
      unsubComments();
    };
  }, []);

  const modalClasses = useMemo(
    () => (Array.isArray(classes) ? classes.map((ec) => ec.cls).filter(Boolean) : []),
    [classes]
  );

  const modalAllStudents = useMemo(() => {
    const map = new Map<string, any>();
    (Array.isArray(classes) ? classes : []).forEach((ec) => {
      (Array.isArray(ec.activeStudents) ? ec.activeStudents : []).forEach((st) => {
        if (st?.id && !map.has(String(st.id))) map.set(String(st.id), st);
      });
    });
    return Array.from(map.values());
  }, [classes]);

  const teacherClassIds = useMemo(
    () => new Set(modalClasses.map((c) => String(c.id || '')).filter(Boolean)),
    [modalClasses]
  );

  const classOptions = useMemo<TeacherClassCopyOption[]>(() => {
    if (!Array.isArray(classes) || classes.length === 0) return [];
    return classes.map((ec) => ({
      id: String(ec.cls?.id || ''),
      name: String(ec.cls?.className || ec.cls?.classCode || 'ថ្នាក់រៀន'),
      activeStudentCount: Array.isArray(ec.activeStudents) ? ec.activeStudents.length : 0,
    }));
  }, [classes]);
  const enableWeek5 = useMemo(() => {
    const [y, m] = trackingMonth.split('-').map(Number);
    const daysInMonth = y && m ? new Date(y, m, 0).getDate() : 30;
    const defaultHasWeek5 = daysInMonth > 28;
    const hasAnyW5Data =
      Boolean(trackingDoc?.examSchedules?.w5 && hasExamConfigActive(trackingDoc.examSchedules.w5)) ||
      Object.values(trackingDoc?.records || {}).some((teacherRec) => Boolean(teacherRec?.w5));
    return trackingDoc?.enableWeek5 !== undefined
      ? Boolean(trackingDoc.enableWeek5) || hasAnyW5Data
      : defaultHasWeek5 || hasAnyW5Data;
  }, [trackingMonth, trackingDoc]);

  const activeWeeks = useMemo(
    () => (enableWeek5 ? WEEK_META : WEEK_META.slice(0, 4)),
    [enableWeek5]
  );

  const hasManualWeekSelectionRef = useRef(false);
  const [selectedWeek, setSelectedWeek] = useState<WeekKey>(() =>
    resolveCurrentWeekForMonth(trackingMonth, enableWeek5, trackingDoc?.weekLabels)
  );

  const serverEntry = useMemo(
    () => normalizeEntry(trackingDoc?.records?.[teacherId]?.[selectedWeek]),
    [trackingDoc, teacherId, selectedWeek]
  );

  const weekPrintRequests = useMemo(
    () =>
      allPrintRequests.filter(
        (r) =>
          r.monthKey === trackingMonth &&
          r.weekKey === selectedWeek &&
          r.teacherId === teacherId
      ),
    [allPrintRequests, trackingMonth, selectedWeek, teacherId]
  );

  const weekHomeworks = useMemo(
    () =>
      filterHomeworksForTeacherWeek(allTrackers, {
        monthKey: trackingMonth,
        weekKey: selectedWeek,
        teacherId,
        teacherClassIds,
      }),
    [allTrackers, trackingMonth, selectedWeek, teacherId, teacherClassIds]
  );

  const hasPrintedWeekRequest = useMemo(
    () => weekPrintRequests.some((r) => r.status === 'printed'),
    [weekPrintRequests]
  );

  const [draftEntry, setDraftEntry] = useState<TeacherWeekEntry>(serverEntry);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle');

  const latestDraftRef = useRef<TeacherWeekEntry>(serverEntry);
  const isDirtyRef = useRef(false);
  const editSeqRef = useRef(0);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingPayloadRef = useRef<{
    month: string;
    teacherId: string;
    week: WeekKey;
    entry: TeacherWeekEntry;
    seq: number;
  } | null>(null);

  const persistEntry = useCallback(
    async (
      monthKey: string,
      targetTeacherId: string,
      weekKey: WeekKey,
      entryToSave: TeacherWeekEntry,
      seq: number
    ) => {
      if (!monthKey || !targetTeacherId || targetTeacherId === 'me') return;
      setSaveStatus('saving');
      try {
        await updateTeacherTrackingWeekEntry(
          monthKey,
          targetTeacherId,
          weekKey,
          extractTeacherEditableFields(entryToSave)
        );
        if (editSeqRef.current === seq) {
          isDirtyRef.current = false;
          setSaveStatus('saved');
        }
      } catch (err) {
        console.error('Failed saving teacher self-tracking entry:', err);
        setSaveStatus('error');
      }
    },
    []
  );

  const flushPendingSave = useCallback(() => {
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    const pending = pendingPayloadRef.current;
    if (pending) {
      pendingPayloadRef.current = null;
      void persistEntry(
        pending.month,
        pending.teacherId,
        pending.week,
        pending.entry,
        pending.seq
      );
    }
  }, [persistEntry]);

  // Flush unsaved edits before resetting when month or teacher changes
  useEffect(() => {
    flushPendingSave();
    isDirtyRef.current = false;
    hasManualWeekSelectionRef.current = false;
    setSelectedWeek(resolveCurrentWeekForMonth(trackingMonth, enableWeek5, trackingDoc?.weekLabels));
    setSaveStatus('idle');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trackingMonth, teacherId]);

  // Sync automatically to current calendar/label week when trackingDoc updates asynchronously
  useEffect(() => {
    if (hasManualWeekSelectionRef.current || isDirtyRef.current) return;
    const autoWeek = resolveCurrentWeekForMonth(trackingMonth, enableWeek5, trackingDoc?.weekLabels);
    setSelectedWeek((prev) => (prev === autoWeek ? prev : autoWeek));
  }, [trackingMonth, enableWeek5, trackingDoc?.weekLabels]);

  // Keep selectedWeek valid if Week 5 gets toggled off
  useEffect(() => {
    if (!enableWeek5 && selectedWeek === 'w5') {
      flushPendingSave();
      isDirtyRef.current = false;
      setSelectedWeek('w4');
    }
  }, [enableWeek5, selectedWeek, flushPendingSave]);

  // Hydrate draft from RTDB when user does not have unsaved local edits
  useEffect(() => {
    if (!isDirtyRef.current) {
      setDraftEntry(serverEntry);
      latestDraftRef.current = serverEntry;
    }
  }, [serverEntry]);

  // Flush any debounced text edit on unmount
  useEffect(() => {
    return () => {
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      const pending = pendingPayloadRef.current;
      if (pending && pending.teacherId && pending.teacherId !== 'me') {
        pendingPayloadRef.current = null;
        void updateTeacherTrackingWeekEntry(
          pending.month,
          pending.teacherId,
          pending.week,
          extractTeacherEditableFields(pending.entry)
        );
      }
    };
  }, []);

  const handleSelectWeek = (nextWeek: WeekKey) => {
    if (nextWeek === selectedWeek) return;
    hasManualWeekSelectionRef.current = true;
    flushPendingSave();
    isDirtyRef.current = false;
    const nextServerEntry = normalizeEntry(trackingDoc?.records?.[teacherId]?.[nextWeek]);
    latestDraftRef.current = nextServerEntry;
    setDraftEntry(nextServerEntry);
    setSelectedWeek(nextWeek);
    setSaveStatus('idle');
  };

  const applyMutation = useCallback(
    (updater: (prev: TeacherWeekEntry) => TeacherWeekEntry, immediate = false) => {
      const nextEntry = updater(latestDraftRef.current);
      latestDraftRef.current = nextEntry;
      setDraftEntry(nextEntry);
      isDirtyRef.current = true;
      const nextSeq = ++editSeqRef.current;

      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }

      if (immediate) {
        pendingPayloadRef.current = null;
        void persistEntry(trackingMonth, teacherId, selectedWeek, nextEntry, nextSeq);
      } else {
        pendingPayloadRef.current = {
          month: trackingMonth,
          teacherId,
          week: selectedWeek,
          entry: nextEntry,
          seq: nextSeq,
        };
        setSaveStatus('pending');
        saveTimerRef.current = setTimeout(() => {
          saveTimerRef.current = null;
          const pending = pendingPayloadRef.current;
          pendingPayloadRef.current = null;
          if (pending) {
            void persistEntry(
              pending.month,
              pending.teacherId,
              pending.week,
              pending.entry,
              pending.seq
            );
          }
        }, 650);
      }
    },
    [trackingMonth, teacherId, selectedWeek, persistEntry]
  );

  // Live monthly totals (uses local draftEntry for selectedWeek so KPIs respond instantly)
  const monthlyStats = useMemo(() => {
    let topics = 0;
    let homework = 0;
    let videos = 0;
    let tasks = 0;
    let tasksDone = 0;
    let permissionDays = 0;
    let absentDays = 0;
    let lateCount = 0;
    let lateMinutes = 0;

    for (const wkMeta of activeWeeks) {
      const wkEntry =
        wkMeta.key === selectedWeek
          ? draftEntry
          : normalizeEntry(trackingDoc?.records?.[teacherId]?.[wkMeta.key]);
      topics += wkEntry.topicCount > 0 ? wkEntry.topicCount : wkEntry.topicDone ? 1 : 0;
      homework += wkEntry.homeworkCount;
      videos += wkEntry.videoCount;
      tasks += wkEntry.taskCount;
      if (wkEntry.taskDone) tasksDone += 1;
      permissionDays += wkEntry.permissionDays;
      absentDays += wkEntry.absentDays;
      lateCount += wkEntry.lateCount;
      lateMinutes += wkEntry.lateMinutes;
    }

    const w4Entry =
      selectedWeek === 'w4'
        ? draftEntry
        : normalizeEntry(trackingDoc?.records?.[teacherId]?.w4);
    const examStagesDone = countExamStages(w4Entry);

    return {
      topics,
      homework,
      videos,
      tasks,
      tasksDone,
      permissionDays,
      absentDays,
      lateCount,
      lateMinutes,
      examStagesDone,
      w4ExamNote: w4Entry.examNote,
    };
  }, [activeWeeks, selectedWeek, draftEntry, trackingDoc, teacherId]);

  const weekLabels = trackingDoc?.weekLabels || {};
  const examSchedules = trackingDoc?.examSchedules || {};
  const currentWeekMeta = activeWeeks.find((w) => w.key === selectedWeek) || activeWeeks[0];
  const currentCalendarWeekKey: WeekKey | null =
    trackingMonth === getCurrentCalendarMonthKey()
      ? resolveCurrentWeekForMonth(trackingMonth, enableWeek5, trackingDoc?.weekLabels)
      : null;

  return (
    <section
      className="dashboard-section"
      style={
        {
          '--section-accent': '#0d9488',
        } as React.CSSProperties
      }
    >
      <style>{`
        .teacher-weekly-entry-grid {
          display: grid;
          grid-template-columns: minmax(0, 1fr);
          gap: 0.85rem;
        }
        @media (min-width: 768px) {
          .teacher-weekly-entry-grid {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
        }
      `}</style>

      {/* Card Header + Live Save State */}
      <div className="dashboard-section-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.7rem', minWidth: 0, flex: '1 1 240px' }}>
          <div className="dashboard-section-icon">
            <AppIcon name="clipboard-check" size={18} strokeWidth={2.2} />
          </div>
          <div style={{ minWidth: 0 }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.45rem',
                flexWrap: 'wrap',
              }}
            >
              <h2 className="dashboard-section-title">
                តាមដាន និងកត់ត្រាការងារប្រចាំសប្តាហ៍
              </h2>
              <span className="dashboard-section-badge">
                ខែ {trackingMonthKh}
              </span>
              {isAdminInspecting && (
                <span
                  style={{
                    padding: '0.12rem 0.5rem',
                    borderRadius: '999px',
                    fontSize: '0.7rem',
                    fontWeight: 700,
                    background: 'rgba(245, 158, 11, 0.14)',
                    color: '#d97706',
                  }}
                >
                  Admin View
                </span>
              )}
            </div>
            <p className="dashboard-section-subtitle">
              បញ្ចូលចំនួន Topic, កិច្ចការផ្ទះ, ថតវីដេអូ និងកិច្ចការពិសេស / ថ្នាក់ពិសេសដោយខ្លួនឯង (ភ្ជាប់ផ្ទាល់ជាមួយប្រព័ន្ធ Admin)
            </p>
          </div>
        </div>

        <div className="dashboard-section-actions">
          {saveStatus === 'pending' && (
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.3rem',
                fontSize: '0.75rem',
                fontWeight: 700,
                color: '#d97706',
                background: 'rgba(245, 158, 11, 0.12)',
                padding: '0.28rem 0.6rem',
                borderRadius: '999px',
              }}
            >
              <AppIcon name="clock" size={13} />
              កំពុងរង់ចាំរក្សាទុក...
            </span>
          )}
          {saveStatus === 'saving' && (
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.3rem',
                fontSize: '0.75rem',
                fontWeight: 700,
                color: '#0284c7',
                background: 'rgba(2, 132, 199, 0.12)',
                padding: '0.28rem 0.6rem',
                borderRadius: '999px',
              }}
            >
              <AppIcon name="refresh-cw" size={13} />
              កំពុងរក្សាទុក...
            </span>
          )}
          {saveStatus === 'saved' && (
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.3rem',
                fontSize: '0.75rem',
                fontWeight: 700,
                color: '#059669',
                background: 'rgba(16, 185, 129, 0.12)',
                padding: '0.28rem 0.6rem',
                borderRadius: '999px',
              }}
            >
              <AppIcon name="check-circle" size={13} />
              រក្សាទុករួចរាល់
            </span>
          )}
          {saveStatus === 'error' && (
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.3rem',
                fontSize: '0.75rem',
                fontWeight: 700,
                color: '#dc2626',
                background: 'rgba(220, 38, 38, 0.12)',
                padding: '0.28rem 0.6rem',
                borderRadius: '999px',
              }}
            >
              <AppIcon name="alert-triangle" size={13} />
              មានបញ្ហារក្សាទុក
            </span>
          )}

          {(saveStatus === 'pending' || saveStatus === 'error') && (
            <button
              type="button"
              onClick={() => {
                if (saveStatus === 'error') {
                  const seq = ++editSeqRef.current;
                  void persistEntry(
                    trackingMonth,
                    teacherId,
                    selectedWeek,
                    latestDraftRef.current,
                    seq
                  );
                } else {
                  flushPendingSave();
                }
              }}
              style={{
                padding: '0.32rem 0.72rem',
                borderRadius: '8px',
                border: '1px solid #0d9488',
                background: '#0d9488',
                color: '#ffffff',
                fontSize: '0.76rem',
                fontWeight: 700,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.3rem',
              }}
            >
              <AppIcon name="check" size={13} strokeWidth={2.6} />
              រក្សាទុកឥឡូវ
            </button>
          )}
        </div>
      </div>

      <div className="dashboard-section-body">
      {/* Week Selector Tabs */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.45rem',
          flexWrap: 'wrap',
          padding: '0.35rem',
          borderRadius: '12px',
          background: 'var(--main-bg)',
          border: '1px solid var(--border-color)',
        }}
      >
        {activeWeeks.map((wkMeta) => {
          const isSelected = wkMeta.key === selectedWeek;
          const wkEntry =
            wkMeta.key === selectedWeek
              ? draftEntry
              : normalizeEntry(trackingDoc?.records?.[teacherId]?.[wkMeta.key]);
          const hasActivity = hasWeekEntryActivity(wkEntry);
          const customLabel = weekLabels[wkMeta.key]?.trim();
          const hasExam =
            isExamWeek(wkMeta.key) || hasExamConfigActive(examSchedules[wkMeta.key]);
          const isThisWeek = wkMeta.key === currentCalendarWeekKey;

          return (
            <button
              key={wkMeta.key}
              type="button"
              onClick={() => handleSelectWeek(wkMeta.key)}
              style={{
                flex: '1 1 auto',
                minWidth: '108px',
                padding: '0.45rem 0.65rem',
                borderRadius: '9px',
                border: isSelected
                  ? '1px solid #0d9488'
                  : '1px solid transparent',
                background: isSelected ? 'rgba(13, 148, 136, 0.12)' : 'transparent',
                color: isSelected ? '#0f766e' : 'var(--text-secondary)',
                fontWeight: isSelected ? 800 : 600,
                fontSize: '0.78rem',
                cursor: 'pointer',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'flex-start',
                gap: '0.12rem',
                textAlign: 'left',
                transition: 'all 0.15s ease',
              }}
            >
              <div
                style={{
                  width: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '0.3rem',
                }}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                  <span>{wkMeta.label}</span>
                  {isThisWeek && (
                    <span
                      style={{
                        fontSize: '0.64rem',
                        fontWeight: 800,
                        padding: '0.06rem 0.36rem',
                        borderRadius: '999px',
                        background: 'rgba(16, 185, 129, 0.16)',
                        color: '#10b981',
                      }}
                    >
                      សប្តាហ៍នេះ
                    </span>
                  )}
                </span>
                <span
                  style={{
                    width: '8px',
                    height: '8px',
                    borderRadius: '50%',
                    background: hasActivity ? '#10b981' : 'rgba(148, 163, 184, 0.45)',
                    flexShrink: 0,
                  }}
                />
              </div>
              {(customLabel || hasExam) && (
                <span
                  style={{
                    fontSize: '0.68rem',
                    fontWeight: 600,
                    color: hasExam ? '#7c3aed' : 'var(--text-muted)',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    maxWidth: '100%',
                  }}
                >
                  {customLabel || (hasExam ? 'សប្តាហ៍ប្រឡង' : '')}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Active Week Banner */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.6rem',
          flexWrap: 'wrap',
          fontSize: '0.76rem',
          color: 'var(--text-secondary)',
        }}
      >
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
          <AppIcon name="calendar" size={14} style={{ color: '#0d9488' }} />
          <span>
            កំពុងបញ្ចូលទិន្នន័យ៖{' '}
            <strong style={{ color: 'var(--text-primary)' }}>
              {currentWeekMeta?.label}
              {weekLabels[selectedWeek]?.trim() ? ` (${weekLabels[selectedWeek]?.trim()})` : ''}
            </strong>
          </span>
        </div>
        {(draftEntry.note.trim() ||
          draftEntry.permissionDays > 0 ||
          draftEntry.absentDays > 0 ||
          draftEntry.lateCount > 0) && (
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            {draftEntry.permissionDays > 0 && (
              <span style={{ color: '#0284c7', fontWeight: 700 }}>
                ច្បាប់: {draftEntry.permissionDays}
              </span>
            )}
            {draftEntry.absentDays > 0 && (
              <span style={{ color: '#dc2626', fontWeight: 700 }}>
                អត់ច្បាប់: {draftEntry.absentDays}
              </span>
            )}
            {draftEntry.lateCount > 0 && (
              <span style={{ color: '#d97706', fontWeight: 700 }}>
                យឺត: {draftEntry.lateCount} ({draftEntry.lateMinutes} នាទី)
              </span>
            )}
          </div>
        )}
      </div>

      {/* 4 Interactive Panels (Topic, Homework, Video, Special Task / Class) */}
      <div className="teacher-weekly-entry-grid">
        {/* 1. Topic */}
        <div
          style={{
            padding: '0.85rem',
            borderRadius: '14px',
            background: 'var(--main-bg)',
            border: '1px solid var(--border-color)',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.5rem',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '0.5rem',
            }}
          >
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.4rem',
                fontSize: '0.83rem',
                fontWeight: 800,
                color: 'var(--text-primary)',
              }}
            >
              <AppIcon name="book-open" size={15} style={{ color: '#059669' }} />
              រៀន Topic (ចំនួន & ចំណងជើង)
            </span>
            <button
              type="button"
              onClick={() => {
                setEditingPrintRequest(null);
                setIsPrintModalOpen(true);
              }}
              style={{
                minHeight: '38px',
                padding: '0.45rem 1rem',
                borderRadius: '11px',
                border: '1px solid rgba(59, 130, 246, 0.55)',
                background: 'linear-gradient(135deg, #2563eb 0%, #4f46e5 100%)',
                color: '#ffffff',
                fontSize: '0.86rem',
                fontWeight: 800,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.4rem',
                whiteSpace: 'nowrap',
                boxShadow: '0 4px 14px rgba(37, 99, 235, 0.32)',
                letterSpacing: '0.01em',
              }}
              title="ស្នើឱ្យសាលា Print Topic ដោយភ្ជាប់ Post ID ឬលីងមេរៀន"
            >
              <AppIcon name="printer" size={16} />
              <span>+ ស្នើ Print Topic</span>
            </button>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
            <button
              type="button"
              onClick={() =>
                applyMutation((prev) => {
                  const nextDone = !prev.topicDone;
                  return {
                    ...prev,
                    topicDone: nextDone,
                    topicCount: nextDone ? Math.max(1, prev.topicCount) : 0,
                  };
                }, true)
              }
              style={{
                flex: 1,
                height: '32px',
                padding: '0 0.65rem',
                borderRadius: '8px',
                border: draftEntry.topicDone
                  ? '1px solid #10b981'
                  : '1px solid var(--border-color)',
                background: draftEntry.topicDone
                  ? 'rgba(16, 185, 129, 0.14)'
                  : 'var(--surface-bg)',
                color: draftEntry.topicDone ? '#059669' : 'var(--text-secondary)',
                fontWeight: 700,
                fontSize: '0.78rem',
                cursor: 'pointer',
                whiteSpace: 'nowrap',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '0.3rem',
              }}
            >
              {draftEntry.topicDone && <AppIcon name="check" size={13} strokeWidth={2.8} />}
              <span>{draftEntry.topicDone ? 'បានរៀន Topic' : 'មិនទាន់រៀន'}</span>
            </button>

            <IntStepper
              value={draftEntry.topicCount}
              onChange={(val, imm) =>
                applyMutation(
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
            value={draftEntry.topicTitle}
            rows={2}
            onChange={(e) =>
              applyMutation((prev) => ({ ...prev, topicTitle: e.target.value }), false)
            }
            placeholder="ចំណងជើង ឬ ការបរិយាយ Topic ដែលបានបង្រៀន..."
            style={{
              width: '100%',
              padding: '0.38rem 0.55rem',
              borderRadius: '8px',
              border: '1px solid var(--border-color)',
              background: 'var(--surface-bg)',
              color: 'var(--text-primary)',
              fontSize: '0.77rem',
              lineHeight: 1.4,
              resize: 'vertical',
              minHeight: '48px',
              fontFamily: 'inherit',
              outline: 'none',
            }}
          />

          {hasPrintedWeekRequest && (
            <div
              style={{
                padding: '0.38rem 0.55rem',
                borderRadius: '8px',
                background: 'rgba(16, 185, 129, 0.14)',
                border: '1px solid rgba(16, 185, 129, 0.32)',
                color: '#059669',
                fontSize: '0.73rem',
                fontWeight: 800,
                display: 'flex',
                alignItems: 'center',
                gap: '0.35rem',
              }}
            >
              <AppIcon name="check-circle" size={14} />
              <span>សាលាបាន Print Topic រួចរាល់ — អាចមកយកឯកសារបាន!</span>
            </div>
          )}

          <TopicPrintCellList
            requests={weekPrintRequests}
            canToggleStatus={Boolean(isAdminInspecting)}
            actorName={isAdminInspecting ? 'Admin' : teacherName}
            actorId={isAdminInspecting ? ADMIN_PARTICIPANT_ID : teacherId}
            actorRole={isAdminInspecting ? 'admin' : 'teacher'}
            commentsMap={commentThreads}
            onEdit={(req) => {
              setEditingPrintRequest(req);
              setIsPrintModalOpen(true);
            }}
          />

          <div style={{ marginTop: '0.15rem' }}>
            <CommentThreadButton
              threadKey={buildTrackingTaskThreadKey(trackingMonth, teacherId, selectedWeek, 'topic')}
              title={`មតិលើ រៀន Topic (${currentWeekMeta?.label || selectedWeek})`}
              subtitle={`${teacherName || 'គ្រូបង្រៀន'} • ខែ ${trackingMonthKh}`}
              actorId={isAdminInspecting ? ADMIN_PARTICIPANT_ID : teacherId}
              actorName={isAdminInspecting ? 'Admin' : teacherName || 'គ្រូបង្រៀន'}
              actorRole={isAdminInspecting ? 'admin' : 'teacher'}
              notifyRecipientId={isAdminInspecting ? teacherId : ADMIN_PARTICIPANT_ID}
              notifyHref={
                isAdminInspecting
                  ? '/dashboard'
                  : `/dashboard/teacher-tracking?month=${trackingMonth}&teacherId=${teacherId}`
              }
              prefetchedComments={
                commentThreads[
                  buildTrackingTaskThreadKey(trackingMonth, teacherId, selectedWeek, 'topic')
                ] || []
              }
              compact
              showLatestPreview
            />
          </div>
        </div>

        {/* 2. Homework */}
        <div
          style={{
            padding: '0.85rem',
            borderRadius: '14px',
            background: 'var(--main-bg)',
            border: '1px solid var(--border-color)',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.5rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.4rem', flexWrap: 'wrap' }}>
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.4rem',
                fontSize: '0.83rem',
                fontWeight: 800,
                color: 'var(--text-primary)',
              }}
            >
              <AppIcon name="file-text" size={15} style={{ color: '#4f46e5' }} />
              កិច្ចការផ្ទះ (Homework)
            </span>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={() =>
                  setHomeworkModalState({
                    open: true,
                    createNew: true,
                    classId: modalClasses[0]?.id || null,
                    trackerId: null,
                  })
                }
                style={{
                  minHeight: '34px',
                  padding: '0.35rem 0.78rem',
                  borderRadius: '10px',
                  border: '1px solid rgba(16, 185, 129, 0.5)',
                  background: 'linear-gradient(135deg, #059669 0%, #2563eb 100%)',
                  color: '#ffffff',
                  fontSize: '0.79rem',
                  fontWeight: 800,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.32rem',
                  whiteSpace: 'nowrap',
                  boxShadow: '0 3px 10px rgba(37, 99, 235, 0.25)',
                }}
                title="បន្ថែមកិច្ចការផ្ទះដាក់ឱ្យថ្នាក់ (Title, រូបភាព/R2, មេរៀនក្នុង App, បញ្ជីសិស្ស & Screenshot មាតាបិតា)"
              >
                <AppIcon name="plus" size={14} />
                <span>Add Homework</span>
              </button>
              <CommentThreadButton
                threadKey={buildTrackingTaskThreadKey(trackingMonth, teacherId, selectedWeek, 'homework')}
                title={`មតិលើ កិច្ចការផ្ទះ (${currentWeekMeta?.label || selectedWeek})`}
                subtitle={`${teacherName || 'គ្រូបង្រៀន'} • ខែ ${trackingMonthKh}`}
                actorId={isAdminInspecting ? ADMIN_PARTICIPANT_ID : teacherId}
                actorName={isAdminInspecting ? 'Admin' : teacherName || 'គ្រូបង្រៀន'}
                actorRole={isAdminInspecting ? 'admin' : 'teacher'}
                notifyRecipientId={isAdminInspecting ? teacherId : ADMIN_PARTICIPANT_ID}
                notifyHref={
                  isAdminInspecting
                    ? '/dashboard'
                    : `/dashboard/teacher-tracking?month=${trackingMonth}&teacherId=${teacherId}`
                }
                prefetchedComments={
                  commentThreads[
                    buildTrackingTaskThreadKey(trackingMonth, teacherId, selectedWeek, 'homework')
                  ] || []
                }
                compact
              />
            </div>
          </div>

          <StatusCountNoteCell
            status={draftEntry.homeworkStatus}
            count={draftEntry.homeworkCount}
            note={draftEntry.homeworkNote}
            labels={HOMEWORK_STATUS_LABELS}
            notePlaceholder="ការបរិយាយ / មតិបន្ថែមលើកិច្ចការផ្ទះ..."
            onStatusChange={(nextStatus: CompletionDropdownStatus) =>
              applyMutation(
                (prev) => applyDropdownStatusChange(prev, 'homework', nextStatus),
                true
              )
            }
            onCountChange={(val, imm) =>
              applyMutation((prev) => applyStatusCountChange(prev, 'homework', val), imm)
            }
            onNoteChange={(text) =>
              applyMutation((prev) => ({ ...prev, homeworkNote: text }), false)
            }
          />

          <HomeworkWeekCellList
            items={weekHomeworks}
            allTrackers={allTrackers}
            classes={modalClasses}
            allStudents={modalAllStudents}
            compact={false}
            onOpenTracker={(hw) =>
              setHomeworkModalState({
                open: true,
                createNew: false,
                classId: hw.classId,
                trackerId: hw.id,
              })
            }
          />
        </div>

        {/* 3. Video Recording */}
        <div
          style={{
            padding: '0.85rem',
            borderRadius: '14px',
            background: 'var(--main-bg)',
            border: '1px solid var(--border-color)',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.5rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.4rem', flexWrap: 'wrap' }}>
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.4rem',
                fontSize: '0.83rem',
                fontWeight: 800,
                color: 'var(--text-primary)',
              }}
            >
              <AppIcon name="camera" size={15} style={{ color: '#0284c7' }} />
              ថតវីដេអូមេរៀន (Video)
            </span>
            <CommentThreadButton
              threadKey={buildTrackingTaskThreadKey(trackingMonth, teacherId, selectedWeek, 'video')}
              title={`មតិលើ ថតវីដេអូ (${currentWeekMeta?.label || selectedWeek})`}
              subtitle={`${teacherName || 'គ្រូបង្រៀន'} • ខែ ${trackingMonthKh}`}
              actorId={isAdminInspecting ? ADMIN_PARTICIPANT_ID : teacherId}
              actorName={isAdminInspecting ? 'Admin' : teacherName || 'គ្រូបង្រៀន'}
              actorRole={isAdminInspecting ? 'admin' : 'teacher'}
              notifyRecipientId={isAdminInspecting ? teacherId : ADMIN_PARTICIPANT_ID}
              notifyHref={
                isAdminInspecting
                  ? '/dashboard'
                  : `/dashboard/teacher-tracking?month=${trackingMonth}&teacherId=${teacherId}`
              }
              prefetchedComments={
                commentThreads[
                  buildTrackingTaskThreadKey(trackingMonth, teacherId, selectedWeek, 'video')
                ] || []
              }
              compact
            />
          </div>

          <StatusCountNoteCell
            status={draftEntry.videoStatus}
            count={draftEntry.videoCount}
            note={draftEntry.videoNote}
            labels={VIDEO_STATUS_LABELS}
            urlValue={draftEntry.videoUrl}
            urlPlaceholder="Link វីដេអូ (Telegram / Google Drive)..."
            notePlaceholder="ការបរិយាយ / មតិបន្ថែមលើការថតវីដេអូ..."
            onStatusChange={(nextStatus: CompletionDropdownStatus) =>
              applyMutation((prev) => applyDropdownStatusChange(prev, 'video', nextStatus), true)
            }
            onCountChange={(val, imm) =>
              applyMutation((prev) => applyStatusCountChange(prev, 'video', val), imm)
            }
            onUrlChange={(urlVal) =>
              applyMutation(
                (prev) => ({
                  ...prev,
                  videoUrl: urlVal,
                  videoStatus:
                    urlVal.trim() && prev.videoStatus === 'none' ? 'done' : prev.videoStatus,
                  videoDone:
                    urlVal.trim() && prev.videoStatus === 'none' ? true : prev.videoDone,
                  videoCount:
                    urlVal.trim() && prev.videoCount === 0 ? 1 : prev.videoCount,
                }),
                false
              )
            }
            onNoteChange={(text) =>
              applyMutation((prev) => ({ ...prev, videoNote: text }), false)
            }
          />
        </div>

        {/* 4. Special Task / Special Class */}
        <div
          style={{
            padding: '0.85rem',
            borderRadius: '14px',
            background: 'var(--main-bg)',
            border: '1px solid var(--border-color)',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.5rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.4rem', flexWrap: 'wrap' }}>
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.4rem',
                fontSize: '0.83rem',
                fontWeight: 800,
                color: 'var(--text-primary)',
              }}
            >
              <AppIcon name="star" size={15} style={{ color: '#d97706' }} />
              កិច្ចការពិសេស / ថ្នាក់ពិសេស (Task)
            </span>
            <CommentThreadButton
              threadKey={buildTrackingTaskThreadKey(trackingMonth, teacherId, selectedWeek, 'task')}
              title={`មតិលើ កិច្ចការពិសេស (${currentWeekMeta?.label || selectedWeek})`}
              subtitle={`${teacherName || 'គ្រូបង្រៀន'} • ខែ ${trackingMonthKh}`}
              actorId={isAdminInspecting ? ADMIN_PARTICIPANT_ID : teacherId}
              actorName={isAdminInspecting ? 'Admin' : teacherName || 'គ្រូបង្រៀន'}
              actorRole={isAdminInspecting ? 'admin' : 'teacher'}
              notifyRecipientId={isAdminInspecting ? teacherId : ADMIN_PARTICIPANT_ID}
              notifyHref={
                isAdminInspecting
                  ? '/dashboard'
                  : `/dashboard/teacher-tracking?month=${trackingMonth}&teacherId=${teacherId}`
              }
              prefetchedComments={
                commentThreads[
                  buildTrackingTaskThreadKey(trackingMonth, teacherId, selectedWeek, 'task')
                ] || []
              }
              compact
            />
          </div>

          <SpecialTaskCell
            entry={draftEntry}
            onCountChange={(val, imm) =>
              applyMutation((prev) => ({ ...prev, taskCount: val }), imm)
            }
            onToggleDone={() =>
              applyMutation((prev) => {
                const nextDone = !prev.taskDone;
                return {
                  ...prev,
                  taskDone: nextDone,
                  taskCount:
                    nextDone && prev.taskCount === 0 && !prev.taskDescription.trim()
                      ? 1
                      : prev.taskCount,
                };
              }, true)
            }
            onDescriptionChange={(desc) =>
              applyMutation((prev) => ({ ...prev, taskDescription: desc }), false)
            }
          />
        </div>
      </div>

      {/* Admin Note & General Weekly Comment Thread */}
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: '0.45rem',
        }}
      >
        {draftEntry.note.trim() && (
          <div
            style={{
              padding: '0.6rem 0.8rem',
              borderRadius: '10px',
              background: 'rgba(245, 158, 11, 0.08)',
              borderWidth: '1px',
              borderStyle: 'solid',
              borderColor: 'rgba(245, 158, 11, 0.25)',
              fontSize: '0.77rem',
              color: 'var(--text-primary)',
              lineHeight: 1.5,
              whiteSpace: 'pre-wrap',
              wordBreak: 'break-word',
            }}
          >
            <strong style={{ color: '#b45309' }}>កំណត់សម្គាល់ពី Admin ({currentWeekMeta?.label}): </strong>
            {draftEntry.note}
          </div>
        )}

        <CommentThreadButton
          threadKey={buildTrackingTaskThreadKey(trackingMonth, teacherId, selectedWeek, 'general')}
          title={`មតិរួមប្រចាំសប្តាហ៍ (${currentWeekMeta?.label || selectedWeek})`}
          subtitle={`${teacherName || 'គ្រូបង្រៀន'} • ខែ ${trackingMonthKh}`}
          actorId={isAdminInspecting ? ADMIN_PARTICIPANT_ID : teacherId}
          actorName={isAdminInspecting ? 'Admin' : teacherName || 'គ្រូបង្រៀន'}
          actorRole={isAdminInspecting ? 'admin' : 'teacher'}
          notifyRecipientId={isAdminInspecting ? teacherId : ADMIN_PARTICIPANT_ID}
          notifyHref={
            isAdminInspecting
              ? '/dashboard'
              : `/dashboard/teacher-tracking?month=${trackingMonth}&teacherId=${teacherId}`
          }
          prefetchedComments={
            commentThreads[
              buildTrackingTaskThreadKey(trackingMonth, teacherId, selectedWeek, 'general')
            ] || []
          }
          label={`មតិ/Comment ប្រចាំ${currentWeekMeta?.label || selectedWeek} (${
            (
              commentThreads[
                buildTrackingTaskThreadKey(trackingMonth, teacherId, selectedWeek, 'general')
              ] || []
            ).length
          })`}
          showLatestPreview
        />
      </div>

      {/* Monthly Total Summary Strip */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.6rem',
          flexWrap: 'wrap',
          paddingTop: '0.65rem',
          borderTop: '1px dashed var(--border-color)',
          fontSize: '0.76rem',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
          <span style={{ color: 'var(--text-secondary)', fontWeight: 700 }}>
            សរុបប្រចាំខែ {trackingMonthKh}:
          </span>
          <span
            style={{
              padding: '0.18rem 0.55rem',
              borderRadius: '999px',
              background: 'rgba(16, 185, 129, 0.1)',
              color: '#059669',
              fontWeight: 700,
            }}
          >
            Topic: {monthlyStats.topics}
          </span>
          <span
            style={{
              padding: '0.18rem 0.55rem',
              borderRadius: '999px',
              background: 'rgba(79, 70, 229, 0.1)',
              color: '#4f46e5',
              fontWeight: 700,
            }}
          >
            កិច្ចការផ្ទះ: {monthlyStats.homework}
          </span>
          <span
            style={{
              padding: '0.18rem 0.55rem',
              borderRadius: '999px',
              background: 'rgba(2, 132, 199, 0.1)',
              color: '#0284c7',
              fontWeight: 700,
            }}
          >
            ថតវីដេអូ: {monthlyStats.videos}
          </span>
          <span
            style={{
              padding: '0.18rem 0.55rem',
              borderRadius: '999px',
              background: 'rgba(217, 119, 6, 0.12)',
              color: '#b45309',
              fontWeight: 700,
            }}
          >
            កិច្ចការ/ថ្នាក់ពិសេស: {monthlyStats.tasks}
            {monthlyStats.tasksDone > 0 ? ` (${monthlyStats.tasksDone} រួចរាល់)` : ''}
          </span>
        </div>

        {(monthlyStats.examStagesDone > 0 ||
          monthlyStats.permissionDays > 0 ||
          monthlyStats.absentDays > 0 ||
          monthlyStats.lateCount > 0) && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
            {monthlyStats.examStagesDone > 0 && (
              <span
                style={{
                  padding: '0.18rem 0.55rem',
                  borderRadius: '999px',
                  background: 'rgba(124, 58, 237, 0.1)',
                  color: '#7c3aed',
                  fontWeight: 700,
                }}
              >
                វិញ្ញាសា W4: {monthlyStats.examStagesDone}/3
              </span>
            )}
            {monthlyStats.permissionDays > 0 && (
              <span style={{ color: '#0284c7', fontWeight: 700 }}>
                ច្បាប់: {monthlyStats.permissionDays}
              </span>
            )}
            {monthlyStats.absentDays > 0 && (
              <span style={{ color: '#dc2626', fontWeight: 700 }}>
                អវត្តមាន: {monthlyStats.absentDays}
              </span>
            )}
            {monthlyStats.lateCount > 0 && (
              <span style={{ color: '#d97706', fontWeight: 700 }}>
                យឺត: {monthlyStats.lateCount} ដង ({monthlyStats.lateMinutes} នាទី)
              </span>
            )}
          </div>
        )}
      </div>

      <TopicPrintRequestModal
        isOpen={isPrintModalOpen}
        onClose={() => {
          setIsPrintModalOpen(false);
          setEditingPrintRequest(null);
        }}
        monthKey={trackingMonth}
        weekKey={selectedWeek}
        weekLabel={currentWeekMeta?.label || selectedWeek}
        teacherId={teacherId}
        teacherName={teacherName || 'គ្រូបង្រៀន'}
        classOptions={classOptions}
        editingRequest={editingPrintRequest}
        onSaved={(saved, isNew) => {
          if (isNew) {
            applyMutation(
              (prev) => ({
                ...prev,
                topicDone: true,
                topicCount: Math.max(1, prev.topicCount, weekPrintRequests.length + 1),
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

      <StudentTaskTrackerModal
        isOpen={homeworkModalState.open}
        onClose={() => setHomeworkModalState({ open: false })}
        classes={modalClasses}
        allStudents={modalAllStudents}
        initialClassId={homeworkModalState.classId || modalClasses[0]?.id || null}
        initialTrackerId={homeworkModalState.trackerId || null}
        currentUserName={teacherName || 'គ្រូបង្រៀន'}
        defaultOpenCreateForm={Boolean(homeworkModalState.createNew)}
        defaultTaskKind="homework"
        weekContext={{
          monthKey: trackingMonth,
          weekKey: selectedWeek,
          weekLabel: currentWeekMeta?.label || selectedWeek,
          teacherId,
          teacherName: teacherName || 'គ្រូបង្រៀន',
        }}
        onTrackersSaved={(savedList, isNew) => {
          const hwSaved = savedList.filter((s) => s.taskKind === 'homework');
          if (isNew && hwSaved.length > 0) {
            applyMutation(
              (prev) => ({
                ...prev,
                homeworkDone: true,
                homeworkStatus: prev.homeworkStatus === 'none' ? 'done' : prev.homeworkStatus,
                homeworkCount: Math.max(1, prev.homeworkCount, weekHomeworks.length + hwSaved.length),
                homeworkNote: prev.homeworkNote?.trim()
                  ? prev.homeworkNote
                  : Array.from(new Set(hwSaved.map((s) => s.title).filter(Boolean))).join(' · '),
              }),
              true
            );
          }
        }}
      />
      </div>
    </section>
  );
}

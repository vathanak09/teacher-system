"use client";
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  attendanceService,
  classService,
  paymentService,
  scoreService,
  settingsService,
  studentService,
  taskService,
  teacherService,
  teacherTrackingService,
  teachingRecordService,
} from '@/services/db';
import { AppIcon } from '@/components/AppIcons';
import { useBackClose } from '@/utils/useBackClose';
import {
  dispatchSessionChanged,
  findOwnTeacherProfile,
  getSavedDefaultTeacherId,
  hydrateRoleSession,
  restoreAdminFromTeacher,
  switchAdminToTeacher,
} from '@/utils/roleSwitchSession';
import { TeacherAvatar } from '@/components/teacher-tracking/TrackingControls';
import {
  ActiveExamNotice,
  MonthlyTrackingDoc,
  getNextYearMonth,
  resolveActiveExamNotice,
} from '@/components/teacher-tracking/trackingModel';
import {
  TeacherReportRow,
  buildEnrichedClasses,
  buildTeacherReportRows,
  doesClassBelongToTeacher,
  getCurrentYearMonth,
  getDefaultScoreYearMonth,
  getLocalDateYmd,
  isFemaleGender,
  parseYmdLocal,
} from '@/components/dashboard/dashboardMetrics';
import AdminOverviewView from '@/components/dashboard/AdminOverviewView';
import TeacherDashboardView from '@/components/dashboard/TeacherDashboardView';
import ExamNoticePopupModal from '@/components/dashboard/ExamNoticePopupModal';
import {
  DEFAULT_UPCOMING_PAYMENT_DAYS,
  resolveUpcomingDaysSetting,
  UPCOMING_PAYMENT_DAYS_STORAGE_KEY,
} from '@/utils/paymentBilling';

export default function DashboardPage() {
  const [role, setRole] = useState('');
  const [userId, setUserId] = useState('');
  const [userName, setUserName] = useState('');
  const [teacherProfileId, setTeacherProfileId] = useState('');
  const [isRealAdmin, setIsRealAdmin] = useState(false);
  const [isSwitchedToTeacher, setIsSwitchedToTeacher] = useState(false);
  const [actualUserId, setActualUserId] = useState('');
  const [actualUserName, setActualUserName] = useState('');
  const [switchedTeacherProfileId, setSwitchedTeacherProfileId] = useState('');

  // Teacher visibility preferences
  const [hiddenTeacherIds, setHiddenTeacherIds] = useState<string[]>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem('adminDashboard_hiddenTeacherIds');
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed)) return parsed.map(String);
        }
      } catch {
        // ignore storage parse error
      }
    }
    return [];
  });
  const [attendanceDate, setAttendanceDate] = useState<string>(() => getLocalDateYmd());
  const [scoreMonth, setScoreMonth] = useState<string>(() => getDefaultScoreYearMonth());
  const trackingMonth = useMemo(() => getCurrentYearMonth(), []);
  const nextTrackingMonth = useMemo(() => getNextYearMonth(trackingMonth), [trackingMonth]);
  const [schoolName, setSchoolName] = useState<string>(() =>
    typeof window !== 'undefined'
      ? localStorage.getItem('schoolName') || 'សាលាអន្តរជាតិប្រេនស្តម'
      : 'សាលាអន្តរជាតិប្រេនស្តម'
  );

  // Live Data Streams
  const [rawClasses, setRawClasses] = useState<any[]>([]);
  const [students, setStudents] = useState<any[]>([]);
  const [teachers, setTeachers] = useState<any[]>([]);
  const [payments, setPayments] = useState<any[]>([]);
  const [upcomingDays, setUpcomingDays] = useState<number>(() => {
    if (typeof window !== 'undefined') {
      try {
        return resolveUpcomingDaysSetting(
          undefined,
          window.localStorage.getItem(UPCOMING_PAYMENT_DAYS_STORAGE_KEY)
        );
      } catch {
        // ignore
      }
    }
    return DEFAULT_UPCOMING_PAYMENT_DAYS;
  });
  const [attendanceDocs, setAttendanceDocs] = useState<any[]>([]);
  const [monthScores, setMonthScores] = useState<any[]>([]);
  const [teachingRecords, setTeachingRecords] = useState<any[]>([]);
  const [tasks, setTasks] = useState<any[]>([]);
  const [trackingDoc, setTrackingDoc] = useState<MonthlyTrackingDoc | null>(null);
  const [nextTrackingDoc, setNextTrackingDoc] = useState<MonthlyTrackingDoc | null>(null);
  const [examPopupOpen, setExamPopupOpen] = useState(false);
  const [dismissedSignatureInSession, setDismissedSignatureInSession] = useState<string | null>(null);

  useEffect(() => {
    const snap = hydrateRoleSession(window.localStorage);
    const currentRole = snap.role;
    const currentUserId = snap.userId;
    const currentUserName = snap.userName;
    const savedProfileId = snap.teacherProfileId;

    setRole(currentRole);
    setUserId(currentUserId);
    setUserName(currentUserName);
    setTeacherProfileId(savedProfileId);
    setIsRealAdmin(snap.isRealAdmin);
    setIsSwitchedToTeacher(snap.isSwitchedToTeacher);
    setActualUserId(snap.actualUserId);
    setActualUserName(snap.actualUserName);
    setSwitchedTeacherProfileId(snap.switchedTeacherProfileId);

    const unsubs: (() => void)[] = [];

    unsubs.push(classService.subscribeAll(setRawClasses));

    unsubs.push(studentService.subscribeAll(setStudents));

    unsubs.push(
      teacherService.subscribeAll((data) => {
        const sorted = [...data].sort((a: any, b: any) =>
          String(a.teacherId || a.fullName || '').localeCompare(
            String(b.teacherId || b.fullName || ''),
            undefined,
            { numeric: true }
          )
        );
        if (snap.isRealAdmin || currentRole === 'admin') {
          setTeachers(sorted);
        } else {
          setTeachers(
            sorted.filter(
              (t: any) =>
                (savedProfileId && t.id === savedProfileId) ||
                (currentUserId && t.linkedUserId === currentUserId) ||
                (currentUserName && t.fullName === currentUserName)
            )
          );
        }
      })
    );

    if (snap.isRealAdmin || currentRole === 'admin') {
      unsubs.push(
        settingsService.subscribeOne('adminDashboardPrefs', (docData) => {
          if (docData && Array.isArray(docData.hiddenTeacherIds)) {
            const next = docData.hiddenTeacherIds.map(String);
            setHiddenTeacherIds(next);
            try {
              localStorage.setItem('adminDashboard_hiddenTeacherIds', JSON.stringify(next));
            } catch {
              // ignore storage quota error
            }
          }
        })
      );
    }

    unsubs.push(attendanceService.subscribeAll(setAttendanceDocs));
    unsubs.push(teachingRecordService.subscribeAll(setTeachingRecords));
    unsubs.push(taskService.subscribeAll(setTasks));
    unsubs.push(
      settingsService.subscribeOne('global', (docData) => {
        if (docData?.schoolName) {
          setSchoolName(String(docData.schoolName));
        }
      })
    );

    if (currentRole === 'admin') {
      unsubs.push(paymentService.subscribeAll(setPayments));
      unsubs.push(
        settingsService.subscribeOne('paymentSyncSettings', (docData) => {
          let localUpcomingRaw: string | null = null;
          try {
            localUpcomingRaw = window.localStorage.getItem(UPCOMING_PAYMENT_DAYS_STORAGE_KEY);
          } catch {
            localUpcomingRaw = null;
          }
          setUpcomingDays(resolveUpcomingDaysSetting(docData, localUpcomingRaw));
        })
      );
    }

    return () => {
      unsubs.forEach((fn) => fn());
    };
  }, []);

  // Subscribe to selected score month (Scores) and current calendar month (Teacher Tracking) on RTDB
  useEffect(() => {
    if (!scoreMonth) return;
    return scoreService.subscribeByQuery('month', '==', scoreMonth, setMonthScores);
  }, [scoreMonth]);

  useEffect(() => {
    if (!trackingMonth) return;
    return teacherTrackingService.subscribeOne(trackingMonth, (doc) => {
      setTrackingDoc(doc);
    });
  }, [trackingMonth]);

  useEffect(() => {
    if (!nextTrackingMonth || nextTrackingMonth === trackingMonth) return;
    return teacherTrackingService.subscribeOne(nextTrackingMonth, (doc) => {
      setNextTrackingDoc(doc);
    });
  }, [nextTrackingMonth, trackingMonth]);

  const activeExamNotice: ActiveExamNotice | null = useMemo(
    () => resolveActiveExamNotice(trackingDoc, trackingMonth, nextTrackingDoc, nextTrackingMonth),
    [trackingDoc, trackingMonth, nextTrackingDoc, nextTrackingMonth]
  );

  // Auto-open Pop-up notification for Teachers whenever Admin sets or updates exam dates
  useEffect(() => {
    if (role !== 'teacher' || !activeExamNotice) return;
    if (dismissedSignatureInSession === activeExamNotice.signature) return;

    const actorKey = teacherProfileId || userId || userName || 'teacher';
    const ackStorageKey = `examNoticeAck_${actorKey}_${activeExamNotice.monthKey}`;
    try {
      const acked = localStorage.getItem(ackStorageKey);
      if (acked !== activeExamNotice.signature) {
        setExamPopupOpen(true);
      }
    } catch {
      setExamPopupOpen(true);
    }
  }, [role, activeExamNotice, dismissedSignatureInSession, teacherProfileId, userId, userName]);

  const handleAcknowledgeExamNotice = useCallback(() => {
    if (!activeExamNotice) {
      setExamPopupOpen(false);
      return;
    }
    const actorKey = teacherProfileId || userId || userName || 'teacher';
    const ackStorageKey = `examNoticeAck_${actorKey}_${activeExamNotice.monthKey}`;
    try {
      localStorage.setItem(ackStorageKey, activeExamNotice.signature);
    } catch {
      // ignore storage quota error
    }
    setDismissedSignatureInSession(activeExamNotice.signature);
    setExamPopupOpen(false);
  }, [activeExamNotice, teacherProfileId, userId, userName]);

  const handleDismissExamNoticeTemp = useCallback(() => {
    if (activeExamNotice) {
      setDismissedSignatureInSession(activeExamNotice.signature);
    }
    setExamPopupOpen(false);
  }, [activeExamNotice]);

  useBackClose(examPopupOpen, handleDismissExamNoticeTemp, 'dashboard:exam-popup');

  const loggedInTeacherProfile = useMemo(() => {
    if (role !== 'teacher') return null;
    const activePid =
      switchedTeacherProfileId && switchedTeacherProfileId !== '__self__'
        ? switchedTeacherProfileId
        : teacherProfileId;
    if (activePid) {
      const byId = teachers.find((t) => t.id === activePid);
      if (byId) return byId;
    }
    if (switchedTeacherProfileId === '__self__') {
      return null;
    }
    if (userId) {
      const byUid = teachers.find((t) => t.linkedUserId === userId);
      if (byUid) return byUid;
    }
    if (userName) {
      const byName = teachers.find((t) => t.fullName === userName);
      if (byName) return byName;
    }
    return null;
  }, [role, teachers, switchedTeacherProfileId, teacherProfileId, userId, userName]);

  const classes = useMemo(() => {
    if (role === 'admin') return rawClasses;
    return rawClasses.filter((c) =>
      doesClassBelongToTeacher(c, loggedInTeacherProfile, userId, userName, teacherProfileId)
    );
  }, [role, rawClasses, loggedInTeacherProfile, userId, userName, teacherProfileId]);

  const effectiveAttendanceDate = useMemo(
    () => (role === 'admin' ? parseYmdLocal(attendanceDate) : new Date()),
    [role, attendanceDate]
  );

  const enrichedClasses = useMemo(
    () =>
      buildEnrichedClasses({
        classes,
        students,
        attendanceDocs,
        monthScores,
        teachingRecords,
        tasks,
        scoreMonth,
        today: effectiveAttendanceDate,
      }),
    [classes, students, attendanceDocs, monthScores, teachingRecords, tasks, scoreMonth, effectiveAttendanceDate]
  );

  const teacherReports = useMemo(
    () =>
      buildTeacherReportRows({
        teachers,
        enrichedClasses,
        trackingDoc,
        trackingMonth,
      }),
    [teachers, enrichedClasses, trackingDoc, trackingMonth]
  );

  const handleChangeHiddenTeacherIds = useCallback((nextHidden: string[]) => {
    setHiddenTeacherIds(nextHidden);
    try {
      localStorage.setItem('adminDashboard_hiddenTeacherIds', JSON.stringify(nextHidden));
    } catch {
      // ignore storage quota error
    }
    settingsService.add({ hiddenTeacherIds: nextHidden }, 'adminDashboardPrefs').catch((err) => {
      console.error('Failed to persist admin dashboard teacher visibility:', err);
    });
  }, []);

  const activeTeachersForSwitcher = useMemo(
    () => teachers.filter((t) => t.status !== 'ឈប់បង្រៀន'),
    [teachers]
  );

  const visibleTeachersForPills = useMemo(() => {
    const hiddenSet = new Set(hiddenTeacherIds);
    const visible = activeTeachersForSwitcher.filter((t) => !hiddenSet.has(t.id));
    if (
      isSwitchedToTeacher &&
      loggedInTeacherProfile &&
      !visible.some((t) => t.id === loggedInTeacherProfile.id)
    ) {
      return [loggedInTeacherProfile, ...visible];
    }
    return visible;
  }, [activeTeachersForSwitcher, hiddenTeacherIds, isSwitchedToTeacher, loggedInTeacherProfile]);

  const handleClickAdminPill = useCallback(() => {
    if (!isRealAdmin || !isSwitchedToTeacher) return;
    const savedDefaultId = getSavedDefaultTeacherId(window.localStorage, actualUserId);
    const ownProfile = findOwnTeacherProfile(
      teachers,
      actualUserId,
      actualUserName,
      savedDefaultId
    );
    restoreAdminFromTeacher(window.localStorage, ownProfile?.id || null);
    dispatchSessionChanged();
  }, [isRealAdmin, isSwitchedToTeacher, teachers, actualUserId, actualUserName]);

  const handleClickTeacherPill = useCallback(
    (teacher: {
      id?: string;
      fullName?: string;
      linkedUserId?: string;
      photo?: string;
    }) => {
      if (!isRealAdmin || !teacher?.id) return;
      if (isSwitchedToTeacher && switchedTeacherProfileId === teacher.id) return;
      switchAdminToTeacher(
        window.localStorage,
        {
          id: String(teacher.id),
          fullName: String(teacher.fullName || 'គ្រូបង្រៀន'),
          linkedUserId: teacher.linkedUserId ? String(teacher.linkedUserId) : undefined,
          photo: teacher.photo ? String(teacher.photo) : undefined,
        },
        { rememberAsDefault: false }
      );
      dispatchSessionChanged();
    },
    [isRealAdmin, isSwitchedToTeacher, switchedTeacherProfileId]
  );

  // Build personal TeacherReportRow when logged in as Teacher (including fallback if no Teacher doc linked)
  const currentTeacherReport: TeacherReportRow | null = useMemo(() => {
    if (role === 'admin') {
      return null;
    }

    if (loggedInTeacherProfile) {
      const matched = teacherReports.find(
        (tr) => tr.teacher.id === loggedInTeacherProfile.id
      );
      if (matched) return matched;
    }

    // Fallback synthesis from logged-in teacher's classes
    const myClasses = enrichedClasses;
    const uniqueStudents = new Map<string, any>();
    let droppedCount = 0;
    let suspendedCount = 0;
    let attendanceClassesTaken = 0;
    let presentTodayCount = 0;
    let absentTodayCount = 0;
    let permissionTodayCount = 0;
    let scoreClassesComplete = 0;
    let scoreClassesPartial = 0;
    let totalScoredStudents = 0;
    let totalExpectedScoreStudents = 0;
    let bookClassesCount = 0;
    let bookPctSum = 0;
    let pendingTasksCount = 0;
    const shiftCounts = new Map<string, number>();

    myClasses.forEach((ec) => {
      const sh = String(ec.cls.shift || '').trim();
      if (sh) shiftCounts.set(sh, (shiftCounts.get(sh) || 0) + 1);
      ec.activeStudents.forEach((st) => uniqueStudents.set(st.id, st));
      droppedCount += ec.droppedCount;
      suspendedCount += ec.suspendedCount;
      if (ec.attendanceToday.isTaken) attendanceClassesTaken += 1;
      presentTodayCount += ec.attendanceToday.presentCount;
      absentTodayCount += ec.attendanceToday.absentCount;
      permissionTodayCount += ec.attendanceToday.permissionCount;
      if (ec.scoreStatus.state === 'complete') scoreClassesComplete += 1;
      else if (ec.scoreStatus.state === 'partial') scoreClassesPartial += 1;
      totalScoredStudents += ec.scoreStatus.scoredCount;
      totalExpectedScoreStudents += ec.scoreStatus.expectedCount;
      if (ec.bookProgress.hasBooks) {
        bookClassesCount += 1;
        bookPctSum += ec.bookProgress.percent;
      }
      pendingTasksCount += ec.pendingTasksCount;
    });

    let girlsCount = 0;
    let boysCount = 0;
    uniqueStudents.forEach((st) => {
      if (isFemaleGender(st.gender)) girlsCount += 1;
      else boysCount += 1;
    });

    return {
      teacher: { id: userId || 'me', fullName: userName || 'គ្រូបង្រៀន', subject: 'គ្រូបង្រៀន' },
      classes: myClasses,
      classCount: myClasses.length,
      shiftsSummary:
        shiftCounts.size > 0
          ? Array.from(shiftCounts.entries())
              .map(([s, n]) => `${s} (${n})`)
              .join(' • ')
          : 'មិនទាន់កំណត់វេន',
      activeStudentsCount: uniqueStudents.size,
      girlsCount,
      boysCount,
      suspendedCount,
      droppedCount,
      attendanceClassesTaken,
      presentTodayCount,
      absentTodayCount,
      permissionTodayCount,
      scoreClassesComplete,
      scoreClassesPartial,
      totalScoredStudents,
      totalExpectedScoreStudents,
      avgBookProgressPct: bookClassesCount > 0 ? Math.round(bookPctSum / bookClassesCount) : 0,
      pendingTasksCount,
      trackingSummary: null,
    };
  }, [role, loggedInTeacherProfile, teacherReports, enrichedClasses, userId, userName]);

  return (
    <div
      className="page-container animate-fade-in"
      style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem', paddingBottom: '2.5rem' }}
    >
      {/* 1. Admin Quick Teacher-Account Switcher Bar (Visible ONLY to real Admin) */}
      {isRealAdmin && (
        <div
          className="glass-panel"
          style={{
            padding: '0.75rem 1rem',
            display: 'flex',
            alignItems: 'center',
          }}
        >
          {/* Horizontal Scrollable Admin + Teacher Avatar Pills */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.45rem',
              overflowX: 'auto',
              width: '100%',
              paddingBottom: '2px',
            }}
          >
            <button
              type="button"
              onClick={handleClickAdminPill}
              title={!isSwitchedToTeacher ? 'កំពុងប្រើគណនី Admin' : 'ត្រឡប់ទៅគណនី Admin'}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.45rem',
                padding: '0.44rem 0.9rem',
                borderRadius: '999px',
                border: !isSwitchedToTeacher ? 'none' : '1px solid var(--border-color)',
                background: !isSwitchedToTeacher
                  ? 'linear-gradient(135deg, #2563eb, #0d9488)'
                  : 'var(--main-bg)',
                color: !isSwitchedToTeacher ? '#ffffff' : 'var(--text-primary)',
                fontWeight: 800,
                fontSize: '0.8rem',
                cursor: 'pointer',
                whiteSpace: 'nowrap',
                flexShrink: 0,
                boxShadow: !isSwitchedToTeacher
                  ? '0 4px 12px rgba(37, 99, 235, 0.25)'
                  : 'none',
              }}
            >
              <AppIcon name="user-check" size={15} />
              <span>Admin</span>
            </button>

            {visibleTeachersForPills.map((t) => {
              const isSelected =
                isSwitchedToTeacher &&
                (switchedTeacherProfileId === t.id ||
                  (!switchedTeacherProfileId && teacherProfileId === t.id));
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => handleClickTeacherPill(t)}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.45rem',
                    padding: '0.28rem 0.75rem 0.28rem 0.32rem',
                    borderRadius: '999px',
                    border: isSelected ? 'none' : '1px solid var(--border-color)',
                    background: isSelected
                      ? 'linear-gradient(135deg, #7c3aed, #2563eb)'
                      : 'var(--main-bg)',
                    color: isSelected ? '#ffffff' : 'var(--text-primary)',
                    fontWeight: 700,
                    fontSize: '0.79rem',
                    cursor: 'pointer',
                    whiteSpace: 'nowrap',
                    flexShrink: 0,
                    boxShadow: isSelected ? '0 4px 12px rgba(124, 58, 237, 0.26)' : 'none',
                  }}
                  title={
                    isSelected
                      ? `កំពុងប្រើប្រាស់ក្នុងនាមគ្រូ ${t.fullName}`
                      : `ចូលប្រើប្រាស់ក្នុងនាមគ្រូ ${t.fullName}`
                  }
                >
                  <TeacherAvatar teacher={t} size={26} />
                  <span>{t.fullName}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* 2. Render Admin Dashboard OR Teacher Dashboard */}
      {role === 'admin' ? (
        <AdminOverviewView
          students={students}
          teachers={teachers}
          enrichedClasses={enrichedClasses}
          teacherReports={teacherReports}
          payments={payments}
          upcomingDays={upcomingDays}
          attendanceDate={attendanceDate}
          onAttendanceDateChange={setAttendanceDate}
          scoreMonth={scoreMonth}
          onScoreMonthChange={setScoreMonth}
          trackingMonth={trackingMonth}
          hiddenTeacherIds={hiddenTeacherIds}
          onChangeHiddenTeacherIds={handleChangeHiddenTeacherIds}
        />
      ) : currentTeacherReport ? (
        <TeacherDashboardView
          teacherReport={currentTeacherReport}
          fallbackName={userName}
          isAdminInspecting={false}
          scoreMonth={scoreMonth}
          trackingMonth={trackingMonth}
          trackingDoc={trackingDoc}
          onScoreMonthChange={setScoreMonth}
          monthScores={monthScores}
          teachingRecords={teachingRecords}
          tasks={tasks}
          activeExamNotice={activeExamNotice}
          onOpenExamNotice={() => setExamPopupOpen(true)}
        />
      ) : null}

      {/* Teacher Dashboard Exam Schedule Pop-up */}
      <ExamNoticePopupModal
        isOpen={examPopupOpen}
        notice={activeExamNotice}
        schoolName={schoolName}
        teacherExamEntry={currentTeacherReport?.trackingSummary?.perWeek?.w4?.entry || null}
        isAdminPreview={role === 'admin'}
        onDismissTemporary={handleDismissExamNoticeTemp}
        onAcknowledge={handleAcknowledgeExamNotice}
      />
    </div>
  );
}

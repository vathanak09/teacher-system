"use client";

import React, { useEffect, useMemo, useRef } from 'react';
import { AppIcon } from '@/components/AppIcons';
import {
  BuiltinColumnKey,
  CompletionDropdownStatus,
  CustomTrackingColumn,
  ExamScheduleConfig,
  HOMEWORK_STATUS_LABELS,
  TeacherMonthlySummary,
  TeacherWeekEntry,
  VIDEO_STATUS_LABELS,
  WeekKey,
  applyDropdownStatusChange,
  applyStatusCountChange,
  buildCustomColumnMonthlySummary,
  evaluateWeekEntry,
  normalizeEntry,
  toNonNegInt,
} from './trackingModel';
import {
  ExamHeaderConfig,
  ExamStagesCell,
  IntStepper,
  SpecialTaskCell,
  StatusCountNoteCell,
  TeacherAvatar,
} from './TrackingControls';
import { CustomColumnCell } from './CustomColumnCell';
import { TopicPrintCellList } from './TopicPrintRequestModal';
import type { TopicPrintRequest } from './topicPrintModel';
import { HomeworkWeekCellList } from '@/components/classes/HomeworkWeekCellList';
import {
  filterHomeworksForTeacherWeek,
  getClassesForTeacher,
  type ClassStudentTaskTracker,
} from '@/components/classes/studentTaskTrackerModel';

export interface MobileTeacherWeeklyEvaluatorProps {
  teachers: any[];
  selectedTeacherId: string;
  onSelectTeacherId: (teacherId: string) => void;
  monthKey: string;
  currentWeekKey: WeekKey;
  currentWeekHasExam: boolean;
  currentExamCfg?: ExamScheduleConfig;
  onExamScheduleChange: (nextCfg: ExamScheduleConfig) => void;
  onOpenExamNotice: () => void;
  records: Record<string, Partial<Record<WeekKey, Partial<TeacherWeekEntry>>>>;
  customColumns: CustomTrackingColumn[];
  visibleWeekCustomCols: CustomTrackingColumn[];
  showCol: (colId: BuiltinColumnKey) => boolean;
  allPrintRequests: TopicPrintRequest[];
  allTrackers?: ClassStudentTaskTracker[];
  allClasses?: any[];
  allStudents?: any[];
  adminName: string;
  saveState: 'idle' | 'saving' | 'saved' | 'error';
  onUpdateTeacherWeek: (
    teacherId: string,
    weekKey: WeekKey,
    updater: (prev: TeacherWeekEntry) => TeacherWeekEntry,
    immediate: boolean
  ) => void;
  onUpdateCustomCellValue: (
    teacherId: string,
    weekKey: WeekKey,
    colId: string,
    nextVal: any,
    immediate: boolean
  ) => void;
  onOpenPrintModal: (target: {
    teacherId: string;
    teacherName: string;
    weekKey: WeekKey;
    editingRequest?: TopicPrintRequest | null;
  }) => void;
  onOpenHomeworkModal?: (target: {
    teacherId: string;
    teacherName: string;
    weekKey: WeekKey;
    classId?: string | null;
    trackerId?: string | null;
    createNew?: boolean;
  }) => void;
}

export function MobileTeacherWeeklyEvaluator({
  teachers,
  selectedTeacherId,
  onSelectTeacherId,
  monthKey,
  currentWeekKey,
  currentWeekHasExam,
  currentExamCfg,
  onExamScheduleChange,
  onOpenExamNotice,
  records,
  customColumns,
  visibleWeekCustomCols,
  showCol,
  allPrintRequests,
  allTrackers = [],
  allClasses = [],
  allStudents = [],
  adminName,
  saveState,
  onUpdateTeacherWeek,
  onUpdateCustomCellValue,
  onOpenPrintModal,
  onOpenHomeworkModal,
}: MobileTeacherWeeklyEvaluatorProps) {
  const cardTopRef = useRef<HTMLDivElement | null>(null);

  const selectedIndex = useMemo(() => {
    if (teachers.length === 0) return -1;
    const idx = teachers.findIndex((t) => t.id === selectedTeacherId);
    return idx >= 0 ? idx : 0;
  }, [teachers, selectedTeacherId]);

  const teacher = selectedIndex >= 0 ? teachers[selectedIndex] : null;

  useEffect(() => {
    if (teacher && teacher.id !== selectedTeacherId) {
      onSelectTeacherId(teacher.id);
    }
  }, [teacher, selectedTeacherId, onSelectTeacherId]);

  const evalByTeacherId = useMemo(() => {
    const map = new Map<string, ReturnType<typeof evaluateWeekEntry>>();
    for (const t of teachers) {
      const e = normalizeEntry(records?.[t.id]?.[currentWeekKey]);
      map.set(t.id, evaluateWeekEntry(e, currentExamCfg, currentWeekKey, customColumns));
    }
    return map;
  }, [teachers, records, currentWeekKey, currentExamCfg, customColumns]);

  const completedCount = useMemo(() => {
    let count = 0;
    evalByTeacherId.forEach((ev) => {
      if (ev.isComplete) count += 1;
    });
    return count;
  }, [evalByTeacherId]);

  const nextIncompleteTeacher = useMemo(() => {
    if (teachers.length <= 1 || selectedIndex < 0) return null;
    for (let offset = 1; offset < teachers.length; offset += 1) {
      const candidate = teachers[(selectedIndex + offset) % teachers.length];
      if (!evalByTeacherId.get(candidate.id)?.isComplete) {
        return candidate;
      }
    }
    return null;
  }, [teachers, selectedIndex, evalByTeacherId]);

  const jumpToTeacher = (tid: string, scrollToTop = false) => {
    onSelectTeacherId(tid);
    if (scrollToTop && cardTopRef.current) {
      cardTopRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const teacherClassIds = useMemo(
    () =>
      new Set(
        teacher ? getClassesForTeacher(allClasses, teacher).map((c) => String(c.id)) : []
      ),
    [allClasses, teacher]
  );
  const teacherHomeworks = useMemo(
    () =>
      teacher
        ? filterHomeworksForTeacherWeek(allTrackers, {
            monthKey,
            weekKey: currentWeekKey,
            teacherId: teacher.id,
            teacherClassIds,
          })
        : [],
    [allTrackers, monthKey, currentWeekKey, teacher, teacherClassIds]
  );

  if (!teacher) {
    return (
      <div style={{ padding: '2rem 1rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
        មិនមានគ្រូសម្រាប់វាយតម្លៃទេ។
      </div>
    );
  }

  const entry = normalizeEntry(records?.[teacher.id]?.[currentWeekKey]);
  const ev = evalByTeacherId.get(teacher.id)!;
  const teacherPrintRequests = allPrintRequests.filter(
    (r) =>
      r.monthKey === monthKey &&
      r.weekKey === currentWeekKey &&
      r.teacherId === teacher.id
  );

  const prevTeacher =
    teachers.length > 1
      ? teachers[(selectedIndex - 1 + teachers.length) % teachers.length]
      : null;
  const nextTeacher =
    teachers.length > 1 ? teachers[(selectedIndex + 1) % teachers.length] : null;

  const sectionCardStyle: React.CSSProperties = {
    padding: '0.82rem 0.9rem',
    borderRadius: '13px',
    border: '1px solid var(--border-color)',
    background: 'var(--card-bg)',
    display: 'flex',
    flexDirection: 'column',
    gap: '0.5rem',
  };

  const sectionTitleStyle: React.CSSProperties = {
    fontSize: '0.82rem',
    fontWeight: 800,
    color: 'var(--text-primary)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: '0.4rem',
  };

  return (
    <div
      ref={cardTopRef}
      style={{
        padding: '0.75rem',
        display: 'flex',
        flexDirection: 'column',
        gap: '0.75rem',
        scrollMarginTop: '72px',
      }}
    >
      {/* 1. Horizontal Quick Teacher Avatar Strip + Progress */}
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: '0.5rem',
          padding: '0.65rem 0.72rem',
          borderRadius: '13px',
          background: 'var(--main-bg)',
          border: '1px solid var(--border-color)',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.45rem',
            flexWrap: 'wrap',
          }}
        >
          <span style={{ fontSize: '0.76rem', fontWeight: 800, color: 'var(--text-secondary)' }}>
            គ្រូទី {selectedIndex + 1}/{teachers.length} • គ្រប់លក្ខខណ្ឌ{' '}
            <strong style={{ color: '#059669' }}>
              {completedCount}/{teachers.length}
            </strong>
          </span>

          {nextIncompleteTeacher && (
            <button
              type="button"
              onClick={() => jumpToTeacher(nextIncompleteTeacher.id, false)}
              style={{
                padding: '0.24rem 0.58rem',
                borderRadius: '999px',
                border: '1px solid rgba(245, 158, 11, 0.45)',
                background: 'rgba(245, 158, 11, 0.14)',
                color: '#b45309',
                fontSize: '0.71rem',
                fontWeight: 800,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.25rem',
              }}
            >
              <span>ទៅគ្រូខ្វះបន្ទាប់</span>
              <AppIcon name="chevron-right" size={12} />
            </button>
          )}
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.45rem',
            overflowX: 'auto',
            paddingBottom: '0.18rem',
          }}
        >
          {teachers.map((t) => {
            const active = t.id === teacher.id;
            const tDone = evalByTeacherId.get(t.id)?.isComplete;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => jumpToTeacher(t.id, false)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.38rem',
                  padding: '0.26rem 0.62rem 0.26rem 0.28rem',
                  borderRadius: '999px',
                  border: active
                    ? '2px solid #2563eb'
                    : '1px solid var(--border-color)',
                  background: active
                    ? 'rgba(37, 99, 235, 0.13)'
                    : 'var(--card-bg)',
                  color: active ? '#1d4ed8' : 'var(--text-primary)',
                  fontSize: '0.76rem',
                  fontWeight: active ? 800 : 700,
                  whiteSpace: 'nowrap',
                  flexShrink: 0,
                  cursor: 'pointer',
                }}
              >
                <div style={{ position: 'relative' }}>
                  <TeacherAvatar teacher={t} size={26} />
                  <span
                    style={{
                      position: 'absolute',
                      right: '-2px',
                      bottom: '-2px',
                      width: '10px',
                      height: '10px',
                      borderRadius: '50%',
                      background: tDone ? '#10b981' : '#f59e0b',
                      border: '1.5px solid var(--card-bg)',
                    }}
                  />
                </div>
                <span>{t.fullName || t.name}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 2. Active Teacher Header Card + Prev/Next */}
      <div
        style={{
          padding: '0.82rem 0.9rem',
          borderRadius: '14px',
          background:
            'linear-gradient(135deg, rgba(37, 99, 235, 0.1) 0%, rgba(13, 148, 136, 0.08) 100%)',
          border: '1px solid rgba(37, 99, 235, 0.25)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.6rem',
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', minWidth: 0, flex: '1 1 180px' }}>
          <TeacherAvatar teacher={teacher} size={44} />
          <div style={{ minWidth: 0 }}>
            <div
              style={{
                fontSize: '1.02rem',
                fontWeight: 800,
                color: 'var(--text-primary)',
                lineHeight: 1.25,
              }}
            >
              {teacher.fullName || teacher.name}
            </div>
            <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', marginTop: '2px' }}>
              {teacher.subject || teacher.teacherId || 'គ្រូបង្រៀន'}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.24rem',
              padding: '0.26rem 0.62rem',
              borderRadius: '999px',
              fontWeight: 800,
              fontSize: '0.75rem',
              background: ev.isComplete
                ? 'rgba(16, 185, 129, 0.18)'
                : 'rgba(245, 158, 11, 0.18)',
              color: ev.isComplete ? '#059669' : '#b45309',
            }}
          >
            {ev.isComplete && <AppIcon name="check" size={12} strokeWidth={2.8} />}
            <span>
              {ev.isComplete ? 'គ្រប់លក្ខខណ្ឌ' : `ខ្វះ ${ev.missingLabels.length}`}
            </span>
          </span>
          {!ev.isComplete && ev.missingLabels.length > 0 && (
            <span style={{ fontSize: '0.7rem', color: 'var(--text-secondary)', width: '100%' }}>
              ខ្វះ៖ {ev.missingLabels.join(', ')}
            </span>
          )}
        </div>
      </div>

      {/* Week 4 Exam Schedule Config Banner */}
      {currentWeekHasExam && showCol('exam') && (
        <div
          style={{
            padding: '0.75rem 0.85rem',
            borderRadius: '13px',
            background: 'rgba(139, 92, 246, 0.06)',
            border: '1px solid rgba(139, 92, 246, 0.25)',
          }}
        >
          <ExamHeaderConfig
            config={currentExamCfg}
            onChange={onExamScheduleChange}
            onOpenNotice={onOpenExamNotice}
          />
        </div>
      )}

      {/* 3. Stacked Full-Width Evaluation Cards */}
      {showCol('topic') && (
        <div style={sectionCardStyle}>
          <div style={sectionTitleStyle}>
            <span>១. រៀន Topic (≥១/សប្តាហ៍)</span>
            <button
              type="button"
              onClick={() =>
                onOpenPrintModal({
                  teacherId: teacher.id,
                  teacherName: teacher.fullName || teacher.name || 'គ្រូបង្រៀន',
                  weekKey: currentWeekKey,
                  editingRequest: null,
                })
              }
              style={{
                height: '28px',
                padding: '0 0.6rem',
                borderRadius: '7px',
                border: '1px dashed rgba(59, 130, 246, 0.5)',
                background: 'rgba(59, 130, 246, 0.1)',
                color: '#2563eb',
                fontSize: '0.73rem',
                fontWeight: 700,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.25rem',
              }}
            >
              <AppIcon name="printer" size={12} />
              <span>+ ស្នើ Print</span>
            </button>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <button
              type="button"
              onClick={() =>
                onUpdateTeacherWeek(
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
                height: '38px',
                padding: '0 0.75rem',
                borderRadius: '10px',
                border: entry.topicDone
                  ? '1.5px solid #10b981'
                  : '1px solid var(--border-color)',
                background: entry.topicDone
                  ? 'rgba(16, 185, 129, 0.14)'
                  : 'var(--main-bg)',
                color: entry.topicDone ? '#059669' : 'var(--text-secondary)',
                fontWeight: 800,
                fontSize: '0.84rem',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '0.35rem',
              }}
            >
              {entry.topicDone && <AppIcon name="check" size={14} strokeWidth={2.8} />}
              <span>{entry.topicDone ? 'បានរៀន Topic' : 'មិនទាន់រៀន'}</span>
            </button>

            <IntStepper
              value={entry.topicCount}
              onChange={(val, imm) =>
                onUpdateTeacherWeek(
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
              onUpdateTeacherWeek(
                teacher.id,
                currentWeekKey,
                (prev) => ({ ...prev, topicTitle: e.target.value }),
                false
              )
            }
            placeholder="ចំណងជើង / បរិយាយ Topic..."
            className="input-field"
            style={{ fontSize: '0.82rem', minHeight: '52px', resize: 'vertical' }}
          />

          <TopicPrintCellList
            requests={teacherPrintRequests}
            canToggleStatus={true}
            actorName={adminName || 'Admin'}
            compact={false}
            onEdit={(req) =>
              onOpenPrintModal({
                teacherId: teacher.id,
                teacherName: teacher.fullName || teacher.name || 'គ្រូបង្រៀន',
                weekKey: currentWeekKey,
                editingRequest: req,
              })
            }
          />
        </div>
      )}

      {showCol('homework') && (
        <div style={sectionCardStyle}>
          <div style={{ ...sectionTitleStyle, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.4rem' }}>
            <span>២. កិច្ចការផ្ទះសិស្ស</span>
            {onOpenHomeworkModal && (
              <button
                type="button"
                onClick={() =>
                  onOpenHomeworkModal({
                    teacherId: teacher.id,
                    teacherName: teacher.fullName || teacher.name || 'គ្រូបង្រៀន',
                    weekKey: currentWeekKey,
                    classId: Array.from(teacherClassIds)[0] || null,
                    createNew: true,
                  })
                }
                style={{
                  padding: '0.2rem 0.52rem',
                  borderRadius: '7px',
                  border: '1px solid rgba(37, 99, 235, 0.4)',
                  background: 'rgba(37, 99, 235, 0.12)',
                  color: '#2563eb',
                  fontSize: '0.7rem',
                  fontWeight: 800,
                  cursor: 'pointer',
                }}
              >
                + Add Homework
              </button>
            )}
          </div>
          <StatusCountNoteCell
            status={entry.homeworkStatus}
            count={entry.homeworkCount}
            note={entry.homeworkNote}
            labels={HOMEWORK_STATUS_LABELS}
            notePlaceholder="មតិបន្ថែម / ចំណាំ HW..."
            onStatusChange={(nextStatus: CompletionDropdownStatus) =>
              onUpdateTeacherWeek(
                teacher.id,
                currentWeekKey,
                (prev) => applyDropdownStatusChange(prev, 'homework', nextStatus),
                true
              )
            }
            onCountChange={(val, imm) =>
              onUpdateTeacherWeek(
                teacher.id,
                currentWeekKey,
                (prev) => applyStatusCountChange(prev, 'homework', val),
                imm
              )
            }
            onNoteChange={(text) =>
              onUpdateTeacherWeek(
                teacher.id,
                currentWeekKey,
                (prev) => ({ ...prev, homeworkNote: text }),
                false
              )
            }
          />
          {onOpenHomeworkModal && (
            <HomeworkWeekCellList
              items={teacherHomeworks}
              allTrackers={allTrackers}
              classes={allClasses}
              allStudents={allStudents}
              compact={false}
              onOpenTracker={(hw) =>
                onOpenHomeworkModal({
                  teacherId: teacher.id,
                  teacherName: teacher.fullName || teacher.name || 'គ្រូបង្រៀន',
                  weekKey: currentWeekKey,
                  classId: hw.classId,
                  trackerId: hw.id,
                  createNew: false,
                })
              }
            />
          )}
        </div>
      )}

      {showCol('video') && (
        <div style={sectionCardStyle}>
          <div style={sectionTitleStyle}>
            <span>៣. ថតវីដេអូ Topic</span>
          </div>
          <StatusCountNoteCell
            status={entry.videoStatus}
            count={entry.videoCount}
            note={entry.videoNote}
            labels={VIDEO_STATUS_LABELS}
            urlValue={entry.videoUrl}
            urlPlaceholder="Link វីដេអូ (Telegram/Drive)..."
            notePlaceholder="មតិបន្ថែម / ចំណាំវីដេអូ..."
            onStatusChange={(nextStatus: CompletionDropdownStatus) =>
              onUpdateTeacherWeek(
                teacher.id,
                currentWeekKey,
                (prev) => applyDropdownStatusChange(prev, 'video', nextStatus),
                true
              )
            }
            onCountChange={(val, imm) =>
              onUpdateTeacherWeek(
                teacher.id,
                currentWeekKey,
                (prev) => applyStatusCountChange(prev, 'video', val),
                imm
              )
            }
            onUrlChange={(urlVal) =>
              onUpdateTeacherWeek(
                teacher.id,
                currentWeekKey,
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
              onUpdateTeacherWeek(
                teacher.id,
                currentWeekKey,
                (prev) => ({ ...prev, videoNote: text }),
                false
              )
            }
          />
        </div>
      )}

      {currentWeekHasExam && showCol('exam') && (
        <div
          style={{
            ...sectionCardStyle,
            borderColor: 'rgba(139, 92, 246, 0.35)',
            background: 'rgba(139, 92, 246, 0.04)',
          }}
        >
          <div style={{ ...sectionTitleStyle, color: '#7c3aed' }}>
            <span>៤. វិញ្ញាសាប្រឡង (៣ ដំណាក់កាល)</span>
          </div>
          <ExamStagesCell
            entry={entry}
            onToggleStage={(field) =>
              onUpdateTeacherWeek(
                teacher.id,
                currentWeekKey,
                (prev) => ({ ...prev, [field]: !prev[field] }),
                true
              )
            }
            onNoteChange={(text) =>
              onUpdateTeacherWeek(
                teacher.id,
                currentWeekKey,
                (prev) => ({ ...prev, examNote: text }),
                false
              )
            }
          />
        </div>
      )}

      {showCol('task') && (
        <div style={sectionCardStyle}>
          <div style={sectionTitleStyle}>
            <span>{currentWeekHasExam ? '៥' : '៤'}. Task (កិច្ចការពិសេស)</span>
          </div>
          <SpecialTaskCell
            entry={entry}
            onCountChange={(val, imm) =>
              onUpdateTeacherWeek(
                teacher.id,
                currentWeekKey,
                (prev) => ({ ...prev, taskCount: val }),
                imm
              )
            }
            onToggleDone={() =>
              onUpdateTeacherWeek(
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
              onUpdateTeacherWeek(
                teacher.id,
                currentWeekKey,
                (prev) => ({ ...prev, taskDescription: desc }),
                false
              )
            }
          />
        </div>
      )}

      {(showCol('absence') || showCol('late')) && (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
            gap: '0.65rem',
          }}
        >
          {showCol('absence') && (
            <div style={sectionCardStyle}>
              <div style={sectionTitleStyle}>
                <span>អវត្តមាន (ថ្ងៃ)</span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.35rem' }}>
                  <span style={{ fontSize: '0.76rem', color: '#d97706', fontWeight: 700 }}>
                    ច្បាប់៖
                  </span>
                  <IntStepper
                    value={entry.permissionDays}
                    onChange={(val, imm) =>
                      onUpdateTeacherWeek(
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
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.35rem' }}>
                  <span style={{ fontSize: '0.76rem', color: '#dc2626', fontWeight: 700 }}>
                    ឥតច្បាប់៖
                  </span>
                  <IntStepper
                    value={entry.absentDays}
                    onChange={(val, imm) =>
                      onUpdateTeacherWeek(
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
            </div>
          )}

          {showCol('late') && (
            <div style={sectionCardStyle}>
              <div style={sectionTitleStyle}>
                <span>មកយឺត & នាទី</span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.35rem' }}>
                  <span style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', fontWeight: 700 }}>
                    ដង៖
                  </span>
                  <IntStepper
                    value={entry.lateCount}
                    onChange={(val, imm) =>
                      onUpdateTeacherWeek(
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
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.35rem' }}>
                  <span style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', fontWeight: 700 }}>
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
                      height: '32px',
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
                        onUpdateTeacherWeek(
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
                        width: '48px',
                        height: '100%',
                        border: 'none',
                        background: 'transparent',
                        textAlign: 'center',
                        fontWeight: 700,
                        fontSize: '0.84rem',
                        color: entry.lateMinutes > 0 ? '#ea580c' : 'var(--text-primary)',
                        outline: 'none',
                      }}
                    />
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateTeacherWeek(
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
                        padding: '0 8px',
                        border: 'none',
                        borderLeft: '1px solid var(--border-color)',
                        background: 'transparent',
                        color: 'var(--text-secondary)',
                        fontSize: '0.75rem',
                        fontWeight: 800,
                        cursor: 'pointer',
                      }}
                    >
                      +5
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {visibleWeekCustomCols.map((col) => (
        <div
          key={col.id}
          style={{
            ...sectionCardStyle,
            borderLeft: `3px solid ${col.color || '#0d9488'}`,
          }}
        >
          <div style={{ ...sectionTitleStyle, color: col.color || 'var(--text-primary)' }}>
            <span>
              {col.label}
              {col.requiredForCompletion && (
                <span style={{ color: '#ef4444', marginLeft: '3px' }}>*</span>
              )}
            </span>
          </div>
          <CustomColumnCell
            column={col}
            value={entry.customValues?.[col.id]}
            onChange={(nextVal, imm) =>
              onUpdateCustomCellValue(teacher.id, currentWeekKey, col.id, nextVal, imm)
            }
          />
        </div>
      ))}

      {showCol('note') && (
        <div style={sectionCardStyle}>
          <div style={sectionTitleStyle}>
            <span>ចំណាំរួម</span>
          </div>
          <input
            type="text"
            value={entry.note}
            onChange={(e) =>
              onUpdateTeacherWeek(
                teacher.id,
                currentWeekKey,
                (prev) => ({ ...prev, note: e.target.value }),
                false
              )
            }
            placeholder="ចំណាំផ្សេងៗ..."
            className="input-field"
            style={{ fontSize: '0.84rem' }}
          />
        </div>
      )}

      {/* 4. Bottom Sticky Prev / Auto-Save Status / Next Teacher Navigation */}
      <div
        style={{
          position: 'sticky',
          bottom: '8px',
          zIndex: 15,
          padding: '0.55rem 0.65rem',
          borderRadius: '13px',
          background: 'var(--modal-bg, var(--card-bg))',
          border: '1px solid var(--border-color)',
          boxShadow: '0 8px 24px rgba(15, 23, 42, 0.16)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.45rem',
        }}
      >
        <button
          type="button"
          disabled={!prevTeacher}
          onClick={() => prevTeacher && jumpToTeacher(prevTeacher.id, true)}
          className="btn"
          style={{
            gap: '0.28rem',
            padding: '0.48rem 0.78rem',
            fontSize: '0.8rem',
            opacity: prevTeacher ? 1 : 0.45,
          }}
        >
          <AppIcon name="chevron-left" size={15} />
          <span>គ្រូមុន</span>
        </button>

        <span
          style={{
            fontSize: '0.72rem',
            fontWeight: 700,
            color:
              saveState === 'error'
                ? '#dc2626'
                : saveState === 'saving'
                  ? '#2563eb'
                  : '#059669',
            textAlign: 'center',
          }}
        >
          {saveState === 'saving'
            ? 'កំពុងរក្សាទុក...'
            : saveState === 'error'
              ? 'រក្សាទុកបរាជ័យ'
              : '✓ រក្សាទុកស្វ័យប្រវត្តិ'}
        </span>

        <button
          type="button"
          disabled={!nextTeacher}
          onClick={() => nextTeacher && jumpToTeacher(nextTeacher.id, true)}
          className="btn btn-primary"
          style={{
            gap: '0.28rem',
            padding: '0.48rem 0.85rem',
            fontSize: '0.8rem',
            opacity: nextTeacher ? 1 : 0.45,
          }}
        >
          <span>គ្រូបន្ទាប់</span>
          <AppIcon name="chevron-right" size={15} />
        </button>
      </div>
    </div>
  );
}

export function MobileMonthlySummaryCards({
  summaries,
  activeWeeks,
  visibleMonthlyCustomCols,
  showCol,
  onJumpToWeekTeacher,
}: {
  summaries: TeacherMonthlySummary[];
  activeWeeks: { key: WeekKey; label: string; shortLabel: string }[];
  visibleMonthlyCustomCols: CustomTrackingColumn[];
  showCol: (colId: BuiltinColumnKey) => boolean;
  onJumpToWeekTeacher: (weekKey: WeekKey, teacherId: string) => void;
}) {
  if (summaries.length === 0) {
    return (
      <div style={{ padding: '2rem 1rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
        មិនមានទិន្នន័យគ្រូសម្រាប់ខែនេះទេ។
      </div>
    );
  }

  return (
    <div style={{ padding: '0.75rem', display: 'flex', flexDirection: 'column', gap: '0.7rem' }}>
      {summaries.map((s, idx) => (
        <div
          key={s.teacher.id}
          style={{
            padding: '0.85rem 0.9rem',
            borderRadius: '14px',
            border: '1px solid var(--border-color)',
            background: 'var(--card-bg)',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.55rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.55rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', minWidth: 0 }}>
              <span style={{ fontSize: '0.76rem', fontWeight: 800, color: 'var(--text-secondary)' }}>
                {idx + 1}.
              </span>
              <TeacherAvatar teacher={s.teacher} size={36} />
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 800, fontSize: '0.94rem', color: 'var(--text-primary)' }}>
                  {s.teacher.fullName}
                </div>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
                  {s.teacher.subject || s.teacher.teacherId || 'គ្រូបង្រៀន'}
                </div>
              </div>
            </div>

            {showCol('status') && (
              <span
                style={{
                  padding: '0.2rem 0.55rem',
                  borderRadius: '999px',
                  fontSize: '0.76rem',
                  fontWeight: 800,
                  background:
                    s.completionPct === 100
                      ? 'rgba(16, 185, 129, 0.16)'
                      : s.completionPct >= 60
                        ? 'rgba(245, 158, 11, 0.16)'
                        : 'rgba(239, 68, 68, 0.14)',
                  color:
                    s.completionPct === 100
                      ? '#059669'
                      : s.completionPct >= 60
                        ? '#b45309'
                        : '#dc2626',
                  flexShrink: 0,
                }}
              >
                {s.completionPct}%
              </span>
            )}
          </div>

          {/* Clickable S1..S5 Week Jump Chips */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
            {activeWeeks.map((w) => {
              const done = s.perWeek[w.key]?.complete;
              return (
                <button
                  key={w.key}
                  type="button"
                  onClick={() => onJumpToWeekTeacher(w.key, s.teacher.id)}
                  style={{
                    padding: '0.22rem 0.52rem',
                    borderRadius: '7px',
                    border: done
                      ? '1px solid rgba(16, 185, 129, 0.45)'
                      : '1px solid rgba(245, 158, 11, 0.45)',
                    background: done
                      ? 'rgba(16, 185, 129, 0.12)'
                      : 'rgba(245, 158, 11, 0.12)',
                    color: done ? '#059669' : '#b45309',
                    fontSize: '0.73rem',
                    fontWeight: 800,
                    cursor: 'pointer',
                  }}
                >
                  {w.shortLabel} {done ? '✓' : '•'}
                </button>
              );
            })}
          </div>

          {/* Key Metric Pills */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
              gap: '0.4rem',
              fontSize: '0.75rem',
            }}
          >
            {showCol('topic') && (
              <div style={metricTileStyle}>
                <span style={{ color: 'var(--text-secondary)' }}>Topic៖</span>{' '}
                <strong style={{ color: '#059669' }}>{s.totalTopics}</strong>
              </div>
            )}
            {showCol('homework') && (
              <div style={metricTileStyle}>
                <span style={{ color: 'var(--text-secondary)' }}>កិច្ចការផ្ទះ៖</span>{' '}
                <strong>{s.totalHomeworkCount}</strong>
              </div>
            )}
            {showCol('video') && (
              <div style={metricTileStyle}>
                <span style={{ color: 'var(--text-secondary)' }}>វីដេអូ៖</span>{' '}
                <strong>{s.totalVideoCount}</strong>
              </div>
            )}
            {showCol('task') && (
              <div style={metricTileStyle}>
                <span style={{ color: 'var(--text-secondary)' }}>Task៖</span>{' '}
                <strong>{s.totalTaskCount}</strong>
              </div>
            )}
            {showCol('absence') && (
              <div style={metricTileStyle}>
                <span style={{ color: 'var(--text-secondary)' }}>អវត្តមាន៖</span>{' '}
                <strong style={{ color: s.totalAbsenceDays > 0 ? '#dc2626' : 'var(--text-primary)' }}>
                  {s.totalAbsenceDays} ថ្ងៃ
                </strong>
              </div>
            )}
            {showCol('late') && (
              <div style={metricTileStyle}>
                <span style={{ color: 'var(--text-secondary)' }}>មកយឺត៖</span>{' '}
                <strong style={{ color: s.lateCount > 0 ? '#ea580c' : 'var(--text-primary)' }}>
                  {s.lateCount} ដង ({s.lateMinutes}ន.)
                </strong>
              </div>
            )}
            {visibleMonthlyCustomCols.map((col) => {
              const summary = buildCustomColumnMonthlySummary(col, s.perWeek, activeWeeks);
              return (
                <div key={col.id} style={metricTileStyle}>
                  <span style={{ color: col.color || 'var(--text-secondary)' }}>{col.label}៖</span>{' '}
                  <strong>{summary.summaryText || '—'}</strong>
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

const metricTileStyle: React.CSSProperties = {
  padding: '0.36rem 0.52rem',
  borderRadius: '8px',
  background: 'var(--main-bg)',
  border: '1px solid var(--border-color)',
};

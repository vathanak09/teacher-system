"use client";

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { CLASS_COLORS, CLASS_ICONS } from '@/constants/classAppearance';
import { formatDateToDMY } from '@/utils/dateFormatter';
import { useBackClose } from '@/utils/useBackClose';
import { useConfirm } from '@/components/ConfirmDialog';
import { AppIcon } from '@/components/AppIcons';
import CustomDatePicker from '@/components/CustomDatePicker';
import CustomSelectDropdown from '@/components/CustomSelectDropdown';
import { postService, taskService, teachingRecordService } from '@/services/db';
import { EnrichedClassSummary } from './dashboardMetrics';
import {
  EnrichedClassTask,
  EnrichedTeachingRecord,
  buildClassTaskPayload,
  buildTeachingRecordPayload,
  formatTaskExternalHref,
  getLatestClassTasks,
  getLatestClassTeachingRecords,
  getLatestPageForBook,
  getLocalDateYMD,
  resolveDefaultRecordBookId,
} from './teacherClassActivityHelpers';

interface TeacherClassActivitySectionProps {
  classes: EnrichedClassSummary[];
  teachingRecords: any[];
  tasks: any[];
}

const MODAL_BACKDROP_STYLE: React.CSSProperties = {
  position: 'fixed',
  inset: 0,
  zIndex: 1000,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  padding: '1rem',
  background: 'rgba(15, 23, 42, 0.55)',
  backdropFilter: 'blur(4px)',
};

const MODAL_CARD_STYLE: React.CSSProperties = {
  width: '100%',
  maxWidth: '520px',
  padding: '1.5rem',
  borderRadius: '18px',
  background: 'var(--modal-bg, var(--bg-primary))',
  display: 'flex',
  flexDirection: 'column',
  gap: '1.15rem',
  maxHeight: '90vh',
  overflowY: 'auto',
};

const INPUT_STYLE: React.CSSProperties = {
  width: '100%',
  boxSizing: 'border-box',
  padding: '0.68rem 0.8rem',
  borderRadius: '10px',
  border: '1px solid var(--border-color)',
  background: 'var(--bg-secondary)',
  color: 'var(--text-primary)',
  fontSize: '0.88rem',
};

function RecordItemRow({
  rec,
  onEdit,
  onDelete,
}: {
  rec: EnrichedTeachingRecord;
  onEdit: (rec: EnrichedTeachingRecord) => void;
  onDelete: (rec: EnrichedTeachingRecord) => void;
}) {
  const bookLabel = rec.bookName
    ? rec.bookLevel
      ? `${rec.bookName} (${rec.bookLevel})`
      : rec.bookName
    : 'មិនមានសៀវភៅ';

  return (
    <div
      style={{
        padding: '0.75rem 0.85rem',
        borderRadius: '11px',
        background: 'var(--main-bg)',
        border: '1px solid var(--border-color)',
        display: 'flex',
        flexDirection: 'column',
        gap: '0.42rem',
      }}
    >
      {/* Top row: Date + Book badge + Edit/Delete */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.5rem',
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap', minWidth: 0 }}>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.28rem',
              padding: '0.16rem 0.48rem',
              borderRadius: '7px',
              background: 'rgba(37, 99, 235, 0.1)',
              color: '#2563eb',
              fontSize: '0.73rem',
              fontWeight: 800,
              whiteSpace: 'nowrap',
            }}
          >
            <AppIcon name="calendar" size={12} />
            <span>{rec.date ? formatDateToDMY(rec.date) : 'គ្មានថ្ងៃ'}</span>
          </span>
          <span
            style={{
              padding: '0.16rem 0.52rem',
              borderRadius: '7px',
              background: 'var(--bg-secondary)',
              border: '1px solid var(--border-color)',
              color: 'var(--text-primary)',
              fontSize: '0.73rem',
              fontWeight: 700,
              maxWidth: '220px',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
            title={bookLabel}
          >
            {bookLabel}
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.28rem', flexShrink: 0 }}>
          <button
            type="button"
            onClick={() => onEdit(rec)}
            title="កែប្រែកំណត់ត្រា"
            style={{
              width: '28px',
              height: '28px',
              borderRadius: '7px',
              border: '1px solid rgba(59, 130, 246, 0.25)',
              background: 'rgba(59, 130, 246, 0.08)',
              color: '#2563eb',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
            }}
          >
            <AppIcon name="edit" size={13} />
          </button>
          <button
            type="button"
            onClick={() => onDelete(rec)}
            title="លុបកំណត់ត្រា"
            style={{
              width: '28px',
              height: '28px',
              borderRadius: '7px',
              border: '1px solid rgba(239, 68, 68, 0.22)',
              background: 'rgba(239, 68, 68, 0.08)',
              color: '#dc2626',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
            }}
          >
            <AppIcon name="trash" size={13} />
          </button>
        </div>
      </div>

      {/* Pages & Progress Bar */}
      {(rec.pages > 0 || rec.totalPages > 0) && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <span style={{ fontSize: '0.76rem', fontWeight: 700, color: '#2563eb', whiteSpace: 'nowrap' }}>
            ទំព័រ {rec.pages}
            {rec.totalPages > 0 ? (
              <span style={{ color: 'var(--text-secondary)', fontWeight: 600 }}> / {rec.totalPages}</span>
            ) : null}
          </span>
          {rec.totalPages > 0 && (
            <>
              <div
                style={{
                  flex: 1,
                  height: '5px',
                  borderRadius: '999px',
                  background: 'var(--border-color)',
                  overflow: 'hidden',
                  minWidth: '50px',
                }}
              >
                <div
                  style={{
                    width: `${rec.percent}%`,
                    height: '100%',
                    borderRadius: '999px',
                    background: 'linear-gradient(90deg, #3b82f6, #2563eb)',
                  }}
                />
              </div>
              <span
                style={{
                  fontSize: '0.71rem',
                  fontWeight: 800,
                  color: 'var(--text-secondary)',
                  whiteSpace: 'nowrap',
                }}
              >
                {rec.percent}%
              </span>
            </>
          )}
        </div>
      )}

      {/* Detailed Content */}
      <div
        style={{
          fontSize: '0.82rem',
          lineHeight: 1.5,
          color: rec.content ? 'var(--text-primary)' : 'var(--text-secondary)',
          whiteSpace: 'pre-wrap',
          wordBreak: 'break-word',
        }}
      >
        {rec.content || 'មិនមានខ្លឹមសារបង្រៀនលម្អិត'}
      </div>

      {/* Optional Note */}
      {rec.other && (
        <div
          style={{
            fontSize: '0.75rem',
            color: 'var(--text-secondary)',
            paddingTop: '0.2rem',
            borderTop: '1px dashed var(--border-color)',
            whiteSpace: 'pre-wrap',
            wordBreak: 'break-word',
          }}
        >
          កំណត់សម្គាល់៖ {rec.other}
        </div>
      )}
    </div>
  );
}

function TaskItemRow({
  task,
  isToggling,
  onToggleDone,
  onEdit,
  onDelete,
}: {
  task: EnrichedClassTask;
  isToggling: boolean;
  onToggleDone: (task: EnrichedClassTask) => void;
  onEdit: (task: EnrichedClassTask) => void;
  onDelete: (task: EnrichedClassTask) => void;
}) {
  const sourceHref = formatTaskExternalHref(task.sourceType, task.sourceValue);
  const formattedDue = task.durationValue
    ? task.durationType === 'date'
      ? formatDateToDMY(task.durationValue)
      : `${task.durationValue} ថ្ងៃ`
    : '';

  return (
    <div
      style={{
        padding: '0.75rem 0.85rem',
        borderRadius: '11px',
        background: 'var(--main-bg)',
        border: task.isDone
          ? '1px solid rgba(16, 185, 129, 0.3)'
          : '1px solid var(--border-color)',
        display: 'flex',
        flexDirection: 'column',
        gap: '0.45rem',
      }}
    >
      {/* Top row: Completion checkbox button + Title + Edit/Delete */}
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '0.5rem' }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.5rem', flex: 1, minWidth: 0 }}>
          <button
            type="button"
            disabled={isToggling}
            onClick={() => onToggleDone(task)}
            title={task.isDone ? 'សម្គាល់ថាមិនទាន់រួច' : 'សម្គាល់ថាបានបញ្ចប់ 100%'}
            style={{
              marginTop: '0.1rem',
              width: '20px',
              height: '20px',
              borderRadius: '6px',
              border: task.isDone ? '1px solid #10b981' : '1.5px solid var(--text-secondary)',
              background: task.isDone ? '#10b981' : 'transparent',
              color: '#ffffff',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: isToggling ? 'wait' : 'pointer',
              flexShrink: 0,
              opacity: isToggling ? 0.6 : 1,
            }}
          >
            {task.isDone ? <AppIcon name="check" size={12} strokeWidth={2.5} /> : null}
          </button>

          <strong
            style={{
              fontSize: '0.86rem',
              fontWeight: 800,
              color: task.isDone ? 'var(--text-secondary)' : 'var(--text-primary)',
              textDecoration: task.isDone ? 'line-through' : 'none',
              lineHeight: 1.4,
              wordBreak: 'break-word',
            }}
          >
            {task.title || 'កិច្ចការគ្មានចំណងជើង'}
          </strong>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.28rem', flexShrink: 0 }}>
          <button
            type="button"
            onClick={() => onEdit(task)}
            title="កែប្រែកិច្ចការ"
            style={{
              width: '28px',
              height: '28px',
              borderRadius: '7px',
              border: '1px solid rgba(59, 130, 246, 0.25)',
              background: 'rgba(59, 130, 246, 0.08)',
              color: '#2563eb',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
            }}
          >
            <AppIcon name="edit" size={13} />
          </button>
          <button
            type="button"
            onClick={() => onDelete(task)}
            title="លុបកិច្ចការ"
            style={{
              width: '28px',
              height: '28px',
              borderRadius: '7px',
              border: '1px solid rgba(239, 68, 68, 0.22)',
              background: 'rgba(239, 68, 68, 0.08)',
              color: '#dc2626',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
            }}
          >
            <AppIcon name="trash" size={13} />
          </button>
        </div>
      </div>

      {/* Detail description */}
      {task.detail && (
        <div
          style={{
            fontSize: '0.8rem',
            lineHeight: 1.5,
            color: 'var(--text-secondary)',
            whiteSpace: 'pre-wrap',
            wordBreak: 'break-word',
            paddingLeft: '1.75rem',
          }}
        >
          {task.detail}
        </div>
      )}

      {/* Meta chips: Due date + Source link */}
      {(formattedDue || sourceHref) && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
            flexWrap: 'wrap',
            paddingLeft: '1.75rem',
            fontSize: '0.73rem',
          }}
        >
          {formattedDue && (
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.25rem',
                padding: '0.14rem 0.45rem',
                borderRadius: '6px',
                background: 'var(--bg-secondary)',
                color: 'var(--text-secondary)',
                fontWeight: 600,
              }}
            >
              <AppIcon name="clock" size={12} />
              <span>{formattedDue}</span>
            </span>
          )}

          {sourceHref && (
            <a
              href={sourceHref}
              target="_blank"
              rel="noopener noreferrer"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.25rem',
                padding: '0.14rem 0.48rem',
                borderRadius: '6px',
                background: 'rgba(13, 148, 136, 0.1)',
                color: '#0d9488',
                fontWeight: 700,
                textDecoration: 'none',
                maxWidth: '210px',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
              title={task.sourceValue}
            >
              <AppIcon name="external-link" size={11} />
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {task.sourceType === 'post' ? `Post: ${task.sourceValue}` : task.sourceValue}
              </span>
            </a>
          )}
        </div>
      )}

      {/* Progress bar */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.5rem',
          paddingLeft: '1.75rem',
          marginTop: '0.08rem',
        }}
      >
        <div
          style={{
            flex: 1,
            height: '6px',
            borderRadius: '999px',
            background: 'var(--border-color)',
            overflow: 'hidden',
          }}
        >
          <div
            style={{
              width: `${task.progress}%`,
              height: '100%',
              borderRadius: '999px',
              background: task.isDone ? '#10b981' : '#0d9488',
              transition: 'width 0.25s ease',
            }}
          />
        </div>
        <span
          style={{
            fontSize: '0.72rem',
            fontWeight: 800,
            color: task.isDone ? '#059669' : '#0d9488',
            whiteSpace: 'nowrap',
          }}
        >
          {task.isDone ? 'ជោគជ័យ' : `${task.progress}%`}
        </span>
      </div>
    </div>
  );
}

export default function TeacherClassActivitySection({
  classes,
  teachingRecords,
  tasks,
}: TeacherClassActivitySectionProps) {
  const confirmDialog = useConfirm();

  const [expandedRecords, setExpandedRecords] = useState<Record<string, boolean>>({});
  const [expandedTasks, setExpandedTasks] = useState<Record<string, boolean>>({});
  const [togglingTaskIds, setTogglingTaskIds] = useState<Record<string, boolean>>({});

  // Teaching Record Modal state
  const [isRecordModalOpen, setIsRecordModalOpen] = useState(false);
  const [recordEditId, setRecordEditId] = useState<string | null>(null);
  const [recordClassId, setRecordClassId] = useState('');
  const [recordDateField, setRecordDateField] = useState('');
  const [recordBookField, setRecordBookField] = useState('');
  const [recordPagesField, setRecordPagesField] = useState<number | ''>('');
  const [recordContentField, setRecordContentField] = useState('');
  const [recordOtherField, setRecordOtherField] = useState('');
  const [recordError, setRecordError] = useState('');
  const [isSavingRecord, setIsSavingRecord] = useState(false);

  // Class Task Modal state
  const [isTaskModalOpen, setIsTaskModalOpen] = useState(false);
  const [taskEditId, setTaskEditId] = useState<string | null>(null);
  const [taskClassId, setTaskClassId] = useState('');
  const [taskTitleField, setTaskTitleField] = useState('');
  const [taskSourceTypeField, setTaskSourceTypeField] = useState<'post' | 'link'>('post');
  const [taskSourceValueField, setTaskSourceValueField] = useState('');
  const [taskDetailField, setTaskDetailField] = useState('');
  const [taskDurationTypeField, setTaskDurationTypeField] = useState<'date' | 'days'>('date');
  const [taskDurationValueField, setTaskDurationValueField] = useState('');
  const [taskProgressField, setTaskProgressField] = useState<number>(0);
  const [taskSuccessField, setTaskSuccessField] = useState<boolean>(false);
  const [taskError, setTaskError] = useState('');
  const [isSavingTask, setIsSavingTask] = useState(false);
  const [isPostDropdownOpen, setIsPostDropdownOpen] = useState(false);

  // Lazy-loaded posts for task reference autocomplete
  const [posts, setPosts] = useState<any[]>([]);
  const [postsLoaded, setPostsLoaded] = useState(false);

  useEffect(() => {
    if (!isTaskModalOpen || postsLoaded) return;
    let active = true;
    postService
      .getAll()
      .then((rows) => {
        if (!active) return;
        setPosts(Array.isArray(rows) ? rows : []);
        setPostsLoaded(true);
      })
      .catch(() => {
        if (active) setPostsLoaded(true);
      });
    return () => {
      active = false;
    };
  }, [isTaskModalOpen, postsLoaded]);

  const closeRecordModal = useCallback(() => {
    setIsRecordModalOpen(false);
    setRecordError('');
  }, []);

  const closeTaskModal = useCallback(() => {
    setIsTaskModalOpen(false);
    setIsPostDropdownOpen(false);
    setTaskError('');
  }, []);

  useBackClose(isRecordModalOpen, closeRecordModal, 'dashboard-teaching-record-modal');
  useBackClose(isTaskModalOpen, closeTaskModal, 'dashboard-class-task-modal');

  // Precompute per-class slices (latest 3 + total counts)
  const classActivityList = useMemo(() => {
    return classes.map((ec) => {
      const recordSlice = getLatestClassTeachingRecords(ec.cls, teachingRecords, 3);
      const taskSlice = getLatestClassTasks(ec.cls.id, tasks, 3);
      return {
        ec,
        recordSlice,
        taskSlice,
      };
    });
  }, [classes, teachingRecords, tasks]);

  const classDropdownOptions = useMemo(
    () =>
      classes.map((ec) => ({
        value: ec.cls.id,
        label: ec.cls.className || ec.cls.classCode || 'ថ្នាក់រៀន',
        sublabel: ec.cls.classCode ? `លេខកូដ: ${ec.cls.classCode}` : undefined,
      })),
    [classes]
  );

  const selectedRecordClassEntry = useMemo(
    () => classActivityList.find((item) => item.ec.cls.id === recordClassId) || null,
    [classActivityList, recordClassId]
  );

  const selectedRecordBooks: any[] = useMemo(() => {
    const books = selectedRecordClassEntry?.ec.cls?.books;
    return Array.isArray(books) ? books : [];
  }, [selectedRecordClassEntry]);

  const selectedRecordBookObj = useMemo(
    () => selectedRecordBooks.find((b) => String(b?.id || '') === recordBookField) || null,
    [selectedRecordBooks, recordBookField]
  );

  const previousPageHint = useMemo(() => {
    if (!selectedRecordClassEntry || !recordBookField) return null;
    return getLatestPageForBook(selectedRecordClassEntry.recordSlice.all, recordBookField);
  }, [selectedRecordClassEntry, recordBookField]);

  const openAddRecordModal = (targetClassId: string) => {
    const entry = classActivityList.find((item) => item.ec.cls.id === targetClassId);
    const defaultBookId = entry
      ? resolveDefaultRecordBookId(entry.ec.cls, entry.recordSlice.all)
      : '';
    setRecordEditId(null);
    setRecordClassId(targetClassId);
    setRecordDateField(getLocalDateYMD());
    setRecordBookField(defaultBookId);
    setRecordPagesField('');
    setRecordContentField('');
    setRecordOtherField('');
    setRecordError('');
    setIsRecordModalOpen(true);
  };

  const openEditRecordModal = (rec: EnrichedTeachingRecord) => {
    setRecordEditId(rec.id);
    setRecordClassId(rec.classId);
    setRecordDateField(rec.date || getLocalDateYMD());
    setRecordBookField(rec.bookId || '');
    setRecordPagesField(rec.pages > 0 ? rec.pages : '');
    setRecordContentField(rec.content || '');
    setRecordOtherField(rec.other || '');
    setRecordError('');
    setIsRecordModalOpen(true);
  };

  const handleRecordClassChange = (nextClassId: string) => {
    setRecordClassId(nextClassId);
    if (!recordEditId) {
      const entry = classActivityList.find((item) => item.ec.cls.id === nextClassId);
      setRecordBookField(
        entry ? resolveDefaultRecordBookId(entry.ec.cls, entry.recordSlice.all) : ''
      );
    }
  };

  const handleSaveRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recordClassId) {
      setRecordError('សូមជ្រើសរើសថ្នាក់រៀន!');
      return;
    }
    if (!recordDateField) {
      setRecordError('សូមបញ្ចូលកាលបរិច្ឆេទបង្រៀន!');
      return;
    }
    if (selectedRecordBooks.length > 0 && !recordBookField) {
      setRecordError('សូមជ្រើសរើសសៀវភៅ / កម្រិតសិក្សា!');
      return;
    }

    setRecordError('');
    setIsSavingRecord(true);
    try {
      const payload = buildTeachingRecordPayload({
        classId: recordClassId,
        date: recordDateField,
        bookId: recordBookField,
        pages: recordPagesField,
        content: recordContentField,
        other: recordOtherField,
        isEdit: Boolean(recordEditId),
      });

      if (recordEditId) {
        await teachingRecordService.update(recordEditId, payload);
      } else {
        await teachingRecordService.add(payload);
      }
      closeRecordModal();
    } catch (err) {
      console.error('Error saving teaching record:', err);
      setRecordError('មិនអាចរក្សាទុកកំណត់ត្រាបានទេ — សូមព្យាយាមម្តងទៀត!');
    } finally {
      setIsSavingRecord(false);
    }
  };

  const handleDeleteRecord = async (rec: EnrichedTeachingRecord) => {
    const ok = await confirmDialog({
      title: 'លុបកំណត់ត្រាបង្រៀន',
      message: 'តើអ្នកចង់លុបកំណត់ត្រាបង្រៀននេះទេ?',
      confirmText: 'លុប',
      cancelText: 'បោះបង់',
      variant: 'danger',
    });
    if (!ok) return;
    try {
      await teachingRecordService.delete(rec.id);
    } catch (err) {
      console.error('Error deleting teaching record:', err);
    }
  };

  const openAddTaskModal = (targetClassId: string) => {
    setTaskEditId(null);
    setTaskClassId(targetClassId);
    setTaskTitleField('');
    setTaskSourceTypeField('post');
    setTaskSourceValueField('');
    setTaskDetailField('');
    setTaskDurationTypeField('date');
    setTaskDurationValueField(getLocalDateYMD());
    setTaskProgressField(0);
    setTaskSuccessField(false);
    setTaskError('');
    setIsPostDropdownOpen(false);
    setIsTaskModalOpen(true);
  };

  const openEditTaskModal = (task: EnrichedClassTask) => {
    setTaskEditId(task.id);
    setTaskClassId(task.classId);
    setTaskTitleField(task.title || '');
    setTaskSourceTypeField(task.sourceType);
    setTaskSourceValueField(task.sourceValue || '');
    setTaskDetailField(task.detail || '');
    setTaskDurationTypeField(task.durationType === 'days' ? 'days' : 'date');
    setTaskDurationValueField(task.durationValue || getLocalDateYMD());
    setTaskProgressField(task.progress);
    setTaskSuccessField(task.success);
    setTaskError('');
    setIsPostDropdownOpen(false);
    setIsTaskModalOpen(true);
  };

  const handleSaveTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskClassId) {
      setTaskError('សូមជ្រើសរើសថ្នាក់រៀន!');
      return;
    }
    if (!taskTitleField.trim()) {
      setTaskError('សូមបញ្ចូលចំណងជើងកិច្ចការ!');
      return;
    }
    if (!taskDurationValueField.trim()) {
      setTaskError('សូមបញ្ចូលកាលបរិច្ឆេទអនុវត្ត!');
      return;
    }

    setTaskError('');
    setIsSavingTask(true);
    try {
      const payload = buildClassTaskPayload({
        classId: taskClassId,
        title: taskTitleField,
        sourceType: taskSourceTypeField,
        sourceValue: taskSourceValueField,
        detail: taskDetailField,
        durationType: taskDurationTypeField,
        durationValue: taskDurationValueField,
        progress: taskProgressField,
        success: taskSuccessField,
        isEdit: Boolean(taskEditId),
      });

      if (taskEditId) {
        await taskService.update(taskEditId, payload);
      } else {
        await taskService.add(payload);
      }
      closeTaskModal();
    } catch (err) {
      console.error('Error saving task:', err);
      setTaskError('មិនអាចរក្សាទុកកិច្ចការបានទេ — សូមព្យាយាមម្តងទៀត!');
    } finally {
      setIsSavingTask(false);
    }
  };

  const handleToggleTaskDone = async (task: EnrichedClassTask) => {
    if (!task.id) return;
    setTogglingTaskIds((prev) => ({ ...prev, [task.id]: true }));
    try {
      const nextDone = !task.isDone;
      const rawPrevProgress = Number(task.raw?.progress || 0);
      await taskService.update(task.id, {
        success: nextDone,
        progress: nextDone ? 100 : rawPrevProgress >= 100 ? 0 : rawPrevProgress,
      });
    } catch (err) {
      console.error('Error toggling task completion:', err);
    } finally {
      setTogglingTaskIds((prev) => ({ ...prev, [task.id]: false }));
    }
  };

  const handleDeleteTask = async (task: EnrichedClassTask) => {
    const ok = await confirmDialog({
      title: 'លុបកិច្ចការក្នុងថ្នាក់',
      message: 'តើអ្នកចង់លុបកិច្ចការនេះទេ?',
      confirmText: 'លុប',
      cancelText: 'បោះបង់',
      variant: 'danger',
    });
    if (!ok) return;
    try {
      await taskService.delete(task.id);
    } catch (err) {
      console.error('Error deleting task:', err);
    }
  };

  const filteredPosts = useMemo(() => {
    const q = taskSourceValueField.trim().toLowerCase();
    return posts
      .filter(
        (p) =>
          !q ||
          String(p?.postCode || '').toLowerCase().includes(q) ||
          String(p?.title || '').toLowerCase().includes(q)
      )
      .slice(0, 15);
  }, [posts, taskSourceValueField]);

  const firstClassId = classes[0]?.cls?.id || '';

  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
      {/* Section Header */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '0.65rem',
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.18rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
            <AppIcon name="book-open" size={19} style={{ color: '#2563eb' }} />
            <h2
              style={{
                margin: 0,
                fontSize: '1.04rem',
                fontWeight: 800,
                color: 'var(--text-primary)',
              }}
            >
              កំណត់ត្រាបង្រៀន & កិច្ចការតាមថ្នាក់ ({classes.length} ថ្នាក់)
            </h2>
          </div>
          <span style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
            បង្ហាញ 3 ធាតុចុងក្រោយក្នុងថ្នាក់នីមួយៗ — អាចចុចបន្ថែម ឬកែផ្ទាល់នៅទីនេះ
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
          {firstClassId && (
            <>
              <button
                type="button"
                onClick={() => openAddRecordModal(firstClassId)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.32rem',
                  padding: '0.42rem 0.78rem',
                  borderRadius: '9px',
                  border: '1px solid rgba(37, 99, 235, 0.25)',
                  background: 'rgba(37, 99, 235, 0.1)',
                  color: '#2563eb',
                  fontSize: '0.78rem',
                  fontWeight: 800,
                  cursor: 'pointer',
                }}
              >
                <AppIcon name="plus" size={14} />
                <span>បន្ថែមកំណត់ត្រា</span>
              </button>
              <button
                type="button"
                onClick={() => openAddTaskModal(firstClassId)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.32rem',
                  padding: '0.42rem 0.78rem',
                  borderRadius: '9px',
                  border: '1px solid rgba(13, 148, 136, 0.25)',
                  background: 'rgba(13, 148, 136, 0.1)',
                  color: '#0d9488',
                  fontSize: '0.78rem',
                  fontWeight: 800,
                  cursor: 'pointer',
                }}
              >
                <AppIcon name="plus" size={14} />
                <span>បន្ថែមកិច្ចការ</span>
              </button>
            </>
          )}
          <Link
            href="/dashboard/classes"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.2rem',
              padding: '0.42rem 0.65rem',
              borderRadius: '9px',
              border: '1px solid var(--border-color)',
              background: 'var(--main-bg)',
              color: 'var(--text-primary)',
              fontSize: '0.77rem',
              fontWeight: 700,
              textDecoration: 'none',
            }}
          >
            <span>ទំព័រថ្នាក់រៀន</span>
            <AppIcon name="chevron-right" size={13} />
          </Link>
        </div>
      </div>

      {/* Per-Class Cards Grid */}
      {classes.length === 0 ? (
        <div
          className="glass-panel"
          style={{
            padding: '2rem',
            borderRadius: '16px',
            textAlign: 'center',
            color: 'var(--text-secondary)',
            fontSize: '0.86rem',
          }}
        >
          មិនទាន់មានថ្នាក់រៀនត្រូវបានកំណត់ជូនគ្រូរូបនេះនៅឡើយទេ។
        </div>
      ) : (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns:
              classes.length === 1
                ? '1fr'
                : 'repeat(auto-fit, minmax(min(100%, 440px), 1fr))',
            gap: '1rem',
          }}
        >
          {classActivityList.map(({ ec, recordSlice, taskSlice }) => {
            const { cls, bookProgress } = ec;
            const iconObj = CLASS_ICONS.find((ic) => ic.id === cls.icon) || CLASS_ICONS[0];
            const colorHex =
              CLASS_COLORS.find((co) => co.id === cls.color)?.value || CLASS_COLORS[0].value;

            const showAllRecords = Boolean(expandedRecords[cls.id]);
            const visibleRecords = showAllRecords ? recordSlice.all : recordSlice.latest;

            const showAllTasks = Boolean(expandedTasks[cls.id]);
            const visibleTasks = showAllTasks ? taskSlice.all : taskSlice.latest;

            return (
              <div
                key={cls.id}
                className="glass-panel"
                style={{
                  padding: '1.1rem',
                  borderRadius: '16px',
                  borderTop: `3px solid ${colorHex}`,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '1rem',
                }}
              >
                {/* Class Header + Direct Add Buttons */}
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: '0.65rem',
                    paddingBottom: '0.75rem',
                    borderBottom: '1px solid var(--border-color)',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', minWidth: 0 }}>
                    <div
                      style={{
                        width: '38px',
                        height: '38px',
                        borderRadius: '10px',
                        background: `${colorHex}18`,
                        color: colorHex,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                      }}
                    >
                      {iconObj.icon}
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                        <h3
                          style={{
                            margin: 0,
                            fontSize: '0.98rem',
                            fontWeight: 800,
                            color: 'var(--text-primary)',
                          }}
                        >
                          {cls.className || cls.classCode || 'ថ្នាក់រៀន'}
                        </h3>
                        {cls.classCode && (
                          <span
                            style={{
                              fontSize: '0.69rem',
                              fontWeight: 700,
                              padding: '0.1rem 0.4rem',
                              borderRadius: '6px',
                              background: 'var(--main-bg)',
                              border: '1px solid var(--border-color)',
                              color: 'var(--text-secondary)',
                            }}
                          >
                            {cls.classCode}
                          </span>
                        )}
                      </div>
                      <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
                        {[cls.shift, cls.time].filter(Boolean).join(' • ') || 'ថ្នាក់រៀន'}
                        {bookProgress.hasBooks ? ` • សៀវភៅ ${bookProgress.percent}%` : ''}
                      </div>
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexShrink: 0 }}>
                    <button
                      type="button"
                      onClick={() => openAddRecordModal(cls.id)}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.26rem',
                        padding: '0.36rem 0.65rem',
                        borderRadius: '8px',
                        border: 'none',
                        background: '#2563eb',
                        color: '#ffffff',
                        fontSize: '0.75rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      <AppIcon name="plus" size={13} />
                      <span>កំណត់ត្រា</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openAddTaskModal(cls.id)}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.26rem',
                        padding: '0.36rem 0.65rem',
                        borderRadius: '8px',
                        border: 'none',
                        background: '#0d9488',
                        color: '#ffffff',
                        fontSize: '0.75rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      <AppIcon name="plus" size={13} />
                      <span>កិច្ចការ</span>
                    </button>
                  </div>
                </div>

                {/* List 1: Latest 3 Teaching Records */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '0.5rem',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.38rem' }}>
                      <AppIcon name="book-open" size={15} style={{ color: '#2563eb' }} />
                      <span style={{ fontSize: '0.84rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                        កំណត់ត្រាបង្រៀន (3 ចុងក្រោយ)
                      </span>
                    </div>
                    <span
                      style={{
                        fontSize: '0.71rem',
                        fontWeight: 700,
                        padding: '0.12rem 0.45rem',
                        borderRadius: '999px',
                        background: 'rgba(37, 99, 235, 0.1)',
                        color: '#2563eb',
                      }}
                    >
                      {recordSlice.totalCount} សរុប
                    </span>
                  </div>

                  {visibleRecords.length === 0 ? (
                    <div
                      style={{
                        padding: '0.85rem',
                        borderRadius: '10px',
                        border: '1px dashed var(--border-color)',
                        background: 'var(--main-bg)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '0.5rem',
                        flexWrap: 'wrap',
                      }}
                    >
                      <span style={{ fontSize: '0.79rem', color: 'var(--text-secondary)' }}>
                        មិនទាន់មានកំណត់ត្រាបង្រៀនសម្រាប់ថ្នាក់នេះទេ
                      </span>
                      <button
                        type="button"
                        onClick={() => openAddRecordModal(cls.id)}
                        style={{
                          padding: '0.28rem 0.6rem',
                          borderRadius: '7px',
                          border: '1px solid rgba(37, 99, 235, 0.3)',
                          background: 'rgba(37, 99, 235, 0.08)',
                          color: '#2563eb',
                          fontSize: '0.74rem',
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        + បន្ថែមឥឡូវនេះ
                      </button>
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                      {visibleRecords.map((rec) => (
                        <RecordItemRow
                          key={rec.id}
                          rec={rec}
                          onEdit={openEditRecordModal}
                          onDelete={handleDeleteRecord}
                        />
                      ))}
                      {recordSlice.totalCount > 3 && (
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedRecords((prev) => ({ ...prev, [cls.id]: !showAllRecords }))
                          }
                          style={{
                            alignSelf: 'flex-start',
                            background: 'transparent',
                            border: 'none',
                            padding: '0.15rem 0.25rem',
                            color: '#2563eb',
                            fontSize: '0.75rem',
                            fontWeight: 700,
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.25rem',
                          }}
                        >
                          <span>
                            {showAllRecords
                              ? 'បង្រួមមក 3 ចុងក្រោយ'
                              : `មើលទាំងអស់ (${recordSlice.totalCount})`}
                          </span>
                          <AppIcon
                            name={showAllRecords ? 'chevron-down' : 'chevron-right'}
                            size={13}
                          />
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {/* List 2: Latest 3 Class Tasks */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '0.5rem',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.38rem' }}>
                      <AppIcon name="pin" size={15} style={{ color: '#0d9488' }} />
                      <span style={{ fontSize: '0.84rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                        កិច្ចការក្នុងថ្នាក់ (3 ចុងក្រោយ)
                      </span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                      {taskSlice.pendingCount > 0 && (
                        <span
                          style={{
                            fontSize: '0.7rem',
                            fontWeight: 800,
                            padding: '0.12rem 0.45rem',
                            borderRadius: '999px',
                            background: 'rgba(245, 158, 11, 0.14)',
                            color: '#d97706',
                          }}
                        >
                          នៅសល់ {taskSlice.pendingCount}
                        </span>
                      )}
                      <span
                        style={{
                          fontSize: '0.71rem',
                          fontWeight: 700,
                          padding: '0.12rem 0.45rem',
                          borderRadius: '999px',
                          background: 'rgba(13, 148, 136, 0.1)',
                          color: '#0d9488',
                        }}
                      >
                        {taskSlice.totalCount} សរុប
                      </span>
                    </div>
                  </div>

                  {visibleTasks.length === 0 ? (
                    <div
                      style={{
                        padding: '0.85rem',
                        borderRadius: '10px',
                        border: '1px dashed var(--border-color)',
                        background: 'var(--main-bg)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '0.5rem',
                        flexWrap: 'wrap',
                      }}
                    >
                      <span style={{ fontSize: '0.79rem', color: 'var(--text-secondary)' }}>
                        មិនទាន់មានកិច្ចការសម្រាប់ថ្នាក់នេះទេ
                      </span>
                      <button
                        type="button"
                        onClick={() => openAddTaskModal(cls.id)}
                        style={{
                          padding: '0.28rem 0.6rem',
                          borderRadius: '7px',
                          border: '1px solid rgba(13, 148, 136, 0.3)',
                          background: 'rgba(13, 148, 136, 0.08)',
                          color: '#0d9488',
                          fontSize: '0.74rem',
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        + បន្ថែមឥឡូវនេះ
                      </button>
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                      {visibleTasks.map((task) => (
                        <TaskItemRow
                          key={task.id}
                          task={task}
                          isToggling={Boolean(togglingTaskIds[task.id])}
                          onToggleDone={handleToggleTaskDone}
                          onEdit={openEditTaskModal}
                          onDelete={handleDeleteTask}
                        />
                      ))}
                      {taskSlice.totalCount > 3 && (
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedTasks((prev) => ({ ...prev, [cls.id]: !showAllTasks }))
                          }
                          style={{
                            alignSelf: 'flex-start',
                            background: 'transparent',
                            border: 'none',
                            padding: '0.15rem 0.25rem',
                            color: '#0d9488',
                            fontSize: '0.75rem',
                            fontWeight: 700,
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.25rem',
                          }}
                        >
                          <span>
                            {showAllTasks
                              ? 'បង្រួមមក 3 ចុងក្រោយ'
                              : `មើលទាំងអស់ (${taskSlice.totalCount})`}
                          </span>
                          <AppIcon
                            name={showAllTasks ? 'chevron-down' : 'chevron-right'}
                            size={13}
                          />
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Teaching Record Add / Edit Modal (Portal) */}
      {isRecordModalOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div onClick={closeRecordModal} style={MODAL_BACKDROP_STYLE}>
            <div
              onClick={(e) => e.stopPropagation()}
              className="glass-panel animate-scale-in"
              style={MODAL_CARD_STYLE}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  borderBottom: '1px solid var(--border-color)',
                  paddingBottom: '0.85rem',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <AppIcon name="book-open" size={20} style={{ color: '#2563eb' }} />
                  <h2 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                    {recordEditId ? 'កែប្រែកំណត់ត្រាបង្រៀន' : 'បន្ថែមកំណត់ត្រាបង្រៀន'}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={closeRecordModal}
                  style={{
                    background: 'transparent',
                    border: 'none',
                    color: 'var(--text-secondary)',
                    cursor: 'pointer',
                    padding: '0.25rem',
                    display: 'flex',
                  }}
                >
                  <AppIcon name="x" size={20} />
                </button>
              </div>

              <form onSubmit={handleSaveRecord} style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
                {recordError && (
                  <div
                    style={{
                      padding: '0.6rem 0.8rem',
                      borderRadius: '9px',
                      background: 'rgba(239, 68, 68, 0.12)',
                      border: '1px solid rgba(239, 68, 68, 0.25)',
                      color: '#dc2626',
                      fontSize: '0.82rem',
                      fontWeight: 700,
                    }}
                  >
                    {recordError}
                  </div>
                )}

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                  <label style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                    ថ្នាក់រៀន
                  </label>
                  <CustomSelectDropdown
                    options={classDropdownOptions}
                    value={recordClassId}
                    onChange={handleRecordClassChange}
                    placeholder="-- ជ្រើសរើសថ្នាក់រៀន --"
                    searchable={classes.length > 6}
                    style={INPUT_STYLE}
                  />
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                  <label style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                    កាលបរិច្ឆេទ
                  </label>
                  <CustomDatePicker
                    selected={recordDateField}
                    onChange={(date) => setRecordDateField(date)}
                    required
                    style={INPUT_STYLE}
                  />
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                  <label style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                    សៀវភៅ / កម្រិតសិក្សា
                  </label>
                  {selectedRecordBooks.length > 0 ? (
                    <CustomSelectDropdown
                      value={recordBookField}
                      onChange={setRecordBookField}
                      emptyOptionLabel="-- ជ្រើសរើសសៀវភៅ --"
                      placeholder="-- ជ្រើសរើសសៀវភៅ --"
                      searchable={selectedRecordBooks.length > 6}
                      style={INPUT_STYLE}
                      options={selectedRecordBooks.map((b: any) => ({
                        value: String(b.id || ''),
                        label: `${b.name || b.title || 'សៀវភៅ'}${b.level ? ` (${b.level})` : ''} - ${b.totalPages || 0} ទំព័រ`,
                      }))}
                    />
                  ) : (
                    <div
                      style={{
                        padding: '0.62rem 0.78rem',
                        borderRadius: '9px',
                        border: '1px dashed var(--border-color)',
                        background: 'var(--bg-secondary)',
                        color: 'var(--text-secondary)',
                        fontSize: '0.8rem',
                      }}
                    >
                      ថ្នាក់នេះមិនទាន់បានកំណត់សៀវភៅសិក្សាទេ (អាចរក្សាទុកកំណត់ត្រាបានធម្មតា)
                    </div>
                  )}
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                    <label style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                      បង្រៀនដល់ទំព័រទី
                    </label>
                    <span style={{ fontSize: '0.73rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
                      {previousPageHint ? `មេរៀនមុន៖ ទំព័រ ${previousPageHint}` : ''}
                      {previousPageHint && selectedRecordBookObj?.totalPages ? ' • ' : ''}
                      {selectedRecordBookObj?.totalPages
                        ? `សរុប ${selectedRecordBookObj.totalPages} ទំព័រ`
                        : ''}
                    </span>
                  </div>
                  <input
                    type="number"
                    min={0}
                    value={recordPagesField}
                    onChange={(e) => setRecordPagesField(e.target.value ? Number(e.target.value) : '')}
                    placeholder="ឧ. 15"
                    style={INPUT_STYLE}
                  />
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                  <label style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                    ខ្លឹមសារបង្រៀន
                  </label>
                  <textarea
                    value={recordContentField}
                    onChange={(e) => setRecordContentField(e.target.value)}
                    rows={3}
                    placeholder="សរសេរពីចំណុចសំខាន់ៗដែលបានបង្រៀន..."
                    style={{ ...INPUT_STYLE, resize: 'vertical' }}
                  />
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                  <label style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                    ផ្សេងៗ
                  </label>
                  <input
                    type="text"
                    value={recordOtherField}
                    onChange={(e) => setRecordOtherField(e.target.value)}
                    placeholder="កំណត់សម្គាល់ផ្សេងៗ"
                    style={INPUT_STYLE}
                  />
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.65rem', marginTop: '0.4rem' }}>
                  <button
                    type="button"
                    onClick={closeRecordModal}
                    disabled={isSavingRecord}
                    style={{
                      padding: '0.65rem 1.15rem',
                      borderRadius: '9px',
                      border: '1px solid var(--border-color)',
                      background: 'var(--bg-secondary)',
                      color: 'var(--text-primary)',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    បោះបង់
                  </button>
                  <button
                    type="submit"
                    disabled={isSavingRecord}
                    style={{
                      padding: '0.65rem 1.25rem',
                      borderRadius: '9px',
                      border: 'none',
                      background: '#2563eb',
                      color: '#ffffff',
                      fontWeight: 700,
                      cursor: isSavingRecord ? 'wait' : 'pointer',
                      opacity: isSavingRecord ? 0.7 : 1,
                    }}
                  >
                    {isSavingRecord ? 'កំពុងរក្សាទុក...' : 'រក្សាទុក'}
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}

      {/* Class Task Add / Edit Modal (Portal) */}
      {isTaskModalOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div onClick={closeTaskModal} style={MODAL_BACKDROP_STYLE}>
            <div
              onClick={(e) => e.stopPropagation()}
              className="glass-panel animate-scale-in"
              style={MODAL_CARD_STYLE}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  borderBottom: '1px solid var(--border-color)',
                  paddingBottom: '0.85rem',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <AppIcon name="pin" size={20} style={{ color: '#0d9488' }} />
                  <h2 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                    {taskEditId ? 'កែប្រែកិច្ចការក្នុងថ្នាក់' : 'បន្ថែមកិច្ចការថ្មី'}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={closeTaskModal}
                  style={{
                    background: 'transparent',
                    border: 'none',
                    color: 'var(--text-secondary)',
                    cursor: 'pointer',
                    padding: '0.25rem',
                    display: 'flex',
                  }}
                >
                  <AppIcon name="x" size={20} />
                </button>
              </div>

              <form onSubmit={handleSaveTask} style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
                {taskError && (
                  <div
                    style={{
                      padding: '0.6rem 0.8rem',
                      borderRadius: '9px',
                      background: 'rgba(239, 68, 68, 0.12)',
                      border: '1px solid rgba(239, 68, 68, 0.25)',
                      color: '#dc2626',
                      fontSize: '0.82rem',
                      fontWeight: 700,
                    }}
                  >
                    {taskError}
                  </div>
                )}

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                  <label style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                    ថ្នាក់រៀន
                  </label>
                  <CustomSelectDropdown
                    options={classDropdownOptions}
                    value={taskClassId}
                    onChange={setTaskClassId}
                    placeholder="-- ជ្រើសរើសថ្នាក់រៀន --"
                    searchable={classes.length > 6}
                    style={INPUT_STYLE}
                  />
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                  <label style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                    ចំណងជើងកិច្ចការ
                  </label>
                  <input
                    type="text"
                    value={taskTitleField}
                    onChange={(e) => setTaskTitleField(e.target.value)}
                    required
                    placeholder="បំពេញចំណងជើង..."
                    style={INPUT_STYLE}
                  />
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                  <label style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                    ប្រភព / យោង (ជម្រើសបន្ថែម)
                  </label>
                  <div style={{ display: 'flex', gap: '1rem', marginBottom: '0.15rem', fontSize: '0.83rem' }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', cursor: 'pointer', color: 'var(--text-primary)' }}>
                      <input
                        type="radio"
                        checked={taskSourceTypeField === 'post'}
                        onChange={() => setTaskSourceTypeField('post')}
                      />
                      <span>លេខកូដ Post</span>
                    </label>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', cursor: 'pointer', color: 'var(--text-primary)' }}>
                      <input
                        type="radio"
                        checked={taskSourceTypeField === 'link'}
                        onChange={() => {
                          setTaskSourceTypeField('link');
                          setIsPostDropdownOpen(false);
                        }}
                      />
                      <span>តំណភ្ជាប់ (Link)</span>
                    </label>
                  </div>

                  {taskSourceTypeField === 'post' ? (
                    <div style={{ position: 'relative' }}>
                      <input
                        type="text"
                        value={taskSourceValueField}
                        onFocus={() => setIsPostDropdownOpen(true)}
                        onBlur={() => setTimeout(() => setIsPostDropdownOpen(false), 150)}
                        onChange={(e) => {
                          setTaskSourceValueField(e.target.value);
                          setIsPostDropdownOpen(true);
                        }}
                        placeholder="វាយលេខកូដ Post ឬចំណងជើង (ទទេបាន)..."
                        style={INPUT_STYLE}
                      />
                      {isPostDropdownOpen && filteredPosts.length > 0 && (
                        <div
                          style={{
                            position: 'absolute',
                            top: '100%',
                            left: 0,
                            right: 0,
                            marginTop: '4px',
                            maxHeight: '185px',
                            overflowY: 'auto',
                            zIndex: 15,
                            borderRadius: '10px',
                            background: 'var(--modal-bg, var(--bg-primary))',
                            border: '1px solid var(--border-color)',
                            boxShadow: '0 8px 20px rgba(0, 0, 0, 0.16)',
                          }}
                        >
                          {filteredPosts.map((p) => (
                            <button
                              key={p.id}
                              type="button"
                              onMouseDown={(e) => {
                                e.preventDefault();
                                setTaskSourceValueField(String(p.postCode || ''));
                                setIsPostDropdownOpen(false);
                              }}
                              style={{
                                width: '100%',
                                padding: '0.58rem 0.75rem',
                                border: 'none',
                                borderBottom: '1px solid var(--border-color)',
                                background: 'transparent',
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                gap: '0.5rem',
                                cursor: 'pointer',
                                textAlign: 'left',
                              }}
                            >
                              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                <strong style={{ color: 'var(--primary-color)' }}>{p.postCode}</strong>
                                <span style={{ marginLeft: '0.45rem', color: 'var(--text-primary)', fontSize: '0.82rem' }}>
                                  {p.title}
                                </span>
                              </span>
                              <span
                                style={{
                                  padding: '0.18rem 0.5rem',
                                  borderRadius: '5px',
                                  background: 'rgba(37, 99, 235, 0.12)',
                                  color: '#2563eb',
                                  fontSize: '0.73rem',
                                  fontWeight: 700,
                                  flexShrink: 0,
                                }}
                              >
                                បញ្ចូល
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  ) : (
                    <input
                      type="text"
                      value={taskSourceValueField}
                      onChange={(e) => setTaskSourceValueField(e.target.value)}
                      placeholder="https://example.com"
                      style={INPUT_STYLE}
                    />
                  )}
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                  <label style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                    ព័ត៌មានលម្អិត
                  </label>
                  <textarea
                    value={taskDetailField}
                    onChange={(e) => setTaskDetailField(e.target.value)}
                    rows={3}
                    placeholder="ពណ៌នាអំពីកិច្ចការ..."
                    style={{ ...INPUT_STYLE, resize: 'vertical' }}
                  />
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                  <label style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                    {taskDurationTypeField === 'days' ? 'រយៈពេលអនុវត្ត (ថ្ងៃ)' : 'កាលបរិច្ឆេទអនុវត្ត'}
                  </label>
                  {taskDurationTypeField === 'days' ? (
                    <input
                      type="text"
                      value={taskDurationValueField}
                      onChange={(e) => setTaskDurationValueField(e.target.value)}
                      required
                      style={INPUT_STYLE}
                    />
                  ) : (
                    <CustomDatePicker
                      selected={taskDurationValueField}
                      onChange={(date) => setTaskDurationValueField(date)}
                      required
                      style={INPUT_STYLE}
                    />
                  )}
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                  <label style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                    វឌ្ឍនភាព
                  </label>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem', flexWrap: 'wrap' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flex: 1, minWidth: '160px' }}>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={taskSuccessField ? 100 : taskProgressField}
                        onChange={(e) => setTaskProgressField(Number(e.target.value))}
                        disabled={taskSuccessField}
                        style={{ flex: 1 }}
                      />
                      <span style={{ width: '40px', fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                        {taskSuccessField ? 100 : taskProgressField}%
                      </span>
                    </div>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', cursor: 'pointer', fontSize: '0.83rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                      <input
                        type="checkbox"
                        checked={taskSuccessField}
                        onChange={(e) => setTaskSuccessField(e.target.checked)}
                      />
                      <span>ជោគជ័យពេញលេញ</span>
                    </label>
                  </div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.65rem', marginTop: '0.4rem' }}>
                  <button
                    type="button"
                    onClick={closeTaskModal}
                    disabled={isSavingTask}
                    style={{
                      padding: '0.65rem 1.15rem',
                      borderRadius: '9px',
                      border: '1px solid var(--border-color)',
                      background: 'var(--bg-secondary)',
                      color: 'var(--text-primary)',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    បោះបង់
                  </button>
                  <button
                    type="submit"
                    disabled={isSavingTask}
                    style={{
                      padding: '0.65rem 1.25rem',
                      borderRadius: '9px',
                      border: 'none',
                      background: '#0d9488',
                      color: '#ffffff',
                      fontWeight: 700,
                      cursor: isSavingTask ? 'wait' : 'pointer',
                      opacity: isSavingTask ? 0.7 : 1,
                    }}
                  >
                    {isSavingTask ? 'កំពុងរក្សាទុក...' : 'រក្សាទុក'}
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}
    </section>
  );
}

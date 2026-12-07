"use client";

import React, { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { postService, taskService } from '@/services/db';
import { formatDateToDMY } from '@/utils/dateFormatter';
import { useBackClose } from '@/utils/useBackClose';
import { useConfirm } from '@/components/ConfirmDialog';
import { AppIcon } from '@/components/AppIcons';
import CustomDatePicker from '@/components/CustomDatePicker';
import CustomSelectDropdown from '@/components/CustomSelectDropdown';
import {
  EnrichedClassTask,
  TodoChecklistItem,
  buildClassTaskPayload,
  buildToggleChecklistSubItemPatch,
  buildToggleTaskDonePatch,
  extractQuickTodoInput,
  formatTaskExternalHref,
  getLatestClassTasks,
  getLocalDateYMD,
} from '@/components/dashboard/teacherClassActivityHelpers';

export interface ClassTodoListPanelHandle {
  focusQuickInput: () => void;
  openAddModal: () => void;
}

interface ClassTodoListPanelProps {
  classId: string;
  classNameLabel?: string;
  tasks: any[];
  posts?: any[];
  teacherId: string;
  teacherName: string;
  teacherMatchIds: string[];
  isAdminAllTeachers?: boolean;
  compact?: boolean;
}

const MODAL_BACKDROP_STYLE: React.CSSProperties = {
  position: 'fixed',
  inset: 0,
  zIndex: 1050,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  padding: '1rem',
  background: 'rgba(15, 23, 42, 0.56)',
  backdropFilter: 'blur(4px)',
};

const MODAL_CARD_STYLE: React.CSSProperties = {
  width: '100%',
  maxWidth: '540px',
  padding: '1.35rem',
  borderRadius: '18px',
  background: 'var(--modal-bg, var(--bg-primary))',
  display: 'flex',
  flexDirection: 'column',
  gap: '1rem',
  maxHeight: '90vh',
  overflowY: 'auto',
};

const INPUT_STYLE: React.CSSProperties = {
  width: '100%',
  boxSizing: 'border-box',
  padding: '0.6rem 0.78rem',
  borderRadius: '10px',
  border: '1px solid var(--border-color)',
  background: 'var(--bg-secondary)',
  color: 'var(--text-primary)',
  fontSize: '0.88rem',
};

function formatCompletedStamp(isoStr?: string): string {
  const s = String(isoStr || '').trim();
  if (!s) return '';
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return '';
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

interface TodoTaskRowProps {
  task: EnrichedClassTask;
  isToggling: boolean;
  isAdminAllTeachers: boolean;
  onToggleDone: (task: EnrichedClassTask) => void;
  onToggleSubItem: (task: EnrichedClassTask, itemId: string) => void;
  onEdit: (task: EnrichedClassTask) => void;
  onDelete: (task: EnrichedClassTask) => void;
}

function TodoTaskRow({
  task,
  isToggling,
  isAdminAllTeachers,
  onToggleDone,
  onToggleSubItem,
  onEdit,
  onDelete,
}: TodoTaskRowProps) {
  const sourceHref = formatTaskExternalHref(task.sourceType, task.sourceValue);
  const formattedDue = task.durationValue
    ? task.durationType === 'date'
      ? formatDateToDMY(task.durationValue)
      : `${task.durationValue} ថ្ងៃ`
    : '';
  const completedStamp = task.isDone ? formatCompletedStamp(task.completedAt) : '';

  return (
    <div
      style={{
        padding: '0.68rem 0.82rem',
        borderRadius: '11px',
        background: task.isDone
          ? 'rgba(16, 185, 129, 0.06)'
          : 'var(--main-bg)',
        border: task.isDone
          ? '1px solid rgba(16, 185, 129, 0.32)'
          : '1px solid var(--border-color)',
        display: 'flex',
        flexDirection: 'column',
        gap: '0.42rem',
      }}
    >
      {/* Top row: Checkbox + Title + Action Buttons */}
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '0.5rem' }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.55rem', flex: 1, minWidth: 0 }}>
          <button
            type="button"
            disabled={isToggling}
            onClick={() => onToggleDone(task)}
            title={
              task.isDone
                ? 'ចុចដើម្បីដោះគ្រីស ត្រឡប់ទៅ To-Do វិញ'
                : 'ចុចគ្រីសរួចរាល់ — នឹងរក្សាទុកចូលកន្លែងធ្វើរួច'
            }
            aria-label={task.isDone ? 'Uncheck to-do' : 'Check to-do complete'}
            style={{
              marginTop: '0.1rem',
              width: '21px',
              height: '21px',
              borderRadius: '6px',
              border: task.isDone ? '1.5px solid #10b981' : '1.5px solid var(--text-secondary)',
              background: task.isDone ? '#10b981' : 'transparent',
              color: '#ffffff',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: isToggling ? 'wait' : 'pointer',
              flexShrink: 0,
              opacity: isToggling ? 0.6 : 1,
              transition: 'all 0.15s ease',
            }}
          >
            {task.isDone ? <AppIcon name="check" size={13} strokeWidth={2.8} /> : null}
          </button>

          <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '0.28rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.42rem', flexWrap: 'wrap' }}>
              <span
                style={{
                  fontSize: '0.86rem',
                  fontWeight: 700,
                  color: task.isDone ? 'var(--text-secondary)' : 'var(--text-primary)',
                  textDecoration: task.isDone ? 'line-through' : 'none',
                  lineHeight: 1.4,
                  wordBreak: 'break-word',
                }}
              >
                {task.title || task.sourceValue || 'កិច្ចការគ្មានចំណងជើង'}
              </span>

              {task.checklistItems.length > 0 && (
                <span
                  style={{
                    fontSize: '0.68rem',
                    fontWeight: 800,
                    padding: '0.08rem 0.42rem',
                    borderRadius: '999px',
                    background: task.isDone ? 'rgba(16, 185, 129, 0.16)' : 'rgba(59, 130, 246, 0.14)',
                    color: task.isDone ? '#10b981' : '#3b82f6',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {task.checklistItems.filter((i) => i.done).length}/{task.checklistItems.length}
                </span>
              )}
            </div>

            {/* Meta Chips: Clickable Saved Link / Post + Teacher + Date */}
            {(sourceHref || formattedDue || (isAdminAllTeachers && task.teacherName) || completedStamp) && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap', fontSize: '0.72rem' }}>
                {sourceHref && (
                  <a
                    href={sourceHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.25rem',
                      padding: '0.14rem 0.5rem',
                      borderRadius: '6px',
                      background: task.isDone ? 'rgba(16, 185, 129, 0.14)' : 'rgba(13, 148, 136, 0.12)',
                      color: task.isDone ? '#10b981' : '#0d9488',
                      fontWeight: 700,
                      textDecoration: 'none',
                      maxWidth: '240px',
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

                {isAdminAllTeachers && task.teacherName && (
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.22rem',
                      padding: '0.12rem 0.45rem',
                      borderRadius: '6px',
                      background: 'rgba(99, 102, 241, 0.12)',
                      color: '#6366f1',
                      fontWeight: 700,
                    }}
                  >
                    <AppIcon name="users" size={11} />
                    <span>{task.teacherName}</span>
                  </span>
                )}

                {formattedDue && (
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.22rem',
                      padding: '0.12rem 0.42rem',
                      borderRadius: '6px',
                      background: 'var(--bg-secondary)',
                      color: 'var(--text-secondary)',
                      fontWeight: 600,
                    }}
                  >
                    <AppIcon name="clock" size={11} />
                    <span>{formattedDue}</span>
                  </span>
                )}

                {completedStamp && (
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.22rem',
                      padding: '0.12rem 0.44rem',
                      borderRadius: '6px',
                      background: 'rgba(16, 185, 129, 0.14)',
                      color: '#10b981',
                      fontWeight: 700,
                    }}
                  >
                    <AppIcon name="check-circle" size={11} />
                    <span>ធ្វើរួច៖ {completedStamp}</span>
                  </span>
                )}
              </div>
            )}
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', flexShrink: 0 }}>
          <button
            type="button"
            onClick={() => onEdit(task)}
            title="កែប្រែ To-Do"
            style={{
              width: '27px',
              height: '27px',
              borderRadius: '7px',
              border: '1px solid rgba(59, 130, 246, 0.25)',
              background: 'rgba(59, 130, 246, 0.08)',
              color: '#3b82f6',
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
            title="លុប To-Do"
            style={{
              width: '27px',
              height: '27px',
              borderRadius: '7px',
              border: '1px solid rgba(239, 68, 68, 0.24)',
              background: 'rgba(239, 68, 68, 0.08)',
              color: '#ef4444',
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

      {/* Sub-Checklist To-Do Items */}
      {task.checklistItems.length > 0 && (
        <div
          style={{
            paddingLeft: '1.85rem',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.32rem',
            marginTop: '0.12rem',
          }}
        >
          {task.checklistItems.map((sub) => {
            const subHref = sub.link ? formatTaskExternalHref('link', sub.link) : '';
            return (
              <div key={sub.id} style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  disabled={isToggling}
                  onClick={() => onToggleSubItem(task, sub.id)}
                  style={{
                    width: '17px',
                    height: '17px',
                    borderRadius: '5px',
                    border: sub.done ? '1.5px solid #10b981' : '1.5px solid var(--text-muted)',
                    background: sub.done ? '#10b981' : 'transparent',
                    color: '#ffffff',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: isToggling ? 'wait' : 'pointer',
                    flexShrink: 0,
                  }}
                >
                  {sub.done ? <AppIcon name="check" size={11} strokeWidth={2.8} /> : null}
                </button>
                <span
                  style={{
                    fontSize: '0.79rem',
                    color: sub.done ? 'var(--text-muted)' : 'var(--text-primary)',
                    textDecoration: sub.done ? 'line-through' : 'none',
                    fontWeight: 600,
                    wordBreak: 'break-word',
                  }}
                >
                  {sub.text}
                </span>
                {subHref && (
                  <a
                    href={subHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.2rem',
                      fontSize: '0.7rem',
                      fontWeight: 700,
                      color: '#0d9488',
                      textDecoration: 'none',
                      padding: '0.06rem 0.36rem',
                      borderRadius: '5px',
                      background: 'rgba(13, 148, 136, 0.1)',
                    }}
                  >
                    <AppIcon name="external-link" size={10} />
                    <span>Link</span>
                  </a>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Optional Detail Note */}
      {task.detail && (
        <div
          style={{
            paddingLeft: '1.85rem',
            fontSize: '0.78rem',
            lineHeight: 1.45,
            color: 'var(--text-secondary)',
            whiteSpace: 'pre-wrap',
            wordBreak: 'break-word',
          }}
        >
          {task.detail}
        </div>
      )}
    </div>
  );
}

const ClassTodoListPanel = forwardRef<ClassTodoListPanelHandle, ClassTodoListPanelProps>(
  function ClassTodoListPanel(
    {
      classId,
      classNameLabel,
      tasks,
      posts: externalPosts,
      teacherId,
      teacherName,
      teacherMatchIds,
      isAdminAllTeachers = false,
      compact = false,
    },
    ref
  ) {
    const confirmDialog = useConfirm();
    const quickInputRef = useRef<HTMLInputElement | null>(null);

    // Quick inline To-Do input state
    const [quickText, setQuickText] = useState('');
    const [showQuickSource, setShowQuickSource] = useState(false);
    const [quickSourceType, setQuickSourceType] = useState<'post' | 'link'>('link');
    const [quickSourceValue, setQuickSourceValue] = useState('');
    const [isQuickSaving, setIsQuickSaving] = useState(false);

    // Done archive & expand states
    const [doneExpanded, setDoneExpanded] = useState(!compact);
    const [showAllPending, setShowAllPending] = useState(!compact);
    const [showAllDone, setShowAllDone] = useState(!compact);
    const [adminTeacherFilter, setAdminTeacherFilter] = useState<string>('all');
    const [togglingIds, setTogglingIds] = useState<Record<string, boolean>>({});
    const [savedDoneNotice, setSavedDoneNotice] = useState('');

    // Full Add/Edit Modal state
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editTaskId, setEditTaskId] = useState<string | null>(null);
    const [modalTitle, setModalTitle] = useState('');
    const [modalSourceType, setModalSourceType] = useState<'post' | 'link'>('post');
    const [modalSourceValue, setModalSourceValue] = useState('');
    const [modalDetail, setModalDetail] = useState('');
    const [modalDate, setModalDate] = useState('');
    const [modalChecklist, setModalChecklist] = useState<TodoChecklistItem[]>([]);
    const [newSubText, setNewSubText] = useState('');
    const [newSubLink, setNewSubLink] = useState('');
    const [modalSuccess, setModalSuccess] = useState(false);
    const [modalError, setModalError] = useState('');
    const [isSavingModal, setIsSavingModal] = useState(false);
    const [isPostDropdownOpen, setIsPostDropdownOpen] = useState(false);

    // Lazy load posts only if externalPosts isn't provided
    const [internalPosts, setInternalPosts] = useState<any[]>([]);
    const [postsLoaded, setPostsLoaded] = useState(false);
    const availablePosts = externalPosts !== undefined ? externalPosts : internalPosts;

    useEffect(() => {
      if (externalPosts !== undefined || postsLoaded) return;
      if (!isModalOpen && !(showQuickSource && quickSourceType === 'post')) return;
      let active = true;
      postService
        .getAll()
        .then((rows) => {
          if (!active) return;
          setInternalPosts(Array.isArray(rows) ? rows : []);
          setPostsLoaded(true);
        })
        .catch(() => {
          if (active) setPostsLoaded(true);
        });
      return () => {
        active = false;
      };
    }, [externalPosts, postsLoaded, isModalOpen, showQuickSource, quickSourceType]);

    const closeModal = useCallback(() => {
      setIsModalOpen(false);
      setIsPostDropdownOpen(false);
      setModalError('');
    }, []);

    useBackClose(isModalOpen, closeModal, `class-todo-modal-${classId}`);

    const openAddModal = useCallback(() => {
      setEditTaskId(null);
      setModalTitle('');
      setModalSourceType('post');
      setModalSourceValue('');
      setModalDetail('');
      setModalDate(getLocalDateYMD());
      setModalChecklist([]);
      setNewSubText('');
      setNewSubLink('');
      setModalSuccess(false);
      setModalError('');
      setIsPostDropdownOpen(false);
      setIsModalOpen(true);
    }, []);

    useImperativeHandle(
      ref,
      () => ({
        focusQuickInput: () => {
          quickInputRef.current?.focus();
        },
        openAddModal,
      }),
      [openAddModal]
    );

    const openEditModal = useCallback((task: EnrichedClassTask) => {
      setEditTaskId(task.id);
      setModalTitle(task.title || '');
      setModalSourceType(task.sourceType);
      setModalSourceValue(task.sourceValue || '');
      setModalDetail(task.detail || '');
      setModalDate(task.durationValue || getLocalDateYMD());
      setModalChecklist(task.checklistItems.map((c) => ({ ...c })));
      setNewSubText('');
      setNewSubLink('');
      setModalSuccess(task.isDone);
      setModalError('');
      setIsPostDropdownOpen(false);
      setIsModalOpen(true);
    }, []);

    const taskSlice = useMemo(
      () =>
        getLatestClassTasks(classId, tasks, 3, {
          teacherIds: teacherMatchIds,
          teacherName,
          showAllTeachers: isAdminAllTeachers,
        }),
      [classId, tasks, teacherMatchIds, teacherName, isAdminAllTeachers]
    );

    const teacherFilterOptions = useMemo(() => {
      if (!isAdminAllTeachers) return [];
      const map = new Map<string, string>();
      taskSlice.all.forEach((t) => {
        const key = t.teacherId || t.teacherName;
        if (key && !map.has(key)) {
          map.set(key, t.teacherName || t.teacherId);
        }
      });
      return Array.from(map.entries()).map(([id, label]) => ({ id, label }));
    }, [isAdminAllTeachers, taskSlice.all]);

    const scopedPending = useMemo(() => {
      if (!isAdminAllTeachers || adminTeacherFilter === 'all') return taskSlice.pending;
      return taskSlice.pending.filter(
        (t) => (t.teacherId || t.teacherName) === adminTeacherFilter
      );
    }, [taskSlice.pending, isAdminAllTeachers, adminTeacherFilter]);

    const scopedDone = useMemo(() => {
      if (!isAdminAllTeachers || adminTeacherFilter === 'all') return taskSlice.done;
      return taskSlice.done.filter(
        (t) => (t.teacherId || t.teacherName) === adminTeacherFilter
      );
    }, [taskSlice.done, isAdminAllTeachers, adminTeacherFilter]);

    const visiblePending = compact && !showAllPending ? scopedPending.slice(0, 3) : scopedPending;
    const visibleDone = compact && !showAllDone ? scopedDone.slice(0, 3) : scopedDone;

    useEffect(() => {
      if (!savedDoneNotice) return;
      const t = setTimeout(() => setSavedDoneNotice(''), 3200);
      return () => clearTimeout(t);
    }, [savedDoneNotice]);

    const handleQuickAddSubmit = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!quickText.trim() && !quickSourceValue.trim()) return;
      if (isQuickSaving) return;

      const parsed = extractQuickTodoInput(
        quickText,
        showQuickSource ? quickSourceType : undefined,
        showQuickSource ? quickSourceValue : undefined
      );

      setIsQuickSaving(true);
      try {
        const payload = buildClassTaskPayload({
          classId,
          teacherId,
          teacherName,
          title: parsed.title,
          sourceType: parsed.sourceType,
          sourceValue: parsed.sourceValue,
          detail: '',
          durationType: 'date',
          durationValue: getLocalDateYMD(),
          progress: 0,
          success: false,
        });
        await taskService.add(payload);
        setQuickText('');
        setQuickSourceValue('');
      } catch (err) {
        console.error('Error adding quick to-do item:', err);
      } finally {
        setIsQuickSaving(false);
      }
    };

    const handleToggleDone = async (task: EnrichedClassTask) => {
      if (!task.id || togglingIds[task.id]) return;
      setTogglingIds((prev) => ({ ...prev, [task.id]: true }));
      const becomingDone = !task.isDone;
      try {
        const patch = buildToggleTaskDonePatch(task, teacherName);
        await taskService.update(task.id, patch);
        if (becomingDone) {
          setDoneExpanded(true);
          setSavedDoneNotice('បានរក្សាទុកក្នុងកន្លែងធ្វើរួច!');
        }
      } catch (err) {
        console.error('Error toggling to-do status:', err);
      } finally {
        setTogglingIds((prev) => ({ ...prev, [task.id]: false }));
      }
    };

    const handleToggleSubItem = async (task: EnrichedClassTask, itemId: string) => {
      if (!task.id || togglingIds[task.id]) return;
      setTogglingIds((prev) => ({ ...prev, [task.id]: true }));
      try {
        const patch = buildToggleChecklistSubItemPatch(task, itemId, teacherName);
        await taskService.update(task.id, patch);
        if (patch.success) {
          setDoneExpanded(true);
          setSavedDoneNotice('បានរក្សាទុកក្នុងកន្លែងធ្វើរួច!');
        }
      } catch (err) {
        console.error('Error toggling sub-checklist item:', err);
      } finally {
        setTogglingIds((prev) => ({ ...prev, [task.id]: false }));
      }
    };

    const handleDeleteTask = async (task: EnrichedClassTask) => {
      const ok = await confirmDialog({
        title: 'លុបកិច្ចការ To-Do',
        message: 'តើអ្នកចង់លុបកិច្ចការនេះចេញមែនទេ?',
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

    const handleAddModalSubItem = () => {
      const cleanText = newSubText.trim();
      const cleanLink = newSubLink.trim();
      if (!cleanText && !cleanLink) return;
      const newItem: TodoChecklistItem = {
        id: `sub_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        text: cleanText || cleanLink,
        done: false,
      };
      if (cleanLink) newItem.link = cleanLink;
      setModalChecklist((prev) => [...prev, newItem]);
      setNewSubText('');
      setNewSubLink('');
    };

    const handleSaveModal = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!modalTitle.trim() && modalChecklist.length === 0) {
        setModalError('សូមបញ្ចូលចំណងជើង ឬបន្ថែមយ៉ាងហោចណាស់ ១ បន្ទាត់ក្នុង To-Do List!');
        return;
      }
      setModalError('');
      setIsSavingModal(true);
      try {
        const editingExisting = editTaskId
          ? taskSlice.all.find((t) => t.id === editTaskId)
          : undefined;
        const payload = buildClassTaskPayload({
          classId,
          teacherId: editingExisting?.teacherId || teacherId,
          teacherName: editingExisting?.teacherName || teacherName,
          title: modalTitle.trim() || modalChecklist[0]?.text || 'To-Do List',
          sourceType: modalSourceType,
          sourceValue: modalSourceValue,
          detail: modalDetail,
          durationType: 'date',
          durationValue: modalDate || getLocalDateYMD(),
          progress: modalSuccess ? 100 : 0,
          success: modalSuccess,
          checklistItems: modalChecklist,
          completedAt: modalSuccess ? editingExisting?.completedAt || new Date().toISOString() : '',
          completedByName: modalSuccess ? teacherName : '',
          isEdit: Boolean(editTaskId),
        });
        if (editTaskId) {
          await taskService.update(editTaskId, payload);
        } else {
          await taskService.add(payload);
        }
        closeModal();
      } catch (err) {
        console.error('Error saving To-Do item:', err);
        setModalError('មិនអាចរក្សាទុកកិច្ចការបានទេ — សូមព្យាយាមម្តងទៀត!');
      } finally {
        setIsSavingModal(false);
      }
    };

    const filteredPosts = useMemo(() => {
      const q = (isModalOpen ? modalSourceValue : quickSourceValue).trim().toLowerCase();
      return availablePosts
        .filter(
          (p) =>
            !q ||
            String(p?.postCode || '').toLowerCase().includes(q) ||
            String(p?.title || '').toLowerCase().includes(q)
        )
        .slice(0, 14);
    }, [availablePosts, isModalOpen, modalSourceValue, quickSourceValue]);

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
        {/* Panel Title & Teacher Filter Chips (Admin full view) */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '0.5rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.42rem', flexWrap: 'wrap' }}>
            <AppIcon name="clipboard-check" size={16} style={{ color: '#0d9488' }} />
            <span style={{ fontSize: compact ? '0.84rem' : '1rem', fontWeight: 800, color: 'var(--text-primary)' }}>
              បញ្ជី To-Do List {isAdminAllTeachers ? '' : `(${teacherName || 'គ្រូបង្រៀន'})`}
            </span>
            <span
              style={{
                fontSize: '0.7rem',
                fontWeight: 800,
                padding: '0.12rem 0.45rem',
                borderRadius: '999px',
                background: 'rgba(245, 158, 11, 0.14)',
                color: '#f59e0b',
              }}
            >
              ត្រូវធ្វើ {scopedPending.length}
            </span>
            <span
              style={{
                fontSize: '0.7rem',
                fontWeight: 800,
                padding: '0.12rem 0.45rem',
                borderRadius: '999px',
                background: 'rgba(16, 185, 129, 0.14)',
                color: '#10b981',
              }}
            >
              ធ្វើរួច {scopedDone.length}
            </span>
          </div>

          <button
            type="button"
            onClick={openAddModal}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.26rem',
              padding: '0.32rem 0.68rem',
              borderRadius: '8px',
              border: '1px solid rgba(13, 148, 136, 0.35)',
              background: 'rgba(13, 148, 136, 0.12)',
              color: '#0d9488',
              fontSize: '0.75rem',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            <AppIcon name="plus" size={13} />
            <span>បន្ថែមលម្អិត</span>
          </button>
        </div>

        {/* Teacher filter pills when Admin inspects multi-teacher class */}
        {isAdminAllTeachers && teacherFilterOptions.length > 1 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
            <button
              type="button"
              onClick={() => setAdminTeacherFilter('all')}
              style={{
                padding: '0.22rem 0.6rem',
                borderRadius: '999px',
                border: '1px solid var(--border-color)',
                background: adminTeacherFilter === 'all' ? 'var(--accent-primary)' : 'var(--bg-secondary)',
                color: adminTeacherFilter === 'all' ? '#ffffff' : 'var(--text-primary)',
                fontSize: '0.74rem',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              គ្រប់គ្រូ ({taskSlice.all.length})
            </button>
            {teacherFilterOptions.map((tf) => {
              const active = adminTeacherFilter === tf.id;
              return (
                <button
                  key={tf.id}
                  type="button"
                  onClick={() => setAdminTeacherFilter(tf.id)}
                  style={{
                    padding: '0.22rem 0.6rem',
                    borderRadius: '999px',
                    border: '1px solid var(--border-color)',
                    background: active ? 'var(--accent-primary)' : 'var(--bg-secondary)',
                    color: active ? '#ffffff' : 'var(--text-primary)',
                    fontSize: '0.74rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  {tf.label}
                </button>
              );
            })}
          </div>
        )}

        {/* Quick Inline Checkbox To-Do Adder */}
        <form
          onSubmit={handleQuickAddSubmit}
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '0.45rem',
            padding: '0.55rem 0.65rem',
            borderRadius: '11px',
            background: 'var(--bg-secondary)',
            border: '1px solid var(--border-color)',
          }}
        >
          <div style={{ display: 'flex', gap: '0.42rem', alignItems: 'center', flexWrap: 'wrap' }}>
            <input
              ref={quickInputRef}
              type="text"
              value={quickText}
              onChange={(e) => setQuickText(e.target.value)}
              placeholder="សរសេរ To-Do ឬ បិទភ្ជាប់ Link នៅទីនេះ..."
              style={{
                flex: '1 1 180px',
                padding: '0.48rem 0.7rem',
                borderRadius: '8px',
                border: '1px solid var(--border-color)',
                background: 'var(--main-bg)',
                fontSize: '0.84rem',
              }}
            />
            <button
              type="button"
              onClick={() => setShowQuickSource((prev) => !prev)}
              title="ភ្ជាប់ Link ឬ Post Code"
              style={{
                padding: '0.46rem 0.65rem',
                borderRadius: '8px',
                border: showQuickSource ? '1px solid #0d9488' : '1px solid var(--border-color)',
                background: showQuickSource ? 'rgba(13, 148, 136, 0.14)' : 'var(--main-bg)',
                color: showQuickSource ? '#0d9488' : 'var(--text-secondary)',
                fontSize: '0.76rem',
                fontWeight: 700,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.28rem',
              }}
            >
              <AppIcon name="external-link" size={13} />
              <span>Link/Post</span>
            </button>
            <button
              type="submit"
              disabled={isQuickSaving || (!quickText.trim() && !quickSourceValue.trim())}
              style={{
                padding: '0.48rem 0.85rem',
                borderRadius: '8px',
                border: 'none',
                background: '#0d9488',
                color: '#ffffff',
                fontSize: '0.78rem',
                fontWeight: 800,
                cursor: isQuickSaving ? 'wait' : 'pointer',
                opacity: !quickText.trim() && !quickSourceValue.trim() ? 0.55 : 1,
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.25rem',
              }}
            >
              <AppIcon name="plus" size={13} />
              <span>បន្ថែម</span>
            </button>
          </div>

          {showQuickSource && (
            <div style={{ display: 'flex', gap: '0.45rem', alignItems: 'center', flexWrap: 'wrap' }}>
              <CustomSelectDropdown
                value={quickSourceType}
                onChange={(v) => setQuickSourceType(v === 'post' ? 'post' : 'link')}
                options={[
                  { value: 'link', label: 'តំណភ្ជាប់ Link' },
                  { value: 'post', label: 'លេខកូដ Post' },
                ]}
                style={{ width: '150px', padding: '0.38rem 0.6rem', fontSize: '0.78rem' }}
              />
              <input
                type="text"
                value={quickSourceValue}
                onChange={(e) => setQuickSourceValue(e.target.value)}
                placeholder={
                  quickSourceType === 'link'
                    ? 'https://...'
                    : 'វាយលេខកូដ Post...'
                }
                style={{
                  flex: 1,
                  minWidth: '160px',
                  padding: '0.42rem 0.65rem',
                  borderRadius: '8px',
                  border: '1px solid var(--border-color)',
                  background: 'var(--main-bg)',
                  fontSize: '0.82rem',
                }}
              />
            </div>
          )}
        </form>

        {/* Active Unchecked To-Do List */}
        {visiblePending.length === 0 ? (
          <div
            style={{
              padding: '0.85rem',
              borderRadius: '10px',
              border: '1px dashed var(--border-color)',
              background: 'var(--main-bg)',
              color: 'var(--text-secondary)',
              fontSize: '0.8rem',
              textAlign: 'center',
            }}
          >
            {scopedDone.length > 0
              ? '🎉 កិច្ចការ To-Do ទាំងអស់ត្រូវបានធីករួចរាល់ហើយ!'
              : 'មិនទាន់មានកិច្ចការ To-Do នៅឡើយទេ — សូមវាយបន្ថែមខាងលើ'}
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
            {visiblePending.map((task) => (
              <TodoTaskRow
                key={task.id}
                task={task}
                isToggling={Boolean(togglingIds[task.id])}
                isAdminAllTeachers={isAdminAllTeachers}
                onToggleDone={handleToggleDone}
                onToggleSubItem={handleToggleSubItem}
                onEdit={openEditModal}
                onDelete={handleDeleteTask}
              />
            ))}

            {compact && scopedPending.length > 3 && (
              <button
                type="button"
                onClick={() => setShowAllPending((p) => !p)}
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
                  {showAllPending ? 'បង្រួមមក 3' : `មើលទាំងអស់ (${scopedPending.length})`}
                </span>
                <AppIcon name={showAllPending ? 'chevron-down' : 'chevron-right'} size={13} />
              </button>
            )}
          </div>
        )}

        {/* Saved Completed Archive Section ("កន្លែងធ្វើរួច") */}
        <div
          style={{
            borderRadius: '12px',
            border: '1px solid rgba(16, 185, 129, 0.28)',
            background: 'rgba(16, 185, 129, 0.05)',
            overflow: 'hidden',
          }}
        >
          <button
            type="button"
            onClick={() => setDoneExpanded((prev) => !prev)}
            style={{
              width: '100%',
              padding: '0.58rem 0.8rem',
              border: 'none',
              background: 'transparent',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '0.5rem',
              cursor: 'pointer',
              textAlign: 'left',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.42rem', flexWrap: 'wrap' }}>
              <AppIcon name="check-circle" size={15} style={{ color: '#10b981' }} />
              <span style={{ fontSize: '0.82rem', fontWeight: 800, color: '#10b981' }}>
                កន្លែងធ្វើរួច ({scopedDone.length})
              </span>
              {savedDoneNotice && (
                <span
                  style={{
                    fontSize: '0.71rem',
                    fontWeight: 800,
                    padding: '0.1rem 0.45rem',
                    borderRadius: '999px',
                    background: '#10b981',
                    color: '#ffffff',
                  }}
                >
                  ✓ {savedDoneNotice}
                </span>
              )}
            </div>
            <AppIcon
              name={doneExpanded ? 'chevron-down' : 'chevron-right'}
              size={14}
              style={{ color: '#10b981' }}
            />
          </button>

          {doneExpanded && (
            <div
              style={{
                padding: '0 0.72rem 0.72rem',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.45rem',
              }}
            >
              {scopedDone.length === 0 ? (
                <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', padding: '0.35rem 0.25rem' }}>
                  ពេលចុចគ្រីសកិច្ចការ ឬ Link រួច វានឹងលោតមករក្សាទុកនៅកន្លែងធ្វើរួចនេះ។
                </div>
              ) : (
                <>
                  {visibleDone.map((task) => (
                    <TodoTaskRow
                      key={task.id}
                      task={task}
                      isToggling={Boolean(togglingIds[task.id])}
                      isAdminAllTeachers={isAdminAllTeachers}
                      onToggleDone={handleToggleDone}
                      onToggleSubItem={handleToggleSubItem}
                      onEdit={openEditModal}
                      onDelete={handleDeleteTask}
                    />
                  ))}
                  {compact && scopedDone.length > 3 && (
                    <button
                      type="button"
                      onClick={() => setShowAllDone((p) => !p)}
                      style={{
                        alignSelf: 'flex-start',
                        background: 'transparent',
                        border: 'none',
                        padding: '0.15rem 0.25rem',
                        color: '#10b981',
                        fontSize: '0.74rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      {showAllDone
                        ? 'បង្រួមកន្លែងធ្វើរួច'
                        : `មើលកន្លែងធ្វើរួចទាំងអស់ (${scopedDone.length})`}
                    </button>
                  )}
                </>
              )}
            </div>
          )}
        </div>

        {/* Detailed Add / Edit To-Do Modal (Portal) */}
        {isModalOpen &&
          typeof document !== 'undefined' &&
          createPortal(
            <div onClick={closeModal} style={MODAL_BACKDROP_STYLE}>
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
                    paddingBottom: '0.8rem',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <AppIcon name="clipboard-check" size={20} style={{ color: '#0d9488' }} />
                    <div>
                      <h2 style={{ margin: 0, fontSize: '1.12rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                        {editTaskId ? 'កែប្រែ To-Do' : 'បន្ថែម To-Do លម្អិត'}
                      </h2>
                      {classNameLabel && (
                        <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
                          ថ្នាក់៖ {classNameLabel} • គ្រូ៖ {teacherName}
                        </div>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={closeModal}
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

                <form onSubmit={handleSaveModal} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                  {modalError && (
                    <div
                      style={{
                        padding: '0.6rem 0.8rem',
                        borderRadius: '9px',
                        background: 'rgba(239, 68, 68, 0.12)',
                        border: '1px solid rgba(239, 68, 68, 0.25)',
                        color: '#ef4444',
                        fontSize: '0.82rem',
                        fontWeight: 700,
                      }}
                    >
                      {modalError}
                    </div>
                  )}

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.32rem' }}>
                    <label style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                      ចំណងជើង / កិច្ចការត្រូវធ្វើ
                    </label>
                    <input
                      type="text"
                      value={modalTitle}
                      onChange={(e) => setModalTitle(e.target.value)}
                      placeholder="បំពេញចំណងជើង To-Do..."
                      style={INPUT_STYLE}
                    />
                  </div>

                  {/* Link / Post Attachment */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                    <label style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                      ប្រភព / Link ភ្ជាប់ (នឹងរក្សាទុកក្នុងកន្លែងធ្វើរួចពេលគ្រីស)
                    </label>
                    <div style={{ display: 'flex', gap: '1rem', fontSize: '0.82rem' }}>
                      <label style={{ display: 'flex', alignItems: 'center', gap: '0.38rem', cursor: 'pointer', color: 'var(--text-primary)' }}>
                        <input
                          type="radio"
                          checked={modalSourceType === 'post'}
                          onChange={() => setModalSourceType('post')}
                        />
                        <span>លេខកូដ Post</span>
                      </label>
                      <label style={{ display: 'flex', alignItems: 'center', gap: '0.38rem', cursor: 'pointer', color: 'var(--text-primary)' }}>
                        <input
                          type="radio"
                          checked={modalSourceType === 'link'}
                          onChange={() => {
                            setModalSourceType('link');
                            setIsPostDropdownOpen(false);
                          }}
                        />
                        <span>តំណភ្ជាប់ Link</span>
                      </label>
                    </div>

                    {modalSourceType === 'post' ? (
                      <div style={{ position: 'relative' }}>
                        <input
                          type="text"
                          value={modalSourceValue}
                          onFocus={() => setIsPostDropdownOpen(true)}
                          onBlur={() => setTimeout(() => setIsPostDropdownOpen(false), 150)}
                          onChange={(e) => {
                            setModalSourceValue(e.target.value);
                            setIsPostDropdownOpen(true);
                          }}
                          placeholder="វាយលេខកូដ Post ឬចំណងជើង..."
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
                              maxHeight: '175px',
                              overflowY: 'auto',
                              zIndex: 15,
                              borderRadius: '10px',
                              background: 'var(--modal-bg, var(--bg-primary))',
                              border: '1px solid var(--border-color)',
                              boxShadow: '0 8px 20px rgba(0, 0, 0, 0.18)',
                            }}
                          >
                            {filteredPosts.map((p) => (
                              <button
                                key={p.id}
                                type="button"
                                onMouseDown={(e) => {
                                  e.preventDefault();
                                  setModalSourceValue(String(p.postCode || ''));
                                  setIsPostDropdownOpen(false);
                                }}
                                style={{
                                  width: '100%',
                                  padding: '0.52rem 0.72rem',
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
                                  <strong style={{ color: 'var(--accent-primary)' }}>{p.postCode}</strong>
                                  <span style={{ marginLeft: '0.45rem', color: 'var(--text-primary)', fontSize: '0.82rem' }}>
                                    {p.title}
                                  </span>
                                </span>
                                <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#3b82f6', flexShrink: 0 }}>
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
                        value={modalSourceValue}
                        onChange={(e) => setModalSourceValue(e.target.value)}
                        placeholder="https://example.com"
                        style={INPUT_STYLE}
                      />
                    )}
                  </div>

                  {/* Multi-row Sub-Checklist Items Builder */}
                  <div
                    style={{
                      padding: '0.72rem',
                      borderRadius: '11px',
                      background: 'var(--bg-secondary)',
                      border: '1px solid var(--border-color)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '0.5rem',
                    }}
                  >
                    <span style={{ fontSize: '0.8rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                      បញ្ជីការងាររង (Checkbox Checklist Items)
                    </span>

                    {modalChecklist.length > 0 && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                        {modalChecklist.map((item) => (
                          <div
                            key={item.id}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              gap: '0.45rem',
                              padding: '0.38rem 0.55rem',
                              borderRadius: '8px',
                              background: 'var(--main-bg)',
                              border: '1px solid var(--border-color)',
                            }}
                          >
                            <label style={{ display: 'flex', alignItems: 'center', gap: '0.42rem', flex: 1, minWidth: 0, cursor: 'pointer' }}>
                              <input
                                type="checkbox"
                                checked={item.done}
                                onChange={(e) =>
                                  setModalChecklist((prev) =>
                                    prev.map((x) =>
                                      x.id === item.id ? { ...x, done: e.target.checked } : x
                                    )
                                  )
                                }
                              />
                              <span
                                style={{
                                  fontSize: '0.8rem',
                                  fontWeight: 600,
                                  color: item.done ? 'var(--text-muted)' : 'var(--text-primary)',
                                  textDecoration: item.done ? 'line-through' : 'none',
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                  whiteSpace: 'nowrap',
                                }}
                              >
                                {item.text}
                                {item.link ? ` (${item.link})` : ''}
                              </span>
                            </label>
                            <button
                              type="button"
                              onClick={() =>
                                setModalChecklist((prev) => prev.filter((x) => x.id !== item.id))
                              }
                              style={{
                                background: 'transparent',
                                border: 'none',
                                color: '#ef4444',
                                cursor: 'pointer',
                                padding: '0.15rem',
                                display: 'flex',
                              }}
                            >
                              <AppIcon name="x" size={14} />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                      <input
                        type="text"
                        value={newSubText}
                        onChange={(e) => setNewSubText(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddModalSubItem();
                          }
                        }}
                        placeholder="បន្ថែមធាតុ To-Do រង..."
                        style={{ ...INPUT_STYLE, flex: '1 1 150px' }}
                      />
                      <input
                        type="text"
                        value={newSubLink}
                        onChange={(e) => setNewSubLink(e.target.value)}
                        placeholder="Link (ស្រេចចិត្ត)"
                        style={{ ...INPUT_STYLE, flex: '1 1 130px' }}
                      />
                      <button
                        type="button"
                        onClick={handleAddModalSubItem}
                        style={{
                          padding: '0.48rem 0.72rem',
                          borderRadius: '8px',
                          border: '1px solid #0d9488',
                          background: 'rgba(13, 148, 136, 0.12)',
                          color: '#0d9488',
                          fontWeight: 700,
                          fontSize: '0.78rem',
                          cursor: 'pointer',
                        }}
                      >
                        + បន្ថែម
                      </button>
                    </div>
                  </div>

                  {/* Date & Note */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '0.65rem' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                      <label style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                        កាលបរិច្ឆេទ
                      </label>
                      <CustomDatePicker
                        selected={modalDate}
                        onChange={(date) => setModalDate(date)}
                        style={INPUT_STYLE}
                      />
                    </div>
                    <div style={{ display: 'flex', alignItems: 'flex-end' }}>
                      <label
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '0.45rem',
                          padding: '0.58rem 0.75rem',
                          borderRadius: '10px',
                          border: '1px solid var(--border-color)',
                          background: 'var(--bg-secondary)',
                          cursor: 'pointer',
                          width: '100%',
                          fontSize: '0.82rem',
                          fontWeight: 700,
                          color: 'var(--text-primary)',
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={modalSuccess}
                          onChange={(e) => setModalSuccess(e.target.checked)}
                        />
                        <span>ធីកថាធ្វើរួចរាល់ (កន្លែងធ្វើរួច)</span>
                      </label>
                    </div>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.32rem' }}>
                    <label style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                      ព័ត៌មានបន្ថែម (ស្រេចចិត្ត)
                    </label>
                    <textarea
                      value={modalDetail}
                      onChange={(e) => setModalDetail(e.target.value)}
                      rows={2}
                      placeholder="កំណត់សម្គាល់បន្ថែម..."
                      style={{ ...INPUT_STYLE, resize: 'vertical' }}
                    />
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem', marginTop: '0.2rem' }}>
                    <button
                      type="button"
                      onClick={closeModal}
                      disabled={isSavingModal}
                      className="btn btn-outline"
                    >
                      បោះបង់
                    </button>
                    <button
                      type="submit"
                      disabled={isSavingModal}
                      className="btn btn-primary"
                      style={{ background: '#0d9488' }}
                    >
                      {isSavingModal ? 'កំពុងរក្សាទុក...' : 'រក្សាទុក'}
                    </button>
                  </div>
                </form>
              </div>
            </div>,
            document.body
          )}
      </div>
    );
  }
);

export default ClassTodoListPanel;

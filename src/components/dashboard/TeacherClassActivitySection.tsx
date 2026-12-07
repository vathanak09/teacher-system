"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { CLASS_COLORS, CLASS_ICONS } from '@/constants/classAppearance';
import { formatDateToDMY } from '@/utils/dateFormatter';
import { useBackClose } from '@/utils/useBackClose';
import { useConfirm } from '@/components/ConfirmDialog';
import { AppIcon } from '@/components/AppIcons';
import CustomDatePicker from '@/components/CustomDatePicker';
import CustomSelectDropdown from '@/components/CustomSelectDropdown';
import ClassTodoListPanel, { ClassTodoListPanelHandle } from '@/components/classes/ClassTodoListPanel';
import { teachingRecordService } from '@/services/db';
import { EnrichedClassSummary } from './dashboardMetrics';
import {
  EnrichedTeachingRecord,
  buildTeachingRecordPayload,
  getLatestClassTeachingRecords,
  getLatestPageForBook,
  getLocalDateYMD,
  resolveDefaultRecordBookId,
} from './teacherClassActivityHelpers';

interface TeacherClassActivitySectionProps {
  classes: EnrichedClassSummary[];
  teachingRecords: any[];
  tasks: any[];
  teacherId?: string;
  teacherName?: string;
  teacherMatchIds?: string[];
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

export default function TeacherClassActivitySection({
  classes,
  teachingRecords,
  tasks,
  teacherId = '',
  teacherName = '',
  teacherMatchIds = [],
}: TeacherClassActivitySectionProps) {
  const confirmDialog = useConfirm();
  const todoPanelRefs = useRef<Record<string, ClassTodoListPanelHandle | null>>({});

  const [fallbackIdentity, setFallbackIdentity] = useState({ uid: '', profileId: '', name: '' });
  useEffect(() => {
    try {
      setFallbackIdentity({
        uid: localStorage.getItem('userId') || '',
        profileId: localStorage.getItem('teacherProfileId') || '',
        name: localStorage.getItem('userName') || '',
      });
    } catch {
      // ignore storage errors
    }
  }, []);

  const resolvedTeacherId = teacherId || fallbackIdentity.profileId || fallbackIdentity.uid || '';
  const resolvedTeacherName = teacherName || fallbackIdentity.name || 'គ្រូបង្រៀន';
  const resolvedMatchIds = useMemo(
    () =>
      Array.from(
        new Set(
          [...teacherMatchIds, teacherId, fallbackIdentity.profileId, fallbackIdentity.uid].filter(Boolean)
        )
      ),
    [teacherMatchIds, teacherId, fallbackIdentity.profileId, fallbackIdentity.uid]
  );

  const [expandedRecords, setExpandedRecords] = useState<Record<string, boolean>>({});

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

  const closeRecordModal = useCallback(() => {
    setIsRecordModalOpen(false);
    setRecordError('');
  }, []);

  useBackClose(isRecordModalOpen, closeRecordModal, 'dashboard-teaching-record-modal');

  // Precompute per-class teaching records slices (latest 3 + total counts)
  const classActivityList = useMemo(() => {
    return classes.map((ec) => {
      const recordSlice = getLatestClassTeachingRecords(ec.cls, teachingRecords, 3);
      return {
        ec,
        recordSlice,
      };
    });
  }, [classes, teachingRecords]);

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
              កំណត់ត្រាបង្រៀន & To-Do List តាមថ្នាក់ ({classes.length} ថ្នាក់)
            </h2>
          </div>
          <span style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
            កត់ត្រាបង្រៀន 3 ចុងក្រោយ និងបញ្ជី To-Do List ផ្ទាល់ខ្លួនរបស់គ្រូ — គ្រីសរួចរក្សាទុកក្នុងកន្លែងធ្វើរួច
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
                onClick={() => todoPanelRefs.current[firstClassId]?.openAddModal()}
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
                <span>បន្ថែម To-Do</span>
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
          {classActivityList.map(({ ec, recordSlice }) => {
            const { cls, bookProgress } = ec;
            const iconObj = CLASS_ICONS.find((ic) => ic.id === cls.icon) || CLASS_ICONS[0];
            const colorHex =
              CLASS_COLORS.find((co) => co.id === cls.color)?.value || CLASS_COLORS[0].value;

            const showAllRecords = Boolean(expandedRecords[cls.id]);
            const visibleRecords = showAllRecords ? recordSlice.all : recordSlice.latest;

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
                      onClick={() => todoPanelRefs.current[cls.id]?.openAddModal()}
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
                      <span>To-Do</span>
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

                {/* List 2: Per-Teacher Checkbox To-Do List + Saved Done Archive */}
                <ClassTodoListPanel
                  ref={(el) => {
                    todoPanelRefs.current[cls.id] = el;
                  }}
                  classId={cls.id}
                  classNameLabel={cls.className || cls.classCode}
                  tasks={tasks}
                  teacherId={resolvedTeacherId}
                  teacherName={resolvedTeacherName}
                  teacherMatchIds={resolvedMatchIds}
                  isAdminAllTeachers={false}
                  compact={true}
                />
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
    </section>
  );
}

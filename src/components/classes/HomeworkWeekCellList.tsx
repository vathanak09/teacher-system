"use client";

import React, { useState } from 'react';
import { AppIcon } from '@/components/AppIcons';
import { useConfirm } from '@/components/ConfirmDialog';
import { homeworkR2Service } from '@/services/db';
import { formatDateToDMY } from '@/utils/dateFormatter';
import { buildTopicPostViewHref, type TopicPrintAttachment } from '@/components/teacher-tracking/topicPrintModel';
import { TopicAttachmentViewerModal } from '@/components/teacher-tracking/TopicAttachmentViewerModal';
import {
  getStudentsForClass,
  getTrackerAuthorName,
  getTrackerDoneStats,
  toTopicAttachmentViewerItem,
  type ClassStudentTaskTracker,
} from './studentTaskTrackerModel';

export interface HomeworkWeekCellListProps {
  items: ClassStudentTaskTracker[];
  allTrackers: ClassStudentTaskTracker[];
  classes: any[];
  allStudents: any[];
  compact?: boolean;
  onOpenTracker: (tracker: ClassStudentTaskTracker) => void;
  onDeleted?: (deleted: ClassStudentTaskTracker) => void;
}

export function HomeworkWeekCellList({
  items,
  allTrackers,
  classes,
  allStudents,
  compact = false,
  onOpenTracker,
  onDeleted,
}: HomeworkWeekCellListProps) {
  const confirmDialog = useConfirm();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [viewerState, setViewerState] = useState<{
    attachments: TopicPrintAttachment[];
    index: number;
    title: string;
  } | null>(null);

  if (!items || items.length === 0) return null;

  const handleDelete = async (hw: ClassStudentTaskTracker) => {
    const ok = await confirmDialog({
      title: 'លុបកិច្ចការផ្ទះ',
      message: `តើអ្នកពិតជាចង់លុប "${hw.title}" មែនទេ?`,
      confirmText: 'លុប',
      cancelText: 'បោះបង់',
      variant: 'danger',
    });
    if (!ok) return;
    setBusyId(hw.id);
    try {
      await homeworkR2Service.delete(hw.id);
      onDeleted?.(hw);
    } catch (err) {
      console.error('Failed deleting weekly homework:', err);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: compact ? '0.3rem' : '0.38rem' }}>
      {items.map((hw) => {
        const clsObj = classes.find((c) => c?.id === hw.classId) || null;
        const students = getStudentsForClass(clsObj, allStudents);
        const { total, done, pending } = getTrackerDoneStats(hw, students);
        const allDone = Boolean(hw.isCompleted) || (total > 0 && pending === 0);
        const linkedPosts = hw.linkedPosts || [];
        const attachments = hw.attachments || [];
        const authorName = getTrackerAuthorName(hw, clsObj);
        const isHomework = (hw.taskKind || 'homework') === 'homework';

        return (
          <div
            key={hw.id}
            style={{
              padding: compact ? '0.34rem 0.44rem' : '0.44rem 0.54rem',
              borderRadius: '9px',
              border: allDone
                ? '1px solid rgba(16, 185, 129, 0.38)'
                : '1px solid rgba(59, 130, 246, 0.34)',
              background: allDone
                ? 'rgba(16, 185, 129, 0.08)'
                : 'rgba(59, 130, 246, 0.07)',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.24rem',
            }}
          >
            {/* Title + Class Badge */}
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '0.32rem' }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div
                  onClick={() => onOpenTracker(hw)}
                  style={{
                    fontSize: compact ? '0.73rem' : '0.78rem',
                    fontWeight: 800,
                    color: 'var(--text-primary)',
                    lineHeight: 1.32,
                    cursor: 'pointer',
                    wordBreak: 'break-word',
                  }}
                  title="ចុចដើម្បី Check សិស្ស និង Screenshot ផ្ញើមាតាបិតា"
                >
                  {hw.assignmentMode === 'group' ? '👥' : isHomework ? '📚' : '✅'} {hw.title}
                  {hw.isCompleted && (
                    <span
                      style={{
                        marginLeft: '0.3rem',
                        padding: '0.04rem 0.32rem',
                        borderRadius: '999px',
                        background: 'rgba(16, 185, 129, 0.16)',
                        color: '#047857',
                        fontSize: '0.62rem',
                        fontWeight: 800,
                      }}
                    >
                      ✓ បានបញ្ចប់
                    </span>
                  )}
                </div>
                {hw.contentText?.trim() && (
                  <div
                    style={{
                      fontSize: compact ? '0.67rem' : '0.71rem',
                      color: 'var(--text-secondary)',
                      lineHeight: 1.3,
                      marginTop: '0.08rem',
                      display: '-webkit-box',
                      WebkitLineClamp: 2,
                      WebkitBoxOrient: 'vertical',
                      overflow: 'hidden',
                    }}
                  >
                    {hw.contentText.trim()}
                  </div>
                )}
              </div>

              <span
                style={{
                  padding: '0.08rem 0.38rem',
                  borderRadius: '999px',
                  background: allDone ? '#10b981' : '#2563eb',
                  color: '#ffffff',
                  fontSize: '0.66rem',
                  fontWeight: 800,
                  whiteSpace: 'nowrap',
                  flexShrink: 0,
                }}
              >
                {total > 0 ? `✓ ${done}/${total}` : 'Check'}
              </span>
            </div>

            {/* App Post Links + External URL + R2 Attachments */}
            {(linkedPosts.length > 0 || attachments.length > 0 || hw.externalUrl) && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.24rem', alignItems: 'center' }}>
                {linkedPosts.map((lp, idx) => {
                  const href = buildTopicPostViewHref(lp.postCode, lp.postId);
                  return (
                    <a
                      key={`${lp.postId}_${idx}`}
                      href={href || '#'}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.2rem',
                        padding: '0.06rem 0.34rem',
                        borderRadius: '5px',
                        background: 'rgba(59, 130, 246, 0.14)',
                        color: '#2563eb',
                        fontSize: '0.67rem',
                        fontWeight: 800,
                        textDecoration: 'none',
                      }}
                    >
                      <span>#{lp.postCode || lp.postId}</span>
                      <AppIcon name="external-link" size={9} />
                    </a>
                  );
                })}
                {hw.externalUrl && (
                  <a
                    href={hw.externalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.2rem',
                      padding: '0.06rem 0.34rem',
                      borderRadius: '5px',
                      background: 'rgba(14, 165, 233, 0.14)',
                      color: '#0284c7',
                      fontSize: '0.67rem',
                      fontWeight: 700,
                      textDecoration: 'none',
                    }}
                  >
                    <span>Link</span>
                    <AppIcon name="external-link" size={9} />
                  </a>
                )}
                {attachments.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      setViewerState({
                        attachments: attachments.map(toTopicAttachmentViewerItem),
                        index: 0,
                        title: hw.title,
                      })
                    }
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.2rem',
                      padding: '0.06rem 0.36rem',
                      borderRadius: '5px',
                      border: '1px solid rgba(14, 165, 233, 0.35)',
                      background: 'rgba(14, 165, 233, 0.1)',
                      color: '#0369a1',
                      fontSize: '0.67rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    <span>☁️ ឯកសារ ({attachments.length})</span>
                  </button>
                )}
              </div>
            )}

            {/* Bottom Actions */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.3rem', flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.28rem', flexWrap: 'wrap', fontSize: '0.67rem', color: 'var(--text-secondary)' }}>
                {clsObj && (
                  <span style={{ fontWeight: 700, color: 'var(--text-primary)' }}>
                    {clsObj.className || clsObj.classCode}
                  </span>
                )}
                {authorName && (
                  <span
                    style={{
                      padding: '0.04rem 0.34rem',
                      borderRadius: '999px',
                      background: 'rgba(100, 116, 139, 0.12)',
                      color: 'var(--text-primary)',
                      fontWeight: 700,
                      fontSize: '0.64rem',
                    }}
                  >
                    👨‍🏫 {authorName}
                  </span>
                )}
                {hw.dueDate && <span>• {formatDateToDMY(hw.dueDate)}</span>}
              </div>

              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.22rem' }}>
                <button
                  type="button"
                  onClick={() => onOpenTracker(hw)}
                  style={{
                    height: '22px',
                    padding: '0 0.42rem',
                    borderRadius: '6px',
                    border: '1px solid rgba(79, 70, 229, 0.38)',
                    background: 'rgba(79, 70, 229, 0.12)',
                    color: '#4f46e5',
                    fontSize: '0.67rem',
                    fontWeight: 800,
                    cursor: 'pointer',
                    whiteSpace: 'nowrap',
                  }}
                >
                  📋 Check &amp; Screenshot
                </button>
                <button
                  type="button"
                  disabled={busyId === hw.id}
                  onClick={() => void handleDelete(hw)}
                  style={{
                    width: '22px',
                    height: '22px',
                    padding: 0,
                    borderRadius: '6px',
                    border: '1px solid rgba(239, 68, 68, 0.32)',
                    background: 'rgba(239, 68, 68, 0.08)',
                    color: '#ef4444',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                  }}
                  title="លុបកិច្ចការផ្ទះ"
                >
                  <AppIcon name="trash" size={11} />
                </button>
              </div>
            </div>
          </div>
        );
      })}

      <TopicAttachmentViewerModal
        isOpen={Boolean(viewerState)}
        attachments={viewerState?.attachments || []}
        initialIndex={viewerState?.index || 0}
        title={viewerState?.title}
        onClose={() => setViewerState(null)}
      />
    </div>
  );
}

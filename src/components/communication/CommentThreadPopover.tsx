"use client";

import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AppIcon } from '@/components/AppIcons';
import { useBackClose } from '@/utils/useBackClose';
import {
  ADMIN_PARTICIPANT_ID,
  AppCommentItem,
  CommRole,
  acknowledgeThreadComment,
  addThreadComment,
  deleteThreadComment,
  sanitizeRtdbKey,
  subscribeCommentThread,
} from '@/services/db/communicationService';

export interface CommentThreadButtonProps {
  threadKey: string;
  title: string;
  subtitle?: string;
  actorId: string;
  actorName: string;
  actorRole: CommRole;
  /** Who should receive a Bell notification when `actor` posts a comment */
  notifyRecipientId?: string;
  notifyTitle?: string;
  notifyHref?: string;
  /** Optional pre-fetched comments from a parent `subscribeAllCommentThreads` subscription */
  prefetchedComments?: AppCommentItem[];
  /** Compact visual mode for table cells */
  compact?: boolean;
  /** Optional custom button label */
  label?: string;
  /** Show latest comment preview snippet inline below/beside */
  showLatestPreview?: boolean;
}

function formatCommentTime(iso: string): string {
  if (!iso) return '';
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const hh = String(d.getHours()).padStart(2, '0');
    const min = String(d.getMinutes()).padStart(2, '0');
    return `${dd}/${mm} ${hh}:${min}`;
  } catch {
    return '';
  }
}

export default function CommentThreadButton({
  threadKey,
  title,
  subtitle,
  actorId,
  actorName,
  actorRole,
  notifyRecipientId,
  notifyTitle,
  notifyHref,
  prefetchedComments,
  compact = false,
  label,
  showLatestPreview = false,
}: CommentThreadButtonProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [liveComments, setLiveComments] = useState<AppCommentItem[]>([]);
  const [draft, setDraft] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useBackClose(isOpen, () => setIsOpen(false), `comment-thread:${threadKey}`);

  const usesPrefetch = prefetchedComments !== undefined;

  useEffect(() => {
    if (usesPrefetch && !isOpen) return;
    if (!threadKey) return;
    const unsub = subscribeCommentThread(threadKey, (items) => {
      setLiveComments(items);
    });
    return () => unsub();
  }, [threadKey, usesPrefetch, isOpen]);

  const comments = isOpen ? liveComments : prefetchedComments ?? liveComments;
  const count = comments.length;
  const safeActorId = sanitizeRtdbKey(actorId || (actorRole === 'admin' ? ADMIN_PARTICIPANT_ID : ''));

  // Count comments from the other role that current actor has not acknowledged yet
  const unackedFromOther = comments.filter(
    (c) =>
      c.authorRole !== actorRole &&
      (!c.acknowledgedBy || !c.acknowledgedBy[safeActorId])
  ).length;

  const latestComment = count > 0 ? comments[count - 1] : null;

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const clean = draft.trim();
    if (!clean || submitting) return;
    setSubmitting(true);
    try {
      await addThreadComment({
        threadKey,
        authorId: safeActorId || (actorRole === 'admin' ? ADMIN_PARTICIPANT_ID : 'teacher'),
        authorName: actorName || (actorRole === 'admin' ? 'Admin' : 'គ្រូបង្រៀន'),
        authorRole: actorRole,
        text: clean,
        notifyRecipientId,
        notifyTitle:
          notifyTitle ||
          (actorRole === 'admin'
            ? `Admin បាន Comment៖ ${title}`
            : `${actorName || 'គ្រូ'} បានឆ្លើយតប៖ ${title}`),
        notifyHref,
      });
      setDraft('');
    } catch (err) {
      console.error('Failed to post comment:', err);
    } finally {
      setSubmitting(false);
    }
  };

  const handleAcknowledge = async (commentId: string) => {
    if (!safeActorId) return;
    try {
      await acknowledgeThreadComment(threadKey, commentId, safeActorId);
    } catch (err) {
      console.error('Failed to acknowledge comment:', err);
    }
  };

  const handleDelete = async (commentId: string) => {
    try {
      await deleteThreadComment(threadKey, commentId);
    } catch (err) {
      console.error('Failed to delete comment:', err);
    }
  };

  const hasHighlight = unackedFromOther > 0;

  return (
    <>
      <div style={{ display: 'inline-flex', flexDirection: 'column', gap: '0.25rem', alignItems: 'flex-start' }}>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setIsOpen(true);
          }}
          title={
            count > 0
              ? `មើល / បន្ថែម Comment (${count})`
              : actorRole === 'admin'
              ? 'បន្ថែម Comment របស់ Admin'
              : 'មើល ឬឆ្លើយតប Comment'
          }
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.28rem',
            padding: compact ? '0.18rem 0.44rem' : '0.26rem 0.58rem',
            borderRadius: '999px',
            borderWidth: '1px',
            borderStyle: 'solid',
            borderColor: hasHighlight
              ? 'rgba(239, 68, 68, 0.48)'
              : count > 0
              ? 'rgba(99, 102, 241, 0.42)'
              : 'var(--border-color)',
            background: hasHighlight
              ? 'rgba(239, 68, 68, 0.12)'
              : count > 0
              ? 'rgba(99, 102, 241, 0.11)'
              : 'var(--bg-secondary)',
            color: hasHighlight
              ? '#dc2626'
              : count > 0
              ? '#4f46e5'
              : 'var(--text-secondary)',
            fontSize: compact ? '0.68rem' : '0.74rem',
            fontWeight: 700,
            cursor: 'pointer',
            whiteSpace: 'nowrap',
            lineHeight: 1.2,
          }}
        >
          <svg
            width={compact ? 11 : 13}
            height={compact ? 11 : 13}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
          </svg>
          <span>
            {label ?? (compact ? (count > 0 ? `${count}` : 'មតិ') : count > 0 ? `Comment (${count})` : 'Comment')}
          </span>
          {hasHighlight && (
            <span
              style={{
                width: '6px',
                height: '6px',
                borderRadius: '50%',
                background: '#ef4444',
                flexShrink: 0,
              }}
            />
          )}
        </button>

        {showLatestPreview && latestComment && (
          <div
            onClick={(e) => {
              e.stopPropagation();
              setIsOpen(true);
            }}
            style={{
              fontSize: '0.73rem',
              lineHeight: 1.4,
              padding: '0.32rem 0.55rem',
              borderRadius: '8px',
              background:
                latestComment.authorRole === 'admin'
                  ? 'rgba(99, 102, 241, 0.08)'
                  : 'rgba(14, 165, 233, 0.08)',
              borderWidth: '1px',
              borderStyle: 'solid',
              borderColor:
                latestComment.authorRole === 'admin'
                  ? 'rgba(99, 102, 241, 0.24)'
                  : 'rgba(14, 165, 233, 0.24)',
              color: 'var(--text-primary)',
              cursor: 'pointer',
              maxWidth: '100%',
            }}
          >
            <strong
              style={{
                color: latestComment.authorRole === 'admin' ? '#4f46e5' : '#0284c7',
                marginRight: '0.3rem',
              }}
            >
              {latestComment.authorRole === 'admin' ? 'Admin' : latestComment.authorName}៖
            </strong>
            <span>{latestComment.text}</span>
          </div>
        )}
      </div>

      {isOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            onClick={() => setIsOpen(false)}
            style={{
              position: 'fixed',
              inset: 0,
              zIndex: 100020,
              background: 'rgba(15, 23, 42, 0.56)',
              backdropFilter: 'blur(4px)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '0.85rem',
            }}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              style={{
                width: '100%',
                maxWidth: '480px',
                maxHeight: '85vh',
                display: 'flex',
                flexDirection: 'column',
                borderRadius: '16px',
                background: 'var(--modal-bg, var(--card-bg))',
                borderWidth: '1px',
                borderStyle: 'solid',
                borderColor: 'var(--border-color)',
                boxShadow: '0 22px 50px rgba(15, 23, 42, 0.38)',
                overflow: 'hidden',
              }}
            >
              {/* Modal Header */}
              <div
                style={{
                  padding: '0.85rem 1rem',
                  borderBottomWidth: '1px',
                  borderBottomStyle: 'solid',
                  borderBottomColor: 'var(--border-color)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '0.6rem',
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <div
                    style={{
                      fontWeight: 800,
                      fontSize: '0.92rem',
                      color: 'var(--text-primary)',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.4rem',
                    }}
                  >
                    <span
                      style={{
                        width: '26px',
                        height: '26px',
                        borderRadius: '8px',
                        background: 'rgba(99, 102, 241, 0.14)',
                        color: '#4f46e5',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                      }}
                    >
                      <AppIcon name="file-text" size={14} />
                    </span>
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {title}
                    </span>
                  </div>
                  {subtitle && (
                    <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', marginTop: '0.18rem' }}>
                      {subtitle}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  aria-label="បិទ"
                  style={{
                    width: '30px',
                    height: '30px',
                    borderRadius: '8px',
                    borderWidth: '1px',
                    borderStyle: 'solid',
                    borderColor: 'var(--border-color)',
                    background: 'var(--bg-secondary)',
                    color: 'var(--text-secondary)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                    flexShrink: 0,
                  }}
                >
                  <AppIcon name="x" size={15} />
                </button>
              </div>

              {/* Comments Timeline */}
              <div
                style={{
                  flex: 1,
                  minHeight: '160px',
                  maxHeight: '50vh',
                  overflowY: 'auto',
                  padding: '0.85rem 1rem',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.65rem',
                }}
              >
                {comments.length === 0 ? (
                  <div
                    style={{
                      padding: '1.8rem 1rem',
                      textAlign: 'center',
                      color: 'var(--text-secondary)',
                      fontSize: '0.82rem',
                      borderWidth: '1px',
                      borderStyle: 'dashed',
                      borderColor: 'var(--border-color)',
                      borderRadius: '12px',
                    }}
                  >
                    មិនទាន់មាន Comment ទេ។ សូមសរសេរមតិខាងក្រោម ដើម្បីផ្ញើជូនដំណឹងភ្លាមៗ។
                  </div>
                ) : (
                  comments.map((c) => {
                    const isAdminAuthor = c.authorRole === 'admin';
                    const isMine = c.authorId === safeActorId || c.authorRole === actorRole;
                    const ackEntries = c.acknowledgedBy ? Object.keys(c.acknowledgedBy) : [];
                    const iAcked = Boolean(c.acknowledgedBy && c.acknowledgedBy[safeActorId]);
                    const someoneAcked = ackEntries.length > 0;

                    return (
                      <div
                        key={c.id}
                        style={{
                          padding: '0.65rem 0.78rem',
                          borderRadius: '12px',
                          background: isAdminAuthor
                            ? 'rgba(99, 102, 241, 0.08)'
                            : 'rgba(14, 165, 233, 0.08)',
                          borderWidth: '1px',
                          borderStyle: 'solid',
                          borderColor: isAdminAuthor
                            ? 'rgba(99, 102, 241, 0.24)'
                            : 'rgba(14, 165, 233, 0.24)',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '0.36rem',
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
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                            <span
                              style={{
                                fontSize: '0.66rem',
                                fontWeight: 800,
                                padding: '0.1rem 0.42rem',
                                borderRadius: '999px',
                                background: isAdminAuthor ? '#4f46e5' : '#0284c7',
                                color: '#ffffff',
                              }}
                            >
                              {isAdminAuthor ? 'Admin' : 'គ្រូ'}
                            </span>
                            <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                              {c.authorName}
                            </span>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                            <span style={{ fontSize: '0.68rem', color: 'var(--text-secondary)' }}>
                              {formatCommentTime(c.createdAt)}
                            </span>
                            {(actorRole === 'admin' || isMine) && (
                              <button
                                type="button"
                                onClick={() => handleDelete(c.id)}
                                title="លុប Comment"
                                style={{
                                  border: 'none',
                                  background: 'transparent',
                                  color: '#ef4444',
                                  cursor: 'pointer',
                                  padding: '0.12rem',
                                  display: 'inline-flex',
                                  opacity: 0.75,
                                }}
                              >
                                <AppIcon name="trash" size={12} />
                              </button>
                            )}
                          </div>
                        </div>

                        <div
                          style={{
                            fontSize: '0.84rem',
                            color: 'var(--text-primary)',
                            lineHeight: 1.5,
                            whiteSpace: 'pre-wrap',
                            wordBreak: 'break-word',
                          }}
                        >
                          {c.text}
                        </div>

                        {/* Acknowledge bar */}
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '0.1rem' }}>
                          {someoneAcked ? (
                            <span
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '0.25rem',
                                fontSize: '0.68rem',
                                fontWeight: 700,
                                color: '#059669',
                              }}
                            >
                              <AppIcon name="check-circle" size={12} />
                              <span>បានទទួលជ្រាប</span>
                            </span>
                          ) : (
                            <span />
                          )}

                          {!isMine && !iAcked && (
                            <button
                              type="button"
                              onClick={() => handleAcknowledge(c.id)}
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '0.26rem',
                                padding: '0.18rem 0.5rem',
                                borderRadius: '999px',
                                borderWidth: '1px',
                                borderStyle: 'solid',
                                borderColor: 'rgba(16, 185, 129, 0.42)',
                                background: 'rgba(16, 185, 129, 0.12)',
                                color: '#059669',
                                fontSize: '0.68rem',
                                fontWeight: 700,
                                cursor: 'pointer',
                              }}
                            >
                              <AppIcon name="check" size={11} />
                              <span>បានទទួលជ្រាប</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Reply Input Composer */}
              <form
                onSubmit={handleSubmit}
                style={{
                  padding: '0.75rem 1rem',
                  borderTopWidth: '1px',
                  borderTopStyle: 'solid',
                  borderTopColor: 'var(--border-color)',
                  display: 'flex',
                  gap: '0.5rem',
                  alignItems: 'flex-end',
                  background: 'var(--bg-secondary)',
                }}
              >
                <textarea
                  rows={2}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      void handleSubmit();
                    }
                  }}
                  placeholder={
                    actorRole === 'admin'
                      ? 'វាយមតិ / ការណែនាំរបស់ Admin ជូនគ្រូ...'
                      : 'វាយការឆ្លើយតបទៅកាន់ Admin...'
                  }
                  style={{
                    flex: 1,
                    padding: '0.55rem 0.72rem',
                    borderRadius: '10px',
                    borderWidth: '1px',
                    borderStyle: 'solid',
                    borderColor: 'var(--border-color)',
                    background: 'var(--card-bg)',
                    color: 'var(--text-primary)',
                    fontSize: '0.84rem',
                    resize: 'none',
                    fontFamily: 'inherit',
                    outline: 'none',
                  }}
                />
                <button
                  type="submit"
                  disabled={submitting || !draft.trim()}
                  style={{
                    padding: '0.55rem 0.95rem',
                    borderRadius: '10px',
                    border: 'none',
                    background: 'linear-gradient(135deg, #4f46e5, #6366f1)',
                    color: '#ffffff',
                    fontWeight: 700,
                    fontSize: '0.82rem',
                    cursor: submitting || !draft.trim() ? 'not-allowed' : 'pointer',
                    opacity: submitting || !draft.trim() ? 0.55 : 1,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                    flexShrink: 0,
                  }}
                >
                  <span>{submitting ? 'កំពុងផ្ញើ...' : 'ផ្ញើមតិ'}</span>
                </button>
              </form>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}

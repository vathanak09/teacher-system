"use client";

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AppIcon } from '@/components/AppIcons';
import { topicPrintRequestService } from '@/services/db';
import {
  ADMIN_PARTICIPANT_ID,
  AppNotificationItem,
  CommRole,
  CommentThreadsMap,
  buildPrintRequestThreadKey,
  deleteNotificationItem,
  dispatchOpenMessenger,
  markAllNotificationsRead,
  markNotificationRead,
  sendAppNotification,
  subscribeAllCommentThreads,
  subscribeUserNotifications,
} from '@/services/db/communicationService';
import CommentThreadButton from '@/components/communication/CommentThreadPopover';
import { formatDateToDMY } from '@/utils/dateFormatter';
import { useBackClose } from '@/utils/useBackClose';
import { WEEK_META } from './teacher-tracking/trackingModel';
import {
  TopicPrintAttachment,
  TopicPrintRequest,
  buildTogglePrintStatusPatch,
  buildTopicPostViewHref,
  filterTopicPrintRequests,
} from './teacher-tracking/topicPrintModel';
import {
  TopicAttachmentChips,
  TopicAttachmentViewerModal,
} from './teacher-tracking/TopicAttachmentViewerModal';

export interface TopicPrintBellMenuProps {
  visible: boolean;
  role?: CommRole;
  participantId?: string;
  actorName?: string;
  isActingAsTeacher?: boolean;
  variant?: 'desktop-bar' | 'top-header' | 'mobile-header';
}

type BellTab = 'notifications' | 'pending' | 'printed' | 'my_prints';

function formatNotifTime(iso: string): string {
  if (!iso) return '';
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    const now = new Date();
    const sameDay =
      d.getDate() === now.getDate() &&
      d.getMonth() === now.getMonth() &&
      d.getFullYear() === now.getFullYear();
    const hh = String(d.getHours()).padStart(2, '0');
    const min = String(d.getMinutes()).padStart(2, '0');
    if (sameDay) return `ថ្ងៃនេះ ${hh}:${min}`;
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    return `${dd}/${mm} ${hh}:${min}`;
  } catch {
    return '';
  }
}

export default function TopicPrintBellMenu({
  visible,
  role = 'admin',
  participantId = ADMIN_PARTICIPANT_ID,
  actorName = 'Admin',
  isActingAsTeacher = false,
  variant = 'desktop-bar',
}: TopicPrintBellMenuProps) {
  const router = useRouter();
  const isAdminMode = role === 'admin';
  const effectiveParticipantId = isAdminMode
    ? ADMIN_PARTICIPANT_ID
    : participantId || '';

  const [requests, setRequests] = useState<TopicPrintRequest[]>([]);
  const [notifications, setNotifications] = useState<AppNotificationItem[]>([]);
  const [commentThreads, setCommentThreads] = useState<CommentThreadsMap>({});
  const [isOpen, setIsOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<BellTab>(
    isAdminMode ? 'pending' : 'notifications'
  );
  const [busyId, setBusyId] = useState<string | null>(null);
  const [viewerState, setViewerState] = useState<{
    attachments: TopicPrintAttachment[];
    index: number;
    title: string;
  } | null>(null);
  const [anchorRect, setAnchorRect] = useState<{
    top: number;
    right: number;
    left?: number;
    isMobile: boolean;
  } | null>(null);

  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  useBackClose(isOpen, () => setIsOpen(false), 'topic-print-bell-menu');

  // Subscribe to Print Requests
  useEffect(() => {
    if (!visible) return;
    const unsub = topicPrintRequestService.subscribeAll((list) => {
      setRequests(filterTopicPrintRequests(list, { status: 'all' }));
    });
    return () => unsub();
  }, [visible]);

  // Subscribe to Unified Real-Time Notifications for active recipient (Admin or Teacher)
  useEffect(() => {
    if (!visible || !effectiveParticipantId) return;
    const unsub = subscribeUserNotifications(effectiveParticipantId, (items) => {
      setNotifications(items);
    });
    return () => unsub();
  }, [visible, effectiveParticipantId]);

  // Subscribe to Comments while popover is open
  useEffect(() => {
    if (!visible || !isOpen) return;
    const unsub = subscribeAllCommentThreads((map) => {
      setCommentThreads(map);
    });
    return () => unsub();
  }, [visible, isOpen]);

  const updateAnchorPosition = () => {
    if (!triggerRef.current || typeof window === 'undefined') return;
    const rect = triggerRef.current.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const isMobile = vw < 640;
    const top = Math.max(48, Math.min(rect.bottom + 8, vh - 260));
    if (isMobile) {
      setAnchorRect({ top, left: 10, right: 10, isMobile: true });
      return;
    }
    const popoverWidth = Math.min(430, vw - 24);
    const maxRight = Math.max(12, vw - popoverWidth - 12);
    const clampedRight = Math.max(12, Math.min(vw - rect.right, maxRight));
    setAnchorRect({ top, right: clampedRight, isMobile: false });
  };

  useEffect(() => {
    if (!isOpen) return;
    updateAnchorPosition();

    const onOutsideClick = (e: MouseEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target)) return;
      if (popoverRef.current?.contains(target)) return;
      setIsOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    const onResize = () => updateAnchorPosition();

    document.addEventListener('mousedown', onOutsideClick);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', onResize);
    return () => {
      document.removeEventListener('mousedown', onOutsideClick);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', onResize);
    };
  }, [isOpen]);

  const pendingList = useMemo(
    () => requests.filter((r) => r.status === 'pending'),
    [requests]
  );
  const printedList = useMemo(
    () => requests.filter((r) => r.status === 'printed'),
    [requests]
  );
  const myPrintRequests = useMemo(() => {
    if (isAdminMode || !effectiveParticipantId) return [];
    return requests.filter((r) => r.teacherId === effectiveParticipantId);
  }, [requests, isAdminMode, effectiveParticipantId]);

  const unreadNotifications = useMemo(
    () => notifications.filter((n) => !n.readAt),
    [notifications]
  );

  if (!visible) return null;

  const currentTab: BellTab = isAdminMode
    ? activeTab === 'my_prints'
      ? 'pending'
      : activeTab
    : activeTab === 'pending' || activeTab === 'printed'
    ? 'notifications'
    : activeTab;

  const badgeCount = isAdminMode
    ? pendingList.length + unreadNotifications.length
    : unreadNotifications.length;

  const triggerClass =
    variant === 'mobile-header'
      ? 'mobile-header-icon-btn'
      : variant === 'top-header'
      ? 'theme-toggle-btn'
      : 'desktop-utility-icon-btn';

  const handleToggleStatus = async (req: TopicPrintRequest) => {
    if (!isAdminMode || busyId === req.id) return;
    setBusyId(req.id);
    try {
      const nextStatus = req.status === 'printed' ? 'pending' : 'printed';
      await topicPrintRequestService.update(
        req.id,
        buildTogglePrintStatusPatch(req.status, actorName)
      );
      if (req.teacherId) {
        await sendAppNotification({
          recipientId: req.teacherId,
          type: 'print_status',
          title:
            nextStatus === 'printed'
              ? 'សំណើ Print របស់អ្នកត្រូវបាន Print រួច'
              : 'សំណើ Print ត្រូវបានប្តូរមក រង់ចាំ វិញ',
          body: `${req.topicTitle}${req.copies ? ` (${req.copies} ច្បាប់)` : ''}${
            req.className ? ` • ${req.className}` : ''
          }`,
          senderName: actorName,
          senderRole: 'admin',
          href: '/dashboard',
        });
      }
    } catch (err) {
      console.error('Failed to toggle print status from bell menu:', err);
    } finally {
      setBusyId(null);
    }
  };

  const handleOpenNotification = async (item: AppNotificationItem) => {
    if (!item.readAt && effectiveParticipantId) {
      void markNotificationRead(effectiveParticipantId, item.id);
    }
    setIsOpen(false);
    if (item.actionConversationId || item.actionPeerId) {
      dispatchOpenMessenger({
        conversationId: item.actionConversationId,
        peerId: item.actionPeerId,
      });
      return;
    }
    if (item.href) {
      router.push(item.href);
    }
  };

  const handleMarkAllRead = async () => {
    if (!effectiveParticipantId || unreadNotifications.length === 0) return;
    await markAllNotificationsRead(
      effectiveParticipantId,
      unreadNotifications.map((n) => n.id)
    );
  };

  const displayedPrints =
    currentTab === 'pending'
      ? pendingList
      : currentTab === 'printed'
      ? printedList
      : myPrintRequests;

  const getNotifBadgeMeta = (type: AppNotificationItem['type']) => {
    if (type === 'comment') {
      return { label: 'Comment', color: '#4f46e5', bg: 'rgba(99, 102, 241, 0.14)' };
    }
    if (type === 'print_status' || type === 'print_request') {
      return { label: 'Print', color: '#059669', bg: 'rgba(16, 185, 129, 0.14)' };
    }
    if (type === 'broadcast') {
      return { label: 'ប្រកាសរួម', color: '#d97706', bg: 'rgba(245, 158, 11, 0.16)' };
    }
    if (type === 'chat_message') {
      return { label: 'សារថ្មី', color: '#0284c7', bg: 'rgba(14, 165, 233, 0.14)' };
    }
    return { label: 'ជូនដំណឹង', color: '#64748b', bg: 'rgba(100, 116, 139, 0.14)' };
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => {
          updateAnchorPosition();
          setIsOpen((prev) => !prev);
        }}
        className={triggerClass}
        style={{ position: 'relative' }}
        aria-label="ការជូនដំណឹង"
        aria-expanded={isOpen}
        title={
          badgeCount > 0
            ? `មានការជូនដំណឹងថ្មី ${badgeCount}`
            : 'ការជូនដំណឹង (Notifications)'
        }
      >
        <AppIcon
          name="bell"
          size={variant === 'top-header' ? 19 : 16}
          style={{ color: badgeCount > 0 ? '#f59e0b' : 'currentColor' }}
        />
        {badgeCount > 0 && (
          <span
            style={{
              position: 'absolute',
              top: '-4px',
              right: '-4px',
              minWidth: '17px',
              height: '17px',
              padding: '0 4px',
              borderRadius: '999px',
              background: '#ef4444',
              color: '#ffffff',
              fontSize: '0.64rem',
              fontWeight: 800,
              lineHeight: '17px',
              textAlign: 'center',
              boxShadow: '0 2px 6px rgba(239, 68, 68, 0.45)',
            }}
          >
            {badgeCount > 99 ? '99+' : badgeCount}
          </span>
        )}
      </button>

      {isOpen &&
        anchorRect &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={popoverRef}
            role="dialog"
            aria-label="ការជូនដំណឹង"
            style={{
              position: 'fixed',
              top: `${anchorRect.top}px`,
              right: `${anchorRect.right}px`,
              ...(anchorRect.isMobile
                ? {
                    left: `${anchorRect.left ?? 10}px`,
                    width: 'auto',
                    maxWidth: 'calc(100vw - 20px)',
                    maxHeight: `calc(100vh - ${anchorRect.top + 14}px)`,
                  }
                : {
                    width: 'min(430px, calc(100vw - 24px))',
                    maxHeight: '76vh',
                  }),
              zIndex: 10450,
              background: 'var(--modal-bg, var(--card-bg, var(--bg-primary)))',
              borderWidth: '1px',
              borderStyle: 'solid',
              borderColor: 'var(--border-color)',
              borderRadius: '14px',
              boxShadow: '0 18px 48px rgba(15, 23, 42, 0.28)',
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden',
              boxSizing: 'border-box',
            }}
          >
            {/* Header */}
            <div
              style={{
                padding: '0.68rem 0.85rem',
                borderBottomWidth: '1px',
                borderBottomStyle: 'solid',
                borderBottomColor: 'var(--border-color)',
                background: 'var(--bg-secondary)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '0.5rem',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', minWidth: 0 }}>
                <AppIcon name="bell" size={16} style={{ color: '#f59e0b', flexShrink: 0 }} />
                <div style={{ minWidth: 0 }}>
                  <div
                    style={{
                      fontSize: '0.86rem',
                      fontWeight: 800,
                      color: 'var(--text-primary)',
                    }}
                  >
                    {isAdminMode ? 'ការជូនដំណឹង & សំណើ Print' : 'ការជូនដំណឹងរបស់គ្រូ'}
                  </div>
                  {isActingAsTeacher && (
                    <div style={{ fontSize: '0.67rem', fontWeight: 700, color: '#d97706' }}>
                      កំពុងមើលក្នុងនាម៖ {actorName}
                    </div>
                  )}
                </div>
              </div>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                {currentTab === 'notifications' && unreadNotifications.length > 0 && (
                  <button
                    type="button"
                    onClick={handleMarkAllRead}
                    style={{
                      padding: '0.2rem 0.48rem',
                      borderRadius: '7px',
                      borderWidth: '1px',
                      borderStyle: 'solid',
                      borderColor: 'rgba(16, 185, 129, 0.35)',
                      background: 'rgba(16, 185, 129, 0.1)',
                      color: '#059669',
                      fontSize: '0.68rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    អានទាំងអស់
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  style={{
                    width: '26px',
                    height: '26px',
                    padding: 0,
                    borderRadius: '7px',
                    borderWidth: '1px',
                    borderStyle: 'solid',
                    borderColor: 'var(--border-color)',
                    background: 'var(--modal-bg, var(--main-bg))',
                    color: 'var(--text-secondary)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                  }}
                >
                  <AppIcon name="x" size={13} />
                </button>
              </div>
            </div>

            {/* Tabs */}
            <div
              style={{
                padding: '0.45rem 0.7rem',
                borderBottomWidth: '1px',
                borderBottomStyle: 'solid',
                borderBottomColor: 'var(--border-color)',
                display: 'flex',
                gap: '0.3rem',
              }}
            >
              {isAdminMode ? (
                <>
                  <button
                    type="button"
                    onClick={() => setActiveTab('pending')}
                    style={{
                      flex: 1,
                      height: '28px',
                      borderRadius: '8px',
                      borderWidth: '1px',
                      borderStyle: 'solid',
                      borderColor:
                        currentTab === 'pending' ? '#f59e0b' : 'var(--border-color)',
                      background:
                        currentTab === 'pending'
                          ? 'rgba(245, 158, 11, 0.16)'
                          : 'var(--bg-secondary)',
                      color: currentTab === 'pending' ? '#b45309' : 'var(--text-secondary)',
                      fontSize: '0.73rem',
                      fontWeight: 800,
                      cursor: 'pointer',
                    }}
                  >
                    រង់ចាំ Print ({pendingList.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('notifications')}
                    style={{
                      flex: 1,
                      height: '28px',
                      borderRadius: '8px',
                      borderWidth: '1px',
                      borderStyle: 'solid',
                      borderColor:
                        currentTab === 'notifications' ? '#4f46e5' : 'var(--border-color)',
                      background:
                        currentTab === 'notifications'
                          ? 'rgba(99, 102, 241, 0.16)'
                          : 'var(--bg-secondary)',
                      color:
                        currentTab === 'notifications' ? '#4f46e5' : 'var(--text-secondary)',
                      fontSize: '0.73rem',
                      fontWeight: 800,
                      cursor: 'pointer',
                    }}
                  >
                    ជូនដំណឹង ({unreadNotifications.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('printed')}
                    style={{
                      flex: 1,
                      height: '28px',
                      borderRadius: '8px',
                      borderWidth: '1px',
                      borderStyle: 'solid',
                      borderColor:
                        currentTab === 'printed' ? '#10b981' : 'var(--border-color)',
                      background:
                        currentTab === 'printed'
                          ? 'rgba(16, 185, 129, 0.16)'
                          : 'var(--bg-secondary)',
                      color: currentTab === 'printed' ? '#059669' : 'var(--text-secondary)',
                      fontSize: '0.73rem',
                      fontWeight: 800,
                      cursor: 'pointer',
                    }}
                  >
                    Print រួច ({printedList.length})
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => setActiveTab('notifications')}
                    style={{
                      flex: 1,
                      height: '28px',
                      borderRadius: '8px',
                      borderWidth: '1px',
                      borderStyle: 'solid',
                      borderColor:
                        currentTab === 'notifications' ? '#4f46e5' : 'var(--border-color)',
                      background:
                        currentTab === 'notifications'
                          ? 'rgba(99, 102, 241, 0.16)'
                          : 'var(--bg-secondary)',
                      color:
                        currentTab === 'notifications' ? '#4f46e5' : 'var(--text-secondary)',
                      fontSize: '0.75rem',
                      fontWeight: 800,
                      cursor: 'pointer',
                    }}
                  >
                    ជូនដំណឹង ({unreadNotifications.length} ថ្មី)
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('my_prints')}
                    style={{
                      flex: 1,
                      height: '28px',
                      borderRadius: '8px',
                      borderWidth: '1px',
                      borderStyle: 'solid',
                      borderColor:
                        currentTab === 'my_prints' ? '#059669' : 'var(--border-color)',
                      background:
                        currentTab === 'my_prints'
                          ? 'rgba(16, 185, 129, 0.16)'
                          : 'var(--bg-secondary)',
                      color: currentTab === 'my_prints' ? '#059669' : 'var(--text-secondary)',
                      fontSize: '0.75rem',
                      fontWeight: 800,
                      cursor: 'pointer',
                    }}
                  >
                    សំណើ Print ខ្ញុំ ({myPrintRequests.length})
                  </button>
                </>
              )}
            </div>

            {/* Body List */}
            <div
              style={{
                flex: 1,
                overflowY: 'auto',
                padding: '0.6rem 0.72rem',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.48rem',
              }}
            >
              {currentTab === 'notifications' ? (
                notifications.length === 0 ? (
                  <div
                    style={{
                      padding: '1.8rem 0.8rem',
                      textAlign: 'center',
                      fontSize: '0.8rem',
                      color: 'var(--text-secondary)',
                    }}
                  >
                    មិនទាន់មានការជូនដំណឹងថ្មីទេ
                  </div>
                ) : (
                  notifications.map((n) => {
                    const isUnread = !n.readAt;
                    const badge = getNotifBadgeMeta(n.type);
                    return (
                      <div
                        key={n.id}
                        onClick={() => handleOpenNotification(n)}
                        style={{
                          padding: '0.58rem 0.7rem',
                          borderRadius: '11px',
                          borderWidth: '1px',
                          borderStyle: 'solid',
                          borderColor: isUnread
                            ? 'rgba(99, 102, 241, 0.36)'
                            : 'var(--border-color)',
                          background: isUnread
                            ? 'rgba(99, 102, 241, 0.08)'
                            : 'var(--bg-secondary)',
                          cursor: 'pointer',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '0.28rem',
                        }}
                      >
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: '0.4rem',
                          }}
                        >
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.32rem' }}>
                            {isUnread && (
                              <span
                                style={{
                                  width: '7px',
                                  height: '7px',
                                  borderRadius: '50%',
                                  background: '#ef4444',
                                  flexShrink: 0,
                                }}
                              />
                            )}
                            <span
                              style={{
                                fontSize: '0.65rem',
                                fontWeight: 800,
                                padding: '0.08rem 0.42rem',
                                borderRadius: '999px',
                                background: badge.bg,
                                color: badge.color,
                              }}
                            >
                              {badge.label}
                            </span>
                            <span style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                              {n.senderName}
                            </span>
                          </div>
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.32rem' }}>
                            <span style={{ fontSize: '0.66rem', color: 'var(--text-secondary)' }}>
                              {formatNotifTime(n.createdAt)}
                            </span>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                void deleteNotificationItem(effectiveParticipantId, n.id);
                              }}
                              title="លុបការជូនដំណឹង"
                              style={{
                                border: 'none',
                                background: 'transparent',
                                color: 'var(--text-secondary)',
                                cursor: 'pointer',
                                padding: '0.1rem',
                                display: 'inline-flex',
                                opacity: 0.7,
                              }}
                            >
                              <AppIcon name="x" size={12} />
                            </button>
                          </div>
                        </div>

                        <div
                          style={{
                            fontSize: '0.8rem',
                            fontWeight: isUnread ? 800 : 700,
                            color: 'var(--text-primary)',
                            lineHeight: 1.38,
                          }}
                        >
                          {n.title}
                        </div>
                        {n.body && (
                          <div
                            style={{
                              fontSize: '0.75rem',
                              color: 'var(--text-secondary)',
                              lineHeight: 1.4,
                              wordBreak: 'break-word',
                            }}
                          >
                            {n.body}
                          </div>
                        )}
                      </div>
                    );
                  })
                )
              ) : displayedPrints.length === 0 ? (
                <div
                  style={{
                    padding: '1.8rem 0.8rem',
                    textAlign: 'center',
                    fontSize: '0.8rem',
                    color: 'var(--text-secondary)',
                  }}
                >
                  {currentTab === 'pending'
                    ? 'មិនមានសំណើ Print កំពុងរង់ចាំទេ'
                    : currentTab === 'printed'
                    ? 'មិនទាន់មានសំណើដែលបាន Print រួចទេ'
                    : 'អ្នកមិនទាន់មានសំណើ Print Topic ទេ'}
                </div>
              ) : (
                displayedPrints.map((req) => {
                  const isPrinted = req.status === 'printed';
                  const href = buildTopicPostViewHref(
                    req.postCode,
                    req.postId,
                    req.externalUrl
                  );
                  const isExternal = /^https?:\/\//i.test(href);
                  const weekLabel =
                    WEEK_META.find((w) => w.key === req.weekKey)?.label || req.weekKey;
                  const threadKey = buildPrintRequestThreadKey(req.id);
                  const reqComments = commentThreads[threadKey] || [];

                  return (
                    <div
                      key={req.id}
                      style={{
                        padding: '0.58rem 0.68rem',
                        borderRadius: '11px',
                        borderWidth: '1px',
                        borderStyle: 'solid',
                        borderColor: isPrinted
                          ? 'rgba(16, 185, 129, 0.34)'
                          : 'rgba(245, 158, 11, 0.42)',
                        background: isPrinted
                          ? 'rgba(16, 185, 129, 0.06)'
                          : 'rgba(245, 158, 11, 0.08)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '0.32rem',
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '0.4rem',
                          flexWrap: 'wrap',
                        }}
                      >
                        <span
                          style={{
                            fontSize: '0.77rem',
                            fontWeight: 800,
                            color: 'var(--text-primary)',
                          }}
                        >
                          {req.teacherName || 'គ្រូបង្រៀន'}
                        </span>
                        <span
                          style={{
                            fontSize: '0.67rem',
                            fontWeight: 700,
                            color: 'var(--text-secondary)',
                          }}
                        >
                          {req.monthKey} • {weekLabel}
                        </span>
                      </div>

                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'flex-start',
                          gap: '0.35rem',
                          flexWrap: 'wrap',
                        }}
                      >
                        {href && (
                          <a
                            href={href}
                            target="_blank"
                            rel="noopener noreferrer"
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.2rem',
                              padding: '0.08rem 0.42rem',
                              borderRadius: '6px',
                              background: 'rgba(59, 130, 246, 0.14)',
                              color: '#2563eb',
                              fontSize: '0.7rem',
                              fontWeight: 800,
                              textDecoration: 'none',
                              flexShrink: 0,
                            }}
                          >
                            <span>{isExternal ? 'បើកលីង' : `#${req.postCode || req.postId}`}</span>
                            <AppIcon name="external-link" size={10} />
                          </a>
                        )}
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div
                            style={{
                              fontSize: '0.78rem',
                              fontWeight: 700,
                              color: 'var(--text-primary)',
                              lineHeight: 1.35,
                              wordBreak: 'break-word',
                            }}
                          >
                            {req.topicTitle}
                          </div>
                          {req.lessonSubtitle && (
                            <div style={{ fontSize: '0.71rem', fontWeight: 600, color: '#4f46e5' }}>
                              ↳ {req.lessonSubtitle}
                            </div>
                          )}
                        </div>
                      </div>

                      {req.attachments && req.attachments.length > 0 && (
                        <TopicAttachmentChips
                          attachments={req.attachments}
                          compact
                          onOpenAttachment={(idx) =>
                            setViewerState({
                              attachments: req.attachments,
                              index: idx,
                              title: `${req.teacherName || 'គ្រូបង្រៀន'} • ${req.topicTitle}`,
                            })
                          }
                        />
                      )}

                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '0.35rem',
                          flexWrap: 'wrap',
                          fontSize: '0.69rem',
                          color: 'var(--text-secondary)',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.28rem', flexWrap: 'wrap' }}>
                          <span
                            style={{
                              padding: '0.06rem 0.36rem',
                              borderRadius: '5px',
                              background: 'rgba(59, 130, 246, 0.12)',
                              color: '#2563eb',
                              fontWeight: 800,
                            }}
                          >
                            {req.copies} ច្បាប់
                          </span>
                          {req.className && <span>{req.className}</span>}
                          {req.neededDate && <span>• {formatDateToDMY(req.neededDate)}</span>}
                        </div>

                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                          <CommentThreadButton
                            threadKey={threadKey}
                            title={`មតិលើសំណើ Print៖ ${req.topicTitle}`}
                            subtitle={`${req.teacherName || 'គ្រូបង្រៀន'} • ${req.copies} ច្បាប់`}
                            actorId={effectiveParticipantId}
                            actorName={actorName}
                            actorRole={role}
                            notifyRecipientId={
                              isAdminMode ? req.teacherId : ADMIN_PARTICIPANT_ID
                            }
                            notifyHref={
                              isAdminMode
                                ? '/dashboard'
                                : `/dashboard/teacher-tracking?month=${req.monthKey}`
                            }
                            prefetchedComments={reqComments}
                            compact
                          />

                          {isAdminMode ? (
                            <button
                              type="button"
                              disabled={busyId === req.id}
                              onClick={() => handleToggleStatus(req)}
                              style={{
                                height: '24px',
                                padding: '0 0.52rem',
                                borderRadius: '999px',
                                borderWidth: '1px',
                                borderStyle: 'solid',
                                borderColor: isPrinted
                                  ? '#10b981'
                                  : 'rgba(217, 119, 6, 0.5)',
                                background: isPrinted
                                  ? '#10b981'
                                  : 'rgba(245, 158, 11, 0.18)',
                                color: isPrinted ? '#ffffff' : '#b45309',
                                fontSize: '0.69rem',
                                fontWeight: 800,
                                cursor: busyId === req.id ? 'wait' : 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '0.2rem',
                              }}
                            >
                              {isPrinted && <AppIcon name="check" size={11} strokeWidth={2.8} />}
                              <span>{isPrinted ? 'Print រួច' : 'Print រួច?'}</span>
                            </button>
                          ) : (
                            <span
                              style={{
                                padding: '0.1rem 0.45rem',
                                borderRadius: '999px',
                                background: isPrinted
                                  ? 'rgba(16, 185, 129, 0.16)'
                                  : 'rgba(245, 158, 11, 0.18)',
                                color: isPrinted ? '#059669' : '#b45309',
                                fontSize: '0.68rem',
                                fontWeight: 800,
                              }}
                            >
                              {isPrinted ? 'Print រួច' : 'រង់ចាំ Print'}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Footer */}
            <div
              style={{
                padding: '0.5rem 0.8rem',
                borderTopWidth: '1px',
                borderTopStyle: 'solid',
                borderTopColor: 'var(--border-color)',
                background: 'var(--bg-secondary)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '0.5rem',
              }}
            >
              <button
                type="button"
                onClick={() => {
                  setIsOpen(false);
                  dispatchOpenMessenger();
                }}
                style={{
                  border: 'none',
                  background: 'transparent',
                  color: '#4f46e5',
                  fontSize: '0.75rem',
                  fontWeight: 800,
                  cursor: 'pointer',
                  padding: 0,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.3rem',
                }}
              >
                <span>បើកប្រអប់សារ</span>
                <AppIcon name="chevron-right" size={13} />
              </button>

              {isAdminMode && (
                <Link
                  href="/dashboard/teacher-tracking"
                  onClick={() => setIsOpen(false)}
                  style={{
                    fontSize: '0.74rem',
                    fontWeight: 700,
                    color: '#2563eb',
                    textDecoration: 'none',
                  }}
                >
                  ទំព័រតាមដានគ្រូ →
                </Link>
              )}
            </div>
          </div>,
          document.body
        )}

      <TopicAttachmentViewerModal
        isOpen={Boolean(viewerState)}
        attachments={viewerState?.attachments || []}
        initialIndex={viewerState?.index || 0}
        title={viewerState?.title}
        onClose={() => setViewerState(null)}
      />
    </>
  );
}

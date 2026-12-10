"use client";

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { AppIcon } from '@/components/AppIcons';
import { topicPrintRequestService } from '@/services/db';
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
  actorName?: string;
  variant?: 'desktop-bar' | 'top-header' | 'mobile-header';
}

export default function TopicPrintBellMenu({
  visible,
  actorName = 'Admin',
  variant = 'desktop-bar',
}: TopicPrintBellMenuProps) {
  const [requests, setRequests] = useState<TopicPrintRequest[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'pending' | 'printed'>('pending');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [viewerState, setViewerState] = useState<{
    attachments: TopicPrintAttachment[];
    index: number;
    title: string;
  } | null>(null);
  const [mounted, setMounted] = useState(false);
  const [anchorRect, setAnchorRect] = useState<{
    top: number;
    right: number;
    left?: number;
    isMobile: boolean;
  } | null>(null);

  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  useBackClose(isOpen, () => setIsOpen(false), 'topic-print-bell-menu');

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!visible) {
      setRequests([]);
      setIsOpen(false);
      return;
    }

    const unsub = topicPrintRequestService.subscribeAll((list) => {
      setRequests(filterTopicPrintRequests(list, { status: 'all' }));
    });
    return () => unsub();
  }, [visible]);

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
    const popoverWidth = Math.min(400, vw - 24);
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

  if (!visible) return null;

  const displayed = activeTab === 'pending' ? pendingList : printedList;

  const triggerClass =
    variant === 'mobile-header'
      ? 'mobile-header-icon-btn'
      : variant === 'top-header'
      ? 'theme-toggle-btn'
      : 'desktop-utility-icon-btn';

  const handleToggleStatus = async (req: TopicPrintRequest) => {
    if (busyId === req.id) return;
    setBusyId(req.id);
    try {
      await topicPrintRequestService.update(
        req.id,
        buildTogglePrintStatusPatch(req.status, actorName)
      );
    } catch (err) {
      console.error('Failed to toggle print status from bell menu:', err);
    } finally {
      setBusyId(null);
    }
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
        aria-label="សំណើ Print Topic ពីគ្រូ"
        aria-expanded={isOpen}
        title={
          pendingList.length > 0
            ? `មានសំណើ Print Topic ចំនួន ${pendingList.length} កំពុងរង់ចាំ`
            : 'សំណើ Print Topic ពីគ្រូ'
        }
      >
        <AppIcon
          name="bell"
          size={variant === 'top-header' ? 19 : 16}
          style={{ color: pendingList.length > 0 ? '#f59e0b' : 'currentColor' }}
        />
        {pendingList.length > 0 && (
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
            {pendingList.length > 99 ? '99+' : pendingList.length}
          </span>
        )}
      </button>

      {isOpen &&
        mounted &&
        anchorRect &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={popoverRef}
            role="dialog"
            aria-label="បញ្ជីជូនដំណឹង Print Topic"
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
                    width: 'min(400px, calc(100vw - 24px))',
                    maxHeight: '72vh',
                  }),
              zIndex: 10450,
              background: 'var(--modal-bg, var(--card-bg, var(--bg-primary)))',
              border: '1px solid var(--border-color)',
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
                borderBottom: '1px solid var(--border-color)',
                background: 'var(--bg-secondary)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '0.5rem',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                <AppIcon name="printer" size={16} style={{ color: '#2563eb' }} />
                <span
                  style={{
                    fontSize: '0.86rem',
                    fontWeight: 800,
                    color: 'var(--text-primary)',
                  }}
                >
                  សំណើ Print Topic
                </span>
              </div>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                style={{
                  width: '26px',
                  height: '26px',
                  padding: 0,
                  borderRadius: '7px',
                  border: '1px solid var(--border-color)',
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

            {/* Tabs */}
            <div
              style={{
                padding: '0.45rem 0.75rem',
                borderBottom: '1px solid var(--border-color)',
                display: 'flex',
                gap: '0.35rem',
              }}
            >
              <button
                type="button"
                onClick={() => setActiveTab('pending')}
                style={{
                  flex: 1,
                  height: '28px',
                  borderRadius: '8px',
                  border:
                    activeTab === 'pending'
                      ? '1px solid #f59e0b'
                      : '1px solid var(--border-color)',
                  background:
                    activeTab === 'pending'
                      ? 'rgba(245, 158, 11, 0.16)'
                      : 'var(--bg-secondary)',
                  color: activeTab === 'pending' ? '#b45309' : 'var(--text-secondary)',
                  fontSize: '0.75rem',
                  fontWeight: 800,
                  cursor: 'pointer',
                }}
              >
                រង់ចាំ ({pendingList.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('printed')}
                style={{
                  flex: 1,
                  height: '28px',
                  borderRadius: '8px',
                  border:
                    activeTab === 'printed'
                      ? '1px solid #10b981'
                      : '1px solid var(--border-color)',
                  background:
                    activeTab === 'printed'
                      ? 'rgba(16, 185, 129, 0.16)'
                      : 'var(--bg-secondary)',
                  color: activeTab === 'printed' ? '#059669' : 'var(--text-secondary)',
                  fontSize: '0.75rem',
                  fontWeight: 800,
                  cursor: 'pointer',
                }}
              >
                Print រួច ({printedList.length})
              </button>
            </div>

            {/* List */}
            <div
              style={{
                flex: 1,
                overflowY: 'auto',
                padding: '0.55rem',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.45rem',
              }}
            >
              {displayed.length === 0 ? (
                <div
                  style={{
                    padding: '1.5rem 0.75rem',
                    textAlign: 'center',
                    fontSize: '0.8rem',
                    color: 'var(--text-secondary)',
                  }}
                >
                  {activeTab === 'pending'
                    ? 'មិនមានសំណើ Print Topic កំពុងរង់ចាំទេ។'
                    : 'មិនទាន់មានប្រវត្តិ Print រួចទេ។'}
                </div>
              ) : (
                displayed.map((req) => {
                  const isPrinted = req.status === 'printed';
                  const href = buildTopicPostViewHref(req.postCode, req.postId, req.externalUrl);
                  const isExternal = /^https?:\/\//i.test(href);
                  const weekLabel =
                    WEEK_META.find((w) => w.key === req.weekKey)?.label || req.weekKey;

                  return (
                    <div
                      key={req.id}
                      style={{
                        padding: '0.55rem 0.65rem',
                        borderRadius: '10px',
                        background: 'var(--bg-secondary)',
                        border: isPrinted
                          ? '1px solid rgba(16, 185, 129, 0.32)'
                          : '1px solid rgba(245, 158, 11, 0.35)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '0.3rem',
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
                        <span
                          style={{
                            fontSize: '0.76rem',
                            fontWeight: 800,
                            color: 'var(--text-primary)',
                          }}
                        >
                          {req.teacherName || 'គ្រូបង្រៀន'}
                        </span>
                        <span
                          style={{
                            fontSize: '0.67rem',
                            fontWeight: 600,
                            color: 'var(--text-secondary)',
                          }}
                        >
                          {weekLabel} ({req.monthKey})
                        </span>
                      </div>

                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'flex-start',
                          gap: '0.32rem',
                          flexWrap: 'wrap',
                        }}
                      >
                        {href && (
                          <a
                            href={href}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() => setIsOpen(false)}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.2rem',
                              padding: '0.08rem 0.38rem',
                              borderRadius: '6px',
                              background: 'rgba(59, 130, 246, 0.14)',
                              color: '#2563eb',
                              fontSize: '0.7rem',
                              fontWeight: 800,
                              textDecoration: 'none',
                              flexShrink: 0,
                            }}
                            title="ចុចបើកលីងក្នុង Tab ថ្មី"
                          >
                            <span>{isExternal ? 'បើកលីង' : `#${req.postCode || req.postId}`}</span>
                            <AppIcon name="external-link" size={10} />
                          </a>
                        )}
                        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '0.12rem' }}>
                          <span
                            style={{
                              fontSize: '0.78rem',
                              fontWeight: 700,
                              color: 'var(--text-primary)',
                              lineHeight: 1.35,
                              wordBreak: 'break-word',
                            }}
                          >
                            {req.topicTitle}
                          </span>
                          {req.lessonSubtitle && (
                            <span
                              style={{
                                fontSize: '0.72rem',
                                fontWeight: 600,
                                color: '#4f46e5',
                                lineHeight: 1.32,
                                wordBreak: 'break-word',
                              }}
                            >
                              ↳ {req.lessonSubtitle}
                            </span>
                          )}
                        </div>
                      </div>

                      {req.attachments && req.attachments.length > 0 && (
                        <TopicAttachmentChips
                          attachments={req.attachments}
                          compact={true}
                          onOpenAttachment={(idx) => {
                            setIsOpen(false);
                            setViewerState({
                              attachments: req.attachments,
                              index: idx,
                              title: `${req.teacherName || 'គ្រូបង្រៀន'} • ${req.topicTitle}`,
                            });
                          }}
                        />
                      )}

                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '0.35rem',
                          flexWrap: 'wrap',
                        }}
                      >
                        <div
                          style={{
                            fontSize: '0.69rem',
                            color: 'var(--text-secondary)',
                            display: 'flex',
                            gap: '0.3rem',
                            flexWrap: 'wrap',
                          }}
                        >
                          <strong style={{ color: '#2563eb' }}>{req.copies} ច្បាប់</strong>
                          {req.className && <span>• {req.className}</span>}
                          {req.neededDate && <span>• {formatDateToDMY(req.neededDate)}</span>}
                          {req.printNote && <span>• {req.printNote}</span>}
                        </div>

                        <button
                          type="button"
                          disabled={busyId === req.id}
                          onClick={() => handleToggleStatus(req)}
                          style={{
                            height: '24px',
                            padding: '0 0.52rem',
                            borderRadius: '999px',
                            border: isPrinted
                              ? '1px solid #10b981'
                              : '1px solid rgba(217, 119, 6, 0.45)',
                            background: isPrinted ? '#10b981' : 'rgba(245, 158, 11, 0.16)',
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
                          <span>{isPrinted ? 'Print រួច' : '✓ Print រួច'}</span>
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Footer */}
            <div
              style={{
                padding: '0.55rem 0.75rem',
                borderTop: '1px solid var(--border-color)',
                background: 'var(--bg-secondary)',
                textAlign: 'center',
              }}
            >
              <Link
                href="/dashboard/teacher-tracking"
                onClick={() => setIsOpen(false)}
                style={{
                  fontSize: '0.78rem',
                  fontWeight: 800,
                  color: '#2563eb',
                  textDecoration: 'none',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.28rem',
                }}
              >
                <span>ទៅកាន់ទំព័រតាមដានប្រចាំសប្តាហ៍</span>
                <AppIcon name="chevron-right" size={14} />
              </Link>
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

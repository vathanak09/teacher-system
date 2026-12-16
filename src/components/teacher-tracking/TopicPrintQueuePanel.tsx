"use client";

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { AppIcon } from '@/components/AppIcons';
import { settingsService, topicPrintRequestService } from '@/services/db';
import {
  ADMIN_PARTICIPANT_ID,
  CommentThreadsMap,
  buildPrintRequestThreadKey,
  sendAppNotification,
  subscribeAllCommentThreads,
} from '@/services/db/communicationService';
import CommentThreadButton from '@/components/communication/CommentThreadPopover';
import { formatDateToDMY } from '@/utils/dateFormatter';
import { WEEK_META } from './trackingModel';
import {
  DEFAULT_TOPIC_PRINT_DRIVE_FOLDER_ID,
  TOPIC_PRINT_DRIVE_SETTINGS_DOC_ID,
  TopicPrintAttachment,
  TopicPrintDriveConfig,
  TopicPrintRequest,
  buildTogglePrintStatusPatch,
  buildTopicPostViewHref,
} from './topicPrintModel';
import { TopicAttachmentChips, TopicAttachmentViewerModal } from './TopicAttachmentViewerModal';
import TopicPrintDriveSetupModal from './TopicPrintDriveSetupModal';

export interface TopicPrintQueuePanelProps {
  requests: TopicPrintRequest[];
  monthKey?: string;
  actorName?: string;
  title?: string;
  showTrackingPageLink?: boolean;
}

type QueueFilterTab = 'pending' | 'printed' | 'all';

export default function TopicPrintQueuePanel({
  requests,
  monthKey,
  actorName = 'Admin',
  title = 'បញ្ជីសំណើ Print Topic ពីគ្រូ',
  showTrackingPageLink = false,
}: TopicPrintQueuePanelProps) {
  const scopedRequests = useMemo(() => {
    if (!monthKey) return requests;
    return requests.filter((r) => r.monthKey === monthKey);
  }, [requests, monthKey]);

  const pendingList = useMemo(
    () => scopedRequests.filter((r) => r.status === 'pending'),
    [scopedRequests]
  );
  const printedList = useMemo(
    () => scopedRequests.filter((r) => r.status === 'printed'),
    [scopedRequests]
  );

  const [tab, setTab] = useState<QueueFilterTab>('pending');
  const [expanded, setExpanded] = useState(pendingList.length > 0);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [commentThreads, setCommentThreads] = useState<CommentThreadsMap>({});
  const [driveConfig, setDriveConfig] = useState<TopicPrintDriveConfig | null>(null);
  const [showDriveSetup, setShowDriveSetup] = useState(false);
  const [viewerState, setViewerState] = useState<{
    attachments: TopicPrintAttachment[];
    index: number;
    title: string;
  } | null>(null);

  useEffect(() => {
    const unsub = settingsService.subscribeOne(TOPIC_PRINT_DRIVE_SETTINGS_DOC_ID, (docData) => {
      if (docData && typeof docData === 'object') {
        setDriveConfig({
          scriptUrl: String(docData.scriptUrl || '').trim(),
          secretToken: String(docData.secretToken || '').trim(),
          folderId: String(docData.folderId || DEFAULT_TOPIC_PRINT_DRIVE_FOLDER_ID).trim(),
          updatedAt: docData.updatedAt,
          updatedByName: docData.updatedByName,
        });
      } else {
        setDriveConfig(null);
      }
    });
    const unsubComments = subscribeAllCommentThreads((map) => {
      setCommentThreads(map);
    });
    return () => {
      unsub();
      unsubComments();
    };
  }, []);

  // Auto-open when new pending print requests arrive
  useEffect(() => {
    if (pendingList.length > 0) {
      setExpanded(true);
      if (tab === 'printed' && printedList.length === 0) {
        setTab('pending');
      }
    }
  }, [pendingList.length, printedList.length, tab]);

  if (scopedRequests.length === 0) return null;

  const displayedList =
    tab === 'pending'
      ? pendingList
      : tab === 'printed'
      ? printedList
      : scopedRequests;

  const handleToggleStatus = async (req: TopicPrintRequest) => {
    if (busyId === req.id) return;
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
              ? `សំណើ Print ត្រូវបាន Print រួច`
              : `សំណើ Print ត្រូវបានប្តូរមក រង់ចាំ វិញ`,
          body: `${req.topicTitle}${req.copies ? ` (${req.copies} ច្បាប់)` : ''}${req.className ? ` • ${req.className}` : ''}`,
          senderName: actorName,
          senderRole: 'admin',
          href: '/dashboard',
        });
      }
    } catch (err) {
      console.error('Failed to update print request status:', err);
    } finally {
      setBusyId(null);
    }
  };

  const hasPending = pendingList.length > 0;

  return (
    <div
      className="glass-panel no-print"
      style={{
        padding: '0.8rem 1rem',
        borderRadius: '16px',
        border: hasPending
          ? '1px solid rgba(245, 158, 11, 0.42)'
          : '1px solid rgba(16, 185, 129, 0.35)',
        borderTop: hasPending ? '3.5px solid #f59e0b' : '3.5px solid #10b981',
        background: hasPending
          ? 'linear-gradient(135deg, rgba(245, 158, 11, 0.09) 0%, var(--card-bg) 100%)'
          : 'linear-gradient(135deg, rgba(16, 185, 129, 0.08) 0%, var(--card-bg) 100%)',
        display: 'flex',
        flexDirection: 'column',
        gap: '0.7rem',
      }}
    >
      {/* Top Bar */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.65rem',
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', minWidth: 0 }}>
          <div
            style={{
              width: '32px',
              height: '32px',
              borderRadius: '9px',
              background: hasPending ? 'rgba(245, 158, 11, 0.16)' : 'rgba(16, 185, 129, 0.16)',
              color: hasPending ? '#d97706' : '#059669',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <AppIcon name="printer" size={16} />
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
              <span
                style={{
                  fontSize: '0.92rem',
                  fontWeight: 800,
                  color: 'var(--text-primary)',
                }}
              >
                {title}
              </span>
              {pendingList.length > 0 ? (
                <span
                  style={{
                    padding: '0.1rem 0.5rem',
                    borderRadius: '999px',
                    background: '#f59e0b',
                    color: '#ffffff',
                    fontSize: '0.72rem',
                    fontWeight: 800,
                  }}
                >
                  រង់ចាំ {pendingList.length}
                </span>
              ) : (
                <span
                  style={{
                    padding: '0.1rem 0.5rem',
                    borderRadius: '999px',
                    background: 'rgba(16, 185, 129, 0.16)',
                    color: '#059669',
                    fontSize: '0.72rem',
                    fontWeight: 800,
                  }}
                >
                  Print រួចទាំងអស់ ({printedList.length})
                </span>
              )}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
          <a
            href={`https://drive.google.com/drive/folders/${driveConfig?.folderId || DEFAULT_TOPIC_PRINT_DRIVE_FOLDER_ID}`}
            target="_blank"
            rel="noopener noreferrer"
            style={{
              height: '28px',
              padding: '0 0.58rem',
              borderRadius: '8px',
              border: '1px solid var(--border-color)',
              background: 'var(--bg-secondary)',
              color: '#059669',
              fontSize: '0.73rem',
              fontWeight: 700,
              textDecoration: 'none',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.25rem',
            }}
            title="បើក Folder Google Drive"
          >
            <AppIcon name="folder" size={13} />
            <span>Drive Folder</span>
          </a>
          <button
            type="button"
            onClick={() => setShowDriveSetup(true)}
            style={{
              height: '28px',
              padding: '0 0.58rem',
              borderRadius: '8px',
              border: driveConfig?.scriptUrl
                ? '1px solid rgba(16, 185, 129, 0.4)'
                : '1px solid rgba(245, 158, 11, 0.45)',
              background: driveConfig?.scriptUrl
                ? 'rgba(16, 185, 129, 0.1)'
                : 'rgba(245, 158, 11, 0.12)',
              color: driveConfig?.scriptUrl ? '#059669' : '#b45309',
              fontSize: '0.73rem',
              fontWeight: 700,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.25rem',
            }}
            title="កំណត់ការភ្ជាប់ Google Drive Upload"
          >
            <AppIcon name="sliders" size={12} />
            <span>{driveConfig?.scriptUrl ? 'Drive ✓' : 'ភ្ជាប់ Drive'}</span>
          </button>
          {showTrackingPageLink && (
            <Link
              href="/dashboard/teacher-tracking"
              style={{
                padding: '0.28rem 0.62rem',
                borderRadius: '8px',
                border: '1px solid var(--border-color)',
                background: 'var(--bg-secondary)',
                color: '#2563eb',
                fontSize: '0.75rem',
                fontWeight: 700,
                textDecoration: 'none',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.25rem',
              }}
            >
              <span>តារាងតាមដានសប្តាហ៍</span>
              <AppIcon name="chevron-right" size={13} />
            </Link>
          )}
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            style={{
              height: '28px',
              padding: '0 0.62rem',
              borderRadius: '8px',
              border: '1px solid var(--border-color)',
              background: 'var(--bg-secondary)',
              color: 'var(--text-primary)',
              fontSize: '0.75rem',
              fontWeight: 700,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.25rem',
            }}
          >
            <span>{expanded ? 'បង្រួម' : `បើកមើល (${scopedRequests.length})`}</span>
            <AppIcon
              name="chevron-down"
              size={13}
              style={{
                transform: expanded ? 'rotate(180deg)' : 'none',
                transition: 'transform 0.15s ease',
              }}
            />
          </button>
        </div>
      </div>

      {expanded && (
        <>
          {/* Filter Tabs */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
            {(
              [
                { id: 'pending', label: `រង់ចាំ Print (${pendingList.length})` },
                { id: 'printed', label: `Print រួច (${printedList.length})` },
                { id: 'all', label: `ទាំងអស់ (${scopedRequests.length})` },
              ] as const
            ).map((t) => {
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  style={{
                    height: '28px',
                    padding: '0 0.68rem',
                    borderRadius: '8px',
                    border: active ? '1px solid #2563eb' : '1px solid var(--border-color)',
                    background: active ? '#2563eb' : 'var(--bg-secondary)',
                    color: active ? '#ffffff' : 'var(--text-secondary)',
                    fontSize: '0.75rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  {t.label}
                </button>
              );
            })}
          </div>

          {displayedList.length === 0 ? (
            <div
              style={{
                padding: '0.8rem',
                textAlign: 'center',
                fontSize: '0.78rem',
                color: 'var(--text-secondary)',
                background: 'var(--bg-secondary)',
                borderRadius: '10px',
              }}
            >
              {tab === 'pending'
                ? 'គ្មានសំណើរង់ចាំ Print ទេ។'
                : 'មិនទាន់មានទិន្នន័យក្នុងផ្នែកនេះទេ។'}
            </div>
          ) : (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(290px, 1fr))',
                gap: '0.55rem',
              }}
            >
              {displayedList.map((req) => {
                const isPrinted = req.status === 'printed';
                const href = buildTopicPostViewHref(req.postCode, req.postId, req.externalUrl);
                const isExternal = /^https?:\/\//i.test(href);
                const weekLabel =
                  WEEK_META.find((w) => w.key === req.weekKey)?.label || req.weekKey;

                return (
                  <div
                    key={req.id}
                    style={{
                      padding: '0.62rem 0.72rem',
                      borderRadius: '11px',
                      background: 'var(--bg-secondary)',
                      border: isPrinted
                        ? '1px solid rgba(16, 185, 129, 0.32)'
                        : '1px solid rgba(245, 158, 11, 0.36)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '0.38rem',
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
                          fontSize: '0.68rem',
                          fontWeight: 700,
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
                            gap: '0.22rem',
                            padding: '0.1rem 0.44rem',
                            borderRadius: '6px',
                            background: 'rgba(59, 130, 246, 0.14)',
                            color: '#2563eb',
                            fontSize: '0.72rem',
                            fontWeight: 800,
                            textDecoration: 'none',
                            flexShrink: 0,
                          }}
                          title="ចុចដើម្បីបើកលីងក្នុង Tab ថ្មី"
                        >
                          <span>{isExternal ? 'បើកលីង' : `#${req.postCode || req.postId}`}</span>
                          <AppIcon name="external-link" size={11} />
                        </a>
                      )}
                      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '0.12rem' }}>
                        <span
                          style={{
                            fontSize: '0.8rem',
                            fontWeight: 700,
                            color: 'var(--text-primary)',
                            lineHeight: 1.38,
                            wordBreak: 'break-word',
                          }}
                        >
                          {req.topicTitle}
                        </span>
                        {req.lessonSubtitle && (
                          <span
                            style={{
                              fontSize: '0.73rem',
                              fontWeight: 600,
                              color: '#4f46e5',
                              lineHeight: 1.35,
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
                        gap: '0.4rem',
                        flexWrap: 'wrap',
                        marginTop: '0.1rem',
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '0.3rem',
                          flexWrap: 'wrap',
                          fontSize: '0.7rem',
                          color: 'var(--text-secondary)',
                        }}
                      >
                        <span
                          style={{
                            padding: '0.08rem 0.4rem',
                            borderRadius: '6px',
                            background: 'rgba(59, 130, 246, 0.1)',
                            color: '#2563eb',
                            fontWeight: 800,
                          }}
                        >
                          {req.copies} ច្បាប់
                        </span>
                        {req.className && <span>{req.className}</span>}
                        {req.neededDate && <span>• {formatDateToDMY(req.neededDate)}</span>}
                        {req.printNote && <span>• {req.printNote}</span>}
                      </div>

                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
                        <CommentThreadButton
                          threadKey={buildPrintRequestThreadKey(req.id)}
                          title={`មតិលើសំណើ Print៖ ${req.topicTitle}`}
                          subtitle={`${req.teacherName || 'គ្រូបង្រៀន'} • ${req.copies} ច្បាប់${req.className ? ` • ${req.className}` : ''}`}
                          actorId={ADMIN_PARTICIPANT_ID}
                          actorName={actorName}
                          actorRole="admin"
                          notifyRecipientId={req.teacherId}
                          notifyTitle={`Admin បាន Comment លើសំណើ Print៖ ${req.topicTitle}`}
                          notifyHref="/dashboard"
                          prefetchedComments={commentThreads[buildPrintRequestThreadKey(req.id)] || []}
                          compact
                        />

                        <button
                          type="button"
                          disabled={busyId === req.id}
                          onClick={() => handleToggleStatus(req)}
                          style={{
                            height: '26px',
                            padding: '0 0.62rem',
                            borderRadius: '999px',
                            border: isPrinted
                              ? '1px solid #10b981'
                              : '1px solid rgba(217, 119, 6, 0.5)',
                            background: isPrinted ? '#10b981' : 'rgba(245, 158, 11, 0.18)',
                            color: isPrinted ? '#ffffff' : '#b45309',
                            fontSize: '0.72rem',
                            fontWeight: 800,
                            cursor: busyId === req.id ? 'wait' : 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.24rem',
                            whiteSpace: 'nowrap',
                          }}
                          title={
                            isPrinted ? 'ចុចដើម្បីប្តូរមក រង់ចាំ វិញ' : 'ចុចប្តូរស្ថានភាពទៅ Print រួច'
                          }
                        >
                          {isPrinted && <AppIcon name="check" size={12} strokeWidth={2.8} />}
                          <span>{isPrinted ? 'Print រួច' : 'រង់ចាំ → Print រួច'}</span>
                        </button>
                      </div>
                    </div>

                    {(() => {
                      const reqComments = commentThreads[buildPrintRequestThreadKey(req.id)] || [];
                      const lastC = reqComments.length > 0 ? reqComments[reqComments.length - 1] : null;
                      if (!lastC) return null;
                      return (
                        <div
                          style={{
                            fontSize: '0.72rem',
                            lineHeight: 1.4,
                            padding: '0.28rem 0.5rem',
                            borderRadius: '7px',
                            background:
                              lastC.authorRole === 'admin'
                                ? 'rgba(99, 102, 241, 0.08)'
                                : 'rgba(14, 165, 233, 0.08)',
                            borderWidth: '1px',
                            borderStyle: 'solid',
                            borderColor:
                              lastC.authorRole === 'admin'
                                ? 'rgba(99, 102, 241, 0.22)'
                                : 'rgba(14, 165, 233, 0.22)',
                            color: 'var(--text-primary)',
                          }}
                        >
                          <strong
                            style={{
                              color: lastC.authorRole === 'admin' ? '#4f46e5' : '#0284c7',
                              marginRight: '0.28rem',
                            }}
                          >
                            {lastC.authorRole === 'admin' ? 'Admin' : lastC.authorName}៖
                          </strong>
                          <span>{lastC.text}</span>
                        </div>
                      );
                    })()}
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      <TopicAttachmentViewerModal
        isOpen={Boolean(viewerState)}
        attachments={viewerState?.attachments || []}
        initialIndex={viewerState?.index || 0}
        title={viewerState?.title}
        onClose={() => setViewerState(null)}
      />

      <TopicPrintDriveSetupModal
        isOpen={showDriveSetup}
        config={driveConfig}
        currentUserName={actorName}
        onClose={() => setShowDriveSetup(false)}
        onSaved={(next) => setDriveConfig(next)}
      />
    </div>
  );
}

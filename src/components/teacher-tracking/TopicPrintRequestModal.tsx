"use client";

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { AppIcon } from '@/components/AppIcons';
import CustomDatePicker from '@/components/CustomDatePicker';
import { useConfirm } from '@/components/ConfirmDialog';
import { hasSavedPrintPages } from '@/components/print-doc/printDocTypes';
import {
  lessonService,
  methodologyService,
  settingsService,
  topicPrintRequestService,
} from '@/services/db';
import {
  ADMIN_PARTICIPANT_ID,
  CommentThreadsMap,
  CommRole,
  buildPrintRequestThreadKey,
  sendAppNotification,
} from '@/services/db/communicationService';
import CommentThreadButton from '@/components/communication/CommentThreadPopover';
import { formatDateToDMY } from '@/utils/dateFormatter';
import { useBackClose } from '@/utils/useBackClose';
import type { WeekKey } from './trackingModel';
import {
  CatalogPostOption,
  DEFAULT_TOPIC_PRINT_DRIVE_FOLDER_ID,
  TOPIC_PRINT_DRIVE_SETTINGS_DOC_ID,
  TeacherClassCopyOption,
  TopicPrintAttachment,
  TopicPrintDriveConfig,
  TopicPrintRequest,
  buildTogglePrintStatusPatch,
  buildTopicAttachmentFileName,
  buildTopicPostViewHref,
  buildTopicPrintRequestPayload,
  computeDefaultCopiesForClass,
  formatFileSizeCompact,
  getAttachmentFileTypeMeta,
  isExternalHttpUrl,
  matchCatalogPosts,
  normalizePostCodeInput,
} from './topicPrintModel';
import { TopicAttachmentChips, TopicAttachmentViewerModal } from './TopicAttachmentViewerModal';
import TopicPrintDriveSetupModal from './TopicPrintDriveSetupModal';

const PRINT_NOTE_PRESETS = ['ស-ខ្មៅ', 'ពណ៌', 'សងខាង', 'កិបសៀវភៅ'];

let cachedCatalogPosts: CatalogPostOption[] | null = null;
let cachedCatalogTimestamp = 0;
let inFlightCatalogPromise: Promise<CatalogPostOption[]> | null = null;
const CATALOG_CACHE_TTL_MS = 60_000;

export async function loadCatalogPosts(): Promise<CatalogPostOption[]> {
  const now = Date.now();
  if (cachedCatalogPosts && now - cachedCatalogTimestamp < CATALOG_CACHE_TTL_MS) {
    return cachedCatalogPosts;
  }
  if (inFlightCatalogPromise) {
    return inFlightCatalogPromise;
  }

  inFlightCatalogPromise = Promise.all([
    lessonService.getAll().catch(() => []),
    methodologyService.getAll().catch(() => []),
  ])
    .then(([lessons, methodologies]) => {
      const merged: CatalogPostOption[] = [];
      for (const item of Array.isArray(lessons) ? lessons : []) {
        if (!item || typeof item !== 'object') continue;
        merged.push({
          id: String(item.id || '').trim(),
          postCode: normalizePostCodeInput(String(item.postCode || '')),
          title: String(item.title || '').trim() || 'មេរៀនគ្មានចំណងជើង',
          collectionName: 'lessons',
          hasPrintPages: hasSavedPrintPages(item),
        });
      }
      for (const item of Array.isArray(methodologies) ? methodologies : []) {
        if (!item || typeof item !== 'object') continue;
        merged.push({
          id: String(item.id || '').trim(),
          postCode: normalizePostCodeInput(String(item.postCode || '')),
          title: String(item.title || '').trim() || 'វិធីសាស្ត្រគ្មានចំណងជើង',
          collectionName: 'methodologies',
          hasPrintPages: hasSavedPrintPages(item),
        });
      }
      cachedCatalogPosts = merged;
      cachedCatalogTimestamp = Date.now();
      return merged;
    })
    .finally(() => {
      inFlightCatalogPromise = null;
    });

  return inFlightCatalogPromise;
}

export interface TopicPrintRequestModalProps {
  isOpen: boolean;
  onClose: () => void;
  monthKey: string;
  weekKey: WeekKey;
  weekLabel: string;
  teacherId: string;
  teacherName: string;
  classOptions?: TeacherClassCopyOption[];
  editingRequest?: TopicPrintRequest | null;
  onSaved?: (saved: TopicPrintRequest, isNew: boolean) => void;
}

export function TopicPrintRequestModal({
  isOpen,
  onClose,
  monthKey,
  weekKey,
  weekLabel,
  teacherId,
  teacherName,
  classOptions = [],
  editingRequest = null,
  onSaved,
}: TopicPrintRequestModalProps) {
  useBackClose(isOpen, onClose, 'topic-print-request-modal');

  const [mounted, setMounted] = useState(false);
  const [catalog, setCatalog] = useState<CatalogPostOption[]>(cachedCatalogPosts || []);
  const [loadingCatalog, setLoadingCatalog] = useState(false);

  const [postQuery, setPostQuery] = useState('');
  const [postCode, setPostCode] = useState('');
  const [postId, setPostId] = useState('');
  const [externalUrl, setExternalUrl] = useState('');
  const [postCollection, setPostCollection] = useState<'lessons' | 'methodologies' | ''>('');
  const [topicTitle, setTopicTitle] = useState('');
  const [lessonSubtitle, setLessonSubtitle] = useState('');
  const [classId, setClassId] = useState('');
  const [className, setClassName] = useState('');
  const [copies, setCopies] = useState(1);
  const [neededDate, setNeededDate] = useState('');
  const [printNote, setPrintNote] = useState('');
  const [attachments, setAttachments] = useState<TopicPrintAttachment[]>([]);
  const [driveConfig, setDriveConfig] = useState<TopicPrintDriveConfig | null>(null);
  const [hasEnvDriveConfig, setHasEnvDriveConfig] = useState(false);
  const [isAdminUser, setIsAdminUser] = useState(false);
  const [actorName, setActorName] = useState('Admin');
  const [uploadingCount, setUploadingCount] = useState(0);
  const [uploadStatusMsg, setUploadStatusMsg] = useState('');
  const [uploadErrorMsg, setUploadErrorMsg] = useState('');
  const [isDragOver, setIsDragOver] = useState(false);
  const [showDriveSetup, setShowDriveSetup] = useState(false);
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [showSuggestions, setShowSuggestions] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const titleManuallyEditedRef = useRef(false);
  const suggestionsWrapRef = useRef<HTMLDivElement | null>(null);
  const wasOpenRef = useRef(false);
  const lastEditKeyRef = useRef<string | null>(null);

  useEffect(() => {
    setMounted(true);
    if (typeof window !== 'undefined') {
      setIsAdminUser(localStorage.getItem('userRole') === 'admin');
      setActorName(localStorage.getItem('userName') || 'Admin');
    }
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    fetch('/api/upload-topic-drive')
      .then((r) => r.json())
      .then((d) => {
        if (active) setHasEnvDriveConfig(Boolean(d?.hasEnvConfig));
      })
      .catch(() => {});

    const unsub = settingsService.subscribeOne(TOPIC_PRINT_DRIVE_SETTINGS_DOC_ID, (docData) => {
      if (!active) return;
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

    return () => {
      active = false;
      unsub();
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    setLoadingCatalog(true);
    loadCatalogPosts()
      .then((list) => {
        if (active) setCatalog(list);
      })
      .finally(() => {
        if (active) setLoadingCatalog(false);
      });
    return () => {
      active = false;
    };
  }, [isOpen]);

  // Reset form state ONLY when opening or switching which request is being edited
  useEffect(() => {
    if (!isOpen) {
      wasOpenRef.current = false;
      lastEditKeyRef.current = null;
      return;
    }

    const nextEditKey = editingRequest?.id || '__new__';
    if (wasOpenRef.current && lastEditKeyRef.current === nextEditKey) {
      return;
    }
    wasOpenRef.current = true;
    lastEditKeyRef.current = nextEditKey;

    setErrorMsg('');
    setUploadErrorMsg('');
    setUploadStatusMsg('');
    setShowSuggestions(false);
    setViewerIndex(null);

    if (editingRequest) {
      titleManuallyEditedRef.current = true;
      setPostQuery(editingRequest.externalUrl || editingRequest.postCode || editingRequest.postId || '');
      setPostCode(editingRequest.postCode || '');
      setPostId(editingRequest.postId || '');
      setExternalUrl(editingRequest.externalUrl || '');
      setPostCollection(editingRequest.postCollection || '');
      setTopicTitle(editingRequest.topicTitle || '');
      setLessonSubtitle(editingRequest.lessonSubtitle || '');
      setClassId(editingRequest.classId || '');
      setClassName(editingRequest.className || '');
      setCopies(Math.max(1, editingRequest.copies || 1));
      setNeededDate(editingRequest.neededDate || '');
      setPrintNote(editingRequest.printNote || '');
      setAttachments(Array.isArray(editingRequest.attachments) ? editingRequest.attachments : []);
    } else {
      titleManuallyEditedRef.current = false;
      setPostQuery('');
      setPostCode('');
      setPostId('');
      setExternalUrl('');
      setPostCollection('');
      setTopicTitle('');
      setLessonSubtitle('');
      if (classOptions.length === 1) {
        const onlyClass = classOptions[0];
        setClassId(onlyClass.id);
        setClassName(onlyClass.name);
        setCopies(computeDefaultCopiesForClass(onlyClass.activeStudentCount, true));
      } else {
        setClassId('');
        setClassName('');
        setCopies(1);
      }
      setNeededDate('');
      setPrintNote('');
      setAttachments([]);
    }
  }, [isOpen, editingRequest, classOptions]);

  // Close on Escape
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (showSuggestions) {
          setShowSuggestions(false);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose, showSuggestions]);

  // Close suggestions dropdown on outside click
  useEffect(() => {
    if (!showSuggestions) return;
    const onPointerDown = (e: MouseEvent) => {
      if (suggestionsWrapRef.current && !suggestionsWrapRef.current.contains(e.target as Node)) {
        setShowSuggestions(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, [showSuggestions]);

  const { exactMatch, suggestions } = useMemo(
    () => matchCatalogPosts(catalog, postQuery, 8),
    [catalog, postQuery]
  );

  // Automatically bind exact Post ID, external URL link, & auto-fill title when user enters an exact Post ID or Link
  useEffect(() => {
    if (!isOpen) return;
    const rawQ = postQuery.trim();
    if (isExternalHttpUrl(rawQ)) {
      setExternalUrl(rawQ);
      setPostCode('');
      setPostId('');
      setPostCollection('');
      return;
    }
    setExternalUrl('');
    if (exactMatch) {
      setPostCode(exactMatch.postCode || exactMatch.id);
      setPostId(exactMatch.id);
      setPostCollection(exactMatch.collectionName);
      if (!titleManuallyEditedRef.current) {
        setTopicTitle(exactMatch.title);
      }
    } else {
      const cleaned = normalizePostCodeInput(postQuery);
      // Only treat query as a literal postCode when there's no whitespace inside (i.e. ID-like)
      if (cleaned && !/\s/.test(cleaned)) {
        setPostCode(cleaned);
        setPostId('');
        setPostCollection('');
      } else if (!cleaned) {
        setPostCode('');
        setPostId('');
        setPostCollection('');
      }
    }
  }, [exactMatch, postQuery, isOpen]);

  const handleSelectSuggestion = (item: CatalogPostOption) => {
    const code = item.postCode || item.id;
    setPostQuery(code);
    setPostCode(code);
    setPostId(item.id);
    setExternalUrl('');
    setPostCollection(item.collectionName);
    setTopicTitle(item.title);
    titleManuallyEditedRef.current = false;
    setShowSuggestions(false);
  };

  const handleSelectClassOption = (opt: TeacherClassCopyOption | null) => {
    if (!opt) {
      setClassId('');
      setClassName('');
      return;
    }
    setClassId(opt.id);
    setClassName(opt.name);
    setCopies(computeDefaultCopiesForClass(opt.activeStudentCount, true));
  };

  const handleTogglePresetNote = (preset: string) => {
    const parts = printNote
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const existsIdx = parts.findIndex((p) => p === preset);
    if (existsIdx >= 0) {
      parts.splice(existsIdx, 1);
    } else {
      parts.push(preset);
    }
    setPrintNote(parts.join(', '));
  };

  const selectedClassOption = useMemo(
    () => classOptions.find((c) => c.id === classId) || null,
    [classOptions, classId]
  );

  const previewHref = useMemo(
    () => buildTopicPostViewHref(postCode, postId, externalUrl),
    [postCode, postId, externalUrl]
  );

  const isDriveConnected = Boolean(driveConfig?.scriptUrl || hasEnvDriveConfig);
  const targetFolderId = driveConfig?.folderId || DEFAULT_TOPIC_PRINT_DRIVE_FOLDER_ID;
  const sampleDriveFilePrefix = useMemo(
    () =>
      buildTopicAttachmentFileName({
        originalName: '',
        mimeType: '',
        teacherName,
        className,
        topicTitle: topicTitle.trim() || 'Topic',
        postCode,
        weekKey,
        copies,
        neededDate,
        printNote,
      }),
    [teacherName, className, topicTitle, postCode, weekKey, copies, neededDate, printNote]
  );

  const handleUploadFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList || []).filter(Boolean);
    if (files.length === 0) return;

    setUploadErrorMsg('');
    if (!isDriveConnected) {
      setUploadErrorMsg(
        isAdminUser
          ? 'មិនទាន់បានភ្ជាប់ Google Drive Script ទេ! សូមចុច "កំណត់ Google Drive" ខាងលើដើម្បីភ្ជាប់ Folder។'
          : 'ប្រព័ន្ធមិនទាន់បានភ្ជាប់ Google Drive Upload ទេ។ សូមជូនដំណឹង Admin ដើម្បីចុច "កំណត់ Google Drive"។'
      );
      return;
    }

    setUploadingCount((c) => c + files.length);
    const uploaded: TopicPrintAttachment[] = [];
    const errors: string[] = [];

    for (let i = 0; i < files.length; i += 1) {
      const file = files[i];
      setUploadStatusMsg(`កំពុង Upload (${i + 1}/${files.length})៖ ${file.name}...`);
      try {
        const formattedName = buildTopicAttachmentFileName({
          originalName: file.name || `topic_${Date.now()}`,
          mimeType: file.type,
          teacherName,
          className,
          topicTitle: topicTitle.trim(),
          postCode,
          weekKey,
          copies,
          neededDate,
          printNote,
        });

        const fd = new FormData();
        fd.append('file', file);
        fd.append('fileName', formattedName);
        fd.append('originalName', file.name || formattedName);
        if (driveConfig?.scriptUrl) fd.append('scriptUrl', driveConfig.scriptUrl);
        if (driveConfig?.secretToken) fd.append('secretToken', driveConfig.secretToken);
        fd.append('folderId', targetFolderId);

        const res = await fetch('/api/upload-topic-drive', {
          method: 'POST',
          body: fd,
        });
        const data = await res.json();
        if (!res.ok || !data?.ok || !data?.attachment) {
          errors.push(`${file.name}: ${data?.error || 'Upload បរាជ័យ'}`);
        } else {
          uploaded.push(data.attachment as TopicPrintAttachment);
        }
      } catch (err: any) {
        errors.push(`${file.name}: ${err?.message || 'Upload បរាជ័យ'}`);
      } finally {
        setUploadingCount((c) => Math.max(0, c - 1));
      }
    }

    setUploadStatusMsg('');
    if (uploaded.length > 0) {
      setAttachments((prev) => [...prev, ...uploaded]);
      if (!topicTitle.trim() && !titleManuallyEditedRef.current) {
        const autoName = uploaded[0].originalName.replace(/\.[^.]+$/, '').trim();
        if (autoName) setTopicTitle(autoName);
      }
    }
    if (errors.length > 0) {
      setUploadErrorMsg(errors.join(' | '));
    }
  };

  const handlePasteUpload = (e: React.ClipboardEvent) => {
    const items = e.clipboardData?.items;
    if (!items || items.length === 0) return;
    const pastedFiles: File[] = [];
    for (let i = 0; i < items.length; i += 1) {
      const it = items[i];
      if (it.kind === 'file') {
        const f = it.getAsFile();
        if (f) pastedFiles.push(f);
      }
    }
    if (pastedFiles.length > 0) {
      e.preventDefault();
      handleUploadFiles(pastedFiles);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (uploadingCount > 0) {
      setErrorMsg('សូមរង់ចាំការ Upload ឯកសារចូល Google Drive ឱ្យរួចរាល់សិន។');
      return;
    }
    const cleanTitle = topicTitle.trim();
    const cleanSubtitle = lessonSubtitle.trim();
    const cleanCode = normalizePostCodeInput(postCode);
    const cleanExternal = externalUrl.trim();

    if (!cleanTitle && !cleanCode && !cleanExternal && attachments.length === 0) {
      setErrorMsg('សូមបញ្ចូលចំណងជើង Topic, Post ID/លីង ឬ Upload ឯកសារជាមុនសិន។');
      return;
    }

    setSubmitting(true);
    setErrorMsg('');
    try {
      const payload = buildTopicPrintRequestPayload({
        monthKey,
        weekKey,
        teacherId,
        teacherName,
        postCode: cleanCode,
        postId,
        externalUrl: cleanExternal,
        postCollection,
        topicTitle: cleanTitle,
        lessonSubtitle: cleanSubtitle,
        classId,
        className,
        copies,
        neededDate,
        printNote,
        attachments,
        existing: editingRequest,
      });

      if (editingRequest?.id) {
        await topicPrintRequestService.update(editingRequest.id, payload);
        onSaved?.({ ...payload, id: editingRequest.id }, false);
      } else {
        const createdId = await topicPrintRequestService.add(payload);
        onSaved?.({ ...payload, id: createdId }, true);
      }
      onClose();
    } catch (err) {
      console.error('Failed to save topic print request:', err);
      setErrorMsg('មិនអាចរក្សាទុកសំណើ Print បានទេ។ សូមព្យាយាមម្តងទៀត!');
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen || !mounted || typeof document === 'undefined') return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="ស្នើ Print Topic ប្រចាំសប្តាហ៍"
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 10500,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '1rem',
        background: 'rgba(15, 23, 42, 0.56)',
        backdropFilter: 'blur(4px)',
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: '540px',
          maxHeight: '90vh',
          overflowY: 'auto',
          borderRadius: '18px',
          background: 'var(--modal-bg, var(--card-bg, var(--bg-primary)))',
          border: '1px solid var(--border-color)',
          boxShadow: '0 22px 60px rgba(15, 23, 42, 0.34)',
          padding: '1.2rem',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.95rem',
        }}
      >
        {/* Header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            gap: '0.75rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', minWidth: 0 }}>
            <div
              style={{
                width: '36px',
                height: '36px',
                borderRadius: '10px',
                background: 'rgba(59, 130, 246, 0.14)',
                color: '#2563eb',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <AppIcon name="printer" size={18} />
            </div>
            <div style={{ minWidth: 0 }}>
              <h3
                style={{
                  margin: 0,
                  fontSize: '1rem',
                  fontWeight: 800,
                  color: 'var(--text-primary)',
                }}
              >
                {editingRequest ? 'កែប្រែសំណើ Print Topic' : 'ស្នើ Print Topic'}
              </h3>
              <div
                style={{
                  fontSize: '0.76rem',
                  color: 'var(--text-secondary)',
                  marginTop: '0.12rem',
                }}
              >
                {teacherName} • {weekLabel} ({monthKey})
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            style={{
              width: '30px',
              height: '30px',
              borderRadius: '8px',
              border: '1px solid var(--border-color)',
              background: 'var(--bg-secondary)',
              color: 'var(--text-secondary)',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              flexShrink: 0,
            }}
            title="បិទ"
          >
            <AppIcon name="x" size={15} />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          onPaste={handlePasteUpload}
          style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}
        >
          {/* 1. Post ID / Catalog Search */}
          <div ref={suggestionsWrapRef} style={{ position: 'relative' }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '0.5rem',
                marginBottom: '0.32rem',
              }}
            >
              <label
                style={{
                  fontSize: '0.8rem',
                  fontWeight: 700,
                  color: 'var(--text-secondary)',
                }}
              >
                Post ID, លីងមេរៀន ឬ ស្វែងរកមេរៀន
              </label>
              {previewHref && (
                <a
                  href={previewHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{
                    fontSize: '0.75rem',
                    fontWeight: 800,
                    color: '#ffffff',
                    background: '#2563eb',
                    padding: '0.2rem 0.55rem',
                    borderRadius: '7px',
                    textDecoration: 'none',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.28rem',
                  }}
                >
                  <span>
                    {externalUrl
                      ? 'បើកលីងក្នុង Tab ថ្មី'
                      : `បើកផុស #${normalizePostCodeInput(postCode) || postId} (Tab ថ្មី)`}
                  </span>
                  <AppIcon name="external-link" size={12} />
                </a>
              )}
            </div>

            <div style={{ position: 'relative' }}>
              <input
                type="text"
                value={postQuery}
                onFocus={() => setShowSuggestions(true)}
                onChange={(e) => {
                  setPostQuery(e.target.value);
                  setShowSuggestions(true);
                }}
                placeholder="វាយ Post ID (ឧ. 4821), ឈ្មោះមេរៀន ឬបិទភ្ជាប់ Link (https://...)..."
                style={{
                  width: '100%',
                  boxSizing: 'border-box',
                  padding: '0.58rem 2rem 0.58rem 0.78rem',
                  borderRadius: '10px',
                  border: '1px solid var(--border-color)',
                  background: 'var(--bg-secondary)',
                  color: 'var(--text-primary)',
                  fontSize: '0.9rem',
                  fontWeight: 600,
                }}
              />
              {postQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setPostQuery('');
                    setPostCode('');
                    setPostId('');
                    setExternalUrl('');
                    setPostCollection('');
                  }}
                  style={{
                    position: 'absolute',
                    right: '0.5rem',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    border: 'none',
                    background: 'transparent',
                    color: 'var(--text-secondary)',
                    cursor: 'pointer',
                    padding: '0.2rem',
                    display: 'inline-flex',
                  }}
                  title="សម្អាត"
                >
                  <AppIcon name="x" size={14} />
                </button>
              )}
            </div>

            {exactMatch && (
              <div
                style={{
                  marginTop: '0.32rem',
                  fontSize: '0.73rem',
                  fontWeight: 700,
                  color: '#059669',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.3rem',
                }}
              >
                <AppIcon name="check-circle" size={13} />
                <span>
                  រកឃើញ៖ {exactMatch.title}
                  {exactMatch.hasPrintPages ? ' • មាន Print Page រួចស្រាប់' : ''}
                </span>
              </div>
            )}

            {showSuggestions && (loadingCatalog || suggestions.length > 0) && (
              <div
                style={{
                  position: 'absolute',
                  top: 'calc(100% + 4px)',
                  left: 0,
                  right: 0,
                  zIndex: 30,
                  maxHeight: '215px',
                  overflowY: 'auto',
                  background: 'var(--modal-bg, var(--card-bg, var(--bg-primary)))',
                  border: '1px solid var(--border-color)',
                  borderRadius: '12px',
                  boxShadow: '0 14px 32px rgba(15, 23, 42, 0.24)',
                  padding: '0.35rem',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.18rem',
                }}
              >
                {loadingCatalog && suggestions.length === 0 ? (
                  <div
                    style={{
                      padding: '0.6rem',
                      fontSize: '0.78rem',
                      color: 'var(--text-secondary)',
                      textAlign: 'center',
                    }}
                  >
                    កំពុងទាញបញ្ជីមេរៀន...
                  </div>
                ) : (
                  suggestions.map((opt) => (
                    <button
                      key={`${opt.collectionName}-${opt.id}`}
                      type="button"
                      onClick={() => handleSelectSuggestion(opt)}
                      style={{
                        width: '100%',
                        textAlign: 'left',
                        padding: '0.45rem 0.58rem',
                        borderRadius: '8px',
                        border: 'none',
                        background:
                          opt.id === postId
                            ? 'rgba(59, 130, 246, 0.14)'
                            : 'transparent',
                        color: 'var(--text-primary)',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.45rem',
                      }}
                    >
                      <span
                        style={{
                          padding: '0.1rem 0.42rem',
                          borderRadius: '6px',
                          background: 'rgba(59, 130, 246, 0.14)',
                          color: '#2563eb',
                          fontSize: '0.72rem',
                          fontWeight: 800,
                          flexShrink: 0,
                        }}
                      >
                        #{opt.postCode || opt.id}
                      </span>
                      <span
                        style={{
                          flex: 1,
                          minWidth: 0,
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                          fontSize: '0.82rem',
                          fontWeight: 600,
                        }}
                      >
                        {opt.title}
                      </span>
                      {opt.hasPrintPages && (
                        <span
                          style={{
                            fontSize: '0.66rem',
                            fontWeight: 700,
                            padding: '0.08rem 0.38rem',
                            borderRadius: '999px',
                            background: 'rgba(16, 185, 129, 0.14)',
                            color: '#059669',
                            flexShrink: 0,
                          }}
                        >
                          Print Page
                        </span>
                      )}
                    </button>
                  ))
                )}
              </div>
            )}
          </div>

          {/* 2. Topic Title */}
          <div>
            <label
              style={{
                display: 'block',
                fontSize: '0.8rem',
                fontWeight: 700,
                color: 'var(--text-secondary)',
                marginBottom: '0.32rem',
              }}
            >
              ចំណងជើង Topic <span style={{ color: '#ef4444' }}>*</span>
            </label>
            <input
              type="text"
              value={topicTitle}
              onChange={(e) => {
                titleManuallyEditedRef.current = true;
                setTopicTitle(e.target.value);
              }}
              placeholder="បញ្ចូលចំណងជើង Topic ដែលត្រូវ Print..."
              style={{
                width: '100%',
                boxSizing: 'border-box',
                padding: '0.58rem 0.78rem',
                borderRadius: '10px',
                border: '1px solid var(--border-color)',
                background: 'var(--bg-secondary)',
                color: 'var(--text-primary)',
                fontSize: '0.9rem',
                fontWeight: 600,
              }}
            />
          </div>

          {/* 2b. Lesson Subtitle (specific lesson / section inside the post typed by teacher) */}
          <div>
            <label
              style={{
                display: 'block',
                fontSize: '0.8rem',
                fontWeight: 700,
                color: 'var(--text-secondary)',
                marginBottom: '0.32rem',
              }}
            >
              ចំណងជើងរង / មេរៀនជាក់លាក់ក្នុងផុស (Subtitle — ស្រេចចិត្ត)
            </label>
            <input
              type="text"
              value={lessonSubtitle}
              onChange={(e) => setLessonSubtitle(e.target.value)}
              placeholder="ឧ. Lesson 4: Past Simple · ទំព័រ 12-14 ឬផ្នែកដែលត្រូវ Print..."
              style={{
                width: '100%',
                boxSizing: 'border-box',
                padding: '0.54rem 0.78rem',
                borderRadius: '10px',
                border: '1px solid var(--border-color)',
                background: 'var(--bg-secondary)',
                color: 'var(--text-primary)',
                fontSize: '0.86rem',
                fontWeight: 600,
              }}
            />
          </div>

          {/* 3. Class Selection & Copies Stepper */}
          <div
            style={{
              padding: '0.75rem',
              borderRadius: '12px',
              background: 'var(--bg-secondary)',
              border: '1px solid var(--border-color)',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.55rem',
            }}
          >
            {classOptions.length > 0 && (
              <div>
                <div
                  style={{
                    fontSize: '0.76rem',
                    fontWeight: 700,
                    color: 'var(--text-secondary)',
                    marginBottom: '0.35rem',
                  }}
                >
                  ជ្រើសថ្នាក់ (ទាញចំនួនសិស្ស + គ្រូ ១ ច្បាប់ស្វ័យប្រវត្តិ)
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
                  <button
                    type="button"
                    onClick={() => handleSelectClassOption(null)}
                    style={{
                      height: '28px',
                      padding: '0 0.55rem',
                      borderRadius: '8px',
                      border: !classId
                        ? '1px solid #2563eb'
                        : '1px solid var(--border-color)',
                      background: !classId
                        ? 'rgba(59, 130, 246, 0.14)'
                        : 'var(--modal-bg, var(--main-bg))',
                      color: !classId ? '#2563eb' : 'var(--text-secondary)',
                      fontSize: '0.74rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    មិនជ្រើសថ្នាក់
                  </button>
                  {classOptions.map((clsOpt) => {
                    const active = clsOpt.id === classId;
                    return (
                      <button
                        key={clsOpt.id}
                        type="button"
                        onClick={() => handleSelectClassOption(clsOpt)}
                        style={{
                          height: '28px',
                          padding: '0 0.58rem',
                          borderRadius: '8px',
                          border: active
                            ? '1px solid #2563eb'
                            : '1px solid var(--border-color)',
                          background: active
                            ? '#2563eb'
                            : 'var(--modal-bg, var(--main-bg))',
                          color: active ? '#ffffff' : 'var(--text-primary)',
                          fontSize: '0.74rem',
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        {clsOpt.name} ({clsOpt.activeStudentCount} នាក់)
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '0.75rem',
                flexWrap: 'wrap',
              }}
            >
              <div>
                <div
                  style={{
                    fontSize: '0.8rem',
                    fontWeight: 700,
                    color: 'var(--text-primary)',
                  }}
                >
                  ចំនួនច្បាប់ត្រូវ Print
                </div>
                {selectedClassOption && (
                  <div style={{ fontSize: '0.71rem', color: 'var(--text-secondary)' }}>
                    សិស្ស {selectedClassOption.activeStudentCount} + គ្រូ ១ ={' '}
                    {selectedClassOption.activeStudentCount + 1} ច្បាប់
                  </div>
                )}
              </div>

              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                <button
                  type="button"
                  onClick={() => setCopies((c) => Math.max(1, c - 1))}
                  style={{
                    width: '32px',
                    height: '32px',
                    borderRadius: '8px',
                    border: '1px solid var(--border-color)',
                    background: 'var(--modal-bg, var(--main-bg))',
                    color: 'var(--text-primary)',
                    fontWeight: 800,
                    fontSize: '1rem',
                    cursor: 'pointer',
                  }}
                >
                  −
                </button>
                <input
                  type="number"
                  min={1}
                  max={500}
                  value={copies}
                  onChange={(e) => {
                    const v = Number.parseInt(e.target.value, 10);
                    setCopies(Number.isFinite(v) && v >= 1 ? Math.min(500, v) : 1);
                  }}
                  style={{
                    width: '68px',
                    height: '32px',
                    textAlign: 'center',
                    borderRadius: '8px',
                    border: '1px solid var(--border-color)',
                    background: 'var(--modal-bg, var(--main-bg))',
                    color: 'var(--text-primary)',
                    fontSize: '0.9rem',
                    fontWeight: 800,
                  }}
                />
                <button
                  type="button"
                  onClick={() => setCopies((c) => Math.min(500, c + 1))}
                  style={{
                    width: '32px',
                    height: '32px',
                    borderRadius: '8px',
                    border: '1px solid var(--border-color)',
                    background: 'var(--modal-bg, var(--main-bg))',
                    color: 'var(--text-primary)',
                    fontWeight: 800,
                    fontSize: '1rem',
                    cursor: 'pointer',
                  }}
                >
                  +
                </button>
              </div>
            </div>
          </div>

          {/* 4. Needed Date */}
          <div>
            <label
              style={{
                display: 'block',
                fontSize: '0.8rem',
                fontWeight: 700,
                color: 'var(--text-secondary)',
                marginBottom: '0.32rem',
              }}
            >
              ថ្ងៃត្រូវការប្រើ (ជម្រើស)
            </label>
            <CustomDatePicker
              selected={neededDate}
              onChange={(d) => setNeededDate(d)}
              placeholderText="ជ្រើសថ្ងៃត្រូវការ..."
            />
          </div>

          {/* 5. Print Note + Quick Presets */}
          <div>
            <label
              style={{
                display: 'block',
                fontSize: '0.8rem',
                fontWeight: 700,
                color: 'var(--text-secondary)',
                marginBottom: '0.32rem',
              }}
            >
              កំណត់សម្គាល់ការ Print
            </label>
            <input
              type="text"
              value={printNote}
              onChange={(e) => setPrintNote(e.target.value)}
              placeholder="ឧ. ស-ខ្មៅ សងខាង កិបសៀវភៅ..."
              style={{
                width: '100%',
                boxSizing: 'border-box',
                padding: '0.52rem 0.78rem',
                borderRadius: '10px',
                border: '1px solid var(--border-color)',
                background: 'var(--bg-secondary)',
                color: 'var(--text-primary)',
                fontSize: '0.86rem',
              }}
            />
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem', marginTop: '0.4rem' }}>
              {PRINT_NOTE_PRESETS.map((preset) => {
                const active = printNote.includes(preset);
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => handleTogglePresetNote(preset)}
                    style={{
                      height: '26px',
                      padding: '0 0.55rem',
                      borderRadius: '999px',
                      border: active
                        ? '1px solid #2563eb'
                        : '1px solid var(--border-color)',
                      background: active ? 'rgba(59, 130, 246, 0.14)' : 'var(--bg-secondary)',
                      color: active ? '#2563eb' : 'var(--text-secondary)',
                      fontSize: '0.73rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    + {preset}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 5. Google Drive File / Image / PDF Upload Box */}
          <div
            style={{
              padding: '0.75rem',
              borderRadius: '12px',
              border: '1px solid var(--border-color)',
              background: 'var(--bg-secondary)',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.55rem',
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
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.38rem' }}>
                <AppIcon name="upload" size={14} style={{ color: '#059669' }} />
                <span style={{ fontSize: '0.8rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                  អាប់ឡូតរូបភាព ឬហ្វាល់ (PDF / Word / ...) ទៅ Google Drive
                </span>
              </div>

              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
                <span
                  style={{
                    padding: '0.1rem 0.45rem',
                    borderRadius: '999px',
                    fontSize: '0.68rem',
                    fontWeight: 800,
                    background: isDriveConnected
                      ? 'rgba(16, 185, 129, 0.14)'
                      : 'rgba(245, 158, 11, 0.16)',
                    color: isDriveConnected ? '#059669' : '#b45309',
                  }}
                >
                  {isDriveConnected ? '✓ ភ្ជាប់ Drive រួច' : 'មិនទាន់ភ្ជាប់ Drive'}
                </span>
                {isAdminUser && (
                  <button
                    type="button"
                    onClick={() => setShowDriveSetup(true)}
                    style={{
                      height: '24px',
                      padding: '0 0.5rem',
                      borderRadius: '7px',
                      border: '1px solid var(--border-color)',
                      background: 'var(--modal-bg, var(--main-bg))',
                      color: '#2563eb',
                      fontSize: '0.7rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.24rem',
                    }}
                  >
                    <AppIcon name="sliders" size={11} />
                    <span>កំណត់ Google Drive</span>
                  </button>
                )}
              </div>
            </div>

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragOver(true);
              }}
              onDragLeave={() => setIsDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragOver(false);
                if (e.dataTransfer?.files?.length) {
                  handleUploadFiles(e.dataTransfer.files);
                }
              }}
              onClick={() => fileInputRef.current?.click()}
              style={{
                padding: '0.85rem 0.75rem',
                borderRadius: '10px',
                border: isDragOver
                  ? '2px dashed #2563eb'
                  : '1.5px dashed var(--border-color)',
                background: isDragOver
                  ? 'rgba(37, 99, 235, 0.08)'
                  : 'var(--modal-bg, var(--main-bg))',
                textAlign: 'center',
                cursor: uploadingCount > 0 ? 'wait' : 'pointer',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '0.28rem',
                transition: 'border-color 0.15s ease, background 0.15s ease',
              }}
            >
              <input
                ref={fileInputRef}
                type="file"
                multiple
                onChange={(e) => {
                  if (e.target.files?.length) {
                    handleUploadFiles(e.target.files);
                  }
                  e.target.value = '';
                }}
                style={{ display: 'none' }}
              />
              <AppIcon
                name="upload"
                size={20}
                style={{ color: uploadingCount > 0 ? '#2563eb' : 'var(--text-secondary)' }}
              />
              <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                {uploadingCount > 0
                  ? uploadStatusMsg || 'កំពុង Upload ទៅ Google Drive...'
                  : 'ចុចជ្រើសរូបភាព/ហ្វាល់ អូសទម្លាក់ ឬ Ctrl+V'}
              </div>
              <div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)' }}>
                រក្សាទម្រង់ហ្វាល់ដើមគ្រប់ប្រភេទ៖ រូបភាព, PDF, Word, Excel, PowerPoint ។ល។ (អតិបរមា 20MB/ហ្វាល់)
              </div>
            </div>

            <div
              style={{
                fontSize: '0.69rem',
                color: 'var(--text-secondary)',
                lineHeight: 1.4,
                wordBreak: 'break-word',
              }}
            >
              ទម្រង់ឈ្មោះហ្វាល់ក្នុង Drive៖{' '}
              <span style={{ fontWeight: 700, color: 'var(--text-primary)' }}>
                {sampleDriveFilePrefix}.[ប្រភេទហ្វាល់ដើម]
              </span>
            </div>

            {uploadErrorMsg && (
              <div
                style={{
                  padding: '0.45rem 0.65rem',
                  borderRadius: '8px',
                  background: 'rgba(239, 68, 68, 0.12)',
                  color: '#ef4444',
                  fontSize: '0.74rem',
                  fontWeight: 700,
                }}
              >
                {uploadErrorMsg}
              </div>
            )}

            {attachments.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.38rem' }}>
                {attachments.map((att, idx) => {
                  const typeMeta = getAttachmentFileTypeMeta(
                    att.fileName || att.originalName,
                    att.mimeType
                  );
                  return (
                  <div
                    key={att.id || `${att.fileId}-${idx}`}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.5rem',
                      padding: '0.42rem 0.52rem',
                      borderRadius: '9px',
                      border: '1px solid var(--border-color)',
                      background: 'var(--modal-bg, var(--main-bg))',
                    }}
                  >
                    {att.kind === 'image' && att.viewUrl ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={`/api/proxy-image?url=${encodeURIComponent(att.viewUrl)}`}
                        alt={att.fileName}
                        onClick={() => setViewerIndex(idx)}
                        style={{
                          width: '36px',
                          height: '36px',
                          borderRadius: '7px',
                          objectFit: 'cover',
                          cursor: 'pointer',
                          flexShrink: 0,
                          border: '1px solid var(--border-color)',
                        }}
                      />
                    ) : (
                      <div
                        onClick={() => setViewerIndex(idx)}
                        style={{
                          width: '36px',
                          height: '36px',
                          borderRadius: '7px',
                          background: typeMeta.bg,
                          color: typeMeta.color,
                          display: 'inline-flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          justifyContent: 'center',
                          cursor: 'pointer',
                          flexShrink: 0,
                          fontSize: '0.56rem',
                          fontWeight: 800,
                          lineHeight: 1,
                          gap: '2px',
                        }}
                      >
                        <AppIcon name="file-text" size={14} />
                        <span>{typeMeta.badge.slice(0, 4)}</span>
                      </div>
                    )}

                    <div
                      onClick={() => setViewerIndex(idx)}
                      style={{ flex: 1, minWidth: 0, cursor: 'pointer' }}
                    >
                      <div
                        style={{
                          fontSize: '0.76rem',
                          fontWeight: 700,
                          color: 'var(--text-primary)',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                        title={att.fileName}
                      >
                        {att.fileName}
                      </div>
                      <div style={{ fontSize: '0.68rem', color: 'var(--text-secondary)' }}>
                        <span style={{ color: typeMeta.color, fontWeight: 700 }}>
                          {typeMeta.label}
                        </span>
                        {att.sizeBytes > 0 ? ` • ${formatFileSizeCompact(att.sizeBytes)}` : ''}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setViewerIndex(idx)}
                      style={{
                        height: '26px',
                        padding: '0 0.5rem',
                        borderRadius: '7px',
                        border: '1px solid rgba(37, 99, 235, 0.35)',
                        background: 'rgba(37, 99, 235, 0.1)',
                        color: '#2563eb',
                        fontSize: '0.7rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.22rem',
                        flexShrink: 0,
                      }}
                    >
                      <AppIcon name="eye" size={12} />
                      <span>មើល</span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setAttachments((prev) => prev.filter((_, i) => i !== idx))
                      }
                      title="ដកហ្វាល់ចេញ"
                      style={{
                        width: '26px',
                        height: '26px',
                        padding: 0,
                        borderRadius: '7px',
                        border: '1px solid rgba(239, 68, 68, 0.3)',
                        background: 'rgba(239, 68, 68, 0.08)',
                        color: '#ef4444',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        cursor: 'pointer',
                        flexShrink: 0,
                      }}
                    >
                      <AppIcon name="x" size={12} />
                    </button>
                  </div>
                  );
                })}
              </div>
            )}
          </div>

          {errorMsg && (
            <div
              style={{
                padding: '0.52rem 0.75rem',
                borderRadius: '8px',
                background: 'rgba(239, 68, 68, 0.12)',
                color: '#ef4444',
                fontSize: '0.78rem',
                fontWeight: 700,
              }}
            >
              {errorMsg}
            </div>
          )}

          {/* Footer */}
          <div
            style={{
              display: 'flex',
              justifyContent: 'flex-end',
              gap: '0.55rem',
              marginTop: '0.2rem',
            }}
          >
            <button
              type="button"
              onClick={onClose}
              style={{
                padding: '0.5rem 0.95rem',
                borderRadius: '10px',
                border: '1px solid var(--border-color)',
                background: 'var(--bg-secondary)',
                color: 'var(--text-primary)',
                fontWeight: 700,
                fontSize: '0.84rem',
                cursor: 'pointer',
              }}
            >
              បោះបង់
            </button>
            <button
              type="submit"
              disabled={submitting || uploadingCount > 0}
              style={{
                padding: '0.5rem 1.05rem',
                borderRadius: '10px',
                border: 'none',
                background: '#2563eb',
                color: '#ffffff',
                fontWeight: 800,
                fontSize: '0.84rem',
                cursor: submitting || uploadingCount > 0 ? 'wait' : 'pointer',
                opacity: uploadingCount > 0 ? 0.7 : 1,
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.38rem',
              }}
            >
              <AppIcon name="printer" size={15} />
              <span>
                {uploadingCount > 0
                  ? 'កំពុង Upload...'
                  : submitting
                    ? 'កំពុងផ្ញើ...'
                    : editingRequest
                      ? 'រក្សាទុកការកែប្រែ'
                      : 'ផ្ញើសំណើទៅ Admin'}
              </span>
            </button>
          </div>
        </form>
      </div>

      <TopicAttachmentViewerModal
        isOpen={viewerIndex !== null}
        attachments={attachments}
        initialIndex={viewerIndex ?? 0}
        title={topicTitle || teacherName}
        onClose={() => setViewerIndex(null)}
      />

      <TopicPrintDriveSetupModal
        isOpen={showDriveSetup}
        config={driveConfig}
        currentUserName={actorName}
        onClose={() => setShowDriveSetup(false)}
        onSaved={(next) => setDriveConfig(next)}
      />
    </div>,
    document.body
  );
}

export interface TopicPrintCellListProps {
  requests: TopicPrintRequest[];
  canToggleStatus: boolean;
  actorName?: string;
  actorId?: string;
  actorRole?: CommRole;
  commentsMap?: CommentThreadsMap;
  onEdit?: (req: TopicPrintRequest) => void;
  onDelete?: (req: TopicPrintRequest) => void;
  compact?: boolean;
}

export function TopicPrintCellList({
  requests,
  canToggleStatus,
  actorName = 'Admin',
  actorId,
  actorRole,
  commentsMap,
  onEdit,
  onDelete,
  compact = false,
}: TopicPrintCellListProps) {
  const confirmDialog = useConfirm();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [viewerState, setViewerState] = useState<{
    attachments: TopicPrintAttachment[];
    index: number;
    title: string;
  } | null>(null);

  if (!requests || requests.length === 0) return null;

  const handleToggleStatus = async (req: TopicPrintRequest) => {
    if (!canToggleStatus || busyId === req.id) return;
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
          body: `${req.topicTitle}${req.copies ? ` (${req.copies} ច្បាប់)` : ''}`,
          senderName: actorName,
          senderRole: 'admin',
          href: '/dashboard',
        });
      }
    } catch (err) {
      console.error('Failed to toggle topic print status:', err);
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (req: TopicPrintRequest) => {
    if (busyId === req.id) return;
    const confirmed = await confirmDialog({
      title: 'លុបសំណើ Print Topic',
      message: `តើអ្នកប្រាកដជាចង់លុបសំណើ "${req.topicTitle}" មែនទេ?`,
      confirmText: 'លុប',
      variant: 'danger',
    });
    if (!confirmed) return;

    setBusyId(req.id);
    try {
      await topicPrintRequestService.delete(req.id);
      onDelete?.(req);
    } catch (err) {
      console.error('Failed to delete topic print request:', err);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: compact ? '0.32rem' : '0.42rem' }}>
      {requests.map((req) => {
        const isPrinted = req.status === 'printed';
        const href = buildTopicPostViewHref(req.postCode, req.postId, req.externalUrl);
        const isExternal = /^https?:\/\//i.test(href);

        return (
          <div
            key={req.id}
            style={{
              padding: compact ? '0.36rem 0.45rem' : '0.48rem 0.58rem',
              borderRadius: '9px',
              border: isPrinted
                ? '1px solid rgba(16, 185, 129, 0.38)'
                : '1px solid rgba(245, 158, 11, 0.42)',
              background: isPrinted
                ? 'rgba(16, 185, 129, 0.08)'
                : 'rgba(245, 158, 11, 0.08)',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.26rem',
            }}
          >
            {/* Top Line: Clickable Post ID + Topic Title */}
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
                    padding: '0.08rem 0.4rem',
                    borderRadius: '6px',
                    background: 'rgba(59, 130, 246, 0.16)',
                    color: '#2563eb',
                    fontSize: '0.7rem',
                    fontWeight: 800,
                    textDecoration: 'none',
                    flexShrink: 0,
                  }}
                  title="ចុចដើម្បីបើកលីងក្នុង Tab ថ្មី"
                >
                  <span>{isExternal ? 'បើកលីង' : `#${req.postCode || req.postId}`}</span>
                  <AppIcon name="external-link" size={10} />
                </a>
              )}
              <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '0.1rem' }}>
                <span
                  style={{
                    fontSize: compact ? '0.74rem' : '0.78rem',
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
                      fontSize: compact ? '0.68rem' : '0.72rem',
                      fontWeight: 600,
                      color: '#4f46e5',
                      lineHeight: 1.3,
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
                compact={compact}
                onOpenAttachment={(idx) =>
                  setViewerState({
                    attachments: req.attachments,
                    index: idx,
                    title: `${req.teacherName || ''} • ${req.topicTitle}`,
                  })
                }
              />
            )}

            {/* Bottom Line: Copies / Class / Date / Note + Status & Actions */}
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
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.3rem',
                  flexWrap: 'wrap',
                  fontSize: '0.68rem',
                  color: 'var(--text-secondary)',
                }}
              >
                <span
                  style={{
                    padding: '0.06rem 0.35rem',
                    borderRadius: '5px',
                    background: 'var(--bg-secondary)',
                    color: 'var(--text-primary)',
                    fontWeight: 700,
                  }}
                >
                  {req.copies} ច្បាប់
                </span>
                {req.className && <span>{req.className}</span>}
                {req.neededDate && <span>• {formatDateToDMY(req.neededDate)}</span>}
                {req.printNote && <span>• {req.printNote}</span>}
              </div>

              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem', flexWrap: 'wrap' }}>
                <CommentThreadButton
                  threadKey={buildPrintRequestThreadKey(req.id)}
                  title={`មតិលើសំណើ Print៖ ${req.topicTitle}`}
                  subtitle={`${req.teacherName || 'គ្រូបង្រៀន'} • ${req.copies} ច្បាប់${req.className ? ` • ${req.className}` : ''}`}
                  actorId={
                    actorId ||
                    (actorRole === 'teacher' || !canToggleStatus
                      ? req.teacherId
                      : ADMIN_PARTICIPANT_ID)
                  }
                  actorName={actorName}
                  actorRole={actorRole || (canToggleStatus ? 'admin' : 'teacher')}
                  notifyRecipientId={
                    (actorRole || (canToggleStatus ? 'admin' : 'teacher')) === 'admin'
                      ? req.teacherId
                      : ADMIN_PARTICIPANT_ID
                  }
                  notifyHref={
                    (actorRole || (canToggleStatus ? 'admin' : 'teacher')) === 'admin'
                      ? '/dashboard'
                      : `/dashboard/teacher-tracking?month=${req.monthKey}`
                  }
                  prefetchedComments={
                    commentsMap ? commentsMap[buildPrintRequestThreadKey(req.id)] || [] : undefined
                  }
                  compact
                />
                {canToggleStatus ? (
                  <button
                    type="button"
                    disabled={busyId === req.id}
                    onClick={() => handleToggleStatus(req)}
                    style={{
                      height: '22px',
                      padding: '0 0.45rem',
                      borderRadius: '999px',
                      border: isPrinted
                        ? '1px solid #10b981'
                        : '1px solid rgba(217, 119, 6, 0.5)',
                      background: isPrinted ? '#10b981' : 'rgba(245, 158, 11, 0.16)',
                      color: isPrinted ? '#ffffff' : '#b45309',
                      fontSize: '0.68rem',
                      fontWeight: 800,
                      cursor: busyId === req.id ? 'wait' : 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.2rem',
                      whiteSpace: 'nowrap',
                    }}
                    title={isPrinted ? 'ចុចដើម្បីប្តូរមក រង់ចាំ វិញ' : 'ចុចប្តូរទៅ Print រួច'}
                  >
                    {isPrinted && <AppIcon name="check" size={11} strokeWidth={2.8} />}
                    <span>{isPrinted ? 'Print រួច' : 'រង់ចាំ'}</span>
                  </button>
                ) : (
                  <span
                    style={{
                      padding: '0.1rem 0.42rem',
                      borderRadius: '999px',
                      background: isPrinted
                        ? 'rgba(16, 185, 129, 0.16)'
                        : 'rgba(245, 158, 11, 0.18)',
                      color: isPrinted ? '#059669' : '#d97706',
                      fontSize: '0.68rem',
                      fontWeight: 800,
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {isPrinted ? '✓ Print រួច' : 'រង់ចាំ Print'}
                  </span>
                )}

                {onEdit && (
                  <button
                    type="button"
                    onClick={() => onEdit(req)}
                    style={{
                      width: '22px',
                      height: '22px',
                      padding: 0,
                      borderRadius: '6px',
                      border: '1px solid var(--border-color)',
                      background: 'var(--bg-secondary)',
                      color: 'var(--text-secondary)',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: 'pointer',
                    }}
                    title="កែប្រែសំណើ"
                  >
                    <AppIcon name="edit" size={11} />
                  </button>
                )}

                <button
                  type="button"
                  disabled={busyId === req.id}
                  onClick={() => handleDelete(req)}
                  style={{
                    width: '22px',
                    height: '22px',
                    padding: 0,
                    borderRadius: '6px',
                    border: '1px solid rgba(239, 68, 68, 0.35)',
                    background: 'rgba(239, 68, 68, 0.08)',
                    color: '#ef4444',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                  }}
                  title="លុបសំណើ"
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

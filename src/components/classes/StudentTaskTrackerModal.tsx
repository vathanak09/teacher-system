"use client";

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { captureDomElementAsCanvas } from '@/utils/printExport';
import { AppIcon } from '@/components/AppIcons';
import { useConfirm } from '@/components/ConfirmDialog';
import { homeworkR2Service, settingsService, type R2HomeworkSyncState } from '@/services/db';
import { deleteR2File } from '@/services/db/StorageService';
import { formatDateToDMY } from '@/utils/dateFormatter';
import { loadCatalogPosts } from '@/components/teacher-tracking/TopicPrintRequestModal';
import { TopicAttachmentViewerModal } from '@/components/teacher-tracking/TopicAttachmentViewerModal';
import {
  buildTopicPostViewHref,
  formatFileSizeCompact,
  getAttachmentFileTypeMeta,
  matchCatalogPosts,
  type CatalogPostOption,
  type TopicPrintAttachment,
} from '@/components/teacher-tracking/topicPrintModel';
import {
  DEFAULT_SCHOOL_PROFILE,
  type SchoolProfileInfo,
} from '@/components/settings/SchoolInfoSettingsPanel';
import {
  THEME_PALETTES,
  buildClassHomeworkOverview,
  buildParentReportTextSummary,
  filterStudentEntriesByViewMode,
  getStudentsForClass,
  getTodayYMD,
  getTrackerAuthorName,
  normalizeTaskTracker,
  resolveWeekKeyForDate,
  sortTrackersNewestFirst,
  toTopicAttachmentViewerItem,
  uploadHomeworkFileToR2,
  type ClassStudentTaskTracker,
  type HomeworkLinkedPost,
  type HomeworkR2Attachment,
  type HomeworkWeekContext,
  type ParentReportDisplayLayout,
  type ParentReportViewMode,
  type TaskKind,
  type TrackerColumns,
  type TrackerThemeKey,
} from './studentTaskTrackerModel';

export type {
  ClassStudentTaskTracker,
  HomeworkLinkedPost,
  HomeworkR2Attachment,
  HomeworkWeekContext,
  ParentReportDisplayLayout,
  ParentReportViewMode,
  TaskKind,
  TrackerColumns,
  TrackerThemeKey,
} from './studentTaskTrackerModel';

const ALL_CLASSES_KEY = '__ALL__';

export interface StudentTaskTrackerModalProps {
  isOpen: boolean;
  onClose: () => void;
  classes: any[];
  allStudents: any[];
  initialClassId?: string | null;
  initialTrackerId?: string | null;
  currentUserName?: string;
  isAdmin?: boolean;
  initialViewAllClasses?: boolean;
  defaultOpenCreateForm?: boolean;
  defaultTaskKind?: TaskKind;
  weekContext?: HomeworkWeekContext | null;
  onTrackersSaved?: (saved: ClassStudentTaskTracker[], isNew: boolean) => void;
}

export default function StudentTaskTrackerModal({
  isOpen,
  onClose,
  classes,
  allStudents,
  initialClassId,
  initialTrackerId,
  currentUserName,
  isAdmin,
  initialViewAllClasses = false,
  defaultOpenCreateForm = false,
  defaultTaskKind = 'task',
  weekContext = null,
  onTrackersSaved,
}: StudentTaskTrackerModalProps) {
  const confirmDialog = useConfirm();
  const [mounted, setMounted] = useState(false);
  const [selectedClassId, setSelectedClassId] = useState<string>('');
  const [allTrackers, setAllTrackers] = useState<ClassStudentTaskTracker[]>([]);
  const [activeTrackerId, setActiveTrackerId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [schoolProfile, setSchoolProfile] = useState<SchoolProfileInfo>(DEFAULT_SCHOOL_PROFILE);

  // Create / Edit Homework & Task Form State
  const [showForm, setShowForm] = useState(false);
  const [editingTrackerId, setEditingTrackerId] = useState<string | null>(null);
  const [formTaskKind, setFormTaskKind] = useState<TaskKind>(defaultTaskKind);
  const [formTargetClassIds, setFormTargetClassIds] = useState<string[]>([]);
  const [formTitle, setFormTitle] = useState('');
  const [formSubtitle, setFormSubtitle] = useState('');
  const [formContentText, setFormContentText] = useState('');
  const [formLinkedPosts, setFormLinkedPosts] = useState<HomeworkLinkedPost[]>([]);
  const [formExternalUrl, setFormExternalUrl] = useState('');
  const [formAttachments, setFormAttachments] = useState<HomeworkR2Attachment[]>([]);
  const [formDueDate, setFormDueDate] = useState(() => getTodayYMD());
  const [formColumns, setFormColumns] = useState<TrackerColumns>(2);
  const [formTheme, setFormTheme] = useState<TrackerThemeKey>('indigo');
  const [isSavingForm, setIsSavingForm] = useState(false);

  // App Lesson / Post Catalog Search inside Form
  const [catalogPosts, setCatalogPosts] = useState<CatalogPostOption[]>([]);
  const [isLoadingCatalog, setIsLoadingCatalog] = useState(false);
  const [postQuery, setPostQuery] = useState('');
  const [showPostSuggestions, setShowPostSuggestions] = useState(false);
  const [linkSubtitleDraft, setLinkSubtitleDraft] = useState('');
  const postSuggestRef = useRef<HTMLDivElement | null>(null);

  // Cloudflare R2 Attachment Upload State
  const [isUploadingR2, setIsUploadingR2] = useState(false);
  const [uploadErrorMsg, setUploadErrorMsg] = useState('');
  const [uploadProgressText, setUploadProgressText] = useState('');
  const r2FileInputRef = useRef<HTMLInputElement | null>(null);

  // Attachment Preview Modal State
  const [viewerState, setViewerState] = useState<{
    attachments: TopicPrintAttachment[];
    index: number;
    title: string;
  } | null>(null);

  // Board display & filter options (Switchable for Parent Group Chat!)
  const [trackerListFilter, setTrackerListFilter] = useState<'all' | 'homework' | 'task'>('all');
  const [parentViewMode, setParentViewMode] = useState<ParentReportViewMode>('all');
  const [parentDisplayLayout, setParentDisplayLayout] = useState<ParentReportDisplayLayout>('grouped');
  const [studentSearch, setStudentSearch] = useState('');
  const [showHomeworkContent, setShowHomeworkContent] = useState(true);
  const [showStudentId, setShowStudentId] = useState(false);
  const [showGender, setShowGender] = useState(false);
  const [showStudentNotesOnPoster, setShowStudentNotesOnPoster] = useState(true);
  const [compactRows, setCompactRows] = useState(false);
  const [editingNoteStudentId, setEditingNoteStudentId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState('');
  const [isMobileViewport, setIsMobileViewport] = useState(false);
  const [showTrackerListOnMobile, setShowTrackerListOnMobile] = useState(false);

  // Admin "All Classes" combined overview filters & navigation
  const [roleIsAdmin, setRoleIsAdmin] = useState(Boolean(isAdmin));
  const [adminPeriodFilter, setAdminPeriodFilter] = useState<string>('all');
  const [adminTeacherFilter, setAdminTeacherFilter] = useState<string>('all');
  const [adminKindFilter, setAdminKindFilter] = useState<'all' | TaskKind>('all');
  const [adminSearchQuery, setAdminSearchQuery] = useState('');
  const [returnToAllClasses, setReturnToAllClasses] = useState(false);

  // Screenshot capture & Cloudflare R2 database sync state
  const [exportScale, setExportScale] = useState<2 | 3 | 4 | 5>(3);
  const [captureStatus, setCaptureStatus] = useState<
    'idle' | 'capturing' | 'downloaded' | 'copied' | 'error'
  >('idle');
  const [captureFeedback, setCaptureFeedback] = useState('');
  const [r2SyncState, setR2SyncState] = useState<R2HomeworkSyncState>({ status: 'idle' });
  const captureCardRef = useRef<HTMLDivElement | null>(null);
  const initOpenKeyRef = useRef<string>('');
  const appliedInitialTrackerRef = useRef<string>('');

  useEffect(() => {
    setMounted(true);
    if (typeof isAdmin === 'boolean') {
      setRoleIsAdmin(isAdmin);
    } else if (typeof window !== 'undefined') {
      setRoleIsAdmin(localStorage.getItem('userRole') === 'admin');
    }
  }, [isAdmin]);

  const effectiveIsAdmin = isAdmin ?? roleIsAdmin;
  const isAllClassesView = effectiveIsAdmin && selectedClassId === ALL_CLASSES_KEY;

  useEffect(() => {
    if (!isOpen || typeof window === 'undefined') return;
    const sync = () => setIsMobileViewport(window.innerWidth < 860);
    sync();
    window.addEventListener('resize', sync);
    return () => window.removeEventListener('resize', sync);
  }, [isOpen]);

  // Subscribe to school logo/name & load lesson/methodology catalog when open
  useEffect(() => {
    if (!isOpen) return;
    const unsubSchool = settingsService.subscribeOne(
      'schoolInfo',
      (data: Partial<SchoolProfileInfo> | null) => {
        if (data) setSchoolProfile({ ...DEFAULT_SCHOOL_PROFILE, ...data });
      }
    );
    let active = true;
    setIsLoadingCatalog(true);
    loadCatalogPosts()
      .then((list) => {
        if (active) setCatalogPosts(list);
      })
      .finally(() => {
        if (active) setIsLoadingCatalog(false);
      });
    return () => {
      active = false;
      unsubSchool();
    };
  }, [isOpen]);

  // Initialize selected class, active tracker, or default Create Form when modal opens
  useEffect(() => {
    if (!isOpen) {
      initOpenKeyRef.current = '';
      appliedInitialTrackerRef.current = '';
      setReturnToAllClasses(false);
      return;
    }
    const wantAll = Boolean(
      effectiveIsAdmin && initialViewAllClasses && !initialClassId && !initialTrackerId
    );
    const resolvedClassId = wantAll
      ? ALL_CLASSES_KEY
      : initialClassId && classes.some((c) => c.id === initialClassId)
        ? initialClassId
        : classes[0]?.id || (effectiveIsAdmin ? ALL_CLASSES_KEY : '');
    const openKey = `${resolvedClassId}|${initialTrackerId || ''}|${
      defaultOpenCreateForm ? 'new' : 'view'
    }|${defaultTaskKind}|${weekContext?.monthKey || ''}|${weekContext?.weekKey || ''}|${
      initialViewAllClasses ? 'all' : 'single'
    }`;

    if (initOpenKeyRef.current === openKey) return;
    initOpenKeyRef.current = openKey;
    appliedInitialTrackerRef.current = '';
    setReturnToAllClasses(false);

    if (resolvedClassId) {
      setSelectedClassId(resolvedClassId);
    }
    if (initialTrackerId) {
      setActiveTrackerId(initialTrackerId);
      setShowForm(false);
      return;
    }
    if (defaultOpenCreateForm) {
      const formClsId = resolvedClassId === ALL_CLASSES_KEY ? classes[0]?.id || '' : resolvedClassId;
      setEditingTrackerId(null);
      setFormTaskKind(defaultTaskKind);
      setFormTargetClassIds(formClsId ? [formClsId] : []);
      setFormTitle('');
      setFormSubtitle(weekContext?.weekLabel ? `${weekContext.weekLabel}` : '');
      setFormContentText('');
      setFormLinkedPosts([]);
      setFormExternalUrl('');
      setFormAttachments([]);
      setFormDueDate(getTodayYMD());
      const clsObj = classes.find((c) => c.id === formClsId) || classes[0];
      const stCount = getStudentsForClass(clsObj, allStudents).length;
      setFormColumns(stCount > 20 ? 3 : stCount > 10 ? 2 : 1);
      setFormTheme(defaultTaskKind === 'homework' ? 'blue' : 'indigo');
      setPostQuery('');
      setLinkSubtitleDraft('');
      setUploadErrorMsg('');
      setShowForm(true);
    } else {
      setShowForm(false);
    }
  }, [
    isOpen,
    initialClassId,
    initialTrackerId,
    initialViewAllClasses,
    effectiveIsAdmin,
    defaultOpenCreateForm,
    defaultTaskKind,
    weekContext,
    classes,
    allStudents,
  ]);

  // Subscribe to unified homework & task tracker database in Cloudflare R2 while modal is open
  useEffect(() => {
    if (!isOpen) return;
    setIsLoading(true);
    const unsub = homeworkR2Service.subscribeAll((items: any[]) => {
      const normalized = sortTrackersNewestFirst(
        (items || [])
          .map(normalizeTaskTracker)
          .filter((it): it is ClassStudentTaskTracker => Boolean(it))
      );
      setAllTrackers(normalized);
      setIsLoading(false);
    });
    const unsubSync = homeworkR2Service.subscribeSyncState(setR2SyncState);
    return () => {
      if (typeof unsub === 'function') unsub();
      if (typeof unsubSync === 'function') unsubSync();
    };
  }, [isOpen]);

  // Close suggestions dropdown on outside click
  useEffect(() => {
    if (!showPostSuggestions) return;
    const onDown = (e: MouseEvent) => {
      if (postSuggestRef.current && !postSuggestRef.current.contains(e.target as Node)) {
        setShowPostSuggestions(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [showPostSuggestions]);

  // Close on Escape
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (viewerState) return;
        if (showPostSuggestions) {
          setShowPostSuggestions(false);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose, viewerState, showPostSuggestions]);

  const activeClass = useMemo(() => {
    if (isAllClassesView) {
      const targetTr = activeTrackerId
        ? allTrackers.find((t) => t.id === activeTrackerId)
        : null;
      if (targetTr) {
        return classes.find((c) => c.id === targetTr.classId) || classes[0] || null;
      }
      return classes[0] || null;
    }
    return classes.find((c) => c.id === selectedClassId) || classes[0] || null;
  }, [isAllClassesView, activeTrackerId, allTrackers, classes, selectedClassId]);

  const adminOverview = useMemo(() => {
    if (!effectiveIsAdmin) return null;
    return buildClassHomeworkOverview({
      trackers: allTrackers,
      classes,
      allStudents,
      periodFilter: adminPeriodFilter,
      teacherFilter: adminTeacherFilter,
      kindFilter: adminKindFilter,
      searchQuery: adminSearchQuery,
    });
  }, [
    effectiveIsAdmin,
    allTrackers,
    classes,
    allStudents,
    adminPeriodFilter,
    adminTeacherFilter,
    adminKindFilter,
    adminSearchQuery,
  ]);

  const classTrackers = useMemo(() => {
    if (isAllClassesView) return [];
    return allTrackers.filter((t) => {
      if (!activeClass || t.classId !== activeClass.id) return false;
      if (trackerListFilter === 'homework' && t.taskKind !== 'homework') return false;
      if (trackerListFilter === 'task' && t.taskKind === 'homework') return false;
      return true;
    });
  }, [allTrackers, activeClass, trackerListFilter, isAllClassesView]);

  useEffect(() => {
    if (!isOpen) return;
    if (
      initialTrackerId &&
      appliedInitialTrackerRef.current !== initialTrackerId &&
      allTrackers.some((t) => t.id === initialTrackerId)
    ) {
      const target = allTrackers.find((t) => t.id === initialTrackerId);
      appliedInitialTrackerRef.current = initialTrackerId;
      if (target && target.classId !== selectedClassId) {
        setSelectedClassId(target.classId);
      }
      setActiveTrackerId(initialTrackerId);
      return;
    }
    if (isAllClassesView) return;
    if (classTrackers.length === 0) {
      setActiveTrackerId(null);
      return;
    }
    if (!activeTrackerId || !classTrackers.some((t) => t.id === activeTrackerId)) {
      setActiveTrackerId(classTrackers[0].id);
    }
  }, [isOpen, isAllClassesView, classTrackers, activeTrackerId, initialTrackerId, allTrackers, selectedClassId]);

  const activeTracker = useMemo(
    () => classTrackers.find((t) => t.id === activeTrackerId) || classTrackers[0] || null,
    [classTrackers, activeTrackerId]
  );

  const classStudents = useMemo(
    () => getStudentsForClass(activeClass, allStudents),
    [activeClass, allStudents]
  );

  const stats = useMemo(() => {
    const total = classStudents.length;
    if (!activeTracker || total === 0) {
      return { total, done: 0, pending: total, pct: 0 };
    }
    let done = 0;
    classStudents.forEach((s) => {
      if (activeTracker.checkedMap?.[s.id]) done++;
    });
    const pending = Math.max(0, total - done);
    const pct = total > 0 ? Math.round((done / total) * 100) : 0;
    return { total, done, pending, pct };
  }, [classStudents, activeTracker]);

  const searchIndexedStudents = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    return classStudents
      .map((s, idx) => ({ student: s, originalIndex: idx + 1 }))
      .filter(({ student }) => {
        if (!q) return true;
        const name = String(student.fullName || student.name || '').toLowerCase();
        const code = String(student.studentId || '').toLowerCase();
        return name.includes(q) || code.includes(q);
      });
  }, [classStudents, studentSearch]);

  const visibleStudents = useMemo(() => {
    if (!activeTracker) return searchIndexedStudents;
    return filterStudentEntriesByViewMode(
      searchIndexedStudents,
      activeTracker.checkedMap || {},
      parentViewMode
    );
  }, [searchIndexedStudents, activeTracker, parentViewMode]);

  const pendingGroupedStudents = useMemo(
    () =>
      activeTracker
        ? filterStudentEntriesByViewMode(
            searchIndexedStudents,
            activeTracker.checkedMap || {},
            'pending_only'
          )
        : [],
    [searchIndexedStudents, activeTracker]
  );

  const doneGroupedStudents = useMemo(
    () =>
      activeTracker
        ? filterStudentEntriesByViewMode(
            searchIndexedStudents,
            activeTracker.checkedMap || {},
            'done_only'
          )
        : [],
    [searchIndexedStudents, activeTracker]
  );

  const postSearchMatches = useMemo(
    () => matchCatalogPosts(catalogPosts, postQuery, 8),
    [catalogPosts, postQuery]
  );

  const openCreateForm = (kind: TaskKind = defaultTaskKind, overrideClassId?: string) => {
    setEditingTrackerId(null);
    setFormTaskKind(kind);
    const defaultCid =
      overrideClassId ||
      (isAllClassesView ? classes[0]?.id : activeClass?.id) ||
      classes[0]?.id ||
      '';
    setFormTargetClassIds(defaultCid ? [defaultCid] : []);
    setFormTitle('');
    setFormSubtitle(weekContext?.weekLabel ? `${weekContext.weekLabel}` : '');
    setFormContentText('');
    setFormLinkedPosts([]);
    setFormExternalUrl('');
    setFormAttachments([]);
    setFormDueDate(getTodayYMD());
    const clsObj = classes.find((c) => c.id === defaultCid) || activeClass;
    const stLen = getStudentsForClass(clsObj, allStudents).length;
    setFormColumns(stLen > 20 ? 3 : stLen > 10 ? 2 : 1);
    setFormTheme(kind === 'homework' ? 'blue' : 'indigo');
    setPostQuery('');
    setLinkSubtitleDraft('');
    setUploadErrorMsg('');
    setShowForm(true);
    setShowTrackerListOnMobile(false);
  };

  const openEditForm = (tracker: ClassStudentTaskTracker) => {
    setEditingTrackerId(tracker.id);
    setFormTaskKind(tracker.taskKind || 'task');
    setFormTargetClassIds([tracker.classId]);
    setFormTitle(tracker.title);
    setFormSubtitle(tracker.subtitle || '');
    setFormContentText(tracker.contentText || '');
    setFormLinkedPosts(Array.isArray(tracker.linkedPosts) ? tracker.linkedPosts : []);
    setFormExternalUrl(tracker.externalUrl || '');
    setFormAttachments(Array.isArray(tracker.attachments) ? tracker.attachments : []);
    setFormDueDate(tracker.dueDate || '');
    setFormColumns(tracker.columns || 2);
    setFormTheme(tracker.themeColor || 'indigo');
    setPostQuery('');
    setLinkSubtitleDraft('');
    setUploadErrorMsg('');
    setShowForm(true);
    setShowTrackerListOnMobile(false);
  };

  const handleAddLinkedPostOption = (opt: CatalogPostOption) => {
    const newItem: HomeworkLinkedPost = {
      postCode: opt.postCode,
      postId: opt.id,
      collectionName: opt.collectionName,
      title: opt.title,
      ...(linkSubtitleDraft.trim() ? { subtitle: linkSubtitleDraft.trim() } : {}),
    };
    setFormLinkedPosts((prev) => {
      if (
        prev.some(
          (p) =>
            p.postId === newItem.postId &&
            p.postCode === newItem.postCode &&
            (p.subtitle || '') === (newItem.subtitle || '')
        )
      ) {
        return prev;
      }
      return [...prev, newItem];
    });
    if (!formTitle.trim()) {
      setFormTitle(
        formTaskKind === 'homework'
          ? `Homework: ${opt.title}`
          : opt.title
      );
    }
    setPostQuery('');
    setLinkSubtitleDraft('');
    setShowPostSuggestions(false);
  };

  const handleUploadFilesToR2 = async (fileList: FileList | File[]) => {
    const arr = Array.from(fileList || []);
    if (arr.length === 0) return;
    setIsUploadingR2(true);
    setUploadErrorMsg('');
    const targetClsId = formTargetClassIds[0] || activeClass?.id || 'shared';
    const targetMonth = weekContext?.monthKey || getTodayYMD().slice(0, 7);

    const uploaded: HomeworkR2Attachment[] = [];
    try {
      for (let i = 0; i < arr.length; i += 1) {
        const f = arr[i];
        setUploadProgressText(`កំពុងផ្ទុក (${i + 1}/${arr.length}) ${f.name}...`);
        const att = await uploadHomeworkFileToR2(f, {
          classId: targetClsId,
          monthKey: targetMonth,
        });
        uploaded.push(att);
      }
      if (uploaded.length > 0) {
        setFormAttachments((prev) => [...prev, ...uploaded]);
      }
    } catch (err: any) {
      console.error('R2 attachment upload error:', err);
      setUploadErrorMsg(err?.message || 'បរាជ័យក្នុងការ Upload ទៅ Cloudflare R2');
    } finally {
      setIsUploadingR2(false);
      setUploadProgressText('');
    }
  };

  const handleRemoveFormAttachment = async (att: HomeworkR2Attachment) => {
    setFormAttachments((prev) => prev.filter((x) => x.id !== att.id));
    // Only delete from R2 immediately if no existing saved tracker still points to this key
    const usedElsewhere = allTrackers.some(
      (t) => t.id !== editingTrackerId && (t.attachments || []).some((a) => a.key === att.key)
    );
    if (att.key && !usedElsewhere) {
      try {
        await deleteR2File(att.key);
      } catch {
        // non-blocking cleanup
      }
    }
  };

  const handleSaveForm = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetIds = editingTrackerId
      ? [activeClass?.id || formTargetClassIds[0]].filter(Boolean)
      : formTargetClassIds.length > 0
        ? formTargetClassIds
        : activeClass?.id
          ? [activeClass.id]
          : [];
    if (targetIds.length === 0 || !formTitle.trim()) return;

    setIsSavingForm(true);
    const nowIso = new Date().toISOString();
    try {
      if (editingTrackerId) {
        const existing = allTrackers.find((t) => t.id === editingTrackerId);
        const patch = {
          taskKind: formTaskKind,
          title: formTitle.trim(),
          subtitle: formSubtitle.trim(),
          contentText: formContentText.trim(),
          linkedPosts: formLinkedPosts,
          externalUrl: formExternalUrl.trim(),
          attachments: formAttachments,
          dueDate: formDueDate.trim(),
          columns: formColumns,
          themeColor: formTheme,
          updatedAt: nowIso,
        };
        await homeworkR2Service.update(editingTrackerId, patch);
        setActiveTrackerId(editingTrackerId);
        if (existing) {
          const merged: ClassStudentTaskTracker = { ...existing, ...patch };
          onTrackersSaved?.([merged], false);
        }
      } else {
        const batchGroupId =
          targetIds.length > 1
            ? `hwgrp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`
            : '';
        const batchPayloads: Record<string, unknown>[] = targetIds.map((clsId) => {
          const targetCls = classes.find((c) => c.id === clsId);
          const resolvedDate = formDueDate.trim() || getTodayYMD();
          const resolvedMonthKey = weekContext?.monthKey || resolvedDate.slice(0, 7) || '';
          const resolvedWeekKey =
            weekContext?.weekKey ||
            (formTaskKind === 'homework' ? resolveWeekKeyForDate(resolvedDate) : undefined);
          const resolvedTeacherId =
            weekContext?.teacherId || String(targetCls?.teacherId || '').trim();
          const resolvedTeacherName =
            weekContext?.teacherName || String(targetCls?.teacherName || '').trim();

          return {
            id: `hw_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
            classId: clsId,
            taskKind: formTaskKind,
            title: formTitle.trim(),
            subtitle: formSubtitle.trim(),
            contentText: formContentText.trim(),
            linkedPosts: formLinkedPosts,
            externalUrl: formExternalUrl.trim(),
            attachments: formAttachments,
            dueDate: formDueDate.trim(),
            columns: formColumns,
            themeColor: formTheme,
            checkedMap: {},
            studentNotesMap: {},
            monthKey: resolvedMonthKey,
            ...(resolvedWeekKey ? { weekKey: resolvedWeekKey } : {}),
            ...(resolvedTeacherId ? { teacherId: resolvedTeacherId } : {}),
            ...(resolvedTeacherName ? { teacherName: resolvedTeacherName } : {}),
            ...(batchGroupId ? { batchGroupId } : {}),
            createdBy: currentUserName || '',
            createdAt: nowIso,
            updatedAt: nowIso,
          };
        });

        const savedBatch = await homeworkR2Service.addBatch(batchPayloads);
        const createdTrackers: ClassStudentTaskTracker[] = savedBatch
          .map((item) => normalizeTaskTracker(item))
          .filter((it): it is ClassStudentTaskTracker => Boolean(it));

        if (createdTrackers[0]) {
          if (createdTrackers[0].classId !== selectedClassId) {
            setSelectedClassId(createdTrackers[0].classId);
          }
          setActiveTrackerId(createdTrackers[0].id);
        }
        onTrackersSaved?.(createdTrackers, true);
      }
      setShowForm(false);
      setEditingTrackerId(null);
      setShowTrackerListOnMobile(false);
    } catch (err) {
      console.error('Failed to save homework/task tracker:', err);
      alert('មិនអាចរក្សាទុកកិច្ចការបានទេ សូមព្យាយាមម្តងទៀត។');
    } finally {
      setIsSavingForm(false);
    }
  };

  const handleDuplicateTracker = async (tracker: ClassStudentTaskTracker) => {
    if (!activeClass) return;
    const nowIso = new Date().toISOString();
    try {
      const createdId = await homeworkR2Service.add({
        classId: activeClass.id,
        taskKind: tracker.taskKind || 'task',
        title: `${tracker.title} (ចម្លង)`,
        subtitle: tracker.subtitle || '',
        contentText: tracker.contentText || '',
        linkedPosts: tracker.linkedPosts || [],
        externalUrl: tracker.externalUrl || '',
        attachments: tracker.attachments || [],
        dueDate: getTodayYMD(),
        columns: tracker.columns,
        themeColor: tracker.themeColor,
        checkedMap: {},
        studentNotesMap: {},
        monthKey: tracker.monthKey || '',
        ...(tracker.weekKey ? { weekKey: tracker.weekKey } : {}),
        ...(tracker.teacherId ? { teacherId: tracker.teacherId } : {}),
        ...(tracker.teacherName ? { teacherName: tracker.teacherName } : {}),
        createdBy: currentUserName || '',
        createdAt: nowIso,
        updatedAt: nowIso,
      });
      if (createdId) setActiveTrackerId(String(createdId));
    } catch (err) {
      console.error('Duplicate tracker error:', err);
    }
  };

  const handleDeleteTracker = async (tracker: ClassStudentTaskTracker) => {
    const ok = await confirmDialog({
      title: tracker.taskKind === 'homework' ? 'លុបកិច្ចការផ្ទះ' : 'លុបការងារតាមដានសិស្ស',
      message: `តើលោកអ្នកពិតជាចង់លុប "${tracker.title}" មែនទេ?`,
      confirmText: 'លុប',
      cancelText: 'បោះបង់',
      variant: 'danger',
    });
    if (!ok) return;
    try {
      await homeworkR2Service.delete(tracker.id);
      if (activeTrackerId === tracker.id) {
        setActiveTrackerId(null);
      }
    } catch (err) {
      console.error('Delete tracker error:', err);
    }
  };

  const handleToggleStudentCheck = async (studentId: string) => {
    if (!activeTracker) return;
    const nextVal = !activeTracker.checkedMap?.[studentId];
    const nextMap = { ...(activeTracker.checkedMap || {}), [studentId]: nextVal };
    if (!nextVal) delete nextMap[studentId];

    const updatedAt = new Date().toISOString();
    const updatedTracker: ClassStudentTaskTracker = {
      ...activeTracker,
      checkedMap: nextMap,
      updatedAt,
    };

    setAllTrackers((prev) => prev.map((t) => (t.id === activeTracker.id ? updatedTracker : t)));
    try {
      await homeworkR2Service.update(activeTracker.id, {
        checkedMap: nextMap,
        updatedAt,
      });
    } catch (err) {
      console.error('Failed to update student check:', err);
    }
  };

  const handleSaveStudentNote = async (studentId: string, rawNote: string) => {
    if (!activeTracker) return;
    const nextNotes = { ...(activeTracker.studentNotesMap || {}) };
    const clean = rawNote.trim();
    if (clean) {
      nextNotes[studentId] = clean;
    } else {
      delete nextNotes[studentId];
    }
    const updatedAt = new Date().toISOString();
    const updatedTracker: ClassStudentTaskTracker = {
      ...activeTracker,
      studentNotesMap: nextNotes,
      updatedAt,
    };
    setEditingNoteStudentId(null);
    setAllTrackers((prev) => prev.map((t) => (t.id === activeTracker.id ? updatedTracker : t)));
    try {
      await homeworkR2Service.update(activeTracker.id, {
        studentNotesMap: nextNotes,
        updatedAt,
      });
    } catch (err) {
      console.error('Failed saving student note:', err);
    }
  };

  const handleBulkToggleAll = async (checked: boolean) => {
    if (!activeTracker) return;
    const nextMap: Record<string, boolean> = {};
    if (checked) {
      classStudents.forEach((s) => {
        if (s?.id) nextMap[s.id] = true;
      });
    }
    const updatedAt = new Date().toISOString();
    const updatedTracker: ClassStudentTaskTracker = {
      ...activeTracker,
      checkedMap: nextMap,
      updatedAt,
    };
    setAllTrackers((prev) => prev.map((t) => (t.id === activeTracker.id ? updatedTracker : t)));
    try {
      await homeworkR2Service.update(activeTracker.id, {
        checkedMap: nextMap,
        updatedAt,
      });
    } catch (err) {
      console.error('Failed bulk check update:', err);
    }
  };

  const handleChangeColumns = async (cols: TrackerColumns) => {
    if (!activeTracker) return;
    setAllTrackers((prev) =>
      prev.map((t) => (t.id === activeTracker.id ? { ...t, columns: cols } : t))
    );
    try {
      await homeworkR2Service.update(activeTracker.id, {
        columns: cols,
        updatedAt: new Date().toISOString(),
      });
    } catch (err) {
      console.error('Failed to update tracker columns:', err);
    }
  };

  const handleChangeTheme = async (theme: TrackerThemeKey) => {
    if (!activeTracker) return;
    setAllTrackers((prev) =>
      prev.map((t) => (t.id === activeTracker.id ? { ...t, themeColor: theme } : t))
    );
    try {
      await homeworkR2Service.update(activeTracker.id, {
        themeColor: theme,
        updatedAt: new Date().toISOString(),
      });
    } catch (err) {
      console.error('Failed to update tracker theme:', err);
    }
  };

  const captureBoardCanvas = async (): Promise<HTMLCanvasElement> => {
    const node = captureCardRef.current;
    if (!node) throw new Error('Missing capture card');
    const { canvas } = await captureDomElementAsCanvas(node, {
      scale: exportScale,
      backgroundColor: '#ffffff',
      filter: (el) => {
        if (el instanceof Element && (el.classList.contains('no-screenshot') || el.classList.contains('no-print'))) {
          return false;
        }
        return true;
      },
    });
    return canvas;
  };

  const handleScreenshotDownload = async () => {
    if (!activeTracker || !activeClass) return;
    setCaptureStatus('capturing');
    setCaptureFeedback('កំពុងថតរូប...');
    try {
      const canvas = await captureBoardCanvas();
      const dataUrl = canvas.toDataURL('image/png');
      const safeClass = String(activeClass.className || activeClass.classCode || 'Class')
        .replace(/[\\/:*?"<>|]/g, '_')
        .trim();
      const safeTitle = String(activeTracker.title || 'Task')
        .replace(/[\\/:*?"<>|]/g, '_')
        .trim();
      const link = document.createElement('a');
      link.download = `Homework_${safeClass}_${safeTitle}_${getTodayYMD()}_x${exportScale}.png`;
      link.href = dataUrl;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setCaptureStatus('downloaded');
      setCaptureFeedback(`បានទាញយករូប (x${exportScale})!`);
      window.setTimeout(() => {
        setCaptureStatus('idle');
        setCaptureFeedback('');
      }, 2800);
    } catch (err) {
      console.error('Screenshot download failed:', err);
      setCaptureStatus('error');
      setCaptureFeedback('មិនអាចថតរូបបានទេ');
      window.setTimeout(() => {
        setCaptureStatus('idle');
        setCaptureFeedback('');
      }, 2800);
    }
  };

  const handleScreenshotCopy = async () => {
    if (!activeTracker) return;
    if (
      typeof navigator === 'undefined' ||
      !navigator.clipboard ||
      typeof (window as any).ClipboardItem === 'undefined'
    ) {
      await handleScreenshotDownload();
      return;
    }
    setCaptureStatus('capturing');
    setCaptureFeedback('កំពុង Copy...');
    try {
      const canvas = await captureBoardCanvas();
      const blob: Blob | null = await new Promise((resolve) =>
        canvas.toBlob((b) => resolve(b), 'image/png')
      );
      if (!blob) throw new Error('Blob failed');
      const ClipboardItemCtor = (window as any).ClipboardItem;
      await navigator.clipboard.write([new ClipboardItemCtor({ 'image/png': blob })]);
      setCaptureStatus('copied');
      setCaptureFeedback('បាន Copy រូប! Paste ផ្ញើ Telegram ភ្លាម');
      window.setTimeout(() => {
        setCaptureStatus('idle');
        setCaptureFeedback('');
      }, 3000);
    } catch (err) {
      console.error('Copy screenshot failed, falling back to download:', err);
      await handleScreenshotDownload();
    }
  };

  const handleCopyGroupChatText = async () => {
    if (!activeTracker || !activeClass) return;
    const text = buildParentReportTextSummary({
      tracker: activeTracker,
      className: String(activeClass.className || activeClass.classCode || ''),
      teacherName: activeTracker.teacherName || activeClass.teacherName,
      students: classStudents,
      viewMode: parentViewMode,
      includeContent: showHomeworkContent,
    });
    try {
      await navigator.clipboard.writeText(text);
      setCaptureStatus('copied');
      setCaptureFeedback('បាន Copy អត្ថបទ Group Chat!');
      window.setTimeout(() => {
        setCaptureStatus('idle');
        setCaptureFeedback('');
      }, 2800);
    } catch {
      window.prompt('Copy អត្ថបទខាងក្រោម៖', text);
    }
  };

  if (!isOpen || !mounted) return null;

  const palette = THEME_PALETTES[activeTracker?.themeColor || 'indigo'] || THEME_PALETTES.indigo;
  const activeCols: TrackerColumns = activeTracker?.columns || 2;
  const schoolLogoSrc = schoolProfile.schoolLogoUrl || '/logo.png';
  const schoolDisplayName =
    schoolProfile.schoolFullNameKh || schoolProfile.schoolName || 'សាលាអន្តរជាតិប្រេនស្តម';

  const renderStudentCheckCard = (student: any, originalIndex: number) => {
    if (!activeTracker) return null;
    const isDone = Boolean(activeTracker.checkedMap?.[student.id]);
    const fullName = String(student.fullName || student.name || 'គ្មានឈ្មោះ');
    const genderLabel = String(student.gender || '').trim();
    const studentNote = activeTracker.studentNotesMap?.[student.id] || '';
    const isEditingNote = editingNoteStudentId === student.id;

    return (
      <div
        key={student.id}
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: '0.22rem',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: compactRows ? '0.35rem' : '0.45rem',
            padding: compactRows ? '0.32rem 0.45rem' : '0.44rem 0.56rem',
            borderRadius: '10px',
            border: isDone ? '1.5px solid #34d399' : '1.5px solid #fca5a5',
            background: isDone ? '#ecfdf5' : '#fff1f2',
            color: '#0f172a',
            width: '100%',
            boxSizing: 'border-box',
          }}
        >
          <button
            type="button"
            onClick={() => handleToggleStudentCheck(student.id)}
            style={{
              flex: 1,
              minWidth: 0,
              display: 'flex',
              alignItems: 'center',
              gap: compactRows ? '0.35rem' : '0.45rem',
              background: 'none',
              border: 'none',
              padding: 0,
              textAlign: 'left',
              cursor: 'pointer',
              color: 'inherit',
            }}
          >
            <span
              style={{
                minWidth: '18px',
                fontSize: compactRows ? '0.7rem' : '0.74rem',
                fontWeight: 800,
                color: isDone ? '#059669' : '#be123c',
                textAlign: 'right',
                flexShrink: 0,
              }}
            >
              {originalIndex}.
            </span>

            <span
              style={{
                width: compactRows ? '18px' : '21px',
                height: compactRows ? '18px' : '21px',
                borderRadius: '6px',
                background: isDone ? '#10b981' : '#e11d48',
                color: '#ffffff',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
                fontSize: '0.72rem',
                fontWeight: 900,
              }}
            >
              {isDone ? '✓' : '✗'}
            </span>

            <div style={{ flex: 1, minWidth: 0 }}>
              <div
                style={{
                  fontSize: compactRows
                    ? activeCols === 3
                      ? '0.76rem'
                      : '0.82rem'
                    : activeCols === 3
                      ? '0.8rem'
                      : '0.88rem',
                  fontWeight: 800,
                  color: isDone ? '#065f46' : '#9f1239',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
                title={fullName}
              >
                {fullName}
              </div>
              {((showStudentId && student.studentId) ||
                (showGender && genderLabel) ||
                (showStudentNotesOnPoster && studentNote)) && (
                <div
                  style={{
                    fontSize: '0.66rem',
                    color: '#475569',
                    display: 'flex',
                    gap: '0.35rem',
                    flexWrap: 'wrap',
                  }}
                >
                  {showStudentId && student.studentId && <span>ID: {student.studentId}</span>}
                  {showGender && genderLabel && <span>{genderLabel}</span>}
                  {showStudentNotesOnPoster && studentNote && (
                    <span style={{ color: '#b45309', fontWeight: 700 }}>• {studentNote}</span>
                  )}
                </div>
              )}
            </div>
          </button>

          <button
            type="button"
            className="no-screenshot"
            onClick={(e) => {
              e.stopPropagation();
              if (isEditingNote) {
                setEditingNoteStudentId(null);
              } else {
                setEditingNoteStudentId(student.id);
                setNoteDraft(studentNote);
              }
            }}
            title="បន្ថែមចំណាំខ្លីសម្រាប់សិស្ស (ឧ. ឈប់, ភ្លេចសៀវភៅ)"
            style={{
              border: 'none',
              background: studentNote ? 'rgba(217, 119, 6, 0.16)' : 'rgba(148, 163, 184, 0.18)',
              color: studentNote ? '#b45309' : '#64748b',
              borderRadius: '5px',
              padding: '0.12rem 0.3rem',
              fontSize: '0.66rem',
              fontWeight: 700,
              cursor: 'pointer',
              flexShrink: 0,
            }}
          >
            ✎
          </button>
        </div>

        {isEditingNote && (
          <div
            className="no-screenshot"
            style={{
              display: 'flex',
              gap: '0.25rem',
              alignItems: 'center',
              paddingLeft: '0.4rem',
            }}
          >
            <input
              type="text"
              autoFocus
              value={noteDraft}
              onChange={(e) => setNoteDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void handleSaveStudentNote(student.id, noteDraft);
                } else if (e.key === 'Escape') {
                  setEditingNoteStudentId(null);
                }
              }}
              placeholder="ឧ. ឈប់ / ភ្លេចសៀវភៅ..."
              style={{
                flex: 1,
                padding: '0.2rem 0.42rem',
                borderRadius: '6px',
                border: '1px solid #cbd5e1',
                fontSize: '0.7rem',
                background: '#ffffff',
                color: '#0f172a',
              }}
            />
            <button
              type="button"
              onClick={() => handleSaveStudentNote(student.id, noteDraft)}
              style={{
                padding: '0.2rem 0.45rem',
                borderRadius: '6px',
                border: 'none',
                background: '#059669',
                color: '#ffffff',
                fontSize: '0.68rem',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              រក្សាទុក
            </button>
          </div>
        )}
      </div>
    );
  };

  const activeAttachments = activeTracker?.attachments || [];
  const activeImageAttachments = activeAttachments.filter((a) => a.kind === 'image');
  const activeFileAttachments = activeAttachments.filter((a) => a.kind !== 'image');
  const activeLinkedPosts = activeTracker?.linkedPosts || [];
  const hasRichContent = Boolean(
    activeTracker &&
      (activeTracker.contentText?.trim() ||
        activeAttachments.length > 0 ||
        activeLinkedPosts.length > 0 ||
        activeTracker.externalUrl?.trim())
  );

  const modalNode = (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 10050,
        background: 'rgba(15, 23, 42, 0.8)',
        backdropFilter: 'blur(6px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: isMobileViewport ? '0.35rem' : '0.85rem',
      }}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: '1280px',
          height: isMobileViewport ? '96vh' : '93vh',
          background: 'var(--modal-bg, #ffffff)',
          color: 'var(--text-primary, #0f172a)',
          borderRadius: '16px',
          border: '1px solid var(--border-color)',
          boxShadow: '0 24px 64px rgba(15, 23, 42, 0.45)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        }}
      >
        {/* Top Modal Header */}
        <div
          style={{
            padding: isMobileViewport ? '0.62rem 0.78rem' : '0.78rem 1.1rem',
            borderBottom: '1px solid var(--border-color)',
            background: 'var(--bg-secondary)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.55rem',
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', flexWrap: 'wrap' }}>
            <div
              style={{
                width: '34px',
                height: '34px',
                borderRadius: '10px',
                background: palette.headerBg,
                color: '#ffffff',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <AppIcon name="clipboard-check" size={18} />
            </div>
            <div>
              <div style={{ fontSize: '0.96rem', fontWeight: 800, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                <span>កិច្ចការផ្ទះ &amp; តាមដានការងារសិស្ស (Homework &amp; Checklist)</span>
                <span
                  style={{
                    fontSize: '0.68rem',
                    fontWeight: 700,
                    padding: '0.12rem 0.48rem',
                    borderRadius: '999px',
                    background:
                      r2SyncState.status === 'error'
                        ? 'rgba(239, 68, 68, 0.14)'
                        : r2SyncState.status === 'saving' || r2SyncState.status === 'loading'
                          ? 'rgba(245, 158, 11, 0.14)'
                          : 'rgba(16, 185, 129, 0.14)',
                    color:
                      r2SyncState.status === 'error'
                        ? '#dc2626'
                        : r2SyncState.status === 'saving' || r2SyncState.status === 'loading'
                          ? '#d97706'
                          : '#059669',
                    border:
                      r2SyncState.status === 'error'
                        ? '1px solid rgba(239, 68, 68, 0.35)'
                        : '1px solid rgba(16, 185, 129, 0.3)',
                  }}
                  title={
                    r2SyncState.error ||
                    'ទិន្នន័យ Homework និង Checklist ទាំងអស់ត្រូវរក្សាទុកដោយស្វ័យប្រវត្តិក្នុង Cloudflare R2 Database'
                  }
                >
                  {r2SyncState.status === 'saving'
                    ? '☁️ កំពុងរក្សាទុក R2...'
                    : r2SyncState.status === 'loading'
                      ? '☁️ កំពុងទាញ R2...'
                      : r2SyncState.status === 'error'
                        ? '☁️ R2 មានបញ្ហា'
                        : '☁️ Cloudflare R2 DB (ស្វ័យប្រវត្តិ)'}
                </span>
              </div>
              <div style={{ fontSize: '0.73rem', color: 'var(--text-secondary)' }}>
                រក្សាទុកក្នុង Cloudflare R2 • Check បានធ្វើ / មិនទាន់ធ្វើ • Screenshot ផ្ញើ Group មាតាបិតា
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.42rem', flexWrap: 'wrap' }}>
            {effectiveIsAdmin && (
              <button
                type="button"
                onClick={() => {
                  setShowForm(false);
                  if (isAllClassesView) {
                    setSelectedClassId(classes[0]?.id || '');
                    setReturnToAllClasses(false);
                  } else {
                    setSelectedClassId(ALL_CLASSES_KEY);
                    setReturnToAllClasses(false);
                  }
                }}
                style={{
                  padding: '0.38rem 0.68rem',
                  borderRadius: '8px',
                  border: isAllClassesView
                    ? '1px solid #4f46e5'
                    : '1px solid rgba(79, 70, 229, 0.35)',
                  background: isAllClassesView
                    ? 'linear-gradient(135deg, #4338ca, #6366f1)'
                    : 'rgba(99, 102, 241, 0.1)',
                  color: isAllClassesView ? '#ffffff' : '#4f46e5',
                  fontSize: '0.78rem',
                  fontWeight: 800,
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                }}
                title="មើលកិច្ចការផ្ទះរួមតាមថ្នាក់ទាំងអស់ (Admin)"
              >
                🌐 គ្រប់ថ្នាក់ ({classes.length})
              </button>
            )}

            <select
              aria-label="ជ្រើសរើសថ្នាក់រៀន"
              value={isAllClassesView ? ALL_CLASSES_KEY : activeClass?.id || ''}
              onChange={(e) => {
                setSelectedClassId(e.target.value);
                setShowForm(false);
                setReturnToAllClasses(false);
              }}
              style={{
                padding: '0.38rem 0.65rem',
                borderRadius: '8px',
                border: '1px solid var(--border-color)',
                background: 'var(--main-bg)',
                color: 'var(--text-primary)',
                fontSize: '0.82rem',
                fontWeight: 700,
                maxWidth: '240px',
              }}
            >
              {effectiveIsAdmin && (
                <option value={ALL_CLASSES_KEY}>
                  🌐 គ្រប់ថ្នាក់ទាំងអស់ ({classes.length} ថ្នាក់)
                </option>
              )}
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  ថ្នាក់ {c.className} {c.classCode ? `(${c.classCode})` : ''}
                </option>
              ))}
            </select>

            {isMobileViewport && !isAllClassesView && (
              <button
                type="button"
                onClick={() => setShowTrackerListOnMobile((v) => !v)}
                style={{
                  padding: '0.38rem 0.65rem',
                  borderRadius: '8px',
                  border: '1px solid var(--border-color)',
                  background: showTrackerListOnMobile ? '#4f46e5' : 'var(--main-bg)',
                  color: showTrackerListOnMobile ? '#ffffff' : 'var(--text-primary)',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                📋 បញ្ជី ({classTrackers.length})
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '8px',
                border: '1px solid var(--border-color)',
                background: 'var(--main-bg)',
                color: 'var(--text-primary)',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
              }}
              title="បិទ"
            >
              <AppIcon name="x" size={16} />
            </button>
          </div>
        </div>

        {/* Body Layout */}
        <div
          style={{
            flex: 1,
            minHeight: 0,
            display: 'flex',
            flexDirection: isMobileViewport ? 'column' : 'row',
            overflow: 'hidden',
          }}
        >
          {/* Left Panel: Trackers & Homeworks List (Hidden in Admin All-Classes Overview) */}
          {!isAllClassesView &&
            (!isMobileViewport || showTrackerListOnMobile || (classTrackers.length === 0 && !showForm)) && (
            <aside
              style={{
                width: isMobileViewport ? '100%' : '290px',
                maxHeight: isMobileViewport ? '42vh' : 'none',
                flexShrink: 0,
                borderRight: isMobileViewport ? 'none' : '1px solid var(--border-color)',
                borderBottom: isMobileViewport ? '1px solid var(--border-color)' : 'none',
                background: 'var(--bg-secondary)',
                padding: '0.72rem',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.52rem',
                overflowY: 'auto',
              }}
            >
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.35rem' }}>
                <button
                  type="button"
                  onClick={() => openCreateForm('homework')}
                  style={{
                    padding: '0.48rem 0.45rem',
                    borderRadius: '9px',
                    border: 'none',
                    background: 'linear-gradient(135deg, #2563eb, #4f46e5)',
                    color: '#ffffff',
                    fontSize: '0.78rem',
                    fontWeight: 800,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '0.28rem',
                  }}
                >
                  <AppIcon name="plus" size={14} />
                  <span>+ កិច្ចការផ្ទះ</span>
                </button>
                <button
                  type="button"
                  onClick={() => openCreateForm('task')}
                  style={{
                    padding: '0.48rem 0.45rem',
                    borderRadius: '9px',
                    border: '1px solid var(--border-color)',
                    background: 'var(--main-bg)',
                    color: 'var(--text-primary)',
                    fontSize: '0.76rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '0.25rem',
                  }}
                >
                  <AppIcon name="plus" size={13} />
                  <span>ការងារទូទៅ</span>
                </button>
              </div>

              {/* Category Filter Tabs */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(3, 1fr)',
                  gap: '0.22rem',
                  padding: '0.2rem',
                  borderRadius: '8px',
                  background: 'var(--main-bg)',
                  border: '1px solid var(--border-color)',
                }}
              >
                {(
                  [
                    ['all', 'ទាំងអស់'],
                    ['homework', '📚 Homework'],
                    ['task', '✓ ផ្សេងៗ'],
                  ] as const
                ).map(([k, lbl]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setTrackerListFilter(k)}
                    style={{
                      padding: '0.24rem 0.25rem',
                      borderRadius: '6px',
                      border: 'none',
                      background: trackerListFilter === k ? '#4f46e5' : 'transparent',
                      color: trackerListFilter === k ? '#ffffff' : 'var(--text-secondary)',
                      fontSize: '0.68rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    {lbl}
                  </button>
                ))}
              </div>

              <div style={{ fontSize: '0.72rem', fontWeight: 800, color: 'var(--text-secondary)' }}>
                បញ្ជីថ្នាក់ {activeClass?.className || ''} ({classTrackers.length})
              </div>

              {isLoading ? (
                <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', padding: '0.6rem' }}>
                  កំពុងផ្ទុកបញ្ជី...
                </div>
              ) : classTrackers.length === 0 ? (
                <div
                  style={{
                    padding: '0.9rem 0.7rem',
                    borderRadius: '10px',
                    border: '1px dashed var(--border-color)',
                    textAlign: 'center',
                    fontSize: '0.76rem',
                    color: 'var(--text-secondary)',
                    lineHeight: 1.5,
                  }}
                >
                  មិនទាន់មានកិច្ចការផ្ទះ ឬការងារតាមដានទេ។ ចុច <strong>«+ កិច្ចការផ្ទះ»</strong> ដើម្បីបង្កើត!
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                  {classTrackers.map((tr) => {
                    const isSelected = activeTracker?.id === tr.id && !showForm;
                    const trDone = classStudents.filter((s) => tr.checkedMap?.[s.id]).length;
                    const trPct =
                      classStudents.length > 0
                        ? Math.round((trDone / classStudents.length) * 100)
                        : 0;
                    const trPal = THEME_PALETTES[tr.themeColor] || THEME_PALETTES.indigo;
                    return (
                      <div
                        key={tr.id}
                        onClick={() => {
                          setShowForm(false);
                          setActiveTrackerId(tr.id);
                          setShowTrackerListOnMobile(false);
                        }}
                        style={{
                          padding: '0.55rem 0.62rem',
                          borderRadius: '10px',
                          border: isSelected
                            ? `1.5px solid ${trPal.accent}`
                            : '1px solid var(--border-color)',
                          background: isSelected ? 'var(--main-bg)' : 'transparent',
                          cursor: 'pointer',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '0.28rem',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '0.32rem' }}>
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.28rem' }}>
                              <span
                                style={{
                                  fontSize: '0.62rem',
                                  fontWeight: 800,
                                  padding: '0.06rem 0.32rem',
                                  borderRadius: '4px',
                                  background:
                                    tr.taskKind === 'homework'
                                      ? 'rgba(37, 99, 235, 0.14)'
                                      : 'rgba(100, 116, 139, 0.14)',
                                  color: tr.taskKind === 'homework' ? '#2563eb' : '#475569',
                                  flexShrink: 0,
                                }}
                              >
                                {tr.taskKind === 'homework' ? 'HW' : 'Task'}
                              </span>
                              <div
                                style={{
                                  fontSize: '0.8rem',
                                  fontWeight: 800,
                                  color: 'var(--text-primary)',
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                  whiteSpace: 'nowrap',
                                }}
                                title={tr.title}
                              >
                                {tr.title}
                              </div>
                            </div>
                            <div style={{ fontSize: '0.68rem', color: 'var(--text-secondary)', marginTop: '0.1rem', display: 'flex', flexWrap: 'wrap', gap: '0.24rem', alignItems: 'center' }}>
                              <span>{tr.dueDate ? formatDateToDMY(tr.dueDate) : 'គ្មានថ្ងៃកំណត់'}</span>
                              {getTrackerAuthorName(tr, activeClass) && (
                                <span
                                  style={{
                                    padding: '0.02rem 0.3rem',
                                    borderRadius: '999px',
                                    background: 'rgba(100, 116, 139, 0.14)',
                                    color: 'var(--text-primary)',
                                    fontWeight: 700,
                                    fontSize: '0.62rem',
                                  }}
                                >
                                  👨‍🏫 {getTrackerAuthorName(tr, activeClass)}
                                </span>
                              )}
                              {tr.attachments && tr.attachments.length > 0 && <span>· 📎{tr.attachments.length}</span>}
                              {tr.linkedPosts && tr.linkedPosts.length > 0 && <span>· 🔗{tr.linkedPosts.length}</span>}
                            </div>
                          </div>
                          <span
                            style={{
                              fontSize: '0.69rem',
                              fontWeight: 800,
                              padding: '0.1rem 0.4rem',
                              borderRadius: '999px',
                              background: trPal.softBg,
                              color: trPal.accent,
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {trDone}/{classStudents.length}
                          </span>
                        </div>

                        <div
                          style={{
                            width: '100%',
                            height: '4px',
                            borderRadius: '999px',
                            background: 'rgba(148, 163, 184, 0.25)',
                            overflow: 'hidden',
                          }}
                        >
                          <div
                            style={{
                              width: `${trPct}%`,
                              height: '100%',
                              background: trPal.accent,
                              borderRadius: '999px',
                            }}
                          />
                        </div>

                        <div
                          onClick={(e) => e.stopPropagation()}
                          style={{ display: 'flex', gap: '0.28rem', justifyContent: 'flex-end' }}
                        >
                          <button
                            type="button"
                            onClick={() => openEditForm(tr)}
                            style={{
                              padding: '0.14rem 0.38rem',
                              borderRadius: '5px',
                              border: '1px solid var(--border-color)',
                              background: 'var(--main-bg)',
                              color: 'var(--text-secondary)',
                              fontSize: '0.66rem',
                              fontWeight: 700,
                              cursor: 'pointer',
                            }}
                          >
                            កែ
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDuplicateTracker(tr)}
                            style={{
                              padding: '0.14rem 0.38rem',
                              borderRadius: '5px',
                              border: '1px solid var(--border-color)',
                              background: 'var(--main-bg)',
                              color: 'var(--text-secondary)',
                              fontSize: '0.66rem',
                              fontWeight: 700,
                              cursor: 'pointer',
                            }}
                          >
                            ចម្លង
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteTracker(tr)}
                            style={{
                              padding: '0.14rem 0.38rem',
                              borderRadius: '5px',
                              border: '1px solid rgba(239, 68, 68, 0.35)',
                              background: 'rgba(239, 68, 68, 0.1)',
                              color: '#ef4444',
                              fontSize: '0.66rem',
                              fontWeight: 700,
                              cursor: 'pointer',
                            }}
                          >
                            លុប
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </aside>
          )}

          {/* Right Panel: Rich Homework Form OR Student Checklist + Parent Group Chat Poster */}
          <div
            style={{
              flex: 1,
              minWidth: 0,
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden',
              background: 'var(--main-bg)',
            }}
          >
            {showForm ? (
              /* RICH HOMEWORK / TASK FORM (1. Title + 2. Content (Text / R2 Photos & Files / App Posts) + Assign Classes) */
              <div style={{ flex: 1, overflowY: 'auto', padding: isMobileViewport ? '0.75rem' : '1.15rem 1.4rem' }}>
                <form
                  onSubmit={handleSaveForm}
                  style={{
                    maxWidth: '780px',
                    margin: '0 auto',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.85rem',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
                    <div style={{ fontSize: '1.02rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                      {editingTrackerId
                        ? formTaskKind === 'homework'
                          ? 'កែប្រែកិច្ចការផ្ទះ (Homework)'
                          : 'កែប្រែការងារតាមដាន'
                        : formTaskKind === 'homework'
                          ? 'បន្ថែមកិច្ចការផ្ទះថ្មី (Assign Homework to Class)'
                          : 'បង្កើតការងារតាមដានសិស្សថ្មី'}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setShowForm(false);
                        setEditingTrackerId(null);
                      }}
                      style={{
                        padding: '0.35rem 0.7rem',
                        borderRadius: '8px',
                        border: '1px solid var(--border-color)',
                        background: 'var(--bg-secondary)',
                        color: 'var(--text-secondary)',
                        fontSize: '0.78rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      ← ត្រឡប់ទៅបញ្ជី
                    </button>
                  </div>

                  {/* Type + Due Date + Columns */}
                  <div style={{ display: 'grid', gridTemplateColumns: isMobileViewport ? '1fr' : '1.2fr 1fr 1fr', gap: '0.55rem' }}>
                    <div>
                      <div style={{ fontSize: '0.74rem', fontWeight: 700, marginBottom: '0.25rem' }}>ប្រភេទ</div>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.3rem' }}>
                        {(
                          [
                            ['homework', '📚 កិច្ចការផ្ទះ'],
                            ['task', '✓ ការងារទូទៅ'],
                          ] as const
                        ).map(([tk, lbl]) => (
                          <button
                            key={tk}
                            type="button"
                            onClick={() => {
                              setFormTaskKind(tk);
                              setFormTheme(tk === 'homework' ? 'blue' : 'indigo');
                            }}
                            style={{
                              padding: '0.42rem 0.5rem',
                              borderRadius: '8px',
                              border: formTaskKind === tk ? '1.5px solid #4f46e5' : '1px solid var(--border-color)',
                              background: formTaskKind === tk ? 'rgba(79, 70, 229, 0.14)' : 'var(--bg-secondary)',
                              color: formTaskKind === tk ? '#4f46e5' : 'var(--text-primary)',
                              fontSize: '0.78rem',
                              fontWeight: 700,
                              cursor: 'pointer',
                            }}
                          >
                            {lbl}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <div style={{ fontSize: '0.74rem', fontWeight: 700, marginBottom: '0.25rem' }}>ថ្ងៃកំណត់ (Due Date)</div>
                      <input
                        type="date"
                        value={formDueDate}
                        onChange={(e) => setFormDueDate(e.target.value)}
                        style={{
                          width: '100%',
                          padding: '0.42rem 0.55rem',
                          borderRadius: '8px',
                          border: '1px solid var(--border-color)',
                          background: 'var(--bg-secondary)',
                          color: 'var(--text-primary)',
                          fontSize: '0.8rem',
                          boxSizing: 'border-box',
                        }}
                      />
                    </div>

                    <div>
                      <div style={{ fontSize: '0.74rem', fontWeight: 700, marginBottom: '0.25rem' }}>ជួរឈរបញ្ជី (Columns)</div>
                      <select
                        value={String(formColumns)}
                        onChange={(e) => setFormColumns(Number(e.target.value) as TrackerColumns)}
                        style={{
                          width: '100%',
                          padding: '0.42rem 0.55rem',
                          borderRadius: '8px',
                          border: '1px solid var(--border-color)',
                          background: 'var(--bg-secondary)',
                          color: 'var(--text-primary)',
                          fontSize: '0.8rem',
                        }}
                      >
                        <option value="1">1 ជួរឈរ (បញ្ឈរទូរស័ព្ទ)</option>
                        <option value="2">2 ជួរឈរ</option>
                        <option value="3">3 ជួរឈរ</option>
                      </select>
                    </div>
                  </div>

                  {/* Assign to Class(es) */}
                  {!editingTrackerId && classes.length > 0 && (
                    <div
                      style={{
                        padding: '0.68rem 0.8rem',
                        borderRadius: '10px',
                        border: '1px solid var(--border-color)',
                        background: 'var(--bg-secondary)',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.4rem' }}>
                        <span style={{ fontSize: '0.78rem', fontWeight: 800 }}>
                          ដាក់ឱ្យថ្នាក់រៀន (Assign to Class — {formTargetClassIds.length} ថ្នាក់)
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setFormTargetClassIds(
                              formTargetClassIds.length === classes.length
                                ? activeClass?.id
                                  ? [activeClass.id]
                                  : []
                                : classes.map((c) => c.id)
                            )
                          }
                          style={{
                            border: 'none',
                            background: 'none',
                            color: '#4f46e5',
                            fontSize: '0.74rem',
                            fontWeight: 700,
                            cursor: 'pointer',
                          }}
                        >
                          {formTargetClassIds.length === classes.length ? 'ជ្រើសតែ ១ ថ្នាក់' : 'ជ្រើសគ្រប់ថ្នាក់'}
                        </button>
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
                        {classes.map((cls) => {
                          const checked = formTargetClassIds.includes(cls.id);
                          return (
                            <label
                              key={cls.id}
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '0.32rem',
                                padding: '0.28rem 0.6rem',
                                borderRadius: '999px',
                                border: checked ? '1.5px solid #4f46e5' : '1px solid var(--border-color)',
                                background: checked ? 'rgba(79, 70, 229, 0.14)' : 'var(--main-bg)',
                                color: checked ? '#4f46e5' : 'var(--text-primary)',
                                fontSize: '0.76rem',
                                fontWeight: checked ? 700 : 600,
                                cursor: 'pointer',
                              }}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={(e) => {
                                  if (e.target.checked) {
                                    setFormTargetClassIds((prev) => Array.from(new Set([...prev, cls.id])));
                                  } else {
                                    setFormTargetClassIds((prev) => prev.filter((id) => id !== cls.id));
                                  }
                                }}
                              />
                              <span>
                                {cls.className} {cls.classCode ? `(${cls.classCode})` : ''}
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* 1. TITLE */}
                  <div
                    style={{
                      padding: '0.72rem 0.85rem',
                      borderRadius: '12px',
                      border: '1px solid var(--border-color)',
                      background: 'var(--bg-secondary)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '0.45rem',
                    }}
                  >
                    <label style={{ fontSize: '0.82rem', fontWeight: 800 }}>
                      ១. ចំណងជើងកិច្ចការផ្ទះ (Title) <span style={{ color: '#ef4444' }}>*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={formTitle}
                      onChange={(e) => setFormTitle(e.target.value)}
                      placeholder="ឧ. Unit 4 Workbook ទំព័រ ១២-១៣ ឬ សរសេរអក្សរផ្ចង់..."
                      style={{
                        width: '100%',
                        padding: '0.5rem 0.68rem',
                        borderRadius: '8px',
                        border: '1px solid var(--border-color)',
                        background: 'var(--main-bg)',
                        color: 'var(--text-primary)',
                        fontSize: '0.86rem',
                        fontWeight: 700,
                        boxSizing: 'border-box',
                      }}
                    />
                    <input
                      type="text"
                      value={formSubtitle}
                      onChange={(e) => setFormSubtitle(e.target.value)}
                      placeholder="ចំណងជើងរង / សប្តាហ៍ / ចំណាំខ្លី (ស្រេចចិត្ត)..."
                      style={{
                        width: '100%',
                        padding: '0.42rem 0.65rem',
                        borderRadius: '8px',
                        border: '1px solid var(--border-color)',
                        background: 'var(--main-bg)',
                        color: 'var(--text-primary)',
                        fontSize: '0.8rem',
                        boxSizing: 'border-box',
                      }}
                    />
                  </div>

                  {/* 2. CONTENT OF HOMEWORK (Text, App Posts, Cloudflare R2 Photos/Files, External Link) */}
                  <div
                    style={{
                      padding: '0.78rem 0.85rem',
                      borderRadius: '12px',
                      border: '1px solid rgba(59, 130, 246, 0.35)',
                      background: 'var(--bg-secondary)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '0.68rem',
                    }}
                  >
                    <div style={{ fontSize: '0.84rem', fontWeight: 800, color: '#2563eb' }}>
                      ២. ខ្លឹមសារកិច្ចការផ្ទះ (Text • រូបភាព/ហ្វាល់ R2 • មេរៀនក្នុង App)
                    </div>

                    {/* 2a. Text Content */}
                    <div>
                      <div style={{ fontSize: '0.74rem', fontWeight: 700, marginBottom: '0.25rem' }}>
                        សេចក្តីណែនាំ / អក្សរលំហាត់ (Text)
                      </div>
                      <textarea
                        rows={3}
                        value={formContentText}
                        onChange={(e) => setFormContentText(e.target.value)}
                        placeholder="សរសេរលម្អិតពីកិច្ចការផ្ទះ លេខទំព័រ សំណួរ ឬលក្ខខណ្ឌដាក់ឱ្យសិស្ស..."
                        style={{
                          width: '100%',
                          padding: '0.5rem 0.65rem',
                          borderRadius: '8px',
                          border: '1px solid var(--border-color)',
                          background: 'var(--main-bg)',
                          color: 'var(--text-primary)',
                          fontSize: '0.82rem',
                          resize: 'vertical',
                          boxSizing: 'border-box',
                          fontFamily: 'inherit',
                        }}
                      />
                    </div>

                    {/* 2b. Link In-App Content (Posts / Lessons / Methodologies) */}
                    <div ref={postSuggestRef} style={{ position: 'relative' }}>
                      <div style={{ fontSize: '0.74rem', fontWeight: 700, marginBottom: '0.25rem' }}>
                        ភ្ជាប់មេរៀន / ខ្លឹមសារក្នុង App (វាយ #លេខកូដ ឬ ឈ្មោះមេរៀន)
                      </div>
                      <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                        <input
                          type="text"
                          value={postQuery}
                          onFocus={() => setShowPostSuggestions(true)}
                          onChange={(e) => {
                            setPostQuery(e.target.value);
                            setShowPostSuggestions(true);
                          }}
                          placeholder={
                            isLoadingCatalog
                              ? 'កំពុងផ្ទុកមេរៀនក្នុង App...'
                              : 'ឧ. 3816 ឬ Christmas Songs...'
                          }
                          style={{
                            flex: 2,
                            minWidth: '180px',
                            padding: '0.42rem 0.6rem',
                            borderRadius: '8px',
                            border: '1px solid var(--border-color)',
                            background: 'var(--main-bg)',
                            color: 'var(--text-primary)',
                            fontSize: '0.8rem',
                          }}
                        />
                        <input
                          type="text"
                          value={linkSubtitleDraft}
                          onChange={(e) => setLinkSubtitleDraft(e.target.value)}
                          placeholder="ផ្នែករង (ឧ. Part B, Page 4)..."
                          style={{
                            flex: 1,
                            minWidth: '130px',
                            padding: '0.42rem 0.6rem',
                            borderRadius: '8px',
                            border: '1px solid var(--border-color)',
                            background: 'var(--main-bg)',
                            color: 'var(--text-primary)',
                            fontSize: '0.78rem',
                          }}
                        />
                      </div>

                      {showPostSuggestions && postSearchMatches.suggestions.length > 0 && (
                        <div
                          style={{
                            position: 'absolute',
                            top: '100%',
                            left: 0,
                            right: 0,
                            zIndex: 40,
                            marginTop: '0.25rem',
                            maxHeight: '210px',
                            overflowY: 'auto',
                            background: 'var(--modal-bg, #ffffff)',
                            border: '1px solid var(--border-color)',
                            borderRadius: '10px',
                            boxShadow: '0 12px 32px rgba(0,0,0,0.22)',
                          }}
                        >
                          {postSearchMatches.suggestions.map((opt) => (
                            <button
                              key={`${opt.collectionName}_${opt.id}`}
                              type="button"
                              onClick={() => handleAddLinkedPostOption(opt)}
                              style={{
                                width: '100%',
                                textAlign: 'left',
                                padding: '0.45rem 0.68rem',
                                border: 'none',
                                borderBottom: '1px solid var(--border-color)',
                                background: 'transparent',
                                color: 'var(--text-primary)',
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                gap: '0.4rem',
                                fontSize: '0.78rem',
                              }}
                            >
                              <span style={{ fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                <span style={{ color: '#2563eb', marginRight: '0.35rem' }}>
                                  #{opt.postCode || opt.id}
                                </span>
                                {opt.title}
                              </span>
                              <span style={{ fontSize: '0.68rem', color: 'var(--text-secondary)', flexShrink: 0 }}>
                                {opt.collectionName === 'methodologies' ? 'វិធីសាស្ត្រ' : 'មេរៀន'} + បន្ថែម
                              </span>
                            </button>
                          ))}
                        </div>
                      )}

                      {formLinkedPosts.length > 0 && (
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem', marginTop: '0.45rem' }}>
                          {formLinkedPosts.map((lp, idx) => (
                            <span
                              key={`${lp.postId}_${idx}`}
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '0.32rem',
                                padding: '0.24rem 0.5rem',
                                borderRadius: '8px',
                                background: 'rgba(59, 130, 246, 0.12)',
                                border: '1px solid rgba(59, 130, 246, 0.35)',
                                color: '#1d4ed8',
                                fontSize: '0.74rem',
                                fontWeight: 700,
                              }}
                            >
                              <a
                                href={buildTopicPostViewHref(lp.postCode, lp.postId)}
                                target="_blank"
                                rel="noopener noreferrer"
                                style={{ color: 'inherit', textDecoration: 'none' }}
                              >
                                #{lp.postCode || lp.postId} · {lp.title}
                                {lp.subtitle ? ` (${lp.subtitle})` : ''}
                              </a>
                              <button
                                type="button"
                                onClick={() =>
                                  setFormLinkedPosts((prev) => prev.filter((_, i) => i !== idx))
                                }
                                style={{
                                  border: 'none',
                                  background: 'none',
                                  color: '#dc2626',
                                  fontWeight: 900,
                                  cursor: 'pointer',
                                  padding: 0,
                                }}
                              >
                                ×
                              </button>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* 2c. Cloudflare R2 Photo / PDF / File Attachments */}
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.35rem', marginBottom: '0.3rem' }}>
                        <span style={{ fontSize: '0.74rem', fontWeight: 700 }}>
                          រូបភាព / PDF / ឯកសារកិច្ចការផ្ទះ (រក្សាទុកក្នុង Cloudflare R2)
                        </span>
                        <span style={{ fontSize: '0.68rem', color: '#0284c7', fontWeight: 700 }}>
                          ☁️ R2 Cloud Storage
                        </span>
                      </div>
                      <input
                        ref={r2FileInputRef}
                        type="file"
                        multiple
                        accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,audio/*,video/*"
                        style={{ display: 'none' }}
                        onChange={(e) => {
                          if (e.target.files) {
                            void handleUploadFilesToR2(e.target.files);
                          }
                          e.target.value = '';
                        }}
                      />
                      <button
                        type="button"
                        disabled={isUploadingR2}
                        onClick={() => r2FileInputRef.current?.click()}
                        style={{
                          width: '100%',
                          padding: '0.62rem 0.75rem',
                          borderRadius: '9px',
                          border: '1.5px dashed rgba(14, 165, 233, 0.65)',
                          background: 'rgba(14, 165, 233, 0.08)',
                          color: '#0369a1',
                          fontSize: '0.8rem',
                          fontWeight: 700,
                          cursor: isUploadingR2 ? 'wait' : 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '0.4rem',
                        }}
                      >
                        <AppIcon name="upload" size={16} />
                        <span>
                          {isUploadingR2
                            ? uploadProgressText || 'កំពុង Upload ទៅ Cloudflare R2...'
                            : '+ ជ្រើសរូបភាព / PDF / ឯកសារ បញ្ចូលទៅ Cloudflare R2'}
                        </span>
                      </button>

                      {uploadErrorMsg && (
                        <div style={{ marginTop: '0.35rem', fontSize: '0.74rem', color: '#dc2626', fontWeight: 700 }}>
                          ⚠️ {uploadErrorMsg}
                        </div>
                      )}

                      {formAttachments.length > 0 && (
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: '0.45rem', marginTop: '0.5rem' }}>
                          {formAttachments.map((att, idx) => {
                            const meta = getAttachmentFileTypeMeta(att.originalName, att.mimeType);
                            return (
                              <div
                                key={att.id}
                                style={{
                                  padding: '0.38rem',
                                  borderRadius: '9px',
                                  border: '1px solid var(--border-color)',
                                  background: 'var(--main-bg)',
                                  display: 'flex',
                                  flexDirection: 'column',
                                  gap: '0.28rem',
                                }}
                              >
                                {att.kind === 'image' ? (
                                  <img
                                    src={att.proxyUrl || att.url}
                                    alt={att.originalName}
                                    onClick={() =>
                                      setViewerState({
                                        attachments: formAttachments.map(toTopicAttachmentViewerItem),
                                        index: idx,
                                        title: formTitle || 'ឯកសារកិច្ចការផ្ទះ',
                                      })
                                    }
                                    style={{
                                      width: '100%',
                                      height: '84px',
                                      objectFit: 'cover',
                                      borderRadius: '6px',
                                      cursor: 'pointer',
                                    }}
                                  />
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setViewerState({
                                        attachments: formAttachments.map(toTopicAttachmentViewerItem),
                                        index: idx,
                                        title: formTitle || 'ឯកសារកិច្ចការផ្ទះ',
                                      })
                                    }
                                    style={{
                                      height: '58px',
                                      borderRadius: '6px',
                                      border: 'none',
                                      background: meta.bg,
                                      color: meta.color,
                                      fontWeight: 800,
                                      fontSize: '0.82rem',
                                      cursor: 'pointer',
                                    }}
                                  >
                                    {meta.label}
                                  </button>
                                )}
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.25rem' }}>
                                  <span
                                    style={{
                                      fontSize: '0.68rem',
                                      fontWeight: 600,
                                      overflow: 'hidden',
                                      textOverflow: 'ellipsis',
                                      whiteSpace: 'nowrap',
                                      flex: 1,
                                    }}
                                    title={att.originalName}
                                  >
                                    {att.originalName}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => void handleRemoveFormAttachment(att)}
                                    style={{
                                      border: 'none',
                                      background: 'rgba(239, 68, 68, 0.12)',
                                      color: '#ef4444',
                                      borderRadius: '4px',
                                      padding: '0.1rem 0.32rem',
                                      fontSize: '0.68rem',
                                      fontWeight: 800,
                                      cursor: 'pointer',
                                    }}
                                    title="លុបឯកសារចេញពី R2"
                                  >
                                    លុប
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {/* 2d. Optional External Link */}
                    <div>
                      <div style={{ fontSize: '0.74rem', fontWeight: 700, marginBottom: '0.22rem' }}>
                        Link ខាងក្រៅបន្ថែម (YouTube / Google Docs / Quizizz — ស្រេចចិត្ត)
                      </div>
                      <input
                        type="url"
                        value={formExternalUrl}
                        onChange={(e) => setFormExternalUrl(e.target.value)}
                        placeholder="https://..."
                        style={{
                          width: '100%',
                          padding: '0.42rem 0.6rem',
                          borderRadius: '8px',
                          border: '1px solid var(--border-color)',
                          background: 'var(--main-bg)',
                          color: 'var(--text-primary)',
                          fontSize: '0.8rem',
                          boxSizing: 'border-box',
                        }}
                      />
                    </div>
                  </div>

                  {/* Theme Colors + Save Bar */}
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      flexWrap: 'wrap',
                      gap: '0.6rem',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
                      <span style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--text-secondary)' }}>ពណ៌របាយការណ៍៖</span>
                      {(Object.keys(THEME_PALETTES) as TrackerThemeKey[]).map((tk) => (
                        <button
                          key={tk}
                          type="button"
                          onClick={() => setFormTheme(tk)}
                          title={THEME_PALETTES[tk].label}
                          style={{
                            width: '22px',
                            height: '22px',
                            borderRadius: '50%',
                            background: THEME_PALETTES[tk].accent,
                            border: formTheme === tk ? '2.5px solid var(--text-primary)' : '1px solid transparent',
                            cursor: 'pointer',
                            padding: 0,
                          }}
                        />
                      ))}
                    </div>

                    <div style={{ display: 'flex', gap: '0.45rem' }}>
                      <button
                        type="button"
                        onClick={() => {
                          setShowForm(false);
                          setEditingTrackerId(null);
                        }}
                        style={{
                          padding: '0.52rem 0.95rem',
                          borderRadius: '9px',
                          border: '1px solid var(--border-color)',
                          background: 'var(--bg-secondary)',
                          color: 'var(--text-primary)',
                          fontSize: '0.82rem',
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        បោះបង់
                      </button>
                      <button
                        type="submit"
                        disabled={isSavingForm || isUploadingR2 || !formTitle.trim()}
                        style={{
                          padding: '0.52rem 1.25rem',
                          borderRadius: '9px',
                          border: 'none',
                          background: 'linear-gradient(135deg, #059669, #10b981)',
                          color: '#ffffff',
                          fontSize: '0.84rem',
                          fontWeight: 800,
                          cursor: isSavingForm ? 'wait' : 'pointer',
                        }}
                      >
                        {isSavingForm ? 'កំពុងរក្សាទុក...' : 'រក្សាទុកកិច្ចការ'}
                      </button>
                    </div>
                  </div>
                </form>
              </div>
            ) : isAllClassesView && adminOverview ? (
              <div
                style={{
                  flex: 1,
                  overflowY: 'auto',
                  padding: isMobileViewport ? '0.75rem' : '1rem 1.25rem',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.85rem',
                }}
              >
                {/* Admin All-Classes Toolbar + Filters */}
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '0.5rem',
                    padding: '0.65rem 0.85rem',
                    borderRadius: '12px',
                    border: '1px solid var(--border-color)',
                    background: 'var(--bg-secondary)',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      onClick={() => openCreateForm('homework')}
                      style={{
                        padding: '0.44rem 0.85rem',
                        borderRadius: '9px',
                        border: 'none',
                        background: 'linear-gradient(135deg, #2563eb, #4f46e5)',
                        color: '#ffffff',
                        fontSize: '0.79rem',
                        fontWeight: 800,
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.28rem',
                      }}
                    >
                      <AppIcon name="plus" size={14} />
                      <span>+ កិច្ចការផ្ទះ</span>
                    </button>

                    <select
                      aria-label="ច្រោះតាមគ្រូបង្រៀន"
                      value={adminTeacherFilter}
                      onChange={(e) => setAdminTeacherFilter(e.target.value)}
                      style={{
                        padding: '0.38rem 0.58rem',
                        borderRadius: '8px',
                        border: '1px solid var(--border-color)',
                        background: 'var(--main-bg)',
                        color: 'var(--text-primary)',
                        fontSize: '0.76rem',
                        fontWeight: 700,
                      }}
                    >
                      <option value="all">👨‍🏫 គ្រូទាំងអស់ ({adminOverview.teacherOptions.length})</option>
                      {adminOverview.teacherOptions.map((tName) => (
                        <option key={tName} value={tName}>
                          {tName}
                        </option>
                      ))}
                    </select>

                    <select
                      aria-label="ច្រោះតាមរយៈពេល"
                      value={adminPeriodFilter}
                      onChange={(e) => setAdminPeriodFilter(e.target.value)}
                      style={{
                        padding: '0.38rem 0.58rem',
                        borderRadius: '8px',
                        border: '1px solid var(--border-color)',
                        background: 'var(--main-bg)',
                        color: 'var(--text-primary)',
                        fontSize: '0.76rem',
                        fontWeight: 700,
                      }}
                    >
                      <option value="all">📅 គ្រប់ពេលវេលា</option>
                      <option value="this_week">📅 សប្តាហ៍នេះ</option>
                      <option value="this_month">📅 ខែនេះ</option>
                      {adminOverview.monthOptions.map((ym) => (
                        <option key={ym} value={ym}>
                          ខែ {ym}
                        </option>
                      ))}
                    </select>

                    <select
                      aria-label="ច្រោះតាមប្រភេទកិច្ចការ"
                      value={adminKindFilter}
                      onChange={(e) => setAdminKindFilter(e.target.value as 'all' | TaskKind)}
                      style={{
                        padding: '0.38rem 0.58rem',
                        borderRadius: '8px',
                        border: '1px solid var(--border-color)',
                        background: 'var(--main-bg)',
                        color: 'var(--text-primary)',
                        fontSize: '0.76rem',
                        fontWeight: 700,
                      }}
                    >
                      <option value="all">ទាំងអស់</option>
                      <option value="homework">📚 Homework</option>
                      <option value="task">✓ ផ្សេងៗ</option>
                    </select>
                  </div>

                  <input
                    type="text"
                    value={adminSearchQuery}
                    onChange={(e) => setAdminSearchQuery(e.target.value)}
                    placeholder="ស្វែងរកថ្នាក់, គ្រូ, ឬចំណងជើង Homework..."
                    style={{
                      padding: '0.38rem 0.65rem',
                      borderRadius: '8px',
                      border: '1px solid var(--border-color)',
                      background: 'var(--main-bg)',
                      color: 'var(--text-primary)',
                      fontSize: '0.78rem',
                      minWidth: isMobileViewport ? '100%' : '230px',
                      flex: isMobileViewport ? '1 1 100%' : '0 1 250px',
                    }}
                  />
                </div>

                {/* Admin Summary KPI Strip */}
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(145px, 1fr))',
                    gap: '0.55rem',
                  }}
                >
                  {[
                    {
                      label: 'ថ្នាក់សរុប (តាមតម្រង)',
                      val: `${adminOverview.summary.totalClasses}`,
                      color: '#4f46e5',
                      bg: 'rgba(79, 70, 229, 0.1)',
                    },
                    {
                      label: 'ថ្នាក់មានកិច្ចការ',
                      val: `${adminOverview.summary.classesWithItems}`,
                      color: '#059669',
                      bg: 'rgba(16, 185, 129, 0.1)',
                    },
                    {
                      label: 'ថ្នាក់មិនទាន់មាន',
                      val: `${adminOverview.summary.classesWithoutItems}`,
                      color: adminOverview.summary.classesWithoutItems > 0 ? '#d97706' : '#059669',
                      bg:
                        adminOverview.summary.classesWithoutItems > 0
                          ? 'rgba(245, 158, 11, 0.12)'
                          : 'rgba(16, 185, 129, 0.1)',
                    },
                    {
                      label: 'អត្រាសិស្សធ្វើរួចមធ្យម',
                      val: `${adminOverview.summary.avgCompletionPct}% (${adminOverview.summary.totalItems})`,
                      color: '#0284c7',
                      bg: 'rgba(14, 165, 233, 0.1)',
                    },
                  ].map((kpi) => (
                    <div
                      key={kpi.label}
                      style={{
                        padding: '0.62rem 0.78rem',
                        borderRadius: '11px',
                        border: '1px solid var(--border-color)',
                        background: kpi.bg,
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '0.12rem',
                      }}
                    >
                      <span style={{ fontSize: '0.71rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                        {kpi.label}
                      </span>
                      <span style={{ fontSize: '1.05rem', fontWeight: 900, color: kpi.color }}>
                        {kpi.val}
                      </span>
                    </div>
                  ))}
                </div>

                {/* Missing Homework Classes Quick Chips */}
                {adminOverview.summary.missingClasses.length > 0 && (
                  <div
                    style={{
                      padding: '0.58rem 0.78rem',
                      borderRadius: '10px',
                      border: '1px solid rgba(245, 158, 11, 0.35)',
                      background: 'rgba(245, 158, 11, 0.08)',
                      display: 'flex',
                      flexWrap: 'wrap',
                      alignItems: 'center',
                      gap: '0.38rem',
                    }}
                  >
                    <span style={{ fontSize: '0.74rem', fontWeight: 800, color: '#b45309' }}>
                      ⏳ ថ្នាក់មិនទាន់មានកិច្ចការ ({adminOverview.summary.missingClasses.length}):
                    </span>
                    {adminOverview.summary.missingClasses.map((mc) => (
                      <button
                        key={mc.classId}
                        type="button"
                        onClick={() => openCreateForm('homework', mc.classId)}
                        style={{
                          padding: '0.18rem 0.5rem',
                          borderRadius: '999px',
                          border: '1px solid rgba(217, 119, 6, 0.35)',
                          background: 'var(--main-bg)',
                          color: 'var(--text-primary)',
                          fontSize: '0.71rem',
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                        title={`ចុចដើម្បីដាក់ Homework ឱ្យថ្នាក់ ${mc.className}`}
                      >
                        + {mc.className}
                        {mc.teacherLabel ? ` (${mc.teacherLabel})` : ''}
                      </button>
                    ))}
                  </div>
                )}

                {/* Per-Class Homework Cards Grid */}
                {isLoading ? (
                  <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
                    កំពុងទាញទិន្នន័យពី Cloudflare R2...
                  </div>
                ) : adminOverview.classGroups.length === 0 ? (
                  <div
                    style={{
                      padding: '2rem',
                      textAlign: 'center',
                      color: 'var(--text-secondary)',
                      borderRadius: '12px',
                      border: '1px dashed var(--border-color)',
                    }}
                  >
                    គ្មានថ្នាក់រៀនត្រូវនឹងតម្រងស្វែងរកទេ។
                  </div>
                ) : (
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 340px), 1fr))',
                      gap: '0.75rem',
                    }}
                  >
                    {adminOverview.classGroups.map((grp) => (
                      <div
                        key={grp.classId}
                        style={{
                          borderRadius: '12px',
                          border: '1px solid var(--border-color)',
                          background: 'var(--main-bg)',
                          overflow: 'hidden',
                          display: 'flex',
                          flexDirection: 'column',
                        }}
                      >
                        <div
                          style={{
                            padding: '0.62rem 0.78rem',
                            borderBottom: '1px solid var(--border-color)',
                            background: 'var(--bg-secondary)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: '0.45rem',
                          }}
                        >
                          <div style={{ minWidth: 0 }}>
                            <div
                              style={{
                                fontSize: '0.86rem',
                                fontWeight: 800,
                                color: 'var(--text-primary)',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '0.35rem',
                                flexWrap: 'wrap',
                              }}
                            >
                              <span>{grp.className}</span>
                              {grp.classCode && (
                                <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', fontWeight: 700 }}>
                                  ({grp.classCode})
                                </span>
                              )}
                            </div>
                            <div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)', marginTop: '0.08rem' }}>
                              {grp.teacherLabel ? `👨‍🏫 ${grp.teacherLabel} • ` : ''}
                              👥 {grp.activeStudentsCount} សិស្ស • 📚 {grp.items.length} កិច្ចការ
                            </div>
                          </div>

                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.28rem', flexShrink: 0 }}>
                            <button
                              type="button"
                              onClick={() => openCreateForm('homework', grp.classId)}
                              style={{
                                padding: '0.24rem 0.5rem',
                                borderRadius: '7px',
                                border: '1px solid rgba(37, 99, 235, 0.35)',
                                background: 'rgba(37, 99, 235, 0.1)',
                                color: '#2563eb',
                                fontSize: '0.7rem',
                                fontWeight: 800,
                                cursor: 'pointer',
                              }}
                              title="ដាក់ Homework ថ្មីឱ្យថ្នាក់នេះ"
                            >
                              + Homework
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedClassId(grp.classId);
                                setReturnToAllClasses(true);
                                setShowForm(false);
                              }}
                              style={{
                                padding: '0.24rem 0.5rem',
                                borderRadius: '7px',
                                border: '1px solid var(--border-color)',
                                background: 'var(--main-bg)',
                                color: 'var(--text-primary)',
                                fontSize: '0.7rem',
                                fontWeight: 700,
                                cursor: 'pointer',
                              }}
                            >
                              ចូលថ្នាក់ ›
                            </button>
                          </div>
                        </div>

                        <div style={{ padding: '0.6rem 0.72rem', display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                          {grp.items.length === 0 ? (
                            <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', textAlign: 'center', padding: '0.65rem 0.3rem' }}>
                              មិនទាន់មានកិច្ចការត្រូវនឹងតម្រងនេះទេ
                            </div>
                          ) : (
                            grp.items.map(({ tracker: tr, doneCount, totalCount, pct, authorName }) => {
                              const trPal = THEME_PALETTES[tr.themeColor] || THEME_PALETTES.indigo;
                              return (
                                <div
                                  key={tr.id}
                                  onClick={() => {
                                    setSelectedClassId(grp.classId);
                                    setActiveTrackerId(tr.id);
                                    setReturnToAllClasses(true);
                                    setShowForm(false);
                                  }}
                                  style={{
                                    padding: '0.5rem 0.62rem',
                                    borderRadius: '9px',
                                    border: `1px solid ${trPal.border}`,
                                    background: trPal.softBg,
                                    color: '#0f172a',
                                    cursor: 'pointer',
                                    display: 'flex',
                                    flexDirection: 'column',
                                    gap: '0.26rem',
                                  }}
                                >
                                  <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '0.35rem' }}>
                                    <div style={{ minWidth: 0, flex: 1 }}>
                                      <div style={{ fontSize: '0.78rem', fontWeight: 800, color: '#0f172a', lineHeight: 1.35 }}>
                                        {tr.taskKind === 'homework' ? '📚 ' : '✅ '}
                                        {tr.title}
                                      </div>
                                      <div style={{ fontSize: '0.68rem', color: '#475569', display: 'flex', flexWrap: 'wrap', gap: '0.28rem', marginTop: '0.08rem' }}>
                                        {authorName && <span style={{ fontWeight: 700 }}>👨‍🏫 {authorName}</span>}
                                        {tr.dueDate && <span>• {formatDateToDMY(tr.dueDate)}</span>}
                                        {tr.attachments && tr.attachments.length > 0 && <span>• 📎{tr.attachments.length}</span>}
                                        {tr.linkedPosts && tr.linkedPosts.length > 0 && <span>• 🔗{tr.linkedPosts.length}</span>}
                                      </div>
                                    </div>
                                    <span
                                      style={{
                                        padding: '0.1rem 0.42rem',
                                        borderRadius: '999px',
                                        background: pct === 100 && totalCount > 0 ? '#059669' : trPal.accent,
                                        color: '#ffffff',
                                        fontSize: '0.68rem',
                                        fontWeight: 800,
                                        whiteSpace: 'nowrap',
                                        flexShrink: 0,
                                      }}
                                    >
                                      {doneCount}/{totalCount} ({pct}%)
                                    </span>
                                  </div>
                                  <div style={{ width: '100%', height: '4px', borderRadius: '999px', background: 'rgba(15, 23, 42, 0.12)', overflow: 'hidden' }}>
                                    <div style={{ width: `${pct}%`, height: '100%', background: pct === 100 && totalCount > 0 ? '#059669' : trPal.accent, borderRadius: '999px' }} />
                                  </div>
                                </div>
                              );
                            })
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : !activeTracker ? (
              <div
                style={{
                  flex: 1,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: '2rem',
                  textAlign: 'center',
                  gap: '0.75rem',
                }}
              >
                <div
                  style={{
                    width: '56px',
                    height: '56px',
                    borderRadius: '16px',
                    background: 'rgba(37, 99, 235, 0.12)',
                    color: '#2563eb',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <AppIcon name="clipboard-check" size={28} />
                </div>
                <div style={{ fontSize: '1.05rem', fontWeight: 800 }}>
                  បង្កើតកិច្ចការផ្ទះដំបូងសម្រាប់ថ្នាក់ {activeClass?.className || ''}
                </div>
                <div style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', maxWidth: '450px' }}>
                  ដាក់ចំណងជើង ខ្លឹមសារកិច្ចការផ្ទះ (Text, រូបភាព/PDF រក្សាទុកក្នុង Cloudflare R2, មេរៀនក្នុង App) រួច Check សិស្សបានធ្វើ/មិនទាន់ធ្វើ និងថត Screenshot ផ្ញើចូល Group មាតាបិតា!
                </div>
                <button
                  type="button"
                  onClick={() => openCreateForm('homework')}
                  style={{
                    padding: '0.58rem 1.25rem',
                    borderRadius: '10px',
                    border: 'none',
                    background: 'linear-gradient(135deg, #2563eb, #4f46e5)',
                    color: '#ffffff',
                    fontSize: '0.88rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  + Add Homework Assign to Class
                </button>
              </div>
            ) : (
              <>
                {/* Control Toolbar: Parent Report Switcher + Columns + Display + Screenshot */}
                <div
                  style={{
                    padding: '0.55rem 0.85rem',
                    borderBottom: '1px solid var(--border-color)',
                    background: 'var(--bg-secondary)',
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '0.45rem',
                  }}
                >
                  <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.4rem' }}>
                    {returnToAllClasses && effectiveIsAdmin && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedClassId(ALL_CLASSES_KEY);
                          setReturnToAllClasses(false);
                        }}
                        style={{
                          padding: '0.3rem 0.56rem',
                          borderRadius: '8px',
                          border: '1px solid rgba(79, 70, 229, 0.35)',
                          background: 'rgba(79, 70, 229, 0.1)',
                          color: '#4f46e5',
                          fontSize: '0.73rem',
                          fontWeight: 800,
                          cursor: 'pointer',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        ← ត្រឡប់ទៅគ្រប់ថ្នាក់
                      </button>
                    )}

                    {/* Parent View Mode Switcher (២ អាចឆ្លាស់បាន) */}
                    <div
                      style={{
                        display: 'inline-flex',
                        borderRadius: '8px',
                        border: '1px solid var(--border-color)',
                        overflow: 'hidden',
                        background: 'var(--main-bg)',
                      }}
                    >
                      {(
                        [
                          ['all', `✓&✗ ទាំងអស់ (${stats.total})`],
                          ['pending_only', `✗ មិនទាន់ (${stats.pending})`],
                          ['done_only', `✓ បានធ្វើ (${stats.done})`],
                        ] as const
                      ).map(([mKey, mLbl], idx) => (
                        <button
                          key={mKey}
                          type="button"
                          onClick={() => setParentViewMode(mKey)}
                          style={{
                            padding: '0.3rem 0.52rem',
                            border: 'none',
                            borderRight: idx < 2 ? '1px solid var(--border-color)' : 'none',
                            background:
                              parentViewMode === mKey
                                ? mKey === 'pending_only'
                                  ? '#e11d48'
                                  : mKey === 'done_only'
                                    ? '#059669'
                                    : palette.accent
                                : 'transparent',
                            color: parentViewMode === mKey ? '#ffffff' : 'var(--text-primary)',
                            fontSize: '0.73rem',
                            fontWeight: 700,
                            cursor: 'pointer',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {mLbl}
                        </button>
                      ))}
                    </div>

                    {/* Grouped vs Unified Grid Switch */}
                    <button
                      type="button"
                      onClick={() =>
                        setParentDisplayLayout((l) => (l === 'grouped' ? 'grid' : 'grouped'))
                      }
                      style={{
                        padding: '0.3rem 0.52rem',
                        borderRadius: '8px',
                        border: '1px solid var(--border-color)',
                        background: parentDisplayLayout === 'grouped' ? palette.softBg : 'var(--main-bg)',
                        color: parentDisplayLayout === 'grouped' ? palette.accent : 'var(--text-primary)',
                        fontSize: '0.73rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                      title="ប្តូររវាងការបំបែកក្រុម មិនទាន់ធ្វើ/បានធ្វើ និងតារាងតាមលេខរៀង"
                    >
                      {parentDisplayLayout === 'grouped' ? '📂 បំបែកក្រុម ✗/✓' : '🔢 តាមលេខរៀង'}
                    </button>

                    {/* Column Count */}
                    <div
                      style={{
                        display: 'inline-flex',
                        borderRadius: '8px',
                        border: '1px solid var(--border-color)',
                        overflow: 'hidden',
                        background: 'var(--main-bg)',
                      }}
                    >
                      {([1, 2, 3] as TrackerColumns[]).map((col) => (
                        <button
                          key={col}
                          type="button"
                          onClick={() => handleChangeColumns(col)}
                          style={{
                            padding: '0.3rem 0.52rem',
                            border: 'none',
                            borderRight: col < 3 ? '1px solid var(--border-color)' : 'none',
                            background: activeCols === col ? palette.accent : 'transparent',
                            color: activeCols === col ? '#ffffff' : 'var(--text-primary)',
                            fontSize: '0.73rem',
                            fontWeight: 700,
                            cursor: 'pointer',
                          }}
                        >
                          {col} ជួរ
                        </button>
                      ))}
                    </div>

                    {/* Theme Dots */}
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.2rem' }}>
                      {(Object.keys(THEME_PALETTES) as TrackerThemeKey[]).map((tk) => (
                        <button
                          key={tk}
                          type="button"
                          onClick={() => handleChangeTheme(tk)}
                          title={`ពណ៌ ${THEME_PALETTES[tk].label}`}
                          style={{
                            width: '17px',
                            height: '17px',
                            borderRadius: '50%',
                            background: THEME_PALETTES[tk].accent,
                            border:
                              activeTracker.themeColor === tk
                                ? '2px solid var(--text-primary)'
                                : '1px solid transparent',
                            cursor: 'pointer',
                            padding: 0,
                          }}
                        />
                      ))}
                    </div>
                  </div>

                  {/* Export / Screenshot Actions */}
                  <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.32rem' }}>
                    <select
                      aria-label="គុណភាពរូបភាព Screenshot"
                      value={String(exportScale)}
                      onChange={(e) => setExportScale(Number(e.target.value) as 2 | 3 | 4 | 5)}
                      style={{
                        padding: '0.3rem 0.4rem',
                        borderRadius: '8px',
                        border: '1px solid var(--border-color)',
                        background: 'var(--main-bg)',
                        color: 'var(--text-primary)',
                        fontSize: '0.73rem',
                        fontWeight: 700,
                      }}
                    >
                      <option value="2">x2</option>
                      <option value="3">x3</option>
                      <option value="4">x4</option>
                      <option value="5">x5</option>
                    </select>

                    <button
                      type="button"
                      onClick={handleCopyGroupChatText}
                      style={{
                        padding: '0.32rem 0.56rem',
                        borderRadius: '8px',
                        border: '1px solid rgba(99, 102, 241, 0.35)',
                        background: 'rgba(99, 102, 241, 0.1)',
                        color: '#4f46e5',
                        fontSize: '0.74rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                      title="Copy សារសង្ខេបសម្រាប់ Group Chat Telegram"
                    >
                      💬 Copy អត្ថបទ
                    </button>

                    <button
                      type="button"
                      disabled={captureStatus === 'capturing'}
                      onClick={handleScreenshotCopy}
                      style={{
                        padding: '0.32rem 0.58rem',
                        borderRadius: '8px',
                        border: '1px solid rgba(14, 165, 233, 0.45)',
                        background: 'rgba(14, 165, 233, 0.12)',
                        color: '#0284c7',
                        fontSize: '0.74rem',
                        fontWeight: 700,
                        cursor: captureStatus === 'capturing' ? 'wait' : 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.25rem',
                      }}
                    >
                      <AppIcon name="copy" size={13} />
                      <span>Copy រូប</span>
                    </button>

                    <button
                      type="button"
                      disabled={captureStatus === 'capturing'}
                      onClick={handleScreenshotDownload}
                      style={{
                        padding: '0.34rem 0.7rem',
                        borderRadius: '8px',
                        border: 'none',
                        background:
                          captureStatus === 'downloaded' || captureStatus === 'copied'
                            ? '#059669'
                            : '#4f46e5',
                        color: '#ffffff',
                        fontSize: '0.75rem',
                        fontWeight: 700,
                        cursor: captureStatus === 'capturing' ? 'wait' : 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.28rem',
                      }}
                    >
                      <AppIcon name="camera" size={13} />
                      <span>{captureFeedback || 'Screenshot'}</span>
                    </button>
                  </div>
                </div>

                {/* Second Slim Bar: Display Options, Search, Edit Homework, Bulk Check */}
                <div
                  style={{
                    padding: '0.42rem 0.85rem',
                    borderBottom: '1px solid var(--border-color)',
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '0.4rem',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.42rem', flexWrap: 'wrap' }}>
                    <input
                      type="text"
                      value={studentSearch}
                      onChange={(e) => setStudentSearch(e.target.value)}
                      placeholder="ស្វែងរកសិស្ស..."
                      style={{
                        padding: '0.25rem 0.5rem',
                        borderRadius: '7px',
                        border: '1px solid var(--border-color)',
                        background: 'var(--bg-secondary)',
                        color: 'var(--text-primary)',
                        fontSize: '0.74rem',
                        width: '145px',
                      }}
                    />
                    {hasRichContent && (
                      <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.22rem', fontSize: '0.72rem', cursor: 'pointer', color: 'var(--text-secondary)' }}>
                        <input
                          type="checkbox"
                          checked={showHomeworkContent}
                          onChange={(e) => setShowHomeworkContent(e.target.checked)}
                        />
                        <span>ខ្លឹមសារកិច្ចការ</span>
                      </label>
                    )}
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.22rem', fontSize: '0.72rem', cursor: 'pointer', color: 'var(--text-secondary)' }}>
                      <input type="checkbox" checked={showStudentId} onChange={(e) => setShowStudentId(e.target.checked)} />
                      <span>ID</span>
                    </label>
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.22rem', fontSize: '0.72rem', cursor: 'pointer', color: 'var(--text-secondary)' }}>
                      <input type="checkbox" checked={showGender} onChange={(e) => setShowGender(e.target.checked)} />
                      <span>ភេទ</span>
                    </label>
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.22rem', fontSize: '0.72rem', cursor: 'pointer', color: 'var(--text-secondary)' }}>
                      <input
                        type="checkbox"
                        checked={showStudentNotesOnPoster}
                        onChange={(e) => setShowStudentNotesOnPoster(e.target.checked)}
                      />
                      <span>ចំណាំ</span>
                    </label>
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.22rem', fontSize: '0.72rem', cursor: 'pointer', color: 'var(--text-secondary)' }}>
                      <input type="checkbox" checked={compactRows} onChange={(e) => setCompactRows(e.target.checked)} />
                      <span>បង្រួម</span>
                    </label>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.32rem', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      onClick={() => openEditForm(activeTracker)}
                      style={{
                        padding: '0.24rem 0.52rem',
                        borderRadius: '6px',
                        border: '1px solid rgba(59, 130, 246, 0.4)',
                        background: 'rgba(59, 130, 246, 0.1)',
                        color: '#2563eb',
                        fontSize: '0.71rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      ✏️ កែខ្លឹមសារ
                    </button>
                    <button
                      type="button"
                      onClick={() => handleBulkToggleAll(true)}
                      style={{
                        padding: '0.24rem 0.5rem',
                        borderRadius: '6px',
                        border: '1px solid rgba(16, 185, 129, 0.35)',
                        background: 'rgba(16, 185, 129, 0.1)',
                        color: '#059669',
                        fontSize: '0.71rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      ✓ រួចទាំងអស់
                    </button>
                    <button
                      type="button"
                      onClick={() => handleBulkToggleAll(false)}
                      style={{
                        padding: '0.24rem 0.5rem',
                        borderRadius: '6px',
                        border: '1px solid var(--border-color)',
                        background: 'transparent',
                        color: 'var(--text-secondary)',
                        fontSize: '0.71rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      ✗ ដោះទាំងអស់
                    </button>
                  </div>
                </div>

                {/* Scrollable Poster Stage */}
                <div
                  style={{
                    flex: 1,
                    overflowY: 'auto',
                    padding: isMobileViewport ? '0.6rem' : '1rem',
                    display: 'flex',
                    justifyContent: 'center',
                    alignItems: 'flex-start',
                    background: 'rgba(148, 163, 184, 0.12)',
                  }}
                >
                  <div
                    ref={captureCardRef}
                    style={{
                      width: '100%',
                      maxWidth: activeCols === 3 ? '920px' : activeCols === 2 ? '780px' : '560px',
                      background: '#ffffff',
                      color: '#0f172a',
                      borderRadius: '16px',
                      border: `1.5px solid ${palette.border}`,
                      boxShadow: '0 12px 32px rgba(15, 23, 42, 0.12)',
                      overflow: 'hidden',
                    }}
                  >
                    {/* Poster Header */}
                    <div
                      style={{
                        background: palette.headerBg,
                        color: '#ffffff',
                        padding: compactRows ? '0.8rem 1.05rem' : '1.05rem 1.25rem',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '0.45rem',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '0.7rem', flexWrap: 'wrap' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', minWidth: 0, flex: 1 }}>
                          <img
                            src={schoolLogoSrc}
                            alt="BSIS"
                            crossOrigin="anonymous"
                            style={{
                              width: '36px',
                              height: '36px',
                              borderRadius: '8px',
                              objectFit: 'contain',
                              background: 'rgba(255,255,255,0.94)',
                              padding: '2px',
                              flexShrink: 0,
                            }}
                          />
                          <div style={{ minWidth: 0, flex: 1 }}>
                            <div style={{ fontSize: '0.74rem', fontWeight: 700, opacity: 0.92, lineHeight: 1.45 }}>
                              {schoolDisplayName} • ថ្នាក់ {activeClass?.className}
                              {activeClass?.classCode ? ` (${activeClass.classCode})` : ''}
                              {activeTracker.teacherName || activeClass?.teacherName
                                ? ` • គ្រូ៖ ${activeTracker.teacherName || activeClass?.teacherName}`
                                : ''}
                            </div>
                            <div style={{ fontSize: compactRows ? '1.1rem' : '1.28rem', fontWeight: 800, marginTop: '0.18rem', lineHeight: 1.35 }}>
                              {activeTracker.taskKind === 'homework' ? '📚 ' : ''}
                              {activeTracker.title}
                            </div>
                            {activeTracker.subtitle && (
                              <div style={{ fontSize: '0.82rem', opacity: 0.92, marginTop: '0.12rem', lineHeight: 1.4 }}>
                                {activeTracker.subtitle}
                              </div>
                            )}
                          </div>
                        </div>

                        {activeTracker.dueDate && (
                          <div
                            style={{
                              padding: '0.26rem 0.62rem',
                              borderRadius: '999px',
                              background: 'rgba(255, 255, 255, 0.22)',
                              fontSize: '0.75rem',
                              fontWeight: 700,
                              whiteSpace: 'nowrap',
                            }}
                          >
                            📅 {formatDateToDMY(activeTracker.dueDate)}
                          </div>
                        )}
                      </div>

                      {/* Stats Bar */}
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', flexWrap: 'wrap' }}>
                        <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', fontSize: '0.75rem', fontWeight: 700 }}>
                          <span style={{ padding: '0.18rem 0.52rem', borderRadius: '999px', background: 'rgba(255,255,255,0.2)' }}>
                            👥 សរុប {stats.total} នាក់
                          </span>
                          <span style={{ padding: '0.18rem 0.52rem', borderRadius: '999px', background: 'rgba(16, 185, 129, 0.38)' }}>
                            ✅ បានធ្វើ {stats.done} នាក់
                          </span>
                          <span style={{ padding: '0.18rem 0.52rem', borderRadius: '999px', background: 'rgba(244, 63, 94, 0.42)' }}>
                            ✗ មិនទាន់ធ្វើ {stats.pending} នាក់
                          </span>
                        </div>
                        <div style={{ fontSize: '0.88rem', fontWeight: 800 }}>{stats.pct}%</div>
                      </div>

                      <div style={{ width: '100%', height: '6px', borderRadius: '999px', background: 'rgba(255,255,255,0.25)', overflow: 'hidden' }}>
                        <div
                          style={{
                            width: `${stats.pct}%`,
                            height: '100%',
                            background: '#ffffff',
                            borderRadius: '999px',
                          }}
                        />
                      </div>
                    </div>

                    {/* Homework Content Block inside Parent Report (Toggleable!) */}
                    {showHomeworkContent && hasRichContent && (
                      <div
                        style={{
                          padding: compactRows ? '0.6rem 0.9rem' : '0.78rem 1.05rem',
                          background: palette.softBg,
                          borderBottom: `1px solid ${palette.border}`,
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '0.45rem',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.4rem', flexWrap: 'wrap' }}>
                          <span style={{ fontSize: '0.76rem', fontWeight: 800, color: palette.accent, lineHeight: 1.4 }}>
                            📖 ខ្លឹមសារកិច្ចការផ្ទះ
                          </span>
                          {activeAttachments.length > 0 && (
                            <button
                              type="button"
                              className="no-screenshot"
                              onClick={() =>
                                setViewerState({
                                  attachments: activeAttachments.map(toTopicAttachmentViewerItem),
                                  index: 0,
                                  title: activeTracker.title,
                                })
                              }
                              style={{
                                padding: '0.16rem 0.48rem',
                                borderRadius: '6px',
                                border: `1px solid ${palette.border}`,
                                background: '#ffffff',
                                color: palette.accent,
                                fontSize: '0.7rem',
                                fontWeight: 700,
                                cursor: 'pointer',
                              }}
                            >
                              👁️ មើលឯកសារ ({activeAttachments.length})
                            </button>
                          )}
                        </div>

                        {activeTracker.contentText?.trim() && (
                          <div style={{ fontSize: '0.82rem', color: '#1e293b', lineHeight: 1.5, whiteSpace: 'pre-line' }}>
                            {activeTracker.contentText.trim()}
                          </div>
                        )}

                        {activeLinkedPosts.length > 0 && (
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.32rem' }}>
                            {activeLinkedPosts.map((lp, idx) => (
                              <a
                                key={`${lp.postId}_${idx}`}
                                href={buildTopicPostViewHref(lp.postCode, lp.postId)}
                                target="_blank"
                                rel="noopener noreferrer"
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '0.25rem',
                                  padding: '0.2rem 0.48rem',
                                  borderRadius: '6px',
                                  background: '#ffffff',
                                  border: '1px solid #bfdbfe',
                                  color: '#1d4ed8',
                                  fontSize: '0.73rem',
                                  fontWeight: 700,
                                  textDecoration: 'none',
                                }}
                              >
                                <span>🔗 #{lp.postCode || lp.postId}</span>
                                <span>{lp.title}</span>
                                {lp.subtitle ? <span>({lp.subtitle})</span> : null}
                              </a>
                            ))}
                          </div>
                        )}

                        {activeTracker.externalUrl?.trim() && (
                          <a
                            href={activeTracker.externalUrl.trim()}
                            target="_blank"
                            rel="noopener noreferrer"
                            style={{
                              fontSize: '0.74rem',
                              fontWeight: 700,
                              color: '#0369a1',
                              wordBreak: 'break-all',
                            }}
                          >
                            🌐 {activeTracker.externalUrl.trim()}
                          </a>
                        )}

                        {/* R2 Photo Thumbnails (using same-origin proxyUrl for CORS-safe screenshot!) */}
                        {activeImageAttachments.length > 0 && (
                          <div
                            style={{
                              display: 'flex',
                              flexWrap: 'wrap',
                              gap: '0.45rem',
                              marginTop: '0.15rem',
                            }}
                          >
                            {activeImageAttachments.map((att) => {
                              const viewIndex = activeAttachments.findIndex((x) => x.id === att.id);
                              return (
                                <img
                                  key={att.id}
                                  src={att.proxyUrl || att.url}
                                  alt={att.originalName}
                                  crossOrigin="anonymous"
                                  onClick={() =>
                                    setViewerState({
                                      attachments: activeAttachments.map(toTopicAttachmentViewerItem),
                                      index: Math.max(0, viewIndex),
                                      title: activeTracker.title,
                                    })
                                  }
                                  style={{
                                    maxWidth: activeImageAttachments.length === 1 ? '220px' : '130px',
                                    maxHeight: activeImageAttachments.length === 1 ? '145px' : '95px',
                                    objectFit: 'cover',
                                    borderRadius: '8px',
                                    border: '1px solid #cbd5e1',
                                    background: '#ffffff',
                                    cursor: 'pointer',
                                  }}
                                />
                              );
                            })}
                          </div>
                        )}

                        {activeFileAttachments.length > 0 && (
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.32rem' }}>
                            {activeFileAttachments.map((att) => {
                              const viewIndex = activeAttachments.findIndex((x) => x.id === att.id);
                              const meta = getAttachmentFileTypeMeta(att.originalName, att.mimeType);
                              return (
                                <button
                                  key={att.id}
                                  type="button"
                                  onClick={() =>
                                    setViewerState({
                                      attachments: activeAttachments.map(toTopicAttachmentViewerItem),
                                      index: Math.max(0, viewIndex),
                                      title: activeTracker.title,
                                    })
                                  }
                                  style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '0.28rem',
                                    padding: '0.18rem 0.45rem',
                                    borderRadius: '6px',
                                    border: '1px solid #cbd5e1',
                                    background: '#ffffff',
                                    color: meta.color,
                                    fontSize: '0.72rem',
                                    fontWeight: 700,
                                    cursor: 'pointer',
                                  }}
                                >
                                  <span>{meta.label}</span>
                                  <span style={{ color: '#334155' }}>{att.originalName}</span>
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Student Did / Didn't Do Checklist Section */}
                    <div style={{ padding: compactRows ? '0.68rem 0.85rem' : '0.92rem 1.05rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                      {visibleStudents.length === 0 ? (
                        <div style={{ padding: '1.5rem', textAlign: 'center', color: '#64748b', fontSize: '0.86rem', fontWeight: 600 }}>
                          {parentViewMode === 'pending_only' && stats.total > 0
                            ? '🎉 សិស្សទាំងអស់បានធ្វើកិច្ចការរួចរាល់ 100%!'
                            : 'គ្មានឈ្មោះសិស្សត្រូវនឹងតម្រងនេះទេ។'}
                        </div>
                      ) : parentDisplayLayout === 'grouped' && parentViewMode === 'all' ? (
                        <>
                          {pendingGroupedStudents.length > 0 && (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                              <div
                                style={{
                                  display: 'flex',
                                  alignItems: 'center',
                                  flexWrap: 'wrap',
                                  gap: '0.35rem',
                                  fontSize: '0.78rem',
                                  fontWeight: 800,
                                  lineHeight: 1.4,
                                  color: '#be123c',
                                }}
                              >
                                <span>✗ សិស្សមិនទាន់ធ្វើ ({pendingGroupedStudents.length} នាក់)</span>
                              </div>
                              <div
                                style={{
                                  display: 'grid',
                                  gridTemplateColumns: `repeat(${activeCols}, minmax(0, 1fr))`,
                                  gap: compactRows ? '0.32rem 0.42rem' : '0.44rem 0.55rem',
                                }}
                              >
                                {pendingGroupedStudents.map(({ student, originalIndex }) =>
                                  renderStudentCheckCard(student, originalIndex)
                                )}
                              </div>
                            </div>
                          )}

                          {doneGroupedStudents.length > 0 && (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                              <div
                                style={{
                                  display: 'flex',
                                  alignItems: 'center',
                                  flexWrap: 'wrap',
                                  gap: '0.35rem',
                                  fontSize: '0.78rem',
                                  fontWeight: 800,
                                  lineHeight: 1.4,
                                  color: '#047857',
                                }}
                              >
                                <span>✅ សិស្សបានធ្វើរួច ({doneGroupedStudents.length} នាក់)</span>
                              </div>
                              <div
                                style={{
                                  display: 'grid',
                                  gridTemplateColumns: `repeat(${activeCols}, minmax(0, 1fr))`,
                                  gap: compactRows ? '0.32rem 0.42rem' : '0.44rem 0.55rem',
                                }}
                              >
                                {doneGroupedStudents.map(({ student, originalIndex }) =>
                                  renderStudentCheckCard(student, originalIndex)
                                )}
                              </div>
                            </div>
                          )}
                        </>
                      ) : (
                        <div
                          style={{
                            display: 'grid',
                            gridTemplateColumns: `repeat(${activeCols}, minmax(0, 1fr))`,
                            gap: compactRows ? '0.32rem 0.42rem' : '0.44rem 0.55rem',
                          }}
                        >
                          {visibleStudents.map(({ student, originalIndex }) =>
                            renderStudentCheckCard(student, originalIndex)
                          )}
                        </div>
                      )}
                    </div>

                    {/* Poster Footer */}
                    <div
                      style={{
                        padding: '0.48rem 1.05rem',
                        borderTop: '1px solid #f1f5f9',
                        background: '#f8fafc',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        fontSize: '0.71rem',
                        color: '#64748b',
                        flexWrap: 'wrap',
                        gap: '0.35rem',
                      }}
                    >
                      <span>
                        {parentViewMode === 'pending_only'
                          ? `✗ បង្ហាញតែអ្នកមិនទាន់ធ្វើ (${stats.pending} នាក់)`
                          : parentViewMode === 'done_only'
                            ? `✅ បង្ហាញតែអ្នកបានធ្វើរួច (${stats.done} នាក់)`
                            : `✅ បានធ្វើ (${stats.done}) · ✗ មិនទាន់ (${stats.pending})`}
                      </span>
                      <span style={{ lineHeight: 1.4 }}>
                        {formatDateToDMY(getTodayYMD())} • BSIS-ប្រេនស្តម
                      </span>
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      <TopicAttachmentViewerModal
        isOpen={Boolean(viewerState)}
        attachments={viewerState?.attachments || []}
        initialIndex={viewerState?.index || 0}
        title={viewerState?.title}
        onClose={() => setViewerState(null)}
      />
    </div>
  );

  return createPortal(modalNode, document.body);
}

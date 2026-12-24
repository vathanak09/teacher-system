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
import { TaskGroupManagerPanel } from './TaskGroupManagerPanel';
import type { AssignmentMode, ScoreGradingMode, ScoreSyncMode, TaskGroup } from './studentTaskTrackerModel';
import {
  autoCreateScoreTableForClassMonth,
  computeAggregatedStudentScores,
  inspectTargetScoreTable,
  loadAvailableScoreColumnsForClassMonth,
  pushScoresDirectlyToScoreTable,
  resolveStudentScoreForTracker,
  resolveTrackerTargetMonth,
  type AggregatedStudentScoreResult,
  type SelectableScoreColumn,
  type TargetScoreTableInspection,
} from './homeworkScoreSync';

const scoreTimersByKey = new Map<string, ReturnType<typeof setTimeout>>();
const pendingScoreDraftsByTracker = new Map<string, Record<string, string>>();
const pendingGroupScoreDraftsByTracker = new Map<string, Record<string, string>>();
import {
  GROUP_THEME_COLORS,
  THEME_PALETTES,
  buildClassHomeworkOverview,
  buildParentReportTextSummary,
  findStudentGroupOnTracker,
  getStudentsForClass,
  getTodayYMD,
  getTrackerAuthorName,
  getTrackerDoneStats,
  isStudentDoneOnTracker,
  normalizeTaskTracker,
  resolveWeekKeyForDate,
  sortTrackersNewestFirst,
  syncCheckedMapFromGroups,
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
  const [formScoreEnabled, setFormScoreEnabled] = useState(false);
  const [formScoreMax, setFormScoreMax] = useState('10');
  const [formScoreColumnKey, setFormScoreColumnKey] = useState('homework');
  const [formScoreTargetMonth, setFormScoreTargetMonth] = useState(() => getTodayYMD().slice(0, 7));
  const [formScoreGradingMode, setFormScoreGradingMode] = useState<ScoreGradingMode>('full');
  const [availableScoreColumns, setAvailableScoreColumns] = useState<SelectableScoreColumn[]>([]);
  const [isLoadingScoreCols, setIsLoadingScoreCols] = useState(false);
  const [scoreDrafts, setScoreDrafts] = useState<Record<string, string>>({});
  const [scorePushOpen, setScorePushOpen] = useState(false);
  const [scorePushLoading, setScorePushLoading] = useState(false);
  const [scorePushSaving, setScorePushSaving] = useState(false);
  const [scorePushAutoCreating, setScorePushAutoCreating] = useState(false);
  const [scorePushError, setScorePushError] = useState<string | null>(null);
  const [scorePushSuccess, setScorePushSuccess] = useState<string | null>(null);
  const [scorePushSyncMode, setScorePushSyncMode] = useState<ScoreSyncMode>('sum');
  const [scorePushAutoEnableCol, setScorePushAutoEnableCol] = useState(true);
  const [scorePushInspection, setScorePushInspection] = useState<TargetScoreTableInspection | null>(null);
  const [scorePushAggregation, setScorePushAggregation] = useState<{
    linkedTrackers: ClassStudentTaskTracker[];
    perStudent: Record<string, AggregatedStudentScoreResult>;
  } | null>(null);
  const [scorePushEdits, setScorePushEdits] = useState<Record<string, string>>({});
  const [formAssignmentMode, setFormAssignmentMode] = useState<AssignmentMode>('individual');
  const [formGroups, setFormGroups] = useState<TaskGroup[]>([]);
  const [groupManagerModalOpen, setGroupManagerModalOpen] = useState(false);
  const [editingGroupDrafts, setEditingGroupDrafts] = useState<TaskGroup[]>([]);
  const [editingNoteGroupId, setEditingNoteGroupId] = useState<string | null>(null);
  const [groupNoteDraft, setGroupNoteDraft] = useState('');
  const [trackerCompletionFilter, setTrackerCompletionFilter] = useState<'active' | 'completed' | 'all'>('active');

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
      setFormScoreEnabled(false);
      setFormScoreMax('10');
      setFormScoreColumnKey('homework');
      setFormScoreTargetMonth(getTodayYMD().slice(0, 7));
      setFormScoreGradingMode('full');
      setFormAssignmentMode('individual');
      setFormGroups([]);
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
      if (trackerCompletionFilter === 'active' && t.isCompleted) return false;
      if (trackerCompletionFilter === 'completed' && !t.isCompleted) return false;
      return true;
    });
  }, [allTrackers, activeClass, trackerListFilter, trackerCompletionFilter, isAllClassesView]);

  const classCompletionCounts = useMemo(() => {
    if (isAllClassesView || !activeClass) return { active: 0, completed: 0, all: 0 };
    let active = 0;
    let completed = 0;
    allTrackers.forEach((t) => {
      if (t.classId !== activeClass.id) return;
      if (trackerListFilter === 'homework' && t.taskKind !== 'homework') return;
      if (trackerListFilter === 'task' && t.taskKind === 'homework') return;
      if (t.isCompleted) completed += 1;
      else active += 1;
    });
    return { active, completed, all: active + completed };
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
      if (target?.isCompleted) {
        setTrackerCompletionFilter('completed');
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

  const studentLookupMap = useMemo(() => {
    const map = new Map<string, any>();
    classStudents.forEach((s) => {
      if (s?.id) map.set(String(s.id), s);
    });
    return map;
  }, [classStudents]);

  const stats = useMemo(
    () => getTrackerDoneStats(activeTracker, classStudents),
    [classStudents, activeTracker]
  );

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
    return searchIndexedStudents.filter(({ student }) => {
      const isDone = isStudentDoneOnTracker(activeTracker, String(student?.id || ''));
      if (parentViewMode === 'done_only') return isDone;
      if (parentViewMode === 'pending_only') return !isDone;
      return true;
    });
  }, [searchIndexedStudents, activeTracker, parentViewMode]);

  const pendingGroupedStudents = useMemo(
    () =>
      activeTracker
        ? searchIndexedStudents.filter(
            ({ student }) => !isStudentDoneOnTracker(activeTracker, String(student?.id || ''))
          )
        : [],
    [searchIndexedStudents, activeTracker]
  );

  const doneGroupedStudents = useMemo(
    () =>
      activeTracker
        ? searchIndexedStudents.filter(({ student }) =>
            isStudentDoneOnTracker(activeTracker, String(student?.id || ''))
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
    setFormScoreEnabled(false);
    setFormScoreMax('10');
    setFormScoreColumnKey('homework');
    setFormScoreTargetMonth(getTodayYMD().slice(0, 7));
    setFormScoreGradingMode('full');
    setFormAssignmentMode('individual');
    setFormGroups([]);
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
    setFormScoreEnabled(Boolean(tracker.scoreEnabled));
    setFormScoreMax(tracker.scoreMax && tracker.scoreMax > 0 ? String(tracker.scoreMax) : '10');
    setFormScoreColumnKey(tracker.scoreColumnKey || 'homework');
    setFormScoreTargetMonth(
      tracker.scoreTargetMonth ||
        (tracker.dueDate ? tracker.dueDate.slice(0, 7) : '') ||
        getTodayYMD().slice(0, 7)
    );
    setFormScoreGradingMode(tracker.scoreGradingMode === 'actual' ? 'actual' : 'full');
    setFormAssignmentMode(tracker.assignmentMode === 'group' ? 'group' : 'individual');
    setFormGroups(Array.isArray(tracker.groups) ? tracker.groups.map((g) => ({ ...g, memberIds: [...g.memberIds] })) : []);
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
      const parsedScoreMax = Math.max(0.5, Number(formScoreMax) || 10);
      const normalizedScoreMonth = (
        formScoreTargetMonth ||
        formDueDate.trim().slice(0, 7) ||
        getTodayYMD().slice(0, 7)
      ).trim();
      const matchedScoreCol = availableScoreColumns.find((c) => c.key === formScoreColumnKey);

      if (editingTrackerId) {
        const existing = allTrackers.find((t) => t.id === editingTrackerId);
        const syncedChecked =
          formAssignmentMode === 'group'
            ? syncCheckedMapFromGroups(formGroups, existing?.groupCheckedMap || {})
            : existing?.checkedMap || {};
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
          assignmentMode: formAssignmentMode,
          ...(formAssignmentMode === 'group'
            ? {
                groups: formGroups,
                checkedMap: syncedChecked,
              }
            : {}),
          scoreEnabled: formScoreEnabled,
          ...(formScoreEnabled
            ? {
                scoreMax: parsedScoreMax,
                scoreColumnKey: formScoreColumnKey || 'homework',
                scoreTargetMonth: normalizedScoreMonth,
                scoreGradingMode: formScoreGradingMode,
                ...(matchedScoreCol?.label ? { scoreSyncedColumnLabel: matchedScoreCol.label } : {}),
              }
            : {}),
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
        const batchPayloads: Record<string, unknown>[] = targetIds.map((clsId, clsIdx) => {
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
          const clonedGroups =
            formAssignmentMode === 'group'
              ? clsIdx === 0
                ? formGroups
                : formGroups.map((g, gIdx) => ({
                    ...g,
                    id: `tgrp_${Date.now().toString(36)}_${clsIdx}_${gIdx}`,
                    memberIds: [],
                  }))
              : [];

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
            assignmentMode: formAssignmentMode,
            ...(formAssignmentMode === 'group'
              ? {
                  groups: clonedGroups,
                  groupCheckedMap: {},
                  groupScoresMap: {},
                  groupNotesMap: {},
                }
              : {}),
            checkedMap: {},
            studentNotesMap: {},
            isCompleted: false,
            scoreEnabled: formScoreEnabled,
            ...(formScoreEnabled
              ? {
                  scoreMax: parsedScoreMax,
                  scoreColumnKey: formScoreColumnKey || 'homework',
                  scoreTargetMonth: normalizedScoreMonth,
                  scoreGradingMode: formScoreGradingMode,
                  studentScoresMap: {},
                  ...(matchedScoreCol?.label ? { scoreSyncedColumnLabel: matchedScoreCol.label } : {}),
                }
              : {}),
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
        assignmentMode: tracker.assignmentMode || 'individual',
        ...(tracker.assignmentMode === 'group' && tracker.groups
          ? {
              groups: tracker.groups,
              groupCheckedMap: {},
              groupScoresMap: {},
              groupNotesMap: {},
            }
          : {}),
        checkedMap: {},
        studentNotesMap: {},
        isCompleted: false,
        ...(tracker.scoreEnabled
          ? {
              scoreEnabled: true,
              scoreMax: tracker.scoreMax || 10,
              scoreColumnKey: tracker.scoreColumnKey || 'homework',
              scoreTargetMonth: getTodayYMD().slice(0, 7),
              scoreGradingMode: tracker.scoreGradingMode || 'full',
              studentScoresMap: {},
              ...(tracker.scoreSyncedColumnLabel ? { scoreSyncedColumnLabel: tracker.scoreSyncedColumnLabel } : {}),
            }
          : {}),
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
    if (!nextVal) {
      delete nextMap[studentId];
      const timerKey = `${activeTracker.id}::${studentId}`;
      const pendingTimer = scoreTimersByKey.get(timerKey);
      if (pendingTimer) {
        clearTimeout(pendingTimer);
        scoreTimersByKey.delete(timerKey);
      }
      const trackerDrafts = pendingScoreDraftsByTracker.get(activeTracker.id);
      if (trackerDrafts) {
        delete trackerDrafts[studentId];
      }
      setScoreDrafts((prev) => {
        if (!(timerKey in prev)) return prev;
        const copy = { ...prev };
        delete copy[timerKey];
        return copy;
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
    const updatedAt = new Date().toISOString();
    if (activeTracker.assignmentMode === 'group') {
      const nextGroupChecked: Record<string, boolean> = {};
      if (checked) {
        (activeTracker.groups || []).forEach((g) => {
          nextGroupChecked[g.id] = true;
        });
      }
      const nextChecked = syncCheckedMapFromGroups(activeTracker.groups || [], nextGroupChecked);
      const updatedTracker: ClassStudentTaskTracker = {
        ...activeTracker,
        groupCheckedMap: nextGroupChecked,
        checkedMap: nextChecked,
        updatedAt,
      };
      setAllTrackers((prev) => prev.map((t) => (t.id === activeTracker.id ? updatedTracker : t)));
      try {
        await homeworkR2Service.update(activeTracker.id, {
          groupCheckedMap: nextGroupChecked,
          checkedMap: nextChecked,
          updatedAt,
        });
      } catch (err) {
        console.error('Failed bulk group check update:', err);
      }
      return;
    }

    const nextMap: Record<string, boolean> = {};
    if (checked) {
      classStudents.forEach((s) => {
        if (s?.id) nextMap[s.id] = true;
      });
    }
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

  const handleToggleTrackerCompleted = async (tracker: ClassStudentTaskTracker) => {
    const nextCompleted = !tracker.isCompleted;
    if (nextCompleted && tracker.scoreEnabled && !tracker.scoreSyncedAt) {
      const proceed = await confirmDialog({
        title: 'បញ្ចប់កិច្ចការដែលភ្ជាប់ពិន្ទុ',
        message: `កិច្ចការ «${tracker.title}» បានភ្ជាប់តារាងពិន្ទុ ប៉ុន្តែមិនទាន់បានចុច «បញ្ចូលពិន្ទុ Direct» នៅឡើយទេ។ តើលោកអ្នកចង់បញ្ចប់កិច្ចការនេះឥឡូវនេះមែនទេ?`,
        confirmText: '✓ បញ្ចប់កិច្ចការ',
        cancelText: 'ត្រឡប់វិញ',
      });
      if (!proceed) return;
    }

    const updatedAt = new Date().toISOString();
    const completedAt = nextCompleted ? updatedAt : '';
    const completedBy = nextCompleted ? currentUserName || '' : '';
    const updated: ClassStudentTaskTracker = {
      ...tracker,
      isCompleted: nextCompleted,
      completedAt,
      completedBy,
      updatedAt,
    };
    setAllTrackers((prev) => prev.map((t) => (t.id === tracker.id ? updated : t)));
    try {
      await homeworkR2Service.update(tracker.id, {
        isCompleted: nextCompleted,
        completedAt,
        completedBy,
        updatedAt,
      });
      onTrackersSaved?.([updated], false);
    } catch (err) {
      console.error('Failed updating completion status:', err);
    }
  };

  const handleToggleGroupCheck = async (groupId: string) => {
    if (!activeTracker) return;
    const nextGroupChecked = { ...(activeTracker.groupCheckedMap || {}) };
    const nextVal = !nextGroupChecked[groupId];
    if (nextVal) {
      nextGroupChecked[groupId] = true;
    } else {
      delete nextGroupChecked[groupId];
      const timerKey = `${activeTracker.id}::grp::${groupId}`;
      const pendingTimer = scoreTimersByKey.get(timerKey);
      if (pendingTimer) {
        clearTimeout(pendingTimer);
        scoreTimersByKey.delete(timerKey);
      }
      const grpDrafts = pendingGroupScoreDraftsByTracker.get(activeTracker.id);
      if (grpDrafts) delete grpDrafts[groupId];
      setScoreDrafts((prev) => {
        if (!(timerKey in prev)) return prev;
        const copy = { ...prev };
        delete copy[timerKey];
        return copy;
      });
    }

    const nextChecked = syncCheckedMapFromGroups(activeTracker.groups || [], nextGroupChecked);
    const updatedAt = new Date().toISOString();
    const updated: ClassStudentTaskTracker = {
      ...activeTracker,
      groupCheckedMap: nextGroupChecked,
      checkedMap: nextChecked,
      updatedAt,
    };
    setAllTrackers((prev) => prev.map((t) => (t.id === activeTracker.id ? updated : t)));
    try {
      await homeworkR2Service.update(activeTracker.id, {
        groupCheckedMap: nextGroupChecked,
        checkedMap: nextChecked,
        updatedAt,
      });
    } catch (err) {
      console.error('Failed updating group check:', err);
    }
  };

  const handleSaveGroupNote = async (groupId: string, rawNote: string) => {
    if (!activeTracker) return;
    const nextNotes = { ...(activeTracker.groupNotesMap || {}) };
    const clean = rawNote.trim();
    if (clean) nextNotes[groupId] = clean;
    else delete nextNotes[groupId];
    const updatedAt = new Date().toISOString();
    const updated: ClassStudentTaskTracker = {
      ...activeTracker,
      groupNotesMap: nextNotes,
      updatedAt,
    };
    setEditingNoteGroupId(null);
    setAllTrackers((prev) => prev.map((t) => (t.id === activeTracker.id ? updated : t)));
    try {
      await homeworkR2Service.update(activeTracker.id, {
        groupNotesMap: nextNotes,
        updatedAt,
      });
    } catch (err) {
      console.error('Failed saving group note:', err);
    }
  };

  const handleOpenGroupManager = () => {
    if (!activeTracker) return;
    setEditingGroupDrafts(
      (activeTracker.groups || []).map((g) => ({ ...g, memberIds: [...g.memberIds] }))
    );
    setGroupManagerModalOpen(true);
  };

  const handleSaveActiveGroups = async () => {
    if (!activeTracker) return;
    const nextChecked = syncCheckedMapFromGroups(
      editingGroupDrafts,
      activeTracker.groupCheckedMap || {}
    );
    const updatedAt = new Date().toISOString();
    const updated: ClassStudentTaskTracker = {
      ...activeTracker,
      assignmentMode: 'group',
      groups: editingGroupDrafts,
      checkedMap: nextChecked,
      updatedAt,
    };
    setAllTrackers((prev) => prev.map((t) => (t.id === activeTracker.id ? updated : t)));
    setGroupManagerModalOpen(false);
    try {
      await homeworkR2Service.update(activeTracker.id, {
        assignmentMode: 'group',
        groups: editingGroupDrafts,
        checkedMap: nextChecked,
        updatedAt,
      });
    } catch (err) {
      console.error('Failed saving updated groups:', err);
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

  useEffect(() => {
    if (!isOpen || !showForm) return;
    const targetCid = formTargetClassIds[0] || activeClass?.id || selectedClassId || '';
    const targetMonth = formScoreTargetMonth || (formDueDate || getTodayYMD()).slice(0, 7);
    if (!targetMonth) return;
    let cancelled = false;
    void Promise.resolve()
      .then(() => {
        if (!cancelled) setIsLoadingScoreCols(true);
        return loadAvailableScoreColumnsForClassMonth(targetCid, targetMonth);
      })
      .then((cols) => {
        if (!cancelled) setAvailableScoreColumns(cols);
      })
      .catch((err: unknown) => {
        console.error('Failed loading score columns:', err);
      })
      .finally(() => {
        if (!cancelled) setIsLoadingScoreCols(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, showForm, formTargetClassIds, activeClass?.id, selectedClassId, formScoreTargetMonth, formDueDate]);

  const flushPendingStudentScoreSave = async (trackerObj?: ClassStudentTaskTracker | null): Promise<ClassStudentTaskTracker | null> => {
    const target = trackerObj || activeTracker;
    if (!target) return null;
    const pendingStudentDrafts = pendingScoreDraftsByTracker.get(target.id);
    const pendingGroupDrafts = pendingGroupScoreDraftsByTracker.get(target.id);
    Array.from(scoreTimersByKey.entries()).forEach(([k, timer]) => {
      if (k.startsWith(`${target.id}::`)) {
        clearTimeout(timer);
        scoreTimersByKey.delete(k);
      }
    });
    const hasStudentDrafts = pendingStudentDrafts && Object.keys(pendingStudentDrafts).length > 0;
    const hasGroupDrafts = pendingGroupDrafts && Object.keys(pendingGroupDrafts).length > 0;
    if (!hasStudentDrafts && !hasGroupDrafts) return target;

    const maxScore = Math.max(0, Number(target.scoreMax) || 10);
    const nextScoresMap: Record<string, number> = { ...(target.studentScoresMap || {}) };
    let nextCheckedMap: Record<string, boolean> = { ...(target.checkedMap || {}) };
    const nextGroupScoresMap: Record<string, number> = { ...(target.groupScoresMap || {}) };
    const nextGroupCheckedMap: Record<string, boolean> = { ...(target.groupCheckedMap || {}) };

    if (hasStudentDrafts) {
      Object.entries(pendingStudentDrafts!).forEach(([studentId, rawVal]) => {
        const trimmed = String(rawVal ?? '').trim();
        if (trimmed === '') {
          delete nextScoresMap[studentId];
        } else {
          const parsed = parseFloat(trimmed);
          if (Number.isFinite(parsed)) {
            const clamped = Math.max(0, Math.min(maxScore > 0 ? maxScore : parsed, Math.round(parsed * 1000) / 1000));
            nextScoresMap[studentId] = clamped;
            if (clamped > 0) nextCheckedMap[studentId] = true;
          }
        }
      });
      pendingScoreDraftsByTracker.delete(target.id);
    }

    if (hasGroupDrafts) {
      Object.entries(pendingGroupDrafts!).forEach(([groupId, rawVal]) => {
        const trimmed = String(rawVal ?? '').trim();
        if (trimmed === '') {
          delete nextGroupScoresMap[groupId];
        } else {
          const parsed = parseFloat(trimmed);
          if (Number.isFinite(parsed)) {
            const clamped = Math.max(0, Math.min(maxScore > 0 ? maxScore : parsed, Math.round(parsed * 1000) / 1000));
            nextGroupScoresMap[groupId] = clamped;
            if (clamped > 0) nextGroupCheckedMap[groupId] = true;
          }
        }
      });
      pendingGroupScoreDraftsByTracker.delete(target.id);
      nextCheckedMap = syncCheckedMapFromGroups(target.groups || [], nextGroupCheckedMap);
    }

    const updatedAt = new Date().toISOString();
    const updated: ClassStudentTaskTracker = {
      ...target,
      checkedMap: nextCheckedMap,
      studentScoresMap: nextScoresMap,
      ...(hasGroupDrafts
        ? {
            groupCheckedMap: nextGroupCheckedMap,
            groupScoresMap: nextGroupScoresMap,
          }
        : {}),
      updatedAt,
    };
    setAllTrackers((prev) => prev.map((t) => (t.id === target.id ? updated : t)));
    await homeworkR2Service.update(target.id, {
      checkedMap: nextCheckedMap,
      studentScoresMap: nextScoresMap,
      ...(hasGroupDrafts
        ? {
            groupCheckedMap: nextGroupCheckedMap,
            groupScoresMap: nextGroupScoresMap,
          }
        : {}),
      updatedAt,
    });
    return updated;
  };

  const handleGroupScoreInputChange = (groupId: string, rawVal: string) => {
    if (!activeTracker) return;
    if (rawVal !== '' && !/^\d*\.?\d*$/.test(rawVal)) return;

    const trackerId = activeTracker.id;
    const draftKey = `${trackerId}::grp::${groupId}`;
    setScoreDrafts((prev) => ({ ...prev, [draftKey]: rawVal }));
    const existingGroupDrafts = pendingGroupScoreDraftsByTracker.get(trackerId) || {};
    existingGroupDrafts[groupId] = rawVal;
    pendingGroupScoreDraftsByTracker.set(trackerId, existingGroupDrafts);

    const prevTimer = scoreTimersByKey.get(draftKey);
    if (prevTimer) clearTimeout(prevTimer);
    scoreTimersByKey.set(
      draftKey,
      setTimeout(() => {
        void flushPendingStudentScoreSave(activeTracker);
      }, 350)
    );
  };

  const handleStudentScoreInputChange = (studentId: string, rawVal: string) => {
    if (!activeTracker) return;
    if (rawVal !== '' && !/^\d*\.?\d*$/.test(rawVal)) return;

    const trackerId = activeTracker.id;
    const draftKey = `${trackerId}::${studentId}`;
    setScoreDrafts((prev) => ({ ...prev, [draftKey]: rawVal }));
    const existingTrackerDrafts = pendingScoreDraftsByTracker.get(trackerId) || {};
    existingTrackerDrafts[studentId] = rawVal;
    pendingScoreDraftsByTracker.set(trackerId, existingTrackerDrafts);

    const prevTimer = scoreTimersByKey.get(draftKey);
    if (prevTimer) clearTimeout(prevTimer);
    scoreTimersByKey.set(
      draftKey,
      setTimeout(() => {
        void flushPendingStudentScoreSave(activeTracker);
      }, 350)
    );
  };

  const handleChangeActiveGradingMode = async (mode: ScoreGradingMode) => {
    if (!activeTracker) return;
    const flushed = (await flushPendingStudentScoreSave(activeTracker)) || activeTracker;
    const updatedAt = new Date().toISOString();
    const updated: ClassStudentTaskTracker = {
      ...flushed,
      scoreGradingMode: mode,
      updatedAt,
    };
    setAllTrackers((prev) => prev.map((t) => (t.id === flushed.id ? updated : t)));
    try {
      await homeworkR2Service.update(flushed.id, {
        scoreGradingMode: mode,
        updatedAt,
      });
    } catch (err: unknown) {
      console.error('Failed to update grading mode:', err);
    }
  };

  const loadScorePushPreview = async (
    trackerObj: ClassStudentTaskTracker,
    modeOverride?: ScoreSyncMode
  ) => {
    if (!activeClass) return;
    const mode = modeOverride ?? scorePushSyncMode;
    const targetMonth = resolveTrackerTargetMonth(trackerObj);
    const targetColumnKey = String(trackerObj.scoreColumnKey || 'homework').trim() || 'homework';
    setScorePushLoading(true);
    setScorePushError(null);
    setScorePushSuccess(null);
    try {
      const inspection = await inspectTargetScoreTable({
        classId: activeClass.id,
        targetMonth,
        targetColumnKey,
      });
      const latestTrackers = allTrackers.map((t) => (t.id === trackerObj.id ? trackerObj : t));
      const agg = computeAggregatedStudentScores({
        activeTracker: trackerObj,
        allTrackers: latestTrackers,
        studentIds: classStudents.map((s) => String(s.id || '')).filter(Boolean),
        targetMonth,
        targetColumnKey: inspection.targetColumnKey,
        syncMode: mode,
      });
      const nextEdits: Record<string, string> = {};
      classStudents.forEach((st) => {
        const sid = String(st.id || '').trim();
        if (!sid) return;
        const val = agg.perStudent[sid]?.totalLinkedScore;
        nextEdits[sid] = Number.isFinite(val) ? String(val) : '0';
      });
      setScorePushInspection(inspection);
      setScorePushAggregation(agg);
      setScorePushEdits(nextEdits);
    } catch (err: unknown) {
      console.error('Failed inspecting score table:', err);
      setScorePushError(err instanceof Error ? err.message : 'មិនអាចទាញទិន្នន័យតារាងពិន្ទុបានទេ');
    } finally {
      setScorePushLoading(false);
    }
  };

  const handleOpenScorePushModal = async () => {
    if (!activeTracker) return;
    const flushed = (await flushPendingStudentScoreSave(activeTracker)) || activeTracker;
    setScorePushSyncMode('sum');
    setScorePushAutoEnableCol(true);
    setScorePushOpen(true);
    await loadScorePushPreview(flushed, 'sum');
  };

  const handleSwitchScorePushSyncMode = async (nextMode: ScoreSyncMode) => {
    if (!activeTracker) return;
    setScorePushSyncMode(nextMode);
    await loadScorePushPreview(activeTracker, nextMode);
  };

  const handleAutoCreateScoreTable = async () => {
    if (!activeTracker || !activeClass) return;
    const targetMonth = resolveTrackerTargetMonth(activeTracker);
    const targetColumnKey = String(activeTracker.scoreColumnKey || 'homework').trim() || 'homework';
    setScorePushAutoCreating(true);
    setScorePushError(null);
    try {
      const created = await autoCreateScoreTableForClassMonth({
        cls: activeClass,
        allStudents,
        targetMonth,
        ensureColumnKey: targetColumnKey,
      });
      await loadScorePushPreview(activeTracker, scorePushSyncMode);
      if (created > 0) {
        setScorePushSuccess(`បានបង្កើតតារាងពិន្ទុ និងទាញសិស្សចំនួន ${created} នាក់សម្រាប់ខែ ${targetMonth} រួចរាល់! សូមចុច «បញ្ជាក់បញ្ចូលពិន្ទុ» ខាងក្រោម។`);
      } else {
        setScorePushError('មិនមានសិស្សសកម្មនៅក្នុងថ្នាក់នេះសម្រាប់បង្កើតតារាងទេ។');
      }
    } catch (err: unknown) {
      console.error('Failed auto-creating score table:', err);
      setScorePushError(err instanceof Error ? err.message : 'មិនអាចបង្កើតតារាងពិន្ទុស្វ័យប្រវត្តិបានទេ');
    } finally {
      setScorePushAutoCreating(false);
    }
  };

  const handleConfirmPushScores = async () => {
    if (!activeTracker || !scorePushInspection || !scorePushInspection.tableExists) return;
    if (scorePushInspection.columnInputMode === 'evaluation') {
      setScorePushError('ក្រឡោននេះជាប្រភេទវាយតម្លៃអក្សរ (A/B/C/D) មិនអាចបញ្ចូលពិន្ទុលេខបានទេ។');
      return;
    }
    setScorePushSaving(true);
    setScorePushError(null);
    setScorePushSuccess(null);
    try {
      const valueByScoreRowId: Record<string, string> = {};
      let mappedCount = 0;
      classStudents.forEach((st) => {
        const sid = String(st.id || '').trim();
        const row = scorePushInspection.scoreRowByStudentId[sid];
        if (!row?.id) return;
        const raw = String(scorePushEdits[sid] ?? '0').trim();
        const num = parseFloat(raw);
        valueByScoreRowId[String(row.id)] = raw === '' ? '' : Number.isFinite(num) ? String(Math.round(num * 1000) / 1000) : '0';
        mappedCount++;
      });

      const { updatedCount } = await pushScoresDirectlyToScoreTable({
        inspection: scorePushInspection,
        valueByScoreRowId,
        allStudents,
        enableColumnIfNeeded: scorePushAutoEnableCol,
      });

      const syncedAt = new Date().toISOString();
      const colLabel = scorePushInspection.targetColumnLabel || scorePushInspection.targetColumnKey;
      setAllTrackers((prev) =>
        prev.map((t) =>
          t.id === activeTracker.id
            ? {
                ...t,
                scoreSyncedAt: syncedAt,
                scoreSyncedColumnLabel: colLabel,
              }
            : t
        )
      );
      await homeworkR2Service.update(activeTracker.id, {
        scoreSyncedAt: syncedAt,
        scoreSyncedColumnLabel: colLabel,
        updatedAt: syncedAt,
      });
      await loadScorePushPreview({ ...activeTracker, scoreSyncedAt: syncedAt, scoreSyncedColumnLabel: colLabel }, scorePushSyncMode);
      setScorePushSuccess(
        `✅ បានបញ្ចូលពិន្ទុសិស្សចំនួន ${updatedCount || mappedCount} នាក់ ទៅក្រឡោន «${colLabel}» (${scorePushInspection.targetMonth}) ដោយជោគជ័យ!`
      );
    } catch (err: unknown) {
      console.error('Failed pushing scores to score table:', err);
      setScorePushError(err instanceof Error ? err.message : 'មានបញ្ហាក្នុងការបញ្ចូលពិន្ទុទៅតារាង');
    } finally {
      setScorePushSaving(false);
    }
  };

  const captureBoardCanvas = async (): Promise<HTMLCanvasElement> => {
    const node = captureCardRef.current;
    if (!node) throw new Error('Missing capture card');
    const isMobile = typeof window !== 'undefined' && window.innerWidth < 768;

    if (!isMobile) {
      // DESKTOP: Capture the exact poster card as rendered on screen (WYSIWYG).
      const { canvas } = await captureDomElementAsCanvas(node, {
        scale: exportScale,
        backgroundColor: '#ffffff',
        unclipTruncatedText: false,
        filter: (el) => {
          if (el instanceof Element && (el.classList.contains('no-screenshot') || el.classList.contains('no-print'))) {
            return false;
          }
          return true;
        },
      });
      return canvas;
    }

    // MOBILE: Expand the poster wide FIRST before screenshotting so zero letters or names clip.
    const cols = activeTracker?.columns || 2;
    const isGroupedMode = activeTracker?.assignmentMode === 'group';
    const desktopPosterBase = cols === 3 ? 920 : cols === 2 ? 780 : 560;

    const prevCssText = node.style.cssText;
    const hadCompact = node.hasAttribute('data-bsis-screenshot-compact');
    const savedAncestors: Array<{ el: HTMLElement; cssText: string }> = [];

    node.setAttribute('data-bsis-screenshot-compact', 'true');
    // Release parent overflow clipping while expanding/capturing on small mobile screens
    let anc: HTMLElement | null = node.parentElement;
    while (anc && anc !== document.body) {
      const acs = window.getComputedStyle(anc);
      if (acs.overflowX === 'hidden' || acs.overflowX === 'auto' || acs.overflowX === 'scroll') {
        savedAncestors.push({ el: anc, cssText: anc.style.cssText });
        anc.scrollLeft = 0;
        anc.style.overflowX = 'visible';
      }
      anc = anc.parentElement;
    }

    try {
      // Measure real rendered single-line width of every student/group name with nowrap active
      node.style.width = `${desktopPosterBase}px`;
      node.style.minWidth = `${desktopPosterBase}px`;
      node.style.maxWidth = 'none';
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));

      let maxNameW = 0;
      const nameNodes = node.querySelectorAll<HTMLElement>('[data-full-text-capture="true"]');
      nameNodes.forEach((el) => {
        const w = Math.max(el.scrollWidth, Math.ceil(el.getBoundingClientRect().width));
        if (w > maxNameW) maxNameW = w;
      });

      const minColW = isGroupedMode ? 240 : 185;
      const colContentW = Math.max(minColW, maxNameW + (isGroupedMode ? 52 : 96));
      const maxCap = 1440;
      const computedAutoWidth = Math.max(
        desktopPosterBase,
        Math.min(maxCap, Math.ceil(colContentW * cols + (cols - 1) * 12 + 48))
      );

      node.style.width = `${computedAutoWidth}px`;
      node.style.minWidth = `${computedAutoWidth}px`;
      node.style.maxWidth = `${computedAutoWidth}px`;

      const { canvas } = await captureDomElementAsCanvas(node, {
        scale: exportScale,
        backgroundColor: '#ffffff',
        expandToWidthPx: computedAutoWidth,
        unclipTruncatedText: false,
        filter: (el) => {
          if (el instanceof Element && (el.classList.contains('no-screenshot') || el.classList.contains('no-print'))) {
            return false;
          }
          return true;
        },
      });
      return canvas;
    } finally {
      node.style.cssText = prevCssText;
      for (let i = savedAncestors.length - 1; i >= 0; i--) {
        savedAncestors[i].el.style.cssText = savedAncestors[i].cssText;
      }
      if (!hadCompact) {
        node.removeAttribute('data-bsis-screenshot-compact');
      }
    }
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
                data-full-text-capture="true"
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

          {activeTracker.scoreEnabled && (() => {
            const maxPts = Math.max(0, Number(activeTracker.scoreMax) || 10);
            const gMode = activeTracker.scoreGradingMode === 'actual' ? 'actual' : 'full';
            if (!isDone) {
              return (
                <span
                  className="no-screenshot"
                  title="មិនបានធ្វើ = 0 ពិន្ទុ"
                  style={{
                    padding: '0.12rem 0.34rem',
                    borderRadius: '6px',
                    background: 'rgba(225, 29, 72, 0.12)',
                    color: '#be123c',
                    fontSize: '0.65rem',
                    fontWeight: 800,
                    flexShrink: 0,
                  }}
                >
                  0pt
                </span>
              );
            }
            if (gMode === 'full') {
              return (
                <span
                  className="no-screenshot"
                  title={`បានធ្វើ = ពិន្ទុពេញ ${maxPts}`}
                  style={{
                    padding: '0.12rem 0.36rem',
                    borderRadius: '6px',
                    background: 'rgba(16, 185, 129, 0.16)',
                    color: '#047857',
                    fontSize: '0.65rem',
                    fontWeight: 800,
                    flexShrink: 0,
                  }}
                >
                  +{maxPts}pt
                </span>
              );
            }
            const storedScore = activeTracker.studentScoresMap?.[student.id];
            const draftKey = `${activeTracker.id}::${student.id}`;
            const draftVal =
              scoreDrafts[draftKey] !== undefined
                ? scoreDrafts[draftKey]
                : storedScore !== undefined && Number.isFinite(Number(storedScore))
                  ? String(storedScore)
                  : String(maxPts);
            return (
              <div
                className="no-screenshot"
                onClick={(e) => e.stopPropagation()}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.14rem',
                  flexShrink: 0,
                }}
              >
                <input
                  type="text"
                  inputMode="decimal"
                  value={draftVal}
                  onChange={(e) => handleStudentScoreInputChange(student.id, e.target.value)}
                  onBlur={() => void flushPendingStudentScoreSave(activeTracker)}
                  title={`ដាក់ពិន្ទុជាក់ស្តែង (អតិបរមា ${maxPts})`}
                  style={{
                    width: '42px',
                    padding: '0.12rem 0.24rem',
                    borderRadius: '5px',
                    border: '1px solid rgba(37, 99, 235, 0.45)',
                    background: '#ffffff',
                    color: '#1d4ed8',
                    fontSize: '0.69rem',
                    fontWeight: 800,
                    textAlign: 'center',
                  }}
                />
                <span style={{ fontSize: '0.62rem', fontWeight: 700, color: '#64748b' }}>/{maxPts}</span>
              </div>
            );
          })()}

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

  const renderGroupCheckCard = (grp: TaskGroup, grpIdx: number) => {
    if (!activeTracker) return null;
    const isDone = Boolean(activeTracker.groupCheckedMap?.[grp.id]);
    const grpColor = grp.color || GROUP_THEME_COLORS[grpIdx % GROUP_THEME_COLORS.length];
    const grpNote = activeTracker.groupNotesMap?.[grp.id] || '';
    const isEditingNote = editingNoteGroupId === grp.id;
    const maxPts = Math.max(0, Number(activeTracker.scoreMax) || 10);
    const gMode = activeTracker.scoreGradingMode === 'actual' ? 'actual' : 'full';
    const storedScore = activeTracker.groupScoresMap?.[grp.id];
    const draftKey = `${activeTracker.id}::grp::${grp.id}`;
    const draftVal =
      scoreDrafts[draftKey] !== undefined
        ? scoreDrafts[draftKey]
        : storedScore !== undefined && Number.isFinite(Number(storedScore))
          ? String(storedScore)
          : String(maxPts);

    return (
      <div
        key={grp.id}
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: '0.4rem',
          padding: compactRows ? '0.48rem 0.62rem' : '0.65rem 0.78rem',
          borderRadius: '12px',
          border: isDone ? '1.5px solid #34d399' : '1.5px solid #fca5a5',
          borderTop: `4px solid ${grpColor}`,
          background: isDone ? '#ecfdf5' : '#fff1f2',
          color: '#0f172a',
          boxSizing: 'border-box',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.42rem' }}>
          <button
            type="button"
            onClick={() => void handleToggleGroupCheck(grp.id)}
            style={{
              flex: 1,
              minWidth: 0,
              display: 'flex',
              alignItems: 'center',
              gap: '0.45rem',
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
                width: compactRows ? '20px' : '22px',
                height: compactRows ? '20px' : '22px',
                borderRadius: '6px',
                background: isDone ? '#10b981' : '#e11d48',
                color: '#ffffff',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
                fontSize: '0.76rem',
                fontWeight: 900,
              }}
            >
              {isDone ? '✓' : '✗'}
            </span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div
                data-full-text-capture="true"
                style={{
                  fontSize: compactRows ? '0.84rem' : '0.92rem',
                  fontWeight: 800,
                  color: isDone ? '#065f46' : '#9f1239',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.35rem',
                  flexWrap: 'wrap',
                }}
              >
                <span>{grp.name}</span>
                <span
                  style={{
                    fontSize: '0.67rem',
                    fontWeight: 700,
                    padding: '0.06rem 0.38rem',
                    borderRadius: '999px',
                    background: 'rgba(255,255,255,0.75)',
                    color: '#334155',
                  }}
                >
                  👥 {grp.memberIds.length} នាក់
                </span>
              </div>
              {showStudentNotesOnPoster && grpNote && (
                <div style={{ fontSize: '0.68rem', color: '#b45309', fontWeight: 700, marginTop: '0.08rem' }}>
                  • {grpNote}
                </div>
              )}
            </div>
          </button>

          {activeTracker.scoreEnabled && (
            !isDone ? (
              <span
                className="no-screenshot"
                title="មិនបានធ្វើ = 0 ពិន្ទុ"
                style={{
                  padding: '0.12rem 0.38rem',
                  borderRadius: '6px',
                  background: 'rgba(225, 29, 72, 0.14)',
                  color: '#be123c',
                  fontSize: '0.67rem',
                  fontWeight: 800,
                  flexShrink: 0,
                }}
              >
                0pt (រួម)
              </span>
            ) : gMode === 'full' ? (
              <span
                className="no-screenshot"
                title={`ក្រុមបានធ្វើ = សមាជិកគ្រប់គ្នាទទួល +${maxPts} ពិន្ទុ`}
                style={{
                  padding: '0.12rem 0.42rem',
                  borderRadius: '6px',
                  background: 'rgba(16, 185, 129, 0.18)',
                  color: '#047857',
                  fontSize: '0.67rem',
                  fontWeight: 800,
                  flexShrink: 0,
                }}
              >
                +{maxPts}pt/គ្នា
              </span>
            ) : (
              <div
                className="no-screenshot"
                onClick={(e) => e.stopPropagation()}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.15rem',
                  flexShrink: 0,
                }}
              >
                <input
                  type="text"
                  inputMode="decimal"
                  value={draftVal}
                  onChange={(e) => handleGroupScoreInputChange(grp.id, e.target.value)}
                  onBlur={() => void flushPendingStudentScoreSave(activeTracker)}
                  title={`ពិន្ទុរួមក្រុម (អតិបរមា ${maxPts})`}
                  style={{
                    width: '44px',
                    padding: '0.14rem 0.25rem',
                    borderRadius: '5px',
                    border: '1px solid rgba(37, 99, 235, 0.48)',
                    background: '#ffffff',
                    color: '#1d4ed8',
                    fontSize: '0.7rem',
                    fontWeight: 800,
                    textAlign: 'center',
                  }}
                />
                <span style={{ fontSize: '0.64rem', fontWeight: 700, color: '#64748b' }}>/{maxPts}</span>
              </div>
            )
          )}

          <button
            type="button"
            className="no-screenshot"
            onClick={(e) => {
              e.stopPropagation();
              if (isEditingNote) {
                setEditingNoteGroupId(null);
              } else {
                setEditingNoteGroupId(grp.id);
                setGroupNoteDraft(grpNote);
              }
            }}
            title="បន្ថែមចំណាំសម្រាប់ក្រុម"
            style={{
              border: 'none',
              background: grpNote ? 'rgba(217, 119, 6, 0.16)' : 'rgba(148, 163, 184, 0.2)',
              color: grpNote ? '#b45309' : '#64748b',
              borderRadius: '5px',
              padding: '0.14rem 0.34rem',
              fontSize: '0.68rem',
              fontWeight: 700,
              cursor: 'pointer',
              flexShrink: 0,
            }}
          >
            ✎
          </button>
        </div>

        {isEditingNote && (
          <div className="no-screenshot" style={{ display: 'flex', gap: '0.25rem', alignItems: 'center' }}>
            <input
              type="text"
              autoFocus
              value={groupNoteDraft}
              onChange={(e) => setGroupNoteDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void handleSaveGroupNote(grp.id, groupNoteDraft);
                } else if (e.key === 'Escape') {
                  setEditingNoteGroupId(null);
                }
              }}
              placeholder="ចំណាំសម្រាប់ក្រុម..."
              style={{
                flex: 1,
                padding: '0.22rem 0.44rem',
                borderRadius: '6px',
                border: '1px solid #cbd5e1',
                fontSize: '0.7rem',
                background: '#ffffff',
                color: '#0f172a',
              }}
            />
            <button
              type="button"
              onClick={() => void handleSaveGroupNote(grp.id, groupNoteDraft)}
              style={{
                padding: '0.22rem 0.48rem',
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

        {/* Group Members List */}
        {grp.memberIds.length === 0 ? (
          <div style={{ fontSize: '0.72rem', color: '#64748b', fontStyle: 'italic' }}>
            មិនទាន់មានសមាជិកក្នុងក្រុមនេះទេ
          </div>
        ) : (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.28rem' }}>
            {grp.memberIds.map((mid, mIdx) => {
              const st = studentLookupMap.get(mid);
              const mName = String(st?.fullName || st?.name || mid);
              const isLeader = grp.leaderId === mid;
              return (
                <span
                  key={mid}
                  data-full-text-capture="true"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.24rem',
                    padding: compactRows ? '0.16rem 0.42rem' : '0.22rem 0.5rem',
                    borderRadius: '8px',
                    background: 'rgba(255, 255, 255, 0.85)',
                    border: `1px solid ${isDone ? '#a7f3d0' : '#fecdd3'}`,
                    color: '#0f172a',
                    fontSize: compactRows ? '0.73rem' : '0.78rem',
                    fontWeight: 700,
                  }}
                >
                  <span style={{ color: grpColor, fontWeight: 800 }}>{mIdx + 1}.</span>
                  <span>{mName}</span>
                  {isLeader && <span title="ប្រធានក្រុម">👑</span>}
                  {showStudentId && st?.studentId && (
                    <span style={{ fontSize: '0.65rem', color: '#64748b' }}>({st.studentId})</span>
                  )}
                  {showGender && st?.gender && (
                    <span style={{ fontSize: '0.65rem', color: '#64748b' }}>· {st.gender}</span>
                  )}
                </span>
              );
            })}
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

              {/* Completion Status Filter Tabs (Active vs Completed) */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr 0.75fr',
                  gap: '0.22rem',
                  padding: '0.2rem',
                  borderRadius: '8px',
                  background: 'var(--main-bg)',
                  border: '1px solid var(--border-color)',
                }}
              >
                {(
                  [
                    ['active', `កំពុងធ្វើ (${classCompletionCounts.active})`],
                    ['completed', `បានបញ្ចប់ (${classCompletionCounts.completed})`],
                    ['all', `សរុប (${classCompletionCounts.active + classCompletionCounts.completed})`],
                  ] as const
                ).map(([cKey, cLbl]) => (
                  <button
                    key={cKey}
                    type="button"
                    onClick={() => setTrackerCompletionFilter(cKey)}
                    style={{
                      padding: '0.22rem 0.25rem',
                      borderRadius: '6px',
                      border: 'none',
                      background:
                        trackerCompletionFilter === cKey
                          ? cKey === 'completed'
                            ? '#059669'
                            : '#2563eb'
                          : 'transparent',
                      color: trackerCompletionFilter === cKey ? '#ffffff' : 'var(--text-secondary)',
                      fontSize: '0.66rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {cLbl}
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
                  {trackerCompletionFilter === 'completed'
                    ? 'មិនទាន់មានកិច្ចការបានបញ្ចប់ទេ។'
                    : (
                      <>
                        មិនទាន់មានកិច្ចការផ្ទះ ឬការងារតាមដានទេ។ ចុច <strong>«+ កិច្ចការផ្ទះ»</strong> ដើម្បីបង្កើត!
                      </>
                    )}
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                  {classTrackers.map((tr) => {
                    const isSelected = activeTracker?.id === tr.id && !showForm;
                    const { done: trDone, total: trTotal, pct: trPct } = getTrackerDoneStats(tr, classStudents);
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
                                {tr.assignmentMode === 'group' ? '👥 ក្រុម' : tr.taskKind === 'homework' ? 'HW' : 'Task'}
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
                              {tr.isCompleted && (
                                <span
                                  style={{
                                    padding: '0.02rem 0.34rem',
                                    borderRadius: '999px',
                                    background: 'rgba(16, 185, 129, 0.16)',
                                    color: '#047857',
                                    fontWeight: 800,
                                    fontSize: '0.62rem',
                                  }}
                                >
                                  ✓ បានបញ្ចប់
                                </span>
                              )}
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
                            {trDone}/{trTotal}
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
                          style={{ display: 'flex', gap: '0.28rem', justifyContent: 'flex-end', flexWrap: 'wrap' }}
                        >
                          <button
                            type="button"
                            onClick={() => void handleToggleTrackerCompleted(tr)}
                            title={tr.isCompleted ? 'បើកតាមដានកិច្ចការនេះឡើងវិញ' : 'សម្គាល់ថាកិច្ចការបានបញ្ចប់'}
                            style={{
                              padding: '0.14rem 0.42rem',
                              borderRadius: '5px',
                              border: tr.isCompleted
                                ? '1px solid rgba(59, 130, 246, 0.35)'
                                : '1px solid rgba(16, 185, 129, 0.4)',
                              background: tr.isCompleted
                                ? 'rgba(59, 130, 246, 0.1)'
                                : 'rgba(16, 185, 129, 0.12)',
                              color: tr.isCompleted ? '#2563eb' : '#047857',
                              fontSize: '0.66rem',
                              fontWeight: 800,
                              cursor: 'pointer',
                            }}
                          >
                            {tr.isCompleted ? '↺ បើកវិញ' : '✓ បញ្ចប់'}
                          </button>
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

                  {/* Assignment Mode: Individual vs Group Work */}
                  <div
                    style={{
                      padding: '0.62rem 0.75rem',
                      borderRadius: '10px',
                      border: '1px solid var(--border-color)',
                      background: 'var(--bg-secondary)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '0.45rem',
                    }}
                  >
                    <div style={{ fontSize: '0.75rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                      ទម្រង់តាមដាន &amp; ដាក់ពិន្ទុ (Assignment Mode)
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.45rem' }}>
                      <button
                        type="button"
                        onClick={() => setFormAssignmentMode('individual')}
                        style={{
                          padding: '0.46rem 0.62rem',
                          borderRadius: '8px',
                          border:
                            formAssignmentMode === 'individual'
                              ? '1.5px solid #4f46e5'
                              : '1px solid var(--border-color)',
                          background:
                            formAssignmentMode === 'individual'
                              ? 'rgba(79, 70, 229, 0.14)'
                              : 'var(--main-bg)',
                          color: formAssignmentMode === 'individual' ? '#4338ca' : 'var(--text-secondary)',
                          fontSize: '0.76rem',
                          fontWeight: 800,
                          cursor: 'pointer',
                          textAlign: 'left',
                        }}
                      >
                        👤 ការងារបុគ្គល (Individual)
                        <div style={{ fontSize: '0.66rem', fontWeight: 600, opacity: 0.85, marginTop: '0.08rem' }}>
                          Check &amp; ដាក់ពិន្ទុសិស្សម្នាក់ៗ
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => setFormAssignmentMode('group')}
                        style={{
                          padding: '0.46rem 0.62rem',
                          borderRadius: '8px',
                          border:
                            formAssignmentMode === 'group'
                              ? '1.5px solid #4f46e5'
                              : '1px solid var(--border-color)',
                          background:
                            formAssignmentMode === 'group'
                              ? 'rgba(79, 70, 229, 0.14)'
                              : 'var(--main-bg)',
                          color: formAssignmentMode === 'group' ? '#4338ca' : 'var(--text-secondary)',
                          fontSize: '0.76rem',
                          fontWeight: 800,
                          cursor: 'pointer',
                          textAlign: 'left',
                        }}
                      >
                        👥 ការងារក្រុម (Group Work)
                        <div style={{ fontSize: '0.66rem', fontWeight: 600, opacity: 0.85, marginTop: '0.08rem' }}>
                          បង្កើតក្រុម • ពិន្ទុបានរួមជាក្រុម
                        </div>
                      </button>
                    </div>
                  </div>

                  {formAssignmentMode === 'group' && (() => {
                    const formPrimaryClassId = formTargetClassIds[0] || activeClass?.id || '';
                    const formPrimaryCls = classes.find((c) => c.id === formPrimaryClassId) || activeClass;
                    const formStudents = getStudentsForClass(formPrimaryCls, allStudents);
                    return (
                      <TaskGroupManagerPanel
                        groups={formGroups}
                        students={formStudents}
                        classId={formPrimaryClassId}
                        isMobile={isMobileViewport}
                        onChange={setFormGroups}
                      />
                    );
                  })()}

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

                  {/* 3. Score Table Connection (ពិន្ទុ) */}
                  <div
                    style={{
                      padding: '0.68rem 0.78rem',
                      borderRadius: '10px',
                      border: formScoreEnabled
                        ? '1px solid rgba(16, 185, 129, 0.45)'
                        : '1px solid var(--border-color)',
                      background: formScoreEnabled
                        ? 'rgba(16, 185, 129, 0.07)'
                        : 'var(--main-bg)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '0.55rem',
                    }}
                  >
                    <label
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '0.5rem',
                        cursor: 'pointer',
                      }}
                    >
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.42rem', fontSize: '0.78rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                        <input
                          type="checkbox"
                          checked={formScoreEnabled}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            setFormScoreEnabled(checked);
                            if (checked && !formScoreTargetMonth) {
                              setFormScoreTargetMonth((formDueDate || getTodayYMD()).slice(0, 7));
                            }
                          }}
                        />
                        <span>🏆 ភ្ជាប់ពិន្ទុជាមួយតារាងបញ្ចូលពិន្ទុ (Scores)</span>
                      </span>
                      <span style={{ fontSize: '0.69rem', fontWeight: 700, color: formScoreEnabled ? '#059669' : 'var(--text-secondary)' }}>
                        {formScoreEnabled ? 'បានបើកការភ្ជាប់ពិន្ទុ' : 'មិនភ្ជាប់ពិន្ទុ'}
                      </span>
                    </label>

                    {formScoreEnabled && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
                        <div style={{ display: 'grid', gridTemplateColumns: isMobileViewport ? '1fr' : '1.2fr 1.2fr 1fr', gap: '0.5rem' }}>
                          {/* Column Select */}
                          <div>
                            <div style={{ fontSize: '0.72rem', fontWeight: 700, marginBottom: '0.2rem', color: 'var(--text-secondary)' }}>
                              ភ្ជាប់ចូលក្រឡោនពិន្ទុ {isLoadingScoreCols ? '(កំពុងផ្ទុក...)' : ''}
                            </div>
                            <select
                              value={formScoreColumnKey}
                              onChange={(e) => setFormScoreColumnKey(e.target.value)}
                              style={{
                                width: '100%',
                                padding: '0.4rem 0.52rem',
                                borderRadius: '8px',
                                border: '1px solid var(--border-color)',
                                background: 'var(--card-bg)',
                                color: 'var(--text-primary)',
                                fontSize: '0.78rem',
                                fontWeight: 700,
                              }}
                            >
                              {(() => {
                                const numericCols = availableScoreColumns.filter((c) => c.inputMode !== 'evaluation');
                                const hasSelected = numericCols.some((c) => c.key === formScoreColumnKey);
                                return (
                                  <>
                                    {!hasSelected && formScoreColumnKey && (
                                      <option value={formScoreColumnKey}>{formScoreColumnKey}</option>
                                    )}
                                    {numericCols.length > 0 ? (
                                      numericCols.map((col) => (
                                        <option key={col.key} value={col.key}>
                                          {col.label}
                                          {col.isEnabled ? '' : ' [លាក់]'}
                                        </option>
                                      ))
                                    ) : (
                                      <>
                                        <option value="homework">កិច្ចការផ្ទះ (Homework)</option>
                                        <option value="reading">អាន (Reading)</option>
                                        <option value="writing">សរសេរ (Writing)</option>
                                        <option value="dictation">តាមអាន (Dictation)</option>
                                        <option value="quiz">សំណួរខ្លី (Quiz)</option>
                                        <option value="exercise">លំហាត់ (Exercise)</option>
                                        <option value="speaking">និយាយ (Speaking)</option>
                                        <option value="listening">ស្តាប់ (Listening)</option>
                                        <option value="presentation">បទបង្ហាញ (Presentation)</option>
                                        <option value="spelling">ប្រកបអក្សរ (Spelling)</option>
                                        <option value="test">ប្រឡង (Test)</option>
                                      </>
                                    )}
                                  </>
                                );
                              })()}
                            </select>
                          </div>

                          {/* Max Score + Presets */}
                          <div>
                            <div style={{ fontSize: '0.72rem', fontWeight: 700, marginBottom: '0.2rem', color: 'var(--text-secondary)' }}>
                              ពិន្ទុពេញសម្រាប់កិច្ចការនេះ
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.28rem', flexWrap: 'wrap' }}>
                              <input
                                type="number"
                                min="0.5"
                                step="0.5"
                                value={formScoreMax}
                                onChange={(e) => setFormScoreMax(e.target.value)}
                                style={{
                                  width: '68px',
                                  padding: '0.38rem 0.45rem',
                                  borderRadius: '8px',
                                  border: '1px solid var(--border-color)',
                                  background: 'var(--card-bg)',
                                  color: 'var(--text-primary)',
                                  fontSize: '0.8rem',
                                  fontWeight: 800,
                                }}
                              />
                              {['1', '2', '5', '10', '20'].map((preset) => (
                                <button
                                  key={preset}
                                  type="button"
                                  onClick={() => setFormScoreMax(preset)}
                                  style={{
                                    padding: '0.24rem 0.42rem',
                                    borderRadius: '6px',
                                    border:
                                      formScoreMax === preset
                                        ? '1px solid #059669'
                                        : '1px solid var(--border-color)',
                                    background:
                                      formScoreMax === preset
                                        ? 'rgba(16, 185, 129, 0.16)'
                                        : 'var(--card-bg)',
                                    color:
                                      formScoreMax === preset
                                        ? '#059669'
                                        : 'var(--text-secondary)',
                                    fontSize: '0.7rem',
                                    fontWeight: 800,
                                    cursor: 'pointer',
                                  }}
                                >
                                  {preset}
                                </button>
                              ))}
                            </div>
                          </div>

                          {/* Target Month */}
                          <div>
                            <div style={{ fontSize: '0.72rem', fontWeight: 700, marginBottom: '0.2rem', color: 'var(--text-secondary)' }}>
                              ខែនៃតារាងពិន្ទុ
                            </div>
                            <input
                              type="month"
                              value={formScoreTargetMonth}
                              onChange={(e) => setFormScoreTargetMonth(e.target.value)}
                              style={{
                                width: '100%',
                                padding: '0.38rem 0.5rem',
                                borderRadius: '8px',
                                border: '1px solid var(--border-color)',
                                background: 'var(--card-bg)',
                                color: 'var(--text-primary)',
                                fontSize: '0.78rem',
                                fontWeight: 700,
                                boxSizing: 'border-box',
                              }}
                            />
                          </div>
                        </div>

                        {/* Grading Mode Selection */}
                        <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
                          <button
                            type="button"
                            onClick={() => setFormScoreGradingMode('full')}
                            style={{
                              flex: 1,
                              minWidth: '185px',
                              padding: '0.42rem 0.62rem',
                              borderRadius: '8px',
                              border:
                                formScoreGradingMode === 'full'
                                  ? '1.5px solid #059669'
                                  : '1px solid var(--border-color)',
                              background:
                                formScoreGradingMode === 'full'
                                  ? 'rgba(16, 185, 129, 0.14)'
                                  : 'var(--card-bg)',
                              color: formScoreGradingMode === 'full' ? '#047857' : 'var(--text-secondary)',
                              fontSize: '0.74rem',
                              fontWeight: 800,
                              cursor: 'pointer',
                              textAlign: 'left',
                            }}
                          >
                            ✅ ឱ្យពិន្ទុពេញ ({formScoreMax || '10'} ពិន្ទុ)
                            <div style={{ fontSize: '0.67rem', fontWeight: 600, opacity: 0.85, marginTop: '0.08rem' }}>
                              សិស្សគ្រីសរួចទទួល {formScoreMax || '10'} ពេញ · មិនធ្វើ = 0
                            </div>
                          </button>
                          <button
                            type="button"
                            onClick={() => setFormScoreGradingMode('actual')}
                            style={{
                              flex: 1,
                              minWidth: '185px',
                              padding: '0.42rem 0.62rem',
                              borderRadius: '8px',
                              border:
                                formScoreGradingMode === 'actual'
                                  ? '1.5px solid #2563eb'
                                  : '1px solid var(--border-color)',
                              background:
                                formScoreGradingMode === 'actual'
                                  ? 'rgba(59, 130, 246, 0.14)'
                                  : 'var(--card-bg)',
                              color: formScoreGradingMode === 'actual' ? '#1d4ed8' : 'var(--text-secondary)',
                              fontSize: '0.74rem',
                              fontWeight: 800,
                              cursor: 'pointer',
                              textAlign: 'left',
                            }}
                          >
                            ✍️ ដាក់តាមជាក់ស្តែង (0 ~ {formScoreMax || '10'})
                            <div style={{ fontSize: '0.67rem', fontWeight: 600, opacity: 0.85, marginTop: '0.08rem' }}>
                              វាយពិន្ទុជាក់ស្តែងសិស្សម្នាក់ៗ · មិនធ្វើ = 0
                            </div>
                          </button>
                        </div>

                        <div style={{ fontSize: '0.69rem', color: 'var(--text-secondary)', lineHeight: 1.4 }}>
                          💡 សិស្សមិនទាន់ធ្វើ (✗) ស្មើ <strong>0</strong> ដោយស្វ័យប្រវត្តិ។ ប្រសិនបើក្នុងខែតែមួយមានកិច្ចការច្រើនភ្ជាប់ទៅក្រឡោនដូចគ្នា ពេលចុច «បញ្ចូលពិន្ទុ Direct» ប្រព័ន្ធនឹង <strong>បូកសរុប (Sum)</strong> ឱ្យស្វ័យប្រវត្តិ។
                        </div>
                      </div>
                    )}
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
                                        {tr.assignmentMode === 'group' ? '👥 ' : tr.taskKind === 'homework' ? '📚 ' : '✅ '}
                                        {tr.title}
                                        {tr.isCompleted && (
                                          <span
                                            style={{
                                              marginLeft: '0.32rem',
                                              padding: '0.04rem 0.34rem',
                                              borderRadius: '999px',
                                              background: 'rgba(16, 185, 129, 0.2)',
                                              color: '#047857',
                                              fontSize: '0.63rem',
                                              fontWeight: 800,
                                            }}
                                          >
                                            ✓ បានបញ្ចប់
                                          </span>
                                        )}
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

                    {activeTracker.assignmentMode === 'group' && (
                      <button
                        type="button"
                        onClick={handleOpenGroupManager}
                        title="បន្ថែមក្រុម / រៀបចំសមាជិកក្រុម"
                        style={{
                          padding: '0.32rem 0.62rem',
                          borderRadius: '8px',
                          border: '1px solid rgba(79, 70, 229, 0.4)',
                          background: 'rgba(79, 70, 229, 0.12)',
                          color: '#4338ca',
                          fontSize: '0.74rem',
                          fontWeight: 800,
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.26rem',
                        }}
                      >
                        <span>👥</span>
                        <span>រៀបចំក្រុម ({(activeTracker.groups || []).length})</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => void handleToggleTrackerCompleted(activeTracker)}
                      title={
                        activeTracker.isCompleted
                          ? 'កិច្ចការនេះបានបញ្ចប់រួច — ចុចដើម្បីបើកតាមដានឡើងវិញ'
                          : 'ចុចដើម្បីសម្គាល់ថាកិច្ចការបានបញ្ចប់រួចរាល់'
                      }
                      style={{
                        padding: '0.32rem 0.66rem',
                        borderRadius: '8px',
                        border: activeTracker.isCompleted
                          ? '1px solid rgba(59, 130, 246, 0.45)'
                          : '1px solid rgba(16, 185, 129, 0.45)',
                        background: activeTracker.isCompleted
                          ? 'rgba(59, 130, 246, 0.12)'
                          : 'rgba(16, 185, 129, 0.14)',
                        color: activeTracker.isCompleted ? '#1d4ed8' : '#047857',
                        fontSize: '0.74rem',
                        fontWeight: 800,
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.25rem',
                      }}
                    >
                      <span>{activeTracker.isCompleted ? '↺' : '✅'}</span>
                      <span>{activeTracker.isCompleted ? 'បើកតាមដានវិញ' : 'កិច្ចការបានបញ្ចប់'}</span>
                    </button>

                    {activeTracker.scoreEnabled && (
                      <button
                        type="button"
                        onClick={() => void handleOpenScorePushModal()}
                        title={`បញ្ចូលពិន្ទុ Direct ទៅតារាងពិន្ទុ (${resolveTrackerTargetMonth(activeTracker)})`}
                        style={{
                          padding: '0.34rem 0.72rem',
                          borderRadius: '8px',
                          border: '1px solid rgba(16, 185, 129, 0.45)',
                          background: activeTracker.scoreSyncedAt
                            ? 'linear-gradient(135deg, #059669 0%, #0d9488 100%)'
                            : 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                          color: '#ffffff',
                          fontSize: '0.75rem',
                          fontWeight: 800,
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.28rem',
                          boxShadow: '0 2px 6px rgba(5, 150, 105, 0.25)',
                        }}
                      >
                        <span>🏆</span>
                        <span>
                          {activeTracker.scoreSyncedAt ? 'បញ្ចូលពិន្ទុ Direct ✓' : 'បញ្ចូលពិន្ទុ Direct'}
                        </span>
                      </button>
                    )}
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
                    {activeTracker.assignmentMode === 'group' && (
                      <button
                        type="button"
                        onClick={handleOpenGroupManager}
                        title="បន្ថែមក្រុម / រៀបចំសមាជិកក្រុម"
                        style={{
                          padding: '0.32rem 0.62rem',
                          borderRadius: '8px',
                          border: '1px solid rgba(79, 70, 229, 0.4)',
                          background: 'rgba(79, 70, 229, 0.12)',
                          color: '#4338ca',
                          fontSize: '0.74rem',
                          fontWeight: 800,
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.26rem',
                        }}
                      >
                        <span>👥</span>
                        <span>រៀបចំក្រុម ({(activeTracker.groups || []).length})</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => void handleToggleTrackerCompleted(activeTracker)}
                      title={
                        activeTracker.isCompleted
                          ? 'កិច្ចការនេះបានបញ្ចប់រួច — ចុចដើម្បីបើកតាមដានឡើងវិញ'
                          : 'ចុចដើម្បីសម្គាល់ថាកិច្ចការបានបញ្ចប់រួចរាល់'
                      }
                      style={{
                        padding: '0.32rem 0.66rem',
                        borderRadius: '8px',
                        border: activeTracker.isCompleted
                          ? '1px solid rgba(59, 130, 246, 0.45)'
                          : '1px solid rgba(16, 185, 129, 0.45)',
                        background: activeTracker.isCompleted
                          ? 'rgba(59, 130, 246, 0.12)'
                          : 'rgba(16, 185, 129, 0.14)',
                        color: activeTracker.isCompleted ? '#1d4ed8' : '#047857',
                        fontSize: '0.74rem',
                        fontWeight: 800,
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.25rem',
                      }}
                    >
                      <span>{activeTracker.isCompleted ? '↺' : '✅'}</span>
                      <span>{activeTracker.isCompleted ? 'បើកតាមដានវិញ' : 'កិច្ចការបានបញ្ចប់'}</span>
                    </button>

                    {activeTracker.scoreEnabled && (
                      <div
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.24rem',
                          padding: '0.16rem 0.42rem',
                          borderRadius: '7px',
                          border: '1px solid rgba(16, 185, 129, 0.35)',
                          background: 'rgba(16, 185, 129, 0.08)',
                          fontSize: '0.68rem',
                          fontWeight: 700,
                          color: '#047857',
                        }}
                      >
                        <span>🏆 {activeTracker.scoreMax || 10}pt</span>
                        <span style={{ opacity: 0.6 }}>·</span>
                        <span>{activeTracker.scoreSyncedColumnLabel || activeTracker.scoreColumnKey || 'homework'}</span>
                        <span style={{ opacity: 0.6 }}>({resolveTrackerTargetMonth(activeTracker)})</span>
                        <button
                          type="button"
                          onClick={() => void handleChangeActiveGradingMode('full')}
                          style={{
                            marginLeft: '0.18rem',
                            padding: '0.12rem 0.34rem',
                            borderRadius: '5px',
                            border: 'none',
                            background: (activeTracker.scoreGradingMode || 'full') === 'full' ? '#059669' : 'transparent',
                            color: (activeTracker.scoreGradingMode || 'full') === 'full' ? '#ffffff' : '#047857',
                            fontSize: '0.66rem',
                            fontWeight: 800,
                            cursor: 'pointer',
                          }}
                          title="សិស្សគ្រីសរួចទទួលពិន្ទុពេញ"
                        >
                          ពេញ
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleChangeActiveGradingMode('actual')}
                          style={{
                            padding: '0.12rem 0.34rem',
                            borderRadius: '5px',
                            border: 'none',
                            background: activeTracker.scoreGradingMode === 'actual' ? '#2563eb' : 'transparent',
                            color: activeTracker.scoreGradingMode === 'actual' ? '#ffffff' : '#1d4ed8',
                            fontSize: '0.66rem',
                            fontWeight: 800,
                            cursor: 'pointer',
                          }}
                          title="កែពិន្ទុជាក់ស្តែងសិស្សម្នាក់ៗ"
                        >
                          ជាក់ស្តែង
                        </button>
                      </div>
                    )}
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
                    overflowX: 'auto',
                    padding: isMobileViewport ? '0.6rem' : '1rem',
                    display: 'flex',
                    justifyContent: isMobileViewport ? 'flex-start' : 'center',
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
                            <div style={{ fontSize: compactRows ? '1.1rem' : '1.28rem', fontWeight: 800, marginTop: '0.18rem', lineHeight: 1.35, display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '0.4rem' }}>
                              <span>
                                {activeTracker.assignmentMode === 'group'
                                  ? '👥 '
                                  : activeTracker.taskKind === 'homework'
                                    ? '📚 '
                                    : ''}
                                {activeTracker.title}
                              </span>
                              {activeTracker.assignmentMode === 'group' && (
                                <span
                                  style={{
                                    fontSize: '0.68rem',
                                    fontWeight: 800,
                                    padding: '0.12rem 0.48rem',
                                    borderRadius: '999px',
                                    background: 'rgba(255,255,255,0.24)',
                                  }}
                                >
                                  ការងារក្រុម ({stats.groupDone}/{stats.groupTotal} ក្រុម)
                                </span>
                              )}
                              {activeTracker.isCompleted && (
                                <span
                                  style={{
                                    fontSize: '0.68rem',
                                    fontWeight: 800,
                                    padding: '0.12rem 0.48rem',
                                    borderRadius: '999px',
                                    background: 'rgba(16, 185, 129, 0.85)',
                                  }}
                                >
                                  ✓ បានបញ្ចប់
                                </span>
                              )}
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

                    {/* Student or Group Did / Didn't Do Checklist Section */}
                    <div style={{ padding: compactRows ? '0.68rem 0.85rem' : '0.92rem 1.05rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                      {activeTracker.assignmentMode === 'group' ? (() => {
                        const allGrps = activeTracker.groups || [];
                        const q = studentSearch.trim().toLowerCase();
                        const searchedGrps = allGrps
                          .map((grp, idx) => ({ grp, idx }))
                          .filter(({ grp }) => {
                            if (!q) return true;
                            if (grp.name.toLowerCase().includes(q)) return true;
                            return grp.memberIds.some((mid) => {
                              const st = studentLookupMap.get(mid);
                              const nm = String(st?.fullName || st?.name || '').toLowerCase();
                              const code = String(st?.studentId || '').toLowerCase();
                              return nm.includes(q) || code.includes(q);
                            });
                          });
                        const visibleGrps = searchedGrps.filter(({ grp }) => {
                          const gDone = Boolean(activeTracker.groupCheckedMap?.[grp.id]);
                          if (parentViewMode === 'done_only') return gDone;
                          if (parentViewMode === 'pending_only') return !gDone;
                          return true;
                        });
                        const pendingGrps = searchedGrps.filter(({ grp }) => !activeTracker.groupCheckedMap?.[grp.id]);
                        const doneGrps = searchedGrps.filter(({ grp }) => Boolean(activeTracker.groupCheckedMap?.[grp.id]));
                        const assignedIdsSet = new Set<string>();
                        allGrps.forEach((g) => g.memberIds.forEach((id) => assignedIdsSet.add(id)));
                        const unassignedList = classStudents.filter((s) => s?.id && !assignedIdsSet.has(String(s.id)));
                        const groupGridCols = isMobileViewport && !captureStatus.startsWith('cap') ? 1 : Math.min(activeCols, 2);

                        if (allGrps.length === 0) {
                          return (
                            <div
                              style={{
                                padding: '1.5rem',
                                textAlign: 'center',
                                borderRadius: '12px',
                                border: '1.5px dashed #cbd5e1',
                                background: '#f8fafc',
                                display: 'flex',
                                flexDirection: 'column',
                                alignItems: 'center',
                                gap: '0.6rem',
                              }}
                            >
                              <div style={{ fontSize: '0.88rem', fontWeight: 700, color: '#475569' }}>
                                មិនទាន់បានបង្កើតក្រុមសម្រាប់កិច្ចការនេះនៅឡើយទេ
                              </div>
                              <button
                                type="button"
                                className="no-screenshot"
                                onClick={handleOpenGroupManager}
                                style={{
                                  padding: '0.45rem 0.9rem',
                                  borderRadius: '8px',
                                  border: 'none',
                                  background: '#4f46e5',
                                  color: '#ffffff',
                                  fontSize: '0.78rem',
                                  fontWeight: 800,
                                  cursor: 'pointer',
                                }}
                              >
                                👥 + បង្កើតក្រុម និងបន្ថែមសិស្ស
                              </button>
                            </div>
                          );
                        }

                        return (
                          <>
                            {visibleGrps.length === 0 ? (
                              <div style={{ padding: '1.5rem', textAlign: 'center', color: '#64748b', fontSize: '0.86rem', fontWeight: 600 }}>
                                {parentViewMode === 'pending_only' && allGrps.length > 0
                                  ? '🎉 ក្រុមទាំងអស់បានធ្វើកិច្ចការរួចរាល់ 100%!'
                                  : 'គ្មានក្រុមត្រូវនឹងតម្រងនេះទេ។'}
                              </div>
                            ) : parentDisplayLayout === 'grouped' && parentViewMode === 'all' ? (
                              <>
                                {pendingGrps.length > 0 && (
                                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                                    <div style={{ fontSize: '0.78rem', fontWeight: 800, color: '#be123c' }}>
                                      ✗ ក្រុមមិនទាន់ធ្វើ ({pendingGrps.length} ក្រុម)
                                    </div>
                                    <div
                                      style={{
                                        display: 'grid',
                                        gridTemplateColumns: `repeat(${groupGridCols}, minmax(0, 1fr))`,
                                        gap: compactRows ? '0.42rem' : '0.6rem',
                                      }}
                                    >
                                      {pendingGrps.map(({ grp, idx }) => renderGroupCheckCard(grp, idx))}
                                    </div>
                                  </div>
                                )}
                                {doneGrps.length > 0 && (
                                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                                    <div style={{ fontSize: '0.78rem', fontWeight: 800, color: '#047857' }}>
                                      ✅ ក្រុមបានធ្វើរួច ({doneGrps.length} ក្រុម)
                                    </div>
                                    <div
                                      style={{
                                        display: 'grid',
                                        gridTemplateColumns: `repeat(${groupGridCols}, minmax(0, 1fr))`,
                                        gap: compactRows ? '0.42rem' : '0.6rem',
                                      }}
                                    >
                                      {doneGrps.map(({ grp, idx }) => renderGroupCheckCard(grp, idx))}
                                    </div>
                                  </div>
                                )}
                              </>
                            ) : (
                              <div
                                style={{
                                  display: 'grid',
                                  gridTemplateColumns: `repeat(${groupGridCols}, minmax(0, 1fr))`,
                                  gap: compactRows ? '0.42rem' : '0.6rem',
                                }}
                              >
                                {visibleGrps.map(({ grp, idx }) => renderGroupCheckCard(grp, idx))}
                              </div>
                            )}

                            {unassignedList.length > 0 && (
                              <div
                                className="no-screenshot"
                                style={{
                                  padding: '0.52rem 0.72rem',
                                  borderRadius: '9px',
                                  border: '1px dashed rgba(245, 158, 11, 0.55)',
                                  background: 'rgba(245, 158, 11, 0.08)',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'space-between',
                                  gap: '0.5rem',
                                  flexWrap: 'wrap',
                                  fontSize: '0.74rem',
                                  color: '#b45309',
                                  fontWeight: 700,
                                }}
                              >
                                <span>
                                  ⚠️ មានសិស្ស {unassignedList.length} នាក់មិនទាន់ចូលក្រុមណាមួយ (នឹងទទួល 0 ពិន្ទុ)៖{' '}
                                  {unassignedList.slice(0, 5).map((s) => s.fullName || s.name).join(', ')}
                                  {unassignedList.length > 5 ? '...' : ''}
                                </span>
                                <button
                                  type="button"
                                  onClick={handleOpenGroupManager}
                                  style={{
                                    padding: '0.24rem 0.55rem',
                                    borderRadius: '6px',
                                    border: 'none',
                                    background: '#d97706',
                                    color: '#ffffff',
                                    fontSize: '0.71rem',
                                    fontWeight: 800,
                                    cursor: 'pointer',
                                  }}
                                >
                                  + បញ្ចូលសិស្សទៅក្រុម
                                </button>
                              </div>
                            )}
                          </>
                        );
                      })() : visibleStudents.length === 0 ? (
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

      {scorePushOpen && activeTracker && activeClass && (
        <div
          onClick={() => !scorePushSaving && !scorePushAutoCreating && setScorePushOpen(false)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 10060,
            background: 'rgba(15, 23, 42, 0.65)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: isMobileViewport ? '0.5rem' : '1rem',
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: '780px',
              maxHeight: '90vh',
              background: 'var(--card-bg)',
              color: 'var(--text-primary)',
              borderRadius: '16px',
              border: '1px solid var(--border-color)',
              boxShadow: '0 24px 60px rgba(0,0,0,0.38)',
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden',
            }}
          >
            {/* Header */}
            <div
              style={{
                padding: '0.85rem 1.1rem',
                borderBottom: '1px solid var(--border-color)',
                background: 'linear-gradient(135deg, rgba(16,185,129,0.12) 0%, rgba(13,148,136,0.08) 100%)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '0.75rem',
              }}
            >
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: '0.96rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                  <span>🏆</span>
                  <span>បញ្ចូលពិន្ទុ Direct ទៅតារាងបញ្ចូលពិន្ទុ</span>
                </div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '0.16rem' }}>
                  ថ្នាក់ <strong>{activeClass.className}</strong> · ខែ{' '}
                  <strong>{resolveTrackerTargetMonth(activeTracker)}</strong> · ក្រឡោន{' '}
                  <strong>{scorePushInspection?.targetColumnLabel || activeTracker.scoreColumnKey || 'homework'}</strong>
                </div>
              </div>
              <button
                type="button"
                disabled={scorePushSaving || scorePushAutoCreating}
                onClick={() => setScorePushOpen(false)}
                style={{
                  border: '1px solid var(--border-color)',
                  background: 'var(--main-bg)',
                  color: 'var(--text-primary)',
                  width: '30px',
                  height: '30px',
                  borderRadius: '8px',
                  fontSize: '0.95rem',
                  fontWeight: 800,
                  cursor: 'pointer',
                }}
              >
                ✕
              </button>
            </div>

            {/* Body */}
            <div style={{ flex: 1, overflowY: 'auto', padding: '0.9rem 1.05rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              {/* Sync Mode Toggle */}
              <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
                <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    disabled={scorePushLoading || scorePushSaving}
                    onClick={() => void handleSwitchScorePushSyncMode('sum')}
                    style={{
                      padding: '0.38rem 0.7rem',
                      borderRadius: '8px',
                      border: scorePushSyncMode === 'sum' ? '1.5px solid #059669' : '1px solid var(--border-color)',
                      background: scorePushSyncMode === 'sum' ? 'rgba(16,185,129,0.14)' : 'var(--main-bg)',
                      color: scorePushSyncMode === 'sum' ? '#047857' : 'var(--text-secondary)',
                      fontSize: '0.74rem',
                      fontWeight: 800,
                      cursor: 'pointer',
                    }}
                  >
                    ➕ បូកសរុបកិច្ចការក្នុងខែ (Sum)
                  </button>
                  <button
                    type="button"
                    disabled={scorePushLoading || scorePushSaving}
                    onClick={() => void handleSwitchScorePushSyncMode('replace')}
                    style={{
                      padding: '0.38rem 0.7rem',
                      borderRadius: '8px',
                      border: scorePushSyncMode === 'replace' ? '1.5px solid #2563eb' : '1px solid var(--border-color)',
                      background: scorePushSyncMode === 'replace' ? 'rgba(59,130,246,0.14)' : 'var(--main-bg)',
                      color: scorePushSyncMode === 'replace' ? '#1d4ed8' : 'var(--text-secondary)',
                      fontSize: '0.74rem',
                      fontWeight: 800,
                      cursor: 'pointer',
                    }}
                  >
                    🎯 ដាក់តែកិច្ចការនេះ (Replace)
                  </button>
                </div>

                {scorePushAggregation && (
                  <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                    ពិន្ទុអតិបរមាសរុប៖{' '}
                    <strong style={{ color: '#059669' }}>
                      {Math.round(
                        scorePushAggregation.linkedTrackers.reduce(
                          (acc, lt) => acc + (Number(lt.scoreMax) > 0 ? Number(lt.scoreMax) : 0),
                          0
                        ) * 1000
                      ) / 1000}
                    </strong>{' '}
                    pt
                  </div>
                )}
              </div>

              {/* Matched Trackers Breakdown */}
              {scorePushAggregation && scorePushAggregation.linkedTrackers.length > 0 && (
                <div
                  style={{
                    padding: '0.5rem 0.68rem',
                    borderRadius: '9px',
                    background: 'var(--main-bg)',
                    border: '1px solid var(--border-color)',
                    fontSize: '0.72rem',
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: '0.35rem',
                    alignItems: 'center',
                  }}
                >
                  <span style={{ fontWeight: 700, color: 'var(--text-secondary)' }}>
                    ប្រភពកិច្ចការ ({scorePushAggregation.linkedTrackers.length})៖
                  </span>
                  {scorePushAggregation.linkedTrackers.map((mt) => (
                    <span
                      key={mt.id}
                      style={{
                        padding: '0.16rem 0.45rem',
                        borderRadius: '999px',
                        background: mt.id === activeTracker.id ? 'rgba(16,185,129,0.15)' : 'rgba(148,163,184,0.16)',
                        color: mt.id === activeTracker.id ? '#047857' : 'var(--text-primary)',
                        fontWeight: 700,
                      }}
                    >
                      {mt.title} ({mt.scoreMax || 0}pt)
                    </span>
                  ))}
                </div>
              )}

              {scorePushError && (
                <div
                  style={{
                    padding: '0.62rem 0.8rem',
                    borderRadius: '9px',
                    border: '1px solid rgba(239, 68, 68, 0.4)',
                    background: 'rgba(239, 68, 68, 0.1)',
                    color: '#dc2626',
                    fontSize: '0.76rem',
                    fontWeight: 700,
                  }}
                >
                  ⚠️ {scorePushError}
                </div>
              )}

              {scorePushSuccess && (
                <div
                  style={{
                    padding: '0.68rem 0.82rem',
                    borderRadius: '9px',
                    border: '1px solid rgba(16, 185, 129, 0.45)',
                    background: 'rgba(16, 185, 129, 0.12)',
                    color: '#047857',
                    fontSize: '0.77rem',
                    fontWeight: 800,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: '0.5rem',
                  }}
                >
                  <span>{scorePushSuccess}</span>
                  <a
                    href="/dashboard/scores"
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{
                      padding: '0.26rem 0.58rem',
                      borderRadius: '7px',
                      background: '#059669',
                      color: '#ffffff',
                      fontSize: '0.72rem',
                      fontWeight: 800,
                      textDecoration: 'none',
                    }}
                  >
                    📊 បើកតារាងពិន្ទុ
                  </a>
                </div>
              )}

              {scorePushLoading ? (
                <div style={{ padding: '2rem', textAlign: 'center', fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
                  ⏳ កំពុងពិនិត្យតារាងបញ្ចូលពិន្ទុខែ {resolveTrackerTargetMonth(activeTracker)}...
                </div>
              ) : scorePushInspection && !scorePushInspection.tableExists ? (
                <div
                  style={{
                    padding: '1rem',
                    borderRadius: '12px',
                    border: '1.5px dashed rgba(245, 158, 11, 0.55)',
                    background: 'rgba(245, 158, 11, 0.08)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.65rem',
                  }}
                >
                  <div style={{ fontSize: '0.88rem', fontWeight: 800, color: '#b45309' }}>
                    ⚠️ មិនទាន់បានបង្កើតតារាងពិន្ទុសម្រាប់ថ្នាក់ «{activeClass.className}» ក្នុងខែ «{scorePushInspection.targetMonth}» ទេ!
                  </div>
                  <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                    ដើម្បីបញ្ចូលពិន្ទុ Direct បាន តារាងបញ្ចូលពិន្ទុត្រូវមានឈ្មោះសិស្សសម្រាប់ខែនេះជាមុនសិន។ អ្នកអាចចុចប៊ូតុងខាងក្រោមដើម្បីបង្កើត និងទាញសិស្សចូលស្វ័យប្រវត្តិ (ដោយរក្សាអាកប្បកិរិយាពីខែមុនៗផងដែរ) ឬចូលទៅបង្កើតផ្ទាល់នៅទំព័របញ្ចូលពិន្ទុ។
                  </div>
                  <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginTop: '0.15rem' }}>
                    <button
                      type="button"
                      disabled={scorePushAutoCreating}
                      onClick={() => void handleAutoCreateScoreTable()}
                      style={{
                        padding: '0.48rem 0.85rem',
                        borderRadius: '9px',
                        border: 'none',
                        background: 'linear-gradient(135deg, #059669 0%, #0d9488 100%)',
                        color: '#ffffff',
                        fontSize: '0.77rem',
                        fontWeight: 800,
                        cursor: scorePushAutoCreating ? 'wait' : 'pointer',
                      }}
                    >
                      {scorePushAutoCreating
                        ? '⏳ កំពុងបង្កើតតារាងពិន្ទុ...'
                        : '✨ បង្កើតតារាងពិន្ទុ + ទាញសិស្សខែនេះស្វ័យប្រវត្តិ'}
                    </button>
                    <a
                      href="/dashboard/scores"
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.3rem',
                        padding: '0.46rem 0.82rem',
                        borderRadius: '9px',
                        border: '1px solid var(--border-color)',
                        background: 'var(--card-bg)',
                        color: 'var(--text-primary)',
                        fontSize: '0.76rem',
                        fontWeight: 700,
                        textDecoration: 'none',
                      }}
                    >
                      📊 ទៅទំព័របញ្ចូលពិន្ទុ
                    </a>
                  </div>
                </div>
              ) : scorePushInspection ? (
                <>
                  {scorePushInspection.columnInputMode === 'evaluation' && (
                    <div
                      style={{
                        padding: '0.68rem 0.8rem',
                        borderRadius: '9px',
                        border: '1px solid rgba(239, 68, 68, 0.4)',
                        background: 'rgba(239, 68, 68, 0.09)',
                        color: '#dc2626',
                        fontSize: '0.76rem',
                        fontWeight: 700,
                      }}
                    >
                      ⛔ ក្រឡោន «{scorePushInspection.targetColumnLabel}» ជាប្រភេទវាយតម្លៃ A/B/C/D មិនទទួលលេខទេ។ សូមកែប្រែកិច្ចការនេះដើម្បីជ្រើសក្រឡោនពិន្ទុលេខ (ដូចជា Homework / Reading)។
                    </div>
                  )}

                  {!scorePushInspection.columnEnabled && scorePushInspection.columnInputMode !== 'evaluation' && (
                    <label
                      style={{
                        padding: '0.58rem 0.78rem',
                        borderRadius: '9px',
                        border: '1px solid rgba(245, 158, 11, 0.45)',
                        background: 'rgba(245, 158, 11, 0.09)',
                        fontSize: '0.74rem',
                        fontWeight: 700,
                        color: '#b45309',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.45rem',
                        cursor: 'pointer',
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={scorePushAutoEnableCol}
                        onChange={(e) => setScorePushAutoEnableCol(e.target.checked)}
                      />
                      <span>
                        ក្រឡោន «{scorePushInspection.targetColumnLabel}» កំពុងត្រូវបានលាក់ក្នុងខែនេះ — បើកបង្ហាញក្រឡោននេះក្នុងតារាងពិន្ទុស្វ័យប្រវត្តិ
                      </span>
                    </label>
                  )}

                  {/* Missing late-enrolled students notice */}
                  {classStudents.some((s) => s?.id && !scorePushInspection.scoreRowByStudentId[String(s.id)]) && (
                    <div
                      style={{
                        padding: '0.5rem 0.74rem',
                        borderRadius: '8px',
                        border: '1px solid rgba(59, 130, 246, 0.35)',
                        background: 'rgba(59, 130, 246, 0.08)',
                        fontSize: '0.72rem',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '0.5rem',
                        flexWrap: 'wrap',
                      }}
                    >
                      <span>
                        ℹ️ មានសិស្ស{' '}
                        {classStudents.filter((s) => s?.id && !scorePushInspection.scoreRowByStudentId[String(s.id)]).length}{' '}
                        នាក់ក្នុងថ្នាក់មិនទាន់មានឈ្មោះក្នុងតារាងពិន្ទុខែនេះ។
                      </span>
                      <button
                        type="button"
                        disabled={scorePushAutoCreating}
                        onClick={() => void handleAutoCreateScoreTable()}
                        style={{
                          padding: '0.24rem 0.52rem',
                          borderRadius: '6px',
                          border: 'none',
                          background: '#2563eb',
                          color: '#ffffff',
                          fontSize: '0.7rem',
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        {scorePushAutoCreating ? 'កំពុងទាញ...' : '+ ទាញសិស្សខ្វះចូលតារាង'}
                      </button>
                    </div>
                  )}

                  {/* Student Score Table */}
                  <div style={{ border: '1px solid var(--border-color)', borderRadius: '10px', overflow: 'hidden' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.76rem' }}>
                      <thead>
                        <tr style={{ background: 'var(--main-bg)', borderBottom: '1px solid var(--border-color)', textAlign: 'left' }}>
                          <th style={{ padding: '0.45rem 0.55rem', width: '36px' }}>#</th>
                          <th style={{ padding: '0.45rem 0.55rem' }}>សិស្ស</th>
                          <th style={{ padding: '0.45rem 0.55rem' }}>កិច្ចការនេះ</th>
                          <th style={{ padding: '0.45rem 0.55rem', textAlign: 'center' }}>ពិន្ទុចាស់</th>
                          <th style={{ padding: '0.45rem 0.55rem', textAlign: 'right' }}>→ ពិន្ទុថ្មីនឹងបញ្ចូល</th>
                        </tr>
                      </thead>
                      <tbody>
                        {classStudents.map((st, idx) => {
                          const sid = String(st.id || '').trim();
                          const scoreRow = scorePushInspection.scoreRowByStudentId[sid];
                          const isDoneThis = isStudentDoneOnTracker(activeTracker, sid);
                          const stGrp = findStudentGroupOnTracker(activeTracker, sid);
                          const thisPts = resolveStudentScoreForTracker(activeTracker, sid);
                          const oldValRaw = scoreRow ? scoreRow[scorePushInspection.targetColumnKey] : undefined;
                          const oldValText =
                            oldValRaw !== undefined && oldValRaw !== null && String(oldValRaw) !== ''
                              ? String(oldValRaw)
                              : '—';
                          return (
                            <tr
                              key={sid || idx}
                              style={{
                                borderBottom: '1px solid var(--border-color)',
                                opacity: scoreRow ? 1 : 0.55,
                              }}
                            >
                              <td style={{ padding: '0.4rem 0.55rem', color: 'var(--text-secondary)', fontWeight: 700 }}>
                                {idx + 1}
                              </td>
                              <td style={{ padding: '0.4rem 0.55rem' }}>
                                <div style={{ fontWeight: 700 }}>
                                  {st.fullName || st.name}
                                  {stGrp && (
                                    <span
                                      style={{
                                        marginLeft: '0.35rem',
                                        padding: '0.06rem 0.34rem',
                                        borderRadius: '999px',
                                        background: `${stGrp.color || '#4f46e5'}20`,
                                        color: stGrp.color || '#4f46e5',
                                        fontSize: '0.66rem',
                                        fontWeight: 800,
                                      }}
                                    >
                                      👥 {stGrp.name}
                                    </span>
                                  )}
                                </div>
                                {st.studentId && (
                                  <div style={{ fontSize: '0.67rem', color: 'var(--text-secondary)' }}>{st.studentId}</div>
                                )}
                              </td>
                              <td style={{ padding: '0.4rem 0.55rem' }}>
                                <span
                                  style={{
                                    padding: '0.12rem 0.42rem',
                                    borderRadius: '999px',
                                    fontSize: '0.68rem',
                                    fontWeight: 700,
                                    background: isDoneThis ? 'rgba(16,185,129,0.14)' : 'rgba(239,68,68,0.12)',
                                    color: isDoneThis ? '#059669' : '#dc2626',
                                  }}
                                >
                                  {isDoneThis ? `✓ ${thisPts}pt` : '✗ 0pt'}
                                </span>
                              </td>
                              <td style={{ padding: '0.4rem 0.55rem', textAlign: 'center', color: 'var(--text-secondary)', fontWeight: 700 }}>
                                {scoreRow ? oldValText : 'គ្មានក្នុងតារាង'}
                              </td>
                              <td style={{ padding: '0.4rem 0.55rem', textAlign: 'right' }}>
                                {scoreRow ? (
                                  <input
                                    type="number"
                                    min="0"
                                    step="0.5"
                                    value={scorePushEdits[sid] ?? '0'}
                                    onChange={(e) =>
                                      setScorePushEdits((prev) => ({
                                        ...prev,
                                        [sid]: e.target.value,
                                      }))
                                    }
                                    style={{
                                      width: '74px',
                                      padding: '0.26rem 0.4rem',
                                      borderRadius: '6px',
                                      border: '1px solid rgba(16,185,129,0.45)',
                                      background: 'var(--main-bg)',
                                      color: 'var(--text-primary)',
                                      fontSize: '0.78rem',
                                      fontWeight: 800,
                                      textAlign: 'right',
                                    }}
                                  />
                                ) : (
                                  <span style={{ fontSize: '0.69rem', color: 'var(--text-secondary)' }}>—</span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </>
              ) : null}
            </div>

            {/* Footer */}
            <div
              style={{
                padding: '0.75rem 1.05rem',
                borderTop: '1px solid var(--border-color)',
                background: 'var(--main-bg)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '0.6rem',
                flexWrap: 'wrap',
              }}
            >
              <a
                href="/dashboard/scores"
                target="_blank"
                rel="noopener noreferrer"
                style={{
                  fontSize: '0.74rem',
                  fontWeight: 700,
                  color: 'var(--text-secondary)',
                  textDecoration: 'underline',
                }}
              >
                📊 បើកទំព័របញ្ចូលពិន្ទុ
              </a>
              <div style={{ display: 'flex', gap: '0.45rem', alignItems: 'center' }}>
                <button
                  type="button"
                  disabled={scorePushSaving || scorePushAutoCreating}
                  onClick={() => setScorePushOpen(false)}
                  style={{
                    padding: '0.42rem 0.85rem',
                    borderRadius: '8px',
                    border: '1px solid var(--border-color)',
                    background: 'var(--card-bg)',
                    color: 'var(--text-primary)',
                    fontSize: '0.77rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  បិទ
                </button>
                {scorePushInspection?.tableExists && scorePushInspection.columnInputMode !== 'evaluation' && (
                  <button
                    type="button"
                    disabled={scorePushSaving || scorePushLoading}
                    onClick={() => void handleConfirmPushScores()}
                    style={{
                      padding: '0.45rem 0.95rem',
                      borderRadius: '8px',
                      border: 'none',
                      background: scorePushSaving
                        ? '#94a3b8'
                        : 'linear-gradient(135deg, #059669 0%, #0d9488 100%)',
                      color: '#ffffff',
                      fontSize: '0.78rem',
                      fontWeight: 800,
                      cursor: scorePushSaving ? 'wait' : 'pointer',
                    }}
                  >
                    {scorePushSaving
                      ? '⏳ កំពុងបញ្ចូលពិន្ទុ...'
                      : `💾 បញ្ជាក់បញ្ចូលពិន្ទុ (${classStudents.filter((s) => s?.id && scorePushInspection.scoreRowByStudentId[String(s.id)]).length} នាក់)`}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {groupManagerModalOpen && activeTracker && activeClass && (
        <div
          onClick={() => setGroupManagerModalOpen(false)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 10065,
            background: 'rgba(15, 23, 42, 0.65)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: isMobileViewport ? '0.5rem' : '1rem',
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: '820px',
              maxHeight: '90vh',
              background: 'var(--card-bg)',
              color: 'var(--text-primary)',
              borderRadius: '16px',
              border: '1px solid var(--border-color)',
              boxShadow: '0 24px 60px rgba(0,0,0,0.38)',
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                padding: '0.82rem 1.05rem',
                borderBottom: '1px solid var(--border-color)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '0.6rem',
              }}
            >
              <div>
                <div style={{ fontSize: '0.94rem', fontWeight: 800 }}>
                  👥 រៀបចំក្រុម — {activeTracker.title}
                </div>
                <div style={{ fontSize: '0.73rem', color: 'var(--text-secondary)' }}>
                  ថ្នាក់ {activeClass.className} • បង្កើតក្រុម និងបន្ថែមសិស្សចូលក្រុម
                </div>
              </div>
              <button
                type="button"
                onClick={() => setGroupManagerModalOpen(false)}
                style={{
                  border: '1px solid var(--border-color)',
                  background: 'var(--main-bg)',
                  color: 'var(--text-primary)',
                  width: '30px',
                  height: '30px',
                  borderRadius: '8px',
                  fontSize: '0.95rem',
                  fontWeight: 800,
                  cursor: 'pointer',
                }}
              >
                ✕
              </button>
            </div>
            <div style={{ flex: 1, overflowY: 'auto', padding: '0.9rem' }}>
              <TaskGroupManagerPanel
                groups={editingGroupDrafts}
                students={classStudents}
                classId={activeClass.id}
                isMobile={isMobileViewport}
                onChange={setEditingGroupDrafts}
              />
            </div>
            <div
              style={{
                padding: '0.72rem 1.05rem',
                borderTop: '1px solid var(--border-color)',
                background: 'var(--main-bg)',
                display: 'flex',
                justifyContent: 'flex-end',
                gap: '0.45rem',
              }}
            >
              <button
                type="button"
                onClick={() => setGroupManagerModalOpen(false)}
                style={{
                  padding: '0.42rem 0.85rem',
                  borderRadius: '8px',
                  border: '1px solid var(--border-color)',
                  background: 'var(--card-bg)',
                  color: 'var(--text-primary)',
                  fontSize: '0.77rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                បោះបង់
              </button>
              <button
                type="button"
                onClick={() => void handleSaveActiveGroups()}
                style={{
                  padding: '0.44rem 0.95rem',
                  borderRadius: '8px',
                  border: 'none',
                  background: 'linear-gradient(135deg, #4f46e5 0%, #6366f1 100%)',
                  color: '#ffffff',
                  fontSize: '0.78rem',
                  fontWeight: 800,
                  cursor: 'pointer',
                }}
              >
                💾 រក្សាទុកក្រុម
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );

  return createPortal(modalNode, document.body);
}

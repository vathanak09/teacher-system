"use client";

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { domToCanvas } from 'modern-screenshot';
import { AppIcon } from '@/components/AppIcons';
import { useConfirm } from '@/components/ConfirmDialog';
import { classStudentTaskTrackerService } from '@/services/db';
import { formatDateToDMY } from '@/utils/dateFormatter';

export type TrackerColumns = 1 | 2 | 3;
export type TrackerThemeKey = 'indigo' | 'emerald' | 'blue' | 'rose' | 'amber' | 'purple';

export interface ClassStudentTaskTracker {
  id: string;
  classId: string;
  title: string;
  subtitle?: string;
  dueDate?: string;
  columns: TrackerColumns;
  themeColor: TrackerThemeKey;
  checkedMap: Record<string, boolean>;
  createdBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface StudentTaskTrackerModalProps {
  isOpen: boolean;
  onClose: () => void;
  classes: any[];
  allStudents: any[];
  initialClassId?: string | null;
  currentUserName?: string;
}

const THEME_PALETTES: Record<
  TrackerThemeKey,
  { label: string; headerBg: string; accent: string; softBg: string; border: string }
> = {
  indigo: {
    label: 'ខៀវស្វាយ',
    headerBg: 'linear-gradient(135deg, #4338ca 0%, #6366f1 100%)',
    accent: '#4f46e5',
    softBg: '#eef2ff',
    border: '#c7d2fe',
  },
  blue: {
    label: 'ខៀវ',
    headerBg: 'linear-gradient(135deg, #1d4ed8 0%, #0ea5e9 100%)',
    accent: '#2563eb',
    softBg: '#eff6ff',
    border: '#bfdbfe',
  },
  emerald: {
    label: 'បៃតង',
    headerBg: 'linear-gradient(135deg, #047857 0%, #10b981 100%)',
    accent: '#059669',
    softBg: '#ecfdf5',
    border: '#a7f3d0',
  },
  purple: {
    label: 'ស្វាយ',
    headerBg: 'linear-gradient(135deg, #6d28d9 0%, #a855f7 100%)',
    accent: '#7c3aed',
    softBg: '#f5f3ff',
    border: '#ddd6fe',
  },
  rose: {
    label: 'ផ្កាឈូក',
    headerBg: 'linear-gradient(135deg, #be123c 0%, #f43f5e 100%)',
    accent: '#e11d48',
    softBg: '#fff1f2',
    border: '#fecdd3',
  },
  amber: {
    label: 'ទឹកក្រូច',
    headerBg: 'linear-gradient(135deg, #b45309 0%, #f59e0b 100%)',
    accent: '#d97706',
    softBg: '#fffbeb',
    border: '#fde68a',
  },
};

function getTodayYMD(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getStudentsForClass(cls: any, allStudents: any[]): any[] {
  if (!cls) return [];
  const ids: string[] = Array.isArray(cls.studentIds)
    ? cls.studentIds
    : Array.isArray(cls.studentsData)
      ? cls.studentsData.map((s: any) => s?.id).filter(Boolean)
      : [];
  if (ids.length === 0) return [];
  const byId = new Map<string, any>();
  allStudents.forEach((s) => {
    if (s?.id) byId.set(String(s.id), s);
  });
  const matched: any[] = [];
  ids.forEach((id) => {
    const found = byId.get(String(id));
    if (found) matched.push(found);
  });
  return matched.sort((a, b) =>
    String(a.fullName || a.name || '').localeCompare(String(b.fullName || b.name || ''), 'km')
  );
}

export default function StudentTaskTrackerModal({
  isOpen,
  onClose,
  classes,
  allStudents,
  initialClassId,
  currentUserName,
}: StudentTaskTrackerModalProps) {
  const confirmDialog = useConfirm();
  const [mounted, setMounted] = useState(false);
  const [selectedClassId, setSelectedClassId] = useState<string>('');
  const [allTrackers, setAllTrackers] = useState<ClassStudentTaskTracker[]>([]);
  const [activeTrackerId, setActiveTrackerId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  // Create / Edit Tracker Form
  const [showForm, setShowForm] = useState(false);
  const [editingTrackerId, setEditingTrackerId] = useState<string | null>(null);
  const [formTitle, setFormTitle] = useState('');
  const [formSubtitle, setFormSubtitle] = useState('');
  const [formDueDate, setFormDueDate] = useState(() => getTodayYMD());
  const [formColumns, setFormColumns] = useState<TrackerColumns>(2);
  const [formTheme, setFormTheme] = useState<TrackerThemeKey>('indigo');
  const [isSavingForm, setIsSavingForm] = useState(false);

  // Board display & filter options
  const [statusFilter, setStatusFilter] = useState<'all' | 'done' | 'pending'>('all');
  const [studentSearch, setStudentSearch] = useState('');
  const [showStudentId, setShowStudentId] = useState(false);
  const [showGender, setShowGender] = useState(false);
  const [compactRows, setCompactRows] = useState(false);
  const [isMobileViewport, setIsMobileViewport] = useState(false);
  const [showTrackerListOnMobile, setShowTrackerListOnMobile] = useState(false);

  // Screenshot capture state
  const [exportScale, setExportScale] = useState<2 | 3 | 4 | 5>(3);
  const [captureStatus, setCaptureStatus] = useState<'idle' | 'capturing' | 'downloaded' | 'copied' | 'error'>('idle');
  const [captureFeedback, setCaptureFeedback] = useState('');
  const captureCardRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!isOpen || typeof window === 'undefined') return;
    const sync = () => setIsMobileViewport(window.innerWidth < 860);
    sync();
    window.addEventListener('resize', sync);
    return () => window.removeEventListener('resize', sync);
  }, [isOpen]);

  // Initialize selected class when modal opens
  useEffect(() => {
    if (!isOpen) return;
    if (initialClassId && classes.some((c) => c.id === initialClassId)) {
      setSelectedClassId(initialClassId);
    } else if (!selectedClassId && classes.length > 0) {
      setSelectedClassId(classes[0].id);
    }
  }, [isOpen, initialClassId, classes, selectedClassId]);

  // Subscribe to all student task trackers in Realtime Database while modal is open
  useEffect(() => {
    if (!isOpen) return;
    setIsLoading(true);
    const unsub = classStudentTaskTrackerService.subscribeAll((items: any[]) => {
      const normalized: ClassStudentTaskTracker[] = (items || [])
        .filter((it) => it && it.id && it.classId)
        .map((it) => ({
          id: String(it.id),
          classId: String(it.classId),
          title: String(it.title || 'ការងារសិស្ស'),
          subtitle: typeof it.subtitle === 'string' ? it.subtitle : '',
          dueDate: typeof it.dueDate === 'string' ? it.dueDate : '',
          columns: it.columns === 1 || it.columns === 3 ? it.columns : 2,
          themeColor:
            it.themeColor && it.themeColor in THEME_PALETTES
              ? (it.themeColor as TrackerThemeKey)
              : 'indigo',
          checkedMap: it.checkedMap && typeof it.checkedMap === 'object' ? { ...it.checkedMap } : {},
          createdBy: typeof it.createdBy === 'string' ? it.createdBy : '',
          createdAt: String(it.createdAt || ''),
          updatedAt: String(it.updatedAt || ''),
        }))
        .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
      setAllTrackers(normalized);
      setIsLoading(false);
    });
    return () => {
      if (typeof unsub === 'function') unsub();
    };
  }, [isOpen]);

  // Close on Escape
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  const activeClass = useMemo(
    () => classes.find((c) => c.id === selectedClassId) || classes[0] || null,
    [classes, selectedClassId]
  );

  const classTrackers = useMemo(
    () => allTrackers.filter((t) => activeClass && t.classId === activeClass.id),
    [allTrackers, activeClass]
  );

  // Keep activeTrackerId aligned with the selected class
  useEffect(() => {
    if (!isOpen) return;
    if (classTrackers.length === 0) {
      setActiveTrackerId(null);
      return;
    }
    if (!activeTrackerId || !classTrackers.some((t) => t.id === activeTrackerId)) {
      setActiveTrackerId(classTrackers[0].id);
    }
  }, [isOpen, classTrackers, activeTrackerId]);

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

  const visibleStudents = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    return classStudents
      .map((s, idx) => ({ student: s, originalIndex: idx + 1 }))
      .filter(({ student }) => {
        const isDone = Boolean(activeTracker?.checkedMap?.[student.id]);
        if (statusFilter === 'done' && !isDone) return false;
        if (statusFilter === 'pending' && isDone) return false;
        if (!q) return true;
        const name = String(student.fullName || student.name || '').toLowerCase();
        const code = String(student.studentId || '').toLowerCase();
        return name.includes(q) || code.includes(q);
      });
  }, [classStudents, activeTracker, statusFilter, studentSearch]);

  const openCreateForm = () => {
    setEditingTrackerId(null);
    setFormTitle('');
    setFormSubtitle('');
    setFormDueDate(getTodayYMD());
    setFormColumns(classStudents.length > 20 ? 3 : classStudents.length > 10 ? 2 : 1);
    setFormTheme('indigo');
    setShowForm(true);
  };

  const openEditForm = (tracker: ClassStudentTaskTracker) => {
    setEditingTrackerId(tracker.id);
    setFormTitle(tracker.title);
    setFormSubtitle(tracker.subtitle || '');
    setFormDueDate(tracker.dueDate || '');
    setFormColumns(tracker.columns || 2);
    setFormTheme(tracker.themeColor || 'indigo');
    setShowForm(true);
  };

  const handleSaveForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeClass || !formTitle.trim()) return;
    setIsSavingForm(true);
    const nowIso = new Date().toISOString();
    try {
      if (editingTrackerId) {
        const patch = {
          title: formTitle.trim(),
          subtitle: formSubtitle.trim(),
          dueDate: formDueDate.trim(),
          columns: formColumns,
          themeColor: formTheme,
          updatedAt: nowIso,
        };
        await classStudentTaskTrackerService.update(editingTrackerId, patch);
        setActiveTrackerId(editingTrackerId);
      } else {
        const payload = {
          classId: activeClass.id,
          title: formTitle.trim(),
          subtitle: formSubtitle.trim(),
          dueDate: formDueDate.trim(),
          columns: formColumns,
          themeColor: formTheme,
          checkedMap: {},
          createdBy: currentUserName || '',
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        const createdId = await classStudentTaskTrackerService.add(payload);
        if (createdId) {
          setActiveTrackerId(String(createdId));
        }
      }
      setShowForm(false);
      setEditingTrackerId(null);
      setShowTrackerListOnMobile(false);
    } catch (err) {
      console.error('Failed to save student task tracker:', err);
      alert('មិនអាចរក្សាទុកការងារបានទេ សូមព្យាយាមម្តងទៀត។');
    } finally {
      setIsSavingForm(false);
    }
  };

  const handleDuplicateTracker = async (tracker: ClassStudentTaskTracker) => {
    if (!activeClass) return;
    const nowIso = new Date().toISOString();
    try {
      const createdId = await classStudentTaskTrackerService.add({
        classId: activeClass.id,
        title: `${tracker.title} (ចម្លង)`,
        subtitle: tracker.subtitle || '',
        dueDate: getTodayYMD(),
        columns: tracker.columns,
        themeColor: tracker.themeColor,
        checkedMap: {},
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
      title: 'លុបការងារតាមដានសិស្ស',
      message: `តើលោកអ្នកពិតជាចង់លុប "${tracker.title}" មែនទេ?`,
      confirmText: 'លុប',
      cancelText: 'បោះបង់',
      variant: 'danger',
    });
    if (!ok) return;
    try {
      await classStudentTaskTrackerService.delete(tracker.id);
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

    // Optimistic local update for zero-lag clicking
    setAllTrackers((prev) =>
      prev.map((t) =>
        t.id === activeTracker.id ? { ...t, checkedMap: nextMap, updatedAt: new Date().toISOString() } : t
      )
    );
    try {
      await classStudentTaskTrackerService.update(activeTracker.id, {
        checkedMap: nextMap,
        updatedAt: new Date().toISOString(),
      });
    } catch (err) {
      console.error('Failed to update student check:', err);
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
    setAllTrackers((prev) =>
      prev.map((t) =>
        t.id === activeTracker.id ? { ...t, checkedMap: nextMap, updatedAt: new Date().toISOString() } : t
      )
    );
    try {
      await classStudentTaskTrackerService.update(activeTracker.id, {
        checkedMap: nextMap,
        updatedAt: new Date().toISOString(),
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
      await classStudentTaskTrackerService.update(activeTracker.id, {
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
      await classStudentTaskTrackerService.update(activeTracker.id, {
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
    if (typeof document !== 'undefined' && 'fonts' in document) {
      try {
        await (document as any).fonts.ready;
      } catch {
        // ignore
      }
    }
    return domToCanvas(node, {
      scale: exportScale,
      backgroundColor: '#ffffff',
      filter: (el) => {
        if (el instanceof HTMLElement && el.classList.contains('no-screenshot')) {
          return false;
        }
        return true;
      },
    });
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
      link.download = `Task_${safeClass}_${safeTitle}_${getTodayYMD()}_x${exportScale}.png`;
      link.href = dataUrl;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setCaptureStatus('downloaded');
      setCaptureFeedback(`បានទាញយករូបភាព (x${exportScale})!`);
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
      // Fallback to direct download if browser doesn't support clipboard image copy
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
      setCaptureFeedback('បាន Copy រូប! អាច Paste ផ្ញើ Telegram ភ្លាម');
      window.setTimeout(() => {
        setCaptureStatus('idle');
        setCaptureFeedback('');
      }, 3000);
    } catch (err) {
      console.error('Copy screenshot failed, falling back to download:', err);
      await handleScreenshotDownload();
    }
  };

  if (!isOpen || !mounted) return null;

  const palette = THEME_PALETTES[activeTracker?.themeColor || 'indigo'] || THEME_PALETTES.indigo;
  const activeCols: TrackerColumns = activeTracker?.columns || 2;

  const modalNode = (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 10050,
        background: 'rgba(15, 23, 42, 0.78)',
        backdropFilter: 'blur(6px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: isMobileViewport ? '0.4rem' : '1rem',
      }}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: '1240px',
          height: isMobileViewport ? '95vh' : '92vh',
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
            padding: isMobileViewport ? '0.65rem 0.8rem' : '0.8rem 1.15rem',
            borderBottom: '1px solid var(--border-color)',
            background: 'var(--bg-secondary)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.6rem',
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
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
              <div style={{ fontSize: '0.98rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                តាមដានការងារសិស្សក្នុងថ្នាក់ (Student Task Checklist)
              </div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                បង្កើតការងារបានច្រើន • ចុចគ្រីសសិស្ស • រៀប 1/2/3 Column • ថតរូបផ្ញើសិស្ស
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
            {/* Class Selector */}
            <select
              aria-label="ជ្រើសរើសថ្នាក់រៀន"
              value={activeClass?.id || ''}
              onChange={(e) => {
                setSelectedClassId(e.target.value);
                setShowForm(false);
              }}
              style={{
                padding: '0.38rem 0.65rem',
                borderRadius: '8px',
                border: '1px solid var(--border-color)',
                background: 'var(--main-bg)',
                color: 'var(--text-primary)',
                fontSize: '0.82rem',
                fontWeight: 700,
                maxWidth: '220px',
              }}
            >
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  ថ្នាក់ {c.className} {c.classCode ? `(${c.classCode})` : ''}
                </option>
              ))}
            </select>

            {isMobileViewport && (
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
                📋 ការងារ ({classTrackers.length})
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

        {/* Body Layout: Left Trackers Sidebar + Right Interactive Board */}
        <div
          style={{
            flex: 1,
            minHeight: 0,
            display: 'flex',
            flexDirection: isMobileViewport ? 'column' : 'row',
            overflow: 'hidden',
          }}
        >
          {/* Left Panel: List of Created Trackers */}
          {(!isMobileViewport || showTrackerListOnMobile || classTrackers.length === 0 || showForm) && (
            <aside
              style={{
                width: isMobileViewport ? '100%' : '295px',
                maxHeight: isMobileViewport ? '42vh' : 'none',
                flexShrink: 0,
                borderRight: isMobileViewport ? 'none' : '1px solid var(--border-color)',
                borderBottom: isMobileViewport ? '1px solid var(--border-color)' : 'none',
                background: 'var(--bg-secondary)',
                padding: '0.75rem',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.6rem',
                overflowY: 'auto',
              }}
            >
              <button
                type="button"
                onClick={openCreateForm}
                style={{
                  width: '100%',
                  padding: '0.52rem 0.75rem',
                  borderRadius: '10px',
                  border: 'none',
                  background: 'linear-gradient(135deg, #4f46e5, #6366f1)',
                  color: '#ffffff',
                  fontSize: '0.84rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '0.35rem',
                }}
              >
                <AppIcon name="plus" size={16} />
                <span>បង្កើតការងារថ្មី</span>
              </button>

              {/* Inline Create/Edit Form */}
              {showForm && (
                <form
                  onSubmit={handleSaveForm}
                  style={{
                    padding: '0.68rem',
                    borderRadius: '10px',
                    border: '1px solid rgba(99, 102, 241, 0.45)',
                    background: 'var(--main-bg)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.45rem',
                  }}
                >
                  <div style={{ fontSize: '0.78rem', fontWeight: 800, color: '#4f46e5' }}>
                    {editingTrackerId ? 'កែប្រែការងារតាមដាន' : 'បង្កើតការងារតាមដានថ្មី'}
                  </div>
                  <input
                    type="text"
                    required
                    value={formTitle}
                    onChange={(e) => setFormTitle(e.target.value)}
                    placeholder="ចំណងជើង (ឧ. កិច្ចការផ្ទះ Unit 3, អានអត្ថបទ...)"
                    style={{
                      width: '100%',
                      padding: '0.42rem 0.55rem',
                      borderRadius: '7px',
                      border: '1px solid var(--border-color)',
                      background: 'var(--bg-secondary)',
                      color: 'var(--text-primary)',
                      fontSize: '0.8rem',
                      boxSizing: 'border-box',
                    }}
                  />
                  <input
                    type="text"
                    value={formSubtitle}
                    onChange={(e) => setFormSubtitle(e.target.value)}
                    placeholder="ពណ៌នាបន្ថែម / លក្ខខណ្ឌ (ស្រេចចិត្ត)..."
                    style={{
                      width: '100%',
                      padding: '0.38rem 0.55rem',
                      borderRadius: '7px',
                      border: '1px solid var(--border-color)',
                      background: 'var(--bg-secondary)',
                      color: 'var(--text-primary)',
                      fontSize: '0.76rem',
                      boxSizing: 'border-box',
                    }}
                  />
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.35rem' }}>
                    <div>
                      <div style={{ fontSize: '0.68rem', color: 'var(--text-secondary)', marginBottom: '2px' }}>
                        ថ្ងៃកំណត់ / កាលបរិច្ឆេទ
                      </div>
                      <input
                        type="date"
                        value={formDueDate}
                        onChange={(e) => setFormDueDate(e.target.value)}
                        style={{
                          width: '100%',
                          padding: '0.32rem 0.4rem',
                          borderRadius: '7px',
                          border: '1px solid var(--border-color)',
                          background: 'var(--bg-secondary)',
                          color: 'var(--text-primary)',
                          fontSize: '0.75rem',
                          boxSizing: 'border-box',
                        }}
                      />
                    </div>
                    <div>
                      <div style={{ fontSize: '0.68rem', color: 'var(--text-secondary)', marginBottom: '2px' }}>
                        ចំនួនជួរឈរ (Columns)
                      </div>
                      <select
                        value={String(formColumns)}
                        onChange={(e) => setFormColumns(Number(e.target.value) as TrackerColumns)}
                        style={{
                          width: '100%',
                          padding: '0.34rem 0.4rem',
                          borderRadius: '7px',
                          border: '1px solid var(--border-color)',
                          background: 'var(--bg-secondary)',
                          color: 'var(--text-primary)',
                          fontSize: '0.76rem',
                        }}
                      >
                        <option value="1">1 ជួរ (1 Col)</option>
                        <option value="2">2 ជួរ (2 Cols)</option>
                        <option value="3">3 ជួរ (3 Cols)</option>
                      </select>
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', flexWrap: 'wrap' }}>
                    <span style={{ fontSize: '0.7rem', color: 'var(--text-secondary)' }}>ពណ៌ក្បាល៖</span>
                    {(Object.keys(THEME_PALETTES) as TrackerThemeKey[]).map((tk) => (
                      <button
                        key={tk}
                        type="button"
                        onClick={() => setFormTheme(tk)}
                        title={THEME_PALETTES[tk].label}
                        style={{
                          width: '20px',
                          height: '20px',
                          borderRadius: '50%',
                          background: THEME_PALETTES[tk].accent,
                          border: formTheme === tk ? '2.5px solid var(--text-primary)' : '1px solid transparent',
                          cursor: 'pointer',
                          padding: 0,
                        }}
                      />
                    ))}
                  </div>
                  <div style={{ display: 'flex', gap: '0.35rem', marginTop: '0.15rem' }}>
                    <button
                      type="submit"
                      disabled={isSavingForm || !formTitle.trim()}
                      style={{
                        flex: 1,
                        padding: '0.4rem 0.6rem',
                        borderRadius: '7px',
                        border: 'none',
                        background: '#059669',
                        color: '#ffffff',
                        fontSize: '0.78rem',
                        fontWeight: 700,
                        cursor: isSavingForm ? 'wait' : 'pointer',
                      }}
                    >
                      {isSavingForm ? 'កំពុងរក្សាទុក...' : 'រក្សាទុក'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowForm(false);
                        setEditingTrackerId(null);
                      }}
                      style={{
                        padding: '0.4rem 0.6rem',
                        borderRadius: '7px',
                        border: '1px solid var(--border-color)',
                        background: 'transparent',
                        color: 'var(--text-secondary)',
                        fontSize: '0.76rem',
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      បោះបង់
                    </button>
                  </div>
                </form>
              )}

              {/* Saved Trackers List */}
              <div style={{ fontSize: '0.74rem', fontWeight: 800, color: 'var(--text-secondary)' }}>
                ការងារដែលបានបង្កើត ({classTrackers.length})
              </div>

              {isLoading ? (
                <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', padding: '0.6rem' }}>
                  កំពុងផ្ទុកបញ្ជីការងារ...
                </div>
              ) : classTrackers.length === 0 ? (
                <div
                  style={{
                    padding: '1rem 0.75rem',
                    borderRadius: '10px',
                    border: '1px dashed var(--border-color)',
                    textAlign: 'center',
                    fontSize: '0.78rem',
                    color: 'var(--text-secondary)',
                    lineHeight: 1.5,
                  }}
                >
                  មិនទាន់មានការងារតាមដានសម្រាប់ថ្នាក់នេះទេ។ ចុច <strong>«+ បង្កើតការងារថ្មី»</strong> ដើម្បីចាប់ផ្តើម!
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.42rem' }}>
                  {classTrackers.map((tr) => {
                    const isSelected = activeTracker?.id === tr.id;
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
                          setActiveTrackerId(tr.id);
                          setShowTrackerListOnMobile(false);
                        }}
                        style={{
                          padding: '0.58rem 0.65rem',
                          borderRadius: '10px',
                          border: isSelected
                            ? `1.5px solid ${trPal.accent}`
                            : '1px solid var(--border-color)',
                          background: isSelected ? 'var(--main-bg)' : 'transparent',
                          cursor: 'pointer',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '0.32rem',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '0.35rem' }}>
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div
                              style={{
                                fontSize: '0.83rem',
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
                            <div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)' }}>
                              {tr.dueDate ? formatDateToDMY(tr.dueDate) : 'គ្មានកាលបរិច្ឆេទ'} · {tr.columns} ជួរ
                            </div>
                          </div>
                          <span
                            style={{
                              fontSize: '0.7rem',
                              fontWeight: 800,
                              padding: '0.12rem 0.42rem',
                              borderRadius: '999px',
                              background: trPal.softBg,
                              color: trPal.accent,
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {trDone}/{classStudents.length}
                          </span>
                        </div>

                        {/* Mini Progress Bar */}
                        <div
                          style={{
                            width: '100%',
                            height: '5px',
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
                              transition: 'width 0.2s',
                            }}
                          />
                        </div>

                        {/* Quick Actions */}
                        <div
                          onClick={(e) => e.stopPropagation()}
                          style={{ display: 'flex', gap: '0.3rem', justifyContent: 'flex-end', marginTop: '0.1rem' }}
                        >
                          <button
                            type="button"
                            onClick={() => openEditForm(tr)}
                            style={{
                              padding: '0.16rem 0.4rem',
                              borderRadius: '5px',
                              border: '1px solid var(--border-color)',
                              background: 'var(--main-bg)',
                              color: 'var(--text-secondary)',
                              fontSize: '0.67rem',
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
                              padding: '0.16rem 0.4rem',
                              borderRadius: '5px',
                              border: '1px solid var(--border-color)',
                              background: 'var(--main-bg)',
                              color: 'var(--text-secondary)',
                              fontSize: '0.67rem',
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
                              padding: '0.16rem 0.4rem',
                              borderRadius: '5px',
                              border: '1px solid rgba(239, 68, 68, 0.35)',
                              background: 'rgba(239, 68, 68, 0.1)',
                              color: '#ef4444',
                              fontSize: '0.67rem',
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

          {/* Right Panel: Toolbar + Screenshotable Student Checklist Poster */}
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
            {!activeTracker ? (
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
                    background: 'rgba(99, 102, 241, 0.12)',
                    color: '#4f46e5',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <AppIcon name="clipboard-check" size={28} />
                </div>
                <div style={{ fontSize: '1.05rem', fontWeight: 800 }}>
                  បង្កើតការងារដំបូងសម្រាប់ថ្នាក់ {activeClass?.className || ''}
                </div>
                <div style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', maxWidth: '420px' }}>
                  លោកអ្នកអាចបង្កើតបញ្ជីតាមដានការងារសិស្សបានច្រើន រៀបឈ្មោះសិស្សជា 1, 2 ឬ 3 ជួរឈរ និងថតរូប Screenshot ផ្ញើចូល Group សិស្សភ្លាមៗ។
                </div>
                <button
                  type="button"
                  onClick={openCreateForm}
                  style={{
                    padding: '0.58rem 1.2rem',
                    borderRadius: '10px',
                    border: 'none',
                    background: '#4f46e5',
                    color: '#ffffff',
                    fontSize: '0.88rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  + បង្កើតការងារថ្មីឥឡូវនេះ
                </button>
              </div>
            ) : (
              <>
                {/* Control Toolbar */}
                <div
                  style={{
                    padding: '0.6rem 0.9rem',
                    borderBottom: '1px solid var(--border-color)',
                    background: 'var(--bg-secondary)',
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '0.5rem',
                  }}
                >
                  {/* Column Count + Theme + Display Toggles */}
                  <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.45rem' }}>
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
                            padding: '0.32rem 0.6rem',
                            border: 'none',
                            borderRight: col < 3 ? '1px solid var(--border-color)' : 'none',
                            background: activeCols === col ? palette.accent : 'transparent',
                            color: activeCols === col ? '#ffffff' : 'var(--text-primary)',
                            fontSize: '0.76rem',
                            fontWeight: 700,
                            cursor: 'pointer',
                          }}
                        >
                          {col} ជួរ
                        </button>
                      ))}
                    </div>

                    {/* Theme color quick dots */}
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.24rem' }}>
                      {(Object.keys(THEME_PALETTES) as TrackerThemeKey[]).map((tk) => (
                        <button
                          key={tk}
                          type="button"
                          onClick={() => handleChangeTheme(tk)}
                          title={`ពណ៌ ${THEME_PALETTES[tk].label}`}
                          style={{
                            width: '18px',
                            height: '18px',
                            borderRadius: '50%',
                            background: THEME_PALETTES[tk].accent,
                            border:
                              activeTracker.themeColor === tk
                                ? '2.5px solid var(--text-primary)'
                                : '1px solid transparent',
                            cursor: 'pointer',
                            padding: 0,
                          }}
                        />
                      ))}
                    </div>

                    {/* Display toggles */}
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem', fontSize: '0.74rem', cursor: 'pointer', color: 'var(--text-secondary)' }}>
                      <input type="checkbox" checked={showStudentId} onChange={(e) => setShowStudentId(e.target.checked)} />
                      <span>ID</span>
                    </label>
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem', fontSize: '0.74rem', cursor: 'pointer', color: 'var(--text-secondary)' }}>
                      <input type="checkbox" checked={showGender} onChange={(e) => setShowGender(e.target.checked)} />
                      <span>ភេទ</span>
                    </label>
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem', fontSize: '0.74rem', cursor: 'pointer', color: 'var(--text-secondary)' }}>
                      <input type="checkbox" checked={compactRows} onChange={(e) => setCompactRows(e.target.checked)} />
                      <span>បង្រួម</span>
                    </label>
                  </div>

                  {/* Screenshot Buttons + Quality */}
                  <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.38rem' }}>
                    <select
                      aria-label="គុណភាពរូបភាព Screenshot"
                      value={String(exportScale)}
                      onChange={(e) => setExportScale(Number(e.target.value) as 2 | 3 | 4 | 5)}
                      style={{
                        padding: '0.32rem 0.45rem',
                        borderRadius: '8px',
                        border: '1px solid var(--border-color)',
                        background: 'var(--main-bg)',
                        color: 'var(--text-primary)',
                        fontSize: '0.75rem',
                        fontWeight: 700,
                      }}
                    >
                      <option value="2">គុណភាព x2</option>
                      <option value="3">គុណភាព x3</option>
                      <option value="4">គុណភាព x4</option>
                      <option value="5">គុណភាព x5</option>
                    </select>

                    <button
                      type="button"
                      disabled={captureStatus === 'capturing'}
                      onClick={handleScreenshotCopy}
                      style={{
                        padding: '0.36rem 0.68rem',
                        borderRadius: '8px',
                        border: '1px solid rgba(14, 165, 233, 0.45)',
                        background: 'rgba(14, 165, 233, 0.14)',
                        color: '#0284c7',
                        fontSize: '0.77rem',
                        fontWeight: 700,
                        cursor: captureStatus === 'capturing' ? 'wait' : 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.3rem',
                      }}
                      title="Copy រូបភាពដើម្បី Paste ផ្ញើក្នុង Telegram ភ្លាម"
                    >
                      <AppIcon name="copy" size={14} />
                      <span>Copy រូប</span>
                    </button>

                    <button
                      type="button"
                      disabled={captureStatus === 'capturing'}
                      onClick={handleScreenshotDownload}
                      style={{
                        padding: '0.38rem 0.82rem',
                        borderRadius: '8px',
                        border: 'none',
                        background:
                          captureStatus === 'downloaded' || captureStatus === 'copied'
                            ? '#059669'
                            : '#4f46e5',
                        color: '#ffffff',
                        fontSize: '0.78rem',
                        fontWeight: 700,
                        cursor: captureStatus === 'capturing' ? 'wait' : 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.35rem',
                      }}
                    >
                      <AppIcon name="camera" size={14} />
                      <span>
                        {captureFeedback || 'Screenshot ផ្ញើសិស្ស'}
                      </span>
                    </button>
                  </div>
                </div>

                {/* Second Slim Bar: Filter, Search & Bulk Check */}
                <div
                  style={{
                    padding: '0.45rem 0.9rem',
                    borderBottom: '1px solid var(--border-color)',
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '0.45rem',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
                    <input
                      type="text"
                      value={studentSearch}
                      onChange={(e) => setStudentSearch(e.target.value)}
                      placeholder="ស្វែងរកឈ្មោះសិស្ស..."
                      style={{
                        padding: '0.28rem 0.55rem',
                        borderRadius: '7px',
                        border: '1px solid var(--border-color)',
                        background: 'var(--bg-secondary)',
                        color: 'var(--text-primary)',
                        fontSize: '0.76rem',
                        width: '175px',
                      }}
                    />
                    {(
                      [
                        ['all', `ទាំងអស់ (${stats.total})`],
                        ['done', `✅ រួចរាល់ (${stats.done})`],
                        ['pending', `⏳ មិនទាន់ (${stats.pending})`],
                      ] as const
                    ).map(([fKey, fLabel]) => (
                      <button
                        key={fKey}
                        type="button"
                        onClick={() => setStatusFilter(fKey)}
                        style={{
                          padding: '0.24rem 0.5rem',
                          borderRadius: '6px',
                          border:
                            statusFilter === fKey
                              ? `1px solid ${palette.accent}`
                              : '1px solid var(--border-color)',
                          background: statusFilter === fKey ? palette.softBg : 'transparent',
                          color: statusFilter === fKey ? palette.accent : 'var(--text-secondary)',
                          fontSize: '0.72rem',
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        {fLabel}
                      </button>
                    ))}
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                    <button
                      type="button"
                      onClick={() => handleBulkToggleAll(true)}
                      style={{
                        padding: '0.24rem 0.52rem',
                        borderRadius: '6px',
                        border: '1px solid rgba(16, 185, 129, 0.35)',
                        background: 'rgba(16, 185, 129, 0.1)',
                        color: '#059669',
                        fontSize: '0.72rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      គ្រីសទាំងអស់
                    </button>
                    <button
                      type="button"
                      onClick={() => handleBulkToggleAll(false)}
                      style={{
                        padding: '0.24rem 0.52rem',
                        borderRadius: '6px',
                        border: '1px solid var(--border-color)',
                        background: 'transparent',
                        color: 'var(--text-secondary)',
                        fontSize: '0.72rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      ដោះគ្រីសទាំងអស់
                    </button>
                  </div>
                </div>

                {/* Scrollable Poster Stage */}
                <div
                  style={{
                    flex: 1,
                    overflowY: 'auto',
                    padding: isMobileViewport ? '0.65rem' : '1.1rem',
                    display: 'flex',
                    justifyContent: 'center',
                    alignItems: 'flex-start',
                    background: 'rgba(148, 163, 184, 0.12)',
                  }}
                >
                  {/* THE SCREENSHOTABLE POSTER CARD (Always crisp light-theme for Telegram sharing!) */}
                  <div
                    ref={captureCardRef}
                    style={{
                      width: '100%',
                      maxWidth: activeCols === 3 ? '920px' : activeCols === 2 ? '780px' : '540px',
                      background: '#ffffff',
                      color: '#0f172a',
                      borderRadius: '16px',
                      border: `1.5px solid ${palette.border}`,
                      boxShadow: '0 12px 32px rgba(15, 23, 42, 0.12)',
                      overflow: 'hidden',
                    }}
                  >
                    {/* Poster Header Banner */}
                    <div
                      style={{
                        background: palette.headerBg,
                        color: '#ffffff',
                        padding: compactRows ? '0.85rem 1.1rem' : '1.1rem 1.3rem',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '0.5rem',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '0.75rem', flexWrap: 'wrap' }}>
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div style={{ fontSize: '0.74rem', fontWeight: 700, opacity: 0.9, letterSpacing: '0.02em' }}>
                            BSIS • ថ្នាក់ {activeClass?.className}
                            {activeClass?.classCode ? ` (${activeClass.classCode})` : ''}
                            {activeClass?.teacherName ? ` • គ្រូ៖ ${activeClass.teacherName}` : ''}
                            {activeClass?.shift ? ` • ${activeClass.shift}` : ''}
                          </div>
                          <div style={{ fontSize: compactRows ? '1.15rem' : '1.35rem', fontWeight: 800, marginTop: '0.18rem', lineHeight: 1.3 }}>
                            {activeTracker.title}
                          </div>
                          {activeTracker.subtitle && (
                            <div style={{ fontSize: '0.84rem', opacity: 0.92, marginTop: '0.18rem' }}>
                              {activeTracker.subtitle}
                            </div>
                          )}
                        </div>

                        {activeTracker.dueDate && (
                          <div
                            style={{
                              padding: '0.28rem 0.65rem',
                              borderRadius: '999px',
                              background: 'rgba(255, 255, 255, 0.2)',
                              fontSize: '0.76rem',
                              fontWeight: 700,
                              whiteSpace: 'nowrap',
                            }}
                          >
                            📅 {formatDateToDMY(activeTracker.dueDate)}
                          </div>
                        )}
                      </div>

                      {/* Stats Bar */}
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.6rem', flexWrap: 'wrap', marginTop: '0.15rem' }}>
                        <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap', fontSize: '0.76rem', fontWeight: 700 }}>
                          <span style={{ padding: '0.2rem 0.55rem', borderRadius: '999px', background: 'rgba(255,255,255,0.2)' }}>
                            👥 សរុប {stats.total} នាក់
                          </span>
                          <span style={{ padding: '0.2rem 0.55rem', borderRadius: '999px', background: 'rgba(16, 185, 129, 0.35)' }}>
                            ✅ រួចរាល់ {stats.done} នាក់
                          </span>
                          <span style={{ padding: '0.2rem 0.55rem', borderRadius: '999px', background: 'rgba(251, 191, 36, 0.32)' }}>
                            ⏳ មិនទាន់ {stats.pending} នាក់
                          </span>
                        </div>
                        <div style={{ fontSize: '0.88rem', fontWeight: 800 }}>
                          {stats.pct}%
                        </div>
                      </div>

                      <div style={{ width: '100%', height: '7px', borderRadius: '999px', background: 'rgba(255,255,255,0.25)', overflow: 'hidden' }}>
                        <div
                          style={{
                            width: `${stats.pct}%`,
                            height: '100%',
                            background: '#ffffff',
                            borderRadius: '999px',
                            transition: 'width 0.2s ease',
                          }}
                        />
                      </div>
                    </div>

                    {/* Student Checklist Grid (1, 2, or 3 Columns!) */}
                    <div style={{ padding: compactRows ? '0.7rem 0.85rem' : '0.95rem 1.1rem' }}>
                      {visibleStudents.length === 0 ? (
                        <div style={{ padding: '1.5rem', textAlign: 'center', color: '#64748b', fontSize: '0.86rem' }}>
                          គ្មានឈ្មោះសិស្សត្រូវនឹងតម្រងនេះទេ។
                        </div>
                      ) : (
                        <div
                          style={{
                            display: 'grid',
                            gridTemplateColumns: `repeat(${activeCols}, minmax(0, 1fr))`,
                            gap: compactRows ? '0.35rem 0.45rem' : '0.48rem 0.6rem',
                          }}
                        >
                          {visibleStudents.map(({ student, originalIndex }) => {
                            const isDone = Boolean(activeTracker.checkedMap?.[student.id]);
                            const fullName = String(student.fullName || student.name || 'គ្មានឈ្មោះ');
                            const genderLabel = String(student.gender || '').trim();
                            return (
                              <button
                                key={student.id}
                                type="button"
                                onClick={() => handleToggleStudentCheck(student.id)}
                                style={{
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: compactRows ? '0.4rem' : '0.52rem',
                                  padding: compactRows ? '0.34rem 0.5rem' : '0.48rem 0.62rem',
                                  borderRadius: '10px',
                                  border: isDone ? '1.5px solid #34d399' : '1px solid #e2e8f0',
                                  background: isDone ? '#ecfdf5' : '#f8fafc',
                                  color: '#0f172a',
                                  textAlign: 'left',
                                  cursor: 'pointer',
                                  transition: 'background 0.12s, border-color 0.12s',
                                  width: '100%',
                                  boxSizing: 'border-box',
                                }}
                              >
                                {/* Sequence Number */}
                                <span
                                  style={{
                                    minWidth: '20px',
                                    fontSize: compactRows ? '0.72rem' : '0.76rem',
                                    fontWeight: 800,
                                    color: isDone ? '#059669' : '#64748b',
                                    textAlign: 'right',
                                    flexShrink: 0,
                                  }}
                                >
                                  {originalIndex}.
                                </span>

                                {/* Check Box Icon */}
                                <span
                                  style={{
                                    width: compactRows ? '19px' : '22px',
                                    height: compactRows ? '19px' : '22px',
                                    borderRadius: '6px',
                                    border: isDone ? 'none' : '2px solid #cbd5e1',
                                    background: isDone ? '#10b981' : '#ffffff',
                                    color: '#ffffff',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    flexShrink: 0,
                                    fontSize: '0.76rem',
                                    fontWeight: 900,
                                  }}
                                >
                                  {isDone ? '✓' : ''}
                                </span>

                                {/* Student Name & Optional Meta */}
                                <div style={{ flex: 1, minWidth: 0 }}>
                                  <div
                                    style={{
                                      fontSize: compactRows
                                        ? activeCols === 3
                                          ? '0.78rem'
                                          : '0.84rem'
                                        : activeCols === 3
                                          ? '0.82rem'
                                          : '0.9rem',
                                      fontWeight: isDone ? 800 : 600,
                                      color: isDone ? '#065f46' : '#0f172a',
                                      overflow: 'hidden',
                                      textOverflow: 'ellipsis',
                                      whiteSpace: 'nowrap',
                                    }}
                                    title={fullName}
                                  >
                                    {fullName}
                                  </div>
                                  {(showStudentId || showGender) && (
                                    <div style={{ fontSize: '0.68rem', color: '#64748b', display: 'flex', gap: '0.35rem' }}>
                                      {showStudentId && student.studentId && <span>ID: {student.studentId}</span>}
                                      {showGender && genderLabel && <span>{genderLabel}</span>}
                                    </div>
                                  )}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {/* Poster Footer */}
                    <div
                      style={{
                        padding: '0.5rem 1.1rem',
                        borderTop: '1px solid #f1f5f9',
                        background: '#f8fafc',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        fontSize: '0.72rem',
                        color: '#64748b',
                        flexWrap: 'wrap',
                        gap: '0.4rem',
                      }}
                    >
                      <span>✅ រួចរាល់ ({stats.done}) · ⬜ មិនទាន់ធ្វើ ({stats.pending})</span>
                      <span>ថ្ងៃទី {formatDateToDMY(getTodayYMD())} • BSIS-ប្រេនស្តម</span>
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );

  return createPortal(modalNode, document.body);
}

"use client";

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import confetti from 'canvas-confetti';
import { attendanceService, classPickerPresetService } from '@/services/db';
import { useConfirm } from '@/components/ConfirmDialog';
import CustomSelectDropdown from '@/components/CustomSelectDropdown';
import { AppIcon } from '@/components/AppIcons';
import SpinningWheel from '@/components/SpinningWheel';
import RaceVisualizer from '@/components/RaceVisualizer';
import GroupGenerator from '@/components/GroupGenerator';
import { useBackClose } from '@/utils/useBackClose';
import NameShufflerVisualizer from './NameShufflerVisualizer';
import {
  buildPickerEntriesForClass,
  computePickerLandscapeMetrics,
  filterPickerEntries,
  isAbsentTodayStatus,
  normalizeClassPickerPresetsDoc,
  upsertSavedPickerSlot,
  upsertSavedTeamSplit,
  type ClassPickerPresetsDoc,
  type PickerClassRecord,
  type PickerStudentEntry,
  type PickerStudentRecord,
  type SavedPickerSlot,
  type SavedTeamSplitPreset,
} from './classStudentPickerModel';

export interface ClassStudentPickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  classes: PickerClassRecord[];
  allStudents: PickerStudentRecord[];
  initialClassId?: string | null;
}

const HISTORY_STORAGE_PREFIX = 'bsis_class_picker_history_v1::';
const PRESETS_STORAGE_PREFIX = 'bsis_class_picker_presets_v2::';

interface StoredClassPickerState {
  historyIds: string[];
  excludedIds: string[];
  manualEntries?: PickerStudentEntry[];
}

function readStoredClassState(classId: string): StoredClassPickerState {
  if (typeof window === 'undefined' || !classId) return { historyIds: [], excludedIds: [], manualEntries: [] };
  try {
    const raw = window.localStorage.getItem(`${HISTORY_STORAGE_PREFIX}${classId}`);
    if (!raw) return { historyIds: [], excludedIds: [], manualEntries: [] };
    const parsed = JSON.parse(raw);
    return {
      historyIds: Array.isArray(parsed?.historyIds) ? parsed.historyIds.map(String) : [],
      excludedIds: Array.isArray(parsed?.excludedIds) ? parsed.excludedIds.map(String) : [],
      manualEntries: Array.isArray(parsed?.manualEntries) ? parsed.manualEntries : [],
    };
  } catch {
    return { historyIds: [], excludedIds: [], manualEntries: [] };
  }
}

function writeStoredClassState(classId: string, state: StoredClassPickerState): void {
  if (typeof window === 'undefined' || !classId) return;
  try {
    window.localStorage.setItem(`${HISTORY_STORAGE_PREFIX}${classId}`, JSON.stringify(state));
  } catch {
    // ignore storage quota errors
  }
}

function readStoredClassPresets(classId: string): ClassPickerPresetsDoc {
  if (typeof window === 'undefined' || !classId) {
    return { classId, slots: [], teamSplits: [], updatedAt: '' };
  }
  try {
    const raw = window.localStorage.getItem(`${PRESETS_STORAGE_PREFIX}${classId}`);
    if (!raw) return { classId, slots: [], teamSplits: [], updatedAt: '' };
    return normalizeClassPickerPresetsDoc(JSON.parse(raw), classId);
  } catch {
    return { classId, slots: [], teamSplits: [], updatedAt: '' };
  }
}

function writeStoredClassPresets(classId: string, doc: ClassPickerPresetsDoc): void {
  if (typeof window === 'undefined' || !classId) return;
  try {
    window.localStorage.setItem(`${PRESETS_STORAGE_PREFIX}${classId}`, JSON.stringify(doc));
  } catch {
    // ignore storage quota errors
  }
}

export default function ClassStudentPickerModal({
  isOpen,
  onClose,
  classes,
  allStudents,
  initialClassId,
}: ClassStudentPickerModalProps) {
  const confirmDialog = useConfirm();
  const [userClassId, setUserClassId] = useState<string | null>(null);
  const selectedClassId = useMemo(() => {
    if (userClassId && classes.some((c) => c.id === userClassId)) return userClassId;
    if (initialClassId && classes.some((c) => c.id === initialClassId)) return initialClassId;
    return classes[0]?.id ? String(classes[0].id) : '';
  }, [userClassId, initialClassId, classes]);
  const [activeTab, setActiveTab] = useState<'picker' | 'groups'>('picker');
  const [pickerMode, setPickerMode] = useState<'wheel' | 'shuffle' | 'race'>('wheel');

  // Feature Checkboxes
  const [includeAbsent, setIncludeAbsent] = useState<boolean>(false);
  const [hidePhotos, setHidePhotos] = useState<boolean>(false);
  const [removeWinner, setRemoveWinner] = useState<boolean>(false);

  // Per-class Attendance & Custom Entries State
  const [todayAttendanceRecords, setTodayAttendanceRecords] = useState<
    Record<string, Record<number | string, string>>
  >({});
  const [isLoadingAttendance, setIsLoadingAttendance] = useState<boolean>(false);
  const [manualEntries, setManualEntries] = useState<PickerStudentEntry[]>([]);
  const [newManualName, setNewManualName] = useState<string>('');

  // Track called / excluded students per class
  const [historyIds, setHistoryIds] = useState<string[]>([]);
  const [excludedIds, setExcludedIds] = useState<string[]>([]);
  const [winnerEntry, setWinnerEntry] = useState<PickerStudentEntry | null>(null);

  // Saved multi-slots (Picker Sessions/Lists + Team Splits) per class (Local + RTDB Cloud)
  const [savedSlots, setSavedSlots] = useState<SavedPickerSlot[]>([]);
  const [activeSlotId, setActiveSlotId] = useState<string | null>(null);
  const [slotNameDraft, setSlotNameDraft] = useState<string>('');
  const [isSavingSlot, setIsSavingSlot] = useState<boolean>(false);
  const [savedTeamSplits, setSavedTeamSplits] = useState<SavedTeamSplitPreset[]>([]);
  const [activeSplitId, setActiveSplitId] = useState<string | null>(null);

  // Responsive & mobile landscape fullscreen state
  const [viewportSize, setViewportSize] = useState<{ width: number; height: number }>(() => {
    if (typeof window === 'undefined') return { width: 1280, height: 800 };
    const vv = window.visualViewport;
    return {
      width: Math.round(vv?.width || window.innerWidth),
      height: Math.round(vv?.height || window.innerHeight),
    };
  });
  const [landscapeFullscreen, setLandscapeFullscreen] = useState<boolean>(false);
  const [, setIsNativeFullscreen] = useState<boolean>(false);
  const [showRosterDrawer, setShowRosterDrawer] = useState<boolean>(false);
  const fullscreenShellRef = useRef<HTMLDivElement>(null);
  const workspaceRef = useRef<HTMLDivElement>(null);
  const confettiCanvasRef = useRef<HTMLCanvasElement>(null);
  const confettiInstanceRef = useRef<ReturnType<typeof confetti.create> | null>(null);
  const wasNativeFullscreenRef = useRef<boolean>(false);
  const attendanceReqIdRef = useRef<number>(0);

  const {
    isMobile,
    useCssRotation,
    isLandscapeLayout,
    wheelSizePx,
    compactStageHeightPx,
  } = useMemo(
    () =>
      computePickerLandscapeMetrics({
        viewport: viewportSize,
        landscapeFullscreen,
      }),
    [viewportSize, landscapeFullscreen]
  );
  const isCompactMobileLandscape = isLandscapeLayout && isMobile;

  const unlockScreenOrientationSafe = () => {
    try {
      const orientation = screen.orientation as ScreenOrientation & { unlock?: () => void };
      if (orientation && typeof orientation.unlock === 'function') {
        orientation.unlock();
      }
    } catch {
      // ignore unsupported platforms (iOS Safari)
    }
  };

  const exitLandscapeFullscreen = async () => {
    setLandscapeFullscreen(false);
    unlockScreenOrientationSafe();
    const doc = document as Document & {
      webkitFullscreenElement?: Element | null;
      webkitExitFullscreen?: () => Promise<void> | void;
    };
    try {
      if (document.fullscreenElement && typeof document.exitFullscreen === 'function') {
        await document.exitFullscreen();
      } else if (doc.webkitFullscreenElement && typeof doc.webkitExitFullscreen === 'function') {
        await doc.webkitExitFullscreen();
      }
    } catch {
      // ignore
    }
  };

  const enterLandscapeFullscreen = async () => {
    setLandscapeFullscreen(true);
    const el = fullscreenShellRef.current as
      | (HTMLDivElement & { webkitRequestFullscreen?: () => Promise<void> | void })
      | null;
    if (el) {
      try {
        if (typeof el.requestFullscreen === 'function') {
          await el.requestFullscreen();
        } else if (typeof el.webkitRequestFullscreen === 'function') {
          await el.webkitRequestFullscreen();
        }
      } catch {
        // Expected on iPhone Safari where DOM requestFullscreen is unsupported; CSS rotation handles it cleanly
      }
    }
    try {
      const orientation = screen.orientation as ScreenOrientation & {
        lock?: (orientation: 'landscape' | 'landscape-primary') => Promise<void>;
      };
      if (orientation && typeof orientation.lock === 'function') {
        await orientation.lock('landscape');
      }
    } catch {
      // Expected on iPhone Safari / portrait-locked browsers; CSS rotation handles it cleanly
    }
  };

  const toggleLandscapeFullscreen = () => {
    if (landscapeFullscreen) {
      void exitLandscapeFullscreen();
    } else {
      void enterLandscapeFullscreen();
    }
  };

  useBackClose(Boolean(winnerEntry), () => setWinnerEntry(null), 'class-picker:winner');
  useBackClose(landscapeFullscreen, () => {
    void exitLandscapeFullscreen();
  }, 'class-picker:landscape');

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const syncViewport = () => {
      const vv = window.visualViewport;
      const nextW = Math.round(vv?.width || window.innerWidth);
      const nextH = Math.round(vv?.height || window.innerHeight);
      setViewportSize((prev) => (prev.width === nextW && prev.height === nextH ? prev : { width: nextW, height: nextH }));
    };
    const t = setTimeout(syncViewport, 0);
    window.addEventListener('resize', syncViewport);
    window.addEventListener('orientationchange', syncViewport);
    window.visualViewport?.addEventListener('resize', syncViewport);
    return () => {
      clearTimeout(t);
      window.removeEventListener('resize', syncViewport);
      window.removeEventListener('orientationchange', syncViewport);
      window.visualViewport?.removeEventListener('resize', syncViewport);
    };
  }, []);

  // Sync native OS fullscreen changes (e.g. Android Back button / gesture exit)
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onFullscreenChange = () => {
      const doc = document as Document & { webkitFullscreenElement?: Element | null };
      const fsEl = document.fullscreenElement || doc.webkitFullscreenElement || null;
      const active = Boolean(fsEl);
      setIsNativeFullscreen(active);
      if (active) {
        wasNativeFullscreenRef.current = true;
      } else if (wasNativeFullscreenRef.current) {
        wasNativeFullscreenRef.current = false;
        setLandscapeFullscreen(false);
        unlockScreenOrientationSafe();
      }
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    document.addEventListener('webkitfullscreenchange', onFullscreenChange);
    return () => {
      document.removeEventListener('fullscreenchange', onFullscreenChange);
      document.removeEventListener('webkitfullscreenchange', onFullscreenChange);
    };
  }, []);

  // Lock background page scroll cleanly while mobile landscape fullscreen is active
  useEffect(() => {
    if (!isOpen || !landscapeFullscreen || typeof document === 'undefined') return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen, landscapeFullscreen]);

  // Reset UI transients cleanly when modal opens or closes
  useEffect(() => {
    if (!isOpen) {
      const tClose = setTimeout(() => {
        setLandscapeFullscreen(false);
        unlockScreenOrientationSafe();
      }, 0);
      return () => clearTimeout(tClose);
    }
    const t = setTimeout(() => {
      setUserClassId(null);
      setShowRosterDrawer(false);
      setWinnerEntry(null);
      confettiInstanceRef.current = null;
    }, 0);
    return () => clearTimeout(t);
  }, [isOpen, initialClassId]);

  // Load persisted per-class history/exclusions + saved slots/splits (local + RTDB) + today's attendance
  useEffect(() => {
    if (!isOpen || !selectedClassId) return;

    let cancelled = false;
    const stored = readStoredClassState(selectedClassId);
    const storedPresets = readStoredClassPresets(selectedClassId);
    const now = new Date();
    const docId = `${selectedClassId}_${now.getFullYear()}_${now.getMonth() + 1}`;
    const reqId = ++attendanceReqIdRef.current;

    queueMicrotask(() => {
      if (cancelled) return;
      setHistoryIds(stored.historyIds);
      setExcludedIds(stored.excludedIds);
      setManualEntries(stored.manualEntries || []);
      setSavedSlots(storedPresets.slots);
      setSavedTeamSplits(storedPresets.teamSplits);
      setActiveSlotId(storedPresets.activeSlotId || null);
      setActiveSplitId(null);
      setIsLoadingAttendance(true);
    });

    attendanceService
      .getById(docId)
      .then((doc) => {
        if (cancelled || attendanceReqIdRef.current !== reqId) return;
        setTodayAttendanceRecords(doc?.records && typeof doc.records === 'object' ? doc.records : {});
      })
      .catch(() => {
        if (cancelled || attendanceReqIdRef.current !== reqId) return;
        setTodayAttendanceRecords({});
      })
      .finally(() => {
        if (!cancelled && attendanceReqIdRef.current === reqId) {
          setIsLoadingAttendance(false);
        }
      });

    classPickerPresetService
      .getById(selectedClassId)
      .then((cloudRaw) => {
        if (cancelled || attendanceReqIdRef.current !== reqId || !cloudRaw) return;
        const normalized = normalizeClassPickerPresetsDoc(cloudRaw, selectedClassId);
        setSavedSlots(normalized.slots);
        setSavedTeamSplits(normalized.teamSplits);
        writeStoredClassPresets(selectedClassId, normalized);
      })
      .catch(() => {
        // local cache remains available offline
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, selectedClassId]);

  const activeClass = useMemo(
    () => classes.find((c) => c.id === selectedClassId) || null,
    [classes, selectedClassId]
  );

  const classEntries = useMemo(() => {
    const base = buildPickerEntriesForClass(activeClass, allStudents, todayAttendanceRecords);
    return [...base, ...manualEntries];
  }, [activeClass, allStudents, todayAttendanceRecords, manualEntries]);

  const absentEntriesCount = useMemo(
    () => classEntries.filter((e) => isAbsentTodayStatus(e.todayAttendance)).length,
    [classEntries]
  );

  const excludedSet = useMemo(() => {
    const set = new Set<string>(excludedIds);
    if (removeWinner) {
      historyIds.forEach((id) => set.add(id));
    }
    return set;
  }, [excludedIds, removeWinner, historyIds]);

  const waitingEntries = useMemo(
    () => filterPickerEntries(classEntries, { includeAbsent, excludedIds: excludedSet }),
    [classEntries, includeAbsent, excludedSet]
  );

  const entryById = useMemo(() => {
    const map = new Map<string, PickerStudentEntry>();
    classEntries.forEach((e) => map.set(e.id, e));
    return map;
  }, [classEntries]);

  const historyEntries = useMemo(
    () => historyIds.map((id) => entryById.get(id)).filter((e): e is PickerStudentEntry => Boolean(e)),
    [historyIds, entryById]
  );

  const persistClassState = (
    nextHistoryIds: string[],
    nextExcludedIds: string[],
    nextManualEntries: PickerStudentEntry[] = manualEntries
  ) => {
    setHistoryIds(nextHistoryIds);
    setExcludedIds(nextExcludedIds);
    if (selectedClassId) {
      writeStoredClassState(selectedClassId, {
        historyIds: nextHistoryIds,
        excludedIds: nextExcludedIds,
        manualEntries: nextManualEntries,
      });
    }
  };

  const persistPresetsDoc = async (
    nextSlots: SavedPickerSlot[],
    nextTeamSplits: SavedTeamSplitPreset[],
    nextActiveSlotId?: string | null
  ) => {
    if (!selectedClassId) return;
    const nowIso = new Date().toISOString();
    const doc: ClassPickerPresetsDoc = {
      classId: selectedClassId,
      slots: nextSlots,
      teamSplits: nextTeamSplits,
      ...(nextActiveSlotId ? { activeSlotId: nextActiveSlotId } : {}),
      updatedAt: nowIso,
    };
    setSavedSlots(nextSlots);
    setSavedTeamSplits(nextTeamSplits);
    writeStoredClassPresets(selectedClassId, doc);
    try {
      await classPickerPresetService.update(selectedClassId, doc);
    } catch (err) {
      console.warn('Picker presets RTDB sync deferred (cached locally):', err);
    }
  };

  const handleSaveSlot = async (overwriteActive: boolean) => {
    if (!selectedClassId || isSavingSlot) return;
    setIsSavingSlot(true);
    try {
      const nowIso = new Date().toISOString();
      const existing = overwriteActive ? savedSlots.find((s) => s.id === activeSlotId) : undefined;
      const defaultName = `វគ្គ ${savedSlots.length + 1} (${new Date().toLocaleDateString('en-GB', {
        day: '2-digit',
        month: '2-digit',
      })})`;
      const slot: SavedPickerSlot = {
        id: existing?.id || `slot_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
        name: existing ? slotNameDraft.trim() || existing.name : slotNameDraft.trim() || defaultName,
        historyIds: [...historyIds],
        excludedIds: [...excludedIds],
        manualEntries: [...manualEntries],
        removeWinner,
        includeAbsent,
        hidePhotos,
        updatedAt: nowIso,
      };
      const nextSlots = upsertSavedPickerSlot(savedSlots, slot);
      setActiveSlotId(slot.id);
      if (!overwriteActive) setSlotNameDraft('');
      await persistPresetsDoc(nextSlots, savedTeamSplits, slot.id);
    } finally {
      setIsSavingSlot(false);
    }
  };

  const handleLoadSlot = (slot: SavedPickerSlot) => {
    setActiveSlotId(slot.id);
    setManualEntries(slot.manualEntries || []);
    setRemoveWinner(Boolean(slot.removeWinner));
    setIncludeAbsent(Boolean(slot.includeAbsent));
    setHidePhotos(Boolean(slot.hidePhotos));
    persistClassState(slot.historyIds || [], slot.excludedIds || [], slot.manualEntries || []);
  };

  const handleDeleteSlot = async (slotId: string) => {
    const nextSlots = savedSlots.filter((s) => s.id !== slotId);
    const nextActive = activeSlotId === slotId ? null : activeSlotId;
    if (activeSlotId === slotId) setActiveSlotId(null);
    await persistPresetsDoc(nextSlots, savedTeamSplits, nextActive);
  };

  const handleSaveTeamSplitPreset = async (params: {
    name: string;
    groups: PickerStudentEntry[][];
    balanceGender: boolean;
  }) => {
    if (!selectedClassId) return;
    const nowIso = new Date().toISOString();
    const split: SavedTeamSplitPreset = {
      id: `split_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
      name: params.name,
      balanceGender: params.balanceGender,
      numGroups: params.groups.length,
      groups: params.groups.map((members, idx) => ({
        id: `tgrp_${idx + 1}`,
        name: `ក្រុមទី ${idx + 1}`,
        members,
      })),
      updatedAt: nowIso,
    };
    const nextSplits = upsertSavedTeamSplit(savedTeamSplits, split);
    setActiveSplitId(split.id);
    await persistPresetsDoc(savedSlots, nextSplits, activeSlotId);
  };

  const handleDeleteTeamSplitPreset = async (splitId: string) => {
    const nextSplits = savedTeamSplits.filter((s) => s.id !== splitId);
    if (activeSplitId === splitId) setActiveSplitId(null);
    await persistPresetsDoc(savedSlots, nextSplits, activeSlotId);
  };

  const fireConfetti = () => {
    const fire = () => {
      const canvas = confettiCanvasRef.current;
      if (canvas) {
        if (!confettiInstanceRef.current) {
          confettiInstanceRef.current = confetti.create(canvas, { resize: true, useWorker: false });
        }
        confettiInstanceRef.current({
          particleCount: 28,
          spread: 75,
          origin: { x: 0.2 + Math.random() * 0.6, y: 0.28 },
        });
      } else {
        confetti({
          particleCount: 28,
          spread: 75,
          origin: { x: 0.2 + Math.random() * 0.6, y: 0.25 },
          zIndex: 100005,
        });
      }
    };

    const end = Date.now() + 2200;
    const interval = setInterval(() => {
      if (Date.now() > end) {
        clearInterval(interval);
        return;
      }
      fire();
    }, 240);
  };

  const handleWinnerSelected = (chosen: PickerStudentEntry) => {
    setWinnerEntry(chosen);
    fireConfetti();
    const nextHist = [chosen.id, ...historyIds.filter((id) => id !== chosen.id)];
    persistClassState(nextHist, excludedIds);
  };

  const handleAddManualStudent = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newManualName.trim();
    if (!trimmed) return;
    if (classEntries.some((entry) => entry.name.toLowerCase() === trimmed.toLowerCase())) {
      setNewManualName('');
      return;
    }
    const newEntry: PickerStudentEntry = {
      id: `manual_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: trimmed,
      displayName: trimmed,
      gender: 'unknown',
      photoUrl: null,
      todayAttendance: '',
      isManual: true,
    };
    const nextManuals = [...manualEntries, newEntry];
    setManualEntries(nextManuals);
    persistClassState(historyIds, excludedIds, nextManuals);
    setNewManualName('');
  };

  const handleRemoveFromWaiting = (id: string) => {
    if (!excludedIds.includes(id)) {
      persistClassState(historyIds, [...excludedIds, id]);
    }
  };

  const handleRestoreAllWaiting = () => {
    persistClassState([], []);
  };

  const handleRestoreSingleStudent = (id: string) => {
    persistClassState(
      historyIds.filter((hId) => hId !== id),
      excludedIds.filter((eId) => eId !== id)
    );
  };

  const handleClearHistoryOnly = async () => {
    if (await confirmDialog('តើអ្នកពិតជាចង់សម្អាតបញ្ជីសិស្សដែលបានហៅរួចមែនទេ?')) {
      persistClassState([], excludedIds);
    }
  };

  const toggleFullscreen = () => {
    if (isMobile) {
      toggleLandscapeFullscreen();
      return;
    }
    const el = fullscreenShellRef.current as
      | (HTMLDivElement & { webkitRequestFullscreen?: () => Promise<void> | void })
      | null;
    if (!el) return;
    if (!document.fullscreenElement) {
      if (typeof el.requestFullscreen === 'function') {
        el.requestFullscreen().catch(() => {});
      } else if (typeof el.webkitRequestFullscreen === 'function') {
        void el.webkitRequestFullscreen();
      }
    } else {
      document.exitFullscreen().catch(() => {});
    }
  };

  const handleCloseModal = () => {
    void exitLandscapeFullscreen();
    onClose();
  };

  if (!isOpen || typeof window === 'undefined') return null;

  const rosterPanelContent = (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0 }}>
      {/* Checkboxes */}
      <div
        style={{
          padding: '0.85rem',
          borderBottom: '1px solid var(--border-color)',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.55rem',
          background: 'var(--panel-bg)',
        }}
      >
        <label
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
            cursor: 'pointer',
            fontSize: '0.86rem',
            fontWeight: 700,
            color: 'var(--text-primary)',
          }}
        >
          <input
            type="checkbox"
            checked={includeAbsent}
            onChange={(e) => setIncludeAbsent(e.target.checked)}
          />
          <span>រាប់ទាំងសិស្សអវត្តមាន</span>
          {absentEntriesCount > 0 && (
            <span
              style={{
                marginLeft: 'auto',
                padding: '0.12rem 0.48rem',
                borderRadius: '999px',
                fontSize: '0.72rem',
                fontWeight: 700,
                background: includeAbsent ? 'rgba(245, 158, 11, 0.16)' : 'rgba(239, 68, 68, 0.14)',
                color: includeAbsent ? '#d97706' : '#dc2626',
              }}
            >
              អវត្តមាន {absentEntriesCount}
            </span>
          )}
        </label>

        <label
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
            cursor: 'pointer',
            fontSize: '0.86rem',
            fontWeight: 700,
            color: 'var(--text-primary)',
          }}
        >
          <input
            type="checkbox"
            checked={hidePhotos}
            onChange={(e) => setHidePhotos(e.target.checked)}
          />
          <span>លាក់រូបថត</span>
        </label>

        <label
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
            cursor: 'pointer',
            fontSize: '0.84rem',
            fontWeight: 600,
            color: 'var(--text-secondary)',
          }}
        >
          <input
            type="checkbox"
            checked={removeWinner}
            onChange={(e) => setRemoveWinner(e.target.checked)}
          />
          <span>ដកឈ្មោះចេញក្រោយហៅរួច</span>
        </label>

        {/* Add Manual Name */}
        <form onSubmit={handleAddManualStudent} style={{ display: 'flex', gap: '0.4rem', marginTop: '0.2rem' }}>
          <input
            type="text"
            placeholder="បន្ថែមឈ្មោះបន្ថែម..."
            value={newManualName}
            onChange={(e) => setNewManualName(e.target.value)}
            className="input-field"
            style={{
              flex: 1,
              padding: '0.42rem 0.65rem',
              borderRadius: '8px',
              border: '1px solid var(--border-color)',
              background: 'var(--main-bg)',
              color: 'var(--text-primary)',
              fontSize: '0.85rem',
            }}
          />
          <button
            type="submit"
            className="btn btn-primary"
            style={{ padding: '0.42rem 0.78rem', fontSize: '0.84rem', borderRadius: '8px' }}
          >
            បន្ថែម
          </button>
        </form>

        {/* Saved Picker Sessions / Multiple Name Lists */}
        <div
          style={{
            marginTop: '0.3rem',
            paddingTop: '0.55rem',
            borderTop: '1px dashed var(--border-color)',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.4rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.35rem' }}>
            <span style={{ fontSize: '0.76rem', fontWeight: 800, color: 'var(--text-secondary)' }}>
              💾 បញ្ជី/វគ្គ Save ទុក ({savedSlots.length})
            </span>
            {activeSlotId && (
              <button
                type="button"
                disabled={isSavingSlot}
                onClick={() => void handleSaveSlot(true)}
                style={{
                  border: 'none',
                  background: 'rgba(16, 185, 129, 0.14)',
                  color: '#047857',
                  borderRadius: '6px',
                  padding: '0.16rem 0.45rem',
                  fontSize: '0.7rem',
                  fontWeight: 800,
                  cursor: 'pointer',
                }}
              >
                ✓ អាប់ដេតឈុតនេះ
              </button>
            )}
          </div>

          <div style={{ display: 'flex', gap: '0.32rem' }}>
            <input
              type="text"
              placeholder="ឈ្មោះវគ្គ/បញ្ជីថ្មី (ឧ. អានមេរៀន)..."
              value={slotNameDraft}
              onChange={(e) => setSlotNameDraft(e.target.value)}
              className="input-field"
              style={{
                flex: 1,
                minWidth: 0,
                padding: '0.34rem 0.52rem',
                borderRadius: '7px',
                border: '1px solid var(--border-color)',
                background: 'var(--main-bg)',
                color: 'var(--text-primary)',
                fontSize: '0.77rem',
              }}
            />
            <button
              type="button"
              disabled={isSavingSlot}
              onClick={() => void handleSaveSlot(false)}
              style={{
                padding: '0.34rem 0.62rem',
                borderRadius: '7px',
                border: '1px solid rgba(79, 70, 229, 0.4)',
                background: 'rgba(79, 70, 229, 0.12)',
                color: '#4338ca',
                fontSize: '0.74rem',
                fontWeight: 800,
                cursor: 'pointer',
                whiteSpace: 'nowrap',
              }}
            >
              {isSavingSlot ? '...' : '+ Save ថ្មី'}
            </button>
          </div>

          {savedSlots.length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem', maxHeight: '92px', overflowY: 'auto' }}>
              {savedSlots.map((slot) => {
                const isSel = activeSlotId === slot.id;
                return (
                  <div
                    key={slot.id}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.24rem',
                      padding: '0.18rem 0.45rem',
                      borderRadius: '999px',
                      border: isSel ? '1.5px solid var(--primary-color)' : '1px solid var(--border-color)',
                      background: isSel ? 'color-mix(in srgb, var(--primary-color) 14%, var(--main-bg))' : 'var(--main-bg)',
                      fontSize: '0.72rem',
                      fontWeight: 700,
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => handleLoadSlot(slot)}
                      style={{
                        background: 'none',
                        border: 'none',
                        padding: 0,
                        cursor: 'pointer',
                        color: isSel ? 'var(--primary-color)' : 'var(--text-primary)',
                        fontWeight: 700,
                        fontSize: 'inherit',
                      }}
                      title={`បើកវគ្គ «${slot.name}» (ហៅរួច ${slot.historyIds.length} នាក់)`}
                    >
                      {slot.name} ({slot.historyIds.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteSlot(slot.id)}
                      title="លុបវគ្គនេះ"
                      style={{
                        background: 'none',
                        border: 'none',
                        padding: '0 0.1rem',
                        cursor: 'pointer',
                        color: '#ef4444',
                        fontWeight: 800,
                        fontSize: '0.74rem',
                      }}
                    >
                      ×
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Waiting + Called Lists */}
      <div
        style={{
          flex: 1,
          overflowY: 'auto',
          padding: '0.85rem',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.9rem',
        }}
      >
        <div>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: '0.45rem',
            }}
          >
            <span style={{ fontSize: '0.82rem', fontWeight: 800, color: 'var(--text-secondary)' }}>
              សិស្សរង់ចាំ ({waitingEntries.length} នាក់)
            </span>
            {(excludedIds.length > 0 || historyIds.length > 0) && (
              <button
                type="button"
                onClick={handleRestoreAllWaiting}
                style={{
                  background: 'none',
                  border: 'none',
                  color: 'var(--primary-color)',
                  cursor: 'pointer',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                }}
              >
                ស្ដារទាំងអស់
              </button>
            )}
          </div>

          {waitingEntries.length === 0 ? (
            <div style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', fontStyle: 'italic' }}>
              គ្មានសិស្សនៅក្នុងបញ្ជីរង់ចាំទេ
            </div>
          ) : (
            <ul
              style={{
                listStyle: 'none',
                margin: 0,
                padding: 0,
                display: 'flex',
                flexDirection: 'column',
                gap: '0.3rem',
              }}
            >
              {waitingEntries.map((entry) => (
                <li
                  key={entry.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.5rem',
                    padding: '0.35rem 0.55rem',
                    borderRadius: '8px',
                    background: 'var(--main-bg)',
                    border: '1px solid var(--border-color)',
                  }}
                >
                  {!hidePhotos && entry.photoUrl && (
                    <img
                      src={entry.photoUrl}
                      alt={entry.name}
                      style={{
                        width: '24px',
                        height: '24px',
                        borderRadius: '50%',
                        objectFit: 'cover',
                        flexShrink: 0,
                      }}
                    />
                  )}
                  <span
                    style={{
                      flex: 1,
                      fontSize: '0.86rem',
                      fontWeight: 600,
                      color: 'var(--text-primary)',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {entry.displayName}
                  </span>
                  {entry.todayAttendance === 'absent' && (
                    <span
                      style={{
                        fontSize: '0.7rem',
                        fontWeight: 700,
                        padding: '0.1rem 0.35rem',
                        borderRadius: '999px',
                        background: 'rgba(239,68,68,0.14)',
                        color: '#dc2626',
                      }}
                    >
                      អវត្តមាន
                    </span>
                  )}
                  {entry.todayAttendance === 'permission' && (
                    <span
                      style={{
                        fontSize: '0.7rem',
                        fontWeight: 700,
                        padding: '0.1rem 0.35rem',
                        borderRadius: '999px',
                        background: 'rgba(245,158,11,0.16)',
                        color: '#d97706',
                      }}
                    >
                      ច្បាប់
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => handleRemoveFromWaiting(entry.id)}
                    title="ដកចេញពីបញ្ជីបណ្តោះអាសន្ន"
                    style={{
                      background: 'none',
                      border: 'none',
                      color: '#ef4444',
                      cursor: 'pointer',
                      padding: '0.15rem',
                      display: 'inline-flex',
                    }}
                  >
                    <AppIcon name="x" size={14} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* History */}
        <div style={{ borderTop: '1px dashed var(--border-color)', paddingTop: '0.75rem' }}>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: '0.45rem',
            }}
          >
            <span style={{ fontSize: '0.82rem', fontWeight: 800, color: 'var(--primary-color)' }}>
              បានហៅរួច ({historyEntries.length})
            </span>
            {historyEntries.length > 0 && (
              <button
                type="button"
                onClick={handleClearHistoryOnly}
                style={{
                  background: 'none',
                  border: 'none',
                  color: '#ef4444',
                  cursor: 'pointer',
                  fontSize: '0.76rem',
                }}
              >
                លុបប្រវត្តិ
              </button>
            )}
          </div>

          {historyEntries.length === 0 ? (
            <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', fontStyle: 'italic' }}>
              មិនទាន់មានសិស្សត្រូវបានហៅទេ
            </div>
          ) : (
            <ul
              style={{
                listStyle: 'none',
                margin: 0,
                padding: 0,
                display: 'flex',
                flexDirection: 'column',
                gap: '0.28rem',
              }}
            >
              {historyEntries.map((entry) => (
                <li
                  key={`hist_${entry.id}`}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '0.5rem',
                    padding: '0.32rem 0.55rem',
                    borderRadius: '8px',
                    background: 'color-mix(in srgb, var(--primary-color) 8%, var(--main-bg))',
                    color: 'var(--text-secondary)',
                    fontSize: '0.84rem',
                  }}
                >
                  <span style={{ textDecoration: removeWinner ? 'line-through' : 'none' }}>
                    {entry.displayName}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleRestoreSingleStudent(entry.id)}
                    title="យកត្រឡប់ទៅបញ្ជីរង់ចាំវិញ"
                    style={{
                      background: 'none',
                      border: 'none',
                      color: 'var(--primary-color)',
                      cursor: 'pointer',
                      padding: '0.15rem',
                      display: 'inline-flex',
                    }}
                  >
                    <AppIcon name="refresh-cw" size={13} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );

  return createPortal(
    <div
      ref={fullscreenShellRef}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 99990,
        background: landscapeFullscreen ? 'var(--main-bg)' : 'rgba(15, 23, 42, 0.65)',
        backdropFilter: landscapeFullscreen ? 'none' : 'blur(5px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: isMobile || landscapeFullscreen ? 0 : '1rem',
      }}
      onClick={handleCloseModal}
    >
      <div
        ref={workspaceRef}
        onClick={(e) => e.stopPropagation()}
        style={
          useCssRotation
            ? {
                position: 'fixed',
                top: '50%',
                left: '50%',
                width: `${viewportSize.height}px`,
                height: `${viewportSize.width}px`,
                transform: 'translate(-50%, -50%) rotate(90deg)',
                transformOrigin: 'center center',
                maxWidth: 'none',
                borderRadius: 0,
                background: 'var(--main-bg)',
                border: 'none',
                boxShadow: 'none',
                display: 'flex',
                flexDirection: 'column',
                overflow: 'hidden',
                paddingTop: 'env(safe-area-inset-left, 0px)',
                paddingBottom: 'env(safe-area-inset-right, 0px)',
                paddingLeft: 'env(safe-area-inset-bottom, 0px)',
                paddingRight: 'env(safe-area-inset-top, 0px)',
                boxSizing: 'border-box',
              }
            : {
                width: '100%',
                maxWidth: isMobile || landscapeFullscreen ? '100%' : '1240px',
                height: landscapeFullscreen ? '100%' : isMobile ? '100dvh' : 'min(92vh, 860px)',
                borderRadius: isMobile || landscapeFullscreen ? 0 : '20px',
                background: 'var(--main-bg)',
                border: isMobile || landscapeFullscreen ? 'none' : '1px solid var(--border-color)',
                boxShadow: isMobile || landscapeFullscreen ? 'none' : '0 25px 60px rgba(0,0,0,0.35)',
                display: 'flex',
                flexDirection: 'column',
                overflow: 'hidden',
                position: 'relative',
                paddingTop: isCompactMobileLandscape ? 'env(safe-area-inset-top, 0px)' : undefined,
                paddingBottom: isCompactMobileLandscape ? 'env(safe-area-inset-bottom, 0px)' : undefined,
                paddingLeft: isCompactMobileLandscape ? 'env(safe-area-inset-left, 0px)' : undefined,
                paddingRight: isCompactMobileLandscape ? 'env(safe-area-inset-right, 0px)' : undefined,
                boxSizing: 'border-box',
              }
        }
      >
        <canvas
          ref={confettiCanvasRef}
          aria-hidden="true"
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            pointerEvents: 'none',
            zIndex: 10050,
          }}
        />
        {/* Top Modal Header (Slim single bar in mobile landscape fullscreen) */}
        {isCompactMobileLandscape ? (
          <div
            style={{
              padding: '0.32rem 0.65rem',
              borderBottom: '1px solid var(--border-color)',
              background: 'var(--card-bg)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '0.45rem',
              flexShrink: 0,
              minHeight: '44px',
            }}
          >
            {/* Left: Class Selector Pill */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', minWidth: 0, flexShrink: 1 }}>
              {classes.length > 0 &&
                (useCssRotation ? (
                  <select
                    aria-label="ជ្រើសរើសថ្នាក់រៀន"
                    value={selectedClassId}
                    onChange={(e) => setUserClassId(e.target.value)}
                    style={{
                      maxWidth: '155px',
                      padding: '0.28rem 0.45rem',
                      borderRadius: '8px',
                      border: '1px solid var(--border-color)',
                      background: 'var(--main-bg)',
                      color: 'var(--text-primary)',
                      fontSize: '0.78rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.className || 'ថ្នាក់គ្មានឈ្មោះ'}
                      </option>
                    ))}
                  </select>
                ) : (
                  <CustomSelectDropdown
                    value={selectedClassId}
                    onChange={(val) => setUserClassId(val)}
                    searchable={classes.length > 6}
                    menuMinWidth={190}
                    style={{
                      maxWidth: '165px',
                      minWidth: '115px',
                      padding: '0.25rem 0.5rem',
                      borderRadius: '8px',
                      background: 'var(--main-bg)',
                      fontSize: '0.76rem',
                      fontWeight: 700,
                    }}
                    options={classes.map((c) => ({
                      value: c.id,
                      label: c.className || 'ថ្នាក់គ្មានឈ្មោះ',
                    }))}
                  />
                ))}
            </div>

            {/* Center: All 4 Modes inline so stage gets ~85% screen height */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.25rem',
                overflowX: 'auto',
                padding: '0.1rem 0',
              }}
            >
              {(
                [
                  { id: 'wheel', label: 'កង់រង្វិល', icon: 'disc', tab: 'picker', mode: 'wheel' },
                  { id: 'shuffle', label: 'ក្រឡុក', icon: 'sparkles', tab: 'picker', mode: 'shuffle' },
                  { id: 'race', label: 'ប្រណាំង', icon: 'flag', tab: 'picker', mode: 'race' },
                  { id: 'groups', label: 'ចែកក្រុម', icon: 'users', tab: 'groups', mode: null },
                ] as const
              ).map((item) => {
                const isActive =
                  item.tab === 'groups'
                    ? activeTab === 'groups'
                    : activeTab === 'picker' && pickerMode === item.mode;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      if (item.tab === 'groups') {
                        setActiveTab('groups');
                      } else {
                        setActiveTab('picker');
                        if (item.mode) setPickerMode(item.mode);
                      }
                    }}
                    style={{
                      padding: '0.26rem 0.58rem',
                      borderRadius: '999px',
                      border: isActive ? '1.5px solid var(--primary-color)' : '1px solid var(--border-color)',
                      background: isActive ? 'var(--primary-color)' : 'var(--main-bg)',
                      color: isActive ? '#ffffff' : 'var(--text-primary)',
                      fontSize: '0.74rem',
                      fontWeight: 700,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.28rem',
                      whiteSpace: 'nowrap',
                      cursor: 'pointer',
                    }}
                  >
                    <AppIcon name={item.icon} size={13} />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Right: Roster Drawer, Landscape Toggle, Close */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.32rem', flexShrink: 0 }}>
              <button
                type="button"
                onClick={() => setShowRosterDrawer((prev) => !prev)}
                title="បញ្ជីឈ្មោះសិស្ស និងការកំណត់"
                style={{
                  padding: '0.28rem 0.55rem',
                  borderRadius: '8px',
                  border: '1px solid var(--border-color)',
                  background: showRosterDrawer ? 'var(--primary-color)' : 'var(--main-bg)',
                  color: showRosterDrawer ? '#ffffff' : 'var(--text-primary)',
                  fontSize: '0.74rem',
                  fontWeight: 700,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.26rem',
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                }}
              >
                <AppIcon name="users" size={13} />
                <span>{waitingEntries.length}</span>
              </button>

              <button
                type="button"
                onClick={toggleLandscapeFullscreen}
                title={landscapeFullscreen ? 'ចាកចេញពីពេញអេក្រង់ផ្ដេក' : 'ពេញអេក្រង់ផ្ដេក (Landscape)'}
                style={{
                  padding: '0.28rem 0.58rem',
                  borderRadius: '8px',
                  border: '1px solid rgba(79, 70, 229, 0.45)',
                  background: landscapeFullscreen
                    ? 'linear-gradient(135deg, #4f46e5 0%, #6366f1 100%)'
                    : 'rgba(79, 70, 229, 0.12)',
                  color: landscapeFullscreen ? '#ffffff' : '#4338ca',
                  fontSize: '0.74rem',
                  fontWeight: 800,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.28rem',
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                }}
              >
                <AppIcon name="maximize" size={13} />
                <span>{landscapeFullscreen ? 'បិទផ្ដេក' : 'ពេញអេក្រង់'}</span>
              </button>

              <button
                type="button"
                onClick={handleCloseModal}
                title="បិទ"
                style={{
                  padding: '0.28rem',
                  borderRadius: '8px',
                  border: '1px solid var(--border-color)',
                  background: 'var(--main-bg)',
                  color: 'var(--text-primary)',
                  cursor: 'pointer',
                  display: 'inline-flex',
                }}
              >
                <AppIcon name="x" size={15} />
              </button>
            </div>
          </div>
        ) : (
        <div
          style={{
            padding: isMobile ? '0.65rem 0.85rem' : '0.85rem 1.25rem',
            borderBottom: '1px solid var(--border-color)',
            background: 'var(--card-bg)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '0.55rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.6rem', flex: isMobile ? '1 1 100%' : '0 1 auto' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
              <span
                style={{
                  width: '34px',
                  height: '34px',
                  borderRadius: '10px',
                  background: 'rgba(99, 102, 241, 0.14)',
                  color: 'var(--primary-color)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <AppIcon name="disc" size={18} />
              </span>
              <div>
                <h2
                  style={{
                    margin: 0,
                    fontSize: isMobile ? '0.98rem' : '1.15rem',
                    fontWeight: 800,
                    color: 'var(--text-primary)',
                  }}
                >
                  ហៅឈ្មោះសិស្ស និងចែកក្រុម
                </h2>
                <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>
                  {isLoadingAttendance
                    ? 'កំពុងផ្ទៀងផ្ទាត់វត្តមានថ្ងៃនេះ...'
                    : `${waitingEntries.length}/${classEntries.length} សិស្សចូលរួម${
                        !includeAbsent && absentEntriesCount > 0
                          ? ` (ដកអវត្តមាន ${absentEntriesCount} នាក់)`
                          : ''
                      }`}
                </div>
              </div>
            </div>

            {isMobile && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexShrink: 0 }}>
                <button
                  type="button"
                  onClick={toggleLandscapeFullscreen}
                  title="បើកពេញអេក្រង់ផ្ដេក (Landscape Mode សម្រាប់ iPhone & Android)"
                  style={{
                    padding: '0.38rem 0.62rem',
                    borderRadius: '10px',
                    border: '1px solid rgba(79, 70, 229, 0.45)',
                    background: 'linear-gradient(135deg, #4f46e5 0%, #6366f1 100%)',
                    color: '#ffffff',
                    fontSize: '0.76rem',
                    fontWeight: 800,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.3rem',
                    boxShadow: '0 2px 8px rgba(79, 70, 229, 0.28)',
                  }}
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="2" y="6" width="20" height="12" rx="2" />
                    <path d="M18 12h.01" />
                  </svg>
                  <span>ផ្ដេក</span>
                </button>
                <button
                  type="button"
                  onClick={handleCloseModal}
                  title="បិទ"
                  style={{
                    padding: '0.42rem',
                    borderRadius: '10px',
                    border: '1px solid var(--border-color)',
                    background: 'var(--main-bg)',
                    color: 'var(--text-primary)',
                    cursor: 'pointer',
                    display: 'inline-flex',
                    flexShrink: 0,
                  }}
                >
                  <AppIcon name="x" size={17} />
                </button>
              </div>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap', width: isMobile ? '100%' : 'auto', justifyContent: isMobile ? 'space-between' : 'flex-end' }}>
            {classes.length > 0 && (
              <CustomSelectDropdown
                value={selectedClassId}
                onChange={(val) => setUserClassId(val)}
                searchable={classes.length > 6}
                menuMinWidth={220}
                style={{
                  flex: isMobile ? 1 : undefined,
                  minWidth: isMobile ? '145px' : '220px',
                  padding: '0.38rem 0.65rem',
                  borderRadius: '10px',
                  background: 'var(--main-bg)',
                  fontSize: '0.84rem',
                  fontWeight: 700,
                }}
                options={classes.map((c) => ({
                  value: c.id,
                  label: c.className || 'ថ្នាក់គ្មានឈ្មោះ',
                  sublabel: c.teacherName ? `គ្រូ៖ ${c.teacherName}` : undefined,
                }))}
              />
            )}

            {isMobile && (
              <button
                type="button"
                onClick={() => setShowRosterDrawer((prev) => !prev)}
                className="btn"
                style={{
                  padding: '0.42rem 0.72rem',
                  borderRadius: '10px',
                  border: '1px solid var(--border-color)',
                  background: showRosterDrawer ? 'var(--primary-color)' : 'var(--main-bg)',
                  color: showRosterDrawer ? '#fff' : 'var(--text-primary)',
                  fontSize: '0.8rem',
                  fontWeight: 700,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.35rem',
                }}
              >
                <AppIcon name="users" size={14} />
                <span>បញ្ជី ({waitingEntries.length})</span>
              </button>
            )}

            {!isMobile && (
              <>
                <button
                  type="button"
                  onClick={toggleFullscreen}
                  title="ពង្រីកពេញអេក្រង់"
                  style={{
                    padding: '0.45rem',
                    borderRadius: '10px',
                    border: '1px solid var(--border-color)',
                    background: 'var(--main-bg)',
                    color: 'var(--text-primary)',
                    cursor: 'pointer',
                    display: 'inline-flex',
                  }}
                >
                  <AppIcon name="maximize" size={16} />
                </button>
                <button
                  type="button"
                  onClick={handleCloseModal}
                  title="បិទ"
                  style={{
                    padding: '0.45rem',
                    borderRadius: '10px',
                    border: '1px solid var(--border-color)',
                    background: 'var(--main-bg)',
                    color: 'var(--text-primary)',
                    cursor: 'pointer',
                    display: 'inline-flex',
                  }}
                >
                  <AppIcon name="x" size={17} />
                </button>
              </>
            )}
          </div>
        </div>
        )}

        {/* Mobile Quick Toggles Bar (Portrait only — tucked cleanly inside Roster drawer when in Landscape) */}
        {isMobile && !isCompactMobileLandscape && (
          <div
            style={{
              padding: '0.45rem 0.85rem',
              borderBottom: '1px solid var(--border-color)',
              background: 'var(--panel-bg)',
              display: 'flex',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '0.75rem',
              fontSize: '0.78rem',
              fontWeight: 700,
            }}
          >
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={includeAbsent}
                onChange={(e) => setIncludeAbsent(e.target.checked)}
              />
              <span>រាប់ទាំងសិស្សអវត្តមាន</span>
            </label>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={hidePhotos}
                onChange={(e) => setHidePhotos(e.target.checked)}
              />
              <span>លាក់រូបថត</span>
            </label>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={removeWinner}
                onChange={(e) => setRemoveWinner(e.target.checked)}
              />
              <span>ដកឈ្មោះក្រោយហៅ</span>
            </label>
          </div>
        )}

        {/* Body Layout */}
        <div
          style={{
            flex: 1,
            display: 'flex',
            minHeight: 0,
            overflow: 'hidden',
            position: 'relative',
          }}
        >
          {/* Desktop Left Roster Sidebar */}
          {!isMobile && !landscapeFullscreen && (
            <aside
              style={{
                width: '300px',
                borderRight: '1px solid var(--border-color)',
                background: 'var(--card-bg)',
                display: 'flex',
                flexDirection: 'column',
                minHeight: 0,
                flexShrink: 0,
              }}
            >
              {rosterPanelContent}
            </aside>
          )}

          {/* Mobile & Landscape Fullscreen Slide-over Roster Drawer */}
          {(isMobile || landscapeFullscreen) && showRosterDrawer && (
            <div
              style={{
                position: 'absolute',
                inset: 0,
                zIndex: 60,
                background: 'var(--card-bg)',
                display: 'flex',
                flexDirection: 'column',
              }}
            >
              <div
                style={{
                  padding: '0.55rem 0.85rem',
                  borderBottom: '1px solid var(--border-color)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <strong style={{ fontSize: '0.92rem' }}>បញ្ជីឈ្មោះសិស្ស និងការកំណត់</strong>
                <button
                  type="button"
                  onClick={() => setShowRosterDrawer(false)}
                  className="btn btn-primary"
                  style={{ padding: '0.3rem 0.75rem', fontSize: '0.8rem', borderRadius: '8px' }}
                >
                  ត្រឡប់ទៅលេង
                </button>
              </div>
              <div style={{ flex: 1, minHeight: 0 }}>{rosterPanelContent}</div>
            </div>
          )}

          {/* Main Game / Groups Stage */}
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0, minHeight: 0 }}>
            {/* Main Mode Tabs: Call Student vs Groups (Desktop & Portrait Mobile) */}
            {!isCompactMobileLandscape && (
            <div
              style={{
                display: 'flex',
                borderBottom: '1px solid var(--border-color)',
                background: 'var(--card-bg)',
                overflowX: 'auto',
              }}
            >
              <button
                type="button"
                onClick={() => setActiveTab('picker')}
                style={{
                  padding: isMobile ? '0.72rem 1rem' : '0.85rem 1.5rem',
                  background: 'none',
                  border: 'none',
                  borderBottom:
                    activeTab === 'picker'
                      ? '3px solid var(--primary-color)'
                      : '3px solid transparent',
                  color: activeTab === 'picker' ? 'var(--primary-color)' : 'var(--text-secondary)',
                  fontWeight: activeTab === 'picker' ? 800 : 600,
                  fontSize: '0.94rem',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.45rem',
                  whiteSpace: 'nowrap',
                }}
              >
                <AppIcon name="disc" size={16} />
                <span>ហៅឈ្មោះសិស្ស</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('groups')}
                style={{
                  padding: isMobile ? '0.72rem 1rem' : '0.85rem 1.5rem',
                  background: 'none',
                  border: 'none',
                  borderBottom:
                    activeTab === 'groups'
                      ? '3px solid var(--primary-color)'
                      : '3px solid transparent',
                  color: activeTab === 'groups' ? 'var(--primary-color)' : 'var(--text-secondary)',
                  fontWeight: activeTab === 'groups' ? 800 : 600,
                  fontSize: '0.94rem',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.45rem',
                  whiteSpace: 'nowrap',
                }}
              >
                <AppIcon name="users" size={16} />
                <span>ចែកក្រុម</span>
              </button>
            </div>
            )}

            {/* Picker Sub-Tabs: Wheel / ក្រឡុកឈ្មោះ / ប្រណាំង (Desktop & Portrait Mobile) */}
            {!isCompactMobileLandscape && activeTab === 'picker' && (
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'center',
                  padding: '0.75rem 0.75rem 0.25rem 0.75rem',
                  gap: '0.45rem',
                  flexWrap: 'wrap',
                }}
              >
                <button
                  type="button"
                  onClick={() => setPickerMode('wheel')}
                  className={pickerMode === 'wheel' ? 'btn btn-primary' : 'btn'}
                  style={{
                    padding: '0.45rem 0.95rem',
                    borderRadius: '999px',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.4rem',
                    fontSize: '0.86rem',
                    fontWeight: 700,
                    border: pickerMode === 'wheel' ? undefined : '1px solid var(--border-color)',
                  }}
                >
                  <AppIcon name="disc" size={15} />
                  <span>កង់រង្វិល</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPickerMode('shuffle')}
                  className={pickerMode === 'shuffle' ? 'btn btn-primary' : 'btn'}
                  style={{
                    padding: '0.45rem 0.95rem',
                    borderRadius: '999px',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.4rem',
                    fontSize: '0.86rem',
                    fontWeight: 700,
                    border: pickerMode === 'shuffle' ? undefined : '1px solid var(--border-color)',
                  }}
                >
                  <AppIcon name="sparkles" size={15} />
                  <span>ក្រឡុកឈ្មោះ</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPickerMode('race')}
                  className={pickerMode === 'race' ? 'btn btn-primary' : 'btn'}
                  style={{
                    padding: '0.45rem 0.95rem',
                    borderRadius: '999px',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.4rem',
                    fontSize: '0.86rem',
                    fontWeight: 700,
                    border: pickerMode === 'race' ? undefined : '1px solid var(--border-color)',
                  }}
                >
                  <AppIcon name="flag" size={15} />
                  <span>ប្រណាំង (៥ ស្ទីល)</span>
                </button>
              </div>
            )}

            {/* Stage Content */}
            <div
              style={{
                flex: 1,
                overflowY: 'auto',
                padding: isCompactMobileLandscape
                  ? '0.45rem 0.75rem'
                  : isMobile
                    ? '0.75rem'
                    : '1.25rem 1.5rem',
                display: 'flex',
                justifyContent: 'center',
              }}
            >
              <div style={{ width: '100%', maxWidth: isCompactMobileLandscape ? '960px' : '880px' }}>
                {activeTab === 'picker' && pickerMode === 'wheel' && (
                  <SpinningWheel
                    entries={waitingEntries}
                    hidePhotos={hidePhotos}
                    wheelSizePx={wheelSizePx}
                    onWinnerEntry={handleWinnerSelected}
                  />
                )}

                {activeTab === 'picker' && pickerMode === 'shuffle' && (
                  <NameShufflerVisualizer
                    entries={waitingEntries}
                    hidePhotos={hidePhotos}
                    compactLandscape={isCompactMobileLandscape}
                    stageHeightPx={compactStageHeightPx}
                    onWinnerEntry={handleWinnerSelected}
                  />
                )}

                {activeTab === 'picker' && pickerMode === 'race' && (
                  <RaceVisualizer
                    entries={waitingEntries}
                    hidePhotos={hidePhotos}
                    compactLandscape={isCompactMobileLandscape}
                    stageHeightPx={compactStageHeightPx}
                    showThemeSelector
                    onWinnerEntry={handleWinnerSelected}
                  />
                )}

                {activeTab === 'groups' && (
                  <GroupGenerator
                    entries={waitingEntries}
                    hidePhotos={hidePhotos}
                    savedSplits={savedTeamSplits}
                    activeSplitId={activeSplitId}
                    onSaveSplit={handleSaveTeamSplitPreset}
                    onLoadSplit={(sp) => setActiveSplitId(sp.id)}
                    onDeleteSplit={handleDeleteTeamSplitPreset}
                  />
                )}
              </div>
            </div>
          </div>

          {/* Winner Popup Modal (Scoped to Workspace) */}
          {winnerEntry && (
            <div
              onClick={() => setWinnerEntry(null)}
              style={{
                position: 'absolute',
                inset: 0,
                background: 'rgba(15, 23, 42, 0.72)',
                backdropFilter: 'blur(6px)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '1rem',
                zIndex: 9999,
              }}
            >
              <div
                onClick={(e) => e.stopPropagation()}
                style={{
                  background: 'var(--card-bg)',
                  border: '2px solid var(--primary-color)',
                  padding: isCompactMobileLandscape
                    ? '0.95rem 1.5rem'
                    : isMobile
                      ? '1.75rem 1.25rem'
                      : '2.4rem 3rem',
                  borderRadius: '24px',
                  boxShadow: '0 25px 50px rgba(0,0,0,0.45)',
                  textAlign: 'center',
                  maxWidth: '460px',
                  width: '100%',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: isCompactMobileLandscape ? '0.45rem' : '0.85rem',
                  animation: 'popInWinner 0.4s cubic-bezier(0.175, 0.885, 0.32, 1.275)',
                }}
              >
                <div
                  style={{
                    color: 'var(--primary-color)',
                    fontSize: isCompactMobileLandscape ? '0.95rem' : '1.15rem',
                    fontWeight: 800,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.45rem',
                  }}
                >
                  <AppIcon name="award" size={isCompactMobileLandscape ? 18 : 22} />
                  <span>សូមអបអរសាទរ!</span>
                  <AppIcon name="award" size={isCompactMobileLandscape ? 18 : 22} />
                </div>

                {!hidePhotos && winnerEntry.photoUrl && (
                  <img
                    src={winnerEntry.photoUrl}
                    alt={winnerEntry.name}
                    style={{
                      width: isCompactMobileLandscape ? '68px' : '104px',
                      height: isCompactMobileLandscape ? '68px' : '104px',
                      borderRadius: isCompactMobileLandscape ? '16px' : '24px',
                      objectFit: 'cover',
                      border: '3px solid var(--primary-color)',
                      boxShadow: '0 10px 25px rgba(0,0,0,0.2)',
                    }}
                  />
                )}

                <div
                  style={{
                    fontSize: isCompactMobileLandscape
                      ? 'clamp(1.4rem, 5vw, 2.3rem)'
                      : 'clamp(1.75rem, 6vw, 2.9rem)',
                    fontWeight: 900,
                    color: 'var(--text-primary)',
                    lineHeight: 1.2,
                    wordBreak: 'break-word',
                  }}
                >
                  {winnerEntry.displayName}
                </div>

                <button
                  type="button"
                  onClick={() => setWinnerEntry(null)}
                  className="btn btn-primary"
                  style={{
                    marginTop: isCompactMobileLandscape ? '0.2rem' : '0.5rem',
                    padding: isCompactMobileLandscape ? '0.52rem 1.65rem' : '0.78rem 2.2rem',
                    fontSize: isCompactMobileLandscape ? '0.92rem' : '1.05rem',
                    fontWeight: 800,
                    borderRadius: '999px',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.45rem',
                  }}
                >
                  <span>បន្តទៀត</span>
                  <AppIcon name="chevron-right" size={18} />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      <style>{`
        @keyframes popInWinner {
          0% { transform: scale(0.75); opacity: 0; }
          100% { transform: scale(1); opacity: 1; }
        }
      `}</style>
    </div>,
    document.body
  );
}

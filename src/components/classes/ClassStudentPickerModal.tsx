"use client";

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import confetti from 'canvas-confetti';
import { attendanceService } from '@/services/db';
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
  filterPickerEntries,
  isAbsentTodayStatus,
  type PickerClassRecord,
  type PickerStudentEntry,
  type PickerStudentRecord,
} from './classStudentPickerModel';

export interface ClassStudentPickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  classes: PickerClassRecord[];
  allStudents: PickerStudentRecord[];
  initialClassId?: string | null;
}

const HISTORY_STORAGE_PREFIX = 'bsis_class_picker_history_v1::';

interface StoredClassPickerState {
  historyIds: string[];
  excludedIds: string[];
}

function readStoredClassState(classId: string): StoredClassPickerState {
  if (typeof window === 'undefined' || !classId) return { historyIds: [], excludedIds: [] };
  try {
    const raw = window.localStorage.getItem(`${HISTORY_STORAGE_PREFIX}${classId}`);
    if (!raw) return { historyIds: [], excludedIds: [] };
    const parsed = JSON.parse(raw);
    return {
      historyIds: Array.isArray(parsed?.historyIds) ? parsed.historyIds.map(String) : [],
      excludedIds: Array.isArray(parsed?.excludedIds) ? parsed.excludedIds.map(String) : [],
    };
  } catch {
    return { historyIds: [], excludedIds: [] };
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

  // Responsive layout state
  const [isMobile, setIsMobile] = useState<boolean>(false);
  const [showRosterDrawer, setShowRosterDrawer] = useState<boolean>(false);
  const workspaceRef = useRef<HTMLDivElement>(null);
  const attendanceReqIdRef = useRef<number>(0);

  useBackClose(Boolean(winnerEntry), () => setWinnerEntry(null), 'class-picker:winner');

  useEffect(() => {
    const syncViewport = () => {
      setIsMobile(window.innerWidth < 900);
    };
    syncViewport();
    window.addEventListener('resize', syncViewport);
    return () => window.removeEventListener('resize', syncViewport);
  }, []);

  // Reset UI transients cleanly when modal opens
  useEffect(() => {
    if (!isOpen) return;
    const t = setTimeout(() => {
      setUserClassId(null);
      setShowRosterDrawer(false);
      setWinnerEntry(null);
    }, 0);
    return () => clearTimeout(t);
  }, [isOpen, initialClassId]);

  // Load persisted per-class history/exclusions + today's attendance
  useEffect(() => {
    if (!isOpen || !selectedClassId) return;

    let cancelled = false;
    const stored = readStoredClassState(selectedClassId);
    const now = new Date();
    const docId = `${selectedClassId}_${now.getFullYear()}_${now.getMonth() + 1}`;
    const reqId = ++attendanceReqIdRef.current;

    queueMicrotask(() => {
      if (cancelled) return;
      setHistoryIds(stored.historyIds);
      setExcludedIds(stored.excludedIds);
      setManualEntries([]);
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

  const persistClassState = (nextHistoryIds: string[], nextExcludedIds: string[]) => {
    setHistoryIds(nextHistoryIds);
    setExcludedIds(nextExcludedIds);
    if (selectedClassId) {
      writeStoredClassState(selectedClassId, {
        historyIds: nextHistoryIds,
        excludedIds: nextExcludedIds,
      });
    }
  };

  const fireConfetti = () => {
    const end = Date.now() + 2200;
    const interval = setInterval(() => {
      if (Date.now() > end) {
        clearInterval(interval);
        return;
      }
      confetti({
        particleCount: 28,
        spread: 75,
        origin: { x: 0.2 + Math.random() * 0.6, y: 0.25 },
        zIndex: 100005,
      });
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
    setManualEntries((prev) => [...prev, newEntry]);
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
    const el = workspaceRef.current;
    if (!el) return;
    if (!document.fullscreenElement) {
      el.requestFullscreen().catch(() => {
        // ignore fullscreen errors on unsupported mobile browsers
      });
    } else {
      document.exitFullscreen().catch(() => {});
    }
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
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 99990,
        background: 'rgba(15, 23, 42, 0.65)',
        backdropFilter: 'blur(5px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: isMobile ? 0 : '1rem',
      }}
      onClick={onClose}
    >
      <div
        ref={workspaceRef}
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: isMobile ? '100%' : '1240px',
          height: isMobile ? '100dvh' : 'min(92vh, 860px)',
          borderRadius: isMobile ? 0 : '20px',
          background: 'var(--main-bg)',
          border: isMobile ? 'none' : '1px solid var(--border-color)',
          boxShadow: '0 25px 60px rgba(0,0,0,0.35)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          position: 'relative',
        }}
      >
        {/* Top Modal Header */}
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
              <button
                type="button"
                onClick={onClose}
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
                  onClick={onClose}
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

        {/* Mobile Quick Toggles Bar */}
        {isMobile && (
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
          {!isMobile && (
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

          {/* Mobile Slide-over Roster Drawer */}
          {isMobile && showRosterDrawer && (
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
            {/* Main Mode Tabs: Call Student vs Groups */}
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

            {/* Picker Sub-Tabs: Wheel / ក្រឡុកឈ្មោះ / ប្រណាំង */}
            {activeTab === 'picker' && (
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
                padding: isMobile ? '0.75rem' : '1.25rem 1.5rem',
                display: 'flex',
                justifyContent: 'center',
              }}
            >
              <div style={{ width: '100%', maxWidth: '880px' }}>
                {activeTab === 'picker' && pickerMode === 'wheel' && (
                  <SpinningWheel
                    entries={waitingEntries}
                    hidePhotos={hidePhotos}
                    onWinnerEntry={handleWinnerSelected}
                  />
                )}

                {activeTab === 'picker' && pickerMode === 'shuffle' && (
                  <NameShufflerVisualizer
                    entries={waitingEntries}
                    hidePhotos={hidePhotos}
                    onWinnerEntry={handleWinnerSelected}
                  />
                )}

                {activeTab === 'picker' && pickerMode === 'race' && (
                  <RaceVisualizer
                    entries={waitingEntries}
                    hidePhotos={hidePhotos}
                    showThemeSelector
                    onWinnerEntry={handleWinnerSelected}
                  />
                )}

                {activeTab === 'groups' && (
                  <GroupGenerator entries={waitingEntries} hidePhotos={hidePhotos} />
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
                  padding: isMobile ? '1.75rem 1.25rem' : '2.4rem 3rem',
                  borderRadius: '24px',
                  boxShadow: '0 25px 50px rgba(0,0,0,0.45)',
                  textAlign: 'center',
                  maxWidth: '460px',
                  width: '100%',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: '0.85rem',
                  animation: 'popInWinner 0.4s cubic-bezier(0.175, 0.885, 0.32, 1.275)',
                }}
              >
                <div
                  style={{
                    color: 'var(--primary-color)',
                    fontSize: '1.15rem',
                    fontWeight: 800,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.45rem',
                  }}
                >
                  <AppIcon name="award" size={22} />
                  <span>សូមអបអរសាទរ!</span>
                  <AppIcon name="award" size={22} />
                </div>

                {!hidePhotos && winnerEntry.photoUrl && (
                  <img
                    src={winnerEntry.photoUrl}
                    alt={winnerEntry.name}
                    style={{
                      width: '104px',
                      height: '104px',
                      borderRadius: '24px',
                      objectFit: 'cover',
                      border: '3px solid var(--primary-color)',
                      boxShadow: '0 10px 25px rgba(0,0,0,0.2)',
                    }}
                  />
                )}

                <div
                  style={{
                    fontSize: 'clamp(1.75rem, 6vw, 2.9rem)',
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
                    marginTop: '0.5rem',
                    padding: '0.78rem 2.2rem',
                    fontSize: '1.05rem',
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

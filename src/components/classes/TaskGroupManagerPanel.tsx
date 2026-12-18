"use client";

import React, { useEffect, useMemo, useState } from 'react';
import { classPickerPresetService } from '@/services/db';
import {
  normalizeClassPickerPresetsDoc,
  type SavedTeamSplitPreset,
} from './classStudentPickerModel';
import {
  GROUP_THEME_COLORS,
  assignStudentToTaskGroup,
  autoSplitStudentsIntoTaskGroups,
  removeStudentFromTaskGroup,
  type TaskGroup,
} from './studentTaskTrackerModel';

const PRESETS_STORAGE_PREFIX = 'bsis_class_picker_presets_v2::';

export interface TaskGroupManagerPanelProps {
  groups: TaskGroup[];
  students: Array<{ id?: string; fullName?: string; name?: string; gender?: string; studentId?: string }>;
  classId?: string;
  isMobile?: boolean;
  onChange: (nextGroups: TaskGroup[]) => void;
}

export function TaskGroupManagerPanel({
  groups,
  students,
  classId,
  isMobile = false,
  onChange,
}: TaskGroupManagerPanelProps) {
  const [selectedTargetGroupId, setSelectedTargetGroupId] = useState<string>('');
  const [unassignedSearch, setUnassignedSearch] = useState('');
  const [balanceGenderSplit, setBalanceGenderSplit] = useState(true);
  const [savedSplits, setSavedSplits] = useState<SavedTeamSplitPreset[]>(() => {
    if (typeof window === 'undefined' || !classId) return [];
    try {
      const raw = window.localStorage.getItem(`${PRESETS_STORAGE_PREFIX}${classId}`);
      if (raw) {
        return normalizeClassPickerPresetsDoc(JSON.parse(raw), classId).teamSplits;
      }
    } catch {
      // ignore storage errors
    }
    return [];
  });
  const [customGroupCount, setCustomGroupCount] = useState('3');

  useEffect(() => {
    if (!classId) return;
    let cancelled = false;
    void Promise.resolve()
      .then(() => {
        if (typeof window !== 'undefined') {
          try {
            const raw = window.localStorage.getItem(`${PRESETS_STORAGE_PREFIX}${classId}`);
            if (raw && !cancelled) {
              const doc = normalizeClassPickerPresetsDoc(JSON.parse(raw), classId);
              setSavedSplits(doc.teamSplits);
            }
          } catch {
            // ignore storage errors
          }
        }
        return classPickerPresetService.getById(classId);
      })
      .then((cloudRaw) => {
        if (cancelled || !cloudRaw) return;
        const doc = normalizeClassPickerPresetsDoc(cloudRaw, classId);
        setSavedSplits(doc.teamSplits);
      })
      .catch(() => {
        // keep cached splits if offline
      });
    return () => {
      cancelled = true;
    };
  }, [classId]);

  const effectiveTargetGroupId = useMemo(() => {
    if (groups.some((g) => g.id === selectedTargetGroupId)) return selectedTargetGroupId;
    return groups[0]?.id || '';
  }, [groups, selectedTargetGroupId]);

  const studentById = useMemo(() => {
    const map = new Map<string, { id: string; name: string; gender: string; studentId?: string }>();
    students.forEach((s) => {
      const id = String(s?.id || '').trim();
      if (!id) return;
      map.set(id, {
        id,
        name: String(s?.fullName || s?.name || 'គ្មានឈ្មោះ').trim(),
        gender: String(s?.gender || '').trim(),
        studentId: s?.studentId,
      });
    });
    return map;
  }, [students]);

  const assignedSet = useMemo(() => {
    const set = new Set<string>();
    groups.forEach((g) => g.memberIds.forEach((id) => set.add(id)));
    return set;
  }, [groups]);

  const unassignedStudents = useMemo(() => {
    const q = unassignedSearch.trim().toLowerCase();
    return students.filter((s) => {
      const id = String(s?.id || '').trim();
      if (!id || assignedSet.has(id)) return false;
      if (!q) return true;
      const nm = String(s?.fullName || s?.name || '').toLowerCase();
      const code = String(s?.studentId || '').toLowerCase();
      return nm.includes(q) || code.includes(q);
    });
  }, [students, assignedSet, unassignedSearch]);

  const handleAddGroup = () => {
    const idx = groups.length;
    const newGrp: TaskGroup = {
      id: `tgrp_${Date.now().toString(36)}_${idx + 1}`,
      name: `ក្រុមទី ${idx + 1}`,
      color: GROUP_THEME_COLORS[idx % GROUP_THEME_COLORS.length],
      memberIds: [],
    };
    const next = [...groups, newGrp];
    onChange(next);
    setSelectedTargetGroupId(newGrp.id);
  };

  const handleDeleteGroup = (groupId: string) => {
    onChange(groups.filter((g) => g.id !== groupId));
  };

  const handleRenameGroup = (groupId: string, nextName: string) => {
    onChange(groups.map((g) => (g.id === groupId ? { ...g, name: nextName } : g)));
  };

  const handleToggleLeader = (groupId: string, studentId: string) => {
    onChange(
      groups.map((g) => {
        if (g.id !== groupId) return g;
        return {
          ...g,
          leaderId: g.leaderId === studentId ? undefined : studentId,
        };
      })
    );
  };

  const handleAutoSplit = (count: number) => {
    const next = autoSplitStudentsIntoTaskGroups(students, count, balanceGenderSplit);
    onChange(next);
    if (next[0]) setSelectedTargetGroupId(next[0].id);
  };

  const handleImportSavedSplit = (split: SavedTeamSplitPreset) => {
    const validIds = new Set(Array.from(studentById.keys()));
    const seen = new Set<string>();
    const next: TaskGroup[] = split.groups.map((g, idx) => {
      const memberIds: string[] = [];
      g.members.forEach((m) => {
        const mid = String(m.id || '').trim();
        if (mid && validIds.has(mid) && !seen.has(mid)) {
          seen.add(mid);
          memberIds.push(mid);
        }
      });
      return {
        id: `tgrp_${Date.now().toString(36)}_${idx + 1}`,
        name: g.name || `ក្រុមទី ${idx + 1}`,
        color: GROUP_THEME_COLORS[idx % GROUP_THEME_COLORS.length],
        memberIds,
      };
    });
    onChange(next);
    if (next[0]) setSelectedTargetGroupId(next[0].id);
  };

  const targetGroupObj = groups.find((g) => g.id === effectiveTargetGroupId) || null;

  return (
    <div
      style={{
        padding: '0.72rem 0.82rem',
        borderRadius: '11px',
        border: '1.5px solid rgba(79, 70, 229, 0.35)',
        background: 'rgba(79, 70, 229, 0.05)',
        display: 'flex',
        flexDirection: 'column',
        gap: '0.65rem',
      }}
    >
      {/* Top Action Bar */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.45rem' }}>
        <div>
          <div style={{ fontSize: '0.8rem', fontWeight: 800, color: 'var(--text-primary)' }}>
            👥 បង្កើតក្រុម និងបន្ថែមសិស្សចូលក្រុម ({groups.length} ក្រុម · រួម {assignedSet.size}/{students.length} នាក់)
          </div>
          <div style={{ fontSize: '0.69rem', color: 'var(--text-secondary)', marginTop: '0.08rem' }}>
            សមាជិកក្នុងក្រុមនីមួយៗទទួលបានពិន្ទុ និងស្ថានភាព Check (✓/✗) រួមដូចគ្នាតាមក្រុម
          </div>
        </div>
        <button
          type="button"
          onClick={handleAddGroup}
          style={{
            padding: '0.34rem 0.68rem',
            borderRadius: '8px',
            border: 'none',
            background: 'linear-gradient(135deg, #4f46e5 0%, #6366f1 100%)',
            color: '#ffffff',
            fontSize: '0.75rem',
            fontWeight: 800,
            cursor: 'pointer',
          }}
        >
          + បន្ថែមក្រុម
        </button>
      </div>

      {/* Quick Auto-Split & Saved Team Splits Import */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '0.35rem',
          padding: '0.48rem 0.6rem',
          borderRadius: '9px',
          border: '1px solid var(--border-color)',
          background: 'var(--card-bg)',
        }}
      >
        <span style={{ fontSize: '0.71rem', fontWeight: 800, color: 'var(--text-secondary)' }}>
          ⚡ ចែកស្វ័យប្រវត្តិ៖
        </span>
        {[2, 3, 4, 5, 6].map((cnt) => (
          <button
            key={cnt}
            type="button"
            disabled={students.length === 0}
            onClick={() => handleAutoSplit(cnt)}
            style={{
              padding: '0.2rem 0.48rem',
              borderRadius: '6px',
              border: '1px solid var(--border-color)',
              background: 'var(--main-bg)',
              color: 'var(--text-primary)',
              fontSize: '0.71rem',
              fontWeight: 800,
              cursor: students.length === 0 ? 'not-allowed' : 'pointer',
            }}
          >
            {cnt} ក្រុម
          </button>
        ))}
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.22rem' }}>
          <input
            type="number"
            min="1"
            max={Math.max(1, students.length)}
            value={customGroupCount}
            onChange={(e) => setCustomGroupCount(e.target.value)}
            style={{
              width: '44px',
              padding: '0.18rem 0.3rem',
              borderRadius: '6px',
              border: '1px solid var(--border-color)',
              background: 'var(--main-bg)',
              color: 'var(--text-primary)',
              fontSize: '0.71rem',
              fontWeight: 700,
              textAlign: 'center',
            }}
          />
          <button
            type="button"
            disabled={students.length === 0}
            onClick={() => handleAutoSplit(Math.max(1, parseInt(customGroupCount, 10) || 2))}
            style={{
              padding: '0.2rem 0.45rem',
              borderRadius: '6px',
              border: '1px solid rgba(79,70,229,0.4)',
              background: 'rgba(79,70,229,0.1)',
              color: '#4338ca',
              fontSize: '0.7rem',
              fontWeight: 800,
              cursor: 'pointer',
            }}
          >
            ចែក
          </button>
        </div>

        <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem', fontSize: '0.7rem', fontWeight: 700, color: 'var(--text-secondary)', cursor: 'pointer', marginLeft: '0.2rem' }}>
          <input
            type="checkbox"
            checked={balanceGenderSplit}
            onChange={(e) => setBalanceGenderSplit(e.target.checked)}
          />
          <span>ស្មើប្រុស/ស្រី</span>
        </label>

        {savedSplits.length > 0 && (
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.28rem', flexWrap: 'wrap', width: '100%', marginTop: '0.22rem', paddingTop: '0.32rem', borderTop: '1px dashed var(--border-color)' }}>
            <span style={{ fontSize: '0.7rem', fontWeight: 800, color: '#047857' }}>
              📥 ទាញក្រុមពី «ចែកក្រុម»៖
            </span>
            {savedSplits.map((sp) => (
              <button
                key={sp.id}
                type="button"
                onClick={() => handleImportSavedSplit(sp)}
                style={{
                  padding: '0.18rem 0.46rem',
                  borderRadius: '999px',
                  border: '1px solid rgba(16, 185, 129, 0.4)',
                  background: 'rgba(16, 185, 129, 0.1)',
                  color: '#047857',
                  fontSize: '0.69rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                {sp.name} ({sp.groups.length} ក្រុម)
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Groups Grid */}
      {groups.length === 0 ? (
        <div
          style={{
            padding: '1rem',
            borderRadius: '9px',
            border: '1px dashed var(--border-color)',
            textAlign: 'center',
            fontSize: '0.76rem',
            color: 'var(--text-secondary)',
            background: 'var(--card-bg)',
          }}
        >
          មិនទាន់មានក្រុមទេ — ចុច <strong>«+ បន្ថែមក្រុម»</strong> ឬជ្រើស <strong>«⚡ ចែកស្វ័យប្រវត្តិ»</strong> ខាងលើ!
        </div>
      ) : (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: isMobile ? '1fr' : 'repeat(auto-fill, minmax(220px, 1fr))',
            gap: '0.5rem',
          }}
        >
          {groups.map((grp, gIdx) => {
            const color = grp.color || GROUP_THEME_COLORS[gIdx % GROUP_THEME_COLORS.length];
            const isTarget = grp.id === effectiveTargetGroupId;
            return (
              <div
                key={grp.id}
                onClick={() => setSelectedTargetGroupId(grp.id)}
                style={{
                  padding: '0.55rem 0.62rem',
                  borderRadius: '10px',
                  border: isTarget ? `2px solid ${color}` : '1px solid var(--border-color)',
                  background: 'var(--card-bg)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.4rem',
                  cursor: 'pointer',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.32rem' }}>
                  <span
                    style={{
                      width: '10px',
                      height: '10px',
                      borderRadius: '50%',
                      background: color,
                      flexShrink: 0,
                    }}
                  />
                  <input
                    type="text"
                    value={grp.name}
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) => handleRenameGroup(grp.id, e.target.value)}
                    style={{
                      flex: 1,
                      minWidth: 0,
                      padding: '0.2rem 0.38rem',
                      borderRadius: '6px',
                      border: '1px solid var(--border-color)',
                      background: 'var(--main-bg)',
                      color: 'var(--text-primary)',
                      fontSize: '0.78rem',
                      fontWeight: 800,
                    }}
                  />
                  <span style={{ fontSize: '0.68rem', fontWeight: 700, color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>
                    {grp.memberIds.length} នាក់
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDeleteGroup(grp.id);
                    }}
                    title="លុបក្រុមនេះ"
                    style={{
                      border: 'none',
                      background: 'rgba(239, 68, 68, 0.12)',
                      color: '#ef4444',
                      borderRadius: '5px',
                      padding: '0.12rem 0.34rem',
                      fontSize: '0.72rem',
                      fontWeight: 800,
                      cursor: 'pointer',
                    }}
                  >
                    ×
                  </button>
                </div>

                {/* Members */}
                {grp.memberIds.length === 0 ? (
                  <div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)', fontStyle: 'italic' }}>
                    {isTarget ? '👈 ចុចឈ្មោះសិស្សខាងក្រោមដើម្បីដាក់ចូលក្រុមនេះ' : 'ចុចលើក្រុមនេះរួចរើសសិស្សខាងក្រោម'}
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.28rem' }}>
                    {grp.memberIds.map((sid) => {
                      const st = studentById.get(sid);
                      const isLeader = grp.leaderId === sid;
                      return (
                        <span
                          key={sid}
                          onClick={(e) => e.stopPropagation()}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.22rem',
                            padding: '0.16rem 0.38rem',
                            borderRadius: '999px',
                            border: `1px solid ${color}55`,
                            background: `${color}14`,
                            color: 'var(--text-primary)',
                            fontSize: '0.71rem',
                            fontWeight: 700,
                          }}
                        >
                          <button
                            type="button"
                            onClick={() => handleToggleLeader(grp.id, sid)}
                            title={isLeader ? 'ដកតំណែងប្រធានក្រុម' : 'ដាក់ជាប្រធានក្រុម'}
                            style={{
                              background: 'none',
                              border: 'none',
                              padding: 0,
                              cursor: 'pointer',
                              fontSize: '0.72rem',
                              opacity: isLeader ? 1 : 0.35,
                            }}
                          >
                            👑
                          </button>
                          <span>{st?.name || sid}</span>
                          <button
                            type="button"
                            onClick={() => onChange(removeStudentFromTaskGroup(groups, grp.id, sid))}
                            title="ដកសិស្សចេញពីក្រុម"
                            style={{
                              background: 'none',
                              border: 'none',
                              padding: '0 0.08rem',
                              cursor: 'pointer',
                              color: '#ef4444',
                              fontWeight: 900,
                              fontSize: '0.74rem',
                            }}
                          >
                            ×
                          </button>
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Unassigned Students Picker Tray */}
      {groups.length > 0 && (
        <div
          style={{
            padding: '0.52rem 0.65rem',
            borderRadius: '9px',
            border: '1px solid var(--border-color)',
            background: 'var(--card-bg)',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.4rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.35rem' }}>
            <span style={{ fontSize: '0.73rem', fontWeight: 800, color: 'var(--text-primary)' }}>
              🧑‍🎓 សិស្សមិនទាន់មានក្រុម ({unassignedStudents.length} នាក់)
              {targetGroupObj ? (
                <span style={{ color: targetGroupObj.color || '#4f46e5', marginLeft: '0.35rem' }}>
                  → បន្ថែមចូល «{targetGroupObj.name}»
                </span>
              ) : null}
            </span>
            {unassignedStudents.length > 6 && (
              <input
                type="text"
                placeholder="ស្វែងរកសិស្ស..."
                value={unassignedSearch}
                onChange={(e) => setUnassignedSearch(e.target.value)}
                style={{
                  width: '145px',
                  padding: '0.2rem 0.45rem',
                  borderRadius: '6px',
                  border: '1px solid var(--border-color)',
                  background: 'var(--main-bg)',
                  color: 'var(--text-primary)',
                  fontSize: '0.72rem',
                }}
              />
            )}
          </div>

          {unassignedStudents.length === 0 ? (
            <div style={{ fontSize: '0.71rem', color: '#059669', fontWeight: 700 }}>
              ✅ សិស្សទាំងអស់ត្រូវបានបញ្ចូលក្នុងក្រុមរួចរាល់!
            </div>
          ) : (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.28rem', maxHeight: '130px', overflowY: 'auto' }}>
              {unassignedStudents.map((st) => {
                const sid = String(st.id || '');
                return (
                  <button
                    key={sid}
                    type="button"
                    disabled={!effectiveTargetGroupId}
                    onClick={() => {
                      if (!effectiveTargetGroupId) return;
                      onChange(assignStudentToTaskGroup(groups, effectiveTargetGroupId, sid));
                    }}
                    style={{
                      padding: '0.2rem 0.5rem',
                      borderRadius: '999px',
                      border: '1px solid var(--border-color)',
                      background: 'var(--main-bg)',
                      color: 'var(--text-primary)',
                      fontSize: '0.72rem',
                      fontWeight: 700,
                      cursor: effectiveTargetGroupId ? 'pointer' : 'not-allowed',
                    }}
                  >
                    + {st.fullName || st.name}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

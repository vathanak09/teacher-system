"use client";

import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { classService } from '@/services/db';
import { AppIcon } from '@/components/AppIcons';
import SearchClearButton from '@/components/SearchClearButton';
import { doesClassBelongToTeacher } from '@/components/dashboard/dashboardMetrics';
import { convertDriveImageLink } from '@/utils/driveLink';
import { useBackClose } from '@/utils/useBackClose';
import type { SwitchTeacherTarget } from '@/utils/roleSwitchSession';

export interface AdminRoleSwitchModalProps {
  isOpen: boolean;
  onClose: () => void;
  teachers: any[];
  actualAdminName: string;
  actualAdminUserId: string;
  ownTeacherProfile: any | null;
  savedDefaultTeacherId: string;
  isSwitchedToTeacher: boolean;
  activeSwitchedTeacherId: string;
  onSelectTeacher: (teacher: SwitchTeacherTarget, setAsDefault: boolean) => void;
  onRestoreAdmin: () => void;
}

export default function AdminRoleSwitchModal({
  isOpen,
  onClose,
  teachers,
  actualAdminName,
  actualAdminUserId,
  ownTeacherProfile,
  savedDefaultTeacherId,
  isSwitchedToTeacher,
  activeSwitchedTeacherId,
  onSelectTeacher,
  onRestoreAdmin,
}: AdminRoleSwitchModalProps) {
  const [classes, setClasses] = useState<any[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [rememberAsDefault, setRememberAsDefault] = useState<boolean>(!savedDefaultTeacherId);

  useBackClose(isOpen, onClose, 'layout:role-switch-modal');

  // Lazy-load class counts only while the modal is open
  useEffect(() => {
    if (!isOpen) return;
    setSearchQuery('');
    setRememberAsDefault(!savedDefaultTeacherId);
    const unsub = classService.subscribeAll(setClasses);
    return () => unsub();
  }, [isOpen, savedDefaultTeacherId]);

  const classCountByTeacherId = useMemo(() => {
    const map = new Map<string, number>();
    if (!isOpen || teachers.length === 0 || classes.length === 0) return map;
    for (const teacher of teachers) {
      const tid = String(teacher?.id || '').trim();
      if (!tid) continue;
      let count = 0;
      for (const cls of classes) {
        if (doesClassBelongToTeacher(cls, teacher)) {
          count += 1;
        }
      }
      map.set(tid, count);
    }
    return map;
  }, [isOpen, teachers, classes]);

  const sortedFilteredTeachers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const ownId = String(ownTeacherProfile?.id || '');
    const filtered = teachers.filter((t) => {
      if (!q) return true;
      const fullName = String(t?.fullName || '').toLowerCase();
      const engName = String(t?.englishName || '').toLowerCase();
      const subj = String(t?.subject || '').toLowerCase();
      const code = String(t?.teacherId || '').toLowerCase();
      return (
        fullName.includes(q) ||
        engName.includes(q) ||
        subj.includes(q) ||
        code.includes(q)
      );
    });

    return [...filtered].sort((a, b) => {
      const aId = String(a?.id || '');
      const bId = String(b?.id || '');
      if (ownId && aId === ownId && bId !== ownId) return -1;
      if (ownId && bId === ownId && aId !== ownId) return 1;

      const aActive = a?.status !== 'ឈប់បង្រៀន';
      const bActive = b?.status !== 'ឈប់បង្រៀន';
      if (aActive !== bActive) return aActive ? -1 : 1;

      const aCount = classCountByTeacherId.get(aId) || 0;
      const bCount = classCountByTeacherId.get(bId) || 0;
      if (aCount !== bCount) return bCount - aCount;

      return String(a?.fullName || '').localeCompare(String(b?.fullName || ''), 'km');
    });
  }, [teachers, searchQuery, ownTeacherProfile, classCountByTeacherId]);

  if (!isOpen || typeof document === 'undefined') return null;

  const ownTeacherId = String(ownTeacherProfile?.id || '');
  const ownClassCount = ownTeacherId ? classCountByTeacherId.get(ownTeacherId) || 0 : 0;

  return createPortal(
    <div
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="ប្តូររបៀបប្រើប្រាស់ Admin ទៅ គ្រូបង្រៀន"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 20050,
        background: 'rgba(15, 23, 42, 0.58)',
        backdropFilter: 'blur(5px)',
        WebkitBackdropFilter: 'blur(5px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '0.85rem',
      }}
    >
      <div
        className="glass-panel animate-fade-in"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: '540px',
          maxHeight: '88dvh',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.85rem',
          padding: '1.15rem',
          background: 'var(--modal-bg, var(--card-bg))',
          border: '1px solid var(--border-color)',
          borderRadius: '18px',
          boxShadow: '0 24px 50px rgba(15, 23, 42, 0.35)',
        }}
      >
        {/* Header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.75rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', minWidth: 0 }}>
            <div
              style={{
                width: '38px',
                height: '38px',
                borderRadius: '12px',
                background: 'linear-gradient(135deg, rgba(139, 92, 246, 0.18), rgba(14, 165, 233, 0.18))',
                border: '1px solid rgba(139, 92, 246, 0.35)',
                color: '#7c3aed',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <AppIcon name="refresh-cw" size={18} />
            </div>
            <div style={{ minWidth: 0 }}>
              <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                ប្តូររបៀបប្រើប្រាស់ (Admin ↔ គ្រូបង្រៀន)
              </h3>
              <p style={{ margin: '0.15rem 0 0 0', fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                ជ្រើសរើសប្រវត្តិរូបគ្រូសម្រាប់ថ្នាក់ផ្ទាល់ខ្លួន ឬសាកល្បងមុខងាររបស់គ្រូណាម្នាក់
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="បិទ"
            style={{
              width: '34px',
              height: '34px',
              borderRadius: '10px',
              border: '1px solid var(--border-color)',
              background: 'var(--bg-secondary)',
              color: 'var(--text-secondary)',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              flexShrink: 0,
            }}
          >
            <AppIcon name="x" size={16} />
          </button>
        </div>

        {/* Highlighted Quick Section: Own Teacher Profile */}
        <div
          style={{
            padding: '0.75rem',
            borderRadius: '13px',
            background: 'color-mix(in srgb, #8b5cf6 9%, var(--bg-secondary))',
            border: '1px solid color-mix(in srgb, #8b5cf6 32%, var(--border-color))',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.55rem',
          }}
        >
          <div style={{ fontSize: '0.76rem', fontWeight: 700, color: '#7c3aed' }}>
            ★ គណនីគ្រូរបស់ខ្ញុំ (សម្រាប់គ្រប់គ្រងថ្នាក់ផ្ទាល់ខ្លួន)
          </div>

          {ownTeacherProfile ? (
            <button
              type="button"
              onClick={() =>
                onSelectTeacher(
                  {
                    id: ownTeacherProfile.id,
                    fullName: ownTeacherProfile.fullName || actualAdminName,
                    linkedUserId: ownTeacherProfile.linkedUserId || actualAdminUserId,
                    photo: ownTeacherProfile.photo,
                  },
                  true
                )
              }
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '0.75rem',
                padding: '0.6rem 0.75rem',
                borderRadius: '10px',
                border:
                  activeSwitchedTeacherId === ownTeacherProfile.id
                    ? '1.5px solid #7c3aed'
                    : '1px solid var(--border-color)',
                background: 'var(--main-bg)',
                color: 'var(--text-primary)',
                cursor: 'pointer',
                textAlign: 'left',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', minWidth: 0 }}>
                {ownTeacherProfile.photo ? (
                  <img
                    src={convertDriveImageLink(ownTeacherProfile.photo)}
                    alt={ownTeacherProfile.fullName || ''}
                    style={{
                      width: '36px',
                      height: '36px',
                      borderRadius: '50%',
                      objectFit: 'cover',
                      flexShrink: 0,
                    }}
                  />
                ) : (
                  <div
                    style={{
                      width: '36px',
                      height: '36px',
                      borderRadius: '50%',
                      background: 'linear-gradient(135deg, #8b5cf6, #6366f1)',
                      color: '#ffffff',
                      fontWeight: 700,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    {(ownTeacherProfile.fullName || actualAdminName || 'T').charAt(0).toUpperCase()}
                  </div>
                )}
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 700, fontSize: '0.9rem', display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                    <span>{ownTeacherProfile.fullName}</span>
                    <span
                      style={{
                        fontSize: '0.68rem',
                        fontWeight: 700,
                        padding: '0.1rem 0.45rem',
                        borderRadius: '999px',
                        background: 'rgba(139, 92, 246, 0.14)',
                        color: '#7c3aed',
                      }}
                    >
                      ប្រវត្តិរូបខ្ញុំ
                    </span>
                  </div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                    {ownTeacherProfile.subject || 'គ្រូបង្រៀន'} · {ownClassCount} ថ្នាក់
                  </div>
                </div>
              </div>

              <span
                style={{
                  fontSize: '0.76rem',
                  fontWeight: 700,
                  padding: '0.32rem 0.7rem',
                  borderRadius: '8px',
                  background: '#7c3aed',
                  color: '#ffffff',
                  whiteSpace: 'nowrap',
                  flexShrink: 0,
                }}
              >
                {activeSwitchedTeacherId === ownTeacherProfile.id ? '✓ កំពុងប្រើ' : 'ប្តូរចូល'}
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onSelectTeacher(null, false)}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '0.75rem',
                padding: '0.58rem 0.75rem',
                borderRadius: '10px',
                border:
                  activeSwitchedTeacherId === '__self__'
                    ? '1.5px solid #7c3aed'
                    : '1px solid var(--border-color)',
                background: 'var(--main-bg)',
                color: 'var(--text-primary)',
                cursor: 'pointer',
                textAlign: 'left',
              }}
            >
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 700, fontSize: '0.86rem' }}>
                  ប្រើគណនីខ្ញុំផ្ទាល់ជាគ្រូ ({actualAdminName || 'Admin'})
                </div>
                <div style={{ fontSize: '0.73rem', color: 'var(--text-secondary)' }}>
                  គន្លឹះ៖ ចូល «ព័ត៌មានគ្រូ» → កែប្រែប្រវត្តិរូបរបស់អ្នក រួចភ្ជាប់ «គណនីចូលប្រព័ន្ធ» ឬធីក «ចងចាំ» ខាងក្រោម
                </div>
              </div>
              <span
                style={{
                  fontSize: '0.75rem',
                  fontWeight: 700,
                  padding: '0.3rem 0.65rem',
                  borderRadius: '8px',
                  background: '#7c3aed',
                  color: '#ffffff',
                  whiteSpace: 'nowrap',
                  flexShrink: 0,
                }}
              >
                {activeSwitchedTeacherId === '__self__' ? '✓ កំពុងប្រើ' : 'សាកល្បង'}
              </span>
            </button>
          )}
        </div>

        {/* Search & Remember Default Toggle */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
          <div style={{ position: 'relative' }}>
            <input
              type="text"
              className="input-field"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ស្វែងរកឈ្មោះគ្រូ អត្តលេខ ឬមុខវិជ្ជា..."
              style={{ paddingRight: '2.1rem', background: 'var(--main-bg)' }}
            />
            <SearchClearButton
              visible={Boolean(searchQuery)}
              onClear={() => setSearchQuery('')}
              title="សម្អាត"
            />
          </div>

          <label
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.45rem',
              fontSize: '0.78rem',
              color: 'var(--text-secondary)',
              cursor: 'pointer',
              userSelect: 'none',
            }}
          >
            <input
              type="checkbox"
              checked={rememberAsDefault}
              onChange={(e) => setRememberAsDefault(e.target.checked)}
            />
            <span>ចងចាំគ្រូដែលជ្រើសជាលំនាំដើមសម្រាប់ចុចប្តូររហ័សលើកក្រោយ</span>
          </label>
        </div>

        {/* All Teachers List */}
        <div
          style={{
            flex: 1,
            minHeight: '140px',
            maxHeight: '300px',
            overflowY: 'auto',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.42rem',
            paddingRight: '0.2rem',
          }}
        >
          {sortedFilteredTeachers.length === 0 ? (
            <div
              style={{
                padding: '1.5rem',
                textAlign: 'center',
                color: 'var(--text-secondary)',
                fontSize: '0.85rem',
              }}
            >
              មិនមានគ្រូបង្រៀនត្រូវនឹងការស្វែងរកទេ។
            </div>
          ) : (
            sortedFilteredTeachers.map((teacher) => {
              const tid = String(teacher?.id || '');
              const isCurrent = isSwitchedToTeacher && activeSwitchedTeacherId === tid;
              const isDefault = Boolean(savedDefaultTeacherId && savedDefaultTeacherId === tid);
              const isOwn = Boolean(ownTeacherId && ownTeacherId === tid);
              const isInactive = teacher?.status === 'ឈប់បង្រៀន';
              const classCount = classCountByTeacherId.get(tid) || 0;

              return (
                <button
                  key={tid}
                  type="button"
                  onClick={() =>
                    onSelectTeacher(
                      {
                        id: tid,
                        fullName: teacher.fullName || 'គ្រូបង្រៀន',
                        linkedUserId: teacher.linkedUserId,
                        photo: teacher.photo,
                      },
                      rememberAsDefault
                    )
                  }
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '0.65rem',
                    padding: '0.52rem 0.7rem',
                    borderRadius: '10px',
                    border: isCurrent
                      ? '1.5px solid #0284c7'
                      : '1px solid var(--border-color)',
                    background: isCurrent
                      ? 'color-mix(in srgb, #0ea5e9 10%, var(--main-bg))'
                      : 'var(--bg-secondary)',
                    color: 'var(--text-primary)',
                    cursor: 'pointer',
                    textAlign: 'left',
                    opacity: isInactive ? 0.65 : 1,
                    transition: 'border-color 0.15s, background 0.15s',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', minWidth: 0 }}>
                    {teacher.photo ? (
                      <img
                        src={convertDriveImageLink(teacher.photo)}
                        alt={teacher.fullName || ''}
                        style={{
                          width: '32px',
                          height: '32px',
                          borderRadius: '50%',
                          objectFit: 'cover',
                          flexShrink: 0,
                        }}
                      />
                    ) : (
                      <div
                        style={{
                          width: '32px',
                          height: '32px',
                          borderRadius: '50%',
                          background: 'color-mix(in srgb, var(--accent-primary) 18%, var(--card-bg))',
                          color: 'var(--accent-primary)',
                          fontWeight: 700,
                          fontSize: '0.82rem',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0,
                        }}
                      >
                        {(teacher.fullName || 'T').charAt(0).toUpperCase()}
                      </div>
                    )}
                    <div style={{ minWidth: 0 }}>
                      <div
                        style={{
                          fontWeight: 600,
                          fontSize: '0.86rem',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '0.35rem',
                          flexWrap: 'wrap',
                        }}
                      >
                        <span>{teacher.fullName || 'គ្រូបង្រៀន'}</span>
                        {isOwn && (
                          <span
                            style={{
                              fontSize: '0.65rem',
                              fontWeight: 700,
                              padding: '0.08rem 0.38rem',
                              borderRadius: '999px',
                              background: 'rgba(139, 92, 246, 0.14)',
                              color: '#7c3aed',
                            }}
                          >
                            ខ្ញុំ
                          </span>
                        )}
                        {isDefault && (
                          <span
                            style={{
                              fontSize: '0.65rem',
                              fontWeight: 700,
                              padding: '0.08rem 0.38rem',
                              borderRadius: '999px',
                              background: 'rgba(16, 185, 129, 0.14)',
                              color: '#059669',
                            }}
                          >
                            លំនាំដើម
                          </span>
                        )}
                        {isInactive && (
                          <span
                            style={{
                              fontSize: '0.65rem',
                              fontWeight: 700,
                              padding: '0.08rem 0.38rem',
                              borderRadius: '999px',
                              background: 'rgba(239, 68, 68, 0.12)',
                              color: '#ef4444',
                            }}
                          >
                            ឈប់បង្រៀន
                          </span>
                        )}
                      </div>
                      <div style={{ fontSize: '0.73rem', color: 'var(--text-secondary)' }}>
                        {teacher.teacherId ? `${teacher.teacherId} · ` : ''}
                        {teacher.subject || 'ទូទៅ'}
                      </div>
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexShrink: 0 }}>
                    <span
                      style={{
                        fontSize: '0.72rem',
                        fontWeight: 700,
                        padding: '0.16rem 0.48rem',
                        borderRadius: '999px',
                        background:
                          classCount > 0
                            ? 'rgba(14, 165, 233, 0.12)'
                            : 'color-mix(in srgb, var(--text-secondary) 12%, transparent)',
                        color: classCount > 0 ? '#0284c7' : 'var(--text-secondary)',
                      }}
                    >
                      {classCount} ថ្នាក់
                    </span>
                    {isCurrent && (
                      <span
                        style={{
                          fontSize: '0.72rem',
                          fontWeight: 700,
                          color: '#0284c7',
                        }}
                      >
                        ✓
                      </span>
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: isSwitchedToTeacher ? 'space-between' : 'flex-end',
            gap: '0.65rem',
            paddingTop: '0.45rem',
            borderTop: '1px solid var(--border-color)',
          }}
        >
          {isSwitchedToTeacher && (
            <button
              type="button"
              onClick={onRestoreAdmin}
              style={{
                padding: '0.5rem 0.95rem',
                borderRadius: '10px',
                border: 'none',
                background: 'linear-gradient(135deg, #f59e0b, #ea580c)',
                color: '#ffffff',
                fontWeight: 700,
                fontSize: '0.84rem',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem',
              }}
            >
              <AppIcon name="user-check" size={15} />
              <span>ត្រឡប់ទៅជា Admin</span>
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="btn btn-outline"
            style={{ padding: '0.48rem 1rem' }}
          >
            បិទ
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}

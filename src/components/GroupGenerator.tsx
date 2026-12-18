"use client";
import React, { useMemo, useState } from 'react';
import CustomSelectDropdown from '@/components/CustomSelectDropdown';
import { AppIcon } from '@/components/AppIcons';
import {
  generateBalancedGroups,
  type PickerStudentEntry,
} from './classes/classStudentPickerModel';

interface GroupGeneratorProps {
  items?: string[];
  entries?: PickerStudentEntry[];
  hidePhotos?: boolean;
}

const GROUP_COLORS = [
  '#EF4444',
  '#0EA5E9',
  '#10B981',
  '#8B5CF6',
  '#F59E0B',
  '#EC4899',
  '#14B8A6',
  '#6366F1',
  '#F97316',
  '#22C55E',
];

const QUICK_GROUP_COUNTS = [2, 3, 4, 5, 6];

const GroupGenerator: React.FC<GroupGeneratorProps> = ({
  items,
  entries,
  hidePhotos = false,
}) => {
  const [numGroups, setNumGroups] = useState<number>(2);
  const [balanceGender, setBalanceGender] = useState<boolean>(true);
  const [groups, setGroups] = useState<PickerStudentEntry[][]>([]);
  const [isGenerating, setIsGenerating] = useState(false);

  const resolvedEntries = useMemo<PickerStudentEntry[]>(() => {
    if (entries && entries.length > 0) return entries;
    return (items || []).map((label, idx) => ({
      id: `grp_${idx}_${label}`,
      name: label,
      displayName: label,
      gender: label.includes('(ប)') ? 'male' : label.includes('(ស)') ? 'female' : 'unknown',
      photoUrl: null,
      todayAttendance: '',
    }));
  }, [entries, items]);

  const hasGenderInfo = useMemo(
    () => resolvedEntries.some((e) => e.gender === 'male' || e.gender === 'female'),
    [resolvedEntries]
  );

  const generateGroups = () => {
    if (resolvedEntries.length === 0) return;
    setIsGenerating(true);

    setTimeout(() => {
      const nextGroups = generateBalancedGroups(
        resolvedEntries,
        numGroups,
        balanceGender && hasGenderInfo
      );
      setGroups(nextGroups);
      setIsGenerating(false);
    }, 550);
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text).then(() => {
      const el = document.getElementById('copy-feedback');
      if (el) {
        el.style.opacity = '1';
        setTimeout(() => {
          el.style.opacity = '0';
        }, 2000);
      }
    });
  };

  const copyGroup = (groupIndex: number) => {
    const groupName = `ក្រុមទី ${groupIndex + 1}`;
    const members = groups[groupIndex].map((m, i) => `${i + 1}. ${m.displayName}`).join('\n');
    copyToClipboard(`${groupName} (${groups[groupIndex].length} នាក់):\n${members}`);
  };

  const copyAllGroups = () => {
    const text = groups
      .map(
        (g, i) =>
          `ក្រុមទី ${i + 1} (${g.length} នាក់):\n${g.map((m, idx) => `${idx + 1}. ${m.displayName}`).join('\n')}`
      )
      .join('\n\n');
    copyToClipboard(text);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      {/* Configuration Area */}
      <div
        style={{
          background: 'var(--panel-bg)',
          padding: '1.15rem',
          borderRadius: '16px',
          border: '1px solid var(--border-color)',
          marginBottom: '1.25rem',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.9rem',
        }}
      >
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: '0.85rem',
            alignItems: 'flex-end',
            justifyContent: 'space-between',
          }}
        >
          <div style={{ flex: '1 1 240px' }}>
            <label
              style={{
                display: 'block',
                marginBottom: '0.45rem',
                fontWeight: 700,
                fontSize: '0.88rem',
                color: 'var(--text-secondary)',
              }}
            >
              ចំនួនក្រុម ({resolvedEntries.length} សិស្ស)
            </label>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={() => setNumGroups((n) => Math.max(1, n - 1))}
                className="btn"
                style={{
                  width: '38px',
                  height: '38px',
                  padding: 0,
                  fontSize: '1.2rem',
                  borderRadius: '8px',
                  border: '1px solid var(--border-color)',
                  background: 'var(--main-bg)',
                  color: 'var(--text-primary)',
                }}
              >
                -
              </button>
              <input
                type="number"
                min="1"
                max={resolvedEntries.length || 1}
                value={numGroups}
                onChange={(e) => setNumGroups(Math.max(1, parseInt(e.target.value, 10) || 1))}
                className="input-field"
                style={{
                  width: '66px',
                  textAlign: 'center',
                  padding: '0.48rem',
                  borderRadius: '10px',
                  border: '1px solid var(--border-color)',
                  background: 'var(--main-bg)',
                  color: 'var(--text-primary)',
                  fontWeight: 700,
                }}
              />
              <button
                type="button"
                onClick={() => setNumGroups((n) => Math.min(resolvedEntries.length || 1, n + 1))}
                className="btn"
                style={{
                  width: '38px',
                  height: '38px',
                  padding: 0,
                  fontSize: '1.2rem',
                  borderRadius: '8px',
                  border: '1px solid var(--border-color)',
                  background: 'var(--main-bg)',
                  color: 'var(--text-primary)',
                }}
              >
                +
              </button>

              <div style={{ display: 'inline-flex', gap: '0.28rem', marginLeft: '0.2rem' }}>
                {QUICK_GROUP_COUNTS.map((cnt) => (
                  <button
                    key={cnt}
                    type="button"
                    onClick={() => setNumGroups(Math.min(Math.max(1, resolvedEntries.length), cnt))}
                    style={{
                      padding: '0.32rem 0.58rem',
                      borderRadius: '8px',
                      border:
                        numGroups === cnt
                          ? '1.5px solid var(--primary-color)'
                          : '1px solid var(--border-color)',
                      background:
                        numGroups === cnt
                          ? 'color-mix(in srgb, var(--primary-color) 14%, var(--main-bg))'
                          : 'var(--main-bg)',
                      color: numGroups === cnt ? 'var(--primary-color)' : 'var(--text-secondary)',
                      fontWeight: 700,
                      fontSize: '0.82rem',
                      cursor: 'pointer',
                    }}
                  >
                    {cnt}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <button
            type="button"
            className="btn btn-primary"
            onClick={generateGroups}
            disabled={isGenerating || resolvedEntries.length === 0}
            style={{
              padding: '0.7rem 1.6rem',
              height: '46px',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.5rem',
              whiteSpace: 'nowrap',
              fontWeight: 800,
              borderRadius: '12px',
            }}
          >
            {isGenerating ? (
              <span
                className="spinner"
                style={{
                  width: '18px',
                  height: '18px',
                  border: '3px solid rgba(255,255,255,0.3)',
                  borderTop: '3px solid white',
                  borderRadius: '50%',
                  animation: 'spin 1s linear infinite',
                }}
              />
            ) : (
              <>
                <AppIcon name="users" size={18} />
                <span>បង្កើតក្រុម</span>
              </>
            )}
          </button>
        </div>

        {/* Balance Gender Checkbox */}
        <label
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.5rem',
            cursor: 'pointer',
            fontSize: '0.88rem',
            fontWeight: 600,
            color: 'var(--text-primary)',
            userSelect: 'none',
          }}
        >
          <input
            type="checkbox"
            checked={balanceGender}
            onChange={(e) => setBalanceGender(e.target.checked)}
          />
          <span>ចែកប្រុស/ស្រីស្មើតាមក្រុម (Balance gender)</span>
        </label>
      </div>

      {resolvedEntries.length === 0 && (
        <div
          style={{
            textAlign: 'center',
            padding: '2.5rem',
            color: 'var(--text-secondary)',
            background: 'var(--panel-bg)',
            borderRadius: '16px',
            border: '1px solid var(--border-color)',
          }}
        >
          សូមជ្រើសរើសបញ្ជីសិស្សរង់ចាំ ដើម្បីបែងចែកក្រុម
        </div>
      )}

      {/* Results Area */}
      {groups.length > 0 && !isGenerating && (
        <div className="animate-fade-in" style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '0.65rem',
              marginBottom: '1rem',
            }}
          >
            <h3 style={{ margin: 0, color: 'var(--text-primary)', fontSize: '1.08rem' }}>
              លទ្ធផលនៃការបែងចែក៖ {groups.length} ក្រុម
            </h3>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <span
                id="copy-feedback"
                style={{
                  opacity: 0,
                  transition: 'opacity 0.2s',
                  color: 'var(--success, #10b981)',
                  fontSize: '0.86rem',
                  fontWeight: 700,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.25rem',
                }}
              >
                <span>បានចម្លង</span>
                <AppIcon name="check" size={14} strokeWidth={2.8} />
              </span>
              <CustomSelectDropdown
                value=""
                resetOnSelect
                searchable={groups.length > 6}
                placeholder="ចម្លងអត្ថបទ..."
                menuMinWidth={190}
                style={{
                  width: 'auto',
                  minWidth: '150px',
                  padding: '0.42rem 0.72rem',
                  background: 'var(--card-bg)',
                }}
                onChange={(val) => {
                  if (val === 'all') copyAllGroups();
                  else if (val !== '') copyGroup(Number(val));
                }}
                options={[
                  { value: 'all', label: 'ចម្លងទាំងអស់ (Copy All)' },
                  ...groups.map((_, idx) => ({ value: String(idx), label: `ចម្លង ក្រុមទី ${idx + 1}` })),
                ]}
              />
            </div>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(235px, 1fr))',
              gap: '1rem',
              alignItems: 'start',
            }}
          >
            {groups.map((group, index) => {
              const color = GROUP_COLORS[index % GROUP_COLORS.length];
              const maleCount = group.filter((m) => m.gender === 'male').length;
              const femaleCount = group.filter((m) => m.gender === 'female').length;
              return (
                <div
                  key={index}
                  className="glass-panel"
                  style={{
                    padding: '1.1rem',
                    borderRadius: '16px',
                    background: 'var(--card-bg)',
                    border: '1px solid var(--border-color)',
                    borderTop: `4px solid ${color}`,
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      borderBottom: '1px solid var(--border-color)',
                      paddingBottom: '0.7rem',
                      marginBottom: '0.75rem',
                      gap: '0.5rem',
                    }}
                  >
                    <h4
                      style={{
                        margin: 0,
                        color,
                        fontSize: '1.08rem',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.45rem',
                      }}
                    >
                      <span
                        style={{
                          background: `${color}20`,
                          width: '28px',
                          height: '28px',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          borderRadius: '8px',
                          fontWeight: 800,
                        }}
                      >
                        {index + 1}
                      </span>
                      ក្រុមទី {index + 1}
                    </h4>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                      <span
                        style={{
                          fontSize: '0.76rem',
                          fontWeight: 700,
                          color: 'var(--text-secondary)',
                          background: 'var(--panel-bg)',
                          padding: '0.18rem 0.5rem',
                          borderRadius: '999px',
                          border: '1px solid var(--border-color)',
                        }}
                      >
                        {group.length} នាក់
                        {hasGenderInfo ? ` • ប:${maleCount} ស:${femaleCount}` : ''}
                      </span>
                      <button
                        type="button"
                        onClick={() => copyGroup(index)}
                        title="ចម្លងក្រុមនេះ"
                        style={{
                          background: 'transparent',
                          border: 'none',
                          color: 'var(--text-secondary)',
                          cursor: 'pointer',
                          padding: '0.2rem',
                          display: 'inline-flex',
                        }}
                      >
                        <AppIcon name="copy" size={14} />
                      </button>
                    </div>
                  </div>

                  <ul
                    style={{
                      listStyle: 'none',
                      margin: 0,
                      padding: 0,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '0.4rem',
                    }}
                  >
                    {group.map((member, mIdx) => (
                      <li
                        key={member.id}
                        style={{
                          padding: '0.42rem 0.65rem',
                          background: 'var(--main-bg)',
                          borderRadius: '9px',
                          border: '1px solid var(--border-color)',
                          fontSize: '0.9rem',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '0.55rem',
                          color: 'var(--text-primary)',
                        }}
                      >
                        {!hidePhotos && member.photoUrl ? (
                          <img
                            src={member.photoUrl}
                            alt={member.name}
                            style={{
                              width: '24px',
                              height: '24px',
                              borderRadius: '50%',
                              objectFit: 'cover',
                              border: `1.5px solid ${color}`,
                              flexShrink: 0,
                            }}
                          />
                        ) : (
                          <span
                            style={{
                              fontSize: '0.72rem',
                              fontWeight: 700,
                              color,
                              minWidth: '18px',
                              textAlign: 'center',
                            }}
                          >
                            {mIdx + 1}.
                          </span>
                        )}
                        <span style={{ flex: 1, fontWeight: 600 }}>{member.displayName}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <style>{`
        @keyframes spin { 100% { transform: rotate(360deg); } }
      `}</style>
    </div>
  );
};

export default GroupGenerator;

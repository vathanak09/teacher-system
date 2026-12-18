"use client";
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { playRunningSound, playTadaSound, playTickSound } from '@/utils/audioUtils';
import CustomSelectDropdown from '@/components/CustomSelectDropdown';
import { AppIcon } from '@/components/AppIcons';
import type { PickerStudentEntry, RaceThemeId } from './classes/classStudentPickerModel';

interface RaceVisualizerProps {
  items?: string[];
  entries?: PickerStudentEntry[];
  hidePhotos?: boolean;
  compactLandscape?: boolean;
  stageHeightPx?: number;
  onWinner?: (winner: string) => void;
  onWinnerEntry?: (entry: PickerStudentEntry) => void;
  raceType?: RaceThemeId;
  showThemeSelector?: boolean;
}

const RACER_COLORS = [
  '#EF4444',
  '#0EA5E9',
  '#10B981',
  '#F59E0B',
  '#8B5CF6',
  '#EC4899',
  '#14B8A6',
  '#6366F1',
  '#F97316',
  '#84CC16',
  '#06B6D4',
  '#E11D48',
  '#A855F7',
  '#22C55E',
  '#3B82F6',
];

const RACE_THEMES: Array<{
  id: RaceThemeId;
  label: string;
  startLabel: string;
  badgeColor: string;
}> = [
  { id: 'running', label: 'រត់ប្រណាំង', startLabel: 'ចាប់ផ្តើមរត់ប្រណាំង', badgeColor: '#ea580c' },
  { id: 'bicycle', label: 'ប្រណាំងកង់', startLabel: 'ចាប់ផ្តើមប្រណាំងកង់', badgeColor: '#10b981' },
  { id: 'car', label: 'ប្រណាំងឡាន', startLabel: 'ចាប់ផ្តើមប្រណាំងឡាន', badgeColor: '#ef4444' },
  { id: 'boat', label: 'ប្រណាំងទូក', startLabel: 'ចាប់ផ្តើមប្រណាំងទូក', badgeColor: '#0284c7' },
  { id: 'rocket', label: 'ប្រណាំងរ៉ុក្កែត', startLabel: 'បាញ់បង្ហោះរ៉ុក្កែត', badgeColor: '#6366f1' },
];

function buildEvenLaneOrder(count: number): number[] {
  const lanes = Array.from({ length: count }, (_, idx) => idx);
  for (let i = lanes.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [lanes[i], lanes[j]] = [lanes[j], lanes[i]];
  }
  return lanes.map((laneIdx) => {
    const pct = ((laneIdx + 0.5) / Math.max(1, count)) * 80 + 10;
    return Number(pct.toFixed(2));
  });
}

function RacerSprite({
  theme,
  color,
  isRacing,
  isWinner,
}: {
  theme: RaceThemeId;
  color: string;
  isRacing: boolean;
  isWinner: boolean;
}) {
  if (theme === 'running') {
    return (
      <svg width="40" height="36" viewBox="0 0 40 36" style={{ overflow: 'visible', filter: 'drop-shadow(0 2px 3px rgba(0,0,0,0.3))' }}>
        {isRacing && (
          <g opacity="0.65">
            <circle cx="4" cy="28" r="2.2" fill="#fed7aa" />
            <circle cx="9" cy="31" r="1.5" fill="#fed7aa" />
          </g>
        )}
        {/* Runner head & headband */}
        <circle cx="24" cy="8" r="4.6" fill="#fde68a" stroke="#1e293b" strokeWidth="1.2" />
        <rect x="20" y="5.5" width="8.5" height="2.2" rx="1" fill={color} />
        {/* Leaning torso */}
        <path d="M22 13 L18 22 L23 23 L26 14 Z" fill={color} stroke="#0f172a" strokeWidth="1" />
        {/* Animated legs */}
        <g style={{ transformOrigin: '20px 22px', animation: isRacing ? 'raceLegA 0.24s infinite alternate ease-in-out' : undefined }}>
          <path d="M20 22 L27 28 L29 33" stroke="#1e293b" strokeWidth="3" strokeLinecap="round" fill="none" />
          <ellipse cx="30" cy="33.5" rx="3" ry="1.5" fill="#ffffff" />
        </g>
        <g style={{ transformOrigin: '20px 22px', animation: isRacing ? 'raceLegB 0.24s infinite alternate ease-in-out' : undefined }}>
          <path d="M20 22 L13 27 L10 32" stroke="#334155" strokeWidth="3" strokeLinecap="round" fill="none" />
          <ellipse cx="9.5" cy="32.5" rx="3" ry="1.5" fill="#ffffff" />
        </g>
        {/* Arm */}
        <g style={{ transformOrigin: '23px 15px', animation: isRacing ? 'raceArmSwing 0.24s infinite alternate ease-in-out' : undefined }}>
          <path d="M23 15 L29 18 L31 15" stroke="#fde68a" strokeWidth="2.5" strokeLinecap="round" fill="none" />
        </g>
        {isWinner && <text x="20" y="2" fontSize="11">👑</text>}
      </svg>
    );
  }

  if (theme === 'bicycle') {
    return (
      <svg width="46" height="36" viewBox="0 0 46 36" style={{ overflow: 'visible', filter: 'drop-shadow(0 2px 3px rgba(0,0,0,0.32))' }}>
        {isRacing && (
          <g stroke="rgba(255,255,255,0.7)" strokeWidth="1.5" strokeLinecap="round">
            <line x1="-2" y1="16" x2="6" y2="16" />
            <line x1="1" y1="22" x2="8" y2="22" />
          </g>
        )}
        {/* Back wheel */}
        <g style={{ transformOrigin: '13px 27px', animation: isRacing ? 'raceWheelSpin 0.28s linear infinite' : undefined }}>
          <circle cx="13" cy="27" r="6.5" fill="none" stroke="#0f172a" strokeWidth="2.2" />
          <line x1="13" y1="20.5" x2="13" y2="33.5" stroke="#cbd5e1" strokeWidth="1" />
          <line x1="6.5" y1="27" x2="19.5" y2="27" stroke="#cbd5e1" strokeWidth="1" />
        </g>
        {/* Front wheel */}
        <g style={{ transformOrigin: '34px 27px', animation: isRacing ? 'raceWheelSpin 0.28s linear infinite' : undefined }}>
          <circle cx="34" cy="27" r="6.5" fill="none" stroke="#0f172a" strokeWidth="2.2" />
          <line x1="34" y1="20.5" x2="34" y2="33.5" stroke="#cbd5e1" strokeWidth="1" />
          <line x1="27.5" y1="27" x2="40.5" y2="27" stroke="#cbd5e1" strokeWidth="1" />
        </g>
        {/* Frame */}
        <path d="M13 27 L22 27 L28 19 L19 19 Z" fill="none" stroke={color} strokeWidth="2.5" strokeLinejoin="round" />
        <path d="M28 16 L34 27" stroke={color} strokeWidth="2.4" strokeLinecap="round" />
        <path d="M26 16 L31 15" stroke="#0f172a" strokeWidth="2" strokeLinecap="round" />
        {/* Cyclist */}
        <path d="M19 19 L25 11 L30 15" stroke={color} strokeWidth="3.2" strokeLinecap="round" fill="none" />
        <circle cx="28" cy="7.5" r="4" fill="#fde68a" />
        <path d="M24 7 C24 3.5, 32 3.5, 32.5 7 Z" fill={color} stroke="#ffffff" strokeWidth="0.9" />
        {isWinner && <text x="23" y="2" fontSize="11">👑</text>}
      </svg>
    );
  }

  if (theme === 'car') {
    return (
      <svg width="50" height="32" viewBox="0 0 50 32" style={{ overflow: 'visible', filter: 'drop-shadow(0 3px 4px rgba(0,0,0,0.4))' }}>
        {/* Exhaust flame */}
        {isRacing && (
          <path
            d="M4 19 L-4 17 L0 20 L-5 22 L4 22 Z"
            fill="#fb923c"
            style={{ animation: 'raceRocketFlame 0.14s infinite alternate' }}
          />
        )}
        {/* Rear wing */}
        <rect x="4" y="9" width="6" height="4" rx="1" fill="#0f172a" />
        {/* Car body */}
        <path d="M6 16 L14 14 L22 9 L35 12 L45 16 L45 23 L6 23 Z" fill={color} stroke="#ffffff" strokeWidth="1.2" strokeLinejoin="round" />
        {/* Windshield & helmet */}
        <path d="M22 10.5 L31 12.5 L31 15.5 L20 15.5 Z" fill="#e0f2fe" />
        <circle cx="25" cy="13.5" r="2.2" fill="#facc15" />
        {/* Wheels */}
        <g style={{ transformOrigin: '14px 24px', animation: isRacing ? 'raceWheelSpin 0.2s linear infinite' : undefined }}>
          <circle cx="14" cy="24" r="5" fill="#0f172a" stroke="#94a3b8" strokeWidth="1.5" />
          <circle cx="14" cy="24" r="2" fill="#e2e8f0" />
        </g>
        <g style={{ transformOrigin: '37px 24px', animation: isRacing ? 'raceWheelSpin 0.2s linear infinite' : undefined }}>
          <circle cx="37" cy="24" r="5" fill="#0f172a" stroke="#94a3b8" strokeWidth="1.5" />
          <circle cx="37" cy="24" r="2" fill="#e2e8f0" />
        </g>
        {isWinner && <text x="20" y="6" fontSize="11">🏆</text>}
      </svg>
    );
  }

  if (theme === 'boat') {
    return (
      <svg
        width="48"
        height="34"
        viewBox="0 0 48 34"
        style={{
          overflow: 'visible',
          filter: 'drop-shadow(0 2px 3px rgba(0,0,0,0.28))',
          animation: isRacing ? 'raceBoatBob 0.4s infinite alternate ease-in-out' : undefined,
        }}
      >
        {/* Water splash trailing wake */}
        {isRacing && (
          <path d="M0 25 Q4 21 8 25 Q11 28 15 24" stroke="#e0f2fe" strokeWidth="2.2" fill="none" strokeLinecap="round" />
        )}
        {/* Hull */}
        <path d="M7 18 L39 18 L45 14 L40 25 L10 25 Z" fill={color} stroke="#ffffff" strokeWidth="1.4" strokeLinejoin="round" />
        {/* Cabin / Rower */}
        <path d="M18 18 L22 11 L30 11 L33 18 Z" fill="#ffffff" opacity="0.92" />
        <circle cx="25" cy="9" r="3" fill="#fde68a" stroke="#0f172a" strokeWidth="0.9" />
        {/* Wave ripple below boat */}
        <path d="M5 27 Q14 29 24 27 T44 27" stroke="#bae6fd" strokeWidth="2" fill="none" strokeLinecap="round" />
        {isWinner && <text x="20" y="5" fontSize="11">👑</text>}
      </svg>
    );
  }

  // Space Rocket theme
  return (
    <svg width="48" height="32" viewBox="0 0 48 32" style={{ overflow: 'visible', filter: 'drop-shadow(0 0 8px rgba(251, 146, 60, 0.55))' }}>
      {/* Plasma Flame */}
      <path
        d={isRacing ? 'M9 12 L-4 16 L9 20 Z' : 'M9 14 L4 16 L9 18 Z'}
        fill="#f97316"
        style={{ animation: isRacing ? 'raceRocketFlame 0.12s infinite alternate' : undefined }}
      />
      <path d={isRacing ? 'M9 14 L1 16 L9 18 Z' : 'M9 15 L6 16 L9 17 Z'} fill="#fde047" />
      {/* Fins */}
      <path d="M12 10 L7 5 L18 10 Z" fill="#ef4444" />
      <path d="M12 22 L7 27 L18 22 Z" fill="#ef4444" />
      {/* Rocket Fuselage */}
      <path d="M10 10 L32 10 C39 10 44 16 44 16 C44 16 39 22 32 22 L10 22 Z" fill={color} stroke="#ffffff" strokeWidth="1.4" />
      {/* Nose cone */}
      <path d="M33 10.2 C39 10.8 44 16 44 16 C44 16 39 21.2 33 21.8 Z" fill="#ffffff" opacity="0.3" />
      {/* Window */}
      <circle cx="26" cy="16" r="3.8" fill="#bae6fd" stroke="#0f172a" strokeWidth="1.3" />
      {isWinner && <text x="20" y="6" fontSize="11">🌟</text>}
    </svg>
  );
}

const RaceVisualizer: React.FC<RaceVisualizerProps> = ({
  items,
  entries,
  hidePhotos = false,
  compactLandscape = false,
  stageHeightPx,
  onWinner,
  onWinnerEntry,
  raceType = 'running',
  showThemeSelector = true,
}) => {
  const [userPickedTheme, setUserPickedTheme] = useState<RaceThemeId | null>(null);
  const selectedTheme: RaceThemeId = showThemeSelector && userPickedTheme ? userPickedTheme : raceType;
  const [raceState, setRaceState] = useState<'idle' | 'countdown' | 'racingPhase1' | 'racingPhase2' | 'finished'>('idle');
  const [countdownLabel, setCountdownLabel] = useState<string>('');
  const [useCountdown, setUseCountdown] = useState<boolean>(true);
  const [durations, setDurations] = useState<number[]>([]);
  const [easings, setEasings] = useState<string[]>([]);
  const [phase1Targets, setPhase1Targets] = useState<string[]>([]);
  const [verticalPositions, setVerticalPositions] = useState<number[]>([]);
  const [winnerIndex, setWinnerIndex] = useState<number>(-1);
  const [leaderIndex, setLeaderIndex] = useState<number>(-1);
  const [raceDuration, setRaceDuration] = useState<number>(5000);
  const timersRef = useRef<Array<ReturnType<typeof setTimeout>>>([]);

  const resolvedEntries = useMemo<PickerStudentEntry[]>(() => {
    if (entries && entries.length > 0) return entries;
    return (items || []).map((label, idx) => ({
      id: `racer_${idx}_${label}`,
      name: label,
      displayName: label,
      gender: 'unknown',
      photoUrl: null,
      todayAttendance: '',
    }));
  }, [entries, items]);

  const clearTimers = () => {
    timersRef.current.forEach((t) => clearTimeout(t));
    timersRef.current = [];
  };

  useEffect(() => {
    return () => clearTimers();
  }, []);

  const executeRaceRun = () => {
    setRaceState('racingPhase1');
    playRunningSound();

    const count = resolvedEntries.length;
    const winnerIdx = Math.floor(Math.random() * count);
    setWinnerIndex(winnerIdx);

    const numLeaders = Math.min(count, count > 2 ? 3 : count);
    const leaders = new Set<number>([winnerIdx]);
    while (leaders.size < numLeaders) {
      leaders.add(Math.floor(Math.random() * count));
    }
    const leaderList = Array.from(leaders);
    const tempLeader = leaderList.find((idx) => idx !== winnerIdx) ?? winnerIdx;
    setLeaderIndex(tempLeader);

    const phase1Duration = Math.round(raceDuration * 0.72);
    setDurations(resolvedEntries.map(() => phase1Duration));

    const newPhase1Targets = resolvedEntries.map((_, i) => {
      if (i === tempLeader) return 'calc(78% - 76px)';
      if (leaders.has(i)) {
        const nearLead = 72 + Math.random() * 5;
        return `calc(${nearLead.toFixed(1)}% - 76px)`;
      }
      const packPos = 38 + Math.random() * 26;
      return `calc(${packPos.toFixed(1)}% - 76px)`;
    });
    setPhase1Targets(newPhase1Targets);
    setEasings(resolvedEntries.map(() => 'cubic-bezier(0.35, 0, 0.25, 1)'));

    const p1Timer = setTimeout(() => {
      setRaceState('racingPhase2');
      setLeaderIndex(winnerIdx);
      const phase2DurationWinner = Math.round(raceDuration * 0.28);

      setDurations(
        resolvedEntries.map((_, i) => {
          if (i === winnerIdx) return phase2DurationWinner;
          if (leaders.has(i)) return phase2DurationWinner + 550 + Math.round(Math.random() * 450);
          return phase2DurationWinner + 1100 + Math.round(Math.random() * 1100);
        })
      );

      setEasings(resolvedEntries.map((_, i) => (i === winnerIdx ? 'cubic-bezier(0.22, 0.9, 0.35, 1)' : 'ease-out')));

      const finishTimer = setTimeout(() => {
        setRaceState('finished');
        playTadaSound();
        const chosen = resolvedEntries[winnerIdx];
        onWinner?.(chosen.displayName);
        onWinnerEntry?.(chosen);
      }, phase2DurationWinner);
      timersRef.current.push(finishTimer);
    }, phase1Duration);

    timersRef.current.push(p1Timer);
  };

  const startRace = () => {
    if (
      resolvedEntries.length === 0 ||
      raceState === 'countdown' ||
      raceState === 'racingPhase1' ||
      raceState === 'racingPhase2'
    ) {
      return;
    }

    clearTimers();
    setWinnerIndex(-1);
    setLeaderIndex(-1);
    setDurations([]);
    setVerticalPositions(buildEvenLaneOrder(resolvedEntries.length));

    const beginAfterReset = () => {
      if (!useCountdown) {
        executeRaceRun();
        return;
      }
      setRaceState('countdown');
      const steps = ['3', '2', '1', 'GO!'];
      steps.forEach((lbl, idx) => {
        const t = setTimeout(() => {
          setCountdownLabel(lbl);
          playTickSound();
          if (idx === steps.length - 1) {
            const launch = setTimeout(() => {
              setCountdownLabel('');
              executeRaceRun();
            }, 260);
            timersRef.current.push(launch);
          }
        }, idx * 420);
        timersRef.current.push(t);
      });
    };

    if (raceState === 'finished') {
      setRaceState('idle');
      const resetT = setTimeout(beginAfterReset, 60);
      timersRef.current.push(resetT);
    } else {
      beginAfterReset();
    }
  };

  if (resolvedEntries.length === 0) {
    return (
      <div
        style={{
          width: '100%',
          padding: '3rem 1.5rem',
          textAlign: 'center',
          color: 'var(--text-secondary)',
          background: 'var(--panel-bg)',
          borderRadius: '18px',
          border: '1px dashed var(--border-color)',
        }}
      >
        មិនមានទិន្នន័យសម្រាប់ប្រណាំងទេ
      </div>
    );
  }

  const isBusy =
    raceState === 'countdown' || raceState === 'racingPhase1' || raceState === 'racingPhase2';
  const activeMeta = RACE_THEMES.find((t) => t.id === selectedTheme) || RACE_THEMES[0];
  const baseTrackHeight = Math.max(
    280,
    Math.min(410, resolvedEntries.length <= 8 ? 300 : resolvedEntries.length <= 16 ? 360 : 410)
  );
  const trackHeight = compactLandscape
    ? Math.max(175, Math.min(baseTrackHeight, Math.max(195, (stageHeightPx || 280) - 52)))
    : baseTrackHeight;

  const trackBackdropStyle = (theme: RaceThemeId): React.CSSProperties => {
    if (theme === 'running') {
      return {
        background:
          'linear-gradient(180deg, #16a34a 0%, #16a34a 11%, #ea580c 11%, #c2410c 89%, #16a34a 89%, #15803d 100%)',
      };
    }
    if (theme === 'bicycle') {
      return {
        background:
          'linear-gradient(180deg, #38bdf8 0%, #7dd3fc 16%, #22c55e 16%, #16a34a 26%, #475569 26%, #334155 88%, #15803d 88%, #166534 100%)',
      };
    }
    if (theme === 'car') {
      return {
        background: 'linear-gradient(180deg, #334155 0%, #1e293b 50%, #334155 100%)',
      };
    }
    if (theme === 'boat') {
      return {
        background:
          'linear-gradient(180deg, #10b981 0%, #10b981 7%, #0284c7 7%, #0ea5e9 52%, #0369a1 93%, #10b981 93%, #059669 100%)',
      };
    }
    return {
      background: 'radial-gradient(circle at 22% 28%, #312e81 0%, #1e1b4b 48%, #090d1f 100%)',
    };
  };

  return (
    <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: compactLandscape ? '0.45rem' : '0.85rem' }}>
      {/* Theme Selector Pills */}
      {showThemeSelector && (
        <div
          style={{
            display: 'flex',
            justifyContent: 'center',
            flexWrap: 'wrap',
            gap: compactLandscape ? '0.3rem' : '0.45rem',
          }}
        >
          {RACE_THEMES.map((theme) => {
            const active = selectedTheme === theme.id;
            return (
              <button
                key={theme.id}
                type="button"
                disabled={isBusy}
                onClick={() => setUserPickedTheme(theme.id)}
                style={{
                  padding: compactLandscape ? '0.24rem 0.62rem' : '0.4rem 0.85rem',
                  borderRadius: '999px',
                  border: active
                    ? `2px solid ${theme.badgeColor}`
                    : '1px solid var(--border-color)',
                  background: active
                    ? `color-mix(in srgb, ${theme.badgeColor} 16%, var(--card-bg))`
                    : 'var(--card-bg)',
                  color: active ? theme.badgeColor : 'var(--text-secondary)',
                  fontWeight: active ? 800 : 600,
                  fontSize: compactLandscape ? '0.73rem' : '0.82rem',
                  cursor: isBusy ? 'not-allowed' : 'pointer',
                  transition: 'all 0.15s ease',
                }}
              >
                {theme.label}
              </button>
            );
          })}
        </div>
      )}

      {/* Controls Bar */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'center',
          gap: compactLandscape ? '0.42rem' : '0.65rem',
          alignItems: 'center',
          flexWrap: 'wrap',
        }}
      >
        {compactLandscape ? (
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.2rem',
              background: 'var(--card-bg)',
              padding: '0.2rem 0.36rem',
              borderRadius: '9px',
              border: '1px solid var(--border-color)',
            }}
          >
            <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', fontWeight: 700 }}>
              រយៈពេល៖
            </span>
            {[
              { val: 3000, label: '3s' },
              { val: 5000, label: '5s' },
              { val: 10000, label: '10s' },
              { val: 15000, label: '15s' },
            ].map((opt) => (
              <button
                key={opt.val}
                type="button"
                disabled={isBusy}
                onClick={() => setRaceDuration(opt.val)}
                style={{
                  padding: '0.16rem 0.42rem',
                  borderRadius: '6px',
                  border: 'none',
                  background: raceDuration === opt.val ? activeMeta.badgeColor : 'transparent',
                  color: raceDuration === opt.val ? '#ffffff' : 'var(--text-secondary)',
                  fontSize: '0.72rem',
                  fontWeight: 800,
                  cursor: isBusy ? 'not-allowed' : 'pointer',
                }}
              >
                {opt.label}
              </button>
            ))}
          </div>
        ) : (
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem',
              background: 'var(--card-bg)',
              padding: '0.4rem 0.75rem',
              borderRadius: '12px',
              border: '1px solid var(--border-color)',
            }}
          >
            <label style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
              រយៈពេល៖
            </label>
            <CustomSelectDropdown
              value={String(raceDuration)}
              onChange={(v) => setRaceDuration(Number(v))}
              searchable={false}
              menuMinWidth={130}
              disabled={isBusy}
              style={{
                padding: '0.2rem 0.45rem',
                width: 'auto',
                minWidth: '92px',
                background: 'transparent',
                border: 'none',
              }}
              options={[
                { value: '3000', label: '៣ វិនាទី' },
                { value: '5000', label: '៥ វិនាទី' },
                { value: '10000', label: '១០ វិនាទី' },
                { value: '15000', label: '១៥ វិនាទី' },
              ]}
            />
          </div>
        )}

        <label
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.35rem',
            fontSize: compactLandscape ? '0.74rem' : '0.82rem',
            fontWeight: 600,
            color: 'var(--text-secondary)',
            cursor: isBusy ? 'not-allowed' : 'pointer',
            userSelect: 'none',
          }}
        >
          <input
            type="checkbox"
            checked={useCountdown}
            disabled={isBusy}
            onChange={(e) => setUseCountdown(e.target.checked)}
          />
          <span>រាប់ 3-2-1</span>
        </label>

        <button
          type="button"
          onClick={startRace}
          disabled={isBusy}
          className="btn btn-primary"
          style={{
            padding: compactLandscape ? '0.42rem 1.05rem' : '0.68rem 1.65rem',
            fontSize: compactLandscape ? '0.84rem' : '1rem',
            fontWeight: 800,
            borderRadius: compactLandscape ? '10px' : '14px',
            background: activeMeta.badgeColor,
            borderColor: activeMeta.badgeColor,
            boxShadow: `0 6px 18px color-mix(in srgb, ${activeMeta.badgeColor} 40%, transparent)`,
          }}
        >
          {isBusy ? 'កំពុងប្រណាំង...' : activeMeta.startLabel}
        </button>
      </div>

      {/* Winner Banner */}
      {raceState === 'finished' && winnerIndex >= 0 && resolvedEntries[winnerIndex] && (
        <div
          style={{
            alignSelf: 'center',
            padding: '0.7rem 1.5rem',
            background: `linear-gradient(135deg, ${activeMeta.badgeColor}, #f59e0b)`,
            color: 'white',
            borderRadius: '16px',
            fontSize: 'clamp(1.05rem, 3vw, 1.35rem)',
            fontWeight: 800,
            boxShadow: '0 10px 25px rgba(245, 158, 11, 0.38)',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.6rem',
          }}
        >
          <AppIcon name="award" size={22} />
          {!hidePhotos && resolvedEntries[winnerIndex].photoUrl && (
            <img
              src={resolvedEntries[winnerIndex].photoUrl}
              alt={resolvedEntries[winnerIndex].name}
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '50%',
                objectFit: 'cover',
                border: '2px solid #fff',
              }}
            />
          )}
          <span>{resolvedEntries[winnerIndex].displayName}</span>
          <AppIcon name="award" size={22} />
        </div>
      )}

      {/* Race Track Stage */}
      <div
        style={{
          position: 'relative',
          width: '100%',
          height: `${trackHeight}px`,
          overflow: 'hidden',
          borderRadius: '18px',
          border: '2px solid var(--border-color)',
          boxShadow: '0 10px 30px rgba(15, 23, 42, 0.16), inset 0 4px 10px rgba(0,0,0,0.12)',
          ...trackBackdropStyle(selectedTheme),
        }}
      >
        {/* Live Leader HUD */}
        {(raceState === 'racingPhase1' || raceState === 'racingPhase2') &&
          leaderIndex >= 0 &&
          resolvedEntries[leaderIndex] && (
            <div
              style={{
                position: 'absolute',
                top: '10px',
                left: '12px',
                zIndex: 40,
                background: 'rgba(15, 23, 42, 0.78)',
                color: '#fef08a',
                padding: '0.28rem 0.72rem',
                borderRadius: '999px',
                fontSize: '0.78rem',
                fontWeight: 800,
                backdropFilter: 'blur(4px)',
                border: '1px solid rgba(250, 204, 21, 0.45)',
              }}
            >
              🏆 នាំមុខគេ៖ {resolvedEntries[leaderIndex].name}
            </div>
          )}

        {/* Scenery Decorations per Theme */}
        {selectedTheme === 'car' && (
          <>
            <div
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                right: 0,
                height: '12px',
                background: 'repeating-linear-gradient(90deg, #ef4444 0 18px, #ffffff 18px 36px)',
                zIndex: 1,
              }}
            />
            <div
              style={{
                position: 'absolute',
                bottom: 0,
                left: 0,
                right: 0,
                height: '12px',
                background: 'repeating-linear-gradient(90deg, #ef4444 0 18px, #ffffff 18px 36px)',
                zIndex: 1,
              }}
            />
          </>
        )}

        {selectedTheme === 'rocket' && (
          <div aria-hidden="true" style={{ position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 1 }}>
            {[
              { l: '8%', t: '14%' },
              { l: '22%', t: '72%' },
              { l: '38%', t: '24%' },
              { l: '55%', t: '82%' },
              { l: '68%', t: '16%' },
              { l: '82%', t: '66%' },
              { l: '14%', t: '46%' },
              { l: '61%', t: '42%' },
            ].map((star, idx) => (
              <span
                key={idx}
                style={{
                  position: 'absolute',
                  left: star.l,
                  top: star.t,
                  width: '4px',
                  height: '4px',
                  borderRadius: '50%',
                  background: '#ffffff',
                  boxShadow: '0 0 8px #fde047',
                  opacity: 0.85,
                }}
              />
            ))}
            <div
              style={{
                position: 'absolute',
                right: '14%',
                top: '12%',
                width: '34px',
                height: '34px',
                borderRadius: '50%',
                background: 'radial-gradient(circle at 30% 30%, #fde68a, #d97706)',
                opacity: 0.45,
              }}
            />
          </div>
        )}

        {selectedTheme === 'bicycle' && (
          <div aria-hidden="true" style={{ position: 'absolute', top: '4%', left: 0, right: 0, pointerEvents: 'none', zIndex: 1, display: 'flex', justifyContent: 'space-around', opacity: 0.85 }}>
            <span style={{ fontSize: '20px' }}>☁️</span>
            <span style={{ fontSize: '18px' }}>☁️</span>
            <span style={{ fontSize: '22px' }}>☁️</span>
          </div>
        )}

        {selectedTheme === 'boat' && (
          <div
            aria-hidden="true"
            style={{
              position: 'absolute',
              inset: '10% 0',
              opacity: 0.25,
              backgroundImage:
                'repeating-linear-gradient(90deg, rgba(255,255,255,0.45) 0 18px, transparent 18px 46px)',
              backgroundSize: '100% 36px',
              zIndex: 1,
            }}
          />
        )}

        {/* Lane Markings */}
        <div
          style={{
            position: 'absolute',
            inset: '12% 0',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-evenly',
            opacity: selectedTheme === 'rocket' ? 0.16 : 0.42,
            zIndex: 1,
          }}
        >
          {[0, 1, 2, 3, 4].map((n) => (
            <div
              key={n}
              style={{
                borderTop:
                  selectedTheme === 'bicycle' || selectedTheme === 'car'
                    ? '2px dashed #fde047'
                    : '2px dashed rgba(255,255,255,0.8)',
              }}
            />
          ))}
        </div>

        {/* Finish Line Checkered Strip */}
        <div
          style={{
            position: 'absolute',
            right: '26px',
            top: 0,
            bottom: 0,
            width: '14px',
            background: 'repeating-linear-gradient(45deg, #0f172a, #0f172a 8px, #ffffff 8px, #ffffff 16px)',
            borderLeft: '3px solid #ef4444',
            zIndex: 2,
          }}
        />

        {/* Countdown Overlay */}
        {raceState === 'countdown' && countdownLabel && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              zIndex: 200,
              background: 'rgba(15, 23, 42, 0.45)',
              backdropFilter: 'blur(2px)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <div
              key={countdownLabel}
              style={{
                fontSize: 'clamp(3.2rem, 11vw, 5.5rem)',
                fontWeight: 900,
                color: countdownLabel === 'GO!' ? '#4ade80' : '#fde047',
                textShadow: '0 6px 24px rgba(0,0,0,0.65)',
                animation: 'raceCountdownPop 0.35s ease-out',
              }}
            >
              {countdownLabel}
            </div>
          </div>
        )}

        {/* Racers Layer */}
        <div style={{ position: 'absolute', inset: 0, zIndex: 10 }}>
          {resolvedEntries.map((entry, index) => {
            const color = RACER_COLORS[index % RACER_COLORS.length];
            const isFinished = raceState === 'finished';
            const isWinner = isFinished && index === winnerIndex;
            const isActiveMove = raceState === 'racingPhase1' || raceState === 'racingPhase2';

            let leftPos = '4px';
            if (raceState === 'racingPhase1') {
              leftPos = phase1Targets[index] || 'calc(76% - 76px)';
            } else if (raceState === 'racingPhase2' || raceState === 'finished') {
              leftPos = 'calc(100% - 74px)';
            }

            const topPct = verticalPositions[index] ?? ((index + 0.5) / resolvedEntries.length) * 80 + 10;

            return (
              <div
                key={entry.id}
                style={{
                  position: 'absolute',
                  left: leftPos,
                  top: `${topPct}%`,
                  transition:
                    raceState === 'idle' || raceState === 'countdown'
                      ? 'none'
                      : `left ${durations[index] || 0}ms ${easings[index] || 'ease-in-out'}`,
                  transform: 'translateY(-50%)',
                  display: 'flex',
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: '4px',
                  zIndex: isWinner ? 150 : Math.round(topPct),
                }}
              >
                {/* Compact Name Chip + Optional Photo */}
                <div
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '3px',
                    background: isWinner ? '#facc15' : color,
                    color: isWinner ? '#0f172a' : '#ffffff',
                    padding: '1px 6px',
                    borderRadius: '999px',
                    fontSize: resolvedEntries.length > 20 ? '0.66rem' : '0.73rem',
                    fontWeight: 800,
                    whiteSpace: 'nowrap',
                    maxWidth: '96px',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    boxShadow: '0 2px 5px rgba(0,0,0,0.32)',
                    border: isWinner ? '2px solid #ffffff' : '1px solid rgba(255,255,255,0.45)',
                  }}
                >
                  {!hidePhotos && entry.photoUrl && (
                    <img
                      src={entry.photoUrl}
                      alt=""
                      style={{
                        width: '14px',
                        height: '14px',
                        borderRadius: '50%',
                        objectFit: 'cover',
                        flexShrink: 0,
                      }}
                    />
                  )}
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{entry.name}</span>
                </div>

                {/* Custom Animated SVG Racer */}
                <RacerSprite
                  theme={selectedTheme}
                  color={color}
                  isRacing={isActiveMove}
                  isWinner={isWinner}
                />
              </div>
            );
          })}
        </div>
      </div>

      <style>{`
        @keyframes raceLegA {
          0% { transform: rotate(-28deg); }
          100% { transform: rotate(26deg); }
        }
        @keyframes raceLegB {
          0% { transform: rotate(26deg); }
          100% { transform: rotate(-28deg); }
        }
        @keyframes raceArmSwing {
          0% { transform: rotate(25deg); }
          100% { transform: rotate(-25deg); }
        }
        @keyframes raceWheelSpin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        @keyframes raceBoatBob {
          0% { transform: translateY(-2px) rotate(-1.5deg); }
          100% { transform: translateY(2px) rotate(1.5deg); }
        }
        @keyframes raceRocketFlame {
          0% { transform: scaleX(0.82); opacity: 0.85; }
          100% { transform: scaleX(1.22); opacity: 1; }
        }
        @keyframes raceCountdownPop {
          0% { transform: scale(1.65); opacity: 0.3; }
          100% { transform: scale(1); opacity: 1; }
        }
      `}</style>
    </div>
  );
};

export default RaceVisualizer;

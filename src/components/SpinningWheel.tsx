"use client";
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { playTadaSound, playTickSound } from '@/utils/audioUtils';
import { AppIcon } from '@/components/AppIcons';
import type { PickerStudentEntry } from './classes/classStudentPickerModel';

interface SpinningWheelProps {
  items?: string[];
  entries?: PickerStudentEntry[];
  hidePhotos?: boolean;
  wheelSizePx?: number;
  onWinner?: (winner: string) => void;
  onWinnerEntry?: (entry: PickerStudentEntry) => void;
}

const SLICE_PALETTE = [
  { bg: '#EF4444', text: '#FFFFFF' },
  { bg: '#0EA5E9', text: '#FFFFFF' },
  { bg: '#10B981', text: '#FFFFFF' },
  { bg: '#F59E0B', text: '#1E293B' },
  { bg: '#8B5CF6', text: '#FFFFFF' },
  { bg: '#EC4899', text: '#FFFFFF' },
  { bg: '#14B8A6', text: '#FFFFFF' },
  { bg: '#FDE047', text: '#1E293B' },
  { bg: '#6366F1', text: '#FFFFFF' },
  { bg: '#FB7185', text: '#FFFFFF' },
  { bg: '#22C55E', text: '#FFFFFF' },
  { bg: '#38BDF8', text: '#0F172A' },
  { bg: '#A855F7', text: '#FFFFFF' },
  { bg: '#FB923C', text: '#0F172A' },
  { bg: '#2DD4BF', text: '#0F172A' },
];

const SpinningWheel: React.FC<SpinningWheelProps> = ({
  items,
  entries,
  hidePhotos = false,
  wheelSizePx,
  onWinner,
  onWinnerEntry,
}) => {
  const [rotation, setRotation] = useState(0);
  const [isSpinning, setIsSpinning] = useState(false);
  const [winnerEntry, setWinnerEntry] = useState<PickerStudentEntry | null>(null);
  const timersRef = useRef<Array<ReturnType<typeof setTimeout>>>([]);
  const intervalsRef = useRef<Array<ReturnType<typeof setInterval>>>([]);

  const resolvedEntries = useMemo<PickerStudentEntry[]>(() => {
    if (entries && entries.length > 0) return entries;
    return (items || []).map((label, idx) => ({
      id: `item_${idx}_${label}`,
      name: label,
      displayName: label,
      gender: 'unknown',
      photoUrl: null,
      todayAttendance: '',
    }));
  }, [entries, items]);

  const clearAllTimers = () => {
    timersRef.current.forEach((t) => clearTimeout(t));
    intervalsRef.current.forEach((iv) => clearInterval(iv));
    timersRef.current = [];
    intervalsRef.current = [];
  };

  useEffect(() => {
    return () => clearAllTimers();
  }, []);

  useEffect(() => {
    if (!isSpinning) return;
    const i1 = setInterval(() => playTickSound(), 130);
    intervalsRef.current.push(i1);

    const t1 = setTimeout(() => {
      clearInterval(i1);
      const i2 = setInterval(() => playTickSound(), 260);
      intervalsRef.current.push(i2);
      const t2 = setTimeout(() => {
        clearInterval(i2);
        const i3 = setInterval(() => playTickSound(), 460);
        intervalsRef.current.push(i3);
        const t3 = setTimeout(() => clearInterval(i3), 900);
        timersRef.current.push(t3);
      }, 1100);
      timersRef.current.push(t2);
    }, 1850);
    timersRef.current.push(t1);

    return () => clearAllTimers();
  }, [isSpinning]);

  const spinWheel = () => {
    if (isSpinning || resolvedEntries.length === 0) return;

    clearAllTimers();
    setIsSpinning(true);
    setWinnerEntry(null);

    const spinDuration = 4000;
    const minSpins = 6;
    const randomIndex = Math.floor(Math.random() * resolvedEntries.length);
    const sliceAngle = 360 / resolvedEntries.length;
    const sliceCenterAngle = randomIndex * sliceAngle + sliceAngle / 2;
    const targetAngle = 360 - sliceCenterAngle;
    const totalRotation = rotation + (360 - (rotation % 360)) + 360 * minSpins + targetAngle;

    setRotation(totalRotation);

    const finishTimer = setTimeout(() => {
      setIsSpinning(false);
      const chosen = resolvedEntries[randomIndex];
      setWinnerEntry(chosen);
      playTadaSound();
      onWinner?.(chosen.displayName);
      onWinnerEntry?.(chosen);
    }, spinDuration);
    timersRef.current.push(finishTimer);
  };

  const getCoordinatesForPercent = (percent: number) => {
    const x = Math.cos(2 * Math.PI * percent);
    const y = Math.sin(2 * Math.PI * percent);
    return [x, y];
  };

  const rimLights = useMemo(() => {
    return Array.from({ length: 20 }, (_, i) => (i * 360) / 20);
  }, []);

  const wheelDimCss = wheelSizePx ? `${wheelSizePx}px` : 'min(410px, 78vw)';
  const hubDimCss = wheelSizePx
    ? `${Math.max(50, Math.round(wheelSizePx * 0.21))}px`
    : 'clamp(64px, 18vw, 84px)';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: '100%' }}>
      <div
        style={{
          position: 'relative',
          width: wheelDimCss,
          height: wheelDimCss,
          margin: wheelSizePx ? '0.35rem 0' : '1.25rem 0',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {/* Right Pointer Needle */}
        <div
          aria-hidden="true"
          style={{
            position: 'absolute',
            top: '50%',
            right: '-18px',
            transform: 'translateY(-50%)',
            zIndex: 15,
            filter: 'drop-shadow(0 3px 6px rgba(15, 23, 42, 0.35))',
            animation: isSpinning ? 'wheelPointerFlick 0.16s infinite alternate' : undefined,
          }}
        >
          <svg width="36" height="36" viewBox="0 0 36 36">
            <path d="M2 18 L34 4 L28 18 L34 32 Z" fill="#EF4444" stroke="#FFFFFF" strokeWidth="2.5" strokeLinejoin="round" />
          </svg>
        </div>

        {/* Decorative Rim & Lights */}
        <div
          style={{
            position: 'absolute',
            inset: '-10px',
            borderRadius: '50%',
            background: 'linear-gradient(135deg, #334155, #0f172a)',
            boxShadow: '0 14px 36px rgba(15, 23, 42, 0.25), inset 0 2px 4px rgba(255,255,255,0.2)',
            zIndex: 1,
          }}
        >
          {rimLights.map((deg, idx) => (
            <span
              key={deg}
              style={{
                position: 'absolute',
                top: '50%',
                left: '50%',
                width: '7px',
                height: '7px',
                marginLeft: '-3.5px',
                marginTop: '-3.5px',
                borderRadius: '50%',
                background: isSpinning
                  ? idx % 2 === 0
                    ? '#FDE047'
                    : '#38BDF8'
                  : idx % 2 === 0
                    ? '#FACC15'
                    : '#F8FAFC',
                boxShadow: '0 0 6px rgba(250, 204, 21, 0.75)',
                transform: `rotate(${deg}deg) translateX(calc(${wheelDimCss} / 2 + 4px))`,
              }}
            />
          ))}
        </div>

        {/* The Spinning SVG Wheel */}
        <div
          style={{
            width: '100%',
            height: '100%',
            borderRadius: '50%',
            overflow: 'hidden',
            boxShadow: 'inset 0 0 18px rgba(0,0,0,0.18)',
            transform: `rotate(${rotation}deg)`,
            transition: isSpinning ? 'transform 4s cubic-bezier(0.14, 0.72, 0.12, 0.99)' : 'none',
            position: 'relative',
            zIndex: 2,
          }}
        >
          {resolvedEntries.length === 0 ? (
            <div
              style={{
                width: '100%',
                height: '100%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                background: 'var(--panel-bg)',
                color: 'var(--text-secondary)',
                fontWeight: 600,
              }}
            >
              មិនមានទិន្នន័យ
            </div>
          ) : resolvedEntries.length === 1 ? (
            <div
              style={{
                width: '100%',
                height: '100%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                background: SLICE_PALETTE[0].bg,
                color: '#FFFFFF',
                fontWeight: 800,
                fontSize: '1.2rem',
              }}
            >
              {resolvedEntries[0].name}
            </div>
          ) : (
            <svg viewBox="-1 -1 2 2" style={{ overflow: 'visible', width: '100%', height: '100%' }}>
              {resolvedEntries.map((entry, index) => {
                const palette = SLICE_PALETTE[index % SLICE_PALETTE.length];
                const percent = 1 / resolvedEntries.length;
                const startPercent = index * percent;
                const endPercent = startPercent + percent;
                const [startX, startY] = getCoordinatesForPercent(startPercent);
                const [endX, endY] = getCoordinatesForPercent(endPercent);
                const largeArcFlag = percent > 0.5 ? 1 : 0;
                const pathData = [
                  `M ${startX} ${startY}`,
                  `A 1 1 0 ${largeArcFlag} 1 ${endX} ${endY}`,
                  `L 0 0`,
                ].join(' ');

                const textPercent = startPercent + percent / 2;
                const [textX, textY] = getCoordinatesForPercent(textPercent);
                const textAngle = textPercent * 360;
                const fontSize =
                  resolvedEntries.length > 24
                    ? '0.052'
                    : resolvedEntries.length > 16
                      ? '0.065'
                      : '0.082';
                const maxChars = resolvedEntries.length > 18 ? 11 : 14;
                const label =
                  entry.name.length > maxChars
                    ? `${entry.name.substring(0, maxChars)}…`
                    : entry.name;

                return (
                  <g key={entry.id}>
                    <path
                      d={pathData}
                      fill={palette.bg}
                      stroke="rgba(255,255,255,0.85)"
                      strokeWidth="0.012"
                    />
                    <text
                      x={textX * 0.64}
                      y={textY * 0.64}
                      fill={palette.text}
                      fontSize={fontSize}
                      fontWeight="bold"
                      textAnchor="middle"
                      dominantBaseline="central"
                      transform={`rotate(${textAngle}, ${textX * 0.64}, ${textY * 0.64})`}
                    >
                      {label}
                    </text>
                  </g>
                );
              })}
            </svg>
          )}
        </div>

        {/* Center Spin Hub */}
        <button
          type="button"
          onClick={spinWheel}
          disabled={isSpinning || resolvedEntries.length === 0}
          style={{
            position: 'absolute',
            top: '50%',
            left: '50%',
            transform: 'translate(-50%, -50%)',
            width: hubDimCss,
            height: hubDimCss,
            borderRadius: '50%',
            background: 'linear-gradient(145deg, #ffffff, #e2e8f0)',
            border: '4px solid #334155',
            boxShadow: '0 6px 16px rgba(15, 23, 42, 0.3)',
            cursor: isSpinning || resolvedEntries.length === 0 ? 'not-allowed' : 'pointer',
            fontSize: wheelSizePx ? '0.9rem' : 'clamp(0.95rem, 2.8vw, 1.18rem)',
            fontWeight: 900,
            color: '#4338ca',
            zIndex: 10,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {isSpinning ? '⚡' : 'បង្វិល'}
        </button>
      </div>

      {/* Inline Winner Banner */}
      {winnerEntry && !isSpinning && (
        <div
          style={{
            marginTop: '0.5rem',
            padding: '0.85rem 1.5rem',
            background: 'linear-gradient(135deg, #4f46e5, #6366f1)',
            color: 'white',
            borderRadius: '18px',
            fontSize: 'clamp(1.1rem, 3.2vw, 1.45rem)',
            fontWeight: 800,
            boxShadow: '0 10px 26px rgba(79, 70, 229, 0.38)',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.7rem',
            maxWidth: '95%',
          }}
        >
          {!hidePhotos && winnerEntry.photoUrl ? (
            <img
              src={winnerEntry.photoUrl}
              alt={winnerEntry.name}
              style={{
                width: '40px',
                height: '40px',
                borderRadius: '50%',
                objectFit: 'cover',
                border: '2px solid #fde047',
                flexShrink: 0,
              }}
            />
          ) : (
            <AppIcon name="sparkles" size={22} />
          )}
          <span style={{ wordBreak: 'break-word' }}>{winnerEntry.displayName}</span>
          <AppIcon name="sparkles" size={20} />
        </div>
      )}

      <style>{`
        @keyframes wheelPointerFlick {
          0% { transform: translateY(-50%) rotate(0deg); }
          100% { transform: translateY(-50%) rotate(-12deg); }
        }
      `}</style>
    </div>
  );
};

export default SpinningWheel;

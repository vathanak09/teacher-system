"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { playTadaSound, playTickSound } from '@/utils/audioUtils';
import { AppIcon } from '@/components/AppIcons';
import CustomSelectDropdown from '@/components/CustomSelectDropdown';
import type { PickerStudentEntry } from './classStudentPickerModel';

export interface NameShufflerVisualizerProps {
  entries: PickerStudentEntry[];
  hidePhotos?: boolean;
  compactLandscape?: boolean;
  stageHeightPx?: number;
  onWinnerEntry?: (entry: PickerStudentEntry) => void;
}

const SPOTLIGHT_ACCENTS = [
  '#4f46e5',
  '#ec4899',
  '#0ea5e9',
  '#10b981',
  '#f59e0b',
  '#8b5cf6',
  '#ef4444',
  '#14b8a6',
];

export default function NameShufflerVisualizer({
  entries,
  hidePhotos = false,
  compactLandscape = false,
  stageHeightPx,
  onWinnerEntry,
}: NameShufflerVisualizerProps) {
  const [durationMs, setDurationMs] = useState<number>(3000);
  const [phase, setPhase] = useState<'idle' | 'shuffling' | 'finished'>('idle');
  const [activeIndex, setActiveIndex] = useState<number>(0);
  const [winnerEntry, setWinnerEntry] = useState<PickerStudentEntry | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const clearTimer = () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  const startShuffle = useCallback(() => {
    if (entries.length === 0 || phase === 'shuffling') return;
    clearTimer();

    if (entries.length === 1) {
      setActiveIndex(0);
      setWinnerEntry(entries[0]);
      setPhase('finished');
      playTadaSound();
      onWinnerEntry?.(entries[0]);
      return;
    }

    setWinnerEntry(null);
    setPhase('shuffling');

    const chosenIdx = Math.floor(Math.random() * entries.length);
    const startAt = Date.now();
    let cursor = Math.floor(Math.random() * entries.length);
    let stepNum = 0;

    const tick = () => {
      if (!isMountedRef.current) return;
      const elapsed = Date.now() - startAt;
      const progress = Math.min(1, elapsed / durationMs);

      if (progress >= 1) {
        setActiveIndex(chosenIdx);
        setWinnerEntry(entries[chosenIdx]);
        setPhase('finished');
        playTadaSound();
        onWinnerEntry?.(entries[chosenIdx]);
        return;
      }

      // Move to next distinct student index smoothly
      cursor = (cursor + 1 + Math.floor(Math.random() * Math.max(1, entries.length - 1))) % entries.length;
      setActiveIndex(cursor);
      stepNum += 1;

      if (progress < 0.7 || stepNum % 1 === 0) {
        playTickSound();
      }

      // Ease-out deceleration: fast burst (48ms) -> suspenseful finale (~340ms)
      const eased = progress * progress * progress;
      const nextDelay = Math.round(48 + eased * 295);
      timerRef.current = setTimeout(tick, nextDelay);
    };

    tick();
  }, [entries, phase, durationMs, onWinnerEntry]);

  // Allow Spacebar on desktop to start shuffling cleanly when not typing in an input
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== 'Space' && e.key !== ' ') return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      e.preventDefault();
      startShuffle();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [startShuffle]);

  const displayedEntry = useMemo(() => {
    if (entries.length === 0) return null;
    if (phase === 'finished' && winnerEntry) return winnerEntry;
    return entries[activeIndex % entries.length] || entries[0];
  }, [entries, phase, winnerEntry, activeIndex]);

  const prevEntry = useMemo(() => {
    if (entries.length < 2) return null;
    const idx = (activeIndex - 1 + entries.length) % entries.length;
    return entries[idx];
  }, [entries, activeIndex]);

  const nextEntry = useMemo(() => {
    if (entries.length < 3) return null;
    const idx = (activeIndex + 1) % entries.length;
    return entries[idx];
  }, [entries, activeIndex]);

  const accent = SPOTLIGHT_ACCENTS[activeIndex % SPOTLIGHT_ACCENTS.length];

  if (entries.length === 0) {
    return (
      <div
        style={{
          width: '100%',
          padding: '3rem 1.5rem',
          textAlign: 'center',
          color: 'var(--text-secondary)',
          background: 'var(--panel-bg)',
          borderRadius: '20px',
          border: '1px dashed var(--border-color)',
        }}
      >
        គ្មានសិស្សក្នុងបញ្ជីរង់ចាំទេ
      </div>
    );
  }

  return (
    <div style={{ width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: compactLandscape ? '0.5rem' : '1.25rem' }}>
      {/* Controls Row */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: compactLandscape ? '0.45rem' : '0.75rem',
          flexWrap: 'wrap',
          width: '100%',
        }}
      >
        {compactLandscape ? (
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.25rem',
              padding: '0.22rem 0.4rem',
              borderRadius: '10px',
              border: '1px solid var(--border-color)',
              background: 'var(--card-bg)',
            }}
          >
            <span style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', fontWeight: 700, paddingRight: '0.15rem' }}>
              រយៈពេល៖
            </span>
            {[
              { val: 2000, label: '2s' },
              { val: 3000, label: '3s' },
              { val: 5000, label: '5s' },
            ].map((opt) => (
              <button
                key={opt.val}
                type="button"
                disabled={phase === 'shuffling'}
                onClick={() => setDurationMs(opt.val)}
                style={{
                  padding: '0.2rem 0.5rem',
                  borderRadius: '7px',
                  border: 'none',
                  background: durationMs === opt.val ? 'var(--primary-color)' : 'transparent',
                  color: durationMs === opt.val ? '#ffffff' : 'var(--text-secondary)',
                  fontSize: '0.74rem',
                  fontWeight: 800,
                  cursor: phase === 'shuffling' ? 'not-allowed' : 'pointer',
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
              gap: '0.45rem',
              padding: '0.42rem 0.85rem',
              borderRadius: '12px',
              border: '1px solid var(--border-color)',
              background: 'var(--card-bg)',
            }}
          >
            <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
              រយៈពេលក្រឡុក៖
            </span>
            <CustomSelectDropdown
              value={String(durationMs)}
              onChange={(val) => setDurationMs(Number(val))}
              searchable={false}
              disabled={phase === 'shuffling'}
              menuMinWidth={130}
              style={{ width: 'auto', minWidth: '95px', padding: '0.2rem 0.4rem', border: 'none', background: 'transparent' }}
              options={[
                { value: '2000', label: '២ វិនាទី' },
                { value: '3000', label: '៣ វិនាទី' },
                { value: '5000', label: '៥ វិនាទី' },
              ]}
            />
          </div>
        )}

        <button
          type="button"
          onClick={startShuffle}
          disabled={phase === 'shuffling'}
          className="btn btn-primary"
          style={{
            padding: compactLandscape ? '0.42rem 1.25rem' : '0.75rem 2rem',
            fontSize: compactLandscape ? '0.9rem' : '1.1rem',
            fontWeight: 800,
            borderRadius: compactLandscape ? '10px' : '14px',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.45rem',
            boxShadow: '0 8px 22px rgba(79, 70, 229, 0.35)',
          }}
        >
          <AppIcon name="sparkles" size={compactLandscape ? 16 : 19} />
          <span>{phase === 'shuffling' ? 'កំពុងក្រឡុកឈ្មោះ...' : 'ចាប់ផ្តើមក្រឡុកឈ្មោះ'}</span>
        </button>
      </div>

      {/* Big Running Typography Stage */}
      <div
        onClick={phase !== 'shuffling' ? startShuffle : undefined}
        className={`shuffler-stage ${phase === 'shuffling' ? 'is-shuffling' : ''} ${phase === 'finished' ? 'is-finished' : ''}`}
        style={{
          width: '100%',
          minHeight: compactLandscape
            ? `${Math.max(175, Math.min(310, (stageHeightPx || 260) - 4))}px`
            : 'clamp(260px, 42vh, 380px)',
          borderRadius: compactLandscape ? '18px' : '24px',
          padding: compactLandscape ? '0.65rem 1.25rem' : 'clamp(1.25rem, 3vw, 2.5rem)',
          position: 'relative',
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '0.6rem',
          cursor: phase === 'shuffling' ? 'default' : 'pointer',
          background:
            phase === 'finished'
              ? `radial-gradient(circle at center, color-mix(in srgb, ${accent} 18%, var(--card-bg)), var(--card-bg))`
              : `radial-gradient(circle at center, color-mix(in srgb, ${accent} 11%, var(--card-bg)), var(--panel-bg))`,
          border: `2.5px solid ${phase === 'idle' ? 'var(--border-color)' : accent}`,
          boxShadow:
            phase === 'shuffling'
              ? `0 0 38px color-mix(in srgb, ${accent} 32%, transparent), inset 0 0 28px color-mix(in srgb, ${accent} 10%, transparent)`
              : phase === 'finished'
                ? `0 16px 42px color-mix(in srgb, ${accent} 28%, transparent)`
                : '0 8px 28px rgba(15, 23, 42, 0.08)',
          transition: 'border-color 0.14s ease, box-shadow 0.2s ease',
          userSelect: 'none',
        }}
      >
        {/* Top ghost name (slot-reel effect) */}
        {prevEntry && (
          <div
            style={{
              fontSize: 'clamp(1rem, 2.6vw, 1.45rem)',
              fontWeight: 600,
              color: 'var(--text-secondary)',
              opacity: phase === 'finished' ? 0.16 : 0.35,
              transform: 'scale(0.9)',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              maxWidth: '90%',
              pointerEvents: 'none',
            }}
          >
            {prevEntry.name}
          </div>
        )}

        {/* Active Hero Student */}
        {displayedEntry && (
          <div
            key={`${displayedEntry.id}-${activeIndex}-${phase}`}
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.8rem',
              width: '100%',
              textAlign: 'center',
              animation: phase === 'finished' ? 'shufflerWinnerPop 0.45s cubic-bezier(0.175, 0.885, 0.32, 1.275)' : undefined,
            }}
          >
            {!hidePhotos && displayedEntry.photoUrl && (
              <img
                src={displayedEntry.photoUrl}
                alt={displayedEntry.name}
                style={{
                  width: 'clamp(74px, 14vw, 108px)',
                  height: 'clamp(74px, 14vw, 108px)',
                  borderRadius: '22px',
                  objectFit: 'cover',
                  border: `3px solid ${phase === 'idle' ? 'var(--border-color)' : accent}`,
                  boxShadow: '0 8px 20px rgba(0,0,0,0.18)',
                }}
              />
            )}

            <div
              style={{
                fontSize: 'clamp(2.15rem, 6.8vw, 4.75rem)',
                fontWeight: 900,
                lineHeight: 1.22,
                letterSpacing: '-0.01em',
                color: phase === 'idle' ? 'var(--text-primary)' : accent,
                textShadow:
                  phase === 'idle'
                    ? 'none'
                    : `0 4px 18px color-mix(in srgb, ${accent} 30%, transparent)`,
                wordBreak: 'break-word',
                maxWidth: '100%',
                padding: '0 0.5rem',
              }}
            >
              {displayedEntry.name}
            </div>

            {displayedEntry.gender !== 'unknown' && (
              <span
                style={{
                  padding: '0.24rem 0.85rem',
                  borderRadius: '999px',
                  fontSize: '0.85rem',
                  fontWeight: 700,
                  background:
                    displayedEntry.gender === 'female'
                      ? 'rgba(236, 72, 153, 0.14)'
                      : 'rgba(59, 130, 246, 0.14)',
                  color: displayedEntry.gender === 'female' ? '#db2777' : '#2563eb',
                  border: `1px solid ${displayedEntry.gender === 'female' ? 'rgba(236,72,153,0.3)' : 'rgba(59,130,246,0.3)'}`,
                }}
              >
                {displayedEntry.gender === 'female' ? 'ស្រី' : 'ប្រុស'}
              </span>
            )}
          </div>
        )}

        {/* Bottom ghost name (slot-reel effect) */}
        {nextEntry && (
          <div
            style={{
              fontSize: 'clamp(1rem, 2.6vw, 1.45rem)',
              fontWeight: 600,
              color: 'var(--text-secondary)',
              opacity: phase === 'finished' ? 0.16 : 0.35,
              transform: 'scale(0.9)',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              maxWidth: '90%',
              pointerEvents: 'none',
            }}
          >
            {nextEntry.name}
          </div>
        )}

        <div
          style={{
            position: 'absolute',
            bottom: '0.7rem',
            fontSize: '0.76rem',
            color: 'var(--text-secondary)',
            opacity: 0.72,
          }}
        >
          ចុចលើផ្ទាំង ឬចុច Spacebar ដើម្បីក្រឡុកឈ្មោះ ({entries.length} នាក់)
        </div>
      </div>

      <style>{`
        @keyframes shufflerWinnerPop {
          0% { transform: scale(0.76); opacity: 0.5; }
          60% { transform: scale(1.06); }
          100% { transform: scale(1); opacity: 1; }
        }
      `}</style>
    </div>
  );
}

"use client";
import React from 'react';
import { AppIcon } from '@/components/AppIcons';
import {
  ExamScheduleConfig,
  MonthlyTrackingDoc,
  WEEK_META,
  formatMonthKeyKh,
  normalizeOfficialSchoolName,
} from '@/components/teacher-tracking/trackingModel';
import {
  GuideWeeklyPillarItem,
  TEACHER_GUIDE_THEMES,
  TeacherGuideThemePalette,
  TeacherMonthlyGuideConfig,
  buildGuideExamMilestones,
  getGuideChecklistFreqBadge,
  resolveGuideWeeks,
} from './teacherGuideModel';

export const GUIDE_FONT_FAMILY =
  "'Kantumruy Pro', 'Noto Sans Khmer', 'Battambang', 'Inter', sans-serif";

function PillarMiniIllustration({
  visual,
  color,
}: {
  visual: GuideWeeklyPillarItem['visual'];
  color: string;
}) {
  if (visual === 'topic') {
    return (
      <svg width="46" height="46" viewBox="0 0 48 48" fill="none" aria-hidden="true">
        <rect x="2" y="2" width="44" height="44" rx="13" fill={color} fillOpacity="0.12" />
        <path
          d="M11 16.5C11 14.57 12.57 13 14.5 13H22C23.1 13 24 13.9 24 15V34C24 33.17 23.33 32.5 22.5 32.5H13.5C12.12 32.5 11 31.38 11 30V16.5Z"
          fill="#ffffff"
          stroke={color}
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <path
          d="M37 16.5C37 14.57 35.43 13 33.5 13H26C24.9 13 24 13.9 24 15V34C24 33.17 24.67 32.5 25.5 32.5H34.5C35.88 32.5 37 31.38 37 30V16.5Z"
          fill={color}
          fillOpacity="0.18"
          stroke={color}
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <circle cx="33.5" cy="14.5" r="5.5" fill={color} />
        <path d="M31.2 14.6L32.8 16.2L35.9 13.1" stroke="#ffffff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        <line x1="15" y1="19" x2="20.5" y2="19" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
        <line x1="15" y1="23.5" x2="20.5" y2="23.5" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
        <line x1="15" y1="28" x2="18.5" y2="28" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    );
  }
  if (visual === 'homework') {
    return (
      <svg width="46" height="46" viewBox="0 0 48 48" fill="none" aria-hidden="true">
        <rect x="2" y="2" width="44" height="44" rx="13" fill={color} fillOpacity="0.12" />
        <rect x="13" y="13" width="22" height="24" rx="3.5" fill="#ffffff" stroke={color} strokeWidth="2" />
        <rect x="19" y="9.5" width="10" height="5.5" rx="2" fill={color} />
        <path d="M17.5 21L19.3 22.8L22.5 19.6" stroke={color} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
        <line x1="25.5" y1="21.2" x2="31" y2="21.2" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
        <path d="M17.5 27.5L19.3 29.3L22.5 26.1" stroke={color} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
        <line x1="25.5" y1="27.7" x2="31" y2="27.7" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
        <line x1="17.5" y1="32.5" x2="28" y2="32.5" stroke={color} strokeOpacity="0.45" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    );
  }
  if (visual === 'video') {
    return (
      <svg width="46" height="46" viewBox="0 0 48 48" fill="none" aria-hidden="true">
        <rect x="2" y="2" width="44" height="44" rx="13" fill={color} fillOpacity="0.12" />
        <rect x="10" y="15" width="21" height="18" rx="4" fill="#ffffff" stroke={color} strokeWidth="2" />
        <path d="M31 20.5L38.5 16.5V31.5L31 27.5V20.5Z" fill={color} fillOpacity="0.22" stroke={color} strokeWidth="2" strokeLinejoin="round" />
        <path d="M18.2 20.5L24.5 24L18.2 27.5V20.5Z" fill={color} />
        <circle cx="14.5" cy="19.5" r="1.8" fill="#ef4444" />
      </svg>
    );
  }
  return (
    <svg width="46" height="46" viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <rect x="2" y="2" width="44" height="44" rx="13" fill={color} fillOpacity="0.12" />
      <path
        d="M24 10.5L27.9 18.6L36.8 19.8L30.3 26L31.9 34.8L24 30.6L16.1 34.8L17.7 26L11.2 19.8L20.1 18.6L24 10.5Z"
        fill={color}
        fillOpacity="0.2"
        stroke={color}
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path d="M20.5 24L23 26.5L28 21.5" stroke={color} strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function HeaderCornerPattern({ theme }: { theme: TeacherGuideThemePalette }) {
  return (
    <svg
      width="175"
      height="112"
      viewBox="0 0 175 112"
      fill="none"
      aria-hidden="true"
      style={{ position: 'absolute', right: 0, top: 0, pointerEvents: 'none' }}
    >
      <circle cx="152" cy="18" r="56" fill={theme.primary} fillOpacity="0.09" />
      <circle cx="122" cy="86" r="34" fill={theme.secondary} fillOpacity="0.08" />
      <circle cx="96" cy="22" r="4" fill={theme.accent} fillOpacity="0.32" />
      <circle cx="114" cy="34" r="3" fill={theme.primary} fillOpacity="0.32" />
      <circle cx="80" cy="40" r="2.6" fill={theme.secondary} fillOpacity="0.32" />
      <path
        d="M36 108C76 74 128 84 175 56"
        stroke={theme.primary}
        strokeOpacity="0.18"
        strokeWidth="2"
        strokeDasharray="5 5"
      />
    </svg>
  );
}

function SectionHeading({
  numKh,
  title,
  badge,
  accentColor,
}: {
  numKh: string;
  title: string;
  badge?: string;
  accentColor: string;
}) {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '8px',
        marginBottom: '6px',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
        <span
          style={{
            width: '21px',
            height: '21px',
            borderRadius: '7px',
            background: accentColor,
            color: '#ffffff',
            fontSize: '11.5px',
            fontWeight: 800,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
            lineHeight: 1,
          }}
        >
          {numKh}
        </span>
        <span
          style={{
            fontSize: '13px',
            fontWeight: 800,
            color: '#0f172a',
            letterSpacing: '0.01em',
          }}
        >
          {title}
        </span>
      </div>
      {badge && (
        <span
          style={{
            fontSize: '9.5px',
            fontWeight: 700,
            padding: '2px 8px',
            borderRadius: '999px',
            background: `${accentColor}16`,
            color: accentColor,
            border: `1px solid ${accentColor}38`,
            whiteSpace: 'nowrap',
          }}
        >
          {badge}
        </span>
      )}
    </div>
  );
}

function MonthlyRoadmapGraphic({
  weeks,
  theme,
  prepareDateText,
  hasWeek5,
}: {
  weeks: ReturnType<typeof resolveGuideWeeks>;
  theme: TeacherGuideThemePalette;
  prepareDateText: string;
  hasWeek5: boolean;
}) {
  const nodeMeta: Record<string, { label: string; short: string; items: string[]; color: string; bg: string; isExam?: boolean }> = {
    w1: {
      label: 'សប្តាហ៍ទី ១',
      short: 'W1',
      items: ['Topic ≥១', 'កិច្ចការផ្ទះ', 'វីដេអូ Topic', 'Task ពិសេស'],
      color: theme.primary,
      bg: theme.primarySoft,
    },
    w2: {
      label: 'សប្តាហ៍ទី ២',
      short: 'W2',
      items: ['Topic ≥១', 'កិច្ចការផ្ទះ', 'វីដេអូ Topic', 'Task ពិសេស'],
      color: theme.secondary,
      bg: theme.secondarySoft,
    },
    w3: {
      label: 'សប្តាហ៍ទី ៣',
      short: 'W3',
      items: ['Topic ≥១', 'កិច្ចការផ្ទះ', 'វីដេអូ Topic', 'រៀបចំប្រឡង'],
      color: '#0284c7',
      bg: '#f0f9ff',
    },
    w4: {
      label: 'សប្តាហ៍ទី ៤',
      short: 'W4',
      items: ['ប្រគល់វិញ្ញាសា', 'បញ្ចូលពិន្ទុ', 'ចេញលទ្ធផល', 'បិទបញ្ជីខែ'],
      color: theme.accent,
      bg: theme.accentSoft,
      isExam: true,
    },
    w5: {
      label: 'សប្តាហ៍ទី ៥',
      short: 'W5',
      items: ['Topic បន្ត', 'កិច្ចការផ្ទះ', 'វីដេអូ Topic', 'Task ពិសេស'],
      color: '#059669',
      bg: '#ecfdf5',
    },
  };

  return (
    <div
      style={{
        position: 'relative',
        border: `1.2px solid ${theme.primaryBorder}`,
        borderRadius: '14px',
        background: 'linear-gradient(180deg, #ffffff 0%, #f8fafc 100%)',
        padding: '10px 10px 9px',
      }}
    >
      {/* Top Timeline Connector Line SVG */}
      <svg
        viewBox="0 0 700 22"
        width="100%"
        height="22"
        aria-hidden="true"
        style={{ display: 'block', marginBottom: '4px' }}
      >
        <defs>
          <linearGradient id={`guide-line-${theme.key}`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor={theme.primary} />
            <stop offset="55%" stopColor={theme.secondary} />
            <stop offset="100%" stopColor={theme.accent} />
          </linearGradient>
        </defs>
        <line
          x1="48"
          y1="11"
          x2="652"
          y2="11"
          stroke={`url(#guide-line-${theme.key})`}
          strokeWidth="3.5"
          strokeLinecap="round"
        />
        {weeks.map((wk, idx) => {
          const count = weeks.length;
          const x = count === 1 ? 350 : 70 + (idx * 560) / (count - 1);
          const meta = nodeMeta[wk];
          return (
            <g key={wk}>
              <circle cx={x} cy="11" r="9.5" fill="#ffffff" stroke={meta.color} strokeWidth="2.8" />
              <circle cx={x} cy="11" r="4" fill={meta.color} />
              {idx < count - 1 && (
                <path
                  d={`M ${x + 36} 6.5 L ${x + 43} 11 L ${x + 36} 15.5`}
                  fill="none"
                  stroke={meta.color}
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeOpacity="0.55"
                />
              )}
            </g>
          );
        })}
      </svg>

      {/* Week Cards Grid */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: `repeat(${weeks.length}, minmax(0, 1fr))`,
          gap: hasWeek5 ? '6px' : '8px',
        }}
      >
        {weeks.map((wk) => {
          const meta = nodeMeta[wk];
          return (
            <div
              key={wk}
              style={{
                borderRadius: '10px',
                border: `1.2px solid ${meta.isExam ? `${meta.color}70` : `${meta.color}38`}`,
                background: meta.bg,
                padding: hasWeek5 ? '7px 6px' : '7px 8px',
                display: 'flex',
                flexDirection: 'column',
                gap: '4px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '3px' }}>
                <span style={{ fontSize: hasWeek5 ? '10px' : '11px', fontWeight: 800, color: meta.color }}>
                  {meta.label}
                </span>
                <span
                  style={{
                    fontSize: '8.5px',
                    fontWeight: 800,
                    padding: '1px 5px',
                    borderRadius: '999px',
                    background: meta.color,
                    color: '#ffffff',
                    lineHeight: 1.3,
                  }}
                >
                  {meta.short}
                </span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '2.5px' }}>
                {meta.items.map((txt, i) => (
                  <div
                    key={i}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '4px',
                      fontSize: hasWeek5 ? '8.8px' : '9.5px',
                      color: '#1e293b',
                      fontWeight: 600,
                      lineHeight: 1.3,
                    }}
                  >
                    <span
                      style={{
                        width: '4.5px',
                        height: '4.5px',
                        borderRadius: '50%',
                        background: meta.color,
                        flexShrink: 0,
                      }}
                    />
                    <span>{txt}</span>
                  </div>
                ))}
              </div>
              {meta.isExam && (
                <div
                  style={{
                    marginTop: '1px',
                    fontSize: '8.2px',
                    fontWeight: 800,
                    color: theme.accent,
                    background: '#ffffff',
                    border: `1px solid ${theme.accent}35`,
                    borderRadius: '6px',
                    padding: '2px 4px',
                    textAlign: 'center',
                    lineHeight: 1.25,
                  }}
                >
                  ★ រៀបចំតាំងពី {prepareDateText.replace(/ \(.*\)$/, '')}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export interface TeacherGuideSheetProps {
  config: TeacherMonthlyGuideConfig;
  schoolName: string;
  monthKey: string;
  trackingDoc?: MonthlyTrackingDoc | null;
  examCfg?: ExamScheduleConfig | null;
  forPrintPortal?: boolean;
  pageFilter?: 'both' | 'page1' | 'page2';
}

export default function TeacherGuideSheets({
  config,
  schoolName,
  monthKey,
  trackingDoc,
  examCfg,
  forPrintPortal = false,
  pageFilter = 'both',
}: TeacherGuideSheetProps) {
  const theme = TEACHER_GUIDE_THEMES[config.themeColor] || TEACHER_GUIDE_THEMES.teal;
  const officialSchool = normalizeOfficialSchoolName(schoolName);
  const monthLabel = formatMonthKeyKh(monthKey);
  const weeks = resolveGuideWeeks(config.week5Mode, trackingDoc);
  const hasWeek5 = weeks.includes('w5');
  const examView = buildGuideExamMilestones(config, monthKey, examCfg);

  const showPage1 = pageFilter === 'both' || pageFilter === 'page1';
  const showPage2 = config.showPage2 && (pageFilter === 'both' || pageFilter === 'page2');
  const totalPages = (showPage1 ? 1 : 0) + (showPage2 ? 1 : 0);

  const sheetBaseStyle: React.CSSProperties = {
    width: '210mm',
    height: '297mm',
    minHeight: '297mm',
    maxHeight: '297mm',
    boxSizing: 'border-box',
    background: '#ffffff',
    color: '#0f172a',
    fontFamily: GUIDE_FONT_FAMILY,
    padding: '9mm 10mm 8mm',
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'space-between',
    gap: '3.2mm',
    overflow: 'hidden',
    position: 'relative',
    boxShadow: forPrintPortal ? 'none' : '0 14px 40px rgba(15, 23, 42, 0.14)',
    borderRadius: forPrintPortal ? 0 : '8px',
    printColorAdjust: 'exact',
    WebkitPrintColorAdjust: 'exact',
  };

  return (
    <div
      className="teacher-guide-sheets-stack"
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: forPrintPortal ? 0 : '18px',
      }}
    >
      {/* ===================== PAGE 1: MONTHLY INFOGRAPHIC POSTER ===================== */}
      {showPage1 && (
        <section
          className="teacher-guide-a4-sheet"
          data-guide-sheet="1"
          data-full-text-capture="true"
          style={sheetBaseStyle}
        >
          {/* Decorative Top Accent Bar */}
          <div
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              height: '5px',
              background: `linear-gradient(90deg, ${theme.primary}, ${theme.secondary}, ${theme.accent})`,
            }}
          />

          {/* 1. Header Hero Banner */}
          <header
            style={{
              position: 'relative',
              borderRadius: '14px',
              background: theme.headerBg,
              border: `1.2px solid ${theme.primaryBorder}`,
              padding: '12px 15px',
              overflow: 'hidden',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '12px',
            }}
          >
            <HeaderCornerPattern theme={theme} />
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', position: 'relative', zIndex: 1, minWidth: 0 }}>
              <div
                style={{
                  width: '62px',
                  height: '62px',
                  borderRadius: '16px',
                  background: '#ffffff',
                  border: `2px solid ${theme.primaryBorder}`,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                  boxShadow: '0 4px 12px rgba(15, 23, 42, 0.08)',
                }}
              >
                {/* Native img ensures reliable high-DPI PNG/PDF capture and A4 print */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/logo.png"
                  alt="School logo"
                  width={52}
                  height={52}
                  style={{ width: '50px', height: '50px', objectFit: 'contain' }}
                />
              </div>
              <div style={{ minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                  <span
                    style={{
                      fontSize: '10.5px',
                      fontWeight: 800,
                      color: theme.primaryDark,
                      letterSpacing: '0.01em',
                    }}
                  >
                    {officialSchool}
                  </span>
                  <span style={{ color: '#94a3b8', fontSize: '10px' }}>•</span>
                  <span style={{ fontSize: '10px', fontWeight: 700, color: '#475569' }}>
                    {config.officeName}
                  </span>
                </div>
                <h1
                  style={{
                    margin: '2px 0 3px',
                    fontSize: '20.5px',
                    fontWeight: 800,
                    color: '#0f172a',
                    lineHeight: 1.28,
                  }}
                >
                  {config.title}
                </h1>
                <p
                  style={{
                    margin: 0,
                    fontSize: '10.5px',
                    color: '#334155',
                    fontWeight: 500,
                    lineHeight: 1.4,
                  }}
                >
                  {config.subtitle}
                </p>
                {config.mottoBadge && (
                  <div
                    style={{
                      marginTop: '6px',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '5px',
                      padding: '2.5px 9px',
                      borderRadius: '999px',
                      background: 'rgba(255,255,255,0.88)',
                      border: `1px solid ${theme.primaryBorder}`,
                      fontSize: '9.2px',
                      fontWeight: 700,
                      color: theme.primaryDark,
                    }}
                  >
                    <AppIcon name="sparkles" size={11} style={{ color: theme.primary }} />
                    <span>{config.mottoBadge}</span>
                  </div>
                )}
              </div>
            </div>

            {/* Right Month Badge */}
            <div
              style={{
                position: 'relative',
                zIndex: 1,
                flexShrink: 0,
                background: '#ffffff',
                border: `1.5px solid ${theme.primary}`,
                borderRadius: '12px',
                padding: '7px 12px',
                textAlign: 'center',
                minWidth: '108px',
                boxShadow: '0 4px 12px rgba(15, 23, 42, 0.06)',
              }}
            >
              <div style={{ fontSize: '8.5px', fontWeight: 700, color: '#64748b', marginBottom: '2px' }}>
                ប្រចាំខែ
              </div>
              <div style={{ fontSize: '12.5px', fontWeight: 800, color: theme.primaryDark, lineHeight: 1.3 }}>
                {monthLabel}
              </div>
              <div
                style={{
                  marginTop: '4px',
                  fontSize: '8px',
                  fontWeight: 700,
                  color: examView.hasLiveSchedule ? '#047857' : '#64748b',
                  background: examView.hasLiveSchedule ? '#ecfdf5' : '#f1f5f9',
                  padding: '1.5px 6px',
                  borderRadius: '999px',
                }}
              >
                {examView.hasLiveSchedule ? 'ភ្ជាប់កាលវិភាគប្រឡង' : 'គម្រូស្តង់ដារ'}
              </div>
            </div>
          </header>

          {/* 2. Monthly Visual Roadmap W1 - W4 (W5) */}
          <div>
            <SectionHeading
              numKh="១"
              title={`ទិដ្ឋភាពរួមក្នុង ១ ខែ (${hasWeek5 ? 'សប្តាហ៍ ១ ដល់ ៥' : 'សប្តាហ៍ ១ ដល់ ៤'})`}
              badge="ផែនទីសកម្មភាព"
              accentColor={theme.primary}
            />
            <MonthlyRoadmapGraphic
              weeks={weeks}
              theme={theme}
              prepareDateText={examView.prepareDateText}
              hasWeek5={hasWeek5}
            />
          </div>

          {/* 3. Daily / Ongoing Duties */}
          <div>
            <SectionHeading
              numKh="២"
              title="កិច្ចការប្រចាំថ្ងៃ / ជាប់លាប់ក្នុងប្រព័ន្ធ"
              badge="ធ្វើរៀងរាល់ថ្ងៃរៀន"
              accentColor={theme.secondary}
            />
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: `repeat(${Math.min(config.dailyDuties.length, 4)}, minmax(0, 1fr))`,
                gap: '8px',
              }}
            >
              {config.dailyDuties.map((duty) => (
                <div
                  key={duty.id}
                  style={{
                    borderRadius: '11px',
                    border: `1.2px solid ${duty.color}30`,
                    borderTop: `3px solid ${duty.color}`,
                    background: '#ffffff',
                    padding: '8px 9px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '4px',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '4px' }}>
                    <div
                      style={{
                        width: '28px',
                        height: '28px',
                        borderRadius: '8px',
                        background: `${duty.color}16`,
                        color: duty.color,
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                      }}
                    >
                      <AppIcon name={duty.icon} size={16} />
                    </div>
                    <span
                      style={{
                        fontSize: '8.2px',
                        fontWeight: 700,
                        padding: '1.5px 6px',
                        borderRadius: '999px',
                        background: `${duty.color}12`,
                        color: duty.color,
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {duty.routeHint}
                    </span>
                  </div>
                  <div style={{ fontSize: '10.6px', fontWeight: 800, color: '#0f172a', lineHeight: 1.3 }}>
                    {duty.title}
                  </div>
                  <div style={{ fontSize: '9px', color: '#475569', lineHeight: 1.4 }}>
                    {duty.desc}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* 4. Weekly Core Tracking Pillars (2x2 Graphic Cards) */}
          <div>
            <SectionHeading
              numKh="៣"
              title="សសរស្តម្ភការងារប្រចាំសប្តាហ៍ (ដែលត្រូវតាមដាន & វាយតម្លៃ)"
              badge="តាមដានរៀងរាល់សប្តាហ៍"
              accentColor={theme.primaryDark}
            />
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                gap: '8px',
              }}
            >
              {config.weeklyPillars.map((pillar) => (
                <div
                  key={pillar.id}
                  style={{
                    borderRadius: '13px',
                    border: `1.2px solid ${pillar.color}36`,
                    background: `linear-gradient(135deg, ${pillar.color}0a 0%, #ffffff 55%)`,
                    padding: '9px 11px',
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: '10px',
                  }}
                >
                  <div style={{ flexShrink: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '3px' }}>
                    <PillarMiniIllustration visual={pillar.visual} color={pillar.color} />
                    <span
                      style={{
                        fontSize: '8px',
                        fontWeight: 800,
                        color: pillar.color,
                        background: '#ffffff',
                        border: `1px solid ${pillar.color}40`,
                        borderRadius: '999px',
                        padding: '0.5px 6px',
                      }}
                    >
                      ចំណុច {pillar.numKh}
                    </span>
                  </div>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '5px', flexWrap: 'wrap' }}>
                      <span style={{ fontSize: '11.6px', fontWeight: 800, color: '#0f172a', lineHeight: 1.28 }}>
                        {pillar.title}
                      </span>
                      <span
                        style={{
                          fontSize: '8.2px',
                          fontWeight: 800,
                          padding: '1.5px 6px',
                          borderRadius: '999px',
                          background: pillar.color,
                          color: '#ffffff',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {pillar.freqLabel}
                      </span>
                    </div>
                    <p
                      style={{
                        margin: '3.5px 0 4px',
                        fontSize: '9.4px',
                        color: '#334155',
                        lineHeight: 1.42,
                      }}
                    >
                      {pillar.desc}
                    </p>
                    {pillar.tip && (
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'flex-start',
                          gap: '4px',
                          background: '#ffffff',
                          border: '1px dashed #cbd5e1',
                          borderRadius: '7px',
                          padding: '3px 6px',
                          fontSize: '8.5px',
                          color: '#475569',
                          lineHeight: 1.35,
                        }}
                      >
                        <strong style={{ color: pillar.color, flexShrink: 0 }}>គន្លឹះ៖</strong>
                        <span>{pillar.tip}</span>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* 5. Monthly Exam 3-Stage Process (Week 4) */}
          <div>
            <SectionHeading
              numKh="៤"
              title="ដំណើរការវិញ្ញាសាប្រឡង ៣ ដំណាក់កាល (សប្តាហ៍ទី ៤)"
              badge={examView.hasLiveSchedule ? 'ថ្ងៃកំណត់ផ្ទាល់' : 'រៀបចំចាប់ពីថ្ងៃទី ២០'}
              accentColor={theme.accent}
            />
            <div
              style={{
                borderRadius: '13px',
                border: `1.3px solid ${theme.accent}42`,
                background: 'linear-gradient(135deg, #f5f3ff 0%, #ffffff 48%, #f0fdf4 100%)',
                padding: '9px 11px',
                display: 'flex',
                flexDirection: 'column',
                gap: '7px',
              }}
            >
              {/* Day 20 Auto-Prepare Banner */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '8px',
                  background: '#ffffff',
                  border: `1px solid ${theme.secondary}35`,
                  borderRadius: '9px',
                  padding: '5px 10px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '7px', minWidth: 0 }}>
                  <span
                    style={{
                      width: '24px',
                      height: '24px',
                      borderRadius: '7px',
                      background: `${theme.secondary}16`,
                      color: theme.secondary,
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    <AppIcon name="bell" size={13} />
                  </span>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: '10.2px', fontWeight: 800, color: '#0f172a', lineHeight: 1.25 }}>
                      {config.examPrepareTitle}
                    </div>
                    <div style={{ fontSize: '8.6px', color: '#475569', lineHeight: 1.3 }}>
                      {config.examPrepareDesc}
                    </div>
                  </div>
                </div>
                <span
                  style={{
                    fontSize: '9.2px',
                    fontWeight: 800,
                    color: theme.secondary,
                    background: `${theme.secondary}12`,
                    border: `1px solid ${theme.secondary}35`,
                    borderRadius: '999px',
                    padding: '2.5px 9px',
                    whiteSpace: 'nowrap',
                    flexShrink: 0,
                  }}
                >
                  {examView.prepareDateText}
                </span>
              </div>

              {/* 3 Stage Cards with Inline Arrow Connectors */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 18px 1fr 18px 1fr',
                  alignItems: 'stretch',
                  gap: '2px',
                }}
              >
                {examView.stages.map((st, idx) => (
                  <React.Fragment key={st.key}>
                    <div
                      style={{
                        borderRadius: '10px',
                        background: '#ffffff',
                        border: `1.2px solid ${st.color}42`,
                        padding: '7px 8px',
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'space-between',
                        gap: '4px',
                      }}
                    >
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '5px', marginBottom: '3px' }}>
                          <span
                            style={{
                              width: '19px',
                              height: '19px',
                              borderRadius: '50%',
                              background: st.color,
                              color: '#ffffff',
                              fontSize: '10px',
                              fontWeight: 800,
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              flexShrink: 0,
                            }}
                          >
                            {idx + 1}
                          </span>
                          <span style={{ fontSize: '10px', fontWeight: 800, color: '#0f172a', lineHeight: 1.25 }}>
                            {st.title.replace(/^[១២៣]\.\s*/, '')}
                          </span>
                        </div>
                        <div style={{ fontSize: '8.7px', color: '#475569', lineHeight: 1.38 }}>
                          {st.desc}
                        </div>
                      </div>
                      <div
                        style={{
                          fontSize: '8.4px',
                          fontWeight: 800,
                          padding: '2px 6px',
                          borderRadius: '6px',
                          background: st.hasLiveDate ? `${st.color}16` : '#f1f5f9',
                          color: st.hasLiveDate ? st.color : '#475569',
                          textAlign: 'center',
                        }}
                      >
                        {st.dateText}
                      </div>
                    </div>
                    {idx < examView.stages.length - 1 && (
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                          <path
                            d="M2 8H13M9 4L13.5 8L9 12"
                            stroke={theme.accent}
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </svg>
                      </div>
                    )}
                  </React.Fragment>
                ))}
              </div>
            </div>
          </div>

          {/* 6. Bottom Split Row: Discipline + Admin Extra Note */}
          <div style={{ display: 'grid', gridTemplateColumns: config.extraNoteBody ? '1.15fr 1fr' : '1fr', gap: '9px' }}>
            <div
              style={{
                borderRadius: '11px',
                border: `1.2px solid ${theme.rose}36`,
                background: theme.roseSoft,
                padding: '8px 10px',
                display: 'flex',
                alignItems: 'flex-start',
                gap: '8px',
              }}
            >
              <div
                style={{
                  width: '26px',
                  height: '26px',
                  borderRadius: '8px',
                  background: '#ffffff',
                  color: theme.rose,
                  border: `1px solid ${theme.rose}35`,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <AppIcon name="clock" size={14} />
              </div>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: '10.2px', fontWeight: 800, color: theme.rose, marginBottom: '2px' }}>
                  {config.disciplineTitle}
                </div>
                <div style={{ fontSize: '8.8px', color: '#334155', lineHeight: 1.42 }}>
                  {config.disciplineNote}
                </div>
              </div>
            </div>

            {config.extraNoteBody && (
              <div
                style={{
                  borderRadius: '11px',
                  border: `1.2px solid ${theme.warm}38`,
                  background: theme.warmSoft,
                  padding: '8px 10px',
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: '8px',
                }}
              >
                <div
                  style={{
                    width: '26px',
                    height: '26px',
                    borderRadius: '8px',
                    background: '#ffffff',
                    color: theme.warm,
                    border: `1px solid ${theme.warm}35`,
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <AppIcon name="pin" size={14} />
                </div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: '10.2px', fontWeight: 800, color: theme.warm, marginBottom: '2px' }}>
                    {config.extraNoteTitle || 'ចំណាំបន្ថែម'}
                  </div>
                  <div style={{ fontSize: '8.8px', color: '#334155', lineHeight: 1.42 }}>
                    {config.extraNoteBody}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Footer Page 1 */}
          <footer
            style={{
              borderTop: '1px solid #e2e8f0',
              paddingTop: '5px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '8px',
              fontSize: '8.4px',
              color: '#64748b',
              fontWeight: 600,
            }}
          >
            <span>{config.contactLine || officialSchool}</span>
            <span style={{ color: '#475569' }}>
              {config.portalUrlLabel ? `${config.portalUrlLabel} • ` : ''}
              ទំព័រ ១ / {totalPages}
            </span>
          </footer>
        </section>
      )}

      {/* ===================== PAGE 2: NEW TEACHER ONBOARDING & CHECKLIST ===================== */}
      {showPage2 && (
        <section
          className="teacher-guide-a4-sheet"
          data-guide-sheet="2"
          data-full-text-capture="true"
          style={sheetBaseStyle}
        >
          {/* Decorative Top Accent Bar */}
          <div
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              height: '5px',
              background: `linear-gradient(90deg, ${theme.secondary}, ${theme.primary}, ${theme.accent})`,
            }}
          />

          {/* Compact Header + Teacher Fill-in Info */}
          <header
            style={{
              borderRadius: '13px',
              background: theme.headerBg,
              border: `1.2px solid ${theme.primaryBorder}`,
              padding: '10px 13px',
              display: 'flex',
              flexDirection: 'column',
              gap: '8px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '9px' }}>
                {/* Native img ensures reliable high-DPI PNG/PDF capture and A4 print */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/logo.png"
                  alt="School logo"
                  width={38}
                  height={38}
                  style={{ width: '36px', height: '36px', objectFit: 'contain', background: '#fff', borderRadius: '9px', padding: '2px', border: `1px solid ${theme.primaryBorder}` }}
                />
                <div>
                  <div style={{ fontSize: '9px', fontWeight: 700, color: theme.primaryDark }}>
                    {officialSchool} • {config.officeName}
                  </div>
                  <h2 style={{ margin: 0, fontSize: '15.5px', fontWeight: 800, color: '#0f172a', lineHeight: 1.28 }}>
                    មគ្គុទ្ទេសក៍គ្រូថ្មី & តារាងផ្ទៀងផ្ទាត់ប្រចាំខែ
                  </h2>
                </div>
              </div>
              <span
                style={{
                  fontSize: '9.5px',
                  fontWeight: 800,
                  padding: '4px 10px',
                  borderRadius: '999px',
                  background: '#ffffff',
                  border: `1.2px solid ${theme.primary}`,
                  color: theme.primaryDark,
                  whiteSpace: 'nowrap',
                }}
              >
                {monthLabel}
              </span>
            </div>

            {/* Hand-fillable Teacher Info Strip */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '1.35fr 1fr 0.9fr',
                gap: '8px',
                background: 'rgba(255,255,255,0.88)',
                borderRadius: '9px',
                border: '1px solid #e2e8f0',
                padding: '6px 10px',
                fontSize: '9.5px',
                color: '#334155',
                fontWeight: 700,
              }}
            >
              <div>ឈ្មោះគ្រូ៖ <span style={{ color: '#94a3b8' }}>....................................</span></div>
              <div>មុខវិជ្ជា៖ <span style={{ color: '#94a3b8' }}>............................</span></div>
              <div>ថ្នាក់/វេន៖ <span style={{ color: '#94a3b8' }}>.......................</span></div>
            </div>
          </header>

          {/* Section 1: 6-Step New Teacher Onboarding */}
          <div>
            <SectionHeading
              numKh="១"
              title={config.onboardingTitle}
              badge="សម្រាប់គ្រូថ្មី"
              accentColor={theme.secondary}
            />
            <p style={{ margin: '-2px 0 6px', fontSize: '9.1px', color: '#475569' }}>
              {config.onboardingSubtitle}
            </p>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                gap: '7px',
              }}
            >
              {config.onboardingSteps.map((step) => (
                <div
                  key={step.id}
                  style={{
                    borderRadius: '11px',
                    border: `1.1px solid ${step.color}32`,
                    background: '#ffffff',
                    padding: '7px 9px',
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: '8px',
                    position: 'relative',
                  }}
                >
                  <div
                    style={{
                      width: '30px',
                      height: '30px',
                      borderRadius: '9px',
                      background: `${step.color}16`,
                      color: step.color,
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                      border: `1px solid ${step.color}35`,
                    }}
                  >
                    <AppIcon name={step.icon} size={15} />
                  </div>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '4px' }}>
                      <span style={{ fontSize: '10.2px', fontWeight: 800, color: '#0f172a', lineHeight: 1.26 }}>
                        ជំហាន {step.stepNum}៖ {step.title}
                      </span>
                    </div>
                    <div style={{ fontSize: '8.7px', color: '#475569', lineHeight: 1.38, marginTop: '2px' }}>
                      {step.desc}
                    </div>
                    <div
                      style={{
                        marginTop: '3.5px',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '3px',
                        fontSize: '8px',
                        fontWeight: 700,
                        padding: '1px 6px',
                        borderRadius: '999px',
                        background: `${step.color}12`,
                        color: step.color,
                      }}
                    >
                      <AppIcon name="chevron-right" size={10} />
                      <span>{step.menuPath}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Section 2: Status Legend Bar */}
          <div
            style={{
              borderRadius: '10px',
              background: '#f8fafc',
              border: '1px solid #cbd5e1',
              padding: '6px 10px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '8px',
              flexWrap: 'wrap',
            }}
          >
            <span style={{ fontSize: '9.4px', fontWeight: 800, color: '#0f172a' }}>
              សញ្ញាសម្គាល់ការវាយតម្លៃប្រចាំសប្តាហ៍៖
            </span>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '8.8px', fontWeight: 700, color: '#64748b' }}>
                <span style={{ width: '11px', height: '11px', borderRadius: '3px', border: '1.5px solid #94a3b8', background: '#fff', display: 'inline-block' }} />
                មិនទាន់ធ្វើ
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '8.8px', fontWeight: 700, color: '#b45309' }}>
                <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
                  <rect x="1" y="1" width="10" height="10" rx="2.5" fill="#fef3c7" stroke="#d97706" strokeWidth="1.4" />
                  <path d="M1 1H6V11H1Z" fill="#d97706" fillOpacity="0.4" />
                </svg>
                បានធ្វើខ្លះ (Partial)
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '8.8px', fontWeight: 700, color: '#047857' }}>
                <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
                  <rect x="1" y="1" width="10" height="10" rx="2.5" fill="#10b981" />
                  <path d="M3.2 6.2L5.1 8.1L8.9 4.2" fill="none" stroke="#ffffff" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                រួចរាល់ពេញលេញ
              </span>
            </div>
          </div>

          {/* Section 3: Printable Checklist Matrix */}
          <div>
            <SectionHeading
              numKh="២"
              title={config.checklistTitle}
              badge="ព្រីនធីកដៃ"
              accentColor={theme.primary}
            />
            <div style={{ border: '1.2px solid #cbd5e1', borderRadius: '10px', overflow: 'hidden' }}>
              <table
                style={{
                  width: '100%',
                  borderCollapse: 'collapse',
                  fontSize: '9.2px',
                  tableLayout: 'fixed',
                }}
              >
                <thead>
                  <tr style={{ background: theme.primarySoft }}>
                    <th style={{ textAlign: 'left', padding: '6px 9px', borderBottom: '1.2px solid #cbd5e1', borderRight: '1px solid #cbd5e1', color: theme.primaryDark, fontWeight: 800, width: hasWeek5 ? '42%' : '48%' }}>
                      បញ្ជីកិច្ចការត្រូវបំពេញ
                    </th>
                    <th style={{ textAlign: 'center', padding: '6px 4px', borderBottom: '1.2px solid #cbd5e1', borderRight: '1px solid #cbd5e1', color: theme.primaryDark, fontWeight: 800, width: '13%' }}>
                      កម្រិត
                    </th>
                    {weeks.map((wk) => {
                      const meta = WEEK_META.find((m) => m.key === wk);
                      return (
                        <th
                          key={wk}
                          style={{
                            textAlign: 'center',
                            padding: '6px 2px',
                            borderBottom: '1.2px solid #cbd5e1',
                            borderRight: '1px solid #cbd5e1',
                            color: wk === 'w4' ? theme.accent : theme.primaryDark,
                            fontWeight: 800,
                            background: wk === 'w4' ? theme.accentSoft : theme.primarySoft,
                          }}
                        >
                          {meta?.shortLabel || wk.toUpperCase()}
                        </th>
                      );
                    })}
                    <th style={{ textAlign: 'center', padding: '6px 3px', borderBottom: '1.2px solid #cbd5e1', color: theme.primaryDark, fontWeight: 800, width: '11%' }}>
                      ចំណាំ
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {config.checklistItems.map((row, idx) => {
                    const badge = getGuideChecklistFreqBadge(row.freq);
                    return (
                      <tr key={row.id} style={{ background: idx % 2 === 0 ? '#ffffff' : '#f8fafc' }}>
                        <td style={{ padding: '5.5px 9px', borderBottom: idx === config.checklistItems.length - 1 ? 'none' : '1px solid #e2e8f0', borderRight: '1px solid #e2e8f0', verticalAlign: 'middle' }}>
                          <div style={{ fontWeight: 700, color: '#0f172a', lineHeight: 1.28 }}>{row.label}</div>
                          {row.detail && (
                            <div style={{ fontSize: '8px', color: '#64748b', lineHeight: 1.25 }}>{row.detail}</div>
                          )}
                        </td>
                        <td style={{ padding: '4px', borderBottom: idx === config.checklistItems.length - 1 ? 'none' : '1px solid #e2e8f0', borderRight: '1px solid #e2e8f0', textAlign: 'center', verticalAlign: 'middle' }}>
                          <span
                            style={{
                              display: 'inline-block',
                              fontSize: '7.8px',
                              fontWeight: 800,
                              padding: '1.5px 5px',
                              borderRadius: '999px',
                              background: badge.bg,
                              color: badge.color,
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {badge.label}
                          </span>
                        </td>
                        {weeks.map((wk) => {
                          const isW4Only = row.freq === 'w4' && wk !== 'w4';
                          return (
                            <td
                              key={wk}
                              style={{
                                padding: '4px 2px',
                                borderBottom: idx === config.checklistItems.length - 1 ? 'none' : '1px solid #e2e8f0',
                                borderRight: '1px solid #e2e8f0',
                                textAlign: 'center',
                                verticalAlign: 'middle',
                                background: isW4Only ? '#f1f5f9' : wk === 'w4' ? 'rgba(109,40,217,0.03)' : undefined,
                              }}
                            >
                              {isW4Only ? (
                                <span style={{ color: '#cbd5e1', fontSize: '10px' }}>—</span>
                              ) : (
                                <span
                                  style={{
                                    display: 'inline-block',
                                    width: '14px',
                                    height: '14px',
                                    borderRadius: '3.5px',
                                    border: `1.5px solid ${wk === 'w4' ? theme.accent : '#64748b'}`,
                                    background: '#ffffff',
                                    verticalAlign: 'middle',
                                  }}
                                />
                              )}
                            </td>
                          );
                        })}
                        <td style={{ padding: '4px', borderBottom: idx === config.checklistItems.length - 1 ? 'none' : '1px solid #e2e8f0', verticalAlign: 'middle' }}>
                          <div style={{ borderBottom: '1px dotted #cbd5e1', height: '14px' }} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Section 4: Notes Box + Optional Signature Box */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div
              style={{
                borderRadius: '10px',
                border: '1.1px solid #cbd5e1',
                background: '#ffffff',
                padding: '7px 11px 9px',
              }}
            >
              <div style={{ fontSize: '9.4px', fontWeight: 800, color: '#0f172a', marginBottom: '4px' }}>
                កំណត់ចំណាំផ្ទាល់ខ្លួន / សំណួរត្រូវពិភាក្សាជាមួយការិយាល័យសិក្សា៖
              </div>
              <div style={{ borderBottom: '1px dashed #cbd5e1', height: '18px' }} />
              <div style={{ borderBottom: '1px dashed #cbd5e1', height: '18px' }} />
              <div style={{ borderBottom: '1px dashed #cbd5e1', height: '18px' }} />
            </div>

            {config.showSignatureBox && (
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr',
                  gap: '14px',
                  paddingTop: '2px',
                }}
              >
                <div
                  style={{
                    borderRadius: '10px',
                    border: '1px solid #e2e8f0',
                    background: '#f8fafc',
                    padding: '7px 12px',
                    textAlign: 'center',
                  }}
                >
                  <div style={{ fontSize: '9.2px', fontWeight: 800, color: '#334155' }}>
                    បានអាន និងយល់ច្បាស់ដោយគ្រូបង្រៀន
                  </div>
                  <div style={{ height: '30px' }} />
                  <div style={{ fontSize: '8.4px', color: '#64748b' }}>
                    ហត្ថលេខា & ឈ្មោះ ៖ ......................................
                  </div>
                  <div style={{ fontSize: '8px', color: '#94a3b8', marginTop: '2px' }}>
                    ថ្ងៃទី ......... ខែ ......... ឆ្នាំ ២០........
                  </div>
                </div>

                <div
                  style={{
                    borderRadius: '10px',
                    border: `1px solid ${theme.primaryBorder}`,
                    background: theme.primarySoft,
                    padding: '7px 12px',
                    textAlign: 'center',
                  }}
                >
                  <div style={{ fontSize: '9.2px', fontWeight: 800, color: theme.primaryDark }}>
                    បញ្ជាក់ដោយ {config.issuerName || config.officeName}
                  </div>
                  <div style={{ height: '30px' }} />
                  <div style={{ fontSize: '8.4px', color: '#475569' }}>
                    ហត្ថលេខា & ត្រា ៖ ......................................
                  </div>
                  <div style={{ fontSize: '8px', color: '#64748b', marginTop: '2px' }}>
                    ថ្ងៃទី ......... ខែ ......... ឆ្នាំ ២០........
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Footer Page 2 */}
          <footer
            style={{
              borderTop: '1px solid #e2e8f0',
              paddingTop: '5px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '8px',
              fontSize: '8.4px',
              color: '#64748b',
              fontWeight: 600,
            }}
          >
            <span>{config.contactLine || officialSchool}</span>
            <span style={{ color: '#475569' }}>
              {config.portalUrlLabel ? `${config.portalUrlLabel} • ` : ''}
              ទំព័រ {totalPages} / {totalPages}
            </span>
          </footer>
        </section>
      )}
    </div>
  );
}

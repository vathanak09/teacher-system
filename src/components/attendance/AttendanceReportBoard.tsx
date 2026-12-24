"use client";

import React, { useEffect } from 'react';
import { AppIcon } from '@/components/AppIcons';
import { TeacherAvatar } from '@/components/teacher-tracking/TrackingControls';
import { convertDriveImageLink } from '@/utils/driveLink';
import {
  ATTENDANCE_ACCENT_PALETTES,
  DEFAULT_ATTENDANCE_TYPOGRAPHY,
  PRELOADED_REPORT_FONTS,
  buildReportFontCss,
  type AttendanceBoardSurface,
  type AttendanceReportGroup,
  type AttendanceReportSettings,
  type BuiltAttendanceReport,
  type ResolvedPeriodRange,
  type StudentAbsenceRow,
} from './attendanceReportModel';

export interface AttendanceReportSchoolMeta {
  schoolName: string;
  schoolFullNameKh?: string;
  schoolFullNameEn?: string;
  schoolLogoUrl?: string;
  schoolPhone?: string;
  schoolPhoneSecondary?: string;
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  if (full.length !== 6) return `rgba(3, 105, 161, ${alpha})`;
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  if ([r, g, b].some((v) => Number.isNaN(v))) return `rgba(3, 105, 161, ${alpha})`;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function resolveAccentPalette(settings: AttendanceReportSettings): {
  lightGrad: string;
  darkGrad: string;
  primary: string;
  softBgLight: string;
  softBgDark: string;
} {
  if (settings.accentTheme === 'custom') {
    const start = settings.customAccentStart || '#0369a1';
    const end = settings.customAccentEnd || '#0f766e';
    return {
      lightGrad: `linear-gradient(135deg, ${start} 0%, ${end} 100%)`,
      darkGrad: `linear-gradient(135deg, ${start} 0%, ${end} 100%)`,
      primary: start,
      softBgLight: hexToRgba(start, 0.08),
      softBgDark: hexToRgba(start, 0.16),
    };
  }
  const found =
    ATTENDANCE_ACCENT_PALETTES.find((p) => p.key === settings.accentTheme) ||
    ATTENDANCE_ACCENT_PALETTES[0];
  return found;
}

function resolveBoardSurface(
  surface: AttendanceBoardSurface,
  light: boolean
): { boardBg: string; innerCardBg: string; surfaceBg: string } {
  if (!light) {
    switch (surface) {
      case 'cream':
        return { boardBg: '#171512', innerCardBg: '#1c1917', surfaceBg: '#24201c' };
      case 'cool':
        return { boardBg: '#0c1526', innerCardBg: '#0f172a', surfaceBg: '#17253d' };
      case 'mint':
        return { boardBg: '#0a1b19', innerCardBg: '#0f1f1d', surfaceBg: '#152c29' };
      case 'blush':
        return { boardBg: '#1a1118', innerCardBg: '#1f151d', surfaceBg: '#2a1c27' };
      default:
        return { boardBg: '#0f172a', innerCardBg: '#0f172a', surfaceBg: '#1e293b' };
    }
  }
  switch (surface) {
    case 'cream':
      return { boardBg: '#fffdf7', innerCardBg: '#ffffff', surfaceBg: '#fef9ec' };
    case 'cool':
      return { boardBg: '#f6faff', innerCardBg: '#ffffff', surfaceBg: '#eff6ff' };
    case 'mint':
      return { boardBg: '#f5fdf9', innerCardBg: '#ffffff', surfaceBg: '#ecfdf5' };
    case 'blush':
      return { boardBg: '#fff9fb', innerCardBg: '#ffffff', surfaceBg: '#fff1f2' };
    default:
      return { boardBg: '#ffffff', innerCardBg: '#ffffff', surfaceBg: '#f8fafc' };
  }
}

interface GroupPastelTheme {
  accent: string;
  headerBgLight: string;
  headerBgDark: string;
  theadBgLight: string;
  theadBgDark: string;
  rowAltLight: string;
  rowAltDark: string;
  borderLight: string;
  borderDark: string;
  titleLight: string;
  titleDark: string;
  badgeBgLight: string;
  badgeBgDark: string;
}

/** Curated soft pastel palettes so adjacent classes stand out clearly at a glance. */
const GROUP_PASTEL_THEMES: GroupPastelTheme[] = [
  {
    accent: '#10b981',
    headerBgLight: '#ecfdf5',
    headerBgDark: 'rgba(16, 185, 129, 0.16)',
    theadBgLight: '#f4fdf9',
    theadBgDark: 'rgba(16, 185, 129, 0.08)',
    rowAltLight: '#f8fefb',
    rowAltDark: 'rgba(16, 185, 129, 0.05)',
    borderLight: '#a7f3d0',
    borderDark: 'rgba(52, 211, 153, 0.34)',
    titleLight: '#065f46',
    titleDark: '#6ee7b7',
    badgeBgLight: 'rgba(16, 185, 129, 0.16)',
    badgeBgDark: 'rgba(16, 185, 129, 0.24)',
  },
  {
    accent: '#f59e0b',
    headerBgLight: '#fffbeb',
    headerBgDark: 'rgba(245, 158, 11, 0.16)',
    theadBgLight: '#fefdf5',
    theadBgDark: 'rgba(245, 158, 11, 0.08)',
    rowAltLight: '#fffdf7',
    rowAltDark: 'rgba(245, 158, 11, 0.05)',
    borderLight: '#fde68a',
    borderDark: 'rgba(251, 191, 36, 0.34)',
    titleLight: '#92400e',
    titleDark: '#fcd34d',
    badgeBgLight: 'rgba(245, 158, 11, 0.16)',
    badgeBgDark: 'rgba(245, 158, 11, 0.24)',
  },
  {
    accent: '#8b5cf6',
    headerBgLight: '#f5f3ff',
    headerBgDark: 'rgba(139, 92, 246, 0.17)',
    theadBgLight: '#faf8ff',
    theadBgDark: 'rgba(139, 92, 246, 0.09)',
    rowAltLight: '#fcfaff',
    rowAltDark: 'rgba(139, 92, 246, 0.05)',
    borderLight: '#ddd6fe',
    borderDark: 'rgba(167, 139, 250, 0.36)',
    titleLight: '#5b21b6',
    titleDark: '#c4b5fd',
    badgeBgLight: 'rgba(139, 92, 246, 0.15)',
    badgeBgDark: 'rgba(139, 92, 246, 0.25)',
  },
  {
    accent: '#0ea5e9',
    headerBgLight: '#f0f9ff',
    headerBgDark: 'rgba(14, 165, 233, 0.16)',
    theadBgLight: '#f7fcff',
    theadBgDark: 'rgba(14, 165, 233, 0.08)',
    rowAltLight: '#f9fdff',
    rowAltDark: 'rgba(14, 165, 233, 0.05)',
    borderLight: '#bae6fd',
    borderDark: 'rgba(56, 189, 248, 0.35)',
    titleLight: '#075985',
    titleDark: '#7dd3fc',
    badgeBgLight: 'rgba(14, 165, 233, 0.15)',
    badgeBgDark: 'rgba(14, 165, 233, 0.25)',
  },
  {
    accent: '#f43f5e',
    headerBgLight: '#fff1f2',
    headerBgDark: 'rgba(244, 63, 94, 0.16)',
    theadBgLight: '#fff7f8',
    theadBgDark: 'rgba(244, 63, 94, 0.08)',
    rowAltLight: '#fffafb',
    rowAltDark: 'rgba(244, 63, 94, 0.05)',
    borderLight: '#fecdd3',
    borderDark: 'rgba(251, 113, 133, 0.35)',
    titleLight: '#9f1239',
    titleDark: '#fda4af',
    badgeBgLight: 'rgba(244, 63, 94, 0.14)',
    badgeBgDark: 'rgba(244, 63, 94, 0.24)',
  },
  {
    accent: '#14b8a6',
    headerBgLight: '#f0fdfa',
    headerBgDark: 'rgba(20, 184, 166, 0.16)',
    theadBgLight: '#f7fefe',
    theadBgDark: 'rgba(20, 184, 166, 0.08)',
    rowAltLight: '#f9fefe',
    rowAltDark: 'rgba(20, 184, 166, 0.05)',
    borderLight: '#99f6e4',
    borderDark: 'rgba(45, 212, 191, 0.34)',
    titleLight: '#115e59',
    titleDark: '#5eead4',
    badgeBgLight: 'rgba(20, 184, 166, 0.15)',
    badgeBgDark: 'rgba(20, 184, 166, 0.24)',
  },
  {
    accent: '#6366f1',
    headerBgLight: '#eef2ff',
    headerBgDark: 'rgba(99, 102, 241, 0.17)',
    theadBgLight: '#f6f8ff',
    theadBgDark: 'rgba(99, 102, 241, 0.09)',
    rowAltLight: '#f9faff',
    rowAltDark: 'rgba(99, 102, 241, 0.05)',
    borderLight: '#c7d2fe',
    borderDark: 'rgba(129, 140, 248, 0.36)',
    titleLight: '#3730a3',
    titleDark: '#a5b4fc',
    badgeBgLight: 'rgba(99, 102, 241, 0.15)',
    badgeBgDark: 'rgba(99, 102, 241, 0.25)',
  },
  {
    accent: '#f97316',
    headerBgLight: '#fff7ed',
    headerBgDark: 'rgba(249, 115, 22, 0.16)',
    theadBgLight: '#fffbf5',
    theadBgDark: 'rgba(249, 115, 22, 0.08)',
    rowAltLight: '#fffcf9',
    rowAltDark: 'rgba(249, 115, 22, 0.05)',
    borderLight: '#fed7aa',
    borderDark: 'rgba(251, 146, 60, 0.34)',
    titleLight: '#9a3412',
    titleDark: '#fdba74',
    badgeBgLight: 'rgba(249, 115, 22, 0.15)',
    badgeBgDark: 'rgba(249, 115, 22, 0.24)',
  },
];

export interface AttendanceReportBoardProps {
  report: BuiltAttendanceReport;
  dateRange: ResolvedPeriodRange;
  settings: AttendanceReportSettings;
  school: AttendanceReportSchoolMeta;
  scopeSubtitle?: string;
  isFullModal?: boolean;
}

export default function AttendanceReportBoard({
  report,
  dateRange,
  settings,
  school,
  scopeSubtitle,
  isFullModal = false,
}: AttendanceReportBoardProps) {
  const light = settings.boardTheme !== 'dark';
  const palette = resolveAccentPalette(settings);
  const isDaily = dateRange.dates.length === 1;

  const surfaceColors = resolveBoardSurface(settings.boardSurface || 'white', light);
  const boardBg = surfaceColors.boardBg;
  const cardBg = surfaceColors.innerCardBg;
  const surfaceBg = surfaceColors.surfaceBg;
  const borderCol = light ? '#e2e8f0' : 'rgba(148, 163, 184, 0.22)';
  const textMain = light ? '#0f172a' : '#f8fafc';
  const textSub = light ? '#64748b' : '#94a3b8';

  const typo = settings.typography || DEFAULT_ATTENDANCE_TYPOGRAPHY;
  const h1Style = typo.h1 || DEFAULT_ATTENDANCE_TYPOGRAPHY.h1;
  const h2Style = typo.h2 || DEFAULT_ATTENDANCE_TYPOGRAPHY.h2;
  const h3Style = typo.h3 || DEFAULT_ATTENDANCE_TYPOGRAPHY.h3;
  const bodyStyle = typo.body || DEFAULT_ATTENDANCE_TYPOGRAPHY.body;

  const h1FontCss = buildReportFontCss(h1Style.fontFamily);
  const h2FontCss = buildReportFontCss(h2Style.fontFamily);
  const h3FontCss = buildReportFontCss(h3Style.fontFamily);
  const bodyFontCss = buildReportFontCss(bodyStyle.fontFamily);

  // Dynamically load any custom Google Font not already imported in globals.css
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const families = [
      h1Style.fontFamily,
      h2Style.fontFamily,
      h3Style.fontFamily,
      bodyStyle.fontFamily,
    ];
    for (const rawName of families) {
      const clean = String(rawName || '').trim();
      if (!clean) continue;
      if (PRELOADED_REPORT_FONTS.has(clean.toLowerCase())) continue;
      const slug = clean.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      const linkId = `bsis-report-gfont-${slug}`;
      if (document.getElementById(linkId)) continue;
      const link = document.createElement('link');
      link.id = linkId;
      link.rel = 'stylesheet';
      link.crossOrigin = 'anonymous';
      link.href = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(clean).replace(/%20/g, '+')}:wght@400;500;600;700;800&display=swap`;
      document.head.appendChild(link);
    }
  }, [h1Style.fontFamily, h2Style.fontFamily, h3Style.fontFamily, bodyStyle.fontFamily]);

  const resolveCardTheme = (themeIdx: number): GroupPastelTheme => {
    const base = GROUP_PASTEL_THEMES[themeIdx % GROUP_PASTEL_THEMES.length];
    const mode = settings.cardColorMode || 'pastel-multi';
    if (mode === 'pastel-multi') return base;
    if (mode === 'pastel-vibrant') {
      return {
        ...base,
        headerBgLight: hexToRgba(base.accent, 0.2),
        headerBgDark: hexToRgba(base.accent, 0.28),
        theadBgLight: hexToRgba(base.accent, 0.09),
        theadBgDark: hexToRgba(base.accent, 0.13),
        rowAltLight: hexToRgba(base.accent, 0.05),
        rowAltDark: hexToRgba(base.accent, 0.07),
        borderLight: hexToRgba(base.accent, 0.52),
        borderDark: hexToRgba(base.accent, 0.5),
      };
    }
    if (mode === 'pastel-soft') {
      return {
        ...base,
        headerBgLight: hexToRgba(base.accent, 0.07),
        headerBgDark: hexToRgba(base.accent, 0.1),
        theadBgLight: hexToRgba(base.accent, 0.03),
        theadBgDark: hexToRgba(base.accent, 0.05),
        rowAltLight: hexToRgba(base.accent, 0.025),
        rowAltDark: hexToRgba(base.accent, 0.03),
        borderLight: hexToRgba(base.accent, 0.26),
        borderDark: hexToRgba(base.accent, 0.26),
      };
    }
    if (mode === 'match-accent') {
      const accent = palette.primary;
      return {
        accent,
        headerBgLight: hexToRgba(accent, 0.11),
        headerBgDark: hexToRgba(accent, 0.2),
        theadBgLight: hexToRgba(accent, 0.05),
        theadBgDark: hexToRgba(accent, 0.09),
        rowAltLight: hexToRgba(accent, 0.03),
        rowAltDark: hexToRgba(accent, 0.05),
        borderLight: hexToRgba(accent, 0.34),
        borderDark: hexToRgba(accent, 0.38),
        titleLight: accent,
        titleDark: '#f1f5f9',
        badgeBgLight: hexToRgba(accent, 0.16),
        badgeBgDark: hexToRgba(accent, 0.28),
      };
    }
    // 'clean' classic white / dark neutral cards
    return {
      accent: base.accent,
      headerBgLight: '#f8fafc',
      headerBgDark: 'rgba(148, 163, 184, 0.1)',
      theadBgLight: '#ffffff',
      theadBgDark: 'rgba(148, 163, 184, 0.05)',
      rowAltLight: '#f8fafc',
      rowAltDark: 'rgba(148, 163, 184, 0.05)',
      borderLight: '#e2e8f0',
      borderDark: 'rgba(148, 163, 184, 0.24)',
      titleLight: '#0f172a',
      titleDark: '#f8fafc',
      badgeBgLight: 'rgba(15, 23, 42, 0.08)',
      badgeBgDark: 'rgba(148, 163, 184, 0.2)',
    };
  };

  const reportTitle = settings.customTitle.trim() || dateRange.defaultTitleKh;
  const displaySchoolKh =
    school.schoolFullNameKh?.trim() || school.schoolName?.trim() || 'សាលាអន្តរជាតិប្រេនស្តម';
  const displaySchoolEn = school.schoolFullNameEn?.trim() || '';
  const logoSrc = school.schoolLogoUrl?.trim()
    ? convertDriveImageLink(school.schoolLogoUrl.trim())
    : '/logo.png';
  const phonesLine = [school.schoolPhone?.trim(), school.schoolPhoneSecondary?.trim()]
    .filter(Boolean)
    .join(' / ');

  const generatedDateStr = new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(new Date());

  const showClassCol = settings.showClassName && settings.groupBy !== 'class';
  const showDatesCol = !isDaily && settings.showAbsentDates;
  const showPresentCol = !isDaily && settings.showPresentCount;

  const statusScopeLabel =
    settings.statusScope === 'absent'
      ? 'តែសិស្សអវត្តមានឥតច្បាប់'
      : settings.statusScope === 'permission'
        ? 'តែសិស្សមានច្បាប់'
        : 'អវត្តមាន និង មានច្បាប់';

  const totalMissedPeriodLabel =
    settings.period === 'daily'
      ? 'អវត្តមានសរុបថ្ងៃនេះ'
      : settings.period === 'weekly'
        ? 'អវត្តមានសរុបសប្តាហ៍នេះ'
        : settings.period === 'monthly'
          ? 'អវត្តមានសរុបខែនេះ'
          : isDaily
            ? 'អវត្តមានសរុបថ្ងៃនេះ'
            : 'អវត្តមានសរុប';

  // Decide whether to render multi-group 2-column layout or split a single long table into 2 halves
  const useTwoColGroups =
    report.groups.length >= 2 &&
    (settings.boardColumns === 2 ||
      (settings.boardColumns === 'auto' && report.rows.length >= 4));

  const useSplitSingleTable =
    report.groups.length === 1 &&
    ((settings.boardColumns === 2 && report.rows.length >= 4) ||
      (settings.boardColumns === 'auto' && report.rows.length >= 10));

  const twoColClassName =
    settings.boardColumns === 'auto'
      ? 'attendance-report-two-col is-auto'
      : 'attendance-report-two-col';

  // Greedy balanced packing so Left and Right columns have nearly equal heights
  const packedColumns = (() => {
    if (!useTwoColGroups) return null;
    const left: Array<{ grp: AttendanceReportGroup; themeIdx: number }> = [];
    const right: Array<{ grp: AttendanceReportGroup; themeIdx: number }> = [];
    let leftWeight = 0;
    let rightWeight = 0;
    report.groups.forEach((grp, idx) => {
      const weight = grp.rows.length + 2.3;
      if (leftWeight <= rightWeight) {
        left.push({ grp, themeIdx: idx });
        leftWeight += weight;
      } else {
        right.push({ grp, themeIdx: idx });
        rightWeight += weight;
      }
    });
    return { left, right };
  })();

  const renderRowsTable = (
    rows: StudentAbsenceRow[],
    startIndex: number,
    theme: GroupPastelTheme
  ) => {
    const rowBorderCol = light ? 'rgba(15, 23, 42, 0.07)' : 'rgba(148, 163, 184, 0.16)';
    return (
      <div style={{ overflowX: 'auto' }}>
        <table
          style={{
            width: '100%',
            borderCollapse: 'collapse',
            fontFamily: bodyFontCss,
            fontSize: `${bodyStyle.fontSizePx}px`,
          }}
        >
          <thead>
            <tr
              style={{
                background: light ? theme.theadBgLight : theme.theadBgDark,
                borderBottomWidth: '1px',
                borderBottomStyle: 'solid',
                borderBottomColor: light ? theme.borderLight : theme.borderDark,
                fontFamily: h3FontCss,
                fontSize: `${h3Style.fontSizePx}px`,
                color: h3Style.color || textSub,
              }}
            >
              <th style={{ padding: '0.36rem 0.42rem', textAlign: 'center', width: '34px', fontWeight: h3Style.fontWeight, whiteSpace: 'nowrap' }}>
                ល.រ
              </th>
              {settings.showStudentId && (
                <th style={{ padding: '0.36rem 0.48rem', textAlign: 'left', fontWeight: h3Style.fontWeight, whiteSpace: 'nowrap' }}>
                  អត្តលេខ
                </th>
              )}
              <th style={{ padding: '0.36rem 0.52rem', textAlign: 'left', fontWeight: h3Style.fontWeight, whiteSpace: 'nowrap' }}>
                ឈ្មោះសិស្ស
              </th>
              {settings.showGender && (
                <th style={{ padding: '0.36rem 0.42rem', textAlign: 'center', fontWeight: h3Style.fontWeight, whiteSpace: 'nowrap' }}>
                  ភេទ
                </th>
              )}
              {showClassCol && (
                <th style={{ padding: '0.36rem 0.5rem', textAlign: 'left', fontWeight: h3Style.fontWeight, whiteSpace: 'nowrap' }}>
                  ថ្នាក់រៀន
                </th>
              )}
              <th style={{ padding: '0.36rem 0.5rem', textAlign: 'center', fontWeight: h3Style.fontWeight, whiteSpace: 'nowrap' }}>
                {isDaily ? 'ស្ថានភាព' : 'ចំនួនអវត្តមាន'}
              </th>
              {showDatesCol && (
                <th style={{ padding: '0.36rem 0.52rem', textAlign: 'left', fontWeight: h3Style.fontWeight, whiteSpace: 'nowrap' }}>
                  កាលបរិច្ឆេទ
                </th>
              )}
              {showPresentCol && (
                <th style={{ padding: '0.36rem 0.42rem', textAlign: 'center', fontWeight: h3Style.fontWeight, whiteSpace: 'nowrap' }}>
                  មករៀន
                </th>
              )}
              {settings.showParentPhone && (
                <th style={{ padding: '0.36rem 0.5rem', textAlign: 'left', fontWeight: h3Style.fontWeight, whiteSpace: 'nowrap' }}>
                  ទូរស័ព្ទ
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, localIdx) => {
              const rowNumber = startIndex + localIdx + 1;
              return (
                <tr
                  key={row.rowKey}
                  style={{
                    background:
                      localIdx % 2 === 1
                        ? light
                          ? theme.rowAltLight
                          : theme.rowAltDark
                        : 'transparent',
                    borderBottomWidth: localIdx === rows.length - 1 ? '0px' : '1px',
                    borderBottomStyle: 'solid',
                    borderBottomColor: rowBorderCol,
                  }}
                >
                  <td
                    style={{
                      padding: '0.32rem 0.42rem',
                      textAlign: 'center',
                      fontWeight: 700,
                      color: textSub,
                    }}
                  >
                    {rowNumber}
                  </td>
                  {settings.showStudentId && (
                    <td
                      style={{
                        padding: '0.32rem 0.48rem',
                        fontWeight: 700,
                        color: textSub,
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {row.studentCode || '—'}
                    </td>
                  )}
                  <td style={{ padding: '0.32rem 0.52rem', whiteSpace: 'nowrap' }}>
                    <div
                      data-screenshot-nowrap="true"
                      style={{
                        fontFamily: bodyFontCss,
                        fontWeight: bodyStyle.fontWeight,
                        color: bodyStyle.color || textMain,
                        fontSize: `${bodyStyle.fontSizePx}px`,
                        lineHeight: 1.35,
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {row.fullName}
                    </div>
                    {settings.showEnglishName && row.englishName && (
                      <div
                        data-screenshot-nowrap="true"
                        style={{
                          fontSize: `${Math.max(9, bodyStyle.fontSizePx - 2)}px`,
                          color: textSub,
                          lineHeight: 1.25,
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {row.englishName}
                      </div>
                    )}
                  </td>
                  {settings.showGender && (
                    <td style={{ padding: '0.32rem 0.42rem', textAlign: 'center', whiteSpace: 'nowrap' }}>
                      <span
                        style={{
                          display: 'inline-block',
                          padding: '0.08rem 0.4rem',
                          borderRadius: '999px',
                          fontSize: '0.69rem',
                          fontWeight: 700,
                          background: row.isFemale
                            ? 'rgba(236, 72, 153, 0.12)'
                            : 'rgba(59, 130, 246, 0.12)',
                          color: row.isFemale ? '#db2777' : '#2563eb',
                        }}
                      >
                        {row.gender || '—'}
                      </span>
                    </td>
                  )}
                  {showClassCol && (
                    <td
                      style={{
                        padding: '0.32rem 0.5rem',
                        fontWeight: bodyStyle.fontWeight,
                        color: bodyStyle.color || textMain,
                        whiteSpace: 'nowrap',
                      }}
                    >
                      <div data-screenshot-nowrap="true" style={{ lineHeight: 1.25, whiteSpace: 'nowrap' }}>{row.className}</div>
                      {settings.groupBy === 'flat' && (row.shift || row.teacherName) && (
                        <div data-screenshot-nowrap="true" style={{ fontSize: `${Math.max(9, bodyStyle.fontSizePx - 2)}px`, color: textSub, fontWeight: 600, whiteSpace: 'nowrap' }}>
                          {[row.shift, row.teacherName].filter(Boolean).join(' • ')}
                        </div>
                      )}
                    </td>
                  )}
                  <td style={{ padding: '0.32rem 0.5rem', textAlign: 'center', whiteSpace: 'nowrap' }}>
                    {isDaily ? (
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.22rem',
                          padding: '0.13rem 0.48rem',
                          borderRadius: '999px',
                          fontSize: '0.7rem',
                          fontWeight: 800,
                          background:
                            row.absentCount > 0
                              ? 'rgba(239, 68, 68, 0.14)'
                              : 'rgba(245, 158, 11, 0.16)',
                          color: row.absentCount > 0 ? '#dc2626' : '#b45309',
                        }}
                      >
                        <AppIcon name={row.absentCount > 0 ? 'x-circle' : 'clock'} size={11} />
                        <span>{row.absentCount > 0 ? 'អវត្តមាន (ឥតច្បាប់)' : 'មានច្បាប់'}</span>
                      </span>
                    ) : (
                      <div
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '0.26rem',
                          flexWrap: 'wrap',
                        }}
                      >
                        {row.absentCount > 0 && settings.statusScope !== 'permission' && (
                          <span
                            style={{
                              padding: '0.11rem 0.42rem',
                              borderRadius: '999px',
                              fontSize: '0.69rem',
                              fontWeight: 800,
                              background: 'rgba(239, 68, 68, 0.14)',
                              color: '#dc2626',
                            }}
                          >
                            ឥតច្បាប់ {row.absentCount}
                          </span>
                        )}
                        {row.permissionCount > 0 && settings.statusScope !== 'absent' && (
                          <span
                            style={{
                              padding: '0.11rem 0.42rem',
                              borderRadius: '999px',
                              fontSize: '0.69rem',
                              fontWeight: 800,
                              background: 'rgba(245, 158, 11, 0.16)',
                              color: '#b45309',
                            }}
                          >
                            ច្បាប់ {row.permissionCount}
                          </span>
                        )}
                        <span style={{ fontSize: '0.69rem', fontWeight: 800, color: textSub }}>
                          ({row.totalMissedCount} ថ្ងៃ)
                        </span>
                      </div>
                    )}
                  </td>
                  {showDatesCol && (
                    <td style={{ padding: '0.3rem 0.52rem' }}>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.22rem' }}>
                        {row.missedDates.map((item) => (
                          <span
                            key={`${item.ymd}_${item.status}`}
                            style={{
                              display: 'inline-block',
                              padding: '0.09rem 0.38rem',
                              borderRadius: '5px',
                              fontSize: '0.66rem',
                              fontWeight: 700,
                              background:
                                item.status === 'absent'
                                  ? 'rgba(239, 68, 68, 0.12)'
                                  : 'rgba(245, 158, 11, 0.15)',
                              color: item.status === 'absent' ? '#dc2626' : '#b45309',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {item.shortLabel}
                            {item.status === 'permission' ? ' (ច្បាប់)' : ''}
                          </span>
                        ))}
                      </div>
                    </td>
                  )}
                  {showPresentCol && (
                    <td
                      style={{
                        padding: '0.32rem 0.42rem',
                        textAlign: 'center',
                        fontWeight: 700,
                        color: '#059669',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {row.presentCount} ថ្ងៃ
                    </td>
                  )}
                  {settings.showParentPhone && (
                    <td
                      style={{
                        padding: '0.32rem 0.5rem',
                        fontSize: '0.72rem',
                        color: textMain,
                        whiteSpace: 'nowrap',
                      }}
                    >
                      <div style={{ fontWeight: 700 }}>{row.phoneNum || '—'}</div>
                      {row.parentNames && (
                        <div style={{ fontSize: '0.65rem', color: textSub }}>{row.parentNames}</div>
                      )}
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  };

  const renderGroupCard = (grp: AttendanceReportGroup, themeIdx: number, splitTwoHalves = false) => {
    const theme = resolveCardTheme(themeIdx);
    const cardBorderCol = light ? theme.borderLight : theme.borderDark;
    const mid = splitTwoHalves ? Math.ceil(grp.rows.length / 2) : grp.rows.length;
    const isCleanCard = settings.cardColorMode === 'clean';

    return (
      <div
        key={grp.groupKey}
        style={{
          borderRadius: '13px',
          borderWidth: '1.5px',
          borderStyle: 'solid',
          borderColor: cardBorderCol,
          overflow: 'hidden',
          background: cardBg,
          boxShadow: light
            ? '0 3px 10px rgba(15, 23, 42, 0.04)'
            : '0 4px 14px rgba(0, 0, 0, 0.22)',
        }}
      >
        {/* Top Accent Line */}
        {!isCleanCard && (
          <div style={{ height: '3.5px', background: theme.accent, width: '100%' }} />
        )}

        {/* Group Header Strip */}
        {settings.groupBy !== 'flat' && (
          <div
            style={{
              padding: '0.46rem 0.72rem',
              background: light ? theme.headerBgLight : theme.headerBgDark,
              borderBottomWidth: '1px',
              borderBottomStyle: 'solid',
              borderBottomColor: cardBorderCol,
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '0.45rem',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.48rem', minWidth: 0 }}>
              {settings.groupBy === 'teacher' && grp.teacher ? (
                <TeacherAvatar teacher={grp.teacher} size={26} />
              ) : (
                <span
                  style={{
                    width: '8px',
                    height: '22px',
                    borderRadius: '999px',
                    background: theme.accent,
                    flexShrink: 0,
                  }}
                />
              )}
              <div style={{ minWidth: 0 }}>
                <div
                  style={{
                    fontFamily: h2FontCss,
                    fontSize: `${h2Style.fontSizePx}px`,
                    fontWeight: h2Style.fontWeight,
                    color: h2Style.color || (light ? theme.titleLight : theme.titleDark),
                    lineHeight: 1.28,
                  }}
                >
                  {grp.title}
                </div>
                {grp.subtitle && (
                  <div
                    style={{
                      fontFamily: h3FontCss,
                      fontSize: `${Math.max(9, h3Style.fontSizePx - 1)}px`,
                      color: h3Style.color || textSub,
                      fontWeight: 600,
                      lineHeight: 1.25,
                    }}
                  >
                    {grp.subtitle}
                  </div>
                )}
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.28rem', flexWrap: 'wrap' }}>
              <span
                style={{
                  padding: '0.12rem 0.46rem',
                  borderRadius: '999px',
                  background: light ? theme.badgeBgLight : theme.badgeBgDark,
                  color: light ? theme.titleLight : theme.titleDark,
                  fontSize: '0.69rem',
                  fontWeight: 800,
                }}
              >
                {grp.rows.length} នាក់
              </span>
              {grp.absentInstances > 0 && (
                <span
                  style={{
                    padding: '0.12rem 0.46rem',
                    borderRadius: '999px',
                    background: 'rgba(239, 68, 68, 0.14)',
                    color: '#dc2626',
                    fontSize: '0.69rem',
                    fontWeight: 800,
                  }}
                >
                  ឥតច្បាប់ {grp.absentInstances}
                </span>
              )}
              {grp.permissionInstances > 0 && (
                <span
                  style={{
                    padding: '0.12rem 0.46rem',
                    borderRadius: '999px',
                    background: 'rgba(245, 158, 11, 0.16)',
                    color: '#b45309',
                    fontSize: '0.69rem',
                    fontWeight: 800,
                  }}
                >
                  ច្បាប់ {grp.permissionInstances}
                </span>
              )}
            </div>
          </div>
        )}

        {/* Table Body (1 table OR split cleanly into 2 side-by-side halves when long) */}
        {splitTwoHalves ? (
          <div className={twoColClassName} style={{ gap: 0 }}>
            <div
              style={{
                borderRightWidth: '1px',
                borderRightStyle: 'solid',
                borderRightColor: cardBorderCol,
              }}
            >
              {renderRowsTable(grp.rows.slice(0, mid), 0, theme)}
            </div>
            <div>{renderRowsTable(grp.rows.slice(mid), mid, theme)}</div>
          </div>
        ) : (
          renderRowsTable(grp.rows, 0, theme)
        )}
      </div>
    );
  };

  return (
    <div
      style={{
        background: boardBg,
        color: textMain,
        fontFamily: bodyFontCss,
        borderRadius: '18px',
        borderWidth: '1.5px',
        borderStyle: 'solid',
        borderColor: borderCol,
        boxShadow: isFullModal
          ? '0 25px 50px -12px rgba(0, 0, 0, 0.35)'
          : '0 10px 28px -6px rgba(15, 23, 42, 0.1)',
        overflow: 'hidden',
        maxWidth: isFullModal ? '1320px' : '100%',
        width: '100%',
        margin: '0 auto',
      }}
    >
      {/* 1. Executive School Header Banner */}
      <div
        style={{
          background: light ? palette.lightGrad : palette.darkGrad,
          color: '#ffffff',
          padding: '0.95rem 1.25rem',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.85rem',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.8rem', minWidth: 0 }}>
          {settings.showSchoolLogo && (
            <div
              style={{
                width: '48px',
                height: '48px',
                borderRadius: '12px',
                background: 'rgba(255, 255, 255, 0.94)',
                padding: '4px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
                boxShadow: '0 4px 12px rgba(0, 0, 0, 0.16)',
              }}
            >
              <img
                src={logoSrc}
                alt={displaySchoolKh}
                style={{ width: '100%', height: '100%', objectFit: 'contain' }}
              />
            </div>
          )}

          <div style={{ minWidth: 0 }}>
            <div
              style={{
                fontFamily: h1FontCss,
                fontSize: `${Math.max(10, Math.round(h1Style.fontSizePx * 0.65))}px`,
                fontWeight: 700,
                color: h1Style.color || '#ffffff',
                opacity: 0.92,
                letterSpacing: '0.02em',
              }}
            >
              {displaySchoolKh}
              {displaySchoolEn ? ` • ${displaySchoolEn}` : ''}
            </div>
            <h2
              style={{
                margin: '0.12rem 0 0 0',
                fontFamily: h1FontCss,
                fontSize: `${h1Style.fontSizePx}px`,
                fontWeight: h1Style.fontWeight,
                color: h1Style.color || '#ffffff',
                lineHeight: 1.32,
              }}
            >
              {reportTitle}
            </h2>
            <div
              style={{
                marginTop: '0.36rem',
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                gap: '0.45rem',
                fontSize: '0.75rem',
                fontWeight: 600,
              }}
            >
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.36rem',
                  padding: '0.26rem 0.78rem',
                  borderRadius: '999px',
                  background: 'linear-gradient(135deg, #ffffff 0%, #fef9c3 100%)',
                  color: '#0f172a',
                  borderWidth: '1.5px',
                  borderStyle: 'solid',
                  borderColor: 'rgba(253, 224, 71, 0.9)',
                  boxShadow: '0 4px 12px rgba(0, 0, 0, 0.22)',
                  fontSize: '0.88rem',
                  fontWeight: 800,
                  letterSpacing: '0.01em',
                }}
              >
                <AppIcon name="calendar" size={14} style={{ color: '#b45309' }} />
                <span>{dateRange.periodLabelKh}</span>
              </span>
              <span
                style={{
                  padding: '0.18rem 0.56rem',
                  borderRadius: '999px',
                  background: 'rgba(255, 255, 255, 0.14)',
                  fontSize: '0.72rem',
                }}
              >
                {statusScopeLabel}
              </span>
              {!isDaily && settings.minMissedDays > 1 && (
                <span
                  style={{
                    padding: '0.18rem 0.56rem',
                    borderRadius: '999px',
                    background: 'rgba(251, 191, 36, 0.28)',
                    fontSize: '0.72rem',
                  }}
                >
                  ចាប់ពី {settings.minMissedDays} ថ្ងៃឡើងទៅ
                </span>
              )}
            </div>
            {scopeSubtitle && (
              <div
                style={{
                  marginTop: '0.24rem',
                  fontSize: '0.74rem',
                  fontWeight: 700,
                  opacity: 0.94,
                }}
              >
                {scopeSubtitle}
              </div>
            )}
          </div>
        </div>

        {/* Header Summary Pills */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', alignItems: 'center' }}>
          <div
            style={{
              background: 'rgba(255, 255, 255, 0.2)',
              borderWidth: '1px',
              borderStyle: 'solid',
              borderColor: 'rgba(255, 255, 255, 0.32)',
              padding: '0.3rem 0.75rem',
              borderRadius: '999px',
              fontSize: '0.76rem',
              fontWeight: 800,
            }}
          >
            {totalMissedPeriodLabel}៖ {report.summary.uniqueStudentsMissed} នាក់
          </div>
          {settings.statusScope !== 'permission' && (
            <div
              style={{
                background: 'rgba(244, 63, 94, 0.36)',
                borderWidth: '1px',
                borderStyle: 'solid',
                borderColor: 'rgba(254, 205, 211, 0.45)',
                padding: '0.3rem 0.7rem',
                borderRadius: '999px',
                fontSize: '0.75rem',
                fontWeight: 800,
              }}
            >
              ឥតច្បាប់៖ {report.summary.totalAbsentInstances}
            </div>
          )}
          {settings.statusScope !== 'absent' && (
            <div
              style={{
                background: 'rgba(245, 158, 11, 0.36)',
                borderWidth: '1px',
                borderStyle: 'solid',
                borderColor: 'rgba(253, 230, 138, 0.48)',
                padding: '0.3rem 0.7rem',
                borderRadius: '999px',
                fontSize: '0.75rem',
                fontWeight: 800,
              }}
            >
              មានច្បាប់៖ {report.summary.totalPermissionInstances}
            </div>
          )}
        </div>
      </div>

      {/* 2. Optional 4 Summary KPI Cards (hideable for clean screenshots) */}
      {settings.showSummaryCards && (
        <div
          style={{
            padding: '0.75rem 1.1rem',
            background: light ? palette.softBgLight : palette.softBgDark,
            borderBottomWidth: '1px',
            borderBottomStyle: 'solid',
            borderBottomColor: borderCol,
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(145px, 1fr))',
            gap: '0.55rem',
          }}
        >
          <div
            style={{
              background: cardBg,
              borderRadius: '11px',
              padding: '0.58rem 0.78rem',
              borderWidth: '1px',
              borderStyle: 'solid',
              borderColor: borderCol,
              fontFamily: h3FontCss,
            }}
          >
            <div style={{ fontSize: `${Math.max(10, h3Style.fontSizePx - 1)}px`, fontWeight: h3Style.fontWeight, color: h3Style.color || textSub }}>
              {totalMissedPeriodLabel}
            </div>
            <div style={{ fontSize: '1.12rem', fontWeight: 800, color: textMain, marginTop: '2px' }}>
              {report.summary.uniqueStudentsMissed}{' '}
              <span style={{ fontSize: '0.74rem', fontWeight: 700, color: textSub }}>នាក់</span>
            </div>
            <div style={{ fontSize: '0.67rem', fontWeight: 700, color: textSub, marginTop: '1px' }}>
              <span style={{ color: '#ec4899' }}>ស្រី {report.summary.uniqueFemaleMissed}</span>
              {' • '}
              <span style={{ color: '#3b82f6' }}>ប្រុស {report.summary.uniqueMaleMissed}</span>
            </div>
          </div>

          <div
            style={{
              background: cardBg,
              borderRadius: '11px',
              padding: '0.58rem 0.78rem',
              borderWidth: '1px',
              borderStyle: 'solid',
              borderColor: borderCol,
              fontFamily: h3FontCss,
            }}
          >
            <div style={{ fontSize: `${Math.max(10, h3Style.fontSizePx - 1)}px`, fontWeight: h3Style.fontWeight, color: h3Style.color || textSub }}>
              អវត្តមានឥតច្បាប់
            </div>
            <div style={{ fontSize: '1.12rem', fontWeight: 800, color: '#dc2626', marginTop: '2px' }}>
              {report.summary.totalAbsentInstances}{' '}
              <span style={{ fontSize: '0.74rem', fontWeight: 700, color: textSub }}>
                {isDaily ? 'នាក់' : 'ដង'}
              </span>
            </div>
            <div style={{ fontSize: '0.67rem', fontWeight: 600, color: textSub, marginTop: '1px' }}>
              អវត្តមានដោយគ្មានការសុំច្បាប់
            </div>
          </div>

          <div
            style={{
              background: cardBg,
              borderRadius: '11px',
              padding: '0.58rem 0.78rem',
              borderWidth: '1px',
              borderStyle: 'solid',
              borderColor: borderCol,
              fontFamily: h3FontCss,
            }}
          >
            <div style={{ fontSize: `${Math.max(10, h3Style.fontSizePx - 1)}px`, fontWeight: h3Style.fontWeight, color: h3Style.color || textSub }}>
              សុំច្បាប់ (មានច្បាប់)
            </div>
            <div style={{ fontSize: '1.12rem', fontWeight: 800, color: '#d97706', marginTop: '2px' }}>
              {report.summary.totalPermissionInstances}{' '}
              <span style={{ fontSize: '0.74rem', fontWeight: 700, color: textSub }}>
                {isDaily ? 'នាក់' : 'ដង'}
              </span>
            </div>
            <div style={{ fontSize: '0.67rem', fontWeight: 600, color: textSub, marginTop: '1px' }}>
              បានជូនដំណឹងសុំច្បាប់ត្រឹមត្រូវ
            </div>
          </div>

          <div
            style={{
              background: cardBg,
              borderRadius: '11px',
              padding: '0.58rem 0.78rem',
              borderWidth: '1px',
              borderStyle: 'solid',
              borderColor: borderCol,
              fontFamily: h3FontCss,
            }}
          >
            <div style={{ fontSize: `${Math.max(10, h3Style.fontSizePx - 1)}px`, fontWeight: h3Style.fontWeight, color: h3Style.color || textSub }}>
              ថ្នាក់រៀន & ការស្រង់វត្តមាន
            </div>
            <div style={{ fontSize: '1.12rem', fontWeight: 800, color: palette.primary, marginTop: '2px' }}>
              {report.summary.classesWithAbsenceCount}{' '}
              <span style={{ fontSize: '0.74rem', fontWeight: 700, color: textSub }}>
                ថ្នាក់មានអវត្តមាន
              </span>
            </div>
            <div style={{ fontSize: '0.67rem', fontWeight: 600, color: textSub, marginTop: '1px' }}>
              បានស្រង់ {report.summary.recordedScopedClasses}/{report.summary.totalScopedClasses} ថ្នាក់
            </div>
          </div>
        </div>
      )}

      {/* 3. Report Body: Distinct Pastel Class Cards (1-Column or Balanced 2-Column) */}
      <div style={{ padding: '0.85rem 1.05rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
        {report.rows.length === 0 ? (
          <div
            style={{
              padding: '2.1rem 1.25rem',
              borderRadius: '14px',
              background: light ? '#f0fdf4' : 'rgba(16, 185, 129, 0.1)',
              borderWidth: '1px',
              borderStyle: 'solid',
              borderColor: light ? '#bbf7d0' : 'rgba(16, 185, 129, 0.3)',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.5rem',
              textAlign: 'center',
            }}
          >
            <div
              style={{
                width: '44px',
                height: '44px',
                borderRadius: '50%',
                background: 'rgba(16, 185, 129, 0.18)',
                color: '#059669',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <AppIcon name="check-circle" size={22} />
            </div>
            <div style={{ fontSize: '0.96rem', fontWeight: 800, color: '#059669' }}>
              មិនមានសិស្សអវត្តមានក្នុងអំឡុងពេលនេះទេ!
            </div>
            <div style={{ fontSize: '0.78rem', color: textSub, maxWidth: '460px' }}>
              {report.summary.recordedScopedClasses === 0
                ? 'មិនទាន់មានទិន្នន័យស្រង់វត្តមានសម្រាប់ថ្នាក់ និងកាលបរិច្ឆេទដែលបានជ្រើសនៅឡើយទេ។'
                : `សិស្សទាំងអស់មករៀនពេញលេញ (បានស្រង់វត្តមាន ${report.summary.recordedScopedClasses}/${report.summary.totalScopedClasses} ថ្នាក់)។`}
            </div>
          </div>
        ) : packedColumns ? (
          <div className={twoColClassName}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.72rem', minWidth: 0 }}>
              {packedColumns.left.map(({ grp, themeIdx }) => renderGroupCard(grp, themeIdx, false))}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.72rem', minWidth: 0 }}>
              {packedColumns.right.map(({ grp, themeIdx }) => renderGroupCard(grp, themeIdx, false))}
            </div>
          </div>
        ) : (
          report.groups.map((grp, idx) =>
            renderGroupCard(grp, idx, useSplitSingleTable && idx === 0)
          )
        )}
      </div>

      {/* 4. Parent-Friendly Footer */}
      <div
        style={{
          padding: '0.7rem 1.15rem',
          background: surfaceBg,
          borderTopWidth: '1px',
          borderTopStyle: 'solid',
          borderTopColor: borderCol,
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.5rem',
        }}
      >
        <div
          style={{
            fontFamily: bodyFontCss,
            fontSize: `${Math.max(10, bodyStyle.fontSizePx - 1)}px`,
            fontWeight: 700,
            color: bodyStyle.color || textMain,
            maxWidth: '720px',
          }}
        >
          {settings.showFooterNote && settings.footerNote.trim() ? (
            <span>{settings.footerNote.trim()}</span>
          ) : (
            <span style={{ color: textSub }}>{displaySchoolKh}</span>
          )}
        </div>
        <div style={{ fontSize: '0.7rem', fontWeight: 600, color: textSub, whiteSpace: 'nowrap' }}>
          {phonesLine ? `ទំនាក់ទំនង៖ ${phonesLine} • ` : ''}
          ថ្ងៃចេញរបាយការណ៍៖ {generatedDateStr}
        </div>
      </div>
    </div>
  );
}

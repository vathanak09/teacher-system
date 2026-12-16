"use client";

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { settingsService } from '@/services/db';
import { convertDriveImageLink } from '@/utils/driveLink';
import { formatDateToDMY } from '@/utils/dateFormatter';
import {
  DEFAULT_SCHOOL_PROFILE,
  SchoolProfileInfo,
} from '@/components/settings/SchoolInfoSettingsPanel';
import { AppIcon } from '@/components/AppIcons';
import SearchClearButton from '@/components/SearchClearButton';
import PrintExportControls from '@/components/print/PrintExportControls';
import { collectPrintSheetElements } from '@/utils/printExport';
import {
  getStudentMissingInfo,
  hasRealStudentPhoto,
  isBlankStudentValue,
} from '@/utils/studentMissingInfo';

export interface StudentVerifyRecord {
  id: string;
  studentId?: string;
  fullName?: string;
  englishName?: string;
  gender?: string;
  level?: string;
  shift?: string;
  className?: string;
  enrollDate?: string;
  dob?: string;
  father?: string;
  mother?: string;
  phoneNum?: string;
  transport?: string;
  address?: string;
  contact?: string;
  photo?: string;
  status?: string;
  [key: string]: unknown;
}

export interface ClassVerifyRecord {
  id: string;
  className?: string;
  classCode?: string;
  teacherName?: string;
  shift?: string;
  time?: string;
  studentIds?: string[];
  studentsData?: StudentVerifyRecord[];
}

export interface StudentInfoVerifyPrintModalProps {
  isOpen: boolean;
  onClose: () => void;
  classes: ClassVerifyRecord[];
  allStudents: StudentVerifyRecord[];
  initialClassId?: string | null;
  initialStudentId?: string | null;
}

type LayoutMode = 'a6_portrait' | 'a6_landscape' | 'six_landscape';
type ScopeMode = 'all' | 'missing_only';
type SortMode = 'missing_desc' | 'name_asc' | 'id_asc' | 'gender_female_first';
type BoxStyleId = 'solid' | 'dashed' | 'underline';
type ThemeId = 'popup' | 'navy' | 'bw';

interface LayoutSpec {
  id: LayoutMode;
  shortLabel: string;
  fullLabel: string;
  orientation: 'portrait' | 'landscape';
  cols: number;
  rows: number;
  perPage: number;
  cardWidthMm: number;
  cardHeightMm: number;
}

const LAYOUT_SPECS: Record<LayoutMode, LayoutSpec> = {
  a6_portrait: {
    id: 'a6_portrait',
    shortLabel: 'A6 បញ្ឈរ (4/A4)',
    fullLabel: 'A4 បញ្ឈរ • 4 ប័ណ្ណ A6 (2×2)',
    orientation: 'portrait',
    cols: 2,
    rows: 2,
    perPage: 4,
    cardWidthMm: 105,
    cardHeightMm: 148.5,
  },
  a6_landscape: {
    id: 'a6_landscape',
    shortLabel: 'A6 ផ្ដេក (4/A4)',
    fullLabel: 'A4 ផ្ដេក • 4 ប័ណ្ណ A6 (2×2)',
    orientation: 'landscape',
    cols: 2,
    rows: 2,
    perPage: 4,
    cardWidthMm: 148.5,
    cardHeightMm: 105,
  },
  six_landscape: {
    id: 'six_landscape',
    shortLabel: 'A4 ផ្ដេក (ចែក 6)',
    fullLabel: 'A4 ផ្ដេក • ចែកជា 6 ប័ណ្ណ (3×2)',
    orientation: 'landscape',
    cols: 3,
    rows: 2,
    perPage: 6,
    cardWidthMm: 99,
    cardHeightMm: 105,
  },
};

interface SlipTheme {
  id: ThemeId;
  label: string;
  accent: string;
  headerBg: string;
  headerText: string;
  headerBorder: string;
  nameColor: string;
  sec1Bg: string;
  sec1Border: string;
  sec1Title: string;
  sec2Bg: string;
  sec2Border: string;
  sec2Title: string;
  sec3Bg: string;
  sec3Border: string;
  sec3Title: string;
  badgeBg: string;
  badgeText: string;
  missingBg: string;
  missingText: string;
  missingBorder: string;
  okBg: string;
  okText: string;
  boxBorder: string;
  boxBg: string;
}

const SLIP_THEMES: SlipTheme[] = [
  {
    id: 'popup',
    label: 'ពណ៌ដើម (ដូច Pop-up)',
    accent: '#4f46e5',
    headerBg: '#eef2ff',
    headerText: '#312e81',
    headerBorder: '#c7d2fe',
    nameColor: '#3730a3',
    sec1Bg: '#f5f3ff',
    sec1Border: '#ddd6fe',
    sec1Title: '#6d28d9',
    sec2Bg: '#fdf2f8',
    sec2Border: '#fbcfe8',
    sec2Title: '#be185d',
    sec3Bg: '#eff6ff',
    sec3Border: '#bfdbfe',
    sec3Title: '#1d4ed8',
    badgeBg: '#e0e7ff',
    badgeText: '#3730a3',
    missingBg: '#fef2f2',
    missingText: '#dc2626',
    missingBorder: '#fecaca',
    okBg: '#ecfdf5',
    okText: '#047857',
    boxBorder: '#64748b',
    boxBg: '#ffffff',
  },
  {
    id: 'navy',
    label: 'ខៀវផ្លូវការ',
    accent: '#1e3a8a',
    headerBg: '#1e293b',
    headerText: '#ffffff',
    headerBorder: '#0f172a',
    nameColor: '#0f172a',
    sec1Bg: '#f8fafc',
    sec1Border: '#cbd5e1',
    sec1Title: '#1e3a8a',
    sec2Bg: '#f8fafc',
    sec2Border: '#cbd5e1',
    sec2Title: '#0f766e',
    sec3Bg: '#f8fafc',
    sec3Border: '#cbd5e1',
    sec3Title: '#334155',
    badgeBg: '#dbeafe',
    badgeText: '#1e40af',
    missingBg: '#fef2f2',
    missingText: '#b91c1c',
    missingBorder: '#fca5a5',
    okBg: '#ecfdf5',
    okText: '#065f46',
    boxBorder: '#475569',
    boxBg: '#ffffff',
  },
  {
    id: 'bw',
    label: 'ស-ខ្មៅ (សន្សំទឹកថ្នាំ)',
    accent: '#111827',
    headerBg: '#f3f4f6',
    headerText: '#111827',
    headerBorder: '#9ca3af',
    nameColor: '#111827',
    sec1Bg: '#ffffff',
    sec1Border: '#9ca3af',
    sec1Title: '#111827',
    sec2Bg: '#ffffff',
    sec2Border: '#9ca3af',
    sec2Title: '#111827',
    sec3Bg: '#ffffff',
    sec3Border: '#9ca3af',
    sec3Title: '#111827',
    badgeBg: '#f3f4f6',
    badgeText: '#111827',
    missingBg: '#f3f4f6',
    missingText: '#111827',
    missingBorder: '#6b7280',
    okBg: '#f3f4f6',
    okText: '#111827',
    boxBorder: '#374151',
    boxBg: '#ffffff',
  },
];

// A4 exact CSS cm & 96dpi px dimensions
const A4_DIMS = {
  portrait: { wCm: '21cm', hCm: '29.7cm', wPx: 793.7, hPx: 1122.52 },
  landscape: { wCm: '29.7cm', hCm: '21cm', wPx: 1122.52, hPx: 793.7 },
};

const KANTUMRUY_FONT = "'Kantumruy Pro', sans-serif";

const DEFAULT_NOTE =
  'សូមពិនិត្យផ្ទៀងផ្ទាត់ព័ត៌មានខាងលើ និងបំពេញដោយដៃក្នុងប្រអប់ទទេ ឬកែតម្រូវបើខុស រួចប្រគល់ជូនគ្រូវិញ។';

function getClassMemberIds(cls: ClassVerifyRecord | null | undefined): string[] {
  if (!cls) return [];
  if (Array.isArray(cls.studentIds) && cls.studentIds.length > 0) {
    return cls.studentIds.filter(Boolean);
  }
  if (Array.isArray(cls.studentsData) && cls.studentsData.length > 0) {
    return cls.studentsData.map((s) => s?.id).filter((id): id is string => Boolean(id));
  }
  return [];
}

function resolvePrintablePhotoSrc(rawUrl?: string | null): {
  proxySrc: string;
  directSrc: string;
} {
  const raw = String(rawUrl || '').trim();
  if (!raw) return { proxySrc: '', directSrc: '' };
  if (raw.startsWith('/') || raw.startsWith('data:') || raw.startsWith('blob:')) {
    return { proxySrc: raw, directSrc: raw };
  }
  const direct = convertDriveImageLink(raw);
  return {
    proxySrc: `/api/proxy-image?url=${encodeURIComponent(direct)}`,
    directSrc: direct,
  };
}

function getTodayFormatted(): string {
  const d = new Date();
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

function pt(base: number, scale: number): string {
  return `${(base * scale).toFixed(2)}pt`;
}

function SlipStudentPhoto({
  rawUrl,
  name,
  theme,
  layoutMode,
}: {
  rawUrl?: string | null;
  name: string;
  theme: SlipTheme;
  layoutMode: LayoutMode;
}) {
  const realPhoto = hasRealStudentPhoto(rawUrl);
  const { proxySrc, directSrc } = resolvePrintablePhotoSrc(realPhoto ? rawUrl : '');
  const [fallbackBySrc, setFallbackBySrc] = useState<
    Record<string, 'direct' | 'none' | undefined>
  >({});

  const srcState: 'proxy' | 'direct' | 'none' = !proxySrc
    ? 'none'
    : (fallbackBySrc[proxySrc] ?? 'proxy');

  const activeSrc =
    srcState === 'proxy' ? proxySrc : srcState === 'direct' ? directSrc : '';

  const widthMm =
    layoutMode === 'six_landscape' ? '12.5mm' : layoutMode === 'a6_landscape' ? '14mm' : '16.5mm';
  const heightMm =
    layoutMode === 'six_landscape' ? '15mm' : layoutMode === 'a6_landscape' ? '17mm' : '20mm';

  if (!activeSrc) {
    return (
      <div
        style={{
          width: widthMm,
          height: heightMm,
          borderRadius: '1.8mm',
          borderWidth: '0.85pt',
          borderStyle: 'dashed',
          borderColor: theme.boxBorder,
          background: theme.boxBg,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          textAlign: 'center',
          padding: '0.8mm',
          boxSizing: 'border-box',
          flexShrink: 0,
          color: '#475569',
          fontFamily: KANTUMRUY_FONT,
        }}
      >
        <span style={{ fontSize: '5.8pt', fontWeight: 700, lineHeight: 1.3 }}>
          ខ្វះរូបថត
        </span>
        <span style={{ fontSize: '5pt', fontWeight: 600, opacity: 0.85, lineHeight: 1.25 }}>
          បិទ 3×4
        </span>
      </div>
    );
  }

  return (
    <div
      style={{
        width: widthMm,
        height: heightMm,
        borderRadius: '1.8mm',
        overflow: 'hidden',
        borderWidth: '1pt',
        borderStyle: 'solid',
        borderColor: theme.accent,
        background: '#f8fafc',
        flexShrink: 0,
      }}
    >
      <img
        src={activeSrc}
        alt={name}
        crossOrigin="anonymous"
        onError={() => {
          if (srcState === 'proxy' && directSrc && directSrc !== proxySrc) {
            setFallbackBySrc((prev) => ({ ...prev, [proxySrc]: 'direct' }));
          } else {
            setFallbackBySrc((prev) => ({ ...prev, [proxySrc]: 'none' }));
          }
        }}
        style={{
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          objectPosition: 'center top',
          display: 'block',
        }}
      />
    </div>
  );
}

function getWriteBoxStyle(
  boxStyle: BoxStyleId,
  theme: SlipTheme,
  heightMm: string
): React.CSSProperties {
  if (boxStyle === 'underline') {
    return {
      width: '100%',
      height: heightMm,
      borderBottomWidth: '0.85pt',
      borderBottomStyle: 'solid',
      borderBottomColor: theme.boxBorder,
      background: 'transparent',
      boxSizing: 'border-box',
    };
  }
  return {
    width: '100%',
    height: heightMm,
    borderWidth: '0.75pt',
    borderStyle: boxStyle === 'dashed' ? 'dashed' : 'solid',
    borderColor: theme.boxBorder,
    borderRadius: '1mm',
    background: theme.boxBg,
    boxSizing: 'border-box',
  };
}

function VerifyFieldRow({
  label,
  value,
  boxStyle,
  theme,
  layoutMode,
  fontScale,
  tall = false,
  inlineMissing = false,
}: {
  label: string;
  value: unknown;
  boxStyle: BoxStyleId;
  theme: SlipTheme;
  layoutMode: LayoutMode;
  fontScale: number;
  tall?: boolean;
  inlineMissing?: boolean;
}) {
  const missing = isBlankStudentValue(value);
  const isSix = layoutMode === 'six_landscape';
  const isA6Land = layoutMode === 'a6_landscape';

  const labelSize = isSix ? pt(6.7, fontScale) : isA6Land ? pt(7.0, fontScale) : pt(7.3, fontScale);
  const valueSize = isSix ? pt(7.1, fontScale) : isA6Land ? pt(7.5, fontScale) : pt(7.9, fontScale);

  if (!missing) {
    return (
      <div
        style={{
          display: 'flex',
          alignItems: 'baseline',
          justifyContent: 'space-between',
          gap: '1.2mm',
          lineHeight: 1.42,
          paddingTop: '0.15mm',
          paddingBottom: '0.15mm',
          fontFamily: KANTUMRUY_FONT,
        }}
      >
        <span
          style={{
            fontSize: labelSize,
            color: '#475569',
            fontWeight: 600,
            flexShrink: 0,
            lineHeight: 1.42,
          }}
        >
          {label}៖
        </span>
        <span
          style={{
            fontSize: valueSize,
            color: '#0f172a',
            fontWeight: 700,
            textAlign: 'right',
            wordBreak: 'break-word',
            overflowWrap: 'anywhere',
            lineHeight: 1.42,
          }}
        >
          {String(value).trim()}
        </span>
      </div>
    );
  }

  // On 6-up landscape (compact vertical budget), keep label + box inline on same row unless tall
  if (inlineMissing) {
    const inlineHeight = tall ? '5.4mm' : '4.6mm';
    return (
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '1.2mm',
          lineHeight: 1.38,
          fontFamily: KANTUMRUY_FONT,
        }}
      >
        <span
          style={{
            fontSize: labelSize,
            color: theme.id === 'bw' ? '#111827' : '#b91c1c',
            fontWeight: 700,
            flexShrink: 0,
            lineHeight: 1.38,
          }}
        >
          {label}៖
        </span>
        <div style={{ flex: 1, minWidth: '14mm', ...getWriteBoxStyle(boxStyle, theme, inlineHeight) }} />
      </div>
    );
  }

  const boxHeight = tall
    ? isA6Land
      ? '9.5mm'
      : '8.2mm'
    : isA6Land
      ? '5.2mm'
      : '5.8mm';

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '0.45mm',
        fontFamily: KANTUMRUY_FONT,
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'baseline',
          justifyContent: 'space-between',
          gap: '1mm',
          lineHeight: 1.35,
        }}
      >
        <span
          style={{
            fontSize: labelSize,
            color: theme.id === 'bw' ? '#111827' : '#b91c1c',
            fontWeight: 700,
            lineHeight: 1.35,
          }}
        >
          {label}៖
        </span>
        <span
          style={{
            fontSize: pt(5.3, fontScale),
            color: '#64748b',
            fontWeight: 600,
            flexShrink: 0,
          }}
        >
          សូមបំពេញ
        </span>
      </div>
      <div style={getWriteBoxStyle(boxStyle, theme, boxHeight)} />
    </div>
  );
}

export default function StudentInfoVerifyPrintModal(
  props: StudentInfoVerifyPrintModalProps
) {
  if (!props.isOpen || typeof document === 'undefined') return null;
  return (
    <StudentInfoVerifyPrintModalInner
      key={`${props.initialClassId || 'all'}__${props.initialStudentId || 'all'}`}
      {...props}
    />
  );
}

function StudentInfoVerifyPrintModalInner({
  isOpen,
  onClose,
  classes,
  allStudents,
  initialClassId,
  initialStudentId,
}: StudentInfoVerifyPrintModalProps) {
  const sortedClasses = useMemo(() => {
    return [...(classes || [])].sort((a, b) =>
      String(a?.className || a?.classCode || '').localeCompare(
        String(b?.className || b?.classCode || ''),
        'km',
        { numeric: true }
      )
    );
  }, [classes]);

  const [selectedClassId, setSelectedClassId] = useState<string>(() => {
    if (initialClassId && classes.some((c) => c.id === initialClassId)) {
      return initialClassId;
    }
    return sortedClasses[0]?.id || '';
  });
  const [classSearch, setClassSearch] = useState('');
  const [layoutMode, setLayoutMode] = useState<LayoutMode>('a6_portrait');
  const [fontScale, setFontScale] = useState<number>(1.05);
  const [scopeMode, setScopeMode] = useState<ScopeMode>('all');
  const [sortMode, setSortMode] = useState<SortMode>('name_asc');
  const [boxStyle, setBoxStyle] = useState<BoxStyleId>('solid');
  const [themeId, setThemeId] = useState<ThemeId>('popup');

  const [hideDroppedOut, setHideDroppedOut] = useState<boolean>(true);
  const [showPhoto, setShowPhoto] = useState<boolean>(true);
  const [showCutLines, setShowCutLines] = useState<boolean>(true);
  const [showMissingBadge, setShowMissingBadge] = useState<boolean>(true);
  const [showSignatureFooter, setShowSignatureFooter] = useState<boolean>(true);
  const [showInstructionNote, setShowInstructionNote] = useState<boolean>(true);
  const [customTitle, setCustomTitle] = useState<string>('ប័ណ្ណផ្ទៀងផ្ទាត់ព័ត៌មានសិស្ស');
  const [instructionNote, setInstructionNote] = useState<string>(DEFAULT_NOTE);

  const [excludedStudentIds, setExcludedStudentIds] = useState<Record<string, boolean>>({});
  const [singleStudentFocusId, setSingleStudentFocusId] = useState<string | null>(
    () => initialStudentId || null
  );
  const [showStudentPicker, setShowStudentPicker] = useState<boolean>(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(true);
  const [previewScale, setPreviewScale] = useState<number>(0.85);
  const [schoolProfile, setSchoolProfile] = useState<SchoolProfileInfo>(DEFAULT_SCHOOL_PROFILE);
  const portalRootRef = useRef<HTMLDivElement>(null);

  const layoutSpec = LAYOUT_SPECS[layoutMode];
  const orientation = layoutSpec.orientation;

  // Subscribe to school branding info
  useEffect(() => {
    if (!isOpen) return;
    const unsub = settingsService.subscribeOne('schoolInfo', (data: Partial<SchoolProfileInfo> | null) => {
      if (data) setSchoolProfile({ ...DEFAULT_SCHOOL_PROFILE, ...data });
    });
    return () => unsub();
  }, [isOpen]);

  // Inject dynamic @page A4 portrait/landscape CSS rule while modal is open
  useEffect(() => {
    if (!isOpen || typeof document === 'undefined') return;
    const styleId = 'bsis-a4-landscape-page-rule';
    let styleEl = document.getElementById(styleId) as HTMLStyleElement | null;
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = styleId;
      document.head.appendChild(styleEl);
    }
    styleEl.textContent = `@page { size: A4 ${orientation}; margin: 0; }`;
    return () => {
      const el = document.getElementById(styleId);
      if (el) el.remove();
      document.body.classList.remove('printing-receipt-a4');
    };
  }, [isOpen, orientation]);

  // Responsive preview scaling
  useEffect(() => {
    if (!isOpen || typeof window === 'undefined') return;
    const calcScale = () => {
      const sideOffset = isSidebarOpen && window.innerWidth >= 960 ? 390 : 48;
      const availW = Math.max(300, window.innerWidth - sideOffset);
      const sheetW = A4_DIMS[orientation].wPx;
      setPreviewScale(Math.min(1.05, availW / sheetW));
    };
    calcScale();
    window.addEventListener('resize', calcScale);
    return () => window.removeEventListener('resize', calcScale);
  }, [isOpen, isSidebarOpen, orientation]);

  const activeClass = useMemo(
    () => sortedClasses.find((c) => c.id === selectedClassId) || sortedClasses[0] || null,
    [sortedClasses, selectedClassId]
  );

  const filteredClasses = useMemo(() => {
    const q = classSearch.trim().toLowerCase();
    if (!q) return sortedClasses;
    return sortedClasses.filter((c) => {
      const text = `${c.className || ''} ${c.classCode || ''} ${c.teacherName || ''} ${c.shift || ''}`.toLowerCase();
      return text.includes(q);
    });
  }, [sortedClasses, classSearch]);

  const studentById = useMemo(() => {
    const map = new Map<string, StudentVerifyRecord>();
    (allStudents || []).forEach((s) => {
      if (s?.id) map.set(s.id, s);
    });
    return map;
  }, [allStudents]);

  const rawClassStudents = useMemo(() => {
    if (!activeClass) return [];
    const memberIds = Array.from(new Set(getClassMemberIds(activeClass)));
    return memberIds
      .map((id) => {
        const found = studentById.get(id);
        if (found) return found;
        const fallback = Array.isArray(activeClass.studentsData)
          ? activeClass.studentsData.find((x) => x?.id === id)
          : null;
        return fallback || null;
      })
      .filter((x): x is StudentVerifyRecord => Boolean(x));
  }, [activeClass, studentById]);

  const activeStudentsInClass = useMemo(() => {
    return rawClassStudents.filter((s) => {
      if (hideDroppedOut && (s.status === 'ឈប់រៀន' || s.status === 'លុបចេញ')) {
        return false;
      }
      return true;
    });
  }, [rawClassStudents, hideDroppedOut]);

  const missingOnlyCount = useMemo(
    () => activeStudentsInClass.filter((s) => getStudentMissingInfo(s).count > 0).length,
    [activeStudentsInClass]
  );

  const filteredAndSortedStudents = useMemo(() => {
    let list = activeStudentsInClass.filter((s) => {
      if (singleStudentFocusId) {
        return s.id === singleStudentFocusId;
      }
      if (scopeMode === 'missing_only' && getStudentMissingInfo(s).count === 0) {
        return false;
      }
      return true;
    });

    list = [...list].sort((a, b) => {
      if (sortMode === 'missing_desc') {
        const diff = getStudentMissingInfo(b).count - getStudentMissingInfo(a).count;
        if (diff !== 0) return diff;
        return String(a.fullName || '').localeCompare(String(b.fullName || ''), 'km');
      }
      if (sortMode === 'id_asc') {
        return String(a.studentId || '').localeCompare(String(b.studentId || ''), 'en', {
          numeric: true,
        });
      }
      if (sortMode === 'gender_female_first') {
        const ag = a.gender === 'ស្រី' ? 0 : 1;
        const bg = b.gender === 'ស្រី' ? 0 : 1;
        if (ag !== bg) return ag - bg;
        return String(a.fullName || '').localeCompare(String(b.fullName || ''), 'km');
      }
      return String(a.fullName || a.englishName || '').localeCompare(
        String(b.fullName || b.englishName || ''),
        'km'
      );
    });

    return list;
  }, [activeStudentsInClass, scopeMode, sortMode, singleStudentFocusId]);

  const printableStudents = useMemo(
    () => filteredAndSortedStudents.filter((s) => !excludedStudentIds[s.id]),
    [filteredAndSortedStudents, excludedStudentIds]
  );

  // Chunk students by layout perPage (4 or 6 slips per A4 sheet)
  const pages = useMemo(() => {
    if (printableStudents.length === 0) return [[]] as StudentVerifyRecord[][];
    const chunks: StudentVerifyRecord[][] = [];
    for (let i = 0; i < printableStudents.length; i += layoutSpec.perPage) {
      chunks.push(printableStudents.slice(i, i + layoutSpec.perPage));
    }
    return chunks;
  }, [printableStudents, layoutSpec.perPage]);

  const activeTheme = useMemo(
    () => SLIP_THEMES.find((t) => t.id === themeId) || SLIP_THEMES[0],
    [themeId]
  );

  const logoObj = useMemo(
    () => resolvePrintablePhotoSrc(schoolProfile.schoolLogoUrl || '/logo.png'),
    [schoolProfile.schoolLogoUrl]
  );

  if (!isOpen || typeof document === 'undefined') return null;

  const sheetSpec = A4_DIMS[orientation];
  const isSixUp = layoutMode === 'six_landscape';
  const isA6Landscape = layoutMode === 'a6_landscape';
  const classDisplayLabel = activeClass
    ? activeClass.classCode && activeClass.className && activeClass.classCode !== activeClass.className
      ? `${activeClass.className} (${activeClass.classCode})`
      : activeClass.className || activeClass.classCode || '-'
    : '-';
  const todayStr = getTodayFormatted();

  const handlePrint = () => {
    if (typeof window === 'undefined') return;
    const styleId = 'bsis-a4-landscape-page-rule';
    let styleEl = document.getElementById(styleId) as HTMLStyleElement | null;
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = styleId;
      document.head.appendChild(styleEl);
    }
    styleEl.textContent = `@page { size: A4 ${orientation}; margin: 0; }`;
    document.body.classList.add('printing-receipt-a4');

    let done = false;
    const cleanup = () => {
      if (done) return;
      done = true;
      document.body.classList.remove('printing-receipt-a4');
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    window.print();
    setTimeout(cleanup, 1200);
  };

  const cardCtrlStyle: React.CSSProperties = {
    background: '#1e293b',
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: '#334155',
    borderRadius: '10px',
    padding: '0.68rem',
    display: 'flex',
    flexDirection: 'column',
    gap: '0.45rem',
  };

  const inputCtrlStyle: React.CSSProperties = {
    background: '#0f172a',
    color: '#f8fafc',
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: '#334155',
    borderRadius: '7px',
    padding: '0.38rem 0.55rem',
    fontSize: '0.76rem',
    outline: 'none',
    boxSizing: 'border-box',
  };

  const renderSlipCard = (student: StudentVerifyRecord, orderNum: number, slotIndex: number) => {
    const isNotFirstCol = slotIndex % layoutSpec.cols !== 0;
    const isNotFirstRow = slotIndex >= layoutSpec.cols;
    const missing = getStudentMissingInfo(student);
    const enrollFormatted = !isBlankStudentValue(student.enrollDate)
      ? formatDateToDMY(student.enrollDate)
      : '';
    const classNameVal = activeClass?.className || student.className;
    const teacherNameVal = activeClass?.teacherName;
    const shiftVal = student.shift || activeClass?.shift;

    const cutLineBorderColor = showCutLines ? '#94a3b8' : 'transparent';

    const schoolNameSize = isSixUp
      ? pt(7.0, fontScale)
      : isA6Landscape
        ? pt(7.4, fontScale)
        : pt(7.8, fontScale);
    const titleSubSize = isSixUp ? pt(5.6, fontScale) : pt(6.1, fontScale);
    const khNameSize = isSixUp
      ? pt(9.5, fontScale)
      : isA6Landscape
        ? pt(10.6, fontScale)
        : pt(11.4, fontScale);
    const enNameSize = isSixUp
      ? pt(7.2, fontScale)
      : isA6Landscape
        ? pt(7.8, fontScale)
        : pt(8.4, fontScale);
    const secTitleSize = isSixUp
      ? pt(6.9, fontScale)
      : isA6Landscape
        ? pt(7.2, fontScale)
        : pt(7.7, fontScale);
    const badgeSize = isSixUp ? pt(6.0, fontScale) : pt(6.4, fontScale);

    return (
      <div
        key={student.id || `slot-${orderNum}`}
        style={{
          width: `${layoutSpec.cardWidthMm}mm`,
          height: `${layoutSpec.cardHeightMm}mm`,
          boxSizing: 'border-box',
          padding: isSixUp ? '2.2mm 2.5mm' : isA6Landscape ? '2.8mm 3.4mm' : '3.2mm 3.6mm',
          display: 'flex',
          flexDirection: 'column',
          gap: isSixUp ? '1.2mm' : isA6Landscape ? '1.5mm' : '1.9mm',
          background: '#ffffff',
          color: '#0f172a',
          fontFamily: KANTUMRUY_FONT,
          overflow: 'hidden',
          position: 'relative',
          borderLeftWidth: isNotFirstCol ? '0.6pt' : '0',
          borderLeftStyle: 'dashed',
          borderLeftColor: cutLineBorderColor,
          borderTopWidth: isNotFirstRow ? '0.6pt' : '0',
          borderTopStyle: 'dashed',
          borderTopColor: cutLineBorderColor,
        }}
      >
        {/* Top Compact School & Slip Title Banner */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '1.6mm',
            padding: isSixUp ? '1mm 1.8mm' : '1.3mm 2.2mm',
            borderRadius: '1.8mm',
            background: activeTheme.headerBg,
            color: activeTheme.headerText,
            borderWidth: '0.6pt',
            borderStyle: 'solid',
            borderColor: activeTheme.headerBorder,
            flexShrink: 0,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '1.5mm', minWidth: 0 }}>
            <img
              src={logoObj.proxySrc || '/logo.png'}
              alt="Logo"
              crossOrigin="anonymous"
              onError={(e) => {
                const img = e.currentTarget;
                if (logoObj.directSrc && img.src !== logoObj.directSrc) {
                  img.src = logoObj.directSrc;
                } else {
                  img.src = '/logo.png';
                }
              }}
              style={{
                width: isSixUp ? '4.8mm' : '5.8mm',
                height: isSixUp ? '4.8mm' : '5.8mm',
                objectFit: 'contain',
                flexShrink: 0,
                display: 'block',
              }}
            />
            <div style={{ minWidth: 0 }}>
              <div
                style={{
                  fontSize: schoolNameSize,
                  fontWeight: 800,
                  lineHeight: 1.32,
                  wordBreak: 'break-word',
                }}
              >
                {schoolProfile.schoolFullNameKh || schoolProfile.schoolName || 'សាលាអន្តរជាតិប្រេនស្តម'}
              </div>
              {!isSixUp && (
                <div style={{ fontSize: titleSubSize, fontWeight: 600, opacity: 0.88, lineHeight: 1.28 }}>
                  {customTitle.trim() || 'ប័ណ្ណផ្ទៀងផ្ទាត់ព័ត៌មានសិស្ស'}
                </div>
              )}
            </div>
          </div>

          <div style={{ textAlign: 'right', flexShrink: 0, lineHeight: 1.3 }}>
            <div style={{ fontSize: pt(isSixUp ? 5.8 : 6.1, fontScale), fontWeight: 800 }}>
              ល.រ {String(orderNum).padStart(2, '0')}
            </div>
            <div style={{ fontSize: pt(5.2, fontScale), fontWeight: 600, opacity: 0.85 }}>
              {todayStr}
            </div>
          </div>
        </div>

        {/* Popup-Style Student Profile Header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: isSixUp ? '2mm' : '2.6mm',
            paddingBottom: isSixUp ? '1mm' : '1.5mm',
            borderBottomWidth: '0.6pt',
            borderBottomStyle: 'solid',
            borderBottomColor: '#e2e8f0',
            flexShrink: 0,
          }}
        >
          {showPhoto && (
            <SlipStudentPhoto
              rawUrl={student.photo}
              name={student.fullName || student.englishName || ''}
              theme={activeTheme}
              layoutMode={layoutMode}
            />
          )}

          <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '0.6mm' }}>
            {/* Khmer Full Name (never clipped!) */}
            {!isBlankStudentValue(student.fullName) ? (
              <div
                style={{
                  fontSize: khNameSize,
                  fontWeight: 800,
                  color: activeTheme.nameColor,
                  lineHeight: 1.36,
                  wordBreak: 'break-word',
                }}
              >
                {student.fullName}
              </div>
            ) : (
              <div style={{ display: 'flex', alignItems: 'center', gap: '1.2mm' }}>
                <span style={{ fontSize: pt(6.5, fontScale), fontWeight: 700, color: activeTheme.id === 'bw' ? '#111827' : '#b91c1c', flexShrink: 0 }}>
                  ឈ្មោះខ្មែរ៖
                </span>
                <div style={{ flex: 1, ...getWriteBoxStyle(boxStyle, activeTheme, '5.2mm') }} />
              </div>
            )}

            {/* English Name */}
            {!isBlankStudentValue(student.englishName) ? (
              <div
                style={{
                  fontSize: enNameSize,
                  fontWeight: 600,
                  color: '#475569',
                  lineHeight: 1.3,
                  wordBreak: 'break-word',
                }}
              >
                {student.englishName}
              </div>
            ) : (
              <div style={{ display: 'flex', alignItems: 'center', gap: '1.2mm' }}>
                <span
                  style={{
                    fontSize: pt(6.2, fontScale),
                    fontWeight: 700,
                    color: activeTheme.id === 'bw' ? '#111827' : '#b91c1c',
                    flexShrink: 0,
                  }}
                >
                  ឡាតាំង៖
                </span>
                <div style={{ flex: 1, ...getWriteBoxStyle(boxStyle, activeTheme, '4.6mm') }} />
              </div>
            )}

            {/* Badges Row: ID, Status, Missing Count */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '1mm', flexWrap: 'wrap', marginTop: '0.2mm' }}>
              {!isBlankStudentValue(student.studentId) ? (
                <span
                  style={{
                    fontSize: badgeSize,
                    fontWeight: 700,
                    padding: '0.35mm 1.6mm',
                    borderRadius: '1.1mm',
                    background: activeTheme.badgeBg,
                    color: activeTheme.badgeText,
                    lineHeight: 1.3,
                  }}
                >
                  ID: {student.studentId}
                </span>
              ) : (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '1mm' }}>
                  <span style={{ fontSize: badgeSize, fontWeight: 700, color: activeTheme.id === 'bw' ? '#111827' : '#b91c1c' }}>
                    ID:
                  </span>
                  <span style={{ display: 'inline-block', width: '13mm', ...getWriteBoxStyle(boxStyle, activeTheme, '4mm') }} />
                </span>
              )}

              {!isSixUp && (
                <span
                  style={{
                    fontSize: badgeSize,
                    fontWeight: 700,
                    padding: '0.35mm 1.6mm',
                    borderRadius: '1.1mm',
                    background: activeTheme.okBg,
                    color: activeTheme.okText,
                    lineHeight: 1.3,
                  }}
                >
                  {student.status || 'កំពុងសិក្សា'}
                </span>
              )}

              {showMissingBadge && (
                <span
                  style={{
                    fontSize: badgeSize,
                    fontWeight: 800,
                    padding: '0.35mm 1.6mm',
                    borderRadius: '1.1mm',
                    background: missing.count > 0 ? activeTheme.missingBg : activeTheme.okBg,
                    color: missing.count > 0 ? activeTheme.missingText : activeTheme.okText,
                    borderWidth: missing.count > 0 ? '0.5pt' : '0',
                    borderStyle: 'solid',
                    borderColor: activeTheme.missingBorder,
                    lineHeight: 1.3,
                  }}
                >
                  {missing.count > 0 ? `ខ្វះ ${missing.count}` : 'ព័ត៌មានគ្រប់'}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Body Sections (A6 Portrait & 6-up Landscape: 2-col + bottom full-width | A6 Landscape: 3-col) */}
        <div
          style={{
            flex: 1,
            minHeight: 0,
            display: 'grid',
            gridTemplateColumns: isA6Landscape ? '1fr 1.12fr 1.08fr' : '1fr 1.08fr',
            gap: isSixUp ? '1.3mm' : '1.8mm',
            alignContent: 'start',
          }}
        >
          {/* Section 1: Academic Info */}
          <div
            style={{
              background: activeTheme.sec1Bg,
              borderWidth: '0.6pt',
              borderStyle: 'solid',
              borderColor: activeTheme.sec1Border,
              borderRadius: '1.8mm',
              padding: isSixUp ? '1.2mm 1.5mm' : '1.6mm 2mm',
              display: 'flex',
              flexDirection: 'column',
              gap: isSixUp ? '0.65mm' : '1mm',
              boxSizing: 'border-box',
            }}
          >
            <div
              style={{
                fontSize: secTitleSize,
                fontWeight: 800,
                color: activeTheme.sec1Title,
                paddingBottom: '0.5mm',
                borderBottomWidth: '0.5pt',
                borderBottomStyle: 'solid',
                borderBottomColor: activeTheme.sec1Border,
                display: 'flex',
                alignItems: 'center',
                gap: '0.9mm',
                lineHeight: 1.35,
              }}
            >
              <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                <path d="M22 10v6M2 10l10-5 10 5-10 5z" />
                <path d="M6 12v5c3 3 9 3 12 0v-5" />
              </svg>
              <span>ព័ត៌មានសិក្សា</span>
            </div>
            <VerifyFieldRow label="ថ្នាក់" value={classNameVal} boxStyle={boxStyle} theme={activeTheme} layoutMode={layoutMode} fontScale={fontScale} inlineMissing={isSixUp} />
            <VerifyFieldRow label={isSixUp ? 'គ្រូ' : 'គ្រូបង្រៀន'} value={teacherNameVal} boxStyle={boxStyle} theme={activeTheme} layoutMode={layoutMode} fontScale={fontScale} inlineMissing={isSixUp} />
            <VerifyFieldRow label="កម្រិត" value={student.level} boxStyle={boxStyle} theme={activeTheme} layoutMode={layoutMode} fontScale={fontScale} inlineMissing={isSixUp} />
            <VerifyFieldRow label="វេន" value={shiftVal} boxStyle={boxStyle} theme={activeTheme} layoutMode={layoutMode} fontScale={fontScale} inlineMissing={isSixUp} />
            <VerifyFieldRow label={isSixUp ? 'ចូលរៀន' : 'ថ្ងៃចូលរៀន'} value={enrollFormatted} boxStyle={boxStyle} theme={activeTheme} layoutMode={layoutMode} fontScale={fontScale} inlineMissing={isSixUp} />
          </div>

          {/* Section 2: Personal & Contact */}
          <div
            style={{
              background: activeTheme.sec2Bg,
              borderWidth: '0.6pt',
              borderStyle: 'solid',
              borderColor: activeTheme.sec2Border,
              borderRadius: '1.8mm',
              padding: isSixUp ? '1.2mm 1.5mm' : '1.6mm 2mm',
              display: 'flex',
              flexDirection: 'column',
              gap: isSixUp ? '0.55mm' : '0.9mm',
              boxSizing: 'border-box',
            }}
          >
            <div
              style={{
                fontSize: secTitleSize,
                fontWeight: 800,
                color: activeTheme.sec2Title,
                paddingBottom: '0.5mm',
                borderBottomWidth: '0.5pt',
                borderBottomStyle: 'solid',
                borderBottomColor: activeTheme.sec2Border,
                display: 'flex',
                alignItems: 'center',
                gap: '0.9mm',
                lineHeight: 1.35,
              }}
            >
              <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                <circle cx="12" cy="7" r="4" />
              </svg>
              <span>ជីវប្រវត្តិ & ទំនាក់ទំនង</span>
            </div>
            <VerifyFieldRow label="ភេទ" value={student.gender} boxStyle={boxStyle} theme={activeTheme} layoutMode={layoutMode} fontScale={fontScale} inlineMissing={isSixUp} />
            <VerifyFieldRow label="ថ្ងៃកំណើត" value={student.dob} boxStyle={boxStyle} theme={activeTheme} layoutMode={layoutMode} fontScale={fontScale} inlineMissing={isSixUp} />
            <VerifyFieldRow label="ឪពុក" value={student.father} boxStyle={boxStyle} theme={activeTheme} layoutMode={layoutMode} fontScale={fontScale} inlineMissing={isSixUp} />
            <VerifyFieldRow label="ម្តាយ" value={student.mother} boxStyle={boxStyle} theme={activeTheme} layoutMode={layoutMode} fontScale={fontScale} inlineMissing={isSixUp} />
            <VerifyFieldRow label={isSixUp ? 'ទូរស័ព្ទ' : 'លេខទូរស័ព្ទ'} value={student.phoneNum} boxStyle={boxStyle} theme={activeTheme} layoutMode={layoutMode} fontScale={fontScale} inlineMissing={isSixUp} />
            <VerifyFieldRow label="មធ្យោបាយ" value={student.transport} boxStyle={boxStyle} theme={activeTheme} layoutMode={layoutMode} fontScale={fontScale} inlineMissing={isSixUp} />
          </div>

          {/* Section 3: Address & Social Media (Facebook, Telegram, TikTok — Excludes Google Maps) */}
          <div
            style={{
              gridColumn: isA6Landscape ? 'auto' : '1 / -1',
              background: activeTheme.sec3Bg,
              borderWidth: '0.6pt',
              borderStyle: 'solid',
              borderColor: activeTheme.sec3Border,
              borderRadius: '1.8mm',
              padding: isSixUp ? '1.2mm 1.6mm' : '1.6mm 2mm',
              display: 'flex',
              flexDirection: 'column',
              gap: isSixUp ? '0.85mm' : '1.1mm',
              boxSizing: 'border-box',
            }}
          >
            {isA6Landscape && (
              <div
                style={{
                  fontSize: secTitleSize,
                  fontWeight: 800,
                  color: activeTheme.sec3Title,
                  paddingBottom: '0.5mm',
                  borderBottomWidth: '0.5pt',
                  borderBottomStyle: 'solid',
                  borderBottomColor: activeTheme.sec3Border,
                  lineHeight: 1.35,
                }}
              >
                អាសយដ្ឋាន & បណ្តាញសង្គម
              </div>
            )}
            <VerifyFieldRow
              label="អាសយដ្ឋាន"
              value={student.address}
              boxStyle={boxStyle}
              theme={activeTheme}
              layoutMode={layoutMode}
              fontScale={fontScale}
              tall={!isSixUp}
              inlineMissing={isSixUp}
            />
            <VerifyFieldRow
              label="បណ្តាញសង្គម (Facebook, Telegram, TikTok)"
              value={student.contact}
              boxStyle={boxStyle}
              theme={activeTheme}
              layoutMode={layoutMode}
              fontScale={fontScale}
              inlineMissing={isSixUp}
            />
            {isA6Landscape && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45mm', marginTop: '0.4mm' }}>
                <span style={{ fontSize: pt(6.5, fontScale), color: '#475569', fontWeight: 600, lineHeight: 1.35 }}>
                  កំណត់សម្គាល់ / កែតម្រូវផ្សេងៗ៖
                </span>
                <div style={getWriteBoxStyle(boxStyle, activeTheme, '10mm')} />
              </div>
            )}
          </div>
        </div>

        {/* Bottom Instruction & Parent Verification Signature Strip */}
        {(showInstructionNote || showSignatureFooter) && (
          <div
            style={{
              flexShrink: 0,
              marginTop: 'auto',
              paddingTop: isSixUp ? '0.9mm' : '1.2mm',
              borderTopWidth: '0.5pt',
              borderTopStyle: 'solid',
              borderTopColor: '#cbd5e1',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.7mm',
            }}
          >
            {showInstructionNote && instructionNote.trim() && !isSixUp && (
              <div
                style={{
                  fontSize: pt(5.9, fontScale),
                  color: '#475569',
                  lineHeight: 1.38,
                  fontStyle: 'italic',
                }}
              >
                {instructionNote.trim()}
              </div>
            )}

            {showSignatureFooter && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '1.5mm',
                  fontSize: pt(isSixUp ? 6.0 : 6.4, fontScale),
                  color: '#1e293b',
                  fontWeight: 600,
                  lineHeight: 1.35,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: isSixUp ? '1.8mm' : '2.4mm' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.9mm' }}>
                    <span
                      style={{
                        display: 'inline-block',
                        width: '2.6mm',
                        height: '2.6mm',
                        borderWidth: '0.7pt',
                        borderStyle: 'solid',
                        borderColor: '#334155',
                        borderRadius: '0.4mm',
                      }}
                    />
                    <span>ត្រឹមត្រូវ</span>
                  </span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.9mm' }}>
                    <span
                      style={{
                        display: 'inline-block',
                        width: '2.6mm',
                        height: '2.6mm',
                        borderWidth: '0.7pt',
                        borderStyle: 'solid',
                        borderColor: '#334155',
                        borderRadius: '0.4mm',
                      }}
                    />
                    <span>{isSixUp ? 'កែ/បំពេញ' : 'បានបំពេញ/កែ'}</span>
                  </span>
                </div>

                <div style={{ whiteSpace: 'nowrap' }}>
                  {isSixUp ? 'ហត្ថលេខា៖ .................' : 'ហត្ថលេខាអាណាព្យាបាល៖ ...........................'}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  return createPortal(
    <div
      ref={portalRootRef}
      id="payment-print-portal-root"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 99999,
        background: 'rgba(15, 23, 42, 0.94)',
        overflowY: 'auto',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
      }}
    >
      {/* Top Sticky Action Bar */}
      <div
        className="no-print"
        style={{
          position: 'sticky',
          top: 0,
          zIndex: 25,
          width: '100%',
          background: '#0f172a',
          color: '#f8fafc',
          padding: '0.6rem 1.1rem',
          borderBottomWidth: '1px',
          borderBottomStyle: 'solid',
          borderBottomColor: '#334155',
          boxShadow: '0 4px 16px rgba(0,0,0,0.35)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '0.55rem',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
          <span
            style={{
              width: '32px',
              height: '32px',
              borderRadius: '8px',
              background: activeTheme.headerBg,
              color: activeTheme.headerText,
              borderWidth: '1px',
              borderStyle: 'solid',
              borderColor: activeTheme.headerBorder,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <AppIcon name="file-text" size={16} />
          </span>
          <div>
            <div style={{ fontWeight: 800, fontSize: '0.94rem' }}>
              ព្រីនប័ណ្ណផ្ទៀងផ្ទាត់ព័ត៌មានសិស្ស (A4)
            </div>
            <div style={{ fontSize: '0.72rem', color: '#94a3b8' }}>
              ថ្នាក់ {classDisplayLabel} • {printableStudents.length} នាក់ • {pages.length} ទំព័រ ({layoutSpec.fullLabel})
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
          {/* Quick 3-Way Layout Mode Switcher */}
          <div
            style={{
              display: 'inline-flex',
              background: '#1e293b',
              borderRadius: '8px',
              padding: '0.16rem',
              borderWidth: '1px',
              borderStyle: 'solid',
              borderColor: '#334155',
              gap: '0.15rem',
            }}
          >
            {(['a6_portrait', 'a6_landscape', 'six_landscape'] as LayoutMode[]).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setLayoutMode(mode)}
                style={{
                  padding: '0.26rem 0.55rem',
                  borderRadius: '6px',
                  border: 'none',
                  background: layoutMode === mode ? '#4f46e5' : 'transparent',
                  color: layoutMode === mode ? '#ffffff' : '#cbd5e1',
                  fontSize: '0.73rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                }}
              >
                {LAYOUT_SPECS[mode].shortLabel}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setIsSidebarOpen((v) => !v)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.35rem',
              padding: '0.42rem 0.72rem',
              borderRadius: '8px',
              borderWidth: '1px',
              borderStyle: 'solid',
              borderColor: isSidebarOpen ? '#818cf8' : '#475569',
              background: isSidebarOpen ? 'rgba(99, 102, 241, 0.18)' : '#1e293b',
              color: isSidebarOpen ? '#c7d2fe' : '#e2e8f0',
              fontWeight: 700,
              fontSize: '0.78rem',
              cursor: 'pointer',
            }}
          >
            <AppIcon name="sliders" size={14} />
            <span>{isSidebarOpen ? 'លាក់ការកំណត់' : 'ការកំណត់'}</span>
          </button>

          <PrintExportControls
            getExportElements={() =>
              collectPrintSheetElements(
                portalRootRef.current,
                '.receipt-a4-sheets-container .receipt-a4-preview-scale > *'
              )
            }
            fileNameBase={`student-verify-${layoutMode}-${(activeClass?.classCode || activeClass?.className || 'class').replace(/\s+/g, '-')}`}
          />

          <button
            type="button"
            onClick={handlePrint}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem',
              padding: '0.45rem 0.95rem',
              borderRadius: '8px',
              border: 'none',
              background: 'linear-gradient(135deg, #4f46e5, #4338ca)',
              color: '#ffffff',
              fontWeight: 800,
              fontSize: '0.82rem',
              cursor: 'pointer',
            }}
          >
            <AppIcon name="printer" size={15} />
            <span>Print A4 ({pages.length})</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            style={{
              padding: '0.45rem 0.85rem',
              borderRadius: '8px',
              borderWidth: '1px',
              borderStyle: 'solid',
              borderColor: '#475569',
              background: '#1e293b',
              color: '#e2e8f0',
              fontWeight: 700,
              fontSize: '0.8rem',
              cursor: 'pointer',
            }}
          >
            បិទ
          </button>
        </div>
      </div>

      {/* Main Split Workspace */}
      <div className="print-workspace-body">
        {isSidebarOpen && (
          <aside
            className="print-left-sidebar no-print"
            style={{
              padding: '0.85rem',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.7rem',
              color: '#e2e8f0',
            }}
          >
            {singleStudentFocusId && (
              <div
                style={{
                  background: 'rgba(99, 102, 241, 0.16)',
                  borderWidth: '1px',
                  borderStyle: 'solid',
                  borderColor: 'rgba(129, 140, 248, 0.45)',
                  borderRadius: '10px',
                  padding: '0.62rem 0.7rem',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.45rem',
                }}
              >
                <div style={{ fontSize: '0.74rem', fontWeight: 700, color: '#c7d2fe' }}>
                  កំពុងបង្ហាញតែប័ណ្ណសិស្ស 1 នាក់ដែលបានជ្រើស
                </div>
                <button
                  type="button"
                  onClick={() => setSingleStudentFocusId(null)}
                  style={{
                    padding: '0.34rem 0.6rem',
                    borderRadius: '7px',
                    border: 'none',
                    background: '#4f46e5',
                    color: '#ffffff',
                    fontSize: '0.74rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  បង្ហាញសិស្សទាំងអស់ក្នុងថ្នាក់ ({activeStudentsInClass.length})
                </button>
              </div>
            )}

            {/* Card 1: Select Class */}
            <div style={cardCtrlStyle}>
              <div style={{ fontSize: '0.78rem', fontWeight: 800, color: '#a5b4fc', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                <AppIcon name="users" size={14} />
                <span>ជ្រើសរើសថ្នាក់រៀន ({sortedClasses.length})</span>
              </div>
              <div style={{ position: 'relative' }}>
                <input
                  type="text"
                  value={classSearch}
                  onChange={(e) => setClassSearch(e.target.value)}
                  placeholder="ស្វែងរកឈ្មោះថ្នាក់ កូដ ឬគ្រូ..."
                  style={{ ...inputCtrlStyle, width: '100%', paddingRight: '1.9rem' }}
                />
                <SearchClearButton
                  visible={Boolean(classSearch)}
                  onClear={() => setClassSearch('')}
                  rightOffset="0.35rem"
                />
              </div>
              <div style={{ maxHeight: '132px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '0.24rem' }}>
                {filteredClasses.map((cls) => {
                  const active = cls.id === activeClass?.id;
                  const count = getClassMemberIds(cls).length;
                  return (
                    <button
                      key={cls.id}
                      type="button"
                      onClick={() => {
                        setSelectedClassId(cls.id);
                        setSingleStudentFocusId(null);
                        setExcludedStudentIds({});
                      }}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '0.4rem',
                        padding: '0.36rem 0.5rem',
                        borderRadius: '7px',
                        borderWidth: '1px',
                        borderStyle: 'solid',
                        borderColor: active ? '#818cf8' : 'transparent',
                        background: active ? 'rgba(99, 102, 241, 0.22)' : 'rgba(15, 23, 42, 0.55)',
                        color: active ? '#ffffff' : '#cbd5e1',
                        fontSize: '0.74rem',
                        fontWeight: active ? 800 : 600,
                        cursor: 'pointer',
                        textAlign: 'left',
                      }}
                    >
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {cls.className || cls.classCode}
                        {cls.teacherName ? ` • ${cls.teacherName}` : ''}
                      </span>
                      <span style={{ fontSize: '0.67rem', opacity: 0.85, flexShrink: 0 }}>
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Card 2: Paper Split & Font Size (Kantumruy Pro) */}
            <div style={cardCtrlStyle}>
              <div style={{ fontSize: '0.78rem', fontWeight: 800, color: '#a5b4fc', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                <AppIcon name="layers" size={14} />
                <span>ប្លង់ក្រដាស A4 & ទំហំអក្សរ</span>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.26rem' }}>
                {(['a6_portrait', 'a6_landscape', 'six_landscape'] as LayoutMode[]).map((mode) => {
                  const spec = LAYOUT_SPECS[mode];
                  const active = layoutMode === mode;
                  return (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setLayoutMode(mode)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '0.36rem 0.52rem',
                        borderRadius: '7px',
                        borderWidth: '1px',
                        borderStyle: 'solid',
                        borderColor: active ? '#818cf8' : '#334155',
                        background: active ? 'rgba(99, 102, 241, 0.22)' : '#0f172a',
                        color: '#f8fafc',
                        fontSize: '0.73rem',
                        fontWeight: active ? 800 : 600,
                        cursor: 'pointer',
                        textAlign: 'left',
                      }}
                    >
                      <span>{spec.fullLabel}</span>
                      <span style={{ fontSize: '0.66rem', color: '#94a3b8' }}>
                        {spec.cardWidthMm}×{spec.cardHeightMm}mm
                      </span>
                    </button>
                  );
                })}
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', marginTop: '0.15rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.7rem', color: '#94a3b8', fontWeight: 700 }}>
                  <span>ទំហំអក្សរ (Kantumruy Pro)៖</span>
                  <span style={{ color: '#c7d2fe' }}>{Math.round(fontScale * 100)}%</span>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '0.26rem' }}>
                  {[
                    { val: 0.95, label: 'តូច' },
                    { val: 1.05, label: 'ច្បាស់' },
                    { val: 1.15, label: 'ធំ' },
                    { val: 1.25, label: 'ធំខ្លាំង' },
                  ].map((opt) => (
                    <button
                      key={opt.val}
                      type="button"
                      onClick={() => setFontScale(opt.val)}
                      style={{
                        padding: '0.3rem 0.25rem',
                        borderRadius: '6px',
                        borderWidth: '1px',
                        borderStyle: 'solid',
                        borderColor: Math.abs(fontScale - opt.val) < 0.01 ? '#818cf8' : '#334155',
                        background: Math.abs(fontScale - opt.val) < 0.01 ? 'rgba(99, 102, 241, 0.24)' : '#0f172a',
                        color: '#f8fafc',
                        fontSize: '0.7rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Card 3: Student Filter Scope & Sort */}
            <div style={cardCtrlStyle}>
              <div style={{ fontSize: '0.78rem', fontWeight: 800, color: '#a5b4fc', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                <AppIcon name="sliders" size={14} />
                <span>ច្រោះសិស្សសម្រាប់ព្រីន</span>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.35rem' }}>
                <button
                  type="button"
                  onClick={() => {
                    setSingleStudentFocusId(null);
                    setScopeMode('all');
                  }}
                  style={{
                    padding: '0.4rem 0.45rem',
                    borderRadius: '7px',
                    borderWidth: '1px',
                    borderStyle: 'solid',
                    borderColor: !singleStudentFocusId && scopeMode === 'all' ? '#818cf8' : '#334155',
                    background: !singleStudentFocusId && scopeMode === 'all' ? 'rgba(99, 102, 241, 0.24)' : '#0f172a',
                    color: '#f8fafc',
                    fontSize: '0.73rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  ទាំងអស់ ({activeStudentsInClass.length})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSingleStudentFocusId(null);
                    setScopeMode('missing_only');
                  }}
                  style={{
                    padding: '0.4rem 0.45rem',
                    borderRadius: '7px',
                    borderWidth: '1px',
                    borderStyle: 'solid',
                    borderColor: !singleStudentFocusId && scopeMode === 'missing_only' ? '#f87171' : '#334155',
                    background: !singleStudentFocusId && scopeMode === 'missing_only' ? 'rgba(220, 38, 38, 0.24)' : '#0f172a',
                    color: !singleStudentFocusId && scopeMode === 'missing_only' ? '#fecaca' : '#f8fafc',
                    fontSize: '0.73rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  តែខ្វះព័ត៌មាន ({missingOnlyCount})
                </button>
              </div>

              <label style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.74rem', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={hideDroppedOut}
                  onChange={(e) => setHideDroppedOut(e.target.checked)}
                />
                <span>លាក់សិស្សឈប់រៀន / លុបចេញ</span>
              </label>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                <span style={{ fontSize: '0.7rem', color: '#94a3b8', fontWeight: 700 }}>តម្រៀបលំដាប់៖</span>
                <select
                  value={sortMode}
                  onChange={(e) => setSortMode(e.target.value as SortMode)}
                  style={{ ...inputCtrlStyle, width: '100%' }}
                >
                  <option value="name_asc">ឈ្មោះសិស្ស (ក → អ)</option>
                  <option value="missing_desc">សិស្សខ្វះព័ត៌មានច្រើនមុន</option>
                  <option value="id_asc">អត្តលេខ (ID)</option>
                  <option value="gender_female_first">ស្រីមុន → ប្រុស</option>
                </select>
              </div>
            </div>

            {/* Card 4: Handwriting Box Style & Theme */}
            <div style={cardCtrlStyle}>
              <div style={{ fontSize: '0.78rem', fontWeight: 800, color: '#a5b4fc', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                <AppIcon name="edit" size={14} />
                <span>ប្រអប់សរសេរដៃ & ពណ៌ប័ណ្ណ</span>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                <span style={{ fontSize: '0.7rem', color: '#94a3b8', fontWeight: 700 }}>ម៉ូដប្រអប់សម្រាប់បំពេញដោយដៃ៖</span>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.3rem' }}>
                  {(
                    [
                      { id: 'solid', label: 'ប្រអប់ពេញ' },
                      { id: 'dashed', label: 'ប្រអប់ដាច់ៗ' },
                      { id: 'underline', label: 'បន្ទាត់ដេក' },
                    ] as const
                  ).map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setBoxStyle(st.id)}
                      style={{
                        padding: '0.34rem 0.3rem',
                        borderRadius: '6px',
                        borderWidth: '1px',
                        borderStyle: 'solid',
                        borderColor: boxStyle === st.id ? '#818cf8' : '#334155',
                        background: boxStyle === st.id ? 'rgba(99, 102, 241, 0.24)' : '#0f172a',
                        color: '#f8fafc',
                        fontSize: '0.71rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                <span style={{ fontSize: '0.7rem', color: '#94a3b8', fontWeight: 700 }}>ពណ៌រចនាប័ទ្ម៖</span>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.26rem' }}>
                  {SLIP_THEMES.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setThemeId(t.id)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.45rem',
                        padding: '0.34rem 0.5rem',
                        borderRadius: '7px',
                        borderWidth: '1px',
                        borderStyle: 'solid',
                        borderColor: themeId === t.id ? '#818cf8' : '#334155',
                        background: themeId === t.id ? 'rgba(99, 102, 241, 0.2)' : '#0f172a',
                        color: '#f8fafc',
                        fontSize: '0.73rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      <span
                        style={{
                          width: '12px',
                          height: '12px',
                          borderRadius: '50%',
                          background: t.accent,
                          borderWidth: '1px',
                          borderStyle: 'solid',
                          borderColor: '#ffffff',
                          flexShrink: 0,
                        }}
                      />
                      <span>{t.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Card 5: Display Toggles & Custom Text */}
            <div style={cardCtrlStyle}>
              <div style={{ fontSize: '0.78rem', fontWeight: 800, color: '#a5b4fc' }}>
                ការបង្ហាញលើប័ណ្ណ
              </div>
              <label style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.74rem', cursor: 'pointer' }}>
                <input type="checkbox" checked={showCutLines} onChange={(e) => setShowCutLines(e.target.checked)} />
                <span>បន្ទាត់កាត់ក្រដាស (Cut lines)</span>
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.74rem', cursor: 'pointer' }}>
                <input type="checkbox" checked={showPhoto} onChange={(e) => setShowPhoto(e.target.checked)} />
                <span>រូបថតសិស្ស / ប្រអប់បិទរូប 3×4</span>
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.74rem', cursor: 'pointer' }}>
                <input type="checkbox" checked={showMissingBadge} onChange={(e) => setShowMissingBadge(e.target.checked)} />
                <span>ស្លាកចំនួនព័ត៌មានខ្វះ (ខ្វះ N)</span>
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.74rem', cursor: 'pointer' }}>
                <input type="checkbox" checked={showSignatureFooter} onChange={(e) => setShowSignatureFooter(e.target.checked)} />
                <span>ហត្ថលេខាអាណាព្យាបាល</span>
              </label>
              {!isSixUp && (
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.74rem', cursor: 'pointer' }}>
                  <input type="checkbox" checked={showInstructionNote} onChange={(e) => setShowInstructionNote(e.target.checked)} />
                  <span>សារណែនាំអាណាព្យាបាល</span>
                </label>
              )}

              <input
                type="text"
                value={customTitle}
                onChange={(e) => setCustomTitle(e.target.value)}
                placeholder="ចំណងជើងប័ណ្ណ..."
                style={{ ...inputCtrlStyle, width: '100%' }}
              />
              {showInstructionNote && !isSixUp && (
                <textarea
                  rows={2}
                  value={instructionNote}
                  onChange={(e) => setInstructionNote(e.target.value)}
                  style={{ ...inputCtrlStyle, width: '100%', resize: 'vertical', fontFamily: 'inherit' }}
                />
              )}
            </div>

            {/* Card 6: Manual Student Picker */}
            <div style={cardCtrlStyle}>
              <button
                type="button"
                onClick={() => setShowStudentPicker((v) => !v)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  background: 'none',
                  border: 'none',
                  color: '#a5b4fc',
                  fontSize: '0.78rem',
                  fontWeight: 800,
                  cursor: 'pointer',
                  padding: 0,
                }}
              >
                <span>ជ្រើសសិស្សម្នាក់ៗ ({printableStudents.length}/{filteredAndSortedStudents.length})</span>
                <AppIcon
                  name="chevron-down"
                  size={14}
                  style={{
                    transform: showStudentPicker ? 'rotate(180deg)' : 'none',
                    transition: 'transform 0.15s ease',
                  }}
                />
              </button>

              {showStudentPicker && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                  <div style={{ display: 'flex', gap: '0.6rem', fontSize: '0.72rem' }}>
                    <button
                      type="button"
                      onClick={() => setExcludedStudentIds({})}
                      style={{ background: 'none', border: 'none', color: '#818cf8', fontWeight: 700, cursor: 'pointer', padding: 0 }}
                    >
                      ជ្រើសទាំងអស់
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const allOff: Record<string, boolean> = {};
                        filteredAndSortedStudents.forEach((s) => {
                          allOff[s.id] = true;
                        });
                        setExcludedStudentIds(allOff);
                      }}
                      style={{ background: 'none', border: 'none', color: '#94a3b8', fontWeight: 600, cursor: 'pointer', padding: 0 }}
                    >
                      ដកទាំងអស់
                    </button>
                  </div>

                  <div style={{ maxHeight: '190px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '0.22rem' }}>
                    {filteredAndSortedStudents.map((st, idx: number) => {
                      const checked = !excludedStudentIds[st.id];
                      const missCount = getStudentMissingInfo(st).count;
                      return (
                        <label
                          key={st.id}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '0.4rem',
                            fontSize: '0.72rem',
                            color: checked ? '#f8fafc' : '#64748b',
                            padding: '0.18rem 0.3rem',
                            borderRadius: '5px',
                            background: checked ? 'rgba(99, 102, 241, 0.14)' : 'transparent',
                            cursor: 'pointer',
                          }}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setExcludedStudentIds((prev) => ({
                                ...prev,
                                [st.id]: checked,
                              }))
                            }
                          />
                          <span style={{ opacity: 0.65, width: '18px' }}>{idx + 1}.</span>
                          <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {st.fullName || st.englishName}
                          </span>
                          {missCount > 0 ? (
                            <span
                              style={{
                                fontSize: '0.63rem',
                                fontWeight: 800,
                                color: '#fca5a5',
                                background: 'rgba(220, 38, 38, 0.22)',
                                padding: '0.06rem 0.32rem',
                                borderRadius: '999px',
                              }}
                            >
                              ខ្វះ {missCount}
                            </span>
                          ) : (
                            <span style={{ fontSize: '0.63rem', color: '#34d399', fontWeight: 700 }}>គ្រប់</span>
                          )}
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </aside>
        )}

        {/* Right Live A4 Multi-Page Preview Stage */}
        <div className="print-preview-stage">
          <div
            className="receipt-a4-sheets-container"
            style={{
              padding: '1.1rem 0 2.5rem',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: '1.25rem',
              width: '100%',
            }}
          >
            {pages.map((pageStudents, pageIdx) => {
              const startIndex = pageIdx * layoutSpec.perPage;
              return (
                <div key={`a4-verify-page-${pageIdx}`} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                  <div
                    className="no-print"
                    style={{
                      alignSelf: 'flex-start',
                      marginBottom: '0.32rem',
                      fontSize: '0.74rem',
                      fontWeight: 700,
                      color: '#94a3b8',
                    }}
                  >
                    ទំព័រទី {pageIdx + 1} / {pages.length} • {layoutSpec.fullLabel} ({orientation === 'landscape' ? '29.7×21cm' : '21×29.7cm'})
                  </div>

                  <div
                    className="receipt-a4-page-wrapper"
                    style={{
                      width: `${sheetSpec.wPx * previewScale}px`,
                      height: `${sheetSpec.hPx * previewScale}px`,
                      position: 'relative',
                    }}
                  >
                    <div
                      className="receipt-a4-preview-scale"
                      style={{
                        transform: `scale(${previewScale})`,
                        transformOrigin: 'top left',
                        width: sheetSpec.wCm,
                        height: sheetSpec.hCm,
                      }}
                    >
                      <div
                        className="receipt-a4-sheet"
                        data-print-grid="true"
                        style={{
                          width: sheetSpec.wCm,
                          height: sheetSpec.hCm,
                          background: '#ffffff',
                          color: '#0f172a',
                          boxShadow: '0 16px 40px rgba(0, 0, 0, 0.45)',
                          boxSizing: 'border-box',
                          padding: 0,
                          fontFamily: KANTUMRUY_FONT,
                          overflow: 'hidden',
                          WebkitPrintColorAdjust: 'exact',
                          printColorAdjust: 'exact',
                        }}
                      >
                        {pageStudents.length === 0 ? (
                          <div
                            style={{
                              width: '100%',
                              height: '100%',
                              display: 'flex',
                              flexDirection: 'column',
                              alignItems: 'center',
                              justifyContent: 'center',
                              color: '#64748b',
                              fontSize: '11pt',
                              gap: '3mm',
                              fontFamily: KANTUMRUY_FONT,
                            }}
                          >
                            <AppIcon name="users" size={28} />
                            <span>មិនមានសិស្សសម្រាប់បង្ហាញតាមការច្រោះនេះទេ</span>
                          </div>
                        ) : (
                          <div
                            style={{
                              width: '100%',
                              height: '100%',
                              display: 'grid',
                              gridTemplateColumns: `repeat(${layoutSpec.cols}, 1fr)`,
                              gridTemplateRows: `repeat(${layoutSpec.rows}, 1fr)`,
                            }}
                          >
                            {pageStudents.map((st, idx: number) =>
                              renderSlipCard(st, startIndex + idx + 1, idx)
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}

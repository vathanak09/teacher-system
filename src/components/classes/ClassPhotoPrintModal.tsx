"use client";

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { settingsService } from '@/services/db';
import { convertDriveImageLink } from '@/utils/driveLink';
import {
  DEFAULT_SCHOOL_PROFILE,
  SchoolProfileInfo,
} from '@/components/settings/SchoolInfoSettingsPanel';
import { AppIcon } from '@/components/AppIcons';
import SearchClearButton from '@/components/SearchClearButton';
import PrintExportControls from '@/components/print/PrintExportControls';
import { collectPrintSheetElements } from '@/utils/printExport';

export interface ClassPhotoPrintModalProps {
  isOpen: boolean;
  onClose: () => void;
  classes: any[];
  allStudents: any[];
  initialClassId?: string | null;
}

type PaperOrientation = 'portrait' | 'landscape';
type DensityId = 'large' | 'standard' | 'compact' | 'dense' | 'ultra';
type PhotoAspectId = '3x4' | '1x1' | '4x5';
type SortMode = 'name_asc' | 'id_asc' | 'gender_female_first' | 'gender_male_first' | 'shift_asc';

interface GridPreset {
  id: DensityId;
  label: string;
  desc: string;
  portrait: { cols: number; rows: number };
  landscape: { cols: number; rows: number };
}

const GRID_PRESETS: GridPreset[] = [
  {
    id: 'large',
    label: 'ធំល្មម',
    desc: '16 នាក់/A4',
    portrait: { cols: 4, rows: 4 },
    landscape: { cols: 6, rows: 3 },
  },
  {
    id: 'standard',
    label: 'តូចល្មម (ណែនាំ)',
    desc: '20 នាក់/A4',
    portrait: { cols: 5, rows: 4 },
    landscape: { cols: 7, rows: 3 },
  },
  {
    id: 'compact',
    label: 'តូចស្អាត',
    desc: '25 នាក់/A4',
    portrait: { cols: 5, rows: 5 },
    landscape: { cols: 7, rows: 4 },
  },
  {
    id: 'dense',
    label: 'បង្រួម (30)',
    desc: '30 នាក់/A4',
    portrait: { cols: 6, rows: 5 },
    landscape: { cols: 8, rows: 4 },
  },
  {
    id: 'ultra',
    label: 'សន្សំក្រដាស',
    desc: '36 នាក់/A4',
    portrait: { cols: 6, rows: 6 },
    landscape: { cols: 9, rows: 4 },
  },
];

interface BoardTheme {
  id: string;
  label: string;
  accent: string;
  headerBg: string;
  headerText: string;
  headerBorder: string;
  cardBorder: string;
  cardBg: string;
  photoBg: string;
  badgeBg: string;
  badgeText: string;
}

const BOARD_THEMES: BoardTheme[] = [
  {
    id: 'soft-sky',
    label: 'ខៀវស្រាល',
    accent: '#1d4ed8',
    headerBg: '#eff6ff',
    headerText: '#1e3a8a',
    headerBorder: '#93c5fd',
    cardBorder: '#bfdbfe',
    cardBg: '#ffffff',
    photoBg: '#f1f5f9',
    badgeBg: '#1d4ed8',
    badgeText: '#ffffff',
  },
  {
    id: 'navy',
    label: 'Navy (ផ្លូវការ)',
    accent: '#1e293b',
    headerBg: '#1e293b',
    headerText: '#ffffff',
    headerBorder: '#0f172a',
    cardBorder: '#cbd5e1',
    cardBg: '#ffffff',
    photoBg: '#f1f5f9',
    badgeBg: '#1e293b',
    badgeText: '#ffffff',
  },
  {
    id: 'soft-mint',
    label: 'បៃតងស្រាល',
    accent: '#047857',
    headerBg: '#ecfdf5',
    headerText: '#065f46',
    headerBorder: '#6ee7b7',
    cardBorder: '#a7f3d0',
    cardBg: '#ffffff',
    photoBg: '#f0fdf4',
    badgeBg: '#047857',
    badgeText: '#ffffff',
  },
  {
    id: 'soft-lavender',
    label: 'ស្វាយស្រាល',
    accent: '#6d28d9',
    headerBg: '#f5f3ff',
    headerText: '#4c1d95',
    headerBorder: '#c4b5fd',
    cardBorder: '#ddd6fe',
    cardBg: '#ffffff',
    photoBg: '#faf5ff',
    badgeBg: '#6d28d9',
    badgeText: '#ffffff',
  },
  {
    id: 'soft-rose',
    label: 'ផ្កាឈូកស្រាល',
    accent: '#be185d',
    headerBg: '#fdf2f8',
    headerText: '#831843',
    headerBorder: '#f9a8d4',
    cardBorder: '#fbcfe8',
    cardBg: '#ffffff',
    photoBg: '#fff1f2',
    badgeBg: '#be185d',
    badgeText: '#ffffff',
  },
];

// A4 exact CSS cm & 96dpi px dimensions
const A4_DIMS = {
  portrait: { wCm: '21cm', hCm: '29.7cm', wPx: 793.7, hPx: 1122.52 },
  landscape: { wCm: '29.7cm', hCm: '21cm', wPx: 1122.52, hPx: 793.7 },
};

function getClassMemberIds(cls: any): string[] {
  if (!cls) return [];
  if (Array.isArray(cls.studentIds) && cls.studentIds.length > 0) {
    return cls.studentIds.filter(Boolean);
  }
  if (Array.isArray(cls.studentsData) && cls.studentsData.length > 0) {
    return cls.studentsData.map((s: any) => s?.id).filter(Boolean);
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

function getInitialChar(name?: string): string {
  const s = String(name || '').trim();
  return s ? s.charAt(0).toUpperCase() : '?';
}

function getTodayFormatted(): string {
  const d = new Date();
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

function StudentCardPhoto({
  rawUrl,
  name,
  gender,
  bg,
}: {
  rawUrl?: string | null;
  name: string;
  gender: string;
  bg: string;
}) {
  const { proxySrc, directSrc } = resolvePrintablePhotoSrc(rawUrl);
  const [srcState, setSrcState] = useState<'proxy' | 'direct' | 'none'>(
    proxySrc ? 'proxy' : 'none'
  );

  useEffect(() => {
    setSrcState(proxySrc ? 'proxy' : 'none');
  }, [proxySrc]);

  const activeSrc =
    srcState === 'proxy' ? proxySrc : srcState === 'direct' ? directSrc : '';
  const isFemale = gender === 'ស្រី' || gender.toLowerCase() === 'female';

  if (!activeSrc) {
    return (
      <div
        style={{
          width: '100%',
          height: '100%',
          background: isFemale
            ? 'linear-gradient(135deg, #fce7f3 0%, #fbcfe8 100%)'
            : 'linear-gradient(135deg, #dbeafe 0%, #bfdbfe 100%)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '1.5mm',
          color: isFemale ? '#be185d' : '#1d4ed8',
        }}
      >
        <div
          style={{
            width: '11mm',
            height: '11mm',
            borderRadius: '999px',
            background: 'rgba(255, 255, 255, 0.78)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontWeight: 800,
            fontSize: '11pt',
          }}
        >
          {getInitialChar(name)}
        </div>
        <span style={{ fontSize: '5.5pt', fontWeight: 600, opacity: 0.75 }}>
          គ្មានរូបថត
        </span>
      </div>
    );
  }

  return (
    <img
      src={activeSrc}
      alt={name}
      crossOrigin="anonymous"
      onError={() => {
        if (srcState === 'proxy' && directSrc && directSrc !== proxySrc) {
          setSrcState('direct');
        } else {
          setSrcState('none');
        }
      }}
      style={{
        width: '100%',
        height: '100%',
        objectFit: 'cover',
        objectPosition: 'center top',
        display: 'block',
        background: bg,
      }}
    />
  );
}

export default function ClassPhotoPrintModal({
  isOpen,
  onClose,
  classes,
  allStudents,
  initialClassId,
}: ClassPhotoPrintModalProps) {
  const [selectedClassId, setSelectedClassId] = useState<string>('');
  const [classSearch, setClassSearch] = useState('');
  const [orientation, setOrientation] = useState<PaperOrientation>('portrait');
  const [densityId, setDensityId] = useState<DensityId>('standard');
  const [photoAspect, setPhotoAspect] = useState<PhotoAspectId>('3x4');
  const [themeId, setThemeId] = useState<string>(BOARD_THEMES[0].id);
  const [sortMode, setSortMode] = useState<SortMode>('name_asc');

  const [hideDroppedOut, setHideDroppedOut] = useState<boolean>(true);
  const [onlyWithPhoto, setOnlyWithPhoto] = useState<boolean>(false);
  const [showOrderBadge, setShowOrderBadge] = useState<boolean>(true);
  const [showEnglishName, setShowEnglishName] = useState<boolean>(false);
  const [showStudentId, setShowStudentId] = useState<boolean>(false);
  const [repeatHeaderEveryPage, setRepeatHeaderEveryPage] = useState<boolean>(true);
  const [dashedCutBorder, setDashedCutBorder] = useState<boolean>(false);
  const [customTitle, setCustomTitle] = useState<string>('');

  const [excludedStudentIds, setExcludedStudentIds] = useState<Record<string, boolean>>({});
  const [showStudentPicker, setShowStudentPicker] = useState<boolean>(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(true);
  const [previewScale, setPreviewScale] = useState<number>(0.85);
  const [schoolProfile, setSchoolProfile] = useState<SchoolProfileInfo>(DEFAULT_SCHOOL_PROFILE);
  const portalRootRef = useRef<HTMLDivElement>(null);

  const sortedClasses = useMemo(() => {
    return [...(classes || [])].sort((a, b) =>
      String(a?.className || a?.classCode || '').localeCompare(
        String(b?.className || b?.classCode || ''),
        'km',
        { numeric: true }
      )
    );
  }, [classes]);

  // Sync selected class when modal opens
  useEffect(() => {
    if (!isOpen) return;
    if (initialClassId && sortedClasses.some((c) => c.id === initialClassId)) {
      setSelectedClassId(initialClassId);
    } else if (!selectedClassId && sortedClasses.length > 0) {
      setSelectedClassId(sortedClasses[0].id);
    }
    setExcludedStudentIds({});
  }, [isOpen, initialClassId, sortedClasses]);

  // Subscribe to school branding info
  useEffect(() => {
    if (!isOpen) return;
    const unsub = settingsService.subscribeOne('schoolInfo', (data: any) => {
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
    const map = new Map<string, any>();
    (allStudents || []).forEach((s) => {
      if (s?.id) map.set(s.id, s);
    });
    return map;
  }, [allStudents]);

  // Resolve all students enrolled in the selected class
  const rawClassStudents = useMemo(() => {
    if (!activeClass) return [];
    const memberIds = Array.from(new Set(getClassMemberIds(activeClass)));
    return memberIds
      .map((id) => {
        const found = studentById.get(id);
        if (found) return found;
        const fallback = Array.isArray(activeClass.studentsData)
          ? activeClass.studentsData.find((x: any) => x?.id === id)
          : null;
        if (fallback) return fallback;
        return null;
      })
      .filter(Boolean);
  }, [activeClass, studentById]);

  const filteredAndSortedStudents = useMemo(() => {
    let list = rawClassStudents.filter((s: any) => {
      if (hideDroppedOut && (s.status === 'ឈប់រៀន' || s.status === 'លុបចេញ')) {
        return false;
      }
      if (onlyWithPhoto && (!s.photo || String(s.photo).trim() === '')) {
        return false;
      }
      return true;
    });

    list = [...list].sort((a: any, b: any) => {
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
      if (sortMode === 'gender_male_first') {
        const ag = a.gender === 'ប្រុស' ? 0 : 1;
        const bg = b.gender === 'ប្រុស' ? 0 : 1;
        if (ag !== bg) return ag - bg;
        return String(a.fullName || '').localeCompare(String(b.fullName || ''), 'km');
      }
      if (sortMode === 'shift_asc') {
        const cmp = String(a.shift || '').localeCompare(String(b.shift || ''), 'km');
        if (cmp !== 0) return cmp;
        return String(a.fullName || '').localeCompare(String(b.fullName || ''), 'km');
      }
      return String(a.fullName || a.englishName || '').localeCompare(
        String(b.fullName || b.englishName || ''),
        'km'
      );
    });

    return list;
  }, [rawClassStudents, hideDroppedOut, onlyWithPhoto, sortMode]);

  const printableStudents = useMemo(
    () => filteredAndSortedStudents.filter((s: any) => !excludedStudentIds[s.id]),
    [filteredAndSortedStudents, excludedStudentIds]
  );

  const activePreset = useMemo(
    () => GRID_PRESETS.find((p) => p.id === densityId) || GRID_PRESETS[1],
    [densityId]
  );

  const gridDims = orientation === 'portrait' ? activePreset.portrait : activePreset.landscape;
  const perPage = gridDims.cols * gridDims.rows;

  const pages = useMemo(() => {
    if (printableStudents.length === 0) return [[]];
    const chunks: any[][] = [];
    for (let i = 0; i < printableStudents.length; i += perPage) {
      chunks.push(printableStudents.slice(i, i + perPage));
    }
    return chunks;
  }, [printableStudents, perPage]);

  const activeTheme = useMemo(
    () => BOARD_THEMES.find((t) => t.id === themeId) || BOARD_THEMES[0],
    [themeId]
  );

  const maleCount = useMemo(
    () => printableStudents.filter((s: any) => s.gender === 'ប្រុស').length,
    [printableStudents]
  );
  const femaleCount = useMemo(
    () => printableStudents.filter((s: any) => s.gender === 'ស្រី').length,
    [printableStudents]
  );

  const logoObj = useMemo(
    () => resolvePrintablePhotoSrc(schoolProfile.schoolLogoUrl || '/logo.png'),
    [schoolProfile.schoolLogoUrl]
  );

  if (!isOpen || typeof document === 'undefined') return null;

  const sheetSpec = A4_DIMS[orientation];
  const classDisplayLabel = activeClass
    ? activeClass.classCode && activeClass.className && activeClass.classCode !== activeClass.className
      ? `${activeClass.className} (${activeClass.classCode})`
      : activeClass.className || activeClass.classCode || '-'
    : '-';
  const shortClassBadge = activeClass?.className || activeClass?.classCode || '-';
  const todayStr = getTodayFormatted();

  // Dynamic typography scaling based on grid density so cards stay balanced & legible at any density
  const isDense = gridDims.cols >= 6 || gridDims.rows >= 5;
  const isUltra = gridDims.cols >= 6 && gridDims.rows >= 6;
  const nameFontPt = isUltra ? '6.8pt' : isDense ? '7.5pt' : '8.4pt';
  const metaFontPt = isUltra ? '5.6pt' : isDense ? '6.2pt' : '6.9pt';
  const cardPadMm = isUltra ? '1.2mm' : isDense ? '1.6mm' : '2mm';
  const gridGapMm = isUltra ? '1.8mm' : isDense ? '2.4mm' : '3.2mm';
  const aspectCss =
    photoAspect === '1x1' ? '1 / 1' : photoAspect === '4x5' ? '4 / 5' : '3 / 4';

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
    setTimeout(() => {
      window.print();
      setTimeout(cleanup, 1200);
    }, 100);
  };

  const cardCtrlStyle: React.CSSProperties = {
    background: 'rgba(30, 41, 59, 0.72)',
    border: '1px solid rgba(148, 163, 184, 0.2)',
    borderRadius: '10px',
    padding: '0.68rem 0.75rem',
    display: 'flex',
    flexDirection: 'column',
    gap: '0.48rem',
  };

  const inputCtrlStyle: React.CSSProperties = {
    width: '100%',
    padding: '0.36rem 0.55rem',
    borderRadius: '7px',
    border: '1px solid #475569',
    background: '#0f172a',
    color: '#f8fafc',
    fontSize: '0.76rem',
    outline: 'none',
  };

  const renderPageHeader = (pageIdx: number) => (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '4mm',
        padding: '2.5mm 3.8mm',
        borderRadius: '2.5mm',
        background: activeTheme.headerBg,
        color: activeTheme.headerText,
        border: `1px solid ${activeTheme.headerBorder}`,
        marginBottom: '3mm',
        flexShrink: 0,
      }}
    >
      {/* Left: School Logo & Name */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '2.6mm', minWidth: 0 }}>
        <img
          src={logoObj.proxySrc || '/logo.png'}
          alt="School Logo"
          crossOrigin="anonymous"
          onError={(e) => {
            const img = e.currentTarget;
            if (!img.dataset.fallbackUsed) {
              img.dataset.fallbackUsed = '1';
              img.src = '/logo.png';
            }
          }}
          style={{
            height: '11.5mm',
            width: 'auto',
            maxWidth: '18mm',
            objectFit: 'contain',
            display: 'block',
            flexShrink: 0,
          }}
        />
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: '9.5pt', fontWeight: 800, lineHeight: 1.25 }}>
            {schoolProfile.schoolFullNameKh || schoolProfile.schoolName || 'សាលាអន្តរជាតិប្រេនស្តម'}
          </div>
          <div style={{ fontSize: '6.5pt', fontWeight: 600, opacity: 0.82, letterSpacing: '0.03em' }}>
            {schoolProfile.schoolFullNameEn || 'BRAINSTORM INTERNATIONAL SCHOOL'}
          </div>
        </div>
      </div>

      {/* Right: Board Title & Class Metadata */}
      <div style={{ textAlign: 'right', minWidth: 0 }}>
        <div style={{ fontSize: '11pt', fontWeight: 900, lineHeight: 1.2 }}>
          {customTitle.trim() || `បញ្ជីរូបថតសិស្ស • ថ្នាក់ ${classDisplayLabel}`}
        </div>
        <div
          style={{
            fontSize: '7.2pt',
            fontWeight: 600,
            opacity: 0.9,
            marginTop: '0.8mm',
            display: 'flex',
            justifyContent: 'flex-end',
            flexWrap: 'wrap',
            gap: '2.2mm',
          }}
        >
          <span>គ្រូ៖ {activeClass?.teacherName || '—'}</span>
          <span>•</span>
          <span>វេន៖ {activeClass?.shift || '—'}</span>
          {activeClass?.time ? (
            <>
              <span>•</span>
              <span>ម៉ោង៖ {activeClass.time}</span>
            </>
          ) : null}
          <span>•</span>
          <span>
            សរុប {printableStudents.length} នាក់ (ស្រី {femaleCount} • ប្រុស {maleCount})
          </span>
          {pages.length > 1 ? (
            <>
              <span>•</span>
              <span>ទំព័រ {pageIdx + 1}/{pages.length}</span>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );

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
          borderBottom: '1px solid #334155',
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
              border: `1px solid ${activeTheme.headerBorder}`,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <AppIcon name="camera" size={16} />
          </span>
          <div>
            <div style={{ fontWeight: 800, fontSize: '0.94rem' }}>
              ព្រីនបញ្ជីរូបថតសិស្សក្នុងថ្នាក់ (A4)
            </div>
            <div style={{ fontSize: '0.72rem', color: '#94a3b8' }}>
              ថ្នាក់ {classDisplayLabel} • {printableStudents.length} នាក់ • {pages.length} ទំព័រ A4 ({gridDims.cols}×{gridDims.rows})
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
          {/* Quick Portrait / Landscape Toggle */}
          <div
            style={{
              display: 'inline-flex',
              background: '#1e293b',
              borderRadius: '8px',
              padding: '0.16rem',
              border: '1px solid #334155',
              gap: '0.15rem',
            }}
          >
            {(
              [
                { id: 'portrait', label: 'A4 បញ្ឈរ' },
                { id: 'landscape', label: 'A4 ផ្តេក' },
              ] as const
            ).map((ori) => (
              <button
                key={ori.id}
                type="button"
                onClick={() => setOrientation(ori.id)}
                style={{
                  padding: '0.26rem 0.55rem',
                  borderRadius: '6px',
                  border: 'none',
                  background: orientation === ori.id ? '#2563eb' : 'transparent',
                  color: orientation === ori.id ? '#ffffff' : '#cbd5e1',
                  fontSize: '0.73rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                {ori.label}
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
              border: `1px solid ${isSidebarOpen ? '#38bdf8' : '#475569'}`,
              background: isSidebarOpen ? 'rgba(56, 189, 248, 0.16)' : '#1e293b',
              color: isSidebarOpen ? '#7dd3fc' : '#e2e8f0',
              fontWeight: 700,
              fontSize: '0.78rem',
              cursor: 'pointer',
            }}
          >
            <AppIcon name="sliders" size={14} />
            <span>{isSidebarOpen ? 'លាក់ការកំណត់' : 'ជ្រើសថ្នាក់ & ទំហំ'}</span>
          </button>

          <PrintExportControls
            getExportElements={() =>
              collectPrintSheetElements(
                portalRootRef.current,
                '.receipt-a4-sheets-container .receipt-a4-preview-scale > *'
              )
            }
            fileNameBase={`class-photos-${(activeClass?.classCode || activeClass?.className || 'a4').replace(/\s+/g, '-')}`}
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
              background: 'linear-gradient(135deg, #2563eb, #1d4ed8)',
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
              border: '1px solid #475569',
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

      {/* Main Split Workspace: Left Controls + Right Live A4 Preview */}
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
            {/* Card 1: Select Class */}
            <div style={cardCtrlStyle}>
              <div style={{ fontSize: '0.78rem', fontWeight: 800, color: '#7dd3fc', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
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
                  size={18}
                  rightOffset="0.35rem"
                  title="សម្អាតការស្វែងរក"
                />
              </div>
              <select
                value={activeClass?.id || ''}
                onChange={(e) => {
                  setSelectedClassId(e.target.value);
                  setExcludedStudentIds({});
                }}
                style={{ ...inputCtrlStyle, fontWeight: 700, padding: '0.42rem 0.55rem' }}
              >
                {filteredClasses.map((c) => {
                  const cnt = getClassMemberIds(c).length;
                  return (
                    <option key={c.id} value={c.id}>
                      {c.className || c.classCode}
                      {c.classCode && c.className && c.classCode !== c.className
                        ? ` (${c.classCode})`
                        : ''}
                      {c.shift ? ` • ${c.shift}` : ''} — {cnt} នាក់
                    </option>
                  );
                })}
              </select>
              {activeClass && (
                <div style={{ fontSize: '0.69rem', color: '#94a3b8', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.25rem' }}>
                  <span>គ្រូ៖ <strong style={{ color: '#e2e8f0' }}>{activeClass.teacherName || '—'}</strong></span>
                  <span>សិស្ស៖ <strong style={{ color: '#6ee7b7' }}>{printableStudents.length}</strong> (ស្រី {femaleCount} / ប្រុស {maleCount})</span>
                </div>
              )}
            </div>

            {/* Card 2: Grid Size & Photo Shape */}
            <div style={cardCtrlStyle}>
              <div style={{ fontSize: '0.78rem', fontWeight: 800, color: '#6ee7b7', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                <AppIcon name="layers" size={14} />
                <span>ទំហំរូបថត &amp; ចំនួនលើក្រដាស A4</span>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.32rem' }}>
                {GRID_PRESETS.map((preset) => {
                  const d = orientation === 'portrait' ? preset.portrait : preset.landscape;
                  const active = densityId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => setDensityId(preset.id)}
                      style={{
                        padding: '0.36rem 0.45rem',
                        borderRadius: '7px',
                        border: active ? '1.5px solid #38bdf8' : '1px solid #334155',
                        background: active ? 'rgba(56, 189, 248, 0.16)' : '#0f172a',
                        color: active ? '#e0f2fe' : '#cbd5e1',
                        textAlign: 'left',
                        cursor: 'pointer',
                      }}
                    >
                      <div style={{ fontSize: '0.72rem', fontWeight: 800 }}>{preset.label}</div>
                      <div style={{ fontSize: '0.64rem', color: active ? '#7dd3fc' : '#94a3b8' }}>
                        {d.cols}×{d.rows} = {d.cols * d.rows} នាក់/ទំព័រ
                      </div>
                    </button>
                  );
                })}
              </div>

              <div>
                <div style={{ fontSize: '0.69rem', color: '#94a3b8', marginBottom: '0.28rem' }}>
                  សមាមាត្រស៊ុមរូបថត (Photo Ratio)
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.28rem' }}>
                  {(
                    [
                      { id: '3x4', label: '3×4 (កាត)' },
                      { id: '4x5', label: '4×5' },
                      { id: '1x1', label: '1×1 (ការ៉េ)' },
                    ] as const
                  ).map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => setPhotoAspect(r.id)}
                      style={{
                        padding: '0.28rem 0.35rem',
                        borderRadius: '6px',
                        border: photoAspect === r.id ? '1.5px solid #10b981' : '1px solid #334155',
                        background: photoAspect === r.id ? 'rgba(16, 185, 129, 0.18)' : '#0f172a',
                        color: photoAspect === r.id ? '#6ee7b7' : '#cbd5e1',
                        fontSize: '0.7rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      {r.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Card 3: Theme Color & Display Options */}
            <div style={cardCtrlStyle}>
              <div style={{ fontSize: '0.78rem', fontWeight: 800, color: '#fbbf24' }}>
                ពណ៌ &amp; ព័ត៌មានក្រោមរូបថត
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.28rem' }}>
                {BOARD_THEMES.map((th) => {
                  const selected = themeId === th.id;
                  return (
                    <button
                      key={th.id}
                      type="button"
                      onClick={() => setThemeId(th.id)}
                      style={{
                        padding: '0.2rem 0.48rem',
                        borderRadius: '6px',
                        border: selected ? '1.5px solid #38bdf8' : `1px solid ${th.headerBorder}`,
                        background: th.headerBg,
                        color: th.headerText,
                        fontSize: '0.68rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.24rem',
                      }}
                    >
                      <span
                        style={{
                          width: '8px',
                          height: '8px',
                          borderRadius: '999px',
                          background: th.accent,
                        }}
                      />
                      {th.label}
                    </button>
                  );
                })}
              </div>

              <div>
                <label style={{ fontSize: '0.68rem', color: '#94a3b8' }}>ចំណងជើងផ្ទាល់ខ្លួន (ស្រេចចិត្ត)</label>
                <input
                  type="text"
                  value={customTitle}
                  onChange={(e) => setCustomTitle(e.target.value)}
                  placeholder={`បញ្ជីរូបថតសិស្ស • ថ្នាក់ ${classDisplayLabel}`}
                  style={inputCtrlStyle}
                />
              </div>

              <div>
                <label style={{ fontSize: '0.68rem', color: '#94a3b8' }}>តម្រៀបសិស្សតាម</label>
                <select
                  value={sortMode}
                  onChange={(e) => setSortMode(e.target.value as SortMode)}
                  style={inputCtrlStyle}
                >
                  <option value="name_asc">ឈ្មោះសិស្ស (ក - អ)</option>
                  <option value="id_asc">អត្តលេខសិស្ស</option>
                  <option value="gender_female_first">ភេទ (ស្រីមុន)</option>
                  <option value="gender_male_first">ភេទ (ប្រុសមុន)</option>
                  <option value="shift_asc">វេនសិក្សា</option>
                </select>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.32rem', fontSize: '0.73rem', color: '#cbd5e1' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', cursor: 'pointer' }}>
                  <input type="checkbox" checked={hideDroppedOut} onChange={(e) => setHideDroppedOut(e.target.checked)} />
                  <span>លាក់សិស្សឈប់រៀន</span>
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', cursor: 'pointer' }}>
                  <input type="checkbox" checked={onlyWithPhoto} onChange={(e) => setOnlyWithPhoto(e.target.checked)} />
                  <span>បង្ហាញតែសិស្សដែលមានរូបថត</span>
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', cursor: 'pointer' }}>
                  <input type="checkbox" checked={showOrderBadge} onChange={(e) => setShowOrderBadge(e.target.checked)} />
                  <span>បង្ហាញលេខរៀង (01, 02...) លើរូប</span>
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', cursor: 'pointer' }}>
                  <input type="checkbox" checked={showEnglishName} onChange={(e) => setShowEnglishName(e.target.checked)} />
                  <span>បង្ហាញឈ្មោះអង់គ្លេសបន្ថែម</span>
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', cursor: 'pointer' }}>
                  <input type="checkbox" checked={showStudentId} onChange={(e) => setShowStudentId(e.target.checked)} />
                  <span>បង្ហាញអត្តលេខសិស្ស</span>
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', cursor: 'pointer' }}>
                  <input type="checkbox" checked={repeatHeaderEveryPage} onChange={(e) => setRepeatHeaderEveryPage(e.target.checked)} />
                  <span>បង្ហាញក្បាលទំព័រសាលាគ្រប់ទំព័រ</span>
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', cursor: 'pointer' }}>
                  <input type="checkbox" checked={dashedCutBorder} onChange={(e) => setDashedCutBorder(e.target.checked)} />
                  <span>ស៊ុមបន្ទាត់ដាច់ៗ (ស្រួលកាត់ជាកាត)</span>
                </label>
              </div>
            </div>

            {/* Card 4: Collapsible Individual Student Selection */}
            <div style={cardCtrlStyle}>
              <button
                type="button"
                onClick={() => setShowStudentPicker((v) => !v)}
                style={{
                  border: 'none',
                  background: 'transparent',
                  color: '#c4b5fd',
                  fontSize: '0.76rem',
                  fontWeight: 800,
                  padding: 0,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}
              >
                <span>
                  ជ្រើសសិស្សជាក់លាក់ ({printableStudents.length}/{filteredAndSortedStudents.length})
                </span>
                <AppIcon
                  name="chevron-down"
                  size={14}
                  style={{
                    transform: showStudentPicker ? 'rotate(180deg)' : 'none',
                    transition: 'transform 0.15s',
                  }}
                />
              </button>

              {showStudentPicker && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                  <div style={{ display: 'flex', gap: '0.45rem', fontSize: '0.68rem' }}>
                    <button
                      type="button"
                      onClick={() => setExcludedStudentIds({})}
                      style={{ background: 'none', border: 'none', color: '#7dd3fc', fontWeight: 700, cursor: 'pointer', padding: 0 }}
                    >
                      ជ្រើសទាំងអស់
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const allOff: Record<string, boolean> = {};
                        filteredAndSortedStudents.forEach((s: any) => {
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
                    {filteredAndSortedStudents.map((st: any, idx: number) => {
                      const checked = !excludedStudentIds[st.id];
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
                            background: checked ? 'rgba(59, 130, 246, 0.1)' : 'transparent',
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
                          <span style={{ fontSize: '0.64rem', color: st.gender === 'ស្រី' ? '#f472b6' : '#60a5fa' }}>
                            {st.gender || '-'}
                          </span>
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
              const showHeader = pageIdx === 0 || repeatHeaderEveryPage;
              const startIndex = pageIdx * perPage;

              return (
                <div key={`a4-page-${pageIdx}`} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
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
                    ទំព័រទី {pageIdx + 1} / {pages.length} • A4 {orientation === 'portrait' ? 'បញ្ឈរ (21×29.7cm)' : 'ផ្តេក (29.7×21cm)'}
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
                          padding: '7.5mm 8mm 6.5mm',
                          display: 'flex',
                          flexDirection: 'column',
                          fontFamily: "'Kantumruy Pro', 'Inter', 'Battambang', sans-serif",
                          overflow: 'hidden',
                          WebkitPrintColorAdjust: 'exact',
                          printColorAdjust: 'exact',
                        }}
                      >
                        {showHeader && renderPageHeader(pageIdx)}

                        {/* Photo Grid Area */}
                        {pageStudents.length === 0 ? (
                          <div
                            style={{
                              flex: 1,
                              display: 'flex',
                              flexDirection: 'column',
                              alignItems: 'center',
                              justifyContent: 'center',
                              color: '#64748b',
                              fontSize: '11pt',
                              border: '1px dashed #cbd5e1',
                              borderRadius: '3mm',
                            }}
                          >
                            មិនមានសិស្សសម្រាប់បង្ហាញក្នុងថ្នាក់នេះទេ
                          </div>
                        ) : (
                          <div
                            style={{
                              flex: 1,
                              minHeight: 0,
                              display: 'grid',
                              gridTemplateColumns: `repeat(${gridDims.cols}, minmax(0, 1fr))`,
                              gridTemplateRows: `repeat(${gridDims.rows}, minmax(0, 1fr))`,
                              gap: gridGapMm,
                            }}
                          >
                            {pageStudents.map((st: any, idx: number) => {
                              const orderNum = startIndex + idx + 1;
                              const isFemale = st.gender === 'ស្រី';
                              const studentName = st.fullName || st.englishName || '—';
                              const studentGender = st.gender || '—';
                              const studentClassLabel = shortClassBadge || st.level || '—';
                              const studentShift = st.shift || activeClass?.shift || '—';

                              return (
                                <div
                                  key={st.id || orderNum}
                                  style={{
                                    display: 'flex',
                                    flexDirection: 'column',
                                    background: activeTheme.cardBg,
                                    border: dashedCutBorder
                                      ? `1px dashed ${activeTheme.headerBorder}`
                                      : `1px solid ${activeTheme.cardBorder}`,
                                    borderRadius: dashedCutBorder ? '1.2mm' : '2.2mm',
                                    padding: cardPadMm,
                                    boxSizing: 'border-box',
                                    minHeight: 0,
                                    overflow: 'hidden',
                                    gap: isUltra ? '0.9mm' : '1.3mm',
                                  }}
                                >
                                  {/* Framed Student Photo */}
                                  <div
                                    style={{
                                      flex: 1,
                                      minHeight: 0,
                                      width: '100%',
                                      display: 'flex',
                                      alignItems: 'center',
                                      justifyContent: 'center',
                                      overflow: 'hidden',
                                    }}
                                  >
                                    <div
                                      style={{
                                        position: 'relative',
                                        height: '100%',
                                        maxWidth: '100%',
                                        aspectRatio: aspectCss,
                                        borderRadius: '1.6mm',
                                        overflow: 'hidden',
                                        border: '0.6pt solid #e2e8f0',
                                        background: activeTheme.photoBg,
                                      }}
                                    >
                                      <StudentCardPhoto
                                        rawUrl={st.photo}
                                        name={studentName}
                                        gender={studentGender}
                                        bg={activeTheme.photoBg}
                                      />
                                      {showOrderBadge && (
                                        <span
                                          style={{
                                            position: 'absolute',
                                            top: '1mm',
                                            left: '1mm',
                                            padding: '0.2mm 1.3mm',
                                            borderRadius: '1mm',
                                            background: activeTheme.badgeBg,
                                            color: activeTheme.badgeText,
                                            fontSize: isUltra ? '5pt' : '5.6pt',
                                            fontWeight: 800,
                                            lineHeight: 1.25,
                                            boxShadow: '0 1px 2px rgba(0,0,0,0.2)',
                                          }}
                                        >
                                          {String(orderNum).padStart(2, '0')}
                                        </span>
                                      )}
                                    </div>
                                  </div>

                                  {/* Caption Directly Below Photo: ឈ្មោះ · ភេទ · ថ្នាក់ · វេន */}
                                  <div
                                    style={{
                                      flexShrink: 0,
                                      textAlign: 'center',
                                      display: 'flex',
                                      flexDirection: 'column',
                                      gap: isUltra ? '0.35mm' : '0.55mm',
                                      lineHeight: 1.22,
                                    }}
                                  >
                                    {/* Name */}
                                    <div
                                      style={{
                                        fontSize: nameFontPt,
                                        fontWeight: 800,
                                        color: '#0f172a',
                                        whiteSpace: 'nowrap',
                                        overflow: 'hidden',
                                        textOverflow: 'ellipsis',
                                      }}
                                    >
                                      {studentName}
                                    </div>

                                    {showEnglishName && st.englishName && st.fullName && (
                                      <div
                                        style={{
                                          fontSize: metaFontPt,
                                          fontWeight: 600,
                                          color: '#64748b',
                                          whiteSpace: 'nowrap',
                                          overflow: 'hidden',
                                          textOverflow: 'ellipsis',
                                        }}
                                      >
                                        {st.englishName}
                                      </div>
                                    )}

                                    {/* Gender + Class Row */}
                                    <div
                                      style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        flexWrap: 'wrap',
                                        gap: '1mm',
                                        fontSize: metaFontPt,
                                        color: '#334155',
                                        fontWeight: 700,
                                      }}
                                    >
                                      <span
                                        style={{
                                          padding: '0.15mm 1.3mm',
                                          borderRadius: '999px',
                                          background: isFemale ? '#fce7f3' : '#dbeafe',
                                          color: isFemale ? '#be185d' : '#1d4ed8',
                                          fontWeight: 800,
                                        }}
                                      >
                                        ភេទ៖ {studentGender}
                                      </span>
                                      <span
                                        style={{
                                          color: activeTheme.accent,
                                          whiteSpace: 'nowrap',
                                          overflow: 'hidden',
                                          textOverflow: 'ellipsis',
                                          maxWidth: '100%',
                                        }}
                                      >
                                        ថ្នាក់៖ {studentClassLabel}
                                      </span>
                                    </div>

                                    {/* Shift (+ optional Student ID) Row */}
                                    <div
                                      style={{
                                        fontSize: metaFontPt,
                                        color: '#475569',
                                        fontWeight: 600,
                                        whiteSpace: 'nowrap',
                                        overflow: 'hidden',
                                        textOverflow: 'ellipsis',
                                      }}
                                    >
                                      វេន៖ {studentShift}
                                      {showStudentId && st.studentId ? ` • ${st.studentId}` : ''}
                                    </div>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}

                        {/* Compact Footer Strip */}
                        <div
                          style={{
                            marginTop: '2.5mm',
                            paddingTop: '1.3mm',
                            borderTop: `0.6pt solid ${activeTheme.cardBorder}`,
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            fontSize: '6.6pt',
                            color: '#64748b',
                            flexShrink: 0,
                          }}
                        >
                          <span>
                            {schoolProfile.schoolFullNameKh || schoolProfile.schoolName} • ថ្នាក់ {classDisplayLabel}
                          </span>
                          <span>
                            ថ្ងៃទី {todayStr} • ទំព័រ {pageIdx + 1} / {pages.length}
                          </span>
                        </div>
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

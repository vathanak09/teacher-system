"use client";

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { settingsService } from '@/services/db';
import { convertDriveImageLink } from '@/utils/driveLink';
import { AppIcon } from '@/components/AppIcons';
import SearchClearButton from '@/components/SearchClearButton';
import PrintExportControls from '@/components/print/PrintExportControls';
import {
  PrintSinglePageNavBar,
  PrintSinglePageToggle,
} from '@/components/print/PrintSinglePageControls';
import { collectPrintSheetElements } from '@/utils/printExport';
import {
  DEFAULT_CARD_BACK_CONTENT,
  DEFAULT_CARD_CALIBRATION,
  DuplexSheetLayout,
  MODERN_CARD_DESIGNS,
  ModernCardDesignId,
  StudentCardBackContent,
  StudentCardCalibrationConfig,
  StudentCardData,
  StudentCardPrintMode,
  buildPrintSheets,
  clampNumber,
  getCardDisplayName,
  getDefaultExpiryDateString,
  sanitizeCalibrationConfig,
} from './studentCardTypes';
import {
  ModernIdCardBack,
  ModernIdCardFront,
  PreprintOverlayCardFace,
} from './StudentIdCardFace';

const STORAGE_KEY = 'bsis_student_id_card_studio_v1';
const MM_TO_PX = 96 / 25.4;

export interface StudentIdCardPrintModalProps {
  isOpen: boolean;
  onClose: () => void;
  allStudents: any[];
  classesData?: any[];
  initialSelectedIds?: string[];
}

interface PersistedCardStudioPrefs {
  mode: StudentCardPrintMode;
  designId: ModernCardDesignId;
  duplexLayout: DuplexSheetLayout;
  expiryDate: string;
  calibration: StudentCardCalibrationConfig;
  backContent: StudentCardBackContent;
  showCutGuides: boolean;
  showClassOnModern: boolean;
  perStudentPhotoPosY: Record<string, number>;
}

function resolveLogoPreviewSrc(rawUrl?: string | null): string {
  const raw = String(rawUrl || '').trim();
  if (!raw) return '/bsis_logo.png';
  if (raw.startsWith('/') || raw.startsWith('data:') || raw.startsWith('blob:')) return raw;
  const direct = convertDriveImageLink(raw);
  return `/api/proxy-image?url=${encodeURIComponent(direct)}`;
}

function CropCornersOverlay({
  widthMm,
  heightMm,
  showFoldCenterLine = false,
}: {
  widthMm: number;
  heightMm: number;
  showFoldCenterLine?: boolean;
}) {
  const tick = 3.2;
  const pad = 4;
  const w = widthMm + pad * 2;
  const h = heightMm + pad * 2;
  const stroke = '#64748b';

  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      style={{
        position: 'absolute',
        left: `${-pad}mm`,
        top: `${-pad}mm`,
        width: `${w}mm`,
        height: `${h}mm`,
        pointerEvents: 'none',
        overflow: 'visible',
        zIndex: 5,
      }}
    >
      {/* Top-Left corner mark */}
      <path d={`M ${pad - tick} ${pad} H ${pad - 0.5} M ${pad} ${pad - tick} V ${pad - 0.5}`} stroke={stroke} strokeWidth="0.28" fill="none" />
      {/* Top-Right corner mark */}
      <path d={`M ${pad + widthMm + 0.5} ${pad} H ${pad + widthMm + tick} M ${pad + widthMm} ${pad - tick} V ${pad - 0.5}`} stroke={stroke} strokeWidth="0.28" fill="none" />
      {/* Bottom-Left corner mark */}
      <path d={`M ${pad - tick} ${pad + heightMm} H ${pad - 0.5} M ${pad} ${pad + heightMm + 0.5} V ${pad + heightMm + tick}`} stroke={stroke} strokeWidth="0.28" fill="none" />
      {/* Bottom-Right corner mark */}
      <path d={`M ${pad + widthMm + 0.5} ${pad + heightMm} H ${pad + widthMm + tick} M ${pad + widthMm} ${pad + heightMm + 0.5} V ${pad + heightMm + tick}`} stroke={stroke} strokeWidth="0.28" fill="none" />

      {showFoldCenterLine && (
        <>
          <line
            x1={pad + widthMm / 2}
            y1={pad - 3}
            x2={pad + widthMm / 2}
            y2={pad + heightMm + 3}
            stroke="#475569"
            strokeWidth="0.3"
            strokeDasharray="1.4 1.2"
          />
          <circle cx={pad + widthMm / 2} cy={pad - 1.5} r="0.45" fill="#475569" />
          <circle cx={pad + widthMm / 2} cy={pad + heightMm + 1.5} r="0.45" fill="#475569" />
        </>
      )}
    </svg>
  );
}

function CutAssemblyPairCard({
  student,
  designId,
  cardWidthMm,
  cardHeightMm,
  layout,
  showCutGuides,
  showClassBadge,
  expiryDate,
  content,
  logoSrc,
  photoPosY,
}: {
  student: StudentCardData;
  designId: ModernCardDesignId;
  cardWidthMm: number;
  cardHeightMm: number;
  layout: DuplexSheetLayout;
  showCutGuides: boolean;
  showClassBadge: boolean;
  expiryDate: string;
  content: StudentCardBackContent;
  logoSrc: string;
  photoPosY: number;
}) {
  const isFoldable = layout === 'a4_foldable_pair';
  const gapMm = isFoldable ? 0 : 7;
  const totalWidthMm = cardWidthMm * 2 + gapMm;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
      <div
        style={{
          width: `${totalWidthMm}mm`,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          fontSize: '6.6pt',
          fontWeight: 700,
          color: '#64748b',
          marginBottom: '1.6mm',
          fontFamily: "'Battambang', 'Inter', sans-serif",
        }}
      >
        <span>
          {getCardDisplayName(student)}
          {student.studentId ? ` • ${student.studentId}` : ''}
        </span>
        <span>
          {isFoldable
            ? '✂ កាត់គែមជុំវិញ រួចបត់ពាក់កណ្តាលមុខ-ក្រោយ'
            : '✂ កាត់មុខ និងក្រោយផ្គុំចូលគ្នា'}
        </span>
      </div>

      <div
        style={{
          position: 'relative',
          display: 'flex',
          alignItems: 'flex-start',
          gap: `${gapMm}mm`,
        }}
      >
        {isFoldable ? (
          <>
            {showCutGuides && (
              <CropCornersOverlay
                widthMm={cardWidthMm * 2}
                heightMm={cardHeightMm}
                showFoldCenterLine
              />
            )}
            <div style={{ outline: showCutGuides ? '0.2mm solid rgba(148,163,184,0.45)' : 'none' }}>
              <ModernIdCardFront
                student={student}
                designId={designId}
                widthMm={cardWidthMm}
                heightMm={cardHeightMm}
                expiryDate={expiryDate}
                content={content}
                logoSrc={logoSrc}
                photoPosY={photoPosY}
                showClassBadge={showClassBadge}
              />
            </div>
            <div style={{ outline: showCutGuides ? '0.2mm solid rgba(148,163,184,0.45)' : 'none' }}>
              <ModernIdCardBack
                designId={designId}
                widthMm={cardWidthMm}
                heightMm={cardHeightMm}
                content={content}
                logoSrc={logoSrc}
              />
            </div>
          </>
        ) : (
          <>
            <div style={{ position: 'relative' }}>
              {showCutGuides && (
                <CropCornersOverlay widthMm={cardWidthMm} heightMm={cardHeightMm} />
              )}
              <div style={{ outline: showCutGuides ? '0.2mm solid rgba(148,163,184,0.45)' : 'none' }}>
                <ModernIdCardFront
                  student={student}
                  designId={designId}
                  widthMm={cardWidthMm}
                  heightMm={cardHeightMm}
                  expiryDate={expiryDate}
                  content={content}
                  logoSrc={logoSrc}
                  photoPosY={photoPosY}
                  showClassBadge={showClassBadge}
                />
              </div>
            </div>
            <div style={{ position: 'relative' }}>
              {showCutGuides && (
                <CropCornersOverlay widthMm={cardWidthMm} heightMm={cardHeightMm} />
              )}
              <div style={{ outline: showCutGuides ? '0.2mm solid rgba(148,163,184,0.45)' : 'none' }}>
                <ModernIdCardBack
                  designId={designId}
                  widthMm={cardWidthMm}
                  heightMm={cardHeightMm}
                  content={content}
                  logoSrc={logoSrc}
                />
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export default function StudentIdCardPrintModal({
  isOpen,
  onClose,
  allStudents,
  classesData = [],
  initialSelectedIds = [],
}: StudentIdCardPrintModalProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const previewWrapRef = useRef<HTMLDivElement>(null);
  const hydratedRef = useRef(false);

  const [mode, setMode] = useState<StudentCardPrintMode>('preprint_overlay');
  const [designId, setDesignId] = useState<ModernCardDesignId>('royal-wave');
  const [duplexLayout, setDuplexLayout] = useState<DuplexSheetLayout>('a4_foldable_pair');
  const [expiryDate, setExpiryDate] = useState<string>(() => getDefaultExpiryDateString());
  const [calibration, setCalibration] = useState<StudentCardCalibrationConfig>(
    DEFAULT_CARD_CALIBRATION
  );
  const [backContent, setBackContent] = useState<StudentCardBackContent>(
    DEFAULT_CARD_BACK_CONTENT
  );
  const [schoolLogoUrl, setSchoolLogoUrl] = useState<string>('');
  const [guideOpacity, setGuideOpacity] = useState<number>(1);
  const [printPreprintBackground, setPrintPreprintBackground] = useState<boolean>(false);
  const [showCutGuides, setShowCutGuides] = useState<boolean>(true);
  const [showClassOnModern, setShowClassOnModern] = useState<boolean>(true);
  const [perStudentPhotoPosY, setPerStudentPhotoPosY] = useState<Record<string, number>>({});

  // Student picker states
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [pickerSearch, setPickerSearch] = useState('');
  const [pickerClassFilter, setPickerClassFilter] = useState('');
  const [pickerStatusFilter, setPickerStatusFilter] = useState<'កំពុងសិក្សា' | 'ទាំងអស់'>(
    'កំពុងសិក្សា'
  );

  // Accordion UI states
  const [showAdvancedCalibration, setShowAdvancedCalibration] = useState(false);
  const [showCardContentEditor, setShowCardContentEditor] = useState(false);
  const [showStudentPicker, setShowStudentPicker] = useState(true);

  // Preview viewport controls
  const [zoom, setZoom] = useState<number>(1);
  const [autoFitZoom, setAutoFitZoom] = useState<boolean>(true);
  const [singlePageMode, setSinglePageMode] = useState<boolean>(false);
  const [activePageIdx, setActivePageIdx] = useState<number>(0);

  // Load persisted studio settings once
  useEffect(() => {
    if (typeof window === 'undefined' || hydratedRef.current) return;
    hydratedRef.current = true;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<PersistedCardStudioPrefs>;
        if (parsed.mode === 'preprint_overlay' || parsed.mode === 'modern_duplex') {
          setMode(parsed.mode);
        }
        if (
          parsed.designId &&
          MODERN_CARD_DESIGNS.some((d) => d.id === parsed.designId)
        ) {
          setDesignId(parsed.designId);
        }
        if (
          parsed.duplexLayout === 'a4_foldable_pair' ||
          parsed.duplexLayout === 'a4_cut_separated' ||
          parsed.duplexLayout === 'single_card_pages'
        ) {
          setDuplexLayout(parsed.duplexLayout);
        }
        if (typeof parsed.expiryDate === 'string' && parsed.expiryDate.trim()) {
          setExpiryDate(parsed.expiryDate);
        }
        if (parsed.calibration) {
          setCalibration(sanitizeCalibrationConfig(parsed.calibration));
        }
        if (parsed.backContent) {
          setBackContent({
            ...DEFAULT_CARD_BACK_CONTENT,
            ...parsed.backContent,
            curriculumLines: Array.isArray(parsed.backContent.curriculumLines)
              ? parsed.backContent.curriculumLines
              : DEFAULT_CARD_BACK_CONTENT.curriculumLines,
          });
        }
        if (typeof parsed.showCutGuides === 'boolean') {
          setShowCutGuides(parsed.showCutGuides);
        }
        if (typeof parsed.showClassOnModern === 'boolean') {
          setShowClassOnModern(parsed.showClassOnModern);
        }
        if (parsed.perStudentPhotoPosY && typeof parsed.perStudentPhotoPosY === 'object') {
          setPerStudentPhotoPosY(parsed.perStudentPhotoPosY);
        }
      }
    } catch {
      // Ignore corrupt localStorage
    }
  }, []);

  // Persist user preferences to localStorage (never touches Firestore audit logs)
  useEffect(() => {
    if (typeof window === 'undefined' || !hydratedRef.current) return;
    try {
      const payload: PersistedCardStudioPrefs = {
        mode,
        designId,
        duplexLayout,
        expiryDate,
        calibration,
        backContent,
        showCutGuides,
        showClassOnModern,
        perStudentPhotoPosY,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore quota errors
    }
  }, [
    mode,
    designId,
    duplexLayout,
    expiryDate,
    calibration,
    backContent,
    showCutGuides,
    showClassOnModern,
    perStudentPhotoPosY,
  ]);

  // Load school logo & fallback schoolInfo once modal opens
  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    settingsService
      .getById('schoolInfo')
      .then((info: any) => {
        if (cancelled || !info) return;
        if (info.schoolLogoUrl) {
          setSchoolLogoUrl(String(info.schoolLogoUrl));
        }
      })
      .catch(() => {
        // Ignore network errors and use built-in BSIS assets
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  // Initialize selected students cleanly each time the modal opens
  useEffect(() => {
    if (!isOpen) return;
    setActivePageIdx(0);
    if (initialSelectedIds && initialSelectedIds.length > 0) {
      setSelectedIds(initialSelectedIds);
      return;
    }
    const active = allStudents
      .filter((s) => !s?.status || s.status === 'កំពុងសិក្សា')
      .slice(0, 4)
      .map((s) => s.id)
      .filter(Boolean);
    setSelectedIds(
      active.length > 0
        ? active
        : allStudents
            .slice(0, 4)
            .map((s) => s.id)
            .filter(Boolean)
    );
  }, [isOpen, initialSelectedIds, allStudents]);

  const classOptions = useMemo(() => {
    const names = new Set<string>();
    classesData.forEach((c: any) => {
      if (c?.className) names.add(String(c.className));
    });
    allStudents.forEach((s: any) => {
      if (s?.className) names.add(String(s.className));
    });
    return Array.from(names).sort((a, b) => a.localeCompare(b, 'km'));
  }, [classesData, allStudents]);

  const pickerStudents = useMemo(() => {
    const q = pickerSearch.trim().toLowerCase();
    return allStudents.filter((s: any) => {
      if (pickerStatusFilter === 'កំពុងសិក្សា' && s?.status && s.status !== 'កំពុងសិក្សា') {
        return false;
      }
      if (pickerClassFilter && String(s?.className || '') !== pickerClassFilter) {
        return false;
      }
      if (!q) return true;
      return (
        String(s?.fullName || '').toLowerCase().includes(q) ||
        String(s?.englishName || '').toLowerCase().includes(q) ||
        String(s?.studentId || '').toLowerCase().includes(q) ||
        String(s?.className || '').toLowerCase().includes(q)
      );
    });
  }, [allStudents, pickerSearch, pickerClassFilter, pickerStatusFilter]);

  const selectedStudents = useMemo(() => {
    const map = new Map<string, StudentCardData>();
    allStudents.forEach((s: any) => {
      if (s?.id) map.set(s.id, s);
    });
    return selectedIds
      .map((id) => map.get(id))
      .filter((s): s is StudentCardData => Boolean(s));
  }, [allStudents, selectedIds]);

  const sheets = useMemo(
    () => buildPrintSheets(selectedStudents, mode, duplexLayout),
    [selectedStudents, mode, duplexLayout]
  );

  const isSingleCardSheet =
    mode === 'preprint_overlay' || duplexLayout === 'single_card_pages';
  const sheetWidthMm = isSingleCardSheet ? calibration.cardWidthMm : 210;
  const sheetHeightMm = isSingleCardSheet ? calibration.cardHeightMm : 297;
  const sheetWidthPx = sheetWidthMm * MM_TO_PX;
  const sheetHeightPx = sheetHeightMm * MM_TO_PX;

  useEffect(() => {
    if (activePageIdx >= sheets.length) {
      setActivePageIdx(Math.max(0, sheets.length - 1));
    }
  }, [sheets.length, activePageIdx]);

  // Responsive auto-zoom so 75x103mm cards appear comfortable on screen and A4 fits viewport width
  useEffect(() => {
    if (!isOpen || !autoFitZoom) return;
    const calc = () => {
      const containerW = previewWrapRef.current?.clientWidth || window.innerWidth - 420;
      if (isSingleCardSheet) {
        const ideal = Math.min(1.55, Math.max(0.85, (containerW - 60) / sheetWidthPx));
        setZoom(Math.round(Math.min(1.45, ideal) * 100) / 100);
      } else {
        const available = Math.max(320, containerW - 48);
        const fit = Math.min(1.05, Math.max(0.36, available / sheetWidthPx));
        setZoom(Math.round(fit * 100) / 100);
      }
    };
    const timer = window.setTimeout(calc, 30);
    window.addEventListener('resize', calc);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('resize', calc);
    };
  }, [isOpen, autoFitZoom, isSingleCardSheet, sheetWidthPx]);

  if (!isOpen || typeof document === 'undefined') return null;

  const effectiveLogoSrc = resolveLogoPreviewSrc(schoolLogoUrl);

  const toggleStudent = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const selectAllFiltered = () => {
    const filteredIds = pickerStudents.map((s: any) => s.id).filter(Boolean);
    setSelectedIds((prev) => Array.from(new Set([...prev, ...filteredIds])));
  };

  const clearSelection = () => setSelectedIds([]);

  const updateCalField = <K extends keyof StudentCardCalibrationConfig>(
    key: K,
    value: number
  ) => {
    setCalibration((prev) => sanitizeCalibrationConfig({ ...prev, [key]: value }));
  };

  const handlePrint = () => {
    if (typeof window === 'undefined' || sheets.length === 0) return;
    const styleId = 'bsis-a4-landscape-page-rule';
    let styleEl = document.getElementById(styleId) as HTMLStyleElement | null;
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = styleId;
      document.head.appendChild(styleEl);
    }
    styleEl.textContent = isSingleCardSheet
      ? `@page { size: ${sheetWidthMm}mm ${sheetHeightMm}mm; margin: 0; }`
      : `@page { size: A4 portrait; margin: 0; }`;

    document.body.classList.add('printing-receipt-a4');
    let done = false;
    const cleanup = () => {
      if (done) return;
      done = true;
      document.body.classList.remove('printing-receipt-a4');
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    window.setTimeout(() => {
      window.print();
      window.setTimeout(cleanup, 1200);
    }, 110);
  };

  const ctrlCardStyle: React.CSSProperties = {
    background: 'rgba(30, 41, 59, 0.74)',
    border: '1px solid rgba(148, 163, 184, 0.2)',
    borderRadius: '10px',
    padding: '0.68rem 0.75rem',
    display: 'flex',
    flexDirection: 'column',
    gap: '0.5rem',
  };

  const ctrlInputStyle: React.CSSProperties = {
    width: '100%',
    padding: '0.35rem 0.55rem',
    borderRadius: '7px',
    border: '1px solid #475569',
    background: '#0f172a',
    color: '#f8fafc',
    fontSize: '0.76rem',
    outline: 'none',
  };

  const pageNavOptions = sheets.map((s) => ({
    key: s.key,
    label: s.label,
  }));

  const currentYear = new Date().getFullYear();

  return createPortal(
    <div
      id="payment-print-portal-root"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 100020,
        background: '#1e293b',
        display: 'flex',
        flexDirection: 'column',
        overflowY: 'auto',
      }}
    >
      {/* Top Dark Studio Toolbar */}
      <div
        className="no-print"
        style={{
          position: 'sticky',
          top: 0,
          zIndex: 30,
          background: 'rgba(15, 23, 42, 0.96)',
          backdropFilter: 'blur(10px)',
          borderBottom: '1px solid rgba(148, 163, 184, 0.22)',
          padding: '0.65rem 1rem',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.75rem',
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
          <div
            style={{
              width: '34px',
              height: '34px',
              borderRadius: '9px',
              background: 'linear-gradient(135deg, #2563eb, #0284c7)',
              color: '#ffffff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <AppIcon name="printer" size={18} />
          </div>
          <div>
            <div style={{ color: '#f8fafc', fontWeight: 800, fontSize: '0.96rem', lineHeight: 1.2 }}>
              រៀបចំ និងព្រីនកាតសិស្ស (Student ID Card Studio)
            </div>
            <div style={{ color: '#94a3b8', fontSize: '0.74rem', marginTop: '0.1rem' }}>
              ទំហំកាត {calibration.cardWidthMm}×{calibration.cardHeightMm} mm • បានជ្រើស {selectedStudents.length} សិស្ស • {sheets.length} ទំព័រព្រីន
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
          {/* Zoom Controls */}
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.2rem',
              background: '#0f172a',
              border: '1px solid rgba(148, 163, 184, 0.28)',
              borderRadius: '8px',
              padding: '0.2rem 0.35rem',
            }}
          >
            <button
              type="button"
              onClick={() => {
                setAutoFitZoom(false);
                setZoom((z) => clampNumber(z - 0.12, 0.3, 2, 1));
              }}
              style={{
                border: 'none',
                background: 'transparent',
                color: '#cbd5e1',
                cursor: 'pointer',
                padding: '0.2rem',
              }}
              title="បង្រួម"
            >
              <AppIcon name="zoom-out" size={15} />
            </button>
            <span
              style={{
                color: '#e2e8f0',
                fontSize: '0.74rem',
                fontWeight: 700,
                minWidth: '42px',
                textAlign: 'center',
              }}
            >
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => {
                setAutoFitZoom(false);
                setZoom((z) => clampNumber(z + 0.12, 0.3, 2, 1));
              }}
              style={{
                border: 'none',
                background: 'transparent',
                color: '#cbd5e1',
                cursor: 'pointer',
                padding: '0.2rem',
              }}
              title="ពង្រីក"
            >
              <AppIcon name="zoom-in" size={15} />
            </button>
            <button
              type="button"
              onClick={() => setAutoFitZoom(true)}
              style={{
                border: 'none',
                background: autoFitZoom ? '#1e40af' : '#1e293b',
                color: '#f8fafc',
                fontSize: '0.7rem',
                fontWeight: 700,
                borderRadius: '5px',
                padding: '0.2rem 0.42rem',
                cursor: 'pointer',
              }}
            >
              Auto
            </button>
          </div>

          {sheets.length > 1 && (
            <PrintSinglePageToggle
              checked={singlePageMode}
              onChange={setSinglePageMode}
            />
          )}

          <PrintExportControls
            getExportElements={() =>
              collectPrintSheetElements(stageRef.current, '.receipt-a4-sheet')
            }
            fileNameBase={
              mode === 'preprint_overlay'
                ? 'BSIS-Student-ID-Cards-Overlay'
                : `BSIS-Student-ID-Cards-${designId}`
            }
            disabled={sheets.length === 0}
            disabledTitle="សូមជ្រើសរើសសិស្សយ៉ាងតិច ១ នាក់ជាមុនសិន"
          />

          <button
            type="button"
            disabled={sheets.length === 0}
            onClick={handlePrint}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.38rem',
              padding: '0.45rem 0.95rem',
              borderRadius: '9px',
              border: 'none',
              background:
                sheets.length === 0
                  ? '#334155'
                  : 'linear-gradient(135deg, #10b981, #059669)',
              color: sheets.length === 0 ? '#94a3b8' : '#ffffff',
              fontSize: '0.82rem',
              fontWeight: 800,
              cursor: sheets.length === 0 ? 'not-allowed' : 'pointer',
              boxShadow: sheets.length === 0 ? 'none' : '0 4px 12px rgba(16, 185, 129, 0.32)',
            }}
          >
            <AppIcon name="printer" size={16} />
            <span>ព្រីនកាត ({sheets.length} ទំព័រ)</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: '34px',
              height: '34px',
              borderRadius: '8px',
              border: '1px solid rgba(148, 163, 184, 0.3)',
              background: '#1e293b',
              color: '#f8fafc',
              cursor: 'pointer',
            }}
            title="បិទ"
          >
            <AppIcon name="x" size={17} />
          </button>
        </div>
      </div>

      {/* Main Split Workspace */}
      <div className="print-workspace-body">
        {/* Left Controls Sidebar */}
        <aside className="print-left-sidebar print-sidebar-wide no-print">
          {/* 1. Mode Switcher */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.45rem' }}>
            <button
              type="button"
              onClick={() => setMode('preprint_overlay')}
              style={{
                padding: '0.58rem 0.5rem',
                borderRadius: '10px',
                border: `1.5px solid ${
                  mode === 'preprint_overlay' ? '#38bdf8' : 'rgba(148, 163, 184, 0.24)'
                }`,
                background:
                  mode === 'preprint_overlay'
                    ? 'linear-gradient(135deg, rgba(14, 165, 233, 0.25), rgba(37, 99, 235, 0.25))'
                    : 'rgba(30, 41, 59, 0.72)',
                color: '#f8fafc',
                textAlign: 'left',
                cursor: 'pointer',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.32rem', fontSize: '0.78rem', fontWeight: 800 }}>
                <AppIcon name="sliders" size={14} />
                <span>ព្រីនលើកាតស្រាប់</span>
              </div>
              <div style={{ fontSize: '0.67rem', color: '#cbd5e1', marginTop: '0.2rem', lineHeight: 1.3 }}>
                ១ ទំព័រ ១ សន្លឹក • ព្រីនតែទិន្នន័យ &amp; រូបថត
              </div>
            </button>

            <button
              type="button"
              onClick={() => setMode('modern_duplex')}
              style={{
                padding: '0.58rem 0.5rem',
                borderRadius: '10px',
                border: `1.5px solid ${
                  mode === 'modern_duplex' ? '#34d399' : 'rgba(148, 163, 184, 0.24)'
                }`,
                background:
                  mode === 'modern_duplex'
                    ? 'linear-gradient(135deg, rgba(16, 185, 129, 0.24), rgba(5, 150, 105, 0.24))'
                    : 'rgba(30, 41, 59, 0.72)',
                color: '#f8fafc',
                textAlign: 'left',
                cursor: 'pointer',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.32rem', fontSize: '0.78rem', fontWeight: 800 }}>
                <AppIcon name="sparkles" size={14} />
                <span>ឌីហ្សាញថ្មី មុខ-ក្រោយ</span>
              </div>
              <div style={{ fontSize: '0.67rem', color: '#cbd5e1', marginTop: '0.2rem', lineHeight: 1.3 }}>
                ៥ គំរូទំនើប • កាត់ផ្គុំមុខក្រោយ
              </div>
            </button>
          </div>

          {/* 2. Common Expiry & Physical Dimensions */}
          <div style={ctrlCardStyle}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: '0.78rem', fontWeight: 800, color: '#e2e8f0' }}>
                កាលបរិច្ឆេទផុតកំណត់ &amp; ទំហំកាត
              </span>
              <span style={{ fontSize: '0.7rem', color: '#94a3b8' }}>
                {calibration.cardWidthMm}×{calibration.cardHeightMm} mm
              </span>
            </div>

            <div style={{ display: 'flex', gap: '0.35rem', alignItems: 'center' }}>
              <input
                type="text"
                value={expiryDate}
                onChange={(e) => setExpiryDate(e.target.value)}
                placeholder="31-12-2027"
                style={{ ...ctrlInputStyle, flex: 1 }}
              />
              <button
                type="button"
                onClick={() => setExpiryDate(`31-12-${currentYear + 1}`)}
                style={{
                  padding: '0.34rem 0.5rem',
                  borderRadius: '7px',
                  border: '1px solid #475569',
                  background: '#1e293b',
                  color: '#cbd5e1',
                  fontSize: '0.7rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                }}
              >
                +១ឆ្នាំ
              </button>
              <button
                type="button"
                onClick={() => setExpiryDate(`31-12-${currentYear + 2}`)}
                style={{
                  padding: '0.34rem 0.5rem',
                  borderRadius: '7px',
                  border: '1px solid #475569',
                  background: '#1e293b',
                  color: '#cbd5e1',
                  fontSize: '0.7rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                }}
              >
                +២ឆ្នាំ
              </button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.45rem' }}>
              <label style={{ fontSize: '0.71rem', color: '#cbd5e1', display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
                <span>ទទឹងកាត (mm)</span>
                <input
                  type="number"
                  step="0.5"
                  min="50"
                  max="120"
                  value={calibration.cardWidthMm}
                  onChange={(e) => updateCalField('cardWidthMm', Number(e.target.value))}
                  style={ctrlInputStyle}
                />
              </label>
              <label style={{ fontSize: '0.71rem', color: '#cbd5e1', display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
                <span>កម្ពស់កាត (mm)</span>
                <input
                  type="number"
                  step="0.5"
                  min="70"
                  max="150"
                  value={calibration.cardHeightMm}
                  onChange={(e) => updateCalField('cardHeightMm', Number(e.target.value))}
                  style={ctrlInputStyle}
                />
              </label>
            </div>
          </div>

          {/* 3A. Mode 1 Specific Controls: Calibration for Pre-printed Stock */}
          {mode === 'preprint_overlay' && (
            <div style={ctrlCardStyle}>
              <div
                style={{
                  padding: '0.45rem 0.58rem',
                  borderRadius: '8px',
                  background: 'rgba(16, 185, 129, 0.14)',
                  border: '1px solid rgba(16, 185, 129, 0.35)',
                  color: '#a7f3d0',
                  fontSize: '0.71rem',
                  lineHeight: 1.45,
                }}
              >
                លើអេក្រង់បង្ហាញផ្ទៃកាតដើមដើម្បីតម្រង់ទីតាំង។ ពេលចុច <b>ព្រីនកាត</b> ប្រព័ន្ធនឹងព្រីន
                <b> តែអក្សរ និងរូបថតសិស្ស</b> (១ ទំព័រ ១ សន្លឹក 75×103mm) លើកាតដែលមានផ្ទៃស្រាប់!
              </div>

              {/* Quick Printer Shift X / Y */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '0.76rem', fontWeight: 800, color: '#e2e8f0' }}>
                  សម្រួលទីតាំងព្រីនលើកាត (mm)
                </span>
                <button
                  type="button"
                  onClick={() => setCalibration(DEFAULT_CARD_CALIBRATION)}
                  style={{
                    border: '1px solid #475569',
                    background: '#1e293b',
                    color: '#cbd5e1',
                    borderRadius: '6px',
                    padding: '0.2rem 0.45rem',
                    fontSize: '0.68rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.22rem',
                  }}
                >
                  <AppIcon name="refresh-cw" size={11} />
                  <span>Reset</span>
                </button>
              </div>

              <label style={{ fontSize: '0.72rem', color: '#cbd5e1' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>រំកិល ឆ្វេង/ស្តាំ (Offset X)</span>
                  <b style={{ color: '#38bdf8' }}>{calibration.offsetXMm.toFixed(1)} mm</b>
                </div>
                <input
                  type="range"
                  min="-8"
                  max="8"
                  step="0.2"
                  value={calibration.offsetXMm}
                  onChange={(e) => updateCalField('offsetXMm', Number(e.target.value))}
                  style={{ width: '100%', accentColor: '#38bdf8' }}
                />
              </label>

              <label style={{ fontSize: '0.72rem', color: '#cbd5e1' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>រំកិល លើ/ក្រោម (Offset Y)</span>
                  <b style={{ color: '#38bdf8' }}>{calibration.offsetYMm.toFixed(1)} mm</b>
                </div>
                <input
                  type="range"
                  min="-8"
                  max="8"
                  step="0.2"
                  value={calibration.offsetYMm}
                  onChange={(e) => updateCalField('offsetYMm', Number(e.target.value))}
                  style={{ width: '100%', accentColor: '#38bdf8' }}
                />
              </label>

              <label style={{ fontSize: '0.72rem', color: '#cbd5e1' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>ទំហំអក្សររួម (Font Scale)</span>
                  <b style={{ color: '#38bdf8' }}>{Math.round(calibration.fontScale * 100)}%</b>
                </div>
                <input
                  type="range"
                  min="0.82"
                  max="1.18"
                  step="0.02"
                  value={calibration.fontScale}
                  onChange={(e) => updateCalField('fontScale', Number(e.target.value))}
                  style={{ width: '100%', accentColor: '#38bdf8' }}
                />
              </label>

              <label style={{ fontSize: '0.72rem', color: '#cbd5e1' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>ភាពច្បាស់ផ្ទៃកាតគំរូលើអេក្រង់</span>
                  <span>{Math.round(guideOpacity * 100)}%</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.05"
                  value={guideOpacity}
                  onChange={(e) => setGuideOpacity(Number(e.target.value))}
                  style={{ width: '100%', accentColor: '#94a3b8' }}
                />
              </label>

              <label
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.45rem',
                  fontSize: '0.72rem',
                  color: '#fbbf24',
                  cursor: 'pointer',
                  userSelect: 'none',
                }}
              >
                <input
                  type="checkbox"
                  checked={printPreprintBackground}
                  onChange={(e) => setPrintPreprintBackground(e.target.checked)}
                  style={{ accentColor: '#f59e0b' }}
                />
                <span>ព្រីនផ្ទៃកាតគំរូដែរ (សម្រាប់សាកល្បងលើក្រដាសស)</span>
              </label>

              {/* Fine-tune individual coordinates collapsible */}
              <button
                type="button"
                onClick={() => setShowAdvancedCalibration((v) => !v)}
                style={{
                  border: '1px solid rgba(148, 163, 184, 0.28)',
                  background: '#0f172a',
                  color: '#cbd5e1',
                  borderRadius: '7px',
                  padding: '0.35rem 0.55rem',
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}
              >
                <span>តម្រង់ប្រអប់រូបថត &amp; ជួរអក្សរលម្អិត</span>
                <AppIcon name="chevron-down" size={14} />
              </button>

              {showAdvancedCalibration && (
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '1fr 1fr',
                    gap: '0.4rem',
                    paddingTop: '0.2rem',
                  }}
                >
                  {(
                    [
                      ['photoLeftMm', 'រូបថត X (mm)'],
                      ['photoTopMm', 'រូបថត Y (mm)'],
                      ['photoWidthMm', 'ទទឹងរូប (mm)'],
                      ['photoHeightMm', 'កម្ពស់រូប (mm)'],
                      ['idTopMm', 'ទីតាំង ID (mm)'],
                      ['nameTopMm', 'ឈ្មោះខ្មែរ Y'],
                      ['engNameTopMm', 'ឈ្មោះឡាតាំង Y'],
                      ['infoTopMm', 'ព័ត៌មាន Y (mm)'],
                      ['infoLeftMm', 'ព័ត៌មាន X (mm)'],
                      ['infoRowGapMm', 'ចន្លោះជួរ (mm)'],
                    ] as Array<[keyof StudentCardCalibrationConfig, string]>
                  ).map(([fieldKey, label]) => (
                    <label
                      key={fieldKey}
                      style={{
                        fontSize: '0.68rem',
                        color: '#94a3b8',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '0.15rem',
                      }}
                    >
                      <span>{label}</span>
                      <input
                        type="number"
                        step="0.2"
                        value={calibration[fieldKey]}
                        onChange={(e) => updateCalField(fieldKey, Number(e.target.value))}
                        style={{ ...ctrlInputStyle, padding: '0.28rem 0.42rem', fontSize: '0.72rem' }}
                      />
                    </label>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* 3B. Mode 2 Specific Controls: 5 Modern Full-Graphic Double-Sided Designs */}
          {mode === 'modern_duplex' && (
            <>
              <div style={ctrlCardStyle}>
                <div style={{ fontSize: '0.78rem', fontWeight: 800, color: '#e2e8f0' }}>
                  ជ្រើសរើសគំរូកាតទំនើប (៥ ម៉ូដ មុខ-ក្រោយ)
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.42rem' }}>
                  {MODERN_CARD_DESIGNS.map((design) => {
                    const active = designId === design.id;
                    return (
                      <button
                        key={design.id}
                        type="button"
                        onClick={() => setDesignId(design.id)}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '0.58rem',
                          padding: '0.45rem 0.55rem',
                          borderRadius: '9px',
                          border: `1.5px solid ${
                            active ? '#34d399' : 'rgba(148, 163, 184, 0.22)'
                          }`,
                          background: active
                            ? 'rgba(16, 185, 129, 0.14)'
                            : 'rgba(15, 23, 42, 0.65)',
                          color: '#f8fafc',
                          cursor: 'pointer',
                          textAlign: 'left',
                        }}
                      >
                        <div
                          style={{
                            width: '28px',
                            height: '28px',
                            borderRadius: '7px',
                            background: design.swatchGradient,
                            flexShrink: 0,
                            border: '1px solid rgba(255,255,255,0.28)',
                          }}
                        />
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div style={{ fontSize: '0.76rem', fontWeight: 800, lineHeight: 1.2 }}>
                            {design.nameKh}
                          </div>
                          <div style={{ fontSize: '0.66rem', color: '#94a3b8', marginTop: '0.1rem' }}>
                            {design.taglineKh}
                          </div>
                        </div>
                        {active && <AppIcon name="check" size={15} />}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div style={ctrlCardStyle}>
                <div style={{ fontSize: '0.78rem', fontWeight: 800, color: '#e2e8f0' }}>
                  របៀបរៀបព្រីន និងកាត់ផ្គុំមុខ-ក្រោយ
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                  {(
                    [
                      {
                        id: 'a4_foldable_pair',
                        title: 'A4 បត់ផ្គុំមុខ-ក្រោយជាប់គ្នា (ណែនាំ)',
                        desc: '២ នាក់/សន្លឹក A4 • កាត់ជុំវិញ រួចបត់តាមបន្ទាត់កណ្តាល',
                      },
                      {
                        id: 'a4_cut_separated',
                        title: 'A4 កាត់មុខ & ក្រោយដាច់ពីគ្នា',
                        desc: '២ នាក់/សន្លឹក A4 • គម្លាត 7mm មានសញ្ញាកាត់ ៤ ជ្រុង',
                      },
                      {
                        id: 'single_card_pages',
                        title: 'ព្រីន ១ ទំព័រ ១ មុខ (75×103mm)',
                        desc: 'ទំព័រមុខ បន្ទាប់មកទំព័រក្រោយ សម្រាប់ម៉ាស៊ីនព្រីនកាត',
                      },
                    ] as Array<{ id: DuplexSheetLayout; title: string; desc: string }>
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setDuplexLayout(opt.id)}
                      style={{
                        padding: '0.42rem 0.55rem',
                        borderRadius: '8px',
                        border: `1px solid ${
                          duplexLayout === opt.id ? '#38bdf8' : 'rgba(148, 163, 184, 0.22)'
                        }`,
                        background:
                          duplexLayout === opt.id
                            ? 'rgba(56, 189, 248, 0.16)'
                            : 'rgba(15, 23, 42, 0.55)',
                        color: '#f8fafc',
                        textAlign: 'left',
                        cursor: 'pointer',
                      }}
                    >
                      <div style={{ fontSize: '0.74rem', fontWeight: 800 }}>{opt.title}</div>
                      <div style={{ fontSize: '0.65rem', color: '#94a3b8', marginTop: '0.1rem' }}>
                        {opt.desc}
                      </div>
                    </button>
                  ))}
                </div>

                {duplexLayout !== 'single_card_pages' && (
                  <label
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.45rem',
                      fontSize: '0.73rem',
                      color: '#e2e8f0',
                      cursor: 'pointer',
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={showCutGuides}
                      onChange={(e) => setShowCutGuides(e.target.checked)}
                      style={{ accentColor: '#38bdf8' }}
                    />
                    <span>បង្ហាញសញ្ញាកាត់ ៤ ជ្រុង &amp; បន្ទាត់បត់</span>
                  </label>
                )}

                <label
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.45rem',
                    fontSize: '0.73rem',
                    color: '#e2e8f0',
                    cursor: 'pointer',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={showClassOnModern}
                    onChange={(e) => setShowClassOnModern(e.target.checked)}
                    style={{ accentColor: '#38bdf8' }}
                  />
                  <span>បង្ហាញថ្នាក់រៀន/កម្រិតលើកាត (មុខ)</span>
                </label>

                <label
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.45rem',
                    fontSize: '0.73rem',
                    color: '#e2e8f0',
                    cursor: 'pointer',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={backContent.showPartnerLogos}
                    onChange={(e) =>
                      setBackContent((prev) => ({
                        ...prev,
                        showPartnerLogos: e.target.checked,
                      }))
                    }
                    style={{ accentColor: '#38bdf8' }}
                  />
                  <span>បង្ហាញ Logo ដៃគូសិក្សា (ខាងក្រោយ)</span>
                </label>

                <button
                  type="button"
                  onClick={() => setShowCardContentEditor((v) => !v)}
                  style={{
                    border: '1px solid rgba(148, 163, 184, 0.28)',
                    background: '#0f172a',
                    color: '#cbd5e1',
                    borderRadius: '7px',
                    padding: '0.35rem 0.55rem',
                    fontSize: '0.72rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                  }}
                >
                  <span>កែព័ត៌មានខាងមុខ &amp; ខាងក្រោយកាត</span>
                  <AppIcon name="edit" size={13} />
                </button>

                {showCardContentEditor && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                    <label style={{ fontSize: '0.68rem', color: '#94a3b8' }}>
                      <span>អាសយដ្ឋាន (មុខ)</span>
                      <input
                        type="text"
                        value={backContent.frontAddress}
                        onChange={(e) =>
                          setBackContent((p) => ({ ...p, frontAddress: e.target.value }))
                        }
                        style={ctrlInputStyle}
                      />
                    </label>
                    <label style={{ fontSize: '0.68rem', color: '#94a3b8' }}>
                      <span>លេខទូរស័ព្ទ (មុខ)</span>
                      <input
                        type="text"
                        value={backContent.frontPhones}
                        onChange={(e) =>
                          setBackContent((p) => ({ ...p, frontPhones: e.target.value }))
                        }
                        style={ctrlInputStyle}
                      />
                    </label>
                    <label style={{ fontSize: '0.68rem', color: '#94a3b8' }}>
                      <span>កម្មវិធីសិក្សា (ខាងក្រោយ • ១ បន្ទាត់/ជួរ)</span>
                      <textarea
                        rows={5}
                        value={backContent.curriculumLines.join('\n')}
                        onChange={(e) =>
                          setBackContent((p) => ({
                            ...p,
                            curriculumLines: e.target.value.split('\n'),
                          }))
                        }
                        style={{ ...ctrlInputStyle, resize: 'vertical', lineHeight: 1.35 }}
                      />
                    </label>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.35rem' }}>
                      <label style={{ fontSize: '0.68rem', color: '#94a3b8' }}>
                        <span>Email</span>
                        <input
                          type="text"
                          value={backContent.email}
                          onChange={(e) => setBackContent((p) => ({ ...p, email: e.target.value }))}
                          style={ctrlInputStyle}
                        />
                      </label>
                      <label style={{ fontSize: '0.68rem', color: '#94a3b8' }}>
                        <span>Website</span>
                        <input
                          type="text"
                          value={backContent.website}
                          onChange={(e) =>
                            setBackContent((p) => ({ ...p, website: e.target.value }))
                          }
                          style={ctrlInputStyle}
                        />
                      </label>
                      <label style={{ fontSize: '0.68rem', color: '#94a3b8' }}>
                        <span>Telegram</span>
                        <input
                          type="text"
                          value={backContent.telegram}
                          onChange={(e) =>
                            setBackContent((p) => ({ ...p, telegram: e.target.value }))
                          }
                          style={ctrlInputStyle}
                        />
                      </label>
                      <label style={{ fontSize: '0.68rem', color: '#94a3b8' }}>
                        <span>Facebook</span>
                        <input
                          type="text"
                          value={backContent.facebook}
                          onChange={(e) =>
                            setBackContent((p) => ({ ...p, facebook: e.target.value }))
                          }
                          style={ctrlInputStyle}
                        />
                      </label>
                    </div>
                    <label style={{ fontSize: '0.68rem', color: '#94a3b8' }}>
                      <span>QR Link ឬ រូបភាព URL (ទុកដដែលប្រើ QR សាលា)</span>
                      <input
                        type="text"
                        value={backContent.qrImageUrl}
                        onChange={(e) =>
                          setBackContent((p) => ({ ...p, qrImageUrl: e.target.value }))
                        }
                        style={ctrlInputStyle}
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => setBackContent(DEFAULT_CARD_BACK_CONTENT)}
                      style={{
                        border: '1px solid #475569',
                        background: '#1e293b',
                        color: '#cbd5e1',
                        borderRadius: '6px',
                        padding: '0.28rem',
                        fontSize: '0.7rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      ស្ដារព័ត៌មានដើមសាលា
                    </button>
                  </div>
                )}
              </div>
            </>
          )}

          {/* 4. Student Selector List */}
          <div style={ctrlCardStyle}>
            <div
              onClick={() => setShowStudentPicker((v) => !v)}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                cursor: 'pointer',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.78rem', fontWeight: 800 }}>
                <AppIcon name="users" size={14} />
                <span>ជ្រើសរើសសិស្ស ({selectedStudents.length}/{allStudents.length})</span>
              </div>
              <AppIcon name="chevron-down" size={14} />
            </div>

            {showStudentPicker && (
              <>
                <div style={{ position: 'relative' }}>
                  <input
                    type="text"
                    value={pickerSearch}
                    onChange={(e) => setPickerSearch(e.target.value)}
                    placeholder="ស្វែងរកឈ្មោះ ឬ ID..."
                    style={{ ...ctrlInputStyle, paddingRight: '1.8rem' }}
                  />
                  <SearchClearButton
                    visible={Boolean(pickerSearch)}
                    onClear={() => setPickerSearch('')}
                  />
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: '0.35rem' }}>
                  <select
                    value={pickerClassFilter}
                    onChange={(e) => setPickerClassFilter(e.target.value)}
                    style={ctrlInputStyle}
                  >
                    <option value="">គ្រប់ថ្នាក់ទាំងអស់</option>
                    {classOptions.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>

                  <select
                    value={pickerStatusFilter}
                    onChange={(e) =>
                      setPickerStatusFilter(e.target.value as 'កំពុងសិក្សា' | 'ទាំងអស់')
                    }
                    style={{ ...ctrlInputStyle, width: 'auto' }}
                  >
                    <option value="កំពុងសិក្សា">កំពុងសិក្សា</option>
                    <option value="ទាំងអស់">ទាំងអស់</option>
                  </select>
                </div>

                <div style={{ display: 'flex', gap: '0.35rem' }}>
                  <button
                    type="button"
                    onClick={selectAllFiltered}
                    style={{
                      flex: 1,
                      padding: '0.28rem 0.45rem',
                      borderRadius: '6px',
                      border: '1px solid rgba(56, 189, 248, 0.45)',
                      background: 'rgba(56, 189, 248, 0.14)',
                      color: '#bae6fd',
                      fontSize: '0.7rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    ជ្រើសទាំងអស់ ({pickerStudents.length})
                  </button>
                  <button
                    type="button"
                    onClick={clearSelection}
                    style={{
                      padding: '0.28rem 0.55rem',
                      borderRadius: '6px',
                      border: '1px solid #475569',
                      background: '#1e293b',
                      color: '#cbd5e1',
                      fontSize: '0.7rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    លុបជ្រើស
                  </button>
                </div>

                <div
                  style={{
                    maxHeight: '240px',
                    overflowY: 'auto',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.28rem',
                    paddingRight: '0.15rem',
                  }}
                >
                  {pickerStudents.slice(0, 120).map((st: any) => {
                    const checked = selectedIds.includes(st.id);
                    const posY = perStudentPhotoPosY[st.id] ?? calibration.defaultPhotoPosY;
                    return (
                      <div
                        key={st.id}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '0.4rem',
                          padding: '0.32rem 0.45rem',
                          borderRadius: '7px',
                          background: checked ? 'rgba(56, 189, 248, 0.15)' : 'rgba(15, 23, 42, 0.5)',
                          border: `1px solid ${
                            checked ? 'rgba(56, 189, 248, 0.45)' : 'rgba(148, 163, 184, 0.14)'
                          }`,
                        }}
                      >
                        <label
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '0.42rem',
                            minWidth: 0,
                            flex: 1,
                            cursor: 'pointer',
                          }}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleStudent(st.id)}
                            style={{ accentColor: '#38bdf8', flexShrink: 0 }}
                          />
                          <div style={{ minWidth: 0, flex: 1 }}>
                            <div
                              style={{
                                fontSize: '0.73rem',
                                fontWeight: 700,
                                color: '#f8fafc',
                                whiteSpace: 'nowrap',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                              }}
                            >
                              {st.fullName || st.englishName || st.studentId}
                            </div>
                            <div style={{ fontSize: '0.64rem', color: '#94a3b8' }}>
                              {st.studentId || '—'} {st.className ? `• ${st.className}` : ''}
                            </div>
                          </div>
                        </label>

                        {checked && (
                          <button
                            type="button"
                            title="សម្រួលទីតាំងមុខក្នុងរូបថត (លើ / កណ្តាល / ក្រោម)"
                            onClick={() => {
                              const nextPos = posY <= 15 ? 35 : posY <= 40 ? 55 : 10;
                              setPerStudentPhotoPosY((prev) => ({ ...prev, [st.id]: nextPos }));
                            }}
                            style={{
                              border: '1px solid rgba(148, 163, 184, 0.3)',
                              background: '#0f172a',
                              color: '#cbd5e1',
                              borderRadius: '5px',
                              padding: '0.15rem 0.35rem',
                              fontSize: '0.62rem',
                              fontWeight: 700,
                              cursor: 'pointer',
                              flexShrink: 0,
                            }}
                          >
                            {posY <= 15 ? 'លើ' : posY <= 40 ? 'កណ្ដាល' : 'ក្រោម'}
                          </button>
                        )}
                      </div>
                    );
                  })}
                  {pickerStudents.length > 120 && (
                    <div style={{ fontSize: '0.66rem', color: '#94a3b8', textAlign: 'center', padding: '0.25rem' }}>
                      សូមវាយស្វែងរកដើម្បីមើលសិស្សបន្ថែម ({pickerStudents.length - 120} ទៀត)
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </aside>

        {/* Right Live Preview Stage */}
        <div
          ref={previewWrapRef}
          className="print-preview-stage"
          style={{ padding: '1.1rem', gap: '0.9rem' }}
        >
          {singlePageMode && sheets.length > 1 && (
            <PrintSinglePageNavBar
              activeIdx={activePageIdx}
              pages={pageNavOptions}
              onChangeIdx={setActivePageIdx}
              unitLabel="ទំព័រ"
            />
          )}

          {sheets.length === 0 ? (
            <div
              className="no-print"
              style={{
                marginTop: '3rem',
                padding: '2rem',
                borderRadius: '14px',
                background: 'rgba(15, 23, 42, 0.72)',
                border: '1px dashed rgba(148, 163, 184, 0.35)',
                color: '#cbd5e1',
                textAlign: 'center',
                maxWidth: '420px',
              }}
            >
              <div style={{ fontSize: '1rem', fontWeight: 800, marginBottom: '0.4rem' }}>
                មិនទាន់មានសិស្សត្រូវបានជ្រើសរើសទេ
              </div>
              <div style={{ fontSize: '0.82rem', color: '#94a3b8' }}>
                សូមធីកជ្រើសរើសសិស្សនៅផ្នែកខាងឆ្វេង ដើម្បីមើលទម្រង់ព្រីនកាតសិស្ស។
              </div>
            </div>
          ) : (
            <div
              ref={stageRef}
              className="receipt-a4-sheets-container"
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '1.25rem',
                width: '100%',
              }}
            >
              {sheets.map((sheet, idx) => {
                const isHiddenOnScreen = singlePageMode && idx !== activePageIdx;
                const scaledW = Math.round(sheetWidthPx * zoom);
                const scaledH = Math.round(sheetHeightPx * zoom);

                return (
                  <div
                    key={sheet.key}
                    className={isHiddenOnScreen ? 'report-card-hidden-screen' : undefined}
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                    }}
                  >
                    <div
                      className="no-print"
                      style={{
                        fontSize: '0.73rem',
                        fontWeight: 700,
                        color: '#94a3b8',
                        marginBottom: '0.35rem',
                      }}
                    >
                      ទំព័រទី {idx + 1} / {sheets.length} — {sheet.label}
                    </div>

                    <div
                      className="receipt-a4-page-wrapper"
                      style={{
                        width: `${scaledW}px`,
                        height: `${scaledH}px`,
                        position: 'relative',
                        overflow: 'visible',
                      }}
                    >
                      <div
                        className="receipt-a4-preview-scale"
                        style={{
                          transform: `scale(${zoom})`,
                          transformOrigin: 'top left',
                          width: `${sheetWidthPx}px`,
                          height: `${sheetHeightPx}px`,
                        }}
                      >
                        <div
                          className="receipt-a4-sheet"
                          style={{
                            width: `${sheetWidthMm}mm`,
                            height: `${sheetHeightMm}mm`,
                            background: '#ffffff',
                            boxShadow: '0 16px 40px rgba(0, 0, 0, 0.42)',
                            borderRadius: isSingleCardSheet ? '3mm' : '2px',
                            overflow: 'hidden',
                            boxSizing: 'border-box',
                          }}
                        >
                          {sheet.kind === 'preprint_single' && (
                            <PreprintOverlayCardFace
                              student={sheet.student}
                              calibration={calibration}
                              expiryDate={expiryDate}
                              photoPosY={perStudentPhotoPosY[sheet.student.id]}
                              guideOpacity={guideOpacity}
                              printPreprintBackground={printPreprintBackground}
                            />
                          )}

                          {sheet.kind === 'single_front' && (
                            <ModernIdCardFront
                              student={sheet.student}
                              designId={designId}
                              widthMm={calibration.cardWidthMm}
                              heightMm={calibration.cardHeightMm}
                              expiryDate={expiryDate}
                              content={backContent}
                              logoSrc={effectiveLogoSrc}
                              photoPosY={
                                perStudentPhotoPosY[sheet.student.id] ??
                                calibration.defaultPhotoPosY
                              }
                              showClassBadge={showClassOnModern}
                            />
                          )}

                          {sheet.kind === 'single_back' && (
                            <ModernIdCardBack
                              designId={designId}
                              widthMm={calibration.cardWidthMm}
                              heightMm={calibration.cardHeightMm}
                              content={backContent}
                              logoSrc={effectiveLogoSrc}
                            />
                          )}

                          {sheet.kind === 'a4_duplex_pairs' && (
                            <div
                              style={{
                                width: '100%',
                                height: '100%',
                                padding: '12mm 8mm',
                                boxSizing: 'border-box',
                                display: 'flex',
                                flexDirection: 'column',
                                alignItems: 'center',
                                justifyContent:
                                  sheet.students.length === 1 ? 'center' : 'space-evenly',
                                gap: '10mm',
                                background: '#ffffff',
                              }}
                            >
                              {sheet.students.map((st) => (
                                <CutAssemblyPairCard
                                  key={st.id}
                                  student={st}
                                  designId={designId}
                                  cardWidthMm={calibration.cardWidthMm}
                                  cardHeightMm={calibration.cardHeightMm}
                                  layout={duplexLayout}
                                  showCutGuides={showCutGuides}
                                  showClassBadge={showClassOnModern}
                                  expiryDate={expiryDate}
                                  content={backContent}
                                  logoSrc={effectiveLogoSrc}
                                  photoPosY={
                                    perStudentPhotoPosY[st.id] ?? calibration.defaultPhotoPosY
                                  }
                                />
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}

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
  CARD_BOX_META,
  CARD_ENGLISH_FONT_CHOICES,
  CARD_KHMER_FONT_CHOICES,
  CardBoxKey,
  CardBoxTransform,
  CardBoxesLayoutMap,
  DEFAULT_CARD_BACK_CONTENT,
  DEFAULT_CARD_BOXES_LAYOUT,
  DEFAULT_CARD_CALIBRATION,
  DEFAULT_CARD_TYPOGRAPHY,
  DuplexSheetLayout,
  MODERN_CARD_DESIGNS,
  ModernCardDesignId,
  PreprintPaperMode,
  StudentCardBackContent,
  StudentCardCalibrationConfig,
  StudentCardData,
  StudentCardPreset,
  StudentCardPrintMode,
  StudentCardTypographyConfig,
  buildPrintSheets,
  clampNumber,
  deleteStudentCardPreset,
  formatCustomFontCss,
  getA4DuplexPairsPerSheet,
  getCardDisplayName,
  getDefaultExpiryDateString,
  sanitizeCalibrationConfig,
  sanitizeCardBoxTransform,
  sanitizeCardBoxesLayout,
  sanitizeStudentCardPresetList,
  sanitizeTypographyConfig,
  upsertStudentCardPreset,
} from './studentCardTypes';
import {
  InteractiveCardBoxCallbacks,
  ModernIdCardBack,
  ModernIdCardFront,
  PreprintOverlayCardFace,
} from './StudentIdCardFace';

const STORAGE_KEY = 'bsis_student_id_card_studio_v5';
const LEGACY_STORAGE_KEY_V4 = 'bsis_student_id_card_studio_v4';
const LEGACY_STORAGE_KEY_V3 = 'bsis_student_id_card_studio_v3';
const PRESETS_STORAGE_KEY = 'bsis_student_id_card_presets_v1';
const PRESETS_FIRESTORE_DOC_ID = 'studentCardPresets';
const MM_TO_PX = 96 / 25.4;

const ALL_CARD_FONT_CHOICES = Array.from(
  new Map(
    [...CARD_KHMER_FONT_CHOICES, ...CARD_ENGLISH_FONT_CHOICES].map((c) => [c.value, c])
  ).values()
);

export interface StudentIdCardPrintModalProps {
  isOpen: boolean;
  onClose: () => void;
  allStudents: any[];
  classesData?: any[];
  initialSelectedIds?: string[];
}

interface PersistedCardStudioPrefs {
  mode: StudentCardPrintMode;
  preprintPaperMode: PreprintPaperMode;
  designId: ModernCardDesignId;
  duplexLayout: DuplexSheetLayout;
  expiryDate: string;
  calibration: StudentCardCalibrationConfig;
  typography: StudentCardTypographyConfig;
  boxesLayout: CardBoxesLayoutMap;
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
  const tick = 2.0;
  const pad = 3.0;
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
            y1={pad - 2.2}
            x2={pad + widthMm / 2}
            y2={pad + heightMm + 2.2}
            stroke="#475569"
            strokeWidth="0.3"
            strokeDasharray="1.4 1.2"
          />
          <circle cx={pad + widthMm / 2} cy={pad - 1.1} r="0.45" fill="#475569" />
          <circle cx={pad + widthMm / 2} cy={pad + heightMm + 1.1} r="0.45" fill="#475569" />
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
  typography,
  logoSrc,
  photoPosY,
  boxesLayout,
  interactive,
  selectedBoxKey,
  previewZoom,
  onSelectBox,
  onUpdateBox,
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
  typography: StudentCardTypographyConfig;
  logoSrc: string;
  photoPosY: number;
} & InteractiveCardBoxCallbacks) {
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
          fontSize: '6pt',
          lineHeight: 1.15,
          fontWeight: 700,
          color: '#64748b',
          marginBottom: '2.2mm',
          fontFamily: typography.infoFont,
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
                typography={typography}
                logoSrc={logoSrc}
                photoPosY={photoPosY}
                showClassBadge={showClassBadge}
                boxesLayout={boxesLayout}
                interactive={interactive}
                selectedBoxKey={selectedBoxKey}
                previewZoom={previewZoom}
                onSelectBox={onSelectBox}
                onUpdateBox={onUpdateBox}
              />
            </div>
            <div style={{ outline: showCutGuides ? '0.2mm solid rgba(148,163,184,0.45)' : 'none' }}>
              <ModernIdCardBack
                designId={designId}
                widthMm={cardWidthMm}
                heightMm={cardHeightMm}
                content={content}
                typography={typography}
                logoSrc={logoSrc}
                boxesLayout={boxesLayout}
                interactive={interactive}
                selectedBoxKey={selectedBoxKey}
                previewZoom={previewZoom}
                onSelectBox={onSelectBox}
                onUpdateBox={onUpdateBox}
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
                  typography={typography}
                  logoSrc={logoSrc}
                  photoPosY={photoPosY}
                  showClassBadge={showClassBadge}
                  boxesLayout={boxesLayout}
                  interactive={interactive}
                  selectedBoxKey={selectedBoxKey}
                  previewZoom={previewZoom}
                  onSelectBox={onSelectBox}
                  onUpdateBox={onUpdateBox}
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
                  typography={typography}
                  logoSrc={logoSrc}
                  boxesLayout={boxesLayout}
                  interactive={interactive}
                  selectedBoxKey={selectedBoxKey}
                  previewZoom={previewZoom}
                  onSelectBox={onSelectBox}
                  onUpdateBox={onUpdateBox}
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
  const [preprintPaperMode, setPreprintPaperMode] = useState<PreprintPaperMode>('a4_top_center');
  const [designId, setDesignId] = useState<ModernCardDesignId>('royal-wave');
  const [duplexLayout, setDuplexLayout] = useState<DuplexSheetLayout>('a4_foldable_pair');
  const [expiryDate, setExpiryDate] = useState<string>(() => getDefaultExpiryDateString());
  const [calibration, setCalibration] = useState<StudentCardCalibrationConfig>(
    DEFAULT_CARD_CALIBRATION
  );
  const [typography, setTypography] = useState<StudentCardTypographyConfig>(
    DEFAULT_CARD_TYPOGRAPHY
  );
  const [boxesLayout, setBoxesLayout] = useState<CardBoxesLayoutMap>(
    DEFAULT_CARD_BOXES_LAYOUT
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

  // Interactive Text Box editing & Presets
  const [editLayoutMode, setEditLayoutMode] = useState<boolean>(true);
  const [selectedBoxKey, setSelectedBoxKey] = useState<CardBoxKey | null>(null);
  const [presets, setPresets] = useState<StudentCardPreset[]>([]);
  const [activePresetId, setActivePresetId] = useState<string>('');
  const [presetNameInput, setPresetNameInput] = useState<string>('');
  const [presetStatusMsg, setPresetStatusMsg] = useState<string>('');
  const [isSavingPreset, setIsSavingPreset] = useState<boolean>(false);

  // Student picker states
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [pickerSearch, setPickerSearch] = useState('');
  const [pickerClassFilter, setPickerClassFilter] = useState('');
  const [pickerStatusFilter, setPickerStatusFilter] = useState<'កំពុងសិក្សា' | 'ទាំងអស់'>(
    'កំពុងសិក្សា'
  );

  // Accordion UI states
  const [showTypographyPanel, setShowTypographyPanel] = useState(true);
  const [customKhFontDraft, setCustomKhFontDraft] = useState('');
  const [showCustomKhInput, setShowCustomKhInput] = useState(false);
  const [showAdvancedCalibration, setShowAdvancedCalibration] = useState(false);
  const [showCardContentEditor, setShowCardContentEditor] = useState(false);
  const [showStudentPicker, setShowStudentPicker] = useState(true);

  // Preview viewport controls
  const [zoom, setZoom] = useState<number>(1);
  const [autoFitZoom, setAutoFitZoom] = useState<boolean>(true);
  const [singlePageMode, setSinglePageMode] = useState<boolean>(false);
  const [activePageIdx, setActivePageIdx] = useState<number>(0);

  // Load persisted studio settings once (migrating cleanly from v4/v3 to v5 with 20x25mm photo box)
  useEffect(() => {
    if (typeof window === 'undefined' || hydratedRef.current) return;
    hydratedRef.current = true;
    try {
      const applyNonDimensionPrefs = (parsed: Partial<PersistedCardStudioPrefs>) => {
        if (parsed.mode === 'preprint_overlay' || parsed.mode === 'modern_duplex') {
          setMode(parsed.mode);
        }
        if (
          parsed.preprintPaperMode === 'a4_top_center' ||
          parsed.preprintPaperMode === 'exact_card_size'
        ) {
          setPreprintPaperMode(parsed.preprintPaperMode);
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
      };

      const rawV5 = localStorage.getItem(STORAGE_KEY);
      if (rawV5) {
        const parsed = JSON.parse(rawV5) as Partial<PersistedCardStudioPrefs>;
        applyNonDimensionPrefs(parsed);
        if (parsed.calibration) {
          setCalibration(sanitizeCalibrationConfig(parsed.calibration));
        }
        if (parsed.typography) {
          setTypography(sanitizeTypographyConfig(parsed.typography));
        }
        if (parsed.boxesLayout) {
          setBoxesLayout(sanitizeCardBoxesLayout(parsed.boxesLayout));
        }
      } else {
        const rawV4 = localStorage.getItem(LEGACY_STORAGE_KEY_V4);
        if (rawV4) {
          const parsedV4 = JSON.parse(rawV4) as Partial<PersistedCardStudioPrefs>;
          applyNonDimensionPrefs(parsedV4);
          if (parsedV4.calibration) {
            setCalibration(
              sanitizeCalibrationConfig({
                ...parsedV4.calibration,
                idTopMm: DEFAULT_CARD_CALIBRATION.idTopMm,
                photoLeftMm: DEFAULT_CARD_CALIBRATION.photoLeftMm,
                photoTopMm: DEFAULT_CARD_CALIBRATION.photoTopMm,
                photoWidthMm: DEFAULT_CARD_CALIBRATION.photoWidthMm,
                photoHeightMm: DEFAULT_CARD_CALIBRATION.photoHeightMm,
                nameTopMm: DEFAULT_CARD_CALIBRATION.nameTopMm,
              })
            );
          }
          if (parsedV4.typography) {
            setTypography(sanitizeTypographyConfig(parsedV4.typography));
          }
          if (parsedV4.boxesLayout) {
            const migratedBoxes = sanitizeCardBoxesLayout(parsedV4.boxesLayout);
            migratedBoxes.photo = {
              dxMm: migratedBoxes.photo.dxMm,
              dyMm: migratedBoxes.photo.dyMm,
            };
            setBoxesLayout(migratedBoxes);
          }
        } else {
          const rawV3 = localStorage.getItem(LEGACY_STORAGE_KEY_V3);
          if (rawV3) {
            const parsedV3 = JSON.parse(rawV3) as Partial<PersistedCardStudioPrefs>;
            applyNonDimensionPrefs(parsedV3);
          }
        }
      }

      const rawPresets = localStorage.getItem(PRESETS_STORAGE_KEY);
      if (rawPresets) {
        setPresets(sanitizeStudentCardPresetList(JSON.parse(rawPresets)));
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
        preprintPaperMode,
        designId,
        duplexLayout,
        expiryDate,
        calibration,
        typography,
        boxesLayout,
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
    preprintPaperMode,
    designId,
    duplexLayout,
    expiryDate,
    calibration,
    typography,
    boxesLayout,
    backContent,
    showCutGuides,
    showClassOnModern,
    perStudentPhotoPosY,
  ]);

  // Load school logo & saved cloud card presets when modal opens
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

    settingsService
      .getById(PRESETS_FIRESTORE_DOC_ID)
      .then((docData: any) => {
        if (cancelled || !docData) return;
        const cloudPresets = sanitizeStudentCardPresetList(docData.presets);
        if (cloudPresets.length > 0) {
          setPresets((localList) => {
            const byId = new Map<string, StudentCardPreset>();
            localList.forEach((p) => byId.set(p.id, p));
            cloudPresets.forEach((p) => byId.set(p.id, p));
            const merged = Array.from(byId.values());
            try {
              localStorage.setItem(PRESETS_STORAGE_KEY, JSON.stringify(merged));
            } catch {
              // ignore storage errors
            }
            return merged;
          });
        }
      })
      .catch(() => {
        // Fallback smoothly to localStorage presets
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

  const a4PairsPerSheet = getA4DuplexPairsPerSheet(calibration.cardHeightMm);

  const sheets = useMemo(
    () => buildPrintSheets(selectedStudents, mode, duplexLayout, calibration.cardHeightMm),
    [selectedStudents, mode, duplexLayout, calibration.cardHeightMm]
  );

  const isA4Preprint = mode === 'preprint_overlay' && preprintPaperMode === 'a4_top_center';
  const isSingleCardSheet =
    (mode === 'preprint_overlay' && preprintPaperMode === 'exact_card_size') ||
    (mode === 'modern_duplex' && duplexLayout === 'single_card_pages');
  const sheetWidthMm = isSingleCardSheet ? calibration.cardWidthMm : 210;
  const sheetHeightMm = isSingleCardSheet ? calibration.cardHeightMm : 297;
  const sheetWidthPx = sheetWidthMm * MM_TO_PX;
  const sheetHeightPx = sheetHeightMm * MM_TO_PX;

  useEffect(() => {
    if (activePageIdx >= sheets.length) {
      setActivePageIdx(Math.max(0, sheets.length - 1));
    }
  }, [sheets.length, activePageIdx]);

  // Responsive auto-zoom so 56x87mm cards appear comfortable on screen and A4 fits viewport width
  useEffect(() => {
    if (!isOpen || !autoFitZoom) return;
    const calc = () => {
      const containerW = previewWrapRef.current?.clientWidth || window.innerWidth - 420;
      if (isSingleCardSheet) {
        const ideal = Math.min(1.85, Math.max(1.0, (containerW - 60) / sheetWidthPx));
        setZoom(Math.round(Math.min(1.75, ideal) * 100) / 100);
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

  const updateTypoField = <K extends keyof StudentCardTypographyConfig>(
    key: K,
    value: StudentCardTypographyConfig[K]
  ) => {
    setTypography((prev) => sanitizeTypographyConfig({ ...prev, [key]: value }));
  };

  const handleUpdateBox = (key: CardBoxKey, patch: Partial<CardBoxTransform>) => {
    setBoxesLayout((prev) => ({
      ...prev,
      [key]: sanitizeCardBoxTransform({ ...prev[key], ...patch }),
    }));
  };

  const showPresetBanner = (msg: string) => {
    setPresetStatusMsg(msg);
    window.setTimeout(() => {
      setPresetStatusMsg((curr) => (curr === msg ? '' : curr));
    }, 3200);
  };

  const persistPresets = async (next: StudentCardPreset[]) => {
    setPresets(next);
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(PRESETS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage quota
      }
    }
    try {
      await settingsService.add(
        {
          id: PRESETS_FIRESTORE_DOC_ID,
          presets: next,
          updatedAt: new Date().toISOString(),
        },
        PRESETS_FIRESTORE_DOC_ID,
        { skipAudit: true }
      );
    } catch {
      // Cloud sync optional when offline; localStorage already updated
    }
  };

  const buildCurrentPresetPayload = (id: string, name: string, createdAt?: string): StudentCardPreset => {
    const nowIso = new Date().toISOString();
    return {
      id,
      name,
      createdAt: createdAt || nowIso,
      updatedAt: nowIso,
      mode,
      preprintPaperMode,
      designId,
      duplexLayout,
      expiryDate,
      calibration,
      typography,
      boxesLayout,
      backContent,
      showCutGuides,
      showClassOnModern,
    };
  };

  const handleSaveNewPreset = async () => {
    const cleanName = presetNameInput.trim() || `គំរូកាត #${presets.length + 1}`;
    const newId = `preset_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const nextPreset = buildCurrentPresetPayload(newId, cleanName);
    const nextList = upsertStudentCardPreset(presets, nextPreset);
    setIsSavingPreset(true);
    try {
      await persistPresets(nextList);
      setActivePresetId(newId);
      setPresetNameInput('');
      showPresetBanner(`បានរក្សាទុកគំរូ "${cleanName}" រួចរាល់`);
    } finally {
      setIsSavingPreset(false);
    }
  };

  const handleUpdateActivePreset = async () => {
    const existing = presets.find((p) => p.id === activePresetId);
    if (!existing) return;
    const updated = buildCurrentPresetPayload(existing.id, existing.name, existing.createdAt);
    const nextList = upsertStudentCardPreset(presets, updated);
    setIsSavingPreset(true);
    try {
      await persistPresets(nextList);
      showPresetBanner(`បានអាប់ដេតគំរូ "${existing.name}"`);
    } finally {
      setIsSavingPreset(false);
    }
  };

  const handleApplyPreset = (presetId: string) => {
    setActivePresetId(presetId);
    if (!presetId) return;
    const found = presets.find((p) => p.id === presetId);
    if (!found) return;
    setMode(found.mode);
    setPreprintPaperMode(found.preprintPaperMode);
    setDesignId(found.designId);
    setDuplexLayout(found.duplexLayout);
    setExpiryDate(found.expiryDate);
    setCalibration(sanitizeCalibrationConfig(found.calibration));
    setTypography(sanitizeTypographyConfig(found.typography));
    setBoxesLayout(sanitizeCardBoxesLayout(found.boxesLayout));
    setBackContent({
      ...DEFAULT_CARD_BACK_CONTENT,
      ...found.backContent,
      curriculumLines: Array.isArray(found.backContent?.curriculumLines)
        ? found.backContent.curriculumLines
        : DEFAULT_CARD_BACK_CONTENT.curriculumLines,
    });
    setShowCutGuides(found.showCutGuides);
    setShowClassOnModern(found.showClassOnModern);
    showPresetBanner(`បានផ្ទុកគំរូ "${found.name}"`);
  };

  const handleDeleteActivePreset = async () => {
    const existing = presets.find((p) => p.id === activePresetId);
    if (!existing) return;
    const nextList = deleteStudentCardPreset(presets, existing.id);
    setIsSavingPreset(true);
    try {
      await persistPresets(nextList);
      setActivePresetId('');
      showPresetBanner(`បានលុបគំរូ "${existing.name}"`);
    } finally {
      setIsSavingPreset(false);
    }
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
              ទំហំកាត {calibration.cardWidthMm}×{calibration.cardHeightMm} mm
              {isA4Preprint ? ' • A4 ខាងលើចំកណ្តាល' : ''}
              {' '}• បានជ្រើស {selectedStudents.length} សិស្ស • {sheets.length} ទំព័រព្រីន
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
                setZoom((z) => clampNumber(z - 0.12, 0.3, 2.5, 1));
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
                setZoom((z) => clampNumber(z + 0.12, 0.3, 2.5, 1));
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
            <button
              type="button"
              onClick={() => {
                setAutoFitZoom(false);
                setZoom(1.4);
              }}
              style={{
                border: 'none',
                background: !autoFitZoom && Math.abs(zoom - 1.4) < 0.05 ? '#0369a1' : '#1e293b',
                color: '#f8fafc',
                fontSize: '0.7rem',
                fontWeight: 700,
                borderRadius: '5px',
                padding: '0.2rem 0.42rem',
                cursor: 'pointer',
              }}
              title="ពង្រីកមើលជិត 140% សម្រាប់ផ្ទៀងផ្ទាត់អក្សរ និងរូបថត"
            >
              140%
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              setEditLayoutMode((v) => !v);
              if (editLayoutMode) setSelectedBoxKey(null);
            }}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.35rem',
              padding: '0.38rem 0.72rem',
              borderRadius: '8px',
              border: `1.5px solid ${
                editLayoutMode ? '#38bdf8' : 'rgba(148, 163, 184, 0.35)'
              }`,
              background: editLayoutMode ? 'rgba(56, 189, 248, 0.2)' : '#1e293b',
              color: editLayoutMode ? '#e0f2fe' : '#e2e8f0',
              fontSize: '0.77rem',
              fontWeight: 700,
              cursor: 'pointer',
              whiteSpace: 'nowrap',
            }}
            title="បើក/បិទ ការអូសផ្លាស់ទី និងកែ Text Box ដោយផ្ទាល់លើកាត"
          >
            <AppIcon name="move" size={14} />
            <span>កែទីតាំង Text Box</span>
          </button>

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

          {/* 1B. Saved Presets Manager */}
          <div style={ctrlCardStyle}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: '0.78rem', fontWeight: 800, color: '#fbbf24', display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                <AppIcon name="star" size={13} />
                <span>គំរូដែលបានរក្សាទុក (Presets)</span>
              </span>
              <span style={{ fontSize: '0.68rem', color: '#94a3b8' }}>
                {presets.length} គំរូ
              </span>
            </div>

            {presets.length > 0 && (
              <div style={{ display: 'flex', gap: '0.35rem', alignItems: 'center' }}>
                <select
                  value={activePresetId}
                  onChange={(e) => handleApplyPreset(e.target.value)}
                  style={{ ...ctrlInputStyle, flex: 1 }}
                >
                  <option value="">— ជ្រើសរើសគំរូដែលបានរក្សាទុក —</option>
                  {presets.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.mode === 'preprint_overlay' ? 'កាតស្រាប់' : 'ឌីហ្សាញថ្មី'})
                    </option>
                  ))}
                </select>
                {activePresetId && (
                  <>
                    <button
                      type="button"
                      disabled={isSavingPreset}
                      onClick={handleUpdateActivePreset}
                      title="រក្សាទុកការកែប្រែចូលគំរូនេះ"
                      style={{
                        border: 'none',
                        borderRadius: '7px',
                        background: '#0284c7',
                        color: '#ffffff',
                        padding: '0.35rem 0.5rem',
                        fontSize: '0.69rem',
                        fontWeight: 700,
                        cursor: isSavingPreset ? 'wait' : 'pointer',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      អាប់ដេត
                    </button>
                    <button
                      type="button"
                      disabled={isSavingPreset}
                      onClick={handleDeleteActivePreset}
                      title="លុបគំរូនេះ"
                      style={{
                        border: '1px solid rgba(248, 113, 113, 0.45)',
                        borderRadius: '7px',
                        background: 'rgba(239, 68, 68, 0.16)',
                        color: '#fca5a5',
                        padding: '0.32rem 0.42rem',
                        cursor: isSavingPreset ? 'wait' : 'pointer',
                      }}
                    >
                      <AppIcon name="trash" size={13} />
                    </button>
                  </>
                )}
              </div>
            )}

            <div style={{ display: 'flex', gap: '0.35rem' }}>
              <input
                type="text"
                value={presetNameInput}
                onChange={(e) => setPresetNameInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleSaveNewPreset();
                  }
                }}
                placeholder="ដាក់ឈ្មោះ Preset (ឧ. ព្រីនកាត A4 2027)..."
                style={{ ...ctrlInputStyle, flex: 1 }}
              />
              <button
                type="button"
                disabled={isSavingPreset}
                onClick={handleSaveNewPreset}
                style={{
                  border: 'none',
                  borderRadius: '7px',
                  background: 'linear-gradient(135deg, #f59e0b, #d97706)',
                  color: '#0f172a',
                  padding: '0.35rem 0.62rem',
                  fontSize: '0.72rem',
                  fontWeight: 800,
                  cursor: isSavingPreset ? 'wait' : 'pointer',
                  whiteSpace: 'nowrap',
                }}
              >
                + Save Preset
              </button>
            </div>

            {presetStatusMsg && (
              <div
                style={{
                  fontSize: '0.69rem',
                  fontWeight: 700,
                  color: '#6ee7b7',
                  background: 'rgba(16, 185, 129, 0.14)',
                  border: '1px solid rgba(16, 185, 129, 0.35)',
                  borderRadius: '6px',
                  padding: '0.25rem 0.48rem',
                }}
              >
                {presetStatusMsg}
              </div>
            )}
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
                  min="40"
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
                  min="60"
                  max="150"
                  value={calibration.cardHeightMm}
                  onChange={(e) => updateCalField('cardHeightMm', Number(e.target.value))}
                  style={ctrlInputStyle}
                />
              </label>
            </div>

            {(calibration.cardWidthMm !== 56 || calibration.cardHeightMm !== 87) && (
              <button
                type="button"
                onClick={() => {
                  setCalibration(DEFAULT_CARD_CALIBRATION);
                  setTypography(DEFAULT_CARD_TYPOGRAPHY);
                  setBoxesLayout(DEFAULT_CARD_BOXES_LAYOUT);
                  setSelectedBoxKey(null);
                }}
                style={{
                  border: '1px solid rgba(56, 189, 248, 0.45)',
                  background: 'rgba(14, 165, 233, 0.16)',
                  color: '#bae6fd',
                  borderRadius: '7px',
                  padding: '0.32rem 0.55rem',
                  fontSize: '0.71rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '0.3rem',
                }}
              >
                <AppIcon name="refresh-cw" size={12} />
                <span>កំណត់ខ្នាត 56×87mm</span>
              </button>
            )}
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
                <b> តែអក្សរ និងរូបថតសិស្ស</b> (១ ទំព័រ ១ សន្លឹក) លើក្រដាសគំរូ!
              </div>

              {/* Paper Alignment Selector: A4 Top-Center vs Exact 56x87mm */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.32rem' }}>
                <span style={{ fontSize: '0.74rem', fontWeight: 800, color: '#e2e8f0' }}>
                  ទីតាំងលើក្រដាសព្រីន (Paper Alignment)
                </span>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.35rem' }}>
                  {(
                    [
                      {
                        id: 'a4_top_center',
                        title: 'ខាងលើចំកណ្តាល A4',
                        desc: 'A4 (210×297mm)',
                      },
                      {
                        id: 'exact_card_size',
                        title: 'ខ្នាតកាតផ្ទាល់',
                        desc: `${calibration.cardWidthMm}×${calibration.cardHeightMm}mm`,
                      },
                    ] as Array<{ id: PreprintPaperMode; title: string; desc: string }>
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setPreprintPaperMode(opt.id)}
                      style={{
                        padding: '0.38rem 0.45rem',
                        borderRadius: '8px',
                        border: `1.5px solid ${
                          preprintPaperMode === opt.id ? '#38bdf8' : 'rgba(148, 163, 184, 0.22)'
                        }`,
                        background:
                          preprintPaperMode === opt.id
                            ? 'rgba(56, 189, 248, 0.16)'
                            : '#0f172a',
                        color: '#f8fafc',
                        textAlign: 'left',
                        cursor: 'pointer',
                      }}
                    >
                      <div style={{ fontSize: '0.71rem', fontWeight: 800 }}>{opt.title}</div>
                      <div style={{ fontSize: '0.63rem', color: '#94a3b8' }}>{opt.desc}</div>
                    </button>
                  ))}
                </div>
              </div>

              {isA4Preprint && (
                <label style={{ fontSize: '0.72rem', color: '#cbd5e1' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span>គម្លាតពីគែមលើក្រដាស A4 (Top Margin)</span>
                    <b style={{ color: '#38bdf8' }}>{calibration.preprintTopMarginMm.toFixed(1)} mm</b>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="30"
                    step="0.5"
                    value={calibration.preprintTopMarginMm}
                    onChange={(e) => updateCalField('preprintTopMarginMm', Number(e.target.value))}
                    style={{ width: '100%', accentColor: '#38bdf8' }}
                  />
                </label>
              )}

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
                <span>តម្រង់ប្រអប់រូបថត &amp; ជួរលើ</span>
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
                      ['nameTopMm', 'ឈ្មោះខ្មែរ Y (mm)'],
                      ['infoLeftMm', 'ព័ត៌មាន X (mm)'],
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
                        desc: `${a4PairsPerSheet === 3 ? '៣' : '២'} នាក់/សន្លឹក A4 • កាត់ជុំវិញ រួចបត់តាមបន្ទាត់កណ្តាល`,
                      },
                      {
                        id: 'a4_cut_separated',
                        title: 'A4 កាត់មុខ & ក្រោយដាច់ពីគ្នា',
                        desc: `${a4PairsPerSheet === 3 ? '៣' : '២'} នាក់/សន្លឹក A4 • គម្លាត 7mm មានសញ្ញាកាត់ ៤ ជ្រុង`,
                      },
                      {
                        id: 'single_card_pages',
                        title: `ព្រីន ១ ទំព័រ ១ មុខ (${calibration.cardWidthMm}×${calibration.cardHeightMm}mm)`,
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

          {/* 3C. Font Family, Size & Spacing Controls (Both Modes) */}
          <div style={ctrlCardStyle}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.4rem' }}>
              <button
                type="button"
                onClick={() => setShowTypographyPanel((v) => !v)}
                style={{
                  border: 'none',
                  background: 'transparent',
                  padding: 0,
                  color: '#e2e8f0',
                  fontSize: '0.78rem',
                  fontWeight: 800,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.35rem',
                  cursor: 'pointer',
                }}
              >
                <AppIcon name="sliders" size={14} />
                <span>ពុម្ពអក្សរ ទំហំ និងគម្លាត</span>
                <AppIcon name="chevron-down" size={13} />
              </button>
              <button
                type="button"
                onClick={() => {
                  setTypography(DEFAULT_CARD_TYPOGRAPHY);
                  setShowCustomKhInput(false);
                  setCustomKhFontDraft('');
                }}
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
                title="កំណត់ហ្វុង Niradei និងទំហំដើមវិញ"
              >
                <AppIcon name="refresh-cw" size={11} />
                <span>Reset</span>
              </button>
            </div>

            {showTypographyPanel && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.48rem' }}>
                {/* Font Family Selectors */}
                <label style={{ fontSize: '0.71rem', color: '#cbd5e1', display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
                  <span>ពុម្ពអក្សរឈ្មោះខ្មែរ (Khmer Name Font)</span>
                  <select
                    value={
                      showCustomKhInput ||
                      !CARD_KHMER_FONT_CHOICES.some((c) => c.value === typography.khNameFont)
                        ? '__custom__'
                        : typography.khNameFont
                    }
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === '__custom__') {
                        setShowCustomKhInput(true);
                      } else {
                        setShowCustomKhInput(false);
                        updateTypoField('khNameFont', val);
                      }
                    }}
                    style={ctrlInputStyle}
                  >
                    {CARD_KHMER_FONT_CHOICES.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                    <option value="__custom__">+ បញ្ចូល Font កុំព្យូទ័រផ្សេងទៀត...</option>
                  </select>
                </label>

                {(showCustomKhInput ||
                  !CARD_KHMER_FONT_CHOICES.some((c) => c.value === typography.khNameFont)) && (
                  <div style={{ display: 'flex', gap: '0.32rem' }}>
                    <input
                      type="text"
                      value={customKhFontDraft}
                      onChange={(e) => setCustomKhFontDraft(e.target.value)}
                      placeholder="ឧ. Khmer OS Battambang..."
                      style={{ ...ctrlInputStyle, flex: 1 }}
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (customKhFontDraft.trim()) {
                          updateTypoField('khNameFont', formatCustomFontCss(customKhFontDraft));
                        }
                      }}
                      style={{
                        border: 'none',
                        borderRadius: '7px',
                        background: '#0284c7',
                        color: '#ffffff',
                        padding: '0.32rem 0.58rem',
                        fontSize: '0.7rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      ប្រើ Font
                    </button>
                  </div>
                )}

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.4rem' }}>
                  <label style={{ fontSize: '0.68rem', color: '#cbd5e1', display: 'flex', flexDirection: 'column', gap: '0.18rem' }}>
                    <span>Font ឈ្មោះឡាតាំង &amp; ID</span>
                    <select
                      value={
                        CARD_ENGLISH_FONT_CHOICES.some((c) => c.value === typography.enFont)
                          ? typography.enFont
                          : CARD_ENGLISH_FONT_CHOICES[0].value
                      }
                      onChange={(e) => updateTypoField('enFont', e.target.value)}
                      style={ctrlInputStyle}
                    >
                      {CARD_ENGLISH_FONT_CHOICES.map((c) => (
                        <option key={c.value} value={c.value}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label style={{ fontSize: '0.68rem', color: '#cbd5e1', display: 'flex', flexDirection: 'column', gap: '0.18rem' }}>
                    <span>Font ព័ត៌មាន &amp; ខាងក្រោយ</span>
                    <select
                      value={
                        CARD_KHMER_FONT_CHOICES.some((c) => c.value === typography.infoFont)
                          ? typography.infoFont
                          : CARD_KHMER_FONT_CHOICES[0].value
                      }
                      onChange={(e) => updateTypoField('infoFont', e.target.value)}
                      style={ctrlInputStyle}
                    >
                      {CARD_KHMER_FONT_CHOICES.map((c) => (
                        <option key={c.value} value={c.value}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                {/* Size Controls */}
                <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#38bdf8', marginTop: '0.15rem' }}>
                  ទំហំអក្សរ (Font Size)
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.45rem' }}>
                  <label style={{ fontSize: '0.69rem', color: '#cbd5e1' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span>ឈ្មោះខ្មែរ</span>
                      <b>{typography.khNameFontPt.toFixed(1)}pt</b>
                    </div>
                    <input
                      type="range"
                      min="8"
                      max="24"
                      step="0.2"
                      value={typography.khNameFontPt}
                      onChange={(e) => updateTypoField('khNameFontPt', Number(e.target.value))}
                      style={{ width: '100%', accentColor: '#38bdf8' }}
                    />
                  </label>

                  <label style={{ fontSize: '0.69rem', color: '#cbd5e1' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span>ឈ្មោះឡាតាំង</span>
                      <b>{typography.enNameFontPt.toFixed(1)}pt</b>
                    </div>
                    <input
                      type="range"
                      min="5"
                      max="16"
                      step="0.2"
                      value={typography.enNameFontPt}
                      onChange={(e) => updateTypoField('enNameFontPt', Number(e.target.value))}
                      style={{ width: '100%', accentColor: '#38bdf8' }}
                    />
                  </label>

                  <label style={{ fontSize: '0.69rem', color: '#cbd5e1' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span>អត្តលេខ ID</span>
                      <b>{typography.idFontPt.toFixed(1)}pt</b>
                    </div>
                    <input
                      type="range"
                      min="5"
                      max="14"
                      step="0.2"
                      value={typography.idFontPt}
                      onChange={(e) => updateTypoField('idFontPt', Number(e.target.value))}
                      style={{ width: '100%', accentColor: '#38bdf8' }}
                    />
                  </label>

                  <label style={{ fontSize: '0.69rem', color: '#cbd5e1' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span>ព័ត៌មានសិស្ស</span>
                      <b>{typography.infoFontPt.toFixed(1)}pt</b>
                    </div>
                    <input
                      type="range"
                      min="4.5"
                      max="12"
                      step="0.2"
                      value={typography.infoFontPt}
                      onChange={(e) => updateTypoField('infoFontPt', Number(e.target.value))}
                      style={{ width: '100%', accentColor: '#38bdf8' }}
                    />
                  </label>
                </div>

                {/* Spacing Controls */}
                <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#34d399', marginTop: '0.15rem' }}>
                  គម្លាត (Spacing)
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.45rem' }}>
                  <label style={{ fontSize: '0.69rem', color: '#cbd5e1' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span>ខ្មែរ → ឡាតាំង</span>
                      <b>{typography.nameToEngGapMm.toFixed(1)}mm</b>
                    </div>
                    <input
                      type="range"
                      min="2.5"
                      max="16"
                      step="0.2"
                      value={typography.nameToEngGapMm}
                      onChange={(e) => updateTypoField('nameToEngGapMm', Number(e.target.value))}
                      style={{ width: '100%', accentColor: '#34d399' }}
                    />
                  </label>

                  <label style={{ fontSize: '0.69rem', color: '#cbd5e1' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span>ឡាតាំង → ព័ត៌មាន</span>
                      <b>{typography.engToInfoGapMm.toFixed(1)}mm</b>
                    </div>
                    <input
                      type="range"
                      min="1.5"
                      max="14"
                      step="0.2"
                      value={typography.engToInfoGapMm}
                      onChange={(e) => updateTypoField('engToInfoGapMm', Number(e.target.value))}
                      style={{ width: '100%', accentColor: '#34d399' }}
                    />
                  </label>

                  <label style={{ fontSize: '0.69rem', color: '#cbd5e1' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span>គម្លាតជួរព័ត៌មាន</span>
                      <b>{typography.infoRowGapMm.toFixed(1)}mm</b>
                    </div>
                    <input
                      type="range"
                      min="2.5"
                      max="9"
                      step="0.2"
                      value={typography.infoRowGapMm}
                      onChange={(e) => updateTypoField('infoRowGapMm', Number(e.target.value))}
                      style={{ width: '100%', accentColor: '#34d399' }}
                    />
                  </label>

                  <label style={{ fontSize: '0.69rem', color: '#cbd5e1' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span>គម្លាតតួអក្សរឈ្មោះ</span>
                      <b>{typography.nameLetterSpacingPx.toFixed(1)}px</b>
                    </div>
                    <input
                      type="range"
                      min="-1"
                      max="4"
                      step="0.1"
                      value={typography.nameLetterSpacingPx}
                      onChange={(e) => updateTypoField('nameLetterSpacingPx', Number(e.target.value))}
                      style={{ width: '100%', accentColor: '#34d399' }}
                    />
                  </label>
                </div>

                {mode === 'modern_duplex' && (
                  <label style={{ fontSize: '0.69rem', color: '#cbd5e1' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span>គម្លាតបន្ទាត់កម្មវិធីសិក្សា (ខាងក្រោយ)</span>
                      <b>{typography.backLineHeight.toFixed(2)}</b>
                    </div>
                    <input
                      type="range"
                      min="1.1"
                      max="1.8"
                      step="0.04"
                      value={typography.backLineHeight}
                      onChange={(e) => updateTypoField('backLineHeight', Number(e.target.value))}
                      style={{ width: '100%', accentColor: '#34d399' }}
                    />
                  </label>
                )}
              </div>
            )}
          </div>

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
          onClick={() => {
            if (editLayoutMode) setSelectedBoxKey(null);
          }}
          style={{ padding: '1.1rem', gap: '0.9rem' }}
        >
          {/* Floating Interactive Text-Box Inspector */}
          {editLayoutMode && (
            <div
              className="no-print"
              onClick={(e) => e.stopPropagation()}
              style={{
                width: '100%',
                maxWidth: '940px',
                background: 'rgba(15, 23, 42, 0.94)',
                border: '1px solid rgba(56, 189, 248, 0.35)',
                borderRadius: '12px',
                padding: '0.58rem 0.78rem',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.5rem',
                boxShadow: '0 8px 24px rgba(0, 0, 0, 0.35)',
                position: 'sticky',
                top: '0.4rem',
                zIndex: 25,
                backdropFilter: 'blur(8px)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.4rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.32rem', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '0.73rem', fontWeight: 800, color: '#38bdf8', marginRight: '0.2rem' }}>
                    អូសប្រអប់លើកាត ឬចុចជ្រើស៖
                  </span>
                  {(
                    (mode === 'preprint_overlay'
                      ? ['id', 'photo', 'khName', 'enName', 'infoLabels', 'infoValues']
                      : ['id', 'photo', 'khName', 'enName', 'classBadge', 'infoLabels', 'infoValues', 'backCurriculum']
                    ) as CardBoxKey[]
                  ).map((boxKey) => {
                    const active = selectedBoxKey === boxKey;
                    const tr = boxesLayout[boxKey];
                    const moved =
                      Math.abs(tr.dxMm) > 0.01 ||
                      Math.abs(tr.dyMm) > 0.01 ||
                      tr.fontFamily !== undefined ||
                      tr.fontSizePt !== undefined ||
                      tr.widthMm !== undefined ||
                      tr.heightMm !== undefined;
                    return (
                      <button
                        key={boxKey}
                        type="button"
                        onClick={() => setSelectedBoxKey(active ? null : boxKey)}
                        style={{
                          padding: '0.24rem 0.55rem',
                          borderRadius: '999px',
                          border: `1px solid ${
                            active
                              ? '#38bdf8'
                              : moved
                              ? 'rgba(52, 211, 153, 0.55)'
                              : 'rgba(148, 163, 184, 0.3)'
                          }`,
                          background: active
                            ? '#0284c7'
                            : moved
                            ? 'rgba(16, 185, 129, 0.14)'
                            : '#1e293b',
                          color: '#f8fafc',
                          fontSize: '0.71rem',
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        {CARD_BOX_META[boxKey].labelKh}
                        {moved ? ' •' : ''}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setBoxesLayout(DEFAULT_CARD_BOXES_LAYOUT);
                    setSelectedBoxKey(null);
                  }}
                  style={{
                    border: '1px solid #475569',
                    background: '#1e293b',
                    color: '#cbd5e1',
                    borderRadius: '6px',
                    padding: '0.24rem 0.52rem',
                    fontSize: '0.7rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.25rem',
                  }}
                >
                  <AppIcon name="refresh-cw" size={11} />
                  <span>Reset ទីតាំងទាំងអស់</span>
                </button>
              </div>

              {selectedBoxKey && (() => {
                const box = boxesLayout[selectedBoxKey];
                const meta = CARD_BOX_META[selectedBoxKey];
                const step = 0.5;
                return (
                  <div
                    style={{
                      borderTop: '1px solid rgba(148, 163, 184, 0.2)',
                      paddingTop: '0.45rem',
                      display: 'flex',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: '0.5rem',
                    }}
                  >
                    <span style={{ fontSize: '0.73rem', fontWeight: 800, color: '#fbbf24' }}>
                      {meta.labelKh}
                    </span>

                    {/* Position Nudge Controls */}
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.2rem', background: '#1e293b', padding: '0.18rem 0.3rem', borderRadius: '7px', border: '1px solid #334155' }}>
                      <button type="button" onClick={() => handleUpdateBox(selectedBoxKey, { dxMm: box.dxMm - step })} style={{ border: 'none', background: '#0f172a', color: '#e2e8f0', borderRadius: '4px', padding: '0.15rem 0.35rem', cursor: 'pointer', fontSize: '0.72rem' }} title="រំកិលឆ្វេង 0.5mm">←</button>
                      <button type="button" onClick={() => handleUpdateBox(selectedBoxKey, { dyMm: box.dyMm - step })} style={{ border: 'none', background: '#0f172a', color: '#e2e8f0', borderRadius: '4px', padding: '0.15rem 0.35rem', cursor: 'pointer', fontSize: '0.72rem' }} title="រំកិលឡើង 0.5mm">↑</button>
                      <button type="button" onClick={() => handleUpdateBox(selectedBoxKey, { dyMm: box.dyMm + step })} style={{ border: 'none', background: '#0f172a', color: '#e2e8f0', borderRadius: '4px', padding: '0.15rem 0.35rem', cursor: 'pointer', fontSize: '0.72rem' }} title="រំកិលចុះ 0.5mm">↓</button>
                      <button type="button" onClick={() => handleUpdateBox(selectedBoxKey, { dxMm: box.dxMm + step })} style={{ border: 'none', background: '#0f172a', color: '#e2e8f0', borderRadius: '4px', padding: '0.15rem 0.35rem', cursor: 'pointer', fontSize: '0.72rem' }} title="រំកិលស្តាំ 0.5mm">→</button>
                      <span style={{ fontSize: '0.68rem', color: '#94a3b8', padding: '0 0.25rem', fontWeight: 700 }}>
                        X:{box.dxMm.toFixed(1)} Y:{box.dyMm.toFixed(1)}mm
                      </span>
                      <button type="button" onClick={() => handleUpdateBox(selectedBoxKey, { dxMm: 0 })} style={{ border: 'none', background: '#334155', color: '#f8fafc', borderRadius: '4px', padding: '0.14rem 0.35rem', cursor: 'pointer', fontSize: '0.66rem', fontWeight: 700 }}>
                        X=0
                      </button>
                    </div>

                    {/* Photo Resize Inputs */}
                    {meta.supportsResize && (
                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.32rem', fontSize: '0.7rem', color: '#cbd5e1' }}>
                        <span>ទទឹង:</span>
                        <input
                          type="number"
                          step="0.5"
                          min="6"
                          max="65"
                          value={box.widthMm ?? (mode === 'preprint_overlay' ? calibration.photoWidthMm : 20)}
                          onChange={(e) => handleUpdateBox(selectedBoxKey, { widthMm: Number(e.target.value) })}
                          style={{ ...ctrlInputStyle, width: '56px', padding: '0.2rem 0.35rem', fontSize: '0.7rem' }}
                        />
                        <span>កម្ពស់:</span>
                        <input
                          type="number"
                          step="0.5"
                          min="6"
                          max="65"
                          value={box.heightMm ?? (mode === 'preprint_overlay' ? calibration.photoHeightMm : 25)}
                          onChange={(e) => handleUpdateBox(selectedBoxKey, { heightMm: Number(e.target.value) })}
                          style={{ ...ctrlInputStyle, width: '56px', padding: '0.2rem 0.35rem', fontSize: '0.7rem' }}
                        />
                      </div>
                    )}

                    {/* Font / Size / Weight / Align / Color Controls */}
                    {meta.supportsFont && (
                      <>
                        <select
                          value={box.fontFamily || ''}
                          onChange={(e) =>
                            handleUpdateBox(selectedBoxKey, {
                              fontFamily: e.target.value || undefined,
                            })
                          }
                          style={{ ...ctrlInputStyle, width: 'auto', maxWidth: '175px', padding: '0.22rem 0.42rem', fontSize: '0.7rem' }}
                          title="ប្តូរពុម្ពអក្សរប្រអប់នេះ"
                        >
                          <option value="">Font៖ តាមការកំណត់រួម</option>
                          {ALL_CARD_FONT_CHOICES.map((c) => (
                            <option key={c.value} value={c.value}>
                              {c.label}
                            </option>
                          ))}
                        </select>

                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.18rem', background: '#1e293b', border: '1px solid #334155', borderRadius: '6px', padding: '0.15rem 0.28rem' }}>
                          <button
                            type="button"
                            onClick={() =>
                              handleUpdateBox(selectedBoxKey, {
                                fontSizePt: (box.fontSizePt ?? 12) - 0.5,
                              })
                            }
                            style={{ border: 'none', background: '#0f172a', color: '#f8fafc', borderRadius: '4px', padding: '0.1rem 0.35rem', cursor: 'pointer', fontSize: '0.72rem', fontWeight: 700 }}
                          >
                            -
                          </button>
                          <span style={{ fontSize: '0.69rem', color: '#e2e8f0', minWidth: '38px', textAlign: 'center', fontWeight: 700 }}>
                            {box.fontSizePt ? `${box.fontSizePt.toFixed(1)}pt` : 'Auto'}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              handleUpdateBox(selectedBoxKey, {
                                fontSizePt: (box.fontSizePt ?? 12) + 0.5,
                              })
                            }
                            style={{ border: 'none', background: '#0f172a', color: '#f8fafc', borderRadius: '4px', padding: '0.1rem 0.35rem', cursor: 'pointer', fontSize: '0.72rem', fontWeight: 700 }}
                          >
                            +
                          </button>
                        </div>

                        <select
                          value={box.fontWeight ? String(box.fontWeight) : ''}
                          onChange={(e) =>
                            handleUpdateBox(selectedBoxKey, {
                              fontWeight: e.target.value ? Number(e.target.value) : undefined,
                            })
                          }
                          style={{ ...ctrlInputStyle, width: 'auto', padding: '0.22rem 0.38rem', fontSize: '0.7rem' }}
                          title="កម្រាស់អក្សរ"
                        >
                          <option value="">កម្រាស់៖ Auto</option>
                          <option value="500">Medium (500)</option>
                          <option value="700">Black / Bold (700)</option>
                        </select>

                        <div style={{ display: 'inline-flex', borderRadius: '6px', overflow: 'hidden', border: '1px solid #334155' }}>
                          {(['left', 'center', 'right'] as const).map((al) => (
                            <button
                              key={al}
                              type="button"
                              onClick={() => handleUpdateBox(selectedBoxKey, { textAlign: al })}
                              style={{
                                border: 'none',
                                background: box.textAlign === al ? '#0284c7' : '#1e293b',
                                color: '#f8fafc',
                                padding: '0.2rem 0.42rem',
                                fontSize: '0.68rem',
                                fontWeight: 700,
                                cursor: 'pointer',
                              }}
                            >
                              {al === 'left' ? 'ឆ្វេង' : al === 'center' ? 'កណ្តាល' : 'ស្តាំ'}
                            </button>
                          ))}
                        </div>

                        <input
                          type="color"
                          value={box.color || '#1e3a8a'}
                          onChange={(e) => handleUpdateBox(selectedBoxKey, { color: e.target.value })}
                          title="ពណ៌អក្សរ"
                          style={{ width: '26px', height: '24px', border: '1px solid #475569', borderRadius: '5px', background: 'transparent', padding: 0, cursor: 'pointer' }}
                        />
                      </>
                    )}

                    <button
                      type="button"
                      onClick={() =>
                        setBoxesLayout((prev) => ({
                          ...prev,
                          [selectedBoxKey]: { dxMm: 0, dyMm: 0 },
                        }))
                      }
                      style={{
                        border: '1px solid #475569',
                        background: '#1e293b',
                        color: '#cbd5e1',
                        borderRadius: '6px',
                        padding: '0.2rem 0.46rem',
                        fontSize: '0.68rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      Reset ប្រអប់នេះ
                    </button>
                  </div>
                );
              })()}
            </div>
          )}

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
                          {sheet.kind === 'preprint_single' &&
                            (isA4Preprint ? (
                              <div
                                style={{
                                  width: '100%',
                                  height: '100%',
                                  paddingTop: `${calibration.preprintTopMarginMm}mm`,
                                  boxSizing: 'border-box',
                                  display: 'flex',
                                  flexDirection: 'column',
                                  alignItems: 'center',
                                  justifyContent: 'flex-start',
                                  background: '#ffffff',
                                }}
                              >
                                <div style={{ position: 'relative' }}>
                                  <PreprintOverlayCardFace
                                    student={sheet.student}
                                    calibration={calibration}
                                    typography={typography}
                                    expiryDate={expiryDate}
                                    photoPosY={perStudentPhotoPosY[sheet.student.id]}
                                    guideOpacity={guideOpacity}
                                    printPreprintBackground={printPreprintBackground}
                                    boxesLayout={boxesLayout}
                                    interactive={editLayoutMode}
                                    selectedBoxKey={editLayoutMode ? selectedBoxKey : null}
                                    previewZoom={zoom}
                                    onSelectBox={setSelectedBoxKey}
                                    onUpdateBox={handleUpdateBox}
                                  />
                                  <div
                                    className="no-print"
                                    style={{
                                      position: 'absolute',
                                      inset: 0,
                                      border: '1px dashed rgba(37, 99, 235, 0.48)',
                                      pointerEvents: 'none',
                                      zIndex: 8,
                                    }}
                                  />
                                </div>
                                <div
                                  className="no-print"
                                  style={{
                                    marginTop: '3.5mm',
                                    fontSize: '7.5pt',
                                    color: '#64748b',
                                    fontWeight: 700,
                                    fontFamily: typography.infoFont,
                                  }}
                                >
                                  ទីតាំងព្រីនលើ A4៖ ខាងលើចំកណ្តាល ({calibration.cardWidthMm}×{calibration.cardHeightMm} mm • គម្លាតលើ {calibration.preprintTopMarginMm}mm)
                                </div>
                              </div>
                            ) : (
                              <PreprintOverlayCardFace
                                student={sheet.student}
                                calibration={calibration}
                                typography={typography}
                                expiryDate={expiryDate}
                                photoPosY={perStudentPhotoPosY[sheet.student.id]}
                                guideOpacity={guideOpacity}
                                printPreprintBackground={printPreprintBackground}
                                boxesLayout={boxesLayout}
                                interactive={editLayoutMode}
                                selectedBoxKey={editLayoutMode ? selectedBoxKey : null}
                                previewZoom={zoom}
                                onSelectBox={setSelectedBoxKey}
                                onUpdateBox={handleUpdateBox}
                              />
                            ))}

                          {sheet.kind === 'single_front' && (
                            <ModernIdCardFront
                              student={sheet.student}
                              designId={designId}
                              widthMm={calibration.cardWidthMm}
                              heightMm={calibration.cardHeightMm}
                              expiryDate={expiryDate}
                              content={backContent}
                              typography={typography}
                              logoSrc={effectiveLogoSrc}
                              photoPosY={
                                perStudentPhotoPosY[sheet.student.id] ??
                                calibration.defaultPhotoPosY
                              }
                              showClassBadge={showClassOnModern}
                              boxesLayout={boxesLayout}
                              interactive={editLayoutMode}
                              selectedBoxKey={editLayoutMode ? selectedBoxKey : null}
                              previewZoom={zoom}
                              onSelectBox={setSelectedBoxKey}
                              onUpdateBox={handleUpdateBox}
                            />
                          )}

                          {sheet.kind === 'single_back' && (
                            <ModernIdCardBack
                              designId={designId}
                              widthMm={calibration.cardWidthMm}
                              heightMm={calibration.cardHeightMm}
                              content={backContent}
                              typography={typography}
                              logoSrc={effectiveLogoSrc}
                              boxesLayout={boxesLayout}
                              interactive={editLayoutMode}
                              selectedBoxKey={editLayoutMode ? selectedBoxKey : null}
                              previewZoom={zoom}
                              onSelectBox={setSelectedBoxKey}
                              onUpdateBox={handleUpdateBox}
                            />
                          )}

                          {sheet.kind === 'a4_duplex_pairs' && (
                            <div
                              style={{
                                width: '100%',
                                height: '100%',
                                padding: sheet.students.length >= 3 ? '5.5mm 8mm' : '12mm 8mm',
                                boxSizing: 'border-box',
                                display: 'flex',
                                flexDirection: 'column',
                                alignItems: 'center',
                                justifyContent:
                                  sheet.students.length === 1
                                    ? 'center'
                                    : sheet.students.length >= 3
                                    ? 'flex-start'
                                    : 'space-evenly',
                                gap: sheet.students.length >= 3 ? '4mm' : '10mm',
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
                                  typography={typography}
                                  logoSrc={effectiveLogoSrc}
                                  photoPosY={
                                    perStudentPhotoPosY[st.id] ?? calibration.defaultPhotoPosY
                                  }
                                  boxesLayout={boxesLayout}
                                  interactive={editLayoutMode}
                                  selectedBoxKey={editLayoutMode ? selectedBoxKey : null}
                                  previewZoom={zoom}
                                  onSelectBox={setSelectedBoxKey}
                                  onUpdateBox={handleUpdateBox}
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

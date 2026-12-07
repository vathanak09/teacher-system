"use client";

import React, { useEffect, useState } from 'react';
import { convertDriveImageLink } from '@/utils/driveLink';
import {
  CARD_BOX_META,
  CardBoxKey,
  CardBoxTransform,
  CardBoxesLayoutMap,
  DEFAULT_CARD_BOXES_LAYOUT,
  DEFAULT_CARD_TYPOGRAPHY,
  ModernCardDesignId,
  StudentCardBackContent,
  StudentCardCalibrationConfig,
  StudentCardData,
  StudentCardTypographyConfig,
  clampNumber,
  computeAutoNameFontPt,
  formatBilingualGender,
  formatBilingualShift,
  resolveCardQrImageSrc,
} from './studentCardTypes';

const KH_FONT_STACK = "'Niradei Medium', 'Niradei', 'Kantumruy Pro', sans-serif";
const EN_FONT_STACK = "'Niradei', 'Inter', 'Roboto', 'Segoe UI', Arial, sans-serif";
const CARD_MM_TO_PX = 96 / 25.4;

export interface InteractiveCardBoxCallbacks {
  boxesLayout?: CardBoxesLayoutMap;
  interactive?: boolean;
  selectedBoxKey?: CardBoxKey | null;
  previewZoom?: number;
  onSelectBox?: (key: CardBoxKey) => void;
  onUpdateBox?: (key: CardBoxKey, patch: Partial<CardBoxTransform>) => void;
}

function DraggableCardBox({
  boxKey,
  transform,
  interactive = false,
  selected = false,
  previewZoom = 1,
  onSelectBox,
  onUpdateBox,
  resizable = false,
  baseWidthMm = 20,
  baseHeightMm = 24,
  style,
  children,
}: {
  boxKey: CardBoxKey;
  transform?: CardBoxTransform;
  interactive?: boolean;
  selected?: boolean;
  previewZoom?: number;
  onSelectBox?: (key: CardBoxKey) => void;
  onUpdateBox?: (key: CardBoxKey, patch: Partial<CardBoxTransform>) => void;
  resizable?: boolean;
  baseWidthMm?: number;
  baseHeightMm?: number;
  style?: React.CSSProperties;
  children: React.ReactNode;
}) {
  const dx = transform?.dxMm ?? 0;
  const dy = transform?.dyMm ?? 0;
  const cleanupRef = React.useRef<(() => void) | null>(null);

  useEffect(() => {
    return () => {
      cleanupRef.current?.();
    };
  }, []);

  const handleMovePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!interactive || e.button !== 0) return;
    e.stopPropagation();
    onSelectBox?.(boxKey);
    if (!onUpdateBox) return;

    const startX = e.clientX;
    const startY = e.clientY;
    const startDx = dx;
    const startDy = dy;
    const scalePxPerMm = Math.max(0.25, previewZoom) * CARD_MM_TO_PX;

    const onMove = (ev: PointerEvent) => {
      const nextDx = clampNumber(
        Math.round((startDx + (ev.clientX - startX) / scalePxPerMm) * 10) / 10,
        -45,
        45,
        startDx
      );
      const nextDy = clampNumber(
        Math.round((startDy + (ev.clientY - startY) / scalePxPerMm) * 10) / 10,
        -60,
        60,
        startDy
      );
      onUpdateBox(boxKey, { dxMm: nextDx, dyMm: nextDy });
    };

    const cleanup = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', cleanup);
      cleanupRef.current = null;
    };

    cleanupRef.current?.();
    cleanupRef.current = cleanup;
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', cleanup);
  };

  const handleResizePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!interactive || !resizable || e.button !== 0) return;
    e.stopPropagation();
    onSelectBox?.(boxKey);
    if (!onUpdateBox) return;

    const startX = e.clientX;
    const startY = e.clientY;
    const startW = transform?.widthMm ?? baseWidthMm;
    const startH = transform?.heightMm ?? baseHeightMm;
    const scalePxPerMm = Math.max(0.25, previewZoom) * CARD_MM_TO_PX;

    const onMove = (ev: PointerEvent) => {
      const nextW = clampNumber(
        Math.round((startW + (ev.clientX - startX) / scalePxPerMm) * 10) / 10,
        6,
        65,
        startW
      );
      const nextH = clampNumber(
        Math.round((startH + (ev.clientY - startY) / scalePxPerMm) * 10) / 10,
        6,
        65,
        startH
      );
      onUpdateBox(boxKey, { widthMm: nextW, heightMm: nextH });
    };

    const cleanup = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', cleanup);
      cleanupRef.current = null;
    };

    cleanupRef.current?.();
    cleanupRef.current = cleanup;
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', cleanup);
  };

  const baseTransform = style?.transform && style.transform !== 'none' ? `${style.transform} ` : '';
  const combinedTransform = `${baseTransform}translate(${dx}mm, ${dy}mm)`;

  return (
    <div
      onPointerDown={handleMovePointerDown}
      onClick={(e) => {
        if (interactive) {
          e.stopPropagation();
          onSelectBox?.(boxKey);
        }
      }}
      style={{
        ...style,
        transform: combinedTransform,
        cursor: interactive ? 'move' : style?.cursor,
        touchAction: interactive ? 'none' : style?.touchAction,
        pointerEvents: interactive ? 'auto' : style?.pointerEvents,
        userSelect: interactive ? 'none' : style?.userSelect,
        zIndex: interactive ? (selected ? 20 : 12) : style?.zIndex,
      }}
    >
      {children}

      {interactive && (
        <div
          className="no-print"
          style={{
            position: 'absolute',
            inset: '-2px',
            border: selected
              ? '1.6px solid #2563eb'
              : '1px dashed rgba(37, 99, 235, 0.45)',
            borderRadius: '3px',
            background: selected ? 'rgba(37, 99, 235, 0.06)' : 'transparent',
            pointerEvents: 'none',
            zIndex: 30,
          }}
        >
          {selected && (
            <div
              style={{
                position: 'absolute',
                left: 0,
                bottom: '100%',
                marginBottom: '2px',
                background: '#2563eb',
                color: '#ffffff',
                fontSize: '8.5px',
                fontWeight: 700,
                padding: '1px 5px',
                borderRadius: '3px',
                whiteSpace: 'nowrap',
                boxShadow: '0 2px 6px rgba(0,0,0,0.28)',
                lineHeight: 1.35,
              }}
            >
              {CARD_BOX_META[boxKey].labelKh} ({dx >= 0 ? `+${dx}` : dx}, {dy >= 0 ? `+${dy}` : dy}mm)
            </div>
          )}

          {selected && resizable && (
            <div
              onPointerDown={handleResizePointerDown}
              onClick={(e) => e.stopPropagation()}
              title="ទាញដើម្បីប្ដូរទំហំប្រអប់រូបថត"
              style={{
                position: 'absolute',
                right: '-5px',
                bottom: '-5px',
                width: '10px',
                height: '10px',
                background: '#2563eb',
                border: '1.5px solid #ffffff',
                borderRadius: '2px',
                cursor: 'nwse-resize',
                pointerEvents: 'auto',
                boxShadow: '0 1px 4px rgba(0,0,0,0.35)',
              }}
            />
          )}
        </div>
      )}
    </div>
  );
}

function resolvePrintableMediaSrc(rawUrl?: string | null): {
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

function getStudentInitial(student: StudentCardData): string {
  const raw = String(student.englishName || student.fullName || student.studentId || 'S').trim();
  return raw ? raw.charAt(0).toUpperCase() : 'S';
}

export function StudentCardPortrait({
  student,
  photoPosY = 20,
  hidePlaceholderOnPrint = false,
  placeholderBg,
}: {
  student: StudentCardData;
  photoPosY?: number;
  hidePlaceholderOnPrint?: boolean;
  placeholderBg?: string;
}) {
  const { proxySrc, directSrc } = resolvePrintableMediaSrc(student.photo);
  const [srcState, setSrcState] = useState<'proxy' | 'direct' | 'none'>(
    proxySrc ? 'proxy' : 'none'
  );

  useEffect(() => {
    setSrcState(proxySrc ? 'proxy' : 'none');
  }, [proxySrc]);

  const activeSrc =
    srcState === 'proxy' ? proxySrc : srcState === 'direct' ? directSrc : '';
  const isFemale =
    student.gender === 'ស្រី' ||
    String(student.gender || '').toLowerCase().includes('female');

  if (!activeSrc) {
    return (
      <div
        className={hidePlaceholderOnPrint ? 'no-print' : undefined}
        style={{
          width: '100%',
          height: '100%',
          background:
            placeholderBg ||
            (isFemale
              ? 'linear-gradient(145deg, #fce7f3 0%, #fbcfe8 100%)'
              : 'linear-gradient(145deg, #dbeafe 0%, #bfdbfe 100%)'),
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '1mm',
          color: isFemale ? '#be185d' : '#1d4ed8',
        }}
      >
        <div
          style={{
            width: '7.5mm',
            height: '7.5mm',
            borderRadius: '999px',
            background: 'rgba(255, 255, 255, 0.85)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontFamily: EN_FONT_STACK,
            fontWeight: 800,
            fontSize: '8.5pt',
          }}
        >
          {getStudentInitial(student)}
        </div>
        <span style={{ fontSize: '4.8pt', fontWeight: 700, opacity: 0.8, fontFamily: KH_FONT_STACK }}>
          គ្មានរូបថត
        </span>
      </div>
    );
  }

  return (
    <img
      src={activeSrc}
      alt={String(student.fullName || student.englishName || 'Student')}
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
        objectPosition: `center ${photoPosY}%`,
        display: 'block',
      }}
    />
  );
}

/* ============================================================================
 * Mode 1: Pre-printed Card Stock Overlay (Prints ONLY Student Data + Portrait)
 * ============================================================================ */

export function PreprintOverlayCardFace({
  student,
  calibration,
  typography = DEFAULT_CARD_TYPOGRAPHY,
  expiryDate,
  photoPosY,
  guideOpacity = 1,
  printPreprintBackground = false,
  boxesLayout = DEFAULT_CARD_BOXES_LAYOUT,
  interactive = false,
  selectedBoxKey = null,
  previewZoom = 1,
  onSelectBox,
  onUpdateBox,
}: {
  student: StudentCardData;
  calibration: StudentCardCalibrationConfig;
  typography?: StudentCardTypographyConfig;
  expiryDate: string;
  photoPosY?: number;
  guideOpacity?: number;
  printPreprintBackground?: boolean;
} & InteractiveCardBoxCallbacks) {
  const effectivePosY = photoPosY ?? calibration.defaultPhotoPosY;
  const khName = String(student.fullName || '').trim() || '—';
  const enName = String(student.englishName || '').trim().toUpperCase();

  const bId = boxesLayout.id || DEFAULT_CARD_BOXES_LAYOUT.id;
  const bPhoto = boxesLayout.photo || DEFAULT_CARD_BOXES_LAYOUT.photo;
  const bKh = boxesLayout.khName || DEFAULT_CARD_BOXES_LAYOUT.khName;
  const bEn = boxesLayout.enName || DEFAULT_CARD_BOXES_LAYOUT.enName;
  const bInfoLbl = boxesLayout.infoLabels || DEFAULT_CARD_BOXES_LAYOUT.infoLabels;
  const bInfoVal = boxesLayout.infoValues || DEFAULT_CARD_BOXES_LAYOUT.infoValues;

  const baseKhPt = bKh.fontSizePt ?? typography.khNameFontPt;
  const baseEnPt = bEn.fontSizePt ?? typography.enNameFontPt;
  const khNamePt =
    computeAutoNameFontPt(
      khName,
      baseKhPt,
      16,
      Math.max(7.2, baseKhPt * 0.56)
    ) * calibration.fontScale;
  const enNamePt =
    computeAutoNameFontPt(
      enName,
      baseEnPt,
      18,
      Math.max(5.2, baseEnPt * 0.62)
    ) * calibration.fontScale;
  const idPt = (bId.fontSizePt ?? typography.idFontPt) * calibration.fontScale;
  const infoLblPt = (bInfoLbl.fontSizePt ?? typography.infoFontPt) * calibration.fontScale;
  const infoValPt = (bInfoVal.fontSizePt ?? typography.infoFontPt) * calibration.fontScale;

  const photoW = bPhoto.widthMm ?? calibration.photoWidthMm;
  const photoH = bPhoto.heightMm ?? calibration.photoHeightMm;
  const photoCenterX = calibration.photoLeftMm + calibration.photoWidthMm / 2;
  const idBoxWidthMm = Math.min(
    calibration.cardWidthMm - 4,
    Math.max(24, Math.round(calibration.cardWidthMm * 0.56 * 10) / 10)
  );
  const infoLabelWidthMm = Math.round(calibration.cardWidthMm * 0.405 * 10) / 10;
  const engTopMm = calibration.nameTopMm + typography.nameToEngGapMm;
  const infoTopMm = engTopMm + typography.engToInfoGapMm;

  return (
    <div
      className="student-id-card-root"
      style={{
        position: 'relative',
        width: `${calibration.cardWidthMm}mm`,
        height: `${calibration.cardHeightMm}mm`,
        background: '#ffffff',
        overflow: 'hidden',
        boxSizing: 'border-box',
        WebkitPrintColorAdjust: 'exact',
        printColorAdjust: 'exact',
      }}
    >
      {/* Pre-printed physical template shown ONLY on screen for alignment unless Test Print BG is checked */}
      <img
        src="/images/student-card-preprint-front.jpg"
        alt="Pre-printed Template Alignment Guide"
        className={printPreprintBackground ? undefined : 'no-print'}
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          objectFit: 'fill',
          opacity: guideOpacity,
          pointerEvents: 'none',
          userSelect: 'none',
          zIndex: 0,
        }}
      />

      {/* Screen-only faint registration rectangle around photo & text margins when guide opacity is lowered */}
      {!interactive && guideOpacity < 0.35 && (
        <div
          className="no-print"
          style={{
            position: 'absolute',
            left: `${calibration.photoLeftMm}mm`,
            top: `${calibration.photoTopMm}mm`,
            width: `${photoW}mm`,
            height: `${photoH}mm`,
            border: '1px dashed rgba(37, 99, 235, 0.55)',
            pointerEvents: 'none',
            zIndex: 1,
          }}
        />
      )}

      {/* Calibrated Dynamic Overlay Layer (Printed onto the pre-printed card stock) */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          transform: `translate(${calibration.offsetXMm}mm, ${calibration.offsetYMm}mm)`,
          zIndex: 2,
          pointerEvents: 'none',
        }}
      >
        {/* Student ID directly above the photo box */}
        <DraggableCardBox
          boxKey="id"
          transform={bId}
          interactive={interactive}
          selected={selectedBoxKey === 'id'}
          previewZoom={previewZoom}
          onSelectBox={onSelectBox}
          onUpdateBox={onUpdateBox}
          style={{
            position: 'absolute',
            left: `${Math.max(1, photoCenterX - idBoxWidthMm / 2).toFixed(2)}mm`,
            width: `${idBoxWidthMm.toFixed(2)}mm`,
            top: `${calibration.idTopMm}mm`,
            color: bId.color || '#b91c1c',
            fontFamily: bId.fontFamily || typography.enFont,
            fontSize: `${idPt.toFixed(2)}pt`,
            fontWeight: bId.fontWeight ?? 700,
            lineHeight: 1.15,
            whiteSpace: 'nowrap',
            textAlign: bId.textAlign || 'center',
            letterSpacing: `${bId.letterSpacingPx ?? 0.2}px`,
          }}
        >
          ID : {String(student.studentId || '—').trim() || '—'}
        </DraggableCardBox>

        {/* Portrait Photo inside the black frame */}
        <DraggableCardBox
          boxKey="photo"
          transform={bPhoto}
          interactive={interactive}
          selected={selectedBoxKey === 'photo'}
          previewZoom={previewZoom}
          onSelectBox={onSelectBox}
          onUpdateBox={onUpdateBox}
          resizable
          baseWidthMm={photoW}
          baseHeightMm={photoH}
          style={{
            position: 'absolute',
            left: `${calibration.photoLeftMm}mm`,
            top: `${calibration.photoTopMm}mm`,
            width: `${photoW}mm`,
            height: `${photoH}mm`,
          }}
        >
          <div style={{ width: '100%', height: '100%', overflow: 'hidden' }}>
            <StudentCardPortrait
              student={student}
              photoPosY={effectivePosY}
              hidePlaceholderOnPrint={!printPreprintBackground}
            />
          </div>
        </DraggableCardBox>

        {/* Khmer Full Name */}
        <DraggableCardBox
          boxKey="khName"
          transform={bKh}
          interactive={interactive}
          selected={selectedBoxKey === 'khName'}
          previewZoom={previewZoom}
          onSelectBox={onSelectBox}
          onUpdateBox={onUpdateBox}
          style={{
            position: 'absolute',
            left: '2mm',
            right: '2mm',
            top: `${calibration.nameTopMm}mm`,
            color: bKh.color || '#1e3a8a',
            fontFamily: bKh.fontFamily || typography.khNameFont,
            fontSize: `${khNamePt.toFixed(2)}pt`,
            fontWeight: bKh.fontWeight ?? 700,
            lineHeight: 1.36,
            letterSpacing: `${bKh.letterSpacingPx ?? typography.nameLetterSpacingPx}px`,
            textAlign: bKh.textAlign || 'center',
            whiteSpace: 'nowrap',
            overflowX: 'hidden',
            overflowY: 'visible',
            textOverflow: 'ellipsis',
          }}
        >
          {khName}
        </DraggableCardBox>

        {/* English Name */}
        {enName && (
          <DraggableCardBox
            boxKey="enName"
            transform={bEn}
            interactive={interactive}
            selected={selectedBoxKey === 'enName'}
            previewZoom={previewZoom}
            onSelectBox={onSelectBox}
            onUpdateBox={onUpdateBox}
            style={{
              position: 'absolute',
              left: '2mm',
              right: '2mm',
              top: `${engTopMm.toFixed(2)}mm`,
              color: bEn.color || '#b91c1c',
              fontFamily: bEn.fontFamily || typography.enFont,
              fontSize: `${enNamePt.toFixed(2)}pt`,
              fontWeight: bEn.fontWeight ?? 700,
              lineHeight: 1.2,
              textAlign: bEn.textAlign || 'center',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              letterSpacing: `${bEn.letterSpacingPx ?? typography.enLetterSpacingPx}px`,
            }}
          >
            {enName}
          </DraggableCardBox>
        )}

        {/* Metadata Box 1: ចំណងជើងព័ត៌មាន (Info Labels + Colons) */}
        <DraggableCardBox
          boxKey="infoLabels"
          transform={bInfoLbl}
          interactive={interactive}
          selected={selectedBoxKey === 'infoLabels'}
          previewZoom={previewZoom}
          onSelectBox={onSelectBox}
          onUpdateBox={onUpdateBox}
          style={{
            position: 'absolute',
            left: `${calibration.infoLeftMm}mm`,
            width: `${infoLabelWidthMm.toFixed(2)}mm`,
            top: `${infoTopMm.toFixed(2)}mm`,
            display: 'flex',
            flexDirection: 'column',
            gap: '0.25mm',
            color: bInfoLbl.color || '#0f172a',
            fontFamily: bInfoLbl.fontFamily || typography.infoFont,
            fontSize: `${infoLblPt.toFixed(2)}pt`,
            fontWeight: bInfoLbl.fontWeight ?? 500,
            letterSpacing: `${bInfoLbl.letterSpacingPx ?? 0}px`,
          }}
        >
          {['ភេទ/ Gender', 'វេនសិក្សា/Shift', 'សុពលភាព/Expired'].map((label) => (
            <div
              key={label}
              style={{
                display: 'flex',
                alignItems: 'baseline',
                justifyContent: 'space-between',
                gap: '0.8mm',
                height: `${typography.infoRowGapMm}mm`,
                lineHeight: 1.25,
              }}
            >
              <span
                style={{
                  flex: 1,
                  whiteSpace: 'nowrap',
                  textAlign: bInfoLbl.textAlign || 'left',
                }}
              >
                {label}
              </span>
              <span style={{ flexShrink: 0 }}>:</span>
            </div>
          ))}
        </DraggableCardBox>

        {/* Metadata Box 2: ទិន្នន័យសិស្ស (Student Values) */}
        <DraggableCardBox
          boxKey="infoValues"
          transform={bInfoVal}
          interactive={interactive}
          selected={selectedBoxKey === 'infoValues'}
          previewZoom={previewZoom}
          onSelectBox={onSelectBox}
          onUpdateBox={onUpdateBox}
          style={{
            position: 'absolute',
            left: `${(calibration.infoLeftMm + infoLabelWidthMm + 0.8).toFixed(2)}mm`,
            right: '1.8mm',
            top: `${infoTopMm.toFixed(2)}mm`,
            display: 'flex',
            flexDirection: 'column',
            gap: '0.25mm',
            color: bInfoVal.color || '#0f172a',
            fontFamily: bInfoVal.fontFamily || typography.infoFont,
            fontSize: `${infoValPt.toFixed(2)}pt`,
            fontWeight: bInfoVal.fontWeight ?? 500,
            letterSpacing: `${bInfoVal.letterSpacingPx ?? 0}px`,
          }}
        >
          {[
            formatBilingualGender(student.gender),
            formatBilingualShift(student.shift),
            expiryDate || '—',
          ].map((val, idx) => (
            <div
              key={idx}
              style={{
                height: `${typography.infoRowGapMm}mm`,
                lineHeight: 1.25,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                textAlign: bInfoVal.textAlign || 'left',
              }}
            >
              {val}
            </div>
          ))}
        </DraggableCardBox>
      </div>
    </div>
  );
}

/* ============================================================================
 * Mode 2: 5 Modern Full-Graphic Double-Sided Card Designs (Front + Back)
 * ============================================================================ */

interface CardThemeVisuals {
  cardBg: string;
  headerTextKh: string;
  headerTextEn: string;
  idBg: string;
  idText: string;
  idBorder: string;
  photoBorder: string;
  photoShadow: string;
  khNameColor: string;
  enNameColor: string;
  classPillBg: string;
  classPillText: string;
  classPillBorder: string;
  infoPanelBg: string;
  infoPanelBorder: string;
  infoLabelColor: string;
  infoValueColor: string;
  dividerColor: string;
  footerBg: string;
  footerText: string;
  footerBorderTop: string;
  backBg: string;
  backHeadingColor: string;
  backTextColor: string;
  backQrBorder: string;
  backCurriculumBg: string;
  backCurriculumBorder: string;
  accentHex: string;
}

const THEME_VISUALS: Record<ModernCardDesignId, CardThemeVisuals> = {
  'royal-wave': {
    cardBg: '#ffffff',
    headerTextKh: '#ffffff',
    headerTextEn: '#fde68a',
    idBg: 'linear-gradient(135deg, #1e3a8a 0%, #2563eb 100%)',
    idText: '#ffffff',
    idBorder: '#93c5fd',
    photoBorder: '0.65mm solid #1e3a8a',
    photoShadow: '0 2.5mm 5mm rgba(30, 58, 138, 0.22)',
    khNameColor: '#1e3a8a',
    enNameColor: '#be123c',
    classPillBg: '#eff6ff',
    classPillText: '#1d4ed8',
    classPillBorder: '#bfdbfe',
    infoPanelBg: 'rgba(248, 250, 252, 0.92)',
    infoPanelBorder: '#e2e8f0',
    infoLabelColor: '#334155',
    infoValueColor: '#0f172a',
    dividerColor: '#f59e0b',
    footerBg: 'linear-gradient(135deg, #172554 0%, #1e40af 100%)',
    footerText: '#ffffff',
    footerBorderTop: '0.6mm solid #f59e0b',
    backBg: 'linear-gradient(180deg, #f8fafc 0%, #ffffff 60%, #eff6ff 100%)',
    backHeadingColor: '#b91c1c',
    backTextColor: '#0f172a',
    backQrBorder: '#2563eb',
    backCurriculumBg: 'rgba(255, 255, 255, 0.88)',
    backCurriculumBorder: '#dbeafe',
    accentHex: '#2563eb',
  },
  'emerald-tech': {
    cardBg: '#f9fffd',
    headerTextKh: '#ffffff',
    headerTextEn: '#a7f3d0',
    idBg: 'linear-gradient(135deg, #065f46 0%, #0d9488 100%)',
    idText: '#ffffff',
    idBorder: '#5eead4',
    photoBorder: '0.65mm solid #0d9488',
    photoShadow: '0 2.5mm 5mm rgba(13, 148, 136, 0.2)',
    khNameColor: '#064e3b',
    enNameColor: '#0f766e',
    classPillBg: '#ecfdf5',
    classPillText: '#047857',
    classPillBorder: '#a7f3d0',
    infoPanelBg: '#ffffff',
    infoPanelBorder: '#99f6e4',
    infoLabelColor: '#115e59',
    infoValueColor: '#0f172a',
    dividerColor: '#14b8a6',
    footerBg: 'linear-gradient(135deg, #064e3b 0%, #0f766e 100%)',
    footerText: '#ecfdf5',
    footerBorderTop: '0.6mm solid #34d399',
    backBg: 'linear-gradient(180deg, #f0fdf4 0%, #ffffff 58%, #ecfeff 100%)',
    backHeadingColor: '#047857',
    backTextColor: '#0f172a',
    backQrBorder: '#0d9488',
    backCurriculumBg: 'rgba(255, 255, 255, 0.9)',
    backCurriculumBorder: '#a7f3d0',
    accentHex: '#0d9488',
  },
  'midnight-gold': {
    cardBg: 'linear-gradient(180deg, #0b1120 0%, #111827 55%, #1e293b 100%)',
    headerTextKh: '#f8fafc',
    headerTextEn: '#fbbf24',
    idBg: 'linear-gradient(135deg, #b45309 0%, #eab308 100%)',
    idText: '#0f172a',
    idBorder: '#fef08a',
    photoBorder: '0.7mm solid #eab308',
    photoShadow: '0 2.5mm 6mm rgba(234, 179, 8, 0.28)',
    khNameColor: '#ffffff',
    enNameColor: '#fbbf24',
    classPillBg: 'rgba(251, 191, 36, 0.14)',
    classPillText: '#fde68a',
    classPillBorder: 'rgba(251, 191, 36, 0.45)',
    infoPanelBg: 'rgba(15, 23, 42, 0.72)',
    infoPanelBorder: 'rgba(251, 191, 36, 0.35)',
    infoLabelColor: '#cbd5e1',
    infoValueColor: '#f8fafc',
    dividerColor: '#eab308',
    footerBg: 'linear-gradient(135deg, #020617 0%, #0f172a 100%)',
    footerText: '#f8fafc',
    footerBorderTop: '0.6mm solid #eab308',
    backBg: 'linear-gradient(180deg, #0b1120 0%, #172033 100%)',
    backHeadingColor: '#fbbf24',
    backTextColor: '#e2e8f0',
    backQrBorder: '#eab308',
    backCurriculumBg: 'rgba(30, 41, 59, 0.68)',
    backCurriculumBorder: 'rgba(251, 191, 36, 0.3)',
    accentHex: '#eab308',
  },
  'sunset-coral': {
    cardBg: '#fffaff',
    headerTextKh: '#ffffff',
    headerTextEn: '#fbcfe8',
    idBg: 'linear-gradient(135deg, #6d28d9 0%, #e11d48 100%)',
    idText: '#ffffff',
    idBorder: '#fda4af',
    photoBorder: '0.65mm solid #7c3aed',
    photoShadow: '0 2.5mm 5mm rgba(124, 58, 237, 0.22)',
    khNameColor: '#4c1d95',
    enNameColor: '#e11d48',
    classPillBg: '#fdf2f8',
    classPillText: '#be185d',
    classPillBorder: '#fbcfe8',
    infoPanelBg: '#ffffff',
    infoPanelBorder: '#f3e8ff',
    infoLabelColor: '#4c1d95',
    infoValueColor: '#1e1b4b',
    dividerColor: '#f43f5e',
    footerBg: 'linear-gradient(135deg, #4c1d95 0%, #be123c 100%)',
    footerText: '#ffffff',
    footerBorderTop: '0.6mm solid #fb7185',
    backBg: 'linear-gradient(180deg, #fdf4ff 0%, #ffffff 58%, #fff1f2 100%)',
    backHeadingColor: '#be123c',
    backTextColor: '#1e1b4b',
    backQrBorder: '#7c3aed',
    backCurriculumBg: 'rgba(255, 255, 255, 0.9)',
    backCurriculumBorder: '#e9d5ff',
    accentHex: '#7c3aed',
  },
  'minimal-sky': {
    cardBg: '#ffffff',
    headerTextKh: '#0369a1',
    headerTextEn: '#0284c7',
    idBg: '#e0f2fe',
    idText: '#0369a1',
    idBorder: '#7dd3fc',
    photoBorder: '0.65mm solid #0ea5e9',
    photoShadow: '0 2mm 4.5mm rgba(2, 132, 199, 0.16)',
    khNameColor: '#0f172a',
    enNameColor: '#0284c7',
    classPillBg: '#f0f9ff',
    classPillText: '#0369a1',
    classPillBorder: '#bae6fd',
    infoPanelBg: '#f0f9ff',
    infoPanelBorder: '#bae6fd',
    infoLabelColor: '#334155',
    infoValueColor: '#0c4a6e',
    dividerColor: '#38bdf8',
    footerBg: 'linear-gradient(135deg, #0369a1 0%, #0284c7 100%)',
    footerText: '#ffffff',
    footerBorderTop: '0.6mm solid #7dd3fc',
    backBg: '#ffffff',
    backHeadingColor: '#0369a1',
    backTextColor: '#0f172a',
    backQrBorder: '#0ea5e9',
    backCurriculumBg: '#f8fafc',
    backCurriculumBorder: '#e2e8f0',
    accentHex: '#0284c7',
  },
};

function FrontArtworkLayer({ designId }: { designId: ModernCardDesignId }) {
  const uid = React.useId().replace(/:/g, '');
  const rwGradId = `rw-grad-${uid}`;
  const etGradId = `et-grad-${uid}`;
  const mgGoldId = `mg-gold-${uid}`;
  const scGradId = `sc-grad-${uid}`;

  if (designId === 'royal-wave') {
    return (
      <svg
        viewBox="0 0 300 412"
        preserveAspectRatio="none"
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }}
      >
        <defs>
          <linearGradient id={rwGradId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#0f172a" />
            <stop offset="55%" stopColor="#1e3a8a" />
            <stop offset="100%" stopColor="#2563eb" />
          </linearGradient>
        </defs>
        <path d="M0,0 L300,0 L300,92 C230,115 110,72 0,104 Z" fill={`url(#${rwGradId})`} />
        <path
          d="M0,104 C110,72 230,115 300,92 L300,98 C230,122 110,79 0,110 Z"
          fill="#f59e0b"
        />
        <circle cx="272" cy="186" r="56" fill="none" stroke="#dbeafe" strokeWidth="1.5" strokeDasharray="3 4" />
        <circle cx="28" cy="212" r="42" fill="#eff6ff" opacity="0.65" />
      </svg>
    );
  }

  if (designId === 'emerald-tech') {
    return (
      <svg
        viewBox="0 0 300 412"
        preserveAspectRatio="none"
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }}
      >
        <defs>
          <linearGradient id={etGradId} x1="0" y1="0" x2="1" y2="0.8">
            <stop offset="0%" stopColor="#064e3b" />
            <stop offset="60%" stopColor="#047857" />
            <stop offset="100%" stopColor="#0d9488" />
          </linearGradient>
        </defs>
        <polygon points="0,0 300,0 300,88 180,106 0,84" fill={`url(#${etGradId})`} />
        <polygon points="0,84 180,106 300,88 300,93 180,112 0,89" fill="#34d399" />
        <polygon points="245,130 295,158 295,215 245,243 195,215 195,158" fill="#d1fae5" opacity="0.4" />
        <circle cx="34" cy="182" r="24" fill="#ccfbf1" opacity="0.5" />
      </svg>
    );
  }

  if (designId === 'midnight-gold') {
    return (
      <svg
        viewBox="0 0 300 412"
        preserveAspectRatio="none"
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }}
      >
        <defs>
          <linearGradient id={mgGoldId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#f59e0b" />
            <stop offset="50%" stopColor="#fef08a" />
            <stop offset="100%" stopColor="#b45309" />
          </linearGradient>
        </defs>
        <rect x="6" y="6" width="288" height="400" rx="10" fill="none" stroke={`url(#${mgGoldId})`} strokeWidth="1.2" opacity="0.55" />
        <path d="M0,0 L300,0 L300,84 Q150,110 0,84 Z" fill="#020617" />
        <path d="M0,84 Q150,110 300,84" fill="none" stroke={`url(#${mgGoldId})`} strokeWidth="2.5" />
        <circle cx="150" cy="148" r="64" fill="#fbbf24" opacity="0.06" />
      </svg>
    );
  }

  if (designId === 'sunset-coral') {
    return (
      <svg
        viewBox="0 0 300 412"
        preserveAspectRatio="none"
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }}
      >
        <defs>
          <linearGradient id={scGradId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#3b0764" />
            <stop offset="50%" stopColor="#6d28d9" />
            <stop offset="100%" stopColor="#e11d48" />
          </linearGradient>
        </defs>
        <path d="M0,0 L300,0 L300,96 Q205,72 130,96 Q60,118 0,90 Z" fill={`url(#${scGradId})`} />
        <circle cx="268" cy="170" r="36" fill="#ffe4e6" opacity="0.65" />
        <circle cx="32" cy="154" r="22" fill="#f3e8ff" opacity="0.8" />
      </svg>
    );
  }

  // minimal-sky
  return (
    <svg
      viewBox="0 0 300 412"
      preserveAspectRatio="none"
      style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }}
    >
      <rect x="0" y="0" width="300" height="8" fill="#0284c7" />
      <rect x="0" y="8" width="90" height="4" fill="#38bdf8" />
      <circle cx="272" cy="48" r="38" fill="#e0f2fe" opacity="0.8" />
      <circle cx="24" cy="176" r="26" fill="#f0f9ff" />
      <line x1="16" y1="86" x2="284" y2="86" stroke="#bae6fd" strokeWidth="1.5" />
    </svg>
  );
}

function BackArtworkLayer({ designId }: { designId: ModernCardDesignId }) {
  const accent =
    designId === 'royal-wave'
      ? '#bfdbfe'
      : designId === 'emerald-tech'
      ? '#a7f3d0'
      : designId === 'midnight-gold'
      ? '#eab308'
      : designId === 'sunset-coral'
      ? '#f5d0fe'
      : '#bae6fd';
  const strokeOpacity = designId === 'midnight-gold' ? 0.16 : 0.45;

  return (
    <svg
      viewBox="0 0 300 412"
      preserveAspectRatio="none"
      style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }}
    >
      {[42, 58, 74, 90, 106].map((r) => (
        <circle
          key={r}
          cx="18"
          cy="18"
          r={r}
          fill="none"
          stroke={accent}
          strokeWidth="1.2"
          opacity={strokeOpacity}
        />
      ))}
      <circle cx="276" cy="148" r="46" fill={accent} opacity={designId === 'midnight-gold' ? 0.06 : 0.18} />
    </svg>
  );
}

export function ModernIdCardFront({
  student,
  designId,
  widthMm,
  heightMm,
  expiryDate,
  content,
  typography = DEFAULT_CARD_TYPOGRAPHY,
  logoSrc,
  photoPosY = 20,
  showClassBadge = true,
  boxesLayout = DEFAULT_CARD_BOXES_LAYOUT,
  interactive = false,
  selectedBoxKey = null,
  previewZoom = 1,
  onSelectBox,
  onUpdateBox,
}: {
  student: StudentCardData;
  designId: ModernCardDesignId;
  widthMm: number;
  heightMm: number;
  expiryDate: string;
  content: StudentCardBackContent;
  typography?: StudentCardTypographyConfig;
  logoSrc?: string;
  photoPosY?: number;
  showClassBadge?: boolean;
} & InteractiveCardBoxCallbacks) {
  const theme = THEME_VISUALS[designId] || THEME_VISUALS['royal-wave'];
  const khName = String(student.fullName || '').trim() || '—';
  const enName = String(student.englishName || '').trim().toUpperCase();

  const bId = boxesLayout.id || DEFAULT_CARD_BOXES_LAYOUT.id;
  const bPhoto = boxesLayout.photo || DEFAULT_CARD_BOXES_LAYOUT.photo;
  const bKh = boxesLayout.khName || DEFAULT_CARD_BOXES_LAYOUT.khName;
  const bEn = boxesLayout.enName || DEFAULT_CARD_BOXES_LAYOUT.enName;
  const bClass = boxesLayout.classBadge || DEFAULT_CARD_BOXES_LAYOUT.classBadge;
  const bInfoLbl = boxesLayout.infoLabels || DEFAULT_CARD_BOXES_LAYOUT.infoLabels;
  const bInfoVal = boxesLayout.infoValues || DEFAULT_CARD_BOXES_LAYOUT.infoValues;

  const sw = widthMm / 56;
  const sh = heightMm / 87;
  const sf = Math.min(sw, sh);

  const baseKhPt = bKh.fontSizePt ?? typography.khNameFontPt * 0.86;
  const baseEnPt = bEn.fontSizePt ?? typography.enNameFontPt * 0.88;
  const khNamePt = computeAutoNameFontPt(
    khName,
    baseKhPt,
    16,
    Math.max(7.0, baseKhPt * 0.56)
  );
  const enNamePt = computeAutoNameFontPt(
    enName,
    baseEnPt,
    20,
    Math.max(5.0, baseEnPt * 0.62)
  );
  const idPt = bId.fontSizePt ?? typography.idFontPt * 0.9;
  const infoLblPt = bInfoLbl.fontSizePt ?? typography.infoFontPt * 0.88;
  const infoValPt = bInfoVal.fontSizePt ?? typography.infoFontPt * 0.88;
  const photoW = bPhoto.widthMm ?? Math.round(15.6 * sw * 10) / 10;
  const photoH = bPhoto.heightMm ?? Math.round(19.6 * sh * 10) / 10;
  const khToEnMarginMm = Math.max(0, (typography.nameToEngGapMm - 6.6) * 0.45);
  const infoTopMarginMm = Math.max(0.3, (typography.engToInfoGapMm - 4.0) * 0.45);
  const infoRowGapMmInner = Math.max(0.18, (typography.infoRowGapMm - 3.8) * 0.5);
  const effectiveLogo = logoSrc || '/bsis_logo.png';

  return (
    <div
      className="student-id-card-root"
      style={{
        position: 'relative',
        width: `${widthMm}mm`,
        height: `${heightMm}mm`,
        background: theme.cardBg,
        overflow: 'hidden',
        boxSizing: 'border-box',
        display: 'flex',
        flexDirection: 'column',
        WebkitPrintColorAdjust: 'exact',
        printColorAdjust: 'exact',
      }}
    >
      <FrontArtworkLayer designId={designId} />

      {/* Header Band */}
      <div
        style={{
          position: 'relative',
          zIndex: 2,
          padding: `${(2.0 * sh).toFixed(2)}mm ${(2.2 * sw).toFixed(2)}mm ${(1.0 * sh).toFixed(2)}mm ${(2.2 * sw).toFixed(2)}mm`,
          display: 'flex',
          alignItems: 'center',
          gap: `${(1.6 * sw).toFixed(2)}mm`,
          height: `${(14.2 * sh).toFixed(2)}mm`,
          flexShrink: 0,
        }}
      >
        <div
          style={{
            width: `${(9.8 * sf).toFixed(2)}mm`,
            height: `${(9.8 * sf).toFixed(2)}mm`,
            borderRadius: '999px',
            background: '#ffffff',
            padding: `${(0.4 * sf).toFixed(2)}mm`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: '0 1mm 2.5mm rgba(0,0,0,0.18)',
            flexShrink: 0,
          }}
        >
          <img
            src={effectiveLogo}
            alt="School Logo"
            crossOrigin="anonymous"
            onError={(e) => {
              const img = e.currentTarget;
              if (!img.dataset.fallback) {
                img.dataset.fallback = '1';
                img.src = '/bsis_logo.png';
              }
            }}
            style={{ width: '100%', height: '100%', objectFit: 'contain', borderRadius: '999px' }}
          />
        </div>

        <div style={{ minWidth: 0, flex: 1 }}>
          <div
            style={{
              fontFamily: typography.infoFont,
              fontSize: `${(6.9 * sf).toFixed(2)}pt`,
              fontWeight: 700,
              color: theme.headerTextKh,
              lineHeight: 1.24,
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            {content.schoolNameKh}
          </div>
          <div
            style={{
              fontFamily: typography.enFont,
              fontSize: `${(4.4 * sf).toFixed(2)}pt`,
              fontWeight: 700,
              color: theme.headerTextEn,
              lineHeight: 1.15,
              letterSpacing: '0.03em',
              marginTop: `${(0.3 * sh).toFixed(2)}mm`,
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            {content.schoolNameEn}
          </div>
          <div
            style={{
              fontFamily: typography.enFont,
              fontSize: `${(3.8 * sf).toFixed(2)}pt`,
              fontWeight: 700,
              color: theme.headerTextEn,
              opacity: 0.9,
              letterSpacing: '0.12em',
              marginTop: `${(0.35 * sh).toFixed(2)}mm`,
            }}
          >
            STUDENT ID CARD
          </div>
        </div>
      </div>

      {/* Center Body: ID Badge + Photo + Student Name + Metadata */}
      <div
        style={{
          position: 'relative',
          zIndex: 2,
          flex: 1,
          minHeight: 0,
          padding: `${(0.6 * sh).toFixed(2)}mm ${(2.4 * sw).toFixed(2)}mm ${(1.0 * sh).toFixed(2)}mm ${(2.4 * sw).toFixed(2)}mm`,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
        }}
      >
        {/* ID Pill */}
        <DraggableCardBox
          boxKey="id"
          transform={bId}
          interactive={interactive}
          selected={selectedBoxKey === 'id'}
          previewZoom={previewZoom}
          onSelectBox={onSelectBox}
          onUpdateBox={onUpdateBox}
          style={{
            position: 'relative',
            marginBottom: `${(1.0 * sh).toFixed(2)}mm`,
          }}
        >
          <div
            style={{
              background: theme.idBg,
              color: bId.color || theme.idText,
              border: `0.3mm solid ${theme.idBorder}`,
              borderRadius: '999px',
              padding: `${(0.35 * sh).toFixed(2)}mm ${(2.6 * sw).toFixed(2)}mm`,
              fontFamily: bId.fontFamily || typography.enFont,
              fontSize: `${idPt.toFixed(2)}pt`,
              fontWeight: bId.fontWeight ?? 700,
              letterSpacing: `${bId.letterSpacingPx ?? 0.3}px`,
              lineHeight: 1.15,
              boxShadow: '0 0.8mm 2mm rgba(0,0,0,0.12)',
              textAlign: bId.textAlign || 'center',
            }}
          >
            ID : {String(student.studentId || '—').trim() || '—'}
          </div>
        </DraggableCardBox>

        {/* Portrait Photo Frame */}
        <DraggableCardBox
          boxKey="photo"
          transform={bPhoto}
          interactive={interactive}
          selected={selectedBoxKey === 'photo'}
          previewZoom={previewZoom}
          onSelectBox={onSelectBox}
          onUpdateBox={onUpdateBox}
          resizable
          baseWidthMm={photoW}
          baseHeightMm={photoH}
          style={{
            position: 'relative',
            width: `${photoW}mm`,
            height: `${photoH}mm`,
            flexShrink: 0,
          }}
        >
          <div
            style={{
              width: '100%',
              height: '100%',
              borderRadius: `${(2.0 * sf).toFixed(2)}mm`,
              border: theme.photoBorder,
              boxShadow: theme.photoShadow,
              overflow: 'hidden',
              background: '#f1f5f9',
            }}
          >
            <StudentCardPortrait student={student} photoPosY={photoPosY} />
          </div>
        </DraggableCardBox>

        {/* Khmer Name */}
        <DraggableCardBox
          boxKey="khName"
          transform={bKh}
          interactive={interactive}
          selected={selectedBoxKey === 'khName'}
          previewZoom={previewZoom}
          onSelectBox={onSelectBox}
          onUpdateBox={onUpdateBox}
          style={{
            position: 'relative',
            width: '100%',
            marginTop: `${(1.0 * sh).toFixed(2)}mm`,
            textAlign: bKh.textAlign || 'center',
            fontFamily: bKh.fontFamily || typography.khNameFont,
            fontSize: `${khNamePt.toFixed(2)}pt`,
            fontWeight: bKh.fontWeight ?? 700,
            color: bKh.color || theme.khNameColor,
            lineHeight: 1.32,
            letterSpacing: `${bKh.letterSpacingPx ?? typography.nameLetterSpacingPx}px`,
            whiteSpace: 'nowrap',
            overflowX: 'hidden',
            overflowY: 'visible',
            textOverflow: 'ellipsis',
          }}
        >
          {khName}
        </DraggableCardBox>

        {/* English Name */}
        {enName && (
          <DraggableCardBox
            boxKey="enName"
            transform={bEn}
            interactive={interactive}
            selected={selectedBoxKey === 'enName'}
            previewZoom={previewZoom}
            onSelectBox={onSelectBox}
            onUpdateBox={onUpdateBox}
            style={{
              position: 'relative',
              width: '100%',
              marginTop: `${khToEnMarginMm.toFixed(2)}mm`,
              textAlign: bEn.textAlign || 'center',
              fontFamily: bEn.fontFamily || typography.enFont,
              fontSize: `${enNamePt.toFixed(2)}pt`,
              fontWeight: bEn.fontWeight ?? 700,
              color: bEn.color || theme.enNameColor,
              lineHeight: 1.18,
              letterSpacing: `${bEn.letterSpacingPx ?? typography.enLetterSpacingPx}px`,
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            {enName}
          </DraggableCardBox>
        )}

        {/* Optional Class / Level Badge */}
        {showClassBadge && (student.className || student.level) && (
          <DraggableCardBox
            boxKey="classBadge"
            transform={bClass}
            interactive={interactive}
            selected={selectedBoxKey === 'classBadge'}
            previewZoom={previewZoom}
            onSelectBox={onSelectBox}
            onUpdateBox={onUpdateBox}
            style={{
              position: 'relative',
              marginTop: `${(0.6 * sh).toFixed(2)}mm`,
              maxWidth: '100%',
            }}
          >
            <div
              style={{
                padding: `${(0.25 * sh).toFixed(2)}mm ${(2.0 * sw).toFixed(2)}mm`,
                borderRadius: '999px',
                background: theme.classPillBg,
                color: bClass.color || theme.classPillText,
                border: `0.25mm solid ${theme.classPillBorder}`,
                fontFamily: bClass.fontFamily || typography.infoFont,
                fontSize: `${(bClass.fontSizePt ?? 5.1 * sf).toFixed(2)}pt`,
                fontWeight: bClass.fontWeight ?? 600,
                lineHeight: 1.24,
                maxWidth: '100%',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                textAlign: bClass.textAlign || 'center',
              }}
            >
              {student.className ? `ថ្នាក់៖ ${student.className}` : ''}
              {student.className && student.level ? ' • ' : ''}
              {student.level || ''}
            </div>
          </DraggableCardBox>
        )}

        {/* Metadata Info Panel with Split Independent Labels & Student Data Boxes */}
        <div
          style={{
            width: '100%',
            marginTop: 'auto',
            paddingTop: `${infoTopMarginMm.toFixed(2)}mm`,
          }}
        >
          <div
            style={{
              width: '100%',
              marginBottom: '0.4mm',
              padding: `${(1.0 * sh).toFixed(2)}mm ${(1.6 * sw).toFixed(2)}mm`,
              borderRadius: `${(1.8 * sf).toFixed(2)}mm`,
              background: theme.infoPanelBg,
              border: `0.25mm solid ${theme.infoPanelBorder}`,
              display: 'grid',
              gridTemplateColumns: `${(21.2 * sw).toFixed(2)}mm minmax(0, 1fr)`,
              columnGap: `${(0.9 * sw).toFixed(2)}mm`,
              alignItems: 'start',
            }}
          >
            {/* Box 1: ចំណងជើងព័ត៌មាន */}
            <DraggableCardBox
              boxKey="infoLabels"
              transform={bInfoLbl}
              interactive={interactive}
              selected={selectedBoxKey === 'infoLabels'}
              previewZoom={previewZoom}
              onSelectBox={onSelectBox}
              onUpdateBox={onUpdateBox}
              style={{
                position: 'relative',
                display: 'flex',
                flexDirection: 'column',
                gap: `${infoRowGapMmInner.toFixed(2)}mm`,
                fontFamily: bInfoLbl.fontFamily || typography.infoFont,
                fontSize: `${infoLblPt.toFixed(2)}pt`,
                fontWeight: bInfoLbl.fontWeight ?? 500,
                color: bInfoLbl.color || theme.infoLabelColor,
                letterSpacing: `${bInfoLbl.letterSpacingPx ?? 0}px`,
              }}
            >
              {['ភេទ/ Gender', 'វេនសិក្សា/Shift', 'សុពលភាព/Expired'].map((label) => (
                <div
                  key={label}
                  style={{
                    display: 'flex',
                    alignItems: 'baseline',
                    justifyContent: 'space-between',
                    gap: '0.5mm',
                    lineHeight: 1.25,
                  }}
                >
                  <span
                    style={{
                      flex: 1,
                      whiteSpace: 'nowrap',
                      textAlign: bInfoLbl.textAlign || 'left',
                    }}
                  >
                    {label}
                  </span>
                  <span style={{ flexShrink: 0 }}>:</span>
                </div>
              ))}
            </DraggableCardBox>

            {/* Box 2: ទិន្នន័យសិស្ស */}
            <DraggableCardBox
              boxKey="infoValues"
              transform={bInfoVal}
              interactive={interactive}
              selected={selectedBoxKey === 'infoValues'}
              previewZoom={previewZoom}
              onSelectBox={onSelectBox}
              onUpdateBox={onUpdateBox}
              style={{
                position: 'relative',
                minWidth: 0,
                display: 'flex',
                flexDirection: 'column',
                gap: `${infoRowGapMmInner.toFixed(2)}mm`,
                fontFamily: bInfoVal.fontFamily || typography.infoFont,
                fontSize: `${infoValPt.toFixed(2)}pt`,
                fontWeight: bInfoVal.fontWeight ?? 500,
                color: bInfoVal.color || theme.infoValueColor,
                letterSpacing: `${bInfoVal.letterSpacingPx ?? 0}px`,
              }}
            >
              {[
                formatBilingualGender(student.gender),
                formatBilingualShift(student.shift),
                expiryDate || '—',
              ].map((val, idx) => (
                <div
                  key={idx}
                  style={{
                    lineHeight: 1.25,
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    textAlign: bInfoVal.textAlign || 'left',
                  }}
                >
                  {val}
                </div>
              ))}
            </DraggableCardBox>
          </div>
        </div>
      </div>

      {/* Bottom Contact Footer */}
      <div
        style={{
          position: 'relative',
          zIndex: 2,
          background: theme.footerBg,
          color: theme.footerText,
          borderTop: theme.footerBorderTop,
          padding: `${(1.1 * sh).toFixed(2)}mm ${(2.2 * sw).toFixed(2)}mm`,
          height: `${(9.6 * sh).toFixed(2)}mm`,
          flexShrink: 0,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          gap: `${(0.45 * sh).toFixed(2)}mm`,
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: `${(1.0 * sw).toFixed(2)}mm`,
            fontFamily: typography.infoFont,
            fontSize: `${(4.3 * sf).toFixed(2)}pt`,
            fontWeight: 500,
            lineHeight: 1.2,
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          <svg
            width={Math.max(5, Math.round(6.5 * sf))}
            height={Math.max(5, Math.round(6.5 * sf))}
            viewBox="0 0 24 24"
            fill="currentColor"
            style={{ flexShrink: 0 }}
          >
            <path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5A2.5 2.5 0 1 1 12 6a2.5 2.5 0 0 1 0 5.5z" />
          </svg>
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {content.frontAddress}
          </span>
        </div>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: `${(1.0 * sw).toFixed(2)}mm`,
            fontFamily: typography.enFont,
            fontSize: `${(5.0 * sf).toFixed(2)}pt`,
            fontWeight: 700,
            lineHeight: 1.15,
          }}
        >
          <svg
            width={Math.max(5, Math.round(6.5 * sf))}
            height={Math.max(5, Math.round(6.5 * sf))}
            viewBox="0 0 24 24"
            fill="currentColor"
            style={{ flexShrink: 0 }}
          >
            <path d="M6.62 10.79a15.05 15.05 0 0 0 6.59 6.59l2.2-2.2a1 1 0 0 1 1.01-.24c1.12.37 2.33.57 3.58.57a1 1 0 0 1 1 1V20a1 1 0 0 1-1 1C10.61 21 3 13.39 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.46.57 3.59a1 1 0 0 1-.25 1l-2.2 2.2z" />
          </svg>
          <span>{content.frontPhones}</span>
        </div>
      </div>
    </div>
  );
}

export function ModernIdCardBack({
  designId,
  widthMm,
  heightMm,
  content,
  typography = DEFAULT_CARD_TYPOGRAPHY,
  logoSrc,
  boxesLayout = DEFAULT_CARD_BOXES_LAYOUT,
  interactive = false,
  selectedBoxKey = null,
  previewZoom = 1,
  onSelectBox,
  onUpdateBox,
}: {
  designId: ModernCardDesignId;
  widthMm: number;
  heightMm: number;
  content: StudentCardBackContent;
  typography?: StudentCardTypographyConfig;
  logoSrc?: string;
} & InteractiveCardBoxCallbacks) {
  const sw = widthMm / 56;
  const sh = heightMm / 87;
  const sf = Math.min(sw, sh);
  const iconPx = Math.max(5, Math.round(6.5 * sf));

  const theme = THEME_VISUALS[designId] || THEME_VISUALS['royal-wave'];
  const effectiveLogo = logoSrc || '/bsis_logo.png';
  const qrSrc = resolveCardQrImageSrc(content.qrImageUrl);
  const lines = content.curriculumLines.filter((line) => line.trim().length > 0);
  const bCurr = boxesLayout.backCurriculum || DEFAULT_CARD_BOXES_LAYOUT.backCurriculum;
  const curriculumFontPt =
    bCurr.fontSizePt ?? ((lines.length >= 8 ? 4.45 : lines.length >= 7 ? 4.7 : 5.0) * sf);

  return (
    <div
      className="student-id-card-root"
      style={{
        position: 'relative',
        width: `${widthMm}mm`,
        height: `${heightMm}mm`,
        background: theme.backBg,
        overflow: 'hidden',
        boxSizing: 'border-box',
        display: 'flex',
        flexDirection: 'column',
        WebkitPrintColorAdjust: 'exact',
        printColorAdjust: 'exact',
      }}
    >
      <BackArtworkLayer designId={designId} />

      {/* Top Section: Centered Large School Emblem + Top-Right QR Code */}
      <div
        style={{
          position: 'relative',
          zIndex: 2,
          padding: `${(2.0 * sh).toFixed(2)}mm ${(2.2 * sw).toFixed(2)}mm ${(1.0 * sh).toFixed(2)}mm ${(2.2 * sw).toFixed(2)}mm`,
          height: `${(22.0 * sh).toFixed(2)}mm`,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
        }}
      >
        <div
          style={{
            width: `${(18.2 * sf).toFixed(2)}mm`,
            height: `${(18.2 * sf).toFixed(2)}mm`,
            borderRadius: '999px',
            background: '#ffffff',
            padding: `${(0.45 * sf).toFixed(2)}mm`,
            boxShadow: '0 1.4mm 3.5mm rgba(0,0,0,0.14)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            marginRight: `${(8.5 * sw).toFixed(2)}mm`,
          }}
        >
          <img
            src={effectiveLogo}
            alt="BSIS Emblem"
            crossOrigin="anonymous"
            onError={(e) => {
              const img = e.currentTarget;
              if (!img.dataset.fallback) {
                img.dataset.fallback = '1';
                img.src = '/bsis_logo.png';
              }
            }}
            style={{ width: '100%', height: '100%', objectFit: 'contain', borderRadius: '999px' }}
          />
        </div>

        {/* Top-Right QR Code Box */}
        <div
          style={{
            position: 'absolute',
            top: `${(2.0 * sh).toFixed(2)}mm`,
            right: `${(2.2 * sw).toFixed(2)}mm`,
            width: `${(13.8 * sf).toFixed(2)}mm`,
            height: `${(13.8 * sf).toFixed(2)}mm`,
            padding: `${(0.55 * sf).toFixed(2)}mm`,
            borderRadius: `${(1.2 * sf).toFixed(2)}mm`,
            background: '#ffffff',
            border: `0.38mm solid ${theme.backQrBorder}`,
            boxShadow: '0 1mm 2.5mm rgba(0,0,0,0.1)',
          }}
        >
          <img
            src={qrSrc}
            alt="School QR"
            crossOrigin="anonymous"
            onError={(e) => {
              const img = e.currentTarget;
              if (!img.dataset.fallback) {
                img.dataset.fallback = '1';
                img.src = '/images/student-card-qr.png';
              }
            }}
            style={{ width: '100%', height: '100%', objectFit: 'contain', display: 'block' }}
          />
        </div>
      </div>

      {/* Middle Section: Curriculum + Partner Logos */}
      <div
        style={{
          position: 'relative',
          zIndex: 2,
          flex: 1,
          minHeight: 0,
          padding: `${(0.4 * sh).toFixed(2)}mm ${(2.2 * sw).toFixed(2)}mm ${(1.1 * sh).toFixed(2)}mm ${(2.2 * sw).toFixed(2)}mm`,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
        }}
      >
        <DraggableCardBox
          boxKey="backCurriculum"
          transform={bCurr}
          interactive={interactive}
          selected={selectedBoxKey === 'backCurriculum'}
          previewZoom={previewZoom}
          onSelectBox={onSelectBox}
          onUpdateBox={onUpdateBox}
          style={{ position: 'relative', width: '100%' }}
        >
          <div
            style={{
              background: theme.backCurriculumBg,
              border: `0.25mm solid ${theme.backCurriculumBorder}`,
              borderRadius: `${(1.8 * sf).toFixed(2)}mm`,
              padding: `${(1.2 * sh).toFixed(2)}mm ${(1.5 * sw).toFixed(2)}mm`,
              textAlign: bCurr.textAlign || 'center',
            }}
          >
            <div
              style={{
                fontFamily: bCurr.fontFamily || typography.infoFont,
                fontSize: `${(6.3 * sf).toFixed(2)}pt`,
                fontWeight: 700,
                color: theme.backHeadingColor,
                lineHeight: 1.25,
                marginBottom: `${(0.55 * sh).toFixed(2)}mm`,
              }}
            >
              {content.curriculumTitle}
            </div>
            <div
              style={{
                fontFamily: bCurr.fontFamily || typography.infoFont,
                fontSize: `${curriculumFontPt.toFixed(2)}pt`,
                fontWeight: bCurr.fontWeight ?? 500,
                color: bCurr.color || theme.backTextColor,
                lineHeight: typography.backLineHeight,
                letterSpacing: `${bCurr.letterSpacingPx ?? 0}px`,
                display: 'flex',
                flexDirection: 'column',
                gap: `${(0.25 * sh).toFixed(2)}mm`,
              }}
            >
              {lines.map((line, idx) => (
                <div key={idx}>{line}</div>
              ))}
            </div>
          </div>
        </DraggableCardBox>

        {/* Partner Logos Strip */}
        {content.showPartnerLogos && (
          <div
            style={{
              marginTop: `${(0.9 * sh).toFixed(2)}mm`,
              background: '#ffffff',
              borderRadius: `${(1.4 * sf).toFixed(2)}mm`,
              padding: `${(0.5 * sh).toFixed(2)}mm ${(1.1 * sw).toFixed(2)}mm`,
              border: '0.22mm solid rgba(148, 163, 184, 0.25)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <img
              src="/images/student-card-partners.png"
              alt="Curriculum Partners"
              style={{
                width: '100%',
                height: 'auto',
                maxHeight: `${(9.2 * sh).toFixed(2)}mm`,
                objectFit: 'contain',
                display: 'block',
              }}
            />
          </div>
        )}
      </div>

      {/* Bottom Footer: 2x2 Contact Grid */}
      <div
        style={{
          position: 'relative',
          zIndex: 2,
          background: theme.footerBg,
          color: theme.footerText,
          borderTop: theme.footerBorderTop,
          padding: `${(1.1 * sh).toFixed(2)}mm ${(2.0 * sw).toFixed(2)}mm`,
          height: `${(9.8 * sh).toFixed(2)}mm`,
          flexShrink: 0,
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          columnGap: `${(1.5 * sw).toFixed(2)}mm`,
          rowGap: `${(0.55 * sh).toFixed(2)}mm`,
          alignContent: 'center',
          fontFamily: typography.enFont,
          fontSize: `${(4.35 * sf).toFixed(2)}pt`,
          fontWeight: 600,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: `${(0.85 * sw).toFixed(2)}mm`, minWidth: 0 }}>
          <svg width={iconPx} height={iconPx} viewBox="0 0 24 24" fill="currentColor" style={{ flexShrink: 0 }}>
            <path d="M20 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 4-8 5-8-5V6l8 5 8-5v2z" />
          </svg>
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {content.email || '—'}
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: `${(0.85 * sw).toFixed(2)}mm`, minWidth: 0 }}>
          <svg width={iconPx} height={iconPx} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" style={{ flexShrink: 0 }}>
            <circle cx="12" cy="12" r="10" />
            <line x1="2" y1="12" x2="22" y2="12" />
            <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
          </svg>
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {content.website || '—'}
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: `${(0.85 * sw).toFixed(2)}mm`, minWidth: 0 }}>
          <svg width={iconPx} height={iconPx} viewBox="0 0 24 24" fill="currentColor" style={{ flexShrink: 0 }}>
            <path d="M21.9 4.2 2.8 11.6c-1.3.5-1.3 1.3-.2 1.6l4.9 1.5 11.4-7.2c.5-.3 1-.1.6.2l-9.2 8.3-.3 5c.5 0 .7-.2 1-.5l2.4-2.3 5 3.7c.9.5 1.6.2 1.8-.8l3.2-15.1c.3-1.4-.5-2-1.5-1.8z" />
          </svg>
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {content.telegram || '—'}
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: `${(0.85 * sw).toFixed(2)}mm`, minWidth: 0 }}>
          <svg width={iconPx} height={iconPx} viewBox="0 0 24 24" fill="currentColor" style={{ flexShrink: 0 }}>
            <path d="M19 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h7v-7h-2.3v-2.8H12V9.1c0-2.3 1.4-3.6 3.5-3.6 1 0 1.9.1 2.1.1v2.5h-1.4c-1.1 0-1.4.5-1.4 1.3v1.8h2.8l-.4 2.8h-2.4v7H19a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2z" />
          </svg>
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {content.facebook || '—'}
          </span>
        </div>
      </div>
    </div>
  );
}

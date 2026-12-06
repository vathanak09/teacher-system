"use client";

import React, { useEffect, useState } from 'react';
import { convertDriveImageLink } from '@/utils/driveLink';
import {
  ModernCardDesignId,
  StudentCardBackContent,
  StudentCardCalibrationConfig,
  StudentCardData,
  computeAutoNameFontPt,
  formatBilingualGender,
  formatBilingualShift,
  resolveCardQrImageSrc,
} from './studentCardTypes';

const KH_FONT_STACK = "'Battambang', 'Kantumruy Pro', 'Noto Sans Khmer', sans-serif";
const EN_FONT_STACK = "'Inter', 'Roboto', 'Segoe UI', Arial, sans-serif";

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
            width: '9.5mm',
            height: '9.5mm',
            borderRadius: '999px',
            background: 'rgba(255, 255, 255, 0.85)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontFamily: EN_FONT_STACK,
            fontWeight: 800,
            fontSize: '10.5pt',
          }}
        >
          {getStudentInitial(student)}
        </div>
        <span style={{ fontSize: '5.5pt', fontWeight: 700, opacity: 0.8, fontFamily: KH_FONT_STACK }}>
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
  expiryDate,
  photoPosY,
  guideOpacity = 1,
  printPreprintBackground = false,
}: {
  student: StudentCardData;
  calibration: StudentCardCalibrationConfig;
  expiryDate: string;
  photoPosY?: number;
  guideOpacity?: number;
  printPreprintBackground?: boolean;
}) {
  const effectivePosY = photoPosY ?? calibration.defaultPhotoPosY;
  const khName = String(student.fullName || '').trim() || '—';
  const enName = String(student.englishName || '').trim().toUpperCase();
  const khNamePt =
    computeAutoNameFontPt(khName, 14.2, 16, 9.6) * calibration.fontScale;
  const enNamePt =
    computeAutoNameFontPt(enName, 9.4, 18, 7.0) * calibration.fontScale;
  const idPt = 8.8 * calibration.fontScale;
  const infoPt = 7.9 * calibration.fontScale;
  const photoCenterX = calibration.photoLeftMm + calibration.photoWidthMm / 2;

  return (
    <div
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
      {guideOpacity < 0.35 && (
        <div
          className="no-print"
          style={{
            position: 'absolute',
            left: `${calibration.photoLeftMm}mm`,
            top: `${calibration.photoTopMm}mm`,
            width: `${calibration.photoWidthMm}mm`,
            height: `${calibration.photoHeightMm}mm`,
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
        <div
          style={{
            position: 'absolute',
            left: `${photoCenterX}mm`,
            top: `${calibration.idTopMm}mm`,
            transform: 'translateX(-50%)',
            color: '#b91c1c',
            fontFamily: EN_FONT_STACK,
            fontSize: `${idPt.toFixed(2)}pt`,
            fontWeight: 800,
            lineHeight: 1.1,
            whiteSpace: 'nowrap',
            textAlign: 'center',
            letterSpacing: '0.01em',
          }}
        >
          ID : {String(student.studentId || '—').trim() || '—'}
        </div>

        {/* Portrait Photo inside the black frame */}
        <div
          style={{
            position: 'absolute',
            left: `${calibration.photoLeftMm}mm`,
            top: `${calibration.photoTopMm}mm`,
            width: `${calibration.photoWidthMm}mm`,
            height: `${calibration.photoHeightMm}mm`,
            overflow: 'hidden',
          }}
        >
          <StudentCardPortrait
            student={student}
            photoPosY={effectivePosY}
            hidePlaceholderOnPrint={!printPreprintBackground}
          />
        </div>

        {/* Khmer Full Name */}
        <div
          style={{
            position: 'absolute',
            left: '2.5mm',
            right: '2.5mm',
            top: `${calibration.nameTopMm}mm`,
            color: '#1e3a8a',
            fontFamily: KH_FONT_STACK,
            fontSize: `${khNamePt.toFixed(2)}pt`,
            fontWeight: 700,
            lineHeight: 1.25,
            textAlign: 'center',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          {khName}
        </div>

        {/* English Name */}
        {enName && (
          <div
            style={{
              position: 'absolute',
              left: '2.5mm',
              right: '2.5mm',
              top: `${calibration.engNameTopMm}mm`,
              color: '#b91c1c',
              fontFamily: EN_FONT_STACK,
              fontSize: `${enNamePt.toFixed(2)}pt`,
              fontWeight: 800,
              lineHeight: 1.2,
              textAlign: 'center',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              letterSpacing: '0.02em',
            }}
          >
            {enName}
          </div>
        )}

        {/* Metadata Rows: Gender / Shift / Expired */}
        <div
          style={{
            position: 'absolute',
            left: `${calibration.infoLeftMm}mm`,
            right: '2mm',
            top: `${calibration.infoTopMm}mm`,
            display: 'flex',
            flexDirection: 'column',
            gap: '0.35mm',
            color: '#0f172a',
            fontFamily: KH_FONT_STACK,
            fontSize: `${infoPt.toFixed(2)}pt`,
            fontWeight: 700,
          }}
        >
          {[
            { label: 'ភេទ/ Gender', value: formatBilingualGender(student.gender) },
            { label: 'វេនសិក្សា/Shift', value: formatBilingualShift(student.shift) },
            { label: 'សុពលភាព/Expired', value: expiryDate || '—' },
          ].map((row) => (
            <div
              key={row.label}
              style={{
                display: 'grid',
                gridTemplateColumns: '26.5mm 2.6mm minmax(0, 1fr)',
                alignItems: 'baseline',
                height: `${calibration.infoRowGapMm}mm`,
                lineHeight: 1.2,
              }}
            >
              <span style={{ whiteSpace: 'nowrap' }}>{row.label}</span>
              <span style={{ textAlign: 'center', fontFamily: EN_FONT_STACK }}>:</span>
              <span
                style={{
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {row.value}
              </span>
            </div>
          ))}
        </div>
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
  logoSrc,
  photoPosY = 20,
  showClassBadge = true,
}: {
  student: StudentCardData;
  designId: ModernCardDesignId;
  widthMm: number;
  heightMm: number;
  expiryDate: string;
  content: StudentCardBackContent;
  logoSrc?: string;
  photoPosY?: number;
  showClassBadge?: boolean;
}) {
  const theme = THEME_VISUALS[designId] || THEME_VISUALS['royal-wave'];
  const khName = String(student.fullName || '').trim() || '—';
  const enName = String(student.englishName || '').trim().toUpperCase();
  const khNamePt = computeAutoNameFontPt(khName, 12.2, 16, 8.8);
  const enNamePt = computeAutoNameFontPt(enName, 8.4, 20, 6.4);
  const effectiveLogo = logoSrc || '/bsis_logo.png';

  return (
    <div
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
          padding: '2.6mm 3mm 1.5mm 3mm',
          display: 'flex',
          alignItems: 'center',
          gap: '2.2mm',
          height: '18mm',
          flexShrink: 0,
        }}
      >
        <div
          style={{
            width: '12.5mm',
            height: '12.5mm',
            borderRadius: '999px',
            background: '#ffffff',
            padding: '0.5mm',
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
              fontFamily: KH_FONT_STACK,
              fontSize: '8.7pt',
              fontWeight: 800,
              color: theme.headerTextKh,
              lineHeight: 1.2,
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            {content.schoolNameKh}
          </div>
          <div
            style={{
              fontFamily: EN_FONT_STACK,
              fontSize: '5.5pt',
              fontWeight: 800,
              color: theme.headerTextEn,
              lineHeight: 1.15,
              letterSpacing: '0.03em',
              marginTop: '0.4mm',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            {content.schoolNameEn}
          </div>
          <div
            style={{
              fontFamily: EN_FONT_STACK,
              fontSize: '4.6pt',
              fontWeight: 700,
              color: theme.headerTextEn,
              opacity: 0.9,
              letterSpacing: '0.14em',
              marginTop: '0.5mm',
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
          padding: '1mm 3.6mm 1.5mm 3.6mm',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
        }}
      >
        {/* ID Pill */}
        <div
          style={{
            background: theme.idBg,
            color: theme.idText,
            border: `0.35mm solid ${theme.idBorder}`,
            borderRadius: '999px',
            padding: '0.45mm 3.4mm',
            fontFamily: EN_FONT_STACK,
            fontSize: '7.6pt',
            fontWeight: 800,
            letterSpacing: '0.04em',
            lineHeight: 1.15,
            marginBottom: '1.6mm',
            boxShadow: '0 0.8mm 2mm rgba(0,0,0,0.12)',
          }}
        >
          ID : {String(student.studentId || '—').trim() || '—'}
        </div>

        {/* Portrait Photo Frame */}
        <div
          style={{
            width: '21.5mm',
            height: '26.5mm',
            borderRadius: '2.6mm',
            border: theme.photoBorder,
            boxShadow: theme.photoShadow,
            overflow: 'hidden',
            background: '#f1f5f9',
            flexShrink: 0,
          }}
        >
          <StudentCardPortrait student={student} photoPosY={photoPosY} />
        </div>

        {/* Khmer Name */}
        <div
          style={{
            width: '100%',
            marginTop: '1.6mm',
            textAlign: 'center',
            fontFamily: KH_FONT_STACK,
            fontSize: `${khNamePt.toFixed(2)}pt`,
            fontWeight: 700,
            color: theme.khNameColor,
            lineHeight: 1.24,
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          {khName}
        </div>

        {/* English Name */}
        {enName && (
          <div
            style={{
              width: '100%',
              marginTop: '0.2mm',
              textAlign: 'center',
              fontFamily: EN_FONT_STACK,
              fontSize: `${enNamePt.toFixed(2)}pt`,
              fontWeight: 800,
              color: theme.enNameColor,
              lineHeight: 1.18,
              letterSpacing: '0.02em',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            {enName}
          </div>
        )}

        {/* Optional Class / Level Badge */}
        {showClassBadge && (student.className || student.level) && (
          <div
            style={{
              marginTop: '0.9mm',
              padding: '0.35mm 2.8mm',
              borderRadius: '999px',
              background: theme.classPillBg,
              color: theme.classPillText,
              border: `0.28mm solid ${theme.classPillBorder}`,
              fontFamily: KH_FONT_STACK,
              fontSize: '6.3pt',
              fontWeight: 700,
              lineHeight: 1.2,
              maxWidth: '100%',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            {student.className ? `ថ្នាក់៖ ${student.className}` : ''}
            {student.className && student.level ? ' • ' : ''}
            {student.level || ''}
          </div>
        )}

        {/* Metadata Info Box */}
        <div
          style={{
            width: '100%',
            marginTop: 'auto',
            marginBottom: '0.6mm',
            padding: '1.4mm 2.2mm',
            borderRadius: '2.2mm',
            background: theme.infoPanelBg,
            border: `0.3mm solid ${theme.infoPanelBorder}`,
            display: 'flex',
            flexDirection: 'column',
            gap: '0.7mm',
            fontFamily: KH_FONT_STACK,
            fontSize: '7.1pt',
            fontWeight: 700,
          }}
        >
          {[
            { label: 'ភេទ/ Gender', value: formatBilingualGender(student.gender) },
            { label: 'វេនសិក្សា/Shift', value: formatBilingualShift(student.shift) },
            { label: 'សុពលភាព/Expired', value: expiryDate || '—' },
          ].map((row) => (
            <div
              key={row.label}
              style={{
                display: 'grid',
                gridTemplateColumns: '24mm 2mm minmax(0, 1fr)',
                alignItems: 'baseline',
                lineHeight: 1.25,
              }}
            >
              <span style={{ color: theme.infoLabelColor, whiteSpace: 'nowrap' }}>{row.label}</span>
              <span style={{ color: theme.infoLabelColor, textAlign: 'center', fontFamily: EN_FONT_STACK }}>
                :
              </span>
              <span
                style={{
                  color: theme.infoValueColor,
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {row.value}
              </span>
            </div>
          ))}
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
          padding: '1.5mm 3mm',
          height: '11.8mm',
          flexShrink: 0,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          gap: '0.65mm',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '1.3mm',
            fontFamily: KH_FONT_STACK,
            fontSize: '5.5pt',
            fontWeight: 600,
            lineHeight: 1.2,
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          <svg width="8" height="8" viewBox="0 0 24 24" fill="currentColor" style={{ flexShrink: 0 }}>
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
            gap: '1.3mm',
            fontFamily: EN_FONT_STACK,
            fontSize: '6.3pt',
            fontWeight: 700,
            lineHeight: 1.15,
          }}
        >
          <svg width="8" height="8" viewBox="0 0 24 24" fill="currentColor" style={{ flexShrink: 0 }}>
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
  logoSrc,
}: {
  designId: ModernCardDesignId;
  widthMm: number;
  heightMm: number;
  content: StudentCardBackContent;
  logoSrc?: string;
}) {
  const theme = THEME_VISUALS[designId] || THEME_VISUALS['royal-wave'];
  const effectiveLogo = logoSrc || '/bsis_logo.png';
  const qrSrc = resolveCardQrImageSrc(content.qrImageUrl);
  const lines = content.curriculumLines.filter((line) => line.trim().length > 0);
  const curriculumFontPt = lines.length >= 8 ? 5.6 : lines.length >= 7 ? 5.95 : 6.35;

  return (
    <div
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
          padding: '2.8mm 3mm 1.5mm 3mm',
          height: '28mm',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
        }}
      >
        <div
          style={{
            width: '23.5mm',
            height: '23.5mm',
            borderRadius: '999px',
            background: '#ffffff',
            padding: '0.6mm',
            boxShadow: '0 1.4mm 3.5mm rgba(0,0,0,0.14)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            marginRight: '10mm',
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
            top: '2.6mm',
            right: '2.8mm',
            width: '16.5mm',
            height: '16.5mm',
            padding: '0.7mm',
            borderRadius: '1.4mm',
            background: '#ffffff',
            border: `0.45mm solid ${theme.backQrBorder}`,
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
          padding: '0.5mm 2.8mm 1.5mm 2.8mm',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
        }}
      >
        <div
          style={{
            background: theme.backCurriculumBg,
            border: `0.3mm solid ${theme.backCurriculumBorder}`,
            borderRadius: '2.2mm',
            padding: '1.6mm 2mm',
            textAlign: 'center',
          }}
        >
          <div
            style={{
              fontFamily: KH_FONT_STACK,
              fontSize: '7.8pt',
              fontWeight: 800,
              color: theme.backHeadingColor,
              lineHeight: 1.25,
              marginBottom: '0.8mm',
            }}
          >
            {content.curriculumTitle}
          </div>
          <div
            style={{
              fontFamily: KH_FONT_STACK,
              fontSize: `${curriculumFontPt}pt`,
              fontWeight: 600,
              color: theme.backTextColor,
              lineHeight: 1.38,
              display: 'flex',
              flexDirection: 'column',
              gap: '0.35mm',
            }}
          >
            {lines.map((line, idx) => (
              <div key={idx}>{line}</div>
            ))}
          </div>
        </div>

        {/* Partner Logos Strip */}
        {content.showPartnerLogos && (
          <div
            style={{
              marginTop: '1.2mm',
              background: '#ffffff',
              borderRadius: '1.6mm',
              padding: '0.7mm 1.5mm',
              border: '0.25mm solid rgba(148, 163, 184, 0.25)',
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
                maxHeight: '11.2mm',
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
          padding: '1.6mm 2.8mm',
          height: '11.8mm',
          flexShrink: 0,
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          columnGap: '2mm',
          rowGap: '0.8mm',
          alignContent: 'center',
          fontFamily: EN_FONT_STACK,
          fontSize: '5.55pt',
          fontWeight: 600,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '1.1mm', minWidth: 0 }}>
          <svg width="8" height="8" viewBox="0 0 24 24" fill="currentColor" style={{ flexShrink: 0 }}>
            <path d="M20 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 4-8 5-8-5V6l8 5 8-5v2z" />
          </svg>
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {content.email || '—'}
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '1.1mm', minWidth: 0 }}>
          <svg width="8" height="8" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" style={{ flexShrink: 0 }}>
            <circle cx="12" cy="12" r="10" />
            <line x1="2" y1="12" x2="22" y2="12" />
            <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
          </svg>
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {content.website || '—'}
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '1.1mm', minWidth: 0 }}>
          <svg width="8" height="8" viewBox="0 0 24 24" fill="currentColor" style={{ flexShrink: 0 }}>
            <path d="M21.9 4.2 2.8 11.6c-1.3.5-1.3 1.3-.2 1.6l4.9 1.5 11.4-7.2c.5-.3 1-.1.6.2l-9.2 8.3-.3 5c.5 0 .7-.2 1-.5l2.4-2.3 5 3.7c.9.5 1.6.2 1.8-.8l3.2-15.1c.3-1.4-.5-2-1.5-1.8z" />
          </svg>
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {content.telegram || '—'}
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '1.1mm', minWidth: 0 }}>
          <svg width="8" height="8" viewBox="0 0 24 24" fill="currentColor" style={{ flexShrink: 0 }}>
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

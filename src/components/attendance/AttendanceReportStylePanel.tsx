"use client";

import React, { useState } from 'react';
import { AppIcon } from '@/components/AppIcons';
import {
  EXPORT_QUALITY_OPTIONS,
  type ExportQualityScale,
} from '@/utils/printExport';
import {
  ATTENDANCE_ACCENT_PALETTES,
  DEFAULT_ATTENDANCE_TYPOGRAPHY,
  REPORT_GOOGLE_FONT_OPTIONS,
  REPORT_TYPOGRAPHY_LEVEL_META,
  REPORT_TYPOGRAPHY_PRESETS,
  buildReportFontCss,
  sanitizeFontName,
  type AttendanceBoardSurface,
  type AttendanceCardColorMode,
  type AttendanceReportSettings,
  type AttendanceTypographyKey,
  type AttendanceTypographyLevelStyle,
} from './attendanceReportModel';

const CARD_COLOR_MODES: { key: AttendanceCardColorMode; label: string }[] = [
  { key: 'pastel-multi', label: 'ពណ៌ស្រាលចម្រុះ' },
  { key: 'pastel-vibrant', label: 'ពណ៌ចម្រុះច្បាស់' },
  { key: 'pastel-soft', label: 'ពណ៌ស្រាលបំផុត' },
  { key: 'match-accent', label: 'តាមពណ៌ក្បាល' },
  { key: 'clean', label: 'សស្អាត' },
];

const BOARD_SURFACE_OPTIONS: {
  key: AttendanceBoardSurface;
  label: string;
  swatch: string;
}[] = [
  { key: 'white', label: 'សសុទ្ធ', swatch: '#ffffff' },
  { key: 'cream', label: 'ក្រែមស្រាល', swatch: '#fef9ec' },
  { key: 'cool', label: 'ខៀវស្រាល', swatch: '#eff6ff' },
  { key: 'mint', label: 'បៃតងស្រាល', swatch: '#ecfdf5' },
  { key: 'blush', label: 'ផ្កាឈូកស្រាល', swatch: '#fff1f2' },
];

const TYPOGRAPHY_LEVELS: AttendanceTypographyKey[] = ['h1', 'h2', 'h3', 'body'];

const FONT_WEIGHT_OPTIONS: { value: number; label: string }[] = [
  { value: 400, label: 'ធម្មតា' },
  { value: 500, label: 'មធ្យម' },
  { value: 600, label: 'ល្មម' },
  { value: 700, label: 'ដិត' },
  { value: 800, label: 'ដិតខ្លាំង' },
];

const TEXT_COLOR_SWATCHES: { hex: string; label: string }[] = [
  { hex: '#ffffff', label: 'ស' },
  { hex: '#fef08a', label: 'លឿងមាស' },
  { hex: '#0f172a', label: 'ខ្មៅជ្រៅ' },
  { hex: '#1e3a8a', label: 'ខៀវចាស់' },
  { hex: '#0f766e', label: 'បៃតងខៀវ' },
  { hex: '#047857', label: 'បៃតងមរកត' },
  { hex: '#b45309', label: 'ទឹកក្រូចមាស' },
  { hex: '#be123c', label: 'ក្រហមផ្កាឈូក' },
  { hex: '#6d28d9', label: 'ស្វាយ' },
];

const LEVEL_PREVIEW_TEXT: Record<AttendanceTypographyKey, string> = {
  h1: 'របាយការណ៍សិស្សអវត្តមានប្រចាំថ្ងៃ • BSIS',
  h2: 'Beginner • K0 K1 K2 Fulltime (ថ្នាក់រៀន)',
  h3: 'ល.រ  •  ឈ្មោះសិស្ស  •  ភេទ  •  ស្ថានភាពអវត្តមាន',
  body: 'សំណាង ម៉េងលី • អវត្តមាន (ឥតច្បាប់) • ១៥ ធ្នូ ២០២៦',
};

interface AttendanceReportStylePanelProps {
  settings: AttendanceReportSettings;
  onUpdateSettings: (patch: Partial<AttendanceReportSettings>) => void;
}

export default function AttendanceReportStylePanel({
  settings,
  onUpdateSettings,
}: AttendanceReportStylePanelProps) {
  const [activeLevel, setActiveLevel] = useState<AttendanceTypographyKey>('h1');
  const [customFontDraft, setCustomFontDraft] = useState('');
  const [showCustomInput, setShowCustomInput] = useState(false);

  const typo = settings.typography || DEFAULT_ATTENDANCE_TYPOGRAPHY;
  const activeStyle = typo[activeLevel] || DEFAULT_ATTENDANCE_TYPOGRAPHY[activeLevel];
  const activeMeta = REPORT_TYPOGRAPHY_LEVEL_META[activeLevel];

  const isKnownFont = REPORT_GOOGLE_FONT_OPTIONS.some(
    (f) => f.value.toLowerCase() === activeStyle.fontFamily.toLowerCase()
  );
  const selectValue = isKnownFont && !showCustomInput ? activeStyle.fontFamily : '__custom__';

  const updateLevel = (patch: Partial<AttendanceTypographyLevelStyle>) => {
    onUpdateSettings({
      typography: {
        ...typo,
        [activeLevel]: {
          ...activeStyle,
          ...patch,
        },
      },
    });
  };

  const applyFontToAllLevels = (fontFamily: string) => {
    const clean = sanitizeFontName(fontFamily, 'Kantumruy Pro');
    onUpdateSettings({
      typography: {
        h1: { ...typo.h1, fontFamily: clean },
        h2: { ...typo.h2, fontFamily: clean },
        h3: { ...typo.h3, fontFamily: clean },
        body: { ...typo.body, fontFamily: clean },
      },
    });
  };

  const chipStyle = (active: boolean): React.CSSProperties => ({
    display: 'inline-flex',
    alignItems: 'center',
    gap: '0.3rem',
    padding: '0.32rem 0.62rem',
    borderRadius: '8px',
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: active ? '#4f46e5' : 'var(--border-color)',
    background: active ? 'rgba(79, 70, 229, 0.14)' : 'var(--main-bg)',
    color: active ? '#4f46e5' : 'var(--text-primary)',
    fontSize: '0.74rem',
    fontWeight: 700,
    cursor: 'pointer',
    whiteSpace: 'nowrap',
  });

  const modernFonts = REPORT_GOOGLE_FONT_OPTIONS.filter((f) => f.category === 'modern');
  const displayFonts = REPORT_GOOGLE_FONT_OPTIONS.filter((f) => f.category === 'display');
  const serifAndLatinFonts = REPORT_GOOGLE_FONT_OPTIONS.filter(
    (f) => f.category === 'serif' || f.category === 'latin'
  );

  const previewBannerBg =
    settings.accentTheme === 'custom'
      ? `linear-gradient(135deg, ${settings.customAccentStart}, ${settings.customAccentEnd})`
      : (
          ATTENDANCE_ACCENT_PALETTES.find((p) => p.key === settings.accentTheme) ||
          ATTENDANCE_ACCENT_PALETTES[0]
        ).lightGrad;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.95rem' }}>
      {/* Section A: Extended Color Studio */}
      <div
        style={{
          padding: '0.85rem 0.95rem',
          borderRadius: '13px',
          background: 'var(--main-bg)',
          borderWidth: '1px',
          borderStyle: 'solid',
          borderColor: 'var(--border-color)',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.78rem',
        }}
      >
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.5rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.42rem' }}>
            <AppIcon name="sparkles" size={15} style={{ color: '#0d9488' }} />
            <span style={{ fontSize: '0.82rem', fontWeight: 800, color: 'var(--text-primary)' }}>
              ពណ៌ក្បាលរបាយការណ៍, កាតថ្នាក់ និងផ្ទៃ Screenshot
            </span>
          </div>

          {/* Light / Dark & PNG Scale */}
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.35rem' }}>
            <button
              type="button"
              onClick={() => onUpdateSettings({ boardTheme: 'light' })}
              style={chipStyle(settings.boardTheme === 'light')}
            >
              <AppIcon name="sun" size={13} />
              <span>ផ្ទៃស</span>
            </button>
            <button
              type="button"
              onClick={() => onUpdateSettings({ boardTheme: 'dark' })}
              style={chipStyle(settings.boardTheme === 'dark')}
            >
              <AppIcon name="moon" size={13} />
              <span>ផ្ទៃងងឹត</span>
            </button>
            <div style={{ display: 'inline-flex', gap: '3px', marginLeft: '0.2rem' }}>
              {EXPORT_QUALITY_OPTIONS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => onUpdateSettings({ exportQuality: q as ExportQualityScale })}
                  style={{
                    padding: '0.24rem 0.48rem',
                    borderRadius: '6px',
                    borderWidth: '1px',
                    borderStyle: 'solid',
                    borderColor: settings.exportQuality === q ? '#0d9488' : 'var(--border-color)',
                    background:
                      settings.exportQuality === q ? 'rgba(13, 148, 136, 0.14)' : 'var(--card-bg)',
                    color: settings.exportQuality === q ? '#0d9488' : 'var(--text-secondary)',
                    fontSize: '0.72rem',
                    fontWeight: 800,
                    cursor: 'pointer',
                  }}
                >
                  {q}x
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* 12 Accent Gradient Swatches + Custom Color Picker */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.36rem' }}>
          <div style={{ fontSize: '0.73rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
            ពណ៌របារក្បាលរបាយការណ៍ (១២ ពណ៌ + ពណ៌ផ្ទាល់ខ្លួន)
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.4rem' }}>
            {ATTENDANCE_ACCENT_PALETTES.map((pal) => {
              const active = settings.accentTheme === pal.key;
              return (
                <button
                  key={pal.key}
                  type="button"
                  onClick={() => onUpdateSettings({ accentTheme: pal.key })}
                  title={pal.label}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.3rem',
                    padding: '0.22rem 0.52rem 0.22rem 0.26rem',
                    borderRadius: '999px',
                    borderWidth: active ? '1.5px' : '1px',
                    borderStyle: 'solid',
                    borderColor: active ? pal.swatch : 'var(--border-color)',
                    background: active ? 'var(--card-bg)' : 'transparent',
                    color: 'var(--text-primary)',
                    fontSize: '0.71rem',
                    fontWeight: active ? 800 : 600,
                    cursor: 'pointer',
                  }}
                >
                  <span
                    style={{
                      width: '18px',
                      height: '18px',
                      borderRadius: '50%',
                      background: `linear-gradient(135deg, ${pal.swatch}, ${pal.swatchEnd})`,
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: '#ffffff',
                      flexShrink: 0,
                    }}
                  >
                    {active && <AppIcon name="check" size={10} />}
                  </span>
                  <span>{pal.label}</span>
                </button>
              );
            })}

            {/* Custom 2-color Gradient Toggle */}
            <button
              type="button"
              onClick={() => onUpdateSettings({ accentTheme: 'custom' })}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.3rem',
                padding: '0.22rem 0.58rem 0.22rem 0.28rem',
                borderRadius: '999px',
                borderWidth: settings.accentTheme === 'custom' ? '1.5px' : '1px',
                borderStyle: 'solid',
                borderColor:
                  settings.accentTheme === 'custom' ? '#4f46e5' : 'var(--border-color)',
                background:
                  settings.accentTheme === 'custom' ? 'rgba(79, 70, 229, 0.12)' : 'transparent',
                color: settings.accentTheme === 'custom' ? '#4f46e5' : 'var(--text-primary)',
                fontSize: '0.71rem',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              <span
                style={{
                  width: '18px',
                  height: '18px',
                  borderRadius: '50%',
                  background: `linear-gradient(135deg, ${settings.customAccentStart}, ${settings.customAccentEnd})`,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#ffffff',
                }}
              >
                {settings.accentTheme === 'custom' ? (
                  <AppIcon name="check" size={10} />
                ) : (
                  <AppIcon name="plus" size={10} />
                )}
              </span>
              <span>ពណ៌ផ្ទាល់ខ្លួន</span>
            </button>
          </div>

          {settings.accentTheme === 'custom' && (
            <div
              style={{
                marginTop: '0.25rem',
                padding: '0.52rem 0.72rem',
                borderRadius: '10px',
                background: 'var(--card-bg)',
                borderWidth: '1px',
                borderStyle: 'solid',
                borderColor: 'var(--border-color)',
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                gap: '0.75rem',
              }}
            >
              <label
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.38rem',
                  fontSize: '0.74rem',
                  fontWeight: 700,
                  color: 'var(--text-primary)',
                  cursor: 'pointer',
                }}
              >
                <span>ពណ៌ដើម៖</span>
                <input
                  type="color"
                  value={settings.customAccentStart}
                  onChange={(e) => onUpdateSettings({ customAccentStart: e.target.value })}
                  style={{
                    width: '30px',
                    height: '26px',
                    padding: 0,
                    border: 'none',
                    background: 'transparent',
                    cursor: 'pointer',
                  }}
                />
                <span style={{ fontSize: '0.7rem', color: 'var(--text-secondary)' }}>
                  {settings.customAccentStart}
                </span>
              </label>

              <label
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.38rem',
                  fontSize: '0.74rem',
                  fontWeight: 700,
                  color: 'var(--text-primary)',
                  cursor: 'pointer',
                }}
              >
                <span>ពណ៌ចុង៖</span>
                <input
                  type="color"
                  value={settings.customAccentEnd}
                  onChange={(e) => onUpdateSettings({ customAccentEnd: e.target.value })}
                  style={{
                    width: '30px',
                    height: '26px',
                    padding: 0,
                    border: 'none',
                    background: 'transparent',
                    cursor: 'pointer',
                  }}
                />
                <span style={{ fontSize: '0.7rem', color: 'var(--text-secondary)' }}>
                  {settings.customAccentEnd}
                </span>
              </label>

              <div
                style={{
                  height: '22px',
                  minWidth: '90px',
                  flex: '1 1 90px',
                  maxWidth: '180px',
                  borderRadius: '999px',
                  background: `linear-gradient(135deg, ${settings.customAccentStart}, ${settings.customAccentEnd})`,
                }}
              />
            </div>
          )}
        </div>

        {/* Card Color Mode & Board Surface Tint */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
            gap: '0.75rem',
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.34rem' }}>
            <div style={{ fontSize: '0.73rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
              ពណ៌កាតថ្នាក់រៀននីមួយៗ
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.32rem' }}>
              {CARD_COLOR_MODES.map((m) => (
                <button
                  key={m.key}
                  type="button"
                  onClick={() => onUpdateSettings({ cardColorMode: m.key })}
                  style={chipStyle(settings.cardColorMode === m.key)}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.34rem' }}>
            <div style={{ fontSize: '0.73rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
              ពណ៌ផ្ទៃតារាង (Canvas Background)
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.32rem' }}>
              {BOARD_SURFACE_OPTIONS.map((surf) => {
                const active = settings.boardSurface === surf.key;
                return (
                  <button
                    key={surf.key}
                    type="button"
                    onClick={() => onUpdateSettings({ boardSurface: surf.key })}
                    style={chipStyle(active)}
                  >
                    <span
                      style={{
                        width: '13px',
                        height: '13px',
                        borderRadius: '50%',
                        background: surf.swatch,
                        borderWidth: '1px',
                        borderStyle: 'solid',
                        borderColor: 'rgba(15, 23, 42, 0.22)',
                      }}
                    />
                    <span>{surf.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Section B: Google Fonts Typography Studio (H1 / H2 / H3 / Body) */}
      <div
        style={{
          padding: '0.85rem 0.95rem',
          borderRadius: '13px',
          background: 'var(--main-bg)',
          borderWidth: '1px',
          borderStyle: 'solid',
          borderColor: 'var(--border-color)',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.78rem',
        }}
      >
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.5rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.42rem' }}>
            <AppIcon name="file-text" size={15} style={{ color: '#4f46e5' }} />
            <span style={{ fontSize: '0.82rem', fontWeight: 800, color: 'var(--text-primary)' }}>
              ការកំណត់ពុម្ពអក្សរ Google Fonts (H1 / H2 / H3 / Body)
            </span>
          </div>

          {/* 1-Click Font Presets */}
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.3rem' }}>
            <span style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
              គំរូរហ័ស៖
            </span>
            {REPORT_TYPOGRAPHY_PRESETS.map((preset) => (
              <button
                key={preset.key}
                type="button"
                onClick={() => {
                  setShowCustomInput(false);
                  onUpdateSettings({
                    typography: {
                      h1: { ...preset.typography.h1 },
                      h2: { ...preset.typography.h2 },
                      h3: { ...preset.typography.h3 },
                      body: { ...preset.typography.body },
                    },
                  });
                }}
                style={{
                  padding: '0.24rem 0.54rem',
                  borderRadius: '7px',
                  borderWidth: '1px',
                  borderStyle: 'solid',
                  borderColor: 'var(--border-color)',
                  background: 'var(--card-bg)',
                  color: 'var(--text-primary)',
                  fontSize: '0.71rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  fontFamily: buildReportFontCss(preset.typography.h1.fontFamily),
                }}
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        {/* H1 / H2 / H3 / Body Tabs */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
            gap: '0.42rem',
          }}
        >
          {TYPOGRAPHY_LEVELS.map((lvl) => {
            const meta = REPORT_TYPOGRAPHY_LEVEL_META[lvl];
            const st = typo[lvl] || DEFAULT_ATTENDANCE_TYPOGRAPHY[lvl];
            const active = activeLevel === lvl;
            return (
              <button
                key={lvl}
                type="button"
                onClick={() => {
                  setActiveLevel(lvl);
                  const known = REPORT_GOOGLE_FONT_OPTIONS.some(
                    (f) => f.value.toLowerCase() === st.fontFamily.toLowerCase()
                  );
                  setShowCustomInput(!known);
                  setCustomFontDraft(known ? '' : st.fontFamily);
                }}
                style={{
                  textAlign: 'left',
                  padding: '0.46rem 0.65rem',
                  borderRadius: '10px',
                  borderWidth: active ? '1.5px' : '1px',
                  borderStyle: 'solid',
                  borderColor: active ? '#4f46e5' : 'var(--border-color)',
                  background: active ? 'rgba(79, 70, 229, 0.12)' : 'var(--card-bg)',
                  cursor: 'pointer',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '2px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.3rem' }}>
                  <span
                    style={{
                      fontSize: '0.73rem',
                      fontWeight: 800,
                      color: active ? '#4f46e5' : 'var(--text-primary)',
                    }}
                  >
                    {meta.tag} · {meta.label}
                  </span>
                  <span
                    style={{
                      fontSize: '0.66rem',
                      fontWeight: 800,
                      padding: '0.05rem 0.36rem',
                      borderRadius: '999px',
                      background: active ? '#4f46e5' : 'var(--main-bg)',
                      color: active ? '#ffffff' : 'var(--text-secondary)',
                    }}
                  >
                    {st.fontSizePx}px
                  </span>
                </div>
                <div
                  style={{
                    fontSize: '0.68rem',
                    color: 'var(--text-secondary)',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    fontFamily: buildReportFontCss(st.fontFamily),
                  }}
                >
                  {st.fontFamily}
                </div>
              </button>
            );
          })}
        </div>

        {/* Active Level Editor Box */}
        <div
          style={{
            padding: '0.78rem 0.85rem',
            borderRadius: '11px',
            background: 'var(--card-bg)',
            borderWidth: '1px',
            borderStyle: 'solid',
            borderColor: 'var(--border-color)',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.72rem',
          }}
        >
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '0.45rem',
            }}
          >
            <div>
              <span style={{ fontSize: '0.8rem', fontWeight: 800, color: '#4f46e5' }}>
                {activeMeta.tag} — {activeMeta.label}
              </span>
              <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', marginLeft: '0.45rem' }}>
                ({activeMeta.description})
              </span>
            </div>
            <button
              type="button"
              onClick={() => applyFontToAllLevels(activeStyle.fontFamily)}
              style={{
                padding: '0.26rem 0.6rem',
                borderRadius: '7px',
                borderWidth: '1px',
                borderStyle: 'solid',
                borderColor: 'rgba(13, 148, 136, 0.4)',
                background: 'rgba(13, 148, 136, 0.1)',
                color: '#0d9488',
                fontSize: '0.71rem',
                fontWeight: 800,
                cursor: 'pointer',
              }}
            >
              ប្រើ Font «{activeStyle.fontFamily}» គ្រប់កម្រិត
            </button>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
              gap: '0.75rem',
            }}
          >
            {/* Google Font Family Selector */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.32rem' }}>
              <label
                style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-secondary)' }}
              >
                ពុម្ពអក្សរ (Google Fonts)
              </label>
              <select
                value={selectValue}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val === '__custom__') {
                    setShowCustomInput(true);
                    setCustomFontDraft(isKnownFont ? '' : activeStyle.fontFamily);
                  } else {
                    setShowCustomInput(false);
                    updateLevel({ fontFamily: val });
                  }
                }}
                style={{
                  width: '100%',
                  padding: '0.42rem 0.62rem',
                  borderRadius: '9px',
                  borderWidth: '1px',
                  borderStyle: 'solid',
                  borderColor: 'var(--border-color)',
                  background: 'var(--main-bg)',
                  color: 'var(--text-primary)',
                  fontSize: '0.8rem',
                  fontWeight: 700,
                  fontFamily: buildReportFontCss(activeStyle.fontFamily),
                  outline: 'none',
                  cursor: 'pointer',
                }}
              >
                <optgroup label="ពុម្ពអក្សរខ្មែរទំនើប (Google Fonts)">
                  {modernFonts.map((f) => (
                    <option key={f.value} value={f.value}>
                      {f.label}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="ពុម្ពអក្សរចំណងជើង H1 / H2 (Google Fonts)">
                  {displayFonts.map((f) => (
                    <option key={f.value} value={f.value}>
                      {f.label}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="Serif & អន្តរជាតិ (Google Fonts)">
                  {serifAndLatinFonts.map((f) => (
                    <option key={f.value} value={f.value}>
                      {f.label}
                    </option>
                  ))}
                </optgroup>
                <option value="__custom__">+ វាយឈ្មោះ Google Font ផ្សេងទៀត...</option>
              </select>

              {(showCustomInput || !isKnownFont) && (
                <div style={{ display: 'flex', gap: '0.32rem', marginTop: '0.18rem' }}>
                  <input
                    type="text"
                    value={customFontDraft}
                    onChange={(e) => setCustomFontDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && customFontDraft.trim()) {
                        updateLevel({ fontFamily: customFontDraft.trim() });
                      }
                    }}
                    placeholder="ឧ. Poppins, Freehand, Metal..."
                    style={{
                      flex: 1,
                      minWidth: 0,
                      padding: '0.34rem 0.58rem',
                      borderRadius: '8px',
                      borderWidth: '1px',
                      borderStyle: 'solid',
                      borderColor: 'var(--border-color)',
                      background: 'var(--main-bg)',
                      color: 'var(--text-primary)',
                      fontSize: '0.76rem',
                      outline: 'none',
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (customFontDraft.trim()) {
                        updateLevel({ fontFamily: customFontDraft.trim() });
                      }
                    }}
                    style={{
                      padding: '0.34rem 0.62rem',
                      borderRadius: '8px',
                      border: 'none',
                      background: '#4f46e5',
                      color: '#ffffff',
                      fontSize: '0.73rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    ប្រើ Font
                  </button>
                </div>
              )}
            </div>

            {/* Font Size Slider + Stepper */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.32rem' }}>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  color: 'var(--text-secondary)',
                }}
              >
                <span>ទំហំអក្សរ ({activeMeta.tag})</span>
                <span style={{ color: '#4f46e5', fontWeight: 800 }}>
                  {activeStyle.fontSizePx}px
                </span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <button
                  type="button"
                  onClick={() =>
                    updateLevel({
                      fontSizePx: Math.max(activeMeta.minPx, activeStyle.fontSizePx - 1),
                    })
                  }
                  style={{
                    width: '28px',
                    height: '28px',
                    borderRadius: '7px',
                    borderWidth: '1px',
                    borderStyle: 'solid',
                    borderColor: 'var(--border-color)',
                    background: 'var(--main-bg)',
                    color: 'var(--text-primary)',
                    fontWeight: 800,
                    cursor: 'pointer',
                  }}
                >
                  -
                </button>
                <input
                  type="range"
                  min={activeMeta.minPx}
                  max={activeMeta.maxPx}
                  step={1}
                  value={activeStyle.fontSizePx}
                  onChange={(e) => updateLevel({ fontSizePx: Number(e.target.value) })}
                  style={{ flex: 1, accentColor: '#4f46e5', cursor: 'pointer' }}
                />
                <button
                  type="button"
                  onClick={() =>
                    updateLevel({
                      fontSizePx: Math.min(activeMeta.maxPx, activeStyle.fontSizePx + 1),
                    })
                  }
                  style={{
                    width: '28px',
                    height: '28px',
                    borderRadius: '7px',
                    borderWidth: '1px',
                    borderStyle: 'solid',
                    borderColor: 'var(--border-color)',
                    background: 'var(--main-bg)',
                    color: 'var(--text-primary)',
                    fontWeight: 800,
                    cursor: 'pointer',
                  }}
                >
                  +
                </button>
              </div>
            </div>

            {/* Font Weight */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.32rem' }}>
              <span style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                កម្រាស់អក្សរ (Weight)
              </span>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.26rem' }}>
                {FONT_WEIGHT_OPTIONS.map((w) => (
                  <button
                    key={w.value}
                    type="button"
                    onClick={() => updateLevel({ fontWeight: w.value })}
                    style={{
                      padding: '0.28rem 0.5rem',
                      borderRadius: '7px',
                      borderWidth: '1px',
                      borderStyle: 'solid',
                      borderColor:
                        activeStyle.fontWeight === w.value ? '#4f46e5' : 'var(--border-color)',
                      background:
                        activeStyle.fontWeight === w.value
                          ? 'rgba(79, 70, 229, 0.14)'
                          : 'var(--main-bg)',
                      color:
                        activeStyle.fontWeight === w.value ? '#4f46e5' : 'var(--text-primary)',
                      fontSize: '0.71rem',
                      fontWeight: w.value,
                      cursor: 'pointer',
                    }}
                  >
                    {w.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Per-Level Text Color Picker */}
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              gap: '0.38rem',
            }}
          >
            <span style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
              ពណ៌អក្សរ ({activeMeta.tag})៖
            </span>
            <button
              type="button"
              onClick={() => updateLevel({ color: '' })}
              style={chipStyle(!activeStyle.color)}
            >
              ស្វ័យប្រវត្តិ
            </button>
            {TEXT_COLOR_SWATCHES.map((sw) => {
              const selected = activeStyle.color.toLowerCase() === sw.hex.toLowerCase();
              return (
                <button
                  key={sw.hex}
                  type="button"
                  title={sw.label}
                  onClick={() => updateLevel({ color: sw.hex })}
                  style={{
                    width: '22px',
                    height: '22px',
                    borderRadius: '50%',
                    background: sw.hex,
                    borderWidth: selected ? '2.5px' : '1px',
                    borderStyle: 'solid',
                    borderColor: selected ? '#4f46e5' : 'rgba(100, 116, 139, 0.45)',
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: sw.hex === '#ffffff' || sw.hex === '#fef08a' ? '#0f172a' : '#ffffff',
                  }}
                >
                  {selected && <AppIcon name="check" size={11} />}
                </button>
              );
            })}
            <label
              title="ជ្រើសពណ៌ផ្សេងទៀត"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.26rem',
                padding: '0.18rem 0.48rem',
                borderRadius: '8px',
                borderWidth: '1px',
                borderStyle: 'solid',
                borderColor: 'var(--border-color)',
                background: 'var(--main-bg)',
                fontSize: '0.7rem',
                fontWeight: 700,
                color: 'var(--text-secondary)',
                cursor: 'pointer',
              }}
            >
              <span>ផ្សេងទៀត</span>
              <input
                type="color"
                value={activeStyle.color || (activeLevel === 'h1' ? '#ffffff' : '#0f172a')}
                onChange={(e) => updateLevel({ color: e.target.value })}
                style={{
                  width: '20px',
                  height: '20px',
                  padding: 0,
                  border: 'none',
                  background: 'transparent',
                  cursor: 'pointer',
                }}
              />
            </label>
          </div>

          {/* Live Preview Bar for Selected Level */}
          <div
            style={{
              padding: '0.55rem 0.78rem',
              borderRadius: '9px',
              background:
                activeLevel === 'h1'
                  ? previewBannerBg
                  : settings.boardTheme === 'dark'
                    ? '#0f172a'
                    : '#f8fafc',
              borderWidth: '1px',
              borderStyle: 'solid',
              borderColor: 'var(--border-color)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '0.6rem',
              flexWrap: 'wrap',
            }}
          >
            <div
              style={{
                fontFamily: buildReportFontCss(activeStyle.fontFamily),
                fontSize: `${activeStyle.fontSizePx}px`,
                fontWeight: activeStyle.fontWeight,
                color:
                  activeStyle.color ||
                  (activeLevel === 'h1'
                    ? '#ffffff'
                    : settings.boardTheme === 'dark'
                      ? '#f8fafc'
                      : '#0f172a'),
                lineHeight: 1.35,
              }}
            >
              {LEVEL_PREVIEW_TEXT[activeLevel]}
            </div>
            <span
              style={{
                fontSize: '0.67rem',
                fontWeight: 700,
                padding: '0.12rem 0.45rem',
                borderRadius: '999px',
                background:
                  activeLevel === 'h1' ? 'rgba(255,255,255,0.2)' : 'rgba(79, 70, 229, 0.1)',
                color: activeLevel === 'h1' ? '#ffffff' : '#4f46e5',
                whiteSpace: 'nowrap',
              }}
            >
              {activeStyle.fontFamily} · {activeStyle.fontSizePx}px · {activeStyle.fontWeight}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

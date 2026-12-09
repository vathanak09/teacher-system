"use client";

import React, { useEffect, useState } from 'react';
import {
  LANG_TYPOGRAPHY_META,
  MultiLangTypographyConfig,
  RECOMMENDED_LANG_FONTS,
  ScriptLangKey,
  createDefaultLangTypography,
  loadLangTypographyFonts,
} from '@/utils/langTypography';
import {
  extractPrimaryFontName,
  formatFontFamilyCss,
  loadGoogleFontFamily,
  loadLocalPcFonts,
  sanitizeFontName,
} from '@/utils/editorFonts';

export interface MultiLangTypographyPanelProps {
  value: MultiLangTypographyConfig;
  unit: 'pt' | 'px';
  onChange: (next: MultiLangTypographyConfig) => void;
  /** Optional explicit Apply button (e.g. for Quill Word Style or PrintDoc re-tagging) */
  onApply?: (cfg: MultiLangTypographyConfig) => void;
  applyLabel?: string;
  /** Optional secondary Apply All button (e.g. apply across all PrintDoc pages) */
  onApplyAll?: (cfg: MultiLangTypographyConfig) => void;
  applyAllLabel?: string;
  /** Render compact dark-sidebar styling (for PrintStyleSidebar) vs standard card */
  variant?: 'default' | 'sidebar-dark';
  /** Show ON/OFF master switch */
  showEnableToggle?: boolean;
}

const LANG_ORDER: ScriptLangKey[] = ['km', 'en', 'zh'];

export default function MultiLangTypographyPanel({
  value,
  unit,
  onChange,
  onApply,
  applyLabel = 'អនុវត្តតាមភាសា',
  onApplyAll,
  applyAllLabel,
  variant = 'default',
  showEnableToggle = true,
}: MultiLangTypographyPanelProps) {
  const [pcFonts, setPcFonts] = useState<string[]>([]);
  const [pcLoading, setPcLoading] = useState(false);
  const [pcError, setPcError] = useState<string | null>(null);
  const [customInputLang, setCustomInputLang] = useState<ScriptLangKey | null>(null);
  const [customFontDraft, setCustomFontDraft] = useState('');
  const [customFontSource, setCustomFontSource] = useState<'google' | 'pc'>('google');

  const isSidebarDark = variant === 'sidebar-dark';
  const minSize = unit === 'pt' ? 6 : 10;
  const maxSize = unit === 'pt' ? 60 : 56;
  const stepSize = unit === 'pt' ? 0.5 : 1;

  useEffect(() => {
    loadLangTypographyFonts(value);
  }, [value]);

  const patchLang = (
    lang: ScriptLangKey,
    patch: Partial<{ fontFamily: string; fontSize: number | null }>
  ) => {
    const next: MultiLangTypographyConfig = {
      ...value,
      enabled: true,
      [lang]: {
        ...value[lang],
        ...patch,
      },
    };
    loadLangTypographyFonts(next);
    onChange(next);
  };

  const handleLoadPcFonts = async () => {
    setPcLoading(true);
    setPcError(null);
    const res = await loadLocalPcFonts(pcFonts.length === 0);
    setPcLoading(false);
    if (res.fonts.length > 0) setPcFonts(res.fonts);
    if (res.error) setPcError(res.error);
  };

  const handleApplyCustomFont = (lang: ScriptLangKey) => {
    const clean = sanitizeFontName(customFontDraft);
    if (!clean) return;
    if (customFontSource === 'google') {
      loadGoogleFontFamily(clean);
    }
    patchLang(lang, { fontFamily: formatFontFamilyCss(clean, 'sans-serif') });
    setCustomFontDraft('');
    setCustomInputLang(null);
  };

  const cardBg = isSidebarDark ? 'rgba(15, 23, 42, 0.72)' : 'var(--bg-secondary)';
  const cardBorder = isSidebarDark ? 'rgba(148, 163, 184, 0.25)' : 'var(--border-color)';
  const textColor = isSidebarDark ? '#f8fafc' : 'var(--text-primary)';
  const subTextColor = isSidebarDark ? '#94a3b8' : 'var(--text-secondary)';
  const inputBg = isSidebarDark ? '#0f172a' : 'var(--main-bg)';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem', color: textColor }}>
      {/* Header row with Enable switch & PC font loader */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.4rem',
          flexWrap: 'wrap',
        }}
      >
        {showEnableToggle ? (
          <label
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem',
              fontSize: '0.8rem',
              fontWeight: 700,
              cursor: 'pointer',
              userSelect: 'none',
            }}
          >
            <input
              type="checkbox"
              checked={value.enabled}
              onChange={(e) => onChange({ ...value, enabled: e.target.checked })}
            />
            <span>បើកការកំណត់តាមភាសា</span>
          </label>
        ) : (
          <span style={{ fontSize: '0.8rem', fontWeight: 700 }}>
            ពុម្ព &amp; ទំហំអក្សរតាមភាសា
          </span>
        )}

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={handleLoadPcFonts}
          disabled={pcLoading}
          style={{
            padding: '0.24rem 0.5rem',
            borderRadius: '6px',
            border: `1px solid ${cardBorder}`,
            background: isSidebarDark ? 'rgba(99, 102, 241, 0.18)' : 'rgba(79, 70, 229, 0.08)',
            color: isSidebarDark ? '#a5b4fc' : '#4f46e5',
            fontSize: '0.7rem',
            fontWeight: 700,
            cursor: pcLoading ? 'wait' : 'pointer',
          }}
        >
          {pcLoading
            ? 'កំពុងទាញ...'
            : pcFonts.length > 0
              ? `🖥️ PC Fonts (${pcFonts.length})`
              : '🖥️ ទាញ Font ពី PC'}
        </button>
      </div>

      {pcError && (
        <div
          style={{
            fontSize: '0.7rem',
            color: '#f59e0b',
            background: 'rgba(245, 158, 11, 0.12)',
            padding: '0.35rem 0.48rem',
            borderRadius: '6px',
          }}
        >
          {pcError}
        </div>
      )}

      {/* 3 Language Rows: Khmer, English, Chinese */}
      {LANG_ORDER.map((lang) => {
        const meta = LANG_TYPOGRAPHY_META[lang];
        const cfg = value[lang];
        const presetOptions = RECOMMENDED_LANG_FONTS[lang];
        const isBuiltIn = presetOptions.some((o) => o.value === cfg.fontFamily);
        const isPcInList = pcFonts.some(
          (fam) => formatFontFamilyCss(fam, 'sans-serif') === cfg.fontFamily
        );

        return (
          <div
            key={lang}
            style={{
              padding: '0.5rem 0.55rem',
              borderRadius: '9px',
              border: `1px solid ${cardBorder}`,
              background: cardBg,
              display: 'flex',
              flexDirection: 'column',
              gap: '0.38rem',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '0.4rem',
              }}
            >
              <span style={{ fontSize: '0.76rem', fontWeight: 800 }}>
                {lang === 'km' ? '🇰🇭 ' : lang === 'en' ? '🇬🇧 ' : '🇨🇳 '}
                {meta.labelKh}
              </span>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  setCustomInputLang((cur) => (cur === lang ? null : lang));
                  setCustomFontDraft('');
                }}
                style={{
                  border: 'none',
                  background: 'transparent',
                  color: isSidebarDark ? '#93c5fd' : '#4f46e5',
                  fontSize: '0.69rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  padding: 0,
                }}
              >
                {customInputLang === lang ? 'បិទ' : '+ Google/PC Font'}
              </button>
            </div>

            <div style={{ display: 'flex', gap: '0.35rem', alignItems: 'center' }}>
              {/* Font selector */}
              <select
                aria-label={`ពុម្ពអក្សរ ${meta.labelKh}`}
                value={cfg.fontFamily}
                onChange={(e) => {
                  const val = e.target.value;
                  const found = presetOptions.find((o) => o.value === val);
                  if (found?.isGoogle && found.googleName) {
                    loadGoogleFontFamily(found.googleName);
                  }
                  patchLang(lang, { fontFamily: val });
                }}
                style={{
                  flex: 1,
                  minWidth: 0,
                  height: '30px',
                  borderRadius: '6px',
                  border: `1px solid ${cardBorder}`,
                  background: inputBg,
                  color: textColor,
                  fontSize: '0.74rem',
                  fontWeight: 600,
                  padding: '0 0.35rem',
                }}
              >
                <option value="">លំនាំដើម (រក្សាដើម)</option>
                {cfg.fontFamily && !isBuiltIn && !isPcInList && (
                  <option value={cfg.fontFamily}>
                    {extractPrimaryFontName(cfg.fontFamily) || cfg.fontFamily} (ផ្ទាល់ខ្លួន)
                  </option>
                )}
                <optgroup label={`ពុម្ពអក្សរ ${meta.shortLabel}`}>
                  {presetOptions.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </optgroup>
                {pcFonts.length > 0 && (
                  <optgroup label={`Font ក្នុង PC (${pcFonts.length})`}>
                    {pcFonts.map((fam) => (
                      <option key={fam} value={formatFontFamilyCss(fam, 'sans-serif')}>
                        {fam} (PC)
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>

              {/* Font size stepper + input */}
              <div
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  borderRadius: '6px',
                  border: `1px solid ${cardBorder}`,
                  background: inputBg,
                  overflow: 'hidden',
                  flexShrink: 0,
                }}
              >
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    const cur = cfg.fontSize ?? (unit === 'pt' ? 12 : 16);
                    patchLang(lang, { fontSize: Math.max(minSize, Number((cur - stepSize).toFixed(1))) });
                  }}
                  style={{
                    width: '24px',
                    height: '28px',
                    border: 'none',
                    background: 'transparent',
                    color: textColor,
                    fontWeight: 800,
                    cursor: 'pointer',
                  }}
                  title="បន្ថយទំហំ"
                >
                  −
                </button>
                <input
                  type="number"
                  min={minSize}
                  max={maxSize}
                  step={stepSize}
                  value={cfg.fontSize ?? ''}
                  placeholder="ដើម"
                  onChange={(e) => {
                    const raw = e.target.value.trim();
                    if (!raw) {
                      patchLang(lang, { fontSize: null });
                      return;
                    }
                    const n = Number(raw);
                    if (Number.isFinite(n)) {
                      patchLang(lang, { fontSize: Math.max(minSize, Math.min(maxSize, n)) });
                    }
                  }}
                  style={{
                    width: '44px',
                    height: '28px',
                    border: 'none',
                    background: 'transparent',
                    color: textColor,
                    fontSize: '0.74rem',
                    fontWeight: 700,
                    textAlign: 'center',
                    outline: 'none',
                  }}
                />
                <span style={{ fontSize: '0.67rem', color: subTextColor, paddingRight: '3px' }}>
                  {unit}
                </span>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    const cur = cfg.fontSize ?? (unit === 'pt' ? 12 : 16);
                    patchLang(lang, { fontSize: Math.min(maxSize, Number((cur + stepSize).toFixed(1))) });
                  }}
                  style={{
                    width: '24px',
                    height: '28px',
                    border: 'none',
                    background: 'transparent',
                    color: textColor,
                    fontWeight: 800,
                    cursor: 'pointer',
                  }}
                  title="បង្កើនទំហំ"
                >
                  +
                </button>
              </div>
            </div>

            {/* Inline custom Google / PC font box */}
            {customInputLang === lang && (
              <div style={{ display: 'flex', gap: '0.28rem', alignItems: 'center', paddingTop: '0.15rem' }}>
                <select
                  value={customFontSource}
                  onChange={(e) => setCustomFontSource(e.target.value as 'google' | 'pc')}
                  style={{
                    height: '27px',
                    borderRadius: '6px',
                    border: `1px solid ${cardBorder}`,
                    background: inputBg,
                    color: textColor,
                    fontSize: '0.7rem',
                    padding: '0 0.25rem',
                  }}
                >
                  <option value="google">Google</option>
                  <option value="pc">PC</option>
                </select>
                <input
                  type="text"
                  value={customFontDraft}
                  onChange={(e) => setCustomFontDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleApplyCustomFont(lang);
                    }
                  }}
                  placeholder={
                    customFontSource === 'google'
                      ? 'ឈ្មោះ Google Font (ឧ. Noto Sans SC)...'
                      : 'ឈ្មោះ Font ក្នុង PC...'
                  }
                  style={{
                    flex: 1,
                    minWidth: 0,
                    height: '27px',
                    borderRadius: '6px',
                    border: `1px solid ${cardBorder}`,
                    background: inputBg,
                    color: textColor,
                    fontSize: '0.72rem',
                    padding: '0 0.4rem',
                  }}
                />
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => handleApplyCustomFont(lang)}
                  style={{
                    height: '27px',
                    padding: '0 0.5rem',
                    borderRadius: '6px',
                    border: 'none',
                    background: '#4f46e5',
                    color: '#ffffff',
                    fontSize: '0.71rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  ប្រើ
                </button>
              </div>
            )}
          </div>
        );
      })}

      {/* Live Trilingual Preview */}
      <div
        style={{
          padding: '0.48rem 0.6rem',
          borderRadius: '8px',
          border: `1px dashed ${cardBorder}`,
          background: inputBg,
          lineHeight: 1.6,
          wordBreak: 'break-word',
        }}
      >
        <div style={{ fontSize: '0.67rem', color: subTextColor, marginBottom: '0.2rem' }}>
          មើលគំរូជាក់ស្តែង (Live Preview)
        </div>
        <div>
          <span
            style={{
              fontFamily: value.km.fontFamily || 'inherit',
              fontSize: value.km.fontSize ? `${value.km.fontSize}${unit}` : undefined,
            }}
          >
            សួស្តីកម្ពុជា
          </span>
          {' · '}
          <span
            style={{
              fontFamily: value.en.fontFamily || 'inherit',
              fontSize: value.en.fontSize ? `${value.en.fontSize}${unit}` : undefined,
            }}
          >
            Hello 2026
          </span>
          {' · '}
          <span
            style={{
              fontFamily: value.zh.fontFamily || 'inherit',
              fontSize: value.zh.fontSize ? `${value.zh.fontSize}${unit}` : undefined,
            }}
          >
            你好世界
          </span>
        </div>
      </div>

      {/* Action Buttons */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem', alignItems: 'center' }}>
        {onApply && (
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => onApply({ ...value, enabled: true })}
            style={{
              flex: 1,
              padding: '0.4rem 0.6rem',
              borderRadius: '7px',
              border: 'none',
              background: '#4f46e5',
              color: '#ffffff',
              fontSize: '0.76rem',
              fontWeight: 700,
              cursor: 'pointer',
              whiteSpace: 'nowrap',
            }}
          >
            {applyLabel}
          </button>
        )}
        {onApplyAll && applyAllLabel && (
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => onApplyAll({ ...value, enabled: true })}
            style={{
              flex: 1,
              padding: '0.4rem 0.6rem',
              borderRadius: '7px',
              border: '1px solid #4f46e5',
              background: isSidebarDark ? 'rgba(79, 70, 229, 0.25)' : '#eef2ff',
              color: isSidebarDark ? '#c7d2fe' : '#3730a3',
              fontSize: '0.75rem',
              fontWeight: 700,
              cursor: 'pointer',
              whiteSpace: 'nowrap',
            }}
          >
            {applyAllLabel}
          </button>
        )}
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onChange(createDefaultLangTypography(unit))}
          style={{
            padding: '0.38rem 0.55rem',
            borderRadius: '7px',
            border: `1px solid ${cardBorder}`,
            background: 'transparent',
            color: subTextColor,
            fontSize: '0.73rem',
            fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          លំនាំដើម
        </button>
      </div>
    </div>
  );
}

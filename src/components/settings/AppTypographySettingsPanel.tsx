"use client";

import React, { useEffect, useState } from 'react';
import { AppIcon } from '@/components/AppIcons';
import {
  APP_FONT_OPTIONS,
  APP_FONT_SIZE_PRESETS,
  APP_ICON_SCALE_PRESETS,
  APP_UI_SCALE_PRESETS,
  AppTypographyConfig,
  MAX_APP_FONT_SIZE_PX,
  MAX_APP_ICON_SCALE_PCT,
  MAX_APP_UI_SCALE_PCT,
  MIN_APP_FONT_SIZE_PX,
  MIN_APP_ICON_SCALE_PCT,
  MIN_APP_UI_SCALE_PCT,
  clampAppFontSizePx,
  clampAppIconScalePct,
  clampAppUiScalePct,
  resolveAppFontCss,
  resolveMobileAppFontCss,
} from '@/utils/appTypography';

interface ScalePresetItem {
  label: string;
  value: number;
}

interface ScaleControlCardProps {
  title: string;
  description: string;
  unit: string;
  value: number;
  min: number;
  max: number;
  step: number;
  presets: ScalePresetItem[];
  badgeBg: string;
  badgeColor: string;
  onUpdate: (nextValue: number) => void;
}

function ScaleControlCard({
  title,
  description,
  unit,
  value,
  min,
  max,
  step,
  presets,
  badgeBg,
  badgeColor,
  onUpdate,
}: ScaleControlCardProps) {
  const clampVal = (v: number) => Math.max(min, Math.min(max, Math.round(v)));

  return (
    <div className="glass-panel" style={{ padding: '1.35rem', borderRadius: '16px' }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.75rem',
          flexWrap: 'wrap',
          marginBottom: '0.95rem',
        }}
      >
        <div>
          <h2 style={{ margin: 0, fontSize: '1.08rem', fontWeight: 800, color: 'var(--text-primary)' }}>
            {title}
          </h2>
          <p style={{ margin: '0.25rem 0 0', fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
            {description}
          </p>
        </div>
        <span
          style={{
            padding: '0.3rem 0.8rem',
            borderRadius: '999px',
            background: badgeBg,
            color: badgeColor,
            fontSize: '0.88rem',
            fontWeight: 800,
          }}
        >
          {value}
          {unit}
        </span>
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '1rem' }}>
        {presets.map((preset) => {
          const active = value === preset.value;
          return (
            <button
              key={preset.value}
              type="button"
              onClick={() => onUpdate(preset.value)}
              style={{
                padding: '0.45rem 0.85rem',
                borderRadius: '9px',
                border: active
                  ? '1.5px solid var(--primary-color, #2563eb)'
                  : '1px solid var(--border-color)',
                background: active ? 'var(--primary-color, #2563eb)' : 'var(--main-bg)',
                color: active ? '#ffffff' : 'var(--text-primary)',
                fontSize: '0.82rem',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              {preset.label}
            </button>
          );
        })}
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
        <button
          type="button"
          onClick={() => onUpdate(clampVal(value - step))}
          disabled={value <= min}
          style={{
            width: '36px',
            height: '36px',
            borderRadius: '9px',
            border: '1px solid var(--border-color)',
            background: 'var(--main-bg)',
            color: 'var(--text-primary)',
            fontSize: '1.1rem',
            fontWeight: 800,
            cursor: value <= min ? 'not-allowed' : 'pointer',
            opacity: value <= min ? 0.45 : 1,
          }}
        >
          −
        </button>

        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => onUpdate(Number(e.target.value))}
          style={{ flex: '1 1 220px', accentColor: 'var(--primary-color, #2563eb)', cursor: 'pointer' }}
        />

        <button
          type="button"
          onClick={() => onUpdate(clampVal(value + step))}
          disabled={value >= max}
          style={{
            width: '36px',
            height: '36px',
            borderRadius: '9px',
            border: '1px solid var(--border-color)',
            background: 'var(--main-bg)',
            color: 'var(--text-primary)',
            fontSize: '1.1rem',
            fontWeight: 800,
            cursor: value >= max ? 'not-allowed' : 'pointer',
            opacity: value >= max ? 0.45 : 1,
          }}
        >
          +
        </button>
      </div>
    </div>
  );
}

export interface AppTypographySettingsPanelProps {
  config: AppTypographyConfig;
  onChange: (next: AppTypographyConfig) => void;
  onSave: () => void;
  onReset: () => void;
  isSaving: boolean;
}

export default function AppTypographySettingsPanel({
  config,
  onChange,
  onSave,
  onReset,
  isSaving,
}: AppTypographySettingsPanelProps) {
  const [activeDevice, setActiveDevice] = useState<'desktop' | 'mobile'>('desktop');

  useEffect(() => {
    if (typeof window !== 'undefined' && window.innerWidth <= 768) {
      setActiveDevice('mobile');
    }
  }, []);

  const isMobileTab = activeDevice === 'mobile';
  const deviceLabel = isMobileTab ? 'ទូរស័ព្ទ (Mobile)' : 'កុំព្យូទ័រ (Desktop)';
  const activeCssFamily = isMobileTab
    ? resolveMobileAppFontCss(config)
    : resolveAppFontCss(config);
  const currentFontKey = isMobileTab ? config.mobileFontKey : config.fontKey;
  const currentCustomFontName = isMobileTab ? config.mobileCustomFontName : config.customFontName;
  const currentFontSizePx = isMobileTab ? config.mobileFontSizePx : config.fontSizePx;
  const currentUiScalePct = isMobileTab ? config.mobileUiScalePct : config.uiScalePct;
  const currentIconScalePct = isMobileTab ? config.mobileIconScalePct : config.iconScalePct;

  const resolveFontLabel = (fontKey: string, customName: string) => {
    if (fontKey === 'custom' && customName.trim()) return customName.trim();
    return APP_FONT_OPTIONS.find((o) => o.key === fontKey)?.label || 'Custom';
  };
  const desktopFontLabel = resolveFontLabel(config.fontKey, config.customFontName);
  const mobileFontLabel = resolveFontLabel(config.mobileFontKey, config.mobileCustomFontName);

  const updateCurrentFontKey = (nextKey: string) => {
    onChange(
      isMobileTab ? { ...config, mobileFontKey: nextKey } : { ...config, fontKey: nextKey }
    );
  };

  const updateCurrentCustomFontName = (nextName: string) => {
    onChange(
      isMobileTab
        ? { ...config, mobileCustomFontName: nextName }
        : { ...config, customFontName: nextName }
    );
  };

  const updateCurrentFontSize = (nextPx: number) => {
    const safe = clampAppFontSizePx(nextPx);
    onChange(
      isMobileTab ? { ...config, mobileFontSizePx: safe } : { ...config, fontSizePx: safe }
    );
  };

  const updateCurrentUiScale = (nextPct: number) => {
    const safe = clampAppUiScalePct(nextPct);
    onChange(
      isMobileTab ? { ...config, mobileUiScalePct: safe } : { ...config, uiScalePct: safe }
    );
  };

  const updateCurrentIconScale = (nextPct: number) => {
    const safe = clampAppIconScalePct(nextPct);
    onChange(
      isMobileTab ? { ...config, mobileIconScalePct: safe } : { ...config, iconScalePct: safe }
    );
  };

  const handleCopyFromOtherDevice = () => {
    if (isMobileTab) {
      onChange({
        ...config,
        mobileFontKey: config.fontKey,
        mobileCustomFontName: config.customFontName,
        mobileFontSizePx: config.fontSizePx,
        mobileUiScalePct: config.uiScalePct,
        mobileIconScalePct: config.iconScalePct,
      });
    } else {
      onChange({
        ...config,
        fontKey: config.mobileFontKey,
        customFontName: config.mobileCustomFontName,
        fontSizePx: config.mobileFontSizePx,
        uiScalePct: config.mobileUiScalePct,
        iconScalePct: config.mobileIconScalePct,
      });
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* 1. Desktop vs Mobile Device Selector (controls Font Family + Sizes independently) */}
      <div className="glass-panel" style={{ padding: '1.15rem 1.35rem', borderRadius: '16px' }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.75rem',
            flexWrap: 'wrap',
            marginBottom: '0.85rem',
          }}
        >
          <div>
            <h2 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800, color: 'var(--text-primary)' }}>
              កំណត់ដាច់ដោយឡែក៖ កុំព្យូទ័រ និង ទូរស័ព្ទ
            </h2>
            <p style={{ margin: '0.2rem 0 0', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
              ជ្រើសឧបករណ៍ខាងក្រោម ដើម្បីសារ៉េម៉ូដពុម្ពអក្សរ ទំហំអក្សរ ប៊ូតុង UI និង Logo/អាយខុន ដាច់ដោយឡែកពីគ្នា
            </p>
          </div>
          <button
            type="button"
            onClick={handleCopyFromOtherDevice}
            className="btn"
            style={{
              fontSize: '0.78rem',
              padding: '0.38rem 0.75rem',
              gap: '0.32rem',
              background: 'var(--main-bg)',
              border: '1px solid var(--border-color)',
              color: 'var(--text-primary)',
            }}
          >
            <AppIcon name="copy" size={14} />
            <span>{isMobileTab ? 'ចម្លងទាំងអស់ពីកុំព្យូទ័រ' : 'ចម្លងទាំងអស់ពីទូរស័ព្ទ'}</span>
          </button>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))',
            gap: '0.7rem',
          }}
        >
          <button
            type="button"
            onClick={() => setActiveDevice('desktop')}
            style={{
              textAlign: 'left',
              padding: '0.8rem 0.95rem',
              borderRadius: '12px',
              border: !isMobileTab
                ? '2px solid var(--primary-color, #2563eb)'
                : '1px solid var(--border-color)',
              background: !isMobileTab ? 'rgba(37, 99, 235, 0.1)' : 'var(--main-bg)',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '0.6rem',
            }}
          >
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: '0.92rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                កុំព្យូទ័រ (Desktop)
              </div>
              <div
                style={{
                  fontSize: '0.74rem',
                  fontWeight: 700,
                  color: '#2563eb',
                  marginTop: '0.16rem',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {desktopFontLabel}
              </div>
              <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', marginTop: '0.12rem' }}>
                អក្សរ {config.fontSizePx}px · UI {config.uiScalePct}% · Logo/Icon {config.iconScalePct}%
              </div>
            </div>
            {!isMobileTab && (
              <span
                style={{
                  padding: '0.18rem 0.52rem',
                  borderRadius: '999px',
                  background: '#2563eb',
                  color: '#ffffff',
                  fontSize: '0.7rem',
                  fontWeight: 800,
                  flexShrink: 0,
                }}
              >
                កំពុងកែ
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveDevice('mobile')}
            style={{
              textAlign: 'left',
              padding: '0.8rem 0.95rem',
              borderRadius: '12px',
              border: isMobileTab
                ? '2px solid #7c3aed'
                : '1px solid var(--border-color)',
              background: isMobileTab ? 'rgba(124, 58, 237, 0.1)' : 'var(--main-bg)',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '0.6rem',
            }}
          >
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: '0.92rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                ទូរស័ព្ទ (Mobile ≤ 768px)
              </div>
              <div
                style={{
                  fontSize: '0.74rem',
                  fontWeight: 700,
                  color: '#7c3aed',
                  marginTop: '0.16rem',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {mobileFontLabel}
              </div>
              <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', marginTop: '0.12rem' }}>
                អក្សរ {config.mobileFontSizePx}px · UI {config.mobileUiScalePct}% · Logo/Icon {config.mobileIconScalePct}%
              </div>
            </div>
            {isMobileTab && (
              <span
                style={{
                  padding: '0.18rem 0.52rem',
                  borderRadius: '999px',
                  background: '#7c3aed',
                  color: '#ffffff',
                  fontSize: '0.7rem',
                  fontWeight: 800,
                  flexShrink: 0,
                }}
              >
                កំពុងកែ
              </span>
            )}
          </button>
        </div>
      </div>

      {/* 2. Google Font Choice for Selected Device */}
      <div className="glass-panel" style={{ padding: '1.35rem', borderRadius: '16px' }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.75rem',
            flexWrap: 'wrap',
            marginBottom: '1rem',
          }}
        >
          <div>
            <h2 style={{ margin: 0, fontSize: '1.08rem', fontWeight: 800, color: 'var(--text-primary)' }}>
              ម៉ូដពុម្ពអក្សរ (Google Font & Google Sans KH) — {deviceLabel}
            </h2>
            <p style={{ margin: '0.25rem 0 0', fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
              ជ្រើសរើសពុម្ពអក្សរ Google Font សម្រាប់{deviceLabel} (រួមទាំង Google Sans + Google Sans KH / Noto Sans Khmer)
            </p>
          </div>
          <span
            style={{
              padding: '0.28rem 0.7rem',
              borderRadius: '999px',
              background: isMobileTab ? 'rgba(124, 58, 237, 0.14)' : 'rgba(59, 130, 246, 0.12)',
              color: isMobileTab ? '#7c3aed' : '#2563eb',
              fontSize: '0.78rem',
              fontWeight: 700,
            }}
          >
            {resolveFontLabel(currentFontKey, currentCustomFontName)}
          </span>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(235px, 1fr))',
            gap: '0.75rem',
          }}
        >
          {APP_FONT_OPTIONS.map((opt) => {
            const active = currentFontKey === opt.key;
            return (
              <button
                key={opt.key}
                type="button"
                onClick={() => updateCurrentFontKey(opt.key)}
                style={{
                  textAlign: 'left',
                  padding: '0.85rem 0.95rem',
                  borderRadius: '12px',
                  border: active
                    ? isMobileTab
                      ? '2px solid #7c3aed'
                      : '2px solid var(--primary-color, #2563eb)'
                    : '1px solid var(--border-color)',
                  background: active
                    ? isMobileTab
                      ? 'rgba(124, 58, 237, 0.1)'
                      : 'rgba(59, 130, 246, 0.1)'
                    : 'var(--main-bg)',
                  color: 'var(--text-primary)',
                  cursor: 'pointer',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.32rem',
                  transition: 'all 0.15s ease',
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
                  <span
                    style={{
                      fontFamily: opt.cssFamily,
                      fontSize: '0.92rem',
                      fontWeight: 800,
                      color: active
                        ? isMobileTab
                          ? '#7c3aed'
                          : 'var(--primary-color, #2563eb)'
                        : 'var(--text-primary)',
                    }}
                  >
                    {opt.label}
                  </span>
                  {active && (
                    <AppIcon
                      name="check-circle"
                      size={16}
                      style={{
                        color: isMobileTab ? '#7c3aed' : 'var(--primary-color, #2563eb)',
                        flexShrink: 0,
                      }}
                    />
                  )}
                </div>
                <div
                  style={{
                    fontFamily: opt.cssFamily,
                    fontSize: '0.76rem',
                    color: 'var(--text-secondary)',
                    lineHeight: 1.4,
                  }}
                >
                  {opt.subtitle}
                </div>
                <div
                  style={{
                    fontFamily: opt.cssFamily,
                    fontSize: '0.85rem',
                    marginTop: '0.2rem',
                    paddingTop: '0.35rem',
                    borderTop: '1px dashed var(--border-color)',
                    color: 'var(--text-primary)',
                  }}
                >
                  សាលាអន្តរជាតិប្រេនស្តម • BSIS 123
                </div>
              </button>
            );
          })}
        </div>

        {currentFontKey === 'custom' && (
          <div
            style={{
              marginTop: '1rem',
              padding: '0.9rem 1rem',
              borderRadius: '12px',
              background: 'var(--main-bg)',
              border: '1px solid var(--border-color)',
            }}
          >
            <label
              style={{
                display: 'block',
                fontSize: '0.84rem',
                fontWeight: 700,
                color: 'var(--text-primary)',
                marginBottom: '0.45rem',
              }}
            >
              ឈ្មោះ Google Font ផ្ទាល់ខ្លួនសម្រាប់{deviceLabel} (ឧ. Poppins, Montserrat, Noto Sans)
            </label>
            <input
              type="text"
              className="input-field"
              value={currentCustomFontName}
              onChange={(e) => updateCurrentCustomFontName(e.target.value)}
              placeholder="វាយឈ្មោះ Google Font..."
            />
          </div>
        )}
      </div>

      {/* 3. App Font Size for Selected Device */}
      <ScaleControlCard
        title={`ទំហំអក្សរ — ${deviceLabel}`}
        description={`កែសម្រួលទំហំអក្សរគោលសម្រាប់${deviceLabel} ពី ${MIN_APP_FONT_SIZE_PX}px ដល់ ${MAX_APP_FONT_SIZE_PX}px`}
        unit="px"
        value={currentFontSizePx}
        min={MIN_APP_FONT_SIZE_PX}
        max={MAX_APP_FONT_SIZE_PX}
        step={1}
        presets={APP_FONT_SIZE_PRESETS.map((p) => ({ label: p.label, value: p.sizePx }))}
        badgeBg="rgba(16, 185, 129, 0.14)"
        badgeColor="#059669"
        onUpdate={updateCurrentFontSize}
      />

      {/* 4. UI Element Scale & Logo/Icon Scale for Selected Device */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))',
          gap: '1.15rem',
        }}
      >
        <ScaleControlCard
          title={`ទំហំធាតុ UI — ${deviceLabel}`}
          description={`សារ៉េទំហំប៊ូតុង ប្រអប់បញ្ចូល ម៉ឺនុយ និងគម្លាតពី ${MIN_APP_UI_SCALE_PCT}% ដល់ ${MAX_APP_UI_SCALE_PCT}%`}
          unit="%"
          value={currentUiScalePct}
          min={MIN_APP_UI_SCALE_PCT}
          max={MAX_APP_UI_SCALE_PCT}
          step={5}
          presets={APP_UI_SCALE_PRESETS.map((p) => ({ label: p.label, value: p.pct }))}
          badgeBg="rgba(59, 130, 246, 0.14)"
          badgeColor="#2563eb"
          onUpdate={updateCurrentUiScale}
        />

        <ScaleControlCard
          title={`ទំហំ Logo & អាយខុន — ${deviceLabel}`}
          description={`សារ៉េទំហំ Logo សាលា និងអាយខុនទូទាំងកម្មវិធីពី ${MIN_APP_ICON_SCALE_PCT}% ដល់ ${MAX_APP_ICON_SCALE_PCT}%`}
          unit="%"
          value={currentIconScalePct}
          min={MIN_APP_ICON_SCALE_PCT}
          max={MAX_APP_ICON_SCALE_PCT}
          step={5}
          presets={APP_ICON_SCALE_PRESETS.map((p) => ({ label: p.label, value: p.pct }))}
          badgeBg="rgba(168, 85, 247, 0.14)"
          badgeColor="#7c3aed"
          onUpdate={updateCurrentIconScale}
        />
      </div>

      {/* 5. Live Preview & Actions */}
      <div className="glass-panel" style={{ padding: '1.35rem', borderRadius: '16px' }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.5rem',
            flexWrap: 'wrap',
            marginBottom: '0.65rem',
          }}
        >
          <span style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
            មើលសាកល្បង ({deviceLabel})
          </span>
          <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
            អក្សរ {currentFontSizePx}px · UI {currentUiScalePct}% · Logo/Icon {currentIconScalePct}%
          </span>
        </div>

        <div
          style={{
            maxWidth: isMobileTab ? '410px' : '100%',
            margin: isMobileTab ? '0 auto' : '0',
            padding: '1rem 1.15rem',
            borderRadius: isMobileTab ? '18px' : '12px',
            background: 'var(--main-bg)',
            border: isMobileTab
              ? '2px solid rgba(124, 58, 237, 0.35)'
              : '1px solid var(--border-color)',
            fontFamily: activeCssFamily,
            fontSize: `${currentFontSizePx}px`,
            lineHeight: 1.6,
            '--app-ui-scale': (currentUiScalePct / 100).toFixed(2),
            '--app-icon-scale': (currentIconScalePct / 100).toFixed(2),
          } as React.CSSProperties}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginBottom: '0.45rem' }}>
            <span className="desktop-brand-badge" style={{ overflow: 'hidden' }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/logo.png" alt="BSIS Logo" />
            </span>
            <div style={{ fontSize: '1.15em', fontWeight: 800, color: 'var(--text-primary)' }}>
              សាលាអន្តរជាតិប្រេនស្តម — BSIS
            </div>
          </div>
          <p style={{ margin: '0.2rem 0 0.85rem', color: 'var(--text-secondary)' }}>
            នេះគឺជាទំហំអក្សរ ប៊ូតុង Logo និងអាយខុនសម្រាប់{deviceLabel} ({currentFontSizePx}px, UI {currentUiScalePct}%, Logo/Icon {currentIconScalePct}%)។
          </p>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.65rem',
              flexWrap: 'wrap',
              paddingTop: '0.75rem',
              borderTop: '1px dashed var(--border-color)',
            }}
          >
            <button type="button" className="btn btn-primary" style={{ gap: '0.4rem' }}>
              <AppIcon name="check" size={16} />
              ប៊ូតុងគោល
            </button>
            <button type="button" className="btn" style={{ gap: '0.4rem' }}>
              <AppIcon name="search" size={16} />
              ស្វែងរក
            </button>
            <span className="bookmark-pill active" style={{ cursor: 'default' }}>
              <span className="bookmark-pill-icon">
                <AppIcon name="home" size={15} />
              </span>
              <span className="bookmark-pill-label">ម៉ឺនុយរហ័ស</span>
            </span>
            <input
              type="text"
              readOnly
              value="ប្រអប់បញ្ចូល (Input)"
              className="input-field"
              style={{ width: 'auto', minWidth: '160px', flex: '0 1 210px' }}
            />
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.55rem',
                color: 'var(--text-secondary)',
              }}
            >
              <AppIcon name="bell" size={18} />
              <AppIcon name="users" size={18} />
              <AppIcon name="sliders" size={18} />
            </span>
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            justifyContent: 'flex-end',
            gap: '0.65rem',
            flexWrap: 'wrap',
            marginTop: '1.1rem',
          }}
        >
          <button
            type="button"
            onClick={onReset}
            className="btn"
            style={{
              background: 'var(--main-bg)',
              border: '1px solid var(--border-color)',
              color: 'var(--text-primary)',
            }}
          >
            ត្រឡប់លំនាំដើម
          </button>
          <button
            type="button"
            onClick={onSave}
            disabled={isSaving}
            className="btn btn-primary"
          >
            {isSaving ? 'កំពុងរក្សាទុក...' : 'រក្សាទុកពុម្ពអក្សរ និងទំហំ UI'}
          </button>
        </div>
      </div>
    </div>
  );
}

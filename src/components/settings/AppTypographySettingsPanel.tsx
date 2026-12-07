"use client";

import React from 'react';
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
  const activeCssFamily = resolveAppFontCss(config);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* 1. Google Font Choice */}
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
              ពុម្ពអក្សរកម្មវិធី (Google Font & Google Sans KH)
            </h2>
            <p style={{ margin: '0.25rem 0 0', fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
              ជ្រើសរើសពុម្ពអក្សរ Google Font ដែលប្រើទូទាំងកម្មវិធី (រួមទាំង Google Sans + Google Sans KH / Noto Sans Khmer)
            </p>
          </div>
          <span
            style={{
              padding: '0.28rem 0.7rem',
              borderRadius: '999px',
              background: 'rgba(59, 130, 246, 0.12)',
              color: '#2563eb',
              fontSize: '0.78rem',
              fontWeight: 700,
            }}
          >
            {APP_FONT_OPTIONS.find((o) => o.key === config.fontKey)?.label || 'Custom'}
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
            const active = config.fontKey === opt.key;
            return (
              <button
                key={opt.key}
                type="button"
                onClick={() => onChange({ ...config, fontKey: opt.key })}
                style={{
                  textAlign: 'left',
                  padding: '0.85rem 0.95rem',
                  borderRadius: '12px',
                  border: active
                    ? '2px solid var(--primary-color, #2563eb)'
                    : '1px solid var(--border-color)',
                  background: active
                    ? 'rgba(59, 130, 246, 0.1)'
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
                      color: active ? 'var(--primary-color, #2563eb)' : 'var(--text-primary)',
                    }}
                  >
                    {opt.label}
                  </span>
                  {active && (
                    <AppIcon
                      name="check-circle"
                      size={16}
                      style={{ color: 'var(--primary-color, #2563eb)', flexShrink: 0 }}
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

        {config.fontKey === 'custom' && (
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
              ឈ្មោះ Google Font ផ្ទាល់ខ្លួន (ឧ. Poppins, Montserrat, Noto Sans)
            </label>
            <input
              type="text"
              className="input-field"
              value={config.customFontName}
              onChange={(e) => onChange({ ...config, customFontName: e.target.value })}
              placeholder="វាយឈ្មោះ Google Font..."
            />
          </div>
        )}
      </div>

      {/* 2. App Font Size */}
      <ScaleControlCard
        title="ទំហំអក្សរទូទាំងកម្មវិធី (Font Size)"
        description={`កែសម្រួលទំហំអក្សរគោលពី ${MIN_APP_FONT_SIZE_PX}px ដល់ ${MAX_APP_FONT_SIZE_PX}px`}
        unit="px"
        value={config.fontSizePx}
        min={MIN_APP_FONT_SIZE_PX}
        max={MAX_APP_FONT_SIZE_PX}
        step={1}
        presets={APP_FONT_SIZE_PRESETS.map((p) => ({ label: p.label, value: p.sizePx }))}
        badgeBg="rgba(16, 185, 129, 0.14)"
        badgeColor="#059669"
        onUpdate={(nextPx) => onChange({ ...config, fontSizePx: clampAppFontSizePx(nextPx) })}
      />

      {/* 3. UI Element Scale (Buttons, Inputs, Menus & Cards) */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))',
          gap: '1.15rem',
        }}
      >
        <ScaleControlCard
          title="ទំហំធាតុ UI (Buttons, Inputs & Menus)"
          description={`សារ៉េទំហំប៊ូតុង ប្រអប់បញ្ចូល ម៉ឺនុយ និងគម្លាតពី ${MIN_APP_UI_SCALE_PCT}% ដល់ ${MAX_APP_UI_SCALE_PCT}%`}
          unit="%"
          value={config.uiScalePct}
          min={MIN_APP_UI_SCALE_PCT}
          max={MAX_APP_UI_SCALE_PCT}
          step={5}
          presets={APP_UI_SCALE_PRESETS.map((p) => ({ label: p.label, value: p.pct }))}
          badgeBg="rgba(59, 130, 246, 0.14)"
          badgeColor="#2563eb"
          onUpdate={(nextPct) => onChange({ ...config, uiScalePct: clampAppUiScalePct(nextPct) })}
        />

        <ScaleControlCard
          title="ទំហំអាយខុន (Icon Size)"
          description={`សារ៉េទំហំអាយខុនទូទាំងកម្មវិធីពី ${MIN_APP_ICON_SCALE_PCT}% ដល់ ${MAX_APP_ICON_SCALE_PCT}%`}
          unit="%"
          value={config.iconScalePct}
          min={MIN_APP_ICON_SCALE_PCT}
          max={MAX_APP_ICON_SCALE_PCT}
          step={5}
          presets={APP_ICON_SCALE_PRESETS.map((p) => ({ label: p.label, value: p.pct }))}
          badgeBg="rgba(168, 85, 247, 0.14)"
          badgeColor="#7c3aed"
          onUpdate={(nextPct) => onChange({ ...config, iconScalePct: clampAppIconScalePct(nextPct) })}
        />
      </div>

      {/* 4. Live Preview & Actions */}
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
            មើលសាកល្បង (Live Preview)
          </span>
          <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
            អក្សរ {config.fontSizePx}px · UI {config.uiScalePct}% · អាយខុន {config.iconScalePct}%
          </span>
        </div>

        <div
          style={{
            padding: '1rem 1.15rem',
            borderRadius: '12px',
            background: 'var(--main-bg)',
            border: '1px solid var(--border-color)',
            fontFamily: activeCssFamily,
            fontSize: `${config.fontSizePx}px`,
            lineHeight: 1.6,
            '--app-ui-scale': (config.uiScalePct / 100).toFixed(2),
            '--app-icon-scale': (config.iconScalePct / 100).toFixed(2),
          } as React.CSSProperties}
        >
          <div style={{ fontSize: '1.2em', fontWeight: 800, color: 'var(--text-primary)' }}>
            សាលាអន្តរជាតិប្រេនស្តម — BSIS Teacher & Student System
          </div>
          <p style={{ margin: '0.4rem 0 0.85rem', color: 'var(--text-secondary)' }}>
            នេះគឺជាទំហំអក្សរ ប៊ូតុង អាយខុន និងធាតុ UI ដែលនឹងបង្ហាញលើផ្ទាំងគ្រប់គ្រង ({config.fontSizePx}px, UI {config.uiScalePct}%, Icon {config.iconScalePct}%)។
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
              style={{ width: 'auto', minWidth: '175px', flex: '0 1 220px' }}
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

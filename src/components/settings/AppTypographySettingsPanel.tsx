"use client";

import React from 'react';
import { AppIcon } from '@/components/AppIcons';
import {
  APP_FONT_OPTIONS,
  APP_FONT_SIZE_PRESETS,
  AppTypographyConfig,
  MAX_APP_FONT_SIZE_PX,
  MIN_APP_FONT_SIZE_PX,
  clampAppFontSizePx,
  resolveAppFontCss,
} from '@/utils/appTypography';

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
              ទំហំអក្សរទូទាំងកម្មវិធី (Font Size)
            </h2>
            <p style={{ margin: '0.25rem 0 0', fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
              កែសម្រួលទំហំអក្សរគោលពី {MIN_APP_FONT_SIZE_PX}px ដល់ {MAX_APP_FONT_SIZE_PX}px
            </p>
          </div>
          <span
            style={{
              padding: '0.3rem 0.8rem',
              borderRadius: '999px',
              background: 'rgba(16, 185, 129, 0.14)',
              color: '#059669',
              fontSize: '0.88rem',
              fontWeight: 800,
            }}
          >
            {config.fontSizePx}px
          </span>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '1rem' }}>
          {APP_FONT_SIZE_PRESETS.map((preset) => {
            const active = config.fontSizePx === preset.sizePx;
            return (
              <button
                key={preset.sizePx}
                type="button"
                onClick={() => onChange({ ...config, fontSizePx: preset.sizePx })}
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
            onClick={() =>
              onChange({ ...config, fontSizePx: clampAppFontSizePx(config.fontSizePx - 1) })
            }
            disabled={config.fontSizePx <= MIN_APP_FONT_SIZE_PX}
            style={{
              width: '36px',
              height: '36px',
              borderRadius: '9px',
              border: '1px solid var(--border-color)',
              background: 'var(--main-bg)',
              color: 'var(--text-primary)',
              fontSize: '1.1rem',
              fontWeight: 800,
              cursor: config.fontSizePx <= MIN_APP_FONT_SIZE_PX ? 'not-allowed' : 'pointer',
              opacity: config.fontSizePx <= MIN_APP_FONT_SIZE_PX ? 0.45 : 1,
            }}
          >
            −
          </button>

          <input
            type="range"
            min={MIN_APP_FONT_SIZE_PX}
            max={MAX_APP_FONT_SIZE_PX}
            step={1}
            value={config.fontSizePx}
            onChange={(e) =>
              onChange({ ...config, fontSizePx: clampAppFontSizePx(e.target.value) })
            }
            style={{ flex: '1 1 220px', accentColor: 'var(--primary-color, #2563eb)', cursor: 'pointer' }}
          />

          <button
            type="button"
            onClick={() =>
              onChange({ ...config, fontSizePx: clampAppFontSizePx(config.fontSizePx + 1) })
            }
            disabled={config.fontSizePx >= MAX_APP_FONT_SIZE_PX}
            style={{
              width: '36px',
              height: '36px',
              borderRadius: '9px',
              border: '1px solid var(--border-color)',
              background: 'var(--main-bg)',
              color: 'var(--text-primary)',
              fontSize: '1.1rem',
              fontWeight: 800,
              cursor: config.fontSizePx >= MAX_APP_FONT_SIZE_PX ? 'not-allowed' : 'pointer',
              opacity: config.fontSizePx >= MAX_APP_FONT_SIZE_PX ? 0.45 : 1,
            }}
          >
            +
          </button>
        </div>
      </div>

      {/* 3. Live Preview & Actions */}
      <div className="glass-panel" style={{ padding: '1.35rem', borderRadius: '16px' }}>
        <div
          style={{
            fontSize: '0.82rem',
            fontWeight: 700,
            color: 'var(--text-secondary)',
            marginBottom: '0.65rem',
          }}
        >
          មើលសាកល្បង (Live Preview)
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
          }}
        >
          <div style={{ fontSize: '1.2em', fontWeight: 800, color: 'var(--text-primary)' }}>
            សាលាអន្តរជាតិប្រេនស្តម — BSIS Teacher & Student System
          </div>
          <p style={{ margin: '0.4rem 0 0', color: 'var(--text-secondary)' }}>
            នេះគឺជាទំហំ និងពុម្ពអក្សរដែលនឹងបង្ហាញលើផ្ទាំងគ្រប់គ្រង តារាងពិន្ទុ និងទម្រង់បំពេញទូទាំងប្រព័ន្ធ ({config.fontSizePx}px)។
          </p>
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
            {isSaving ? 'កំពុងរក្សាទុក...' : 'រក្សាទុកពុម្ពអក្សរ និងទំហំ'}
          </button>
        </div>
      </div>
    </div>
  );
}

"use client";

import React, { useEffect, useRef } from 'react';
import { AppIcon } from '@/components/AppIcons';
import {
  BUILTIN_RICH_FONT_CHOICES,
  formatLocalFontFamilyCss,
} from '@/components/scores/certificateRichText';
import {
  CM_TO_PX,
  FloatingRepeatRole,
  FloatingStrokeStyle,
  HEADER_FOOTER_TOKEN_DEFS,
  HeaderFooterTokenContext,
  LessonPrintPage,
  PrintFloatingElement,
  getPageDimensions,
  resolveHeaderFooterTokens,
  sanitizePrintDocHtml,
} from './printDocTypes';
import { getFloatingElementBoxStyle } from './PrintDocPageRenderer';
import { DOC_FONT_SIZES_PT } from './printDocDomCommands';

const MM_TO_PX = CM_TO_PX / 10;

const FLOATING_FILL_SWATCHES = [
  'transparent',
  '#ffffff',
  '#f8fafc',
  '#eff6ff',
  '#fefce8',
  '#ecfdf5',
  '#f5f3ff',
  '#fef2f2',
  '#fff7ed',
  '#e2e8f0',
  '#1e293b',
];

const FLOATING_STROKE_SWATCHES = [
  '#0f172a',
  '#334155',
  '#94a3b8',
  '#2563eb',
  '#1e3a8a',
  '#059669',
  '#d97706',
  '#dc2626',
  '#7c3aed',
];

const pillStyle: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: '0.2rem',
  height: '24px',
  padding: '0 0.4rem',
  borderRadius: '5px',
  borderWidth: '1px',
  borderStyle: 'solid',
  borderColor: '#cbd5e1',
  background: '#ffffff',
  color: '#0f172a',
  fontSize: '0.72rem',
  fontWeight: 600,
  cursor: 'pointer',
  whiteSpace: 'nowrap',
};

export interface FloatingElementInspectorBarProps {
  element: PrintFloatingElement;
  onUpdate: (patch: Partial<PrintFloatingElement>) => void;
  onSetRepeatRole?: (role: FloatingRepeatRole) => void;
  onBringForward: () => void;
  onSendBackward: () => void;
  onDuplicate: () => void;
  onCopy?: () => void;
  onCut?: () => void;
  onPaste?: () => void;
  hasCopiedElement?: boolean;
  onInjectToken?: (token: string) => void;
  onDelete: () => void;
  onClose: () => void;
}

export function FloatingElementInspectorBar({
  element,
  onUpdate,
  onSetRepeatRole,
  onBringForward,
  onSendBackward,
  onDuplicate,
  onCopy,
  onCut,
  onPaste,
  hasCopiedElement,
  onInjectToken,
  onDelete,
  onClose,
}: FloatingElementInspectorBarProps) {
  const kindLabel =
    element.kind === 'textbox'
      ? 'ប្រអប់អក្សរ (Textbox)'
      : element.kind === 'callout'
      ? 'ប្រអប់ចំណាំ (Note Box)'
      : 'រូបភាពអូសផ្លាស់ទី (Image)';

  return (
    <div
      className="bsis-floating-inspector-bar"
      style={{
        background: '#fffbeb',
        borderBottom: '1px solid #fde68a',
        padding: '0.45rem 0.65rem',
        display: 'flex',
        flexDirection: 'column',
        gap: '0.4rem',
        fontSize: '0.73rem',
        color: '#0f172a',
        maxHeight: '148px',
        overflowY: 'auto',
        WebkitOverflowScrolling: 'touch',
      }}
    >
      {/* Row A: Element label, Fill, Opacity, Stroke, Thickness, Radius, Padding, Shadow */}
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.32rem' }}>
        <span style={{ fontWeight: 800, color: '#b45309', marginRight: '0.15rem' }}>
          {kindLabel}
        </span>

        {/* Fill Color + Swatches + Transparent */}
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', fontWeight: 700 }}>
          <span>Fill:</span>
          <input
            type="color"
            value={element.fillColor === 'transparent' ? '#ffffff' : element.fillColor}
            onChange={(e) => onUpdate({ fillColor: e.target.value })}
            style={{ width: '24px', height: '22px', border: '1px solid #cbd5e1', borderRadius: '4px', cursor: 'pointer', padding: 0 }}
            title="ពណ៌ផ្ទៃខាងក្នុង (Fill)"
          />
        </label>
        <button
          type="button"
          onClick={() => onUpdate({ fillColor: 'transparent' })}
          style={{
            ...pillStyle,
            borderColor: element.fillColor === 'transparent' ? '#4f46e5' : '#cbd5e1',
            background: element.fillColor === 'transparent' ? '#eef2ff' : '#ffffff',
          }}
          title="ផ្ទៃថ្លា (No Fill)"
        >
          ថ្លា
        </button>
        <div style={{ display: 'inline-flex', gap: '2px', alignItems: 'center' }}>
          {FLOATING_FILL_SWATCHES.slice(1, 7).map((hex) => (
            <button
              key={hex}
              type="button"
              onClick={() => onUpdate({ fillColor: hex })}
              style={{
                width: '22px',
                height: '22px',
                borderRadius: '4px',
                border: element.fillColor === hex ? '2px solid #4f46e5' : '1px solid #cbd5e1',
                background: hex,
                cursor: 'pointer',
                padding: 0,
              }}
              title={`Fill ${hex}`}
            />
          ))}
        </div>

        {/* Fill Opacity */}
        {element.fillColor !== 'transparent' && (
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
            <span>ថ្លា {Math.round((element.fillOpacity ?? 1) * 100)}%</span>
            <input
              type="range"
              min={10}
              max={100}
              step={5}
              value={Math.round((element.fillOpacity ?? 1) * 100)}
              onChange={(e) => onUpdate({ fillOpacity: Number(e.target.value) / 100 })}
              style={{ width: '54px' }}
            />
          </label>
        )}

        <span style={{ width: '1px', height: '18px', background: '#fcd34d', margin: '0 2px' }} />

        {/* Stroke Color, Style & Thickness */}
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', fontWeight: 700 }}>
          <span>Stroke:</span>
          <input
            type="color"
            value={element.strokeColor || '#334155'}
            onChange={(e) =>
              onUpdate({
                strokeColor: e.target.value,
                calloutAccent: element.kind === 'callout' ? e.target.value : element.calloutAccent,
                strokeStyle: element.strokeStyle === 'none' ? 'solid' : element.strokeStyle,
                strokeWidthPt: element.strokeWidthPt <= 0 ? 1 : element.strokeWidthPt,
              })
            }
            style={{ width: '24px', height: '22px', border: '1px solid #cbd5e1', borderRadius: '4px', cursor: 'pointer', padding: 0 }}
            title="ពណ៌ស៊ុម (Stroke Color)"
          />
        </label>
        <div style={{ display: 'inline-flex', gap: '2px', alignItems: 'center' }}>
          {FLOATING_STROKE_SWATCHES.slice(0, 6).map((hex) => (
            <button
              key={hex}
              type="button"
              onClick={() =>
                onUpdate({
                  strokeColor: hex,
                  calloutAccent: element.kind === 'callout' ? hex : element.calloutAccent,
                  strokeStyle: element.strokeStyle === 'none' ? 'solid' : element.strokeStyle,
                  strokeWidthPt: element.strokeWidthPt <= 0 ? 1 : element.strokeWidthPt,
                })
              }
              style={{
                width: '22px',
                height: '22px',
                borderRadius: '4px',
                border: element.strokeColor === hex ? '2px solid #000' : '1px solid rgba(0,0,0,0.2)',
                background: hex,
                cursor: 'pointer',
                padding: 0,
              }}
              title={`Stroke ${hex}`}
            />
          ))}
        </div>

        <select
          aria-label="ប្រភេទបន្ទាត់ Stroke"
          value={element.strokeStyle}
          onChange={(e) => {
            const st = e.target.value as FloatingStrokeStyle;
            onUpdate({
              strokeStyle: st,
              strokeWidthPt: st === 'none' ? 0 : Math.max(0.5, element.strokeWidthPt || 1),
            });
          }}
          style={{ height: '24px', borderRadius: '5px', border: '1px solid #cbd5e1', background: '#fff', fontSize: '0.72rem' }}
        >
          <option value="none">គ្មានស៊ុម</option>
          <option value="solid">បន្ទាត់ត្រង់</option>
          <option value="dashed">បន្ទាត់ដាច់ៗ</option>
          <option value="dotted">បន្ទាត់ចំណុច</option>
          <option value="double">បន្ទាត់ពីរជាន់</option>
        </select>

        {/* Stroke Thickness (pt) */}
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
          <span>កម្រាស់:</span>
          <select
            aria-label="កម្រាស់ Stroke"
            value={String(element.strokeWidthPt)}
            onChange={(e) => {
              const w = Number(e.target.value);
              onUpdate({
                strokeWidthPt: w,
                strokeStyle: w <= 0 ? 'none' : element.strokeStyle === 'none' ? 'solid' : element.strokeStyle,
              });
            }}
            style={{ height: '24px', borderRadius: '5px', border: '1px solid #cbd5e1', background: '#fff', fontSize: '0.72rem' }}
          >
            {[0, 0.5, 1, 1.5, 2, 2.5, 3, 4, 5, 6].map((pt) => (
              <option key={pt} value={pt}>
                {pt}pt
              </option>
            ))}
          </select>
        </label>

        {/* Corner Radius & Padding */}
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
          <span>កោង:</span>
          <input
            type="number"
            min={0}
            max={25}
            step={1}
            value={element.borderRadiusMm}
            onChange={(e) => onUpdate({ borderRadiusMm: Math.max(0, Number(e.target.value) || 0) })}
            style={{ width: '40px', height: '24px', padding: '0 3px', borderRadius: '5px', border: '1px solid #cbd5e1', fontSize: '0.72rem' }}
          />
          <span>mm</span>
        </label>

        <label style={{ display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
          <span>Pad:</span>
          <input
            type="number"
            min={0}
            max={15}
            step={0.5}
            value={element.paddingMm}
            onChange={(e) => onUpdate({ paddingMm: Math.max(0, Number(e.target.value) || 0) })}
            style={{ width: '40px', height: '24px', padding: '0 3px', borderRadius: '5px', border: '1px solid #cbd5e1', fontSize: '0.72rem' }}
          />
        </label>

        <button
          type="button"
          onClick={() => onUpdate({ shadow: !element.shadow })}
          style={{
            ...pillStyle,
            background: element.shadow ? '#fef3c7' : '#ffffff',
            borderColor: element.shadow ? '#f59e0b' : '#cbd5e1',
          }}
        >
          ស្រមោល
        </button>

        {/* Repeat Role: Turn any Image or Textbox into a Header or Footer repeated across pages */}
        {onSetRepeatRole && (
          <>
            <span style={{ width: '1px', height: '18px', background: '#fcd34d', margin: '0 2px' }} />
            <div
              style={{
                display: 'inline-flex',
                borderRadius: '5px',
                overflow: 'hidden',
                border: '1px solid #cbd5e1',
                background: '#ffffff',
              }}
              title="កំណត់រូបភាព ឬ Textbox នេះជា Header ឬ Footer (បង្ហាញដូចគ្នាគ្រប់ទំព័រ & រក្សាទុកក្នុង Preset)"
            >
              {(
                [
                  { id: 'none', label: 'ធម្មតា' },
                  { id: 'header', label: 'Header' },
                  { id: 'footer', label: 'Footer' },
                ] as { id: FloatingRepeatRole; label: string }[]
              ).map((r, rIdx) => {
                const active = (element.repeatRole || 'none') === r.id;
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => onSetRepeatRole(r.id)}
                    style={{
                      height: '22px',
                      padding: '0 0.42rem',
                      border: 'none',
                      borderLeft: rIdx > 0 ? '1px solid #cbd5e1' : 'none',
                      background: active
                        ? r.id === 'header'
                          ? '#2563eb'
                          : r.id === 'footer'
                          ? '#059669'
                          : '#334155'
                        : '#ffffff',
                      color: active ? '#ffffff' : '#334155',
                      fontSize: '0.7rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    {r.label}
                  </button>
                );
              })}
            </div>
          </>
        )}

        {/* Actions */}
        <div style={{ marginLeft: 'auto', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
          <span style={{ fontSize: '0.68rem', color: '#64748b' }}>
            X:{Math.round(element.xMm)} Y:{Math.round(element.yMm)} W:{Math.round(element.widthMm)}mm
          </span>
          <button type="button" onClick={onBringForward} style={pillStyle} title="នាំមកខាងមុខ">មុខ</button>
          <button type="button" onClick={onSendBackward} style={pillStyle} title="ដាក់ទៅខាងក្រោយ">ក្រោយ</button>
          {onCopy && (
            <button
              type="button"
              onClick={onCopy}
              style={{ ...pillStyle, background: '#eff6ff', borderColor: '#93c5fd', color: '#1d4ed8' }}
              title="ចម្លងប្រអប់នេះទៅទំព័រផ្សេង (Ctrl+C)"
            >
              <AppIcon name="copy" size={11} />
              <span>Copy</span>
            </button>
          )}
          {onCut && (
            <button
              type="button"
              onClick={onCut}
              style={{ ...pillStyle, background: '#fef3c7', borderColor: '#fcd34d', color: '#92400e' }}
              title="កាត់ប្រអប់នេះទៅបិទភ្ជាប់លើទំព័រផ្សេង (Ctrl+X)"
            >
              <span>Cut</span>
            </button>
          )}
          {hasCopiedElement && onPaste && (
            <button
              type="button"
              onClick={onPaste}
              style={{ ...pillStyle, background: '#ecfdf5', borderColor: '#6ee7b7', color: '#047857' }}
              title="បិទភ្ជាប់ប្រអប់ដែលបានចម្លង (Ctrl+V)"
            >
              <span>Paste</span>
            </button>
          )}
          <button type="button" onClick={onDuplicate} style={pillStyle} title="ចម្លងស្ទួនលើទំព័រដដែល">
            <span>+ស្ទួន</span>
          </button>
          <button
            type="button"
            onClick={onDelete}
            style={{ ...pillStyle, background: '#fee2e2', borderColor: '#fecaca', color: '#dc2626' }}
            title="លុបប្រអប់នេះ"
          >
            <AppIcon name="trash" size={12} />
          </button>
          <button type="button" onClick={onClose} style={pillStyle} title="បិទការជ្រើស">
            <AppIcon name="x" size={12} />
          </button>
        </div>
      </div>

      {/* Row B: Typography controls for Textbox & Callout, or ObjectFit for Image */}
      {element.kind !== 'image' ? (
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.3rem', borderTop: '1px solid #fde68a', paddingTop: '0.35rem' }}>
          <select
            aria-label="ពុម្ពអក្សរ Textbox"
            value={element.fontFamily || "'Kantumruy Pro', sans-serif"}
            onChange={(e) => {
              const v = e.target.value;
              if (v === '__custom__') {
                const name = window.prompt('វាយឈ្មោះ Font ក្នុងម៉ាស៊ីន (PC):');
                if (name && name.trim()) onUpdate({ fontFamily: formatLocalFontFamilyCss(name.trim()) });
                return;
              }
              onUpdate({ fontFamily: v });
            }}
            style={{ height: '24px', maxWidth: '175px', borderRadius: '5px', border: '1px solid #cbd5e1', background: '#fff', fontSize: '0.72rem' }}
          >
            <optgroup label="ពុម្ពអក្សរចិន & Pinyin (Webfonts)">
              {BUILTIN_RICH_FONT_CHOICES.filter((f) => f.group === 'chinese_web').map((f) => (
                <option key={f.value} value={f.value}>{f.label}</option>
              ))}
            </optgroup>
            <optgroup label="ពុម្ពអក្សរខ្មែរ (Google Fonts)">
              {BUILTIN_RICH_FONT_CHOICES.filter((f) => f.group === 'khmer_web').map((f) => (
                <option key={f.value} value={f.value}>{f.label}</option>
              ))}
            </optgroup>
            <optgroup label="ពុម្ពអក្សរខ្មែរ (PC)">
              {BUILTIN_RICH_FONT_CHOICES.filter((f) => f.group === 'khmer_pc').map((f) => (
                <option key={f.value} value={f.value}>{f.label}</option>
              ))}
            </optgroup>
            <optgroup label="English Fonts">
              {BUILTIN_RICH_FONT_CHOICES.filter((f) => f.group === 'english_web' || f.group === 'english_pc').map((f) => (
                <option key={f.value} value={f.value}>{f.label}</option>
              ))}
            </optgroup>
            <option value="__custom__">+ Font ផ្ទាល់ខ្លួន...</option>
          </select>

          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '2px' }}>
            <button
              type="button"
              onClick={() => {
                const cur = element.fontSizePt || 11;
                const step = cur <= 6 ? 0.5 : 1;
                onUpdate({ fontSizePt: Math.max(3, Number((cur - step).toFixed(1))) });
              }}
              style={{ ...pillStyle, padding: '0 5px', fontWeight: 700 }}
              title="បន្ថយទំហំអក្សរ (រហូតដល់ 3pt)"
            >
              A−
            </button>
            <select
              aria-label="ទំហំអក្សរ Textbox"
              value={String(element.fontSizePt || 11)}
              onChange={(e) => onUpdate({ fontSizePt: Math.max(3, Number(e.target.value) || 11) })}
              style={{ height: '24px', borderRadius: '5px', border: '1px solid #cbd5e1', background: '#fff', fontSize: '0.72rem' }}
            >
              {element.fontSizePt && !DOC_FONT_SIZES_PT.includes(element.fontSizePt) ? (
                <option value={String(element.fontSizePt)}>{element.fontSizePt}pt</option>
              ) : null}
              {DOC_FONT_SIZES_PT.map((sz) => (
                <option key={sz} value={sz}>{sz}pt</option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => {
                const cur = element.fontSizePt || 11;
                const step = cur < 6 ? 0.5 : 1;
                onUpdate({ fontSizePt: Math.min(96, Number((cur + step).toFixed(1))) });
              }}
              style={{ ...pillStyle, padding: '0 5px', fontWeight: 700 }}
              title="បង្កើនទំហំអក្សរ"
            >
              A+
            </button>
          </div>

          <label style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', fontWeight: 600 }}>
            <span>អក្សរ:</span>
            <input
              type="color"
              value={element.textColor || '#0f172a'}
              onChange={(e) => onUpdate({ textColor: e.target.value })}
              style={{ width: '22px', height: '22px', border: '1px solid #cbd5e1', borderRadius: '4px', padding: 0 }}
            />
          </label>

          <button
            type="button"
            onClick={() => onUpdate({ fontWeight: element.fontWeight === 'bold' ? 'normal' : 'bold' })}
            style={{
              ...pillStyle,
              fontWeight: 900,
              background: element.fontWeight === 'bold' ? '#e0e7ff' : '#fff',
              borderColor: element.fontWeight === 'bold' ? '#6366f1' : '#cbd5e1',
            }}
          >
            B
          </button>

          {(['left', 'center', 'right', 'justify'] as const).map((al) => (
            <button
              key={al}
              type="button"
              onClick={() => onUpdate({ textAlign: al })}
              style={{
                ...pillStyle,
                background: element.textAlign === al ? '#e0e7ff' : '#fff',
                borderColor: element.textAlign === al ? '#6366f1' : '#cbd5e1',
              }}
            >
              {al === 'left' ? 'ឆ្វេង' : al === 'center' ? 'កណ្តាល' : al === 'right' ? 'ស្តាំ' : 'ស្មើ'}
            </button>
          ))}

          <label style={{ display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
            <span>បន្ទាត់:</span>
            <input
              type="number"
              min={0.8}
              max={2.8}
              step={0.1}
              value={element.lineHeight || 1.45}
              onChange={(e) => onUpdate({ lineHeight: Math.max(0.8, Number(e.target.value) || 1.4) })}
              style={{ width: '44px', height: '24px', borderRadius: '5px', border: '1px solid #cbd5e1', padding: '0 3px', fontSize: '0.72rem' }}
            />
          </label>

          <label style={{ display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
            <span>គម្លាតអក្សរ:</span>
            <input
              type="number"
              min={-1}
              max={8}
              step={0.5}
              value={element.letterSpacingPx || 0}
              onChange={(e) => onUpdate({ letterSpacingPx: Number(e.target.value) || 0 })}
              style={{ width: '44px', height: '24px', borderRadius: '5px', border: '1px solid #cbd5e1', padding: '0 3px', fontSize: '0.72rem' }}
            />
            <span>px</span>
          </label>

          {element.kind === 'callout' && (
            <input
              type="text"
              value={element.calloutTitle || ''}
              onChange={(e) => onUpdate({ calloutTitle: e.target.value })}
              placeholder="ចំណងជើងប្រអប់ចំណាំ..."
              style={{ height: '24px', width: '150px', borderRadius: '5px', border: '1px solid #cbd5e1', padding: '0 6px', fontSize: '0.72rem' }}
            />
          )}

          {element.heightMm ? (
            <button type="button" onClick={() => onUpdate({ heightMm: undefined })} style={pillStyle}>
              កម្ពស់ Auto
            </button>
          ) : null}

          <span
            style={{
              fontSize: '0.68rem',
              fontWeight: 700,
              color: '#4f46e5',
              background: '#eef2ff',
              border: '1px solid #c7d2fe',
              borderRadius: '5px',
              padding: '2px 6px',
            }}
            title="លោកអ្នកអាចប្រើឧបករណ៍ Toolbar ខាងលើ (B, I, U, Color, Spacing, Alignment, Font, 3pt...) សម្រាប់អក្សរក្នុង Textbox នេះបានដូចអត្ថបទធម្មតា!"
          >
            ✨ កែអក្សរពី Toolbar ខាងលើបាន (3pt+)
          </span>

          {(element.repeatRole === 'header' || element.repeatRole === 'footer') && onInjectToken ? (
            <div
              style={{
                width: '100%',
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                gap: '0.28rem',
                paddingTop: '0.25rem',
                borderTop: '1px dashed #fcd34d',
              }}
            >
              <span style={{ fontWeight: 700, color: '#1d4ed8', fontSize: '0.7rem' }}>
                បញ្ចូល ({element.repeatRole === 'header' ? 'Header' : 'Footer'}):
              </span>
              {HEADER_FOOTER_TOKEN_DEFS.map((tok) => (
                <button
                  key={tok.token}
                  type="button"
                  onClick={() => onInjectToken(tok.token)}
                  style={{
                    ...pillStyle,
                    height: '22px',
                    fontSize: '0.68rem',
                    borderColor: '#93c5fd',
                    background: '#eff6ff',
                    color: '#1e40af',
                  }}
                  title={`បញ្ចូល ${tok.hint} (${tok.token})`}
                >
                  + {tok.label}
                </button>
              ))}
            </div>
          ) : null}
        </div>
      ) : (
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.35rem', borderTop: '1px solid #fde68a', paddingTop: '0.35rem' }}>
          <span style={{ fontWeight: 600 }}>សមាមាត្ររូប:</span>
          {(['contain', 'cover', 'fill'] as const).map((fit) => (
            <button
              key={fit}
              type="button"
              onClick={() => onUpdate({ objectFit: fit })}
              style={{
                ...pillStyle,
                background: (element.objectFit || 'contain') === fit ? '#e0e7ff' : '#fff',
                borderColor: (element.objectFit || 'contain') === fit ? '#6366f1' : '#cbd5e1',
              }}
            >
              {fit === 'contain' ? 'ដើម (Contain)' : fit === 'cover' ? 'ពេញប្រអប់ (Cover)' : 'ទាញពេញ (Fill)'}
            </button>
          ))}
          {element.heightMm ? (
            <button type="button" onClick={() => onUpdate({ heightMm: undefined })} style={pillStyle}>
              កម្ពស់ Auto
            </button>
          ) : null}

          <span
            style={{
              fontSize: '0.68rem',
              fontWeight: 700,
              color: '#4f46e5',
              background: '#eef2ff',
              border: '1px solid #c7d2fe',
              borderRadius: '5px',
              padding: '2px 6px',
            }}
            title="លោកអ្នកអាចប្រើឧបករណ៍ Toolbar ខាងលើ (B, I, U, Color, Spacing, Alignment, Font, 3pt...) សម្រាប់អក្សរក្នុង Textbox នេះបានដូចអត្ថបទធម្មតា!"
          >
            ✨ កែអក្សរពី Toolbar ខាងលើបាន (3pt+)
          </span>

          {(element.repeatRole === 'header' || element.repeatRole === 'footer') && onInjectToken ? (
            <div
              style={{
                width: '100%',
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                gap: '0.28rem',
                paddingTop: '0.25rem',
                borderTop: '1px dashed #fcd34d',
              }}
            >
              <span style={{ fontWeight: 700, color: '#1d4ed8', fontSize: '0.7rem' }}>
                បញ្ចូល ({element.repeatRole === 'header' ? 'Header' : 'Footer'}):
              </span>
              {HEADER_FOOTER_TOKEN_DEFS.map((tok) => (
                <button
                  key={tok.token}
                  type="button"
                  onClick={() => onInjectToken(tok.token)}
                  style={{
                    ...pillStyle,
                    height: '22px',
                    fontSize: '0.68rem',
                    borderColor: '#93c5fd',
                    background: '#eff6ff',
                    color: '#1e40af',
                  }}
                  title={`បញ្ចូល ${tok.hint} (${tok.token})`}
                >
                  + {tok.label}
                </button>
              ))}
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}

interface FloatingEditableBodyProps {
  elementId: string;
  html: string;
  onChangeHtml: (nextHtml: string) => void;
  onBodyContextUpdate?: (elementId: string, bodyEl: HTMLDivElement) => void;
}

function FloatingEditableBody({
  elementId,
  html,
  onChangeHtml,
  onBodyContextUpdate,
}: FloatingEditableBodyProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const lastHtmlRef = useRef<string>('');

  useEffect(() => {
    if (!ref.current) return;
    if (lastHtmlRef.current !== html && ref.current.innerHTML !== html) {
      ref.current.innerHTML = html || '<p style="margin:0;"><br /></p>';
      lastHtmlRef.current = html;
    }
  }, [html]);

  return (
    <div
      ref={ref}
      contentEditable
      suppressContentEditableWarning
      className="bsis-print-doc-content"
      data-floating-editable-id={elementId}
      onFocus={(e) => onBodyContextUpdate?.(elementId, e.currentTarget)}
      onClick={(e) => onBodyContextUpdate?.(elementId, e.currentTarget)}
      onKeyUp={(e) => onBodyContextUpdate?.(elementId, e.currentTarget)}
      onMouseUp={(e) => onBodyContextUpdate?.(elementId, e.currentTarget)}
      onTouchEnd={(e) => onBodyContextUpdate?.(elementId, e.currentTarget)}
      onInput={(e) => {
        const next = e.currentTarget.innerHTML;
        lastHtmlRef.current = next;
        onChangeHtml(next);
        onBodyContextUpdate?.(elementId, e.currentTarget);
      }}
      onPointerDown={(e) => e.stopPropagation()}
      style={{
        outline: 'none',
        minHeight: '14px',
        cursor: 'text',
        userSelect: 'text',
      }}
    />
  );
}

export interface PrintDocFloatingLayerProps {
  page: LessonPrintPage;
  effectiveZoom: number;
  selectedId: string | null;
  readOnly?: boolean;
  pageNumber?: number;
  totalPages?: number;
  tokenContext?: HeaderFooterTokenContext;
  onSelect: (id: string | null) => void;
  onUpdateElement: (id: string, patch: Partial<PrintFloatingElement>) => void;
  onBodyContextUpdate?: (elementId: string, bodyEl: HTMLDivElement) => void;
  onCrossPageHover?: (targetPageId: string | null) => void;
  onDraggingChange?: (dragging: boolean) => void;
  onMoveToOtherPage?: (
    elementId: string,
    targetPageId: string,
    targetXMm?: number,
    targetYMm?: number
  ) => void;
}

function hitTestDropPage(
  clientX: number,
  clientY: number,
  sourcePageId: string
): { targetPageId: string; rect: DOMRect; isSidebar: boolean } | null {
  // 1. Check stacked Google Docs paper sheets on the canvas
  const sheets = document.querySelectorAll<HTMLElement>('[data-print-drop-page-id]');
  for (const sheet of Array.from(sheets)) {
    const pid = sheet.getAttribute('data-print-drop-page-id');
    if (!pid) continue;
    const rect = sheet.getBoundingClientRect();
    if (
      clientX >= rect.left &&
      clientX <= rect.right &&
      clientY >= rect.top &&
      clientY <= rect.bottom
    ) {
      return pid === sourcePageId ? null : { targetPageId: pid, rect, isSidebar: false };
    }
  }
  // 2. Also allow dropping onto any page card in the left sidebar (works even for non-linked pages!)
  const sideCards = document.querySelectorAll<HTMLElement>('[data-sidebar-drop-page-id]');
  for (const card of Array.from(sideCards)) {
    const pid = card.getAttribute('data-sidebar-drop-page-id');
    if (!pid || pid === sourcePageId) continue;
    const rect = card.getBoundingClientRect();
    if (
      clientX >= rect.left &&
      clientX <= rect.right &&
      clientY >= rect.top &&
      clientY <= rect.bottom
    ) {
      return { targetPageId: pid, rect, isSidebar: true };
    }
  }
  return null;
}

export default function PrintDocFloatingLayer({
  page,
  effectiveZoom,
  selectedId,
  readOnly = false,
  pageNumber = 1,
  totalPages = 1,
  tokenContext,
  onSelect,
  onUpdateElement,
  onBodyContextUpdate,
  onCrossPageHover,
  onDraggingChange,
  onMoveToOtherPage,
}: PrintDocFloatingLayerProps) {
  const items = page.floatingItems || [];
  const dims = getPageDimensions(page.template, page.orientation);
  const pageWMm = dims.widthCm * 10;
  const pageHMm = dims.heightCm * 10;
  const startNum = page.pageNumberStart ?? 1;
  const displayPageNum = startNum + (Math.max(1, pageNumber) - 1);
  const displayTotal = startNum + (Math.max(1, totalPages) - 1);
  const mergedTokenContext: HeaderFooterTokenContext = {
    ...tokenContext,
    printPageName: tokenContext?.printPageName || page.title,
    docName: tokenContext?.docName || page.title,
  };

  if (items.length === 0) return null;

  const startPointerInteraction = (
    e: React.PointerEvent,
    el: PrintFloatingElement,
    mode: 'drag' | 'resize'
  ) => {
    if (readOnly) return;
    e.preventDefault();
    e.stopPropagation();
    onSelect(el.id);

    const startClientX = e.clientX;
    const startClientY = e.clientY;
    const origX = el.xMm;
    const origY = el.yMm;
    const origW = el.widthMm;
    const boxEl = (e.currentTarget as HTMLElement).closest('[data-floating-box]') as HTMLElement | null;
    const boxRect = boxEl ? boxEl.getBoundingClientRect() : null;
    const grabOffsetXPx = boxRect ? startClientX - boxRect.left : 0;
    const grabOffsetYPx = boxRect ? startClientY - boxRect.top : 0;
    const origH =
      el.heightMm ??
      (boxEl ? Number((boxEl.offsetHeight / MM_TO_PX).toFixed(1)) : 28);

    const pxPerMm = Math.max(0.5, MM_TO_PX * effectiveZoom);
    let lastHoverTargetId: string | null = null;
    let movedOutOfSourceBounds = false;

    if (mode === 'drag') {
      onDraggingChange?.(true);
    }

    const onMove = (ev: PointerEvent) => {
      const dxMm = (ev.clientX - startClientX) / pxPerMm;
      const dyMm = (ev.clientY - startClientY) / pxPerMm;

      if (mode === 'drag') {
        const rawX = Number((origX + dxMm).toFixed(1));
        const rawY = Number((origY + dyMm).toFixed(1));
        const hit = onMoveToOtherPage ? hitTestDropPage(ev.clientX, ev.clientY, page.id) : null;

        if (hit) {
          movedOutOfSourceBounds = true;
          if (lastHoverTargetId !== hit.targetPageId) {
            lastHoverTargetId = hit.targetPageId;
            onCrossPageHover?.(hit.targetPageId);
          }
          // Let box glide freely across the page boundary while dragging onto another page!
          onUpdateElement(el.id, { xMm: rawX, yMm: rawY });
        } else {
          if (lastHoverTargetId !== null) {
            lastHoverTargetId = null;
            onCrossPageHover?.(null);
          }
          // Check if pointer is currently outside the source sheet (e.g. crossing the gap between pages)
          const sourceSheet = document.querySelector<HTMLElement>(
            `[data-print-drop-page-id="${page.id}"]`
          );
          const sRect = sourceSheet?.getBoundingClientRect();
          const inSource =
            !sRect ||
            (ev.clientX >= sRect.left - 8 &&
              ev.clientX <= sRect.right + 8 &&
              ev.clientY >= sRect.top - 8 &&
              ev.clientY <= sRect.bottom + 8);
          if (!inSource && onMoveToOtherPage) {
            movedOutOfSourceBounds = true;
            onUpdateElement(el.id, { xMm: rawX, yMm: rawY });
          } else {
            movedOutOfSourceBounds = false;
            const nextX = Math.max(-4, Math.min(pageWMm - 4, rawX));
            const nextY = Math.max(-4, Math.min(pageHMm - 3, rawY));
            onUpdateElement(el.id, { xMm: nextX, yMm: nextY });
          }
        }
      } else {
        const nextW = Math.max(16, Math.min(pageWMm - origX + 2, Number((origW + dxMm).toFixed(1))));
        const nextH = Math.max(10, Math.min(pageHMm - origY + 2, Number((origH + dyMm).toFixed(1))));
        onUpdateElement(el.id, { widthMm: nextW, heightMm: nextH });
      }
    };

    const onUp = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);

      if (mode === 'drag') {
        onDraggingChange?.(false);
        onCrossPageHover?.(null);

        if (onMoveToOtherPage) {
          const hit = hitTestDropPage(ev.clientX, ev.clientY, page.id);
          if (hit) {
            if (hit.isSidebar) {
              onMoveToOtherPage(el.id, hit.targetPageId);
            } else {
              const dropXMm = Number(((ev.clientX - grabOffsetXPx - hit.rect.left) / pxPerMm).toFixed(1));
              const dropYMm = Number(((ev.clientY - grabOffsetYPx - hit.rect.top) / pxPerMm).toFixed(1));
              onMoveToOtherPage(el.id, hit.targetPageId, dropXMm, dropYMm);
            }
            return;
          }
          // Dropped in dead gap outside any page -> snap smoothly back to clamped source bounds
          if (movedOutOfSourceBounds) {
            const dxMm = (ev.clientX - startClientX) / pxPerMm;
            const dyMm = (ev.clientY - startClientY) / pxPerMm;
            const clampedX = Math.max(0, Math.min(pageWMm - 12, Number((origX + dxMm).toFixed(1))));
            const clampedY = Math.max(0, Math.min(pageHMm - 10, Number((origY + dyMm).toFixed(1))));
            onUpdateElement(el.id, { xMm: clampedX, yMm: clampedY });
          }
        }
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  return (
    <>
      {items.map((el) => {
        const isSelected = !readOnly && el.id === selectedId;
        const boxStyle = getFloatingElementBoxStyle(el);
        const showResolvedPreview =
          el.kind !== 'image' &&
          (el.repeatRole === 'header' || el.repeatRole === 'footer') &&
          (!isSelected || readOnly);
        const resolvedFloatingHtml = showResolvedPreview
          ? sanitizePrintDocHtml(
              resolveHeaderFooterTokens(
                el.html || '<p style="margin:0;"><br /></p>',
                displayPageNum,
                displayTotal,
                mergedTokenContext
              )
            )
          : '';

        return (
          <div
            key={el.id}
            data-floating-box="true"
            onClick={(e) => {
              if (readOnly) return;
              e.stopPropagation();
              onSelect(el.id);
            }}
            onPointerDown={(e) => {
              if (readOnly) return;
              // Images drag directly anywhere on the image; textboxes/callouts drag via border or handle
              if (el.kind === 'image') {
                startPointerInteraction(e, el, 'drag');
              } else {
                onSelect(el.id);
              }
            }}
            style={{
              ...boxStyle,
              overflow: isSelected ? 'visible' : 'hidden',
              outline: isSelected
                ? '1.5pt solid #4f46e5'
                : readOnly
                ? 'none'
                : el.repeatRole === 'header'
                ? '0.75pt dashed rgba(37, 99, 235, 0.5)'
                : el.repeatRole === 'footer'
                ? '0.75pt dashed rgba(5, 150, 105, 0.5)'
                : '0.75pt dashed rgba(100, 116, 139, 0.35)',
              outlineOffset: '1px',
              cursor: readOnly ? 'default' : el.kind === 'image' ? 'move' : 'default',
              touchAction: !readOnly && el.kind === 'image' ? 'none' : 'auto',
            }}
          >
            {/* Top Drag Handle Pill (always visible when selected, or subtle badge when pinned as Header/Footer) */}
            {!readOnly && (
            <div
              className="bsis-floating-drag-pill"
              onPointerDown={(e) => startPointerInteraction(e, el, 'drag')}
              style={{
                position: 'absolute',
                top: '-18px',
                left: '0',
                height: '18px',
                padding: '0 6px',
                borderRadius: '5px 5px 0 0',
                background: isSelected
                  ? '#4f46e5'
                  : el.repeatRole === 'header'
                  ? 'rgba(37, 99, 235, 0.85)'
                  : el.repeatRole === 'footer'
                  ? 'rgba(5, 150, 105, 0.85)'
                  : 'rgba(71, 85, 105, 0.78)',
                color: '#ffffff',
                fontSize: '9px',
                fontWeight: 700,
                display:
                  isSelected || el.repeatRole === 'header' || el.repeatRole === 'footer'
                    ? 'inline-flex'
                    : 'none',
                alignItems: 'center',
                gap: '3px',
                cursor: 'grab',
                touchAction: 'none',
                userSelect: 'none',
                zIndex: 5,
                whiteSpace: 'nowrap',
              }}
              title="ចុចអូសដើម្បីផ្លាស់ទី"
            >
              <AppIcon name="move" size={10} />
              <span>
                {el.repeatRole === 'header'
                  ? 'Header'
                  : el.repeatRole === 'footer'
                  ? 'Footer'
                  : 'អូសផ្លាស់ទី'}
              </span>
            </div>
            )}

            {/* Inner Content */}
            <div
              style={{
                width: '100%',
                height: '100%',
                overflow: 'hidden',
              }}
            >
              {el.kind === 'image' ? (
                el.imageUrl ? (
                  <img
                    src={el.imageUrl}
                    alt="Floating"
                    draggable={false}
                    style={{
                      width: '100%',
                      height: el.heightMm ? '100%' : 'auto',
                      objectFit: el.objectFit || 'contain',
                      display: 'block',
                      pointerEvents: 'none',
                    }}
                  />
                ) : (
                  <div style={{ padding: '6px', fontSize: '10px', color: '#64748b', textAlign: 'center' }}>
                    គ្មានរូបភាព
                  </div>
                )
              ) : (
                <>
                  {el.kind === 'callout' && el.calloutTitle ? (
                    <div
                      onPointerDown={(e) => !readOnly && startPointerInteraction(e, el, 'drag')}
                      style={{
                        fontWeight: 700,
                        color: el.calloutAccent || el.strokeColor || '#1d4ed8',
                        marginBottom: '1.5mm',
                        cursor: readOnly ? 'default' : 'grab',
                        touchAction: readOnly ? 'auto' : 'none',
                      }}
                      title={readOnly ? undefined : 'អូសក្បាលប្រអប់ដើម្បីផ្លាស់ទី'}
                    >
                      {el.calloutTitle}
                    </div>
                  ) : null}
                  {readOnly || showResolvedPreview ? (
                    <div
                      className="bsis-print-doc-content"
                      style={{
                        outline: 'none',
                        minHeight: '14px',
                        cursor: readOnly ? 'default' : 'pointer',
                      }}
                      title={readOnly ? undefined : 'ចុចដើម្បីកែប្រែ Textbox / Tokens'}
                      dangerouslySetInnerHTML={{
                        __html: showResolvedPreview
                          ? resolvedFloatingHtml
                          : sanitizePrintDocHtml(el.html || '<p style="margin:0;"><br /></p>'),
                      }}
                    />
                  ) : (
                    <FloatingEditableBody
                      elementId={el.id}
                      html={el.html || '<p style="margin:0;"><br /></p>'}
                      onChangeHtml={(nextHtml) => onUpdateElement(el.id, { html: nextHtml })}
                      onBodyContextUpdate={onBodyContextUpdate}
                    />
                  )}
                </>
              )}
            </div>

            {/* Bottom-Right Resize Handle (works with Mouse & Touch!) */}
            {isSelected && (
              <div
                className="bsis-floating-resize-handle"
                onPointerDown={(e) => startPointerInteraction(e, el, 'resize')}
                style={{
                  position: 'absolute',
                  right: '-6px',
                  bottom: '-6px',
                  width: '14px',
                  height: '14px',
                  borderRadius: '3px',
                  background: '#4f46e5',
                  border: '2px solid #ffffff',
                  boxShadow: '0 1px 4px rgba(0,0,0,0.3)',
                  cursor: 'nwse-resize',
                  touchAction: 'none',
                  zIndex: 6,
                }}
                title="អូសដើម្បីសារ៉េទំហំ"
              />
            )}
          </div>
        );
      })}
    </>
  );
}

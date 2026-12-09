"use client";

import React, { useMemo, useState } from 'react';
import {
  EMOJI_CATALOG,
  EMOJI_CATEGORIES,
  EMOJI_STYLE_OPTIONS,
  EmojiCategoryId,
  EmojiStyleId,
  SVG_LIBRARY_CATEGORIES,
  SVG_LIBRARY_ITEMS,
  SvgLibraryCategoryId,
  buildColoredSvgDataUri,
  getEmojiAssetUrl,
  sanitizeCustomSvgToDataUri,
} from '@/utils/emojiAndSvgLibrary';

export interface EmojiSvgPickerPopoverProps {
  onInsertInlineEmojiText: (emojiChar: string) => void;
  onInsertInlineImage: (src: string, alt: string, heightCss: string) => void;
  onInsertFloatingImage: (src: string, widthMm: number) => void;
  onInsertFloatingEmojiText: (emojiChar: string, fontSizePt: number) => void;
  onClose?: () => void;
}

const SVG_COLOR_SWATCHES = [
  '#4f46e5',
  '#2563eb',
  '#dc2626',
  '#d97706',
  '#059669',
  '#7c3aed',
  '#db2777',
  '#0f172a',
];

export default function EmojiSvgPickerPopover({
  onInsertInlineEmojiText,
  onInsertInlineImage,
  onInsertFloatingImage,
  onInsertFloatingEmojiText,
  onClose,
}: EmojiSvgPickerPopoverProps) {
  const [activeTab, setActiveTab] = useState<'emoji' | 'svg' | 'custom_svg'>('emoji');

  // Emoji controls
  const [emojiStyle, setEmojiStyle] = useState<EmojiStyleId>('apple');
  const [emojiCategory, setEmojiCategory] = useState<EmojiCategoryId | 'all'>('education');
  const [emojiSearch, setEmojiSearch] = useState('');
  const [emojiMode, setEmojiMode] = useState<'inline' | 'float'>('inline');
  const [emojiInlineSize, setEmojiInlineSize] = useState<string>('1.35em');
  const [emojiFloatMm, setEmojiFloatMm] = useState<number>(18);

  // SVG library controls
  const [svgCategory, setSvgCategory] = useState<SvgLibraryCategoryId>('education');
  const [svgMode, setSvgMode] = useState<'float' | 'inline'>('float');
  const [svgColor, setSvgColor] = useState<string>('#4f46e5');
  const [svgFloatScale, setSvgFloatScale] = useState<number>(1);

  // Custom SVG paste controls
  const [customSvgCode, setCustomSvgCode] = useState('');
  const [customSvgError, setCustomSvgError] = useState<string | null>(null);
  const [customSvgWidthMm, setCustomSvgWidthMm] = useState<number>(36);

  const filteredEmojis = useMemo(() => {
    const q = emojiSearch.trim().toLowerCase();
    return EMOJI_CATALOG.filter((e) => {
      if (!q && emojiCategory !== 'all' && e.category !== emojiCategory) return false;
      if (!q) return true;
      return (
        e.char.includes(q) ||
        e.name.toLowerCase().includes(q) ||
        e.keywords.toLowerCase().includes(q)
      );
    });
  }, [emojiCategory, emojiSearch]);

  const filteredSvgs = useMemo(
    () => SVG_LIBRARY_ITEMS.filter((item) => item.category === svgCategory),
    [svgCategory]
  );

  const customSvgPreview = useMemo(() => {
    if (!customSvgCode.trim()) return null;
    const res = sanitizeCustomSvgToDataUri(customSvgCode);
    return res.ok ? res.dataUri : null;
  }, [customSvgCode]);

  const handlePickEmoji = (emojiChar: string, label: string) => {
    if (emojiStyle === 'system') {
      if (emojiMode === 'inline') {
        onInsertInlineEmojiText(emojiChar);
      } else {
        const pt = Math.max(18, Math.round(emojiFloatMm * 2.2));
        onInsertFloatingEmojiText(emojiChar, pt);
      }
      return;
    }

    const url = getEmojiAssetUrl(emojiChar, emojiStyle);
    if (!url) {
      onInsertInlineEmojiText(emojiChar);
      return;
    }
    if (emojiMode === 'inline') {
      onInsertInlineImage(url, emojiChar || label, emojiInlineSize);
    } else {
      onInsertFloatingImage(url, emojiFloatMm);
      onClose?.();
    }
  };

  const handlePickSvg = (item: (typeof SVG_LIBRARY_ITEMS)[number]) => {
    const dataUri = buildColoredSvgDataUri(item.svgTemplate, svgColor);
    if (svgMode === 'inline') {
      onInsertInlineImage(dataUri, item.label, item.defaultInlineHeightCss);
    } else {
      const widthMm = Math.max(8, Math.round(item.defaultFloatWidthMm * svgFloatScale));
      onInsertFloatingImage(dataUri, widthMm);
      onClose?.();
    }
  };

  const handleInsertCustomSvg = (mode: 'inline' | 'float') => {
    const res = sanitizeCustomSvgToDataUri(customSvgCode);
    if (!res.ok) {
      setCustomSvgError(res.error);
      return;
    }
    setCustomSvgError(null);
    if (mode === 'inline') {
      onInsertInlineImage(res.dataUri, 'SVG', '1.8em');
    } else {
      onInsertFloatingImage(res.dataUri, Math.max(10, customSvgWidthMm));
      onClose?.();
    }
  };

  const tabBtnStyle = (active: boolean): React.CSSProperties => ({
    flex: 1,
    padding: '0.35rem 0.45rem',
    borderRadius: '7px',
    border: 'none',
    background: active ? '#4f46e5' : '#f1f5f9',
    color: active ? '#ffffff' : '#334155',
    fontSize: '0.74rem',
    fontWeight: 700,
    cursor: 'pointer',
    whiteSpace: 'nowrap',
  });

  const chipStyle = (active: boolean): React.CSSProperties => ({
    padding: '0.22rem 0.46rem',
    borderRadius: '6px',
    border: active ? '1px solid #4f46e5' : '1px solid #cbd5e1',
    background: active ? '#eef2ff' : '#ffffff',
    color: active ? '#3730a3' : '#334155',
    fontSize: '0.7rem',
    fontWeight: 700,
    cursor: 'pointer',
    whiteSpace: 'nowrap',
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', color: '#0f172a' }}>
      {/* Main Tabs */}
      <div style={{ display: 'flex', gap: '0.28rem' }}>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => setActiveTab('emoji')}
          style={tabBtnStyle(activeTab === 'emoji')}
        >
          😊 Emoji (iOS/Android)
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => setActiveTab('svg')}
          style={tabBtnStyle(activeTab === 'svg')}
        >
          ✨ Library SVG
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => setActiveTab('custom_svg')}
          style={tabBtnStyle(activeTab === 'custom_svg')}
        >
          🧩 Paste SVG
        </button>
      </div>

      {/* TAB 1: EMOJI */}
      {activeTab === 'emoji' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
          {/* Emoji Style Selector (iOS, Android, Twemoji, Facebook, OpenMoji, System) */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.24rem' }}>
            {EMOJI_STYLE_OPTIONS.map((st) => (
              <button
                key={st.id}
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => setEmojiStyle(st.id)}
                style={chipStyle(emojiStyle === st.id)}
                title={`រចនាប័ទ្ម ${st.label}`}
              >
                {st.badge} {st.label}
              </button>
            ))}
          </div>

          {/* Inline vs Float + Size */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '0.35rem',
              padding: '0.32rem 0.45rem',
              borderRadius: '7px',
              background: '#f8fafc',
              border: '1px solid #e2e8f0',
              flexWrap: 'wrap',
            }}
          >
            <div style={{ display: 'flex', gap: '0.25rem' }}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => setEmojiMode('inline')}
                style={chipStyle(emojiMode === 'inline')}
              >
                📝 ក្នុងអត្ថបទ
              </button>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => setEmojiMode('float')}
                style={chipStyle(emojiMode === 'float')}
              >
                ✥ Float អូសបាន
              </button>
            </div>

            {emojiMode === 'inline' ? (
              <select
                value={emojiInlineSize}
                onChange={(e) => setEmojiInlineSize(e.target.value)}
                style={{
                  height: '25px',
                  borderRadius: '5px',
                  border: '1px solid #cbd5e1',
                  background: '#ffffff',
                  fontSize: '0.7rem',
                  fontWeight: 700,
                  padding: '0 0.3rem',
                }}
                title="ទំហំ Emoji ក្នុងអត្ថបទ"
              >
                <option value="1.05em">តូច (1×)</option>
                <option value="1.35em">មធ្យម (1.35×)</option>
                <option value="1.75em">ធំ (1.75×)</option>
                <option value="2.4em">ធំខ្លាំង (2.4×)</option>
              </select>
            ) : (
              <select
                value={String(emojiFloatMm)}
                onChange={(e) => setEmojiFloatMm(Number(e.target.value))}
                style={{
                  height: '25px',
                  borderRadius: '5px',
                  border: '1px solid #cbd5e1',
                  background: '#ffffff',
                  fontSize: '0.7rem',
                  fontWeight: 700,
                  padding: '0 0.3rem',
                }}
                title="ទំហំ Emoji Float (mm)"
              >
                <option value="12">12mm (តូច)</option>
                <option value="18">18mm (មធ្យម)</option>
                <option value="26">26mm (ធំ)</option>
                <option value="38">38mm (ធំខ្លាំង)</option>
              </select>
            )}
          </div>

          {/* Search + Category Pills */}
          <input
            type="text"
            value={emojiSearch}
            onChange={(e) => setEmojiSearch(e.target.value)}
            placeholder="ស្វែងរក Emoji (ឧ. សៀវភៅ, ផ្កាយ, star, book, ខ្មែរ)..."
            style={{
              width: '100%',
              padding: '0.32rem 0.5rem',
              borderRadius: '6px',
              border: '1px solid #cbd5e1',
              fontSize: '0.74rem',
              boxSizing: 'border-box',
            }}
          />

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.2rem' }}>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setEmojiCategory('all')}
              style={chipStyle(emojiCategory === 'all')}
            >
              ទាំងអស់
            </button>
            {EMOJI_CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => setEmojiCategory(cat.id)}
                style={chipStyle(emojiCategory === cat.id)}
              >
                {cat.labelKh}
              </button>
            ))}
          </div>

          {/* Emoji Grid */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(7, 1fr)',
              gap: '0.24rem',
              maxHeight: '215px',
              overflowY: 'auto',
              padding: '0.22rem',
              borderRadius: '8px',
              border: '1px solid #e2e8f0',
              background: '#ffffff',
            }}
          >
            {filteredEmojis.map((entry) => {
              const imgUrl = getEmojiAssetUrl(entry.char, emojiStyle);
              return (
                <button
                  key={`${emojiStyle}-${entry.char}`}
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => handlePickEmoji(entry.char, entry.name)}
                  title={`${entry.name} (${emojiMode === 'inline' ? 'បញ្ចូលក្នុងអត្ថបទ' : 'ដាក់ជា Float'})`}
                  style={{
                    height: '38px',
                    borderRadius: '7px',
                    border: '1px solid transparent',
                    background: '#f8fafc',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                    padding: '4px',
                  }}
                >
                  {imgUrl ? (
                    <img
                      src={imgUrl}
                      alt={entry.char}
                      loading="lazy"
                      style={{ width: '26px', height: '26px', objectFit: 'contain', display: 'block' }}
                    />
                  ) : (
                    <span style={{ fontSize: '21px', lineHeight: 1 }}>{entry.char}</span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 2: SVG DECORATION LIBRARY */}
      {activeTab === 'svg' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
          {/* Float vs Inline + Color Picker */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '0.35rem',
              padding: '0.32rem 0.45rem',
              borderRadius: '7px',
              background: '#f8fafc',
              border: '1px solid #e2e8f0',
              flexWrap: 'wrap',
            }}
          >
            <div style={{ display: 'flex', gap: '0.25rem' }}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => setSvgMode('float')}
                style={chipStyle(svgMode === 'float')}
              >
                ✥ Float អូសបាន
              </button>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => setSvgMode('inline')}
                style={chipStyle(svgMode === 'inline')}
              >
                📝 ក្នុងអត្ថបទ
              </button>
            </div>

            {svgMode === 'float' && (
              <select
                value={String(svgFloatScale)}
                onChange={(e) => setSvgFloatScale(Number(e.target.value))}
                style={{
                  height: '25px',
                  borderRadius: '5px',
                  border: '1px solid #cbd5e1',
                  background: '#ffffff',
                  fontSize: '0.7rem',
                  fontWeight: 700,
                }}
              >
                <option value="0.7">ទំហំ តូច (0.7×)</option>
                <option value="1">ទំហំ លំនាំដើម (1×)</option>
                <option value="1.4">ទំហំ ធំ (1.4×)</option>
                <option value="1.8">ទំហំ ធំខ្លាំង (1.8×)</option>
              </select>
            )}
          </div>

          {/* Color Swatches */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.28rem', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '0.71rem', fontWeight: 700, color: '#475569' }}>ពណ៌ SVG៖</span>
            {SVG_COLOR_SWATCHES.map((c) => (
              <button
                key={c}
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => setSvgColor(c)}
                style={{
                  width: '20px',
                  height: '20px',
                  borderRadius: '50%',
                  background: c,
                  border: svgColor === c ? '2.5px solid #0f172a' : '1px solid #cbd5e1',
                  cursor: 'pointer',
                  padding: 0,
                }}
              />
            ))}
            <input
              type="color"
              value={svgColor}
              onChange={(e) => setSvgColor(e.target.value)}
              style={{ width: '24px', height: '22px', border: 'none', background: 'transparent', cursor: 'pointer' }}
            />
          </div>

          {/* SVG Categories */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.22rem' }}>
            {SVG_LIBRARY_CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => setSvgCategory(cat.id)}
                style={chipStyle(svgCategory === cat.id)}
              >
                {cat.labelKh}
              </button>
            ))}
          </div>

          {/* SVG Cards Grid */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: svgCategory === 'dividers' ? '1fr' : 'repeat(3, 1fr)',
              gap: '0.35rem',
              maxHeight: '230px',
              overflowY: 'auto',
              padding: '0.22rem',
            }}
          >
            {filteredSvgs.map((item) => {
              const previewUri = buildColoredSvgDataUri(item.svgTemplate, svgColor);
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => handlePickSvg(item)}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '0.25rem',
                    padding: '0.45rem 0.35rem',
                    borderRadius: '8px',
                    border: '1px solid #e2e8f0',
                    background: '#f8fafc',
                    cursor: 'pointer',
                  }}
                >
                  <img
                    src={previewUri}
                    alt={item.label}
                    style={{
                      width: item.isWide ? '92%' : '36px',
                      height: item.isWide ? '26px' : '36px',
                      objectFit: 'contain',
                      display: 'block',
                    }}
                  />
                  <span style={{ fontSize: '0.68rem', fontWeight: 700, color: '#334155', textAlign: 'center' }}>
                    {item.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 3: PASTE CUSTOM SVG */}
      {activeTab === 'custom_svg' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
          <div style={{ fontSize: '0.72rem', color: '#475569' }}>
            បិទភ្ជាប់កូដ <code>&lt;svg ...&gt;...&lt;/svg&gt;</code> ពីខាងក្រៅ (ប្រព័ន្ធនឹងបំប្លែងជា Vector SVG សុវត្ថិភាព ព្រីនច្បាស់ 100%)៖
          </div>
          <textarea
            rows={4}
            value={customSvgCode}
            onChange={(e) => {
              setCustomSvgCode(e.target.value);
              setCustomSvgError(null);
            }}
            placeholder='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">...</svg>'
            style={{
              width: '100%',
              padding: '0.4rem',
              borderRadius: '7px',
              border: '1px solid #cbd5e1',
              fontFamily: 'monospace',
              fontSize: '0.72rem',
              boxSizing: 'border-box',
              resize: 'vertical',
            }}
          />
          {customSvgError && (
            <div style={{ fontSize: '0.71rem', color: '#dc2626', background: '#fef2f2', padding: '0.32rem 0.45rem', borderRadius: '6px' }}>
              {customSvgError}
            </div>
          )}
          {customSvgPreview && (
            <div
              style={{
                padding: '0.5rem',
                borderRadius: '8px',
                border: '1px dashed #94a3b8',
                background: '#f8fafc',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                minHeight: '56px',
              }}
            >
              <img
                src={customSvgPreview}
                alt="SVG Preview"
                style={{ maxWidth: '180px', maxHeight: '64px', objectFit: 'contain' }}
              />
            </div>
          )}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
            <span style={{ fontSize: '0.71rem', color: '#475569' }}>ទទឹង Float (mm):</span>
            <input
              type="number"
              min={8}
              max={190}
              value={customSvgWidthMm}
              onChange={(e) => setCustomSvgWidthMm(Math.max(8, Number(e.target.value) || 36))}
              style={{
                width: '62px',
                padding: '0.24rem 0.35rem',
                borderRadius: '6px',
                border: '1px solid #cbd5e1',
                fontSize: '0.74rem',
              }}
            />
          </div>
          <div style={{ display: 'flex', gap: '0.35rem' }}>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => handleInsertCustomSvg('float')}
              style={{
                flex: 1,
                padding: '0.4rem 0.5rem',
                borderRadius: '7px',
                border: 'none',
                background: '#4f46e5',
                color: '#ffffff',
                fontSize: '0.74rem',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              ✥ ដាក់ជា Float SVG
            </button>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => handleInsertCustomSvg('inline')}
              style={{
                flex: 1,
                padding: '0.4rem 0.5rem',
                borderRadius: '7px',
                border: '1px solid #4f46e5',
                background: '#eef2ff',
                color: '#3730a3',
                fontSize: '0.74rem',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              📝 ដាក់ក្នុងអត្ថបទ
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

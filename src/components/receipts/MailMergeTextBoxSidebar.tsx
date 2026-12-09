"use client";

import React, { useMemo, useRef, useState } from 'react';
import {
  BUILTIN_RICH_FONT_CHOICES,
  formatLocalFontFamilyCss,
} from '@/components/scores/certificateRichText';
import {
  formatFontFamilyCss,
  loadGoogleFontFamily,
  loadLocalPcFonts,
  sanitizeFontName,
} from '@/utils/editorFonts';
import {
  MailMergeDocKind,
  MailMergeLayoutConfig,
  MailMergeTextBox,
  createDefaultMailMergeBoxes,
  createNewMailMergeTextBox,
  getCardDimensionsMm,
  getMailMergeTokensForKind,
  resolveMailMergeTemplate,
} from '@/utils/mailMergeTextBoxes';

export interface MailMergeTextBoxSidebarProps {
  kind: MailMergeDocKind;
  layout: MailMergeLayoutConfig;
  sampleContext: Record<string, string>;
  selectedBoxId: string | null;
  onSelectBox: (boxId: string | null) => void;
  onChangeLayout: (next: MailMergeLayoutConfig) => void;
}

const COLOR_SWATCHES = ['#0f172a', '#1e3a8a', '#1d4ed8', '#b91c1c', '#9b3a24', '#0f766e', '#7e22ce', '#334155'];

export default function MailMergeTextBoxSidebar({
  kind,
  layout,
  sampleContext,
  selectedBoxId,
  onSelectBox,
  onChangeLayout,
}: MailMergeTextBoxSidebarProps) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [tokenGroup, setTokenGroup] = useState<'all' | 'student' | 'billing' | 'school'>('all');
  const [pcFonts, setPcFonts] = useState<string[]>([]);
  const [pcLoading, setPcLoading] = useState(false);
  const [customFontDraft, setCustomFontDraft] = useState('');
  const [customFontType, setCustomFontType] = useState<'google' | 'pc'>('google');

  const dims = getCardDimensionsMm(kind);
  const tokens = useMemo(() => getMailMergeTokensForKind(kind), [kind]);
  const filteredTokens = useMemo(
    () => (tokenGroup === 'all' ? tokens : tokens.filter((t) => t.group === tokenGroup)),
    [tokens, tokenGroup]
  );

  const activeBox = useMemo(
    () => layout.boxes.find((b) => b.id === selectedBoxId) || layout.boxes[0] || null,
    [layout.boxes, selectedBoxId]
  );

  const patchBox = (boxId: string, patch: Partial<MailMergeTextBox>) => {
    onChangeLayout({
      ...layout,
      boxes: layout.boxes.map((b) => (b.id === boxId ? { ...b, ...patch } : b)),
    });
  };

  const handleAddBox = () => {
    const created = createNewMailMergeTextBox(kind, layout.boxes.length + 1);
    onChangeLayout({
      ...layout,
      enabled: true,
      boxes: [...layout.boxes, created],
    });
    onSelectBox(created.id);
  };

  const handleDuplicateBox = (box: MailMergeTextBox) => {
    const copy: MailMergeTextBox = {
      ...box,
      id: `mmb_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      label: `${box.label} (ចម្លង)`,
      yMm: Math.min(dims.heightMm - 8, Number((box.yMm + 6).toFixed(1))),
    };
    onChangeLayout({
      ...layout,
      boxes: [...layout.boxes, copy],
    });
    onSelectBox(copy.id);
  };

  const handleDeleteBox = (boxId: string) => {
    const remaining = layout.boxes.filter((b) => b.id !== boxId);
    onChangeLayout({ ...layout, boxes: remaining });
    onSelectBox(remaining[0]?.id || null);
  };

  const handleResetBoxes = () => {
    const fresh = createDefaultMailMergeBoxes(kind);
    onChangeLayout({
      ...layout,
      boxes: fresh,
    });
    onSelectBox(fresh[0]?.id || null);
  };

  const handleInsertToken = (tokenStr: string) => {
    if (!activeBox) return;
    const ta = textareaRef.current;
    if (ta) {
      const start = ta.selectionStart ?? activeBox.template.length;
      const end = ta.selectionEnd ?? start;
      const nextVal =
        activeBox.template.slice(0, start) + tokenStr + activeBox.template.slice(end);
      patchBox(activeBox.id, { template: nextVal });
      window.requestAnimationFrame(() => {
        ta.focus();
        const pos = start + tokenStr.length;
        ta.setSelectionRange(pos, pos);
      });
    } else {
      patchBox(activeBox.id, { template: `${activeBox.template}${tokenStr}` });
    }
  };

  const handleLoadPcFonts = async () => {
    setPcLoading(true);
    const res = await loadLocalPcFonts(pcFonts.length === 0);
    setPcLoading(false);
    if (res.fonts.length > 0) setPcFonts(res.fonts);
  };

  const inputStyle: React.CSSProperties = {
    width: '100%',
    padding: '0.3rem 0.45rem',
    borderRadius: '6px',
    border: '1px solid rgba(148, 163, 184, 0.3)',
    background: '#0f172a',
    color: '#f8fafc',
    fontSize: '0.74rem',
    outline: 'none',
    boxSizing: 'border-box',
  };

  return (
    <div
      data-sidebar-section="mail-merge-boxes"
      style={{
        background: 'rgba(30, 41, 59, 0.82)',
        border: '1px solid rgba(99, 102, 241, 0.35)',
        borderRadius: '10px',
        padding: '0.65rem 0.7rem',
        display: 'flex',
        flexDirection: 'column',
        gap: '0.52rem',
      }}
    >
      {/* Header & Master Toggle */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.4rem' }}>
        <span style={{ fontSize: '0.78rem', fontWeight: 800, color: '#a5b4fc' }}>
          📦 Text Boxes &amp; Mail-Merge សិស្ស
        </span>
        <label
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.32rem',
            fontSize: '0.74rem',
            fontWeight: 700,
            color: layout.enabled ? '#86efac' : '#cbd5e1',
            cursor: 'pointer',
          }}
        >
          <input
            type="checkbox"
            checked={layout.enabled}
            onChange={(e) => {
              const nextEnabled = e.target.checked;
              onChangeLayout({ ...layout, enabled: nextEnabled });
              if (nextEnabled && !selectedBoxId && layout.boxes[0]) {
                onSelectBox(layout.boxes[0].id);
              }
            }}
          />
          <span>{layout.enabled ? 'កំពុងបើក' : 'បើកប្រើ'}</span>
        </label>
      </div>

      {!layout.enabled ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
          <div style={{ fontSize: '0.71rem', color: '#94a3b8', lineHeight: 1.45 }}>
            បំបែកអក្សរទាំងអស់ជា Text Box ដោយឡែកៗ ដើម្បីងាយស្រួលចុច Select, កែ Font/ទំហំ/ពណ៌, អូសប្តូរទីតាំង និងបញ្ចូលទិន្នន័យសិស្សស្វ័យប្រវត្តិ (Mail-Merge)។
          </div>
          <button
            type="button"
            onClick={() => {
              onChangeLayout({ ...layout, enabled: true, replaceOriginalText: true });
              if (layout.boxes[0]) onSelectBox(layout.boxes[0].id);
            }}
            style={{
              padding: '0.42rem 0.65rem',
              borderRadius: '7px',
              border: 'none',
              background: '#4f46e5',
              color: '#ffffff',
              fontSize: '0.76rem',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            ✨ បំបែក Text ជា Text Boxes ឥឡូវនេះ
          </button>
        </div>
      ) : (
        <>
          {/* Replace original text vs Overlay toggle */}
          <label
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.38rem',
              fontSize: '0.72rem',
              color: '#e2e8f0',
              cursor: 'pointer',
              background: 'rgba(15, 23, 42, 0.55)',
              padding: '0.35rem 0.45rem',
              borderRadius: '6px',
            }}
          >
            <input
              type="checkbox"
              checked={layout.replaceOriginalText}
              onChange={(e) =>
                onChangeLayout({ ...layout, replaceOriginalText: e.target.checked })
              }
            />
            <span>បំបែកអក្សរទាំងអស់ជា Text Box (លាក់អក្សរគំរូដើម)</span>
          </label>

          {/* Box list + Add/Reset actions */}
          <div style={{ display: 'flex', gap: '0.3rem', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={handleAddBox}
              style={{
                flex: 1,
                padding: '0.32rem 0.5rem',
                borderRadius: '6px',
                border: 'none',
                background: '#2563eb',
                color: '#ffffff',
                fontSize: '0.72rem',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              + បន្ថែម Text Box
            </button>
            <button
              type="button"
              onClick={handleResetBoxes}
              style={{
                padding: '0.32rem 0.5rem',
                borderRadius: '6px',
                border: '1px solid rgba(148, 163, 184, 0.35)',
                background: 'transparent',
                color: '#cbd5e1',
                fontSize: '0.71rem',
                fontWeight: 600,
                cursor: 'pointer',
              }}
              title="ត្រឡប់ Text Boxes លំនាំដើមវិញ"
            >
              Reset ដើម
            </button>
          </div>

          {/* Clickable list of all Text Boxes */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.25rem' }}>
            {layout.boxes.map((b) => {
              const isSel = activeBox?.id === b.id;
              return (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => onSelectBox(b.id)}
                  style={{
                    padding: '0.22rem 0.45rem',
                    borderRadius: '6px',
                    border: isSel ? '1px solid #60a5fa' : '1px solid rgba(148, 163, 184, 0.25)',
                    background: isSel ? 'rgba(37, 99, 235, 0.35)' : 'rgba(15, 23, 42, 0.65)',
                    color: b.visible ? '#f8fafc' : '#64748b',
                    fontSize: '0.7rem',
                    fontWeight: isSel ? 800 : 600,
                    cursor: 'pointer',
                    textDecoration: b.visible ? 'none' : 'line-through',
                  }}
                >
                  {b.label}
                </button>
              );
            })}
          </div>

          {/* Active Selected Text Box Editor */}
          {activeBox && (
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '0.45rem',
                paddingTop: '0.45rem',
                borderTop: '1px solid rgba(148, 163, 184, 0.2)',
              }}
            >
              {/* Box Name + Visibility / Duplicate / Delete */}
              <div style={{ display: 'flex', gap: '0.28rem', alignItems: 'center' }}>
                <input
                  type="text"
                  value={activeBox.label}
                  onChange={(e) => patchBox(activeBox.id, { label: e.target.value })}
                  placeholder="ឈ្មោះ Text Box..."
                  style={{ ...inputStyle, flex: 1, fontWeight: 700 }}
                />
                <button
                  type="button"
                  onClick={() => patchBox(activeBox.id, { visible: !activeBox.visible })}
                  title={activeBox.visible ? 'លាក់ Text Box នេះ' : 'បង្ហាញ Text Box នេះ'}
                  style={{
                    padding: '0.28rem 0.42rem',
                    borderRadius: '6px',
                    border: '1px solid rgba(148, 163, 184, 0.3)',
                    background: activeBox.visible ? '#1e293b' : '#475569',
                    color: '#f8fafc',
                    fontSize: '0.7rem',
                    cursor: 'pointer',
                  }}
                >
                  {activeBox.visible ? '👁' : '🙈'}
                </button>
                <button
                  type="button"
                  onClick={() => handleDuplicateBox(activeBox)}
                  title="ចម្លង Text Box"
                  style={{
                    padding: '0.28rem 0.42rem',
                    borderRadius: '6px',
                    border: '1px solid rgba(148, 163, 184, 0.3)',
                    background: '#1e293b',
                    color: '#93c5fd',
                    fontSize: '0.7rem',
                    cursor: 'pointer',
                  }}
                >
                  ⧉
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteBox(activeBox.id)}
                  title="លុប Text Box នេះ"
                  style={{
                    padding: '0.28rem 0.42rem',
                    borderRadius: '6px',
                    border: '1px solid rgba(239, 68, 68, 0.4)',
                    background: 'rgba(239, 68, 68, 0.16)',
                    color: '#fca5a5',
                    fontSize: '0.7rem',
                    cursor: 'pointer',
                  }}
                >
                  🗑
                </button>
              </div>

              {/* Template text + Mail-merge tokens */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.28rem' }}>
                <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#93c5fd' }}>
                  ខ្លឹមសារ &amp; Mail-Merge (ចុចប៊ូតុងខាងក្រោមដើម្បីបញ្ចូលទិន្នន័យសិស្ស)
                </div>
                <textarea
                  ref={textareaRef}
                  rows={3}
                  value={activeBox.template}
                  onChange={(e) => patchBox(activeBox.id, { template: e.target.value })}
                  placeholder="វាយអក្សរ ឬចុចបញ្ចូល {{studentName}} ..."
                  style={{ ...inputStyle, resize: 'vertical', lineHeight: 1.45 }}
                />

                {/* Token filter tabs */}
                <div style={{ display: 'flex', gap: '0.22rem' }}>
                  {(
                    [
                      ['all', 'ទាំងអស់'],
                      ['student', 'សិស្ស'],
                      ['billing', 'ប្រាក់/ថ្ងៃ'],
                      ['school', 'សាលា'],
                    ] as const
                  ).map(([gKey, gLabel]) => (
                    <button
                      key={gKey}
                      type="button"
                      onClick={() => setTokenGroup(gKey)}
                      style={{
                        flex: 1,
                        padding: '0.16rem 0.25rem',
                        borderRadius: '5px',
                        border: 'none',
                        background: tokenGroup === gKey ? '#4f46e5' : 'rgba(15, 23, 42, 0.7)',
                        color: tokenGroup === gKey ? '#ffffff' : '#94a3b8',
                        fontSize: '0.66rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      {gLabel}
                    </button>
                  ))}
                </div>

                {/* Clickable Mail-Merge Token Chips */}
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: '0.22rem',
                    maxHeight: '88px',
                    overflowY: 'auto',
                    padding: '0.25rem',
                    borderRadius: '6px',
                    background: 'rgba(15, 23, 42, 0.55)',
                    border: '1px solid rgba(148, 163, 184, 0.16)',
                  }}
                >
                  {filteredTokens.map((tk) => (
                    <button
                      key={tk.key}
                      type="button"
                      onClick={() => handleInsertToken(tk.token)}
                      title={`បញ្ចូល ${tk.token} (${sampleContext[tk.key] || '-'})`}
                      style={{
                        padding: '0.16rem 0.38rem',
                        borderRadius: '5px',
                        border: '1px solid rgba(56, 189, 248, 0.35)',
                        background: 'rgba(14, 165, 233, 0.14)',
                        color: '#bae6fd',
                        fontSize: '0.66rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      + {tk.labelKh}
                    </button>
                  ))}
                </div>

                {/* Live resolved student sample preview */}
                <div
                  style={{
                    fontSize: '0.69rem',
                    color: '#86efac',
                    background: 'rgba(16, 185, 129, 0.1)',
                    border: '1px dashed rgba(16, 185, 129, 0.35)',
                    borderRadius: '6px',
                    padding: '0.28rem 0.42rem',
                    whiteSpace: 'pre-wrap',
                  }}
                >
                  លទ្ធផលសិស្សគំរូ៖{' '}
                  {resolveMailMergeTemplate(activeBox.template, sampleContext) || '(ទទេ)'}
                </div>
              </div>

              {/* Font Family + PC/Google Loader */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.28rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: '0.7rem', fontWeight: 700, color: '#cbd5e1' }}>
                    ពុម្ពអក្សរ (Font)
                  </span>
                  <button
                    type="button"
                    onClick={handleLoadPcFonts}
                    disabled={pcLoading}
                    style={{
                      border: 'none',
                      background: 'transparent',
                      color: '#93c5fd',
                      fontSize: '0.67rem',
                      fontWeight: 700,
                      cursor: pcLoading ? 'wait' : 'pointer',
                    }}
                  >
                    {pcLoading
                      ? 'កំពុងទាញ...'
                      : pcFonts.length > 0
                        ? `🖥️ PC (${pcFonts.length})`
                        : '🖥️ ទាញ Font ពី PC'}
                  </button>
                </div>
                <select
                  value={activeBox.fontFamily}
                  onChange={(e) => patchBox(activeBox.id, { fontFamily: e.target.value })}
                  style={inputStyle}
                >
                  {activeBox.fontFamily &&
                    !BUILTIN_RICH_FONT_CHOICES.some((f) => f.value === activeBox.fontFamily) &&
                    !pcFonts.some((fam) => formatLocalFontFamilyCss(fam) === activeBox.fontFamily) && (
                      <option value={activeBox.fontFamily}>
                        ផ្ទាល់ខ្លួន៖ {activeBox.fontFamily.replace(/['"]/g, '').split(',')[0]}
                      </option>
                    )}
                  {(['chinese_web', 'khmer_web', 'khmer_pc', 'english_web', 'english_pc'] as const).map(
                    (grp) => (
                      <optgroup
                        key={grp}
                        label={
                          grp === 'chinese_web'
                            ? 'ចិន & Pinyin (Webfonts)'
                            : grp === 'khmer_web'
                              ? 'ខ្មែរ Web'
                              : grp === 'khmer_pc'
                                ? 'ខ្មែរ PC'
                                : grp === 'english_web'
                                  ? 'English Web'
                                  : 'English PC'
                        }
                      >
                        {BUILTIN_RICH_FONT_CHOICES.filter((f) => f.group === grp).map((f) => (
                          <option key={f.value} value={f.value}>
                            {f.label}
                          </option>
                        ))}
                      </optgroup>
                    )
                  )}
                  {pcFonts.length > 0 && (
                    <optgroup label={`Font ក្នុង PC (${pcFonts.length})`}>
                      {pcFonts.map((fam) => (
                        <option key={fam} value={formatLocalFontFamilyCss(fam)}>
                          {fam} (PC)
                        </option>
                      ))}
                    </optgroup>
                  )}
                </select>
                <div style={{ display: 'flex', gap: '0.25rem' }}>
                  <select
                    value={customFontType}
                    onChange={(e) => setCustomFontType(e.target.value as 'google' | 'pc')}
                    style={{ ...inputStyle, width: '68px', flexShrink: 0 }}
                  >
                    <option value="google">Google</option>
                    <option value="pc">PC</option>
                  </select>
                  <input
                    type="text"
                    value={customFontDraft}
                    onChange={(e) => setCustomFontDraft(e.target.value)}
                    placeholder="វាយឈ្មោះ Google / PC Font..."
                    style={{ ...inputStyle, flex: 1 }}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const clean = sanitizeFontName(customFontDraft);
                      if (!clean) return;
                      if (customFontType === 'google') loadGoogleFontFamily(clean);
                      patchBox(activeBox.id, { fontFamily: formatFontFamilyCss(clean, 'sans-serif') });
                      setCustomFontDraft('');
                    }}
                    style={{
                      padding: '0 0.45rem',
                      borderRadius: '6px',
                      border: 'none',
                      background: '#4f46e5',
                      color: '#fff',
                      fontSize: '0.7rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    ប្រើ
                  </button>
                </div>
              </div>

              {/* Size, Weight, Italic, Underline, Align */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.35rem' }}>
                <div>
                  <div style={{ fontSize: '0.68rem', color: '#94a3b8', marginBottom: '2px' }}>
                    ទំហំ (pt)
                  </div>
                  <input
                    type="number"
                    min={5}
                    max={48}
                    step={0.5}
                    value={activeBox.fontSizePt}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      if (Number.isFinite(v)) patchBox(activeBox.id, { fontSizePt: v });
                    }}
                    style={inputStyle}
                  />
                </div>
                <div>
                  <div style={{ fontSize: '0.68rem', color: '#94a3b8', marginBottom: '2px' }}>
                    កម្រាស់ (Weight)
                  </div>
                  <select
                    value={activeBox.fontWeight}
                    onChange={(e) =>
                      patchBox(activeBox.id, {
                        fontWeight: e.target.value as MailMergeTextBox['fontWeight'],
                      })
                    }
                    style={inputStyle}
                  >
                    <option value="400">ធម្មតា (400)</option>
                    <option value="500">មធ្យម (500)</option>
                    <option value="600">ក្រាស់តិច (600)</option>
                    <option value="700">ដិត (700)</option>
                    <option value="800">ដិតខ្លាំង (800)</option>
                    <option value="900">ដិតបំផុត (900)</option>
                  </select>
                </div>
              </div>

              {/* Style & Alignment toggle row */}
              <div style={{ display: 'flex', gap: '0.25rem', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  onClick={() =>
                    patchBox(activeBox.id, {
                      fontStyle: activeBox.fontStyle === 'italic' ? 'normal' : 'italic',
                    })
                  }
                  style={{
                    padding: '0.24rem 0.5rem',
                    borderRadius: '6px',
                    border: '1px solid rgba(148, 163, 184, 0.3)',
                    background: activeBox.fontStyle === 'italic' ? '#4f46e5' : '#0f172a',
                    color: '#f8fafc',
                    fontStyle: 'italic',
                    fontWeight: 700,
                    fontSize: '0.72rem',
                    cursor: 'pointer',
                  }}
                >
                  I
                </button>
                <button
                  type="button"
                  onClick={() =>
                    patchBox(activeBox.id, {
                      textDecoration:
                        activeBox.textDecoration === 'underline' ? 'none' : 'underline',
                    })
                  }
                  style={{
                    padding: '0.24rem 0.5rem',
                    borderRadius: '6px',
                    border: '1px solid rgba(148, 163, 184, 0.3)',
                    background: activeBox.textDecoration === 'underline' ? '#4f46e5' : '#0f172a',
                    color: '#f8fafc',
                    textDecoration: 'underline',
                    fontWeight: 700,
                    fontSize: '0.72rem',
                    cursor: 'pointer',
                  }}
                >
                  U
                </button>
                {(['left', 'center', 'right', 'justify'] as const).map((al) => (
                  <button
                    key={al}
                    type="button"
                    onClick={() => patchBox(activeBox.id, { textAlign: al })}
                    style={{
                      flex: 1,
                      padding: '0.24rem 0.3rem',
                      borderRadius: '6px',
                      border: '1px solid rgba(148, 163, 184, 0.3)',
                      background: activeBox.textAlign === al ? '#2563eb' : '#0f172a',
                      color: '#f8fafc',
                      fontSize: '0.68rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    {al === 'left'
                      ? 'ឆ្វេង'
                      : al === 'center'
                        ? 'កណ្តាល'
                        : al === 'right'
                          ? 'ស្តាំ'
                          : 'ស្មើ'}
                  </button>
                ))}
              </div>

              {/* Color Swatches + Picker */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.28rem', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '0.68rem', color: '#94a3b8' }}>ពណ៌អក្សរ៖</span>
                {COLOR_SWATCHES.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => patchBox(activeBox.id, { color: c })}
                    style={{
                      width: '18px',
                      height: '18px',
                      borderRadius: '50%',
                      background: c,
                      border: activeBox.color === c ? '2px solid #ffffff' : '1px solid #64748b',
                      cursor: 'pointer',
                      padding: 0,
                    }}
                  />
                ))}
                <input
                  type="color"
                  value={activeBox.color || '#0f172a'}
                  onChange={(e) => patchBox(activeBox.id, { color: e.target.value })}
                  style={{ width: '24px', height: '20px', border: 'none', background: 'transparent', cursor: 'pointer' }}
                />
              </div>

              {/* Spacing: Line Height, Letter Spacing, Word Spacing */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.3rem' }}>
                <div>
                  <div style={{ fontSize: '0.66rem', color: '#94a3b8' }}>គម្លាតបន្ទាត់</div>
                  <input
                    type="number"
                    min={0.9}
                    max={3}
                    step={0.05}
                    value={activeBox.lineHeight}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      if (Number.isFinite(v)) patchBox(activeBox.id, { lineHeight: v });
                    }}
                    style={inputStyle}
                  />
                </div>
                <div>
                  <div style={{ fontSize: '0.66rem', color: '#94a3b8' }}>គម្លាតអក្សរ</div>
                  <input
                    type="number"
                    min={-2}
                    max={10}
                    step={0.5}
                    value={activeBox.letterSpacingPx}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      if (Number.isFinite(v)) patchBox(activeBox.id, { letterSpacingPx: v });
                    }}
                    style={inputStyle}
                  />
                </div>
                <div>
                  <div style={{ fontSize: '0.66rem', color: '#94a3b8' }}>គម្លាតពាក្យ</div>
                  <input
                    type="number"
                    min={-2}
                    max={20}
                    step={0.5}
                    value={activeBox.wordSpacingPx}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      if (Number.isFinite(v)) patchBox(activeBox.id, { wordSpacingPx: v });
                    }}
                    style={inputStyle}
                  />
                </div>
              </div>

              {/* Box Fill & Border */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.3rem' }}>
                <div>
                  <div style={{ fontSize: '0.66rem', color: '#94a3b8' }}>ផ្ទៃខាងក្រោយ</div>
                  <div style={{ display: 'flex', gap: '0.2rem', alignItems: 'center' }}>
                    <input
                      type="color"
                      value={activeBox.backgroundColor || '#ffffff'}
                      onChange={(e) => patchBox(activeBox.id, { backgroundColor: e.target.value })}
                      style={{ width: '26px', height: '24px', border: 'none', background: 'transparent' }}
                    />
                    <button
                      type="button"
                      onClick={() => patchBox(activeBox.id, { backgroundColor: '' })}
                      style={{
                        flex: 1,
                        padding: '0.2rem',
                        borderRadius: '5px',
                        border: '1px solid rgba(148, 163, 184, 0.3)',
                        background: !activeBox.backgroundColor ? '#334155' : 'transparent',
                        color: '#cbd5e1',
                        fontSize: '0.64rem',
                        cursor: 'pointer',
                      }}
                    >
                      ថ្លា
                    </button>
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: '0.66rem', color: '#94a3b8' }}>ស៊ុមប្រអប់</div>
                  <select
                    value={activeBox.borderStyle || 'none'}
                    onChange={(e) =>
                      patchBox(activeBox.id, {
                        borderStyle: e.target.value as MailMergeTextBox['borderStyle'],
                        borderWidthPt: e.target.value === 'none' ? 0 : activeBox.borderWidthPt || 0.75,
                        borderColor: activeBox.borderColor || '#93c5fd',
                        paddingMm: activeBox.paddingMm || 1.2,
                      })
                    }
                    style={inputStyle}
                  >
                    <option value="none">គ្មានស៊ុម</option>
                    <option value="solid">បន្ទាត់ជាប់</option>
                    <option value="dashed">បន្ទាត់ដាច់</option>
                    <option value="dotted">បន្ទាត់ចុច</option>
                  </select>
                </div>
                <div>
                  <div style={{ fontSize: '0.66rem', color: '#94a3b8' }}>ពណ៌ស៊ុម</div>
                  <input
                    type="color"
                    value={activeBox.borderColor || '#93c5fd'}
                    onChange={(e) => patchBox(activeBox.id, { borderColor: e.target.value })}
                    style={{ width: '100%', height: '26px', border: 'none', background: 'transparent' }}
                  />
                </div>
              </div>

              {/* Position X, Y, Width (mm) */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.3rem' }}>
                <div>
                  <div style={{ fontSize: '0.66rem', color: '#94a3b8' }}>ទីតាំង X (mm)</div>
                  <input
                    type="number"
                    min={-5}
                    max={dims.widthMm}
                    step={0.5}
                    value={activeBox.xMm}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      if (Number.isFinite(v)) patchBox(activeBox.id, { xMm: v });
                    }}
                    style={inputStyle}
                  />
                </div>
                <div>
                  <div style={{ fontSize: '0.66rem', color: '#94a3b8' }}>ទីតាំង Y (mm)</div>
                  <input
                    type="number"
                    min={-5}
                    max={dims.heightMm}
                    step={0.5}
                    value={activeBox.yMm}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      if (Number.isFinite(v)) patchBox(activeBox.id, { yMm: v });
                    }}
                    style={inputStyle}
                  />
                </div>
                <div>
                  <div style={{ fontSize: '0.66rem', color: '#94a3b8' }}>ទទឹង W (mm)</div>
                  <input
                    type="number"
                    min={14}
                    max={dims.widthMm}
                    step={0.5}
                    value={activeBox.widthMm}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      if (Number.isFinite(v)) patchBox(activeBox.id, { widthMm: v });
                    }}
                    style={inputStyle}
                  />
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

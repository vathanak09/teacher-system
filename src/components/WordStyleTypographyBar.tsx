"use client";

import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  GOOGLE_FONT_CATALOG,
  WORD_STYLE_BUILTIN_FONTS,
  formatFontFamilyCss,
  extractPrimaryFontName,
  loadGoogleFontFamily,
  loadLocalPcFonts,
  sanitizeFontName,
} from '@/utils/editorFonts';
import {
  MultiLangTypographyConfig,
  createDefaultLangTypography,
} from '@/utils/langTypography';
import MultiLangTypographyPanel from '@/components/MultiLangTypographyPopover';

export interface WordStyleActiveTypography {
  fontFamily: string;
  letterSpacing: string;
  wordSpacing: string;
  lineHeight: string;
}

interface WordStyleTypographyBarProps {
  activeTypography: WordStyleActiveTypography;
  onApplyFont: (fontCss: string, applyAll?: boolean) => void;
  onResetFont: (applyAll?: boolean) => void;
  onApplyLetterSpacing: (value: string | false, applyAll?: boolean) => void;
  onApplyWordSpacing: (value: string | false, applyAll?: boolean) => void;
  onApplyLineHeight: (value: string | false, applyAll?: boolean) => void;
  onResetAllSpacing: (applyAll?: boolean) => void;
  onApplyLangTypography?: (cfg: MultiLangTypographyConfig, applyAll?: boolean) => void;
  onClearLangTypography?: (applyAll?: boolean) => void;
}

function parseNumeric(val: string, fallback: number): number {
  const n = parseFloat(String(val || '').replace(/[^0-9.\-]/g, ''));
  return Number.isFinite(n) ? n : fallback;
}

export default function WordStyleTypographyBar({
  activeTypography,
  onApplyFont,
  onResetFont,
  onApplyLetterSpacing,
  onApplyWordSpacing,
  onApplyLineHeight,
  onResetAllSpacing,
  onApplyLangTypography,
  onClearLangTypography,
}: WordStyleTypographyBarProps) {
  const [openMenu, setOpenMenu] = useState<'font' | 'spacing' | 'lang' | null>(null);
  const [langTypoDraft, setLangTypoDraft] = useState<MultiLangTypographyConfig>(() => ({
    ...createDefaultLangTypography('px'),
    enabled: true,
  }));
  const [fontTab, setFontTab] = useState<'builtin' | 'google' | 'pc'>('builtin');
  const [googleSearch, setGoogleSearch] = useState('');
  const [googleCategory, setGoogleCategory] = useState<'all' | 'chinese' | 'khmer' | 'english'>('all');
  const [customGoogleInput, setCustomGoogleInput] = useState('');
  const [pcFonts, setPcFonts] = useState<string[]>([]);
  const [pcLoading, setPcLoading] = useState(false);
  const [pcError, setPcError] = useState<string | null>(null);
  const [pcSearch, setPcSearch] = useState('');
  const [customPcInput, setCustomPcInput] = useState('');
  const [applyToAll, setApplyToAll] = useState(false);

  const barRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!openMenu) return;
    const onDocMouseDown = (e: MouseEvent) => {
      if (barRef.current && !barRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenu(null);
    };
    document.addEventListener('mousedown', onDocMouseDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onDocMouseDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [openMenu]);

  const handleLoadPcFonts = async () => {
    setPcLoading(true);
    setPcError(null);
    const res = await loadLocalPcFonts(pcFonts.length === 0);
    setPcLoading(false);
    if (res.fonts.length > 0) {
      setPcFonts(res.fonts);
    }
    if (res.error) {
      setPcError(res.error);
    }
  };

  const filteredGoogleFonts = useMemo(() => {
    const q = googleSearch.trim().toLowerCase();
    return GOOGLE_FONT_CATALOG.filter((item) => {
      if (googleCategory !== 'all' && item.category !== googleCategory) return false;
      if (!q) return true;
      return item.name.toLowerCase().includes(q) || item.label.toLowerCase().includes(q);
    });
  }, [googleSearch, googleCategory]);

  const filteredPcFonts = useMemo(() => {
    const q = pcSearch.trim().toLowerCase();
    if (!q) return pcFonts;
    return pcFonts.filter((name) => name.toLowerCase().includes(q));
  }, [pcFonts, pcSearch]);

  const activeFontLabel = useMemo(() => {
    const primary = extractPrimaryFontName(activeTypography.fontFamily);
    if (!primary) return 'ពុម្ពអក្សរ (Font)';
    if (primary.toLowerCase().includes('lxgw wenkai')) return 'LXGW WenKai';
    if (primary.toLowerCase().includes('toneoz')) return 'ToneOZ Pinyin';
    return primary;
  }, [activeTypography.fontFamily]);

  const letterSpacingNum = parseNumeric(activeTypography.letterSpacing, 0);
  const wordSpacingNum = parseNumeric(activeTypography.wordSpacing, 0);
  const lineHeightNum = parseNumeric(activeTypography.lineHeight, 1.6);

  const hasCustomSpacing =
    Boolean(activeTypography.letterSpacing) ||
    Boolean(activeTypography.wordSpacing) ||
    Boolean(activeTypography.lineHeight);

  const applyGoogleFont = (fontName: string, fallback = 'sans-serif') => {
    const clean = sanitizeFontName(fontName);
    if (!clean) return;
    loadGoogleFontFamily(clean);
    onApplyFont(formatFontFamilyCss(clean, fallback), applyToAll);
  };

  const applyPcFont = (fontName: string) => {
    const clean = sanitizeFontName(fontName);
    if (!clean) return;
    onApplyFont(formatFontFamilyCss(clean, 'sans-serif'), applyToAll);
  };

  const builtinGroups: Array<{ key: 'chinese_web' | 'khmer_web' | 'khmer_pc' | 'english_web'; title: string }> = [
    { key: 'chinese_web', title: 'ពុម្ពអក្សរចិន & Pinyin (Webfonts)' },
    { key: 'khmer_web', title: 'ពុម្ពអក្សរខ្មែរ (Webfonts)' },
    { key: 'khmer_pc', title: 'ពុម្ពអក្សរខ្មែរក្នុងកុំព្យូទ័រ (Khmer OS)' },
    { key: 'english_web', title: 'ពុម្ពអក្សរអង់គ្លេស (Webfonts)' },
  ];

  const pillBtnStyle = (active: boolean): React.CSSProperties => ({
    display: 'inline-flex',
    alignItems: 'center',
    gap: '0.35rem',
    padding: '0.34rem 0.65rem',
    borderRadius: '8px',
    border: active ? '1px solid var(--primary-color, #4f46e5)' : '1px solid var(--border-color)',
    background: active ? 'rgba(79, 70, 229, 0.12)' : 'var(--main-bg)',
    color: active ? 'var(--primary-color, #4f46e5)' : 'var(--text-primary)',
    fontSize: '0.8rem',
    fontWeight: 600,
    cursor: 'pointer',
    whiteSpace: 'nowrap',
  });

  const chipStyle = (selected: boolean): React.CSSProperties => ({
    padding: '0.24rem 0.5rem',
    borderRadius: '6px',
    border: selected ? '1px solid var(--primary-color, #4f46e5)' : '1px solid var(--border-color)',
    background: selected ? 'var(--primary-color, #4f46e5)' : 'var(--main-bg)',
    color: selected ? '#ffffff' : 'var(--text-primary)',
    fontSize: '0.74rem',
    fontWeight: 600,
    cursor: 'pointer',
  });

  return (
    <div
      ref={barRef}
      style={{
        position: 'relative',
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: '0.45rem',
        padding: '0.5rem 0.65rem',
        borderBottom: '1px solid var(--border-color)',
        background: 'var(--bg-secondary)',
        borderTopLeftRadius: '11px',
        borderTopRightRadius: '11px',
      }}
    >
      {/* Font Picker Trigger */}
      <button
        type="button"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => setOpenMenu((cur) => (cur === 'font' ? null : 'font'))}
        style={{
          ...pillBtnStyle(openMenu === 'font'),
          maxWidth: '215px',
        }}
        title="ជ្រើសរើសពុម្ពអក្សរ (Built-in, Google Fonts, PC Fonts)"
      >
        <span style={{ fontWeight: 800, fontSize: '0.82rem' }}>Aa</span>
        <span
          style={{
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            fontFamily: activeTypography.fontFamily || 'inherit',
          }}
        >
          {activeFontLabel}
        </span>
        <span style={{ fontSize: '0.68rem', opacity: 0.7 }}>▾</span>
      </button>

      {/* Quick 1-click chips for LXGW WenKai & ToneOZ Pinyin WenKai */}
      <button
        type="button"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() =>
          onApplyFont(
            WORD_STYLE_BUILTIN_FONTS[0].value,
            applyToAll
          )
        }
        style={{
          ...pillBtnStyle(activeTypography.fontFamily.toLowerCase().includes('lxgw wenkai')),
          fontFamily: WORD_STYLE_BUILTIN_FONTS[0].value,
          fontSize: '0.78rem',
        }}
        title="ប្រើពុម្ពអក្សរ LXGW WenKai (霞鹜文楷)"
      >
        LXGW WenKai
      </button>
      <button
        type="button"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() =>
          onApplyFont(
            WORD_STYLE_BUILTIN_FONTS[1].value,
            applyToAll
          )
        }
        style={{
          ...pillBtnStyle(activeTypography.fontFamily.toLowerCase().includes('toneoz')),
          fontFamily: WORD_STYLE_BUILTIN_FONTS[1].value,
          fontSize: '0.78rem',
        }}
        title="ប្រើពុម្ពអក្សរ ToneOZ Pinyin WenKai (拼音文楷)"
      >
        ToneOZ Pinyin
      </button>

      {/* Spacing Controls Trigger */}
      <button
        type="button"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => setOpenMenu((cur) => (cur === 'spacing' ? null : 'spacing'))}
        style={pillBtnStyle(openMenu === 'spacing' || hasCustomSpacing)}
        title="សារ៉េគម្លាតអក្សរ គម្លាតពាក្យ និងគម្លាតបន្ទាត់"
      >
        <span>↔ គម្លាតអក្សរ</span>
        {hasCustomSpacing && (
          <span
            style={{
              fontSize: '0.68rem',
              padding: '0.06rem 0.35rem',
              borderRadius: '999px',
              background: 'var(--primary-color, #4f46e5)',
              color: '#fff',
            }}
          >
            {[
              activeTypography.letterSpacing ? `LS ${activeTypography.letterSpacing}` : '',
              activeTypography.wordSpacing ? `WS ${activeTypography.wordSpacing}` : '',
              activeTypography.lineHeight ? `LH ${activeTypography.lineHeight}` : '',
            ]
              .filter(Boolean)
              .join(' · ')}
          </span>
        )}
        <span style={{ fontSize: '0.68rem', opacity: 0.7 }}>▾</span>
      </button>

      {/* Per-Language Font & Size Trigger (Khmer / English / Chinese) */}
      {onApplyLangTypography && (
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => setOpenMenu((cur) => (cur === 'lang' ? null : 'lang'))}
          style={pillBtnStyle(openMenu === 'lang')}
          title="កំណត់ពុម្ពអក្សរ និងទំហំអក្សរតាមភាសាដោយឡែក (ខ្មែរ / English / ចិន)"
        >
          <span>🌐 តាមភាសា (ខ្មែរ/EN/ចិន)</span>
          <span style={{ fontSize: '0.68rem', opacity: 0.7 }}>▾</span>
        </button>
      )}

      {/* Apply to entire post toggle */}
      <label
        onMouseDown={(e) => e.preventDefault()}
        style={{
          marginLeft: 'auto',
          display: 'inline-flex',
          alignItems: 'center',
          gap: '0.32rem',
          fontSize: '0.75rem',
          color: 'var(--text-secondary)',
          cursor: 'pointer',
          userSelect: 'none',
        }}
        title="បើធីក ការប្តូរ Font ឬគម្លាតនឹងអនុវត្តលើអត្ថបទទាំងមូល (បើមិនធីក អនុវត្តលើអក្សរដែលបានជ្រើស)"
      >
        <input
          type="checkbox"
          checked={applyToAll}
          onChange={(e) => setApplyToAll(e.target.checked)}
        />
        <span>អនុវត្តទាំងអស់</span>
      </label>

      {/* FONT PICKER POPOVER */}
      {openMenu === 'font' && (
        <div
          style={{
            position: 'absolute',
            top: 'calc(100% + 6px)',
            left: '0.5rem',
            zIndex: 60,
            width: 'min(420px, calc(100vw - 2rem))',
            background: 'var(--main-bg)',
            color: 'var(--text-primary)',
            border: '1px solid var(--border-color)',
            borderRadius: '12px',
            boxShadow: '0 14px 36px rgba(15, 23, 42, 0.22)',
            padding: '0.75rem',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.6rem',
          }}
        >
          {/* Tabs */}
          <div style={{ display: 'flex', gap: '0.3rem', borderBottom: '1px solid var(--border-color)', paddingBottom: '0.45rem' }}>
            {[
              { id: 'builtin', label: 'ភ្ជាប់ស្រាប់' },
              { id: 'google', label: 'Google Fonts' },
              { id: 'pc', label: 'Font ពី PC' },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => setFontTab(t.id as 'builtin' | 'google' | 'pc')}
                style={{
                  flex: 1,
                  padding: '0.36rem 0.5rem',
                  borderRadius: '8px',
                  border: 'none',
                  background: fontTab === t.id ? 'var(--primary-color, #4f46e5)' : 'var(--bg-secondary)',
                  color: fontTab === t.id ? '#fff' : 'var(--text-primary)',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                {t.label}
              </button>
            ))}
          </div>

          {/* Tab 1: Built-in fonts */}
          {fontTab === 'builtin' && (
            <div style={{ maxHeight: '290px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '0.55rem', paddingRight: '0.2rem' }}>
              {builtinGroups.map((grp) => {
                const items = WORD_STYLE_BUILTIN_FONTS.filter((f) => f.group === grp.key);
                return (
                  <div key={grp.key} style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                    <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-secondary)', padding: '0 0.2rem' }}>
                      {grp.title}
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '0.2rem' }}>
                      {items.map((item) => {
                        const isSelected = activeTypography.fontFamily === item.value;
                        return (
                          <button
                            key={item.value}
                            type="button"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => {
                              onApplyFont(item.value, applyToAll);
                              setOpenMenu(null);
                            }}
                            style={{
                              textAlign: 'left',
                              padding: '0.4rem 0.55rem',
                              borderRadius: '8px',
                              border: isSelected ? '1px solid var(--primary-color, #4f46e5)' : '1px solid transparent',
                              background: isSelected ? 'rgba(79, 70, 229, 0.12)' : 'var(--bg-secondary)',
                              color: 'var(--text-primary)',
                              fontFamily: item.value,
                              fontSize: '0.88rem',
                              cursor: 'pointer',
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                              gap: '0.5rem',
                            }}
                          >
                            <span>{item.label}</span>
                            {grp.key === 'chinese_web' && (
                              <span style={{ fontSize: '0.78rem', opacity: 0.85 }}>
                                {item.quillKey === 'toneoz-pinyin-wenkai' ? '你好拼音' : '霞鹜文楷'}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Tab 2: Google Fonts */}
          {fontTab === 'google' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              <div style={{ display: 'flex', gap: '0.35rem' }}>
                <input
                  type="text"
                  value={customGoogleInput}
                  onChange={(e) => setCustomGoogleInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      if (customGoogleInput.trim()) {
                        applyGoogleFont(customGoogleInput.trim());
                        setCustomGoogleInput('');
                        setOpenMenu(null);
                      }
                    }
                  }}
                  placeholder="វាយឈ្មោះ Google Font ណាមួយ (ឧ. Poppins, Klee One)..."
                  style={{
                    flex: 1,
                    padding: '0.4rem 0.55rem',
                    borderRadius: '8px',
                    border: '1px solid var(--border-color)',
                    background: 'var(--bg-secondary)',
                    color: 'var(--text-primary)',
                    fontSize: '0.78rem',
                  }}
                />
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    if (!customGoogleInput.trim()) return;
                    applyGoogleFont(customGoogleInput.trim());
                    setCustomGoogleInput('');
                    setOpenMenu(null);
                  }}
                  style={{
                    padding: '0.4rem 0.65rem',
                    borderRadius: '8px',
                    border: 'none',
                    background: 'var(--primary-color, #4f46e5)',
                    color: '#fff',
                    fontSize: '0.76rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    whiteSpace: 'nowrap',
                  }}
                >
                  ផ្ទុក &amp; ប្រើ
                </button>
              </div>

              <div style={{ display: 'flex', gap: '0.3rem', flexWrap: 'wrap', alignItems: 'center' }}>
                <input
                  type="text"
                  value={googleSearch}
                  onChange={(e) => setGoogleSearch(e.target.value)}
                  placeholder="ស្វែងរក Google Fonts..."
                  style={{
                    flex: 1,
                    minWidth: '130px',
                    padding: '0.34rem 0.5rem',
                    borderRadius: '7px',
                    border: '1px solid var(--border-color)',
                    background: 'var(--bg-secondary)',
                    color: 'var(--text-primary)',
                    fontSize: '0.76rem',
                  }}
                />
                {(['all', 'chinese', 'khmer', 'english'] as const).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => setGoogleCategory(cat)}
                    style={chipStyle(googleCategory === cat)}
                  >
                    {cat === 'all' ? 'ទាំងអស់' : cat === 'chinese' ? 'ចិន' : cat === 'khmer' ? 'ខ្មែរ' : 'EN'}
                  </button>
                ))}
              </div>

              <div style={{ maxHeight: '220px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '0.2rem', paddingRight: '0.2rem' }}>
                {filteredGoogleFonts.map((gf) => (
                  <button
                    key={gf.name}
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      applyGoogleFont(gf.name, gf.fallback);
                      setOpenMenu(null);
                    }}
                    style={{
                      textAlign: 'left',
                      padding: '0.38rem 0.55rem',
                      borderRadius: '7px',
                      border: '1px solid transparent',
                      background: 'var(--bg-secondary)',
                      color: 'var(--text-primary)',
                      fontSize: '0.82rem',
                      cursor: 'pointer',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                    }}
                  >
                    <span>{gf.label}</span>
                    <span style={{ fontSize: '0.68rem', color: 'var(--text-secondary)' }}>Google</span>
                  </button>
                ))}
                {filteredGoogleFonts.length === 0 && (
                  <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', padding: '0.5rem', textAlign: 'center' }}>
                    រកមិនឃើញក្នុងបញ្ជី — លោកអ្នកអាចវាយឈ្មោះ Font នៅប្រអប់ខាងលើ ហើយចុច &quot;ផ្ទុក &amp; ប្រើ&quot;។
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Tab 3: Local PC Fonts */}
          {fontTab === 'pc' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={handleLoadPcFonts}
                disabled={pcLoading}
                style={{
                  padding: '0.45rem 0.7rem',
                  borderRadius: '8px',
                  border: '1px solid var(--primary-color, #4f46e5)',
                  background: 'rgba(79, 70, 229, 0.1)',
                  color: 'var(--primary-color, #4f46e5)',
                  fontSize: '0.8rem',
                  fontWeight: 700,
                  cursor: pcLoading ? 'wait' : 'pointer',
                }}
              >
                {pcLoading
                  ? 'កំពុងអាន Font ក្នុងកុំព្យូទ័រ...'
                  : pcFonts.length > 0
                    ? `ផ្ទុកឡើងវិញ (${pcFonts.length} Fonts ក្នុង PC)`
                    : '🖥️ ទាញយក Font ទាំងអស់ពីកុំព្យូទ័រ (PC)'}
              </button>

              {pcError && (
                <div style={{ fontSize: '0.74rem', color: '#f59e0b', background: 'rgba(245, 158, 11, 0.1)', padding: '0.45rem 0.55rem', borderRadius: '8px' }}>
                  {pcError}
                </div>
              )}

              {/* Manual PC Font Input */}
              <div style={{ display: 'flex', gap: '0.35rem' }}>
                <input
                  type="text"
                  value={customPcInput}
                  onChange={(e) => setCustomPcInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      if (customPcInput.trim()) {
                        applyPcFont(customPcInput.trim());
                        setCustomPcInput('');
                        setOpenMenu(null);
                      }
                    }
                  }}
                  placeholder="វាយឈ្មោះ Font ក្នុង PC (ឧ. Khmer OS Muol Light, KaiTi)..."
                  style={{
                    flex: 1,
                    padding: '0.38rem 0.5rem',
                    borderRadius: '8px',
                    border: '1px solid var(--border-color)',
                    background: 'var(--bg-secondary)',
                    color: 'var(--text-primary)',
                    fontSize: '0.76rem',
                  }}
                />
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    if (!customPcInput.trim()) return;
                    applyPcFont(customPcInput.trim());
                    setCustomPcInput('');
                    setOpenMenu(null);
                  }}
                  style={{
                    padding: '0.38rem 0.65rem',
                    borderRadius: '8px',
                    border: 'none',
                    background: 'var(--primary-color, #4f46e5)',
                    color: '#fff',
                    fontSize: '0.76rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  ប្រើ
                </button>
              </div>

              {pcFonts.length > 0 && (
                <>
                  <input
                    type="text"
                    value={pcSearch}
                    onChange={(e) => setPcSearch(e.target.value)}
                    placeholder={`ស្វែងរកក្នុងចំណោម ${pcFonts.length} Fonts ពី PC...`}
                    style={{
                      padding: '0.34rem 0.5rem',
                      borderRadius: '7px',
                      border: '1px solid var(--border-color)',
                      background: 'var(--bg-secondary)',
                      color: 'var(--text-primary)',
                      fontSize: '0.76rem',
                    }}
                  />
                  <div style={{ maxHeight: '200px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '0.2rem', paddingRight: '0.2rem' }}>
                    {filteredPcFonts.slice(0, 150).map((fam) => (
                      <button
                        key={fam}
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => {
                          applyPcFont(fam);
                          setOpenMenu(null);
                        }}
                        style={{
                          textAlign: 'left',
                          padding: '0.36rem 0.55rem',
                          borderRadius: '7px',
                          border: '1px solid transparent',
                          background: 'var(--bg-secondary)',
                          color: 'var(--text-primary)',
                          fontFamily: `'${fam}', sans-serif`,
                          fontSize: '0.84rem',
                          cursor: 'pointer',
                        }}
                      >
                        {fam}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
          )}

          {/* Footer */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid var(--border-color)', paddingTop: '0.45rem' }}>
            <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
              {applyToAll ? 'កំពុងអនុវត្តលើអត្ថបទទាំងអស់' : 'អនុវត្តលើអក្សរដែលបានជ្រើស'}
            </span>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                onResetFont(applyToAll);
                setOpenMenu(null);
              }}
              style={{
                padding: '0.28rem 0.55rem',
                borderRadius: '7px',
                border: '1px solid var(--border-color)',
                background: 'transparent',
                color: 'var(--text-secondary)',
                fontSize: '0.74rem',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              លំនាំដើមវិញ
            </button>
          </div>
        </div>
      )}

      {/* PER-LANGUAGE FONT & SIZE POPOVER */}
      {openMenu === 'lang' && onApplyLangTypography && (
        <div
          style={{
            position: 'absolute',
            top: 'calc(100% + 6px)',
            left: '0.5rem',
            zIndex: 60,
            width: 'min(410px, calc(100vw - 2rem))',
            background: 'var(--main-bg)',
            color: 'var(--text-primary)',
            border: '1px solid var(--border-color)',
            borderRadius: '12px',
            boxShadow: '0 14px 36px rgba(15, 23, 42, 0.22)',
            padding: '0.78rem',
          }}
        >
          <MultiLangTypographyPanel
            unit="px"
            value={langTypoDraft}
            showEnableToggle={false}
            selectionHint="អូសជ្រើសអក្សរ → កែ style → ចុច ON ឬ OFF (ដាក់ style ខុសគ្នាតាមផ្នែកបាន)"
            onChange={(next) => setLangTypoDraft({ ...next, enabled: true })}
            onApply={(cfg) => {
              onApplyLangTypography(cfg, false);
              setOpenMenu(null);
            }}
            applyLabel="អនុវត្តលើផ្នែកជ្រើស (ON)"
            onClearSelection={
              onClearLangTypography
                ? () => {
                    onClearLangTypography(false);
                    setOpenMenu(null);
                  }
                : undefined
            }
            clearSelectionLabel="បិទលើផ្នែកជ្រើស (OFF)"
            onApplyAll={(cfg) => {
              onApplyLangTypography(cfg, true);
              setOpenMenu(null);
            }}
            applyAllLabel="អនុវត្តទាំងអស់"
          />
        </div>
      )}

      {/* SPACING POPOVER */}
      {openMenu === 'spacing' && (
        <div
          style={{
            position: 'absolute',
            top: 'calc(100% + 6px)',
            left: '0.5rem',
            zIndex: 60,
            width: 'min(370px, calc(100vw - 2rem))',
            background: 'var(--main-bg)',
            color: 'var(--text-primary)',
            border: '1px solid var(--border-color)',
            borderRadius: '12px',
            boxShadow: '0 14px 36px rgba(15, 23, 42, 0.22)',
            padding: '0.8rem',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.75rem',
          }}
        >
          {/* Letter Spacing */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.8rem', fontWeight: 700 }}>
              <span>គម្លាតតួអក្សរ (Letter Spacing)</span>
              <span style={{ color: 'var(--primary-color, #4f46e5)' }}>
                {activeTypography.letterSpacing || 'លំនាំដើម (0px)'}
              </span>
            </div>
            <input
              type="range"
              min={-2}
              max={12}
              step={0.25}
              value={letterSpacingNum}
              onChange={(e) => {
                const v = Number(e.target.value);
                onApplyLetterSpacing(v === 0 ? '0px' : `${v}px`, applyToAll);
              }}
              style={{ width: '100%', accentColor: 'var(--primary-color, #4f46e5)' }}
            />
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.25rem' }}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => onApplyLetterSpacing(false, applyToAll)}
                style={chipStyle(!activeTypography.letterSpacing)}
              >
                លំនាំដើម
              </button>
              {['-0.5px', '0px', '0.5px', '1px', '2px', '3px', '5px', '8px'].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => onApplyLetterSpacing(preset, applyToAll)}
                  style={chipStyle(activeTypography.letterSpacing === preset)}
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          {/* Word Spacing */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', borderTop: '1px solid var(--border-color)', paddingTop: '0.6rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.8rem', fontWeight: 700 }}>
              <span>គម្លាតពាក្យ (Word Spacing)</span>
              <span style={{ color: 'var(--primary-color, #4f46e5)' }}>
                {activeTypography.wordSpacing || 'លំនាំដើម (0px)'}
              </span>
            </div>
            <input
              type="range"
              min={-2}
              max={24}
              step={0.5}
              value={wordSpacingNum}
              onChange={(e) => {
                const v = Number(e.target.value);
                onApplyWordSpacing(v === 0 ? '0px' : `${v}px`, applyToAll);
              }}
              style={{ width: '100%', accentColor: 'var(--primary-color, #4f46e5)' }}
            />
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.25rem' }}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => onApplyWordSpacing(false, applyToAll)}
                style={chipStyle(!activeTypography.wordSpacing)}
              >
                លំនាំដើម
              </button>
              {['0px', '2px', '4px', '6px', '10px', '14px', '20px'].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => onApplyWordSpacing(preset, applyToAll)}
                  style={chipStyle(activeTypography.wordSpacing === preset)}
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          {/* Line Height */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', borderTop: '1px solid var(--border-color)', paddingTop: '0.6rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.8rem', fontWeight: 700 }}>
              <span>គម្លាតបន្ទាត់ (Line Height)</span>
              <span style={{ color: 'var(--primary-color, #4f46e5)' }}>
                {activeTypography.lineHeight || 'លំនាំដើម'}
              </span>
            </div>
            <input
              type="range"
              min={1}
              max={3}
              step={0.05}
              value={lineHeightNum}
              onChange={(e) => {
                const v = Number(e.target.value).toFixed(2).replace(/\.00$/, '').replace(/(\.\d)0$/, '$1');
                onApplyLineHeight(v, applyToAll);
              }}
              style={{ width: '100%', accentColor: 'var(--primary-color, #4f46e5)' }}
            />
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.25rem' }}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => onApplyLineHeight(false, applyToAll)}
                style={chipStyle(!activeTypography.lineHeight)}
              >
                លំនាំដើម
              </button>
              {['1.0', '1.15', '1.4', '1.6', '1.8', '2.0', '2.5'].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => onApplyLineHeight(preset, applyToAll)}
                  style={chipStyle(activeTypography.lineHeight === preset)}
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          {/* Footer */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid var(--border-color)', paddingTop: '0.5rem' }}>
            <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
              {applyToAll ? 'កំពុងអនុវត្តលើអត្ថបទទាំងអស់' : 'អនុវត្តលើអក្សរ/កថាខណ្ឌដែលជ្រើស'}
            </span>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                onResetAllSpacing(applyToAll);
                setOpenMenu(null);
              }}
              style={{
                padding: '0.28rem 0.6rem',
                borderRadius: '7px',
                border: '1px solid rgba(239, 68, 68, 0.35)',
                background: 'rgba(239, 68, 68, 0.08)',
                color: '#ef4444',
                fontSize: '0.74rem',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              សម្អាតគម្លាតទាំងអស់
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

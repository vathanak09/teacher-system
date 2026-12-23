"use client";

import React, { useState, useRef, useEffect, useMemo } from 'react';
import 'react-quill-new/dist/quill.snow.css';
import ReactQuill from 'react-quill-new';
import { AppIcon } from '@/components/AppIcons';
import {
  LessonPrintPage,
  LessonPrintPreset,
  PostAttachedFile,
  PostGoogleDocAttachment,
  PostPdfAttachment,
  groupPrintPagesIntoDocuments,
} from '@/components/print-doc/printDocTypes';
import PrintDocEditor from '@/components/print-doc/PrintDocEditor';
import LessonPrintPagesModal from '@/components/print-doc/LessonPrintPagesModal';
import PostAttachedFilesTab from '@/components/print-doc/PostAttachedFilesTab';
import WordStyleTypographyBar, { WordStyleActiveTypography } from '@/components/WordStyleTypographyBar';
import { ensureGoogleFontsInHtmlLoaded } from '@/utils/editorFonts';
import {
  MultiLangTypographyConfig,
  loadLangTypographyFonts,
  splitTextByScriptRuns,
} from '@/utils/langTypography';
import { QUILL_FONT_MAP } from '@/utils/postRichTextExtractor';

// Register fonts, sizes, and typography spacing attributors globally if window exists
if (typeof window !== 'undefined') {
  const Quill = require('react-quill-new').Quill;
  const Parchment = Quill.import('parchment');
  const { StyleAttributor, Scope } = Parchment || {};

  const Font = Quill.import('formats/font');
  Font.whitelist = [
    'sans-serif',
    'lxgw-wenkai',
    'toneoz-pinyin-wenkai',
    'battambang',
    'kantumruy-pro',
    'moul',
    'suwannaphum',
    'hanuman',
    'chenla',
    'fasthand',
    'inter',
    'roboto',
  ];
  Quill.register(Font, true);

  const Size = Quill.import('attributors/style/size');
  Size.whitelist = ['12px', '14px', '16px', '18px', '20px', '24px', '30px', '36px'];
  Quill.register(Size, true);

  if (StyleAttributor && Scope) {
    const CustomFontStyle = new StyleAttributor('customFont', 'font-family', {
      scope: Scope.INLINE,
    });
    const CustomSizeStyle = new StyleAttributor('customSize', 'font-size', {
      scope: Scope.INLINE,
    });
    const LetterSpacingStyle = new StyleAttributor('letterSpacing', 'letter-spacing', {
      scope: Scope.INLINE,
    });
    const WordSpacingStyle = new StyleAttributor('wordSpacing', 'word-spacing', {
      scope: Scope.INLINE,
    });
    const LineHeightStyle = new StyleAttributor('lineHeight', 'line-height', {
      scope: Scope.BLOCK,
    });
    Quill.register(CustomFontStyle, true);
    Quill.register(CustomSizeStyle, true);
    Quill.register(LetterSpacingStyle, true);
    Quill.register(WordSpacingStyle, true);
    Quill.register(LineHeightStyle, true);
  }
}

export type AdvancedEditorTab = 'print' | 'html' | 'word' | 'files';

interface AdvancedEditorProps {
  content: string;
  onChange: (val: string) => void;
  embeddedCodes: string[];
  onEmbeddedCodesChange: (codes: string[]) => void;
  placeholder?: string;
  editorMode?: 'word' | 'html';
  onEditorModeChange?: (mode: 'word' | 'html') => void;
  /** Optional controlled active tab including the dedicated Print Content tab */
  activeTab?: AdvancedEditorTab;
  onActiveTabChange?: (tab: AdvancedEditorTab) => void;
  /** Saved print pages attached to this lesson/methodology post */
  printPages?: LessonPrintPage[];
  onPrintPagesChange?: (pages: LessonPrintPage[]) => void;
  /** Saved print presets configured on the Print page */
  printPresets?: LessonPrintPreset[];
  onPrintPresetsChange?: (presets: LessonPrintPreset[]) => void;
  onQuickSavePrintPresets?: (presets: LessonPrintPreset[]) => Promise<void> | void;
  postId?: string;
  postCollection?: 'lessons' | 'methodologies' | 'posts' | 'standalonePrints';
  postTitle?: string;
  postCode?: string;
  allowPostContentEdit?: boolean;
  userRole?: string;
  userId?: string;
  userName?: string;
  isPostOwner?: boolean;
  postAuthorName?: string;
  onQuickSavePrintPages?: (pages: LessonPrintPage[], dirtyDocIds?: string[]) => Promise<void> | void;
  /** General attached files (Cloudflare R2 uploads, Drive links, external URLs) */
  attachedFiles?: PostAttachedFile[];
  onAttachedFilesChange?: (files: PostAttachedFile[]) => void;
  onRemoveSavedR2Key?: (storageKey: string) => void;
  pdfFiles?: PostPdfAttachment[];
  googleDocs?: PostGoogleDocAttachment[];
  onOpenPdfSection?: () => void;
  onOpenGoogleDocsSection?: () => void;
}

export default function AdvancedEditor({
  content,
  onChange,
  embeddedCodes,
  onEmbeddedCodesChange,
  placeholder,
  editorMode = 'word',
  onEditorModeChange,
  activeTab,
  onActiveTabChange,
  printPages,
  onPrintPagesChange,
  printPresets,
  onPrintPresetsChange,
  onQuickSavePrintPresets,
  postId,
  postCollection,
  postTitle,
  postCode,
  allowPostContentEdit = true,
  userRole,
  userId,
  userName,
  isPostOwner,
  postAuthorName,
  onQuickSavePrintPages,
  attachedFiles,
  onAttachedFilesChange,
  onRemoveSavedR2Key,
  pdfFiles,
  googleDocs,
  onOpenPdfSection,
  onOpenGoogleDocsSection,
}: AdvancedEditorProps) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => { setMounted(true); }, []);
  const [codeToEmbed, setCodeToEmbed] = useState('');
  const [showEmbedBar, setShowEmbedBar] = useState(false);
  const [internalTab, setInternalTab] = useState<AdvancedEditorTab>(editorMode);
  const [isPrintPreviewOpen, setIsPrintPreviewOpen] = useState(false);
  const [previewDocId, setPreviewDocId] = useState<string | undefined>(undefined);
  const [activeTypography, setActiveTypography] = useState<WordStyleActiveTypography>({
    fontFamily: '',
    letterSpacing: '',
    wordSpacing: '',
    lineHeight: '',
  });
  const quillRef = useRef<any>(null);
  const quillWrapRef = useRef<HTMLDivElement | null>(null);
  const lastQuillSelectionRef = useRef<{ index: number; length: number } | null>(null);

  const rawTab: AdvancedEditorTab = activeTab ?? internalTab;
  const currentTab: AdvancedEditorTab = allowPostContentEdit ? rawTab : 'print';

  // Automatically load any Google Fonts & WenKai webfonts referenced inside the post HTML
  useEffect(() => {
    if (!mounted || !content) return;
    ensureGoogleFontsInHtmlLoaded(content);
  }, [mounted, content]);

  // Keep internal tab synchronized when uncontrolled and editorMode changes
  useEffect(() => {
    if (activeTab === undefined && internalTab !== 'print' && internalTab !== 'files') {
      setInternalTab(editorMode);
    }
  }, [editorMode, activeTab, internalTab]);

  // Preserve mobile text selection in Word Style (ReactQuill) across toolbar button & picker taps
  useEffect(() => {
    if (!mounted || currentTab !== 'word') return;
    let cleanup: (() => void) | undefined;
    const timer = window.setTimeout(() => {
      const editor = quillRef.current?.getEditor?.();
      const wrap = quillWrapRef.current;
      if (!editor || !wrap) return;
      const toolbar = wrap.querySelector('.ql-toolbar') as HTMLElement | null;
      const qlEditor = wrap.querySelector('.ql-editor') as HTMLElement | null;

      const syncTypographyFromRange = (range: { index: number; length: number } | null) => {
        if (!range) return;
        try {
          const fmt = editor.getFormat(range.index, range.length || 0) || {};
          const rawCustomFont = Array.isArray(fmt.customFont) ? fmt.customFont[0] : fmt.customFont;
          const rawLegacyFont = Array.isArray(fmt.font) ? fmt.font[0] : fmt.font;
          const resolvedFont =
            (typeof rawCustomFont === 'string' && rawCustomFont) ||
            (typeof rawLegacyFont === 'string' && QUILL_FONT_MAP[rawLegacyFont]) ||
            '';
          const ls = Array.isArray(fmt.letterSpacing) ? fmt.letterSpacing[0] : fmt.letterSpacing;
          const ws = Array.isArray(fmt.wordSpacing) ? fmt.wordSpacing[0] : fmt.wordSpacing;
          const lh = Array.isArray(fmt.lineHeight) ? fmt.lineHeight[0] : fmt.lineHeight;
          setActiveTypography({
            fontFamily: typeof resolvedFont === 'string' ? resolvedFont : '',
            letterSpacing: typeof ls === 'string' ? ls : '',
            wordSpacing: typeof ws === 'string' ? ws : '',
            lineHeight: typeof lh === 'string' ? lh : '',
          });
        } catch {
          // ignore transient selection errors
        }
      };

      const onSelectionChange = (range: { index: number; length: number } | null) => {
        if (range && range.length > 0) {
          lastQuillSelectionRef.current = { index: range.index, length: range.length };
        }
        if (range) {
          syncTypographyFromRange(range);
        }
      };
      const onTextChange = (delta: any, _old: any, source: string) => {
        if (source === 'user') {
          const hasTextMutation = Array.isArray(delta?.ops)
            ? delta.ops.some((op: any) => op.insert !== undefined || op.delete !== undefined)
            : true;
          if (hasTextMutation) {
            lastQuillSelectionRef.current = null;
          }
        }
      };
      const onEditorClick = () => {
        const cur = editor.getSelection();
        if (cur && cur.length === 0) {
          lastQuillSelectionRef.current = null;
        }
      };
      const onToolbarPointerDown = () => {
        const cur = editor.getSelection();
        if (cur && cur.length > 0) {
          lastQuillSelectionRef.current = { index: cur.index, length: cur.length };
        }
      };
      const onToolbarClickCapture = (e: Event) => {
        const target = e.target as HTMLElement | null;
        if (!target) return;
        const isAction = Boolean(target.closest('button, .ql-picker-item'));
        if (!isAction) return;
        const cur = editor.getSelection();
        const saved = lastQuillSelectionRef.current;
        if ((!cur || cur.length === 0) && saved && saved.length > 0) {
          const docLen = Math.max(0, editor.getLength() - 1);
          const safeIndex = Math.min(saved.index, docLen);
          const safeLen = Math.min(saved.length, Math.max(0, docLen - safeIndex));
          if (safeLen > 0) {
            editor.setSelection(safeIndex, safeLen, 'silent');
          }
        }
      };

      editor.on('selection-change', onSelectionChange);
      editor.on('text-change', onTextChange);
      qlEditor?.addEventListener('click', onEditorClick);
      toolbar?.addEventListener('pointerdown', onToolbarPointerDown, true);
      toolbar?.addEventListener('click', onToolbarClickCapture, true);

      cleanup = () => {
        editor.off('selection-change', onSelectionChange);
        editor.off('text-change', onTextChange);
        qlEditor?.removeEventListener('click', onEditorClick);
        toolbar?.removeEventListener('pointerdown', onToolbarPointerDown, true);
        toolbar?.removeEventListener('click', onToolbarClickCapture, true);
      };
    }, 60);

    return () => {
      window.clearTimeout(timer);
      cleanup?.();
    };
  }, [mounted, currentTab]);

  const handleSelectTab = (tab: AdvancedEditorTab) => {
    if (activeTab === undefined) {
      setInternalTab(tab);
    }
    onActiveTabChange?.(tab);
    if (tab === 'html' || tab === 'word') {
      onEditorModeChange?.(tab);
    }
  };

  const modules = useMemo(
    () => ({
      toolbar: [
        [{ 'font': ['sans-serif', 'lxgw-wenkai', 'toneoz-pinyin-wenkai', 'battambang', 'kantumruy-pro', 'moul', 'suwannaphum', 'hanuman', 'chenla', 'fasthand', 'inter', 'roboto'] }],
        [{ 'size': ['12px', '14px', '16px', '18px', '20px', '24px', '30px', '36px'] }],
        [{ 'header': [1, 2, 3, 4, 5, 6, false] }],
        ['bold', 'italic', 'underline', 'strike'],
        [{ 'color': [] }, { 'background': [] }],
        [{ 'script': 'sub'}, { 'script': 'super' }],
        [{ 'list': 'ordered'}, { 'list': 'bullet' }],
        [{ 'indent': '-1'}, { 'indent': '+1' }, { 'align': [] }],
        ['link', 'image', 'video'],
        ['clean']
      ],
    }),
    []
  );

  const applyWordFormat = (
    formatName: 'customFont' | 'letterSpacing' | 'wordSpacing' | 'lineHeight',
    value: string | false,
    opts?: { applyAll?: boolean; isBlock?: boolean; clearLegacyFont?: boolean }
  ) => {
    const editor = quillRef.current?.getEditor?.();
    if (!editor) return;

    const totalLen = Math.max(0, editor.getLength() - 1);

    if (opts?.applyAll) {
      if (opts.isBlock) {
        editor.formatLine(0, editor.getLength(), formatName, value, 'user');
      } else {
        if (opts.clearLegacyFont) {
          editor.formatText(0, totalLen, 'font', false, 'user');
        }
        if (totalLen > 0) {
          editor.formatText(0, totalLen, formatName, value, 'user');
        }
        editor.format(formatName, value, 'user');
      }
    } else {
      const liveSel = editor.getSelection();
      const savedSel = lastQuillSelectionRef.current;
      let targetRange: { index: number; length: number } | null = null;
      if (liveSel && liveSel.length > 0) {
        targetRange = liveSel;
      } else if (savedSel && savedSel.length > 0) {
        const safeIndex = Math.min(savedSel.index, totalLen);
        const safeLen = Math.min(savedSel.length, Math.max(0, totalLen - safeIndex));
        if (safeLen > 0) {
          targetRange = { index: safeIndex, length: safeLen };
        }
      } else if (liveSel) {
        targetRange = liveSel;
      }

      if (targetRange && targetRange.length > 0) {
        if (opts?.isBlock) {
          editor.formatLine(targetRange.index, targetRange.length, formatName, value, 'user');
        } else {
          if (opts?.clearLegacyFont) {
            editor.formatText(targetRange.index, targetRange.length, 'font', false, 'user');
          }
          editor.formatText(targetRange.index, targetRange.length, formatName, value, 'user');
        }
        lastQuillSelectionRef.current = { index: targetRange.index, length: targetRange.length };
        try {
          editor.setSelection(targetRange.index, targetRange.length, 'silent');
        } catch {
          // ignore
        }
      } else if (opts?.isBlock) {
        const caretIdx = targetRange ? targetRange.index : 0;
        editor.formatLine(caretIdx, 1, formatName, value, 'user');
      } else {
        if (opts?.clearLegacyFont) {
          editor.format('font', false, 'user');
        }
        editor.format(formatName, value, 'user');
      }
    }

    setActiveTypography((prev) => ({
      ...prev,
      fontFamily: formatName === 'customFont' ? (value || '') : prev.fontFamily,
      letterSpacing: formatName === 'letterSpacing' ? (value || '') : prev.letterSpacing,
      wordSpacing: formatName === 'wordSpacing' ? (value || '') : prev.wordSpacing,
      lineHeight: formatName === 'lineHeight' ? (value || '') : prev.lineHeight,
    }));
  };

  const applyWordLangTypography = (
    cfg: MultiLangTypographyConfig,
    applyAll = false
  ) => {
    const editor = quillRef.current?.getEditor?.();
    if (!editor) return;
    loadLangTypographyFonts(cfg);

    const totalLen = Math.max(0, editor.getLength() - 1);
    if (totalLen <= 0) return;

    let startIdx = 0;
    let sliceLen = totalLen;

    if (!applyAll) {
      const liveSel = editor.getSelection();
      const savedSel = lastQuillSelectionRef.current;
      if (liveSel && liveSel.length > 0) {
        startIdx = liveSel.index;
        sliceLen = liveSel.length;
      } else if (savedSel && savedSel.length > 0) {
        startIdx = Math.min(savedSel.index, totalLen);
        sliceLen = Math.min(savedSel.length, Math.max(0, totalLen - startIdx));
      } else {
        alert('សូមអូសជ្រើសអក្សរដែលចង់ដាក់ 3 ភាសាជាមុនសិន!');
        return;
      }
    }

    if (sliceLen <= 0) return;
    const textSlice: string = editor.getText(startIdx, sliceLen);
    const runs = splitTextByScriptRuns(textSlice);

    for (const run of runs) {
      if (!run.lang) continue;
      const spec = cfg[run.lang];
      if (!spec) continue;
      const runStart = startIdx + run.start;
      const runLen = run.length;
      if (runLen <= 0) continue;

      if (spec.fontFamily?.trim()) {
        editor.formatText(runStart, runLen, 'font', false, 'user');
        editor.formatText(runStart, runLen, 'customFont', spec.fontFamily.trim(), 'user');
      }
      if (spec.fontSize !== null && Number.isFinite(spec.fontSize)) {
        editor.formatText(runStart, runLen, 'size', false, 'user');
        editor.formatText(runStart, runLen, 'customSize', `${spec.fontSize}px`, 'user');
      }
    }
    if (!applyAll) {
      lastQuillSelectionRef.current = { index: startIdx, length: sliceLen };
      try {
        editor.setSelection(startIdx, sliceLen, 'silent');
      } catch {
        // ignore
      }
    }
  };

  const clearWordLangTypography = (applyAll = false) => {
    const editor = quillRef.current?.getEditor?.();
    if (!editor) return;
    const totalLen = Math.max(0, editor.getLength() - 1);
    if (totalLen <= 0) return;

    let startIdx = 0;
    let sliceLen = totalLen;

    if (!applyAll) {
      const liveSel = editor.getSelection();
      const savedSel = lastQuillSelectionRef.current;
      if (liveSel && liveSel.length > 0) {
        startIdx = liveSel.index;
        sliceLen = liveSel.length;
      } else if (savedSel && savedSel.length > 0) {
        startIdx = Math.min(savedSel.index, totalLen);
        sliceLen = Math.min(savedSel.length, Math.max(0, totalLen - startIdx));
      } else {
        alert('សូមអូសជ្រើសអក្សរដែលចង់បិទ 3 ភាសាជាមុនសិន!');
        return;
      }
    }

    if (sliceLen <= 0) return;
    editor.formatText(startIdx, sliceLen, 'font', false, 'user');
    editor.formatText(startIdx, sliceLen, 'customFont', false, 'user');
    editor.formatText(startIdx, sliceLen, 'size', false, 'user');
    editor.formatText(startIdx, sliceLen, 'customSize', false, 'user');
    if (!applyAll) {
      lastQuillSelectionRef.current = { index: startIdx, length: sliceLen };
      try {
        editor.setSelection(startIdx, sliceLen, 'silent');
      } catch {
        // ignore
      }
    }
  };

  const handleInsertCode = () => {
    if (!codeToEmbed.trim()) return;
    
    let finalCode = codeToEmbed.trim();
    // Auto wrap bare youtube links
    if (finalCode.startsWith('http') && !finalCode.includes('<')) {
      if (finalCode.includes('youtube.com/embed') || finalCode.includes('youtu.be/')) {
        let src = finalCode;
        if (finalCode.includes('youtu.be/')) {
          const id = finalCode.split('youtu.be/')[1].split('?')[0];
          src = `https://www.youtube.com/embed/${id}`;
        }
        finalCode = `<iframe width="100%" height="450" src="${src}" title="YouTube video player" frameborder="0" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen style="border-radius: 12px; margin: 1rem 0;"></iframe>`;
      }
    }

    // Add to embedded codes array so it's not lost
    const newCodes = [...(embeddedCodes || []), finalCode];
    onEmbeddedCodesChange(newCodes);
    const embedIndex = newCodes.length - 1;
    const placeholderToken = `[EMBED_${embedIndex}]`;

    // Insert into editor
    if (quillRef.current) {
      const editor = quillRef.current.getEditor();
      const range = editor.getSelection(true);
      editor.insertText(range.index, `\n${placeholderToken}\n`);
      editor.setSelection(range.index + placeholderToken.length + 2);
    } else {
      // Fallback if not in word mode
      onChange(content + '\n' + placeholderToken + '\n');
    }

    setCodeToEmbed('');
  };

  const handleRemoveEmbeddedCode = (index: number) => {
    const newCodes = [...(embeddedCodes || [])];
    newCodes.splice(index, 1);
    onEmbeddedCodesChange(newCodes);
  };

  const handleUpdateEmbeddedCode = (index: number, newCode: string) => {
    const newCodes = [...(embeddedCodes || [])];
    newCodes[index] = newCode;
    onEmbeddedCodesChange(newCodes);
  };

  if (!mounted) {
    return (
      <div style={{ minHeight: '400px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        កំពុងផ្ទុកផ្ទាំងសរសេរ...
      </div>
    );
  }

  const safePrintPages = printPages || [];
  const safePrintDocsCount = groupPrintPagesIntoDocuments(safePrintPages).length;
  const showPrintTab = Boolean(onPrintPagesChange);
  const safeAttachedFiles = attachedFiles || [];
  const safePdfFiles = pdfFiles || [];
  const safeGoogleDocs = googleDocs || [];
  const totalAttachedCount = safeAttachedFiles.length + safePdfFiles.length + safeGoogleDocs.length;
  const showFilesTab = allowPostContentEdit && Boolean(onAttachedFilesChange);

  return (
    <div className="advanced-editor" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      
      {/* Toolbars & Mode Selector */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem', background: 'var(--bg-secondary)', padding: '0.6rem 0.75rem', borderRadius: '12px', border: '1px solid var(--border-color)' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
            {showPrintTab && (
              <button
                type="button"
                onClick={() => handleSelectTab('print')}
                style={{
                  padding: '0.45rem 0.85rem',
                  borderRadius: '8px',
                  border: currentTab === 'print' ? 'none' : '1px solid rgba(79, 70, 229, 0.35)',
                  background: currentTab === 'print' ? '#4f46e5' : 'rgba(79, 70, 229, 0.08)',
                  color: currentTab === 'print' ? '#ffffff' : '#6366f1',
                  fontWeight: 700,
                  fontSize: '0.86rem',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.35rem',
                }}
              >
                <AppIcon name="printer" size={15} />
                <span>ខ្លឹមសារសម្រាប់ Print</span>
                {safePrintPages.length > 0 && (
                  <span
                    style={{
                      fontSize: '0.72rem',
                      fontWeight: 800,
                      padding: '0.08rem 0.42rem',
                      borderRadius: '999px',
                      background: currentTab === 'print' ? 'rgba(255,255,255,0.22)' : '#4f46e5',
                      color: '#ffffff',
                    }}
                  >
                    {safePrintDocsCount} ឯកសារ · {safePrintPages.length}ទំ
                  </span>
                )}
              </button>
            )}
            {allowPostContentEdit && (
            <button
              type="button"
              onClick={() => handleSelectTab('html')}
              style={{
                padding: '0.45rem 0.85rem',
                borderRadius: '8px',
                border: 'none',
                background: currentTab === 'html' ? 'var(--primary-color)' : 'transparent',
                color: currentTab === 'html' ? 'white' : 'var(--text-primary)',
                fontWeight: 600,
                fontSize: '0.86rem',
                cursor: 'pointer',
              }}
            >
              HTML Style
            </button>
            )}
            {allowPostContentEdit && (
            <button
              type="button"
              onClick={() => handleSelectTab('word')}
              style={{
                padding: '0.45rem 0.85rem',
                borderRadius: '8px',
                border: 'none',
                background: currentTab === 'word' ? 'var(--primary-color)' : 'transparent',
                color: currentTab === 'word' ? 'white' : 'var(--text-primary)',
                fontWeight: 600,
                fontSize: '0.86rem',
                cursor: 'pointer',
              }}
            >
              Word Style
            </button>
            )}
            {showFilesTab && (
            <button
              type="button"
              onClick={() => handleSelectTab('files')}
              style={{
                padding: '0.45rem 0.85rem',
                borderRadius: '8px',
                border: currentTab === 'files' ? 'none' : '1px solid rgba(13, 148, 136, 0.35)',
                background: currentTab === 'files' ? '#0d9488' : 'rgba(13, 148, 136, 0.08)',
                color: currentTab === 'files' ? '#ffffff' : '#0f766e',
                fontWeight: 700,
                fontSize: '0.86rem',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem',
              }}
            >
              <AppIcon name="folder" size={15} />
              <span>ឯកសារភ្ជាប់</span>
              {totalAttachedCount > 0 && (
                <span
                  style={{
                    fontSize: '0.72rem',
                    fontWeight: 800,
                    padding: '0.08rem 0.42rem',
                    borderRadius: '999px',
                    background: currentTab === 'files' ? 'rgba(255,255,255,0.22)' : '#0d9488',
                    color: '#ffffff',
                  }}
                >
                  {totalAttachedCount}
                </span>
              )}
            </button>
            )}
          </div>

          {currentTab !== 'print' && currentTab !== 'files' && (
            <button
              type="button"
              onClick={() => setShowEmbedBar((v) => !v)}
              style={{
                padding: '0.38rem 0.7rem',
                borderRadius: '8px',
                border: '1px solid var(--border-color)',
                background: showEmbedBar ? 'var(--main-bg)' : 'transparent',
                color: 'var(--text-secondary)',
                fontSize: '0.8rem',
                fontWeight: 600,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.3rem',
                whiteSpace: 'nowrap',
              }}
            >
              <span>Embed កូដ{embeddedCodes?.length ? ` (${embeddedCodes.length})` : ''}</span>
              <AppIcon name="chevron-down" size={13} style={{ transform: showEmbedBar ? 'rotate(180deg)' : 'none', transition: 'transform 0.15s' }} />
            </button>
          )}
        </div>

        {currentTab !== 'print' && currentTab !== 'files' && showEmbedBar && (
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', paddingTop: '0.35rem', borderTop: '1px dashed var(--border-color)' }}>
            <input 
              type="text" 
              placeholder="បញ្ចូល Embed កូដ (ឧ. iframe youtube...)" 
              value={codeToEmbed}
              onChange={(e) => setCodeToEmbed(e.target.value)}
              style={{ flex: 1, minWidth: '200px', padding: '0.5rem 0.85rem', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--main-bg)', color: 'var(--text-primary)' }}
            />
            <button 
              type="button" 
              onClick={handleInsertCode}
              style={{ padding: '0.5rem 1rem', borderRadius: '8px', border: 'none', background: 'var(--accent-primary)', color: 'white', fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap' }}
            >
              បញ្ចូលកូដ
            </button>
          </div>
        )}
      </div>

      {/* Editor Area */}
      <div style={{ display: 'flex', gap: '1rem', flexDirection: 'column' }}>
        
        {/* Dedicated Print Content Mode (Google Docs-like WYSIWYG) */}
        {currentTab === 'print' && onPrintPagesChange && (
          <PrintDocEditor
            pages={safePrintPages}
            onChange={onPrintPagesChange}
            postTitle={postTitle}
            postCode={postCode}
            userRole={userRole}
            userId={userId}
            userName={userName}
            isPostOwner={isPostOwner}
            postAuthorName={postAuthorName}
            onQuickSave={onQuickSavePrintPages}
            onOpenPrintPreview={(docId) => {
              setPreviewDocId(docId);
              setIsPrintPreviewOpen(true);
            }}
          />
        )}

        {/* HTML Mode */}
        {currentTab === 'html' && (
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
            <textarea 
              value={content} 
              onChange={(e) => onChange(e.target.value)}
              placeholder={placeholder || "សរសេរកូដ HTML ទីនេះ..."}
              style={{ width: '100%', minHeight: '400px', flex: 1, padding: '1rem', borderRadius: '12px', border: '1px solid var(--border-color)', background: '#1e1e1e', color: '#d4d4d4', fontFamily: 'monospace', fontSize: '14px', lineHeight: 1.5, resize: 'vertical' }}
            />
          </div>
        )}

        {/* Word Mode */}
        {currentTab === 'word' && (
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
            <div
              ref={quillWrapRef}
              style={{
                background: 'var(--main-bg)',
                borderRadius: '12px',
                border: '1px solid var(--border-color)',
                overflow: 'visible',
                paddingBottom: '48px',
              }}
            >
              <WordStyleTypographyBar
                activeTypography={activeTypography}
                onApplyFont={(fontCss, applyAll) =>
                  applyWordFormat('customFont', fontCss, {
                    applyAll,
                    clearLegacyFont: true,
                  })
                }
                onResetFont={(applyAll) =>
                  applyWordFormat('customFont', false, {
                    applyAll,
                    clearLegacyFont: true,
                  })
                }
                onApplyLetterSpacing={(val, applyAll) =>
                  applyWordFormat('letterSpacing', val, { applyAll })
                }
                onApplyWordSpacing={(val, applyAll) =>
                  applyWordFormat('wordSpacing', val, { applyAll })
                }
                onApplyLineHeight={(val, applyAll) =>
                  applyWordFormat('lineHeight', val, { applyAll, isBlock: true })
                }
                onResetAllSpacing={(applyAll) => {
                  applyWordFormat('letterSpacing', false, { applyAll });
                  applyWordFormat('wordSpacing', false, { applyAll });
                  applyWordFormat('lineHeight', false, { applyAll, isBlock: true });
                }}
                onApplyLangTypography={(cfg, applyAll) =>
                  applyWordLangTypography(cfg, applyAll)
                }
                onClearLangTypography={(applyAll) =>
                  clearWordLangTypography(applyAll)
                }
              />
              <ReactQuill 
                ref={quillRef}
                theme="snow" 
                value={content} 
                onChange={onChange} 
                modules={modules}
                placeholder={placeholder || "សរសេរអត្ថបទទីនេះ..."}
                style={{ minHeight: '350px' }}
              />
            </div>
          </div>
        )}

      </div>

      {/* Attached Files Mode */}
      {currentTab === 'files' && onAttachedFilesChange && (
        <PostAttachedFilesTab
          files={safeAttachedFiles}
          onChange={onAttachedFilesChange}
          onRemoveSavedR2Key={onRemoveSavedR2Key}
          postCode={postCode}
          postId={postId}
          pdfFiles={safePdfFiles}
          googleDocs={safeGoogleDocs}
          onOpenPdfSection={onOpenPdfSection}
          onOpenGoogleDocsSection={onOpenGoogleDocsSection}
        />
      )}

      {/* Embedded Codes Manager */}
      {currentTab !== 'print' && currentTab !== 'files' && embeddedCodes && embeddedCodes.length > 0 && (
        <div style={{ marginTop: '1rem', background: 'rgba(59, 130, 246, 0.05)', padding: '1.5rem', borderRadius: '12px', border: '1px dashed rgba(59, 130, 246, 0.3)' }}>
          <h4 style={{ margin: '0 0 1rem 0', color: '#3b82f6', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="16 18 22 12 16 6"></polyline><polyline points="8 6 2 12 8 18"></polyline></svg>
            កូដដែលបានបញ្ចូល (Embeds)
          </h4>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            {embeddedCodes.map((code, index) => (
              <div key={index} style={{ display: 'flex', gap: '0.5rem', alignItems: 'flex-start' }}>
                <textarea 
                  value={code}
                  onChange={(e) => handleUpdateEmbeddedCode(index, e.target.value)}
                  style={{ flex: 1, minHeight: '60px', padding: '0.5rem', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--main-bg)', color: 'var(--text-primary)', fontFamily: 'monospace', fontSize: '12px' }}
                />
                <button 
                  type="button"
                  onClick={() => handleRemoveEmbeddedCode(index)}
                  style={{ padding: '0.5rem', background: 'rgba(239, 68, 68, 0.1)', color: '#ef4444', border: 'none', borderRadius: '8px', cursor: 'pointer' }}
                  title="លុបកូដនេះ"
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
                </button>
              </div>
            ))}
          </div>
          <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginTop: '1rem', marginBottom: 0 }}>
            * កូដទាំងនេះត្រូវបានរក្សាទុកដោយឡែក ដើម្បីការពារកុំឲ្យបាត់បង់នៅពេលកែប្រែក្នុង Word Style។ លោកអ្នកអាចកែប្រែកូដដើមនៅទីនេះដោយផ្ទាល់។
          </p>
        </div>
      )}

      {/* Live Preview & Print Modal directly from Editor */}
      {showPrintTab && (
        <LessonPrintPagesModal
          isOpen={isPrintPreviewOpen}
          onClose={() => {
            setIsPrintPreviewOpen(false);
            setPreviewDocId(undefined);
          }}
          postTitle={postTitle || 'ឯកសារសម្រាប់ Print'}
          postCode={postCode}
          postId={postId}
          postCollection={postCollection}
          pages={safePrintPages}
          presets={printPresets}
          initialSelectedDocId={previewDocId}
          userRole={userRole}
          userId={userId}
          userName={userName}
          onSavePresets={async (nextPresets) => {
            onPrintPresetsChange?.(nextPresets);
            if (onQuickSavePrintPresets) {
              await onQuickSavePrintPresets(nextPresets);
            }
          }}
        />
      )}
    </div>
  );
}

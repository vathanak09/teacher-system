"use client";

import React, { useEffect, useRef, useState } from 'react';
import { AppIcon } from '@/components/AppIcons';
import { PRINT_DOC_CONTENT_CSS } from './PrintDocPageRenderer';
import {
  copyFormattedHtmlToClipboard,
  extractFormattedTextForPrint,
} from '@/utils/postRichTextExtractor';
import {
  MultiLangTypographyConfig,
  buildLangTypographyCssVars,
  hasActiveLangTypography,
  stripLangSpansFromRoot,
  tagLangSpansInRoot,
} from '@/utils/langTypography';

export interface PostViewAsTextPanelProps {
  initialHtml: string;
  langTypography?: MultiLangTypographyConfig;
  canSendToPrintPage?: boolean;
  onSendToPrintPage?: (currentHtml: string) => void;
  onClose: () => void;
}

export default function PostViewAsTextPanel({
  initialHtml,
  langTypography,
  canSendToPrintPage = false,
  onSendToPrintPage,
  onClose,
}: PostViewAsTextPanelProps) {
  const editorRef = useRef<HTMLDivElement | null>(null);
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'error'>('idle');
  const [copyScopeLabel, setCopyScopeLabel] = useState<string>('');

  useEffect(() => {
    if (editorRef.current) {
      editorRef.current.innerHTML = initialHtml || '<p><br /></p>';
      if (hasActiveLangTypography(langTypography)) {
        tagLangSpansInRoot(editorRef.current, langTypography);
      }
    }
  }, [initialHtml]);

  useEffect(() => {
    if (!editorRef.current) return;
    if (hasActiveLangTypography(langTypography)) {
      tagLangSpansInRoot(editorRef.current, langTypography);
    } else {
      stripLangSpansFromRoot(editorRef.current);
    }
  }, [langTypography]);

  const getCurrentHtml = (): string => {
    const raw = editorRef.current?.innerHTML || initialHtml || '';
    return extractFormattedTextForPrint(raw, 'word', null) || raw;
  };

  const handleCopyFormatted = async () => {
    const root = editorRef.current;
    if (!root) return;

    // If user selected a specific slice of text inside the panel, copy that slice with full HTML format;
    // otherwise copy the entire formatted document!
    let htmlToCopy = root.innerHTML;
    let plainToCopy = root.innerText || root.textContent || '';
    let copiedSelection = false;

    const sel = typeof window !== 'undefined' ? window.getSelection() : null;
    if (sel && sel.rangeCount > 0) {
      const range = sel.getRangeAt(0);
      if (!range.collapsed && root.contains(range.commonAncestorContainer)) {
        const frag = range.cloneContents();
        const wrap = document.createElement('div');
        wrap.appendChild(frag);
        if (wrap.innerHTML.trim()) {
          htmlToCopy = wrap.innerHTML;
          plainToCopy = range.toString();
          copiedSelection = true;
        }
      }
    }

    const ok = await copyFormattedHtmlToClipboard(htmlToCopy, plainToCopy);
    if (ok) {
      setCopyScopeLabel(copiedSelection ? 'បាន Copy ផ្នែកដែលជ្រើស!' : 'បាន Copy ទាំងអស់ + Format!');
      setCopyStatus('copied');
      window.setTimeout(() => setCopyStatus('idle'), 2600);
    } else {
      setCopyStatus('error');
      window.setTimeout(() => setCopyStatus('idle'), 2600);
    }
  };

  const handleResetOriginal = () => {
    if (editorRef.current) {
      editorRef.current.innerHTML = initialHtml || '<p><br /></p>';
    }
  };

  return (
    <div
      className="post-text-panel"
      style={{
        display: 'flex',
        flexDirection: 'column',
        borderRadius: '12px',
        overflow: 'hidden',
      }}
    >
      <style dangerouslySetInnerHTML={{ __html: PRINT_DOC_CONTENT_CSS }} />

      {/* Top Sticky Action Bar for View as Text */}
      <div
        className="post-text-panel-header"
        style={{
          padding: '0.6rem 0.85rem',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.5rem',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', minWidth: 0 }}>
          <div
            style={{
              width: '28px',
              height: '28px',
              borderRadius: '7px',
              background: '#4f46e5',
              color: '#ffffff',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <AppIcon name="file-text" size={15} />
          </div>
          <div>
            <div className="post-text-panel-title" style={{ fontSize: '0.84rem', fontWeight: 800 }}>
              របៀបមើលជាអក្សរ (View as Text)
            </div>
            <div className="post-text-panel-subtitle" style={{ fontSize: '0.72rem' }}>
              យកតែអក្សរសុទ្ធ និង Format តួអក្សរ (Font, ពណ៌, Bold, Italic, Underline) — មិនជាប់ Table, ទំហំអក្សរ ឬ Highlight ទេ
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.38rem' }}>
          <button
            type="button"
            onClick={handleCopyFormatted}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.32rem',
              padding: '0.42rem 0.78rem',
              borderRadius: '8px',
              border: 'none',
              background:
                copyStatus === 'copied'
                  ? '#10b981'
                  : copyStatus === 'error'
                  ? '#ef4444'
                  : '#4f46e5',
              color: '#ffffff',
              fontSize: '0.78rem',
              fontWeight: 700,
              cursor: 'pointer',
              whiteSpace: 'nowrap',
            }}
            title="Copy អក្សរសុទ្ធទាំង Format តួអក្សរ (Font, ពណ៌, Bold, Italic, Underline)"
          >
            <AppIcon name={copyStatus === 'copied' ? 'check' : 'copy'} size={14} />
            <span>
              {copyStatus === 'copied'
                ? copyScopeLabel
                : copyStatus === 'error'
                ? 'មិនអាច Copy'
                : 'Copy ទាំង Format'}
            </span>
          </button>

          {canSendToPrintPage && onSendToPrintPage && (
            <button
              type="button"
              onClick={() => onSendToPrintPage(getCurrentHtml())}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.32rem',
                padding: '0.42rem 0.75rem',
                borderRadius: '8px',
                border: 'none',
                background: '#059669',
                color: '#ffffff',
                fontSize: '0.78rem',
                fontWeight: 700,
                cursor: 'pointer',
                whiteSpace: 'nowrap',
              }}
              title="នាំចូលខ្លឹមសារទាំង Format នេះចូលទំព័រ Print របស់ Post ដោយផ្ទាល់"
            >
              <AppIcon name="printer" size={14} />
              <span>ដាក់ចូល Print Page</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleResetOriginal}
            className="post-text-panel-btn"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.25rem',
              padding: '0.4rem 0.62rem',
              borderRadius: '8px',
              borderWidth: '1px',
              borderStyle: 'solid',
              fontSize: '0.76rem',
              fontWeight: 700,
              cursor: 'pointer',
            }}
            title="ត្រឡប់អត្ថបទដើមវិញ"
          >
            <AppIcon name="refresh-cw" size={13} />
            <span>ដើមវិញ</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="post-text-panel-btn post-text-panel-btn--strong"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.25rem',
              padding: '0.4rem 0.65rem',
              borderRadius: '8px',
              borderWidth: '1px',
              borderStyle: 'solid',
              fontSize: '0.76rem',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            <AppIcon name="x" size={13} />
            <span>ត្រឡប់ទម្រង់ដើម</span>
          </button>
        </div>
      </div>

      {/* Editable Rich Text Sheet (preserves Bold, Headings, Colors, Fonts, Tables, Lists) */}
      <div
        className="post-text-panel-body"
        style={{
          padding: 'clamp(0.9rem, 2.5vw, 1.8rem)',
          minHeight: '360px',
          overflowX: 'auto',
        }}
      >
        <div
          ref={editorRef}
          contentEditable
          suppressContentEditableWarning
          data-bsis-lang-active={hasActiveLangTypography(langTypography) ? 'true' : undefined}
          className="bsis-print-doc-sheet bsis-print-doc-content post-text-panel-sheet"
          style={{
            maxWidth: '860px',
            margin: '0 auto',
            minHeight: '300px',
            fontSize: '12pt',
            lineHeight: 1.65,
            outline: 'none',
            WebkitUserSelect: 'text',
            userSelect: 'text',
            ...(buildLangTypographyCssVars(langTypography, 16) as React.CSSProperties),
          }}
        />
      </div>
    </div>
  );
}

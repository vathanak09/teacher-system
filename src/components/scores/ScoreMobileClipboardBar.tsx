"use client";

import React, { useEffect, useState } from 'react';
import { AppIcon } from '@/components/AppIcons';
import { readClipboardTextSafe } from './scoreCellClipboard';

export interface ScoreMobileClipboardBarProps {
  visible: boolean;
  isCompactViewport: boolean;
  touchSelectMode: boolean;
  tapExtendPending: boolean;
  hasSelection: boolean;
  selRowsCount: number;
  selColsCount: number;
  selCellsTotal: number;
  activeCellSummary?: string;
  copiedMatrix: string[][] | null;
  canUndo: boolean;
  toastMessage: string;
  onToggleTouchSelectMode: () => void;
  onToggleTapExtend: () => void;
  onSelectDown: () => void;
  onSelectFullColumn: () => void;
  onSelectFullRow: () => void;
  onCopy: () => void;
  onPasteInternal: () => void;
  onPasteExternalText: (rawText: string) => void;
  onFillDown: () => void;
  onClear: () => void;
  onUndo: () => void;
  onClose: () => void;
}

/**
 * Sticky touch-friendly Copy/Paste/Fill action dock for the Score Entry table.
 * Sits safely above the mobile bottom navigation bar and lifts above the soft keyboard
 * using `window.visualViewport`.
 */
export default function ScoreMobileClipboardBar({
  visible,
  isCompactViewport,
  touchSelectMode,
  tapExtendPending,
  hasSelection,
  selRowsCount,
  selColsCount,
  selCellsTotal,
  activeCellSummary,
  copiedMatrix,
  canUndo,
  toastMessage,
  onToggleTouchSelectMode,
  onToggleTapExtend,
  onSelectDown,
  onSelectFullColumn,
  onSelectFullRow,
  onCopy,
  onPasteInternal,
  onPasteExternalText,
  onFillDown,
  onClear,
  onUndo,
  onClose,
}: ScoreMobileClipboardBarProps) {
  const [keyboardInsetPx, setKeyboardInsetPx] = useState(0);
  const [showQuickPasteBox, setShowQuickPasteBox] = useState(false);
  const [manualPasteText, setManualPasteText] = useState('');

  useEffect(() => {
    if (!visible) {
      setShowQuickPasteBox(false);
      setManualPasteText('');
      setKeyboardInsetPx(0);
      return;
    }
    if (typeof window === 'undefined' || !window.visualViewport) return;

    const vv = window.visualViewport;
    const syncViewport = () => {
      const inset = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop));
      setKeyboardInsetPx(inset > 110 ? inset : 0);
    };

    syncViewport();
    vv.addEventListener('resize', syncViewport);
    vv.addEventListener('scroll', syncViewport);
    return () => {
      vv.removeEventListener('resize', syncViewport);
      vv.removeEventListener('scroll', syncViewport);
    };
  }, [visible]);

  useEffect(() => {
    if (!hasSelection) {
      setShowQuickPasteBox(false);
      setManualPasteText('');
    }
  }, [hasSelection]);

  if (!visible) return null;

  const handleTriggerExternalPaste = async () => {
    const clip = await readClipboardTextSafe();
    if (clip.ok && clip.text.trim().length > 0) {
      setShowQuickPasteBox(false);
      setManualPasteText('');
      onPasteExternalText(clip.text);
      return;
    }
    setShowQuickPasteBox(true);
  };

  const handleSmartPasteClick = () => {
    if (copiedMatrix) {
      onPasteInternal();
      return;
    }
    void handleTriggerExternalPaste();
  };

  const handleSubmitManualPaste = () => {
    if (!manualPasteText.trim()) return;
    const raw = manualPasteText;
    setShowQuickPasteBox(false);
    setManualPasteText('');
    onPasteExternalText(raw);
  };

  const copiedPreviewLabel = (() => {
    if (!copiedMatrix || copiedMatrix.length === 0) return '';
    if (copiedMatrix.length === 1 && copiedMatrix[0]?.length === 1) {
      const val = copiedMatrix[0][0];
      return val ? `«${val}»` : 'ប្រអប់ទទេ';
    }
    return `${copiedMatrix.length}×${copiedMatrix[0]?.length || 1}`;
  })();

  const actionBtnMinH = isCompactViewport ? '38px' : '29px';

  return (
    <div
      data-score-selection-bar="true"
      className={`score-clipboard-dock no-print${isCompactViewport ? ' is-compact' : ''}`}
      onMouseDown={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
      style={
        keyboardInsetPx > 0
          ? { bottom: `${keyboardInsetPx + 8}px` }
          : undefined
      }
    >
      {/* Top Status Row */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.45rem',
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap', minWidth: 0, flex: 1 }}>
          {tapExtendPending ? (
            <span
              style={{
                padding: '0.18rem 0.55rem',
                borderRadius: '999px',
                background: 'rgba(59, 130, 246, 0.28)',
                border: '1px solid #60a5fa',
                color: '#dbeafe',
                fontSize: '0.75rem',
                fontWeight: 700,
              }}
            >
              👆 ចុចលើប្រអប់ទី ២ ដើម្បីពង្រីកការជ្រើស (ទាញចុះ ឬឆ្លងជួរ)
            </span>
          ) : hasSelection ? (
            <span
              style={{
                color: '#93c5fd',
                fontSize: '0.76rem',
                fontWeight: 700,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
                maxWidth: isCompactViewport ? '68vw' : '380px',
              }}
              title={activeCellSummary}
            >
              {selCellsTotal > 1
                ? `បានជ្រើស ${selCellsTotal} ប្រអប់ (${selRowsCount}×${selColsCount})`
                : activeCellSummary || 'បានជ្រើស 1 ប្រអប់'}
            </span>
          ) : (
            <span style={{ color: '#cbd5e1', fontSize: '0.75rem', fontWeight: 700 }}>
              ចុចជាប់ (Hold) លើប្រអប់ណាមួយដើម្បី Copy / Paste
            </span>
          )}

          {copiedPreviewLabel && (
            <span
              style={{
                padding: '0.12rem 0.48rem',
                borderRadius: '999px',
                background: 'rgba(16, 185, 129, 0.2)',
                border: '1px solid rgba(52, 211, 153, 0.45)',
                color: '#a7f3d0',
                fontSize: '0.72rem',
                fontWeight: 700,
              }}
            >
              📋 {copiedPreviewLabel}
            </span>
          )}

          {toastMessage && (
            <span style={{ color: '#6ee7b7', fontSize: '0.74rem', fontWeight: 700 }}>
              ✓ {toastMessage}
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={onClose}
          style={{
            width: isCompactViewport ? '30px' : '24px',
            height: isCompactViewport ? '30px' : '24px',
            borderRadius: '999px',
            border: '1px solid #475569',
            background: '#1e293b',
            color: '#cbd5e1',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            flexShrink: 0,
          }}
          title="បិទ (Esc)"
          aria-label="បិទផ្ទាំង Copy/Paste"
        >
          <AppIcon name="x" size={13} />
        </button>
      </div>

      {/* Primary Action Buttons */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '0.35rem',
        }}
      >
        {hasSelection && (
          <button
            type="button"
            onClick={onCopy}
            style={{
              minHeight: actionBtnMinH,
              padding: isCompactViewport ? '0.32rem 0.78rem' : '0.24rem 0.65rem',
              borderRadius: '999px',
              border: '1px solid #3b82f6',
              background: 'rgba(59, 130, 246, 0.22)',
              color: '#dbeafe',
              fontSize: isCompactViewport ? '0.8rem' : '0.75rem',
              fontWeight: 700,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.3rem',
            }}
            title="ចម្លងប្រអប់ដែលបានជ្រើស (Ctrl+C)"
          >
            <AppIcon name="copy" size={13} />
            <span>Copy</span>
          </button>
        )}

        {hasSelection && (
          <button
            type="button"
            onClick={handleSmartPasteClick}
            style={{
              minHeight: actionBtnMinH,
              padding: isCompactViewport ? '0.32rem 0.82rem' : '0.24rem 0.68rem',
              borderRadius: '999px',
              border: 'none',
              background: copiedMatrix
                ? 'linear-gradient(135deg, #10b981, #059669)'
                : 'rgba(16, 185, 129, 0.25)',
              color: '#ffffff',
              fontSize: isCompactViewport ? '0.8rem' : '0.75rem',
              fontWeight: 800,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.3rem',
            }}
            title="បិទភ្ជាប់ទិន្នន័យចូលប្រអប់ដែលបានជ្រើស (Ctrl+V)"
          >
            <AppIcon name="clipboard-check" size={13} />
            <span>
              {copiedMatrix
                ? `Paste ${copiedPreviewLabel}`
                : 'Paste'}
            </span>
          </button>
        )}

        {hasSelection && (copiedMatrix || isCompactViewport) && (
          <button
            type="button"
            onClick={() => void handleTriggerExternalPaste()}
            style={{
              minHeight: actionBtnMinH,
              padding: isCompactViewport ? '0.32rem 0.72rem' : '0.24rem 0.6rem',
              borderRadius: '999px',
              border: '1px solid rgba(56, 189, 248, 0.45)',
              background: showQuickPasteBox
                ? 'rgba(14, 165, 233, 0.35)'
                : 'rgba(14, 165, 233, 0.16)',
              color: '#bae6fd',
              fontSize: isCompactViewport ? '0.78rem' : '0.73rem',
              fontWeight: 700,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.28rem',
            }}
            title="បិទភ្ជាប់ទិន្នន័យដែលបាន Copy ពី Telegram / Excel / Sheets លើទូរស័ព្ទ"
          >
            <span>📋 ពីទូរស័ព្ទ</span>
          </button>
        )}

        {hasSelection && (
          <button
            type="button"
            onClick={onFillDown}
            style={{
              minHeight: actionBtnMinH,
              padding: isCompactViewport ? '0.32rem 0.72rem' : '0.24rem 0.6rem',
              borderRadius: '999px',
              border: '1px solid rgba(168, 85, 247, 0.48)',
              background: 'rgba(168, 85, 247, 0.2)',
              color: '#e9d5ff',
              fontSize: isCompactViewport ? '0.78rem' : '0.73rem',
              fontWeight: 700,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.26rem',
            }}
            title="ចាក់តម្លៃជួរខាងលើចុះទៅក្រោមទាំងអស់"
          >
            <AppIcon name="arrow-down" size={13} />
            <span>ចាក់ចុះក្រោម</span>
          </button>
        )}

        {canUndo && (
          <button
            type="button"
            onClick={onUndo}
            style={{
              minHeight: actionBtnMinH,
              padding: isCompactViewport ? '0.32rem 0.7rem' : '0.24rem 0.58rem',
              borderRadius: '999px',
              border: '1px solid rgba(251, 191, 36, 0.5)',
              background: 'rgba(245, 158, 11, 0.18)',
              color: '#fde68a',
              fontSize: isCompactViewport ? '0.78rem' : '0.73rem',
              fontWeight: 700,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.25rem',
            }}
            title="ត្រឡប់ការ Paste / សម្អាត ក្រោយគេវិញ"
          >
            <AppIcon name="refresh-cw" size={12} />
            <span>ត្រឡប់វិញ</span>
          </button>
        )}

        {hasSelection && (
          <button
            type="button"
            onClick={onClear}
            style={{
              minHeight: actionBtnMinH,
              padding: isCompactViewport ? '0.32rem 0.68rem' : '0.24rem 0.56rem',
              borderRadius: '999px',
              border: '1px solid rgba(239, 68, 68, 0.45)',
              background: 'rgba(239, 68, 68, 0.16)',
              color: '#fca5a5',
              fontSize: isCompactViewport ? '0.78rem' : '0.73rem',
              fontWeight: 700,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.25rem',
            }}
            title="សម្អាតទិន្នន័យក្នុងប្រអប់ដែលបានជ្រើស (Delete)"
          >
            <AppIcon name="trash" size={12} />
            <span>សម្អាត</span>
          </button>
        )}
      </div>

      {/* Quick Touch Range Controls (Mobile & Touch Copy/Paste Mode) */}
      {(isCompactViewport || touchSelectMode || tapExtendPending) && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.35rem',
            overflowX: 'auto',
            paddingTop: '0.15rem',
            borderTop: '1px solid rgba(148, 163, 184, 0.18)',
            WebkitOverflowScrolling: 'touch',
          }}
        >
          <button
            type="button"
            onClick={onToggleTouchSelectMode}
            style={{
              minHeight: '32px',
              padding: '0.22rem 0.62rem',
              borderRadius: '8px',
              border: touchSelectMode ? '1px solid #818cf8' : '1px solid #475569',
              background: touchSelectMode ? '#4f46e5' : '#1e293b',
              color: '#ffffff',
              fontSize: '0.73rem',
              fontWeight: 700,
              cursor: 'pointer',
              whiteSpace: 'nowrap',
              flexShrink: 0,
            }}
          >
            {touchSelectMode ? '✓ របៀបជ្រើស Touch' : 'បើករបៀបជ្រើស Touch'}
          </button>

          {hasSelection && (
            <>
              <button
                type="button"
                onClick={onToggleTapExtend}
                style={{
                  minHeight: '32px',
                  padding: '0.22rem 0.62rem',
                  borderRadius: '8px',
                  border: tapExtendPending ? '1px solid #38bdf8' : '1px solid #475569',
                  background: tapExtendPending ? '#0284c7' : '#1e293b',
                  color: '#f8fafc',
                  fontSize: '0.73rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                  flexShrink: 0,
                }}
              >
                {tapExtendPending ? '✓ ចុចប្រអប់ទី ២...' : 'ពង្រីកដល់...'}
              </button>

              <button
                type="button"
                onClick={onSelectDown}
                style={{
                  minHeight: '32px',
                  padding: '0.22rem 0.58rem',
                  borderRadius: '8px',
                  border: '1px solid #475569',
                  background: '#1e293b',
                  color: '#e2e8f0',
                  fontSize: '0.73rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                  flexShrink: 0,
                }}
              >
                ↓ ចុះក្រោម
              </button>

              <button
                type="button"
                onClick={onSelectFullColumn}
                style={{
                  minHeight: '32px',
                  padding: '0.22rem 0.58rem',
                  borderRadius: '8px',
                  border: '1px solid #475569',
                  background: '#1e293b',
                  color: '#e2e8f0',
                  fontSize: '0.73rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                  flexShrink: 0,
                }}
              >
                ↕ ទាំងជួរឈរ
              </button>

              <button
                type="button"
                onClick={onSelectFullRow}
                style={{
                  minHeight: '32px',
                  padding: '0.22rem 0.58rem',
                  borderRadius: '8px',
                  border: '1px solid #475569',
                  background: '#1e293b',
                  color: '#e2e8f0',
                  fontSize: '0.73rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                  flexShrink: 0,
                }}
              >
                ↔ ទាំងជួរដេក
              </button>
            </>
          )}
        </div>
      )}

      {/* Fallback Quick Paste Drawer (for non-HTTPS HTTP LAN / mobile clipboard restrictions) */}
      {showQuickPasteBox && (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '0.4rem',
            padding: '0.55rem',
            borderRadius: '10px',
            background: '#1e293b',
            border: '1px solid #475569',
          }}
        >
          <div style={{ fontSize: '0.74rem', color: '#cbd5e1', fontWeight: 600 }}>
            ចុចឱ្យជាប់ក្នុងប្រអប់ខាងក្រោម រួចចុច Paste (គាំទ្រ Excel / Sheets / Telegram / លេខខ្មែរ)៖
          </div>
          <textarea
            autoFocus
            rows={2}
            value={manualPasteText}
            onChange={(e) => setManualPasteText(e.target.value)}
            onPaste={(e) => {
              const clip = e.clipboardData?.getData('text/plain') || '';
              if (clip.trim()) {
                e.preventDefault();
                setShowQuickPasteBox(false);
                setManualPasteText('');
                onPasteExternalText(clip);
              }
            }}
            placeholder="Paste ពិន្ទុនៅទីនេះ..."
            style={{
              width: '100%',
              borderRadius: '8px',
              border: '1px solid #64748b',
              background: '#0f172a',
              color: '#f8fafc',
              padding: '0.45rem 0.6rem',
              fontSize: '16px',
              resize: 'vertical',
              outline: 'none',
            }}
          />
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.4rem' }}>
            <button
              type="button"
              onClick={() => {
                setShowQuickPasteBox(false);
                setManualPasteText('');
              }}
              style={{
                padding: '0.32rem 0.7rem',
                borderRadius: '8px',
                border: '1px solid #475569',
                background: 'transparent',
                color: '#cbd5e1',
                fontSize: '0.76rem',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              បោះបង់
            </button>
            <button
              type="button"
              onClick={handleSubmitManualPaste}
              disabled={!manualPasteText.trim()}
              style={{
                padding: '0.32rem 0.85rem',
                borderRadius: '8px',
                border: 'none',
                background: manualPasteText.trim() ? '#10b981' : '#334155',
                color: '#ffffff',
                fontSize: '0.76rem',
                fontWeight: 700,
                cursor: manualPasteText.trim() ? 'pointer' : 'not-allowed',
              }}
            >
              បិទភ្ជាប់ឥឡូវនេះ
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

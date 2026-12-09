"use client";

import React from 'react';
import {
  MailMergeLayoutConfig,
  MailMergeTextBox,
  resolveMailMergeTemplate,
} from '@/utils/mailMergeTextBoxes';

export interface MailMergeTextBoxLayerProps {
  layout: MailMergeLayoutConfig;
  mergeContext: Record<string, string>;
  cardWidthMm: number;
  cardHeightMm: number;
  previewScale?: number;
  selectedBoxId?: string | null;
  onSelectBox?: (boxId: string) => void;
  onUpdateBox?: (boxId: string, patch: Partial<MailMergeTextBox>) => void;
}

export default function MailMergeTextBoxLayer({
  layout,
  mergeContext,
  cardWidthMm,
  cardHeightMm,
  previewScale = 1,
  selectedBoxId,
  onSelectBox,
  onUpdateBox,
}: MailMergeTextBoxLayerProps) {
  if (!layout?.enabled) return null;

  const snap = (v: number) => Math.round(v * 2) / 2;

  const startDragMove = (e: React.PointerEvent, box: MailMergeTextBox) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();
    e.stopPropagation();
    onSelectBox?.(box.id);
    if (!onUpdateBox) return;

    const pxPerMm = (96 / 25.4) * Math.max(0.25, previewScale || 1);
    const startClientX = e.clientX;
    const startClientY = e.clientY;
    const startX = box.xMm;
    const startY = box.yMm;

    document.body.style.cursor = 'grabbing';
    const onMove = (ev: PointerEvent) => {
      const dxMm = (ev.clientX - startClientX) / pxPerMm;
      const dyMm = (ev.clientY - startClientY) / pxPerMm;
      const nextX = Math.max(-5, Math.min(cardWidthMm - 10, snap(startX + dxMm)));
      const nextY = Math.max(-5, Math.min(cardHeightMm - 6, snap(startY + dyMm)));
      onUpdateBox(box.id, { xMm: nextX, yMm: nextY });
    };
    const onUp = () => {
      document.body.style.cursor = '';
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      window.removeEventListener('blur', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    window.addEventListener('blur', onUp);
  };

  const startDragResizeWidth = (e: React.PointerEvent, box: MailMergeTextBox) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();
    e.stopPropagation();
    onSelectBox?.(box.id);
    if (!onUpdateBox) return;

    const pxPerMm = (96 / 25.4) * Math.max(0.25, previewScale || 1);
    const startClientX = e.clientX;
    const startW = box.widthMm;

    document.body.style.cursor = 'ew-resize';
    const onMove = (ev: PointerEvent) => {
      const dxMm = (ev.clientX - startClientX) / pxPerMm;
      const nextW = Math.max(14, Math.min(cardWidthMm, snap(startW + dxMm)));
      onUpdateBox(box.id, { widthMm: nextW });
    };
    const onUp = () => {
      document.body.style.cursor = '';
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      window.removeEventListener('blur', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    window.addEventListener('blur', onUp);
  };

  return (
    <div
      className="mail-merge-textbox-layer"
      style={{
        position: 'absolute',
        inset: 0,
        pointerEvents: 'none',
        zIndex: 18,
      }}
    >
      {layout.boxes
        .filter((b) => b.visible !== false)
        .map((box, idx) => {
          const isSelected = selectedBoxId === box.id;
          const resolvedText = resolveMailMergeTemplate(box.template, mergeContext);
          const hasBorder =
            box.borderStyle && box.borderStyle !== 'none' && (box.borderWidthPt || 0) > 0;

          return (
            <div
              key={box.id}
              data-print-movable="true"
              data-mail-merge-box-id={box.id}
              data-notice-var-font="true"
              data-print-no-scale="true"
              data-print-preserve-weight="true"
              data-print-preserve-color="true"
              onPointerDown={(e) => startDragMove(e, box)}
              title={`${box.label} — ចុចដើម្បីជ្រើស ឬអូសដើម្បីប្តូរទីតាំង`}
              style={{
                position: 'absolute',
                left: `${box.xMm}mm`,
                top: `${box.yMm}mm`,
                width: `${box.widthMm}mm`,
                zIndex: isSelected ? 40 : (box.zIndex ?? 20) + idx,
                pointerEvents: 'auto',
                cursor: onUpdateBox ? 'grab' : 'pointer',
                boxSizing: 'border-box',
                fontFamily: box.fontFamily || "'Kantumruy Pro', sans-serif",
                fontSize: `${box.fontSizePt}pt`,
                fontWeight: Number(box.fontWeight || 600),
                fontStyle: box.fontStyle || 'normal',
                textDecoration: box.textDecoration || 'none',
                color: box.color || '#0f172a',
                textAlign: box.textAlign || 'left',
                lineHeight: box.lineHeight || 1.4,
                letterSpacing: box.letterSpacingPx ? `${box.letterSpacingPx}px` : 'normal',
                wordSpacing: box.wordSpacingPx ? `${box.wordSpacingPx}px` : 'normal',
                backgroundColor: box.backgroundColor || 'transparent',
                border: hasBorder
                  ? `${box.borderWidthPt}pt ${box.borderStyle} ${box.borderColor || '#94a3b8'}`
                  : 'none',
                borderRadius: box.borderRadiusPx ? `${box.borderRadiusPx}px` : undefined,
                padding: box.paddingMm ? `${box.paddingMm}mm` : '0.4mm 0.8mm',
                whiteSpace: 'pre-wrap',
                wordBreak: 'break-word',
                userSelect: 'none',
              }}
            >
              {/* Screen-only selection dashed box & label pill (invisible on print/PDF) */}
              <div
                className="no-print"
                style={{
                  position: 'absolute',
                  inset: '-1.5px',
                  border: isSelected
                    ? '1.5px solid #2563eb'
                    : '1px dashed rgba(37, 99, 235, 0.38)',
                  borderRadius: '4px',
                  background: isSelected ? 'rgba(59, 130, 246, 0.06)' : 'transparent',
                  pointerEvents: 'none',
                }}
              />
              {isSelected && (
                <div
                  className="no-print"
                  style={{
                    position: 'absolute',
                    top: '-15px',
                    left: 0,
                    padding: '1px 5px',
                    borderRadius: '4px',
                    background: '#2563eb',
                    color: '#ffffff',
                    fontSize: '8.5px',
                    fontWeight: 700,
                    lineHeight: 1.3,
                    whiteSpace: 'nowrap',
                    pointerEvents: 'none',
                    fontFamily: "'Kantumruy Pro', sans-serif",
                  }}
                >
                  ✥ {box.label}
                </div>
              )}

              {/* Actual resolved Mail-Merge text */}
              <div style={{ position: 'relative', zIndex: 1 }}>
                {resolvedText || (
                  <span className="no-print" style={{ opacity: 0.4, fontSize: '7.5pt' }}>
                    ({box.label} - ទទេ)
                  </span>
                )}
              </div>

              {/* Right-edge width resize handle (screen only) */}
              {isSelected && onUpdateBox && (
                <div
                  className="no-print"
                  onPointerDown={(e) => startDragResizeWidth(e, box)}
                  title="អូសដើម្បីបង្កើន ឬបន្ថយទទឹង Text Box"
                  style={{
                    position: 'absolute',
                    top: '50%',
                    right: '-5px',
                    transform: 'translateY(-50%)',
                    width: '8px',
                    height: '18px',
                    borderRadius: '4px',
                    background: '#2563eb',
                    border: '1.5px solid #ffffff',
                    boxShadow: '0 1px 4px rgba(0,0,0,0.35)',
                    cursor: 'ew-resize',
                    zIndex: 45,
                  }}
                />
              )}
            </div>
          );
        })}
    </div>
  );
}

"use client";

import React from 'react';
import {
  LessonPrintPage,
  PrintFloatingElement,
  getPageDimensions,
  hexToRgba,
  sanitizePrintDocHtml,
} from './printDocTypes';

/**
 * Shared typography, table, column, callout, and image CSS used identically inside
 * both the Google Docs-like Print Editor and the A4 Tiling Print/Export Modal.
 */
export const PRINT_DOC_CONTENT_CSS = `
.bsis-print-doc-sheet {
  box-sizing: border-box;
  -webkit-print-color-adjust: exact !important;
  print-color-adjust: exact !important;
  color-adjust: exact !important;
}
.bsis-print-doc-sheet *,
.bsis-print-doc-sheet *::before,
.bsis-print-doc-sheet *::after {
  box-sizing: border-box;
}
.bsis-print-doc-sheet h1,
.bsis-print-doc-sheet h2,
.bsis-print-doc-sheet h3,
.bsis-print-doc-sheet h4,
.bsis-print-doc-sheet h5,
.bsis-print-doc-sheet h6,
.bsis-print-doc-sheet p,
.bsis-print-doc-sheet span,
.bsis-print-doc-sheet div,
.bsis-print-doc-sheet li,
.bsis-print-doc-sheet td,
.bsis-print-doc-sheet th,
.bsis-print-doc-sheet blockquote {
  font-family: inherit;
}
.bsis-print-doc-content {
  outline: none;
  word-wrap: break-word;
  overflow-wrap: break-word;
  -webkit-user-select: text;
  user-select: text;
  -webkit-touch-callout: default;
}
.bsis-print-doc-content p {
  margin: 0 0 0.45em 0;
}
.bsis-print-doc-content p:last-child {
  margin-bottom: 0;
}
.bsis-print-doc-content h1 {
  font-size: 1.9em;
  font-weight: 800;
  margin: 0 0 0.45em 0;
  line-height: 1.3;
}
.bsis-print-doc-content h2 {
  font-size: 1.45em;
  font-weight: 700;
  margin: 0 0 0.4em 0;
  line-height: 1.35;
}
.bsis-print-doc-content h3 {
  font-size: 1.2em;
  font-weight: 700;
  margin: 0 0 0.35em 0;
  line-height: 1.35;
}
.bsis-print-doc-content h4 {
  font-size: 1.05em;
  font-weight: 700;
  margin: 0 0 0.3em 0;
  line-height: 1.35;
}
.bsis-print-doc-content blockquote {
  margin: 0.5em 0;
  padding: 0.45em 0.85em;
  border-left: 3pt solid #3b82f6;
  background: rgba(59, 130, 246, 0.06);
  color: inherit;
}
.bsis-print-doc-content ul,
.bsis-print-doc-content ol {
  margin: 0 0 0.5em 0;
  padding-left: 1.6em;
}
.bsis-print-doc-content li {
  margin-bottom: 0.2em;
}
.bsis-print-doc-content hr {
  border: none;
  border-top: 1px solid #94a3b8;
  margin: 0.65em 0;
}
.bsis-print-doc-content table {
  border-collapse: collapse;
  max-width: 100%;
  width: 100%;
  table-layout: auto;
  margin: 0.4em 0 0.6em 0;
}
.bsis-print-doc-content th,
.bsis-print-doc-content td {
  vertical-align: top;
  word-break: break-word;
  min-width: 24px;
}
.bsis-print-doc-content table:not([data-table-style="borderless"]) th,
.bsis-print-doc-content table:not([data-table-style="borderless"]) td {
  border: 1px solid #475569;
  padding: 4px 7px;
}
.bsis-print-doc-content table[data-table-style="borderless"] th,
.bsis-print-doc-content table[data-table-style="borderless"] td {
  border: none;
  padding: 3px 6px;
}
.bsis-print-doc-editor .bsis-print-doc-content table[data-table-style="borderless"] th,
.bsis-print-doc-editor .bsis-print-doc-content table[data-table-style="borderless"] td {
  outline: 1px dashed rgba(148, 163, 184, 0.45);
}
.bsis-print-doc-content img {
  max-width: 100%;
  height: auto;
}
.bsis-print-doc-content [data-columns] {
  width: 100%;
  margin: 0.45em 0;
}
.bsis-print-doc-content [data-columns] > div {
  min-width: 0;
}
.bsis-print-doc-editor .bsis-print-doc-content [data-columns] > div {
  min-height: 28px;
}
.bsis-print-doc-editor .bsis-print-doc-content img[data-selected-img="true"] {
  outline: 2.5px solid #4f46e5 !important;
  outline-offset: 2px;
}
.bsis-print-doc-editor .bsis-print-doc-content td[data-active-cell="true"],
.bsis-print-doc-editor .bsis-print-doc-content th[data-active-cell="true"] {
  box-shadow: inset 0 0 0 2px rgba(79, 70, 229, 0.65);
}
.bsis-print-doc-content[data-page-columns="1"]::after,
.bsis-print-doc-content:not([data-page-columns])::after {
  content: "";
  display: table;
  clear: both;
}
.bsis-print-doc-content[data-page-columns="2"],
.bsis-print-doc-content[data-page-columns="3"] {
  column-fill: auto !important;
  -webkit-column-fill: auto !important;
  orphans: 1;
  widows: 1;
}
.bsis-print-doc-content[data-page-columns="2"] p,
.bsis-print-doc-content[data-page-columns="2"] div:not([data-columns]),
.bsis-print-doc-content[data-page-columns="2"] li,
.bsis-print-doc-content[data-page-columns="3"] p,
.bsis-print-doc-content[data-page-columns="3"] div:not([data-columns]),
.bsis-print-doc-content[data-page-columns="3"] li {
  break-inside: auto;
  orphans: 1;
  widows: 1;
}
.bsis-print-doc-content[data-page-columns="2"] > :first-child,
.bsis-print-doc-content[data-page-columns="3"] > :first-child {
  margin-top: 0;
}
`;

export function getPageInnerBorderProps(page: LessonPrintPage): {
  outerFrameStyle: React.CSSProperties;
  hasDoubleInner: boolean;
  innerBorderStyle: React.CSSProperties;
} {
  const bw = Math.max(0.5, Math.min(6, page.borderWidthPt || 1));
  const color = page.borderColor || '#1e3a8a';

  if (page.borderStyle === 'none') {
    return {
      outerFrameStyle: {},
      hasDoubleInner: false,
      innerBorderStyle: {},
    };
  }

  if (page.borderStyle === 'solid') {
    return {
      outerFrameStyle: {
        border: `${bw}pt solid ${color}`,
      },
      hasDoubleInner: false,
      innerBorderStyle: {},
    };
  }

  if (page.borderStyle === 'dashed') {
    return {
      outerFrameStyle: {
        border: `${bw}pt dashed ${color}`,
      },
      hasDoubleInner: false,
      innerBorderStyle: {},
    };
  }

  if (page.borderStyle === 'rounded') {
    return {
      outerFrameStyle: {
        border: `${bw}pt solid ${color}`,
        borderRadius: '4mm',
      },
      hasDoubleInner: false,
      innerBorderStyle: {},
    };
  }

  // 'double' frame: crisp outer + thin inner line closely spaced
  return {
    outerFrameStyle: {
      border: `${Math.max(1.4, bw * 1.4)}pt solid ${color}`,
      borderRadius: '2.5mm',
      padding: '0.6mm',
    },
    hasDoubleInner: true,
    innerBorderStyle: {
      border: `${Math.max(0.6, bw * 0.65)}pt solid ${color}`,
      borderRadius: '1.8mm',
      width: '100%',
      height: '100%',
      display: 'flex',
      flexDirection: 'column',
    },
  };
}

export function getPageContentColumnsStyle(page: LessonPrintPage): React.CSSProperties {
  if (page.pageColumns <= 1) return {};
  return {
    columnCount: page.pageColumns,
    columnGap: `${page.pageColumnGapMm || 8}mm`,
    columnRule: page.pageColumnRule ? '0.75pt solid #cbd5e1' : 'none',
    columnFill: 'auto',
  };
}

export function getFloatingElementBoxStyle(el: PrintFloatingElement): React.CSSProperties {
  const hasStroke = el.strokeStyle !== 'none' && (el.strokeWidthPt || 0) > 0;
  const strokeCss = hasStroke
    ? `${el.strokeWidthPt}pt ${el.strokeStyle} ${el.strokeColor || '#334155'}`
    : 'none';
  const calloutAccent = el.calloutAccent || el.strokeColor || '#2563eb';
  const leftBorderCss =
    el.kind === 'callout'
      ? `${Math.max(3, (el.strokeWidthPt || 1) * 2.5)}pt solid ${calloutAccent}`
      : strokeCss;

  const base: React.CSSProperties = {
    position: 'absolute',
    left: `${el.xMm}mm`,
    top: `${el.yMm}mm`,
    width: `${el.widthMm}mm`,
    height: el.heightMm ? `${el.heightMm}mm` : 'auto',
    zIndex: el.zIndex || 2,
    backgroundColor: hexToRgba(el.fillColor, el.fillOpacity),
    borderTop: strokeCss,
    borderRight: strokeCss,
    borderBottom: strokeCss,
    borderLeft: leftBorderCss,
    borderRadius: `${el.borderRadiusMm || 0}mm`,
    padding: `${el.paddingMm || 0}mm`,
    boxShadow: el.shadow ? '0 3px 10px rgba(15, 23, 42, 0.16)' : 'none',
    boxSizing: 'border-box',
    overflow: 'hidden',
  };

  if (el.kind !== 'image') {
    if (el.fontFamily) base.fontFamily = el.fontFamily;
    if (el.fontSizePt) base.fontSize = `${el.fontSizePt}pt`;
    if (el.textColor) base.color = el.textColor;
    if (el.textAlign) base.textAlign = el.textAlign;
    if (el.fontWeight) base.fontWeight = el.fontWeight;
    if (el.lineHeight) base.lineHeight = el.lineHeight;
    if (el.letterSpacingPx) base.letterSpacing = `${el.letterSpacingPx}px`;
  }

  return base;
}

export interface PrintDocPageRendererProps {
  page: LessonPrintPage;
  /** Optional dashed cut line around the outer edge of this card (used in A4 tiling) */
  cutLineMode?: 'none' | 'right' | 'bottom' | 'both' | 'all';
  className?: string;
  style?: React.CSSProperties;
}

export default function PrintDocPageRenderer({
  page,
  cutLineMode = 'none',
  className,
  style,
}: PrintDocPageRendererProps) {
  const dims = getPageDimensions(page.template, page.orientation);
  const { outerFrameStyle, hasDoubleInner, innerBorderStyle } = getPageInnerBorderProps(page);
  const safeHtml = sanitizePrintDocHtml(page.html);
  const columnsStyle = getPageContentColumnsStyle(page);

  const cutBorderStyle: React.CSSProperties = {};
  const cutRule = '0.5pt dashed #94a3b8';
  if (cutLineMode === 'right' || cutLineMode === 'both') cutBorderStyle.borderRight = cutRule;
  if (cutLineMode === 'bottom' || cutLineMode === 'both') cutBorderStyle.borderBottom = cutRule;
  if (cutLineMode === 'all') cutBorderStyle.border = cutRule;

  const hasFrame = page.borderStyle !== 'none';
  // When a page border frame is enabled, reserve a crisp outer margin (3mm for small cards, 5mm for A4/A5)
  const frameOuterGapMm = hasFrame
    ? page.template === 'a4'
      ? 6
      : page.template === 'a5'
      ? 4.5
      : 3
    : 0;

  const innerPadTop = Math.max(2, page.marginTopMm - frameOuterGapMm);
  const innerPadRight = Math.max(2, page.marginRightMm - frameOuterGapMm);
  const innerPadBottom = Math.max(2, page.marginBottomMm - frameOuterGapMm);
  const innerPadLeft = Math.max(2, page.marginLeftMm - frameOuterGapMm);

  const bodyArea = (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        flex: 1,
        minHeight: 0,
        width: '100%',
        height: '100%',
        paddingTop: `${innerPadTop}mm`,
        paddingRight: `${innerPadRight}mm`,
        paddingBottom: `${innerPadBottom}mm`,
        paddingLeft: `${innerPadLeft}mm`,
        overflow: 'hidden',
      }}
    >
      {page.showHeader && page.headerText ? (
        <div
          style={{
            fontSize: '0.78em',
            color: '#64748b',
            borderBottom: '0.5pt solid #cbd5e1',
            paddingBottom: '1.5mm',
            marginBottom: '2.5mm',
            flexShrink: 0,
          }}
        >
          {page.headerText}
        </div>
      ) : null}

      <div
        style={{
          flex: 1,
          minHeight: 0,
          width: '100%',
          position: 'relative',
          overflow: 'hidden',
        }}
      >
        <div
          className="bsis-print-doc-content"
          data-page-columns={page.pageColumns || 1}
          style={{
            position: 'absolute',
            top: 0,
            right: 0,
            bottom: 0,
            left: 0,
            width: '100%',
            height: '100%',
            overflow: 'hidden',
            ...columnsStyle,
          }}
          dangerouslySetInnerHTML={{ __html: safeHtml }}
        />
      </div>

      {page.showFooter && page.footerText ? (
        <div
          style={{
            fontSize: '0.76em',
            color: '#64748b',
            borderTop: '0.5pt solid #cbd5e1',
            paddingTop: '1.5mm',
            marginTop: '2.5mm',
            flexShrink: 0,
            textAlign: 'center',
          }}
        >
          {page.footerText}
        </div>
      ) : null}
    </div>
  );

  return (
    <div
      className={`bsis-print-doc-sheet ${className || ''}`.trim()}
      style={{
        width: `${dims.widthCm}cm`,
        height: `${dims.heightCm}cm`,
        backgroundColor: page.backgroundColor || '#ffffff',
        color: page.textColor || '#0f172a',
        fontFamily: page.fontFamily || "'Kantumruy Pro', 'Battambang', 'Inter', sans-serif",
        fontSize: `${page.fontSizePt || 11}pt`,
        lineHeight: page.lineHeight || 1.5,
        letterSpacing: page.letterSpacingPx ? `${page.letterSpacingPx}px` : 'normal',
        position: 'relative',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        padding: hasFrame ? `${frameOuterGapMm}mm` : 0,
        ...cutBorderStyle,
        ...style,
      }}
    >
      {hasFrame ? (
        <div
          style={{
            flex: 1,
            minHeight: 0,
            display: 'flex',
            flexDirection: 'column',
            width: '100%',
            height: '100%',
            ...outerFrameStyle,
          }}
        >
          {hasDoubleInner ? (
            <div style={innerBorderStyle}>{bodyArea}</div>
          ) : (
            bodyArea
          )}
        </div>
      ) : (
        bodyArea
      )}

      {/* Draggable Floating Layer (Textboxes, Callout Notes, Images) */}
      {(page.floatingItems || []).map((el) => {
        const boxStyle = getFloatingElementBoxStyle(el);
        return (
          <div key={el.id} style={boxStyle}>
            {el.kind === 'image' ? (
              el.imageUrl ? (
                <img
                  src={el.imageUrl}
                  alt="Floating visual"
                  style={{
                    width: '100%',
                    height: el.heightMm ? '100%' : 'auto',
                    objectFit: el.objectFit || 'contain',
                    display: 'block',
                  }}
                />
              ) : null
            ) : (
              <>
                {el.kind === 'callout' && el.calloutTitle ? (
                  <div
                    style={{
                      fontWeight: 700,
                      color: el.calloutAccent || el.strokeColor || '#1d4ed8',
                      marginBottom: '1.5mm',
                    }}
                  >
                    {el.calloutTitle}
                  </div>
                ) : null}
                <div
                  className="bsis-print-doc-content"
                  dangerouslySetInnerHTML={{ __html: sanitizePrintDocHtml(el.html || '') }}
                />
              </>
            )}
          </div>
        );
      })}
    </div>
  );
}

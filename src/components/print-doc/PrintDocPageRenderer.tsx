"use client";

import React from 'react';
import {
  HeaderFooterDividerStyle,
  HeaderFooterTokenContext,
  LessonPrintPage,
  PrintFloatingElement,
  formatPrintPageNumber,
  getPageDimensions,
  hexToRgba,
  resolveHeaderFooterTokens,
  sanitizePrintDocHtml,
} from './printDocTypes';
import {
  LANG_TYPOGRAPHY_CSS_RULES,
  applyLangSpansToHtml,
  buildLangTypographyCssVars,
  hasActiveLangTypography,
} from '@/utils/langTypography';

/**
 * Shared typography, table, column, callout, and image CSS used identically inside
 * both the Google Docs-like Print Editor and the A4 Tiling Print/Export Modal.
 */
export const PRINT_DOC_CONTENT_CSS = `
.bsis-print-doc-sheet {
  box-sizing: border-box;
  -webkit-text-size-adjust: none;
  text-size-adjust: none;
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
${LANG_TYPOGRAPHY_CSS_RULES}
.bsis-print-doc-content {
  outline: none;
  word-wrap: break-word;
  overflow-wrap: break-word;
  -webkit-text-size-adjust: none;
  text-size-adjust: none;
  -webkit-user-select: text;
  user-select: text;
  -webkit-touch-callout: default;
}
::highlight(bsis-cross-sel) {
  background-color: rgba(59, 130, 246, 0.28);
  color: inherit;
}
.bsis-print-doc-content p {
  margin: 0 0 var(--bsis-para-gap, 0.45em) 0;
}
.bsis-print-doc-content p:last-child {
  margin-bottom: 0;
}
.bsis-print-doc-content h1 {
  font-size: 1.9em;
  font-weight: 800;
  margin: 0 0 0.45em 0;
  line-height: inherit;
}
.bsis-print-doc-content h2 {
  font-size: 1.45em;
  font-weight: 700;
  margin: 0 0 0.4em 0;
  line-height: inherit;
}
.bsis-print-doc-content h3 {
  font-size: 1.2em;
  font-weight: 700;
  margin: 0 0 0.35em 0;
  line-height: inherit;
}
.bsis-print-doc-content h4 {
  font-size: 1.05em;
  font-weight: 700;
  margin: 0 0 0.3em 0;
  line-height: inherit;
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
.bsis-print-doc-editor .bsis-touch-ribbon::-webkit-scrollbar {
  display: none;
}
.bsis-print-doc-editor.bsis-compact-ui .bsis-touch-ribbon > * {
  flex-shrink: 0;
}
.bsis-print-doc-editor.bsis-compact-ui button,
.bsis-print-doc-editor.bsis-compact-ui select {
  min-height: 34px;
  touch-action: manipulation;
}
.bsis-print-doc-editor.bsis-compact-ui select {
  font-size: 15px !important;
}
.bsis-mobile-popover-sheet button {
  min-height: 36px;
  touch-action: manipulation;
}
.bsis-mobile-popover-sheet input[type="text"],
.bsis-mobile-popover-sheet input[type="number"],
.bsis-mobile-popover-sheet input[type="url"],
.bsis-mobile-popover-sheet select {
  font-size: 16px !important;
  min-height: 36px;
}
.bsis-mobile-popover-sheet input[type="checkbox"] {
  width: 18px;
  height: 18px;
}
.bsis-mobile-popover-sheet input[type="range"] {
  height: 28px;
  accent-color: #4f46e5;
}
.bsis-print-doc-editor .bsis-touch-selecting,
.bsis-print-doc-editor .bsis-touch-selecting * {
  -webkit-user-select: none !important;
  user-select: none !important;
  -webkit-touch-callout: none !important;
}
@media (pointer: coarse), (max-width: 860px) {
  .bsis-print-doc-editor .bsis-print-doc-content {
    -webkit-touch-callout: none !important;
  }
  .bsis-print-doc-editor .bsis-print-doc-content:not([contenteditable="true"]) {
    -webkit-user-select: none !important;
    user-select: none !important;
  }
  .bsis-floating-drag-pill {
    top: -26px !important;
    height: 26px !important;
    padding: 0 10px !important;
    font-size: 11px !important;
    border-radius: 7px 7px 0 0 !important;
  }
  .bsis-floating-resize-handle {
    right: -12px !important;
    bottom: -12px !important;
    width: 24px !important;
    height: 24px !important;
    border-radius: 6px !important;
  }
  .bsis-floating-inspector-bar button,
  .bsis-floating-inspector-bar select {
    min-height: 32px !important;
    font-size: 0.78rem !important;
  }
  .bsis-floating-inspector-bar input[type="number"],
  .bsis-floating-inspector-bar input[type="text"] {
    min-height: 32px !important;
    font-size: 15px !important;
  }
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
    if (el.wordSpacingPx) base.wordSpacing = `${el.wordSpacingPx}px`;
    if (el.paragraphSpacingPt !== undefined) {
      (base as Record<string, unknown>)['--bsis-para-gap'] = `${el.paragraphSpacingPt}pt`;
    }
  }

  return base;
}

export function shouldShowHeaderBand(page: LessonPrintPage): boolean {
  const hasHeaderContent =
    Boolean(page.showHeader) &&
    (Boolean(page.headerText && page.headerText.trim()) ||
      Boolean(page.headerImageUrl && page.headerImageUrl.trim()) ||
      (page.headerDividerStyle && page.headerDividerStyle !== 'none'));
  const hasHeaderPageNum =
    Boolean(page.showPageNumber) &&
    Boolean(page.pageNumberPosition?.startsWith('header-'));
  return hasHeaderContent || hasHeaderPageNum;
}

export function shouldShowFooterBand(page: LessonPrintPage): boolean {
  const hasFooterContent =
    Boolean(page.showFooter) &&
    (Boolean(page.footerText && page.footerText.trim()) ||
      Boolean(page.footerImageUrl && page.footerImageUrl.trim()) ||
      (page.footerDividerStyle && page.footerDividerStyle !== 'none'));
  const hasFooterPageNum =
    Boolean(page.showPageNumber) &&
    (!page.pageNumberPosition || page.pageNumberPosition.startsWith('footer-'));
  return hasFooterContent || hasFooterPageNum;
}

function buildDividerBarElement(
  dividerStyle: HeaderFooterDividerStyle | undefined,
  color: string | undefined,
  widthPt: number | undefined,
  placement: 'header' | 'footer'
) {
  const st = dividerStyle || 'solid';
  if (st === 'none') return null;
  const col = color || '#cbd5e1';
  const w = Math.max(0.5, Math.min(6, Number(widthPt) || 0.75));
  const marginStyle: React.CSSProperties =
    placement === 'header'
      ? { marginTop: '1.3mm' }
      : { marginBottom: '1.3mm' };

  if (st === 'gradient') {
    return (
      <div
        style={{
          width: '100%',
          height: `${Math.max(1, w)}pt`,
          background: `linear-gradient(90deg, transparent 0%, ${col} 18%, ${col} 82%, transparent 100%)`,
          borderRadius: '999px',
          ...marginStyle,
        }}
      />
    );
  }

  if (st === 'double') {
    return (
      <div
        style={{
          width: '100%',
          borderTop: `${Math.max(1.8, w * 2.2)}pt double ${col}`,
          height: 0,
          ...marginStyle,
        }}
      />
    );
  }

  return (
    <div
      style={{
        width: '100%',
        borderTop: `${w}pt ${st} ${col}`,
        height: 0,
        ...marginStyle,
      }}
    />
  );
}

export function PrintPageHeaderBand({
  page,
  pageNumber = 1,
  totalPages = 1,
  tokenContext,
}: {
  page: LessonPrintPage;
  pageNumber?: number;
  totalPages?: number;
  tokenContext?: HeaderFooterTokenContext;
}) {
  if (!shouldShowHeaderBand(page)) return null;

  const startNum = page.pageNumberStart ?? 1;
  const displayPageNum = startNum + (Math.max(1, pageNumber) - 1);
  const displayTotal = startNum + (Math.max(1, totalPages) - 1);
  const mergedCtx: HeaderFooterTokenContext = {
    ...tokenContext,
    printPageName: tokenContext?.printPageName || page.title,
    docName: tokenContext?.docName || page.title,
  };
  const showPgNumHere =
    Boolean(page.showPageNumber) &&
    Boolean(page.pageNumberPosition?.startsWith('header-')) &&
    !(page.hidePageNumberOnFirst && pageNumber <= 1);
  const pgSlot =
    page.pageNumberPosition === 'header-left'
      ? 'left'
      : page.pageNumberPosition === 'header-center'
      ? 'center'
      : 'right';

  const resolvedText =
    page.showHeader && page.headerText
      ? resolveHeaderFooterTokens(page.headerText, displayPageNum, displayTotal, mergedCtx)
      : '';
  const textSlot = page.headerAlign || 'left';
  const imgUrl = page.showHeader && page.headerImageUrl ? page.headerImageUrl.trim() : '';
  const imgSlot = page.headerImagePosition || 'left';
  const imgH = page.headerImageHeightMm || 8;

  const pgNumNode = showPgNumHere ? (
    <span
      style={{
        color: page.pageNumberColor || '#475569',
        fontSize: page.pageNumberFontSizePt ? `${page.pageNumberFontSizePt}pt` : '0.82em',
        fontWeight: 700,
        whiteSpace: 'nowrap',
      }}
    >
      {formatPrintPageNumber(displayPageNum, displayTotal, page.pageNumberFormat || 'kh_page_total')}
    </span>
  ) : null;

  const imgNode = imgUrl ? (
    <img
      src={imgUrl}
      alt="Header"
      style={{
        height: `${imgH}mm`,
        width: 'auto',
        maxWidth: '100%',
        objectFit: 'contain',
        display: 'block',
      }}
    />
  ) : null;

  const textNode = resolvedText ? (
    <span
      style={{
        color: page.headerTextColor || '#64748b',
        fontSize: page.headerFontSizePt ? `${page.headerFontSizePt}pt` : '0.78em',
        lineHeight: 1.35,
      }}
    >
      {resolvedText}
    </span>
  ) : null;

  const renderSlot = (slot: 'left' | 'center' | 'right') => {
    const items: React.ReactNode[] = [];
    if (imgNode && imgSlot === slot) items.push(<React.Fragment key="img">{imgNode}</React.Fragment>);
    if (textNode && textSlot === slot) items.push(<React.Fragment key="txt">{textNode}</React.Fragment>);
    if (pgNumNode && pgSlot === slot) items.push(<React.Fragment key="pg">{pgNumNode}</React.Fragment>);
    if (items.length === 0) return null;
    return (
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '2mm',
          justifyContent:
            slot === 'center' ? 'center' : slot === 'right' ? 'flex-end' : 'flex-start',
          textAlign: slot,
          minWidth: 0,
        }}
      >
        {items}
      </div>
    );
  };

  const hasAnySlotContent = Boolean(imgNode || textNode || pgNumNode);
  const dividerEl = page.showHeader
    ? buildDividerBarElement(
        page.headerDividerStyle,
        page.headerDividerColor,
        page.headerDividerWidthPt,
        'header'
      )
    : showPgNumHere
    ? buildDividerBarElement('solid', '#cbd5e1', 0.5, 'header')
    : null;

  return (
    <div style={{ flexShrink: 0, marginBottom: '2.4mm', width: '100%' }}>
      {hasAnySlotContent && (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr auto 1fr',
            alignItems: 'center',
            gap: '2mm',
            width: '100%',
          }}
        >
          <div>{renderSlot('left')}</div>
          <div>{renderSlot('center')}</div>
          <div>{renderSlot('right')}</div>
        </div>
      )}
      {dividerEl}
    </div>
  );
}

export function PrintPageFooterBand({
  page,
  pageNumber = 1,
  totalPages = 1,
  tokenContext,
}: {
  page: LessonPrintPage;
  pageNumber?: number;
  totalPages?: number;
  tokenContext?: HeaderFooterTokenContext;
}) {
  if (!shouldShowFooterBand(page)) return null;

  const startNum = page.pageNumberStart ?? 1;
  const displayPageNum = startNum + (Math.max(1, pageNumber) - 1);
  const displayTotal = startNum + (Math.max(1, totalPages) - 1);
  const mergedCtx: HeaderFooterTokenContext = {
    ...tokenContext,
    printPageName: tokenContext?.printPageName || page.title,
    docName: tokenContext?.docName || page.title,
  };
  const showPgNumHere =
    Boolean(page.showPageNumber) &&
    (!page.pageNumberPosition || page.pageNumberPosition.startsWith('footer-')) &&
    !(page.hidePageNumberOnFirst && pageNumber <= 1);
  const pgSlot =
    page.pageNumberPosition === 'footer-left'
      ? 'left'
      : page.pageNumberPosition === 'footer-center'
      ? 'center'
      : 'right';

  const resolvedText =
    page.showFooter && page.footerText
      ? resolveHeaderFooterTokens(page.footerText, displayPageNum, displayTotal, mergedCtx)
      : '';
  const textSlot = page.footerAlign || 'center';
  const imgUrl = page.showFooter && page.footerImageUrl ? page.footerImageUrl.trim() : '';
  const imgSlot = page.footerImagePosition || 'left';
  const imgH = page.footerImageHeightMm || 7;

  const pgNumNode = showPgNumHere ? (
    <span
      style={{
        color: page.pageNumberColor || '#475569',
        fontSize: page.pageNumberFontSizePt ? `${page.pageNumberFontSizePt}pt` : '0.8em',
        fontWeight: 700,
        whiteSpace: 'nowrap',
      }}
    >
      {formatPrintPageNumber(displayPageNum, displayTotal, page.pageNumberFormat || 'kh_page_total')}
    </span>
  ) : null;

  const imgNode = imgUrl ? (
    <img
      src={imgUrl}
      alt="Footer"
      style={{
        height: `${imgH}mm`,
        width: 'auto',
        maxWidth: '100%',
        objectFit: 'contain',
        display: 'block',
      }}
    />
  ) : null;

  const textNode = resolvedText ? (
    <span
      style={{
        color: page.footerTextColor || '#64748b',
        fontSize: page.footerFontSizePt ? `${page.footerFontSizePt}pt` : '0.76em',
        lineHeight: 1.35,
      }}
    >
      {resolvedText}
    </span>
  ) : null;

  const renderSlot = (slot: 'left' | 'center' | 'right') => {
    const items: React.ReactNode[] = [];
    if (imgNode && imgSlot === slot) items.push(<React.Fragment key="img">{imgNode}</React.Fragment>);
    if (textNode && textSlot === slot) items.push(<React.Fragment key="txt">{textNode}</React.Fragment>);
    if (pgNumNode && pgSlot === slot) items.push(<React.Fragment key="pg">{pgNumNode}</React.Fragment>);
    if (items.length === 0) return null;
    return (
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '2mm',
          justifyContent:
            slot === 'center' ? 'center' : slot === 'right' ? 'flex-end' : 'flex-start',
          textAlign: slot,
          minWidth: 0,
        }}
      >
        {items}
      </div>
    );
  };

  const hasAnySlotContent = Boolean(imgNode || textNode || pgNumNode);
  const dividerEl = page.showFooter
    ? buildDividerBarElement(
        page.footerDividerStyle,
        page.footerDividerColor,
        page.footerDividerWidthPt,
        'footer'
      )
    : showPgNumHere
    ? buildDividerBarElement('solid', '#cbd5e1', 0.5, 'footer')
    : null;

  return (
    <div style={{ flexShrink: 0, marginTop: '2.4mm', width: '100%' }}>
      {dividerEl}
      {hasAnySlotContent && (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr auto 1fr',
            alignItems: 'center',
            gap: '2mm',
            width: '100%',
          }}
        >
          <div>{renderSlot('left')}</div>
          <div>{renderSlot('center')}</div>
          <div>{renderSlot('right')}</div>
        </div>
      )}
    </div>
  );
}

export function PrintPageWatermarkLayer({
  page,
  pageNumber = 1,
  totalPages = 1,
  tokenContext,
}: {
  page: LessonPrintPage;
  pageNumber?: number;
  totalPages?: number;
  tokenContext?: HeaderFooterTokenContext;
}) {
  if (!page.watermarkEnabled) return null;
  const isImage = page.watermarkType === 'image';
  const imgUrl = (page.watermarkImageUrl || '').trim();
  const startNum = page.pageNumberStart ?? 1;
  const displayPageNum = startNum + (Math.max(1, pageNumber) - 1);
  const displayTotal = startNum + (Math.max(1, totalPages) - 1);
  const mergedCtx: HeaderFooterTokenContext = {
    ...tokenContext,
    printPageName: tokenContext?.printPageName || page.title,
    docName: tokenContext?.docName || page.title,
  };
  const resolvedText = !isImage
    ? resolveHeaderFooterTokens(page.watermarkText || '', displayPageNum, displayTotal, mergedCtx).trim()
    : '';

  if (isImage && !imgUrl) return null;
  if (!isImage && !resolvedText) return null;

  const opacity = Number.isFinite(Number(page.watermarkOpacity))
    ? Math.max(0.02, Math.min(0.8, Number(page.watermarkOpacity)))
    : 0.12;
  const deg = Number.isFinite(Number(page.watermarkRotationDeg))
    ? Math.max(-90, Math.min(90, Number(page.watermarkRotationDeg)))
    : -32;
  const fontSizePt = Number.isFinite(Number(page.watermarkFontSizePt))
    ? Math.max(10, Math.min(180, Number(page.watermarkFontSizePt)))
    : 42;
  const imageWidthMm = Number.isFinite(Number(page.watermarkImageWidthMm))
    ? Math.max(10, Math.min(260, Number(page.watermarkImageWidthMm)))
    : 75;
  const color = page.watermarkColor || '#64748b';
  const isTile = page.watermarkLayout === 'tile';

  const renderMark = (scale = 1, key?: number) => {
    if (isImage) {
      return (
        <img
          key={key}
          src={imgUrl}
          alt="Watermark"
          draggable={false}
          style={{
            width: `${(imageWidthMm * scale).toFixed(1)}mm`,
            height: 'auto',
            maxWidth: isTile ? '92%' : '86%',
            maxHeight: isTile ? '92%' : '86%',
            objectFit: 'contain',
            opacity,
            transform: `rotate(${deg}deg)`,
            userSelect: 'none',
            pointerEvents: 'none',
            display: 'block',
          }}
        />
      );
    }
    return (
      <div
        key={key}
        style={{
          color,
          opacity,
          fontSize: `${Math.max(9, fontSizePt * scale).toFixed(1)}pt`,
          fontWeight: 800,
          letterSpacing: '0.06em',
          lineHeight: 1.15,
          textAlign: 'center',
          whiteSpace: 'pre-wrap',
          maxWidth: isTile ? '96%' : '90%',
          transform: `rotate(${deg}deg)`,
          userSelect: 'none',
          pointerEvents: 'none',
          wordBreak: 'break-word',
        }}
      >
        {resolvedText}
      </div>
    );
  };

  return (
    <div
      aria-hidden="true"
      className="bsis-print-doc-watermark"
      style={{
        position: 'absolute',
        inset: 0,
        overflow: 'hidden',
        pointerEvents: 'none',
        userSelect: 'none',
        zIndex: 0,
        display: isTile ? 'grid' : 'flex',
        ...(isTile
          ? {
              gridTemplateColumns: 'repeat(3, 1fr)',
              gridTemplateRows: 'repeat(4, 1fr)',
              alignItems: 'center',
              justifyItems: 'center',
              padding: '8mm 4mm',
              gap: '4mm',
            }
          : {
              alignItems: 'center',
              justifyContent: 'center',
            }),
      }}
    >
      {isTile ? Array.from({ length: 12 }).map((_, idx) => renderMark(0.54, idx)) : renderMark(1)}
    </div>
  );
}

export interface PrintDocPageRendererProps {
  page: LessonPrintPage;
  /** Optional 1-based page number & total pages for automatic Page Numbering and {{page}}/{{total}} tokens */
  pageNumber?: number;
  totalPages?: number;
  /** Optional token metadata context for Header/Footer/Watermark injection ({{post_name}}, {{post_code}}, {{print_page_name}}, etc.) */
  tokenContext?: HeaderFooterTokenContext;
  /** Optional dashed cut line around the outer edge of this card (used in A4 tiling) */
  cutLineMode?: 'none' | 'right' | 'bottom' | 'both' | 'all';
  className?: string;
  style?: React.CSSProperties;
}

export default function PrintDocPageRenderer({
  page,
  pageNumber = 1,
  totalPages = 1,
  tokenContext,
  cutLineMode = 'none',
  className,
  style,
}: PrintDocPageRendererProps) {
  const dims = getPageDimensions(page.template, page.orientation);
  const { outerFrameStyle, hasDoubleInner, innerBorderStyle } = getPageInnerBorderProps(page);
  const langTypoActive = hasActiveLangTypography(page.langTypography);
  const langTypoVars = buildLangTypographyCssVars(page.langTypography, page.fontSizePt || 11);
  const rawSafeHtml = sanitizePrintDocHtml(page.html);
  const safeHtml = langTypoActive ? applyLangSpansToHtml(rawSafeHtml, page.langTypography) : rawSafeHtml;
  const columnsStyle = getPageContentColumnsStyle(page);
  const startNum = page.pageNumberStart ?? 1;
  const displayPageNum = startNum + (Math.max(1, pageNumber) - 1);
  const displayTotal = startNum + (Math.max(1, totalPages) - 1);
  const mergedTokenContext: HeaderFooterTokenContext = {
    ...tokenContext,
    printPageName: tokenContext?.printPageName || page.title,
    docName: tokenContext?.docName || page.title,
  };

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
        position: 'relative',
        zIndex: 1,
      }}
    >
      <PrintPageHeaderBand
        page={page}
        pageNumber={pageNumber}
        totalPages={totalPages}
        tokenContext={mergedTokenContext}
      />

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
          data-page-content-id={page.id}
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

      <PrintPageFooterBand
        page={page}
        pageNumber={pageNumber}
        totalPages={totalPages}
        tokenContext={mergedTokenContext}
      />
    </div>
  );

  return (
    <div
      className={`bsis-print-doc-sheet ${className || ''}`.trim()}
      data-bsis-lang-active={langTypoActive ? 'true' : undefined}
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
        ...(page.paragraphSpacingPt !== undefined
          ? ({ '--bsis-para-gap': `${page.paragraphSpacingPt}pt` } as React.CSSProperties)
          : {}),
        ...(langTypoVars as React.CSSProperties),
        ...cutBorderStyle,
        ...style,
      }}
    >
      <PrintPageWatermarkLayer
        page={page}
        pageNumber={pageNumber}
        totalPages={totalPages}
        tokenContext={mergedTokenContext}
      />

      {hasFrame ? (
        <div
          style={{
            flex: 1,
            minHeight: 0,
            display: 'flex',
            flexDirection: 'column',
            width: '100%',
            height: '100%',
            position: 'relative',
            zIndex: 1,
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

      {/* Draggable Floating Layer (Textboxes, Callout Notes, Images — including pinned Header/Footer elements) */}
      {(page.floatingItems || []).map((el) => {
        const boxStyle = getFloatingElementBoxStyle(el);
        const rawElHtml = el.html || '';
        const resolvedElHtml =
          el.repeatRole === 'header' || el.repeatRole === 'footer'
            ? resolveHeaderFooterTokens(rawElHtml, displayPageNum, displayTotal, mergedTokenContext)
            : rawElHtml;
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
                  dangerouslySetInnerHTML={{
                    __html: langTypoActive
                      ? applyLangSpansToHtml(sanitizePrintDocHtml(resolvedElHtml), page.langTypography)
                      : sanitizePrintDocHtml(resolvedElHtml),
                  }}
                />
              </>
            )}
          </div>
        );
      })}
    </div>
  );
}

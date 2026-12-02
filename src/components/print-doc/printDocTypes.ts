"use client";

export type PrintTemplateId = 'a4' | 'a5' | 'a6' | 'card_105x99';
export type PrintOrientation = 'portrait' | 'landscape';
export type PageBorderStyle = 'none' | 'solid' | 'double' | 'dashed' | 'rounded';
export type FloatingElementKind = 'textbox' | 'callout' | 'image';
export type FloatingStrokeStyle = 'none' | 'solid' | 'dashed' | 'dotted' | 'double';

export interface PrintFloatingElement {
  id: string;
  kind: FloatingElementKind;
  /** Physical position & dimensions in millimeters relative to the page top-left */
  xMm: number;
  yMm: number;
  widthMm: number;
  heightMm?: number;
  zIndex: number;
  // Content
  html?: string;
  calloutTitle?: string;
  calloutAccent?: string;
  imageUrl?: string;
  objectFit?: 'contain' | 'cover' | 'fill';
  // Fill & Stroke
  fillColor: string;
  fillOpacity: number;
  strokeColor: string;
  strokeWidthPt: number;
  strokeStyle: FloatingStrokeStyle;
  borderRadiusMm: number;
  paddingMm: number;
  shadow?: boolean;
  // Typography (for textbox & callout)
  fontFamily?: string;
  fontSizePt?: number;
  textColor?: string;
  textAlign?: 'left' | 'center' | 'right' | 'justify';
  fontWeight?: 'normal' | 'bold';
  lineHeight?: number;
  letterSpacingPx?: number;
}

export interface LessonPrintPage {
  id: string;
  title: string;
  template: PrintTemplateId;
  orientation: PrintOrientation;
  html: string;
  marginTopMm: number;
  marginRightMm: number;
  marginBottomMm: number;
  marginLeftMm: number;
  fontFamily: string;
  fontSizePt: number;
  lineHeight: number;
  letterSpacingPx: number;
  textColor: string;
  backgroundColor: string;
  pageColumns: 1 | 2 | 3;
  pageColumnGapMm: number;
  pageColumnRule: boolean;
  borderStyle: PageBorderStyle;
  borderColor: string;
  borderWidthPt: number;
  headerText?: string;
  footerText?: string;
  showHeader?: boolean;
  showFooter?: boolean;
  /** Freely draggable & resizable floating elements (images, callouts, textboxes) */
  floatingItems?: PrintFloatingElement[];
  /** Nested link to the root page ID when this page auto-continues from overflowing content */
  parentPageId?: string;
  /** 2, 3, ... for linked continuation pages */
  continuationIndex?: number;
  /** Whether overflowing content automatically continues onto a linked same-template page */
  autoFlow?: boolean;
  updatedAt: number;
}

export const CM_TO_PX = 96 / 2.54; // 37.79527559055118
export const A4_W_CM = 21.0;
export const A4_H_CM = 29.7;

export interface PrintTemplateMeta {
  id: PrintTemplateId;
  label: string;
  shortLabel: string;
  /** Portrait (default) width in cm */
  baseWidthCm: number;
  /** Portrait (default) height in cm */
  baseHeightCm: number;
  perA4: number;
  badgeText: string;
  descriptionKh: string;
  defaultMarginMm: number;
  defaultFontSizePt: number;
}

export const PRINT_TEMPLATE_LIST: PrintTemplateMeta[] = [
  {
    id: 'a4',
    label: 'A4 (21 × 29.7 cm)',
    shortLabel: 'A4',
    baseWidthCm: 21.0,
    baseHeightCm: 29.7,
    perA4: 1,
    badgeText: '1 ផ្ទាំង/A4',
    descriptionKh: 'ក្រដាស A4 ពេញទំហំ (1 ផ្ទាំងលើ 1 សន្លឹក A4)',
    defaultMarginMm: 14,
    defaultFontSizePt: 12,
  },
  {
    id: 'a5',
    label: 'A5 (14.85 × 21 cm)',
    shortLabel: 'A5',
    baseWidthCm: 14.85,
    baseHeightCm: 21.0,
    perA4: 2,
    badgeText: '2 ផ្ទាំង/A4',
    descriptionKh: 'ក្រដាស A5 តម្រៀបបាន 2 ផ្ទាំងលើ 1 សន្លឹក A4',
    defaultMarginMm: 10,
    defaultFontSizePt: 11,
  },
  {
    id: 'a6',
    label: 'A6 (10.5 × 14.85 cm)',
    shortLabel: 'A6',
    baseWidthCm: 10.5,
    baseHeightCm: 14.85,
    perA4: 4,
    badgeText: '4 ផ្ទាំង/A4',
    descriptionKh: 'ក្រដាស A6 តម្រៀបបាន 4 ផ្ទាំង (2×2) លើ 1 សន្លឹក A4',
    defaultMarginMm: 7,
    defaultFontSizePt: 10,
  },
  {
    id: 'card_105x99',
    label: '10.5 × 9.9 cm (6-Up)',
    shortLabel: '10.5×9.9cm',
    baseWidthCm: 10.5,
    baseHeightCm: 9.9,
    perA4: 6,
    badgeText: '6 ផ្ទាំង/A4',
    descriptionKh: 'កាតខ្នាត 10.5cm × 9.9cm តម្រៀបបាន 6 ផ្ទាំង (2×3) លើ 1 សន្លឹក A4',
    defaultMarginMm: 5,
    defaultFontSizePt: 9.5,
  },
];

export const PRINT_TEMPLATE_MAP: Record<PrintTemplateId, PrintTemplateMeta> = {
  a4: PRINT_TEMPLATE_LIST[0],
  a5: PRINT_TEMPLATE_LIST[1],
  a6: PRINT_TEMPLATE_LIST[2],
  card_105x99: PRINT_TEMPLATE_LIST[3],
};

export interface PagePhysicalDimensions {
  widthCm: number;
  heightCm: number;
  widthPx: number;
  heightPx: number;
}

export function getPageDimensions(
  template: PrintTemplateId,
  orientation: PrintOrientation
): PagePhysicalDimensions {
  const meta = PRINT_TEMPLATE_MAP[template] || PRINT_TEMPLATE_MAP.a4;
  const widthCm = orientation === 'landscape' ? meta.baseHeightCm : meta.baseWidthCm;
  const heightCm = orientation === 'landscape' ? meta.baseWidthCm : meta.baseHeightCm;
  return {
    widthCm,
    heightCm,
    widthPx: Number((widthCm * CM_TO_PX).toFixed(2)),
    heightPx: Number((heightCm * CM_TO_PX).toFixed(2)),
  };
}

export interface A4TilingSpec {
  cols: number;
  rows: number;
  perSheet: number;
  a4Orientation: PrintOrientation;
  a4WidthCm: number;
  a4HeightCm: number;
  a4WidthPx: number;
  a4HeightPx: number;
  cellWidthCm: number;
  cellHeightCm: number;
}

/**
 * Returns exact A4 imposition grid for any template + orientation so printed pages
 * pack cleanly onto physical A4 sheets (21cm x 29.7cm) with zero wasted paper.
 */
export function getA4TilingSpec(
  template: PrintTemplateId,
  orientation: PrintOrientation
): A4TilingSpec {
  let cols = 1;
  let rows = 1;
  let a4Orientation: PrintOrientation = 'portrait';

  if (template === 'a4') {
    cols = 1;
    rows = 1;
    a4Orientation = orientation;
  } else if (template === 'a5') {
    if (orientation === 'portrait') {
      // Two A5 Portrait (14.85 x 21) side-by-side on A4 Landscape (29.7 x 21)
      cols = 2;
      rows = 1;
      a4Orientation = 'landscape';
    } else {
      // Two A5 Landscape (21 x 14.85) stacked on A4 Portrait (21 x 29.7)
      cols = 1;
      rows = 2;
      a4Orientation = 'portrait';
    }
  } else if (template === 'a6') {
    if (orientation === 'portrait') {
      // Four A6 Portrait (10.5 x 14.85) in 2x2 on A4 Portrait (21 x 29.7)
      cols = 2;
      rows = 2;
      a4Orientation = 'portrait';
    } else {
      // Four A6 Landscape (14.85 x 10.5) in 2x2 on A4 Landscape (29.7 x 21)
      cols = 2;
      rows = 2;
      a4Orientation = 'landscape';
    }
  } else {
    // card_105x99
    if (orientation === 'portrait') {
      // Six 10.5cm x 9.9cm cards in 2 cols x 3 rows on A4 Portrait (21 x 29.7)
      cols = 2;
      rows = 3;
      a4Orientation = 'portrait';
    } else {
      // Six 9.9cm x 10.5cm cards in 3 cols x 2 rows on A4 Landscape (29.7 x 21)
      cols = 3;
      rows = 2;
      a4Orientation = 'landscape';
    }
  }

  const a4WidthCm = a4Orientation === 'landscape' ? A4_H_CM : A4_W_CM;
  const a4HeightCm = a4Orientation === 'landscape' ? A4_W_CM : A4_H_CM;
  const dims = getPageDimensions(template, orientation);

  return {
    cols,
    rows,
    perSheet: cols * rows,
    a4Orientation,
    a4WidthCm,
    a4HeightCm,
    a4WidthPx: Number((a4WidthCm * CM_TO_PX).toFixed(2)),
    a4HeightPx: Number((a4HeightCm * CM_TO_PX).toFixed(2)),
    cellWidthCm: dims.widthCm,
    cellHeightCm: dims.heightCm,
  };
}

export interface A4TiledSheet {
  sheetIndex: number;
  template: PrintTemplateId;
  pageOrientation: PrintOrientation;
  spec: A4TilingSpec;
  slots: (LessonPrintPage | null)[];
  /** Optional duplex label when printing Front & Back */
  duplexSide?: 'front' | 'back';
  /** Physical duplex sheet number (1, 2, ...) */
  duplexPairIndex?: number;
}

export type DuplexFlipMode = 'long_edge' | 'short_edge' | 'none';
export type DuplexSideChoice = 'front' | 'back' | 'skip';
export type DuplexPrintFilter = 'both' | 'front_only' | 'back_only';

/**
 * Mirrors a sheet's grid slots for exact physical Front/Back alignment when flipping A4 paper:
 * - long_edge: mirrors columns horizontally within each row (Left <-> Right)
 * - short_edge: mirrors rows vertically (Top <-> Bottom)
 */
export function mirrorSlotsForDuplexBack(
  slots: (LessonPrintPage | null)[],
  cols: number,
  rows: number,
  flipMode: DuplexFlipMode
): (LessonPrintPage | null)[] {
  if (flipMode === 'none' || (cols <= 1 && rows <= 1)) return slots;
  const out: (LessonPrintPage | null)[] = new Array(cols * rows).fill(null);

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const srcIdx = r * cols + c;
      const targetR = flipMode === 'short_edge' ? rows - 1 - r : r;
      const targetC = flipMode === 'long_edge' ? cols - 1 - c : c;
      const dstIdx = targetR * cols + targetC;
      out[dstIdx] = slots[srcIdx] ?? null;
    }
  }
  return out;
}

/**
 * Builds interleaved or side-filtered Duplex (Front & Back) A4 sheets with optional
 * physical mirror-flip alignment on Back sheets.
 */
export function buildDuplexA4TiledSheets(
  frontExpandedPages: LessonPrintPage[],
  backExpandedPages: LessonPrintPage[],
  flipMode: DuplexFlipMode,
  sideFilter: DuplexPrintFilter
): A4TiledSheet[] {
  const frontSheets = buildA4TiledSheets(frontExpandedPages);
  const backSheetsRaw = buildA4TiledSheets(backExpandedPages);
  const backSheets = backSheetsRaw.map((sh) => ({
    ...sh,
    slots: mirrorSlotsForDuplexBack(sh.slots, sh.spec.cols, sh.spec.rows, flipMode),
  }));

  const maxPairs = Math.max(frontSheets.length, backSheets.length);
  const result: A4TiledSheet[] = [];
  let seq = 0;

  for (let i = 0; i < maxPairs; i++) {
    const f = frontSheets[i];
    const b = backSheets[i];

    if (f && (sideFilter === 'both' || sideFilter === 'front_only')) {
      result.push({
        ...f,
        sheetIndex: seq++,
        duplexSide: 'front',
        duplexPairIndex: i + 1,
      });
    }
    if (b && (sideFilter === 'both' || sideFilter === 'back_only')) {
      result.push({
        ...b,
        sheetIndex: seq++,
        duplexSide: 'back',
        duplexPairIndex: i + 1,
      });
    }
  }

  return result;
}

/**
 * Packs a flat list of print page instances (already expanded for copies) into A4 sheets.
 * Consecutive pages of the same template + orientation share the same A4 sheet grid.
 */
export function buildA4TiledSheets(expandedPages: LessonPrintPage[]): A4TiledSheet[] {
  if (!expandedPages || expandedPages.length === 0) return [];

  const groups: {
    template: PrintTemplateId;
    orientation: PrintOrientation;
    items: LessonPrintPage[];
  }[] = [];

  for (const page of expandedPages) {
    const last = groups[groups.length - 1];
    if (last && last.template === page.template && last.orientation === page.orientation) {
      last.items.push(page);
    } else {
      groups.push({
        template: page.template,
        orientation: page.orientation,
        items: [page],
      });
    }
  }

  const sheets: A4TiledSheet[] = [];
  let sheetIndex = 0;

  for (const group of groups) {
    const spec = getA4TilingSpec(group.template, group.orientation);
    for (let i = 0; i < group.items.length; i += spec.perSheet) {
      const chunk = group.items.slice(i, i + spec.perSheet);
      const slots: (LessonPrintPage | null)[] = [...chunk];
      while (slots.length < spec.perSheet) {
        slots.push(null);
      }
      sheets.push({
        sheetIndex: sheetIndex++,
        template: group.template,
        pageOrientation: group.orientation,
        spec,
        slots,
      });
    }
  }

  return sheets;
}

export function generatePrintPageId(): string {
  return `pp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function generateFloatingElementId(): string {
  return `fe_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function hexToRgba(hex: string, opacity = 1): string {
  if (!hex || hex === 'transparent') return 'transparent';
  const clamped = Math.max(0, Math.min(1, Number.isFinite(opacity) ? opacity : 1));
  if (clamped >= 0.999) return hex;
  const clean = hex.replace('#', '').trim();
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    return `rgba(${r}, ${g}, ${b}, ${clamped})`;
  }
  if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${clamped})`;
  }
  return hex;
}

export function createFloatingElement(
  kind: FloatingElementKind,
  page: LessonPrintPage,
  overrides: Partial<PrintFloatingElement> = {}
): PrintFloatingElement {
  const dims = getPageDimensions(page.template, page.orientation);
  const pageWMm = dims.widthCm * 10;
  const pageHMm = dims.heightCm * 10;
  const existingCount = page.floatingItems?.length || 0;
  const offsetMm = (existingCount % 5) * 4;
  const maxZ = (page.floatingItems || []).reduce((acc, el) => Math.max(acc, el.zIndex || 1), 1);

  if (kind === 'image') {
    const wMm = Math.round(Math.min(pageWMm * 0.48, 70));
    return {
      id: generateFloatingElementId(),
      kind: 'image',
      xMm: Math.round(Math.max(4, (pageWMm - wMm) / 2 + offsetMm)),
      yMm: Math.round(Math.max(6, pageHMm * 0.22 + offsetMm)),
      widthMm: wMm,
      zIndex: maxZ + 1,
      imageUrl: overrides.imageUrl || '',
      objectFit: 'contain',
      fillColor: 'transparent',
      fillOpacity: 1,
      strokeColor: '#cbd5e1',
      strokeWidthPt: 0,
      strokeStyle: 'none',
      borderRadiusMm: 2,
      paddingMm: 0,
      shadow: false,
      ...overrides,
    };
  }

  if (kind === 'callout') {
    const wMm = Math.round(Math.min(pageWMm - 16, Math.max(55, pageWMm * 0.72)));
    return {
      id: generateFloatingElementId(),
      kind: 'callout',
      xMm: Math.round(Math.max(5, (pageWMm - wMm) / 2 + offsetMm)),
      yMm: Math.round(Math.max(8, pageHMm * 0.25 + offsetMm)),
      widthMm: wMm,
      zIndex: maxZ + 1,
      calloutTitle: 'ចំណាំសំខាន់ (Note)',
      calloutAccent: '#2563eb',
      html: '<p style="margin:0;">សរសេរខ្លឹមសារប្រអប់ចំណាំនៅទីនេះ...</p>',
      fillColor: '#eff6ff',
      fillOpacity: 1,
      strokeColor: '#2563eb',
      strokeWidthPt: 1,
      strokeStyle: 'solid',
      borderRadiusMm: 2.5,
      paddingMm: 3,
      shadow: false,
      fontFamily: page.fontFamily || "'Kantumruy Pro', 'Battambang', 'Inter', sans-serif",
      fontSizePt: Math.max(8.5, (page.fontSizePt || 11) - 0.5),
      textColor: '#0f172a',
      textAlign: 'left',
      fontWeight: 'normal',
      lineHeight: 1.45,
      letterSpacingPx: 0,
      ...overrides,
    };
  }

  // Default: textbox
  const wMm = Math.round(Math.min(pageWMm - 14, Math.max(48, pageWMm * 0.56)));
  return {
    id: generateFloatingElementId(),
    kind: 'textbox',
    xMm: Math.round(Math.max(5, (pageWMm - wMm) / 2 + offsetMm)),
    yMm: Math.round(Math.max(8, pageHMm * 0.2 + offsetMm)),
    widthMm: wMm,
    zIndex: maxZ + 1,
    html: '<p style="margin:0;">វាយអក្សរក្នុងប្រអប់ Textbox...</p>',
    fillColor: '#ffffff',
    fillOpacity: 1,
    strokeColor: '#334155',
    strokeWidthPt: 1,
    strokeStyle: 'solid',
    borderRadiusMm: 2,
    paddingMm: 3,
    shadow: false,
    fontFamily: page.fontFamily || "'Kantumruy Pro', 'Battambang', 'Inter', sans-serif",
    fontSizePt: page.fontSizePt || 11,
    textColor: '#0f172a',
    textAlign: 'left',
    fontWeight: 'normal',
    lineHeight: 1.45,
    letterSpacingPx: 0,
    ...overrides,
  };
}

export function normalizeFloatingElement(raw: any): PrintFloatingElement {
  const kind: FloatingElementKind =
    raw?.kind === 'callout' || raw?.kind === 'image' ? raw.kind : 'textbox';
  const strokeStyle: FloatingStrokeStyle =
    raw?.strokeStyle === 'none' ||
    raw?.strokeStyle === 'dashed' ||
    raw?.strokeStyle === 'dotted' ||
    raw?.strokeStyle === 'double'
      ? raw.strokeStyle
      : 'solid';

  const result: PrintFloatingElement = {
    id: typeof raw?.id === 'string' && raw.id ? raw.id : generateFloatingElementId(),
    kind,
    xMm: Number.isFinite(Number(raw?.xMm)) ? Number(raw.xMm) : 10,
    yMm: Number.isFinite(Number(raw?.yMm)) ? Number(raw.yMm) : 10,
    widthMm: Number.isFinite(Number(raw?.widthMm)) ? Math.max(12, Number(raw.widthMm)) : 60,
    zIndex: Number.isFinite(Number(raw?.zIndex)) ? Number(raw.zIndex) : 2,
    objectFit:
      raw?.objectFit === 'cover' || raw?.objectFit === 'fill' ? raw.objectFit : 'contain',
    fillColor: typeof raw?.fillColor === 'string' ? raw.fillColor : kind === 'image' ? 'transparent' : '#ffffff',
    fillOpacity: Number.isFinite(Number(raw?.fillOpacity)) ? Math.max(0, Math.min(1, Number(raw.fillOpacity))) : 1,
    strokeColor: typeof raw?.strokeColor === 'string' ? raw.strokeColor : '#334155',
    strokeWidthPt: Number.isFinite(Number(raw?.strokeWidthPt)) ? Math.max(0, Number(raw.strokeWidthPt)) : kind === 'image' ? 0 : 1,
    strokeStyle,
    borderRadiusMm: Number.isFinite(Number(raw?.borderRadiusMm)) ? Math.max(0, Number(raw.borderRadiusMm)) : 2,
    paddingMm: Number.isFinite(Number(raw?.paddingMm)) ? Math.max(0, Number(raw.paddingMm)) : kind === 'image' ? 0 : 3,
    shadow: Boolean(raw?.shadow),
    textAlign:
      raw?.textAlign === 'center' || raw?.textAlign === 'right' || raw?.textAlign === 'justify'
        ? raw.textAlign
        : 'left',
    fontWeight: raw?.fontWeight === 'bold' ? 'bold' : 'normal',
  };

  if (raw?.heightMm !== undefined && Number.isFinite(Number(raw.heightMm)) && Number(raw.heightMm) > 0) {
    result.heightMm = Number(raw.heightMm);
  }
  if (typeof raw?.html === 'string') result.html = raw.html;
  if (typeof raw?.calloutTitle === 'string') result.calloutTitle = raw.calloutTitle;
  if (typeof raw?.calloutAccent === 'string') result.calloutAccent = raw.calloutAccent;
  if (typeof raw?.imageUrl === 'string') result.imageUrl = raw.imageUrl;
  if (typeof raw?.fontFamily === 'string' && raw.fontFamily) result.fontFamily = raw.fontFamily;
  if (raw?.fontSizePt !== undefined && Number.isFinite(Number(raw.fontSizePt))) result.fontSizePt = Number(raw.fontSizePt);
  if (typeof raw?.textColor === 'string' && raw.textColor) result.textColor = raw.textColor;
  if (raw?.lineHeight !== undefined && Number.isFinite(Number(raw.lineHeight))) result.lineHeight = Number(raw.lineHeight);
  if (raw?.letterSpacingPx !== undefined && Number.isFinite(Number(raw.letterSpacingPx))) {
    result.letterSpacingPx = Number(raw.letterSpacingPx);
  }

  return result;
}

export function createContinuationPrintPage(
  sourcePage: LessonPrintPage,
  rootPageId: string,
  continuationIndex: number,
  initialHtml = '<p><br /></p>'
): LessonPrintPage {
  const baseTitle = sourcePage.title.replace(/\s*\(ទំព័រត\s*\d+\)\s*$/i, '').trim() || 'ទំព័រ Print';
  return {
    ...sourcePage,
    id: generatePrintPageId(),
    title: `${baseTitle} (ទំព័រត ${continuationIndex})`,
    html: initialHtml,
    floatingItems: [],
    parentPageId: rootPageId,
    continuationIndex,
    autoFlow: sourcePage.autoFlow !== false,
    updatedAt: Date.now(),
  };
}

export function createDefaultPrintPage(
  template: PrintTemplateId = 'a4',
  index = 1,
  initialHtml?: string
): LessonPrintPage {
  const meta = PRINT_TEMPLATE_MAP[template] || PRINT_TEMPLATE_MAP.a4;
  return {
    id: generatePrintPageId(),
    title: `ទំព័រ Print ${index}`,
    template,
    orientation: 'portrait',
    html:
      initialHtml ??
      `<h2 style="text-align: center; margin: 0 0 8pt 0;">ចំណងជើងមេរៀន / វិញ្ញាសា</h2><p>សរសេរខ្លឹមសារសម្រាប់ Print នៅទីនេះ...</p>`,
    marginTopMm: meta.defaultMarginMm,
    marginRightMm: meta.defaultMarginMm,
    marginBottomMm: meta.defaultMarginMm,
    marginLeftMm: meta.defaultMarginMm,
    fontFamily: "'Kantumruy Pro', 'Battambang', 'Inter', sans-serif",
    fontSizePt: meta.defaultFontSizePt,
    lineHeight: 1.5,
    letterSpacingPx: 0,
    textColor: '#0f172a',
    backgroundColor: '#ffffff',
    pageColumns: 1,
    pageColumnGapMm: 8,
    pageColumnRule: false,
    borderStyle: 'none',
    borderColor: '#1e3a8a',
    borderWidthPt: 1,
    headerText: '',
    footerText: '',
    showHeader: false,
    showFooter: false,
    floatingItems: [],
    autoFlow: true,
    updatedAt: Date.now(),
  };
}

export function normalizePrintPage(raw: any, index = 0): LessonPrintPage {
  const template: PrintTemplateId =
    raw?.template === 'a4' ||
    raw?.template === 'a5' ||
    raw?.template === 'a6' ||
    raw?.template === 'card_105x99'
      ? raw.template
      : 'a4';
  const meta = PRINT_TEMPLATE_MAP[template];
  const orientation: PrintOrientation = raw?.orientation === 'landscape' ? 'landscape' : 'portrait';
  const pageColumns: 1 | 2 | 3 =
    raw?.pageColumns === 2 ? 2 : raw?.pageColumns === 3 ? 3 : 1;
  const borderStyle: PageBorderStyle =
    raw?.borderStyle === 'solid' ||
    raw?.borderStyle === 'double' ||
    raw?.borderStyle === 'dashed' ||
    raw?.borderStyle === 'rounded'
      ? raw.borderStyle
      : 'none';

  return {
    id: typeof raw?.id === 'string' && raw.id ? raw.id : generatePrintPageId(),
    title: typeof raw?.title === 'string' && raw.title.trim() ? raw.title : `ទំព័រ Print ${index + 1}`,
    template,
    orientation,
    html: typeof raw?.html === 'string' ? raw.html : '',
    marginTopMm: Number.isFinite(Number(raw?.marginTopMm)) ? Number(raw.marginTopMm) : meta.defaultMarginMm,
    marginRightMm: Number.isFinite(Number(raw?.marginRightMm)) ? Number(raw.marginRightMm) : meta.defaultMarginMm,
    marginBottomMm: Number.isFinite(Number(raw?.marginBottomMm)) ? Number(raw.marginBottomMm) : meta.defaultMarginMm,
    marginLeftMm: Number.isFinite(Number(raw?.marginLeftMm)) ? Number(raw.marginLeftMm) : meta.defaultMarginMm,
    fontFamily: typeof raw?.fontFamily === 'string' && raw.fontFamily ? raw.fontFamily : "'Kantumruy Pro', 'Battambang', 'Inter', sans-serif",
    fontSizePt: Number.isFinite(Number(raw?.fontSizePt)) ? Number(raw.fontSizePt) : meta.defaultFontSizePt,
    lineHeight: Number.isFinite(Number(raw?.lineHeight)) ? Number(raw.lineHeight) : 1.5,
    letterSpacingPx: Number.isFinite(Number(raw?.letterSpacingPx)) ? Number(raw.letterSpacingPx) : 0,
    textColor: typeof raw?.textColor === 'string' && raw.textColor ? raw.textColor : '#0f172a',
    backgroundColor: typeof raw?.backgroundColor === 'string' && raw.backgroundColor ? raw.backgroundColor : '#ffffff',
    pageColumns,
    pageColumnGapMm: Number.isFinite(Number(raw?.pageColumnGapMm)) ? Number(raw.pageColumnGapMm) : 8,
    pageColumnRule: Boolean(raw?.pageColumnRule),
    borderStyle,
    borderColor: typeof raw?.borderColor === 'string' && raw.borderColor ? raw.borderColor : '#1e3a8a',
    borderWidthPt: Number.isFinite(Number(raw?.borderWidthPt)) ? Number(raw.borderWidthPt) : 1,
    headerText: typeof raw?.headerText === 'string' ? raw.headerText : '',
    footerText: typeof raw?.footerText === 'string' ? raw.footerText : '',
    showHeader: Boolean(raw?.showHeader),
    showFooter: Boolean(raw?.showFooter),
    floatingItems: Array.isArray(raw?.floatingItems)
      ? raw.floatingItems.map((fi: any) => normalizeFloatingElement(fi))
      : [],
    ...(typeof raw?.parentPageId === 'string' && raw.parentPageId
      ? { parentPageId: raw.parentPageId }
      : {}),
    ...(raw?.continuationIndex !== undefined && Number.isFinite(Number(raw.continuationIndex))
      ? { continuationIndex: Number(raw.continuationIndex) }
      : {}),
    autoFlow: raw?.autoFlow === false ? false : true,
    updatedAt: Number.isFinite(Number(raw?.updatedAt)) ? Number(raw.updatedAt) : Date.now(),
  };
}

/**
 * Recursively strips all `undefined` properties so Firestore updateDoc/addDoc
 * never rejects nested optional fields (like parentPageId, continuationIndex, heightMm).
 */
export function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const out: Record<string, any> = {};
    for (const [k, v] of Object.entries(value as Record<string, any>)) {
      if (v === undefined) continue;
      out[k] = stripUndefinedDeep(v);
    }
    return out as T;
  }
  return value;
}

export interface LessonPrintPreset {
  id: string;
  name: string;
  /** IDs of original print pages selected via the checkbox dropdown */
  selectedPageIds: string[];
  /** Per-page copy count (e.g., 6 copies to fill 1 A4 sheet) */
  copiesMap: Record<string, number>;
  layoutMode: 'a4_tiled' | 'single_original';
  showCutLines: boolean;
  duplexEnabled: boolean;
  pageSideMap: Record<string, DuplexSideChoice>;
  duplexFlipMode: DuplexFlipMode;
  duplexSideFilter: DuplexPrintFilter;
  isDefault?: boolean;
  updatedAt: number;
}

export function generatePrintPresetId(): string {
  return `ppreset_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function normalizePrintPreset(raw: any, index = 0): LessonPrintPreset {
  const validFlip: DuplexFlipMode[] = ['long_edge', 'short_edge', 'none'];
  const validFilter: DuplexPrintFilter[] = ['both', 'front_only', 'back_only'];
  const validSide: DuplexSideChoice[] = ['front', 'back', 'skip'];

  const rawSelected = Array.isArray(raw?.selectedPageIds)
    ? raw.selectedPageIds.filter((x: unknown): x is string => typeof x === 'string' && x.trim().length > 0)
    : [];

  const copiesMap: Record<string, number> = {};
  if (raw?.copiesMap && typeof raw.copiesMap === 'object') {
    for (const [k, v] of Object.entries(raw.copiesMap)) {
      const n = Number(v);
      if (Number.isFinite(n) && n >= 1) {
        copiesMap[k] = Math.min(60, Math.round(n));
      }
    }
  }

  const pageSideMap: Record<string, DuplexSideChoice> = {};
  if (raw?.pageSideMap && typeof raw.pageSideMap === 'object') {
    for (const [k, v] of Object.entries(raw.pageSideMap)) {
      if (validSide.includes(v as DuplexSideChoice)) {
        pageSideMap[k] = v as DuplexSideChoice;
      }
    }
  }

  return {
    id: typeof raw?.id === 'string' && raw.id.trim() ? raw.id : generatePrintPresetId(),
    name:
      typeof raw?.name === 'string' && raw.name.trim()
        ? raw.name.trim()
        : `គំរូ Print ${index + 1}`,
    selectedPageIds: rawSelected,
    copiesMap,
    layoutMode: raw?.layoutMode === 'single_original' ? 'single_original' : 'a4_tiled',
    showCutLines: raw?.showCutLines === false ? false : true,
    duplexEnabled: Boolean(raw?.duplexEnabled),
    pageSideMap,
    duplexFlipMode: validFlip.includes(raw?.duplexFlipMode) ? raw.duplexFlipMode : 'long_edge',
    duplexSideFilter: validFilter.includes(raw?.duplexSideFilter) ? raw.duplexSideFilter : 'both',
    ...(raw?.isDefault ? { isDefault: true } : {}),
    updatedAt: Number.isFinite(Number(raw?.updatedAt)) ? Number(raw.updatedAt) : Date.now(),
  };
}

export function normalizePrintPresetsList(rawList: any): LessonPrintPreset[] {
  if (!Array.isArray(rawList)) return [];
  return rawList.map((item, idx) => normalizePrintPreset(item, idx));
}

export function serializePrintPresetsForDb(presets: LessonPrintPreset[]): LessonPrintPreset[] {
  return stripUndefinedDeep(normalizePrintPresetsList(presets));
}

export function serializePrintPagesForDb(pages: LessonPrintPage[]): LessonPrintPage[] {
  return stripUndefinedDeep(normalizePrintPagesList(pages));
}

export function normalizePrintPagesList(rawList: any): LessonPrintPage[] {
  if (!Array.isArray(rawList)) return [];
  return rawList.map((item, idx) => normalizePrintPage(item, idx));
}

export function hasSavedPrintPages(post: any): boolean {
  return Array.isArray(post?.printPages) && post.printPages.length > 0;
}

export interface PostPdfAttachment {
  id: string;
  name: string;
  url: string;
  publicId?: string;
  sizeBytes?: number;
  uploadedAt: number;
}

export function generatePostPdfId(): string {
  return `pdf_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function normalizePostPdfFiles(rawList: any): PostPdfAttachment[] {
  if (!Array.isArray(rawList)) return [];
  return rawList
    .filter((item) => item && typeof item.url === 'string' && item.url.trim().length > 0)
    .map((item, idx) => ({
      id: typeof item.id === 'string' && item.id.trim() ? item.id : generatePostPdfId(),
      name:
        typeof item.name === 'string' && item.name.trim()
          ? item.name.trim()
          : `ឯកសារ PDF ${idx + 1}.pdf`,
      url: item.url.trim(),
      ...(typeof item.publicId === 'string' && item.publicId.trim()
        ? { publicId: item.publicId.trim() }
        : {}),
      ...(Number.isFinite(Number(item.sizeBytes)) && Number(item.sizeBytes) > 0
        ? { sizeBytes: Number(item.sizeBytes) }
        : {}),
      uploadedAt: Number.isFinite(Number(item.uploadedAt)) ? Number(item.uploadedAt) : Date.now(),
    }));
}

export function serializePostPdfFilesForDb(list: PostPdfAttachment[]): PostPdfAttachment[] {
  return stripUndefinedDeep(normalizePostPdfFiles(list));
}

export function hasSavedPdfFiles(post: any): boolean {
  return Array.isArray(post?.pdfFiles) && post.pdfFiles.length > 0;
}

export {
  generatePostGoogleDocId,
  parseGoogleDocUrl,
  isGoogleDocUrl,
  resolveGoogleDocAttachmentUrls,
  normalizePostGoogleDocs,
  serializePostGoogleDocsForDb,
  hasSavedGoogleDocs,
} from '@/utils/googleDocs';
export type {
  GoogleDocDisplayMode,
  GoogleDocSourceType,
  ParsedGoogleDocUrl,
  PostGoogleDocAttachment,
} from '@/utils/googleDocs';

export function buildPdfViewProxyUrl(pdf: PostPdfAttachment, download = false): string {
  const qs = new URLSearchParams({
    url: pdf.url,
    name: pdf.name || 'document.pdf',
  });
  if (pdf.publicId) qs.set('publicId', pdf.publicId);
  if (download) qs.set('download', '1');
  return `/api/view-pdf?${qs.toString()}`;
}

const ALLOWED_DOC_TAGS = new Set([
  'div', 'p', 'br', 'span', 'strong', 'b', 'em', 'i', 'u', 's', 'strike', 'del',
  'sub', 'sup', 'font', 'mark', 'small',
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  'ul', 'ol', 'li', 'blockquote', 'pre', 'code', 'hr',
  'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td', 'colgroup', 'col', 'caption',
  'img', 'figure', 'figcaption', 'a', 'label',
]);

const ALLOWED_DOC_ATTRS = new Set([
  'style', 'class', 'colspan', 'rowspan', 'width', 'height', 'align', 'valign',
  'src', 'alt', 'href', 'target', 'rel', 'border', 'cellpadding', 'cellspacing',
  'data-columns', 'data-callout', 'data-table-style', 'data-writing-lines', 'data-checked',
]);

/**
 * Safely sanitizes rich Google-Docs-like print HTML while preserving tables, columns,
 * images, fonts, colors, highlights, line-height, and letter-spacing.
 */
export function sanitizePrintDocHtml(rawHtml: string): string {
  if (!rawHtml) return '';
  let cleaned = rawHtml
    .replace(/<\s*(script|iframe|object|embed|style|link|meta|form)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, '')
    .replace(/<\s*(script|iframe|object|embed|style|link|meta|form)[^>]*\/?\s*>/gi, '');

  // Strip event handlers & javascript: URIs
  cleaned = cleaned.replace(
    /<(\/?)\s*([a-zA-Z0-9]+)([^>]*)>/g,
    (_full, slash: string, tagName: string, rawAttrs: string) => {
      const tag = tagName.toLowerCase();
      if (!ALLOWED_DOC_TAGS.has(tag)) return '';
      if (slash === '/') return `</${tag}>`;
      const isVoid = tag === 'br' || tag === 'hr' || tag === 'img' || tag === 'col';

      const safeAttrs: string[] = [];
      const attrRegex = /([a-zA-Z0-9_-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g;
      let match: RegExpExecArray | null;
      while ((match = attrRegex.exec(rawAttrs)) !== null) {
        const attrName = match[1].toLowerCase();
        const attrVal = (match[2] ?? match[3] ?? match[4] ?? '').trim();
        if (attrName.startsWith('on')) continue;
        if (!ALLOWED_DOC_ATTRS.has(attrName)) continue;

        if (attrName === 'src' || attrName === 'href') {
          if (/^\s*javascript:/i.test(attrVal) || /^\s*vbscript:/i.test(attrVal)) continue;
          if (attrName === 'src' && /^\s*data:/i.test(attrVal) && !/^\s*data:image\/(png|jpe?g|gif|webp|svg\+xml);/i.test(attrVal)) {
            continue;
          }
        }
        if (attrName === 'style') {
          if (/expression\s*\(|javascript:|@import|behavior\s*:/i.test(attrVal)) continue;
        }
        safeAttrs.push(`${attrName}="${attrVal.replace(/"/g, '&quot;')}"`);
      }

      const attrStr = safeAttrs.length > 0 ? ' ' + safeAttrs.join(' ') : '';
      return isVoid ? `<${tag}${attrStr} />` : `<${tag}${attrStr}>`;
    }
  );

  return cleaned;
}

export const STARTER_TEMPLATES: {
  id: string;
  label: string;
  description: string;
  template: PrintTemplateId;
  html: string;
}[] = [
  {
    id: 'blank',
    label: 'ទំព័រទទេ (Blank)',
    description: 'ទំព័រស្អាតសម្រាប់សរសេរតាមចិត្ត',
    template: 'a4',
    html: `<p><br /></p>`,
  },
  {
    id: 'worksheet_a4',
    label: 'សន្លឹកកិច្ចការ / វិញ្ញាសា (A4)',
    description: 'មានក្បាលឈ្មោះសិស្ស ថ្នាក់ កាលបរិច្ឆេទ និងផ្នែកសំណួរ',
    template: 'a4',
    html: `<h2 style="text-align: center; margin: 0 0 4pt 0; font-family: 'Moul', 'Khmer OS Muol Light', serif; color: #1e3a8a;">សន្លឹកកិច្ចការមេរៀន (WORKSHEET)</h2>
<table data-table-style="borderless" style="width: 100%; border-collapse: collapse; margin-bottom: 10pt; font-size: 10.5pt;">
  <tbody>
    <tr>
      <td style="padding: 3pt 4pt; width: 55%;">ឈ្មោះសិស្ស៖ .....................................................</td>
      <td style="padding: 3pt 4pt; width: 22%;">ថ្នាក់៖ ..................</td>
      <td style="padding: 3pt 4pt; width: 23%;">ពិន្ទុ៖ ........... / 10</td>
    </tr>
    <tr>
      <td style="padding: 3pt 4pt;">មេរៀន៖ ............................................................</td>
      <td colspan="2" style="padding: 3pt 4pt;">កាលបរិច្ឆេទ៖ ........ / ........ / 202....</td>
    </tr>
  </tbody>
</table>
<hr style="border: none; border-top: 1.5pt solid #1e3a8a; margin: 4pt 0 10pt 0;" />
<p style="font-weight: 700; margin: 0 0 6pt 0;">I. សូមឆ្លើយសំណួរខាងក្រោម (Answer the following questions):</p>
<ol style="margin: 0 0 10pt 0; padding-left: 18pt;">
  <li style="margin-bottom: 6pt;">សំណួរទី ១ ...............................................................................................................</li>
  <li style="margin-bottom: 6pt;">សំណួរទី ២ ...............................................................................................................</li>
  <li style="margin-bottom: 6pt;">សំណួរទី ៣ ...............................................................................................................</li>
</ol>
<p style="font-weight: 700; margin: 8pt 0 6pt 0;">II. តារាងពាក្យគន្លឹះ (Vocabulary Table):</p>
<table style="width: 100%; border-collapse: collapse; margin-bottom: 10pt;">
  <thead>
    <tr>
      <th style="border: 1px solid #334155; padding: 5px 8px; background-color: #e2e8f0; width: 10%; text-align: center;">ល.រ</th>
      <th style="border: 1px solid #334155; padding: 5px 8px; background-color: #e2e8f0; width: 35%;">ពាក្យ (Word)</th>
      <th style="border: 1px solid #334155; padding: 5px 8px; background-color: #e2e8f0; width: 55%;">អត្ថន័យ / ឧទាហរណ៍ (Meaning)</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td style="border: 1px solid #334155; padding: 5px 8px; text-align: center;">1</td>
      <td style="border: 1px solid #334155; padding: 5px 8px;"><br /></td>
      <td style="border: 1px solid #334155; padding: 5px 8px;"><br /></td>
    </tr>
    <tr>
      <td style="border: 1px solid #334155; padding: 5px 8px; text-align: center;">2</td>
      <td style="border: 1px solid #334155; padding: 5px 8px;"><br /></td>
      <td style="border: 1px solid #334155; padding: 5px 8px;"><br /></td>
    </tr>
    <tr>
      <td style="border: 1px solid #334155; padding: 5px 8px; text-align: center;">3</td>
      <td style="border: 1px solid #334155; padding: 5px 8px;"><br /></td>
      <td style="border: 1px solid #334155; padding: 5px 8px;"><br /></td>
    </tr>
  </tbody>
</table>`,
  },
  {
    id: 'two_col_handout_a5',
    label: 'ឯកសារ 2 ជួរឈរ (A5)',
    description: 'សមស្របសម្រាប់កំណត់ត្រាសង្ខេប ឬ 2 ភាសា តម្រៀប 2 ផ្ទាំងលើ A4',
    template: 'a5',
    html: `<h3 style="text-align: center; margin: 0 0 6pt 0; color: #0f172a;">កំណត់ត្រាសង្ខេបមេរៀន (Summary Note)</h3>
<div data-columns="2" style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-bottom: 8pt;">
  <div style="border: 1px solid #cbd5e1; border-radius: 6px; padding: 6px 8px; background: #f8fafc;">
    <p style="font-weight: 700; color: #1d4ed8; margin: 0 0 4pt 0;">ផ្នែកទី ១ (English)</p>
    <p style="margin: 0;">សរសេរខ្លឹមសារជួរឈរទី ១...</p>
  </div>
  <div style="border: 1px solid #cbd5e1; border-radius: 6px; padding: 6px 8px; background: #f8fafc;">
    <p style="font-weight: 700; color: #047857; margin: 0 0 4pt 0;">ផ្នែកទី ២ (ភាសាខ្មែរ)</p>
    <p style="margin: 0;">សរសេរខ្លឹមសារជួរឈរទី ២...</p>
  </div>
</div>`,
  },
  {
    id: 'mini_card_6up',
    label: 'កាតសំណួរ / កាតពាក្យ 6-Up (10.5×9.9cm)',
    description: 'ខ្នាត 10.5cm × 9.9cm តម្រៀប 6 កាតលើ 1 សន្លឹក A4',
    template: 'card_105x99',
    html: `<div style="text-align: center; font-weight: 700; font-size: 11pt; color: #1e3a8a; border-bottom: 1.5px solid #1e3a8a; padding-bottom: 3pt; margin-bottom: 5pt;">កាតលំហាត់ខ្លី / MINI QUIZ</div>
<p style="font-size: 9pt; margin: 0 0 4pt 0;">ឈ្មោះ៖ ................................. ថ្នាក់៖ ............</p>
<p style="margin: 4pt 0;"><strong>សំណួរ៖</strong> សរសេរខ្លឹមសារកាតនៅទីនេះ...</p>
<p style="margin: 8pt 0 0 0; color: #64748b;">ចម្លើយ៖ ...........................................................</p>`,
  },
];

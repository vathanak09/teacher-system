import { domToCanvas } from 'modern-screenshot';
import { tagLangSpansInRoot } from '@/utils/langTypography';

export type ExportQualityScale = 2 | 3 | 4 | 5;

export const EXPORT_QUALITY_OPTIONS: ExportQualityScale[] = [2, 3, 4, 5];

export const PRINT_EXPORT_QUALITY_STORAGE_KEY = 'bsis_print_export_quality';

const PROXY_ALLOWED_HOSTS = new Set([
  'drive.google.com',
  'drive.usercontent.google.com',
  'docs.google.com',
  'lh3.googleusercontent.com',
  'lh4.googleusercontent.com',
  'lh5.googleusercontent.com',
  'lh6.googleusercontent.com',
  'res.cloudinary.com',
  'firebasestorage.googleapis.com',
  'storage.googleapis.com',
]);

const GENERIC_FONT_FAMILIES = new Set([
  'sans-serif',
  'serif',
  'monospace',
  'cursive',
  'fantasy',
  'system-ui',
  'ui-sans-serif',
  'ui-serif',
  'ui-monospace',
  'ui-rounded',
  'emoji',
  'math',
  'fangsong',
]);

const externalCssTextCache = new Map<string, string>();
const fontBinaryDataUrlCache = new Map<string, string>();
const FLOW_HINT_ATTR = 'data-bsis-shot-flow';

const nextFrame = () =>
  new Promise<void>((resolve) => {
    if (typeof window === 'undefined') {
      resolve();
      return;
    }
    window.requestAnimationFrame(() => window.requestAnimationFrame(() => resolve()));
  });

const sleep = (ms: number) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to read image blob'));
      }
    };
    reader.onerror = () => reject(reader.error || new Error('FileReader error'));
    reader.readAsDataURL(blob);
  });
}

async function waitForImagesInElement(el: HTMLElement): Promise<void> {
  const imgs = Array.from(el.querySelectorAll('img'));
  if (imgs.length === 0) return;

  await Promise.race([
    Promise.all(
      imgs.map(
        (img) =>
          new Promise<void>((resolve) => {
            if (img.complete) {
              resolve();
              return;
            }
            const done = () => {
              img.removeEventListener('load', done);
              img.removeEventListener('error', done);
              resolve();
            };
            img.addEventListener('load', done);
            img.addEventListener('error', done);
          })
      )
    ),
    sleep(3500),
  ]);
}

function resolveSheetBackground(el: HTMLElement): string {
  if (typeof window === 'undefined') return '#ffffff';
  const bg = window.getComputedStyle(el).backgroundColor;
  if (!bg || bg === 'transparent' || bg === 'rgba(0, 0, 0, 0)') {
    return '#ffffff';
  }
  return bg;
}

function createProxiedImageFetchFn(cache: Map<string, string>) {
  return async (url: string): Promise<string | false> => {
    if (!url || url.startsWith('data:') || url.startsWith('blob:')) {
      return false;
    }
    const hit = cache.get(url);
    if (hit) return hit;

    try {
      const parsed = new URL(url, window.location.href);
      if (parsed.origin === window.location.origin) {
        return false;
      }
      if (PROXY_ALLOWED_HOSTS.has(parsed.hostname.toLowerCase())) {
        const res = await fetch(
          `/api/proxy-image?url=${encodeURIComponent(parsed.href)}`
        );
        if (res.ok) {
          const blob = await res.blob();
          const dataUrl = await blobToDataUrl(blob);
          cache.set(url, dataUrl);
          return dataUrl;
        }
      }
    } catch {
      // Fallback to default browser fetch inside modern-screenshot
    }
    return false;
  };
}

function normalizeFontFamilyName(raw: string): string {
  return raw.trim().replace(/^["']|["']$/g, '').replace(/\s+/g, ' ').toLowerCase();
}

function collectUsedFontFamilies(el: HTMLElement): Set<string> {
  const families = new Set<string>();
  const addCssList = (cssList: string | null | undefined) => {
    if (!cssList) return;
    cssList.split(',').forEach((part) => {
      const norm = normalizeFontFamilyName(part);
      if (norm && !GENERIC_FONT_FAMILIES.has(norm)) {
        families.add(norm);
      }
    });
  };

  if (typeof document !== 'undefined' && document.body) {
    addCssList(window.getComputedStyle(document.body).fontFamily);
  }
  addCssList(window.getComputedStyle(el).fontFamily);
  const descendants = el.querySelectorAll('*');
  for (let i = 0; i < descendants.length; i++) {
    addCssList(window.getComputedStyle(descendants[i]).fontFamily);
  }
  return families;
}

async function fetchExternalCssTextCached(url: string): Promise<string> {
  const cached = externalCssTextCache.get(url);
  if (cached !== undefined) return cached;
  try {
    const res = await fetch(url);
    if (!res.ok) {
      externalCssTextCache.set(url, '');
      return '';
    }
    const text = await res.text();
    externalCssTextCache.set(url, text);
    return text;
  } catch {
    return '';
  }
}

function inferFontMimeFromUrl(url: string, contentType: string | null): string {
  const cleanType = (contentType || '').split(';')[0].trim().toLowerCase();
  if (cleanType && cleanType !== 'application/octet-stream' && cleanType !== 'binary/octet-stream') {
    return cleanType;
  }
  const cleanUrl = url.split('?')[0].toLowerCase();
  if (cleanUrl.endsWith('.woff2')) return 'font/woff2';
  if (cleanUrl.endsWith('.woff')) return 'font/woff';
  if (cleanUrl.endsWith('.ttf')) return 'font/ttf';
  if (cleanUrl.endsWith('.otf')) return 'font/opentype';
  return 'font/woff2';
}

async function fetchFontAsDataUrlCached(url: string): Promise<string> {
  const hit = fontBinaryDataUrlCache.get(url);
  if (hit) return hit;
  try {
    const res = await fetch(url);
    if (!res.ok) return '';
    const blob = await res.blob();
    const mime = inferFontMimeFromUrl(url, res.headers.get('content-type'));
    const typedBlob = blob.type && blob.type !== 'application/octet-stream' ? blob : new Blob([blob], { type: mime });
    const dataUrl = await blobToDataUrl(typedBlob);
    if (dataUrl.startsWith('data:')) {
      fontBinaryDataUrlCache.set(url, dataUrl);
      return dataUrl;
    }
  } catch {
    // ignore unreachable font asset
  }
  return '';
}

async function collectFontFaceEntriesFromRawCss(
  cssText: string,
  baseUrl: string,
  depth: number,
  out: Array<{ cssText: string; baseUrl: string }>
): Promise<void> {
  if (!cssText) return;

  if (depth < 2) {
    const importMatches = Array.from(
      cssText.matchAll(/@import\s+(?:url\((['"]?)([^)'"]+)\1\)|(['"])([^'"]+)\3)[^;]*;/gi)
    );
    for (const m of importMatches) {
      const rawImportUrl = (m[2] || m[4] || '').trim();
      if (!rawImportUrl) continue;
      try {
        const absUrl = new URL(rawImportUrl, baseUrl).href;
        const importedCss = await fetchExternalCssTextCached(absUrl);
        if (importedCss) {
          await collectFontFaceEntriesFromRawCss(importedCss, absUrl, depth + 1, out);
        }
      } catch {
        // ignore invalid import URL
      }
    }
  }

  const faceMatches = cssText.match(/@font-face\s*\{[^}]*\}/gi);
  if (faceMatches) {
    for (const block of faceMatches) {
      out.push({ cssText: block, baseUrl });
    }
  }
}

async function collectFontFaceEntriesFromCssRules(
  rules: CSSRuleList,
  baseUrl: string,
  depth: number,
  out: Array<{ cssText: string; baseUrl: string }>
): Promise<void> {
  for (const rule of Array.from(rules)) {
    const ctorName = rule?.constructor?.name || '';
    if (ctorName === 'CSSFontFaceRule') {
      out.push({ cssText: rule.cssText, baseUrl });
    } else if (ctorName === 'CSSImportRule') {
      const href = (rule as CSSImportRule).href;
      if (href && depth < 2) {
        try {
          const absUrl = new URL(href, baseUrl).href;
          const importedCss = await fetchExternalCssTextCached(absUrl);
          if (importedCss) {
            await collectFontFaceEntriesFromRawCss(importedCss, absUrl, depth + 1, out);
          }
        } catch {
          // ignore
        }
      }
    } else if ('cssRules' in rule && (rule as CSSGroupingRule).cssRules) {
      await collectFontFaceEntriesFromCssRules((rule as CSSGroupingRule).cssRules, baseUrl, depth, out);
    }
  }
}

/**
 * Collects and base64-inlines all active `@font-face` rules (from same-origin CSS,
 * `@import` Google Fonts, local fonts, and CORS-restricted `<link>` stylesheets)
 * so SVG `<foreignObject>` never substitutes fallback system fonts with wider glyph metrics.
 */
async function collectEmbeddedFontCssForElement(el: HTMLElement): Promise<string | undefined> {
  if (typeof document === 'undefined') return undefined;
  const usedFamilies = collectUsedFontFamilies(el);
  if (usedFamilies.size === 0) return '';

  const pageBaseUrl = typeof window !== 'undefined' ? window.location.href : '/';
  const rawEntries: Array<{ cssText: string; baseUrl: string }> = [];

  for (const sheet of Array.from(document.styleSheets)) {
    const sheetBaseUrl = sheet.href || pageBaseUrl;
    let rules: CSSRuleList | null = null;
    try {
      rules = sheet.cssRules;
    } catch {
      rules = null;
    }

    if (rules) {
      await collectFontFaceEntriesFromCssRules(rules, sheetBaseUrl, 0, rawEntries);
    } else if (sheet.href) {
      const fetched = await fetchExternalCssTextCached(sheet.href);
      if (fetched) {
        await collectFontFaceEntriesFromRawCss(fetched, sheet.href, 0, rawEntries);
      }
    }
  }

  if (rawEntries.length === 0) return '';

  const matchingEntries = rawEntries.filter((entry) => {
    const fm = entry.cssText.match(/font-family\s*:\s*([^;]+)/i)?.[1];
    if (!fm) return false;
    return usedFamilies.has(normalizeFontFamilyName(fm));
  });

  if (matchingEntries.length === 0) return '';

  const dedupedBlocks = new Set<string>();
  const resolvedBlocks = await Promise.all(
    matchingEntries.map(async ({ cssText, baseUrl }) => {
      const urlMatches = Array.from(cssText.matchAll(/url\((['"]?)([^)'"]+)\1\)/gi));
      let nextCss = cssText;
      for (const m of urlMatches) {
        const rawUrl = (m[2] || '').trim();
        if (!rawUrl || rawUrl.startsWith('data:') || rawUrl.startsWith('blob:')) continue;
        try {
          const absUrl = new URL(rawUrl, baseUrl).href;
          const dataUrl = await fetchFontAsDataUrlCached(absUrl);
          if (dataUrl) {
            nextCss = nextCss.split(m[0]).join(`url("${dataUrl}")`);
          }
        } catch {
          // keep original url if invalid
        }
      }
      return nextCss;
    })
  );

  for (const blk of resolvedBlocks) {
    if (blk.trim()) dedupedBlocks.add(blk.trim());
  }

  return Array.from(dedupedBlocks).join('\n');
}

const SKIP_FLOW_TAGS = new Set([
  'IMG',
  'SVG',
  'CANVAS',
  'VIDEO',
  'IFRAME',
  'INPUT',
  'SELECT',
  'TEXTAREA',
  'HR',
  'BR',
  'TABLE',
  'THEAD',
  'TBODY',
  'TFOOT',
  'TR',
  'COLGROUP',
  'COL',
  'OPTION',
  'OPTGROUP',
]);

const INLINE_TEXT_TAGS = new Set([
  'SPAN',
  'A',
  'STRONG',
  'B',
  'EM',
  'I',
  'U',
  'S',
  'SMALL',
  'LABEL',
  'MARK',
  'CODE',
  'BUTTON',
  'TIME',
  'ABBR',
]);

const AUTO_DIMENSION_KEYWORDS = new Set(['', 'auto', 'fit-content', 'max-content', 'min-content']);

function isExcludedByFilter(node: Node, filter?: (n: Node) => boolean): boolean {
  let curr: Node | null = node;
  while (curr) {
    if (filter && !filter(curr)) return true;
    curr = curr.parentNode;
  }
  return false;
}

/**
 * Prevents `modern-screenshot` from freezing computed subpixel `width`/`height` and
 * `inline-size`/`block-size` on auto-sized text, badges, flex items, and blocks.
 * Fixed containers (A4 sheets, icons, empty bars, explicit widths, truncated text) are preserved.
 */
function annotateFlowFixHints(rootEl: HTMLElement, filter?: (n: Node) => boolean): HTMLElement[] {
  const marked: HTMLElement[] = [];
  if (typeof window === 'undefined') return marked;

  const plans: Array<{ el: HTMLElement; token: string }> = [];
  const all = rootEl.querySelectorAll('*');

  for (let i = 0; i < all.length; i++) {
    const node = all[i];
    if (!(node instanceof HTMLElement)) continue;
    if (SKIP_FLOW_TAGS.has(node.tagName)) continue;
    if (isExcludedByFilter(node, filter)) continue;

    const cs = window.getComputedStyle(node);
    if (cs.display === 'none') continue;
    if (cs.writingMode && cs.writingMode.startsWith('vertical')) continue;

    const textTrim = (node.textContent || '').trim();
    const isEmptyVisual =
      (node.children.length === 0 && textTrim.length === 0) ||
      (Boolean(node.querySelector('svg, img, canvas')) && textTrim.length === 0);
    if (isEmptyVisual) continue;

    const inlineW = node.style.width.trim();
    const inlineH = node.style.height.trim();
    const hasExplicitInlineW = !AUTO_DIMENSION_KEYWORDS.has(inlineW);
    const hasExplicitInlineH = !AUTO_DIMENSION_KEYWORDS.has(inlineH);
    const cls = typeof node.className === 'string' ? node.className : '';
    const hasCssWidthClass = /(?:^|\s)(?:[a-z]+:)*(?:w-(?!auto\b|fit\b|min\b|max\b)\S+|min-w-\S+|max-w-\S+|receipt-a4-|verify-a4-|cert-)/.test(
      cls
    );
    const hasCssHeightClass = /(?:^|\s)(?:[a-z]+:)*(?:h-(?!auto\b|fit\b|min\b|max\b)\S+|min-h-\S+|max-h-\S+|receipt-a4-|verify-a4-|cert-)/.test(
      cls
    );
    const isTruncated =
      (cs.overflowX === 'hidden' || cs.overflow === 'hidden') && cs.textOverflow === 'ellipsis';
    const isProtectedNode =
      node.hasAttribute('data-receipt-field') ||
      cls.includes('receipt-a4-sheet') ||
      cls.includes('online-due-notice-card');
    const isPositioned = cs.position === 'absolute' || cs.position === 'fixed';
    const isTableCell = node.tagName === 'TD' || node.tagName === 'TH';

    const parentCs = node.parentElement ? window.getComputedStyle(node.parentElement) : null;
    const parentIsFlex = Boolean(parentCs && parentCs.display.includes('flex'));

    const isInlineDisplay =
      cs.display === 'inline' ||
      cs.display === 'inline-block' ||
      cs.display === 'inline-flex' ||
      cs.display === 'inline-grid';

    const releaseWidth =
      !hasExplicitInlineW &&
      !hasCssWidthClass &&
      !isTruncated &&
      !isProtectedNode &&
      !isTableCell &&
      (isInlineDisplay ||
        INLINE_TEXT_TAGS.has(node.tagName) ||
        (!isPositioned && parentIsFlex) ||
        (!isPositioned && !cls));

    const hasExplicitInlineMinH = Boolean(node.style.minHeight.trim());
    let heightMode = '';
    if (!hasExplicitInlineH && !hasCssHeightClass && !isTruncated && !isProtectedNode) {
      heightMode =
        cs.display === 'inline' || hasExplicitInlineMinH || cs.flexGrow !== '0'
          ? 'hs'
          : 'hm';
    }

    const flags: string[] = [];
    if (releaseWidth) flags.push('w');
    if (heightMode) flags.push(heightMode);
    if (cs.textOverflow === 'ellipsis') {
      flags.push('u');
    }
    if (cs.fontKerning === 'auto') flags.push('ka');
    flags.push('sl'); // Strip horizontal logical dimensions (inline-size / block-size)

    if (flags.length > 0) {
      plans.push({ el: node, token: flags.join('|') });
    }
  }

  for (let i = 0; i < plans.length; i++) {
    const { el, token } = plans[i];
    el.setAttribute(FLOW_HINT_ATTR, token);
    marked.push(el);
  }
  return marked;
}

function applyFlowFixesToClonedTree(clonedRoot: Node): void {
  if (!(clonedRoot instanceof Element)) return;
  const targets: Element[] = [];
  if (clonedRoot.hasAttribute(FLOW_HINT_ATTR)) {
    targets.push(clonedRoot);
  }
  clonedRoot.querySelectorAll(`[${FLOW_HINT_ATTR}]`).forEach((el) => targets.push(el));

  for (let i = 0; i < targets.length; i++) {
    const target = targets[i];
    const token = target.getAttribute(FLOW_HINT_ATTR) || '';
    target.removeAttribute(FLOW_HINT_ATTR);
    if (!(target instanceof HTMLElement)) continue;

    const flags = new Set(token.split('|'));
    if (flags.has('sl')) {
      target.style.removeProperty('inline-size');
      target.style.removeProperty('block-size');
      target.style.removeProperty('min-inline-size');
      target.style.removeProperty('max-inline-size');
      target.style.removeProperty('min-block-size');
      target.style.removeProperty('max-block-size');
    }
    if (flags.has('w')) {
      target.style.setProperty('width', 'auto');
    }
    if (flags.has('hs')) {
      target.style.removeProperty('height');
    } else if (flags.has('hm')) {
      const currentH = target.style.getPropertyValue('height').trim();
      const existingMinH = target.style.getPropertyValue('min-height').trim();
      if (
        currentH &&
        currentH !== 'auto' &&
        (!existingMinH || existingMinH === 'auto' || existingMinH === '0px')
      ) {
        target.style.setProperty('min-height', currentH);
      }
      target.style.setProperty('height', 'auto');
    }
    if (flags.has('ka')) {
      target.style.setProperty('font-kerning', 'auto');
    }
    if (flags.has('u')) {
      target.style.setProperty('white-space', 'normal');
      target.style.setProperty('overflow', 'visible');
      target.style.setProperty('overflow-x', 'visible');
      target.style.setProperty('overflow-y', 'visible');
      target.style.setProperty('text-overflow', 'clip');
      target.style.setProperty('word-break', 'break-word');
      target.style.setProperty('overflow-wrap', 'anywhere');
      target.style.setProperty('height', 'auto');
      target.style.setProperty('max-height', 'none');
    }
  }
}

function cleanupFlowFixHints(marked: HTMLElement[]): void {
  for (let i = 0; i < marked.length; i++) {
    marked[i].removeAttribute(FLOW_HINT_ATTR);
  }
}

function hasTransformedAncestor(el: HTMLElement): boolean {
  if (typeof window === 'undefined') return false;
  let curr: HTMLElement | null = el.parentElement;
  while (curr && curr !== document.documentElement) {
    const cs = window.getComputedStyle(curr);
    if ((cs.transform && cs.transform !== 'none') || ((cs as unknown as { zoom?: string }).zoom && (cs as unknown as { zoom?: string }).zoom !== '1')) {
      return true;
    }
    curr = curr.parentElement;
  }
  return false;
}

export interface CaptureDomElementOptions {
  scale?: number;
  backgroundColor?: string;
  filter?: (node: Node) => boolean;
  fetchFn?: (url: string) => Promise<string | false>;
  maximumCanvasSize?: number;
  timeout?: number;
  /** Temporarily expand narrow mobile containers to at least this width (px) during capture */
  expandToWidthPx?: number;
  /** Reveal full names/text clipped by ellipsis/overflow on mobile before measuring capture height (default true) */
  unclipTruncatedText?: boolean;
}

function unclipOverflowingTextForCapture(
  rootEl: HTMLElement,
  filter: (node: Node) => boolean,
  savedStyles: Array<{ el: HTMLElement; cssText: string }>
): void {
  if (typeof window === 'undefined') return;
  const touched = new Set<HTMLElement>();
  const remember = (node: HTMLElement) => {
    if (touched.has(node)) return;
    touched.add(node);
    savedStyles.push({ el: node, cssText: node.style.cssText });
  };

  // First release explicit capture-box containers (e.g. fixed-height name pills)
  rootEl.querySelectorAll('[data-full-text-capture-box="true"]').forEach((box) => {
    if (!(box instanceof HTMLElement)) return;
    if (isExcludedByFilter(box, filter)) return;
    remember(box);
    const curH = box.style.height;
    if (curH && !box.style.minHeight) {
      box.style.minHeight = curH;
    }
    box.style.height = 'auto';
    box.style.overflow = 'visible';
    box.style.paddingTop = box.style.paddingTop || '2px';
    box.style.paddingBottom = box.style.paddingBottom || '2px';
  });

  const candidates = rootEl.querySelectorAll('*');
  for (let i = 0; i < candidates.length; i++) {
    const node = candidates[i];
    if (!(node instanceof HTMLElement)) continue;
    if (node.hasAttribute('data-keep-ellipsis')) continue;
    if (SKIP_FLOW_TAGS.has(node.tagName)) continue;
    if (isExcludedByFilter(node, filter)) continue;

    const cs = window.getComputedStyle(node);
    if (cs.display === 'none') continue;
    const textTrim = (node.textContent || '').trim();
    if (!textTrim) continue;

    const cls = typeof node.className === 'string' ? node.className : '';
    const isProtectedCard = cls.includes('receipt-a4-') || cls.includes('verify-a4-');
    if (isProtectedCard) continue;

    const explicitlyMarked = node.hasAttribute('data-full-text-capture');
    const isEllipsisStyled = cs.textOverflow === 'ellipsis';
    const isClippedOverflow =
      (cs.overflowX === 'hidden' || cs.overflow === 'hidden' || cs.overflowX === 'clip') &&
      node.clientWidth > 0 &&
      node.scrollWidth > node.clientWidth + 2 &&
      node.querySelector('table') === null;

    if (!explicitlyMarked && !isEllipsisStyled && !isClippedOverflow) continue;

    if (node.closest('[data-full-text-capture="true"], [data-screenshot-nowrap="true"]')) {
      continue;
    }

    remember(node);
    node.style.whiteSpace = 'normal';
    node.style.overflow = 'visible';
    node.style.overflowX = 'visible';
    node.style.overflowY = 'visible';
    node.style.textOverflow = 'clip';
    node.style.wordBreak = 'break-word';
    node.style.overflowWrap = 'anywhere';
    node.style.height = 'auto';
    node.style.maxHeight = 'none';
    const lhNum = parseFloat(cs.lineHeight);
    const fsNum = parseFloat(cs.fontSize);
    if (Number.isFinite(fsNum) && (!Number.isFinite(lhNum) || lhNum < fsNum * 1.25)) {
      node.style.lineHeight = '1.35';
    }
  }
}

/**
 * Shared DOM-to-Canvas capture pipeline for all Screenshot & PNG export features.
 * Automatically embeds active web fonts (including cross-origin Google Fonts), prevents
 * subpixel logical-size freezing/wrapping, and preserves physical A4 / receipt coordinates.
 */
export async function captureDomElementAsCanvas(
  el: HTMLElement,
  options?: CaptureDomElementOptions
): Promise<{ canvas: HTMLCanvasElement; widthPx: number; heightPx: number }> {
  const restoredAncestors: Array<{
    node: HTMLElement;
    prevCssText: string;
    hadHiddenClass: boolean;
  }> = [];

  let cursor: HTMLElement | null = el;
  while (cursor) {
    if (cursor.classList.contains('report-card-hidden-screen')) {
      restoredAncestors.push({
        node: cursor,
        prevCssText: cursor.style.cssText,
        hadHiddenClass: true,
      });
      cursor.classList.remove('report-card-hidden-screen');
      cursor.style.position = 'fixed';
      cursor.style.left = '-25000px';
      cursor.style.top = '0';
      cursor.style.display = 'flex';
      cursor.style.pointerEvents = 'none';
      cursor.style.zIndex = '-1';
    }
    cursor = cursor.parentElement;
  }

  if (typeof document !== 'undefined' && 'fonts' in document) {
    try {
      await Promise.race([document.fonts.ready, sleep(2200)]);
    } catch {
      // ignore font wait errors
    }
  }
  await nextFrame();
  await waitForImagesInElement(el);

  const filterFn =
    options?.filter ||
    ((node: Node) => {
      if (
        node instanceof Element &&
        (node.classList.contains('no-print') || node.classList.contains('no-screenshot'))
      ) {
        return false;
      }
      return true;
    });

  let embeddedFontCss: string | undefined;
  try {
    embeddedFontCss = await collectEmbeddedFontCssForElement(el);
  } catch {
    embeddedFontCss = undefined;
  }

  const savedTempStyles: Array<{ el: HTMLElement; cssText: string }> = [];
  let markedHints: HTMLElement[] = [];
  try {
    const preRect = el.getBoundingClientRect();
    const currentW = Math.max(1, el.offsetWidth || Math.ceil(preRect.width));
    if (options?.expandToWidthPx && options.expandToWidthPx > currentW) {
      savedTempStyles.push({ el, cssText: el.style.cssText });
      el.style.width = `${options.expandToWidthPx}px`;
      el.style.minWidth = `${options.expandToWidthPx}px`;
      el.style.maxWidth = 'none';
      el.style.flexShrink = '0';

      // Release parent overflow clipping between el and body while capturing wider mobile posters
      let parentCursor: HTMLElement | null = el.parentElement;
      while (parentCursor && parentCursor !== document.body) {
        const pcs = window.getComputedStyle(parentCursor);
        if (pcs.overflowX === 'hidden' || pcs.overflow === 'hidden') {
          savedTempStyles.push({ el: parentCursor, cssText: parentCursor.style.cssText });
          parentCursor.style.overflowX = 'auto';
        }
        parentCursor = parentCursor.parentElement;
      }
      await nextFrame();
    }

    if (options?.unclipTruncatedText !== false) {
      unclipOverflowingTextForCapture(el, filterFn, savedTempStyles);
      await nextFrame();
    }

    const rect = el.getBoundingClientRect();
    const useCeilRect = !hasTransformedAncestor(el);
    const widthPx = useCeilRect
      ? Math.max(1, el.offsetWidth || 0, Math.ceil(rect.width))
      : Math.max(1, el.offsetWidth || Math.round(rect.width));
    const heightPx = useCeilRect
      ? Math.max(1, el.offsetHeight || 0, Math.ceil(rect.height))
      : Math.max(1, el.offsetHeight || Math.round(rect.height));

    const bgColor = options?.backgroundColor || resolveSheetBackground(el);
    const fetchFn = options?.fetchFn || createProxiedImageFetchFn(new Map<string, string>());
    markedHints = annotateFlowFixHints(el, filterFn);

    const canvas = await domToCanvas(el, {
      scale: options?.scale ?? 3,
      width: widthPx,
      height: heightPx,
      backgroundColor: bgColor,
      maximumCanvasSize: options?.maximumCanvasSize ?? 16384,
      timeout: options?.timeout ?? 25000,
      font: embeddedFontCss !== undefined ? { cssText: embeddedFontCss } : undefined,
      style: {
        transform: 'none',
        margin: '0',
      },
      filter: filterFn,
      fetchFn,
      onCloneNode: (cloned: Node) => {
        applyFlowFixesToClonedTree(cloned);
      },
    });

    return { canvas, widthPx, heightPx };
  } finally {
    cleanupFlowFixHints(markedHints);
    for (let i = savedTempStyles.length - 1; i >= 0; i--) {
      savedTempStyles[i].el.style.cssText = savedTempStyles[i].cssText;
    }
    for (let i = restoredAncestors.length - 1; i >= 0; i--) {
      const item = restoredAncestors[i];
      item.node.style.cssText = item.prevCssText;
      if (item.hadHiddenClass) {
        item.node.classList.add('report-card-hidden-screen');
      }
    }
  }
}

/**
 * Captures a single printable sheet/card using a shared proxied image cache.
 */
async function captureSingleSheetCanvas(
  el: HTMLElement,
  scale: ExportQualityScale,
  fetchFn: (url: string) => Promise<string | false>,
  unclipTruncatedText = true
): Promise<{ canvas: HTMLCanvasElement; widthPx: number; heightPx: number }> {
  return captureDomElementAsCanvas(el, {
    scale,
    fetchFn,
    unclipTruncatedText,
    filter: (node: Node) => {
      if (node instanceof Element && node.classList.contains('no-print')) {
        return false;
      }
      return true;
    },
  });
}

function sanitizeFileNameBase(raw: string): string {
  const cleaned = String(raw || 'print-document')
    .trim()
    .replace(/[\\/:*?"<>|]+/g, '-')
    .replace(/\s+/g, '-');
  return cleaned || 'print-document';
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/**
 * Captures a single printable card/sheet element as a high-resolution PNG and
 * copies it straight into the system clipboard (for instant Ctrl+V pasting into
 * Telegram/Messenger). Falls back cleanly to triggering a PNG download when the
 * browser restricts Clipboard image writes (e.g. non-HTTPS LAN origins).
 */
export async function copyPrintElementAsPngToClipboard(
  element: HTMLElement,
  options?: {
    scale?: ExportQualityScale;
    fallbackFileName?: string;
  }
): Promise<'copied' | 'downloaded'> {
  if (!element) {
    throw new Error('រកមិនឃើញទិន្នន័យរូបភាពសម្រាប់ Copy ទេ');
  }
  if (typeof document !== 'undefined' && 'fonts' in document) {
    try {
      await document.fonts.ready;
    } catch {
      // ignore font wait errors
    }
  }
  await nextFrame();

  const scale = options?.scale ?? 3;
  const fetchCache = new Map<string, string>();
  const fetchFn = createProxiedImageFetchFn(fetchCache);
  const { canvas } = await captureSingleSheetCanvas(element, scale, fetchFn);

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b: Blob | null) => (b ? resolve(b) : reject(new Error('បង្កើតរូបភាព PNG បរាជ័យ'))),
      'image/png',
      1
    );
  });

  const canWriteClipboard =
    typeof navigator !== 'undefined' &&
    Boolean(navigator.clipboard?.write) &&
    typeof window !== 'undefined' &&
    typeof window.ClipboardItem !== 'undefined';

  if (canWriteClipboard) {
    try {
      await navigator.clipboard.write([
        new window.ClipboardItem({ 'image/png': blob }),
      ]);
      return 'copied';
    } catch {
      // Fall through to PNG download fallback
    }
  }

  const base = sanitizeFileNameBase(options?.fallbackFileName || 'online-due-notice');
  triggerBlobDownload(blob, `${base}.png`);
  return 'downloaded';
}

/**
 * Collect printable sheet elements inside a modal/section container.
 */
export function collectPrintSheetElements(
  rootOrSelector: ParentNode | string | null | undefined,
  sheetSelector: string
): HTMLElement[] {
  if (typeof document === 'undefined' || !rootOrSelector) return [];
  const root =
    typeof rootOrSelector === 'string'
      ? document.querySelector(rootOrSelector)
      : rootOrSelector;
  if (!root) return [];
  return Array.from(root.querySelectorAll(sheetSelector)).filter(
    (node): node is HTMLElement => node instanceof HTMLElement
  );
}

export interface PrintExportParams {
  elements: HTMLElement[];
  fileNameBase: string;
  scale: ExportQualityScale;
  onProgress?: (current: number, total: number) => void;
}

export interface ExportWideBoardOptions {
  element: HTMLElement;
  fileNameBase: string;
  scale: ExportQualityScale;
  /**
   * Auto-fits capture width tightly to content (smaller & crisper on phones in Telegram/Messenger)
   * while expanding if a table genuinely needs more room so zero text or names get clipped.
   * Defaults to true.
   */
  compactAutoFit?: boolean;
  /** Lower bound width (px) when compactAutoFit is active */
  minWidthPx?: number;
  /** Target upper bound width (px) for compact phone-friendly posters (expanded if table scrollWidth exceeds it) */
  maxWidthPx?: number;
}

/**
 * Exports a potentially horizontally-scrollable report board element (e.g. ScreenshotReportBoard,
 * AttendanceReportBoard) as a crisp, tightly Auto-Fit PNG at scale x2..x5 — keeping text big and
 * readable on phone screens while guaranteeing no columns or Khmer names get clipped.
 */
export async function exportWideBoardAsPng({
  element,
  fileNameBase,
  scale,
  compactAutoFit = true,
  minWidthPx = 460,
  maxWidthPx = 920,
}: ExportWideBoardOptions): Promise<void> {
  if (!element || typeof document === 'undefined') return;
  const safeBase = sanitizeFileNameBase(fileNameBase);
  const fetchFn = createProxiedImageFetchFn(new Map<string, string>());

  const savedStyles: Array<{ el: HTMLElement; cssText: string }> = [];
  const touched = new Set<HTMLElement>();
  const remember = (node: HTMLElement) => {
    if (touched.has(node)) return;
    touched.add(node);
    savedStyles.push({ el: node, cssText: node.style.cssText });
  };
  const hadCompactAttr = element.hasAttribute('data-bsis-screenshot-compact');
  const isMobileViewport = window.innerWidth < 768;

  document.body.classList.add('exporting-print-sheets');
  try {
    if (document.fonts?.ready) {
      await Promise.race([document.fonts.ready, sleep(1500)]);
    }

    if (!isMobileViewport) {
      // DESKTOP: Screenshot exactly what is displayed on screen (WYSIWYG).
      // Only release horizontal scroll clipping if an inner table genuinely overflows its box.
      const currentWidth = Math.max(
        1,
        element.offsetWidth || Math.round(element.getBoundingClientRect().width)
      );
      const scrollWrappers = Array.from(element.querySelectorAll('div')).filter((div) => {
        const ovx = window.getComputedStyle(div).overflowX;
        return ovx === 'auto' || ovx === 'scroll';
      });
      const innerTables = Array.from(element.querySelectorAll('table'));
      const maxOverflowTableW = innerTables.reduce((max, tbl) => {
        return Math.max(max, tbl.scrollWidth);
      }, 0);

      if (maxOverflowTableW > currentWidth + 2) {
        for (const wrap of scrollWrappers) {
          remember(wrap);
          wrap.scrollLeft = 0;
          wrap.style.overflowX = 'visible';
        }
        remember(element);
        element.style.maxWidth = 'none';
        element.style.width = `${Math.ceil(maxOverflowTableW + 24)}px`;
        element.style.minWidth = `${Math.ceil(maxOverflowTableW + 24)}px`;
        await nextFrame();
      }

      await waitForImagesInElement(element);
      const { canvas } = await captureSingleSheetCanvas(element, scale, fetchFn, false);
      try {
        const blob = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob((b) => resolve(b), 'image/png')
        );
        if (!blob) {
          throw new Error('Failed to encode PNG image');
        }
        triggerBlobDownload(blob, `${safeBase}-${scale}x.png`);
      } finally {
        canvas.width = 0;
        canvas.height = 0;
      }
      return;
    }

    // MOBILE: Expand the board wide FIRST (with nowrap names/headers and unclipped ancestors)
    // so zero characters, Khmer names, or table columns get clipped or wrapped awkwardly.
    if (compactAutoFit) {
      element.setAttribute('data-bsis-screenshot-compact', 'true');
    }

    // Release inner horizontal scroll wrappers so tables report their true natural single-line width
    const scrollWrappers = Array.from(element.querySelectorAll('div')).filter((div) => {
      const ovx = window.getComputedStyle(div).overflowX;
      return ovx === 'auto' || ovx === 'scroll' || ovx === 'hidden';
    });
    for (const wrap of scrollWrappers) {
      remember(wrap);
      wrap.scrollLeft = 0;
      wrap.style.overflow = 'visible';
      wrap.style.overflowX = 'visible';
      wrap.style.width = 'auto';
      wrap.style.maxWidth = 'none';
    }

    // Release ancestor overflow & width constraints between element and body so mobile viewports
    // never clip wide tables while measuring or rendering the PNG.
    let ancestor: HTMLElement | null = element.parentElement;
    while (ancestor && ancestor !== document.body) {
      const acs = window.getComputedStyle(ancestor);
      if (
        acs.overflowX === 'hidden' ||
        acs.overflowX === 'auto' ||
        acs.overflowX === 'scroll' ||
        acs.overflow === 'hidden'
      ) {
        remember(ancestor);
        ancestor.scrollLeft = 0;
        ancestor.style.overflowX = 'visible';
        ancestor.style.maxWidth = 'none';
      }
      ancestor = ancestor.parentElement;
    }

    remember(element);
    element.style.maxWidth = 'none';
    element.style.overflow = 'visible';
    element.style.flexShrink = '0';

    // Open wide at desktop width first before measuring final table width
    const openWideBase = Math.max(minWidthPx, Math.min(maxWidthPx, 1080));
    element.style.width = `${openWideBase}px`;
    element.style.minWidth = `${openWideBase}px`;
    await nextFrame();

    const innerTables = Array.from(element.querySelectorAll('table'));
    const maxTableWidth = innerTables.reduce((max, tbl) => {
      const rectW = Math.ceil(tbl.getBoundingClientRect().width);
      return Math.max(max, tbl.scrollWidth, rectW);
    }, 0);

    let targetWidth = openWideBase;
    if (maxTableWidth > 0) {
      targetWidth = Math.max(minWidthPx, maxTableWidth + 28);
    } else {
      targetWidth = Math.max(openWideBase, element.scrollWidth);
    }

    element.style.width = `${Math.ceil(targetWidth)}px`;
    element.style.minWidth = `${Math.ceil(targetWidth)}px`;
    await nextFrame();

    // Safety re-check after final width layout (handles nested padding/border rounding)
    const recheckTableW = innerTables.reduce((max, tbl) => {
      const rectW = Math.ceil(tbl.getBoundingClientRect().width);
      return Math.max(max, tbl.scrollWidth, rectW);
    }, 0);
    if (recheckTableW > targetWidth - 8) {
      const expanded = Math.ceil(recheckTableW + 28);
      element.style.width = `${expanded}px`;
      element.style.minWidth = `${expanded}px`;
      await nextFrame();
    }

    await waitForImagesInElement(element);
    const { canvas } = await captureSingleSheetCanvas(element, scale, fetchFn, false);
    try {
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), 'image/png')
      );
      if (!blob) {
        throw new Error('Failed to encode PNG image');
      }
      triggerBlobDownload(blob, `${safeBase}-${scale}x.png`);
    } finally {
      canvas.width = 0;
      canvas.height = 0;
    }
  } finally {
    if (!hadCompactAttr) {
      element.removeAttribute('data-bsis-screenshot-compact');
    }
    for (let i = savedStyles.length - 1; i >= 0; i--) {
      savedStyles[i].el.style.cssText = savedStyles[i].cssText;
    }
    document.body.classList.remove('exporting-print-sheets');
  }
}

/**
 * Exports all selected/rendered print sheets as high-DPI PNG image(s).
 */
export async function exportPrintSheetsAsPng({
  elements,
  fileNameBase,
  scale,
  onProgress,
}: PrintExportParams): Promise<void> {
  if (elements.length === 0 || typeof document === 'undefined') return;
  const safeBase = sanitizeFileNameBase(fileNameBase);
  const fetchFn = createProxiedImageFetchFn(new Map<string, string>());

  document.body.classList.add('exporting-print-sheets');
  try {
    if (document.fonts?.ready) {
      await Promise.race([document.fonts.ready, sleep(1500)]);
    }

    for (let i = 0; i < elements.length; i++) {
      onProgress?.(i + 1, elements.length);
      const { canvas } = await captureSingleSheetCanvas(elements[i], scale, fetchFn);
      try {
        const blob = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob((b) => resolve(b), 'image/png')
        );
        if (!blob) {
          throw new Error('Failed to encode PNG image');
        }
        const suffix = elements.length > 1 ? `-page-${i + 1}` : '';
        triggerBlobDownload(blob, `${safeBase}-${scale}x${suffix}.png`);
      } finally {
        canvas.width = 0;
        canvas.height = 0;
      }
      if (i < elements.length - 1) {
        await sleep(220);
      }
    }
  } finally {
    document.body.classList.remove('exporting-print-sheets');
  }
}

const KHMER_AND_LATIN_GOOGLE_FONTS_HREF =
  'https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800;900&family=Playfair+Display:wght@400;600;700&family=Cinzel:wght@500;600;700&family=Roboto:wght@300;400;500;700&family=Open+Sans:wght@300;400;500;700&family=Angkor&family=Battambang:wght@100;300;400;700;900&family=Bayon&family=Bokor&family=Chenla&family=Content:wght@400;700&family=Dangrek&family=Fasthand&family=Freehand&family=Hanuman:wght@100;300;400;700;900&family=Kantumruy+Pro:wght@100;300;400;500;600;700&family=Kdam+Thmor+Pro&family=Khmer&family=Koh+Santepheap:wght@100;300;400;700;900&family=Konkhmer+Sleokchher&family=Koulen&family=Metal&family=Moul&family=Moulpali&family=Nokora:wght@100;300;400;700;900&family=Noto+Sans+Khmer:wght@100;300;400;500;600;700;900&family=Noto+Serif+Khmer:wght@100;300;400;500;600;700;900&family=Odor+Mean+Chey&family=Preahvihear&family=Siemreap&family=Suwannaphum:wght@100;300;400;700;900&family=Taprom&display=swap';

function escapeHtmlAttr(val: string): string {
  return val
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function measureSheetPhysicalSize(el: HTMLElement): { widthCss: string; heightCss: string } {
  const inlineW = (el.style.width || '').trim();
  const inlineH = (el.style.height || '').trim();
  const physicalUnitRe = /^\d+(?:\.\d+)?(cm|mm|in|pt)$/i;
  if (physicalUnitRe.test(inlineW) && physicalUnitRe.test(inlineH)) {
    return { widthCss: inlineW, heightCss: inlineH };
  }

  // Temporarily reveal if hidden inside single-page preview wrapper
  const restored: Array<{ node: HTMLElement; prevCss: string }> = [];
  let cursor: HTMLElement | null = el;
  while (cursor) {
    if (cursor.classList.contains('report-card-hidden-screen')) {
      restored.push({ node: cursor, prevCss: cursor.style.cssText });
      cursor.classList.remove('report-card-hidden-screen');
      cursor.style.position = 'fixed';
      cursor.style.left = '-25000px';
      cursor.style.top = '0';
      cursor.style.display = 'flex';
    }
    cursor = cursor.parentElement;
  }

  try {
    const pxToMm = 25.4 / 96;
    const widthPx = Math.max(1, el.offsetWidth || Math.round(el.getBoundingClientRect().width));
    const heightPx = Math.max(1, el.offsetHeight || Math.round(el.getBoundingClientRect().height));
    return {
      widthCss: `${(widthPx * pxToMm).toFixed(2)}mm`,
      heightCss: `${(heightPx * pxToMm).toFixed(2)}mm`,
    };
  } finally {
    for (let i = restored.length - 1; i >= 0; i--) {
      restored[i].node.style.cssText = restored[i].prevCss;
      restored[i].node.classList.add('report-card-hidden-screen');
    }
  }
}

function collectAncestorPrintScope(el: HTMLElement): {
  scopeClasses: string[];
  cssVars: Record<string, string>;
} {
  const scopeClasses = new Set<string>();
  const cssVars: Record<string, string> = {};
  const chain: HTMLElement[] = [];

  let curr = el.parentElement;
  while (curr && curr !== document.body && curr !== document.documentElement) {
    chain.push(curr);
    curr = curr.parentElement;
  }

  // Walk outer -> inner so closer ancestors override outer ones
  for (let i = chain.length - 1; i >= 0; i--) {
    const node = chain[i];
    node.classList.forEach((cls) => {
      if (cls.startsWith('print-')) scopeClasses.add(cls);
    });
    for (let j = 0; j < node.style.length; j++) {
      const prop = node.style[j];
      if (prop.startsWith('--')) {
        cssVars[prop] = node.style.getPropertyValue(prop);
      }
    }
  }

  return { scopeClasses: Array.from(scopeClasses), cssVars };
}

async function resolveImageUrlForPdf(
  src: string,
  fetchFn: (url: string) => Promise<string | false>
): Promise<string> {
  if (!src || src.startsWith('data:')) return src;
  if (src.startsWith('blob:')) {
    try {
      const res = await fetch(src);
      if (res.ok) return await blobToDataUrl(await res.blob());
    } catch {
      return src;
    }
  }
  try {
    const absUrl = new URL(src, window.location.href).href;
    const proxied = await fetchFn(absUrl);
    if (proxied) return proxied;
    // Inline same-origin local assets (e.g. /bsis_logo.png) so isolated PDF renderer always loads them cleanly
    const parsed = new URL(absUrl);
    if (parsed.origin === window.location.origin) {
      const res = await fetch(absUrl);
      if (res.ok) {
        const blob = await res.blob();
        if (blob.size <= 3 * 1024 * 1024) {
          return await blobToDataUrl(blob);
        }
      }
    }
    return absUrl;
  } catch {
    return src;
  }
}

/**
 * Builds a complete standalone vector HTML document containing the exact original DOM
 * text, Khmer Google Fonts, SVG/CSS elements, and per-sheet physical `@page` dimensions.
 * Produces real selectable/searchable text PDFs (never rasterized image-in-PDF).
 */
async function buildVectorPdfHtmlDocument(
  elements: HTMLElement[],
  title: string,
  onProgress?: (current: number, total: number) => void
): Promise<string> {
  const fetchFn = createProxiedImageFetchFn(new Map<string, string>());

  // Collect stylesheets & inline style blocks from current page
  const styleTags: string[] = [
    `<link rel="stylesheet" href="${KHMER_AND_LATIN_GOOGLE_FONTS_HREF}" />`,
  ];
  const seenHrefs = new Set<string>([KHMER_AND_LATIN_GOOGLE_FONTS_HREF]);

  Array.from(document.querySelectorAll('link[rel="stylesheet"]')).forEach((link) => {
    const href = (link as HTMLLinkElement).href;
    if (href && !seenHrefs.has(href)) {
      seenHrefs.add(href);
      styleTags.push(`<link rel="stylesheet" href="${escapeHtmlAttr(href)}" />`);
    }
  });

  Array.from(document.querySelectorAll('style')).forEach((styleEl) => {
    const rawCss = styleEl.textContent || '';
    if (!rawCss.trim()) return;
    // Strip global @page overrides so per-sheet physical @page sizes take exact precedence
    const cleanedCss = rawCss.replace(/@page\s*\{[^}]*\}/gi, '');
    styleTags.push(`<style>${cleanedCss}</style>`);
  });

  const pageCssRules: string[] = [];
  const pageHtmlParts: string[] = [];

  for (let i = 0; i < elements.length; i++) {
    onProgress?.(i + 1, elements.length);
    const original = elements[i];
    const { widthCss, heightCss } = measureSheetPhysicalSize(original);
    const { scopeClasses, cssVars } = collectAncestorPrintScope(original);

    const clone = original.cloneNode(true) as HTMLElement;
    clone.querySelectorAll('.no-print').forEach((n) => n.remove());

    // Apply per-character language spans on cloned print sheet when per-language typography is active
    if (
      clone.classList.contains('print-ov-lang-typo') ||
      scopeClasses.includes('print-ov-lang-typo') ||
      clone.querySelector('.print-ov-lang-typo')
    ) {
      tagLangSpansInRoot(clone);
    }

    // Normalize preview-only inline styles without altering internal element layout
    clone.style.transform = 'none';
    clone.style.margin = '0';
    clone.style.boxShadow = 'none';
    clone.style.borderRadius = '0';

    // Convert any nested <canvas> into crisp image if present
    const origCanvases = Array.from(original.querySelectorAll('canvas'));
    const cloneCanvases = Array.from(clone.querySelectorAll('canvas'));
    cloneCanvases.forEach((cClone, idx) => {
      const cOrig = origCanvases[idx];
      if (!cOrig) return;
      try {
        const img = document.createElement('img');
        img.src = cOrig.toDataURL('image/png');
        img.style.cssText = cClone.style.cssText;
        img.className = cClone.className;
        cClone.replaceWith(img);
      } catch {
        // ignore tainted canvas
      }
    });

    // Ensure every <img> resolves reliably inside headless Chromium & iframe
    const imgs = Array.from(clone.querySelectorAll('img'));
    await Promise.all(
      imgs.map(async (img) => {
        const rawSrc = img.getAttribute('src') || img.src;
        if (!rawSrc) return;
        const resolved = await resolveImageUrlForPdf(rawSrc, fetchFn);
        img.setAttribute('src', resolved);
        img.removeAttribute('loading');
      })
    );

    const pageName = `vector_sheet_${i}`;
    pageCssRules.push(
      `@page ${pageName} { size: ${widthCss} ${heightCss}; margin: 0; }`,
      `.vector-pdf-page-${i} { page: ${pageName}; width: ${widthCss}; height: ${heightCss}; }`
    );

    const varStyleStr = Object.entries(cssVars)
      .map(([k, v]) => `${k}: ${v}`)
      .join('; ');
    const wrapperClasses = ['vector-pdf-page', `vector-pdf-page-${i}`, ...scopeClasses].join(' ');
    const styleAttr = varStyleStr ? ` style="${escapeHtmlAttr(varStyleStr)}"` : '';

    pageHtmlParts.push(
      `<div class="${escapeHtmlAttr(wrapperClasses)}"${styleAttr}>${clone.outerHTML}</div>`
    );
  }

  const baseHref = typeof window !== 'undefined' ? `${window.location.origin}/` : '/';

  return `<!DOCTYPE html>
<html lang="km">
<head>
  <meta charset="utf-8" />
  <base href="${escapeHtmlAttr(baseHref)}" />
  <title>${escapeHtmlAttr(title)}</title>
  ${styleTags.join('\n  ')}
  <style>
    @page {
      margin: 0;
    }
    html, body {
      margin: 0 !important;
      padding: 0 !important;
      background: #ffffff !important;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
      color-adjust: exact !important;
      overflow: visible !important;
    }
    .no-print {
      display: none !important;
    }
    .vector-pdf-page {
      position: relative;
      margin: 0 !important;
      padding: 0 !important;
      overflow: hidden !important;
      background: #ffffff;
      page-break-inside: avoid !important;
      break-inside: avoid !important;
      page-break-after: always !important;
      break-after: page !important;
    }
    .vector-pdf-page:last-child {
      page-break-after: auto !important;
      break-after: auto !important;
    }
    ${pageCssRules.join('\n    ')}
  </style>
</head>
<body>
  ${pageHtmlParts.join('\n  ')}
</body>
</html>`;
}

/**
 * Fallback native vector PDF print via an isolated hidden iframe.
 * Uses the browser's built-in Skia/CoreGraphics vector PDF engine so saved PDFs
 * always contain real selectable Khmer text and vector elements (never raster images).
 */
async function openVectorPrintToPdfIframe(html: string, title: string): Promise<void> {
  return new Promise<void>((resolve) => {
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.style.visibility = 'hidden';
    document.body.appendChild(iframe);

    const prevDocTitle = document.title;
    let cleanedUp = false;
    const cleanup = () => {
      if (cleanedUp) return;
      cleanedUp = true;
      document.title = prevDocTitle;
      window.setTimeout(() => {
        iframe.remove();
      }, 300);
      resolve();
    };

    iframe.onload = async () => {
      try {
        const win = iframe.contentWindow;
        const doc = iframe.contentDocument;
        if (!win || !doc) {
          cleanup();
          return;
        }
        if ((doc as any).fonts?.ready) {
          await Promise.race([(doc as any).fonts.ready, sleep(2200)]);
        }
        await waitForImagesInElement(doc.body);
        await sleep(120);

        document.title = title;
        win.addEventListener('afterprint', cleanup, { once: true });
        win.focus();
        win.print();
        // Safety fallback cleanup in case browser doesn't emit afterprint on iframe
        window.setTimeout(cleanup, 60000);
      } catch {
        cleanup();
      }
    };

    const doc = iframe.contentDocument;
    if (!doc) {
      cleanup();
      return;
    }
    doc.open();
    doc.write(html);
    doc.close();
  });
}

/**
 * Exports all selected/rendered print sheets into a real Vector/Text PDF
 * (preserving real selectable Khmer text, fonts, tables, borders, and original elements —
 * NEVER rasterizing pages into images).
 */
export async function exportPrintSheetsAsPdf({
  elements,
  fileNameBase,
  onProgress,
}: PrintExportParams): Promise<void> {
  if (elements.length === 0 || typeof document === 'undefined') return;
  const safeBase = sanitizeFileNameBase(fileNameBase);

  document.body.classList.add('exporting-print-sheets');
  try {
    if (document.fonts?.ready) {
      await Promise.race([document.fonts.ready, sleep(1500)]);
    }

    const standaloneHtml = await buildVectorPdfHtmlDocument(elements, safeBase, onProgress);

    // 1. Try server-side Chromium Vector PDF engine for direct one-click .pdf download
    try {
      const res = await fetch('/api/export-pdf', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ html: standaloneHtml, fileName: safeBase }),
      });

      if (res.ok && (res.headers.get('content-type') || '').includes('application/pdf')) {
        const pdfBlob = await res.blob();
        if (pdfBlob.size > 200) {
          triggerBlobDownload(pdfBlob, `${safeBase}.pdf`);
          return;
        }
      }
    } catch {
      // Fallback cleanly to browser native vector PDF print engine below
    }

    // 2. Fallback: native browser vector PDF engine (Save as PDF with real selectable text)
    await openVectorPrintToPdfIframe(standaloneHtml, safeBase);
  } finally {
    document.body.classList.remove('exporting-print-sheets');
  }
}

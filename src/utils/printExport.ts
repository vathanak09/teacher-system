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

/**
 * Temporarily reveals any `.report-card-hidden-screen` ancestor off-screen
 * (when single-page preview is active) and clears preview zoom transform
 * before capturing an unscaled 1:1 DOM sheet at the requested pixel scale.
 */
async function captureSingleSheetCanvas(
  el: HTMLElement,
  scale: ExportQualityScale,
  fetchFn: (url: string) => Promise<string | false>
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

  // Wait for layout & images if element was previously display:none
  if (restoredAncestors.length > 0) {
    await nextFrame();
    await waitForImagesInElement(el);
  }

  try {
    const widthPx = Math.max(1, el.offsetWidth || Math.round(el.getBoundingClientRect().width));
    const heightPx = Math.max(1, el.offsetHeight || Math.round(el.getBoundingClientRect().height));
    const bgColor = resolveSheetBackground(el);

    const canvas = await domToCanvas(el, {
      scale,
      width: widthPx,
      height: heightPx,
      backgroundColor: bgColor,
      maximumCanvasSize: 16384,
      timeout: 25000,
      style: {
        transform: 'none',
        margin: '0',
      },
      filter: (node: Node) => {
        if (node instanceof Element && node.classList.contains('no-print')) {
          return false;
        }
        return true;
      },
      fetchFn,
    });

    return { canvas, widthPx, heightPx };
  } finally {
    for (let i = restoredAncestors.length - 1; i >= 0; i--) {
      const item = restoredAncestors[i];
      item.node.style.cssText = item.prevCssText;
      if (item.hadHiddenClass) {
        item.node.classList.add('report-card-hidden-screen');
      }
    }
  }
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

/**
 * Exports a potentially horizontally-scrollable report board element (e.g. ScreenshotReportBoard)
 * as a single high-resolution PNG at scale x2..x5 without clipping wide tables on mobile screens.
 */
export async function exportWideBoardAsPng({
  element,
  fileNameBase,
  scale,
}: {
  element: HTMLElement;
  fileNameBase: string;
  scale: ExportQualityScale;
}): Promise<void> {
  if (!element || typeof document === 'undefined') return;
  const safeBase = sanitizeFileNameBase(fileNameBase);
  const fetchFn = createProxiedImageFetchFn(new Map<string, string>());

  const savedStyles: Array<{ el: HTMLElement; cssText: string }> = [];
  const remember = (node: HTMLElement) => {
    savedStyles.push({ el: node, cssText: node.style.cssText });
  };

  document.body.classList.add('exporting-print-sheets');
  try {
    if (document.fonts?.ready) {
      await Promise.race([document.fonts.ready, sleep(1500)]);
    }

    // Measure full natural width of any inner wide table so mobile viewports never clip columns
    const innerTables = Array.from(element.querySelectorAll('table'));
    const maxTableWidth = innerTables.reduce((max, tbl) => Math.max(max, tbl.scrollWidth), 0);
    const currentWidth = Math.max(1, element.offsetWidth || Math.round(element.getBoundingClientRect().width));
    const targetWidth = maxTableWidth > currentWidth ? maxTableWidth + 24 : currentWidth;

    if (targetWidth > currentWidth) {
      remember(element);
      element.style.width = `${targetWidth}px`;
      element.style.maxWidth = 'none';
      element.style.overflow = 'visible';

      const scrollWrappers = Array.from(element.querySelectorAll('div')).filter((div) => {
        const ovx = window.getComputedStyle(div).overflowX;
        return ovx === 'auto' || ovx === 'scroll';
      });
      for (const wrap of scrollWrappers) {
        remember(wrap);
        wrap.style.overflow = 'visible';
        wrap.style.width = 'auto';
      }
      await nextFrame();
    }

    await waitForImagesInElement(element);
    const { canvas } = await captureSingleSheetCanvas(element, scale, fetchFn);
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

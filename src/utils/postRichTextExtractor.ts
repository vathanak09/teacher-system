"use client";

export const QUILL_FONT_MAP: Record<string, string> = {
  'sans-serif': "'Kantumruy Pro', 'Inter', sans-serif",
  battambang: "'Battambang', sans-serif",
  'kantumruy-pro': "'Kantumruy Pro', sans-serif",
  moul: "'Moul', cursive",
  suwannaphum: "'Suwannaphum', serif",
  hanuman: "'Hanuman', serif",
  chenla: "'Chenla', sans-serif",
  fasthand: "'Fasthand', cursive",
  inter: "'Inter', sans-serif",
  roboto: "'Roboto', sans-serif",
  'lxgw-wenkai': "'LXGW WenKai Screen', 'LXGW WenKai', 'LXGW WenKai TC', sans-serif",
  'toneoz-pinyin-wenkai': "'ToneOZ-Pinyin-WenKai-Regular', 'ToneOZ-Pinyin-WenKai', 'LXGW WenKai Screen', sans-serif",
};

const SKIP_TAGS = new Set([
  'SCRIPT', 'STYLE', 'NOSCRIPT', 'META', 'LINK', 'HEAD', 'TITLE',
  'BUTTON', 'INPUT', 'SELECT', 'TEXTAREA', 'OPTION', 'FORM', 'IFRAME',
  'AUDIO', 'VIDEO', 'CANVAS', 'SVG', 'PATH', 'NAV', 'DIALOG', 'IMG', 'HR',
]);

const BLOCK_TAGS = new Set([
  'P', 'DIV', 'SECTION', 'ARTICLE', 'MAIN', 'HEADER', 'FOOTER', 'ASIDE',
  'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'BLOCKQUOTE', 'PRE', 'UL', 'OL', 'LI',
  'TABLE', 'THEAD', 'TBODY', 'TFOOT', 'TR', 'FIGURE', 'FIGCAPTION', 'DT', 'DD',
]);

interface CharFormat {
  fontFamily: string;
  color: string;
  bold: boolean;
  italic: boolean;
  underline: boolean;
}

const DEFAULT_CHAR_FORMAT: CharFormat = {
  fontFamily: '',
  color: '',
  bold: false,
  italic: false,
  underline: false,
};

function parseRgb(raw: string): [number, number, number, number] | null {
  const m = raw.match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)/i);
  if (!m) return null;
  return [
    Number(m[1]),
    Number(m[2]),
    Number(m[3]),
    m[4] !== undefined ? Number(m[4]) : 1,
  ];
}

function normalizeReadableTextColor(raw: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed || trimmed === 'inherit' || trimmed === 'initial' || trimmed === 'currentcolor') {
    return '';
  }
  const rgb = parseRgb(trimmed);
  if (rgb) {
    if (rgb[3] < 0.2) return '';
    // Default near-black slate text does not need redundant inline color
    if (rgb[0] <= 35 && rgb[1] <= 42 && rgb[2] <= 58) return '';
    // Near-white text (from dark web banners/cards) would be invisible on white print paper
    if (rgb[0] >= 225 && rgb[1] >= 225 && rgb[2] >= 225) return '';
    return `rgb(${Math.round(rgb[0])}, ${Math.round(rgb[1])}, ${Math.round(rgb[2])})`;
  }
  // Hex colors (from static HTML / Quill inline styles)
  const lower = trimmed.toLowerCase();
  if (
    lower === '#fff' ||
    lower === '#ffffff' ||
    lower === '#f8fafc' ||
    lower === '#f1f5f9' ||
    lower === 'white' ||
    lower === '#000' ||
    lower === '#000000' ||
    lower === '#0f172a' ||
    lower === '#1e293b' ||
    lower === 'black'
  ) {
    return '';
  }
  return trimmed;
}

function normalizeFontFamily(raw: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed || trimmed === 'inherit' || trimmed === 'initial') return '';
  return trimmed;
}

function readQuillFontClass(el: HTMLElement): string {
  for (const cls of Array.from(el.classList)) {
    if (cls.startsWith('ql-font-')) {
      const key = cls.slice('ql-font-'.length);
      if (QUILL_FONT_MAP[key]) return QUILL_FONT_MAP[key];
    }
  }
  return '';
}

function resolveElementCharFormat(
  el: HTMLElement,
  win: Window | null,
  inherited: CharFormat
): CharFormat {
  const tag = el.tagName.toUpperCase();
  const next: CharFormat = { ...inherited };

  // Semantic tags
  if (tag === 'STRONG' || tag === 'B' || tag === 'TH' || /^H[1-6]$/.test(tag)) {
    next.bold = true;
  }
  if (tag === 'EM' || tag === 'I') {
    next.italic = true;
  }
  if (tag === 'U') {
    next.underline = true;
  }

  // Quill font class support
  const quillFont = readQuillFontClass(el);
  if (quillFont) next.fontFamily = quillFont;

  if (win) {
    const cs = win.getComputedStyle(el);
    const fwNum = Number(cs.fontWeight);
    if (cs.fontWeight === 'bold' || (Number.isFinite(fwNum) && fwNum >= 600)) {
      next.bold = true;
    } else if (el.style.fontWeight && (el.style.fontWeight === 'normal' || Number(el.style.fontWeight) < 600)) {
      next.bold = false;
    }

    if (cs.fontStyle === 'italic' || cs.fontStyle === 'oblique') {
      next.italic = true;
    } else if (el.style.fontStyle === 'normal') {
      next.italic = false;
    }

    const tdl = (cs.textDecorationLine || '').toLowerCase();
    if (tdl.includes('underline')) {
      next.underline = true;
    } else if (el.style.textDecorationLine === 'none' || el.style.textDecoration === 'none') {
      next.underline = false;
    }

    const ff = normalizeFontFamily(cs.fontFamily);
    if (ff) next.fontFamily = ff;

    const color = normalizeReadableTextColor(cs.color);
    if (color) {
      next.color = color;
    } else if (el.style.color) {
      next.color = '';
    }
  } else {
    // Static HTML parsing (no computed style window)
    const s = el.style;
    if (s.fontWeight) {
      const fwNum = Number(s.fontWeight);
      if (s.fontWeight === 'bold' || (Number.isFinite(fwNum) && fwNum >= 600)) {
        next.bold = true;
      } else if (s.fontWeight === 'normal' || (Number.isFinite(fwNum) && fwNum < 600)) {
        next.bold = false;
      }
    }
    if (s.fontStyle) {
      if (s.fontStyle === 'italic' || s.fontStyle === 'oblique') next.italic = true;
      else if (s.fontStyle === 'normal') next.italic = false;
    }
    const dec = (s.textDecorationLine || s.textDecoration || '').toLowerCase();
    if (dec.includes('underline')) next.underline = true;
    else if (dec === 'none') next.underline = false;

    const ff = normalizeFontFamily(s.fontFamily);
    if (ff) next.fontFamily = ff;

    if (s.color) {
      next.color = normalizeReadableTextColor(s.color);
    }
  }

  return next;
}

interface FormattedRun {
  text: string;
  fmt: CharFormat;
}

function sameFormat(a: CharFormat, b: CharFormat): boolean {
  return (
    a.fontFamily === b.fontFamily &&
    a.color === b.color &&
    a.bold === b.bold &&
    a.italic === b.italic &&
    a.underline === b.underline
  );
}

/**
 * Walks any DOM tree and extracts ONLY clean paragraphs of pure text runs carrying
 * ONLY character-level formatting: fontFamily, color, bold, italic, underline.
 * Strips tables, inline boxes/borders, font-size, and background highlights completely.
 */
function extractParagraphRuns(root: HTMLElement, win: Window | null): FormattedRun[][] {
  const paragraphs: FormattedRun[][] = [];
  let currentLine: FormattedRun[] = [];

  const flushLine = () => {
    // Trim leading/trailing whitespace on the line
    while (currentLine.length > 0 && currentLine[0].text.trim() === '') {
      currentLine.shift();
    }
    while (currentLine.length > 0 && currentLine[currentLine.length - 1].text.trim() === '') {
      currentLine.pop();
    }
    if (currentLine.length > 0) {
      currentLine[0] = { ...currentLine[0], text: currentLine[0].text.replace(/^\s+/, '') };
      const lastIdx = currentLine.length - 1;
      currentLine[lastIdx] = {
        ...currentLine[lastIdx],
        text: currentLine[lastIdx].text.replace(/\s+$/, ''),
      };
      if (currentLine.some((r) => r.text.length > 0)) {
        paragraphs.push(currentLine);
      }
    }
    currentLine = [];
  };

  const pushText = (rawText: string, fmt: CharFormat) => {
    const normalized = rawText.replace(/\u00a0/g, ' ').replace(/[ \t\r\n]+/g, ' ');
    if (!normalized) return;
    if (normalized === ' ' && currentLine.length === 0) return;

    const prev = currentLine[currentLine.length - 1];
    if (prev && sameFormat(prev.fmt, fmt)) {
      if (prev.text.endsWith(' ') && normalized.startsWith(' ')) {
        prev.text += normalized.slice(1);
      } else {
        prev.text += normalized;
      }
    } else {
      const cleaned =
        prev && prev.text.endsWith(' ') && normalized.startsWith(' ')
          ? normalized.slice(1)
          : normalized;
      if (cleaned) {
        currentLine.push({ text: cleaned, fmt });
      }
    }
  };

  const walk = (node: Node, inherited: CharFormat, listCounter?: { type: 'ul' | 'ol'; index: number }) => {
    if (node.nodeType === Node.TEXT_NODE) {
      pushText(node.nodeValue || '', inherited);
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;

    const el = node as HTMLElement;
    const tag = el.tagName.toUpperCase();
    if (SKIP_TAGS.has(tag)) return;

    if (win) {
      const cs = win.getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) {
        return;
      }
    }

    if (tag === 'BR') {
      flushLine();
      return;
    }

    const fmt = resolveElementCharFormat(el, win, inherited);

    // Convert table rows into clean pure-text lines (cells separated by " — ", no <table>!)
    if (tag === 'TR') {
      flushLine();
      const cells = Array.from(el.children).filter(
        (c) => c.tagName === 'TD' || c.tagName === 'TH'
      );
      cells.forEach((cell, idx) => {
        if (idx > 0 && currentLine.length > 0) {
          pushText(' — ', DEFAULT_CHAR_FORMAT);
        }
        Array.from(cell.childNodes).forEach((child) => walk(child, resolveElementCharFormat(cell as HTMLElement, win, fmt)));
      });
      flushLine();
      return;
    }

    // Convert lists into clean bullet / numbered pure-text paragraphs
    if (tag === 'UL' || tag === 'OL') {
      flushLine();
      const counter = { type: (tag === 'OL' ? 'ol' : 'ul') as 'ul' | 'ol', index: 0 };
      Array.from(el.childNodes).forEach((child) => walk(child, fmt, counter));
      flushLine();
      return;
    }

    if (tag === 'LI') {
      flushLine();
      if (listCounter) {
        listCounter.index += 1;
        const prefix = listCounter.type === 'ol' ? `${listCounter.index}. ` : '• ';
        pushText(prefix, { ...fmt, bold: false, italic: false, underline: false });
      }
      Array.from(el.childNodes).forEach((child) => walk(child, fmt));
      flushLine();
      return;
    }

    const isBlock =
      BLOCK_TAGS.has(tag) ||
      (win
        ? ['block', 'flex', 'grid', 'list-item'].includes(win.getComputedStyle(el).display)
        : false);

    if (isBlock) flushLine();
    Array.from(el.childNodes).forEach((child) => walk(child, fmt));
    if (isBlock) flushLine();
  };

  Array.from(root.childNodes).forEach((child) => walk(child, DEFAULT_CHAR_FORMAT));
  flushLine();
  return paragraphs;
}

function buildCleanParagraphsHtml(
  paragraphs: FormattedRun[][],
  outDoc: Document,
  unwrapSingleLine = false
): string {
  const container = outDoc.createElement('div');

  const appendRuns = (target: HTMLElement, runs: FormattedRun[]) => {
    for (const run of runs) {
      if (!run.text) continue;
      const { fontFamily, color, bold, italic, underline } = run.fmt;
      const hasAnyFormat = Boolean(fontFamily || color || bold || italic || underline);

      if (!hasAnyFormat) {
        target.appendChild(outDoc.createTextNode(run.text));
        continue;
      }

      const span = outDoc.createElement('span');
      if (fontFamily) span.style.fontFamily = fontFamily;
      if (color) span.style.color = color;
      if (bold) span.style.fontWeight = '700';
      if (italic) span.style.fontStyle = 'italic';
      if (underline) {
        span.style.textDecoration = 'underline';
        span.style.textDecorationLine = 'underline';
      }
      span.textContent = run.text;
      target.appendChild(span);
    }
  };

  if (unwrapSingleLine && paragraphs.length === 1) {
    appendRuns(container, paragraphs[0]);
    return container.innerHTML.trim();
  }

  for (const runs of paragraphs) {
    const p = outDoc.createElement('p');
    appendRuns(p, runs);
    if (p.childNodes.length > 0) {
      container.appendChild(p);
    }
  }

  return container.innerHTML.trim() || '<p><br /></p>';
}

/**
 * Extracts pure text paragraphs preserving ONLY character formatting:
 * Font family, Font color, Bold, Italic, and Underline.
 * Excludes tables, inline boxes, font-size, and background highlights.
 */
export function extractFormattedTextForPrint(
  rawHtml: string,
  editorMode: string | undefined,
  liveIframeDoc?: Document | null
): string {
  if (typeof document === 'undefined') return rawHtml || '';
  const outDoc = document.implementation.createHTMLDocument('extracted');

  if (editorMode === 'html' && liveIframeDoc?.body) {
    const runs = extractParagraphRuns(liveIframeDoc.body, liveIframeDoc.defaultView);
    if (runs.length > 0) {
      return buildCleanParagraphsHtml(runs, outDoc, false);
    }
  }

  const parser = new DOMParser();
  const parsed = parser.parseFromString(rawHtml || '', 'text/html');
  const runs = extractParagraphRuns(parsed.body, null);
  return buildCleanParagraphsHtml(runs, outDoc, false);
}

/**
 * Sanitizes copied/pasted rich HTML into pure text keeping ONLY
 * character formatting: Font family, Font color, Bold, Italic, and Underline
 * (no tables, no inline boxes, no font-size, no background highlight).
 * Single-line pastes stay inline at the caret; multi-line pastes emit clean <p> paragraphs.
 */
export function sanitizePastedRichHtmlForPrintDoc(rawHtml: string): string {
  if (typeof document === 'undefined' || !rawHtml) return '';
  const parser = new DOMParser();
  const parsed = parser.parseFromString(rawHtml, 'text/html');
  const outDoc = document.implementation.createHTMLDocument('pasted');
  const runs = extractParagraphRuns(parsed.body, null);
  if (runs.length === 0) return '';
  return buildCleanParagraphsHtml(runs, outDoc, true);
}

/**
 * Copies pure text with ONLY character formatting (Font, Font Color, Bold, Italic, Underline)
 * as both `text/html` and `text/plain` to the system clipboard.
 */
export async function copyFormattedHtmlToClipboard(
  html: string,
  plainTextFallback?: string
): Promise<boolean> {
  if (typeof document === 'undefined') return false;
  const cleanHtml = sanitizePastedRichHtmlForPrintDoc(html) || html;
  const plainText =
    plainTextFallback ||
    (() => {
      const d = document.createElement('div');
      d.innerHTML = cleanHtml;
      return d.innerText || d.textContent || '';
    })();

  if (
    typeof navigator !== 'undefined' &&
    navigator.clipboard?.write &&
    typeof ClipboardItem !== 'undefined'
  ) {
    try {
      const htmlBlob = new Blob([cleanHtml], { type: 'text/html' });
      const textBlob = new Blob([plainText], { type: 'text/plain' });
      await navigator.clipboard.write([
        new ClipboardItem({
          'text/html': htmlBlob,
          'text/plain': textBlob,
        }),
      ]);
      return true;
    } catch {
      // Fallback below
    }
  }

  try {
    const holder = document.createElement('div');
    holder.setAttribute('contenteditable', 'true');
    holder.style.position = 'fixed';
    holder.style.left = '-9999px';
    holder.style.top = '0';
    holder.style.background = '#ffffff';
    holder.style.color = '#0f172a';
    holder.innerHTML = cleanHtml;
    document.body.appendChild(holder);

    const range = document.createRange();
    range.selectNodeContents(holder);
    const sel = window.getSelection();
    sel?.removeAllRanges();
    sel?.addRange(range);
    const ok = document.execCommand('copy');
    sel?.removeAllRanges();
    holder.remove();
    return ok;
  } catch {
    return false;
  }
}

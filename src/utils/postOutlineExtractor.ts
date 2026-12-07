export interface PostOutlineItem {
  id: string;
  domId?: string;
  text: string;
  level: number; // 0 = Title, 1..6 = H1..H6 (or inferred 1..3)
  tagName: string;
  inferred?: boolean;
}

export const OUTLINE_FLASH_CLASS = 'bsis-post-outline-flash';
export const OUTLINE_IFRAME_STYLE_ID = 'bsis-outline-jump-style';

const NAMED_HTML_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ndash: '–',
  mdash: '—',
  lsquo: '‘',
  rsquo: '’',
  ldquo: '“',
  rdquo: '”',
  hellip: '…',
  bull: '•',
  copy: '©',
  reg: '®',
  trade: '™',
  laquo: '«',
  raquo: '»',
};

function decodeHtmlEntities(input: string): string {
  if (!input) return '';
  return input
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 ? String.fromCodePoint(code) : '';
    })
    .replace(/&#(\d+);/g, (_m, dec) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) && code > 0 ? String.fromCodePoint(code) : '';
    })
    .replace(/&([a-zA-Z]+);/g, (full, name) => NAMED_HTML_ENTITIES[name.toLowerCase()] ?? full);
}

/**
 * Decodes common HTML entities, removes invisible zero-width BOM/markers,
 * and collapses whitespace into a clean single-line heading label.
 */
export function cleanOutlineHeadingText(raw: string): string {
  const decoded = decodeHtmlEntities(String(raw || ''));
  return decoded
    .replace(/[\u200B\uFEFF]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function isPurePunctuationOrDigits(text: string): boolean {
  if (!text) return true;
  if (/^[-_=*•·.0-9០-៩\s]+$/.test(text)) return true;
  try {
    if (/^[\s\d០-៩\p{P}\p{S}]+$/u.test(text)) return true;
  } catch {
    // fallback already covered above
  }
  return false;
}

const MAJOR_KH_PREFIX_RE = /^(?:ជំពូក(?:ទី)?\s*[០-៩\d]+|មេរៀន(?:ទី)?\s*[០-៩\d]+|ផ្នែក(?:ទី)?\s*[០-៩\d]+)/;
const MAJOR_EN_PREFIX_RE = /^(?:chapter\s+\d+|part\s+\d+|unit\s+\d+|section\s+\d+)/i;
const MAJOR_ROMAN_PREFIX_RE = /^[IVXLCDM]+\s*[.៖)]\s*\S/;
const SUB_NUMBERING_RE = /^(?:[០-៩]+\.[០-៩]+|\d+\.\d+|[ក-អ]\s*[.៖)]|[a-zA-Z]\s*[.)])\s*\S/;
const PRIMARY_NUMBERING_RE =
  /^(?:[០-៩]+\s*[.៖)]|\d+\s*[.៖)]|ប្រធានបទ|ចំណុច|សំណួរ|លំហាត់|ឧទាហរណ៍|កំណត់សម្គាល់|សេចក្តី|សង្ខេប|គោលបំណង)/;

/**
 * Classifies plain `<p>` / `<div>` / `<summary>` lines when a document lacks
 * semantic `<h1>`-`<h6>` headings. Returns `1`, `2`, `3`, or `null`.
 */
export function classifyInferredHeadingLevel(
  text: string,
  options: { isLarge?: boolean; isHuge?: boolean; isBold?: boolean }
): number | null {
  const clean = cleanOutlineHeadingText(text);
  if (clean.length < 2 || clean.length > 130) return null;
  if (isPurePunctuationOrDigits(clean)) return null;

  const isBold = Boolean(options.isBold);
  const isLarge = Boolean(options.isLarge);
  const isHuge = Boolean(options.isHuge);
  const styledProminent = isBold || isLarge || isHuge;

  // Level 1: Huge text or major chapter/lesson/part prefix
  if (isHuge) {
    return 1;
  }
  if (
    (MAJOR_KH_PREFIX_RE.test(clean) ||
      MAJOR_EN_PREFIX_RE.test(clean) ||
      MAJOR_ROMAN_PREFIX_RE.test(clean)) &&
    (styledProminent || clean.length <= 95)
  ) {
    return 1;
  }

  // Level 3: Sub-numbering like ១.១ / 1.2 / ក. / a)
  if (SUB_NUMBERING_RE.test(clean) && (styledProminent || clean.length <= 95)) {
    return 3;
  }

  // Level 2: Primary numbering / standard Khmer pedagogical section titles
  if (PRIMARY_NUMBERING_RE.test(clean) && (styledProminent || clean.length <= 95)) {
    return 2;
  }

  // Level 2: Standalone short prominent bold or large headings
  if ((isBold || isLarge) && clean.length <= 110) {
    const looksLikeSentence = clean.endsWith('។') && clean.length > 75;
    if (!looksLikeSentence) {
      return 2;
    }
  }

  return null;
}

function readHtmlAttr(attrs: string, attrName: string): string {
  const re = new RegExp(`\\b${attrName}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'=<>` + '`' + `]+))`, 'i');
  const m = re.exec(attrs || '');
  if (!m) return '';
  return m[1] ?? m[2] ?? m[3] ?? '';
}

function stripTagsToText(html: string): string {
  return cleanOutlineHeadingText(
    String(html || '')
      .replace(/<br\s*\/?>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
  );
}

function parseFontSizePxFromStyle(styleText: string): number {
  const m = /\bfont-size\s*:\s*([\d.]+)\s*(px|pt|rem|em)\b/i.exec(styleText || '');
  if (!m) return 0;
  const val = Number.parseFloat(m[1]);
  if (!Number.isFinite(val) || val <= 0) return 0;
  const unit = m[2].toLowerCase();
  if (unit === 'px') return val;
  if (unit === 'pt') return val * (4 / 3);
  if (unit === 'rem' || unit === 'em') return val * 16;
  return 0;
}

function computeStyleFlagsFromSnippet(
  outerAttrs: string,
  innerHtml: string,
  plainText: string
): { isBold: boolean; isLarge: boolean; isHuge: boolean } {
  const outerClass = readHtmlAttr(outerAttrs, 'class').toLowerCase();
  const outerStyle = readHtmlAttr(outerAttrs, 'style').toLowerCase();
  const outerFontPx = parseFontSizePxFromStyle(outerStyle);

  let isHuge = /\bql-size-huge\b/.test(outerClass) || outerFontPx >= 24;
  let isLarge = isHuge || /\bql-size-large\b/.test(outerClass) || outerFontPx >= 18;
  let isBold = /\bfont-weight\s*:\s*(?:bold|[6-9]\d\d)\b/i.test(outerStyle);

  const nonWsLen = plainText.replace(/\s+/g, '').length;
  if (!isBold && nonWsLen > 0) {
    let boldChars = 0;
    const boldRe = /<(strong|b|span)(\b[^>]*)>([\s\S]*?)<\/\1>/gi;
    let bm: RegExpExecArray | null;
    while ((bm = boldRe.exec(innerHtml)) !== null) {
      const bTag = bm[1].toLowerCase();
      const bAttrs = bm[2] || '';
      const bStyle = readHtmlAttr(bAttrs, 'style').toLowerCase();
      const bClass = readHtmlAttr(bAttrs, 'class').toLowerCase();
      const bFontPx = parseFontSizePxFromStyle(bStyle);

      if (/\bql-size-huge\b/.test(bClass) || bFontPx >= 24) {
        isHuge = true;
        isLarge = true;
      } else if (/\bql-size-large\b/.test(bClass) || bFontPx >= 18) {
        isLarge = true;
      }

      const tagIsBold =
        bTag === 'strong' ||
        bTag === 'b' ||
        /\bfont-weight\s*:\s*(?:bold|[6-9]\d\d)\b/i.test(bStyle);

      if (tagIsBold) {
        const chunkText = stripTagsToText(bm[3]);
        boldChars += chunkText.replace(/\s+/g, '').length;
      }
    }
    if (boldChars / nonWsLen >= 0.85) {
      isBold = true;
    }
  } else {
    if (/\bql-size-huge\b/i.test(innerHtml)) {
      isHuge = true;
      isLarge = true;
    } else if (/\bql-size-large\b/i.test(innerHtml)) {
      isLarge = true;
    }
  }

  return { isBold, isLarge, isHuge };
}

function isRangeInsideSpans(pos: number, spans: Array<[number, number]>): boolean {
  for (const [start, end] of spans) {
    if (pos >= start && pos <= end) return true;
  }
  return false;
}

function isHiddenHtmlAttrs(attrs: string): boolean {
  if (!attrs) return false;
  if (readHtmlAttr(attrs, 'aria-hidden').trim().toLowerCase() === 'true') return true;
  if (/(?:^|\s)hidden(?:\s|=|$)/i.test(attrs)) return true;
  return false;
}

/**
 * Pure string-based outline extractor used for unit tests and lightweight pre-DOM inspection.
 */
export function extractOutlineFromHtmlString(html: string): PostOutlineItem[] {
  const raw = String(html || '');
  if (!raw.trim()) return [];

  // Strip comments, script, style, noscript, template, dialog, svg blocks
  const cleanedHtml = raw
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<\s*(script|style|noscript|template|dialog|svg)\b[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, ' ')
    .replace(/<\s*(script|style|noscript|template|dialog|svg)\b[^>]*\/?\s*>/gi, ' ');

  interface Candidate {
    pos: number;
    endPos: number;
    domId?: string;
    text: string;
    level: number;
    tagName: string;
    inferred: boolean;
  }

  const semanticCandidates: Candidate[] = [];
  const blockRegex = /<(h[1-6]|p|div|span|section|header)\b([^>]*)>([\s\S]*?)<\/\1>/gi;
  let m: RegExpExecArray | null;

  while ((m = blockRegex.exec(cleanedHtml)) !== null) {
    const tag = m[1].toLowerCase();
    const attrs = m[2] || '';
    const inner = m[3] || '';

    if (isHiddenHtmlAttrs(attrs)) continue;

    let level: number | null = null;
    if (/^h[1-6]$/.test(tag)) {
      level = Number.parseInt(tag.slice(1), 10);
    } else {
      const classTokens = readHtmlAttr(attrs, 'class').toLowerCase().split(/\s+/).filter(Boolean);
      const role = readHtmlAttr(attrs, 'role').toLowerCase();
      if (tag === 'p' && classTokens.includes('title')) {
        level = 0;
      } else if (tag === 'p' && classTokens.includes('subtitle')) {
        level = 1;
      } else if (role === 'heading') {
        const ariaLevel = Number.parseInt(readHtmlAttr(attrs, 'aria-level'), 10);
        level = Number.isFinite(ariaLevel) && ariaLevel >= 1 && ariaLevel <= 6 ? ariaLevel : 2;
      }
    }

    if (level === null) continue;
    const text = stripTagsToText(inner);
    if (!text) continue;

    const nativeId = decodeHtmlEntities(readHtmlAttr(attrs, 'id').trim());
    semanticCandidates.push({
      pos: m.index,
      endPos: m.index + m[0].length,
      ...(nativeId ? { domId: nativeId } : {}),
      text,
      level,
      tagName: tag,
      inferred: false,
    });
  }

  const merged: Candidate[] = [...semanticCandidates];

  // Fallback Pass 2 when semantic headings are absent or only a single document title exists
  if (semanticCandidates.length <= 1) {
    // Identify <table>...</table>, <nav>...</nav>, <footer>...</footer> spans to exclude from fallback
    const excludedSpans: Array<[number, number]> = [];
    const exclRe = /<(table|nav|footer|blockquote|pre|code)\b[^>]*>[\s\S]*?<\/\1>/gi;
    let em: RegExpExecArray | null;
    while ((em = exclRe.exec(cleanedHtml)) !== null) {
      excludedSpans.push([em.index, em.index + em[0].length]);
    }

    const fallbackRe = /<(p|div|summary)\b([^>]*)>([\s\S]*?)<\/\1>/gi;
    let fm: RegExpExecArray | null;
    while ((fm = fallbackRe.exec(cleanedHtml)) !== null) {
      const tag = fm[1].toLowerCase();
      const attrs = fm[2] || '';
      const inner = fm[3] || '';
      const pos = fm.index;

      if (isHiddenHtmlAttrs(attrs)) continue;
      if (isRangeInsideSpans(pos, excludedSpans)) continue;

      // Skip wrapper divs that contain inner block elements
      if (tag === 'div' && /<(?:p|div|h[1-6]|ul|ol|table|section|article|blockquote)\b/i.test(inner)) {
        continue;
      }

      // Skip if this range overlaps an already-captured semantic heading
      const endPos = pos + fm[0].length;
      const overlapsSemantic = semanticCandidates.some(
        (sc) => !(endPos <= sc.pos || pos >= sc.endPos)
      );
      if (overlapsSemantic) continue;

      const text = stripTagsToText(inner);
      if (!text) continue;

      const flags = computeStyleFlagsFromSnippet(attrs, inner, text);
      const inferredLevel = classifyInferredHeadingLevel(text, flags);
      if (inferredLevel === null) continue;

      const nativeId = decodeHtmlEntities(readHtmlAttr(attrs, 'id').trim());
      merged.push({
        pos,
        endPos,
        ...(nativeId ? { domId: nativeId } : {}),
        text,
        level: inferredLevel,
        tagName: tag,
        inferred: true,
      });
    }

    merged.sort((a, b) => a.pos - b.pos);
  }

  return merged.map((c, idx) => ({
    id: `bsis-ol-${idx + 1}`,
    ...(c.domId ? { domId: c.domId } : {}),
    text: c.text,
    level: c.level,
    tagName: c.tagName,
    ...(c.inferred ? { inferred: true } : {}),
  }));
}

function isSkippableDomNode(el: Element, doc: Document): boolean {
  if (el.closest('script, style, noscript, template, dialog, [aria-hidden="true"], [hidden]')) {
    return true;
  }
  const win = doc.defaultView;
  if (!win || typeof win.getComputedStyle !== 'function') {
    return false;
  }

  const cs = win.getComputedStyle(el);
  if (cs.visibility === 'hidden') {
    return true;
  }

  const closedDetails = el.closest('details:not([open])');
  if (cs.display === 'none') {
    // Allow collapsed children inside closed <details> (and its <summary>) so outline clicks can open <details>
    if (!closedDetails) {
      return true;
    }
    // Verify none of the ancestors OUTSIDE the closed details are display:none
    let cur: Element | null = el.parentElement;
    while (cur && cur !== doc.body) {
      if (cur.tagName.toLowerCase() === 'details') {
        const curCs = win.getComputedStyle(cur);
        if (curCs.display === 'none') return true;
      } else if (!closedDetails.contains(cur)) {
        const curCs = win.getComputedStyle(cur);
        if (curCs.display === 'none') return true;
      }
      cur = cur.parentElement;
    }
  }

  return false;
}

function getDomElementVisibleText(el: Element): string {
  const clone = el.cloneNode(true) as Element;
  const hiddenChildren = clone.querySelectorAll('script, style, noscript, svg, [aria-hidden="true"], [hidden]');
  hiddenChildren.forEach((node) => node.remove());
  // Insert spaces after <br> so inline text doesn't glue together
  clone.querySelectorAll('br').forEach((br) => {
    br.replaceWith(' ');
  });
  return cleanOutlineHeadingText(clone.textContent || '');
}

function isComputedWeightBold(weightStr: string): boolean {
  const w = String(weightStr || '').trim().toLowerCase();
  if (w === 'bold' || w === 'bolder') return true;
  const num = Number.parseFloat(w);
  return Number.isFinite(num) && num >= 600;
}

function computeDomStyleFlags(
  el: Element,
  doc: Document,
  bodyFontSizePx: number
): { isBold: boolean; isLarge: boolean; isHuge: boolean } {
  const win = doc.defaultView;
  let isLarge = el.classList.contains('ql-size-large');
  let isHuge = el.classList.contains('ql-size-huge');
  let isBold = false;

  if (win && typeof win.getComputedStyle === 'function') {
    const cs = win.getComputedStyle(el);
    const fontPx = Number.parseFloat(cs.fontSize || '');
    if (Number.isFinite(fontPx) && bodyFontSizePx > 0) {
      if (fontPx >= bodyFontSizePx * 1.45 || fontPx >= 24) {
        isHuge = true;
        isLarge = true;
      } else if (fontPx >= bodyFontSizePx * 1.18 || fontPx >= 18) {
        isLarge = true;
      }
    }
    if (isComputedWeightBold(cs.fontWeight)) {
      isBold = true;
    }
  }

  // Evaluate inline bold / size coverage across text nodes
  const walker = doc.createTreeWalker(el, 4 /* NodeFilter.SHOW_TEXT */);
  let totalNonWs = 0;
  let boldNonWs = 0;
  let largeNonWs = 0;
  let hugeNonWs = 0;

  let textNode = walker.nextNode();
  while (textNode) {
    const parentEl = textNode.parentElement;
    if (
      parentEl &&
      !parentEl.closest('script, style, noscript, svg, [aria-hidden="true"], [hidden]')
    ) {
      const nonWsLen = cleanOutlineHeadingText(textNode.textContent || '').replace(/\s+/g, '').length;
      if (nonWsLen > 0) {
        totalNonWs += nonWsLen;
        let nodeBold = Boolean(parentEl.closest('strong, b'));
        let nodeHuge = Boolean(parentEl.closest('.ql-size-huge'));
        let nodeLarge = nodeHuge || Boolean(parentEl.closest('.ql-size-large'));

        if (win && typeof win.getComputedStyle === 'function') {
          const pcs = win.getComputedStyle(parentEl);
          if (!nodeBold && isComputedWeightBold(pcs.fontWeight)) {
            nodeBold = true;
          }
          const pFontPx = Number.parseFloat(pcs.fontSize || '');
          if (Number.isFinite(pFontPx) && bodyFontSizePx > 0) {
            if (pFontPx >= bodyFontSizePx * 1.45 || pFontPx >= 24) {
              nodeHuge = true;
              nodeLarge = true;
            } else if (pFontPx >= bodyFontSizePx * 1.18 || pFontPx >= 18) {
              nodeLarge = true;
            }
          }
        }

        if (nodeBold) boldNonWs += nonWsLen;
        if (nodeLarge) largeNonWs += nonWsLen;
        if (nodeHuge) hugeNonWs += nonWsLen;
      }
    }
    textNode = walker.nextNode();
  }

  if (totalNonWs > 0) {
    if (!isBold && boldNonWs / totalNonWs >= 0.85) isBold = true;
    if (!isLarge && largeNonWs / totalNonWs >= 0.85) isLarge = true;
    if (!isHuge && hugeNonWs / totalNonWs >= 0.85) isHuge = true;
  }

  return { isBold, isLarge, isHuge };
}

/**
 * Scans a live DOM container (`wordContentRef` or `iframe.contentDocument.body`),
 * builds the heading outline, and stamps `data-bsis-outline-id` onto matched elements
 * without modifying native `id` attributes.
 */
export function scanDocumentOutline(root: ParentNode | null, doc: Document | null): PostOutlineItem[] {
  if (!root || !doc) return [];

  // Remove stale stamps first
  root.querySelectorAll('[data-bsis-outline-id]').forEach((node) => {
    node.removeAttribute('data-bsis-outline-id');
  });

  interface DomCandidate {
    el: Element;
    text: string;
    level: number;
    tagName: string;
    inferred: boolean;
  }

  const semanticNodes: DomCandidate[] = [];
  const capturedSet = new Set<Element>();

  const semanticElements = Array.from(
    root.querySelectorAll('h1, h2, h3, h4, h5, h6, p.title, p.subtitle, [role="heading"]')
  );

  for (const el of semanticElements) {
    if (isSkippableDomNode(el, doc)) continue;
    // Skip nested headings inside an already-captured heading
    let hasCapturedAncestor = false;
    let cur = el.parentElement;
    while (cur) {
      if (capturedSet.has(cur)) {
        hasCapturedAncestor = true;
        break;
      }
      cur = cur.parentElement;
    }
    if (hasCapturedAncestor) continue;

    const tag = el.tagName.toLowerCase();
    let level = 2;
    if (/^h[1-6]$/.test(tag)) {
      level = Number.parseInt(tag.slice(1), 10);
    } else if (tag === 'p' && el.classList.contains('title')) {
      level = 0;
    } else if (tag === 'p' && el.classList.contains('subtitle')) {
      level = 1;
    } else if (el.getAttribute('role')?.toLowerCase() === 'heading') {
      const parsedAria = Number.parseInt(el.getAttribute('aria-level') || '', 10);
      level = Number.isFinite(parsedAria) && parsedAria >= 1 && parsedAria <= 6 ? parsedAria : 2;
    }

    const text = getDomElementVisibleText(el);
    if (!text) continue;

    capturedSet.add(el);
    semanticNodes.push({
      el,
      text,
      level,
      tagName: tag,
      inferred: false,
    });
  }

  const allNodes: DomCandidate[] = [...semanticNodes];

  // Fallback Pass 2 when semantic headings are missing or only 1 title exists
  if (semanticNodes.length <= 1) {
    const win = doc.defaultView;
    let bodyFontSizePx = 16;
    if (win && typeof win.getComputedStyle === 'function' && doc.body) {
      const parsedBody = Number.parseFloat(win.getComputedStyle(doc.body).fontSize || '');
      if (Number.isFinite(parsedBody) && parsedBody > 0) {
        bodyFontSizePx = parsedBody;
      }
    }

    const fallbackElements = Array.from(root.querySelectorAll('p, div, section > header, summary'));
    for (const el of fallbackElements) {
      if (capturedSet.has(el)) continue;
      if (isSkippableDomNode(el, doc)) continue;
      if (el.closest('table, td, th, li, blockquote, pre, code, nav, footer, button, a')) {
        continue;
      }

      // Skip container blocks that hold child block elements
      const tag = el.tagName.toLowerCase();
      if (
        (tag === 'div' || tag === 'header') &&
        el.querySelector('p, div, h1, h2, h3, h4, h5, h6, ul, ol, table, section, article, blockquote')
      ) {
        continue;
      }

      // Skip if inside/containing any captured semantic heading
      let relatedToCaptured = false;
      for (const semEl of semanticNodes) {
        if (semEl.el.contains(el) || el.contains(semEl.el)) {
          relatedToCaptured = true;
          break;
        }
      }
      if (relatedToCaptured) continue;

      const text = getDomElementVisibleText(el);
      if (!text) continue;

      const flags = computeDomStyleFlags(el, doc, bodyFontSizePx);
      const inferredLevel = classifyInferredHeadingLevel(text, flags);
      if (inferredLevel === null) continue;

      capturedSet.add(el);
      allNodes.push({
        el,
        text,
        level: inferredLevel,
        tagName: tag,
        inferred: true,
      });
    }

    // Sort combined nodes in strict DOM document order
    allNodes.sort((a, b) => {
      if (a.el === b.el) return 0;
      const pos = a.el.compareDocumentPosition(b.el);
      if (pos & 4 /* Node.DOCUMENT_POSITION_FOLLOWING */) return -1;
      if (pos & 2 /* Node.DOCUMENT_POSITION_PRECEDING */) return 1;
      return 0;
    });
  }

  return allNodes.map((node, index) => {
    const id = `bsis-ol-${index + 1}`;
    node.el.setAttribute('data-bsis-outline-id', id);
    const nativeId = (node.el.getAttribute('id') || '').trim();
    return {
      id,
      ...(nativeId ? { domId: nativeId } : {}),
      text: node.text,
      level: node.level,
      tagName: node.tagName,
      ...(node.inferred ? { inferred: true } : {}),
    };
  });
}

function openAncestorDetails(el: Element): boolean {
  let openedAny = false;
  let cur: Element | null = el.parentElement;
  while (cur) {
    if (cur.tagName.toLowerCase() === 'details' && !cur.hasAttribute('open')) {
      (cur as HTMLDetailsElement).open = true;
      openedAny = true;
    }
    cur = cur.parentElement;
  }
  return openedAny;
}

function escapeAttributeValue(value: string): string {
  if (typeof CSS !== 'undefined' && typeof CSS.escape === 'function') {
    return CSS.escape(value);
  }
  return value.replace(/"/g, '\\"');
}

function flashOutlineTarget(el: Element, doc: Document): void {
  try {
    if (typeof window !== 'undefined' && doc !== window.document && doc.head) {
      if (!doc.getElementById(OUTLINE_IFRAME_STYLE_ID)) {
        const styleEl = doc.createElement('style');
        styleEl.id = OUTLINE_IFRAME_STYLE_ID;
        styleEl.textContent = `.${OUTLINE_FLASH_CLASS} { background: rgba(59, 130, 246, 0.2) !important; outline: 2px solid rgba(59, 130, 246, 0.58) !important; outline-offset: 3px; border-radius: 6px !important; transition: background-color 0.5s ease, outline-color 0.5s ease; }`;
        doc.head.appendChild(styleEl);
      }
    }
    el.classList.remove(OUTLINE_FLASH_CLASS);
    void (el as HTMLElement).offsetWidth;
    el.classList.add(OUTLINE_FLASH_CLASS);
    const timerWin = doc.defaultView || (typeof window !== 'undefined' ? window : null);
    timerWin?.setTimeout(() => {
      try {
        el.classList.remove(OUTLINE_FLASH_CLASS);
      } catch {
        // ignore
      }
    }, 1800);
  } catch {
    // ignore
  }
}

function findVerticalScrollContainer(el: Element, doc: Document): HTMLElement | null {
  const win = doc.defaultView;
  let cur: Element | null = el.parentElement;
  while (cur && cur !== doc.body && cur !== doc.documentElement) {
    const htmlCur = cur as HTMLElement;
    const pcs = win?.getComputedStyle?.(cur);
    const ovY = pcs?.overflowY || htmlCur.style?.overflowY || '';
    if (
      (ovY === 'auto' || ovY === 'scroll') &&
      htmlCur.scrollHeight > htmlCur.clientHeight + 4
    ) {
      return htmlCur;
    }
    cur = cur.parentElement;
  }
  return null;
}

function resolveOutlineTargetElement(
  root: ParentNode,
  doc: Document,
  outlineId: string,
  domId?: string,
  fallbackText?: string
): Element | null {
  const selector = `[data-bsis-outline-id="${escapeAttributeValue(outlineId)}"]`;
  let targetEl = root.querySelector(selector);
  if (targetEl) return targetEl;

  // Self-heal if live DOM attributes were wiped (e.g. innerHTML re-apply)
  scanDocumentOutline(root, doc);
  targetEl = root.querySelector(selector);
  if (targetEl) return targetEl;

  if (domId) {
    const byId = doc.getElementById(domId);
    if (byId && (typeof (root as Element).contains !== 'function' || (root as Element).contains(byId))) {
      return byId;
    }
  }

  const cleanFallback = fallbackText ? cleanOutlineHeadingText(fallbackText) : '';
  if (cleanFallback) {
    const stamped = Array.from(root.querySelectorAll('[data-bsis-outline-id]'));
    for (const candidate of stamped) {
      if (getDomElementVisibleText(candidate) === cleanFallback) {
        return candidate;
      }
    }
    const blocks = Array.from(root.querySelectorAll('h1, h2, h3, h4, h5, h6, p, div, summary'));
    for (const candidate of blocks) {
      if (getDomElementVisibleText(candidate) === cleanFallback) {
        return candidate;
      }
    }
  }

  return null;
}

export function scrollToWordOutlineItem(
  outlineId: string,
  options: {
    containerEl: HTMLElement | null;
    contentAreaEl: HTMLElement | null;
    desktopMode?: boolean;
    topOffset?: number;
    domId?: string;
    fallbackText?: string;
  }
): boolean {
  const {
    containerEl,
    contentAreaEl,
    desktopMode = false,
    topOffset = 82,
    domId,
    fallbackText,
  } = options;
  if (!containerEl || !outlineId || typeof document === 'undefined') return false;

  const targetEl = resolveOutlineTargetElement(
    containerEl,
    document,
    outlineId,
    domId,
    fallbackText
  );
  if (!targetEl) return false;

  openAncestorDetails(targetEl);

  const isFullscreenArea =
    Boolean(contentAreaEl) &&
    document.fullscreenElement === contentAreaEl;

  const targetRect = targetEl.getBoundingClientRect();

  if ((desktopMode || isFullscreenArea) && contentAreaEl) {
    const areaRect = contentAreaEl.getBoundingClientRect();
    const top = contentAreaEl.scrollTop + (targetRect.top - areaRect.top) - 24;
    contentAreaEl.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
  } else {
    const innerScroll = findVerticalScrollContainer(targetEl, document);
    let predictedTop = targetRect.top;

    if (innerScroll) {
      const innerRect = innerScroll.getBoundingClientRect();
      const prevInnerTop = innerScroll.scrollTop;
      const maxInnerTop = Math.max(0, innerScroll.scrollHeight - innerScroll.clientHeight);
      const nextInnerTop = Math.max(
        0,
        Math.min(maxInnerTop, prevInnerTop + (targetRect.top - innerRect.top) - 24)
      );
      innerScroll.scrollTo({ top: nextInnerTop, behavior: 'smooth' });
      predictedTop = targetRect.top - (nextInnerTop - prevInnerTop);
    }

    if (typeof window !== 'undefined') {
      const docScrollEl = document.scrollingElement || document.documentElement;
      const windowHasScroll = !innerScroll || (docScrollEl?.scrollHeight || 0) > window.innerHeight + 4;
      if (windowHasScroll) {
        const top = (window.scrollY || 0) + predictedTop - topOffset;
        window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
      }
    }
  }

  flashOutlineTarget(targetEl, document);
  return true;
}

export function scrollToIframeOutlineItem(
  outlineId: string,
  options: {
    iframeEl: HTMLIFrameElement | null;
    contentAreaEl: HTMLElement | null;
    desktopMode?: boolean;
    zoomLevel?: number;
    topOffset?: number;
    domId?: string;
    fallbackText?: string;
  }
): boolean {
  const {
    iframeEl,
    contentAreaEl,
    desktopMode = false,
    zoomLevel = 1,
    topOffset = 82,
    domId,
    fallbackText,
  } = options;
  if (!iframeEl || !outlineId) return false;

  try {
    const iframeDoc = iframeEl.contentDocument;
    const iframeWin = iframeEl.contentWindow;
    if (!iframeDoc) return false;

    const root: ParentNode = iframeDoc.body || iframeDoc;
    const targetEl = resolveOutlineTargetElement(
      root,
      iframeDoc,
      outlineId,
      domId,
      fallbackText
    );
    if (!targetEl) return false;

    const openedDetails = openAncestorDetails(targetEl);
    if (openedDetails) {
      const nextH = Math.max(
        iframeDoc.documentElement?.scrollHeight || 0,
        iframeDoc.body?.scrollHeight || 0
      );
      if (nextH > 0) {
        iframeEl.style.height = `${nextH}px`;
      }
    }

    // 1. Check for an internal scrollable container inside the embedded webpage
    const innerScroll = findVerticalScrollContainer(targetEl, iframeDoc);
    if (innerScroll) {
      const innerRect = innerScroll.getBoundingClientRect();
      const elRectInner = targetEl.getBoundingClientRect();
      const nextInnerTop = innerScroll.scrollTop + (elRectInner.top - innerRect.top) - 20;
      innerScroll.scrollTo({ top: Math.max(0, nextInnerTop), behavior: 'smooth' });
    }

    // 2. If the iframe itself has internal vertical scroll, scroll iframe window smoothly
    const docScrollH = iframeDoc.documentElement?.scrollHeight || 0;
    if (iframeWin && docScrollH > iframeEl.clientHeight + 12) {
      const elRectForIframe = targetEl.getBoundingClientRect();
      const targetIframeTop = (iframeWin.scrollY || 0) + elRectForIframe.top - 20;
      iframeWin.scrollTo({ top: Math.max(0, targetIframeTop), behavior: 'smooth' });
    }

    // 3. Scroll outer container (`#post-content-area` in Desktop/Fullscreen, or host `window`)
    const scale = desktopMode && zoomLevel > 0 ? zoomLevel : 1;
    const iframeRect = iframeEl.getBoundingClientRect();
    const elRect = targetEl.getBoundingClientRect();
    const isFullscreenArea =
      typeof document !== 'undefined' &&
      Boolean(contentAreaEl) &&
      document.fullscreenElement === contentAreaEl;

    if ((desktopMode || isFullscreenArea) && contentAreaEl) {
      const areaRect = contentAreaEl.getBoundingClientRect();
      const desiredTop =
        contentAreaEl.scrollTop + (iframeRect.top - areaRect.top) + elRect.top * scale - 24;
      contentAreaEl.scrollTo({ top: Math.max(0, desiredTop), behavior: 'smooth' });
    } else if (typeof window !== 'undefined') {
      const desiredTop = window.scrollY + iframeRect.top + elRect.top * scale - topOffset;
      window.scrollTo({ top: Math.max(0, desiredTop), behavior: 'smooth' });
    }

    flashOutlineTarget(targetEl, iframeDoc);
    return true;
  } catch {
    return false;
  }
}

export function computeActiveOutlineId(
  items: PostOutlineItem[],
  options: {
    mode: 'word' | 'html';
    wordContainerEl: HTMLElement | null;
    iframeEl: HTMLIFrameElement | null;
    desktopMode?: boolean;
    zoomLevel?: number;
    thresholdPx?: number;
  }
): string | null {
  if (!items || items.length === 0) return null;
  const {
    mode,
    wordContainerEl,
    iframeEl,
    desktopMode = false,
    zoomLevel = 1,
    thresholdPx = 150,
  } = options;

  try {
    if (mode === 'word') {
      if (!wordContainerEl) return items[0].id;
      let currentId = items[0].id;
      for (const item of items) {
        const el = wordContainerEl.querySelector(
          `[data-bsis-outline-id="${escapeAttributeValue(item.id)}"]`
        );
        if (!el) continue;
        const top = el.getBoundingClientRect().top;
        if (top <= thresholdPx) {
          currentId = item.id;
        } else {
          break;
        }
      }
      return currentId;
    }

    if (!iframeEl) return items[0].id;
    const iframeDoc = iframeEl.contentDocument;
    if (!iframeDoc) return items[0].id;

    const scale = desktopMode && zoomLevel > 0 ? zoomLevel : 1;
    const iframeRect = iframeEl.getBoundingClientRect();
    let currentId = items[0].id;

    for (const item of items) {
      const el =
        iframeDoc.querySelector(`[data-bsis-outline-id="${escapeAttributeValue(item.id)}"]`) ||
        iframeDoc.getElementById(item.id);
      if (!el) continue;
      const topInViewport = iframeRect.top + el.getBoundingClientRect().top * scale;
      if (topInViewport <= thresholdPx) {
        currentId = item.id;
      } else {
        break;
      }
    }
    return currentId;
  } catch {
    return items[0]?.id || null;
  }
}

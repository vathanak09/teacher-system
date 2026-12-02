export interface GoogleDocOutlineItem {
  id: string;
  text: string;
  level: number; // 0 = title, 1..6 = h1..h6
}

export interface GoogleDocLinkItem {
  id: string;
  text: string;
  href: string;
  isInternal: boolean;
  targetId?: string;
  hostLabel?: string;
}

export interface ParsedGoogleDocHtmlResult {
  title: string;
  styles: string;
  bodyHtml: string;
  outline: GoogleDocOutlineItem[];
  links: GoogleDocLinkItem[];
}

const NAMED_ENTITIES: Record<string, string> = {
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
};

export function decodeHtmlEntities(input: string): string {
  if (!input) return '';
  return input
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/&#(\d+);/g, (_m, dec) => {
      const code = parseInt(dec, 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/&([a-zA-Z]+);/g, (full, name) => NAMED_ENTITIES[name.toLowerCase()] ?? full);
}

export function stripHtmlToText(html: string): string {
  if (!html) return '';
  return decodeHtmlEntities(
    html
      .replace(/<br\s*\/?>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
  )
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Unwraps Google Docs redirect links (`https://www.google.com/url?q=...&sa=D...`)
 * into clean direct destination URLs, and converts same-doc heading URLs into internal `#id` anchors.
 */
export function cleanGoogleDocHref(rawHref: string, currentDocId?: string): string {
  const decoded = decodeHtmlEntities(String(rawHref || '').trim());
  if (!decoded) return '';

  // Block dangerous protocols
  if (/^\s*(javascript|vbscript|data):/i.test(decoded)) {
    return '';
  }

  // Already an internal anchor (#h.xxx, #id.xxx, #heading=h.xxx)
  if (decoded.startsWith('#')) {
    const cleanAnchor = decoded.replace(/^#heading=/i, '#');
    if (cleanAnchor.length <= 1) return '';
    return cleanAnchor;
  }

  // Unwrap Google redirect wrapper: https://www.google.com/url?q=TARGET&...
  let finalHref = decoded;
  try {
    const parsed = new URL(decoded);
    const host = parsed.hostname.toLowerCase();
    if ((host === 'www.google.com' || host === 'google.com') && parsed.pathname === '/url') {
      const q = parsed.searchParams.get('q') || parsed.searchParams.get('url');
      if (q && !/^\s*(javascript|vbscript|data):/i.test(q)) {
        finalHref = q.trim();
      }
    }
  } catch {
    // Keep as-is if relative or non-standard
  }

  // If link points to a heading/bookmark inside the SAME Google Doc, convert to internal #id jump
  if (currentDocId) {
    try {
      const parsed = new URL(finalHref);
      if (
        parsed.hostname.toLowerCase() === 'docs.google.com' &&
        parsed.pathname.includes(`/d/${currentDocId}`) &&
        parsed.hash
      ) {
        const headingMatch = parsed.hash.match(/^#(?:heading=|bookmark=)?(.+)$/i);
        if (headingMatch?.[1]) {
          return `#${headingMatch[1]}`;
        }
      }
    } catch {
      // ignore
    }
  }

  return finalHref;
}

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function sanitizeStyles(rawCss: string): string {
  if (!rawCss) return '';
  return rawCss
    .replace(/<\/style/gi, '')
    .replace(/expression\s*\(/gi, 'blocked(')
    .replace(/javascript\s*:/gi, 'blocked:')
    .replace(/behavior\s*:/gi, 'blocked:');
}

function sanitizeBodyHtml(rawBody: string): string {
  let cleaned = rawBody
    .replace(/<\s*(script|iframe|object|embed|form|meta|base|link)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, '')
    .replace(/<\s*(script|iframe|object|embed|form|meta|base|link)[^>]*\/?\s*>/gi, '');

  // Strip inline on* event handlers & javascript: URIs
  cleaned = cleaned.replace(
    /\s+on[a-z0-9_-]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi,
    ''
  );
  cleaned = cleaned.replace(
    /\b(href|src)\s*=\s*(?:"\s*(?:javascript|vbscript):[^"]*"|'\s*(?:javascript|vbscript):[^']*')/gi,
    '$1=""'
  );

  return cleaned;
}

function readAttr(attrs: string, attrName: string): string | null {
  const re = new RegExp(`\\b${attrName}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'=<>` + '`' + `]+))`, 'i');
  const match = attrs.match(re);
  if (!match) return null;
  return match[1] ?? match[2] ?? match[3] ?? '';
}

function setOrReplaceAttr(attrs: string, attrName: string, attrValue: string): string {
  const re = new RegExp(`\\b${attrName}\\s*=\\s*(?:"[^"]*"|'[^']*'|[^\\s"'=<>` + '`' + `]+)`, 'i');
  const replacement = `${attrName}="${escapeHtmlAttr(attrValue)}"`;
  if (re.test(attrs)) {
    return attrs.replace(re, replacement);
  }
  return `${attrs} ${replacement}`;
}

/**
 * Parses Google Docs exported/published HTML into:
 * - Sanitized isolated CSS + body HTML
 * - Hierarchical Document Outline (H1..H6 + Title/Subtitle) with guaranteed unique IDs
 * - Clean unwrapped clickable hyperlinks (both external and internal heading/bookmark links)
 */
export function parseGoogleDocExportHtml(
  rawHtml: string,
  currentDocId?: string
): ParsedGoogleDocHtmlResult {
  const html = String(rawHtml || '');

  // Extract <title>
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch ? stripHtmlToText(titleMatch[1]) : '';

  // Extract all <style> blocks
  const styleParts: string[] = [];
  const styleRegex = /<style[^>]*>([\s\S]*?)<\/style>/gi;
  let styleMatch: RegExpExecArray | null;
  while ((styleMatch = styleRegex.exec(html)) !== null) {
    if (styleMatch[1]) {
      styleParts.push(sanitizeStyles(styleMatch[1]));
    }
  }
  const styles = styleParts.join('\n');

  // Extract <body> inner content (fall back to whole HTML if body tags missing)
  const bodyMatch = html.match(/<body([^>]*)>([\s\S]*?)<\/body>/i);
  const bodyClass = bodyMatch ? readAttr(bodyMatch[1] || '', 'class') || '' : '';
  const rawBody = bodyMatch ? bodyMatch[2] : html;
  let bodyHtml = sanitizeBodyHtml(rawBody);

  // 1. Extract Document Outline headings (h1-h6 and Google Docs p.title / p.subtitle)
  //    and ensure every heading has a stable `id` attribute for smooth scroll jumping.
  const outline: GoogleDocOutlineItem[] = [];
  const usedIds = new Set<string>();
  let autoHeadingSeq = 1;

  const headingRegex = /<(h[1-6]|p)(\b[^>]*)>([\s\S]*?)<\/\1>/gi;
  bodyHtml = bodyHtml.replace(headingRegex, (full, rawTag: string, rawAttrs: string, innerHtml: string) => {
    const tag = rawTag.toLowerCase();
    const className = (readAttr(rawAttrs, 'class') || '').toLowerCase();
    const classTokens = className.split(/\s+/).filter(Boolean);

    let level: number | null = null;
    if (tag.startsWith('h')) {
      level = parseInt(tag.slice(1), 10);
    } else if (tag === 'p') {
      if (classTokens.includes('title')) level = 0;
      else if (classTokens.includes('subtitle')) level = 1;
    }

    if (level === null) return full;

    const text = stripHtmlToText(innerHtml);
    if (!text) return full;

    let id = decodeHtmlEntities((readAttr(rawAttrs, 'id') || '').trim());
    // Also check if Google Docs put an anchor `<a id="h.xxx"></a>` inside the heading
    if (!id) {
      const innerIdMatch = innerHtml.match(/<a\b[^>]*\bid\s*=\s*(?:"([^"]+)"|'([^']+)')/i);
      if (innerIdMatch) {
        id = decodeHtmlEntities((innerIdMatch[1] || innerIdMatch[2] || '').trim());
      }
    }

    if (!id || usedIds.has(id)) {
      let candidate = id ? `${id}-${autoHeadingSeq++}` : `bsis-heading-${autoHeadingSeq++}`;
      while (usedIds.has(candidate)) {
        candidate = `bsis-heading-${autoHeadingSeq++}`;
      }
      id = candidate;
    }
    usedIds.add(id);

    outline.push({ id, text, level });

    const nextAttrs = setOrReplaceAttr(rawAttrs, 'id', id);
    return `<${rawTag}${nextAttrs}>${innerHtml}</${rawTag}>`;
  });

  // 2. Clean all hyperlinks `<a ... href="...">...</a>`, unwrap Google redirects,
  //    set target="_blank" on external links, and collect links for the Links tab.
  const links: GoogleDocLinkItem[] = [];
  const seenLinkKeys = new Set<string>();
  let linkSeq = 1;

  const anchorRegex = /<a(\b[^>]*)>([\s\S]*?)<\/a>/gi;
  bodyHtml = bodyHtml.replace(anchorRegex, (full, rawAttrs: string, innerHtml: string) => {
    const rawHref = readAttr(rawAttrs, 'href');
    if (rawHref === null) return full; // Bookmark anchor without href (e.g. <a id="id.xxx"></a>)

    const cleanedHref = cleanGoogleDocHref(rawHref, currentDocId);
    if (!cleanedHref) {
      return innerHtml;
    }

    const isInternal = cleanedHref.startsWith('#');
    const targetId = isInternal ? cleanedHref.slice(1) : undefined;
    const text = stripHtmlToText(innerHtml);

    let nextAttrs = setOrReplaceAttr(rawAttrs, 'href', cleanedHref);
    if (!isInternal) {
      nextAttrs = setOrReplaceAttr(nextAttrs, 'target', '_blank');
      nextAttrs = setOrReplaceAttr(nextAttrs, 'rel', 'noopener noreferrer');
    } else {
      // Remove any target="_blank" from internal bookmark/TOC links so they scroll in-place
      nextAttrs = nextAttrs.replace(/\s+target\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');
    }

    // Collect meaningful hyperlinks (skip empty/footnote-only duplicate markers)
    let hostLabel: string | undefined;
    if (!isInternal) {
      try {
        hostLabel = new URL(cleanedHref).hostname.replace(/^www\./i, '');
      } catch {
        hostLabel = undefined;
      }
    }

    const displayLabel = text || hostLabel || cleanedHref;
    const dedupeKey = `${cleanedHref}::${displayLabel}`;
    if (displayLabel && !seenLinkKeys.has(dedupeKey)) {
      seenLinkKeys.add(dedupeKey);
      links.push({
        id: `link_${linkSeq++}`,
        text: displayLabel,
        href: cleanedHref,
        isInternal,
        ...(targetId ? { targetId } : {}),
        ...(hostLabel ? { hostLabel } : {}),
      });
    }

    return `<a${nextAttrs}>${innerHtml}</a>`;
  });

  // Wrap bodyHtml in a div preserving original body class (e.g. `c12 doc-content`) so Google CSS rules apply
  const wrappedBody = bodyClass
    ? `<div class="${escapeHtmlAttr(bodyClass)} bsis-gdoc-root">${bodyHtml}</div>`
    : `<div class="doc-content bsis-gdoc-root">${bodyHtml}</div>`;

  return {
    title,
    styles,
    bodyHtml: wrappedBody,
    outline,
    links,
  };
}

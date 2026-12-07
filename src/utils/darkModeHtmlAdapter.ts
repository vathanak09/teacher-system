/**
 * Pure utilities for adapting arbitrary HTML content (Quill posts, Word pastes,
 * HTML documents) to Dark Mode without mutating original source HTML used for
 * copying or printing onto white paper.
 */

export interface RgbaColor {
  r: number;
  g: number;
  b: number;
  a: number;
}

const NAMED_CSS_COLORS: Record<string, RgbaColor> = {
  black: { r: 0, g: 0, b: 0, a: 1 },
  windowtext: { r: 0, g: 0, b: 0, a: 1 },
  canvastext: { r: 0, g: 0, b: 0, a: 1 },
  white: { r: 255, g: 255, b: 255, a: 1 },
  transparent: { r: 0, g: 0, b: 0, a: 0 },
  navy: { r: 0, g: 0, b: 128, a: 1 },
  darkblue: { r: 0, g: 0, b: 139, a: 1 },
  mediumblue: { r: 0, g: 0, b: 205, a: 1 },
  blue: { r: 0, g: 0, b: 255, a: 1 },
  darkgreen: { r: 0, g: 100, b: 0, a: 1 },
  green: { r: 0, g: 128, b: 0, a: 1 },
  teal: { r: 0, g: 128, b: 128, a: 1 },
  maroon: { r: 128, g: 0, b: 0, a: 1 },
  darkred: { r: 139, g: 0, b: 0, a: 1 },
  crimson: { r: 220, g: 20, b: 60, a: 1 },
  red: { r: 255, g: 0, b: 0, a: 1 },
  purple: { r: 128, g: 0, b: 128, a: 1 },
  indigo: { r: 75, g: 0, b: 130, a: 1 },
  rebeccapurple: { r: 102, g: 51, b: 153, a: 1 },
  brown: { r: 165, g: 42, b: 42, a: 1 },
  chocolate: { r: 210, g: 105, b: 30, a: 1 },
  sienna: { r: 160, g: 82, b: 45, a: 1 },
  saddlebrown: { r: 139, g: 69, b: 19, a: 1 },
  olive: { r: 128, g: 128, b: 0, a: 1 },
  darkslategray: { r: 47, g: 79, b: 79, a: 1 },
  darkslategrey: { r: 47, g: 79, b: 79, a: 1 },
  dimgray: { r: 105, g: 105, b: 105, a: 1 },
  dimgrey: { r: 105, g: 105, b: 105, a: 1 },
  gray: { r: 128, g: 128, b: 128, a: 1 },
  grey: { r: 128, g: 128, b: 128, a: 1 },
  darkgray: { r: 169, g: 169, b: 169, a: 1 },
  darkgrey: { r: 169, g: 169, b: 169, a: 1 },
  silver: { r: 192, g: 192, b: 192, a: 1 },
  lightgray: { r: 211, g: 211, b: 211, a: 1 },
  lightgrey: { r: 211, g: 211, b: 211, a: 1 },
  gainsboro: { r: 220, g: 220, b: 220, a: 1 },
  whitesmoke: { r: 245, g: 245, b: 245, a: 1 },
  ivory: { r: 255, g: 255, b: 240, a: 1 },
  beige: { r: 245, g: 245, b: 220, a: 1 },
  linen: { r: 250, g: 240, b: 230, a: 1 },
  aliceblue: { r: 240, g: 248, b: 255, a: 1 },
  ghostwhite: { r: 248, g: 248, b: 255, a: 1 },
  snow: { r: 255, g: 250, b: 250, a: 1 },
  seashell: { r: 255, g: 245, b: 238, a: 1 },
  oldlace: { r: 253, g: 245, b: 230, a: 1 },
  floralwhite: { r: 255, g: 250, b: 240, a: 1 },
  lavenderblush: { r: 255, g: 240, b: 245, a: 1 },
  mintcream: { r: 245, g: 255, b: 250, a: 1 },
  azure: { r: 240, g: 255, b: 255, a: 1 },
  honeydew: { r: 240, g: 255, b: 240, a: 1 },
  cornsilk: { r: 255, g: 248, b: 220, a: 1 },
  lemonchiffon: { r: 255, g: 250, b: 205, a: 1 },
  lightyellow: { r: 255, g: 255, b: 224, a: 1 },
  yellow: { r: 255, g: 255, b: 0, a: 1 },
  lime: { r: 0, g: 255, b: 0, a: 1 },
  cyan: { r: 0, g: 255, b: 255, a: 1 },
  aqua: { r: 0, g: 255, b: 255, a: 1 },
  magenta: { r: 255, g: 0, b: 255, a: 1 },
  fuchsia: { r: 255, g: 0, b: 255, a: 1 },
  orange: { r: 255, g: 165, b: 0, a: 1 },
  darkorange: { r: 255, g: 140, b: 0, a: 1 },
  orangered: { r: 255, g: 69, b: 0, a: 1 },
  gold: { r: 255, g: 215, b: 0, a: 1 },
  pink: { r: 255, g: 192, b: 203, a: 1 },
  lightpink: { r: 255, g: 182, b: 193, a: 1 },
  hotpink: { r: 255, g: 105, b: 180, a: 1 },
};

const VOID_HTML_TAGS = new Set([
  'area',
  'base',
  'br',
  'col',
  'embed',
  'hr',
  'img',
  'input',
  'link',
  'meta',
  'param',
  'source',
  'track',
  'wbr',
]);

function clampByte(n: number): number {
  return Math.max(0, Math.min(255, Math.round(n)));
}

function clampAlpha(n: number): number {
  return Math.max(0, Math.min(1, n));
}

function parseRgbChannel(token: string): number | null {
  const trimmed = token.trim();
  if (trimmed.endsWith('%')) {
    const pct = Number.parseFloat(trimmed.slice(0, -1));
    return Number.isFinite(pct) ? clampByte((pct / 100) * 255) : null;
  }
  const num = Number.parseFloat(trimmed);
  return Number.isFinite(num) ? clampByte(num) : null;
}

function parseAlphaToken(token: string): number | null {
  const trimmed = token.trim();
  if (trimmed.endsWith('%')) {
    const pct = Number.parseFloat(trimmed.slice(0, -1));
    return Number.isFinite(pct) ? clampAlpha(pct / 100) : null;
  }
  const num = Number.parseFloat(trimmed);
  return Number.isFinite(num) ? clampAlpha(num) : null;
}

function srgbToLinear(c: number): number {
  const s = c / 255;
  return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

function getRelativeLuminance(r: number, g: number, b: number): number {
  return 0.2126 * srgbToLinear(r) + 0.7152 * srgbToLinear(g) + 0.0722 * srgbToLinear(b);
}

function getPerceivedBrightness(r: number, g: number, b: number): number {
  return 0.299 * r + 0.587 * g + 0.114 * b;
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  if (max === min) {
    return [0, 0, l];
  }
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === rn) {
    h = (gn - bn) / d + (gn < bn ? 6 : 0);
  } else if (max === gn) {
    h = (bn - rn) / d + 2;
  } else {
    h = (rn - gn) / d + 4;
  }
  return [h / 6, s, l];
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  if (s === 0) {
    const v = clampByte(l * 255);
    return [v, v, v];
  }
  const hue2rgb = (p: number, q: number, t: number) => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return [
    clampByte(hue2rgb(p, q, h + 1 / 3) * 255),
    clampByte(hue2rgb(p, q, h) * 255),
    clampByte(hue2rgb(p, q, h - 1 / 3) * 255),
  ];
}

function formatColor({ r, g, b, a }: RgbaColor): string {
  if (a < 0.999) {
    const alpha = Math.round(a * 1000) / 1000;
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }
  const toHex = (n: number) => n.toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

/**
 * Parses common CSS color formats (`#rgb`, `#rrggbb`, `#rgba`, `#rrggbbaa`,
 * `rgb()`, `rgba()`, and named CSS/Word colors) into RGBA components.
 */
export function parseCssColor(raw: string): RgbaColor | null {
  if (!raw) return null;
  const cleaned = raw.replace(/!important/gi, '').trim().toLowerCase();
  if (!cleaned) return null;

  if (NAMED_CSS_COLORS[cleaned]) {
    return { ...NAMED_CSS_COLORS[cleaned] };
  }

  if (cleaned.startsWith('#')) {
    const hex = cleaned.slice(1);
    if (!/^[0-9a-f]+$/.test(hex)) return null;
    if (hex.length === 3 || hex.length === 4) {
      const r = Number.parseInt(hex[0] + hex[0], 16);
      const g = Number.parseInt(hex[1] + hex[1], 16);
      const b = Number.parseInt(hex[2] + hex[2], 16);
      const a = hex.length === 4 ? Number.parseInt(hex[3] + hex[3], 16) / 255 : 1;
      return { r, g, b, a };
    }
    if (hex.length === 6 || hex.length === 8) {
      const r = Number.parseInt(hex.slice(0, 2), 16);
      const g = Number.parseInt(hex.slice(2, 4), 16);
      const b = Number.parseInt(hex.slice(4, 6), 16);
      const a = hex.length === 8 ? Number.parseInt(hex.slice(6, 8), 16) / 255 : 1;
      return { r, g, b, a };
    }
    return null;
  }

  const rgbMatch = /^rgba?\((.+)\)$/.exec(cleaned);
  if (rgbMatch) {
    const inner = rgbMatch[1].trim();
    let channelsPart = inner;
    let alphaPart: string | null = null;
    if (inner.includes('/')) {
      const slashIdx = inner.indexOf('/');
      channelsPart = inner.slice(0, slashIdx).trim();
      alphaPart = inner.slice(slashIdx + 1).trim();
    }
    const parts = channelsPart.includes(',')
      ? channelsPart.split(',').map((s) => s.trim())
      : channelsPart.split(/\s+/).filter(Boolean);
    if (parts.length !== 3 && parts.length !== 4) return null;

    const r = parseRgbChannel(parts[0]);
    const g = parseRgbChannel(parts[1]);
    const b = parseRgbChannel(parts[2]);
    if (r === null || g === null || b === null) return null;

    let a = 1;
    if (alphaPart !== null) {
      const parsedAlpha = parseAlphaToken(alphaPart);
      if (parsedAlpha === null) return null;
      a = parsedAlpha;
    } else if (parts.length === 4) {
      const parsedAlpha = parseAlphaToken(parts[3]);
      if (parsedAlpha === null) return null;
      a = parsedAlpha;
    }
    return { r, g, b, a };
  }

  return null;
}

/**
 * Returns true when the color is a white, off-white, or light neutral page/card
 * background that should become transparent on a dark surface.
 */
export function isNearWhiteNeutral(rawColor: string): boolean {
  const c = parseCssColor(rawColor);
  if (!c || c.a < 0.25) return false;
  const max = Math.max(c.r, c.g, c.b);
  const min = Math.min(c.r, c.g, c.b);
  const saturationDiff = max - min;
  return max >= 232 && min >= 220 && saturationDiff <= 24;
}

/**
 * Returns true when the color is a bright colored highlight (e.g. yellow, cyan,
 * pastel pink/green marker highlight) whose foreground text must remain dark.
 */
export function isLightColoredHighlight(rawColor: string): boolean {
  const c = parseCssColor(rawColor);
  if (!c || c.a < 0.35) return false;
  if (isNearWhiteNeutral(rawColor)) return false;
  return getPerceivedBrightness(c.r, c.g, c.b) >= 145;
}

/**
 * Lifts dark text colors so they maintain crisp legibility against dark slate
 * surfaces (`#0f172a` / `#131c31`) while preserving hue identity.
 */
export function liftDarkColorForDarkBg(rawColor: string): string {
  const c = parseCssColor(rawColor);
  if (!c || c.a < 0.1) return rawColor;

  const hasImportant = /!important/i.test(rawColor);
  const chroma = Math.max(c.r, c.g, c.b) - Math.min(c.r, c.g, c.b);
  const lum = getRelativeLuminance(c.r, c.g, c.b);
  const perceived = getPerceivedBrightness(c.r, c.g, c.b) / 255;

  let adapted: RgbaColor | null = null;
  if (chroma <= 26) {
    if (perceived < 0.28) {
      adapted = { r: 241, g: 245, b: 249, a: c.a };
    } else if (perceived < 0.56) {
      adapted = { r: 203, g: 213, b: 225, a: c.a };
    }
  } else if (lum < 0.30 || perceived < 0.52) {
    const [h, s, origL] = rgbToHsl(c.r, c.g, c.b);
    const targetSat = Math.min(s, 0.88);
    let lo = origL;
    let hi = 0.88;
    let bestRgb: [number, number, number] = hslToRgb(h, targetSat, hi);
    for (let i = 0; i < 12; i++) {
      const mid = (lo + hi) / 2;
      const candidate = hslToRgb(h, targetSat, mid);
      const candLum = getRelativeLuminance(candidate[0], candidate[1], candidate[2]);
      const candPerceived = getPerceivedBrightness(candidate[0], candidate[1], candidate[2]) / 255;
      if (candLum >= 0.31 && candPerceived >= 0.54) {
        bestRgb = candidate;
        hi = mid;
      } else {
        lo = mid;
      }
    }
    adapted = { r: bestRgb[0], g: bestRgb[1], b: bestRgb[2], a: c.a };
  }

  if (!adapted) return rawColor;
  return hasImportant ? `${formatColor(adapted)} !important` : formatColor(adapted);
}

function splitCssDeclarations(styleText: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < styleText.length; i++) {
    const ch = styleText[i];
    if (ch === '(') depth++;
    else if (ch === ')' && depth > 0) depth--;
    else if (ch === ';' && depth === 0) {
      const chunk = styleText.slice(start, i).trim();
      if (chunk) parts.push(chunk);
      start = i + 1;
    }
  }
  const tail = styleText.slice(start).trim();
  if (tail) parts.push(tail);
  return parts;
}

function adaptStyleDeclarations(
  styleText: string,
  inheritedHighlight: boolean
): { adapted: string; selfHasHighlight: boolean } {
  const decls = splitCssDeclarations(styleText);
  const parsedDecls: Array<{ prop: string; rawProp: string; value: string }> = [];
  let selfHasHighlight = false;

  for (const decl of decls) {
    const colonIdx = decl.indexOf(':');
    if (colonIdx === -1) continue;
    const rawProp = decl.slice(0, colonIdx).trim();
    const prop = rawProp.toLowerCase();
    const value = decl.slice(colonIdx + 1).trim();
    if ((prop === 'background-color' || prop === 'background') && !/url\(|gradient\(/i.test(value)) {
      if (isLightColoredHighlight(value)) {
        selfHasHighlight = true;
      }
    }
    parsedDecls.push({ prop, rawProp, value });
  }

  const keepDarkText = inheritedHighlight || selfHasHighlight;
  const output: string[] = [];

  for (const { prop, rawProp, value } of parsedDecls) {
    if (prop === 'background-color' || prop === 'background') {
      if (!/url\(|gradient\(/i.test(value) && isNearWhiteNeutral(value)) {
        const imp = /!important/i.test(value) ? ' !important' : '';
        output.push(`${rawProp}: transparent${imp}`);
        continue;
      }
    } else if (prop === 'color' && !keepDarkText) {
      output.push(`${rawProp}: ${liftDarkColorForDarkBg(value)}`);
      continue;
    } else if (
      (prop === 'border-color' ||
        prop === 'border-top-color' ||
        prop === 'border-right-color' ||
        prop === 'border-bottom-color' ||
        prop === 'border-left-color') &&
      isVeryDarkNeutral(value)
    ) {
      output.push(`${rawProp}: rgba(148, 163, 184, 0.35)`);
      continue;
    }
    output.push(`${rawProp}: ${value}`);
  }

  return { adapted: output.join('; '), selfHasHighlight };
}

function isVeryDarkNeutral(rawColor: string): boolean {
  const c = parseCssColor(rawColor);
  if (!c || c.a < 0.35) return false;
  const max = Math.max(c.r, c.g, c.b);
  const min = Math.min(c.r, c.g, c.b);
  return max - min <= 20 && getPerceivedBrightness(c.r, c.g, c.b) <= 65;
}

function adaptCssBlockText(cssText: string): string {
  return cssText.replace(/\{([^{}]*)\}/g, (_match, body: string) => {
    const { adapted } = adaptStyleDeclarations(body, false);
    return `{ ${adapted} }`;
  });
}

function findAttrMatch(attrs: string, attrName: string) {
  const re = new RegExp(`(^|\\s)(${attrName})\\s*=\\s*("([^"]*)"|'([^']*)')`, 'i');
  return re.exec(attrs);
}

function replaceAttrValue(attrs: string, attrName: string, newValue: string | null): string {
  const re = new RegExp(`(^|\\s)(${attrName})\\s*=\\s*("([^"]*)"|'([^']*)')`, 'i');
  return attrs.replace(re, (_m, lead: string, key: string, quoted: string) => {
    if (newValue === null) return '';
    const quoteChar = quoted.startsWith("'") ? "'" : '"';
    return `${lead}${key}=${quoteChar}${newValue}${quoteChar}`;
  });
}

/**
 * Rewrites HTML markup so near-white inline backgrounds become transparent,
 * dark text colors become legible on dark backgrounds, and colored marker
 * highlights retain dark text inside them. `<script>` contents are left untouched.
 */
export function adaptHtmlForDarkMode(html: string): string {
  if (!html) return '';

  // Temporarily shield comments, <script>, and <style> blocks (adapt <style> rules).
  const preservedBlocks: string[] = [];
  const shielded = html.replace(
    /<!--[\s\S]*?-->|<script\b[^>]*>[\s\S]*?<\/script>|<style\b([^>]*)>([\s\S]*?)<\/style>/gi,
    (fullMatch, styleAttrs?: string, styleBody?: string) => {
      const idx = preservedBlocks.length;
      if (styleBody !== undefined) {
        const adaptedCss = adaptCssBlockText(styleBody);
        preservedBlocks.push(`<style${styleAttrs || ''}>${adaptedCss}</style>`);
      } else {
        preservedBlocks.push(fullMatch);
      }
      return `\u0000BSIS_BLOCK_${idx}\u0000`;
    }
  );

  const highlightStack: Array<{ tag: string; hasLightHighlight: boolean }> = [];

  const adaptedTags = shielded.replace(/<(\/?)([a-zA-Z0-9:-]+)([^>]*)>/g, (full, slash: string, rawTag: string, rawAttrs: string) => {
    const tag = rawTag.toLowerCase();
    if (slash) {
      for (let i = highlightStack.length - 1; i >= 0; i--) {
        if (highlightStack[i].tag === tag) {
          highlightStack.length = i;
          break;
        }
      }
      return full;
    }

    const isSelfClosing = VOID_HTML_TAGS.has(tag) || /\/\s*$/.test(rawAttrs);
    const inheritedHighlight = highlightStack.some((entry) => entry.hasLightHighlight);

    let nextAttrs = rawAttrs;
    let selfHasHighlight = false;

    const bgColorMatch = findAttrMatch(nextAttrs, 'bgcolor');
    if (bgColorMatch) {
      const bgVal = bgColorMatch[4] ?? bgColorMatch[5] ?? '';
      if (isNearWhiteNeutral(bgVal)) {
        nextAttrs = replaceAttrValue(nextAttrs, 'bgcolor', null);
      } else if (isLightColoredHighlight(bgVal)) {
        selfHasHighlight = true;
      }
    }

    const styleMatch = findAttrMatch(nextAttrs, 'style');
    if (styleMatch) {
      const styleVal = styleMatch[4] ?? styleMatch[5] ?? '';
      const result = adaptStyleDeclarations(styleVal, inheritedHighlight || selfHasHighlight);
      selfHasHighlight = selfHasHighlight || result.selfHasHighlight;
      nextAttrs = replaceAttrValue(nextAttrs, 'style', result.adapted);
    }

    if (!(inheritedHighlight || selfHasHighlight)) {
      const colorAttrMatch = findAttrMatch(nextAttrs, 'color');
      if (colorAttrMatch && tag === 'font') {
        const colorVal = colorAttrMatch[4] ?? colorAttrMatch[5] ?? '';
        nextAttrs = replaceAttrValue(nextAttrs, 'color', liftDarkColorForDarkBg(colorVal));
      }
    }

    if (!isSelfClosing) {
      highlightStack.push({ tag, hasLightHighlight: selfHasHighlight });
    }

    return `<${rawTag}${nextAttrs}>`;
  });

  return adaptedTags.replace(/\u0000BSIS_BLOCK_(\d+)\u0000/g, (_m, idxStr: string) => {
    return preservedBlocks[Number.parseInt(idxStr, 10)] ?? '';
  });
}

const DARK_IFRAME_BASE_STYLE = `<style id="bsis-dark-mode-base">
  :root { color-scheme: dark; }
  html, body { background-color: #0f172a; color: #f1f5f9; }
  a { color: #60a5fa; }
  blockquote { border-left-color: rgba(148, 163, 184, 0.4); color: #cbd5e1; }
  pre, code { background-color: rgba(15, 23, 42, 0.85); color: #e2e8f0; border-color: rgba(148, 163, 184, 0.25); }
  th, td { border-color: rgba(148, 163, 184, 0.28); }
  hr { border-color: rgba(148, 163, 184, 0.25); }
</style>`;

/**
 * Builds the `srcDoc` HTML for embedded HTML post iframes in Light or Dark Mode.
 */
export function buildPostIframeHtml(content: string, isDark: boolean): string {
  if (!content) return '';
  const trimmed = content.trim();
  const isFullDocument = /^<html\b|^<!doctype\b/i.test(trimmed);

  if (!isDark) {
    if (isFullDocument) return content;
    return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>body{font-family:sans-serif;padding:20px;line-height:1.6;color:#1e293b;margin:0;}</style></head><body>${content}</body></html>`;
  }

  const adapted = adaptHtmlForDarkMode(content);
  if (isFullDocument) {
    if (/<head\b[^>]*>/i.test(adapted)) {
      return adapted.replace(/<head\b([^>]*)>/i, `<head$1>${DARK_IFRAME_BASE_STYLE}`);
    }
    if (/<html\b[^>]*>/i.test(adapted)) {
      return adapted.replace(/<html\b([^>]*)>/i, `<html$1><head>${DARK_IFRAME_BASE_STYLE}</head>`);
    }
    return `${DARK_IFRAME_BASE_STYLE}${adapted}`;
  }

  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>body{font-family:sans-serif;padding:20px;line-height:1.6;margin:0;background-color:#0f172a;color:#f1f5f9;}</style>${DARK_IFRAME_BASE_STYLE}</head><body>${adapted}</body></html>`;
}

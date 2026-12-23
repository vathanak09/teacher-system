import {
  LXGW_WENKAI_FONT_FAMILY,
  TONEOZ_PINYIN_WENKAI_FONT_FAMILY,
  ensureWenKaiWebFontsLoaded,
  extractPrimaryFontName,
  isPreloadedOrSystemFont,
  loadGoogleFontFamily,
} from './editorFonts';

export type ScriptLangKey = 'km' | 'en' | 'zh';

export interface SingleLangTypography {
  /** CSS font-family string; empty string means inherit/default */
  fontFamily: string;
  /** Font size in pt (PrintDoc) or px (Post viewer / Word Style); null means inherit/default */
  fontSize: number | null;
}

export interface MultiLangTypographyConfig {
  enabled: boolean;
  km: SingleLangTypography;
  en: SingleLangTypography;
  zh: SingleLangTypography;
}

export interface ScriptTextRun {
  lang: ScriptLangKey | null;
  text: string;
  /** UTF-16 code unit start offset in the input string */
  start: number;
  /** UTF-16 code unit length in the input string */
  length: number;
}

export const VIEWER_LANG_TYPOGRAPHY_STORAGE_KEY = 'bsis_post_viewer_lang_typo_v1';

export const DEFAULT_PRINT_LANG_TYPOGRAPHY: MultiLangTypographyConfig = {
  enabled: false,
  km: {
    fontFamily: "'Kantumruy Pro', sans-serif",
    fontSize: 11,
  },
  en: {
    fontFamily: "'Inter', sans-serif",
    fontSize: 11,
  },
  zh: {
    fontFamily: LXGW_WENKAI_FONT_FAMILY,
    fontSize: 15,
  },
};

export const DEFAULT_VIEWER_LANG_TYPOGRAPHY: MultiLangTypographyConfig = {
  enabled: false,
  km: {
    fontFamily: "'Kantumruy Pro', sans-serif",
    fontSize: 16,
  },
  en: {
    fontFamily: "'Inter', sans-serif",
    fontSize: 16,
  },
  zh: {
    fontFamily: LXGW_WENKAI_FONT_FAMILY,
    fontSize: 22,
  },
};

export const LANG_TYPOGRAPHY_META: Record<
  ScriptLangKey,
  { labelKh: string; shortLabel: string; sample: string; defaultFont: string }
> = {
  km: {
    labelKh: 'ភាសាខ្មែរ (Khmer)',
    shortLabel: 'ខ្មែរ',
    sample: 'ភាសាខ្មែរ ១២៣',
    defaultFont: "'Kantumruy Pro', sans-serif",
  },
  en: {
    labelKh: 'ភាសាអង់គ្លេស (English)',
    shortLabel: 'EN',
    sample: 'English ABC 123',
    defaultFont: "'Inter', sans-serif",
  },
  zh: {
    labelKh: 'ភាសាចិន (Chinese)',
    shortLabel: '中文',
    sample: '中文学习 拼音',
    defaultFont: LXGW_WENKAI_FONT_FAMILY,
  },
};

export function createDefaultLangTypography(unit: 'pt' | 'px' = 'pt'): MultiLangTypographyConfig {
  const base = unit === 'pt' ? DEFAULT_PRINT_LANG_TYPOGRAPHY : DEFAULT_VIEWER_LANG_TYPOGRAPHY;
  return {
    enabled: false,
    km: { ...base.km },
    en: { ...base.en },
    zh: { ...base.zh },
  };
}

export function normalizeMultiLangTypography(
  raw: Partial<MultiLangTypographyConfig> | null | undefined,
  unit: 'pt' | 'px' = 'pt'
): MultiLangTypographyConfig {
  const def = createDefaultLangTypography(unit);
  if (!raw || typeof raw !== 'object') return def;
  const minSize = unit === 'pt' ? 3 : 10;
  const maxSize = unit === 'pt' ? 72 : 64;

  const normSingle = (
    item: Partial<SingleLangTypography> | undefined,
    fallback: SingleLangTypography
  ): SingleLangTypography => {
    if (!item || typeof item !== 'object') return { ...fallback };
    const fontFamily =
      typeof item.fontFamily === 'string' ? item.fontFamily.trim() : fallback.fontFamily;
    let fontSize: number | null = fallback.fontSize;
    if (item.fontSize === null) {
      fontSize = null;
    } else if (typeof item.fontSize === 'number' && Number.isFinite(item.fontSize)) {
      fontSize = Math.max(minSize, Math.min(maxSize, Math.round(item.fontSize * 2) / 2));
    }
    return { fontFamily, fontSize };
  };

  return {
    enabled: Boolean(raw.enabled),
    km: normSingle(raw.km, def.km),
    en: normSingle(raw.en, def.en),
    zh: normSingle(raw.zh, def.zh),
  };
}

export function hasActiveLangTypography(
  cfg: MultiLangTypographyConfig | null | undefined
): boolean {
  if (!cfg || !cfg.enabled) return false;
  return (['km', 'en', 'zh'] as ScriptLangKey[]).some(
    (k) => Boolean(cfg[k]?.fontFamily?.trim()) || cfg[k]?.fontSize !== null
  );
}

/**
 * Classifies a Unicode code point into Khmer ('km'), Chinese/CJK ('zh'),
 * English/Latin ('en'), or 'neutral' (whitespace / shared punctuation).
 */
export function classifyCodePointScript(cp: number): ScriptLangKey | 'neutral' {
  // Khmer script + Khmer symbols (includes Khmer digits U+17E0-U+17E9)
  if ((cp >= 0x1780 && cp <= 0x17ff) || (cp >= 0x19e0 && cp <= 0x19ff)) {
    return 'km';
  }
  // Chinese / CJK Unified Ideographs, Extensions, Radicals, CJK Punctuation, Bopomofo, Fullwidth, IVS selectors (for ToneOZ Pinyin!)
  if (
    (cp >= 0x4e00 && cp <= 0x9fff) ||
    (cp >= 0x3400 && cp <= 0x4dbf) ||
    (cp >= 0x3000 && cp <= 0x303f) ||
    (cp >= 0x3100 && cp <= 0x312f) ||
    (cp >= 0x31a0 && cp <= 0x31bf) ||
    (cp >= 0x2e80 && cp <= 0x2eff) ||
    (cp >= 0x2f00 && cp <= 0x2fdf) ||
    (cp >= 0xf900 && cp <= 0xfaff) ||
    (cp >= 0xff00 && cp <= 0xffef) ||
    (cp >= 0x20000 && cp <= 0x323af) ||
    (cp >= 0xe0100 && cp <= 0xe01ef)
  ) {
    return 'zh';
  }
  // English / Latin letters, Latin Extended (including Pinyin Latin tone marks), and ASCII digits
  if (
    (cp >= 0x0041 && cp <= 0x005a) || // A-Z
    (cp >= 0x0061 && cp <= 0x007a) || // a-z
    (cp >= 0x0030 && cp <= 0x0039) || // 0-9
    (cp >= 0x00c0 && cp <= 0x024f) || // Latin-1 Supplement + Extended-A/B (āáǎà etc.)
    (cp >= 0x1e00 && cp <= 0x1eff)    // Latin Extended Additional
  ) {
    return 'en';
  }
  return 'neutral';
}

/**
 * Splits a string into contiguous runs tagged as 'km', 'en', 'zh', or null (purely neutral).
 * Preserves exact UTF-16 start/length offsets so it works with both DOM Text nodes and Quill Deltas.
 * Surrogate pairs and ToneOZ IVS variation selectors stay tightly bound to their base character.
 */
export function splitTextByScriptRuns(text: string): ScriptTextRun[] {
  if (!text) return [];
  const chars: Array<{ ch: string; start: number; len: number; kind: ScriptLangKey | 'neutral' }> = [];

  let offset = 0;
  for (const ch of text) {
    const cp = ch.codePointAt(0) ?? 0;
    const len = ch.length; // 1 for BMP, 2 for astral/IVS surrogate pairs
    chars.push({
      ch,
      start: offset,
      len,
      kind: classifyCodePointScript(cp),
    });
    offset += len;
  }

  // Resolve neutral characters (spaces/punctuation) to adjacent script so punctuation doesn't fragment runs
  const resolved: Array<ScriptLangKey | null> = new Array(chars.length).fill(null);
  let lastStrong: ScriptLangKey | null = null;
  for (let i = 0; i < chars.length; i++) {
    const k = chars[i].kind;
    if (k !== 'neutral') {
      lastStrong = k;
      resolved[i] = k;
    } else if (lastStrong) {
      // If neutral is immediately followed by a different strong script AND preceded by whitespace,
      // keep leading spaces neutral/attached to previous cleanly
      resolved[i] = lastStrong;
    }
  }
  // Backfill leading neutrals before the first strong character
  let nextStrong: ScriptLangKey | null = null;
  for (let i = chars.length - 1; i >= 0; i--) {
    if (resolved[i] !== null) {
      nextStrong = resolved[i];
    } else if (nextStrong !== null) {
      resolved[i] = nextStrong;
    }
  }

  const runs: ScriptTextRun[] = [];
  for (let i = 0; i < chars.length; i++) {
    const lang = resolved[i];
    const c = chars[i];
    const prev = runs[runs.length - 1];
    if (prev && prev.lang === lang) {
      prev.text += c.ch;
      prev.length += c.len;
    } else {
      runs.push({
        lang,
        text: c.ch,
        start: c.start,
        length: c.len,
      });
    }
  }
  return runs;
}

export function loadLangTypographyFonts(cfg: MultiLangTypographyConfig | null | undefined): void {
  if (typeof document === 'undefined' || !cfg) return;
  ensureWenKaiWebFontsLoaded();
  for (const k of ['km', 'en', 'zh'] as ScriptLangKey[]) {
    const fam = cfg[k]?.fontFamily || '';
    if (!fam) continue;
    const primary = extractPrimaryFontName(fam);
    if (primary && !isPreloadedOrSystemFont(primary)) {
      loadGoogleFontFamily(primary);
    }
  }
}

/**
 * Computes CSS custom properties for a container element so per-language font & size
 * scale proportionally inside paragraphs AND headings while matching exact pt/px on body text.
 */
export function buildLangTypographyCssVars(
  cfg: MultiLangTypographyConfig | null | undefined,
  baseSize: number
): Record<string, string> {
  if (!hasActiveLangTypography(cfg) || !cfg) return {};
  const safeBase = Number.isFinite(baseSize) && baseSize > 0 ? baseSize : 12;
  const vars: Record<string, string> = {};

  for (const k of ['km', 'en', 'zh'] as ScriptLangKey[]) {
    const item = cfg[k];
    if (item?.fontFamily?.trim()) {
      vars[`--bsis-lang-${k}-font`] = item.fontFamily.trim();
    }
    if (item?.fontSize !== null && Number.isFinite(item?.fontSize)) {
      const ratio = Math.max(0.4, Math.min(4, Number(item.fontSize) / safeBase));
      vars[`--bsis-lang-${k}-scale`] = ratio.toFixed(4);
    }
  }
  return vars;
}

/**
 * Shared CSS rules that turn `<span data-bsis-lang="km|en|zh">` into live per-language
 * typography driven by `--bsis-lang-*-font` and `--bsis-lang-*-scale`.
 * Selection-scoped inline spans (`data-bsis-lang-local`) and OFF-protected spans
 * (`data-bsis-no-lang="true"`) are excluded so per-selection styles always win cleanly.
 */
export const LANG_TYPOGRAPHY_CSS_RULES = `
[data-bsis-lang-active="true"] span[data-bsis-lang="km"]:not([data-bsis-lang-local]):not([data-bsis-no-lang="true"]) {
  font-family: var(--bsis-lang-km-font, inherit) !important;
  font-size: calc(var(--bsis-lang-km-scale, 1) * 1em) !important;
}
[data-bsis-lang-active="true"] span[data-bsis-lang="en"]:not([data-bsis-lang-local]):not([data-bsis-no-lang="true"]) {
  font-family: var(--bsis-lang-en-font, inherit) !important;
  font-size: calc(var(--bsis-lang-en-scale, 1) * 1em) !important;
}
[data-bsis-lang-active="true"] span[data-bsis-lang="zh"]:not([data-bsis-lang-local]):not([data-bsis-no-lang="true"]) {
  font-family: var(--bsis-lang-zh-font, inherit) !important;
  font-size: calc(var(--bsis-lang-zh-scale, 1) * 1em) !important;
}
`;

const SKIP_WRAP_TAGS = new Set([
  'SCRIPT',
  'STYLE',
  'NOSCRIPT',
  'TEXTAREA',
  'INPUT',
  'SELECT',
  'OPTION',
  'PRE',
  'CODE',
  'SVG',
  'MATH',
]);

/**
 * Unwraps any previously generated page-level `<span data-bsis-lang="...">` wrappers cleanly,
 * leaving selection-scoped `[data-bsis-lang-local]` and `[data-bsis-no-lang="true"]` intact.
 */
export function stripLangSpansFromRoot(root: HTMLElement): void {
  const existing = Array.from(
    root.querySelectorAll('span[data-bsis-lang]:not([data-bsis-lang-local])')
  );
  for (const span of existing) {
    const parent = span.parentNode;
    if (!parent) continue;
    while (span.firstChild) {
      parent.insertBefore(span.firstChild, span);
    }
    parent.removeChild(span);
  }
  root.normalize();
}

/**
 * Tags mixed-language text nodes inside `root` with `<span data-bsis-lang="km|en|zh">`.
 * Idempotent: always unwraps previous auto-spans first so it never nests spans.
 */
export function tagLangSpansInRoot(
  root: HTMLElement,
  cfg?: MultiLangTypographyConfig | null
): void {
  stripLangSpansFromRoot(root);
  const doc = root.ownerDocument || document;

  const activeSet = new Set<ScriptLangKey>(
    cfg
      ? (['km', 'en', 'zh'] as ScriptLangKey[]).filter(
          (k) => Boolean(cfg[k]?.fontFamily?.trim()) || cfg[k]?.fontSize !== null
        )
      : ['km', 'en', 'zh']
  );
  if (activeSet.size === 0) return;

  const textNodes: Text[] = [];
  const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      const val = node.nodeValue;
      if (!val || !val.trim()) return NodeFilter.FILTER_REJECT;
      let cur: Node | null = node.parentNode;
      while (cur && cur !== root) {
        if (cur.nodeType === Node.ELEMENT_NODE) {
          const el = cur as HTMLElement;
          if (SKIP_WRAP_TAGS.has(el.tagName)) return NodeFilter.FILTER_REJECT;
          if (el.getAttribute('data-bsis-no-lang') === 'true') return NodeFilter.FILTER_REJECT;
          if (el.hasAttribute('data-bsis-lang-local')) return NodeFilter.FILTER_REJECT;
        }
        cur = cur.parentNode;
      }
      return NodeFilter.FILTER_ACCEPT;
    },
  });

  let n = walker.nextNode();
  while (n) {
    textNodes.push(n as Text);
    n = walker.nextNode();
  }

  for (const textNode of textNodes) {
    const raw = textNode.nodeValue || '';
    const runs = splitTextByScriptRuns(raw);
    if (runs.length === 0) continue;
    const hasRelevant = runs.some((r) => r.lang !== null && activeSet.has(r.lang));
    if (!hasRelevant) continue;

    const frag = doc.createDocumentFragment();
    for (const run of runs) {
      if (run.lang && activeSet.has(run.lang)) {
        const span = doc.createElement('span');
        span.setAttribute('data-bsis-lang', run.lang);
        span.className = `bsis-lang-run bsis-lang-${run.lang}`;
        span.textContent = run.text;
        frag.appendChild(span);
      } else {
        frag.appendChild(doc.createTextNode(run.text));
      }
    }
    textNode.parentNode?.replaceChild(frag, textNode);
  }
}

/**
 * Pure HTML-string transformer that wraps Khmer, English, and Chinese runs into
 * `<span data-bsis-lang="km|en|zh">` cleanly in the browser without touching tags/attributes.
 */
export function applyLangSpansToHtml(
  html: string,
  cfg: MultiLangTypographyConfig | null | undefined
): string {
  if (!html) return html;
  if (!hasActiveLangTypography(cfg)) {
    // Still strip stale spans only if present? Leave untouched when disabled for performance
    return html;
  }
  if (typeof document === 'undefined') return html;
  try {
    const container = document.createElement('div');
    container.innerHTML = html;
    tagLangSpansInRoot(container, cfg);
    return container.innerHTML;
  } catch {
    return html;
  }
}

export function stripLangSpansFromHtml(html: string): string {
  if (!html || !html.includes('data-bsis-lang')) return html;
  if (typeof document === 'undefined') return html;
  try {
    const container = document.createElement('div');
    container.innerHTML = html;
    stripLangSpansFromRoot(container);
    return container.innerHTML;
  } catch {
    return html;
  }
}

/**
 * Generates self-contained <style> + <script> HTML snippet to inject into sandboxed iframes
 * (HTML Style posts & Google Docs preview iframes) so per-language font & size work identically.
 */
export function buildIframeLangTypographyInjection(
  cfg: MultiLangTypographyConfig | null | undefined,
  baseSizePx = 16
): string {
  if (!hasActiveLangTypography(cfg) || !cfg) return '';
  const safeBase = Number.isFinite(baseSizePx) && baseSizePx > 0 ? baseSizePx : 16;
  const rules: string[] = [];
  const activeLangs: ScriptLangKey[] = [];
  const extraGoogleLinks: string[] = [];

  for (const k of ['km', 'en', 'zh'] as ScriptLangKey[]) {
    const item = cfg[k];
    const decls: string[] = [];
    if (item?.fontFamily?.trim()) {
      const cleanFam = item.fontFamily.replace(/[;{}<>]/g, '').trim();
      decls.push(`font-family: ${cleanFam} !important;`);
      const primary = extractPrimaryFontName(cleanFam);
      if (primary && !isPreloadedOrSystemFont(primary)) {
        const enc = encodeURIComponent(primary).replace(/%20/g, '+');
        extraGoogleLinks.push(
          `<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=${enc}:wght@300;400;500;600;700&display=swap" />`
        );
      }
    }
    if (item?.fontSize !== null && Number.isFinite(item?.fontSize)) {
      const ratio = Math.max(0.4, Math.min(4, Number(item.fontSize) / safeBase));
      decls.push(`font-size: calc(${ratio.toFixed(4)} * 1em) !important;`);
    }
    if (decls.length > 0) {
      activeLangs.push(k);
      rules.push(`span[data-bsis-lang="${k}"] { ${decls.join(' ')} }`);
    }
  }

  if (activeLangs.length === 0) return '';

  const activeJson = JSON.stringify(activeLangs);
  return `${extraGoogleLinks.join('')}<style id="bsis-iframe-lang-typo-css">${rules.join('\n')}</style><script id="bsis-iframe-lang-typo-js">(function(){
var active=${activeJson};
var activeMap={};for(var a=0;a<active.length;a++)activeMap[active[a]]=true;
var skip={SCRIPT:1,STYLE:1,NOSCRIPT:1,TEXTAREA:1,INPUT:1,SELECT:1,OPTION:1,PRE:1,CODE:1,SVG:1,MATH:1};
function cls(cp){
  if((cp>=0x1780&&cp<=0x17FF)||(cp>=0x19E0&&cp<=0x19FF))return'km';
  if((cp>=0x4E00&&cp<=0x9FFF)||(cp>=0x3400&&cp<=0x4DBF)||(cp>=0x3000&&cp<=0x303F)||(cp>=0x3100&&cp<=0x312F)||(cp>=0x2E80&&cp<=0x2EFF)||(cp>=0xF900&&cp<=0xFAFF)||(cp>=0xFF00&&cp<=0xFFEF)||(cp>=0x20000&&cp<=0x323AF)||(cp>=0xE0100&&cp<=0xE01EF))return'zh';
  if((cp>=0x41&&cp<=0x5A)||(cp>=0x61&&cp<=0x7A)||(cp>=0x30&&cp<=0x39)||(cp>=0xC0&&cp<=0x24F)||(cp>=0x1E00&&cp<=0x1EFF))return'en';
  return'n';
}
function run(){
  if(!document.body)return;
  var nodes=[];
  var w=document.createTreeWalker(document.body,4,{acceptNode:function(nd){
    if(!nd.nodeValue||!nd.nodeValue.trim())return 2;
    var p=nd.parentNode;
    while(p&&p!==document.body){
      if(p.nodeType===1&&(skip[p.tagName]||p.getAttribute('data-bsis-lang')))return 2;
      p=p.parentNode;
    }
    return 1;
  }});
  var cur;while((cur=w.nextNode()))nodes.push(cur);
  for(var i=0;i<nodes.length;i++){
    var nd=nodes[i],s=nd.nodeValue||'',arr=Array.from(s),kinds=new Array(arr.length),res=new Array(arr.length),last=null;
    for(var j=0;j<arr.length;j++){var k=cls(arr[j].codePointAt(0)||0);kinds[j]=k;if(k!=='n'){last=k;res[j]=k;}else res[j]=last;}
    var nxt=null;for(var j=arr.length-1;j>=0;j--){if(res[j])nxt=res[j];else if(nxt)res[j]=nxt;}
    var runs=[];for(var j=0;j<arr.length;j++){var lg=res[j];if(runs.length&&runs[runs.length-1].l===lg)runs[runs.length-1].t+=arr[j];else runs.push({l:lg,t:arr[j]});}
    var has=false;for(var r=0;r<runs.length;r++){if(runs[r].l&&activeMap[runs[r].l]){has=true;break;}}
    if(!has)continue;
    var frag=document.createDocumentFragment();
    for(var r=0;r<runs.length;r++){
      if(runs[r].l&&activeMap[runs[r].l]){var sp=document.createElement('span');sp.setAttribute('data-bsis-lang',runs[r].l);sp.textContent=runs[r].t;frag.appendChild(sp);}
      else frag.appendChild(document.createTextNode(runs[r].t));
    }
    if(nd.parentNode)nd.parentNode.replaceChild(frag,nd);
  }
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',run);else run();
})();</script>`;
}

/**
 * React-safe attribute stamper for JSX-rendered print sheets (.print-custom-scope).
 * Never mutates or moves DOM child nodes — only sets/removes `data-bsis-leaf-lang`
 * on leaf elements whose text belongs predominantly to one script (km/en/zh).
 */
export function tagLeafLanguageAttrsInRoot(root: HTMLElement, enabled: boolean): void {
  if (!root) return;
  const existing = root.querySelectorAll('[data-bsis-leaf-lang]');
  if (!enabled) {
    existing.forEach((el) => el.removeAttribute('data-bsis-leaf-lang'));
    return;
  }

  const candidates = root.querySelectorAll('td, th, p, span, div, h1, h2, h3, h4, h5, h6, li, strong, b, em, i, small, label');
  candidates.forEach((node) => {
    const el = node as HTMLElement;
    if (el.children.length > 0) {
      if (el.hasAttribute('data-bsis-leaf-lang')) el.removeAttribute('data-bsis-leaf-lang');
      return;
    }
    const txt = (el.textContent || '').trim();
    if (!txt) {
      if (el.hasAttribute('data-bsis-leaf-lang')) el.removeAttribute('data-bsis-leaf-lang');
      return;
    }
    let km = 0;
    let en = 0;
    let zh = 0;
    for (const ch of txt) {
      const k = classifyCodePointScript(ch.codePointAt(0) ?? 0);
      if (k === 'km') km++;
      else if (k === 'en') en++;
      else if (k === 'zh') zh++;
    }
    const total = km + en + zh;
    if (total === 0) {
      if (el.hasAttribute('data-bsis-leaf-lang')) el.removeAttribute('data-bsis-leaf-lang');
      return;
    }
    // Tag pure or clearly dominant script cells
    let lang: ScriptLangKey | null = null;
    if (zh > 0 && km === 0 && en === 0) lang = 'zh';
    else if (km > 0 && zh === 0 && en === 0) lang = 'km';
    else if (en > 0 && km === 0 && zh === 0) lang = 'en';
    else if (zh / total >= 0.65) lang = 'zh';
    else if (km / total >= 0.65) lang = 'km';
    else if (en / total >= 0.65) lang = 'en';

    if (lang) {
      el.setAttribute('data-bsis-leaf-lang', lang);
    } else if (el.hasAttribute('data-bsis-leaf-lang')) {
      el.removeAttribute('data-bsis-leaf-lang');
    }
  });
}

export function loadSavedViewerLangTypography(): MultiLangTypographyConfig {
  if (typeof window === 'undefined') return createDefaultLangTypography('px');
  try {
    const raw = localStorage.getItem(VIEWER_LANG_TYPOGRAPHY_STORAGE_KEY);
    if (!raw) return createDefaultLangTypography('px');
    return normalizeMultiLangTypography(JSON.parse(raw), 'px');
  } catch {
    return createDefaultLangTypography('px');
  }
}

export function saveViewerLangTypography(cfg: MultiLangTypographyConfig): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(VIEWER_LANG_TYPOGRAPHY_STORAGE_KEY, JSON.stringify(cfg));
  } catch {
    // ignore storage quota errors
  }
}

/**
 * Helper: collects clipped text node slices overlapping `range` inside `root`,
 * ordered end-to-start so splitting text nodes never invalidates earlier offsets.
 */
function collectClippedTextSlicesForRange(
  root: HTMLElement,
  range: Range
): Array<{ node: Text; start: number; end: number }> {
  const doc = root.ownerDocument || document;
  const rawNodes: Text[] = [];
  const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      const text = node as Text;
      const len = text.data.length;
      if (len === 0) return NodeFilter.FILTER_REJECT;
      let cur: Node | null = text.parentNode;
      while (cur && cur !== root) {
        if (cur.nodeType === Node.ELEMENT_NODE && SKIP_WRAP_TAGS.has((cur as HTMLElement).tagName)) {
          return NodeFilter.FILTER_REJECT;
        }
        cur = cur.parentNode;
      }
      try {
        if (!range.intersectsNode(text)) return NodeFilter.FILTER_REJECT;
        if (text === range.startContainer && range.startOffset >= len) {
          return NodeFilter.FILTER_REJECT;
        }
        if (text === range.endContainer && range.endOffset <= 0) {
          return NodeFilter.FILTER_REJECT;
        }
        return NodeFilter.FILTER_ACCEPT;
      } catch {
        return NodeFilter.FILTER_REJECT;
      }
    },
  });

  let n = walker.nextNode();
  while (n) {
    rawNodes.push(n as Text);
    n = walker.nextNode();
  }

  const slices: Array<{ node: Text; start: number; end: number }> = [];
  for (const node of rawNodes) {
    let start = 0;
    let end = node.data.length;
    if (node === range.startContainer) start = range.startOffset;
    if (node === range.endContainer) end = range.endOffset;
    if (start < end) {
      slices.push({ node, start, end });
    }
  }
  return slices;
}

function unwrapEmptyAncestorLangWrapper(el: HTMLElement | null, root: HTMLElement): void {
  let cur = el;
  while (cur && cur !== root) {
    const parent = cur.parentElement;
    if (
      cur.tagName === 'SPAN' &&
      (cur.hasAttribute('data-bsis-lang') ||
        cur.hasAttribute('data-bsis-lang-local') ||
        cur.getAttribute('data-bsis-no-lang') === 'true') &&
      cur.childNodes.length === 0
    ) {
      cur.remove();
      cur = parent;
    } else {
      break;
    }
  }
}

/**
 * Applies per-language inline font-family & font-size ONLY to the selected Range inside `root`.
 * Marks spans with `data-bsis-lang-local="km|en|zh"` so different selections can hold
 * different 3-language styles independently without page-level `!important` interference.
 */
export function applyLangTypographyToSelection(
  root: HTMLElement,
  range: Range | null,
  cfg: MultiLangTypographyConfig,
  unit: 'pt' | 'px' = 'pt'
): Range | null {
  if (!root || !range || range.collapsed) return null;
  const doc = root.ownerDocument || document;
  const minSize = unit === 'pt' ? 3 : 10;
  const maxSize = unit === 'pt' ? 72 : 64;
  const cloned = range.cloneRange();
  const slices = collectClippedTextSlicesForRange(root, cloned);
  if (slices.length === 0) return null;

  let firstInserted: Node | null = null;
  let lastInserted: Node | null = null;

  for (let i = slices.length - 1; i >= 0; i -= 1) {
    const { node, start, end } = slices[i];
    if (!node.isConnected) continue;

    let targetNode = node;
    if (end < targetNode.data.length) {
      targetNode.splitText(end);
    }
    if (start > 0) {
      targetNode = targetNode.splitText(start);
    }

    const rawText = targetNode.nodeValue || '';
    if (!rawText) continue;

    // If inside an OFF-protected wrapper (`data-bsis-no-lang="true"`), remove its protection attribute on this slice
    const parentEl = targetNode.parentElement;
    if (
      parentEl &&
      parentEl !== root &&
      parentEl.tagName === 'SPAN' &&
      parentEl.childNodes.length === 1 &&
      parentEl.getAttribute('data-bsis-no-lang') === 'true'
    ) {
      parentEl.removeAttribute('data-bsis-no-lang');
    }

    const runs = splitTextByScriptRuns(rawText);
    const hasConfigured = runs.some((r) => {
      if (!r.lang) return false;
      const spec = cfg[r.lang];
      return Boolean(spec?.fontFamily?.trim()) || (spec?.fontSize !== null && spec?.fontSize !== undefined);
    });
    if (!hasConfigured) continue;

    // Fast path: single run already inside a single-child language span -> update in place
    if (
      runs.length === 1 &&
      runs[0].lang &&
      parentEl &&
      parentEl !== root &&
      parentEl.tagName === 'SPAN' &&
      parentEl.childNodes.length === 1 &&
      (parentEl.hasAttribute('data-bsis-lang-local') || parentEl.hasAttribute('data-bsis-lang'))
    ) {
      const spec = cfg[runs[0].lang];
      parentEl.removeAttribute('data-bsis-lang');
      parentEl.removeAttribute('data-bsis-no-lang');
      parentEl.setAttribute('data-bsis-lang-local', runs[0].lang);
      parentEl.className = `bsis-lang-run bsis-lang-${runs[0].lang}`;
      parentEl.style.fontFamily = spec?.fontFamily?.trim() ? spec.fontFamily.trim() : '';
      parentEl.style.fontSize =
        spec?.fontSize !== null && spec?.fontSize !== undefined && Number.isFinite(spec.fontSize)
          ? `${Math.max(minSize, Math.min(maxSize, spec.fontSize))}${unit}`
          : '';
      if (!lastInserted) lastInserted = parentEl;
      firstInserted = parentEl;
      continue;
    }

    const frag = doc.createDocumentFragment();
    let localFirst: Node | null = null;
    let localLast: Node | null = null;

    for (const run of runs) {
      const spec = run.lang ? cfg[run.lang] : undefined;
      const shouldStyle =
        Boolean(run.lang) &&
        (Boolean(spec?.fontFamily?.trim()) ||
          (spec?.fontSize !== null && spec?.fontSize !== undefined && Number.isFinite(spec.fontSize)));

      if (shouldStyle && run.lang && spec) {
        const sp = doc.createElement('span');
        sp.setAttribute('data-bsis-lang-local', run.lang);
        sp.className = `bsis-lang-run bsis-lang-${run.lang}`;
        if (spec.fontFamily?.trim()) {
          sp.style.fontFamily = spec.fontFamily.trim();
        }
        if (spec.fontSize !== null && spec.fontSize !== undefined && Number.isFinite(spec.fontSize)) {
          sp.style.fontSize = `${Math.max(minSize, Math.min(maxSize, spec.fontSize))}${unit}`;
        }
        sp.textContent = run.text;
        frag.appendChild(sp);
        if (!localFirst) localFirst = sp;
        localLast = sp;
      } else {
        const tn = doc.createTextNode(run.text);
        frag.appendChild(tn);
        if (!localFirst) localFirst = tn;
        localLast = tn;
      }
    }

    if (
      parentEl &&
      parentEl !== root &&
      parentEl.tagName === 'SPAN' &&
      parentEl.childNodes.length === 1 &&
      (parentEl.hasAttribute('data-bsis-lang-local') ||
        parentEl.hasAttribute('data-bsis-lang') ||
        parentEl.getAttribute('data-bsis-no-lang') === 'true')
    ) {
      parentEl.parentNode?.replaceChild(frag, parentEl);
    } else if (
      parentEl &&
      parentEl !== root &&
      parentEl.tagName === 'SPAN' &&
      (parentEl.hasAttribute('data-bsis-lang-local') ||
        parentEl.hasAttribute('data-bsis-lang') ||
        parentEl.getAttribute('data-bsis-no-lang') === 'true')
    ) {
      // Split an existing lang wrapper around the target slice so sibling unselected text keeps its old style
      const afterNodes: Node[] = [];
      let nextSib = targetNode.nextSibling;
      while (nextSib) {
        afterNodes.push(nextSib);
        nextSib = nextSib.nextSibling;
      }
      const grandParent = parentEl.parentNode;
      if (grandParent) {
        const refAfter = parentEl.nextSibling;
        grandParent.insertBefore(frag, refAfter);
        if (afterNodes.length > 0) {
          const cloneAfter = parentEl.cloneNode(false) as HTMLElement;
          afterNodes.forEach((an) => cloneAfter.appendChild(an));
          grandParent.insertBefore(cloneAfter, refAfter);
        }
        targetNode.remove();
        unwrapEmptyAncestorLangWrapper(parentEl, root);
      }
    } else {
      targetNode.parentNode?.replaceChild(frag, targetNode);
    }

    if (!lastInserted) lastInserted = localLast;
    firstInserted = localFirst;
  }

  if (firstInserted && lastInserted) {
    try {
      const nextRange = doc.createRange();
      nextRange.setStartBefore(firstInserted);
      nextRange.setEndAfter(lastInserted);
      return nextRange;
    } catch {
      return cloned;
    }
  }
  return cloned;
}

/**
 * Turns OFF 3-language styling ONLY on the selected Range inside `root`.
 * Clears inline font-family / font-size from local or page-level language spans without
 * touching bold, italic, underline, colors, or other unselected text.
 * When `protectFromPageRule` is true, marks the cleared slice with `data-bsis-no-lang="true"`
 * so any active page-level rule leaves it alone.
 */
export function clearLangTypographyFromSelection(
  root: HTMLElement,
  range: Range | null,
  options?: { protectFromPageRule?: boolean }
): Range | null {
  if (!root || !range || range.collapsed) return null;
  const doc = root.ownerDocument || document;
  const protect = Boolean(options?.protectFromPageRule);
  const cloned = range.cloneRange();
  const slices = collectClippedTextSlicesForRange(root, cloned);
  if (slices.length === 0) return null;

  let firstOut: Node | null = null;
  let lastOut: Node | null = null;

  for (let i = slices.length - 1; i >= 0; i -= 1) {
    const { node, start, end } = slices[i];
    if (!node.isConnected) continue;

    let targetNode = node;
    if (end < targetNode.data.length) {
      targetNode.splitText(end);
    }
    if (start > 0) {
      targetNode = targetNode.splitText(start);
    }

    const parentEl = targetNode.parentElement;
    const isLangSpan =
      Boolean(parentEl) &&
      parentEl !== root &&
      parentEl!.tagName === 'SPAN' &&
      (parentEl!.hasAttribute('data-bsis-lang-local') ||
        parentEl!.hasAttribute('data-bsis-lang') ||
        parentEl!.getAttribute('data-bsis-no-lang') === 'true');

    const replacement: Node = protect
      ? (() => {
          const sp = doc.createElement('span');
          sp.setAttribute('data-bsis-no-lang', 'true');
          sp.textContent = targetNode.nodeValue || '';
          return sp;
        })()
      : doc.createTextNode(targetNode.nodeValue || '');

    if (isLangSpan && parentEl) {
      if (parentEl.childNodes.length === 1) {
        parentEl.parentNode?.replaceChild(replacement, parentEl);
      } else {
        const afterNodes: Node[] = [];
        let nextSib = targetNode.nextSibling;
        while (nextSib) {
          afterNodes.push(nextSib);
          nextSib = nextSib.nextSibling;
        }
        const grandParent = parentEl.parentNode;
        if (grandParent) {
          const refAfter = parentEl.nextSibling;
          grandParent.insertBefore(replacement, refAfter);
          if (afterNodes.length > 0) {
            const cloneAfter = parentEl.cloneNode(false) as HTMLElement;
            afterNodes.forEach((an) => cloneAfter.appendChild(an));
            grandParent.insertBefore(cloneAfter, refAfter);
          }
          targetNode.remove();
          unwrapEmptyAncestorLangWrapper(parentEl, root);
        }
      }
    } else if (protect) {
      targetNode.parentNode?.replaceChild(replacement, targetNode);
    } else {
      // Nothing to unwrap — keep clean text node
      firstOut = targetNode;
      if (!lastOut) lastOut = targetNode;
      continue;
    }

    if (!lastOut) lastOut = replacement;
    firstOut = replacement;
  }

  root.normalize();
  if (firstOut && lastOut && firstOut.isConnected && lastOut.isConnected) {
    try {
      const nextRange = doc.createRange();
      nextRange.setStartBefore(firstOut);
      nextRange.setEndAfter(lastOut);
      return nextRange;
    } catch {
      return cloned;
    }
  }
  return cloned;
}

export interface LangTypographyQuickPreset {
  id: string;
  name: string;
  builtIn?: boolean;
  unit: 'pt' | 'px';
  config: MultiLangTypographyConfig;
}

export const LANG_TYPO_QUICK_PRESETS_STORAGE_KEY = 'bsis_lang_typo_quick_presets_v1';

export function getBuiltInLangTypoQuickPresets(unit: 'pt' | 'px'): LangTypographyQuickPreset[] {
  if (unit === 'pt') {
    return [
      {
        id: 'builtin_pt_heading',
        name: 'ចំណងជើង',
        builtIn: true,
        unit: 'pt',
        config: {
          enabled: true,
          km: { fontFamily: "'Moul', 'Khmer OS Muol Light', serif", fontSize: 15 },
          en: { fontFamily: "'Playfair Display', Georgia, serif", fontSize: 15 },
          zh: { fontFamily: "'Ma Shan Zheng', cursive", fontSize: 20 },
        },
      },
      {
        id: 'builtin_pt_body',
        name: 'អត្ថបទ',
        builtIn: true,
        unit: 'pt',
        config: {
          enabled: true,
          km: { fontFamily: "'Kantumruy Pro', sans-serif", fontSize: 11 },
          en: { fontFamily: "'Inter', sans-serif", fontSize: 11 },
          zh: { fontFamily: LXGW_WENKAI_FONT_FAMILY, fontSize: 15 },
        },
      },
      {
        id: 'builtin_pt_vocab',
        name: 'តារាងពាក្យ',
        builtIn: true,
        unit: 'pt',
        config: {
          enabled: true,
          km: { fontFamily: "'Battambang', 'Khmer OS Battambang', serif", fontSize: 10 },
          en: { fontFamily: "'Roboto', sans-serif", fontSize: 10 },
          zh: { fontFamily: TONEOZ_PINYIN_WENKAI_FONT_FAMILY, fontSize: 14 },
        },
      },
    ];
  }
  return [
    {
      id: 'builtin_px_heading',
      name: 'ចំណងជើង',
      builtIn: true,
      unit: 'px',
      config: {
        enabled: true,
        km: { fontFamily: "'Moul', 'Khmer OS Muol Light', serif", fontSize: 20 },
        en: { fontFamily: "'Playfair Display', Georgia, serif", fontSize: 20 },
        zh: { fontFamily: "'Ma Shan Zheng', cursive", fontSize: 26 },
      },
    },
    {
      id: 'builtin_px_body',
      name: 'អត្ថបទ',
      builtIn: true,
      unit: 'px',
      config: {
        enabled: true,
        km: { fontFamily: "'Kantumruy Pro', sans-serif", fontSize: 16 },
        en: { fontFamily: "'Inter', sans-serif", fontSize: 16 },
        zh: { fontFamily: LXGW_WENKAI_FONT_FAMILY, fontSize: 22 },
      },
    },
    {
      id: 'builtin_px_vocab',
      name: 'តារាងពាក្យ',
      builtIn: true,
      unit: 'px',
      config: {
        enabled: true,
        km: { fontFamily: "'Battambang', 'Khmer OS Battambang', serif", fontSize: 14 },
        en: { fontFamily: "'Roboto', sans-serif", fontSize: 14 },
        zh: { fontFamily: TONEOZ_PINYIN_WENKAI_FONT_FAMILY, fontSize: 20 },
      },
    },
  ];
}

export function loadSavedCustomLangTypoQuickPresets(unit: 'pt' | 'px'): LangTypographyQuickPreset[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(`${LANG_TYPO_QUICK_PRESETS_STORAGE_KEY}_${unit}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((p) => p && typeof p.id === 'string' && typeof p.name === 'string' && p.config)
      .map((p) => ({
        id: p.id,
        name: p.name.trim(),
        unit,
        config: normalizeMultiLangTypography({ ...p.config, enabled: true }, unit),
      }));
  } catch {
    return [];
  }
}

export function saveCustomLangTypoQuickPresets(
  unit: 'pt' | 'px',
  list: LangTypographyQuickPreset[]
): void {
  if (typeof window === 'undefined') return;
  try {
    const clean = list.filter((p) => !p.builtIn);
    localStorage.setItem(`${LANG_TYPO_QUICK_PRESETS_STORAGE_KEY}_${unit}`, JSON.stringify(clean));
  } catch {
    // ignore storage quota errors
  }
}

export const RECOMMENDED_LANG_FONTS: Record<
  ScriptLangKey,
  Array<{ label: string; value: string; isGoogle?: boolean; googleName?: string }>
> = {
  km: [
    { label: 'Kantumruy Pro (កន្ទ្រុមរុយ Pro)', value: "'Kantumruy Pro', sans-serif" },
    { label: 'Battambang (បាត់ដំបង)', value: "'Battambang', 'Khmer OS Battambang', serif" },
    { label: 'Siemreap (សៀមរាប)', value: "'Siemreap', 'Khmer OS Siemreap', serif" },
    { label: 'Noto Sans Khmer (ណូតូ Sans)', value: "'Noto Sans Khmer', sans-serif" },
    { label: 'Noto Serif Khmer (ណូតូ Serif)', value: "'Noto Serif Khmer', serif" },
    { label: 'Suwannaphum (សុវណ្ណភូមិ)', value: "'Suwannaphum', serif" },
    { label: 'Hanuman (ហនុមាន)', value: "'Hanuman', serif" },
    { label: 'Moul (អក្សរមូល)', value: "'Moul', 'Khmer OS Muol Light', serif" },
    { label: 'Moulpali (មូលបាលី)', value: "'Moulpali', 'Khmer OS Muol Pali', serif" },
    { label: 'Nokora (នគរា)', value: "'Nokora', sans-serif" },
    { label: 'Koh Santepheap (កោះសន្តិភាព)', value: "'Koh Santepheap', serif" },
    { label: 'Koulen (គូលែន)', value: "'Koulen', sans-serif" },
    { label: 'Bayon (បាយ័ន)', value: "'Bayon', sans-serif" },
    { label: 'Angkor (អង្គរ)', value: "'Angkor', serif" },
    { label: 'Chenla (ចេនឡា)', value: "'Chenla', sans-serif" },
    { label: 'Bokor (បូកគោ)', value: "'Bokor', serif" },
    { label: 'Fasthand (អក្សរដៃ)', value: "'Fasthand', cursive" },
    { label: 'Khmer OS Battambang (PC)', value: "'Khmer OS Battambang', 'Battambang', serif" },
    { label: 'Khmer OS Siemreap (PC)', value: "'Khmer OS Siemreap', 'Siemreap', serif" },
    { label: 'Khmer OS Muol Light (PC)', value: "'Khmer OS Muol Light', 'Moul', serif" },
  ],
  en: [
    { label: 'Inter', value: "'Inter', sans-serif" },
    { label: 'Google Sans', value: "'Google Sans', sans-serif" },
    { label: 'Roboto', value: "'Roboto', sans-serif" },
    { label: 'Open Sans', value: "'Open Sans', sans-serif" },
    { label: 'Poppins (Google)', value: "'Poppins', sans-serif", isGoogle: true, googleName: 'Poppins' },
    { label: 'Montserrat (Google)', value: "'Montserrat', sans-serif", isGoogle: true, googleName: 'Montserrat' },
    { label: 'Nunito (Google)', value: "'Nunito', sans-serif", isGoogle: true, googleName: 'Nunito' },
    { label: 'Lato (Google)', value: "'Lato', sans-serif", isGoogle: true, googleName: 'Lato' },
    { label: 'Playfair Display', value: "'Playfair Display', Georgia, serif" },
    { label: 'Merriweather (Google)', value: "'Merriweather', Georgia, serif", isGoogle: true, googleName: 'Merriweather' },
    { label: 'Cinzel', value: "'Cinzel', Georgia, serif" },
    { label: 'Georgia', value: "'Georgia', 'Times New Roman', serif" },
    { label: 'Times New Roman (PC)', value: "'Times New Roman', Times, serif" },
    { label: 'Arial (PC)', value: "'Arial', Helvetica, sans-serif" },
    { label: 'Calibri (PC)', value: "'Calibri', 'Inter', sans-serif" },
    { label: 'Cambria (PC)', value: "'Cambria', Georgia, serif" },
  ],
  zh: [
    { label: 'LXGW WenKai (霞鹜文楷)', value: LXGW_WENKAI_FONT_FAMILY },
    { label: 'ToneOZ Pinyin WenKai (拼音文楷)', value: TONEOZ_PINYIN_WENKAI_FONT_FAMILY },
    { label: 'LXGW WenKai TC (Google)', value: "'LXGW WenKai TC', 'LXGW WenKai Screen', sans-serif", isGoogle: true, googleName: 'LXGW WenKai TC' },
    { label: 'Klee One (Google 手寫楷體)', value: "'Klee One', cursive", isGoogle: true, googleName: 'Klee One' },
    { label: 'Noto Sans SC (Google 思源黑體)', value: "'Noto Sans SC', sans-serif", isGoogle: true, googleName: 'Noto Sans SC' },
    { label: 'Noto Serif SC (Google 思源宋體)', value: "'Noto Serif SC', serif", isGoogle: true, googleName: 'Noto Serif SC' },
    { label: 'Ma Shan Zheng (Google 毛筆楷書)', value: "'Ma Shan Zheng', cursive", isGoogle: true, googleName: 'Ma Shan Zheng' },
    { label: 'ZCOOL XiaoWei (Google 站酷小薇)', value: "'ZCOOL XiaoWei', serif", isGoogle: true, googleName: 'ZCOOL XiaoWei' },
    { label: 'ZCOOL KuaiLe (Google 站酷快樂)', value: "'ZCOOL KuaiLe', cursive", isGoogle: true, googleName: 'ZCOOL KuaiLe' },
    { label: 'KaiTi / 楷体 (PC)', value: "'KaiTi', 'STKaiti', 'LXGW WenKai Screen', serif" },
    { label: 'SimSun / 宋体 (PC)', value: "'SimSun', 'NSimSun', serif" },
    { label: 'Microsoft YaHei / 微软雅黑 (PC)', value: "'Microsoft YaHei', sans-serif" },
  ],
};

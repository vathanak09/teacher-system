export const LXGW_WENKAI_CSS_URL =
  'https://cdn.jsdelivr.net/npm/lxgw-wenkai-screen-webfont@1.1.0/style.css';

export const TONEOZ_PINYIN_WENKAI_CSS_URL =
  'https://cdn.jsdelivr.net/npm/@chinese-fonts/toneoz-pinyin-wenkai/dist/ToneOZ-Pinyin-WenKai-Regular/result.css';

export const LXGW_WENKAI_FONT_FAMILY =
  "'LXGW WenKai Screen', 'LXGW WenKai', 'LXGW WenKai TC', sans-serif";

export const TONEOZ_PINYIN_WENKAI_FONT_FAMILY =
  "'ToneOZ-Pinyin-WenKai-Regular', 'ToneOZ-Pinyin-WenKai', 'LXGW WenKai Screen', sans-serif";

export interface GoogleFontCatalogItem {
  name: string;
  label: string;
  category: 'chinese' | 'khmer' | 'english';
  fallback: 'sans-serif' | 'serif' | 'cursive' | 'monospace';
}

export const GOOGLE_FONT_CATALOG: GoogleFontCatalogItem[] = [
  // Chinese & CJK Google Fonts
  { name: 'LXGW WenKai TC', label: 'LXGW WenKai TC (霞鶩文楷 繁體)', category: 'chinese', fallback: 'sans-serif' },
  { name: 'LXGW WenKai Mono TC', label: 'LXGW WenKai Mono TC (等寬文楷)', category: 'chinese', fallback: 'monospace' },
  { name: 'Klee One', label: 'Klee One (手寫楷體)', category: 'chinese', fallback: 'cursive' },
  { name: 'Noto Sans SC', label: 'Noto Sans SC (思源黑體)', category: 'chinese', fallback: 'sans-serif' },
  { name: 'Noto Serif SC', label: 'Noto Serif SC (思源宋體)', category: 'chinese', fallback: 'serif' },
  { name: 'Ma Shan Zheng', label: 'Ma Shan Zheng (馬善政毛筆楷書)', category: 'chinese', fallback: 'cursive' },
  { name: 'ZCOOL XiaoWei', label: 'ZCOOL XiaoWei (站酷小薇體)', category: 'chinese', fallback: 'serif' },
  { name: 'ZCOOL QingKe HuangYou', label: 'ZCOOL QingKe HuangYou (站酷慶科黃油體)', category: 'chinese', fallback: 'sans-serif' },
  { name: 'ZCOOL KuaiLe', label: 'ZCOOL KuaiLe (站酷快樂體)', category: 'chinese', fallback: 'cursive' },
  { name: 'Long Cang', label: 'Long Cang (龍藏體)', category: 'chinese', fallback: 'cursive' },
  { name: 'Zhi Mang Xing', label: 'Zhi Mang Xing (鍾齊志莽行書)', category: 'chinese', fallback: 'cursive' },
  { name: 'Liu Jian Mao Cao', label: 'Liu Jian Mao Cao (鍾齊流江毛草)', category: 'chinese', fallback: 'cursive' },

  // Khmer Google Fonts
  { name: 'Google Sans', label: 'Google Sans', category: 'khmer', fallback: 'sans-serif' },
  { name: 'Kantumruy Pro', label: 'Kantumruy Pro (កន្ទ្រុមរុយ Pro)', category: 'khmer', fallback: 'sans-serif' },
  { name: 'Battambang', label: 'Battambang (បាត់ដំបង)', category: 'khmer', fallback: 'serif' },
  { name: 'Siemreap', label: 'Siemreap (សៀមរាប)', category: 'khmer', fallback: 'serif' },
  { name: 'Moul', label: 'Moul (អក្សរមូល)', category: 'khmer', fallback: 'serif' },
  { name: 'Moulpali', label: 'Moulpali (មូលបាលី)', category: 'khmer', fallback: 'serif' },
  { name: 'Noto Sans Khmer', label: 'Noto Sans Khmer (ណូតូ Sans)', category: 'khmer', fallback: 'sans-serif' },
  { name: 'Noto Serif Khmer', label: 'Noto Serif Khmer (ណូតូ Serif)', category: 'khmer', fallback: 'serif' },
  { name: 'Nokora', label: 'Nokora (នគរា)', category: 'khmer', fallback: 'sans-serif' },
  { name: 'Koh Santepheap', label: 'Koh Santepheap (កោះសន្តិភាព)', category: 'khmer', fallback: 'serif' },
  { name: 'Suwannaphum', label: 'Suwannaphum (សុវណ្ណភូមិ)', category: 'khmer', fallback: 'serif' },
  { name: 'Hanuman', label: 'Hanuman (ហនុមាន)', category: 'khmer', fallback: 'serif' },
  { name: 'Koulen', label: 'Koulen (គូលែន)', category: 'khmer', fallback: 'sans-serif' },
  { name: 'Bayon', label: 'Bayon (បាយ័ន)', category: 'khmer', fallback: 'sans-serif' },
  { name: 'Angkor', label: 'Angkor (អង្គរ)', category: 'khmer', fallback: 'serif' },
  { name: 'Dangrek', label: 'Dangrek (ដងរែក)', category: 'khmer', fallback: 'sans-serif' },
  { name: 'Preahvihear', label: 'Preahvihear (ព្រះវិហារ)', category: 'khmer', fallback: 'serif' },
  { name: 'Odor Mean Chey', label: 'Odor Mean Chey (ឧត្តរមានជ័យ)', category: 'khmer', fallback: 'serif' },
  { name: 'Chenla', label: 'Chenla (ចេនឡា)', category: 'khmer', fallback: 'sans-serif' },
  { name: 'Bokor', label: 'Bokor (បូកគោ)', category: 'khmer', fallback: 'serif' },
  { name: 'Metal', label: 'Metal (មេតាល់)', category: 'khmer', fallback: 'serif' },
  { name: 'Kdam Thmor Pro', label: 'Kdam Thmor Pro (ក្តាមថ្ម Pro)', category: 'khmer', fallback: 'sans-serif' },
  { name: 'Konkhmer Sleokchher', label: 'Konkhmer Sleokchher (កូនខ្មែរស្លឹកឈើ)', category: 'khmer', fallback: 'sans-serif' },
  { name: 'Freehand', label: 'Freehand (អក្សរដៃ Freehand)', category: 'khmer', fallback: 'cursive' },
  { name: 'Fasthand', label: 'Fasthand (អក្សរដៃ Fasthand)', category: 'khmer', fallback: 'cursive' },
  { name: 'Taprom', label: 'Taprom (តាព្រហ្ម)', category: 'khmer', fallback: 'cursive' },

  // English & Display Google Fonts
  { name: 'Inter', label: 'Inter', category: 'english', fallback: 'sans-serif' },
  { name: 'Roboto', label: 'Roboto', category: 'english', fallback: 'sans-serif' },
  { name: 'Open Sans', label: 'Open Sans', category: 'english', fallback: 'sans-serif' },
  { name: 'Poppins', label: 'Poppins', category: 'english', fallback: 'sans-serif' },
  { name: 'Montserrat', label: 'Montserrat', category: 'english', fallback: 'sans-serif' },
  { name: 'Lato', label: 'Lato', category: 'english', fallback: 'sans-serif' },
  { name: 'Nunito', label: 'Nunito', category: 'english', fallback: 'sans-serif' },
  { name: 'Quicksand', label: 'Quicksand', category: 'english', fallback: 'sans-serif' },
  { name: 'Plus Jakarta Sans', label: 'Plus Jakarta Sans', category: 'english', fallback: 'sans-serif' },
  { name: 'DM Sans', label: 'DM Sans', category: 'english', fallback: 'sans-serif' },
  { name: 'Raleway', label: 'Raleway', category: 'english', fallback: 'sans-serif' },
  { name: 'Oswald', label: 'Oswald', category: 'english', fallback: 'sans-serif' },
  { name: 'Playfair Display', label: 'Playfair Display', category: 'english', fallback: 'serif' },
  { name: 'Merriweather', label: 'Merriweather', category: 'english', fallback: 'serif' },
  { name: 'Lora', label: 'Lora', category: 'english', fallback: 'serif' },
  { name: 'Cinzel', label: 'Cinzel', category: 'english', fallback: 'serif' },
  { name: 'Pacifico', label: 'Pacifico', category: 'english', fallback: 'cursive' },
  { name: 'Dancing Script', label: 'Dancing Script', category: 'english', fallback: 'cursive' },
  { name: 'Caveat', label: 'Caveat', category: 'english', fallback: 'cursive' },
  { name: 'JetBrains Mono', label: 'JetBrains Mono', category: 'english', fallback: 'monospace' },
  { name: 'Fira Code', label: 'Fira Code', category: 'english', fallback: 'monospace' },
];

// Fonts already preloaded globally via globals.css or layout.tsx
const PRELOADED_WEB_FONT_NAMES = new Set([
  'google sans',
  'google sans text',
  'inter',
  'playfair display',
  'cinzel',
  'roboto',
  'open sans',
  'angkor',
  'battambang',
  'bayon',
  'bokor',
  'chenla',
  'content',
  'dangrek',
  'fasthand',
  'freehand',
  'hanuman',
  'kantumruy pro',
  'kdam thmor pro',
  'khmer',
  'koh santepheap',
  'konkhmer sleokchher',
  'koulen',
  'metal',
  'moul',
  'moulpali',
  'nokora',
  'noto sans khmer',
  'noto serif khmer',
  'odor mean chey',
  'preahvihear',
  'siemreap',
  'suwannaphum',
  'taprom',
  'niradei',
  'lxgw wenkai',
  'lxgw wenkai screen',
  'toneoz-pinyin-wenkai',
  'toneoz-pinyin-wenkai-regular',
  'toneoz pinyin wenkai',
]);

const SYSTEM_FONT_PREFIXES = [
  'khmer os',
  'khmer ui',
  'limon',
  'tacteing',
  'segoe',
  'microsoft ',
  'simsun',
  'nsimsun',
  'simhei',
  'kaiti',
  'fangsong',
  'mingliu',
  'pmingliu',
  'ms ',
  'yu ',
  'meiryo',
  'pingfang',
  'hiragino',
  'apple',
  '-apple-',
  'blinkmac',
  'sf pro',
  'sf mono',
];

const SYSTEM_FONT_EXACT = new Set([
  'sans-serif',
  'serif',
  'monospace',
  'cursive',
  'fantasy',
  'system-ui',
  'ui-sans-serif',
  'ui-serif',
  'ui-monospace',
  'inherit',
  'initial',
  'unset',
  'arial',
  'arial black',
  'arial narrow',
  'helvetica',
  'helvetica neue',
  'times',
  'times new roman',
  'georgia',
  'cambria',
  'calibri',
  'candara',
  'consolas',
  'constantia',
  'corbel',
  'courier',
  'courier new',
  'comic sans ms',
  'impact',
  'lucida console',
  'lucida sans unicode',
  'palatino',
  'palatino linotype',
  'tahoma',
  'trebuchet ms',
  'verdana',
  'garamond',
  'book antiqua',
  'century gothic',
  'franklin gothic medium',
  'wingdings',
  'webdings',
  'symbol',
  'daunpenh',
  'moolboran',
  'dokchampa',
  'leelawadee',
  'leelawadee ui',
  'angsana new',
  'cordia new',
  'browallia new',
]);

export function sanitizeFontName(raw: string): string {
  return String(raw || '')
    .replace(/["'`;{}<>\\]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function formatFontFamilyCss(
  rawFont: string,
  fallback: string = 'sans-serif'
): string {
  const trimmed = String(rawFont || '').trim();
  if (!trimmed) return '';
  if (trimmed.includes(',')) {
    return trimmed;
  }
  const clean = sanitizeFontName(trimmed);
  if (!clean) return '';
  return `'${clean}', ${fallback}`;
}

export function extractPrimaryFontName(fontFamilyCss: string): string {
  if (!fontFamilyCss) return '';
  const first = fontFamilyCss.split(',')[0] || '';
  return sanitizeFontName(first);
}

export function isPreloadedOrSystemFont(fontName: string): boolean {
  const lower = sanitizeFontName(fontName).toLowerCase();
  if (!lower) return true;
  if (PRELOADED_WEB_FONT_NAMES.has(lower)) return true;
  if (SYSTEM_FONT_EXACT.has(lower)) return true;
  return SYSTEM_FONT_PREFIXES.some((prefix) => lower.startsWith(prefix));
}

export function getGoogleFontStylesheetUrl(fontName: string): string {
  const clean = sanitizeFontName(fontName);
  if (!clean) return '';
  const encoded = encodeURIComponent(clean).replace(/%20/g, '+');
  return `https://fonts.googleapis.com/css2?family=${encoded}:ital,wght@0,300;0,400;0,500;0,600;0,700;1,400;1,700&display=swap`;
}

export function loadGoogleFontFamily(fontName: string): void {
  if (typeof document === 'undefined') return;
  const clean = sanitizeFontName(fontName);
  if (!clean) return;
  const lower = clean.toLowerCase();
  if (PRELOADED_WEB_FONT_NAMES.has(lower)) return;

  const id = `bsis-gfont-${lower.replace(/[^a-z0-9]+/g, '-')}`;
  if (document.getElementById(id)) return;

  const link = document.createElement('link');
  link.id = id;
  link.rel = 'stylesheet';
  link.setAttribute('data-bsis-gfont', clean);
  link.href = getGoogleFontStylesheetUrl(clean);
  document.head.appendChild(link);
}

export function ensureWenKaiWebFontsLoaded(): void {
  if (typeof document === 'undefined') return;
  const urls: Array<{ id: string; href: string }> = [
    { id: 'bsis-webfont-lxgw-wenkai', href: LXGW_WENKAI_CSS_URL },
    { id: 'bsis-webfont-toneoz-pinyin-wenkai', href: TONEOZ_PINYIN_WENKAI_CSS_URL },
  ];
  for (const item of urls) {
    if (
      document.getElementById(item.id) ||
      document.querySelector(`link[href="${item.href}"]`)
    ) {
      continue;
    }
    const link = document.createElement('link');
    link.id = item.id;
    link.rel = 'stylesheet';
    link.href = item.href;
    document.head.appendChild(link);
  }
}

export function extractCustomGoogleFontsFromHtml(html: string): string[] {
  if (!html || typeof html !== 'string') return [];
  const found = new Set<string>();
  const re = /font-family\s*:\s*([^;"<>}]+)/gi;
  let match: RegExpExecArray | null;
  while ((match = re.exec(html)) !== null) {
    const rawVal = match[1].replace(/&quot;/gi, '"').replace(/&#39;/gi, "'");
    const primary = extractPrimaryFontName(rawVal);
    if (!primary) continue;
    if (isPreloadedOrSystemFont(primary)) continue;
    // Skip arbitrary strings with invalid characters
    if (!/^[a-zA-Z0-9\s\-+]+$/.test(primary)) continue;
    found.add(primary);
  }
  return Array.from(found);
}

export function ensureGoogleFontsInHtmlLoaded(html: string): void {
  if (typeof document === 'undefined' || !html) return;
  ensureWenKaiWebFontsLoaded();
  const families = extractCustomGoogleFontsFromHtml(html);
  for (const fam of families) {
    loadGoogleFontFamily(fam);
  }
}

let cachedLocalPcFonts: string[] | null = null;

export async function loadLocalPcFonts(forceRefresh = false): Promise<{
  fonts: string[];
  error?: string;
}> {
  if (!forceRefresh && cachedLocalPcFonts && cachedLocalPcFonts.length > 0) {
    return { fonts: cachedLocalPcFonts };
  }
  if (typeof window === 'undefined' || !('queryLocalFonts' in window)) {
    return {
      fonts: [],
      error:
        'Browser នេះមិនគាំទ្រការអាន Font ក្នុងម៉ាស៊ីនដោយស្វ័យប្រវត្តិទេ (សូមប្រើ Chrome/Edge លើកុំព្យូទ័រ ឬវាយឈ្មោះ Font ដោយផ្ទាល់)។',
    };
  }
  try {
    const rawFonts: Array<{ family?: string }> = await (window as any).queryLocalFonts();
    const unique = Array.from(
      new Set(
        rawFonts
          .map((f) => sanitizeFontName(f?.family || ''))
          .filter(Boolean)
      )
    ).sort((a, b) => a.localeCompare(b));
    cachedLocalPcFonts = unique;
    if (unique.length === 0) {
      return { fonts: [], error: 'រកមិនឃើញ Font ក្នុងម៉ាស៊ីនទេ។' };
    }
    return { fonts: unique };
  } catch (err: any) {
    const msg =
      err?.name === 'NotAllowedError'
        ? 'ត្រូវបានបដិសេធសិទ្ធិអាន Font ម៉ាស៊ីន។ សូមអនុញ្ញាត Permission លើ Browser ឬវាយឈ្មោះ Font ដោយផ្ទាល់។'
        : 'មិនអាចទាញ Font ពីម៉ាស៊ីនបានទេ។ សូមវាយឈ្មោះ Font ដោយផ្ទាល់។';
    return { fonts: [], error: msg };
  }
}

export const WORD_STYLE_BUILTIN_FONTS: Array<{
  label: string;
  value: string;
  quillKey?: string;
  group: 'chinese_web' | 'khmer_web' | 'english_web' | 'khmer_pc';
}> = [
  // Chinese / Pinyin Webfonts (Featured)
  {
    label: 'LXGW WenKai (霞鹜文楷)',
    value: LXGW_WENKAI_FONT_FAMILY,
    quillKey: 'lxgw-wenkai',
    group: 'chinese_web',
  },
  {
    label: 'ToneOZ Pinyin WenKai (拼音文楷)',
    value: TONEOZ_PINYIN_WENKAI_FONT_FAMILY,
    quillKey: 'toneoz-pinyin-wenkai',
    group: 'chinese_web',
  },

  // Khmer Webfonts
  { label: 'Kantumruy Pro (កន្ទ្រុមរុយ Pro)', value: "'Kantumruy Pro', sans-serif", quillKey: 'kantumruy-pro', group: 'khmer_web' },
  { label: 'Battambang (បាត់ដំបង)', value: "'Battambang', 'Khmer OS Battambang', serif", quillKey: 'battambang', group: 'khmer_web' },
  { label: 'Siemreap (សៀមរាប)', value: "'Siemreap', 'Khmer OS Siemreap', serif", group: 'khmer_web' },
  { label: 'Moul (អក្សរមូល)', value: "'Moul', 'Khmer OS Muol Light', serif", quillKey: 'moul', group: 'khmer_web' },
  { label: 'Moulpali (មូលបាលី)', value: "'Moulpali', 'Khmer OS Muol Pali', serif", group: 'khmer_web' },
  { label: 'Noto Sans Khmer (ណូតូ Sans)', value: "'Noto Sans Khmer', sans-serif", group: 'khmer_web' },
  { label: 'Noto Serif Khmer (ណូតូ Serif)', value: "'Noto Serif Khmer', serif", group: 'khmer_web' },
  { label: 'Suwannaphum (សុវណ្ណភូមិ)', value: "'Suwannaphum', serif", quillKey: 'suwannaphum', group: 'khmer_web' },
  { label: 'Hanuman (ហនុមាន)', value: "'Hanuman', serif", quillKey: 'hanuman', group: 'khmer_web' },
  { label: 'Chenla (ចេនឡា)', value: "'Chenla', sans-serif", quillKey: 'chenla', group: 'khmer_web' },
  { label: 'Nokora (នគរា)', value: "'Nokora', sans-serif", group: 'khmer_web' },
  { label: 'Koh Santepheap (កោះសន្តិភាព)', value: "'Koh Santepheap', serif", group: 'khmer_web' },
  { label: 'Koulen (គូលែន)', value: "'Koulen', sans-serif", group: 'khmer_web' },
  { label: 'Bayon (បាយ័ន)', value: "'Bayon', sans-serif", group: 'khmer_web' },
  { label: 'Angkor (អង្គរ)', value: "'Angkor', serif", group: 'khmer_web' },
  { label: 'Fasthand (អក្សរដៃ)', value: "'Fasthand', cursive", quillKey: 'fasthand', group: 'khmer_web' },
  { label: 'Freehand (អក្សរដៃ Freehand)', value: "'Freehand', cursive", group: 'khmer_web' },
  { label: 'Taprom (តាព្រហ្ម)', value: "'Taprom', cursive", group: 'khmer_web' },

  // Khmer PC Classic Fonts
  { label: 'Khmer OS Battambang (PC)', value: "'Khmer OS Battambang', 'Battambang', serif", group: 'khmer_pc' },
  { label: 'Khmer OS Siemreap (PC)', value: "'Khmer OS Siemreap', 'Siemreap', serif", group: 'khmer_pc' },
  { label: 'Khmer OS Muol Light (PC)', value: "'Khmer OS Muol Light', 'Moul', serif", group: 'khmer_pc' },
  { label: 'Khmer OS Content (PC)', value: "'Khmer OS Content', 'Content', serif", group: 'khmer_pc' },
  { label: 'Khmer OS Bokor (PC)', value: "'Khmer OS Bokor', 'Bokor', serif", group: 'khmer_pc' },
  { label: 'Tacteing (តាក់តែង ក្បាច់)', value: "'Tacteing', serif", group: 'khmer_pc' },

  // English Webfonts
  { label: 'Google Sans', value: "'Google Sans', 'Kantumruy Pro', sans-serif", group: 'english_web' },
  { label: 'Inter', value: "'Inter', sans-serif", quillKey: 'inter', group: 'english_web' },
  { label: 'Roboto', value: "'Roboto', sans-serif", quillKey: 'roboto', group: 'english_web' },
  { label: 'Open Sans', value: "'Open Sans', sans-serif", group: 'english_web' },
  { label: 'Playfair Display', value: "'Playfair Display', Georgia, serif", group: 'english_web' },
  { label: 'Cinzel', value: "'Cinzel', Georgia, serif", group: 'english_web' },
  { label: 'Georgia', value: "'Georgia', 'Times New Roman', serif", group: 'english_web' },
  { label: 'Times New Roman', value: "'Times New Roman', Times, serif", group: 'english_web' },
];

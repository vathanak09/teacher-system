export interface AppFontOption {
  key: string;
  label: string;
  subtitle: string;
  cssFamily: string;
  googleFamilyParam?: string;
}

export interface AppTypographyConfig {
  fontKey: string;
  customFontName: string;
  fontSizePx: number;
  uiScalePct: number;
  iconScalePct: number;
  mobileFontKey: string;
  mobileCustomFontName: string;
  mobileFontSizePx: number;
  mobileUiScalePct: number;
  mobileIconScalePct: number;
}

export const APP_TYPOGRAPHY_LS_KEY = 'bsis_app_typography_v1';
export const DEFAULT_APP_FONT_KEY = 'kantumruy-pro';
export const DEFAULT_APP_FONT_SIZE_PX = 16;
export const MIN_APP_FONT_SIZE_PX = 12;
export const MAX_APP_FONT_SIZE_PX = 22;
export const DEFAULT_APP_UI_SCALE_PCT = 100;
export const MIN_APP_UI_SCALE_PCT = 80;
export const MAX_APP_UI_SCALE_PCT = 125;
export const DEFAULT_APP_ICON_SCALE_PCT = 100;
export const MIN_APP_ICON_SCALE_PCT = 80;
export const MAX_APP_ICON_SCALE_PCT = 140;

export const DEFAULT_APP_TYPOGRAPHY: AppTypographyConfig = {
  fontKey: DEFAULT_APP_FONT_KEY,
  customFontName: '',
  fontSizePx: DEFAULT_APP_FONT_SIZE_PX,
  uiScalePct: DEFAULT_APP_UI_SCALE_PCT,
  iconScalePct: DEFAULT_APP_ICON_SCALE_PCT,
  mobileFontKey: DEFAULT_APP_FONT_KEY,
  mobileCustomFontName: '',
  mobileFontSizePx: DEFAULT_APP_FONT_SIZE_PX,
  mobileUiScalePct: DEFAULT_APP_UI_SCALE_PCT,
  mobileIconScalePct: DEFAULT_APP_ICON_SCALE_PCT,
};

export const APP_FONT_OPTIONS: AppFontOption[] = [
  {
    key: 'google-sans-kh',
    label: 'Google Sans + Google Sans KH',
    subtitle: 'Google Sans (EN) + Noto Sans Khmer (KH)',
    cssFamily: "'Google Sans', 'Noto Sans Khmer', 'Inter', sans-serif",
  },
  {
    key: 'noto-sans-khmer',
    label: 'Google Sans KH (Noto Sans Khmer)',
    subtitle: 'ពុម្ពអក្សរផ្លូវការរបស់ Google សម្រាប់ភាសាខ្មែរ',
    cssFamily: "'Noto Sans Khmer', 'Google Sans', 'Inter', sans-serif",
  },
  {
    key: 'kantumruy-pro',
    label: 'Kantumruy Pro (លំនាំដើម)',
    subtitle: 'ទំនើប ច្បាស់ល្អសម្រាប់ប្រព័ន្ធសាលា',
    cssFamily: "'Kantumruy Pro', 'Inter', sans-serif",
  },
  {
    key: 'battambang',
    label: 'Battambang',
    subtitle: 'ងាយអានសម្រាប់អត្ថបទ និងតារាង',
    cssFamily: "'Battambang', 'Inter', sans-serif",
  },
  {
    key: 'hanuman',
    label: 'Hanuman',
    subtitle: 'ពុម្ពអក្សរស្អាតសម្រាប់ឯកសារ និងមេរៀន',
    cssFamily: "'Hanuman', 'Inter', sans-serif",
  },
  {
    key: 'suwannaphum',
    label: 'Suwannaphum',
    subtitle: 'ទម្រង់អក្សរផ្លូវការ និងអត្ថបទវែង',
    cssFamily: "'Suwannaphum', 'Inter', sans-serif",
  },
  {
    key: 'siemreap',
    label: 'Siemreap',
    subtitle: 'អក្សរស្អាតបែបធម្មជាតិ',
    cssFamily: "'Siemreap', 'Inter', sans-serif",
  },
  {
    key: 'nokora',
    label: 'Nokora',
    subtitle: 'Sans-Serif សម្រាប់ផ្ទាំង UI',
    cssFamily: "'Nokora', 'Inter', sans-serif",
  },
  {
    key: 'koh-santepheap',
    label: 'Koh Santepheap',
    subtitle: 'អក្សរធំច្បាស់ល្អលើអេក្រង់',
    cssFamily: "'Koh Santepheap', 'Inter', sans-serif",
  },
  {
    key: 'kdam-thmor-pro',
    label: 'Kdam Thmor Pro',
    subtitle: 'ទម្រង់ទំនើបបែប Geometric',
    cssFamily: "'Kdam Thmor Pro', 'Inter', sans-serif",
  },
  {
    key: 'noto-serif-khmer',
    label: 'Noto Serif Khmer',
    subtitle: 'Google Noto Serif សម្រាប់ភាសាខ្មែរ',
    cssFamily: "'Noto Serif Khmer', 'Inter', serif",
  },
  {
    key: 'inter',
    label: 'Inter + Noto Sans Khmer',
    subtitle: 'UI អង់គ្លេស Inter ជាមួយអក្សរខ្មែរ Google',
    cssFamily: "'Inter', 'Noto Sans Khmer', sans-serif",
  },
  {
    key: 'roboto',
    label: 'Roboto + Noto Sans Khmer',
    subtitle: 'Google Roboto + Noto Sans Khmer',
    cssFamily: "'Roboto', 'Noto Sans Khmer', sans-serif",
  },
  {
    key: 'custom',
    label: 'ប្រើឈ្មោះ Google Font ផ្សេងទៀត',
    subtitle: 'វាយឈ្មោះ Font ពី fonts.google.com',
    cssFamily: "'Google Sans', 'Noto Sans Khmer', 'Inter', sans-serif",
  },
];

export const APP_FONT_SIZE_PRESETS: { label: string; sizePx: number }[] = [
  { label: 'តូច (14px)', sizePx: 14 },
  { label: 'លំនាំដើម (16px)', sizePx: 16 },
  { label: 'មធ្យម (17px)', sizePx: 17 },
  { label: 'ធំ (18px)', sizePx: 18 },
  { label: 'ធំខ្លាំង (20px)', sizePx: 20 },
];

export const APP_UI_SCALE_PRESETS: { label: string; pct: number }[] = [
  { label: 'បង្រួម (85%)', pct: 85 },
  { label: 'លំនាំដើម (100%)', pct: 100 },
  { label: 'ធំល្មម (110%)', pct: 110 },
  { label: 'ធំ (120%)', pct: 120 },
];

export const APP_ICON_SCALE_PRESETS: { label: string; pct: number }[] = [
  { label: 'តូច (85%)', pct: 85 },
  { label: 'លំនាំដើម (100%)', pct: 100 },
  { label: 'ធំល្មម (115%)', pct: 115 },
  { label: 'ធំ (130%)', pct: 130 },
];

export function clampAppFontSizePx(val: unknown): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return DEFAULT_APP_FONT_SIZE_PX;
  return Math.max(MIN_APP_FONT_SIZE_PX, Math.min(MAX_APP_FONT_SIZE_PX, Math.round(num)));
}

export function clampAppUiScalePct(val: unknown): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return DEFAULT_APP_UI_SCALE_PCT;
  return Math.max(MIN_APP_UI_SCALE_PCT, Math.min(MAX_APP_UI_SCALE_PCT, Math.round(num)));
}

export function clampAppIconScalePct(val: unknown): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return DEFAULT_APP_ICON_SCALE_PCT;
  return Math.max(MIN_APP_ICON_SCALE_PCT, Math.min(MAX_APP_ICON_SCALE_PCT, Math.round(num)));
}

export function sanitizeAppTypography(raw: any): AppTypographyConfig {
  const validKeys = new Set(APP_FONT_OPTIONS.map((o) => o.key));
  const rawKey = typeof raw?.fontKey === 'string' ? raw.fontKey.trim() : '';
  const fontKey = validKeys.has(rawKey) ? rawKey : DEFAULT_APP_FONT_KEY;
  const customFontName =
    typeof raw?.customFontName === 'string'
      ? raw.customFontName.replace(/["';{}<>]/g, '').trim()
      : '';
  const hasMobileFontField = raw?.mobileFontKey !== undefined;
  const rawMobileKey = typeof raw?.mobileFontKey === 'string' ? raw.mobileFontKey.trim() : '';
  const mobileFontKey = hasMobileFontField
    ? validKeys.has(rawMobileKey)
      ? rawMobileKey
      : DEFAULT_APP_FONT_KEY
    : fontKey;
  const mobileCustomFontName =
    raw?.mobileCustomFontName !== undefined
      ? typeof raw.mobileCustomFontName === 'string'
        ? raw.mobileCustomFontName.replace(/["';{}<>]/g, '').trim()
        : ''
      : hasMobileFontField
        ? ''
        : customFontName;
  const fontSizePx = clampAppFontSizePx(raw?.fontSizePx);
  const uiScalePct = clampAppUiScalePct(raw?.uiScalePct);
  const iconScalePct = clampAppIconScalePct(raw?.iconScalePct);
  const mobileFontSizePx =
    raw?.mobileFontSizePx !== undefined
      ? clampAppFontSizePx(raw.mobileFontSizePx)
      : DEFAULT_APP_FONT_SIZE_PX;
  const mobileUiScalePct =
    raw?.mobileUiScalePct !== undefined
      ? clampAppUiScalePct(raw.mobileUiScalePct)
      : DEFAULT_APP_UI_SCALE_PCT;
  const mobileIconScalePct =
    raw?.mobileIconScalePct !== undefined
      ? clampAppIconScalePct(raw.mobileIconScalePct)
      : DEFAULT_APP_ICON_SCALE_PCT;
  return {
    fontKey,
    customFontName,
    fontSizePx,
    uiScalePct,
    iconScalePct,
    mobileFontKey,
    mobileCustomFontName,
    mobileFontSizePx,
    mobileUiScalePct,
    mobileIconScalePct,
  };
}

function resolveFontCssByKey(fontKey: string, customFontName: string): string {
  if (fontKey === 'custom' && customFontName) {
    return `'${customFontName}', 'Noto Sans Khmer', 'Google Sans', 'Inter', sans-serif`;
  }
  const found = APP_FONT_OPTIONS.find((o) => o.key === fontKey);
  return found?.cssFamily || APP_FONT_OPTIONS.find((o) => o.key === DEFAULT_APP_FONT_KEY)!.cssFamily;
}

export function resolveAppFontCss(cfg: AppTypographyConfig): string {
  return resolveFontCssByKey(cfg.fontKey, cfg.customFontName);
}

export function resolveMobileAppFontCss(cfg: AppTypographyConfig): string {
  return resolveFontCssByKey(
    cfg.mobileFontKey || cfg.fontKey,
    cfg.mobileCustomFontName !== undefined ? cfg.mobileCustomFontName : cfg.customFontName
  );
}

export function ensureCustomGoogleFontLoaded(
  fontName: string,
  linkId = 'bsis-custom-google-font'
): void {
  if (typeof document === 'undefined') return;
  const clean = fontName.replace(/["';{}<>]/g, '').trim();
  const existing = document.getElementById(linkId) as HTMLLinkElement | null;
  if (!clean) {
    existing?.remove();
    return;
  }
  const href = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(clean).replace(/%20/g, '+')}:wght@300;400;500;600;700&display=swap`;
  if (existing) {
    if (existing.href !== href) existing.href = href;
    return;
  }
  const link = document.createElement('link');
  link.id = linkId;
  link.rel = 'stylesheet';
  link.href = href;
  document.head.appendChild(link);
}

export function applyAppTypographyToDocument(cfg: AppTypographyConfig): void {
  if (typeof document === 'undefined') return;
  const safeCfg = sanitizeAppTypography(cfg);
  const desktopCssFamily = resolveAppFontCss(safeCfg);
  const mobileCssFamily = resolveMobileAppFontCss(safeCfg);
  const root = document.documentElement;
  // Desktop typography & scale variables (> 768px)
  root.style.setProperty('--app-font-family-desktop', desktopCssFamily);
  root.style.setProperty('--app-font-size-desktop', `${safeCfg.fontSizePx}px`);
  root.style.setProperty('--app-ui-scale-desktop', (safeCfg.uiScalePct / 100).toFixed(2));
  root.style.setProperty('--app-icon-scale-desktop', (safeCfg.iconScalePct / 100).toFixed(2));
  // Mobile typography & scale variables (<= 768px)
  root.style.setProperty('--app-font-family-mobile', mobileCssFamily);
  root.style.setProperty('--app-font-size-mobile', `${safeCfg.mobileFontSizePx}px`);
  root.style.setProperty('--app-ui-scale-mobile', (safeCfg.mobileUiScalePct / 100).toFixed(2));
  root.style.setProperty('--app-icon-scale-mobile', (safeCfg.mobileIconScalePct / 100).toFixed(2));
  // Clean up any legacy direct inline properties so @media (max-width: 768px) controls active values
  root.style.removeProperty('--app-font-family');
  root.style.removeProperty('--app-font-size');
  root.style.removeProperty('--app-ui-scale');
  root.style.removeProperty('--app-icon-scale');
  if (safeCfg.fontKey === 'custom' && safeCfg.customFontName) {
    ensureCustomGoogleFontLoaded(safeCfg.customFontName, 'bsis-custom-google-font');
  } else {
    ensureCustomGoogleFontLoaded('', 'bsis-custom-google-font');
  }
  if (safeCfg.mobileFontKey === 'custom' && safeCfg.mobileCustomFontName) {
    ensureCustomGoogleFontLoaded(safeCfg.mobileCustomFontName, 'bsis-custom-google-font-mobile');
  } else {
    ensureCustomGoogleFontLoaded('', 'bsis-custom-google-font-mobile');
  }
}

export function persistAppTypographyToLocalStorage(cfg: AppTypographyConfig): void {
  if (typeof window === 'undefined') return;
  try {
    const safe = sanitizeAppTypography(cfg);
    localStorage.setItem(
      APP_TYPOGRAPHY_LS_KEY,
      JSON.stringify({
        ...safe,
        cssFamily: resolveAppFontCss(safe),
        mobileCssFamily: resolveMobileAppFontCss(safe),
      })
    );
  } catch {
    // ignore storage errors
  }
}

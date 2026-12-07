/**
 * Pure TypeScript domain model, 36 curated backgrounds, 12 layouts, 12 patterns,
 * quality multiplier dimension scaling, and DB preset normalization for Cover Studio.
 */

export type CoverAspectRatioKey =
  | 'og'
  | 'wide'
  | 'square'
  | 'portrait'
  | 'fb-cover'
  | 'story';

export type CoverBgMode = 'preset' | 'custom-gradient' | 'image';

export type CoverLayoutId =
  | 'left'
  | 'center'
  | 'card'
  | 'split'
  | 'magazine'
  | 'minimal-border'
  | 'browser'
  | 'ribbon-school'
  | 'bold-diagonal'
  | 'neon-frame'
  | 'editorial-quote'
  | 'photo-hero';

export type CoverPatternId =
  | 'dots'
  | 'grid'
  | 'waves'
  | 'diagonal'
  | 'circles'
  | 'plus'
  | 'sparkles'
  | 'hexagons'
  | 'chevron'
  | 'khmer-corner'
  | 'mesh-rings'
  | 'none';

export type CoverQualityMultiplier = 1 | 2 | 3 | 4 | 5 | 6;

export interface CoverBgOrb {
  x: number;
  y: number;
  r: number;
  color: string;
}

export interface CoverBgPreset {
  id: string;
  name: string;
  kmName: string;
  isDark: boolean;
  colors: string[];
  orbs: CoverBgOrb[];
  accent: string;
  badgeBg: string;
  badgeBorder: string;
  badgeText: string;
}

export interface CoverDesignState {
  // Content
  title: string;
  subtitle: string;
  showLevel: boolean;
  levelHeader: string;
  levelCode: string;
  levelLabel: string;
  levelColor: string;
  category: string;
  meta: string;
  author: string;
  icon: string;
  showFrontIcon: boolean;
  // Geometry & Export
  ratio: CoverAspectRatioKey;
  qualityMultiplier: CoverQualityMultiplier;
  // Background
  bgMode: CoverBgMode;
  presetId: string;
  customColorStart: string;
  customColorMid: string;
  customUseMid: boolean;
  customColorEnd: string;
  customGradientAngle: number;
  customIsDark: boolean;
  bgOverlay: number;
  bgBlur: number;
  pattern: CoverPatternId;
  // Layout & Typography
  layout: CoverLayoutId;
  fontFamily: string;
  titleSize: number;
  subtitleSize: number;
  showFrame: boolean;
  showHeroCard: boolean;
}

export interface SavedCoverPreset {
  id: string;
  name: string;
  design: CoverDesignState;
  thumbnailDataUrl?: string;
  avatarDataUrl?: string;
  bgImageDataUrl?: string;
  createdById?: string;
  createdByName?: string;
  createdAt: number;
  updatedAt: number;
}

export const COVER_QUALITY_MULTIPLIERS: readonly CoverQualityMultiplier[] = [1, 2, 3, 4, 5, 6] as const;

export const MAX_COVER_EXPORT_EDGE = 8192;
export const MAX_COVER_EXPORT_PIXELS = 48_000_000;

export const COVER_RATIOS: Record<
  CoverAspectRatioKey,
  { width: number; height: number; shortLabel: string; label: string }
> = {
  og: { width: 1200, height: 630, shortLabel: 'Blog 1200×630', label: '1200 × 630 px (Blog OG Cover)' },
  wide: { width: 1280, height: 720, shortLabel: '16:9 HD', label: '1280 × 720 px (16:9 YouTube/HD)' },
  square: { width: 1080, height: 1080, shortLabel: '1:1 Square', label: '1080 × 1080 px (1:1 Social)' },
  portrait: { width: 1080, height: 1350, shortLabel: '4:5 Post', label: '1080 × 1350 px (4:5 FB/IG Post)' },
  'fb-cover': { width: 1640, height: 624, shortLabel: 'FB Cover', label: '1640 × 624 px (Facebook Cover)' },
  story: { width: 1080, height: 1920, shortLabel: '9:16 Story', label: '1080 × 1920 px (9:16 Story/Reels)' },
};

export const COVER_BG_PRESETS: CoverBgPreset[] = [
  // Original 24 presets
  {
    id: 'aurora-indigo',
    name: 'Aurora Indigo',
    kmName: 'ពន្លឺអូរ៉ូរ៉ា',
    isDark: true,
    colors: ['#0f172a', '#1e1b4b', '#312e81'],
    orbs: [
      { x: 0.85, y: 0.2, r: 0.45, color: 'rgba(99, 102, 241, 0.45)' },
      { x: 0.15, y: 0.85, r: 0.4, color: 'rgba(14, 165, 233, 0.35)' },
      { x: 0.55, y: 0.5, r: 0.35, color: 'rgba(168, 85, 247, 0.22)' },
    ],
    accent: '#38bdf8',
    badgeBg: 'rgba(56, 189, 248, 0.18)',
    badgeBorder: 'rgba(56, 189, 248, 0.5)',
    badgeText: '#e0f2fe',
  },
  {
    id: 'sunset-coral',
    name: 'Sunset Coral',
    kmName: 'ថ្ងៃលិចក្តៅ',
    isDark: true,
    colors: ['#4c0519', '#be123c', '#f97316'],
    orbs: [
      { x: 0.8, y: 0.15, r: 0.5, color: 'rgba(251, 191, 36, 0.45)' },
      { x: 0.1, y: 0.9, r: 0.45, color: 'rgba(244, 63, 94, 0.4)' },
    ],
    accent: '#fde047',
    badgeBg: 'rgba(255, 255, 255, 0.18)',
    badgeBorder: 'rgba(255, 255, 255, 0.45)',
    badgeText: '#ffffff',
  },
  {
    id: 'emerald-forest',
    name: 'Emerald Forest',
    kmName: 'បៃតងធម្មជាតិ',
    isDark: true,
    colors: ['#022c22', '#064e3b', '#0d9488'],
    orbs: [
      { x: 0.9, y: 0.25, r: 0.48, color: 'rgba(52, 211, 153, 0.38)' },
      { x: 0.2, y: 0.8, r: 0.4, color: 'rgba(20, 184, 166, 0.35)' },
    ],
    accent: '#6ee7b7',
    badgeBg: 'rgba(110, 231, 183, 0.16)',
    badgeBorder: 'rgba(110, 231, 183, 0.45)',
    badgeText: '#ecfdf5',
  },
  {
    id: 'sky-minimal',
    name: 'Sky Minimal',
    kmName: 'ផ្ទៃមេឃស្រស់ថ្លា',
    isDark: false,
    colors: ['#f0f9ff', '#e0f2fe', '#eff6ff'],
    orbs: [
      { x: 0.85, y: 0.2, r: 0.42, color: 'rgba(56, 189, 248, 0.28)' },
      { x: 0.15, y: 0.85, r: 0.38, color: 'rgba(129, 140, 248, 0.22)' },
    ],
    accent: '#2563eb',
    badgeBg: 'rgba(37, 99, 235, 0.12)',
    badgeBorder: 'rgba(37, 99, 235, 0.3)',
    badgeText: '#1d4ed8',
  },
  {
    id: 'midnight-gold',
    name: 'Midnight Gold',
    kmName: 'រាត្រីមាស',
    isDark: true,
    colors: ['#09090b', '#18181b', '#27272a'],
    orbs: [
      { x: 0.85, y: 0.2, r: 0.45, color: 'rgba(245, 158, 11, 0.30)' },
      { x: 0.15, y: 0.85, r: 0.38, color: 'rgba(217, 119, 6, 0.22)' },
    ],
    accent: '#fbbf24',
    badgeBg: 'rgba(251, 191, 36, 0.15)',
    badgeBorder: 'rgba(251, 191, 36, 0.5)',
    badgeText: '#fef3c7',
  },
  {
    id: 'cyber-violet',
    name: 'Cyber Violet',
    kmName: 'ស្វាយទំនើប',
    isDark: true,
    colors: ['#2e1065', '#6d28d9', '#c026d3'],
    orbs: [
      { x: 0.85, y: 0.8, r: 0.48, color: 'rgba(244, 114, 182, 0.42)' },
      { x: 0.15, y: 0.15, r: 0.42, color: 'rgba(96, 165, 250, 0.35)' },
    ],
    accent: '#f0abfc',
    badgeBg: 'rgba(255, 255, 255, 0.16)',
    badgeBorder: 'rgba(255, 255, 255, 0.42)',
    badgeText: '#ffffff',
  },
  {
    id: 'warm-editorial',
    name: 'Warm Paper',
    kmName: 'ក្រដាសសៀវភៅ',
    isDark: false,
    colors: ['#fffbeb', '#fef3c7', '#ffedd5'],
    orbs: [
      { x: 0.88, y: 0.18, r: 0.4, color: 'rgba(251, 146, 60, 0.22)' },
      { x: 0.1, y: 0.9, r: 0.35, color: 'rgba(245, 158, 11, 0.18)' },
    ],
    accent: '#c2410c',
    badgeBg: 'rgba(194, 65, 12, 0.1)',
    badgeBorder: 'rgba(194, 65, 12, 0.32)',
    badgeText: '#9a3412',
  },
  {
    id: 'ocean-breeze',
    name: 'Ocean Breeze',
    kmName: 'រលកសមុទ្រ',
    isDark: true,
    colors: ['#0c4a6e', '#0369a1', '#06b6d4'],
    orbs: [
      { x: 0.8, y: 0.85, r: 0.5, color: 'rgba(103, 232, 249, 0.38)' },
      { x: 0.2, y: 0.15, r: 0.4, color: 'rgba(59, 130, 246, 0.38)' },
    ],
    accent: '#a5f3fc',
    badgeBg: 'rgba(255, 255, 255, 0.16)',
    badgeBorder: 'rgba(255, 255, 255, 0.42)',
    badgeText: '#ffffff',
  },
  {
    id: 'pastel-peach',
    name: 'Pastel Dream',
    kmName: 'ផ្កាឈូកស្រាល',
    isDark: false,
    colors: ['#fdf2f8', '#f5f3ff', '#fff1f2'],
    orbs: [
      { x: 0.85, y: 0.25, r: 0.45, color: 'rgba(244, 114, 182, 0.25)' },
      { x: 0.2, y: 0.78, r: 0.42, color: 'rgba(167, 139, 250, 0.28)' },
    ],
    accent: '#db2777',
    badgeBg: 'rgba(219, 39, 119, 0.1)',
    badgeBorder: 'rgba(219, 39, 119, 0.3)',
    badgeText: '#be185d',
  },
  {
    id: 'royal-khmer',
    name: 'Royal Maroon',
    kmName: 'ក្រហមរាជវាំង',
    isDark: true,
    colors: ['#3b0714', '#6b0f26', '#881337'],
    orbs: [
      { x: 0.85, y: 0.2, r: 0.48, color: 'rgba(251, 191, 36, 0.28)' },
      { x: 0.15, y: 0.85, r: 0.4, color: 'rgba(244, 63, 94, 0.28)' },
    ],
    accent: '#fcd34d',
    badgeBg: 'rgba(252, 211, 77, 0.16)',
    badgeBorder: 'rgba(252, 211, 77, 0.5)',
    badgeText: '#fef3c7',
  },
  {
    id: 'slate-tech',
    name: 'Slate Blueprint',
    kmName: 'បច្ចេកវិទ្យា',
    isDark: true,
    colors: ['#020617', '#0f172a', '#1e293b'],
    orbs: [
      { x: 0.9, y: 0.15, r: 0.45, color: 'rgba(16, 185, 129, 0.28)' },
      { x: 0.1, y: 0.85, r: 0.45, color: 'rgba(59, 130, 246, 0.32)' },
    ],
    accent: '#34d399',
    badgeBg: 'rgba(52, 211, 153, 0.15)',
    badgeBorder: 'rgba(52, 211, 153, 0.45)',
    badgeText: '#d1fae5',
  },
  {
    id: 'mint-fresh',
    name: 'Mint Fresh',
    kmName: 'បៃតងស្រាល',
    isDark: false,
    colors: ['#ecfdf5', '#f0fdfa', '#f8fafc'],
    orbs: [
      { x: 0.85, y: 0.25, r: 0.42, color: 'rgba(45, 212, 191, 0.28)' },
      { x: 0.18, y: 0.82, r: 0.4, color: 'rgba(52, 211, 153, 0.25)' },
    ],
    accent: '#0f766e',
    badgeBg: 'rgba(15, 118, 110, 0.1)',
    badgeBorder: 'rgba(15, 118, 110, 0.3)',
    badgeText: '#115e59',
  },
  {
    id: 'neon-tokyo',
    name: 'Neon Tokyo',
    kmName: 'នីអុងតូក្យូ',
    isDark: true,
    colors: ['#090418', '#1b0b3b', '#31105f'],
    orbs: [
      { x: 0.85, y: 0.2, r: 0.5, color: 'rgba(236, 72, 153, 0.45)' },
      { x: 0.15, y: 0.85, r: 0.48, color: 'rgba(6, 182, 212, 0.45)' },
    ],
    accent: '#22d3ee',
    badgeBg: 'rgba(34, 211, 238, 0.16)',
    badgeBorder: 'rgba(34, 211, 238, 0.5)',
    badgeText: '#cffafe',
  },
  {
    id: 'angkor-gold',
    name: 'Angkor Heritage',
    kmName: 'មាសអង្គរ',
    isDark: true,
    colors: ['#1c130a', '#3d2712', '#5c3a18'],
    orbs: [
      { x: 0.85, y: 0.22, r: 0.5, color: 'rgba(245, 158, 11, 0.36)' },
      { x: 0.15, y: 0.85, r: 0.42, color: 'rgba(217, 119, 6, 0.28)' },
    ],
    accent: '#fbbf24',
    badgeBg: 'rgba(251, 191, 36, 0.18)',
    badgeBorder: 'rgba(251, 191, 36, 0.55)',
    badgeText: '#fef3c7',
  },
  {
    id: 'nordic-snow',
    name: 'Nordic Clean',
    kmName: 'សស្អាតទំនើប',
    isDark: false,
    colors: ['#ffffff', '#f8fafc', '#f1f5f9'],
    orbs: [
      { x: 0.9, y: 0.15, r: 0.42, color: 'rgba(148, 163, 184, 0.22)' },
      { x: 0.1, y: 0.85, r: 0.38, color: 'rgba(99, 102, 241, 0.14)' },
    ],
    accent: '#0f172a',
    badgeBg: 'rgba(15, 23, 42, 0.08)',
    badgeBorder: 'rgba(15, 23, 42, 0.22)',
    badgeText: '#0f172a',
  },
  {
    id: 'matcha-latte',
    name: 'Matcha Cream',
    kmName: 'តែបៃតងស្រទន់',
    isDark: false,
    colors: ['#f7fee7', '#ecfccb', '#fefce8'],
    orbs: [
      { x: 0.85, y: 0.2, r: 0.45, color: 'rgba(132, 204, 22, 0.24)' },
      { x: 0.15, y: 0.85, r: 0.4, color: 'rgba(163, 230, 53, 0.22)' },
    ],
    accent: '#4d7c0f',
    badgeBg: 'rgba(77, 124, 15, 0.12)',
    badgeBorder: 'rgba(77, 124, 15, 0.32)',
    badgeText: '#3f6212',
  },
  {
    id: 'crimson-bold',
    name: 'Bold Crimson',
    kmName: 'ក្រហមដិតព័ត៌មាន',
    isDark: true,
    colors: ['#1a0505', '#7f1d1d', '#dc2626'],
    orbs: [
      { x: 0.82, y: 0.18, r: 0.48, color: 'rgba(248, 113, 113, 0.38)' },
      { x: 0.12, y: 0.88, r: 0.42, color: 'rgba(251, 146, 60, 0.28)' },
    ],
    accent: '#fca5a5',
    badgeBg: 'rgba(255, 255, 255, 0.18)',
    badgeBorder: 'rgba(255, 255, 255, 0.45)',
    badgeText: '#ffffff',
  },
  {
    id: 'electric-blue',
    name: 'Electric Cobalt',
    kmName: 'ខៀវបច្ចេកវិទ្យា',
    isDark: true,
    colors: ['#0f172a', '#1d4ed8', '#2563eb'],
    orbs: [
      { x: 0.88, y: 0.22, r: 0.5, color: 'rgba(56, 189, 248, 0.45)' },
      { x: 0.12, y: 0.8, r: 0.45, color: 'rgba(99, 102, 241, 0.38)' },
    ],
    accent: '#7dd3fc',
    badgeBg: 'rgba(255, 255, 255, 0.16)',
    badgeBorder: 'rgba(255, 255, 255, 0.42)',
    badgeText: '#ffffff',
  },
  {
    id: 'lavender-mist',
    name: 'Lavender Mist',
    kmName: 'ផ្កាឡាវេនឌ័រ',
    isDark: false,
    colors: ['#faf5ff', '#f3e8ff', '#eef2ff'],
    orbs: [
      { x: 0.85, y: 0.2, r: 0.46, color: 'rgba(192, 132, 252, 0.30)' },
      { x: 0.15, y: 0.82, r: 0.42, color: 'rgba(129, 140, 248, 0.25)' },
    ],
    accent: '#7e22ce',
    badgeBg: 'rgba(126, 34, 206, 0.10)',
    badgeBorder: 'rgba(126, 34, 206, 0.30)',
    badgeText: '#6b21a8',
  },
  {
    id: 'coffee-roast',
    name: 'Espresso Warm',
    kmName: 'កាហ្វេប្រណីត',
    isDark: true,
    colors: ['#1c1917', '#292524', '#44403c'],
    orbs: [
      { x: 0.85, y: 0.22, r: 0.48, color: 'rgba(217, 119, 6, 0.28)' },
      { x: 0.15, y: 0.85, r: 0.4, color: 'rgba(180, 83, 9, 0.22)' },
    ],
    accent: '#fdba74',
    badgeBg: 'rgba(253, 186, 116, 0.16)',
    badgeBorder: 'rgba(253, 186, 116, 0.45)',
    badgeText: '#ffedd5',
  },
  {
    id: 'tropical-lime',
    name: 'Tropical Citrus',
    kmName: 'ត្រូពិចស្រស់',
    isDark: true,
    colors: ['#042f2e', '#0f766e', '#16a34a'],
    orbs: [
      { x: 0.85, y: 0.18, r: 0.5, color: 'rgba(163, 230, 53, 0.40)' },
      { x: 0.15, y: 0.85, r: 0.45, color: 'rgba(45, 212, 191, 0.35)' },
    ],
    accent: '#bef264',
    badgeBg: 'rgba(190, 242, 100, 0.18)',
    badgeBorder: 'rgba(190, 242, 100, 0.5)',
    badgeText: '#ecfccb',
  },
  {
    id: 'monochrome-ink',
    name: 'Monochrome Noir',
    kmName: 'ខ្មៅ-ស ទំនើប',
    isDark: true,
    colors: ['#000000', '#111827', '#1f2937'],
    orbs: [
      { x: 0.85, y: 0.2, r: 0.45, color: 'rgba(255, 255, 255, 0.12)' },
      { x: 0.15, y: 0.85, r: 0.4, color: 'rgba(156, 163, 175, 0.14)' },
    ],
    accent: '#e5e7eb',
    badgeBg: 'rgba(255, 255, 255, 0.12)',
    badgeBorder: 'rgba(255, 255, 255, 0.35)',
    badgeText: '#ffffff',
  },
  {
    id: 'peach-sunset',
    name: 'Peach Sorbet',
    kmName: 'ទឹកក្រូចផ្អែម',
    isDark: false,
    colors: ['#fff7ed', '#ffedd5', '#ffe4e6'],
    orbs: [
      { x: 0.85, y: 0.2, r: 0.46, color: 'rgba(251, 146, 60, 0.30)' },
      { x: 0.15, y: 0.82, r: 0.42, color: 'rgba(251, 113, 133, 0.26)' },
    ],
    accent: '#ea580c',
    badgeBg: 'rgba(234, 88, 12, 0.10)',
    badgeBorder: 'rgba(234, 88, 12, 0.30)',
    badgeText: '#c2410c',
  },
  {
    id: 'deep-space',
    name: 'Deep Galaxy',
    kmName: 'អវកាសជ្រៅ',
    isDark: true,
    colors: ['#020617', '#1e1b4b', '#4c1d95'],
    orbs: [
      { x: 0.8, y: 0.25, r: 0.5, color: 'rgba(139, 92, 246, 0.45)' },
      { x: 0.2, y: 0.8, r: 0.45, color: 'rgba(59, 130, 246, 0.38)' },
      { x: 0.5, y: 0.1, r: 0.35, color: 'rgba(236, 72, 153, 0.24)' },
    ],
    accent: '#c4b5fd',
    badgeBg: 'rgba(196, 181, 253, 0.16)',
    badgeBorder: 'rgba(196, 181, 253, 0.45)',
    badgeText: '#f5f3ff',
  },

  // 12 New Curated Backgrounds (6 Dark + 6 Light)
  {
    id: 'cambodia-royal-blue',
    name: 'Cambodia Royal Blue',
    kmName: 'ខៀវសាលាប្រណីត',
    isDark: true,
    colors: ['#0c1c47', '#1e3a8a', '#2563eb'],
    orbs: [
      { x: 0.84, y: 0.2, r: 0.48, color: 'rgba(251, 191, 36, 0.34)' },
      { x: 0.15, y: 0.85, r: 0.44, color: 'rgba(56, 189, 248, 0.32)' },
    ],
    accent: '#fbbf24',
    badgeBg: 'rgba(251, 191, 36, 0.18)',
    badgeBorder: 'rgba(251, 191, 36, 0.52)',
    badgeText: '#fef3c7',
  },
  {
    id: 'khmer-temple-sunset',
    name: 'Temple Sunset',
    kmName: 'ប្រាសាទថ្ងៃលិច',
    isDark: true,
    colors: ['#271209', '#7c2d12', '#d97706'],
    orbs: [
      { x: 0.82, y: 0.2, r: 0.52, color: 'rgba(253, 230, 138, 0.36)' },
      { x: 0.16, y: 0.84, r: 0.42, color: 'rgba(234, 88, 12, 0.36)' },
    ],
    accent: '#fde68a',
    badgeBg: 'rgba(253, 230, 138, 0.18)',
    badgeBorder: 'rgba(253, 230, 138, 0.48)',
    badgeText: '#fffbeb',
  },
  {
    id: 'sapphire-glass',
    name: 'Sapphire Glass',
    kmName: 'ត្បូងកណ្តៀងភ្លឺ',
    isDark: true,
    colors: ['#04152e', '#0f3460', '#0284c7'],
    orbs: [
      { x: 0.86, y: 0.18, r: 0.48, color: 'rgba(56, 189, 248, 0.42)' },
      { x: 0.18, y: 0.84, r: 0.4, color: 'rgba(125, 211, 252, 0.25)' },
    ],
    accent: '#38bdf8',
    badgeBg: 'rgba(56, 189, 248, 0.16)',
    badgeBorder: 'rgba(56, 189, 248, 0.48)',
    badgeText: '#e0f2fe',
  },
  {
    id: 'rose-velvet',
    name: 'Rose Velvet',
    kmName: 'ផ្កាកុលាបក្រមៅ',
    isDark: true,
    colors: ['#2b081b', '#701a4b', '#be185d'],
    orbs: [
      { x: 0.85, y: 0.22, r: 0.46, color: 'rgba(249, 168, 212, 0.38)' },
      { x: 0.14, y: 0.85, r: 0.42, color: 'rgba(244, 114, 182, 0.32)' },
    ],
    accent: '#f9a8d4',
    badgeBg: 'rgba(249, 168, 212, 0.18)',
    badgeBorder: 'rgba(249, 168, 212, 0.46)',
    badgeText: '#fdf2f8',
  },
  {
    id: 'jade-aurora',
    name: 'Jade Aurora',
    kmName: 'ត្បូងមរកត',
    isDark: true,
    colors: ['#041f1c', '#065f46', '#047857'],
    orbs: [
      { x: 0.82, y: 0.2, r: 0.48, color: 'rgba(94, 234, 212, 0.36)' },
      { x: 0.18, y: 0.82, r: 0.4, color: 'rgba(16, 185, 129, 0.35)' },
    ],
    accent: '#5eead4',
    badgeBg: 'rgba(94, 234, 212, 0.16)',
    badgeBorder: 'rgba(94, 234, 212, 0.46)',
    badgeText: '#f0fdfa',
  },
  {
    id: 'obsidian-cyan',
    name: 'Obsidian Cyan',
    kmName: 'ខ្មៅទឹកសមុទ្រ',
    isDark: true,
    colors: ['#030712', '#0c1a2e', '#0e7490'],
    orbs: [
      { x: 0.85, y: 0.2, r: 0.5, color: 'rgba(34, 211, 238, 0.38)' },
      { x: 0.15, y: 0.82, r: 0.42, color: 'rgba(59, 130, 246, 0.3)' },
    ],
    accent: '#22d3ee',
    badgeBg: 'rgba(34, 211, 238, 0.16)',
    badgeBorder: 'rgba(34, 211, 238, 0.48)',
    badgeText: '#ecfeff',
  },
  {
    id: 'ivory-gold',
    name: 'Ivory Gold',
    kmName: 'ភ្លុកមាស',
    isDark: false,
    colors: ['#fffdf7', '#fef9e7', '#f8f1dc'],
    orbs: [
      { x: 0.86, y: 0.2, r: 0.44, color: 'rgba(217, 119, 6, 0.20)' },
      { x: 0.14, y: 0.84, r: 0.38, color: 'rgba(245, 158, 11, 0.16)' },
    ],
    accent: '#b45309',
    badgeBg: 'rgba(180, 83, 9, 0.10)',
    badgeBorder: 'rgba(180, 83, 9, 0.32)',
    badgeText: '#92400e',
  },
  {
    id: 'sakura-blossom',
    name: 'Sakura Blossom',
    kmName: 'ផ្កាសាគូរ៉ា',
    isDark: false,
    colors: ['#fff5f7', '#ffe4e9', '#fce7f3'],
    orbs: [
      { x: 0.86, y: 0.22, r: 0.44, color: 'rgba(244, 114, 182, 0.26)' },
      { x: 0.16, y: 0.84, r: 0.38, color: 'rgba(251, 113, 133, 0.22)' },
    ],
    accent: '#db2777',
    badgeBg: 'rgba(219, 39, 119, 0.10)',
    badgeBorder: 'rgba(219, 39, 119, 0.30)',
    badgeText: '#9d174d',
  },
  {
    id: 'cloud-indigo',
    name: 'Cloud Indigo',
    kmName: 'ពពកខៀវស្រាល',
    isDark: false,
    colors: ['#f5f7ff', '#e0e7ff', '#eff6ff'],
    orbs: [
      { x: 0.85, y: 0.2, r: 0.44, color: 'rgba(99, 102, 241, 0.24)' },
      { x: 0.15, y: 0.82, r: 0.4, color: 'rgba(59, 130, 246, 0.22)' },
    ],
    accent: '#4338ca',
    badgeBg: 'rgba(67, 56, 202, 0.10)',
    badgeBorder: 'rgba(67, 56, 202, 0.30)',
    badgeText: '#3730a3',
  },
  {
    id: 'sunlit-sand',
    name: 'Sunlit Sand',
    kmName: 'ខ្សាច់ពន្លឺថ្ងៃ',
    isDark: false,
    colors: ['#fdfbf7', '#f5ebe0', '#ede0d4'],
    orbs: [
      { x: 0.86, y: 0.18, r: 0.42, color: 'rgba(194, 65, 12, 0.18)' },
      { x: 0.14, y: 0.86, r: 0.38, color: 'rgba(217, 119, 6, 0.16)' },
    ],
    accent: '#9a3412',
    badgeBg: 'rgba(154, 52, 18, 0.10)',
    badgeBorder: 'rgba(154, 52, 18, 0.28)',
    badgeText: '#7c2d12',
  },
  {
    id: 'ice-mint',
    name: 'Ice Mint',
    kmName: 'ទឹកកកបៃតង',
    isDark: false,
    colors: ['#f0fdfa', '#ccfbf1', '#ecfeff'],
    orbs: [
      { x: 0.84, y: 0.22, r: 0.44, color: 'rgba(20, 184, 166, 0.24)' },
      { x: 0.16, y: 0.84, r: 0.38, color: 'rgba(6, 182, 212, 0.22)' },
    ],
    accent: '#0f766e',
    badgeBg: 'rgba(15, 118, 110, 0.10)',
    badgeBorder: 'rgba(15, 118, 110, 0.30)',
    badgeText: '#115e59',
  },
  {
    id: 'cotton-candy',
    name: 'Cotton Candy',
    kmName: 'ស្ករសំឡីទំនើប',
    isDark: false,
    colors: ['#f0f9ff', '#fae8ff', '#fff1f2'],
    orbs: [
      { x: 0.85, y: 0.22, r: 0.46, color: 'rgba(168, 85, 247, 0.24)' },
      { x: 0.15, y: 0.82, r: 0.42, color: 'rgba(56, 189, 248, 0.24)' },
    ],
    accent: '#9333ea',
    badgeBg: 'rgba(147, 51, 234, 0.10)',
    badgeBorder: 'rgba(147, 51, 234, 0.30)',
    badgeText: '#7e22ce',
  },
];

export const COVER_LAYOUT_OPTIONS: Array<{
  id: CoverLayoutId;
  kmName: string;
  enName: string;
  description: string;
}> = [
  { id: 'left', kmName: 'ឆ្វេងទំនើប', enName: 'Modern Left', description: 'អក្សរខាងឆ្វេង និងកាត Level ធំខាងស្តាំ' },
  { id: 'center', kmName: 'កណ្តាល', enName: 'Center Hero', description: 'តម្រៀបចំកណ្តាល ស្អាតសាមញ្ញ' },
  { id: 'card', kmName: 'កាតកញ្ចក់', enName: 'Glass Card', description: 'ប្រអប់កញ្ចក់អណ្តែតលើផ្ទៃខាងក្រោយ' },
  { id: 'split', kmName: 'បែងចែក ២ ផ្នែក', enName: 'Split 2-Tone', description: 'ពុះចែក ២ ផ្ទាំងជាមួយឆ្នូតពណ៌កាត់' },
  { id: 'magazine', kmName: 'ទស្សនាវដ្ដី', enName: 'Magazine', description: 'ក្បាលព័ត៌មានទស្សនាវដ្ដី និងលេខទឹកប្រាក់' },
  { id: 'minimal-border', kmName: 'ស៊ុមប្រណីត', enName: 'Classic Frame', description: 'ស៊ុមពីរជាន់ និងបន្ទាត់គั่นកណ្តាល' },
  { id: 'browser', kmName: 'បង្អួចកម្មវិធី', enName: 'Tech Window', description: 'ទម្រង់បង្អួច macOS Browser សម្រាប់កូដ' },
  { id: 'ribbon-school', kmName: 'បដាសាលា', enName: 'Academic Banner', description: 'របារបដាខាងលើ និងផ្ទាំងមេរៀនសាលា' },
  { id: 'bold-diagonal', kmName: 'កាត់ទ្រេតទំនើប', enName: 'Bold Diagonal', description: 'បន្ទះពណ៌កាត់ទ្រេតច្បាស់លេចធ្លោ' },
  { id: 'neon-frame', kmName: 'ស៊ុមភ្លឺ 3D', enName: 'Neon Glow Frame', description: 'ស៊ុមបញ្ចេញពន្លឺជាមួយជ្រុងបច្ចេកវិទ្យា' },
  { id: 'editorial-quote', kmName: 'ដកស្រង់ពាក្យ', enName: 'Editorial Quote', description: 'សញ្ញាដកស្រង់ធំ និងរបារអក្សរចំហៀង' },
  { id: 'photo-hero', kmName: 'កាតខាងក្រោម', enName: 'Photo Hero Glass', description: 'ទុកខាងលើបង្ហាញរូបBG និងកាតកញ្ចក់ខាងក្រោម' },
];

export const COVER_PATTERN_OPTIONS: Array<{ id: CoverPatternId; label: string }> = [
  { id: 'dots', label: 'ចំណុច (Dots)' },
  { id: 'grid', label: 'ក្រឡា (Grid)' },
  { id: 'waves', label: 'រលក (Waves)' },
  { id: 'diagonal', label: 'ឆ្នូតទ្រេត' },
  { id: 'circles', label: 'រង្វង់ធំៗ' },
  { id: 'plus', label: 'សញ្ញាបូក (+)' },
  { id: 'sparkles', label: 'ផ្កាយភ្លឺ ✨' },
  { id: 'hexagons', label: 'សំបុកឃ្មុំ' },
  { id: 'chevron', label: 'រលកមុំ (Chevron)' },
  { id: 'khmer-corner', label: 'ក្បាច់ជ្រុងខ្មែរ' },
  { id: 'mesh-rings', label: 'គន្លងរង្វង់' },
  { id: 'none', label: 'គ្មាន (None)' },
];

export const COVER_FONT_OPTIONS: Array<{ value: string; label: string; loadFamily: string }> = [
  { value: '"Kantumruy Pro", "Inter", sans-serif', label: 'Kantumruy Pro (ទំនើប ស្អាត)', loadFamily: 'Kantumruy Pro' },
  { value: '"Noto Sans Khmer", "Inter", sans-serif', label: 'Noto Sans Khmer (ច្បាស់ ងាយអាន)', loadFamily: 'Noto Sans Khmer' },
  { value: '"Noto Serif Khmer", Georgia, serif', label: 'Noto Serif Khmer (អក្សរប្រណីត)', loadFamily: 'Noto Serif Khmer' },
  { value: '"Niradei", "Kantumruy Pro", sans-serif', label: 'Niradei (ស្ទីលផ្លូវការ ស្អាត)', loadFamily: 'Niradei' },
  { value: '"Battambang", "Inter", sans-serif', label: 'Battambang (សំណេរទន់ភ្លន់)', loadFamily: 'Battambang' },
  { value: '"Koulen", "Kantumruy Pro", sans-serif', label: 'Koulen (ចំណងជើងធំ ច្បាស់)', loadFamily: 'Koulen' },
  { value: '"Moul", "Noto Serif Khmer", serif', label: 'Moul (អក្សរមូលផ្លូវការ)', loadFamily: 'Moul' },
  { value: '"Suwannaphum", "Noto Serif Khmer", serif', label: 'Suwannaphum (បុរាណក្លាស៊ិក)', loadFamily: 'Suwannaphum' },
];

export const ENGLISH_LEVELS = [
  { code: 'A1', label: 'Beginner', color: '#10b981' },
  { code: 'A2', label: 'Elementary', color: '#14b8a6' },
  { code: 'B1', label: 'Intermediate', color: '#3b82f6' },
  { code: 'B2', label: 'Upper-Int', color: '#6366f1' },
  { code: 'C1', label: 'Advanced', color: '#8b5cf6' },
  { code: 'C2', label: 'Proficient', color: '#ec4899' },
  { code: 'ALL', label: 'All Levels', color: '#f59e0b' },
] as const;

export interface CoverContentTemplate {
  id: string;
  name: string;
  emoji: string;
  title: string;
  subtitle: string;
  category: string;
  levelHeader: string;
  levelCode: string;
  levelLabel: string;
  levelColor: string;
  showLevel: boolean;
  meta: string;
  author: string;
  icon: string;
  presetId: string;
  layout: CoverLayoutId;
  pattern: CoverPatternId;
}

export const COVER_CONTENT_TEMPLATES: CoverContentTemplate[] = [
  {
    id: 'school-lesson',
    name: 'មេរៀនសាលា BSIS',
    emoji: '🏫',
    title: 'មេរៀនភាសាអង់គ្លេសប្រចាំសប្តាហ៍៖ វេយ្យាករណ៍ និងការសន្ទនា',
    subtitle: 'សាលាអន្តរជាតិ ប្រេនស្តម (BSIS) • សម្រាប់សិស្សានុសិស្សគ្រប់កម្រិត',
    category: 'BSIS ACADEMY',
    levelHeader: 'TERM LESSON',
    levelCode: 'B1',
    levelLabel: 'General English',
    levelColor: '#2563eb',
    showLevel: true,
    meta: '2026 Curriculum • BSIS',
    author: 'Brainstorm International School',
    icon: '🏫',
    presetId: 'cambodia-royal-blue',
    layout: 'ribbon-school',
    pattern: 'khmer-corner',
  },
  {
    id: 'english',
    name: 'រៀនអង់គ្លេស',
    emoji: '🇬🇧',
    title: '១០ គន្លឹះសំខាន់ៗ ដើម្បីនិយាយភាសាអង់គ្លេសឱ្យបានស្ទាត់ជំនាញ',
    subtitle: 'រៀនវាក្យសព្ទ និងការបញ្ចេញសំឡេងប្រចាំថ្ងៃជាមួយឧទាហរណ៍ជាក់ស្ដែង',
    category: 'SPEAKING TIPS',
    levelHeader: 'ENGLISH LEVEL',
    levelCode: 'B1',
    levelLabel: 'Intermediate',
    levelColor: '#3b82f6',
    showLevel: true,
    meta: '5 min read • Lesson #12',
    author: 'EnglishKhmer.com',
    icon: '🇬🇧',
    presetId: 'aurora-indigo',
    layout: 'left',
    pattern: 'dots',
  },
  {
    id: 'tech',
    name: 'បច្ចេកវិទ្យា & កូដ',
    emoji: '💻',
    title: 'របៀបបង្កើត Web App ទំនើបជាមួយ AI ក្នុងរយៈពេល ១៥ នាទី',
    subtitle: 'មេរៀនសរសេរកូដលម្អិតពីដំបូងរហូតដល់ដាក់ឱ្យប្រើប្រាស់ពិតប្រាកដ',
    category: 'TECH TUTORIAL',
    levelHeader: 'DIFFICULTY',
    levelCode: 'DEV',
    levelLabel: 'Step-by-Step',
    levelColor: '#06b6d4',
    showLevel: true,
    meta: '8 min read • JavaScript & AI',
    author: 'KhmerDev Blog',
    icon: '💻',
    presetId: 'slate-tech',
    layout: 'browser',
    pattern: 'grid',
  },
  {
    id: 'business',
    name: 'អាជីវកម្ម & ទីផ្សារ',
    emoji: '📈',
    title: 'យុទ្ធសាស្ត្រទីផ្សារឌីជីថល ៥ ចំណុច ដើម្បីបង្កើនការលក់ទ្វេដង',
    subtitle: 'វិភាគទិន្នន័យអតិថិជន និងការកសាងម៉ាកយីហោឱ្យរឹងមាំក្នុងឆ្នាំ ២០២៦',
    category: 'BUSINESS GROWTH',
    levelHeader: 'EDITION',
    levelCode: '2026',
    levelLabel: 'Case Study',
    levelColor: '#f59e0b',
    showLevel: true,
    meta: '6 min read • Marketing Strategy',
    author: 'BizInsight KH',
    icon: '📈',
    presetId: 'midnight-gold',
    layout: 'split',
    pattern: 'diagonal',
  },
  {
    id: 'podcast',
    name: 'ផតខាស & វីដេអូ',
    emoji: '🎙️',
    title: 'កិច្ចសម្ភាសន៍ពិសេស៖ ដំណើរជីវិត និងការបង្កើតអាជីពលើអនឡាញ',
    subtitle: 'ស្ដាប់បទពិសោធន៍ផ្ទាល់ពីវាគ្មិនកិត្តិយស និងមេរៀនជីវិតដែលមិនគួររំលង',
    category: 'PODCAST TALK',
    levelHeader: 'EPISODE',
    levelCode: 'EP.24',
    levelLabel: '45 Mins Audio',
    levelColor: '#ec4899',
    showLevel: true,
    meta: 'New Episode • YouTube & Spotify',
    author: 'The Khmer Creator Show',
    icon: '🎙️',
    presetId: 'neon-tokyo',
    layout: 'card',
    pattern: 'waves',
  },
  {
    id: 'news',
    name: 'ព័ត៌មាន & វិភាគ',
    emoji: '📰',
    title: 'សេដ្ឋកិច្ចឌីជីថលនៅអាស៊ីអាគ្នេយ៍៖ ឱកាសថ្មីសម្រាប់យុវជនកម្ពុជា',
    subtitle: 'របាយការណ៍វិភាគស៊ីជម្រៅអំពីនិន្នាការការងារ និងជំនាញនាពេលអនាគត',
    category: 'SPECIAL REPORT',
    levelHeader: 'ISSUE NO.',
    levelCode: '#08',
    levelLabel: 'Deep Analysis',
    levelColor: '#dc2626',
    showLevel: true,
    meta: 'Editorial • 7 min read',
    author: 'Phnom Penh Editorial',
    icon: '📰',
    presetId: 'nordic-snow',
    layout: 'magazine',
    pattern: 'none',
  },
  {
    id: 'travel',
    name: 'ទេសចរណ៍ & ជីវិត',
    emoji: '✈️',
    title: 'កន្លែងកម្សាន្តធម្មជាតិ ៧ កន្លែងដែលស្អាតបំផុតសម្រាប់ចុងសប្ដាហ៍',
    subtitle: 'មគ្គុទ្ទេសក៍ធ្វើដំណើរ កន្លែងស្នាក់នៅ និងម្ហូបអាហារប្រចាំតំបន់',
    category: 'TRAVEL GUIDE',
    levelHeader: 'HIGHLIGHT',
    levelCode: 'TOP 7',
    levelLabel: 'Must Visit',
    levelColor: '#0f766e',
    showLevel: true,
    meta: 'Weekend Trip • Cambodia',
    author: 'Wanderlust KH',
    icon: '✈️',
    presetId: 'matcha-latte',
    layout: 'minimal-border',
    pattern: 'circles',
  },
  {
    id: 'quote',
    name: 'គំនិត & លើកទឹកចិត្ត',
    emoji: '💡',
    title: 'ភាពជោគជ័យមិនមែនកើតឡើងក្នុងមួយថ្ងៃទេ តែកើតពីការព្យាយាមរៀងរាល់ថ្ងៃ',
    subtitle: 'អត្ថបទខ្លីសម្រាប់កសាងទម្លាប់ល្អ និងផ្នត់គំនិតវិជ្ជមាន',
    category: 'DAILY MINDSET',
    levelHeader: 'INSIGHT',
    levelCode: '★',
    levelLabel: 'Self Growth',
    levelColor: '#d97706',
    showLevel: false,
    meta: '3 min read • Motivation',
    author: 'Mindful Reading',
    icon: '💡',
    presetId: 'warm-editorial',
    layout: 'editorial-quote',
    pattern: 'sparkles',
  },
  {
    id: 'course',
    name: 'វគ្គសិក្សា & សិក្ខាសាលា',
    emoji: '🎓',
    title: 'វគ្គសិក្សាខ្លី៖ ជំនាញរចនាក្រាហ្វិក និងការបង្កើតមាតិកាឌីជីថល',
    subtitle: 'ចុះឈ្មោះចូលរួមដោយឥតគិតថ្លៃ • មានវិញ្ញាបនបត្របញ្ជាក់ការសិក្សា',
    category: 'FREE WORKSHOP',
    levelHeader: 'REGISTER',
    levelCode: 'FREE',
    levelLabel: 'Open Now',
    levelColor: '#7c3aed',
    showLevel: true,
    meta: 'Online Live • Saturday 8:00 PM',
    author: 'Creative Academy KH',
    icon: '🎓',
    presetId: 'cyber-violet',
    layout: 'bold-diagonal',
    pattern: 'plus',
  },
];

export const DEFAULT_COVER_DESIGN: CoverDesignState = {
  title: '១០ គន្លឹះសំខាន់ៗ ដើម្បីនិយាយភាសាអង់គ្លេសឱ្យបានស្ទាត់ជំនាញ',
  subtitle: 'រៀនវាក្យសព្ទ និងការបញ្ចេញសំឡេងប្រចាំថ្ងៃជាមួយឧទាហរណ៍ជាក់ស្ដែង',
  showLevel: true,
  levelHeader: 'ENGLISH LEVEL',
  levelCode: 'B1',
  levelLabel: 'Intermediate',
  levelColor: '#3b82f6',
  category: 'SPEAKING TIPS',
  meta: '5 min read • Lesson #12',
  author: 'EnglishKhmer.com',
  icon: '🇬🇧',
  showFrontIcon: true,
  ratio: 'og',
  qualityMultiplier: 2,
  bgMode: 'preset',
  presetId: 'aurora-indigo',
  customColorStart: '#1e1b4b',
  customColorMid: '#312e81',
  customUseMid: false,
  customColorEnd: '#4f46e5',
  customGradientAngle: 135,
  customIsDark: true,
  bgOverlay: 55,
  bgBlur: 0,
  pattern: 'dots',
  layout: 'left',
  fontFamily: '"Kantumruy Pro", "Inter", sans-serif',
  titleSize: 58,
  subtitleSize: 24,
  showFrame: true,
  showHeroCard: true,
};

const VALID_RATIOS = new Set<CoverAspectRatioKey>(['og', 'wide', 'square', 'portrait', 'fb-cover', 'story']);
const VALID_BG_MODES = new Set<CoverBgMode>(['preset', 'custom-gradient', 'image']);
const VALID_LAYOUTS = new Set<CoverLayoutId>(COVER_LAYOUT_OPTIONS.map((l) => l.id));
const VALID_PATTERNS = new Set<CoverPatternId>(COVER_PATTERN_OPTIONS.map((p) => p.id));
const VALID_PRESET_IDS = new Set<string>(COVER_BG_PRESETS.map((p) => p.id));

function clampNumber(val: unknown, min: number, max: number, fallback: number): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, num));
}

function asString(val: unknown, fallback: string): string {
  return typeof val === 'string' ? val : fallback;
}

export function resolveCoverExportDimensions(
  ratio: CoverAspectRatioKey,
  multiplier: number
): {
  width: number;
  height: number;
  baseWidth: number;
  baseHeight: number;
  scaleX: number;
  scaleY: number;
  effectiveScale: number;
  wasCapped: boolean;
} {
  const base = COVER_RATIOS[ratio] || COVER_RATIOS.og;
  const safeMult = clampNumber(multiplier, 1, 6, 2);
  const rawW = Math.round(base.width * safeMult);
  const rawH = Math.round(base.height * safeMult);

  const edgeFactor = Math.min(1, MAX_COVER_EXPORT_EDGE / rawW, MAX_COVER_EXPORT_EDGE / rawH);
  const pixelFactor =
    rawW * rawH > MAX_COVER_EXPORT_PIXELS
      ? Math.sqrt(MAX_COVER_EXPORT_PIXELS / (rawW * rawH))
      : 1;
  const capFactor = Math.min(edgeFactor, pixelFactor);

  if (capFactor < 0.9999) {
    const width = Math.max(1, Math.floor(rawW * capFactor));
    const height = Math.max(1, Math.floor(rawH * capFactor));
    return {
      width,
      height,
      baseWidth: base.width,
      baseHeight: base.height,
      scaleX: width / base.width,
      scaleY: height / base.height,
      effectiveScale: Math.round((width / base.width) * 100) / 100,
      wasCapped: true,
    };
  }

  return {
    width: rawW,
    height: rawH,
    baseWidth: base.width,
    baseHeight: base.height,
    scaleX: rawW / base.width,
    scaleY: rawH / base.height,
    effectiveScale: safeMult,
    wasCapped: false,
  };
}

export function sanitizeCoverDesignState(raw: unknown): CoverDesignState {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};

  const ratioRaw = obj.ratio as CoverAspectRatioKey;
  const bgModeRaw = obj.bgMode as CoverBgMode;
  const layoutRaw = obj.layout as CoverLayoutId;
  const patternRaw = obj.pattern as CoverPatternId;
  const presetRaw = asString(obj.presetId, DEFAULT_COVER_DESIGN.presetId);
  const multRaw = Math.round(clampNumber(obj.qualityMultiplier, 1, 6, DEFAULT_COVER_DESIGN.qualityMultiplier));
  const safeMult = (COVER_QUALITY_MULTIPLIERS.includes(multRaw as CoverQualityMultiplier)
    ? multRaw
    : DEFAULT_COVER_DESIGN.qualityMultiplier) as CoverQualityMultiplier;

  return {
    title: asString(obj.title, DEFAULT_COVER_DESIGN.title),
    subtitle: asString(obj.subtitle, DEFAULT_COVER_DESIGN.subtitle),
    showLevel: typeof obj.showLevel === 'boolean' ? obj.showLevel : DEFAULT_COVER_DESIGN.showLevel,
    levelHeader: asString(obj.levelHeader, DEFAULT_COVER_DESIGN.levelHeader),
    levelCode: asString(obj.levelCode, DEFAULT_COVER_DESIGN.levelCode),
    levelLabel: asString(obj.levelLabel, DEFAULT_COVER_DESIGN.levelLabel),
    levelColor: asString(obj.levelColor, DEFAULT_COVER_DESIGN.levelColor),
    category: asString(obj.category, DEFAULT_COVER_DESIGN.category),
    meta: asString(obj.meta, DEFAULT_COVER_DESIGN.meta),
    author: asString(obj.author, DEFAULT_COVER_DESIGN.author),
    icon: asString(obj.icon, DEFAULT_COVER_DESIGN.icon),
    showFrontIcon:
      typeof obj.showFrontIcon === 'boolean' ? obj.showFrontIcon : DEFAULT_COVER_DESIGN.showFrontIcon,
    ratio: VALID_RATIOS.has(ratioRaw) ? ratioRaw : DEFAULT_COVER_DESIGN.ratio,
    qualityMultiplier: safeMult,
    bgMode: VALID_BG_MODES.has(bgModeRaw) ? bgModeRaw : DEFAULT_COVER_DESIGN.bgMode,
    presetId: VALID_PRESET_IDS.has(presetRaw) ? presetRaw : DEFAULT_COVER_DESIGN.presetId,
    customColorStart: asString(obj.customColorStart, DEFAULT_COVER_DESIGN.customColorStart),
    customColorMid: asString(obj.customColorMid, DEFAULT_COVER_DESIGN.customColorMid),
    customUseMid:
      typeof obj.customUseMid === 'boolean' ? obj.customUseMid : DEFAULT_COVER_DESIGN.customUseMid,
    customColorEnd: asString(obj.customColorEnd, DEFAULT_COVER_DESIGN.customColorEnd),
    customGradientAngle: clampNumber(obj.customGradientAngle, 0, 360, DEFAULT_COVER_DESIGN.customGradientAngle),
    customIsDark:
      typeof obj.customIsDark === 'boolean' ? obj.customIsDark : DEFAULT_COVER_DESIGN.customIsDark,
    bgOverlay: clampNumber(obj.bgOverlay, 0, 85, DEFAULT_COVER_DESIGN.bgOverlay),
    bgBlur: clampNumber(obj.bgBlur, 0, 16, DEFAULT_COVER_DESIGN.bgBlur),
    pattern: VALID_PATTERNS.has(patternRaw) ? patternRaw : DEFAULT_COVER_DESIGN.pattern,
    layout: VALID_LAYOUTS.has(layoutRaw) ? layoutRaw : DEFAULT_COVER_DESIGN.layout,
    fontFamily: asString(obj.fontFamily, DEFAULT_COVER_DESIGN.fontFamily),
    titleSize: clampNumber(obj.titleSize, 36, 96, DEFAULT_COVER_DESIGN.titleSize),
    subtitleSize: clampNumber(obj.subtitleSize, 16, 36, DEFAULT_COVER_DESIGN.subtitleSize),
    showFrame: typeof obj.showFrame === 'boolean' ? obj.showFrame : DEFAULT_COVER_DESIGN.showFrame,
    showHeroCard:
      typeof obj.showHeroCard === 'boolean' ? obj.showHeroCard : DEFAULT_COVER_DESIGN.showHeroCard,
  };
}

export function normalizeSavedCoverPreset(raw: unknown): SavedCoverPreset | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const id = typeof obj.id === 'string' ? obj.id.trim() : '';
  const name = typeof obj.name === 'string' ? obj.name.trim() : '';
  if (!id || !name) return null;

  const createdAt =
    typeof obj.createdAt === 'number' && Number.isFinite(obj.createdAt)
      ? obj.createdAt
      : Date.now();
  const updatedAt =
    typeof obj.updatedAt === 'number' && Number.isFinite(obj.updatedAt)
      ? obj.updatedAt
      : createdAt;

  return {
    id,
    name,
    design: sanitizeCoverDesignState(obj.design),
    thumbnailDataUrl:
      typeof obj.thumbnailDataUrl === 'string' && obj.thumbnailDataUrl ? obj.thumbnailDataUrl : undefined,
    avatarDataUrl:
      typeof obj.avatarDataUrl === 'string' && obj.avatarDataUrl ? obj.avatarDataUrl : undefined,
    bgImageDataUrl:
      typeof obj.bgImageDataUrl === 'string' && obj.bgImageDataUrl ? obj.bgImageDataUrl : undefined,
    createdById: typeof obj.createdById === 'string' ? obj.createdById : undefined,
    createdByName: typeof obj.createdByName === 'string' ? obj.createdByName : undefined,
    createdAt,
    updatedAt,
  };
}

export function extractStyleOnlyPatch(design: CoverDesignState): Partial<CoverDesignState> {
  return {
    ratio: design.ratio,
    qualityMultiplier: design.qualityMultiplier,
    bgMode: design.bgMode,
    presetId: design.presetId,
    customColorStart: design.customColorStart,
    customColorMid: design.customColorMid,
    customUseMid: design.customUseMid,
    customColorEnd: design.customColorEnd,
    customGradientAngle: design.customGradientAngle,
    customIsDark: design.customIsDark,
    bgOverlay: design.bgOverlay,
    bgBlur: design.bgBlur,
    pattern: design.pattern,
    layout: design.layout,
    fontFamily: design.fontFamily,
    titleSize: design.titleSize,
    subtitleSize: design.subtitleSize,
    showFrame: design.showFrame,
    showHeroCard: design.showHeroCard,
    showFrontIcon: design.showFrontIcon,
    levelColor: design.levelColor,
  };
}

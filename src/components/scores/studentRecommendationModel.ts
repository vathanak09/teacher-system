export type RecommendationLevelKey = 'poor' | 'fair' | 'average' | 'good' | 'excellent';
export type RecommendationSentiment = 'positive' | 'neutral' | 'negative';

export interface RecommendationTemplateItem {
  id: string;
  text: string;
  sentiment?: RecommendationSentiment;
}

export interface RecommendationSentimentMeta {
  key: RecommendationSentiment;
  labelKh: string;
  shortLabelKh: string;
  rank: number;
  light: {
    dot: string;
    color: string;
    bg: string;
    selectedBg: string;
    border: string;
    selectedBorder: string;
  };
  dark: {
    dot: string;
    color: string;
    bg: string;
    selectedBg: string;
    border: string;
    selectedBorder: string;
  };
}

export const RECOMMENDATION_SENTIMENT_ORDER: RecommendationSentiment[] = [
  'positive',
  'neutral',
  'negative',
];

export const RECOMMENDATION_SENTIMENT_META: Record<
  RecommendationSentiment,
  RecommendationSentimentMeta
> = {
  positive: {
    key: 'positive',
    labelKh: 'ល្អ',
    shortLabelKh: 'ល្អ',
    rank: 0,
    light: {
      dot: '#10b981',
      color: '#065f46',
      bg: 'rgba(16, 185, 129, 0.11)',
      selectedBg: 'rgba(16, 185, 129, 0.24)',
      border: 'rgba(16, 185, 129, 0.42)',
      selectedBorder: '#059669',
    },
    dark: {
      dot: '#34d399',
      color: '#a7f3d0',
      bg: 'rgba(16, 185, 129, 0.16)',
      selectedBg: 'rgba(16, 185, 129, 0.34)',
      border: 'rgba(52, 211, 153, 0.48)',
      selectedBorder: '#34d399',
    },
  },
  neutral: {
    key: 'neutral',
    labelKh: 'មធ្យម',
    shortLabelKh: 'មធ្យម',
    rank: 1,
    light: {
      dot: '#f59e0b',
      color: '#92400e',
      bg: 'rgba(245, 158, 11, 0.14)',
      selectedBg: 'rgba(245, 158, 11, 0.28)',
      border: 'rgba(217, 119, 6, 0.44)',
      selectedBorder: '#d97706',
    },
    dark: {
      dot: '#fbbf24',
      color: '#fde68a',
      bg: 'rgba(245, 158, 11, 0.18)',
      selectedBg: 'rgba(245, 158, 11, 0.36)',
      border: 'rgba(251, 191, 36, 0.48)',
      selectedBorder: '#fbbf24',
    },
  },
  negative: {
    key: 'negative',
    labelKh: 'អវិជ្ជមាន',
    shortLabelKh: 'អវិជ្ជមាន',
    rank: 2,
    light: {
      dot: '#ef4444',
      color: '#991b1b',
      bg: 'rgba(239, 68, 68, 0.11)',
      selectedBg: 'rgba(239, 68, 68, 0.24)',
      border: 'rgba(220, 38, 38, 0.4)',
      selectedBorder: '#dc2626',
    },
    dark: {
      dot: '#f87171',
      color: '#fecaca',
      bg: 'rgba(239, 68, 68, 0.18)',
      selectedBg: 'rgba(239, 68, 68, 0.36)',
      border: 'rgba(248, 113, 113, 0.5)',
      selectedBorder: '#f87171',
    },
  },
};

export function isRecommendationSentiment(val: unknown): val is RecommendationSentiment {
  return val === 'positive' || val === 'neutral' || val === 'negative';
}

const NEGATIVE_KEYWORDS = [
  'រពឹស',
  'មិនសូវយកចិត្តទុកដាក់',
  'មិនសូវធ្វើ',
  'មិនសូវចូលរួម',
  'មិនទាន់បានគ្រប់គ្រាន់',
  'មិនសមរម្យ',
  'លេងសើច',
  'ជជែកគ្នា',
  'បាត់បង់ការផ្ដោត',
  'បាត់ផ្ដោត',
  'ភ្លេចយក',
  'បាត់សៀវភៅ',
  'លួចចម្លង',
  'លួចលាក់',
  'ដើរចុះឡើង',
  'បន្ទប់ទឹកញឹកញាប់',
  'គ្មានការសុំច្បាប់',
  'ពិបាកអាន',
  'ចោលសំរាម',
  'យឺតញឹកញាប់',
  'អវត្តមានច្រើន',
  'ថយចុះ',
  'ខ្សោយ',
  'មិនគោរព',
  'ឈ្លោះ',
  'ខកខាន',
  'គ្មានវិន័យ',
  'ធ្វេសប្រហែស',
  'មិនបានធ្វើ',
  'មិនចាប់អារម្មណ៍',
];

const NEUTRAL_KEYWORDS = [
  'ត្រូវការរំលឹក',
  'ត្រូវការការណែនាំ',
  'ត្រូវហ្វឹកហាត់',
  'ត្រូវរំលឹក',
  'ត្រូវពង្រឹង',
  'ត្រូវប្រឹងប្រែង',
  'ត្រូវសិក្សាមេរៀនបំពេញ',
  'ត្រូវបន្ថែម',
  'គួរពិនិត្យ',
  'គួរលើកទឹកចិត្ត',
  'គួររៀបចំ',
  'គួរហ្វឹកហាត់',
  'គួរជួយថែរក្សា',
  'ងងុយគេង',
  'ហត់នឿយ',
  'ប្រញាប់ពេក',
  'កំហុសតូចតាច',
  'យឺតម្តងម្កាល',
  'ចេញមុនម៉ោង',
  'ច្រឡំអក្សរ',
  'នៅយឺត',
  'ស្ទាក់ស្ទើរ',
  'នៅអៀន',
  'នៅថេរ',
  'កាត់បន្ថយការប្រើទូរសព្ទ',
  'សូមជួយតាមដាន',
  'សូមរំលឹក',
  'សូមមាតាបិតាជួយរំលឹក',
  'សូមជួយពិនិត្យ',
  'សូមជួយហ្វឹកហាត់',
  'សូមពិនិត្យ',
  'សូមទាក់ទង',
  'សូមរៀបចំ',
  'សូមអញ្ជើញ',
  'សូមឱ្យកូន',
  'សម្រាកគ្រប់គ្រាន់',
  'អាចឡើងទៅ',
  'មធ្យម',
  'បង្គួរ',
  'ធម្មតា',
];

const POSITIVE_KEYWORDS = [
  'ល្អប្រសើរ',
  'ល្អណាស់',
  'ល្អ',
  'ស្ទាត់',
  'ស្អាត',
  'ទៀងទាត់',
  'ទាន់ពេលវេលា',
  'រីកចម្រើន',
  'ប្រសើរឡើង',
  'ក្លាហាន',
  'សកម្ម',
  'ច្នៃប្រឌិត',
  'សហការ',
  'សុភាព',
  'គោរព',
  'ស្មោះត្រង់',
  'គំរូ',
  'ទំនួលខុសត្រូវ',
  'រឹងមាំ',
  'ចាប់មេរៀនបានលឿន',
  'អរគុណ',
  'លើកទឹកចិត្ត និងសរសើរ',
  'សរសើរ',
  'រួសរាយ',
  'ស្ងៀមស្ងាត់',
  'ស្ដាប់បង្គាប់',
  'ចងចាំពាក្យ',
  'បានត្រឹមត្រូវ',
  'ទំនុកចិត្ត',
  'បានច្បាស់',
  'សមរម្យ',
  'ទន់ភ្លន់',
  'អត់ធ្មត់',
  'ប្រុងប្រយ័ត្ន',
  'ជួយពន្យល់',
  'ជួយសម្អាត',
  'រក្សាអនាម័យ',
];

/**
 * Fallback sentiment classifier for legacy or custom phrases that have no explicit sentiment saved.
 * Handles mixed clauses first, then negative, soft-reminder/neutral, and positive; defaults to 'neutral'.
 */
export function inferPhraseSentiment(text: string): RecommendationSentiment {
  const clean = String(text ?? '').trim();
  if (!clean) return 'neutral';
  if (clean.includes('កែប្រែចំណុចខ្សោយ')) return 'positive';
  if (clean.includes('ប៉ុន្តែ') && (clean.includes('រីកចម្រើន') || clean.includes('ល្អ'))) {
    return 'neutral';
  }
  if (NEGATIVE_KEYWORDS.some((kw) => clean.includes(kw))) return 'negative';
  if (NEUTRAL_KEYWORDS.some((kw) => clean.includes(kw))) return 'neutral';
  if (POSITIVE_KEYWORDS.some((kw) => clean.includes(kw))) return 'positive';
  return 'neutral';
}

export function resolvePhraseSentiment(
  item: Pick<RecommendationTemplateItem, 'text' | 'sentiment'>
): RecommendationSentiment {
  if (isRecommendationSentiment(item.sentiment)) return item.sentiment;
  return inferPhraseSentiment(item.text);
}

export function getPhraseSentimentStyle(
  sentiment: RecommendationSentiment,
  isDark = false
) {
  const meta = RECOMMENDATION_SENTIMENT_META[sentiment];
  return isDark ? meta.dark : meta.light;
}

export function sortPhrasesBySentiment<
  T extends Pick<RecommendationTemplateItem, 'text' | 'sentiment'>
>(phrases: T[]): T[] {
  return phrases
    .map((item, idx) => ({
      item,
      idx,
      rank: RECOMMENDATION_SENTIMENT_META[resolvePhraseSentiment(item)].rank,
    }))
    .sort((a, b) => (a.rank !== b.rank ? a.rank - b.rank : a.idx - b.idx))
    .map((entry) => entry.item);
}

export interface RecommendationLevelMeta {
  key: RecommendationLevelKey;
  labelKh: string;
  gradeHint: string;
  color: string;
  softBg: string;
  borderColor: string;
}

export interface RecommendationPhraseGroup {
  id: string;
  labelKh: string;
  color: string;
  phrases: RecommendationTemplateItem[];
}

export interface RecommendationTemplateBank {
  version: 1;
  levelTemplates: Record<RecommendationLevelKey, RecommendationTemplateItem[]>;
  phraseGroups: RecommendationPhraseGroup[];
  updatedAt?: string;
  updatedBy?: string;
}

export interface StudentRecommendationHistoryItem {
  month: string;
  scoreId: string;
  recommendation: string;
  recommendationMode?: string;
  grade?: string;
  averageDisplay?: string;
  rank?: number | null;
}

export interface AutoRecommendationInputRow {
  labelKh: string;
  evaluation: string;
  isTrait?: boolean;
}

export interface AutoRecommendationInput {
  rows: AutoRecommendationInputRow[];
  grade: string;
  absentCount?: number;
  permissionCount?: number;
  studentName?: string;
}

export const RECOMMENDATION_TEMPLATES_SETTINGS_ID = 'recommendationTemplates';
export const MAX_RECOMMENDED_CHARS = 300;

export const RECOMMENDATION_LEVEL_ORDER: RecommendationLevelMeta[] = [
  {
    key: 'poor',
    labelKh: 'ខ្សោយ',
    gradeHint: 'និទ្ទេស F',
    color: '#dc2626',
    softBg: 'rgba(220, 38, 38, 0.1)',
    borderColor: 'rgba(220, 38, 38, 0.35)',
  },
  {
    key: 'fair',
    labelKh: 'មធ្យម',
    gradeHint: 'និទ្ទេស E–D',
    color: '#d97706',
    softBg: 'rgba(217, 119, 6, 0.1)',
    borderColor: 'rgba(217, 119, 6, 0.35)',
  },
  {
    key: 'average',
    labelKh: 'បង្គួរ',
    gradeHint: 'និទ្ទេស C',
    color: '#7c3aed',
    softBg: 'rgba(124, 58, 237, 0.1)',
    borderColor: 'rgba(124, 58, 237, 0.35)',
  },
  {
    key: 'good',
    labelKh: 'ល្អ',
    gradeHint: 'និទ្ទេស B',
    color: '#2563eb',
    softBg: 'rgba(37, 99, 235, 0.1)',
    borderColor: 'rgba(37, 99, 235, 0.35)',
  },
  {
    key: 'excellent',
    labelKh: 'ល្អណាស់',
    gradeHint: 'និទ្ទេស A',
    color: '#059669',
    softBg: 'rgba(5, 150, 105, 0.1)',
    borderColor: 'rgba(5, 150, 105, 0.35)',
  },
];

export const GROUP_ACCENT_COLORS = [
  '#2563eb',
  '#7c3aed',
  '#059669',
  '#d97706',
  '#dc2626',
  '#0891b2',
  '#be185d',
  '#4f46e5',
];

export function makeTemplateItemId(prefix = 'tpl'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function getDefaultRecommendationTemplateBank(): RecommendationTemplateBank {
  return {
    version: 1,
    levelTemplates: {
      poor: [
        {
          id: 'lvl_poor_1',
          text: 'លទ្ធផលសិក្សានៅកម្រិតខ្សោយ។ សូមមាតាបិតាជួយតាមដាន និងជំរុញឱ្យសិស្សរំលឹកមេរៀន និងធ្វើកិច្ចការផ្ទះជារៀងរាល់ថ្ងៃ។',
        },
        {
          id: 'lvl_poor_2',
          text: 'សិស្សត្រូវការការពង្រឹងមូលដ្ឋានគ្រឹះបន្ថែមជាបន្ទាន់។ សូមសហការជាមួយគ្រូដើម្បីជួយបង្កើនការយកចិត្តទុកដាក់ក្នុងការសិក្សា។',
        },
        {
          id: 'lvl_poor_3',
          text: 'សិស្សមិនទាន់ចាប់បានមេរៀនបានល្អនៅឡើយទេ។ សូមជួយបង្រៀនបន្ថែមនៅផ្ទះ និងពិនិត្យកិច្ចការប្រចាំថ្ងៃឱ្យបានទៀងទាត់។',
        },
        {
          id: 'lvl_poor_4',
          text: 'សូមឱ្យសិស្សខិតខំយកចិត្តទុកដាក់ស្ដាប់គ្រូក្នុងថ្នាក់ និងកាត់បន្ថយការលេងសើច ដើម្បីឱ្យលទ្ធផលខែក្រោយប្រសើរជាងមុន។',
        },
        {
          id: 'lvl_poor_5',
          text: 'ត្រូវការជំនួយបន្ថែមខ្លាំងលើការអាន និងសរសេរ។ សូមមាតាបិតារំលឹកកូនរៀនយ៉ាងតិច ២០ ទៅ ៣០ នាទីរាល់ថ្ងៃ។',
        },
      ],
      fair: [
        {
          id: 'lvl_fair_1',
          text: 'លទ្ធផលសិក្សានៅកម្រិតមធ្យម។ សិស្សអាចធ្វើបានល្អជាងនេះ ប្រសិនបើខិតខំរំលឹកមេរៀន និងហ្វឹកហាត់បន្ថែមទៀងទាត់។',
        },
        {
          id: 'lvl_fair_2',
          text: 'សិស្សមានការយល់ដឹងមេរៀនខ្លះៗហើយ ប៉ុន្តែនៅខ្វះការផ្ដោតអារម្មណ៍។ សូមជួយលើកទឹកចិត្តឱ្យយកចិត្តទុកដាក់បន្ថែម។',
        },
        {
          id: 'lvl_fair_3',
          text: 'គួរហ្វឹកហាត់អាន សរសេរ និងទន្ទេញពាក្យថ្មីៗបន្ថែមនៅផ្ទះ ដើម្បីបង្កើនពិន្ទុ និងភាពជឿជាក់ក្នុងខែបន្ទាប់។',
        },
        {
          id: 'lvl_fair_4',
          text: 'សូមជួយតាមដានកិច្ចការផ្ទះ និងជំរុញឱ្យសិស្សមករៀនទៀងទាត់ កុំឱ្យខកខានមេរៀនសំខាន់ៗ។',
        },
        {
          id: 'lvl_fair_5',
          text: 'សិស្សមានសមត្ថភាពអភិវឌ្ឍបានលឿនជាងនេះ។ សូមផ្ដោតលើមុខវិជ្ជាដែលនៅខ្សោយ និងសួរគ្រូពេលមិនយល់។',
        },
      ],
      average: [
        {
          id: 'lvl_avg_1',
          text: 'សិស្សមានការសិក្សាកម្រិតបង្គួរ និងមានការវិវត្តន៍ជាបន្តបន្ទាប់។ សូមបន្តការខិតខំដើម្បីឡើងទៅកម្រិតល្អ។',
        },
        {
          id: 'lvl_avg_2',
          text: 'យល់មេរៀនបានល្អគួរសម ប៉ុន្តែត្រូវហ្វឹកហាត់បន្ថែមលើភាពត្រឹមត្រូវនៃការសរសេរ និងការធ្វើលំហាត់។',
        },
        {
          id: 'lvl_avg_3',
          text: 'សិស្សអាចចូលរួមសកម្មភាពក្នុងថ្នាក់បានល្អ។ សូមរក្សាភាពឧស្សាហ៍ និងបន្ថែមការរំលឹកមេរៀននៅផ្ទះ។',
        },
        {
          id: 'lvl_avg_4',
          text: 'សូមលើកទឹកចិត្តឱ្យសិស្សហ៊ាននិយាយ និងឆ្លើយសំណួរក្នុងថ្នាក់ឱ្យបានច្រើនជាងមុន។',
        },
        {
          id: 'lvl_avg_5',
          text: 'លទ្ធផលគួរឱ្យកត់សម្គាល់។ បើបន្ថែមការយកចិត្តទុកដាក់បន្តិចទៀត សិស្សនឹងអាចទទួលបាននិទ្ទេសល្អនៅខែក្រោយ។',
        },
      ],
      good: [
        {
          id: 'lvl_good_1',
          text: 'សិស្សមានការសិក្សា និងវិន័យល្អ។ សូមបន្តការខិតខំប្រឹងប្រែង និងរំលឹកមេរៀនទៀងទាត់ដើម្បីឈានដល់កម្រិតល្អណាស់។',
        },
        {
          id: 'lvl_good_2',
          text: 'ចាប់មេរៀនបានលឿន និងបំពេញកិច្ចការផ្ទះបានស្អាត។ សូមលើកទឹកចិត្តឱ្យរក្សាសន្ទុះល្អនេះបន្តទៀត។',
        },
        {
          id: 'lvl_good_3',
          text: 'សិស្សយកចិត្តទុកដាក់ស្ដាប់គ្រូ និងសកម្មក្នុងថ្នាក់រៀន។ គួរហ្វឹកហាត់អានបន្ថែមដើម្បីឱ្យកាន់តែស្ទាត់ជំនាញ។',
        },
        {
          id: 'lvl_good_4',
          text: 'លទ្ធផលសិក្សាល្អគួរឱ្យសរសើរ។ សូមបន្តភាពស្វិតស្វាញ និងយកចិត្តទុកដាក់លើចំណុចលម្អិតក្នុងវិញ្ញាសា។',
        },
        {
          id: 'lvl_good_5',
          text: 'សិស្សមានទំនួលខុសត្រូវខ្ពស់ និងគោរពវិន័យបានល្អ។ អរគុណមាតាបិតាដែលបានជួយគាំទ្រការសិក្សាជាប្រចាំ។',
        },
      ],
      excellent: [
        {
          id: 'lvl_exc_1',
          text: 'សិស្សមានការសិក្សា និងវិន័យល្អប្រសើរណាស់! សូមបន្តការខិតខំប្រឹងប្រែង និងរក្សាលទ្ធផលឆ្នើមនេះបន្តទៀត។',
        },
        {
          id: 'lvl_exc_2',
          text: 'អស្ចារ្យណាស់! សិស្សឆ្លាតវៃ ចាប់មេរៀនបានលឿន និងជាគំរូល្អសម្រាប់មិត្តរួមថ្នាក់។ សូមបន្តដំណើរល្អនេះ។',
        },
        {
          id: 'lvl_exc_3',
          text: 'លទ្ធផលសិក្សាខ្ពស់ជាងគេ និងមានភាពក្លាហានក្នុងការបញ្ចេញមតិ។ សូមជំរុញឱ្យបន្តអានសៀវភៅបន្ថែម។',
        },
        {
          id: 'lvl_exc_4',
          text: 'សិស្សមានសីលធម៌ល្អ ឧស្សាហ៍ព្យាយាម និងបំពេញកិច្ចការបានយ៉ាងល្អឥតខ្ចោះ។ សូមសរសើរដោយស្មោះ!',
        },
        {
          id: 'lvl_exc_5',
          text: 'សមត្ថភាពសិក្សារឹងមាំគ្រប់មុខវិជ្ជា។ សូមអរគុណមាតាបិតាដែលតែងតែយកចិត្តទុកដាក់ និងលើកទឹកចិត្តកូន។',
        },
      ],
    },
    phraseGroups: [
      {
        id: 'grp_attention',
        labelKh: 'យកចិត្តទុកដាក់ & ឥរិយាបថ',
        color: '#dc2626',
        phrases: [
          { id: 'att_6', text: 'យកចិត្តទុកដាក់ស្ដាប់គ្រូល្អ', sentiment: 'positive' },
          { id: 'att_7', text: 'ផ្ដោតអារម្មណ៍លើមេរៀនបានល្អ', sentiment: 'positive' },
          { id: 'att_8', text: 'ស្ងៀមស្ងាត់ និងស្ដាប់បង្គាប់គ្រូ', sentiment: 'positive' },
          { id: 'att_9', text: 'មានវិន័យល្អក្នុងថ្នាក់រៀន', sentiment: 'positive' },
          { id: 'att_10', text: 'រួសរាយរាក់ទាក់ និងចេះជួយមិត្តភក្តិ', sentiment: 'positive' },
          { id: 'att_11', text: 'មានភាពអត់ធ្មត់ និងប្រុងប្រយ័ត្នក្នុងម៉ោងរៀន', sentiment: 'positive' },
          { id: 'att_12', text: 'ចេះជួយពន្យល់មិត្តរួមថ្នាក់ពេលមិនយល់', sentiment: 'positive' },
          { id: 'att_13', text: 'ងងុយគេង ឬហត់នឿយក្នុងម៉ោងរៀន', sentiment: 'neutral' },
          { id: 'att_14', text: 'ឆាប់ភ្លេចពេលកំពុងរៀន ត្រូវរំលឹកឡើងវិញ', sentiment: 'neutral' },
          { id: 'att_1', text: 'រពឹសក្នុងថ្នាក់', sentiment: 'negative' },
          { id: 'att_2', text: 'មិនសូវយកចិត្តទុកដាក់ស្ដាប់គ្រូ', sentiment: 'negative' },
          { id: 'att_3', text: 'លេងសើចច្រើនក្នុងម៉ោងរៀន', sentiment: 'negative' },
          { id: 'att_4', text: 'ចូលចិត្តជជែកគ្នាជាមួយមិត្តភក្តិ', sentiment: 'negative' },
          { id: 'att_5', text: 'ងាយបាត់បង់ការផ្ដោតអារម្មណ៍', sentiment: 'negative' },
          { id: 'att_15', text: 'ប្រើទូរសព្ទ ឬរបស់លេងលួចលាក់ក្នុងថ្នាក់', sentiment: 'negative' },
          { id: 'att_16', text: 'ដើរចុះឡើង ឬចេញចូលបន្ទប់ទឹកញឹកញាប់', sentiment: 'negative' },
          { id: 'att_17', text: 'ឈ្លោះ ឬញ៉ោះមិត្តភក្តិក្នុងថ្នាក់', sentiment: 'negative' },
        ],
      },
      {
        id: 'grp_homework',
        labelKh: 'កិច្ចការផ្ទះ & ទំនួលខុសត្រូវ',
        color: '#2563eb',
        phrases: [
          { id: 'hw_1', text: 'យកចិត្តទុកដាក់ធ្វើកិច្ចការផ្ទះបានទៀងទាត់', sentiment: 'positive' },
          { id: 'hw_2', text: 'បំពេញកិច្ចការបានស្អាត និងត្រឹមត្រូវ', sentiment: 'positive' },
          { id: 'hw_7', text: 'សរសេរកត់ត្រាមេរៀនបានស្អាតមានរបៀប', sentiment: 'positive' },
          { id: 'hw_8', text: 'មានទំនួលខុសត្រូវខ្ពស់លើការសិក្សា', sentiment: 'positive' },
          { id: 'hw_10', text: 'ដាក់កិច្ចការផ្ទះបានទាន់ពេលវេលាគ្រប់លើក', sentiment: 'positive' },
          { id: 'hw_6', text: 'ត្រូវការរំលឹកឱ្យធ្វើកិច្ចការផ្ទះឱ្យទាន់ពេល', sentiment: 'neutral' },
          { id: 'hw_9', text: 'គួរពិនិត្យកិច្ចការឡើងវិញមុនដាក់ជូនគ្រូ', sentiment: 'neutral' },
          { id: 'hw_11', text: 'ធ្វើកិច្ចការផ្ទះប្រញាប់ពេក នៅមានកំហុសតូចតាច', sentiment: 'neutral' },
          { id: 'hw_12', text: 'ត្រូវការការណែនាំបន្តិចមុនអាចធ្វើលំហាត់បាន', sentiment: 'neutral' },
          { id: 'hw_3', text: 'មិនសូវធ្វើកិច្ចការផ្ទះ', sentiment: 'negative' },
          { id: 'hw_4', text: 'ធ្វើកិច្ចការផ្ទះមិនទាន់បានគ្រប់គ្រាន់', sentiment: 'negative' },
          { id: 'hw_5', text: 'ភ្លេចយកសៀវភៅ ឬសម្ភារៈសិក្សា', sentiment: 'negative' },
          { id: 'hw_13', text: 'បាត់សៀវភៅកត់ត្រា ឬសន្លឹកកិច្ចការ', sentiment: 'negative' },
          { id: 'hw_14', text: 'លួចចម្លងកិច្ចការ ឬមិនធ្វើដោយខ្លួនឯង', sentiment: 'negative' },
        ],
      },
      {
        id: 'grp_attendance',
        labelKh: 'វត្តមាន & ពេលវេលា',
        color: '#d97706',
        phrases: [
          { id: 'atd_1', text: 'មករៀនបានទៀងទាត់ល្អ', sentiment: 'positive' },
          { id: 'atd_2', text: 'គោរពពេលវេលាមករៀនបានល្អ', sentiment: 'positive' },
          { id: 'atd_5', text: 'សុំច្បាប់ឈប់សម្រាកបានត្រឹមត្រូវ', sentiment: 'positive' },
          { id: 'atd_9', text: 'តាមទាន់មេរៀនបានល្អក្រោយឈប់សម្រាក', sentiment: 'positive' },
          { id: 'atd_6', text: 'សូមជួយតាមដានការមករៀនឱ្យទៀងទាត់', sentiment: 'neutral' },
          { id: 'atd_7', text: 'សូមរំលឹកកូនមករៀនឱ្យទាន់ម៉ោង', sentiment: 'neutral' },
          { id: 'atd_8', text: 'ត្រូវសិក្សាមេរៀនបំពេញពេលឈប់សម្រាក', sentiment: 'neutral' },
          { id: 'atd_10', text: 'មករៀនយឺតម្តងម្កាល', sentiment: 'neutral' },
          { id: 'atd_11', text: 'សុំចេញមុនម៉ោងញឹកញាប់', sentiment: 'neutral' },
          { id: 'atd_3', text: 'មករៀនយឺតញឹកញាប់', sentiment: 'negative' },
          { id: 'atd_4', text: 'អវត្តមានច្រើនប៉ះពាល់ដល់ការសិក្សា', sentiment: 'negative' },
          { id: 'atd_12', text: 'អវត្តមានដោយគ្មានការសុំច្បាប់', sentiment: 'negative' },
        ],
      },
      {
        id: 'grp_skills',
        labelKh: 'អាន / សរសេរ / ពាក្យ',
        color: '#7c3aed',
        phrases: [
          { id: 'sk_1', text: 'អានបានស្ទាត់ និងច្បាស់លាស់', sentiment: 'positive' },
          { id: 'sk_3', text: 'សរសេរអក្សរបានស្អាតមានរបៀប', sentiment: 'positive' },
          { id: 'sk_5', text: 'ចងចាំពាក្យថ្មីៗបានល្អ', sentiment: 'positive' },
          { id: 'sk_7', text: 'យល់វេយ្យាករណ៍បានរឹងមាំ', sentiment: 'positive' },
          { id: 'sk_9', text: 'សមត្ថភាពស្ដាប់យល់បានល្អ', sentiment: 'positive' },
          { id: 'sk_11', text: 'បញ្ចេញសំឡេងភាសាអង់គ្លេស (Phonics) បានត្រឹមត្រូវ', sentiment: 'positive' },
          { id: 'sk_12', text: 'យល់អត្ថន័យអត្ថបទ និងឆ្លើយសំណួរអំណានបានល្អ', sentiment: 'positive' },
          { id: 'sk_2', text: 'ត្រូវហ្វឹកហាត់អានឱ្យបានច្រើនបន្ថែម', sentiment: 'neutral' },
          { id: 'sk_4', text: 'ត្រូវហ្វឹកហាត់សរសេរអក្សរឱ្យស្អាតជាងមុន', sentiment: 'neutral' },
          { id: 'sk_6', text: 'ត្រូវរំលឹកពាក្យ និងអក្ខរាវិរុទ្ធបន្ថែម', sentiment: 'neutral' },
          { id: 'sk_8', text: 'ត្រូវពង្រឹងមូលដ្ឋានវេយ្យាករណ៍បន្ថែម', sentiment: 'neutral' },
          { id: 'sk_10', text: 'ត្រូវហ្វឹកហាត់ស្ដាប់ និងបញ្ចេញសំឡេងបន្ថែម', sentiment: 'neutral' },
          { id: 'sk_13', text: 'នៅច្រឡំអក្សរ ឬសំឡេងស្រដៀងគ្នា', sentiment: 'neutral' },
          { id: 'sk_14', text: 'នៅយឺតក្នុងការចម្លងមេរៀនពីក្ដារខៀន', sentiment: 'neutral' },
          { id: 'sk_15', text: 'ត្រូវហ្វឹកហាត់ដកឃ្លា និងសញ្ញាវណ្ណយុត្តិពេលសរសេរ', sentiment: 'neutral' },
          { id: 'sk_16', text: 'ពិបាកអានប្រយោគខ្លីៗ ត្រូវការជំនួយផ្ទាល់', sentiment: 'negative' },
          { id: 'sk_17', text: 'នៅខ្សោយការសរសេរតាមអាន (Dictation)', sentiment: 'negative' },
        ],
      },
      {
        id: 'grp_speaking',
        labelKh: 'ការនិយាយ & ភាពក្លាហាន',
        color: '#0891b2',
        phrases: [
          { id: 'spk_1', text: 'ក្លាហានក្នុងការឆ្លើយសំណួរក្នុងថ្នាក់', sentiment: 'positive' },
          { id: 'spk_2', text: 'និយាយបញ្ចេញសំឡេងបានច្បាស់ និងទំនុកចិត្ត', sentiment: 'positive' },
          { id: 'spk_3', text: 'ចូលរួមសកម្មភាពក្រុមបានយ៉ាងសកម្ម', sentiment: 'positive' },
          { id: 'spk_7', text: 'មានភាពច្នៃប្រឌិត និងចេះសួរសំណួរ', sentiment: 'positive' },
          { id: 'spk_8', text: 'ចេះសហការល្អជាមួយមិត្តរួមក្រុម', sentiment: 'positive' },
          { id: 'spk_9', text: 'ឡើងធ្វើបទបង្ហាញ (Presentation) បានល្អ និងទំនុកចិត្ត', sentiment: 'positive' },
          { id: 'spk_4', text: 'នៅអៀន មិនសូវហ៊ានឆ្លើយសំណួរ', sentiment: 'neutral' },
          { id: 'spk_5', text: 'គួរលើកទឹកចិត្តឱ្យហ៊ានបញ្ចេញមតិបន្ថែម', sentiment: 'neutral' },
          { id: 'spk_6', text: 'ត្រូវហ្វឹកហាត់ការសន្ទនាឱ្យបានច្រើន', sentiment: 'neutral' },
          { id: 'spk_10', text: 'យល់សំណួរ ប៉ុន្តែនៅស្ទាក់ស្ទើរក្នុងការឆ្លើយជាប្រយោគពេញ', sentiment: 'neutral' },
          { id: 'spk_11', text: 'ត្រូវហ្វឹកហាត់និយាយឱ្យឮ និងច្បាស់ជាងមុន', sentiment: 'neutral' },
          { id: 'spk_12', text: 'មិនសូវចូលរួមសកម្មភាពក្រុមជាមួយមិត្ត', sentiment: 'negative' },
        ],
      },
      {
        id: 'grp_progress',
        labelKh: 'វឌ្ឍនភាពប្រៀបធៀបខែមុន',
        color: '#059669',
        phrases: [
          { id: 'prg_1', text: 'មានការរីកចម្រើនគួរឱ្យកត់សម្គាល់ជាងខែមុន', sentiment: 'positive' },
          { id: 'prg_2', text: 'រក្សាបាននូវលទ្ធផលល្អជាបន្តបន្ទាប់', sentiment: 'positive' },
          { id: 'prg_3', text: 'ចាប់មេរៀនបានលឿនជាងមុន', sentiment: 'positive' },
          { id: 'prg_6', text: 'មានភាពប្រសើរឡើងលើការអាន និងសរសេរ', sentiment: 'positive' },
          { id: 'prg_9', text: 'ខិតខំកែប្រែចំណុចខ្សោយពីខែមុនបានល្អ', sentiment: 'positive' },
          { id: 'prg_5', text: 'លទ្ធផលនៅថេរ ត្រូវបន្ថែមការខិតខំ', sentiment: 'neutral' },
          { id: 'prg_7', text: 'ត្រូវប្រឹងប្រែងបន្ថែមដើម្បីតាមទាន់មិត្តភក្តិ', sentiment: 'neutral' },
          { id: 'prg_8', text: 'អាចឡើងទៅកម្រិតល្អប្រសើរជាងនេះបាន', sentiment: 'neutral' },
          { id: 'prg_10', text: 'រីកចម្រើនផ្នែកនិយាយ ប៉ុន្តែនៅខ្សោយផ្នែកសរសេរ', sentiment: 'neutral' },
          { id: 'prg_11', text: 'ពិន្ទុប្រចាំថ្ងៃល្អ ប៉ុន្តែប្រញាប់ពេកពេលប្រឡង', sentiment: 'neutral' },
          { id: 'prg_4', text: 'ពិន្ទុថយចុះបន្តិចធៀបនឹងខែមុន', sentiment: 'negative' },
          { id: 'prg_12', text: 'ពិន្ទុថយចុះច្រើនធៀបនឹងខែមុន សូមជួបពិភាក្សាជាមួយគ្រូ', sentiment: 'negative' },
        ],
      },
      {
        id: 'grp_traits',
        labelKh: 'សីលធម៌ & អនាម័យ',
        color: '#be185d',
        phrases: [
          { id: 'tr_1', text: 'សុភាពរាបសារ និងគោរពចាស់ទុំ', sentiment: 'positive' },
          { id: 'tr_2', text: 'គោរពគ្រូ និងស្រឡាញ់មិត្តភក្តិ', sentiment: 'positive' },
          { id: 'tr_3', text: 'រក្សាអនាម័យខ្លួនប្រាណ និងសម្លៀកបំពាក់បានស្អាត', sentiment: 'positive' },
          { id: 'tr_5', text: 'មានអាកប្បកិរិយាសមរម្យ និងទន់ភ្លន់', sentiment: 'positive' },
          { id: 'tr_7', text: 'ស្មោះត្រង់ និងចេះចែករំលែក', sentiment: 'positive' },
          { id: 'tr_8', text: 'ជាគំរូល្អផ្នែកសីលធម៌ក្នុងថ្នាក់', sentiment: 'positive' },
          { id: 'tr_9', text: 'ជួយសម្អាត និងរក្សាអនាម័យបន្ទប់រៀន', sentiment: 'positive' },
          { id: 'tr_4', text: 'គួររៀបចំតុ និងសម្ភារៈសិក្សាឱ្យមានរបៀប', sentiment: 'neutral' },
          { id: 'tr_6', text: 'គួរហ្វឹកហាត់ការនិយាយស្ដីឱ្យបានគួរសម', sentiment: 'neutral' },
          { id: 'tr_10', text: 'គួរជួយថែរក្សាសម្ភារៈសិក្សាផ្ទាល់ខ្លួន និងសាលា', sentiment: 'neutral' },
          { id: 'tr_11', text: 'ចោលសំរាមមិនត្រូវកន្លែង', sentiment: 'negative' },
          { id: 'tr_12', text: 'ប្រើពាក្យសម្ដីមិនសមរម្យជាមួយមិត្តភក្តិ', sentiment: 'negative' },
        ],
      },
      {
        id: 'grp_parents',
        labelKh: 'សំណូមពរជូនមាតាបិតា',
        color: '#4f46e5',
        phrases: [
          { id: 'par_4', text: 'សូមលើកទឹកចិត្ត និងសរសើរពេលកូនខិតខំ', sentiment: 'positive' },
          { id: 'par_8', text: 'អរគុណសម្រាប់ការសហការល្អជាមួយសាលា', sentiment: 'positive' },
          { id: 'par_10', text: 'អរគុណដែលតែងពិនិត្យកិច្ចការ និងគាំទ្រកូនជាប្រចាំ', sentiment: 'positive' },
          { id: 'par_1', text: 'សូមមាតាបិតាជួយរំលឹកអានរាល់ថ្ងៃនៅផ្ទះ', sentiment: 'neutral' },
          { id: 'par_2', text: 'សូមជួយតាមដានការធ្វើកិច្ចការផ្ទះជាប្រចាំ', sentiment: 'neutral' },
          { id: 'par_3', text: 'សូមជួយពិនិត្យសៀវភៅ និងហត្ថលេខាទទួលដឹងឮ', sentiment: 'neutral' },
          { id: 'par_5', text: 'សូមជួយកាត់បន្ថយការប្រើទូរសព្ទ ឬហ្គេម', sentiment: 'neutral' },
          { id: 'par_6', text: 'សូមពិនិត្យម៉ោងគេង និងសុខភាពរបស់កូន', sentiment: 'neutral' },
          { id: 'par_7', text: 'សូមទាក់ទងគ្រូប្រចាំថ្នាក់បើមានចម្ងល់បន្ថែម', sentiment: 'neutral' },
          { id: 'par_9', text: 'សូមរៀបចំសម្ភារៈសិក្សាឱ្យគ្រប់គ្រាន់មុនមកសាលា', sentiment: 'neutral' },
          { id: 'par_11', text: 'សូមឱ្យកូនទទួលទានអាហារ និងសម្រាកគ្រប់គ្រាន់មុនមករៀន', sentiment: 'neutral' },
          { id: 'par_12', text: 'សូមជួយពិនិត្យលទ្ធផលប្រឡងប្រចាំខែជាមួយកូន', sentiment: 'neutral' },
          { id: 'par_13', text: 'សូមអញ្ជើញមកពិភាក្សាជាមួយគ្រូដើម្បីជួយកូនបន្ថែម', sentiment: 'neutral' },
          { id: 'par_14', text: 'សូមជួយហ្វឹកហាត់សន្ទនាអង់គ្លេសខ្លីៗជាមួយកូននៅផ្ទះ', sentiment: 'neutral' },
        ],
      },
    ],
  };
}

export function normalizeRecommendationTemplateBank(raw: unknown): RecommendationTemplateBank {
  const defaults = getDefaultRecommendationTemplateBank();
  if (!raw || typeof raw !== 'object') return defaults;
  const obj = raw as Record<string, unknown>;

  const nextLevels: Record<RecommendationLevelKey, RecommendationTemplateItem[]> = {
    poor: [...defaults.levelTemplates.poor],
    fair: [...defaults.levelTemplates.fair],
    average: [...defaults.levelTemplates.average],
    good: [...defaults.levelTemplates.good],
    excellent: [...defaults.levelTemplates.excellent],
  };

  if (obj.levelTemplates && typeof obj.levelTemplates === 'object') {
    const lt = obj.levelTemplates as Record<string, unknown>;
    RECOMMENDATION_LEVEL_ORDER.forEach(({ key }) => {
      const list = lt[key];
      if (Array.isArray(list)) {
        nextLevels[key] = list
          .map((item, idx) => {
            if (typeof item === 'string') {
              const t = item.trim();
              return t ? { id: `lvl_${key}_${idx}`, text: t } : null;
            }
            if (item && typeof item === 'object') {
              const it = item as Record<string, unknown>;
              const t = String(it.text ?? '').trim();
              if (!t) return null;
              return { id: String(it.id || `lvl_${key}_${idx}`), text: t };
            }
            return null;
          })
          .filter((x): x is RecommendationTemplateItem => x !== null);
      }
    });
  }

  let nextGroups: RecommendationPhraseGroup[] = defaults.phraseGroups;
  if (Array.isArray(obj.phraseGroups)) {
    nextGroups = obj.phraseGroups
      .map((g, gIdx) => {
        if (!g || typeof g !== 'object') return null;
        const go = g as Record<string, unknown>;
        const labelKh = String(go.labelKh ?? '').trim();
        if (!labelKh) return null;
        const phrasesRaw = Array.isArray(go.phrases) ? go.phrases : [];
        const phrases: RecommendationTemplateItem[] = phrasesRaw
          .map((p, pIdx): RecommendationTemplateItem | null => {
            if (typeof p === 'string') {
              const t = p.trim();
              return t ? { id: `ph_${gIdx}_${pIdx}`, text: t, sentiment: inferPhraseSentiment(t) } : null;
            }
            if (p && typeof p === 'object') {
              const po = p as Record<string, unknown>;
              const t = String(po.text ?? '').trim();
              if (!t) return null;
              const sentiment: RecommendationSentiment = isRecommendationSentiment(po.sentiment)
                ? po.sentiment
                : inferPhraseSentiment(t);
              return { id: String(po.id || `ph_${gIdx}_${pIdx}`), text: t, sentiment };
            }
            return null;
          })
          .filter((x): x is RecommendationTemplateItem => x !== null);

        return {
          id: String(go.id || `grp_${gIdx}`),
          labelKh,
          color:
            typeof go.color === 'string' && go.color.trim()
              ? go.color.trim()
              : GROUP_ACCENT_COLORS[gIdx % GROUP_ACCENT_COLORS.length],
          phrases,
        };
      })
      .filter((x): x is RecommendationPhraseGroup => x !== null);
  }

  return {
    version: 1,
    levelTemplates: nextLevels,
    phraseGroups: nextGroups,
    updatedAt: typeof obj.updatedAt === 'string' ? obj.updatedAt : undefined,
    updatedBy: typeof obj.updatedBy === 'string' ? obj.updatedBy : undefined,
  };
}

export function mapGradeToLevelKey(grade: string): RecommendationLevelKey {
  const g = String(grade ?? '').trim().toUpperCase();
  if (g === 'A') return 'excellent';
  if (g === 'B') return 'good';
  if (g === 'C') return 'average';
  if (g === 'D' || g === 'E') return 'fair';
  return 'poor';
}

function stripTrailingKhmerEnd(text: string): string {
  return text.trim().replace(/[។!?]+$/g, '').trim();
}

/**
 * Smartly appends a phrase or sentence into the current recommendation text.
 * - Prevents exact duplicate phrases.
 * - Joins short phrases with ", " and ends cleanly with "។".
 * - Starts full sentences after a space.
 */
export function smartAppendPhrase(current: string, phrase: string): string {
  const cleanPhrase = phrase.trim();
  if (!cleanPhrase) return current;
  const trimmedCur = current.trim();
  if (!trimmedCur) {
    return /[។!?]$/.test(cleanPhrase) ? cleanPhrase : `${cleanPhrase}។`;
  }

  const normalizedCur = stripTrailingKhmerEnd(trimmedCur);
  const normalizedPhrase = stripTrailingKhmerEnd(cleanPhrase);
  if (!normalizedPhrase) return trimmedCur;
  if (normalizedCur.includes(normalizedPhrase)) return trimmedCur;

  const isFullSentence = cleanPhrase.endsWith('។') || cleanPhrase.endsWith('!') || cleanPhrase.length >= 42;
  if (isFullSentence) {
    const base = /[។!?]$/.test(trimmedCur) ? trimmedCur : `${trimmedCur}។`;
    const addition = /[។!?]$/.test(cleanPhrase) ? cleanPhrase : `${cleanPhrase}។`;
    return `${base} ${addition}`;
  }

  // Short phrase joining cleanly with comma
  return `${normalizedCur}, ${normalizedPhrase}។`;
}

/**
 * Shared smart Khmer auto-recommendation generator for both the score table modal
 * and the A5 Student Report Card print view.
 */
export function buildSmartAutoRecommendationKh(input: AutoRecommendationInput): string {
  const { rows, grade } = input;
  const g = String(grade ?? '').trim().toUpperCase();
  const scoredSubjects = rows.filter((r) => !r.isTrait && String(r.evaluation || '').trim() !== '');
  const evaluatedTraits = rows.filter((r) => r.isTrait && String(r.evaluation || '').trim() !== '');

  // Only auto-evaluate when there is at least one scored/evaluated subject or evaluated trait
  if (scoredSubjects.length === 0 && evaluatedTraits.length === 0) {
    return '';
  }

  const poorSubjects = scoredSubjects.filter((r) => r.evaluation === 'ខ្សោយ').map((r) => r.labelKh);
  const fairSubjects = scoredSubjects.filter((r) => r.evaluation === 'មធ្យម').map((r) => r.labelKh);
  const weakTraits = evaluatedTraits
    .filter((r) => r.evaluation === 'ខ្សោយ' || r.evaluation === 'មធ្យម')
    .map((r) => r.labelKh);

  const parts: string[] = [];

  if (poorSubjects.length > 0) {
    parts.push(`សូមជួយពង្រឹងបន្ថែមលើ៖ ${poorSubjects.slice(0, 4).join(' • ')}។`);
  }
  if (fairSubjects.length > 0) {
    parts.push(
      poorSubjects.length > 0
        ? `គួរហ្វឹកហាត់បន្ថែមលើ៖ ${fairSubjects.slice(0, 3).join(' • ')}។`
        : `សូមជួយជំរុញ និងហ្វឹកហាត់បន្ថែមលើ៖ ${fairSubjects.slice(0, 4).join(' • ')}។`
    );
  }

  if (parts.length === 0 && scoredSubjects.length > 0) {
    if (g === 'A') {
      parts.push('សិស្សមានលទ្ធផលសិក្សាល្អប្រសើរណាស់! សូមបន្តការខិតខំប្រឹងប្រែង និងរក្សាលទ្ធផលឆ្នើមនេះបន្តទៀត។');
    } else if (g === 'B') {
      parts.push('សិស្សមានលទ្ធផលសិក្សាល្អ។ សូមបន្តការខិតខំប្រឹងប្រែងដើម្បីឈានដល់កម្រិតល្អណាស់។');
    } else if (g === 'C') {
      parts.push('សិស្សមានការវិវត្តន៍ល្អ សូមបន្តការយកចិត្តទុកដាក់រៀនសូត្រ និងធ្វើកិច្ចការផ្ទះឱ្យបានទៀងទាត់។');
    } else if (g === 'D' || g === 'E') {
      parts.push('លទ្ធផលសិក្សានៅកម្រិតមធ្យម សូមជួយរំលឹកមេរៀន និងហ្វឹកហាត់បន្ថែមនៅផ្ទះ។');
    } else if (g === 'F') {
      parts.push('លទ្ធផលសិក្សានៅកម្រិតខ្សោយ សូមមាតាបិតាជួយតាមដាន និងពង្រឹងមេរៀនប្រចាំថ្ងៃ។');
    } else {
      parts.push('លទ្ធផលសិក្សាដែលបានវាយតម្លៃមានការវិវត្តន៍ល្អ សូមបន្តការខិតខំប្រឹងប្រែងបន្ថែមទៀត។');
    }
  }

  if (weakTraits.length > 0) {
    parts.push(`គួរពង្រឹងបន្ថែមលើផ្នែក៖ ${weakTraits.slice(0, 3).join(', ')}។`);
  } else if (parts.length === 0 && evaluatedTraits.length > 0) {
    parts.push('ការវាយតម្លៃអាកប្បកិរិយា និងសីលធម៌មានភាពល្អប្រសើរ។ សូមបន្តរក្សាភាពល្អនេះ។');
  }

  return parts.join(' ');
}

const KH_MONTHS = [
  'មករា',
  'កុម្ភៈ',
  'មីនា',
  'មេសា',
  'ឧសភា',
  'មិថុនា',
  'កក្កដា',
  'សីហា',
  'កញ្ញា',
  'តុលា',
  'វិច្ឆិកា',
  'ធ្នូ',
];

export function formatMonthKhShort(monthStr: string): string {
  const m = /^(\d{4})-(\d{1,2})$/.exec(String(monthStr ?? '').trim());
  if (!m) return monthStr || '';
  const year = m[1];
  const idx = Math.max(0, Math.min(11, Number(m[2]) - 1));
  return `${KH_MONTHS[idx]} ${year}`;
}

export interface RecommendationTextSegment {
  text: string;
  sentiment: RecommendationSentiment;
}

export const REPORT_CARD_SENTIMENT_BOX_STYLES: Record<
  RecommendationSentiment,
  { bg: string; border: string; accent: string; color: string }
> = {
  positive: {
    bg: '#ecfdf5',
    border: '#a7f3d0',
    accent: '#10b981',
    color: '#065f46',
  },
  neutral: {
    bg: '#fffbeb',
    border: '#fcd34d',
    accent: '#f59e0b',
    color: '#92400e',
  },
  negative: {
    bg: '#fff1f2',
    border: '#fda4af',
    accent: '#ef4444',
    color: '#991b1b',
  },
};

function mapLevelKeyToSentiment(key: RecommendationLevelKey): RecommendationSentiment {
  if (key === 'excellent' || key === 'good') return 'positive';
  if (key === 'poor') return 'negative';
  return 'neutral';
}

function classifyAutoOrCustomSegment(
  cleanText: string,
  lookup: Map<string, RecommendationSentiment>
): RecommendationSentiment {
  const exact = lookup.get(cleanText);
  if (exact) return exact;

  // Match exact auto-recommendation clauses produced by buildSmartAutoRecommendationKh()
  if (cleanText.startsWith('សូមជួយពង្រឹងបន្ថែមលើ៖')) return 'negative';
  if (
    cleanText.startsWith('គួរហ្វឹកហាត់បន្ថែមលើ៖') ||
    cleanText.startsWith('សូមជួយជំរុញ និងហ្វឹកហាត់បន្ថែមលើ៖') ||
    cleanText.startsWith('គួរពង្រឹងបន្ថែមលើផ្នែក៖')
  ) {
    return 'neutral';
  }
  return inferPhraseSentiment(cleanText);
}

/**
 * Splits a recommendation string (joined by smartAppendPhrase, newlines, sentences, or commas)
 * into ordered colored segments suitable for printable report-card highlight boxes.
 * Preserves the exact order entered by the teacher and protects auto-generated list clauses.
 */
export function parseRecommendationSegments(
  rawText: string,
  templateBank?: RecommendationTemplateBank | null
): RecommendationTextSegment[] {
  const trimmed = String(rawText ?? '').trim();
  if (!trimmed) return [];

  const bank = templateBank || getDefaultRecommendationTemplateBank();
  const lookup = new Map<string, RecommendationSentiment>();
  const commaPhrases: string[] = [];

  for (const grp of bank.phraseGroups || []) {
    for (const ph of grp.phrases || []) {
      const key = stripTrailingKhmerEnd(ph.text);
      if (!key) continue;
      lookup.set(key, resolvePhraseSentiment(ph));
      if (key.includes(',')) commaPhrases.push(key);
    }
  }
  RECOMMENDATION_LEVEL_ORDER.forEach(({ key: lvlKey }) => {
    const sent = mapLevelKeyToSentiment(lvlKey);
    for (const item of bank.levelTemplates?.[lvlKey] || []) {
      const norm = stripTrailingKhmerEnd(item.text);
      if (!norm) continue;
      if (!lookup.has(norm)) lookup.set(norm, sent);
      if (norm.includes(',')) commaPhrases.push(norm);
    }
  });
  commaPhrases.sort((a, b) => b.length - a.length);

  const rawChunks = trimmed
    .split(/[\r\n]+|[។!?;]+/)
    .map((c) => c.trim().replace(/^[•\-–—]\s*/, '').trim())
    .filter(Boolean);

  const segments: RecommendationTextSegment[] = [];

  for (const chunk of rawChunks) {
    const normChunk = stripTrailingKhmerEnd(chunk);
    if (!normChunk) continue;

    // 1. Exact template/level match stays intact
    if (lookup.has(normChunk)) {
      segments.push({ text: normChunk, sentiment: lookup.get(normChunk)! });
      continue;
    }

    // 2. Auto-generated summary clauses containing lists stay as one coherent box
    const isProtectedAutoClause =
      normChunk.startsWith('សូមជួយពង្រឹងបន្ថែមលើ៖') ||
      normChunk.startsWith('គួរហ្វឹកហាត់បន្ថែមលើ៖') ||
      normChunk.startsWith('សូមជួយជំរុញ និងហ្វឹកហាត់បន្ថែមលើ៖') ||
      normChunk.startsWith('គួរពង្រឹងបន្ថែមលើផ្នែក៖');
    if (isProtectedAutoClause) {
      segments.push({
        text: normChunk,
        sentiment: classifyAutoOrCustomSegment(normChunk, lookup),
      });
      continue;
    }

    // 3. Split comma-joined phrases while keeping known comma-containing phrases and numbers intact
    if (normChunk.includes(',')) {
      let working = normChunk;
      const placeholders: string[] = [];
      for (const kp of commaPhrases) {
        if (working.includes(kp)) {
          const token = `\u0000P${placeholders.length}\u0000`;
          placeholders.push(kp);
          working = working.split(kp).join(token);
        }
      }

      const parts = working
        .split(/,(?!\d)/)
        .map((part) => {
          let restored = part.trim();
          placeholders.forEach((orig, idx) => {
            restored = restored.split(`\u0000P${idx}\u0000`).join(orig);
          });
          return stripTrailingKhmerEnd(restored);
        })
        .filter(Boolean);

      for (const p of parts) {
        segments.push({
          text: p,
          sentiment: classifyAutoOrCustomSegment(p, lookup),
        });
      }
      continue;
    }

    segments.push({
      text: normChunk,
      sentiment: classifyAutoOrCustomSegment(normChunk, lookup),
    });
  }

  return segments;
}

export interface GroupedRecommendationBucket {
  sentiment: RecommendationSentiment;
  labelKh: string;
  items: string[];
  joinedText: string;
}

const REPORT_CARD_GROUP_LABELS: Record<RecommendationSentiment, string> = {
  positive: 'ចំណុចល្អ',
  neutral: 'គួរពង្រឹងបន្ថែម',
  negative: 'ត្រូវយកចិត្តទុកដាក់',
};

/**
 * Groups parsed recommendation segments into at most 3 ordered buckets
 * (positive -> neutral -> negative), joining items in each bucket with ", "
 * while preserving the teacher's original order within each bucket.
 */
export function groupRecommendationSegments(
  segments: RecommendationTextSegment[]
): GroupedRecommendationBucket[] {
  const buckets: Record<RecommendationSentiment, string[]> = {
    positive: [],
    neutral: [],
    negative: [],
  };
  for (const seg of segments) {
    const clean = stripTrailingKhmerEnd(seg.text);
    if (!clean) continue;
    buckets[seg.sentiment].push(clean);
  }

  const out: GroupedRecommendationBucket[] = [];
  for (const sentiment of RECOMMENDATION_SENTIMENT_ORDER) {
    const items = buckets[sentiment];
    if (items.length === 0) continue;
    const joined = items.join(', ');
    out.push({
      sentiment,
      labelKh: REPORT_CARD_GROUP_LABELS[sentiment],
      items,
      joinedText: /[។!?]$/.test(joined) ? joined : `${joined}។`,
    });
  }
  return out;
}

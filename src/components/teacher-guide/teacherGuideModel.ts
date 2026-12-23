import {
  EXAM_STAGES,
  ExamScheduleConfig,
  MonthlyTrackingDoc,
  WeekKey,
  formatKhmerDateWithWeekday,
  formatMonthKeyKh,
  getAutoExamPrepareDate,
  hasAnyExamScheduleDate,
  normalizeOfficialSchoolName,
  OFFICIAL_OFFICE_NAME,
} from '@/components/teacher-tracking/trackingModel';
import type { AppIconName } from '@/components/AppIcons';

export const TEACHER_GUIDE_SETTINGS_DOC_ID = 'teacherMonthlyGuide';

export type TeacherGuideThemeKey = 'teal' | 'indigo' | 'emerald' | 'amber';
export type TeacherGuideWeek5Mode = 'auto' | 'show' | 'hide';
export type TeacherGuidePrintScope = 'both' | 'page1' | 'page2';
export type TeacherGuideChecklistFreq = 'daily' | 'weekly' | 'w4' | 'custom';

export interface TeacherGuideThemePalette {
  key: TeacherGuideThemeKey;
  label: string;
  primary: string;
  primaryDark: string;
  primarySoft: string;
  primaryBorder: string;
  secondary: string;
  secondarySoft: string;
  accent: string;
  accentSoft: string;
  warm: string;
  warmSoft: string;
  rose: string;
  roseSoft: string;
  headerBg: string;
}

export const TEACHER_GUIDE_THEMES: Record<TeacherGuideThemeKey, TeacherGuideThemePalette> = {
  teal: {
    key: 'teal',
    label: 'Teal ស្រស់ស្អាត',
    primary: '#0f766e',
    primaryDark: '#115e59',
    primarySoft: '#f0fdfa',
    primaryBorder: '#99f6e4',
    secondary: '#0369a1',
    secondarySoft: '#f0f9ff',
    accent: '#6d28d9',
    accentSoft: '#f5f3ff',
    warm: '#b45309',
    warmSoft: '#fffbeb',
    rose: '#be123c',
    roseSoft: '#fff1f2',
    headerBg: 'linear-gradient(135deg, #f0fdfa 0%, #e0f2fe 58%, #f5f3ff 100%)',
  },
  indigo: {
    key: 'indigo',
    label: 'Indigo ផ្លូវការ',
    primary: '#3730a3',
    primaryDark: '#312e81',
    primarySoft: '#eef2ff',
    primaryBorder: '#c7d2fe',
    secondary: '#0284c7',
    secondarySoft: '#f0f9ff',
    accent: '#0f766e',
    accentSoft: '#f0fdfa',
    warm: '#b45309',
    warmSoft: '#fffbeb',
    rose: '#be123c',
    roseSoft: '#fff1f2',
    headerBg: 'linear-gradient(135deg, #eef2ff 0%, #e0f2fe 55%, #f0fdfa 100%)',
  },
  emerald: {
    key: 'emerald',
    label: 'Emerald ធម្មជាតិ',
    primary: '#047857',
    primaryDark: '#065f46',
    primarySoft: '#ecfdf5',
    primaryBorder: '#a7f3d0',
    secondary: '#0369a1',
    secondarySoft: '#f0f9ff',
    accent: '#7c3aed',
    accentSoft: '#f5f3ff',
    warm: '#c2410c',
    warmSoft: '#fff7ed',
    rose: '#be123c',
    roseSoft: '#fff1f2',
    headerBg: 'linear-gradient(135deg, #ecfdf5 0%, #f0fdfa 55%, #e0f2fe 100%)',
  },
  amber: {
    key: 'amber',
    label: 'Amber កក់ក្តៅ',
    primary: '#b45309',
    primaryDark: '#92400e',
    primarySoft: '#fffbeb',
    primaryBorder: '#fde68a',
    secondary: '#0f766e',
    secondarySoft: '#f0fdfa',
    accent: '#4f46e5',
    accentSoft: '#eef2ff',
    warm: '#0369a1',
    warmSoft: '#f0f9ff',
    rose: '#be123c',
    roseSoft: '#fff1f2',
    headerBg: 'linear-gradient(135deg, #fffbeb 0%, #fef3c7 48%, #f0fdfa 100%)',
  },
};

export interface GuideDailyDutyItem {
  id: string;
  title: string;
  desc: string;
  routeHint: string;
  icon: AppIconName;
  color: string;
}

export interface GuideWeeklyPillarItem {
  id: string;
  numKh: string;
  title: string;
  badge: string;
  desc: string;
  freqLabel: string;
  tip: string;
  color: string;
  visual: 'topic' | 'homework' | 'video' | 'task';
}

export interface GuideOnboardingStep {
  id: string;
  stepNum: string;
  title: string;
  desc: string;
  menuPath: string;
  icon: AppIconName;
  color: string;
}

export interface GuideChecklistItem {
  id: string;
  label: string;
  detail: string;
  freq: TeacherGuideChecklistFreq;
}

export interface TeacherMonthlyGuideConfig {
  title: string;
  subtitle: string;
  officeName: string;
  mottoBadge: string;
  themeColor: TeacherGuideThemeKey;
  showPage2: boolean;
  week5Mode: TeacherGuideWeek5Mode;
  showExamDates: boolean;
  showSignatureBox: boolean;
  dailyDuties: GuideDailyDutyItem[];
  weeklyPillars: GuideWeeklyPillarItem[];
  examPrepareTitle: string;
  examPrepareDesc: string;
  examStageNotes: {
    s1: string;
    s2: string;
    s3: string;
  };
  disciplineTitle: string;
  disciplineNote: string;
  onboardingTitle: string;
  onboardingSubtitle: string;
  onboardingSteps: GuideOnboardingStep[];
  checklistTitle: string;
  checklistItems: GuideChecklistItem[];
  extraNoteTitle: string;
  extraNoteBody: string;
  contactLine: string;
  portalUrlLabel: string;
  issuerName: string;
  updatedAt?: string;
}

export const DEFAULT_TEACHER_GUIDE_CONFIG: TeacherMonthlyGuideConfig = {
  title: 'ផែនទីកិច្ចការគ្រូបង្រៀនប្រចាំខែ',
  subtitle: 'មគ្គុទ្ទេសក៍ពន្យល់ការងារសម្រាប់គ្រូបង្រៀន និងគ្រូថ្មី • ប្រចាំថ្ងៃ សប្តាហ៍ និងប្រឡង',
  officeName: OFFICIAL_OFFICE_NAME,
  mottoBadge: 'បង្រៀនមានគុណភាព • តាមដានទាន់ពេល • សហការល្អ',
  themeColor: 'teal',
  showPage2: true,
  week5Mode: 'auto',
  showExamDates: true,
  showSignatureBox: true,
  dailyDuties: [
    {
      id: 'daily-schedule',
      title: 'ពិនិត្យកាលវិភាគបង្រៀន',
      desc: 'ចូលមើលម៉ោង និងបន្ទប់បង្រៀនមុនចាប់ផ្តើមវេនសិក្សា។',
      routeHint: 'កាលវិភាគ',
      icon: 'calendar',
      color: '#0284c7',
    },
    {
      id: 'daily-attendance',
      title: 'ស្រង់វត្តមានសិស្ស',
      desc: 'កត់វត្តមាន / អវត្តមាន / សុំច្បាប់ជារៀងរាល់ថ្ងៃរៀន។',
      routeHint: 'វត្តមាន',
      icon: 'clipboard-check',
      color: '#059669',
    },
    {
      id: 'daily-classes',
      title: 'បង្រៀន & កិច្ចការថ្នាក់',
      desc: 'បង្រៀនតាមផែនការ កត់កំណត់ត្រា និងតាមដានសិស្សខ្សោយ។',
      routeHint: 'ថ្នាក់រៀន',
      icon: 'graduation-cap',
      color: '#4f46e5',
    },
    {
      id: 'daily-lessons',
      title: 'រៀបចំមេរៀន & ស្នើព្រីន',
      desc: 'ទាញយកមេរៀន ឬផ្ញើសំណើ Print Topic មុនម៉ោងបង្រៀន។',
      routeHint: 'មេរៀន',
      icon: 'book-open',
      color: '#ea580c',
    },
  ],
  weeklyPillars: [
    {
      id: 'pillar-topic',
      numKh: '១',
      title: 'រៀន Topic ថ្មី',
      badge: 'សំខាន់',
      desc: 'បង្រៀនបញ្ចប់យ៉ាងតិច ≥១ Topic ក្នុងមួយសប្តាហ៍ និងកត់ចំណងជើងឱ្យច្បាស់។',
      freqLabel: '≥ ១ Topic / សប្តាហ៍',
      tip: 'ស្នើ Print ឯកសារទុកមុន ដើម្បីងាយបង្រៀនទាន់ពេល។',
      color: '#0f766e',
      visual: 'topic',
    },
    {
      id: 'pillar-homework',
      numKh: '២',
      title: 'កិច្ចការផ្ទះសិស្ស',
      badge: 'តាមដាន',
      desc: 'ដាក់កិច្ចការផ្ទះ ឬកិច្ចការក្រុម កែពិនិត្យ និងភ្ជាប់ពិន្ទុទៅតារាងពិន្ទុ។',
      freqLabel: 'រាល់សប្តាហ៍',
      tip: 'ប្រើកម្មវិធីតាមដានកិច្ចការសិស្ស ដើម្បីសន្សំពេលបញ្ចូលពិន្ទុ។',
      color: '#2563eb',
      visual: 'homework',
    },
    {
      id: 'pillar-video',
      numKh: '៣',
      title: 'ថតវីដេអូ Topic',
      badge: 'ភស្តុតាង',
      desc: 'ថតវីដេអូសកម្មភាពបង្រៀន ឬពន្យល់ Topic ហើយភ្ជាប់ Link ក្នុងប្រព័ន្ធ។',
      freqLabel: 'រាល់សប្តាហ៍',
      tip: 'ដាក់ឈ្មោះវីដេអូតាមថ្នាក់ & Topic ងាយរក និងត្រួតពិនិត្យ។',
      color: '#7c3aed',
      visual: 'video',
    },
    {
      id: 'pillar-task',
      numKh: '៤',
      title: 'Task ពិសេសពី Admin',
      badge: 'តាមសំណើ',
      desc: 'អនុវត្តកិច្ចការបន្ថែមដែលការិយាល័យសិក្សា ឬ Admin ដាក់ឱ្យក្នុងសប្តាហ៍នោះ។',
      freqLabel: 'ពេលមានការចាត់តាំង',
      tip: 'ពិនិត្យផ្ទាំង Dashboard ជាប្រចាំ ដើម្បីកុំឱ្យខកខានកាលកំណត់។',
      color: '#d97706',
      visual: 'task',
    },
  ],
  examPrepareTitle: 'ចាប់ផ្តើមរៀបចំវិញ្ញាសា (រៀងរាល់ថ្ងៃទី ២០)',
  examPrepareDesc:
    'ប្រព័ន្ធនឹងរំលឹកលើ Dashboard គ្រូស្វ័យប្រវត្តិ នៅពេល Admin កំណត់កាលបរិច្ឆេទប្រឡងប្រចាំខែ។',
  examStageNotes: {
    s1: 'រៀបចំ និងប្រគល់វិញ្ញាសាជូនការិយាល័យសិក្សាទាន់ថ្ងៃកំណត់។',
    s2: 'បញ្ចូលពិន្ទុប្រឡង & កិច្ចការផ្ទះគ្រប់សិស្សក្នុងទំព័រ «ពិន្ទុ»។',
    s3: 'ពិនិត្យឡើងវិញ ចេញលទ្ធផល និងផ្ញើរបាយការណ៍ជូនសិស្ស/អាណាព្យាបាល។',
  },
  disciplineTitle: 'វិន័យវត្តមាន & ការគោរពម៉ោង',
  disciplineNote:
    'កត់ត្រាអវត្តមានគិតជាថ្ងៃគត់ (មានច្បាប់/ឥតច្បាប់) និងការមកយឺត (ចំនួនដង/នាទីយឺត)។ បើមានធុរៈ សូមជូនដំណឹងការិយាល័យសិក្សាជាមុន។',
  onboardingTitle: 'ជំហានចាប់ផ្តើមសម្រាប់គ្រូថ្មី (6 ជំហានងាយស្រួល)',
  onboardingSubtitle: 'អាន និងអនុវត្តតាមលំដាប់ខាងក្រោម ដើម្បីប្រើប្រាស់ប្រព័ន្ធបានស្ទាត់ក្នុងសប្តាហ៍ដំបូង',
  onboardingSteps: [
    {
      id: 'onb-1',
      stepNum: '១',
      title: 'ចូលប្រព័ន្ធ & ពិនិត្យកាលវិភាគ',
      desc: 'បើក Dashboard មើលសេចក្តីជូនដំណឹង រួចចូលមើលម៉ោងបង្រៀនប្រចាំសប្តាហ៍។',
      menuPath: 'ទំព័រដើម → កាលវិភាគ',
      icon: 'home',
      color: '#0284c7',
    },
    {
      id: 'onb-2',
      stepNum: '២',
      title: 'ស្គាល់បញ្ជីថ្នាក់ & សិស្ស',
      desc: 'ពិនិត្យឈ្មោះសិស្ស ក្រុមសិក្សា និងកំណត់ចំណាំសំខាន់ៗនៅក្នុងថ្នាក់របស់ខ្លួន។',
      menuPath: 'ថ្នាក់រៀន',
      icon: 'users',
      color: '#4f46e5',
    },
    {
      id: 'onb-3',
      stepNum: '៣',
      title: 'ស្រង់វត្តមានសិស្សជារៀងរាល់ថ្ងៃ',
      desc: 'ចូលស្រង់វត្តមានភ្លាមពេលចាប់ផ្តើមម៉ោង ដើម្បីរក្សាទិន្នន័យឱ្យត្រឹមត្រូវ។',
      menuPath: 'វត្តមាន',
      icon: 'clipboard-check',
      color: '#059669',
    },
    {
      id: 'onb-4',
      stepNum: '៤',
      title: 'រៀបចំមេរៀន & ឯកសារ Print',
      desc: 'ស្វែងរកមេរៀន វិធីសាស្ត្របង្រៀន ឬបង្កើតសំណើ Print Topic សម្រាប់សិស្ស។',
      menuPath: 'មេរៀន & វិធីសាស្ត្រ',
      icon: 'printer',
      color: '#ea580c',
    },
    {
      id: 'onb-5',
      stepNum: '៥',
      title: 'តាមដានកិច្ចការផ្ទះ & បញ្ចូលពិន្ទុ',
      desc: 'ប្រើតារាងកិច្ចការផ្ទះសិស្ស និងភ្ជាប់ពិន្ទុដោយផ្ទាល់ទៅកាន់តារាងបញ្ចូលពិន្ទុ។',
      menuPath: 'ថ្នាក់រៀន → បញ្ចូលពិន្ទុ',
      icon: 'star',
      color: '#d97706',
    },
    {
      id: 'onb-6',
      stepNum: '៦',
      title: 'ថតវីដេអូ & ប្រឡងប្រចាំខែ',
      desc: 'បញ្ជូន Link វីដេអូប្រចាំសប្តាហ៍ និងអនុវត្តវិញ្ញាសាប្រឡង ៣ ដំណាក់កាលនៅសប្តាហ៍ទី ៤។',
      menuPath: 'ទំព័រដើម → តាមដានសប្តាហ៍',
      icon: 'award',
      color: '#7c3aed',
    },
  ],
  checklistTitle: 'តារាងផ្ទៀងផ្ទាត់ការងារគ្រូប្រចាំខែ (សម្រាប់ធីកដៃ)',
  checklistItems: [
    {
      id: 'chk-topic',
      label: '១. រៀន Topic ថ្មី (≥១/សប្តាហ៍)',
      detail: 'កត់ចំណងជើង Topic',
      freq: 'weekly',
    },
    {
      id: 'chk-hw',
      label: '២. កិច្ចការផ្ទះ / ក្រុមសិស្ស',
      detail: 'ដាក់ & កែពិនិត្យ',
      freq: 'weekly',
    },
    {
      id: 'chk-video',
      label: '៣. ថតវីដេអូ Topic & ផ្ញើ Link',
      detail: 'ដាក់ឈ្មោះតាមថ្នាក់',
      freq: 'weekly',
    },
    {
      id: 'chk-att',
      label: '៤. ស្រង់វត្តមានសិស្សគ្រប់ម៉ោង',
      detail: 'ធ្វើរាល់ថ្ងៃរៀន',
      freq: 'daily',
    },
    {
      id: 'chk-task',
      label: '៥. Task ពិសេសពី Admin',
      detail: 'បើមានការចាត់តាំង',
      freq: 'weekly',
    },
    {
      id: 'chk-exam-1',
      label: '៦. ប្រឡង ① ប្រគល់វិញ្ញាសា',
      detail: 'រៀបចំចាប់ពីថ្ងៃទី ២០',
      freq: 'w4',
    },
    {
      id: 'chk-exam-2',
      label: '៧. ប្រឡង ② បានបញ្ចូលពិន្ទុ',
      detail: 'ក្នុងទំព័រ «ពិន្ទុ»',
      freq: 'w4',
    },
    {
      id: 'chk-exam-3',
      label: '៨. ប្រឡង ③ ចេញលទ្ធផលរួច',
      detail: 'ផ្ញើជូនសិស្ស/មាតាបិតា',
      freq: 'w4',
    },
  ],
  extraNoteTitle: 'ចំណាំសំខាន់ពីការិយាល័យសិក្សា',
  extraNoteBody:
    'គ្រូថ្មីអាចសួរនាំការិយាល័យសិក្សា ឬ Admin គ្រប់ពេលប្រសិនបើមានចម្ងល់លើការប្រើប្រាស់ប្រព័ន្ធ ការរៀបចំវិញ្ញាសា ឬការកត់ត្រាវត្តមាន។',
  contactLine: 'ទំនាក់ទំនង៖ ការិយាល័យសិក្សា / Group Telegram គ្រូបង្រៀន',
  portalUrlLabel: '',
  issuerName: 'ការិយាល័យសិក្សា',
};

const VALID_THEMES = new Set<TeacherGuideThemeKey>(['teal', 'indigo', 'emerald', 'amber']);
const VALID_WEEK5_MODES = new Set<TeacherGuideWeek5Mode>(['auto', 'show', 'hide']);
const VALID_FREQ = new Set<TeacherGuideChecklistFreq>(['daily', 'weekly', 'w4', 'custom']);
const VALID_VISUALS = new Set<GuideWeeklyPillarItem['visual']>(['topic', 'homework', 'video', 'task']);
const VALID_ICONS = new Set<AppIconName>([
  'building', 'calendar', 'eye', 'check', 'check-circle', 'clock', 'star', 'graduation-cap',
  'users', 'user-check', 'clipboard-check', 'file-text', 'book-open', 'bar-chart', 'award',
  'pin', 'map-pin', 'wallet', 'receipt', 'alert-triangle', 'layers', 'camera', 'home',
  'folder', 'tag', 'activity', 'zap', 'sparkles', 'edit', 'flag', 'printer', 'bell',
  'message-square',
]);

function safeStr(val: unknown, fallback: string, maxLen = 400): string {
  if (typeof val !== 'string') return fallback;
  const trimmed = val.trim();
  return trimmed ? trimmed.slice(0, maxLen) : fallback;
}

function safeOptionalStr(val: unknown, maxLen = 400): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function safeIcon(val: unknown, fallback: AppIconName): AppIconName {
  return typeof val === 'string' && VALID_ICONS.has(val as AppIconName)
    ? (val as AppIconName)
    : fallback;
}

export function normalizeTeacherGuideConfig(raw?: unknown): TeacherMonthlyGuideConfig {
  const src = raw && typeof raw === 'object' && !Array.isArray(raw)
    ? (raw as Record<string, unknown>)
    : {};
  const d = DEFAULT_TEACHER_GUIDE_CONFIG;

  const themeColor: TeacherGuideThemeKey =
    typeof src.themeColor === 'string' && VALID_THEMES.has(src.themeColor as TeacherGuideThemeKey)
      ? (src.themeColor as TeacherGuideThemeKey)
      : d.themeColor;

  const week5Mode: TeacherGuideWeek5Mode =
    typeof src.week5Mode === 'string' && VALID_WEEK5_MODES.has(src.week5Mode as TeacherGuideWeek5Mode)
      ? (src.week5Mode as TeacherGuideWeek5Mode)
      : d.week5Mode;

  const dailyDuties: GuideDailyDutyItem[] = Array.isArray(src.dailyDuties) && src.dailyDuties.length > 0
    ? src.dailyDuties.slice(0, 6).map((item, idx) => {
        const row = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
        const fb = d.dailyDuties[idx] || d.dailyDuties[0];
        return {
          id: safeStr(row.id, `daily-${idx + 1}`, 60),
          title: safeStr(row.title, fb.title, 100),
          desc: safeStr(row.desc, fb.desc, 200),
          routeHint: safeStr(row.routeHint, fb.routeHint, 60),
          icon: safeIcon(row.icon, fb.icon),
          color: safeStr(row.color, fb.color, 30),
        };
      })
    : d.dailyDuties.map((item) => ({ ...item }));

  const weeklyPillars: GuideWeeklyPillarItem[] = Array.isArray(src.weeklyPillars) && src.weeklyPillars.length > 0
    ? src.weeklyPillars.slice(0, 6).map((item, idx) => {
        const row = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
        const fb = d.weeklyPillars[idx] || d.weeklyPillars[0];
        const visual =
          typeof row.visual === 'string' && VALID_VISUALS.has(row.visual as GuideWeeklyPillarItem['visual'])
            ? (row.visual as GuideWeeklyPillarItem['visual'])
            : fb.visual;
        return {
          id: safeStr(row.id, `pillar-${idx + 1}`, 60),
          numKh: safeStr(row.numKh, fb.numKh, 10),
          title: safeStr(row.title, fb.title, 100),
          badge: safeStr(row.badge, fb.badge, 40),
          desc: safeStr(row.desc, fb.desc, 240),
          freqLabel: safeStr(row.freqLabel, fb.freqLabel, 60),
          tip: safeStr(row.tip, fb.tip, 180),
          color: safeStr(row.color, fb.color, 30),
          visual,
        };
      })
    : d.weeklyPillars.map((item) => ({ ...item }));

  const onboardingSteps: GuideOnboardingStep[] =
    Array.isArray(src.onboardingSteps) && src.onboardingSteps.length > 0
      ? src.onboardingSteps.slice(0, 8).map((item, idx) => {
          const row = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
          const fb = d.onboardingSteps[idx] || d.onboardingSteps[d.onboardingSteps.length - 1];
          return {
            id: safeStr(row.id, `onb-${idx + 1}`, 60),
            stepNum: safeStr(row.stepNum, String(idx + 1), 10),
            title: safeStr(row.title, fb.title, 100),
            desc: safeStr(row.desc, fb.desc, 220),
            menuPath: safeStr(row.menuPath, fb.menuPath, 80),
            icon: safeIcon(row.icon, fb.icon),
            color: safeStr(row.color, fb.color, 30),
          };
        })
      : d.onboardingSteps.map((item) => ({ ...item }));

  const checklistItems: GuideChecklistItem[] =
    Array.isArray(src.checklistItems) && src.checklistItems.length > 0
      ? src.checklistItems.slice(0, 12).map((item, idx) => {
          const row = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
          const fb = d.checklistItems[idx] || d.checklistItems[0];
          const freq: TeacherGuideChecklistFreq =
            typeof row.freq === 'string' && VALID_FREQ.has(row.freq as TeacherGuideChecklistFreq)
              ? (row.freq as TeacherGuideChecklistFreq)
              : 'custom';
          return {
            id: safeStr(row.id, `chk-${idx + 1}`, 60),
            label: safeStr(row.label, fb.label, 120),
            detail: safeOptionalStr(row.detail, 100),
            freq,
          };
        })
      : d.checklistItems.map((item) => ({ ...item }));

  const rawStageNotes =
    src.examStageNotes && typeof src.examStageNotes === 'object'
      ? (src.examStageNotes as Record<string, unknown>)
      : {};

  return {
    title: safeStr(src.title, d.title, 120),
    subtitle: safeStr(src.subtitle, d.subtitle, 200),
    officeName: safeStr(src.officeName, d.officeName, 100),
    mottoBadge: safeOptionalStr(src.mottoBadge ?? d.mottoBadge, 140),
    themeColor,
    showPage2: src.showPage2 !== undefined ? Boolean(src.showPage2) : d.showPage2,
    week5Mode,
    showExamDates: src.showExamDates !== undefined ? Boolean(src.showExamDates) : d.showExamDates,
    showSignatureBox:
      src.showSignatureBox !== undefined ? Boolean(src.showSignatureBox) : d.showSignatureBox,
    dailyDuties,
    weeklyPillars,
    examPrepareTitle: safeStr(src.examPrepareTitle, d.examPrepareTitle, 120),
    examPrepareDesc: safeStr(src.examPrepareDesc, d.examPrepareDesc, 260),
    examStageNotes: {
      s1: safeStr(rawStageNotes.s1, d.examStageNotes.s1, 200),
      s2: safeStr(rawStageNotes.s2, d.examStageNotes.s2, 200),
      s3: safeStr(rawStageNotes.s3, d.examStageNotes.s3, 200),
    },
    disciplineTitle: safeStr(src.disciplineTitle, d.disciplineTitle, 120),
    disciplineNote: safeStr(src.disciplineNote, d.disciplineNote, 360),
    onboardingTitle: safeStr(src.onboardingTitle, d.onboardingTitle, 140),
    onboardingSubtitle: safeStr(src.onboardingSubtitle, d.onboardingSubtitle, 220),
    onboardingSteps,
    checklistTitle: safeStr(src.checklistTitle, d.checklistTitle, 140),
    checklistItems,
    extraNoteTitle: safeOptionalStr(src.extraNoteTitle ?? d.extraNoteTitle, 120),
    extraNoteBody: safeOptionalStr(src.extraNoteBody ?? d.extraNoteBody, 420),
    contactLine: safeOptionalStr(src.contactLine ?? d.contactLine, 160),
    portalUrlLabel: safeOptionalStr(src.portalUrlLabel, 140),
    issuerName: safeStr(src.issuerName, d.issuerName, 100),
    updatedAt: typeof src.updatedAt === 'string' ? src.updatedAt : undefined,
  };
}

/** Determine which weeks should appear on the monthly roadmap & checklist matrix. */
export function resolveGuideWeeks(
  week5Mode: TeacherGuideWeek5Mode,
  trackingDoc?: MonthlyTrackingDoc | null
): WeekKey[] {
  const base: WeekKey[] = ['w1', 'w2', 'w3', 'w4'];
  if (week5Mode === 'show') return [...base, 'w5'];
  if (week5Mode === 'hide') return base;
  return trackingDoc?.enableWeek5 ? [...base, 'w5'] : base;
}

export interface GuideExamMilestoneView {
  key: 'prepare' | 'collect' | 'exam' | 'result';
  stepLabel: string;
  title: string;
  desc: string;
  dateText: string;
  hasLiveDate: boolean;
  color: string;
}

export function buildGuideExamMilestones(
  config: TeacherMonthlyGuideConfig,
  monthKey: string,
  examCfg?: ExamScheduleConfig | null
): {
  prepareDateText: string;
  hasLiveSchedule: boolean;
  stages: GuideExamMilestoneView[];
} {
  const prepareIso = getAutoExamPrepareDate(monthKey);
  const prepareFmt = formatKhmerDateWithWeekday(prepareIso);
  const hasLiveSchedule = Boolean(config.showExamDates && hasAnyExamScheduleDate(examCfg));

  const collectFmt = config.showExamDates && examCfg?.collectDate
    ? formatKhmerDateWithWeekday(examCfg.collectDate)
    : null;
  const examFmt = config.showExamDates && examCfg?.examDate
    ? formatKhmerDateWithWeekday(examCfg.examDate)
    : null;
  const resultFmt = config.showExamDates && examCfg?.resultDate
    ? formatKhmerDateWithWeekday(examCfg.resultDate)
    : null;

  return {
    prepareDateText: prepareIso ? `ថ្ងៃទី ២០ (${prepareFmt.dmy})` : 'រៀងរាល់ថ្ងៃទី ២០',
    hasLiveSchedule,
    stages: [
      {
        key: 'collect',
        stepLabel: '①',
        title: EXAM_STAGES[0].label,
        desc: config.examStageNotes.s1,
        dateText: collectFmt ? `${collectFmt.dmy}${collectFmt.weekdayKh ? ` (${collectFmt.weekdayKh})` : ''}` : 'តាមលិខិតជូនដំណឹង',
        hasLiveDate: Boolean(collectFmt),
        color: '#0284c7',
      },
      {
        key: 'exam',
        stepLabel: '②',
        title: EXAM_STAGES[1].label,
        desc: config.examStageNotes.s2,
        dateText: examFmt ? `ថ្ងៃប្រឡង៖ ${examFmt.dmy}${examFmt.weekdayKh ? ` (${examFmt.weekdayKh})` : ''}` : 'ក្រោយថ្ងៃប្រឡង',
        hasLiveDate: Boolean(examFmt),
        color: '#7c3aed',
      },
      {
        key: 'result',
        stepLabel: '③',
        title: EXAM_STAGES[2].label,
        desc: config.examStageNotes.s3,
        dateText: resultFmt ? `ចេញលទ្ធផល៖ ${resultFmt.dmy}${resultFmt.weekdayKh ? ` (${resultFmt.weekdayKh})` : ''}` : 'ចុងសប្តាហ៍ទី ៤',
        hasLiveDate: Boolean(resultFmt),
        color: '#059669',
      },
    ],
  };
}

export function buildTeacherGuideSummaryText(params: {
  config: TeacherMonthlyGuideConfig;
  schoolName: string;
  monthKey: string;
  examCfg?: ExamScheduleConfig | null;
}): string {
  const { config, schoolName, monthKey, examCfg } = params;
  const officialSchool = normalizeOfficialSchoolName(schoolName);
  const monthLabel = formatMonthKeyKh(monthKey);
  const examView = buildGuideExamMilestones(config, monthKey, examCfg);

  const lines: string[] = [
    `📌 ${config.title}`,
    `🏫 ${officialSchool} (${config.officeName})`,
    `📅 ប្រចាំ${monthLabel}`,
    '',
    '☀️ ការងារប្រចាំថ្ងៃ៖',
    ...config.dailyDuties.map((item) => `• ${item.title} (${item.routeHint})`),
    '',
    '📆 ការងារប្រចាំសប្តាហ៍៖',
    ...config.weeklyPillars.map((item) => `${item.numKh}. ${item.title} — ${item.freqLabel}`),
    '',
    '📝 វិញ្ញាសាប្រឡង (សប្តាហ៍ទី ៤)៖',
    `• ចាប់ផ្តើមរៀបចំ៖ ${examView.prepareDateText}`,
    ...examView.stages.map((s) => `${s.stepLabel} ${s.title}: ${s.dateText}`),
    '',
    `⏰ ${config.disciplineTitle}: ${config.disciplineNote}`,
  ];

  if (config.extraNoteBody) {
    lines.push('', `💡 ${config.extraNoteTitle || 'ចំណាំ'}: ${config.extraNoteBody}`);
  }
  if (config.contactLine) {
    lines.push('', `☎️ ${config.contactLine}`);
  }
  return lines.join('\n');
}

export function getGuideChecklistFreqBadge(freq: TeacherGuideChecklistFreq): {
  label: string;
  bg: string;
  color: string;
} {
  switch (freq) {
    case 'daily':
      return { label: 'ប្រចាំថ្ងៃ', bg: '#ecfdf5', color: '#047857' };
    case 'weekly':
      return { label: 'ប្រចាំសប្តាហ៍', bg: '#eff6ff', color: '#1d4ed8' };
    case 'w4':
      return { label: 'សប្តាហ៍ទី ៤', bg: '#f5f3ff', color: '#6d28d9' };
    default:
      return { label: 'បន្ថែម', bg: '#fffbeb', color: '#b45309' };
  }
}

export function toFirestoreTeacherGuidePayload(
  config: TeacherMonthlyGuideConfig
): Omit<TeacherMonthlyGuideConfig, 'updatedAt'> {
  const clean = normalizeTeacherGuideConfig(config);
  const { updatedAt: _unused, ...rest } = clean;
  void _unused;
  return rest;
}

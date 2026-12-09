export type EmojiStyleId =
  | 'apple'
  | 'google'
  | 'twemoji'
  | 'facebook'
  | 'openmoji'
  | 'system';

export interface EmojiStyleMeta {
  id: EmojiStyleId;
  label: string;
  badge: string;
  isVector?: boolean;
}

export const EMOJI_STYLE_OPTIONS: EmojiStyleMeta[] = [
  { id: 'apple', label: 'iOS (Apple)', badge: '🍎' },
  { id: 'google', label: 'Android (Google)', badge: '🤖' },
  { id: 'twemoji', label: 'Twemoji (SVG)', badge: '🐦', isVector: true },
  { id: 'facebook', label: 'Facebook 3D', badge: '💙' },
  { id: 'openmoji', label: 'OpenMoji (SVG)', badge: '✏️', isVector: true },
  { id: 'system', label: 'Unicode ធម្មតា', badge: '🔤' },
];

export type EmojiCategoryId =
  | 'education'
  | 'rewards'
  | 'symbols'
  | 'faces'
  | 'decor';

export interface EmojiEntry {
  char: string;
  name: string;
  keywords: string;
  category: EmojiCategoryId;
}

export const EMOJI_CATEGORIES: Array<{ id: EmojiCategoryId; labelKh: string }> = [
  { id: 'education', labelKh: 'សាលា & មេរៀន' },
  { id: 'rewards', labelKh: 'ផ្កាយ & រង្វាន់' },
  { id: 'symbols', labelKh: 'សញ្ញា & លេខរៀង' },
  { id: 'faces', labelKh: 'ទឹកមុខ & មនុស្ស' },
  { id: 'decor', labelKh: 'ធម្មជាតិ & តុបតែង' },
];

export const EMOJI_CATALOG: EmojiEntry[] = [
  // Education & Classroom
  { char: '📚', name: 'Books', keywords: 'សៀវភៅ មេរៀន books study', category: 'education' },
  { char: '📖', name: 'Open Book', keywords: 'អាន សៀវភៅ read book', category: 'education' },
  { char: '📝', name: 'Memo', keywords: 'កំណត់ត្រា កិច្ចការ write note homework', category: 'education' },
  { char: '✏️', name: 'Pencil', keywords: 'ខ្មៅដៃ សរសេរ pencil edit', category: 'education' },
  { char: '🖊️', name: 'Pen', keywords: 'ប៊ិច pen write', category: 'education' },
  { char: '📐', name: 'Ruler', keywords: 'បន្ទាត់ គណិត ruler math', category: 'education' },
  { char: '📏', name: 'Straight Ruler', keywords: 'បន្ទាត់ ruler', category: 'education' },
  { char: '🧮', name: 'Abacus', keywords: 'គណិតវិទ្យា math count', category: 'education' },
  { char: '🔬', name: 'Microscope', keywords: 'វិទ្យាសាស្ត្រ science lab', category: 'education' },
  { char: '🌍', name: 'Globe', keywords: 'ភូមិវិទ្យា ពិភពលោក world earth', category: 'education' },
  { char: '🎓', name: 'Graduation Cap', keywords: 'សិស្ស គ្រូ សញ្ញាបត្រ school graduate', category: 'education' },
  { char: '🏫', name: 'School', keywords: 'សាលារៀន school building', category: 'education' },
  { char: '🎒', name: 'Backpack', keywords: 'កាតាប សិស្ស bag school', category: 'education' },
  { char: '🗂️', name: 'Folder', keywords: 'ឯកសារ folder file', category: 'education' },
  { char: '📋', name: 'Clipboard', keywords: 'តារាង បញ្ជី checklist list', category: 'education' },
  { char: '📌', name: 'Pushpin', keywords: 'ចំណាំ សំខាន់ pin note', category: 'education' },
  { char: '📎', name: 'Paperclip', keywords: 'ភ្ជាប់ clip attach', category: 'education' },
  { char: '💡', name: 'Light Bulb', keywords: 'គំនិត ចំណាំ ពន្យល់ idea tip', category: 'education' },
  { char: '🧠', name: 'Brain', keywords: 'ខួរក្បាល គិត brain smart', category: 'education' },
  { char: '🗣️', name: 'Speaking', keywords: 'និយាយ អាន ភាសា speak voice', category: 'education' },
  { char: '🎧', name: 'Headphone', keywords: 'ស្តាប់ listening audio', category: 'education' },
  { char: '⏰', name: 'Alarm Clock', keywords: 'ម៉ោង ពេលវេលា time clock', category: 'education' },
  { char: '📅', name: 'Calendar', keywords: 'កាលបរិច្ឆេទ ថ្ងៃខែ date calendar', category: 'education' },
  { char: '🔔', name: 'Bell', keywords: 'ជូនដំណឹង កណ្ដឹង bell notice', category: 'education' },

  // Rewards & Motivation
  { char: '⭐', name: 'Star', keywords: 'ផ្កាយ ល្អ star rating', category: 'rewards' },
  { char: '🌟', name: 'Glowing Star', keywords: 'ផ្កាយភ្លឺ ពូកែ glow star', category: 'rewards' },
  { char: '✨', name: 'Sparkles', keywords: 'ភ្លឺ ស្អាត តុបតែង sparkle magic', category: 'rewards' },
  { char: '🏆', name: 'Trophy', keywords: 'ពានរង្វាន់ លេខ១ trophy winner', category: 'rewards' },
  { char: '🥇', name: '1st Medal', keywords: 'មេដាយមាស លេខ១ gold first', category: 'rewards' },
  { char: '🥈', name: '2nd Medal', keywords: 'មេដាយប្រាក់ លេខ២ silver second', category: 'rewards' },
  { char: '🥉', name: '3rd Medal', keywords: 'មេដាយសំរឹទ្ធ លេខ៣ bronze third', category: 'rewards' },
  { char: '🎖️', name: 'Honor Medal', keywords: 'កិត្តិយស medal honor', category: 'rewards' },
  { char: '👑', name: 'Crown', keywords: 'មកុដ ឆ្នើម crown king', category: 'rewards' },
  { char: '💯', name: '100 Score', keywords: 'ពិន្ទុពេញ ១០០ score hundred', category: 'rewards' },
  { char: '🎯', name: 'Target', keywords: 'គោលដៅ target goal', category: 'rewards' },
  { char: '🚀', name: 'Rocket', keywords: 'រីកចម្រើន លឿន rocket fast', category: 'rewards' },
  { char: '🎉', name: 'Party Popper', keywords: 'អបអរសាទរ celebrate party', category: 'rewards' },
  { char: '🎊', name: 'Confetti', keywords: 'អបអរ confetti', category: 'rewards' },
  { char: '🎁', name: 'Gift', keywords: 'អំណោយ រង្វាន់ gift present', category: 'rewards' },
  { char: '🔥', name: 'Fire', keywords: 'អស្ចារ្យ ខ្លាំង fire hot', category: 'rewards' },
  { char: '💎', name: 'Gem', keywords: 'ពេជ្រ ពិសេស diamond gem', category: 'rewards' },
  { char: '👍', name: 'Thumbs Up', keywords: 'ល្អណាស់ ok good like', category: 'rewards' },
  { char: '👏', name: 'Clap', keywords: 'ទះដៃ អបអរ clap bravo', category: 'rewards' },
  { char: '🙌', name: 'Raising Hands', keywords: 'ជោគជ័យ hooray success', category: 'rewards' },

  // Symbols, Arrows, Numbers & Checkmarks
  { char: '✅', name: 'Check Mark', keywords: 'ត្រូវ រួចរាល់ check yes done', category: 'symbols' },
  { char: '❌', name: 'Cross Mark', keywords: 'ខុស ទេ cross no wrong', category: 'symbols' },
  { char: '⚠️', name: 'Warning', keywords: 'ប្រយ័ត្ន ចំណាំ warning alert', category: 'symbols' },
  { char: '❗', name: 'Exclamation', keywords: 'សំខាន់ important exclamation', category: 'symbols' },
  { char: '❓', name: 'Question', keywords: 'សំណួរ question ask', category: 'symbols' },
  { char: '➡️', name: 'Right Arrow', keywords: 'ព្រួញ ស្តាំ arrow right', category: 'symbols' },
  { char: '⬅️', name: 'Left Arrow', keywords: 'ព្រួញ ឆ្វេង arrow left', category: 'symbols' },
  { char: '⬇️', name: 'Down Arrow', keywords: 'ព្រួញ ក្រោម arrow down', category: 'symbols' },
  { char: '👉', name: 'Point Right', keywords: 'ចង្អុល point right finger', category: 'symbols' },
  { char: '🔹', name: 'Blue Diamond', keywords: 'ចំណុច ពេជ្រ bullet blue diamond', category: 'symbols' },
  { char: '🔸', name: 'Orange Diamond', keywords: 'ចំណុច bullet orange diamond', category: 'symbols' },
  { char: '🔴', name: 'Red Circle', keywords: 'ក្រហម red dot', category: 'symbols' },
  { char: '🟢', name: 'Green Circle', keywords: 'បៃតង green dot', category: 'symbols' },
  { char: '🔵', name: 'Blue Circle', keywords: 'ខៀវ blue dot', category: 'symbols' },
  { char: '🟡', name: 'Yellow Circle', keywords: 'លឿង yellow dot', category: 'symbols' },
  { char: '1️⃣', name: 'One', keywords: 'លេខ១ one 1', category: 'symbols' },
  { char: '2️⃣', name: 'Two', keywords: 'លេខ២ two 2', category: 'symbols' },
  { char: '3️⃣', name: 'Three', keywords: 'លេខ៣ three 3', category: 'symbols' },
  { char: '4️⃣', name: 'Four', keywords: 'លេខ៤ four 4', category: 'symbols' },
  { char: '5️⃣', name: 'Five', keywords: 'លេខ៥ five 5', category: 'symbols' },
  { char: '📞', name: 'Phone', keywords: 'ទូរស័ព្ទ phone call', category: 'symbols' },
  { char: '📍', name: 'Location Pin', keywords: 'ទីតាំង អាសយដ្ឋាន location map', category: 'symbols' },

  // Faces & People
  { char: '😊', name: 'Smiling Face', keywords: 'ញញឹម រីករាយ smile happy', category: 'faces' },
  { char: '😄', name: 'Grinning', keywords: 'សើច រីករាយ laugh happy', category: 'faces' },
  { char: '🤩', name: 'Star-Struck', keywords: 'អស្ចារ្យ amazed star', category: 'faces' },
  { char: '🥳', name: 'Partying Face', keywords: 'អបអរ party', category: 'faces' },
  { char: '🤔', name: 'Thinking Face', keywords: 'គិត សំណួរ think', category: 'faces' },
  { char: '🤓', name: 'Nerd Face', keywords: 'សិក្សា ពូកែ study glasses', category: 'faces' },
  { char: '😎', name: 'Cool Face', keywords: 'ឡូយ cool', category: 'faces' },
  { char: '🥰', name: 'Smiling Hearts', keywords: 'ស្រលាញ់ love heart', category: 'faces' },
  { char: '🙏', name: 'Folded Hands', keywords: 'សំពះ អរគុណ គោរព thank khmer please', category: 'faces' },
  { char: '👋', name: 'Waving Hand', keywords: 'សួស្តី hello wave', category: 'faces' },
  { char: '✍️', name: 'Writing Hand', keywords: 'សរសេរ write hand', category: 'faces' },
  { char: '💪', name: 'Flexed Biceps', keywords: 'ខិតខំ កម្លាំង strong try', category: 'faces' },

  // Nature & Decoration
  { char: '🌸', name: 'Cherry Blossom', keywords: 'ផ្កា flower blossom pink', category: 'decor' },
  { char: '🌺', name: 'Hibiscus', keywords: 'ផ្កា flower red', category: 'decor' },
  { char: '🌻', name: 'Sunflower', keywords: 'ផ្កាឈូករ័ត្ន sunflower yellow', category: 'decor' },
  { char: '🪷', name: 'Lotus', keywords: 'ផ្កាឈូក ខ្មែរ lotus khmer', category: 'decor' },
  { char: '🌿', name: 'Herb Leaf', keywords: 'ស្លឹកឈើ leaf nature', category: 'decor' },
  { char: '🍀', name: 'Four Leaf Clover', keywords: 'សំណាង clover lucky', category: 'decor' },
  { char: '🌈', name: 'Rainbow', keywords: 'ឥន្ទធនូ rainbow color', category: 'decor' },
  { char: '☀️', name: 'Sun', keywords: 'ព្រះអាទិត្យ ថ្ងៃ sun', category: 'decor' },
  { char: '🌙', name: 'Crescent Moon', keywords: 'ព្រះច័ន្ទ moon night', category: 'decor' },
  { char: '❤️', name: 'Red Heart', keywords: 'បេះដូង ស្រលាញ់ heart love', category: 'decor' },
  { char: '💙', name: 'Blue Heart', keywords: 'បេះដូងខៀវ blue heart', category: 'decor' },
  { char: '💛', name: 'Yellow Heart', keywords: 'បេះដូងលឿង yellow heart', category: 'decor' },
  { char: '🎀', name: 'Ribbon', keywords: 'បូ តុបតែង ribbon bow', category: 'decor' },
  { char: '🎈', name: 'Balloon', keywords: 'ប៉េងប៉ោង balloon', category: 'decor' },
  { char: '🎵', name: 'Musical Note', keywords: 'ភ្លេង ចម្រៀង music note', category: 'decor' },
  { char: '🎨', name: 'Artist Palette', keywords: 'គំនូរ សិល្បៈ art color', category: 'decor' },
  { char: '🇰🇭', name: 'Cambodia Flag', keywords: 'កម្ពុជា ទង់ជាតិ cambodia khmer', category: 'decor' },
  { char: '🇬🇧', name: 'UK Flag', keywords: 'អង់គ្លេស english uk', category: 'decor' },
  { char: '🇨🇳', name: 'China Flag', keywords: 'ចិន chinese china', category: 'decor' },
];

/**
 * Converts a Unicode emoji string into dash-separated lowercase hex codepoints.
 * Handles Variation Selector-16 (U+FE0F) correctly across Apple/Google/Facebook/Twemoji/OpenMoji CDNs.
 */
export function emojiToCodepointHex(emoji: string, keepFe0f = false): string {
  const cps: string[] = [];
  for (const ch of emoji) {
    const cp = ch.codePointAt(0);
    if (cp === undefined) continue;
    if (!keepFe0f && cp === 0xfe0f) continue;
    cps.push(cp.toString(16));
  }
  return cps.join('-');
}

export function getEmojiAssetUrl(emoji: string, style: EmojiStyleId): string | null {
  if (style === 'system') return null;
  // Keycaps (1️⃣..5️⃣) use fe0f in emoji-datasource but omit fe0f in twemoji
  const hasKeycap = emoji.includes('\u20e3');
  const hexNoFe0f = emojiToCodepointHex(emoji, false);
  const hexWithFe0f = emojiToCodepointHex(emoji, true);
  if (!hexNoFe0f) return null;

  switch (style) {
    case 'apple':
      return `https://cdn.jsdelivr.net/npm/emoji-datasource-apple@15.1.2/img/apple/64/${hasKeycap ? hexWithFe0f : hexNoFe0f}.png`;
    case 'google':
      return `https://cdn.jsdelivr.net/npm/emoji-datasource-google@15.1.2/img/google/64/${hasKeycap ? hexWithFe0f : hexNoFe0f}.png`;
    case 'facebook':
      return `https://cdn.jsdelivr.net/npm/emoji-datasource-facebook@15.1.2/img/facebook/64/${hasKeycap ? hexWithFe0f : hexNoFe0f}.png`;
    case 'twemoji':
      return `https://cdn.jsdelivr.net/gh/twitter/twemoji@14.0.2/assets/svg/${hexNoFe0f}.svg`;
    case 'openmoji':
      return `https://cdn.jsdelivr.net/gh/hfg-gmuend/openmoji@15.0.0/color/svg/${hexNoFe0f.toUpperCase()}.svg`;
    default:
      return null;
  }
}

export type SvgLibraryCategoryId = 'education' | 'dividers' | 'badges' | 'shapes';

export interface SvgLibraryItem {
  id: string;
  label: string;
  category: SvgLibraryCategoryId;
  /** Default floating width in mm when placed as a Floating Element */
  defaultFloatWidthMm: number;
  /** Default inline height in em/px when placed inline inside text */
  defaultInlineHeightCss: string;
  /** True for wide banners/dividers so UI preview renders wider aspect */
  isWide?: boolean;
  /** Raw SVG string with {{color}} and {{accent}} placeholders */
  svgTemplate: string;
}

export const SVG_LIBRARY_CATEGORIES: Array<{ id: SvgLibraryCategoryId; labelKh: string }> = [
  { id: 'education', labelKh: 'សាលា & មេរៀន' },
  { id: 'dividers', labelKh: 'ក្បាច់ខណ្ឌបន្ទាត់' },
  { id: 'badges', labelKh: 'ផ្លាក & ស៊ុម' },
  { id: 'shapes', labelKh: 'រូបរាង & ព្រួញ' },
];

export const SVG_LIBRARY_ITEMS: SvgLibraryItem[] = [
  // 1. Education Icons
  {
    id: 'edu_book',
    label: 'សៀវភៅបើក',
    category: 'education',
    defaultFloatWidthMm: 18,
    defaultInlineHeightCss: '1.35em',
    svgTemplate: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="none"><path d="M8 14c7-2 16-1 24 4 8-5 17-6 24-4v36c-7-2-16-1-24 4-8-5-17-6-24-4V14z" fill="{{accent}}" stroke="{{color}}" stroke-width="3.5" stroke-linejoin="round"/><path d="M32 18v36" stroke="{{color}}" stroke-width="3.5"/><path d="M14 23h11M14 31h11M14 39h9M39 23h11M39 31h11M39 39h9" stroke="{{color}}" stroke-width="2.6" stroke-linecap="round"/></svg>`,
  },
  {
    id: 'edu_grad',
    label: 'មួកបញ្ចប់ការសិក្សា',
    category: 'education',
    defaultFloatWidthMm: 20,
    defaultInlineHeightCss: '1.35em',
    svgTemplate: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="none"><path d="M32 12L4 25l28 13 28-13L32 12z" fill="{{color}}"/><path d="M15 31v13c0 5 7.6 9 17 9s17-4 17-9V31L32 39 15 31z" fill="{{accent}}" stroke="{{color}}" stroke-width="3" stroke-linejoin="round"/><path d="M56 27v16" stroke="{{color}}" stroke-width="3.2" stroke-linecap="round"/><circle cx="56" cy="46" r="3.5" fill="{{color}}"/></svg>`,
  },
  {
    id: 'edu_pencil',
    label: 'ខ្មៅដៃសរសេរ',
    category: 'education',
    defaultFloatWidthMm: 16,
    defaultInlineHeightCss: '1.35em',
    svgTemplate: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="none"><path d="M44 8l12 12-32 32-16 4 4-16L44 8z" fill="{{accent}}" stroke="{{color}}" stroke-width="3.5" stroke-linejoin="round"/><path d="M37 15l12 12" stroke="{{color}}" stroke-width="3.5"/><path d="M12 40l12 12" stroke="{{color}}" stroke-width="3"/></svg>`,
  },
  {
    id: 'edu_trophy',
    label: 'ពានរង្វាន់',
    category: 'education',
    defaultFloatWidthMm: 18,
    defaultInlineHeightCss: '1.4em',
    svgTemplate: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="none"><path d="M18 10h28v16c0 9-6 16-14 16s-14-7-14-16V10z" fill="{{accent}}" stroke="{{color}}" stroke-width="3.5"/><path d="M18 15H9c0 9 3 14 9 15M46 15h9c0 9-3 14-9 15" stroke="{{color}}" stroke-width="3.5" stroke-linecap="round"/><path d="M32 42v10M21 54h22" stroke="{{color}}" stroke-width="4" stroke-linecap="round"/><path d="M32 18l2.5 5 5.5.8-4 3.9.9 5.5-4.9-2.6-4.9 2.6.9-5.5-4-3.9 5.5-.8L32 18z" fill="{{color}}"/></svg>`,
  },
  {
    id: 'edu_medal',
    label: 'មេដាយកិត្តិយស',
    category: 'education',
    defaultFloatWidthMm: 18,
    defaultInlineHeightCss: '1.4em',
    svgTemplate: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="none"><path d="M20 6h10l6 18H26L20 6zM44 6H34l-6 18h10L44 6z" fill="{{color}}"/><circle cx="32" cy="40" r="17" fill="{{accent}}" stroke="{{color}}" stroke-width="3.5"/><path d="M32 30l2.8 5.8 6.4.9-4.6 4.5 1.1 6.3L32 44.5l-5.7 3 1.1-6.3-4.6-4.5 6.4-.9L32 30z" fill="{{color}}"/></svg>`,
  },
  {
    id: 'edu_bulb',
    label: 'អំពូលគំនិត (ចំណាំ)',
    category: 'education',
    defaultFloatWidthMm: 16,
    defaultInlineHeightCss: '1.4em',
    svgTemplate: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="none"><path d="M32 10c-10 0-17 7.5-17 17 0 6.5 3.6 11.4 8 15v5h18v-5c4.4-3.6 8-8.5 8-15 0-9.5-7-17-17-17z" fill="{{accent}}" stroke="{{color}}" stroke-width="3.5" stroke-linejoin="round"/><path d="M24 53h16M27 58h10" stroke="{{color}}" stroke-width="3.5" stroke-linecap="round"/><path d="M32 3v3M9 27H6M58 27h-3M14 11l2.5 2.5M50 11l-2.5 2.5" stroke="{{color}}" stroke-width="3" stroke-linecap="round"/></svg>`,
  },
  {
    id: 'edu_check_badge',
    label: 'សញ្ញាត្រឹមត្រូវ',
    category: 'education',
    defaultFloatWidthMm: 16,
    defaultInlineHeightCss: '1.35em',
    svgTemplate: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="none"><circle cx="32" cy="32" r="25" fill="{{accent}}" stroke="{{color}}" stroke-width="4"/><path d="M20 33l8 8 16-17" stroke="{{color}}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  },
  {
    id: 'edu_star',
    label: 'ផ្កាយឆ្នើម',
    category: 'education',
    defaultFloatWidthMm: 16,
    defaultInlineHeightCss: '1.35em',
    svgTemplate: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="none"><path d="M32 6l7.8 15.8 17.4 2.5-12.6 12.3 3 17.4L32 45.8 16.4 54l3-17.4L6.8 24.3l17.4-2.5L32 6z" fill="{{accent}}" stroke="{{color}}" stroke-width="3.5" stroke-linejoin="round"/></svg>`,
  },
  {
    id: 'edu_bell',
    label: 'កណ្ដឹងជូនដំណឹង',
    category: 'education',
    defaultFloatWidthMm: 16,
    defaultInlineHeightCss: '1.35em',
    svgTemplate: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="none"><path d="M32 8c-10 0-17 8-17 18v11l-5 8h44l-5-8V26c0-10-7-18-17-18z" fill="{{accent}}" stroke="{{color}}" stroke-width="3.5" stroke-linejoin="round"/><path d="M25 49a7 7 0 0014 0" stroke="{{color}}" stroke-width="3.5" stroke-linecap="round"/></svg>`,
  },
  {
    id: 'edu_pin',
    label: 'ម្ជុលកំណត់ចំណាំ',
    category: 'education',
    defaultFloatWidthMm: 15,
    defaultInlineHeightCss: '1.35em',
    svgTemplate: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="none"><path d="M38 8l18 18-6 6-5-3-10 10 2 9-5 5-12-12L8 56l15-12-12-12 5-5 9 2 10-10-3-5 6-6z" fill="{{accent}}" stroke="{{color}}" stroke-width="3.2" stroke-linejoin="round"/></svg>`,
  },

  // 2. Decorative Dividers & Khmer-Inspired Ornaments
  {
    id: 'div_khmer_diamond',
    label: 'ក្បាច់ពេជ្រខណ្ឌបន្ទាត់',
    category: 'dividers',
    defaultFloatWidthMm: 110,
    defaultInlineHeightCss: '1.4em',
    isWide: true,
    svgTemplate: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 36" fill="none"><line x1="8" y1="18" x2="140" y2="18" stroke="{{color}}" stroke-width="2"/><line x1="220" y1="18" x2="352" y2="18" stroke="{{color}}" stroke-width="2"/><path d="M180 4l14 14-14 14-14-14L180 4z" fill="{{accent}}" stroke="{{color}}" stroke-width="2.5"/><path d="M154 11l7 7-7 7-7-7 7-7zM206 11l7 7-7 7-7-7 7-7z" fill="{{color}}"/><circle cx="136" cy="18" r="3" fill="{{color}}"/><circle cx="224" cy="18" r="3" fill="{{color}}"/></svg>`,
  },
  {
    id: 'div_lotus',
    label: 'ក្បាច់ផ្កាឈូកខ្មែរ',
    category: 'dividers',
    defaultFloatWidthMm: 115,
    defaultInlineHeightCss: '1.6em',
    isWide: true,
    svgTemplate: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 44" fill="none"><path d="M12 24h122c8 0 12-6 18-6" stroke="{{color}}" stroke-width="2.2" stroke-linecap="round"/><path d="M348 24H226c-8 0-12-6-18-6" stroke="{{color}}" stroke-width="2.2" stroke-linecap="round"/><path d="M180 6c6 8 9 16 0 26-9-10-6-18 0-26z" fill="{{accent}}" stroke="{{color}}" stroke-width="2.2"/><path d="M180 32c-12-1-20-7-22-16 8 2 16 7 22 16zM180 32c12-1 20-7 22-16-8 2-16 7-22 16z" fill="{{accent}}" stroke="{{color}}" stroke-width="2.2"/><circle cx="180" cy="36" r="2.8" fill="{{color}}"/></svg>`,
  },
  {
    id: 'div_stars',
    label: 'បន្ទាត់ផ្កាយ ៣ ដួង',
    category: 'dividers',
    defaultFloatWidthMm: 110,
    defaultInlineHeightCss: '1.3em',
    isWide: true,
    svgTemplate: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 36" fill="none"><line x1="10" y1="18" x2="128" y2="18" stroke="{{color}}" stroke-width="2" stroke-dasharray="6 4"/><line x1="232" y1="18" x2="350" y2="18" stroke="{{color}}" stroke-width="2" stroke-dasharray="6 4"/><path d="M180 5l3.5 7.5 8.2 1.2-6 5.8 1.4 8.2L180 24l-7.1 3.7 1.4-8.2-6-5.8 8.2-1.2L180 5z" fill="{{accent}}" stroke="{{color}}" stroke-width="2"/><path d="M150 11l2.2 4.5 5 .7-3.6 3.5.9 5-4.5-2.3-4.5 2.3.9-5-3.6-3.5 5-.7L150 11zM210 11l2.2 4.5 5 .7-3.6 3.5.9 5-4.5-2.3-4.5 2.3.9-5-3.6-3.5 5-.7L210 11z" fill="{{color}}"/></svg>`,
  },
  {
    id: 'div_wave',
    label: 'បន្ទាត់រលកទន់ភ្លន់',
    category: 'dividers',
    defaultFloatWidthMm: 120,
    defaultInlineHeightCss: '1.2em',
    isWide: true,
    svgTemplate: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 28" fill="none"><path d="M6 14q15-10 30 0t30 0 30 0 30 0 30 0 30 0 30 0 30 0 30 0 30 0 30 0 18 0" stroke="{{color}}" stroke-width="3" stroke-linecap="round" fill="none"/></svg>`,
  },
  {
    id: 'div_double_ribbon',
    label: 'បន្ទាត់ពីរជាន់ប្រណីត',
    category: 'dividers',
    defaultFloatWidthMm: 125,
    defaultInlineHeightCss: '1.15em',
    isWide: true,
    svgTemplate: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 24" fill="none"><line x1="8" y1="9" x2="352" y2="9" stroke="{{color}}" stroke-width="2.6"/><line x1="28" y1="15" x2="332" y2="15" stroke="{{color}}" stroke-width="1.2"/><rect x="166" y="4" width="28" height="16" rx="8" fill="{{accent}}" stroke="{{color}}" stroke-width="2"/><circle cx="180" cy="12" r="3.5" fill="{{color}}"/></svg>`,
  },

  // 3. Badges, Ribbons & Frames
  {
    id: 'badge_ribbon',
    label: 'បដាចំណងជើង (Ribbon)',
    category: 'badges',
    defaultFloatWidthMm: 95,
    defaultInlineHeightCss: '2em',
    isWide: true,
    svgTemplate: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 64" fill="none"><path d="M8 18h36v32H8l12-16L8 18zM272 18h-36v32h36l-12-16 12-16z" fill="{{color}}" opacity="0.82"/><rect x="34" y="10" width="212" height="36" rx="8" fill="{{accent}}" stroke="{{color}}" stroke-width="3"/><path d="M46 18h188M46 38h188" stroke="{{color}}" stroke-width="1.2" stroke-dasharray="4 4" opacity="0.55"/></svg>`,
  },
  {
    id: 'badge_seal',
    label: 'ត្រាផ្កាយ (Seal)',
    category: 'badges',
    defaultFloatWidthMm: 28,
    defaultInlineHeightCss: '1.8em',
    svgTemplate: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80" fill="none"><path d="M40 4l7 7 10-2 4 9 10 3-1 10 8 7-6 8 4 10-9 4-1 10-10 1-6 8-10-4-10 4-6-8-10-1-1-10-9-4 4-10-6-8 8-7-1-10 10-3 4-9 10 2 7-7z" fill="{{accent}}" stroke="{{color}}" stroke-width="3"/><circle cx="40" cy="40" r="21" fill="none" stroke="{{color}}" stroke-width="2" stroke-dasharray="4 3"/><path d="M40 25l4.2 8.6 9.5 1.4-6.9 6.7 1.6 9.4L40 46.7l-8.4 4.4 1.6-9.4-6.9-6.7 9.5-1.4L40 25z" fill="{{color}}"/></svg>`,
  },
  {
    id: 'badge_corner',
    label: 'ក្បាច់ជ្រុងទំព័រ',
    category: 'badges',
    defaultFloatWidthMm: 26,
    defaultInlineHeightCss: '1.6em',
    svgTemplate: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80" fill="none"><path d="M8 72V16C8 11.6 11.6 8 16 8h56" stroke="{{color}}" stroke-width="4" stroke-linecap="round"/><path d="M18 60V24c0-3.3 2.7-6 6-6h36" stroke="{{color}}" stroke-width="2" stroke-linecap="round"/><circle cx="18" cy="18" r="5" fill="{{accent}}" stroke="{{color}}" stroke-width="2.5"/><path d="M26 26l10 0-10 10V26z" fill="{{color}}"/></svg>`,
  },
  {
    id: 'badge_speech',
    label: 'ប្រអប់សន្ទនា (Speech)',
    category: 'badges',
    defaultFloatWidthMm: 38,
    defaultInlineHeightCss: '1.6em',
    svgTemplate: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 72" fill="none"><path d="M16 10h64c6.6 0 12 5.4 12 12v24c0 6.6-5.4 12-12 12H38l-16 10v-10h-6c-6.6 0-12-5.4-12-12V22c0-6.6 5.4-12 12-12z" fill="{{accent}}" stroke="{{color}}" stroke-width="3.5" stroke-linejoin="round"/></svg>`,
  },
  {
    id: 'badge_tag',
    label: 'ស្លាកចំណាំ (Tag)',
    category: 'badges',
    defaultFloatWidthMm: 36,
    defaultInlineHeightCss: '1.4em',
    svgTemplate: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 110 46" fill="none"><path d="M8 8h76l18 15-18 15H8a4 4 0 01-4-4V12a4 4 0 014-4z" fill="{{accent}}" stroke="{{color}}" stroke-width="3" stroke-linejoin="round"/><circle cx="82" cy="23" r="4" fill="{{color}}"/></svg>`,
  },

  // 4. Shapes & Arrows
  {
    id: 'shape_arrow_right',
    label: 'ព្រួញទៅស្តាំ',
    category: 'shapes',
    defaultFloatWidthMm: 26,
    defaultInlineHeightCss: '1.2em',
    svgTemplate: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 40" fill="none"><path d="M6 15h46V6l22 14-22 14v-9H6V15z" fill="{{accent}}" stroke="{{color}}" stroke-width="3" stroke-linejoin="round"/></svg>`,
  },
  {
    id: 'shape_arrow_curved',
    label: 'ព្រួញកោងចង្អុល',
    category: 'shapes',
    defaultFloatWidthMm: 24,
    defaultInlineHeightCss: '1.4em',
    svgTemplate: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="none"><path d="M12 48C14 24 30 16 50 18" stroke="{{color}}" stroke-width="4" stroke-linecap="round"/><path d="M40 9l13 9-12 10" stroke="{{color}}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  },
  {
    id: 'shape_checkbox',
    label: 'ប្រអប់ធីក (Checkbox)',
    category: 'shapes',
    defaultFloatWidthMm: 10,
    defaultInlineHeightCss: '1.15em',
    svgTemplate: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40" fill="none"><rect x="5" y="5" width="30" height="30" rx="6" fill="{{accent}}" stroke="{{color}}" stroke-width="3.5"/></svg>`,
  },
  {
    id: 'shape_cloud',
    label: 'ពពកគំនិត (Cloud)',
    category: 'shapes',
    defaultFloatWidthMm: 44,
    defaultInlineHeightCss: '1.6em',
    svgTemplate: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 64" fill="none"><path d="M26 52h50a14 14 0 003-27.7A20 20 0 0041 18a16 16 0 00-27 12.2A12 12 0 0026 52z" fill="{{accent}}" stroke="{{color}}" stroke-width="3.5" stroke-linejoin="round"/></svg>`,
  },
  {
    id: 'shape_sparkles',
    label: 'ពន្លឺភ្លឺផ្លេក (Sparkles)',
    category: 'shapes',
    defaultFloatWidthMm: 18,
    defaultInlineHeightCss: '1.4em',
    svgTemplate: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="none"><path d="M28 6l5 16 16 5-16 5-5 16-5-16-16-5 16-5 5-16z" fill="{{accent}}" stroke="{{color}}" stroke-width="2.8" stroke-linejoin="round"/><path d="M50 38l2.5 7 7 2.5-7 2.5-2.5 7-2.5-7-7-2.5 7-2.5 2.5-7z" fill="{{color}}"/></svg>`,
  },
];

function hexToSoftTint(hex: string): string {
  const clean = hex.replace('#', '').trim();
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return '#e0e7ff';
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  // Mix 84% white + 16% primary color for a crisp pastel fill
  const tr = Math.round(r * 0.18 + 255 * 0.82);
  const tg = Math.round(g * 0.18 + 255 * 0.82);
  const tb = Math.round(b * 0.18 + 255 * 0.82);
  return `#${tr.toString(16).padStart(2, '0')}${tg.toString(16).padStart(2, '0')}${tb.toString(16).padStart(2, '0')}`;
}

export function buildColoredSvgDataUri(
  svgTemplate: string,
  primaryColor = '#4f46e5',
  accentColor?: string
): string {
  const safePrimary = /^#[0-9a-fA-F]{3,8}$/.test(primaryColor) ? primaryColor : '#4f46e5';
  const safeAccent =
    accentColor && /^#[0-9a-fA-F]{3,8}$/.test(accentColor)
      ? accentColor
      : hexToSoftTint(safePrimary);
  const filled = svgTemplate
    .replace(/\{\{color\}\}/g, safePrimary)
    .replace(/\{\{accent\}\}/g, safeAccent);
  return `data:image/svg+xml;utf8,${encodeURIComponent(filled)}`;
}

/**
 * Safely sanitizes user-pasted raw <svg>...</svg> markup into a vector data:image/svg+xml URI
 * so it works both inline and as a draggable Floating Element with zero XSS risk.
 */
export function sanitizeCustomSvgToDataUri(
  rawSvg: string
): { ok: true; dataUri: string } | { ok: false; error: string } {
  const trimmed = String(rawSvg || '').trim();
  if (!trimmed) {
    return { ok: false, error: 'សូមបិទភ្ជាប់កូដ <svg>...</svg> ជាមុនសិន។' };
  }
  const svgMatch = /<svg\b[\s\S]*?<\/svg>/i.exec(trimmed);
  if (!svgMatch) {
    return { ok: false, error: 'កូដមិនត្រឹមត្រូវ — ត្រូវតែចាប់ផ្តើមដោយ <svg ...> និងបិទដោយ </svg>។' };
  }

  let safe = svgMatch[0]
    .replace(/<\s*(script|foreignObject|iframe|object|embed)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, '')
    .replace(/<\s*(script|foreignObject|iframe|object|embed)[^>]*\/?\s*>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/javascript\s*:/gi, '');

  if (!/\bxmlns\s*=/i.test(safe)) {
    safe = safe.replace(/<svg\b/i, '<svg xmlns="http://www.w3.org/2000/svg"');
  }

  return {
    ok: true,
    dataUri: `data:image/svg+xml;utf8,${encodeURIComponent(safe)}`,
  };
}

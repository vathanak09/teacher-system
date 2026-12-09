"use client";

import {
  DEFAULT_RECEIPT_ADDRESS,
  DEFAULT_RECEIPT_CASHIER,
  DEFAULT_RECEIPT_PHONE,
  KHMER_MONTHS,
  formatDMYSlash,
  formatRiels,
  parseLocalDate,
  toKhmerDigits,
} from '@/utils/paymentBilling';
import type { DueNoticeItem } from '@/components/receipts/DueNoticeCard';
import {
  DEFAULT_NOTICE_CASHIER,
  calculateNoticePenalty,
  formatEngShortDate,
  getEffectiveNoticePrintCount,
} from '@/components/receipts/DueNoticeCard';
import type { ReceiptCardSharedProps } from '@/components/OfficialReceiptCard';
import { extractReceiptDisplayData } from '@/components/OfficialReceiptCard';

export type MailMergeDocKind = 'due_notice' | 'due_notice_online' | 'receipt';

export interface MailMergeTokenMeta {
  key: string;
  token: string;
  labelKh: string;
  group: 'student' | 'billing' | 'school';
}

export interface MailMergeTextBox {
  id: string;
  label: string;
  template: string;
  /** Position and width in mm relative to the card top-left corner */
  xMm: number;
  yMm: number;
  widthMm: number;
  visible: boolean;
  zIndex?: number;
  // Typography
  fontFamily: string;
  fontSizePt: number;
  fontWeight: '400' | '500' | '600' | '700' | '800' | '900';
  fontStyle?: 'normal' | 'italic';
  textDecoration?: 'none' | 'underline';
  color: string;
  textAlign: 'left' | 'center' | 'right' | 'justify';
  lineHeight: number;
  letterSpacingPx: number;
  wordSpacingPx: number;
  // Optional box styling
  backgroundColor?: string;
  borderColor?: string;
  borderWidthPt?: number;
  borderStyle?: 'none' | 'solid' | 'dashed' | 'dotted';
  borderRadiusPx?: number;
  paddingMm?: number;
}

export interface MailMergeLayoutConfig {
  enabled: boolean;
  /** When true, hides the fixed text body and renders everything via split editable Text Boxes */
  replaceOriginalText: boolean;
  boxes: MailMergeTextBox[];
}

export const DUE_NOTICE_MERGE_TOKENS: MailMergeTokenMeta[] = [
  { key: 'studentName', token: '{{studentName}}', labelKh: 'ឈ្មោះសិស្ស', group: 'student' },
  { key: 'studentId', token: '{{studentId}}', labelKh: 'អត្តលេខសិស្ស', group: 'student' },
  { key: 'gender', token: '{{gender}}', labelKh: 'ភេទ', group: 'student' },
  { key: 'level', token: '{{level}}', labelKh: 'កម្រិត/ថ្នាក់', group: 'student' },
  { key: 'shift', token: '{{shift}}', labelKh: 'វេនសិក្សា', group: 'student' },
  { key: 'classCode', token: '{{classCode}}', labelKh: 'កូដថ្នាក់', group: 'student' },
  { key: 'teacherCode', token: '{{teacherCode}}', labelKh: 'កូដគ្រូ', group: 'student' },
  { key: 'teacherName', token: '{{teacherName}}', labelKh: 'ឈ្មោះគ្រូ', group: 'student' },
  { key: 'parentPhone', token: '{{parentPhone}}', labelKh: 'ទូរស័ព្ទអាណាព្យាបាល', group: 'student' },

  { key: 'monthsDue', token: '{{monthsDue}}', labelKh: 'ចំនួនខែ (01)', group: 'billing' },
  { key: 'monthsDueKh', token: '{{monthsDueKh}}', labelKh: 'ចំនួនខែ (ខ្មែរ)', group: 'billing' },
  { key: 'dueDate', token: '{{dueDate}}', labelKh: 'ថ្ងៃត្រូវបង់ (d/m/y)', group: 'billing' },
  { key: 'dueDay', token: '{{dueDay}}', labelKh: 'ថ្ងៃទីត្រូវបង់', group: 'billing' },
  { key: 'dueMonthKh', token: '{{dueMonthKh}}', labelKh: 'ខែត្រូវបង់ (ខ្មែរ)', group: 'billing' },
  { key: 'dueYear', token: '{{dueYear}}', labelKh: 'ឆ្នាំត្រូវបង់', group: 'billing' },
  { key: 'dueDateKh', token: '{{dueDateKh}}', labelKh: 'ថ្ងៃខែឆ្នាំត្រូវបង់ (ពេញ)', group: 'billing' },
  { key: 'baseAmount', token: '{{baseAmount}}', labelKh: 'តម្លៃសិក្សាដើម', group: 'billing' },
  { key: 'penaltyAmount', token: '{{penaltyAmount}}', labelKh: 'ប្រាក់ពិន័យ', group: 'billing' },
  { key: 'totalAmount', token: '{{totalAmount}}', labelKh: 'សរុបត្រូវបង់', group: 'billing' },
  { key: 'overdueStatus', token: '{{overdueStatus}}', labelKh: 'ស្ថានភាព (លើស/សល់)', group: 'billing' },
  { key: 'overdueDays', token: '{{overdueDays}}', labelKh: 'ចំនួនថ្ងៃយឺត', group: 'billing' },
  { key: 'penaltyPercent', token: '{{penaltyPercent}}', labelKh: 'អត្រាពិន័យ %', group: 'billing' },
  { key: 'printCount', token: '{{printCount}}', labelKh: 'លើកទី Print', group: 'billing' },

  { key: 'issueDate', token: '{{issueDate}}', labelKh: 'ថ្ងៃចេញលិខិត', group: 'school' },
  { key: 'cashierName', token: '{{cashierName}}', labelKh: 'អ្នកទទួលប្រាក់', group: 'school' },
  { key: 'schoolPhone', token: '{{schoolPhone}}', labelKh: 'ទូរស័ព្ទសាលា', group: 'school' },
  { key: 'schoolAddress', token: '{{schoolAddress}}', labelKh: 'អាសយដ្ឋានសាលា', group: 'school' },
];

export const RECEIPT_MERGE_TOKENS: MailMergeTokenMeta[] = [
  { key: 'studentName', token: '{{studentName}}', labelKh: 'ឈ្មោះសិស្ស', group: 'student' },
  { key: 'studentId', token: '{{studentId}}', labelKh: 'អត្តលេខសិស្ស', group: 'student' },
  { key: 'gender', token: '{{gender}}', labelKh: 'ភេទ', group: 'student' },
  { key: 'enrollDay', token: '{{enrollDay}}', labelKh: 'ថ្ងៃចូលរៀន', group: 'student' },
  { key: 'level', token: '{{level}}', labelKh: 'កម្រិត', group: 'student' },
  { key: 'courseName', token: '{{courseName}}', labelKh: 'វគ្គសិក្សា', group: 'student' },
  { key: 'shift', token: '{{shift}}', labelKh: 'វេន (កូដ)', group: 'student' },
  { key: 'shiftFull', token: '{{shiftFull}}', labelKh: 'វេនសិក្សា (ពេញ)', group: 'student' },
  { key: 'teacherCode', token: '{{teacherCode}}', labelKh: 'កូដគ្រូ', group: 'student' },
  { key: 'roomAndTeacher', token: '{{roomAndTeacher}}', labelKh: 'បន្ទប់ & គ្រូ', group: 'student' },

  { key: 'receiptNo', token: '{{receiptNo}}', labelKh: 'លេខវិក្កយបត្រ', group: 'billing' },
  { key: 'paymentDate', token: '{{paymentDate}}', labelKh: 'ថ្ងៃបង់ប្រាក់', group: 'billing' },
  { key: 'validityPeriod', token: '{{validityPeriod}}', labelKh: 'រយៈពេលបង់ប្រាក់', group: 'billing' },
  { key: 'monthsPaid', token: '{{monthsPaid}}', labelKh: 'ចំនួនខែបង់', group: 'billing' },
  { key: 'totalAmount', token: '{{totalAmount}}', labelKh: 'សរុបទឹកប្រាក់', group: 'billing' },
  { key: 'paymentMethod', token: '{{paymentMethod}}', labelKh: 'វិធីបង់ប្រាក់', group: 'billing' },
  { key: 'nextPaymentDate', token: '{{nextPaymentDate}}', labelKh: 'ថ្ងៃបង់បន្ទាប់', group: 'billing' },

  { key: 'cashierName', token: '{{cashierName}}', labelKh: 'អ្នកទទួលប្រាក់', group: 'school' },
  { key: 'schoolPhone', token: '{{schoolPhone}}', labelKh: 'ទូរស័ព្ទសាលា', group: 'school' },
  { key: 'schoolAddress', token: '{{schoolAddress}}', labelKh: 'អាសយដ្ឋានសាលា', group: 'school' },
];

export function getMailMergeTokensForKind(kind: MailMergeDocKind): MailMergeTokenMeta[] {
  return kind === 'receipt' ? RECEIPT_MERGE_TOKENS : DUE_NOTICE_MERGE_TOKENS;
}

export function getCardDimensionsMm(kind: MailMergeDocKind): { widthMm: number; heightMm: number } {
  if (kind === 'due_notice') return { widthMm: 105, heightMm: 98.85 };
  return { widthMm: 148.5, heightMm: 105 };
}

export function resolveMailMergeTemplate(
  template: string,
  context: Record<string, string>
): string {
  if (!template) return '';
  return template.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_match, key: string) => {
    const val = context[key];
    return val !== undefined && val !== null ? String(val) : '';
  });
}

export function buildDueNoticeMergeContext(
  item: DueNoticeItem,
  opts: {
    penaltyPercentPerDay: number;
    showPenalty: boolean;
    showAmount: boolean;
    displayPrintNumber?: number;
    issueDate?: Date | string;
    schoolPhone?: string;
    schoolAddress?: string;
    noticeCashierName?: string;
  }
): Record<string, string> {
  const student = item.student || {};
  const dueDateObj = parseLocalDate(item.dueDateStr);
  const dueDay = dueDateObj ? String(dueDateObj.getDate()).padStart(2, '0') : '--';
  const dueMonthKh = dueDateObj ? KHMER_MONTHS[dueDateObj.getMonth()] || '' : '--';
  const dueYear = dueDateObj ? String(dueDateObj.getFullYear()) : '----';
  const dueDateKh = dueDateObj
    ? `ថ្ងៃទី ${dueDay} ខែ${dueMonthKh} ឆ្នាំ${dueYear}`
    : '--';

  const monthsCount = Math.max(1, Number(item.monthsDue || 1));
  const months2Digit = String(monthsCount).padStart(2, '0');
  const monthsKh2Digit = toKhmerDigits(months2Digit);
  const baseAmount = Math.max(Number(item.amountDue || 0), Number(item.monthlyFee || 0));
  const overdueDays = Math.max(0, Number(item.overdueDays || 0));
  const daysRemaining = Math.max(0, Number(item.daysRemaining || 0));
  const penaltyAmount = opts.showPenalty
    ? calculateNoticePenalty(baseAmount, overdueDays, opts.penaltyPercentPerDay)
    : 0;
  const grandTotal = baseAmount + penaltyAmount;
  const printNumber =
    typeof opts.displayPrintNumber === 'number'
      ? opts.displayPrintNumber
      : getEffectiveNoticePrintCount(student, item.dueDateStr) + 1;

  const overdueStatus =
    overdueDays > 0
      ? `លើស ${overdueDays} ថ្ងៃ`
      : item.statusKey === 'due'
        ? 'ដល់ថ្ងៃបង់'
        : `សល់ ${daysRemaining} ថ្ងៃ`;

  return {
    studentName: String(student.fullName || '').trim(),
    studentId: String(student.studentId || '').trim(),
    gender: String(student.gender || '').trim(),
    level: String(student.level || '').trim(),
    shift: String(student.shift || '').trim(),
    classCode: String(item.classCode || student.classCode || '').trim(),
    teacherCode: String(item.teacherShortCode || '').trim(),
    teacherName: String(item.teacherName || '').trim(),
    parentPhone: String(student.parentPhone || student.phone || '').trim(),
    monthsDue: months2Digit,
    monthsDueKh: monthsKh2Digit,
    dueDate: item.dueDateStr ? formatDMYSlash(item.dueDateStr) : '--',
    dueDay,
    dueMonthKh,
    dueYear,
    dueDateKh,
    baseAmount: opts.showAmount ? formatRiels(baseAmount) : '..........',
    penaltyAmount:
      opts.showPenalty && penaltyAmount > 0 ? formatRiels(penaltyAmount) : '0',
    totalAmount: opts.showAmount ? formatRiels(grandTotal) : '..........',
    overdueStatus,
    overdueDays: String(overdueDays),
    penaltyPercent: String(opts.penaltyPercentPerDay || 0),
    printCount: String(printNumber),
    issueDate: formatEngShortDate(opts.issueDate),
    cashierName: (opts.noticeCashierName || '').trim() || DEFAULT_NOTICE_CASHIER,
    schoolPhone: (opts.schoolPhone || '').trim() || DEFAULT_RECEIPT_PHONE,
    schoolAddress: (opts.schoolAddress || '').trim() || DEFAULT_RECEIPT_ADDRESS,
  };
}

export function buildReceiptMergeContext(
  props: ReceiptCardSharedProps
): Record<string, string> {
  const data = extractReceiptDisplayData(props);
  const showAmount = props.showAmount !== false;
  return {
    studentName: data.studentName,
    studentId: data.studentIdCode,
    gender: data.shortGender,
    enrollDay: data.enrollDay,
    level: data.levelCode,
    courseName: data.courseName,
    shift: data.shiftCode,
    shiftFull: data.shiftFullKh || data.shiftCode,
    teacherCode: data.teacherShortCode,
    roomAndTeacher: data.roomAndTeacher,
    receiptNo: data.receiptNo6,
    paymentDate: data.dateDash,
    validityPeriod: data.validitySpaced,
    monthsPaid: String(data.monthsPaid || 1),
    totalAmount: showAmount ? formatRiels(data.totalPaid) : '..........',
    paymentMethod: data.payMethod,
    nextPaymentDate: data.nextPaymentKh,
    cashierName: data.cashierText || DEFAULT_RECEIPT_CASHIER,
    schoolPhone: data.phoneText || DEFAULT_RECEIPT_PHONE,
    schoolAddress: data.addressText || DEFAULT_RECEIPT_ADDRESS,
  };
}

export function createDefaultMailMergeBoxes(kind: MailMergeDocKind): MailMergeTextBox[] {
  if (kind === 'due_notice') {
    // A4 6-Up Due Notice card: 105mm x 98.85mm
    return [
      {
        id: 'dn_status',
        label: 'ស្ថានភាព (លើស/សល់)',
        template: '{{overdueStatus}}',
        xMm: 4.5,
        yMm: 3.5,
        widthMm: 28,
        visible: true,
        fontFamily: "'Kantumruy Pro', sans-serif",
        fontSizePt: 8.5,
        fontWeight: '700',
        color: '#7e22ce',
        textAlign: 'left',
        lineHeight: 1.25,
        letterSpacingPx: 0,
        wordSpacingPx: 0,
      },
      {
        id: 'dn_meta_right',
        label: 'កម្រិត / វេន / លើកទី',
        template: '{{teacherCode}} {{level}}\n{{shift}} • លើកទី {{printCount}}',
        xMm: 71,
        yMm: 3.5,
        widthMm: 29.5,
        visible: true,
        fontFamily: "'Kantumruy Pro', sans-serif",
        fontSizePt: 7.5,
        fontWeight: '700',
        color: '#0f172a',
        textAlign: 'right',
        lineHeight: 1.3,
        letterSpacingPx: 0,
        wordSpacingPx: 0,
      },
      {
        id: 'dn_title',
        label: 'ចំណងជើងលិខិត',
        template: 'លិខិតជូនដំណឹង',
        xMm: 10,
        yMm: 17.5,
        widthMm: 85,
        visible: true,
        fontFamily: "'Moul', 'Khmer OS Muol Light', serif",
        fontSizePt: 11.5,
        fontWeight: '700',
        color: '#1e3a8a',
        textAlign: 'center',
        lineHeight: 1.35,
        letterSpacingPx: 0,
        wordSpacingPx: 0,
      },
      {
        id: 'dn_student',
        label: 'ឈ្មោះសិស្ស',
        template: 'សិស្សឈ្មោះ៖ {{studentName}}',
        xMm: 6,
        yMm: 27,
        widthMm: 93,
        visible: true,
        fontFamily: "'Kantumruy Pro', sans-serif",
        fontSizePt: 13,
        fontWeight: '800',
        color: '#b91c1c',
        textAlign: 'center',
        lineHeight: 1.35,
        letterSpacingPx: 0,
        wordSpacingPx: 0,
      },
      {
        id: 'dn_body',
        label: 'ខ្លឹមសារជូនដំណឹង',
        template:
          'សូមគោរពជម្រាបជូនមាតាបិតា ឬអាណាព្យាបាលសិស្សមេត្តាជ្រាបថា តម្លៃសិក្សាសម្រាប់ {{monthsDue}} ខែ ត្រូវបង់ត្រឹម {{dueDateKh}}។',
        xMm: 5.5,
        yMm: 37.5,
        widthMm: 94,
        visible: true,
        fontFamily: "'Battambang', 'Kantumruy Pro', serif",
        fontSizePt: 9.2,
        fontWeight: '500',
        color: '#0f172a',
        textAlign: 'justify',
        lineHeight: 1.5,
        letterSpacingPx: 0,
        wordSpacingPx: 0,
      },
      {
        id: 'dn_amount',
        label: 'ប្រអប់ទឹកប្រាក់ត្រូវបង់',
        template: 'ទឹកប្រាក់ត្រូវបង់៖ {{totalAmount}} រៀល',
        xMm: 10,
        yMm: 55.5,
        widthMm: 85,
        visible: true,
        fontFamily: "'Kantumruy Pro', sans-serif",
        fontSizePt: 11.2,
        fontWeight: '800',
        color: '#1d4ed8',
        textAlign: 'center',
        lineHeight: 1.35,
        letterSpacingPx: 0,
        wordSpacingPx: 0,
        backgroundColor: '#eff6ff',
        borderColor: '#93c5fd',
        borderWidthPt: 0.75,
        borderStyle: 'solid',
        borderRadiusPx: 6,
        paddingMm: 1.5,
      },
      {
        id: 'dn_date_cashier',
        label: 'ថ្ងៃចេញលិខិត & អ្នកទទួល',
        template: 'ថ្ងៃទី {{issueDate}}\nអ្នកទទួលប្រាក់៖ {{cashierName}}',
        xMm: 48,
        yMm: 69,
        widthMm: 52,
        visible: true,
        fontFamily: "'Kantumruy Pro', sans-serif",
        fontSizePt: 8.2,
        fontWeight: '600',
        color: '#0f172a',
        textAlign: 'center',
        lineHeight: 1.45,
        letterSpacingPx: 0,
        wordSpacingPx: 0,
      },
      {
        id: 'dn_footer',
        label: 'បាតទំព័រ (អាសយដ្ឋាន/ទូរស័ព្ទ)',
        template: '{{schoolAddress}} • ទូរស័ព្ទ៖ {{schoolPhone}}',
        xMm: 4.5,
        yMm: 89.5,
        widthMm: 96,
        visible: true,
        fontFamily: "'Kantumruy Pro', sans-serif",
        fontSizePt: 6.8,
        fontWeight: '500',
        color: '#334155',
        textAlign: 'center',
        lineHeight: 1.3,
        letterSpacingPx: 0,
        wordSpacingPx: 0,
      },
    ];
  }

  if (kind === 'due_notice_online') {
    // Online A6 Landscape Due Notice: 148.5mm x 105mm (QR column on right ~100..141mm)
    return [
      {
        id: 'on_meta_right',
        label: 'កម្រិត / វេន / លើកទី',
        template: '{{level}} • {{shift}}\nលើកទី {{printCount}}',
        xMm: 64,
        yMm: 8.5,
        widthMm: 31,
        visible: true,
        fontFamily: "'Kantumruy Pro', sans-serif",
        fontSizePt: 7.5,
        fontWeight: '700',
        color: '#0f172a',
        textAlign: 'right',
        lineHeight: 1.3,
        letterSpacingPx: 0,
        wordSpacingPx: 0,
      },
      {
        id: 'on_status',
        label: 'ស្ថានភាពបង់ប្រាក់',
        template: '{{overdueStatus}}',
        xMm: 9,
        yMm: 20.5,
        widthMm: 42,
        visible: true,
        fontFamily: "'Kantumruy Pro', sans-serif",
        fontSizePt: 8.2,
        fontWeight: '700',
        color: '#7e22ce',
        textAlign: 'left',
        lineHeight: 1.25,
        letterSpacingPx: 0,
        wordSpacingPx: 0,
      },
      {
        id: 'on_title',
        label: 'ចំណងជើងលិខិត',
        template: 'លិខិតជូនដំណឹងបង់ថ្លៃសិក្សា',
        xMm: 9,
        yMm: 26,
        widthMm: 86,
        visible: true,
        fontFamily: "'Moul', 'Khmer OS Muol Light', serif",
        fontSizePt: 10.5,
        fontWeight: '700',
        color: '#1e3a8a',
        textAlign: 'center',
        lineHeight: 1.35,
        letterSpacingPx: 0,
        wordSpacingPx: 0,
      },
      {
        id: 'on_student',
        label: 'ឈ្មោះសិស្ស',
        template: 'សិស្សឈ្មោះ៖ {{studentName}}',
        xMm: 9,
        yMm: 35,
        widthMm: 86,
        visible: true,
        fontFamily: "'Kantumruy Pro', sans-serif",
        fontSizePt: 12.2,
        fontWeight: '800',
        color: '#b91c1c',
        textAlign: 'center',
        lineHeight: 1.35,
        letterSpacingPx: 0,
        wordSpacingPx: 0,
      },
      {
        id: 'on_body',
        label: 'ខ្លឹមសារលិខិត Online',
        template:
          'តម្លៃសិក្សារយៈពេល {{monthsDue}} ខែ ត្រូវបង់ត្រឹម {{dueDateKh}}។\nសូមមាតាបិតាស្កេន QR ខាងស្តាំដើម្បីបង់ប្រាក់ រួចផ្ញើវិក្កយបត្រមក Telegram សាលា។',
        xMm: 9,
        yMm: 45,
        widthMm: 86,
        visible: true,
        fontFamily: "'Battambang', 'Kantumruy Pro', serif",
        fontSizePt: 8.8,
        fontWeight: '500',
        color: '#0f172a',
        textAlign: 'justify',
        lineHeight: 1.5,
        letterSpacingPx: 0,
        wordSpacingPx: 0,
      },
      {
        id: 'on_amount',
        label: 'ទឹកប្រាក់ត្រូវបង់',
        template: 'សរុបត្រូវបង់៖ {{totalAmount}} រៀល',
        xMm: 11,
        yMm: 64.5,
        widthMm: 82,
        visible: true,
        fontFamily: "'Kantumruy Pro', sans-serif",
        fontSizePt: 10.8,
        fontWeight: '800',
        color: '#1d4ed8',
        textAlign: 'center',
        lineHeight: 1.35,
        letterSpacingPx: 0,
        wordSpacingPx: 0,
        backgroundColor: '#eff6ff',
        borderColor: '#93c5fd',
        borderWidthPt: 0.75,
        borderStyle: 'solid',
        borderRadiusPx: 6,
        paddingMm: 1.4,
      },
      {
        id: 'on_date_cashier',
        label: 'ថ្ងៃចេញលិខិត & អ្នកទទួល',
        template: 'ថ្ងៃទី {{issueDate}} • អ្នកទទួល៖ {{cashierName}}',
        xMm: 9,
        yMm: 78,
        widthMm: 86,
        visible: true,
        fontFamily: "'Kantumruy Pro', sans-serif",
        fontSizePt: 7.8,
        fontWeight: '600',
        color: '#1e293b',
        textAlign: 'center',
        lineHeight: 1.35,
        letterSpacingPx: 0,
        wordSpacingPx: 0,
      },
      {
        id: 'on_footer',
        label: 'បាតទំព័រ (ទូរស័ព្ទ/អាសយដ្ឋាន)',
        template: 'ទូរស័ព្ទ៖ {{schoolPhone}} • {{schoolAddress}}',
        xMm: 9,
        yMm: 89.5,
        widthMm: 86,
        visible: true,
        fontFamily: "'Kantumruy Pro', sans-serif",
        fontSizePt: 6.8,
        fontWeight: '500',
        color: '#475569',
        textAlign: 'center',
        lineHeight: 1.3,
        letterSpacingPx: 0,
        wordSpacingPx: 0,
      },
    ];
  }

  // Official / Modern Payment Receipt: 148.5mm x 105mm
  return [
    {
      id: 'rc_meta_top',
      label: 'កូដគ្រូ / កម្រិត',
      template: '{{teacherCode}} • {{level}}',
      xMm: 6,
      yMm: 5.5,
      widthMm: 45,
      visible: true,
      fontFamily: "'Kantumruy Pro', sans-serif",
      fontSizePt: 8.8,
      fontWeight: '700',
      color: '#0f172a',
      textAlign: 'left',
      lineHeight: 1.3,
      letterSpacingPx: 0,
      wordSpacingPx: 0,
    },
    {
      id: 'rc_no_date',
      label: 'លេខវិក្កយបត្រ & ថ្ងៃបង់',
      template: 'លេខ៖ {{receiptNo}}\nថ្ងៃទី៖ {{paymentDate}}',
      xMm: 98,
      yMm: 5.5,
      widthMm: 44,
      visible: true,
      fontFamily: "'Kantumruy Pro', sans-serif",
      fontSizePt: 9.5,
      fontWeight: '800',
      color: '#b5392c',
      textAlign: 'right',
      lineHeight: 1.35,
      letterSpacingPx: 0,
      wordSpacingPx: 0,
    },
    {
      id: 'rc_title',
      label: 'ចំណងជើងវិក្កយបត្រ',
      template: 'បង្កាន់ដៃបង់ប្រាក់ / RECEIPT',
      xMm: 22,
      yMm: 21,
      widthMm: 104,
      visible: true,
      fontFamily: "'Moul', 'Khmer OS Muol Light', serif",
      fontSizePt: 12.5,
      fontWeight: '700',
      color: '#1e3a8a',
      textAlign: 'center',
      lineHeight: 1.35,
      letterSpacingPx: 0,
      wordSpacingPx: 0,
    },
    {
      id: 'rc_student',
      label: 'ព័ត៌មានសិស្ស',
      template: 'ឈ្មោះសិស្ស៖ {{studentName}}    ភេទ៖ {{gender}}    ថ្ងៃចូលរៀន៖ {{enrollDay}}',
      xMm: 7,
      yMm: 32,
      widthMm: 134,
      visible: true,
      fontFamily: "'Kantumruy Pro', sans-serif",
      fontSizePt: 11.2,
      fontWeight: '800',
      color: '#25438a',
      textAlign: 'left',
      lineHeight: 1.4,
      letterSpacingPx: 0,
      wordSpacingPx: 0,
    },
    {
      id: 'rc_validity',
      label: 'បង់ប្រាក់សម្រាប់',
      template: 'បង់ប្រាក់សម្រាប់៖ {{validityPeriod}} ({{monthsPaid}} ខែ)',
      xMm: 7,
      yMm: 42.5,
      widthMm: 134,
      visible: true,
      fontFamily: "'Kantumruy Pro', sans-serif",
      fontSizePt: 10,
      fontWeight: '600',
      color: '#0f172a',
      textAlign: 'left',
      lineHeight: 1.4,
      letterSpacingPx: 0,
      wordSpacingPx: 0,
    },
    {
      id: 'rc_amount',
      label: 'សរុបទឹកប្រាក់',
      template: 'សរុបទឹកប្រាក់៖ {{totalAmount}} រៀល   ({{paymentMethod}})',
      xMm: 7,
      yMm: 52,
      widthMm: 84,
      visible: true,
      fontFamily: "'Kantumruy Pro', sans-serif",
      fontSizePt: 11,
      fontWeight: '800',
      color: '#1d4ed8',
      textAlign: 'left',
      lineHeight: 1.35,
      letterSpacingPx: 0,
      wordSpacingPx: 0,
      backgroundColor: '#eff6ff',
      borderColor: '#93c5fd',
      borderWidthPt: 0.75,
      borderStyle: 'solid',
      borderRadiusPx: 6,
      paddingMm: 1.5,
    },
    {
      id: 'rc_course_shift',
      label: 'វគ្គសិក្សា & វេន',
      template: 'វគ្គ៖ {{courseName}}\nវេន៖ {{shiftFull}}',
      xMm: 94,
      yMm: 51.5,
      widthMm: 47,
      visible: true,
      fontFamily: "'Kantumruy Pro', sans-serif",
      fontSizePt: 8.8,
      fontWeight: '600',
      color: '#0f172a',
      textAlign: 'left',
      lineHeight: 1.35,
      letterSpacingPx: 0,
      wordSpacingPx: 0,
    },
    {
      id: 'rc_next_pay',
      label: 'ថ្ងៃបង់ប្រាក់បន្ទាប់',
      template: 'ថ្ងៃបង់ប្រាក់បន្ទាប់៖ {{nextPaymentDate}}',
      xMm: 7,
      yMm: 65.5,
      widthMm: 84,
      visible: true,
      fontFamily: "'Kantumruy Pro', sans-serif",
      fontSizePt: 10.2,
      fontWeight: '800',
      color: '#9b3a24',
      textAlign: 'left',
      lineHeight: 1.35,
      letterSpacingPx: 0,
      wordSpacingPx: 0,
    },
    {
      id: 'rc_cashier',
      label: 'អ្នកទទួលប្រាក់',
      template: 'អ្នកទទួលប្រាក់៖ {{cashierName}}',
      xMm: 88,
      yMm: 73,
      widthMm: 54,
      visible: true,
      fontFamily: "'Kantumruy Pro', sans-serif",
      fontSizePt: 9.2,
      fontWeight: '700',
      color: '#9b3a24',
      textAlign: 'center',
      lineHeight: 1.35,
      letterSpacingPx: 0,
      wordSpacingPx: 0,
    },
    {
      id: 'rc_footer',
      label: 'បញ្ជាក់ & អាសយដ្ឋាន',
      template: 'បញ្ជាក់៖ ប្រាក់ដែលបង់រួចមិនអាចដកវិញបានទេ។\n{{schoolAddress}} • ទូរស័ព្ទ៖ {{schoolPhone}}',
      xMm: 6,
      yMm: 89.5,
      widthMm: 136,
      visible: true,
      fontFamily: "'Kantumruy Pro', sans-serif",
      fontSizePt: 7.2,
      fontWeight: '500',
      color: '#334155',
      textAlign: 'center',
      lineHeight: 1.35,
      letterSpacingPx: 0,
      wordSpacingPx: 0,
    },
  ];
}

export function createDefaultMailMergeLayout(kind: MailMergeDocKind): MailMergeLayoutConfig {
  return {
    enabled: false,
    replaceOriginalText: true,
    boxes: createDefaultMailMergeBoxes(kind),
  };
}

export function createNewMailMergeTextBox(
  kind: MailMergeDocKind,
  index: number
): MailMergeTextBox {
  const dims = getCardDimensionsMm(kind);
  return {
    id: `mmb_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    label: `Text Box ${index}`,
    template: 'សិស្សឈ្មោះ៖ {{studentName}}',
    xMm: Math.round(dims.widthMm * 0.12),
    yMm: Math.round(Math.min(dims.heightMm - 18, 22 + (index % 5) * 8)),
    widthMm: Math.round(dims.widthMm * 0.65),
    visible: true,
    fontFamily: "'Kantumruy Pro', sans-serif",
    fontSizePt: 10,
    fontWeight: '700',
    color: '#0f172a',
    textAlign: 'left',
    lineHeight: 1.4,
    letterSpacingPx: 0,
    wordSpacingPx: 0,
  };
}

export function normalizeMailMergeLayout(
  raw: Partial<MailMergeLayoutConfig> | null | undefined,
  kind: MailMergeDocKind
): MailMergeLayoutConfig {
  const def = createDefaultMailMergeLayout(kind);
  if (!raw || typeof raw !== 'object') return def;
  const boxes = Array.isArray(raw.boxes)
    ? raw.boxes
        .filter((b): b is MailMergeTextBox => Boolean(b && typeof b === 'object' && b.id))
        .map((b) => ({
          id: String(b.id),
          label: String(b.label || 'Text Box'),
          template: typeof b.template === 'string' ? b.template : '',
          xMm: Number.isFinite(Number(b.xMm)) ? Number(b.xMm) : 6,
          yMm: Number.isFinite(Number(b.yMm)) ? Number(b.yMm) : 10,
          widthMm: Number.isFinite(Number(b.widthMm)) ? Math.max(12, Number(b.widthMm)) : 60,
          visible: b.visible !== false,
          zIndex: Number.isFinite(Number(b.zIndex)) ? Number(b.zIndex) : 10,
          fontFamily: typeof b.fontFamily === 'string' ? b.fontFamily : "'Kantumruy Pro', sans-serif",
          fontSizePt: Number.isFinite(Number(b.fontSizePt))
            ? Math.max(5, Math.min(48, Number(b.fontSizePt)))
            : 10,
          fontWeight:
            b.fontWeight === '400' ||
            b.fontWeight === '500' ||
            b.fontWeight === '600' ||
            b.fontWeight === '700' ||
            b.fontWeight === '800' ||
            b.fontWeight === '900'
              ? b.fontWeight
              : '600',
          fontStyle: b.fontStyle === 'italic' ? ('italic' as const) : ('normal' as const),
          textDecoration: b.textDecoration === 'underline' ? ('underline' as const) : ('none' as const),
          color: typeof b.color === 'string' && b.color.trim() ? b.color : '#0f172a',
          textAlign:
            b.textAlign === 'center' || b.textAlign === 'right' || b.textAlign === 'justify'
              ? b.textAlign
              : ('left' as const),
          lineHeight: Number.isFinite(Number(b.lineHeight))
            ? Math.max(0.8, Math.min(3, Number(b.lineHeight)))
            : 1.4,
          letterSpacingPx: Number.isFinite(Number(b.letterSpacingPx))
            ? Number(b.letterSpacingPx)
            : 0,
          wordSpacingPx: Number.isFinite(Number(b.wordSpacingPx))
            ? Number(b.wordSpacingPx)
            : 0,
          backgroundColor: typeof b.backgroundColor === 'string' ? b.backgroundColor : '',
          borderColor: typeof b.borderColor === 'string' ? b.borderColor : '',
          borderWidthPt: Number.isFinite(Number(b.borderWidthPt)) ? Number(b.borderWidthPt) : 0,
          borderStyle:
            b.borderStyle === 'solid' ||
            b.borderStyle === 'dashed' ||
            b.borderStyle === 'dotted'
              ? b.borderStyle
              : ('none' as const),
          borderRadiusPx: Number.isFinite(Number(b.borderRadiusPx)) ? Number(b.borderRadiusPx) : 0,
          paddingMm: Number.isFinite(Number(b.paddingMm)) ? Number(b.paddingMm) : 0,
        }))
    : def.boxes;

  return {
    enabled: Boolean(raw.enabled),
    replaceOriginalText: raw.replaceOriginalText !== false,
    boxes: boxes.length > 0 ? boxes : def.boxes,
  };
}

const STORAGE_KEY_PREFIX = 'bsis_mail_merge_boxes_v1_';

export function loadSavedMailMergeLayout(kind: MailMergeDocKind): MailMergeLayoutConfig {
  if (typeof window === 'undefined') return createDefaultMailMergeLayout(kind);
  try {
    const raw = localStorage.getItem(`${STORAGE_KEY_PREFIX}${kind}`);
    if (!raw) return createDefaultMailMergeLayout(kind);
    return normalizeMailMergeLayout(JSON.parse(raw), kind);
  } catch {
    return createDefaultMailMergeLayout(kind);
  }
}

export function saveMailMergeLayout(
  kind: MailMergeDocKind,
  layout: MailMergeLayoutConfig
): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(`${STORAGE_KEY_PREFIX}${kind}`, JSON.stringify(layout));
  } catch {
    // ignore storage quota errors
  }
}

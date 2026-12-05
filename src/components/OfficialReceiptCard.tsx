"use client";

import React from 'react';
import {
  DEFAULT_RECEIPT_ADDRESS,
  DEFAULT_RECEIPT_CASHIER,
  DEFAULT_RECEIPT_PHONE,
  extractEnrollDay,
  formatDMYDash,
  formatKhmerNextPaymentDate,
  formatKhmerValidityPeriodSpaced,
  formatReceiptNo6Digit,
  formatRiels,
  formatShiftTwoLinesKh,
  formatShortGenderKh,
  normalizePaymentRiels,
  resolveReceiptBannerSrc,
} from '@/utils/paymentBilling';
import ReceiptSignature from './receipts/ReceiptSignature';

export type ReceiptOrientation = 'landscape' | 'portrait';
export type ReceiptTemplateId = 'classic' | 'modern_navy' | 'modern_teal' | 'modern_royal';

export type ReceiptFieldKey =
  | 'studentName'
  | 'gender'
  | 'enrollDay'
  | 'payFor'
  | 'totalAmount'
  | 'course'
  | 'shift'
  | 'nextPayment'
  | 'title'
  | 'date'
  | 'receiptNo'
  | 'metaTop'
  | 'labels'
  | 'footerNote'
  | 'cashier';

export interface ReceiptFieldStyle {
  fontFamily?: string;
  fontSizePt?: number;
  fontWeight?: '400' | '500' | '600' | '700' | '800' | '900';
  color?: string;
}

export type ReceiptFieldStylesMap = Partial<Record<ReceiptFieldKey, ReceiptFieldStyle>>;

export const RECEIPT_FIELD_META: Array<{
  key: ReceiptFieldKey;
  label: string;
  defaultSizePt: number;
  defaultColor: string;
}> = [
  { key: 'studentName', label: 'ឈ្មោះសិស្ស', defaultSizePt: 13, defaultColor: '#25438a' },
  { key: 'gender', label: 'ភេទ', defaultSizePt: 11.4, defaultColor: '#000000' },
  { key: 'enrollDay', label: 'ថ្ងៃចូលរៀន', defaultSizePt: 11.4, defaultColor: '#000000' },
  { key: 'payFor', label: 'បង់ប្រាក់សម្រាប់', defaultSizePt: 10.4, defaultColor: '#000000' },
  { key: 'totalAmount', label: 'សរុបទឹកប្រាក់', defaultSizePt: 10.8, defaultColor: '#000000' },
  { key: 'course', label: 'វគ្គសិក្សា', defaultSizePt: 9.6, defaultColor: '#000000' },
  { key: 'shift', label: 'វេនសិក្សា', defaultSizePt: 8.6, defaultColor: '#000000' },
  { key: 'nextPayment', label: 'ថ្ងៃបង់បន្ទាប់', defaultSizePt: 10.6, defaultColor: '#9b3a24' },
  { key: 'title', label: 'ចំណងជើង', defaultSizePt: 14.2, defaultColor: '#000000' },
  { key: 'date', label: 'ថ្ងៃបង់ប្រាក់', defaultSizePt: 10, defaultColor: '#1e5aa8' },
  { key: 'receiptNo', label: 'លេខវិក្កយបត្រ', defaultSizePt: 11.6, defaultColor: '#b5392c' },
  { key: 'metaTop', label: 'កូដគ្រូ / កម្រិត', defaultSizePt: 9.4, defaultColor: '#000000' },
  { key: 'labels', label: 'ស្លាកប្រអប់', defaultSizePt: 9.5, defaultColor: '#000000' },
  { key: 'footerNote', label: 'បញ្ជាក់ & អាសយដ្ឋាន', defaultSizePt: 7.2, defaultColor: '#000000' },
  { key: 'cashier', label: 'អ្នកទទួលប្រាក់', defaultSizePt: 9.8, defaultColor: '#9b3a24' },
];

export function scaleFieldFontPt(
  fieldStyles: ReceiptFieldStylesMap | undefined,
  key: ReceiptFieldKey,
  factor: number,
  fallback: string
): string {
  const pt = fieldStyles?.[key]?.fontSizePt;
  if (typeof pt === 'number' && Number.isFinite(pt) && pt > 0) {
    return `${Math.max(4.5, Number((pt * factor).toFixed(1)))}pt`;
  }
  return fallback;
}

export function getReceiptFieldProps(
  fieldStyles: ReceiptFieldStylesMap | undefined,
  key: ReceiptFieldKey,
  options: {
    defaultFontSize?: string;
    defaultFontFamily?: string;
    defaultFontWeight?: number | string;
    defaultColor?: string;
    activeField?: ReceiptFieldKey | null;
    onSelectField?: (field: ReceiptFieldKey) => void;
    label?: string;
  } = {}
) {
  const cfg = fieldStyles?.[key];
  const hasFont = Boolean(cfg?.fontFamily);
  const hasSize = typeof cfg?.fontSizePt === 'number' && Number.isFinite(cfg.fontSizePt);
  const hasWeight = Boolean(cfg?.fontWeight);
  const hasColor = Boolean(cfg?.color);
  const isActive = options.activeField === key;
  const metaLabel =
    options.label || RECEIPT_FIELD_META.find((m) => m.key === key)?.label || key;

  const style: React.CSSProperties = {
    ...(hasFont
      ? { fontFamily: cfg!.fontFamily }
      : options.defaultFontFamily
        ? { fontFamily: options.defaultFontFamily }
        : {}),
    ...(hasSize
      ? { fontSize: `${cfg!.fontSizePt}pt` }
      : options.defaultFontSize
        ? { fontSize: options.defaultFontSize }
        : {}),
    ...(hasWeight
      ? { fontWeight: Number(cfg!.fontWeight) }
      : options.defaultFontWeight !== undefined
        ? { fontWeight: options.defaultFontWeight }
        : {}),
    ...(hasColor
      ? { color: cfg!.color }
      : options.defaultColor
        ? { color: options.defaultColor }
        : {}),
  };

  const interactiveProps: Record<string, any> = {
    'data-receipt-field': key,
    'data-receipt-field-active': isActive ? 'true' : undefined,
    'data-notice-var-font': hasFont ? 'true' : undefined,
    'data-print-no-scale': hasSize ? 'true' : undefined,
    'data-print-preserve-weight': hasWeight ? 'true' : undefined,
    'data-print-preserve-color': hasColor ? 'true' : undefined,
    title: `ចុចដើម្បីកែពុម្ពអក្សរ & ទំហំ៖ ${metaLabel}`,
    onMouseDown: options.onSelectField
      ? (e: React.MouseEvent) => {
          if (e.button !== 0) return;
          e.stopPropagation();
          options.onSelectField!(key);
        }
      : undefined,
  };

  return { style, interactiveProps, cfg };
}

export interface OfficialReceiptItem {
  payment: any;
  student: any;
  roomAndTeacher?: string;
  classCode?: string;
  courseName?: string;
  teacherShortCode?: string;
}

export interface ReceiptCardSharedProps {
  item: OfficialReceiptItem;
  orientation?: ReceiptOrientation;
  slotW?: string;
  slotH?: string;
  schoolPhone?: string;
  schoolAddress?: string;
  cashierName?: string;
  cashierSignatureUrl?: string;
  headerLogoUrl?: string;
  showAmount?: boolean;
  showSignature?: boolean;
  prePrintedOnly?: boolean;
  showCutRight?: boolean;
  showCutBottom?: boolean;
  fieldStyles?: ReceiptFieldStylesMap;
  activeField?: ReceiptFieldKey | null;
  onSelectField?: (field: ReceiptFieldKey) => void;
}

export function extractReceiptDisplayData(props: ReceiptCardSharedProps) {
  const { item, schoolPhone, schoolAddress, cashierName, headerLogoUrl } = props;
  const { payment, student } = item;

  const bannerSrc = resolveReceiptBannerSrc(headerLogoUrl);
  const dateDash = formatDMYDash(payment?.paymentDate || new Date());
  const receiptNo6 = formatReceiptNo6Digit(payment?.receiptNo || payment?.id);
  const studentName = String(student?.fullName || payment?.studentName || '').trim();
  const studentIdCode = String(student?.studentId || payment?.studentIdCode || '').trim();
  const shortGender = formatShortGenderKh(student?.gender || payment?.gender);
  const enrollDay = extractEnrollDay(student?.enrollDate || payment?.enrollDate);

  const validFrom = payment?.validFrom || payment?.paymentDate || '';
  const validUntil = payment?.validUntil || student?.nextPaymentDate || '';
  const validitySpaced =
    formatKhmerValidityPeriodSpaced(validFrom, validUntil) || payment?.validityPeriod || '';

  const totalPaid = normalizePaymentRiels(payment?.amount, payment);
  const levelCode = String(payment?.level || student?.level || '').trim();
  const shiftCode = String(payment?.shift || student?.shift || '').trim();
  const [shiftLine1, shiftLine2] = formatShiftTwoLinesKh(shiftCode);
  const shiftFullKh = [shiftLine1, shiftLine2].filter(Boolean).join('');
  const courseName = String(item.courseName || payment?.courseName || levelCode || '').trim();
  const teacherShortCode = String(
    item.teacherShortCode || payment?.teacherShortCode || ''
  ).trim();
  const roomAndTeacher = String(item.roomAndTeacher || payment?.roomAndTeacher || '').trim();
  const nextPaymentKh = formatKhmerNextPaymentDate(validUntil);
  const payMethod = String(payment?.method || 'Cash').trim();
  const monthsPaid = Number(payment?.monthsPaid || 1);

  const phoneText = (schoolPhone || '').trim() || DEFAULT_RECEIPT_PHONE;
  const addressText = (schoolAddress || '').trim() || DEFAULT_RECEIPT_ADDRESS;
  const cashierText = (cashierName || '').trim() || DEFAULT_RECEIPT_CASHIER;

  return {
    bannerSrc,
    dateDash,
    receiptNo6,
    studentName,
    studentIdCode,
    shortGender,
    enrollDay,
    validitySpaced,
    totalPaid,
    levelCode,
    shiftCode,
    shiftLine1,
    shiftLine2,
    shiftFullKh,
    courseName,
    teacherShortCode,
    roomAndTeacher,
    nextPaymentKh,
    payMethod,
    monthsPaid,
    phoneText,
    addressText,
    cashierText,
  };
}

export default function OfficialReceiptCard(props: ReceiptCardSharedProps) {
  const {
    orientation = 'landscape',
    slotW: customSlotW,
    slotH: customSlotH,
    cashierSignatureUrl,
    showAmount = true,
    showSignature = true,
    prePrintedOnly = false,
    showCutRight = false,
    showCutBottom = false,
    fieldStyles,
    activeField,
    onSelectField,
  } = props;

  const d = extractReceiptDisplayData(props);
  const isPortrait = orientation === 'portrait';
  const slotW = customSlotW || (isPortrait ? '10.5cm' : '14.85cm');
  const slotH = customSlotH || (isPortrait ? '14.85cm' : '10.5cm');

  const thinBorder = '0.75pt solid #000000';
  const outerBorder = '0.9pt solid #000000';
  const nameFontSize =
    d.studentName.length > 22 ? '10.5pt' : d.studentName.length > 16 ? '11.8pt' : '13pt';

  const fp = (
    key: ReceiptFieldKey,
    defaults?: {
      defaultFontSize?: string;
      defaultFontFamily?: string;
      defaultFontWeight?: number | string;
      defaultColor?: string;
    }
  ) =>
    getReceiptFieldProps(fieldStyles, key, {
      ...defaults,
      activeField,
      onSelectField,
    });

  const metaTopField = fp('metaTop', { defaultFontSize: '9.4pt', defaultColor: '#000000' });
  const titleField = fp('title', {
    defaultFontFamily: "'Moul', 'Kantumruy Pro', serif",
    defaultFontSize: isPortrait ? '13pt' : '14.2pt',
    defaultColor: '#000000',
  });
  const dateField = fp('date', {
    defaultFontSize: '10pt',
    defaultFontWeight: 800,
    defaultColor: '#1e5aa8',
  });
  const receiptNoField = fp('receiptNo', {
    defaultFontSize: '11.6pt',
    defaultFontWeight: 800,
    defaultColor: '#b5392c',
  });
  const labelsField = fp('labels', { defaultColor: '#000000' });
  const studentNameField = fp('studentName', {
    defaultFontSize: nameFontSize,
    defaultFontWeight: 800,
    defaultColor: '#25438a',
  });
  const genderField = fp('gender', {
    defaultFontSize: isPortrait ? '10pt' : '11.4pt',
    defaultFontWeight: 800,
    defaultColor: '#000000',
  });
  const enrollDayField = fp('enrollDay', {
    defaultFontSize: isPortrait ? '10pt' : '11.4pt',
    defaultFontWeight: 800,
    defaultColor: '#000000',
  });
  const payForField = fp('payFor', {
    defaultFontSize: isPortrait ? '10.2pt' : '10.4pt',
    defaultFontWeight: 800,
    defaultColor: '#000000',
  });
  const totalAmountField = fp('totalAmount', {
    defaultFontSize: isPortrait ? '10.6pt' : '10.8pt',
    defaultFontWeight: 800,
    defaultColor: '#000000',
  });
  const courseField = fp('course', {
    defaultFontSize: isPortrait
      ? '9.2pt'
      : d.courseName.length > 22
        ? '8.6pt'
        : '9.6pt',
    defaultFontWeight: 800,
    defaultColor: '#000000',
  });
  const shiftField = fp('shift', {
    defaultFontSize: isPortrait ? '8.2pt' : '8.6pt',
    defaultFontWeight: 800,
    defaultColor: '#000000',
  });
  const nextPaymentField = fp('nextPayment', {
    defaultFontSize: isPortrait ? '10pt' : '10.6pt',
    defaultFontWeight: 800,
    defaultColor: '#9b3a24',
  });
  const footerNoteField = fp('footerNote', {
    defaultFontSize: isPortrait ? '6.6pt' : '7.15pt',
    defaultColor: '#000000',
  });
  const cashierField = fp('cashier', {
    defaultFontSize: '9.8pt',
    defaultFontWeight: 800,
    defaultColor: '#9b3a24',
  });

  return (
    <div
      className="official-receipt-slot"
      style={{
        width: slotW,
        height: slotH,
        boxSizing: 'border-box',
        padding: '2.5mm',
        background: '#ffffff',
        borderRight: showCutRight ? '0.45pt dashed #cbd5e1' : 'none',
        borderBottom: showCutBottom ? '0.45pt dashed #cbd5e1' : 'none',
        WebkitPrintColorAdjust: 'exact',
        printColorAdjust: 'exact',
      }}
    >
      <div
        style={{
          width: '100%',
          height: '100%',
          boxSizing: 'border-box',
          border: prePrintedOnly ? '0.9pt solid transparent' : outerBorder,
          borderRadius: '9px',
          padding: isPortrait ? '3.2mm 3.4mm 2.8mm' : '2.2mm 3.4mm 2mm',
          position: 'relative',
          overflow: 'hidden',
          background: '#ffffff',
          color: '#000000',
          fontFamily: "'Kantumruy Pro', 'Battambang', sans-serif",
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
        }}
      >
        {/* Center School Emblem Watermark (Hidden when printing onto pre-printed stationery) */}
        {!prePrintedOnly && (
          <img
            src="/logo.png"
            alt=""
            aria-hidden="true"
            style={{
              position: 'absolute',
              left: '50%',
              top: isPortrait ? '51%' : '54%',
              transform: 'translate(-50%, -50%)',
              width: isPortrait ? '5.4cm' : '5.2cm',
              height: isPortrait ? '5.4cm' : '5.2cm',
              objectFit: 'contain',
              opacity: 0.13,
              pointerEvents: 'none',
              zIndex: 0,
              userSelect: 'none',
            }}
          />
        )}

        {/* Top-Right Teacher Short Code + Level + Shift */}
        <div
          {...metaTopField.interactiveProps}
          style={{
            position: 'absolute',
            top: '2.8mm',
            right: '3.8mm',
            zIndex: 2,
            textAlign: 'right',
            lineHeight: 1.25,
            whiteSpace: 'nowrap',
            ...metaTopField.style,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'flex-end', gap: '3.5mm' }}>
            {d.teacherShortCode && (
              <span
                style={{
                  fontSize: scaleFieldFontPt(fieldStyles, 'metaTop', 0.94, '8.8pt'),
                  fontWeight: metaTopField.cfg?.fontWeight ? Number(metaTopField.cfg.fontWeight) : 700,
                  color: metaTopField.cfg?.color || '#000000',
                  letterSpacing: '0.02em',
                }}
              >
                {d.teacherShortCode}
              </span>
            )}
            <span
              style={{
                fontSize: scaleFieldFontPt(fieldStyles, 'metaTop', 1, '9.4pt'),
                fontWeight: metaTopField.cfg?.fontWeight ? Number(metaTopField.cfg.fontWeight) : 800,
                color: metaTopField.cfg?.color || '#000000',
                minWidth: '7mm',
                display: 'inline-block',
              }}
            >
              {d.levelCode}
            </span>
          </div>
          {d.shiftCode && (
            <div
              style={{
                fontSize: scaleFieldFontPt(fieldStyles, 'metaTop', 1, '9.4pt'),
                fontWeight: metaTopField.cfg?.fontWeight ? Number(metaTopField.cfg.fontWeight) : 800,
                color: metaTopField.cfg?.color || '#000000',
                marginTop: '0.6mm',
              }}
            >
              {d.shiftCode}
            </div>
          )}
        </div>

        {/* Header Banner + Title (visibility:hidden preserves exact mm coordinates in prePrintedOnly mode) */}
        <div style={{ position: 'relative', zIndex: 1 }}>
          <div
            data-print-section="template"
            title="ចុចដើម្បីប្ដូរស្តាយ៍វិក្កយបត្រ និងទំហំក្រដាស"
            style={{
              display: 'flex',
              justifyContent: 'center',
              paddingRight: isPortrait ? '1.3cm' : '1.9cm',
              visibility: prePrintedOnly ? 'hidden' : 'visible',
            }}
          >
            <img
              src={d.bannerSrc}
              alt="Brainstorm International School"
              onError={(e) => {
                const img = e.currentTarget as HTMLImageElement;
                if (!img.dataset.fallbackUsed) {
                  img.dataset.fallbackUsed = '1';
                  img.src = '/bsis_receipt_banner.png';
                }
              }}
              style={{
                height: isPortrait ? '1.45cm' : '1.78cm',
                maxWidth: isPortrait ? '7.8cm' : '10.2cm',
                objectFit: 'contain',
                display: 'block',
              }}
            />
          </div>

          <div
            {...titleField.interactiveProps}
            style={{
              textAlign: 'center',
              marginTop: isPortrait ? '1.2mm' : '0.2mm',
              visibility: prePrintedOnly ? 'hidden' : 'visible',
              ...(titleField.cfg?.fontFamily ? { fontFamily: titleField.cfg.fontFamily } : {}),
            }}
          >
            <div
              data-print-heading="true"
              data-notice-var-font={titleField.cfg?.fontFamily ? 'true' : undefined}
              data-print-no-scale={titleField.cfg?.fontSizePt ? 'true' : undefined}
              style={{
                fontFamily: titleField.cfg?.fontFamily || "'Moul', 'Kantumruy Pro', serif",
                fontSize: scaleFieldFontPt(fieldStyles, 'title', 1, isPortrait ? '13pt' : '14.2pt'),
                fontWeight: titleField.cfg?.fontWeight ? Number(titleField.cfg.fontWeight) : undefined,
                color: titleField.cfg?.color || '#000000',
                lineHeight: 1.32,
                whiteSpace: 'nowrap',
              }}
            >
              បង្កាន់ដៃទទួលប្រាក់
            </div>
            <div
              data-print-heading="true"
              data-notice-var-font={titleField.cfg?.fontFamily ? 'true' : undefined}
              data-print-no-scale={titleField.cfg?.fontSizePt ? 'true' : undefined}
              style={{
                fontFamily: titleField.cfg?.fontFamily || "'Inter', 'Roboto', sans-serif",
                fontWeight: titleField.cfg?.fontWeight ? Number(titleField.cfg.fontWeight) : 900,
                fontSize: scaleFieldFontPt(fieldStyles, 'title', 0.9, isPortrait ? '11.8pt' : '12.8pt'),
                color: titleField.cfg?.color || '#000000',
                letterSpacing: '0.04em',
                lineHeight: 1.05,
                marginTop: '-0.8mm',
              }}
            >
              RECEIPT
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'baseline',
              marginTop: isPortrait ? '1.2mm' : '-2.4mm',
              padding: '0 0.6mm',
              whiteSpace: 'nowrap',
            }}
          >
            <div
              {...dateField.interactiveProps}
              style={{
                ...(dateField.cfg?.fontFamily ? { fontFamily: dateField.cfg.fontFamily } : {}),
              }}
            >
              <span
                style={{
                  fontSize: scaleFieldFontPt(fieldStyles, 'date', 0.96, '9.6pt'),
                  fontWeight: 600,
                  color: '#000000',
                }}
              >
                Date:
              </span>
              <span
                style={{
                  fontStyle: 'italic',
                  marginLeft: '3.2mm',
                  ...dateField.style,
                }}
              >
                {d.dateDash}
              </span>
            </div>
            <div
              {...receiptNoField.interactiveProps}
              style={{
                ...(receiptNoField.cfg?.fontFamily ? { fontFamily: receiptNoField.cfg.fontFamily } : {}),
              }}
            >
              <span
                style={{
                  fontSize: scaleFieldFontPt(fieldStyles, 'receiptNo', 0.85, '9.8pt'),
                  fontWeight: 700,
                  color: '#000000',
                }}
              >
                № :
              </span>
              <span
                style={{
                  letterSpacing: '0.04em',
                  marginLeft: '2mm',
                  ...receiptNoField.style,
                }}
              >
                {d.receiptNo6}
              </span>
            </div>
          </div>
        </div>

        {/* Form Body — Landscape (Full Original Proportions) vs Portrait */}
        {!isPortrait ? (
          <div
            style={{
              position: 'relative',
              zIndex: 1,
              display: 'flex',
              flexDirection: 'column',
              gap: '1.9mm',
              marginTop: '0.6mm',
            }}
          >
            {/* Row 1: Name | Gender | Enroll Day */}
            <div style={{ display: 'flex', alignItems: 'stretch', gap: '1.5mm' }}>
              <div
                {...labelsField.interactiveProps}
                style={{
                  width: '2.5cm',
                  flexShrink: 0,
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'center',
                  lineHeight: 1.12,
                  whiteSpace: 'nowrap',
                  ...(labelsField.cfg?.fontFamily ? { fontFamily: labelsField.cfg.fontFamily } : {}),
                }}
              >
                <span
                  style={{
                    fontSize: scaleFieldFontPt(fieldStyles, 'labels', 1.05, '10pt'),
                    fontWeight: labelsField.cfg?.fontWeight ? Number(labelsField.cfg.fontWeight) : 700,
                    color: labelsField.cfg?.color || '#000000',
                    letterSpacing: '-0.015em',
                  }}
                >
                  ឈ្មោះសិស្ស
                </span>
                <span
                  style={{
                    fontSize: scaleFieldFontPt(fieldStyles, 'labels', 0.8, '7.6pt'),
                    fontWeight: labelsField.cfg?.fontWeight ? Number(labelsField.cfg.fontWeight) : 600,
                    color: labelsField.cfg?.color || '#000000',
                  }}
                >
                  Student&apos;s Name
                </span>
              </div>
              <div
                {...studentNameField.interactiveProps}
                style={{
                  flex: 1,
                  minWidth: 0,
                  height: '8.6mm',
                  border: thinBorder,
                  background: 'rgba(255, 255, 255, 0.45)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: '0 1.6mm',
                  ...(studentNameField.cfg?.fontFamily ? { fontFamily: studentNameField.cfg.fontFamily } : {}),
                }}
              >
                <span
                  style={{
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    ...studentNameField.style,
                  }}
                >
                  {d.studentName}
                </span>
              </div>

              <div
                {...labelsField.interactiveProps}
                style={{
                  flexShrink: 0,
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'center',
                  lineHeight: 1.12,
                  whiteSpace: 'nowrap',
                  ...(labelsField.cfg?.fontFamily ? { fontFamily: labelsField.cfg.fontFamily } : {}),
                }}
              >
                <span
                  style={{
                    fontSize: scaleFieldFontPt(fieldStyles, 'labels', 0.99, '9.4pt'),
                    fontWeight: labelsField.cfg?.fontWeight ? Number(labelsField.cfg.fontWeight) : 700,
                    color: labelsField.cfg?.color || '#000000',
                  }}
                >
                  ភេទ
                </span>
                <span
                  style={{
                    fontSize: scaleFieldFontPt(fieldStyles, 'labels', 0.78, '7.4pt'),
                    fontWeight: labelsField.cfg?.fontWeight ? Number(labelsField.cfg.fontWeight) : 600,
                    color: labelsField.cfg?.color || '#000000',
                  }}
                >
                  Gender
                </span>
              </div>
              <div
                {...genderField.interactiveProps}
                style={{
                  width: '1.04cm',
                  height: '8.6mm',
                  flexShrink: 0,
                  border: thinBorder,
                  background: 'rgba(255, 255, 255, 0.45)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  whiteSpace: 'nowrap',
                  ...genderField.style,
                }}
              >
                {d.shortGender}
              </div>

              <div
                {...labelsField.interactiveProps}
                style={{
                  flexShrink: 0,
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'center',
                  lineHeight: 1.12,
                  whiteSpace: 'nowrap',
                  ...(labelsField.cfg?.fontFamily ? { fontFamily: labelsField.cfg.fontFamily } : {}),
                }}
              >
                <span
                  style={{
                    fontSize: scaleFieldFontPt(fieldStyles, 'labels', 0.95, '9pt'),
                    fontWeight: labelsField.cfg?.fontWeight ? Number(labelsField.cfg.fontWeight) : 700,
                    color: labelsField.cfg?.color || '#000000',
                    letterSpacing: '-0.02em',
                  }}
                >
                  ចូលរៀនថ្ងៃទី
                </span>
                <span
                  style={{
                    fontSize: scaleFieldFontPt(fieldStyles, 'labels', 0.78, '7.4pt'),
                    fontWeight: labelsField.cfg?.fontWeight ? Number(labelsField.cfg.fontWeight) : 600,
                    color: labelsField.cfg?.color || '#000000',
                  }}
                >
                  Enroll Date
                </span>
              </div>
              <div
                {...enrollDayField.interactiveProps}
                style={{
                  width: '1.04cm',
                  height: '8.6mm',
                  flexShrink: 0,
                  border: thinBorder,
                  background: 'rgba(255, 255, 255, 0.45)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  whiteSpace: 'nowrap',
                  ...enrollDayField.style,
                }}
              >
                {d.enrollDay}
              </div>
            </div>

            {/* Row 2: Pay For | Total Amount */}
            <div style={{ display: 'flex', alignItems: 'stretch', gap: '1.5mm' }}>
              <div
                {...labelsField.interactiveProps}
                style={{
                  width: '2.5cm',
                  flexShrink: 0,
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'center',
                  lineHeight: 1.12,
                  whiteSpace: 'nowrap',
                  ...(labelsField.cfg?.fontFamily ? { fontFamily: labelsField.cfg.fontFamily } : {}),
                }}
              >
                <span
                  style={{
                    fontSize: scaleFieldFontPt(fieldStyles, 'labels', 0.99, '9.4pt'),
                    fontWeight: labelsField.cfg?.fontWeight ? Number(labelsField.cfg.fontWeight) : 700,
                    color: labelsField.cfg?.color || '#000000',
                    letterSpacing: '-0.02em',
                  }}
                >
                  បង់ប្រាក់សម្រាប់
                </span>
                <span
                  style={{
                    fontSize: scaleFieldFontPt(fieldStyles, 'labels', 0.8, '7.6pt'),
                    fontWeight: labelsField.cfg?.fontWeight ? Number(labelsField.cfg.fontWeight) : 600,
                    color: labelsField.cfg?.color || '#000000',
                  }}
                >
                  Pay for
                </span>
              </div>
              <div
                {...payForField.interactiveProps}
                style={{
                  flex: 1,
                  minWidth: 0,
                  height: '8.5mm',
                  border: thinBorder,
                  background: 'rgba(255, 255, 255, 0.45)',
                  display: 'flex',
                  alignItems: 'stretch',
                  ...(payForField.cfg?.fontFamily ? { fontFamily: payForField.cfg.fontFamily } : {}),
                }}
              >
                <div
                  style={{
                    flex: 1,
                    minWidth: 0,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    padding: '0 1.2mm',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    ...payForField.style,
                  }}
                >
                  {d.validitySpaced}
                </div>
                <div
                  style={{
                    width: '1.18cm',
                    flexShrink: 0,
                    borderLeft: thinBorder,
                    background: 'rgba(241, 245, 249, 0.7)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: scaleFieldFontPt(fieldStyles, 'payFor', 0.86, '9pt'),
                    fontWeight: payForField.cfg?.fontWeight ? Number(payForField.cfg.fontWeight) : 800,
                    color: payForField.cfg?.color || '#1e40af',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {d.monthsPaid} ខែ
                </div>
              </div>

              <div
                {...labelsField.interactiveProps}
                style={{
                  width: '2.85cm',
                  flexShrink: 0,
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'center',
                  lineHeight: 1.12,
                  paddingLeft: '0.6mm',
                  whiteSpace: 'nowrap',
                  ...(labelsField.cfg?.fontFamily ? { fontFamily: labelsField.cfg.fontFamily } : {}),
                }}
              >
                <span
                  style={{
                    fontSize: scaleFieldFontPt(fieldStyles, 'labels', 1, '9.5pt'),
                    fontWeight: labelsField.cfg?.fontWeight ? Number(labelsField.cfg.fontWeight) : 700,
                    color: labelsField.cfg?.color || '#000000',
                    letterSpacing: '-0.02em',
                  }}
                >
                  សរុបទឹកប្រាក់
                </span>
                <span
                  style={{
                    fontSize: scaleFieldFontPt(fieldStyles, 'labels', 0.8, '7.6pt'),
                    fontWeight: labelsField.cfg?.fontWeight ? Number(labelsField.cfg.fontWeight) : 600,
                    color: labelsField.cfg?.color || '#000000',
                  }}
                >
                  Total Amount
                </span>
              </div>
              <div
                {...totalAmountField.interactiveProps}
                style={{
                  width: '3.45cm',
                  height: '8.5mm',
                  flexShrink: 0,
                  border: thinBorder,
                  background: '#c4cdd9',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: '0 1.2mm',
                  whiteSpace: 'nowrap',
                  ...totalAmountField.style,
                }}
              >
                {showAmount && d.totalPaid > 0 ? formatRiels(d.totalPaid) : ''}
              </div>
            </div>

            {/* Row 3: Course + Shift Split | Next Payment */}
            <div style={{ display: 'flex', alignItems: 'stretch', gap: '1.5mm' }}>
              <div
                {...labelsField.interactiveProps}
                style={{
                  width: '1.7cm',
                  flexShrink: 0,
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'center',
                  lineHeight: 1.12,
                  whiteSpace: 'nowrap',
                  ...(labelsField.cfg?.fontFamily ? { fontFamily: labelsField.cfg.fontFamily } : {}),
                }}
              >
                <span
                  style={{
                    fontSize: scaleFieldFontPt(fieldStyles, 'labels', 1, '9.5pt'),
                    fontWeight: labelsField.cfg?.fontWeight ? Number(labelsField.cfg.fontWeight) : 700,
                    color: labelsField.cfg?.color || '#000000',
                    letterSpacing: '-0.015em',
                  }}
                >
                  វគ្គសិក្សា
                </span>
                <span
                  style={{
                    fontSize: scaleFieldFontPt(fieldStyles, 'labels', 0.8, '7.6pt'),
                    fontWeight: labelsField.cfg?.fontWeight ? Number(labelsField.cfg.fontWeight) : 600,
                    color: labelsField.cfg?.color || '#000000',
                  }}
                >
                  Course
                </span>
              </div>

              <div
                style={{
                  flex: 1,
                  minWidth: 0,
                  minHeight: '9mm',
                  border: thinBorder,
                  background: 'rgba(255, 255, 255, 0.45)',
                  display: 'flex',
                  alignItems: 'stretch',
                }}
              >
                <div
                  {...courseField.interactiveProps}
                  style={{
                    flex: 1,
                    minWidth: 0,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    textAlign: 'center',
                    padding: '0.4mm 1.4mm',
                    lineHeight: 1.14,
                    ...courseField.style,
                  }}
                >
                  {d.courseName}
                </div>
                <div
                  {...shiftField.interactiveProps}
                  style={{
                    width: '1.2cm',
                    flexShrink: 0,
                    borderLeft: thinBorder,
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    textAlign: 'center',
                    lineHeight: 1.1,
                    whiteSpace: 'nowrap',
                    ...shiftField.style,
                  }}
                >
                  <span>{d.shiftLine1}</span>
                  {d.shiftLine2 && <span>{d.shiftLine2}</span>}
                </div>
              </div>

              <div
                {...labelsField.interactiveProps}
                style={{
                  width: '2.85cm',
                  flexShrink: 0,
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'center',
                  lineHeight: 1.12,
                  paddingLeft: '0.6mm',
                  whiteSpace: 'nowrap',
                  ...(labelsField.cfg?.fontFamily ? { fontFamily: labelsField.cfg.fontFamily } : {}),
                }}
              >
                <span
                  style={{
                    fontSize: scaleFieldFontPt(fieldStyles, 'labels', 0.95, '9pt'),
                    fontWeight: labelsField.cfg?.fontWeight ? Number(labelsField.cfg.fontWeight) : 700,
                    color: labelsField.cfg?.color || '#000000',
                    letterSpacing: '-0.025em',
                  }}
                >
                  ថ្ងៃបង់ប្រាក់បន្ទាប់
                </span>
                <span
                  style={{
                    fontSize: scaleFieldFontPt(fieldStyles, 'labels', 0.8, '7.6pt'),
                    fontWeight: labelsField.cfg?.fontWeight ? Number(labelsField.cfg.fontWeight) : 600,
                    color: labelsField.cfg?.color || '#000000',
                  }}
                >
                  Next Payment
                </span>
              </div>
              <div
                {...nextPaymentField.interactiveProps}
                style={{
                  width: '3.45cm',
                  minHeight: '9mm',
                  flexShrink: 0,
                  border: thinBorder,
                  background: '#ecd3c6',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: '0 1mm',
                  whiteSpace: 'nowrap',
                  ...nextPaymentField.style,
                }}
              >
                {d.nextPaymentKh}
              </div>
            </div>
          </div>
        ) : (
          /* Portrait Classic Form Layout (10.5cm × 14.85cm) */
          <div
            style={{
              position: 'relative',
              zIndex: 1,
              display: 'flex',
              flexDirection: 'column',
              gap: '2.6mm',
              marginTop: '1.5mm',
            }}
          >
            {/* Name Row */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '1.8mm' }}>
              <div
                {...labelsField.interactiveProps}
                style={{
                  width: '2.5cm',
                  flexShrink: 0,
                  lineHeight: 1.14,
                  whiteSpace: 'nowrap',
                  ...(labelsField.cfg?.fontFamily ? { fontFamily: labelsField.cfg.fontFamily } : {}),
                }}
              >
                <div
                  style={{
                    fontSize: scaleFieldFontPt(fieldStyles, 'labels', 0.99, '9.4pt'),
                    fontWeight: labelsField.cfg?.fontWeight ? Number(labelsField.cfg.fontWeight) : 700,
                    color: labelsField.cfg?.color || '#000000',
                  }}
                >
                  ឈ្មោះសិស្ស
                </div>
                <div
                  style={{
                    fontSize: scaleFieldFontPt(fieldStyles, 'labels', 0.76, '7.2pt'),
                    fontWeight: labelsField.cfg?.fontWeight ? Number(labelsField.cfg.fontWeight) : 600,
                    color: labelsField.cfg?.color || '#000000',
                  }}
                >
                  Student&apos;s Name
                </div>
              </div>
              <div
                {...studentNameField.interactiveProps}
                style={{
                  flex: 1,
                  height: '8.6mm',
                  border: thinBorder,
                  background: 'rgba(255,255,255,0.52)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: '0 1.6mm',
                  ...(studentNameField.cfg?.fontFamily ? { fontFamily: studentNameField.cfg.fontFamily } : {}),
                }}
              >
                <span style={{ whiteSpace: 'nowrap', ...studentNameField.style }}>
                  {d.studentName}
                </span>
              </div>
            </div>

            {/* Gender + Enroll Day Row */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '1.8mm' }}>
              <div
                {...labelsField.interactiveProps}
                style={{
                  width: '2.5cm',
                  flexShrink: 0,
                  lineHeight: 1.14,
                  whiteSpace: 'nowrap',
                  ...(labelsField.cfg?.fontFamily ? { fontFamily: labelsField.cfg.fontFamily } : {}),
                }}
              >
                <div
                  style={{
                    fontSize: scaleFieldFontPt(fieldStyles, 'labels', 0.95, '9pt'),
                    fontWeight: labelsField.cfg?.fontWeight ? Number(labelsField.cfg.fontWeight) : 700,
                    color: labelsField.cfg?.color || '#000000',
                  }}
                >
                  ភេទ / ចូលរៀន
                </div>
                <div
                  style={{
                    fontSize: scaleFieldFontPt(fieldStyles, 'labels', 0.74, '7pt'),
                    fontWeight: labelsField.cfg?.fontWeight ? Number(labelsField.cfg.fontWeight) : 600,
                    color: labelsField.cfg?.color || '#000000',
                  }}
                >
                  Gender / Enroll
                </div>
              </div>
              <div style={{ flex: 1, display: 'flex', alignItems: 'center', gap: '1.8mm' }}>
                <div
                  {...genderField.interactiveProps}
                  style={{
                    flex: 1,
                    height: '8.2mm',
                    border: thinBorder,
                    background: 'rgba(255,255,255,0.52)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    whiteSpace: 'nowrap',
                    ...genderField.style,
                  }}
                >
                  ភេទ៖ {d.shortGender || '-'}
                </div>
                <div
                  {...enrollDayField.interactiveProps}
                  style={{
                    flex: 1,
                    height: '8.2mm',
                    border: thinBorder,
                    background: 'rgba(255,255,255,0.52)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    whiteSpace: 'nowrap',
                    ...enrollDayField.style,
                  }}
                >
                  ថ្ងៃទី {d.enrollDay || '-'}
                </div>
              </div>
            </div>

            {/* Pay For Row */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '1.8mm' }}>
              <div
                {...labelsField.interactiveProps}
                style={{
                  width: '2.5cm',
                  flexShrink: 0,
                  lineHeight: 1.14,
                  whiteSpace: 'nowrap',
                  ...(labelsField.cfg?.fontFamily ? { fontFamily: labelsField.cfg.fontFamily } : {}),
                }}
              >
                <div
                  style={{
                    fontSize: scaleFieldFontPt(fieldStyles, 'labels', 0.95, '9pt'),
                    fontWeight: labelsField.cfg?.fontWeight ? Number(labelsField.cfg.fontWeight) : 700,
                    color: labelsField.cfg?.color || '#000000',
                    letterSpacing: '-0.02em',
                  }}
                >
                  បង់ប្រាក់សម្រាប់
                </div>
                <div
                  style={{
                    fontSize: scaleFieldFontPt(fieldStyles, 'labels', 0.76, '7.2pt'),
                    fontWeight: labelsField.cfg?.fontWeight ? Number(labelsField.cfg.fontWeight) : 600,
                    color: labelsField.cfg?.color || '#000000',
                  }}
                >
                  Pay for
                </div>
              </div>
              <div
                {...payForField.interactiveProps}
                style={{
                  flex: 1,
                  height: '8.4mm',
                  border: thinBorder,
                  background: 'rgba(255,255,255,0.52)',
                  display: 'flex',
                  alignItems: 'stretch',
                  ...(payForField.cfg?.fontFamily ? { fontFamily: payForField.cfg.fontFamily } : {}),
                }}
              >
                <div
                  style={{
                    flex: 1,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    padding: '0 1.2mm',
                    whiteSpace: 'nowrap',
                    ...payForField.style,
                  }}
                >
                  {d.validitySpaced}
                </div>
                <div
                  style={{
                    width: '1.3cm',
                    flexShrink: 0,
                    borderLeft: thinBorder,
                    background: 'rgba(241, 245, 249, 0.7)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: scaleFieldFontPt(fieldStyles, 'payFor', 0.88, '9pt'),
                    fontWeight: payForField.cfg?.fontWeight ? Number(payForField.cfg.fontWeight) : 800,
                    color: payForField.cfg?.color || '#1e40af',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {d.monthsPaid} ខែ
                </div>
              </div>
            </div>

            {/* Course + Shift Row */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '1.8mm' }}>
              <div
                {...labelsField.interactiveProps}
                style={{
                  width: '2.5cm',
                  flexShrink: 0,
                  lineHeight: 1.14,
                  whiteSpace: 'nowrap',
                  ...(labelsField.cfg?.fontFamily ? { fontFamily: labelsField.cfg.fontFamily } : {}),
                }}
              >
                <div
                  style={{
                    fontSize: scaleFieldFontPt(fieldStyles, 'labels', 0.99, '9.4pt'),
                    fontWeight: labelsField.cfg?.fontWeight ? Number(labelsField.cfg.fontWeight) : 700,
                    color: labelsField.cfg?.color || '#000000',
                  }}
                >
                  វគ្គសិក្សា
                </div>
                <div
                  style={{
                    fontSize: scaleFieldFontPt(fieldStyles, 'labels', 0.76, '7.2pt'),
                    fontWeight: labelsField.cfg?.fontWeight ? Number(labelsField.cfg.fontWeight) : 600,
                    color: labelsField.cfg?.color || '#000000',
                  }}
                >
                  Course
                </div>
              </div>
              <div
                style={{
                  flex: 1,
                  minHeight: '8.8mm',
                  border: thinBorder,
                  background: 'rgba(255,255,255,0.52)',
                  display: 'flex',
                  alignItems: 'stretch',
                }}
              >
                <div
                  {...courseField.interactiveProps}
                  style={{
                    flex: 1,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    textAlign: 'center',
                    padding: '0.4mm 1.2mm',
                    lineHeight: 1.15,
                    ...courseField.style,
                  }}
                >
                  {d.courseName}
                </div>
                <div
                  {...shiftField.interactiveProps}
                  style={{
                    width: '1.3cm',
                    flexShrink: 0,
                    borderLeft: thinBorder,
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    lineHeight: 1.1,
                    whiteSpace: 'nowrap',
                    ...shiftField.style,
                  }}
                >
                  <span>{d.shiftLine1}</span>
                  {d.shiftLine2 && <span>{d.shiftLine2}</span>}
                </div>
              </div>
            </div>

            {/* Total Amount + Next Payment Dual Boxes */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '2mm', marginTop: '0.8mm' }}>
              <div>
                <div
                  {...labelsField.interactiveProps}
                  style={{
                    fontSize: scaleFieldFontPt(fieldStyles, 'labels', 0.86, '8.2pt'),
                    fontWeight: labelsField.cfg?.fontWeight ? Number(labelsField.cfg.fontWeight) : 700,
                    color: labelsField.cfg?.color || '#000000',
                    marginBottom: '0.8mm',
                    whiteSpace: 'nowrap',
                    ...(labelsField.cfg?.fontFamily ? { fontFamily: labelsField.cfg.fontFamily } : {}),
                  }}
                >
                  សរុបទឹកប្រាក់ / Total
                </div>
                <div
                  {...totalAmountField.interactiveProps}
                  style={{
                    height: '9mm',
                    border: thinBorder,
                    background: '#c4cdd9',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    whiteSpace: 'nowrap',
                    ...totalAmountField.style,
                  }}
                >
                  {showAmount && d.totalPaid > 0 ? formatRiels(d.totalPaid) : ''}
                </div>
              </div>
              <div>
                <div
                  {...labelsField.interactiveProps}
                  style={{
                    fontSize: scaleFieldFontPt(fieldStyles, 'labels', 0.86, '8.2pt'),
                    fontWeight: labelsField.cfg?.fontWeight ? Number(labelsField.cfg.fontWeight) : 700,
                    color: labelsField.cfg?.color || '#000000',
                    marginBottom: '0.8mm',
                    whiteSpace: 'nowrap',
                    ...(labelsField.cfg?.fontFamily ? { fontFamily: labelsField.cfg.fontFamily } : {}),
                  }}
                >
                  ថ្ងៃបង់បន្ទាប់ / Next
                </div>
                <div
                  {...nextPaymentField.interactiveProps}
                  style={{
                    height: '9mm',
                    border: thinBorder,
                    background: '#ecd3c6',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    whiteSpace: 'nowrap',
                    ...nextPaymentField.style,
                  }}
                >
                  {d.nextPaymentKh}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Footer: visibility:hidden preserves exact mm spacing when prePrintedOnly is enabled */}
        <div
          style={{
            position: 'relative',
            zIndex: 1,
            display: 'flex',
            flexDirection: isPortrait ? 'column' : 'row',
            alignItems: isPortrait ? 'stretch' : 'flex-end',
            justifyContent: 'space-between',
            gap: isPortrait ? '2.2mm' : '1.8mm',
            marginTop: '1mm',
            visibility: prePrintedOnly ? 'hidden' : 'visible',
          }}
        >
          <div
            {...footerNoteField.interactiveProps}
            style={{
              flex: 1,
              minWidth: 0,
              lineHeight: 1.44,
              letterSpacing: '-0.02em',
              ...footerNoteField.style,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: '1.2mm' }}>
              <span
                style={{
                  fontWeight: 800,
                  fontSize: scaleFieldFontPt(fieldStyles, 'footerNote', 1.15, isPortrait ? '7.6pt' : '8.5pt'),
                  textDecoration: 'underline',
                  whiteSpace: 'nowrap',
                  flexShrink: 0,
                }}
              >
                បញ្ជាក់ :
              </span>
              <div>
                <div style={{ whiteSpace: 'nowrap' }}>
                  ទឹកប្រាក់ដែលបានបង់រួចហើយ មិនអាចដកវិញ ឬផ្ទេរទៅអ្នកផ្សេង បានឡើយ ។
                </div>
                <div style={{ whiteSpace: 'nowrap' }}>
                  ការបង់ប្រាក់បន្ទាប់ ត្រូវបង់មុនថ្ងៃផុតកំណត់ យ៉ាងហោចណាស់ រយៈពេល ៣ថ្ងៃ។
                </div>
                <div style={{ whiteSpace: 'nowrap' }}>
                  ការយឺតយ៉ាវក្នុងការបង់ប្រាក់ នឹងត្រូវផាកពិន័យ ។
                </div>
              </div>
            </div>

            <div style={{ marginTop: '0.8mm', paddingLeft: isPortrait ? '0' : '1.18cm' }}>
              <div style={{ whiteSpace: 'nowrap' }}>
                <span
                  style={{
                    fontWeight: 800,
                    fontSize: scaleFieldFontPt(fieldStyles, 'footerNote', 1.08, isPortrait ? '7.2pt' : '7.8pt'),
                    textDecoration: 'underline',
                  }}
                >
                  ទំនាក់ទំនង
                </span>
                <span> : TEL/តេលេក្រាម៖ {d.phoneText}</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.8mm' }}>
                <span
                  style={{
                    fontWeight: 800,
                    fontSize: scaleFieldFontPt(fieldStyles, 'footerNote', 1.08, isPortrait ? '7.2pt' : '7.8pt'),
                    textDecoration: 'underline',
                    whiteSpace: 'nowrap',
                  }}
                >
                  អាសយដ្ឋាន
                </span>
                <span>:</span>
                <span style={{ whiteSpace: 'pre-line' }}>{d.addressText}</span>
              </div>
            </div>
          </div>

          <div
            {...cashierField.interactiveProps}
            style={{
              width: isPortrait ? '4cm' : '3.65cm',
              marginLeft: isPortrait ? 'auto' : 0,
              flexShrink: 0,
              textAlign: 'center',
              ...(cashierField.cfg?.fontFamily ? { fontFamily: cashierField.cfg.fontFamily } : {}),
            }}
          >
            <div
              style={{
                fontWeight: cashierField.cfg?.fontWeight ? Number(cashierField.cfg.fontWeight) : 800,
                fontSize: scaleFieldFontPt(fieldStyles, 'cashier', 0.96, '9.4pt'),
                color: '#000000',
                marginBottom: '0.8mm',
                whiteSpace: 'nowrap',
              }}
            >
              អ្នកទទួលប្រាក់
            </div>
            <div
              style={{
                height: isPortrait ? '1.85cm' : '1.78cm',
                border: thinBorder,
                borderRadius: '8px',
                background: 'rgba(241, 245, 249, 0.52)',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'flex-end',
                alignItems: 'center',
                padding: '0.8mm 1.2mm 1.2mm',
                position: 'relative',
              }}
            >
              {showSignature && (
                <div style={{ width: '100%', marginBottom: '-0.8mm' }}>
                  <ReceiptSignature
                    signatureUrl={cashierSignatureUrl}
                    height={isPortrait ? '10.2mm' : '9.8mm'}
                  />
                </div>
              )}
              <span
                style={{
                  whiteSpace: 'nowrap',
                  ...cashierField.style,
                }}
              >
                {d.cashierText}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

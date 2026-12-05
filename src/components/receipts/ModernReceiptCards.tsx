"use client";

import React from 'react';
import { formatRiels } from '@/utils/paymentBilling';
import {
  extractReceiptDisplayData,
  getReceiptFieldProps,
  ReceiptCardSharedProps,
  ReceiptFieldKey,
  ReceiptTemplateId,
  scaleFieldFontPt,
} from '../OfficialReceiptCard';
import ReceiptSignature from './ReceiptSignature';

export const RECEIPT_TEMPLATE_OPTIONS: {
  id: ReceiptTemplateId;
  label: string;
  shortLabel: string;
  accent: string;
}[] = [
  { id: 'classic', label: 'គំរូដើម (BSIS Classic)', shortLabel: 'ដើម BSIS', accent: '#334155' },
  { id: 'modern_navy', label: 'ទំនើប ១ (Navy Gold)', shortLabel: 'Navy Gold', accent: '#1e3a8a' },
  { id: 'modern_teal', label: 'ទំនើប ២ (Teal Minimal)', shortLabel: 'Teal Minimal', accent: '#0d9488' },
  { id: 'modern_royal', label: 'ទំនើប ៣ (Royal Frame)', shortLabel: 'Royal Frame', accent: '#2563eb' },
];

/* =========================================================================
 * STYLE 2: MODERN NAVY GOLD (Executive School Receipt — Landscape & Portrait)
 * ========================================================================= */
export function ModernNavyReceiptCard(props: ReceiptCardSharedProps) {
  const {
    orientation = 'landscape',
    slotW: customSlotW,
    slotH: customSlotH,
    cashierSignatureUrl,
    showAmount = true,
    showSignature = true,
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
  const nameSize = d.studentName.length > 20 ? '10.2pt' : d.studentName.length > 15 ? '11.2pt' : '12.2pt';
  const courseSize = d.courseName.length > 22 ? '8.6pt' : '9.6pt';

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

  const metaTopField = fp('metaTop', { defaultFontSize: '7.2pt', defaultFontWeight: 700, defaultColor: 'rgba(255,255,255,0.9)' });
  const titleField = fp('title', { defaultFontSize: isPortrait ? '8pt' : '8.8pt', defaultFontWeight: 800, defaultColor: '#fde047' });
  const receiptNoField = fp('receiptNo', { defaultFontSize: '9.6pt', defaultFontWeight: 900, defaultColor: '#b91c1c' });
  const dateField = fp('date', { defaultFontSize: '7.8pt', defaultFontWeight: 600, defaultColor: '#e2e8f0' });
  const labelsField = fp('labels', { defaultFontSize: '7.1pt', defaultFontWeight: 700, defaultColor: '#000000' });
  const studentNameField = fp('studentName', { defaultFontSize: nameSize, defaultFontWeight: 800, defaultColor: '#1e3a8a' });
  const genderField = fp('gender', { defaultFontSize: '9.6pt', defaultFontWeight: 800, defaultColor: '#000000' });
  const enrollDayField = fp('enrollDay', { defaultFontSize: '9.6pt', defaultFontWeight: 800, defaultColor: '#000000' });
  const shiftField = fp('shift', { defaultFontSize: '9.4pt', defaultFontWeight: 800, defaultColor: '#000000' });
  const courseField = fp('course', { defaultFontSize: courseSize, defaultFontWeight: 800, defaultColor: '#000000' });
  const payForField = fp('payFor', { defaultFontSize: '9.8pt', defaultFontWeight: 800, defaultColor: '#000000' });
  const totalAmountField = fp('totalAmount', { defaultFontSize: '11pt', defaultFontWeight: 900, defaultColor: '#1e3a8a' });
  const nextPaymentField = fp('nextPayment', { defaultFontSize: '9.8pt', defaultFontWeight: 900, defaultColor: '#9a3412' });
  const footerNoteField = fp('footerNote', { defaultFontSize: isPortrait ? '6.6pt' : '6.8pt', defaultColor: '#000000' });
  const cashierField = fp('cashier', { defaultFontSize: '9.2pt', defaultFontWeight: 800, defaultColor: '#0f2957' });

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
          border: '0.75pt solid #cbd5e1',
          borderRadius: '10px',
          overflow: 'hidden',
          background: '#ffffff',
          color: '#000000',
          fontFamily: "'Kantumruy Pro', 'Battambang', sans-serif",
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          position: 'relative',
        }}
      >
        {/* Subtle Center Watermark */}
        <img
          src="/logo.png"
          alt=""
          aria-hidden="true"
          style={{
            position: 'absolute',
            left: '50%',
            top: '56%',
            transform: 'translate(-50%, -50%)',
            width: '4.6cm',
            height: '4.6cm',
            objectFit: 'contain',
            opacity: 0.06,
            pointerEvents: 'none',
            zIndex: 0,
          }}
        />

        {/* Top Navy-Gold Header Banner */}
        <div
          style={{
            background: 'linear-gradient(135deg, #0f2957 0%, #1e3a8a 100%)',
            borderBottom: '1.8pt solid #eab308',
            padding: isPortrait ? '2.6mm 3.2mm' : '2.2mm 3.4mm',
            color: '#ffffff',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '2.2mm',
            position: 'relative',
            zIndex: 1,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '2.4mm', minWidth: 0 }}>
            <div
              style={{
                width: isPortrait ? '1.15cm' : '1.25cm',
                height: isPortrait ? '1.15cm' : '1.25cm',
                borderRadius: '50%',
                background: '#ffffff',
                padding: '0.7mm',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <img
                src="/logo.png"
                alt="BSIS"
                style={{ width: '100%', height: '100%', objectFit: 'contain' }}
              />
            </div>
            <div style={{ minWidth: 0, lineHeight: 1.2 }}>
              <div
                style={{
                  fontFamily: "'Moul', 'Kantumruy Pro', serif",
                  fontSize: isPortrait ? '9pt' : '10.6pt',
                  color: '#ffffff',
                  whiteSpace: 'nowrap',
                }}
              >
                សាលាអន្តរជាតិ ប្រេនស្តម
              </div>
              <div
                style={{
                  fontFamily: "'Inter', sans-serif",
                  fontSize: isPortrait ? '6.4pt' : '7.4pt',
                  fontWeight: 700,
                  letterSpacing: '0.05em',
                  color: '#fde68a',
                  whiteSpace: 'nowrap',
                }}
              >
                BRAINSTORM INTERNATIONAL SCHOOL
              </div>
              <div
                {...metaTopField.interactiveProps}
                style={{
                  marginTop: '0.3mm',
                  whiteSpace: 'nowrap',
                  ...metaTopField.style,
                }}
              >
                {[d.teacherShortCode, d.levelCode, d.shiftCode].filter(Boolean).join(' • ')}
              </div>
            </div>
          </div>

          <div style={{ textAlign: 'right', flexShrink: 0, lineHeight: 1.18 }}>
            <div
              data-print-heading="true"
              {...titleField.interactiveProps}
              style={{
                letterSpacing: '0.04em',
                whiteSpace: 'nowrap',
                ...titleField.style,
              }}
            >
              បង្កាន់ដៃ • RECEIPT
            </div>
            <div
              {...receiptNoField.interactiveProps}
              style={{
                marginTop: '0.7mm',
                display: 'inline-block',
                padding: '0.5mm 2.4mm',
                borderRadius: '999px',
                background: '#ffffff',
                letterSpacing: '0.04em',
                whiteSpace: 'nowrap',
                ...receiptNoField.style,
              }}
            >
              № {d.receiptNo6}
            </div>
            <div
              {...dateField.interactiveProps}
              style={{
                marginTop: '0.5mm',
                whiteSpace: 'nowrap',
                ...dateField.style,
              }}
            >
              Date: {d.dateDash}
            </div>
          </div>
        </div>

        {/* Body Info Grid */}
        <div
          style={{
            flex: 1,
            padding: isPortrait ? '2.6mm 3.2mm 1.8mm' : '2mm 3.4mm 1.4mm',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            gap: isPortrait ? '2.2mm' : '1.5mm',
            position: 'relative',
            zIndex: 1,
          }}
        >
          {/* Student Details Card Grid */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: isPortrait ? '1fr 1fr' : '1.45fr 0.78fr 0.77fr',
              gap: isPortrait ? '1.8mm' : '1.5mm',
            }}
          >
            <div
              style={{
                gridColumn: isPortrait ? '1 / span 2' : 'auto',
                background: '#f8fafc',
                border: '0.65pt solid #cbd5e1',
                borderRadius: '6px',
                padding: '1.1mm 2.2mm',
                minWidth: 0,
              }}
            >
              <div {...labelsField.interactiveProps} style={{ whiteSpace: 'nowrap', ...labelsField.style }}>
                ឈ្មោះសិស្ស / Student&apos;s Name
              </div>
              <div
                {...studentNameField.interactiveProps}
                style={{
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  lineHeight: 1.25,
                  ...studentNameField.style,
                }}
              >
                {d.studentName || '-'}
              </div>
            </div>

            <div
              style={{
                background: '#f8fafc',
                border: '0.65pt solid #cbd5e1',
                borderRadius: '6px',
                padding: '1.1mm 2mm',
                minWidth: 0,
              }}
            >
              <div {...labelsField.interactiveProps} style={{ whiteSpace: 'nowrap', ...labelsField.style }}>
                ភេទ &amp; ថ្ងៃចូលរៀន
              </div>
              <div style={{ whiteSpace: 'nowrap', lineHeight: 1.25 }}>
                <span {...genderField.interactiveProps} style={genderField.style}>
                  {d.shortGender || '-'}
                </span>
                {' • '}
                <span {...enrollDayField.interactiveProps} style={enrollDayField.style}>
                  ថ្ងៃទី {d.enrollDay || '-'}
                </span>
              </div>
            </div>

            <div
              style={{
                background: '#f8fafc',
                border: '0.65pt solid #cbd5e1',
                borderRadius: '6px',
                padding: '1.1mm 2mm',
                minWidth: 0,
              }}
            >
              <div {...labelsField.interactiveProps} style={{ whiteSpace: 'nowrap', ...labelsField.style }}>
                វេនសិក្សា / Shift
              </div>
              <div
                {...shiftField.interactiveProps}
                style={{ whiteSpace: 'nowrap', lineHeight: 1.25, ...shiftField.style }}
              >
                {d.shiftFullKh || d.shiftCode || '-'} ({d.shiftCode || '-'})
              </div>
            </div>

            <div
              style={{
                gridColumn: isPortrait ? '1 / span 2' : 'auto',
                background: '#f8fafc',
                border: '0.65pt solid #cbd5e1',
                borderRadius: '6px',
                padding: '1.1mm 2.2mm',
                minWidth: 0,
              }}
            >
              <div {...labelsField.interactiveProps} style={{ whiteSpace: 'nowrap', ...labelsField.style }}>
                វគ្គសិក្សា / Course
              </div>
              <div
                {...courseField.interactiveProps}
                style={{
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  lineHeight: 1.25,
                  ...courseField.style,
                }}
              >
                {d.courseName || '-'}
              </div>
            </div>

            <div
              style={{
                gridColumn: isPortrait ? '1 / span 2' : '2 / span 2',
                background: '#f8fafc',
                border: '0.65pt solid #cbd5e1',
                borderRadius: '6px',
                padding: '1.1mm 2.2mm',
                minWidth: 0,
              }}
            >
              <div {...labelsField.interactiveProps} style={{ whiteSpace: 'nowrap', ...labelsField.style }}>
                បង់ប្រាក់សម្រាប់ / Pay For ({d.payMethod})
              </div>
              <div
                {...payForField.interactiveProps}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '1.5mm',
                  lineHeight: 1.25,
                  ...(payForField.cfg?.fontFamily ? { fontFamily: payForField.cfg.fontFamily } : {}),
                }}
              >
                <span
                  style={{
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    ...payForField.style,
                  }}
                >
                  {d.validitySpaced || '-'}
                </span>
                <span
                  style={{
                    padding: '0.2mm 2mm',
                    borderRadius: '999px',
                    background: '#dbeafe',
                    color: payForField.cfg?.color || '#1e40af',
                    fontSize: scaleFieldFontPt(fieldStyles, 'payFor', 0.85, '8.4pt'),
                    fontWeight: payForField.cfg?.fontWeight ? Number(payForField.cfg.fontWeight) : 800,
                    whiteSpace: 'nowrap',
                    flexShrink: 0,
                  }}
                >
                  {d.monthsPaid} ខែ
                </span>
              </div>
            </div>
          </div>

          {/* Highlighted Amount + Next Payment Strip */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.8mm' }}>
            <div
              style={{
                background: 'linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%)',
                border: '0.7pt solid #93c5fd',
                borderRadius: '7px',
                padding: '1.5mm 2.4mm',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '1.5mm',
              }}
            >
              <div
                {...labelsField.interactiveProps}
                style={{
                  lineHeight: 1.15,
                  whiteSpace: 'nowrap',
                  ...(labelsField.cfg?.fontFamily ? { fontFamily: labelsField.cfg.fontFamily } : {}),
                }}
              >
                <div style={{ fontSize: scaleFieldFontPt(fieldStyles, 'labels', 1.05, '7.8pt'), fontWeight: 700, color: labelsField.cfg?.color || '#1e40af' }}>
                  សរុបទឹកប្រាក់
                </div>
                <div style={{ fontSize: scaleFieldFontPt(fieldStyles, 'labels', 0.88, '6.5pt'), fontWeight: 600, color: labelsField.cfg?.color || '#3b82f6' }}>
                  Total Paid
                </div>
              </div>
              <div
                {...totalAmountField.interactiveProps}
                style={{ whiteSpace: 'nowrap', ...totalAmountField.style }}
              >
                {showAmount && d.totalPaid > 0 ? formatRiels(d.totalPaid) : '—'}
              </div>
            </div>

            <div
              style={{
                background: 'linear-gradient(135deg, #fff7ed 0%, #fed7aa 100%)',
                border: '0.7pt solid #fdba74',
                borderRadius: '7px',
                padding: '1.5mm 2.4mm',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '1.5mm',
              }}
            >
              <div
                {...labelsField.interactiveProps}
                style={{
                  lineHeight: 1.15,
                  whiteSpace: 'nowrap',
                  ...(labelsField.cfg?.fontFamily ? { fontFamily: labelsField.cfg.fontFamily } : {}),
                }}
              >
                <div style={{ fontSize: scaleFieldFontPt(fieldStyles, 'labels', 1.05, '7.8pt'), fontWeight: 700, color: labelsField.cfg?.color || '#9a3412' }}>
                  ថ្ងៃបង់បន្ទាប់
                </div>
                <div style={{ fontSize: scaleFieldFontPt(fieldStyles, 'labels', 0.88, '6.5pt'), fontWeight: 600, color: labelsField.cfg?.color || '#c2410c' }}>
                  Next Payment
                </div>
              </div>
              <div
                {...nextPaymentField.interactiveProps}
                style={{ whiteSpace: 'nowrap', ...nextPaymentField.style }}
              >
                {d.nextPaymentKh}
              </div>
            </div>
          </div>

          {/* Footer: Terms & Contact + Signature */}
          <div
            style={{
              display: 'flex',
              flexDirection: isPortrait ? 'column' : 'row',
              alignItems: isPortrait ? 'stretch' : 'flex-end',
              justifyContent: 'space-between',
              gap: isPortrait ? '1.8mm' : '1.8mm',
              borderTop: '0.55pt dashed #cbd5e1',
              paddingTop: '1.2mm',
            }}
          >
            <div
              {...footerNoteField.interactiveProps}
              style={{
                flex: 1,
                minWidth: 0,
                lineHeight: 1.4,
                letterSpacing: '-0.02em',
                ...footerNoteField.style,
              }}
            >
              <div style={{ whiteSpace: 'nowrap' }}>
                <strong>បញ្ជាក់៖</strong> ទឹកប្រាក់ដែលបានបង់រួចហើយ មិនអាចដកវិញ ឬផ្ទេរទៅអ្នកផ្សេងបានឡើយ។
              </div>
              <div style={{ whiteSpace: 'nowrap' }}>
                ការបង់ប្រាក់បន្ទាប់ត្រូវបង់មុនថ្ងៃផុតកំណត់យ៉ាងហោចណាស់ ៣ថ្ងៃ • យឺតយ៉ាវត្រូវផាកពិន័យ។
              </div>
              <div style={{ marginTop: '0.4mm', whiteSpace: 'nowrap' }}>
                <strong>ទំនាក់ទំនង៖</strong> {d.phoneText}
              </div>
              <div style={{ whiteSpace: 'pre-line' }}>
                <strong>អាសយដ្ឋាន៖</strong> {d.addressText}
              </div>
            </div>

            <div
              {...cashierField.interactiveProps}
              style={{
                width: isPortrait ? '3.9cm' : '3.5cm',
                marginLeft: isPortrait ? 'auto' : 0,
                flexShrink: 0,
                textAlign: 'center',
                ...(cashierField.cfg?.fontFamily ? { fontFamily: cashierField.cfg.fontFamily } : {}),
              }}
            >
              <div
                style={{
                  fontSize: scaleFieldFontPt(fieldStyles, 'cashier', 0.9, '8.4pt'),
                  fontWeight: cashierField.cfg?.fontWeight ? Number(cashierField.cfg.fontWeight) : 700,
                  color: '#000000',
                  whiteSpace: 'nowrap',
                }}
              >
                អ្នកទទួលប្រាក់ / Cashier
              </div>
              <div
                style={{
                  marginTop: '0.4mm',
                  minHeight: '1.22cm',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'flex-end',
                  alignItems: 'center',
                  borderBottom: '0.6pt solid #94a3b8',
                  paddingBottom: '0.5mm',
                }}
              >
                {showSignature && (
                  <ReceiptSignature
                    signatureUrl={cashierSignatureUrl}
                    height="9.2mm"
                    color="#1e3a8a"
                  />
                )}
              </div>
              <div style={{ marginTop: '0.4mm', whiteSpace: 'nowrap', ...cashierField.style }}>
                {d.cashierText}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* =========================================================================
 * STYLE 3: MODERN TEAL MINIMAL (Clean Soft Studio — Landscape & Portrait)
 * ========================================================================= */
export function ModernTealReceiptCard(props: ReceiptCardSharedProps) {
  const {
    orientation = 'landscape',
    slotW: customSlotW,
    slotH: customSlotH,
    cashierSignatureUrl,
    showAmount = true,
    showSignature = true,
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
  const nameSize = d.studentName.length > 20 ? '10.4pt' : d.studentName.length > 15 ? '11.4pt' : '12.4pt';
  const courseSize = d.courseName.length > 20 ? '8.4pt' : '9.2pt';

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

  const receiptNoField = fp('receiptNo', { defaultFontSize: '10.6pt', defaultFontWeight: 900, defaultColor: '#0d9488' });
  const dateField = fp('date', { defaultFontSize: '7.6pt', defaultFontWeight: 600, defaultColor: '#000000' });
  const metaTopField = fp('metaTop', { defaultFontSize: '7.6pt', defaultFontWeight: 600, defaultColor: '#000000' });
  const titleField = fp('title', { defaultFontSize: '7.2pt', defaultFontWeight: 700, defaultColor: '#0f766e' });
  const studentNameField = fp('studentName', { defaultFontSize: nameSize, defaultFontWeight: 900, defaultColor: '#000000' });
  const genderField = fp('gender', { defaultFontSize: '8.6pt', defaultFontWeight: 800, defaultColor: '#000000' });
  const enrollDayField = fp('enrollDay', { defaultFontSize: '8.6pt', defaultFontWeight: 800, defaultColor: '#000000' });
  const shiftField = fp('shift', { defaultFontSize: '8.2pt', defaultFontWeight: 800, defaultColor: '#0f766e' });
  const labelsField = fp('labels', { defaultFontSize: '8.1pt', defaultFontWeight: 700, defaultColor: '#000000' });
  const payForField = fp('payFor', { defaultFontSize: '9.4pt', defaultFontWeight: 800, defaultColor: '#000000' });
  const courseField = fp('course', { defaultFontSize: courseSize, defaultFontWeight: 800, defaultColor: '#000000' });
  const totalAmountField = fp('totalAmount', { defaultFontSize: '10.8pt', defaultFontWeight: 900, defaultColor: '#ffffff' });
  const nextPaymentField = fp('nextPayment', { defaultFontSize: '10pt', defaultFontWeight: 900, defaultColor: '#991b1b' });
  const footerNoteField = fp('footerNote', { defaultFontSize: isPortrait ? '6.6pt' : '6.8pt', defaultColor: '#000000' });
  const cashierField = fp('cashier', { defaultFontSize: '9.2pt', defaultFontWeight: 800, defaultColor: '#0f766e' });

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
          border: '0.75pt solid #99f6e4',
          borderLeft: isPortrait ? '0.75pt solid #99f6e4' : '3mm solid #0d9488',
          borderTop: isPortrait ? '3mm solid #0d9488' : '0.75pt solid #99f6e4',
          borderRadius: '10px',
          padding: isPortrait ? '2.8mm 3.4mm' : '2.2mm 3.4mm',
          background: '#ffffff',
          color: '#000000',
          fontFamily: "'Kantumruy Pro', 'Battambang', sans-serif",
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          position: 'relative',
          overflow: 'hidden',
        }}
      >
        {/* Top Row: Official Banner + PAID Pill & Receipt Number */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '2mm',
            borderBottom: '0.65pt solid #e2e8f0',
            paddingBottom: '1.5mm',
          }}
        >
          <img
            src={d.bannerSrc}
            alt="BSIS"
            onError={(e) => {
              const img = e.currentTarget as HTMLImageElement;
              if (!img.dataset.fallbackUsed) {
                img.dataset.fallbackUsed = '1';
                img.src = '/bsis_receipt_banner.png';
              }
            }}
            style={{
              height: isPortrait ? '1.22cm' : '1.45cm',
              maxWidth: isPortrait ? '6.1cm' : '8.2cm',
              objectFit: 'contain',
              display: 'block',
            }}
          />

          <div style={{ textAlign: 'right', flexShrink: 0, lineHeight: 1.2 }}>
            <span
              style={{
                display: 'inline-block',
                padding: '0.4mm 2.2mm',
                borderRadius: '999px',
                background: '#ccfbf1',
                color: '#0f766e',
                border: '0.6pt solid #5eead4',
                fontSize: '7.6pt',
                fontWeight: 800,
                whiteSpace: 'nowrap',
              }}
            >
              បានបង់រួច • PAID
            </span>
            <div
              {...receiptNoField.interactiveProps}
              style={{
                fontSize: scaleFieldFontPt(fieldStyles, 'receiptNo', 1, '10.6pt'),
                fontWeight: receiptNoField.cfg?.fontWeight ? Number(receiptNoField.cfg.fontWeight) : 900,
                color: '#000000',
                marginTop: '0.5mm',
                whiteSpace: 'nowrap',
                ...(receiptNoField.cfg?.fontFamily ? { fontFamily: receiptNoField.cfg.fontFamily } : {}),
              }}
            >
              № <span style={{ color: receiptNoField.cfg?.color || '#0d9488' }}>{d.receiptNo6}</span>
            </div>
            <div style={{ whiteSpace: 'nowrap' }}>
              <span {...dateField.interactiveProps} style={dateField.style}>
                {d.dateDash}
              </span>{' '}
              {[d.teacherShortCode, d.levelCode, d.shiftCode].filter(Boolean).length ? (
                <span {...metaTopField.interactiveProps} style={metaTopField.style}>
                  • {[d.teacherShortCode, d.levelCode, d.shiftCode].filter(Boolean).join(' / ')}
                </span>
              ) : null}
            </div>
          </div>
        </div>

        {/* Clean Student Name Strip (No Student ID) */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '2mm',
            background: '#f0fdfa',
            border: '0.65pt solid #99f6e4',
            borderRadius: '8px',
            padding: '1.6mm 2.8mm',
            marginTop: '0.8mm',
          }}
        >
          <div style={{ minWidth: 0 }}>
            <div
              data-print-heading="true"
              {...titleField.interactiveProps}
              style={{ whiteSpace: 'nowrap', ...titleField.style }}
            >
              បង្កាន់ដៃទទួលប្រាក់ • STUDENT RECEIPT
            </div>
            <div
              {...studentNameField.interactiveProps}
              style={{
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                lineHeight: 1.25,
                ...studentNameField.style,
              }}
            >
              {d.studentName || '-'}
            </div>
          </div>
          <div style={{ textAlign: 'right', flexShrink: 0, lineHeight: 1.3, whiteSpace: 'nowrap' }}>
            <div>
              <span {...genderField.interactiveProps} style={genderField.style}>
                ភេទ៖ {d.shortGender || '-'}
              </span>
              {' • '}
              <span {...enrollDayField.interactiveProps} style={enrollDayField.style}>
                ចូលរៀនថ្ងៃទី {d.enrollDay || '-'}
              </span>
            </div>
            <div {...shiftField.interactiveProps} style={shiftField.style}>
              វេន៖ {d.shiftFullKh || d.shiftCode || '-'} ({d.shiftCode || '-'})
            </div>
          </div>
        </div>

        {/* Clean Key-Value Rows (Larger Fonts + Months Paid Badge) */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: isPortrait ? '1fr' : '1fr 1fr',
            gap: isPortrait ? '2mm' : '1.6mm 2.4mm',
            marginTop: '1mm',
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              borderBottom: '0.6pt solid #cbd5e1',
              paddingBottom: '1.2mm',
              gap: '1.5mm',
              minWidth: 0,
            }}
          >
            <span {...labelsField.interactiveProps} style={{ whiteSpace: 'nowrap', ...labelsField.style }}>
              បង់សម្រាប់
            </span>
            <div
              {...payForField.interactiveProps}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '1.4mm',
                minWidth: 0,
                ...(payForField.cfg?.fontFamily ? { fontFamily: payForField.cfg.fontFamily } : {}),
              }}
            >
              <span
                style={{
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  ...payForField.style,
                }}
              >
                {d.validitySpaced || '-'}
              </span>
              <span
                style={{
                  padding: '0.2mm 1.8mm',
                  borderRadius: '999px',
                  background: '#ccfbf1',
                  color: payForField.cfg?.color || '#0f766e',
                  fontSize: scaleFieldFontPt(fieldStyles, 'payFor', 0.87, '8.2pt'),
                  fontWeight: payForField.cfg?.fontWeight ? Number(payForField.cfg.fontWeight) : 800,
                  whiteSpace: 'nowrap',
                  flexShrink: 0,
                }}
              >
                {d.monthsPaid} ខែ
              </span>
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              borderBottom: '0.6pt solid #cbd5e1',
              paddingBottom: '1.2mm',
              gap: '1.5mm',
              minWidth: 0,
            }}
          >
            <span {...labelsField.interactiveProps} style={{ whiteSpace: 'nowrap', ...labelsField.style }}>
              វគ្គសិក្សា
            </span>
            <span
              {...courseField.interactiveProps}
              style={{
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                ...courseField.style,
              }}
            >
              {d.courseName || '-'}
            </span>
          </div>

          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              background: '#0d9488',
              color: '#ffffff',
              borderRadius: '7px',
              padding: '1.6mm 2.6mm',
              gap: '2mm',
            }}
          >
            <span
              {...labelsField.interactiveProps}
              style={{
                fontSize: scaleFieldFontPt(fieldStyles, 'labels', 1.01, '8.2pt'),
                fontWeight: labelsField.cfg?.fontWeight ? Number(labelsField.cfg.fontWeight) : 700,
                color: labelsField.cfg?.color || '#ffffff',
                whiteSpace: 'nowrap',
                ...(labelsField.cfg?.fontFamily ? { fontFamily: labelsField.cfg.fontFamily } : {}),
              }}
            >
              សរុបទឹកប្រាក់
            </span>
            <span {...totalAmountField.interactiveProps} style={{ whiteSpace: 'nowrap', ...totalAmountField.style }}>
              {showAmount && d.totalPaid > 0 ? formatRiels(d.totalPaid) : '—'}
            </span>
          </div>

          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              background: '#fef2f2',
              border: '0.65pt solid #fecaca',
              color: '#991b1b',
              borderRadius: '7px',
              padding: '1.6mm 2.6mm',
              gap: '2mm',
            }}
          >
            <span
              {...labelsField.interactiveProps}
              style={{
                fontSize: scaleFieldFontPt(fieldStyles, 'labels', 1.01, '8.2pt'),
                fontWeight: labelsField.cfg?.fontWeight ? Number(labelsField.cfg.fontWeight) : 700,
                color: labelsField.cfg?.color || '#991b1b',
                whiteSpace: 'nowrap',
                ...(labelsField.cfg?.fontFamily ? { fontFamily: labelsField.cfg.fontFamily } : {}),
              }}
            >
              ថ្ងៃបង់បន្ទាប់
            </span>
            <span {...nextPaymentField.interactiveProps} style={{ whiteSpace: 'nowrap', ...nextPaymentField.style }}>
              {d.nextPaymentKh}
            </span>
          </div>
        </div>

        {/* Footer */}
        <div
          style={{
            display: 'flex',
            flexDirection: isPortrait ? 'column' : 'row',
            alignItems: isPortrait ? 'stretch' : 'flex-end',
            justifyContent: 'space-between',
            gap: isPortrait ? '1.8mm' : '1.8mm',
            marginTop: '1mm',
            paddingTop: '1mm',
            borderTop: '0.55pt solid #e2e8f0',
          }}
        >
          <div
            {...footerNoteField.interactiveProps}
            style={{
              flex: 1,
              minWidth: 0,
              lineHeight: 1.4,
              letterSpacing: '-0.02em',
              ...footerNoteField.style,
            }}
          >
            <div style={{ whiteSpace: 'nowrap' }}>
              <strong style={{ color: footerNoteField.cfg?.color || '#0f766e' }}>បញ្ជាក់៖</strong> ប្រាក់ដែលបានបង់រួចហើយមិនអាចដកវិញ ឬផ្ទេរបានឡើយ • បង់មុនផុតកំណត់ ៣ថ្ងៃ។
            </div>
            <div style={{ marginTop: '0.4mm', whiteSpace: 'nowrap' }}>
              <strong>TEL/Telegram:</strong> {d.phoneText}
            </div>
            <div style={{ whiteSpace: 'pre-line' }}>
              <strong>អាសយដ្ឋាន៖</strong> {d.addressText}
            </div>
          </div>

          <div
            {...cashierField.interactiveProps}
            style={{
              width: isPortrait ? '3.9cm' : '3.5cm',
              marginLeft: isPortrait ? 'auto' : 0,
              flexShrink: 0,
              textAlign: 'center',
              ...(cashierField.cfg?.fontFamily ? { fontFamily: cashierField.cfg.fontFamily } : {}),
            }}
          >
            <div
              style={{
                fontSize: scaleFieldFontPt(fieldStyles, 'cashier', 0.91, '8.4pt'),
                fontWeight: cashierField.cfg?.fontWeight ? Number(cashierField.cfg.fontWeight) : 700,
                color: '#000000',
                whiteSpace: 'nowrap',
              }}
            >
              អ្នកទទួលប្រាក់
            </div>
            <div
              style={{
                minHeight: '1.22cm',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'flex-end',
                alignItems: 'center',
                borderBottom: '0.6pt dashed #0d9488',
                paddingBottom: '0.5mm',
              }}
            >
              {showSignature && (
                <ReceiptSignature
                  signatureUrl={cashierSignatureUrl}
                  height="9mm"
                  color="#0f766e"
                />
              )}
            </div>
            <div style={{ marginTop: '0.4mm', whiteSpace: 'nowrap', ...cashierField.style }}>
              {d.cashierText}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* =========================================================================
 * STYLE 4: MODERN ROYAL FRAME (Official Double-Border Academic Receipt)
 * ========================================================================= */
export function ModernRoyalReceiptCard(props: ReceiptCardSharedProps) {
  const {
    orientation = 'landscape',
    slotW: customSlotW,
    slotH: customSlotH,
    cashierSignatureUrl,
    showAmount = true,
    showSignature = true,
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
  const cellBorder = '0.6pt solid #94a3b8';
  const nameSize = d.studentName.length > 20 ? '10pt' : d.studentName.length > 15 ? '11pt' : '11.8pt';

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

  const metaTopField = fp('metaTop', { defaultFontSize: '8.2pt', defaultFontWeight: 800, defaultColor: '#1e40af' });
  const dateField = fp('date', { defaultFontSize: '8.4pt', defaultFontWeight: 700, defaultColor: '#1e40af' });
  const titleField = fp('title', { defaultFontSize: '9pt', defaultFontWeight: 800, defaultColor: '#ffffff' });
  const receiptNoField = fp('receiptNo', { defaultFontSize: '9.6pt', defaultFontWeight: 900, defaultColor: '#b91c1c' });
  const labelsField = fp('labels', { defaultFontSize: '8.8pt', defaultFontWeight: 700, defaultColor: '#1e3a8a' });
  const studentNameField = fp('studentName', { defaultFontSize: nameSize, defaultFontWeight: 800, defaultColor: '#1e3a8a' });
  const genderField = fp('gender', { defaultFontSize: '9.2pt', defaultFontWeight: 800, defaultColor: '#000000' });
  const enrollDayField = fp('enrollDay', { defaultFontSize: '9.2pt', defaultFontWeight: 800, defaultColor: '#000000' });
  const courseField = fp('course', { defaultFontSize: d.courseName.length > 18 ? '8.2pt' : '8.8pt', defaultFontWeight: 800, defaultColor: '#000000' });
  const shiftField = fp('shift', { defaultFontSize: d.courseName.length > 18 ? '8.2pt' : '8.8pt', defaultFontWeight: 800, defaultColor: '#000000' });
  const payForField = fp('payFor', { defaultFontSize: '9.2pt', defaultFontWeight: 800, defaultColor: '#000000' });
  const totalAmountField = fp('totalAmount', { defaultFontSize: '10.2pt', defaultFontWeight: 900, defaultColor: '#1e3a8a' });
  const nextPaymentField = fp('nextPayment', { defaultFontSize: isPortrait ? '10pt' : '9.6pt', defaultFontWeight: 900, defaultColor: '#9a3412' });
  const footerNoteField = fp('footerNote', { defaultFontSize: isPortrait ? '6.6pt' : '6.8pt', defaultColor: '#000000' });
  const cashierField = fp('cashier', { defaultFontSize: '9.2pt', defaultFontWeight: 800, defaultColor: '#9b3a24' });

  return (
    <div
      className="official-receipt-slot"
      style={{
        width: slotW,
        height: slotH,
        boxSizing: 'border-box',
        padding: '2.4mm',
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
          border: '0.9pt solid #1d4ed8',
          borderRadius: '8px',
          padding: '0.9mm',
          background: '#ffffff',
        }}
      >
        <div
          style={{
            width: '100%',
            height: '100%',
            boxSizing: 'border-box',
            border: '0.45pt solid #93c5fd',
            borderRadius: '6px',
            padding: isPortrait ? '2.5mm 3mm' : '1.9mm 3mm',
            position: 'relative',
            overflow: 'hidden',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            fontFamily: "'Kantumruy Pro', 'Battambang', sans-serif",
            color: '#000000',
          }}
        >
          {/* Watermark */}
          <img
            src="/logo.png"
            alt=""
            aria-hidden="true"
            style={{
              position: 'absolute',
              left: '50%',
              top: '54%',
              transform: 'translate(-50%, -50%)',
              width: '4.6cm',
              height: '4.6cm',
              objectFit: 'contain',
              opacity: 0.08,
              pointerEvents: 'none',
              zIndex: 0,
            }}
          />

          {/* Centered Header Banner + Ribbon Title */}
          <div style={{ position: 'relative', zIndex: 1 }}>
            <div
              {...metaTopField.interactiveProps}
              style={{
                position: 'absolute',
                top: 0,
                right: 0,
                textAlign: 'right',
                lineHeight: 1.2,
                whiteSpace: 'nowrap',
                ...metaTopField.style,
              }}
            >
              <div>{[d.teacherShortCode, d.levelCode].filter(Boolean).join(' • ')}</div>
              {d.shiftCode && <div style={{ color: metaTopField.cfg?.color || '#000000' }}>{d.shiftCode}</div>}
            </div>

            <div style={{ display: 'flex', justifyContent: 'center', paddingRight: '1.4cm' }}>
              <img
                src={d.bannerSrc}
                alt="BSIS"
                onError={(e) => {
                  const img = e.currentTarget as HTMLImageElement;
                  if (!img.dataset.fallbackUsed) {
                    img.dataset.fallbackUsed = '1';
                    img.src = '/bsis_receipt_banner.png';
                  }
                }}
                style={{
                  height: isPortrait ? '1.25cm' : '1.48cm',
                  maxWidth: isPortrait ? '7.5cm' : '9.2cm',
                  objectFit: 'contain',
                }}
              />
            </div>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginTop: '0.8mm',
                gap: '1.5mm',
                whiteSpace: 'nowrap',
              }}
            >
              <span {...dateField.interactiveProps} style={dateField.style}>
                Date: <em style={{ fontStyle: 'italic' }}>{d.dateDash}</em>
              </span>

              <span
                data-print-heading="true"
                {...titleField.interactiveProps}
                style={{
                  padding: '0.5mm 3.5mm',
                  borderRadius: '999px',
                  background: 'linear-gradient(135deg, #1d4ed8 0%, #2563eb 100%)',
                  letterSpacing: '0.02em',
                  ...titleField.style,
                }}
              >
                បង្កាន់ដៃទទួលប្រាក់ • RECEIPT
              </span>

              <span {...receiptNoField.interactiveProps} style={receiptNoField.style}>
                № {d.receiptNo6}
              </span>
            </div>
          </div>

          {/* Crisp Academic Table (Larger Fonts, No Student ID, Always Shows Months Paid) */}
          <table
            data-pt-tk="modern-royal"
            style={{
              width: '100%',
              borderCollapse: 'collapse',
              tableLayout: 'fixed',
              position: 'relative',
              zIndex: 1,
              marginTop: '0.8mm',
              background: 'rgba(255,255,255,0.72)',
              fontSize: '8.8pt',
            }}
          >
            <tbody>
              <tr>
                <td
                  {...labelsField.interactiveProps}
                  style={{
                    border: cellBorder,
                    background: '#eff6ff',
                    padding: '1.3mm 1.8mm',
                    width: isPortrait ? '34%' : '20%',
                    whiteSpace: 'nowrap',
                    ...labelsField.style,
                  }}
                >
                  ឈ្មោះសិស្ស
                </td>
                <td
                  colSpan={isPortrait ? 1 : 3}
                  {...studentNameField.interactiveProps}
                  style={{
                    border: cellBorder,
                    padding: '1.3mm 2mm',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    ...studentNameField.style,
                  }}
                >
                  {d.studentName || '-'}
                </td>
              </tr>

              <tr>
                <td
                  {...labelsField.interactiveProps}
                  style={{
                    border: cellBorder,
                    background: '#eff6ff',
                    padding: '1.3mm 1.8mm',
                    whiteSpace: 'nowrap',
                    ...labelsField.style,
                  }}
                >
                  ភេទ / ចូលរៀន
                </td>
                <td
                  style={{
                    border: cellBorder,
                    padding: '1.3mm 2mm',
                    whiteSpace: 'nowrap',
                    width: isPortrait ? '66%' : '30%',
                  }}
                >
                  <span {...genderField.interactiveProps} style={genderField.style}>
                    {d.shortGender || '-'}
                  </span>
                  {' • '}
                  <span {...enrollDayField.interactiveProps} style={enrollDayField.style}>
                    ថ្ងៃទី {d.enrollDay || '-'}
                  </span>
                </td>
                {!isPortrait && (
                  <>
                    <td
                      {...labelsField.interactiveProps}
                      style={{
                        border: cellBorder,
                        background: '#eff6ff',
                        padding: '1.3mm 1.8mm',
                        width: '17%',
                        whiteSpace: 'nowrap',
                        ...labelsField.style,
                      }}
                    >
                      វគ្គ &amp; វេន
                    </td>
                    <td
                      style={{
                        border: cellBorder,
                        padding: '1.3mm 2mm',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        width: '33%',
                      }}
                    >
                      <span {...courseField.interactiveProps} style={courseField.style}>
                        {d.courseName || '-'}
                      </span>{' '}
                      <span {...shiftField.interactiveProps} style={shiftField.style}>
                        ({d.shiftFullKh || d.shiftCode || '-'})
                      </span>
                    </td>
                  </>
                )}
              </tr>

              {isPortrait && (
                <tr>
                  <td
                    {...labelsField.interactiveProps}
                    style={{
                      border: cellBorder,
                      background: '#eff6ff',
                      padding: '1.3mm 1.8mm',
                      whiteSpace: 'nowrap',
                      ...labelsField.style,
                    }}
                  >
                    វគ្គ &amp; វេន
                  </td>
                  <td
                    style={{
                      border: cellBorder,
                      padding: '1.3mm 2mm',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                  >
                    <span {...courseField.interactiveProps} style={courseField.style}>
                      {d.courseName || '-'}
                    </span>{' '}
                    <span {...shiftField.interactiveProps} style={shiftField.style}>
                      ({d.shiftFullKh || d.shiftCode || '-'})
                    </span>
                  </td>
                </tr>
              )}

              <tr>
                <td
                  {...labelsField.interactiveProps}
                  style={{
                    border: cellBorder,
                    background: '#eff6ff',
                    padding: '1.3mm 1.8mm',
                    whiteSpace: 'nowrap',
                    ...labelsField.style,
                  }}
                >
                  បង់សម្រាប់
                </td>
                <td
                  {...payForField.interactiveProps}
                  style={{
                    border: cellBorder,
                    padding: '1.3mm 2mm',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    ...payForField.style,
                  }}
                >
                  {d.validitySpaced || '-'}
                  {isPortrait ? ` (${d.monthsPaid} ខែ)` : ''}
                </td>
                {!isPortrait && (
                  <>
                    <td
                      {...labelsField.interactiveProps}
                      style={{
                        border: cellBorder,
                        background: '#eff6ff',
                        padding: '1.3mm 1.8mm',
                        whiteSpace: 'nowrap',
                        ...labelsField.style,
                      }}
                    >
                      ចំនួនខែបង់
                    </td>
                    <td
                      {...payForField.interactiveProps}
                      style={{
                        border: cellBorder,
                        padding: '1.3mm 2mm',
                        color: payForField.cfg?.color || '#1e40af',
                        whiteSpace: 'nowrap',
                        ...payForField.style,
                      }}
                    >
                      {d.monthsPaid} ខែ ({d.payMethod})
                    </td>
                  </>
                )}
              </tr>

              <tr>
                <td
                  {...labelsField.interactiveProps}
                  style={{
                    border: cellBorder,
                    background: '#dbeafe',
                    padding: '1.4mm 1.8mm',
                    whiteSpace: 'nowrap',
                    ...labelsField.style,
                    fontWeight: labelsField.cfg?.fontWeight ? Number(labelsField.cfg.fontWeight) : 800,
                  }}
                >
                  សរុបទឹកប្រាក់
                </td>
                <td
                  {...totalAmountField.interactiveProps}
                  style={{
                    border: cellBorder,
                    background: '#eff6ff',
                    padding: '1.4mm 2mm',
                    whiteSpace: 'nowrap',
                    ...totalAmountField.style,
                  }}
                >
                  {showAmount && d.totalPaid > 0 ? formatRiels(d.totalPaid) : ''}
                </td>
                {!isPortrait && (
                  <>
                    <td
                      {...labelsField.interactiveProps}
                      style={{
                        border: cellBorder,
                        background: '#fed7aa',
                        padding: '1.4mm 1.8mm',
                        whiteSpace: 'nowrap',
                        ...labelsField.style,
                        color: labelsField.cfg?.color || '#9a3412',
                        fontWeight: labelsField.cfg?.fontWeight ? Number(labelsField.cfg.fontWeight) : 800,
                      }}
                    >
                      ថ្ងៃបង់បន្ទាប់
                    </td>
                    <td
                      {...nextPaymentField.interactiveProps}
                      style={{
                        border: cellBorder,
                        background: '#ffedd5',
                        padding: '1.4mm 2mm',
                        whiteSpace: 'nowrap',
                        ...nextPaymentField.style,
                      }}
                    >
                      {d.nextPaymentKh}
                    </td>
                  </>
                )}
              </tr>

              {isPortrait && (
                <tr>
                  <td
                    {...labelsField.interactiveProps}
                    style={{
                      border: cellBorder,
                      background: '#fed7aa',
                      padding: '1.4mm 1.8mm',
                      whiteSpace: 'nowrap',
                      ...labelsField.style,
                      color: labelsField.cfg?.color || '#9a3412',
                      fontWeight: labelsField.cfg?.fontWeight ? Number(labelsField.cfg.fontWeight) : 800,
                    }}
                  >
                    ថ្ងៃបង់បន្ទាប់
                  </td>
                  <td
                    {...nextPaymentField.interactiveProps}
                    style={{
                      border: cellBorder,
                      background: '#ffedd5',
                      padding: '1.4mm 2mm',
                      whiteSpace: 'nowrap',
                      ...nextPaymentField.style,
                    }}
                  >
                    {d.nextPaymentKh}
                  </td>
                </tr>
              )}
            </tbody>
          </table>

          {/* Footer */}
          <div
            style={{
              position: 'relative',
              zIndex: 1,
              display: 'flex',
              flexDirection: isPortrait ? 'column' : 'row',
              alignItems: isPortrait ? 'stretch' : 'flex-end',
              justifyContent: 'space-between',
              gap: isPortrait ? '1.6mm' : '1.6mm',
              marginTop: '0.8mm',
            }}
          >
            <div
              {...footerNoteField.interactiveProps}
              style={{
                flex: 1,
                minWidth: 0,
                lineHeight: 1.4,
                letterSpacing: '-0.02em',
                ...footerNoteField.style,
              }}
            >
              <div style={{ whiteSpace: 'nowrap' }}>
                <strong style={{ color: footerNoteField.cfg?.color || '#1e3a8a', textDecoration: 'underline' }}>បញ្ជាក់៖</strong>{' '}
                ទឹកប្រាក់ដែលបានបង់រួចហើយ មិនអាចដកវិញ ឬផ្ទេរទៅអ្នកផ្សេងបានឡើយ។
              </div>
              <div style={{ whiteSpace: 'nowrap' }}>
                ត្រូវបង់មុនថ្ងៃផុតកំណត់យ៉ាងហោចណាស់ ៣ថ្ងៃ • ការយឺតយ៉ាវនឹងត្រូវផាកពិន័យ។
              </div>
              <div style={{ marginTop: '0.4mm', whiteSpace: 'nowrap' }}>
                <strong>ទំនាក់ទំនង៖</strong> {d.phoneText}
              </div>
              <div style={{ whiteSpace: 'pre-line' }}>
                <strong>អាសយដ្ឋាន៖</strong> {d.addressText}
              </div>
            </div>

            <div
              {...cashierField.interactiveProps}
              style={{
                width: isPortrait ? '3.9cm' : '3.5cm',
                marginLeft: isPortrait ? 'auto' : 0,
                flexShrink: 0,
                textAlign: 'center',
                ...(cashierField.cfg?.fontFamily ? { fontFamily: cashierField.cfg.fontFamily } : {}),
              }}
            >
              <div
                style={{
                  fontSize: scaleFieldFontPt(fieldStyles, 'cashier', 0.93, '8.6pt'),
                  fontWeight: cashierField.cfg?.fontWeight ? Number(cashierField.cfg.fontWeight) : 800,
                  color: '#1e3a8a',
                  marginBottom: '0.5mm',
                  whiteSpace: 'nowrap',
                }}
              >
                អ្នកទទួលប្រាក់
              </div>
              <div
                style={{
                  height: '1.58cm',
                  border: '0.65pt solid #93c5fd',
                  borderRadius: '6px',
                  background: '#f8fafc',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'flex-end',
                  alignItems: 'center',
                  padding: '0.6mm 1mm 0.8mm',
                }}
              >
                {showSignature && (
                  <div style={{ width: '100%', marginBottom: '-0.6mm' }}>
                    <ReceiptSignature
                      signatureUrl={cashierSignatureUrl}
                      height="9.2mm"
                      color="#1d4ed8"
                    />
                  </div>
                )}
                <span style={{ whiteSpace: 'nowrap', ...cashierField.style }}>
                  {d.cashierText}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

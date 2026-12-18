"use client";

import React, { useEffect, useState } from 'react';
import {
  DEFAULT_RECEIPT_ADDRESS,
  DEFAULT_RECEIPT_PHONE,
  KHMER_MONTHS,
  parseLocalDate,
  resolveReceiptBannerSrc,
} from '@/utils/paymentBilling';
import ReceiptSignature from './ReceiptSignature';
import MailMergeTextBoxLayer from './MailMergeTextBoxLayer';
import {
  MailMergeLayoutConfig,
  MailMergeTextBox,
  buildDueNoticeMergeContext,
} from '@/utils/mailMergeTextBoxes';
import {
  DEFAULT_NOTICE_CASHIER,
  DueNoticeItem,
  NoticeVarFieldStylesMap,
  calculateNoticePenalty,
  formatEngShortDate,
  getEffectiveNoticePrintCount,
  getNoticeVarFieldProps,
  startNoticeElementDrag,
} from './DueNoticeCard';

export const DEFAULT_ONLINE_NOTICE_QR_URL =
  'https://drive.google.com/file/d/1WjEm0vPA10wDc1F_lGrKMAQeERZy_YsE/view?usp=sharing';

export const ONLINE_A6_LANDSCAPE_W_CM = '14.85cm';
export const ONLINE_A6_LANDSCAPE_H_CM = '10.5cm';
export const ONLINE_A6_LANDSCAPE_W_PX = 561.26;
export const ONLINE_A6_LANDSCAPE_H_PX = 396.85;

export function resolveOnlineQrSrc(configuredUrl?: string | null): string {
  const raw = String(configuredUrl || '').trim() || DEFAULT_ONLINE_NOTICE_QR_URL;
  if (raw.startsWith('/') || raw.startsWith('data:') || raw.startsWith('blob:')) {
    return raw;
  }
  return `/api/proxy-image?url=${encodeURIComponent(raw)}`;
}

export interface OnlineDueNoticeCardProps {
  item: DueNoticeItem;
  penaltyPercentPerDay: number;
  showPenalty: boolean;
  showAmount: boolean;
  hideHeader: boolean;
  hideFooter: boolean;
  showSignature: boolean;
  showPrintCount?: boolean;
  displayPrintNumber?: number;
  issueDate?: Date | string;
  schoolPhone?: string;
  schoolAddress?: string;
  headerLogoUrl?: string;
  qrCodeUrl?: string;
  noticeCashierName?: string;
  noticeSignatureUrl?: string;
  logoHeightMm?: number;
  signatureHeightMm?: number;
  logoOffsetXMm?: number;
  logoOffsetYMm?: number;
  signatureOffsetXMm?: number;
  signatureOffsetYMm?: number;
  previewScale?: number;
  onChangeLogoOffset?: (next: { xMm: number; yMm: number }) => void;
  onChangeSignatureOffset?: (next: { xMm: number; yMm: number }) => void;
  valueFontFamily?: string;
  varFieldStyles?: NoticeVarFieldStylesMap;
  mailMergeLayout?: MailMergeLayoutConfig;
  selectedMailMergeBoxId?: string | null;
  onSelectMailMergeBox?: (boxId: string) => void;
  onUpdateMailMergeBox?: (boxId: string, patch: Partial<MailMergeTextBox>) => void;
}

export default function OnlineDueNoticeCard({
  item,
  penaltyPercentPerDay,
  showPenalty,
  showAmount,
  hideHeader,
  hideFooter,
  showSignature,
  showPrintCount = true,
  displayPrintNumber,
  issueDate,
  schoolPhone,
  schoolAddress,
  headerLogoUrl,
  qrCodeUrl,
  noticeCashierName,
  noticeSignatureUrl,
  logoHeightMm = 10.2,
  signatureHeightMm = 5.5,
  logoOffsetXMm = 0,
  logoOffsetYMm = 0,
  signatureOffsetXMm = 0,
  signatureOffsetYMm = 0,
  previewScale = 1,
  onChangeLogoOffset,
  onChangeSignatureOffset,
  valueFontFamily,
  varFieldStyles,
  mailMergeLayout,
  selectedMailMergeBoxId,
  onSelectMailMergeBox,
  onUpdateMailMergeBox,
}: OnlineDueNoticeCardProps) {
  const [qrImgFailed, setQrImgFailed] = useState(false);

  const student = item.student || {};
  const studentName = String(student.fullName || '').trim();
  const levelCode = String(student.level || '').trim();
  const shiftCode = String(student.shift || '').trim();

  const dueDateObj = parseLocalDate(item.dueDateStr);
  const dueDay = dueDateObj ? String(dueDateObj.getDate()).padStart(2, '0') : '--';
  const dueMonthKh = dueDateObj ? KHMER_MONTHS[dueDateObj.getMonth()] || '' : '--';
  const dueYear = dueDateObj ? String(dueDateObj.getFullYear()) : '----';

  const monthsCount = Math.max(1, Number(item.monthsDue || 1));
  const months2Digit = String(monthsCount).padStart(2, '0');
  const baseAmount = Math.max(Number(item.amountDue || 0), Number(item.monthlyFee || 0));
  const overdueDays = Math.max(0, Number(item.overdueDays || 0));
  const daysRemaining = Math.max(0, Number(item.daysRemaining || 0));

  const penaltyAmount = showPenalty
    ? calculateNoticePenalty(baseAmount, overdueDays, penaltyPercentPerDay)
    : 0;
  const grandTotal = baseAmount + penaltyAmount;
  const hasVisiblePenalty =
    showPenalty && overdueDays > 0 && penaltyPercentPerDay > 0 && penaltyAmount > 0;

  const printNumber =
    typeof displayPrintNumber === 'number'
      ? displayPrintNumber
      : getEffectiveNoticePrintCount(student, item.dueDateStr) + 1;

  const bannerSrc = resolveReceiptBannerSrc(headerLogoUrl);
  const qrSrc = resolveOnlineQrSrc(qrCodeUrl);
  const phoneText = (schoolPhone || '').trim() || DEFAULT_RECEIPT_PHONE;
  const rawAddr = (schoolAddress || '').trim() || DEFAULT_RECEIPT_ADDRESS;
  const compactAddr = rawAddr
    .replace(/\s*\n+\s*/g, ' ')
    .replace(/^ផ្លូវជាតិលេខ២១\s*ស្ពានលេខ៧០\s*/u, '');
  const cashierText = (noticeCashierName || '').trim() || DEFAULT_NOTICE_CASHIER;
  const issueDateText = formatEngShortDate(issueDate);

  useEffect(() => {
    setQrImgFailed(false);
  }, [qrCodeUrl]);

  const nameFontSize =
    studentName.length > 22 ? '9.8pt' : studentName.length > 15 ? '11pt' : '12.4pt';

  const nameFieldProps = getNoticeVarFieldProps(varFieldStyles, 'name', {
    fontSize: nameFontSize,
    color: '#b91c1c',
    fontWeight: 800,
    legacyFontFamily: valueFontFamily,
  });
  const monthsFieldProps = getNoticeVarFieldProps(varFieldStyles, 'months', {
    fontSize: '9.6pt',
    color: '#1d4ed8',
    fontWeight: 800,
    legacyFontFamily: valueFontFamily,
  });
  const dueDateFieldProps = getNoticeVarFieldProps(varFieldStyles, 'dueDate', {
    fontSize: '9.5pt',
    color: '#1d4ed8',
    fontWeight: 800,
    legacyFontFamily: valueFontFamily,
  });
  const amountFieldProps = getNoticeVarFieldProps(varFieldStyles, 'amount', {
    fontSize: '10.2pt',
    color: '#1d4ed8',
    fontWeight: 800,
    legacyFontFamily: valueFontFamily,
  });

  const mergeContext = mailMergeLayout?.enabled
    ? buildDueNoticeMergeContext(item, {
        penaltyPercentPerDay,
        showPenalty,
        showAmount,
        displayPrintNumber,
        issueDate,
        schoolPhone,
        schoolAddress,
        noticeCashierName,
      })
    : null;
  const replaceWithBoxes = Boolean(mailMergeLayout?.enabled && mailMergeLayout.replaceOriginalText);

  return (
    <div
      className="online-due-notice-card"
      style={{
        width: ONLINE_A6_LANDSCAPE_W_CM,
        height: ONLINE_A6_LANDSCAPE_H_CM,
        boxSizing: 'border-box',
        padding: '4.6mm 5.2mm',
        background: '#ffffff',
        color: '#000000',
        fontFamily: "'Kantumruy Pro', 'Battambang', sans-serif",
        display: 'flex',
        position: 'relative',
        overflow: 'hidden',
        WebkitPrintColorAdjust: 'exact',
        printColorAdjust: 'exact',
      }}
    >
      {/* Two-Layer Rounded Outer Frame: Thick Outer Border + 0.45mm Tight Gap + Thin Inner Border */}
      <div
        style={{
          flex: 1,
          minWidth: 0,
          minHeight: 0,
          border: '2pt solid #1e3a8a',
          borderRadius: '11px',
          padding: '0.45mm',
          background: '#ffffff',
          display: 'flex',
          boxSizing: 'border-box',
        }}
      >
        <div
          style={{
            flex: 1,
            minWidth: 0,
            minHeight: 0,
            border: '0.7pt solid #1e3a8a',
            borderRadius: '9.2px',
            padding: '3mm 3.6mm',
            background: '#ffffff',
            display: 'flex',
            flexDirection: 'row',
            alignItems: 'stretch',
            gap: '2.6mm',
            boxSizing: 'border-box',
            overflow: 'hidden',
          }}
        >
        {/* Left Side: Compact Due Payment Notice Body */}
        <div
          style={{
            flex: 1,
            minWidth: 0,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
          }}
        >
          {/* Header Row: School Banner + Level / Shift / Count */}
          <div
            style={{
              display: 'flex',
              alignItems: 'flex-start',
              justifyContent: 'space-between',
              gap: '1.2mm',
            }}
          >
            <div
              data-print-section="display-toggles"
              title="ចុចដើម្បីបង្ហាញ ឬលាក់ Header"
              style={{
                flex: 1,
                minWidth: 0,
                visibility: hideHeader ? 'hidden' : 'visible',
              }}
            >
              <img
                src={bannerSrc}
                alt="BSIS"
                draggable={false}
                title={onChangeLogoOffset ? 'អូសដើម្បីផ្លាស់ទី Logo' : undefined}
                onPointerDown={(e) =>
                  onChangeLogoOffset &&
                  startNoticeElementDrag(
                    e,
                    logoOffsetXMm,
                    logoOffsetYMm,
                    previewScale,
                    onChangeLogoOffset
                  )
                }
                onError={(e) => {
                  const img = e.currentTarget as HTMLImageElement;
                  if (!img.dataset.fallbackUsed) {
                    img.dataset.fallbackUsed = '1';
                    img.src = '/bsis_receipt_banner.png';
                  }
                }}
                style={{
                  height: `${logoHeightMm}mm`,
                  width: 'auto',
                  maxWidth: '100%',
                  objectFit: 'contain',
                  objectPosition: 'left center',
                  display: 'block',
                  position: 'relative',
                  zIndex: 4,
                  cursor: onChangeLogoOffset ? 'grab' : undefined,
                  transform:
                    logoOffsetXMm || logoOffsetYMm
                      ? `translate(${logoOffsetXMm}mm, ${logoOffsetYMm}mm)`
                      : undefined,
                }}
              />
            </div>

            <div
              data-print-section="display-toggles"
              style={{
                textAlign: 'right',
                lineHeight: 1.32,
                whiteSpace: 'nowrap',
                flexShrink: 0,
                paddingTop: '0.2mm',
                visibility: replaceWithBoxes ? 'hidden' : 'visible',
              }}
            >
              {levelCode && (
                <div style={{ fontSize: '6.8pt', fontWeight: 700, color: '#0f172a' }}>
                  {levelCode}
                </div>
              )}
              {shiftCode && (
                <div style={{ fontSize: '6.8pt', fontWeight: 700, color: '#0f172a' }}>
                  {shiftCode}
                </div>
              )}
              {showPrintCount && printNumber > 0 && (
                <div style={{ fontSize: '7.6pt', fontWeight: 800, color: '#cbd5e1', marginTop: '0.2mm' }}>
                  {printNumber}
                </div>
              )}
            </div>
          </div>

          {/* Status / Overdue + Penalty */}
          {!replaceWithBoxes ? (
          <>
          <div
            data-print-section="penalty-date"
            style={{
              display: 'flex',
              alignItems: 'baseline',
              justifyContent: 'space-between',
              gap: '1.5mm',
              marginTop: '-0.4mm',
            }}
          >
            <span
              style={{
                fontSize: '7.8pt',
                fontWeight: 700,
                paddingLeft: '2.5mm',
                color:
                  overdueDays > 0
                    ? '#7e22ce'
                    : item.statusKey === 'due'
                      ? '#d97706'
                      : '#2563eb',
                whiteSpace: 'nowrap',
              }}
            >
              {overdueDays > 0
                ? `លើស ${overdueDays} ថ្ងៃ`
                : item.statusKey === 'due'
                  ? 'ដល់ថ្ងៃបង់'
                  : `សល់ ${daysRemaining} ថ្ងៃ`}
            </span>

            {hasVisiblePenalty && (
              <span
                style={{
                  fontSize: '6.6pt',
                  fontWeight: 700,
                  color: '#b91c1c',
                  whiteSpace: 'nowrap',
                }}
              >
                ផាក {penaltyPercentPerDay}%/ថ្ងៃ = {penaltyAmount.toLocaleString('en-US')} ៛
              </span>
            )}
          </div>

          {/* Student Name in Dashed Box */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '1.6mm' }}>
            <span
              style={{
                fontSize: '8.4pt',
                fontWeight: 500,
                color: '#000000',
                whiteSpace: 'nowrap',
                flexShrink: 0,
              }}
            >
              សូមអញ្ជើញសិស្សឈ្មោះ :
            </span>
            <div
              data-full-text-capture-box="true"
              style={{
                flex: 1,
                minWidth: 0,
                height: '7.8mm',
                border: '0.8pt dashed #0f172a',
                borderRadius: '4px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '0 1.6mm',
              }}
            >
              <span
                {...nameFieldProps.dataAttrs}
                data-full-text-capture="true"
                style={{
                  ...nameFieldProps.style,
                  lineHeight: 1.15,
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {studentName || '-'}
              </span>
            </div>
          </div>

          {/* Months Due Row */}
          <div
            style={{
              display: 'flex',
              alignItems: 'baseline',
              justifyContent: 'space-between',
              whiteSpace: 'nowrap',
            }}
          >
            <div>
              <span style={{ fontSize: '8.3pt', fontWeight: 500, color: '#000000' }}>
                មកបង់ថ្លៃសិក្សា ចំនួន{' '}
              </span>
              <span
                {...monthsFieldProps.dataAttrs}
                style={monthsFieldProps.style}
              >
                {months2Digit} ខែ
              </span>
            </div>
            <span style={{ fontSize: '8.3pt', fontWeight: 500, color: '#000000' }}>
              ដែលសិស្សខាងលើ
            </span>
          </div>

          {/* Due Date Row */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '1.4mm',
              whiteSpace: 'nowrap',
            }}
          >
            <span style={{ fontSize: '8.3pt', fontWeight: 500, color: '#000000' }}>
              ត្រូវបង់នៅ ថ្ងៃទី
            </span>
            <span
              {...dueDateFieldProps.dataAttrs}
              style={{
                ...dueDateFieldProps.style,
                minWidth: '10.8mm',
                height: '5.4mm',
                background: '#f2cfd2',
                borderRadius: '3px',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '0 1.2mm',
              }}
            >
              {dueDay}
            </span>
            <span style={{ fontSize: '8.3pt', fontWeight: 500, color: '#000000' }}>ខែ</span>
            <span
              {...dueDateFieldProps.dataAttrs}
              style={dueDateFieldProps.style}
            >
              {dueMonthKh}
            </span>
            <span style={{ fontSize: '8.3pt', fontWeight: 500, color: '#000000', marginLeft: '0.8mm' }}>
              ឆ្នាំ
            </span>
            <span
              {...dueDateFieldProps.dataAttrs}
              style={dueDateFieldProps.style}
            >
              {dueYear}
            </span>
          </div>

          {/* Total Amount Row */}
          <div
            data-print-section="display-toggles"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '1.6mm',
              whiteSpace: 'nowrap',
              visibility: showAmount ? 'visible' : 'hidden',
            }}
          >
            <span style={{ fontSize: '8.3pt', fontWeight: 500, color: '#000000', flexShrink: 0 }}>
              សរុបជាទឹកប្រាក់ ចំនួន
            </span>
            <div
              {...amountFieldProps.dataAttrs}
              style={{
                ...amountFieldProps.style,
                flex: 1,
                height: '5.8mm',
                background: '#fef3c7',
                border: '0.75pt dashed #0f172a',
                borderRadius: '4px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '0 1.6mm',
              }}
            >
              {grandTotal > 0 ? grandTotal.toLocaleString('en-US') : '—'}
            </div>
            <span style={{ fontSize: '8.3pt', fontWeight: 500, color: '#000000', flexShrink: 0 }}>
              រៀល
            </span>
          </div>

          {/* Call to Action + Date */}
          <div style={{ lineHeight: 1.26 }}>
            <div
              style={{
                fontSize: '8pt',
                fontWeight: 500,
                color: '#000000',
                whiteSpace: 'nowrap',
              }}
            >
              +បន្ទាប់ពីទទួលបានលិខិតនេះ សូមប្អូន មកបង់ប្រាក់
            </div>

            <div
              style={{
                display: 'flex',
                alignItems: 'baseline',
                justifyContent: 'space-between',
                gap: '1.2mm',
                whiteSpace: 'nowrap',
              }}
            >
              <span style={{ fontSize: '7.9pt', fontWeight: 500, color: '#000000' }}>
                ឱ្យបានរួសរាន់តាមការអញ្ជើញរបស់សាលា។
              </span>
              <span
                data-print-section="penalty-date"
                style={{ fontSize: '7.6pt', fontWeight: 800, color: '#b91c1c' }}
              >
                {issueDateText}
              </span>
            </div>
          </div>

          {/* Footer Notes & Cashier Signature */}
          <div
            style={{
              display: 'flex',
              alignItems: 'flex-end',
              justifyContent: 'space-between',
              gap: '1.4mm',
              visibility: hideFooter ? 'hidden' : 'visible',
            }}
          >
            <div style={{ flex: 1, minWidth: 0 }}>
              <div
                style={{
                  fontSize: '5.8pt',
                  fontStyle: 'italic',
                  fontWeight: 400,
                  lineHeight: 1.36,
                  color: '#0f172a',
                }}
              >
                <div style={{ whiteSpace: 'nowrap' }}>
                  ទឹកប្រាក់ដែលបានបង់រួចហើយ មិនអាចដក ឬផ្ទេរទៅអ្នកផ្សេង បានឡើយ ។
                </div>
                <div style={{ whiteSpace: 'nowrap' }}>
                  ការបង់ប្រាក់បន្ទាប់ ត្រូវបង់មុនថ្ងៃផុតកំណត់ យ៉ាងហោចណាស់ រយៈពេល ៣ថ្ងៃ។
                </div>
                <div style={{ whiteSpace: 'nowrap' }}>
                  ការយឺតយ៉ាវក្នុងការបង់ប្រាក់ នឹងត្រូវផាកពិន័យ ។
                </div>
              </div>

              <div
                style={{
                  marginTop: '0.7mm',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '1mm',
                  fontSize: '6.4pt',
                  fontWeight: 700,
                  color: '#0f172a',
                  whiteSpace: 'nowrap',
                }}
              >
                <svg
                  width="9"
                  height="9"
                  viewBox="0 0 24 24"
                  fill="#b91c1c"
                  aria-hidden="true"
                  style={{ flexShrink: 0 }}
                >
                  <path d="M6.62 10.79a15.05 15.05 0 0 0 6.59 6.59l2.2-2.2a1 1 0 0 1 1.01-.24c1.12.37 2.33.57 3.58.57a1 1 0 0 1 1 1V20a1 1 0 0 1-1 1C10.07 21 3 13.93 3 5a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.46.57 3.58a1 1 0 0 1-.25 1.01l-2.2 2.2z" />
                </svg>
                <span>TEL / តេលេក្រាម ៖ {phoneText}</span>
              </div>
              <div
                data-full-text-capture="true"
                style={{
                  fontSize: '6.3pt',
                  fontStyle: 'italic',
                  fontWeight: 500,
                  color: '#1e293b',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {compactAddr}
              </div>
            </div>

            <div
              data-print-section="cashier-signature"
              style={{
                width: '1.9cm',
                flexShrink: 0,
                textAlign: 'center',
                lineHeight: 1.15,
                paddingBottom: '0.4mm',
              }}
            >
              <div style={{ fontSize: '7.8pt', fontWeight: 800, color: '#000000', whiteSpace: 'nowrap' }}>
                បេឡា
              </div>
              <div
                style={{
                  minHeight: `${Math.max(4.5, signatureHeightMm + 0.4)}mm`,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  margin: '0.15mm 0',
                }}
              >
                {showSignature && noticeSignatureUrl && (
                  <div
                    title={onChangeSignatureOffset ? 'អូសដើម្បីផ្លាស់ទីហត្ថលេខា' : undefined}
                    onPointerDown={(e) =>
                      onChangeSignatureOffset &&
                      startNoticeElementDrag(
                        e,
                        signatureOffsetXMm,
                        signatureOffsetYMm,
                        previewScale,
                        onChangeSignatureOffset
                      )
                    }
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      position: 'relative',
                      zIndex: 5,
                      cursor: onChangeSignatureOffset ? 'grab' : undefined,
                      transform:
                        signatureOffsetXMm || signatureOffsetYMm
                          ? `translate(${signatureOffsetXMm}mm, ${signatureOffsetYMm}mm)`
                          : undefined,
                    }}
                  >
                    <ReceiptSignature
                      signatureUrl={noticeSignatureUrl}
                      height={`${signatureHeightMm}mm`}
                      color="#000000"
                    />
                  </div>
                )}
              </div>
              <div style={{ fontSize: '8pt', fontWeight: 800, color: '#000000', whiteSpace: 'nowrap' }}>
                {cashierText}
              </div>
            </div>
          </div>
          </>
          ) : (
            <div
              style={{
                flex: 1,
                display: 'flex',
                alignItems: 'flex-end',
                justifyContent: 'flex-end',
                paddingBottom: '12mm',
                paddingRight: '4mm',
              }}
            >
              {showSignature && (
                <div
                  data-print-movable="true"
                  title={onChangeSignatureOffset ? 'អូសដើម្បីផ្លាស់ទីហត្ថលេខា' : undefined}
                  onPointerDown={(e) =>
                    onChangeSignatureOffset &&
                    startNoticeElementDrag(
                      e,
                      signatureOffsetXMm,
                      signatureOffsetYMm,
                      previewScale,
                      onChangeSignatureOffset
                    )
                  }
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    position: 'relative',
                    zIndex: 5,
                    cursor: onChangeSignatureOffset ? 'grab' : undefined,
                    transform:
                      signatureOffsetXMm || signatureOffsetYMm
                        ? `translate(${signatureOffsetXMm}mm, ${signatureOffsetYMm}mm)`
                        : undefined,
                  }}
                >
                  <ReceiptSignature
                    signatureUrl={noticeSignatureUrl}
                    height={`${signatureHeightMm}mm`}
                    color="#000000"
                  />
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right Side: Online Payment QR Code Card */}
        <div
          data-print-section="online-qr"
          title="ចុចដើម្បីកែ Link QR Code បង់ប្រាក់ Online"
          style={{
            width: '44mm',
            flexShrink: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            borderLeft: '0.5pt solid #e2e8f0',
            paddingLeft: '2mm',
            boxSizing: 'border-box',
            overflow: 'hidden',
          }}
        >
          {!qrImgFailed ? (
            <img
              src={qrSrc}
              alt="QR Code បង់ប្រាក់ Online"
              onError={() => setQrImgFailed(true)}
              style={{
                width: '100%',
                height: '100%',
                objectFit: 'contain',
                borderRadius: '6px',
                display: 'block',
              }}
            />
          ) : (
            <div
              style={{
                width: '100%',
                height: '100%',
                border: '1pt dashed #cbd5e1',
                borderRadius: '8px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '2.5mm',
                textAlign: 'center',
                fontSize: '7pt',
                color: '#64748b',
              }}
            >
              មិនអាចផ្ទុករូប QR Code បានទេ — សូមពិនិត្យ Link QR Code ក្នុងការកំណត់
            </div>
          )}
        </div>
        </div>
      </div>

      {mailMergeLayout?.enabled && mergeContext && (
        <MailMergeTextBoxLayer
          layout={mailMergeLayout}
          mergeContext={mergeContext}
          cardWidthMm={148.5}
          cardHeightMm={105}
          previewScale={previewScale}
          selectedBoxId={selectedMailMergeBoxId}
          onSelectBox={onSelectMailMergeBox}
          onUpdateBox={onUpdateMailMergeBox}
        />
      )}
    </div>
  );
}

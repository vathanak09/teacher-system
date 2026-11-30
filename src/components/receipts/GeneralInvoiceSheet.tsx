"use client";

import React from 'react';
import ReceiptSignature from './ReceiptSignature';

export const GENERAL_INVOICE_A5_W_CM = '14.85cm';
export const GENERAL_INVOICE_A5_H_CM = '21cm';
export const GENERAL_INVOICE_A5_W_PX = 561.26;
export const GENERAL_INVOICE_A5_H_PX = 793.7;
export const GENERAL_INVOICE_A5_PAGE_CSS = '@page { size: A5 portrait; margin: 0; }';

export type GeneralInvoiceLang = 'bilingual' | 'km' | 'en';
export type GeneralInvoiceCurrencyMode = 'both' | 'usd' | 'khr';
export type LineItemCurrency = 'USD' | 'KHR';

export interface GeneralInvoiceLineItem {
  id: string;
  description: string;
  price: number;
  currency: LineItemCurrency;
  qty: number;
}

export interface GeneralInvoiceData {
  lang: GeneralInvoiceLang;
  currencyMode: GeneralInvoiceCurrencyMode;
  exchangeRate: number;
  accentColor: string;
  brandName: string;
  brandSlogan: string;
  logoUrl: string;
  logoSizeMm: number;
  customerName: string;
  customerAddress: string;
  customerPhone: string;
  customerEmail: string;
  fromName: string;
  invoiceDate: string;
  accountNo: string;
  invoiceNo: string;
  items: GeneralInvoiceLineItem[];
  discount: number;
  discountCurrency: LineItemCurrency;
  paymentMethodLabel: string;
  paymentAccountNo: string;
  bankDetails: string;
  termsText: string;
  signatoryName: string;
  signatoryTitle: string;
  signatureUrl: string;
  signatureHeightMm: number;
  padMinRows: number;
}

export interface GeneralInvoiceColorTheme {
  id: string;
  label: string;
  /** Stored in GeneralInvoiceData.accentColor for backward compatibility */
  value: string;
  isSoft: boolean;
  /** Bar / Table Header / Payment Pill background */
  barBg: string;
  /** Readable text color on top of barBg */
  barText: string;
  /** Crisp border color for soft pastel bars & headers */
  barBorder?: string;
  /** High-contrast ink color for headings, totals, dividers, and signatory */
  inkColor: string;
  /** Subtle matching alternating table row tint */
  zebraBg: string;
}

export const GENERAL_INVOICE_COLOR_THEMES: GeneralInvoiceColorTheme[] = [
  // Classic Bold Themes
  {
    id: 'navy',
    label: 'Navy (គំរូ)',
    value: '#233349',
    isSoft: false,
    barBg: '#233349',
    barText: '#ffffff',
    inkColor: '#233349',
    zebraBg: '#eef1f4',
  },
  {
    id: 'royal-blue',
    label: 'ខៀវចាស់',
    value: '#1e3a8a',
    isSoft: false,
    barBg: '#1e3a8a',
    barText: '#ffffff',
    inkColor: '#1e3a8a',
    zebraBg: '#eff6ff',
  },
  {
    id: 'forest-green',
    label: 'បៃតងចាស់',
    value: '#065f46',
    isSoft: false,
    barBg: '#065f46',
    barText: '#ffffff',
    inkColor: '#065f46',
    zebraBg: '#ecfdf5',
  },
  {
    id: 'charcoal',
    label: 'ខ្មៅ',
    value: '#111827',
    isSoft: false,
    barBg: '#111827',
    barText: '#ffffff',
    inkColor: '#111827',
    zebraBg: '#f3f4f6',
  },
  {
    id: 'burgundy',
    label: 'ក្រហមចាស់',
    value: '#881337',
    isSoft: false,
    barBg: '#881337',
    barText: '#ffffff',
    inkColor: '#881337',
    zebraBg: '#fff1f2',
  },
  // 5 Popular Soft / Pastel Themes (ពណ៌ស្រាលៗពេញនិយម)
  {
    id: 'soft-sky',
    label: 'ខៀវស្រាល',
    value: '#dbeafe',
    isSoft: true,
    barBg: '#dbeafe',
    barText: '#1e3a8a',
    barBorder: '#93c5fd',
    inkColor: '#1d4ed8',
    zebraBg: '#f0f7ff',
  },
  {
    id: 'soft-mint',
    label: 'បៃតងស្រាល',
    value: '#d1fae5',
    isSoft: true,
    barBg: '#d1fae5',
    barText: '#065f46',
    barBorder: '#6ee7b7',
    inkColor: '#047857',
    zebraBg: '#f0fdf7',
  },
  {
    id: 'soft-lavender',
    label: 'ស្វាយស្រាល',
    value: '#ede9fe',
    isSoft: true,
    barBg: '#ede9fe',
    barText: '#4c1d95',
    barBorder: '#c4b5fd',
    inkColor: '#6d28d9',
    zebraBg: '#f7f5ff',
  },
  {
    id: 'soft-rose',
    label: 'ផ្កាឈូកស្រាល',
    value: '#fce7f3',
    isSoft: true,
    barBg: '#fce7f3',
    barText: '#831843',
    barBorder: '#f9a8d4',
    inkColor: '#be185d',
    zebraBg: '#fdf2f8',
  },
  {
    id: 'soft-cream',
    label: 'លឿងស្រាល',
    value: '#fef3c7',
    isSoft: true,
    barBg: '#fef3c7',
    barText: '#78350f',
    barBorder: '#fcd34d',
    inkColor: '#b45309',
    zebraBg: '#fffbeb',
  },
];

function isLightHexColor(hex: string): boolean {
  const clean = hex.replace('#', '').trim();
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  if (!Number.isFinite(r) || !Number.isFinite(g) || !Number.isFinite(b)) return false;
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.68;
}

export function resolveGeneralInvoiceTheme(accentColor?: string): GeneralInvoiceColorTheme {
  const normalized = String(accentColor || '#233349').trim().toLowerCase();
  const preset = GENERAL_INVOICE_COLOR_THEMES.find(
    (c) => c.value.toLowerCase() === normalized
  );
  if (preset) return preset;

  const isSoft = isLightHexColor(normalized);
  return {
    id: 'custom',
    label: 'Custom',
    value: accentColor || '#233349',
    isSoft,
    barBg: accentColor || '#233349',
    barText: isSoft ? '#1e293b' : '#ffffff',
    barBorder: isSoft ? '#cbd5e1' : undefined,
    inkColor: isSoft ? '#1e293b' : accentColor || '#233349',
    zebraBg: '#eef1f4',
  };
}

const LABELS: Record<
  GeneralInvoiceLang,
  {
    title: string;
    invoiceTo: string;
    invoiceFrom: string;
    phone: string;
    email: string;
    date: string;
    accountNo: string;
    invoiceNo: string;
    colDesc: string;
    colPrice: string;
    colQty: string;
    colAmount: string;
    subTotal: string;
    discount: string;
    totalUsd: string;
    totalKhr: string;
    totalSingle: string;
    paymentMethod: string;
    bankAccountNo: string;
    bankDetails: string;
    termsTitle: string;
  }
> = {
  en: {
    title: 'INVOICE',
    invoiceTo: 'INVOICE TO :',
    invoiceFrom: 'INVOICE FROM :',
    phone: 'PHONE',
    email: 'EMAIL',
    date: 'Invoice Date',
    accountNo: 'Account No',
    invoiceNo: 'Invoice NO',
    colDesc: 'Item Description',
    colPrice: 'Price',
    colQty: 'QTY',
    colAmount: 'Amount',
    subTotal: 'SUB TOTAL',
    discount: 'DISCOUNT',
    totalUsd: 'TOTAL (USD)',
    totalKhr: 'TOTAL (KHR)',
    totalSingle: 'TOTAL',
    paymentMethod: 'Payment Method',
    bankAccountNo: 'ACCOUNT NO',
    bankDetails: 'BANK DETAILS',
    termsTitle: 'Terms & Conditions',
  },
  km: {
    title: 'វិក្កយបត្រ',
    invoiceTo: 'ចេញជូន៖',
    invoiceFrom: 'ចេញពី៖',
    phone: 'ទូរស័ព្ទ',
    email: 'អ៊ីមែល / ឆាត',
    date: 'កាលបរិច្ឆេទ',
    accountNo: 'លេខគណនី',
    invoiceNo: 'លេខវិក្កយបត្រ',
    colDesc: 'បរិយាយមុខទំនិញ',
    colPrice: 'តម្លៃរាយ',
    colQty: 'ចំនួន',
    colAmount: 'ទឹកប្រាក់',
    subTotal: 'សរុបបឋម',
    discount: 'បញ្ចុះតម្លៃ',
    totalUsd: 'សរុបរួម (USD)',
    totalKhr: 'សរុបរួម (KHR)',
    totalSingle: 'សរុបរួម',
    paymentMethod: 'វិធីសាស្ត្របង់ប្រាក់',
    bankAccountNo: 'លេខគណនី',
    bankDetails: 'ធនាគារ',
    termsTitle: 'លក្ខខណ្ឌផ្សេងៗ',
  },
  bilingual: {
    title: 'វិក្កយបត្រ / INVOICE',
    invoiceTo: 'ចេញជូន (INVOICE TO) :',
    invoiceFrom: 'ចេញពី (INVOICE FROM) :',
    phone: 'ទូរស័ព្ទ / PHONE',
    email: 'អ៊ីមែល / EMAIL',
    date: 'កាលបរិច្ឆេទ / Date',
    accountNo: 'លេខសម្គាល់ / Ref',
    invoiceNo: 'លេខ / Invoice NO',
    colDesc: 'បរិយាយ (Item Description)',
    colPrice: 'តម្លៃ (Price)',
    colQty: 'ចំនួន (QTY)',
    colAmount: 'សរុប (Amount)',
    subTotal: 'សរុបបឋម / SUB TOTAL',
    discount: 'បញ្ចុះតម្លៃ / DISCOUNT',
    totalUsd: 'សរុបរួម / TOTAL (USD)',
    totalKhr: 'សរុបរួម / TOTAL (KHR)',
    totalSingle: 'សរុបរួម / TOTAL',
    paymentMethod: 'វិធីបង់ប្រាក់ / Payment Method',
    bankAccountNo: 'ACCOUNT NO',
    bankDetails: 'BANK DETAILS',
    termsTitle: 'លក្ខខណ្ឌ / Terms & Conditions',
  },
};

export function resolveGeneralLogoSrc(rawUrl?: string | null): string {
  const raw = String(rawUrl || '').trim();
  if (!raw) return '/logo.png';
  if (raw.startsWith('/') || raw.startsWith('data:') || raw.startsWith('blob:')) {
    return raw;
  }
  return `/api/proxy-image?url=${encodeURIComponent(raw)}`;
}

export function formatMoneyByCurrency(amount: number, currency: LineItemCurrency): string {
  const val = Number.isFinite(amount) ? amount : 0;
  if (currency === 'USD') {
    return `$${val.toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  }
  return `${Math.round(val).toLocaleString('en-US')} ៛`;
}

export function computeGeneralInvoiceTotals(data: GeneralInvoiceData): {
  subTotalUsd: number;
  subTotalKhr: number;
  discountUsd: number;
  discountKhr: number;
  totalUsd: number;
  totalKhr: number;
} {
  const rate = Math.max(100, Number(data.exchangeRate || 4000));
  let sumUsd = 0;
  let sumKhr = 0;
  for (const item of data.items || []) {
    const qty = Math.max(0, Number(item.qty || 0));
    const price = Math.max(0, Number(item.price || 0));
    const lineTotal = qty * price;
    if (item.currency === 'KHR') {
      sumKhr += lineTotal;
    } else {
      sumUsd += lineTotal;
    }
  }
  const subTotalUsd = sumUsd + sumKhr / rate;
  const subTotalKhr = sumUsd * rate + sumKhr;

  const discVal = Math.max(0, Number(data.discount || 0));
  const discountUsd = data.discountCurrency === 'KHR' ? discVal / rate : discVal;
  const discountKhr = data.discountCurrency === 'KHR' ? discVal : discVal * rate;

  return {
    subTotalUsd,
    subTotalKhr,
    discountUsd,
    discountKhr,
    totalUsd: Math.max(0, subTotalUsd - discountUsd),
    totalKhr: Math.max(0, Math.round(subTotalKhr - discountKhr)),
  };
}

export interface GeneralInvoiceSheetProps {
  data: GeneralInvoiceData;
}

export default function GeneralInvoiceSheet({ data }: GeneralInvoiceSheetProps) {
  const t = LABELS[data.lang || 'bilingual'];
  const theme = resolveGeneralInvoiceTheme(data.accentColor);
  const accent = theme.inkColor;
  const totals = computeGeneralInvoiceTotals(data);
  const hasDiscount = Number(data.discount || 0) > 0;
  const logoSrc = resolveGeneralLogoSrc(data.logoUrl);

  const visibleItems = data.items || [];
  const minRows = Math.max(1, data.padMinRows || 6);
  const emptyRowsCount = Math.max(0, minRows - visibleItems.length);

  return (
    <div
      className="general-invoice-a5-sheet"
      style={{
        width: GENERAL_INVOICE_A5_W_CM,
        height: GENERAL_INVOICE_A5_H_CM,
        boxSizing: 'border-box',
        padding: '7.5mm 8.5mm 6.5mm',
        background: '#ffffff',
        color: '#1e293b',
        fontFamily: "'Kantumruy Pro', 'Inter', 'Battambang', sans-serif",
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        position: 'relative',
        overflow: 'hidden',
        WebkitPrintColorAdjust: 'exact',
        printColorAdjust: 'exact',
      }}
    >
      {/* Top Section: Header + Protruding Bars + Line Items Table + Totals */}
      <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
        {/* Header: Title (Left) + School Logo & Brand (Right) */}
        <div
          data-print-section="doc-logo"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '4mm',
            marginBottom: '4.5mm',
          }}
        >
          <div
            data-print-heading="true"
            style={{
              fontSize: data.lang === 'bilingual' ? '18pt' : '24pt',
              fontWeight: 900,
              color: accent,
              letterSpacing: data.lang === 'en' ? '0.06em' : '0.01em',
              lineHeight: 1.1,
            }}
          >
            {t.title}
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'flex-end',
              gap: '2.4mm',
              minWidth: 0,
            }}
          >
            <div style={{ textAlign: 'right', minWidth: 0 }}>
              <div
                style={{
                  fontSize: '10.2pt',
                  fontWeight: 800,
                  color: accent,
                  lineHeight: 1.25,
                }}
              >
                {data.brandName || 'សាលាអន្តរជាតិប្រេនស្តម'}
              </div>
              {data.brandSlogan && (
                <div
                  style={{
                    fontSize: '6.8pt',
                    fontWeight: 600,
                    color: '#64748b',
                    letterSpacing: '0.03em',
                    marginTop: '0.4mm',
                  }}
                >
                  {data.brandSlogan}
                </div>
              )}
            </div>

            <img
              src={logoSrc}
              alt="School Logo"
              onError={(e) => {
                const img = e.currentTarget as HTMLImageElement;
                if (!img.dataset.fallbackUsed) {
                  img.dataset.fallbackUsed = '1';
                  img.src = '/logo.png';
                }
              }}
              style={{
                height: `${data.logoSizeMm || 13}mm`,
                width: 'auto',
                maxWidth: '28mm',
                objectFit: 'contain',
                display: 'block',
                flexShrink: 0,
              }}
            />
          </div>
        </div>

        {/* Two Protruding Accent Bars: INVOICE TO (Left) & INVOICE FROM (Right) */}
        <div
          data-print-section="doc-header"
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'stretch',
            gap: '6mm',
          }}
        >
          <div
            data-print-preserve-color="true"
            style={{
              width: '50%',
              marginLeft: '-8.5mm',
              padding: '1.8mm 3.6mm 1.8mm 8.5mm',
              background: theme.barBg,
              color: theme.barText,
              borderTop: theme.barBorder ? `1px solid ${theme.barBorder}` : undefined,
              borderBottom: theme.barBorder ? `1px solid ${theme.barBorder}` : undefined,
              borderRight: theme.barBorder ? `1px solid ${theme.barBorder}` : undefined,
              borderRadius: theme.isSoft ? '0 3px 3px 0' : undefined,
              boxSizing: 'border-box',
            }}
          >
            <div style={{ fontSize: '6.8pt', fontWeight: theme.isSoft ? 700 : 500, opacity: theme.isSoft ? 0.85 : 0.9, letterSpacing: '0.02em' }}>
              {t.invoiceTo}
            </div>
            <div style={{ fontSize: '10.2pt', fontWeight: 800, lineHeight: 1.25, marginTop: '0.3mm' }}>
              {data.customerName || '—'}
            </div>
          </div>

          <div
            data-print-preserve-color="true"
            style={{
              width: '50%',
              marginRight: '-8.5mm',
              padding: '1.8mm 8.5mm 1.8mm 3.6mm',
              background: theme.barBg,
              color: theme.barText,
              borderTop: theme.barBorder ? `1px solid ${theme.barBorder}` : undefined,
              borderBottom: theme.barBorder ? `1px solid ${theme.barBorder}` : undefined,
              borderLeft: theme.barBorder ? `1px solid ${theme.barBorder}` : undefined,
              borderRadius: theme.isSoft ? '3px 0 0 3px' : undefined,
              textAlign: 'right',
              boxSizing: 'border-box',
            }}
          >
            <div style={{ fontSize: '6.8pt', fontWeight: theme.isSoft ? 700 : 500, opacity: theme.isSoft ? 0.85 : 0.9, letterSpacing: '0.02em' }}>
              {t.invoiceFrom}
            </div>
            <div style={{ fontSize: '10.2pt', fontWeight: 800, lineHeight: 1.25, marginTop: '0.3mm' }}>
              {data.fromName || '—'}
            </div>
          </div>
        </div>

        {/* Metadata Rows Under Protruding Bars */}
        <div
          data-print-section="doc-header"
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            gap: '6mm',
            marginTop: '2.2mm',
            marginBottom: '4.5mm',
            fontSize: '7.4pt',
            lineHeight: 1.45,
            color: '#334155',
          }}
        >
          <div style={{ flex: 1, minWidth: 0 }}>
            {data.customerAddress && (
              <div style={{ whiteSpace: 'pre-line' }}>{data.customerAddress}</div>
            )}
            {data.customerPhone && (
              <div>
                <strong>{t.phone} :</strong> {data.customerPhone}
              </div>
            )}
            {data.customerEmail && (
              <div>
                <strong>{t.email} :</strong> {data.customerEmail}
              </div>
            )}
          </div>

          <div style={{ textAlign: 'right', flexShrink: 0 }}>
            <div>
              <span>{t.date} : </span>
              <strong style={{ color: '#0f172a' }}>{data.invoiceDate}</strong>
            </div>
            {data.accountNo && (
              <div>
                <span>{t.accountNo} : </span>
                <span>{data.accountNo}</span>
              </div>
            )}
            <div>
              <span>{t.invoiceNo} : </span>
              <strong style={{ color: accent }}>#{data.invoiceNo || '0001'}</strong>
            </div>
          </div>
        </div>

        {/* Line Items Table (matching reference design: themed header + vertical borders + zebra rows) */}
        <table
          style={{
            width: '100%',
            borderCollapse: 'collapse',
            tableLayout: 'fixed',
            fontSize: '7.8pt',
          }}
        >
          <colgroup>
            <col style={{ width: '48%' }} />
            <col style={{ width: '18%' }} />
            <col style={{ width: '12%' }} />
            <col style={{ width: '22%' }} />
          </colgroup>
          <thead>
            <tr
              style={{
                background: theme.barBg,
                color: theme.barText,
                borderTop: theme.barBorder ? `1px solid ${theme.barBorder}` : undefined,
                borderBottom: theme.barBorder ? `1px solid ${theme.barBorder}` : undefined,
              }}
            >
              <th
                data-print-preserve-color="true"
                style={{
                  padding: '2.1mm 2.6mm',
                  textAlign: 'left',
                  fontWeight: 800,
                  color: theme.barText,
                }}
              >
                {t.colDesc}
              </th>
              <th
                data-print-preserve-color="true"
                style={{
                  padding: '2.1mm 2mm',
                  textAlign: 'center',
                  fontWeight: 800,
                  color: theme.barText,
                }}
              >
                {t.colPrice}
              </th>
              <th
                data-print-preserve-color="true"
                style={{
                  padding: '2.1mm 1.5mm',
                  textAlign: 'center',
                  fontWeight: 800,
                  color: theme.barText,
                }}
              >
                {t.colQty}
              </th>
              <th
                data-print-preserve-color="true"
                style={{
                  padding: '2.1mm 2.4mm',
                  textAlign: 'right',
                  fontWeight: 800,
                  color: theme.barText,
                }}
              >
                {t.colAmount}
              </th>
            </tr>
          </thead>
          <tbody>
            {visibleItems.map((it, idx) => {
              const rowBg = idx % 2 === 1 ? theme.zebraBg : '#ffffff';
              const lineAmount = Math.max(0, Number(it.price || 0)) * Math.max(0, Number(it.qty || 0));
              return (
                <tr key={it.id || idx} style={{ background: rowBg }}>
                  <td
                    style={{
                      padding: '2.2mm 2.6mm',
                      verticalAlign: 'middle',
                      color: '#1e293b',
                      wordBreak: 'break-word',
                    }}
                  >
                    {it.description || '—'}
                  </td>
                  <td
                    style={{
                      padding: '2.2mm 2mm',
                      textAlign: 'center',
                      verticalAlign: 'middle',
                      borderLeft: '1px solid #cbd5e1',
                      color: '#1e293b',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {formatMoneyByCurrency(Number(it.price || 0), it.currency)}
                  </td>
                  <td
                    style={{
                      padding: '2.2mm 1.5mm',
                      textAlign: 'center',
                      verticalAlign: 'middle',
                      borderLeft: '1px solid #cbd5e1',
                      color: '#1e293b',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {String(Math.max(0, Number(it.qty || 0))).padStart(2, '0')}
                  </td>
                  <td
                    style={{
                      padding: '2.2mm 2.4mm',
                      textAlign: 'right',
                      verticalAlign: 'middle',
                      borderLeft: '1px solid #cbd5e1',
                      fontWeight: 700,
                      color: '#0f172a',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {formatMoneyByCurrency(lineAmount, it.currency)}
                  </td>
                </tr>
              );
            })}

            {Array.from({ length: emptyRowsCount }).map((_, eIdx) => {
              const rowIdx = visibleItems.length + eIdx;
              const rowBg = rowIdx % 2 === 1 ? theme.zebraBg : '#ffffff';
              return (
                <tr key={`pad-${eIdx}`} style={{ background: rowBg }}>
                  <td style={{ padding: '2.4mm 2.6mm', height: '7.5mm' }}>&nbsp;</td>
                  <td style={{ padding: '2.4mm 2mm', borderLeft: '1px solid #cbd5e1' }}>&nbsp;</td>
                  <td style={{ padding: '2.4mm 1.5mm', borderLeft: '1px solid #cbd5e1' }}>&nbsp;</td>
                  <td style={{ padding: '2.4mm 2.4mm', borderLeft: '1px solid #cbd5e1' }}>&nbsp;</td>
                </tr>
              );
            })}
          </tbody>
        </table>

        {/* Totals + Payment Method Row (NO VAT / NO TAX!) */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            gap: '5mm',
            marginTop: '3.5mm',
          }}
        >
          {/* Left: Payment Method Pill & Account/Bank Details */}
          <div data-print-section="doc-footer" style={{ flex: 1, minWidth: 0, paddingTop: '2.5mm' }}>
            <div
              data-print-preserve-color="true"
              style={{
                display: 'inline-block',
                padding: '1mm 3mm',
                background: theme.barBg,
                color: theme.barText,
                border: theme.barBorder ? `1px solid ${theme.barBorder}` : undefined,
                borderRadius: theme.isSoft ? '3px' : undefined,
                fontSize: '7.5pt',
                fontWeight: 800,
                marginBottom: '1.6mm',
              }}
            >
              {t.paymentMethod}
            </div>
            <div style={{ fontSize: '7pt', color: '#334155', lineHeight: 1.5 }}>
              {data.paymentMethodLabel && (
                <div style={{ fontWeight: 700, color: '#0f172a' }}>
                  {data.paymentMethodLabel}
                </div>
              )}
              {data.paymentAccountNo && (
                <div>
                  <strong>{t.bankAccountNo} :</strong> {data.paymentAccountNo}
                </div>
              )}
              {data.bankDetails && (
                <div>
                  <strong>{t.bankDetails} :</strong> {data.bankDetails}
                </div>
              )}
            </div>
          </div>

          {/* Right: Totals Block (USD and/or KHR — Zero VAT/Tax) */}
          <div style={{ minWidth: '58mm', textAlign: 'right', fontSize: '8pt' }}>
            {hasDiscount && (
              <>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    gap: '4mm',
                    padding: '0.6mm 1.5mm',
                    color: '#334155',
                  }}
                >
                  <span style={{ fontWeight: 700 }}>{t.subTotal}</span>
                  <span style={{ fontWeight: 600 }}>
                    {data.currencyMode === 'khr'
                      ? formatMoneyByCurrency(totals.subTotalKhr, 'KHR')
                      : formatMoneyByCurrency(totals.subTotalUsd, 'USD')}
                  </span>
                </div>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    gap: '4mm',
                    padding: '0.6mm 1.5mm',
                    color: '#b91c1c',
                  }}
                >
                  <span style={{ fontWeight: 700 }}>{t.discount}</span>
                  <span>
                    -{formatMoneyByCurrency(Number(data.discount || 0), data.discountCurrency)}
                  </span>
                </div>
              </>
            )}

            <div
              style={{
                borderTop: `1.2pt solid ${accent}`,
                marginTop: '1mm',
                paddingTop: '1.4mm',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.8mm',
              }}
            >
              {(data.currencyMode === 'usd' || data.currencyMode === 'both') && (
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'baseline',
                    gap: '4mm',
                    padding: '0 1.5mm',
                  }}
                >
                  <span style={{ fontWeight: 800, color: accent, fontSize: '8pt' }}>
                    {data.currencyMode === 'both' ? t.totalUsd : t.totalSingle}
                  </span>
                  <strong style={{ fontSize: '11.2pt', fontWeight: 900, color: accent }}>
                    {formatMoneyByCurrency(totals.totalUsd, 'USD')}
                  </strong>
                </div>
              )}

              {(data.currencyMode === 'khr' || data.currencyMode === 'both') && (
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'baseline',
                    gap: '4mm',
                    padding: '0 1.5mm',
                  }}
                >
                  <span style={{ fontWeight: 800, color: accent, fontSize: '8pt' }}>
                    {data.currencyMode === 'both' ? t.totalKhr : t.totalSingle}
                  </span>
                  <strong style={{ fontSize: '10.6pt', fontWeight: 900, color: '#0f172a' }}>
                    {formatMoneyByCurrency(totals.totalKhr, 'KHR')}
                  </strong>
                </div>
              )}

              {data.currencyMode === 'both' && (
                <div style={{ fontSize: '6.4pt', color: '#64748b', paddingRight: '1.5mm' }}>
                  អត្រា / Rate: $1 = {Math.round(Number(data.exchangeRate || 4000)).toLocaleString('en-US')} ៛
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Footer: Terms & Conditions (Left) + Signatory (Right) */}
      <div
        data-print-section="doc-footer"
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-end',
          gap: '8mm',
          marginTop: '4mm',
          paddingTop: '2mm',
        }}
      >
        <div style={{ flex: 1, minWidth: 0 }}>
          <div
            style={{
              display: 'inline-block',
              fontSize: '8.2pt',
              fontWeight: 800,
              color: accent,
              borderBottom: `1pt solid ${accent}`,
              paddingBottom: '0.5mm',
              marginBottom: '1.2mm',
            }}
          >
            {t.termsTitle}
          </div>
          <div
            style={{
              fontSize: '6.6pt',
              color: '#475569',
              lineHeight: 1.45,
              whiteSpace: 'pre-line',
            }}
          >
            {data.termsText}
          </div>
        </div>

        <div style={{ width: '42mm', flexShrink: 0, textAlign: 'center' }}>
          <div
            style={{
              minHeight: `${Math.max(8, (data.signatureHeightMm || 9) + 1)}mm`,
              display: 'flex',
              alignItems: 'flex-end',
              justifyContent: 'center',
              marginBottom: '1mm',
            }}
          >
            {data.signatureUrl && (
              <ReceiptSignature
                signatureUrl={data.signatureUrl}
                height={`${data.signatureHeightMm || 9}mm`}
                color="#0f172a"
              />
            )}
          </div>
          <div
            style={{
              borderTop: `1pt solid ${accent}`,
              paddingTop: '1mm',
            }}
          >
            <div style={{ fontSize: '8.4pt', fontWeight: 800, color: accent }}>
              {data.signatoryName || '—'}
            </div>
            {data.signatoryTitle && (
              <div style={{ fontSize: '6.8pt', color: '#64748b', marginTop: '0.2mm' }}>
                {data.signatoryTitle}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

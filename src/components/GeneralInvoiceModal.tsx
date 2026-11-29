"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AppIcon } from '@/components/AppIcons';
import PrintExportControls from '@/components/print/PrintExportControls';
import PrintStyleSidebar, { usePrintSidebarFocus } from '@/components/print/PrintStyleSidebar';
import PrintInteractiveSheet, {
  PrintSelectedArea,
  PrintTableOverrideStyles,
} from '@/components/print/PrintInteractiveSheet';
import {
  usePrintDocumentStyle,
  useTableSelection,
} from '@/components/print/printStylePresets';
import { collectPrintSheetElements } from '@/utils/printExport';
import GeneralInvoiceSheet, {
  GENERAL_INVOICE_A5_H_CM,
  GENERAL_INVOICE_A5_PAGE_CSS,
  GENERAL_INVOICE_A5_W_CM,
  GENERAL_INVOICE_A5_W_PX,
  GENERAL_INVOICE_A5_H_PX,
  GeneralInvoiceCurrencyMode,
  GeneralInvoiceData,
  GeneralInvoiceLang,
  GeneralInvoiceLineItem,
  LineItemCurrency,
} from './receipts/GeneralInvoiceSheet';
import {
  DEFAULT_RECEIPT_ADDRESS,
  DEFAULT_RECEIPT_CASHIER,
  DEFAULT_RECEIPT_PHONE,
} from '@/utils/paymentBilling';

const GENERAL_INVOICE_PREFS_KEY = 'bsis_general_invoice_prefs_v1';

const ACCENT_PRESETS = [
  { label: 'Navy (គំរូ)', value: '#233349' },
  { label: 'ខៀវចាស់', value: '#1e3a8a' },
  { label: 'បៃតងចាស់', value: '#065f46' },
  { label: 'ខ្មៅ', value: '#111827' },
  { label: 'ក្រហមចាស់', value: '#881337' },
];

export interface GeneralInvoiceModalProps {
  isOpen: boolean;
  onClose: () => void;
  schoolName?: string;
  schoolPhone?: string;
  schoolAddress?: string;
  cashierName?: string;
  cashierSignatureUrl?: string;
  students?: any[];
}

function getTodayDisplayDate(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${day}/${m}/${y}`;
}

function createEmptyItem(currency: LineItemCurrency = 'USD'): GeneralInvoiceLineItem {
  return {
    id: `inv-item-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    description: '',
    price: 0,
    currency,
    qty: 1,
  };
}

export default function GeneralInvoiceModal({
  isOpen,
  onClose,
  schoolName = 'សាលាអន្តរជាតិប្រេនស្តម',
  schoolPhone,
  schoolAddress,
  cashierName,
  cashierSignatureUrl,
  students = [],
}: GeneralInvoiceModalProps) {
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [previewScale, setPreviewScale] = useState(1);
  const [selectedStudentId, setSelectedStudentId] = useState('');
  const portalRootRef = useRef<HTMLDivElement>(null);

  const [invoiceData, setInvoiceData] = useState<GeneralInvoiceData>(() => ({
    lang: 'bilingual',
    currencyMode: 'both',
    exchangeRate: 4000,
    accentColor: '#233349',
    brandName: schoolName || 'សាលាអន្តរជាតិប្រេនស្តម',
    brandSlogan: 'Brainstorm International School',
    logoUrl: '/logo.png',
    logoSizeMm: 13.5,
    customerName: 'អតិថិជនទូទៅ',
    customerAddress: '',
    customerPhone: '',
    customerEmail: '',
    fromName: schoolName || 'សាលាអន្តរជាតិប្រេនស្តម',
    invoiceDate: getTodayDisplayDate(),
    accountNo: '',
    invoiceNo: '000001',
    items: [
      {
        id: 'sample-1',
        description: 'ថ្លៃសម្ភារៈសិក្សា / Study Materials',
        price: 15,
        currency: 'USD',
        qty: 1,
      },
      {
        id: 'sample-2',
        description: 'ឯកសណ្ឋានសាលា / School Uniform',
        price: 40000,
        currency: 'KHR',
        qty: 1,
      },
    ],
    discount: 0,
    discountCurrency: 'USD',
    paymentMethodLabel: 'សាច់ប្រាក់ / ACLEDA / ABA',
    paymentAccountNo: '',
    bankDetails: 'Brainstorm International School',
    termsText:
      'សូមពិនិត្យមុខទំនិញ និងទឹកប្រាក់ឱ្យបានត្រឹមត្រូវមុនចាកចេញ។\nPlease check items and amount carefully. No VAT/Tax applied.',
    signatoryName: cashierName || DEFAULT_RECEIPT_CASHIER,
    signatoryTitle: 'បេឡា / Cashier',
    signatureUrl: cashierSignatureUrl || '',
    signatureHeightMm: 9,
    padMinRows: 6,
  }));

  const printStyle = usePrintDocumentStyle('general_invoice', isOpen);
  const tableSelection = useTableSelection(isOpen);
  const { focusRequest, requestFocus } = usePrintSidebarFocus();

  const handleAreaSelected = useCallback(
    (area: PrintSelectedArea) => {
      setIsSidebarOpen(true);
      if (area.kind === 'table') {
        requestFocus('table', 'table-cell');
      } else if (area.kind === 'section') {
        requestFocus('doc', area.sectionId || 'doc-header');
      } else if (area.kind === 'heading') {
        requestFocus('typography', 'font-size');
      } else {
        requestFocus('typography', 'font-family');
      }
    },
    [requestFocus]
  );

  // Restore saved branding/template preferences once on open
  useEffect(() => {
    if (!isOpen || typeof window === 'undefined') return;
    try {
      const raw = localStorage.getItem(GENERAL_INVOICE_PREFS_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw);
      if (saved && typeof saved === 'object') {
        setInvoiceData((prev) => ({
          ...prev,
          lang: saved.lang || prev.lang,
          currencyMode: saved.currencyMode || prev.currencyMode,
          exchangeRate: Number(saved.exchangeRate) || prev.exchangeRate,
          accentColor: saved.accentColor || prev.accentColor,
          brandName: saved.brandName ?? (schoolName || prev.brandName),
          brandSlogan: saved.brandSlogan ?? prev.brandSlogan,
          logoUrl: saved.logoUrl ?? prev.logoUrl,
          logoSizeMm: Number(saved.logoSizeMm) || prev.logoSizeMm,
          fromName: saved.fromName ?? (schoolName || prev.fromName),
          invoiceDate: getTodayDisplayDate(),
          invoiceNo: saved.lastInvoiceNo || prev.invoiceNo,
          paymentMethodLabel: saved.paymentMethodLabel ?? prev.paymentMethodLabel,
          paymentAccountNo: saved.paymentAccountNo ?? prev.paymentAccountNo,
          bankDetails: saved.bankDetails ?? prev.bankDetails,
          termsText: saved.termsText ?? prev.termsText,
          signatoryName: saved.signatoryName ?? (cashierName || prev.signatoryName),
          signatoryTitle: saved.signatoryTitle ?? prev.signatoryTitle,
          signatureUrl: saved.signatureUrl ?? (cashierSignatureUrl || prev.signatureUrl),
          signatureHeightMm: Number(saved.signatureHeightMm) || prev.signatureHeightMm,
        }));
      }
    } catch {
      // ignore storage errors
    }
  }, [isOpen, schoolName, cashierName, cashierSignatureUrl]);

  // Persist branding/template preferences cleanly whenever edited
  useEffect(() => {
    if (!isOpen || typeof window === 'undefined') return;
    try {
      localStorage.setItem(
        GENERAL_INVOICE_PREFS_KEY,
        JSON.stringify({
          lang: invoiceData.lang,
          currencyMode: invoiceData.currencyMode,
          exchangeRate: invoiceData.exchangeRate,
          accentColor: invoiceData.accentColor,
          brandName: invoiceData.brandName,
          brandSlogan: invoiceData.brandSlogan,
          logoUrl: invoiceData.logoUrl,
          logoSizeMm: invoiceData.logoSizeMm,
          fromName: invoiceData.fromName,
          lastInvoiceNo: invoiceData.invoiceNo,
          paymentMethodLabel: invoiceData.paymentMethodLabel,
          paymentAccountNo: invoiceData.paymentAccountNo,
          bankDetails: invoiceData.bankDetails,
          termsText: invoiceData.termsText,
          signatoryName: invoiceData.signatoryName,
          signatoryTitle: invoiceData.signatoryTitle,
          signatureUrl: invoiceData.signatureUrl,
          signatureHeightMm: invoiceData.signatureHeightMm,
        })
      );
    } catch {
      // ignore storage errors
    }
  }, [isOpen, invoiceData]);

  // Responsive preview scaling for A5 Portrait
  useEffect(() => {
    if (!isOpen || typeof window === 'undefined') return;
    const calcScale = () => {
      const sideOffset = isSidebarOpen && window.innerWidth >= 960 ? 396 : 56;
      const availW = Math.max(300, window.innerWidth - sideOffset);
      setPreviewScale(Math.min(1.2, availW / GENERAL_INVOICE_A5_W_PX));
    };
    calcScale();
    window.addEventListener('resize', calcScale);
    return () => window.removeEventListener('resize', calcScale);
  }, [isOpen, isSidebarOpen]);

  // Inject @page A5 portrait rule while modal is open
  useEffect(() => {
    if (!isOpen || typeof document === 'undefined') return;
    const styleId = 'bsis-a4-landscape-page-rule';
    let styleEl = document.getElementById(styleId) as HTMLStyleElement | null;
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = styleId;
      document.head.appendChild(styleEl);
    }
    styleEl.textContent = GENERAL_INVOICE_A5_PAGE_CSS;
    return () => {
      const el = document.getElementById(styleId);
      if (el) el.remove();
      document.body.classList.remove('printing-receipt-a4');
    };
  }, [isOpen]);

  const sortedStudents = useMemo(
    () =>
      [...(students || [])]
        .filter((s) => s && (s.fullName || s.englishName))
        .sort((a, b) =>
          String(a.fullName || '').localeCompare(String(b.fullName || ''), 'km')
        ),
    [students]
  );

  if (!isOpen || typeof document === 'undefined') return null;

  const patchData = (partial: Partial<GeneralInvoiceData>) => {
    setInvoiceData((prev) => ({ ...prev, ...partial }));
  };

  const updateItem = (idx: number, patch: Partial<GeneralInvoiceLineItem>) => {
    setInvoiceData((prev) => ({
      ...prev,
      items: prev.items.map((it, i) => (i === idx ? { ...it, ...patch } : it)),
    }));
  };

  const handleSelectStudent = (sid: string) => {
    setSelectedStudentId(sid);
    if (!sid) return;
    const st = sortedStudents.find((s) => String(s.id) === sid);
    if (!st) return;
    const name = st.fullName || st.englishName || '';
    const phone = st.parentPhone || st.phone || '';
    const cls = st.classCode || st.level || '';
    patchData({
      customerName: name,
      customerPhone: phone,
      customerAddress: cls ? `ថ្នាក់ / Class: ${cls}` : prevOrEmpty(invoiceData.customerAddress),
    });
  };

  function prevOrEmpty(v: string) {
    return v;
  }

  const handleIncrementInvoiceNo = () => {
    const raw = String(invoiceData.invoiceNo || '000001').trim();
    const match = raw.match(/^(.*?)(\d+)$/);
    if (!match) {
      patchData({ invoiceNo: '000001' });
      return;
    }
    const prefix = match[1];
    const numStr = match[2];
    const nextNum = String(Number(numStr) + 1).padStart(numStr.length, '0');
    patchData({ invoiceNo: `${prefix}${nextNum}` });
  };

  const handlePrint = () => {
    if (typeof window === 'undefined') return;
    const styleId = 'bsis-a4-landscape-page-rule';
    let styleEl = document.getElementById(styleId) as HTMLStyleElement | null;
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = styleId;
      document.head.appendChild(styleEl);
    }
    styleEl.textContent = GENERAL_INVOICE_A5_PAGE_CSS;
    document.body.classList.add('printing-receipt-a4');

    let done = false;
    const cleanup = () => {
      if (done) return;
      done = true;
      document.body.classList.remove('printing-receipt-a4');
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    setTimeout(() => {
      window.print();
      setTimeout(cleanup, 1200);
    }, 80);
  };

  const getDocOptions = () => ({
    lang: invoiceData.lang,
    currencyMode: invoiceData.currencyMode,
    exchangeRate: invoiceData.exchangeRate,
    accentColor: invoiceData.accentColor,
    logoSizeMm: invoiceData.logoSizeMm,
    signatureHeightMm: invoiceData.signatureHeightMm,
  });

  const applyDocOptions = (opts: Record<string, any>) => {
    patchData({
      ...(opts.lang ? { lang: opts.lang as GeneralInvoiceLang } : {}),
      ...(opts.currencyMode
        ? { currencyMode: opts.currencyMode as GeneralInvoiceCurrencyMode }
        : {}),
      ...(typeof opts.exchangeRate === 'number' ? { exchangeRate: opts.exchangeRate } : {}),
      ...(typeof opts.accentColor === 'string' ? { accentColor: opts.accentColor } : {}),
      ...(typeof opts.logoSizeMm === 'number' ? { logoSizeMm: opts.logoSizeMm } : {}),
      ...(typeof opts.signatureHeightMm === 'number'
        ? { signatureHeightMm: opts.signatureHeightMm }
        : {}),
    });
  };

  const fieldStyle: React.CSSProperties = {
    width: '100%',
    padding: '0.32rem 0.5rem',
    borderRadius: '6px',
    border: '1px solid #475569',
    background: '#0f172a',
    color: '#f8fafc',
    fontSize: '0.75rem',
    outline: 'none',
  };

  const cardStyle: React.CSSProperties = {
    background: 'rgba(30, 41, 59, 0.72)',
    border: '1px solid rgba(148, 163, 184, 0.2)',
    borderRadius: '10px',
    padding: '0.62rem 0.7rem',
    display: 'flex',
    flexDirection: 'column',
    gap: '0.45rem',
  };

  return createPortal(
    <div
      ref={portalRootRef}
      id="payment-print-portal-root"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 99999,
        background: 'rgba(15, 23, 42, 0.92)',
        overflowY: 'auto',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
      }}
    >
      {/* Top Sticky Action Toolbar */}
      <div
        className="no-print"
        style={{
          position: 'sticky',
          top: 0,
          zIndex: 20,
          width: '100%',
          background: '#0f172a',
          color: '#f8fafc',
          padding: '0.62rem 1.15rem',
          borderBottom: '1px solid #334155',
          boxShadow: '0 4px 16px rgba(0,0,0,0.35)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '0.6rem',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
          <span
            style={{
              width: '32px',
              height: '32px',
              borderRadius: '8px',
              background: invoiceData.accentColor || '#233349',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <AppIcon name="file-text" size={16} style={{ color: '#ffffff' }} />
          </span>
          <div>
            <div style={{ fontWeight: 800, fontSize: '0.95rem' }}>
              វិក្កយបត្រទូទៅ (General Invoice • A5 បញ្ឈរ)
            </div>
            <div style={{ fontSize: '0.73rem', color: '#94a3b8' }}>
              ទំហំ A5 (14.85cm × 21cm) • USD &amp; KHR • គ្មាន VAT/Tax
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
          {/* Quick Language Switcher */}
          <div
            style={{
              display: 'inline-flex',
              background: '#1e293b',
              borderRadius: '8px',
              padding: '0.16rem',
              border: '1px solid #334155',
              gap: '0.15rem',
            }}
          >
            {(
              [
                { id: 'bilingual', label: 'ខ្មែរ/EN' },
                { id: 'km', label: 'ខ្មែរ' },
                { id: 'en', label: 'EN' },
              ] as const
            ).map((l) => (
              <button
                key={l.id}
                type="button"
                onClick={() => patchData({ lang: l.id })}
                style={{
                  padding: '0.26rem 0.52rem',
                  borderRadius: '6px',
                  border: 'none',
                  background: invoiceData.lang === l.id ? '#2563eb' : 'transparent',
                  color: invoiceData.lang === l.id ? '#ffffff' : '#cbd5e1',
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                {l.label}
              </button>
            ))}
          </div>

          {/* Quick Currency Switcher */}
          <div
            style={{
              display: 'inline-flex',
              background: '#1e293b',
              borderRadius: '8px',
              padding: '0.16rem',
              border: '1px solid #334155',
              gap: '0.15rem',
            }}
          >
            {(
              [
                { id: 'both', label: 'USD & KHR' },
                { id: 'usd', label: 'USD ($)' },
                { id: 'khr', label: 'KHR (៛)' },
              ] as const
            ).map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => patchData({ currencyMode: c.id })}
                style={{
                  padding: '0.26rem 0.52rem',
                  borderRadius: '6px',
                  border: 'none',
                  background: invoiceData.currencyMode === c.id ? '#059669' : 'transparent',
                  color: invoiceData.currencyMode === c.id ? '#ffffff' : '#cbd5e1',
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                {c.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setIsSidebarOpen((v) => !v)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.35rem',
              padding: '0.42rem 0.7rem',
              borderRadius: '8px',
              border: `1px solid ${isSidebarOpen ? '#38bdf8' : '#475569'}`,
              background: isSidebarOpen ? 'rgba(56, 189, 248, 0.16)' : '#1e293b',
              color: isSidebarOpen ? '#7dd3fc' : '#e2e8f0',
              fontWeight: 700,
              fontSize: '0.78rem',
              cursor: 'pointer',
            }}
          >
            <AppIcon name="sliders" size={14} />
            <span>{isSidebarOpen ? 'លាក់ការកំណត់' : 'កែព័ត៌មាន & មុខទំនិញ'}</span>
          </button>

          <PrintExportControls
            getExportElements={() =>
              collectPrintSheetElements(
                portalRootRef.current,
                '.receipt-a4-sheets-container .receipt-a4-preview-scale > *'
              )
            }
            fileNameBase={`bsis-invoice-${invoiceData.invoiceNo || 'a5'}`}
          />

          <button
            type="button"
            onClick={handlePrint}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem',
              padding: '0.45rem 0.95rem',
              borderRadius: '8px',
              border: 'none',
              background: 'linear-gradient(135deg, #2563eb, #1d4ed8)',
              color: '#ffffff',
              fontWeight: 800,
              fontSize: '0.82rem',
              cursor: 'pointer',
            }}
          >
            <AppIcon name="printer" size={15} />
            <span>Print A5</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            style={{
              padding: '0.45rem 0.85rem',
              borderRadius: '8px',
              border: '1px solid #475569',
              background: '#1e293b',
              color: '#e2e8f0',
              fontWeight: 700,
              fontSize: '0.8rem',
              cursor: 'pointer',
            }}
          >
            បិទ
          </button>
        </div>
      </div>

      <PrintTableOverrideStyles
        scopeId="general-invoice-print"
        styleConfig={printStyle.styleConfig}
        tableSelection={tableSelection}
      />

      <div className="print-workspace-body">
        {isSidebarOpen && (
          <PrintStyleSidebar
            title="កែប្រែវិក្កយបត្រទូទៅ (A5)"
            styleConfig={printStyle.styleConfig}
            onChangeStyle={printStyle.setStyleConfig}
            onResetStyle={printStyle.resetStyleConfig}
            tableSelection={tableSelection}
            presets={printStyle.presets}
            activePresetId={printStyle.activePresetId}
            isSavingPreset={printStyle.isSavingPreset}
            presetFeedback={printStyle.presetFeedback}
            onSaveNewPreset={(name) => printStyle.saveNewPreset(name, getDocOptions())}
            onUpdateActivePreset={() => printStyle.updateActivePreset(getDocOptions())}
            onDeletePreset={printStyle.deletePreset}
            onApplyPreset={(p) => printStyle.applyPreset(p, applyDocOptions)}
            focusRequest={focusRequest}
          >
            {/* Card 1: Customer & Invoice Info */}
            <div data-sidebar-section="doc-header" style={cardStyle}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '0.75rem', fontWeight: 800, color: '#93c5fd' }}>
                  អតិថិជន &amp; លេខវិក្កយបត្រ
                </span>
                <button
                  type="button"
                  onClick={handleIncrementInvoiceNo}
                  style={{
                    padding: '0.14rem 0.42rem',
                    borderRadius: '5px',
                    border: '1px solid rgba(56, 189, 248, 0.4)',
                    background: 'rgba(56, 189, 248, 0.14)',
                    color: '#7dd3fc',
                    fontSize: '0.67rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  +1 លេខថ្មី
                </button>
              </div>

              {sortedStudents.length > 0 && (
                <select
                  value={selectedStudentId}
                  onChange={(e) => handleSelectStudent(e.target.value)}
                  style={fieldStyle}
                >
                  <option value="">-- ទាញឈ្មោះសិស្ស (ស្រេចចិត្ត) --</option>
                  {sortedStudents.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.fullName || s.englishName} {s.classCode ? `(${s.classCode})` : ''}
                    </option>
                  ))}
                </select>
              )}

              <input
                type="text"
                value={invoiceData.customerName}
                onChange={(e) => patchData({ customerName: e.target.value })}
                placeholder="ឈ្មោះអតិថិជន / Invoice To..."
                style={fieldStyle}
              />
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.35rem' }}>
                <input
                  type="text"
                  value={invoiceData.customerPhone}
                  onChange={(e) => patchData({ customerPhone: e.target.value })}
                  placeholder="លេខទូរស័ព្ទ..."
                  style={fieldStyle}
                />
                <input
                  type="text"
                  value={invoiceData.customerEmail}
                  onChange={(e) => patchData({ customerEmail: e.target.value })}
                  placeholder="Email / Telegram..."
                  style={fieldStyle}
                />
              </div>
              <input
                type="text"
                value={invoiceData.customerAddress}
                onChange={(e) => patchData({ customerAddress: e.target.value })}
                placeholder="អាសយដ្ឋានអតិថិជន (ស្រេចចិត្ត)..."
                style={fieldStyle}
              />

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.35rem' }}>
                <div>
                  <label style={{ fontSize: '0.68rem', color: '#94a3b8' }}>លេខវិក្កយបត្រ</label>
                  <input
                    type="text"
                    value={invoiceData.invoiceNo}
                    onChange={(e) => patchData({ invoiceNo: e.target.value })}
                    style={fieldStyle}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '0.68rem', color: '#94a3b8' }}>កាលបរិច្ឆេទ</label>
                  <input
                    type="text"
                    value={invoiceData.invoiceDate}
                    onChange={(e) => patchData({ invoiceDate: e.target.value })}
                    style={fieldStyle}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.35rem' }}>
                <input
                  type="text"
                  value={invoiceData.fromName}
                  onChange={(e) => patchData({ fromName: e.target.value })}
                  placeholder="ចេញពី (Invoice From)..."
                  style={fieldStyle}
                />
                <input
                  type="text"
                  value={invoiceData.accountNo}
                  onChange={(e) => patchData({ accountNo: e.target.value })}
                  placeholder="Account / Ref No..."
                  style={fieldStyle}
                />
              </div>
            </div>

            {/* Card 2: Line Items & Exchange Rate */}
            <div style={cardStyle}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '0.75rem', fontWeight: 800, color: '#6ee7b7' }}>
                  មុខទំនិញ &amp; តម្លៃ (USD / KHR)
                </span>
                <button
                  type="button"
                  onClick={() =>
                    patchData({
                      items: [
                        ...invoiceData.items,
                        createEmptyItem(invoiceData.currencyMode === 'khr' ? 'KHR' : 'USD'),
                      ],
                    })
                  }
                  style={{
                    padding: '0.18rem 0.5rem',
                    borderRadius: '6px',
                    border: 'none',
                    background: '#059669',
                    color: '#ffffff',
                    fontSize: '0.7rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  + បន្ថែមជួរ
                </button>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                {invoiceData.items.map((it, idx) => (
                  <div
                    key={it.id}
                    style={{
                      background: '#0f172a',
                      border: '1px solid #334155',
                      borderRadius: '7px',
                      padding: '0.38rem',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '0.28rem',
                    }}
                  >
                    <div style={{ display: 'flex', gap: '0.28rem', alignItems: 'center' }}>
                      <input
                        type="text"
                        value={it.description}
                        onChange={(e) => updateItem(idx, { description: e.target.value })}
                        placeholder={`បរិយាយទំនិញ #${idx + 1}...`}
                        style={{ ...fieldStyle, flex: 1, minWidth: 0, padding: '0.25rem 0.4rem' }}
                      />
                      {invoiceData.items.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            patchData({
                              items: invoiceData.items.filter((_, i) => i !== idx),
                            })
                          }
                          title="លុបជួរនេះ"
                          style={{
                            padding: '0.2rem 0.35rem',
                            borderRadius: '5px',
                            border: '1px solid rgba(239,68,68,0.4)',
                            background: 'rgba(239,68,68,0.14)',
                            color: '#fca5a5',
                            cursor: 'pointer',
                          }}
                        >
                          <AppIcon name="x" size={11} />
                        </button>
                      )}
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1.1fr 0.72fr 0.75fr', gap: '0.25rem' }}>
                      <input
                        type="number"
                        min={0}
                        step={it.currency === 'USD' ? '0.01' : '100'}
                        value={it.price}
                        onChange={(e) => updateItem(idx, { price: Number(e.target.value) || 0 })}
                        placeholder="តម្លៃ"
                        style={{ ...fieldStyle, padding: '0.24rem 0.38rem' }}
                      />
                      <select
                        value={it.currency}
                        onChange={(e) =>
                          updateItem(idx, { currency: e.target.value as LineItemCurrency })
                        }
                        style={{ ...fieldStyle, padding: '0.24rem 0.3rem' }}
                      >
                        <option value="USD">$</option>
                        <option value="KHR">៛</option>
                      </select>
                      <input
                        type="number"
                        min={1}
                        step={1}
                        value={it.qty}
                        onChange={(e) => updateItem(idx, { qty: Math.max(0, Number(e.target.value) || 0) })}
                        placeholder="QTY"
                        style={{ ...fieldStyle, padding: '0.24rem 0.38rem', textAlign: 'center' }}
                      />
                    </div>
                  </div>
                ))}
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.35rem' }}>
                <div>
                  <label style={{ fontSize: '0.67rem', color: '#94a3b8' }}>អត្រា 1 USD (៛)</label>
                  <input
                    type="number"
                    min={100}
                    step={50}
                    value={invoiceData.exchangeRate}
                    onChange={(e) => patchData({ exchangeRate: Number(e.target.value) || 4000 })}
                    style={fieldStyle}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '0.67rem', color: '#94a3b8' }}>បញ្ចុះតម្លៃ (Discount)</label>
                  <div style={{ display: 'flex', gap: '0.22rem' }}>
                    <input
                      type="number"
                      min={0}
                      step={invoiceData.discountCurrency === 'USD' ? '0.5' : '500'}
                      value={invoiceData.discount}
                      onChange={(e) => patchData({ discount: Number(e.target.value) || 0 })}
                      style={{ ...fieldStyle, flex: 1, minWidth: 0 }}
                    />
                    <select
                      value={invoiceData.discountCurrency}
                      onChange={(e) =>
                        patchData({ discountCurrency: e.target.value as LineItemCurrency })
                      }
                      style={{ ...fieldStyle, width: '48px', padding: '0.24rem' }}
                    >
                      <option value="USD">$</option>
                      <option value="KHR">៛</option>
                    </select>
                  </div>
                </div>
              </div>
            </div>

            {/* Card 3: Logo, Brand & Accent Color */}
            <div data-sidebar-section="doc-logo" style={cardStyle}>
              <div style={{ fontSize: '0.75rem', fontWeight: 800, color: '#fbbf24' }}>
                Logo សាលា &amp; ពណ៌ស្លាក
              </div>
              <input
                type="text"
                value={invoiceData.brandName}
                onChange={(e) => patchData({ brandName: e.target.value })}
                placeholder="ឈ្មោះសាលា / Brand Name..."
                style={fieldStyle}
              />
              <input
                type="text"
                value={invoiceData.brandSlogan}
                onChange={(e) => patchData({ brandSlogan: e.target.value })}
                placeholder="Slogan / ឈ្មោះអង់គ្លេស..."
                style={fieldStyle}
              />
              <input
                type="text"
                value={invoiceData.logoUrl}
                onChange={(e) => patchData({ logoUrl: e.target.value })}
                placeholder="/logo.png ឬ Google Drive URL..."
                style={fieldStyle}
              />
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.69rem', color: '#cbd5e1' }}>
                  <span>ទំហំ Logo</span>
                  <span style={{ color: '#38bdf8', fontWeight: 700 }}>{invoiceData.logoSizeMm} mm</span>
                </div>
                <input
                  type="range"
                  min={7}
                  max={24}
                  step={0.5}
                  value={invoiceData.logoSizeMm}
                  onChange={(e) => patchData({ logoSizeMm: Number(e.target.value) })}
                  style={{ width: '100%' }}
                />
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.25rem', alignItems: 'center' }}>
                {ACCENT_PRESETS.map((c) => (
                  <button
                    key={c.value}
                    type="button"
                    onClick={() => patchData({ accentColor: c.value })}
                    style={{
                      padding: '0.16rem 0.4rem',
                      borderRadius: '5px',
                      border:
                        invoiceData.accentColor === c.value
                          ? '1.5px solid #38bdf8'
                          : '1px solid #475569',
                      background: '#0f172a',
                      color: '#e2e8f0',
                      fontSize: '0.67rem',
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.22rem',
                    }}
                  >
                    <span
                      style={{
                        width: '9px',
                        height: '9px',
                        borderRadius: '2px',
                        background: c.value,
                      }}
                    />
                    {c.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Card 4: Payment Method, Terms & Signatory */}
            <div data-sidebar-section="doc-footer" style={cardStyle}>
              <div style={{ fontSize: '0.75rem', fontWeight: 800, color: '#c4b5fd' }}>
                វិធីបង់ប្រាក់ លក្ខខណ្ឌ &amp; ហត្ថលេខា
              </div>
              <input
                type="text"
                value={invoiceData.paymentMethodLabel}
                onChange={(e) => patchData({ paymentMethodLabel: e.target.value })}
                placeholder="វិធីបង់ប្រាក់ (Cash / ABA / ACLEDA)..."
                style={fieldStyle}
              />
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.35rem' }}>
                <input
                  type="text"
                  value={invoiceData.paymentAccountNo}
                  onChange={(e) => patchData({ paymentAccountNo: e.target.value })}
                  placeholder="Account No..."
                  style={fieldStyle}
                />
                <input
                  type="text"
                  value={invoiceData.bankDetails}
                  onChange={(e) => patchData({ bankDetails: e.target.value })}
                  placeholder="Bank Details..."
                  style={fieldStyle}
                />
              </div>
              <textarea
                rows={2}
                value={invoiceData.termsText}
                onChange={(e) => patchData({ termsText: e.target.value })}
                placeholder="Terms & Conditions..."
                style={{ ...fieldStyle, resize: 'vertical' }}
              />
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.35rem' }}>
                <input
                  type="text"
                  value={invoiceData.signatoryName}
                  onChange={(e) => patchData({ signatoryName: e.target.value })}
                  placeholder="អ្នកចុះហត្ថលេខា..."
                  style={fieldStyle}
                />
                <input
                  type="text"
                  value={invoiceData.signatoryTitle}
                  onChange={(e) => patchData({ signatoryTitle: e.target.value })}
                  placeholder="តួនាទី (ឧ. បេឡា)..."
                  style={fieldStyle}
                />
              </div>
              <input
                type="text"
                value={invoiceData.signatureUrl}
                onChange={(e) => patchData({ signatureUrl: e.target.value })}
                placeholder="Link ហត្ថលេខា Google Drive (ស្រេចចិត្ត)..."
                style={fieldStyle}
              />
              <div style={{ fontSize: '0.67rem', color: '#94a3b8' }}>
                ទូរស័ព្ទសាលា៖ {schoolPhone || DEFAULT_RECEIPT_PHONE} • {schoolAddress || DEFAULT_RECEIPT_ADDRESS}
              </div>
            </div>
          </PrintStyleSidebar>
        )}

        {/* Right Live A5 Portrait Preview */}
        <div className="print-preview-stage">
          <div
            className="receipt-a4-sheets-container"
            style={{
              padding: '1.25rem 0 2.5rem',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              width: '100%',
            }}
          >
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
              <div
                className="no-print"
                style={{
                  alignSelf: 'flex-start',
                  marginBottom: '0.35rem',
                  fontSize: '0.75rem',
                  fontWeight: 700,
                  color: '#94a3b8',
                }}
              >
                វិក្កយបត្រទូទៅ (A5 បញ្ឈរ 14.85cm × 21cm)
              </div>

              <div
                className="receipt-a4-page-wrapper"
                style={{
                  width: `${GENERAL_INVOICE_A5_W_PX * previewScale}px`,
                  height: `${GENERAL_INVOICE_A5_H_PX * previewScale}px`,
                  position: 'relative',
                }}
              >
                <div
                  className="receipt-a4-preview-scale"
                  style={{
                    transform: `scale(${previewScale})`,
                    transformOrigin: 'top left',
                    width: GENERAL_INVOICE_A5_W_CM,
                    height: GENERAL_INVOICE_A5_H_CM,
                  }}
                >
                  <PrintInteractiveSheet
                    scopeId="general-invoice-print"
                    pageIdx={0}
                    styleConfig={printStyle.styleConfig}
                    tableSelection={tableSelection}
                    onCellSelected={() => setIsSidebarOpen(true)}
                    onAreaSelected={handleAreaSelected}
                    className="receipt-a4-sheet"
                    data-print-grid="true"
                    style={{
                      width: GENERAL_INVOICE_A5_W_CM,
                      height: GENERAL_INVOICE_A5_H_CM,
                      background: '#ffffff',
                      boxShadow: '0 16px 40px rgba(0, 0, 0, 0.45)',
                      overflow: 'hidden',
                      boxSizing: 'border-box',
                    }}
                  >
                    <GeneralInvoiceSheet data={invoiceData} />
                  </PrintInteractiveSheet>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}

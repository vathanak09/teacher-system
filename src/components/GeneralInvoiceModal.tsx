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
  GENERAL_INVOICE_COLOR_THEMES,
  GeneralInvoiceCurrencyMode,
  GeneralInvoiceData,
  GeneralInvoiceLang,
  GeneralInvoiceLineItem,
  LineItemCurrency,
  formatMoneyByCurrency,
  resolveGeneralInvoiceTheme,
} from './receipts/GeneralInvoiceSheet';
import {
  GeneralInvoiceItemTemplate,
  STARTER_INVOICE_ITEM_TEMPLATES,
  SavedGeneralInvoiceDoc,
  computeNextInvoiceNo,
  useGeneralInvoiceStorage,
} from './receipts/generalInvoiceStore';
import {
  DEFAULT_RECEIPT_ADDRESS,
  DEFAULT_RECEIPT_CASHIER,
  DEFAULT_RECEIPT_PHONE,
} from '@/utils/paymentBilling';

const GENERAL_INVOICE_PREFS_KEY = 'bsis_general_invoice_prefs_v1';

const CLASSIC_COLOR_THEMES = GENERAL_INVOICE_COLOR_THEMES.filter((c) => !c.isSoft);
const SOFT_COLOR_THEMES = GENERAL_INVOICE_COLOR_THEMES.filter((c) => c.isSoft);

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

  // Persistent Transaction Templates & Saved Invoice Documents
  const storage = useGeneralInvoiceStorage(isOpen);
  const [activeSavedDocId, setActiveSavedDocId] = useState<string | null>(null);
  const [isSavedDocsOpen, setIsSavedDocsOpen] = useState(false);
  const [savedDocsSearch, setSavedDocsSearch] = useState('');
  const [confirmDeleteDocId, setConfirmDeleteDocId] = useState<string | null>(null);
  const [actionToast, setActionToast] = useState<string>('');
  const toastTimerRef = useRef<number | null>(null);

  // Reusable Transaction Template inline form state
  const [isTemplateFormOpen, setIsTemplateFormOpen] = useState(false);
  const [editingTemplateId, setEditingTemplateId] = useState<string | null>(null);
  const [tplDescription, setTplDescription] = useState('');
  const [tplPrice, setTplPrice] = useState<number>(0);
  const [tplCurrency, setTplCurrency] = useState<LineItemCurrency>('USD');
  const [tplDefaultQty, setTplDefaultQty] = useState<number>(1);

  const showToast = useCallback((msg: string, durationMs = 2800) => {
    setActionToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setActionToast('');
      toastTimerRef.current = null;
    }, durationMs);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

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

  const filteredSavedInvoices = useMemo(() => {
    const q = savedDocsSearch.trim().toLowerCase();
    if (!q) return storage.savedInvoices;
    return storage.savedInvoices.filter((doc) => {
      const hay = [
        doc.invoiceNo,
        doc.customerName,
        doc.customerPhone,
        doc.customerAddress,
        doc.invoiceDate,
        doc.itemsSummary,
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [savedDocsSearch, storage.savedInvoices]);

  const savedInvoicesTotals = useMemo(() => {
    return filteredSavedInvoices.reduce(
      (acc, d) => ({
        usd: acc.usd + (Number(d.totalUsd) || 0),
        khr: acc.khr + (Number(d.totalKhr) || 0),
      }),
      { usd: 0, khr: 0 }
    );
  }, [filteredSavedInvoices]);

  const activeTheme = useMemo(
    () => resolveGeneralInvoiceTheme(invoiceData.accentColor),
    [invoiceData.accentColor]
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

  // Insert a transaction template into the current invoice items list
  const handleInsertTemplateItem = (tpl: {
    description: string;
    price: number;
    currency: LineItemCurrency;
    defaultQty: number;
  }) => {
    const cleanDesc = tpl.description.trim();
    if (!cleanDesc) return;
    setInvoiceData((prev) => {
      const existingIdx = prev.items.findIndex(
        (it) =>
          it.description.trim().toLowerCase() === cleanDesc.toLowerCase() &&
          it.currency === tpl.currency &&
          Number(it.price) === Number(tpl.price)
      );
      if (existingIdx >= 0) {
        return {
          ...prev,
          items: prev.items.map((it, idx) =>
            idx === existingIdx
              ? { ...it, qty: (Number(it.qty) || 0) + Math.max(1, tpl.defaultQty || 1) }
              : it
          ),
        };
      }
      const nextItem: GeneralInvoiceLineItem = {
        id: `inv-item-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        description: cleanDesc,
        price: Math.max(0, Number(tpl.price) || 0),
        currency: tpl.currency,
        qty: Math.max(1, Number(tpl.defaultQty) || 1),
      };
      // Replace single blank placeholder row if present
      if (
        prev.items.length === 1 &&
        !prev.items[0].description.trim() &&
        Number(prev.items[0].price || 0) === 0
      ) {
        return { ...prev, items: [nextItem] };
      }
      return { ...prev, items: [...prev.items, nextItem] };
    });
    showToast(`បានបញ្ចូល «${cleanDesc}» ក្នុងវិក្កយបត្រ`, 1800);
  };

  const resetTemplateForm = () => {
    setEditingTemplateId(null);
    setTplDescription('');
    setTplPrice(0);
    setTplCurrency(invoiceData.currencyMode === 'khr' ? 'KHR' : 'USD');
    setTplDefaultQty(1);
    setIsTemplateFormOpen(false);
  };

  const handleOpenEditTemplate = (tpl: GeneralInvoiceItemTemplate) => {
    setEditingTemplateId(tpl.id);
    setTplDescription(tpl.description);
    setTplPrice(tpl.price);
    setTplCurrency(tpl.currency);
    setTplDefaultQty(tpl.defaultQty || 1);
    setIsTemplateFormOpen(true);
  };

  const handleSaveTemplateForm = async () => {
    if (!tplDescription.trim()) {
      showToast('សូមបញ្ចូលឈ្មោះ ឬបរិយាយប្រតិបត្តិការជាមុនសិន!', 2400);
      return;
    }
    const res = await storage.saveItemTemplate({
      id: editingTemplateId || undefined,
      name: tplDescription.trim(),
      description: tplDescription.trim(),
      price: Math.max(0, Number(tplPrice) || 0),
      currency: tplCurrency,
      defaultQty: Math.max(1, Math.round(Number(tplDefaultQty) || 1)),
    });
    if (res) {
      showToast(
        editingTemplateId
          ? `បានកែសម្រួលគំរូ «${res.template.name}» រួចរាល់`
          : `បានរក្សាទុកគំរូ «${res.template.name}» រួចរាល់${res.syncedCloud ? '' : ' (ក្នុងម៉ាស៊ីន)'}`
      );
      resetTemplateForm();
    }
  };

  const handleSaveLineItemAsTemplate = async (item: GeneralInvoiceLineItem) => {
    const desc = item.description.trim();
    if (!desc) {
      showToast('សូមបំពេញបរិយាយមុខទំនិញជាមុនសិន ដើម្បីរក្សាទុកជាគំរូ!', 2400);
      return;
    }
    const existing = storage.itemTemplates.find(
      (t) => t.description.trim().toLowerCase() === desc.toLowerCase()
    );
    const res = await storage.saveItemTemplate({
      id: existing?.id,
      name: desc,
      description: desc,
      price: Math.max(0, Number(item.price) || 0),
      currency: item.currency,
      defaultQty: Math.max(1, Math.round(Number(item.qty) || 1)),
    });
    if (res) {
      showToast(
        existing
          ? `បានធ្វើបច្ចុប្បន្នភាពគំរូ «${desc}» រួចរាល់!`
          : `បានរក្សាទុក «${desc}» ជាគំរូប្រតិបត្តិការរួចរាល់!`
      );
    }
  };

  const handleSaveCurrentInvoiceDoc = async (asNewCopy = false) => {
    const targetDocId = asNewCopy ? null : activeSavedDocId;
    const { doc, syncedCloud } = await storage.saveInvoiceDoc(invoiceData, targetDocId);
    setActiveSavedDocId(doc.id);
    showToast(
      targetDocId
        ? `បានធ្វើបច្ចុប្បន្នភាពឯកសារវិក្កយបត្រ #${doc.invoiceNo}${syncedCloud ? '' : ' (ក្នុងម៉ាស៊ីន)'}`
        : `បានរក្សាទុកវិក្កយបត្រ #${doc.invoiceNo} ជាឯកសាររួចរាល់!${syncedCloud ? '' : ' (ក្នុងម៉ាស៊ីន)'}`
    );
  };

  const handleStartNewInvoiceDoc = () => {
    const nextNo = computeNextInvoiceNo(invoiceData.invoiceNo, storage.savedInvoices);
    setActiveSavedDocId(null);
    setSelectedStudentId('');
    setInvoiceData((prev) => ({
      ...prev,
      customerName: 'អតិថិជនទូទៅ',
      customerPhone: '',
      customerEmail: '',
      customerAddress: '',
      accountNo: '',
      invoiceDate: getTodayDisplayDate(),
      invoiceNo: nextNo,
      items: [createEmptyItem(prev.currencyMode === 'khr' ? 'KHR' : 'USD')],
      discount: 0,
    }));
    setIsSavedDocsOpen(false);
    showToast(`បង្កើតវិក្កយបត្រថ្មី #${nextNo}`, 2000);
  };

  const handleLoadSavedInvoiceDoc = (doc: SavedGeneralInvoiceDoc, triggerPrint = false) => {
    setActiveSavedDocId(doc.id);
    setSelectedStudentId('');
    setInvoiceData({
      ...doc.data,
      items: (doc.data.items || []).map((it) => ({ ...it })),
    });
    setIsSavedDocsOpen(false);
    showToast(`បានបើកវិក្កយបត្រ #${doc.invoiceNo} (${doc.customerName})`, 2400);
    if (triggerPrint) {
      setTimeout(() => handlePrint(), 180);
    }
  };

  const handleDuplicateSavedInvoiceDoc = (doc: SavedGeneralInvoiceDoc) => {
    const nextNo = computeNextInvoiceNo(invoiceData.invoiceNo, storage.savedInvoices);
    setActiveSavedDocId(null);
    setSelectedStudentId('');
    setInvoiceData({
      ...doc.data,
      invoiceNo: nextNo,
      invoiceDate: getTodayDisplayDate(),
      items: (doc.data.items || []).map((it, idx) => ({
        ...it,
        id: `inv-dup-${Date.now()}-${idx}`,
      })),
    });
    setIsSavedDocsOpen(false);
    showToast(`បានចម្លងពី #${doc.invoiceNo} ជាវិក្កយបត្រថ្មី #${nextNo}`, 2400);
  };

  const handleDeleteSavedInvoiceDoc = async (id: string) => {
    await storage.deleteInvoiceDoc(id);
    if (activeSavedDocId === id) setActiveSavedDocId(null);
    setConfirmDeleteDocId(null);
    showToast('បានលុបឯកសារវិក្កយបត្ររួចរាល់', 2200);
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
              background: activeTheme.barBg,
              border: activeTheme.barBorder ? `1px solid ${activeTheme.barBorder}` : 'none',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <AppIcon name="file-text" size={16} style={{ color: activeTheme.barText }} />
          </span>
          <div>
            <div style={{ fontWeight: 800, fontSize: '0.95rem', display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
              <span>វិក្កយបត្រទូទៅ (General Invoice • A5 បញ្ឈរ)</span>
              {activeSavedDocId && (
                <span
                  style={{
                    fontSize: '0.67rem',
                    fontWeight: 700,
                    padding: '0.12rem 0.45rem',
                    borderRadius: '999px',
                    background: 'rgba(16, 185, 129, 0.2)',
                    border: '1px solid rgba(52, 211, 153, 0.5)',
                    color: '#6ee7b7',
                  }}
                >
                  ឯកសារ #{invoiceData.invoiceNo}
                </span>
              )}
            </div>
            <div style={{ fontSize: '0.73rem', color: '#94a3b8' }}>
              {actionToast ? (
                <span style={{ color: '#6ee7b7', fontWeight: 700 }}>✓ {actionToast}</span>
              ) : (
                <>ទំហំ A5 (14.85cm × 21cm) • USD &amp; KHR • គ្មាន VAT/Tax</>
              )}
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
            onClick={() => setIsSavedDocsOpen((v) => !v)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.35rem',
              padding: '0.42rem 0.72rem',
              borderRadius: '8px',
              border: `1px solid ${isSavedDocsOpen ? '#f59e0b' : '#475569'}`,
              background: isSavedDocsOpen ? 'rgba(245, 158, 11, 0.2)' : '#1e293b',
              color: isSavedDocsOpen ? '#fcd34d' : '#f8fafc',
              fontWeight: 700,
              fontSize: '0.78rem',
              cursor: 'pointer',
            }}
            title="មើល បើក កែសម្រួល ឬព្រីនវិក្កយបត្រដែលបានរក្សាទុកទាំងអស់"
          >
            <AppIcon name="folder" size={14} />
            <span>ឯកសារ ({storage.savedInvoices.length})</span>
          </button>

          <button
            type="button"
            onClick={handleStartNewInvoiceDoc}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.3rem',
              padding: '0.42rem 0.65rem',
              borderRadius: '8px',
              border: '1px solid #475569',
              background: '#1e293b',
              color: '#e2e8f0',
              fontWeight: 700,
              fontSize: '0.77rem',
              cursor: 'pointer',
            }}
            title="បង្កើតវិក្កយបត្រថ្មី និងដំឡើងលេខវិក្កយបត្រស្វ័យប្រវត្តិ"
          >
            <AppIcon name="plus" size={13} />
            <span>ថ្មី</span>
          </button>

          <button
            type="button"
            disabled={storage.isSavingDoc}
            onClick={() => handleSaveCurrentInvoiceDoc(false)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.35rem',
              padding: '0.44rem 0.8rem',
              borderRadius: '8px',
              border: 'none',
              background: 'linear-gradient(135deg, #10b981, #059669)',
              color: '#ffffff',
              fontWeight: 800,
              fontSize: '0.79rem',
              cursor: storage.isSavingDoc ? 'wait' : 'pointer',
              opacity: storage.isSavingDoc ? 0.75 : 1,
            }}
            title="រក្សាទុកវិក្កយបត្រនេះជាឯកសារ ដើម្បីចូលមើល ឬព្រីនឡើងវិញពេលក្រោយ"
          >
            <AppIcon name="check" size={14} />
            <span>
              {storage.isSavingDoc
                ? 'កំពុង Save...'
                : activeSavedDocId
                ? 'រក្សាទុកការកែ'
                : 'រក្សាទុកឯកសារ'}
            </span>
          </button>

          {activeSavedDocId && (
            <button
              type="button"
              disabled={storage.isSavingDoc}
              onClick={() => handleSaveCurrentInvoiceDoc(true)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.28rem',
                padding: '0.42rem 0.6rem',
                borderRadius: '8px',
                border: '1px solid rgba(52, 211, 153, 0.45)',
                background: 'rgba(16, 185, 129, 0.14)',
                color: '#6ee7b7',
                fontWeight: 700,
                fontSize: '0.74rem',
                cursor: 'pointer',
              }}
              title="រក្សាទុកជាឯកសារថ្មីមួយច្បាប់ទៀតដោយមិនជាន់លើច្បាប់ដើម"
            >
              <AppIcon name="copy" size={12} />
              <span>Save ថ្មី</span>
            </button>
          )}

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

            {/* Card 2A: Reusable Transaction / Line-Item Templates */}
            <div style={cardStyle}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.35rem' }}>
                <span style={{ fontSize: '0.75rem', fontWeight: 800, color: '#38bdf8', display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                  <AppIcon name="tag" size={13} />
                  <span>គំរូប្រតិបត្តិការ ({storage.itemTemplates.length})</span>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    if (isTemplateFormOpen) {
                      resetTemplateForm();
                    } else {
                      setEditingTemplateId(null);
                      setTplDescription('');
                      setTplPrice(0);
                      setTplCurrency(invoiceData.currencyMode === 'khr' ? 'KHR' : 'USD');
                      setTplDefaultQty(1);
                      setIsTemplateFormOpen(true);
                    }
                  }}
                  style={{
                    padding: '0.16rem 0.46rem',
                    borderRadius: '6px',
                    border: '1px solid rgba(56, 189, 248, 0.45)',
                    background: isTemplateFormOpen ? 'rgba(239, 68, 68, 0.16)' : 'rgba(56, 189, 248, 0.16)',
                    color: isTemplateFormOpen ? '#fca5a5' : '#7dd3fc',
                    fontSize: '0.68rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  {isTemplateFormOpen ? 'បិទទម្រង់' : '+ បង្កើតគំរូថ្មី'}
                </button>
              </div>

              {isTemplateFormOpen && (
                <div
                  style={{
                    background: '#0f172a',
                    border: '1px solid rgba(56, 189, 248, 0.4)',
                    borderRadius: '8px',
                    padding: '0.45rem',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.32rem',
                  }}
                >
                  <div style={{ fontSize: '0.68rem', fontWeight: 700, color: '#7dd3fc' }}>
                    {editingTemplateId ? 'កែសម្រួលគំរូប្រតិបត្តិការ' : 'បន្ថែមគំរូប្រតិបត្តិការថ្មី'}
                  </div>
                  <input
                    type="text"
                    value={tplDescription}
                    onChange={(e) => setTplDescription(e.target.value)}
                    placeholder="ឧ. ថ្លៃសម្ភារៈសិក្សា ឬ ថ្លៃកាតសិស្ស..."
                    style={{ ...fieldStyle, padding: '0.26rem 0.42rem' }}
                  />
                  <div style={{ display: 'grid', gridTemplateColumns: '1.1fr 0.65fr 0.65fr', gap: '0.25rem' }}>
                    <input
                      type="number"
                      min={0}
                      step={tplCurrency === 'USD' ? '0.5' : '500'}
                      value={tplPrice}
                      onChange={(e) => setTplPrice(Number(e.target.value) || 0)}
                      placeholder="តម្លៃ"
                      style={{ ...fieldStyle, padding: '0.24rem 0.38rem' }}
                    />
                    <select
                      value={tplCurrency}
                      onChange={(e) => setTplCurrency(e.target.value as LineItemCurrency)}
                      style={{ ...fieldStyle, padding: '0.24rem 0.28rem' }}
                    >
                      <option value="USD">$</option>
                      <option value="KHR">៛</option>
                    </select>
                    <input
                      type="number"
                      min={1}
                      step={1}
                      value={tplDefaultQty}
                      onChange={(e) => setTplDefaultQty(Math.max(1, Number(e.target.value) || 1))}
                      placeholder="ចំនួន"
                      title="ចំនួនលំនាំដើម"
                      style={{ ...fieldStyle, padding: '0.24rem 0.35rem', textAlign: 'center' }}
                    />
                  </div>
                  <div style={{ display: 'flex', gap: '0.3rem', justifyContent: 'flex-end' }}>
                    <button
                      type="button"
                      onClick={resetTemplateForm}
                      style={{
                        padding: '0.2rem 0.5rem',
                        borderRadius: '5px',
                        border: '1px solid #475569',
                        background: 'transparent',
                        color: '#cbd5e1',
                        fontSize: '0.68rem',
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      បោះបង់
                    </button>
                    <button
                      type="button"
                      disabled={storage.isSavingTemplate}
                      onClick={handleSaveTemplateForm}
                      style={{
                        padding: '0.2rem 0.6rem',
                        borderRadius: '5px',
                        border: 'none',
                        background: '#0284c7',
                        color: '#ffffff',
                        fontSize: '0.69rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      {editingTemplateId ? 'រក្សាទុកការកែ' : 'រក្សាទុកគំរូ'}
                    </button>
                  </div>
                </div>
              )}

              {storage.itemTemplates.length > 0 ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.26rem', maxHeight: '170px', overflowY: 'auto' }}>
                  {storage.itemTemplates.map((tpl) => (
                    <div
                      key={tpl.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.25rem',
                        background: '#0f172a',
                        border: '1px solid #334155',
                        borderRadius: '7px',
                        padding: '0.24rem 0.32rem',
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => handleInsertTemplateItem(tpl)}
                        style={{
                          flex: 1,
                          minWidth: 0,
                          border: 'none',
                          background: 'transparent',
                          color: '#f8fafc',
                          textAlign: 'left',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '0.35rem',
                          padding: '0.08rem 0.15rem',
                        }}
                        title="ចុចដើម្បីបញ្ចូលប្រតិបត្តិការនេះក្នុងវិក្កយបត្រភ្លាម"
                      >
                        <span
                          style={{
                            fontSize: '0.71rem',
                            fontWeight: 700,
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          + {tpl.description}
                        </span>
                        <span
                          style={{
                            fontSize: '0.67rem',
                            fontWeight: 800,
                            color: '#6ee7b7',
                            background: 'rgba(16, 185, 129, 0.14)',
                            padding: '0.08rem 0.35rem',
                            borderRadius: '4px',
                            whiteSpace: 'nowrap',
                            flexShrink: 0,
                          }}
                        >
                          {formatMoneyByCurrency(tpl.price, tpl.currency)}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOpenEditTemplate(tpl)}
                        title="កែសម្រួលគំរូនេះ"
                        style={{
                          padding: '0.18rem 0.28rem',
                          borderRadius: '5px',
                          border: '1px solid #334155',
                          background: 'rgba(148, 163, 184, 0.12)',
                          color: '#cbd5e1',
                          cursor: 'pointer',
                          display: 'inline-flex',
                        }}
                      >
                        <AppIcon name="edit" size={11} />
                      </button>
                      <button
                        type="button"
                        onClick={() => storage.deleteItemTemplate(tpl.id)}
                        title="លុបគំរូនេះ"
                        style={{
                          padding: '0.18rem 0.28rem',
                          borderRadius: '5px',
                          border: '1px solid rgba(239, 68, 68, 0.35)',
                          background: 'rgba(239, 68, 68, 0.12)',
                          color: '#fca5a5',
                          cursor: 'pointer',
                          display: 'inline-flex',
                        }}
                      >
                        <AppIcon name="x" size={11} />
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.32rem' }}>
                  <div style={{ fontSize: '0.67rem', color: '#94a3b8', lineHeight: 1.4 }}>
                    ចុចលើគំរូខាងក្រោមដើម្បីបញ្ចូលភ្លាម ឬចុច Save ទុកប្រើប្រចាំថ្ងៃ៖
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.25rem' }}>
                    {STARTER_INVOICE_ITEM_TEMPLATES.map((st) => (
                      <button
                        key={st.name}
                        type="button"
                        onClick={() => handleInsertTemplateItem(st)}
                        style={{
                          padding: '0.18rem 0.42rem',
                          borderRadius: '6px',
                          border: '1px solid #334155',
                          background: '#0f172a',
                          color: '#e2e8f0',
                          fontSize: '0.67rem',
                          fontWeight: 600,
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.25rem',
                        }}
                        title="ចុចដើម្បីបញ្ចូលក្នុងវិក្កយបត្រ"
                      >
                        <span>+ {st.name}</span>
                        <span style={{ color: '#6ee7b7', fontWeight: 700 }}>
                          {formatMoneyByCurrency(st.price, st.currency)}
                        </span>
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    disabled={storage.isSavingTemplate}
                    onClick={async () => {
                      await storage.seedStarterTemplates();
                      showToast('បានរក្សាទុកគំរូប្រតិបត្តិការដំបូងទាំង ៥ រួចរាល់!');
                    }}
                    style={{
                      padding: '0.24rem 0.5rem',
                      borderRadius: '6px',
                      border: '1px dashed rgba(56, 189, 248, 0.5)',
                      background: 'rgba(56, 189, 248, 0.1)',
                      color: '#7dd3fc',
                      fontSize: '0.68rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    + រក្សាទុកគំរូដំបូងទាំង ៥ នេះទុកប្រើ
                  </button>
                </div>
              )}
            </div>

            {/* Card 2B: Line Items & Exchange Rate */}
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
                    <div style={{ display: 'flex', gap: '0.25rem', alignItems: 'center' }}>
                      <input
                        type="text"
                        value={it.description}
                        onChange={(e) => updateItem(idx, { description: e.target.value })}
                        placeholder={`បរិយាយទំនិញ #${idx + 1}...`}
                        style={{ ...fieldStyle, flex: 1, minWidth: 0, padding: '0.25rem 0.4rem' }}
                      />
                      <button
                        type="button"
                        onClick={() => handleSaveLineItemAsTemplate(it)}
                        title="រក្សាទុកជួរនេះជាគំរូប្រតិបត្តិការសម្រាប់ប្រើលើកក្រោយ"
                        style={{
                          padding: '0.2rem 0.34rem',
                          borderRadius: '5px',
                          border: '1px solid rgba(56, 189, 248, 0.45)',
                          background: 'rgba(56, 189, 248, 0.14)',
                          color: '#7dd3fc',
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                        }}
                      >
                        <AppIcon name="tag" size={11} />
                      </button>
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
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                <div style={{ fontSize: '0.66rem', fontWeight: 700, color: '#94a3b8' }}>
                  ពណ៌ដិត (Classic)
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.25rem', alignItems: 'center' }}>
                  {CLASSIC_COLOR_THEMES.map((c) => (
                    <button
                      key={c.value}
                      type="button"
                      onClick={() => patchData({ accentColor: c.value })}
                      style={{
                        padding: '0.16rem 0.42rem',
                        borderRadius: '5px',
                        border:
                          invoiceData.accentColor === c.value
                            ? '1.5px solid #38bdf8'
                            : '1px solid #475569',
                        background: '#0f172a',
                        color: '#e2e8f0',
                        fontSize: '0.67rem',
                        fontWeight: invoiceData.accentColor === c.value ? 700 : 500,
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.24rem',
                      }}
                    >
                      <span
                        style={{
                          width: '10px',
                          height: '10px',
                          borderRadius: '3px',
                          background: c.value,
                          border: '1px solid rgba(255,255,255,0.25)',
                        }}
                      />
                      {c.label}
                    </button>
                  ))}
                </div>

                <div style={{ fontSize: '0.66rem', fontWeight: 700, color: '#cbd5e1', marginTop: '0.1rem' }}>
                  ពណ៌ស្រាលៗពេញនិយម (Soft Pastel)
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.25rem', alignItems: 'center' }}>
                  {SOFT_COLOR_THEMES.map((c) => {
                    const isSelected =
                      String(invoiceData.accentColor || '').toLowerCase() ===
                      c.value.toLowerCase();
                    return (
                      <button
                        key={c.value}
                        type="button"
                        onClick={() => patchData({ accentColor: c.value })}
                        style={{
                          padding: '0.18rem 0.44rem',
                          borderRadius: '6px',
                          border: isSelected
                            ? '1.5px solid #38bdf8'
                            : `1px solid ${c.barBorder || '#94a3b8'}`,
                          background: c.barBg,
                          color: c.barText,
                          fontSize: '0.67rem',
                          fontWeight: 700,
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.24rem',
                          boxShadow: isSelected
                            ? '0 0 0 2px rgba(56, 189, 248, 0.35)'
                            : 'none',
                        }}
                      >
                        <span
                          style={{
                            width: '8px',
                            height: '8px',
                            borderRadius: '999px',
                            background: c.inkColor,
                          }}
                        />
                        {c.label}
                      </button>
                    );
                  })}
                </div>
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

      {/* SAVED GENERAL INVOICES DOCUMENT LIBRARY DRAWER (.no-print) */}
      {isSavedDocsOpen && (
        <div
          className="no-print"
          onClick={() => setIsSavedDocsOpen(false)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 40,
            background: 'rgba(2, 6, 23, 0.62)',
            display: 'flex',
            justifyContent: 'flex-end',
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: 'min(470px, 96vw)',
              height: '100%',
              background: '#0f172a',
              borderLeft: '1px solid #334155',
              boxShadow: '-12px 0 36px rgba(0, 0, 0, 0.45)',
              display: 'flex',
              flexDirection: 'column',
              color: '#f8fafc',
            }}
          >
            {/* Drawer Header */}
            <div
              style={{
                padding: '0.85rem 1rem',
                borderBottom: '1px solid #1e293b',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '0.5rem',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <span
                  style={{
                    width: '30px',
                    height: '30px',
                    borderRadius: '8px',
                    background: 'rgba(245, 158, 11, 0.18)',
                    color: '#fcd34d',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <AppIcon name="folder" size={15} />
                </span>
                <div>
                  <div style={{ fontSize: '0.9rem', fontWeight: 800 }}>
                    ឯកសារវិក្កយបត្រ ({storage.savedInvoices.length})
                  </div>
                  <div style={{ fontSize: '0.7rem', color: '#94a3b8' }}>
                    ចុចបើកដើម្បីមើល កែសម្រួល ឬព្រីនឡើងវិញ
                  </div>
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                <button
                  type="button"
                  onClick={handleStartNewInvoiceDoc}
                  style={{
                    padding: '0.32rem 0.6rem',
                    borderRadius: '7px',
                    border: 'none',
                    background: '#059669',
                    color: '#ffffff',
                    fontSize: '0.73rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.25rem',
                  }}
                >
                  <AppIcon name="plus" size={12} />
                  <span>ថ្មី</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsSavedDocsOpen(false)}
                  style={{
                    padding: '0.32rem 0.45rem',
                    borderRadius: '7px',
                    border: '1px solid #334155',
                    background: '#1e293b',
                    color: '#cbd5e1',
                    cursor: 'pointer',
                    display: 'inline-flex',
                  }}
                  title="បិទ"
                >
                  <AppIcon name="x" size={14} />
                </button>
              </div>
            </div>

            {/* Search & Summary Bar */}
            <div
              style={{
                padding: '0.65rem 1rem',
                borderBottom: '1px solid #1e293b',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.5rem',
              }}
            >
              <div style={{ position: 'relative' }}>
                <input
                  type="text"
                  value={savedDocsSearch}
                  onChange={(e) => setSavedDocsSearch(e.target.value)}
                  placeholder="ស្វែងរកតាមឈ្មោះអតិថិជន, #លេខ, ថ្ងៃខែ ឬមុខទំនិញ..."
                  style={{
                    ...fieldStyle,
                    padding: '0.45rem 0.65rem',
                    fontSize: '0.78rem',
                    background: '#1e293b',
                    borderColor: '#334155',
                  }}
                />
              </div>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  fontSize: '0.71rem',
                  color: '#94a3b8',
                  flexWrap: 'wrap',
                  gap: '0.35rem',
                }}
              >
                <span>
                  បង្ហាញ <strong style={{ color: '#e2e8f0' }}>{filteredSavedInvoices.length}</strong> ឯកសារ
                </span>
                {filteredSavedInvoices.length > 0 && (
                  <span style={{ color: '#6ee7b7', fontWeight: 700 }}>
                    សរុប៖ {formatMoneyByCurrency(savedInvoicesTotals.usd, 'USD')} •{' '}
                    {formatMoneyByCurrency(savedInvoicesTotals.khr, 'KHR')}
                  </span>
                )}
              </div>
            </div>

            {/* Saved Documents Scrollable List */}
            <div
              style={{
                flex: 1,
                overflowY: 'auto',
                padding: '0.75rem 1rem',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.55rem',
              }}
            >
              {filteredSavedInvoices.length === 0 ? (
                <div
                  style={{
                    textAlign: 'center',
                    padding: '2.5rem 1rem',
                    color: '#94a3b8',
                    fontSize: '0.8rem',
                    lineHeight: 1.6,
                  }}
                >
                  <div style={{ marginBottom: '0.5rem', opacity: 0.6 }}>
                    <AppIcon name="file-text" size={32} />
                  </div>
                  {savedDocsSearch.trim()
                    ? 'រកមិនឃើញឯកសារវិក្កយបត្រដែលត្រូវនឹងពាក្យស្វែងរកទេ។'
                    : 'មិនទាន់មានវិក្កយបត្រដែលបានរក្សាទុកទេ។ ចុចប៊ូតុង «រក្សាទុកឯកសារ» នៅរបារខាងលើដើម្បីរក្សាទុកវិក្កយបត្របច្ចុប្បន្ន!'}
                </div>
              ) : (
                filteredSavedInvoices.map((doc) => {
                  const docTheme = resolveGeneralInvoiceTheme(doc.accentColor);
                  const isActive = activeSavedDocId === doc.id;
                  const isConfirmDel = confirmDeleteDocId === doc.id;
                  return (
                    <div
                      key={doc.id}
                      style={{
                        background: isActive ? 'rgba(37, 99, 235, 0.14)' : '#1e293b',
                        border: isActive
                          ? '1.5px solid #38bdf8'
                          : '1px solid #334155',
                        borderLeft: `4px solid ${docTheme.barBg}`,
                        borderRadius: '10px',
                        padding: '0.62rem 0.72rem',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '0.4rem',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.5rem' }}>
                        <div style={{ minWidth: 0 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
                            <span
                              style={{
                                fontSize: '0.7rem',
                                fontWeight: 800,
                                padding: '0.1rem 0.42rem',
                                borderRadius: '5px',
                                background: docTheme.barBg,
                                color: docTheme.barText,
                                border: docTheme.barBorder ? `1px solid ${docTheme.barBorder}` : 'none',
                              }}
                            >
                              #{doc.invoiceNo}
                            </span>
                            <span style={{ fontSize: '0.82rem', fontWeight: 800, color: '#f8fafc' }}>
                              {doc.customerName}
                            </span>
                            {isActive && (
                              <span
                                style={{
                                  fontSize: '0.64rem',
                                  fontWeight: 700,
                                  color: '#7dd3fc',
                                  background: 'rgba(56, 189, 248, 0.16)',
                                  padding: '0.08rem 0.36rem',
                                  borderRadius: '999px',
                                }}
                              >
                                កំពុងបើក
                              </span>
                            )}
                          </div>
                          <div style={{ fontSize: '0.69rem', color: '#94a3b8', marginTop: '0.18rem' }}>
                            {doc.invoiceDate}
                            {doc.customerPhone ? ` • ${doc.customerPhone}` : ''}
                            {doc.customerAddress ? ` • ${doc.customerAddress}` : ''}
                          </div>
                        </div>

                        <div style={{ textAlign: 'right', flexShrink: 0 }}>
                          {(doc.currencyMode === 'usd' || doc.currencyMode === 'both') && (
                            <div style={{ fontSize: '0.84rem', fontWeight: 900, color: '#6ee7b7' }}>
                              {formatMoneyByCurrency(doc.totalUsd, 'USD')}
                            </div>
                          )}
                          {(doc.currencyMode === 'khr' || doc.currencyMode === 'both') && (
                            <div
                              style={{
                                fontSize: doc.currencyMode === 'khr' ? '0.84rem' : '0.7rem',
                                fontWeight: doc.currencyMode === 'khr' ? 900 : 700,
                                color: doc.currencyMode === 'khr' ? '#6ee7b7' : '#cbd5e1',
                              }}
                            >
                              {formatMoneyByCurrency(doc.totalKhr, 'KHR')}
                            </div>
                          )}
                        </div>
                      </div>

                      {doc.itemsSummary && (
                        <div
                          style={{
                            fontSize: '0.71rem',
                            color: '#cbd5e1',
                            background: 'rgba(15, 23, 42, 0.65)',
                            borderRadius: '6px',
                            padding: '0.26rem 0.45rem',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                          title={doc.itemsSummary}
                        >
                          {doc.itemCount} មុខ៖ {doc.itemsSummary}
                        </div>
                      )}

                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.32rem', flexWrap: 'wrap', marginTop: '0.1rem' }}>
                        <button
                          type="button"
                          onClick={() => handleLoadSavedInvoiceDoc(doc, false)}
                          style={{
                            padding: '0.24rem 0.56rem',
                            borderRadius: '6px',
                            border: 'none',
                            background: '#2563eb',
                            color: '#ffffff',
                            fontSize: '0.71rem',
                            fontWeight: 700,
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.25rem',
                          }}
                        >
                          <AppIcon name="eye" size={12} />
                          <span>បើកមើល / កែ</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleLoadSavedInvoiceDoc(doc, true)}
                          style={{
                            padding: '0.24rem 0.52rem',
                            borderRadius: '6px',
                            border: '1px solid #475569',
                            background: '#0f172a',
                            color: '#e2e8f0',
                            fontSize: '0.71rem',
                            fontWeight: 700,
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.25rem',
                          }}
                        >
                          <AppIcon name="printer" size={12} />
                          <span>ព្រីន</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDuplicateSavedInvoiceDoc(doc)}
                          style={{
                            padding: '0.24rem 0.5rem',
                            borderRadius: '6px',
                            border: '1px solid #475569',
                            background: '#0f172a',
                            color: '#cbd5e1',
                            fontSize: '0.7rem',
                            fontWeight: 600,
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.22rem',
                          }}
                          title="ចម្លងបង្កើតជាវិក្កយបត្រថ្មី"
                        >
                          <AppIcon name="copy" size={11} />
                          <span>ចម្លងថ្មី</span>
                        </button>

                        {isConfirmDel ? (
                          <div style={{ marginLeft: 'auto', display: 'inline-flex', gap: '0.25rem' }}>
                            <button
                              type="button"
                              onClick={() => handleDeleteSavedInvoiceDoc(doc.id)}
                              style={{
                                padding: '0.22rem 0.5rem',
                                borderRadius: '6px',
                                border: 'none',
                                background: '#dc2626',
                                color: '#ffffff',
                                fontSize: '0.69rem',
                                fontWeight: 700,
                                cursor: 'pointer',
                              }}
                            >
                              បញ្ជាក់លុប
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteDocId(null)}
                              style={{
                                padding: '0.22rem 0.42rem',
                                borderRadius: '6px',
                                border: '1px solid #475569',
                                background: 'transparent',
                                color: '#cbd5e1',
                                fontSize: '0.69rem',
                                cursor: 'pointer',
                              }}
                            >
                              ទេ
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteDocId(doc.id)}
                            style={{
                              marginLeft: 'auto',
                              padding: '0.24rem 0.42rem',
                              borderRadius: '6px',
                              border: '1px solid rgba(239, 68, 68, 0.35)',
                              background: 'rgba(239, 68, 68, 0.12)',
                              color: '#fca5a5',
                              fontSize: '0.7rem',
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                            }}
                            title="លុបឯកសារវិក្កយបត្រនេះ"
                          >
                            <AppIcon name="trash" size={12} />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>,
    document.body
  );
}

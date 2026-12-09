"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  formatDMYSlash,
  formatKhmerFullDate,
  formatRiels,
  resolveReceiptBannerSrc,
} from '@/utils/paymentBilling';
import ReceiptSignature from './receipts/ReceiptSignature';
import MailMergeTextBoxLayer from './receipts/MailMergeTextBoxLayer';
import MailMergeTextBoxSidebar from './receipts/MailMergeTextBoxSidebar';
import {
  MailMergeLayoutConfig,
  MailMergeTextBox,
  buildReceiptMergeContext,
  createDefaultMailMergeLayout,
  loadSavedMailMergeLayout,
  normalizeMailMergeLayout,
  saveMailMergeLayout,
} from '@/utils/mailMergeTextBoxes';
import OfficialReceiptCard, {
  OfficialReceiptItem,
  RECEIPT_FIELD_META,
  ReceiptCardSharedProps,
  ReceiptFieldKey,
  ReceiptFieldStyle,
  ReceiptFieldStylesMap,
  ReceiptOrientation,
  ReceiptTemplateId,
} from './OfficialReceiptCard';
import {
  BUILTIN_RICH_FONT_CHOICES,
  formatLocalFontFamilyCss,
} from '@/components/scores/certificateRichText';
import {
  ModernNavyReceiptCard,
  ModernRoyalReceiptCard,
  ModernTealReceiptCard,
  RECEIPT_TEMPLATE_OPTIONS,
} from './receipts/ModernReceiptCards';
import { AppIcon } from './AppIcons';
import PrintExportControls from '@/components/print/PrintExportControls';
import {
  PrintSinglePageNavBar,
  PrintSinglePageToggle,
} from '@/components/print/PrintSinglePageControls';
import { collectPrintSheetElements } from '@/utils/printExport';
import PrintStyleSidebar, { usePrintSidebarFocus } from '@/components/print/PrintStyleSidebar';
import PrintInteractiveSheet, {
  PrintSelectedArea,
  PrintTableOverrideStyles,
} from '@/components/print/PrintInteractiveSheet';
import {
  usePrintDocumentStyle,
  useTableSelection,
} from '@/components/print/printStylePresets';

export type ReceiptPrintLayout = 'a4_4up_landscape' | 'a5_2up_portrait';

const RECEIPT_FIELD_STYLES_STORAGE_KEY = 'bsis_receipt_field_styles_v1';

const RECEIPT_FIELD_COLOR_SWATCHES: Array<{ label: string; value: string }> = [
  { label: 'ខ្មៅ', value: '#000000' },
  { label: 'ខៀវ', value: '#1e3a8a' },
  { label: 'ក្រហម', value: '#b91c1c' },
  { label: 'ត្នោត', value: '#9b3a24' },
  { label: 'បៃតង', value: '#0f766e' },
];

const LAYOUT_SPECS: Record<
  ReceiptPrintLayout,
  {
    label: string;
    shortLabel: string;
    orientation: ReceiptOrientation;
    perPage: 2 | 4;
    cols: 1 | 2;
    rows: 2;
    slotW: string;
    slotH: string;
    slotWPx: number;
    slotHPx: number;
    sheetW: string;
    sheetH: string;
    sheetWPx: number;
    sheetHPx: number;
    pageCss: string;
    hint: string;
  }
> = {
  a4_4up_landscape: {
    label: 'A4 ផ្ដេក (4/ទំព័រ)',
    shortLabel: 'A4 ផ្ដេក 4/ទំព័រ',
    orientation: 'landscape',
    perPage: 4,
    cols: 2,
    rows: 2,
    slotW: '14.85cm',
    slotH: '10.5cm',
    slotWPx: 561.26,
    slotHPx: 396.85,
    sheetW: '29.7cm',
    sheetH: '21cm',
    sheetWPx: 1122.52,
    sheetHPx: 793.7,
    pageCss: '@page { size: A4 landscape; margin: 0; }',
    hint: 'A4 ផ្ដេក • 4 វិក្កយបត្រ/ទំព័រ (14.85cm × 10.5cm)',
  },
  a5_2up_portrait: {
    label: 'A5 បញ្ឈរ (2/ទំព័រ)',
    shortLabel: 'A5 បញ្ឈរ 2/ទំព័រ',
    orientation: 'landscape',
    perPage: 2,
    cols: 1,
    rows: 2,
    slotW: '14.8cm',
    slotH: '10.5cm',
    slotWPx: 559.37,
    slotHPx: 396.85,
    sheetW: '14.8cm',
    sheetH: '21cm',
    sheetWPx: 559.37,
    sheetHPx: 793.7,
    pageCss: '@page { size: A5 portrait; margin: 0; }',
    hint: 'A5 បញ្ឈរ • 2 វិក្កយបត្រ/ទំព័រ (14.8cm × 10.5cm)',
  },
};

export type PrintDocPayload =
  | {
      type: 'receipt';
      payment: any;
      student: any;
      roomAndTeacher: string;
      classCode?: string;
      courseName?: string;
      teacherShortCode?: string;
    }
  | {
      type: 'receipt_batch';
      items: OfficialReceiptItem[];
      title?: string;
    }
  | {
      type: 'due_notice';
      billing: {
        student: any;
        roomAndTeacher: string;
        monthlyFee: number;
        enrollDateStr: string;
        dueDateStr: string;
        monthsDue: number;
        overdueDays: number;
        daysRemaining?: number;
        statusKey?: string;
        amountDue: number;
      };
    };

interface PaymentPrintModalProps {
  doc: PrintDocPayload | null;
  schoolName: string;
  schoolPhone?: string;
  schoolAddress?: string;
  cashierName?: string;
  cashierSignatureUrl?: string;
  headerLogoUrl?: string;
  paymentNote?: string;
  onMarkAsPrinted?: (paymentIds: string[]) => Promise<void> | void;
  onSaveSignatureUrl?: (signatureUrl: string) => Promise<void> | void;
  onClose: () => void;
}

function renderReceiptCardByTemplate(
  templateId: ReceiptTemplateId,
  cardProps: ReceiptCardSharedProps
) {
  switch (templateId) {
    case 'modern_navy':
      return <ModernNavyReceiptCard {...cardProps} />;
    case 'modern_teal':
      return <ModernTealReceiptCard {...cardProps} />;
    case 'modern_royal':
      return <ModernRoyalReceiptCard {...cardProps} />;
    case 'classic':
    default:
      return <OfficialReceiptCard {...cardProps} />;
  }
}

function getItemClassCodes(item: OfficialReceiptItem): string[] {
  const raw =
    item.classCode ||
    item.payment?.className ||
    (item.roomAndTeacher ? item.roomAndTeacher.split('(')[0] : '') ||
    '';
  return String(raw)
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

export default function PaymentPrintModal({
  doc,
  schoolName,
  schoolPhone,
  schoolAddress,
  cashierName,
  cashierSignatureUrl,
  headerLogoUrl,
  paymentNote,
  onMarkAsPrinted,
  onSaveSignatureUrl,
  onClose,
}: PaymentPrintModalProps) {
  const [templateId, setTemplateId] = useState<ReceiptTemplateId>('classic');
  const [printLayout, setPrintLayout] = useState<ReceiptPrintLayout>('a4_4up_landscape');
  const [showCutLines, setShowCutLines] = useState(true);
  const [showAmount, setShowAmount] = useState(true);
  const [showSignature, setShowSignature] = useState(true);
  const [prePrintedOnly, setPrePrintedOnly] = useState(false);
  const [hasTriggeredPrint, setHasTriggeredPrint] = useState(false);
  const [isMarkingPrinted, setIsMarkingPrinted] = useState(false);
  const [previewScale, setPreviewScale] = useState(1);

  // Print Modal In-Place Filters & Class Sorting
  const [filterClass, setFilterClass] = useState('all');
  const [filterDate, setFilterDate] = useState('all');
  const [filterShift, setFilterShift] = useState('all');
  const [sortByClass, setSortByClass] = useState(true);

  // Inline Google Drive Signature Link Editor & Left Sidebar toggle
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [draftSignatureUrl, setDraftSignatureUrl] = useState(cashierSignatureUrl || '');
  const [isSavingSignature, setIsSavingSignature] = useState(false);
  const [singlePageView, setSinglePageView] = useState(false);
  const [activePageIdx, setActivePageIdx] = useState(0);
  const portalRootRef = useRef<HTMLDivElement>(null);

  // Per-Textbox Font Family & Font Size customization
  const [fieldStyles, setFieldStyles] = useState<ReceiptFieldStylesMap>({});
  const [activeField, setActiveField] = useState<ReceiptFieldKey>('studentName');
  const [localPcFonts, setLocalPcFonts] = useState<string[]>([]);
  const [isLoadingPcFonts, setIsLoadingPcFonts] = useState(false);
  const [customFieldFontInput, setCustomFieldFontInput] = useState('');
  const [mailMergeLayout, setMailMergeLayout] = useState<MailMergeLayoutConfig>(() =>
    createDefaultMailMergeLayout('receipt')
  );
  const [selectedMailMergeBoxId, setSelectedMailMergeBoxId] = useState<string | null>(null);

  useEffect(() => {
    const saved = loadSavedMailMergeLayout('receipt');
    setMailMergeLayout(saved);
    setSelectedMailMergeBoxId(saved.boxes[0]?.id || null);
  }, []);

  const printStyle = usePrintDocumentStyle('receipt', Boolean(doc));
  const tableSelection = useTableSelection(Boolean(doc));
  const { focusRequest, requestFocus } = usePrintSidebarFocus();

  const handleSelectReceiptField = useCallback(
    (field: ReceiptFieldKey) => {
      setActiveField(field);
      setIsSidebarOpen(true);
      requestFocus('doc', 'receipt-textboxes');
    },
    [requestFocus]
  );

  const handleAreaSelected = useCallback(
    (area: PrintSelectedArea) => {
      setIsSidebarOpen(true);
      if (area.kind === 'table') {
        requestFocus('table', 'table-cell');
      } else if (area.kind === 'section') {
        requestFocus('doc', area.sectionId || 'template');
      } else if (area.kind === 'heading') {
        requestFocus('typography', 'font-size');
      } else {
        requestFocus('typography', 'font-family');
      }
    },
    [requestFocus]
  );

  useEffect(() => {
    setDraftSignatureUrl(cashierSignatureUrl || '');
  }, [cashierSignatureUrl]);

  // Restore saved template & layout preferences
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const savedTpl = localStorage.getItem('bsis_receipt_template') as ReceiptTemplateId | null;
      if (savedTpl && ['classic', 'modern_navy', 'modern_teal', 'modern_royal'].includes(savedTpl)) {
        setTemplateId(savedTpl);
      }
      const savedLayout = localStorage.getItem('bsis_receipt_layout') as ReceiptPrintLayout | null;
      if (savedLayout && savedLayout in LAYOUT_SPECS) {
        setPrintLayout(savedLayout);
      }
      const savedPrePrinted = localStorage.getItem('bsis_receipt_preprinted_only');
      if (savedPrePrinted === '1') {
        setPrePrintedOnly(true);
      }
      const savedFieldStylesRaw = localStorage.getItem(RECEIPT_FIELD_STYLES_STORAGE_KEY);
      if (savedFieldStylesRaw) {
        const parsed = JSON.parse(savedFieldStylesRaw);
        if (parsed && typeof parsed === 'object') {
          setFieldStyles(parsed as ReceiptFieldStylesMap);
        }
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const persistFieldStyles = (next: ReceiptFieldStylesMap) => {
    try {
      localStorage.setItem(RECEIPT_FIELD_STYLES_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  };

  const patchReceiptFieldStyle = (
    key: ReceiptFieldKey,
    patch: Partial<ReceiptFieldStyle>
  ) => {
    setFieldStyles((prev) => {
      const merged: ReceiptFieldStyle = { ...(prev[key] || {}), ...patch };
      (Object.keys(merged) as Array<keyof ReceiptFieldStyle>).forEach((k) => {
        if (merged[k] === undefined || merged[k] === '') {
          delete merged[k];
        }
      });
      const next: ReceiptFieldStylesMap = { ...prev };
      if (Object.keys(merged).length === 0) {
        delete next[key];
      } else {
        next[key] = merged;
      }
      persistFieldStyles(next);
      return next;
    });
  };

  const resetReceiptFieldStyle = (key: ReceiptFieldKey) => {
    setFieldStyles((prev) => {
      if (!prev[key]) return prev;
      const next: ReceiptFieldStylesMap = { ...prev };
      delete next[key];
      persistFieldStyles(next);
      return next;
    });
  };

  const resetAllReceiptFieldStyles = () => {
    setFieldStyles({});
    persistFieldStyles({});
  };

  const handleLoadLocalPcFonts = async () => {
    if (typeof window === 'undefined') return;
    const queryFn = (window as any).queryLocalFonts;
    if (typeof queryFn !== 'function') return;
    setIsLoadingPcFonts(true);
    try {
      const list = await queryFn();
      const set = new Set<string>();
      for (const f of list || []) {
        if (f && typeof f.family === 'string' && f.family.trim()) {
          set.add(f.family.trim());
        }
      }
      setLocalPcFonts(Array.from(set).sort((a, b) => a.localeCompare(b)));
    } catch {
      // ignore permission denial
    } finally {
      setIsLoadingPcFonts(false);
    }
  };

  const handleTogglePrePrintedOnly = (checked: boolean) => {
    setPrePrintedOnly(checked);
    try {
      localStorage.setItem('bsis_receipt_preprinted_only', checked ? '1' : '0');
    } catch {
      // ignore
    }
  };

  const handleSelectTemplate = (next: ReceiptTemplateId) => {
    setTemplateId(next);
    try {
      localStorage.setItem('bsis_receipt_template', next);
    } catch {
      // ignore
    }
  };

  const handleSelectLayout = (next: ReceiptPrintLayout) => {
    setPrintLayout(next);
    try {
      localStorage.setItem('bsis_receipt_layout', next);
    } catch {
      // ignore
    }
  };

  // Reset modal-local filters whenever a new doc/batch opens
  useEffect(() => {
    setHasTriggeredPrint(false);
    setFilterClass('all');
    setFilterDate('all');
    setFilterShift('all');
  }, [doc]);

  useEffect(() => {
    if (!doc) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (tableSelection.selectedCoords.length > 0) {
          tableSelection.clearSelection();
          return;
        }
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [doc, onClose, tableSelection]);

  const activeSpec = LAYOUT_SPECS[printLayout];

  useEffect(() => {
    if (!doc || doc.type === 'due_notice') return;
    const updateScale = () => {
      const sideOffset = isSidebarOpen && window.innerWidth >= 960 ? 396 : 48;
      const availWidth = Math.max(300, window.innerWidth - sideOffset);
      const nextScale = Math.min(1, availWidth / activeSpec.sheetWPx);
      setPreviewScale(nextScale);
    };
    updateScale();
    window.addEventListener('resize', updateScale);
    return () => window.removeEventListener('resize', updateScale);
  }, [doc, activeSpec.sheetWPx, isSidebarOpen]);

  const rawReceiptItems: OfficialReceiptItem[] = useMemo(() => {
    if (!doc) return [];
    if (doc.type === 'receipt') {
      return [
        {
          payment: doc.payment,
          student: doc.student,
          roomAndTeacher: doc.roomAndTeacher,
          classCode: doc.classCode,
          courseName: doc.courseName,
          teacherShortCode: doc.teacherShortCode,
        },
      ];
    }
    if (doc.type === 'receipt_batch') {
      return doc.items;
    }
    return [];
  }, [doc]);

  // Distinct Class / Date / Shift Filter Options inside the Print Preview
  const modalClassOptions = useMemo(() => {
    const counts = new Map<string, number>();
    rawReceiptItems.forEach((item) => {
      const codes = getItemClassCodes(item);
      if (codes.length === 0) {
        counts.set('គ្មានថ្នាក់', (counts.get('គ្មានថ្នាក់') || 0) + 1);
      } else {
        codes.forEach((c) => counts.set(c, (counts.get(c) || 0) + 1));
      }
    });
    return Array.from(counts.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [rawReceiptItems]);

  const modalDateOptions = useMemo(() => {
    const counts = new Map<string, number>();
    rawReceiptItems.forEach((item) => {
      const d = String(item.payment?.paymentDate || '').trim();
      if (d) counts.set(d, (counts.get(d) || 0) + 1);
    });
    return Array.from(counts.entries()).sort((a, b) => b[0].localeCompare(a[0]));
  }, [rawReceiptItems]);

  const modalShiftOptions = useMemo(() => {
    const counts = new Map<string, number>();
    rawReceiptItems.forEach((item) => {
      const s = String(item.payment?.shift || item.student?.shift || '').trim();
      if (s) counts.set(s, (counts.get(s) || 0) + 1);
    });
    return Array.from(counts.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [rawReceiptItems]);

  const filteredReceiptItems = useMemo(() => {
    const filtered = rawReceiptItems.filter((item) => {
      if (filterClass !== 'all') {
        const codes = getItemClassCodes(item);
        if (filterClass === 'គ្មានថ្នាក់') {
          if (codes.length > 0) return false;
        } else if (!codes.includes(filterClass)) {
          return false;
        }
      }
      if (filterDate !== 'all') {
        const d = String(item.payment?.paymentDate || '').trim();
        if (d !== filterDate) return false;
      }
      if (filterShift !== 'all') {
        const s = String(item.payment?.shift || item.student?.shift || '').trim();
        if (s !== filterShift) return false;
      }
      return true;
    });

    if (!sortByClass) return filtered;
    return [...filtered].sort((a, b) => {
      const ca = getItemClassCodes(a)[0] || 'ZZZ';
      const cb = getItemClassCodes(b)[0] || 'ZZZ';
      if (ca !== cb) return ca.localeCompare(cb);
      const na = String(a.student?.fullName || a.payment?.studentName || '');
      const nb = String(b.student?.fullName || b.payment?.studentName || '');
      return na.localeCompare(nb);
    });
  }, [rawReceiptItems, filterClass, filterDate, filterShift, sortByClass]);

  const receiptPages = useMemo(() => {
    const pages: OfficialReceiptItem[][] = [];
    const step = activeSpec.perPage;
    for (let i = 0; i < filteredReceiptItems.length; i += step) {
      pages.push(filteredReceiptItems.slice(i, i + step));
    }
    return pages;
  }, [filteredReceiptItems, activeSpec.perPage]);

  useEffect(() => {
    setActivePageIdx((prev) =>
      filteredReceiptItems.length === 0
        ? 0
        : Math.min(prev, filteredReceiptItems.length - 1)
    );
  }, [filteredReceiptItems.length]);

  const unprintedPaymentIds = useMemo(
    () =>
      filteredReceiptItems
        .filter((it) => it.payment?.id && it.payment?.printStatus !== 'printed')
        .map((it) => String(it.payment.id)),
    [filteredReceiptItems]
  );

  if (!doc || typeof window === 'undefined') return null;

  const isReceiptMode = doc.type === 'receipt' || doc.type === 'receipt_batch';
  const effectiveSignatureUrl = draftSignatureUrl.trim();
  const hasActiveModalFilter =
    filterClass !== 'all' || filterDate !== 'all' || filterShift !== 'all';

  const handlePrint = () => {
    if (isReceiptMode) {
      if (filteredReceiptItems.length === 0) return;
      setHasTriggeredPrint(true);
      document.body.classList.add('printing-receipt-a4');

      let styleEl = document.getElementById('bsis-a4-landscape-page-rule');
      if (!styleEl) {
        styleEl = document.createElement('style');
        styleEl.id = 'bsis-a4-landscape-page-rule';
        document.head.appendChild(styleEl);
      }
      styleEl.textContent = activeSpec.pageCss;

      const cleanup = () => {
        document.body.classList.remove('printing-receipt-a4');
        const el = document.getElementById('bsis-a4-landscape-page-rule');
        if (el) el.remove();
      };
      window.addEventListener('afterprint', cleanup, { once: true });
      setTimeout(() => {
        window.print();
        setTimeout(cleanup, 2000);
      }, 80);
      return;
    }

    document.body.classList.add('printing-payment-doc');
    const cleanup = () => document.body.classList.remove('printing-payment-doc');
    window.addEventListener('afterprint', cleanup, { once: true });
    setTimeout(() => {
      window.print();
      setTimeout(cleanup, 1500);
    }, 60);
  };

  const handleMarkBatchPrinted = async () => {
    if (!onMarkAsPrinted || unprintedPaymentIds.length === 0) return;
    setIsMarkingPrinted(true);
    try {
      await onMarkAsPrinted(unprintedPaymentIds);
      if (!hasActiveModalFilter || unprintedPaymentIds.length >= rawReceiptItems.length) {
        onClose();
      }
    } finally {
      setIsMarkingPrinted(false);
    }
  };

  const handleSaveSignatureClick = async (nextUrl?: string) => {
    if (!onSaveSignatureUrl) return;
    const urlToSave = (nextUrl !== undefined ? nextUrl : draftSignatureUrl).trim();
    setIsSavingSignature(true);
    try {
      setDraftSignatureUrl(urlToSave);
      await onSaveSignatureUrl(urlToSave);
    } finally {
      setIsSavingSignature(false);
    }
  };

  const renderReceiptSheets = () => {
    if (filteredReceiptItems.length === 0) {
      return (
        <div
          className="no-print"
          style={{
            padding: '2.5rem 1.5rem',
            borderRadius: '14px',
            background: 'rgba(15, 23, 42, 0.85)',
            border: '1px solid rgba(255, 255, 255, 0.14)',
            color: '#cbd5e1',
            textAlign: 'center',
            fontSize: '0.92rem',
          }}
        >
          មិនមានវិក្កយបត្រត្រូវតាមលក្ខខណ្ឌច្រោះនេះទេ។ សូមប្តូរ ឬចុច «សម្អាតច្រោះ»។
        </div>
      );
    }

    const slotW = activeSpec.slotW;
    const slotH = activeSpec.slotH;
    const singleSlotWPx = activeSpec.slotWPx;
    const singleSlotHPx = activeSpec.slotHPx;
    const singleCardScale = Math.min(
      1.35,
      Math.max(0.75, previewScale * (activeSpec.perPage === 4 ? 1.65 : 1.12))
    );
    const activeSingleItem =
      filteredReceiptItems[Math.min(activePageIdx, filteredReceiptItems.length - 1)];

    return (
      <>
        {singlePageView && activeSingleItem && (
          <div
            className="no-print"
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: '0.9rem',
              width: '100%',
            }}
          >
            <PrintSinglePageNavBar
              unitLabel="ឈ្មោះ"
              prevLabel="មុន"
              nextLabel="បន្ទាប់"
              activeIdx={activePageIdx}
              pages={filteredReceiptItems.map((it, idx) => {
                const name = it.student?.fullName || it.payment?.studentName || `សិស្ស ${idx + 1}`;
                const cls = getItemClassCodes(it).join(', ');
                const amt =
                  it.payment?.amount !== undefined && it.payment?.amount !== null
                    ? formatRiels(Number(it.payment.amount))
                    : '';
                return {
                  key: String(it.payment?.id || `single-rcp-${idx}`),
                  label: [name, cls, amt].filter(Boolean).join(' • '),
                };
              })}
              onChangeIdx={setActivePageIdx}
            />

            <div
              style={{
                fontSize: '0.82rem',
                color: '#cbd5e1',
                fontWeight: 700,
              }}
            >
              ឈ្មោះទី {activePageIdx + 1} / {filteredReceiptItems.length} —{' '}
              <span style={{ color: '#f8fafc' }}>
                {activeSingleItem.student?.fullName ||
                  activeSingleItem.payment?.studentName ||
                  'វិក្កយបត្រ'}
              </span>
            </div>

            <div
              style={{
                width: `${singleSlotWPx * singleCardScale}px`,
                height: `${singleSlotHPx * singleCardScale}px`,
                position: 'relative',
                boxShadow: '0 20px 45px rgba(0, 0, 0, 0.42)',
                borderRadius: '6px',
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  width: slotW,
                  height: slotH,
                  transform: `scale(${singleCardScale})`,
                  transformOrigin: 'top left',
                }}
              >
                <PrintInteractiveSheet
                  id="single-item-export-card"
                  scopeId="receipt-print"
                  pageIdx={0}
                  styleConfig={printStyle.styleConfig}
                  tableSelection={tableSelection}
                  onCellSelected={() => setIsSidebarOpen(true)}
                  onAreaSelected={handleAreaSelected}
                  style={{
                    width: slotW,
                    height: slotH,
                    background: '#ffffff',
                    overflow: 'hidden',
                  }}
                >
                  {(() => {
                    const cardProps: ReceiptCardSharedProps = {
                      item: activeSingleItem,
                      orientation: activeSpec.orientation,
                      slotW,
                      slotH,
                      schoolPhone,
                      schoolAddress,
                      cashierName,
                      cashierSignatureUrl: effectiveSignatureUrl,
                      headerLogoUrl,
                      showAmount,
                      showSignature,
                      prePrintedOnly: templateId === 'classic' ? prePrintedOnly : false,
                      showCutRight: false,
                      showCutBottom: false,
                      fieldStyles,
                      activeField,
                      onSelectField: handleSelectReceiptField,
                    };
                    return renderReceiptSlotWithMailMerge(cardProps, singleCardScale);
                  })()}
                </PrintInteractiveSheet>
              </div>
            </div>
          </div>
        )}

      <div
        className={`receipt-a4-sheets-container${singlePageView ? ' report-card-hidden-screen' : ''}`}
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: '1.25rem',
        }}
      >
        {receiptPages.map((pageItems, pageIdx) => (
          <div
            key={`sheet-${pageIdx}`}
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: '0.4rem',
            }}
          >
            <div
              className="no-print"
              style={{
                fontSize: '0.8rem',
                color: 'rgba(255,255,255,0.85)',
                fontWeight: 600,
              }}
            >
              ទំព័រទី {pageIdx + 1} / {receiptPages.length} ({activeSpec.shortLabel} • {pageItems.length} វិក្កយបត្រ)
            </div>

            <div
              className="receipt-a4-preview-scale"
              style={{
                width: `${activeSpec.sheetWPx * previewScale}px`,
                height: `${activeSpec.sheetHPx * previewScale}px`,
                overflow: 'visible',
              }}
            >
              <PrintInteractiveSheet
                scopeId="receipt-print"
                pageIdx={pageIdx}
                styleConfig={printStyle.styleConfig}
                tableSelection={tableSelection}
                onCellSelected={() => setIsSidebarOpen(true)}
                onAreaSelected={handleAreaSelected}
                className="receipt-a4-sheet"
                data-print-grid="true"
                style={{
                  width: activeSpec.sheetW,
                  height: activeSpec.sheetH,
                  background: '#ffffff',
                  display: 'grid',
                  gridTemplateColumns:
                    activeSpec.cols === 2 ? `${slotW} ${slotW}` : slotW,
                  gridTemplateRows: `${slotH} ${slotH}`,
                  boxShadow: '0 20px 45px rgba(0, 0, 0, 0.35)',
                  borderRadius: '4px',
                  overflow: 'hidden',
                  transformOrigin: 'top left',
                  transform: previewScale < 1 ? `scale(${previewScale})` : 'none',
                }}
              >
                {Array.from({ length: activeSpec.perPage }, (_, slotIdx) => {
                  const slotItem = pageItems[slotIdx];
                  const isLeftCol = activeSpec.cols === 2 && slotIdx % 2 === 0;
                  const isTopRow = slotIdx < activeSpec.cols;

                  if (!slotItem) {
                    return (
                      <div
                        key={`empty-${pageIdx}-${slotIdx}`}
                        style={{
                          width: slotW,
                          height: slotH,
                          boxSizing: 'border-box',
                          background: '#ffffff',
                          borderRight:
                            showCutLines && isLeftCol ? '0.45pt dashed #e2e8f0' : 'none',
                          borderBottom:
                            showCutLines && isTopRow ? '0.45pt dashed #e2e8f0' : 'none',
                        }}
                      />
                    );
                  }

                  return (
                    <React.Fragment key={slotItem.payment?.id || `slot-${pageIdx}-${slotIdx}`}>
                      {renderReceiptSlotWithMailMerge(
                        {
                          item: slotItem,
                          orientation: activeSpec.orientation,
                          slotW,
                          slotH,
                          schoolPhone,
                          schoolAddress,
                          cashierName,
                          cashierSignatureUrl: effectiveSignatureUrl,
                          headerLogoUrl,
                          showAmount,
                          showSignature,
                          prePrintedOnly: templateId === 'classic' ? prePrintedOnly : false,
                          showCutRight: showCutLines && isLeftCol,
                          showCutBottom: showCutLines && isTopRow,
                          fieldStyles,
                          activeField,
                          onSelectField: handleSelectReceiptField,
                        },
                        previewScale < 1 ? previewScale : 1
                      )}
                    </React.Fragment>
                  );
                })}
              </PrintInteractiveSheet>
            </div>
          </div>
        ))}
      </div>
      </>
    );
  };

  const renderDueNotice = () => {
    if (doc.type !== 'due_notice') return null;
    const { billing } = doc;
    const {
      student,
      roomAndTeacher,
      monthlyFee,
      enrollDateStr,
      dueDateStr,
      monthsDue,
      overdueDays,
      amountDue,
    } = billing;

    return (
      <PrintInteractiveSheet
        id="printable-payment-doc"
        scopeId="receipt-print"
        pageIdx={0}
        styleConfig={printStyle.styleConfig}
        tableSelection={tableSelection}
        onCellSelected={() => setIsSidebarOpen(true)}
        onAreaSelected={handleAreaSelected}
        style={{
          background: '#ffffff',
          color: '#111827',
          borderRadius: '14px',
          padding: '2.25rem',
          border: '1px solid #e5e7eb',
          boxShadow: '0 20px 40px rgba(0,0,0,0.2)',
          width: '100%',
          maxWidth: '720px',
          margin: '0 auto',
          fontFamily: "'Kantumruy Pro', 'Inter', sans-serif",
          lineHeight: 1.7,
        }}
      >
        <div
          style={{
            textAlign: 'center',
            borderBottom: '2px solid #dc2626',
            paddingBottom: '1rem',
            marginBottom: '1.35rem',
          }}
        >
          <h2 data-print-heading="true" style={{ margin: 0, fontSize: '1.35rem', fontWeight: 800, color: '#1e3a8a' }}>
            {schoolName}
          </h2>
          {(schoolAddress || schoolPhone) && (
            <div style={{ fontSize: '0.86rem', color: '#4b5563', marginTop: '0.2rem' }}>
              {[schoolAddress, schoolPhone ? `ទូរស័ព្ទ៖ ${schoolPhone}` : ''].filter(Boolean).join(' | ')}
            </div>
          )}
          <div
            data-print-heading="true"
            style={{
              marginTop: '0.75rem',
              display: 'inline-block',
              padding: '0.35rem 1.25rem',
              borderRadius: '8px',
              background: '#fef2f2',
              color: '#b91c1c',
              fontWeight: 800,
              fontSize: '1.05rem',
              border: '1px solid #fecaca',
            }}
          >
            លិខិតជូនដំណឹងដល់ថ្ងៃបង់ប្រាក់
          </div>
          <div style={{ fontSize: '0.85rem', color: '#4b5563', marginTop: '0.4rem' }}>
            {formatKhmerFullDate(new Date())}
          </div>
        </div>

        <p style={{ margin: '0 0 0.85rem 0', fontSize: '0.96rem' }}>
          <strong>គោរពជូន៖</strong> មាតាបិតា ឬ អាណាព្យាបាលរបស់សិស្ស{' '}
          <strong style={{ color: '#1e3a8a' }}>{student?.fullName}</strong>
        </p>
        <p style={{ margin: '0 0 1.15rem 0', fontSize: '0.94rem', color: '#374151', textAlign: 'justify' }}>
          សាលារៀនសូមជូនដំណឹងដោយក្តីគោរពដល់មាតាបិតា ឬអាណាព្យាបាលសិស្សឱ្យបានជ្រាបថា
          កាលបរិច្ឆេទបង់ថ្លៃសិក្សារបស់សិស្សដូចមានព័ត៌មានខាងក្រោមបានដល់ពេលកំណត់ហើយ៖
        </p>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
            gap: '0.5rem 1.25rem',
            background: '#f8fafc',
            border: '1px solid #e2e8f0',
            borderRadius: '10px',
            padding: '1rem',
            marginBottom: '1.25rem',
            fontSize: '0.92rem',
          }}
        >
          <div>
            <span style={{ color: '#64748b' }}>អត្តលេខសិស្ស៖ </span>
            <strong>{student?.studentId || '-'}</strong>
          </div>
          <div>
            <span style={{ color: '#64748b' }}>ឈ្មោះសិស្ស៖ </span>
            <strong>{student?.fullName || '-'}</strong>
          </div>
          <div>
            <span style={{ color: '#64748b' }}>ភេទ៖ </span>
            <strong>{student?.gender || '-'}</strong>
          </div>
          <div>
            <span style={{ color: '#64748b' }}>វេនសិក្សា៖ </span>
            <strong>{student?.shift || '-'}</strong>
          </div>
          <div>
            <span style={{ color: '#64748b' }}>វគ្គសិក្សា៖ </span>
            <strong>{student?.level || '-'}</strong>
          </div>
          <div>
            <span style={{ color: '#64748b' }}>បន្ទប់ & គ្រូ៖ </span>
            <strong>{roomAndTeacher || '-'}</strong>
          </div>
        </div>

        <table
          style={{
            width: '100%',
            borderCollapse: 'collapse',
            marginBottom: '1.25rem',
            fontSize: '0.92rem',
          }}
        >
          <tbody>
            <tr>
              <td style={{ padding: '0.6rem 0.85rem', border: '1px solid #cbd5e1', background: '#f8fafc', width: '48%' }}>
                ថ្ងៃខួបចូលរៀន
              </td>
              <td style={{ padding: '0.6rem 0.85rem', border: '1px solid #cbd5e1', fontWeight: 600 }}>
                {formatDMYSlash(enrollDateStr) || '-'}
              </td>
            </tr>
            <tr>
              <td style={{ padding: '0.6rem 0.85rem', border: '1px solid #cbd5e1', background: '#f8fafc' }}>
                ថ្ងៃខែឆ្នាំត្រូវបង់ប្រាក់
              </td>
              <td style={{ padding: '0.6rem 0.85rem', border: '1px solid #cbd5e1', fontWeight: 700, color: '#dc2626' }}>
                {formatDMYSlash(dueDateStr) || '-'}
              </td>
            </tr>
            <tr>
              <td style={{ padding: '0.6rem 0.85rem', border: '1px solid #cbd5e1', background: '#f8fafc' }}>
                ចំនួនថ្ងៃដែលលើស
              </td>
              <td style={{ padding: '0.6rem 0.85rem', border: '1px solid #cbd5e1', fontWeight: 600 }}>
                {overdueDays > 0
                  ? `${overdueDays} ថ្ងៃ`
                  : billing.statusKey === 'paid' && Number(billing.daysRemaining || 0) > 0
                    ? `ជិតដល់ថ្ងៃ (នៅសល់ ${billing.daysRemaining} ថ្ងៃ)`
                    : 'ដល់ថ្ងៃបង់ប្រាក់ថ្ងៃនេះ (0 ថ្ងៃ)'}
              </td>
            </tr>
            <tr>
              <td style={{ padding: '0.6rem 0.85rem', border: '1px solid #cbd5e1', background: '#f8fafc' }}>
                ចំនួនខែដែលត្រូវបង់ ឬលើស
              </td>
              <td style={{ padding: '0.6rem 0.85rem', border: '1px solid #cbd5e1', fontWeight: 600 }}>
                {dueDateStr ? Math.max(1, monthsDue || 1) : 0} ខែ {monthlyFee > 0 ? `(${formatRiels(monthlyFee)}/ខែ)` : ''}
              </td>
            </tr>
            <tr style={{ background: '#fef2f2' }}>
              <td style={{ padding: '0.75rem 0.85rem', border: '1px solid #cbd5e1', fontWeight: 800 }}>
                ចំនួនប្រាក់ត្រូវបង់សរុប
              </td>
              <td style={{ padding: '0.75rem 0.85rem', border: '1px solid #cbd5e1', fontWeight: 800, fontSize: '1.08rem', color: '#dc2626' }}>
                {formatRiels(amountDue > 0 ? amountDue : dueDateStr ? monthlyFee : 0)}
              </td>
            </tr>
          </tbody>
        </table>

        <p style={{ margin: '0 0 0.85rem 0', fontSize: '0.92rem', color: '#374151' }}>
          អាស្រ័យដូចបានជម្រាបជូនខាងលើ សូមមាតាបិតា ឬអាណាព្យាបាលមេត្តាអញ្ជើញមកបង់ថ្លៃសិក្សា ឬបង់តាមគណនីរបស់សាលារៀនឱ្យបានទាន់ពេលវេលា។
          ប្រសិនបើបានបង់ប្រាក់រួចរាល់ហើយ សូមមេត្តាអធ្យាស្រ័យ និងបង្ហាញវិក្កយបត្រមកកាន់ការិយាល័យសាលា។
        </p>

        {paymentNote && (
          <div
            style={{
              padding: '0.65rem 0.9rem',
              background: '#f8fafc',
              border: '1px solid #cbd5e1',
              borderRadius: '8px',
              fontSize: '0.86rem',
              color: '#334155',
              marginBottom: '1.5rem',
              whiteSpace: 'pre-line',
            }}
          >
            {paymentNote}
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '1.75rem' }}>
          <div style={{ textAlign: 'center', minWidth: '210px', fontSize: '0.92rem' }}>
            <div style={{ fontWeight: 700, marginBottom: '3.2rem' }}>ការិយាល័យហិរញ្ញវត្ថុ / សាលារៀន</div>
            <div style={{ borderTop: '1px dashed #94a3b8', paddingTop: '0.35rem', color: '#64748b' }}>
              {schoolName}
            </div>
          </div>
        </div>
      </PrintInteractiveSheet>
    );
  };

  const selectStyle: React.CSSProperties = {
    width: '100%',
    padding: '0.34rem 0.55rem',
    borderRadius: '7px',
    border: '1px solid rgba(255,255,255,0.22)',
    background: '#0f172a',
    color: '#ffffff',
    fontSize: '0.78rem',
    fontWeight: 600,
    cursor: 'pointer',
    outline: 'none',
  };

  const handleChangeMailMergeLayout = useCallback((next: MailMergeLayoutConfig) => {
    setMailMergeLayout(next);
    saveMailMergeLayout('receipt', next);
  }, []);

  const handleSelectMailMergeBox = useCallback(
    (boxId: string) => {
      setSelectedMailMergeBoxId(boxId);
      setIsSidebarOpen(true);
      requestFocus('doc', 'mail-merge-boxes');
    },
    [requestFocus]
  );

  const handleUpdateMailMergeBox = useCallback(
    (boxId: string, patch: Partial<MailMergeTextBox>) => {
      setMailMergeLayout((prev) => {
        const next: MailMergeLayoutConfig = {
          ...prev,
          boxes: prev.boxes.map((b) => (b.id === boxId ? { ...b, ...patch } : b)),
        };
        saveMailMergeLayout('receipt', next);
        return next;
      });
    },
    []
  );

  const renderReceiptSlotWithMailMerge = (
    cardProps: ReceiptCardSharedProps,
    scaleForDrag: number
  ) => {
    if (!mailMergeLayout.enabled) {
      return renderReceiptCardByTemplate(templateId, cardProps);
    }
    const cardW = cardProps.slotW || activeSpec.slotW;
    const cardH = cardProps.slotH || activeSpec.slotH;
    const cardWMm = parseFloat(cardW) * (cardW.endsWith('cm') ? 10 : 1) || 148.5;
    const cardHMm = parseFloat(cardH) * (cardH.endsWith('cm') ? 10 : 1) || 105;
    const mergeContext = buildReceiptMergeContext(cardProps);

    if (mailMergeLayout.replaceOriginalText) {
      const bannerSrc = resolveReceiptBannerSrc(cardProps.headerLogoUrl);
      return (
        <div
          className="official-receipt-slot"
          style={{
            width: cardW,
            height: cardH,
            boxSizing: 'border-box',
            background: '#ffffff',
            color: '#0f172a',
            position: 'relative',
            overflow: 'hidden',
            borderRight: cardProps.showCutRight ? '0.45pt dashed #94a3b8' : 'none',
            borderBottom: cardProps.showCutBottom ? '0.45pt dashed #94a3b8' : 'none',
            WebkitPrintColorAdjust: 'exact',
            printColorAdjust: 'exact',
          }}
        >
          <img
            src={bannerSrc}
            alt="BSIS"
            draggable={false}
            onError={(e) => {
              const img = e.currentTarget as HTMLImageElement;
              if (!img.dataset.fallbackUsed) {
                img.dataset.fallbackUsed = '1';
                img.src = '/bsis_receipt_banner.png';
              }
            }}
            style={{
              position: 'absolute',
              top: '4mm',
              left: '50%',
              transform: 'translateX(-50%)',
              height: '14mm',
              width: 'auto',
              maxWidth: '72mm',
              objectFit: 'contain',
              pointerEvents: 'none',
              zIndex: 2,
            }}
          />
          {cardProps.showSignature !== false && (
            <div
              style={{
                position: 'absolute',
                right: '24mm',
                bottom: '13mm',
                pointerEvents: 'none',
                zIndex: 2,
              }}
            >
              <ReceiptSignature
                signatureUrl={cardProps.cashierSignatureUrl}
                height="9mm"
                color="#000000"
              />
            </div>
          )}
          <MailMergeTextBoxLayer
            layout={mailMergeLayout}
            mergeContext={mergeContext}
            cardWidthMm={cardWMm}
            cardHeightMm={cardHMm}
            previewScale={scaleForDrag}
            selectedBoxId={selectedMailMergeBoxId}
            onSelectBox={handleSelectMailMergeBox}
            onUpdateBox={handleUpdateMailMergeBox}
          />
        </div>
      );
    }

    return (
      <div
        style={{
          position: 'relative',
          width: cardW,
          height: cardH,
          boxSizing: 'border-box',
          overflow: 'hidden',
        }}
      >
        {renderReceiptCardByTemplate(templateId, cardProps)}
        <MailMergeTextBoxLayer
          layout={mailMergeLayout}
          mergeContext={mergeContext}
          cardWidthMm={cardWMm}
          cardHeightMm={cardHMm}
          previewScale={scaleForDrag}
          selectedBoxId={selectedMailMergeBoxId}
          onSelectBox={handleSelectMailMergeBox}
          onUpdateBox={handleUpdateMailMergeBox}
        />
      </div>
    );
  };

  const getDocOptions = () => ({
    templateId,
    printLayout,
    showCutLines,
    showAmount,
    showSignature,
    prePrintedOnly,
    sortByClass,
    fieldStyles,
    mailMergeLayout,
  });

  const applyDocOptions = (opts: Record<string, any>) => {
    if (
      opts.templateId &&
      ['classic', 'modern_navy', 'modern_teal', 'modern_royal'].includes(opts.templateId)
    ) {
      handleSelectTemplate(opts.templateId as ReceiptTemplateId);
    }
    if (opts.printLayout && opts.printLayout in LAYOUT_SPECS) {
      handleSelectLayout(opts.printLayout as ReceiptPrintLayout);
    }
    if (typeof opts.showCutLines === 'boolean') setShowCutLines(opts.showCutLines);
    if (typeof opts.showAmount === 'boolean') setShowAmount(opts.showAmount);
    if (typeof opts.showSignature === 'boolean') setShowSignature(opts.showSignature);
    if (typeof opts.prePrintedOnly === 'boolean') handleTogglePrePrintedOnly(opts.prePrintedOnly);
    if (typeof opts.sortByClass === 'boolean') setSortByClass(opts.sortByClass);
    if (opts.fieldStyles && typeof opts.fieldStyles === 'object') {
      const next = opts.fieldStyles as ReceiptFieldStylesMap;
      setFieldStyles(next);
      persistFieldStyles(next);
    }
    if (opts.mailMergeLayout && typeof opts.mailMergeLayout === 'object') {
      const norm = normalizeMailMergeLayout(opts.mailMergeLayout, 'receipt');
      setMailMergeLayout(norm);
      saveMailMergeLayout('receipt', norm);
    }
  };

  return createPortal(
    <div
      ref={portalRootRef}
      id="payment-print-portal-root"
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(15, 23, 42, 0.90)',
        backdropFilter: 'blur(4px)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'stretch',
        justifyContent: 'flex-start',
        overflowY: 'auto',
        padding: 0,
        zIndex: 25000,
      }}
    >
      {/* Slim Top Action Toolbar (Hidden when printing) */}
      <div
        className="no-print"
        onClick={(e) => e.stopPropagation()}
        style={{
          position: 'sticky',
          top: 0,
          zIndex: 20,
          width: '100%',
          background: '#0f172a',
          borderBottom: '1px solid rgba(148, 163, 184, 0.22)',
          padding: '0.62rem 1.05rem',
          boxShadow: '0 4px 18px rgba(0, 0, 0, 0.4)',
        }}
      >
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '0.6rem',
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.12rem' }}>
            <span style={{ color: '#ffffff', fontWeight: 800, fontSize: '0.96rem' }}>
              {doc.type === 'receipt_batch'
                ? doc.title || `បោះពុម្ពវិក្កយបត្រជាក្រុម (${filteredReceiptItems.length}/${rawReceiptItems.length} វិក្កយបត្រ)`
                : doc.type === 'receipt'
                  ? 'វិក្កយបត្របង់ប្រាក់'
                  : 'លិខិតជូនដំណឹងដល់ថ្ងៃបង់ប្រាក់'}
            </span>
            {isReceiptMode && (
              <span style={{ color: '#cbd5e1', fontSize: '0.76rem' }}>
                {activeSpec.hint} • បង្ហាញ {filteredReceiptItems.length} វិក្កយបត្រ ({receiptPages.length} ទំព័រ)
              </span>
            )}
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.45rem' }}>
            {isReceiptMode && (
              <PrintSinglePageToggle
                checked={singlePageView}
                onChange={setSinglePageView}
                label="មើលម្ដង ១ ឈ្មោះ"
                title="ធីកដើម្បីបង្ហាញវិក្កយបត្រជាឈ្មោះម្ដងមួយៗ • ពេល Print នៅតែព្រីនតាមក្រដាស A4 / A5 គ្រប់ទំព័រ"
              />
            )}

            <button
              type="button"
              onClick={() => setIsSidebarOpen((v) => !v)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem',
                padding: '0.44rem 0.75rem',
                borderRadius: '9px',
                border: `1px solid ${isSidebarOpen ? '#38bdf8' : 'rgba(255,255,255,0.22)'}`,
                background: isSidebarOpen ? 'rgba(56, 189, 248, 0.18)' : '#1e293b',
                color: isSidebarOpen ? '#bae6fd' : '#e2e8f0',
                fontWeight: 700,
                fontSize: '0.8rem',
                cursor: 'pointer',
              }}
            >
              <AppIcon name="sliders" size={14} />
              <span>{isSidebarOpen ? 'លាក់ការកំណត់' : 'ការកំណត់ & Font'}</span>
            </button>

            <PrintExportControls
              getExportElements={() =>
                collectPrintSheetElements(
                  portalRootRef.current,
                  isReceiptMode
                    ? singlePageView
                      ? '#single-item-export-card'
                      : '.receipt-a4-sheets-container .receipt-a4-sheet'
                    : '#printable-payment-doc'
                )
              }
              fileNameBase={
                isReceiptMode
                  ? singlePageView
                    ? `bsis-receipt-${
                        filteredReceiptItems[
                          Math.min(activePageIdx, Math.max(0, filteredReceiptItems.length - 1))
                        ]?.student?.fullName ||
                        filteredReceiptItems[
                          Math.min(activePageIdx, Math.max(0, filteredReceiptItems.length - 1))
                        ]?.payment?.studentName ||
                        'single'
                      }`
                    : 'bsis-receipts'
                  : 'bsis-due-notice'
              }
              disabled={isReceiptMode && filteredReceiptItems.length === 0}
            />

            <button
              type="button"
              disabled={isReceiptMode && filteredReceiptItems.length === 0}
              onClick={handlePrint}
              className="btn btn-primary"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.42rem',
                padding: '0.46rem 0.98rem',
                borderRadius: '9px',
                fontWeight: 700,
              }}
            >
              <AppIcon name="printer" size={15} />
              {isReceiptMode
                ? `Print (${filteredReceiptItems.length}) • ${activeSpec.shortLabel}`
                : 'បោះពុម្ព / Print'}
            </button>

            {isReceiptMode && unprintedPaymentIds.length > 0 && onMarkAsPrinted && (
              <button
                type="button"
                disabled={isMarkingPrinted}
                onClick={handleMarkBatchPrinted}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.38rem',
                  padding: '0.46rem 0.88rem',
                  borderRadius: '9px',
                  border: 'none',
                  background: hasTriggeredPrint ? '#10b981' : '#059669',
                  color: '#ffffff',
                  fontWeight: 700,
                  fontSize: '0.82rem',
                  cursor: isMarkingPrinted ? 'wait' : 'pointer',
                  boxShadow: hasTriggeredPrint ? '0 0 0 3px rgba(16, 185, 129, 0.45)' : 'none',
                }}
              >
                <AppIcon name="check-circle" size={14} />
                {isMarkingPrinted
                  ? 'កំពុងផ្ទេរ...'
                  : `Print រួច → ផ្ទេរទុក (${unprintedPaymentIds.length})`}
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              style={{
                padding: '0.46rem 0.82rem',
                borderRadius: '9px',
                border: '1px solid rgba(255,255,255,0.25)',
                background: 'rgba(30, 41, 59, 0.9)',
                color: '#ffffff',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              បិទ
            </button>
          </div>
        </div>
      </div>

      {/* Two-Column Split Workspace: Left Settings Sidebar + Right Live Preview */}
      <PrintTableOverrideStyles
        scopeId="receipt-print"
        styleConfig={printStyle.styleConfig}
        tableSelection={tableSelection}
      />
      <div className="print-workspace-body">
        {isSidebarOpen && (
          <PrintStyleSidebar
            title={isReceiptMode ? 'ការកំណត់វិក្កយបត្រ' : 'ការកំណត់លិខិតបង់ប្រាក់'}
            styleConfig={printStyle.styleConfig}
            onChangeStyle={printStyle.setStyleConfig}
            onResetStyle={printStyle.resetStyleConfig}
            tableSelection={tableSelection}
            showTableSettings={true}
            focusRequest={focusRequest}
            presets={printStyle.presets}
            activePresetId={printStyle.activePresetId}
            isSavingPreset={printStyle.isSavingPreset}
            presetFeedback={printStyle.presetFeedback}
            onSaveNewPreset={(name) => printStyle.saveNewPreset(name, getDocOptions())}
            onUpdateActivePreset={() => printStyle.updateActivePreset(getDocOptions())}
            onDeletePreset={printStyle.deletePreset}
            onApplyPreset={(preset) => printStyle.applyPreset(preset, applyDocOptions)}
          >
            {isReceiptMode ? (
              <>
                {/* Mail-Merge Split Text Boxes Card */}
                <MailMergeTextBoxSidebar
                  kind="receipt"
                  layout={mailMergeLayout}
                  sampleContext={
                    filteredReceiptItems[0]
                      ? buildReceiptMergeContext({
                          item: filteredReceiptItems[0],
                          schoolPhone,
                          schoolAddress,
                          cashierName,
                          showAmount,
                        })
                      : {}
                  }
                  selectedBoxId={selectedMailMergeBoxId}
                  onSelectBox={setSelectedMailMergeBoxId}
                  onChangeLayout={handleChangeMailMergeLayout}
                />

                {/* Template & Paper Layout Card */}
                <div
                  data-sidebar-section="template"
                  style={{
                    background: 'rgba(30, 41, 59, 0.72)',
                    border: '1px solid rgba(148, 163, 184, 0.2)',
                    borderRadius: '10px',
                    padding: '0.62rem 0.7rem',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.52rem',
                  }}
                >
                  <div style={{ fontSize: '0.75rem', fontWeight: 800, color: '#fbbf24' }}>
                    ស្តាយ៍វិក្កយបត្រ &amp; ទំហំក្រដាស
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.32rem' }}>
                    {RECEIPT_TEMPLATE_OPTIONS.map((tpl) => {
                      const active = templateId === tpl.id;
                      return (
                        <button
                          key={tpl.id}
                          type="button"
                          onClick={() => handleSelectTemplate(tpl.id)}
                          style={{
                            padding: '0.34rem 0.5rem',
                            borderRadius: '7px',
                            border: active
                              ? '1.5px solid #60a5fa'
                              : '1px solid rgba(255,255,255,0.18)',
                            background: active ? tpl.accent : '#0f172a',
                            color: '#ffffff',
                            fontSize: '0.74rem',
                            fontWeight: active ? 800 : 600,
                            cursor: 'pointer',
                          }}
                        >
                          {tpl.shortLabel}
                        </button>
                      );
                    })}
                  </div>

                  <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#cbd5e1', marginTop: '0.15rem' }}>
                    ក្រដាស &amp; ទិសព្រីន៖
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.32rem' }}>
                    {(Object.keys(LAYOUT_SPECS) as ReceiptPrintLayout[]).map((layoutKey) => {
                      const active = printLayout === layoutKey;
                      return (
                        <button
                          key={layoutKey}
                          type="button"
                          onClick={() => handleSelectLayout(layoutKey)}
                          style={{
                            padding: '0.38rem 0.45rem',
                            borderRadius: '7px',
                            border: active
                              ? '1.5px solid #34d399'
                              : '1px solid rgba(255,255,255,0.18)',
                            background: active ? '#059669' : '#0f172a',
                            color: '#ffffff',
                            fontSize: '0.74rem',
                            fontWeight: active ? 800 : 600,
                            cursor: 'pointer',
                          }}
                        >
                          {LAYOUT_SPECS[layoutKey].label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Per-Textbox Font Family & Font Size Card */}
                <div
                  data-sidebar-section="receipt-textboxes"
                  style={{
                    background: 'rgba(30, 41, 59, 0.72)',
                    border: '1px solid rgba(167, 139, 250, 0.3)',
                    borderRadius: '10px',
                    padding: '0.62rem 0.7rem',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.48rem',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '0.35rem',
                    }}
                  >
                    <span style={{ fontSize: '0.75rem', fontWeight: 800, color: '#c4b5fd' }}>
                      ពុម្ពអក្សរ &amp; ទំហំតាម Textbox
                    </span>
                    {Object.keys(fieldStyles).length > 0 && (
                      <button
                        type="button"
                        onClick={resetAllReceiptFieldStyles}
                        style={{
                          padding: '0.14rem 0.42rem',
                          borderRadius: '5px',
                          border: '1px solid rgba(248, 113, 113, 0.45)',
                          background: 'rgba(239, 68, 68, 0.16)',
                          color: '#fecaca',
                          fontSize: '0.66rem',
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        សម្អាតទាំងអស់ ({Object.keys(fieldStyles).length})
                      </button>
                    )}
                  </div>

                  <div style={{ fontSize: '0.68rem', color: '#94a3b8', lineHeight: 1.35 }}>
                    ចុចលើប្រអប់ណាមួយលើវិក្កយបត្រ ឬជ្រើសខាងក្រោមដើម្បីប្ដូរពុម្ពអក្សរ និងទំហំដាច់ដោយឡែក៖
                  </div>

                  {/* Selectable Textbox Chips */}
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
                      gap: '0.24rem',
                    }}
                  >
                    {RECEIPT_FIELD_META.map((meta) => {
                      const isAct = activeField === meta.key;
                      const isCustomized = Boolean(fieldStyles[meta.key]);
                      return (
                        <button
                          key={meta.key}
                          type="button"
                          onClick={() => setActiveField(meta.key)}
                          title={meta.label}
                          style={{
                            position: 'relative',
                            padding: '0.26rem 0.28rem',
                            borderRadius: '6px',
                            border: isAct
                              ? '1.5px solid #a78bfa'
                              : isCustomized
                                ? '1px solid rgba(251, 191, 36, 0.55)'
                                : '1px solid rgba(255,255,255,0.14)',
                            background: isAct
                              ? 'rgba(139, 92, 246, 0.28)'
                              : isCustomized
                                ? 'rgba(251, 191, 36, 0.1)'
                                : '#0f172a',
                            color: isAct ? '#ffffff' : '#e2e8f0',
                            fontSize: '0.66rem',
                            fontWeight: isAct || isCustomized ? 700 : 500,
                            cursor: 'pointer',
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            textAlign: 'center',
                          }}
                        >
                          {meta.label}
                          {isCustomized && (
                            <span
                              aria-hidden="true"
                              style={{
                                position: 'absolute',
                                top: '2px',
                                right: '2px',
                                width: '5px',
                                height: '5px',
                                borderRadius: '50%',
                                background: '#fbbf24',
                              }}
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {(() => {
                    const activeMeta =
                      RECEIPT_FIELD_META.find((m) => m.key === activeField) ||
                      RECEIPT_FIELD_META[0];
                    const cfg = fieldStyles[activeField] || {};
                    const curFont = cfg.fontFamily || '';
                    const curSizePt =
                      typeof cfg.fontSizePt === 'number'
                        ? cfg.fontSizePt
                        : activeMeta.defaultSizePt;

                    return (
                      <div
                        style={{
                          background: 'rgba(15, 23, 42, 0.72)',
                          border: '1px solid rgba(167, 139, 250, 0.28)',
                          borderRadius: '8px',
                          padding: '0.48rem 0.55rem',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '0.42rem',
                        }}
                      >
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            gap: '0.35rem',
                          }}
                        >
                          <span style={{ fontSize: '0.72rem', fontWeight: 800, color: '#e9d5ff' }}>
                            កែប្រែប្រអប់៖ {activeMeta.label}
                          </span>
                          {Object.keys(cfg).length > 0 && (
                            <button
                              type="button"
                              onClick={() => resetReceiptFieldStyle(activeField)}
                              style={{
                                padding: '0.12rem 0.38rem',
                                borderRadius: '4px',
                                border: '1px solid #475569',
                                background: '#1e293b',
                                color: '#cbd5e1',
                                fontSize: '0.65rem',
                                fontWeight: 600,
                                cursor: 'pointer',
                              }}
                            >
                              កំណត់ប្រអប់នេះដើម
                            </button>
                          )}
                        </div>

                        {/* Font Family Selector */}
                        <div>
                          <div style={{ fontSize: '0.68rem', color: '#94a3b8', marginBottom: '0.18rem' }}>
                            ពុម្ពអក្សរ (Font)
                          </div>
                          <select
                            aria-label={`ពុម្ពអក្សរសម្រាប់ ${activeMeta.label}`}
                            value={curFont}
                            onChange={(e) =>
                              patchReceiptFieldStyle(activeField, {
                                fontFamily: e.target.value || undefined,
                              })
                            }
                            style={{
                              width: '100%',
                              padding: '0.32rem 0.45rem',
                              borderRadius: '6px',
                              border: '1px solid #475569',
                              background: '#0f172a',
                              color: '#f8fafc',
                              fontSize: '0.73rem',
                            }}
                          >
                            <option value="">លំនាំដើមរបស់គំរូ (Default)</option>
                            {curFont &&
                              !BUILTIN_RICH_FONT_CHOICES.some((f) => f.value === curFont) &&
                              !localPcFonts.some(
                                (fam) => formatLocalFontFamilyCss(fam) === curFont
                              ) && <option value={curFont}>ផ្ទាល់ខ្លួន៖ {curFont}</option>}
                            {(['chinese_web', 'khmer_web', 'khmer_pc', 'english_web', 'english_pc'] as const).map(
                              (grp) => {
                                const itemsForGrp = BUILTIN_RICH_FONT_CHOICES.filter(
                                  (f) => f.group === grp
                                );
                                const grpLabel =
                                  grp === 'chinese_web'
                                    ? 'ពុម្ពអក្សរចិន & Pinyin (Webfonts)'
                                    : grp === 'khmer_web'
                                      ? 'ពុម្ពអក្សរខ្មែរ Web'
                                      : grp === 'khmer_pc'
                                        ? 'ពុម្ពអក្សរខ្មែរ PC (Khmer OS)'
                                        : grp === 'english_web'
                                          ? 'English Web'
                                          : 'English PC';
                                return (
                                  <optgroup key={grp} label={grpLabel}>
                                    {itemsForGrp.map((f) => (
                                      <option key={f.value} value={f.value}>
                                        {f.label}
                                      </option>
                                    ))}
                                  </optgroup>
                                );
                              }
                            )}
                            {localPcFonts.length > 0 && (
                              <optgroup label={`Font ក្នុងកុំព្យូទ័រ (${localPcFonts.length})`}>
                                {localPcFonts.map((fam) => (
                                  <option key={fam} value={formatLocalFontFamilyCss(fam)}>
                                    {fam} (PC)
                                  </option>
                                ))}
                              </optgroup>
                            )}
                          </select>
                        </div>

                        {/* Custom PC Font Input + Load Local Fonts */}
                        <div style={{ display: 'flex', gap: '0.24rem' }}>
                          <input
                            type="text"
                            value={customFieldFontInput}
                            onChange={(e) => setCustomFieldFontInput(e.target.value)}
                            placeholder="វាយឈ្មោះ Font PC..."
                            style={{
                              flex: 1,
                              minWidth: 0,
                              padding: '0.24rem 0.42rem',
                              borderRadius: '6px',
                              border: '1px solid #475569',
                              background: '#0f172a',
                              color: '#f8fafc',
                              fontSize: '0.7rem',
                            }}
                          />
                          <button
                            type="button"
                            disabled={!customFieldFontInput.trim()}
                            onClick={() => {
                              if (!customFieldFontInput.trim()) return;
                              patchReceiptFieldStyle(activeField, {
                                fontFamily: formatLocalFontFamilyCss(customFieldFontInput.trim()),
                              });
                            }}
                            style={{
                              padding: '0.22rem 0.45rem',
                              borderRadius: '6px',
                              border: '1px solid #818cf8',
                              background: 'rgba(129, 140, 248, 0.2)',
                              color: '#e0e7ff',
                              fontSize: '0.67rem',
                              fontWeight: 700,
                              cursor: customFieldFontInput.trim() ? 'pointer' : 'not-allowed',
                            }}
                          >
                            ប្រើ
                          </button>
                          <button
                            type="button"
                            disabled={isLoadingPcFonts}
                            onClick={handleLoadLocalPcFonts}
                            title="ទាញពុម្ពអក្សរដែលមានក្នុងកុំព្យូទ័រ"
                            style={{
                              padding: '0.22rem 0.42rem',
                              borderRadius: '6px',
                              border: '1px solid #475569',
                              background: '#0f172a',
                              color: '#cbd5e1',
                              fontSize: '0.66rem',
                              cursor: isLoadingPcFonts ? 'wait' : 'pointer',
                            }}
                          >
                            {isLoadingPcFonts ? '...' : 'PC Fonts'}
                          </button>
                        </div>

                        {/* Font Size Control (Slider + +/- + Direct Input) */}
                        <div>
                          <div
                            style={{
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                              fontSize: '0.68rem',
                              color: '#cbd5e1',
                              marginBottom: '0.18rem',
                            }}
                          >
                            <span>ទំហំអក្សរ (Size)</span>
                            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                              <span style={{ color: '#fbbf24', fontWeight: 700 }}>
                                {cfg.fontSizePt !== undefined
                                  ? `${cfg.fontSizePt}pt`
                                  : `Auto (${activeMeta.defaultSizePt}pt)`}
                              </span>
                              {cfg.fontSizePt !== undefined && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    patchReceiptFieldStyle(activeField, { fontSizePt: undefined })
                                  }
                                  style={{
                                    border: 'none',
                                    background: 'transparent',
                                    color: '#fca5a5',
                                    fontSize: '0.65rem',
                                    cursor: 'pointer',
                                  }}
                                >
                                  Auto
                                </button>
                              )}
                            </div>
                          </div>

                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.28rem' }}>
                            <button
                              type="button"
                              onClick={() =>
                                patchReceiptFieldStyle(activeField, {
                                  fontSizePt: Math.max(
                                    5,
                                    Number((curSizePt - 0.5).toFixed(1))
                                  ),
                                })
                              }
                              style={{
                                width: '24px',
                                height: '24px',
                                borderRadius: '5px',
                                border: '1px solid #475569',
                                background: '#1e293b',
                                color: '#f8fafc',
                                fontWeight: 800,
                                fontSize: '0.8rem',
                                cursor: 'pointer',
                                flexShrink: 0,
                              }}
                              title="បន្ថយទំហំអក្សរ 0.5pt"
                            >
                              -
                            </button>
                            <input
                              type="range"
                              min={5}
                              max={24}
                              step={0.5}
                              value={curSizePt}
                              onChange={(e) =>
                                patchReceiptFieldStyle(activeField, {
                                  fontSizePt: Number(e.target.value),
                                })
                              }
                              style={{ flex: 1, minWidth: 0 }}
                            />
                            <button
                              type="button"
                              onClick={() =>
                                patchReceiptFieldStyle(activeField, {
                                  fontSizePt: Math.min(
                                    24,
                                    Number((curSizePt + 0.5).toFixed(1))
                                  ),
                                })
                              }
                              style={{
                                width: '24px',
                                height: '24px',
                                borderRadius: '5px',
                                border: '1px solid #475569',
                                background: '#1e293b',
                                color: '#f8fafc',
                                fontWeight: 800,
                                fontSize: '0.8rem',
                                cursor: 'pointer',
                                flexShrink: 0,
                              }}
                              title="បង្កើនទំហំអក្សរ 0.5pt"
                            >
                              +
                            </button>
                            <input
                              type="number"
                              min={5}
                              max={24}
                              step={0.5}
                              value={curSizePt}
                              onChange={(e) => {
                                const n = Number(e.target.value);
                                if (Number.isFinite(n) && n >= 5 && n <= 24) {
                                  patchReceiptFieldStyle(activeField, { fontSizePt: n });
                                }
                              }}
                              style={{
                                width: '48px',
                                padding: '0.18rem 0.25rem',
                                borderRadius: '5px',
                                border: '1px solid #475569',
                                background: '#0f172a',
                                color: '#fbbf24',
                                fontWeight: 700,
                                fontSize: '0.72rem',
                                textAlign: 'center',
                              }}
                            />
                          </div>
                        </div>

                        {/* Weight & Color Compact Row */}
                        <div>
                          <div style={{ fontSize: '0.68rem', color: '#94a3b8', marginBottom: '0.18rem' }}>
                            កម្រាស់អក្សរ (Weight)
                          </div>
                          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '0.22rem' }}>
                            {(
                              [
                                { w: '400', label: 'ធម្មតា' },
                                { w: '600', label: 'មធ្យម' },
                                { w: '700', label: 'ដិត' },
                                { w: '800', label: 'ដិតខ្លាំង' },
                              ] as const
                            ).map((opt) => {
                              const selectedMatch = cfg.fontWeight === opt.w;
                              return (
                                <button
                                  key={opt.w}
                                  type="button"
                                  onClick={() =>
                                    patchReceiptFieldStyle(activeField, {
                                      fontWeight: selectedMatch ? undefined : opt.w,
                                    })
                                  }
                                  style={{
                                    padding: '0.2rem 0.22rem',
                                    borderRadius: '5px',
                                    border: selectedMatch
                                      ? '1.5px solid #a78bfa'
                                      : '1px solid #334155',
                                    background: selectedMatch
                                      ? 'rgba(139, 92, 246, 0.26)'
                                      : '#1e293b',
                                    color: selectedMatch ? '#ffffff' : '#cbd5e1',
                                    fontSize: '0.66rem',
                                    fontWeight: Number(opt.w),
                                    cursor: 'pointer',
                                  }}
                                >
                                  {opt.label}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <div>
                          <div
                            style={{
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                              marginBottom: '0.18rem',
                            }}
                          >
                            <span style={{ fontSize: '0.68rem', color: '#94a3b8' }}>ពណ៌អក្សរ</span>
                            {cfg.color && (
                              <button
                                type="button"
                                onClick={() =>
                                  patchReceiptFieldStyle(activeField, { color: undefined })
                                }
                                style={{
                                  border: 'none',
                                  background: 'transparent',
                                  color: '#fca5a5',
                                  fontSize: '0.65rem',
                                  cursor: 'pointer',
                                }}
                              >
                                Auto
                              </button>
                            )}
                          </div>
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.22rem', alignItems: 'center' }}>
                            {RECEIPT_FIELD_COLOR_SWATCHES.map((sw) => {
                              const act = cfg.color === sw.value;
                              return (
                                <button
                                  key={sw.value}
                                  type="button"
                                  onClick={() =>
                                    patchReceiptFieldStyle(activeField, { color: sw.value })
                                  }
                                  style={{
                                    padding: '0.13rem 0.32rem',
                                    borderRadius: '5px',
                                    border: act ? '1.5px solid #38bdf8' : '1px solid #475569',
                                    background: act ? 'rgba(56, 189, 248, 0.2)' : '#0f172a',
                                    color: '#e2e8f0',
                                    fontSize: '0.65rem',
                                    cursor: 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '0.2rem',
                                  }}
                                >
                                  <span
                                    style={{
                                      width: '8px',
                                      height: '8px',
                                      borderRadius: '2px',
                                      background: sw.value,
                                      border: '1px solid rgba(255,255,255,0.4)',
                                    }}
                                  />
                                  <span>{sw.label}</span>
                                </button>
                              );
                            })}
                            <input
                              type="color"
                              value={cfg.color || activeMeta.defaultColor}
                              onChange={(e) =>
                                patchReceiptFieldStyle(activeField, { color: e.target.value })
                              }
                              title="ជ្រើសពណ៌ផ្ទាល់"
                              style={{
                                width: '22px',
                                height: '20px',
                                padding: 0,
                                border: '1px solid #475569',
                                borderRadius: '4px',
                                background: 'transparent',
                                cursor: 'pointer',
                              }}
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })()}
                </div>

                {/* Display Options Card */}
                <div
                  data-sidebar-section="display"
                  style={{
                    background: 'rgba(30, 41, 59, 0.72)',
                    border: '1px solid rgba(148, 163, 184, 0.2)',
                    borderRadius: '10px',
                    padding: '0.62rem 0.7rem',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.45rem',
                    fontSize: '0.76rem',
                  }}
                >
                  <div style={{ fontSize: '0.75rem', fontWeight: 800, color: '#93c5fd' }}>
                    ជម្រើសបង្ហាញលើវិក្កយបត្រ
                  </div>
                  {templateId === 'classic' && (
                    <label
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.4rem',
                        padding: '0.34rem 0.55rem',
                        borderRadius: '7px',
                        border: prePrintedOnly
                          ? '1px solid #f59e0b'
                          : '1px solid rgba(255,255,255,0.18)',
                        background: prePrintedOnly
                          ? 'rgba(245, 158, 11, 0.2)'
                          : '#0f172a',
                        color: prePrintedOnly ? '#fde68a' : '#e2e8f0',
                        fontWeight: prePrintedOnly ? 700 : 500,
                        cursor: 'pointer',
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={prePrintedOnly}
                        onChange={(e) => handleTogglePrePrintedOnly(e.target.checked)}
                      />
                      <span>ព្រីនតែផ្នែករង្វង់ (គំរូស្រាប់)</span>
                    </label>
                  )}
                  <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', color: '#e2e8f0', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={showCutLines}
                      onChange={(e) => setShowCutLines(e.target.checked)}
                    />
                    <span>បង្ហាញបន្ទាត់កាត់</span>
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', color: '#e2e8f0', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={showAmount}
                      onChange={(e) => setShowAmount(e.target.checked)}
                    />
                    <span>បង្ហាញទឹកប្រាក់</span>
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', color: '#e2e8f0', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={showSignature}
                      onChange={(e) => setShowSignature(e.target.checked)}
                    />
                    <span>បង្ហាញហត្ថលេខា</span>
                  </label>
                </div>

                {/* Filters Card */}
                {rawReceiptItems.length > 0 && (
                  <div
                    style={{
                      background: 'rgba(30, 41, 59, 0.72)',
                      border: '1px solid rgba(148, 163, 184, 0.2)',
                      borderRadius: '10px',
                      padding: '0.62rem 0.7rem',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '0.45rem',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontSize: '0.75rem', fontWeight: 800, color: '#6ee7b7' }}>
                        ច្រោះទិន្នន័យ Print
                      </span>
                      {hasActiveModalFilter && (
                        <button
                          type="button"
                          onClick={() => {
                            setFilterClass('all');
                            setFilterDate('all');
                            setFilterShift('all');
                          }}
                          style={{
                            padding: '0.16rem 0.45rem',
                            borderRadius: '5px',
                            border: '1px solid rgba(248, 113, 113, 0.45)',
                            background: 'rgba(239, 68, 68, 0.16)',
                            color: '#fecaca',
                            fontSize: '0.7rem',
                            fontWeight: 700,
                            cursor: 'pointer',
                          }}
                        >
                          សម្អាតច្រោះ
                        </button>
                      )}
                    </div>

                    <select
                      aria-label="ច្រោះតាមថ្នាក់"
                      value={filterClass}
                      onChange={(e) => setFilterClass(e.target.value)}
                      style={selectStyle}
                    >
                      <option value="all">គ្រប់ថ្នាក់ ({rawReceiptItems.length})</option>
                      {modalClassOptions.map(([code, count]) => (
                        <option key={code} value={code}>
                          ថ្នាក់ {code} ({count})
                        </option>
                      ))}
                    </select>

                    <select
                      aria-label="ច្រោះតាមថ្ងៃបង់ប្រាក់"
                      value={filterDate}
                      onChange={(e) => setFilterDate(e.target.value)}
                      style={selectStyle}
                    >
                      <option value="all">គ្រប់ថ្ងៃបង់</option>
                      {modalDateOptions.map(([dateStr, count]) => (
                        <option key={dateStr} value={dateStr}>
                          ថ្ងៃ {formatDMYSlash(dateStr)} ({count})
                        </option>
                      ))}
                    </select>

                    {modalShiftOptions.length > 1 && (
                      <select
                        aria-label="ច្រោះតាមវេន"
                        value={filterShift}
                        onChange={(e) => setFilterShift(e.target.value)}
                        style={selectStyle}
                      >
                        <option value="all">គ្រប់វេន</option>
                        {modalShiftOptions.map(([sh, count]) => (
                          <option key={sh} value={sh}>
                            វេន {sh} ({count})
                          </option>
                        ))}
                      </select>
                    )}

                    <label
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.4rem',
                        color: '#cbd5e1',
                        fontSize: '0.75rem',
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={sortByClass}
                        onChange={(e) => setSortByClass(e.target.checked)}
                      />
                      <span>តម្រៀបជាក្រុមតាមថ្នាក់</span>
                    </label>
                  </div>
                )}

                {/* Signature Link Editor Card */}
                <div
                  data-sidebar-section="signature"
                  style={{
                    background: 'rgba(30, 41, 59, 0.72)',
                    border: '1px solid rgba(56, 189, 248, 0.25)',
                    borderRadius: '10px',
                    padding: '0.62rem 0.7rem',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.45rem',
                  }}
                >
                  <span style={{ color: '#7dd3fc', fontSize: '0.75rem', fontWeight: 800 }}>
                    Link ហត្ថលេខា (Google Drive PNG)
                  </span>
                  <input
                    type="text"
                    value={draftSignatureUrl}
                    onChange={(e) => setDraftSignatureUrl(e.target.value)}
                    placeholder="https://drive.google.com/file/d/.../view"
                    style={{
                      width: '100%',
                      padding: '0.36rem 0.55rem',
                      borderRadius: '7px',
                      border: '1px solid rgba(255,255,255,0.2)',
                      background: '#0f172a',
                      color: '#ffffff',
                      fontSize: '0.76rem',
                      outline: 'none',
                    }}
                  />
                  {onSaveSignatureUrl && (
                    <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        disabled={isSavingSignature}
                        onClick={() => handleSaveSignatureClick()}
                        style={{
                          flex: 1,
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '0.3rem',
                          padding: '0.36rem 0.65rem',
                          borderRadius: '7px',
                          border: 'none',
                          background: '#0284c7',
                          color: '#ffffff',
                          fontSize: '0.76rem',
                          fontWeight: 700,
                          cursor: isSavingSignature ? 'wait' : 'pointer',
                        }}
                      >
                        <AppIcon name="check" size={13} />
                        {isSavingSignature ? 'កំពុងរក្សាទុក...' : 'រក្សាទុកហត្ថលេខា'}
                      </button>
                      {draftSignatureUrl.trim() && (
                        <button
                          type="button"
                          disabled={isSavingSignature}
                          onClick={() => handleSaveSignatureClick('')}
                          style={{
                            padding: '0.36rem 0.55rem',
                            borderRadius: '7px',
                            border: '1px solid rgba(255,255,255,0.2)',
                            background: 'transparent',
                            color: '#cbd5e1',
                            fontSize: '0.73rem',
                            fontWeight: 600,
                            cursor: 'pointer',
                          }}
                        >
                          ប្រើដើម
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </>
            ) : (
              <div
                style={{
                  background: 'rgba(30, 41, 59, 0.72)',
                  border: '1px solid rgba(148, 163, 184, 0.2)',
                  borderRadius: '10px',
                  padding: '0.68rem',
                  fontSize: '0.75rem',
                  color: '#cbd5e1',
                  lineHeight: 1.5,
                }}
              >
                ប្រើផ្ទាំង <strong>Font &amp; គម្លាត</strong> និង <strong>តារាង (Table)</strong> ដើម្បីកែពុម្ពអក្សរ ទំហំ គម្លាតជួរ បន្ទាត់តារាង និង Save Preset សម្រាប់លិខិតជូនដំណឹងនេះ។
              </div>
            )}
          </PrintStyleSidebar>
        )}

        {/* Right Live Preview Pane */}
        <div
          className="print-preview-stage"
          onClick={(e) => e.stopPropagation()}
          style={{ padding: '1rem 0.85rem 2.25rem' }}
        >
          {/* Post-Print Reminder Banner */}
          {isReceiptMode && hasTriggeredPrint && unprintedPaymentIds.length > 0 && onMarkAsPrinted && (
            <div
              className="no-print"
              style={{
                width: '100%',
                maxWidth: '1124px',
                marginBottom: '0.85rem',
                padding: '0.65rem 1rem',
                borderRadius: '10px',
                background: 'rgba(16, 185, 129, 0.16)',
                border: '1px solid rgba(16, 185, 129, 0.5)',
                color: '#d1fae5',
                fontSize: '0.84rem',
              }}
            >
              ប្រសិនបើ Print ចេញរួចរាល់ហើយ សូមចុចប៊ូតុង <strong>«Print រួច → ផ្ទេរទុក ({unprintedPaymentIds.length})»</strong> ដើម្បីកុំឱ្យលាយឡំជាមួយសិស្សបង់ប្រាក់ថ្មីនៅថ្ងៃស្អែក។
            </div>
          )}

          <div
            style={{
              width: '100%',
              display: 'flex',
              justifyContent: 'center',
            }}
          >
            {isReceiptMode ? renderReceiptSheets() : renderDueNotice()}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}

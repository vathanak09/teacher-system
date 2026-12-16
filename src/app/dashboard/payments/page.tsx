"use client";

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import {
  classService,
  paymentService,
  settingsService,
  studentService,
  teacherService,
} from '@/services/db';
import CustomDatePicker from '@/components/CustomDatePicker';
import CustomSelectDropdown from '@/components/CustomSelectDropdown';
import MultiSelectDropdown from '@/components/MultiSelectDropdown';
import MultiSortDropdown, { MultiSortOption, SortRule } from '@/components/MultiSortDropdown';
import ColumnHeaderControl, { ActiveColumnFiltersBar } from '@/components/table/ColumnHeaderControl';
import {
  applyColumnFilters,
  extractCascadingColumnOptions,
  setColumnFilterValues,
  type ColumnFiltersMap,
} from '@/utils/tableColumnFilter';
import { usePersistedSortRules } from '@/utils/multiSort';
import SearchClearButton from '@/components/SearchClearButton';
import { useConfirm, useConfirmWithReason } from '@/components/ConfirmDialog';
import EntityAuditHistoryModal from '@/components/audit/EntityAuditHistoryModal';
import PaymentPrintModal, { PrintDocPayload } from '@/components/PaymentPrintModal';
import GeneralInvoiceModal from '@/components/GeneralInvoiceModal';
import DueNoticePrintModal, {
  DueNoticeModalMode,
  DueNoticeSettingsPatch,
} from '@/components/DueNoticePrintModal';
import { DEFAULT_ONLINE_NOTICE_QR_URL } from '@/components/receipts/OnlineDueNoticeCard';
import StudentQuickEditModal from '@/components/StudentQuickEditModal';
import { OfficialReceiptItem } from '@/components/OfficialReceiptCard';
import {
  DEFAULT_NOTICE_CASHIER,
  DEFAULT_PENALTY_PERCENT_PER_DAY,
  DueNoticeItem,
  calculateNoticePenalty,
  getEffectiveNoticePrintCount,
} from '@/components/receipts/DueNoticeCard';
import { AppIcon } from '@/components/AppIcons';
import { formatYearMonthKh, isStudentActive } from '@/components/dashboard/dashboardMetrics';
import { useBackClose } from '@/utils/useBackClose';
import {
  addMonthsWithAnniversary,
  computeStudentBillingInfo,
  DEFAULT_RECEIPT_ADDRESS,
  DEFAULT_RECEIPT_CASHIER,
  DEFAULT_RECEIPT_HEADER_DRIVE_URL,
  DEFAULT_RECEIPT_PHONE,
  DEFAULT_UPCOMING_PAYMENT_DAYS,
  feeToRiels,
  formatDMYSlash,
  formatKhmerValidityPeriod,
  formatReceiptNo6Digit,
  formatRiels,
  getStudentClassInfo,
  normalizePaymentRiels,
  parseLocalDate,
  realignNextPaymentDateOnEnrollChange,
  resolveStudentCourseName,
  resolveTeacherShortCode,
  resolveUpcomingDaysSetting,
  StudentBillingInfo,
  toISODateString,
  UPCOMING_PAYMENT_DAYS_STORAGE_KEY,
} from '@/utils/paymentBilling';

type ActiveTab = 'due_overdue' | 'print_queue' | 'printed_archive' | 'all_students';

const PAYMENT_STUDENT_COL_WIDTHS_STORAGE_KEY = 'bsis_payment_student_col_widths_v1';

const PAYMENT_SORT_OPTIONS: MultiSortOption[] = [
  { value: 'classCode', label: 'ថ្នាក់រៀន / បន្ទប់' },
  { value: 'fullName', label: 'ឈ្មោះសិស្ស' },
  { value: 'studentId', label: 'អត្តលេខសិស្ស' },
  { value: 'dueDate', label: 'ថ្ងៃត្រូវបង់បន្ទាប់' },
  { value: 'enrollDay', label: 'ថ្ងៃខួបចូលរៀន (១-៣១)' },
  { value: 'enrollDate', label: 'ថ្ងៃខែឆ្នាំចូលរៀន' },
  { value: 'overdueDays', label: 'ចំនួនថ្ងៃលើស' },
  { value: 'level', label: 'វគ្គ / កម្រិតសិក្សា' },
  { value: 'shift', label: 'វេនសិក្សា' },
  { value: 'fee', label: 'ថ្លៃសិក្សា / ទឹកប្រាក់' },
  { value: 'teacherName', label: 'គ្រូបង្រៀន' },
  { value: 'status', label: 'ស្ថានភាពបង់ប្រាក់' },
];

const STATUS_SORT_RANK: Record<string, number> = {
  overdue: 1,
  due: 2,
  paid: 3,
  no_date: 4,
};

const UPCOMING_DAY_PRESETS = [1, 3, 5, 7, 10, 14, 30];

function isUpcomingPaymentRow(item: StudentBillingInfo, upcomingLimit: number): boolean {
  return (
    item.statusKey === 'paid' &&
    item.daysRemaining >= 1 &&
    item.daysRemaining <= upcomingLimit
  );
}

function getPaymentRowHighlightClass(
  item: StudentBillingInfo,
  upcomingLimit: number,
  isChecked = false
): string {
  const base =
    item.statusKey === 'overdue' || item.statusKey === 'due'
      ? 'pay-row-due-overdue'
      : isUpcomingPaymentRow(item, upcomingLimit)
        ? 'pay-row-upcoming'
        : 'pay-row-normal';
  return isChecked ? `${base} is-checked` : base;
}

const PAYMENT_SORT_FIELDS = PAYMENT_SORT_OPTIONS.map((o) => o.value);

const PRINTED_ARCHIVE_SORT_OPTIONS: MultiSortOption[] = [
  { value: 'printedAt', label: 'ថ្ងៃ Print រួច' },
  ...PAYMENT_SORT_OPTIONS,
];
const PRINTED_ARCHIVE_SORT_FIELDS = PRINTED_ARCHIVE_SORT_OPTIONS.map((o) => o.value);

function compareSortValues(valA: string | number, valB: string | number): number {
  if (typeof valA === 'number' && typeof valB === 'number') {
    return valA - valB;
  }
  return String(valA || '').localeCompare(String(valB || ''), 'km', { numeric: true });
}

export default function PaymentsPage() {
  const router = useRouter();
  const confirmDialog = useConfirm();
  const confirmWithReason = useConfirmWithReason();

  const [role, setRole] = useState('');
  const [schoolName, setSchoolName] = useState('សាលាអន្តរជាតិប្រេនស្តម');
  const [currentUserName, setCurrentUserName] = useState('');

  // Firestore Collections
  const [students, setStudents] = useState<any[]>([]);
  const [classesData, setClassesData] = useState<any[]>([]);
  const [teachersData, setTeachersData] = useState<any[]>([]);
  const [payments, setPayments] = useState<any[]>([]);

  // Settings
  const [syncSettings, setSyncSettings] = useState({
    googleSheetUrl: '',
    dueSheetName: 'សិស្សដល់ថ្ងៃនិងលើសថ្ងៃ',
    paidSheetName: 'សិស្សបង់រួច',
    upcomingDays: DEFAULT_UPCOMING_PAYMENT_DAYS,
    schoolPhone: DEFAULT_RECEIPT_PHONE,
    schoolAddress: DEFAULT_RECEIPT_ADDRESS,
    cashierName: DEFAULT_RECEIPT_CASHIER,
    cashierSignatureUrl: '',
    noticeCashierName: DEFAULT_NOTICE_CASHIER,
    noticeSignatureUrl: '',
    noticePenaltyPercent: DEFAULT_PENALTY_PERCENT_PER_DAY,
    onlineNoticeQrUrl: DEFAULT_ONLINE_NOTICE_QR_URL,
    headerLogoUrl: DEFAULT_RECEIPT_HEADER_DRIVE_URL,
    paymentNote: '',
  });
  const [fallbackStudentSheetUrl, setFallbackStudentSheetUrl] = useState('');

  // Filters & Tabs
  const [activeTab, setActiveTab] = useState<ActiveTab>('due_overdue');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedClasses, setSelectedClasses] = useState<string[]>([]);
  // Independent persisted sort rules per tab so each tab keeps its own view/print order
  const [dueOverdueSortRules, setDueOverdueSortRules] = usePersistedSortRules(
    'bsis_sort_rules_payments_due_overdue_v1',
    PAYMENT_SORT_FIELDS,
    []
  );
  const [printQueueSortRules, setPrintQueueSortRules] = usePersistedSortRules(
    'bsis_sort_rules_payments_print_queue_v1',
    PAYMENT_SORT_FIELDS,
    []
  );
  const [printedArchiveSortRules, setPrintedArchiveSortRules] = usePersistedSortRules(
    'bsis_sort_rules_payments_printed_archive_v1',
    PRINTED_ARCHIVE_SORT_FIELDS,
    []
  );
  const [allStudentsSortRules, setAllStudentsSortRules] = usePersistedSortRules(
    'bsis_sort_rules_payments_all_students_v1',
    PAYMENT_SORT_FIELDS,
    []
  );
  const [tabColFilters, setTabColFilters] = useState<Record<ActiveTab, ColumnFiltersMap>>({
    due_overdue: {},
    print_queue: {},
    printed_archive: {},
    all_students: {},
  });
  const setTabColFilter = (tab: ActiveTab, key: string, values: string[]) => {
    setTabColFilters((prev) => ({
      ...prev,
      [tab]: setColumnFilterValues(prev[tab], key, values),
    }));
  };
  const clearTabColFilters = (tab: ActiveTab) => {
    setTabColFilters((prev) => ({ ...prev, [tab]: {} }));
  };
  const activeTabSortRules =
    activeTab === 'due_overdue'
      ? dueOverdueSortRules
      : activeTab === 'print_queue'
        ? printQueueSortRules
        : activeTab === 'printed_archive'
          ? printedArchiveSortRules
          : allStudentsSortRules;
  const setActiveTabSortRules =
    activeTab === 'due_overdue'
      ? setDueOverdueSortRules
      : activeTab === 'print_queue'
        ? setPrintQueueSortRules
        : activeTab === 'printed_archive'
          ? setPrintedArchiveSortRules
          : setAllStudentsSortRules;
  const [dueSubFilter, setDueSubFilter] = useState<
    'all' | 'due_only' | 'overdue_only' | 'include_upcoming' | 'upcoming_only' | 'date_range' | 'select_days'
  >('all');
  const [dueDateFrom, setDueDateFrom] = useState<string>(() => toISODateString(new Date()));
  const [dueDateTo, setDueDateTo] = useState<string>(() =>
    toISODateString(new Date(Date.now() + 7 * 86400000))
  );
  const [selectedDueDates, setSelectedDueDates] = useState<string[]>([]);
  const [customUpcomingDays, setCustomUpcomingDays] = useState<number>(() => {
    if (typeof window !== 'undefined') {
      try {
        return resolveUpcomingDaysSetting(
          undefined,
          window.localStorage.getItem(UPCOMING_PAYMENT_DAYS_STORAGE_KEY)
        );
      } catch {
        // ignore storage errors
      }
    }
    return DEFAULT_UPCOMING_PAYMENT_DAYS;
  });
  const [customUpcomingDaysInput, setCustomUpcomingDaysInput] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      try {
        return String(
          resolveUpcomingDaysSetting(
            undefined,
            window.localStorage.getItem(UPCOMING_PAYMENT_DAYS_STORAGE_KEY)
          )
        );
      } catch {
        // ignore
      }
    }
    return String(DEFAULT_UPCOMING_PAYMENT_DAYS);
  });
  const [editingPrintCountId, setEditingPrintCountId] = useState<string | null>(null);
  const [editingPrintCountVal, setEditingPrintCountVal] = useState<string>('0');
  const [isBatchPrintCountOpen, setIsBatchPrintCountOpen] = useState<boolean>(false);
  const [batchPrintCountInput, setBatchPrintCountInput] = useState<string>('0');
  const [isUpdatingNoticeCounts, setIsUpdatingNoticeCounts] = useState<boolean>(false);
  const [activePenaltyPercent, setActivePenaltyPercent] = useState<number>(
    DEFAULT_PENALTY_PERCENT_PER_DAY
  );
  const [editingStudentModal, setEditingStudentModal] = useState<{
    student: any;
    roomAndTeacher?: string;
  } | null>(null);
  const [paidViewMode, setPaidViewMode] = useState<'latest_per_student' | 'all_receipts'>('all_receipts');
  const [paidMonthFilter, setPaidMonthFilter] = useState('all'); // 'all' or 'YYYY-MM'
  const [queueDateFilter, setQueueDateFilter] = useState('all'); // 'all' or 'YYYY-MM-DD'
  const [printedDateFilter, setPrintedDateFilter] = useState('all'); // 'all' or 'YYYY-MM-DD'
  const [showPreviousPrintedMonths, setShowPreviousPrintedMonths] = useState(false);
  const [expandedPreviousMonths, setExpandedPreviousMonths] = useState<Record<string, boolean>>({});
  const [showInactiveStudents, setShowInactiveStudents] = useState(false);
  const [allStudentsStatusFilter, setAllStudentsStatusFilter] = useState<
    'all' | 'due_overdue' | 'upcoming'
  >('all');

  // Batch Print Queue Selection
  const [selectedDueIds, setSelectedDueIds] = useState<string[]>([]);
  const [selectedQueueIds, setSelectedQueueIds] = useState<string[]>([]);
  const [selectedPrintedIds, setSelectedPrintedIds] = useState<string[]>([]);
  const [isUpdatingPrintStatus, setIsUpdatingPrintStatus] = useState(false);

  // Sync & Toast State
  const [isSyncingSheets, setIsSyncingSheets] = useState(false);
  const [isSyncSettingsOpen, setIsSyncSettingsOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  // Record Payment Modal State
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [isSavingPayment, setIsSavingPayment] = useState(false);
  const [payStudentDocId, setPayStudentDocId] = useState('');
  const [payReceiptNo, setPayReceiptNo] = useState('');
  const [payDate, setPayDate] = useState(toISODateString(new Date()));
  const [payValidFrom, setPayValidFrom] = useState('');
  const [payMonths, setPayMonths] = useState('1');
  const [payValidUntil, setPayValidUntil] = useState('');
  const [payUnitFee, setPayUnitFee] = useState('0');
  const [payDiscount, setPayDiscount] = useState('0');
  const [payIncludePenalty, setPayIncludePenalty] = useState(false);
  const [payPenaltyAmount, setPayPenaltyAmount] = useState('0');
  const [payOverdueDays, setPayOverdueDays] = useState(0);
  const [payAmount, setPayAmount] = useState('0');
  const [payMethod, setPayMethod] = useState('Cash');
  const [payCourseName, setPayCourseName] = useState('');
  const [payTeacherCode, setPayTeacherCode] = useState('');
  const [payNote, setPayNote] = useState('');

  // Print Modal & Student History Modal
  const [printDoc, setPrintDoc] = useState<PrintDocPayload | null>(null);
  const [isGeneralInvoiceOpen, setIsGeneralInvoiceOpen] = useState(false);
  const [dueNoticeModalState, setDueNoticeModalState] = useState<{
    items: DueNoticeItem[];
    title?: string;
    mode?: DueNoticeModalMode;
  } | null>(null);
  const [historyStudentBilling, setHistoryStudentBilling] = useState<StudentBillingInfo | null>(null);
  const [auditHistoryTarget, setAuditHistoryTarget] = useState<{
    studentId: string;
    title: string;
    subtitle?: string;
  } | null>(null);
  const paymentModalOpenedAtRef = useRef<number>(0);

  useBackClose(isPaymentModalOpen, () => setIsPaymentModalOpen(false), 'payments:payment-modal');
  useBackClose(Boolean(printDoc), () => setPrintDoc(null), 'payments:print-doc');
  useBackClose(isGeneralInvoiceOpen, () => setIsGeneralInvoiceOpen(false), 'payments:general-invoice');
  useBackClose(Boolean(dueNoticeModalState), () => setDueNoticeModalState(null), 'payments:due-notice');
  useBackClose(Boolean(historyStudentBilling), () => setHistoryStudentBilling(null), 'payments:student-history');
  useBackClose(Boolean(auditHistoryTarget), () => setAuditHistoryTarget(null), 'payments:audit-history');
  useBackClose(Boolean(editingStudentModal), () => setEditingStudentModal(null), 'payments:edit-student');
  useBackClose(isSyncSettingsOpen, () => setIsSyncSettingsOpen(false), 'payments:sync-settings');
  useBackClose(isBatchPrintCountOpen, () => setIsBatchPrintCountOpen(false), 'payments:batch-print-count');

  // Sticky & auto-compact / manually resizable Student Name column across all payment tabs
  const [scrolledRightTabs, setScrolledRightTabs] = useState<Partial<Record<ActiveTab, boolean>>>({});
  const [customStudentColWidths, setCustomStudentColWidths] = useState<Partial<Record<ActiveTab, number>>>({});
  const [resizingTab, setResizingTab] = useState<ActiveTab | null>(null);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(PAYMENT_STUDENT_COL_WIDTHS_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        const sanitized: Partial<Record<ActiveTab, number>> = {};
        (['due_overdue', 'print_queue', 'printed_archive', 'all_students'] as ActiveTab[]).forEach((tab) => {
          const val = Number(parsed[tab]);
          if (Number.isFinite(val) && val >= 84 && val <= 360) {
            sanitized[tab] = Math.round(val);
          }
        });
        setCustomStudentColWidths(sanitized);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const persistStudentColWidths = (next: Partial<Record<ActiveTab, number>>) => {
    try {
      window.localStorage.setItem(PAYMENT_STUDENT_COL_WIDTHS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  };

  useEffect(() => {
    setScrolledRightTabs({});
  }, [activeTab]);

  const handleTableHorizontalScroll =
    (tab: ActiveTab) => (e: React.UIEvent<HTMLDivElement>) => {
      const nextScrolled = e.currentTarget.scrollLeft > 12;
      setScrolledRightTabs((prev) =>
        Boolean(prev[tab]) === nextScrolled ? prev : { ...prev, [tab]: nextScrolled }
      );
    };

  const startResizeStudentCol =
    (tab: ActiveTab) => (e: React.PointerEvent<HTMLSpanElement>) => {
      e.preventDefault();
      e.stopPropagation();
      const thEl = e.currentTarget.closest('th');
      if (!thEl) return;
      const startWidth = thEl.getBoundingClientRect().width;
      const startX = e.clientX;
      setResizingTab(tab);

      let latestWidths: Partial<Record<ActiveTab, number>> = { ...customStudentColWidths };

      const onMove = (ev: PointerEvent) => {
        const nextWidth = Math.round(
          Math.min(360, Math.max(84, startWidth + (ev.clientX - startX)))
        );
        latestWidths = { ...latestWidths, [tab]: nextWidth };
        setCustomStudentColWidths(latestWidths);
      };

      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
        setResizingTab(null);
        persistStudentColWidths(latestWidths);
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
    };

  const resetStudentColWidth = (tab: ActiveTab) => {
    setCustomStudentColWidths((prev) => {
      const next = { ...prev };
      delete next[tab];
      persistStudentColWidths(next);
      return next;
    });
  };

  const getPaymentsTableProps = (tab: ActiveTab, minWidth: string) => {
    const customW = customStudentColWidths[tab];
    const isScrolledRight = Boolean(scrolledRightTabs[tab]);
    const isResizing = resizingTab === tab;
    const classes = [
      'payments-sticky-table',
      isScrolledRight ? 'is-scrolled-right' : '',
      isScrolledRight && !customW ? 'is-auto-compact' : '',
      customW ? 'has-custom-width' : '',
      isResizing ? 'is-resizing' : '',
    ]
      .filter(Boolean)
      .join(' ');
    const style: React.CSSProperties & { '--pay-student-col-w'?: string } = {
      width: '100%',
      borderCollapse: 'collapse',
      minWidth,
      textAlign: 'left',
      ...(customW ? { '--pay-student-col-w': `${customW}px` } : {}),
    };
    return { className: classes, style };
  };

  const renderStudentNameTh = (tab: ActiveTab, label: React.ReactNode, headerBg: string) => (
    <th
      className="pay-student-col"
      style={{
        background: headerBg,
        paddingRight: '1.05rem',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center' }}>{label}</div>
      <span
        role="separator"
        aria-orientation="vertical"
        className={`pay-col-resize-handle${resizingTab === tab ? ' is-resizing' : ''}`}
        onPointerDown={startResizeStudentCol(tab)}
        onDoubleClick={(e) => {
          e.stopPropagation();
          resetStudentColWidth(tab);
        }}
        title="អូសគែមស្តាំដើម្បី Resize ទទឹង • ចុចពីរដងដើម្បីប្ដូរស្វ័យប្រវត្តិពេលអូសទៅស្តាំ"
      />
    </th>
  );

  const showToast = (text: string, type: 'success' | 'error' = 'success') => {
    setToastMsg({ text, type });
    setTimeout(() => {
      setToastMsg((prev) => (prev?.text === text ? null : prev));
    }, 4500);
  };

  useEffect(() => {
    const currentRole = localStorage.getItem('userRole') || '';
    setRole(currentRole);
    if (currentRole !== 'admin') {
      router.push('/dashboard');
      return;
    }

    setSchoolName(localStorage.getItem('schoolName') || 'សាលាអន្តរជាតិប្រេនស្តម');
    setCurrentUserName(localStorage.getItem('userName') || 'Admin');
    try {
      const savedPct = localStorage.getItem('bsis_due_penalty_pct');
      if (savedPct !== null && !Number.isNaN(Number(savedPct))) {
        setActivePenaltyPercent(Math.max(0, Number(savedPct)));
      }
    } catch {
      // ignore
    }

    const unsubStudents = studentService.subscribeAll(setStudents);
    const unsubClasses = classService.subscribeAll(setClassesData);
    const unsubTeachers = teacherService.subscribeAll(setTeachersData);
    const unsubPayments = paymentService.subscribeAll(setPayments);
    const unsubPaymentSettings = settingsService.subscribeOne('paymentSyncSettings', (docData) => {
      if (docData) {
        let localUpcomingRaw: string | null = null;
        try {
          localUpcomingRaw = window.localStorage.getItem(UPCOMING_PAYMENT_DAYS_STORAGE_KEY);
        } catch {
          localUpcomingRaw = null;
        }
        const savedUpcoming = resolveUpcomingDaysSetting(docData, localUpcomingRaw);
        setCustomUpcomingDays(savedUpcoming);
        setCustomUpcomingDaysInput(String(savedUpcoming));
        const savedPenalty = Number(
          docData.noticePenaltyPercent ?? DEFAULT_PENALTY_PERCENT_PER_DAY
        );
        try {
          if (localStorage.getItem('bsis_due_penalty_pct') === null) {
            setActivePenaltyPercent(Math.max(0, savedPenalty));
          }
        } catch {
          setActivePenaltyPercent(Math.max(0, savedPenalty));
        }
        setSyncSettings((prev) => ({
          ...prev,
          googleSheetUrl: docData.googleSheetUrl || '',
          dueSheetName: docData.dueSheetName || 'សិស្សដល់ថ្ងៃនិងលើសថ្ងៃ',
          paidSheetName: docData.paidSheetName || 'សិស្សបង់រួច',
          upcomingDays: savedUpcoming,
          schoolPhone: docData.schoolPhone || DEFAULT_RECEIPT_PHONE,
          schoolAddress: docData.schoolAddress || DEFAULT_RECEIPT_ADDRESS,
          cashierName: docData.cashierName || DEFAULT_RECEIPT_CASHIER,
          cashierSignatureUrl: docData.cashierSignatureUrl || '',
          noticeCashierName: docData.noticeCashierName || DEFAULT_NOTICE_CASHIER,
          noticeSignatureUrl: docData.noticeSignatureUrl || '',
          noticePenaltyPercent: Number(
            docData.noticePenaltyPercent ?? DEFAULT_PENALTY_PERCENT_PER_DAY
          ),
          onlineNoticeQrUrl:
            docData.onlineNoticeQrUrl !== undefined
              ? docData.onlineNoticeQrUrl
              : DEFAULT_ONLINE_NOTICE_QR_URL,
          headerLogoUrl: docData.headerLogoUrl || DEFAULT_RECEIPT_HEADER_DRIVE_URL,
          paymentNote: docData.paymentNote || '',
        }));
      }
    });
    const unsubStudentSettings = settingsService.subscribeOne('studentSettings', (docData) => {
      if (docData?.googleSheetUrl) {
        setFallbackStudentSheetUrl(docData.googleSheetUrl);
      }
    });

    return () => {
      unsubStudents();
      unsubClasses();
      unsubTeachers();
      unsubPayments();
      unsubPaymentSettings();
      unsubStudentSettings();
    };
  }, [router]);

  const activeStudents = useMemo(() => {
    return students.filter((s) => {
      if (showInactiveStudents) return true;
      return isStudentActive(s.status);
    });
  }, [students, showInactiveStudents]);

  const effectiveUpcomingDays = Math.max(
    1,
    Number(customUpcomingDays || syncSettings.upcomingDays || DEFAULT_UPCOMING_PAYMENT_DAYS)
  );

  const billingList = useMemo(() => {
    return activeStudents.map((student) =>
      computeStudentBillingInfo(student, payments, classesData, undefined, effectiveUpcomingDays)
    );
  }, [activeStudents, payments, classesData, effectiveUpcomingDays]);

  // Unique class options for multi-select filter dropdown
  const classFilterOptions = useMemo(() => {
    const names = new Set<string>();
    classesData.forEach((c) => {
      const code = String(c.classCode || c.className || '').trim();
      if (code) names.add(code);
    });
    billingList.forEach((b) => {
      if (b.classCode) {
        b.classCode
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
          .forEach((c) => names.add(c));
      }
    });
    return Array.from(names)
      .sort()
      .map((name) => ({ value: name, label: name }));
  }, [classesData, billingList]);

  const matchesSearchAndClass = (student: any, classCode: string, roomAndTeacher: string) => {
    if (selectedClasses.length > 0) {
      const codes = String(classCode || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      if (!codes.some((c) => selectedClasses.includes(c))) return false;
    }
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      (student?.studentId || '').toLowerCase().includes(q) ||
      (student?.fullName || '').toLowerCase().includes(q) ||
      (student?.englishName || '').toLowerCase().includes(q) ||
      (student?.phoneNum || '').toLowerCase().includes(q) ||
      (roomAndTeacher || '').toLowerCase().includes(q)
    );
  };

  const getBillingSortValue = (b: StudentBillingInfo, field: string): string | number => {
    switch (field) {
      case 'classCode':
        return b.classCode || '';
      case 'fullName':
        return b.student?.fullName || '';
      case 'studentId':
        return b.student?.studentId || '';
      case 'gender':
        return b.student?.gender || '';
      case 'monthsDue':
        return b.monthsDue || 0;
      case 'dueDate':
        return parseLocalDate(b.dueDateStr)?.getTime() || 0;
      case 'enrollDay':
        return parseLocalDate(b.enrollDateStr)?.getDate() || 99;
      case 'enrollDate':
        return parseLocalDate(b.enrollDateStr)?.getTime() || 0;
      case 'overdueDays':
        return b.overdueDays || 0;
      case 'level':
        return b.student?.level || '';
      case 'shift':
        return b.student?.shift || '';
      case 'fee':
        return b.amountDue > 0 ? b.amountDue : b.monthlyFee || 0;
      case 'teacherName':
        return b.teacherName || '';
      case 'status':
        return STATUS_SORT_RANK[b.statusKey] ?? 9;
      default:
        return b.student?.studentId || '';
    }
  };

  const compareBillingByRules = (
    a: StudentBillingInfo,
    b: StudentBillingInfo,
    rules: SortRule[],
    fallback: (x: StudentBillingInfo, y: StudentBillingInfo) => number
  ): number => {
    for (const rule of rules) {
      const cmp = compareSortValues(
        getBillingSortValue(a, rule.field),
        getBillingSortValue(b, rule.field)
      );
      if (cmp !== 0) return rule.order === 'asc' ? cmp : -cmp;
    }
    return fallback(a, b);
  };

  // Available distinct due dates for multi-day selection ("ជ្រើសរើសថ្ងៃជាក់លាក់")
  const dueDateOptions = useMemo(() => {
    const counts = new Map<string, number>();
    billingList.forEach((b) => {
      if (!b.dueDateStr) return;
      counts.set(b.dueDateStr, (counts.get(b.dueDateStr) || 0) + 1);
    });
    return Array.from(counts.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([dateStr, count]) => ({
        value: dateStr,
        label: `${formatDMYSlash(dateStr) || dateStr} (${count} នាក់)`,
      }));
  }, [billingList]);

  // Column filter extractors for Billing rows (Due/Overdue & All Students)
  const billingColExtractors = useMemo(
    (): Record<string, (b: StudentBillingInfo) => unknown> => ({
      studentId: (b) => b.student?.studentId || '',
      fullName: (b) => b.student?.fullName || '',
      gender: (b) => b.student?.gender || '',
      shift: (b) => b.student?.shift || '',
      level: (b) => b.student?.level || '',
      levelShift: (b) => [b.student?.level, b.student?.shift].filter(Boolean).join(' / '),
      monthsDue: (b) => (b.monthsDue > 0 ? `${b.monthsDue} ខែ` : '0 ខែ'),
      dueDate: (b) => (b.dueDateStr ? formatDMYSlash(b.dueDateStr) : ''),
      enrollDate: (b) => (b.enrollDateStr ? formatDMYSlash(b.enrollDateStr) : ''),
      fee: (b) => formatRiels(b.amountDue > 0 ? b.amountDue : b.monthlyFee || 0),
      overdueDays: (b) => (b.overdueDays > 0 ? `${b.overdueDays} ថ្ងៃ` : '0 ថ្ងៃ'),
      roomAndTeacher: (b) => b.roomAndTeacher || '',
      status: (b) =>
        b.statusKey === 'overdue'
          ? 'លើសថ្ងៃ'
          : b.statusKey === 'due'
            ? 'ដល់ថ្ងៃ'
            : isUpcomingPaymentRow(b, effectiveUpcomingDays)
              ? 'ជិតដល់ថ្ងៃ'
              : b.statusKey === 'paid'
                ? 'បង់រួច'
                : 'មិនមានថ្ងៃ',
    }),
    [effectiveUpcomingDays]
  );

  const dueOverdueBaseList = useMemo(() => {
    return billingList.filter((b) => {
      if (!matchesSearchAndClass(b.student, b.classCode, b.roomAndTeacher)) return false;
      if (dueSubFilter === 'due_only') return b.statusKey === 'due';
      if (dueSubFilter === 'overdue_only') return b.statusKey === 'overdue';
      if (dueSubFilter === 'upcoming_only') {
        return isUpcomingPaymentRow(b, effectiveUpcomingDays);
      }
      if (dueSubFilter === 'include_upcoming') {
        return (
          b.statusKey === 'due' ||
          b.statusKey === 'overdue' ||
          isUpcomingPaymentRow(b, effectiveUpcomingDays)
        );
      }
      if (dueSubFilter === 'date_range') {
        if (!b.dueDateStr) return false;
        if (dueDateFrom && b.dueDateStr < dueDateFrom) return false;
        if (dueDateTo && b.dueDateStr > dueDateTo) return false;
        return true;
      }
      if (dueSubFilter === 'select_days') {
        if (!b.dueDateStr) return false;
        if (selectedDueDates.length === 0) return true;
        return selectedDueDates.includes(b.dueDateStr);
      }
      return b.statusKey === 'due' || b.statusKey === 'overdue';
    });
  }, [
    billingList,
    dueSubFilter,
    dueDateFrom,
    dueDateTo,
    selectedDueDates,
    effectiveUpcomingDays,
    searchQuery,
    selectedClasses,
  ]);

  // Due & Overdue List (គិតតាមថ្ងៃខួបចូលរៀន + ចន្លោះថ្ងៃ + ជ្រើសថ្ងៃជាក់លាក់ + ជិតដល់ថ្ងៃ + Column Filters)
  const dueOverdueList = useMemo(() => {
    const colFiltered = applyColumnFilters(
      dueOverdueBaseList,
      tabColFilters.due_overdue,
      billingColExtractors
    );
    return [...colFiltered].sort((a, b) =>
      compareBillingByRules(a, b, dueOverdueSortRules, (x, y) => {
        const rankX = STATUS_SORT_RANK[x.statusKey] ?? 9;
        const rankY = STATUS_SORT_RANK[y.statusKey] ?? 9;
        if (rankX !== rankY) return rankX - rankY;
        if (y.overdueDays !== x.overdueDays) return y.overdueDays - x.overdueDays;
        if (x.daysRemaining !== y.daysRemaining) return x.daysRemaining - y.daysRemaining;
        return (x.student.studentId || '').localeCompare(y.student.studentId || '');
      })
    );
  }, [dueOverdueBaseList, tabColFilters.due_overdue, billingColExtractors, dueOverdueSortRules]);

  // All Due/Overdue rows for Sync (ignores temporary UI sub-filter except class/search if desired — let's sync full active due/overdue cleanly!)
  const dueRowsForSync = useMemo(() => {
    return billingList
      .filter((b) => b.statusKey === 'due' || b.statusKey === 'overdue')
      .sort((a, b) => b.overdueDays - a.overdueDays);
  }, [billingList]);

  // Paid Student Records List (សិស្សដែលបង់រួច)
  const paidMonthOptions = useMemo(() => {
    const set = new Set<string>();
    payments.forEach((p) => {
      if (typeof p.paymentDate === 'string' && p.paymentDate.length >= 7) {
        set.add(p.paymentDate.slice(0, 7));
      }
    });
    return Array.from(set)
      .sort((a, b) => b.localeCompare(a))
      .map((ym) => ({ value: ym, label: ym }));
  }, [payments]);

  const allEnrichedPaidEntries = useMemo(() => {
    const studentMap = new Map<string, any>();
    students.forEach((s) => studentMap.set(s.id, s));

    return payments
      .map((p) => {
        const studentDocId = p.studentDocId || p.studentId;
        const student = studentMap.get(studentDocId);
        const classInfo = student
          ? getStudentClassInfo(student, classesData)
          : {
              classCode: p.className || '',
              teacherName: p.teacherName || '',
              roomAndTeacher: p.roomAndTeacher || p.className || '',
            };
        const enrollDateStr = student?.enrollDate || p.enrollDate || '';
        const validUntil = p.validUntil || student?.nextPaymentDate || '';
        const validFrom = p.validFrom || p.paymentDate || '';
        const validityPeriod =
          p.validityPeriod || formatKhmerValidityPeriod(validFrom, validUntil);
        const courseName =
          p.courseName ||
          (student ? resolveStudentCourseName(student, classesData) : '') ||
          p.level ||
          '';
        const teacherShortCode =
          p.teacherShortCode ||
          resolveTeacherShortCode(
            classInfo.teacherName || p.teacherName,
            teachersData,
            classInfo.classCode
          );
        const printStatus: 'pending' | 'printed' =
          p.printStatus === 'printed' ? 'printed' : 'pending';
        const printedAt = typeof p.printedAt === 'string' ? p.printedAt : '';
        const printedDateKey = printedAt ? printedAt.slice(0, 10) : '';

        return {
          payment: p,
          studentDocId,
          student,
          receiptNo: formatReceiptNo6Digit(p.receiptNo || p.id),
          studentIdCode: student?.studentId || p.studentIdCode || '',
          studentName: student?.fullName || p.studentName || '',
          gender: student?.gender || p.gender || '',
          shift: student?.shift || p.shift || '',
          level: student?.level || p.level || '',
          enrollDateStr,
          validFrom,
          validUntil,
          validityPeriod,
          courseName,
          teacherShortCode,
          roomAndTeacher: classInfo.roomAndTeacher || p.roomAndTeacher || '',
          classCode: classInfo.classCode,
          paymentDate: p.paymentDate || '',
          amount: normalizePaymentRiels(p.amount, p),
          printStatus,
          printedAt,
          printedDateKey,
        };
      })
      .sort((a, b) => {
        const da = parseLocalDate(a.paymentDate)?.getTime() || 0;
        const db = parseLocalDate(b.paymentDate)?.getTime() || 0;
        if (db !== da) return db - da;
        return (b.receiptNo || '').localeCompare(a.receiptNo || '');
      });
  }, [payments, students, classesData, teachersData]);

  // Separate Queue: Receipts waiting to be printed (today's / newly recorded)
  const pendingQueueTotalCount = useMemo(
    () => allEnrichedPaidEntries.filter((e) => e.printStatus !== 'printed').length,
    [allEnrichedPaidEntries]
  );

  const printedArchiveTotalCount = useMemo(
    () => allEnrichedPaidEntries.filter((e) => e.printStatus === 'printed').length,
    [allEnrichedPaidEntries]
  );

  const queueDateOptions = useMemo(() => {
    const set = new Set<string>();
    allEnrichedPaidEntries.forEach((item) => {
      if (item.printStatus !== 'printed' && item.paymentDate) {
        set.add(item.paymentDate);
      }
    });
    return Array.from(set)
      .sort((a, b) => b.localeCompare(a))
      .map((d) => ({ value: d, label: formatDMYSlash(d) || d }));
  }, [allEnrichedPaidEntries]);

  const getPaidEntrySortValue = (
    item: (typeof allEnrichedPaidEntries)[number],
    field: string
  ): string | number => {
    switch (field) {
      case 'receiptNo':
        return item.receiptNo || '';
      case 'printedAt':
        return parseLocalDate(item.printedDateKey)?.getTime() || 0;
      case 'paymentDate':
        return parseLocalDate(item.paymentDate)?.getTime() || 0;
      case 'gender':
        return item.gender || '';
      case 'classCode':
        return item.classCode || '';
      case 'fullName':
        return item.studentName || '';
      case 'studentId':
        return item.studentIdCode || '';
      case 'dueDate':
        return parseLocalDate(item.validUntil)?.getTime() || 0;
      case 'enrollDay':
        return parseLocalDate(item.enrollDateStr)?.getDate() || 99;
      case 'enrollDate':
        return parseLocalDate(item.enrollDateStr)?.getTime() || 0;
      case 'overdueDays':
        return parseLocalDate(item.paymentDate)?.getTime() || 0;
      case 'level':
        return item.level || '';
      case 'shift':
        return item.shift || '';
      case 'fee':
        return item.amount || 0;
      case 'teacherName':
        return item.roomAndTeacher || '';
      case 'status':
        return item.printStatus === 'printed' ? 2 : 1;
      default:
        return item.receiptNo || '';
    }
  };

  const sortPaidEntriesByRules = (
    list: typeof allEnrichedPaidEntries,
    rules: SortRule[]
  ): typeof allEnrichedPaidEntries => {
    if (rules.length === 0) return list;
    return [...list].sort((a, b) => {
      for (const rule of rules) {
        const cmp = compareSortValues(
          getPaidEntrySortValue(a, rule.field),
          getPaidEntrySortValue(b, rule.field)
        );
        if (cmp !== 0) return rule.order === 'asc' ? cmp : -cmp;
      }
      return (b.receiptNo || '').localeCompare(a.receiptNo || '');
    });
  };

  const paidEntryColExtractors = useMemo(
    (): Record<string, (item: (typeof allEnrichedPaidEntries)[number]) => unknown> => ({
      receiptNo: (item) => item.receiptNo || '',
      printedAt: (item) => (item.printedDateKey ? formatDMYSlash(item.printedDateKey) : 'Print រួច'),
      paymentDate: (item) => (item.paymentDate ? formatDMYSlash(item.paymentDate) : ''),
      fullName: (item) => item.studentName || '',
      gender: (item) => item.gender || '',
      levelShift: (item) => [item.courseName || item.level, item.shift].filter(Boolean).join(' • '),
      validityPeriod: (item) => item.validityPeriod || '',
      dueDate: (item) => (item.validUntil ? formatDMYSlash(item.validUntil) : ''),
      fee: (item) => formatRiels(item.amount || 0),
      roomAndTeacher: (item) => item.roomAndTeacher || '',
    }),
    []
  );

  const printQueueBaseEntries = useMemo(() => {
    return allEnrichedPaidEntries.filter((item) => {
      if (item.printStatus === 'printed') return false;
      if (queueDateFilter !== 'all' && item.paymentDate !== queueDateFilter) {
        return false;
      }
      return matchesSearchAndClass(
        item.student || {
          studentId: item.studentIdCode,
          fullName: item.studentName,
        },
        item.classCode,
        item.roomAndTeacher
      );
    });
  }, [allEnrichedPaidEntries, queueDateFilter, searchQuery, selectedClasses]);

  const printQueueEntries = useMemo(() => {
    const colFiltered = applyColumnFilters(
      printQueueBaseEntries,
      tabColFilters.print_queue,
      paidEntryColExtractors
    );
    return sortPaidEntriesByRules(colFiltered, printQueueSortRules);
  }, [printQueueBaseEntries, tabColFilters.print_queue, paidEntryColExtractors, printQueueSortRules]);

  const printedDateOptions = useMemo(() => {
    const set = new Set<string>();
    allEnrichedPaidEntries.forEach((item) => {
      if (item.printStatus === 'printed' && item.printedDateKey) {
        set.add(item.printedDateKey);
      }
    });
    return Array.from(set)
      .sort((a, b) => b.localeCompare(a))
      .map((d) => ({ value: d, label: formatDMYSlash(d) || d }));
  }, [allEnrichedPaidEntries]);

  // Separate Archive: Receipts already printed (kept isolated from new pending payments)
  const currentMonthYM = useMemo(() => toISODateString(new Date()).slice(0, 7), []);
  const currentMonthLabelKh = useMemo(() => formatYearMonthKh(currentMonthYM), [currentMonthYM]);

  const printedArchiveBaseEntries = useMemo(() => {
    let list = allEnrichedPaidEntries.filter((item) => item.printStatus === 'printed');
    if (paidViewMode === 'latest_per_student') {
      const seen = new Set<string>();
      list = list.filter((item) => {
        const key = item.studentDocId || item.studentIdCode;
        if (!key || seen.has(key)) return false;
        seen.add(key);
        return true;
      });
    }

    return list.filter((item) => {
      if (paidMonthFilter !== 'all' && !item.paymentDate.startsWith(paidMonthFilter)) {
        return false;
      }
      if (printedDateFilter !== 'all' && item.printedDateKey !== printedDateFilter) {
        return false;
      }
      return matchesSearchAndClass(
        item.student || {
          studentId: item.studentIdCode,
          fullName: item.studentName,
        },
        item.classCode,
        item.roomAndTeacher
      );
    });
  }, [
    allEnrichedPaidEntries,
    paidViewMode,
    paidMonthFilter,
    printedDateFilter,
    searchQuery,
    selectedClasses,
  ]);

  const printedArchiveEntries = useMemo(() => {
    const colFiltered = applyColumnFilters(
      printedArchiveBaseEntries,
      tabColFilters.printed_archive,
      paidEntryColExtractors
    );
    return sortPaidEntriesByRules(colFiltered, printedArchiveSortRules);
  }, [
    printedArchiveBaseEntries,
    tabColFilters.printed_archive,
    paidEntryColExtractors,
    printedArchiveSortRules,
  ]);

  const isPrintedArchiveExplicitlyFiltered =
    paidMonthFilter !== 'all' || printedDateFilter !== 'all';

  const {
    currentMonthPrintedEntries,
    previousMonthPrintedGroups,
    previousMonthsPrintedCount,
  } = useMemo(() => {
    const current: typeof printedArchiveEntries = [];
    const olderByMonth = new Map<string, typeof printedArchiveEntries>();

    for (const item of printedArchiveEntries) {
      const isCurrentMonth =
        (item.printedDateKey && item.printedDateKey.startsWith(currentMonthYM)) ||
        (item.paymentDate && item.paymentDate.startsWith(currentMonthYM));
      if (isCurrentMonth) {
        current.push(item);
      } else {
        const ym =
          (item.printedDateKey && item.printedDateKey.length >= 7
            ? item.printedDateKey.slice(0, 7)
            : item.paymentDate && item.paymentDate.length >= 7
              ? item.paymentDate.slice(0, 7)
              : '') || 'unknown';
        const bucket = olderByMonth.get(ym) || [];
        bucket.push(item);
        olderByMonth.set(ym, bucket);
      }
    }

    const groups = Array.from(olderByMonth.entries())
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([ym, entries]) => ({
        ym,
        label: ym === 'unknown' ? 'ខែមុនៗ (មិនមានកាលបរិច្ឆេទ)' : formatYearMonthKh(ym),
        entries,
      }));

    const olderCount = groups.reduce((sum, g) => sum + g.entries.length, 0);
    return {
      currentMonthPrintedEntries: current,
      previousMonthPrintedGroups: groups,
      previousMonthsPrintedCount: olderCount,
    };
  }, [printedArchiveEntries, currentMonthYM]);

  const primaryPrintedArchiveEntries = isPrintedArchiveExplicitlyFiltered
    ? printedArchiveEntries
    : currentMonthPrintedEntries;

  // Combined paid entries for Google Sheets Sync
  const paidEntries = allEnrichedPaidEntries;

  // Keep selections clean when due/queue/archive items change
  useEffect(() => {
    const validDueSet = new Set(dueOverdueList.map((r) => String(r.student.id)));
    setSelectedDueIds((prev) => prev.filter((id) => validDueSet.has(id)));
  }, [dueOverdueList]);

  useEffect(() => {
    const validQueueSet = new Set(printQueueEntries.map((r) => String(r.payment.id)));
    setSelectedQueueIds((prev) => prev.filter((id) => validQueueSet.has(id)));
  }, [printQueueEntries]);

  useEffect(() => {
    const validPrintedSet = new Set(printedArchiveEntries.map((r) => String(r.payment.id)));
    setSelectedPrintedIds((prev) => prev.filter((id) => validPrintedSet.has(id)));
  }, [printedArchiveEntries]);

  const buildDueNoticeItem = (b: StudentBillingInfo): DueNoticeItem => ({
    student: b.student,
    classCode: b.classCode,
    teacherName: b.teacherName,
    teacherShortCode: resolveTeacherShortCode(b.teacherName, teachersData, b.classCode),
    roomAndTeacher: b.roomAndTeacher,
    monthlyFee: b.monthlyFee,
    enrollDateStr: b.enrollDateStr,
    dueDateStr: b.dueDateStr,
    statusKey: b.statusKey,
    monthsDue: Math.max(1, b.monthsDue || 1),
    overdueDays: Math.max(0, b.overdueDays || 0),
    daysRemaining: b.daysRemaining,
    amountDue: Math.max(b.amountDue, b.monthlyFee),
    noticePrintCount: getEffectiveNoticePrintCount(b.student, b.dueDateStr),
    lastNoticePrintedAt: String(b.student?.lastDueNoticePrintedAt || ''),
  });

  const handleRecordDueNoticesPrinted = async (printedItems: DueNoticeItem[]) => {
    if (!printedItems.length) return;
    const uniqueByStudent = new Map<string, DueNoticeItem>();
    printedItems.forEach((it) => {
      const sid = String(it.student?.id || '');
      if (sid && !uniqueByStudent.has(sid)) {
        uniqueByStudent.set(sid, it);
      }
    });
    const entries = Array.from(uniqueByStudent.entries());
    if (entries.length === 0) return;

    const nowIso = new Date().toISOString();
    try {
      await Promise.all(
        entries.map(([sid, it]) => {
          const latestStudent = students.find((s) => String(s.id) === sid) || it.student;
          const prevCount = getEffectiveNoticePrintCount(latestStudent, it.dueDateStr);
          return studentService.update(
            sid,
            {
              dueNoticePrintCount: prevCount + 1,
              dueNoticeCycleKey: it.dueDateStr || '',
              lastDueNoticePrintedAt: nowIso,
            },
            { skipAudit: true }
          );
        })
      );
      showToast(`បានកត់ត្រាចំនួនព្រីនលិខិតជូនដំណឹង +1 សម្រាប់សិស្ស ${entries.length} នាក់!`);
    } catch (error) {
      console.error('Failed recording due notice print counts:', error);
      showToast('មានបញ្ហាក្នុងការកត់ត្រាចំនួនព្រីនលិខិតជូនដំណឹង!', 'error');
    }
  };

  const handleSetSingleNoticePrintCount = async (
    item: StudentBillingInfo,
    nextCount: number
  ) => {
    const safe = Math.max(0, Math.floor(Number(nextCount) || 0));
    const nowIso = new Date().toISOString();
    try {
      await studentService.update(
        item.student.id,
        {
          dueNoticePrintCount: safe,
          dueNoticeCycleKey: item.dueDateStr || '',
          lastDueNoticePrintedAt:
            safe > 0 ? item.student.lastDueNoticePrintedAt || nowIso : '',
        },
        { skipAudit: true }
      );
    } catch (error) {
      console.error('Failed updating single notice print count:', error);
      showToast('មានបញ្ហាក្នុងការកែចំនួនព្រីន!', 'error');
    }
  };

  const handleBatchSetNoticePrintCount = async (
    mode: 'set' | 'increment' | 'reset',
    explicitValue?: number
  ) => {
    const targets =
      selectedDueIds.length > 0
        ? dueOverdueList.filter((item) => selectedDueIds.includes(String(item.student.id)))
        : dueOverdueList;
    if (targets.length === 0) {
      showToast('គ្មានសិស្សក្នុងបញ្ជីសម្រាប់កែចំនួនព្រីនទេ!', 'error');
      return;
    }

    const fixedVal = Math.max(
      0,
      Math.floor(Number(explicitValue ?? batchPrintCountInput) || 0)
    );
    const nowIso = new Date().toISOString();

    setIsUpdatingNoticeCounts(true);
    try {
      await Promise.all(
        targets.map((item) => {
          const prev = getEffectiveNoticePrintCount(item.student, item.dueDateStr);
          const next =
            mode === 'reset' ? 0 : mode === 'increment' ? prev + 1 : fixedVal;
          return studentService.update(
            item.student.id,
            {
              dueNoticePrintCount: next,
              dueNoticeCycleKey: item.dueDateStr || '',
              lastDueNoticePrintedAt:
                next > 0 ? item.student.lastDueNoticePrintedAt || nowIso : '',
            },
            { skipAudit: true }
          );
        })
      );
      if (mode === 'reset') {
        showToast(`បានសម្អាតចំនួនព្រីនទៅ 0 សម្រាប់សិស្ស ${targets.length} នាក់!`);
      } else if (mode === 'increment') {
        showToast(`បានបូក +1 ចំនួនព្រីនសម្រាប់សិស្ស ${targets.length} នាក់!`);
      } else {
        showToast(`បានកែចំនួនព្រីនជា ${fixedVal} ដង សម្រាប់សិស្ស ${targets.length} នាក់!`);
      }
      setIsBatchPrintCountOpen(false);
    } catch (error) {
      console.error('Failed batch updating notice print counts:', error);
      showToast('មានបញ្ហាក្នុងការកែចំនួនព្រីនទាំងអស់!', 'error');
    } finally {
      setIsUpdatingNoticeCounts(false);
    }
  };

  const openDueNoticesModal = (mode: DueNoticeModalMode) => {
    const targets =
      selectedDueIds.length > 0
        ? dueOverdueList.filter((item) => selectedDueIds.includes(String(item.student.id)))
        : dueOverdueList;
    if (targets.length === 0) {
      showToast('មិនមានសិស្សដល់ថ្ងៃ ឬលើសថ្ងៃសម្រាប់ Print ទេ!', 'error');
      return;
    }
    const labelMode =
      mode === 'online_a6'
        ? 'A6 ផ្ដេក • QR Code Online'
        : '6 លិខិត/ទំព័រ A4 បញ្ឈរ';
    setDueNoticeModalState({
      items: targets.map(buildDueNoticeItem),
      mode,
      title:
        selectedDueIds.length > 0
          ? `Print លិខិតជូនដំណឹង${mode === 'online_a6' ? ' Online' : ''} ដែលបានជ្រើស (${targets.length} នាក់ • ${labelMode})`
          : `Print លិខិតជូនដំណឹង${mode === 'online_a6' ? ' Online' : ''} សិស្សដល់ថ្ងៃ & លើសថ្ងៃ (${targets.length} នាក់ • ${labelMode})`,
    });
  };

  const handleBatchPrintDueNotices = () => openDueNoticesModal('a4_6up');
  const handleBatchPrintOnlineDueNotices = () => openDueNoticesModal('online_a6');

  const openStudentQuickEdit = (studentOrId: any, roomAndTeacher?: string) => {
    const targetId =
      typeof studentOrId === 'string'
        ? studentOrId
        : String(studentOrId?.id || '');
    const latest =
      (targetId ? students.find((s) => String(s.id) === targetId) : null) ||
      (typeof studentOrId === 'object' ? studentOrId : null);
    if (!latest || !latest.id) {
      showToast('រកមិនឃើញទិន្នន័យសិស្សនេះក្នុងប្រព័ន្ធទេ!', 'error');
      return;
    }
    setEditingStudentModal({ student: latest, roomAndTeacher });
  };

  const handleTableUpcomingDaysChange = (
    raw: string,
    autoShowUpcomingInDueTab = false
  ) => {
    setCustomUpcomingDaysInput(raw);
    const trimmed = raw.trim();
    if (!trimmed) return;
    const parsed = parseInt(trimmed, 10);
    if (!Number.isFinite(parsed) || parsed < 1) return;
    const clamped = Math.min(365, Math.max(1, parsed));
    setCustomUpcomingDays(clamped);
    setSyncSettings((s) => ({ ...s, upcomingDays: clamped }));
    if (
      autoShowUpcomingInDueTab &&
      activeTab === 'due_overdue' &&
      (dueSubFilter === 'all' || dueSubFilter === 'due_only' || dueSubFilter === 'overdue_only')
    ) {
      setDueSubFilter('include_upcoming');
    }
    try {
      window.localStorage.setItem(UPCOMING_PAYMENT_DAYS_STORAGE_KEY, String(clamped));
    } catch {
      // ignore storage errors
    }
    void settingsService
      .add({ upcomingDays: clamped, upcomingDaysExplicit: true }, 'paymentSyncSettings')
      .catch((err) => console.warn('Failed persisting upcomingDays setting:', err));
  };

  const handleTablePenaltyPercentChange = (raw: string) => {
    const parsed = Number(raw);
    if (Number.isNaN(parsed) || parsed < 0 || parsed > 100) return;
    setActivePenaltyPercent(parsed);
    try {
      localStorage.setItem('bsis_due_penalty_pct', String(parsed));
    } catch {
      // ignore
    }
  };

  const dueOverdueTotalPenalty = useMemo(() => {
    return dueOverdueList.reduce((sum, item) => {
      const base = Math.max(Number(item.amountDue || 0), Number(item.monthlyFee || 0));
      return sum + calculateNoticePenalty(base, item.overdueDays, activePenaltyPercent);
    }, 0);
  }, [dueOverdueList, activePenaltyPercent]);

  const handleSaveNoticeSettings = async (patch: DueNoticeSettingsPatch) => {
    if (patch.noticePenaltyPercent !== undefined) {
      setActivePenaltyPercent(Math.max(0, Number(patch.noticePenaltyPercent) || 0));
    }
    const nextPatch = {
      ...(patch.noticeCashierName !== undefined
        ? { noticeCashierName: patch.noticeCashierName }
        : {}),
      ...(patch.noticeSignatureUrl !== undefined
        ? { noticeSignatureUrl: patch.noticeSignatureUrl }
        : {}),
      ...(patch.noticePenaltyPercent !== undefined
        ? { noticePenaltyPercent: patch.noticePenaltyPercent }
        : {}),
      ...(patch.onlineNoticeQrUrl !== undefined
        ? { onlineNoticeQrUrl: patch.onlineNoticeQrUrl }
        : {}),
    };
    const nextSettings = {
      ...syncSettings,
      ...nextPatch,
      id: 'paymentSyncSettings',
    };
    setSyncSettings((prev) => ({
      ...prev,
      ...nextPatch,
    }));
    try {
      await settingsService.add(nextSettings, 'paymentSyncSettings');
      showToast('បានរក្សាទុកព័ត៌មានបេឡា ហត្ថលេខា និងភាគរយផាកពិន័យរួចរាល់!');
    } catch (error) {
      console.error('Failed saving due notice settings:', error);
      showToast('មានបញ្ហាក្នុងការរក្សាទុកការកំណត់លិខិតជូនដំណឹង!', 'error');
    }
  };

  const buildReceiptItem = (row: (typeof allEnrichedPaidEntries)[number]): OfficialReceiptItem => ({
    payment: row.payment,
    student: row.student || {
      studentId: row.studentIdCode,
      fullName: row.studentName,
      gender: row.gender,
      shift: row.shift,
      level: row.level,
      enrollDate: row.enrollDateStr,
    },
    roomAndTeacher: row.roomAndTeacher,
    classCode: row.classCode,
    courseName: row.courseName,
    teacherShortCode: row.teacherShortCode,
  });

  const handleSaveSignatureUrl = async (nextUrl: string) => {
    const cleaned = nextUrl.trim();
    const updatedSettings = {
      ...syncSettings,
      cashierSignatureUrl: cleaned,
      id: 'paymentSyncSettings',
    };
    setSyncSettings((prev) => ({ ...prev, cashierSignatureUrl: cleaned }));
    try {
      await settingsService.add(updatedSettings, 'paymentSyncSettings');
      showToast(
        cleaned
          ? 'បានរក្សាទុក Link ហត្ថលេខាទៅក្នុងប្រព័ន្ធរួចរាល់!'
          : 'បានប្តូរត្រឡប់ទៅប្រើហត្ថលេខាលំនាំដើមវិញ!'
      );
    } catch (error) {
      console.error('Failed saving signature URL:', error);
      showToast('មានបញ្ហាក្នុងការរក្សាទុក Link ហត្ថលេខា!', 'error');
    }
  };

  const handleMarkPaymentsPrinted = async (paymentIds: string[]) => {
    if (!paymentIds.length) return;
    setIsUpdatingPrintStatus(true);
    try {
      const nowIso = new Date().toISOString();
      const batchId = `BATCH-${nowIso.slice(0, 16).replace(/[-:T]/g, '')}`;
      await Promise.all(
        paymentIds.map((id) =>
          paymentService.update(
            id,
            {
              printStatus: 'printed',
              printedAt: nowIso,
              printBatchId: batchId,
            },
            { skipAudit: true }
          )
        )
      );
      setSelectedQueueIds((prev) => prev.filter((id) => !paymentIds.includes(id)));
      showToast(
        `បានផ្ទេរវិក្កយបត្រ ${paymentIds.length} ទៅបញ្ជី «Print រួច» ដោយឡែករួចរាល់!`
      );
    } catch (error) {
      console.error('Failed marking payments as printed:', error);
      showToast('មានបញ្ហាក្នុងការប្តូរស្ថានភាព Print!', 'error');
    } finally {
      setIsUpdatingPrintStatus(false);
    }
  };

  const handleMovePaymentsToQueue = async (paymentIds: string[]) => {
    if (!paymentIds.length) return;
    setIsUpdatingPrintStatus(true);
    try {
      await Promise.all(
        paymentIds.map((id) =>
          paymentService.update(
            id,
            {
              printStatus: 'pending',
              printedAt: '',
              printBatchId: '',
            },
            { skipAudit: true }
          )
        )
      );
      setSelectedPrintedIds((prev) => prev.filter((id) => !paymentIds.includes(id)));
      showToast(`បានផ្ទេរវិក្កយបត្រ ${paymentIds.length} ត្រឡប់ទៅ «ត្រូវ Print» វិញ!`);
    } catch (error) {
      console.error('Failed moving payments back to print queue:', error);
      showToast('មានបញ្ហាក្នុងការផ្ទេរវិក្កយបត្រ!', 'error');
    } finally {
      setIsUpdatingPrintStatus(false);
    }
  };

  const handleBatchPrintQueue = () => {
    const targets =
      selectedQueueIds.length > 0
        ? printQueueEntries.filter((r) => selectedQueueIds.includes(String(r.payment.id)))
        : printQueueEntries;
    if (targets.length === 0) {
      showToast('មិនមានវិក្កយបត្រក្នុងបញ្ជីត្រូវ Print ទេ!', 'error');
      return;
    }
    setPrintDoc({
      type: 'receipt_batch',
      items: targets.map(buildReceiptItem),
      title: `បោះពុម្ពបញ្ជីត្រូវ Print (${targets.length} វិក្កយបត្រ)`,
    });
  };

  const handleBatchPrintArchive = () => {
    const targets =
      selectedPrintedIds.length > 0
        ? printedArchiveEntries.filter((r) => selectedPrintedIds.includes(String(r.payment.id)))
        : primaryPrintedArchiveEntries;
    if (targets.length === 0) {
      showToast('សូមជ្រើសរើសវិក្កយបត្រដែលចង់ Print ម្តងទៀត!', 'error');
      return;
    }
    setPrintDoc({
      type: 'receipt_batch',
      items: targets.map(buildReceiptItem),
      title: `បោះពុម្ពឡើងវិញ (${targets.length} វិក្កយបត្រ)`,
    });
  };

  const matchedBillingStudents = useMemo(() => {
    return billingList.filter((b) =>
      matchesSearchAndClass(b.student, b.classCode, b.roomAndTeacher)
    );
  }, [billingList, searchQuery, selectedClasses]);

  const filteredHighlightCounts = useMemo(() => {
    let dueOverdue = 0;
    let upcoming = 0;
    matchedBillingStudents.forEach((b) => {
      if (b.statusKey === 'due' || b.statusKey === 'overdue') {
        dueOverdue += 1;
      } else if (isUpcomingPaymentRow(b, effectiveUpcomingDays)) {
        upcoming += 1;
      }
    });
    return { dueOverdue, upcoming, total: matchedBillingStudents.length };
  }, [matchedBillingStudents, effectiveUpcomingDays]);

  const allStudentsBaseList = useMemo(() => {
    return matchedBillingStudents.filter((b) => {
      if (allStudentsStatusFilter === 'due_overdue') {
        return b.statusKey === 'due' || b.statusKey === 'overdue';
      }
      if (allStudentsStatusFilter === 'upcoming') {
        return isUpcomingPaymentRow(b, effectiveUpcomingDays);
      }
      return true;
    });
  }, [matchedBillingStudents, allStudentsStatusFilter, effectiveUpcomingDays]);

  const filteredAllStudents = useMemo(() => {
    const colFiltered = applyColumnFilters(
      allStudentsBaseList,
      tabColFilters.all_students,
      billingColExtractors
    );
    return [...colFiltered].sort((a, b) =>
      compareBillingByRules(a, b, allStudentsSortRules, (x, y) =>
        (x.student.studentId || '').localeCompare(y.student.studentId || '')
      )
    );
  }, [allStudentsBaseList, tabColFilters.all_students, billingColExtractors, allStudentsSortRules]);

  // Dashboard Statistics
  const stats = useMemo(() => {
    const overdueCount = billingList.filter((b) => b.statusKey === 'overdue').length;
    const dueTodayCount = billingList.filter((b) => b.statusKey === 'due').length;
    const dueAndOverdueList = billingList.filter(
      (b) => b.statusKey === 'due' || b.statusKey === 'overdue'
    );
    const totalDueAmount = dueAndOverdueList.reduce((sum, b) => sum + b.amountDue, 0);
    const paidValidCount = billingList.filter((b) => b.statusKey === 'paid').length;
    const upcomingCount = billingList.filter((b) =>
      isUpcomingPaymentRow(b, effectiveUpcomingDays)
    ).length;

    const currentYM = toISODateString(new Date()).slice(0, 7);
    const currentMonthRevenue = payments
      .filter((p) => typeof p.paymentDate === 'string' && p.paymentDate.startsWith(currentYM))
      .reduce((sum, p) => sum + normalizePaymentRiels(p.amount, p), 0);

    return {
      overdueCount,
      dueTodayCount,
      dueOverdueTotalCount: dueAndOverdueList.length,
      totalDueAmount,
      paidValidCount,
      upcomingCount,
      currentMonthRevenue,
    };
  }, [billingList, payments, effectiveUpcomingDays]);

  const generateNextReceiptNo = () => {
    let maxNum = 0;
    payments.forEach((p) => {
      if (typeof p.receiptNo === 'string') {
        const match = p.receiptNo.match(/(\d+)$/);
        if (match) {
          const n = parseInt(match[1], 10);
          if (!isNaN(n) && n > maxNum) maxNum = n;
        }
      }
    });
    return String(maxNum + 1).padStart(6, '0');
  };

  const applyPaymentStudentDefaults = (
    studentDocId: string,
    monthsOverride?: number,
    paymentDateOverride?: string
  ) => {
    const student = students.find((s) => s.id === studentDocId);
    if (!student) return;

    const billing = computeStudentBillingInfo(student, payments, classesData);
    const classInfo = getStudentClassInfo(student, classesData);
    const todayStr = paymentDateOverride || toISODateString(new Date());
    const startFrom = billing.dueDateStr || billing.enrollDateStr || todayStr;
    const defaultMonths = monthsOverride ?? Math.max(1, billing.monthsDue || 1);
    const unitFee = feeToRiels(student.fee);
    const anchorDate = student.enrollDate || student.billingStartDate || startFrom;
    const nextUntil = addMonthsWithAnniversary(
      startFrom,
      defaultMonths,
      anchorDate
    );

    const defaultPenalty = calculateNoticePenalty(
      unitFee * defaultMonths,
      billing.overdueDays,
      activePenaltyPercent
    );

    setPayStudentDocId(studentDocId);
    setPayValidFrom(startFrom);
    setPayMonths(String(defaultMonths));
    setPayValidUntil(nextUntil);
    setPayUnitFee(String(unitFee));
    setPayDiscount('0');
    setPayOverdueDays(Math.max(0, billing.overdueDays || 0));
    setPayIncludePenalty(false);
    setPayPenaltyAmount(String(defaultPenalty));
    setPayAmount(String(Math.max(0, unitFee * defaultMonths)));
    setPayCourseName(resolveStudentCourseName(student, classesData));
    setPayTeacherCode(
      resolveTeacherShortCode(classInfo.teacherName, teachersData, classInfo.classCode)
    );
  };

  const openRecordPaymentModal = (billing?: StudentBillingInfo) => {
    paymentModalOpenedAtRef.current = Date.now();
    const todayStr = toISODateString(new Date());
    setPayReceiptNo(generateNextReceiptNo());
    setPayDate(todayStr);
    setPayMethod('Cash');
    setPayNote('');

    if (billing) {
      applyPaymentStudentDefaults(billing.student.id, Math.max(1, billing.monthsDue || 1), todayStr);
    } else {
      setPayStudentDocId('');
      setPayValidFrom(todayStr);
      setPayMonths('1');
      setPayValidUntil(addMonthsWithAnniversary(todayStr, 1, todayStr));
      setPayUnitFee('0');
      setPayDiscount('0');
      setPayOverdueDays(0);
      setPayIncludePenalty(false);
      setPayPenaltyAmount('0');
      setPayAmount('0');
      setPayCourseName('');
      setPayTeacherCode('');
    }
    setIsPaymentModalOpen(true);
  };

  const handleRecalcFromFields = (
    nextFrom: string,
    nextMonthsStr: string,
    nextUnitFeeStr: string,
    nextDiscountStr: string,
    nextIncludePenalty?: boolean,
    nextPenaltyStr?: string,
    recalcPenaltyFromBase?: boolean
  ) => {
    const student = students.find((s) => s.id === payStudentDocId);
    const m = Math.max(1, parseInt(nextMonthsStr, 10) || 1);
    const unit = Math.max(0, parseFloat(nextUnitFeeStr) || 0);
    const disc = Math.max(0, parseFloat(nextDiscountStr) || 0);
    const includePen = nextIncludePenalty ?? payIncludePenalty;

    let penVal = Math.max(0, parseFloat(nextPenaltyStr ?? payPenaltyAmount) || 0);
    if (recalcPenaltyFromBase && payOverdueDays > 0) {
      penVal = calculateNoticePenalty(unit * m, payOverdueDays, activePenaltyPercent);
      setPayPenaltyAmount(String(penVal));
    }

    if (nextFrom) {
      const anchorDate = student?.enrollDate || student?.billingStartDate || nextFrom;
      setPayValidUntil(
        addMonthsWithAnniversary(nextFrom, m, anchorDate)
      );
    }
    setPayAmount(String(Math.max(0, unit * m - disc + (includePen ? penVal : 0))));
  };

  const savePaymentRecord = async (openPreviewNow: boolean) => {
    const student = students.find((s) => s.id === payStudentDocId);
    if (!student) {
      showToast('សូមជ្រើសរើសសិស្សជាមុនសិន!', 'error');
      return;
    }
    if (!payValidUntil) {
      showToast('សូមកំណត់ថ្ងៃខែឆ្នាំបង់ប្រាក់បន្ទាប់!', 'error');
      return;
    }

    setIsSavingPayment(true);
    try {
      const classInfo = getStudentClassInfo(student, classesData);
      const monthsPaid = Math.max(1, parseInt(payMonths, 10) || 1);
      const unitFee = Math.max(0, parseFloat(payUnitFee) || 0);
      const discount = Math.max(0, parseFloat(payDiscount) || 0);
      const penaltyAmount = payIncludePenalty
        ? Math.max(0, Math.round(parseFloat(payPenaltyAmount) || 0))
        : 0;
      const amount = Math.max(0, parseFloat(payAmount) || 0);
      const validityPeriod = formatKhmerValidityPeriod(payValidFrom || payDate, payValidUntil);
      const receiptNo = formatReceiptNo6Digit(payReceiptNo.trim() || generateNextReceiptNo());
      const resolvedCourse =
        payCourseName.trim() || resolveStudentCourseName(student, classesData) || student.level || '';
      const resolvedTeacherCode =
        payTeacherCode.trim() ||
        resolveTeacherShortCode(classInfo.teacherName, teachersData, classInfo.classCode);

      const payload = {
        receiptNo,
        studentDocId: student.id,
        studentId: student.id, // backwards-compatible field
        studentIdCode: student.studentId || '',
        studentName: student.fullName || '',
        gender: student.gender || '',
        shift: student.shift || '',
        level: student.level || '',
        courseName: resolvedCourse,
        teacherShortCode: resolvedTeacherCode,
        enrollDate: student.enrollDate || '',
        className: classInfo.classCode,
        teacherName: classInfo.teacherName,
        roomAndTeacher: classInfo.roomAndTeacher,
        paymentDate: payDate,
        validFrom: payValidFrom || payDate,
        validUntil: payValidUntil,
        validityPeriod,
        monthsPaid,
        unitFee: Math.round(unitFee),
        discount: Math.round(discount),
        penaltyIncluded: payIncludePenalty,
        penaltyAmount,
        amount: Math.round(amount),
        currency: 'KHR',
        method: payMethod,
        note: payNote.trim(),
        recordedBy: currentUserName,
        printStatus: 'pending',
        printedAt: '',
        printBatchId: '',
      };

      const editDurationMs = paymentModalOpenedAtRef.current
        ? Date.now() - paymentModalOpenedAtRef.current
        : undefined;
      const savedId = await paymentService.add(payload, undefined, {
        editDurationMs,
        studentId: student.id,
        studentName: student.fullName,
        source: 'payment_modal',
      });
      await studentService.update(
        student.id,
        {
          nextPaymentDate: payValidUntil,
          dueNoticePrintCount: 0,
          dueNoticeCycleKey: payValidUntil,
          lastDueNoticePrintedAt: '',
        },
        { source: 'payment_recorded' }
      );

      setIsPaymentModalOpen(false);
      showToast(`បានកត់ត្រាវិក្កយបត្រ ${receiptNo} និងដាក់ចូលបញ្ជី «ត្រូវ Print» រួចរាល់!`);

      if (openPreviewNow) {
        setPrintDoc({
          type: 'receipt',
          payment: { ...payload, id: savedId },
          student,
          roomAndTeacher: classInfo.roomAndTeacher,
          courseName: resolvedCourse,
          teacherShortCode: resolvedTeacherCode,
        });
      }
    } catch (error) {
      console.error('Error saving payment:', error);
      showToast('មានបញ្ហាក្នុងការរក្សាទុកការបង់ប្រាក់!', 'error');
    } finally {
      setIsSavingPayment(false);
    }
  };

  const handleSavePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    await savePaymentRecord(false);
  };

  const handleDeletePayment = async (paymentRecord: any) => {
    const { confirmed, reason } = await confirmWithReason({
      title: 'បញ្ជាក់ការលុបវិក្កយបត្រ',
      message: `តើអ្នកពិតជាចង់លុបវិក្កយបត្រ "${paymentRecord.receiptNo || ''}" មែនទេ? ថ្ងៃបង់ប្រាក់បន្ទាប់របស់សិស្សនឹងត្រូវគណនាត្រឡប់វិញដោយស្វ័យប្រវត្តិ។`,
      confirmText: 'លុបវិក្កយបត្រ',
      variant: 'danger',
      reasonLabel: 'មូលហេតុនៃការលុបវិក្កយបត្រ',
      requireReason: true,
      quickReasons: ['កត់ច្រឡំចំនួនប្រាក់', 'កត់ច្រឡំសិស្ស', 'វិក្កយបត្រស្ទួន', 'លុបដើម្បីកែថ្មី'],
    });
    if (!confirmed) return;

    try {
      const targetStudentId = paymentRecord.studentDocId || paymentRecord.studentId;
      await paymentService.delete(paymentRecord.id, {
        reason,
        studentId: targetStudentId,
        studentName: paymentRecord.studentName,
        source: 'payment_delete',
      });
      const studentDocId = targetStudentId;
      const student = students.find((s) => s.id === studentDocId);
      if (student) {
        const remaining = payments
          .filter(
            (p) =>
              p.id !== paymentRecord.id &&
              (p.studentDocId === studentDocId || p.studentId === studentDocId)
          )
          .sort((a, b) => {
            const da = parseLocalDate(a.paymentDate)?.getTime() || 0;
            const db = parseLocalDate(b.paymentDate)?.getTime() || 0;
            return db - da;
          });
        const rawFallback =
          remaining.length > 0
            ? remaining[0].validUntil || ''
            : student.billingStartDate || student.enrollDate || '';
        const realignedFallback = student.enrollDate
          ? realignNextPaymentDateOnEnrollChange(rawFallback, student.enrollDate) || rawFallback
          : rawFallback;
        await studentService.update(
          student.id,
          {
            nextPaymentDate: realignedFallback,
          },
          {
            reason: `កែថ្ងៃបង់ប្រាក់ក្រោយលុបវិក្កយបត្រ ${paymentRecord.receiptNo || ''}: ${reason}`,
            source: 'payment_deleted',
          }
        );
      }
      showToast('បានលុបវិក្កយបត្រដោយជោគជ័យ!');
    } catch (error) {
      console.error('Error deleting payment:', error);
      showToast('បរាជ័យក្នុងការលុបវិក្កយបត្រ!', 'error');
    }
  };

  const extractSpreadsheetId = (rawUrl: string): string => {
    const trimmed = (rawUrl || '').trim();
    if (!trimmed) return '';
    const match = trimmed.match(/\/d\/([a-zA-Z0-9-_]+)/);
    if (match?.[1]) return match[1];
    if (trimmed.length > 20 && !trimmed.includes('/')) return trimmed;
    return '';
  };

  const effectiveSheetUrl = syncSettings.googleSheetUrl || fallbackStudentSheetUrl;

  const handleSyncToGoogleSheets = async () => {
    const spreadsheetId = extractSpreadsheetId(effectiveSheetUrl);
    if (!spreadsheetId) {
      showToast('សូមចូលកំណត់ Link Google Sheets ជាមុនសិន!', 'error');
      setIsSyncSettingsOpen(true);
      return;
    }

    const dueRows = dueRowsForSync.map((item, idx) => [
      idx + 1,
      item.student.studentId || '',
      item.student.fullName || '',
      item.student.gender || '',
      item.student.shift || '',
      item.student.level || '',
      item.monthsDue,
      formatDMYSlash(item.dueDateStr),
      item.amountDue,
      item.overdueDays,
      item.roomAndTeacher || '',
    ]);

    const paidRows = paidEntries.map((row) => [
      row.receiptNo,
      row.studentIdCode,
      row.studentName,
      row.gender,
      row.shift,
      row.level,
      formatDMYSlash(row.enrollDateStr),
      formatDMYSlash(row.validUntil),
      row.validityPeriod,
      row.roomAndTeacher || '',
    ]);

    setIsSyncingSheets(true);
    try {
      const res = await fetch('/api/sync-payments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          spreadsheetId,
          dueSheetName: syncSettings.dueSheetName || 'សិស្សដល់ថ្ងៃនិងលើសថ្ងៃ',
          paidSheetName: syncSettings.paidSheetName || 'សិស្សបង់រួច',
          dueRows,
          paidRows,
        }),
      });
      const result = await res.json();
      if (!res.ok) {
        showToast(result.error || 'Sync ទៅ Google Sheets បរាជ័យ!', 'error');
        return;
      }
      showToast(
        `Sync រួចរាល់! (ដល់ថ្ងៃ/លើសថ្ងៃ៖ ${result.dueCount} នាក់, បង់រួច៖ ${result.paidCount} ជួរ)`
      );
    } catch (error: any) {
      showToast(`មានបញ្ហា៖ ${error.message}`, 'error');
    } finally {
      setIsSyncingSheets(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    const resolvedUpcoming = Math.max(
      1,
      Math.min(365, Math.round(Number(syncSettings.upcomingDays) || DEFAULT_UPCOMING_PAYMENT_DAYS))
    );
    try {
      await settingsService.add(
        {
          ...syncSettings,
          upcomingDays: resolvedUpcoming,
          upcomingDaysExplicit: true,
          id: 'paymentSyncSettings',
        },
        'paymentSyncSettings'
      );
      setCustomUpcomingDays(resolvedUpcoming);
      setCustomUpcomingDaysInput(String(resolvedUpcoming));
      try {
        window.localStorage.setItem(UPCOMING_PAYMENT_DAYS_STORAGE_KEY, String(resolvedUpcoming));
      } catch {
        // ignore
      }
      setIsSyncSettingsOpen(false);
      showToast('បានរក្សាទុកការកំណត់ដោយជោគជ័យ!');
    } catch (error) {
      console.error('Failed saving payment settings', error);
      showToast('មានបញ្ហាក្នុងការរក្សាទុកការកំណត់!', 'error');
    }
  };

  if (role !== 'admin') return null;

  const liveModalValidity = formatKhmerValidityPeriod(payValidFrom || payDate, payValidUntil);

  const PAYMENT_COL_FILTER_LABELS: Record<string, string> = {
    receiptNo: 'លេខវិក្កយបត្រ',
    printedAt: 'ថ្ងៃ Print រួច',
    paymentDate: 'ថ្ងៃបង់ប្រាក់',
    studentId: 'អត្តលេខសិស្ស',
    fullName: 'ឈ្មោះសិស្ស',
    gender: 'ភេទ',
    shift: 'វេនសិក្សា',
    level: 'វគ្គ',
    levelShift: 'វគ្គ & វេន',
    monthsDue: 'ចំនួនខែត្រូវបង់',
    validityPeriod: 'សុពលភាព',
    dueDate: 'ថ្ងៃត្រូវបង់បន្ទាប់',
    enrollDate: 'ថ្ងៃខួបចូលរៀន',
    fee: 'ទឹកប្រាក់ / ថ្លៃសិក្សា',
    overdueDays: 'ចំនួនថ្ងៃលើស',
    roomAndTeacher: 'បន្ទប់ & គ្រូ',
    status: 'ស្ថានភាព',
  };

  const renderBillingHeader = (
    tab: 'due_overdue' | 'all_students',
    label: string,
    filterKey: string,
    sortField?: string,
    sortType: 'text' | 'number' | 'date' = 'text'
  ) => {
    const baseList = tab === 'due_overdue' ? dueOverdueBaseList : allStudentsBaseList;
    const sortRules = tab === 'due_overdue' ? dueOverdueSortRules : allStudentsSortRules;
    const onSortRulesChange =
      tab === 'due_overdue' ? setDueOverdueSortRules : setAllStudentsSortRules;
    const activeFilters = tabColFilters[tab];
    return (
      <ColumnHeaderControl
        label={label}
        sortField={sortField}
        sortRules={sortRules}
        onSortRulesChange={onSortRulesChange}
        sortType={sortType}
        filterOptions={extractCascadingColumnOptions(
          baseList,
          activeFilters,
          filterKey,
          billingColExtractors
        )}
        selectedValues={activeFilters[filterKey] || []}
        onFilterChange={(vals) => setTabColFilter(tab, filterKey, vals)}
      />
    );
  };

  const renderPaidHeader = (
    tab: 'print_queue' | 'printed_archive',
    label: string,
    filterKey: string,
    sortField?: string,
    sortType: 'text' | 'number' | 'date' = 'text'
  ) => {
    const baseList = tab === 'print_queue' ? printQueueBaseEntries : printedArchiveBaseEntries;
    const sortRules = tab === 'print_queue' ? printQueueSortRules : printedArchiveSortRules;
    const onSortRulesChange =
      tab === 'print_queue' ? setPrintQueueSortRules : setPrintedArchiveSortRules;
    const activeFilters = tabColFilters[tab];
    return (
      <ColumnHeaderControl
        label={label}
        sortField={sortField}
        sortRules={sortRules}
        onSortRulesChange={onSortRulesChange}
        sortType={sortType}
        filterOptions={extractCascadingColumnOptions(
          baseList,
          activeFilters,
          filterKey,
          paidEntryColExtractors
        )}
        selectedValues={activeFilters[filterKey] || []}
        onFilterChange={(vals) => setTabColFilter(tab, filterKey, vals)}
      />
    );
  };

  const renderPrintedArchiveTable = (
    entries: typeof printedArchiveEntries,
    emptyText: string
  ) => {
    const entryIds = entries.map((r) => String(r.payment.id));
    const allInGroupSelected =
      entryIds.length > 0 && entryIds.every((id) => selectedPrintedIds.includes(id));

    return (
      <div
        className="table-responsive"
        style={{ overflowX: 'auto' }}
        onScroll={handleTableHorizontalScroll('printed_archive')}
      >
        <table {...getPaymentsTableProps('printed_archive', '1200px')}>
          <thead>
            <tr style={{ background: 'rgba(16, 185, 129, 0.08)', borderBottom: '1px solid var(--border-color)' }}>
              <th style={{ width: '42px', textAlign: 'center' }}>
                <input
                  type="checkbox"
                  checked={allInGroupSelected}
                  onChange={(e) => {
                    if (e.target.checked) {
                      setSelectedPrintedIds((prev) => Array.from(new Set([...prev, ...entryIds])));
                    } else {
                      const removeSet = new Set(entryIds);
                      setSelectedPrintedIds((prev) => prev.filter((id) => !removeSet.has(id)));
                    }
                  }}
                />
              </th>
              <th>{renderPaidHeader('printed_archive', 'លេខវិក្កយបត្រ', 'receiptNo', 'receiptNo')}</th>
              <th>{renderPaidHeader('printed_archive', 'ថ្ងៃ Print រួច', 'printedAt', 'printedAt', 'date')}</th>
              {renderStudentNameTh(
                'printed_archive',
                renderPaidHeader('printed_archive', 'អត្តលេខ & ឈ្មោះសិស្ស', 'fullName', 'fullName'),
                'color-mix(in srgb, #10b981 9%, var(--modal-bg))'
              )}
              <th>{renderPaidHeader('printed_archive', 'ភេទ', 'gender', 'gender')}</th>
              <th>{renderPaidHeader('printed_archive', 'វគ្គ & វេន', 'levelShift', 'shift')}</th>
              <th>{renderPaidHeader('printed_archive', 'សុពលភាព', 'validityPeriod')}</th>
              <th>{renderPaidHeader('printed_archive', 'ថ្ងៃបង់បន្ទាប់', 'dueDate', 'dueDate', 'date')}</th>
              <th>{renderPaidHeader('printed_archive', 'ទឹកប្រាក់', 'fee', 'fee', 'number')}</th>
              <th>{renderPaidHeader('printed_archive', 'បន្ទប់ & គ្រូ', 'roomAndTeacher', 'teacherName')}</th>
              <th style={{ textAlign: 'right' }}>ជម្រើស</th>
            </tr>
          </thead>
          <tbody>
            {entries.map((row) => {
              const idStr = String(row.payment.id);
              const isChecked = selectedPrintedIds.includes(idStr);
              return (
                <tr
                  key={idStr}
                  style={{
                    borderBottom: '1px solid var(--border-color)',
                    background: isChecked ? 'rgba(16, 185, 129, 0.05)' : 'transparent',
                  }}
                >
                  <td style={{ textAlign: 'center' }}>
                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={(e) =>
                        setSelectedPrintedIds((prev) =>
                          e.target.checked
                            ? [...prev, idStr]
                            : prev.filter((x) => x !== idStr)
                        )
                      }
                    />
                  </td>
                  <td>
                    <strong style={{ color: '#059669' }}>{row.receiptNo}</strong>
                  </td>
                  <td>
                    <span
                      style={{
                        padding: '0.18rem 0.5rem',
                        borderRadius: '999px',
                        background: 'rgba(16, 185, 129, 0.12)',
                        color: '#059669',
                        fontWeight: 700,
                        fontSize: '0.78rem',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {row.printedDateKey ? formatDMYSlash(row.printedDateKey) : 'Print រួច'}
                    </span>
                  </td>
                  <td
                    className="pay-student-col"
                    title={row.studentName || ''}
                    style={{
                      background: isChecked
                        ? 'color-mix(in srgb, #10b981 7%, var(--modal-bg))'
                        : 'var(--modal-bg)',
                    }}
                  >
                    <div className="pay-student-name" style={{ fontWeight: 700 }}>{row.studentName || '-'}</div>
                    <div className="pay-student-id-sub" style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
                      <code>{row.studentIdCode || '-'}</code>
                    </div>
                  </td>
                  <td>{row.gender || '-'}</td>
                  <td>
                    <div style={{ fontWeight: 600, fontSize: '0.86rem' }}>{row.courseName || row.level || '-'}</div>
                    <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
                      {[row.level, row.shift].filter(Boolean).join(' • ') || '-'}
                    </div>
                  </td>
                  <td>
                    <span
                      style={{
                        padding: '0.2rem 0.55rem',
                        borderRadius: '8px',
                        background: 'rgba(16, 185, 129, 0.12)',
                        color: '#059669',
                        fontWeight: 600,
                        fontSize: '0.84rem',
                      }}
                    >
                      {row.validityPeriod || '-'}
                    </span>
                  </td>
                  <td style={{ fontWeight: 600 }}>{formatDMYSlash(row.validUntil) || '-'}</td>
                  <td style={{ fontWeight: 700 }}>{formatRiels(row.amount)}</td>
                  <td>{row.roomAndTeacher || '-'}</td>
                  <td className="actions-cell" style={{ textAlign: 'right' }}>
                    <div style={{ display: 'inline-flex', gap: '0.35rem', justifyContent: 'flex-end', flexWrap: 'nowrap' }}>
                      <button
                        type="button"
                        onClick={() =>
                          openStudentQuickEdit(
                            row.student || row.payment.studentDocId || row.payment.studentId,
                            row.roomAndTeacher
                          )
                        }
                        className="btn btn-outline"
                        style={{
                          padding: '0.3rem 0.55rem',
                          fontSize: '0.78rem',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.25rem',
                          flexShrink: 0,
                        }}
                        title="មើល ឬកែប្រែព័ត៌មានសិស្ស"
                      >
                        <AppIcon name="edit" size={13} />
                        <span>ព័ត៌មាន</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setPrintDoc({
                            type: 'receipt',
                            ...buildReceiptItem(row),
                            roomAndTeacher: row.roomAndTeacher,
                          })
                        }
                        className="btn btn-outline"
                        style={{
                          padding: '0.3rem 0.6rem',
                          fontSize: '0.8rem',
                          borderColor: '#3b82f6',
                          color: '#3b82f6',
                        }}
                        title="Print វិក្កយបត្រម្តងទៀត"
                      >
                        Print ម្តងទៀត
                      </button>
                      <button
                        type="button"
                        disabled={isUpdatingPrintStatus}
                        onClick={() => handleMovePaymentsToQueue([idStr])}
                        className="btn btn-outline"
                        style={{
                          padding: '0.3rem 0.55rem',
                          fontSize: '0.8rem',
                          borderColor: '#f59e0b',
                          color: '#d97706',
                        }}
                        title="ផ្ទេរត្រឡប់ទៅត្រូវ Print វិញ"
                      >
                        ផ្ទេរវិញ
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeletePayment(row.payment)}
                        className="btn"
                        style={{
                          padding: '0.3rem 0.55rem',
                          fontSize: '0.8rem',
                          background: 'rgba(239, 68, 68, 0.1)',
                          color: '#ef4444',
                          border: 'none',
                        }}
                      >
                        លុប
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
            {entries.length === 0 && (
              <tr>
                <td colSpan={11} style={{ padding: '2.5rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
                  {emptyText}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    );
  };

  return (
    <div style={{ maxWidth: '1480px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* Toast Notification */}
      {toastMsg && (
        <div
          style={{
            position: 'fixed',
            bottom: '1.5rem',
            right: '1.5rem',
            zIndex: 35000,
            padding: '0.85rem 1.25rem',
            borderRadius: '12px',
            background: toastMsg.type === 'error' ? '#ef4444' : '#10b981',
            color: '#ffffff',
            fontWeight: 600,
            boxShadow: '0 12px 28px rgba(0,0,0,0.25)',
            maxWidth: '90vw',
          }}
        >
          {toastMsg.text}
        </div>
      )}

      {/* Header */}
      <div
        className="glass-panel"
        style={{
          padding: '1.25rem 1.5rem',
          borderRadius: '18px',
          border: '1px solid var(--border-color)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '1rem',
        }}
      >
        <div>
          <h1 style={{ margin: 0, fontSize: '1.5rem', fontWeight: 800 }}>ការបង់ប្រាក់សិស្ស</h1>
          <p style={{ margin: '0.25rem 0 0 0', fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
            គណនាស្វ័យប្រវត្តិតាមថ្ងៃខួបចូលរៀនរបស់សិស្សម្នាក់ៗ ព្រមទាំងបញ្ជូនទៅ Google Sheets និង Print ក្នុងកម្មវិធី
          </p>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.6rem', alignItems: 'center' }}>
          <button
            type="button"
            onClick={() => openRecordPaymentModal()}
            className="btn btn-primary"
            style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', padding: '0.55rem 1rem' }}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
              <line x1="12" y1="5" x2="12" y2="19" />
              <line x1="5" y1="12" x2="19" y2="12" />
            </svg>
            កត់ត្រាបង់ប្រាក់
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('print_queue');
              if (pendingQueueTotalCount > 0) {
                handleBatchPrintQueue();
              }
            }}
            className="btn btn-outline"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.45rem',
              padding: '0.55rem 1rem',
              borderColor: '#4f46e5',
              color: '#4f46e5',
              background: pendingQueueTotalCount > 0 ? 'rgba(79, 70, 229, 0.08)' : 'transparent',
              fontWeight: 700,
            }}
          >
            <AppIcon name="printer" size={16} />
            Print A4 ({pendingQueueTotalCount})
          </button>

          {role === 'admin' && (
            <button
              type="button"
              onClick={() => router.push('/dashboard/audit-logs')}
              className="btn btn-outline"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.45rem',
                padding: '0.55rem 0.9rem',
                borderColor: 'rgba(124, 58, 237, 0.38)',
                color: '#7c3aed',
                fontWeight: 700,
              }}
              title="បើកមើលកំណត់ត្រាការកែប្រែ & លុបទាំងអស់"
            >
              <AppIcon name="clock" size={16} />
              ប្រវត្តិកែប្រែ (Log)
            </button>
          )}

          <button
            type="button"
            onClick={() => setIsGeneralInvoiceOpen(true)}
            className="btn btn-outline"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.45rem',
              padding: '0.55rem 1rem',
              borderColor: '#233349',
              color: '#233349',
              background: 'rgba(35, 51, 73, 0.06)',
              fontWeight: 700,
            }}
            title="បង្កើត និងព្រីនវិក្កយបត្រសម្រាប់ប្រើប្រាស់ទូទៅ (ទំហំ A5, ខ្មែរ/អង់គ្លេស, USD & KHR)"
          >
            <AppIcon name="file-text" size={16} />
            វិក្កយបត្រទូទៅ (A5)
          </button>

          <button
            type="button"
            onClick={handleSyncToGoogleSheets}
            disabled={isSyncingSheets}
            className="btn btn-outline"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.45rem',
              padding: '0.55rem 1rem',
              borderColor: '#10b981',
              color: '#10b981',
              fontWeight: 600,
            }}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
              <polyline points="17 2 22 7 17 12" />
              <line x1="22" y1="7" x2="9" y2="7" />
            </svg>
            {isSyncingSheets ? 'កំពុង Sync...' : 'Sync ទៅ Google Sheets'}
          </button>

          {effectiveSheetUrl && (
            <a
              href={effectiveSheetUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-outline"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.4rem',
                padding: '0.55rem 0.9rem',
                textDecoration: 'none',
              }}
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
                <polyline points="15 3 21 3 21 9" />
                <line x1="10" y1="14" x2="21" y2="3" />
              </svg>
              បើក Sheet
            </a>
          )}

          <button
            type="button"
            onClick={() => setIsSyncSettingsOpen(true)}
            className="btn btn-outline"
            style={{ padding: '0.55rem 0.75rem', display: 'flex', alignItems: 'center' }}
            title="ការកំណត់ Google Sheets & វិក្កយបត្រ"
          >
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="12" cy="12" r="3" />
              <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
            </svg>
          </button>
        </div>
      </div>

      {/* Summary Cards */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
          gap: '1rem',
        }}
      >
        <div
          onClick={() => {
            setActiveTab('due_overdue');
            setDueSubFilter('all');
          }}
          className="glass-panel"
          style={{
            padding: '1.1rem 1.25rem',
            borderRadius: '16px',
            border: '1px solid rgba(239, 68, 68, 0.25)',
            background: 'rgba(239, 68, 68, 0.06)',
            cursor: 'pointer',
          }}
        >
          <div style={{ fontSize: '0.85rem', color: '#ef4444', fontWeight: 700 }}>
            ដល់ថ្ងៃបង់ & លើសថ្ងៃ
          </div>
          <div style={{ fontSize: '1.65rem', fontWeight: 800, margin: '0.25rem 0' }}>
            {stats.dueOverdueTotalCount} នាក់
          </div>
          <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
            ដល់ថ្ងៃ៖ {stats.dueTodayCount} | លើសថ្ងៃ៖ {stats.overdueCount} ({formatRiels(stats.totalDueAmount)})
          </div>
        </div>

        <div
          onClick={() => {
            setActiveTab('due_overdue');
            setDueSubFilter('include_upcoming');
          }}
          className="glass-panel"
          style={{
            padding: '1.1rem 1.25rem',
            borderRadius: '16px',
            border: '1px solid rgba(245, 158, 11, 0.25)',
            background: 'rgba(245, 158, 11, 0.06)',
            cursor: 'pointer',
          }}
        >
          <div style={{ fontSize: '0.85rem', color: '#d97706', fontWeight: 700 }}>
            ជិតដល់ថ្ងៃ (ក្នុង {effectiveUpcomingDays} ថ្ងៃ)
          </div>
          <div style={{ fontSize: '1.65rem', fontWeight: 800, margin: '0.25rem 0' }}>
            {stats.upcomingCount} នាក់
          </div>
          <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
            ចុចដើម្បីមើលសិស្សជិតដល់ថ្ងៃបង់
          </div>
        </div>

        <div
          onClick={() => setActiveTab(pendingQueueTotalCount > 0 ? 'print_queue' : 'printed_archive')}
          className="glass-panel"
          style={{
            padding: '1.1rem 1.25rem',
            borderRadius: '16px',
            border: '1px solid rgba(79, 70, 229, 0.25)',
            background: 'rgba(79, 70, 229, 0.06)',
            cursor: 'pointer',
          }}
        >
          <div style={{ fontSize: '0.85rem', color: '#4f46e5', fontWeight: 700 }}>
            វិក្កយបត្រត្រូវ Print / Print រួច
          </div>
          <div style={{ fontSize: '1.65rem', fontWeight: 800, margin: '0.25rem 0' }}>
            {pendingQueueTotalCount} ត្រូវ Print
          </div>
          <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
            Print រួច៖ {printedArchiveTotalCount} | បង់មានសុពលភាព៖ {stats.paidValidCount} នាក់
          </div>
        </div>

        <div
          onClick={() => setActiveTab('printed_archive')}
          className="glass-panel"
          style={{
            padding: '1.1rem 1.25rem',
            borderRadius: '16px',
            border: '1px solid rgba(59, 130, 246, 0.25)',
            background: 'rgba(59, 130, 246, 0.06)',
            cursor: 'pointer',
          }}
        >
          <div style={{ fontSize: '0.85rem', color: '#3b82f6', fontWeight: 700 }}>
            ចំណូលបង់ប្រាក់ខែនេះ
          </div>
          <div style={{ fontSize: '1.65rem', fontWeight: 800, margin: '0.25rem 0' }}>
            {formatRiels(stats.currentMonthRevenue)}
          </div>
          <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
            គិតពីវិក្កយបត្រក្នុងខែបច្ចុប្បន្ន
          </div>
        </div>
      </div>

      {/* Tabs & Filters Bar */}
      <div
        className="glass-panel"
        style={{
          padding: '1rem 1.25rem',
          borderRadius: '16px',
          border: '1px solid var(--border-color)',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.9rem',
        }}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
          {[
            {
              id: 'due_overdue' as ActiveTab,
              label: `ដល់ថ្ងៃបង់ និងលើសថ្ងៃ (${dueOverdueList.length})`,
              color: '#ef4444',
            },
            {
              id: 'print_queue' as ActiveTab,
              label: `ត្រូវ Print (${printQueueEntries.length})`,
              color: '#4f46e5',
            },
            {
              id: 'printed_archive' as ActiveTab,
              label: `Print រួច (${primaryPrintedArchiveEntries.length})`,
              color: '#10b981',
            },
            {
              id: 'all_students' as ActiveTab,
              label: `សិស្សទាំងអស់ (${filteredAllStudents.length})`,
              color: 'var(--primary-color)',
            },
          ].map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                style={{
                  padding: '0.55rem 1.1rem',
                  borderRadius: '10px',
                  border: active ? `1px solid ${tab.color}` : '1px solid var(--border-color)',
                  background: active ? tab.color : 'transparent',
                  color: active ? '#ffffff' : 'var(--text-primary)',
                  fontWeight: 700,
                  fontSize: '0.9rem',
                  cursor: 'pointer',
                }}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'center' }}>
          <div style={{ position: 'relative', flex: '1 1 240px', minWidth: '200px' }}>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ស្វែងរក អត្តលេខ, ឈ្មោះសិស្ស, បន្ទប់, គ្រូ..."
              style={{
                width: '100%',
                padding: '0.5rem 1.95rem 0.5rem 0.85rem',
                borderRadius: '10px',
                border: '1px solid var(--border-color)',
                background: 'var(--bg-secondary)',
                color: 'var(--text-primary)',
              }}
            />
            <SearchClearButton
              visible={Boolean(searchQuery)}
              onClear={() => setSearchQuery('')}
              title="សម្អាតការស្វែងរក"
            />
          </div>

          <MultiSelectDropdown
            options={classFilterOptions}
            selectedValues={selectedClasses}
            onChange={setSelectedClasses}
            allLabel="គ្រប់ថ្នាក់"
            title="ជ្រើសរើសថ្នាក់រៀន (អាច Tick ច្រើន)"
            multiLabel="ថ្នាក់"
            searchable
            searchPlaceholder="ស្វែងរកថ្នាក់..."
          />

          <MultiSortDropdown
            key={`payments-sort-${activeTab}`}
            options={
              activeTab === 'printed_archive'
                ? PRINTED_ARCHIVE_SORT_OPTIONS
                : PAYMENT_SORT_OPTIONS
            }
            rules={activeTabSortRules}
            onChange={setActiveTabSortRules}
          />

          {activeTab === 'due_overdue' && (
            <>
              <div style={{ minWidth: '235px' }}>
                <CustomSelectDropdown
                  value={dueSubFilter}
                  onChange={(v) => setDueSubFilter(v as any)}
                  searchable={false}
                  menuMinWidth={265}
                  options={[
                    { value: 'all', label: 'ដល់ថ្ងៃ & លើសថ្ងៃ (ទាំងអស់)' },
                    { value: 'due_only', label: 'តែសិស្សដល់ថ្ងៃថ្ងៃនេះ' },
                    { value: 'overdue_only', label: 'តែសិស្សលើសថ្ងៃ' },
                    {
                      value: 'upcoming_only',
                      label: `តែសិស្សជិតដល់ថ្ងៃ (${effectiveUpcomingDays} ថ្ងៃ)`,
                    },
                    {
                      value: 'include_upcoming',
                      label: `ដល់ថ្ងៃ, លើសថ្ងៃ & ជិតដល់ (${effectiveUpcomingDays} ថ្ងៃ)`,
                    },
                    { value: 'date_range', label: 'ជ្រើសចន្លោះថ្ងៃ (ពីថ្ងៃ - ដល់ថ្ងៃ)' },
                    { value: 'select_days', label: 'ជ្រើសថ្ងៃជាក់លាក់ (Tick ថ្ងៃចេញ)' },
                  ]}
                />
              </div>

              {dueSubFilter === 'date_range' && (
                <div
                  style={{
                    display: 'inline-flex',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    gap: '0.45rem',
                    padding: '0.32rem 0.65rem',
                    borderRadius: '10px',
                    border: '1px solid var(--border-color)',
                    background: 'var(--bg-secondary)',
                  }}
                >
                  <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                    ពីថ្ងៃ៖
                  </span>
                  <input
                    type="date"
                    value={dueDateFrom}
                    onChange={(e) => setDueDateFrom(e.target.value)}
                    style={{
                      padding: '0.24rem 0.45rem',
                      borderRadius: '7px',
                      border: '1px solid var(--border-color)',
                      background: 'var(--bg-primary)',
                      color: 'var(--text-primary)',
                      fontSize: '0.82rem',
                      fontWeight: 600,
                    }}
                  />
                  <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                    ដល់ថ្ងៃ៖
                  </span>
                  <input
                    type="date"
                    value={dueDateTo}
                    onChange={(e) => setDueDateTo(e.target.value)}
                    style={{
                      padding: '0.24rem 0.45rem',
                      borderRadius: '7px',
                      border: '1px solid var(--border-color)',
                      background: 'var(--bg-primary)',
                      color: 'var(--text-primary)',
                      fontSize: '0.82rem',
                      fontWeight: 600,
                    }}
                  />
                  {(dueDateFrom || dueDateTo) && (
                    <button
                      type="button"
                      onClick={() => {
                        setDueDateFrom('');
                        setDueDateTo('');
                      }}
                      className="btn btn-outline"
                      style={{ padding: '0.22rem 0.5rem', fontSize: '0.76rem' }}
                    >
                      សម្អាត
                    </button>
                  )}
                </div>
              )}

              {dueSubFilter === 'select_days' && (
                <MultiSelectDropdown
                  options={dueDateOptions}
                  selectedValues={selectedDueDates}
                  onChange={setSelectedDueDates}
                  allLabel="គ្រប់ថ្ងៃត្រូវបង់"
                  title="ជ្រើសថ្ងៃដែលចង់ចេញ (អាច Tick ច្រើនថ្ងៃ)"
                  multiLabel="ថ្ងៃ"
                  searchable
                  searchPlaceholder="ស្វែងរកថ្ងៃ (ឧ. 01/12)..."
                />
              )}
            </>
          )}

          {activeTab === 'print_queue' && (
            <div style={{ minWidth: '170px' }}>
              <CustomSelectDropdown
                value={queueDateFilter}
                onChange={setQueueDateFilter}
                searchable={false}
                menuMinWidth={185}
                options={[{ value: 'all', label: 'គ្រប់ថ្ងៃបង់ប្រាក់' }, ...queueDateOptions]}
              />
            </div>
          )}

          {activeTab === 'printed_archive' && (
            <>
              <div style={{ minWidth: '170px' }}>
                <CustomSelectDropdown
                  value={printedDateFilter}
                  onChange={setPrintedDateFilter}
                  searchable={false}
                  menuMinWidth={180}
                  options={[{ value: 'all', label: 'គ្រប់ថ្ងៃ Print' }, ...printedDateOptions]}
                />
              </div>
              <div style={{ minWidth: '150px' }}>
                <CustomSelectDropdown
                  value={paidMonthFilter}
                  onChange={setPaidMonthFilter}
                  searchable={false}
                  menuMinWidth={160}
                  options={[{ value: 'all', label: 'គ្រប់ខែបង់' }, ...paidMonthOptions]}
                />
              </div>
              <div style={{ minWidth: '200px' }}>
                <CustomSelectDropdown
                  value={paidViewMode}
                  onChange={(v) => setPaidViewMode(v as any)}
                  searchable={false}
                  menuMinWidth={220}
                  options={[
                    { value: 'all_receipts', label: 'វិក្កយបត្រទាំងអស់' },
                    { value: 'latest_per_student', label: 'ចុងក្រោយតាមសិស្សម្នាក់ៗ' },
                  ]}
                />
              </div>
            </>
          )}

          {activeTab === 'all_students' && (
            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.45rem',
                fontSize: '0.88rem',
                cursor: 'pointer',
                userSelect: 'none',
              }}
            >
              <input
                type="checkbox"
                checked={showInactiveStudents}
                onChange={(e) => setShowInactiveStudents(e.target.checked)}
              />
              បង្ហាញសិស្សឈប់/ផ្អាកផង
            </label>
          )}
        </div>

        {(activeTab === 'due_overdue' || activeTab === 'all_students') && (
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '0.65rem',
              paddingTop: '0.7rem',
              borderTop: '1px solid var(--border-color)',
            }}
          >
            {/* Color Legend + Quick Filter/Toggle */}
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.5rem' }}>
              <button
                type="button"
                onClick={() => {
                  if (activeTab === 'due_overdue') {
                    setDueSubFilter('all');
                  } else {
                    setAllStudentsStatusFilter((prev) =>
                      prev === 'due_overdue' ? 'all' : 'due_overdue'
                    );
                  }
                }}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.42rem',
                  padding: '0.32rem 0.65rem',
                  borderRadius: '999px',
                  border:
                    (activeTab === 'all_students' && allStudentsStatusFilter === 'due_overdue') ||
                    (activeTab === 'due_overdue' &&
                      (dueSubFilter === 'all' ||
                        dueSubFilter === 'due_only' ||
                        dueSubFilter === 'overdue_only'))
                      ? '1.5px solid rgba(239, 68, 68, 0.7)'
                      : '1px solid rgba(239, 68, 68, 0.28)',
                  background: 'rgba(239, 68, 68, 0.1)',
                  color: 'var(--text-primary)',
                  fontSize: '0.8rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
                title={
                  activeTab === 'due_overdue'
                    ? 'បង្ហាញសិស្សដល់ថ្ងៃ និងលើសថ្ងៃ'
                    : 'ចុចដើម្បីច្រោះមើលតែសិស្សដល់ថ្ងៃ និងលើសថ្ងៃ'
                }
              >
                <span
                  aria-hidden="true"
                  style={{
                    width: '12px',
                    height: '12px',
                    borderRadius: '3px',
                    background: 'rgba(239, 68, 68, 0.28)',
                    border: '1.5px solid rgba(239, 68, 68, 0.78)',
                    flexShrink: 0,
                  }}
                />
                <span>ដល់ថ្ងៃ & លើសថ្ងៃ</span>
                <span className="pay-legend-count-red">
                  {filteredHighlightCounts.dueOverdue}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (activeTab === 'due_overdue') {
                    setDueSubFilter((prev) =>
                      prev === 'include_upcoming' ? 'all' : 'include_upcoming'
                    );
                  } else {
                    setAllStudentsStatusFilter((prev) =>
                      prev === 'upcoming' ? 'all' : 'upcoming'
                    );
                  }
                }}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.42rem',
                  padding: '0.32rem 0.65rem',
                  borderRadius: '999px',
                  border:
                    (activeTab === 'all_students' && allStudentsStatusFilter === 'upcoming') ||
                    (activeTab === 'due_overdue' &&
                      (dueSubFilter === 'include_upcoming' || dueSubFilter === 'upcoming_only'))
                      ? '1.5px solid rgba(234, 179, 8, 0.85)'
                      : '1px solid rgba(234, 179, 8, 0.36)',
                  background: 'rgba(250, 204, 21, 0.16)',
                  color: 'var(--text-primary)',
                  fontSize: '0.8rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
                title={
                  activeTab === 'due_overdue'
                    ? 'ចុចដើម្បីបង្ហាញ ឬលាក់សិស្សជិតដល់ថ្ងៃក្នុងតារាងនេះ'
                    : 'ចុចដើម្បីច្រោះមើលតែសិស្សជិតដល់ថ្ងៃ'
                }
              >
                <span
                  aria-hidden="true"
                  style={{
                    width: '12px',
                    height: '12px',
                    borderRadius: '3px',
                    background: 'rgba(250, 204, 21, 0.42)',
                    border: '1.5px solid rgba(234, 179, 8, 0.85)',
                    flexShrink: 0,
                  }}
                />
                <span>ជិតដល់ថ្ងៃ ({effectiveUpcomingDays} ថ្ងៃ)</span>
                <span className="pay-legend-count-yellow">
                  {filteredHighlightCounts.upcoming}
                </span>
              </button>

              {activeTab === 'due_overdue' && (
                <label
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.38rem',
                    fontSize: '0.8rem',
                    fontWeight: 600,
                    color: 'var(--text-secondary)',
                    cursor: 'pointer',
                    userSelect: 'none',
                    paddingLeft: '0.2rem',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={
                      dueSubFilter === 'include_upcoming' || dueSubFilter === 'upcoming_only'
                    }
                    onChange={(e) =>
                      setDueSubFilter(e.target.checked ? 'include_upcoming' : 'all')
                    }
                  />
                  <span>បង្ហាញសិស្សជិតដល់ថ្ងៃផង</span>
                </label>
              )}

              {activeTab === 'all_students' && allStudentsStatusFilter !== 'all' && (
                <button
                  type="button"
                  onClick={() => setAllStudentsStatusFilter('all')}
                  className="btn btn-outline"
                  style={{ padding: '0.24rem 0.58rem', fontSize: '0.76rem', borderRadius: '999px' }}
                >
                  បង្ហាញទាំងអស់ ({filteredHighlightCounts.total})
                </button>
              )}
            </div>

            {/* Configurable Upcoming Days Selector */}
            <div
              style={{
                display: 'inline-flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                gap: '0.35rem',
                padding: '0.3rem 0.55rem',
                borderRadius: '11px',
                border: '1px solid rgba(234, 179, 8, 0.36)',
                background: 'rgba(250, 204, 21, 0.08)',
              }}
            >
              <span
                style={{
                  fontSize: '0.8rem',
                  fontWeight: 700,
                  color: 'var(--text-secondary)',
                  whiteSpace: 'nowrap',
                  marginRight: '0.1rem',
                }}
              >
                កំណត់ថ្ងៃជិតដល់៖
              </span>

              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.22rem', flexWrap: 'wrap' }}>
                {UPCOMING_DAY_PRESETS.map((day) => {
                  const isActive = effectiveUpcomingDays === day;
                  return (
                    <button
                      key={day}
                      type="button"
                      onClick={() => handleTableUpcomingDaysChange(String(day), true)}
                      className={`pay-day-preset-btn${isActive ? ' is-active' : ''}`}
                      title={`បង្ហាញពណ៌លឿងព្រាលៗសម្រាប់សិស្សជិតដល់ថ្ងៃក្នុង ${day} ថ្ងៃ`}
                    >
                      {day}
                    </button>
                  );
                })}
              </div>

              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.28rem', marginLeft: '0.15rem' }}>
                <input
                  type="number"
                  min={1}
                  max={365}
                  value={customUpcomingDaysInput}
                  onChange={(e) => handleTableUpcomingDaysChange(e.target.value, true)}
                  onBlur={() => setCustomUpcomingDaysInput(String(effectiveUpcomingDays))}
                  aria-label="ចំនួនថ្ងៃជិតដល់បង់ប្រាក់"
                  style={{
                    width: '54px',
                    padding: '0.18rem 0.35rem',
                    borderRadius: '7px',
                    border: '1px solid rgba(234, 179, 8, 0.48)',
                    background: 'var(--modal-bg)',
                    color: 'var(--text-primary)',
                    fontWeight: 800,
                    textAlign: 'center',
                    fontSize: '0.82rem',
                  }}
                />
                <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                  ថ្ងៃ
                </span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* TAB 1: Due & Overdue Table */}
      {activeTab === 'due_overdue' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          {/* Batch Print Bar for Due & Overdue Notices (6-Up A4 Portrait 10.5cm × 9.9cm) */}
          <div
            className="glass-panel"
            style={{
              padding: '0.9rem 1.15rem',
              borderRadius: '14px',
              border: '1px solid rgba(245, 158, 11, 0.35)',
              background: 'rgba(245, 158, 11, 0.07)',
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '0.75rem',
            }}
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.18rem' }}>
              <div style={{ fontWeight: 800, fontSize: '0.95rem', color: 'var(--text-primary)' }}>
                បញ្ជីលិខិតជូនដំណឹងសិស្សដល់ថ្ងៃ & លើសថ្ងៃ ({dueOverdueList.length} នាក់ •{' '}
                {Math.ceil(
                  (selectedDueIds.length > 0 ? selectedDueIds.length : dueOverdueList.length) / 6
                )}{' '}
                ទំព័រ A4 បញ្ឈរ)
                {dueOverdueTotalPenalty > 0 && (
                  <span style={{ color: '#dc2626', marginLeft: '0.45rem' }}>
                    • សរុបផាកពិន័យ៖ {formatRiels(dueOverdueTotalPenalty)}
                  </span>
                )}
              </div>
              <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.55rem' }}>
                <span>ទំហំ 10.5cm × 9.9cm • តម្រៀប 6 លិខិត/ទំព័រ A4 បញ្ឈរ</span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', color: 'var(--text-primary)', fontWeight: 700 }}>
                  <span>អត្រាផាកពិន័យ៖</span>
                  <input
                    type="number"
                    step="0.1"
                    min={0}
                    max={100}
                    value={activePenaltyPercent}
                    onChange={(e) => handleTablePenaltyPercentChange(e.target.value)}
                    style={{
                      width: '54px',
                      padding: '0.12rem 0.3rem',
                      borderRadius: '6px',
                      border: '1px solid rgba(220, 38, 38, 0.35)',
                      background: 'var(--bg-secondary)',
                      color: '#dc2626',
                      fontWeight: 800,
                      fontSize: '0.8rem',
                      textAlign: 'center',
                    }}
                  />
                  <span>%/ថ្ងៃ</span>
                </span>
              </div>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.55rem' }}>
              {selectedDueIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedDueIds([])}
                  className="btn btn-outline"
                  style={{ padding: '0.45rem 0.75rem', fontSize: '0.82rem' }}
                >
                  លុបការជ្រើស ({selectedDueIds.length})
                </button>
              )}
              <button
                type="button"
                disabled={dueOverdueList.length === 0}
                onClick={() => setIsBatchPrintCountOpen((v) => !v)}
                className="btn btn-outline"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  padding: '0.48rem 0.85rem',
                  fontSize: '0.82rem',
                  fontWeight: 700,
                  borderColor: isBatchPrintCountOpen ? '#2563eb' : 'var(--border-color)',
                  color: isBatchPrintCountOpen ? '#2563eb' : 'var(--text-primary)',
                }}
              >
                <AppIcon name="edit" size={14} />
                <span>
                  កែចំនួនព្រីន (
                  {selectedDueIds.length > 0 ? selectedDueIds.length : dueOverdueList.length})
                </span>
              </button>
              <button
                type="button"
                disabled={dueOverdueList.length === 0}
                onClick={handleBatchPrintOnlineDueNotices}
                className="btn btn-primary"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.42rem',
                  padding: '0.52rem 0.95rem',
                  fontSize: '0.84rem',
                  fontWeight: 800,
                  background:
                    dueOverdueList.length === 0
                      ? undefined
                      : 'linear-gradient(135deg, #0284c7, #0d9488)',
                  border: 'none',
                }}
                title="បង្កើតលិខិតជូនដំណឹង Online ទំហំ A6 ផ្ដេក ភ្ជាប់ QR Code សម្រាប់ Download រូបភាពផ្ញើតាមឆាត"
              >
                <AppIcon name="image" size={15} style={{ color: '#ffffff' }} />
                <span>
                  ព្រីនលិខិតជូនដំណឹង Online ({selectedDueIds.length > 0 ? selectedDueIds.length : dueOverdueList.length})
                </span>
              </button>
              <button
                type="button"
                disabled={dueOverdueList.length === 0}
                onClick={handleBatchPrintDueNotices}
                className="btn btn-primary"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.45rem',
                  padding: '0.52rem 1rem',
                  fontSize: '0.85rem',
                  fontWeight: 800,
                  background:
                    dueOverdueList.length === 0
                      ? undefined
                      : 'linear-gradient(135deg, #d97706, #dc2626)',
                  border: 'none',
                }}
              >
                <AppIcon name="printer" size={16} style={{ color: '#ffffff' }} />
                <span>
                  Print លិខិតជូនដំណឹង A4 បញ្ឈរ 6/ទំព័រ (
                  {selectedDueIds.length > 0 ? selectedDueIds.length : dueOverdueList.length})
                </span>
              </button>
            </div>
          </div>

          {isBatchPrintCountOpen && (
            <div
              className="glass-panel"
              style={{
                padding: '0.75rem 1.05rem',
                borderRadius: '12px',
                border: '1px solid rgba(37, 99, 235, 0.35)',
                background: 'rgba(37, 99, 235, 0.06)',
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '0.65rem',
              }}
            >
              <div style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                កែប្រែចំនួនព្រីនសម្រាប់{' '}
                <span style={{ color: '#2563eb' }}>
                  {selectedDueIds.length > 0
                    ? `សិស្សដែលបានជ្រើស (${selectedDueIds.length} នាក់)`
                    : `សិស្សទាំងអស់ក្នុងបញ្ជី (${dueOverdueList.length} នាក់)`}
                </span>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.5rem' }}>
                <input
                  type="number"
                  min={0}
                  max={999}
                  value={batchPrintCountInput}
                  onChange={(e) => setBatchPrintCountInput(e.target.value)}
                  style={{
                    width: '72px',
                    padding: '0.35rem 0.5rem',
                    borderRadius: '8px',
                    border: '1px solid var(--border-color)',
                    background: 'var(--bg-secondary)',
                    color: 'var(--text-primary)',
                    fontWeight: 700,
                    textAlign: 'center',
                    fontSize: '0.86rem',
                  }}
                />
                <button
                  type="button"
                  disabled={isUpdatingNoticeCounts}
                  onClick={() => handleBatchSetNoticePrintCount('set')}
                  className="btn btn-primary"
                  style={{ padding: '0.38rem 0.8rem', fontSize: '0.82rem', fontWeight: 700 }}
                >
                  {isUpdatingNoticeCounts
                    ? 'កំពុងកែ...'
                    : `កំណត់ជា ${Math.max(0, Math.floor(Number(batchPrintCountInput) || 0))} ដង`}
                </button>
                <button
                  type="button"
                  disabled={isUpdatingNoticeCounts}
                  onClick={() => handleBatchSetNoticePrintCount('increment')}
                  className="btn btn-outline"
                  style={{
                    padding: '0.38rem 0.75rem',
                    fontSize: '0.82rem',
                    fontWeight: 700,
                    borderColor: '#2563eb',
                    color: '#2563eb',
                  }}
                >
                  +1 ទាំងអស់
                </button>
                <button
                  type="button"
                  disabled={isUpdatingNoticeCounts}
                  onClick={() => handleBatchSetNoticePrintCount('reset')}
                  className="btn btn-outline"
                  style={{
                    padding: '0.38rem 0.75rem',
                    fontSize: '0.82rem',
                    fontWeight: 700,
                    borderColor: '#ef4444',
                    color: '#ef4444',
                  }}
                >
                  Reset 0 ទាំងអស់
                </button>
              </div>
            </div>
          )}

          <ActiveColumnFiltersBar
            filters={tabColFilters.due_overdue}
            labels={PAYMENT_COL_FILTER_LABELS}
            onRemoveKey={(key) => setTabColFilter('due_overdue', key, [])}
            onClearAll={() => clearTabColFilters('due_overdue')}
          />

          <div className="glass-panel" style={{ overflow: 'hidden', border: '1px solid var(--border-color)', borderRadius: '16px' }}>
            <div className="table-responsive" style={{ overflowX: 'auto' }} onScroll={handleTableHorizontalScroll('due_overdue')}>
              <table {...getPaymentsTableProps('due_overdue', '1440px')}>
                <thead>
                  <tr style={{ background: 'rgba(239, 68, 68, 0.06)', borderBottom: '1px solid var(--border-color)' }}>
                    <th style={{ width: '40px', textAlign: 'center' }}>
                      <input
                        type="checkbox"
                        checked={
                          dueOverdueList.length > 0 &&
                          selectedDueIds.length === dueOverdueList.length
                        }
                        onChange={(e) =>
                          setSelectedDueIds(
                            e.target.checked
                              ? dueOverdueList.map((r) => String(r.student.id))
                              : []
                          )
                        }
                        title="ជ្រើសរើសទាំងអស់"
                      />
                    </th>
                    <th>លេខរៀង</th>
                    <th>{renderBillingHeader('due_overdue', 'អត្តលេខសិស្ស', 'studentId', 'studentId')}</th>
                    {renderStudentNameTh(
                      'due_overdue',
                      renderBillingHeader('due_overdue', 'ឈ្មោះសិស្ស', 'fullName', 'fullName'),
                      'color-mix(in srgb, #ef4444 7%, var(--modal-bg))'
                    )}
                    <th>{renderBillingHeader('due_overdue', 'ភេទ', 'gender', 'gender')}</th>
                    <th>{renderBillingHeader('due_overdue', 'វេនសិក្សា', 'shift', 'shift')}</th>
                    <th>{renderBillingHeader('due_overdue', 'វគ្គ', 'level', 'level')}</th>
                    <th>{renderBillingHeader('due_overdue', 'ចំនួនខែដែលត្រូវបង់ឬលើស', 'monthsDue', 'monthsDue', 'number')}</th>
                    <th>{renderBillingHeader('due_overdue', 'ថ្ងៃខែឆ្នាំត្រូវបង់ប្រាក់', 'dueDate', 'dueDate', 'date')}</th>
                    <th>{renderBillingHeader('due_overdue', 'ចំនួនប្រាក់ត្រូវបង់', 'fee', 'fee', 'number')}</th>
                    <th>ប្រាក់ផាកពិន័យ ({activePenaltyPercent}%/ថ្ងៃ)</th>
                    <th>{renderBillingHeader('due_overdue', 'ចំនួនថ្ងៃដែលលើស', 'overdueDays', 'overdueDays', 'number')}</th>
                    <th style={{ textAlign: 'center' }}>ចំនួនព្រីនលិខិត</th>
                    <th>{renderBillingHeader('due_overdue', 'លេខបន្ទប់និងឈ្មោះគ្រូបង្រៀន', 'roomAndTeacher', 'teacherName')}</th>
                    <th style={{ textAlign: 'right' }}>ជម្រើស</th>
                  </tr>
                </thead>
                <tbody>
                  {dueOverdueList.map((item, idx) => {
                    const idStr = String(item.student.id);
                    const isChecked = selectedDueIds.includes(idStr);
                    const isUpcoming = isUpcomingPaymentRow(item, effectiveUpcomingDays);
                    return (
                    <tr
                      key={item.student.id}
                      className={getPaymentRowHighlightClass(item, effectiveUpcomingDays, isChecked)}
                      style={{
                        borderBottom: '1px solid var(--border-color)',
                      }}
                    >
                      <td style={{ textAlign: 'center' }}>
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={(e) =>
                            setSelectedDueIds((prev) =>
                              e.target.checked
                                ? [...prev, idStr]
                                : prev.filter((x) => x !== idStr)
                            )
                          }
                        />
                      </td>
                      <td>{idx + 1}</td>
                      <td>
                        <code>{item.student.studentId || '-'}</code>
                      </td>
                      <td
                        className="pay-student-col"
                        title={item.student.fullName || ''}
                        style={{
                          fontWeight: 700,
                        }}
                      >
                        <span className="pay-student-name">{item.student.fullName}</span>
                      </td>
                      <td>{item.student.gender || '-'}</td>
                      <td>{item.student.shift || '-'}</td>
                      <td>{item.student.level || '-'}</td>
                      <td style={{ textAlign: 'center', fontWeight: 700 }}>
                        {item.dueDateStr ? Math.max(1, item.monthsDue || 1) : 0} ខែ
                      </td>
                      <td style={{ fontWeight: 600 }}>{formatDMYSlash(item.dueDateStr) || '-'}</td>
                      <td
                        className="no-clip-cell"
                        style={{
                          fontWeight: 700,
                          color:
                            item.statusKey === 'paid'
                              ? isUpcoming
                                ? '#b45309'
                                : '#2563eb'
                              : '#ef4444',
                        }}
                      >
                        {(() => {
                          const baseAmt =
                            item.amountDue > 0
                              ? Number(item.amountDue)
                              : item.dueDateStr
                                ? Number(item.monthlyFee || 0)
                                : 0;
                          const penAmt = calculateNoticePenalty(baseAmt, item.overdueDays, activePenaltyPercent);
                          return (
                            <div>
                              <div>{formatRiels(baseAmt)}</div>
                              {penAmt > 0 && (
                                <div style={{ fontSize: '0.74rem', color: 'var(--input-value-color, #2563eb)', fontWeight: 700, marginTop: '0.1rem' }}>
                                  សរុប៖ {formatRiels(baseAmt + penAmt)}
                                </div>
                              )}
                            </div>
                          );
                        })()}
                      </td>
                      <td className="no-clip-cell">
                        {(() => {
                          const baseAmt = Math.max(Number(item.amountDue || 0), Number(item.monthlyFee || 0));
                          const penAmt = calculateNoticePenalty(baseAmt, item.overdueDays, activePenaltyPercent);
                          if (penAmt <= 0) {
                            return (
                              <span style={{ color: 'var(--text-secondary)', fontSize: '0.82rem' }}>
                                0 ៛
                              </span>
                            );
                          }
                          return (
                            <div>
                              <span
                                style={{
                                  display: 'inline-block',
                                  padding: '0.16rem 0.5rem',
                                  borderRadius: '8px',
                                  background: 'rgba(220, 38, 38, 0.12)',
                                  color: '#dc2626',
                                  fontWeight: 800,
                                  fontSize: '0.83rem',
                                  whiteSpace: 'nowrap',
                                }}
                              >
                                +{formatRiels(penAmt)}
                              </span>
                              <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', marginTop: '0.1rem', whiteSpace: 'nowrap' }}>
                                {item.overdueDays} ថ្ងៃ × {activePenaltyPercent}%
                              </div>
                            </div>
                          );
                        })()}
                      </td>
                      <td>
                        {item.statusKey === 'overdue' ? (
                          <span className="pay-status-pill pay-status-pill-overdue">
                            លើស {item.overdueDays} ថ្ងៃ
                          </span>
                        ) : item.statusKey === 'due' ? (
                          <span className="pay-status-pill pay-status-pill-due">
                            ដល់ថ្ងៃបង់ (0 ថ្ងៃ)
                          </span>
                        ) : isUpcoming ? (
                          <span className="pay-status-pill pay-status-pill-upcoming">
                            ជិតដល់ថ្ងៃ • សល់ {item.daysRemaining} ថ្ងៃ
                          </span>
                        ) : (
                          <span className="pay-status-pill pay-status-pill-future">
                            សល់ {item.daysRemaining} ថ្ងៃ
                          </span>
                        )}
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        {(() => {
                          const pCount = getEffectiveNoticePrintCount(item.student, item.dueDateStr);
                          const isEditingThis = editingPrintCountId === idStr;
                          const lastPrinted = item.student?.lastDueNoticePrintedAt
                            ? formatDMYSlash(String(item.student.lastDueNoticePrintedAt).slice(0, 10))
                            : '';
                          const badgeBg =
                            pCount <= 0
                              ? 'rgba(148, 163, 184, 0.14)'
                              : pCount >= 3
                                ? 'rgba(239, 68, 68, 0.14)'
                                : pCount === 2
                                  ? 'rgba(245, 158, 11, 0.16)'
                                  : 'rgba(37, 99, 235, 0.14)';
                          const badgeColor =
                            pCount <= 0
                              ? 'var(--text-secondary)'
                              : pCount >= 3
                                ? '#dc2626'
                                : pCount === 2
                                  ? '#d97706'
                                  : '#2563eb';

                          if (isEditingThis) {
                            return (
                              <input
                                type="number"
                                min={0}
                                max={999}
                                autoFocus
                                value={editingPrintCountVal}
                                onChange={(e) => setEditingPrintCountVal(e.target.value)}
                                onBlur={() => {
                                  const nextVal = Math.max(
                                    0,
                                    Math.floor(Number(editingPrintCountVal) || 0)
                                  );
                                  setEditingPrintCountId(null);
                                  if (nextVal !== pCount) {
                                    void handleSetSingleNoticePrintCount(item, nextVal);
                                  }
                                }}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    (e.currentTarget as HTMLInputElement).blur();
                                  } else if (e.key === 'Escape') {
                                    setEditingPrintCountId(null);
                                  }
                                }}
                                style={{
                                  width: '60px',
                                  padding: '0.18rem 0.35rem',
                                  borderRadius: '6px',
                                  border: '1px solid #2563eb',
                                  background: 'var(--bg-secondary)',
                                  color: 'var(--text-primary)',
                                  fontWeight: 700,
                                  fontSize: '0.82rem',
                                  textAlign: 'center',
                                }}
                              />
                            );
                          }

                          return (
                            <div
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '0.25rem',
                              }}
                            >
                              <button
                                type="button"
                                disabled={pCount <= 0}
                                onClick={() =>
                                  void handleSetSingleNoticePrintCount(item, Math.max(0, pCount - 1))
                                }
                                title="ដក 1"
                                style={{
                                  width: '22px',
                                  height: '22px',
                                  borderRadius: '6px',
                                  border: '1px solid var(--border-color)',
                                  background: 'var(--bg-secondary)',
                                  color: 'var(--text-primary)',
                                  fontWeight: 700,
                                  fontSize: '0.82rem',
                                  lineHeight: 1,
                                  cursor: pCount <= 0 ? 'not-allowed' : 'pointer',
                                  opacity: pCount <= 0 ? 0.4 : 1,
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                }}
                              >
                                -
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingPrintCountId(idStr);
                                  setEditingPrintCountVal(String(pCount));
                                }}
                                title={
                                  lastPrinted
                                    ? `ចុចដើម្បីវាយលេខកែ • ព្រីនចុងក្រោយ៖ ${lastPrinted}`
                                    : 'ចុចដើម្បីវាយលេខកែចំនួនព្រីន'
                                }
                                style={{
                                  padding: '0.18rem 0.5rem',
                                  borderRadius: '999px',
                                  border: 'none',
                                  background: badgeBg,
                                  color: badgeColor,
                                  fontWeight: 700,
                                  fontSize: '0.78rem',
                                  whiteSpace: 'nowrap',
                                  cursor: 'pointer',
                                }}
                              >
                                {pCount <= 0 ? '0 ដង' : `ព្រីន ${pCount} ដង`}
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleSetSingleNoticePrintCount(item, pCount + 1)}
                                title="បូក 1"
                                style={{
                                  width: '22px',
                                  height: '22px',
                                  borderRadius: '6px',
                                  border: '1px solid var(--border-color)',
                                  background: 'var(--bg-secondary)',
                                  color: 'var(--text-primary)',
                                  fontWeight: 700,
                                  fontSize: '0.82rem',
                                  lineHeight: 1,
                                  cursor: 'pointer',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                }}
                              >
                                +
                              </button>
                            </div>
                          );
                        })()}
                      </td>
                      <td>{item.roomAndTeacher || '-'}</td>
                      <td className="actions-cell" style={{ textAlign: 'right' }}>
                        <div style={{ display: 'inline-flex', gap: '0.4rem', justifyContent: 'flex-end', flexWrap: 'nowrap' }}>
                          <button
                            type="button"
                            onClick={() => openStudentQuickEdit(item.student, item.roomAndTeacher)}
                            className="btn btn-outline"
                            style={{
                              padding: '0.32rem 0.58rem',
                              fontSize: '0.8rem',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.28rem',
                              flexShrink: 0,
                            }}
                            title="មើល ឬកែប្រែព័ត៌មានសិស្ស"
                          >
                            <AppIcon name="edit" size={13} />
                            <span>ព័ត៌មាន</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openRecordPaymentModal(item)}
                            className="btn btn-primary"
                            style={{ padding: '0.32rem 0.7rem', fontSize: '0.82rem' }}
                          >
                            បង់ប្រាក់
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setDueNoticeModalState({
                                items: [buildDueNoticeItem(item)],
                                mode: 'a4_6up',
                                title: `លិខិតជូនដំណឹង — ${item.student.fullName}`,
                              })
                            }
                            className="btn btn-outline"
                            style={{
                              padding: '0.32rem 0.65rem',
                              fontSize: '0.82rem',
                              borderColor: '#f59e0b',
                              color: '#f59e0b',
                            }}
                            title="បង្កើត/បោះពុម្ព លិខិតដល់ថ្ងៃបង់ (10.5cm × 9.9cm)"
                          >
                            លិខិតដល់ថ្ងៃបង់
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setDueNoticeModalState({
                                items: [buildDueNoticeItem(item)],
                                mode: 'online_a6',
                                title: `លិខិតជូនដំណឹង Online — ${item.student.fullName}`,
                              })
                            }
                            className="btn btn-outline"
                            style={{
                              padding: '0.32rem 0.62rem',
                              fontSize: '0.8rem',
                              borderColor: '#0284c7',
                              color: '#0ea5e9',
                            }}
                            title="បង្កើតលិខិតជូនដំណឹង Online ទំហំ A6 ផ្ដេក ភ្ជាប់ QR Code សម្រាប់ផ្ញើតាមឆាត"
                          >
                            លិខិត Online
                          </button>
                        </div>
                      </td>
                    </tr>
                    );
                  })}
                  {dueOverdueList.length === 0 && (
                    <tr>
                      <td colSpan={15} style={{ padding: '2.5rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
                        មិនមានសិស្សដល់ថ្ងៃ ឬលើសថ្ងៃបង់ប្រាក់ទេ។
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: Print Queue (បញ្ជីត្រូវ Print — ដាច់ដោយឡែកពី Print រួច) */}
      {activeTab === 'print_queue' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          {/* Batch Action Bar */}
          <div
            className="glass-panel"
            style={{
              padding: '0.9rem 1.15rem',
              borderRadius: '14px',
              border: '1px solid rgba(79, 70, 229, 0.28)',
              background: 'rgba(79, 70, 229, 0.06)',
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '0.75rem',
            }}
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.15rem' }}>
              <div style={{ fontWeight: 800, fontSize: '0.94rem', color: '#6366f1' }}>
                បញ្ជីវិក្កយបត្រត្រូវ Print ({printQueueEntries.length} វិក្កយបត្រ •{' '}
                {Math.max(1, Math.ceil((selectedQueueIds.length || printQueueEntries.length || 1) / 4))}{' '}
                ទំព័រ A4 ផ្ដេក)
              </div>
              <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                សិស្សបង់ប្រាក់ថ្មីនឹងចូលមកទីនេះដោយស្វ័យប្រវត្តិ។ ពេល Print រួច សូមចុច «សម្គាល់ថា Print រួច» ដើម្បីផ្ទេរទុកដោយឡែកកុំឱ្យលាយឡំជាមួយថ្ងៃបន្ទាប់។
              </div>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.55rem', alignItems: 'center' }}>
              <button
                type="button"
                disabled={printQueueEntries.length === 0}
                onClick={handleBatchPrintQueue}
                className="btn btn-primary"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.45rem',
                  padding: '0.52rem 1.05rem',
                  background: '#4f46e5',
                  borderColor: '#4f46e5',
                  fontWeight: 700,
                }}
              >
                <AppIcon name="printer" size={16} />
                Print A4 ផ្ដេក 4/ទំព័រ ({selectedQueueIds.length > 0 ? selectedQueueIds.length : printQueueEntries.length})
              </button>

              <button
                type="button"
                disabled={printQueueEntries.length === 0 || isUpdatingPrintStatus}
                onClick={async () => {
                  const targetIds =
                    selectedQueueIds.length > 0
                      ? selectedQueueIds
                      : printQueueEntries.map((r) => String(r.payment.id));
                  if (targetIds.length === 0) return;
                  const ok = await confirmDialog({
                    title: 'បញ្ជាក់ថា Print រួចរាល់',
                    message: `តើអ្នកចង់សម្គាល់វិក្កយបត្រចំនួន ${targetIds.length} ថា «Print រួច» ហើយផ្ទេរចេញពីបញ្ជីត្រូវ Print ទុកដោយឡែកមែនទេ?`,
                    confirmText: 'ផ្ទេរទៅ Print រួច',
                    variant: 'info',
                  });
                  if (ok) await handleMarkPaymentsPrinted(targetIds);
                }}
                className="btn btn-outline"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  padding: '0.52rem 0.95rem',
                  borderColor: '#10b981',
                  color: '#059669',
                  fontWeight: 700,
                }}
              >
                <AppIcon name="check-circle" size={15} />
                សម្គាល់ថា Print រួច ({selectedQueueIds.length > 0 ? selectedQueueIds.length : printQueueEntries.length})
              </button>
            </div>
          </div>

          <ActiveColumnFiltersBar
            filters={tabColFilters.print_queue}
            labels={PAYMENT_COL_FILTER_LABELS}
            onRemoveKey={(key) => setTabColFilter('print_queue', key, [])}
            onClearAll={() => clearTabColFilters('print_queue')}
          />

          <div className="glass-panel" style={{ overflow: 'hidden', border: '1px solid var(--border-color)', borderRadius: '16px' }}>
            <div className="table-responsive" style={{ overflowX: 'auto' }} onScroll={handleTableHorizontalScroll('print_queue')}>
              <table {...getPaymentsTableProps('print_queue', '1150px')}>
                <thead>
                  <tr style={{ background: 'rgba(79, 70, 229, 0.08)', borderBottom: '1px solid var(--border-color)' }}>
                    <th style={{ width: '42px', textAlign: 'center' }}>
                      <input
                        type="checkbox"
                        checked={
                          printQueueEntries.length > 0 &&
                          selectedQueueIds.length === printQueueEntries.length
                        }
                        onChange={(e) =>
                          setSelectedQueueIds(
                            e.target.checked
                              ? printQueueEntries.map((r) => String(r.payment.id))
                              : []
                          )
                        }
                      />
                    </th>
                    <th>{renderPaidHeader('print_queue', 'លេខវិក្កយបត្រ', 'receiptNo', 'receiptNo')}</th>
                    <th>{renderPaidHeader('print_queue', 'ថ្ងៃបង់ប្រាក់', 'paymentDate', 'paymentDate', 'date')}</th>
                    {renderStudentNameTh(
                      'print_queue',
                      renderPaidHeader('print_queue', 'អត្តលេខ & ឈ្មោះសិស្ស', 'fullName', 'fullName'),
                      'color-mix(in srgb, #4f46e5 9%, var(--modal-bg))'
                    )}
                    <th>{renderPaidHeader('print_queue', 'ភេទ', 'gender', 'gender')}</th>
                    <th>{renderPaidHeader('print_queue', 'វគ្គ & វេន', 'levelShift', 'shift')}</th>
                    <th>{renderPaidHeader('print_queue', 'សុពលភាព', 'validityPeriod')}</th>
                    <th>{renderPaidHeader('print_queue', 'ថ្ងៃបង់បន្ទាប់', 'dueDate', 'dueDate', 'date')}</th>
                    <th>{renderPaidHeader('print_queue', 'ទឹកប្រាក់', 'fee', 'fee', 'number')}</th>
                    <th>{renderPaidHeader('print_queue', 'បន្ទប់ & គ្រូ', 'roomAndTeacher', 'teacherName')}</th>
                    <th style={{ textAlign: 'right' }}>ជម្រើស</th>
                  </tr>
                </thead>
                <tbody>
                  {printQueueEntries.map((row) => {
                    const idStr = String(row.payment.id);
                    const isChecked = selectedQueueIds.includes(idStr);
                    return (
                      <tr
                        key={idStr}
                        style={{
                          borderBottom: '1px solid var(--border-color)',
                          background: isChecked ? 'rgba(79, 70, 229, 0.04)' : 'transparent',
                        }}
                      >
                        <td style={{ textAlign: 'center' }}>
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={(e) =>
                              setSelectedQueueIds((prev) =>
                                e.target.checked
                                  ? [...prev, idStr]
                                  : prev.filter((x) => x !== idStr)
                              )
                            }
                          />
                        </td>
                        <td>
                          <strong style={{ color: '#ef4444' }}>{row.receiptNo}</strong>
                        </td>
                        <td>{formatDMYSlash(row.paymentDate) || '-'}</td>
                        <td
                          className="pay-student-col"
                          title={row.studentName || ''}
                          style={{
                            background: isChecked
                              ? 'color-mix(in srgb, #4f46e5 7%, var(--modal-bg))'
                              : 'var(--modal-bg)',
                          }}
                        >
                          <div className="pay-student-name" style={{ fontWeight: 700 }}>{row.studentName || '-'}</div>
                          <div className="pay-student-id-sub" style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
                            <code>{row.studentIdCode || '-'}</code>
                          </div>
                        </td>
                        <td>{row.gender || '-'}</td>
                        <td>
                          <div style={{ fontWeight: 600, fontSize: '0.86rem' }}>{row.courseName || row.level || '-'}</div>
                          <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
                            {[row.level, row.shift].filter(Boolean).join(' • ') || '-'}
                          </div>
                        </td>
                        <td>
                          <span
                            style={{
                              padding: '0.2rem 0.55rem',
                              borderRadius: '8px',
                              background: 'rgba(79, 70, 229, 0.1)',
                              color: '#6366f1',
                              fontWeight: 600,
                              fontSize: '0.84rem',
                            }}
                          >
                            {row.validityPeriod || '-'}
                          </span>
                        </td>
                        <td style={{ fontWeight: 600 }}>{formatDMYSlash(row.validUntil) || '-'}</td>
                        <td style={{ fontWeight: 700 }}>{formatRiels(row.amount)}</td>
                        <td>{row.roomAndTeacher || '-'}</td>
                        <td className="actions-cell" style={{ textAlign: 'right' }}>
                          <div style={{ display: 'inline-flex', gap: '0.35rem', justifyContent: 'flex-end', flexWrap: 'nowrap' }}>
                            <button
                              type="button"
                              onClick={() =>
                                openStudentQuickEdit(
                                  row.student || row.payment.studentDocId || row.payment.studentId,
                                  row.roomAndTeacher
                                )
                              }
                              className="btn btn-outline"
                              style={{
                                padding: '0.3rem 0.55rem',
                                fontSize: '0.78rem',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '0.25rem',
                                flexShrink: 0,
                              }}
                              title="មើល ឬកែប្រែព័ត៌មានសិស្ស"
                            >
                              <AppIcon name="edit" size={13} />
                              <span>ព័ត៌មាន</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setPrintDoc({
                                  type: 'receipt',
                                  ...buildReceiptItem(row),
                                  roomAndTeacher: row.roomAndTeacher,
                                })
                              }
                              className="btn btn-outline"
                              style={{
                                padding: '0.3rem 0.6rem',
                                fontSize: '0.8rem',
                                borderColor: '#4f46e5',
                                color: '#4f46e5',
                              }}
                              title="មើល & Print វិក្កយបត្រ"
                            >
                              មើល
                            </button>
                            <button
                              type="button"
                              disabled={isUpdatingPrintStatus}
                              onClick={() => handleMarkPaymentsPrinted([idStr])}
                              className="btn btn-outline"
                              style={{
                                padding: '0.3rem 0.6rem',
                                fontSize: '0.8rem',
                                borderColor: '#10b981',
                                color: '#059669',
                              }}
                              title="ផ្ទេរទៅ Print រួច"
                            >
                              Print រួច
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeletePayment(row.payment)}
                              className="btn"
                              style={{
                                padding: '0.3rem 0.55rem',
                                fontSize: '0.8rem',
                                background: 'rgba(239, 68, 68, 0.1)',
                                color: '#ef4444',
                                border: 'none',
                              }}
                            >
                              លុប
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {printQueueEntries.length === 0 && (
                    <tr>
                      <td colSpan={11} style={{ padding: '2.75rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
                        គ្មានវិក្កយបត្ររង់ចាំ Print ទេ។ នៅពេលកត់ត្រាសិស្សបង់ប្រាក់ថ្មី វិក្កយបត្រនឹងបង្ហាញនៅទីនេះសម្រាប់ប្រមូល Print ជាក្រុម (A4 4/ទំព័រ)។
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: Printed Archive (បញ្ជី Print រួច — ទុកដោយឡែកមិនលាយឡំជាមួយសិស្សបង់ថ្មី) */}
      {activeTab === 'printed_archive' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          <ActiveColumnFiltersBar
            filters={tabColFilters.printed_archive}
            labels={PAYMENT_COL_FILTER_LABELS}
            onRemoveKey={(key) => setTabColFilter('printed_archive', key, [])}
            onClearAll={() => clearTabColFilters('printed_archive')}
          />
          <div
            className="glass-panel"
            style={{
              padding: '0.85rem 1.15rem',
              borderRadius: '14px',
              border: '1px solid rgba(16, 185, 129, 0.25)',
              background: 'rgba(16, 185, 129, 0.05)',
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '0.75rem',
            }}
          >
            <div>
              <div style={{ fontWeight: 800, fontSize: '0.94rem', color: '#059669' }}>
                {isPrintedArchiveExplicitlyFiltered
                  ? `បញ្ជីវិក្កយបត្រដែលបាន Print រួច (${primaryPrintedArchiveEntries.length} វិក្កយបត្រ)`
                  : `បញ្ជីវិក្កយបត្រ Print រួច ខែនេះ — ${currentMonthLabelKh} (${currentMonthPrintedEntries.length} វិក្កយបត្រ)`}
              </div>
              <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                {isPrintedArchiveExplicitlyFiltered
                  ? 'កំពុងបង្ហាញតាមការច្រោះខែ/ថ្ងៃ Print ដែលអ្នកបានជ្រើសរើស។'
                  : 'បង្ហាញតែវិក្កយបត្រក្នុងខែនេះជាលំនាំដើម។ វិក្កយបត្រខែមុនៗត្រូវបានលាក់ទុក ដើម្បីមើលសូមចុចបើកខាងក្រោម។'}
              </div>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.55rem', alignItems: 'center' }}>
              {!isPrintedArchiveExplicitlyFiltered && previousMonthsPrintedCount > 0 && (
                <button
                  type="button"
                  onClick={() => setShowPreviousPrintedMonths((v) => !v)}
                  className="btn btn-outline"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.4rem',
                    padding: '0.5rem 0.9rem',
                    borderColor: 'var(--border-color)',
                    color: 'var(--text-primary)',
                    fontWeight: 700,
                  }}
                >
                  <AppIcon name="folder" size={14} />
                  <span>
                    {showPreviousPrintedMonths
                      ? `លាក់ខែមុនៗ (${previousMonthsPrintedCount})`
                      : `មើលខែមុនៗ (${previousMonthsPrintedCount})`}
                  </span>
                  <AppIcon
                    name="chevron-down"
                    size={13}
                    style={{
                      transform: showPreviousPrintedMonths ? 'rotate(180deg)' : 'none',
                      transition: 'transform 0.15s ease',
                    }}
                  />
                </button>
              )}

              <button
                type="button"
                disabled={selectedPrintedIds.length === 0 && primaryPrintedArchiveEntries.length === 0}
                onClick={handleBatchPrintArchive}
                className="btn btn-outline"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.45rem',
                  padding: '0.5rem 0.95rem',
                  borderColor: '#10b981',
                  color: '#059669',
                  fontWeight: 700,
                }}
              >
                <AppIcon name="printer" size={15} />
                Print ម្តងទៀត A4 ({selectedPrintedIds.length > 0 ? selectedPrintedIds.length : primaryPrintedArchiveEntries.length})
              </button>

              {selectedPrintedIds.length > 0 && (
                <button
                  type="button"
                  disabled={isUpdatingPrintStatus}
                  onClick={() => handleMovePaymentsToQueue(selectedPrintedIds)}
                  className="btn btn-outline"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.4rem',
                    padding: '0.5rem 0.9rem',
                    borderColor: '#f59e0b',
                    color: '#d97706',
                    fontWeight: 700,
                  }}
                >
                  <AppIcon name="rotate-cw" size={14} />
                  ផ្ទេរទៅត្រូវ Print វិញ ({selectedPrintedIds.length})
                </button>
              )}
            </div>
          </div>

          <div className="glass-panel" style={{ overflow: 'hidden', border: '1px solid var(--border-color)', borderRadius: '16px' }}>
            {renderPrintedArchiveTable(
              primaryPrintedArchiveEntries,
              isPrintedArchiveExplicitlyFiltered
                ? 'មិនមានវិក្កយបត្រដែលត្រូវនឹងការច្រោះនេះទេ។'
                : `មិនទាន់មានវិក្កយបត្រដែលបាន Print រួចក្នុង${currentMonthLabelKh}ទេ។`
            )}
          </div>

          {/* Collapsible Previous Months Archive (Hidden by Default) */}
          {!isPrintedArchiveExplicitlyFiltered && previousMonthsPrintedCount > 0 && (
            <div
              className="glass-panel"
              style={{
                overflow: 'hidden',
                border: '1px solid var(--border-color)',
                borderRadius: '14px',
              }}
            >
              <button
                type="button"
                onClick={() => setShowPreviousPrintedMonths((v) => !v)}
                style={{
                  width: '100%',
                  padding: '0.82rem 1.15rem',
                  border: 'none',
                  background: 'var(--main-bg)',
                  color: 'var(--text-primary)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '0.75rem',
                  cursor: 'pointer',
                  textAlign: 'left',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', flexWrap: 'wrap' }}>
                  <AppIcon name="folder" size={16} style={{ color: '#64748b' }} />
                  <span style={{ fontWeight: 800, fontSize: '0.9rem' }}>
                    វិក្កយបត្រខែមុនៗ ({previousMonthsPrintedCount} វិក្កយបត្រ • {previousMonthPrintedGroups.length} ខែ)
                  </span>
                  <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                    {showPreviousPrintedMonths
                      ? 'ចុចដើម្បីលាក់វិញ'
                      : 'បានលាក់ទុក — ចុចដើម្បីបើកមើលតាមខែ'}
                  </span>
                </div>
                <AppIcon
                  name="chevron-down"
                  size={16}
                  style={{
                    color: 'var(--text-secondary)',
                    transform: showPreviousPrintedMonths ? 'rotate(180deg)' : 'none',
                    transition: 'transform 0.15s ease',
                    flexShrink: 0,
                  }}
                />
              </button>

              {showPreviousPrintedMonths && (
                <div
                  style={{
                    padding: '0.85rem',
                    borderTop: '1px solid var(--border-color)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.7rem',
                  }}
                >
                  {previousMonthPrintedGroups.map((group) => {
                    const isMonthOpen = Boolean(expandedPreviousMonths[group.ym]);
                    return (
                      <div
                        key={group.ym}
                        style={{
                          border: '1px solid var(--border-color)',
                          borderRadius: '12px',
                          overflow: 'hidden',
                          background: 'var(--card-bg)',
                        }}
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedPreviousMonths((prev) => ({
                              ...prev,
                              [group.ym]: !prev[group.ym],
                            }))
                          }
                          style={{
                            width: '100%',
                            padding: '0.68rem 1rem',
                            border: 'none',
                            background: isMonthOpen
                              ? 'rgba(16, 185, 129, 0.08)'
                              : 'var(--bg-secondary)',
                            color: 'var(--text-primary)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: '0.65rem',
                            cursor: 'pointer',
                            textAlign: 'left',
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                            <AppIcon name="calendar" size={14} style={{ color: '#059669' }} />
                            <span style={{ fontWeight: 800, fontSize: '0.86rem' }}>
                              {group.label}
                            </span>
                            <span
                              style={{
                                padding: '0.1rem 0.5rem',
                                borderRadius: '999px',
                                background: 'rgba(16, 185, 129, 0.14)',
                                color: '#059669',
                                fontSize: '0.74rem',
                                fontWeight: 800,
                              }}
                            >
                              {group.entries.length} វិក្កយបត្រ
                            </span>
                          </div>
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.28rem',
                              fontSize: '0.76rem',
                              fontWeight: 700,
                              color: 'var(--text-secondary)',
                            }}
                          >
                            <span>{isMonthOpen ? 'បង្រួម' : 'ចុចមើល'}</span>
                            <AppIcon
                              name="chevron-down"
                              size={14}
                              style={{
                                transform: isMonthOpen ? 'rotate(180deg)' : 'none',
                                transition: 'transform 0.15s ease',
                              }}
                            />
                          </span>
                        </button>

                        {isMonthOpen &&
                          renderPrintedArchiveTable(
                            group.entries,
                            `គ្មានវិក្កយបត្រក្នុង${group.label}ទេ។`
                          )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: All Students Overview */}
      {activeTab === 'all_students' && (
        <div>
          <ActiveColumnFiltersBar
            filters={tabColFilters.all_students}
            labels={PAYMENT_COL_FILTER_LABELS}
            onRemoveKey={(key) => setTabColFilter('all_students', key, [])}
            onClearAll={() => clearTabColFilters('all_students')}
          />
          <div className="glass-panel" style={{ overflow: 'hidden', border: '1px solid var(--border-color)', borderRadius: '16px' }}>
            <div className="table-responsive" style={{ overflowX: 'auto' }} onScroll={handleTableHorizontalScroll('all_students')}>
              <table {...getPaymentsTableProps('all_students', '1050px')}>
                <thead>
                  <tr style={{ background: 'rgba(0, 0, 0, 0.03)', borderBottom: '1px solid var(--border-color)' }}>
                    <th>លេខរៀង</th>
                    <th>{renderBillingHeader('all_students', 'អត្តលេខសិស្ស', 'studentId', 'studentId')}</th>
                    {renderStudentNameTh(
                      'all_students',
                      renderBillingHeader('all_students', 'ឈ្មោះសិស្ស', 'fullName', 'fullName'),
                      'color-mix(in srgb, var(--text-primary) 4%, var(--modal-bg))'
                    )}
                    <th>{renderBillingHeader('all_students', 'វគ្គ & វេន', 'levelShift', 'shift')}</th>
                    <th>{renderBillingHeader('all_students', 'លេខបន្ទប់និងគ្រូ', 'roomAndTeacher', 'teacherName')}</th>
                    <th>{renderBillingHeader('all_students', 'ថ្លៃសិក្សា', 'fee', 'fee', 'number')}</th>
                    <th>{renderBillingHeader('all_students', 'ថ្ងៃខួបចូលរៀន', 'enrollDate', 'enrollDate', 'date')}</th>
                    <th>{renderBillingHeader('all_students', 'ថ្ងៃត្រូវបង់បន្ទាប់', 'dueDate', 'dueDate', 'date')}</th>
                    <th>{renderBillingHeader('all_students', 'ស្ថានភាព', 'status', 'status')}</th>
                    <th style={{ textAlign: 'right' }}>ជម្រើស</th>
                  </tr>
                </thead>
              <tbody>
                {filteredAllStudents.map((b, idx) => {
                  const isUpcoming = isUpcomingPaymentRow(b, effectiveUpcomingDays);
                  return (
                  <tr
                    key={b.student.id}
                    className={getPaymentRowHighlightClass(b, effectiveUpcomingDays, false)}
                    style={{ borderBottom: '1px solid var(--border-color)' }}
                  >
                    <td>{idx + 1}</td>
                    <td>
                      <code>{b.student.studentId || '-'}</code>
                    </td>
                    <td
                      className="pay-student-col"
                      title={b.student.fullName || ''}
                      style={{ fontWeight: 700 }}
                    >
                      <span className="pay-student-name">{b.student.fullName}</span>
                    </td>
                    <td>
                      {[b.student.level, b.student.shift].filter(Boolean).join(' / ') || '-'}
                    </td>
                    <td>{b.roomAndTeacher || '-'}</td>
                    <td style={{ fontWeight: 600 }}>{formatRiels(b.monthlyFee)}</td>
                    <td>{formatDMYSlash(b.enrollDateStr) || '-'}</td>
                    <td style={{ fontWeight: 600 }}>{formatDMYSlash(b.dueDateStr) || '-'}</td>
                    <td>
                      {b.statusKey === 'overdue' ? (
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
                          <span className="pay-status-pill pay-status-pill-overdue">
                            {b.statusLabel}
                          </span>
                          {getEffectiveNoticePrintCount(b.student, b.dueDateStr) > 0 && (
                            <span style={{ padding: '0.16rem 0.45rem', borderRadius: '999px', background: 'rgba(37, 99, 235, 0.12)', color: '#2563eb', fontWeight: 700, fontSize: '0.74rem' }}>
                              ព្រីន {getEffectiveNoticePrintCount(b.student, b.dueDateStr)} ដង
                            </span>
                          )}
                        </div>
                      ) : b.statusKey === 'due' ? (
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
                          <span className="pay-status-pill pay-status-pill-due">
                            {b.statusLabel}
                          </span>
                          {getEffectiveNoticePrintCount(b.student, b.dueDateStr) > 0 && (
                            <span style={{ padding: '0.16rem 0.45rem', borderRadius: '999px', background: 'rgba(37, 99, 235, 0.12)', color: '#2563eb', fontWeight: 700, fontSize: '0.74rem' }}>
                              ព្រីន {getEffectiveNoticePrintCount(b.student, b.dueDateStr)} ដង
                            </span>
                          )}
                        </div>
                      ) : isUpcoming ? (
                        <span className="pay-status-pill pay-status-pill-upcoming">
                          {b.statusLabel}
                        </span>
                      ) : b.statusKey === 'paid' ? (
                        <span className="pay-status-pill pay-status-pill-paid">
                          {b.statusLabel}
                        </span>
                      ) : (
                        <span style={{ color: 'var(--text-secondary)', fontSize: '0.82rem' }}>
                          {b.statusLabel}
                        </span>
                      )}
                    </td>
                    <td className="actions-cell" style={{ textAlign: 'right' }}>
                      <div style={{ display: 'inline-flex', gap: '0.4rem', justifyContent: 'flex-end', flexWrap: 'nowrap' }}>
                        <button
                          type="button"
                          onClick={() => openStudentQuickEdit(b.student, b.roomAndTeacher)}
                          className="btn btn-outline"
                          style={{
                            padding: '0.3rem 0.58rem',
                            fontSize: '0.8rem',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.25rem',
                            flexShrink: 0,
                          }}
                          title="មើល ឬកែប្រែព័ត៌មានសិស្ស"
                        >
                          <AppIcon name="edit" size={13} />
                          <span>ព័ត៌មាន</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openRecordPaymentModal(b)}
                          className="btn btn-primary"
                          style={{ padding: '0.3rem 0.65rem', fontSize: '0.82rem' }}
                        >
                          បង់ប្រាក់
                        </button>
                        <button
                          type="button"
                          onClick={() => setHistoryStudentBilling(b)}
                          className="btn btn-outline"
                          style={{ padding: '0.3rem 0.6rem', fontSize: '0.82rem' }}
                        >
                          ប្រវត្តិ ({b.studentPayments.length})
                        </button>
                        {(b.statusKey === 'due' || b.statusKey === 'overdue') && (
                          <button
                            type="button"
                            onClick={() =>
                              setDueNoticeModalState({
                                items: [buildDueNoticeItem(b)],
                                title: `លិខិតជូនដំណឹង — ${b.student.fullName}`,
                              })
                            }
                            className="btn btn-outline"
                            style={{ padding: '0.3rem 0.6rem', fontSize: '0.82rem', borderColor: '#f59e0b', color: '#f59e0b' }}
                          >
                            លិខិត
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                  );
                })}
                {filteredAllStudents.length === 0 && (
                  <tr>
                    <td colSpan={10} style={{ padding: '2.5rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
                      មិនមានទិន្នន័យសិស្សទេ។
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
        </div>
      )}

      {/* Modal: Record Payment */}
      {isPaymentModalOpen &&
        typeof window !== 'undefined' &&
        createPortal(
          <div
            onClick={() => setIsPaymentModalOpen(false)}
            style={{
              position: 'fixed',
              inset: 0,
              background: 'rgba(0,0,0,0.55)',
              backdropFilter: 'blur(4px)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '1rem',
              zIndex: 20000,
            }}
          >
            <form
              onSubmit={handleSavePayment}
              onClick={(e) => e.stopPropagation()}
              className="glass-panel"
              style={{
                background: 'var(--modal-bg)',
                border: '1px solid var(--border-color)',
                borderRadius: '20px',
                padding: '1.5rem',
                width: '100%',
                maxWidth: '580px',
                maxHeight: '92vh',
                overflowY: 'auto',
                display: 'flex',
                flexDirection: 'column',
                gap: '1rem',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h3 style={{ margin: 0, fontWeight: 800 }}>កត់ត្រាការបង់ប្រាក់</h3>
                <button
                  type="button"
                  onClick={() => setIsPaymentModalOpen(false)}
                  style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-secondary)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: '0.25rem' }}
                >
                  <AppIcon name="x" size={20} />
                </button>
              </div>

              <div>
                <label style={{ display: 'block', fontWeight: 600, marginBottom: '0.35rem', fontSize: '0.9rem' }}>
                  សិស្ស *
                </label>
                <CustomSelectDropdown
                  value={payStudentDocId}
                  onChange={(val) => applyPaymentStudentDefaults(val)}
                  placeholder="-- ជ្រើសរើសសិស្ស --"
                  searchPlaceholder="ស្វែងរកតាមអត្តលេខ ឬ ឈ្មោះ..."
                  options={students.map((s) => {
                    const c = getStudentClassInfo(s, classesData);
                    return {
                      value: s.id,
                      label: `${s.studentId || 'គ្មានកូដ'} - ${s.fullName}`,
                      sublabel: `${c.roomAndTeacher || 'មិនទាន់កំណត់ថ្នាក់'} | ${formatRiels(feeToRiels(s.fee))}/ខែ`,
                    };
                  })}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.85rem' }}>
                <div>
                  <label style={{ display: 'block', fontWeight: 600, marginBottom: '0.35rem', fontSize: '0.9rem' }}>
                    លេខវិក្កយបត្រ
                  </label>
                  <input
                    type="text"
                    required
                    value={payReceiptNo}
                    onChange={(e) => setPayReceiptNo(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '0.55rem 0.75rem',
                      borderRadius: '10px',
                      border: '1px solid var(--border-color)',
                      background: 'var(--bg-secondary)',
                      color: 'var(--text-primary)',
                    }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontWeight: 600, marginBottom: '0.35rem', fontSize: '0.9rem' }}>
                    ថ្ងៃបង់ប្រាក់ជាក់ស្តែង
                  </label>
                  <CustomDatePicker
                    selected={payDate}
                    onChange={(d) => setPayDate(d)}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.85rem' }}>
                <div>
                  <label style={{ display: 'block', fontWeight: 600, marginBottom: '0.35rem', fontSize: '0.9rem' }}>
                    គិតចាប់ពីថ្ងៃ (ថ្ងៃខួប)
                  </label>
                  <CustomDatePicker
                    selected={payValidFrom}
                    onChange={(d) => {
                      setPayValidFrom(d);
                      handleRecalcFromFields(d, payMonths, payUnitFee, payDiscount);
                    }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontWeight: 600, marginBottom: '0.35rem', fontSize: '0.9rem' }}>
                    ចំនួនខែបង់ប្រាក់
                  </label>
                  <CustomSelectDropdown
                    value={payMonths}
                    searchable={false}
                    onChange={(v) => {
                      setPayMonths(v);
                      handleRecalcFromFields(payValidFrom, v, payUnitFee, payDiscount, undefined, undefined, true);
                    }}
                    options={[1, 2, 3, 4, 5, 6, 9, 12].map((m) => ({
                      value: String(m),
                      label: `${m} ខែ`,
                    }))}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.85rem' }}>
                <div>
                  <label style={{ display: 'block', fontWeight: 600, marginBottom: '0.35rem', fontSize: '0.9rem' }}>
                    ថ្ងៃខែឆ្នាំបង់ប្រាក់បន្ទាប់ *
                  </label>
                  <CustomDatePicker
                    selected={payValidUntil}
                    onChange={(d) => setPayValidUntil(d)}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontWeight: 600, marginBottom: '0.35rem', fontSize: '0.9rem' }}>
                    សុពលភាពនៃការរៀន (Preview)
                  </label>
                  <div
                    style={{
                      padding: '0.55rem 0.75rem',
                      borderRadius: '10px',
                      border: '1px solid rgba(16, 185, 129, 0.3)',
                      background: 'rgba(16, 185, 129, 0.08)',
                      color: '#059669',
                      fontWeight: 700,
                      minHeight: '40px',
                      display: 'flex',
                      alignItems: 'center',
                    }}
                  >
                    {liveModalValidity || '-'}
                  </div>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.75rem' }}>
                <div>
                  <label style={{ display: 'block', fontWeight: 600, marginBottom: '0.35rem', fontSize: '0.85rem' }}>
                    ថ្លៃសិក្សា/ខែ (រៀល)
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={payUnitFee}
                    onChange={(e) => {
                      setPayUnitFee(e.target.value);
                      handleRecalcFromFields(payValidFrom, payMonths, e.target.value, payDiscount, undefined, undefined, true);
                    }}
                    style={{
                      width: '100%',
                      padding: '0.55rem 0.75rem',
                      borderRadius: '10px',
                      border: '1px solid var(--border-color)',
                      background: 'var(--bg-secondary)',
                      color: 'var(--text-primary)',
                    }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontWeight: 600, marginBottom: '0.35rem', fontSize: '0.85rem' }}>
                    បញ្ចុះតម្លៃ (រៀល)
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={payDiscount}
                    onChange={(e) => {
                      setPayDiscount(e.target.value);
                      handleRecalcFromFields(payValidFrom, payMonths, payUnitFee, e.target.value);
                    }}
                    style={{
                      width: '100%',
                      padding: '0.55rem 0.75rem',
                      borderRadius: '10px',
                      border: '1px solid var(--border-color)',
                      background: 'var(--bg-secondary)',
                      color: 'var(--text-primary)',
                    }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontWeight: 600, marginBottom: '0.35rem', fontSize: '0.85rem' }}>
                    ប្រាក់សរុប (រៀល)
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    required
                    value={payAmount}
                    onChange={(e) => setPayAmount(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '0.55rem 0.75rem',
                      borderRadius: '10px',
                      border: '1px solid var(--primary-color)',
                      background: 'var(--bg-secondary)',
                      color: 'var(--text-primary)',
                      fontWeight: 800,
                    }}
                  />
                </div>
              </div>

              {/* Include Penalty Checkbox + Editable Penalty Amount */}
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '0.65rem',
                  padding: '0.65rem 0.85rem',
                  borderRadius: '12px',
                  border: payIncludePenalty
                    ? '1px solid rgba(220, 38, 38, 0.5)'
                    : '1px solid var(--border-color)',
                  background: payIncludePenalty
                    ? 'rgba(220, 38, 38, 0.07)'
                    : 'var(--bg-secondary)',
                }}
              >
                <label
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.5rem',
                    cursor: 'pointer',
                    userSelect: 'none',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={payIncludePenalty}
                    onChange={(e) => {
                      const nextChecked = e.target.checked;
                      setPayIncludePenalty(nextChecked);
                      handleRecalcFromFields(
                        payValidFrom,
                        payMonths,
                        payUnitFee,
                        payDiscount,
                        nextChecked,
                        payPenaltyAmount
                      );
                    }}
                    style={{ width: '16px', height: '16px', accentColor: '#dc2626' }}
                  />
                  <div>
                    <div
                      style={{
                        fontWeight: 700,
                        fontSize: '0.88rem',
                        color: payIncludePenalty ? '#dc2626' : 'var(--text-primary)',
                      }}
                    >
                      បូកថ្លៃផាកពិន័យ
                    </div>
                    <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
                      {payOverdueDays > 0
                        ? `លើស ${payOverdueDays} ថ្ងៃ × ${activePenaltyPercent}%/ថ្ងៃ`
                        : 'គ្មានថ្ងៃលើស (អាចវាយចំនួនផាកបន្ថែមបាន)'}
                    </div>
                  </div>
                </label>

                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
                  <span style={{ fontSize: '0.8rem', fontWeight: 700, color: '#dc2626' }}>+</span>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={payPenaltyAmount}
                    onChange={(e) => {
                      const nextPen = e.target.value;
                      setPayPenaltyAmount(nextPen);
                      handleRecalcFromFields(
                        payValidFrom,
                        payMonths,
                        payUnitFee,
                        payDiscount,
                        payIncludePenalty,
                        nextPen
                      );
                    }}
                    style={{
                      width: '115px',
                      padding: '0.4rem 0.6rem',
                      borderRadius: '8px',
                      border: payIncludePenalty
                        ? '1px solid rgba(220, 38, 38, 0.5)'
                        : '1px solid var(--border-color)',
                      background: 'var(--bg-primary)',
                      color: payIncludePenalty ? '#dc2626' : 'var(--text-secondary)',
                      fontWeight: 800,
                      textAlign: 'right',
                      fontSize: '0.88rem',
                      opacity: payIncludePenalty ? 1 : 0.7,
                    }}
                  />
                  <span style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                    រៀល
                  </span>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '0.85rem' }}>
                <div>
                  <label style={{ display: 'block', fontWeight: 600, marginBottom: '0.35rem', fontSize: '0.9rem' }}>
                    វគ្គសិក្សា (បង្ហាញលើវិក្កយបត្រ)
                  </label>
                  <input
                    type="text"
                    value={payCourseName}
                    onChange={(e) => setPayCourseName(e.target.value)}
                    placeholder="ឧ. Smart English Alphabet"
                    style={{
                      width: '100%',
                      padding: '0.55rem 0.75rem',
                      borderRadius: '10px',
                      border: '1px solid var(--border-color)',
                      background: 'var(--bg-secondary)',
                      color: 'var(--text-primary)',
                    }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontWeight: 600, marginBottom: '0.35rem', fontSize: '0.9rem' }}>
                    កូដគ្រូ (ជ្រុងលើស្តាំ)
                  </label>
                  <input
                    type="text"
                    value={payTeacherCode}
                    onChange={(e) => setPayTeacherCode(e.target.value)}
                    placeholder="ឧ. NIN"
                    style={{
                      width: '100%',
                      padding: '0.55rem 0.75rem',
                      borderRadius: '10px',
                      border: '1px solid var(--border-color)',
                      background: 'var(--bg-secondary)',
                      color: 'var(--text-primary)',
                    }}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.85rem' }}>
                <div>
                  <label style={{ display: 'block', fontWeight: 600, marginBottom: '0.35rem', fontSize: '0.9rem' }}>
                    វិធីបង់ប្រាក់
                  </label>
                  <CustomSelectDropdown
                    value={payMethod}
                    searchable={false}
                    onChange={setPayMethod}
                    options={[
                      { value: 'Cash', label: 'សាច់ប្រាក់ (Cash)' },
                      { value: 'ABA', label: 'ABA Bank' },
                      { value: 'ACLEDA', label: 'ACLEDA Bank' },
                      { value: 'Wing', label: 'Wing' },
                      { value: 'KHQR', label: 'KHQR' },
                      { value: 'ផ្សេងៗ', label: 'ផ្សេងៗ' },
                    ]}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontWeight: 600, marginBottom: '0.35rem', fontSize: '0.9rem' }}>
                    សម្គាល់ (Note)
                  </label>
                  <input
                    type="text"
                    value={payNote}
                    onChange={(e) => setPayNote(e.target.value)}
                    placeholder="ឧ. បង់តាម ABA..."
                    style={{
                      width: '100%',
                      padding: '0.55rem 0.75rem',
                      borderRadius: '10px',
                      border: '1px solid var(--border-color)',
                      background: 'var(--bg-secondary)',
                      color: 'var(--text-primary)',
                    }}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'flex-end', gap: '0.6rem', marginTop: '0.5rem' }}>
                <button
                  type="button"
                  onClick={() => setIsPaymentModalOpen(false)}
                  className="btn btn-outline"
                  style={{ padding: '0.55rem 1rem' }}
                >
                  បោះបង់
                </button>
                <button
                  type="button"
                  disabled={isSavingPayment}
                  onClick={() => savePaymentRecord(true)}
                  className="btn btn-outline"
                  style={{
                    padding: '0.55rem 1rem',
                    borderColor: '#4f46e5',
                    color: '#4f46e5',
                    fontWeight: 700,
                  }}
                >
                  រក្សាទុក & មើលវិក្កយបត្រ
                </button>
                <button
                  type="submit"
                  disabled={isSavingPayment}
                  className="btn btn-primary"
                  style={{ padding: '0.55rem 1.25rem', fontWeight: 700 }}
                >
                  {isSavingPayment ? 'កំពុងរក្សាទុក...' : 'រក្សាទុកចូលបញ្ជីត្រូវ Print'}
                </button>
              </div>
            </form>
          </div>,
          document.body
        )}

      {/* Modal: Student Payment History */}
      {historyStudentBilling &&
        typeof window !== 'undefined' &&
        createPortal(
          <div
            onClick={() => setHistoryStudentBilling(null)}
            style={{
              position: 'fixed',
              inset: 0,
              background: 'rgba(0,0,0,0.55)',
              backdropFilter: 'blur(4px)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '1rem',
              zIndex: 20000,
            }}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="glass-panel"
              style={{
                background: 'var(--modal-bg)',
                border: '1px solid var(--border-color)',
                borderRadius: '20px',
                padding: '1.5rem',
                width: '100%',
                maxWidth: '680px',
                maxHeight: '85vh',
                overflowY: 'auto',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                <div>
                  <h3 style={{ margin: 0 }}>
                    ប្រវត្តិបង់ប្រាក់៖ {historyStudentBilling.student.fullName}
                  </h3>
                  <div style={{ fontSize: '0.86rem', color: 'var(--text-secondary)' }}>
                    អត្តលេខ៖ {historyStudentBilling.student.studentId || '-'} | ថ្ងៃខួបចូលរៀន៖{' '}
                    {formatDMYSlash(historyStudentBilling.enrollDateStr) || '-'}
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                  {role === 'admin' && (
                    <button
                      type="button"
                      onClick={() =>
                        setAuditHistoryTarget({
                          studentId: historyStudentBilling.student.id,
                          title: `ប្រវត្តិកែប្រែ៖ ${historyStudentBilling.student.fullName}`,
                          subtitle: `អត្តលេខ៖ ${historyStudentBilling.student.studentId || '-'} | ថ្នាក់៖ ${historyStudentBilling.classCode || '-'}`,
                        })
                      }
                      className="btn btn-outline"
                      style={{
                        padding: '0.32rem 0.65rem',
                        fontSize: '0.8rem',
                        borderColor: 'rgba(124, 58, 237, 0.35)',
                        color: '#7c3aed',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.32rem',
                      }}
                      title="មើលប្រវត្តិកែប្រែ និងលុបទាក់ទងនឹងសិស្សនេះ"
                    >
                      <AppIcon name="clock" size={14} />
                      ប្រវត្តិកែប្រែ
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setHistoryStudentBilling(null)}
                    style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-secondary)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: '0.25rem' }}
                  >
                    <AppIcon name="x" size={20} />
                  </button>
                </div>
              </div>

              {historyStudentBilling.studentPayments.length === 0 ? (
                <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
                  សិស្សនេះមិនទាន់មានប្រវត្តិបង់ប្រាក់ទេ។
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                  {historyStudentBilling.studentPayments.map((p) => {
                    const validity =
                      p.validityPeriod ||
                      formatKhmerValidityPeriod(p.validFrom || p.paymentDate, p.validUntil);
                    return (
                      <div
                        key={p.id}
                        style={{
                          padding: '0.85rem 1rem',
                          borderRadius: '12px',
                          border: '1px solid var(--border-color)',
                          background: 'var(--bg-secondary)',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          flexWrap: 'wrap',
                          gap: '0.75rem',
                        }}
                      >
                        <div>
                          <div style={{ fontWeight: 700 }}>
                            {p.receiptNo || 'INV'} — {formatRiels(normalizePaymentRiels(p.amount, p))} ({p.monthsPaid || 1} ខែ)
                          </div>
                          <div style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
                            បង់ថ្ងៃ {formatDMYSlash(p.paymentDate)} | សុពលភាព៖ {validity || '-'} | ថ្ងៃបន្ទាប់៖{' '}
                            {formatDMYSlash(p.validUntil)}
                          </div>
                        </div>
                        <div style={{ display: 'flex', gap: '0.45rem' }}>
                          <button
                            type="button"
                            onClick={() =>
                              setPrintDoc({
                                type: 'receipt',
                                payment: p,
                                student: historyStudentBilling.student,
                                roomAndTeacher: historyStudentBilling.roomAndTeacher,
                                courseName:
                                  p.courseName ||
                                  resolveStudentCourseName(
                                    historyStudentBilling.student,
                                    classesData
                                  ),
                                teacherShortCode:
                                  p.teacherShortCode ||
                                  resolveTeacherShortCode(
                                    historyStudentBilling.teacherName,
                                    teachersData,
                                    historyStudentBilling.classCode
                                  ),
                              })
                            }
                            className="btn btn-outline"
                            style={{ padding: '0.3rem 0.65rem', fontSize: '0.82rem' }}
                          >
                            វិក្កយបត្រ
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeletePayment(p)}
                            className="btn"
                            style={{
                              padding: '0.3rem 0.6rem',
                              fontSize: '0.82rem',
                              background: 'rgba(239, 68, 68, 0.1)',
                              color: '#ef4444',
                              border: 'none',
                            }}
                          >
                            លុប
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>,
          document.body
        )}

      {/* Modal: Google Sheets & Print Settings */}
      {isSyncSettingsOpen &&
        typeof window !== 'undefined' &&
        createPortal(
          <div
            onClick={() => setIsSyncSettingsOpen(false)}
            style={{
              position: 'fixed',
              inset: 0,
              background: 'rgba(0,0,0,0.55)',
              backdropFilter: 'blur(4px)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '1rem',
              zIndex: 20000,
            }}
          >
            <form
              onSubmit={handleSaveSettings}
              onClick={(e) => e.stopPropagation()}
              className="glass-panel"
              style={{
                background: 'var(--modal-bg)',
                border: '1px solid var(--border-color)',
                borderRadius: '20px',
                padding: '1.5rem',
                width: '100%',
                maxWidth: '540px',
                maxHeight: '90vh',
                overflowY: 'auto',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.9rem',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h3 style={{ margin: 0, fontWeight: 800 }}>ការកំណត់ Google Sheets & វិក្កយបត្រ</h3>
                <button
                  type="button"
                  onClick={() => setIsSyncSettingsOpen(false)}
                  style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-secondary)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: '0.25rem' }}
                >
                  <AppIcon name="x" size={20} />
                </button>
              </div>

              <div>
                <label style={{ display: 'block', fontWeight: 600, marginBottom: '0.3rem', fontSize: '0.88rem' }}>
                  Link ឯកសារ Google Sheets (ដែលមាន Template Print របស់អ្នក)
                </label>
                <input
                  type="text"
                  value={syncSettings.googleSheetUrl}
                  onChange={(e) =>
                    setSyncSettings((s) => ({ ...s, googleSheetUrl: e.target.value }))
                  }
                  placeholder={fallbackStudentSheetUrl || 'https://docs.google.com/spreadsheets/d/...'}
                  style={{
                    width: '100%',
                    padding: '0.55rem 0.75rem',
                    borderRadius: '10px',
                    border: '1px solid var(--border-color)',
                    background: 'var(--bg-secondary)',
                    color: 'var(--text-primary)',
                  }}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div>
                  <label style={{ display: 'block', fontWeight: 600, marginBottom: '0.3rem', fontSize: '0.85rem' }}>
                    ឈ្មោះ Tab ដល់ថ្ងៃ & លើសថ្ងៃ
                  </label>
                  <input
                    type="text"
                    required
                    value={syncSettings.dueSheetName}
                    onChange={(e) =>
                      setSyncSettings((s) => ({ ...s, dueSheetName: e.target.value }))
                    }
                    style={{
                      width: '100%',
                      padding: '0.5rem 0.75rem',
                      borderRadius: '10px',
                      border: '1px solid var(--border-color)',
                      background: 'var(--bg-secondary)',
                      color: 'var(--text-primary)',
                    }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontWeight: 600, marginBottom: '0.3rem', fontSize: '0.85rem' }}>
                    ឈ្មោះ Tab សិស្សបង់រួច
                  </label>
                  <input
                    type="text"
                    required
                    value={syncSettings.paidSheetName}
                    onChange={(e) =>
                      setSyncSettings((s) => ({ ...s, paidSheetName: e.target.value }))
                    }
                    style={{
                      width: '100%',
                      padding: '0.5rem 0.75rem',
                      borderRadius: '10px',
                      border: '1px solid var(--border-color)',
                      background: 'var(--bg-secondary)',
                      color: 'var(--text-primary)',
                    }}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div>
                  <label style={{ display: 'block', fontWeight: 600, marginBottom: '0.3rem', fontSize: '0.85rem' }}>
                    ដាស់តឿនជិតដល់ថ្ងៃ (ថ្ងៃមុន)
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="365"
                    value={syncSettings.upcomingDays}
                    onChange={(e) =>
                      setSyncSettings((s) => ({
                        ...s,
                        upcomingDays:
                          parseInt(e.target.value, 10) || DEFAULT_UPCOMING_PAYMENT_DAYS,
                      }))
                    }
                    style={{
                      width: '100%',
                      padding: '0.5rem 0.75rem',
                      borderRadius: '10px',
                      border: '1px solid var(--border-color)',
                      background: 'var(--bg-secondary)',
                      color: 'var(--text-primary)',
                    }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontWeight: 600, marginBottom: '0.3rem', fontSize: '0.85rem' }}>
                    លេខទូរស័ព្ទសាលា (លើវិក្កយបត្រ)
                  </label>
                  <input
                    type="text"
                    value={syncSettings.schoolPhone}
                    onChange={(e) =>
                      setSyncSettings((s) => ({ ...s, schoolPhone: e.target.value }))
                    }
                    placeholder="012 345 678"
                    style={{
                      width: '100%',
                      padding: '0.5rem 0.75rem',
                      borderRadius: '10px',
                      border: '1px solid var(--border-color)',
                      background: 'var(--bg-secondary)',
                      color: 'var(--text-primary)',
                    }}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div>
                  <label style={{ display: 'block', fontWeight: 600, marginBottom: '0.3rem', fontSize: '0.85rem' }}>
                    ឈ្មោះអ្នកទទួលប្រាក់ (លើវិក្កយបត្រ)
                  </label>
                  <input
                    type="text"
                    value={syncSettings.cashierName}
                    onChange={(e) =>
                      setSyncSettings((s) => ({ ...s, cashierName: e.target.value }))
                    }
                    placeholder={DEFAULT_RECEIPT_CASHIER}
                    style={{
                      width: '100%',
                      padding: '0.5rem 0.75rem',
                      borderRadius: '10px',
                      border: '1px solid var(--border-color)',
                      background: 'var(--bg-secondary)',
                      color: 'var(--text-primary)',
                    }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontWeight: 600, marginBottom: '0.3rem', fontSize: '0.85rem' }}>
                    Link Logo & ផ្លាកសាលា (Google Drive)
                  </label>
                  <input
                    type="text"
                    value={syncSettings.headerLogoUrl}
                    onChange={(e) =>
                      setSyncSettings((s) => ({ ...s, headerLogoUrl: e.target.value }))
                    }
                    placeholder={DEFAULT_RECEIPT_HEADER_DRIVE_URL}
                    style={{
                      width: '100%',
                      padding: '0.5rem 0.75rem',
                      borderRadius: '10px',
                      border: '1px solid var(--border-color)',
                      background: 'var(--bg-secondary)',
                      color: 'var(--text-primary)',
                    }}
                  />
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontWeight: 600, marginBottom: '0.3rem', fontSize: '0.85rem' }}>
                  Link រូបភាពហត្ថលេខាអ្នកទទួលប្រាក់ (PNG ពី Google Drive — ទុកទទេដើម្បីប្រើហត្ថលេខាលំនាំដើម)
                </label>
                <input
                  type="text"
                  value={syncSettings.cashierSignatureUrl}
                  onChange={(e) =>
                    setSyncSettings((s) => ({ ...s, cashierSignatureUrl: e.target.value }))
                  }
                  placeholder="https://drive.google.com/file/d/... (ជាជម្រើស)"
                  style={{
                    width: '100%',
                    padding: '0.5rem 0.75rem',
                    borderRadius: '10px',
                    border: '1px solid var(--border-color)',
                    background: 'var(--bg-secondary)',
                    color: 'var(--text-primary)',
                  }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontWeight: 600, marginBottom: '0.3rem', fontSize: '0.85rem' }}>
                  អាសយដ្ឋានសាលា (លើវិក្កយបត្រ & លិខិតជូនដំណឹង)
                </label>
                <textarea
                  rows={2}
                  value={syncSettings.schoolAddress}
                  onChange={(e) =>
                    setSyncSettings((s) => ({ ...s, schoolAddress: e.target.value }))
                  }
                  placeholder={DEFAULT_RECEIPT_ADDRESS}
                  style={{
                    width: '100%',
                    padding: '0.5rem 0.75rem',
                    borderRadius: '10px',
                    border: '1px solid var(--border-color)',
                    background: 'var(--bg-secondary)',
                    color: 'var(--text-primary)',
                  }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontWeight: 600, marginBottom: '0.3rem', fontSize: '0.85rem' }}>
                  កំណត់សម្គាល់បន្ថែម / ព័ត៌មានគណនីធនាគារ (លើវិក្កយបត្រ & លិខិត)
                </label>
                <textarea
                  rows={2}
                  value={syncSettings.paymentNote}
                  onChange={(e) =>
                    setSyncSettings((s) => ({ ...s, paymentNote: e.target.value }))
                  }
                  placeholder="ឧ. ABA: 001 234 567 (School Name)"
                  style={{
                    width: '100%',
                    padding: '0.5rem 0.75rem',
                    borderRadius: '10px',
                    border: '1px solid var(--border-color)',
                    background: 'var(--bg-secondary)',
                    color: 'var(--text-primary)',
                  }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem', marginTop: '0.35rem' }}>
                <button
                  type="button"
                  onClick={() => setIsSyncSettingsOpen(false)}
                  className="btn btn-outline"
                  style={{ padding: '0.5rem 1rem' }}
                >
                  បិទ
                </button>
                <button type="submit" className="btn btn-primary" style={{ padding: '0.5rem 1.25rem' }}>
                  រក្សាទុក
                </button>
              </div>
            </form>
          </div>,
          document.body
        )}

      {/* Printable Receipt Modal */}
      <PaymentPrintModal
        doc={printDoc}
        schoolName={schoolName}
        schoolPhone={syncSettings.schoolPhone}
        schoolAddress={syncSettings.schoolAddress}
        cashierName={syncSettings.cashierName}
        cashierSignatureUrl={syncSettings.cashierSignatureUrl}
        headerLogoUrl={syncSettings.headerLogoUrl}
        paymentNote={syncSettings.paymentNote}
        onMarkAsPrinted={handleMarkPaymentsPrinted}
        onSaveSignatureUrl={handleSaveSignatureUrl}
        onClose={() => setPrintDoc(null)}
      />

      {/* General-Purpose A5 Invoice Modal */}
      <GeneralInvoiceModal
        isOpen={isGeneralInvoiceOpen}
        onClose={() => setIsGeneralInvoiceOpen(false)}
        schoolName={schoolName}
        schoolPhone={syncSettings.schoolPhone}
        schoolAddress={syncSettings.schoolAddress}
        cashierName={syncSettings.cashierName}
        cashierSignatureUrl={syncSettings.cashierSignatureUrl}
        students={students}
      />

      {/* Printable 6-Up A4 Portrait Due & Overdue Notice Modal (10.5cm × 9.9cm) */}
      <DueNoticePrintModal
        isOpen={Boolean(dueNoticeModalState)}
        items={dueNoticeModalState?.items || []}
        title={dueNoticeModalState?.title}
        mode={dueNoticeModalState?.mode || 'a4_6up'}
        schoolPhone={syncSettings.schoolPhone}
        schoolAddress={syncSettings.schoolAddress}
        headerLogoUrl={syncSettings.headerLogoUrl}
        noticeCashierName={syncSettings.noticeCashierName}
        noticeSignatureUrl={syncSettings.noticeSignatureUrl}
        onlineNoticeQrUrl={syncSettings.onlineNoticeQrUrl}
        initialPenaltyPercent={activePenaltyPercent}
        onSaveNoticeSettings={handleSaveNoticeSettings}
        onRecordNoticesPrinted={handleRecordDueNoticesPrinted}
        onClose={() => setDueNoticeModalState(null)}
      />

      {/* Exact Shortcut to Students Page Edit Student Modal */}
      <StudentQuickEditModal
        student={editingStudentModal?.student || null}
        allStudents={students}
        classesData={classesData}
        onSaved={(name) => showToast(`បានរក្សាទុកព័ត៌មានសិស្ស «${name}» រួចរាល់!`)}
        onError={(msg) => showToast(msg, 'error')}
        onClose={() => setEditingStudentModal(null)}
      />

      <EntityAuditHistoryModal
        isOpen={Boolean(auditHistoryTarget)}
        onClose={() => setAuditHistoryTarget(null)}
        title={auditHistoryTarget?.title || 'ប្រវត្តិកែប្រែ'}
        subtitle={auditHistoryTarget?.subtitle}
        entityId={auditHistoryTarget?.studentId}
        studentId={auditHistoryTarget?.studentId}
        canRestore={role === 'admin'}
      />
    </div>
  );
}

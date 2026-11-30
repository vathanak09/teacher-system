"use client";

import { useCallback, useEffect, useState } from 'react';
import {
  generalInvoiceItemTemplateService,
  generalInvoiceService,
} from '@/services/db';
import {
  GeneralInvoiceCurrencyMode,
  GeneralInvoiceData,
  LineItemCurrency,
  computeGeneralInvoiceTotals,
} from './GeneralInvoiceSheet';

export interface GeneralInvoiceItemTemplate {
  id: string;
  name: string;
  description: string;
  price: number;
  currency: LineItemCurrency;
  defaultQty: number;
  updatedAt: string;
  createdAt?: string;
}

export interface SavedGeneralInvoiceDoc {
  id: string;
  invoiceNo: string;
  invoiceDate: string;
  customerName: string;
  customerPhone: string;
  customerAddress: string;
  accentColor: string;
  currencyMode: GeneralInvoiceCurrencyMode;
  totalUsd: number;
  totalKhr: number;
  itemCount: number;
  itemsSummary: string;
  data: GeneralInvoiceData;
  createdAt: string;
  updatedAt: string;
}

const LOCAL_ITEM_TEMPLATES_KEY = 'bsis_general_invoice_item_templates_v1';
const LOCAL_SAVED_INVOICES_KEY = 'bsis_general_invoice_saved_docs_v1';

export const STARTER_INVOICE_ITEM_TEMPLATES: Omit<
  GeneralInvoiceItemTemplate,
  'id' | 'updatedAt' | 'createdAt'
>[] = [
  {
    name: 'ថ្លៃសម្ភារៈសិក្សា',
    description: 'ថ្លៃសម្ភារៈសិក្សា / Study Materials',
    price: 15,
    currency: 'USD',
    defaultQty: 1,
  },
  {
    name: 'ថ្លៃកាតសិស្ស',
    description: 'ថ្លៃកាតសិស្ស / Student ID Card',
    price: 10000,
    currency: 'KHR',
    defaultQty: 1,
  },
  {
    name: 'ឯកសណ្ឋានសាលា',
    description: 'ឯកសណ្ឋានសាលា / School Uniform',
    price: 40000,
    currency: 'KHR',
    defaultQty: 1,
  },
  {
    name: 'ថ្លៃសៀវភៅពុម្ព',
    description: 'ថ្លៃសៀវភៅពុម្ព / Textbooks',
    price: 10,
    currency: 'USD',
    defaultQty: 1,
  },
  {
    name: 'ថ្លៃប្រឡង / វិញ្ញាបនបត្រ',
    description: 'ថ្លៃប្រឡង និងវិញ្ញាបនបត្រ / Exam & Certificate Fee',
    price: 20000,
    currency: 'KHR',
    defaultQty: 1,
  },
];

function readLocalJson<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

function writeLocalJson(key: string, value: unknown): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors
  }
}

function normalizeItemTemplate(raw: any): GeneralInvoiceItemTemplate | null {
  if (!raw || typeof raw !== 'object') return null;
  const id = String(raw.id || '').trim();
  const description = String(raw.description || raw.name || '').trim();
  if (!id || !description) return null;
  return {
    id,
    name: String(raw.name || description).trim(),
    description,
    price: Math.max(0, Number(raw.price) || 0),
    currency: raw.currency === 'KHR' ? 'KHR' : 'USD',
    defaultQty: Math.max(1, Math.round(Number(raw.defaultQty) || 1)),
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : undefined,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : new Date().toISOString(),
  };
}

function normalizeSavedInvoice(raw: any): SavedGeneralInvoiceDoc | null {
  if (!raw || typeof raw !== 'object') return null;
  const id = String(raw.id || '').trim();
  if (!id || !raw.data || typeof raw.data !== 'object') return null;
  const invData = raw.data as GeneralInvoiceData;
  const items = Array.isArray(invData.items) ? invData.items : [];
  const normalizedData: GeneralInvoiceData = {
    ...invData,
    items,
  };
  const totals = computeGeneralInvoiceTotals(normalizedData);
  const summary =
    typeof raw.itemsSummary === 'string' && raw.itemsSummary.trim()
      ? raw.itemsSummary
      : items
          .map((it) => String(it?.description || '').trim())
          .filter(Boolean)
          .join(' • ');

  return {
    id,
    invoiceNo: String(raw.invoiceNo || normalizedData.invoiceNo || '000001'),
    invoiceDate: String(raw.invoiceDate || normalizedData.invoiceDate || ''),
    customerName: String(raw.customerName || normalizedData.customerName || 'អតិថិជនទូទៅ'),
    customerPhone: String(raw.customerPhone || normalizedData.customerPhone || ''),
    customerAddress: String(raw.customerAddress || normalizedData.customerAddress || ''),
    accentColor: String(raw.accentColor || normalizedData.accentColor || '#233349'),
    currencyMode: (raw.currencyMode || normalizedData.currencyMode || 'both') as GeneralInvoiceCurrencyMode,
    totalUsd: Number.isFinite(Number(raw.totalUsd)) ? Number(raw.totalUsd) : totals.totalUsd,
    totalKhr: Number.isFinite(Number(raw.totalKhr)) ? Number(raw.totalKhr) : totals.totalKhr,
    itemCount: Number.isFinite(Number(raw.itemCount)) ? Number(raw.itemCount) : items.length,
    itemsSummary: summary,
    data: normalizedData,
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : new Date().toISOString(),
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : new Date().toISOString(),
  };
}

export function incrementInvoiceNumberString(rawNo: string): string {
  const raw = String(rawNo || '000001').trim();
  const match = raw.match(/^(.*?)(\d+)$/);
  if (!match) return '000001';
  const prefix = match[1];
  const numStr = match[2];
  const nextNum = String(Number(numStr) + 1).padStart(numStr.length, '0');
  return `${prefix}${nextNum}`;
}

export function computeNextInvoiceNo(
  currentNo: string,
  savedDocs: SavedGeneralInvoiceDoc[]
): string {
  let bestPrefix = '';
  let bestWidth = 6;
  let maxVal = 0;

  const inspect = (raw?: string) => {
    const str = String(raw || '').trim();
    const match = str.match(/^(.*?)(\d+)$/);
    if (!match) return;
    const n = Number(match[2]);
    if (Number.isFinite(n) && n >= maxVal) {
      maxVal = n;
      bestPrefix = match[1];
      bestWidth = Math.max(4, match[2].length);
    }
  };

  inspect(currentNo);
  for (const d of savedDocs) {
    inspect(d.invoiceNo);
  }

  return `${bestPrefix}${String(maxVal + 1).padStart(bestWidth, '0')}`;
}

export function useGeneralInvoiceStorage(isOpen: boolean) {
  const [itemTemplates, setItemTemplates] = useState<GeneralInvoiceItemTemplate[]>([]);
  const [savedInvoices, setSavedInvoices] = useState<SavedGeneralInvoiceDoc[]>([]);
  const [isSavingDoc, setIsSavingDoc] = useState(false);
  const [isSavingTemplate, setIsSavingTemplate] = useState(false);

  // Instant load from localStorage on open
  useEffect(() => {
    if (!isOpen) return;
    const localTemplates = readLocalJson<any[]>(LOCAL_ITEM_TEMPLATES_KEY, [])
      .map(normalizeItemTemplate)
      .filter(Boolean) as GeneralInvoiceItemTemplate[];
    setItemTemplates(localTemplates);

    const localDocs = readLocalJson<any[]>(LOCAL_SAVED_INVOICES_KEY, [])
      .map(normalizeSavedInvoice)
      .filter(Boolean) as SavedGeneralInvoiceDoc[];
    localDocs.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    setSavedInvoices(localDocs);
  }, [isOpen]);

  // Subscribe to RTDB for cross-device sync (graceful local fallback on error)
  useEffect(() => {
    if (!isOpen) return;
    let unsubTemplates: (() => void) | undefined;
    let unsubInvoices: (() => void) | undefined;

    try {
      unsubTemplates = generalInvoiceItemTemplateService.subscribeAll(
        (rows: any[]) => {
          const normalized = (rows || [])
            .map(normalizeItemTemplate)
            .filter(Boolean) as GeneralInvoiceItemTemplate[];
          normalized.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
          setItemTemplates(normalized);
          writeLocalJson(LOCAL_ITEM_TEMPLATES_KEY, normalized);
        },
        'updatedAt',
        'desc'
      );
    } catch {
      // Keep local fallback silently
    }

    try {
      unsubInvoices = generalInvoiceService.subscribeAll(
        (rows: any[]) => {
          const normalized = (rows || [])
            .map(normalizeSavedInvoice)
            .filter(Boolean) as SavedGeneralInvoiceDoc[];
          normalized.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
          setSavedInvoices(normalized);
          writeLocalJson(LOCAL_SAVED_INVOICES_KEY, normalized);
        },
        'updatedAt',
        'desc'
      );
    } catch {
      // Keep local fallback silently
    }

    return () => {
      if (unsubTemplates) unsubTemplates();
      if (unsubInvoices) unsubInvoices();
    };
  }, [isOpen]);

  const saveItemTemplate = useCallback(
    async (input: {
      id?: string;
      name?: string;
      description: string;
      price: number;
      currency: LineItemCurrency;
      defaultQty?: number;
    }): Promise<{ template: GeneralInvoiceItemTemplate; syncedCloud: boolean } | null> => {
      const desc = String(input.description || '').trim();
      if (!desc) return null;
      const now = new Date().toISOString();
      const id =
        input.id || `tpl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const template: GeneralInvoiceItemTemplate = {
        id,
        name: String(input.name || desc).trim().slice(0, 64),
        description: desc,
        price: Math.max(0, Number(input.price) || 0),
        currency: input.currency === 'KHR' ? 'KHR' : 'USD',
        defaultQty: Math.max(1, Math.round(Number(input.defaultQty) || 1)),
        createdAt: input.id ? undefined : now,
        updatedAt: now,
      };

      setIsSavingTemplate(true);
      setItemTemplates((prev) => {
        const exists = prev.some((t) => t.id === id);
        const next = exists
          ? prev.map((t) => (t.id === id ? { ...t, ...template } : t))
          : [template, ...prev];
        writeLocalJson(LOCAL_ITEM_TEMPLATES_KEY, next);
        return next;
      });

      let syncedCloud = false;
      try {
        await generalInvoiceItemTemplateService.add(template, id);
        syncedCloud = true;
      } catch (err) {
        console.warn('General invoice item template saved locally (RTDB fallback):', err);
      } finally {
        setIsSavingTemplate(false);
      }

      return { template, syncedCloud };
    },
    []
  );

  const deleteItemTemplate = useCallback(async (id: string): Promise<void> => {
    setItemTemplates((prev) => {
      const next = prev.filter((t) => t.id !== id);
      writeLocalJson(LOCAL_ITEM_TEMPLATES_KEY, next);
      return next;
    });
    try {
      await generalInvoiceItemTemplateService.delete(id);
    } catch (err) {
      console.warn('Delete item template RTDB fallback:', err);
    }
  }, []);

  const seedStarterTemplates = useCallback(async (): Promise<void> => {
    setIsSavingTemplate(true);
    const now = new Date().toISOString();
    const created: GeneralInvoiceItemTemplate[] = STARTER_INVOICE_ITEM_TEMPLATES.map(
      (st, idx) => ({
        ...st,
        id: `tpl_starter_${Date.now()}_${idx}`,
        createdAt: now,
        updatedAt: now,
      })
    );
    setItemTemplates((prev) => {
      const existingDescs = new Set(prev.map((t) => t.description.toLowerCase()));
      const additions = created.filter(
        (c) => !existingDescs.has(c.description.toLowerCase())
      );
      const next = [...additions, ...prev];
      writeLocalJson(LOCAL_ITEM_TEMPLATES_KEY, next);
      return next;
    });
    try {
      await Promise.all(
        created.map((tpl) => generalInvoiceItemTemplateService.add(tpl, tpl.id))
      );
    } catch (err) {
      console.warn('Starter templates saved locally (RTDB fallback):', err);
    } finally {
      setIsSavingTemplate(false);
    }
  }, []);

  const saveInvoiceDoc = useCallback(
    async (
      invoiceData: GeneralInvoiceData,
      existingDocId?: string | null
    ): Promise<{ doc: SavedGeneralInvoiceDoc; syncedCloud: boolean }> => {
      const now = new Date().toISOString();
      const id =
        existingDocId ||
        `ginv_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const clonedData: GeneralInvoiceData = {
        ...invoiceData,
        items: (invoiceData.items || []).map((it) => ({ ...it })),
      };
      const totals = computeGeneralInvoiceTotals(clonedData);
      const itemsSummary = (clonedData.items || [])
        .map((it) => String(it.description || '').trim())
        .filter(Boolean)
        .join(' • ');

      const existingMatch = existingDocId
        ? savedInvoices.find((d) => d.id === existingDocId)
        : null;

      const doc: SavedGeneralInvoiceDoc = {
        id,
        invoiceNo: String(clonedData.invoiceNo || '000001').trim() || '000001',
        invoiceDate: String(clonedData.invoiceDate || ''),
        customerName: String(clonedData.customerName || 'អតិថិជនទូទៅ').trim() || 'អតិថិជនទូទៅ',
        customerPhone: String(clonedData.customerPhone || ''),
        customerAddress: String(clonedData.customerAddress || ''),
        accentColor: clonedData.accentColor || '#233349',
        currencyMode: clonedData.currencyMode || 'both',
        totalUsd: totals.totalUsd,
        totalKhr: totals.totalKhr,
        itemCount: (clonedData.items || []).length,
        itemsSummary,
        data: clonedData,
        createdAt: existingMatch?.createdAt || now,
        updatedAt: now,
      };

      setIsSavingDoc(true);
      setSavedInvoices((prev) => {
        const exists = prev.some((d) => d.id === id);
        const next = exists
          ? prev.map((d) => (d.id === id ? doc : d))
          : [doc, ...prev];
        next.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
        writeLocalJson(LOCAL_SAVED_INVOICES_KEY, next);
        return next;
      });

      let syncedCloud = false;
      try {
        await generalInvoiceService.add(doc, id);
        syncedCloud = true;
      } catch (err) {
        console.warn('General invoice saved locally (RTDB fallback):', err);
      } finally {
        setIsSavingDoc(false);
      }

      return { doc, syncedCloud };
    },
    [savedInvoices]
  );

  const deleteInvoiceDoc = useCallback(async (id: string): Promise<void> => {
    setSavedInvoices((prev) => {
      const next = prev.filter((d) => d.id !== id);
      writeLocalJson(LOCAL_SAVED_INVOICES_KEY, next);
      return next;
    });
    try {
      await generalInvoiceService.delete(id);
    } catch (err) {
      console.warn('Delete general invoice RTDB fallback:', err);
    }
  }, []);

  return {
    itemTemplates,
    savedInvoices,
    isSavingDoc,
    isSavingTemplate,
    saveItemTemplate,
    deleteItemTemplate,
    seedStarterTemplates,
    saveInvoiceDoc,
    deleteInvoiceDoc,
  };
}

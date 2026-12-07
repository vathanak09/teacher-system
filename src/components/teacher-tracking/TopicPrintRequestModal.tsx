"use client";

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { AppIcon } from '@/components/AppIcons';
import CustomDatePicker from '@/components/CustomDatePicker';
import { useConfirm } from '@/components/ConfirmDialog';
import { hasSavedPrintPages } from '@/components/print-doc/printDocTypes';
import { lessonService, methodologyService, topicPrintRequestService } from '@/services/db';
import { formatDateToDMY } from '@/utils/dateFormatter';
import { useBackClose } from '@/utils/useBackClose';
import type { WeekKey } from './trackingModel';
import {
  CatalogPostOption,
  TeacherClassCopyOption,
  TopicPrintRequest,
  buildTogglePrintStatusPatch,
  buildTopicPostViewHref,
  buildTopicPrintRequestPayload,
  computeDefaultCopiesForClass,
  matchCatalogPosts,
  normalizePostCodeInput,
} from './topicPrintModel';

const PRINT_NOTE_PRESETS = ['ស-ខ្មៅ', 'ពណ៌', 'សងខាង', 'កិបសៀវភៅ'];

let cachedCatalogPosts: CatalogPostOption[] | null = null;
let cachedCatalogTimestamp = 0;
let inFlightCatalogPromise: Promise<CatalogPostOption[]> | null = null;
const CATALOG_CACHE_TTL_MS = 60_000;

export async function loadCatalogPosts(): Promise<CatalogPostOption[]> {
  const now = Date.now();
  if (cachedCatalogPosts && now - cachedCatalogTimestamp < CATALOG_CACHE_TTL_MS) {
    return cachedCatalogPosts;
  }
  if (inFlightCatalogPromise) {
    return inFlightCatalogPromise;
  }

  inFlightCatalogPromise = Promise.all([
    lessonService.getAll().catch(() => []),
    methodologyService.getAll().catch(() => []),
  ])
    .then(([lessons, methodologies]) => {
      const merged: CatalogPostOption[] = [];
      for (const item of Array.isArray(lessons) ? lessons : []) {
        if (!item || typeof item !== 'object') continue;
        merged.push({
          id: String(item.id || '').trim(),
          postCode: normalizePostCodeInput(String(item.postCode || '')),
          title: String(item.title || '').trim() || 'មេរៀនគ្មានចំណងជើង',
          collectionName: 'lessons',
          hasPrintPages: hasSavedPrintPages(item),
        });
      }
      for (const item of Array.isArray(methodologies) ? methodologies : []) {
        if (!item || typeof item !== 'object') continue;
        merged.push({
          id: String(item.id || '').trim(),
          postCode: normalizePostCodeInput(String(item.postCode || '')),
          title: String(item.title || '').trim() || 'វិធីសាស្ត្រគ្មានចំណងជើង',
          collectionName: 'methodologies',
          hasPrintPages: hasSavedPrintPages(item),
        });
      }
      cachedCatalogPosts = merged;
      cachedCatalogTimestamp = Date.now();
      return merged;
    })
    .finally(() => {
      inFlightCatalogPromise = null;
    });

  return inFlightCatalogPromise;
}

export interface TopicPrintRequestModalProps {
  isOpen: boolean;
  onClose: () => void;
  monthKey: string;
  weekKey: WeekKey;
  weekLabel: string;
  teacherId: string;
  teacherName: string;
  classOptions?: TeacherClassCopyOption[];
  editingRequest?: TopicPrintRequest | null;
  onSaved?: (saved: TopicPrintRequest, isNew: boolean) => void;
}

export function TopicPrintRequestModal({
  isOpen,
  onClose,
  monthKey,
  weekKey,
  weekLabel,
  teacherId,
  teacherName,
  classOptions = [],
  editingRequest = null,
  onSaved,
}: TopicPrintRequestModalProps) {
  useBackClose(isOpen, onClose, 'topic-print-request-modal');

  const [mounted, setMounted] = useState(false);
  const [catalog, setCatalog] = useState<CatalogPostOption[]>(cachedCatalogPosts || []);
  const [loadingCatalog, setLoadingCatalog] = useState(false);

  const [postQuery, setPostQuery] = useState('');
  const [postCode, setPostCode] = useState('');
  const [postId, setPostId] = useState('');
  const [postCollection, setPostCollection] = useState<'lessons' | 'methodologies' | ''>('');
  const [topicTitle, setTopicTitle] = useState('');
  const [classId, setClassId] = useState('');
  const [className, setClassName] = useState('');
  const [copies, setCopies] = useState(1);
  const [neededDate, setNeededDate] = useState('');
  const [printNote, setPrintNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [showSuggestions, setShowSuggestions] = useState(false);

  const titleManuallyEditedRef = useRef(false);
  const suggestionsWrapRef = useRef<HTMLDivElement | null>(null);
  const wasOpenRef = useRef(false);
  const lastEditKeyRef = useRef<string | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    setLoadingCatalog(true);
    loadCatalogPosts()
      .then((list) => {
        if (active) setCatalog(list);
      })
      .finally(() => {
        if (active) setLoadingCatalog(false);
      });
    return () => {
      active = false;
    };
  }, [isOpen]);

  // Reset form state ONLY when opening or switching which request is being edited
  useEffect(() => {
    if (!isOpen) {
      wasOpenRef.current = false;
      lastEditKeyRef.current = null;
      return;
    }

    const nextEditKey = editingRequest?.id || '__new__';
    if (wasOpenRef.current && lastEditKeyRef.current === nextEditKey) {
      return;
    }
    wasOpenRef.current = true;
    lastEditKeyRef.current = nextEditKey;

    setErrorMsg('');
    setShowSuggestions(false);

    if (editingRequest) {
      titleManuallyEditedRef.current = true;
      setPostQuery(editingRequest.postCode || editingRequest.postId || '');
      setPostCode(editingRequest.postCode || '');
      setPostId(editingRequest.postId || '');
      setPostCollection(editingRequest.postCollection || '');
      setTopicTitle(editingRequest.topicTitle || '');
      setClassId(editingRequest.classId || '');
      setClassName(editingRequest.className || '');
      setCopies(Math.max(1, editingRequest.copies || 1));
      setNeededDate(editingRequest.neededDate || '');
      setPrintNote(editingRequest.printNote || '');
    } else {
      titleManuallyEditedRef.current = false;
      setPostQuery('');
      setPostCode('');
      setPostId('');
      setPostCollection('');
      setTopicTitle('');
      if (classOptions.length === 1) {
        const onlyClass = classOptions[0];
        setClassId(onlyClass.id);
        setClassName(onlyClass.name);
        setCopies(computeDefaultCopiesForClass(onlyClass.activeStudentCount, true));
      } else {
        setClassId('');
        setClassName('');
        setCopies(1);
      }
      setNeededDate('');
      setPrintNote('');
    }
  }, [isOpen, editingRequest, classOptions]);

  // Close on Escape
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (showSuggestions) {
          setShowSuggestions(false);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose, showSuggestions]);

  // Close suggestions dropdown on outside click
  useEffect(() => {
    if (!showSuggestions) return;
    const onPointerDown = (e: MouseEvent) => {
      if (suggestionsWrapRef.current && !suggestionsWrapRef.current.contains(e.target as Node)) {
        setShowSuggestions(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, [showSuggestions]);

  const { exactMatch, suggestions } = useMemo(
    () => matchCatalogPosts(catalog, postQuery, 8),
    [catalog, postQuery]
  );

  // Automatically bind exact Post ID & auto-fill title when user enters an exact Post ID
  useEffect(() => {
    if (!isOpen) return;
    if (exactMatch) {
      setPostCode(exactMatch.postCode || exactMatch.id);
      setPostId(exactMatch.id);
      setPostCollection(exactMatch.collectionName);
      if (!titleManuallyEditedRef.current) {
        setTopicTitle(exactMatch.title);
      }
    } else {
      const cleaned = normalizePostCodeInput(postQuery);
      // Only treat query as a literal postCode when there's no whitespace inside (i.e. ID-like)
      if (cleaned && !/\s/.test(cleaned)) {
        setPostCode(cleaned);
        setPostId('');
        setPostCollection('');
      } else if (!cleaned) {
        setPostCode('');
        setPostId('');
        setPostCollection('');
      }
    }
  }, [exactMatch, postQuery, isOpen]);

  const handleSelectSuggestion = (item: CatalogPostOption) => {
    const code = item.postCode || item.id;
    setPostQuery(code);
    setPostCode(code);
    setPostId(item.id);
    setPostCollection(item.collectionName);
    setTopicTitle(item.title);
    titleManuallyEditedRef.current = false;
    setShowSuggestions(false);
  };

  const handleSelectClassOption = (opt: TeacherClassCopyOption | null) => {
    if (!opt) {
      setClassId('');
      setClassName('');
      return;
    }
    setClassId(opt.id);
    setClassName(opt.name);
    setCopies(computeDefaultCopiesForClass(opt.activeStudentCount, true));
  };

  const handleTogglePresetNote = (preset: string) => {
    const parts = printNote
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const existsIdx = parts.findIndex((p) => p === preset);
    if (existsIdx >= 0) {
      parts.splice(existsIdx, 1);
    } else {
      parts.push(preset);
    }
    setPrintNote(parts.join(', '));
  };

  const selectedClassOption = useMemo(
    () => classOptions.find((c) => c.id === classId) || null,
    [classOptions, classId]
  );

  const previewHref = useMemo(
    () => buildTopicPostViewHref(postCode, postId),
    [postCode, postId]
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = topicTitle.trim();
    const cleanCode = normalizePostCodeInput(postCode);

    if (!cleanTitle && !cleanCode) {
      setErrorMsg('សូមបញ្ចូលចំណងជើង Topic ឬ Post ID ជាមុនសិន។');
      return;
    }

    setSubmitting(true);
    setErrorMsg('');
    try {
      const payload = buildTopicPrintRequestPayload({
        monthKey,
        weekKey,
        teacherId,
        teacherName,
        postCode: cleanCode,
        postId,
        postCollection,
        topicTitle: cleanTitle,
        classId,
        className,
        copies,
        neededDate,
        printNote,
        existing: editingRequest,
      });

      if (editingRequest?.id) {
        await topicPrintRequestService.update(editingRequest.id, payload);
        onSaved?.({ ...payload, id: editingRequest.id }, false);
      } else {
        const createdId = await topicPrintRequestService.add(payload);
        onSaved?.({ ...payload, id: createdId }, true);
      }
      onClose();
    } catch (err) {
      console.error('Failed to save topic print request:', err);
      setErrorMsg('មិនអាចរក្សាទុកសំណើ Print បានទេ។ សូមព្យាយាមម្តងទៀត!');
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen || !mounted || typeof document === 'undefined') return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="ស្នើ Print Topic ប្រចាំសប្តាហ៍"
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 10500,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '1rem',
        background: 'rgba(15, 23, 42, 0.56)',
        backdropFilter: 'blur(4px)',
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: '540px',
          maxHeight: '90vh',
          overflowY: 'auto',
          borderRadius: '18px',
          background: 'var(--modal-bg, var(--card-bg, var(--bg-primary)))',
          border: '1px solid var(--border-color)',
          boxShadow: '0 22px 60px rgba(15, 23, 42, 0.34)',
          padding: '1.2rem',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.95rem',
        }}
      >
        {/* Header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            gap: '0.75rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', minWidth: 0 }}>
            <div
              style={{
                width: '36px',
                height: '36px',
                borderRadius: '10px',
                background: 'rgba(59, 130, 246, 0.14)',
                color: '#2563eb',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <AppIcon name="printer" size={18} />
            </div>
            <div style={{ minWidth: 0 }}>
              <h3
                style={{
                  margin: 0,
                  fontSize: '1rem',
                  fontWeight: 800,
                  color: 'var(--text-primary)',
                }}
              >
                {editingRequest ? 'កែប្រែសំណើ Print Topic' : 'ស្នើ Print Topic'}
              </h3>
              <div
                style={{
                  fontSize: '0.76rem',
                  color: 'var(--text-secondary)',
                  marginTop: '0.12rem',
                }}
              >
                {teacherName} • {weekLabel} ({monthKey})
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            style={{
              width: '30px',
              height: '30px',
              borderRadius: '8px',
              border: '1px solid var(--border-color)',
              background: 'var(--bg-secondary)',
              color: 'var(--text-secondary)',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              flexShrink: 0,
            }}
            title="បិទ"
          >
            <AppIcon name="x" size={15} />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}
        >
          {/* 1. Post ID / Catalog Search */}
          <div ref={suggestionsWrapRef} style={{ position: 'relative' }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '0.5rem',
                marginBottom: '0.32rem',
              }}
            >
              <label
                style={{
                  fontSize: '0.8rem',
                  fontWeight: 700,
                  color: 'var(--text-secondary)',
                }}
              >
                Post ID ឬ ស្វែងរកមេរៀន
              </label>
              {previewHref && (
                <Link
                  href={previewHref}
                  target="_blank"
                  style={{
                    fontSize: '0.75rem',
                    fontWeight: 700,
                    color: '#2563eb',
                    textDecoration: 'none',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.25rem',
                  }}
                >
                  <span>បើកមើលផុស #{normalizePostCodeInput(postCode) || postId}</span>
                  <AppIcon name="external-link" size={12} />
                </Link>
              )}
            </div>

            <div style={{ position: 'relative' }}>
              <input
                type="text"
                value={postQuery}
                onFocus={() => setShowSuggestions(true)}
                onChange={(e) => {
                  setPostQuery(e.target.value);
                  setShowSuggestions(true);
                }}
                placeholder="វាយលេខ Post ID (ឧ. 4821) ឬឈ្មោះមេរៀន..."
                style={{
                  width: '100%',
                  boxSizing: 'border-box',
                  padding: '0.58rem 2rem 0.58rem 0.78rem',
                  borderRadius: '10px',
                  border: '1px solid var(--border-color)',
                  background: 'var(--bg-secondary)',
                  color: 'var(--text-primary)',
                  fontSize: '0.9rem',
                  fontWeight: 600,
                }}
              />
              {postQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setPostQuery('');
                    setPostCode('');
                    setPostId('');
                    setPostCollection('');
                  }}
                  style={{
                    position: 'absolute',
                    right: '0.5rem',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    border: 'none',
                    background: 'transparent',
                    color: 'var(--text-secondary)',
                    cursor: 'pointer',
                    padding: '0.2rem',
                    display: 'inline-flex',
                  }}
                  title="សម្អាត"
                >
                  <AppIcon name="x" size={14} />
                </button>
              )}
            </div>

            {exactMatch && (
              <div
                style={{
                  marginTop: '0.32rem',
                  fontSize: '0.73rem',
                  fontWeight: 700,
                  color: '#059669',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.3rem',
                }}
              >
                <AppIcon name="check-circle" size={13} />
                <span>
                  រកឃើញ៖ {exactMatch.title}
                  {exactMatch.hasPrintPages ? ' • មាន Print Page រួចស្រាប់' : ''}
                </span>
              </div>
            )}

            {showSuggestions && (loadingCatalog || suggestions.length > 0) && (
              <div
                style={{
                  position: 'absolute',
                  top: 'calc(100% + 4px)',
                  left: 0,
                  right: 0,
                  zIndex: 30,
                  maxHeight: '215px',
                  overflowY: 'auto',
                  background: 'var(--modal-bg, var(--card-bg, var(--bg-primary)))',
                  border: '1px solid var(--border-color)',
                  borderRadius: '12px',
                  boxShadow: '0 14px 32px rgba(15, 23, 42, 0.24)',
                  padding: '0.35rem',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.18rem',
                }}
              >
                {loadingCatalog && suggestions.length === 0 ? (
                  <div
                    style={{
                      padding: '0.6rem',
                      fontSize: '0.78rem',
                      color: 'var(--text-secondary)',
                      textAlign: 'center',
                    }}
                  >
                    កំពុងទាញបញ្ជីមេរៀន...
                  </div>
                ) : (
                  suggestions.map((opt) => (
                    <button
                      key={`${opt.collectionName}-${opt.id}`}
                      type="button"
                      onClick={() => handleSelectSuggestion(opt)}
                      style={{
                        width: '100%',
                        textAlign: 'left',
                        padding: '0.45rem 0.58rem',
                        borderRadius: '8px',
                        border: 'none',
                        background:
                          opt.id === postId
                            ? 'rgba(59, 130, 246, 0.14)'
                            : 'transparent',
                        color: 'var(--text-primary)',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.45rem',
                      }}
                    >
                      <span
                        style={{
                          padding: '0.1rem 0.42rem',
                          borderRadius: '6px',
                          background: 'rgba(59, 130, 246, 0.14)',
                          color: '#2563eb',
                          fontSize: '0.72rem',
                          fontWeight: 800,
                          flexShrink: 0,
                        }}
                      >
                        #{opt.postCode || opt.id}
                      </span>
                      <span
                        style={{
                          flex: 1,
                          minWidth: 0,
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                          fontSize: '0.82rem',
                          fontWeight: 600,
                        }}
                      >
                        {opt.title}
                      </span>
                      {opt.hasPrintPages && (
                        <span
                          style={{
                            fontSize: '0.66rem',
                            fontWeight: 700,
                            padding: '0.08rem 0.38rem',
                            borderRadius: '999px',
                            background: 'rgba(16, 185, 129, 0.14)',
                            color: '#059669',
                            flexShrink: 0,
                          }}
                        >
                          Print Page
                        </span>
                      )}
                    </button>
                  ))
                )}
              </div>
            )}
          </div>

          {/* 2. Topic Title */}
          <div>
            <label
              style={{
                display: 'block',
                fontSize: '0.8rem',
                fontWeight: 700,
                color: 'var(--text-secondary)',
                marginBottom: '0.32rem',
              }}
            >
              ចំណងជើង Topic <span style={{ color: '#ef4444' }}>*</span>
            </label>
            <input
              type="text"
              value={topicTitle}
              onChange={(e) => {
                titleManuallyEditedRef.current = true;
                setTopicTitle(e.target.value);
              }}
              placeholder="បញ្ចូលចំណងជើង Topic ដែលត្រូវ Print..."
              style={{
                width: '100%',
                boxSizing: 'border-box',
                padding: '0.58rem 0.78rem',
                borderRadius: '10px',
                border: '1px solid var(--border-color)',
                background: 'var(--bg-secondary)',
                color: 'var(--text-primary)',
                fontSize: '0.9rem',
                fontWeight: 600,
              }}
            />
          </div>

          {/* 3. Class Selection & Copies Stepper */}
          <div
            style={{
              padding: '0.75rem',
              borderRadius: '12px',
              background: 'var(--bg-secondary)',
              border: '1px solid var(--border-color)',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.55rem',
            }}
          >
            {classOptions.length > 0 && (
              <div>
                <div
                  style={{
                    fontSize: '0.76rem',
                    fontWeight: 700,
                    color: 'var(--text-secondary)',
                    marginBottom: '0.35rem',
                  }}
                >
                  ជ្រើសថ្នាក់ (ទាញចំនួនសិស្ស + គ្រូ ១ ច្បាប់ស្វ័យប្រវត្តិ)
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
                  <button
                    type="button"
                    onClick={() => handleSelectClassOption(null)}
                    style={{
                      height: '28px',
                      padding: '0 0.55rem',
                      borderRadius: '8px',
                      border: !classId
                        ? '1px solid #2563eb'
                        : '1px solid var(--border-color)',
                      background: !classId
                        ? 'rgba(59, 130, 246, 0.14)'
                        : 'var(--modal-bg, var(--main-bg))',
                      color: !classId ? '#2563eb' : 'var(--text-secondary)',
                      fontSize: '0.74rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    មិនជ្រើសថ្នាក់
                  </button>
                  {classOptions.map((clsOpt) => {
                    const active = clsOpt.id === classId;
                    return (
                      <button
                        key={clsOpt.id}
                        type="button"
                        onClick={() => handleSelectClassOption(clsOpt)}
                        style={{
                          height: '28px',
                          padding: '0 0.58rem',
                          borderRadius: '8px',
                          border: active
                            ? '1px solid #2563eb'
                            : '1px solid var(--border-color)',
                          background: active
                            ? '#2563eb'
                            : 'var(--modal-bg, var(--main-bg))',
                          color: active ? '#ffffff' : 'var(--text-primary)',
                          fontSize: '0.74rem',
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        {clsOpt.name} ({clsOpt.activeStudentCount} នាក់)
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '0.75rem',
                flexWrap: 'wrap',
              }}
            >
              <div>
                <div
                  style={{
                    fontSize: '0.8rem',
                    fontWeight: 700,
                    color: 'var(--text-primary)',
                  }}
                >
                  ចំនួនច្បាប់ត្រូវ Print
                </div>
                {selectedClassOption && (
                  <div style={{ fontSize: '0.71rem', color: 'var(--text-secondary)' }}>
                    សិស្ស {selectedClassOption.activeStudentCount} + គ្រូ ១ ={' '}
                    {selectedClassOption.activeStudentCount + 1} ច្បាប់
                  </div>
                )}
              </div>

              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                <button
                  type="button"
                  onClick={() => setCopies((c) => Math.max(1, c - 1))}
                  style={{
                    width: '32px',
                    height: '32px',
                    borderRadius: '8px',
                    border: '1px solid var(--border-color)',
                    background: 'var(--modal-bg, var(--main-bg))',
                    color: 'var(--text-primary)',
                    fontWeight: 800,
                    fontSize: '1rem',
                    cursor: 'pointer',
                  }}
                >
                  −
                </button>
                <input
                  type="number"
                  min={1}
                  max={500}
                  value={copies}
                  onChange={(e) => {
                    const v = Number.parseInt(e.target.value, 10);
                    setCopies(Number.isFinite(v) && v >= 1 ? Math.min(500, v) : 1);
                  }}
                  style={{
                    width: '68px',
                    height: '32px',
                    textAlign: 'center',
                    borderRadius: '8px',
                    border: '1px solid var(--border-color)',
                    background: 'var(--modal-bg, var(--main-bg))',
                    color: 'var(--text-primary)',
                    fontSize: '0.9rem',
                    fontWeight: 800,
                  }}
                />
                <button
                  type="button"
                  onClick={() => setCopies((c) => Math.min(500, c + 1))}
                  style={{
                    width: '32px',
                    height: '32px',
                    borderRadius: '8px',
                    border: '1px solid var(--border-color)',
                    background: 'var(--modal-bg, var(--main-bg))',
                    color: 'var(--text-primary)',
                    fontWeight: 800,
                    fontSize: '1rem',
                    cursor: 'pointer',
                  }}
                >
                  +
                </button>
              </div>
            </div>
          </div>

          {/* 4. Needed Date */}
          <div>
            <label
              style={{
                display: 'block',
                fontSize: '0.8rem',
                fontWeight: 700,
                color: 'var(--text-secondary)',
                marginBottom: '0.32rem',
              }}
            >
              ថ្ងៃត្រូវការប្រើ (ជម្រើស)
            </label>
            <CustomDatePicker
              selected={neededDate}
              onChange={(d) => setNeededDate(d)}
              placeholderText="ជ្រើសថ្ងៃត្រូវការ..."
            />
          </div>

          {/* 5. Print Note + Quick Presets */}
          <div>
            <label
              style={{
                display: 'block',
                fontSize: '0.8rem',
                fontWeight: 700,
                color: 'var(--text-secondary)',
                marginBottom: '0.32rem',
              }}
            >
              កំណត់សម្គាល់ការ Print
            </label>
            <input
              type="text"
              value={printNote}
              onChange={(e) => setPrintNote(e.target.value)}
              placeholder="ឧ. ស-ខ្មៅ សងខាង កិបសៀវភៅ..."
              style={{
                width: '100%',
                boxSizing: 'border-box',
                padding: '0.52rem 0.78rem',
                borderRadius: '10px',
                border: '1px solid var(--border-color)',
                background: 'var(--bg-secondary)',
                color: 'var(--text-primary)',
                fontSize: '0.86rem',
              }}
            />
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem', marginTop: '0.4rem' }}>
              {PRINT_NOTE_PRESETS.map((preset) => {
                const active = printNote.includes(preset);
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => handleTogglePresetNote(preset)}
                    style={{
                      height: '26px',
                      padding: '0 0.55rem',
                      borderRadius: '999px',
                      border: active
                        ? '1px solid #2563eb'
                        : '1px solid var(--border-color)',
                      background: active ? 'rgba(59, 130, 246, 0.14)' : 'var(--bg-secondary)',
                      color: active ? '#2563eb' : 'var(--text-secondary)',
                      fontSize: '0.73rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    + {preset}
                  </button>
                );
              })}
            </div>
          </div>

          {errorMsg && (
            <div
              style={{
                padding: '0.52rem 0.75rem',
                borderRadius: '8px',
                background: 'rgba(239, 68, 68, 0.12)',
                color: '#ef4444',
                fontSize: '0.78rem',
                fontWeight: 700,
              }}
            >
              {errorMsg}
            </div>
          )}

          {/* Footer */}
          <div
            style={{
              display: 'flex',
              justifyContent: 'flex-end',
              gap: '0.55rem',
              marginTop: '0.2rem',
            }}
          >
            <button
              type="button"
              onClick={onClose}
              style={{
                padding: '0.5rem 0.95rem',
                borderRadius: '10px',
                border: '1px solid var(--border-color)',
                background: 'var(--bg-secondary)',
                color: 'var(--text-primary)',
                fontWeight: 700,
                fontSize: '0.84rem',
                cursor: 'pointer',
              }}
            >
              បោះបង់
            </button>
            <button
              type="submit"
              disabled={submitting}
              style={{
                padding: '0.5rem 1.05rem',
                borderRadius: '10px',
                border: 'none',
                background: '#2563eb',
                color: '#ffffff',
                fontWeight: 800,
                fontSize: '0.84rem',
                cursor: submitting ? 'wait' : 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.38rem',
              }}
            >
              <AppIcon name="printer" size={15} />
              <span>
                {submitting
                  ? 'កំពុងផ្ញើ...'
                  : editingRequest
                  ? 'រក្សាទុកការកែប្រែ'
                  : 'ផ្ញើសំណើទៅ Admin'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}

export interface TopicPrintCellListProps {
  requests: TopicPrintRequest[];
  canToggleStatus: boolean;
  actorName?: string;
  onEdit?: (req: TopicPrintRequest) => void;
  onDelete?: (req: TopicPrintRequest) => void;
  compact?: boolean;
}

export function TopicPrintCellList({
  requests,
  canToggleStatus,
  actorName = 'Admin',
  onEdit,
  onDelete,
  compact = false,
}: TopicPrintCellListProps) {
  const confirmDialog = useConfirm();
  const [busyId, setBusyId] = useState<string | null>(null);

  if (!requests || requests.length === 0) return null;

  const handleToggleStatus = async (req: TopicPrintRequest) => {
    if (!canToggleStatus || busyId === req.id) return;
    setBusyId(req.id);
    try {
      await topicPrintRequestService.update(
        req.id,
        buildTogglePrintStatusPatch(req.status, actorName)
      );
    } catch (err) {
      console.error('Failed to toggle topic print status:', err);
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (req: TopicPrintRequest) => {
    if (busyId === req.id) return;
    const confirmed = await confirmDialog({
      title: 'លុបសំណើ Print Topic',
      message: `តើអ្នកប្រាកដជាចង់លុបសំណើ "${req.topicTitle}" មែនទេ?`,
      confirmText: 'លុប',
      variant: 'danger',
    });
    if (!confirmed) return;

    setBusyId(req.id);
    try {
      await topicPrintRequestService.delete(req.id);
      onDelete?.(req);
    } catch (err) {
      console.error('Failed to delete topic print request:', err);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: compact ? '0.32rem' : '0.42rem' }}>
      {requests.map((req) => {
        const isPrinted = req.status === 'printed';
        const href = buildTopicPostViewHref(req.postCode, req.postId);

        return (
          <div
            key={req.id}
            style={{
              padding: compact ? '0.36rem 0.45rem' : '0.48rem 0.58rem',
              borderRadius: '9px',
              border: isPrinted
                ? '1px solid rgba(16, 185, 129, 0.38)'
                : '1px solid rgba(245, 158, 11, 0.42)',
              background: isPrinted
                ? 'rgba(16, 185, 129, 0.08)'
                : 'rgba(245, 158, 11, 0.08)',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.26rem',
            }}
          >
            {/* Top Line: Clickable Post ID + Topic Title */}
            <div
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: '0.35rem',
                flexWrap: 'wrap',
              }}
            >
              {href && (
                <Link
                  href={href}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.22rem',
                    padding: '0.08rem 0.4rem',
                    borderRadius: '6px',
                    background: 'rgba(59, 130, 246, 0.16)',
                    color: '#2563eb',
                    fontSize: '0.7rem',
                    fontWeight: 800,
                    textDecoration: 'none',
                    flexShrink: 0,
                  }}
                  title="ចុចដើម្បីបើកមើលមេរៀន"
                >
                  <span>#{req.postCode || req.postId}</span>
                  <AppIcon name="external-link" size={10} />
                </Link>
              )}
              <span
                style={{
                  fontSize: compact ? '0.74rem' : '0.78rem',
                  fontWeight: 700,
                  color: 'var(--text-primary)',
                  lineHeight: 1.35,
                  wordBreak: 'break-word',
                  flex: 1,
                  minWidth: 0,
                }}
              >
                {req.topicTitle}
              </span>
            </div>

            {/* Bottom Line: Copies / Class / Date / Note + Status & Actions */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '0.35rem',
                flexWrap: 'wrap',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.3rem',
                  flexWrap: 'wrap',
                  fontSize: '0.68rem',
                  color: 'var(--text-secondary)',
                }}
              >
                <span
                  style={{
                    padding: '0.06rem 0.35rem',
                    borderRadius: '5px',
                    background: 'var(--bg-secondary)',
                    color: 'var(--text-primary)',
                    fontWeight: 700,
                  }}
                >
                  {req.copies} ច្បាប់
                </span>
                {req.className && <span>{req.className}</span>}
                {req.neededDate && <span>• {formatDateToDMY(req.neededDate)}</span>}
                {req.printNote && <span>• {req.printNote}</span>}
              </div>

              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                {canToggleStatus ? (
                  <button
                    type="button"
                    disabled={busyId === req.id}
                    onClick={() => handleToggleStatus(req)}
                    style={{
                      height: '22px',
                      padding: '0 0.45rem',
                      borderRadius: '999px',
                      border: isPrinted
                        ? '1px solid #10b981'
                        : '1px solid rgba(217, 119, 6, 0.5)',
                      background: isPrinted ? '#10b981' : 'rgba(245, 158, 11, 0.16)',
                      color: isPrinted ? '#ffffff' : '#b45309',
                      fontSize: '0.68rem',
                      fontWeight: 800,
                      cursor: busyId === req.id ? 'wait' : 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.2rem',
                      whiteSpace: 'nowrap',
                    }}
                    title={isPrinted ? 'ចុចដើម្បីប្តូរមក រង់ចាំ វិញ' : 'ចុចប្តូរទៅ Print រួច'}
                  >
                    {isPrinted && <AppIcon name="check" size={11} strokeWidth={2.8} />}
                    <span>{isPrinted ? 'Print រួច' : 'រង់ចាំ'}</span>
                  </button>
                ) : (
                  <span
                    style={{
                      padding: '0.1rem 0.42rem',
                      borderRadius: '999px',
                      background: isPrinted
                        ? 'rgba(16, 185, 129, 0.16)'
                        : 'rgba(245, 158, 11, 0.18)',
                      color: isPrinted ? '#059669' : '#d97706',
                      fontSize: '0.68rem',
                      fontWeight: 800,
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {isPrinted ? '✓ Print រួច' : 'រង់ចាំ Print'}
                  </span>
                )}

                {onEdit && (
                  <button
                    type="button"
                    onClick={() => onEdit(req)}
                    style={{
                      width: '22px',
                      height: '22px',
                      padding: 0,
                      borderRadius: '6px',
                      border: '1px solid var(--border-color)',
                      background: 'var(--bg-secondary)',
                      color: 'var(--text-secondary)',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: 'pointer',
                    }}
                    title="កែប្រែសំណើ"
                  >
                    <AppIcon name="edit" size={11} />
                  </button>
                )}

                <button
                  type="button"
                  disabled={busyId === req.id}
                  onClick={() => handleDelete(req)}
                  style={{
                    width: '22px',
                    height: '22px',
                    padding: 0,
                    borderRadius: '6px',
                    border: '1px solid rgba(239, 68, 68, 0.35)',
                    background: 'rgba(239, 68, 68, 0.08)',
                    color: '#ef4444',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                  }}
                  title="លុបសំណើ"
                >
                  <AppIcon name="trash" size={11} />
                </button>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

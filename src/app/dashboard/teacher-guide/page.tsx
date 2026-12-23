"use client";
import React, { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import {
  settingsService,
  teacherTrackingService,
} from '@/services/db';
import { AppIcon } from '@/components/AppIcons';
import KhmerMonthPicker from '@/components/KhmerMonthPicker';
import PrintExportControls from '@/components/print/PrintExportControls';
import {
  collectPrintSheetElements,
  copyPrintElementAsPngToClipboard,
} from '@/utils/printExport';
import {
  EXAM_WEEK_KEY,
  MonthlyTrackingDoc,
  formatMonthKeyKh,
  getCurrentCalendarMonthKey,
} from '@/components/teacher-tracking/trackingModel';
import TeacherGuideSheets from '@/components/teacher-guide/TeacherGuideSheets';
import TeacherGuideEditorDrawer from '@/components/teacher-guide/TeacherGuideEditorDrawer';
import {
  DEFAULT_TEACHER_GUIDE_CONFIG,
  TEACHER_GUIDE_SETTINGS_DOC_ID,
  TeacherGuidePrintScope,
  TeacherMonthlyGuideConfig,
  buildTeacherGuideSummaryText,
  normalizeTeacherGuideConfig,
  toFirestoreTeacherGuidePayload,
} from '@/components/teacher-guide/teacherGuideModel';

const A4_WIDTH_PX = 794; // 210mm at 96dpi
const A4_HEIGHT_PX = 1123; // 297mm at 96dpi

type ZoomMode = 'fit' | '75' | '100';

const subscribeNoop = () => () => {};
const getServerEmpty = () => '';
const getServerFalse = () => false;
const getClientTrue = () => true;

export default function TeacherGuidePage() {
  const mounted = useSyncExternalStore(subscribeNoop, getClientTrue, getServerFalse);
  const role = useSyncExternalStore(
    subscribeNoop,
    () => localStorage.getItem('userRole') || '',
    getServerEmpty
  );
  const storedSchoolName = useSyncExternalStore(
    subscribeNoop,
    () => localStorage.getItem('schoolName') || '',
    getServerEmpty
  );
  const urlMonthParam = useSyncExternalStore(
    subscribeNoop,
    () => {
      const m = new URLSearchParams(window.location.search).get('month');
      return m && /^\d{4}-\d{2}$/.test(m) ? m : '';
    },
    getServerEmpty
  );
  const hydrated = mounted;

  const [liveSchoolName, setLiveSchoolName] = useState<string>('');
  const schoolName = liveSchoolName || storedSchoolName || 'សាលាអន្តរជាតិប្រេនស្តម';
  const defaultMonth = useMemo(() => getCurrentCalendarMonthKey(), []);
  const [monthOverride, setMonthOverride] = useState<string | null>(null);
  const selectedMonth = monthOverride || urlMonthParam || defaultMonth;
  const setSelectedMonth = useCallback((nextMonth: string) => setMonthOverride(nextMonth), []);
  const [trackingDoc, setTrackingDoc] = useState<MonthlyTrackingDoc | null>(null);

  const [config, setConfig] = useState<TeacherMonthlyGuideConfig>(DEFAULT_TEACHER_GUIDE_CONFIG);
  const [editorOpen, setEditorOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState<'idle' | 'saved' | 'error'>('idle');

  const [scope, setScope] = useState<TeacherGuidePrintScope>('both');
  const [zoomMode, setZoomMode] = useState<ZoomMode>('fit');
  const [containerWidth, setContainerWidth] = useState<number>(920);

  const [copiedText, setCopiedText] = useState(false);
  const [copyPngState, setCopyPngState] = useState<'idle' | 'busy' | 'copied' | 'downloaded' | 'error'>('idle');

  const previewOuterRef = useRef<HTMLDivElement | null>(null);
  const previewSheetsRef = useRef<HTMLDivElement | null>(null);

  // Load school branding + saved Admin guide config
  useEffect(() => {
    if (!hydrated) return;
    const unsubGlobal = settingsService.subscribeOne('global', (docData) => {
      if (docData?.schoolName) setLiveSchoolName(String(docData.schoolName));
    });
    const unsubGuide = settingsService.subscribeOne(TEACHER_GUIDE_SETTINGS_DOC_ID, (docData) => {
      if (docData) {
        setConfig(normalizeTeacherGuideConfig(docData));
      }
    });
    return () => {
      unsubGlobal();
      unsubGuide();
    };
  }, [hydrated]);

  // Load live monthly tracking doc to pull enableWeek5 + exam schedule dates
  useEffect(() => {
    if (!hydrated || !selectedMonth) return;
    const unsub = teacherTrackingService.subscribeOne(selectedMonth, (docData) => {
      setTrackingDoc(docData ? (docData as MonthlyTrackingDoc) : null);
    });
    return () => unsub();
  }, [hydrated, selectedMonth]);

  // Track available preview container width for responsive A4 fit scaling
  useEffect(() => {
    const el = previewOuterRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const updateWidth = () => setContainerWidth(el.clientWidth || 920);
    updateWidth();
    const ro = new ResizeObserver(updateWidth);
    ro.observe(el);
    return () => ro.disconnect();
  }, [hydrated]);

  // Support browser Ctrl+P cleanly
  useEffect(() => {
    const onBeforePrint = () => document.body.classList.add('printing-teacher-guide');
    const onAfterPrint = () => document.body.classList.remove('printing-teacher-guide');
    window.addEventListener('beforeprint', onBeforePrint);
    window.addEventListener('afterprint', onAfterPrint);
    return () => {
      window.removeEventListener('beforeprint', onBeforePrint);
      window.removeEventListener('afterprint', onAfterPrint);
      document.body.classList.remove('printing-teacher-guide');
    };
  }, []);

  const examCfg = trackingDoc?.examSchedules?.[EXAM_WEEK_KEY] || null;
  const isAdmin = role === 'admin';
  const isAllowed = role === 'admin' || role === 'teacher';

  const effectiveScope: TeacherGuidePrintScope = !config.showPage2 ? 'page1' : scope;
  const visibleSheetCount =
    effectiveScope === 'both' && config.showPage2 ? 2 : 1;

  const previewScale = useMemo(() => {
    if (zoomMode === '100') return 1;
    if (zoomMode === '75') return 0.75;
    const available = Math.max(280, containerWidth - 28);
    return Math.min(1, Math.max(0.32, available / A4_WIDTH_PX));
  }, [zoomMode, containerWidth]);

  const monthLabel = useMemo(() => formatMonthKeyKh(selectedMonth), [selectedMonth]);
  const fileNameBase = useMemo(
    () => `teacher-monthly-guide-${selectedMonth}-${effectiveScope}`,
    [selectedMonth, effectiveScope]
  );

  const getExportElements = useCallback(() => {
    // Capture unscaled portal sheets so PNG/PDF exports are razor sharp at exact 210mm x 297mm
    const portalRoot = document.getElementById('teacher-guide-print-portal-root');
    const targetRoot = portalRoot || previewSheetsRef.current;
    return collectPrintSheetElements(targetRoot, '.teacher-guide-a4-sheet');
  }, []);

  const handleSaveConfig = async (nextCfg: TeacherMonthlyGuideConfig) => {
    setSaving(true);
    setSaveFeedback('idle');
    try {
      const payload = toFirestoreTeacherGuidePayload(nextCfg);
      await settingsService.add(payload, TEACHER_GUIDE_SETTINGS_DOC_ID);
      setConfig(normalizeTeacherGuideConfig({ ...payload, updatedAt: new Date().toISOString() }));
      setSaveFeedback('saved');
      setTimeout(() => setSaveFeedback('idle'), 2600);
    } catch (err) {
      console.error('Failed to save teacher guide config:', err);
      setSaveFeedback('error');
    } finally {
      setSaving(false);
    }
  };

  const handlePrint = () => {
    document.body.classList.add('printing-teacher-guide');
    const cleanup = () => document.body.classList.remove('printing-teacher-guide');
    window.addEventListener('afterprint', cleanup, { once: true });
    setTimeout(() => {
      window.print();
      setTimeout(cleanup, 1200);
    }, 80);
  };

  const handleCopyText = async () => {
    const text = buildTeacherGuideSummaryText({
      config,
      schoolName,
      monthKey: selectedMonth,
      examCfg,
    });
    try {
      await navigator.clipboard.writeText(text);
      setCopiedText(true);
      setTimeout(() => setCopiedText(false), 2400);
    } catch (err) {
      console.error('Copy guide text failed:', err);
    }
  };

  const handleCopyPng = async () => {
    if (copyPngState === 'busy') return;
    const sheets = getExportElements();
    if (sheets.length === 0) return;
    setCopyPngState('busy');
    try {
      const target = effectiveScope === 'page2' && sheets.length > 1 ? sheets[1] : sheets[0];
      const result = await copyPrintElementAsPngToClipboard(target, {
        scale: 3,
        fallbackFileName: `${fileNameBase}.png`,
      });
      setCopyPngState(result === 'copied' ? 'copied' : 'downloaded');
      setTimeout(() => setCopyPngState('idle'), 2600);
    } catch (err) {
      console.error('Copy guide PNG failed:', err);
      setCopyPngState('error');
      setTimeout(() => setCopyPngState('idle'), 2600);
    }
  };

  if (!hydrated) {
    return (
      <div className="page-container" style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
        កំពុងផ្ទុកមគ្គុទ្ទេសក៍...
      </div>
    );
  }

  if (!isAllowed) {
    return (
      <div className="page-container" style={{ maxWidth: '520px', margin: '3rem auto', textAlign: 'center' }}>
        <div className="glass-panel" style={{ padding: '2rem', borderRadius: '18px' }}>
          <AppIcon name="lock" size={32} style={{ color: '#64748b', marginBottom: '0.6rem' }} />
          <h2 style={{ margin: '0 0 0.5rem', fontSize: '1.15rem' }}>
            ទំព័រនេះសម្រាប់គ្រូបង្រៀន និង Admin ប៉ុណ្ណោះ
          </h2>
          <p style={{ margin: '0 0 1.2rem', color: 'var(--text-secondary)', fontSize: '0.88rem' }}>
            សូមត្រឡប់ទៅទំព័រដើម ដើម្បីពិនិត្យកាលវិភាគ និងពិន្ទុរបស់អ្នក។
          </p>
          <Link
            href="/dashboard"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem',
              padding: '0.55rem 1.1rem',
              borderRadius: '10px',
              background: 'var(--primary-color)',
              color: '#fff',
              textDecoration: 'none',
              fontWeight: 700,
              fontSize: '0.86rem',
            }}
          >
            <AppIcon name="chevron-left" size={16} />
            <span>ត្រឡប់ទៅទំព័រដើម</span>
          </Link>
        </div>
      </div>
    );
  }

  const scaledHeightPx =
    visibleSheetCount * A4_HEIGHT_PX * previewScale +
    Math.max(0, visibleSheetCount - 1) * 18 * previewScale;

  return (
    <div className="page-container animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      {/* Top Action Toolbar (Hidden when printing) */}
      <div
        className="glass-panel no-print"
        style={{
          padding: '0.9rem 1.05rem',
          borderRadius: '16px',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.8rem',
        }}
      >
        {/* Row 1: Title & Month Picker */}
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '0.7rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.7rem', minWidth: 0 }}>
            <Link
              href="/dashboard"
              title="ត្រឡប់ទៅទំព័រដើម"
              style={{
                width: '36px',
                height: '36px',
                borderRadius: '10px',
                border: '1px solid var(--border-color)',
                background: 'var(--bg-secondary)',
                color: 'var(--text-primary)',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                textDecoration: 'none',
                flexShrink: 0,
              }}
            >
              <AppIcon name="chevron-left" size={18} />
            </Link>
            <div style={{ minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                <h1 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                  មគ្គុទ្ទេសក៍កិច្ចការគ្រូប្រចាំខែ (A4)
                </h1>
                <span
                  style={{
                    fontSize: '0.7rem',
                    fontWeight: 800,
                    padding: '0.16rem 0.55rem',
                    borderRadius: '999px',
                    background: isAdmin ? 'rgba(15, 118, 110, 0.14)' : 'rgba(2, 132, 199, 0.14)',
                    color: isAdmin ? '#0f766e' : '#0284c7',
                  }}
                >
                  {isAdmin ? 'Admin • កែប្រែបាន' : 'គ្រូបង្រៀន • មើល & ព្រីន'}
                </span>
              </div>
              <p style={{ margin: '0.15rem 0 0', fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                សម្រាប់ពន្យល់គ្រូបង្រៀន និងគ្រូថ្មី • ទំហំ A4 បញ្ឈរ • ភ្ជាប់កាលវិភាគប្រឡង {monthLabel}
              </p>
            </div>
          </div>

          <KhmerMonthPicker
            value={selectedMonth}
            onChange={setSelectedMonth}
            label="ខែ៖"
          />
        </div>

        {/* Row 2: Scope, Zoom, Export & Print Actions */}
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.55rem',
            paddingTop: '0.6rem',
            borderTop: '1px solid var(--border-color)',
          }}
        >
          {/* Left: Page Scope + Zoom */}
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.45rem' }}>
            <div
              style={{
                display: 'inline-flex',
                padding: '2px',
                borderRadius: '10px',
                background: 'var(--bg-secondary)',
                border: '1px solid var(--border-color)',
              }}
            >
              {(
                [
                  { id: 'both', label: 'ទាំង ២ ទំព័រ', disabled: !config.showPage2 },
                  { id: 'page1', label: 'ទំព័រ ១ (Infographic)', disabled: false },
                  { id: 'page2', label: 'ទំព័រ ២ (គ្រូថ្មី)', disabled: !config.showPage2 },
                ] as { id: TeacherGuidePrintScope; label: string; disabled: boolean }[]
              ).map((opt) => {
                const active = effectiveScope === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={opt.disabled}
                    onClick={() => setScope(opt.id)}
                    style={{
                      padding: '0.34rem 0.65rem',
                      borderRadius: '8px',
                      border: 'none',
                      background: active ? 'var(--modal-bg, #ffffff)' : 'transparent',
                      color: active ? 'var(--primary-color)' : 'var(--text-secondary)',
                      fontWeight: 700,
                      fontSize: '0.75rem',
                      cursor: opt.disabled ? 'not-allowed' : 'pointer',
                      opacity: opt.disabled ? 0.45 : 1,
                      boxShadow: active ? '0 1px 4px rgba(15, 23, 42, 0.1)' : 'none',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '2px',
                padding: '2px',
                borderRadius: '9px',
                background: 'var(--bg-secondary)',
                border: '1px solid var(--border-color)',
              }}
            >
              {(
                [
                  { id: 'fit', label: 'សមអេក្រង់' },
                  { id: '75', label: '75%' },
                  { id: '100', label: '100%' },
                ] as { id: ZoomMode; label: string }[]
              ).map((z) => (
                <button
                  key={z.id}
                  type="button"
                  onClick={() => setZoomMode(z.id)}
                  style={{
                    padding: '0.3rem 0.5rem',
                    borderRadius: '7px',
                    border: 'none',
                    background: zoomMode === z.id ? 'var(--modal-bg, #fff)' : 'transparent',
                    color: zoomMode === z.id ? 'var(--text-primary)' : 'var(--text-secondary)',
                    fontSize: '0.72rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  {z.label}
                </button>
              ))}
            </div>
          </div>

          {/* Right: Admin Edit + Copy + Export + Print */}
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.45rem' }}>
            {isAdmin && (
              <button
                type="button"
                onClick={() => setEditorOpen(true)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.38rem',
                  padding: '0.46rem 0.8rem',
                  borderRadius: '9px',
                  border: '1px solid rgba(15, 118, 110, 0.35)',
                  background: 'rgba(15, 118, 110, 0.1)',
                  color: '#0f766e',
                  fontWeight: 700,
                  fontSize: '0.78rem',
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                }}
              >
                <AppIcon name="edit" size={14} />
                <span>កែប្រែខ្លឹមសារ</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleCopyText}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem',
                padding: '0.46rem 0.72rem',
                borderRadius: '9px',
                border: '1px solid var(--border-color)',
                background: 'var(--bg-secondary)',
                color: copiedText ? '#059669' : 'var(--text-primary)',
                fontWeight: 700,
                fontSize: '0.76rem',
                cursor: 'pointer',
                whiteSpace: 'nowrap',
              }}
            >
              <AppIcon name={copiedText ? 'check' : 'message-square'} size={14} />
              <span>{copiedText ? 'បាន Copy អត្ថបទ' : 'Copy Telegram'}</span>
            </button>

            <button
              type="button"
              onClick={() => void handleCopyPng()}
              disabled={copyPngState === 'busy'}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem',
                padding: '0.46rem 0.72rem',
                borderRadius: '9px',
                border: '1px solid var(--border-color)',
                background: 'var(--bg-secondary)',
                color: copyPngState === 'copied' || copyPngState === 'downloaded' ? '#059669' : 'var(--text-primary)',
                fontWeight: 700,
                fontSize: '0.76rem',
                cursor: copyPngState === 'busy' ? 'wait' : 'pointer',
                whiteSpace: 'nowrap',
              }}
              title="Copy រូបភាពទំព័រដែលកំពុងជ្រើសរើស ដើម្បីផ្ញើចូល Group Chat"
            >
              <AppIcon name={copyPngState === 'copied' ? 'check' : 'copy'} size={14} />
              <span>
                {copyPngState === 'busy'
                  ? 'កំពុង Copy...'
                  : copyPngState === 'copied'
                    ? 'បាន Copy រូបភាព'
                    : copyPngState === 'downloaded'
                      ? 'បានទាញយក PNG'
                      : copyPngState === 'error'
                        ? 'បរាជ័យ'
                        : 'Copy រូបភាព'}
              </span>
            </button>

            <PrintExportControls
              getExportElements={getExportElements}
              fileNameBase={fileNameBase}
              variant="light"
            />

            <button
              type="button"
              onClick={handlePrint}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.4rem',
                padding: '0.48rem 0.92rem',
                borderRadius: '9px',
                border: 'none',
                background: 'linear-gradient(135deg, #0f766e, #0284c7)',
                color: '#ffffff',
                fontWeight: 800,
                fontSize: '0.8rem',
                cursor: 'pointer',
                boxShadow: '0 4px 12px rgba(15, 118, 110, 0.25)',
                whiteSpace: 'nowrap',
              }}
            >
              <AppIcon name="printer" size={15} />
              <span>ព្រីន A4</span>
            </button>
          </div>
        </div>
      </div>

      {/* Responsive Screen Preview Canvas */}
      <div
        ref={previewOuterRef}
        className="no-print"
        style={{
          width: '100%',
          overflowX: zoomMode === 'fit' ? 'hidden' : 'auto',
          padding: '1rem 0.5rem 2rem',
          borderRadius: '16px',
          background: 'rgba(148, 163, 184, 0.14)',
          border: '1px solid var(--border-color)',
          display: 'flex',
          justifyContent: 'center',
        }}
      >
        <div
          style={{
            width: `${Math.round(A4_WIDTH_PX * previewScale)}px`,
            height: `${Math.ceil(scaledHeightPx)}px`,
            position: 'relative',
            flexShrink: 0,
          }}
        >
          <div
            ref={previewSheetsRef}
            style={{
              width: `${A4_WIDTH_PX}px`,
              transform: `scale(${previewScale})`,
              transformOrigin: 'top left',
            }}
          >
            <TeacherGuideSheets
              config={config}
              schoolName={schoolName}
              monthKey={selectedMonth}
              trackingDoc={trackingDoc}
              examCfg={examCfg}
              pageFilter={effectiveScope}
            />
          </div>
        </div>
      </div>

      {/* Unscaled Hidden Portal Used Strictly for Sharp A4 Print & High-DPI PNG/PDF Export */}
      {mounted &&
        createPortal(
          <div id="teacher-guide-print-portal-root" aria-hidden="true">
            <TeacherGuideSheets
              config={config}
              schoolName={schoolName}
              monthKey={selectedMonth}
              trackingDoc={trackingDoc}
              examCfg={examCfg}
              forPrintPortal={true}
              pageFilter={effectiveScope}
            />
          </div>,
          document.body
        )}

      {/* Admin Live Editor Drawer */}
      {isAdmin && (
        <TeacherGuideEditorDrawer
          isOpen={editorOpen}
          onClose={() => setEditorOpen(false)}
          config={config}
          onChange={setConfig}
          onSave={handleSaveConfig}
          saving={saving}
          saveFeedback={saveFeedback}
        />
      )}
    </div>
  );
}

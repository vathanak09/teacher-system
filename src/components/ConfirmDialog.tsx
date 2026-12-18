"use client";

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useBackClose } from '@/utils/useBackClose';

export interface ConfirmOptions {
  title?: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  variant?: 'danger' | 'warning' | 'info';
}

export interface ConfirmWithReasonOptions extends ConfirmOptions {
  reasonLabel?: string;
  reasonPlaceholder?: string;
  requireReason?: boolean;
  quickReasons?: string[];
  initialReason?: string;
}

export interface ConfirmWithReasonResult {
  confirmed: boolean;
  reason: string;
}

type ConfirmFn = (options: string | ConfirmOptions) => Promise<boolean>;
type ConfirmWithReasonFn = (options: ConfirmWithReasonOptions) => Promise<ConfirmWithReasonResult>;

type PendingDialogState = ConfirmWithReasonOptions & {
  open: boolean;
  withReason: boolean;
};

type PendingResolver =
  | { mode: 'confirm'; resolve: (value: boolean) => void }
  | { mode: 'reason'; resolve: (value: ConfirmWithReasonResult) => void };

const ConfirmContext = createContext<ConfirmFn | null>(null);
const ConfirmWithReasonContext = createContext<ConfirmWithReasonFn | null>(null);

export function useConfirm(): ConfirmFn {
  const ctx = useContext(ConfirmContext);
  if (!ctx) {
    throw new Error('useConfirm must be used within ConfirmProvider');
  }
  return ctx;
}

export function useConfirmWithReason(): ConfirmWithReasonFn {
  const ctx = useContext(ConfirmWithReasonContext);
  if (!ctx) {
    throw new Error('useConfirmWithReason must be used within ConfirmProvider');
  }
  return ctx;
}

export function ConfirmProvider({ children }: { children: React.ReactNode }) {
  const [dialog, setDialog] = useState<PendingDialogState | null>(null);
  const [reasonInput, setReasonInput] = useState('');
  const [reasonError, setReasonError] = useState(false);
  const [mounted, setMounted] = useState(false);
  const resolverRef = useRef<PendingResolver | null>(null);

  const resolvePendingCancel = useCallback(() => {
    const pending = resolverRef.current;
    resolverRef.current = null;
    if (!pending) return;
    if (pending.mode === 'confirm') pending.resolve(false);
    else pending.resolve({ confirmed: false, reason: '' });
  }, []);

  useEffect(() => {
    setMounted(true);
    return () => {
      resolvePendingCancel();
    };
  }, [resolvePendingCancel]);

  const closeWith = useCallback(
    (result: boolean) => {
      if (result && dialog?.withReason && dialog.requireReason && !reasonInput.trim()) {
        setReasonError(true);
        return;
      }
      const pending = resolverRef.current;
      resolverRef.current = null;
      const trimmedReason = reasonInput.trim();
      setDialog(null);
      setReasonInput('');
      setReasonError(false);
      if (!pending) return;
      if (pending.mode === 'confirm') {
        pending.resolve(result);
      } else {
        pending.resolve({ confirmed: result, reason: result ? trimmedReason : '' });
      }
    },
    [dialog, reasonInput]
  );

  useBackClose(Boolean(dialog?.open), () => closeWith(false), 'global:confirm-dialog');

  const confirm = useCallback<ConfirmFn>(
    (options) => {
      resolvePendingCancel();
      const normalized: ConfirmOptions =
        typeof options === 'string' ? { message: options } : options;
      setReasonInput('');
      setReasonError(false);
      setDialog({ ...normalized, open: true, withReason: false });
      return new Promise<boolean>((resolve) => {
        resolverRef.current = { mode: 'confirm', resolve };
      });
    },
    [resolvePendingCancel]
  );

  const confirmWithReason = useCallback<ConfirmWithReasonFn>(
    (options) => {
      resolvePendingCancel();
      setReasonInput(options.initialReason || '');
      setReasonError(false);
      setDialog({ ...options, open: true, withReason: true });
      return new Promise<ConfirmWithReasonResult>((resolve) => {
        resolverRef.current = { mode: 'reason', resolve };
      });
    },
    [resolvePendingCancel]
  );

  useEffect(() => {
    if (!dialog?.open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeWith(false);
      } else if (e.key === 'Enter' && !dialog.withReason) {
        e.preventDefault();
        closeWith(true);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [dialog?.open, dialog?.withReason, closeWith]);

  const variant = dialog?.variant || 'danger';
  const accentColor =
    variant === 'danger' ? '#ef4444' : variant === 'warning' ? '#f59e0b' : 'var(--primary-color)';
  const accentBg =
    variant === 'danger'
      ? 'rgba(239, 68, 68, 0.12)'
      : variant === 'warning'
      ? 'rgba(245, 158, 11, 0.12)'
      : 'rgba(59, 130, 246, 0.12)';
  const confirmButtonBg =
    variant === 'danger'
      ? 'linear-gradient(135deg, #ef4444, #dc2626)'
      : variant === 'warning'
      ? 'linear-gradient(135deg, #f59e0b, #d97706)'
      : 'var(--primary-color)';

  return (
    <ConfirmContext.Provider value={confirm}>
      <ConfirmWithReasonContext.Provider value={confirmWithReason}>
        {children}
        {mounted &&
          dialog?.open &&
          createPortal(
            <div
              role="dialog"
              aria-modal="true"
              onClick={() => closeWith(false)}
              style={{
                position: 'fixed',
                inset: 0,
                background: 'rgba(0, 0, 0, 0.55)',
                backdropFilter: 'blur(4px)',
                WebkitBackdropFilter: 'blur(4px)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '1rem',
                zIndex: 200000,
              }}
            >
              <div
                className="glass-panel"
                onClick={(e) => e.stopPropagation()}
                style={{
                  background: 'var(--modal-bg)',
                  border: '1px solid var(--border-color)',
                  borderRadius: '20px',
                  padding: '1.75rem',
                  width: '100%',
                  maxWidth: dialog.withReason ? '480px' : '420px',
                  boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.4)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '1.1rem',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '1rem' }}>
                  <div
                    style={{
                      width: '44px',
                      height: '44px',
                      borderRadius: '12px',
                      background: accentBg,
                      color: accentColor,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    {variant === 'info' ? (
                      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                        <circle cx="12" cy="12" r="10" />
                        <line x1="12" y1="16" x2="12" y2="12" />
                        <line x1="12" y1="8" x2="12.01" y2="8" />
                      </svg>
                    ) : (
                      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
                        <line x1="12" y1="9" x2="12" y2="13" />
                        <line x1="12" y1="17" x2="12.01" y2="17" />
                      </svg>
                    )}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <h3
                      style={{
                        margin: '0 0 0.4rem 0',
                        fontSize: '1.1rem',
                        fontWeight: 700,
                        color: 'var(--text-primary)',
                      }}
                    >
                      {dialog.title || 'បញ្ជាក់សកម្មភាព'}
                    </h3>
                    <p
                      style={{
                        margin: 0,
                        fontSize: '0.95rem',
                        lineHeight: 1.55,
                        color: 'var(--text-secondary)',
                        whiteSpace: 'pre-line',
                      }}
                    >
                      {dialog.message}
                    </p>
                  </div>
                </div>

                {dialog.withReason && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
                    <label
                      style={{
                        fontSize: '0.86rem',
                        fontWeight: 700,
                        color: 'var(--text-primary)',
                      }}
                    >
                      {dialog.reasonLabel || 'មូលហេតុ'}
                      {dialog.requireReason && <span style={{ color: '#ef4444' }}> *</span>}
                    </label>
                    {Array.isArray(dialog.quickReasons) && dialog.quickReasons.length > 0 && (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.38rem' }}>
                        {dialog.quickReasons.map((chip) => {
                          const isSelected = reasonInput.trim() === chip;
                          return (
                            <button
                              key={chip}
                              type="button"
                              onClick={() => {
                                setReasonInput(chip);
                                setReasonError(false);
                              }}
                              style={{
                                padding: '0.28rem 0.65rem',
                                borderRadius: '999px',
                                border: isSelected
                                  ? '1px solid var(--accent-primary)'
                                  : '1px solid var(--border-color)',
                                background: isSelected
                                  ? 'rgba(59, 130, 246, 0.14)'
                                  : 'var(--bg-secondary)',
                                color: isSelected ? 'var(--accent-primary)' : 'var(--text-secondary)',
                                fontSize: '0.78rem',
                                fontWeight: 600,
                                cursor: 'pointer',
                              }}
                            >
                              {chip}
                            </button>
                          );
                        })}
                      </div>
                    )}
                    <textarea
                      autoFocus
                      rows={3}
                      value={reasonInput}
                      onChange={(e) => {
                        setReasonInput(e.target.value);
                        if (reasonError && e.target.value.trim()) {
                          setReasonError(false);
                        }
                      }}
                      placeholder={dialog.reasonPlaceholder || 'សូមបញ្ជាក់មូលហេតុ (សម្រាប់កត់ត្រាក្នុង Audit Log)...'}
                      className="input-field"
                      style={{
                        width: '100%',
                        resize: 'vertical',
                        background: 'var(--bg-secondary)',
                        borderColor: reasonError ? '#ef4444' : 'var(--border-color)',
                        fontSize: '0.9rem',
                      }}
                    />
                    {reasonError && (
                      <span style={{ fontSize: '0.8rem', color: '#ef4444', fontWeight: 600 }}>
                        សូមបញ្ចូលមូលហេតុមុនពេលបន្ត!
                      </span>
                    )}
                  </div>
                )}

                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'flex-end',
                    gap: '0.75rem',
                    marginTop: '0.35rem',
                  }}
                >
                  <button
                    type="button"
                    onClick={() => closeWith(false)}
                    style={{
                      padding: '0.6rem 1.25rem',
                      borderRadius: '10px',
                      border: '1px solid var(--border-color)',
                      background: 'transparent',
                      color: 'var(--text-primary)',
                      fontWeight: 600,
                      fontSize: '0.92rem',
                      cursor: 'pointer',
                    }}
                  >
                    {dialog.cancelText || 'បោះបង់'}
                  </button>
                  <button
                    type="button"
                    autoFocus={!dialog.withReason}
                    onClick={() => closeWith(true)}
                    style={{
                      padding: '0.6rem 1.35rem',
                      borderRadius: '10px',
                      border: 'none',
                      background: confirmButtonBg,
                      color: '#ffffff',
                      fontWeight: 600,
                      fontSize: '0.92rem',
                      cursor: 'pointer',
                      boxShadow:
                        variant === 'danger'
                          ? '0 4px 12px rgba(239, 68, 68, 0.25)'
                          : '0 4px 12px rgba(59, 130, 246, 0.2)',
                    }}
                  >
                    {dialog.confirmText || 'យល់ព្រម'}
                  </button>
                </div>
              </div>
            </div>,
            document.body
          )}
      </ConfirmWithReasonContext.Provider>
    </ConfirmContext.Provider>
  );
}

"use client";
import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AppIcon } from '@/components/AppIcons';
import { usePortalMenuPosition } from '@/utils/usePortalMenuPosition';
import {
  CUSTOM_COLUMN_COLORS,
  CUSTOM_COLUMN_TYPE_META,
  CustomColumnType,
  CustomTrackingColumn,
  TRACKING_BUILTIN_COLUMNS,
  WEEK_META,
  WeekKey,
  isColumnHiddenForTab,
} from './trackingModel';

const SELECT_OPTION_PRESETS: { label: string; options: string[] }[] = [
  { label: 'ល្អណាស់ / ល្អ / មធ្យម / កែលម្អ', options: ['ល្អណាស់', 'ល្អ', 'មធ្យម', 'ត្រូវកែលម្អ'] },
  { label: 'បានធ្វើ / កំពុងធ្វើ / មិនទាន់', options: ['បានធ្វើ', 'កំពុងធ្វើ', 'មិនទាន់'] },
  { label: 'មាន / គ្មាន', options: ['មាន', 'គ្មាន'] },
];

export function ColumnVisibilityPopover({
  activeTabKey,
  activeTabLabel,
  hiddenColumnsByTab,
  customColumns,
  onToggleColumn,
  onApplyPreset,
  onOpenAddModal,
  onEditCustomColumn,
  onDeleteCustomColumn,
  onMoveCustomColumn,
}: {
  activeTabKey: string;
  activeTabLabel: string;
  hiddenColumnsByTab: Record<string, string[]>;
  customColumns: CustomTrackingColumn[];
  onToggleColumn: (colId: string, scope: 'thisTab' | 'allTabs') => void;
  onApplyPreset: (preset: 'showAll' | 'compact', scope: 'thisTab' | 'allTabs') => void;
  onOpenAddModal: () => void;
  onEditCustomColumn: (col: CustomTrackingColumn) => void;
  onDeleteCustomColumn: (colId: string) => void;
  onMoveCustomColumn: (colId: string, dir: -1 | 1) => void;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [applyScope, setApplyScope] = useState<'thisTab' | 'allTabs'>('thisTab');

  const { triggerRef, containerRef, menuRef, menuStyle, maxListHeight } =
    usePortalMenuPosition({
      isOpen,
      onClose: () => setIsOpen(false),
      minWidth: 325,
      maxPreferredHeight: 490,
      preferAlignRight: true,
    });

  const allColIds = [
    ...TRACKING_BUILTIN_COLUMNS.map((c) => c.id),
    ...customColumns.map((c) => c.id),
  ];
  const hiddenCount = allColIds.filter((id) =>
    isColumnHiddenForTab(hiddenColumnsByTab, activeTabKey, id)
  ).length;

  const getTypeBadge = (type: CustomColumnType) =>
    CUSTOM_COLUMN_TYPE_META.find((m) => m.type === type)?.badge || type;

  const menuNode = isOpen && (
    <div
      ref={menuRef}
      onClick={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
      style={{
        ...menuStyle,
        background: 'var(--modal-bg, var(--main-bg))',
        border: '1px solid var(--border-color)',
        borderRadius: '13px',
        boxShadow: '0 14px 36px rgba(0, 0, 0, 0.28)',
        maxHeight: `${maxListHeight}px`,
        padding: '0.75rem',
        display: 'flex',
        flexDirection: 'column',
        gap: '0.55rem',
        animation: 'fadeIn 0.14s ease-out',
      }}
    >
      {/* Title & Close */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.5rem',
          paddingBottom: '0.45rem',
          borderBottom: '1px solid var(--border-color)',
        }}
      >
        <div>
          <div style={{ fontWeight: 800, fontSize: '0.86rem', color: 'var(--text-primary)' }}>
            បង្ហាញ / លាក់ Column
          </div>
          <div style={{ fontSize: '0.71rem', color: 'var(--text-secondary)' }}>
            រក្សាទុក Auto តាមសប្តាហ៍ និងខែនីមួយៗ
          </div>
        </div>
        <button
          type="button"
          onClick={onOpenAddModal}
          style={{
            padding: '0.28rem 0.58rem',
            borderRadius: '8px',
            border: 'none',
            background: 'linear-gradient(135deg, #0d9488, #0284c7)',
            color: '#ffffff',
            fontWeight: 700,
            fontSize: '0.74rem',
            cursor: 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.25rem',
            whiteSpace: 'nowrap',
          }}
        >
          <AppIcon name="plus" size={12} strokeWidth={2.8} />
          <span>បន្ថែមថ្មី</span>
        </button>
      </div>

      {/* Scope Switcher */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: '0.3rem',
          padding: '0.22rem',
          borderRadius: '9px',
          background: 'var(--bg-secondary)',
          border: '1px solid var(--border-color)',
        }}
      >
        <button
          type="button"
          onClick={() => setApplyScope('thisTab')}
          style={{
            padding: '0.26rem 0.4rem',
            borderRadius: '7px',
            border: 'none',
            background: applyScope === 'thisTab' ? '#0d9488' : 'transparent',
            color: applyScope === 'thisTab' ? '#ffffff' : 'var(--text-secondary)',
            fontWeight: 700,
            fontSize: '0.72rem',
            cursor: 'pointer',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          តែ {activeTabLabel}
        </button>
        <button
          type="button"
          onClick={() => setApplyScope('allTabs')}
          style={{
            padding: '0.26rem 0.4rem',
            borderRadius: '7px',
            border: 'none',
            background: applyScope === 'allTabs' ? '#0d9488' : 'transparent',
            color: applyScope === 'allTabs' ? '#ffffff' : 'var(--text-secondary)',
            fontWeight: 700,
            fontSize: '0.72rem',
            cursor: 'pointer',
            whiteSpace: 'nowrap',
          }}
        >
          គ្រប់សប្តាហ៍ក្នុងខែ
        </button>
      </div>

      {/* Quick Presets */}
      <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
        <button
          type="button"
          onClick={() => onApplyPreset('showAll', applyScope)}
          style={{
            flex: 1,
            padding: '0.24rem 0.5rem',
            borderRadius: '7px',
            border: '1px solid rgba(16, 185, 129, 0.35)',
            background: 'rgba(16, 185, 129, 0.1)',
            color: '#059669',
            fontWeight: 700,
            fontSize: '0.73rem',
            cursor: 'pointer',
          }}
        >
          បង្ហាញទាំងអស់
        </button>
        <button
          type="button"
          onClick={() => onApplyPreset('compact', applyScope)}
          style={{
            flex: 1,
            padding: '0.24rem 0.5rem',
            borderRadius: '7px',
            border: '1px solid rgba(59, 130, 246, 0.35)',
            background: 'rgba(59, 130, 246, 0.1)',
            color: '#2563eb',
            fontWeight: 700,
            fontSize: '0.73rem',
            cursor: 'pointer',
          }}
        >
          ទម្រង់សង្ខេប
        </button>
      </div>

      {/* Scrollable Checklist */}
      <div
        style={{
          overflowY: 'auto',
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          gap: '0.28rem',
          paddingRight: '2px',
        }}
      >
        <div style={{ fontSize: '0.7rem', fontWeight: 800, color: 'var(--text-secondary)', marginTop: '0.1rem' }}>
          Column មូលដ្ឋាន
        </div>
        {TRACKING_BUILTIN_COLUMNS.map((col) => {
          const visible = !isColumnHiddenForTab(hiddenColumnsByTab, activeTabKey, col.id);
          return (
            <label
              key={col.id}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
                padding: '0.34rem 0.5rem',
                borderRadius: '8px',
                background: visible ? 'rgba(13, 148, 136, 0.06)' : 'transparent',
                cursor: 'pointer',
                fontSize: '0.8rem',
                fontWeight: visible ? 700 : 500,
                color: visible ? 'var(--text-primary)' : 'var(--text-secondary)',
              }}
            >
              <input
                type="checkbox"
                checked={visible}
                onChange={() => onToggleColumn(col.id, applyScope)}
                style={{ accentColor: '#0d9488', width: '15px', height: '15px', cursor: 'pointer' }}
              />
              <span style={{ flex: 1 }}>{col.label}</span>
            </label>
          );
        })}

        {customColumns.length > 0 && (
          <>
            <div
              style={{
                fontSize: '0.7rem',
                fontWeight: 800,
                color: 'var(--text-secondary)',
                marginTop: '0.45rem',
                paddingTop: '0.4rem',
                borderTop: '1px dashed var(--border-color)',
              }}
            >
              Column បន្ថែមដោយខ្លួនឯង ({customColumns.length})
            </div>
            {customColumns.map((col, idx) => {
              const visible = !isColumnHiddenForTab(hiddenColumnsByTab, activeTabKey, col.id);
              const accent = col.color || '#0d9488';
              return (
                <div
                  key={col.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                    padding: '0.32rem 0.45rem',
                    borderRadius: '8px',
                    background: visible ? `color-mix(in srgb, ${accent} 8%, transparent)` : 'transparent',
                    border: '1px solid var(--border-color)',
                  }}
                >
                  <label
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.45rem',
                      flex: 1,
                      minWidth: 0,
                      cursor: 'pointer',
                      fontSize: '0.79rem',
                      fontWeight: 700,
                      color: visible ? 'var(--text-primary)' : 'var(--text-secondary)',
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={visible}
                      onChange={() => onToggleColumn(col.id, applyScope)}
                      style={{ accentColor: accent, width: '15px', height: '15px', cursor: 'pointer' }}
                    />
                    <span
                      style={{
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {col.label}
                    </span>
                  </label>

                  <span
                    style={{
                      padding: '0.08rem 0.35rem',
                      borderRadius: '999px',
                      fontSize: '0.65rem',
                      fontWeight: 800,
                      background: `color-mix(in srgb, ${accent} 16%, transparent)`,
                      color: accent,
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {getTypeBadge(col.type)}
                  </span>

                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => onMoveCustomColumn(col.id, -1)}
                    title="រំកិលឡើង"
                    style={{
                      width: '20px',
                      height: '20px',
                      padding: 0,
                      borderRadius: '5px',
                      border: '1px solid var(--border-color)',
                      background: 'var(--main-bg)',
                      color: 'var(--text-secondary)',
                      opacity: idx === 0 ? 0.35 : 1,
                      cursor: idx === 0 ? 'default' : 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <AppIcon name="arrow-up" size={11} />
                  </button>

                  <button
                    type="button"
                    disabled={idx === customColumns.length - 1}
                    onClick={() => onMoveCustomColumn(col.id, 1)}
                    title="រំកិលចុះ"
                    style={{
                      width: '20px',
                      height: '20px',
                      padding: 0,
                      borderRadius: '5px',
                      border: '1px solid var(--border-color)',
                      background: 'var(--main-bg)',
                      color: 'var(--text-secondary)',
                      opacity: idx === customColumns.length - 1 ? 0.35 : 1,
                      cursor: idx === customColumns.length - 1 ? 'default' : 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <AppIcon name="arrow-down" size={11} />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setIsOpen(false);
                      onEditCustomColumn(col);
                    }}
                    title="កែប្រែ Column"
                    style={{
                      width: '22px',
                      height: '22px',
                      padding: 0,
                      borderRadius: '5px',
                      border: '1px solid var(--border-color)',
                      background: 'var(--main-bg)',
                      color: '#2563eb',
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <AppIcon name="edit" size={11} />
                  </button>

                  <button
                    type="button"
                    onClick={() => onDeleteCustomColumn(col.id)}
                    title="លុប Column"
                    style={{
                      width: '22px',
                      height: '22px',
                      padding: 0,
                      borderRadius: '5px',
                      border: '1px solid rgba(239, 68, 68, 0.3)',
                      background: 'rgba(239, 68, 68, 0.08)',
                      color: '#ef4444',
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <AppIcon name="trash" size={11} />
                  </button>
                </div>
              );
            })}
          </>
        )}
      </div>
    </div>
  );

  return (
    <div style={{ position: 'relative' }} ref={containerRef}>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setIsOpen((v) => !v)}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '0.38rem',
          padding: '0.4rem 0.75rem',
          borderRadius: '8px',
          border:
            hiddenCount > 0 || customColumns.length > 0
              ? '1px solid rgba(13, 148, 136, 0.45)'
              : '1px solid var(--border-color)',
          background:
            hiddenCount > 0
              ? 'rgba(13, 148, 136, 0.1)'
              : 'var(--modal-bg)',
          color: hiddenCount > 0 ? '#0d9488' : 'var(--text-primary)',
          fontWeight: 700,
          fontSize: '0.78rem',
          cursor: 'pointer',
          whiteSpace: 'nowrap',
        }}
        title="បង្ហាញ ឬ លាក់ជួរឈរ (Columns)"
      >
        <AppIcon name="sliders" size={14} />
        <span>បង្ហាញ/លាក់ Column</span>
        {hiddenCount > 0 && (
          <span
            style={{
              padding: '0.04rem 0.38rem',
              borderRadius: '999px',
              background: '#0d9488',
              color: '#ffffff',
              fontSize: '0.68rem',
              fontWeight: 800,
            }}
          >
            លាក់ {hiddenCount}
          </span>
        )}
        <AppIcon name="chevron-down" size={13} />
      </button>

      {typeof document !== 'undefined' && menuNode ? createPortal(menuNode, document.body) : null}
    </div>
  );
}

export function CustomColumnEditorModal({
  isOpen,
  editingColumn,
  currentWeekKey,
  onClose,
  onSave,
  onDelete,
}: {
  isOpen: boolean;
  editingColumn: CustomTrackingColumn | null;
  currentWeekKey: WeekKey;
  onClose: () => void;
  onSave: (column: CustomTrackingColumn, saveToTemplate: boolean) => void;
  onDelete?: (colId: string) => void;
}) {
  const [label, setLabel] = useState('');
  const [type, setType] = useState<CustomColumnType>('checkbox');
  const [unit, setUnit] = useState('');
  const [optionsText, setOptionsText] = useState('ល្អណាស់, ល្អ, មធ្យម, ត្រូវកែលម្អ');
  const [color, setColor] = useState('#0d9488');
  const [weekMode, setWeekMode] = useState<'all' | 'currentOnly' | 'custom'>('all');
  const [selectedWeeks, setSelectedWeeks] = useState<WeekKey[]>(['w1', 'w2', 'w3', 'w4', 'w5']);
  const [requiredForCompletion, setRequiredForCompletion] = useState(false);
  const [saveToTemplate, setSaveToTemplate] = useState(true);

  useEffect(() => {
    if (!isOpen) return;
    if (editingColumn) {
      setLabel(editingColumn.label);
      setType(editingColumn.type);
      setUnit(editingColumn.unit || '');
      setOptionsText(
        editingColumn.options && editingColumn.options.length > 0
          ? editingColumn.options.join(', ')
          : 'ល្អណាស់, ល្អ, មធ្យម, ត្រូវកែលម្អ'
      );
      setColor(editingColumn.color || '#0d9488');
      if (!editingColumn.weeks || editingColumn.weeks.length === 0) {
        setWeekMode('all');
        setSelectedWeeks(['w1', 'w2', 'w3', 'w4', 'w5']);
      } else {
        setWeekMode('custom');
        setSelectedWeeks(editingColumn.weeks);
      }
      setRequiredForCompletion(Boolean(editingColumn.requiredForCompletion));
      setSaveToTemplate(true);
    } else {
      setLabel('');
      setType('checkbox');
      setUnit('');
      setOptionsText('ល្អណាស់, ល្អ, មធ្យម, ត្រូវកែលម្អ');
      setColor('#0d9488');
      setWeekMode('all');
      setSelectedWeeks(['w1', 'w2', 'w3', 'w4', 'w5']);
      setRequiredForCompletion(false);
      setSaveToTemplate(true);
    }
  }, [isOpen, editingColumn, currentWeekKey]);

  if (!isOpen || typeof document === 'undefined') return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanLabel = label.trim();
    if (!cleanLabel) return;

    let resolvedWeeks: WeekKey[] | undefined;
    if (weekMode === 'currentOnly') {
      resolvedWeeks = [currentWeekKey];
    } else if (weekMode === 'custom' && selectedWeeks.length > 0 && selectedWeeks.length < 5) {
      resolvedWeeks = selectedWeeks;
    }

    const parsedOptions =
      type === 'select'
        ? Array.from(
            new Set(
              optionsText
                .split(/[\n,]+/)
                .map((s) => s.trim())
                .filter(Boolean)
            )
          )
        : undefined;

    const col: CustomTrackingColumn = {
      id:
        editingColumn?.id ||
        `col_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      label: cleanLabel,
      type,
      color,
      requiredForCompletion,
      createdAt: editingColumn?.createdAt || new Date().toISOString(),
      ...(type === 'number' && unit.trim() ? { unit: unit.trim() } : {}),
      ...(type === 'select' && parsedOptions && parsedOptions.length > 0
        ? { options: parsedOptions }
        : {}),
      ...(resolvedWeeks ? { weeks: resolvedWeeks } : {}),
    };

    onSave(col, saveToTemplate);
    onClose();
  };

  return createPortal(
    <div
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 999995,
        background: 'rgba(15, 23, 42, 0.55)',
        backdropFilter: 'blur(4px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '1rem',
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: '520px',
          maxHeight: '90vh',
          overflowY: 'auto',
          background: 'var(--modal-bg, #ffffff)',
          border: '1px solid var(--border-color)',
          borderRadius: '16px',
          boxShadow: '0 24px 48px rgba(0, 0, 0, 0.35)',
          padding: '1.2rem 1.3rem',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.9rem',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
          <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800, color: 'var(--text-primary)' }}>
            {editingColumn ? 'កែប្រែ Column ផ្ទាល់ខ្លួន' : 'បន្ថែម Column ថ្មីក្នុងតារាងតាមដាន'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            style={{
              width: '30px',
              height: '30px',
              borderRadius: '8px',
              border: '1px solid var(--border-color)',
              background: 'var(--main-bg)',
              color: 'var(--text-secondary)',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <AppIcon name="x" size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          {/* Column Label */}
          <div>
            <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '0.32rem' }}>
              ឈ្មោះ Column *
            </label>
            <input
              type="text"
              required
              autoFocus
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="ឧ. ពិនិត្យសៀវភៅសិស្ស, អនាម័យថ្នាក់, រៀបចំសម្ភារៈ..."
              style={{
                width: '100%',
                padding: '0.52rem 0.75rem',
                borderRadius: '9px',
                border: '1px solid var(--border-color)',
                background: 'var(--main-bg)',
                color: 'var(--text-primary)',
                fontSize: '0.86rem',
                outline: 'none',
              }}
            />
          </div>

          {/* Column Type Selector */}
          <div>
            <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '0.35rem' }}>
              ប្រភេទទិន្នន័យ (Type)
            </label>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(135px, 1fr))',
                gap: '0.4rem',
              }}
            >
              {CUSTOM_COLUMN_TYPE_META.map((meta) => {
                const selected = type === meta.type;
                return (
                  <button
                    key={meta.type}
                    type="button"
                    onClick={() => setType(meta.type)}
                    style={{
                      padding: '0.48rem 0.58rem',
                      borderRadius: '9px',
                      border: selected ? `1.5px solid ${color}` : '1px solid var(--border-color)',
                      background: selected ? `color-mix(in srgb, ${color} 12%, transparent)` : 'var(--main-bg)',
                      textAlign: 'left',
                      cursor: 'pointer',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '2px',
                    }}
                  >
                    <span style={{ fontWeight: 800, fontSize: '0.78rem', color: selected ? color : 'var(--text-primary)' }}>
                      {meta.label}
                    </span>
                    <span style={{ fontSize: '0.68rem', color: 'var(--text-secondary)' }}>
                      {meta.desc}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Conditional: Unit for Number */}
          {type === 'number' && (
            <div>
              <label style={{ display: 'block', fontSize: '0.79rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '0.3rem' }}>
                ឯកតា (បើមាន — ឧ. ដង, ពិន្ទុ, ម៉ោង, ថ្នាក់)
              </label>
              <input
                type="text"
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                placeholder="ឧ. ដង ឬ ពិន្ទុ"
                style={{
                  width: '100%',
                  padding: '0.46rem 0.72rem',
                  borderRadius: '8px',
                  border: '1px solid var(--border-color)',
                  background: 'var(--main-bg)',
                  color: 'var(--text-primary)',
                  fontSize: '0.84rem',
                  outline: 'none',
                }}
              />
            </div>
          )}

          {/* Conditional: Options for Select */}
          {type === 'select' && (
            <div>
              <label style={{ display: 'block', fontSize: '0.79rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '0.3rem' }}>
                ជម្រើសក្នុងប្រអប់ Dropdown (បំបែកដោយក្បៀស ,)
              </label>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem', marginBottom: '0.4rem' }}>
                {SELECT_OPTION_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => setOptionsText(preset.options.join(', '))}
                    style={{
                      padding: '0.18rem 0.5rem',
                      borderRadius: '999px',
                      border: '1px solid var(--border-color)',
                      background: 'var(--main-bg)',
                      color: 'var(--text-secondary)',
                      fontSize: '0.71rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
              <textarea
                rows={2}
                value={optionsText}
                onChange={(e) => setOptionsText(e.target.value)}
                placeholder="ល្អណាស់, ល្អ, មធ្យម, ត្រូវកែលម្អ"
                style={{
                  width: '100%',
                  padding: '0.46rem 0.7rem',
                  borderRadius: '8px',
                  border: '1px solid var(--border-color)',
                  background: 'var(--main-bg)',
                  color: 'var(--text-primary)',
                  fontSize: '0.82rem',
                  outline: 'none',
                  resize: 'vertical',
                }}
              />
            </div>
          )}

          {/* Color Accent Picker */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
            <span style={{ fontSize: '0.79rem', fontWeight: 700, color: 'var(--text-primary)' }}>
              ពណ៌សម្គាល់ Column៖
            </span>
            <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
              {CUSTOM_COLUMN_COLORS.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setColor(hex)}
                  style={{
                    width: '22px',
                    height: '22px',
                    borderRadius: '999px',
                    border: color === hex ? '2.5px solid var(--text-primary)' : '2px solid transparent',
                    background: hex,
                    cursor: 'pointer',
                    padding: 0,
                    transform: color === hex ? 'scale(1.12)' : 'scale(1)',
                  }}
                />
              ))}
            </div>
          </div>

          {/* Week Applicability */}
          <div>
            <label style={{ display: 'block', fontSize: '0.79rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '0.32rem' }}>
              បង្ហាញនៅសប្តាហ៍ណាខ្លះ?
            </label>
            <div style={{ display: 'flex', gap: '0.38rem', flexWrap: 'wrap' }}>
              {[
                { key: 'all', text: 'គ្រប់សប្តាហ៍ (ទាំងអស់)' },
                { key: 'currentOnly', text: `តែ ${WEEK_META.find((w) => w.key === currentWeekKey)?.label}` },
                { key: 'custom', text: 'ជ្រើសសប្តាហ៍' },
              ].map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setWeekMode(opt.key as any)}
                  style={{
                    padding: '0.32rem 0.65rem',
                    borderRadius: '8px',
                    border: weekMode === opt.key ? `1px solid ${color}` : '1px solid var(--border-color)',
                    background: weekMode === opt.key ? `color-mix(in srgb, ${color} 14%, transparent)` : 'var(--main-bg)',
                    color: weekMode === opt.key ? color : 'var(--text-secondary)',
                    fontWeight: 700,
                    fontSize: '0.75rem',
                    cursor: 'pointer',
                  }}
                >
                  {opt.text}
                </button>
              ))}
            </div>

            {weekMode === 'custom' && (
              <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap', marginTop: '0.45rem' }}>
                {WEEK_META.map((w) => {
                  const checked = selectedWeeks.includes(w.key);
                  return (
                    <label
                      key={w.key}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.3rem',
                        padding: '0.26rem 0.55rem',
                        borderRadius: '7px',
                        border: checked ? `1px solid ${color}` : '1px solid var(--border-color)',
                        background: checked ? `color-mix(in srgb, ${color} 10%, transparent)` : 'var(--main-bg)',
                        fontSize: '0.74rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setSelectedWeeks((prev) => Array.from(new Set([...prev, w.key])));
                          } else {
                            setSelectedWeeks((prev) => prev.filter((k) => k !== w.key));
                          }
                        }}
                        style={{ accentColor: color }}
                      />
                      {w.label}
                    </label>
                  );
                })}
              </div>
            )}
          </div>

          {/* Options */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', padding: '0.55rem 0.7rem', borderRadius: '10px', background: 'var(--main-bg)', border: '1px solid var(--border-color)' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-primary)', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={requiredForCompletion}
                onChange={(e) => setRequiredForCompletion(e.target.checked)}
                style={{ accentColor: color }}
              />
              គណនាចូលក្នុង「ស្ថានភាព / អត្រាសម្រេច (%)」ប្រចាំសប្តាហ៍ និងខែ
            </label>

            <label style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-primary)', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={saveToTemplate}
                onChange={(e) => setSaveToTemplate(e.target.checked)}
                style={{ accentColor: color }}
              />
              រក្សាទុកជាគំរូ auto សម្រាប់ខែក្រោយៗទៀតផង
            </label>
          </div>

          {/* Actions */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', marginTop: '0.2rem' }}>
            {editingColumn && onDelete ? (
              <button
                type="button"
                onClick={() => {
                  onDelete(editingColumn.id);
                  onClose();
                }}
                style={{
                  padding: '0.48rem 0.85rem',
                  borderRadius: '9px',
                  border: '1px solid rgba(239, 68, 68, 0.35)',
                  background: 'rgba(239, 68, 68, 0.1)',
                  color: '#dc2626',
                  fontWeight: 700,
                  fontSize: '0.82rem',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.35rem',
                }}
              >
                <AppIcon name="trash" size={14} />
                <span>លុប Column</span>
              </button>
            ) : (
              <span />
            )}

            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <button
                type="button"
                onClick={onClose}
                style={{
                  padding: '0.5rem 0.95rem',
                  borderRadius: '9px',
                  border: '1px solid var(--border-color)',
                  background: 'var(--main-bg)',
                  color: 'var(--text-secondary)',
                  fontWeight: 700,
                  fontSize: '0.83rem',
                  cursor: 'pointer',
                }}
              >
                បោះបង់
              </button>
              <button
                type="submit"
                style={{
                  padding: '0.5rem 1.15rem',
                  borderRadius: '9px',
                  border: 'none',
                  background: `linear-gradient(135deg, ${color}, #0284c7)`,
                  color: '#ffffff',
                  fontWeight: 800,
                  fontSize: '0.83rem',
                  cursor: 'pointer',
                }}
              >
                {editingColumn ? 'រក្សាទុកការកែប្រែ' : '+ បង្កើត Column'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}

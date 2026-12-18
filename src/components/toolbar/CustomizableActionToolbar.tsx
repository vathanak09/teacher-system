"use client";

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { AppIcon } from '@/components/AppIcons';
import { usePortalMenuPosition } from '@/utils/usePortalMenuPosition';
import {
  createDefaultToolbarLayout,
  type ActionToolbarLayoutConfig,
  type ToolbarFolderDef,
} from '@/utils/actionToolbarLayout';
import {
  readCachedToolbarLayout,
  saveToolbarLayout,
  subscribeToolbarLayout,
} from '@/services/db/toolbarLayoutService';
import ToolbarCustomizeModal from './ToolbarCustomizeModal';

export interface ActionToolbarItem {
  id: string;
  label: string;
  icon?: React.ReactNode;
  accentColor?: string;
  badgeText?: string;
  hidden?: boolean;
  /** Keep folder dropdown open when clicking items that open their own anchored popover/menu */
  hasNestedDropdown?: boolean;
  renderButton: (opts: { inFolder: boolean }) => React.ReactNode;
}

export interface CustomizableActionToolbarProps {
  toolbarKey: string;
  title?: string;
  items: ActionToolbarItem[];
  isAdmin: boolean;
  className?: string;
  style?: React.CSSProperties;
  leadingContent?: React.ReactNode;
  trailingContent?: React.ReactNode;
}

interface ToolbarFolderPillProps {
  folder: ToolbarFolderDef;
  visibleItems: ActionToolbarItem[];
  isOpen: boolean;
  onToggle: () => void;
  onClose: () => void;
}

function ToolbarFolderPill({
  folder,
  visibleItems,
  isOpen,
  onToggle,
  onClose,
}: ToolbarFolderPillProps) {
  const { containerRef, triggerRef, menuRef, menuStyle, maxListHeight } =
    usePortalMenuPosition({
      isOpen,
      onClose,
      minWidth: 250,
      maxPreferredHeight: 420,
      zIndex: 999850,
      ignoreOutsideSelector: '[data-toolbar-nested-portal="true"]',
    });

  return (
    <div ref={containerRef} style={{ position: 'relative', display: 'inline-flex' }}>
      <button
        ref={triggerRef}
        type="button"
        onClick={onToggle}
        className={`toolbar-folder-pill ${isOpen ? 'is-open' : ''}`}
        style={{
          ['--toolbar-folder-color' as string]: folder.color,
        }}
        title={`បើក Folder "${folder.name}" (${visibleItems.length} ប៊ូតុង)`}
      >
        <span className="toolbar-folder-icon" style={{ color: folder.color }}>
          <AppIcon name="folder" size={15} />
        </span>
        <span>{folder.name}</span>
        <span className="toolbar-folder-count">{visibleItems.length}</span>
        <AppIcon
          name="chevron-down"
          size={13}
          style={{
            transform: isOpen ? 'rotate(180deg)' : 'none',
            transition: 'transform 0.16s ease',
          }}
        />
      </button>

      {isOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={menuRef}
            onClick={(e) => e.stopPropagation()}
            className="toolbar-folder-dropdown"
            style={{
              ...menuStyle,
              maxHeight: `${maxListHeight}px`,
            }}
          >
            <div className="toolbar-folder-dropdown-header">
              <span style={{ color: folder.color, display: 'inline-flex' }}>
                <AppIcon name="folder" size={14} />
              </span>
              <strong>{folder.name}</strong>
              <span style={{ marginLeft: 'auto', fontSize: '0.72rem', opacity: 0.72 }}>
                {visibleItems.length} ប៊ូតុង
              </span>
            </div>

            <div className="toolbar-folder-btn-list">
              {visibleItems.map((it) => (
                <div
                  key={it.id}
                  className="toolbar-folder-btn-item"
                  onClick={() => {
                    if (!it.hasNestedDropdown) {
                      setTimeout(onClose, 0);
                    }
                  }}
                >
                  {it.renderButton({ inFolder: true })}
                </div>
              ))}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}

export default function CustomizableActionToolbar({
  toolbarKey,
  title,
  items,
  isAdmin,
  className,
  style,
  leadingContent,
  trailingContent,
}: CustomizableActionToolbarProps) {
  const knownIds = useMemo(() => items.map((i) => i.id), [items]);
  const knownKey = knownIds.join('|');

  const [config, setConfig] = useState<ActionToolbarLayoutConfig>(() =>
    createDefaultToolbarLayout(knownIds)
  );
  const [openFolderId, setOpenFolderId] = useState<string | null>(null);
  const [isCustomizeOpen, setIsCustomizeOpen] = useState(false);
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');

  // Hydrate cached layout & subscribe to Firestore updates after mount (avoids SSR hydration mismatch)
  useEffect(() => {
    let cancelled = false;
    const ids = knownKey ? knownKey.split('|') : [];

    queueMicrotask(() => {
      if (cancelled) return;
      setConfig(readCachedToolbarLayout(toolbarKey, ids));
    });

    const unsub = subscribeToolbarLayout(toolbarKey, ids, (nextConfig) => {
      if (!cancelled) {
        setConfig(nextConfig);
      }
    });

    return () => {
      cancelled = true;
      unsub();
    };
  }, [toolbarKey, knownKey]);

  const itemMap = useMemo(() => {
    const map = new Map<string, ActionToolbarItem>();
    items.forEach((it) => map.set(it.id, it));
    return map;
  }, [items]);

  const handleCloseFolder = useCallback(() => {
    setOpenFolderId(null);
  }, []);

  const handleUpdateConfig = (next: ActionToolbarLayoutConfig) => {
    setConfig(next);
    setSaveState('saving');
    saveToolbarLayout(toolbarKey, next)
      .then(() => {
        setSaveState('saved');
        setTimeout(() => setSaveState((prev) => (prev === 'saved' ? 'idle' : prev)), 2500);
      })
      .catch(() => {
        setSaveState('error');
      });
  };

  const handleResetDefault = () => {
    const def = createDefaultToolbarLayout(knownIds);
    setConfig(def);
    setSaveState('saving');
    saveToolbarLayout(toolbarKey, def)
      .then(() => {
        setSaveState('saved');
        setTimeout(() => setSaveState((prev) => (prev === 'saved' ? 'idle' : prev)), 2500);
      })
      .catch(() => {
        setSaveState('error');
      });
  };

  return (
    <div
      className={className}
      style={{
        display: 'flex',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: '0.55rem',
        ...style,
      }}
    >
      {leadingContent}

      {config.barNodes.map((node) => {
        if (node.type === 'item') {
          const item = itemMap.get(node.id);
          if (!item || item.hidden) return null;
          return <React.Fragment key={item.id}>{item.renderButton({ inFolder: false })}</React.Fragment>;
        }

        const folder = config.folders[node.folderId];
        if (!folder) return null;
        const visibleFolderItems = folder.itemIds
          .map((id) => itemMap.get(id))
          .filter((it): it is ActionToolbarItem => Boolean(it && !it.hidden));

        if (visibleFolderItems.length === 0) return null;

        return (
          <ToolbarFolderPill
            key={`folder_${folder.id}`}
            folder={folder}
            visibleItems={visibleFolderItems}
            isOpen={openFolderId === folder.id}
            onToggle={() =>
              setOpenFolderId((prev) => (prev === folder.id ? null : folder.id))
            }
            onClose={handleCloseFolder}
          />
        );
      })}

      {trailingContent}

      {isAdmin && (
        <button
          type="button"
          onClick={() => {
            setOpenFolderId(null);
            setIsCustomizeOpen(true);
          }}
          className="toolbar-customize-trigger"
          title="រៀបចំលំដាប់ប៊ូតុង និងបង្កើត Folder (Admin)"
        >
          <AppIcon name="sliders" size={14} />
          <span className="toolbar-customize-label">រៀបចំប៊ូតុង</span>
        </button>
      )}

      {/* Admin Organizer Modal */}
      {isAdmin && (
        <ToolbarCustomizeModal
          isOpen={isCustomizeOpen}
          onClose={() => setIsCustomizeOpen(false)}
          title={title}
          config={config}
          descriptors={items.map((it) => ({
            id: it.id,
            label: it.label,
            icon: it.icon,
            accentColor: it.accentColor,
            badgeText: it.badgeText,
          }))}
          saveState={saveState}
          onChangeConfig={handleUpdateConfig}
          onResetDefault={handleResetDefault}
        />
      )}
    </div>
  );
}

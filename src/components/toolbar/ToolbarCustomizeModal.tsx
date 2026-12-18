"use client";

import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { AppIcon } from '@/components/AppIcons';
import { useConfirm } from '@/components/ConfirmDialog';
import { useBackClose } from '@/utils/useBackClose';
import {
  FOLDER_COLOR_PRESETS,
  createToolbarFolder,
  deleteToolbarFolder,
  getToolbarNodeKey,
  moveToolbarBarNode,
  moveToolbarItemIntoFolder,
  moveToolbarItemOutOfFolder,
  reorderToolbarFolderItem,
  updateToolbarFolder,
  type ActionToolbarLayoutConfig,
  type ToolbarFolderDef,
  type ToolbarNodeKey,
} from '@/utils/actionToolbarLayout';

export interface ToolbarCustomizeDescriptor {
  id: string;
  label: string;
  icon?: React.ReactNode;
  accentColor?: string;
  badgeText?: string;
}

export interface ToolbarCustomizeModalProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  config: ActionToolbarLayoutConfig;
  descriptors: ToolbarCustomizeDescriptor[];
  saveState: 'idle' | 'saving' | 'saved' | 'error';
  onChangeConfig: (next: ActionToolbarLayoutConfig) => void;
  onResetDefault: () => void;
}

export default function ToolbarCustomizeModal({
  isOpen,
  onClose,
  title,
  config,
  descriptors,
  saveState,
  onChangeConfig,
  onResetDefault,
}: ToolbarCustomizeModalProps) {
  const confirmDialog = useConfirm();
  useBackClose(isOpen, onClose, 'toolbar:customize-modal');

  const [newFolderName, setNewFolderName] = useState('');
  const [newFolderColor, setNewFolderColor] = useState<string>(FOLDER_COLOR_PRESETS[0]);
  const [editingFolderId, setEditingFolderId] = useState<string | null>(null);
  const [editFolderName, setEditFolderName] = useState('');
  const [editFolderColor, setEditFolderColor] = useState<string>(FOLDER_COLOR_PRESETS[0]);

  const [dragBarKey, setDragBarKey] = useState<ToolbarNodeKey | null>(null);
  const [dragOverBarKey, setDragOverBarKey] = useState<ToolbarNodeKey | null>(null);
  const [dragFolderItem, setDragFolderItem] = useState<{
    folderId: string;
    itemId: string;
  } | null>(null);

  const itemMap = useMemo(() => {
    const map = new Map<string, ToolbarCustomizeDescriptor>();
    descriptors.forEach((d) => map.set(d.id, d));
    return map;
  }, [descriptors]);

  const foldersList = useMemo<ToolbarFolderDef[]>(() => {
    const list: ToolbarFolderDef[] = [];
    for (const node of config.barNodes) {
      if (node.type === 'folder' && config.folders[node.folderId]) {
        list.push(config.folders[node.folderId]);
      }
    }
    return list;
  }, [config]);

  if (!isOpen || typeof document === 'undefined') return null;

  const handleCreateFolder = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newFolderName.trim();
    if (!clean) return;
    onChangeConfig(createToolbarFolder(config, clean, newFolderColor));
    setNewFolderName('');
  };

  const handleStartEditFolder = (folder: ToolbarFolderDef) => {
    setEditingFolderId(folder.id);
    setEditFolderName(folder.name);
    setEditFolderColor(folder.color);
  };

  const handleSaveEditFolder = (folderId: string) => {
    onChangeConfig(
      updateToolbarFolder(config, folderId, {
        name: editFolderName,
        color: editFolderColor,
      })
    );
    setEditingFolderId(null);
  };

  const handleDeleteFolder = async (folder: ToolbarFolderDef) => {
    const msg =
      folder.itemIds.length > 0
        ? `លុប Folder "${folder.name}"? ប៊ូតុងទាំង ${folder.itemIds.length} ខាងក្នុងនឹងត្រូវដាក់ត្រឡប់ទៅជួរក្រៅវិញ។`
        : `តើអ្នកពិតជាចង់លុប Folder "${folder.name}" មែនទេ?`;
    if (!(await confirmDialog(msg))) return;
    onChangeConfig(deleteToolbarFolder(config, folder.id));
  };

  const handleReset = async () => {
    if (
      await confirmDialog(
        'តើអ្នកចង់កំណត់លំដាប់ប៊ូតុង និង Folder លើជួរនេះទៅលំនាំដើមវិញមែនទេ?'
      )
    ) {
      onResetDefault();
    }
  };

  return createPortal(
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 99995,
        background: 'rgba(15, 23, 42, 0.62)',
        backdropFilter: 'blur(5px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '0.75rem',
      }}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: '720px',
          maxHeight: '90dvh',
          background: 'var(--modal-bg, var(--card-bg))',
          border: '1px solid var(--border-color)',
          borderRadius: '20px',
          boxShadow: '0 24px 60px rgba(0,0,0,0.35)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        }}
      >
        {/* Modal Header */}
        <div
          style={{
            padding: '0.95rem 1.25rem',
            borderBottom: '1px solid var(--border-color)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '0.65rem',
            background: 'var(--panel-bg)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <span
              style={{
                width: '34px',
                height: '34px',
                borderRadius: '10px',
                background: 'rgba(99, 102, 241, 0.14)',
                color: 'var(--primary-color)',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <AppIcon name="sliders" size={17} />
            </span>
            <div>
              <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                រៀបចំប៊ូតុង និង Folder
              </h3>
              <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
                {title || 'កំណត់លំដាប់ និងបង្កើត Folder ទុកប៊ូតុងមិនសូវប្រើ'}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            {saveState === 'saving' && (
              <span style={{ fontSize: '0.76rem', fontWeight: 700, color: '#f59e0b' }}>
                កំពុងរក្សាទុក...
              </span>
            )}
            {saveState === 'saved' && (
              <span style={{ fontSize: '0.76rem', fontWeight: 700, color: '#10b981' }}>
                ✓ បានរក្សាទុកទូទាំងសាលា
              </span>
            )}
            {saveState === 'error' && (
              <span style={{ fontSize: '0.76rem', fontWeight: 700, color: '#ef4444' }}>
                រក្សាទុកក្នុងម៉ាស៊ីនបណ្តោះអាសន្ន
              </span>
            )}

            <button
              type="button"
              onClick={handleReset}
              className="btn"
              style={{
                padding: '0.38rem 0.72rem',
                fontSize: '0.8rem',
                fontWeight: 700,
                borderRadius: '9px',
                border: '1px solid var(--border-color)',
                background: 'var(--card-bg)',
                color: 'var(--text-secondary)',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.3rem',
              }}
              title="កំណត់លំដាប់ និង Folder ទៅលំនាំដើមវិញ"
            >
              <AppIcon name="refresh-cw" size={13} />
              <span>លំនាំដើម</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              style={{
                padding: '0.42rem',
                borderRadius: '9px',
                border: '1px solid var(--border-color)',
                background: 'var(--card-bg)',
                color: 'var(--text-primary)',
                cursor: 'pointer',
                display: 'inline-flex',
              }}
              title="បិទ"
            >
              <AppIcon name="x" size={16} />
            </button>
          </div>
        </div>

        {/* Body */}
        <div
          style={{
            flex: 1,
            overflowY: 'auto',
            padding: '1rem 1.25rem',
            display: 'flex',
            flexDirection: 'column',
            gap: '1rem',
          }}
        >
          {/* Create Folder Box */}
          <form
            onSubmit={handleCreateFolder}
            style={{
              padding: '0.85rem',
              borderRadius: '14px',
              background: 'var(--panel-bg)',
              border: '1px solid var(--border-color)',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.6rem',
            }}
          >
            <div style={{ fontSize: '0.84rem', fontWeight: 800, color: 'var(--text-primary)' }}>
              បង្កើត Folder ថ្មី (សម្រាប់ដាក់ប៊ូតុងមិនសូវប្រើ)
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center' }}>
              <input
                type="text"
                placeholder="ឈ្មោះ Folder ឧ. របាយការណ៍ & ព្រីន..."
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                className="input-field"
                style={{
                  flex: '1 1 200px',
                  padding: '0.48rem 0.75rem',
                  borderRadius: '9px',
                  border: '1px solid var(--border-color)',
                  background: 'var(--main-bg)',
                  color: 'var(--text-primary)',
                  fontSize: '0.86rem',
                }}
              />
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.32rem' }}>
                {FOLDER_COLOR_PRESETS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setNewFolderColor(c)}
                    style={{
                      width: '22px',
                      height: '22px',
                      borderRadius: '50%',
                      background: c,
                      border:
                        newFolderColor === c
                          ? '2.5px solid var(--text-primary)'
                          : '2px solid transparent',
                      cursor: 'pointer',
                      transform: newFolderColor === c ? 'scale(1.12)' : 'none',
                    }}
                    aria-label={`Select color ${c}`}
                  />
                ))}
              </div>
              <button
                type="submit"
                disabled={!newFolderName.trim()}
                className="btn btn-primary"
                style={{
                  padding: '0.48rem 0.95rem',
                  borderRadius: '9px',
                  fontSize: '0.84rem',
                  fontWeight: 700,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.35rem',
                }}
              >
                <AppIcon name="plus" size={14} />
                <span>បង្កើត Folder</span>
              </button>
            </div>
          </form>

          {/* Nodes List (Buttons & Folders on Bar) */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
            <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
              លំដាប់ប៊ូតុង និង Folder លើជួរ (អូសទាញ ឬចុច ↑ ↓ ដើម្បីផ្លាស់ទី)
            </div>

            {config.barNodes.map((node, index) => {
              const nodeKey = getToolbarNodeKey(node);
              const isDropTarget = dragOverBarKey === nodeKey;

              if (node.type === 'item') {
                const desc = itemMap.get(node.id);
                if (!desc) return null;

                return (
                  <div
                    key={nodeKey}
                    draggable
                    onDragStart={() => setDragBarKey(nodeKey)}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragOverBarKey(nodeKey);
                    }}
                    onDragLeave={() => setDragOverBarKey((prev) => (prev === nodeKey ? null : prev))}
                    onDrop={(e) => {
                      e.preventDefault();
                      if (dragBarKey && dragBarKey !== nodeKey) {
                        onChangeConfig(moveToolbarBarNode(config, dragBarKey, nodeKey));
                      } else if (dragFolderItem) {
                        onChangeConfig(
                          moveToolbarItemOutOfFolder(config, dragFolderItem.itemId)
                        );
                      }
                      setDragBarKey(null);
                      setDragOverBarKey(null);
                      setDragFolderItem(null);
                    }}
                    onDragEnd={() => {
                      setDragBarKey(null);
                      setDragOverBarKey(null);
                    }}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      flexWrap: 'wrap',
                      gap: '0.55rem',
                      padding: '0.55rem 0.75rem',
                      borderRadius: '11px',
                      background: 'var(--main-bg)',
                      border: isDropTarget
                        ? '2px dashed var(--primary-color)'
                        : '1px solid var(--border-color)',
                      cursor: 'grab',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', minWidth: 0, flex: 1 }}>
                      <span style={{ color: 'var(--text-secondary)', fontWeight: 800, fontSize: '0.9rem', cursor: 'grab' }}>
                        ☰
                      </span>
                      {desc.icon && (
                        <span style={{ color: desc.accentColor || 'var(--primary-color)', display: 'inline-flex' }}>
                          {desc.icon}
                        </span>
                      )}
                      <span style={{ fontWeight: 700, fontSize: '0.88rem', color: 'var(--text-primary)' }}>
                        {desc.label}
                      </span>
                      {desc.badgeText && (
                        <span
                          style={{
                            fontSize: '0.72rem',
                            padding: '0.1rem 0.45rem',
                            borderRadius: '999px',
                            background: 'var(--panel-bg)',
                            border: '1px solid var(--border-color)',
                            color: 'var(--text-secondary)',
                          }}
                        >
                          {desc.badgeText}
                        </span>
                      )}
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
                      {foldersList.length > 0 && (
                        <select
                          value=""
                          onChange={(e) => {
                            if (e.target.value) {
                              onChangeConfig(
                                moveToolbarItemIntoFolder(config, desc.id, e.target.value)
                              );
                            }
                          }}
                          style={{
                            padding: '0.28rem 0.45rem',
                            borderRadius: '8px',
                            border: '1px solid var(--border-color)',
                            background: 'var(--card-bg)',
                            color: 'var(--text-primary)',
                            fontSize: '0.78rem',
                            cursor: 'pointer',
                          }}
                        >
                          <option value="">📁 ដាក់ចូល Folder...</option>
                          {foldersList.map((f) => (
                            <option key={f.id} value={f.id}>
                              📁 {f.name}
                            </option>
                          ))}
                        </select>
                      )}

                      <button
                        type="button"
                        disabled={index === 0}
                        onClick={() => onChangeConfig(moveToolbarBarNode(config, nodeKey, 'up'))}
                        style={{
                          padding: '0.28rem 0.42rem',
                          borderRadius: '7px',
                          border: '1px solid var(--border-color)',
                          background: 'var(--card-bg)',
                          color: 'var(--text-primary)',
                          cursor: index === 0 ? 'not-allowed' : 'pointer',
                          opacity: index === 0 ? 0.4 : 1,
                        }}
                        title="រំកិលឡើង / ទៅឆ្វេង"
                      >
                        <AppIcon name="arrow-up" size={13} />
                      </button>
                      <button
                        type="button"
                        disabled={index === config.barNodes.length - 1}
                        onClick={() => onChangeConfig(moveToolbarBarNode(config, nodeKey, 'down'))}
                        style={{
                          padding: '0.28rem 0.42rem',
                          borderRadius: '7px',
                          border: '1px solid var(--border-color)',
                          background: 'var(--card-bg)',
                          color: 'var(--text-primary)',
                          cursor: index === config.barNodes.length - 1 ? 'not-allowed' : 'pointer',
                          opacity: index === config.barNodes.length - 1 ? 0.4 : 1,
                        }}
                        title="រំកិលចុះ / ទៅស្តាំ"
                      >
                        <AppIcon name="arrow-down" size={13} />
                      </button>
                    </div>
                  </div>
                );
              }

              // Folder Row Card
              const folder = config.folders[node.folderId];
              if (!folder) return null;
              const isEditingThis = editingFolderId === folder.id;

              return (
                <div
                  key={nodeKey}
                  draggable={!isEditingThis}
                  onDragStart={() => setDragBarKey(nodeKey)}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragOverBarKey(nodeKey);
                  }}
                  onDragLeave={() => setDragOverBarKey((prev) => (prev === nodeKey ? null : prev))}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (dragBarKey && dragBarKey.startsWith('item:')) {
                      const draggedItemId = dragBarKey.slice('item:'.length);
                      onChangeConfig(moveToolbarItemIntoFolder(config, draggedItemId, folder.id));
                    } else if (dragBarKey && dragBarKey !== nodeKey) {
                      onChangeConfig(moveToolbarBarNode(config, dragBarKey, nodeKey));
                    } else if (dragFolderItem && dragFolderItem.folderId !== folder.id) {
                      onChangeConfig(
                        moveToolbarItemIntoFolder(config, dragFolderItem.itemId, folder.id)
                      );
                    }
                    setDragBarKey(null);
                    setDragOverBarKey(null);
                    setDragFolderItem(null);
                  }}
                  onDragEnd={() => {
                    setDragBarKey(null);
                    setDragOverBarKey(null);
                  }}
                  style={{
                    borderRadius: '14px',
                    border: isDropTarget
                      ? `2px dashed ${folder.color}`
                      : `1.5px solid color-mix(in srgb, ${folder.color} 45%, var(--border-color))`,
                    background: `color-mix(in srgb, ${folder.color} 7%, var(--card-bg))`,
                    overflow: 'hidden',
                  }}
                >
                  {/* Folder Header */}
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      flexWrap: 'wrap',
                      gap: '0.5rem',
                      padding: '0.6rem 0.8rem',
                      borderBottom:
                        folder.itemIds.length > 0
                          ? `1px solid color-mix(in srgb, ${folder.color} 25%, var(--border-color))`
                          : 'none',
                    }}
                  >
                    {isEditingThis ? (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap', flex: 1 }}>
                        <input
                          type="text"
                          value={editFolderName}
                          onChange={(e) => setEditFolderName(e.target.value)}
                          style={{
                            padding: '0.32rem 0.6rem',
                            borderRadius: '8px',
                            border: '1px solid var(--border-color)',
                            background: 'var(--main-bg)',
                            color: 'var(--text-primary)',
                            fontSize: '0.85rem',
                            minWidth: '140px',
                          }}
                        />
                        <div style={{ display: 'inline-flex', gap: '0.25rem' }}>
                          {FOLDER_COLOR_PRESETS.map((c) => (
                            <button
                              key={c}
                              type="button"
                              onClick={() => setEditFolderColor(c)}
                              style={{
                                width: '18px',
                                height: '18px',
                                borderRadius: '50%',
                                background: c,
                                border:
                                  editFolderColor === c
                                    ? '2px solid var(--text-primary)'
                                    : '1px solid transparent',
                                cursor: 'pointer',
                              }}
                            />
                          ))}
                        </div>
                        <button
                          type="button"
                          onClick={() => handleSaveEditFolder(folder.id)}
                          className="btn btn-primary"
                          style={{ padding: '0.28rem 0.65rem', fontSize: '0.78rem', borderRadius: '7px' }}
                        >
                          រក្សាទុក
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingFolderId(null)}
                          className="btn"
                          style={{ padding: '0.28rem 0.55rem', fontSize: '0.78rem', borderRadius: '7px' }}
                        >
                          បោះបង់
                        </button>
                      </div>
                    ) : (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flex: 1, cursor: 'grab' }}>
                        <span style={{ color: 'var(--text-secondary)', fontWeight: 800 }}>☰</span>
                        <span style={{ color: folder.color, display: 'inline-flex' }}>
                          <AppIcon name="folder" size={17} />
                        </span>
                        <strong style={{ fontSize: '0.92rem', color: 'var(--text-primary)' }}>
                          {folder.name}
                        </strong>
                        <span
                          style={{
                            fontSize: '0.73rem',
                            fontWeight: 700,
                            padding: '0.1rem 0.45rem',
                            borderRadius: '999px',
                            background: `color-mix(in srgb, ${folder.color} 18%, transparent)`,
                            color: folder.color,
                          }}
                        >
                          {folder.itemIds.length} ប៊ូតុង
                        </span>
                      </div>
                    )}

                    {!isEditingThis && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                        <button
                          type="button"
                          onClick={() => handleStartEditFolder(folder)}
                          style={{
                            padding: '0.28rem 0.42rem',
                            borderRadius: '7px',
                            border: '1px solid var(--border-color)',
                            background: 'var(--main-bg)',
                            color: 'var(--text-primary)',
                            cursor: 'pointer',
                          }}
                          title="កែឈ្មោះ ឬពណ៌ Folder"
                        >
                          <AppIcon name="edit" size={13} />
                        </button>
                        <button
                          type="button"
                          disabled={index === 0}
                          onClick={() => onChangeConfig(moveToolbarBarNode(config, nodeKey, 'up'))}
                          style={{
                            padding: '0.28rem 0.42rem',
                            borderRadius: '7px',
                            border: '1px solid var(--border-color)',
                            background: 'var(--main-bg)',
                            color: 'var(--text-primary)',
                            cursor: index === 0 ? 'not-allowed' : 'pointer',
                            opacity: index === 0 ? 0.4 : 1,
                          }}
                          title="រំកិលឡើង / ទៅឆ្វេង"
                        >
                          <AppIcon name="arrow-up" size={13} />
                        </button>
                        <button
                          type="button"
                          disabled={index === config.barNodes.length - 1}
                          onClick={() => onChangeConfig(moveToolbarBarNode(config, nodeKey, 'down'))}
                          style={{
                            padding: '0.28rem 0.42rem',
                            borderRadius: '7px',
                            border: '1px solid var(--border-color)',
                            background: 'var(--main-bg)',
                            color: 'var(--text-primary)',
                            cursor: index === config.barNodes.length - 1 ? 'not-allowed' : 'pointer',
                            opacity: index === config.barNodes.length - 1 ? 0.4 : 1,
                          }}
                          title="រំកិលចុះ / ទៅស្តាំ"
                        >
                          <AppIcon name="arrow-down" size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteFolder(folder)}
                          style={{
                            padding: '0.28rem 0.42rem',
                            borderRadius: '7px',
                            border: '1px solid rgba(239, 68, 68, 0.35)',
                            background: 'rgba(239, 68, 68, 0.1)',
                            color: '#ef4444',
                            cursor: 'pointer',
                          }}
                          title="លុប Folder (ដកប៊ូតុងមកជួរក្រៅវិញ)"
                        >
                          <AppIcon name="trash" size={13} />
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Items Inside Folder */}
                  <div style={{ padding: '0.55rem 0.8rem', display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                    {folder.itemIds.length === 0 ? (
                      <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', fontStyle: 'italic' }}>
                        ទទេ — អូសប៊ូតុងមកទម្លាក់ទីនេះ ឬជ្រើស &quot;ដាក់ចូល Folder&quot; ខាងលើ។
                      </div>
                    ) : (
                      folder.itemIds.map((itemId, itemIdx) => {
                        const desc = itemMap.get(itemId);
                        if (!desc) return null;
                        return (
                          <div
                            key={itemId}
                            draggable
                            onDragStart={(e) => {
                              e.stopPropagation();
                              setDragFolderItem({ folderId: folder.id, itemId });
                            }}
                            onDragOver={(e) => e.preventDefault()}
                            onDrop={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              if (dragFolderItem && dragFolderItem.folderId === folder.id) {
                                onChangeConfig(
                                  reorderToolbarFolderItem(
                                    config,
                                    folder.id,
                                    dragFolderItem.itemId,
                                    itemId
                                  )
                                );
                              } else if (dragBarKey && dragBarKey.startsWith('item:')) {
                                onChangeConfig(
                                  moveToolbarItemIntoFolder(
                                    config,
                                    dragBarKey.slice('item:'.length),
                                    folder.id
                                  )
                                );
                              }
                              setDragFolderItem(null);
                              setDragBarKey(null);
                            }}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              flexWrap: 'wrap',
                              gap: '0.45rem',
                              padding: '0.42rem 0.65rem',
                              borderRadius: '9px',
                              background: 'var(--main-bg)',
                              border: '1px solid var(--border-color)',
                              cursor: 'grab',
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flex: 1, minWidth: 0 }}>
                              <span style={{ color: 'var(--text-secondary)', fontSize: '0.82rem' }}>☰</span>
                              {desc.icon && (
                                <span style={{ color: desc.accentColor || 'var(--primary-color)', display: 'inline-flex' }}>
                                  {desc.icon}
                                </span>
                              )}
                              <span style={{ fontWeight: 600, fontSize: '0.84rem', color: 'var(--text-primary)' }}>
                                {desc.label}
                              </span>
                            </div>

                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.28rem' }}>
                              <button
                                type="button"
                                disabled={itemIdx === 0}
                                onClick={() =>
                                  onChangeConfig(
                                    reorderToolbarFolderItem(config, folder.id, itemId, 'up')
                                  )
                                }
                                style={{
                                  padding: '0.22rem 0.35rem',
                                  borderRadius: '6px',
                                  border: '1px solid var(--border-color)',
                                  background: 'var(--card-bg)',
                                  color: 'var(--text-primary)',
                                  cursor: itemIdx === 0 ? 'not-allowed' : 'pointer',
                                  opacity: itemIdx === 0 ? 0.4 : 1,
                                }}
                                title="រំកិលឡើង"
                              >
                                <AppIcon name="arrow-up" size={12} />
                              </button>
                              <button
                                type="button"
                                disabled={itemIdx === folder.itemIds.length - 1}
                                onClick={() =>
                                  onChangeConfig(
                                    reorderToolbarFolderItem(config, folder.id, itemId, 'down')
                                  )
                                }
                                style={{
                                  padding: '0.22rem 0.35rem',
                                  borderRadius: '6px',
                                  border: '1px solid var(--border-color)',
                                  background: 'var(--card-bg)',
                                  color: 'var(--text-primary)',
                                  cursor: itemIdx === folder.itemIds.length - 1 ? 'not-allowed' : 'pointer',
                                  opacity: itemIdx === folder.itemIds.length - 1 ? 0.4 : 1,
                                }}
                                title="រំកិលចុះ"
                              >
                                <AppIcon name="arrow-down" size={12} />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  onChangeConfig(
                                    moveToolbarItemOutOfFolder(config, itemId, folder.id)
                                  )
                                }
                                style={{
                                  padding: '0.22rem 0.5rem',
                                  borderRadius: '6px',
                                  border: '1px solid var(--border-color)',
                                  background: 'var(--panel-bg)',
                                  color: 'var(--primary-color)',
                                  fontSize: '0.75rem',
                                  fontWeight: 700,
                                  cursor: 'pointer',
                                }}
                                title="ដកចេញពី Folder មកជួរក្រៅវិញ"
                              >
                                ↗ មកក្រៅ
                              </button>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Footer */}
        <div
          style={{
            padding: '0.8rem 1.25rem',
            borderTop: '1px solid var(--border-color)',
            background: 'var(--panel-bg)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '0.6rem',
          }}
        >
          <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
            រក្សាទុកស្វ័យប្រវត្តិ និងអនុវត្តសម្រាប់ទាំង Admin និងគ្រូទូទាំងសាលា។
          </span>
          <button
            type="button"
            onClick={onClose}
            className="btn btn-primary"
            style={{ padding: '0.5rem 1.35rem', borderRadius: '10px', fontWeight: 700 }}
          >
            រួចរាល់
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}

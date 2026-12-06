"use client";

import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { AppIcon } from '@/components/AppIcons';
import { useConfirm } from '@/components/ConfirmDialog';
import { useBackClose } from '@/utils/useBackClose';
import type { NavItem } from '@/components/DashboardNavData';
import {
  FOLDER_COLOR_PRESETS,
  createBookmarkFolder,
  deleteBookmarkFolder,
  hideNavItem,
  moveBarNodeRelative,
  moveItemIntoFolder,
  moveItemOutOfFolder,
  reorderFolderItems,
  setDesktopNavMode,
  unhideNavItem,
  updateBookmarkFolder,
  type NavBarNodeKey,
  type NavBookmarkFolder,
  type NavBookmarkLayoutConfig,
} from '@/utils/navBookmarkLayout';

export interface NavBookmarkCustomizeModalProps {
  isOpen: boolean;
  onClose: () => void;
  config: NavBookmarkLayoutConfig;
  allowedLinks: NavItem[];
  saveState: 'idle' | 'saving' | 'saved' | 'error';
  onChangeConfig: (next: NavBookmarkLayoutConfig) => void;
  onResetDefault: () => void;
}

export default function NavBookmarkCustomizeModal({
  isOpen,
  onClose,
  config,
  allowedLinks,
  saveState,
  onChangeConfig,
  onResetDefault,
}: NavBookmarkCustomizeModalProps) {
  const confirmDialog = useConfirm();
  useBackClose(isOpen, onClose, 'layout:nav-customize-modal');

  const [newFolderName, setNewFolderName] = useState('');
  const [newFolderColor, setNewFolderColor] = useState<string>(FOLDER_COLOR_PRESETS[0]);
  const [editingFolderId, setEditingFolderId] = useState<string | null>(null);
  const [editFolderName, setEditFolderName] = useState('');
  const [editFolderColor, setEditFolderColor] = useState<string>(FOLDER_COLOR_PRESETS[0]);

  const [dragBarKey, setDragBarKey] = useState<NavBarNodeKey | null>(null);
  const [dragFolderItem, setDragFolderItem] = useState<{
    folderId: string;
    path: string;
  } | null>(null);

  const linkMap = useMemo(() => {
    const map = new Map<string, NavItem>();
    allowedLinks.forEach((l) => map.set(l.path, l));
    return map;
  }, [allowedLinks]);

  const allFoldersList = useMemo<NavBookmarkFolder[]>(() => {
    const out: NavBookmarkFolder[] = [];
    for (const node of config.barNodes) {
      if (node.type === 'folder' && config.folders[node.folderId]) {
        out.push(config.folders[node.folderId]);
      }
    }
    return out;
  }, [config]);

  const visibleBarEntries = useMemo(() => {
    const out: Array<
      | { type: 'item'; item: NavItem; key: NavBarNodeKey }
      | { type: 'folder'; folder: NavBookmarkFolder; items: NavItem[]; key: NavBarNodeKey }
    > = [];
    for (const node of config.barNodes) {
      if (node.type === 'item') {
        const item = linkMap.get(node.path);
        if (item) {
          out.push({ type: 'item', item, key: `item:${item.path}` });
        }
      } else {
        const folder = config.folders[node.folderId];
        if (!folder) continue;
        const items = folder.itemPaths
          .map((p) => linkMap.get(p))
          .filter((it): it is NavItem => Boolean(it));
        // Show empty newly created folders inside Customize so user can add items right away
        const hasAnyOtherRoleItems = folder.itemPaths.length > 0 && items.length === 0;
        if (!hasAnyOtherRoleItems) {
          out.push({
            type: 'folder',
            folder,
            items,
            key: `folder:${folder.id}`,
          });
        }
      }
    }
    return out;
  }, [config, linkMap]);

  const visibleHiddenItems = useMemo(() => {
    return config.hiddenPaths
      .map((p) => linkMap.get(p))
      .filter((it): it is NavItem => Boolean(it));
  }, [config.hiddenPaths, linkMap]);

  if (!isOpen || typeof document === 'undefined') return null;

  const handleCreateFolder = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newFolderName.trim();
    if (!clean) return;
    onChangeConfig(createBookmarkFolder(config, clean, newFolderColor));
    setNewFolderName('');
  };

  const handleStartEditFolder = (folder: NavBookmarkFolder) => {
    setEditingFolderId(folder.id);
    setEditFolderName(folder.name);
    setEditFolderColor(folder.color);
  };

  const handleSaveEditFolder = () => {
    if (!editingFolderId) return;
    onChangeConfig(
      updateBookmarkFolder(config, editingFolderId, {
        name: editFolderName.trim() || 'Folder',
        color: editFolderColor,
      })
    );
    setEditingFolderId(null);
  };

  const handleReset = async () => {
    const ok = await confirmDialog({
      title: 'កំណត់លំនាំដើម Menu',
      message: 'តើអ្នកពិតជាចង់ស្ដារលំដាប់ Menu និង Folder ទៅទម្រង់ដើមវិញមែនទេ?',
      confirmText: 'កំណត់លំនាំដើម',
      variant: 'warning',
    });
    if (!ok) return;
    onResetDefault();
  };

  return createPortal(
    <div
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="រៀបចំ Menu និង Folder"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 20060,
        background: 'rgba(15, 23, 42, 0.58)',
        backdropFilter: 'blur(5px)',
        WebkitBackdropFilter: 'blur(5px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '0.85rem',
      }}
    >
      <div
        className="glass-panel animate-fade-in"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: '720px',
          maxHeight: '90dvh',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.85rem',
          padding: '1.15rem',
          background: 'var(--modal-bg, var(--card-bg))',
          border: '1px solid var(--border-color)',
          borderRadius: '18px',
          boxShadow: '0 24px 55px rgba(15, 23, 42, 0.36)',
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
          <div style={{ minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
              <AppIcon name="sliders" size={18} style={{ color: '#3b82f6' }} />
              <h3 style={{ margin: 0, fontSize: '1.08rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                រៀបចំ Menu និង Folder (Header Bookmark Bar)
              </h3>
              {saveState === 'saving' && (
                <span className="bookmark-save-pill is-saving">កំពុងរក្សាទុក...</span>
              )}
              {saveState === 'saved' && (
                <span className="bookmark-save-pill is-saved">✓ បានរក្សាទុកក្នុង Database</span>
              )}
              {saveState === 'error' && (
                <span
                  style={{
                    fontSize: '0.72rem',
                    fontWeight: 700,
                    padding: '0.14rem 0.5rem',
                    borderRadius: '999px',
                    background: 'rgba(239, 68, 68, 0.14)',
                    color: '#ef4444',
                  }}
                >
                  បរាជ័យរក្សាទុក DB
                </span>
              )}
            </div>
            <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.79rem', color: 'var(--text-secondary)' }}>
              អូសទាញ ឬចុច ↑↓ ដើម្បីរៀបលំដាប់ • បង្កើត Folder ឬដាក់ធាតុចូល Folder • លាក់ Menu មិនសូវប្រើ • រក្សាទុកស្វ័យប្រវត្តិទៅគណនី
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="បិទ"
            style={{
              width: '34px',
              height: '34px',
              borderRadius: '10px',
              border: '1px solid var(--border-color)',
              background: 'var(--bg-secondary)',
              color: 'var(--text-secondary)',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              flexShrink: 0,
            }}
          >
            <AppIcon name="x" size={16} />
          </button>
        </div>

        {/* Layout Mode Toggle + New Folder Form */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '0.65rem',
            padding: '0.75rem',
            borderRadius: '12px',
            background: 'var(--bg-secondary)',
            border: '1px solid var(--border-color)',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '0.55rem',
            }}
          >
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '0.79rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                ទម្រង់លើកុំព្យូទ័រ៖
              </span>
              <button
                type="button"
                onClick={() => onChangeConfig(setDesktopNavMode(config, 'header'))}
                style={{
                  padding: '0.32rem 0.72rem',
                  borderRadius: '8px',
                  border:
                    config.desktopMode === 'header'
                      ? '1px solid #3b82f6'
                      : '1px solid var(--border-color)',
                  background:
                    config.desktopMode === 'header' ? '#3b82f6' : 'var(--main-bg)',
                  color: config.desktopMode === 'header' ? '#ffffff' : 'var(--text-primary)',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                របារខាងលើ (Bookmark Bar)
              </button>
              <button
                type="button"
                onClick={() => onChangeConfig(setDesktopNavMode(config, 'sidebar'))}
                style={{
                  padding: '0.32rem 0.72rem',
                  borderRadius: '8px',
                  border:
                    config.desktopMode === 'sidebar'
                      ? '1px solid #3b82f6'
                      : '1px solid var(--border-color)',
                  background:
                    config.desktopMode === 'sidebar' ? '#3b82f6' : 'var(--main-bg)',
                  color: config.desktopMode === 'sidebar' ? '#ffffff' : 'var(--text-primary)',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                Sidebar ខាងឆ្វេង
              </button>
            </div>

            <button
              type="button"
              onClick={() => void handleReset()}
              className="btn btn-outline"
              style={{
                padding: '0.32rem 0.7rem',
                fontSize: '0.76rem',
                borderColor: 'rgba(239, 68, 68, 0.38)',
                color: '#ef4444',
              }}
            >
              កំណត់លំនាំដើម
            </button>
          </div>

          {/* Create Folder Form */}
          <form
            onSubmit={handleCreateFolder}
            style={{
              display: 'flex',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '0.45rem',
              paddingTop: '0.45rem',
              borderTop: '1px solid var(--border-color)',
            }}
          >
            <input
              type="text"
              className="input-field"
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              placeholder="ឈ្មោះ Folder ថ្មី (ឧ. របាយការណ៍, ឧបករណ៍)..."
              style={{ flex: '1 1 200px', background: 'var(--main-bg)', padding: '0.38rem 0.65rem' }}
            />
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.28rem' }}>
              {FOLDER_COLOR_PRESETS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setNewFolderColor(c)}
                  aria-label={`ពណ៌ ${c}`}
                  style={{
                    width: '20px',
                    height: '20px',
                    borderRadius: '50%',
                    border: newFolderColor === c ? '2px solid var(--text-primary)' : '1px solid rgba(0,0,0,0.15)',
                    background: c,
                    cursor: 'pointer',
                    transform: newFolderColor === c ? 'scale(1.12)' : 'none',
                  }}
                />
              ))}
            </div>
            <button
              type="submit"
              disabled={!newFolderName.trim()}
              className="btn btn-primary"
              style={{
                padding: '0.38rem 0.78rem',
                fontSize: '0.78rem',
                opacity: newFolderName.trim() ? 1 : 0.55,
              }}
            >
              <AppIcon name="plus" size={14} />
              <span>បង្កើត Folder</span>
            </button>
          </form>
        </div>

        {/* Scrollable Organizer Body */}
        <div
          style={{
            flex: 1,
            minHeight: '200px',
            overflowY: 'auto',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.75rem',
            paddingRight: '0.25rem',
          }}
        >
          {/* Main Bar Items & Folders */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
            <div style={{ fontSize: '0.8rem', fontWeight: 800, color: 'var(--text-primary)' }}>
              នៅលើរបារ Header ({visibleBarEntries.length})
            </div>

            {visibleBarEntries.map((entry, idx) => {
              const prevEntry = idx > 0 ? visibleBarEntries[idx - 1] : null;
              const nextEntry =
                idx < visibleBarEntries.length - 1 ? visibleBarEntries[idx + 1] : null;

              if (entry.type === 'item') {
                const { item, key } = entry;
                return (
                  <div
                    key={key}
                    draggable
                    onDragStart={() => {
                      setDragBarKey(key);
                      setDragFolderItem(null);
                    }}
                    onDragOver={(e) => {
                      if (dragBarKey && dragBarKey !== key) e.preventDefault();
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      if (dragBarKey && dragBarKey !== key) {
                        const rect = e.currentTarget.getBoundingClientRect();
                        const pos = e.clientY < rect.top + rect.height / 2 ? 'before' : 'after';
                        onChangeConfig(moveBarNodeRelative(config, dragBarKey, key, pos));
                      }
                      setDragBarKey(null);
                      setDragFolderItem(null);
                    }}
                    onDragEnd={() => setDragBarKey(null)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      flexWrap: 'wrap',
                      gap: '0.5rem',
                      padding: '0.45rem 0.65rem',
                      borderRadius: '10px',
                      border: '1px solid var(--border-color)',
                      background: 'var(--main-bg)',
                      cursor: 'grab',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', minWidth: 0 }}>
                      <span style={{ color: 'var(--text-secondary)', fontSize: '0.82rem' }}>⠿</span>
                      <span className="bookmark-pill-icon" style={{ color: item.tint }}>
                        {item.icon}
                      </span>
                      <span style={{ fontWeight: 600, fontSize: '0.85rem', color: 'var(--text-primary)' }}>
                        {item.name}
                      </span>
                    </div>

                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        disabled={!prevEntry}
                        onClick={() =>
                          prevEntry &&
                          onChangeConfig(moveBarNodeRelative(config, key, prevEntry.key, 'before'))
                        }
                        title="ឡើងលើ"
                        className="bookmark-mini-icon-btn"
                        style={{ opacity: prevEntry ? 1 : 0.35 }}
                      >
                        <AppIcon name="arrow-up" size={12} />
                      </button>
                      <button
                        type="button"
                        disabled={!nextEntry}
                        onClick={() =>
                          nextEntry &&
                          onChangeConfig(moveBarNodeRelative(config, key, nextEntry.key, 'after'))
                        }
                        title="ចុះក្រោម"
                        className="bookmark-mini-icon-btn"
                        style={{ opacity: nextEntry ? 1 : 0.35 }}
                      >
                        <AppIcon name="arrow-down" size={12} />
                      </button>

                      {allFoldersList.length > 0 && (
                        <select
                          aria-label={`ដាក់ ${item.name} ចូល Folder`}
                          value=""
                          onChange={(e) => {
                            if (e.target.value) {
                              onChangeConfig(moveItemIntoFolder(config, item.path, e.target.value));
                            }
                          }}
                          style={{
                            padding: '0.2rem 0.45rem',
                            borderRadius: '7px',
                            border: '1px solid var(--border-color)',
                            background: 'var(--bg-secondary)',
                            color: 'var(--text-primary)',
                            fontSize: '0.73rem',
                            cursor: 'pointer',
                          }}
                        >
                          <option value="">ដាក់ចូល Folder...</option>
                          {allFoldersList.map((f) => (
                            <option key={f.id} value={f.id}>
                              📁 {f.name}
                            </option>
                          ))}
                        </select>
                      )}

                      <button
                        type="button"
                        onClick={() => onChangeConfig(hideNavItem(config, item.path))}
                        title="លាក់ចេញពីរបារ"
                        style={{
                          padding: '0.2rem 0.5rem',
                          borderRadius: '7px',
                          border: '1px solid var(--border-color)',
                          background: 'var(--bg-secondary)',
                          color: 'var(--text-secondary)',
                          fontSize: '0.72rem',
                          fontWeight: 600,
                          cursor: 'pointer',
                        }}
                      >
                        លាក់
                      </button>
                    </div>
                  </div>
                );
              }

              const { folder, items, key } = entry;
              const isEditingThis = editingFolderId === folder.id;

              return (
                <div
                  key={key}
                  draggable={!isEditingThis}
                  onDragStart={() => {
                    if (!isEditingThis) {
                      setDragBarKey(key);
                      setDragFolderItem(null);
                    }
                  }}
                  onDragOver={(e) => {
                    if ((dragBarKey && dragBarKey !== key) || (dragFolderItem && dragFolderItem.folderId !== folder.id)) {
                      e.preventDefault();
                    }
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (dragBarKey && dragBarKey !== key) {
                      if (dragBarKey.startsWith('item:')) {
                        onChangeConfig(moveItemIntoFolder(config, dragBarKey.slice(5), folder.id));
                      } else {
                        const rect = e.currentTarget.getBoundingClientRect();
                        const pos = e.clientY < rect.top + rect.height / 2 ? 'before' : 'after';
                        onChangeConfig(moveBarNodeRelative(config, dragBarKey, key, pos));
                      }
                    } else if (dragFolderItem && dragFolderItem.folderId !== folder.id) {
                      onChangeConfig(moveItemIntoFolder(config, dragFolderItem.path, folder.id));
                    }
                    setDragBarKey(null);
                    setDragFolderItem(null);
                  }}
                  onDragEnd={() => {
                    setDragBarKey(null);
                    setDragFolderItem(null);
                  }}
                  style={{
                    borderRadius: '12px',
                    border: `1px solid color-mix(in srgb, ${folder.color} 42%, var(--border-color))`,
                    background: `color-mix(in srgb, ${folder.color} 7%, var(--bg-secondary))`,
                    padding: '0.55rem 0.7rem',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.45rem',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      flexWrap: 'wrap',
                      gap: '0.45rem',
                    }}
                  >
                    {isEditingThis ? (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap', flex: 1 }}>
                        <input
                          type="text"
                          className="input-field"
                          value={editFolderName}
                          onChange={(e) => setEditFolderName(e.target.value)}
                          style={{ width: '175px', padding: '0.26rem 0.5rem', background: 'var(--main-bg)' }}
                        />
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.24rem' }}>
                          {FOLDER_COLOR_PRESETS.map((c) => (
                            <button
                              key={c}
                              type="button"
                              onClick={() => setEditFolderColor(c)}
                              style={{
                                width: '17px',
                                height: '17px',
                                borderRadius: '50%',
                                border: editFolderColor === c ? '2px solid var(--text-primary)' : '1px solid rgba(0,0,0,0.18)',
                                background: c,
                                cursor: 'pointer',
                              }}
                            />
                          ))}
                        </div>
                        <button
                          type="button"
                          onClick={handleSaveEditFolder}
                          className="btn btn-primary"
                          style={{ padding: '0.24rem 0.55rem', fontSize: '0.73rem' }}
                        >
                          រក្សាទុក
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingFolderId(null)}
                          className="btn btn-outline"
                          style={{ padding: '0.24rem 0.5rem', fontSize: '0.73rem' }}
                        >
                          បោះបង់
                        </button>
                      </div>
                    ) : (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', minWidth: 0 }}>
                        <span style={{ color: 'var(--text-secondary)', fontSize: '0.82rem', cursor: 'grab' }}>⠿</span>
                        <AppIcon name="folder" size={16} style={{ color: folder.color }} />
                        <span style={{ fontWeight: 700, fontSize: '0.88rem', color: 'var(--text-primary)' }}>
                          {folder.name}
                        </span>
                        <span
                          style={{
                            fontSize: '0.7rem',
                            fontWeight: 700,
                            padding: '0.08rem 0.42rem',
                            borderRadius: '999px',
                            background: 'var(--main-bg)',
                            color: 'var(--text-secondary)',
                          }}
                        >
                          {items.length} ធាតុ
                        </span>
                      </div>
                    )}

                    {!isEditingThis && (
                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.28rem' }}>
                        <button
                          type="button"
                          disabled={!prevEntry}
                          onClick={() =>
                            prevEntry &&
                            onChangeConfig(moveBarNodeRelative(config, key, prevEntry.key, 'before'))
                          }
                          title="ឡើងលើ"
                          className="bookmark-mini-icon-btn"
                          style={{ opacity: prevEntry ? 1 : 0.35 }}
                        >
                          <AppIcon name="arrow-up" size={12} />
                        </button>
                        <button
                          type="button"
                          disabled={!nextEntry}
                          onClick={() =>
                            nextEntry &&
                            onChangeConfig(moveBarNodeRelative(config, key, nextEntry.key, 'after'))
                          }
                          title="ចុះក្រោម"
                          className="bookmark-mini-icon-btn"
                          style={{ opacity: nextEntry ? 1 : 0.35 }}
                        >
                          <AppIcon name="arrow-down" size={12} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleStartEditFolder(folder)}
                          title="កែឈ្មោះ / ពណ៌ Folder"
                          className="bookmark-mini-icon-btn"
                        >
                          <AppIcon name="edit" size={12} />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onChangeConfig(deleteBookmarkFolder(config, folder.id, 'bar'))
                          }
                          title="លុប Folder (ទាញធាតុចេញមករបារ)"
                          className="bookmark-mini-icon-btn"
                          style={{ color: '#ef4444' }}
                        >
                          <AppIcon name="trash" size={12} />
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Nested Items inside Folder */}
                  {items.length === 0 ? (
                    <div
                      style={{
                        padding: '0.45rem',
                        borderRadius: '8px',
                        border: '1px dashed var(--border-color)',
                        fontSize: '0.75rem',
                        color: 'var(--text-secondary)',
                        textAlign: 'center',
                      }}
                    >
                      Folder ទទេ — អូស Menu មកទម្លាក់ទីនេះ ឬជ្រើស «ដាក់ចូល Folder...»
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem', paddingLeft: '0.85rem' }}>
                      {items.map((subItem, subIdx) => {
                        const prevSub = subIdx > 0 ? items[subIdx - 1] : null;
                        const nextSub = subIdx < items.length - 1 ? items[subIdx + 1] : null;
                        return (
                          <div
                            key={subItem.path}
                            draggable
                            onDragStart={(e) => {
                              e.stopPropagation();
                              setDragFolderItem({ folderId: folder.id, path: subItem.path });
                              setDragBarKey(null);
                            }}
                            onDragOver={(e) => {
                              if (
                                dragFolderItem &&
                                dragFolderItem.folderId === folder.id &&
                                dragFolderItem.path !== subItem.path
                              ) {
                                e.preventDefault();
                                e.stopPropagation();
                              }
                            }}
                            onDrop={(e) => {
                              if (
                                dragFolderItem &&
                                dragFolderItem.folderId === folder.id &&
                                dragFolderItem.path !== subItem.path
                              ) {
                                e.preventDefault();
                                e.stopPropagation();
                                const rect = e.currentTarget.getBoundingClientRect();
                                const pos = e.clientY < rect.top + rect.height / 2 ? 'before' : 'after';
                                onChangeConfig(
                                  reorderFolderItems(
                                    config,
                                    folder.id,
                                    dragFolderItem.path,
                                    subItem.path,
                                    pos
                                  )
                                );
                                setDragFolderItem(null);
                              }
                            }}
                            onDragEnd={() => setDragFolderItem(null)}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              flexWrap: 'wrap',
                              gap: '0.4rem',
                              padding: '0.35rem 0.55rem',
                              borderRadius: '8px',
                              background: 'var(--main-bg)',
                              border: '1px solid var(--border-color)',
                              cursor: 'grab',
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', minWidth: 0 }}>
                              <span className="bookmark-pill-icon" style={{ color: subItem.tint }}>
                                {subItem.icon}
                              </span>
                              <span style={{ fontSize: '0.81rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                                {subItem.name}
                              </span>
                            </div>

                            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                              <button
                                type="button"
                                disabled={!prevSub}
                                onClick={() =>
                                  prevSub &&
                                  onChangeConfig(
                                    reorderFolderItems(
                                      config,
                                      folder.id,
                                      subItem.path,
                                      prevSub.path,
                                      'before'
                                    )
                                  )
                                }
                                title="ឡើងលើ"
                                className="bookmark-mini-icon-btn"
                                style={{ opacity: prevSub ? 1 : 0.35 }}
                              >
                                <AppIcon name="arrow-up" size={11} />
                              </button>
                              <button
                                type="button"
                                disabled={!nextSub}
                                onClick={() =>
                                  nextSub &&
                                  onChangeConfig(
                                    reorderFolderItems(
                                      config,
                                      folder.id,
                                      subItem.path,
                                      nextSub.path,
                                      'after'
                                    )
                                  )
                                }
                                title="ចុះក្រោម"
                                className="bookmark-mini-icon-btn"
                                style={{ opacity: nextSub ? 1 : 0.35 }}
                              >
                                <AppIcon name="arrow-down" size={11} />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  onChangeConfig(moveItemOutOfFolder(config, subItem.path))
                                }
                                title="ដកចេញមករបារ"
                                style={{
                                  padding: '0.16rem 0.45rem',
                                  borderRadius: '6px',
                                  border: '1px solid rgba(59, 130, 246, 0.35)',
                                  background: 'rgba(59, 130, 246, 0.1)',
                                  color: '#2563eb',
                                  fontSize: '0.71rem',
                                  fontWeight: 700,
                                  cursor: 'pointer',
                                }}
                              >
                                ដកចេញ
                              </button>
                              <button
                                type="button"
                                onClick={() => onChangeConfig(hideNavItem(config, subItem.path))}
                                title="លាក់"
                                style={{
                                  padding: '0.16rem 0.42rem',
                                  borderRadius: '6px',
                                  border: '1px solid var(--border-color)',
                                  background: 'var(--bg-secondary)',
                                  color: 'var(--text-secondary)',
                                  fontSize: '0.71rem',
                                  fontWeight: 600,
                                  cursor: 'pointer',
                                }}
                              >
                                លាក់
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Hidden Items Section */}
          <div
            style={{
              borderRadius: '12px',
              border: '1px solid var(--border-color)',
              background: 'var(--bg-secondary)',
              padding: '0.65rem 0.75rem',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.45rem',
            }}
          >
            <div style={{ fontSize: '0.8rem', fontWeight: 800, color: 'var(--text-primary)' }}>
              ធាតុដែលបានលាក់ ({visibleHiddenItems.length})
            </div>

            {visibleHiddenItems.length === 0 ? (
              <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
                មិនទាន់មាន Menu ណាត្រូវបានលាក់ទេ។ ចុចប៊ូតុង «លាក់» នៅខាងលើដើម្បីលាក់ធាតុមិនសូវប្រើ។
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                {visibleHiddenItems.map((item) => (
                  <div
                    key={item.path}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      flexWrap: 'wrap',
                      gap: '0.45rem',
                      padding: '0.38rem 0.6rem',
                      borderRadius: '9px',
                      border: '1px solid var(--border-color)',
                      background: 'var(--main-bg)',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', minWidth: 0 }}>
                      <span className="bookmark-pill-icon" style={{ color: item.tint }}>
                        {item.icon}
                      </span>
                      <span style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                        {item.name}
                      </span>
                    </div>
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                      {allFoldersList.length > 0 && (
                        <select
                          aria-label={`ដាក់ ${item.name} ចូល Folder`}
                          value=""
                          onChange={(e) => {
                            if (e.target.value) {
                              onChangeConfig(moveItemIntoFolder(config, item.path, e.target.value));
                            }
                          }}
                          style={{
                            padding: '0.18rem 0.42rem',
                            borderRadius: '7px',
                            border: '1px solid var(--border-color)',
                            background: 'var(--bg-secondary)',
                            color: 'var(--text-primary)',
                            fontSize: '0.72rem',
                            cursor: 'pointer',
                          }}
                        >
                          <option value="">ដាក់ចូល Folder...</option>
                          {allFoldersList.map((f) => (
                            <option key={f.id} value={f.id}>
                              📁 {f.name}
                            </option>
                          ))}
                        </select>
                      )}
                      <button
                        type="button"
                        onClick={() => onChangeConfig(unhideNavItem(config, item.path))}
                        className="bookmark-unhide-chip"
                      >
                        បង្ហាញលើរបារវិញ
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'flex-end',
            paddingTop: '0.45rem',
            borderTop: '1px solid var(--border-color)',
          }}
        >
          <button
            type="button"
            onClick={onClose}
            className="btn btn-primary"
            style={{ padding: '0.48rem 1.25rem' }}
          >
            រួចរាល់
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}

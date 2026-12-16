"use client";

import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import CustomSelectDropdown from '@/components/CustomSelectDropdown';
import { AppIcon } from '@/components/AppIcons';
import TopicPrintBellMenu from '@/components/TopicPrintBellMenu';
import {
  MessengerHeaderButton,
  type MessengerTeacherContact,
} from '@/components/communication/AppMessengerWidget';
import type { CommRole } from '@/services/db/communicationService';
import { convertDriveImageLink } from '@/utils/driveLink';
import {
  STYLE_THEME_OPTIONS,
  StyleThemeKey,
  THEME_COLOR_OPTIONS,
  isNavPathActive,
  type NavItem,
} from '@/components/DashboardNavData';
import {
  resolveVisibleBookmarkBar,
  type NavBarNodeKey,
  type NavBookmarkLayoutConfig,
  type ResolvedVisibleNode,
} from '@/utils/navBookmarkLayout';

export interface DesktopHeaderNavBarProps {
  schoolName: string;
  userName: string | null;
  userPhoto: string | null;
  role: string;
  roleKhmer: string;
  pathname: string;
  allowedLinks: NavItem[];
  layoutConfig: NavBookmarkLayoutConfig;
  saveState: 'idle' | 'saving' | 'saved' | 'error';
  theme: 'dark' | 'light';
  themeColor: string;
  styleTheme: StyleThemeKey;
  onToggleTheme: () => void;
  onChangeThemeColor: (color: string) => void;
  onChangeStyleTheme: (style: StyleThemeKey) => void;
  onLogout: () => void;
  // Role Switcher (Admin <-> Teacher)
  isRealAdmin: boolean;
  isSwitchedToTeacher: boolean;
  onQuickSwitchRole: () => void;
  onOpenRoleSwitchModal: () => void;
  // Communication (Notification Bell + Messenger)
  commVisible?: boolean;
  commRole?: CommRole;
  commParticipantId?: string;
  commActorName?: string;
  commTeachers?: MessengerTeacherContact[];
  // Bookmark Bar actions
  onSwitchToSidebar: () => void;
  onOpenCustomize: () => void;
  onMoveBarNode: (
    sourceKey: NavBarNodeKey,
    targetKey: NavBarNodeKey,
    position: 'before' | 'after'
  ) => void;
  onDropItemIntoFolder: (itemPath: string, folderId: string) => void;
  onMoveItemOutOfFolder: (itemPath: string) => void;
  onHideItem: (itemPath: string) => void;
  onUnhideItem: (itemPath: string) => void;
}

type OpenBookmarkMenu =
  | { kind: 'folder'; folderId: string; rect: { left: number; bottom: number; width: number } }
  | { kind: 'overflow'; rect: { left: number; bottom: number; width: number } }
  | { kind: 'hidden'; rect: { left: number; bottom: number; width: number } };

type DragIndicator =
  | { kind: 'bar'; targetKey: NavBarNodeKey; position: 'before' | 'after' }
  | { kind: 'into-folder'; folderId: string }
  | null;

export default function DesktopHeaderNavBar({
  schoolName,
  userName,
  userPhoto,
  role,
  roleKhmer,
  pathname,
  allowedLinks,
  layoutConfig,
  saveState,
  theme,
  themeColor,
  styleTheme,
  onToggleTheme,
  onChangeThemeColor,
  onChangeStyleTheme,
  onLogout,
  isRealAdmin,
  isSwitchedToTeacher,
  onQuickSwitchRole,
  onOpenRoleSwitchModal,
  commVisible = false,
  commRole = 'admin',
  commParticipantId = 'admin',
  commActorName,
  commTeachers = [],
  onSwitchToSidebar,
  onOpenCustomize,
  onMoveBarNode,
  onDropItemIntoFolder,
  onMoveItemOutOfFolder,
  onHideItem,
  onUnhideItem,
}: DesktopHeaderNavBarProps) {
  const { visibleNodes, visibleHiddenItems } = useMemo(
    () => resolveVisibleBookmarkBar(layoutConfig, allowedLinks),
    [layoutConfig, allowedLinks]
  );

  const trackRef = useRef<HTMLDivElement>(null);
  const measureRef = useRef<HTMLDivElement>(null);
  const menuPortalRef = useRef<HTMLDivElement>(null);

  const [visibleNodeCount, setVisibleNodeCount] = useState<number>(visibleNodes.length);
  const [openMenu, setOpenMenu] = useState<OpenBookmarkMenu | null>(null);
  const [dragState, setDragState] = useState<{
    key: NavBarNodeKey;
    itemPath?: string;
  } | null>(null);
  const [dropIndicator, setDropIndicator] = useState<DragIndicator>(null);

  const recomputeVisibleCount = useCallback(() => {
    const trackEl = trackRef.current;
    const measureEl = measureRef.current;
    if (!trackEl || !measureEl) return;

    const availableWidth = trackEl.clientWidth;
    if (availableWidth <= 0) {
      setVisibleNodeCount(visibleNodes.length);
      return;
    }

    const measureChildren = Array.from(
      measureEl.querySelectorAll<HTMLElement>('[data-bm-measure-node="1"]')
    );
    if (measureChildren.length === 0) {
      setVisibleNodeCount(0);
      return;
    }

    const gapPx = 4;
    const overflowReservePx = 46;
    let totalAll = 0;
    const widths: number[] = [];
    measureChildren.forEach((child, idx) => {
      const w = child.offsetWidth;
      widths.push(w);
      totalAll += w + (idx > 0 ? gapPx : 0);
    });

    if (totalAll <= availableWidth) {
      setVisibleNodeCount(measureChildren.length);
      return;
    }

    const budget = Math.max(0, availableWidth - overflowReservePx);
    let used = 0;
    let count = 0;
    for (let i = 0; i < widths.length; i += 1) {
      const nextCost = widths[i] + (i > 0 ? gapPx : 0);
      if (used + nextCost <= budget || count === 0) {
        used += nextCost;
        count += 1;
      } else {
        break;
      }
    }
    setVisibleNodeCount(count);
  }, [visibleNodes.length]);

  useLayoutEffect(() => {
    recomputeVisibleCount();
  }, [recomputeVisibleCount, visibleNodes, pathname]);

  useEffect(() => {
    const trackEl = trackRef.current;
    if (!trackEl || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => {
      recomputeVisibleCount();
    });
    observer.observe(trackEl);
    window.addEventListener('resize', recomputeVisibleCount);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', recomputeVisibleCount);
    };
  }, [recomputeVisibleCount]);

  // Close menus on route change, Escape, or outside click
  useEffect(() => {
    setOpenMenu(null);
  }, [pathname]);

  useEffect(() => {
    if (!openMenu) return;
    const handleOutside = (ev: MouseEvent) => {
      const target = ev.target as HTMLElement | null;
      if (!target) return;
      if (menuPortalRef.current?.contains(target)) return;
      if (target.closest('[data-bookmark-trigger="true"]')) return;
      setOpenMenu(null);
    };
    const handleEsc = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') setOpenMenu(null);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [openMenu]);

  const displayedNodes = visibleNodes.slice(0, visibleNodeCount);
  const overflowNodes = visibleNodes.slice(visibleNodeCount);

  const captureTriggerRect = (el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    return { left: r.left, bottom: r.bottom, width: r.width };
  };

  const handleToggleFolderMenu = (
    e: React.MouseEvent<HTMLButtonElement>,
    folderId: string
  ) => {
    e.stopPropagation();
    const rect = captureTriggerRect(e.currentTarget);
    setOpenMenu((prev) =>
      prev?.kind === 'folder' && prev.folderId === folderId
        ? null
        : { kind: 'folder', folderId, rect }
    );
  };

  const handleToggleOverflowMenu = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    const rect = captureTriggerRect(e.currentTarget);
    setOpenMenu((prev) => (prev?.kind === 'overflow' ? null : { kind: 'overflow', rect }));
  };

  const handleToggleHiddenMenu = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    const rect = captureTriggerRect(e.currentTarget);
    setOpenMenu((prev) => (prev?.kind === 'hidden' ? null : { kind: 'hidden', rect }));
  };

  const handleNodeDragStart = (
    e: React.DragEvent,
    key: NavBarNodeKey,
    itemPath?: string
  ) => {
    setOpenMenu(null);
    setDragState({ key, itemPath });
    setDropIndicator(null);
    try {
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', key);
    } catch {
      // ignore synthetic drag events
    }
  };

  const handleNodeDragOver = (
    e: React.DragEvent,
    targetNode: ResolvedVisibleNode<NavItem>
  ) => {
    if (!dragState || dragState.key === targetNode.key) return;
    e.preventDefault();
    try {
      e.dataTransfer.dropEffect = 'move';
    } catch {
      // ignore
    }

    const rect = e.currentTarget.getBoundingClientRect();
    if (targetNode.type === 'folder' && dragState.itemPath) {
      const ratio = rect.width > 0 ? (e.clientX - rect.left) / rect.width : 0.5;
      if (ratio >= 0.24 && ratio <= 0.76) {
        setDropIndicator({ kind: 'into-folder', folderId: targetNode.folder.id });
        return;
      }
      setDropIndicator({
        kind: 'bar',
        targetKey: targetNode.key,
        position: ratio < 0.24 ? 'before' : 'after',
      });
      return;
    }

    const pos: 'before' | 'after' =
      e.clientX < rect.left + rect.width / 2 ? 'before' : 'after';
    setDropIndicator({ kind: 'bar', targetKey: targetNode.key, position: pos });
  };

  const handleNodeDrop = (
    e: React.DragEvent,
    targetNode: ResolvedVisibleNode<NavItem>
  ) => {
    e.preventDefault();
    const currentDrag = dragState;
    const currentIndicator = dropIndicator;
    setDragState(null);
    setDropIndicator(null);
    if (!currentDrag || currentDrag.key === targetNode.key) return;

    if (
      currentIndicator?.kind === 'into-folder' &&
      currentDrag.itemPath &&
      targetNode.type === 'folder'
    ) {
      onDropItemIntoFolder(currentDrag.itemPath, targetNode.folder.id);
      return;
    }

    const pos =
      currentIndicator?.kind === 'bar' && currentIndicator.targetKey === targetNode.key
        ? currentIndicator.position
        : 'before';
    onMoveBarNode(currentDrag.key, targetNode.key, pos);
  };

  const handleDragEnd = () => {
    setDragState(null);
    setDropIndicator(null);
  };

  const renderNodePill = (
    node: ResolvedVisibleNode<NavItem>,
    isMeasureOnly: boolean
  ) => {
    if (node.type === 'item') {
      const { item, key } = node;
      const isActive = isNavPathActive(pathname, item.path);
      const isDragging = !isMeasureOnly && dragState?.key === key;
      const dropBefore =
        !isMeasureOnly &&
        dropIndicator?.kind === 'bar' &&
        dropIndicator.targetKey === key &&
        dropIndicator.position === 'before';
      const dropAfter =
        !isMeasureOnly &&
        dropIndicator?.kind === 'bar' &&
        dropIndicator.targetKey === key &&
        dropIndicator.position === 'after';

      const cls = [
        'bookmark-pill',
        isActive ? 'active' : '',
        isDragging ? 'is-dragging' : '',
        dropBefore ? 'is-drop-before' : '',
        dropAfter ? 'is-drop-after' : '',
      ]
        .filter(Boolean)
        .join(' ');

      if (isMeasureOnly) {
        return (
          <span key={key} data-bm-measure-node="1" className={cls}>
            <span className="bookmark-pill-icon" style={{ color: item.tint }}>
              {item.icon}
            </span>
            <span className="bookmark-pill-label">{item.shortName || item.name}</span>
          </span>
        );
      }

      return (
        <Link
          key={key}
          href={item.path}
          draggable
          onDragStart={(e) => handleNodeDragStart(e, key, item.path)}
          onDragOver={(e) => handleNodeDragOver(e, node)}
          onDrop={(e) => handleNodeDrop(e, node)}
          onDragEnd={handleDragEnd}
          title={`${item.name} (អូសដើម្បីតម្រៀប ឬដាក់ចូល Folder)`}
          className={cls}
        >
          <span
            className="bookmark-pill-icon"
            style={{ color: isActive ? '#ffffff' : item.tint }}
          >
            {item.icon}
          </span>
          <span className="bookmark-pill-label">{item.shortName || item.name}</span>
        </Link>
      );
    }

    const { folder, items, key } = node;
    const containsActive = items.some((it) => isNavPathActive(pathname, it.path));
    const isMenuOpen = openMenu?.kind === 'folder' && openMenu.folderId === folder.id;
    const isDragging = !isMeasureOnly && dragState?.key === key;
    const isDropInto =
      !isMeasureOnly &&
      dropIndicator?.kind === 'into-folder' &&
      dropIndicator.folderId === folder.id;
    const dropBefore =
      !isMeasureOnly &&
      dropIndicator?.kind === 'bar' &&
      dropIndicator.targetKey === key &&
      dropIndicator.position === 'before';
    const dropAfter =
      !isMeasureOnly &&
      dropIndicator?.kind === 'bar' &&
      dropIndicator.targetKey === key &&
      dropIndicator.position === 'after';

    const cls = [
      'bookmark-pill bookmark-folder-pill',
      containsActive ? 'has-active-child' : '',
      isMenuOpen ? 'is-open' : '',
      isDragging ? 'is-dragging' : '',
      isDropInto ? 'is-drop-into-folder' : '',
      dropBefore ? 'is-drop-before' : '',
      dropAfter ? 'is-drop-after' : '',
    ]
      .filter(Boolean)
      .join(' ');

    if (isMeasureOnly) {
      return (
        <span key={key} data-bm-measure-node="1" className={cls}>
          <AppIcon name="folder" size={14} style={{ color: folder.color }} />
          <span className="bookmark-pill-label">{folder.name}</span>
          <AppIcon name="chevron-down" size={12} style={{ opacity: 0.65 }} />
        </span>
      );
    }

    return (
      <button
        key={key}
        type="button"
        data-bookmark-trigger="true"
        draggable
        onClick={(e) => handleToggleFolderMenu(e, folder.id)}
        onDragStart={(e) => handleNodeDragStart(e, key)}
        onDragOver={(e) => handleNodeDragOver(e, node)}
        onDrop={(e) => handleNodeDrop(e, node)}
        onDragEnd={handleDragEnd}
        title={
          isDropInto
            ? `ទម្លាក់ដើម្បីដាក់ចូល Folder «${folder.name}»`
            : `${folder.name} (${items.length}) • អូសធាតុមកលើដើម្បីដាក់ចូល Folder`
        }
        className={cls}
      >
        <AppIcon name="folder" size={14} style={{ color: folder.color }} />
        <span className="bookmark-pill-label">{folder.name}</span>
        {containsActive && (
          <span
            className="bookmark-folder-active-dot"
            style={{ backgroundColor: folder.color }}
          />
        )}
        <AppIcon name="chevron-down" size={12} style={{ opacity: 0.68 }} />
      </button>
    );
  };

  // Compute dropdown menu contents if open
  const activeFolderMenu =
    openMenu?.kind === 'folder'
      ? visibleNodes.find(
          (n): n is Extract<ResolvedVisibleNode<NavItem>, { type: 'folder' }> =>
            n.type === 'folder' && n.folder.id === openMenu.folderId
        ) || null
      : null;

  const portalMenuWidth = openMenu?.kind === 'overflow' ? 270 : 250;
  const portalStyle: React.CSSProperties | undefined = openMenu
    ? {
        position: 'fixed',
        top: `${Math.min(openMenu.rect.bottom + 6, typeof window !== 'undefined' ? window.innerHeight - 180 : openMenu.rect.bottom + 6)}px`,
        left: `${Math.max(
          8,
          Math.min(
            openMenu.rect.left,
            typeof window !== 'undefined' ? window.innerWidth - portalMenuWidth - 12 : openMenu.rect.left
          )
        )}px`,
        width: `${portalMenuWidth}px`,
        maxHeight: '65vh',
        overflowY: 'auto',
        zIndex: 20040,
      }
    : undefined;

  return (
    <>
      {/* Row 1: Slim Top Utility Bar */}
      <div className="desktop-top-utility-bar no-print">
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', minWidth: 0 }}>
          <Link
            href="/dashboard"
            className="desktop-brand-chip"
            title={schoolName}
          >
            <span className="desktop-brand-badge">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                <path d="M22 10v6M2 10l10-5 10 5-10 5z" />
                <path d="M6 12v5c3 3 9 3 12 0v-5" />
              </svg>
            </span>
            <span className="desktop-brand-name">{schoolName}</span>
          </Link>

          <Link
            href={role === 'student' ? '/dashboard' : '/dashboard/teachers'}
            className="desktop-profile-chip"
            title={`${userName || 'អ្នកប្រើប្រាស់'} (${roleKhmer})`}
          >
            {userPhoto ? (
              <img
                src={convertDriveImageLink(userPhoto)}
                alt={userName || ''}
                className="desktop-profile-avatar"
              />
            ) : (
              <span className="desktop-profile-fallback">
                {(userName || 'U').charAt(0).toUpperCase()}
              </span>
            )}
            <span className="desktop-profile-name">{userName}</span>
            <span className="desktop-profile-role">{roleKhmer}</span>
          </Link>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
          {isRealAdmin && (
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                borderRadius: '9px',
                overflow: 'hidden',
                border: isSwitchedToTeacher
                  ? '1px solid rgba(245, 158, 11, 0.55)'
                  : '1px solid rgba(139, 92, 246, 0.4)',
                background: isSwitchedToTeacher
                  ? 'rgba(245, 158, 11, 0.14)'
                  : 'rgba(139, 92, 246, 0.11)',
              }}
            >
              <button
                type="button"
                onClick={onQuickSwitchRole}
                style={{
                  padding: '0.32rem 0.65rem',
                  border: 'none',
                  background: 'transparent',
                  color: isSwitchedToTeacher ? '#d97706' : '#7c3aed',
                  fontWeight: 700,
                  fontSize: '0.78rem',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.3rem',
                  whiteSpace: 'nowrap',
                }}
              >
                <AppIcon name="refresh-cw" size={13} />
                <span>{isSwitchedToTeacher ? 'ត្រឡប់ទៅ Admin' : 'ប្តូរទៅគ្រូ'}</span>
              </button>
              <button
                type="button"
                onClick={onOpenRoleSwitchModal}
                title="ជ្រើសរើសប្រវត្តិរូបគ្រូបង្រៀន"
                style={{
                  padding: '0.32rem 0.5rem',
                  border: 'none',
                  borderLeft: isSwitchedToTeacher
                    ? '1px solid rgba(245, 158, 11, 0.35)'
                    : '1px solid rgba(139, 92, 246, 0.25)',
                  background: 'transparent',
                  color: isSwitchedToTeacher ? '#d97706' : '#7c3aed',
                  fontWeight: 700,
                  fontSize: '0.75rem',
                  cursor: 'pointer',
                }}
              >
                {isSwitchedToTeacher ? 'ប្តូរគ្រូ ▾' : '▾'}
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={onSwitchToSidebar}
            className="desktop-utility-btn"
            title="ប្តូរត្រឡប់ទៅប្រើ Sidebar ខាងឆ្វេង"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1">
              <rect x="3" y="3" width="18" height="18" rx="2" />
              <line x1="9" y1="3" x2="9" y2="21" />
            </svg>
            <span>Sidebar</span>
          </button>

          <CustomSelectDropdown
            value={styleTheme}
            onChange={(val) => onChangeStyleTheme(val as StyleThemeKey)}
            searchable={false}
            menuMinWidth={160}
            style={{ width: 'auto', minWidth: '126px', padding: '0.3rem 0.65rem', background: 'var(--card-bg)', fontSize: '0.78rem' }}
            options={STYLE_THEME_OPTIONS.map((o) => ({ value: o.value, label: `Theme: ${o.label}` }))}
          />

          <CustomSelectDropdown
            value={themeColor}
            onChange={onChangeThemeColor}
            searchable={false}
            menuMinWidth={135}
            style={{ width: 'auto', minWidth: '106px', padding: '0.3rem 0.65rem', background: 'var(--card-bg)', fontSize: '0.78rem' }}
            options={THEME_COLOR_OPTIONS.map((o) => ({ value: o.value, label: o.label }))}
          />

          <MessengerHeaderButton
            visible={commVisible}
            role={commRole}
            participantId={commParticipantId}
            teachers={commTeachers}
            variant="desktop-bar"
          />

          <TopicPrintBellMenu
            visible={commVisible}
            role={commRole}
            participantId={commParticipantId}
            actorName={commActorName || userName || 'Admin'}
            isActingAsTeacher={isRealAdmin && isSwitchedToTeacher}
            variant="desktop-bar"
          />

          <button
            type="button"
            onClick={onToggleTheme}
            className="desktop-utility-icon-btn"
            title="ប្តូរពន្លឺ (Theme)"
          >
            {theme === 'dark' ? (
              <AppIcon name="sun" size={16} style={{ color: '#f59e0b' }} />
            ) : (
              <AppIcon name="moon" size={16} />
            )}
          </button>

          <button
            type="button"
            onClick={onLogout}
            className="desktop-utility-btn is-danger"
            title="ចាកចេញពីគណនី"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1">
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
              <polyline points="16 17 21 12 16 7" />
              <line x1="21" y1="12" x2="9" y2="12" />
            </svg>
            <span>ចាកចេញ</span>
          </button>
        </div>
      </div>

      {/* Row 2: Sticky Chrome Bookmark Bar */}
      <nav
        className="desktop-bookmark-bar no-print"
        data-sticky-bar="true"
        aria-label="Header Bookmark Navigation"
      >
        <div ref={trackRef} className="bookmark-track">
          {/* Hidden off-flow measurement strip to compute exact overflow threshold */}
          <div ref={measureRef} className="bookmark-measure-strip" aria-hidden="true">
            {visibleNodes.map((node) => renderNodePill(node, true))}
          </div>

          {displayedNodes.map((node) => renderNodePill(node, false))}

          {overflowNodes.length > 0 && (
            <button
              type="button"
              data-bookmark-trigger="true"
              onClick={handleToggleOverflowMenu}
              className={`bookmark-overflow-btn ${openMenu?.kind === 'overflow' ? 'is-open' : ''}`}
              title={`មើល Menu បន្ថែម (${overflowNodes.length})`}
              aria-label="មើល Menu បន្ថែម"
            >
              <span>»</span>
              <span className="bookmark-count-badge">{overflowNodes.length}</span>
            </button>
          )}
        </div>

        <div className="bookmark-bar-actions">
          {saveState === 'saving' && (
            <span className="bookmark-save-pill is-saving">កំពុងរក្សាទុក...</span>
          )}
          {saveState === 'saved' && (
            <span className="bookmark-save-pill is-saved">✓ បានរក្សាទុក</span>
          )}

          {visibleHiddenItems.length > 0 && (
            <button
              type="button"
              data-bookmark-trigger="true"
              onClick={handleToggleHiddenMenu}
              className={`bookmark-action-pill ${openMenu?.kind === 'hidden' ? 'is-open' : ''}`}
              title="បើក ឬស្ដារ Menu ដែលបានលាក់"
            >
              <AppIcon name="eye" size={13} />
              <span>លាក់ ({visibleHiddenItems.length})</span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenCustomize}
            className="bookmark-action-pill is-customize"
            title="រៀបចំលំដាប់ បង្កើត Folder លាក់ ឬប្តូរទៅ Sidebar"
          >
            <AppIcon name="sliders" size={13} />
            <span>រៀបចំ Menu</span>
          </button>
        </div>
      </nav>

      {/* Portal Dropdown Menu for Folders / Overflow / Hidden Items */}
      {openMenu &&
        portalStyle &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={menuPortalRef}
            className="bookmark-dropdown-menu"
            style={portalStyle}
            onClick={(e) => e.stopPropagation()}
          >
            {openMenu.kind === 'folder' && activeFolderMenu && (
              <>
                <div className="bookmark-dropdown-header">
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
                    <AppIcon
                      name="folder"
                      size={14}
                      style={{ color: activeFolderMenu.folder.color }}
                    />
                    <span>{activeFolderMenu.folder.name}</span>
                  </span>
                  <button
                    type="button"
                    className="bookmark-dropdown-edit-btn"
                    onClick={() => {
                      setOpenMenu(null);
                      onOpenCustomize();
                    }}
                  >
                    រៀបចំ
                  </button>
                </div>
                <div className="bookmark-dropdown-list">
                  {activeFolderMenu.items.map((item) => {
                    const isActive = isNavPathActive(pathname, item.path);
                    return (
                      <div
                        key={item.path}
                        className={`bookmark-dropdown-row ${isActive ? 'active' : ''}`}
                        draggable
                        onDragStart={(e) =>
                          handleNodeDragStart(e, `item:${item.path}`, item.path)
                        }
                        onDragEnd={handleDragEnd}
                      >
                        <Link
                          href={item.path}
                          onClick={() => setOpenMenu(null)}
                          className="bookmark-dropdown-link"
                        >
                          <span className="bookmark-pill-icon" style={{ color: item.tint }}>
                            {item.icon}
                          </span>
                          <span className="bookmark-dropdown-label">{item.name}</span>
                        </Link>
                        <div className="bookmark-dropdown-row-actions">
                          <button
                            type="button"
                            onClick={() => {
                              onMoveItemOutOfFolder(item.path);
                              if (activeFolderMenu.items.length <= 1) setOpenMenu(null);
                            }}
                            title="ដកចេញទៅរបារខាងលើ"
                            className="bookmark-mini-icon-btn"
                          >
                            <AppIcon name="external-link" size={12} />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              onHideItem(item.path);
                              if (activeFolderMenu.items.length <= 1) setOpenMenu(null);
                            }}
                            title="លាក់ Menu នេះ"
                            className="bookmark-mini-icon-btn"
                          >
                            <AppIcon name="x" size={12} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}

            {openMenu.kind === 'overflow' && (
              <>
                <div className="bookmark-dropdown-header">
                  <span>Menu បន្ថែម ({overflowNodes.length})</span>
                  <button
                    type="button"
                    className="bookmark-dropdown-edit-btn"
                    onClick={() => {
                      setOpenMenu(null);
                      onOpenCustomize();
                    }}
                  >
                    រៀបចំ
                  </button>
                </div>
                <div className="bookmark-dropdown-list">
                  {overflowNodes.map((node) => {
                    if (node.type === 'item') {
                      const isActive = isNavPathActive(pathname, node.item.path);
                      return (
                        <div
                          key={node.key}
                          className={`bookmark-dropdown-row ${isActive ? 'active' : ''}`}
                        >
                          <Link
                            href={node.item.path}
                            onClick={() => setOpenMenu(null)}
                            className="bookmark-dropdown-link"
                          >
                            <span
                              className="bookmark-pill-icon"
                              style={{ color: node.item.tint }}
                            >
                              {node.item.icon}
                            </span>
                            <span className="bookmark-dropdown-label">{node.item.name}</span>
                          </Link>
                        </div>
                      );
                    }
                    return (
                      <div key={node.key} className="bookmark-overflow-folder-block">
                        <div className="bookmark-overflow-folder-title">
                          <AppIcon
                            name="folder"
                            size={13}
                            style={{ color: node.folder.color }}
                          />
                          <span>{node.folder.name}</span>
                        </div>
                        {node.items.map((subItem) => {
                          const subActive = isNavPathActive(pathname, subItem.path);
                          return (
                            <div
                              key={subItem.path}
                              className={`bookmark-dropdown-row is-nested ${subActive ? 'active' : ''}`}
                            >
                              <Link
                                href={subItem.path}
                                onClick={() => setOpenMenu(null)}
                                className="bookmark-dropdown-link"
                              >
                                <span
                                  className="bookmark-pill-icon"
                                  style={{ color: subItem.tint }}
                                >
                                  {subItem.icon}
                                </span>
                                <span className="bookmark-dropdown-label">{subItem.name}</span>
                              </Link>
                            </div>
                          );
                        })}
                      </div>
                    );
                  })}
                </div>
              </>
            )}

            {openMenu.kind === 'hidden' && (
              <>
                <div className="bookmark-dropdown-header">
                  <span>ធាតុដែលបានលាក់ ({visibleHiddenItems.length})</span>
                  <button
                    type="button"
                    className="bookmark-dropdown-edit-btn"
                    onClick={() => {
                      setOpenMenu(null);
                      onOpenCustomize();
                    }}
                  >
                    រៀបចំ
                  </button>
                </div>
                <div className="bookmark-dropdown-list">
                  {visibleHiddenItems.map((item) => {
                    const isActive = isNavPathActive(pathname, item.path);
                    return (
                      <div
                        key={item.path}
                        className={`bookmark-dropdown-row ${isActive ? 'active' : ''}`}
                      >
                        <Link
                          href={item.path}
                          onClick={() => setOpenMenu(null)}
                          className="bookmark-dropdown-link"
                        >
                          <span className="bookmark-pill-icon" style={{ color: item.tint }}>
                            {item.icon}
                          </span>
                          <span className="bookmark-dropdown-label">{item.name}</span>
                        </Link>
                        <button
                          type="button"
                          onClick={() => {
                            onUnhideItem(item.path);
                            if (visibleHiddenItems.length <= 1) setOpenMenu(null);
                          }}
                          title="បង្ហាញលើរបារវិញ"
                          className="bookmark-unhide-chip"
                        >
                          បង្ហាញ
                        </button>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>,
          document.body
        )}
    </>
  );
}

"use client";
import { convertDriveImageLink } from '../../utils/driveLink';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import Link from 'next/link';
import { settingsService, teacherService } from '@/services/db';
import {
  APP_TYPOGRAPHY_LS_KEY,
  applyAppTypographyToDocument,
  persistAppTypographyToLocalStorage,
  sanitizeAppTypography,
} from '@/utils/appTypography';
import CustomSelectDropdown from '@/components/CustomSelectDropdown';
import { ConfirmProvider } from '@/components/ConfirmDialog';
import MobileBottomNav from '@/components/MobileBottomNav';
import DashboardStickyTableHeaders from '@/components/DashboardStickyTableHeaders';
import GlobalTableColumnResizer from '@/components/table/GlobalTableColumnResizer';
import AdminRoleSwitchModal from '@/components/AdminRoleSwitchModal';
import DesktopHeaderNavBar from '@/components/DesktopHeaderNavBar';
import NavBookmarkCustomizeModal from '@/components/NavBookmarkCustomizeModal';
import TopicPrintBellMenu from '@/components/TopicPrintBellMenu';
import AppMessengerWidget, {
  MessengerHeaderButton,
  type MessengerTeacherContact,
} from '@/components/communication/AppMessengerWidget';
import {
  ADMIN_PARTICIPANT_ID,
  type CommRole,
} from '@/services/db/communicationService';
import { useBackClose } from '@/utils/useBackClose';
import {
  createDefaultNavBookmarkLayout,
  hideNavItem,
  moveBarNodeRelative,
  moveItemIntoFolder,
  moveItemOutOfFolder,
  setDesktopNavMode,
  unhideNavItem,
  type NavBookmarkLayoutConfig,
} from '@/utils/navBookmarkLayout';
import {
  readCachedNavLayout,
  saveUserNavLayout,
  subscribeUserNavLayout,
} from '@/services/db/navLayoutService';
import {
  clearAllSessionStorage,
  findOwnTeacherProfile,
  getSavedDefaultTeacherId,
  hydrateRoleSession,
  restoreAdminFromTeacher,
  SESSION_CHANGED_EVENT,
  SESSION_STORAGE_KEYS,
  switchAdminToTeacher,
  type RoleSessionSnapshot,
  type SwitchTeacherTarget,
} from '@/utils/roleSwitchSession';
import {
  NAV_CATEGORY_LABELS,
  NAV_LINKS,
  NavCategoryKey,
  STYLE_THEME_OPTIONS,
  StyleThemeKey,
  THEME_COLOR_OPTIONS,
  isNavPathActive,
} from '@/components/DashboardNavData';

const CATEGORY_ORDER: NavCategoryKey[] = ['core', 'management', 'resources', 'system'];

function syncBodyAppearanceClasses(color: string, styleTheme: StyleThemeKey) {
  const cleaned = document.body.className
    .replace(/\btheme-\w+/g, '')
    .replace(/\bstyle-\w+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  document.body.className = `${cleaned} theme-${color} style-${styleTheme}`.trim();
}

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const [role, setRole] = useState<string | null>(null);
  const [userName, setUserName] = useState<string | null>(null);
  const [isRealAdmin, setIsRealAdmin] = useState(false);
  const [isSwitchedToTeacher, setIsSwitchedToTeacher] = useState(false);
  const [actualUserId, setActualUserId] = useState('');
  const [actualUserName, setActualUserName] = useState('');
  const [activeUserId, setActiveUserId] = useState('');
  const [activeTeacherProfileId, setActiveTeacherProfileId] = useState('');
  const [switchedTeacherProfileId, setSwitchedTeacherProfileId] = useState('');
  const [switchedTeacherName, setSwitchedTeacherName] = useState('');
  const [savedDefaultTeacherId, setSavedDefaultTeacherId] = useState('');
  const [allTeachers, setAllTeachers] = useState<any[]>([]);
  const [isRoleSwitchModalOpen, setIsRoleSwitchModalOpen] = useState(false);
  const [sessionVersion, setSessionVersion] = useState(0);
  const allKnownNavPaths = useMemo(() => NAV_LINKS.map((l) => l.path), []);
  const [navLayoutOwnerKey, setNavLayoutOwnerKey] = useState('');
  const [navLayout, setNavLayout] = useState<NavBookmarkLayoutConfig>(() =>
    createDefaultNavBookmarkLayout(NAV_LINKS.map((l) => l.path))
  );
  const [isNavCustomizeOpen, setIsNavCustomizeOpen] = useState(false);
  const [navSaveState, setNavSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const navSaveTimerRef = useRef<number | null>(null);
  const navLayoutRef = useRef<NavBookmarkLayoutConfig>(navLayout);
  navLayoutRef.current = navLayout;
  const [theme, setTheme] = useState<'dark' | 'light'>('light');
  const [themeColor, setThemeColor] = useState<string>('ocean');
  const [styleTheme, setStyleTheme] = useState<StyleThemeKey>('classic');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [barsHidden, setBarsHidden] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [schoolName, setSchoolName] = useState('សាលាអន្តរជាតិប្រេនស្តម');
  const [userPhoto, setUserPhoto] = useState<string | null>(null);
  const lastScrollYRef = useRef(0);
  const router = useRouter();
  const pathname = usePathname();

  const applySessionSnapshotToState = (snap: RoleSessionSnapshot) => {
    setRole(snap.role || null);
    setUserName(snap.userName || null);
    setIsRealAdmin(snap.isRealAdmin);
    setIsSwitchedToTeacher(snap.isSwitchedToTeacher);
    setActualUserId(snap.actualUserId);
    setActualUserName(snap.actualUserName);
    setActiveUserId(snap.userId);
    setActiveTeacherProfileId(snap.teacherProfileId);
    setSwitchedTeacherProfileId(snap.switchedTeacherProfileId);
    setSwitchedTeacherName(snap.switchedTeacherName);
    if (snap.actualUserId && typeof window !== 'undefined') {
      setSavedDefaultTeacherId(getSavedDefaultTeacherId(window.localStorage, snap.actualUserId));
    } else {
      setSavedDefaultTeacherId('');
    }
    const owner = snap.actualUserId || snap.userId || snap.actualRole || snap.role || '';
    if (owner) {
      setNavLayoutOwnerKey(owner);
    }
  };

  useEffect(() => {
    const snap = hydrateRoleSession(window.localStorage);

    if (!snap.role) {
      router.push('/');
      return;
    }
    applySessionSnapshotToState(snap);

    const owner = snap.actualUserId || snap.userId || snap.actualRole || snap.role || '';
    if (owner) {
      const cachedLayout = readCachedNavLayout(owner, allKnownNavPaths);
      if (cachedLayout) {
        setNavLayout(cachedLayout);
      }
    }

    const savedTheme = localStorage.getItem('theme') as 'dark' | 'light';
    if (savedTheme) {
      setTheme(savedTheme);
      document.body.setAttribute('data-theme', savedTheme);
    }

    const storedSchool = localStorage.getItem('schoolName');
    if (storedSchool) {
      setSchoolName(storedSchool);
    }

    const savedColor = localStorage.getItem('theme-color') || 'ocean';
    const savedStyle = (localStorage.getItem('theme-style') as StyleThemeKey) || 'classic';
    setThemeColor(savedColor);
    setStyleTheme(savedStyle);
    syncBodyAppearanceClasses(savedColor, savedStyle);

    const savedCollapsed = localStorage.getItem('sidebarCollapsed') === 'true';
    setSidebarCollapsed(savedCollapsed);

    try {
      const cachedTypo = localStorage.getItem(APP_TYPOGRAPHY_LS_KEY);
      if (cachedTypo) {
        applyAppTypographyToDocument(sanitizeAppTypography(JSON.parse(cachedTypo)));
      }
    } catch {}

    const unsubGlobalTypo = settingsService.subscribeOne('global', (data) => {
      if (data?.appTypography) {
        const cfg = sanitizeAppTypography(data.appTypography);
        applyAppTypographyToDocument(cfg);
        persistAppTypographyToLocalStorage(cfg);
      }
    });

    let unsubTeachers: (() => void) | undefined;
    if (snap.role === 'teacher' || snap.role === 'admin' || snap.isRealAdmin) {
      unsubTeachers = teacherService.subscribeAll((teachers) => {
        setAllTeachers(teachers);
      });
    }

    const handleSessionChanged = () => {
      const nextSnap = hydrateRoleSession(window.localStorage);
      if (!nextSnap.role) {
        router.push('/');
        return;
      }
      applySessionSnapshotToState(nextSnap);
      const nextOwner =
        nextSnap.actualUserId || nextSnap.userId || nextSnap.actualRole || nextSnap.role || '';
      if (nextOwner) {
        const cachedNextLayout = readCachedNavLayout(nextOwner, allKnownNavPaths);
        setNavLayout(
          cachedNextLayout || createDefaultNavBookmarkLayout(allKnownNavPaths)
        );
      }
      setIsRoleSwitchModalOpen(false);
      setMobileMenuOpen(false);
      setSessionVersion((v) => v + 1);
    };

    window.addEventListener(SESSION_CHANGED_EVENT, handleSessionChanged);

    return () => {
      window.removeEventListener(SESSION_CHANGED_EVENT, handleSessionChanged);
      unsubGlobalTypo();
      unsubTeachers?.();
    };
  }, [router, allKnownNavPaths]);

  useEffect(() => {
    if (!navLayoutOwnerKey) return;
    return subscribeUserNavLayout(navLayoutOwnerKey, allKnownNavPaths, (cfg) => {
      setNavLayout(cfg);
    });
  }, [navLayoutOwnerKey, allKnownNavPaths]);

  useEffect(() => {
    return () => {
      if (navSaveTimerRef.current) window.clearTimeout(navSaveTimerRef.current);
    };
  }, []);

  const updateNavLayout = (
    nextOrUpdater:
      | NavBookmarkLayoutConfig
      | ((prev: NavBookmarkLayoutConfig) => NavBookmarkLayoutConfig)
  ) => {
    const current = navLayoutRef.current;
    const next =
      typeof nextOrUpdater === 'function' ? nextOrUpdater(current) : nextOrUpdater;
    const modeChanged = next.desktopMode !== current.desktopMode;
    setNavLayout(next);
    navLayoutRef.current = next;

    if (modeChanged && typeof window !== 'undefined') {
      window.requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
    }

    if (!navLayoutOwnerKey) return;
    if (navSaveTimerRef.current) {
      window.clearTimeout(navSaveTimerRef.current);
      navSaveTimerRef.current = null;
    }
    setNavSaveState('saving');
    saveUserNavLayout(navLayoutOwnerKey, next)
      .then(() => {
        setNavSaveState('saved');
        navSaveTimerRef.current = window.setTimeout(() => {
          setNavSaveState('idle');
          navSaveTimerRef.current = null;
        }, 2200);
      })
      .catch((err) => {
        console.warn('[NavLayout] Save failed:', err);
        setNavSaveState('error');
        navSaveTimerRef.current = window.setTimeout(() => {
          setNavSaveState('idle');
          navSaveTimerRef.current = null;
        }, 3200);
      });
  };

  const ownAdminTeacherProfile = useMemo(() => {
    if (!isRealAdmin) return null;
    return findOwnTeacherProfile(
      allTeachers,
      actualUserId,
      actualUserName,
      savedDefaultTeacherId
    );
  }, [isRealAdmin, allTeachers, actualUserId, actualUserName, savedDefaultTeacherId]);

  useEffect(() => {
    if (!role || role === 'student') {
      setUserPhoto(null);
      return;
    }
    if (isSwitchedToTeacher) {
      if (switchedTeacherProfileId && switchedTeacherProfileId !== '__self__') {
        const matched = allTeachers.find((t: any) => t?.id === switchedTeacherProfileId);
        setUserPhoto(matched?.photo || null);
      } else {
        setUserPhoto(ownAdminTeacherProfile?.photo || null);
      }
      return;
    }

    if (allTeachers.length === 0) return;

    const activeUid = typeof window !== 'undefined' ? window.localStorage.getItem('userId') || '' : '';
    const savedProfileId =
      typeof window !== 'undefined'
        ? window.localStorage.getItem(SESSION_STORAGE_KEYS.teacherProfileId) || ''
        : '';
    const activeName = userName || '';
    const foundProfile =
      (savedProfileId && allTeachers.find((data: any) => data?.id === savedProfileId)) ||
      (activeUid && allTeachers.find((data: any) => data?.linkedUserId === activeUid)) ||
      (activeName && allTeachers.find((data: any) => data?.fullName === activeName)) ||
      null;
    if (foundProfile) {
      setUserPhoto(foundProfile.photo || null);
      localStorage.setItem(SESSION_STORAGE_KEYS.teacherProfileId, foundProfile.id);
      if (isRealAdmin) {
        localStorage.setItem(SESSION_STORAGE_KEYS.actualTeacherProfileId, foundProfile.id);
      }
    } else if (isRealAdmin && ownAdminTeacherProfile) {
      setUserPhoto(ownAdminTeacherProfile.photo || null);
      localStorage.setItem(SESSION_STORAGE_KEYS.teacherProfileId, ownAdminTeacherProfile.id);
      localStorage.setItem(SESSION_STORAGE_KEYS.actualTeacherProfileId, ownAdminTeacherProfile.id);
    } else {
      setUserPhoto(null);
      localStorage.removeItem(SESSION_STORAGE_KEYS.teacherProfileId);
    }
  }, [
    role,
    isRealAdmin,
    isSwitchedToTeacher,
    switchedTeacherProfileId,
    allTeachers,
    userName,
    ownAdminTeacherProfile,
  ]);

  // Reveal bars cleanly when changing pages or opening mobile menu
  useEffect(() => {
    setBarsHidden(false);
    lastScrollYRef.current = typeof window !== 'undefined' ? window.scrollY : 0;
  }, [pathname, mobileMenuOpen]);

  useBackClose(mobileMenuOpen, () => setMobileMenuOpen(false), 'layout:mobile-menu');

  // Smooth auto-hide header & bottom bar when scrolling down; reveal on scroll up or top
  useEffect(() => {
    let ticking = false;

    const onScroll = () => {
      if (ticking) return;
      ticking = true;

      window.requestAnimationFrame(() => {
        ticking = false;
        if (mobileMenuOpen) {
          setBarsHidden(false);
          return;
        }
        const currentY = Math.max(0, window.scrollY || window.pageYOffset || 0);
        if (currentY <= 24) {
          setBarsHidden(false);
          lastScrollYRef.current = currentY;
          return;
        }
        const delta = currentY - lastScrollYRef.current;
        if (delta > 12 && currentY > 56) {
          setBarsHidden(true);
          lastScrollYRef.current = currentY;
        } else if (delta < -10) {
          setBarsHidden(false);
          lastScrollYRef.current = currentY;
        }
      });
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [mobileMenuOpen]);

  const toggleTheme = () => {
    const newTheme = theme === 'dark' ? 'light' : 'dark';
    setTheme(newTheme);
    document.body.setAttribute('data-theme', newTheme);
    localStorage.setItem('theme', newTheme);
  };

  const handleThemeColorChange = (newColor: string) => {
    setThemeColor(newColor);
    localStorage.setItem('theme-color', newColor);
    syncBodyAppearanceClasses(newColor, styleTheme);
  };

  const handleStyleThemeChange = (newStyle: StyleThemeKey) => {
    setStyleTheme(newStyle);
    localStorage.setItem('theme-style', newStyle);
    syncBodyAppearanceClasses(themeColor, newStyle);
  };

  const toggleSidebarCollapse = () => {
    const next = !sidebarCollapsed;
    setSidebarCollapsed(next);
    localStorage.setItem('sidebarCollapsed', String(next));
  };

  const handleSwitchToTeacher = (target: SwitchTeacherTarget, rememberAsDefault = false) => {
    if (!isRealAdmin) return;
    const nextSnap = switchAdminToTeacher(window.localStorage, target, { rememberAsDefault });
    applySessionSnapshotToState(nextSnap);
    setIsRoleSwitchModalOpen(false);
    setMobileMenuOpen(false);

    const teacherAllowedOnPath =
      pathname.startsWith('/dashboard/view/') ||
      NAV_LINKS.some((link) => link.roles.includes('teacher') && isNavPathActive(pathname, link.path));

    if (!teacherAllowedOnPath) {
      router.push('/dashboard');
    }
    setSessionVersion((v) => v + 1);
  };

  const handleQuickSwitchToTeacher = () => {
    if (!isRealAdmin) return;
    if (ownAdminTeacherProfile) {
      handleSwitchToTeacher(
        {
          id: ownAdminTeacherProfile.id,
          fullName: ownAdminTeacherProfile.fullName || actualUserName || 'គ្រូបង្រៀន',
          linkedUserId: ownAdminTeacherProfile.linkedUserId || actualUserId,
          photo: ownAdminTeacherProfile.photo,
        },
        false
      );
      return;
    }
    setMobileMenuOpen(false);
    setIsRoleSwitchModalOpen(true);
  };

  const handleRestoreAdmin = () => {
    if (!isRealAdmin) return;
    const nextSnap = restoreAdminFromTeacher(
      window.localStorage,
      ownAdminTeacherProfile?.id || null
    );
    applySessionSnapshotToState(nextSnap);
    setIsRoleSwitchModalOpen(false);
    setMobileMenuOpen(false);
    setSessionVersion((v) => v + 1);
  };

  const handleLogout = () => {
    clearAllSessionStorage(window.localStorage);
    router.push('/');
  };

  const commTeachers = useMemo<MessengerTeacherContact[]>(() => {
    return (allTeachers || [])
      .filter((t) => t && t.id)
      .map((t) => ({
        id: String(t.id),
        fullName: String(t.fullName || t.name || 'គ្រូបង្រៀន'),
        photo: t.photo ? String(t.photo) : undefined,
        subject: t.subject ? String(t.subject) : undefined,
      }));
  }, [allTeachers]);

  const commVisible = role === 'admin' || role === 'teacher';
  const commRole: CommRole = role === 'admin' ? 'admin' : 'teacher';

  const commParticipantId = useMemo(() => {
    if (commRole === 'admin') return ADMIN_PARTICIPANT_ID;
    if (isSwitchedToTeacher && switchedTeacherProfileId) {
      return switchedTeacherProfileId;
    }
    if (activeTeacherProfileId) return activeTeacherProfileId;
    const matched = (allTeachers || []).find(
      (t) =>
        (activeUserId && t.linkedUserId && String(t.linkedUserId) === String(activeUserId)) ||
        (userName && t.fullName && String(t.fullName).trim() === String(userName).trim())
    );
    if (matched?.id) return String(matched.id);
    return activeUserId || userName || '';
  }, [
    commRole,
    isSwitchedToTeacher,
    switchedTeacherProfileId,
    activeTeacherProfileId,
    allTeachers,
    activeUserId,
    userName,
  ]);

  const commActorName =
    commRole === 'admin'
      ? actualUserName || userName || 'Admin'
      : switchedTeacherName || userName || 'គ្រូបង្រៀន';

  if (!role) return null;

  const roleKhmer = role === 'admin' ? 'អ្នកគ្រប់គ្រង' : role === 'teacher' ? 'គ្រូបង្រៀន' : 'សិស្ស';
  const allowedLinks = NAV_LINKS.filter((link) => link.roles.includes(role));
  const currentNavItem = allowedLinks.find((item) => isNavPathActive(pathname, item.path));
  const activeTint = currentNavItem?.tint || '#3b82f6';

  return (
    <ConfirmProvider>
      <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100dvh' }}>
        {/* Modern Colorful Auto-Hide Mobile Header */}
        <header className={`mobile-header no-print ${barsHidden && !mobileMenuOpen ? 'bars-hidden' : ''}`}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', minWidth: 0, flex: 1 }}>
            <button
              type="button"
              className="mobile-header-menu-btn"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="បើកម៉ឺនុយ"
            >
              <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
                <line x1="3" y1="7" x2="21" y2="7" />
                <line x1="3" y1="12" x2="17" y2="12" />
                <line x1="3" y1="17" x2="21" y2="17" />
              </svg>
            </button>

            {currentNavItem && (
              <span
                className="mobile-header-page-badge"
                style={{
                  background: `${activeTint}18`,
                  color: activeTint,
                  border: `1px solid ${activeTint}30`,
                }}
              >
                {currentNavItem.icon}
              </span>
            )}

            <div style={{ minWidth: 0, flex: 1 }}>
              <div className="mobile-header-title">
                {currentNavItem?.name || schoolName}
              </div>
              <div className="mobile-header-subtitle">{schoolName}</div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexShrink: 0 }}>
            {isRealAdmin && (
              <button
                type="button"
                onClick={isSwitchedToTeacher ? handleRestoreAdmin : handleQuickSwitchToTeacher}
                className={`mobile-header-role-pill ${isSwitchedToTeacher ? 'is-teacher-mode' : ''}`}
                title={
                  isSwitchedToTeacher
                    ? 'ត្រឡប់ទៅរបៀប Admin'
                    : 'ប្តូរទៅប្រើជារបៀបគ្រូបង្រៀន'
                }
              >
                <span>{isSwitchedToTeacher ? 'Admin' : 'គ្រូ'}</span>
              </button>
            )}
            <MessengerHeaderButton
              visible={commVisible}
              role={commRole}
              participantId={commParticipantId}
              teachers={commTeachers}
              variant="mobile-header"
            />
            <TopicPrintBellMenu
              visible={commVisible}
              role={commRole}
              participantId={commParticipantId}
              actorName={commActorName}
              isActingAsTeacher={isRealAdmin && isSwitchedToTeacher}
              variant="mobile-header"
            />
            <button
              type="button"
              onClick={toggleTheme}
              className="mobile-header-icon-btn"
              title="ប្តូរពន្លឺ (Theme)"
              aria-label="ប្តូរពន្លឺ"
            >
              {theme === 'dark' ? (
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="#f59e0b" strokeWidth="2.2">
                  <circle cx="12" cy="12" r="5" />
                  <line x1="12" y1="1" x2="12" y2="3" />
                  <line x1="12" y1="21" x2="12" y2="23" />
                  <line x1="4.22" y1="4.22" x2="5.64" y2="5.64" />
                  <line x1="18.36" y1="18.36" x2="19.78" y2="19.78" />
                  <line x1="1" y1="12" x2="3" y2="12" />
                  <line x1="21" y1="12" x2="23" y2="12" />
                  <line x1="4.22" y1="19.78" x2="5.64" y2="18.36" />
                  <line x1="18.36" y1="5.64" x2="19.78" y2="4.22" />
                </svg>
              ) : (
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1">
                  <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
                </svg>
              )}
            </button>

            {role === 'student' ? (
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="mobile-header-avatar-btn"
                aria-label="គណនី និងម៉ឺនុយ"
              >
                {userPhoto ? (
                  <img src={convertDriveImageLink(userPhoto)} alt={userName || ''} className="mobile-header-avatar-img" />
                ) : (
                  <span className="mobile-header-avatar-fallback">
                    {(userName || 'U').charAt(0).toUpperCase()}
                  </span>
                )}
              </button>
            ) : (
              <Link
                href="/dashboard/teachers"
                onClick={() => setMobileMenuOpen(false)}
                className="mobile-header-avatar-btn"
                aria-label="ព័ត៌មានគ្រូ និងប្រវត្តិរូប"
              >
                {userPhoto ? (
                  <img src={convertDriveImageLink(userPhoto)} alt={userName || ''} className="mobile-header-avatar-img" />
                ) : (
                  <span className="mobile-header-avatar-fallback">
                    {(userName || 'U').charAt(0).toUpperCase()}
                  </span>
                )}
              </Link>
            )}
          </div>
        </header>

        <div style={{ display: 'flex', flex: 1 }}>
          {/* Categorized Collapsible Desktop Sidebar (when user picks Sidebar mode) */}
          {navLayout.desktopMode === 'sidebar' && (
          <aside className={`desktop-sidebar no-print ${sidebarCollapsed ? 'collapsed' : ''}`}>
            <div className="sidebar-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', minWidth: 0 }}>
                <div className="sidebar-brand-icon">
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M22 10v6M2 10l10-5 10 5-10 5z" />
                    <path d="M6 12v5c3 3 9 3 12 0v-5" />
                  </svg>
                </div>
                {!sidebarCollapsed && (
                  <div style={{ minWidth: 0 }}>
                    <h2 style={{ fontSize: '0.95rem', margin: 0, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {schoolName}
                    </h2>
                    <p style={{ fontSize: '0.78rem', margin: 0, opacity: 0.78 }}>ប្រព័ន្ធគ្រប់គ្រង</p>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={toggleSidebarCollapse}
                className="sidebar-collapse-btn"
                title={sidebarCollapsed ? 'ពង្រីក Sidebar' : 'បង្រួម Sidebar'}
                aria-label={sidebarCollapsed ? 'ពង្រីក Sidebar' : 'បង្រួម Sidebar'}
              >
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  style={{ transform: sidebarCollapsed ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }}
                >
                  <polyline points="15 18 9 12 15 6" />
                </svg>
              </button>
            </div>

            <div className="user-profile" style={{ flexDirection: 'column', alignItems: 'stretch', gap: '0.55rem' }}>
              <Link
                href={role === 'student' ? '/dashboard' : '/dashboard/teachers'}
                title={userName || ''}
                style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', textDecoration: 'none', color: 'inherit', width: '100%', justifyContent: sidebarCollapsed ? 'center' : 'flex-start' }}
              >
                {userPhoto ? (
                  <img
                    src={convertDriveImageLink(userPhoto)}
                    alt={userName || ''}
                    style={{ width: '40px', height: '40px', borderRadius: '50%', objectFit: 'cover', flexShrink: 0 }}
                  />
                ) : (
                  <div className="avatar" style={{ width: '40px', height: '40px', borderRadius: '50%', flexShrink: 0 }}>
                    {userName?.charAt(0).toUpperCase()}
                  </div>
                )}
                {!sidebarCollapsed && (
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 600, fontSize: '0.96rem', textTransform: 'capitalize', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {userName}
                    </div>
                    <div style={{ fontSize: '0.8rem', opacity: 0.78 }}>{roleKhmer}</div>
                  </div>
                )}
              </Link>

              {isRealAdmin && (
                <div style={{ display: 'flex', gap: '0.35rem', justifyContent: sidebarCollapsed ? 'center' : 'flex-start' }}>
                  <button
                    type="button"
                    onClick={isSwitchedToTeacher ? handleRestoreAdmin : handleQuickSwitchToTeacher}
                    title={isSwitchedToTeacher ? 'ត្រឡប់ទៅ Admin' : 'ប្តូរទៅជាគ្រូបង្រៀន'}
                    style={{
                      flex: sidebarCollapsed ? undefined : 1,
                      padding: sidebarCollapsed ? '0.38rem' : '0.35rem 0.55rem',
                      borderRadius: '8px',
                      border: isSwitchedToTeacher
                        ? '1px solid rgba(251, 191, 36, 0.55)'
                        : '1px solid rgba(255, 255, 255, 0.22)',
                      background: isSwitchedToTeacher
                        ? 'rgba(245, 158, 11, 0.25)'
                        : 'rgba(255, 255, 255, 0.12)',
                      color: '#ffffff',
                      fontSize: '0.74rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '0.3rem',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3">
                      <polyline points="23 4 23 10 17 10" />
                      <polyline points="1 20 1 14 7 14" />
                      <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" />
                    </svg>
                    {!sidebarCollapsed && (
                      <span>{isSwitchedToTeacher ? 'ត្រឡប់ទៅ Admin' : 'ប្តូរទៅគ្រូ'}</span>
                    )}
                  </button>
                  {!sidebarCollapsed && (
                    <button
                      type="button"
                      onClick={() => setIsRoleSwitchModalOpen(true)}
                      title="ជ្រើសរើសគណនីគ្រូសម្រាប់ Test"
                      style={{
                        padding: '0.35rem 0.5rem',
                        borderRadius: '8px',
                        border: '1px solid rgba(255, 255, 255, 0.22)',
                        background: 'rgba(255, 255, 255, 0.12)',
                        color: '#ffffff',
                        fontSize: '0.74rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      ▾
                    </button>
                  )}
                </div>
              )}
            </div>

            <nav className="nav-menu">
              {CATEGORY_ORDER.map((cat) => {
                const items = allowedLinks.filter((item) => item.category === cat);
                if (items.length === 0) return null;
                return (
                  <div key={cat} className="nav-group">
                    {!sidebarCollapsed && (
                      <div className="nav-group-label">{NAV_CATEGORY_LABELS[cat]}</div>
                    )}
                    {items.map((link) => {
                      const isActive = isNavPathActive(pathname, link.path);
                      return (
                        <Link
                          key={link.path}
                          href={link.path}
                          title={link.name}
                          className={`nav-link ${isActive ? 'active' : ''}`}
                        >
                          {link.icon}
                          {!sidebarCollapsed && <span className="nav-link-text">{link.name}</span>}
                        </Link>
                      );
                    })}
                  </div>
                );
              })}
            </nav>

            <div className="sidebar-footer">
              <button
                type="button"
                className="nav-link"
                style={{ background: 'none', border: 'none', width: '100%', cursor: 'pointer' }}
                title="ចាកចេញ"
                onClick={handleLogout}
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                  <polyline points="16 17 21 12 16 7" />
                  <line x1="21" y1="12" x2="9" y2="12" />
                </svg>
                {!sidebarCollapsed && <span>ចាកចេញ</span>}
              </button>
            </div>
          </aside>
          )}

          <main className="dashboard-main" style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
            {navLayout.desktopMode === 'header' ? (
              <DesktopHeaderNavBar
                schoolName={schoolName}
                userName={userName}
                userPhoto={userPhoto}
                role={role}
                roleKhmer={roleKhmer}
                pathname={pathname}
                allowedLinks={allowedLinks}
                layoutConfig={navLayout}
                saveState={navSaveState}
                theme={theme}
                themeColor={themeColor}
                styleTheme={styleTheme}
                onToggleTheme={toggleTheme}
                onChangeThemeColor={handleThemeColorChange}
                onChangeStyleTheme={handleStyleThemeChange}
                onLogout={handleLogout}
                isRealAdmin={isRealAdmin}
                isSwitchedToTeacher={isSwitchedToTeacher}
                onQuickSwitchRole={
                  isSwitchedToTeacher ? handleRestoreAdmin : handleQuickSwitchToTeacher
                }
                onOpenRoleSwitchModal={() => setIsRoleSwitchModalOpen(true)}
                commVisible={commVisible}
                commRole={commRole}
                commParticipantId={commParticipantId}
                commActorName={commActorName}
                commTeachers={commTeachers}
                onSwitchToSidebar={() =>
                  updateNavLayout((prev) => setDesktopNavMode(prev, 'sidebar'))
                }
                onOpenCustomize={() => setIsNavCustomizeOpen(true)}
                onMoveBarNode={(sourceKey, targetKey, position) =>
                  updateNavLayout((prev) =>
                    moveBarNodeRelative(prev, sourceKey, targetKey, position)
                  )
                }
                onDropItemIntoFolder={(itemPath, folderId) =>
                  updateNavLayout((prev) => moveItemIntoFolder(prev, itemPath, folderId))
                }
                onMoveItemOutOfFolder={(itemPath) =>
                  updateNavLayout((prev) => moveItemOutOfFolder(prev, itemPath))
                }
                onHideItem={(itemPath) =>
                  updateNavLayout((prev) => hideNavItem(prev, itemPath))
                }
                onUnhideItem={(itemPath) =>
                  updateNavLayout((prev) => unhideNavItem(prev, itemPath))
                }
              />
            ) : (
            <div className="top-header no-print">
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  onClick={() =>
                    updateNavLayout((prev) => setDesktopNavMode(prev, 'header'))
                  }
                  className="desktop-utility-btn"
                  title="ប្តូរទៅប្រើ Menu នៅរបារខាងលើ (Bookmark Bar)"
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1">
                    <rect x="3" y="3" width="18" height="18" rx="2" />
                    <line x1="3" y1="9" x2="21" y2="9" />
                  </svg>
                  <span>របារខាងលើ</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsNavCustomizeOpen(true)}
                  className="desktop-utility-btn"
                  title="រៀបចំលំដាប់ Menu និង Folder"
                >
                  <span>រៀបចំ Menu</span>
                </button>
                {isRealAdmin && (
                  <div
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      borderRadius: '10px',
                      overflow: 'hidden',
                      border: isSwitchedToTeacher
                        ? '1px solid rgba(245, 158, 11, 0.55)'
                        : '1px solid rgba(139, 92, 246, 0.4)',
                      background: isSwitchedToTeacher
                        ? 'rgba(245, 158, 11, 0.14)'
                        : 'rgba(139, 92, 246, 0.12)',
                    }}
                  >
                    <button
                      type="button"
                      onClick={isSwitchedToTeacher ? handleRestoreAdmin : handleQuickSwitchToTeacher}
                      style={{
                        padding: '0.42rem 0.75rem',
                        border: 'none',
                        background: 'transparent',
                        color: isSwitchedToTeacher ? '#d97706' : '#7c3aed',
                        fontWeight: 700,
                        fontSize: '0.82rem',
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.35rem',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                        <polyline points="23 4 23 10 17 10" />
                        <polyline points="1 20 1 14 7 14" />
                        <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" />
                      </svg>
                      <span>{isSwitchedToTeacher ? 'ត្រឡប់ទៅ Admin' : 'ប្តូរទៅគ្រូ'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsRoleSwitchModalOpen(true)}
                      title="ជ្រើសរើសប្រវត្តិរូបគ្រូបង្រៀន"
                      style={{
                        padding: '0.42rem 0.58rem',
                        border: 'none',
                        borderLeft: isSwitchedToTeacher
                          ? '1px solid rgba(245, 158, 11, 0.35)'
                          : '1px solid rgba(139, 92, 246, 0.25)',
                        background: 'transparent',
                        color: isSwitchedToTeacher ? '#d97706' : '#7c3aed',
                        fontWeight: 700,
                        fontSize: '0.78rem',
                        cursor: 'pointer',
                      }}
                    >
                      {isSwitchedToTeacher ? 'ប្តូរគ្រូ ▾' : '▾'}
                    </button>
                  </div>
                )}
                <CustomSelectDropdown
                  value={styleTheme}
                  onChange={(val) => handleStyleThemeChange(val as StyleThemeKey)}
                  searchable={false}
                  menuMinWidth={165}
                  style={{ width: 'auto', minWidth: '138px', padding: '0.4rem 0.75rem', background: 'var(--card-bg)' }}
                  options={STYLE_THEME_OPTIONS.map((o) => ({ value: o.value, label: `Theme: ${o.label}` }))}
                />
                <CustomSelectDropdown
                  value={themeColor}
                  onChange={handleThemeColorChange}
                  searchable={false}
                  menuMinWidth={140}
                  style={{ width: 'auto', minWidth: '115px', padding: '0.4rem 0.75rem', background: 'var(--card-bg)' }}
                  options={THEME_COLOR_OPTIONS.map((o) => ({ value: o.value, label: o.label }))}
                />
                <MessengerHeaderButton
                  visible={commVisible}
                  role={commRole}
                  participantId={commParticipantId}
                  teachers={commTeachers}
                  variant="top-header"
                />
                <TopicPrintBellMenu
                  visible={commVisible}
                  role={commRole}
                  participantId={commParticipantId}
                  actorName={commActorName}
                  isActingAsTeacher={isRealAdmin && isSwitchedToTeacher}
                  variant="top-header"
                />
                <button onClick={toggleTheme} className="theme-toggle-btn" title="ប្តូរពន្លឺ (Theme)">
                  {theme === 'dark' ? (
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <circle cx="12" cy="12" r="5" />
                      <line x1="12" y1="1" x2="12" y2="3" />
                      <line x1="12" y1="21" x2="12" y2="23" />
                      <line x1="4.22" y1="4.22" x2="5.64" y2="5.64" />
                      <line x1="18.36" y1="18.36" x2="19.78" y2="19.78" />
                      <line x1="1" y1="12" x2="3" y2="12" />
                      <line x1="21" y1="12" x2="23" y2="12" />
                      <line x1="4.22" y1="19.78" x2="5.64" y2="18.36" />
                      <line x1="18.36" y1="5.64" x2="19.78" y2="4.22" />
                    </svg>
                  ) : (
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
                    </svg>
                  )}
                </button>
              </div>
            </div>
            )}
            {isRealAdmin && isSwitchedToTeacher && (
              <div className="admin-role-switch-banner no-print">
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', minWidth: 0, flexWrap: 'wrap' }}>
                  <span className="admin-role-switch-pill">
                    របៀបគ្រូបង្រៀន
                  </span>
                  <span style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                    កំពុងប្រើក្នុងនាម៖ {switchedTeacherName || userName || actualUserName}
                  </span>
                  <span
                    style={{
                      fontSize: '0.72rem',
                      fontWeight: 700,
                      padding: '0.14rem 0.5rem',
                      borderRadius: '999px',
                      background:
                        ownAdminTeacherProfile && ownAdminTeacherProfile.id === switchedTeacherProfileId
                          ? 'rgba(139, 92, 246, 0.16)'
                          : 'rgba(14, 165, 233, 0.14)',
                      color:
                        ownAdminTeacherProfile && ownAdminTeacherProfile.id === switchedTeacherProfileId
                          ? '#7c3aed'
                          : '#0284c7',
                    }}
                  >
                    {ownAdminTeacherProfile && ownAdminTeacherProfile.id === switchedTeacherProfileId
                      ? 'ថ្នាក់របស់ខ្ញុំ'
                      : 'សាកល្បង (Test)'}
                  </span>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexShrink: 0 }}>
                  <button
                    type="button"
                    onClick={() => setIsRoleSwitchModalOpen(true)}
                    style={{
                      padding: '0.35rem 0.7rem',
                      borderRadius: '8px',
                      border: '1px solid var(--border-color)',
                      background: 'var(--main-bg)',
                      color: 'var(--text-primary)',
                      fontSize: '0.76rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    ប្តូរគ្រូផ្សេង
                  </button>
                  <button
                    type="button"
                    onClick={handleRestoreAdmin}
                    style={{
                      padding: '0.35rem 0.8rem',
                      borderRadius: '8px',
                      border: 'none',
                      background: 'linear-gradient(135deg, #f59e0b, #ea580c)',
                      color: '#ffffff',
                      fontSize: '0.76rem',
                      fontWeight: 800,
                      cursor: 'pointer',
                    }}
                  >
                    ត្រឡប់ទៅ Admin
                  </button>
                </div>
              </div>
            )}
            <div className="dashboard-content">
              <DashboardStickyTableHeaders />
              <GlobalTableColumnResizer />
              <React.Fragment key={sessionVersion}>{children}</React.Fragment>
            </div>
          </main>
        </div>

        {/* Modern Floating Colorful Bottom Bar + App Grid Sheet */}
        <MobileBottomNav
          role={role}
          roleKhmer={roleKhmer}
          userName={userName}
          userPhoto={userPhoto}
          pathname={pathname}
          allowedLinks={allowedLinks}
          isMenuOpen={mobileMenuOpen}
          barsHidden={barsHidden}
          onOpenMenu={() => setMobileMenuOpen(true)}
          onCloseMenu={() => setMobileMenuOpen(false)}
          theme={theme}
          onToggleTheme={toggleTheme}
          themeColor={themeColor}
          onChangeThemeColor={handleThemeColorChange}
          styleTheme={styleTheme}
          onChangeStyleTheme={handleStyleThemeChange}
          onLogout={handleLogout}
          isRealAdmin={isRealAdmin}
          isSwitchedToTeacher={isSwitchedToTeacher}
          switchedTeacherName={switchedTeacherName}
          onQuickSwitchRole={isSwitchedToTeacher ? handleRestoreAdmin : handleQuickSwitchToTeacher}
          onOpenRoleSwitchModal={() => {
            setMobileMenuOpen(false);
            setIsRoleSwitchModalOpen(true);
          }}
        />
        <AdminRoleSwitchModal
          isOpen={isRoleSwitchModalOpen}
          onClose={() => setIsRoleSwitchModalOpen(false)}
          teachers={allTeachers}
          actualAdminName={actualUserName}
          actualAdminUserId={actualUserId}
          ownTeacherProfile={ownAdminTeacherProfile}
          savedDefaultTeacherId={savedDefaultTeacherId}
          isSwitchedToTeacher={isSwitchedToTeacher}
          activeSwitchedTeacherId={switchedTeacherProfileId}
          onSelectTeacher={handleSwitchToTeacher}
          onRestoreAdmin={handleRestoreAdmin}
        />
        <NavBookmarkCustomizeModal
          isOpen={isNavCustomizeOpen}
          onClose={() => setIsNavCustomizeOpen(false)}
          config={navLayout}
          allowedLinks={allowedLinks}
          saveState={navSaveState}
          onChangeConfig={updateNavLayout}
          onResetDefault={() =>
            updateNavLayout(createDefaultNavBookmarkLayout(allKnownNavPaths))
          }
        />
        <AppMessengerWidget
          visible={commVisible}
          role={commRole}
          participantId={commParticipantId}
          actorName={commActorName}
          isActingAsTeacher={isRealAdmin && isSwitchedToTeacher}
          teachers={commTeachers}
        />
      </div>
    </ConfirmProvider>
  );
}

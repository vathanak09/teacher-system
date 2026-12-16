"use client";

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { AppIcon } from '@/components/AppIcons';
import SearchClearButton from '@/components/SearchClearButton';
import { convertDriveImageLink } from '@/utils/driveLink';
import { useBackClose } from '@/utils/useBackClose';
import {
  classService,
  lessonService,
  methodologyService,
  studentService,
} from '@/services/db';
import {
  ADMIN_PARTICIPANT_ID,
  BROADCAST_CONVERSATION_ID,
  ChatAppRef,
  ChatConversationMeta,
  ChatMessageItem,
  ChatRefKind,
  CommRole,
  OPEN_MESSENGER_EVENT,
  OpenMessengerEventDetail,
  buildDirectConversationId,
  dispatchOpenMessenger,
  isConversationUnreadForUser,
  markConversationRead,
  sanitizeRtdbKey,
  sendChatMessage,
  subscribeAllChatMeta,
  subscribeConversationMessages,
} from '@/services/db/communicationService';

export interface MessengerTeacherContact {
  id: string;
  fullName: string;
  photo?: string;
  subject?: string;
}

interface ContactEntry {
  id: string; // conversationId
  peerId: string; // 'admin' | teacherId | 'broadcast'
  kind: 'direct' | 'broadcast';
  name: string;
  subtitle: string;
  photo?: string;
  pinned?: boolean;
  readOnly?: boolean;
}

interface QuickLessonItem {
  id: string;
  postCode: string;
  title: string;
  collectionName: 'lessons' | 'methodologies';
}

interface QuickClassItem {
  id: string;
  className: string;
  classCode?: string;
  teacherName?: string;
}

interface QuickStudentItem {
  id: string;
  studentId?: string;
  fullName: string;
  englishName?: string;
  className?: string;
}

const AUTO_POPUP_MUTED_KEY = 'bsis_chat_auto_popup_muted_v1';
const AUTO_POPPED_TS_SESSION_KEY = 'bsis_chat_autopopped_ts_v1';

const APP_QUICK_FEATURES: ChatAppRef[] = [
  {
    kind: 'attendance',
    id: 'feat_attendance',
    title: 'ស្រង់វត្តមានសិស្ស',
    subtitle: 'ទំព័រវត្តមានប្រចាំថ្ងៃ',
    href: '/dashboard/attendance',
  },
  {
    kind: 'attendance',
    id: 'feat_attendance_report',
    title: 'របាយការណ៍សិស្សអវត្តមាន',
    subtitle: 'ប្រចាំថ្ងៃ / សប្តាហ៍ / ខែ',
    href: '/dashboard/attendance/report',
  },
  {
    kind: 'scores',
    id: 'feat_scores',
    title: 'បញ្ចូលពិន្ទុប្រចាំខែ',
    subtitle: 'តារាងពិន្ទុ និងចំណាត់ថ្នាក់',
    href: '/dashboard/scores',
  },
  {
    kind: 'teacher_tracking',
    id: 'feat_tracking',
    title: 'តាមដានការងារគ្រូបង្រៀន',
    subtitle: 'Topic, កិច្ចការផ្ទះ, វីដេអូ, វិញ្ញាសា',
    href: '/dashboard/teacher-tracking',
  },
  {
    kind: 'feature',
    id: 'feat_lessons',
    title: 'បណ្ណាល័យមេរៀន (Lessons)',
    subtitle: 'ស្វែងរកមេរៀនតាមកូដ #',
    href: '/dashboard/lessons',
  },
  {
    kind: 'feature',
    id: 'feat_classes',
    title: 'គ្រប់គ្រងថ្នាក់រៀន',
    subtitle: 'បញ្ជីថ្នាក់ សិស្ស និងកំណត់ត្រាមេរៀន',
    href: '/dashboard/classes',
  },
  {
    kind: 'feature',
    id: 'feat_schedule',
    title: 'កាលវិភាគបង្រៀន',
    subtitle: 'ម៉ោង និងបន្ទប់រៀន',
    href: '/dashboard/schedule',
  },
  {
    kind: 'feature',
    id: 'feat_payments',
    title: 'ការបង់ប្រាក់សិក្សា',
    subtitle: 'បញ្ជីបង់ប្រាក់ និងវិក្កយបត្រ',
    href: '/dashboard/payments',
  },
];

function formatChatTime(iso: string): string {
  if (!iso) return '';
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    const now = new Date();
    const sameDay =
      d.getDate() === now.getDate() &&
      d.getMonth() === now.getMonth() &&
      d.getFullYear() === now.getFullYear();
    const hh = String(d.getHours()).padStart(2, '0');
    const min = String(d.getMinutes()).padStart(2, '0');
    if (sameDay) return `${hh}:${min}`;
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    return `${dd}/${mm} ${hh}:${min}`;
  } catch {
    return '';
  }
}

function getRefBadge(kind: ChatRefKind): { label: string; color: string; bg: string } {
  switch (kind) {
    case 'lesson':
      return { label: 'មេរៀន', color: '#4f46e5', bg: 'rgba(99, 102, 241, 0.14)' };
    case 'class':
      return { label: 'ថ្នាក់រៀន', color: '#059669', bg: 'rgba(16, 185, 129, 0.14)' };
    case 'student':
      return { label: 'សិស្ស', color: '#0284c7', bg: 'rgba(14, 165, 233, 0.14)' };
    case 'attendance':
      return { label: 'វត្តមាន', color: '#d97706', bg: 'rgba(245, 158, 11, 0.15)' };
    case 'scores':
      return { label: 'ពិន្ទុ', color: '#7c3aed', bg: 'rgba(139, 92, 246, 0.14)' };
    case 'teacher_tracking':
      return { label: 'ការងារគ្រូ', color: '#0d9488', bg: 'rgba(13, 148, 136, 0.14)' };
    default:
      return { label: 'មុខងារ', color: '#2563eb', bg: 'rgba(37, 99, 235, 0.14)' };
  }
}

function computeContactsForUser(
  role: CommRole,
  participantId: string,
  teachers: MessengerTeacherContact[]
): ContactEntry[] {
  const safeSelf = sanitizeRtdbKey(participantId);
  const sortedTeachers = [...teachers]
    .filter((t) => t && t.id)
    .sort((a, b) => a.fullName.localeCompare(b.fullName, 'km'));

  const list: ContactEntry[] = [];

  if (role === 'admin') {
    list.push({
      id: BROADCAST_CONVERSATION_ID,
      peerId: 'broadcast',
      kind: 'broadcast',
      name: 'ប្រកាសរួម (គ្រូទាំងអស់)',
      subtitle: 'ផ្ញើសារជូនដំណឹងទៅគ្រូទាំងអស់តែម្តង',
      pinned: true,
    });
    for (const t of sortedTeachers) {
      const convId = buildDirectConversationId(ADMIN_PARTICIPANT_ID, t.id);
      list.push({
        id: convId,
        peerId: t.id,
        kind: 'direct',
        name: t.fullName,
        subtitle: t.subject || 'គ្រូបង្រៀន',
        photo: t.photo,
      });
    }
  } else {
    // Teacher sees: 1. Admin Direct, 2. Broadcast Announcements, 3. Other Teachers (Teacher <-> Teacher)
    const adminConvId = buildDirectConversationId(safeSelf, ADMIN_PARTICIPANT_ID);
    list.push({
      id: adminConvId,
      peerId: ADMIN_PARTICIPANT_ID,
      kind: 'direct',
      name: 'Admin (អ្នកគ្រប់គ្រង)',
      subtitle: 'ទំនាក់ទំនងផ្ទាល់ជាមួយការិយាល័យ/Admin',
      pinned: true,
    });
    list.push({
      id: BROADCAST_CONVERSATION_ID,
      peerId: 'broadcast',
      kind: 'broadcast',
      name: 'ប្រកាសរួមពី Admin',
      subtitle: 'សារជូនដំណឹងទូទៅសម្រាប់គ្រូទាំងអស់',
      pinned: true,
      readOnly: true,
    });
    for (const t of sortedTeachers) {
      if (sanitizeRtdbKey(t.id) === safeSelf) continue;
      const convId = buildDirectConversationId(safeSelf, t.id);
      list.push({
        id: convId,
        peerId: t.id,
        kind: 'direct',
        name: t.fullName,
        subtitle: t.subject ? `គ្រូ • ${t.subject}` : 'គ្រូបង្រៀន',
        photo: t.photo,
      });
    }
  }

  return list;
}

/* ============================================================================
 * Lightweight Header Trigger Button (for Mobile, Desktop Bar & Top Header)
 * ========================================================================== */

export interface MessengerHeaderButtonProps {
  visible: boolean;
  role: CommRole;
  participantId: string;
  teachers: MessengerTeacherContact[];
  variant?: 'desktop-bar' | 'top-header' | 'mobile-header';
}

export function MessengerHeaderButton({
  visible,
  role,
  participantId,
  teachers,
  variant = 'desktop-bar',
}: MessengerHeaderButtonProps) {
  const [chatMetas, setChatMetas] = useState<Record<string, ChatConversationMeta>>({});

  useEffect(() => {
    if (!visible || !participantId) return;
    const unsub = subscribeAllChatMeta((metas) => {
      setChatMetas(metas);
    });
    return () => unsub();
  }, [visible, participantId]);

  const contacts = useMemo(
    () => computeContactsForUser(role, participantId, teachers),
    [role, participantId, teachers]
  );

  const unreadCount = useMemo(() => {
    let count = 0;
    for (const c of contacts) {
      if (isConversationUnreadForUser(chatMetas[c.id], participantId)) {
        count += 1;
      }
    }
    return count;
  }, [contacts, chatMetas, participantId]);

  if (!visible) return null;

  const triggerClass =
    variant === 'mobile-header'
      ? 'mobile-header-icon-btn'
      : variant === 'top-header'
      ? 'theme-toggle-btn'
      : 'desktop-utility-icon-btn';

  return (
    <button
      type="button"
      onClick={() => dispatchOpenMessenger()}
      className={triggerClass}
      style={{ position: 'relative' }}
      aria-label="ប្រអប់សារ (Messenger)"
      title={unreadCount > 0 ? `មានសារមិនទាន់អាន (${unreadCount} ការសន្ទនា)` : 'សារ គ្រូ ↔ Admin'}
    >
      <svg
        width={variant === 'top-header' ? 19 : 16}
        height={variant === 'top-header' ? 19 : 16}
        viewBox="0 0 24 24"
        fill="none"
        stroke={unreadCount > 0 ? '#4f46e5' : 'currentColor'}
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
      </svg>
      {unreadCount > 0 && (
        <span
          style={{
            position: 'absolute',
            top: '-4px',
            right: '-4px',
            minWidth: '17px',
            height: '17px',
            padding: '0 4px',
            borderRadius: '999px',
            background: '#4f46e5',
            color: '#ffffff',
            fontSize: '0.64rem',
            fontWeight: 800,
            lineHeight: '17px',
            textAlign: 'center',
            boxShadow: '0 2px 6px rgba(79, 70, 229, 0.48)',
          }}
        >
          {unreadCount > 99 ? '99+' : unreadCount}
        </span>
      )}
    </button>
  );
}

/* ============================================================================
 * Main Floating / Modal Messenger Widget (Mounted ONCE in DashboardLayout)
 * ========================================================================== */

export interface AppMessengerWidgetProps {
  visible: boolean;
  role: CommRole;
  participantId: string;
  actorName: string;
  isActingAsTeacher?: boolean;
  teachers: MessengerTeacherContact[];
}

export default function AppMessengerWidget({
  visible,
  role,
  participantId,
  actorName,
  isActingAsTeacher = false,
  teachers,
}: AppMessengerWidgetProps) {
  const router = useRouter();
  const safeSelf = sanitizeRtdbKey(participantId);

  const [isOpen, setIsOpen] = useState(false);
  const [isMobileView, setIsMobileView] = useState(false);
  const [mobileShowThread, setMobileShowThread] = useState(false);
  const [autoPopupMuted, setAutoPopupMuted] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.localStorage.getItem(AUTO_POPUP_MUTED_KEY) === '1';
    } catch {
      return false;
    }
  });

  const [chatMetas, setChatMetas] = useState<Record<string, ChatConversationMeta>>({});
  const [selectedConvId, setSelectedConvId] = useState<string>('');
  const [contactSearch, setContactSearch] = useState('');
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [draft, setDraft] = useState('');
  const [stagedRefs, setStagedRefs] = useState<ChatAppRef[]>([]);
  const [sending, setSending] = useState(false);

  // Smart Reference Picker ("+" button)
  const [attachOpen, setAttachOpen] = useState(false);
  const [attachTab, setAttachTab] = useState<'lesson' | 'class' | 'student' | 'feature'>('lesson');
  const [attachSearch, setAttachSearch] = useState('');
  const [quickLessons, setQuickLessons] = useState<QuickLessonItem[]>([]);
  const [quickClasses, setQuickClasses] = useState<QuickClassItem[]>([]);
  const [quickStudents, setQuickStudents] = useState<QuickStudentItem[]>([]);
  const [catalogLoaded, setCatalogLoaded] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const lastAutoPoppedTsRef = useRef<string>('');

  useBackClose(isOpen, () => setIsOpen(false), 'app-messenger-widget');

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      lastAutoPoppedTsRef.current =
        window.sessionStorage.getItem(AUTO_POPPED_TS_SESSION_KEY) || '';
    } catch {
      // ignore
    }
    const updateSize = () => setIsMobileView(window.innerWidth < 720);
    updateSize();
    window.addEventListener('resize', updateSize);
    return () => window.removeEventListener('resize', updateSize);
  }, []);

  // Subscribe to all chat metadata for real-time unread detection & auto-popup
  useEffect(() => {
    if (!visible || !safeSelf) return;
    const unsub = subscribeAllChatMeta((metas) => {
      setChatMetas(metas);
    });
    return () => unsub();
  }, [visible, safeSelf]);

  const contacts = useMemo(
    () => computeContactsForUser(role, safeSelf, teachers),
    [role, safeSelf, teachers]
  );

  // Sorted contacts: Unread first -> Latest activity -> Pinned -> Alphabetical
  const sortedContacts = useMemo(() => {
    const q = contactSearch.trim().toLowerCase();
    const filtered = q
      ? contacts.filter((c) =>
          `${c.name} ${c.subtitle}`.toLowerCase().includes(q)
        )
      : contacts;

    return [...filtered].sort((a, b) => {
      const aUnread = isConversationUnreadForUser(chatMetas[a.id], safeSelf) ? 1 : 0;
      const bUnread = isConversationUnreadForUser(chatMetas[b.id], safeSelf) ? 1 : 0;
      if (aUnread !== bUnread) return bUnread - aUnread;

      const aTime = chatMetas[a.id]?.lastMessageAt || '';
      const bTime = chatMetas[b.id]?.lastMessageAt || '';
      if (aTime !== bTime) return bTime.localeCompare(aTime);

      const aPin = a.pinned ? 1 : 0;
      const bPin = b.pinned ? 1 : 0;
      if (aPin !== bPin) return bPin - aPin;

      return a.name.localeCompare(b.name, 'km');
    });
  }, [contacts, chatMetas, contactSearch, safeSelf]);

  const activeContact = useMemo(() => {
    if (selectedConvId) {
      const found = contacts.find((c) => c.id === selectedConvId);
      if (found) return found;
    }
    return sortedContacts[0] || contacts[0] || null;
  }, [selectedConvId, contacts, sortedContacts]);

  const activeConvId = activeContact?.id || '';

  // Listen for global OPEN_MESSENGER_EVENT (from header button or notification bell!)
  useEffect(() => {
    if (!visible || typeof window === 'undefined') return;
    const handler = (ev: Event) => {
      const detail = ((ev as CustomEvent<OpenMessengerEventDetail>).detail ||
        {}) as OpenMessengerEventDetail;
      if (detail.conversationId) {
        setSelectedConvId(detail.conversationId);
        setMobileShowThread(true);
      } else if (detail.peerId) {
        const targetConv =
          detail.peerId === 'broadcast'
            ? BROADCAST_CONVERSATION_ID
            : buildDirectConversationId(safeSelf, detail.peerId);
        setSelectedConvId(targetConv);
        setMobileShowThread(true);
      }
      setIsOpen(true);
    };
    window.addEventListener(OPEN_MESSENGER_EVENT, handler);
    return () => window.removeEventListener(OPEN_MESSENGER_EVENT, handler);
  }, [visible, safeSelf]);

  // Auto Pop-up ONLY when there is an UNREAD message (once per session or on new arrival)
  useEffect(() => {
    if (!visible || !safeSelf || autoPopupMuted || isOpen) return;
    let newestUnreadConvId = '';
    let newestUnreadTs = '';

    for (const c of contacts) {
      const meta = chatMetas[c.id];
      if (isConversationUnreadForUser(meta, safeSelf) && meta?.lastMessageAt) {
        if (meta.lastMessageAt > newestUnreadTs) {
          newestUnreadTs = meta.lastMessageAt;
          newestUnreadConvId = c.id;
        }
      }
    }

    if (newestUnreadConvId && newestUnreadTs && newestUnreadTs > lastAutoPoppedTsRef.current) {
      lastAutoPoppedTsRef.current = newestUnreadTs;
      try {
        window.sessionStorage.setItem(AUTO_POPPED_TS_SESSION_KEY, newestUnreadTs);
      } catch {
        // ignore
      }
      const timer = window.setTimeout(() => {
        setSelectedConvId(newestUnreadConvId);
        setMobileShowThread(true);
        setIsOpen(true);
      }, 450);
      return () => window.clearTimeout(timer);
    }
  }, [visible, safeSelf, autoPopupMuted, isOpen, contacts, chatMetas]);

  // Subscribe to messages of the currently open conversation & mark as read
  useEffect(() => {
    if (!visible || !isOpen || !activeConvId) return;
    const unsub = subscribeConversationMessages(activeConvId, (list) => {
      setMessages(list);
      if (safeSelf) {
        void markConversationRead(activeConvId, safeSelf);
      }
    });
    return () => unsub();
  }, [visible, isOpen, activeConvId, safeSelf]);

  // Scroll to bottom when new messages arrive
  useEffect(() => {
    if (!isOpen) return;
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, isOpen, activeConvId]);

  // Lazy-load Lessons, Methodologies, Classes, Students catalog once Messenger is opened
  useEffect(() => {
    if (!isOpen || catalogLoaded) return;
    let cancelled = false;
    const loadCatalog = async () => {
      try {
        const [lessonsList, methodList, classesList, studentsList] = await Promise.all([
          lessonService.getAll().catch(() => []),
          methodologyService.getAll().catch(() => []),
          classService.getAll().catch(() => []),
          studentService.getAll().catch(() => []),
        ]);
        if (cancelled) return;

        const mergedLessons: QuickLessonItem[] = [
          ...(Array.isArray(lessonsList) ? lessonsList : []).map((p: Record<string, unknown>) => ({
            id: String(p.id || ''),
            postCode: String(p.postCode || '').trim(),
            title: String(p.title || 'មេរៀន'),
            collectionName: 'lessons' as const,
          })),
          ...(Array.isArray(methodList) ? methodList : []).map((p: Record<string, unknown>) => ({
            id: String(p.id || ''),
            postCode: String(p.postCode || '').trim(),
            title: String(p.title || 'វិធីសាស្ត្រ'),
            collectionName: 'methodologies' as const,
          })),
        ].filter((x) => Boolean(x.id));

        setQuickLessons(mergedLessons);
        setQuickClasses(
          (Array.isArray(classesList) ? classesList : [])
            .map((c: Record<string, unknown>) => ({
              id: String(c.id || ''),
              className: String(c.className || c.classCode || 'ថ្នាក់រៀន'),
              classCode: c.classCode ? String(c.classCode) : undefined,
              teacherName: c.teacherName ? String(c.teacherName) : undefined,
            }))
            .filter((x) => Boolean(x.id))
        );
        setQuickStudents(
          (Array.isArray(studentsList) ? studentsList : [])
            .map((s: Record<string, unknown>) => ({
              id: String(s.id || ''),
              studentId: s.studentId ? String(s.studentId) : undefined,
              fullName: String(s.fullName || s.englishName || ''),
              englishName: s.englishName ? String(s.englishName) : undefined,
              className: s.className ? String(s.className) : undefined,
            }))
            .filter((x) => Boolean(x.id && x.fullName))
        );
        setCatalogLoaded(true);
      } catch (err) {
        console.warn('Messenger catalog load failed:', err);
      }
    };
    void loadCatalog();
    return () => {
      cancelled = true;
    };
  }, [isOpen, catalogLoaded]);

  // Detect live `#code` token at end of draft for instant Lesson autocomplete
  const hashTokenSuggestions = useMemo(() => {
    const match = draft.match(/#([a-zA-Z0-9_-]*)$/);
    if (!match) return [];
    const q = match[1].toLowerCase();
    return quickLessons
      .filter((l) => {
        if (!q) return Boolean(l.postCode);
        return (
          l.postCode.toLowerCase().includes(q) ||
          l.title.toLowerCase().includes(q)
        );
      })
      .slice(0, 6);
  }, [draft, quickLessons]);

  const filteredAttachLessons = useMemo(() => {
    const q = attachSearch.trim().toLowerCase().replace(/^#/, '');
    if (!q) return quickLessons.slice(0, 20);
    return quickLessons
      .filter(
        (l) =>
          l.postCode.toLowerCase().includes(q) ||
          l.title.toLowerCase().includes(q)
      )
      .slice(0, 20);
  }, [quickLessons, attachSearch]);

  const filteredAttachClasses = useMemo(() => {
    const q = attachSearch.trim().toLowerCase();
    if (!q) return quickClasses.slice(0, 20);
    return quickClasses
      .filter((c) =>
        `${c.className} ${c.classCode || ''} ${c.teacherName || ''}`
          .toLowerCase()
          .includes(q)
      )
      .slice(0, 20);
  }, [quickClasses, attachSearch]);

  const filteredAttachStudents = useMemo(() => {
    const q = attachSearch.trim().toLowerCase();
    if (!q) return quickStudents.slice(0, 20);
    return quickStudents
      .filter((s) =>
        `${s.fullName} ${s.englishName || ''} ${s.studentId || ''} ${s.className || ''}`
          .toLowerCase()
          .includes(q)
      )
      .slice(0, 20);
  }, [quickStudents, attachSearch]);

  const addStagedRef = (item: ChatAppRef) => {
    setStagedRefs((prev) => {
      if (prev.some((x) => x.kind === item.kind && x.id === item.id)) return prev;
      return [...prev, item];
    });
    setAttachOpen(false);
  };

  const toggleAutoPopupMuted = () => {
    const next = !autoPopupMuted;
    setAutoPopupMuted(next);
    try {
      window.localStorage.setItem(AUTO_POPUP_MUTED_KEY, next ? '1' : '0');
    } catch {
      // ignore
    }
  };

  const handleOpenRef = (refItem: ChatAppRef) => {
    setIsOpen(false);
    router.push(refItem.href);
  };

  const handleSend = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!activeContact || activeContact.readOnly || sending) return;
    const cleanText = draft.trim();

    // Auto-extract any `#postCode` typed directly in text into clickable Lesson Reference Cards
    const autoRefs: ChatAppRef[] = [...stagedRefs];
    const hashMatches = Array.from(cleanText.matchAll(/#([a-zA-Z0-9_-]+)/g));
    for (const m of hashMatches) {
      const code = m[1];
      const found = quickLessons.find(
        (l) => l.postCode.toLowerCase() === code.toLowerCase()
      );
      if (found && !autoRefs.some((r) => r.kind === 'lesson' && r.id === found.id)) {
        autoRefs.push({
          kind: 'lesson',
          id: found.id,
          code: found.postCode,
          title: found.title,
          subtitle: found.collectionName === 'methodologies' ? 'វិធីសាស្ត្របង្រៀន' : 'មេរៀន',
          href: `/dashboard/view/${encodeURIComponent(found.postCode || found.id)}`,
        });
      }
    }

    if (!cleanText && autoRefs.length === 0) return;

    setSending(true);
    try {
      await sendChatMessage({
        conversationId: activeContact.id,
        kind: activeContact.kind,
        senderId: safeSelf,
        senderName: actorName,
        senderRole: role,
        recipientId: activeContact.kind === 'direct' ? activeContact.peerId : undefined,
        broadcastRecipientIds:
          activeContact.kind === 'broadcast' ? teachers.map((t) => t.id) : undefined,
        text: cleanText,
        refs: autoRefs.length > 0 ? autoRefs : undefined,
      });
      setDraft('');
      setStagedRefs([]);
      setAttachOpen(false);
    } catch (err) {
      console.error('Failed to send chat message:', err);
    } finally {
      setSending(false);
    }
  };

  if (!visible || !isOpen || typeof document === 'undefined') return null;

  const totalUnread = contacts.reduce(
    (sum, c) => sum + (isConversationUnreadForUser(chatMetas[c.id], safeSelf) ? 1 : 0),
    0
  );

  const showContactsPane = !isMobileView || !mobileShowThread;
  const showThreadPane = !isMobileView || mobileShowThread;

  return createPortal(
    <div
      role="dialog"
      aria-label="ប្រអប់សារ គ្រូ និង Admin"
      style={{
        position: 'fixed',
        ...(isMobileView
          ? {
              inset: 0,
              width: '100vw',
              height: '100dvh',
              borderRadius: 0,
            }
          : {
              right: '18px',
              bottom: '18px',
              width: 'min(740px, calc(100vw - 36px))',
              height: 'min(560px, calc(100vh - 88px))',
              borderRadius: '18px',
            }),
        zIndex: 10550,
        background: 'var(--modal-bg, var(--card-bg))',
        borderWidth: isMobileView ? '0' : '1px',
        borderStyle: 'solid',
        borderColor: 'var(--border-color)',
        boxShadow: '0 24px 60px rgba(15, 23, 42, 0.36)',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
      }}
    >
      {/* Top Bar */}
      <div
        style={{
          padding: '0.68rem 0.9rem',
          background: 'linear-gradient(135deg, #4f46e5 0%, #3b82f6 100%)',
          color: '#ffffff',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.5rem',
          flexShrink: 0,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', minWidth: 0 }}>
          {isMobileView && mobileShowThread && (
            <button
              type="button"
              onClick={() => setMobileShowThread(false)}
              style={{
                width: '28px',
                height: '28px',
                borderRadius: '8px',
                border: 'none',
                background: 'rgba(255,255,255,0.18)',
                color: '#ffffff',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
              }}
            >
              <AppIcon name="chevron-left" size={16} />
            </button>
          )}
          <div style={{ minWidth: 0 }}>
            <div style={{ fontWeight: 800, fontSize: '0.9rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <span>ប្រអប់សារ (Messenger)</span>
              {totalUnread > 0 && (
                <span
                  style={{
                    fontSize: '0.66rem',
                    fontWeight: 800,
                    padding: '0.08rem 0.42rem',
                    borderRadius: '999px',
                    background: '#ef4444',
                    color: '#ffffff',
                  }}
                >
                  {totalUnread} ថ្មី
                </span>
              )}
            </div>
            <div style={{ fontSize: '0.69rem', opacity: 0.9 }}>
              {isActingAsTeacher
                ? `កំពុងប្រើក្នុងនាមគ្រូ៖ ${actorName}`
                : role === 'admin'
                ? 'ទាក់ទងជាមួយគ្រូទាំងអស់ & ប្រកាសរួម • គាំទ្រ #Code មេរៀន'
                : 'ទាក់ទង Admin និងគ្រូបង្រៀន • គាំទ្រ #Code មេរៀន'}
            </div>
          </div>
        </div>

        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', flexShrink: 0 }}>
          <button
            type="button"
            onClick={toggleAutoPopupMuted}
            title={
              autoPopupMuted
                ? 'លោតស្វ័យប្រវត្តិពេលមានសារថ្មី៖ កំពុងបិទ (ចុចដើម្បីបើក)'
                : 'លោតស្វ័យប្រវត្តិពេលមានសារថ្មី៖ កំពុងបើក (ចុចដើម្បីបិទ)'
            }
            style={{
              padding: '0.24rem 0.52rem',
              borderRadius: '8px',
              borderWidth: '1px',
              borderStyle: 'solid',
              borderColor: 'rgba(255,255,255,0.28)',
              background: autoPopupMuted
                ? 'rgba(15, 23, 42, 0.28)'
                : 'rgba(255, 255, 255, 0.2)',
              color: '#ffffff',
              fontSize: '0.68rem',
              fontWeight: 700,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.25rem',
            }}
          >
            <AppIcon name="bell" size={12} />
            <span>{autoPopupMuted ? 'បិទលោត' : 'លោតស្វ័យប្រវត្តិ'}</span>
          </button>

          <button
            type="button"
            onClick={() => setIsOpen(false)}
            title="បង្រួម / បិទ"
            style={{
              width: '28px',
              height: '28px',
              borderRadius: '8px',
              border: 'none',
              background: 'rgba(255,255,255,0.18)',
              color: '#ffffff',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
            }}
          >
            <AppIcon name="x" size={15} />
          </button>
        </div>
      </div>

      {/* Body Split: Contacts Sidebar + Chat Thread */}
      <div style={{ flex: 1, minHeight: 0, display: 'flex' }}>
        {/* Left Contacts List */}
        {showContactsPane && (
          <div
            style={{
              width: isMobileView ? '100%' : '238px',
              flexShrink: 0,
              borderRightWidth: isMobileView ? '0' : '1px',
              borderRightStyle: 'solid',
              borderRightColor: 'var(--border-color)',
              display: 'flex',
              flexDirection: 'column',
              background: 'var(--bg-secondary)',
            }}
          >
            <div style={{ padding: '0.55rem', position: 'relative' }}>
              <input
                type="text"
                value={contactSearch}
                onChange={(e) => setContactSearch(e.target.value)}
                placeholder="ស្វែងរកគ្រូ ឬ Admin..."
                style={{
                  width: '100%',
                  padding: '0.4rem 1.8rem 0.4rem 0.65rem',
                  borderRadius: '9px',
                  borderWidth: '1px',
                  borderStyle: 'solid',
                  borderColor: 'var(--border-color)',
                  background: 'var(--card-bg)',
                  color: 'var(--text-primary)',
                  fontSize: '0.78rem',
                  outline: 'none',
                  boxSizing: 'border-box',
                }}
              />
              <SearchClearButton
                visible={Boolean(contactSearch)}
                onClear={() => setContactSearch('')}
                rightOffset="0.8rem"
              />
            </div>

            <div style={{ flex: 1, overflowY: 'auto', padding: '0 0.45rem 0.55rem', display: 'flex', flexDirection: 'column', gap: '0.24rem' }}>
              {sortedContacts.map((c) => {
                const isSelected = activeConvId === c.id;
                const meta = chatMetas[c.id];
                const unread = isConversationUnreadForUser(meta, safeSelf);
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      setSelectedConvId(c.id);
                      setMobileShowThread(true);
                      if (safeSelf) void markConversationRead(c.id, safeSelf);
                    }}
                    style={{
                      width: '100%',
                      padding: '0.5rem 0.55rem',
                      borderRadius: '10px',
                      borderWidth: '1px',
                      borderStyle: 'solid',
                      borderColor: isSelected
                        ? 'rgba(79, 70, 229, 0.48)'
                        : unread
                        ? 'rgba(239, 68, 68, 0.35)'
                        : 'transparent',
                      background: isSelected
                        ? 'rgba(79, 70, 229, 0.14)'
                        : unread
                        ? 'rgba(79, 70, 229, 0.06)'
                        : 'transparent',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.52rem',
                      cursor: 'pointer',
                      textAlign: 'left',
                    }}
                  >
                    {/* Avatar */}
                    {c.photo ? (
                      <img
                        src={convertDriveImageLink(c.photo)}
                        alt={c.name}
                        style={{
                          width: '34px',
                          height: '34px',
                          borderRadius: '50%',
                          objectFit: 'cover',
                          flexShrink: 0,
                        }}
                      />
                    ) : (
                      <span
                        style={{
                          width: '34px',
                          height: '34px',
                          borderRadius: '50%',
                          background:
                            c.kind === 'broadcast'
                              ? 'linear-gradient(135deg, #f59e0b, #ea580c)'
                              : c.peerId === ADMIN_PARTICIPANT_ID
                              ? 'linear-gradient(135deg, #4f46e5, #7c3aed)'
                              : 'linear-gradient(135deg, #0ea5e9, #2563eb)',
                          color: '#ffffff',
                          fontWeight: 800,
                          fontSize: '0.78rem',
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0,
                        }}
                      >
                        {c.kind === 'broadcast' ? (
                          <AppIcon name="bell" size={15} />
                        ) : (
                          c.name.charAt(0).toUpperCase()
                        )}
                      </span>
                    )}

                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.3rem' }}>
                        <span
                          style={{
                            fontSize: '0.79rem',
                            fontWeight: unread || isSelected ? 800 : 700,
                            color: 'var(--text-primary)',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {c.name}
                        </span>
                        {unread && (
                          <span
                            style={{
                              width: '8px',
                              height: '8px',
                              borderRadius: '50%',
                              background: '#ef4444',
                              flexShrink: 0,
                            }}
                          />
                        )}
                      </div>
                      <div
                        style={{
                          fontSize: '0.7rem',
                          color: unread ? '#4f46e5' : 'var(--text-secondary)',
                          fontWeight: unread ? 700 : 500,
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                          marginTop: '0.1rem',
                        }}
                      >
                        {meta?.lastMessageText || c.subtitle}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Right Active Conversation Thread */}
        {showThreadPane && (
          <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', background: 'var(--main-bg)' }}>
            {/* Thread Sub-Header */}
            {activeContact && (
              <div
                style={{
                  padding: '0.55rem 0.8rem',
                  borderBottomWidth: '1px',
                  borderBottomStyle: 'solid',
                  borderBottomColor: 'var(--border-color)',
                  background: 'var(--card-bg)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '0.5rem',
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 800, fontSize: '0.86rem', color: 'var(--text-primary)' }}>
                    {activeContact.name}
                  </div>
                  <div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)' }}>
                    {activeContact.subtitle}
                  </div>
                </div>
                <span
                  style={{
                    fontSize: '0.68rem',
                    fontWeight: 700,
                    padding: '0.14rem 0.5rem',
                    borderRadius: '999px',
                    background: 'rgba(99, 102, 241, 0.12)',
                    color: '#4f46e5',
                    whiteSpace: 'nowrap',
                  }}
                >
                  វាយ #កូដ ដើម្បីភ្ជាប់មេរៀន
                </span>
              </div>
            )}

            {/* Messages Scroll Area */}
            <div
              style={{
                flex: 1,
                minHeight: 0,
                overflowY: 'auto',
                padding: '0.75rem 0.85rem',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.55rem',
              }}
            >
              {messages.length === 0 ? (
                <div
                  style={{
                    margin: 'auto',
                    textAlign: 'center',
                    padding: '1.5rem 1rem',
                    color: 'var(--text-secondary)',
                    fontSize: '0.8rem',
                    maxWidth: '300px',
                    lineHeight: 1.55,
                  }}
                >
                  <div style={{ fontWeight: 700, color: 'var(--text-primary)', marginBottom: '0.3rem' }}>
                    ចាប់ផ្តើមការសន្ទនា
                  </div>
                  អ្នកអាចវាយសារធម្មតា វាយ <strong>#លេខកូដមេរៀន</strong> ឬចុចប៊ូតុង <strong>+</strong> ដើម្បីភ្ជាប់មេរៀន ថ្នាក់រៀន សិស្ស ឬមុខងារក្នុងប្រព័ន្ធ!
                </div>
              ) : (
                messages.map((msg) => {
                  const isMine = msg.senderId === safeSelf;
                  return (
                    <div
                      key={msg.id}
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: isMine ? 'flex-end' : 'flex-start',
                        gap: '0.18rem',
                      }}
                    >
                      <div style={{ fontSize: '0.67rem', color: 'var(--text-secondary)', padding: '0 0.25rem' }}>
                        {!isMine && <strong style={{ marginRight: '0.3rem' }}>{msg.senderName}</strong>}
                        <span>{formatChatTime(msg.createdAt)}</span>
                      </div>

                      <div
                        style={{
                          maxWidth: '84%',
                          padding: '0.55rem 0.78rem',
                          borderRadius: isMine ? '14px 14px 4px 14px' : '14px 14px 14px 4px',
                          background: isMine
                            ? 'linear-gradient(135deg, #4f46e5, #3b82f6)'
                            : 'var(--card-bg)',
                          color: isMine ? '#ffffff' : 'var(--text-primary)',
                          borderWidth: isMine ? '0' : '1px',
                          borderStyle: 'solid',
                          borderColor: 'var(--border-color)',
                          boxShadow: '0 2px 8px rgba(15, 23, 42, 0.06)',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '0.4rem',
                        }}
                      >
                        {msg.text && (
                          <div
                            style={{
                              fontSize: '0.83rem',
                              lineHeight: 1.48,
                              whiteSpace: 'pre-wrap',
                              wordBreak: 'break-word',
                            }}
                          >
                            {msg.text}
                          </div>
                        )}

                        {msg.refs && msg.refs.length > 0 && (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                            {msg.refs.map((r, idx) => {
                              const badge = getRefBadge(r.kind);
                              return (
                                <button
                                  key={`${r.kind}-${r.id}-${idx}`}
                                  type="button"
                                  onClick={() => handleOpenRef(r)}
                                  style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    gap: '0.5rem',
                                    padding: '0.42rem 0.58rem',
                                    borderRadius: '10px',
                                    borderWidth: '1px',
                                    borderStyle: 'solid',
                                    borderColor: isMine
                                      ? 'rgba(255,255,255,0.28)'
                                      : 'var(--border-color)',
                                    background: isMine
                                      ? 'rgba(255,255,255,0.16)'
                                      : 'var(--bg-secondary)',
                                    color: isMine ? '#ffffff' : 'var(--text-primary)',
                                    cursor: 'pointer',
                                    textAlign: 'left',
                                  }}
                                >
                                  <div style={{ minWidth: 0 }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.32rem', flexWrap: 'wrap' }}>
                                      <span
                                        style={{
                                          fontSize: '0.63rem',
                                          fontWeight: 800,
                                          padding: '0.06rem 0.36rem',
                                          borderRadius: '999px',
                                          background: isMine ? 'rgba(255,255,255,0.24)' : badge.bg,
                                          color: isMine ? '#ffffff' : badge.color,
                                        }}
                                      >
                                        {badge.label}
                                        {r.code ? ` #${r.code}` : ''}
                                      </span>
                                      <span style={{ fontSize: '0.78rem', fontWeight: 700, wordBreak: 'break-word' }}>
                                        {r.title}
                                      </span>
                                    </div>
                                    {r.subtitle && (
                                      <div style={{ fontSize: '0.68rem', opacity: 0.82, marginTop: '0.1rem' }}>
                                        {r.subtitle}
                                      </div>
                                    )}
                                  </div>
                                  <AppIcon name="external-link" size={13} style={{ flexShrink: 0 }} />
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Composer Area (hidden if Teacher is viewing read-only Admin Broadcast) */}
            {activeContact?.readOnly ? (
              <div
                style={{
                  padding: '0.65rem 0.85rem',
                  borderTopWidth: '1px',
                  borderTopStyle: 'solid',
                  borderTopColor: 'var(--border-color)',
                  background: 'var(--bg-secondary)',
                  fontSize: '0.76rem',
                  color: 'var(--text-secondary)',
                  textAlign: 'center',
                }}
              >
                នេះជាប៉ុស្តិ៍ប្រកាសរួមពី Admin។ សូមជ្រើស <strong>Admin (អ្នកគ្រប់គ្រង)</strong> ដើម្បីឆ្លើយតបផ្ទាល់។
              </div>
            ) : (
              <div
                style={{
                  borderTopWidth: '1px',
                  borderTopStyle: 'solid',
                  borderTopColor: 'var(--border-color)',
                  background: 'var(--card-bg)',
                  padding: '0.55rem 0.7rem',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.42rem',
                  position: 'relative',
                }}
              >
                {/* Live #code Lesson Autocomplete Strip */}
                {hashTokenSuggestions.length > 0 && (
                  <div
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      gap: '0.3rem',
                      padding: '0.38rem',
                      borderRadius: '10px',
                      background: 'var(--bg-secondary)',
                      borderWidth: '1px',
                      borderStyle: 'solid',
                      borderColor: 'rgba(99, 102, 241, 0.35)',
                    }}
                  >
                    {hashTokenSuggestions.map((l) => (
                      <button
                        key={l.id}
                        type="button"
                        onClick={() => {
                          setDraft((prev) => prev.replace(/#[a-zA-Z0-9_-]*$/, '').trim());
                          addStagedRef({
                            kind: 'lesson',
                            id: l.id,
                            code: l.postCode,
                            title: l.title,
                            subtitle: l.collectionName === 'methodologies' ? 'វិធីសាស្ត្រ' : 'មេរៀន',
                            href: `/dashboard/view/${encodeURIComponent(l.postCode || l.id)}`,
                          });
                        }}
                        style={{
                          padding: '0.24rem 0.52rem',
                          borderRadius: '8px',
                          borderWidth: '1px',
                          borderStyle: 'solid',
                          borderColor: 'rgba(99, 102, 241, 0.35)',
                          background: 'var(--card-bg)',
                          color: 'var(--text-primary)',
                          fontSize: '0.72rem',
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        <span style={{ color: '#4f46e5', marginRight: '0.25rem' }}>
                          #{l.postCode || l.id.slice(0, 5)}
                        </span>
                        <span>{l.title.slice(0, 32)}</span>
                      </button>
                    ))}
                  </div>
                )}

                {/* Smart Attachment Picker Panel */}
                {attachOpen && (
                  <div
                    style={{
                      borderRadius: '12px',
                      borderWidth: '1px',
                      borderStyle: 'solid',
                      borderColor: 'var(--border-color)',
                      background: 'var(--bg-secondary)',
                      padding: '0.55rem',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '0.45rem',
                      maxHeight: '215px',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.3rem', flexWrap: 'wrap' }}>
                      <div style={{ display: 'flex', gap: '0.25rem', flexWrap: 'wrap' }}>
                        {(
                          [
                            { id: 'lesson', label: 'មេរៀន (#Code)' },
                            { id: 'class', label: 'ថ្នាក់រៀន' },
                            { id: 'student', label: 'សិស្ស' },
                            { id: 'feature', label: 'មុខងារ App' },
                          ] as const
                        ).map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => {
                              setAttachTab(t.id);
                              setAttachSearch('');
                            }}
                            style={{
                              padding: '0.22rem 0.5rem',
                              borderRadius: '7px',
                              border: 'none',
                              background: attachTab === t.id ? '#4f46e5' : 'var(--card-bg)',
                              color: attachTab === t.id ? '#ffffff' : 'var(--text-secondary)',
                              fontSize: '0.7rem',
                              fontWeight: 700,
                              cursor: 'pointer',
                            }}
                          >
                            {t.label}
                          </button>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={() => setAttachOpen(false)}
                        style={{
                          border: 'none',
                          background: 'transparent',
                          color: 'var(--text-secondary)',
                          cursor: 'pointer',
                          padding: '0.12rem',
                        }}
                      >
                        <AppIcon name="x" size={14} />
                      </button>
                    </div>

                    {attachTab !== 'feature' && (
                      <input
                        type="text"
                        value={attachSearch}
                        onChange={(e) => setAttachSearch(e.target.value)}
                        placeholder={
                          attachTab === 'lesson'
                            ? 'ស្វែងរកតាម #កូដ ឬ ចំណងជើងមេរៀន...'
                            : attachTab === 'class'
                            ? 'ស្វែងរកឈ្មោះថ្នាក់ ឬគ្រូ...'
                            : 'ស្វែងរកឈ្មោះសិស្ស ឬអត្តលេខ...'
                        }
                        style={{
                          width: '100%',
                          padding: '0.35rem 0.55rem',
                          borderRadius: '8px',
                          borderWidth: '1px',
                          borderStyle: 'solid',
                          borderColor: 'var(--border-color)',
                          background: 'var(--card-bg)',
                          color: 'var(--text-primary)',
                          fontSize: '0.75rem',
                          outline: 'none',
                          boxSizing: 'border-box',
                        }}
                      />
                    )}

                    <div style={{ overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '0.24rem' }}>
                      {attachTab === 'lesson' &&
                        filteredAttachLessons.map((l) => (
                          <button
                            key={l.id}
                            type="button"
                            onClick={() =>
                              addStagedRef({
                                kind: 'lesson',
                                id: l.id,
                                code: l.postCode,
                                title: l.title,
                                subtitle: l.collectionName === 'methodologies' ? 'វិធីសាស្ត្របង្រៀន' : 'មេរៀន',
                                href: `/dashboard/view/${encodeURIComponent(l.postCode || l.id)}`,
                              })
                            }
                            style={{
                              padding: '0.34rem 0.5rem',
                              borderRadius: '8px',
                              borderWidth: '1px',
                              borderStyle: 'solid',
                              borderColor: 'var(--border-color)',
                              background: 'var(--card-bg)',
                              color: 'var(--text-primary)',
                              fontSize: '0.74rem',
                              fontWeight: 700,
                              cursor: 'pointer',
                              textAlign: 'left',
                              display: 'flex',
                              alignItems: 'center',
                              gap: '0.35rem',
                            }}
                          >
                            {l.postCode && (
                              <span style={{ color: '#4f46e5', fontWeight: 800 }}>#{l.postCode}</span>
                            )}
                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {l.title}
                            </span>
                          </button>
                        ))}

                      {attachTab === 'class' &&
                        filteredAttachClasses.map((c) => (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() =>
                              addStagedRef({
                                kind: 'class',
                                id: c.id,
                                code: c.classCode,
                                title: c.className,
                                subtitle: c.teacherName ? `គ្រូ៖ ${c.teacherName}` : 'ថ្នាក់រៀន',
                                href: `/dashboard/classes?classId=${encodeURIComponent(c.id)}`,
                              })
                            }
                            style={{
                              padding: '0.34rem 0.5rem',
                              borderRadius: '8px',
                              borderWidth: '1px',
                              borderStyle: 'solid',
                              borderColor: 'var(--border-color)',
                              background: 'var(--card-bg)',
                              color: 'var(--text-primary)',
                              fontSize: '0.74rem',
                              fontWeight: 700,
                              cursor: 'pointer',
                              textAlign: 'left',
                            }}
                          >
                            {c.className} {c.teacherName ? `• ${c.teacherName}` : ''}
                          </button>
                        ))}

                      {attachTab === 'student' &&
                        filteredAttachStudents.map((s) => (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() =>
                              addStagedRef({
                                kind: 'student',
                                id: s.id,
                                code: s.studentId,
                                title: s.fullName,
                                subtitle: [s.englishName, s.className].filter(Boolean).join(' • '),
                                href: `/dashboard/students?search=${encodeURIComponent(s.fullName)}`,
                              })
                            }
                            style={{
                              padding: '0.34rem 0.5rem',
                              borderRadius: '8px',
                              borderWidth: '1px',
                              borderStyle: 'solid',
                              borderColor: 'var(--border-color)',
                              background: 'var(--card-bg)',
                              color: 'var(--text-primary)',
                              fontSize: '0.74rem',
                              fontWeight: 700,
                              cursor: 'pointer',
                              textAlign: 'left',
                            }}
                          >
                            {s.studentId ? `[${s.studentId}] ` : ''}
                            {s.fullName}
                            {s.className ? ` • ${s.className}` : ''}
                          </button>
                        ))}

                      {attachTab === 'feature' &&
                        APP_QUICK_FEATURES.map((f) => (
                          <button
                            key={f.id}
                            type="button"
                            onClick={() => addStagedRef(f)}
                            style={{
                              padding: '0.34rem 0.5rem',
                              borderRadius: '8px',
                              borderWidth: '1px',
                              borderStyle: 'solid',
                              borderColor: 'var(--border-color)',
                              background: 'var(--card-bg)',
                              color: 'var(--text-primary)',
                              fontSize: '0.74rem',
                              fontWeight: 700,
                              cursor: 'pointer',
                              textAlign: 'left',
                              display: 'flex',
                              justifyContent: 'space-between',
                            }}
                          >
                            <span>{f.title}</span>
                            <span style={{ fontSize: '0.67rem', color: 'var(--text-secondary)' }}>
                              {f.subtitle}
                            </span>
                          </button>
                        ))}
                    </div>
                  </div>
                )}

                {/* Staged Reference Chips */}
                {stagedRefs.length > 0 && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem' }}>
                    {stagedRefs.map((r, idx) => (
                      <span
                        key={`${r.kind}-${r.id}-${idx}`}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.3rem',
                          padding: '0.2rem 0.48rem',
                          borderRadius: '999px',
                          background: 'rgba(79, 70, 229, 0.14)',
                          color: '#4f46e5',
                          fontSize: '0.71rem',
                          fontWeight: 700,
                        }}
                      >
                        <span>
                          {r.code ? `#${r.code} ` : ''}
                          {r.title.slice(0, 28)}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setStagedRefs((prev) => prev.filter((_, i) => i !== idx))
                          }
                          style={{
                            border: 'none',
                            background: 'transparent',
                            color: '#4f46e5',
                            cursor: 'pointer',
                            padding: 0,
                            display: 'inline-flex',
                          }}
                        >
                          <AppIcon name="x" size={11} />
                        </button>
                      </span>
                    ))}
                  </div>
                )}

                {/* Input Row */}
                <form onSubmit={handleSend} style={{ display: 'flex', alignItems: 'flex-end', gap: '0.4rem' }}>
                  <button
                    type="button"
                    onClick={() => setAttachOpen((v) => !v)}
                    title="ភ្ជាប់ #កូដមេរៀន ថ្នាក់រៀន សិស្ស ឬមុខងារក្នុង App"
                    style={{
                      width: '34px',
                      height: '34px',
                      borderRadius: '10px',
                      borderWidth: '1px',
                      borderStyle: 'solid',
                      borderColor: attachOpen ? '#4f46e5' : 'var(--border-color)',
                      background: attachOpen ? 'rgba(79, 70, 229, 0.14)' : 'var(--bg-secondary)',
                      color: attachOpen ? '#4f46e5' : 'var(--text-primary)',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: 'pointer',
                      flexShrink: 0,
                    }}
                  >
                    <AppIcon name="plus" size={16} />
                  </button>

                  <textarea
                    rows={1}
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        void handleSend();
                      }
                    }}
                    placeholder="វាយសារ ឬ #លេខកូដមេរៀន..."
                    style={{
                      flex: 1,
                      padding: '0.48rem 0.68rem',
                      borderRadius: '10px',
                      borderWidth: '1px',
                      borderStyle: 'solid',
                      borderColor: 'var(--border-color)',
                      background: 'var(--bg-secondary)',
                      color: 'var(--text-primary)',
                      fontSize: '0.82rem',
                      resize: 'none',
                      fontFamily: 'inherit',
                      outline: 'none',
                      minHeight: '34px',
                      maxHeight: '88px',
                    }}
                  />

                  <button
                    type="submit"
                    disabled={sending || (!draft.trim() && stagedRefs.length === 0)}
                    style={{
                      height: '34px',
                      padding: '0 0.85rem',
                      borderRadius: '10px',
                      border: 'none',
                      background: 'linear-gradient(135deg, #4f46e5, #3b82f6)',
                      color: '#ffffff',
                      fontWeight: 700,
                      fontSize: '0.8rem',
                      cursor:
                        sending || (!draft.trim() && stagedRefs.length === 0)
                          ? 'not-allowed'
                          : 'pointer',
                      opacity: sending || (!draft.trim() && stagedRefs.length === 0) ? 0.55 : 1,
                      flexShrink: 0,
                    }}
                  >
                    {sending ? '...' : 'ផ្ញើ'}
                  </button>
                </form>
              </div>
            )}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}

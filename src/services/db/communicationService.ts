import {
  onValue,
  push,
  ref,
  remove,
  set,
  update,
} from 'firebase/database';
import { studentRtdb } from '@/lib/firebaseClient';

export const ADMIN_PARTICIPANT_ID = 'admin';
export const BROADCAST_CONVERSATION_ID = 'broadcast__all';
export const OPEN_MESSENGER_EVENT = 'bsis-open-messenger';

export type CommRole = 'admin' | 'teacher';

export interface OpenMessengerEventDetail {
  peerId?: string;
  conversationId?: string;
}

export function dispatchOpenMessenger(detail?: OpenMessengerEventDetail): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(OPEN_MESSENGER_EVENT, { detail: detail || {} }));
}

export function sanitizeRtdbKey(raw: string): string {
  return String(raw || '')
    .trim()
    .replace(/[.#$\[\]\/\\]/g, '_');
}

export function buildDirectConversationId(a: string, b: string): string {
  const idA = sanitizeRtdbKey(a);
  const idB = sanitizeRtdbKey(b);
  if (!idA || !idB) return '';
  const sorted = [idA, idB].sort((x, y) => x.localeCompare(y));
  return `dm__${sorted[0]}__${sorted[1]}`;
}

export function buildPrintRequestThreadKey(requestId: string): string {
  return `print_${sanitizeRtdbKey(requestId)}`;
}

export function buildTrackingTaskThreadKey(
  monthKey: string,
  teacherId: string,
  weekKey: string,
  itemKey: string
): string {
  return `track_${sanitizeRtdbKey(monthKey)}_${sanitizeRtdbKey(teacherId)}_${sanitizeRtdbKey(weekKey)}_${sanitizeRtdbKey(itemKey)}`;
}

/* ============================================================================
 * 1. COMMENT THREADS (Print Requests & Teacher Tracking Tasks)
 * ========================================================================== */

export interface AppCommentItem {
  id: string;
  threadKey: string;
  authorId: string;
  authorName: string;
  authorRole: CommRole;
  text: string;
  createdAt: string;
  acknowledgedBy?: Record<string, string>;
}

export type CommentThreadsMap = Record<string, AppCommentItem[]>;

function normalizeCommentNode(
  threadKey: string,
  id: string,
  raw: Record<string, unknown>
): AppCommentItem {
  return {
    id,
    threadKey,
    authorId: String(raw.authorId || ''),
    authorName: String(raw.authorName || ''),
    authorRole: raw.authorRole === 'admin' ? 'admin' : 'teacher',
    text: String(raw.text || ''),
    createdAt: String(raw.createdAt || ''),
    acknowledgedBy:
      raw.acknowledgedBy && typeof raw.acknowledgedBy === 'object'
        ? (raw.acknowledgedBy as Record<string, string>)
        : undefined,
  };
}

export function subscribeCommentThread(
  threadKey: string,
  callback: (items: AppCommentItem[]) => void
): () => void {
  const safeKey = sanitizeRtdbKey(threadKey);
  if (!safeKey) {
    callback([]);
    return () => {};
  }
  const threadRef = ref(studentRtdb, `appComments/${safeKey}`);
  return onValue(threadRef, (snap) => {
    const val = snap.val();
    if (!val || typeof val !== 'object') {
      callback([]);
      return;
    }
    const list: AppCommentItem[] = Object.entries(val as Record<string, Record<string, unknown>>)
      .map(([id, item]) => normalizeCommentNode(safeKey, id, item || {}))
      .filter((c) => c.text.trim().length > 0)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    callback(list);
  });
}

export function subscribeAllCommentThreads(
  callback: (threadsMap: CommentThreadsMap) => void
): () => void {
  const rootRef = ref(studentRtdb, 'appComments');
  return onValue(rootRef, (snap) => {
    const val = snap.val();
    if (!val || typeof val !== 'object') {
      callback({});
      return;
    }
    const result: CommentThreadsMap = {};
    for (const [threadKey, rawThread] of Object.entries(
      val as Record<string, Record<string, Record<string, unknown>>>
    )) {
      if (!rawThread || typeof rawThread !== 'object') continue;
      const list = Object.entries(rawThread)
        .map(([id, item]) => normalizeCommentNode(threadKey, id, item || {}))
        .filter((c) => c.text.trim().length > 0)
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      if (list.length > 0) {
        result[threadKey] = list;
      }
    }
    callback(result);
  });
}

export async function addThreadComment(params: {
  threadKey: string;
  authorId: string;
  authorName: string;
  authorRole: CommRole;
  text: string;
  notifyRecipientId?: string;
  notifyTitle?: string;
  notifyHref?: string;
}): Promise<string> {
  const safeKey = sanitizeRtdbKey(params.threadKey);
  const cleanText = params.text.trim();
  if (!safeKey || !cleanText) return '';

  const now = new Date().toISOString();
  const newRef = push(ref(studentRtdb, `appComments/${safeKey}`));
  const id = newRef.key || `${Date.now()}`;

  await set(newRef, {
    threadKey: safeKey,
    authorId: sanitizeRtdbKey(params.authorId),
    authorName: params.authorName.trim() || (params.authorRole === 'admin' ? 'Admin' : 'គ្រូបង្រៀន'),
    authorRole: params.authorRole,
    text: cleanText,
    createdAt: now,
  });

  if (
    params.notifyRecipientId &&
    sanitizeRtdbKey(params.notifyRecipientId) !== sanitizeRtdbKey(params.authorId)
  ) {
    await sendAppNotification({
      recipientId: params.notifyRecipientId,
      type: 'comment',
      title:
        params.notifyTitle ||
        (params.authorRole === 'admin'
          ? 'Admin បានផ្តល់មតិ (Comment)'
          : `${params.authorName} បានឆ្លើយតប Comment`),
      body: cleanText,
      senderName: params.authorName,
      senderRole: params.authorRole,
      href: params.notifyHref,
    });
  }

  return id;
}

export async function acknowledgeThreadComment(
  threadKey: string,
  commentId: string,
  participantId: string
): Promise<void> {
  const safeKey = sanitizeRtdbKey(threadKey);
  const safeUser = sanitizeRtdbKey(participantId);
  if (!safeKey || !commentId || !safeUser) return;
  await update(ref(studentRtdb, `appComments/${safeKey}/${commentId}/acknowledgedBy`), {
    [safeUser]: new Date().toISOString(),
  });
}

export async function deleteThreadComment(
  threadKey: string,
  commentId: string
): Promise<void> {
  const safeKey = sanitizeRtdbKey(threadKey);
  if (!safeKey || !commentId) return;
  await remove(ref(studentRtdb, `appComments/${safeKey}/${commentId}`));
}

/* ============================================================================
 * 2. UNIFIED NOTIFICATIONS (Admin & Teachers)
 * ========================================================================== */

export type AppNotificationType =
  | 'comment'
  | 'print_status'
  | 'print_request'
  | 'chat_message'
  | 'broadcast'
  | 'task_notice';

export interface AppNotificationItem {
  id: string;
  recipientId: string;
  type: AppNotificationType;
  title: string;
  body: string;
  senderName: string;
  senderRole: CommRole;
  href?: string;
  actionConversationId?: string;
  actionPeerId?: string;
  createdAt: string;
  readAt?: string;
}

export function subscribeUserNotifications(
  recipientId: string,
  callback: (items: AppNotificationItem[]) => void
): () => void {
  const safeId = sanitizeRtdbKey(recipientId);
  if (!safeId) {
    callback([]);
    return () => {};
  }
  const notifRef = ref(studentRtdb, `appNotifications/${safeId}`);
  return onValue(notifRef, (snap) => {
    const val = snap.val();
    if (!val || typeof val !== 'object') {
      callback([]);
      return;
    }
    const list: AppNotificationItem[] = Object.entries(
      val as Record<string, Record<string, unknown>>
    )
      .map(([id, raw]) => ({
        id,
        recipientId: safeId,
        type: (raw?.type as AppNotificationType) || 'comment',
        title: String(raw?.title || ''),
        body: String(raw?.body || ''),
        senderName: String(raw?.senderName || ''),
        senderRole: (raw?.senderRole === 'admin' ? 'admin' : 'teacher') as CommRole,
        href: raw?.href ? String(raw.href) : undefined,
        actionConversationId: raw?.actionConversationId
          ? String(raw.actionConversationId)
          : undefined,
        actionPeerId: raw?.actionPeerId ? String(raw.actionPeerId) : undefined,
        createdAt: String(raw?.createdAt || ''),
        readAt: raw?.readAt ? String(raw.readAt) : undefined,
      }))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 80);
    callback(list);
  });
}

export async function sendAppNotification(params: {
  recipientId: string;
  type: AppNotificationType;
  title: string;
  body: string;
  senderName: string;
  senderRole: CommRole;
  href?: string;
  actionConversationId?: string;
  actionPeerId?: string;
}): Promise<string> {
  const safeId = sanitizeRtdbKey(params.recipientId);
  if (!safeId) return '';
  const newRef = push(ref(studentRtdb, `appNotifications/${safeId}`));
  const payload: Record<string, unknown> = {
    recipientId: safeId,
    type: params.type,
    title: params.title,
    body: params.body,
    senderName: params.senderName,
    senderRole: params.senderRole,
    createdAt: new Date().toISOString(),
  };
  if (params.href) payload.href = params.href;
  if (params.actionConversationId) payload.actionConversationId = params.actionConversationId;
  if (params.actionPeerId) payload.actionPeerId = params.actionPeerId;
  await set(newRef, payload);
  return newRef.key || '';
}

export async function markNotificationRead(
  recipientId: string,
  notifId: string
): Promise<void> {
  const safeId = sanitizeRtdbKey(recipientId);
  if (!safeId || !notifId) return;
  await update(ref(studentRtdb, `appNotifications/${safeId}/${notifId}`), {
    readAt: new Date().toISOString(),
  });
}

export async function markAllNotificationsRead(
  recipientId: string,
  unreadIds: string[]
): Promise<void> {
  const safeId = sanitizeRtdbKey(recipientId);
  if (!safeId || unreadIds.length === 0) return;
  const now = new Date().toISOString();
  const patch: Record<string, unknown> = {};
  for (const id of unreadIds) {
    patch[`${id}/readAt`] = now;
  }
  await update(ref(studentRtdb, `appNotifications/${safeId}`), patch);
}

export async function deleteNotificationItem(
  recipientId: string,
  notifId: string
): Promise<void> {
  const safeId = sanitizeRtdbKey(recipientId);
  if (!safeId || !notifId) return;
  await remove(ref(studentRtdb, `appNotifications/${safeId}/${notifId}`));
}

/* ============================================================================
 * 3. IN-APP MESSENGER (Admin <-> Teacher, Teacher <-> Teacher, Admin Broadcast)
 * ========================================================================== */

export type ChatRefKind =
  | 'lesson'
  | 'class'
  | 'student'
  | 'attendance'
  | 'scores'
  | 'teacher_tracking'
  | 'print_request'
  | 'feature';

export interface ChatAppRef {
  kind: ChatRefKind;
  id: string;
  code?: string;
  title: string;
  subtitle?: string;
  href: string;
}

export interface ChatMessageItem {
  id: string;
  conversationId: string;
  senderId: string;
  senderName: string;
  senderRole: CommRole;
  text: string;
  refs?: ChatAppRef[];
  createdAt: string;
}

export interface ChatConversationMeta {
  id: string;
  kind: 'direct' | 'broadcast';
  participants: Record<string, boolean>;
  lastMessageText: string;
  lastMessageAt: string;
  lastSenderId: string;
  lastSenderName: string;
  lastSenderRole: CommRole;
  lastReadAt: Record<string, string>;
}

export function subscribeAllChatMeta(
  callback: (metas: Record<string, ChatConversationMeta>) => void
): () => void {
  const metaRef = ref(studentRtdb, 'appChatMeta');
  return onValue(metaRef, (snap) => {
    const val = snap.val();
    if (!val || typeof val !== 'object') {
      callback({});
      return;
    }
    const out: Record<string, ChatConversationMeta> = {};
    for (const [id, raw] of Object.entries(val as Record<string, Record<string, unknown>>)) {
      if (!raw || typeof raw !== 'object') continue;
      out[id] = {
        id,
        kind: raw.kind === 'broadcast' || id === BROADCAST_CONVERSATION_ID ? 'broadcast' : 'direct',
        participants:
          raw.participants && typeof raw.participants === 'object'
            ? (raw.participants as Record<string, boolean>)
            : {},
        lastMessageText: String(raw.lastMessageText || ''),
        lastMessageAt: String(raw.lastMessageAt || ''),
        lastSenderId: String(raw.lastSenderId || ''),
        lastSenderName: String(raw.lastSenderName || ''),
        lastSenderRole: raw.lastSenderRole === 'admin' ? 'admin' : 'teacher',
        lastReadAt:
          raw.lastReadAt && typeof raw.lastReadAt === 'object'
            ? (raw.lastReadAt as Record<string, string>)
            : {},
      };
    }
    callback(out);
  });
}

export function subscribeConversationMessages(
  conversationId: string,
  callback: (messages: ChatMessageItem[]) => void
): () => void {
  const safeId = sanitizeRtdbKey(conversationId);
  if (!safeId) {
    callback([]);
    return () => {};
  }
  const msgsRef = ref(studentRtdb, `appChatMessages/${safeId}`);
  return onValue(msgsRef, (snap) => {
    const val = snap.val();
    if (!val || typeof val !== 'object') {
      callback([]);
      return;
    }
    const list: ChatMessageItem[] = Object.entries(
      val as Record<string, Record<string, unknown>>
    )
      .map(([id, raw]) => ({
        id,
        conversationId: safeId,
        senderId: String(raw?.senderId || ''),
        senderName: String(raw?.senderName || ''),
        senderRole: (raw?.senderRole === 'admin' ? 'admin' : 'teacher') as CommRole,
        text: String(raw?.text || ''),
        refs: Array.isArray(raw?.refs) ? (raw.refs as ChatAppRef[]) : undefined,
        createdAt: String(raw?.createdAt || ''),
      }))
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    callback(list);
  });
}

export function isConversationUnreadForUser(
  meta: ChatConversationMeta | undefined,
  participantId: string
): boolean {
  if (!meta || !meta.lastMessageAt) return false;
  const safeId = sanitizeRtdbKey(participantId);
  if (!safeId) return false;
  if (meta.lastSenderId === safeId) return false;
  const readAt = meta.lastReadAt?.[safeId] || '';
  return !readAt || meta.lastMessageAt > readAt;
}

export async function markConversationRead(
  conversationId: string,
  participantId: string
): Promise<void> {
  const safeConv = sanitizeRtdbKey(conversationId);
  const safeUser = sanitizeRtdbKey(participantId);
  if (!safeConv || !safeUser) return;
  await update(ref(studentRtdb, `appChatMeta/${safeConv}/lastReadAt`), {
    [safeUser]: new Date().toISOString(),
  });
}

export async function sendChatMessage(params: {
  conversationId: string;
  kind: 'direct' | 'broadcast';
  senderId: string;
  senderName: string;
  senderRole: CommRole;
  recipientId?: string;
  broadcastRecipientIds?: string[];
  text: string;
  refs?: ChatAppRef[];
}): Promise<string> {
  const safeConv = sanitizeRtdbKey(params.conversationId);
  const safeSender = sanitizeRtdbKey(params.senderId);
  const cleanText = params.text.trim();
  const cleanRefs = (params.refs || []).filter((r) => Boolean(r && r.title && r.href));
  if (!safeConv || !safeSender || (!cleanText && cleanRefs.length === 0)) return '';

  const now = new Date().toISOString();
  const msgRef = push(ref(studentRtdb, `appChatMessages/${safeConv}`));
  const payload: Record<string, unknown> = {
    conversationId: safeConv,
    senderId: safeSender,
    senderName: params.senderName.trim() || (params.senderRole === 'admin' ? 'Admin' : 'គ្រូបង្រៀន'),
    senderRole: params.senderRole,
    text: cleanText,
    createdAt: now,
  };
  if (cleanRefs.length > 0) {
    payload.refs = cleanRefs;
  }
  await set(msgRef, payload);

  const previewText =
    cleanText ||
    (cleanRefs.length > 0
      ? `[ភ្ជាប់] ${cleanRefs[0].code ? `#${cleanRefs[0].code} ` : ''}${cleanRefs[0].title}`
      : '');

  const metaPatch: Record<string, unknown> = {
    kind: params.kind,
    lastMessageText: previewText.slice(0, 180),
    lastMessageAt: now,
    lastSenderId: safeSender,
    lastSenderName: payload.senderName,
    lastSenderRole: params.senderRole,
    [`participants/${safeSender}`]: true,
    [`lastReadAt/${safeSender}`]: now,
  };
  if (params.recipientId) {
    metaPatch[`participants/${sanitizeRtdbKey(params.recipientId)}`] = true;
  }
  await update(ref(studentRtdb, `appChatMeta/${safeConv}`), metaPatch);

  // Also push bell notification for Broadcast or Direct chat
  if (params.kind === 'broadcast' && Array.isArray(params.broadcastRecipientIds)) {
    const uniqueTargets = Array.from(
      new Set(params.broadcastRecipientIds.map(sanitizeRtdbKey))
    ).filter((id) => id && id !== safeSender);
    await Promise.all(
      uniqueTargets.map((tid) =>
        sendAppNotification({
          recipientId: tid,
          type: 'broadcast',
          title: `ប្រកាសរួមពី ${payload.senderName}`,
          body: previewText,
          senderName: String(payload.senderName),
          senderRole: params.senderRole,
          actionConversationId: BROADCAST_CONVERSATION_ID,
        })
      )
    );
  } else if (
    params.kind === 'direct' &&
    params.recipientId &&
    sanitizeRtdbKey(params.recipientId) !== safeSender
  ) {
    await sendAppNotification({
      recipientId: params.recipientId,
      type: 'chat_message',
      title: `សារថ្មីពី ${payload.senderName}`,
      body: previewText,
      senderName: String(payload.senderName),
      senderRole: params.senderRole,
      actionConversationId: safeConv,
      actionPeerId: safeSender,
    });
  }

  return msgRef.key || '';
}

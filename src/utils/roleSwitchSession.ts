export interface StorageLike {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
}

export const SESSION_STORAGE_KEYS = {
  userRole: 'userRole',
  userId: 'userId',
  userName: 'userName',
  teacherProfileId: 'teacherProfileId',
  actualUserRole: 'actualUserRole',
  actualUserId: 'actualUserId',
  actualUserName: 'actualUserName',
  actualTeacherProfileId: 'actualTeacherProfileId',
  switchedTeacherProfileId: 'switchedTeacherProfileId',
  switchedTeacherName: 'switchedTeacherName',
} as const;

export const SESSION_CHANGED_EVENT = 'bsis-session-changed';

export function dispatchSessionChanged(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(SESSION_CHANGED_EVENT));
  }
}

export function getAdminDefaultTeacherStorageKey(adminUserId: string): string {
  return `adminDefaultTeacher_${String(adminUserId || '').trim()}`;
}

export interface RoleSessionSnapshot {
  role: string;
  userId: string;
  userName: string;
  teacherProfileId: string;
  actualRole: string;
  actualUserId: string;
  actualUserName: string;
  actualTeacherProfileId: string;
  isRealAdmin: boolean;
  isSwitchedToTeacher: boolean;
  switchedTeacherProfileId: string;
  switchedTeacherName: string;
}

export type SwitchTeacherTarget = {
  id: string;
  fullName: string;
  linkedUserId?: string;
  photo?: string;
} | null;

export interface TeacherMatchCandidate {
  id?: string;
  fullName?: string;
  linkedUserId?: string;
}

function safeGet(storage: StorageLike | null | undefined, key: string): string {
  if (!storage) return '';
  try {
    return String(storage.getItem(key) || '').trim();
  } catch {
    return '';
  }
}

function safeSet(storage: StorageLike | null | undefined, key: string, value: string): void {
  if (!storage) return;
  try {
    storage.setItem(key, value);
  } catch {
    // ignore storage errors
  }
}

function safeRemove(storage: StorageLike | null | undefined, key: string): void {
  if (!storage) return;
  try {
    storage.removeItem(key);
  } catch {
    // ignore storage errors
  }
}

/**
 * Reads active + backed-up session keys and auto-backfills `actualUser*` when an Admin
 * was already logged in prior to this feature shipping.
 */
export function hydrateRoleSession(storage: StorageLike | null | undefined): RoleSessionSnapshot {
  const role = safeGet(storage, SESSION_STORAGE_KEYS.userRole);
  const userId = safeGet(storage, SESSION_STORAGE_KEYS.userId);
  const userName = safeGet(storage, SESSION_STORAGE_KEYS.userName);
  const teacherProfileId = safeGet(storage, SESSION_STORAGE_KEYS.teacherProfileId);

  let actualRole = safeGet(storage, SESSION_STORAGE_KEYS.actualUserRole);
  let actualUserId = safeGet(storage, SESSION_STORAGE_KEYS.actualUserId);
  let actualUserName = safeGet(storage, SESSION_STORAGE_KEYS.actualUserName);
  let actualTeacherProfileId = safeGet(storage, SESSION_STORAGE_KEYS.actualTeacherProfileId);

  if (role === 'admin' && !actualRole) {
    actualRole = 'admin';
    actualUserId = userId;
    actualUserName = userName;
    actualTeacherProfileId = teacherProfileId;
    safeSet(storage, SESSION_STORAGE_KEYS.actualUserRole, actualRole);
    if (actualUserId) safeSet(storage, SESSION_STORAGE_KEYS.actualUserId, actualUserId);
    if (actualUserName) safeSet(storage, SESSION_STORAGE_KEYS.actualUserName, actualUserName);
    if (actualTeacherProfileId) {
      safeSet(storage, SESSION_STORAGE_KEYS.actualTeacherProfileId, actualTeacherProfileId);
    }
  }

  const resolvedActualRole = actualRole || role;
  const resolvedActualUserId = actualUserId || userId;
  const resolvedActualUserName = actualUserName || userName;
  const isRealAdmin = resolvedActualRole === 'admin';
  const isSwitchedToTeacher = isRealAdmin && role === 'teacher';

  return {
    role,
    userId,
    userName,
    teacherProfileId,
    actualRole: resolvedActualRole,
    actualUserId: resolvedActualUserId,
    actualUserName: resolvedActualUserName,
    actualTeacherProfileId,
    isRealAdmin,
    isSwitchedToTeacher,
    switchedTeacherProfileId: isSwitchedToTeacher
      ? safeGet(storage, SESSION_STORAGE_KEYS.switchedTeacherProfileId)
      : '',
    switchedTeacherName: isSwitchedToTeacher
      ? safeGet(storage, SESSION_STORAGE_KEYS.switchedTeacherName)
      : '',
  };
}

/**
 * Sets a clean login session and clears any leftover role-switch state.
 */
export function initializeLoginSession(
  storage: StorageLike | null | undefined,
  user: { id: string; name: string; role: string; teacherProfileId?: string }
): void {
  const id = String(user.id || '').trim();
  const name = String(user.name || '').trim();
  const role = String(user.role || '').trim();
  const teacherProfileId = String(user.teacherProfileId || '').trim();

  safeSet(storage, SESSION_STORAGE_KEYS.userRole, role);
  safeSet(storage, SESSION_STORAGE_KEYS.userName, name);
  safeSet(storage, SESSION_STORAGE_KEYS.userId, id);

  safeSet(storage, SESSION_STORAGE_KEYS.actualUserRole, role);
  safeSet(storage, SESSION_STORAGE_KEYS.actualUserName, name);
  safeSet(storage, SESSION_STORAGE_KEYS.actualUserId, id);

  if (teacherProfileId) {
    safeSet(storage, SESSION_STORAGE_KEYS.teacherProfileId, teacherProfileId);
  } else {
    safeRemove(storage, SESSION_STORAGE_KEYS.teacherProfileId);
  }
  safeRemove(storage, SESSION_STORAGE_KEYS.actualTeacherProfileId);
  safeRemove(storage, SESSION_STORAGE_KEYS.switchedTeacherProfileId);
  safeRemove(storage, SESSION_STORAGE_KEYS.switchedTeacherName);
}

/**
 * Switches a real Admin session into Teacher mode (either linked to a chosen Teacher card
 * or using the Admin's own identity when `target === null`). Strictly a no-op for non-admins.
 */
export function switchAdminToTeacher(
  storage: StorageLike | null | undefined,
  target: SwitchTeacherTarget,
  options?: { rememberAsDefault?: boolean }
): RoleSessionSnapshot {
  const session = hydrateRoleSession(storage);
  if (!session.isRealAdmin) {
    return session;
  }

  safeSet(storage, SESSION_STORAGE_KEYS.actualUserRole, 'admin');
  if (session.actualUserId) {
    safeSet(storage, SESSION_STORAGE_KEYS.actualUserId, session.actualUserId);
  }
  if (session.actualUserName) {
    safeSet(storage, SESSION_STORAGE_KEYS.actualUserName, session.actualUserName);
  }
  if (session.actualTeacherProfileId) {
    safeSet(
      storage,
      SESSION_STORAGE_KEYS.actualTeacherProfileId,
      session.actualTeacherProfileId
    );
  }

  if (target && target.id) {
    const teacherName = String(target.fullName || '').trim() || session.actualUserName || 'គ្រូបង្រៀន';
    const nextUserId = String(target.linkedUserId || '').trim() || session.actualUserId;
    safeSet(storage, SESSION_STORAGE_KEYS.userRole, 'teacher');
    safeSet(storage, SESSION_STORAGE_KEYS.userName, teacherName);
    if (nextUserId) {
      safeSet(storage, SESSION_STORAGE_KEYS.userId, nextUserId);
    }
    safeSet(storage, SESSION_STORAGE_KEYS.teacherProfileId, target.id);
    safeSet(storage, SESSION_STORAGE_KEYS.switchedTeacherProfileId, target.id);
    safeSet(storage, SESSION_STORAGE_KEYS.switchedTeacherName, teacherName);

    if (options?.rememberAsDefault !== false && session.actualUserId) {
      setSavedDefaultTeacherId(storage, session.actualUserId, target.id);
    }
  } else {
    const selfName = session.actualUserName || 'Admin';
    safeSet(storage, SESSION_STORAGE_KEYS.userRole, 'teacher');
    safeSet(storage, SESSION_STORAGE_KEYS.userName, selfName);
    if (session.actualUserId) {
      safeSet(storage, SESSION_STORAGE_KEYS.userId, session.actualUserId);
    }
    safeRemove(storage, SESSION_STORAGE_KEYS.teacherProfileId);
    safeSet(storage, SESSION_STORAGE_KEYS.switchedTeacherProfileId, '__self__');
    safeSet(storage, SESSION_STORAGE_KEYS.switchedTeacherName, selfName);
  }

  return hydrateRoleSession(storage);
}

/**
 * Restores a real Admin session from Teacher mode back to full Admin mode.
 */
export function restoreAdminFromTeacher(
  storage: StorageLike | null | undefined,
  resolvedOwnTeacherId?: string | null
): RoleSessionSnapshot {
  const session = hydrateRoleSession(storage);
  if (!session.isRealAdmin) {
    return session;
  }

  safeSet(storage, SESSION_STORAGE_KEYS.userRole, 'admin');
  if (session.actualUserId) {
    safeSet(storage, SESSION_STORAGE_KEYS.userId, session.actualUserId);
  }
  if (session.actualUserName) {
    safeSet(storage, SESSION_STORAGE_KEYS.userName, session.actualUserName);
  }

  const restoredTeacherId = String(
    resolvedOwnTeacherId || session.actualTeacherProfileId || ''
  ).trim();
  if (restoredTeacherId) {
    safeSet(storage, SESSION_STORAGE_KEYS.teacherProfileId, restoredTeacherId);
  } else {
    safeRemove(storage, SESSION_STORAGE_KEYS.teacherProfileId);
  }

  safeRemove(storage, SESSION_STORAGE_KEYS.switchedTeacherProfileId);
  safeRemove(storage, SESSION_STORAGE_KEYS.switchedTeacherName);

  return hydrateRoleSession(storage);
}

/**
 * Clears active + backed-up session keys on explicit Logout.
 */
export function clearAllSessionStorage(storage: StorageLike | null | undefined): void {
  Object.values(SESSION_STORAGE_KEYS).forEach((key) => safeRemove(storage, key));
}

export function getSavedDefaultTeacherId(
  storage: StorageLike | null | undefined,
  adminUserId: string
): string {
  const cleanId = String(adminUserId || '').trim();
  if (!cleanId) return '';
  return safeGet(storage, getAdminDefaultTeacherStorageKey(cleanId));
}

export function setSavedDefaultTeacherId(
  storage: StorageLike | null | undefined,
  adminUserId: string,
  teacherId: string
): void {
  const cleanAdminId = String(adminUserId || '').trim();
  const cleanTeacherId = String(teacherId || '').trim();
  if (!cleanAdminId) return;
  const key = getAdminDefaultTeacherStorageKey(cleanAdminId);
  if (cleanTeacherId) {
    safeSet(storage, key, cleanTeacherId);
  } else {
    safeRemove(storage, key);
  }
}

export function findOwnTeacherProfile<T extends TeacherMatchCandidate>(
  teachers: T[],
  actualUserId: string,
  actualUserName: string,
  savedDefaultTeacherId?: string
): T | null {
  if (!Array.isArray(teachers) || teachers.length === 0) return null;
  const uid = String(actualUserId || '').trim();
  const uname = String(actualUserName || '').trim().toLowerCase();
  const savedId = String(savedDefaultTeacherId || '').trim();

  if (uid) {
    const byLinked = teachers.find((t) => String(t?.linkedUserId || '').trim() === uid);
    if (byLinked) return byLinked;
  }

  if (savedId) {
    const bySaved = teachers.find((t) => String(t?.id || '').trim() === savedId);
    if (bySaved) return bySaved;
  }

  if (uname) {
    const byName = teachers.find(
      (t) => String(t?.fullName || '').trim().toLowerCase() === uname
    );
    if (byName) return byName;
  }

  return null;
}

/**
 * Resolves the honest actor attribution for Audit Log writes even while Admin
 * is temporarily acting inside Teacher mode.
 */
export function resolveAuditActorFromStorage(storage: StorageLike | null | undefined): {
  actorId: string;
  actorName: string;
  actorRole: string;
} {
  const activeRole = safeGet(storage, SESSION_STORAGE_KEYS.userRole);
  const activeId = safeGet(storage, SESSION_STORAGE_KEYS.userId);
  const activeName = safeGet(storage, SESSION_STORAGE_KEYS.userName);

  const actualRole = safeGet(storage, SESSION_STORAGE_KEYS.actualUserRole);
  const actualId = safeGet(storage, SESSION_STORAGE_KEYS.actualUserId);
  const actualName = safeGet(storage, SESSION_STORAGE_KEYS.actualUserName);
  const switchedName = safeGet(storage, SESSION_STORAGE_KEYS.switchedTeacherName);

  if (actualRole === 'admin' && activeRole === 'teacher') {
    const adminBase = actualName || activeName || 'Admin';
    const label =
      switchedName && switchedName !== adminBase
        ? `${adminBase} (ក្នុងនាមគ្រូ៖ ${switchedName})`
        : `${adminBase} (របៀបគ្រូ)`;
    return {
      actorId: actualId || activeId || 'system',
      actorName: label,
      actorRole: 'admin',
    };
  }

  return {
    actorId: activeId || 'system',
    actorName: activeName || 'System',
    actorRole: activeRole || 'system',
  };
}

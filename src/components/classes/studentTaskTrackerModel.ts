import {
  deleteR2File,
  getR2PresignedUrl,
  uploadFileToR2,
} from '@/services/db/StorageService';
import { formatDateToDMY } from '@/utils/dateFormatter';
import type { WeekKey } from '@/components/teacher-tracking/trackingModel';
import {
  buildTopicPostViewHref,
  classifyAttachmentKind,
  type TopicPrintAttachment,
} from '@/components/teacher-tracking/topicPrintModel';

export type TrackerColumns = 1 | 2 | 3;
export type TrackerThemeKey = 'indigo' | 'emerald' | 'blue' | 'rose' | 'amber' | 'purple';
export type TaskKind = 'homework' | 'task';
export type ParentReportViewMode = 'all' | 'pending_only' | 'done_only';
export type ParentReportDisplayLayout = 'grid' | 'grouped';
export type ScoreGradingMode = 'full' | 'actual';
export type ScoreSyncMode = 'sum' | 'replace';
export type AssignmentMode = 'individual' | 'group';

export interface TaskGroup {
  id: string;
  name: string;
  color?: string;
  leaderId?: string;
  memberIds: string[];
}

export const GROUP_THEME_COLORS = [
  '#4f46e5',
  '#0ea5e9',
  '#10b981',
  '#f59e0b',
  '#ec4899',
  '#8b5cf6',
  '#ef4444',
  '#14b8a6',
];

export interface HomeworkLinkedPost {
  postCode: string;
  postId: string;
  collectionName: 'lessons' | 'methodologies';
  title: string;
  subtitle?: string;
}

export interface HomeworkR2Attachment {
  id: string;
  key: string;
  fileName: string;
  originalName: string;
  mimeType: string;
  kind: 'image' | 'pdf' | 'document' | 'other';
  sizeBytes: number;
  url: string;
  proxyUrl: string;
  downloadUrl: string;
  publicUrl: string | null;
  uploadedAt: string;
}

export interface ClassStudentTaskTracker {
  id: string;
  classId: string;
  taskKind: TaskKind;
  title: string;
  subtitle?: string;
  contentText?: string;
  linkedPosts?: HomeworkLinkedPost[];
  externalUrl?: string;
  attachments?: HomeworkR2Attachment[];
  r2RecordKey?: string;
  dueDate?: string;
  columns: TrackerColumns;
  themeColor: TrackerThemeKey;
  checkedMap: Record<string, boolean>;
  studentNotesMap?: Record<string, string>;
  scoreEnabled?: boolean;
  scoreMax?: number;
  scoreColumnKey?: string;
  scoreTargetMonth?: string;
  scoreGradingMode?: ScoreGradingMode;
  studentScoresMap?: Record<string, number>;
  scoreSyncedAt?: string;
  scoreSyncedColumnLabel?: string;
  isCompleted?: boolean;
  completedAt?: string;
  completedBy?: string;
  assignmentMode?: AssignmentMode;
  groups?: TaskGroup[];
  groupCheckedMap?: Record<string, boolean>;
  groupScoresMap?: Record<string, number>;
  groupNotesMap?: Record<string, string>;
  monthKey?: string;
  weekKey?: WeekKey;
  teacherId?: string;
  teacherName?: string;
  batchGroupId?: string;
  createdBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface HomeworkWeekContext {
  monthKey: string;
  weekKey: WeekKey;
  weekLabel?: string;
  teacherId?: string;
  teacherName?: string;
}

export const THEME_PALETTES: Record<
  TrackerThemeKey,
  { label: string; headerBg: string; accent: string; softBg: string; border: string }
> = {
  indigo: {
    label: 'ខៀវស្វាយ',
    headerBg: 'linear-gradient(135deg, #4338ca 0%, #6366f1 100%)',
    accent: '#4f46e5',
    softBg: '#eef2ff',
    border: '#c7d2fe',
  },
  blue: {
    label: 'ខៀវ',
    headerBg: 'linear-gradient(135deg, #1d4ed8 0%, #0ea5e9 100%)',
    accent: '#2563eb',
    softBg: '#eff6ff',
    border: '#bfdbfe',
  },
  emerald: {
    label: 'បៃតង',
    headerBg: 'linear-gradient(135deg, #047857 0%, #10b981 100%)',
    accent: '#059669',
    softBg: '#ecfdf5',
    border: '#a7f3d0',
  },
  purple: {
    label: 'ស្វាយ',
    headerBg: 'linear-gradient(135deg, #6d28d9 0%, #a855f7 100%)',
    accent: '#7c3aed',
    softBg: '#f5f3ff',
    border: '#ddd6fe',
  },
  rose: {
    label: 'ផ្កាឈូក',
    headerBg: 'linear-gradient(135deg, #be123c 0%, #f43f5e 100%)',
    accent: '#e11d48',
    softBg: '#fff1f2',
    border: '#fecdd3',
  },
  amber: {
    label: 'ទឹកក្រូច',
    headerBg: 'linear-gradient(135deg, #b45309 0%, #f59e0b 100%)',
    accent: '#d97706',
    softBg: '#fffbeb',
    border: '#fde68a',
  },
};

export function getTodayYMD(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getStudentsForClass(cls: any, allStudents: any[]): any[] {
  if (!cls) return [];
  const ids: string[] = Array.isArray(cls.studentIds)
    ? cls.studentIds
    : Array.isArray(cls.studentsData)
      ? cls.studentsData.map((s: any) => s?.id).filter(Boolean)
      : [];
  const byId = new Map<string, any>();
  allStudents.forEach((s) => {
    if (s?.id) byId.set(String(s.id), s);
  });
  if (Array.isArray(cls.studentsData)) {
    cls.studentsData.forEach((s: any) => {
      if (s?.id && !byId.has(String(s.id))) {
        byId.set(String(s.id), s);
      }
    });
  }
  const seen = new Set<string>();
  const matched: any[] = [];
  ids.forEach((rawId) => {
    const id = String(rawId || '');
    if (!id || seen.has(id)) return;
    seen.add(id);
    const found = byId.get(id);
    if (found) matched.push(found);
  });
  return matched.sort((a, b) =>
    String(a.fullName || a.name || '').localeCompare(String(b.fullName || b.name || ''), 'km')
  );
}

export function normalizeHomeworkLinkedPosts(raw: any): HomeworkLinkedPost[] {
  const arr = Array.isArray(raw)
    ? raw
    : raw && typeof raw === 'object'
      ? Object.values(raw)
      : [];
  const out: HomeworkLinkedPost[] = [];
  const seen = new Set<string>();
  for (const item of arr) {
    if (!item || typeof item !== 'object') continue;
    const postId = String(item.postId || item.id || '').trim();
    const postCode = String(item.postCode || '').trim();
    const title = String(item.title || '').trim() || `#${postCode || postId}`;
    if (!postId && !postCode && !title) continue;
    const key = `${postCode}|${postId}|${title}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      postCode,
      postId,
      collectionName: item.collectionName === 'methodologies' ? 'methodologies' : 'lessons',
      title,
      ...(typeof item.subtitle === 'string' && item.subtitle.trim()
        ? { subtitle: item.subtitle.trim() }
        : {}),
    });
  }
  return out;
}

export function normalizeHomeworkAttachments(raw: any): HomeworkR2Attachment[] {
  const arr = Array.isArray(raw)
    ? raw
    : raw && typeof raw === 'object'
      ? Object.values(raw)
      : [];
  const out: HomeworkR2Attachment[] = [];
  for (const item of arr) {
    if (!item || typeof item !== 'object') continue;
    const key = String(item.key || '').trim();
    const proxyUrl = String(item.proxyUrl || '').trim() || (key ? `/api/r2/file?key=${encodeURIComponent(key)}` : '');
    const publicUrl = typeof item.publicUrl === 'string' && item.publicUrl.trim() ? item.publicUrl.trim() : null;
    const url = String(item.url || publicUrl || proxyUrl || '').trim();
    const downloadUrl =
      String(item.downloadUrl || '').trim() ||
      (key ? `/api/r2/file?key=${encodeURIComponent(key)}&download=1` : url);
    if (!key && !url && !proxyUrl) continue;

    const fileName = String(item.fileName || item.name || key.split('/').pop() || 'attachment').trim();
    const originalName = String(item.originalName || fileName).trim();
    const mimeType = String(item.mimeType || '').trim();
    const kind =
      item.kind === 'image' || item.kind === 'pdf' || item.kind === 'document' || item.kind === 'other'
        ? item.kind
        : classifyAttachmentKind(mimeType, fileName);

    out.push({
      id: String(item.id || key || `hw_att_${Date.now()}`).trim(),
      key,
      fileName,
      originalName,
      mimeType,
      kind,
      sizeBytes: Number.isFinite(Number(item.sizeBytes)) ? Math.max(0, Math.round(Number(item.sizeBytes))) : 0,
      url,
      proxyUrl,
      downloadUrl,
      publicUrl,
      uploadedAt: String(item.uploadedAt || '').trim(),
    });
  }
  return out;
}

export function normalizeTaskGroups(raw: unknown): TaskGroup[] {
  const arr = Array.isArray(raw)
    ? raw
    : raw && typeof raw === 'object'
      ? Object.values(raw as Record<string, unknown>)
      : [];
  const out: TaskGroup[] = [];
  const assignedStudentIds = new Set<string>();
  arr.forEach((item, idx) => {
    if (!item || typeof item !== 'object') return;
    const r = item as Record<string, unknown>;
    const id = String(r.id || `grp_${idx + 1}`).trim();
    if (!id) return;
    const rawMembers = Array.isArray(r.memberIds)
      ? r.memberIds
      : r.memberIds && typeof r.memberIds === 'object'
        ? Object.values(r.memberIds as Record<string, unknown>)
        : [];
    const memberIds: string[] = [];
    for (const mId of rawMembers) {
      const cleanId = String(mId || '').trim();
      if (!cleanId || assignedStudentIds.has(cleanId)) continue;
      assignedStudentIds.add(cleanId);
      memberIds.push(cleanId);
    }
    const leaderRaw = typeof r.leaderId === 'string' ? r.leaderId.trim() : '';
    const leaderId = leaderRaw && memberIds.includes(leaderRaw) ? leaderRaw : undefined;
    out.push({
      id,
      name: String(r.name || `ក្រុមទី ${idx + 1}`).trim(),
      ...(typeof r.color === 'string' && r.color.trim() ? { color: r.color.trim() } : {}),
      ...(leaderId ? { leaderId } : {}),
      memberIds,
    });
  });
  return out;
}

const VALID_WEEKS = new Set<WeekKey>(['w1', 'w2', 'w3', 'w4', 'w5']);

export function normalizeTaskTracker(raw: any): ClassStudentTaskTracker | null {
  if (!raw || typeof raw !== 'object' || !raw.id || !raw.classId) return null;
  const checkedMapRaw = raw.checkedMap && typeof raw.checkedMap === 'object' ? raw.checkedMap : {};
  const checkedMap: Record<string, boolean> = {};
  for (const [k, v] of Object.entries(checkedMapRaw)) {
    if (Boolean(v)) checkedMap[String(k)] = true;
  }

  const notesRaw = raw.studentNotesMap && typeof raw.studentNotesMap === 'object' ? raw.studentNotesMap : {};
  const studentNotesMap: Record<string, string> = {};
  for (const [k, v] of Object.entries(notesRaw)) {
    const cleanNote = typeof v === 'string' ? v.trim() : '';
    if (cleanNote) studentNotesMap[String(k)] = cleanNote;
  }

  const scoresRaw = raw.studentScoresMap && typeof raw.studentScoresMap === 'object' ? raw.studentScoresMap : {};
  const studentScoresMap: Record<string, number> = {};
  for (const [k, v] of Object.entries(scoresRaw)) {
    const n = Number(v);
    if (Number.isFinite(n) && n >= 0) {
      studentScoresMap[String(k)] = Math.round(n * 1000) / 1000;
    }
  }

  const parsedScoreMax = Number(raw.scoreMax);
  const scoreMax =
    Number.isFinite(parsedScoreMax) && parsedScoreMax > 0
      ? Math.round(parsedScoreMax * 1000) / 1000
      : undefined;

  const scoreTargetMonthRaw = typeof raw.scoreTargetMonth === 'string' ? raw.scoreTargetMonth.trim() : '';
  const scoreTargetMonth = /^\d{4}-\d{2}$/.test(scoreTargetMonthRaw) ? scoreTargetMonthRaw : '';

  const groupCheckedRaw = raw.groupCheckedMap && typeof raw.groupCheckedMap === 'object' ? raw.groupCheckedMap : {};
  const groupCheckedMap: Record<string, boolean> = {};
  for (const [k, v] of Object.entries(groupCheckedRaw)) {
    if (Boolean(v)) groupCheckedMap[String(k)] = true;
  }

  const groupScoresRaw = raw.groupScoresMap && typeof raw.groupScoresMap === 'object' ? raw.groupScoresMap : {};
  const groupScoresMap: Record<string, number> = {};
  for (const [k, v] of Object.entries(groupScoresRaw)) {
    const n = Number(v);
    if (Number.isFinite(n) && n >= 0) {
      groupScoresMap[String(k)] = Math.round(n * 1000) / 1000;
    }
  }

  const groupNotesRaw = raw.groupNotesMap && typeof raw.groupNotesMap === 'object' ? raw.groupNotesMap : {};
  const groupNotesMap: Record<string, string> = {};
  for (const [k, v] of Object.entries(groupNotesRaw)) {
    const cleanNote = typeof v === 'string' ? v.trim() : '';
    if (cleanNote) groupNotesMap[String(k)] = cleanNote;
  }

  const weekRaw = String(raw.weekKey || '').trim() as WeekKey;
  return {
    id: String(raw.id),
    classId: String(raw.classId),
    taskKind: raw.taskKind === 'homework' ? 'homework' : 'task',
    title: String(raw.title || (raw.taskKind === 'homework' ? 'កិច្ចការផ្ទះ' : 'ការងារសិស្ស')),
    subtitle: typeof raw.subtitle === 'string' ? raw.subtitle : '',
    contentText: typeof raw.contentText === 'string' ? raw.contentText : '',
    linkedPosts: normalizeHomeworkLinkedPosts(raw.linkedPosts),
    externalUrl: typeof raw.externalUrl === 'string' ? raw.externalUrl.trim() : '',
    attachments: normalizeHomeworkAttachments(raw.attachments),
    r2RecordKey: typeof raw.r2RecordKey === 'string' ? raw.r2RecordKey.trim() : '',
    dueDate: typeof raw.dueDate === 'string' ? raw.dueDate : '',
    columns: raw.columns === 1 || raw.columns === 3 ? raw.columns : 2,
    themeColor:
      raw.themeColor && raw.themeColor in THEME_PALETTES
        ? (raw.themeColor as TrackerThemeKey)
        : raw.taskKind === 'homework'
          ? 'blue'
          : 'indigo',
    checkedMap,
    studentNotesMap,
    scoreEnabled: Boolean(raw.scoreEnabled),
    ...(scoreMax !== undefined ? { scoreMax } : {}),
    scoreColumnKey: typeof raw.scoreColumnKey === 'string' ? raw.scoreColumnKey.trim() : 'homework',
    scoreTargetMonth,
    scoreGradingMode: raw.scoreGradingMode === 'actual' ? 'actual' : 'full',
    studentScoresMap,
    scoreSyncedAt: typeof raw.scoreSyncedAt === 'string' ? raw.scoreSyncedAt.trim() : '',
    scoreSyncedColumnLabel:
      typeof raw.scoreSyncedColumnLabel === 'string' ? raw.scoreSyncedColumnLabel.trim() : '',
    isCompleted: Boolean(raw.isCompleted),
    completedAt: typeof raw.completedAt === 'string' ? raw.completedAt.trim() : '',
    completedBy: typeof raw.completedBy === 'string' ? raw.completedBy.trim() : '',
    assignmentMode: raw.assignmentMode === 'group' ? 'group' : 'individual',
    groups: normalizeTaskGroups(raw.groups),
    groupCheckedMap,
    groupScoresMap,
    groupNotesMap,
    monthKey: typeof raw.monthKey === 'string' ? raw.monthKey.trim() : '',
    weekKey: VALID_WEEKS.has(weekRaw) ? weekRaw : undefined,
    teacherId: typeof raw.teacherId === 'string' ? raw.teacherId.trim() : '',
    teacherName: typeof raw.teacherName === 'string' ? raw.teacherName.trim() : '',
    batchGroupId: typeof raw.batchGroupId === 'string' ? raw.batchGroupId.trim() : '',
    createdBy: typeof raw.createdBy === 'string' ? raw.createdBy : '',
    createdAt: String(raw.createdAt || ''),
    updatedAt: String(raw.updatedAt || ''),
  };
}

export function sortTrackersNewestFirst(items: ClassStudentTaskTracker[]): ClassStudentTaskTracker[] {
  return [...items].sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
}

export function getClassesForTeacher(
  allClasses: any[],
  teacher?: { id?: string; linkedUserId?: string; fullName?: string; name?: string } | null
): any[] {
  if (!Array.isArray(allClasses) || !teacher) return [];
  const tId = String(teacher.id || '').trim();
  const linkedId = String(teacher.linkedUserId || '').trim();
  const tName = String(teacher.fullName || teacher.name || '').trim().toLowerCase();
  return allClasses.filter((c) => {
    if (!c) return false;
    const cTid = String(c.teacherId || '').trim();
    if (tId && cTid === tId) return true;
    if (linkedId && cTid === linkedId) return true;
    const cName = String(c.teacherName || '').trim().toLowerCase();
    if (tName && cName && cName === tName) return true;
    return false;
  });
}

export function resolveWeekKeyForDate(ymdStr?: string | null): WeekKey {
  const m = String(ymdStr || '').trim().match(/^\d{4}-\d{2}-(\d{2})/);
  const day = m ? Number(m[1]) : new Date().getDate();
  if (!Number.isFinite(day) || day <= 7) return 'w1';
  if (day <= 14) return 'w2';
  if (day <= 21) return 'w3';
  if (day <= 28) return 'w4';
  return 'w5';
}

export function filterHomeworksForTeacherWeek(
  trackers: ClassStudentTaskTracker[],
  params: {
    monthKey: string;
    weekKey: WeekKey;
    teacherId?: string;
    teacherClassIds?: Set<string>;
  }
): ClassStudentTaskTracker[] {
  const { monthKey, weekKey, teacherId, teacherClassIds } = params;
  return trackers.filter((t) => {
    if (t.taskKind !== 'homework') return false;
    const belongsToTeacher =
      (Boolean(teacherId) && t.teacherId === teacherId) ||
      (Boolean(teacherClassIds) && teacherClassIds!.has(t.classId));
    if (!belongsToTeacher) return false;

    const effMonth =
      t.monthKey ||
      (t.dueDate && t.dueDate.length >= 7 ? t.dueDate.slice(0, 7) : t.createdAt.slice(0, 7));
    if (effMonth !== monthKey) return false;

    const effWeek = t.weekKey || resolveWeekKeyForDate(t.dueDate || t.createdAt.slice(0, 10));
    return effWeek === weekKey;
  });
}

export function toTopicAttachmentViewerItem(att: HomeworkR2Attachment): TopicPrintAttachment {
  const safeSrc = att.proxyUrl || att.publicUrl || att.url;
  return {
    id: att.id,
    fileId: '',
    fileName: att.originalName || att.fileName,
    originalName: att.originalName || att.fileName,
    mimeType: att.mimeType,
    kind: att.kind,
    sizeBytes: att.sizeBytes,
    viewUrl: safeSrc,
    previewUrl: safeSrc,
    downloadUrl: att.downloadUrl || safeSrc,
    uploadedAt: att.uploadedAt,
  };
}

export function filterStudentEntriesByViewMode<T extends { student: any; originalIndex: number }>(
  entries: T[],
  checkedMap: Record<string, boolean>,
  viewMode: ParentReportViewMode
): T[] {
  return entries.filter(({ student }) => {
    const isDone = Boolean(checkedMap?.[student?.id]);
    if (viewMode === 'done_only') return isDone;
    if (viewMode === 'pending_only') return !isDone;
    return true;
  });
}

export function findStudentGroupOnTracker(
  tracker: Pick<ClassStudentTaskTracker, 'assignmentMode' | 'groups'> | null | undefined,
  studentId: string
): TaskGroup | null {
  if (!tracker || tracker.assignmentMode !== 'group' || !Array.isArray(tracker.groups)) {
    return null;
  }
  const sid = String(studentId || '').trim();
  if (!sid) return null;
  return tracker.groups.find((g) => g.memberIds.includes(sid)) || null;
}

export function isStudentDoneOnTracker(
  tracker: Pick<ClassStudentTaskTracker, 'assignmentMode' | 'groups' | 'groupCheckedMap' | 'checkedMap'> | null | undefined,
  studentId: string
): boolean {
  if (!tracker) return false;
  if (tracker.assignmentMode === 'group') {
    const grp = findStudentGroupOnTracker(tracker, studentId);
    if (!grp) return false;
    return Boolean(tracker.groupCheckedMap?.[grp.id]);
  }
  return Boolean(tracker.checkedMap?.[studentId]);
}

export function getTrackerDoneStats(
  tracker: Pick<ClassStudentTaskTracker, 'assignmentMode' | 'groups' | 'groupCheckedMap' | 'checkedMap'> | null | undefined,
  students: any[]
): { total: number; done: number; pending: number; pct: number; groupTotal: number; groupDone: number } {
  const total = students.length;
  if (!tracker) {
    return { total, done: 0, pending: total, pct: 0, groupTotal: 0, groupDone: 0 };
  }
  const groups = tracker.assignmentMode === 'group' ? tracker.groups || [] : [];
  const groupTotal = groups.length;
  const groupDone = groups.filter((g) => Boolean(tracker.groupCheckedMap?.[g.id])).length;

  let done = 0;
  students.forEach((s) => {
    if (s?.id && isStudentDoneOnTracker(tracker, String(s.id))) done += 1;
  });
  const pending = Math.max(0, total - done);
  const pct = total > 0 ? Math.round((done / total) * 100) : 0;
  return { total, done, pending, pct, groupTotal, groupDone };
}

export function syncCheckedMapFromGroups(
  groups: TaskGroup[],
  groupCheckedMap: Record<string, boolean>
): Record<string, boolean> {
  const nextChecked: Record<string, boolean> = {};
  for (const grp of groups) {
    if (!groupCheckedMap[grp.id]) continue;
    for (const sid of grp.memberIds) {
      if (sid) nextChecked[sid] = true;
    }
  }
  return nextChecked;
}

export function assignStudentToTaskGroup(
  groups: TaskGroup[],
  targetGroupId: string,
  studentId: string
): TaskGroup[] {
  const cleanSid = String(studentId || '').trim();
  if (!cleanSid) return groups;
  return groups.map((g) => {
    const withoutStudent = g.memberIds.filter((id) => id !== cleanSid);
    const nextLeader = g.leaderId === cleanSid && g.id !== targetGroupId ? undefined : g.leaderId;
    if (g.id === targetGroupId) {
      return {
        ...g,
        ...(nextLeader ? { leaderId: nextLeader } : {}),
        memberIds: [...withoutStudent, cleanSid],
      };
    }
    const { leaderId: _droppedLeader, ...rest } = g;
    void _droppedLeader;
    return {
      ...rest,
      ...(nextLeader ? { leaderId: nextLeader } : {}),
      memberIds: withoutStudent,
    };
  });
}

export function removeStudentFromTaskGroup(
  groups: TaskGroup[],
  groupId: string,
  studentId: string
): TaskGroup[] {
  const cleanSid = String(studentId || '').trim();
  return groups.map((g) => {
    if (g.id !== groupId) return g;
    const nextMembers = g.memberIds.filter((id) => id !== cleanSid);
    const { leaderId, ...rest } = g;
    return {
      ...rest,
      ...(leaderId && leaderId !== cleanSid ? { leaderId } : {}),
      memberIds: nextMembers,
    };
  });
}

export function autoSplitStudentsIntoTaskGroups(
  students: any[],
  numGroups: number,
  balanceGender = true
): TaskGroup[] {
  const valid = students.filter((s) => Boolean(s?.id));
  if (valid.length === 0) return [];
  const k = Math.max(1, Math.min(Math.floor(numGroups) || 1, valid.length));
  const buckets: string[][] = Array.from({ length: k }, () => []);

  const shuffle = <T,>(arr: T[]): T[] => {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  };

  if (!balanceGender) {
    shuffle(valid).forEach((st, idx) => buckets[idx % k].push(String(st.id)));
  } else {
    const isFemale = (st: any) => {
      const g = String(st?.gender || '').trim().toLowerCase();
      return g === 'ស្រី' || g === 'female' || g === 'f' || g === 'girl';
    };
    const isMale = (st: any) => {
      const g = String(st?.gender || '').trim().toLowerCase();
      return g === 'ប្រុស' || g === 'male' || g === 'm' || g === 'boy';
    };
    const females = shuffle(valid.filter(isFemale));
    const males = shuffle(valid.filter(isMale));
    const others = shuffle(valid.filter((s) => !isFemale(s) && !isMale(s)));
    const ordered = [...females, ...males, ...others];
    ordered.forEach((st, idx) => buckets[idx % k].push(String(st.id)));
  }

  return buckets.map((memberIds, idx) => ({
    id: `tgrp_${Date.now().toString(36)}_${idx + 1}`,
    name: `ក្រុមទី ${idx + 1}`,
    color: GROUP_THEME_COLORS[idx % GROUP_THEME_COLORS.length],
    memberIds,
  }));
}

export function buildParentReportTextSummary(params: {
  tracker: ClassStudentTaskTracker;
  className: string;
  teacherName?: string;
  students: any[];
  viewMode: ParentReportViewMode;
  includeContent?: boolean;
}): string {
  const { tracker, className, teacherName, students, viewMode, includeContent = true } = params;
  const doneList: string[] = [];
  const pendingList: string[] = [];

  students.forEach((st, idx) => {
    const name = String(st?.fullName || st?.name || `សិស្ស ${idx + 1}`).trim();
    const grp = findStudentGroupOnTracker(tracker, String(st?.id || ''));
    const note = tracker.studentNotesMap?.[st?.id] ? ` (${tracker.studentNotesMap[st.id]})` : '';
    const grpTag = grp ? ` [${grp.name}]` : '';
    const line = `${idx + 1}. ${name}${grpTag}${note}`;
    if (isStudentDoneOnTracker(tracker, String(st?.id || ''))) {
      doneList.push(line);
    } else {
      pendingList.push(line);
    }
  });

  const total = students.length;
  const pct = total > 0 ? Math.round((doneList.length / total) * 100) : 0;
  const headerLines = [
    `${tracker.assignmentMode === 'group' ? '👥 ការងារក្រុម' : tracker.taskKind === 'homework' ? '📚 កិច្ចការផ្ទះ (Homework)' : 'ការងារសិស្ស'} — ថ្នាក់ ${className}${teacherName ? ` • គ្រូ៖ ${teacherName}` : ''}`,
    `📝 ${tracker.title}`,
  ];
  if (tracker.subtitle) headerLines.push(`↳ ${tracker.subtitle}`);
  if (tracker.dueDate) headerLines.push(`📅 ថ្ងៃកំណត់៖ ${formatDateToDMY(tracker.dueDate)}`);

  if (includeContent) {
    if (tracker.contentText?.trim()) {
      headerLines.push(`📖 ខ្លឹមសារ៖ ${tracker.contentText.trim()}`);
    }
    if (tracker.linkedPosts && tracker.linkedPosts.length > 0) {
      const origin = typeof window !== 'undefined' ? window.location.origin : '';
      const links = tracker.linkedPosts.map((lp) => {
        const href = buildTopicPostViewHref(lp.postCode, lp.postId);
        return `• ${lp.title}${lp.subtitle ? ` (${lp.subtitle})` : ''}${href ? ` → ${origin}${href}` : ''}`;
      });
      headerLines.push(`🔗 មេរៀនក្នុង App:\n${links.join('\n')}`);
    }
    if (tracker.externalUrl?.trim()) {
      headerLines.push(`🌐 Link: ${tracker.externalUrl.trim()}`);
    }
  }

  headerLines.push(`📊 សរុប ${total} នាក់ | ✅ បានធ្វើ៖ ${doneList.length} (${pct}%) | ⏳ មិនទាន់ធ្វើ៖ ${pendingList.length}`);

  if (tracker.assignmentMode === 'group' && (tracker.groups || []).length > 0) {
    const byId = new Map<string, any>();
    students.forEach((s) => {
      if (s?.id) byId.set(String(s.id), s);
    });
    const groupLines: string[] = [];
    for (const grp of tracker.groups || []) {
      const gDone = Boolean(tracker.groupCheckedMap?.[grp.id]);
      if (viewMode === 'done_only' && !gDone) continue;
      if (viewMode === 'pending_only' && gDone) continue;
      const gPts = tracker.scoreEnabled
        ? !gDone
          ? ' • 0pt'
          : tracker.scoreGradingMode === 'actual' && typeof tracker.groupScoresMap?.[grp.id] === 'number'
            ? ` • ${tracker.groupScoresMap[grp.id]}pt`
            : ` • ${tracker.scoreMax || 10}pt`
        : '';
      const gNote = tracker.groupNotesMap?.[grp.id] ? ` (${tracker.groupNotesMap[grp.id]})` : '';
      const membersStr = grp.memberIds
        .map((mid, i) => {
          const st = byId.get(mid);
          const nm = st ? String(st.fullName || st.name || mid) : mid;
          return `   ${i + 1}. ${nm}${grp.leaderId === mid ? ' 👑' : ''}`;
        })
        .join('\n');
      groupLines.push(`${gDone ? '✅' : '✗'} ${grp.name} (${grp.memberIds.length} នាក់${gPts})${gNote}\n${membersStr || '   (មិនទាន់មានសមាជិក)'}`);
    }
    if (groupLines.length > 0) {
      headerLines.push(`\n${groupLines.join('\n\n')}`);
    }
    return headerLines.join('\n');
  }

  if (viewMode === 'pending_only' || viewMode === 'all') {
    if (pendingList.length > 0) {
      headerLines.push(`\n⏳ សិស្សមិនទាន់ធ្វើ (${pendingList.length} នាក់):\n${pendingList.join('\n')}`);
    } else if (viewMode === 'pending_only') {
      headerLines.push('\n🎉 សិស្សទាំងអស់បានធ្វើកិច្ចការរួចរាល់ 100%!');
    }
  }

  if (viewMode === 'done_only' || viewMode === 'all') {
    if (doneList.length > 0) {
      headerLines.push(`\n✅ សិស្សបានធ្វើរួច (${doneList.length} នាក់):\n${doneList.join('\n')}`);
    } else if (viewMode === 'done_only') {
      headerLines.push('\nមិនទាន់មានសិស្សធ្វើរួចនៅឡើយទេ។');
    }
  }

  return headerLines.join('\n');
}

const DIRECT_R2_UPLOAD_LIMIT_BYTES = 45 * 1024 * 1024;

export async function compressImageFileForHomework(file: File): Promise<File | Blob> {
  if (
    typeof window === 'undefined' ||
    typeof document === 'undefined' ||
    !file.type.startsWith('image/') ||
    file.type === 'image/gif' ||
    file.type === 'image/svg+xml' ||
    file.size < 450 * 1024
  ) {
    return file;
  }

  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        URL.revokeObjectURL(objectUrl);
        const maxDim = 1600;
        let w = img.naturalWidth || img.width;
        let h = img.naturalHeight || img.height;
        if (w <= maxDim && h <= maxDim && file.size < 1.2 * 1024 * 1024) {
          resolve(file);
          return;
        }
        const ratio = Math.min(1, maxDim / Math.max(w, h));
        w = Math.max(1, Math.round(w * ratio));
        h = Math.max(1, Math.round(h * ratio));

        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(file);
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        const outMime = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
        canvas.toBlob(
          (blob) => {
            if (!blob || blob.size >= file.size) {
              resolve(file);
            } else {
              resolve(blob);
            }
          },
          outMime,
          0.84
        );
      } catch {
        resolve(file);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(file);
    };
    img.src = objectUrl;
  });
}

export async function uploadHomeworkFileToR2(
  file: File,
  params: { classId?: string; monthKey?: string; folderPrefix?: string }
): Promise<HomeworkR2Attachment> {
  const folder = `${params.folderPrefix || 'homework_assignments'}/${params.classId || 'shared'}/${
    params.monthKey || getTodayYMD().slice(0, 7)
  }`;
  const compressed = await compressImageFileForHomework(file);
  const uploadName = file.name || `homework_${Date.now()}`;
  const mimeType =
    compressed instanceof File ? compressed.type || file.type : compressed.type || file.type || 'application/octet-stream';
  const kind = classifyAttachmentKind(mimeType, uploadName);
  const nowIso = new Date().toISOString();

  if (compressed.size <= DIRECT_R2_UPLOAD_LIMIT_BYTES) {
    const payloadFile =
      compressed instanceof File
        ? compressed
        : new File([compressed], uploadName.replace(/\.[^.]+$/, mimeType === 'image/png' ? '.png' : '.jpg'), {
            type: mimeType,
          });
    const res = await uploadFileToR2(payloadFile, {
      folder,
      fileName: payloadFile.name,
    });
    return {
      id: `hw_att_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      key: res.key,
      fileName: res.fileName,
      originalName: uploadName,
      mimeType: res.contentType || mimeType,
      kind,
      sizeBytes: res.sizeBytes || compressed.size,
      url: res.url,
      proxyUrl: res.proxyUrl,
      downloadUrl: res.downloadUrl,
      publicUrl: res.publicUrl,
      uploadedAt: nowIso,
    };
  }

  // Fallback for huge files (> 45 MB) via R2 presigned PUT URL
  const presign = await getR2PresignedUrl({
    action: 'put',
    folder,
    fileName: uploadName,
    contentType: mimeType || 'application/octet-stream',
  });
  if (!presign.uploadUrl || !presign.key) {
    throw new Error('មិនអាចបង្កើត R2 Presigned URL សម្រាប់ឯកសារធំបានទេ');
  }
  const putRes = await fetch(presign.uploadUrl, {
    method: 'PUT',
    headers: { 'Content-Type': mimeType || 'application/octet-stream' },
    body: compressed,
  });
  if (!putRes.ok) {
    throw new Error(`Upload ទៅ Cloudflare R2 បរាជ័យ (HTTP ${putRes.status})`);
  }

  const proxyUrl = presign.proxyUrl || `/api/r2/file?key=${encodeURIComponent(presign.key)}`;
  const downloadUrl = `/api/r2/file?key=${encodeURIComponent(presign.key)}&download=1`;
  const publicUrl = presign.publicUrl || null;
  return {
    id: `hw_att_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    key: presign.key,
    fileName: presign.key.split('/').pop() || uploadName,
    originalName: uploadName,
    mimeType,
    kind,
    sizeBytes: compressed.size,
    url: publicUrl || proxyUrl,
    proxyUrl,
    downloadUrl,
    publicUrl,
    uploadedAt: nowIso,
  };
}

export async function syncHomeworkRecordToR2(
  tracker: ClassStudentTaskTracker
): Promise<string | null> {
  if (typeof window === 'undefined' || !tracker?.id || !tracker?.classId) return null;
  const safeClass = tracker.classId.replace(/[^a-zA-Z0-9._-]/g, '_') || 'class';
  const safeId = tracker.id.replace(/[^a-zA-Z0-9._-]/g, '_') || 'record';
  const key = tracker.r2RecordKey || `homework_records/${safeClass}/${safeId}.json`;

  try {
    const jsonText = JSON.stringify(
      {
        ...tracker,
        r2RecordKey: key,
        syncedAt: new Date().toISOString(),
      },
      null,
      2
    );
    const jsonBlob = new Blob([jsonText], { type: 'application/json' });
    const file = new File([jsonBlob], `${safeId}.json`, { type: 'application/json' });
    const res = await uploadFileToR2(file, {
      folder: `homework_records/${safeClass}`,
      fileName: `${safeId}.json`,
      key,
    });
    return res.key || key;
  } catch (err) {
    console.warn('Non-blocking R2 homework JSON mirror sync failed:', err);
    return null;
  }
}

export async function cleanupTrackerR2Files(
  target: ClassStudentTaskTracker,
  remainingTrackers: ClassStudentTaskTracker[]
): Promise<void> {
  const usedKeys = new Set<string>();
  for (const t of remainingTrackers) {
    if (t.id === target.id) continue;
    if (t.r2RecordKey) usedKeys.add(t.r2RecordKey);
    (t.attachments || []).forEach((att) => {
      if (att.key) usedKeys.add(att.key);
    });
  }

  const keysToDelete: string[] = [];
  if (target.r2RecordKey && !usedKeys.has(target.r2RecordKey)) {
    keysToDelete.push(target.r2RecordKey);
  }
  (target.attachments || []).forEach((att) => {
    if (att.key && !usedKeys.has(att.key)) {
      keysToDelete.push(att.key);
    }
  });

  await Promise.allSettled(keysToDelete.map((k) => deleteR2File(k)));
}

export function getTrackerAuthorName(
  tracker: Pick<ClassStudentTaskTracker, 'teacherName' | 'createdBy'>,
  cls?: { teacherName?: string } | null
): string {
  return (
    String(tracker.teacherName || '').trim() ||
    String(tracker.createdBy || '').trim() ||
    String(cls?.teacherName || '').trim()
  );
}

export function getTrackerEffectiveMonthKey(tracker: ClassStudentTaskTracker): string {
  if (tracker.monthKey && /^\d{4}-\d{2}$/.test(tracker.monthKey)) {
    return tracker.monthKey;
  }
  const dateSource = tracker.dueDate || tracker.createdAt || '';
  if (/^\d{4}-\d{2}/.test(dateSource)) {
    return dateSource.slice(0, 7);
  }
  return getTodayYMD().slice(0, 7);
}

export function getTrackerEffectiveWeekKey(tracker: ClassStudentTaskTracker): WeekKey {
  if (tracker.weekKey) return tracker.weekKey;
  return resolveWeekKeyForDate(tracker.dueDate || tracker.createdAt.slice(0, 10));
}

export interface ClassHomeworkOverviewItem {
  tracker: ClassStudentTaskTracker;
  doneCount: number;
  totalCount: number;
  pct: number;
  authorName: string;
}

export interface ClassHomeworkOverviewGroup {
  cls: any;
  classId: string;
  className: string;
  classCode: string;
  teacherLabel: string;
  activeStudentsCount: number;
  items: ClassHomeworkOverviewItem[];
  homeworkCount: number;
  taskCount: number;
  activeCount: number;
  completedCount: number;
  avgCompletionPct: number;
}

export interface ClassHomeworkOverviewSummary {
  totalClasses: number;
  classesWithItems: number;
  classesWithoutItems: number;
  totalItems: number;
  totalHomeworkCount: number;
  totalTaskCount: number;
  totalActiveCount: number;
  totalCompletedCount: number;
  avgCompletionPct: number;
  missingClasses: Array<{ cls: any; classId: string; className: string; teacherLabel: string }>;
}

export function buildClassHomeworkOverview(params: {
  trackers: ClassStudentTaskTracker[];
  classes: any[];
  allStudents: any[];
  periodFilter?: 'all' | 'this_week' | 'this_month' | string; // 'YYYY-MM'
  teacherFilter?: string;
  kindFilter?: 'all' | TaskKind;
  searchQuery?: string;
}): {
  summary: ClassHomeworkOverviewSummary;
  classGroups: ClassHomeworkOverviewGroup[];
  teacherOptions: string[];
  monthOptions: string[];
} {
  const {
    trackers,
    classes,
    allStudents,
    periodFilter = 'all',
    teacherFilter = 'all',
    kindFilter = 'all',
    searchQuery = '',
  } = params;

  const todayYmd = getTodayYMD();
  const currentMonth = todayYmd.slice(0, 7);
  const currentWeek = resolveWeekKeyForDate(todayYmd);
  const q = searchQuery.trim().toLowerCase();
  const teacherQuery = teacherFilter && teacherFilter !== 'all' ? teacherFilter.trim().toLowerCase() : '';

  const teacherSet = new Set<string>();
  const monthSet = new Set<string>([currentMonth]);

  classes.forEach((c) => {
    const tn = String(c?.teacherName || '').trim();
    if (tn) teacherSet.add(tn);
  });
  trackers.forEach((t) => {
    const auth = getTrackerAuthorName(t);
    if (auth) teacherSet.add(auth);
    const m = getTrackerEffectiveMonthKey(t);
    if (m) monthSet.add(m);
  });

  const filteredTrackers = trackers.filter((t) => {
    if (kindFilter !== 'all' && t.taskKind !== kindFilter) return false;

    const effMonth = getTrackerEffectiveMonthKey(t);
    if (periodFilter === 'this_month') {
      if (effMonth !== currentMonth) return false;
    } else if (periodFilter === 'this_week') {
      if (effMonth !== currentMonth || getTrackerEffectiveWeekKey(t) !== currentWeek) {
        return false;
      }
    } else if (periodFilter && periodFilter !== 'all' && /^\d{4}-\d{2}$/.test(periodFilter)) {
      if (effMonth !== periodFilter) return false;
    }

    if (teacherQuery) {
      const cls = classes.find((c) => c?.id === t.classId);
      const auth = getTrackerAuthorName(t, cls).toLowerCase();
      const clsTeacher = String(cls?.teacherName || '').trim().toLowerCase();
      if (auth !== teacherQuery && clsTeacher !== teacherQuery) return false;
    }

    return true;
  });

  const trackersByClassId = new Map<string, ClassStudentTaskTracker[]>();
  filteredTrackers.forEach((t) => {
    const list = trackersByClassId.get(t.classId) || [];
    list.push(t);
    trackersByClassId.set(t.classId, list);
  });

  const classGroups: ClassHomeworkOverviewGroup[] = [];
  const missingClasses: Array<{ cls: any; classId: string; className: string; teacherLabel: string }> = [];

  let sumPct = 0;
  let pctItemsCount = 0;
  let totalItems = 0;
  let totalHomeworkCount = 0;
  let totalTaskCount = 0;
  let totalActiveCount = 0;
  let totalCompletedCount = 0;
  let classesWithItems = 0;
  let matchedClassesCount = 0;

  classes.forEach((cls) => {
    if (!cls?.id) return;
    const classId = String(cls.id);
    const className = String(cls.className || cls.classCode || 'ថ្នាក់រៀន');
    const classCode = String(cls.classCode || '');
    const teacherLabel = String(cls.teacherName || '').trim();

    if (teacherQuery) {
      const rawItems = trackersByClassId.get(classId) || [];
      const classTeacherMatch = teacherLabel.toLowerCase() === teacherQuery;
      if (!classTeacherMatch && rawItems.length === 0) return;
    }

    const students = getStudentsForClass(cls, allStudents);
    const activeStudentsCount = students.length;
    const rawList = trackersByClassId.get(classId) || [];

    const searchedItems = rawList.filter((tr) => {
      if (!q) return true;
      const author = getTrackerAuthorName(tr, cls).toLowerCase();
      return (
        className.toLowerCase().includes(q) ||
        classCode.toLowerCase().includes(q) ||
        teacherLabel.toLowerCase().includes(q) ||
        author.includes(q) ||
        (tr.title || '').toLowerCase().includes(q) ||
        (tr.subtitle || '').toLowerCase().includes(q) ||
        (tr.contentText || '').toLowerCase().includes(q)
      );
    });

    const classMatchesQuery =
      !q ||
      className.toLowerCase().includes(q) ||
      classCode.toLowerCase().includes(q) ||
      teacherLabel.toLowerCase().includes(q) ||
      searchedItems.length > 0;

    if (!classMatchesQuery) return;
    matchedClassesCount += 1;

    const itemMetrics: ClassHomeworkOverviewItem[] = sortTrackersNewestFirst(searchedItems).map(
      (tr) => {
        const { done: doneCount, total: totalCount, pct } = getTrackerDoneStats(tr, students);
        if (totalCount > 0) {
          sumPct += pct;
          pctItemsCount += 1;
        }
        totalItems += 1;
        if (tr.taskKind === 'homework') totalHomeworkCount += 1;
        else totalTaskCount += 1;
        if (tr.isCompleted) totalCompletedCount += 1;
        else totalActiveCount += 1;
        return {
          tracker: tr,
          doneCount,
          totalCount,
          pct,
          authorName: getTrackerAuthorName(tr, cls),
        };
      }
    );

    if (itemMetrics.length > 0) {
      classesWithItems += 1;
    } else {
      missingClasses.push({ cls, classId, className, teacherLabel });
    }

    const avgCompletionPct =
      itemMetrics.length > 0
        ? Math.round(itemMetrics.reduce((acc, it) => acc + it.pct, 0) / itemMetrics.length)
        : 0;

    const homeworkCount = itemMetrics.filter((i) => i.tracker.taskKind === 'homework').length;
    const taskCount = itemMetrics.length - homeworkCount;
    const completedCount = itemMetrics.filter((i) => Boolean(i.tracker.isCompleted)).length;
    const activeCount = itemMetrics.length - completedCount;

    classGroups.push({
      cls,
      classId,
      className,
      classCode,
      teacherLabel,
      activeStudentsCount,
      items: itemMetrics,
      homeworkCount,
      taskCount,
      activeCount,
      completedCount,
      avgCompletionPct,
    });
  });

  // Sort classes with active homeworks first, then alphabetically by className
  classGroups.sort((a, b) => {
    if (b.items.length !== a.items.length) return b.items.length - a.items.length;
    return a.className.localeCompare(b.className);
  });

  return {
    summary: {
      totalClasses: matchedClassesCount,
      classesWithItems,
      classesWithoutItems: missingClasses.length,
      totalItems,
      totalHomeworkCount,
      totalTaskCount,
      totalActiveCount,
      totalCompletedCount,
      avgCompletionPct: pctItemsCount > 0 ? Math.round(sumPct / pctItemsCount) : 0,
      missingClasses,
    },
    classGroups,
    teacherOptions: Array.from(teacherSet).sort((a, b) => a.localeCompare(b)),
    monthOptions: Array.from(monthSet).sort((a, b) => b.localeCompare(a)),
  };
}

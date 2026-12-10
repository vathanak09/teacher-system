import type { LessonPrintPage, LessonPrintPreset, PrintDocStylePreset } from './printDocTypes';

export interface PostUserContext {
  role?: string;
  userId?: string;
  authorName?: string;
}

function normStr(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function matchesCreator(
  creatorId: unknown,
  creatorName: unknown,
  user: { userId?: string; authorName?: string }
): boolean {
  const cid = normStr(creatorId);
  const cname = normStr(creatorName);
  const uid = normStr(user.userId);
  const uname = normStr(user.authorName);

  if (cid && uid) {
    return cid === uid;
  }
  if (cname && uname) {
    return cname.toLowerCase() === uname.toLowerCase();
  }
  return false;
}

/**
 * Determine if the current user owns a post document.
 * Prefers authorId/createdById when both userId and post authorId exist,
 * falling back to authorName comparison for legacy posts.
 */
export function isUserPostOwner(
  post: any,
  user: { userId?: string; authorName?: string }
): boolean {
  if (!post || typeof post !== 'object') return false;
  const postAuthorId = normStr(post.authorId ?? post.createdById ?? post.userId);
  const postAuthorName = normStr(post.author ?? post.createdByName ?? post.authorName);
  return matchesCreator(postAuthorId, postAuthorName, user);
}

/** Only admins may delete posts (teachers cannot delete posts, even their own). */
export function canDeletePost(user: { role?: string }): boolean {
  return user.role === 'admin';
}

/** Admins can edit any post content; teachers can edit only their own post content (or new posts). */
export function canEditPostContent(post: any, user: PostUserContext): boolean {
  if (user.role === 'admin') return true;
  if (user.role === 'teacher') {
    if (!post) return true;
    return isUserPostOwner(post, user);
  }
  return false;
}

/** Both admins and teachers may add Print Pages to any post. */
export function canAddPrintPageToPost(user: { role?: string }): boolean {
  return user.role === 'admin' || user.role === 'teacher';
}

/** Only admins may delete presets (teachers cannot delete presets, even their own). */
export function canDeletePreset(user: { role?: string }): boolean {
  return user.role === 'admin';
}

/**
 * Check whether the user owns an individual LessonPrintPage.
 * Legacy pages without `createdById`/`createdByName` inherit ownership from `postOwnerCheck`.
 */
export function isPrintPageOwner(
  page: Partial<LessonPrintPage> | null | undefined,
  postOwnerCheck: boolean,
  user: { userId?: string; authorName?: string }
): boolean {
  if (!page) return false;
  const hasExplicitCreator =
    Boolean(normStr(page.createdById)) || Boolean(normStr(page.createdByName));
  if (!hasExplicitCreator) {
    return Boolean(postOwnerCheck);
  }
  return matchesCreator(page.createdById, page.createdByName, user);
}

/** Admins can edit any print page; teachers can edit only print pages they own. */
export function canEditPrintPage(
  page: LessonPrintPage,
  postOwnerCheck: boolean,
  user: PostUserContext
): boolean {
  if (user.role === 'admin') return true;
  if (user.role === 'teacher') {
    return isPrintPageOwner(page, postOwnerCheck, user);
  }
  return false;
}

/** Stamp creator metadata onto a print page or preset without mutating the input. */
export function stampPrintPageOwner<T extends Partial<LessonPrintPage>>(
  page: T,
  user: { userId?: string; authorName?: string }
): T {
  const uid = normStr(user.userId);
  const uname = normStr(user.authorName);
  return {
    ...page,
    ...(uid ? { createdById: uid } : {}),
    ...(uname ? { createdByName: uname } : {}),
  };
}

export function stampPresetOwner<
  T extends Partial<LessonPrintPreset> | Partial<PrintDocStylePreset>
>(preset: T, user: { userId?: string; authorName?: string }): T {
  const uid = normStr(user.userId);
  const uname = normStr(user.authorName);
  return {
    ...preset,
    ...(uid ? { createdById: uid } : {}),
    ...(uname ? { createdByName: uname } : {}),
  };
}

/**
 * Safeguard when saving Print Pages as a teacher:
 * - Preserves all Print Pages owned by other authors verbatim (never modified or deleted).
 * - Allows creating, editing, duplicating, reordering, and deleting the teacher's own Print Pages.
 * - Ensures any newly created Print Page carries creator identity when available.
 */
export function buildTeacherSafeMergedPrintPages(
  originalPages: LessonPrintPage[],
  nextPages: LessonPrintPage[],
  postOwnerCheck: boolean,
  user: PostUserContext
): LessonPrintPage[] {
  if (user.role === 'admin') {
    return nextPages;
  }
  if (user.role !== 'teacher') {
    return originalPages;
  }

  const origById = new Map<string, LessonPrintPage>();
  const nonOwnedById = new Map<string, LessonPrintPage>();
  originalPages.forEach((p) => {
    if (!p?.id) return;
    origById.set(p.id, p);
    if (!isPrintPageOwner(p, postOwnerCheck, user)) {
      nonOwnedById.set(p.id, p);
    }
  });

  const seenNonOwned = new Set<string>();
  const result: LessonPrintPage[] = [];

  for (const candidate of nextPages) {
    if (!candidate) continue;
    const lockedOriginal = candidate.id ? nonOwnedById.get(candidate.id) : undefined;
    if (lockedOriginal) {
      result.push(lockedOriginal);
      seenNonOwned.add(lockedOriginal.id);
      continue;
    }

    const origOwned = candidate.id ? origById.get(candidate.id) : undefined;
    if (!origOwned) {
      // Newly added page by this teacher: ensure creator identity is stamped
      const hasCreator =
        Boolean(normStr(candidate.createdById)) || Boolean(normStr(candidate.createdByName));
      result.push(hasCreator ? candidate : stampPrintPageOwner(candidate, user));
    } else {
      // Owned existing page: preserve creator stamp if missing on non-post-owner edit
      const hasCreator =
        Boolean(normStr(candidate.createdById)) || Boolean(normStr(candidate.createdByName));
      result.push(
        hasCreator
          ? candidate
          : {
              ...candidate,
              ...(origOwned.createdById ? { createdById: origOwned.createdById } : {}),
              ...(origOwned.createdByName ? { createdByName: origOwned.createdByName } : {}),
            }
      );
    }
  }

  // Re-insert any non-owned original pages if they were omitted from nextPages
  originalPages.forEach((orig, idx) => {
    if (!orig?.id || !nonOwnedById.has(orig.id) || seenNonOwned.has(orig.id)) return;
    const insertAt = Math.min(idx, result.length);
    result.splice(insertAt, 0, orig);
    seenNonOwned.add(orig.id);
  });

  return result;
}

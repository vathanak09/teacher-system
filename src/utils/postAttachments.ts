export type PostAttachedFileSource = 'r2' | 'link' | 'drive';

export type PostAttachedFileKind =
  | 'image'
  | 'pdf'
  | 'document'
  | 'spreadsheet'
  | 'presentation'
  | 'audio'
  | 'video'
  | 'archive'
  | 'link'
  | 'other';

export interface PostAttachedFile {
  id: string;
  name: string;
  originalName?: string;
  url: string;
  proxyUrl?: string;
  downloadUrl?: string;
  storageKey?: string;
  source: PostAttachedFileSource;
  mimeType?: string;
  kind: PostAttachedFileKind;
  sizeBytes?: number;
  note?: string;
  driveFileId?: string;
  addedAt: number;
}

export interface PostAttachmentTypeMeta {
  ext: string;
  badge: string;
  label: string;
  color: string;
  bg: string;
}

export const BLOCKED_POST_ATTACHMENT_EXTENSIONS = new Set([
  '.exe',
  '.msi',
  '.bat',
  '.cmd',
  '.sh',
  '.ps1',
  '.vbs',
  '.scr',
  '.com',
  '.pif',
  '.dll',
  '.jar',
  '.apk',
]);

export const MAX_POST_ATTACHMENT_BYTES = 100 * 1024 * 1024; // 100 MB (presigned PUT for > 45 MB)
export const DIRECT_R2_POST_UPLOAD_LIMIT_BYTES = 45 * 1024 * 1024; // 45 MB direct API route limit

export function generatePostAttachedFileId(): string {
  return `att_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function getFileExtensionFromName(name: string, mimeType?: string): string {
  const clean = String(name || '').trim();
  const dotIdx = clean.lastIndexOf('.');
  if (dotIdx > 0 && dotIdx < clean.length - 1) {
    const ext = clean.slice(dotIdx).replace(/[^a-zA-Z0-9.]/g, '');
    if (ext.length >= 2 && ext.length <= 10) return ext.toLowerCase();
  }
  const mime = String(mimeType || '').toLowerCase();
  if (mime === 'application/pdf') return '.pdf';
  if (mime === 'image/png') return '.png';
  if (mime === 'image/jpeg' || mime === 'image/jpg') return '.jpg';
  if (mime === 'image/webp') return '.webp';
  if (mime === 'image/gif') return '.gif';
  if (mime.includes('wordprocessingml')) return '.docx';
  if (mime === 'application/msword') return '.doc';
  if (mime.includes('spreadsheetml')) return '.xlsx';
  if (mime === 'application/vnd.ms-excel') return '.xls';
  if (mime.includes('presentationml')) return '.pptx';
  if (mime === 'application/vnd.ms-powerpoint') return '.ppt';
  if (mime === 'audio/mpeg') return '.mp3';
  if (mime === 'audio/wav') return '.wav';
  if (mime === 'video/mp4') return '.mp4';
  if (mime === 'application/zip') return '.zip';
  if (mime === 'text/csv') return '.csv';
  if (mime === 'text/plain') return '.txt';
  return '';
}

export function isBlockedPostAttachmentExtension(fileName: string): string | null {
  const ext = getFileExtensionFromName(fileName);
  if (ext && BLOCKED_POST_ATTACHMENT_EXTENSIONS.has(ext)) {
    return ext;
  }
  return null;
}

export function extractGoogleDriveFileId(rawUrl: string): string {
  const s = String(rawUrl || '').trim();
  if (!s) return '';
  const m1 = s.match(/\/file\/d\/([a-zA-Z0-9_-]{10,})/);
  if (m1?.[1]) return m1[1];
  const m2 = s.match(/docs\.google\.com\/(?:document|spreadsheets|presentation)\/d\/([a-zA-Z0-9_-]{10,})/);
  if (m2?.[1]) return m2[1];
  const m3 = s.match(/[?&]id=([a-zA-Z0-9_-]{10,})/);
  if (m3?.[1] && /drive\.google\.com/i.test(s)) return m3[1];
  return '';
}

export function classifyPostFileKind(
  mimeType?: string,
  fileName?: string,
  source?: PostAttachedFileSource
): PostAttachedFileKind {
  const mime = String(mimeType || '').toLowerCase().trim();
  const ext = getFileExtensionFromName(fileName || '', mimeType).replace(/^\./, '');

  if (mime.startsWith('image/') || /^(png|jpe?g|webp|gif|bmp|svg|heic|heif)$/.test(ext)) {
    return 'image';
  }
  if (mime === 'application/pdf' || ext === 'pdf') {
    return 'pdf';
  }
  if (
    mime.includes('spreadsheet') ||
    mime.includes('excel') ||
    mime === 'text/csv' ||
    /^(xlsx?|csv|ods)$/.test(ext)
  ) {
    return 'spreadsheet';
  }
  if (
    mime.includes('presentation') ||
    mime.includes('powerpoint') ||
    /^(pptx?|odp|key)$/.test(ext)
  ) {
    return 'presentation';
  }
  if (
    mime.includes('word') ||
    mime.startsWith('text/') ||
    /^(docx?|txt|rtf|odt|md)$/.test(ext)
  ) {
    return 'document';
  }
  if (mime.startsWith('audio/') || /^(mp3|wav|m4a|ogg|aac|flac)$/.test(ext)) {
    return 'audio';
  }
  if (mime.startsWith('video/') || /^(mp4|webm|mov|mkv|avi|m4v)$/.test(ext)) {
    return 'video';
  }
  if (
    mime.includes('zip') ||
    mime.includes('rar') ||
    mime.includes('7z') ||
    mime.includes('compressed') ||
    /^(zip|rar|7z|tar|gz)$/.test(ext)
  ) {
    return 'archive';
  }
  if (source === 'link' || source === 'drive') {
    return 'link';
  }
  return 'other';
}

export function getPostFileTypeMeta(
  file: Pick<PostAttachedFile, 'name' | 'originalName' | 'mimeType' | 'kind' | 'source'>
): PostAttachmentTypeMeta {
  const ext = getFileExtensionFromName(
    file.originalName || file.name,
    file.mimeType
  ).replace(/^\./, '');

  switch (file.kind) {
    case 'pdf':
      return { ext: 'pdf', badge: 'PDF', label: 'ឯកសារ PDF', color: '#dc2626', bg: 'rgba(220, 38, 38, 0.12)' };
    case 'image':
      return {
        ext: ext || 'img',
        badge: (ext || 'IMG').toUpperCase(),
        label: 'រូបភាព',
        color: '#059669',
        bg: 'rgba(16, 185, 129, 0.12)',
      };
    case 'spreadsheet':
      return {
        ext: ext || 'xlsx',
        badge: (ext || 'XLS').toUpperCase(),
        label: 'តារាង Excel/CSV',
        color: '#15803d',
        bg: 'rgba(21, 128, 61, 0.12)',
      };
    case 'presentation':
      return {
        ext: ext || 'pptx',
        badge: (ext || 'PPT').toUpperCase(),
        label: 'បទបង្ហាញ Slide',
        color: '#ea580c',
        bg: 'rgba(234, 88, 12, 0.12)',
      };
    case 'document':
      return {
        ext: ext || 'docx',
        badge: (ext || 'DOC').toUpperCase(),
        label: 'ឯកសារអត្ថបទ',
        color: '#2563eb',
        bg: 'rgba(37, 99, 235, 0.12)',
      };
    case 'audio':
      return {
        ext: ext || 'mp3',
        badge: (ext || 'AUDIO').toUpperCase(),
        label: 'សំឡេង',
        color: '#7c3aed',
        bg: 'rgba(124, 58, 237, 0.12)',
      };
    case 'video':
      return {
        ext: ext || 'mp4',
        badge: (ext || 'VIDEO').toUpperCase(),
        label: 'វីដេអូ',
        color: '#db2777',
        bg: 'rgba(219, 39, 119, 0.12)',
      };
    case 'archive':
      return {
        ext: ext || 'zip',
        badge: (ext || 'ZIP').toUpperCase(),
        label: 'ហ្វាល់បង្រួម',
        color: '#b45309',
        bg: 'rgba(217, 119, 6, 0.12)',
      };
    case 'link':
      return {
        ext: '',
        badge: file.source === 'drive' ? 'DRIVE' : 'LINK',
        label: file.source === 'drive' ? 'Google Drive' : 'តំណភ្ជាប់',
        color: file.source === 'drive' ? '#0f9d58' : '#4f46e5',
        bg: file.source === 'drive' ? 'rgba(15, 157, 88, 0.12)' : 'rgba(79, 70, 229, 0.12)',
      };
    default:
      return {
        ext: ext || 'file',
        badge: (ext || 'FILE').toUpperCase(),
        label: 'ឯកសារ',
        color: '#475569',
        bg: 'rgba(100, 116, 139, 0.14)',
      };
  }
}

export function formatPostFileSize(bytes?: number): string {
  const n = Number(bytes);
  if (!Number.isFinite(n) || n <= 0) return '';
  if (n < 1024) return `${Math.round(n)} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(n >= 100 * 1024 ? 0 : 1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

export function isSafeHttpOrRelativeUrl(rawUrl: string): boolean {
  const s = String(rawUrl || '').trim();
  if (!s) return false;
  if (s.startsWith('/')) return !s.startsWith('//');
  try {
    const parsed = new URL(s);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function resolvePostAttachmentUrls(file: PostAttachedFile): {
  openUrl: string;
  previewUrl: string | null;
  downloadUrl: string;
  canInlinePreview: boolean;
} {
  const rawOpen = (file.proxyUrl && file.storageKey ? file.proxyUrl : '') || file.url || '';
  const openUrl = isSafeHttpOrRelativeUrl(rawOpen) ? rawOpen : '#';
  const downloadUrl =
    file.downloadUrl && isSafeHttpOrRelativeUrl(file.downloadUrl)
      ? file.downloadUrl
      : file.storageKey
      ? `/api/r2/file?key=${encodeURIComponent(file.storageKey)}&download=1`
      : openUrl;

  if (file.driveFileId && /^https:\/\//i.test(file.url)) {
    return {
      openUrl: file.url,
      previewUrl: `https://drive.google.com/file/d/${encodeURIComponent(file.driveFileId)}/preview`,
      downloadUrl: `https://drive.google.com/uc?export=download&id=${encodeURIComponent(file.driveFileId)}`,
      canInlinePreview: true,
    };
  }

  if (file.kind === 'image' || file.kind === 'audio' || file.kind === 'video' || file.kind === 'pdf') {
    return {
      openUrl,
      previewUrl: openUrl !== '#' ? openUrl : null,
      downloadUrl,
      canInlinePreview: openUrl !== '#',
    };
  }

  return {
    openUrl,
    previewUrl: null,
    downloadUrl,
    canInlinePreview: false,
  };
}

export function normalizePostAttachedFiles(rawList: unknown): PostAttachedFile[] {
  const list = Array.isArray(rawList)
    ? rawList
    : rawList && typeof rawList === 'object'
    ? Object.values(rawList as Record<string, unknown>)
    : [];

  const validSources = new Set<PostAttachedFileSource>(['r2', 'link', 'drive']);
  const validKinds = new Set<PostAttachedFileKind>([
    'image',
    'pdf',
    'document',
    'spreadsheet',
    'presentation',
    'audio',
    'video',
    'archive',
    'link',
    'other',
  ]);

  const out: PostAttachedFile[] = [];
  for (let idx = 0; idx < list.length; idx += 1) {
    const item = list[idx] as Record<string, unknown> | null;
    if (!item || typeof item !== 'object') continue;
    const rawUrl = String(item.url || item.proxyUrl || '').trim();
    if (!rawUrl || !isSafeHttpOrRelativeUrl(rawUrl)) continue;

    const storageKey =
      typeof item.storageKey === 'string' && item.storageKey.trim()
        ? item.storageKey.trim()
        : undefined;
    const driveFileId =
      (typeof item.driveFileId === 'string' && item.driveFileId.trim()
        ? item.driveFileId.trim()
        : '') || extractGoogleDriveFileId(rawUrl) || undefined;

    const rawSource = String(item.source || '').trim() as PostAttachedFileSource;
    const source: PostAttachedFileSource = validSources.has(rawSource)
      ? rawSource
      : storageKey
      ? 'r2'
      : driveFileId
      ? 'drive'
      : 'link';

    const originalName =
      typeof item.originalName === 'string' && item.originalName.trim()
        ? item.originalName.trim()
        : undefined;
    const name =
      typeof item.name === 'string' && item.name.trim()
        ? item.name.trim()
        : originalName || `ឯកសារភ្ជាប់ ${idx + 1}`;
    const mimeType =
      typeof item.mimeType === 'string' && item.mimeType.trim()
        ? item.mimeType.trim()
        : undefined;

    const rawKind = String(item.kind || '').trim() as PostAttachedFileKind;
    const kind: PostAttachedFileKind = validKinds.has(rawKind)
      ? rawKind
      : classifyPostFileKind(mimeType, originalName || name, source);

    const sizeNum = Number(item.sizeBytes);
    const sizeBytes = Number.isFinite(sizeNum) && sizeNum > 0 ? Math.round(sizeNum) : undefined;
    const note =
      typeof item.note === 'string' && item.note.trim() ? item.note.trim() : undefined;
    const proxyUrl =
      typeof item.proxyUrl === 'string' && item.proxyUrl.trim() && isSafeHttpOrRelativeUrl(item.proxyUrl)
        ? item.proxyUrl.trim()
        : storageKey
        ? `/api/r2/file?key=${encodeURIComponent(storageKey)}`
        : undefined;
    const downloadUrl =
      typeof item.downloadUrl === 'string' &&
      item.downloadUrl.trim() &&
      isSafeHttpOrRelativeUrl(item.downloadUrl)
        ? item.downloadUrl.trim()
        : storageKey
        ? `/api/r2/file?key=${encodeURIComponent(storageKey)}&download=1`
        : undefined;

    out.push({
      id:
        typeof item.id === 'string' && item.id.trim()
          ? item.id.trim()
          : generatePostAttachedFileId(),
      name,
      ...(originalName ? { originalName } : {}),
      url: rawUrl,
      ...(proxyUrl ? { proxyUrl } : {}),
      ...(downloadUrl ? { downloadUrl } : {}),
      ...(storageKey ? { storageKey } : {}),
      source,
      ...(mimeType ? { mimeType } : {}),
      kind,
      ...(sizeBytes ? { sizeBytes } : {}),
      ...(note ? { note } : {}),
      ...(driveFileId ? { driveFileId } : {}),
      addedAt: Number.isFinite(Number(item.addedAt)) ? Number(item.addedAt) : Date.now(),
    });
  }

  return out;
}

export function serializePostAttachedFilesForDb(list: PostAttachedFile[]): PostAttachedFile[] {
  return normalizePostAttachedFiles(list).map((item) => {
    const clean: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(item)) {
      if (v !== undefined) clean[k] = v;
    }
    return clean as unknown as PostAttachedFile;
  });
}

export function hasSavedAttachedFiles(post: { attachedFiles?: unknown } | null | undefined): boolean {
  return normalizePostAttachedFiles(post?.attachedFiles).length > 0;
}

export function countPostAllAttachments(post: {
  attachedFiles?: unknown;
  pdfFiles?: unknown;
  googleDocs?: unknown;
} | null | undefined): number {
  const general = Array.isArray(post?.attachedFiles)
    ? post.attachedFiles.length
    : post?.attachedFiles && typeof post.attachedFiles === 'object'
    ? Object.keys(post.attachedFiles as Record<string, unknown>).length
    : 0;
  const pdfs = Array.isArray(post?.pdfFiles) ? post.pdfFiles.length : 0;
  const docs = Array.isArray(post?.googleDocs) ? post.googleDocs.length : 0;
  return general + pdfs + docs;
}

export function createPostLinkAttachment(input: {
  url: string;
  name?: string;
  note?: string;
}): { attachment?: PostAttachedFile; error?: string } {
  const trimmedUrl = String(input.url || '').trim();
  if (!trimmedUrl) {
    return { error: 'សូមបញ្ចូល Link URL ជាមុនសិន!' };
  }
  if (!/^https?:\/\//i.test(trimmedUrl)) {
    return { error: 'Link ត្រូវតែចាប់ផ្តើមដោយ https:// ឬ http://' };
  }
  try {
    new URL(trimmedUrl);
  } catch {
    return { error: 'ទម្រង់ Link URL មិនត្រឹមត្រូវទេ!' };
  }

  const driveFileId = extractGoogleDriveFileId(trimmedUrl);
  const source: PostAttachedFileSource = driveFileId ? 'drive' : 'link';
  const name =
    String(input.name || '').trim() ||
    (driveFileId ? 'ឯកសារ Google Drive' : (() => {
      try {
        const u = new URL(trimmedUrl);
        const lastSeg = u.pathname.split('/').filter(Boolean).pop();
        return lastSeg ? decodeURIComponent(lastSeg).slice(0, 64) : u.hostname;
      } catch {
        return 'តំណភ្ជាប់ឯកសារ';
      }
    })());

  const kind = classifyPostFileKind(undefined, name, source);
  const note = String(input.note || '').trim();

  return {
    attachment: {
      id: generatePostAttachedFileId(),
      name,
      url: trimmedUrl,
      source,
      kind,
      ...(driveFileId ? { driveFileId } : {}),
      ...(note ? { note } : {}),
      addedAt: Date.now(),
    },
  };
}

export async function uploadPostAttachmentToR2(
  file: File,
  params?: { postCode?: string; postId?: string }
): Promise<PostAttachedFile> {
  const fileName = String(file.name || `attachment_${Date.now()}`).trim();
  const blockedExt = isBlockedPostAttachmentExtension(fileName);
  if (blockedExt) {
    throw new Error(`មិនអនុញ្ញាត Upload ឯកសារប្រភេទ ${blockedExt} សម្រាប់សុវត្ថិភាព!`);
  }
  if (file.size === 0) {
    throw new Error(`ឯកសារ "${fileName}" ទទេ មិនអាច Upload បានទេ!`);
  }
  if (file.size > MAX_POST_ATTACHMENT_BYTES) {
    throw new Error(`ឯកសារ "${fileName}" ធំជាង 100MB!`);
  }

  const folderSlug =
    String(params?.postCode || params?.postId || 'shared')
      .trim()
      .replace(/[^a-zA-Z0-9._-]/g, '_')
      .slice(0, 48) || 'shared';
  const folder = `post_attachments/${folderSlug}`;
  const mimeType = file.type?.trim() || 'application/octet-stream';
  const kind = classifyPostFileKind(mimeType, fileName, 'r2');

  const { uploadFileToR2, getR2PresignedUrl } = await import('@/services/db/StorageService');

  if (file.size <= DIRECT_R2_POST_UPLOAD_LIMIT_BYTES) {
    const res = await uploadFileToR2(file, { folder, fileName });
    return {
      id: generatePostAttachedFileId(),
      name: fileName,
      originalName: fileName,
      url: res.url,
      proxyUrl: res.proxyUrl,
      downloadUrl: res.downloadUrl,
      storageKey: res.key,
      source: 'r2',
      mimeType: res.contentType || mimeType,
      kind,
      sizeBytes: res.sizeBytes || file.size,
      addedAt: Date.now(),
    };
  }

  // Presigned PUT for large files (> 45 MB up to 100 MB)
  const presign = await getR2PresignedUrl({
    action: 'put',
    folder,
    fileName,
    contentType: mimeType,
  });
  if (!presign.uploadUrl || !presign.key) {
    throw new Error('មិនអាចបង្កើត R2 Presigned URL សម្រាប់ឯកសារធំបានទេ');
  }
  const putRes = await fetch(presign.uploadUrl, {
    method: 'PUT',
    headers: { 'Content-Type': mimeType },
    body: file,
  });
  if (!putRes.ok) {
    throw new Error(`Upload ទៅ Cloudflare R2 បរាជ័យ (HTTP ${putRes.status})`);
  }

  const proxyUrl = presign.proxyUrl || `/api/r2/file?key=${encodeURIComponent(presign.key)}`;
  const downloadUrl = `/api/r2/file?key=${encodeURIComponent(presign.key)}&download=1`;
  const url = presign.publicUrl || proxyUrl;

  return {
    id: generatePostAttachedFileId(),
    name: fileName,
    originalName: fileName,
    url,
    proxyUrl,
    downloadUrl,
    storageKey: presign.key,
    source: 'r2',
    mimeType,
    kind,
    sizeBytes: file.size,
    addedAt: Date.now(),
  };
}

export function isPostAttachmentR2Key(storageKey?: string | null): storageKey is string {
  return typeof storageKey === 'string' && storageKey.startsWith('post_attachments/');
}

export type GoogleDocDisplayMode = 'preview' | 'edit';
export type GoogleDocSourceType = 'google-doc' | 'google-doc-published' | 'google-drive-file';

export interface ParsedGoogleDocUrl {
  isValid: boolean;
  sourceType?: GoogleDocSourceType;
  docId?: string;
  normalizedUrl?: string;
  previewUrl?: string;
  editEmbedUrl?: string;
  openUrl?: string;
  pdfExportUrl?: string;
  htmlExportUrl?: string;
  error?: string;
}

export interface PostGoogleDocAttachment {
  id: string;
  name: string;
  url: string;
  docId?: string;
  sourceType?: GoogleDocSourceType;
  displayMode?: GoogleDocDisplayMode;
  addedAt: number;
}

export function generatePostGoogleDocId(): string {
  return `gdoc_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function extractCandidateUrl(rawInput: string): string {
  const trimmed = String(rawInput || '').trim();
  if (!trimmed) return '';

  // If user pasted extra text along with a URL, pull out the first http(s) URL
  const httpMatch = trimmed.match(/https?:\/\/[^\s"'<>]+/i);
  if (httpMatch) {
    return httpMatch[0].replace(/[),.;]+$/, '');
  }

  // Handle schemeless Google Docs/Drive URLs (e.g. "docs.google.com/document/d/...")
  if (/^(docs|drive)\.google\.com\//i.test(trimmed)) {
    return `https://${trimmed.split(/\s+/)[0]}`;
  }

  return trimmed;
}

/**
 * Parses and normalizes Google Docs (and Google Drive document) URLs into safe
 * embeddable preview, interactive Google Docs edit, external open, and PDF export URLs.
 */
export function parseGoogleDocUrl(rawInput: string): ParsedGoogleDocUrl {
  const candidate = extractCandidateUrl(rawInput);
  if (!candidate) {
    return {
      isValid: false,
      error: 'សូមបញ្ចូល Link របស់ Google Docs!',
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    return {
      isValid: false,
      error: 'Link មិនត្រឹមត្រូវទេ។ សូមបញ្ចូល Link Google Docs (ឧ. https://docs.google.com/document/d/...)',
    };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return {
      isValid: false,
      error: 'Link ត្រូវតែចាប់ផ្តើមដោយ https://',
    };
  }

  const host = parsed.hostname.toLowerCase();
  const pathname = parsed.pathname;

  // 1. Published Google Doc: https://docs.google.com/document/d/e/<PUB_ID>/pub
  //    Also supports /document/u/0/d/e/<PUB_ID>/pub and Workspace /a/<domain>/document/d/e/<PUB_ID>/pub
  if (host === 'docs.google.com') {
    const publishedMatch = pathname.match(
      /^(?:\/a\/[^/]+)?\/document(?:\/u\/\d+)?\/d\/e\/([a-zA-Z0-9_-]{10,})(?:\/.*)?$/
    );
    if (publishedMatch) {
      const pubId = publishedMatch[1];
      const openUrl = `https://docs.google.com/document/d/e/${pubId}/pub`;
      return {
        isValid: true,
        sourceType: 'google-doc-published',
        docId: pubId,
        normalizedUrl: openUrl,
        previewUrl: `${openUrl}?embedded=true`,
        openUrl,
        htmlExportUrl: `${openUrl}?embedded=true`,
      };
    }

    // 2. Standard Google Doc: https://docs.google.com/document/d/<DOC_ID>/edit?...
    //    Also supports /document/u/0/d/<DOC_ID>/... and Workspace /a/<domain>/document/d/<DOC_ID>/...
    const docMatch = pathname.match(
      /^(?:\/a\/[^/]+)?\/document(?:\/u\/\d+)?\/d\/([a-zA-Z0-9_-]{10,})(?:\/.*)?$/
    );
    if (docMatch && docMatch[1] !== 'e') {
      const docId = docMatch[1];
      const tabParam = parsed.searchParams.get('tab');
      const tabSuffix = tabParam ? `?tab=${encodeURIComponent(tabParam)}` : '';
      const hashSuffix = parsed.hash || '';

      return {
        isValid: true,
        sourceType: 'google-doc',
        docId,
        normalizedUrl: `https://docs.google.com/document/d/${docId}/edit${tabSuffix}`,
        previewUrl: `https://docs.google.com/document/d/${docId}/preview${tabSuffix}`,
        // Keep full Google Docs UI (without rm=minimal) so Google's native Document Outline & link popups remain visible
        editEmbedUrl: `https://docs.google.com/document/d/${docId}/edit${tabSuffix}`,
        openUrl: `https://docs.google.com/document/d/${docId}/edit${tabSuffix}${hashSuffix}`,
        pdfExportUrl: `https://docs.google.com/document/d/${docId}/export?format=pdf`,
        htmlExportUrl: `https://docs.google.com/document/d/${docId}/export?format=html`,
      };
    }

    return {
      isValid: false,
      error: 'សូមប្រើ Link របស់ Google Docs (https://docs.google.com/document/d/...)',
    };
  }

  // 3. Google Drive File link: https://drive.google.com/file/d/<FILE_ID>/view or /open?id=<FILE_ID>
  if (host === 'drive.google.com') {
    const filePathMatch = pathname.match(
      /^(?:\/u\/\d+)?\/file\/d\/([a-zA-Z0-9_-]{10,})(?:\/.*)?$/
    );
    const queryId = parsed.searchParams.get('id');
    const fileId =
      filePathMatch?.[1] ||
      (queryId && /^[a-zA-Z0-9_-]{10,}$/.test(queryId) ? queryId : undefined);

    if (fileId) {
      const openUrl = `https://drive.google.com/file/d/${fileId}/view`;
      return {
        isValid: true,
        sourceType: 'google-drive-file',
        docId: fileId,
        normalizedUrl: openUrl,
        previewUrl: `https://drive.google.com/file/d/${fileId}/preview`,
        openUrl,
      };
    }
  }

  return {
    isValid: false,
    error: 'Link នេះមិនមែនជា Google Docs ទេ។ សូមបញ្ចូល Link ដែលចាប់ផ្តើមដោយ https://docs.google.com/document/d/...',
  };
}

export function isGoogleDocUrl(rawInput: string): boolean {
  const parsed = parseGoogleDocUrl(rawInput);
  return parsed.isValid && (parsed.sourceType === 'google-doc' || parsed.sourceType === 'google-doc-published');
}

export function resolveGoogleDocAttachmentUrls(doc: Pick<PostGoogleDocAttachment, 'url'>): ParsedGoogleDocUrl {
  return parseGoogleDocUrl(doc.url);
}

export function normalizePostGoogleDocs(rawList: any): PostGoogleDocAttachment[] {
  if (!Array.isArray(rawList)) return [];
  return rawList
    .filter((item) => item && typeof item.url === 'string' && item.url.trim().length > 0)
    .map((item, idx) => {
      const trimmedUrl = item.url.trim();
      const parsed = parseGoogleDocUrl(trimmedUrl);
      const displayMode: GoogleDocDisplayMode =
        item.displayMode === 'edit' && parsed.editEmbedUrl ? 'edit' : 'preview';

      const normalized: PostGoogleDocAttachment = {
        id:
          typeof item.id === 'string' && item.id.trim()
            ? item.id.trim()
            : generatePostGoogleDocId(),
        name:
          typeof item.name === 'string' && item.name.trim()
            ? item.name.trim()
            : `ឯកសារ Google Doc ${idx + 1}`,
        url: parsed.isValid && parsed.normalizedUrl ? parsed.normalizedUrl : trimmedUrl,
        displayMode,
        addedAt: Number.isFinite(Number(item.addedAt)) ? Number(item.addedAt) : Date.now(),
      };

      if (parsed.docId) {
        normalized.docId = parsed.docId;
      } else if (typeof item.docId === 'string' && item.docId.trim()) {
        normalized.docId = item.docId.trim();
      }

      if (parsed.sourceType) {
        normalized.sourceType = parsed.sourceType;
      } else if (
        item.sourceType === 'google-doc' ||
        item.sourceType === 'google-doc-published' ||
        item.sourceType === 'google-drive-file'
      ) {
        normalized.sourceType = item.sourceType;
      }

      return normalized;
    });
}

export function serializePostGoogleDocsForDb(
  list: PostGoogleDocAttachment[]
): PostGoogleDocAttachment[] {
  return normalizePostGoogleDocs(list).map((item) => {
    const out: Record<string, any> = {};
    for (const [k, v] of Object.entries(item)) {
      if (v !== undefined) out[k] = v;
    }
    return out as PostGoogleDocAttachment;
  });
}

export function hasSavedGoogleDocs(post: any): boolean {
  return Array.isArray(post?.googleDocs) && post.googleDocs.length > 0;
}

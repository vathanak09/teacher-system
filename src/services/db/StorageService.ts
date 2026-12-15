async function uploadPhotoToFolder(
  file: Blob | File,
  folder: string,
  defaultName: string,
  fileName?: string
): Promise<string> {
  const formData = new FormData();
  formData.append('file', file, file instanceof File && file.name ? file.name : defaultName);
  formData.append('folder', folder);
  if (fileName) formData.append('fileName', fileName);

  const res = await fetch('/api/upload-photo', {
    method: 'POST',
    body: formData,
  });

  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Upload failed');
  return data.url;
}

export const uploadStudentPhoto = async (file: Blob | File, fileName?: string): Promise<string> =>
  uploadPhotoToFolder(file, 'students_photos', 'student_photo.jpg', fileName);

export const uploadTeacherPhoto = async (file: Blob | File, fileName?: string): Promise<string> =>
  uploadPhotoToFolder(file, 'teachers_photos', 'teacher_photo.jpg', fileName);

export const uploadPostCoverPhoto = async (file: Blob | File, fileName?: string): Promise<string> =>
  uploadPhotoToFolder(file, 'post_covers', 'cover_photo.jpg', fileName);

export const uploadCertificateFrame = async (file: Blob | File, fileName?: string): Promise<string> =>
  uploadPhotoToFolder(file, 'certificate_frames', 'certificate_frame.png', fileName);

export const uploadLessonPrintImage = async (file: Blob | File, fileName?: string): Promise<string> =>
  uploadPhotoToFolder(file, 'lesson_print_images', 'print_image.png', fileName);

export interface UploadedPdfResult {
  url: string;
  publicId?: string;
  fileName: string;
  sizeBytes: number;
}

export const uploadPostPdfFile = async (
  file: File,
  fileName?: string
): Promise<UploadedPdfResult> => {
  const formData = new FormData();
  formData.append('file', file, file.name || 'document.pdf');
  formData.append('folder', 'post_pdfs');
  if (fileName) formData.append('fileName', fileName);

  const res = await fetch('/api/upload-pdf', {
    method: 'POST',
    body: formData,
  });

  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Upload PDF failed');
  return {
    url: data.url,
    publicId: data.publicId,
    fileName: data.fileName || file.name || 'document.pdf',
    sizeBytes: Number(data.sizeBytes) || file.size || 0,
  };
};

// ---------------------------------------------------------------------------
// Cloudflare R2 Storage Helpers (for general files & future expansion)
// ---------------------------------------------------------------------------

export interface R2StatusResponse {
  configured: boolean;
  connected?: boolean;
  missingKeys: string[];
  bucketName: string;
  accountIdMasked: string;
  accessKeyMasked: string;
  endpointHost: string;
  hasPublicUrl: boolean;
  publicUrl: string;
  latencyMs?: number;
  checkedAt?: string;
  error?: string;
}

export interface R2StoredFileItem {
  key: string;
  fileName: string;
  sizeBytes: number;
  lastModified: string | null;
  etag?: string;
  proxyUrl: string;
  downloadUrl: string;
  publicUrl: string | null;
}

export interface R2ListResponse {
  bucketName: string;
  prefix: string;
  folders: string[];
  files: R2StoredFileItem[];
  isTruncated: boolean;
  nextContinuationToken: string | null;
}

export interface R2UploadResult {
  ok: boolean;
  key: string;
  bucketName: string;
  fileName: string;
  sizeBytes: number;
  contentType: string;
  url: string;
  proxyUrl: string;
  downloadUrl: string;
  publicUrl: string | null;
}

export const getR2ConnectionStatus = async (
  testConnection = false
): Promise<R2StatusResponse> => {
  const res = await fetch(`/api/r2/status${testConnection ? '?test=1' : ''}`, {
    cache: 'no-store',
  });
  const data = (await res.json()) as R2StatusResponse;
  return data;
};

export const listR2Files = async (options?: {
  prefix?: string;
  flat?: boolean;
  limit?: number;
  continuationToken?: string;
}): Promise<R2ListResponse> => {
  const params = new URLSearchParams();
  if (options?.prefix) params.set('prefix', options.prefix);
  if (options?.flat) params.set('flat', '1');
  if (options?.limit) params.set('limit', String(options.limit));
  if (options?.continuationToken) params.set('continuationToken', options.continuationToken);

  const qs = params.toString();
  const res = await fetch(`/api/r2/files${qs ? `?${qs}` : ''}`, { cache: 'no-store' });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'មិនអាចទាញបញ្ជីឯកសារ R2 បានទេ');
  return data as R2ListResponse;
};

export const uploadFileToR2 = async (
  file: Blob | File,
  options?: { folder?: string; fileName?: string; key?: string }
): Promise<R2UploadResult> => {
  const formData = new FormData();
  const fallbackName = file instanceof File && file.name ? file.name : 'file';
  formData.append('file', file, fallbackName);
  formData.append('folder', options?.folder || 'general_files');
  if (options?.fileName) formData.append('fileName', options.fileName);
  if (options?.key) formData.append('key', options.key);

  const res = await fetch('/api/r2/files', {
    method: 'POST',
    body: formData,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Upload ទៅ Cloudflare R2 បរាជ័យ');
  return data as R2UploadResult;
};

export const deleteR2File = async (key: string): Promise<void> => {
  const res = await fetch(`/api/r2/files?key=${encodeURIComponent(key)}`, {
    method: 'DELETE',
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'លុបឯកសារពី Cloudflare R2 បរាជ័យ');
};

export const getR2PresignedUrl = async (params: {
  action: 'put' | 'get';
  key?: string;
  folder?: string;
  fileName?: string;
  contentType?: string;
  expiresIn?: number;
  downloadFileName?: string;
}): Promise<{
  ok: boolean;
  key: string;
  url?: string;
  uploadUrl?: string;
  proxyUrl?: string;
  publicUrl?: string | null;
  expiresInSeconds: number;
}> => {
  const res = await fetch('/api/r2/presign', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'បង្កើត Presigned URL បរាជ័យ');
  return data;
};

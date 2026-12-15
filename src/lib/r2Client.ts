import {
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

export interface R2Config {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucketName: string;
  publicUrl: string;
  endpoint: string;
}

export interface R2StatusSummary {
  configured: boolean;
  missingKeys: string[];
  bucketName: string;
  accountIdMasked: string;
  accessKeyMasked: string;
  endpointHost: string;
  hasPublicUrl: boolean;
  publicUrl: string;
}

function maskSecret(val: string, head = 4, tail = 4): string {
  const clean = val.trim();
  if (!clean) return '';
  if (clean.length <= head + tail) {
    return `${clean.slice(0, 2)}***`;
  }
  return `${clean.slice(0, head)}••••${clean.slice(-tail)}`;
}

export function normalizePublicBaseUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return '';
    return parsed.href.replace(/\/+$/, '');
  } catch {
    return '';
  }
}

export function getR2Config(): R2Config {
  const accountId = (process.env.R2_ACCOUNT_ID || '').trim();
  const accessKeyId = (process.env.R2_ACCESS_KEY_ID || '').trim();
  const secretAccessKey = (process.env.R2_SECRET_ACCESS_KEY || '').trim();
  const bucketName = (process.env.R2_BUCKET_NAME || '').trim();
  const publicUrl = normalizePublicBaseUrl(process.env.R2_PUBLIC_URL || '');
  const customEndpoint = (process.env.R2_ENDPOINT || '').trim().replace(/\/+$/, '');
  const endpoint =
    customEndpoint || (accountId ? `https://${accountId}.r2.cloudflarestorage.com` : '');

  return {
    accountId,
    accessKeyId,
    secretAccessKey,
    bucketName,
    publicUrl,
    endpoint,
  };
}

export function getR2Status(): R2StatusSummary {
  const cfg = getR2Config();
  const missingKeys: string[] = [];
  if (!cfg.accountId && !cfg.endpoint) missingKeys.push('R2_ACCOUNT_ID');
  if (!cfg.accessKeyId) missingKeys.push('R2_ACCESS_KEY_ID');
  if (!cfg.secretAccessKey) missingKeys.push('R2_SECRET_ACCESS_KEY');
  if (!cfg.bucketName) missingKeys.push('R2_BUCKET_NAME');

  let endpointHost = '';
  if (cfg.endpoint) {
    try {
      endpointHost = new URL(cfg.endpoint).host;
    } catch {
      endpointHost = cfg.endpoint;
    }
  }

  return {
    configured: missingKeys.length === 0,
    missingKeys,
    bucketName: cfg.bucketName,
    accountIdMasked: maskSecret(cfg.accountId),
    accessKeyMasked: maskSecret(cfg.accessKeyId),
    endpointHost,
    hasPublicUrl: Boolean(cfg.publicUrl),
    publicUrl: cfg.publicUrl,
  };
}

export function getR2PublicHostname(): string | null {
  const cfg = getR2Config();
  if (!cfg.publicUrl) return null;
  try {
    return new URL(cfg.publicUrl).hostname.toLowerCase();
  } catch {
    return null;
  }
}

let cachedClientSignature = '';
let cachedS3Client: S3Client | null = null;

export function getR2Client(): { client: S3Client; config: R2Config } {
  const config = getR2Config();
  const status = getR2Status();
  if (!status.configured) {
    throw new Error(
      `Cloudflare R2 មិនទាន់បានកំណត់គ្រប់គ្រាន់ទេ (ខ្វះ៖ ${status.missingKeys.join(', ')})`
    );
  }

  const signature = `${config.endpoint}|${config.accessKeyId}|${config.secretAccessKey}`;
  if (!cachedS3Client || cachedClientSignature !== signature) {
    cachedS3Client = new S3Client({
      region: 'auto',
      endpoint: config.endpoint,
      credentials: {
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
      },
      requestChecksumCalculation: 'WHEN_REQUIRED',
      responseChecksumValidation: 'WHEN_REQUIRED',
    });
    cachedClientSignature = signature;
  }

  return { client: cachedS3Client, config };
}

export function normalizeR2Folder(folder?: string | null): string {
  const raw = String(folder || '').trim().replace(/\\/g, '/');
  if (!raw) return 'general_files';
  const segments = raw
    .split('/')
    .map((seg) =>
      seg
        .replace(/\.\./g, '')
        .replace(/[^a-zA-Z0-9._-]/g, '_')
        .replace(/^_+|_+$/g, '')
    )
    .filter(Boolean);
  return segments.join('/') || 'general_files';
}

export function sanitizeR2FileName(fileName?: string | null): string {
  const raw = String(fileName || 'file').trim();
  const lastDot = raw.lastIndexOf('.');
  const hasExt = lastDot > 0 && lastDot < raw.length - 1;
  const baseRaw = hasExt ? raw.slice(0, lastDot) : raw;
  const extRaw = hasExt ? raw.slice(lastDot + 1) : '';

  const safeBase =
    baseRaw
      .replace(/\s+/g, '_')
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .replace(/_+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 72) || 'file';

  const safeExt = extRaw
    .replace(/[^a-zA-Z0-9]/g, '')
    .toLowerCase()
    .slice(0, 12);

  return safeExt ? `${safeBase}.${safeExt}` : safeBase;
}

export function sanitizeR2ObjectKey(rawKey: string): string | null {
  const cleaned = String(rawKey || '')
    .trim()
    .replace(/\\/g, '/')
    .replace(/^\/+/, '');
  if (!cleaned || cleaned.includes('..') || cleaned.includes('\0')) {
    return null;
  }
  return cleaned;
}

export function buildR2ObjectKey(folder: string | null | undefined, fileName: string): string {
  const cleanFolder = normalizeR2Folder(folder);
  const safeFile = sanitizeR2FileName(fileName);
  const dot = safeFile.lastIndexOf('.');
  const base = dot > 0 ? safeFile.slice(0, dot) : safeFile;
  const ext = dot > 0 ? safeFile.slice(dot) : '';
  const stamp = Date.now().toString(36);
  const rand = Math.random().toString(36).slice(2, 6);
  return `${cleanFolder}/${base}_${stamp}_${rand}${ext}`;
}

export function buildR2ProxyUrl(key: string, options?: { download?: boolean }): string {
  const params = new URLSearchParams({ key });
  if (options?.download) params.set('download', '1');
  return `/api/r2/file?${params.toString()}`;
}

export function buildR2PublicUrl(key: string, publicBaseUrl?: string): string | null {
  const base = publicBaseUrl ?? getR2Config().publicUrl;
  if (!base) return null;
  const encodedPath = key
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/');
  return `${base}/${encodedPath}`;
}

export function getR2PreferredUrl(key: string): string {
  return buildR2PublicUrl(key) || buildR2ProxyUrl(key);
}

export async function getR2PresignedUploadUrl(params: {
  key: string;
  contentType?: string;
  expiresInSeconds?: number;
}): Promise<string> {
  const { client, config } = getR2Client();
  const safeKey = sanitizeR2ObjectKey(params.key);
  if (!safeKey) {
    throw new Error('ឈ្មោះ Key ឯកសារ R2 មិនត្រឹមត្រូវ');
  }
  const command = new PutObjectCommand({
    Bucket: config.bucketName,
    Key: safeKey,
    ContentType: params.contentType || 'application/octet-stream',
  });
  return getSignedUrl(client, command, {
    expiresIn: Math.max(60, Math.min(3600, params.expiresInSeconds || 900)),
  });
}

export async function getR2PresignedDownloadUrl(params: {
  key: string;
  expiresInSeconds?: number;
  downloadFileName?: string;
}): Promise<string> {
  const { client, config } = getR2Client();
  const safeKey = sanitizeR2ObjectKey(params.key);
  if (!safeKey) {
    throw new Error('ឈ្មោះ Key ឯកសារ R2 មិនត្រឹមត្រូវ');
  }
  const command = new GetObjectCommand({
    Bucket: config.bucketName,
    Key: safeKey,
    ResponseContentDisposition: params.downloadFileName
      ? `attachment; filename="${params.downloadFileName.replace(/"/g, '')}"`
      : undefined,
  });
  return getSignedUrl(client, command, {
    expiresIn: Math.max(60, Math.min(86400, params.expiresInSeconds || 3600)),
  });
}
